/* 2.5D baker core for the player side (soldier, guns, packs, vehicles, structures, props).
   Runs in a headless Chromium page (WebGL2 on SwiftShader); loaded by tools/bake/p25-run.mjs before the model files in
   tools/bake/p25/. Every object is a real 3D signed distance field built with the small DSL below (class P25Model, adapted from the
   Swarm baker in swarm.js), compiled to one GLSL fragment shader and ray-marched from the 2.5D camera:

     orthographic, fixed heading, camera south of the scene looking north, pitched P25.pitch (55) degrees above the horizon.
     screen x = world x,  screen y = world y * sin(pitch) - z * cos(pitch)   (y down, world units)

   A cell is one yaw of the model (the model turns, the camera and the sun stay fixed in the world, so light never turns with it).
   One pass writes every layer through multiple render targets:
     c  colour, lit by the sun + sky + ground bounce, AO, soft shadows, GGX specular, edge wear, grime, dust, filmic tone map
     n  world-space normal (rgb = n * 0.5 + 0.5; x east, y south, z up), alpha = coverage
     h  height of the visible surface above the ground (world z / zmax of the atlas), alpha = coverage
     g  emissive (rgb, alpha = strength), only written when the atlas has emitters
     t  trim: the trim parts shaded on neutral paint, alpha = trim coverage (the runtime multiplies by the armour colour)
     s  ground shadow and contact occlusion under the model, in the same screen projection (alpha only)
   Units: world units (the soldier's hitbox radius is 13). Model frame: +x = facing, +y = its right, +z up, ground at z = 0. */
'use strict';
const P25 = {
  pitch: 55, // degrees above the horizon
  sun: (() => { const l = [-0.5, 0.3, 0.81], n = Math.hypot(...l); return l.map(v => v / n); })(), // world space, the 2.5D sun of docs/25d.md (V25.SUN)
  gl: null, cv: null, fbo: null, tex: [], prog: new Map(), size: 0,
};
const p25f = v => (Math.abs(v) < 1e-7 ? 0 : v).toFixed(5).replace(/0+$/, '').replace(/\.$/, '.0');
const p25v3 = a => `vec3(${p25f(a[0])},${p25f(a[1])},${p25f(a[2])})`;
const p25v4 = a => `vec4(${p25f(a[0])},${p25f(a[1])},${p25f(a[2])},${p25f(a[3])})`;
function p25hex(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
function p25rot(rx, ry, rz) { // degrees; R = Rz * Ry * Rx; row-major 3x3
  const a = rx * Math.PI / 180, b = ry * Math.PI / 180, c = rz * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, -sb, cb * sa, cb * ca];
}
const p25mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const p25mm = (a, b) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]); return o; };

/* ---------- materials ----------
   col: sRGB hex or [r,g,b] 0..1; rough 0..1; metal 0..1; det: surface detail kind
     'plate' painted composite armour (fine noise, scratches, chips that show a pale base)
     'paint' painted metal (chips show dark steel), 'metal' bare or blued steel (brushed, pitting), 'cloth' woven canvas,
     'leather' (grain, creases), 'poly' polymer (stipple), 'rubber', 'concrete', 'glass' (none), 'none'
   wear: how much convex edges chip (0..1); grime: how dark the creases get (0..1); emis: [r,g,b] linear, may exceed 1;
   trim: 1 = this is the armour's set colour (also drawn into the t layer); bump: relief strength multiplier */
const P25MATS = {};
const P25DET = { none: 0, plate: 1, paint: 2, metal: 3, cloth: 4, leather: 5, poly: 6, rubber: 7, concrete: 8, glass: 9 };
function mat25(name, o) {
  const m = Object.assign({ col: [0.5, 0.5, 0.5], rough: 0.5, metal: 0, det: 'plate', wear: 0.5, grime: 0.6, emis: [0, 0, 0], trim: 0, bump: 1 }, o);
  if (typeof m.col === 'string') m.col = p25hex(m.col);
  P25MATS[name] = m; return m;
}
mat25('default', { col: '#808080' });

/* ---------- model DSL ----------
   const M = new P25Model('name'); M.L('body'); M.box([x,y,z], [hx,hy,hz], round, { m: 'armour', rot: [rx,ry,rz] }) ...
   Every primitive goes into the current layer (M.L(name)). A bake chooses which layers the camera sees (vis), which only cut what is
   behind them (occ: e.g. the body when baking the gun, so the gun can be drawn over the body and still hide behind it), and which
   only cast shadows (ctx). Options on any primitive:
     m material name, k smooth-union radius with what came before (0 = hard), sub: carve it out of what came before,
     sym: mirror in y (left/right pair), rot: [rx,ry,rz] degrees, tint: number|[r,g,b] albedo multiplier,
     clip (on cone, cap and cyl the planes are in the frame's rotation but the model's origin): [[nx,ny,nz,d], ...] half-spaces (in the primitive's frame, n pointing out) the primitive is cut by (bevels, wedges),
     disp: GLSL expression of P (model point) added to the distance (relief), g: bounding group name (defaults to consecutive chunks)
   Frames: M.frame(pivot, [rx,ry,rz], () => { ... }, move) rotates everything added inside about pivot, then moves it.
   M.with({ m: 'gun' }, () => {...}) sets default options for a block. */
class P25Model {
  constructor(name) { this.name = name; this.layers = {}; this.cur = 'main'; this.layers.main = []; this.tf = null; this.def = {}; this.gn = 0; }
  L(l) { this.cur = l; if (!this.layers[l]) this.layers[l] = []; return this; }
  with(o, fn) { const d = this.def; this.def = Object.assign({}, d, o); fn(); this.def = d; return this; }
  group(name, fn) { return this.with({ g: name }, fn); }
  frame(piv, rot, fn, move) { const prev = this.tf, t = { R: p25rot(rot[0], rot[1], rot[2]), piv, mv: move || [0, 0, 0] };
    this.tf = prev ? { chain: [t, ...(prev.chain || [prev])] } : t; fn(); this.tf = prev; return this; }
  move(v, fn) { return this.frame([0, 0, 0], [0, 0, 0], fn, v); }
  pt(p) { const ts = this.tf ? (this.tf.chain || [this.tf]) : []; let q = p; for (const t of ts) { const d = [q[0] - t.piv[0], q[1] - t.piv[1], q[2] - t.piv[2]], r = p25mv(t.R, d); q = [r[0] + t.piv[0] + t.mv[0], r[1] + t.piv[1] + t.mv[1], r[2] + t.piv[2] + t.mv[2]]; } return q; }
  rot(R) { const ts = this.tf ? (this.tf.chain || [this.tf]) : []; let M = R; for (const t of ts) M = p25mm(t.R, M); return M; }
  _add(p) { p.o = Object.assign({}, this.def, p.o); if (p.o.m && !P25MATS[p.o.m]) throw new Error(this.name + ': unknown material ' + p.o.m); this.layers[this.cur].push(p); return this; }
  _R(o) { return this.rot(p25rot(...(o.rot || [0, 0, 0]))); }
  _clip(o, c, R) { if (!o.clip) return null; return o.clip.map(([nx, ny, nz, d]) => { const n = p25mv(R, [nx, ny, nz]); return [n[0], n[1], n[2], d + n[0] * c[0] + n[1] * c[1] + n[2] * c[2]]; }); }
  /* ellipsoid: centre, radii [rx,ry,rz] */
  ell(c, r, o = {}) { o = Object.assign({}, this.def, o); const R = this._R(o), cc = this.pt(c); return this._add({ t: 'e', c: cc, r, R, clip: this._clip(o, cc, R), o }); }
  sph(c, r, o = {}) { return this.ell(c, [r, r, r], o); }
  /* rounded box: centre, half sizes (rounding included), corner radius */
  box(c, h, rd = 0, o = {}) { o = Object.assign({}, this.def, o); const R = this._R(o), cc = this.pt(c), r = h.map(v => Math.max(1e-4, v - rd)); return this._add({ t: 'b', c: cc, r, rd, R, clip: this._clip(o, cc, R), o }); }
  /* round cone / capsule from a (radius ra) to b (radius rb) */
  cone(a, b, ra, rb, o = {}) { o = Object.assign({}, this.def, o); const A = this.pt(a), B = this.pt(b), R = this._R({}); return this._add({ t: 'c', a: A, b: B, ra, rb: rb == null ? ra : rb, clip: this._clip(o, [0, 0, 0], R), o }); }
  cap(a, b, r, o = {}) { return this.cone(a, b, r, r, o); }
  chain(pts, rad, o = {}) { for (let i = 0; i + 1 < pts.length; i++) this.cone(pts[i], pts[i + 1], rad[i], rad[i + 1], Object.assign({}, o, i ? { k: Math.max(o.k || 0, 0.05) } : {})); return this; }
  /* capped cylinder from a to b, radius r, edge rounding rd */
  cyl(a, b, r, rd = 0, o = {}) { const A = this.pt(a), B = this.pt(b), d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = Math.hypot(...d) || 1, u = d.map(v => v / l), s = Math.min(rd, l / 2 - 1e-3, r - 1e-3);
    o = Object.assign({}, this.def, o); return this._add({ t: 'y', a: A.map((v, i) => v + u[i] * s), b: B.map((v, i) => v - u[i] * s), r: r - s, rd: s, clip: this._clip(o, [0, 0, 0], this._R({})), o }); }
  /* torus: centre, ring radius, tube radius; ring lies in the local xy plane (rotate with o.rot) */
  tor(c, R0, r, o = {}) { o = Object.assign({}, this.def, o); const R = this._R(o), cc = this.pt(c); return this._add({ t: 't', c: cc, R0, r, R, clip: this._clip(o, cc, R), o }); }
  /* every primitive (and its y mirror): [centre, radius] spheres that contain it */
  static spheres(p) { const S = [], add = (c, r) => { S.push([c, r]); if (p.o.sym) S.push([[c[0], -c[1], c[2]], r]); };
    if (p.t === 'e' || p.t === 'b') { const rr = p.t === 'b' ? p.r.map(v => v + p.rd) : p.r; add(p.c, p.t === 'b' ? Math.hypot(...rr) : Math.max(...rr)); }
    else if (p.t === 't') add(p.c, p.R0 + p.r);
    else { const ra = p.t === 'y' ? Math.hypot(p.r, p.rd) + p.rd : p.ra, rb = p.t === 'y' ? ra : p.rb, n = 4; for (let i = 0; i <= n; i++) { const u = i / n; add([p.a[0] + (p.b[0] - p.a[0]) * u, p.a[1] + (p.b[1] - p.a[1]) * u, p.a[2] + (p.b[2] - p.a[2]) * u], ra + (rb - ra) * u + Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]) / n / 2); } }
    return S; }
  /* bounding sphere of a list of layers: { c: [x,y,z], r, zmax, zmin, x0, x1, y0, y1 } */
  bounds(names) { const P = []; for (const l of names) if (this.layers[l]) P.push(...this.layers[l]); let S = [];
    for (const p of P) if (!p.o.sub) S = S.concat(P25Model.spheres(p));
    if (!S.length) return { c: [0, 0, 0], r: 0, zmax: 0, zmin: 0, x0: 0, x1: 0, y0: 0, y1: 0 };
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [c, r] of S) { x0 = Math.min(x0, c[0] - r); x1 = Math.max(x1, c[0] + r); y0 = Math.min(y0, c[1] - r); y1 = Math.max(y1, c[1] + r); z0 = Math.min(z0, c[2] - r); z1 = Math.max(z1, c[2] + r); }
    const c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]; let r = 0; for (const [s, rr] of S) r = Math.max(r, Math.hypot(s[0] - c[0], s[1] - c[1], s[2] - c[2]) + rr);
    return { c, r, zmax: z1, zmin: z0, x0, x1, y0, y1 }; }
}

/* ---------- GLSL generation ---------- */
function p25mat3(R) { return `mat3(${R.map(p25f).join(',')})`; } // column-major listing of row-major R = R^T: M*v = R^T v (world -> local)
function p25primDist(p) {
  const P = p.o.sym ? 'Q' : 'P'; let e;
  if (p.t === 'e') e = `sdEll(${p25mat3(p.R)}*(${P}-${p25v3(p.c)}),${p25v3(p.r)})`;
  else if (p.t === 'b') e = `sdBox(${p25mat3(p.R)}*(${P}-${p25v3(p.c)}),${p25v3(p.r)},${p25f(p.rd)})`;
  else if (p.t === 't') e = `sdTor(${p25mat3(p.R)}*(${P}-${p25v3(p.c)}),${p25f(p.R0)},${p25f(p.r)})`;
  else if (p.t === 'y') e = `(sdCyl(${P},${p25v3(p.a)},${p25v3(p.b)},${p25f(p.r)})-${p25f(p.rd)})`;
  else e = `sdCone(${P},${p25v3(p.a)},${p25v3(p.b)},${p25f(p.ra)},${p25f(p.rb)})`;
  if (p.clip) for (const c of p.clip) e = `max(${e},dot(${P},${p25v3(c)})-(${p25f(c[3])}))`;
  if (p.o.disp) e = `(${e}+(${p.o.disp.replace(/\bP\b/g, P)}))`;
  return e;
}
/* split a layer into bounding groups: explicit o.g names, else runs of up to 10 primitives; subs join their run */
function p25groups(P) { const G = []; let cur = null;
  for (const p of P) { const key = p.o.g || null;
    if (!cur || (key && cur.key !== key) || (!key && (cur.key || cur.list.length >= 10) && !p.o.sub)) { cur = { key, list: [] }; G.push(cur); }
    cur.list.push(p); }
  for (const g of G) { let S = []; for (const p of g.list) S = S.concat(P25Model.spheres(p)); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [c, r] of S) { x0 = Math.min(x0, c[0] - r); x1 = Math.max(x1, c[0] + r); y0 = Math.min(y0, c[1] - r); y1 = Math.max(y1, c[1] + r); z0 = Math.min(z0, c[2] - r); z1 = Math.max(z1, c[2] + r); }
    g.c = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2]; g.r = 0; for (const [s, rr] of S) g.r = Math.max(g.r, Math.hypot(s[0] - g.c[0], s[1] - g.c[1], s[2] - g.c[2]) + rr);
    g.k = Math.max(0, ...g.list.map(p => p.o.k || 0)); }
  return G; }
function p25matIndex(used, name) { name = name || 'default'; let i = used.indexOf(name); if (i < 0) { used.push(name); i = used.length - 1; } return i; }
function p25genLayer(model, l, used) {
  const P = model.layers[l] || [];
  let dist = `float map_${l}(vec3 P){\n${l === 'cover' ? ' if (gPad > 10.0) return 1e9;\n' : ''}`, col = `float col_${l}(vec3 P, out Mat M){\n M = MATS[0];\n`;
  if (!P.length) return { dist: dist + ' return 1e9; }\n', col: col + ' return 1e9; }\n' };
  const b = model.bounds([l]);
  dist += ` float bb = length(P-${p25v3(b.c)})-${p25f(b.r)}; if (bb > gPad) { gFar = min(gFar, bb); return bb; }\n vec3 Q = vec3(P.x, abs(P.y), P.z); float d = 1e9, e;\n`;
  col += ` vec3 Q = vec3(P.x, abs(P.y), P.z); float d = 1e9, e, h; Mat m;\n`;
  for (const g of p25groups(P)) {
    const gt = `length(${g.list.some(p => p.o.sym) ? 'vec3(P.x,abs(P.y),P.z)' : 'P'}-${p25v3(g.c)})-${p25f(g.r + g.k + 0.05)}`;
    // a group is skipped when the point is farther from its bound than the distance found so far (and it carves nothing here)
    const gsym = g.list.some(p => p.o.sym) && g.list.some(p => !p.o.sym);
    const test = gsym ? `min(length(P-${p25v3(g.c)}),length(vec3(P.x,-P.y,P.z)-${p25v3(g.c)}))-${p25f(g.r + g.k + 0.05)}` : gt;
    dist += ` if (${test} < d) {\n`; col += ` if (${test} < d) {\n`;
    for (const p of g.list) {
      const k = p.o.k || 0, e = p25primDist(p), mi = p25matIndex(used, p.o.m);
      col += `  e = ${e}; m = MATS[${mi}];`;
      if (p.o.tint != null) { const t = typeof p.o.tint === 'number' ? [p.o.tint, p.o.tint, p.o.tint] : p.o.tint; col += ` m.a.rgb *= ${p25v3(t)};`; }
      if (p.o.sub) {
        dist += k ? `  e = ${e}; d = smax(d, -e, ${p25f(k)});\n` : `  d = max(d, -(${e}));\n`;
        col += ` h = clamp(0.5 - 0.5*(d + e)/${p25f(Math.max(k, 0.02))}, 0.0, 1.0); d = mix(d, -e, h) + ${p25f(k)}*h*(1.0-h); mixMat(M, m, h);\n`;
      } else if (k) {
        dist += `  e = ${e}; d = smin(d, e, ${p25f(k)});\n`;
        col += ` h = clamp(0.5 + 0.5*(d - e)/${p25f(k)}, 0.0, 1.0); d = mix(d, e, h) - ${p25f(k)}*h*(1.0-h); mixMat(M, m, h);\n`;
      } else { dist += `  d = min(d, ${e});\n`; col += ` if (e < d) { d = e; M = m; }\n`; }
    }
    dist += ' }\n'; col += ' }\n';
  }
  return { dist: dist + ' return d; }\n', col: col + ' return d; }\n' };
}
const P25_HEAD = `#version 300 es
precision highp float;
float gPad = 2.0; // how far outside a layer's bound the exact distance is still evaluated (wider in the shadow pass, for the penumbra)
float gFar = 1e9; // smallest layer-bound distance returned by the last mapAll (a bound, not a surface: shadows and AO ignore it)
struct Mat { vec4 a; vec4 b; vec4 c; }; // a: albedo (linear) rough | b: metal wear grime det | c: emis rgb, trim
void mixMat(inout Mat M, Mat m, float h){ M.a = mix(M.a, m.a, h); M.b = mix(M.b, m.b, h); M.b.w = h > 0.5 ? m.b.w : M.b.w; M.c = mix(M.c, m.c, h); }
float sdEll(vec3 p, vec3 r){ float k0 = length(p/r); float k1 = length(p/(r*r)); return k0*(k0-1.0)/max(k1, 1e-5); }
float sdBox(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b; return length(max(q,0.0)) + min(max(q.x,max(q.y,q.z)),0.0) - r; }
float sdTor(vec3 p, float R, float r){ vec2 q = vec2(length(p.xy) - R, p.z); return length(q) - r; }
float sdCyl(vec3 p, vec3 a, vec3 b, float r){ vec3 ba = b - a, pa = p - a; float baba = dot(ba,ba), paba = dot(pa,ba);
  float x = length(pa*baba - ba*paba) - r*baba, y = abs(paba - baba*0.5) - baba*0.5, x2 = x*x, y2 = y*y*baba;
  float d = (max(x,y) < 0.0) ? -min(x2, y2) : (((x > 0.0) ? x2 : 0.0) + ((y > 0.0) ? y2 : 0.0)); return sign(d)*sqrt(abs(d))/baba; }
float sdCone(vec3 p, vec3 a, vec3 b, float r1, float r2){
  vec3 ba = b - a; float l2 = dot(ba,ba); float rr = r1 - r2; float a2 = l2 - rr*rr; float il2 = 1.0/l2;
  vec3 pa = p - a; float y = dot(pa,ba); float z = y - l2; vec3 xv = pa*l2 - ba*y; float x2 = dot(xv,xv); float y2 = y*y*l2; float z2 = z*z*l2;
  float k = sign(rr)*rr*rr*x2;
  if (sign(z)*a2*z2 > k) return sqrt(x2 + z2)*il2 - r2;
  if (sign(y)*a2*y2 < k) return sqrt(x2 + y2)*il2 - r1;
  return (sqrt(x2*a2*il2) + y*rr)*il2 - r1; }
float smin(float a, float b, float k){ float h = max(k - abs(a-b), 0.0)/k; return min(a,b) - h*h*k*0.25; }
float smax(float a, float b, float k){ float h = max(k - abs(a-b), 0.0)/k; return max(a,b) + h*h*k*0.25; }
float hash31(vec3 p){ p = fract(p*vec3(0.1031,0.1030,0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y)*p.z); }
vec3 hash33(vec3 p){ p = fract(p*vec3(0.1031,0.1030,0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx)*p.zyx); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash31(i), hash31(i+vec3(1,0,0)), f.x), mix(hash31(i+vec3(0,1,0)), hash31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash31(i+vec3(0,0,1)), hash31(i+vec3(1,0,1)), f.x), mix(hash31(i+vec3(0,1,1)), hash31(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a*vnoise(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }
float worley(vec3 p){ vec3 i = floor(p), f = fract(p); float d = 1.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec3 g = vec3(x,y,z); vec3 o = hash33(i+g); d = min(d, length(g + o - f)); }
  return d; }
`;
function p25shader(model, vis, occ, ctx, tilt) { // tilt: the whole model is turned and moved per cell (uniforms), before the yaw
  const used = ['default'], names = Object.keys(model.layers).filter(l => model.layers[l].length), gen = {};
  const want = [...new Set([...vis, ...occ, ...ctx])].filter(l => names.includes(l));
  for (const l of want) gen[l] = p25genLayer(model, l, used);
  let src = P25_HEAD;
  src += `const Mat MATS[${used.length}] = Mat[${used.length}](\n` + used.map(n => { const m = P25MATS[n], c = m.col.map(v => Math.pow(v, 2.2));
    return ` Mat(${p25v4([c[0], c[1], c[2], m.rough])}, ${p25v4([m.metal, m.wear, m.grime, P25DET[m.det] || 0])}, ${p25v4([m.emis[0], m.emis[1], m.emis[2], m.trim])})`; }).join(',\n') + ');\n';
  for (const l of want) src += gen[l].dist + gen[l].col;
  const has = l => want.includes(l), V = vis.filter(has), O = occ.filter(has), A = want;
  const T = tilt ? 'P = uTiltM*(P - uTiltV); ' : ''; if (tilt) src += 'uniform mat3 uTiltM; uniform vec3 uTiltV;\n';
  src += `float mapVis(vec3 P){ ${T}float d = 1e9; ${V.map(l => `d = min(d, map_${l}(P));`).join(' ')} return d; }\n`;
  src += `float mapOcc(vec3 P){ ${T}float d = 1e9; ${O.map(l => `d = min(d, map_${l}(P));`).join(' ')} return d; }\n`;
  src += `float mapAll(vec3 P){ ${T}gFar = 1e9; float d = 1e9; ${A.map(l => `d = min(d, map_${l}(P));`).join(' ')} return d; }\n`;
  src += `void colVis(vec3 P, out Mat M){ ${T}float d = 1e9, e; Mat m; M = MATS[0]; ${V.map(l => `e = col_${l}(P, m); if (e < d) { d = e; M = m; }`).join(' ')} }\n`;
  src += `const int HAS_OCC = ${O.length ? 1 : 0};\n` + P25_MAIN;
  return src;
}
const P25_MAIN = `
uniform int uShadow; // 1 = only the ground shadow (its own quarter-density pass), 0 = everything else
uniform vec2 uRes, uSpan, uOff; uniform float uYaw, uPitch, uZMax, uExpo, uDust; uniform vec3 uSun, uDustC; uniform vec4 uBound; uniform float uRust; uniform vec4 uMisc; // misc.rust: rust and oil running down painted metal (0 = none); misc: x = char (wreck), y = shadow strength, z = AO strength, w = detail scale
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; layout(location=2) out vec4 oH; layout(location=3) out vec4 oG; layout(location=4) out vec4 oT; layout(location=5) out vec4 oS;
vec3 nrmVis(vec3 p, float e){ vec2 h = vec2(e, 0.0); return normalize(vec3(mapVis(p+h.xyy)-mapVis(p-h.xyy), mapVis(p+h.yxy)-mapVis(p-h.yxy), mapVis(p+h.yyx)-mapVis(p-h.yyx))); }
float softShadow(vec3 ro, vec3 rd, float k, float tmax){ float res = 1.0, t = 0.08; for (int i = 0; i < 110; i++){ float h = mapAll(ro + rd*t); if (h < gFar) res = min(res, k*h/t); t += h < gFar ? clamp(h*0.9, 0.06, 2.0) : max(h*0.95, 0.06); if (res < 0.002 || t > tmax) break; } return clamp(res, 0.0, 1.0); }
float aoc(vec3 p, vec3 n, float sc){ float oc = 0.0, s = 1.0; for (int i = 1; i <= 5; i++){ float h = sc*(0.1 + 0.55*float(i)); float md = mapAll(p + n*h); if (md < gFar) oc += (h - md)*s/sc; s *= 0.72; } return clamp(1.0 - 0.55*oc, 0.0, 1.0); }
float scratches(vec3 p, float sc){ vec3 q = p*sc; float a = abs(fract(q.x*0.7 + q.y*1.9 + fbm(q*0.3)*3.0) - 0.5); float b = abs(fract(q.y*0.6 - q.z*2.1 + fbm(q*0.4 + 4.0)*3.0) - 0.5);
  float m = step(0.62, vnoise(q*0.45)) * smoothstep(0.03, 0.0, a) + step(0.66, vnoise(q*0.5 + 9.0)) * smoothstep(0.025, 0.0, b); return clamp(m, 0.0, 1.0); }
/* surface detail by kind: height in world units (positive = raised); p in model units */
float detail(vec3 p, float det){
  float s = uMisc.w;
  if (det < 0.5) return 0.0;
  if (det < 1.5) return (fbm(p*1.6*s) - 0.5)*0.05 + (vnoise(p*9.0*s) - 0.5)*0.012 - scratches(p, 2.2*s)*0.03;            // plate
  if (det < 2.5) return (vnoise(p*7.0*s) - 0.5)*0.012 - scratches(p, 2.0*s)*0.025;                                           // paint
  if (det < 3.5) { float br = vnoise(vec3(p.x*0.6, p.y*30.0, p.z*30.0)*s); return (br - 0.5)*0.008 - smoothstep(0.3, 0.1, worley(p*3.2*s))*0.015; } // metal
  if (det < 4.5) { vec3 q = p*7.0*s; float w = sin(q.x*3.1416 + sin(q.y*3.1416)*0.0) * sin(q.y*3.1416) ; return w*0.012 + (fbm(p*1.2*s) - 0.5)*0.09; }   // cloth: weave + folds
  if (det < 5.5) return (fbm(p*2.5*s) - 0.5)*0.05 + (smoothstep(0.08, 0.0, worley(p*4.0*s)) )*-0.012;                         // leather
  if (det < 6.5) return (vnoise(p*14.0*s) - 0.5)*0.014;                                                                       // poly stipple
  if (det < 7.5) return (vnoise(p*10.0*s) - 0.5)*0.01;                                                                        // rubber
  if (det < 8.5) return (fbm(p*2.0*s) - 0.5)*0.12 + (vnoise(p*12.0*s) - 0.5)*0.04 - smoothstep(0.12, 0.02, worley(p*1.5*s))*0.05; // concrete
  return 0.0; }
vec3 tone(vec3 c){ c *= uExpo; c = c/(1.0 + 0.22*c)*1.12; return pow(clamp(c, 0.0, 1.0), vec3(1.0/2.2)); }
float D_GGX(float nh, float a){ float a2 = a*a; float d = nh*nh*(a2 - 1.0) + 1.0; return a2/(3.14159*d*d); }
void main(){
  if (uShadow == 1) gPad = 18.0;
  vec2 s = (gl_FragCoord.xy/uRes - 0.5)*uSpan; s.y = -s.y; s += uOff; // screen position relative to the model origin, world units, y down
  float ca = cos(uPitch), sa = sin(uPitch), cy = cos(uYaw), sy = sin(uYaw);
  vec3 Dw = vec3(0.0, -ca, -sa), Ow = vec3(s.x, s.y*sa, -s.y*ca);          // view direction; a point of the pixel's ray (on the plane through the origin)
  mat3 W2M = mat3(cy, -sy, 0.0, sy, cy, 0.0, 0.0, 0.0, 1.0);            // world -> model (rotate by -yaw); columns listed
  vec3 O = W2M*Ow, D = W2M*Dw, L = normalize(W2M*uSun), V = -D;
  oC = vec4(0.0); oN = vec4(0.0); oH = vec4(0.0); oG = vec4(0.0); oT = vec4(0.0); oS = vec4(0.0);
  // ground shadow: the point of the ground under this pixel, shadowed toward the sun, plus contact occlusion
  if (uShadow == 1) { float tg = -O.z/D.z; vec3 g = O + D*tg; vec2 dc = g.xy - uBound.xy;
    if (dot(dc, dc) < (uBound.w*3.5 + 8.0)*(uBound.w*3.5 + 8.0)) {
      float sh = softShadow(g + vec3(0.0, 0.0, 0.05), L, 7.0, uBound.w*4.0 + 20.0);
      float oc = 0.0; for (int i = 1; i <= 4; i++){ float h = 1.2*float(i); float md = mapAll(g + vec3(0.0, 0.0, h)); if (md < gFar) oc += max(0.0, h - md)/h; }
      float a = (1.0 - sh)*0.62 + clamp(oc*0.2, 0.0, 0.45); oS = vec4(0.0, 0.0, 0.0, clamp(a*uMisc.y, 0.0, 0.9)); } return; }
  // march the visible layers inside the bounding sphere
  vec3 oc0 = O - uBound.xyz; float bq = dot(oc0, D), cq = dot(oc0, oc0) - uBound.w*uBound.w, disc = bq*bq - cq;
  if (disc < 0.0) return;
  float t = -bq - sqrt(disc), t1 = -bq + sqrt(disc), d = 1.0; bool hit = false;
  for (int i = 0; i < 160; i++){ vec3 p = O + D*t; d = mapVis(p); if (d < 0.004) { hit = true; break; } t += d*0.9; if (t > t1) break; }
  if (!hit) return;
  vec3 p = O + D*t; if (p.z < -0.02) return;
  if (HAS_OCC == 1) { float to = -bq - sqrt(disc), d2 = 1.0; for (int i = 0; i < 120; i++){ d2 = mapOcc(O + D*to); if (d2 < 0.004 || to > t) break; to += d2*0.9; } if (d2 < 0.004 && to < t - 0.05) return; }
  Mat M; colVis(p, M);
  float det = M.b.w;
  vec3 n0 = nrmVis(p, 0.02), n = n0;
  // curvature: convex edges wear, creases collect grime
  vec3 t1v = normalize(cross(n0, abs(n0.x) < 0.9 ? vec3(1,0,0) : vec3(0,1,0))), t2v = cross(n0, t1v); float ce = 0.22;
  float curv = (mapVis(p+t1v*ce) + mapVis(p-t1v*ce) + mapVis(p+t2v*ce) + mapVis(p-t2v*ce) - 4.0*d)/(ce*ce)*0.08;
  float edge = smoothstep(0.08, 0.6, curv), crease = smoothstep(-0.05, -0.5, curv);
  { vec2 e = vec2(0.03, 0.0); vec3 gr = vec3(detail(p+e.xyy, det)-detail(p-e.xyy, det), detail(p+e.yxy, det)-detail(p-e.yxy, det), detail(p+e.yyx, det)-detail(p-e.yyx, det))/(2.0*e.x);
    gr -= n*dot(gr, n); n = normalize(n - gr*1.4); }
  vec3 alb = M.a.rgb; float rough = M.a.w, metal = M.b.x, trim = M.c.w;
  float nz = fbm(p*0.35 + 3.0), nz2 = fbm(p*1.7 + 11.0);
  alb *= 0.86 + 0.28*nz;                                                     // large-scale variation
  float chip = edge*M.b.y*smoothstep(0.35, 0.7, nz2 + 0.25*vnoise(p*5.0));   // paint chipped off the edges
  if (det > 0.5 && det < 1.5) { alb = mix(alb, vec3(0.42, 0.41, 0.38), chip); rough = mix(rough, 0.7, chip); }
  else if (det > 1.5 && det < 2.5) { alb = mix(alb, vec3(0.2, 0.2, 0.21), chip); metal = mix(metal, 0.9, chip); rough = mix(rough, 0.35, chip); }
  else if (det > 2.5 && det < 3.5) { alb *= 1.0 + edge*0.6*M.b.y; rough = mix(rough, rough*0.6, edge); }
  else alb *= 1.0 + edge*0.25*M.b.y;
  float scr = (det > 0.5 && det < 3.5) ? scratches(p, 2.2*uMisc.w) : 0.0; alb = mix(alb, alb*1.6 + 0.05, scr*0.35);
  alb *= mix(1.0, 0.38, crease*M.b.z);                                       // grime in the creases
  float grime = smoothstep(0.55, 0.0, p.z/max(uBound.w*2.0, 1.0))*M.b.z;     // dirt rises from the ground
  alb *= 1.0 - 0.35*grime*smoothstep(0.3, 0.7, fbm(p*0.8 + 7.0));
  float dust = uDust*clamp(n.z*1.4 - 0.25, 0.0, 1.0)*smoothstep(0.25, 0.75, fbm(p*0.9 + 21.0) + 0.2*n.z);
  dust = max(dust, uDust*0.7*grime*smoothstep(0.4, 0.8, fbm(p*1.3)));
  alb = mix(alb, uDustC, dust*0.75); rough = mix(rough, 0.95, dust); metal *= 1.0 - dust;
  if (uRust > 0.0 && det > 1.5 && det < 3.5) { // runs from the edges and rivets down the walls, blotches on the tops
    float wall = 1.0 - smoothstep(0.25, 0.8, abs(n0.z)), run = smoothstep(0.44, 0.62, fbm(vec3(p.xy*0.75, p.z*0.09) + 31.0) + 0.1*crease), pat = smoothstep(0.5, 0.68, fbm(p*0.42 + 47.0) + 0.12*edge);
    float ru = uRust*clamp(mix(pat*0.8, run, wall), 0.0, 1.0)*(1.0 - dust)*smoothstep(0.2, 0.55, vnoise(p*3.1) + 0.25);
    alb = mix(alb, mix(vec3(0.12, 0.044, 0.016), vec3(0.018, 0.015, 0.013), smoothstep(0.35, 0.65, fbm(p*0.6 + 63.0))), ru*0.8); rough = mix(rough, 0.92, ru); metal *= 1.0 - ru*0.8; }
  if (uMisc.x > 0.0) { float l = dot(alb, vec3(0.3,0.5,0.2)); float soot = smoothstep(0.3, 0.7, fbm(p*0.6 + 3.0)); alb = mix(alb, vec3(l)*vec3(0.42,0.4,0.38), uMisc.x*0.8); alb *= mix(1.0, 0.35, soot*uMisc.x); rough = mix(rough, 0.9, uMisc.x); metal *= 1.0 - uMisc.x*0.7; }
  float ndl = dot(n, L), sh = dot(n0, L) > -0.2 ? softShadow(p + n0*0.06, L, 9.0, uBound.w*3.0 + 10.0) : 0.0, ao = mix(1.0, aoc(p, n0, max(uBound.w*0.03, 0.3)), uMisc.z);
  vec3 sunC = vec3(1.0, 0.93, 0.82)*2.6, skyC = vec3(0.56, 0.64, 0.78)*0.55, gndC = vec3(0.42, 0.36, 0.31)*0.32;
  // shading of an albedo with the shared light terms (used for the colour and the neutral trim layer)
  vec3 H = normalize(L + V); float nh = max(dot(n, H), 0.0), nv = max(dot(n, V), 0.02), nl = max(ndl, 0.0);
  float a = max(rough*rough, 0.02); float Dg = D_GGX(nh, a), k = (rough + 1.0)*(rough + 1.0)/8.0, Gs = nl/(nl*(1.0-k)+k) * nv/(nv*(1.0-k)+k);
  vec3 F0 = mix(vec3(0.04), alb, metal); vec3 F = F0 + (1.0 - F0)*pow(1.0 - max(dot(H, V), 0.0), 5.0);
  vec3 spec = Dg*Gs*F/max(4.0*nl*nv, 1e-3)*nl*sh;
  vec3 hemi = mix(gndC, skyC, 0.5 + 0.5*n.z)*ao;
  vec3 R = reflect(-V, n); vec3 env = mix(gndC*1.2, skyC*1.5, smoothstep(-0.2, 0.4, R.z))*ao;
  vec3 Fe = F0 + (max(vec3(1.0 - rough), F0) - F0)*pow(1.0 - nv, 5.0);
  vec3 diff = alb*(1.0 - metal);
  vec3 col = diff*(sunC*nl*sh + hemi) + sunC*spec + env*Fe*(1.0 - rough*0.7);
  float rim = pow(1.0 - nv, 3.0)*clamp(0.4 + 0.6*dot(normalize(n.xy + 1e-4), normalize(L.xy + 1e-4)), 0.0, 1.0);
  col += skyC*rim*0.6*ao;
  col += M.c.rgb;
  oC = vec4(tone(col), 1.0);
  // trim layer: same light on neutral paint
  if (trim > 0.02) { vec3 nb = vec3(0.62)*(1.0 - chip)*(mix(1.0, 0.38, crease*M.b.z)); nb = mix(nb, uDustC, dust*0.75); vec3 tc = nb*(sunC*nl*sh + hemi) + sunC*spec*0.6 + env*0.04; oT = vec4(tone(tc), clamp(trim*(1.0 - chip*0.8)*(1.0 - dust*0.7), 0.0, 1.0)); }
  // normals in world space
  mat3 M2W = mat3(cy, sy, 0.0, -sy, cy, 0.0, 0.0, 0.0, 1.0); vec3 nw = normalize(M2W*n);
  oN = vec4(nw*0.5 + 0.5, 1.0);
  oH = vec4(vec3(clamp(p.z/uZMax, 0.0, 1.0)), 1.0);
  vec3 em = M.c.rgb; float ea = clamp(max(em.r, max(em.g, em.b)), 0.0, 1.0); if (ea > 0.004) oG = vec4(pow(clamp(em/max(ea, 1e-3), 0.0, 1.0), vec3(1.0/2.2)), ea);
}`;

/* ---------- WebGL plumbing (one canvas, one framebuffer with six float-free RGBA8 targets) ---------- */
function p25gl() {
  if (P25.gl) return P25.gl; const cv = P25.cv = document.createElement('canvas'); cv.width = cv.height = 16;
  const gl = P25.gl = cv.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false, alpha: true }); if (!gl) throw new Error('no WebGL2');
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  P25.fbo = gl.createFramebuffer(); return gl;
}
function p25targets(w, h) {
  const gl = p25gl(); if (P25.size === w * 65536 + h) return; P25.size = w * 65536 + h;
  for (const t of P25.tex) gl.deleteTexture(t); P25.tex = [];
  gl.bindFramebuffer(gl.FRAMEBUFFER, P25.fbo);
  for (let i = 0; i < 6; i++) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); P25.tex.push(t); }
  gl.drawBuffers([0, 1, 2, 3, 4, 5].map(i => gl.COLOR_ATTACHMENT0 + i));
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer incomplete');
}
function p25program(key, src) {
  let pr = P25.prog.get(key); if (pr) return pr; const gl = p25gl();
  const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(sh); const ln = +(/ERROR: \d+:(\d+)/.exec(log) || [])[1]; throw new Error(key + ': ' + log + (ln ? '\n>> ' + s.split('\n')[ln - 1] : '')); } return sh; };
  pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, '#version 300 es\nlayout(location=0) in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }')); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, src)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(key + ' link: ' + gl.getProgramInfoLog(pr));
  pr.u = {}; for (const n of ['uRes', 'uSpan', 'uOff', 'uYaw', 'uPitch', 'uZMax', 'uExpo', 'uDust', 'uSun', 'uDustC', 'uBound', 'uMisc', 'uRust', 'uShadow', 'uTiltM', 'uTiltV']) pr.u[n] = gl.getUniformLocation(pr, n);
  P25.prog.set(key, pr); return pr;
}
function p25drop() { const gl = P25.gl; if (!gl) return; for (const p of P25.prog.values()) gl.deleteProgram(p); P25.prog.clear(); }
const P25_LAYERS = ['c', 'n', 'h', 'g', 't', 's'];
/* render one view: returns { c, n, h, g, t, s } ImageData-like Uint8 arrays (w x h, top row first) */
function p25render(pr, w, h, o) {
  const gl = p25gl(); p25targets(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, P25.fbo); gl.viewport(0, 0, w, h); gl.useProgram(pr); gl.disable(gl.BLEND);
  for (let i = 0; i < 6; i++) gl.clearBufferfv(gl.COLOR, i, [0, 0, 0, 0]);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = pr.u, sun = o.sun || P25.sun, dc = o.dustC || [0.36, 0.34, 0.32];
  gl.uniform2f(u.uRes, w, h); gl.uniform2f(u.uSpan, o.span[0], o.span[1]); gl.uniform2f(u.uOff, o.off[0], o.off[1]); gl.uniform1f(u.uYaw, o.yaw || 0); gl.uniform1i(u.uShadow, o.shadow ? 1 : 0);
  gl.uniform1f(u.uPitch, (o.pitch || P25.pitch) * Math.PI / 180); gl.uniform1f(u.uZMax, o.zmax); gl.uniform1f(u.uExpo, o.expo || 1); gl.uniform1f(u.uDust, o.dust == null ? 0.35 : o.dust);
  gl.uniform3f(u.uSun, sun[0], sun[1], sun[2]); gl.uniform3f(u.uDustC, Math.pow(dc[0], 2.2), Math.pow(dc[1], 2.2), Math.pow(dc[2], 2.2)); gl.uniform4f(u.uBound, o.bound[0], o.bound[1], o.bound[2], o.bound[3]);
  if (o.tilt) { gl.uniformMatrix3fv(u.uTiltM, false, o.tilt.R); gl.uniform3fv(u.uTiltV, o.tilt.t); } // row-major R listed as columns = its inverse
  const mi = o.misc || {}; gl.uniform4f(u.uMisc, mi.char || 0, mi.shadow == null ? 1 : mi.shadow, mi.ao == null ? 1 : mi.ao, mi.det || 1); gl.uniform1f(u.uRust, mi.rust || 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  const out = {};
  for (let i = 0; i < 6; i++) { if (o.shadow ? i !== 5 : i === 5) continue; gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); const buf = new Uint8ClampedArray(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    const flip = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) flip.set(buf.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); out[P25_LAYERS[i]] = flip; }
  return out;
}
function p25canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
/* downsample by ss with a box filter (alpha-weighted for colour-like layers, plain for the shadow) */
function p25down(buf, w, h, ss, weighted) {
  const W = w / ss, H = h / ss, out = new Uint8ClampedArray(W * H * 4), n = ss * ss;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) { const k = ((y * ss + j) * w + x * ss + i) * 4, al = buf[k + 3]; const wt = weighted ? al : 255; r += buf[k] * wt; g += buf[k + 1] * wt; b += buf[k + 2] * wt; a += al; }
    const o = (y * W + x) * 4, den = weighted ? Math.max(a, 1) : 255 * n; out[o] = r / den; out[o + 1] = g / den; out[o + 2] = b / den; out[o + 3] = a / n; }
  return out;
}

/* crop the layers of one view to the coverage of layer `by`; (ax, ay) = the model origin in px */
function p25crop(L, ks, by, pw, ph, ax, ay, thr) {
  let x0 = pw, y0 = ph, x1 = -1, y1 = -1; const b = L[by];
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if (b[(y * pw + x) * 4 + 3] > thr) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) { x0 = y0 = x1 = y1 = 0; }
  x0 = Math.max(0, x0 - 1); y0 = Math.max(0, y0 - 1); x1 = Math.min(pw - 1, x1 + 1); y1 = Math.min(ph - 1, y1 + 1);
  const w = x1 - x0 + 1, h = y1 - y0 + 1, d = {};
  for (const k of ks) { const c = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) c.set(L[k].subarray(((y0 + y) * pw + x0) * 4, ((y0 + y) * pw + x0 + w) * 4), y * w * 4); d[k] = c; }
  return { w, h, ox: +(ax - x0).toFixed(2), oy: +(ay - y0).toFixed(2), d };
}
/* shelf packing, tallest first; sets x, y on every cell and returns the atlas size */
function p25pack(cells, maxW, al) { // al: cells start on multiples of al px with at least al/2 px between them (layers saved smaller don't bleed)
  if (al) { const cs = cells.map(c => ({ w: Math.ceil((c.w + al / 2) / al) * al - 1, h: Math.ceil((c.h + al / 2) / al) * al - 1 })), S = p25pack(cs, maxW - al); cells.forEach((c, i) => { c.x = cs[i].x; c.y = cs[i].y; }); return [Math.ceil(S[0] / al) * al, Math.ceil(S[1] / al) * al]; }
  const order = cells.map((c, i) => i).sort((a, b) => cells[b].h - cells[a].h); let x = 0, y = 0, rowH = 0, W = 0;
  for (const i of order) { const c = cells[i]; if (x && x + c.w + 1 > maxW) { x = 0; y += rowH + 1; rowH = 0; } c.x = x; c.y = y; x += c.w + 1; rowH = Math.max(rowH, c.h); W = Math.max(W, x); }
  return [W, y + rowH];
}

/* ---------- atlas baking ----------
   spec: {
     name,                      // file stem, e.g. 'p25-sol-rifle-m'
     cells: n,                  // number of cells
     model: i => P25Model,      // model of cell i (models with the same key share a compiled shader: give key: i => string)
     key: i => string,          // shader cache key (default: one shader for all cells)
     yaw: i => radians,         // facing of cell i in the world (0 = east, PI/2 = south, clockwise on screen)
     vis: ['body'], occ: [], ctx: [],
     ppu: 6,                    // pixels per world unit
     ss: 2,                     // supersampling
     layers: 'cnhgts',          // which layers to write (g and t are skipped automatically when empty)
     dust, dustC, sun, expo, misc, pitch,
     q, qn,                     // WebP quality of the colour (0.9) and normal (0.85) layers
     small: 1,                  // normals and height at half size, glow at a quarter (saves graphics memory; the runtime copes);
                                // or { al, n, h, g }: these divisors instead, al a common multiple of them. sd: divisor of the shadow (4)
     tilt: i => [rx,ry,rz,up],  // turn the whole model (tumbling bodies, wrecks) without a new shader; tiltAt: the point it turns about
     pad: 2,                    // world units of margin around the content
     fit: 1,                    // try sheet widths up to maxW and keep the smallest sheet
   }
   Writes <name>.webp (colour), <name>-n.webp, <name>-h.webp, <name>-g.webp, <name>-t.webp, <name>-s.webp and returns the layout
   { cells: [[x, y, w, h, ox, oy], ...] (ox, oy = the model origin on the ground, in px from the cell's top-left), ppu, zmax, w, h, layers }.
   c, n, h, g and t share one packing; the soft shadow has its own cells (scells, sppu px per world unit). */
async function p25atlas(spec, emit) {
  const t0 = performance.now(), n = spec.cells, ppu = spec.ppu || 6, ss = spec.ss || 2, pitch = (spec.pitch || P25.pitch) * Math.PI / 180, ca = Math.cos(pitch), sa = Math.sin(pitch);
  const vis = spec.vis || ['main'], occ = spec.occ || [], ctx = spec.ctx || [], keyOf = spec.key || (() => 'all'), want = spec.layers || 'cnhgts';
  /* spec.tilt(i) = [rx, ry, rz, lift]: the model turned by these degrees about spec.tiltAt (default the origin), then raised by lift */
  const tiltOf = i => { const [rx, ry, rz, up] = spec.tilt(i), R = p25rot(rx, ry, rz), q = spec.tiltAt || [0, 0, 0], v = p25mv(R, q); return { R, t: [q[0] - v[0], q[1] - v[1], q[2] - v[2] + (up || 0)] }; };
  const tl = spec.tilt ? (b, i) => { const T = tiltOf(i), c = p25mv(T.R, b.c).map((v, k) => v + T.t[k]); return Object.assign({}, b, { c, zmax: c[2] + b.r }); } : null;
  const cells = [], scells = []; let zmax = 0.01, models = [];
  for (let i = 0; i < n; i++) { const M = spec.model(i); models.push(M); zmax = Math.max(zmax, tl ? tl(M.bounds(vis), i).zmax : M.bounds(vis).zmax); }
  zmax = Math.ceil(zmax * 1.02 + 0.5);
  for (let i = 0; i < n; i++) {
    const M = models[i], key = spec.name + ':' + keyOf(i), pr = p25program(key, p25shader(M, vis, occ, ctx, !!spec.tilt)), yaw = spec.yaw ? spec.yaw(i) : i / n * Math.PI * 2;
    const bv0 = M.bounds(vis), ba0 = M.bounds([...new Set([...vis, ...occ, ...ctx])]), bv = tl ? tl(bv0, i) : bv0, ba = tl ? tl(ba0, i) : ba0, pad = spec.pad == null ? 2 : spec.pad;
    // screen rectangle of the visible bound (any yaw) and of its ground shadow (a sun-swept copy): conservative, cropped afterwards
    const R = bv.r, cxw = Math.hypot(bv.c[0], bv.c[1]), sx0 = -cxw - R - pad, sx1 = cxw + R + pad;
    const top = -(bv.c[2] + R) * ca - cxw * sa - R * sa - pad, bot = (cxw + R) * sa + pad;
    const hs = pad + 16, sun = spec.sun || P25.sun, sl = Math.min(4, Math.hypot(sun[0], sun[1]) / Math.max(sun[2], 0.2)) * bv.zmax;
    const gx0 = Math.min(sx0, -cxw - R + sun[0] * sl / Math.hypot(sun[0], sun[1]) * -1 - pad), gx1 = Math.max(sx1, cxw + R + Math.abs(sun[0]) / Math.hypot(sun[0], sun[1]) * sl + hs);
    const gy0 = Math.min(top, -(cxw + R) * sa - Math.abs(sun[1]) / Math.hypot(sun[0], sun[1]) * sl * sa - pad), gy1 = Math.max(bot, (cxw + R) * sa + Math.abs(sun[1]) / Math.hypot(sun[0], sun[1]) * sl * sa + pad);
    const X0 = (spec.layers || 'cnhgts').includes('s') ? gx0 : sx0, X1 = want.includes('s') ? gx1 : sx1, Y0 = want.includes('s') ? gy0 : top, Y1 = want.includes('s') ? gy1 : bot;
    const pw = Math.ceil((X1 - X0) * ppu), ph = Math.ceil((Y1 - Y0) * ppu), W = pw * ss, H = ph * ss;
    const span = [pw / ppu, ph / ppu], off = [X0 + span[0] / 2, Y0 + span[1] / 2];
    const view = { span, off, yaw, pitch: spec.pitch, zmax, bound: [ba.c[0], ba.c[1], ba.c[2], ba.r + 0.5], dust: spec.dust, dustC: spec.dustC, sun: spec.sun, expo: spec.expo, misc: spec.misc, tilt: tl ? tiltOf(i) : null };
    const raw = p25render(pr, W, H, view), L = {}; for (const k of P25_LAYERS) if (raw[k]) L[k] = p25down(raw[k], W, H, ss, true);
    cells.push(p25crop(L, ['c', 'n', 'h', 'g', 't'], 'c', pw, ph, -X0 * ppu, -Y0 * ppu, 2));
    if (want.includes('s')) { // the shadow is soft and reaches far: its own cells, at a quarter of the density
      const sd = spec.sd || 4, sw = Math.ceil(pw / sd), shh = Math.ceil(ph / sd), sp = [sw * sd / ppu, shh * sd / ppu];
      const S = p25down(p25render(pr, sw * 2, shh * 2, Object.assign({}, view, { shadow: true, span: sp, off: [X0 + sp[0] / 2, Y0 + sp[1] / 2] })).s, sw * 2, shh * 2, 2, false);
      scells.push(p25crop({ s: S }, ['s'], 's', sw, shh, -X0 * ppu / sd, -Y0 * ppu / sd, 5)); }
    if (keyOf(i + 1 < n ? i + 1 : i) !== keyOf(i)) p25drop();
  }
  const al = spec.small ? spec.small.al || 4 : 0; let mw = spec.maxW || 4096;
  if (spec.fit) { let bA = 1e12; for (let m = 1000, top = mw; m <= top; m += 24) { const [w, h] = p25pack(cells, m, al); if (h <= 4096 && w * h < bA) { bA = w * h; mw = m; } } } // the sheet width that wastes least
  const [AW, AH] = p25pack(cells, mw, al), [SW, SH] = scells.length ? p25pack(scells, 2048) : [0, 0];
  const some = k => want.includes(k) && cells.some(c => c.d[k].some((v, j) => (j & 3) === 3 && v > 3)), has = { c: true, n: true, h: true, s: scells.length > 0, g: some('g'), t: some('t') };
  const files = {};
  for (const k of P25_LAYERS) { if (!has[k] || !want.includes(k)) continue; const cv = k === 's' ? p25canvas(SW, SH) : p25canvas(AW, AH), g = cv.getContext('2d'); for (const c of k === 's' ? scells : cells) g.putImageData(new ImageData(c.d[k], c.w, c.h), c.x, c.y);
    const cut = spec.small ? (spec.small.al ? spec.small : { n: 2, h: 2, g: 4 })[k] || 1 : 1, cs = cut > 1 ? p25canvas(cv.width / cut, cv.height / cut) : cv; if (cut > 1) { const g2 = cs.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(cv, 0, 0, cs.width, cs.height); }
    const file = spec.name + (k === 'c' ? '' : '-' + k) + '.webp'; files[k] = file; await emit(file, cs.toDataURL('image/webp', k === 'c' ? (spec.q || 0.9) : k === 'n' ? (spec.qn || 0.85) : 0.86)); }
  const row = c => [c.x, c.y, c.w, c.h, c.ox, c.oy], lay = { cells: cells.map(row), scells: scells.map(row), sppu: ppu / (spec.sd || 4), ppu, zmax, w: AW, h: AH, n, layers: Object.keys(files).join(''), pitch: spec.pitch || P25.pitch };
  console.log(spec.name, n, 'cells', AW + 'x' + AH, ((performance.now() - t0) / 1000).toFixed(1) + ' s');
  return lay;
}
/* contact sheet of chosen cells (colour over shadow on a mid grey, with the normal and height layers beside) for checking a bake */
function p25sheet(lay, imgs, pick, bg = '#59554f') {
  const cs = pick.map(i => [lay.cells[i], lay.scells[i]]), pad = 8, box = cs.map(([c, s]) => { const f = lay.ppu / lay.sppu; let l = c[4], t = c[5], r = c[2] - c[4], b = c[3] - c[5]; if (s && imgs.s) { l = Math.max(l, s[4] * f); t = Math.max(t, s[5] * f); r = Math.max(r, (s[2] - s[4]) * f); b = Math.max(b, (s[3] - s[5]) * f); } return { l, t, r, b, f }; });
  const W = cs.reduce((a, [c], i) => a + box[i].l + box[i].r + c[2] * 2 + 24, pad), H = Math.max(...box.map(b => b.t)) + Math.max(...box.map(b => b.b)) + 16, base = Math.max(...box.map(b => b.t)) + 8, cv = p25canvas(W, H), g = cv.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, W, H); let x = pad;
  cs.forEach(([c, s], i) => { const [sx, sy, w, h, ox, oy] = c, b = box[i], X = x + b.l;
    if (s && imgs.s) g.drawImage(imgs.s, s[0], s[1], s[2], s[3], X - s[4] * b.f, base - s[5] * b.f, s[2] * b.f, s[3] * b.f);
    g.drawImage(imgs.c, sx, sy, w, h, X - ox, base - oy, w, h); x += b.l + b.r + 4;
    for (const k of ['n', 'h']) { if (!imgs[k]) continue; const q = imgs[k].width / imgs.c.width; g.drawImage(imgs[k], sx * q, sy * q, w * q, h * q, x, base - oy, w, h); x += w + 4; } x += 8; });
  return cv;
}
