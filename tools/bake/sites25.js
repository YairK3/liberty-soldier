/* 2.5D baker for the Swarm's installations (js/06e-outposts.js): the Brood Warren's walls, corner towers and gate tusks, the
   Burst-Pod Bed and the Bile Mound. Run: node tools/bake/scenery.mjs sites25 [only=wallx,pods,...] prev=/tmp/s25/prev
     [ss=2] [cells=0,2] (only those cells, preview only) [k=0.5] (quick look) [nosave=1]
   then: node tools/bake/sites25-table.mjs (writes the layouts into js/07r-sites25.js).
   Same renderer, materials, camera and sun as the hives: scenery.mjs loads nests25.js first and this file only adds shapes (Shape,
   tube, egg, burrow) and its own packing. Output: assets/painted/site25-<name>.webp (lit colour), -n, -h (half size, lossless),
   -g (glow, half size), -s (shadow, straight down, not squashed), <name>.json with cells [x, y, w, h, ax, ay], scells, r, top.
   Which cell is what:
     wallx  a stretch of wall along x: cells 0-2 the north side (spikes lean north), 3-5 the south side. Made for a step of 28-34 units.
     wally  the same along y: 0-2 the west side, 3-5 the east side.
     tower  the corners in the order of drawFort: NW, NE, SE, SW.   gate  a tusk at the end of a wall, leaning over the gap: +x, -x, +y, -y.
     pods   0 alive, 1 and 2 firing (every other pod open), 3 destroyed.
     mound  0-11 the vent leaning to heading i / 12 of a turn, 12 destroyed. */
'use strict';
const S25X = {
  wallx: { n: 6, px: 5, zs: 76, box: [-34, 34, -26, 26, 80], sh: [-38, -44, 126, 80, 2] },
  wally: { n: 6, px: 5, zs: 76, box: [-28, 28, -34, 34, 80], sh: [-32, -46, 108, 88, 2] },
  tower: { n: 4, px: 5, zs: 110, box: [-40, 40, -38, 40, 108], sh: [-44, -68, 150, 114, 2] },
  gate:  { n: 4, px: 5, zs: 96, box: [-44, 44, -42, 44, 100], sh: [-46, -66, 152, 114, 2] },
  pods:  { n: 4, px: 5, zs: 90, box: [-66, 66, -62, 64, 92], sh: [-70, -80, 190, 152, 2] },
  mound: { n: 13, px: 4, zs: 70, box: [-68, 68, -62, 68, 72], sh: [-72, -72, 180, 146, 2] },
};
for (const k in S25X) { const D = S25X[k], [x0, x1, y0, y1, z] = D.box, ev = v => Math.ceil(v / 4) * 4;
  N25['site25-' + k] = { n: D.n, cols: 1, px: D.px, w: ev((x1 - x0) * D.px), h: ev((y1 * T25.S - y0 * T25.S + z * T25.C) * D.px), ax: ev(-x0 * D.px), ay: ev((z * T25.C - y0 * T25.S) * D.px), zs: D.zs, sh: { x0: D.sh[0], y0: D.sh[1], w: D.sh[2], h: D.sh[3], px: D.sh[4] } }; }

/* ---------- walls ---------- */
function s25Frame(u, o) { return (a, b, z, r) => { const p = [u[0] * a + o[0] * b, u[1] * a + o[1] * b, z]; if (r !== undefined) p.push(r); return p; }; }
/* one stretch: a ridge of fused resin and plates, outer ribs that rise into bone spikes, shorter inner ribs, blisters at the foot.
   Both ends have the same section, so stretches overlap without a seam. */
function s25Wall(u, o, v) {
  const s = new Shape(700 + v * 31 + (u[0] ? 0 : 7) + (o[0] + o[1] > 0 ? 3 : 0)), W = s25Frame(u, o), E = 22, w = [wob(s, 2.2), wob(s, 2.2)], G = 11.4;
  // the core: a thin curtain of set resin with a plated crest that rises and dips
  s.tube([W(-E, 0, 4, 7), W(-8, w[0], 5, 7.4), W(8, w[1], 5, 7), W(E, 0, 4, 7)], { m: RESIN, k: 5, n: 6 });
  s.tube([W(-E, 0, 15, 5.4), W(-7, w[1] * 0.6, 16, 5.8), W(8, w[0] * 0.6, 15, 5.2), W(E, 0, 15, 5.4)], { m: RESIN, k: 5, n: 6 });
  s.tube([W(-E, 0, 25, 4.2), W(-12, w[0] * 0.5, 28, 4.6), W(-2, 0, 25.5 + s.R(-1, 1), 3.9), W(9, w[1] * 0.5, 29, 4.6), W(E, 0, 25, 4.2)], { m: CHITIN, k: 3.4, seg: 4.6, amp: 0.3, keel: [0, 0, 0.6], n: 10 });
  // buttress roots: they climb both faces, lean this way and that and fork over the ground
  for (const sd of [1, -1]) for (let k = 0; k < 4; k++) { const a = -17.5 + k * G + wob(s, 2.6), l = wob(s, 5), r = s.R(1.9, 3.7), z = s.R(20, 31), f = s.R(15, 20);
    s.tube([W(a + l * 1.5, sd * 1.5, z + 2, r * 0.55), W(a + l, sd * 4.6, z * 0.86, r * 0.8), W(a + l * 0.45, sd * 7.4, z * 0.42, r), W(a, sd * 10.8, 2.4, r * 1.05), W(a - l * 0.5 + wob(s, 2), sd * f, -0.8, r * 0.45)], { m: RESIN, k: 3, n: 9 });
    if (r > 2.6) s.tube([W(a + l * 0.3, sd * 8.4, 6, r * 0.6), W(a + (l < 0 ? 5 : -5), sd * 12.4, 1.4, r * 0.6), W(a + (l < 0 ? 9 : -9), sd * 16, -0.6, r * 0.25)], { m: RESIN, k: 2.4, n: 6 }); }
  // great curved ribs outside: each its own size, with a long bone tip
  const big = [1, 2, 0][v], R0 = [[2.7, 3.9, 2.2], [3.3, 2.3, 4], [4, 2.5, 3]][v], H0 = [[46, 60, 41], [51, 42, 63], [62, 45, 50]][v];
  for (let k = 0; k < 3; k++) { const a = -11.4 + k * G + wob(s, 1.4), r = R0[k], H = H0[k] + (o[1] > 0 ? 9 : 0), l = wob(s, 4.5), cam = o[1] > 0, out = cam ? s.R(2, 5) : k === big ? 11 : s.R(6.5, 10), bow = s.R(10, 12.5);
    s.tube([W(a - l * 0.5, 16 + r, -2.5, r * 0.75), W(a - l * 0.3, 12.5, 4, r * 1.15), W(a, bow, 14, r * 1.08), W(a + l * 0.35, 8.2, 25, r), W(a + l * 0.6, 7.4, 25 + (H - 25) * 0.45, r * 0.74), W(a + l * 0.9, out, 25 + (H - 25) * 0.8, r * 0.4), W(a + l * 1.1, out + (cam ? -2 : 2.6), H, 0.15)], { m: CHITIN, k: 1.8, seg: r * 1.35, amp: 0.25, keel: [o[0] * 0.4, o[1] * 0.4, 0], tip: 0.44, n: 15 }); }
  // inner ribs: lower, they hook over the crest
  for (let k = 0; k < 2; k++) { const a = -7 + k * 14 + wob(s, 3), r = s.R(2, 2.9), l = wob(s, 4); s.tube([W(a - l * 0.4, -15.5, -2, r * 0.7), W(a, -11.2, 5, r * 1.1), W(a + l * 0.4, -8.6, 17, r), W(a + l * 0.8, -5, 29, r * 0.85), W(a + l, -1.5, 36, r * 0.5), W(a + l * 1.2, 3.4, 39.5, 0.2)], { m: CHITIN, k: 1.8, seg: r * 1.4, amp: 0.24, keel: [-o[0] * 0.35, -o[1] * 0.35, 0], tip: 0.55, n: 12 }); }
  // bone thorns along the crest
  for (let k = 0; k < 6; k++) { const a = -17 + k * 6.6 + wob(s, 2), h = 29 + s.R(4, 12), b = wob(s, 2.6), t = s.R(1.1, 2.1); s.tube([W(a, 0.5, 26, t * 1.2), W(a + b * 0.3, 0.8 + b * 0.3, 26 + (h - 26) * 0.5, t * 0.75), W(a + b, wob(s, 2), h, 0.12)], { m: CHITIN, k: 1.6, tip: 0.2, n: 4 }); }
  // thin strands and blisters
  for (const sd of [1, -1]) for (let k = 0; k < 3; k++) { const a = -13 + k * 12 + wob(s, 4), z = s.R(18, 27), q = s.R(5, 9), y = sd * s.R(7, 9); s.tube([W(a - q, sd * 6, z, 0.9), W(a, y, z - s.R(3, 8), 0.45), W(a + q, sd * 6, z + wob(s, 3), 0.9)], { m: RESIN, k: 1.6, n: 6 }); }
  for (let k = 0; k < 9; k++) { const sd = k % 3 ? 1 : -1, a = s.R(-16, 16), z = s.R(4, 20), R = s.R(1.5, 3.9); s.egg(W(a, sd * (9.4 - z * 0.19), z), R, R * 1.15, W(0, sd, 0.5), { m: SAC, k: 1.1, glow: r01(s) < 0.6 ? 0.8 : 0.2 }); }
  s.top = 76; return s; }
const r01 = s => s.r();
const s25WallX = v => v < 3 ? s25Wall([1, 0], [0, -1], v) : s25Wall([1, 0], [0, 1], v - 3);
const s25WallY = v => v < 3 ? s25Wall([0, 1], [-1, 0], v) : s25Wall([0, 1], [1, 0], v - 3);

/* ---------- corner tower: a twist of chitin that opens into a claw round one great amber sac ---------- */
function s25Tower(v) {
  const s = new Shape(760 + v), o = [[-1, -1], [1, -1], [1, 1], [-1, 1]][v].map(q => q * Math.SQRT1_2), H = 68, n = 6, tw = v % 2 ? -1.5 : 1.5, cz = H + 9;
  for (let k = 0; k < n; k++) { const a0 = k / n * TAU + v, pts = [], R = 3.9 * s.R(0.85, 1.12), end = s.R(15, 22);
    for (let q = 0; q <= 5; q++) { const t = q / 5, a = a0 + tw * t, rad = 11 - 6.2 * Math.sin(Math.PI * Math.min(1, t * 0.75)) + (t > 0.8 ? 1.5 : 0); pts.push([Math.cos(a) * rad, Math.sin(a) * rad, H * t - 3, R * (1.25 - 0.35 * t)]); }
    const a = a0 + tw, c = Math.cos(a), d = Math.sin(a), low = d > 0.3 ? 0.62 : 1; pts.push([c * 11, d * 11, cz - 1, R * 0.8], [c * 11.5, d * 11.5, cz + end * 0.55 * low, R * 0.5], [c * 4.5, d * 4.5, cz + end * low, 0.2]);
    s.tube(pts, { m: CHITIN, k: 2.2, seg: 6.2, amp: 0.24, keel: [c * 0.3, d * 0.3, 0], tip: 0.72, n: 16 }); }
  s.tube([[0, 0, -2, 9], [0, 0, 20, 6.5], [0, 0, 40, 5], [0, 0, H + 1, 6]], { m: RESIN, k: 3, n: 5 });
  s.egg([0, 0, cz + 1.5], 8.8, 11.5, [0.05, 0.1, 1], { m: SAC, k: 0.8, glow: 1 });
  for (let k = 0; k < 4; k++) { const a = k * 1.7 + v, z = s.R(16, 44), R = s.R(2, 3.6), q = 7.5; s.egg([Math.cos(a) * q, Math.sin(a) * q, z], R, R * 1.25, [Math.cos(a), Math.sin(a), 0.3], { m: SAC, k: 1, glow: 0.7 }); }
  for (const da of [-0.55, 0.55]) { const a = Math.atan2(o[1], o[0]) + da, c = Math.cos(a), d = Math.sin(a), h = s.R(40, 50); s.tube([[c * 15, d * 15, -3, 3], [c * 13, d * 13, 7, 4.4], [c * 15, d * 15, 20, 3.8], [c * 20, d * 20, h * 0.75, 2.4], [c * 29, d * 29, h, 0.25]], { m: CHITIN, k: 2, seg: 4.6, amp: 0.24, keel: [c * 0.35, d * 0.35, 0], tip: 0.42, n: 12 }); } // two outward tusks
  roots(s, 8, 12, 2.6, 13, RESIN, { up: 15, k: 3 });
  s.top = cz + 24; return s; }

/* ---------- gate tusk: a pair of great bone tusks that lean over the gap ---------- */
function s25Gate(v) {
  const s = new Shape(790 + v), u = [[1, 0], [-1, 0], [0, 1], [0, -1]][v], o = [-u[1], u[0]], W = s25Frame(u, o);
  s.tube([W(-15, 0, 4, 9), W(-6, 0, 7, 10), W(2, 0, 6, 9), W(7, 0, 2, 6)], { m: RESIN, k: 5, seg: 7, amp: 0.1, n: 6 });
  s.tube([W(-15, 0, 16, 7), W(-6, 0, 19, 8), W(1, 0, 17, 6.5)], { m: RESIN, k: 5, seg: 6, amp: 0.12, n: 4 });
  const up = u[1] ? 1 : 0; // over a gap that runs up the screen the tusks stand taller and spread, or they would be seen end on
  const tusk = (b, H, r, lean, side, sg) => s.tube([W(-3, b * 1.35, -4, r * 1.35), W(-4, b * 1.3, H * 0.16, r * 1.3), W(-5, b * 1.25 + side * 2, H * 0.42, r * 1.1), W(0, b + side * 3.4, H * 0.7, r * 0.8), W(lean * 0.55, b * (up ? 1.6 : 1) + side * 2, H * 0.92, r * 0.46), W(lean, b * (up ? 1.9 : 0.6), H * 0.985, 0.25)], { m: CHITIN, k: 2.4, seg: sg, amp: 0.22, keel: [-u[0] * 0.4, -u[1] * 0.4, 0], tip: 0.3, n: 16 });
  tusk(up ? 7 : 5, up ? 86 : 78, 6, up ? 13 : 29, 1, 6.4); tusk(up ? -7 : -6, up ? 76 : 64, 5.2, up ? 10 : 24, -1, 5.6);
  tusk(12.5, 36, 3.1, 12, 1, 4.2); tusk(-13, 31, 2.9, 11, -1, 4);
  for (let k = 0; k < 6; k++) { const b = -9 + k * 3.7, z = k % 2 ? 6 : 14, R = s.R(3.2, 5); s.egg(W(5 + (k % 2 ? 2.4 : -1), b, z), R, R * 1.25, W(1, wob(s, 0.4), 0.7), { m: SAC, k: 1, glow: 0.95 }); } // lit from inside: this is where you walk in
  for (const h of [30, 44]) s.tube([W(-3, 6, h, 1.5), W(-2, 0, h - 5, 0.8), W(-3, -7, h - 1, 1.5)], { m: RESIN, k: 2, n: 6 });
  roots(s, 7, 11, 2.4, 12, RESIN, { up: 12, k: 3 });
  s.top = 94; return s; }

/* ---------- Burst-Pod Bed ---------- */
const S25_POD = Array.from({ length: 6 }, (_, k) => { const a = (k + 0.42) / 6 * TAU, d = [27, 25, 28, 26, 27, 25][k], z = [34, 43, 31, 38, 33, 46][k]; return { a, x: Math.cos(a) * d, y: Math.sin(a) * d * 0.94, z, r: [10.6, 9.4, 11, 9.8, 10.8, 9.2][k] }; });
function s25Pods(st) { // st: 0 alive, 1 / 2 firing (even / odd pods open), 3 dead
  const s = new Shape(820), dead = st === 3; if (dead) s.char = 0.85;
  for (let k = 0; k < 9; k++) { const a = (k + s.r() * 0.6) / 9 * TAU, l = s.R(32, 41), c = Math.cos(a), d = Math.sin(a); s.tube([[0, 0, 7, 9], [c * 13, d * 13, 7, 8.5], [c * 25, d * 25, 3, 6.5], [c * l, d * l, -2, 3]], { m: RESIN, k: 5, seg: 8, amp: 0.12, n: 5 }); }
  S25_POD.forEach((p, k) => { const c = Math.cos(p.a), d = Math.sin(p.a), ax = V.nrm([c * 0.5, d * 0.5, 1]), open = dead || (st === 1 && k % 2 === 0) || (st === 2 && k % 2 === 1), R = p.r, A = R * 1.4, z = dead ? p.z * [0.35, 0.5, 0.3, 0.42, 0.62, 0.36][k] : p.z, ctr = [p.x, p.y, z];
    const base = V.add(ctr, ax, -A * 0.9), sx = c * 12, sy = d * 12;
    s.tube([[sx, sy, 4, 4.6], [sx * 1.05 + wob(s, 1.5), sy * 1.05 + wob(s, 1.5), 5 + base[2] * 0.4, 3.3], [...base, 3.6]], { m: CHITIN, k: 2, seg: 4.4, amp: 0.24, n: 7 });
    if (!dead || k % 3 !== 1) {
      s.egg(ctr, R, A, ax, open ? { m: SAC, k: 0.7, shell: dead ? 0.6 : 0.8, cut: dead ? [0.1, 0, -0.25, 0.3, -0.1, 0.05][k] : 0.12, ribs: 0 } : { m: SAC, k: 0.7, glow: 0.95 });
      if (open && !dead) s.egg(V.add(ctr, ax, A * -0.22), R * 0.66, A * 0.56, ax, { m: SAC, k: 0.4, glow: 2.4 });
    }
    const t0 = Math.abs(ax[2]) > 0.98 ? [1, 0, 0] : V.nrm(V.crs(ax, [0, 0, 1])), t1 = V.crs(ax, t0), nS = 5;
    for (let q = 0; q < nS; q++) { const b = q / nS * TAU + k, e = t0.map((x, i) => x * Math.cos(b) + t1[i] * Math.sin(b)), sp = open ? 1.42 : 1.12, h = dead ? s.R(0.1, 0.6) : s.R(0.5, 0.85), at = (r, t) => V.add(V.add(ctr, e, R * r), ax, A * t); // sepals: they fold back when a pod opens
      s.tube([[...base, 2.2], [...at(0.86, -0.62), 2.1], [...at(1.08, -0.05), 1.7], [...at(sp, h), 0.95], [...at(open ? sp + 0.32 : 1.0, h + 0.42), 0.15]], { m: CHITIN, k: 1.3, seg: 3.2, amp: 0.24, keel: e.map(x => x * 0.3), tip: 0.55, n: 8 }); } });
  if (!dead) { // the feeler in the middle that listens for jets
    s.tube([[0, 0, 6, 6.5], [1, 1, 22, 4.4], [-1.5, 0, 42, 3.4], [0, 0, 57, 3.8]], { m: CHITIN, k: 2.4, seg: 5.4, amp: 0.24, n: 10 });
    s.egg([0, 0.5, 64], 6.6, 8.6, [0, 0.1, 1], { m: SAC, k: 0.8, glow: 1 });
    for (let q = 0; q < 5; q++) { const a = q / 5 * TAU + 0.3, c = Math.cos(a), d = Math.sin(a); s.tube([[c * 2, d * 2, 54, 2], [c * 7.6, d * 7.6, 60, 1.7], [c * 9.4, d * 9.4, 69, 1.1], [c * 7.5, d * 7.5, 78 - (d > 0.3 ? 5 : 0), 0.15]], { m: CHITIN, k: 1.4, seg: 3.4, amp: 0.22, tip: 0.5, n: 7 }); }
  } else { s.tube([[0, 0, 5, 6.5], [1, 1, 14, 4.8], [3, 2, 24, 3.4]], { m: CHITIN, k: 2, seg: 4.6, amp: 0.28, n: 5 }); s.tube([[8, 14, 11, 3.4], [18, 26, 7, 3.4], [30, 34, 4, 4]], { m: CHITIN, k: 1, seg: 4.6, amp: 0.28, n: 5 });
    for (let k = 0; k < 9; k++) { const a = s.r() * TAU, d = s.R(6, 40), R = s.R(1.8, 4); s.egg([Math.cos(a) * d, Math.sin(a) * d, R * 0.3 + Math.max(0, 9 - d * 0.25)], R, R * 0.8, [wob(s, 1), wob(s, 1), 1], { m: CHAR, k: 0.4 }); } }
  roots(s, 8, 34, 2.8, 14, RESIN, { up: 4, k: 3 });
  for (let k = 0; k < 6; k++) { const a = (k + 0.9) / 6 * TAU, d = s.R(15, 21), R = s.R(2.6, 4.2); s.egg([Math.cos(a) * d, Math.sin(a) * d, 13], R, R * 1.15, [Math.cos(a), Math.sin(a), 0.9], dead ? { m: SAC, k: 0.8, shell: 0.4, cut: 0.1 } : { m: SAC, k: 1, glow: 0.7 }); }
  s.top = dead ? 46 : 82; return s; }

/* ---------- Bile Mound ---------- */
const S25_VENT = { H: 44, lean: 13 };
function s25Mound(v) {
  const s = new Shape(860), dead = v === 12, a = v / 12 * TAU, H = dead ? 22 : S25_VENT.H; if (dead) s.char = 0.85;
  const h = s.H = { H, Rm: dead ? 17 : 9.5, wall: 4.2, Rb: 37, pw: dead ? 1.2 : 1.9, lx: dead ? 0 : Math.cos(a) * S25_VENT.lean, ly: dead ? 3 : Math.sin(a) * S25_VENT.lean + 2, front: dead ? 0.35 : 0.14, s1: 1.3, s2: 4.1, ring: 6.4, hot: dead ? 0 : 1, dead: dead ? 1 : 0 };
  // bile bladders bulging out of the flank
  const B = [[0.35, 12.5], [1.25, 10], [2.05, 13.2], [3.0, 10.8], [3.95, 12], [4.85, 10.4], [5.55, 11.4]];
  B.forEach(([b, R], k) => { const c = Math.cos(b), d = Math.sin(b), q = 25 + (k % 2) * 3, z = k % 2 ? 9 : 13; s.egg([c * q, d * q, z], R, R * 1.12, [c * 0.55, d * 0.55, 1], dead ? { m: SAC, k: 1.6, shell: 0.6, cut: [0.0, 0.2, -0.2, 0.1, 0.25, -0.1, 0.05][k], ribs: 0 } : { m: SAC, k: 1.6, glow: 0.9 });
    for (const e of [-0.28, 0.24]) { const g = b + e, cc = Math.cos(g), dd = Math.sin(g), f = q + R; s.tube([[cc * (f + 6), dd * (f + 6), -1.5, 1.6], [cc * f * 1.0, dd * f * 1.0, 3, 2.4], [cc * (q + R * 0.75), dd * (q + R * 0.75), z + R * 0.72, 1.9], [cc * (q - 4), dd * (q - 4), z + R * 1.05, 1.5], [cc * (q - 13), dd * (q - 13), z + R * 1.25, 0.9]], { m: e < 0 ? CHITIN : RESIN, k: 1.8, seg: e < 0 ? 3.8 : 0, amp: 0.22, n: 9 }); } }); // bands that hold them down
  if (!dead) { const nC = 7; for (let k = 0; k < nC; k++) { const b = (k + 0.3) / nC * TAU, tp = holeTop(h, b), c = Math.cos(b), d = Math.sin(b), p0 = holeAt(h, b, tp * 0.42), p1 = holeAt(h, b, tp * 0.8), hi = d > 0.3 ? 0.55 : 1; // teeth round the vent
      s.tube([[...p0, 2.2], [...V.add(p1, [c, d, 0], 1), 2.4], [p1[0] + c * 3.4, p1[1] + d * 3.4, tp + 4 * hi, 1.8], [p1[0] + c * 1.5, p1[1] + d * 1.5, tp + 12 * hi, 0.2]], { m: CHITIN, k: 1.8, seg: 3.8, amp: 0.22, keel: [c * 0.35, d * 0.35, 0], tip: 0.5, n: 9 }); }
    s.egg([h.lx * 0.62, h.ly * 0.62, H * 0.66], 8.2, 7, [0, 0, 1], { m: SAC, k: 0.3, glow: 2.4 }); } // the next gob, ready in the throat
  for (let k = 0; k < 8; k++) { const b = (k + s.r() * 0.7) / 8 * TAU, z = H * s.R(0.5, 0.85), r = s.R(1, 1.9); const p = holeAt(h, b, z), q = holeAt(h, b + 0.1, z * 0.45), g = holeAt(h, b + 0.18, 0), l = s.R(8, 16); s.tube([[...p, r * 0.7], [...q, r], [g[0], g[1], 0.8, r], [g[0] + Math.cos(b) * l, g[1] + Math.sin(b) * l, -0.5, r * 0.4]], { m: RESIN, k: 2, n: 8 }); }
  roots(s, 8, 37, 2.8, 13, RESIN, { up: 3, k: 3 });
  if (dead) for (let k = 0; k < 12; k++) { const b = s.r() * TAU, d = s.R(2, 44), R = s.R(2, 4.6); s.egg([Math.cos(b) * d, Math.sin(b) * d, R * 0.3 + Math.max(0, 3 - d * 0.1)], R, R * 0.8, [wob(s, 1), wob(s, 1), 1], { m: CHAR, k: 0.4 }); }
  s.top = H + 18; return s; }

Object.assign(GEN, { 'site25-wallx': s25WallX, 'site25-wally': s25WallY, 'site25-tower': s25Tower, 'site25-gate': s25Gate, 'site25-pods': s25Pods, 'site25-mound': s25Mound });
const S25_META = { pods: () => ({ pods: S25_POD.map(p => [p.x, p.y, p.z].map(q => +q.toFixed(1))) }), mound: () => ({ vent: [S25_VENT.lean, 0, S25_VENT.H] }), tower: () => ({ lamp: [0, 0, 79] }) };

/* trims every cell and packs them in rows; n, h, g are half size, so positions and sizes stay even */
window.bake = async o => {
  const only = (o.only || Object.keys(S25X).join(',')).split(','), ss = +(o.ss || 2), k = +(o.k || 1), pick = o.cells ? o.cells.split(',').map(Number) : null, save = !pick && k === 1 && !o.nosave;
  for (const nm of only) {
    const name = 'site25-' + nm, D = N25[name], t0 = performance.now(), ids = pick || Array.from({ length: D.n }, (_, i) => i), R = [];
    for (const v of ids) { const r = await bakeCell(name, v, ss, k); r.v = v; r.hm = r.h; r.c = canvas(r.body.w, r.body.h); putCell(r.c.getContext('2d'), r.body, 0, 0); r.gc = canvas(r.g.w, r.g.h); putCell(r.gc.getContext('2d'), r.g, 0, 0); R.push(r);
      const d = r.c.getContext('2d').getImageData(0, 0, r.c.width, r.c.height).data, W = r.c.width; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let i = 3, p = 0; i < d.length; i += 4, p++) if (d[i] > 3) { const x = p % W, y = (p / W) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      r.t = [x0 & ~1, y0 & ~1]; r.w = Math.min(W - r.t[0], (x1 - r.t[0] + 2) & ~1); r.h = Math.min(r.c.height - r.t[1], (y1 - r.t[1] + 2) & ~1); console.log(name, v, (performance.now() - t0) | 0, 'ms', JSON.stringify(r.meta), r.w, r.h); }
    // preview on ash grey with its shadow
    { const S = D.sh, u = D.px * k, W = Math.round(D.w * k), H = Math.round(D.h * k), pc = Math.min(4, R.length), pv = canvas(pc * W, Math.ceil(R.length / pc) * H), g = pv.getContext('2d'); g.fillStyle = '#6a6462'; g.fillRect(0, 0, pv.width, pv.height);
      R.forEach((r, j) => { const X = (j % pc) * W, Y = ((j / pc) | 0) * H; g.save(); g.beginPath(); g.rect(X, Y, W, H); g.clip(); g.drawImage(r.s, X + D.ax * k + S.x0 * u, Y + D.ay * k + S.y0 * u * T25.S, S.w * u, S.h * u * T25.S); g.drawImage(r.c, X, Y); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5; g.filter = 'blur(2px)'; g.drawImage(r.gc, X, Y, W, H); g.restore(); });
      await saveCanvas('_' + name + (pick ? '-' + pick.join('') : '') + '.png', pv); }
    if (!save) continue;
    const pack = (L, max) => { let x = 0, y = 0, rh = 0, W = 0; for (const q of L) { if (x + q.w > max && x) { x = 0; y += rh; rh = 0; } q.x = x; q.y = y; x += q.w + 2; rh = Math.max(rh, q.h + 2); W = Math.max(W, x); } return [W, y + rh]; };
    const [W, H] = pack(R, 2040), A = { c: canvas(W, H), n: canvas(W / 2, H / 2), h: canvas(W / 2, H / 2), g: canvas(W / 2, H / 2) }; { const g = A.g.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }
    for (const r of R) for (const [q, c, f] of [['c', r.c, 1], ['n', r.n, 0.5], ['h', r.hm, 0.5], ['g', r.gc, 0.5]]) A[q].getContext('2d').drawImage(c, r.t[0] * f, r.t[1] * f, r.w * f, r.h * f, r.x * f, r.y * f, r.w * f, r.h * f);
    const S = D.sh, sw = S.w * S.px, sh = S.h * S.px, sc = canvas(Math.min(R.length, 4) * sw, Math.ceil(R.length / 4) * sh), sg = sc.getContext('2d'), scells = R.map((r, j) => { const x = (j % 4) * sw, y = ((j / 4) | 0) * sh; sg.drawImage(r.s, x, y); return [x, y, sw, sh, -S.x0 * S.px, -S.y0 * S.px]; });
    const f = 'site25-' + nm; await saveCanvas(f + '.webp', A.c, 0.92); await saveCanvas(f + '-n.webp', A.n, 1); await saveCanvas(f + '-h.webp', A.h, 1); await saveCanvas(f + '-g.webp', A.g, 0.9); await saveCanvas(f + '-s.webp', sc, 0.85);
    await saveFile(f + '.json', { ppu: D.px, sppu: S.px, zmax: D.zs, w: W, h: H, meta: S25_META[nm] ? S25_META[nm]() : {}, cells: R.map(r => [r.x, r.y, r.w, r.h, D.ax - r.t[0], D.ay - r.t[1]]), scells, r: R.map(r => r.meta.r), top: R.map(r => r.meta.top) });
  }
};
