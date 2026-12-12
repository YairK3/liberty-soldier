/* Props baker (painted art part 2): battle props, supply caches, samples, drop pods (falling + planted), Gavel tubes, beacons,
   mines, shield emitter, grenades, weapon/pack/resupply pickups.
   Run: node tools/bake/run.mjs props [only=wreckpod,crate,...] [ss=2] [preview=1]
   Method: every object is built ONCE in its own frame as float material maps (height in world units, linear albedo, spec,
   gloss, metal, emission, glow, trim) from analytic SDF parts (bevelled boxes, ellipsoids, tapered tubes, polygons, rings),
   canvas-drawn stencils, scratches and cracks, then weathered (paint chipping on convex edges, cavity grime, dust, streaks,
   scorch). Each angle cell resamples those maps rotated and lights them in SCREEN space (key light top-left, lib.js LIGHT):
   finite-difference normals, soft self-shadow and a long ground cast shadow marched toward the light, 3-radius AO, sky + warm
   bounce, Blinn specular by gloss with metal tint, filmic tone map. Rendered at ss x and box-filtered down.
   Outputs (assets/painted/): props-<name>.webp (32 angles: 8x4 cells, or two 4x4 pages -a/-b when the cell is > 512 px),
   propsglow-<name>.webp (half-res emissive masks), propstrim-<name>.webp (lit grey paint, tinted at runtime), props-misc.webp
   (+ glow, trim): single-angle items on a 4x4 grid of 512 px cells, props.json (layout). Angle i = i/32 turn clockwise. */
(() => {
const NA = 32; let OPT = {};
const L2 = Math.hypot(LIGHT[0], LIGHT[1]), LDX = LIGHT[0] / L2, LDY = LIGHT[1] / L2, RISE = LIGHT[2] / L2, GRISE = 0.6; // ground shadows use a lower sun: longer
const HV = (() => { const h = [LIGHT[0], LIGHT[1], LIGHT[2] + 1], n = Math.hypot(...h); return h.map(v => v / n); })();
const lin = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
const pn = (x, y, sc, s) => vnoise(x / sc, y / sc, 1 << 20, s);
const fb = (x, y, sc, s, o = 3) => { let t = 0, a = 1, n = 0; for (let i = 0; i < o; i++) { t += a * pn(x, y, sc, s + i * 19); n += a; a *= 0.5; sc *= 0.5; } return t / n; };
const C = { // linear albedos
  gun: lin('#2c3036'), gun2: lin('#3a3f46'), steel: lin('#5a6068'), dark: lin('#15171a'), black: lin('#0b0c0d'), yel: lin('#c4962a'), yel2: lin('#d2a42a'),
  olive: lin('#3e4430'), olive2: lin('#4c5434'), bare: lin('#8c9298'), rubber: lin('#121314'), tan: lin('#8c7a58'), tan2: lin('#a08a62'), conc: lin('#6e6f6c'),
  conc2: lin('#80817d'), soot: lin('#0d0c0b'), dirt: lin('#4a4036'), rust: lin('#6a3a1c'), brass: lin('#b08a3c'), white: lin('#d8d6cc'), navy: lin('#1a2230'),
  blood: lin('#3a0806'), char: lin('#26292d'), blue: lin('#2c3c4c'), glassG: lin('#0c2a12'), glassO: lin('#3a1a06'), cloth: lin('#3a3f34'), grey: lin('#d0d0d0'),
};
const F32 = n => new Float32Array(n);

/* ---------------- object (local material maps) ---------------- */
function Obj(span, kl, seed) {
  const N = Math.ceil(span * kl), n = N * N;
  return { span, kl, N, seed, H: F32(n), A: F32(n * 3), AL: F32(n), SP: F32(n), GS: F32(n), MT: F32(n), E: F32(n * 3), GL: F32(n), TR: F32(n), WR: F32(n), ID: new Int16Array(n), GA: F32(n), GC: F32(n * 3), parts: [null], nid: 1, noShadow: false };
}
const toPx = (o, w) => (w + o.span / 2) * o.kl;
function each(o, bb, fn) { // fn(i, wx, wy) over the pixels of a world-space box
  const x0 = Math.max(0, Math.floor(toPx(o, bb[0])) - 2), y0 = Math.max(0, Math.floor(toPx(o, bb[1])) - 2), x1 = Math.min(o.N - 1, Math.ceil(toPx(o, bb[2])) + 2), y1 = Math.min(o.N - 1, Math.ceil(toPx(o, bb[3])) + 2);
  for (let y = y0; y <= y1; y++) { const wy = (y + 0.5) / o.kl - o.span / 2; for (let x = x0; x <= x1; x++) fn(y * o.N + x, (x + 0.5) / o.kl - o.span / 2, wy); }
}
/* shapes: { sd(x,y) world-unit signed distance, bb, p(x,y,sd,bev) -> 0..1 profile, t (tube param of the last sd) } */
function xf(cx, cy, rot) { const c = Math.cos(rot || 0), s = Math.sin(rot || 0); return (x, y) => { const dx = x - cx, dy = y - cy; return [dx * c + dy * s, -dx * s + dy * c]; }; }
const flatP = (sd, bev) => { const t = clamp(-sd / bev, 0, 1); return 1 - (1 - t) * (1 - t); };
function box(cx, cy, hw, hh, rot = 0, r = 0.3) {
  const T = xf(cx, cy, rot), R = Math.hypot(hw, hh) + 1;
  return { bb: [cx - R, cy - R, cx + R, cy + R], sd(x, y) { const [u, v] = T(x, y), qx = Math.abs(u) - hw + r, qy = Math.abs(v) - hh + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; }, p: (x, y, sd, bev) => flatP(sd, bev), uv: T };
}
function ell(cx, cy, rx, ry, rot = 0, q = 0.5) {
  const T = xf(cx, cy, rot), R = Math.max(rx, ry) + 1;
  return { bb: [cx - R, cy - R, cx + R, cy + R], sd(x, y) { const [u, v] = T(x, y), k0 = Math.hypot(u / rx, v / ry), k1 = Math.hypot(u / (rx * rx), v / (ry * ry)) || 1e-6; return k0 * (k0 - 1) / k1; },
    p(x, y) { const [u, v] = T(x, y), r = (u / rx) ** 2 + (v / ry) ** 2; return r >= 1 ? 0 : Math.pow(1 - r, q); }, uv: T };
}
function tube(x1, y1, x2, y2, r1, r2 = r1) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy || 1e-6, R = Math.max(r1, r2) + 1, S = { t: 0, d: 0, r: r1 };
  S.bb = [Math.min(x1, x2) - R, Math.min(y1, y2) - R, Math.max(x1, x2) + R, Math.max(y1, y2) + R];
  S.sd = (x, y) => { let t = ((x - x1) * dx + (y - y1) * dy) / l2; t = clamp(t, 0, 1); const d = Math.hypot(x1 + dx * t - x, y1 + dy * t - y), r = r1 + (r2 - r1) * t; S.t = t; S.d = d; S.r = r; return d - r; };
  S.p = () => Math.sqrt(Math.max(0, 1 - (S.d / S.r) ** 2));
  S.uv = (x, y) => [S.t, S.d / S.r];
  return S;
}
function poly(pts) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { bb: [x0 - 1, y0 - 1, x1 + 1, y1 + 1], sd(px, py) { let d = 1e9, s = 1; const n = pts.length;
    for (let i = 0, j = n - 1; i < n; j = i++) { const [ax, ay] = pts[i], [bx, by] = pts[j], ex = bx - ax, ey = by - ay, wx = px - ax, wy = py - ay, t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1);
      d = Math.min(d, Math.hypot(wx - ex * t, wy - ey * t)); const c1 = py >= ay, c2 = py < by, c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s; }
    return s * d; }, p: (x, y, sd, bev) => flatP(sd, bev), uv: (x, y) => [x, y] };
}
function ring(cx, cy, r, w) { return { bb: [cx - r - w, cy - r - w, cx + r + w, cy + r + w], sd: (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) - w / 2, p(x, y) { const d = (Math.hypot(x - cx, y - cy) - r) / (w / 2); return Math.sqrt(Math.max(0, 1 - d * d)); }, uv: (x, y) => [Math.atan2(y - cy, x - cx), Math.hypot(x - cx, y - cy)] }; }
const rot2 = (pts, cx, cy, a) => { const c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]); };
const rp = (x, y, cx, cy, a) => rot2([[x, y]], cx, cy, a)[0];

/* add a part. m: { z, h, bev, mode 'max'|'cut'|'paint'|'ground', col (lin rgb | fn(x,y,u,v)->rgb), var, spec, gloss, metal, emis, glow, trim, wear, zf(t), hn(x,y), tilt [gx,gy], d (cut depth), dark, a, on [ids] } */
function part(o, S, m) {
  const id = o.nid++; o.parts[id] = m; const mode = m.mode || 'max', h = m.h ?? 1, z = m.z ?? 0, bev = m.bev ?? 0.6, kl = o.kl, sd0 = o.seed * 7 + id * 13;
  const { H, A, AL, SP, GS, MT, E, GL, TR, WR, ID, GA, GC } = o, on = m.on ? new Set(m.on) : null;
  each(o, S.bb, (i, x, y) => {
    const sd = S.sd(x, y), cov = clamp(0.5 - sd * kl, 0, 1); if (cov <= 0) return;
    if (on && !on.has(ID[i])) return;
    const pr = S.p(x, y, sd, bev);
    let col = typeof m.col === 'function' ? m.col(x, y, S) : m.col;
    if (col && m.var) { const n = (fb(x, y, m.varS || 3, sd0, 3) - 0.5) * m.var; col = [col[0] * (1 + n), col[1] * (1 + n), col[2] * (1 + n)]; }
    if (mode === 'ground') { const a = (m.a ?? 0.5) * cov * (m.af ? m.af(x, y, sd, pr) : 1); if (a <= 0) return; const ga = GA[i], na = 1 - (1 - ga) * (1 - a);
      for (let c = 0; c < 3; c++) GC[i * 3 + c] = na > 0 ? (GC[i * 3 + c] * ga * (1 - a) + col[c] * a) / na : 0; GA[i] = na; return; }
    if (mode === 'cut') { if (AL[i] <= 0) return; const tgt = m.z != null ? m.z : H[i] - (m.d ?? 0.5) * (m.dp ? pr : 1); const k = cov * (m.af ? m.af(x, y, sd, pr) : 1);
      if (tgt < H[i]) H[i] = mix(H[i], tgt, k);
      if (m.dark) for (let c = 0; c < 3; c++) A[i * 3 + c] *= 1 - m.dark * k;
      if (col) for (let c = 0; c < 3; c++) A[i * 3 + c] = mix(A[i * 3 + c], col[c], k);
      if (m.spec != null) SP[i] = mix(SP[i], m.spec, k); if (m.glow) GL[i] = Math.max(GL[i], m.glow * k); if (m.emis) for (let c = 0; c < 3; c++) E[i * 3 + c] = mix(E[i * 3 + c], m.emis[c], k);
      if (m.wear != null) WR[i] = mix(WR[i], m.wear, k); return; }
    if (mode === 'paint') { if (AL[i] <= 0) return; const k = cov * (m.a ?? 1) * (m.af ? m.af(x, y, sd, pr) : 1); if (k <= 0) return;
      if (col) for (let c = 0; c < 3; c++) A[i * 3 + c] = mix(A[i * 3 + c], col[c], k);
      if (m.spec != null) SP[i] = mix(SP[i], m.spec, k); if (m.gloss != null) GS[i] = mix(GS[i], m.gloss, k); if (m.metal != null) MT[i] = mix(MT[i], m.metal, k);
      if (m.emis) for (let c = 0; c < 3; c++) E[i * 3 + c] = mix(E[i * 3 + c], m.emis[c], k); if (m.glow != null) GL[i] = mix(GL[i], m.glow, k);
      if (m.trim != null) TR[i] = mix(TR[i], m.trim, k); if (m.wear != null) WR[i] = mix(WR[i], m.wear, k); if (m.dh) H[i] += m.dh * k * pr; return; }
    let hh = z + h * pr + (m.zf ? m.zf(S.t, x, y) : 0) + (m.tilt ? m.tilt[0] * x + m.tilt[1] * y : 0) + (m.hn ? m.hn(x, y, S) : 0);
    if (AL[i] > 0 && hh < H[i] - 0.02) { if (AL[i] < 1 && cov > AL[i]) AL[i] = Math.max(AL[i], cov * 0.999); return; } // hidden under something taller
    const k = AL[i] > 0 ? cov : 1;
    H[i] = AL[i] > 0 ? mix(H[i], hh, k) : hh; AL[i] = Math.max(AL[i], cov);
    for (let c = 0; c < 3; c++) { A[i * 3 + c] = mix(A[i * 3 + c], col[c], k); E[i * 3 + c] = mix(E[i * 3 + c], m.emis ? m.emis[c] : 0, k); }
    SP[i] = mix(SP[i], m.spec ?? 0.25, k); GS[i] = mix(GS[i], m.gloss ?? 0.45, k); MT[i] = mix(MT[i], m.metal ?? 0.3, k); GL[i] = mix(GL[i], m.glow ?? 0, k); TR[i] = mix(TR[i], m.trim ?? 0, k); WR[i] = mix(WR[i], m.wear ?? 0, k);
    if (cov > 0.5) ID[i] = id;
  });
  return id;
}
/* a canvas-drawn mask in object space (draw in world units, origin = centre) */
function cmask(o, draw) { const c = canvas(o.N, o.N), g = c.getContext('2d'); g.setTransform(o.kl, 0, 0, o.kl, o.N / 2, o.N / 2); g.lineCap = 'round'; g.lineJoin = 'round'; draw(g);
  const d = g.getImageData(0, 0, o.N, o.N).data, m = F32(o.N * o.N); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] / 255; return m; }
function applyMask(o, M, m) { // like 'paint'/'cut' but per-pixel from a mask
  const on = m.on ? new Set(m.on) : null;
  for (let i = 0; i < M.length; i++) { const k = M[i] * (m.a ?? 1); if (k <= 0 || o.AL[i] <= 0 || (on && !on.has(o.ID[i]))) continue;
    if (m.col) for (let c = 0; c < 3; c++) o.A[i * 3 + c] = mix(o.A[i * 3 + c], m.col[c], k);
    if (m.mul) for (let c = 0; c < 3; c++) o.A[i * 3 + c] *= 1 - m.mul * k;
    if (m.d) o.H[i] -= m.d * k; if (m.spec != null) o.SP[i] = mix(o.SP[i], m.spec, k); if (m.gloss != null) o.GS[i] = mix(o.GS[i], m.gloss, k); if (m.metal != null) o.MT[i] = mix(o.MT[i], m.metal, k);
    if (m.trim != null) o.TR[i] = mix(o.TR[i], m.trim, k); if (m.emis) for (let c = 0; c < 3; c++) o.E[i * 3 + c] = mix(o.E[i * 3 + c], m.emis[c], k); if (m.glow != null) o.GL[i] = mix(o.GL[i], m.glow, k); }
}
function stencil(o, text, x, y, size, rot, m) { const M = cmask(o, g => { g.translate(x, y); g.rotate(rot); g.font = `bold ${size}px "DejaVu Sans Mono", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText(text, 0, 0); }); applyMask(o, M, m); }
function scratches(o, n, len, rnd, m) { // fine random scratches
  const M = cmask(o, g => { for (let k = 0; k < n; k++) { const x = (rnd() - 0.5) * o.span * 0.8, y = (rnd() - 0.5) * o.span * 0.8, a = rnd() * TAU, l = len * (0.3 + rnd());
    g.strokeStyle = `rgba(0,0,0,${0.3 + 0.6 * rnd()})`; g.lineWidth = (0.6 + rnd() * 0.8) / o.kl; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.3) * l / 2, y + Math.sin(a + 0.3) * l / 2, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } });
  applyMask(o, M, Object.assign({ col: C.bare, spec: 0.6, gloss: 0.7, metal: 0.9, a: 0.55 }, m));
}
function cracks(o, n, rnd, cx, cy, R, m) { const M = cmask(o, g => { g.strokeStyle = '#000';
  for (let k = 0; k < n; k++) { let x = cx + (rnd() - 0.5) * R * 2, y = cy + (rnd() - 0.5) * R * 2, a = rnd() * TAU; g.lineWidth = (1.2 + rnd()) / o.kl; g.beginPath(); g.moveTo(x, y);
    const L = 3 + rnd() * R; for (let t = 0; t < L; t += 0.8) { a += (rnd() - 0.5) * 0.9; x += Math.cos(a) * 0.8; y += Math.sin(a) * 0.8; g.lineTo(x, y); } g.stroke(); } }); applyMask(o, M, Object.assign({ mul: 0.6, d: 0.35 }, m)); }

/* weathering pass in object space */
function boxBlur(src, N, r) { const tmp = F32(N * N), out = F32(N * N), w = 2 * r + 1;
  for (let y = 0; y < N; y++) { let s = 0; const row = y * N; for (let x = -r; x <= r; x++) s += src[row + clamp(x, 0, N - 1)]; for (let x = 0; x < N; x++) { tmp[row + x] = s / w; s += src[row + Math.min(N - 1, x + r + 1)] - src[row + Math.max(0, x - r)]; } }
  for (let x = 0; x < N; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[clamp(y, 0, N - 1) * N + x]; for (let y = 0; y < N; y++) { out[y * N + x] = s / w; s += tmp[Math.min(N - 1, y + r + 1) * N + x] - tmp[Math.max(0, y - r) * N + x]; } }
  return out; }
function weather(o, opt = {}) {
  const N = o.N, kl = o.kl, s = o.seed * 101, { H, A, AL, SP, GS, MT, WR, TR, ID } = o;
  const b1 = boxBlur(boxBlur(H, N, Math.max(1, Math.round(kl * 0.35))), N, Math.max(1, Math.round(kl * 0.35)));
  const b2 = boxBlur(boxBlur(H, N, Math.round(kl * 1.6)), N, Math.round(kl * 1.6));
  const grime = opt.grime ?? 1, dust = opt.dust ?? 1, dustC = opt.dustC || lin('#8a7c68'), bare = opt.bare || C.bare;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; if (AL[i] <= 0) continue;
    const wx = (x + 0.5) / kl - o.span / 2, wy = (y + 0.5) / kl - o.span / 2, m = o.parts[ID[i]] || {};
    const edge = clamp((H[i] - b1[i]) * 2.2, 0, 1), cav = clamp((b2[i] - H[i]) * 0.45, 0, 1), n1 = fb(wx, wy, 2.2, s + 1), n2 = pn(wx, wy, 0.35, s + 2), n3 = fb(wx, wy, 6, s + 3);
    let r = A[i * 3], g = A[i * 3 + 1], b = A[i * 3 + 2];
    // paint chipping: convex edges + noisy blotches, reveals bright bare metal
    if (WR[i] > 0) { const cv = edge * 0.55 + n1 * 0.6 + n2 * 0.22 + (n3 - 0.5) * 0.3, chip = smooth(0.7, 0.76, cv) * WR[i];
      if (chip > 0) { const bm = [bare[0] * (0.6 + 0.4 * n2), bare[1] * (0.6 + 0.4 * n2), bare[2] * (0.6 + 0.4 * n2)]; r = mix(r, bm[0], chip); g = mix(g, bm[1], chip); b = mix(b, bm[2], chip);
        SP[i] = mix(SP[i], 0.55, chip); GS[i] = mix(GS[i], 0.55, chip); MT[i] = mix(MT[i], 0.8, chip); TR[i] *= 1 - chip; H[i] -= 0.04 * chip; }
      const rim = smooth(0.64, 0.7, cv) * (1 - smooth(0.7, 0.76, cv)) * WR[i]; // dark rim round chips
      r *= 1 - rim * 0.35; g *= 1 - rim * 0.35; b *= 1 - rim * 0.35; }
    // cavity grime (dark oily brown), streaks, dust on flat tops
    const gm = clamp(cav * 1.4 + (n3 - 0.5) * 0.4, 0, 1) * grime * (m.nogrime ? 0.2 : 1);
    r = mix(r, r * 0.35 + 0.012, gm * 0.8); g = mix(g, g * 0.33 + 0.01, gm * 0.8); b = mix(b, b * 0.3 + 0.008, gm * 0.8);
    if (!m.nostreak) { const st = smooth(0.55, 0.85, pn(wx * 3, wy * 0.25, 1, s + 7)) * 0.18 * grime; r *= 1 - st; g *= 1 - st; b *= 1 - st; }
    const du = smooth(0.5, 0.9, n3 + n2 * 0.3) * dust * 0.22 * (1 - edge) * (m.nodust ? 0 : 1); r = mix(r, dustC[0], du); g = mix(g, dustC[1], du); b = mix(b, dustC[2], du); SP[i] *= 1 - du * 0.8;
    // micro relief and gloss breakup
    H[i] += (n2 - 0.5) * 0.05 * (m.bump ?? 1); SP[i] *= 0.75 + 0.5 * pn(wx, wy, 0.8, s + 9); GS[i] *= 0.85 + 0.3 * pn(wx, wy, 1.5, s + 11);
    A[i * 3] = r; A[i * 3 + 1] = g; A[i * 3 + 2] = b;
  }
}

/* ---------------- render one angle in screen space ---------------- */
const tone = v => { v = Math.max(0, v); const t = v / (1 + v * 0.45) * 1.32; return Math.pow(Math.min(1, t), 1 / 2.2); };
function renderCell(o, ang, cell, SS, opt = {}) {
  const N = cell * SS, kr = N / o.span, kl = o.kl, NL = o.N, ca = Math.cos(ang), sa = Math.sin(ang), n = N * N;
  const H = F32(n), AL = F32(n), A = F32(n * 3), SP = F32(n), GS = F32(n), MT = F32(n), E = F32(n * 3), GL = F32(n), TR = F32(n), GA = F32(n), GC = F32(n * 3);
  const L = o;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const wx = (x + 0.5) / kr - o.span / 2, wy = (y + 0.5) / kr - o.span / 2, lx = wx * ca + wy * sa, ly = -wx * sa + wy * ca; // screen -> object (object rotated by ang)
    const fx = (lx + o.span / 2) * kl - 0.5, fy = (ly + o.span / 2) * kl - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
    if (x0 < 0 || y0 < 0 || x0 >= NL - 1 || y0 >= NL - 1) continue;
    const i = y * N + x, j00 = y0 * NL + x0, j10 = j00 + 1, j01 = j00 + NL, j11 = j01 + 1, w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
    const bl = a => a[j00] * w00 + a[j10] * w10 + a[j01] * w01 + a[j11] * w11;
    const al = bl(L.AL), ga = bl(L.GA); AL[i] = al; GA[i] = ga; if (al <= 0 && ga <= 0) continue;
    // weights restricted to covered texels so colours don't bleed into the empty background
    const c00 = L.AL[j00] * w00, c10 = L.AL[j10] * w10, c01 = L.AL[j01] * w01, c11 = L.AL[j11] * w11, cs = c00 + c10 + c01 + c11;
    if (cs > 0) { const cb = a => (a[j00] * c00 + a[j10] * c10 + a[j01] * c01 + a[j11] * c11) / cs;
      H[i] = cb(L.H); SP[i] = cb(L.SP); GS[i] = cb(L.GS); MT[i] = cb(L.MT); GL[i] = bl(L.GL); TR[i] = cb(L.TR);
      for (let c = 0; c < 3; c++) { A[i * 3 + c] = (L.A[j00 * 3 + c] * c00 + L.A[j10 * 3 + c] * c10 + L.A[j01 * 3 + c] * c01 + L.A[j11 * 3 + c] * c11) / cs; E[i * 3 + c] = (L.E[j00 * 3 + c] * c00 + L.E[j10 * 3 + c] * c10 + L.E[j01 * 3 + c] * c01 + L.E[j11 * 3 + c] * c11) / cs; } }
    if (ga > 0) { const g00 = L.GA[j00] * w00, g10 = L.GA[j10] * w10, g01 = L.GA[j01] * w01, g11 = L.GA[j11] * w11, gs = g00 + g10 + g01 + g11;
      for (let c = 0; c < 3; c++) GC[i * 3 + c] = (L.GC[j00 * 3 + c] * g00 + L.GC[j10 * 3 + c] * g10 + L.GC[j01 * 3 + c] * g01 + L.GC[j11 * 3 + c] * g11) / gs; }
  }
  let maxH = 0; for (let i = 0; i < n; i++) if (AL[i] > 0 && H[i] > maxH) maxH = H[i];
  const g = (x, y) => H[clamp(y, 0, N - 1) * N + clamp(x, 0, N - 1)];
  const out = F32(n * 4), gl = F32(n), trm = F32(n * 2), aoR = [0.5, 1.4, 3.6].map(r => Math.max(1, Math.round(r * kr)));
  const shMax = maxH / GRISE * kr + 2, step = Math.max(1, kr * 0.18);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, al = AL[i], h0 = al > 0 ? H[i] : 0;
    // shadow march toward the light (self with the real sun, ground with a lower one)
    let pen = 0; const rise = al > 0.5 ? RISE : GRISE, lim = Math.min(shMax, (maxH - h0) / rise * kr + 2);
    if (!o.noShadow || al > 0.5) for (let t = step; t < lim; t += step) { const sx = Math.round(x + LDX * t), sy = Math.round(y + LDY * t); if (sx < 0 || sy < 0 || sx >= N || sy >= N) break; const k = sy * N + sx; if (AL[k] < 0.5) continue; const d = H[k] - (h0 + 0.15 + rise * t / kr); if (d > pen) pen = d; }
    const shd = 1 - smooth(0, al > 0.5 ? 0.9 : 2.2, pen);
    // AO
    let occ = 0; for (const r of aoR) { let s = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.39, sx = x + Math.round(Math.cos(a) * r), sy = y + Math.round(Math.sin(a) * r); const q = clamp(sy, 0, N - 1) * N + clamp(sx, 0, N - 1); const hh = AL[q] > 0.3 ? H[q] : 0; s += Math.max(0, Math.atan((hh - h0) / (r / kr))); } occ += s / 8; }
    const ao = clamp(1 - occ / aoR.length * 0.75, 0, 1);
    if (al > 0) {
      const dx = (g(x + 1, y) - g(x - 1, y)) * kr / 2, dy = (g(x, y + 1) - g(x, y - 1)) * kr / 2, nl = Math.hypot(dx, dy, 1), nx = -dx / nl, ny = -dy / nl, nz = 1 / nl;
      const ndl = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]), dif = ndl * shd;
      const gloss = GS[i], shine = 8 + gloss * gloss * 160, spec = Math.pow(Math.max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]), shine) * SP[i] * Math.min(1.6, 0.5 + shine / 90) * shd;
      const sky = 0.30 * (0.6 + 0.4 * nz) * ao, bounce = 0.08 * Math.max(0, 1 - nz) * Math.max(0, nx * 0.6 + ny * 0.8 + 0.3) * ao, rim = 0.05 * Math.pow(1 - nz, 3) * ao;
      const mt = MT[i];
      for (let c = 0; c < 3; c++) { const a = A[i * 3 + c], sc = mix(1, a * 2.2 + 0.1, mt);
        out[i * 4 + c] = a * (dif * 1.55 * (1 - mt * 0.35) + sky * [0.92, 0.97, 1.08][c] + bounce * [1, 0.8, 0.6][c]) + spec * sc + rim * [0.6, 0.75, 1][c] + E[i * 3 + c]; }
      out[i * 4 + 3] = al; gl[i] = GL[i] * al;
      if (TR[i] > 0) { trm[i * 2] = 0.78 * (dif * 1.75 + sky) + spec * 0.6; trm[i * 2 + 1] = TR[i] * al; }
    }
    // ground below: decal + cast shadow + contact AO, composited under the object
    if (al < 1) { const sa = (1 - shd) * (opt.shA ?? 0.62) * (o.noShadow ? 0 : 1), aa = (1 - ao) * 0.55 * (o.noShadow ? 0 : 1), ga = GA[i];
      let gr = GC[i * 3] * (1 - sa) * (1 - aa), gg = GC[i * 3 + 1] * (1 - sa) * (1 - aa), gb = GC[i * 3 + 2] * (1 - sa) * (1 - aa); // decal colour darkened
      const da = 1 - (1 - ga) * (1 - sa) * (1 - aa); // ground layer alpha
      const dc = da > 0 ? [gr * ga / da, gg * ga / da, gb * ga / da] : [0, 0, 0];
      // composite object over ground layer (object values are pre-tone; convert ground to the same domain by using its linear value)
      const oa = al + da * (1 - al);
      for (let c = 0; c < 3; c++) out[i * 4 + c] = oa > 0 ? (out[i * 4 + c] * al + dc[c] * 0.95 * da * (1 - al)) / oa : 0; out[i * 4 + 3] = oa; }
  }
  // tone + downsample
  const img = new ImageData(cell, cell), gimg = new ImageData(cell, cell), timg = new ImageData(cell, cell), q = 1 / (SS * SS); let anyG = 0, anyT = 0;
  for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) { let r = 0, gg = 0, b = 0, a = 0, e = 0, tv = 0, ta = 0;
    for (let v = 0; v < SS; v++) for (let u = 0; u < SS; u++) { const j = (y * SS + v) * N + x * SS + u, aj = out[j * 4 + 3]; r += tone(out[j * 4]) * aj; gg += tone(out[j * 4 + 1]) * aj; b += tone(out[j * 4 + 2]) * aj; a += aj; e += gl[j]; tv += tone(trm[j * 2]) * trm[j * 2 + 1]; ta += trm[j * 2 + 1]; }
    const p = (y * cell + x) * 4; if (a > 0) { img.data[p] = r / a * 255; img.data[p + 1] = gg / a * 255; img.data[p + 2] = b / a * 255; } img.data[p + 3] = a * q * 255;
    const ev = Math.min(255, e * q * 255); gimg.data[p] = gimg.data[p + 1] = gimg.data[p + 2] = ev; gimg.data[p + 3] = 255; if (ev > 6) anyG = 1;
    if (ta > 0) { const t = tv / ta * 255; timg.data[p] = timg.data[p + 1] = timg.data[p + 2] = t; timg.data[p + 3] = ta * q * 255; anyT = 1; } }
  return { img, gimg, timg, anyG, anyT };
}

/* ---------------- models (world units; x right, y down; z up; pivot = origin) ---------------- */
const metal = (col, o = {}) => Object.assign({ col, spec: 0.32, gloss: 0.45, metal: 0.12, wear: 0.7, var: 0.14 }, o);
function rivets(o, pts, z, r = 0.42, col = C.steel) { for (const [x, y] of pts) part(o, ell(x, y, r, r), { z, h: r * 0.8, col, spec: 0.6, gloss: 0.6, metal: 0.8, wear: 0.4 }); }
function scorch(o, x, y, rx, ry, a = 0.7, rot = 0, s = 1) { part(o, ell(x, y, rx * 1.25, ry * 1.25, rot), { mode: 'ground', col: C.soot, a, af: (px, py, sd, pr) => smooth(0, 0.8, pr) * (0.55 + 0.6 * fb(px, py, 3, s)) * (fb(px, py, 1.2, s + 4) > 0.35 ? 1 : 0.6) }); }
function soot(o, x, y, R, a = 0.8, s = 3) { part(o, ell(x, y, R, R), { mode: 'paint', col: C.soot, a, af: (px, py, sd, pr) => pr * (0.4 + 0.8 * fb(px, py, 2, s)), spec: 0.08, wear: 0 }); }
function debris(o, rnd, n, R0, R1, cols, ang0 = 0, spread = TAU) { for (let k = 0; k < n; k++) { const a = ang0 + (rnd() - 0.5) * spread, r = R0 + rnd() * (R1 - R0), s = 0.5 + rnd() * 1.4, x = Math.cos(a) * r, y = Math.sin(a) * r;
  part(o, rnd() < 0.6 ? box(x, y, s, s * (0.5 + rnd() * 0.6), rnd() * TAU, 0.15) : poly(rot2([[-s, -s * 0.6], [s * 1.2, -s * 0.2], [s * 0.4, s * 0.9]], x, y, rnd() * TAU)), { h: 0.4 + rnd() * 0.9, bev: 0.25, col: cols[(rnd() * cols.length) | 0], spec: 0.35, gloss: 0.4, metal: 0.5, wear: 0.6, var: 0.2 }); } }
function clods(o, rnd, n, R0, R1, col = C.dirt) { for (let k = 0; k < n; k++) { const a = rnd() * TAU, r = R0 + rnd() * (R1 - R0), s = 0.5 + rnd() * 1.3; const t = 0.7 + rnd() * 0.6; part(o, poly(rot2([[-s, -s * 0.5], [-s * 0.2, -s * 0.8], [s, -s * 0.3], [s * 0.7, s * 0.6], [-s * 0.5, s * 0.7]], Math.cos(a) * r, Math.sin(a) * r, rnd() * TAU)), { h: s * 0.45, bev: s * 0.5, col: [col[0] * t, col[1] * t, col[2] * t], spec: 0.08, gloss: 0.25, metal: 0, var: 0.35, varS: 0.6, bump: 3, nodust: 1 }); } }

const M = {};
M.wreckpod = { span: 76, cell: 480, build(o, rnd) {
  const A = 0.3, P = (x, y) => rp(x, y, 0, 0, A);
  scorch(o, -4, 1, 28, 16, 0.7, A, 3); part(o, poly(rot2([[-18, -5], [-40, -9], [-40, 9], [-18, 6]], 0, 0, A)), { mode: 'ground', col: C.soot, a: 0.45, af: (x, y, sd, pr) => smooth(0, 3, -sd) * (0.4 + 0.7 * fb(x, y, 2.5, 8)) }); // skid gouge
  clods(o, rnd, 26, 14, 30);
  { const [ax, ay] = P(23, 0); for (let k = 0; k < 7; k++) { const a = A + (rnd() - 0.5) * 2.2, r = 1 + rnd() * 6; part(o, ell(ax + Math.cos(a) * r, ay + Math.sin(a) * r, 3 + rnd() * 3, 2 + rnd() * 2, rnd() * 3), { h: 1.0 + rnd() * 1.0, col: C.dirt, spec: 0.05, gloss: 0.2, metal: 0, var: 0.4, varS: 0.8, bump: 4, nodust: 1, hn: (x, y) => (fb(x, y, 0.7, 44) - 0.5) * 0.9 }); } } // ploughed dirt at the nose
  // torn petals lying around
  for (const [px, py, a, yl] of [[16, -3, -0.6, 1], [-22, -12, 2.2, 0], [6, 14, 1.2, 1], [-26, 10, -2.4, 0]]) {
    const pts = rot2([[0, -3.2], [12, -6.4], [10.5, -1], [9, 3.4], [2, 2.6]], px, py, a), id = part(o, poly(pts), { h: 0.8, z: 0.15, bev: 0.3, ...metal(C.gun2), tilt: [rnd() * 0.06 - 0.03, rnd() * 0.06 - 0.03] });
    for (let r = 0; r < 3; r++) part(o, tube(...rp(2 + r * 3.4, -2.2, px, py, a), ...rp(2.5 + r * 3.4, 2, px, py, a), 0.35), { z: 0.9, h: 0.35, col: C.gun, spec: 0.4, metal: 0.6, on: [id], mode: 'max' });
    if (yl) part(o, poly(rot2([[5, -4.5], [8, -5.2], [7.4, 2.5], [4.6, 2.2]], px, py, a)), { mode: 'paint', col: C.yel, spec: 0.2, gloss: 0.4, metal: 0.1, wear: 1, on: [id] });
    soot(o, ...rp(8, 0, px, py, a), 5, 0.6, px | 0); }
  // hull: tapered tube, nose cone, fins
  const hull = part(o, tube(...P(-17, 0), ...P(13, 0), 8.2, 8.6), { h: 8.4, ...metal(C.gun, { spec: 0.5, gloss: 0.55 }) });
  part(o, tube(...P(13, 0), ...P(21.5, 0), 8.6, 3.6), { h: 7.2, ...metal(C.gun, { spec: 0.5, gloss: 0.55 }) });
  for (const s of [-1, 1]) part(o, poly(rot2([[-9, s * 6.5], [-20, s * 13.5], [-23, s * 12], [-16, s * 6.5]], 0, 0, A)), { h: 1.4, z: 1.2 + 0.6, bev: 0.4, ...metal(C.gun2) });
  // panel seams, ring grooves, rivets
  for (const gx of [-10, -2.5, 6, 13]) part(o, box(...P(gx, 0), 0.25, 9.5, A, 0.1), { mode: 'cut', d: 0.55, dark: 0.5 });
  part(o, box(...P(1, -4.2), 14, 0.2, A, 0.1), { mode: 'cut', d: 0.35, dark: 0.4 });
  part(o, box(...P(1, 4.4), 14, 0.2, A, 0.1), { mode: 'cut', d: 0.35, dark: 0.4 });
  for (const gx of [-11, -3.5, 5, 12]) for (let yy = -6; yy <= 6; yy += 2) { const [rx, ry] = P(gx, yy); rivets(o, [[rx, ry]], 8.4 * Math.sqrt(Math.max(0, 1 - (yy / 8.4) ** 2)) - 0.1, 0.38); }
  // hazard band, scorched; stencil
  part(o, box(...P(-5.2, 0), 1.9, 9, A, 0.1), { mode: 'paint', col: C.yel, spec: 0.2, gloss: 0.45, metal: 0.1, wear: 1.3, on: [hull] });
  part(o, box(...P(-5.2, 0), 1.9, 9, A, 0.1), { mode: 'paint', col: C.soot, a: 1, af: (x, y) => smooth(0.45, 0.75, fb(x, y, 2.4, 21)), on: [hull] });
  stencil(o, 'LS-07', ...P(3.5, -1.2), 2.6, A, { col: C.white, a: 0.7, spec: 0.15 });
  stencil(o, '▲ 412', ...P(-12.5, 1.5), 1.6, A, { col: C.yel, a: 0.6 });
  // re-entry burn: soot and heat tint toward the nose
  part(o, tube(...P(6, 0), ...P(22, 0), 9, 4), { mode: 'paint', col: (x, y) => { const n = fb(x, y, 1.5, 33); return n > 0.55 ? lin('#2a2440') : C.soot; }, a: 1, af: (x, y) => { const [u] = xf(0, 0, A)(x, y); return smooth(5, 16, u) * (0.6 + 0.5 * fb(x, y, 2, 31)); }, spec: 0.55, gloss: 0.6, wear: 0.2 });
  // open hatch at the rear: dark interior, faint embers
  part(o, ell(...P(-17.5, 0), 3.4, 6.6, A), { mode: 'cut', z: 1.0, col: C.black, spec: 0.05, wear: 0, dp: 0 });
  part(o, ell(...P(-17.8, 0), 2.2, 4.8, A), { mode: 'paint', col: lin('#2a0e04'), emis: [0.6, 0.16, 0.02], glow: 0.8, af: (x, y) => smooth(0.52, 0.72, fb(x, y, 0.6, 41)) });
  for (let k = 0; k < 4; k++) { const t = k / 3; part(o, tube(...P(-18 - t * 4, -2 + t * 1.5), ...P(-19 - (t + 0.3) * 4, -1 + (t + 0.3) * 2.6), 0.32), { z: 0.6, h: 0.3, col: k % 2 ? C.rust : C.dark, spec: 0.3 }); } // dangling cable
  debris(o, rnd, 14, 12, 30, [C.gun, C.gun2, C.dark, C.steel]);
  weather(o, { grime: 1.1 }); scratches(o, 90, 3.5, rnd, { on: [hull] });
} };
M.brokensentry = { span: 64, cell: 416, build(o, rnd) {
  scorch(o, 5, 4, 17, 15, 0.75, 0, 5); clods(o, rnd, 10, 10, 22);
  part(o, ell(-1, 1, 4.8, 4.8), { h: 3.2, bev: 1, ...metal(C.gun2) }); // hub
  for (const [x, y] of [[18, 6], [-8, 16], [-18, -8]]) { const id = part(o, tube(-1, 1, x, y, 1.45, 1.05), { h: 1.3, zf: t => 2.6 * (1 - t), ...metal(C.gun2, { wear: 0.9 }) });
    part(o, tube(-1 + (x + 1) * 0.35, 1 + (y - 1) * 0.35, -1 + (x + 1) * 0.37, 1 + (y - 1) * 0.37, 1.6), { mode: 'cut', d: 0.4, dark: 0.4, on: [id] });
    part(o, ell(x, y, 2.3, 2.3), { h: 0.9, bev: 0.4, ...metal(C.dark) }); rivets(o, [[x, y]], 0.9, 0.5); }
  const R = 0.9, T = (x, y) => rp(x, y, 0, 0, R);
  const body = part(o, box(0, 0, 10, 9, R, 1.6), { z: 3.2, h: 6, bev: 1.6, ...metal(C.gun2, { wear: 0.9, spec: 0.5 }) });
  const top = part(o, box(...T(-1, 0), 7.5, 7, R, 1.2), { z: 9.2, h: 0.9, bev: 0.5, ...metal(C.gun, { wear: 1 }) });
  part(o, box(...T(-1, 0), 4.5, 0.18, R, 0.05), { mode: 'cut', d: 0.3, dark: 0.5 }); part(o, box(...T(-4.5, 0), 0.18, 6, R, 0.05), { mode: 'cut', d: 0.3, dark: 0.5 });
  part(o, box(...T(0, -1.1), 10, 1.25, R, 0.1), { mode: 'paint', col: C.yel2, spec: 0.2, wear: 1.2, metal: 0.1, on: [body, top] });
  rivets(o, [[-8, -7], [8, -7], [-8, 7], [8, 7]].map(([x, y]) => T(x, y)), 9.2, 0.55);
  part(o, tube(...T(8, -2.4), ...T(21, -2.4), 1.7, 1.5), { z: 6.4, h: 1.6, ...metal(C.dark, { wear: 0.6, spec: 0.6, gloss: 0.6 }) }); // barrel
  part(o, box(...T(21.5, -2.4), 1.6, 2.2, R, 0.4), { z: 6, h: 1.9, bev: 0.5, ...metal(C.dark) }); // muzzle brake
  for (let k = 0; k < 3; k++) part(o, box(...T(20.8 + k * 0.7, -2.4), 0.15, 2.3, R, 0.05), { mode: 'cut', d: 0.5, dark: 0.6 });
  part(o, box(...T(8, -2.4), 2.3, 2.3, R, 0.5), { z: 6, h: 2.6, bev: 0.6, ...metal(C.gun) });
  part(o, box(...T(-1, -11.8), 4.5, 2.6, R, 0.5), { z: 2.5, h: 3.5, bev: 0.5, ...metal(C.olive, { wear: 0.8 }) }); // ammo box
  stencil(o, '7.62', ...T(-1, -11.8), 1.5, R, { col: C.yel, a: 0.7 });
  part(o, tube(...T(-1, -9.2), ...T(3, -5), 0.6), { z: 6.5, h: 0.5, col: C.brass, spec: 0.8, gloss: 0.7, metal: 0.9 }); // ammo belt
  // blown-out optic: blackened crater in the top plate with embers
  part(o, ell(...T(-3, 3), 3.6, 3.4, R), { mode: 'cut', z: 5, col: C.black, dp: 0, wear: 0 });
  soot(o, ...T(-3, 3), 7.5, 0.95, 51);
  part(o, ell(...T(-3, 3), 2, 2, R), { mode: 'paint', col: lin('#401404'), emis: [0.5, 0.14, 0.02], glow: 0.8, af: (x, y) => smooth(0.35, 0.7, fb(x, y, 0.7, 61)) });
  for (let k = 0; k < 6; k++) { const [hx, hy] = T((rnd() - 0.5) * 16, (rnd() - 0.5) * 14); part(o, ell(hx, hy, 0.55, 0.55), { mode: 'cut', d: 0.8, col: C.black }); part(o, ring(hx, hy, 0.75, 0.4), { mode: 'paint', col: C.bare, spec: 0.7, metal: 1, a: 0.7 }); } // bullet holes
  part(o, tube(...T(-6, 6), ...T(-12, 13), 0.35), { z: 9, h: 0.3, zf: t => -8 * t, col: C.dark }); // snapped antenna
  for (let k = 0; k < 3; k++) { let x = -1, y = 1, a = rnd() * TAU; for (let s = 0; s < 6; s++) { const nx = x + Math.cos(a) * 2.4, ny = y + Math.sin(a) * 2.4; part(o, tube(x, y, nx, ny, 0.4), { z: 0.2, h: 0.4, col: k ? C.rubber : lin('#6a1c14'), spec: 0.3, gloss: 0.5, metal: 0 }); x = nx; y = ny; a += (rnd() - 0.5) * 1.2; } } // cables
  debris(o, rnd, 10, 12, 26, [C.gun, C.gun2, C.dark]);
  weather(o, { grime: 1.1 }); scratches(o, 60, 3, rnd, { on: [body, top] });
} };
M.bunker = { span: 104, cell: 640, build(o, rnd) {
  scorch(o, 9, 8, 12, 8, 0.6, 0.4, 7); clods(o, rnd, 18, 30, 48, C.dirt);
  const bag = (a, R1, R2, z, sz) => { const bx = Math.cos(a) * R1, by = Math.sin(a) * R2, ro = a + Math.PI / 2, rx = 9 * sz, ry = 5.6 * sz, T = xf(bx, by, ro), cs = rnd();
    part(o, ell(bx, by, rx, ry, ro, 0.42), { z, h: 4.6 * sz, col: (x, y) => { const [u, v] = T(x, y), wv = (Math.sin(u * 6.5) * Math.sin(v * 6.5)) * 0.06; const c = cs > 0.5 ? C.tan : C.tan2; return [c[0] * (1 + wv), c[1] * (1 + wv), c[2] * (1 + wv)]; },
      hn: (x, y) => { const [u, v] = T(x, y); return 0.08 * Math.sin(u * 6.5 + v) * Math.sin(v * 6.5) - 0.55 * Math.exp(-((Math.abs(u) - rx * 0.72) ** 2) / 0.6) + (fb(x, y, 1.6, 71) - 0.5) * 0.7; },
      spec: 0.05, gloss: 0.25, metal: 0, var: 0.18, bump: 2 });
    for (const s of [-1, 1]) part(o, box(...rp(s * rx * 0.88, 0, bx, by, ro), 0.5, ry * 0.45, ro, 0.2), { mode: 'paint', col: lin('#4a3c26'), a: 0.75 }); };
  for (let k = 0; k < 11; k++) bag(-2.3 + k * 0.46, 38, 34, 0, 1);
  for (let k = 0; k < 10; k++) bag(-2.07 + k * 0.46, 37.4, 33.4, 3.6, 0.92);
  // concrete pillbox
  const blk = part(o, box(0, 0, 18, 14, 0, 1), { h: 7.5, bev: 1.4, col: C.conc, spec: 0.08, gloss: 0.25, metal: 0, var: 0.25, varS: 4, hn: (x, y) => (fb(x, y, 0.9, 81) - 0.5) * 0.4 });
  for (let k = 0; k < 7; k++) { const a = rnd() * TAU, d = 0.82 + rnd() * 0.18; part(o, ell(Math.cos(a) * 18 * d, Math.sin(a) * 14 * d, 1.8 + rnd() * 2, 1.3 + rnd() * 1.5, rnd() * 3), { mode: 'cut', d: 1.4 + rnd() * 2, dp: 1, dark: 0.12, on: [blk] }); } // chipped edges
  const roof = part(o, box(-1, -1, 14, 10, 0, 0.6), { z: 7.5, h: 1.8, bev: 0.7, col: C.conc2, spec: 0.08, gloss: 0.25, metal: 0, var: 0.22, varS: 3, hn: (x, y) => (fb(x, y, 0.7, 82) - 0.5) * 0.3 });
  part(o, box(0, -2, 12, 1.9, 0, 0.3), { mode: 'cut', z: 2.5, col: C.black, dp: 0 }); // firing slit
  part(o, box(0, -2, 12.8, 2.6, 0, 0.3), { mode: 'paint', col: C.soot, a: 0.6, af: (x, y) => fb(x, y, 1.2, 83) });
  for (const [x, y] of [[-11, 5.5], [9, 5.5]]) part(o, box(x, y, 1.4, 1.4, 0, 0.3), { mode: 'cut', d: 0.5, dark: 0.3 }); // vents
  for (let k = 0; k < 6; k++) part(o, box(-12 + k * 4.8, 7.4, 0.12, 2.2, 0, 0.05), { mode: 'cut', d: 0.25, dark: 0.3, on: [roof] }); // formwork lines
  cracks(o, 9, rnd, 0, 0, 13, { on: [blk, roof], mul: 0.65, d: 0.45 });
  soot(o, 9, 7, 7, 0.85, 84);
  for (let k = 0; k < 5; k++) part(o, tube(15.5 + rnd(), -12 + rnd() * 2, 18 + rnd() * 3, -15 - rnd() * 3, 0.35), { z: 6, h: 0.35, zf: t => 1.6 * t, col: C.rust, spec: 0.25, metal: 0.6 }); // exposed rebar
  part(o, box(-27, 9, 5, 3.2, 0.3, 0.6), { h: 3.6, bev: 0.6, ...metal(C.olive, { wear: 0.8 }) }); stencil(o, 'AMMO', ...rp(0, 0, -27, 9, 0.3), 1.6, 0.3, { col: C.yel, a: 0.8 });
  for (let k = 0; k < 26; k++) { const x = -6 + (rnd() - 0.5) * 22, y = -16 - rnd() * 7, a = rnd() * TAU; part(o, tube(x, y, x + Math.cos(a) * 1.1, y + Math.sin(a) * 1.1, 0.28), { h: 0.28, col: C.brass, spec: 0.9, gloss: 0.75, metal: 1, nodust: 1 }); } // spent casings
  debris(o, rnd, 12, 20, 34, [C.conc, C.conc2, C.conc]);
  weather(o, { grime: 0.9, dust: 1.3 });
} };
M.flag = { span: 52, cell: 352, build(o, rnd) {
  part(o, ell(-2, 7, 13, 6.5), { mode: 'ground', col: C.blood, a: 0.75, af: (x, y, sd, pr) => smooth(0, 0.5, pr) * (0.6 + 0.6 * fb(x, y, 2, 91)) });
  scorch(o, 4, -2, 14, 12, 0.35, 0, 92);
  const capeT = xf(-12, 2, 0.2);
  part(o, ell(-12, 2, 14.5, 9.5, 0.2, 0.35), { h: 1.4, col: (x, y) => { const n = fb(x, y, 2, 93); return [C.navy[0] * (0.8 + n * 0.5), C.navy[1] * (0.8 + n * 0.5), C.navy[2] * (0.8 + n * 0.5)]; },
    hn: (x, y) => { const [u, v] = capeT(x, y); return 0.9 * Math.sin(v * 0.9 + Math.sin(u * 0.35) * 1.6) + (fb(x, y, 1.2, 94) - 0.5) * 0.8; }, spec: 0.1, gloss: 0.35, metal: 0, bump: 2, nodust: 1 });
  for (let k = 0; k < 4; k++) part(o, ell(-20 + rnd() * 12, -4 + rnd() * 12, 0.8 + rnd() * 1.2, 0.5 + rnd(), rnd() * 3), { mode: 'cut', z: 0, col: C.dirt, dp: 0 }); // torn holes
  const arm = metal(C.char, { wear: 0.55, spec: 0.45, gloss: 0.55 });
  for (const [x1, y1, x2, y2] of [[-4, -2.5, -16, -6], [-4, 3.5, -15, 9]]) { part(o, tube(x1, y1, x2, y2, 2.9, 2.4), { z: 0.6, h: 2.5, ...arm }); part(o, ell(x2 - 1.5, y2, 2.4, 2.2), { z: 0.5, h: 2.6, ...metal(C.dark) }); }
  for (const [x1, y1, x2, y2] of [[0, -8, 8, -13.5], [0, 8, 9, 12.5]]) { part(o, tube(x1, y1, x2, y2, 2, 1.7), { z: 1, h: 1.8, ...arm }); part(o, ell(x2 + 0.8, y2, 1.8, 1.6), { z: 0.8, h: 2, col: C.dark, spec: 0.2 }); }
  const torso = part(o, ell(0, 0, 7.5, 8.8, 0, 0.55), { z: 1, h: 5, ...arm });
  part(o, box(-1, 0, 1.2, 8.5, 0, 0.2), { mode: 'paint', col: C.yel, spec: 0.3, metal: 0.2, wear: 1, on: [torso] });
  part(o, box(2.5, 0, 0.15, 6, 0, 0.05), { mode: 'cut', d: 0.4, dark: 0.4 }); part(o, box(-4.5, 0, 0.15, 6.5, 0, 0.05), { mode: 'cut', d: 0.4, dark: 0.4 });
  for (const s of [-1, 1]) { const id = part(o, ell(0.5, s * 8.2, 4, 3.4, 0, 0.5), { z: 1.5, h: 5.2, ...arm }); part(o, ring(0.5, s * 8.2, 3.1, 0.55), { mode: 'paint', col: C.yel, wear: 1, on: [id] }); }
  const helm = part(o, ell(10.5, -2, 5.8, 5.4, 0, 0.5), { z: 0.8, h: 5.8, ...metal(C.char, { gloss: 0.75, spec: 0.7, wear: 0.4 }) });
  part(o, ell(13.6, -2, 2.1, 3.6, 0, 0.5), { mode: 'paint', col: lin('#0a1418'), spec: 1, gloss: 0.92, metal: 0.2, wear: 0, emis: [0.0, 0.02, 0.03], on: [helm] }); // cracked dark visor
  cracks(o, 2, rnd, 13.6, -2, 2, { on: [helm], mul: -0.8, d: 0.05 });
  part(o, box(6, 16, 11, 1.2, -0.2, 0.3), { z: 0, h: 2.2, bev: 0.4, ...metal(C.dark, { wear: 0.5 }) }); // rifle
  part(o, box(...rp(-3, 2, 6, 16, -0.2), 1.3, 1.6, -0.2, 0.3), { z: 0, h: 1.8, bev: 0.3, ...metal(C.gun) });
  part(o, tube(...rp(10, 0, 6, 16, -0.2), ...rp(17, 0, 6, 16, -0.2), 0.6), { z: 1.6, h: 0.6, ...metal(C.dark, { spec: 0.6 }) });
  // flag pole stub socket (the pole and cloth are drawn live)
  part(o, ell(20, 0, 1.6, 1.6), { h: 0.8, col: C.dirt, spec: 0.05, metal: 0 });
  weather(o, { grime: 1.0, dust: 1.2 }); scratches(o, 40, 2.5, rnd, { on: [torso, helm] });
} };
function crate(open) { return { span: 46, cell: 320, build(o, rnd) {
  const ol = metal(C.olive2, { wear: 0.8, spec: 0.3, gloss: 0.4, metal: 0.2, var: 0.15 });
  clods(o, rnd, 6, 15, 20);
  const bx = part(o, box(0, 0, 14, 9, 0, 1), { h: 9, bev: 1.1, ...ol, col: open ? C.olive : C.olive2 });
  for (const s of [-1, 1]) part(o, box(s * 7, 0, 0.7, 9.3, 0, 0.2), { z: 9, h: 0.5, bev: 0.3, ...ol }); // ribs
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) part(o, box(sx * 12.6, sy * 7.6, 1.9, 1.9, 0, 0.6), { h: 9.5, bev: 0.7, ...metal(C.steel, { wear: 0.5, spec: 0.6, gloss: 0.6 }) });
  for (const s of [-1, 1]) part(o, tube(s * 14.6, -3.5, s * 14.6, 3.5, 0.55), { z: 5, h: 0.6, ...metal(C.dark) }); // handles
  if (!open) {
    part(o, box(0, -0.5, 14, 1.55, 0, 0.1), { mode: 'paint', col: C.yel2, spec: 0.25, wear: 1.2, on: [bx] });
    stencil(o, 'SUPPLY', -2, 4.8, 2.2, 0, { col: C.white, a: 0.65 }); stencil(o, '◆ 5-A', -1.5, -5.2, 1.5, 0, { col: C.white, a: 0.45 });
    part(o, box(0, 0, 13, 8, 0, 0.6), { mode: 'cut', d: 0.25, dark: 0.15, af: (x, y, sd) => sd > -0.3 ? 1 : 0 }); // lid seam
    part(o, box(9, -5.5, 2.4, 1.6, 0, 0.4), { z: 9, h: 0.6, bev: 0.3, ...metal(C.dark) }); // status light housing (lamp drawn live)
    for (const s of [-1, 1]) part(o, box(s * 3.5, -8.6, 1.2, 0.8, 0, 0.2), { z: 6.5, h: 3, ...metal(C.steel) }); // latches
  } else {
    part(o, box(0, 0.5, 12.3, 7.4, 0, 0.6), { mode: 'cut', z: 1.5, col: C.black, dp: 0, wear: 0 });
    part(o, box(0, 2, 11, 1.4, 0, 0.3), { z: 1.5, h: 0.4, col: C.rubber, spec: 0.1, metal: 0 }); // strap
    part(o, box(-5, -2, 2.2, 3.3, 0.2, 0.4), { z: 1.5, h: 1.4, ...metal(C.dark) }); // a forgotten magazine
    const lid = part(o, box(0, -15, 14, 5.6, 0, 0.8), { h: 1.4, bev: 0.5, ...ol, tilt: [0, -0.02] });
    part(o, box(0, -15, 12, 4, 0, 0.5), { mode: 'paint', col: lin('#3c4130'), on: [lid] });
    part(o, box(0, -12.2, 14, 1.2, 0, 0.1), { mode: 'paint', col: C.yel2, spec: 0.25, wear: 1.2, on: [lid] });
  }
  weather(o, { grime: 0.9 }); scratches(o, 40, 2.5, rnd, { on: [bx] });
} }; }
M.crate0 = crate(false); M.crate1 = crate(true);
M.hatch = { span: 62, cell: 416, build(o, rnd) {
  part(o, ell(0, 0, 24, 24), { mode: 'ground', col: C.soot, a: 0.55, af: (x, y, sd, pr) => smooth(0, 0.6, pr) * (0.5 + 0.7 * fb(x, y, 2.5, 101)) });
  clods(o, rnd, 34, 13, 26);
  const hull = part(o, ell(0, 0, 13, 13, 0, 0.32), { h: 8.5, ...metal(C.gun, { spec: 0.55, gloss: 0.55, wear: 0.8 }) });
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.2; part(o, box(Math.cos(a) * 10.5, Math.sin(a) * 10.5, 2.6, 0.16, a, 0.05), { mode: 'cut', d: 0.4, dark: 0.45, on: [hull] }); }
  part(o, ring(0, 0, 11.6, 1.5), { mode: 'paint', col: (x, y) => (Math.floor((Math.atan2(y, x) / TAU + 1) * 28) % 2 ? C.yel2 : C.dark), spec: 0.25, gloss: 0.45, wear: 1.3, on: [hull] });
  rivets(o, Array.from({ length: 16 }, (_, k) => [Math.cos(k / 16 * TAU) * 9.6, Math.sin(k / 16 * TAU) * 9.6]), 5.6, 0.36);
  part(o, ell(0, 0, 8.2, 8.2), { mode: 'cut', z: 1.5, col: C.black, dp: 0, wear: 0 });
  part(o, ring(0, 0, 8.0, 0.8), { z: 1.4, h: 0.6, ...metal(C.dark, { wear: 0 }), mode: 'max' });
  part(o, ring(0, 0, 6.6, 0.7), { mode: 'paint', col: lin('#ffb060'), emis: [0.9, 0.42, 0.12], glow: 1, af: (x, y) => (Math.floor((Math.atan2(y, x) / TAU + 1) * 12) % 3 === 0 ? 1 : 0) });
  part(o, box(-2, 1, 3, 2.2, 0.3, 0.6), { z: 1.5, h: 2.2, ...metal(C.gun2) }); part(o, box(2.8, -2.5, 1.6, 2.6, -0.4, 0.5), { z: 1.5, h: 1.6, col: C.rubber, spec: 0.15, metal: 0 }); // seat and harness inside
  // the hatch door, blown open and lying on the ground
  const dx = 16.5, dy = -5, da = 0.6, D = part(o, box(dx, dy, 7.4, 5.6, da, 1.2), { h: 1.6, bev: 0.6, ...metal(C.gun2, { wear: 1 }), tilt: [0.015, 0.02] });
  part(o, box(...rp(0, 0, dx, dy, da), 7.4, 1.0, da, 0.1), { mode: 'paint', col: C.yel2, wear: 1.2, on: [D] });
  part(o, box(...rp(-3, 0, dx, dy, da), 0.5, 3.5, da, 0.2), { z: 1.6, h: 0.6, ...metal(C.steel) }); rivets(o, [[-6, -4.5], [6, -4.5], [-6, 4.5], [6, 4.5]].map(([x, y]) => rp(x, y, dx, dy, da)), 1.7, 0.4);
  part(o, tube(...rp(-7.5, -3.5, dx, dy, da), ...rp(-7.5, 3.5, dx, dy, da), 0.7), { z: 0.3, h: 0.7, ...metal(C.dark) }); // torn hinge
  stencil(o, 'OATH-12', 0, -10.8, 1.5, 0, { col: C.white, a: 0.5, on: [hull] });
  for (const a of [0.9, 2.5, 4.1, 5.5]) part(o, box(Math.cos(a) * 12.4, Math.sin(a) * 12.4, 1.4, 0.8, a, 0.3), { mode: 'cut', d: 0.4, col: C.dark }); // vents
  soot(o, 0, 0, 13, 0.55, 104);
  weather(o, { grime: 1 }); scratches(o, 60, 3, rnd, { on: [hull, D] });
} };
M.petal = { span: 62, cell: 416, build(o, rnd) {
  part(o, ell(0, 0, 26, 26), { mode: 'ground', col: C.soot, a: 0.5, af: (x, y, sd, pr) => smooth(0, 0.5, pr) * (0.5 + 0.7 * fb(x, y, 2.5, 111)) });
  clods(o, rnd, 30, 12, 28);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.785, T = (x, y) => rp(x, y, 0, 0, a), c = Math.cos(a), s = Math.sin(a);
    const pid = part(o, poly(rot2([[8, -7.5], [21, -4.2], [25.5, -1.2], [25.5, 1.2], [21, 4.2], [8, 7.5]], 0, 0, a)), { z: 0.2, h: 1.2, bev: 0.4, ...metal(lin('#8a9096'), { wear: 0.5, spec: 0.5, gloss: 0.5 }), tilt: [-c * 0.08, -s * 0.08], zf: () => 2.0 });
    part(o, poly(rot2([[9, -6.2], [20, -3.4], [20, 3.4], [9, 6.2]], 0, 0, a)), { mode: 'paint', col: lin('#5a6068'), on: [pid] });
    for (const r of [-3, 0, 3]) part(o, tube(...T(9.5, r * 1.3), ...T(21, r * 0.6), 0.45), { z: 3.2 - 0.0, h: 0.4, zf: t => -1.0 * t, ...metal(C.gun2), on: [pid] });
    part(o, poly(rot2([[13.5, -5.8], [17.5, -4.6], [17.5, 4.6], [13.5, 5.8]], 0, 0, a)), { mode: 'paint', col: C.yel2, trim: 1, spec: 0.25, gloss: 0.45, wear: 1.1, metal: 0.1, on: [pid] });
    part(o, tube(...T(8.2, -6), ...T(8.2, 6), 0.9), { z: 1.4, h: 0.9, ...metal(C.dark) }); // hinge
    rivets(o, [T(22.5, -1.6), T(22.5, 1.6), T(11, -5.5), T(11, 5.5)], 2.6, 0.38);
    part(o, ell(...T(23.8, 0), 0.7, 0.7, 0), { mode: 'paint', col: lin('#ffffff'), emis: [0.9, 0.9, 0.9], glow: 1 }); }
  const hub = part(o, ell(0, 0, 10.5, 10.5, 0, 0.3), { h: 8, ...metal(C.gun, { spec: 0.5, gloss: 0.55 }) });
  part(o, ring(0, 0, 9.1, 1.4), { mode: 'paint', col: C.yel2, trim: 1, spec: 0.25, wear: 1.2, on: [hub] });
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; part(o, box(Math.cos(a) * 7.6, Math.sin(a) * 7.6, 1.2, 0.14, a, 0.05), { mode: 'cut', d: 0.35, dark: 0.4, on: [hub] }); }
  part(o, ell(0, 0, 6.4, 6.4), { mode: 'cut', z: 1.8, col: C.black, dp: 0, wear: 0 });
  part(o, ring(0, 0, 6.3, 0.7), { z: 1.6, h: 0.5, ...metal(C.dark, { wear: 0 }) });
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.5; part(o, box(Math.cos(a) * 4.5, Math.sin(a) * 4.5, 1.6, 0.8, a, 0.3), { z: 1.8, h: 1.4, ...metal(C.steel) }); } // clamps that held the cargo
  soot(o, 0, 0, 12, 0.4, 113);
  weather(o, { grime: 0.9 }); scratches(o, 70, 3, rnd, {});
} };
M.tube = { span: 42, cell: 288, build(o, rnd) {
  const ol = metal(lin('#5f6c44'), { wear: 0.7, spec: 0.35, gloss: 0.45, metal: 0.2 });
  const tb = part(o, tube(-16, 0, 15, 0, 4.3, 4.1), { h: 4.3, ...ol });
  part(o, tube(-17.2, 0, -15.5, 0, 5, 4.6), { h: 4.9, ...metal(C.dark) }); part(o, tube(15, 0, 17, 0, 4.4), { h: 4.4, ...metal(C.dark) });
  for (const x of [-17.3, 17.1]) part(o, ell(x, 0, 0.9, 3.4), { mode: 'cut', z: 1, col: C.black, dp: 0 });
  for (const x of [4.5, -10.5]) part(o, box(x, 0, 1, 4.4, 0, 0.1), { mode: 'paint', col: C.yel2, wear: 1.1, spec: 0.25, on: [tb] });
  for (const x of [-6, 10]) part(o, box(x, 0, 0.2, 4.5, 0, 0.05), { mode: 'cut', d: 0.3, dark: 0.4 });
  part(o, box(0, -0.8, 3.4, 1.2, 0, 0.4), { z: 4, h: 1.5, ...metal(C.dark) }); part(o, ell(2.8, -0.8, 0.7, 0.9), { z: 5.4, h: 0.6, col: lin('#06222c'), spec: 1, gloss: 0.9, emis: [0.02, 0.15, 0.2], glow: 0.4 }); // sight
  part(o, box(-3, 4.2, 1.4, 2.2, 0.2, 0.5), { z: 0.5, h: 3, ...metal(C.dark) }); // grip
  part(o, box(-12.5, 0, 1.4, 4.7, 0, 0.3), { mode: 'paint', col: C.rubber, spec: 0.1, metal: 0, wear: 0 }); // strap band
  stencil(o, 'DT-2 GAVEL', -2.5, 2.1, 1.25, 0, { col: C.white, a: 0.6 }); stencil(o, 'HE-AT', 9.5, -2, 1.1, 0, { col: C.yel, a: 0.6 });
  weather(o, { grime: 0.8, dust: 0.8 }); scratches(o, 30, 2.5, rnd, { on: [tb] });
} };

/* single-angle items (misc sheet): span, px, angle baked in */
const MISC = {};
MISC.samplec = { span: 18, px: 216, ang: 0, build(o, rnd) {
  part(o, ell(0, 1, 7, 5), { mode: 'ground', col: lin('#1a3a10'), a: 0.35, af: (x, y, sd, pr) => pr * fb(x, y, 1, 121) });
  const T = xf(0, 0, 0.5); const gl = part(o, tube(-4.2, -2.3, 4.2, 2.3, 2.5), { h: 2.5, col: (x, y) => { const [u, v] = T(x, y); return mix(0, 1, 0.5 + 0.5 * Math.sin(u * 1.3 + v * 2)) > 0.6 ? lin('#1c5a22') : C.glassG; }, spec: 1, gloss: 0.95, metal: 0, emis: [0.05, 0.32, 0.08], glow: 0.9, nodust: 1, nogrime: 1, nostreak: 1 });
  part(o, ell(-0.8, -0.6, 1.5, 0.6, 0.5), { mode: 'paint', col: lin('#c8ffd0'), emis: [0.25, 0.6, 0.3], glow: 1, a: 0.7, on: [gl] });
  for (const [x1, y1, x2, y2] of [[-5.6, -3, -3.4, -1.8], [3.4, 1.8, 5.6, 3]]) part(o, tube(x1, y1, x2, y2, 2.8), { h: 2.8, ...metal(C.steel, { spec: 0.7, gloss: 0.65, wear: 0.4 }) });
  part(o, tube(-6.1, -3.3, -5.6, -3, 1.4), { z: 1, h: 2, ...metal(C.dark) });
  weather(o, { grime: 0.5, dust: 0.5 });
} };
MISC.sampler = { span: 20, px: 240, ang: 0, build(o, rnd) {
  part(o, ell(0, 1, 8, 6), { mode: 'ground', col: lin('#3a1a06'), a: 0.35, af: (x, y, sd, pr) => pr * fb(x, y, 1, 131) });
  part(o, poly(rot2([[-5, -2.6], [-2.5, -5], [2.5, -5], [5, -2.6], [5, 2.6], [2.5, 5], [-2.5, 5], [-5, 2.6]], 0, 0, 0.3)), { h: 2.8, bev: 0.6, ...metal(C.gun, { wear: 0.6, spec: 0.55, gloss: 0.6 }) });
  rivets(o, [[-3.6, -3], [3.6, 3], [3, -3.6], [-3, 3.6]], 2.8, 0.4);
  for (const [x, y, r, hgt] of [[0, 0, 2.2, 5.2], [-1.8, 1.2, 1.4, 3.8], [1.6, -1.5, 1.3, 3.5], [1.4, 1.8, 1, 3]]) part(o, poly(rot2([[-r, 0], [0, -r * 0.85], [r, 0], [0, r * 0.85]], x, y, rnd())), { z: 2.6, h: hgt, bev: r * 0.9, col: lin('#c06010'), spec: 1, gloss: 0.9, metal: 0, emis: [0.55, 0.2, 0.03], glow: 1, nodust: 1, nogrime: 1 });
  weather(o, { grime: 0.6 });
} };
MISC.sampledrop = { span: 30, px: 300, ang: 0, build(o, rnd) {
  const sat = part(o, box(-1, 1, 6.5, 4.5, -0.25, 2), { h: 3.4, bev: 1.8, col: C.cloth, spec: 0.08, gloss: 0.3, metal: 0, var: 0.2, bump: 2, hn: (x, y) => (fb(x, y, 1, 141) - 0.5) * 0.8 });
  part(o, box(-1.4, -1.2, 6.2, 1.8, -0.25, 1), { z: 2.6, h: 1, bev: 0.6, col: lin('#2e3329'), spec: 0.1, metal: 0 }); // flap
  part(o, box(...rp(0, 0, -1, 1, -0.25), 0.8, 4.6, -0.25, 0.2), { mode: 'paint', col: C.yel, a: 0.8, on: [sat] });
  for (const [x, y, a] of [[7, 3.5, 0.6], [5, -5, -0.4], [-7.5, 5.5, 2.2]]) { const c = Math.cos(a), s = Math.sin(a); part(o, tube(x - c * 3, y - s * 3, x + c * 3, y + s * 3, 1.5), { h: 1.5, col: C.glassG, spec: 1, gloss: 0.95, metal: 0, emis: [0.05, 0.3, 0.08], glow: 0.9, nodust: 1 });
    for (const e of [-1, 1]) part(o, tube(x + c * e * 2.6, y + s * e * 2.6, x + c * e * 3.6, y + s * e * 3.6, 1.7), { h: 1.7, ...metal(C.steel) }); }
  weather(o, { grime: 0.8 });
} };
MISC.mine = { span: 20, px: 240, ang: 0, build(o, rnd) {
  scorch(o, 0, 0, 8, 8, 0.25, 0, 151);
  const b = part(o, ell(0, 0, 6.6, 6.6, 0, 0.3), { h: 2.2, ...metal(lin('#3c4230'), { wear: 0.8 }) });
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; part(o, box(Math.cos(a) * 5.8, Math.sin(a) * 5.8, 0.9, 0.16, a, 0.05), { mode: 'cut', d: 0.35, dark: 0.4, on: [b] }); }
  part(o, ring(0, 0, 5.2, 1.1), { mode: 'paint', col: (x, y) => (Math.floor((Math.atan2(y, x) / TAU + 1) * 6) % 2 ? C.yel2 : C.dark), wear: 1, on: [b] });
  const tp = part(o, ell(0, 0, 3.8, 3.8, 0, 0.2), { z: 1.6, h: 0.9, ...metal(C.steel, { wear: 0.5, spec: 0.6, gloss: 0.6 }) });
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.3; part(o, tube(Math.cos(a) * 1.8, Math.sin(a) * 1.8, Math.cos(a) * 3.4, Math.sin(a) * 3.4, 0.35), { z: 2.5, h: 0.6, ...metal(C.dark) }); }
  part(o, ell(0, 0, 1.5, 1.5), { z: 2.5, h: 0.6, col: lin('#1a0606'), spec: 1, gloss: 0.9, metal: 0 }); // sensor lens (lamp drawn live)
  weather(o, { grime: 0.9 }); scratches(o, 14, 2, rnd, { on: [b, tp] });
} };
MISC.emitter = { span: 36, px: 360, ang: 0, build(o, rnd) {
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU - Math.PI / 2, ex = Math.cos(a) * 13, ey = Math.sin(a) * 13; part(o, tube(0, 0, ex, ey, 1.2, 0.9), { h: 1.1, zf: t => 4.5 * (1 - t), ...metal(C.gun2) });
    part(o, ell(ex, ey, 2, 2), { h: 0.8, ...metal(C.dark) }); rivets(o, [[ex, ey]], 0.8, 0.45); }
  const base = part(o, ell(0, 0, 6.4, 6.4, 0, 0.25), { h: 6, ...metal(C.gun, { spec: 0.55, gloss: 0.6 }) });
  part(o, ring(0, 0, 5.3, 1.3), { mode: 'paint', col: (x, y) => (Math.floor((Math.atan2(y, x) / TAU + 1) * 16) % 2 ? C.yel2 : C.dark), wear: 1, on: [base] });
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + Math.PI / 6; part(o, ell(Math.cos(a) * 4.2, Math.sin(a) * 4.2, 1.3, 1.3), { z: 5.2, h: 1.2, col: lin('#0a2a36'), spec: 1, gloss: 0.9, metal: 0.2, emis: [0.1, 0.55, 0.75], glow: 1 }); } // coil caps
  part(o, ell(0, 0, 3, 3, 0, 0.6), { z: 5.6, h: 2.6, col: lin('#20a0c8'), spec: 1, gloss: 0.95, metal: 0, emis: [0.25, 0.85, 1.1], glow: 1, nogrime: 1, nodust: 1 }); // emitter crystal
  part(o, ring(0, 0, 3.4, 0.6), { z: 5.4, h: 0.6, ...metal(C.steel) });
  for (let k = 0; k < 2; k++) { let x = 4, y = k ? 3 : -3, a = k ? 0.8 : -0.6; for (let s = 0; s < 5; s++) { const nx = x + Math.cos(a) * 2.6, ny = y + Math.sin(a) * 2.6; part(o, tube(x, y, nx, ny, 0.45), { h: 0.45, col: C.rubber, spec: 0.3, gloss: 0.5, metal: 0 }); x = nx; y = ny; a += (rnd() - 0.5); } }
  weather(o, { grime: 0.8 }); scratches(o, 20, 2.5, rnd, { on: [base] });
} };
MISC.beacon = { span: 24, px: 288, ang: 0, front: true, build(o, rnd) { // front view relief: y up = negative, base at y = 8
  o.noShadow = true; const Y = 8;
  for (const s of [-1, 1]) part(o, poly([[s * 2.2, Y - 3], [s * 5, Y + 0.6], [s * 4.2, Y + 1.2], [s * 1.2, Y - 1]]), { h: 1.5, bev: 0.5, ...metal(C.dark) }); // feet
  const bd = part(o, tube(0, Y - 0.5, 0, Y - 9, 3.1), { h: 3.1, ...metal(C.gun2, { wear: 0.6, spec: 0.55, gloss: 0.6 }) });
  part(o, box(0, Y - 5, 3.2, 0.75, 0, 0.1), { mode: 'paint', col: C.grey, trim: 1, spec: 0.3, wear: 0.6, on: [bd] });
  for (const yy of [Y - 2.3, Y - 7.4]) part(o, box(0, yy, 3.2, 0.12, 0, 0.05), { mode: 'cut', d: 0.4, dark: 0.5 });
  part(o, ell(0, Y - 9.3, 3.1, 1.3), { z: 3.4, h: 0.4, ...metal(C.steel, { spec: 0.7 }) }); // top cap
  part(o, tube(0, Y - 9.6, 0, Y - 11.6, 1.4), { z: 3.5, h: 1.4, col: lin('#c8c8c8'), spec: 1, gloss: 0.9, metal: 0, trim: 0.8 }); // lamp dome
  part(o, tube(1.6, Y - 9.5, 2.4, Y - 15.5, 0.25), { z: 3.6, h: 0.25, ...metal(C.dark) }); // whip antenna
  weather(o, { grime: 0.6, dust: 0.6 });
} };
MISC.nade = { span: 14, px: 168, ang: 0, build(o, rnd) {
  const T = xf(0, 0, 0);
  const b = part(o, ell(0, 0, 4.6, 4.1, 0, 0.5), { h: 4.2, col: C.grey, spec: 0.35, gloss: 0.5, metal: 0.2, trim: 1, wear: 0.5, hn: (x, y) => { const [u, v] = T(x, y); return -0.35 * (Math.abs(Math.sin(u * 1.5)) < 0.15 || Math.abs(Math.sin(v * 1.5)) < 0.15 ? 1 : 0); } });
  part(o, box(4.3, 0, 1.3, 1.6, 0, 0.4), { z: 1.6, h: 2.6, ...metal(C.steel, { spec: 0.7, gloss: 0.65 }) }); // fuse
  part(o, box(1.8, -2.4, 3, 0.55, 0.5, 0.2), { z: 4, h: 0.5, ...metal(C.steel) }); // lever
  part(o, ring(5.6, 0.8, 1, 0.3), { z: 2.8, h: 0.4, ...metal(C.bare) }); // pin ring
  weather(o, { grime: 0.5, dust: 0.4 });
} };
function wcase(col) { return { span: 40, px: 320, ang: -0.3, build(o, rnd) {
  const c = part(o, box(0, 0, 15.5, 5.6, 0, 1.4), { h: 4.4, bev: 1.4, ...metal(col, { wear: 0.6, spec: 0.4, gloss: 0.5, metal: 0.25 }) });
  part(o, box(0, 0, 13, 3.6, 0, 0.8), { mode: 'cut', d: 0.35, dark: 0.15, af: (x, y, sd) => sd > -0.35 ? 1 : 0 });
  for (const x of [-9, 9]) part(o, box(x, -5.6, 1.4, 0.9, 0, 0.3), { z: 2.5, h: 2.2, ...metal(C.steel) });
  part(o, tube(-4, 6.6, 4, 6.6, 0.7), { z: 1.6, h: 0.8, ...metal(C.dark) }); // handle
  part(o, box(9.5, 0, 2.6, 0.45, 0, 0.1), { mode: 'paint', col: lin('#80e8ff'), emis: [0.2, 0.7, 0.95], glow: 1 });
  stencil(o, 'ORDNANCE', -3, 0, 2, 0, { col: C.white, a: 0.55 });
  weather(o, { grime: 0.8 }); scratches(o, 25, 3, rnd, { on: [c] });
} }; }
MISC.caseb = wcase(lin('#3e4c5c')); MISC.caseo = wcase(lin('#5c6842'));
MISC.pack = { span: 28, px: 280, ang: 0, build(o, rnd) {
  const p = part(o, box(0, 0, 9, 8, 0, 2.6), { h: 6, bev: 2.6, ...metal(lin('#34495e'), { wear: 0.6, spec: 0.35, gloss: 0.5, metal: 0.25 }) });
  part(o, box(0, -4.2, 8.4, 2.6, 0, 1.2), { z: 5.2, h: 1.2, bev: 0.6, ...metal(lin('#2a3a4a')) });
  for (const s of [-1, 1]) part(o, tube(s * 5, -9, s * 5.5, 9, 0.9), { h: 0.9, zf: t => 5.4 * Math.sin(t * Math.PI) + 0.5, col: C.rubber, spec: 0.15, gloss: 0.4, metal: 0 }); // straps
  part(o, box(0, 1.5, 4, 1.1, 0, 0.3), { mode: 'paint', col: lin('#a0f0ff'), emis: [0.3, 0.8, 1], glow: 1 });
  rivets(o, [[-7, 5], [7, 5], [-7, -6], [7, -6]], 6, 0.4);
  weather(o, { grime: 0.8 }); scratches(o, 20, 2.5, rnd, { on: [p] });
} };
function supply(used) { return { span: 40, px: 320, ang: 0, build(o, rnd) {
  const bx = part(o, box(0, 0, 16, 14, 0, 1.6), { h: 9, bev: 1.4, ...metal(used ? lin('#36443a') : lin('#40564a'), { wear: 0.7 }) });
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) part(o, box(sx * 14, sy * 12, 2.4, 2.4, 0, 0.8), { h: 9.6, bev: 0.8, ...metal(C.steel, { wear: 0.5 }) });
  const cr = { mode: 'max', z: 9, h: 0.7, bev: 0.3, col: used ? lin('#3a4a3c') : lin('#6aff7a'), spec: 0.5, gloss: 0.6, metal: 0, emis: used ? null : [0.2, 0.75, 0.28], glow: used ? 0 : 1, nogrime: 1 };
  part(o, box(0, 0, 3, 10, 0, 0.4), cr); part(o, box(0, 0, 10, 3, 0, 0.4), cr);
  for (const s of [-1, 1]) part(o, box(s * 16.2, 0, 0.6, 6, 0, 0.2), { z: 3, h: 3, ...metal(C.dark) });
  stencil(o, 'RESUPPLY', 0, -11.2, 1.7, 0, { col: C.white, a: 0.55, on: [bx] });
  weather(o, { grime: used ? 1.2 : 0.8 }); scratches(o, 30, 3, rnd, { on: [bx] });
} }; }
MISC.supply0 = supply(false); MISC.supply1 = supply(true);
MISC.podbody = { span: 56, px: 512, ang: Math.atan2(1, Math.sin(0.31)), build(o, rnd) { // pod axis along x, nose +x (drawn rotated by the baked angle)
  o.noShadow = true;
  for (const s of [-1, 1]) part(o, poly([[-11, s * 5], [-23, s * 12.5], [-24, s * 10], [-15, s * 4]]), { z: 0.5, h: 1.5, bev: 0.4, ...metal(C.gun2) });
  const hull = part(o, tube(-17, 0, 11, 0, 7.2, 7.8), { h: 7.6, ...metal(C.gun, { spec: 0.55, gloss: 0.6, wear: 0.6 }) });
  part(o, tube(11, 0, 20, 0, 7.8, 3), { h: 6.6, ...metal(C.gun, { spec: 0.55, gloss: 0.6, wear: 0.4 }) });
  part(o, tube(-19, 0, -16.5, 0, 6, 6.8), { h: 6.4, ...metal(C.dark) }); // engine bell
  for (const gx of [-9, -1, 7]) part(o, box(gx, 0, 0.22, 8.5, 0, 0.05), { mode: 'cut', d: 0.5, dark: 0.5 });
  part(o, box(-4, 0, 1.8, 8.5, 0, 0.1), { mode: 'paint', col: C.yel2, wear: 1, spec: 0.3, on: [hull] });
  part(o, box(2, -3.6, 10, 0.18, 0, 0.05), { mode: 'cut', d: 0.3, dark: 0.4 });
  for (const gx of [-11, -2.5, 5.5]) for (let yy = -5; yy <= 5; yy += 2.5) rivets(o, [[gx, yy]], 7.6 * Math.sqrt(Math.max(0, 1 - (yy / 7.6) ** 2)) - 0.1, 0.35);
  part(o, tube(8, 0, 21, 0, 9, 4), { mode: 'paint', col: (x, y) => fb(x, y, 1.5, 161) > 0.55 ? lin('#2a2440') : C.soot, af: (x) => smooth(9, 17, x), spec: 0.55, wear: 0 });
  part(o, ell(18.8, 0, 3.4, 3.4), { mode: 'paint', col: lin('#ff9040'), emis: [1.1, 0.45, 0.12], glow: 1, af: (x, y, sd, pr) => pr * pr * (0.6 + 0.4 * fb(x, y, 0.8, 162)) });
  stencil(o, 'LS', -9.5, 0, 3, Math.PI / 2, { col: C.white, a: 0.5, on: [hull] });
  weather(o, { grime: 0.8 }); scratches(o, 50, 3, rnd, { on: [hull] });
} };

/* ---------------- bake ---------------- */
function build(def, name, SS) { const o = Obj(def.span, (def.cell || def.px) / def.span * SS, (name.length * 977 + name.charCodeAt(0) * 31) | 0), rnd = rng(o.seed * 13 + 5); def.build(o, rnd); return o; }
async function bakeRot(name, SS) {
  const def = M[name], cell = def.cell, o = build(def, name, SS), pages = cell > 512 ? 2 : 1, cols = pages === 2 ? 4 : 8, rows = 4, per = 32 / pages, half = cell / 2;
  const at = [], gl = [], tr = []; for (let p = 0; p < pages; p++) { at.push(canvas(cell * cols, cell * rows)); gl.push(canvas(half * cols, half * rows)); tr.push(canvas(cell * cols, cell * rows)); }
  let anyG = 0, anyT = 0; const tmp = canvas(cell, cell), tg = tmp.getContext('2d');
  for (let i = 0; i < NA; i++) { const r = renderCell(o, i / NA * TAU, cell, SS), p = (i / per) | 0, k = i % per, cx = (k % cols) * cell, cy = ((k / cols) | 0) * cell;
    at[p].getContext('2d').putImageData(r.img, cx, cy); if (r.anyT) { tr[p].getContext('2d').putImageData(r.timg, cx, cy); anyT = 1; }
    if (r.anyG) { anyG = 1; tg.putImageData(r.gimg, 0, 0); const g = gl[p].getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(tmp, 0, 0, cell, cell, cx / 2, cy / 2, half, half); } }
  const out = [], sfx = p => pages === 2 ? (p ? '-b' : '-a') : '';
  for (let p = 0; p < pages; p++) { out.push({ file: 'props-' + name + sfx(p) + '.webp', url: webp(at[p], +(OPT.q || 0.84)) }); if (anyG) out.push({ file: 'propsglow-' + name + sfx(p) + '.webp', url: webp(gl[p], 0.8) }); if (anyT) out.push({ file: 'propstrim-' + name + sfx(p) + '.webp', url: webp(tr[p], 0.85) }); }
  return { out, man: { cell, span: def.span, pages, cols, glow: !!anyG, trim: !!anyT }, sheet: at[0] };
}
async function bakeMisc(SS) {
  const names = Object.keys(MISC), CELL = 512, at = canvas(CELL * 4, CELL * 4), gl = canvas(CELL * 2, CELL * 2), tr = canvas(CELL * 4, CELL * 4), man = {};
  names.forEach((n, i) => { const d = MISC[n], o = build(d, n, SS), r = renderCell(o, d.ang, d.px, SS), cx = (i % 4) * CELL + (CELL - d.px) / 2, cy = ((i / 4) | 0) * CELL + (CELL - d.px) / 2;
    at.getContext('2d').putImageData(r.img, cx, cy); if (r.anyT) tr.getContext('2d').putImageData(r.timg, cx, cy);
    if (r.anyG) { const t = canvas(d.px, d.px); t.getContext('2d').putImageData(r.gimg, 0, 0); gl.getContext('2d').drawImage(t, cx / 2, cy / 2, d.px / 2, d.px / 2); }
    man[n] = { i, span: d.span, px: d.px, ang: +d.ang.toFixed(4), glow: !!r.anyG, trim: !!r.anyT }; });
  { const g = gl.getContext('2d'); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#000'; g.fillRect(0, 0, gl.width, gl.height); }
  return { out: [{ file: 'props-misc.webp', url: webp(at, 0.9) }, { file: 'propsglow-misc.webp', url: webp(gl, 0.8) }, { file: 'propstrim-misc.webp', url: webp(tr, 0.88) }], man, sheet: at };
}
function preview(res) { // contact sheet: a few angles per item at full size and at about game size, on a dark ground
  const W = 2400, rows = Object.keys(res); let Hh = 0; for (const n of rows) Hh += (res[n].man.cell || 512) * 0.7 + 30;
  const cv = canvas(W, Hh), g = cv.getContext('2d'); g.fillStyle = '#4a4036'; g.fillRect(0, 0, W, Hh);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${hash2(i, 3, 3) > 0.5 ? '20,16,12' : '120,100,80'},.25)`; g.fillRect(hash2(i, 1, 3) * W, hash2(i, 2, 3) * Hh, 3, 3); }
  let y = 0;
  for (const n of rows) { const r = res[n], m = r.man; g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(n, 6, y + 18);
    if (n === 'misc') { g.drawImage(r.sheet, 0, 0, 2048, 2048, 80, y + 20, 1100, 1100); g.drawImage(r.sheet, 0, 0, 2048, 2048, 1200, y + 20, 360, 360); y += 1150; continue; }
    const c = m.cell, s = c * 0.7; let x = 80;
    for (const i of [0, 4, 9, 13]) { const p = i >= 16 && m.pages === 2 ? 1 : 0, k = m.pages === 2 ? i % 16 : i; g.drawImage(r.sheet, (k % m.cols) * c, ((k / m.cols) | 0) * c, c, c, x, y + 22, s, s); x += s; }
    for (let i = 0; i < 16; i += 2) { const k = m.pages === 2 ? i : i, sz = c / 3.2; g.drawImage(r.sheet, (k % m.cols) * c, ((k / m.cols) | 0) * c, c, c, x, y + 22 + (s - sz) / 2, sz, sz); x += sz * 0.95; }
    y += s + 30; }
  return cv;
}
window.bake = async (opts = {}) => { OPT = opts;
  const SS = +(opts.ss || 2), all = [...Object.keys(M), 'misc'], only = opts.only ? opts.only.split(',') : all, out = [], res = {}, man = { angles: NA, rot: {}, misc: null, miscCell: 512 };
  for (const n of only) { const t0 = performance.now(); const r = n === 'misc' ? await bakeMisc(SS) : await bakeRot(n, SS); res[n] = r; out.push(...r.out); if (n === 'misc') man.misc = r.man; else man.rot[n] = r.man; console.log(n, ((performance.now() - t0) / 1000).toFixed(1) + ' s'); }
  if (!opts.only) out.push({ file: 'props.json', json: man }); else console.log(JSON.stringify(man));
  if (opts.preview !== '0') out.push({ file: '../../../../../../tmp/preview/props/sheet-' + (opts.tag || only.join('_')).slice(0, 60) + '.png', url: preview(res).toDataURL('image/png') });
  return out;
};
})();
