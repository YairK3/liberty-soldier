/* 2.5D set `g-support` (gear pack support, js/05g-support.js): the guns of the three support weapons and what they throw.
     gun-harpoon  TL-3 Tether     stubby air cannon with a cable drum on its right side and a barbed harpoon in the muzzle
     gun-disc     RD-7 Skipjack   flat forked launcher with a saw disc lying in the fork and the stack behind it
     gun-cryo     CS-2 Hoarfrost  white dewar bottle under a frosted lance with a bell nozzle
     sup-dart (32 yaws, flies around z 0), sup-disc (8 steps of its spin, flat), sup-ice (0-2 a frozen body, 3-4 rime round the feet of a
     heavy; modelled for a body of radius 14)
   Bake: node tools/bake/p25-run.mjs g-support with=soldier,guns   (the soldier cuts the guns where he stands in front of them) */
'use strict';
(() => {
const S = [-1, 1], R2 = Math.SQRT1_2;
mat25('spFrost', { col: '#c4dfe8', rough: 0.75, det: 'concrete', wear: 0.2, grime: 0.15 });
mat25('spDewar', { col: '#b9bfc0', rough: 0.35, metal: 0.1, det: 'paint', wear: 0.8 });
mat25('spBlue', { col: '#2f6f93', rough: 0.4, metal: 0.1, det: 'paint', wear: 0.8 });
mat25('spCable', { col: '#c4752a', rough: 0.7, det: 'cloth', wear: 0.2 });
mat25('spIce', { col: '#9fd2ea', rough: 0.07, metal: 0.05, det: 'none', wear: 0.9, grime: 0.25, emis: [0.012, 0.05, 0.075] });
mat25('spIceW', { col: '#dbeff7', rough: 0.35, det: 'concrete', wear: 0.3, grime: 0.2, emis: [0.02, 0.035, 0.045] });
mat25('spEdge', { col: '#cfd4d8', rough: 0.16, metal: 0.9, det: 'metal', wear: 0.4 });
mat25('spHub', { col: '#5a2a06', rough: 0.3, det: 'none', wear: 0, emis: [1.1, 0.5, 0.08] });
mat25('spCold', { col: '#0c3c50', rough: 0.2, det: 'none', wear: 0, emis: [0.12, 0.62, 0.95] });

/* the same small helpers as guns.js (its own are private): boxes by extents, chamfered boxes, tubes along the bore, across and upright */
function kit(M) { const k = {
  b(x0, x1, hw, z0, z1, rd, m, o = {}) { M.box([(x0 + x1) / 2, o.y || 0, (z0 + z1) / 2], [(x1 - x0) / 2, hw, (z1 - z0) / 2], rd, Object.assign({}, o, { m })); },
  ch(x0, x1, hw, z0, z1, ct, cb, rd, m, o = {}) { const hz = (z1 - z0) / 2, c = []; for (const s of S) { if (ct) c.push([0, s * R2, R2, (hw + hz - ct) * R2]); if (cb) c.push([0, s * R2, -R2, (hw + hz - cb) * R2]); } k.b(x0, x1, hw, z0, z1, rd, m, Object.assign({ clip: c }, o)); },
  c(x0, x1, y, z, r, rd, m, o = {}) { M.cyl([x0, y, z], [x1, y, z], r, rd, Object.assign({}, o, { m })); },
  cy(x, y0, y1, z, r, rd, m, o = {}) { M.cyl([x, y0, z], [x, y1, z], r, rd, Object.assign({}, o, { m })); },
  cz(x, y, z0, z1, r, rd, m, o = {}) { M.cyl([x, y, z0], [x, y, z1], r, rd, Object.assign({}, o, { m })); },
  cut(x0, x1, y0, y1, z0, z1, rd = 0.04) { M.box([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], rd, { m: 'gnHole', sub: 1 }); },
  seam(x, hw, z0, z1) { k.cut(x - 0.13, x + 0.13, -hw, hw, z0, z1, 0.02); },
  bolt(x, s, hw, z, r = 0.36) { M.cyl([x, s * (hw - 0.3), z], [x, s * (hw + 0.16), z], r, 0.08, { m: 'steel' }); },
  grip() { M.frame([0, 0, 1.6], [0, 14, 0], () => { k.b(-1.7, 1.6, 1.25, -4.4, 2.2, 0.75, 'gnPoly'); k.b(-1.9, 1.8, 1.35, -5.1, -4.0, 0.35, 'gnDark'); }); },
  guard() { M.cap([1.6, 0, -0.4], [3.7, 0, -0.4], 0.32, { m: 'gnDark' }); M.cap([3.7, 0, -0.4], [4.2, 0, 2], 0.32, { m: 'gnDark' }); M.cap([2.5, 0, 1.8], [2.2, 0, 0.5], 0.26, { m: 'steel' }); },
  hose(pts, r, m = 'gnRub') { M.chain(pts, pts.map(() => r), { m }); },
}; return k; }
function barbs(M, x, z, k) { // the harpoon head: a three-sided point and swept barbs; tip at x
  M.cone([x - 5.5 * k, 0, z], [x, 0, z], 1.25 * k, 0.12, { m: 'spEdge' });
  for (const r of [0, 120, 240]) M.frame([x, 0, z], [r, 0, 0], () => { M.box([x - 4.6 * k, 0, z + 1.5 * k], [2.4 * k, 0.24 * k, 0.75 * k], 0.06, { m: 'spEdge', rot: [0, 26, 0] }); });
}

const G = {};
G.harpoon = { pose: 'rifle', muzzle: [27.5, 0, 4.6], build(M, k) {
  M.group('stock', () => { k.ch(-10.2, -3, 1.6, 2.4, 6.2, 0.9, 0.8, 0.35, 'gnGreen'); k.b(-11.8, -10, 1.8, -0.8, 6.6, 0.55, 'gnRub'); k.seam(-6.4, 2, 2, 6.6); });
  M.group('rec', () => { k.ch(-3.6, 9.4, 2.5, 1.6, 7.4, 1.3, 0.7, 0.3, 'gnGreen'); k.ch(-3.9, -2.8, 2.65, 1.7, 7.5, 1.3, 0.7, 0.25, 'gnYel'); k.seam(0.8, 2.8, 3, 7.6); k.b(2.2, 7.2, 1.2, 7.1, 7.9, 0.2, 'gnDark'); k.cut(3, 6.4, -0.6, 0.6, 7.5, 8.1); for (const s of S) { k.bolt(-1.6, s, 2.5, 4.4); k.bolt(8.4, s, 2.5, 5.4); } });
  k.grip(); k.guard();
  M.group('tank', () => { M.cap([9.4, 0, -0.2], [17.6, 0, -0.2], 2.0, { m: 'gnRedP' }); k.c(11.2, 12, 0, -0.2, 2.16, 0.12, 'gnDark'); k.c(15.4, 16.2, 0, -0.2, 2.16, 0.12, 'gnDark'); k.c(7.2, 8.6, 0, 0, 0.7, 0.15, 'brass'); });
  M.group('drum', () => { // the cable drum: axis across the gun, on its right
    k.cy(3.6, 2.4, 3.2, 3.4, 4.6, 0.25, 'gnDark'); k.cy(3.6, 3.2, 5.9, 3.4, 3.6, 0.1, 'spCable', { disp: '0.16*sin(P.y*13.0)' }); k.cy(3.6, 5.9, 6.7, 3.4, 4.6, 0.25, 'gnRec');
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.3; M.cyl([3.6 + Math.cos(a) * 2.9, 5.6, 3.4 + Math.sin(a) * 2.9], [3.6 + Math.cos(a) * 2.9, 7.0, 3.4 + Math.sin(a) * 2.9], 0.85, 0.05, { m: 'gnHole', sub: 1 }); }
    k.cy(3.6, 6.4, 7.5, 3.4, 1.2, 0.25, 'gnYel'); M.cap([3.6, 7.3, 3.4], [6.2, 7.3, 5.4], 0.45, { m: 'steel' }); M.cap([6.2, 7.2, 5.4], [6.2, 8.6, 5.4], 0.6, { m: 'gnPoly' }); });
  M.group('line', () => { k.hose([[6.6, 4.4, 5.6], [11, 3.6, 7.2], [16, 2.0, 7.6], [20.6, 0.4, 7.2]], 0.42, 'spCable'); M.tor([16, 2.0, 7.6], 0.85, 0.28, { m: 'steel', rot: [0, 90, 0] }); });
  M.group('brl', () => { k.c(9, 20.6, 0, 4.6, 2.05, 0.2, 'gnBar'); for (const x of [10.2, 14.6, 19.6]) k.c(x - 0.7, x + 0.7, 0, 4.6, 2.5, 0.25, 'gnDark'); k.c(20, 21.6, 0, 4.6, 2.75, 0.35, 'gnYel'); M.cyl([19, 0, 4.6], [22.4, 0, 4.6], 1.6, 0, { m: 'gnHole', sub: 1 }); for (const s of S) k.b(11.4, 18.6, 0.25, 4.2, 5.2, 0.08, 'gnRec', { y: s * 2.1 }); });
  M.group('head', () => { k.c(12, 23.6, 0, 4.6, 0.75, 0.1, 'steel'); barbs(M, 28.4, 4.6, 1.15); });
} };
G.disc = { pose: 'heavy', muzzle: [27, 0, 4.8], build(M, k) {
  M.group('stock', () => { for (const s of S) M.cap([-9.6, s * 1.5, 4.4], [-3, s * 1.9, 4.6], 0.65, { m: 'gnBar' }); k.b(-11.2, -9.2, 2.6, 0.6, 6.8, 0.55, 'gnRub'); });
  M.group('rec', () => { k.ch(-4, 8, 3.0, 1.4, 6.2, 1.2, 0.8, 0.35, 'gnRec'); k.seam(6.4, 3.3, 1.2, 6.5); k.ch(-4.3, -3.2, 3.15, 1.6, 6.3, 1.2, 0.8, 0.25, 'gnYel'); for (const s of S) { k.bolt(-2, s, 3.0, 3.4, 0.45); k.b(0, 5.2, 0.25, 3, 4.4, 0.08, 'gnDark', { y: s * 3 }); } });
  k.grip(); k.guard();
  M.group('stack', () => { k.cz(2.2, 0, 5.8, 6.6, 5.0, 0.2, 'gnDark'); for (let i = 0; i < 4; i++) { k.cz(2.2, 0, 6.75 + i * 0.95, 7.3 + i * 0.95, 4.5, 0.1, 'spEdge'); k.cz(2.2, 0, 6.6 + i * 0.95, 6.8 + i * 0.95, 3.6, 0, 'gnHole'); } k.cz(2.2, 0, 10.3, 11.2, 3.1, 0.35, 'gnYel'); k.cz(2.2, 0, 10.8, 11.7, 1.2, 0.2, 'gnDark'); for (const a of [40, 140, 220, 320]) { const c = Math.cos(a * Math.PI / 180) * 5, n = Math.sin(a * Math.PI / 180) * 5; k.cz(2.2 + c, n, 5.8, 10.8, 0.5, 0.15, 'gnBar'); } });
  M.group('fork', () => { k.b(7.2, 11.5, 4.6, 2.6, 5.6, 0.5, 'gnDark'); for (const s of S) { k.ch(9.6, 25.6, 1.0, 2.9, 6.4, 0.45, 0.4, 0.25, 'gnRec', { y: s * 6.1 }); k.b(10.4, 25, 0.25, 4.4, 5.2, 0.08, 'gnHeat', { y: s * 5.1 }); k.b(24.4, 26.4, 1.15, 2.6, 6.7, 0.35, 'gnYel', { y: s * 6.1 }); for (const x of [13, 17, 21]) k.cz(x, s * 6.1, 6.0, 6.9, 0.65, 0.12, 'steel'); M.cone([9.2, s * 3.6, 4.2], [12, s * 6, 4.4], 1.5, 1.1, { m: 'gnDark' }); } });
  M.group('disc', () => { k.cz(17.4, 0, 4.45, 5.15, 5.2, 0.12, 'spEdge'); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; M.box([17.4 + Math.cos(a) * 5.2, Math.sin(a) * 5.2, 4.8], [0.75, 0.75, 0.3], 0.02, { m: 'spEdge', rot: [0, 0, i * 30 + 28] }); } k.cz(17.4, 0, 4.2, 5.5, 2.5, 0.2, 'gnDark'); k.cz(17.4, 0, 5.2, 5.75, 1.3, 0.15, 'spHub'); });
  M.group('hand', () => { k.b(8.4, 14.6, 1.6, 0.8, 2.6, 0.5, 'gnPoly'); k.hose([[-1, 2.8, 2.6], [3, 4.4, 1.2], [8, 4.4, 2.2]], 0.5, 'copper'); });
} };
G.cryo = { pose: 'rifle', muzzle: [27, 0, 4.6], build(M, k) {
  M.group('stock', () => { M.cap([-9.6, 0, 5], [-3, 0, 5], 0.8, { m: 'gnBar' }); M.cap([-9.6, 0, 0.8], [-3, 0, 2.6], 0.65, { m: 'gnBar' }); k.b(-11, -9.2, 1.8, -0.8, 6.6, 0.5, 'gnRub'); });
  M.group('rec', () => { k.ch(-3.6, 7.6, 2.3, 1.7, 7.0, 1.2, 0.7, 0.3, 'spDewar'); k.ch(-1.6, 3, 2.42, 3.2, 7.1, 1.2, 0, 0.2, 'spBlue'); k.seam(5, 2.6, 3, 7.3); for (const s of S) { k.bolt(-2.6, s, 2.3, 4.4); k.bolt(6.6, s, 2.3, 4.4); } k.cy(5.9, -3.1, -2, 5, 1.3, 0.25, 'gnBar'); k.cy(5.9, -3.35, -3, 5, 0.95, 0.05, 'spCold'); });
  k.grip(); k.guard();
  M.group('dewar', () => { M.cap([2.6, 5.4, 3.4], [13.4, 5.4, 3.4], 3.3, { m: 'spDewar' }); for (const x of [3.6, 12.2]) k.c(x - 0.5, x + 0.5, 5.4, 3.4, 3.5, 0.2, 'gnDark'); k.c(7.2, 9.4, 5.4, 3.4, 3.38, 0.05, 'spBlue'); k.c(16.4, 18, 5.4, 3.4, 1.0, 0.2, 'brass'); k.cz(8.2, 5.4, 6.4, 7.7, 0.9, 0.2, 'brass'); M.tor([8.2, 5.4, 7.9], 1.2, 0.3, { m: 'spBlue' }); for (const x of [3.6, 12.2]) k.b(x - 0.45, x + 0.45, 1.6, 2.6, 5, 0.2, 'gnDark', { y: 2.6 }); });
  M.group('rime', () => { M.ell([14.6, 5.2, 4.6], [2.0, 2.4, 1.9], { m: 'spFrost', disp: '0.35*sin(P.x*3.1)*sin(P.y*2.7+P.z*2.2)' }); M.ell([21, 0, 6.3], [3.4, 1.7, 0.9], { m: 'spFrost', disp: '0.3*sin(P.x*3.7)*sin(P.y*4.1)' }); for (const [x, y, l] of [[16, 5.6, 1.8], [14.2, 6.4, 2.4], [19.2, 0.4, 2.0], [21.4, -0.5, 1.4]]) M.cone([x, y, 2.8], [x + 0.2, y, 2.8 - l], 0.5, 0.06, { m: 'spIce' }); });
  M.group('lance', () => { k.hose([[17.6, 5.4, 3.4], [19.2, 4.6, 3.8], [19.0, 2.8, 4.4], [17.4, 1.4, 4.6]], 0.7, 'copper'); k.c(7.4, 21, 0, 4.6, 1.3, 0.1, 'gnBar'); for (let i = 0; i < 6; i++) M.tor([9.6 + i * 1.3, 0, 4.6], 1.75, 0.5, { m: i % 2 ? 'copper' : 'spBlue', rot: [0, 90, 0] }); k.b(8.4, 15, 1.4, 0.8, 2.9, 0.45, 'gnPoly', { y: -0.8 }); });
  M.group('bell', () => { k.c(20, 21.4, 0, 4.6, 2.2, 0.25, 'gnDark'); M.cone([21.2, 0, 4.6], [26, 0, 4.6], 1.5, 3.3, { m: 'spDewar' }); M.cone([22.6, 0, 4.6], [27.2, 0, 4.6], 1.0, 2.9, { m: 'gnHole', sub: 1 }); M.box([30.2, 0, 4.6], [3.2, 5, 5], 0, { m: 'gnHole', sub: 1 }); M.tor([26.7, 0, 4.6], 3.05, 0.42, { m: 'spBlue', rot: [0, 90, 0] }); k.c(22.2, 23.2, 0, 4.6, 1.2, 0.2, 'spCold'); });
} };

/* ---------- what they throw ---------- */
function dart(M) { M.group('d', () => { M.cyl([-9, 0, 0], [6, 0, 0], 0.72, 0.1, { m: 'steel' }); barbs(M, 11, 0, 1.15); M.cyl([-5.4, 0, 0], [-3.6, 0, 0], 1.15, 0.15, { m: 'gnYel' }); M.tor([-10, 0, 0], 1.0, 0.32, { m: 'steel', rot: [90, 0, 0] }); for (const r of [60, 180, 300]) M.frame([0, 0, 0], [r, 0, 0], () => M.box([-7.2, 0, 1.7], [1.5, 0.16, 1.1], 0.05, { m: 'gnRec', rot: [0, -20, 0] })); }); }
function disc(M) { M.group('d', () => { M.cyl([0, 0, -0.5], [0, 0, 0.5], 6.6, 0.14, { m: 'spEdge' }); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; M.box([Math.cos(a) * 6.6, Math.sin(a) * 6.6, 0], [1, 1, 0.42], 0.02, { m: 'spEdge', rot: [0, 0, i * 30 + 28] }); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; M.cyl([Math.cos(a) * 4.6, Math.sin(a) * 4.6, -2], [Math.cos(a) * 4.6, Math.sin(a) * 4.6, 2], 1.15, 0, { m: 'gnHole', sub: 1 }); } M.cyl([0, 0, -0.9], [0, 0, 0.95], 3.0, 0.25, { m: 'gnDark' }); M.cyl([0, 0, 0.6], [0, 0, 1.3], 1.6, 0.2, { m: 'spHub' }); }); }
function rnd(s) { let a = s * 7919 + 13; return () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }; }
/* one crystal: a six-sided prism with a slanted chisel tip, standing at x, y and leaning by (tx, ty) degrees */
function crystal(M, x, y, r, h, tx, ty, tz, m) { M.frame([x, y, 0], [tx, ty, tz], () => { M.box([x, y, h / 2 - 1], [r, r * 0.9, h / 2 + 1], 0.12, { m, clip: [[0.5, 0.866, 0, r * 0.93], [-0.5, 0.866, 0, r * 0.93], [0.5, -0.866, 0, r * 0.93], [-0.5, -0.866, 0, r * 0.93], [0.62, 0.2, 0.76, h * 0.36], [-0.7, -0.24, 0.67, h * 0.38]] }); }); }
function ice(M, i) { const q = rnd(i + 3);
  if (i < 3) { // a body frozen solid: a leaning cluster that hides most of it, smaller shards round the foot
    M.group('core', () => { crystal(M, 0, 0, 8.2, 25 + i * 2, 5, -6, 20 + i * 40, 'spIce'); });
    M.group('mid', () => { for (let k = 0; k < 6; k++) { const a = (k + q() * 0.5) / 6 * Math.PI * 2, d = 7 + q() * 2; crystal(M, Math.cos(a) * d, Math.sin(a) * d, 3.8 + q() * 1.6, 13 + q() * 9, -Math.sin(a) * (14 + q() * 12), Math.cos(a) * (14 + q() * 12), q() * 60, k % 3 ? 'spIce' : 'spIceW'); } });
    M.group('foot', () => { for (let k = 0; k < 9; k++) { const a = (k + q() * 0.6) / 9 * Math.PI * 2, d = 12.5 + q() * 2.5; crystal(M, Math.cos(a) * d, Math.sin(a) * d, 1.7 + q() * 1.2, 5 + q() * 6, -Math.sin(a) * 34, Math.cos(a) * 34, q() * 60, k % 2 ? 'spIce' : 'spIceW'); } });
  } else M.group('rime', () => { for (let k = 0; k < 15; k++) { const a = (k + q() * 0.7) / 15 * Math.PI * 2, d = 11.5 + q() * 4; crystal(M, Math.cos(a) * d, Math.sin(a) * d, 1.2 + q() * 1.4, 4 + q() * 8, -Math.sin(a) * (10 + q() * 30), Math.cos(a) * (10 + q() * 30), q() * 60, k % 2 ? 'spIce' : 'spIceW'); } });
}

const memo = {};
function gun(id) { if (memo[id]) return memo[id]; const M = new P25Model('gun-' + id); M.L('gun'); M.move(RIG25.pose[G[id].pose].gun, () => G[id].build(M, kit(M))); if (window.P25SOL && P25SOL.body) P25SOL.body(M, G[id].pose, 'm'); return memo[id] = M; }
function one(name, f, per) { const c = {}; return i => { const k = per ? i : 0; if (!c[k]) { c[k] = new P25Model(name + k); f(c[k], k); } return c[k]; }; }
P25SETS['g-support'] = o => p25bakeAll([
  ...Object.keys(G).map(id => ({ name: 'gun-' + id, cells: 32, yaw: yaw25(32), ppu: 6, ss: 2, dust: 0.12, layers: 'cnhgs', vis: ['gun'], get occ() { return gun(id).layers.body ? ['body'] : []; }, ctx: [], model: () => gun(id),
    meta: { pose: G[id].pose, muzzle: G[id].muzzle.map((v, i) => +(v + RIG25.pose[G[id].pose].gun[i]).toFixed(2)), eject: null, over: 0, angles: 32 } })),
  { name: 'sup-dart', cells: 32, yaw: yaw25(32), ppu: 6, layers: 'cnhs', vis: ['main'], model: one('dart', dart) },
  { name: 'sup-disc', cells: 8, yaw: i => i / 8 * Math.PI / 6, ppu: 6, layers: 'cnhgs', vis: ['main'], model: one('disc', disc) },
  { name: 'sup-ice', cells: 5, yaw: () => 0, key: i => 'k' + i, ppu: 6, layers: 'cnhs', vis: ['main'], model: one('ice', ice, 1) },
], o);
})();
