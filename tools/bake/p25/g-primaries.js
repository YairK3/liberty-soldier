/* Gear pack: primaries. Set `g-primaries`: gun-needle (NR-6 Tally), gun-boltgun (XB-1 Quietus), gun-ember (HC-4 Ember), 32 yaws each, in the
   gun frame of guns.js (origin = trigger hand, bore along +x, +y its right side, z up), and prim-bolt, a crossbow bolt stuck in the ground (16).
   node tools/bake/p25-run.mjs g-primaries with=soldier,guns [only=gun-ember]   then   python3 tools/bake/p25-fit.py g-primaries */
(() => {
  'use strict';
  mat25('gpTeal', { col: '#2f6f6c', rough: 0.42, metal: 0.1, det: 'plate', wear: 0.8 });
  mat25('gpTealD', { col: '#1f4644', rough: 0.55, metal: 0.1, det: 'plate', wear: 0.6 });
  mat25('gpDart', { col: '#59430c', rough: 0.2, det: 'none', wear: 0, emis: [0.95, 0.62, 0.08] });
  mat25('gpRed', { col: '#5a0d08', rough: 0.2, det: 'none', wear: 0, emis: [1.0, 0.08, 0.03] });
  mat25('gpLimb', { col: '#3c4247', rough: 0.38, metal: 0.2, det: 'plate', wear: 0.9 });
  mat25('gpLeaf', { col: '#55602f', rough: 0.6, det: 'plate', wear: 0.6 });
  mat25('gpLeafD', { col: '#394122', rough: 0.72, det: 'poly', wear: 0.4 });
  mat25('gpString', { col: '#c9c3ae', rough: 0.7, det: 'cloth', wear: 0 });
  mat25('gpRust', { col: '#a2512a', rough: 0.46, metal: 0.15, det: 'plate', wear: 0.9 });
  mat25('gpCoal', { col: '#4a1204', rough: 0.3, det: 'none', wear: 0, emis: [1.0, 0.3, 0.03] });
  mat25('gpScorch', { col: '#4d3b36', rough: 0.4, metal: 0.8, det: 'metal', wear: 0.8 });

  const S = [-1, 1], R2 = Math.SQRT1_2;
  function kit(M) { // the shorthand of guns.js (it keeps its own private)
    const k = {
      b(x0, x1, hw, z0, z1, rd, m, o = {}) { M.box([(x0 + x1) / 2, o.y || 0, (z0 + z1) / 2], [(x1 - x0) / 2, hw, (z1 - z0) / 2], rd, Object.assign({}, o, { m })); },
      ch(x0, x1, hw, z0, z1, ct, cb, rd, m, o = {}) { const hz = (z1 - z0) / 2, c = []; for (const s of S) { if (ct) c.push([0, s * R2, R2, (hw + hz - ct) * R2]); if (cb) c.push([0, s * R2, -R2, (hw + hz - cb) * R2]); } k.b(x0, x1, hw, z0, z1, rd, m, Object.assign({ clip: c }, o)); },
      c(x0, x1, y, z, r, rd, m, o = {}) { M.cyl([x0, y, z], [x1, y, z], r, rd, Object.assign({}, o, { m })); },
      cy(x, y0, y1, z, r, rd, m) { M.cyl([x, y0, z], [x, y1, z], r, rd, { m }); },
      cz(x, y, z0, z1, r, rd, m) { M.cyl([x, y, z0], [x, y, z1], r, rd, { m }); },
      cut(x0, x1, y0, y1, z0, z1, rd = 0.04, m = 'gnHole') { M.box([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], rd, { m, sub: 1 }); },
      seam(x, hw, z0, z1, w = 0.13) { k.cut(x - w, x + w, -hw, hw, z0, z1, 0.02); },
      bore(x, y, z, r, d = 2.5) { M.cyl([x - d, y, z], [x + 0.6, y, z], r, 0, { m: 'gnHole', sub: 1 }); },
      bolt(x, s, hw, z, r = 0.36, m = 'steel') { M.cyl([x, s * (hw - 0.3), z], [x, s * (hw + 0.16), z], r, 0.08, { m }); },
      rail(x0, x1, z, hw = 0.95) { k.b(x0, x1, hw * 0.72, z - 0.25, z + 0.28, 0.06, 'gnDark'); for (let x = x0 + 0.45; x < x1 - 0.2; x += 1.35) k.b(x - 0.36, x + 0.36, hw, z + 0.18, z + 0.7, 0.1, 'gnDark'); },
      grip(m = 'gnPoly', a = 14) { M.frame([0, 0, 1.6], [0, a, 0], () => { k.b(-1.7, 1.6, 1.25, -4.4, 2.2, 0.75, m); k.b(-1.9, 1.8, 1.35, -5.1, -4.0, 0.35, 'gnDark'); for (const z of [-2.8, -1.4, 0]) k.cut(1.35, 2, -1.4, 1.4, z - 0.14, z + 0.14, 0.02); }); },
      guard(x1 = 4.2, z = -0.4) { M.cap([1.6, 0, z], [x1 - 0.5, 0, z], 0.32, { m: 'gnDark' }); M.cap([x1 - 0.5, 0, z], [x1, 0, 2], 0.32, { m: 'gnDark' }); M.cap([2.5, 0, 1.8], [2.2, 0, 0.5], 0.26, { m: 'steel' }); },
    };
    return k;
  }

  const G = {};
  /* ---------- NR-6 Tally: teal needle rifle. A long glass hopper of glowing darts lies on top, two thin needle barrels in a cage, a trigger
     box with a red lamp and a whip antenna on the left: that is the thing that sets the darts off ---------- */
  G.needle = { pose: 'rifle', muzzle: [28.0, 0, 4.0], eject: [2.6, 2.4, 4.6], build(M, k) {
    M.group('stock', () => { k.ch(-10.6, -2.8, 1.5, 2.4, 5.8, 1.0, 0.8, 0.35, 'gpTealD'); k.cut(-9.2, -4.8, -2, 2, 3.3, 4.6, 0.5); k.b(-12.0, -10.3, 1.65, -0.8, 6.2, 0.55, 'gnRub'); });
    M.group('rec', () => {
      k.ch(-3.6, 11.0, 2.2, 1.7, 6.4, 1.1, 0.7, 0.3, 'gpTeal'); k.ch(-2.2, 9.0, 1.8, 0.9, 2.4, 0, 0.5, 0.3, 'gnDark'); k.b(-3.9, -3.0, 2.3, 2.0, 6.2, 0.3, 'gnYel');
      k.seam(0.2, 2.5, 2.9, 7); k.seam(7.2, 2.5, 2.9, 7); k.cut(1.4, 4.4, 1.7, 2.7, 3.6, 5.0, 0.15); k.b(1.6, 4.2, 0.3, 3.8, 4.8, 0.1, 'steel', { y: 1.6 });
      for (const s of S) { k.bolt(-1.8, s, 2.2, 3.4); k.bolt(9.8, s, 2.2, 3.4); }
    });
    k.grip('gnPoly'); k.guard();
    M.group('hopper', () => { // the dart hopper: open cage, eight glowing darts abreast in two rows
      k.ch(-1.8, 11.8, 2.0, 6.2, 7.2, 0.3, 0, 0.2, 'gnDark');
      for (let i = 0; i < 8; i++) { const x = -0.7 + i * 1.55; for (const s of S) { k.cy(x, s * 0.25, s * 1.75, 8.1, 0.5, 0.15, 'gpDart'); } k.b(x + 0.6, x + 0.95, 2.05, 7.0, 9.1, 0.12, 'gnRec'); }
      for (const s of S) k.b(-1.8, 11.8, 0.22, 8.9, 9.5, 0.1, 'gnRec', { y: s * 1.85 }); k.b(-2.3, -1.4, 2.1, 6.4, 9.7, 0.35, 'gpTeal'); k.b(11.4, 12.6, 2.1, 6.0, 9.7, 0.4, 'gpTeal'); k.b(-1.8, 11.8, 0.3, 9.0, 9.6, 0.1, 'gnRec');
    });
    M.group('brl', () => {
      k.ch(10.8, 14.4, 2.2, 1.6, 6.2, 1.1, 0.9, 0.3, 'gpTealD');
      for (const s of S) k.c(13, 26.8, s * 0.95, 4.0, 0.62, 0.08, 'gnBar');
      for (const x of [15.4, 18.2, 21.0, 23.8]) { k.b(x - 0.35, x + 0.35, 2.15, 2.4, 5.6, 0.45, 'gnDark'); }
      for (const s of S) { M.cap([14, s * 1.95, 2.7], [24.4, s * 1.95, 2.7], 0.34, { m: 'gnRec' }); M.cap([14, s * 1.95, 5.3], [24.4, s * 1.95, 5.3], 0.34, { m: 'gnRec' }); }
      k.ch(24.8, 28.0, 2.05, 2.7, 5.3, 0.6, 0.6, 0.25, 'gnDark'); for (const s of S) k.bore(28.0, s * 0.95, 4.0, 0.42); k.b(25.6, 26.4, 2.15, 2.6, 5.4, 0.2, 'gnYel'); k.b(14.4, 19.0, 1.4, 0.4, 2.4, 0.5, 'gnPoly');
    });
    M.group('box', () => { k.ch(4.6, 9.2, 1.0, 2.9, 6.2, 0.4, 0.4, 0.25, 'gnRec', { y: -3.0 }); M.sph([8.0, -3.4, 6.3], 0.72, { m: 'gpRed' }); k.b(5.2, 6.8, 0.6, 6.0, 6.6, 0.1, 'gnYel', { y: -3.1 }); M.cap([5.0, -3.6, 5.8], [2.8, -4.4, 12.6], 0.2, { m: 'gnDark' }); M.sph([2.8, -4.4, 12.7], 0.45, { m: 'gpRed' }); });
  } };
  /* ---------- XB-1 Quietus: olive crossbow. Two swept limbs with cams, pale string drawn back to the latch, a bolt with yellow vanes on the
     rail, a small scope, a stirrup in front ---------- */
  G.boltgun = { pose: 'rifle', muzzle: [25.0, 0, 6.0], eject: null, build(M, k) {
    M.group('stock', () => { k.ch(-11.4, -2.6, 1.45, 2.4, 5.6, 0.9, 0.6, 0.35, 'gpLeaf'); k.cut(-9.8, -5.2, -2, 2, 3.0, 4.2, 0.5); k.ch(-9.4, -4.6, 1.2, 5.4, 6.7, 0.7, 0, 0.3, 'gpLeafD'); k.b(-12.9, -11.1, 1.65, -1.2, 6.0, 0.55, 'gnRub'); });
    M.group('rec', () => { k.ch(-3.2, 9.4, 1.9, 1.7, 5.4, 0.6, 0.7, 0.3, 'gnRec'); k.ch(-2.4, 5.6, 2.05, 3.4, 6.4, 0.8, 0, 0.25, 'gpLeaf'); k.b(-3.5, -2.7, 2.1, 2.0, 6.0, 0.3, 'gnYel'); for (const s of S) { k.bolt(-1.4, s, 2.05, 4.2); k.bolt(8.2, s, 1.9, 3.2); } M.cap([0.6, 2.0, 5.0], [-1.8, 3.9, 5.4], 0.42, { m: 'steel' }); M.sph([-2.0, 4.0, 5.5], 0.8, { m: 'gnDark' }); });
    k.grip('gpLeafD', 12); k.guard();
    M.group('rail', () => { k.ch(5.2, 21.0, 1.35, 2.4, 5.4, 0.3, 0.8, 0.25, 'gpLeaf'); k.cut(5.4, 21.6, -0.42, 0.42, 5.0, 6, 0.1); for (const x of [10.6, 13.4]) k.seam(x, 1.6, 3, 5.8); k.ch(9.6, 15.4, 1.75, 1.0, 3.6, 0, 0.9, 0.35, 'gpLeafD'); });
    M.group('shot', () => { k.c(4.6, 22.6, 0, 5.9, 0.36, 0.05, 'gnBar'); M.cone([22.4, 0, 5.9], [25.4, 0, 5.9], 0.72, 0.08, { m: 'gnBlade' }); for (const s of S) k.b(5.2, 8.0, 0.55, 5.8, 6.05, 0.04, 'gnYel', { y: s * 0.75 }); k.b(5.2, 8.0, 0.12, 5.9, 7.1, 0.04, 'gnYel'); });
    M.group('head', () => { k.ch(18.2, 21.4, 2.7, 2.2, 5.6, 0.7, 0.8, 0.35, 'gnDark'); for (const s of S) { k.bolt(19.8, s, 2.7, 3.8, 0.5); k.b(18.6, 21.0, 0.3, 4.4, 5.0, 0.1, 'gnYel', { y: s * 2.62 }); } M.tor([22.6, 0, 3.4], 1.9, 0.36, { m: 'steel', rot: [0, 0, 0] }); });
    M.group('limbs', () => { for (const s of S) {
      M.chain([[20.2, s * 2.4, 3.9], [19.4, s * 6.2, 3.95], [17.0, s * 9.8, 4.0], [13.8, s * 12.2, 4.0]], [0.95, 0.85, 0.7, 0.55], { m: 'gpLimb' });
      M.chain([[20.0, s * 2.4, 4.9], [19.2, s * 6.2, 4.8], [16.8, s * 9.8, 4.7], [13.8, s * 12.2, 4.6]], [0.5, 0.45, 0.4, 0.35], { m: 'gnBar' });
      M.cyl([13.4, s * 12.4, 3.5], [13.4, s * 12.4, 5.3], 1.45, 0.25, { m: 'gnDark' }); M.cyl([13.4, s * 12.4, 5.2], [13.4, s * 12.4, 5.6], 0.7, 0.1, { m: 'gnYel' }); } });
    M.group('string', () => { for (const s of S) M.cap([13.2, s * 13.2, 5.0], [4.6, 0, 5.9], 0.24, { m: 'gpString' }); });
    M.group('scope', () => { for (const x of [-0.4, 3.6]) k.b(x - 0.5, x + 0.5, 0.8, 6.0, 7.8, 0.2, 'gnDark'); k.c(-2.8, 6.0, 0, 8.6, 1.05, 0.1, 'gnPoly'); k.c(5.2, 7.6, 0, 8.6, 1.55, 0.3, 'gnPoly'); k.c(7.3, 7.7, 0, 8.6, 1.15, 0.05, 'gnGlass'); k.c(-3.8, -2.2, 0, 8.6, 1.35, 0.3, 'gnRub'); k.cz(1.6, 0, 9.4, 10.5, 0.7, 0.2, 'gnDark'); });
    M.group('quiver', () => { k.b(10.0, 11.0, 0.9, 0.2, 1.8, 0.2, 'gnDark', { y: 1.9 }); for (let i = 0; i < 3; i++) { const y = 2.3 + i * 0.95; k.c(6.4, 15.6, y, 0.9, 0.3, 0.05, 'gnBar'); M.cone([15.4, y, 0.9], [17.0, y, 0.9], 0.5, 0.06, { m: 'gnBlade' }); k.b(6.6, 8.4, 0.16, 0.5, 1.6, 0.04, 'gnYel', { y }); } });
  } };
  /* ---------- HC-4 Ember: rust-red heat carbine. No magazine: a coal chamber glows through three windows, twin exhaust stacks lean back
     from the receiver, copper heat pipes feed a short ribbed barrel with a scorched bell ---------- */
  G.ember = { pose: 'rifle', muzzle: [22.6, 0, 4.4], eject: null, build(M, k) {
    M.group('stock', () => { k.ch(-9.8, -3, 1.6, 2.2, 6.0, 1.0, 0.8, 0.35, 'gnDark'); k.seam(-7.6, 1.9, 1.8, 6.4); k.seam(-6.6, 1.9, 1.8, 6.4); k.b(-11.2, -9.5, 1.7, -0.8, 6.3, 0.55, 'gnRub'); });
    M.group('rec', () => {
      k.ch(-3.6, 9.6, 2.5, 1.5, 7.0, 1.3, 0.8, 0.3, 'gpRust'); k.ch(-3.9, -2.8, 2.6, 1.7, 7.0, 1.3, 0.8, 0.25, 'gnDark'); k.seam(-0.4, 2.8, 2.4, 7.4);
      k.cut(1.0, 8.4, -3, -1.6, 3.2, 5.8, 0.25); k.cut(1.0, 8.4, 1.6, 3, 3.2, 5.8, 0.25); k.c(0.8, 8.6, 0, 4.5, 1.95, 0.2, 'gpCoal');
      for (const x of [3.3, 6.1]) k.ch(x - 0.35, x + 0.35, 2.55, 2.6, 6.6, 1.2, 0, 0.1, 'gpScorch');
      for (const s of S) { k.bolt(-1.8, s, 2.5, 3.4, 0.45); k.bolt(9.0, s, 2.5, 2.6, 0.45); }
      k.ch(0.2, 6.6, 1.3, 6.8, 7.8, 0.4, 0, 0.2, 'gnDark'); k.b(0.8, 6.0, 0.5, 7.5, 8.0, 0.1, 'gpCoal'); for (const x of [2.0, 3.4, 4.8]) k.b(x - 0.14, x + 0.14, 0.75, 7.6, 8.15, 0.05, 'gnDark');
    });
    k.grip('gnPoly', 12); k.guard();
    M.group('stacks', () => { for (const s of S) { M.cyl([-0.6, s * 1.9, 6.2], [-4.4, s * 3.0, 10.8], 1.0, 0.15, { m: 'gpScorch' }); M.cyl([-3.9, s * 2.85, 10.2], [-4.7, s * 3.1, 11.2], 1.3, 0.2, { m: 'gnDark' }); M.sph([-4.75, s * 3.1, 11.3], 0.72, { m: 'gpCoal' }); } });
    M.group('brl', () => {
      k.c(9.2, 20.4, 0, 4.4, 1.5, 0.1, 'gpScorch'); k.c(9.4, 18.6, 0, 4.4, 1.75, 0.05, 'gpCoal'); for (let i = 0; i < 6; i++) k.c(9.7 + i * 1.5, 10.65 + i * 1.5, 0, 4.4, 2.6 - i * 0.1, 0.2, i % 2 ? 'gnBar' : 'gnDark');
      k.c(18.6, 22.6, 0, 4.4, 2.35, 0.3, 'gpScorch'); k.c(18.4, 19.4, 0, 4.4, 2.6, 0.2, 'gpRust'); k.bore(22.6, 0, 4.4, 1.55, 3.2); k.c(19.2, 19.8, 0, 4.4, 1.2, 0.1, 'gpCoal'); for (const a of [30, 90, 150]) { const y = Math.cos(a * Math.PI / 180) * 2.4, z = 4.4 + Math.sin(a * Math.PI / 180) * 2.4; M.box([20.9, y, z], [0.7, 0.4, 0.4], 0.15, { m: 'gnHole', sub: 1 }); }
      for (const s of S) M.chain([[7.6, s * 2.2, 6.2], [9.8, s * 2.7, 6.7], [15.6, s * 2.5, 6.4], [18.8, s * 1.9, 5.8]], [0.42, 0.42, 0.42, 0.42], { m: 'copper' });
      k.b(10.4, 16.2, 1.5, 0.4, 2.2, 0.5, 'gnPoly'); k.b(13.2, 15.4, 1.1, -3.4, 1.2, 0.55, 'gnPoly');
    });
  } };

  const at = (id, key) => { const p = G[id][key], a = RIG25.pose[G[id].pose].gun; return p ? p.map((v, i) => +(v + a[i]).toFixed(2)) : null; }, memo = {};
  function model(id) { if (memo[id]) return memo[id]; const M = new P25Model('gun-' + id); M.L('gun'); M.move(RIG25.pose[G[id].pose].gun, () => G[id].build(M, kit(M))); if (window.P25SOL && P25SOL.body) P25SOL.body(M, G[id].pose, 'm'); return memo[id] = M; }
  function boltModel() { // nose in the ground, leaning back along -x
    if (memo.b) return memo.b; const M = new P25Model('prim-bolt'); M.L('main');
    M.frame([0, 0, 0], [0, 38, 0], () => { M.cyl([-15, 0, 0], [1.5, 0, 0], 0.5, 0.05, { m: 'gnBar' }); M.box([-13, 0, 0], [1.9, 1.5, 0.16], 0.05, { m: 'gnYel' }); M.box([-13, 0, 0.8], [1.9, 0.16, 1.0], 0.05, { m: 'gnYel' }); M.sph([-15.2, 0, 0], 0.7, { m: 'gpDart' }); });
    return memo.b = M;
  }
  P25SETS['g-primaries'] = o => p25bakeAll(Object.keys(G).map(id => { const n = +(o.n || 32); return {
    name: 'gun-' + id, cells: n, yaw: yaw25(n), ppu: 6, ss: 2, dust: 0.12, layers: 'cnhgs', vis: ['gun'], get occ() { return model(id).layers.body ? ['body'] : []; }, ctx: [], model: () => model(id),
    meta: { pose: G[id].pose, muzzle: at(id, 'muzzle'), eject: at(id, 'eject'), over: 0, angles: n, prims: model(id).layers.gun.length } }; })
    .concat([{ name: 'prim-bolt', cells: 16, yaw: yaw25(16), ppu: 6, ss: 2, dust: 0.2, layers: 'cnhgs', vis: ['main'], occ: [], ctx: [], model: boltModel, meta: { angles: 16 } }]), o);
})();
