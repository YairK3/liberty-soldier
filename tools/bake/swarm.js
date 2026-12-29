/* Swarm baker core (runs in the page; loaded by tools/bake/swarm-run.mjs before swarm-models.js).
   Every creature is a real 3D form: a signed distance field assembled from ellipsoids, round cones and carves by the small
   DSL below (class Model), compiled to a GLSL fragment shader and ray-marched straight down (the game camera) in WebGL2.
   Each atlas cell is one yaw of the model, lit in SCREEN space: key light from the top-left raised ~45 degrees (warm), a dim
   cool fill from the bottom-right, sky ambient with SDF ambient occlusion, SDF soft shadows, a two-lobe chitin specular,
   subsurface for sacs and thin parts, and procedural surface detail (pitting, ridges, mottling) as bump + albedo.
   Units: 1 = the unit's hitbox radius (ALIENS[type].r). Model frame: +x forward, +z up, ground at z = 0. */
'use strict';
const SW = { gl: null, cv: null, prog: new Map(), quad: null };
const f4 = v => (Math.abs(v) < 1e-6 ? 0 : v).toFixed(5).replace(/0+$/, '').replace(/\.$/, '.0');
const v3 = a => `vec3(${f4(a[0])},${f4(a[1])},${f4(a[2])})`;
const v4 = a => `vec4(${f4(a[0])},${f4(a[1])},${f4(a[2])},${f4(a[3])})`;
const srgb = c => c.map(v => Math.pow(v, 2.2));
function hex(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
function rotM(rx, ry, rz) { // degrees; R = Rz * Ry * Rx (roll about x, pitch about y, yaw about z); returns row-major 3x3
  const a = rx * Math.PI / 180, b = ry * Math.PI / 180, c = rz * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, -sb, cb * sa, cb * ca];
}
const mulMV = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const mulMM = (a, b) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]); return o; };

/* ---------- materials ----------
   col (sRGB 0..1), gloss 0..1 (lobe tightness), spec (strength), sss (0 = opaque .. 1 = glowing translucent sac), bump (detail relief),
   iri (thin-film sheen), emis [r,g,b] (linear, can exceed 1), pit / ridge / mott (detail pattern weights), wet (sharp wet highlights) */
const MATS = {};
function mat(name, o) { MATS[name] = Object.assign({ col: [0.5, 0.5, 0.5], gloss: 0.5, spec: 0.5, sss: 0, bump: 0.5, iri: 0, emis: [0, 0, 0], pit: 0.3, ridge: 0, mott: 0.4, wet: 0.3, wear: 0.5 }, o); if (typeof o.col === 'string') MATS[name].col = hex(o.col); MATS[name].id = Object.keys(MATS).length - 1; }

/* ---------- model DSL ---------- */
class Model {
  constructor(name) { this.name = name; this.layers = { r: [], f: [] }; this.cur = 'f'; this.tf = null; this.def = {}; }
  /* a body part: selects the layer; in a corpse build (this.dead) the part is rolled on its side, dropped onto its belly and kinked at the waist */
  part(l, fn) { this.L(l); const D = this.dead; if (!D) { fn(); return this; }
    this.frame([D.piv, 0, 0.3], [D.roll, 0, 0], () => this.frame([D.piv, 0, 0.3], [0, l === 'r' ? D.pitch : 0, l === 'r' ? D.kink : -D.kink * 0.35], fn), [0, 0, -D.drop]); return this; }
  L(l) { this.cur = l; if (!this.layers[l]) this.layers[l] = []; return this; }
  with(o, fn) { const d = this.def; this.def = Object.assign({}, d, o); fn(); this.def = d; return this; } // default options for a block
  /* frame: every primitive added inside fn is transformed by rotation (deg) about pivot then translation */
  frame(piv, rot, fn, move) { const prev = this.tf, R = rotM(rot[0], rot[1], rot[2]), t = { R, piv, mv: move || [0, 0, 0] };
    this.tf = prev ? { chain: [t, ...(prev.chain || [prev])] } : t; fn(); this.tf = prev; return this; }
  _pt(p) { let ts = this.tf ? (this.tf.chain || [this.tf]) : []; let q = p; for (const t of ts) { const d = [q[0] - t.piv[0], q[1] - t.piv[1], q[2] - t.piv[2]], r = mulMV(t.R, d); q = [r[0] + t.piv[0] + t.mv[0], r[1] + t.piv[1] + t.mv[1], r[2] + t.piv[2] + t.mv[2]]; } return q; }
  _rot(R) { let ts = this.tf ? (this.tf.chain || [this.tf]) : []; let M = R; for (const t of ts) M = mulMM(t.R, M); return M; }
  _add(p) { this.layers[this.cur].push(p); return this; }
  /* o: { m: material, k: smooth-union radius, sym: mirror in y, sub: carve (m = cavity material), rot: [rx,ry,rz], tint: number|[r,g,b], grad: darkening toward local -x } */
  ell(c, r, o = {}) { o = Object.assign({}, this.def, o); const R = this._rot(rotM(...(o.rot || [0, 0, 0]))); return this._add({ t: 'e', c: this._pt(c), r, R, o }); }
  cone(a, b, ra, rb, o = {}) { o = Object.assign({}, this.def, o); return this._add({ t: 'c', a: this._pt(a), b: this._pt(b), ra, rb, o }); }
  chain(pts, rad, o = {}) { for (let i = 0; i + 1 < pts.length; i++) this.cone(pts[i], pts[i + 1], rad[i], rad[i + 1], Object.assign({}, o, i ? { k: Math.max(o.k || 0, 0.01), self: true } : {})); return this; }
  box(c, r, rd, o = {}) { o = Object.assign({}, this.def, o); const R = this._rot(rotM(...(o.rot || [0, 0, 0]))); return this._add({ t: 'b', c: this._pt(c), r, rd, R, o }); }
  /* overlapping dorsal plates along a spine: n shingles from x0 to x1; w(u), h(u), z(u) give half-width, dome height and centre height at u = 0..1 */
  plates(n, x0, x1, w, h, z, o = {}) { const dx = (x1 - x0) / n;
    for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, x = x0 + dx * (i + 0.5), len = Math.abs(dx) * (o.over || 0.95);
      this.ell([x, 0, z(u)], [len, w(u), h(u)], Object.assign({ rot: [0, o.tilt == null ? 9 : o.tilt, 0], k: o.k == null ? 0.012 : o.k, grad: o.grad == null ? 0.45 : o.grad }, o, { tint: o.tintf ? o.tintf(i, u) : o.tint })); }
    return this; }
  bounds(l) { // bounding circle about a point on the body axis: { cx, rad, zmax }
    const P = l === 'all' ? [...this.layers.r, ...this.layers.f, ...(this.layers.x || [])] : this.layers[l]; let x0 = 1e9, x1 = -1e9, zmax = 0; const S = [];
    for (const p of P) { if (p.o.sub) continue; const add = (c, r) => { S.push([c, r]); if (p.o.sym) S.push([[c[0], -c[1], c[2]], r]); x0 = Math.min(x0, c[0] - r); x1 = Math.max(x1, c[0] + r); zmax = Math.max(zmax, c[2] + r); };
      if (p.t === 'e' || p.t === 'b') { // tight-ish: sample the axes' end points
        const rr = p.t === 'b' ? p.r.map(v => v + p.rd) : p.r; for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) { const e = [0, 0, 0]; e[ax] = s * rr[ax]; const w = mulMV(p.R, e); add([p.c[0] + w[0], p.c[1] + w[1], p.c[2] + w[2]], 0.02); } }
      else { add(p.a, p.ra); add(p.b, p.rb); } }
    const cx = (x0 + x1) / 2; let rad = 0; for (const [c, r] of S) rad = Math.max(rad, Math.hypot(c[0] - cx, c[1]) + r);
    return { cx, rad, zmax }; }
}

/* ---------- GLSL generation ---------- */
function primDist(p, i) { // GLSL expression for the distance of primitive p at point P (Q = P mirrored in y)
  const P = p.o.sym ? 'Q' : 'P';
  if (p.t === 'e') { const R = p.R, ident = Math.abs(R[0] - 1) < 1e-6 && Math.abs(R[4] - 1) < 1e-6 && Math.abs(R[8] - 1) < 1e-6;
    // local = R^T (P - c); GLSL mat3 is column-major, so mat3(rows of R^T as columns) = listing R row-major gives R^T... we need M with M*v = R^T v: columns of M = rows of R
    const m = ident ? '' : `mat3(${[R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7], R[8]].map(f4).join(',')})*`;
    return `sdEll(${m}(${P}-${v3(p.c)}),${v3(p.r)})`; }
  if (p.t === 'b') { const R = p.R; const m = `mat3(${[R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7], R[8]].map(f4).join(',')})*`;
    return `sdBox(${m}(${P}-${v3(p.c)}),${v3(p.r)},${f4(p.rd)})`; }
  return `sdCone(${P},${v3(p.a)},${v3(p.b)},${f4(p.ra)},${f4(p.rb)})`;
}
function primDistD(p, i) { const e = primDist(p, i); return p.o.disp ? `(${e}+(${p.o.disp.replace(/\bP\b/g, p.o.sym ? 'Q' : 'P')}))` : e; }
function primLocalX(p) { // expression for a -1..1 coordinate along the primitive's long axis (for the plate gradient)
  const P = p.o.sym ? 'Q' : 'P';
  if (p.t === 'e' || p.t === 'b') { const R = p.R; return `dot(${v3([R[0], R[3], R[6]])},${P}-${v3(p.c)})/${f4(p.r[0])}`; }
  const d = [p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]], l2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  return `(dot(${v3(d)},${P}-${v3(p.a)})/${f4(l2)}*2.0-1.0)`;
}
function matIndex(used, name) { if (!MATS[name]) throw new Error('unknown material ' + name); let i = used.indexOf(name); if (i < 0) { used.push(name); i = used.length - 1; } return i; }
function genLayer(model, l, used) {
  const P = model.layers[l] || [], b = P.length ? model.bounds(l) : { cx: 0, rad: 0, zmax: 0 };
  let dist = `float map_${l}(vec3 P){\n`, col = `float col_${l}(vec3 P, out Mat M){\n`;
  if (!P.length) return { dist: dist + ' return 1e9; }\n', col: col + ' M = MATS[0]; return 1e9; }\n', b };
  const bc = `vec3(${f4(b.cx)},0.0,${f4(b.zmax / 2)})`, br = f4(Math.hypot(b.rad, b.zmax / 2) + 0.02);
  dist += ` float bb = length(P-${bc})-${br}; if (bb > 0.3) return bb;\n vec3 Q = vec3(P.x, abs(P.y), P.z); float d = 1e9, e;\n`;
  col += ` vec3 Q = vec3(P.x, abs(P.y), P.z); float d = 1e9, e, h; Mat m; M = MATS[0];\n`;
  P.forEach((p, i) => {
    const k = p.o.k || 0, e = primDistD(p, i), mi = matIndex(used, p.o.m || 'chitin');
    let mexp = `MATS[${mi}]`;
    col += ` e = ${e}; m = ${mexp};`;
    if (p.o.tint != null) { const t = typeof p.o.tint === 'number' ? [p.o.tint, p.o.tint, p.o.tint] : p.o.tint; col += ` m.a.rgb *= ${v3(t)};`; }
    if (p.o.grad) col += ` m.a.rgb *= mix(${f4(1 - p.o.grad)}, 1.0, smoothstep(-1.0, 0.2, ${primLocalX(p)}));`;
    if (p.o.sub) {
      dist += k ? ` e = ${e}; d = smax(d, -e, ${f4(k)});\n` : ` d = max(d, -(${e}));\n`;
      col += ` h = clamp(0.5 - 0.5*(d + e)/${f4(Math.max(k, 0.004))}, 0.0, 1.0); d = mix(d, -e, h) + ${f4(k)}*h*(1.0-h); mixMat(M, m, h);\n`;
    } else if (k) {
      dist += ` e = ${e}; d = smin(d, e, ${f4(k)});\n`;
      col += ` h = clamp(0.5 + 0.5*(d - e)/${f4(k)}, 0.0, 1.0); d = mix(d, e, h) - ${f4(k)}*h*(1.0-h); mixMat(M, m, h);\n`;
    } else {
      dist += ` d = min(d, ${e});\n`;
      col += ` if (e < d) { d = e; M = m; }\n`;
    }
  });
  return { dist: dist + ' return d; }\n', col: col + ' return d; }\n', b };
}
const GLSL_HEAD = `#version 300 es
precision highp float;
struct Mat { vec4 a; vec4 b; vec4 c; vec4 d; }; // a: albedo(linear) gloss | b: spec sss bump iri | c: emis rgb, wet | d: pit ridge mott -
void mixMat(inout Mat M, Mat m, float h){ M.a = mix(M.a, m.a, h); M.b = mix(M.b, m.b, h); M.c = mix(M.c, m.c, h); M.d = mix(M.d, m.d, h); }
float sdEll(vec3 p, vec3 r){ float k0 = length(p/r); float k1 = length(p/(r*r)); return k0*(k0-1.0)/max(k1, 1e-5); }
float sdBox(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b; return length(max(q,0.0)) + min(max(q.x,max(q.y,q.z)),0.0) - r; }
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
function genShader(model, vis, opts = {}) { // vis: 'r' | 'f' | 'all' (what the camera sees); shadows and AO always use the whole model
  const used = ['chitin'], L = {}; const names = Object.keys(model.layers).filter(l => model.layers[l].length);
  for (const l of names) L[l] = genLayer(model, l, used);
  const visL = vis === 'all' ? names : [vis];
  let src = GLSL_HEAD;
  src += `const Mat MATS[${used.length}] = Mat[${used.length}](\n` + used.map(n => { const m = MATS[n], c = srgb(m.col);
    return ` Mat(${v4([c[0], c[1], c[2], m.gloss])}, ${v4([m.spec, m.sss, m.bump, m.iri])}, ${v4([m.emis[0], m.emis[1], m.emis[2], m.wet])}, ${v4([m.pit, m.ridge, m.mott, m.wear])})`; }).join(',\n') + ');\n';
  for (const l of names) src += L[l].dist + L[l].col;
  src += `float mapAll(vec3 P){ float d = P.z + ${f4(opts.ground == null ? 0 : opts.ground)}; ${names.map(l => `d = min(d, map_${l}(P));`).join(' ')} return d; }\n`;
  src += `float mapVis(vec3 P){ float d = 1e9; ${visL.map(l => `d = min(d, map_${l}(P));`).join(' ')} return d; }\n`;
  src += `float mapOver(vec3 P){ ${vis === 'f' && names.includes('r') ? 'return map_r(P);' : 'return 1e9;'} }\n`;
  src += `void colVis(vec3 P, out Mat M){ float d = 1e9, e; Mat m; M = MATS[0]; ${visL.map(l => `e = col_${l}(P, m); if (e < d) { d = e; M = m; }`).join(' ')} }\n`;
  src += GLSL_MAIN;
  return { src, bounds: Object.fromEntries(names.map(l => [l, L[l].b])) };
}
const GLSL_MAIN = `
uniform vec2 uRes; uniform float uSpan; uniform vec2 uCen; uniform float uYaw; uniform int uMode; uniform float uZTop;
uniform float uPitch; uniform float uZC; uniform float uT0; // 2.5D: camera pitch above the horizon (radians, 0 = straight down), cell-centre height, ray start distance
uniform mat3 uTum; uniform float uTumZ; uniform highp int uTumOn; uniform float uHB; // uHB: added to the height in shape cells (radii), so it stays above 0. uTum: 2.5D bodies thrown through the air: the whole model turned by uTum about the point (0, 0, uTumZ)
uniform vec3 uTone; // x = char (corpse), y = exposure, z = desaturate
out vec4 o;
vec3 nrmVis(vec3 p){ vec2 e = vec2(0.0035, 0.0); return normalize(vec3(mapVis(p+e.xyy)-mapVis(p-e.xyy), mapVis(p+e.yxy)-mapVis(p-e.yxy), mapVis(p+e.yyx)-mapVis(p-e.yyx))); }
float shadow25(vec3 ro, vec3 rd, float k){ float res = 1.0, t = 0.03; for (int i = 0; i < 130; i++){ float h = mapAll(ro + rd*t); if (h < 0.26) res = min(res, max(k*h/t, h/0.26)); t += clamp(h*0.8, 0.012, 0.16); if (res < 0.003 || t > 7.5) break; } return clamp(res, 0.0, 1.0); } // 2.5D: longer reach for bodies carried high, no step at the penumbra's cut-off
float shadow(vec3 ro, vec3 rd, float k){ if (uPitch > 0.0) return shadow25(ro, rd, k); float res = 1.0, t = 0.03; for (int i = 0; i < 56; i++){ float h = mapAll(ro + rd*t); if (h < 0.26) res = min(res, k*h/t); t += clamp(h*0.8, 0.012, 0.12); if (res < 0.003 || t > 4.5) break; } return clamp(res, 0.0, 1.0); }
float aoc(vec3 p, vec3 n){ float oc = 0.0, s = 1.0; for (int i = 1; i <= 5; i++){ float h = 0.012 + 0.07*float(i); oc += (h - mapAll(p + n*h))*s; s *= 0.8; } return clamp(1.0 - 1.7*oc, 0.0, 1.0); }
float detail(vec3 p, Mat M){ // procedural relief in model units (positive = raised)
  float pit = smoothstep(0.34, 0.08, worley(p*34.0));
  float rid = abs(sin(p.y*52.0 + 3.0*fbm(p*4.0)));
  float gr = fbm(p*vec3(14.0, 30.0, 30.0));
  return -M.d.x*pit*0.007 + M.d.y*(1.0 - rid*rid)*0.005 + (gr - 0.5)*0.012*M.d.z + (fbm(p*70.0) - 0.5)*0.003; }
vec3 tone(vec3 c){ c *= uTone.y; c = c/(1.0 + 0.25*c)*1.16; return pow(clamp(c, 0.0, 1.0), vec3(1.0/2.2)); }
void main(){
  vec2 s = (gl_FragCoord.xy/uRes - 0.5)*uSpan; s.y = -s.y; // screen coordinates relative to the cell centre, y down
  float cy = cos(uYaw), sy = sin(uYaw);
  vec2 m = vec2(cy*s.x + sy*s.y, -sy*s.x + cy*s.y) + uCen; // model xy under this pixel
  vec3 Ls = normalize(vec3(-0.62, -0.78, 1.05)); // key light in screen space: top-left, raised
  vec3 Fs = normalize(vec3(0.7, 0.55, 0.45));    // cool fill from the bottom-right
  if (uPitch > 0.0) Ls = normalize(vec3(-0.5, 0.3, 0.81)); // the 2.5D sun: CAM25.SUN / V25.SUN (docs/25d.md)
  vec3 L = vec3(cy*Ls.x + sy*Ls.y, -sy*Ls.x + cy*Ls.y, Ls.z), F = vec3(cy*Fs.x + sy*Fs.y, -sy*Fs.x + cy*Fs.y, Fs.z);
  // the view ray in model space: straight down (top-down bake) or an orthographic camera pitched uPitch above the horizon (2.5D bake).
  // 2.5D: world x = screen x, world y = down the screen; screen y = y*sin(p) - z*cos(p); the cell centre is the world point (0, 0, uZC).
  vec3 ro, rd, V; float tMax;
  if (uPitch > 0.0) { float cp = cos(uPitch), sp = sin(uPitch); vec3 dw = vec3(0.0, -cp, -sp), dn = vec3(0.0, sp, -cp);
    vec3 ow = vec3(s.x, 0.0, uZC) + s.y*dn - dw*uT0;
    ro = vec3(cy*ow.x + sy*ow.y, -sy*ow.x + cy*ow.y, ow.z); rd = vec3(cy*dw.x + sy*dw.y, -sy*dw.x + cy*dw.y, dw.z); tMax = 2.0*uT0; }
  else { ro = vec3(m, uZTop); rd = vec3(0.0, 0.0, -1.0); tMax = uZTop + 0.02; }
  vec3 up = vec3(0.0, 0.0, 1.0);
  if (uTumOn == 1) { mat3 I = transpose(uTum); vec3 c = vec3(0.0, 0.0, uTumZ); ro = I*(ro - c) + c; rd = I*rd; L = I*L; F = I*F; up = I*up; } // turn the camera and the lights the other way
  V = -rd;
  if (uMode == 2) { // ground shadow: key-light shadow + contact occlusion on the ground plane, faded out toward the cell edge
    vec3 g = ro + rd*(-ro.z/rd.z); g.z = 0.0; float sh = shadow(g + vec3(0,0,0.01), L, 6.0);
    float oc = 0.0; for (int i = 1; i <= 4; i++){ float h = (uPitch > 0.0 ? 0.075 : 0.1)*float(i); oc += max(0.0, h - mapVis(g + vec3(0,0,h)))/h; }
    float a = (1.0 - sh)*0.6 + clamp(oc*0.22, 0.0, 0.5); a *= uPitch > 0.0 ? smoothstep(0.5, 0.46, max(abs(s.x), abs(s.y))/uSpan) : smoothstep(0.5, 0.36, length(s)/uSpan);
    o = vec4(0.0, 0.0, 0.0, clamp(a, 0.0, 0.85)); return; }
  float t = 0.0, d = 1.0; bool hit = false;
  for (int i = 0; i < 160; i++){ d = mapVis(ro + rd*t); if (d < 0.0012) { hit = true; break; } t += d*0.85; if (t > tMax) break; }
  if (!hit) { o = vec4(0.0); return; }
  vec3 p = ro + rd*t; if (p.z < 0.0 && uTumOn == 0) { o = vec4(0.0); return; }
  { float t2 = 0.0, d2 = 1.0; for (int i = 0; i < 90; i++){ d2 = mapOver(ro + rd*t2); if (d2 < 0.002 || t2 > t) break; t2 += d2*0.9; } if (d2 < 0.002 && t2 < t - 0.05) { o = vec4(0.0); return; } }
  Mat M; colVis(p, M);
  vec3 n = nrmVis(p), n0 = n;
  // curvature of the form: convex edges wear pale, creases between plates collect grime
  vec3 t1 = normalize(cross(n, abs(n.x) < 0.9 ? vec3(1,0,0) : vec3(0,1,0))), t2 = cross(n, t1); float ce = 0.028;
  float curv = (mapVis(p+t1*ce) + mapVis(p-t1*ce) + mapVis(p+t2*ce) + mapVis(p-t2*ce) - 4.0*d)/ce;
  float wearK = smoothstep(0.3, 1.1, curv), crease = smoothstep(-0.05, -0.7, curv);
  // bump from the detail field (central differences, projected on the tangent plane)
  { vec2 e = vec2(0.004, 0.0); float bs = M.b.z; vec3 g = vec3(detail(p+e.xyy, M)-detail(p-e.xyy, M), detail(p+e.yxy, M)-detail(p-e.yxy, M), detail(p+e.yyx, M)-detail(p-e.yyx, M))/(2.0*e.x);
    g -= n*dot(g, n); n = normalize(n - g*bs*1.5); }
  if (uMode == 3) { // shape for the 2.5D light pass (js/08y-lit25.js, NH buffer): view-space normal x, y and height / 512 world units (uTone.x = R)
    vec3 w = normalize(mix(n0, n, 0.6)); float pz = p.z; if (uTumOn == 1) { vec3 c = vec3(0.0, 0.0, uTumZ); w = uTum*w; pz = (uTum*(p - c) + c).z; } w = vec3(cy*w.x - sy*w.y, sy*w.x + cy*w.y, w.z);
    o = vec4(w.x*0.5 + 0.5, (-w.y*sin(uPitch) + w.z*cos(uPitch))*0.5 + 0.5, clamp((pz + uHB)*uTone.x/512.0, 0.0, 1.0), 1.0); return; }
  float ndl = dot(n, L), sh = ndl > -0.25 ? shadow(p + n0*0.012, L, 8.0) : 0.0, ao = aoc(p, n0);
  float dh = detail(p, M);
  float cav = clamp(1.0 + dh*46.0, 0.5, 1.2);
  vec3 alb = M.a.rgb; float sss = M.b.y;
  // wear 2.3..3 marks stretched skin over a lit fluid (the Sforzando's sac): blood vessels, thick dark patches, hot thin ones; the higher, the further it is stretched
  float memb = step(1.7, M.d.w), mHot = 0.0, mVein = 0.0; if (memb > 0.5) { float st = clamp((M.d.w - 2.3)/0.7, 0.0, 1.0); M.d.w = 0.0; vec3 q = p + 0.22*vec3(fbm(p*1.7 + 4.0), fbm(p*1.7 + 9.0), fbm(p*1.7 + 15.0));
    float big = abs(fbm(q*1.45 + 21.0) - 0.5), fine = abs(fbm(q*4.0 + 33.0) - 0.5), wd = mix(1.0, 0.8, st);
    mVein = max(smoothstep(0.03*wd, 0.008, big), 0.6*smoothstep(0.026*wd, 0.004, fine));
    float face = clamp(dot(n0, V), 0.0, 1.0), th = smoothstep(0.32, 0.68, fbm(p*2.3 + 40.0));
    mHot = clamp(pow(face, 1.6)*mix(mix(0.12, 0.28, st), 1.0, th)*mix(0.75, 1.0, st), 0.0, 1.0)*(1.0 - 0.92*mVein);
    alb = mix(alb*vec3(0.3, 0.16, 0.12), alb*mix(vec3(1.0), vec3(1.45, 1.5, 1.1), st), smoothstep(0.02, 0.75, mHot)); }
  float mo = fbm(p*4.2 + 11.0), mo2 = fbm(p*17.0 + 3.0);
  alb *= mix(1.0, (0.55 + 0.9*mo)*(0.8 + 0.4*mo2), M.d.z);        // mottling
  alb *= uTumOn == 1 ? 0.85 : mix(0.6, 1.0, smoothstep(0.0, 0.42, p.z));                // dust and shade low on the body
  alb *= cav*mix(1.0, 0.42, crease);
  alb = mix(alb, alb*1.25 + vec3(0.2, 0.17, 0.12), wearK*M.d.w*0.6);  // worn edges
  if (uTone.x > 0.0) { float l = dot(alb, vec3(0.3,0.5,0.2)); float soot = smoothstep(0.3, 0.7, fbm(p*7.0 + 3.0)); alb = mix(alb, vec3(l)*vec3(0.5,0.46,0.42), uTone.x*0.85); alb *= mix(1.0, 0.5, soot*uTone.x); }
  vec3 keyC = vec3(1.0, 0.93, 0.82)*2.5, fillC = vec3(0.5, 0.64, 0.9)*0.34, skyC = vec3(0.7, 0.78, 0.92)*0.4, gndC = vec3(0.5, 0.4, 0.33)*0.12;
  float wrap = mix(0.08, 0.5, sss);
  float kd = clamp((ndl + wrap)/(1.0 + wrap), 0.0, 1.0)*mix(sh, 1.0, sss*0.5);
  vec3 amb = mix(gndC, skyC, 0.5 + 0.5*dot(n, up))*ao*ao;
  vec3 col = alb*(keyC*kd + fillC*max(dot(n, F), 0.0)*ao + amb);
  // subsurface: thin parts pass the key light; sacs glow from inside, brightest where the view passes through the middle
  float thin = clamp(1.0 + mapVis(p - L*0.2)/0.2, 0.0, 1.0);
  col += alb*alb*keyC*thin*mix(0.12, 0.5, sss)*(0.3 + 0.7*sss + 0.7*M.d.w*0.0);
  if (sss > 0.01) { float core = pow(clamp(dot(n0, V), 0.0, 1.0), 1.7); float veins = smoothstep(0.035, 0.0, abs(fbm(p*6.5 + 2.0) - 0.5));
    float cells = smoothstep(0.1, 0.5, worley(p*7.0 + 1.3));
    float murk = smoothstep(0.35, 0.7, fbm(p*3.1 + 9.0));
    vec3 inner = alb*(0.3 + 1.25*core)*(1.0 - veins*0.7)*(0.7 + 0.35*cells)*mix(1.0, 0.45, murk);
    inner = mix(inner, inner*vec3(0.75, 0.5, 0.3), (1.0 - core)*0.7);
    col = mix(col, col*0.45 + inner*1.0, sss); }
  // specular: a broad soft lobe plus a tight wet one
  vec3 H = normalize(L + V); float ndh = max(dot(n, H), 0.0);
  float g1 = pow(ndh, mix(8.0, 70.0, M.a.w))*mix(0.5, 1.6, M.a.w);
  float wetm = smoothstep(0.3, 0.7, fbm(p*13.0 + 5.0));
  float g2 = pow(ndh, 380.0)*M.c.w*(0.35 + 0.65*wetm)*7.0;
  float fres = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 2.6);
  vec3 specC = mix(vec3(1.0), alb*2.5 + 0.3, 0.35);
  col += keyC*specC*M.b.x*(g1 + g2)*sh*(0.3 + 0.7*ao)*0.5;
  { vec3 H2 = normalize(F + V); col += fillC*M.b.x*pow(max(dot(n, H2), 0.0), mix(8.0, 50.0, M.a.w))*0.8*ao; }
  // rim: grazing surfaces facing the key side catch the sky (keeps the silhouette readable on any ground)
  vec3 nv = n - V*dot(n, V), lv = L - V*dot(L, V); // rim side, judged in the image plane
  float side = clamp(dot(normalize(nv + 1e-4), normalize(lv + 1e-4))*0.65 + 0.5, 0.0, 1.0);
  col += (skyC*1.6 + keyC*0.35*sh)*fres*side*M.b.x*ao;
  // thin-film sheen on polished chitin
  if (M.b.w > 0.01) { float ph = dot(n, V)*5.5 + dot(n.xy, vec2(1.3, 0.7)) + mo*2.0; vec3 film = 0.5 + 0.5*cos(6.2832*(ph*0.35 + vec3(0.0, 0.33, 0.6)));
    col += film*M.b.w*(0.15 + 0.85*fres)*(0.2 + 0.8*kd)*ao*0.6; }
  vec3 em = M.c.rgb;
  if (uMode == 1) { // emissive only (glow mask): emitters + the inner light of sacs
    vec3 g = memb > 0.5 ? em*mHot*mHot*3.0 + M.a.rgb*vec3(1.1, 1.0, 0.7)*mHot*0.85 : em + M.a.rgb*sss*sss*(0.15 + 0.85*pow(clamp(dot(n0, V), 0.0, 1.0), 3.0))*0.38; float a = clamp(max(g.r, max(g.g, g.b)), 0.0, 1.0);
    o = vec4(pow(clamp(g/max(a, 1e-3), 0.0, 1.0), vec3(1.0/2.2)), a); return; }
  if (memb > 0.5) em *= mHot*mHot*2.2;
  col += em*(0.7 + 0.3*dot(n, V));
  if (uTone.z > 0.0) { float l = dot(col, vec3(0.3,0.5,0.2)); col = mix(col, vec3(l), uTone.z); }
  o = vec4(tone(col), 1.0);
}`;

/* ---------- WebGL plumbing ---------- */
function glInit() {
  if (SW.gl) return SW.gl; const cv = SW.cv = document.createElement('canvas'); cv.width = cv.height = 16;
  const gl = SW.gl = cv.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false, alpha: true }); if (!gl) throw new Error('no WebGL2');
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); return gl;
}
function program(key, src) {
  let pr = SW.prog.get(key); if (pr) return pr; const gl = glInit();
  const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(sh); const ln = +(/ERROR: \d+:(\d+)/.exec(log) || [])[1]; throw new Error(key + ': ' + log + (ln ? '\n>> ' + s.split('\n')[ln - 1] : '')); } return sh; };
  pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, '#version 300 es\nlayout(location=0) in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }')); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, src)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(key + ' link: ' + gl.getProgramInfoLog(pr));
  pr.u = {}; for (const n of ['uRes', 'uSpan', 'uCen', 'uYaw', 'uMode', 'uZTop', 'uTone', 'uPitch', 'uZC', 'uT0', 'uTum', 'uTumZ', 'uTumOn', 'uHB']) pr.u[n] = gl.getUniformLocation(pr, n);
  SW.prog.set(key, pr); return pr;
}
function dropPrograms() { const gl = SW.gl; if (!gl) return; for (const p of SW.prog.values()) gl.deleteProgram(p); SW.prog.clear(); }
/* render one view into the GL canvas at px x px and return the canvas (valid until the next call) */
function renderView(pr, px, o) {
  const gl = glInit(), cv = SW.cv; if (cv.width !== px || cv.height !== px) { cv.width = cv.height = px; }
  gl.viewport(0, 0, px, px); gl.useProgram(pr); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.uniform2f(pr.u.uRes, px, px); gl.uniform1f(pr.u.uSpan, o.span); gl.uniform2f(pr.u.uCen, o.cx || 0, o.cy || 0); gl.uniform1f(pr.u.uYaw, o.yaw || 0); gl.uniform1i(pr.u.uMode, o.mode || 0); gl.uniform1f(pr.u.uZTop, o.ztop || 3);
  gl.uniform1f(pr.u.uPitch, o.pitch || 0); gl.uniform1f(pr.u.uZC, o.zc || 0); gl.uniform1f(pr.u.uT0, o.t0 || 4);
  gl.uniform1f(pr.u.uHB, o.hb || 0); gl.uniform1i(pr.u.uTumOn, o.tum ? 1 : 0); if (o.tum) { gl.uniformMatrix3fv(pr.u.uTum, false, o.tum); gl.uniform1f(pr.u.uTumZ, o.tumZ || 0); }
  const t = o.tone || [0, 1, 0]; gl.uniform3f(pr.u.uTone, t[0], t[1], t[2]);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.finish(); if (gl.isContextLost()) throw new Error('WebGL context lost (out of memory?): bake fewer layers at a time'); return cv;
}
function mk2d(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
/* an atlas of n views: cols x rows of `cell` px, rendered at ss x and box-filtered down */
function bakeAtlas(pr, o) { // o: { n, cols, cell, span, cx, ss, mode, ztop, tone, yaw0, blur }
  const rows = Math.ceil(o.n / o.cols), at = mk2d(o.cols * o.cell, rows * o.cell), g = at.getContext('2d'); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  const ss = o.ss || 2, tmp = ss > 2 ? mk2d(o.cell * 2, o.cell * 2) : null;
  for (let i = 0; i < o.n; i++) { const cv = renderView(pr, o.cell * ss, Object.assign({}, o, { yaw: (o.yaw0 || 0) + i / o.n * Math.PI * 2 }));
    const x = (i % o.cols) * o.cell, y = Math.floor(i / o.cols) * o.cell;
    if (o.blur) g.filter = `blur(${o.blur}px)`;
    if (tmp) { const tg = tmp.getContext('2d'); tg.clearRect(0, 0, tmp.width, tmp.height); tg.imageSmoothingQuality = 'high'; tg.drawImage(cv, 0, 0, tmp.width, tmp.height); g.drawImage(tmp, x, y, o.cell, o.cell); }
    else { g.save(); g.beginPath(); g.rect(x, y, o.cell, o.cell); g.clip(); g.drawImage(cv, x, y, o.cell, o.cell); g.restore(); }
    g.filter = 'none'; }
  return at;
}
