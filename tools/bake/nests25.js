/* 2.5D hive nest baker (ash planet). Run: node tools/bake/scenery.mjs nests25 [only=hole,hole-dead,stalk,...] prev=/tmp/t25/nests out=assets/painted/t25
     [ss=3] [cells=0,2] (only those cells, preview only) [k=1] (density multiplier for quick looks) [nosave=1] (previews only)
   Every standing part is a real 3D form: a signed distance field of tubes (resin ropes, chitin fingers), egg shapes and one burrow
   chimney with a carved throat, sphere-traced in a WebGL2 fragment shader through the tilted orthographic camera of t25-lib.js and
   lit in the shader with SUN25 (same sun, sky and bounce strengths as shade25), so overhangs, throats and tubes are right.
   Scene unit = world unit. The shapes are plain data (N25.S: chains, eggs, burrow) built by the seeded generators below.
   The nest floor is the exception: a flat, unlit, straight-down layer built from stamped tendrils in JS. */
'use strict';
const N25 = {
  /* px = density (px per world unit); w/h = cell px; ax/ay = ground point of the centre in the cell; sh = shadow layer extents in world units (x0,y0,w,h), px */
  hole:       { n: 6, cols: 3, px: 4, w: 480, h: 512, ax: 240, ay: 296, zs: 60,  sh: { x0: -64, y0: -72, w: 160, h: 136, px: 2 } },
  'hole-dead':{ n: 3, cols: 3, px: 4, w: 480, h: 416, ax: 240, ay: 216, zs: 60,  sh: { x0: -64, y0: -72, w: 160, h: 136, px: 2 } },
  stalk:      { n: 4, cols: 4, px: 4, w: 400, h: 560, ax: 200, ay: 456, zs: 150, sh: { x0: -40, y0: -72, w: 192, h: 112, px: 2 } },
  'stalk-dead':{ n: 2, cols: 2, px: 4, w: 400, h: 320, ax: 200, ay: 216, zs: 150, sh: { x0: -40, y0: -72, w: 192, h: 112, px: 2 } },
  maw:        { n: 3, cols: 3, px: 5, w: 880, h: 800, ax: 440, ay: 392, zs: 60,  sh: { x0: -96, y0: -96, w: 208, h: 192, px: 2 } },
  tentacle:   { n: 6, cols: 3, px: 5, w: 480, h: 560, ax: 240, ay: 456, zs: 110, sh: { x0: -40, y0: -72, w: 144, h: 112, px: 2 } },
  spire:      { n: 4, cols: 4, px: 4, w: 720, h: 800, ax: 360, ay: 584, zs: 200, sh: { x0: -88, y0: -128, w: 328, h: 192, px: 1.5 } },
  sac:        { n: 4, cols: 4, px: 6, w: 320, h: 344, ax: 160, ay: 200, zs: 40,  sh: { x0: -28, y0: -32, w: 72, h: 60, px: 3 } },
  egg:        { n: 4, cols: 4, px: 6, w: 256, h: 288, ax: 128, ay: 188, zs: 40,  sh: { x0: -22, y0: -28, w: 60, h: 50, px: 3 } },
  'egg-dead': { n: 2, cols: 2, px: 6, w: 256, h: 288, ax: 128, ay: 188, zs: 40,  sh: { x0: -22, y0: -28, w: 60, h: 50, px: 3 } },
};
const MAXP = 1100, MAXC = 112, MAXE = 44; // points, chains, eggs in one shape
const RESIN = 0, CHITIN = 1, FLESH = 2, SAC = 3, CHAR = 4, EGG = 5;

/* ---------- shape data ---------- */
const V = { add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len: a => Math.hypot(...a), nrm: a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, crs: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] };
class Shape {
  constructor(seed) { this.seed = seed; this.r = rng(seed * 7919 + 13); this.P = []; this.C = []; this.E = []; this.H = null; this.char = 0; this.lights = []; }
  R(a, b) { return a + (b - a) * this.r(); }
  /* a tube through control points [x, y, z, radius]; o: { m, k (blend), seg (plate length), amp (plate step, share of the radius), keel [x,y,z] (ridge direction * strength), tip (0..1 pale tip), n } */
  tube(ctrl, o = {}) {
    const S = [], n = ctrl.length, at = i => ctrl[Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < n - 1; i++) for (let q = 0; q < 12; q++) { const t = q / 12, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), p = [];
      for (let c4 = 0; c4 < 4; c4++) p.push(0.5 * (2 * b[c4] + (c[c4] - a[c4]) * t + (2 * a[c4] - 5 * b[c4] + 4 * c[c4] - d[c4]) * t * t + (3 * b[c4] - a[c4] - 3 * c[c4] + d[c4]) * t * t * t)); S.push(p); }
    S.push(ctrl[n - 1].slice());
    let L = 0; const acc = [0]; for (let i = 1; i < S.length; i++) { L += Math.hypot(S[i][0] - S[i - 1][0], S[i][1] - S[i - 1][1], S[i][2] - S[i - 1][2]); acc.push(L); }
    const m = o.n || Math.max(3, Math.min(14, Math.round(L / 9) + 2)), start = this.P.length; let j = 0;
    for (let i = 0; i <= m; i++) { const s = L * i / m; while (j < S.length - 2 && acc[j + 1] < s) j++; const f = Math.max(0, Math.min(1, (s - acc[j]) / Math.max(1e-6, acc[j + 1] - acc[j]))), p = S[j].map((v, c) => v + (S[j + 1][c] - v) * f); p[3] = Math.max(0.12, p[3]); this.P.push(p); }
    this.C.push({ start, n: m, m: o.m ?? RESIN, k: o.k ?? 1.2, seg: o.seg || 0, amp: o.amp || 0, segL: L / m, keel: o.keel || [0, 0, 0], tip: o.tip || 0 }); return this; }
  /* an egg shape: centre, lateral radius, axial radius, axis; o: { m, k, glow, shell (thickness of a burst one), cut (axial height of the tear, -1..1) } */
  egg(c, rl, ra, ax, o = {}) { this.E.push({ c, rl, ra, ax: V.nrm(ax), m: o.m ?? SAC, k: o.k ?? 0.8, glow: o.glow ?? 0, shell: o.shell || 0, cut: o.cut ?? 9, slit: o.slit || 0, ribs: o.ribs ?? (o.m === SAC && !o.shell ? 1 : 0) }); return this; }
}
const wob = (s, a, b) => (s.r() - 0.5) * 2 * (b ?? a) + (b != null ? a : 0);

/* outer surface of the chimney (mirrors burrow() in the shader without the fine terraces) */
function holeAt(h, a, z) { const t = clamp(z / h.H, 0, 1), sn = Math.sin(a);
  const lob = 1 + 0.09 * Math.sin(a * 3 + h.s1) + 0.05 * Math.sin(a * 5 + h.s2), top = holeTop(h, a), q = Math.pow(clamp(1 - z / top, 0, 1), h.pw);
  const r = (h.Rm + h.wall + (h.Rb - h.Rm - h.wall) * q) * lob, l = Math.pow(t, 1.5); return [h.lx * l + Math.cos(a) * r, h.ly * l + sn * r, z]; }
const holeTop = (h, a) => h.H * (1 - h.front * Math.max(0, Math.sin(a)) + 0.07 * Math.sin(a * 2 + h.s2) + 0.04 * Math.sin(a * 5 + h.s1));
function genHole(v) { const s = new Shape(100 + v), r = s.r, H = [34, 42, 27, 38, 30, 45][v];
  const h = s.H = { H, Rm: [20, 18, 23, 19, 21, 17.5][v], wall: 3.4, Rb: [36, 35, 38, 38, 34, 36][v], pw: [2.1, 2.6, 1.7, 2.3, 1.9, 2.8][v], lx: s.R(-5, 5), ly: s.R(5, 10), front: s.R(0.2, 0.32), s1: r() * 6, s2: r() * 6, ring: [5.2, 6, 4.4, 5.6, 4.8, 6.4][v], hot: 1, dead: 0 };
  // chitin claws: grow out of the ground, hug the flank and curl over the mouth
  const nC = [7, 6, 9, 5, 8, 7][v];
  for (let k = 0; k < nC; k++) { const a = (k + r() * 0.5) / nC * TAU + v, tp = holeTop(h, a), out = z => { const p = holeAt(h, a + (z / H - 0.5) * tw, z); return p; }, tw = s.R(-0.35, 0.35), big = s.R(0.75, 1.25), rr = 2.9 * big;
    const base = holeAt(h, a - tw * 0.6, 0), dir = [Math.cos(a), Math.sin(a), 0], g = V.add(base, dir, s.R(5, 11)), p1 = out(tp * 0.35), p2 = out(tp * 0.8), rise = s.R(8, 17) * big, inn = s.R(4, 9) * big, back = Math.sin(a) > 0.3 ? 0.55 : 1;
    const t0 = V.add(p2, dir, 1.2), t1 = V.add([t0[0], t0[1], tp + rise * 0.55 * back], dir, 1.5), t2 = V.add([t0[0], t0[1], tp + rise * back], dir, -inn * 0.55), t3 = V.add([t0[0], t0[1], tp + rise * 0.9 * back], dir, -inn * 1.25);
    s.tube([[g[0], g[1], -2, rr * 0.8], [...V.add(base, dir, 1), 3, rr * 1.25].slice(0, 2).concat([4, rr * 1.25]), [...p1, rr * 1.15], [...t0, rr], [...t1, rr * 0.8], [...t2, rr * 0.45], [...t3, 0.2]], { m: CHITIN, k: 2.4, seg: s.R(4.5, 6.5), amp: 0.24, keel: dir.map(x => x * 0.35), tip: 0.62, n: 13 }); }
  // resin ropes poured from the lip, running out over the ground
  const nR = 15; for (let k = 0; k < nR; k++) { let a = (k + r() * 0.8) / nR * TAU; const z0 = holeTop(h, a) * s.R(0.45, 1.0), rr = s.R(0.9, 2.1), pts = []; let d = s.R(-0.12, 0.12);
    for (let q = 0; q < 4; q++) { const z = z0 * Math.pow(1 - q / 3.4, 1.15), p = holeAt(h, a, z), o = [Math.cos(a), Math.sin(a), 0]; pts.push([...V.add(p, o, rr * 0.35), rr * (q === 0 ? 0.5 : 1)]); a += d + wob(s, 0.09); }
    const l = s.R(6, 17), b = pts[3], dx = Math.cos(a), dy = Math.sin(a), w = wob(s, 0.5); pts.push([b[0] + dx * l * 0.5 - dy * l * w * 0.4, b[1] + dy * l * 0.5 + dx * l * w * 0.4, 0.3, rr * 0.95], [b[0] + dx * l - dy * l * w, b[1] + dy * l + dx * l * w, -0.5, rr * 0.35]);
    s.tube(pts, { m: RESIN, k: 2.2, n: 9 }); }
  // strands bridging the lip, blisters at the foot
  for (let k = 0; k < 3; k++) { const a = r() * TAU, b = a + s.R(0.7, 1.3), A = holeAt(h, a, holeTop(h, a) - 1), B = holeAt(h, b, holeTop(h, b) - 1), c = [h.lx, h.ly, 0], m = V.add(A, V.sub(B, A), 0.5); s.tube([[...V.add(A, V.sub(c, A), 0.12), 0.9], [m[0] + (c[0] - m[0]) * 0.1, m[1] + (c[1] - m[1]) * 0.1, m[2] - s.R(1, 4), 0.35], [...V.add(B, V.sub(c, B), 0.12), 0.9]], { m: RESIN, k: 2, n: 5 }); }
  for (let k = 0; k < 7; k++) { const a = r() * TAU, z = s.R(2, H * 0.4), p = holeAt(h, a, z), R = s.R(1.8, 3.8); s.egg(V.add(p, [Math.cos(a), Math.sin(a), 0], R * 0.15), R, R * 1.15, [Math.cos(a), Math.sin(a), 0.8], { m: SAC, k: 1.2, glow: r() < 0.45 ? 0.5 : 0.12 }); }
  s.top = H + 12; return s; }
function genHoleDead(v) { const s = new Shape(160 + v), r = s.r, H = [21, 26, 18][v];
  const h = s.H = { H, Rm: [20, 19, 22][v], wall: 3.6, Rb: [38, 36, 40][v], pw: 1.2, lx: s.R(-3, 3), ly: s.R(2, 5), front: s.R(0.3, 0.5), s1: r() * 6, s2: r() * 6, ring: 5, hot: 0, dead: 1 }; s.char = 1;
  const nC = 6; for (let k = 0; k < nC; k++) { const a = (k + r() * 0.6) / nC * TAU + v, dir = [Math.cos(a), Math.sin(a), 0], b = holeAt(h, a, 0), rr = s.R(2.4, 3.4), tp = holeTop(h, a), snap = r() < 0.6, m = holeAt(h, a, tp * 0.8);
    const pts = [[...V.add(b, dir, 6).slice(0, 2), -2, rr * 0.8], [b[0], b[1], 3.5, rr * 1.2], [...V.add(m, dir, 1), rr]]; if (snap) pts.push([m[0] + dir[0] * 1.5, m[1] + dir[1] * 1.5, tp + s.R(1, 5), rr * 0.75]); else pts.push([m[0] - dir[0] * 6, m[1] - dir[1] * 6, tp + 3, rr * 0.7], [m[0] - dir[0] * 15, m[1] - dir[1] * 15 + 2, tp * 0.6, rr * 0.4]);
    s.tube(pts, { m: CHITIN, k: 1.8, seg: 5, amp: 0.24, keel: dir.map(x => x * 0.3), n: 9 }); }
  for (let k = 0; k < 4; k++) { const a = r() * TAU, d = s.R(30, 44), b = a + s.R(0.8, 2), L = s.R(10, 18), x = Math.cos(a) * d, y = Math.sin(a) * d; s.tube([[x, y, 1.4, 2.4], [x + Math.cos(b) * L * 0.5, y + Math.sin(b) * L * 0.5, 2.6, 2.0], [x + Math.cos(b) * L, y + Math.sin(b) * L, 0.6, 0.4]], { m: CHITIN, k: 0.6, seg: 4, amp: 0.25, n: 5 }); } // broken claws on the ground
  for (let k = 0; k < 30; k++) { const a = r() * TAU, q = Math.sqrt(r()), d = q * h.Rm * 0.95, R = s.R(2.2, 6) * (1.1 - q * 0.4); s.egg([h.lx * 0.5 + Math.cos(a) * d, h.ly * 0.5 + Math.sin(a) * d, s.R(-1, 2.5) + (1 - q) * 3.5], R, R * s.R(0.5, 0.9), [wob(s, 1), wob(s, 1), 1], { m: CHAR, k: 0.3 }); }
  for (let k = 0; k < 5; k++) { const a = r() * TAU, d = h.Rb * s.R(0.85, 1.2), R = s.R(1.8, 4.2); s.egg([Math.cos(a) * d, Math.sin(a) * d, R * 0.35], R, R * 0.75, [wob(s, 1), wob(s, 1), 1], { m: CHAR, k: 0.3 }); }
  for (let k = 0; k < 9; k++) { let a = (k + r()) / 9 * TAU; const b = holeAt(h, a, H * 0.5), c = holeAt(h, a + 0.1, 0), l = s.R(5, 14), rr = s.R(0.9, 1.8); s.tube([[...b, rr], [c[0], c[1], 0.6, rr], [c[0] + Math.cos(a) * l, c[1] + Math.sin(a) * l, -0.4, rr * 0.4]], { m: RESIN, k: 1.8, n: 6 }); }
  s.top = H + 8; return s; }

/* sinkhole mouth: a low collar of flesh round a throat with three rings of teeth (the throat is lit crimson: H.maw) */
const mawWall = (h, z) => { const d = h.H - z; return h.Rm * (1 - 0.10 * smooth(0, 14, d) - 0.52 * smooth(9, 56, d)); };
function genMaw(v) { const s = new Shape(500 + v), r = s.r, H = [13, 15, 11.5][v];
  const h = s.H = { H, Rm: [33, 31, 35][v], wall: 5.5, Rb: [57, 54, 58][v], pw: [1.5, 1.7, 1.4][v], lx: 0, ly: 0, front: 0.16, s1: r() * 6, s2: r() * 6, ring: 4.6, hot: 1, dead: 0, maw: 1 };
  const ring = (n, z, len, rad, lean, up) => { for (let k = 0; k < n; k++) { const a = (k + r() * 0.35) / n * TAU + z, big = s.R(0.72, 1.2), l = len * big, rr = rad * (0.6 + 0.4 * big), c = Math.cos(a), q = Math.sin(a), tz = z > 0 ? holeTop(h, a) - 1.5 : z, w = mawWall(h, tz) + 2.5, tw = wob(s, 0.16);
    const P = (i, u, t) => [Math.cos(a + tw * t) * (w - i * l), Math.sin(a + tw * t) * (w - i * l), tz + u * l]; if (r() < 0.07) { s.tube([[...P(-0.1, -0.05, 0), rr], [...P(0.18 * lean, 0.3 * up, 0.4), rr * 0.8]], { m: CHITIN, k: 1.6, n: 3 }); continue; } // a broken one
    s.tube([[...P(-0.12, -0.08, 0), rr * 1.1], [...P(0.12 * lean, 0.34 * up, 0.3), rr], [...P(0.42 * lean, 0.68 * up, 0.7), rr * 0.62], [...P(0.85 * lean, 0.86 * up, 1), 0.18]], { m: CHITIN, k: 1.8, seg: rr * 2.4, amp: 0.1, keel: [-c * 0.3, -q * 0.3, 0.1], tip: 0.12, n: 6 }); } };
  ring([15, 13, 17][v], 1, 21, 3.1, 0.75, 1); ring(13, -9, 16, 2.4, 1.05, 0.55); ring(10, -23, 12, 1.9, 1.1, 0.4);
  // muscle bands over the collar, running out as roots into the ground
  const nB = 17; for (let k = 0; k < nB; k++) { let a = (k + r() * 0.7) / nB * TAU; const rr = s.R(1.8, 3.6), out = s.R(12, 27), t = holeTop(h, a), c = b => [Math.cos(b), Math.sin(b)], A = holeAt(h, a, t * 0.9), B = holeAt(h, a + 0.06, t * 0.4), b1 = a + wob(s, 0.16), b2 = b1 + wob(s, 0.2);
    s.tube([[...A, rr * 0.6], [...B, rr], [c(b1)[0] * (h.Rb + 1), c(b1)[1] * (h.Rb + 1), rr * 0.55, rr * 0.95], [c(b2)[0] * (h.Rb + out * 0.5), c(b2)[1] * (h.Rb + out * 0.5), 0.2, rr * 0.75], [c(b2)[0] * (h.Rb + out), c(b2)[1] * (h.Rb + out), -rr * 0.5, rr * 0.35]], { m: k % 3 ? RESIN : FLESH, k: 2.8, seg: k % 3 ? 0 : 4, amp: 0.12, n: 9 }); }
  for (let k = 0; k < 9; k++) { const a = r() * TAU, z = s.R(1, H * 0.6), p = holeAt(h, a, z), R = s.R(2, 4.4); s.egg(V.add(p, [Math.cos(a), Math.sin(a), 0], R * 0.1), R, R * 1.1, [Math.cos(a), Math.sin(a), 0.8], { m: SAC, k: 1.4, glow: r() < 0.5 ? 0.35 : 0.08 }); }
  s.top = H + 24; return s; }
function genTentacle(v) { const s = new Shape(540 + v), r = s.r, H = [82, 64, 92, 58, 74, 48][v], a = [0.3, 2.7, -0.5, 3.5, 1.9, 0.1][v], R = [6.6, 6, 7, 5.6, 6.4, 5.8][v], cx = Math.cos(a), cy = Math.sin(a), lean = [20, 26, 12, 28, 24, 23][v], cu = [13, 11, 16, 10, 12, 12][v];
  const p = (o, z, q, w = 0) => [cx * o - cy * w, cy * o + cx * w, z, q], T = [p(-3, -5, R * 1.5), p(-lean * 0.35, H * 0.2, R * 1.12, 3), p(-lean * 0.25, H * 0.45, R * 0.9, 5), p(lean * 0.35, H * 0.72, R * 0.7, 2), p(lean, H * 0.92, R * 0.5, -2)];
  for (let k = 1; k <= 5; k++) { const t = k / 5, b = 1.7 - t * 4.6, q = cu * (1 - 0.5 * t); T.push(p(lean + 5 + Math.cos(b) * q + 3 * t, H * 0.92 - cu * 0.75 + Math.sin(b) * q, R * mix(0.44, 0.07, t), -2 - 4 * t)); } // the tip rolls in
  s.tube(T, { m: FLESH, k: 2, seg: R * 0.8, amp: 0.13, keel: [-cx * 0.32, -cy * 0.32, 0.1], n: 34 }); s.C[0].tip = 0.93;
  const pts = s.P.slice(s.C[0].start, s.C[0].start + s.C[0].n + 1); for (let i = 6; i < 31; i += 1) { const q = pts[i], n = pts[i + 1], d = V.nrm(V.sub(n, q)), sd = V.nrm(V.crs(d, [-cy, cx, 0])), side = V.nrm(V.add(sd, [-cy, cx, 0], i % 2 ? 0.55 : -0.55)), br = q[3] * 0.36; s.egg(V.add(q.slice(0, 3), side, q[3] * 0.92), br, br * 0.62, side, { m: SAC, k: 0.5, glow: 0.5, ribs: 0 }); } // suckers down the inner side
  for (let k = 0; k < 3; k++) { const f = 5 + k * 6, q = pts[f], b = r() * TAU, l = q[3] * 1.9, d = V.nrm(V.sub(pts[f + 1], q)), b0 = [-cx + Math.cos(b) * 0.4, -cy + Math.sin(b) * 0.4, 0], o = V.nrm(V.add(b0, d, -(b0[0] * d[0] + b0[1] * d[1]))); s.tube([[...V.add(q.slice(0, 3), o, q[3] * 0.35), q[3] * 0.34], [...V.add(q.slice(0, 3), o, q[3] * 0.7 + l * 0.5), q[3] * 0.22], [...V.add(q.slice(0, 3), [o[0], o[1], o[2] + 0.5], q[3] * 0.7 + l), 0.15]], { m: CHITIN, k: 1.4, tip: 0.3, n: 4 }); } // back thorns
  roots(s, 7, R * 1.35, 2.2, 13, RESIN, { up: 7 }); s.maw = 1; s.top = H * 1.08 + 4; return s; }

function roots(s, n, r0, rad, len, m, o = {}) { for (let k = 0; k < n; k++) { let a = (k + s.r() * 0.7) / n * TAU; const l = len * s.R(0.7, 1.2), rr = rad * s.R(0.75, 1.2), c = Math.cos, q = Math.sin, a1 = a + wob(s, 0.3), a2 = a1 + wob(s, 0.45);
  s.tube([[c(a) * r0 * 0.3, q(a) * r0 * 0.3, o.up ?? r0 * 2.2, rr * 0.7], [c(a) * r0, q(a) * r0, rr * 1.4, rr], [c(a1) * (r0 + l * 0.45), q(a1) * (r0 + l * 0.45), rr * 0.35, rr * 0.85], [c(a2) * (r0 + l), q(a2) * (r0 + l), -rr * 0.35, rr * 0.35]], Object.assign({ m, k: o.k ?? 2.2, n: 8 }, o)); }
  for (let k = 0; k < n; k++) { const a = s.r() * TAU, l = len * s.R(0.5, 1), rr = rad * s.R(0.25, 0.42), a1 = a + wob(s, 0.5), a2 = a1 + wob(s, 0.8), c = Math.cos, q = Math.sin; s.tube([[c(a) * r0 * 0.8, q(a) * r0 * 0.8, rr * 3, rr], [c(a1) * (r0 + l * 0.5), q(a1) * (r0 + l * 0.5), rr * 0.4, rr], [c(a2) * (r0 + l), q(a2) * (r0 + l), -rr * 0.3, rr * 0.4]], { m, k: 1.2, n: 5 }); } }
function genStalk(v) { const s = new Shape(200 + v), r = s.r, H = [92, 118, 78, 104][v], bx = [10, -12, 14, -6][v], by = [4, 6, -3, 8][v], R = [5.2, 5.8, 5.6, 5][v];
  const T = [[0, 0, -3, R * 1.5], [bx * -0.25, 0, H * 0.2, R * 1.05], [bx * -0.1, by * 0.4, H * 0.45, R * 0.8], [bx * 0.55, by * 0.8, H * 0.68, R * 0.72], [bx, by, H * 0.82, R * 0.95]];
  s.tube(T, { m: CHITIN, k: 2.4, seg: 7.5, amp: 0.2, keel: [0, 0.25, 0], n: 16 });
  // sinews wound round the trunk
  const at = t => { const f = t * (T.length - 1), i = Math.min(T.length - 2, f | 0), q = f - i; return T[i].map((x, c) => x + (T[i + 1][c] - x) * q); };
  for (let k = 0; k < 4; k++) { const a0 = r() * TAU, tw = s.R(1.5, 4) * (r() < 0.5 ? -1 : 1), pts = []; for (let q = 0; q <= 6; q++) { const t = q / 6, p = at(t), a = a0 + tw * t; pts.push([p[0] + Math.cos(a) * p[3] * 0.95, p[1] + Math.sin(a) * p[3] * 0.95, Math.max(-1, p[2]), 1.9 - 0.8 * t]); } s.tube(pts, { m: RESIN, k: 1.6, n: 13 }); }
  roots(s, 7, R * 1.3, 2.3, 17, RESIN, { up: 13 });
  // crown: cupped chitin sepals holding a cluster of bulbs
  const c = [bx, by, H * 0.84], nb = [9, 11, 7, 10][v], G0 = 2.39996;
  for (let k = 0; k < nb; k++) { const q = (k + 0.5) / nb, el = 1.35 - q * 1.75, a = k * G0 + v, br = [7.6, 6.8, 8.6, 6.8][v] * s.R(0.62, 1.1) * (q < 0.3 ? 1.1 : 1), d = br * 0.75 + 5.2, dir = [Math.cos(a) * Math.cos(el), Math.sin(a) * Math.cos(el), Math.sin(el)], p = V.add([c[0], c[1], c[2] + 5], dir, d);
    s.egg(p, br, br * s.R(1.35, 1.75), V.add(dir, [0, 0, 0.35]), { m: SAC, k: 0.9, glow: s.R(0.55, 1) }); }
  for (let k = 0; k < 6; k++) { const a = (k + r() * 0.5) / 6 * TAU, dx = Math.cos(a), dy = Math.sin(a), o = s.R(12, 16), u = s.R(12, 24); s.tube([[c[0], c[1], c[2] - 7, 2.6], [c[0] + dx * o * 0.7, c[1] + dy * o * 0.7, c[2] - 2, 2.3], [c[0] + dx * o * 1.1, c[1] + dy * o * 1.1, c[2] + u * 0.6, 1.4], [c[0] + dx * o, c[1] + dy * o, c[2] + u + 4, 0.2]], { m: CHITIN, k: 1.8, seg: 4, amp: 0.22, tip: 0.55, n: 8 }); }
  for (let k = 0; k < 6; k++) { const a = r() * TAU, d = s.R(8, 14), l = s.R(12, 30), x = c[0] + Math.cos(a) * d, y = c[1] + Math.sin(a) * d; s.tube([[c[0] + Math.cos(a) * 4, c[1] + Math.sin(a) * 4, c[2] - 2, 1.1], [x, y, c[2] - 5, 0.8], [x + wob(s, 2), y + wob(s, 2), c[2] - 5 - l * 0.6, 0.5], [x + wob(s, 3), y + wob(s, 3), c[2] - 5 - l, 0.75]], { m: RESIN, k: 1, n: 7 }); }
  for (let k = 0; k < 4; k++) { const t = s.R(0.12, 0.6), p = at(t), a = r() * TAU, br = s.R(2, 3.6); s.egg([p[0] + Math.cos(a) * p[3], p[1] + Math.sin(a) * p[3], p[2]], br, br * 1.2, [Math.cos(a), Math.sin(a), 0.4], { m: SAC, k: 1, glow: 0.45 }); }
  s.top = H * 0.84 + 28; return s; }
function genStalkDead(v) { const s = new Shape(240 + v), r = s.r, R = 5.6, H = [34, 22][v], bx = [5, -6][v]; s.char = 0.85;
  s.tube([[0, 0, -3, R * 1.5], [bx * 0.3, 0, H * 0.35, R * 1.05], [bx * 0.7, 1, H * 0.7, R * 0.9], [bx, 2, H, R * 0.75]], { m: CHITIN, k: 1.6, seg: 5, amp: 0.3, n: 8 });
  for (let k = 0; k < 7; k++) { const a = (k + r()) / 7 * TAU, d = R * 0.55; s.tube([[bx + Math.cos(a) * d, 2 + Math.sin(a) * d, H - 6, 1.9], [bx + Math.cos(a) * d * 1.3, 2 + Math.sin(a) * d * 1.3, H + 2, 1.4], [bx + Math.cos(a) * d * s.R(1.3, 2), 2 + Math.sin(a) * d * s.R(1.3, 2), H + s.R(4, 11), 0.2]], { m: CHITIN, k: 1, n: 5 }); } // torn fibres
  roots(s, 7, R * 1.3, 2.3, 16, RESIN, { up: 11 });
  const a = [0.5, 2.7][v], fx = Math.cos(a), fy = Math.sin(a), L = 21; // the fallen crown end
  s.tube([[fx * 13, fy * 13 + 6, 3.6, 3.4], [fx * (13 + L * 0.5), fy * (13 + L * 0.5) + 8, 4.4, 3.9], [fx * (13 + L * 0.8), fy * (13 + L * 0.8) + 5, 3.4, 4.4]], { m: CHITIN, k: 1, seg: 5, amp: 0.3, n: 6 });
  for (let k = 0; k < 6; k++) { const b = r() * TAU, d = s.R(3, 8), br = s.R(3, 5); s.egg([fx * (13 + L * 0.85) + Math.cos(b) * d, fy * (13 + L * 0.85) + 5 + Math.sin(b) * d * 0.9, br * 0.55], br, br * 0.85, [wob(s, 0.6), wob(s, 0.6), 1], { m: SAC, k: 0.6, shell: 0.5, cut: s.R(-0.1, 0.35) }); }
  s.top = H + 11; return s; }

/* spires: great curved chitin fingers and fused towers */
function finger(s, b, a, lean, H, R, curl, o = {}) { const d = [Math.cos(a), Math.sin(a)], sw = o.sway || 0, sd = [-d[1], d[0]], p = (o1, z, r, w = 0) => [b[0] + d[0] * o1 + sd[0] * w, b[1] + d[1] * o1 + sd[1] * w, z, r];
  s.tube([p(-R * 0.4, -4, R * 1.4), p(lean * 0.35, H * 0.16, R * 1.12, sw * 0.4), p(lean * 0.85, H * 0.42, R * 0.9, sw), p(lean, H * 0.68, R * 0.68, sw * 0.7), p(lean - curl * 0.35, H * 0.88, R * 0.42, sw * 0.2), p(lean - curl, H, 0.35)], { m: CHITIN, k: o.k ?? 3, seg: o.seg || R * 1.35, amp: o.amp ?? 0.2, keel: [d[0] * 0.4, d[1] * 0.4, 0], tip: o.tip ?? 0.6, n: o.n || 16 });
  return [p(lean * 0.35, H * 0.16, 0, sw * 0.4), p(lean * 0.85, H * 0.42, 0, sw), p(lean, H * 0.68, 0, sw * 0.7)]; }
function genSpire(v) { const s = new Shape(300 + v), r = s.r; let H;
  const strand = (A, B, sag, rr) => s.tube([[A[0], A[1], A[2], rr * 1.9], [A[0] + (B[0] - A[0]) * 0.3, A[1] + (B[1] - A[1]) * 0.3, A[2] + (B[2] - A[2]) * 0.3 - sag * 0.8, rr], [A[0] + (B[0] - A[0]) * 0.7, A[1] + (B[1] - A[1]) * 0.7, A[2] + (B[2] - A[2]) * 0.7 - sag * 0.8, rr], [B[0], B[1], B[2], rr * 1.9]], { m: RESIN, k: 3, n: 8 });
  const sacs = (p, n, d, b, gl = 0.7) => { const put = []; for (let k = 0; k < n; k++) { const br = s.R(b * 0.6, b * 1.2); let a, c; for (let q = 0; q < 40; q++) { a = r() * TAU; c = [p[0] + Math.cos(a) * d * s.R(0.6, 1.1), p[1] + Math.abs(Math.sin(a)) * d * s.R(0.6, 1.1), p[2] + s.R(-9, 9)]; if (put.every(z => V.len(V.sub(z, c)) > z[3] + br * 0.8)) break; } put.push([...c, br]); s.egg(c, br, br * 1.4, [Math.cos(a), Math.sin(a) + 0.6, 0.9], { m: SAC, k: 0.9, glow: gl * s.R(0.6, 1) }); } };
  if (v === 0) { H = 172; // one great hooked claw with lesser ones at its foot
    const f = finger(s, [-14, 0], 0.05, 30, H, 13, 62, { seg: 17, n: 22, tip: 0.55 }), g = finger(s, [14, 12], 0.75, 20, 96, 8.5, 34, { n: 15 }), q = finger(s, [-30, 10], 2.7, 14, 70, 7.5, 26, { n: 13 }), t = finger(s, [2, -16], -1.3, 14, 112, 8, 30, { n: 14 });
    strand(f[1], g[1], 8, 1.3); strand(f[0], q[1], 5, 1.4); strand(f[1], t[2], 7, 1); strand(f[0], g[0], 3, 1.8); strand([f[1][0], f[1][1], f[1][2] + 12], g[2], 9, 0.8); sacs([-6, 12, 20], 7, 15, 5.5); roots(s, 9, 20, 4.2, 30, RESIN, { up: 22, k: 5 }); }
  else if (v === 1) { H = 158; // fused, twisted tower with glowing slits between the strands
    const n = 7; for (let k = 0; k < n; k++) { const a0 = k / n * TAU, tw = 2.1, pts = []; for (let q = 0; q <= 8; q++) { const t = q / 8, a = a0 + tw * t, rad = 21 * Math.pow(1 - t, 0.8) * (1 + 0.25 * Math.sin(t * 7)) + 5 + (t > 0.85 ? (t - 0.85) * 40 : 0), z = H * (0.72 + 0.28 * ((k * 3) % n) / n) * t; pts.push([Math.cos(a) * rad + 10 * Math.sin(t * 3), Math.sin(a) * rad + 4 * t, z - 3, (7.6 - 6 * t) * (0.85 + 0.3 * r()) * (t > 0.99 ? 0.1 : 1)]); } s.tube(pts, { m: CHITIN, k: 2, seg: 8, amp: 0.26, keel: [0, 0.2, 0], tip: 0.75, n: 18 }); }
    const core = []; for (let q = 0; q <= 5; q++) { const t = q / 5; core.push([10 * Math.sin(t * 2.4), 3 * t, H * 0.62 * t, 15 * Math.pow(1 - t, 0.7) + 3.5]); } s.tube(core, { m: FLESH, k: 0.8, n: 10 });
    sacs([4, 16, 34], 6, 13, 5); sacs([8, 9, 72], 4, 8, 3.8); roots(s, 9, 24, 4.4, 28, RESIN, { up: 20, k: 5 }); }
  else if (v === 2) { H = 138; // a rib cage: paired ribs bending over a spine ridge
    for (let k = 0; k < 4; k++) { const y = -30 + k * 20, hh = H * [0.82, 1, 0.86, 0.55][k], w = [30, 36, 33, 26][k]; for (const sg of [-1, 1]) { const j = s.R(0.9, 1.08); s.tube([[sg * w * 0.75, y, -4, 8.2], [sg * w * 1.1, y - 2, hh * 0.25 * j, 6.6], [sg * w * 1.05, y - 5, hh * 0.58 * j, 5.2], [sg * w * 0.62, y - 7, hh * 0.86 * j, 3.6], [sg * w * 0.1, y - 7, hh * j, 0.35]], { m: CHITIN, k: 2.4, seg: 7.5, amp: 0.26, keel: [sg * 0.4, 0, 0], tip: 0.6, n: 13 }); } }
    s.tube([[4, -42, 2, 5], [0, -20, 8, 9], [-2, 8, 7, 9], [2, 32, 3, 5.5], [5, 48, -2, 2]], { m: RESIN, k: 6, n: 10 }); for (const [y, z, w] of [[-30, 46, 30], [-10, 62, 36], [10, 40, 32]]) { strand([-w, y - 3, z], [w * 0.95, y - 2, z * 0.8], 20, 1.2); strand([-w, y - 4, z * 1.3], [-w * 0.95, y + 18, z * 0.8], 5, 1.3); strand([w, y - 4, z * 1.2], [w * 0.92, y + 18, z * 0.9], 6, 1.2); }
    sacs([0, 0, 16], 9, 14, 5.6, 0.85); roots(s, 8, 30, 4, 26, RESIN, { up: 12, k: 5 }); }
  else { H = 150; // a splayed hand round a bulging trunk
    s.tube([[0, 0, -4, 25], [1, 2, 20, 19], [2, 3, 44, 15], [2, 4, 62, 11]], { m: RESIN, k: 5, seg: 9, amp: 0.12, n: 7 }); const F = [];
    for (let k = 0; k < 5; k++) { const a = -2.75 + k * 1.13 + wob(s, 0.15), hh = H * [0.8, 1, 0.95, 0.72, 0.62][k], L = [26, 24, 26, 30, 26][k]; const d = [Math.cos(a), Math.sin(a)]; const P = [[d[0] * 7, d[1] * 7, 20, 8.5], [d[0] * L * 0.75, d[1] * L * 0.75, hh * 0.42, 7.4], [d[0] * L * 1.35, d[1] * L * 1.35, hh * 0.68, 5.6], [d[0] * L * 1.25, d[1] * L * 1.25, hh * 0.88, 3.4], [d[0] * L * 0.7, d[1] * L * 0.7, hh, 0.35]]; F.push(P); s.tube(P, { m: CHITIN, k: 4, seg: 8, amp: 0.26, keel: [d[0] * 0.4, d[1] * 0.4, 0], tip: 0.6, n: 15 }); }
    for (let k = 0; k < 4; k++) { strand(F[k][1], F[k + 1][1], 9, 1.3); strand(F[k][2], F[k + 1][1], 10, 0.9); } sacs([2, 14, 40], 8, 11, 5.4, 0.9); sacs([2, 3, 68], 4, 8, 6, 1); roots(s, 10, 25, 4.4, 26, RESIN, { up: 24, k: 5 }); }
  s.top = H; return s; }

function genSac(v) { const s = new Shape(400 + v), r = s.r, n = [6, 8, 5, 7][v], B = [8.2, 6.8, 8.6, 7.4][v], done = [];
  for (let k = 0; k < n; k++) { const br = B * (k === 0 ? 1.15 : s.R(0.55, 0.95)); let x = 0, y = 0; if (k) for (let q = 0; q < 60; q++) { const a = r() * TAU, d = s.R(0.7, 1.9) * B; x = Math.cos(a) * d; y = Math.sin(a) * d; if (done.every(o => Math.hypot(o[0] - x, o[1] - y) > (o[2] + br) * 0.74)) break; } done.push([x, y, br]);
    s.egg([x, y, br * (k ? 0.75 : 1.05)], br, br * s.R(1.15, 1.4), [x / B * 0.32, y / B * 0.32, 1], { m: SAC, k: 0.7, glow: s.R(0.6, 1) });
    for (let q = 0; q < 3; q++) { const a = r() * TAU, o = br * 1.0; s.tube([[x + Math.cos(a) * o * 1.7, y + Math.sin(a) * o * 1.7, -0.5, 0.7], [x + Math.cos(a) * o * 1.15, y + Math.sin(a) * o * 1.15, 1.2, 1.15], [x + Math.cos(a) * o * 0.99, y + Math.sin(a) * o * 0.99, br * 0.65, 0.8], [x + Math.cos(a + 0.4) * o * 0.8, y + Math.sin(a + 0.4) * o * 0.8, br * s.R(1.1, 1.6), 0.22]], { m: RESIN, k: 1.1, n: 6 }); } }
  roots(s, 9, B * 1.3, 1.5, B * 1.1, RESIN, { up: 2.5, k: 1.8 }); s.top = B * 2.9; return s; }
function genEgg(v, dead) { const s = new Shape((dead ? 460 : 430) + v), r = s.r, R = [8.2, 7.2, 9, 7.6][v], A = R * [1.75, 1.95, 1.6, 1.85][v], tx = wob(s, 0.14), ty = s.R(0.02, 0.2); if (dead) s.char = 0.35;
  s.egg([0, 0, A * 0.86], R, A, [tx, ty, 1], dead ? { m: EGG, k: 0.7, shell: 0.55, cut: [0.12, -0.12][v] } : { m: EGG, k: 0.7, glow: 0.75, slit: 1, ribs: 0.8 });
  const n = 6 + v % 3; for (let k = 0; k < n; k++) { const a = (k + r() * 0.5) / n * TAU, c = Math.cos(a), q = Math.sin(a), u = A * s.R(0.65, 1.15), rr = s.R(1.2, 1.9); s.tube([[c * R * 1.95, q * R * 1.95, -0.6, rr * 0.5], [c * R * 1.35, q * R * 1.35, 1, rr * 1.1], [c * R * 1.06, q * R * 1.06, u * 0.5, rr], [c * R * 1.04, q * R * 1.04, u, rr * 0.55], [c * R * 1.16, q * R * 1.16, u + 2.4, 0.15]], { m: k % 2 ? RESIN : CHITIN, k: 1.3, seg: k % 2 ? 0 : 2.6, amp: 0.2, tip: k % 2 ? 0 : 0.6, n: 8 }); }
  roots(s, 7, R * 1.2, 1.3, R * 0.8, RESIN, { up: 2, k: 1.6 });
  if (dead) s.egg([0, 0.5, A * 0.32], R * 0.8, R * 0.42, [0.1, 0.05, 1], { m: SAC, k: 0.4, ribs: 0 });
  if (dead) for (let k = 0; k < 5; k++) { const a = r() * TAU, d = R * s.R(1.4, 2), br = s.R(1.2, 2.4); s.egg([Math.cos(a) * d, Math.sin(a) * d, 0.4], br, br * 0.4, [wob(s, 0.5), wob(s, 0.5), 1], { m: EGG, k: 0.2 }); }
  s.top = A * 1.9; return s; }
const GEN = { hole: genHole, 'hole-dead': genHoleDead, stalk: genStalk, 'stalk-dead': genStalkDead, spire: genSpire, maw: genMaw, tentacle: genTentacle, sac: genSac, egg: v => genEgg(v, 0), 'egg-dead': v => genEgg(v, 1) };

/* ---------- shader ---------- */
const N25_FS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
uniform vec4 uP[${MAXP}]; uniform vec4 uC[${MAXC * 4}]; uniform vec4 uE[${MAXE * 4}]; uniform ivec2 uN;
uniform vec4 uH[4]; // H Rm wall Rb | lx ly front pw | s1 s2 ring hot | on dead maw(crimson) dark(flesh)
uniform vec4 uView; // x0, v0 (world / screen-v of pixel 0,0), units per px, mode (0 = tilted sprite, 1 = ground shadow)
uniform vec4 uTop;  // zmax, char, seed, fbo height
uniform vec3 uL; uniform vec2 uSC;
#define TAU 6.2831853
float h31(vec3 p){ p = fract(p*vec3(0.1031,0.1030,0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y)*p.z); }
vec3 h33(vec3 p){ p = fract(p*vec3(0.1031,0.1030,0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx)*p.zyx); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); i += 200.0;
  return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a*vn(p); p = p*2.03 + 7.1; a *= 0.5; } return s/0.9375; }
vec2 wor(vec3 p){ vec3 i = floor(p), f = fract(p); vec2 d = vec2(9.0);
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec3 g = vec3(x,y,z), o = h33(i+g+200.0); float e = length(g + o - f); if (e < d.x) { d.y = d.x; d.x = e; } else if (e < d.y) d.y = e; }
  return d; }
float smin(float a, float b, float k){ float h = max(k - abs(a-b), 0.0)/k; return min(a,b) - h*h*k*0.25; }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }

/* one tube; q = (arc length in world units, share of the length 0..1, plate phase 0..1, radius) */
float chain(vec3 P, int c, out vec4 q, out vec3 ax){
  vec4 h0 = uC[c*4], h2 = uC[c*4+2], h3 = uC[c*4+3]; int st = int(h0.x), n = int(h0.y); float best = 1e9, bh = 0.0; int bi = 0; vec3 bq = vec3(0.0), bb = vec3(0,0,1);
  for (int i = 0; i < n; i++){ vec4 a = uP[st+i], b = uP[st+i+1]; vec3 pa = P - a.xyz, ba = b.xyz - a.xyz; float h = clamp(dot(pa,ba)/dot(ba,ba), 0.0, 1.0); vec3 v = pa - ba*h; float d = length(v) - mix(a.w, b.w, h); if (d < best) { best = d; bh = h; bi = i; bq = v; bb = ba; } }
  float r = mix(uP[st+bi].w, uP[st+bi+1].w, bh), s = (float(bi) + bh)*h2.w; ax = normalize(bb); vec3 rd = bq/max(length(bq), 1e-4); q = vec4(s, (float(bi)+bh)/float(n), 0.5, r);
  best -= r*pow(max(dot(rd, h3.xyz), 0.0)*2.5, 3.0)*0.35;           // keel ridge
  if (h2.x > 0.0) { float w = dot(rd, vec3(3.1,2.3,1.7)); float f = fract(s/h2.x + 0.10*sin(w*1.3 + float(c)) + 0.035*sin(w*4.0 + s)); q.z = f; best -= h2.y*r*(smoothstep(0.0, 0.7, f)*(1.0 - smoothstep(0.74, 1.0, f)) - 0.4); } // overlapping plates
  return best; }
float egg(vec3 P, int i, out vec3 l){ vec4 e0 = uE[i*4], e1 = uE[i*4+1], e2 = uE[i*4+2], e3 = uE[i*4+3]; vec3 p = P - e0.xyz; float a = dot(p, e2.xyz); float rl = length(p - e2.xyz*a); float t = a/e1.y;
  float w = e1.x*(1.0 - 0.16*clamp(t, -1.0, 1.0)); vec2 k = vec2(rl/w, t); float k0 = length(k), k1 = length(vec2(rl/(w*w), a/(e1.y*e1.y))); float d = k0*(k0-1.0)/max(k1, 1e-4); l = vec3(rl, a, t);
  if (e3.w > 0.0) { vec3 u = normalize(cross(e2.xyz, vec3(0.3,1,0.1))), v = cross(e2.xyz, u); float an = atan(dot(p,v), dot(p,u)); d -= e3.w*e1.x*(0.028*cos(an*6.0 + e2.w + t*0.9)*(1.0 - t*t*0.8) + 0.03*sin(t*9.0 + e2.w)) + e1.x*0.16*e3.w*smoothstep(0.35, 0.0, rl/e1.x)*smoothstep(0.6, 1.0, t); }
  if (e0.w == 4.0) { vec3 u = normalize(cross(e2.xyz, vec3(0.3,1,0.1))), v = cross(e2.xyz, u); vec3 z = vec3(dot(p,u), dot(p,v), a*e1.x/e1.y); vec3 az = abs(z); d = max(max(az.x*0.95, az.y*1.2), max(az.z*1.05, dot(az, vec3(0.62,0.55,0.60)))); d = max(d, abs(dot(z, vec3(0.5,-0.72,0.48)))*1.12) - e1.x*0.8; }
  if (e3.x > 0.0) { float ph = atan(p.y, p.x); float jag = 0.16*sin(ph*3.0 + e2.w) + 0.12*abs(fract(ph*1.27 + e2.w) - 0.5)*2.0 + 0.07*sin(ph*11.0); d = max(abs(d + e3.x) - e3.x*(1.0 + 0.8*smoothstep(-0.3, 0.6, t)), (t - e3.y - jag)*e1.y*0.7); }
  if (e3.z > 0.0) { vec3 u = normalize(cross(e2.xyz, vec3(0.3,1,0.1))), v = cross(e2.xyz, u); vec2 c = vec2(dot(p,u), dot(p,v)); float an = atan(c.y, c.x), rr = length(c); float sl = abs(sin(an*1.5 + e2.w))*rr; d += 0.75*smoothstep(0.75, 0.0, sl)*smoothstep(0.35, 0.75, t)*(0.6 + 0.4*smoothstep(0.0, 2.0, rr)) - 0.35*smoothstep(1.8, 0.7, sl)*smoothstep(0.35, 0.75, t); } // three-way seam on top
  return d; }
/* burrow chimney: x = solid distance, y = cavity distance (negative inside the throat) */
float gTerr;
vec2 burrow(vec3 P){ float H = uH[0].x, Rm = uH[0].y; float t = clamp(P.z/H, 0.0, 1.2), l = pow(t, 1.5); vec2 p = P.xy - uH[1].xy*l; float r = length(p), a = atan(p.y, p.x), sn = p.y/max(r, 0.01);
  float s1 = uH[2].x, s2 = uH[2].y, dead = uH[3].y; float top = H*(1.0 - uH[1].z*max(0.0, sn) + 0.07*sin(a*2.0 + s2) + 0.04*sin(a*5.0 + s1)); if (dead > 0.0) top *= 0.85 + 0.42*sin(a*2.0 + s1*3.0)*sin(a*3.0 + s2) + 0.10*sin(a*9.0 + s2);
  float lob = 1.0 + 0.09*sin(a*3.0 + s1) + 0.05*sin(a*5.0 + s2), q = pow(clamp(1.0 - P.z/top, 0.0, 1.0), uH[1].w); float ro = (Rm + uH[0].z + (uH[0].w - Rm - uH[0].z)*q)*lob;
  float zz = P.z + 1.6*sin(a*2.0 + s1) + 0.9*sin(a*7.0 + s2) + 0.5*sin(a*13.0 + P.z*0.4), f = fract(zz/uH[2].z); gTerr = f;
  ro += 1.7*(smoothstep(0.0, 0.7, f)*(1.0 - smoothstep(0.8, 1.0, f)) - 0.35)*smoothstep(0.0, 4.0, P.z); ro += 0.55*abs(sin(a*11.0 + 0.12*P.z + s1)) - 0.25;
  ro += (3.0 + 6.0*dead)*(vn(vec3(p*0.16, 7.0 + s1)) + 0.5*vn(vec3(p*0.4, 3.0 + s2)) - 0.8)*smoothstep(9.0, 0.0, P.z);
  ro += 2.3*exp(-pow((P.z - top + 1.5)/3.2, 2.0)); // rolled lip
  float d = smax((r - ro)*0.72, P.z - top, 3.0);
  float dep = top - P.z; float ri = Rm*lob*(1.0 - 0.10*smoothstep(0.0, 14.0, dep) - 0.52*smoothstep(9.0, 56.0, dep)) + 2.2*exp(-dep*dep/9.0); float fo = P.z*0.72 + 1.3*sin(a*3.0 + s2) + 0.6*sin(a*8.0 - s1);
  ri += 1.5*sin(fo)*smoothstep(1.0, 7.0, dep) + 0.35*sin(a*17.0 + P.z*0.2);
  float cav = max((r - ri)*0.8, -(P.z + (dead > 0.0 ? 1.5 : 44.0))); return vec2(d, cav); }

float gRough(vec3 P){ return 0.75*(vn(P*0.33) - 0.5) + 0.42*(vn(P*0.95 + 9.0) - 0.5); }
float body(vec3 P, bool fine, float lim){ // everything but the ground; parts further than lim only return their bound (too small a distance)
  float d = 1e9, ro = 1.0; vec4 q; vec3 ax, l; float cav = 1e9;
  if (uH[3].x > 0.0) { float bb = length(P.xy) - uH[0].w - 8.0; if (bb > lim || P.z > uH[0].x + 8.0 + lim) d = max(bb, P.z - uH[0].x - 6.0); else { vec2 b = burrow(P); cav = b.y; d = b.x; if (P.z < 3.0) d = smin(d, P.z + 1.2, 2.5); d = smax(d, -cav, 2.0); } }
  for (int c = 0; c < uN.x; c++){ vec4 b = uC[c*4+1]; float bb = length(P - b.xyz) - b.w, k = uC[c*4].w; if (bb > d + k) continue; if (bb > lim) { d = min(d, bb); continue; } float e = chain(P, c, q, ax); d = smin(d, e, k); }
  for (int i = 0; i < uN.y; i++){ vec4 e0 = uE[i*4], e1 = uE[i*4+1]; float bb = length(P - e0.xyz) - max(e1.x*1.2, e1.y); if (bb > d + e1.z) continue; if (bb > lim) { d = min(d, bb); continue; } float e = egg(P, i, l); if (e < d && uE[i*4].w != 4.0) ro = 0.22; d = smin(d, e, e1.z); }
  if (fine && d < 2.5) d += gRough(P)*ro;
  return d; }
float map(vec3 P){ return body(P, true, 5.0); }

/* materials: weights blended by closeness */
struct M { vec3 alb; float rgh; float sss; float bump; vec3 ax; float fib; float glow; float thick; float plate; float pale; int id; int e; };
void mats(vec3 P, out M m){
  float d = 1e9; vec4 q; vec3 ax, l; float w; m.ax = vec3(0,0,1); m.fib = 0.5; m.glow = 0.0; m.thick = 0.0; m.plate = 0.5; m.pale = 0.0; m.id = 0; m.e = -1; m.sss = 0.0; m.bump = 1.0; vec4 W = vec4(0.0); // resin, chitin, flesh, sac
  float ch = 0.0;
  if (uH[3].x > 0.0) { vec2 b = burrow(P); d = max(b.x, -b.y); float in_ = smoothstep(1.2, -0.8, b.y - 1.0)*smoothstep(uH[0].x*0.98, uH[0].x*0.72, P.z + 3.0*vn(P*0.4)); W = vec4(1.0 - in_, 0.0, in_, 0.0); m.plate = gTerr; m.fib = 0.6; m.pale = 0.55*smoothstep(uH[0].x*0.72, uH[0].x, P.z)*(1.0 - in_); }
  for (int c = 0; c < uN.x; c++){ vec4 b = uC[c*4+1]; if (length(P - b.xyz) - b.w > 3.0) continue; float e = chain(P, c, q, ax), k = max(uC[c*4].w*0.5, 0.4); w = clamp(0.5 + 0.5*(d - e)/k, 0.0, 1.0); if (w <= 0.0) continue; d = min(d, e); int mt = int(uC[c*4].z);
    vec4 T = mt == 1 ? vec4(0,1,0,0) : mt == 2 ? vec4(0,0,1,0) : vec4(1,0,0,0); W = mix(W, T, w); m.ax = normalize(mix(m.ax, ax, w)); m.plate = mix(m.plate, uC[c*4+2].x > 0.0 ? q.z : 0.5, w); m.fib = mix(m.fib, 1.0, w); float tp = uC[c*4+3].w; m.pale = mix(m.pale, tp > 0.0 ? smoothstep(tp, 1.0, q.y) : 0.0, w); m.glow *= 1.0 - w; }
  for (int i = 0; i < uN.y; i++){ vec4 e0 = uE[i*4], e1 = uE[i*4+1]; if (length(P - e0.xyz) - max(e1.x*1.2, e1.y) > 2.0) continue; float e = egg(P, i, l), k = max(e1.z*0.5, 0.25); w = clamp(0.5 + 0.5*(d - e)/k, 0.0, 1.0); if (w <= 0.0) continue; d = min(d, e); int mt = int(e0.w);
    if (mt == 4) { W = mix(W, vec4(0.0), w); ch = mix(ch, 1.0, w); } else W = mix(W, vec4(0,0,0,1), w); m.glow = mix(m.glow, e1.w, w); m.fib = mix(m.fib, 0.15, w); m.plate = mix(m.plate, 0.5, w); m.pale *= 1.0 - w; if (w > 0.5) { m.e = i; m.id = mt; } }
  vec3 R = vec3(0.082, 0.046, 0.036), C = vec3(0.084, 0.058, 0.068), F = mix(vec3(0.24, 0.075, 0.050), vec3(0.20, 0.062, 0.066), uH[3].z)*(1.0 - uH[3].w), S = m.id == 5 ? vec3(0.118, 0.066, 0.062) : vec3(0.185, 0.082, 0.048), K = vec3(0.075, 0.068, 0.066);
  m.alb = R*W.x + C*W.y + F*W.z + S*W.w + K*ch; m.rgh = 0.34*W.x + 0.36*W.y + 0.26*W.z + (m.id == 5 ? 0.36 : 0.2)*W.w + 0.9*ch; m.sss = 0.1*W.x + 0.35*W.z + 0.8*W.w; m.bump = 1.0*W.x + 0.9*W.y + 0.9*W.z + (m.id == 5 ? 0.8 : 0.25)*W.w + 1.6*ch;
}
float sinew(vec3 P, int i){ // a net of resin sinews grown over a sac or an egg (denser at its foot)
  vec4 e0 = uE[i*4], e1 = uE[i*4+1], e2 = uE[i*4+2]; if (e1.w >= 3.0) return 0.0; float R = max(e1.x, 3.0), t = dot(P - e0.xyz, e2.xyz)/e1.y; vec3 q = (P - e0.xyz)*(1.05/R) + e2.w*3.7; q += 0.35*(vn(q*2.1) - 0.5);
  float a = 1.0 - abs(2.0*vn(q*1.35) - 1.0), b = 1.0 - abs(2.0*vn(q*2.6 + 5.0) - 1.0); float lo = smoothstep(0.35, -0.75, t); return max(smoothstep(0.90 - 0.22*lo, 0.985 - 0.12*lo, a), smoothstep(0.93 - 0.30*lo, 1.0 - 0.12*lo, b)*0.85); }
float relief(vec3 P, M m){ // fine surface height (world units), fibres run along the part
  vec3 a = P - m.ax*dot(P, m.ax)*0.86; float fi = 1.0 - abs(2.0*vn(a*1.9 + 3.0) - 1.0), f2 = vn(a*4.1), g = fbm(P*1.25), po = smoothstep(0.32, 0.12, wor(P*0.62).x);
  float net = m.e >= 0 && m.id != 4 ? sinew(P, m.e)*0.85 : 0.0;
  return net + m.bump*((fi*fi*0.34 + f2*0.16)*m.fib + (g - 0.5)*0.42 - po*0.28*(1.0 - 0.6*m.fib)); }
float shadow(vec3 ro, float k){ float res = 1.0, t = 0.8; for (int i = 0; i < 60; i++){ vec3 p = ro + uL*t; if (p.z > uTop.x) break; float h = body(p, false, 5.0 + t*0.13); res = min(res, k*h/t); if (res < 0.004) break; t += clamp(h*0.75, 0.6, 14.0); } res = clamp(res, 0.0, 1.0); return res*res*(3.0 - 2.0*res); }
float occl(vec3 p, vec3 n){ float oc = 0.0, s = 1.0, w = 0.0; float hs[5] = float[5](0.7, 1.7, 3.8, 8.0, 15.0); for (int i = 0; i < 5; i++){ float h = hs[i]; float d = body(p + n*h, false, h*1.2 + 1.0); if (uView.w < 0.5) d = min(d, uH[3].x > 0.0 && length(p.xy) < uH[0].y ? 1e9 : p.z + n.z*h + 1.0); oc += clamp((h - d)/h, 0.0, 1.0)*s; w += s; s *= 0.78; } return clamp(1.0 - 1.15*oc/w, 0.0, 1.0); }

void main(){
  vec2 px = vec2(gl_FragCoord.x, gl_FragCoord.y); vec2 uv = uView.xy + px*uView.z;
  if (uView.w > 0.5) { // ground layer: cast shadow and contact occlusion, seen straight down
    vec3 g = vec3(uv, 0.06); float sh = 1.0 - shadow(g, 9.0); float oc = 0.0, w = 0.0, s = 1.0; for (int i = 0; i < 6; i++){ float h = 0.8*pow(1.75, float(i)); oc += s*clamp((h - body(g + vec3(0,0,h), false, h*1.2 + 1.0))/h, 0.0, 1.0); w += s; s *= 0.8; }
    float a = 1.0 - (1.0 - 0.66*sh)*(1.0 - 0.72*pow(clamp(oc/w*1.35, 0.0, 1.0), 1.1)); o0 = vec4(a); o1 = vec4(0.0); o2 = vec4(0.0); return; }
  // camera ray: point = (u, y, z) with y*S - z*C = v; toward the camera = (0, C, S)
  vec3 V = vec3(0.0, uSC.y, uSC.x); float zt = uTop.x; vec3 ro = vec3(uv.x, (uv.y + zt*uSC.y)/uSC.x, zt); float tEnd = (zt + 46.0)/uSC.x, tG = zt/uSC.x;
  float t = 0.0, d = 1.0; bool hit = false; vec3 P = ro;
  for (int i = 0; i < 190; i++){ P = ro - V*t; if (t > tG && (uH[3].x < 0.5 || length(P.xy - uH[1].xy*0.0) > uH[0].y*1.25)) break; d = map(P); if (d < 0.02) { hit = true; break; } t += d*0.74; if (t > tEnd) break; }
  o0 = vec4(0.0); o1 = vec4(0.0); o2 = vec4(0.0); if (!hit) return;
  if (P.z < 0.12) { bool in_ = uH[3].x > 0.5 && burrow(P).y < 1.6 && length(P.xy) < uH[0].y*1.25; if (!in_) return; }
  vec2 e = vec2(0.14, 0.0); vec3 n0 = normalize(vec3(map(P+e.xyy)-map(P-e.xyy), map(P+e.yxy)-map(P-e.yxy), map(P+e.yyx)-map(P-e.yyx)));
  M m; mats(P, m);
  // curvature: convex edges are worn pale, creases are dark
  float ce = 0.9; vec3 t1 = normalize(cross(n0, abs(n0.x) < 0.9 ? vec3(1,0,0) : vec3(0,1,0))), t2 = cross(n0, t1); float cu = (body(P+t1*ce,false,3.0)+body(P-t1*ce,false,3.0)+body(P+t2*ce,false,3.0)+body(P-t2*ce,false,3.0) - 4.0*body(P,false,3.0))/ce;
  vec2 b = vec2(0.11, 0.0); float r0 = relief(P, m); vec3 g = vec3(relief(P+b.xyy,m)-relief(P-b.xyy,m), relief(P+b.yxy,m)-relief(P-b.yxy,m), relief(P+b.yyx,m)-relief(P-b.yyx,m))/(2.0*b.x); g -= n0*dot(g, n0); vec3 n = normalize(n0 - g*0.95);
  float ao = occl(P, n0), ndl = dot(n, uL), sh = dot(n0, uL) > -0.15 ? shadow(P + n0*0.7, 14.0) : 0.0;
  float mo = fbm(P*0.21 + 11.0), mo2 = fbm(P*0.8 + 31.0), edge = smoothstep(0.25, 1.1, cu), crease = smoothstep(0.0, -0.9, cu), cav = clamp(0.72 + r0*1.1, 0.35, 1.35);
  vec3 alb = m.alb; bool sac = m.e >= 0 && m.id != 4;
  alb *= mix(0.62, 1.42, mo)*mix(0.8, 1.2, mo2); alb = mix(alb, alb*vec3(1.35, 1.0, 0.72), smoothstep(0.45, 0.7, fbm(P*0.11 + 51.0))*0.7);
  float net = sac ? sinew(P, m.e) : 0.0;
  vec3 bone = vec3(0.50, 0.40, 0.285);
  float pal = clamp(m.pale*0.85*(0.55 + 0.6*mo2) + edge*(sac ? 0.12 : 0.24)*(0.3 + mo2) + smoothstep(0.45, 0.74, m.plate)*(1.0 - smoothstep(0.76, 0.86, m.plate))*0.34*smoothstep(0.35, 0.75, mo)*(0.3 + mo2)*(0.4 + 0.6*m.fib), 0.0, 0.92); alb = mix(alb, bone*mix(0.75, 1.1, mo2), pal);
  alb *= cav*mix(1.0, 0.4, crease)*mix(1.0, 0.5, smoothstep(0.8, 0.97, m.plate)*(1.0 - pal));
  float rgh = clamp(m.rgh + (mo2 - 0.5)*0.42 + pal*0.22, 0.12, 1.0);
  // soot on dead parts, ash dust on everything that faces up near the ground
  if (uTop.y > 0.0) { float so = uTop.y*(0.72 + 0.28*smoothstep(0.35, 0.6, mo)); float lu = dot(alb, vec3(0.3, 0.55, 0.15)); alb = mix(alb, vec3(lu)*vec3(0.62, 0.58, 0.57)*0.75 + 0.012, so); rgh = mix(rgh, 0.88, so*0.85); alb += vec3(0.075, 0.072, 0.07)*smoothstep(0.35, 0.95, n0.z)*smoothstep(0.3, 0.75, mo)*uTop.y*0.6; }
  float du = smoothstep(3.0, 0.2, P.z)*step(0.0, P.z)*0.55*(0.5 + mo2); alb = mix(alb, vec3(0.085, 0.08, 0.08), du); rgh = mix(rgh, 0.85, du);
  vec3 emi = vec3(0.0), trans = vec3(0.0); vec3 hot = mix(vec3(1.0, 0.36, 0.055), vec3(1.0, 0.085, 0.075), uH[3].z), amb = mix(vec3(1.0, 0.43, 0.10), vec3(1.0, 0.17, 0.13), uH[3].z);
  float vein = smoothstep(0.80, 0.97, 1.0 - abs(2.0*fbm(P*0.34 + 5.0) - 1.0));
  if (sac) { // membrane: light from inside, dark veins, the curled shape of what is growing in it
    vec4 e0 = uE[m.e*4], e1 = uE[m.e*4+1], e2 = uE[m.e*4+2], e3 = uE[m.e*4+3]; float R = e1.x; vec3 q = (P - e0.xyz); float ndv = max(dot(n0, V), 0.0);
    float ve = pow(1.0 - abs(2.0*fbm(P*(2.6/R) + e2.w) - 1.0), 7.0), v2 = pow(1.0 - abs(2.0*fbm(P*(6.5/R) + e2.w + 9.0) - 1.0), 8.0); float vv = clamp(ve*0.9 + v2*0.5, 0.0, 1.0);
    vec3 c = -e2.xyz*R*0.25; vec3 o = q - c; float pd = length(o - V*dot(o, V))/R; vec3 c2 = c + normalize(cross(e2.xyz, V) + 0.01)*R*0.33 + e2.xyz*R*0.38; vec3 o3 = q - c2; float pd2 = length(o3 - V*dot(o3, V))/R; float emb = max(smoothstep(0.62, 0.3, pd + 0.25*(mo2 - 0.5)), smoothstep(0.4, 0.18, pd2 + 0.2*(mo2 - 0.5)));
    float th = pow(ndv, 1.15); alb = mix(alb, alb*vec3(0.40, 0.22, 0.27), vv*0.9); alb = mix(alb, vec3(0.50, 0.33, 0.20), pow(1.0 - ndv, 2.5)*0.4);
    if (m.id == 3 && e3.x <= 0.0) { float gl = m.glow*(0.25 + 0.75*th)*(1.0 - 0.8*emb)*(1.0 - 0.75*vv)*(0.75 + 0.5*mo2); float lo = smoothstep(0.75, -0.35, dot(q, e2.xyz)/e1.y); emi += mix(hot, amb, 0.35)*gl*(0.07 + 0.75*lo*lo)*0.55; alb *= mix(1.0, 0.5, emb); }
    if (m.id == 5 && e3.z > 0.0) { vec3 u = normalize(cross(e2.xyz, vec3(0.3,1,0.1))), v = cross(e2.xyz, u); vec2 cc = vec2(dot(q,u), dot(q,v)); float an = atan(cc.y, cc.x), rr = length(cc), tt = dot(q, e2.xyz)/e1.y, sl = abs(sin(an*1.5 + e2.w))*rr; float tp = smoothstep(0.45, 0.8, tt); emi += hot*smoothstep(0.55, 0.05, sl)*tp*1.1 + amb*0.16*tp*exp(-sl*0.9)*(1.0 - vv); emi += amb*0.03*th*(1.0 - vv)*m.glow*smoothstep(-0.7, 0.2, tt); alb *= mix(1.0, 0.4, smoothstep(0.7, 0.2, sl)*tp); }
    if (e1.w >= 3.0) { float cr = smoothstep(0.45, 0.97, 1.0 - abs(2.0*fbm(P*(4.2/R) + e2.w) - 1.0)); emi = mix(hot, amb, 0.1 + 0.8*cr)*(0.3 + 1.3*cr)*(0.35 + 0.65*ndv)*(e1.w - 2.4); alb *= 0.7; } // glow 3 and up: bare burning core, no skin over it
    if (e3.x > 0.0) { bool in2 = dot(n0, q) < 0.0; if (in2) { alb = mix(alb, vec3(0.20, 0.075, 0.045), 0.7)*(uTop.y > 0.6 ? 0.45 : 1.0); rgh = 0.2; } }
  }
  if (net > 0.0) { vec3 rc = vec3(0.098, 0.060, 0.052)*(0.55 + 0.9*mo2)*mix(1.0, 0.55, uTop.y); alb = mix(alb, rc, net*0.92); emi *= 1.0 - 0.93*net; rgh = mix(rgh, 0.36, net); }
  vec3 loc = vec3(0.0); // light from the glowing parts on their surroundings
  for (int i = 0; i < uN.y; i++){ vec4 e1 = uE[i*4+1]; if (e1.w < 0.2 || i == m.e || uE[i*4+3].z > 0.0) continue; vec3 v = uE[i*4].xyz - P; float dd = length(v); loc += amb*e1.w*0.42*e1.x*e1.x/(dd*dd + 2.0)*max(0.0, dot(n, v/dd)*0.8 + 0.2); }
  if (uH[3].x > 0.0) { vec2 bu = burrow(P); float in_ = smoothstep(1.6, 0.0, bu.y - 0.4); float dep = uH[0].x - P.z;
    if (uH[2].w > 0.0 && in_ > 0.0) { float deep = smoothstep(26.0, 70.0, dep + 5.0*(mo - 0.5)); vec3 c = vec3(uH[1].xy*0.2, -34.0) - P; float dd = length(c); loc += hot*in_*(620.0/(dd*dd + 60.0))*max(0.0, dot(n, c/dd)*0.85 + 0.2)*0.42*(0.2 + 0.8*ao);
      float cr = pow(1.0 - abs(2.0*fbm(P*vec3(0.17,0.17,0.12) + 77.0) - 1.0), 5.0); float ring = 0.5 + 0.5*sin(P.z*0.85 + 2.0*mo2); emi += in_*hot*(cr*smoothstep(0.1, 0.7, deep)*1.0 + pow(deep, 2.5)*1.0)*(0.12 + 0.88*ring*ring)*(0.35 + mo2); alb = mix(alb, alb*vec3(1.15, 0.8, 0.7), in_); alb *= mix(1.0, 0.4, in_*smoothstep(6.0, 34.0, dep)); }
    if (uH[3].y > 0.0) alb *= mix(1.0, 0.45, in_*smoothstep(2.0, 16.0, dep)); }
  // lighting: strengths of shade25
  vec3 key = vec3(1.0, 0.95, 0.86)*1.75, sky = vec3(0.62, 0.70, 0.86), bnc = vec3(0.5, 0.4, 0.32); float ss = m.sss; float wr = ss*0.45; float nd = max(0.0, (ndl + wr)/(1.0 + wr))*mix(sh, max(sh, 0.35), ss*0.5);
  float oc = ao*(0.55 + 0.45*clamp(cav, 0.0, 1.0)); float am = 0.50*oc*(0.42 + 0.58*max(0.0, n.z)), fl = max(0.0, -(n.x*uL.x + n.y*uL.y)*0.8 + n.z*0.2)*0.13*oc, bn = 0.22*oc*max(0.0, 1.0 - n.z)*(1.0 - 0.6*clamp(P.z/uTop.x, 0.0, 1.0));
  vec3 col = alb*(key*nd + sky*(am + fl) + bnc*bn + loc);
  vec3 HV = normalize(uL + V); float nh = max(dot(n, HV), 0.0), ndv = max(dot(n, V), 0.02), a2 = pow(rgh, 4.0), D = a2/(3.14159*pow(nh*nh*(a2 - 1.0) + 1.0, 2.0)), Fr = 0.045 + 0.955*pow(1.0 - max(dot(V, HV), 0.0), 5.0); float sp = min(D*Fr*0.25/max(0.12, ndv*0.6 + 0.2), 1.1)*max(ndl, 0.0)*sh;
  vec3 RR = reflect(-V, n); float hz = smoothstep(-0.05, 0.55, RR.z), fe = 0.045 + 0.6*pow(1.0 - ndv, 4.0); vec3 env = mix(vec3(0.05, 0.043, 0.04), vec3(0.62, 0.68, 0.80), hz)*(0.55 + 0.9*smoothstep(0.55, 0.95, dot(RR, normalize(vec3(-0.75, -0.25, 0.6)))));
  col += key*sp*1.15 + env*fe*pow(1.0 - rgh, 1.4)*2.1*oc*oc;
  o0 = vec4(col + emi*0.55, 1.0); o1 = vec4(n, max(P.z, 0.0)); o2 = vec4(emi + alb*loc*0.45, 1.0);
}`;

const NG = {}, N25_PAL = []; // [text, text] swaps in the shader: how another planet's file (hivenest25.js) recolours the hive
function n25Setup(w, h) { // one GL context for all shapes; a RGBA32F target of w x h
  if (!NG.gl) { const c = document.createElement('canvas'); c.width = c.height = 16; const gl = NG.gl = c.getContext('webgl2', { antialias: false }); gl.getExtension('EXT_color_buffer_float');
    if (gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS) < MAXP + MAXC * 4 + MAXE * 4 + 12) throw new Error('uniform limit ' + gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS));
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const p = NG.p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, N25_PAL.reduce((t, [a, b]) => { if (!t.includes(a)) throw new Error('palette: no ' + a); return t.replaceAll(a, b); }, N25_FS))); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    NG.u = n => gl.getUniformLocation(p, n); gl.bindVertexArray(gl.createVertexArray()); }
  const gl = NG.gl; if (NG.w !== w || NG.h !== h) { if (NG.fb) { gl.deleteFramebuffer(NG.fb); NG.t.forEach(t => gl.deleteTexture(t)); } NG.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, NG.fb); NG.t = [0, 1, 2].map(i => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); return t; }); gl.drawBuffers([0, 1, 2].map(i => gl.COLOR_ATTACHMENT0 + i)); NG.w = w; NG.h = h; }
  return gl; }
async function n25Render(s, w, h, view, mode) { // view = { x0, y0, u (units per px) }; returns the three targets
  const gl = n25Setup(w, h), U = NG.u; gl.useProgram(NG.p); gl.viewport(0, 0, w, h);
  if (s.P.length > MAXP || s.C.length > MAXC || s.E.length > MAXE) throw new Error(`too many parts ${s.P.length} ${s.C.length} ${s.E.length}`);
  const P = new Float32Array(MAXP * 4), C = new Float32Array(MAXC * 16), E = new Float32Array(MAXE * 16); s.P.forEach((p, i) => P.set(p, i * 4));
  s.C.forEach((c, i) => { const q = s.P.slice(c.start, c.start + c.n + 1), lo = [0, 1, 2].map(k => Math.min(...q.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...q.map(p => p[k]))), m = lo.map((v, k) => (v + hi[k]) / 2), R = Math.max(...q.map(p => Math.hypot(p[0] - m[0], p[1] - m[1], p[2] - m[2]) + p[3] * 1.45)); C.set([c.start, c.n, c.m, c.k, ...m, R, c.seg, c.amp, 0, c.segL, ...c.keel, c.tip], i * 16); });
  s.E.forEach((e, i) => E.set([...e.c, e.m, e.rl, e.ra, e.k, e.glow, ...e.ax, i * 1.7 + s.seed, e.shell, e.cut, e.slit, e.ribs], i * 16));
  gl.uniform4fv(U('uP'), P); gl.uniform4fv(U('uC'), C); gl.uniform4fv(U('uE'), E); gl.uniform2i(U('uN'), s.C.length, s.E.length); const H = s.H;
  gl.uniform4fv(U('uH'), H ? [H.H, H.Rm, H.wall, H.Rb, H.lx, H.ly, H.front, H.pw, H.s1, H.s2, H.ring, H.hot, 1, H.dead, H.maw || 0, 0] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, s.maw || 0, s.dark || 0]);
  gl.uniform4f(U('uView'), view.x0, view.y0, view.u, mode); gl.uniform4f(U('uTop'), s.top + 6, s.char, s.seed, h); gl.uniform3f(U('uL'), ...SUN25); gl.uniform2f(U('uSC'), T25.S, T25.C);
  gl.enable(gl.SCISSOR_TEST); const T = 192, px = new Float32Array(4); for (let y = 0; y < h; y += T) { for (let x = 0; x < w; x += T) { gl.scissor(x, y, T, T); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.readPixels(0, y, 1, 1, gl.RGBA, gl.FLOAT, px); await new Promise(r => setTimeout(r)); } gl.disable(gl.SCISSOR_TEST);
  const er = gl.getError(); if (er) throw new Error('gl ' + er);
  const n = mode ? 1 : 3; return Array.from({ length: n }, (_, k) => { const a = new Float32Array(w * h * 4); gl.readBuffer(gl.COLOR_ATTACHMENT0 + k); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, a); return a; }); }

async function bakeCell(name, v, ss, k) { const D = N25[name], s = GEN[name](v), px = D.px * k, W = Math.round(D.w * k), H = Math.round(D.h * k), w = W * ss, h = H * ss, view = { x0: -D.ax / D.px, y0: -D.ay / D.px, u: 1 / (px * ss) };
  const [c, n, e] = await n25Render(s, w, h, view, 0), N = w * h, G = { w, h, rgb: new Float32Array(N * 3), nrm: new Float32Array(N * 3), wz: new Float32Array(N), id: new Uint8Array(N), emi: new Float32Array(N * 3) }; let top = 0, edge = 0;
  for (let i = 0; i < N; i++) { if (c[i * 4 + 3] < 0.5) continue; G.id[i] = 1; for (let q = 0; q < 3; q++) { G.rgb[i * 3 + q] = c[i * 4 + q]; G.nrm[i * 3 + q] = n[i * 4 + q]; G.emi[i * 3 + q] = e[i * 4 + q]; } G.wz[i] = n[i * 4 + 3]; if (G.wz[i] > top) top = G.wz[i]; const x = i % w, y = (i / w) | 0; if (x < 2 || y < 2 || x > w - 3 || y > h - 3) edge++; }
  { const seen = new Uint8Array(N), st = []; for (let i = 0; i < N; i++) { if (!G.id[i] || seen[i]) continue; const comp = [i]; st.push(i); seen[i] = 1; while (st.length) { const p = st.pop(); for (const q of [p - 1, p + 1, p - w, p + w]) if (q >= 0 && q < N && G.id[q] && !seen[q]) { seen[q] = 1; st.push(q); comp.push(q); } } if (comp.length < 90 * ss * ss) for (const p of comp) { G.id[p] = 0; G.emi[p * 3] = G.emi[p * 3 + 1] = G.emi[p * 3 + 2] = 0; } } } // loose specks where a root end only just breaks the ground
  if (edge) console.log(`WARNING ${name} ${v}: ${edge} px touch the cell edge`);
  const M = maps25(G, ss, D.zs), half = q => { const c0 = canvas(q.w, q.h); putCell(c0.getContext('2d'), q, 0, 0); const c1 = canvas(q.w / 2, q.h / 2), g = c1.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c0, 0, 0, c1.width, c1.height); return c1; }; // -n and -h are half size
  const S = D.sh, sw = Math.round(S.w * S.px), shh = Math.round(S.h * S.px), S2 = 2, sr = await n25Render(s, sw * S2, shh * S2, { x0: S.x0, y0: S.y0, u: 1 / (S.px * S2) }, 1), sc = canvas(sw, shh), si = new ImageData(sw, shh); let se = 0;
  for (let y = 0; y < shh; y++) for (let x = 0; x < sw; x++) { let a = 0; for (let q = 0; q < S2; q++) for (let p = 0; p < S2; p++) a += sr[0][((y * S2 + q) * sw * S2 + x * S2 + p) * 4]; a /= S2 * S2; const ed = Math.min(x, y, sw - 1 - x, shh - 1 - y); if (ed < 1 && a > 0.12) se++; si.data[(y * sw + x) * 4 + 3] = 255 * a * smooth(0, 5, ed); } sc.getContext('2d').putImageData(si, 0, 0);
  if (se) console.log(`note ${name} ${v}: shadow reaches the cell edge (${se} px)`);
  let foot = 0; for (let i = 0; i < N; i++) if (G.id[i] && G.wz[i] < 1.5) { const x = view.x0 + (i % w + 0.5) * view.u; foot = Math.max(foot, Math.abs(x)); }
  return { body: resolveG(G, ss), n: half(M.nrm), h: half(M.hgt), g: emiResolve(G, ss, 1), glows: G.emi.some(v => v > 0.02), s: sc, meta: { ax: D.ax, ay: D.ay, r: Math.round(name.includes('hole') ? s.H.Rb : name.endsWith('maw') ? s.H.Rb : foot), top: Math.round(top) } }; }

/* ---------- nest floor: flat, unlit, straight down ---------- */
/* floor.webp = albedo (no sun in it, crevices darkened) with alpha, floor-n.webp = world normal, floor-g.webp = glow seeping out between the roots (half size).
   floor-n.webp is kept at 1024 px like the other normal sheets (16 MB less on the card): halve it after a rebake.
   2048 px = FL.ext world units; a nest of creep radius R draws it R * 2.3 wide (made for R = 265). */
const FL = { size: 2048, ext: 610 };
function floorTendrils(S, ppu) { // stamped centre lines; every pixel keeps the sample whose tube lies on top there, the exact profile comes from tendrilAt()
  const n = S * S, h = new Float32Array(n), K = new Int32Array(n).fill(-1), q = { x: [], y: [], w: [], s: [], z: [], id: [] }, r = rng(4177), half = S / ppu / 2, nodes = []; let id = 0;
  const lim = a => half * (0.74 + 0.42 * (fb2(Math.cos(a) * 2.1 + 9, Math.sin(a) * 2.1 + 9, 3, 77) - 0.32)); // ragged outer reach
  const run = (x, y, a, w, len, depth, base, end) => { const my = id++, st = Math.min(0.9, w * 0.35), ph = r() * TAU, f1 = TAU / (40 + w * 14 + r() * 60), bend = (r() - 0.5) * 0.02 / Math.sqrt(1 + w), amp = 0.17 / (w + 1) + 0.011; let s = 0, nb = len * (0.18 + r() * 0.2);
    while (s < len) { const t = s / len, ww = (w * Math.pow(1 - t, end || 0.55) * (0.12 + 0.88 * smooth(-0.02, 0.16, t)) * (1 + 0.10 * Math.sin(s * 0.42 / Math.sqrt(w) + ph) + 0.05 * Math.sin(s * 1.1 / Math.sqrt(w) + ph * 2)) + 0.25), R = ww * ppu, cx = (x + half) * ppu, cy = (y + half) * ppu, z = (base + w * 0.2) * smooth(-0.02, 0.14, t) * (1 - t * 0.9) - w * 0.2; const k = q.x.length;
      q.x.push(x); q.y.push(y); q.w.push(ww); q.s.push(s + my * 37.7); q.z.push(z); q.id.push(my);
      const x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(S - 1, Math.ceil(cx + R)), y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(S - 1, Math.ceil(cy + R));
      for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) { const ux = px + 0.5 - cx, uy = py + 0.5 - cy, d2 = ux * ux + uy * uy; if (d2 >= R * R) continue; const hh = Math.sqrt(R * R - d2) / ppu * 0.72 + z, i = py * S + px; if (hh > h[i]) { h[i] = hh; K[i] = k; } }
      a += (Math.sin(s * f1 + ph) * amp + Math.sin(s * f1 * 2.7 + ph * 3) * amp * 0.8 + bend) * st * 0.55; x += Math.cos(a) * st; y += Math.sin(a) * st; s += st;
      if (depth < 2 && s > nb && len - s > 20) { nb += len * (0.16 + r() * 0.2); const sg = r() < 0.5 ? -1 : 1; run(x, y, a + sg * (0.4 + r() * 0.5), ww * (0.45 + r() * 0.25), (len - s) * (0.45 + r() * 0.5) + 10, depth + 1, z * 0.6); if (depth === 0) nodes.push([x, y, ww]); }
      if (Math.hypot(x, y) > lim(Math.atan2(y, x)) * 1.06) break; } };
  for (let k = 0; k < 520; k++) { const a = r() * TAU, d = Math.sqrt(r()) * lim(a) * 0.93, dir = a + (r() - 0.5) * 1.9 + (r() < 0.25 ? 1.4 : 0); run(Math.cos(a) * d, Math.sin(a) * d, dir, 0.8 + Math.pow(r(), 2) * 2.4, 40 + r() * 120, 2, 0.4 + r() * 3.4, 0.8); } // the mat of thin roots
  for (let k = 0; k < 13; k++) { const a = (k + r() * 0.75) / 13 * TAU, r0 = 14 + r() * 60; run(Math.cos(a + 0.5) * r0, Math.sin(a + 0.5) * r0, a + (r() - 0.5) * 0.6, 6.5 + r() * 6, half * (0.72 + r() * 0.42), 0, 2.5 + r() * 4); }
  for (let k = 0; k < 16; k++) { const a = r() * TAU, r0 = 40 + r() * 120; run(Math.cos(a) * r0, Math.sin(a) * r0, a + 1.1 + r() * 0.9, 3.2 + r() * 3.6, 90 + r() * 110, 1, 1.5 + r() * 2.5); } // cross roots that knit the middle
  return { h, K, q, nodes, lim }; }
const TA = { d: 0, c: 0, s: 0, w: 1, z: 0 };
function tendrilAt(q, k, u, v) { // exact distance to the centre line round sample k
  let best = 1e9; for (let b = -9; b <= 8; b++) { const i = k + b, j = i + 1; if (i < 0 || j >= q.x.length || q.id[i] !== q.id[k] || q.id[j] !== q.id[k]) continue; const ax = q.x[i], ay = q.y[i], bx = q.x[j] - ax, by = q.y[j] - ay, l2 = bx * bx + by * by, t = clamp(((u - ax) * bx + (v - ay) * by) / l2, 0, 1), dx = u - ax - bx * t, dy = v - ay - by * t, d = Math.hypot(dx, dy); if (d < best) { best = d; TA.w = mix(q.w[i], q.w[j], t); TA.z = mix(q.z[i], q.z[j], t); TA.s = mix(q.s[i], q.s[j], t); TA.c = Math.sign(bx * dy - by * dx) * d / TA.w; } }
  TA.d = best; return TA; }
async function bakeFloor(o, save) {
  const S = FL.size, ppu = S / FL.ext, half = FL.ext / 2, n = S * S, t0 = performance.now(), { h: TH, K, q: Q, nodes, lim } = floorTendrils(S, ppu), H = new Float32Array(n), A = new Float32Array(n), al = new Float32Array(n * 3), E = new Float32Array(n), Rg = new Float32Array(n);
  const mask = new Uint8Array(n), big_ = new Uint8Array(n); for (let i = 0; i < n; i++) { mask[i] = TH[i] > 0 ? 1 : 0; big_[i] = K[i] >= 0 && Q.w[K[i]] > 2.6 ? 1 : 0; } const near = distField(mask, S, S, 8 * ppu), nearB = distField(big_, S, S, 26 * ppu);
  const ridge = (x, y, oc, s) => 1 - Math.abs(2 * fb2(x, y, oc, s) - 1);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, j = i * 3, u = (x + 0.5) / ppu - half, v = (y + 0.5) / ppu - half, rad = Math.hypot(u, v); if (rad > half * 0.99) continue; const rr = rad / lim(Math.atan2(v, u));
    const big = fb2(u * 0.012 + 20, v * 0.012 + 20, 4, 501), mid = fb2(u * 0.055 + 60, v * 0.055 + 60, 4, 502), fin = fb2(u * 0.42 + 200, v * 0.42 + 200, 3, 503);
    const wx = u + 26 * (fb2(u * 0.03 + 50, v * 0.03 + 50, 3, 514) - 0.5), wy = v + 26 * (fb2(u * 0.03 + 90, v * 0.03 + 30, 3, 504) - 0.5), hug = smooth(13, 0, nearB[i] / ppu);
    let h = 0, a = 0, c = [0, 0, 0], e = 0, rg = 0.5; const edge = smooth(1.04, 0.9, rr + (mid - 0.5) * 0.25);
    // membrane: set resin stretched between the roots, wrinkled, torn open further out
    const dens = smooth(1.05, 0.35, rr + (big - 0.5) * 0.7) * 1.1 + hug * 0.45 * smooth(1.05, 0.7, rr), web = fb2(wx * 0.05 + 300, wy * 0.05 + 300, 4, 505), tear = smooth(0.0, 0.07, dens * 0.74 - web * 0.95 + 0.14);
    if (tear > 0.003 && edge > 0) { const w1 = Math.pow(ridge(wx * 0.06 + 10, wy * 0.06 + 70, 3, 508), 3), w2 = Math.pow(ridge(wx * 0.2 + 10, wy * 0.2 + 30, 2, 518), 3), vs = vor2(wx * 0.16 + 40, wy * 0.16 + 40, 507), pock = smooth(0.36, 0.1, vs[0]) * (vs[2] > 0.62 ? 1 : 0) * smooth(0.45, 0.65, big + 0.1);
      h = tear * (0.5 + 1.9 * w1 + 0.7 * w2 + 1.6 * mid + 0.35 * fin) + hug * hug * 2.4 - pock * 1.3 * tear; a = tear * edge; if (tear < 0.999) h += 0.7 * Math.sin(Math.PI * tear); // rolled torn edges
      const k = (0.45 + 0.9 * mid) * (0.7 + 0.6 * fin) * (0.72 + 0.4 * w1) * (1 - 0.7 * pock), p = clamp(w1 * 0.16 + w2 * 0.10 + smooth(0.6, 0.85, mid) * 0.1 + (1 - tear) * 0.25, 0, 0.5); c = [mix(0.066, 0.30, p) * k, mix(0.038, 0.215, p) * k, mix(0.040, 0.15, p) * k];
      const fl = smooth(0.52, 0.7, fb2(wx * 0.017 + wy * 0.009 + 150, wy * 0.017 - wx * 0.009 + 50, 3, 509)) * smooth(0.9, 0.5, rr); c = [c[0] * (1 + fl * 0.22), c[1] * (1 - fl * 0.2), c[2] * (1 - fl * 0.12)];
      const low = smooth(3.4, 1.4, h), ms = smooth(0.50, 0.62, fb2(u * 0.014 + 77, v * 0.014 + 55, 3, 511)) * smooth(0.85, 0.3, rr); e = (Math.pow(ridge(wx * 0.035 + 70, wy * 0.035 + 40, 3, 510), 22) * 0.5 + 0.07 * low * low * smooth(4, 0.5, near[i] / ppu)) * ms * a; rg = 0.3; }
    if (K[i] >= 0) { const T = tendrilAt(Q, K[i], u, v), cc = clamp(T.c, -1, 1), prof = Math.sqrt(Math.max(0, 1 - cc * cc)), w = T.w, s = T.s, thick = smooth(1.6, 5, w), an = Math.asin(cc) * Math.min(w, 9) + 5 * (fb2(s * 0.035 + 60, cc * 0.6 + 60, 2, 520) - 0.5) * thick;
      const fb = Math.pow(1 - Math.abs(2 * fb2(an * 0.42 + 100, s * 0.05 + 100, 2, 512) - 1), 2) * (0.5 + mid), f2 = fb2(an * 0.95 + 100, s * 0.17 + 50, 2, 513), fold = Math.pow(ridge(s * 0.085 + 50 + cc * cc * 0.4 + 0.3 * mid, an * 0.11 + 50, 3, 515), 5);
      const hh = T.z + prof * w * 0.72 + thick * (fb * 1.2 + f2 * 1.0 - fold * 0.7 - 0.6) * Math.min(1, prof * 1.5) + (fin - 0.5) * 0.5, over = hh - h; const join = smooth(-0.9, 1.0, over); if (join > 0) { h = mix(h, Math.max(h, hh), join) ; const ea = smooth(1.12, 1.0, rr); a = Math.max(a, ea * smooth(0, 0.4, prof));
        const k = (0.42 + 0.4 * fb + 0.4 * f2) * (0.5 + 0.95 * mid) * (0.45 + 0.55 * prof) * (1 - 0.25 * fold * thick), p = clamp(prof * prof * (0.05 + 0.24 * fb) * (0.5 + thick * 0.5) + smooth(0.62, 0.82, mid) * 0.14, 0, 0.5), q = [mix(0.086, 0.40, p) * k, mix(0.050, 0.30, p) * k, mix(0.055, 0.21, p) * k]; c = [mix(c[0], q[0], join), mix(c[1], q[1], join), mix(c[2], q[2], join)]; e *= 1 - join; } }
    if (a < 1) { const nd = near[i] / ppu; if (nd < 5 && rr < 1.1) { const f = 0.45 * Math.pow(1 - nd / 5, 1.7) * smooth(1.12, 0.98, rr) * (1 - a), ta = a + f; if (ta > 0.002) c = c.map(z => z * a / ta); a = ta; } } // contact darkening on the bare ground
    H[i] = h; A[i] = a; al[j] = c[0]; al[j + 1] = c[1]; al[j + 2] = c[2]; E[i] = e; }
  // blisters: a few clusters where big tendrils fork, half sunk in the resin
  const r = rng(91); for (const [nx, ny, nw] of nodes) { if (r() < 0.55 || Math.hypot(nx, ny) > half * 0.62) continue; for (let q = 0, m = 4 + (r() * 6 | 0); q < m; q++) { const an = r() * TAU, d = nw * (0.7 + r() * 0.9), R = 1.3 + r() * r() * 3.4, cx = (nx + Math.cos(an) * d + half) * ppu, cy = (ny + Math.sin(an) * d + half) * ppu, P = R * ppu, b0 = H[(cy | 0) * S + (cx | 0)] - R * 0.25;
    for (let y = Math.max(1, Math.floor(cy - P)); y <= cy + P; y++) for (let x = Math.max(1, Math.floor(cx - P)); x <= cx + P; x++) { const i = y * S + x, j = i * 3, z = Math.hypot(x - cx, y - cy) / P; if (z >= 1 || i >= n) continue; const hh = b0 + Math.sqrt(1 - z * z) * R * 0.95, m1 = smooth(-0.5, 0.5, hh - H[i]); if (m1 <= 0) continue; H[i] = Math.max(H[i], hh); const k = 0.5 + 0.7 * fb2(x * 0.08 + 20, y * 0.08 + 20, 3, 601), rim = smooth(0.3, 1, z); al[j] = mix(al[j], mix(0.135, 0.06, rim) * k, m1); al[j + 1] = mix(al[j + 1], mix(0.062, 0.03, rim) * k, m1); al[j + 2] = mix(al[j + 2], mix(0.034, 0.026, rim) * k, m1); A[i] = Math.max(A[i], m1); E[i] = Math.max(E[i] * (1 - m1), 0.16 * m1 * smooth(1, 0.1, z) * k); } } }
  // crevices: darker where the surface lies under its surroundings
  const b1 = boxBlur(H, S, S, 4, 2), b2 = boxBlur(H, S, S, 14, 2), c = canvas(S, S), cn = canvas(S, S), im = new ImageData(S, S), inn = new ImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, q = i * 4, j = i * 3; if (A[i] <= 0.002) continue; const cv = clamp(1 + (H[i] - b1[i]) * 0.30, 0.3, 1.35) * clamp(1 + (H[i] - b2[i]) * 0.10, 0.4, 1.25);
    for (let z = 0; z < 3; z++) im.data[q + z] = 255 * lin2s(clamp(al[j + z] * cv * 0.92, 0, 1)); im.data[q + 3] = 255 * A[i];
    const dx = (H[y * S + Math.min(S - 1, x + 1)] - H[y * S + Math.max(0, x - 1)]) * 0.5 * ppu, dy = (H[Math.min(S - 1, y + 1) * S + x] - H[Math.max(0, y - 1) * S + x]) * 0.5 * ppu, l = Math.hypot(dx, dy, 1); inn.data[q] = 255 * (-dx / l * 0.5 + 0.5); inn.data[q + 1] = 255 * (-dy / l * 0.5 + 0.5); inn.data[q + 2] = 255 * (0.5 / l + 0.5); inn.data[q + 3] = 255 * A[i]; }
  c.getContext('2d').putImageData(im, 0, 0); cn.getContext('2d').putImageData(inn, 0, 0);
  const g2 = canvas(S / 2, S / 2), ig = new ImageData(S / 2, S / 2); for (let y = 0; y < S / 2; y++) for (let x = 0; x < S / 2; x++) { let e = 0; for (const [p, q] of [[0, 0], [1, 0], [0, 1], [1, 1]]) e += E[(y * 2 + q) * S + x * 2 + p] / 4; const q = (y * S / 2 + x) * 4; ig.data[q] = 255 * lin2s(Math.min(1, e)); ig.data[q + 1] = 255 * lin2s(Math.min(1, e * 0.38)); ig.data[q + 2] = 255 * lin2s(Math.min(1, e * 0.07)); ig.data[q + 3] = 255; } g2.getContext('2d').putImageData(ig, 0, 0);
  // preview: lit by the sun on dark ground, squashed as the camera sees it
  const pv = canvas(S, Math.round(S * T25.S)), lit = canvas(S, S), il = new ImageData(S, S), tc = [0, T25.C, T25.S], hv = V.nrm([SUN25[0], SUN25[1] + tc[1], SUN25[2] + tc[2]]);
  for (let i = 0; i < n; i++) { const q = i * 4, a = A[i], N = a > 0.002 ? [inn.data[q] / 127.5 - 1, inn.data[q + 1] / 127.5 - 1, inn.data[q + 2] / 127.5 - 1] : [0, 0, 1], d = Math.max(0, N[0] * SUN25[0] + N[1] * SUN25[1] + N[2] * SUN25[2]), sp = Math.pow(Math.max(0, N[0] * hv[0] + N[1] * hv[1] + N[2] * hv[2]), 60) * 0.3 * a * d, gd = 0.04; for (let z = 0; z < 3; z++) { const b = a > 0.002 ? s2lin(im.data[q + z] / 255) * a + gd * (1 - a) : gd; il.data[q + z] = 255 * lin2s(Math.min(1, b * (d * 1.6 * [1, 0.95, 0.86][z] + 0.46 * [0.62, 0.7, 0.86][z]) + sp + E[i] * [1, 0.38, 0.07][z] * 0.8)); } il.data[q + 3] = 255; }
  lit.getContext('2d').putImageData(il, 0, 0); pv.getContext('2d').drawImage(lit, 0, 0, pv.width, pv.height); await saveCanvas('_floor.png', pv);
  if (save) { await saveCanvas('floor.webp', c, 0.86); await saveCanvas('floor-n.webp', cn, 0.84); await saveCanvas('floor-g.webp', g2, 0.86); await saveFile('floor.json', { size: S, unit: +ppu.toFixed(4), ext: FL.ext, creepR: 265, scale: 2.3 }); }
  console.log('floor', (performance.now() - t0) | 0, 'ms'); }

window.bake = async o => {
  const only = (o.only || Object.keys(N25).join(',') + ',floor').split(','), ss = +(o.ss || 2), k = +(o.k || 1), pick = o.cells ? o.cells.split(',').map(Number) : null, save = !pick && k === 1 && !o.nosave;
  for (const name of only) { if (name === 'floor') { await bakeFloor(o, save); continue; }
    const D = N25[name], t0 = performance.now(), W = Math.round(D.w * k), H = Math.round(D.h * k), S = D.sh, sw = Math.round(S.w * S.px), sh = Math.round(S.h * S.px), ids = pick || Array.from({ length: D.n }, (_, i) => i), rows = Math.ceil(D.n / D.cols);
    const A = {}; for (const q of ['c', 'n', 'h', 'g']) { const f = q === 'c' ? 1 : 0.5; A[q] = canvas(D.cols * W * f, rows * H * f); } A.s = canvas(D.cols * sw, rows * sh); { const g = A.g.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, A.g.width, A.g.height); }
    const cells = [], pc = pick ? pick.length : D.cols, pv = canvas(pc * W, Math.ceil(ids.length / pc) * H), pg = pv.getContext('2d'); let glows = false; pg.fillStyle = '#48444a'; pg.fillStyle = '#454243'; pg.fillRect(0, 0, pv.width, pv.height);
    for (const [j, v] of ids.entries()) { const r = await bakeCell(name, v, ss, k), cx = v % D.cols, cy = (v / D.cols) | 0; cells[v] = r.meta; glows ||= r.glows;
      const cc = canvas(W, H); putCell(cc.getContext('2d'), r.body, 0, 0); A.c.getContext('2d').drawImage(cc, cx * W, cy * H); A.n.getContext('2d').drawImage(r.n, cx * W / 2, cy * H / 2); A.h.getContext('2d').drawImage(r.h, cx * W / 2, cy * H / 2); putCell(A.g.getContext('2d'), r.g, cx * W / 2, cy * H / 2); A.s.getContext('2d').drawImage(r.s, cx * sw, cy * sh);
      const X = (j % pc) * W, Y = ((j / pc) | 0) * H, u = D.px * k; pg.save(); pg.beginPath(); pg.rect(X, Y, W, H); pg.clip(); pg.drawImage(r.s, X + D.ax * k + S.x0 * u, Y + D.ay * k + S.y0 * u * T25.S, S.w * u, S.h * u * T25.S); pg.drawImage(cc, X, Y);
      if (!o.noglow) { const gc = canvas(r.g.w, r.g.h); putCell(gc.getContext('2d'), r.g, 0, 0); pg.globalCompositeOperation = 'lighter'; pg.globalAlpha = 0.4; pg.filter = `blur(${3 * k}px)`; pg.drawImage(gc, X, Y, W, H); } pg.restore(); console.log(name, v, (performance.now() - t0) | 0, 'ms', JSON.stringify(r.meta)); }
    await saveCanvas(`_${name}${pick ? '-' + pick.join('') : ''}.png`, pv);
    if (save) { await saveCanvas(name + '.webp', A.c, 0.92); await saveCanvas(name + '-n.webp', A.n, 0.9); await saveCanvas(name + '-h.webp', A.h, 0.9); if (glows) await saveCanvas(name + '-g.webp', A.g, 0.88); await saveCanvas(name + '-s.webp', A.s, 0.85);
      await saveFile(name + '.json', { cell: [D.w, D.h], cols: D.cols, rows, unit: D.px, zScale: D.zs, cells, shadow: { cell: [sw, sh], unit: S.px, ox: -S.x0 * S.px, oy: -S.y0 * S.px } }); } }
};
