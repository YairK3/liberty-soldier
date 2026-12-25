/* 2.5D mission structures (prefix obj-): uplink terminal and its dish, Warden relay, rotor and core, listening post, evacuation
   shelter, doors and console, lifter pad and lifter, colonists, Sunder charge. Fixed things face the camera (+y = south = front);
   turning things face +x. Frames and pivots are in each spec's meta. */
'use strict';
(() => {
/* a clip plane with a negative offset used to compile to `a--b`: keep the two signs apart */
if (!window.__p25neg) { window.__p25neg = 1; const f = window.p25primDist; window.p25primDist = p => f(p).replace(/--/g, '- -'); }
const HP = Math.PI / 2, D = Math.PI / 180;
mat25('obDeck', { col: '#5d6264', rough: 0.6, metal: 0.25, det: 'paint', wear: 0.8 });
mat25('obDeckD', { col: '#3a3f42', rough: 0.65, metal: 0.3, det: 'paint', wear: 0.8 });
mat25('obGrey', { col: '#8f948f', rough: 0.5, metal: 0.1, det: 'paint', wear: 0.8 });
mat25('obCon', { col: '#8d877a', rough: 0.95, det: 'concrete', wear: 0.6 });
mat25('obConD', { col: '#6a655b', rough: 0.95, det: 'concrete', wear: 0.6 });
mat25('obPad', { col: '#55585a', rough: 0.92, det: 'concrete', wear: 0.4 });
mat25('obLine', { col: '#d8ae35', rough: 0.75, det: 'paint', wear: 0.9 });
mat25('obLineW', { col: '#a9a69a', rough: 0.75, det: 'paint', wear: 0.9 });
mat25('obBag', { col: '#86754f', rough: 0.97, det: 'cloth', wear: 0.1, grime: 0.9 });
mat25('obDish', { col: '#a7a9a2', rough: 0.42, metal: 0.05, det: 'paint', wear: 0.6 });
mat25('obHull', { col: '#a3a299', rough: 0.45, metal: 0.05, det: 'plate', wear: 0.7 });
mat25('obBand', { col: '#b5442a', rough: 0.5, det: 'plate', wear: 0.8 });
mat25('obStone', { col: '#6b6252', rough: 0.85, metal: 0.05, det: 'concrete', wear: 0.9, grime: 0.9 });
mat25('obStoneD', { col: '#453f36', rough: 0.8, metal: 0.05, det: 'concrete', wear: 0.7, grime: 0.9 });
mat25('obBronze', { col: '#8a6a3a', rough: 0.4, metal: 0.8, det: 'metal', wear: 0.9, grime: 0.9 });
mat25('obInk', { col: '#14171b', rough: 0.25, metal: 0.6, det: 'metal', wear: 0.3 });
mat25('obCore', { col: '#0c3a30', rough: 0.15, det: 'none', wear: 0, emis: [0.16, 0.95, 0.68] });
mat25('obCoreHot', { col: '#5ac0a0', rough: 0.15, det: 'none', wear: 0, emis: [0.7, 1.5, 1.2] });
mat25('obWarm', { col: '#4a3a1c', rough: 0.6, det: 'none', wear: 0, emis: [0.85, 0.6, 0.3] });
mat25('obOff', { col: '#4a1512', rough: 0.25, det: 'glass', wear: 0 });
mat25('obOffA', { col: '#5a4312', rough: 0.25, det: 'glass', wear: 0 });
mat25('obFlame', { col: '#5a3010', rough: 0.4, det: 'none', wear: 0, emis: [1.5, 0.75, 0.25] });
mat25('obSuit', { col: '#c86b2a', rough: 0.9, det: 'leather', wear: 0, grime: 0.7, trim: 1 });
mat25('obSkin', { col: '#b98360', rough: 0.6, det: 'leather', wear: 0, bump: 0.4 });
mat25('obHair', { col: '#37261a', rough: 0.8, det: 'cloth', wear: 0 });
mat25('obHose', { col: '#7e2f1f', rough: 0.7, det: 'rubber', wear: 0.1 });
mat25('obBundle', { col: '#6b5234', rough: 0.95, det: 'cloth', wear: 0.1 });
mat25('obRefl', { col: '#d9d9c4', rough: 0.5, det: 'cloth', wear: 0 });
// glyph and screen states: [waiting, running, done]
mat25('obGl0', { col: '#17343c', rough: 0.35, det: 'none', wear: 0, emis: [0.012, 0.05, 0.06] });
mat25('obGl1', { col: '#0d3348', rough: 0.3, det: 'none', wear: 0, emis: [0.06, 0.4, 0.75] });
mat25('obGl2', { col: '#123a22', rough: 0.3, det: 'none', wear: 0, emis: [0.08, 0.62, 0.24] });
mat25('obScr0', { col: '#3a2a06', rough: 0.2, det: 'none', wear: 0, emis: [0.36, 0.21, 0.03] });
mat25('obScr1', { col: '#082a3a', rough: 0.2, det: 'none', wear: 0, emis: [0.03, 0.18, 0.34] });
mat25('obScr2', { col: '#08301a', rough: 0.2, det: 'none', wear: 0, emis: [0.03, 0.26, 0.09] });
mat25('obTxt0', { col: '#6a5010', rough: 0.2, det: 'none', wear: 0, emis: [1.1, 0.7, 0.16] });
mat25('obTxt1', { col: '#20506a', rough: 0.2, det: 'none', wear: 0, emis: [0.3, 0.75, 1.05] });
mat25('obTxt2', { col: '#206a3a', rough: 0.2, det: 'none', wear: 0, emis: [0.25, 1.0, 0.42] });

/* ---------- helpers ---------- */
const at = (M, pos, rot, fn) => M.frame([0, 0, 0], rot, fn, pos);
/* box chamfered on all four vertical edges by c (an octagon when c is large) */
function cham(M, c, h, k, o = {}, rd = 0.6) { const q = Math.SQRT1_2, d = (h[0] + h[1] - k) * q; return M.box(c, h, rd, Object.assign({ clip: [[q, q, 0, d], [q, -q, 0, d], [-q, q, 0, d], [-q, -q, 0, d]] }, o)); }
/* hazard strip in the local xz plane facing +y: half length L, half height h, n black slashes */
function haz(M, pos, rot, L, h, n, o = {}) { at(M, pos, rot, () => { M.box([0, 0, 0], [L, 0.35, h], 0.15, { m: 'hazard', ...o }); const b = 38 * D, sb = Math.sin(b), cb = Math.cos(b), st = 2 * L / n;
  for (let i = 0; i < n; i++) M.box([-L + st * (i + 0.5), 0.1, 0], [st * 0.23, 0.42, h * 2.2], 0.05, { m: 'black', rot: [0, 38, 0], clip: [[-sb, 0, cb, h * 0.98], [sb, 0, -cb, h * 0.98], [cb, 0, sb, L - Math.abs(-L + st * (i + 0.5))], [-cb, 0, -sb, L - Math.abs(-L + st * (i + 0.5))]], ...o }); }); }
/* a screen in the local xz plane facing +y with a bezel and a few lines of read-out */
function scr(M, pos, rot, w, h, s, seed = 1) { at(M, pos, rot, () => { M.box([0, -0.6, 0], [w + 1.1, 1.2, h + 1.1], 0.5, { m: 'black' }); M.box([0, 0.3, 0], [w, 0.5, h], 0.2, { m: 'obScr' + s });
  const n = Math.max(2, Math.round(h / 1.1)); for (let i = 0; i < n; i++) { const l = w * (0.35 + 0.5 * ((i * 37 + seed * 53) % 17) / 17); M.box([-w * 0.86 + l * 0.75, 0.75, h * 0.72 - i * h * 1.45 / Math.max(1, n - 1)], [l * 0.75, 0.15, h * 0.09], 0, { m: 'obTxt' + s }); }
  M.box([w * 0.62, 0.75, -h * 0.1], [w * 0.2, 0.15, h * 0.45], 0, { m: 'obTxt' + s }); }); }
/* louvre: recess plus slats, local xz plane facing +y */
function vent(M, pos, rot, w, h, n, m = 'black') { at(M, pos, rot, () => { M.box([0, 0, 0], [w, 0.8, h], 0.2, { m, sub: 1 }); for (let i = 0; i < n; i++) M.box([0, -0.25, -h + (i + 0.5) * 2 * h / n], [w, 0.7, h / n * 0.42], 0.1, { m: 'gun', rot: [38, 0, 0] }); }); }
/* a hose through the points: smooth curve, radius r */
function hose(M, P, r, o) { const Q = [], g = i => P[Math.max(0, Math.min(P.length - 1, i))]; for (let i = 0; i + 1 < P.length; i++) for (let j = 0; j < 3; j++) { const t = j / 3, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); Q.push([0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t))); }
  Q.push(P[P.length - 1]); return M.chain(Q, Q.map(() => r), o); }
const lamp = (M, p, r, m, base = 'poly') => { M.cyl([p[0], p[1], p[2]], [p[0], p[1], p[2] + r * 0.9], r * 1.25, 0.2, { m: base }); M.sph([p[0], p[1], p[2] + r * 0.95], r, { m }); };

/* ---------- uplink: platform, console, power unit, lattice mast (the dish is its own atlas) ---------- */
const MAST = [12, -11], TOP = 60;
function uplink(st) {
  const M = new P25Model('uplink' + st), lm = st === 2 ? 'greenL' : 'redL';
  M.group('plat', () => {
    cham(M, [0, 0, 1.6], [40, 40, 1.6], 9, { m: 'obDeckD' }, 0.5);
    cham(M, [0, 0, 5], [37.5, 37.5, 2.2], 8, { m: 'obDeck' }, 0.8);
    for (const v of [-12.5, 12.5]) { M.box([v, 0, 7.3], [0.3, 40, 0.5], 0, { m: 'black', sub: 1 }); M.box([0, v, 7.3], [40, 0.3, 0.5], 0, { m: 'black', sub: 1 }); }
    M.box([25, 0, 7.4], [9.5, 9.5, 0.55], 0.1, { m: 'obDeckD', sub: 1 }); // a grated bay
    for (let i = 0; i < 6; i++) M.box([17.2 + i * 3.1, 0, 7], [0.55, 9.6, 0.5], 0.1, { m: 'gun' });
  });
  M.group('edge', () => { haz(M, [0, 37.6, 5.1], [0, 0, 0], 27, 1.6, 11); for (const s of [-1, 1]) for (const e of [-1, 1]) { M.cyl([s * 35, e * 27, 0], [s * 35, e * 27, 8.2], 2.6, 0.5, { m: 'gun' }); M.cyl([s * 35, e * 27, 8], [s * 35, e * 27, 9.2], 1.4, 0.3, { m: 'steel' }); } });
  // console: a desk with a raised, tilted screen and a side stack
  at(M, [-13, 17, 7], [0, 0, 0], () => {
    M.group('desk', () => {
      M.box([0, 0, 5.5], [12, 5.5, 5.5], 0.9, { m: 'olive', clip: [[0, 0.8, 0.6, 4.6]] });
      M.box([0, 5.6, 3.6], [9.4, 0.5, 2.1], 0.2, { m: 'black', sub: 1 }); M.box([0, 0, 1], [12.6, 6.2, 1], 0.3, { m: 'gun' });
      for (const x of [-6, 0, 6]) M.box([x, 5.3, 3.6], [0.35, 0.4, 2.1], 0.05, { m: 'oliveD' });
      at(M, [0, 3.6, 8.6], [36.9, 0, 0], () => { M.box([0, 0, 0], [10.8, 0.6, 2.9], 0.3, { m: 'poly' }); for (let i = 0; i < 6; i++) M.box([-7.8 + i * 2.2, 1, 1], [0.8, 0.3, 0.6], 0.15, { m: 'obGrey' }); for (let i = 0; i < 4; i++) M.box([-7.8 + i * 2.2, 1, -1], [0.8, 0.3, 0.6], 0.15, { m: i === 1 ? 'obBand' : 'obGrey' }); M.box([7, 0.9, 0], [2.4, 0.4, 2], 0.2, { m: 'obScr' + st }); });
    });
    M.group('mon', () => { M.box([0, -4.2, 14], [2.6, 1.6, 6], 0.6, { m: 'gun' });
      at(M, [0, -2.4, 20.5], [16, 0, 0], () => { M.box([0, -2.2, 0], [12.8, 2.2, 7.4], 1, { m: 'oliveD' }); M.box([0, -1.9, 7.6], [13.4, 3.4, 0.6], 0.3, { m: 'olive' }); scr(M, [0, 0.6, 0], [0, 0, 0], 10.6, 5.4, st, 3); });
      M.cap([10.5, -4.5, 24], [10.5, -4.5, 40], 0.35, { m: 'gun' }); M.sph([10.5, -4.5, 40], 0.8, { m: lm }); });
  });
  // mast: footing, four tapering legs, cross braces, cable drum, turntable
  const [mx, my] = MAST, z0 = 7, z1 = TOP - 6, half = z => 9.5 - (z - z0) / (z1 - z0) * 5.3;
  at(M, [mx, my, 0], [0, 0, 0], () => {
    M.group('foot', () => { cham(M, [0, 0, 8.6], [13, 13, 1.8], 5, { m: 'obConD' }, 0.5); for (const s of [-1, 1]) M.box([s * 9.5, 0, 10.8], [2.4, 12, 0.7], 0.2, { m: 'gun' }); });
    const lv = [10, 25, 38, 48, z1];
    M.group('legs', () => { for (const s of [-1, 1]) for (const e of [-1, 1]) M.cone([s * 9.5, e * 9.5, 9], [s * half(z1), e * half(z1), z1], 1.35, 1.05, { m: 'obGrey' });
      M.cyl([0, 0, 9], [0, 0, z1], 1.9, 0.2, { m: 'gun' }); });
    M.group('brace', () => { for (let i = 0; i < 4; i++) { const a = half(lv[i]), b = half(lv[i + 1]), za = lv[i], zb = lv[i + 1]; for (const s of [-1, 1]) {
      M.cap([-a * s, a, za], [b * s, b, zb], 0.5, { m: 'gun' }); M.cap([a, -a * s, za], [b, b * s, zb], 0.5, { m: 'gun' }); }
      M.cap([-b, b, zb], [b, b, zb], 0.55, { m: 'obGrey' }); M.cap([b, -b, zb], [b, b, zb], 0.55, { m: 'obGrey' }); M.cap([-b, -b, zb], [-b, b, zb], 0.55, { m: 'obGrey' }); } });
    M.group('head', () => { cham(M, [0, 0, z1 + 1], [6.6, 6.6, 1.3], 3, { m: 'olive' }, 0.4); M.cyl([0, 0, z1 + 2], [0, 0, TOP - 0.6], 4.6, 0.5, { m: 'gun' }); M.box([0, 5.6, z1 - 3.5], [3.2, 2.2, 2.8], 0.5, { m: 'hazard' }); lamp(M, [5.4, 5.4, z1 + 2], 0.9, lm); });
  });
  // power unit with cooling fins and hoses into the mast and the console
  M.group('gen', () => { M.box([23, 24.5, 13], [8.5, 6.5, 6], 1.1, { m: 'olive' }); M.box([23, 31, 12.2], [6.4, 0.7, 3.6], 0.2, { m: 'black', sub: 1 }); for (let i = 0; i < 6; i++) M.box([17.8 + i * 2.1, 30.3, 12.2], [0.5, 0.9, 3.6], 0.1, { m: 'steel' });
    M.box([23, 24.5, 8], [9.2, 7.2, 1], 0.3, { m: 'gun' }); M.cyl([18.5, 23, 18.6], [18.5, 23, 21.4], 2.5, 0.4, { m: 'gun' }); M.cyl([26.5, 23.5, 18.6], [26.5, 23.5, 20], 3.6, 0.4, { m: 'obDeckD' }); M.tor([26.5, 23.5, 20], 2.8, 0.5, { m: 'steel' }); M.box([23, 28.8, 18.9], [6, 1, 0.5], 0.2, { m: 'hazard' }); lamp(M, [30, 29, 18.8], 0.8, 'amber'); });
  M.group('hose', () => { hose(M, [[24, 18, 11], [24, 10, 8.6], [19, 4, 8.4], [13, 0, 11]], 1.1, { m: 'black' }); hose(M, [[15, 26, 10], [8, 28, 8.2], [3, 24, 8.2], [-1, 19, 9]], 1, { m: 'black' }); hose(M, [[1, -13, 9.5], [-8, -16, 8.2], [-16, -12, 8.2], [-22, -14, 10]], 1.1, { m: 'obHose' }); });
  // equipment racks at the back left
  M.group('rack', () => { M.box([-24, -22, 18], [9, 7, 11], 1, { m: 'obGrey' }); M.box([-24, -14.7, 19], [7.4, 0.6, 8.4], 0.2, { m: 'black', sub: 1 });
    for (let i = 0; i < 4; i++) { M.box([-24, -15, 12.6 + i * 4.3], [7, 0.7, 1.7], 0.25, { m: i % 2 ? 'gun' : 'obDeckD' }); M.box([-28 + i * 1.3, -14.3, 12.6 + i * 4.3], [1.6, 0.4, 0.5], 0.1, { m: 'obTxt' + st }); }
    M.box([-24, -22, 29.6], [9.7, 7.7, 0.8], 0.3, { m: 'olive' }); M.cyl([-24, -22, 30], [-24, -22, 32.6], 4.4, 0.5, { m: 'gun' }); M.cyl([-24, -22, 32.7], [-24, -22, 33], 3.4, 0, { m: 'black' }); for (const a of [0, 60, 120]) M.box([-24, -22, 33], [4, 0.4, 0.4], 0.1, { m: 'steel', rot: [0, 0, a] }); });
  M.group('crate', () => { M.box([-8, -27, 11.5], [5.4, 4.4, 4.4], 0.8, { m: 'oliveD' }); M.box([-8, -27, 13.4], [5.7, 4.7, 0.6], 0.2, { m: 'gun' }); M.box([-8, -22.4, 11.2], [1.4, 0.6, 1.3], 0.2, { m: 'steel' }); });
  for (const p of [[33, -30], [-31, 31]]) M.group('bcn' + p[0], () => { M.cyl([p[0], p[1], 7], [p[0], p[1], 15], 1.5, 0.3, { m: 'hazard' }); M.cyl([p[0], p[1], 10], [p[0], p[1], 12], 1.65, 0.1, { m: 'black' }); lamp(M, [p[0], p[1], 15], 1.8, lm); });
  return M;
}
/* a spherical cap: a cylinder along x (x0..x1, radius r) cut by the exact sphere (centre x = cx, radius R); an ellipsoid's inexact distance made shadow streaks */
function cup(M, [x0, x1], r, cx, R, o) { M.cyl([x0, 0, 0], [x1, 0, 0], r, 0, o); const L = M.layers[M.cur], p = L[L.length - 1], e = window.p25primDist(p), c = M.pt([cx, 0, 0]); p.o.disp = `max(0.0, length(P-${p25v3(c)})-${p25f(R)}-(${e}))`; }
/* dish: yoke on the turntable, tilted reflector facing +x */
function dish() {
  const M = new P25Model('dish');
  M.group('yoke', () => { M.cyl([0, 0, TOP - 0.6], [0, 0, TOP + 2], 5.6, 0.5, { m: 'obGrey' }); M.box([-1, 0, TOP + 3.4], [5, 7.6, 1.6], 0.6, { m: 'olive' });
    M.box([-1.5, 7.4, TOP + 9.5], [2.6, 1.1, 7.5], 0.5, { m: 'olive', sym: 1 }); M.cyl([-1.5, -9.2, TOP + 14.5], [-1.5, 9.2, TOP + 14.5], 2, 0.4, { m: 'gun' });
    M.box([-7.6, 0, TOP + 6], [2.6, 4, 3], 0.6, { m: 'hazard' }); M.box([-10, 0, TOP + 6], [0.5, 2.6, 1.6], 0.2, { m: 'black' }); });
  M.frame([-1.5, 0, TOP + 14.5], [0, -36, 0], () => at(M, [2.6, 0, TOP + 14.5], [0, 0, 0], () => {
    M.group('bowl', () => { cup(M, [-0.2, 9], 21.5, 29.5, 29.7, { m: 'obDish' }); cup(M, [0.6, 14], 20.6, 29.8, 28.8, { m: 'obDish', sub: 1 });
      for (const r of [7.5, 13.8]) M.tor([29.8 - Math.sqrt(28.8 * 28.8 - r * r), 0, 0], r, 0.28, { m: 'black', rot: [0, 90, 0], sub: 1 });
      for (let i = 0; i < 4; i++) M.box([1, 0, 0], [8.6, 0.16, 20.4], 0, { m: 'black', rot: [i * 45 + 22.5, 0, 0], sub: 1, clip: [[1, 0, 0, 0]] }); });
    M.group('rim', () => { M.tor([9.1, 0, 0], 21, 0.85, { m: 'hazard', rot: [0, 90, 0] }); });
    M.group('back', () => { M.cyl([-4.6, 0, 0], [0.3, 0, 0], 5.4, 0.6, { m: 'obDeckD' }); for (let i = 0; i < 6; i++) { const a = i * 60 * D, c = Math.cos(a), s = Math.sin(a); M.chain([[-0.8, c * 4, s * 4], [1.7, c * 12.5, s * 12.5], [7, c * 20.4, s * 20.4]], [1.2, 0.95, 0.7], { m: 'obDeckD' }); } });
    M.group('feed', () => { for (const a of [90, 210, 330]) { const c = Math.cos(a * D), s = Math.sin(a * D); M.cap([7.5, c * 17.5, s * 17.5], [21.5, c * 1.6, s * 1.6], 0.42, { m: 'gun' }); } M.cyl([18.6, 0, 0], [24, 0, 0], 2.3, 0.5, { m: 'gun' }); M.cyl([17, 0, 0], [18.8, 0, 0], 1.4, 0.2, { m: 'brass' }); M.sph([24.4, 0, 0], 1.25, { m: 'redL' }); });
  }));
  return M;
}

/* ---------- Warden relay: stepped plinth, three leaning monolith claws round a spindle, an altar with three core cradles in front ---------- */
function glyph(M, pos, rot, s, k, g) { // angular carved strokes in the local xz plane facing +y
  const G = [[[-1, -1, 0, -1], [0, -1, 0, 0.4], [0, 0.4, 1, 1]], [[-0.8, 1, 0.8, 1], [0.8, 1, 0, 0], [0, 0, 0, -1.2]], [[-0.8, -1, -0.8, 0.6], [-0.8, 0.6, 0.6, 0.6], [0.6, 0.6, 0.6, -0.4]], [[-0.9, 0.2, 0, 1.1], [0, 1.1, 0.9, 0.2], [0, 1.1, 0, -1.1]]][k % 4];
  at(M, pos, rot, () => { for (const [x0, z0, x1, z1] of G) { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) * s / 2; M.box([(x0 + x1) / 2 * s, 0, (z0 + z1) / 2 * s], [l + 0.35, 0.35, 0.36], 0.1, { m: g, rot: [0, -Math.atan2(dz, dx) / D, 0] }); } }); }
const SOCK = [[-20, 33, 13], [0, 36, 13], [20, 33, 13]];
function relay(st) {
  const M = new P25Model('relay' + st), g = 'obGl' + st;
  M.group('pl', () => { cham(M, [0, 2, 2.2], [44, 41, 2.2], 25, { m: 'obStoneD' }, 0.7); cham(M, [0, 0, 6], [37, 34, 2.2], 21, { m: 'obStone' }, 0.7); cham(M, [0, -2, 9.4], [28, 26, 1.8], 16, { m: 'obStoneD' }, 0.6);
    M.tor([0, -2, 11.3], 20, 0.55, { m: g }); for (const a of [22, 67, 112, 157]) M.box([0, 0, 8.2], [46, 0.35, 0.8], 0, { m: 'obStoneD', sub: 1, rot: [0, 0, a] }); });
  M.group('pl2', () => { for (let i = 0; i < 8; i++) { const a = i * 45 + 22.5, c = Math.cos(a * D), s = Math.sin(a * D); if (s > 0.5) continue; M.box([c * 36, s * 33, 7.4], [2.2, 5.2, 1.5], 0.6, { m: 'obBronze', rot: [0, 0, a] }); } for (const s of [-1, 1]) { M.box([s * 40, 16, 5.4], [3, 5, 2.6], 0.8, { m: 'obStone', rot: [0, 0, s * -30] }); M.box([s * 40, 16, 8], [1.5, 3, 0.5], 0.2, { m: g, rot: [0, 0, s * -30] }); } });
  // spindle: a waisted column, a glowing heart between bronze collars
  M.group('sp', () => { M.cone([0, -2, 10], [0, -2, 28], 12, 6, { m: 'obStoneD' }); M.cyl([0, -2, 26], [0, -2, 29.5], 8.6, 0.8, { m: 'obBronze' }); M.cyl([0, -2, 29], [0, -2, 53], 4.6, 0.3, { m: g });
    M.cyl([0, -2, 52], [0, -2, 55.5], 8.2, 0.8, { m: 'obBronze' }); M.cone([0, -2, 56], [0, -2, 66], 6.4, 3, { m: 'obStoneD' }); M.cyl([0, -2, 66], [0, -2, 71], 4.2, 0.6, { m: 'obBronze' }); });
  M.group('cage', () => { for (let i = 0; i < 6; i++) { const a = (i + 0.5) * 60 * D; M.cap([Math.cos(a) * 6.8, -2 + Math.sin(a) * 6.8, 28], [Math.cos(a) * 6.8, -2 + Math.sin(a) * 6.8, 54], 0.8, { m: 'obInk' }); } });
  M.group('rib', () => { for (let i = 0; i < 8; i++) { const a = (i + 0.5) * 45 * D, c = Math.cos(a), s = Math.sin(a); M.cone([c * 14, -2 + s * 14, 11], [c * 7.4, -2 + s * 7.4, 27], 1.7, 1, { m: 'obBronze' }); } });
  // the claws: four slabs each, stepping inward, light in the joints
  const seg = [[29, 18, 9, 9.5, 9, 2], [27.5, 35, 8, 8.4, 8.2, 9], [23, 51.5, 7, 7.2, 8, 18], [15.8, 66.5, 5.6, 5.8, 8, 30]];
  for (let c = 0; c < 3; c++) at(M, [0, -2, 0], [0, 0, [0, 180, 270][c]], () => {
    M.group('cl' + c, () => { M.box([30, 0, 11], [11, 11.5, 3], 1.2, { m: 'obStoneD' });
      seg.forEach(([x, z, hx, hy, hz, lean], i) => { const q = 0.8, w = 0.6;
        M.box([x, 0, z], [hx, hy, hz], 0.9, { m: i === 3 ? 'obBronze' : 'obStone', rot: [0, -lean, 0], clip: [[q, w, 0, hx * q + hy * w * 0.62], [q, -w, 0, hx * q + hy * w * 0.62], [-q, w, 0, hx * q + hy * w * 0.72], [-q, -w, 0, hx * q + hy * w * 0.72]] });
        if (i < 3) { const n = seg[i + 1], jx = (x + n[0]) / 2 + 0.4, jz = z + (n[1] - z) * hz / (hz + n[4]); M.box([jx, 0, jz], [n[2] - 0.6, n[3] - 0.6, 0.9], 0.3, { m: g, rot: [0, -(lean + n[5]) / 2, 0] }); }
      }); });
    M.group('ts' + c, () => { M.cone([13, 0, 73], [7.5, 0, 83], 3.6, 0.7, { m: 'obInk' }); });
  });
  // glyphs on the faces the camera sees
  M.group('gA', () => { glyph(M, [-28.6, 7.35, 18.5], [0, 0, 0], 3.6, 0, g); glyph(M, [-27, 6.25, 35], [0, 0, 0], 3.2, 1, g); glyph(M, [-22.6, 5.1, 51.5], [0, 0, 0], 2.7, 2, g); });
  M.group('gB', () => { glyph(M, [28.6, 7.35, 18.5], [0, 0, 0], 3.6, 3, g); glyph(M, [27, 6.25, 35], [0, 0, 0], 3.2, 2, g); glyph(M, [22.6, 5.1, 51.5], [0, 0, 0], 2.7, 1, g); });
  // the altar: three open cradles for the cores
  for (let k = 0; k < 3; k++) { const [x, y, z] = SOCK[k], a = -(k - 1) * 9; at(M, [x, y, 0], [0, 0, a], () => M.group('so' + k, () => {
    M.box([0, 0, 6.5], [8, 7.6, 6.5], 0.9, { m: 'obStone', clip: [[0, 0.7, 0.7, 11.2]] }); M.cyl([0, 0, 12], [0, 0, z + 3], 6.8, 0.4, { m: 'obBronze' }); M.cyl([0, 0, z], [0, 0, z + 6], 5.6, 0.2, { m: 'obInk', sub: 1 }); M.cyl([0, 0, z - 0.6], [0, 0, z + 0.25], 3.6, 0.1, { m: g });
    M.box([0, -7.6, 20], [6.4, 1.9, 12.5], 0.8, { m: 'obStoneD' }); M.box([0, -5.6, 22], [0.7, 0.5, 8], 0.2, { m: g }); for (const s of [-1, 1]) M.cap([s * 6.4, -4.6, 13], [s * 6.4, -5.6, 31], 1, { m: 'obBronze' });
    M.box([0, 7.4, 5.6], [5, 0.5, 0.5], 0.1, { m: g }); })); }
  return M;
}
/* the floating crown above the spindle: 3-fold, so 10 frames cover 120 degrees */
function rotor(st) {
  const M = new P25Model('rotor' + st), g = 'obGl' + st, z = 90;
  M.group('orb', () => { M.ell([0, 0, z], [5.2, 5.2, 8.5], { m: g }); for (const a of [0, 60, 120]) M.tor([0, 0, z], 6.1, 0.75, { m: 'obInk', rot: [90, 0, a] }); M.cyl([0, 0, z + 6.8], [0, 0, z + 11], 2, 0.6, { m: 'obBronze' }); M.cyl([0, 0, z - 10], [0, 0, z - 6.8], 2, 0.6, { m: 'obBronze' }); });
  for (let i = 0; i < 3; i++) at(M, [0, 0, z], [0, 0, i * 120], () => M.group('bl' + i, () => {
    M.box([15, 0, 0], [8.4, 3, 1.1], 0.5, { m: 'obStone', rot: [22, 0, 0] }); M.box([16, 0, 0.2], [6, 0.7, 1.3], 0.2, { m: g, rot: [22, 0, 0] }); M.box([23.6, 0, 0], [1.9, 5.6, 2.6], 0.7, { m: 'obBronze' }); M.box([8.5, 0, 0], [2.6, 1.2, 1], 0.3, { m: 'obInk' });
    M.box([25.4, 0, 0], [0.4, 3.6, 0.6], 0.1, { m: g });
    M.cone([23, 5, 0], [15.5, 16.5, 0], 1.7, 0.5, { m: 'obInk' }); }));
  return M;
}
function core() {
  const M = new P25Model('core');
  M.group('g', () => { M.cyl([0, 0, 4], [0, 0, 19.5], 3.9, 0.3, { m: 'obCore' }); M.cyl([0, 0, 5], [0, 0, 18.5], 4.02, 0, { m: 'obCoreHot', clip: [[0, 0, 1, 12.6], [0, 0, -1, -10.8]] }); });
  M.group('c', () => { cham(M, [0, 0, 2.4], [5.8, 5.8, 2.4], 3.4, { m: 'obBronze' }, 0.6); cham(M, [0, 0, 21], [5.8, 5.8, 2.2], 3.4, { m: 'obBronze' }, 0.6); M.tor([0, 0, 4.8], 4.6, 0.5, { m: 'obInk' }); M.tor([0, 0, 18.8], 4.6, 0.5, { m: 'obInk' });
    for (let i = 0; i < 4; i++) { const a = i * 90 * D; M.box([Math.cos(a) * 4.9, Math.sin(a) * 4.9, 12], [0.9, 1.1, 7.5], 0.35, { m: 'obStoneD', rot: [0, 0, i * 90] }); } });
  M.group('h', () => { for (const s of [-1, 1]) M.cap([0, s * 3.6, 22.5], [0, s * 3, 26.4], 0.8, { m: 'gun' }); M.cap([0, -3, 26.6], [0, 3, 26.6], 1, { m: 'black' }); M.box([5.7, 0, 2.6], [0.4, 2.2, 0.7], 0.1, { m: 'obCore' }); M.box([5.7, 0, 21], [0.4, 1.2, 0.6], 0.1, { m: 'obCore' }); });
  return M;
}

/* ---------- listening post: 0 the case, 1 half raised, 2 planted ---------- */
function post(st) {
  const M = new P25Model('post' + st);
  M.group('case', () => { M.box([0, 0, 5], [13, 8, 4.6], 1.3, { m: 'olive' }); for (const x of [-8.5, 8.5]) M.box([x, 0, 5], [1.2, 8.5, 5], 0.4, { m: 'oliveD' }); M.box([0, 8, 6.2], [13.4, 0.35, 0.3], 0, { m: 'black', sub: 1 });
    M.box([0, 8, 3.6], [5, 0.5, 1.3], 0.2, { m: 'blue' }); for (const x of [-10.8, 10.8]) for (const y of [-6.4, 6.4]) M.box([x, y, 0.8], [1.6, 1.2, 0.9], 0.3, { m: 'black' }); });
  if (!st) { M.group('lid', () => { M.box([0, 0, 10], [12.6, 7.6, 1.5], 0.9, { m: 'olive' }); M.box([0, 0, 11.4], [6, 3.6, 0.5], 0.2, { m: 'oliveD' }); M.box([0, 0, 12], [3.6, 0.9, 0.3], 0.1, { m: 'obLineW' }); for (const x of [-8.5, 8.5]) { M.box([x, 0, 10.6], [1.2, 7.9, 1.3], 0.4, { m: 'gun' }); M.box([x, 8, 8.6], [1, 0.8, 1.8], 0.3, { m: 'steel' }); } M.cap([-3.4, 9.4, 8], [3.4, 9.4, 8], 0.75, { m: 'black' }); for (const x of [-3.4, 3.4]) M.cap([x, 7.6, 8], [x, 9.4, 8], 0.7, { m: 'gun' }); lamp(M, [10.8, 5.5, 11], 0.9, 'blue'); }); return M; }
  M.group('open', () => { M.box([0, 0, 10], [11.4, 6.4, 1.2], 0.2, { m: 'black', sub: 1 }); at(M, [0, -8, 10], [20, 0, 0], () => { M.box([0, -0.4, 8], [12.6, 1.5, 7.6], 0.9, { m: 'olive' }); M.box([0, 1.2, 8], [10.8, 0.5, 5.8], 0.2, { m: 'black' }); });
    scr(M, [-6, 1.5, 10.6], [70, 0, 0], 3.6, 3, 1, 2); for (let i = 0; i < 6; i++) M.box([4 + (i % 3) * 2.4, 0 + (i / 3 | 0) * 2.6, 10], [0.8, 0.8, 0.6], 0.2, { m: i === 4 ? 'obBand' : 'obGrey' }); });
  const k = st === 1 ? 0.45 : 1, ft = 9.6, H = z => 12 + z * k;
  at(M, [0, -14, 0], [0, 0, 0], () => {
    M.group('tri', () => { for (const a of [30, 150, 270]) { const c = Math.cos(a * D), s = Math.sin(a * D); M.cone([c * 2.5, s * 2.5, 27], [c * 17, s * 17, 1.2], 1.05, 0.8, { m: 'gun' }); M.cap([c * 1.5, s * 1.5, 12], [c * 9.7, s * 9.7, 14], 0.5, { m: 'steel' }); M.cyl([c * 17, s * 17, 0], [c * 17, s * 17, 1.2], 2.6, 0.3, { m: 'black' }); } });
    M.group('mast', () => { M.cyl([0, 0, 2], [0, 0, 32], 2.5, 0.4, { m: 'olive' }); M.cyl([0, 0, 26], [0, 0, 30], 3.8, 0.5, { m: 'gun' }); M.cyl([0, 0, 32], [0, 0, H(38)], 1.8, 0.3, { m: 'steel' }); M.cyl([0, 0, 31], [0, 0, 33], 2.6, 0.4, { m: 'hazard' }); M.cyl([0, 0, H(38)], [0, 0, H(60)], 1.2, 0.2, { m: 'steel' }); M.cyl([0, 0, H(37)], [0, 0, H(37) + 2], 2.2, 0.4, { m: 'gun' }); });
    const z = H(56);
    M.group('head', () => { M.box([0, 0, z], [4, 3.4, 4], 0.8, { m: 'olive' }); M.box([0, 3.4, z], [2.6, 0.5, 2.2], 0.2, { m: 'black' }); M.box([-1.2, 3.9, z + 0.8], [0.6, 0.3, 0.5], 0.1, { m: 'cyan' }); });
    M.group('ears', () => { for (const s of [-1, 1]) at(M, [s * 5, 1.5, z + 1], [0, 0, s > 0 ? 58 : 122], () => M.frame([0, 0, 0], [0, -14, 0], () => { M.ell([5.4, 0, 0], [5.2, 7.6, 7.6], { m: 'obGrey', clip: [[1, 0, 0, 0]] }); M.ell([5.9, 0, 0], [4.8, 6.9, 6.9], { m: 'obDish', sub: 1 }); M.tor([5.4, 0, 0], 7.4, 0.45, { m: 'gun', rot: [0, 90, 0] }); M.cap([1, 0, 0], [8, 0, 0], 0.45, { m: 'gun' }); M.sph([8.4, 0, 0], 1, { m: 'blue' }); })); });
    M.group('ant', () => { M.cap([0, 0, z + 4], [0, 0, z + 17], 0.45, { m: 'gun' }); for (const [dz, l] of [[8, 6], [11, 4.6], [14, 3.2]]) M.cap([-l, 0, z + dz], [l, 0, z + dz], 0.32, { m: 'steel' }); M.sph([0, 0, z + 18], 1.2, { m: 'blue' }); });
    M.group('wire', () => hose(M, [[2, 2, 22], [7, 8, 14], [8, 12, 11]], 0.6, { m: 'black' }));
  });
  return M;
}

/* ---------- evacuation shelter (door toward +x) ---------- */
function shelter() {
  const M = new P25Model('shelter'); M.L('main');
  M.group('hull', () => { const n = 0.17, m = Math.sqrt(1 - n * n);
    M.box([0, 0, 28], [47, 39, 34], 2.2, { m: 'obCon', clip: [[m, 0, n, 44.5], [-m, 0, n, 44.5], [0, m, n, 36.8], [0, -m, n, 36.8], [0.69, 0.69, 0.22, 58], [0.69, -0.69, 0.22, 58], [-0.69, 0.69, 0.22, 58], [-0.69, -0.69, 0.22, 58]] });
    for (const z of [20, 41]) M.box([0, 0, z], [50, 42, 0.35], 0, { m: 'black', sub: 1, clip: [[1, 0, 0, 30]] });
    M.box([44, 0, 22], [16, 20, 30], 1, { m: 'obInk', sub: 1 }); });
  M.group('frame', () => { M.box([42, 23.6, 27], [6.5, 4, 27], 1.2, { m: 'obDeck', sym: 1 }); M.box([42, 0, 56.5], [6.5, 27.6, 4.6], 1.2, { m: 'obDeck' }); haz(M, [57.2, 0, 61], [0, 0, -90], 25, 1.5, 10);
    M.box([48.2, 23.6, 22], [0.5, 2.1, 16], 0.2, { m: 'hazard', sym: 1 }); M.box([40, 0, 0.7], [9, 22, 0.9], 0.3, { m: 'gun' }); for (const z of [16, 40]) M.box([39, 19.8, z], [7.5, 0.5, 1], 0.2, { m: 'obWarm', sym: 1 }); M.box([31, 0, 47], [1.6, 12, 1], 0.2, { m: 'obWarm' });
    M.box([51, 0, 61.6], [6, 27, 1.7], 0.6, { m: 'obDeckD' }); });
  M.group('fl', () => { for (const s of [-1, 1]) { M.box([51.5, s * 17, 59.6], [2.4, 3.4, 1.5], 0.5, { m: 'gun' }); M.box([52, s * 17, 58], [1.8, 2.8, 0.4], 0.1, { m: 'obWarm' }); }
    lamp(M, [49, 24, 62.5], 1.7, 'obOffA'); });
  // buttresses, roof slab, machinery
  M.group('but', () => { for (const x of [-26, 0, 24]) M.box([x, 38, 22], [4, 5.5, 25], 1.2, { m: 'obConD', sym: 1, clip: [[0, 0.93, 0.36, 9.6]] }); M.box([-46, 14, 22], [5.5, 4, 25], 1.2, { m: 'obConD', sym: 1, clip: [[-0.93, 0, 0.36, 9.6]] }); });
  M.group('roof', () => { cham(M, [-4, 0, 64], [36, 31, 3.4], 9, { m: 'obConD' }, 1.2); cham(M, [-4, 0, 67.6], [30, 25.5, 1.1], 7, { m: 'obCon' }, 0.5); for (const y of [-8.5, 8.5]) M.box([-4, y, 68.8], [31, 0.35, 0.6], 0, { m: 'black', sub: 1 }); for (const x of [-32, 24]) M.cyl([x, 0, 66], [x, 0, 69.6], 1.8, 0.4, { m: 'gun' }); });
  M.group('mach', () => { M.cyl([-20, -14, 68], [-20, -14, 76], 8, 1, { m: 'obDeck' }); M.cyl([-20, -14, 75], [-20, -14, 78], 6.6, 0.3, { m: 'black', sub: 1 }); for (const a of [20, 80, 140]) M.box([-20, -14, 75], [6.6, 0.9, 0.4], 0.1, { m: 'steel', rot: [12, 0, a] }); M.cyl([-20, -14, 73], [-20, -14, 77], 1.6, 0.4, { m: 'gun' });
    M.box([-20, 14, 72], [8.5, 6.5, 4.5], 1, { m: 'olive' }); for (let i = 0; i < 4; i++) M.box([-26 + i * 4, 14, 76.6], [0.8, 5, 0.6], 0.2, { m: 'gun' }); hose(M, [[-20, 7, 71], [-20, 0, 70], [-20, -7, 71]], 1.5, { m: 'steel' });
    M.box([12, 17, 70], [6.5, 6, 1.6], 0.6, { m: 'obDeckD' }); M.tor([12, 17, 71.8], 3, 0.6, { m: 'hazard' }); });
  M.group('ant', () => { M.cyl([-34, 24, 60], [-34, 24, 72], 1.6, 0.4, { m: 'gun' }); M.cap([-34, 24, 72], [-34, 24, 98], 0.55, { m: 'steel' }); M.cap([-34, 20, 86], [-34, 28, 86], 0.4, { m: 'steel' }); M.cap([-34, 21.5, 91], [-34, 26.5, 91], 0.4, { m: 'steel' }); M.sph([-34, 24, 98.6], 1.3, { m: 'redL' }); });
  // S-7 on the roof, read from the door side
  at(M, [10, -6, 68.8], [0, 0, -90], () => M.with({ m: 'obLineW', g: 'txt' }, () => { const b = (x, y, a, c) => M.box([x, y, 0], [a, c, 0.18], 0); b(-10, -5, 3.4, 0.9); b(-10, 0, 3.4, 0.9); b(-10, 5, 3.4, 0.9); b(-12.6, -2.5, 0.9, 2.5); b(-7.4, 2.5, 0.9, 2.5); b(-2.6, 0, 2.2, 0.9); b(5, -5, 3.6, 0.9); M.box([5.8, 0.6, 0], [0.9, 5.6, 0.18], 0, { rot: [0, 0, 22] }); }));
  // sandbags, two courses, round the back and sides
  M.group('bags', () => { const ring = [[-58, -18], [-58, 0], [-58, 18], [-50, 36], [-36, 49], [-14, 51], [10, 51], [32, 48]]; ring.forEach(([x, y], i) => { const a = x < -55 ? 90 : i === 3 ? 48 : 0, sy = y !== 0; M.box([x, y, 4.2], [10, 5.6, 4.2], 3.4, { m: 'obBag', rot: [0, 0, sy ? a + (i % 2 ? 5 : -4) : a], sym: y > 0 ? 1 : 0, tint: i % 2 ? 1 : 0.86 }); if (i > 2) M.box([x + 5 - (i === 3 ? 6 : 0), y - (i === 3 ? 6 : 0) - 0.6, 11.4], [9.6, 5.2, 3.8], 3.2, { m: 'obBag', rot: [0, 0, i === 3 ? 42 : (i % 2 ? -5 : 4)], sym: 1, tint: i % 2 ? 0.88 : 1.02 }); else M.box([x + 1, y + (y < 0 ? 9 : -9) * (y ? 1 : 0), 11.4], [9.6, 5.2, 3.8], 3.2, { m: 'obBag', rot: [0, 0, 87], tint: 0.95 }); }); });
  M.group('pipe', () => { hose(M, [[-10, 37, 46], [-10, 42, 44], [-10, 45, 34], [-10, 45, 14]], 1.6, { m: 'gun' }); vent(M, [12, 34.6, 34], [10, 0, 0], 6.5, 4.6, 4); vent(M, [-13, -34.6, 34], [10, 0, 180], 6.5, 4.6, 4); });
  return M;
}
function doors(M, op) { M.L('door'); const w = 10, y = w + op * 18.4; M.group('dr', () => {
  M.box([41, y, 26], [2.6, w, 26], 0.6, { m: 'obGrey', sym: 1, clip: [[0, 1, 0, 19.9 - y]] }); for (const z of [14, 38]) M.box([43.6, y, z], [0.7, w - 2, 7.5], 0.5, { m: 'obDeck', sym: 1, clip: [[0, 1, 0, 19.9 - y]] });
  if (y - w < 14) for (let i = 0; i < 6; i++) M.box([44.2, y - w + 2.2, 5 + i * 8], [0.4, 1.8, 2.2], 0.1, { m: i % 2 ? 'black' : 'hazard', sym: 1 });
  if (y < 17) M.cyl([43.8, y - 1, 26], [45.4, y - 1, 26], 2.4, 0.4, { m: 'gun', sym: 1 }); }); return M; }
/* small free-standing console (shelter), screen toward the camera */
function console_(st) {
  const M = new P25Model('con' + st);
  M.group('b', () => { M.box([0, 0, 1], [9, 7, 1], 0.4, { m: 'gun' }); M.box([0, -1, 10], [6.4, 4.4, 9], 1, { m: 'olive', clip: [[0, 0.9, -0.2, 3.6]] }); M.box([0, 3.6, 8], [4.2, 0.6, 3.2], 0.2, { m: 'black', sub: 1 }); for (let i = 0; i < 3; i++) M.box([0, 3, 6 + i * 2], [4.2, 0.6, 0.5], 0.1, { m: 'oliveD' }); });
  M.group('t', () => { M.box([0, 1, 20], [8.6, 5.6, 1.6], 0.6, { m: 'oliveD', rot: [-28, 0, 0] }); at(M, [0, 1.6, 21.4], [-28, 0, 0], () => { for (let i = 0; i < 5; i++) M.box([-5 + i * 2.5, 2.4, 0.6], [0.8, 0.8, 0.5], 0.2, { m: i === 2 ? 'obBand' : 'obGrey' }); });
    at(M, [0, -3.4, 28.4], [12, 0, 0], () => { M.box([0, -1.4, 0], [9.6, 2, 6.6], 0.9, { m: 'olive' }); M.box([0, -0.8, 7], [10.2, 3, 0.6], 0.3, { m: 'hazard' }); scr(M, [0, 0.9, 0], [0, 0, 0], 7.6, 4.6, st, 5); }); });
  M.group('x', () => { hose(M, [[6, -4, 8], [11, -5, 4], [14, -3, 1]], 1, { m: 'black' }); lamp(M, [-7.8, -4.6, 35.6], 1.2, st === 2 ? 'greenL' : 'amber'); M.cap([8, -5, 34], [8, -5, 46], 0.35, { m: 'gun' }); });
  return M;
}

/* ---------- lifter pad and lifter ---------- */
function liftpad() {
  const M = new P25Model('liftpad'), z = 5;
  M.group('d', () => { M.cyl([0, 0, 0], [0, 0, 3], 64, 0.8, { m: 'obDeckD' }); M.cyl([0, 0, 2], [0, 0, z], 61, 0.8, { m: 'obPad' }); for (const a of [22.5, 67.5, 112.5, 157.5]) M.box([0, 0, z], [62, 0.35, 0.5], 0, { m: 'black', sub: 1, rot: [0, 0, a] }); M.tor([0, 0, z + 0.1], 43, 0.45, { m: 'black', sub: 1 }); });
  M.group('l1', () => { M.cyl([0, 0, z - 1], [0, 0, z + 0.12], 53.4, 0, { m: 'obLine' }); M.cyl([0, 0, z - 1], [0, 0, z + 0.14], 50, 0, { m: 'obPad' }); for (const a of [22.5, 67.5, 112.5, 157.5]) M.box([0, 0, z + 0.2], [54, 0.35, 0.5], 0, { m: 'black', sub: 1, rot: [0, 0, a] }); M.tor([0, 0, z + 0.2], 43, 0.4, { m: 'black', sub: 1 }); });
  M.group('dash', () => { for (let i = 0; i < 12; i++) { const a = (i + 0.5) * 30; M.box([Math.cos(a * D) * 33, Math.sin(a * D) * 33, z], [1.3, 5, 0.3], 0, { m: 'obLineW', rot: [0, 0, a] }); } });
  M.group('mid', () => { M.cyl([0, 0, z], [0, 0, z + 0.7], 10, 0.3, { m: 'obDeckD' }); for (let i = 0; i < 4; i++) M.box([0, 0, z + 0.8], [8, 0.5, 0.4], 0, { m: 'black', sub: 1, rot: [0, 0, i * 45] }); M.cyl([0, 0, z], [0, 0, z + 1.1], 3.4, 0.3, { m: 'steel' }); });
  for (let i = 0; i < 8; i++) M.group('lm' + (i >> 2), () => { const a = i * 45 * D, c = Math.cos(a), s = Math.sin(a); M.cyl([c * 58, s * 58, z - 1], [c * 58, s * 58, z + 2], 3.4, 0.6, { m: 'gun' }); M.sph([c * 58, s * 58, z + 1.8], 2, { m: 'obOffA' }); });
  M.group('hz', () => { for (let i = 0; i < 16; i++) { const a = (i + 0.5) * 22.5; if (i % 2) continue; M.box([Math.cos((a) * D) * 62.6, Math.sin((a) * D) * 62.6, 2.2], [1.6, 5.4, 1.2], 0.4, { m: 'hazard', rot: [0, 0, a] }); } });
  return M;
}
function lifter(fly) {
  const M = new P25Model('lifter' + fly); // nose +x, ramp at the tail
  const sh = (e, c) => [[0, 0.78, 0.62, 21.5 + e], [0, -0.78, 0.62, 21.5 + e], [0, 0.8, -0.6, 21 + e], [0, -0.8, -0.6, 21 + e], [0.75, 0, 0.66, 34.4 + e], ...c], band = (m, e, x0, x1, c = []) => M.box([-4, 0, 30], [36 + e, 18 + e, 19 + e], 2, { m, clip: sh(e, [[1, 0, 0, x1 + 4], [-1, 0, 0, -x0 - 4], ...c]) });
  M.group('hull', () => { M.box([-4, 0, 30], [36, 18, 19], 2, { m: 'obHull', clip: sh(0, []) });
    for (const x of [-22, 2, 17]) M.box([x, 0, 30], [0.3, 24, 24], 0, { m: 'black', sub: 1 }); M.box([0, 0, 21], [33, 24, 0.3], 0, { m: 'black', sub: 1 });
    M.box([-46, 0, 27], [14, 13, 15.5], 1.5, { m: 'obInk', sub: 1 }); });
  M.group('nose', () => { M.box([33, 0, 27.5], [15, 14.5, 14.5], 2.2, { m: 'obHull', clip: [[0.62, 0, 0.78, 10], [0, 0.78, 0.62, 16.6], [0, -0.78, 0.62, 16.6], [0.7, 0, -0.71, 14.2], [0.6, 0.8, 0, 15.8], [0.6, -0.8, 0, 15.8]] }); M.box([33, 0, 24], [18, 18, 0.3], 0, { m: 'black', sub: 1 });
    M.box([42, 0, 19.5], [5.5, 6.5, 2.6], 1, { m: 'obDeckD' }); for (const y of [-4, 4]) M.sph([47, y, 20], 1.7, { m: 'obWarm' }); });
  M.group('skin', () => { band('obBand', 0.35, -17, -9); band('obBand', 0.35, -7, -5); band('obDeck', 0.3, -39, 31, [[0, 0, 1, -11.5]]); M.box([-4, 0, 11.5], [33, 9, 2], 1.2, { m: 'obDeckD' });
    M.box([26, 0, 45.6], [1, 7, 0.8], 0.3, { m: 'obDeckD', rot: [0, 48, 0] }); });
  M.group('glass', () => { const wx = 39.2, wz = 35.3; M.box([wx, 0, wz], [7, 9.8, 0.9], 0.8, { m: 'glass', rot: [0, 38.5, 0] }); for (const y of [-3.4, 3.4]) M.box([wx, y, wz + 0.2], [7.4, 0.5, 1.2], 0.3, { m: 'obDeckD', rot: [0, 38.5, 0] }); M.box([wx - 5.6, 0, wz + 4.4], [0.7, 10.4, 1.3], 0.4, { m: 'obDeckD', rot: [0, 38.5, 0] });
    M.box([32, 14.4, 32.4], [4.4, 0.7, 2.8], 0.8, { m: 'glass', sym: 1 }); for (const x of [-20, 7]) { M.box([x, 18, 30.5], [3.4, 0.6, 3.4], 1, { m: 'obDeckD', sym: 1 }); M.box([x, 18.4, 30.5], [2.5, 0.6, 2.5], 0.7, { m: 'glass', sym: 1 }); } });
  M.group('top', () => { M.box([-14, 0, 49.8], [14, 6, 2], 0.9, { m: 'obDeck' }); for (let i = 0; i < 5; i++) M.box([-23 + i * 4.2, 0, 51.8], [1, 4.6, 0.6], 0.1, { m: 'black' }); M.box([10, 0, 49.4], [5, 5, 1], 0.5, { m: 'obDeck' }); M.tor([10, 0, 50.4], 2.6, 0.5, { m: 'gun' }); lamp(M, [3, 0, 49], 1.2, 'redL'); });
  M.group('fin', () => { M.box([-33, 15, 52], [8, 1.2, 11], 0.6, { m: 'obHull', sym: 1, rot: [-14, 0, 0], clip: [[0.74, 0, 0.67, 6]] }); M.box([-36, 17, 58.5], [5, 1.35, 3], 0.6, { m: 'obBand', sym: 1, rot: [-14, 0, 0], clip: [[0.74, 0, 0.67, 1.7]] }); M.box([-41, 14.8, 50], [0.7, 0.9, 1.4], 0.2, { m: 'redL', sym: 1 }); });
  M.group('wing', () => { M.box([4, 25, 33], [10, 9, 2.4], 1.2, { m: 'obDeck', sym: 1 }); });
  // nacelles: vertical ducted thrusters in a pod, exhaust below
  M.group('nac', () => { M.box([4, 36, 31], [19, 8.4, 9], 4.5, { m: 'obGrey', sym: 1 }); M.box([4, 36, 31], [2.4, 8.8, 9.4], 4, { m: 'obBand', sym: 1 }); for (const x of [-6.5, 14]) { M.cyl([x, 36, 38], [x, 36, 42], 5.8, 0.3, { m: 'black', sub: 1, sym: 1 }); } });
  M.group('fan', () => { for (const x of [-6.5, 14]) { M.tor([x, 36, 40], 6, 0.9, { m: 'gun', sym: 1 }); M.sph([x, 36, 38.3], 2, { m: 'steel', sym: 1 }); for (const a of [15, 75, 135]) M.box([x, 36, 38.4], [5.6, 1, 0.3], 0.1, { m: 'steel', sym: 1, rot: [18, 0, a] }); M.cone([x, 36, 23], [x, 36, 19], 5.4, 4.6, { m: 'gun', sym: 1 }); M.cyl([x, 36, 15], [x, 36, 17.4], 4, 0.2, { m: fly ? 'obFlame' : 'black', sym: 1 }); } M.box([22.6, 36, 31], [1.4, 5, 4.4], 1, { m: 'black', sym: 1 }); });
  if (!fly) { M.group('gear', () => { for (const x of [-22, 24]) { M.cap([x, 13, 14], [x, 21, 4], 1.5, { m: 'steel', sym: 1 }); M.cap([x + 6, 12, 13], [x, 20, 5], 0.8, { m: 'gun', sym: 1 }); M.box([x, 21.5, 1.7], [6, 3.4, 1.7], 1, { m: 'gun', sym: 1 }); } });
    M.group('ramp', () => { at(M, [-40, 0, 12], [0, 0, 0], () => { M.box([-12, 0, -5.4], [13.4, 12, 1.1], 0.4, { m: 'obDeck', rot: [0, -26, 0] }); for (let i = 0; i < 6; i++) M.box([-21.6 + i * 3.8, 0, -8.9 + i * 1.85], [0.55, 10.4, 0.7], 0.1, { m: i % 2 ? 'black' : 'hazard', rot: [0, -26, 0] }); }); for (const s of [-1, 1]) M.cap([-41, s * 12.4, 34], [-57, s * 12.4, 5.6], 0.6, { m: 'steel' }); M.box([-33, 0, 40.5], [1, 9, 0.8], 0.2, { m: 'obWarm' }); M.box([-33, 0, 14], [0.8, 11, 0.7], 0.2, { m: 'obWarm' }); });
  } else M.group('ramp', () => { M.box([-39.6, 0, 27], [1.4, 12.6, 15], 0.8, { m: 'obDeck' }); for (let i = 0; i < 5; i++) M.box([-41.2, 0, 17 + i * 5], [0.4, 10, 0.6], 0.1, { m: i % 2 ? 'black' : 'hazard' }); });
  return M;
}

/* ---------- colonist: 0 stand, 1-4 walk (contact, passing, contact, passing), 5 cower, 6 dead ---------- */
function colonist(p) {
  const M = new P25Model('col' + p);
  if (p === 6) { // lying on the back, head +x
    M.with({ m: 'obSuit' }, () => { M.group('b', () => { M.ell([2, 0, 4.4], [9.5, 6.6, 4.2]); M.ell([-7, 0, 4], [5.5, 5.6, 3.8], { k: 3 }); M.cone([-8, 3, 3.8], [-18, 7, 3.2], 3, 2.4, { k: 1.5 }); M.cone([-18, 7, 3.2], [-26, 3.5, 2.8], 2.4, 2, { k: 1 }); M.cone([-8, -3, 3.8], [-26, -6.5, 2.8], 3, 2, { k: 1.5 }); M.cone([9, 5.5, 4], [6, 14, 2.6], 2.3, 1.9, { k: 1.5 }); M.cone([6, 14, 2.6], [14, 18, 2], 1.9, 1.6, { k: 1 }); M.cone([9, -5.5, 4], [0, -13, 2.4], 2.3, 1.7, { k: 1.5 }); }); });
    M.group('h', () => { M.cap([9, 0, 4.4], [14, 0.4, 4.2], 2, { m: 'obSkin' }); M.tor([10.4, 0, 4.4], 3, 1.2, { m: 'obSuit', rot: [0, 80, 0] }); M.ell([17.2, 0.6, 4.8], [4.9, 3.8, 4.2], { m: 'obSkin' }); M.ell([17.4, 0.6, 9], [1.2, 0.8, 0.9], { m: 'obSkin', k: 0.6 }); M.ell([18.6, 0.6, 4], [4.9, 4.5, 4.6], { m: 'obHair', clip: [[-0.62, 0, 0.78, 0.7]] }); for (const y of [-0.9, 2.1]) M.box([18.4, y, 8.5], [0.3, 0.8, 0.3], 0.1, { m: 'obHair' }); });
    M.group('k', () => { M.sph([15.6, 18.6, 1.8], 1.8, { m: 'glove' }); M.sph([-1.4, -14.4, 2], 1.8, { m: 'glove' }); for (const [y, a] of [[3, 14], [-7, -26]]) { M.box([-27.5, y, 3.2], [2.4, 2.2, 2.6], 1.2, { m: 'boot', rot: [a, 0, 0] }); M.box([-29.4, y, 4.8], [1.4, 2.2, 3.8], 1.1, { m: 'boot', rot: [a, 0, 0] }); }
      M.ell([2, 0, 4.4], [9.9, 6.95, 4.55], { m: 'obRefl', clip: [[1, 0, 0, 3.4], [-1, 0, 0, -1.7]] }); M.ell([-4, 0, 4.3], [8, 6.6, 4.5], { m: 'strap', clip: [[1, 0, 0, 1.6], [-1, 0, 0, 0.4]] }); M.box([-3.6, 0, 8.6], [1, 1.4, 0.5], 0.2, { m: 'brass' }); M.box([3, 0, 8.6], [6.5, 0.25, 0.6], 0, { m: 'black', sub: 1 });
      M.cone([-17.8, 7, 3.2], [-19.4, 6.3, 3.1], 2.75, 2.7, { m: 'obRefl' }); M.cone([-19, -5.2, 3.1], [-20.8, -5.6, 3], 2.65, 2.6, { m: 'obRefl' }); });
    M.group('bun', () => { M.box([6, -21, 3.4], [5.4, 4, 3.4], 1.7, { m: 'obBundle', rot: [0, 0, 24] }); M.cap([1.5, -25.5, 2.6], [12.5, -20.5, 2.6], 2.2, { m: 'canvas' }); for (const x of [3.4, 8.6]) M.box([x, -21 + (x - 6) * 0.44, 3.6], [0.5, 4.4, 3.7], 0.4, { m: 'strap', rot: [0, 0, 24] }); });
    return M; }
  const cow = p === 5, ph = p === 1 ? 1 : p === 3 ? -1 : 0, pass = p === 2 ? 1 : p === 4 ? -1 : 0, bz = cow ? -11 : pass ? 0.8 : ph ? -0.8 : 0, lean = cow ? 34 : p ? 9 : 2, hip = 21 + bz;
  // legs: s = +1 right (+y). foot target x, lift
  for (const s of [-1, 1]) { const f = ph * s; let hx = 0, kx, kz, ax, az, toe = 0;
    if (cow) { kx = 8; kz = s > 0 ? 12 : 9; ax = s > 0 ? 3 : -6; az = 3.4; } else if (ph) { ax = f * 9.5; az = f > 0 ? 4 : 6.2; kx = f * 5 + 2.4; kz = 12; toe = f > 0 ? -12 : 26; } else if (pass) { const st = pass * s > 0; ax = st ? 0 : -6.5; az = st ? 3.4 : 10; kx = st ? 1 : 5.4; kz = st ? 12.4 : 14; toe = st ? 0 : 38; } else { ax = s * 1.2; az = 3.4; kx = ax * 0.6 + 1; kz = 12.2; }
    M.group('leg' + s, () => { const y = s * 3.1, w = s * (cow ? 4.6 : 3.5); M.cone([hx, y, hip], [kx, w, kz], 3.3, 2.7, { m: 'obSuit' }); M.cone([kx, w, kz], [ax, w, az + 1.6], 2.7, 2.2, { m: 'obSuit', k: 0.8 }); M.tor([ax * 0.55 + kx * 0.45, w, az * 0.55 + kz * 0.45 + 0.9], 2.3, 0.42, { m: 'obRefl' }); M.cyl([ax, w, az - 0.6], [ax, w, az + 2.4], 2.5, 0.6, { m: 'boot' });
      M.frame([ax, w, az], [0, toe, 0], () => { M.box([ax + 1.5, w, az - 1.4], [3.9, 2.2, 1.9], 1.3, { m: 'boot' }); M.box([ax + 1.6, w, az - 2.9], [4, 2.3, 0.5], 0.3, { m: 'sole' }); }); }); }
  M.frame([0, 0, hip], [0, lean, 0], () => {
    const Z = v => hip + v;
    M.group('tor', () => { M.ell([0, 0, Z(1)], [4.6, 5.8, 4.4], { m: 'obSuit' }); M.ell([0, 0, Z(10)], [5, 7, 8.4], { m: 'obSuit', k: 3 }); M.ell([-0.4, 0, Z(15)], [4, 8, 3.4], { m: 'obSuit', k: 2.5 }); M.box([5, 0, Z(10)], [0.8, 0.22, 7], 0, { m: 'black', sub: 1 }); });
    M.group('belt', () => { M.cyl([0, 0, Z(2.6)], [0, 0, Z(4.6)], 5.9, 0.5, { m: 'strap', clip: [[1, 0, 0, 5.1], [-1, 0, 0, 5.1]] }); M.box([5, 0, Z(3.6)], [0.6, 1.4, 1.2], 0.2, { m: 'brass' }); M.box([1.5, 6.2, Z(1.8)], [2, 1.2, 2.2], 0.6, { m: 'canvas' }); M.box([-0.5, -6.2, Z(1.8)], [1.6, 1.1, 2], 0.6, { m: 'canvas' });
      M.ell([0, 0, Z(9.6)], [5.35, 7.25, 8.6], { m: 'obRefl', clip: [[0, 0, 1, 0.9], [0, 0, -1, 0.9]] }); M.box([5, 3, Z(14)], [0.5, 1.4, 1], 0.2, { m: 'obLineW' }); });
    M.group('pack', () => { M.box([-7.4, 0, Z(9.5)], [3, 4.8, 6], 1.7, { m: 'obBundle' }); M.cap([-7.4, -5.6, Z(17)], [-7.4, 5.6, Z(17)], 2.3, { m: 'canvas' }); for (const y of [-3, 3]) { M.box([-7.5, y, Z(10.5)], [3.3, 0.5, 8.2], 0.4, { m: 'strap' }); M.chain([[4.2, y * 1.2, Z(9)], [3, y * 1.4, Z(17)], [-4, y * 1.3, Z(17.6)]], [0.7, 0.7, 0.7], { m: 'strap' }); } });
    // arms
    for (const s of [-1, 1]) { const f = -ph * s, sh = [-0.4, s * 7.8, Z(15.4)]; let el, ha;
      if (cow) { el = [6, s * 8.8, Z(21)]; ha = [2.5, s * 4.8, Z(26.5)]; } else if (ph) { el = [f * 5 - 1.6, s * 9.6, Z(8.6)]; ha = [f * 9 + 3.4, s * 8.6, Z(f > 0 ? 8.2 : 3.4)]; } else if (pass) { el = [-1.6, s * 10, Z(8.2)]; ha = [3.6, s * 9.4, Z(2.8)]; } else { el = [-1, s * 10, Z(8)]; ha = [2, s * 10, Z(0.6)]; }
      M.group('arm' + s, () => { M.sph(sh, 2.7, { m: 'obSuit' }); M.cone(sh, el, 2.4, 1.95, { m: 'obSuit', k: 0.8 }); M.cone(el, ha, 1.95, 1.6, { m: 'obSuit', k: 0.8 }); M.tor(ha.map((v, i) => v * 0.8 + el[i] * 0.2), 1.75, 0.35, { m: 'strap' }); M.sph(ha, 1.8, { m: 'glove', k: 0.3 }); }); }
    M.frame([0, 0, Z(17)], [0, cow ? 14 : -lean * 0.7 - 12, 0], () => M.group('hd', () => { const h = Z(23.4); M.tor([-0.4, 0, Z(17.6)], 3.2, 1.5, { m: 'obSuit' }); M.cyl([0, 0, Z(16)], [0, 0, h], 2, 0.2, { m: 'obSkin' }); M.ell([0.6, 0, h], [4.1, 3.7, 4.8], { m: 'obSkin' }); M.ell([4.5, 0, h - 0.5], [1.1, 0.8, 1.2], { m: 'obSkin', k: 0.6 }); M.ell([2.6, 0, h - 3.6], [2, 2, 1.6], { m: 'obSkin', k: 1 });
      M.ell([-0.7, 0, h + 1], [4.8, 4.5, 5], { m: 'obHair', clip: [[0.9, 0, -0.44, 0.9]] }); M.ell([1.8, -0.8, h + 4.3], [3, 3.1, 1.6], { m: 'obHair', k: 0.8, rot: [0, 18, 0] }); M.ell([0.3, 4, h - 0.4], [1.1, 0.7, 1.4], { m: 'obSkin', sym: 1 }); M.ell([4.2, 1.5, h + 0.5], [0.5, 0.65, 0.5], { m: 'black', sym: 1 }); M.box([4.4, 1.6, h + 1.6], [0.35, 0.9, 0.25], 0.1, { m: 'obHair', sym: 1 });
      M.tor([1.6, 0, h - 6.2], 3.6, 0.8, { m: 'canvasD', rot: [0, 14, 0] }); }));
  });
  return M;
}

/* ---------- Sunder charge: 0 safe, 1 armed, 2 armed with the lamps off (blink) ---------- */
function charge(st) {
  const M = new P25Model('charge' + st), L1 = ['amber', 'redL', 'obOff'][st], s = st ? 'R' : 0;
  M.group('base', () => { cham(M, [0, 0, 3], [21, 21, 3], 12, { m: 'obDeckD' }, 0.8); cham(M, [0, 0, 7.5], [17.5, 17.5, 2.4], 10, { m: 'gun' }, 0.6); });
  for (let i = 0; i < 4; i++) at(M, [0, 0, 0], [0, 0, 45 + i * 90], () => M.group('ft' + i, () => { M.box([23.5, 0, 2.2], [6, 4.6, 2.2], 0.8, { m: 'hazard', clip: [[0.5, 0, 0.87, 3.4]] }); M.box([20, 0, 8], [2.6, 2.6, 7], 0.8, { m: 'oliveD', rot: [0, -18, 0] }); M.cyl([26, 0, 3], [26, 0, 5], 1.3, 0.3, { m: 'steel' }); M.cap([19.6, 0, 12], [15, 0, 24], 1.2, { m: 'steel' }); }));
  M.group('body', () => { M.cyl([0, 0, 8], [0, 0, 36], 15, 1.2, { m: 'olive' }); M.tor([0, 0, 21.2], 15.1, 0.5, { m: 'black', sub: 1 }); M.cyl([0, 0, 24.5], [0, 0, 32], 15.6, 0.5, { m: 'hazard' }); M.cyl([0, 0, 10], [0, 0, 13], 16, 0.8, { m: 'gun' }); M.cyl([0, 0, 33.5], [0, 0, 36.6], 16, 0.9, { m: 'gun' }); });
  M.group('sl', () => { for (let i = 0; i < 14; i++) { const a = i / 14 * 360; M.box([Math.cos(a * D) * 14.9, Math.sin(a * D) * 14.9, 28.2], [1.3, 1.5, 4.4], 0.1, { m: 'black', rot: [32, 0, a], clip: [[0, Math.sin(32 * D), Math.cos(32 * D), 3.6], [0, -Math.sin(32 * D), -Math.cos(32 * D), 3.6]] }); } });
  M.group('dome', () => { M.ell([0, 0, 36], [13.6, 13.6, 9.5], { m: 'red', clip: [[0, 0, -1, 0]] }); for (const a of [0, 60, 120]) M.box([0, 0, 41], [14, 0.4, 7], 0, { m: 'black', sub: 1, rot: [0, 0, a + 15], clip: [[0, 0, -1, 7]] }); M.ell([0, 0, 35.8], [13.1, 13.1, 9.1], { m: 'obDeckD', clip: [[0, 0, -1, 0]] }); M.cyl([0, 0, 43], [0, 0, 47.4], 5, 0.7, { m: 'gun' }); lamp(M, [0, 0, 47.4], 3.2, L1, 'steel'); for (let i = 0; i < 4; i++) { const a = (45 + i * 90) * D; M.box([Math.cos(a) * 12.6, Math.sin(a) * 12.6, 39.6], [1.9, 1.5, 3.8], 0.6, { m: 'steel', rot: [0, 0, 45 + i * 90] }); } });
  // arming panel toward the camera
  M.group('pan', () => { M.box([0, 15.5, 19], [9.6, 4, 9], 1, { m: 'oliveD' }); M.box([0, 18.4, 28.4], [10.2, 2.6, 0.7], 0.3, { m: 'olive' }); M.box([0, 19.6, 12.2], [7.4, 0.5, 1.6], 0.2, { m: 'black' }); for (let i = 0; i < 4; i++) M.box([-5.1 + i * 3.4, 20, 12.2], [1.1, 0.5, 1], 0.2, { m: 'obGrey' }); });
  if (st) M.group('sc', () => { M.box([0, 19.3, 21], [8.2, 0.8, 5.6], 0.4, { m: 'black' }); M.box([0, 19.9, 21], [7.2, 0.5, 4.6], 0.2, { m: 'obOff' }); const d = 'redL', b = (x, z, a, c) => M.box([x, 20.4, z], [a, 0.2, c], 0.05, { m: d }); for (const x of [-3.8, 3.8]) { b(x, 24, 2, 0.5); b(x, 18, 2, 0.5); b(x - 1.9, 21, 0.5, 2.8); b(x + 1.9, 21, 0.5, 2.8); } b(0, 22.4, 0.5, 0.5); b(0, 19.6, 0.5, 0.5); });
  else scr(M, [0, 19.6, 21], [0, 0, 0], 7.2, 4.6, 0, 7);
  M.group('cab', () => { for (const s of [-1, 1]) hose(M, [[s * 9.5, 16, 15], [s * 15, 13.5, 17], [s * 18, 5, 24], [s * 12, 4, 38.5]], 1, { m: 'obHose' }); });
  return M;
}

/* ---------- specs ---------- */
const memo = f => { const c = {}; return i => c[i] || (c[i] = f(i)); };
const mk = { uplink: memo(uplink), relay: memo(relay), rotor: memo(rotor), post: memo(post), con: memo(console_), lifter: memo(lifter), col: memo(colonist), charge: memo(charge) };
P25SETS.obj = o => {
  const q = +(o.n || 0), Y = (n, fn) => q && q < n ? { k: q, yaw: i => (i % q) / q * Math.PI * 2 } : { k: n, yaw: i => (i % n) / n * Math.PI * 2 };
  const y32 = Y(32), y16 = Y(16), y8 = Y(8), F = +(o.frames || 7), rot = q ? 2 : 10; let dish0, core0, pad0; const zero = () => 0, S = i => '' + i;
  const DS = [0, 0.33, 0.66], drM = memo(j => doors(shelter(0), DS[j]));
  const shM = memo(j => shelter(j));
  const list = [
    { name: 'obj-uplink', cells: 3, model: mk.uplink, key: S, yaw: zero, ppu: 5, meta: { cells: ['waiting (amber)', 'uploading (blue)', 'done (green)'], dish: [...MAST, TOP], beacons: [[33, -30, 16.8], [-31, 31, 16.8]], screen: [-13, 15.2, 27.5] } },
    { name: 'obj-dish', cells: y32.k, yaw: y32.yaw, model: () => dish0 || (dish0 = dish()), ppu: 5, pad: 28, meta: { at: [...MAST, 0], lamp: [22, 0, TOP + 32], note: 'draw with its origin on the ground point uplink + at; true height baked in' } },
    { name: 'obj-relay', cells: 3, model: mk.relay, key: S, yaw: zero, ppu: 5, misc: { det: 0.5 }, meta: { cells: ['dormant', 'awake (blue)', 'online (green)'], sockets: SOCK, rotor: [0, -2, 0], heart: [0, -2, 41] } },
    { name: 'obj-rotor', cells: rot * 3, model: i => mk.rotor(i / rot | 0), key: i => '' + (i / rot | 0), yaw: i => (i % rot) / rot * Math.PI * 2 / 3, ppu: 5, misc: { det: 0.5 }, pad: 36, meta: { at: [0, -2, 0], frames: rot, note: 'cell = state * frames + f; f covers 120 degrees; state as obj-relay' } },
    { name: 'obj-core', cells: y8.k, yaw: y8.yaw, model: () => core0 || (core0 = core()), ppu: 6, meta: { note: 'origin = centre of its foot' } },
    { name: 'obj-post', cells: 3, model: mk.post, key: S, yaw: zero, ppu: 6, meta: { cells: ['case', 'half raised (planting)', 'planted'], lamp: [0, -14, 86] } },
    { name: 'obj-shelter', cells: y16.k, model: () => shM(0), yaw: y16.yaw, ppu: 3.5, misc: { det: 0.6 }, meta: { note: 'the door lamp is baked unlit: draw its light at meta.lamp, red shut, green open', lamp: [49, 24, 64], antenna: [-34, 24, 98.6] } },
    { name: 'obj-shdoor', cells: y16.k * 3, model: i => drM(i / y16.k | 0), key: i => '' + (i / y16.k | 0), yaw: y16.yaw, vis: ['door'], occ: ['main'], ppu: 3.5, layers: 'cnhg', meta: { frames: 'cell = stage * 16 + yaw; stage 0 shut, 1 a third open, 2 two thirds open; fully open = draw nothing. Same origin as obj-shelter' } },
    { name: 'obj-console', cells: 3, model: mk.con, key: S, yaw: zero, ppu: 6, meta: { cells: ['waiting (amber)', 'unlocked (blue)', 'open (green)'] } },
    { name: 'obj-liftpad', cells: 1, model: () => pad0 || (pad0 = liftpad()), yaw: zero, ppu: 5, meta: { lamps: 'k * 45 degrees at radius 58, z 7.8', deck: 5 } },
    { name: 'obj-lifter', cells: y16.k * 2, model: i => mk.lifter(i / y16.k | 0), key: i => '' + (i / y16.k | 0), yaw: y16.yaw, ppu: 3.5, meta: { frames: 'cell = flying * 16 + yaw (0 landed with the ramp down, 1 flying: gear up, thrusters lit)', thrusters: [[-6.5, 36, 15], [14, 36, 15], [-6.5, -36, 15], [14, -36, 15]], ramp: [-62, 0, 0], tail: [[-41, 14.8, 50], [-41, -14.8, 50]] } },
    { name: 'obj-colonist', cells: y16.k * F, model: i => mk.col(i / y16.k | 0), key: i => '' + (i / y16.k | 0), yaw: y16.yaw, ppu: 6, meta: { frames: 'cell = pose * 16 + yaw; pose 0 stand, 1-4 walk, 5 cower, 6 dead; t layer = the coverall', stride: 38 } },
    { name: 'obj-charge', cells: 3, model: mk.charge, key: S, yaw: zero, ppu: 6, meta: { cells: ['safe', 'armed', 'armed, lamp off'], lamp: [0, 0, 50.4], screen: [0, 20, 21] } },
  ];
  if (o.st) for (const s of list) { const m = s.model, k = s.key, y = s.yaw, a = o.st.split(',').map(Number); s.cells = a.length; s.model = i => m(a[i]); if (k) s.key = i => k(a[i]); s.yaw = i => y(a[i]); } // drafts: only these cells
  return p25bakeAll(list, o);
};
if (typeof window !== 'undefined') window.P25OBJ = { uplink, dish, relay, rotor, core, post, shelter, doors, console_, liftpad, lifter, colonist, charge };
})();
