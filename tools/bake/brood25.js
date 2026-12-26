/* 2.5D baker for the Swarm's mission structures: the Belfry (w.roost), the spore tower (w.tower), the brood heart (w.heart) and the
   brood farm's eggs (w.clutch). Run: node tools/bake/scenery.mjs brood25 [only=belfry,tower,heart,eggs] prev=<dir>
     [ss=2] [cells=0,2] (only those cells, preview only) [k=0.5] (quick look) [nosave=1]
   then: node tools/bake/brood25-table.mjs (writes the layouts into js/07r-brood25.js).
   Same renderer, materials, camera and sun as the hives and the Brood Warren: scenery.mjs loads nests25.js first and this file only
   adds shapes and its own packing. Output: assets/painted/brood25-<name>.webp (lit colour), -n, -h (half size, lossless), -g (glow,
   half size), -s (ground shadow, straight down, not squashed), <name>.json with cells [x, y, w, h, ax, ay], scells, r, top, meta.
   Which cell is what:
     belfry 0-3 four spires (a map has one; which is picked by its place), 4 broken stump with the crown lying beside it.
     tower  0-2 alive, 3 and 4 dead.
     heart  0-3 the beat (0 at rest, 3 full), 4 burst.
     eggs   0-3 alive, 4 and 5 popped. Baked for e.r = 12. */
'use strict';
const B25X = {
  belfry: { n: 5, px: 5, zs: 210, box: [-88, 88, -78, 80, 206], sh: [-76, -140, 276, 224, 2] },
  tower:  { n: 5, px: 5, zs: 130, box: [-64, 64, -58, 60, 126], sh: [-60, -96, 204, 160, 2] },
  heart:  { n: 5, px: 5, zs: 110, box: [-96, 96, -90, 92, 104], sh: [-96, -112, 252, 208, 2] },
  eggs:   { n: 6, px: 6, zs: 60,  box: [-28, 28, -26, 27, 56],  sh: [-28, -36, 84, 66, 3] },
};
for (const k in B25X) { const D = B25X[k], [x0, x1, y0, y1, z] = D.box, ev = v => Math.ceil(v / 4) * 4;
  N25['brood25-' + k] = { n: D.n, cols: 1, px: D.px, w: ev((x1 - x0) * D.px), h: ev((y1 * T25.S - y0 * T25.S + z * T25.C) * D.px), ax: ev(-x0 * D.px), ay: ev((z * T25.C - y0 * T25.S) * D.px), zs: D.zs, sh: { x0: D.sh[0], y0: D.sh[1], w: D.sh[2], h: D.sh[3], px: D.sh[4] } }; }
const cs = Math.cos, sn = Math.sin, B25_META = {};
const b25Meta = (k, v, o) => { (B25_META[k] = B25_META[k] || [])[v] = JSON.parse(JSON.stringify(o, (q, x) => typeof x === 'number' ? +x.toFixed(1) : x)); };
/* rubble: angular char lumps and splinters of chitin in a ring d0..d1 */
function b25Rubble(s, n, d0, d1, r0, r1, sp) {
  for (let k = 0; k < n; k++) { const a = s.r() * TAU, d = s.R(d0, d1), R = s.R(r0, r1); s.egg([cs(a) * d, sn(a) * d, R * 0.3], R, R * s.R(0.6, 0.95), [wob(s, 1), wob(s, 1), 1], { m: CHAR, k: 0.4 }); }
  for (let k = 0; k < sp; k++) { const a = s.r() * TAU, d = s.R(d0, d1), b = s.r() * TAU, L = s.R(8, 17), x = cs(a) * d, y = sn(a) * d, q = s.R(1.6, 3); s.tube([[x, y, q * 0.6, q], [x + cs(b) * L * 0.5, y + sn(b) * L * 0.5, q * 1.1, q * 0.85], [x + cs(b) * L, y + sn(b) * L, 0.6, 0.3]], { m: CHITIN, k: 0.6, seg: 4, amp: 0.25, tip: 0.4, n: 5 }); } }
/* an open vent: a torn cup of membrane with the light behind it, a chitin lip and a bone hood */
function b25Vent(s, p, ax, R, hood) {
  const up = [0, 0, 1], t0 = V.nrm(V.crs(up, ax)), t1 = V.crs(ax, t0), at = (b, r, q) => V.add(V.add(V.add(p, t0, cs(b) * r), t1, sn(b) * r * 1.25), ax, q), loop = [];
  s.egg(p, R, R * 1.15, ax, { m: SAC, k: 0.8, shell: 0.7, cut: 0.1 }); s.egg(V.add(p, ax, -R * 0.2), R * 0.8, R * 0.62, ax, { m: SAC, k: 0.3, glow: 3 });
  for (let k = 0; k <= 8; k++) loop.push([...at(k / 8 * TAU, R * 1.12, R * 0.12), R * (0.26 + 0.07 * sn(k * 2.3))]); s.tube(loop, { m: RESIN, k: 1.4, n: 10 });
  for (let k = 0; k < hood; k++) { const b = Math.PI / 2 + (k - (hood - 1) / 2) * 1.5; s.tube([[...at(b, R * 1.0, -R * 0.5), R * 0.36], [...at(b, R * 1.5, R * 0.25), R * 0.3], [...at(b, R * 1.65, R * 1.05), R * 0.18], [...at(b, R * 1.35, R * 1.9), 0.15]], { m: CHITIN, k: 1.4, seg: R * 0.5, amp: 0.22, tip: 0.45, n: 7 }); }
}

/* ---------- Belfry: strands of chitin wound into a spire that opens into a bell of claws round a burning throat ---------- */
const BF = { H: 146, n: 7 };
const bfRad = t => 19 * Math.pow(1 - t, 1.5) + 6.8 + 1.8 * sn(t * 9.5) * (1 - t) + 9.5 * smooth(0.8, 1, t);
function b25Belfry(v) {
  if (v === 4) return b25BelfryDead();
  const s = new Shape(1300 + v * 17), H = BF.H, n = BF.n, dir = v % 2 ? -1 : 1, tw = dir * 2.7, ph = v * 0.9, bx = t => 7 * dir * sn(t * 3.4 + 0.2), by = t => 3 * sn(t * 4 + v), P = (a, r, t) => [bx(t) + cs(a) * r, by(t) + sn(a) * r, H * t];
  s.tube([0, 0.18, 0.36, 0.54, 0.7, 0.86].map(t => [bx(t), by(t), H * t - 3, bfRad(t) * 0.86]), { m: RESIN, k: 3.5, seg: 9, amp: 0.05, n: 13 });
  // the wound strands; every other one is thinner, so the twist reads from far off
  for (let k = 0; k < n; k++) { const a0 = ph + k / n * TAU, big = k % 2 ? 0.72 : 1.08, pts = []; for (let q = 0; q <= 9; q++) { const t = q / 9, a = a0 + tw * t, r = bfRad(t) * (1 + 0.05 * sn(q * 2.1 + k)); pts.push([...P(a, r, t).map((x, i) => i === 2 ? x - 4 : x), (6.9 - 3.5 * t) * big]); }
    s.tube(pts, { m: k % 2 ? RESIN : CHITIN, k: 2.4, seg: k % 2 ? 0 : 7.4, amp: 0.24, n: 20 }); }
  // the bell: long claws that flare out and hook up; the front ones stay low so the throat shows
  const nc = 8; for (let k = 0; k < nc; k++) { const a = ph + tw + (k + 0.5) / nc * TAU, c = cs(a), d = sn(a), low = d > 0.35 ? 0.55 : d > -0.1 ? 0.85 : 1.08, L = s.R(38, 46) * low, o = P(a, 0, 1), W = (r, z, q) => [o[0] + c * r + d * dir * (z * 0.10), o[1] + d * r - c * dir * (z * 0.10), H + z, q];
    s.tube([W(10, -26, 3), W(14.5, -9, 4.6), W(20, 2, 4.4), W(25.5, L * 0.34, 3.6), W(26, L * 0.68, 2.3), W(19.5, L, 0.2)], { m: CHITIN, k: 2, seg: 5, amp: 0.25, keel: [c * 0.35, d * 0.35, 0], tip: 0.5, n: 14 });
    const b = a + Math.PI / nc, e = cs(b), f = sn(b); s.tube([[o[0] + e * 11, o[1] + f * 11, H - 10, 2.6], [o[0] + e * 17, o[1] + f * 17, H - 1, 3], [o[0] + e * 19.5, o[1] + f * 19.5, H + 5, 2.4]], { m: RESIN, k: 2.6, n: 5 }); } // webbing at the root of the claws
  s.egg([bx(1), by(1) + 0.5, H + 1], 16, 15, [0, 0.16, 1], { m: SAC, k: 1.2, shell: 0.9, cut: 0.02, ribs: 0 }); s.egg([bx(1), by(1), H - 4], 13, 9, [0, 0.12, 1], { m: SAC, k: 0.3, glow: 3.2 });
  for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + v, c = cs(a), d = sn(a); s.tube([[bx(1) + c * 14, by(1) + d * 14, H - 1, 1.8], [bx(1) + c * 9.5, by(1) + d * 9.5, H + 4, 1.5], [bx(1) + c * 6, by(1) + d * 6, H + 13, 0.9], [bx(1) + c * 8, by(1) + d * 8, H + 20, 0.25]], { m: FLESH, k: 1.2, n: 5 }); } // tongues over the throat
  // rib spurs in rising pairs, smaller toward the crown
  for (let k = 0; k < 13; k++) { const t = 0.1 + k * 0.062, a = ph + k * 2.4 + 0.4, c = cs(a), d = sn(a), r = bfRad(t), L = (32 - 17 * t) * s.R(0.85, 1.15), q = 4.1 - 1.9 * t, z = H * t, X = bx(t), Y = by(t);
    s.tube([[X + c * (r - 2), Y + d * (r - 2), z - 7, q * 0.9], [X + c * (r + 4.5), Y + d * (r + 4.5), z - 3, q * 1.15], [X + c * (r + L * 0.62), Y + d * (r + L * 0.62), z + L * 0.22, q * 0.72], [X + c * (r + L * 0.86), Y + d * (r + L * 0.86), z + L * 0.72, q * 0.4], [X + c * (r + L * 0.8), Y + d * (r + L * 0.8), z + L * 1.2, 0.15]], { m: CHITIN, k: 2, seg: q * 1.35, amp: 0.25, keel: [0, 0, 0.35], tip: 0.42, n: 10 }); }
  // open vents up the sides the camera sees
  const vents = [[0.17, 1.15], [0.3, 2.45], [0.42, 0.75], [0.55, 1.75], [0.68, 1.1], [0.36, -0.15], [0.24, 3.4]].map(([t, a], k) => { a += wob(s, 0.22) + (v % 2 ? Math.PI - 2 * a : 0); const c = cs(a), d = sn(a), R = (8.8 - 5 * t) * s.R(0.92, 1.08), r = bfRad(t) + 4.4 - t * 2, ax = V.nrm([c, d, 0.35]), p = [bx(t) + c * r, by(t) + d * r, H * t]; b25Vent(s, p, ax, R, k < 5 ? 2 : 1); return V.add(p, ax, R); });
  // flying roots: they leave the trunk high up and arch down to the ground
  for (let k = 0; k < 7; k++) { const a = (k + 0.3 + s.r() * 0.35) / 7 * TAU + v, a1 = a + wob(s, 0.25), z = s.R(24, 40), f = s.R(37, 47), q = s.R(2.7, 4); s.tube([[cs(a) * 14, sn(a) * 14, z + 6, q * 0.8], [cs(a) * 25, sn(a) * 25, z, q], [cs(a1) * f * 0.86, sn(a1) * f * 0.86, z * 0.42, q * 1.1], [cs(a1) * f, sn(a1) * f, 2, q], [cs(a1) * (f + 14), sn(a1) * (f + 14), -1, q * 0.4]], { m: k % 3 ? RESIN : CHITIN, k: 3, seg: k % 3 ? 0 : 5, amp: 0.22, n: 11 }); }
  for (let k = 0; k < 7; k++) { const a = s.r() * TAU, z = s.R(6, 26), R = s.R(2.6, 5), q = bfRad(z / H) + 4; s.egg([bx(z / H) + cs(a) * q, by(z / H) + sn(a) * q, z], R, R * 1.2, [cs(a), sn(a), 0.4], { m: SAC, k: 1.2, glow: 0.6 }); }
  for (let k = 0; k < 6; k++) { const a = s.r() * TAU, t = s.R(0.45, 0.85), l = s.R(14, 30), r = bfRad(t) + 3, p = P(a, r, t), p2 = P(a, r + 2.5, t); s.tube([[...p, 1.3], [p2[0], p2[1], p[2] - l * 0.5, 0.7], [p2[0] + wob(s, 1.5), p2[1], p[2] - l, 1]], { m: RESIN, k: 1.2, n: 6 }); } // drips
  roots(s, 7, 27, 3.4, 22, RESIN, { up: 12, k: 3.4 });
  s.top = H + 50; b25Meta('belfry', v, { throat: [bx(1), by(1), H + 10], vents: vents.slice(0, 5) }); return s; }
function b25BelfryDead() {
  const s = new Shape(1390), n = 7, H = 146; s.char = 0.8; const snap = [0.42, 0.24, 0.36, 0.17, 0.2, 0.3, 0.47];
  s.tube([[0, 0, -3, 24], [2, 0, 12, 19], [3, 0, 24, 14], [3, 0, 31, 9]], { m: RESIN, k: 4, seg: 8, amp: 0.1, n: 6 });
  for (let k = 0; k < n; k++) { const a0 = k / n * TAU + 2.2, e = snap[k], big = k % 2 ? 0.8 : 1.1, pts = []; for (let q = 0; q <= 5; q++) { const t = e * q / 5, a = a0 + 2.7 * t, r = bfRad(t) * 0.98 + (q === 5 ? 2 : 0); pts.push([cs(a) * r, sn(a) * r, H * t - 4, (7.6 - 4 * t) * big * (q === 5 ? 0.8 : 1)]); } const p = pts[5];
    s.tube(pts, { m: k % 2 ? RESIN : CHITIN, k: 2.2, seg: k % 2 ? 0 : 7, amp: 0.28, n: 10 });
    for (let j = 0; j < 3; j++) { const b = s.r() * TAU; s.tube([[p[0] + cs(b) * 1.5, p[1] + sn(b) * 1.5, p[2] - 3, 2.4], [p[0] + cs(b) * 3, p[1] + sn(b) * 3, p[2] + s.R(3, 7), 1.5], [p[0] + cs(b) * s.R(2, 6), p[1] + sn(b) * s.R(2, 6), p[2] + s.R(9, 17), 0.15]], { m: j ? RESIN : CHITIN, k: 1.2, tip: 0.6, n: 4 }); } } // torn fibres
  s.egg([3, 4, 27], 12, 12, [0.2, 0.5, 1], { m: SAC, k: 1, shell: 0.8, cut: 0.0, ribs: 0 }); // a burst vent chamber
  // the crown, down on its side in the south-east: a short length of twisted trunk ending in the claws
  const fx = 0.86, fy = 0.51, sx = -fy, sy = fx, F = (d, w, z, q) => [14 + fx * d + sx * w, 14 + fy * d + sy * w, z, q];
  for (let k = 0; k < 5; k++) { const b = k / 5 * TAU; s.tube([0, 1, 2, 3].map(q => { const t = q / 3, e = b + t * 1.5, r = 6.4 + t * 2; return F(14 + t * 21, cs(e) * r, 8.6 + sn(e) * r, 4.4 - 0.5 * t); }), { m: k % 2 ? RESIN : CHITIN, k: 2, seg: k % 2 ? 0 : 5, amp: 0.25, n: 7 }); }
  for (let k = 0; k < 7; k++) { const b = k / 7 * TAU + 0.3, c = cs(b), d = sn(b), brk = k === 2 || k === 5 ? 0.55 : 1, z = q => Math.max(2.4, 9 + d * q); s.tube([F(34, c * 8, z(8), 3.8), F(40, c * 15, z(14), 3.7), F(40 + 11 * brk, c * 20, z(19), 2.8), F(40 + 25 * brk, c * 17, z(16), brk < 1 ? 1.6 : 0.2)], { m: CHITIN, k: 1.6, seg: 4.6, amp: 0.26, tip: 0.5, n: 9 }); }
  s.egg(F(39, 0, 9.5), 9.5, 8, [fx, fy, 0.2], { m: SAC, k: 0.8, shell: 0.6, cut: 0.05, ribs: 0 });
  for (let k = 0; k < 6; k++) { const a = (k + s.r() * 0.6) / 6 * TAU + 1, f = s.R(40, 52), q = s.R(2.8, 4), z = s.R(10, 22); s.tube([[cs(a) * 22, sn(a) * 22, z, q], [cs(a) * 32, sn(a) * 32, z * 0.7, q], [cs(a) * f, sn(a) * f, 1.6, q], [cs(a) * (f + 12), sn(a) * (f + 12), -1, q * 0.4]], { m: RESIN, k: 2.6, n: 8 }); }
  b25Rubble(s, 17, 30, 62, 2.2, 6, 7);
  roots(s, 6, 27, 3.4, 20, RESIN, { up: 10, k: 3 });
  s.top = 90; b25Meta('belfry', 4, {}); return s; }

/* ---------- spore tower: three stems wound together under one swollen head with open spouts ---------- */
function b25Tower(v) {
  if (v > 2) return b25TowerDead(v - 3);
  const s = new Shape(1420 + v * 13), hx = [7, -8, 3][v], hy = [3, 2, 5][v], hz = [87, 92, 84][v], R = [18.5, 17.5, 19.5][v]; s.dark = 0.45; const tw = [2.2, -2.4, 1.8][v];
  for (let k = 0; k < 3; k++) { const a0 = k / 3 * TAU + v + 0.5, pts = [[cs(a0) * 29, sn(a0) * 29, -2, 3.2]]; for (let q = 0; q <= 5; q++) { const t = q / 5, a = a0 + tw * t, r = 18 * Math.pow(1 - t, 2) + 4.6; pts.push([hx * t * t + cs(a) * r, hy * t * t + sn(a) * r, 3 + (hz - 17) * t, 6.4 - 2.6 * t]); } s.tube(pts, { m: CHITIN, k: 2.4, seg: 6, amp: 0.25, keel: [cs(a0) * 0.2, sn(a0) * 0.2, 0], n: 17 }); }
  for (let k = 0; k < 4; k++) { const a0 = k / 4 * TAU + v, pts = []; for (let q = 0; q <= 5; q++) { const t = q / 5, a = a0 - tw * 0.8 * t, r = 16 * Math.pow(1 - t, 2) + 5.6; pts.push([hx * t * t + cs(a) * r, hy * t * t + sn(a) * r, (hz - 14) * t, 2.3]); } s.tube(pts, { m: RESIN, k: 2, n: 12 }); } // sinews the other way round
  // the head: a taut sac in a cup of ribs
  const c = [hx, hy, hz], ax = V.nrm([hx * 0.02, 0.1, 1]); s.egg(c, R, R * 1.06, ax, { m: SAC, k: 1.2, glow: 0.95 });
  for (let k = 0; k < 4; k++) { const a = k * 1.62 + v * 2 + 0.8, q = R * 0.72, r = R * s.R(0.42, 0.55); s.egg([hx + cs(a) * q, hy + sn(a) * q, hz - R * s.R(0.35, 0.6)], r, r * 1.15, [cs(a), sn(a), -0.2], { m: SAC, k: 2.2, glow: 0.8 }); } // swellings under it
  const nr = 9; for (let k = 0; k < nr; k++) { const a = (k + 0.5) / nr * TAU + v, e = cs(a), f = sn(a), h = f > 0.4 ? 0.5 : s.R(0.85, 1.15), w = R + 1.2; s.tube([[hx + e * 5, hy + f * 5, hz - R * 1.4, 3], [hx + e * w * 0.72, hy + f * w * 0.72, hz - R * 0.86, 3.3], [hx + e * w * 1.04, hy + f * w * 1.04, hz - R * 0.1, 2.7], [hx + e * (w + 3), hy + f * (w + 3), hz + R * 0.5 * h, 1.9], [hx + e * (w + 7), hy + f * (w + 7), hz + R * 0.95 * h, 0.15]], { m: CHITIN, k: 1.8, seg: 4.2, amp: 0.25, keel: [e * 0.35, f * 0.35, 0], tip: 0.5, n: 12 }); }
  // spouts on top, open and lit from inside
  const S = [[0, 0.1, 6, 15], [0.9, 0.72, 4.6, 9], [2.2, 0.78, 5, 10], [3.7, 0.76, 4.4, 12], [5.2, 0.72, 4.8, 11]].map(([a, k, q, l], i) => { a += v * 1.1; const d = V.nrm([cs(a) * k, sn(a) * k, 0.8]), b = V.add(c, d, R * 0.92), e = V.add(c, d, R + l), m = V.add(V.add(c, d, R + l * 0.45), [cs(a + 1.5), sn(a + 1.5), 0], 1.2); s.tube([[...b, q * 1.15], [...m, q * 0.72], [...V.add(c, d, R + l * 0.8), q * 0.8]], { m: FLESH, k: 3.4, seg: 3.2, amp: 0.16, n: 6 }); s.egg(e, q, q * 0.95, d, { m: SAC, k: 1, shell: 0.6, cut: 0.05, ribs: 0 }); s.egg(V.add(e, d, -q * 0.12), q * 0.78, q * 0.55, d, { m: SAC, k: 0.3, glow: 3.2 }); return V.add(e, d, q * 0.5); });
  for (let k = 0; k < 11; k++) { const a = s.r() * TAU, q = R * s.R(0.5, 0.95), l = s.R(14, 34), x = hx + cs(a) * q, y = hy + sn(a) * q, z = hz - R * 0.75; s.tube([[x * 0.9 + hx * 0.1, y * 0.9 + hy * 0.1, z + 3, 1.5], [x, y, z - l * 0.5, 0.75], [x + wob(s, 3), y + wob(s, 3), z - l, 1.15]], { m: RESIN, k: 1.3, n: 7 }); } // hanging gills
  for (let k = 0; k < 6; k++) { const a = s.r() * TAU, z = s.R(3, 26), q = 17 * Math.pow(1 - z / hz, 2) + 7.5, r = s.R(2.4, 4.4); s.egg([cs(a) * q, sn(a) * q, z], r, r * 1.2, [cs(a), sn(a), 0.5], { m: SAC, k: 1.2, glow: 0.6 }); }
  roots(s, 8, 21, 2.7, 19, RESIN, { up: 9, k: 3 });
  s.top = hz + R + 24; b25Meta('tower', v, { head: c, spouts: S, r: R }); return s; }
function b25TowerDead(v) {
  const s = new Shape(1470 + v * 7); s.char = 0.8; const sg = v ? -1 : 1;
  for (let k = 0; k < 3; k++) { const a0 = k / 3 * TAU + 0.5 + v, e = [0.5, 0.33, 0.4][k], pts = [[cs(a0) * 29, sn(a0) * 29, -2, 3.2]]; for (let q = 0; q <= 4; q++) { const t = e * q / 4, a = a0 + 2.2 * sg * t, r = 21 * Math.pow(1 - t, 1.7) + 5.6; pts.push([cs(a) * r, sn(a) * r, 3 + 62 * t, 7.2 - 2.4 * t]); } s.tube(pts, { m: CHITIN, k: 2.2, seg: 6, amp: 0.28, n: 10 }); const p = pts[5];
    for (let j = 0; j < 4; j++) { const b = j * 1.6 + k; s.tube([[p[0] + cs(b) * 2, p[1] + sn(b) * 2, p[2] - 3, 2], [p[0] + cs(b) * 3, p[1] + sn(b) * 3, p[2] + 4, 1.3], [p[0] + cs(b) * s.R(3, 7), p[1] + sn(b) * s.R(3, 7), p[2] + s.R(7, 14), 0.15]], { m: RESIN, k: 1.1, n: 4 }); } }
  // the head, split open where it fell
  const x = 25 * sg, y = 13, R = 19; s.egg([x, y, 9], R, R * 0.92, [0.25 * sg, 0.35, 1], { m: SAC, k: 1, shell: 0.7, cut: 0.02, ribs: 0 });
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, e = cs(a), f = sn(a), q = s.R(0.6, 1.1); s.tube([[x + e * 12, y + f * 12, 1, 2.8], [x + e * 20.5, y + f * 20.5, 7, 2.7], [x + e * 23.5, y + f * 23.5, 7 + 9 * q, 1.7], [x + e * 25, y + f * 25, 7 + 18 * q * (f > 0.4 ? 0.6 : 1), 0.15]], { m: CHITIN, k: 1.6, seg: 4, amp: 0.26, tip: 0.5, n: 8 }); }
  for (let k = 0; k < 6; k++) { const a = s.r() * TAU, d = s.R(2, 10), r = s.R(2.5, 5); s.egg([x + cs(a) * d, y + sn(a) * d, 5], r, r * 0.8, [wob(s, 1), wob(s, 1), 1], { m: CHAR, k: 0.6 }); }
  b25Rubble(s, 12, 24, 47, 1.8, 4.4, 5); roots(s, 8, 25, 3, 18, RESIN, { up: 8, k: 2.6 });
  s.top = 62; b25Meta('tower', v + 3, {}); return s; }

/* ---------- brood heart: straps of muscle round a burning core, hung in a cage of ribs ---------- */
const HT = { c: [0, 2, 43], R: 28, A: 33 };
function b25Cage(s, dead) {
  for (const sd of [1, -1]) [[0.62, 58, 42, 12], [1.25, 86, 47, 25], [1.95, 100, 46, 34], [2.7, 96, 42, 30]].forEach(([o, H, w, hook], k) => { const a = Math.PI / 2 - sd * (o + wob(s, 0.05)), c = cs(a), d = sn(a), q = [4.4, 5.9, 6.4, 5.8][k], br = dead && (k + (sd > 0 ? 1 : 0)) % 2 === 0, tw = wob(s, 3);
    const P = [[c * (w + 9), d * (w + 9), -4, q * 1.25], [c * (w + 7), d * (w + 7), H * 0.16, q * 1.2], [c * (w + 8), d * (w + 8), H * 0.42, q], [c * (w + 1), d * (w + 1), H * 0.68, q * 0.8], [c * (w - hook * 0.55) + tw, d * (w - hook * 0.55), H * 0.9, q * 0.5], [c * (w - hook) + tw, d * (w - hook), H * (k ? 0.97 : 1), 0.25]];
    s.tube(br ? P.slice(0, 3).concat([[c * (w + 5), d * (w + 5), H * 0.52, q * 0.85]]) : P, { m: CHITIN, k: 2.4, seg: q * 1.25, amp: 0.25, keel: [c * 0.4, d * 0.4, 0], tip: br ? 0 : 0.55, n: br ? 9 : 17 });
    if (!br && k) for (let j = 0; j < 2; j++) { const p = P[2 + j], z = p[2] + 4; s.tube([[p[0], p[1], z - 3, q * 0.55], [p[0] + c * 8, p[1] + d * 8, z + 2, q * 0.42], [p[0] + c * 11, p[1] + d * 11, z + 11, 0.15]], { m: CHITIN, k: 1.6, seg: 3, amp: 0.22, tip: 0.35, n: 6 }); } }); }
function b25Heart(v) {
  if (v === 4) return b25HeartDead();
  const s = new Shape(1500), b = v / 3, g = 1 + 0.12 * b, C = HT.c, R = HT.R * g, A = HT.A * (1 + 0.06 * b); s.maw = 1; s.dark = 0.6;
  b25Cage(s, 0);
  s.egg(C, R * 0.93, A * 0.93, [0.12, 0.1, 1], { m: SAC, k: 0.6, glow: 3 + 0.35 * b });
  // muscle: straps that run from the foot over the crown, bulging in the middle; the core burns in the seams between them
  const at = (lo, la, k) => [C[0] + cs(lo) * cs(la) * R * k + sn(la) * 4, C[1] + sn(lo) * cs(la) * R * k, C[2] + sn(la) * A * k], n = 8;
  for (let k = 0; k < n; k++) { const lo = (k + 0.5 * (k % 2) * 0.4) / n * TAU + 0.35, q = [6.8, 4.9, 7.4, 5.2, 7, 4.8, 6.4, 5.6][k], pts = []; for (let j = 0; j <= 7; j++) { const la = -1.35 + j / 7 * 2.62, t = j / 7; pts.push([...at(lo + 1.05 * (t - 0.4) + 0.12 * sn(j * 1.7 + k), la, 0.93), q * (0.45 + 0.62 * sn(Math.PI * clamp(t, 0.06, 0.94))) * (1 + 0.04 * b)]); } s.tube(pts, { m: FLESH, k: 1.5, keel: [0, 0.12, 0.2], n: 13 }); }
  // two chambers swell out of it at the lower front and the upper left
  for (const [lo, la, r, gl] of [[1.05, -0.35, 13, 1], [2.75, 0.35, 11, 0.9], [0.1, 0.25, 9.5, 0.9]]) { const p = at(lo, la, 0.86), d = V.nrm(V.sub(p, C)), q = r * (1 + 0.13 * b); s.egg(p, q, q * 1.12, V.add(d, [0, 0, 0.5]), { m: SAC, k: 2.6, glow: gl + 0.5 * b }); for (const e of [-0.6, 0.6]) { const u = V.nrm(V.crs(d, [0, 0, 1])), z = (t, l) => V.add(V.add(V.add(p, d, cs(t) * q * 0.99), [0, 0, 1], sn(t) * q * 1.08), u, l * q); s.tube([[...z(-1.7, e), 2], [...z(-0.7, e * 0.8), 1.8], [...z(0.3, e * 0.8), 1.8], [...z(1.5, e), 2.2]], { m: FLESH, k: 1.6, n: 7 }); } }
  // great vessels: out of the crown, over the cage and down into the ground
  for (const [lo, f, q, z] of [[3.7, 62, 6.4, 88], [5.6, 60, 5.6, 82], [0.15, 66, 5, 74], [3.05, 66, 4.6, 72]]) { const c = cs(lo), d = sn(lo), top = at(lo, 1.1, 0.9); s.tube([[...top, q * 1.15], [C[0] + c * 17, C[1] + d * 17, z * (1 + 0.015 * b), q], [c * f * 0.66, d * f * 0.66, z * 0.84, q * 0.92], [c * f * 0.95, d * f * 0.95, z * 0.4, q * 0.95], [c * f, d * f, 3, q * 1.1], [c * (f + 13), d * (f + 13), -2, q * 0.6]], { m: FLESH, k: 2.8, seg: q * 2.6, amp: 0.07, n: 17 }); }
  for (let k = 0; k < 3; k++) { const a = [4.6, 1.2, 2.9][k], h = [18, 12, 13][k], q = [5.4, 4.2, 4.4][k], p = at(a, 1.15, 0.95), d = V.nrm([cs(a) * 0.55, sn(a) * 0.55, 1]), e = V.add(p, d, h); s.tube([[...p, q * 1.2], [...V.add(p, d, h * 0.55), q * 0.85], [...V.add(p, d, h * 0.85), q * 0.95]], { m: FLESH, k: 3, seg: 2.8, amp: 0.13, n: 6 }); s.egg(e, q * 1.1, q, d, { m: SAC, k: 1, shell: 0.6, cut: 0.05, ribs: 0 }); s.egg(V.add(e, d, -q * 0.3), q * 0.7, q * 0.5, d, { m: SAC, k: 0.3, glow: 3 + 0.4 * b }); } // open stumps on the crown
  // cords that hang it in the cage, and the root plate
  for (let k = 0; k < 9; k++) { const a = Math.PI / 2 + (k - 4) * 0.62 + 0.1, c = cs(a), d = sn(a), z = [22, 56, 34, 24, 18, 26, 38, 60, 30][k]; if (Math.abs(k - 4) < 1) continue; const p = at(a, (z - C[2]) / A * 0.9, 0.95); s.tube([[...p, 2.6], [c * 38, d * 38, z - 2, 1.3], [c * 50, d * 50, z + 5, 2.3]], { m: RESIN, k: 2.4, n: 7 }); }
  s.tube([[0, 0, -3, 26], [0, 1, 7, 21], [0, 2, 17, 14]], { m: RESIN, k: 5, seg: 7, amp: 0.08, n: 5 });
  roots(s, 9, 40, 4.4, 30, RESIN, { up: 13, k: 4 });
  s.top = 102; b25Meta('heart', v, { c: C, vessels: [[0, 0, 88]] }); return s; }
function b25HeartDead() {
  const s = new Shape(1500); s.char = 0.66; s.maw = 1; s.dark = 0.5; b25Cage(s, 1); const C = [0, 3, 24], R = 31;
  s.egg(C, R, 27, [0.1, 0.42, 1], { m: SAC, k: 1.4, shell: 1.1, cut: 0.0, ribs: 0 });
  for (let k = 0; k < 11; k++) { const a = k / 11 * TAU + 0.2, c = cs(a), d = sn(a), h = d > 0.4 ? s.R(15, 22) : s.R(28, 47), o = s.R(8, 17), q = s.R(3.6, 6); s.tube([[c * 16, d * 16 + 2, 2, q], [c * 30.5, d * 30.5 + 3, 11, q * 1.05], [c * 33, d * 33 + 3, h * 0.72, q * 0.8], [c * (33 + o * 0.7), d * (33 + o * 0.7) + 3, h, q * 0.5], [c * (33 + o * 1.3), d * (33 + o * 1.3) + 3, h * 0.82, 0.4]], { m: FLESH, k: 1.8, seg: 0, n: 11 }); } // straps peeled outward
  for (let k = 0; k < 9; k++) { const a = s.r() * TAU, d = s.R(0, 17), r = s.R(4, 8); s.egg([cs(a) * d, 4 + sn(a) * d, 7], r, r * 0.8, [wob(s, 1), wob(s, 1), 1], { m: CHAR, k: 1 }); }
  for (const [lo, f, q] of [[3.7, 62, 6], [5.6, 60, 5.2], [0.15, 66, 4.8]]) { const c = cs(lo), d = sn(lo); s.tube([[c * 47, d * 47, 24, q * 0.75], [c * f * 0.9, d * f * 0.9, 17, q], [c * f, d * f, 3, q * 1.1], [c * (f + 13), d * (f + 13), -2, q * 0.6]], { m: FLESH, k: 2.4, seg: q * 1.1, amp: 0.12, n: 9 }); }
  b25Rubble(s, 9, 40, 78, 2.4, 5.6, 6); roots(s, 9, 40, 4.4, 28, RESIN, { up: 9, k: 4 });
  s.top = 100; b25Meta('heart', 4, {}); return s; }

/* ---------- brood farm eggs: tall leathery eggs in a claw of roots, a seam of light at the top ---------- */
function b25Egg(v) {
  const dead = v > 3, i = dead ? v - 4 : v, s = new Shape((dead ? 1580 : 1540) + i * 5), R = [11.2, 10.2, 12, 10.6, 11.2, 10.4][v], A = R * [1.85, 2.1, 1.65, 1.95, 1.8, 1.9][v], tx = [0.1, -0.14, 0.05, -0.07, 0.08, -0.12][v], ax = V.nrm([tx, 0.1, 1]); s.dark = 0.45; if (dead) s.char = 0.3;
  const c = [0, 0, A * 0.86 + 1], u = V.nrm(V.crs(ax, [0, 1, 0])), w = V.crs(ax, u), nr = 3 + (i === 1 || i === 3 ? 1 : 0), cut = [-0.05, -0.25][i];
  const on = (b, t, k) => { const r = R * (1 - 0.16 * t) * Math.sqrt(Math.max(0, 1 - t * t)) * (k || 1); return V.add(V.add(V.add(c, u, cs(b) * r), w, sn(b) * r), ax, A * t); }; // a point on the skin
  s.egg(c, R, A, ax, dead ? { m: SAC, k: 0.8, shell: 0.6, cut, ribs: 0 } : { m: SAC, k: 0.8, glow: 1.15 });
  // seams that run from the foot to a little crown and close it like a husk
  for (let k = 0; k < nr; k++) { const b = k / nr * TAU + 0.5 + v * 0.7, tw = 0.5, T = dead ? [-0.75, -0.4, -0.1, cut + 0.1] : [-0.75, -0.35, 0.1, 0.5, 0.82, 0.97], pts = T.map((t, j) => [...on(b + tw * t, t, 1.0), 1.75 - 0.13 * j]);
    if (dead) { const p = pts[3], o = V.nrm([p[0] - c[0], p[1] - c[1], 0]), f = o[1] > 0.3 ? 0.6 : 1; pts.push([p[0] + o[0] * 5, p[1] + o[1] * 5, p[2] + 4 * f, 1.3], [p[0] + o[0] * 11, p[1] + o[1] * 11, p[2] + 4 * f, 0.9], [p[0] + o[0] * 14, p[1] + o[1] * 14, p[2] - 2 * f, 0.2]); }
    else { const p = pts[5]; pts.push([p[0] + (p[0] - c[0]) * 0.25, p[1] + (p[1] - c[1]) * 0.3, p[2] + 6.5, 0.15]); }
    s.tube(pts, { m: CHITIN, k: 1.2, seg: 3, amp: 0.2, tip: 0.72, n: 14 }); }
  if (dead) s.egg([0, 1, A * 0.34], R * 0.84, R * 0.4, [0.1, 0.1, 1], { m: SAC, k: 0.5, glow: 0.25 }); // what is left in it
  const n = 5; for (let k = 0; k < n; k++) { const a = (k + s.r() * 0.45) / n * TAU + v, e = cs(a), f = sn(a), z = A * (f > 0.4 ? s.R(0.3, 0.45) : s.R(0.5, 0.85)), q = s.R(1.3, 1.9); s.tube([[e * R * 1.85, f * R * 1.85, -1, q * 0.5], [e * R * 1.35, f * R * 1.35, 1.2, q * 1.1], [e * R * 1.07, f * R * 1.07, z * 0.5, q], [e * R * 1.03, f * R * 1.03, z, q * 0.45]], { m: RESIN, k: 1.8, n: 8 }); }
  roots(s, 6, R * 1.1, 1.5, R * 0.75, RESIN, { up: 3, k: 2 });
  for (let k = 0; k < 2; k++) { const a = s.r() * TAU, d = R * s.R(1.15, 1.5), r = s.R(2.8, 3.8); s.egg([cs(a) * d, sn(a) * d, r * 0.5], r, r * (dead ? 0.5 : 1.1), [cs(a) * 0.3, sn(a) * 0.3, 1], { m: SAC, k: 1.2, glow: dead ? 0 : 0.8 }); }
  s.top = A * 1.9 + 11; b25Meta('eggs', v, { top: [tx * A, 2, A * 1.86] }); return s; }
Object.assign(GEN, { 'brood25-belfry': b25Belfry, 'brood25-tower': b25Tower, 'brood25-heart': b25Heart, 'brood25-eggs': b25Egg });

/* trims every cell and packs them in rows; n, h, g are half size, so positions and sizes stay even */
window.bake = async o => {
  const only = (o.only || Object.keys(B25X).join(',')).split(','), ss = +(o.ss || 2), k = +(o.k || 1), pick = o.cells ? o.cells.split(',').map(Number) : null, save = !pick && k === 1 && !o.nosave;
  for (const nm of only) {
    const name = 'brood25-' + nm, D = N25[name], t0 = performance.now(), ids = pick || Array.from({ length: D.n }, (_, i) => i), R = [];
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
    const f = 'brood25-' + nm; await saveCanvas(f + '.webp', A.c, 0.92); await saveCanvas(f + '-n.webp', A.n, 1); await saveCanvas(f + '-h.webp', A.h, 1); await saveCanvas(f + '-g.webp', A.g, 0.9); await saveCanvas(f + '-s.webp', sc, 0.85);
    await saveFile(f + '.json', { ppu: D.px, sppu: S.px, zmax: D.zs, w: W, h: H, meta: B25_META[nm], cells: R.map(r => [r.x, r.y, r.w, r.h, D.ax - r.t[0], D.ay - r.t[1]]), scells, r: R.map(r => r.meta.r), top: R.map(r => r.meta.top) });
  }
};
