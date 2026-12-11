/* Swarm bug atlases: each bug is a 3D height/material model (ellipsoid segments, banded armour, sacs, horns) evaluated per pixel
   in the bug's own frame for 32 facing angles, then lit in SCREEN space (top-left key light), so the light never turns with the bug.
   Output: bug-<type>.webp (8x4 cells), bugglow-<type>.webp (emissive mask) and bugs.json. Legs are not drawn: the game animates them. */
(() => {
const NA = 32, COLS = 8, ROWS = 4;
const TYPES = {
  skitter: { cell: 160, world: 3.4 }, hunter: { cell: 160, world: 3.4 }, flyer: { cell: 160, world: 4.0 },
  spitter: { cell: 208, world: 3.4 }, burrower: { cell: 208, world: 3.4 }, spewer: { cell: 256, world: 3.4 },
  brute: { cell: 288, world: 3.4 }, charger: { cell: 288, world: 3.4 }, titan: { cell: 448, world: 3.4 },
};
const LT = (() => { const l = [-0.6, -0.8, 0.9], n = Math.hypot(...l); return l.map(v => v / n); })();
const HV = (() => { const h = [LT[0], LT[1], LT[2] + 1], n = Math.hypot(...h); return h.map(v => v / n); })();
const nz = (x, y, s) => vnoise(x, y, 4096, s); // non-tiling value noise in model units
const fb = (x, y, s) => (nz(x, y, s) * 0.55 + nz(x * 2.1, y * 2.1, s + 7) * 0.3 + nz(x * 4.3, y * 4.3, s + 13) * 0.15);
const sm = smooth, lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const c3 = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

/* ---------- material output (reset per pixel) ---------- */
function setM(o, c, sp, sh) { o.r = c[0]; o.g = c[1]; o.b = c[2]; o.sp = sp; o.sh = sh; }

/* ---------- parts: { x, y, rad, h(bx, by) -> height (R units) or -1, m(bx, by, h, o) } ---------- */
/* banded armour segment (isopod / armadillo): n overlapping plates front->rear, each a curved plate with a lit lip and a dark gap */
function band(cx, rx, ry, hz, n, P, op = {}) {
  const p = op.p || 2.4, base = op.base || 0, seam = op.seam ?? 0.62, s = {}, keel = op.keel ?? 0.03, seed = op.seed || 1, flare = op.flare ?? 0.07;
  return { x: cx, y: 0, rad: Math.max(rx, ry * 1.1) + 0.02, s,
    h(bx, by) {
      const u = (bx - cx) / rx; if (u <= -1 || u >= 1) return -1;
      const prof = Math.pow(1 - Math.pow(Math.abs(u), p), 1 / p);
      const sg = (1 - u) / 2 * n, k = Math.min(n - 1, Math.floor(sg)), t = sg - k;
      const pl = sm(0.03, 0.18, t) * (0.8 + 0.2 * t) * (1 - sm(0.87, 0.97, t));
      const ryx = ry * prof * (1 - flare + flare * pl + (op.flareK ? op.flareK(k) : 0)); const v = by / ryx; if (v <= -1 || v >= 1) return -1;
      const av = Math.abs(v), cs = Math.sqrt(1 - v * v);
      let h = base + hz * Math.pow(prof, 0.55) * Math.pow(cs, 0.8) * (0.8 + 0.2 * Math.sqrt(pl));
      h -= hz * 0.045 * Math.exp(-(((av - seam) / 0.045) ** 2)) * sm(0.05, 0.3, pl); // lateral seam: side plates
      h += hz * keel * Math.exp(-((v / 0.09) ** 2)); // dorsal keel
      h += (fb(bx * 9, by * 9, seed) - 0.5) * 0.012 * hz; // pitted chitin
      s.t = t; s.k = k; s.v = v; s.av = av; s.pl = pl; s.u = u; return h;
    },
    m(bx, by, h, o) {
      const { t, k, av, pl } = s, n1 = fb(bx * 5, by * 5, seed + 3), hk = hash2(k, seed, 11);
      let c = lerp3(P.plate, P.plate2 || P.plate, hk * 1.1 + n1 * 0.4 - 0.25);
      const scr = 1 - sm(0.004, 0.02, Math.abs(fb(bx * 3 + k * 7, by * 11, seed + 31) - 0.5)); c = lerp3(c, P.lip, scr * 0.35 * sm(0.3, 0.6, pl)); // scratches
      c = lerp3(c, P.side || c, sm(seam - 0.03, seam + 0.08, av) * 0.6);
      c = lerp3(c, P.lip, sm(0.55, 0.78, t) * (1 - sm(0.8, 0.88, t)) * 0.7); // pale worn lip on each plate's rear edge
      const g = (1 - sm(0.03, 0.3, pl)); c = lerp3(c, P.gap, g); // dark chitin in the gaps
      c = lerp3(c, P.gap, Math.exp(-(((av - seam) / 0.04) ** 2)) * 0.6 * sm(0.05, 0.3, pl));
      c = lerp3(c, P.gap, sm(0.82, 1, av) * 0.35); // underside rolls into shadow
      const sc = 0.88 + 0.24 * fb(bx * 14, by * 14, seed + 9); c = [c[0] * sc, c[1] * sc, c[2] * sc];
      setM(o, c, mix(op.spec ?? 1.0, 0.3, g), op.shine ?? 55);
    } };
}
function ell(cx, cy, rx, ry, hz, col, op = {}) { // ellipsoid dome; op: base, rot, sp, sh, mat(bx,by,lx,ly,q,o)
  const base = op.base || 0, ca = Math.cos(op.rot || 0), sa = Math.sin(op.rot || 0), pw = op.pw || 0.5, s = {};
  return { x: cx, y: cy, rad: Math.max(rx, ry) + 0.02, s,
    h(bx, by) { const dx = bx - cx, dy = by - cy, lx = (dx * ca + dy * sa) / rx, ly = (-dx * sa + dy * ca) / ry, q = lx * lx + ly * ly; if (q >= 1) return -1;
      s.lx = lx; s.ly = ly; s.q = q; let h = base + hz * Math.pow(1 - q, pw); if (op.bump) h += op.bump(bx, by, lx, ly, q); return h; },
    m(bx, by, h, o) { setM(o, col, op.sp ?? 0.8, op.sh ?? 60); if (op.mat) op.mat(bx, by, s.lx, s.ly, s.q, o); } };
}
function tube(pts, r0, r1, col, op = {}) { // tapered capsule along a polyline (mandibles, horns, claws)
  const base = op.base || 0, L = []; let tot = 0; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(l); tot += l; }
  let mx = 0, my = 0; for (const q of pts) { mx += q[0] / pts.length; my += q[1] / pts.length; }
  let rad = 0; for (const q of pts) rad = Math.max(rad, Math.hypot(q[0] - mx, q[1] - my)); const s = {};
  return { x: mx, y: my, rad: rad + Math.max(r0, r1) + 0.02, s,
    h(bx, by) { let best = 9, bt = 0, acc = 0;
      for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], ex = b[0] - a[0], ey = b[1] - a[1], ll = L[i - 1] * L[i - 1];
        const tt = clamp(((bx - a[0]) * ex + (by - a[1]) * ey) / ll, 0, 1), d = Math.hypot(bx - a[0] - ex * tt, by - a[1] - ey * tt);
        if (d < best) { best = d; bt = (acc + tt * L[i - 1]) / tot; } acc += L[i - 1]; }
      const r = mix(r0, r1, Math.pow(bt, op.tp || 1)); if (best >= r) return -1; s.t = bt; s.d = best / r;
      return base + mix(op.b0 || 0, op.b1 || 0, bt) + Math.sqrt(r * r - best * best) * (op.flat || 1); },
    m(bx, by, h, o) { let c = col; if (op.tip) c = lerp3(col, op.tip, sm(0.4, 1, s.t)); setM(o, c, op.sp ?? 1, op.sh ?? 80); } };
}
function cone(cx, cy, r, hz, col, op = {}) {
  const base = op.base || 0;
  return { x: cx, y: cy, rad: r, h(bx, by) { const d = Math.hypot(bx - cx, by - cy) / r; if (d >= 1) return -1; return base + hz * Math.pow(1 - d, 1.25); },
    m(bx, by, h, o) { setM(o, lerp3(col, op.tip || col, sm(base, base + hz, h)), 1, 80); } };
}
/* glossy translucent bile sac with veins */
function sac(cx, cy, rx, ry, hz, op = {}) {
  const seed = op.seed || 5, kE = op.glow ?? 1;
  return ell(cx, cy, rx, ry, hz, [0, 0, 0], { base: op.base, rot: op.rot, sp: 1.3, sh: 110,
    bump: (bx, by) => 0.008 * hz * (fb(bx * 3, by * 3, seed + 2) - 0.5),
    mat(bx, by, lx, ly, q, o) {
      const th = Math.sqrt(1 - q), vn = Math.abs(fb(bx * 4, by * 4, seed) - 0.5), vein = 1 - sm(0.006, 0.028, vn), vn2 = 1 - sm(0.004, 0.016, Math.abs(fb(bx * 9 + 3, by * 9, seed + 4) - 0.5));
      let c = lerp3([0.26, 0.26, 0.05], [0.62, 0.64, 0.17], th); c = lerp3(c, [0.4, 0.22, 0.06], Math.max(vein * 0.7, vn2 * 0.35));
      setM(o, c, 1.3, 110); o.wr = 0.55; const e = kE * (0.05 + 0.2 * th * th) * (1 - vein * 0.8); o.er = e * 0.75; o.eg = e * 0.95; o.eb = e * 0.18;
    } });
}

/* ---------- palettes ---------- */
const PAL = {
  tan: { plate: c3('#c48a46'), plate2: c3('#9c6228'), lip: c3('#ecc88a'), gap: c3('#3a2210'), side: c3('#9a6a38') },
  red: { plate: c3('#b0703e'), plate2: c3('#94532a'), lip: c3('#e0b88a'), gap: c3('#3a2210'), side: c3('#7e4422') },
  amb: { plate: c3('#cc8e40'), plate2: c3('#a8682a'), lip: c3('#f0cc88'), gap: c3('#3a2210'), side: c3('#a06a30') },
  dark: { plate: c3('#b27640'), plate2: c3('#8a5226'), lip: c3('#e0b880'), gap: c3('#3a2210'), side: c3('#80542c') },
  helm: { plate: c3('#cba674'), plate2: c3('#ad8452'), lip: c3('#f0d8a8'), gap: c3('#3a2210'), side: c3('#a8885c') },
  grub: { plate: c3('#b8905e'), plate2: c3('#9c7446'), lip: c3('#dcc092'), gap: c3('#3a2412'), side: c3('#8a6640') },
};
const HEAD = c3('#5a3418'), HEADL = c3('#7a4a22'), CREAM = c3('#e2cc9a'), HORN = c3('#a8885a'), DK = c3('#2a160a');
const GREEN = [0.55, 1.0, 0.25];
function headMat(glow, gc = GREEN) { // dark glossy head, pale front lip, glowing mouth
  return (bx, by, lx, ly, q, o) => {
    let c = lerp3(HEAD, HEADL, fb(bx * 6, by * 6, 21) * 0.8);
    c = lerp3(c, DK, sm(0.55, 0.95, q) * 0.4);
    if (glow) { const m = sm(0.25, 0.75, lx) * (1 - sm(0.25, 0.7, Math.abs(ly))); c = lerp3(c, [0.3, 0.42, 0.1], m * Math.min(1, glow)); const e = m * glow; o.er = gc[0] * e; o.eg = gc[1] * e; o.eb = gc[2] * e; }
    setM(o, c, 0.9, 70);
  };
}
const eye = (x, y, r, g, gc = GREEN) => ell(x, y, r, r * 0.8, r * 0.75, [0.05, 0.04, 0.03], { base: 0, sp: 1.6, sh: 140,
  mat: (bx, by, lx, ly, q, o) => { const e = g * (1 - q) ; o.er = gc[0] * e; o.eg = gc[1] * e; o.eb = gc[2] * e; setM(o, lerp3([0.05, 0.04, 0.03], [0.2, 0.35, 0.08], g * 0.6 * (1 - q)), 1.6, 140); } });
const mand = (x, y, s, len, w, b) => tube([[x, y * s], [x + len * 0.55, (y + w * 0.4) * s], [x + len, y * 0.25 * s]], w * 0.18, w * 0.03, HORN, { base: b, tip: [0.3, 0.2, 0.1], sh: 90 });
/* green breathing vent (weak spot): fleshy dome with glowing slits */
function vent(cx, rx, ry, hz, base, k = 1) {
  return ell(cx, 0, rx, ry, hz, [0, 0, 0], { base, sp: 1.2, sh: 90,
    bump: (bx, by, lx, ly) => -0.02 * hz * (Math.cos(ly * 9) > 0.55 ? 1 : 0),
    mat(bx, by, lx, ly, q, o) {
      const sl = sm(0.55, 0.95, Math.cos(ly * 9)) * (1 - sm(0.6, 0.95, Math.abs(lx))), rim = sm(0.55, 0.95, q);
      let c = lerp3([0.22, 0.42, 0.1], [0.08, 0.14, 0.04], rim); c = lerp3(c, [0.75, 1, 0.45], sl);
      setM(o, c, 1.2, 90); o.wr = 0.4; const e = k * ((1 - rim) * 0.35 + sl * 0.9); o.er = 0.45 * e; o.eg = 1.0 * e; o.eb = 0.25 * e;
    } });
}
function crescent(cx, rx, ry, hz, ix, irx, iry, col, base) { // charger's pale front shield (outer ellipse minus inner)
  const s = {};
  return { x: cx, y: 0, rad: Math.max(rx, ry) + 0.02, s,
    h(bx, by) { const lx = (bx - cx) / rx, ly = by / ry, q = lx * lx + ly * ly; if (q >= 1) return -1; const qi = ((bx - ix) / irx) ** 2 + (by / iry) ** 2; if (qi < 1) return -1;
      s.q = q; s.qi = qi; s.ly = ly; const ridge = Math.sin(Math.sqrt(q) * 26) * 0.012 * hz;
      return base + hz * Math.pow(1 - q, 0.4) * sm(1, 1.35, qi) + ridge * sm(1, 1.3, qi); },
    m(bx, by, h, o) { let c = lerp3(col, [0.55, 0.42, 0.28], sm(0.6, 1, s.q) * 0.5); c = lerp3(c, [0.4, 0.28, 0.16], (1 - sm(1, 1.12, s.qi)) * 0.6);
      const n = fb(bx * 7, by * 7, 44); c = c.map(v => v * (0.85 + 0.3 * n)); setM(o, c, 1.1, 90); } };
}
function wing(rx0, ry0, ang, len, wid, hb, seed) {
  const ca = Math.cos(ang), sa = Math.sin(ang), cx = rx0 + ca * len * 0.5, cy = ry0 + sa * len * 0.5, s = {};
  return { x: cx, y: cy, rad: len * 0.5 + 0.03, s,
    h(bx, by) { const dx = bx - rx0, dy = by - ry0, a = dx * ca + dy * sa, c = -dx * sa + dy * ca, u = a / len; if (u <= 0 || u >= 1) return -1;
      const half = wid * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.7) * (1 - 0.25 * u), cc = c / half; if (cc <= -1 || cc >= 1) return -1;
      s.u = u; s.c = cc; s.a = a; s.cw = c; return hb + 0.05 * Math.sqrt(1 - cc * cc) * (1 - u) + 0.02 * u; },
    m(bx, by, h, o) { const { u, c } = s;
      const vr = voronoi(((s.a * 3.2) % 1 + 1) % 1, ((s.cw * 3.2 + 0.5) % 1 + 1) % 1, 5, seed);
      const cell = 1 - sm(0.02, 0.07, vr[1] - vr[0]);
      let vein = Math.max(1 - sm(0.03, 0.09, Math.abs(c + 0.55)), 1 - sm(0.02, 0.07, Math.abs(c - 0.1)), 1 - sm(0.02, 0.07, Math.abs(c - 0.6)) * 0.8, cell * 0.8);
      vein = Math.max(vein, 1 - sm(0.06, 0.2, u) * 1); // root
      const edge = sm(0.86, 1, Math.abs(c)) + sm(0.92, 1, u); vein = Math.max(vein, Math.min(1, edge) * 0.9);
      const irid = 0.5 + 0.5 * Math.sin(u * 7 + c * 3);
      let col = lerp3([0.78, 0.76, 0.62], [0.62, 0.74, 0.8], irid * 0.5); col = lerp3(col, [0.24, 0.13, 0.06], vein);
      setM(o, col, 1.4, 120); o.a = mix(0.34, 0.92, vein); o.wr = 0.6; }
  };
}

/* ---------- the bug models (R = 1, +x = head) ---------- */
function models(type) {
  const P = [];
  if (type === 'skitter') {
    P.push(band(-0.74, 0.9, 0.5, 0.52, 8, PAL.tan, { base: 0.08, seed: 3 }));
    P.push(band(0.2, 0.32, 0.4, 0.48, 2, PAL.tan, { base: 0.1, seed: 4, keel: 0.05 }));
    P.push(ell(0.66, 0, 0.3, 0.3, 0.38, HEAD, { base: 0.08, mat: headMat(1.1) }));
    for (const s of [-1, 1]) { P.push(eye(0.78, s * 0.17, 0.07, 0.9)); P.push(mand(0.86, 0.14, s, 0.42, 0.5, 0.12)); }
  } else if (type === 'hunter') {
    P.push(band(-0.78, 0.88, 0.47, 0.5, 8, PAL.red, { base: 0.08, seed: 5, keel: 0.06 }));
    P.push(band(0.16, 0.3, 0.36, 0.46, 2, PAL.red, { base: 0.1, seed: 6, keel: 0.06 }));
    for (let k = 0; k < 5; k++) P.push(cone(-1.32 + k * 0.24, 0, 0.09, 0.16, c3('#8a4a24'), { base: 0.5 - Math.abs(k - 2) * 0.02, tip: CREAM }));
    P.push(ell(0.62, 0, 0.34, 0.28, 0.36, HEAD, { base: 0.08, mat: headMat(1.2) }));
    for (const s of [-1, 1]) { P.push(eye(0.74, s * 0.15, 0.065, 1)); P.push(mand(0.86, 0.12, s, 0.5, 0.44, 0.12)); }
  } else if (type === 'spitter') {
    P.push(sac(-0.95, 0, 0.66, 0.62, 0.72, { base: 0.08, seed: 7 }));
    P.push(band(-0.5, 0.62, 0.58, 0.66, 4, PAL.amb, { base: 0.1, seed: 8 }));
    for (const s of [-1, 1]) P.push(sac(-0.72, s * 0.5, 0.38, 0.26, 0.5, { base: 0.1, rot: s * 0.35, seed: 9 }));
    P.push(band(0.3, 0.3, 0.42, 0.55, 2, PAL.amb, { base: 0.1, seed: 10, keel: 0.05 }));
    P.push(ell(0.78, 0, 0.27, 0.3, 0.42, HEAD, { base: 0.08, mat: headMat(1.0, [0.85, 1, 0.2]) }));
    for (const s of [-1, 1]) { P.push(eye(0.86, s * 0.16, 0.06, 0.8)); P.push(mand(0.96, 0.12, s, 0.3, 0.36, 0.12)); }
  } else if (type === 'spewer') {
    P.push(sac(-0.98, 0, 0.66, 0.7, 0.85, { base: 0.06, seed: 11 }));
    for (const s of [-1, 1]) P.push(sac(-0.5, s * 0.58, 0.46, 0.3, 0.55, { base: 0.1, rot: s * 0.25, seed: 12 }));
    P.push(band(-0.3, 0.6, 0.62, 0.72, 4, PAL.dark, { base: 0.1, seed: 13 }));
    P.push(band(0.4, 0.3, 0.5, 0.62, 2, PAL.dark, { base: 0.1, seed: 14, keel: 0.05 }));
    P.push(ell(0.88, 0, 0.3, 0.34, 0.46, HEAD, { base: 0.08, mat: headMat(1.2, [0.85, 1, 0.2]) }));
    for (const s of [-1, 1]) { P.push(eye(0.96, s * 0.19, 0.06, 0.8)); P.push(tube([[0.25, s * 0.5], [0.2, s * 0.72], [0.05, s * 0.82]], 0.07, 0.015, HORN, { base: 0.25, tip: CREAM })); }
  } else if (type === 'brute' || type === 'charger') {
    const ch = type === 'charger', pal = ch ? PAL.dark : PAL.tan;
    P.push(band(-0.55, 0.98, ch ? 0.82 : 0.9, 0.78, ch ? 7 : 6, pal, { base: 0.08, seed: ch ? 15 : 16, seam: 0.55, flare: 0.1 }));
    P.push(vent(-1.2, 0.24, 0.28, 0.16, 0.6, 0.9));
    P.push(band(0.42, 0.42, ch ? 0.72 : 0.8, 0.78, 2, pal, { base: 0.12, seed: 17, keel: 0.05, seam: 0.5 }));
    if (!ch) {
      for (let k = 0; k < 5; k++) { const x = -1.05 + k * 0.3, w = 0.9 * Math.pow(1 - Math.pow(Math.abs((x + 0.55) / 0.98), 2.4), 1 / 2.4); // side spikes on the plate edges
        for (const s of [-1, 1]) P.push(tube([[x, s * w * 0.8], [x - 0.08, s * (w + 0.18)]], 0.06, 0.008, HORN, { b0: 0.42, b1: 0.25, tip: CREAM })); }
      for (let k = 0; k < 4; k++) P.push(cone(-0.95 + k * 0.3, 0, 0.08, 0.14, HORN, { base: 0.8, tip: CREAM }));
      P.push(band(1.0, 0.36, 0.56, 0.64, 2, PAL.helm, { base: 0.1, seed: 33, keel: 0.08, seam: 0.5 }));
      P.push(ell(1.3, 0, 0.12, 0.2, 0.3, HEAD, { base: 0.08, mat: headMat(0.9) }));
      for (const s of [-1, 1]) { P.push(eye(1.28, s * 0.17, 0.05, 0.7)); P.push(tube([[0.95, s * 0.36], [1.25, s * 0.5], [1.5, s * 0.3]], 0.11, 0.015, HORN, { b0: 0.35, b1: 0.2, tip: CREAM })); P.push(mand(1.25, 0.12, s, 0.22, 0.3, 0.12)); }
    } else {
      P.push(band(1.02, 0.46, 0.98, 0.66, 3, PAL.helm, { base: 0.3, seed: 34, keel: 0.06, seam: 0.45, flare: 0.14, p: 1.8 }));
      for (const k of [-0.8, 0.8]) P.push(tube([[1.1, k * 0.9], [1.3, k * 0.98]], 0.06, 0.008, HORN, { b0: 0.5, b1: 0.3, tip: CREAM }));
      P.push(ell(1.36, 0, 0.12, 0.22, 0.3, HEAD, { base: 0.08, mat: headMat(0.9) }));
      for (const s of [-1, 1]) { P.push(eye(1.34, s * 0.15, 0.045, 0.7)); P.push(tube([[1.18, s * 0.62], [1.42, s * 0.4]], 0.07, 0.012, HORN, { b0: 0.5, b1: 0.3, tip: CREAM })); }
    }
  } else if (type === 'titan') {
    P.push(band(-0.5, 1.05, 0.74, 0.82, 8, PAL.dark, { base: 0.08, seed: 18, seam: 0.5, flare: 0.1 }));
    for (const s of [-1, 1]) { P.push(sac(-0.35, s * 0.7, 0.46, 0.24, 0.34, { base: 0.36, rot: s * 0.12, seed: 19 })); P.push(sac(-1.05, s * 0.5, 0.3, 0.2, 0.3, { base: 0.36, rot: -s * 0.5, seed: 20 })); }
    for (let k = 0; k < 6; k++) P.push(cone(-1.25 + k * 0.28, 0, 0.09, 0.18, HORN, { base: 0.88, tip: CREAM }));
    P.push(band(0.55, 0.4, 0.62, 0.8, 3, PAL.dark, { base: 0.1, seed: 21, keel: 0.05 }));
    P.push(band(1.08, 0.36, 0.52, 0.66, 2, PAL.helm, { base: 0.12, seed: 35, keel: 0.08, seam: 0.5 }));
    P.push(ell(1.4, 0, 0.12, 0.24, 0.32, HEAD, { base: 0.08, mat: headMat(1.1, [1, 0.85, 0.3]) }));
    for (const s of [-1, 1]) { P.push(eye(1.38, s * 0.2, 0.045, 0.8, [1, 0.8, 0.3])); P.push(tube([[0.9, s * 0.42], [1.2, s * 0.62], [1.5, s * 0.5]], 0.1, 0.015, HORN, { b0: 0.62, b1: 0.3, tip: CREAM })); P.push(tube([[0.42, s * 0.6], [0.48, s * 0.9]], 0.08, 0.01, HORN, { b0: 0.55, b1: 0.3, tip: CREAM })); }
  } else if (type === 'flyer') {
    P.push(band(-0.92, 0.82, 0.28, 0.3, 8, PAL.red, { base: 0.18, seed: 22, keel: 0.05 }));
    P.push(tube([[-1.6, 0], [-1.95, 0]], 0.08, 0.01, HORN, { base: 0.2, tip: CREAM }));
    P.push(band(0.08, 0.32, 0.34, 0.4, 2, PAL.red, { base: 0.2, seed: 23, keel: 0.06 }));
    P.push(ell(0.58, 0, 0.26, 0.3, 0.3, HEAD, { base: 0.18, mat: headMat(0.6) }));
    for (const s of [-1, 1]) { P.push(eye(0.68, s * 0.17, 0.1, 1.0)); P.push(mand(0.8, 0.1, s, 0.25, 0.28, 0.2));
      P.push(wing(0.15, s * 0.18, s * 1.92, 1.55, 0.36, 0.32, 31 + s));
      P.push(wing(-0.05, s * 0.18, s * 2.45, 1.2, 0.3, 0.28, 41 + s)); }
  } else if (type === 'burrower') {
    P.push(band(-0.5, 1.0, 0.78, 0.62, 9, PAL.grub, { base: 0.06, seed: 24, spec: 0.55, shine: 40, keel: 0.0, seam: 0.7 }));
    P.push(ell(0.62, 0, 0.36, 0.68, 0.55, c3('#b89868'), { base: 0.1, sp: 0.9, sh: 60,
      bump: (bx, by, lx, ly, q) => 0.03 * Math.sin(lx * 10) * (1 - q),
      mat: (bx, by, lx, ly, q, o) => { let c = lerp3(c3('#c4a678'), c3('#6e4e2c'), sm(0.4, 1, q)); c = c.map(v => v * (0.85 + 0.3 * fb(bx * 8, by * 8, 25))); setM(o, c, 0.9, 60); } }));
    for (const s of [-1, 1]) { P.push(tube([[0.7, s * 0.55], [1.15, s * 0.72], [1.42, s * 0.45], [1.38, s * 0.22]], 0.17, 0.02, c3('#b49464'), { b0: 0.3, b1: 0.12, flat: 0.7, tip: c3('#6a5034') }));
      P.push(eye(0.78, s * 0.3, 0.05, 0)); }
  }
  return P;
}

/* ---------- render one cell (supersampled) ---------- */
function renderCell(parts, N, ppr, ang, wantGlow) {
  const H = new Float32Array(N * N), A = new Float32Array(N * N * 3), AL = new Float32Array(N * N), SP = new Float32Array(N * N), SH = new Float32Array(N * N), WR = new Float32Array(N * N), E = new Float32Array(N * N * 3);
  const ca = Math.cos(ang), sa = Math.sin(ang), o = {}, half = N / 2, lim = (N / 2 - 2) / ppr;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const sx = (x + 0.5 - half) / ppr, sy = (y + 0.5 - half) / ppr; if (sx * sx + sy * sy > lim * lim) continue;
    const bx = sx * ca + sy * sa, by = -sx * sa + sy * ca; let best = -1, bp = null;
    for (const p of parts) { const dx = bx - p.x, dy = by - p.y; if (dx * dx + dy * dy > p.rad * p.rad) continue; const h = p.h(bx, by); if (h > best) { best = h; bp = p; } }
    if (!bp) continue;
    o.a = 1; o.wr = 0; o.er = o.eg = o.eb = 0; bp.m(bx, by, best, o);
    const i = y * N + x; H[i] = best; AL[i] = o.a; A[i * 3] = o.r; A[i * 3 + 1] = o.g; A[i * 3 + 2] = o.b; SP[i] = o.sp; SH[i] = o.sh; WR[i] = o.wr; E[i * 3] = o.er; E[i * 3 + 1] = o.eg; E[i * 3 + 2] = o.eb;
  }
  const out = new Float32Array(N * N * 4), gl = wantGlow ? new Float32Array(N * N) : null, px = 1 / ppr;
  const g = (x, y) => (x < 0 || y < 0 || x >= N || y >= N) ? 0 : H[y * N + x];
  const aoR = [0.04, 0.1, 0.22].map(r => Math.max(1, Math.round(r * ppr)));
  const lxy = Math.hypot(LT[0], LT[1]), stx = LT[0] / lxy, sty = LT[1] / lxy, rise = LT[2] / lxy * px, steps = Math.round(0.7 * ppr);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x; if (AL[i] <= 0) continue; const h = H[i];
    const dx = (g(x + 1, y) - g(x - 1, y)) / (2 * px), dy = (g(x, y + 1) - g(x, y - 1)) / (2 * px), nl = Math.hypot(dx, dy, 1), nx = -dx / nl, ny = -dy / nl, nzv = 1 / nl;
    let occ = 0; for (const r of aoR) { let s = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; s += Math.max(0, g(x + Math.round(Math.cos(a) * r), y + Math.round(Math.sin(a) * r)) - h) / (r * px); } occ += Math.min(1, s / 8 * 0.9); }
    const ao = clamp(1 - occ / 3 * 1.1, 0.2, 1);
    let sh = 1; for (let k = 1; k <= steps; k += (k < 6 ? 1 : 2)) { const hh = g(Math.round(x + stx * k), Math.round(y + sty * k)); const over = hh - (h + rise * k); if (over > 0) { sh = Math.min(sh, 1 - clamp(over / (0.04 + k * px * 0.15), 0, 1)); if (sh <= 0) break; } }
    const ndl = nx * LT[0] + ny * LT[1] + nzv * LT[2], wr = WR[i], diff = Math.max(0, (ndl + wr) / (1 + wr));
    const ndh = Math.max(0, nx * HV[0] + ny * HV[1] + nzv * HV[2]), sp = SP[i], shn = SH[i];
    const spec = sp * (Math.pow(ndh, shn) * 1.1 + Math.pow(ndh, shn / 6) * 0.12) * sh * (0.4 + 0.6 * ao);
    const fres = Math.pow(1 - nzv, 2.5), back = Math.max(0, -(nx * LT[0] + ny * LT[1]) / Math.max(1e-4, Math.hypot(nx, ny)));
    const amb = (0.13 + 0.17 * nzv) * ao, bounce = (1 - nzv) * 0.14 * ao, lit = diff * sh * 1.3;
    const tr = wr * 0.35 * ao; // translucent parts glow a bit from inside
    const rimC = fres * back * 0.32 * (0.5 + 0.5 * ao);
    for (let c = 0; c < 3; c++) { const al = A[i * 3 + c];
      let v = al * (amb + lit + tr) + al * bounce * [1, 0.7, 0.45][c] + spec * [1, 0.95, 0.85][c] + rimC * [0.55, 0.68, 0.9][c] * (0.4 + sp * 0.4) + E[i * 3 + c];
      out[i * 4 + c] = v; }
    out[i * 4 + 3] = AL[i];
    if (gl) gl[i] = Math.min(1, (E[i * 3] * 0.3 + E[i * 3 + 1] * 0.6 + E[i * 3 + 2] * 0.1) * 1.4);
  }
  return { out, gl };
}
const tone = v => { v = Math.max(0, v); const t = v < 0.8 ? v : 0.8 + (1 - Math.exp(-(v - 0.8) * 2.2)) * 0.2 / 1; return Math.pow(Math.min(1, t), 1 / 1.05) * 255; };

async function bakeType(type, SS) {
  const T = TYPES[type], cell = T.cell, N = cell * SS, ppr = N / T.world, parts = models(type), wantGlow = type !== 'burrower';
  const atlas = canvas(cell * COLS, cell * ROWS), ag = atlas.getContext('2d'), glow = wantGlow ? canvas(cell * COLS, cell * ROWS) : null, gg = glow && glow.getContext('2d');
  let anyGlow = false;
  for (let i = 0; i < NA; i++) {
    const { out, gl } = renderCell(parts, N, ppr, i / NA * TAU, wantGlow);
    const img = new ImageData(cell, cell), gimg = gl ? new ImageData(cell, cell) : null, k = 1 / (SS * SS);
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) { let r = 0, gr = 0, b = 0, a = 0, e = 0;
      for (let v = 0; v < SS; v++) for (let u = 0; u < SS; u++) { const j = ((y * SS + v) * N + x * SS + u), al = out[j * 4 + 3]; r += tone(out[j * 4]) * al; gr += tone(out[j * 4 + 1]) * al; b += tone(out[j * 4 + 2]) * al; a += al; if (gl) e += gl[j]; }
      const q = (y * cell + x) * 4; if (a > 0) { img.data[q] = r / a; img.data[q + 1] = gr / a; img.data[q + 2] = b / a; } img.data[q + 3] = a * k * 255;
      if (gimg) { const ev = e * k * 255; gimg.data[q] = gimg.data[q + 1] = gimg.data[q + 2] = ev; gimg.data[q + 3] = 255; if (ev > 8) anyGlow = true; } }
    const cx = (i % COLS) * cell, cy = (i / COLS | 0) * cell;
    ag.putImageData(img, cx, cy); if (gg) gg.putImageData(gimg, cx, cy);
  }
  return { atlas, glow: anyGlow ? glow : null };
}

function preview(res) { // contact sheet: each type at game size (~0.45 of the cell) and full cell size, on a ground colour
  const rows = Object.keys(res), W = 1500; let Hh = 0; const lay = [];
  for (const t of rows) { const c = TYPES[t].cell, hgt = c + 10; lay.push([t, Hh, hgt]); Hh += hgt; }
  const cv = canvas(W, Hh), g = cv.getContext('2d'); g.fillStyle = '#7a4a2c'; g.fillRect(0, 0, W, Hh);
  for (let i = 0; i < 4000; i++) { const x = hash2(i, 1, 3) * W, y = hash2(i, 2, 3) * Hh; g.fillStyle = `rgba(${hash2(i, 3, 3) > 0.5 ? '40,20,10' : '160,110,70'},.25)`; g.fillRect(x, y, 3, 3); }
  for (const [t, y0] of lay) { const c = TYPES[t].cell, a = res[t].atlas; g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(t, 4, y0 + 14);
    let x = 60; for (const i of [0, 5, 13, 22]) { g.drawImage(a, (i % COLS) * c, (i / COLS | 0) * c, c, c, x, y0 + 5, c, c); x += c * 0.85; }
    for (const i of [0, 4, 8, 12, 16, 20, 24, 28]) { const s = 0.42 * c; g.drawImage(a, (i % COLS) * c, (i / COLS | 0) * c, c, c, x, y0 + 5 + (c - s) / 2, s, s); x += s * 0.9; } }
  return cv;
}

window.bake = async (opts = {}) => {
  const only = opts.only ? opts.only.split(',') : Object.keys(TYPES), SS = +(opts.ss || 2), out = [], res = {}, man = { angles: NA, cols: COLS, rows: ROWS, types: {} };
  for (const t of only) { const t0 = performance.now(); res[t] = await bakeType(t, t === 'titan' ? Math.min(SS, 2) : SS);
    out.push({ file: 'bug-' + t + '.webp', url: webp(res[t].atlas, t === 'titan' ? 0.82 : 0.86) });
    if (res[t].glow) out.push({ file: 'bugglow-' + t + '.webp', url: webp(res[t].glow, 0.8) });
    man.types[t] = { cell: TYPES[t].cell, world: TYPES[t].world, glow: !!res[t].glow }; console.log(t, ((performance.now() - t0) / 1000).toFixed(1) + ' s'); }
  if (!opts.only) out.push({ file: 'bugs.json', json: man });
  if (opts.preview !== '0') out.push({ file: '_preview-bugs.png', url: preview(res).toDataURL('image/png') });
  return out;
};
})();
