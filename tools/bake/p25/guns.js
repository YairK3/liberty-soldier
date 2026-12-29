/* Every gun the soldier carries, plus the combat knife. Set `guns`: atlases gun-<id>, 32 yaws, one per weapon id.
   A gun is modelled in its own frame: origin = the grip in the trigger hand, bore along +x, +y its right side, z up. P25GUN.add(M, id)
   puts it into layer 'gun' at its pose (RIG25.pose); add(M, id, { raw: 1 }) leaves it in its own frame (inside your own M.frame, for the
   prone and dead poses); { layer } picks another layer. P25GUN.list[id] = { pose, muzzle, eject, over } in the gun's frame,
   P25GUN.at(id, 'muzzle'|'eject') the same point in the soldier's frame.
   Mirror by hand with S.forEach: the DSL's `sym` mirrors about the soldier, not about the gun. */
(() => {
  'use strict';
  // gun-only materials: brighter than the shared blued steel, so receivers read against the armour and against dark ground
  mat25('gnRec', { col: '#5d636a', rough: 0.4, metal: 0.4, det: 'plate', wear: 0.9 });
  mat25('gnDark', { col: '#34383d', rough: 0.44, metal: 0.4, det: 'plate', wear: 0.6 });
  mat25('gnBar', { col: '#777d84', rough: 0.26, metal: 0.85, det: 'metal', wear: 1 });
  mat25('gnTan', { col: '#7d6d4c', rough: 0.62, det: 'plate', wear: 0.55 });
  mat25('gnTanD', { col: '#5d513a', rough: 0.7, det: 'poly', wear: 0.5 });
  mat25('gnGreen', { col: '#4f5b3b', rough: 0.52, metal: 0.1, det: 'plate', wear: 0.6 });
  mat25('gnWood', { col: '#5c3a22', rough: 0.42, det: 'leather', wear: 0.5 });
  mat25('gnPoly', { col: '#2f3235', rough: 0.62, det: 'poly', wear: 0.4 });
  mat25('gnRub', { col: '#1d1e20', rough: 0.9, det: 'rubber', wear: 0.1 });
  mat25('gnHole', { col: '#070708', rough: 0.9, det: 'none', wear: 0, grime: 0 });
  mat25('gnGlass', { col: '#123a4c', rough: 0.05, metal: 0.4, det: 'glass', wear: 0, emis: [0.0, 0.06, 0.09] });
  mat25('gnRedG', { col: '#4c120c', rough: 0.08, metal: 0.3, det: 'glass', wear: 0, emis: [0.35, 0.03, 0.01] });
  mat25('gnLamp', { col: '#8f9a96', rough: 0.12, metal: 0.4, det: 'glass', wear: 0, emis: [0.1, 0.1, 0.08] });
  mat25('gnShell', { col: '#8c2415', rough: 0.4, det: 'poly', wear: 0.3 });
  mat25('gnRedP', { col: '#7f2717', rough: 0.42, metal: 0.1, det: 'plate', wear: 0.7 });
  mat25('gnWhite', { col: '#94968f', rough: 0.45, metal: 0.05, det: 'paint', wear: 1 });
  mat25('gnBlade', { col: '#b8bec4', rough: 0.22, metal: 0.8, det: 'metal', wear: 0.5 });
  mat25('gnHeat', { col: '#6a4636', rough: 0.4, metal: 0.8, det: 'metal', wear: 0.6 });                    // heat-blued steel
  mat25('gnYel', { col: '#b98a1f', rough: 0.5, metal: 0.05, det: 'plate', wear: 0.6 });                          // the army's yellow, worn
  mat25('gnHot', { col: '#5a1c06', rough: 0.3, det: 'none', wear: 0, emis: [0.95, 0.2, 0.02] });
  mat25('gnArc', { col: '#0b3a48', rough: 0.2, det: 'none', wear: 0, emis: [0.06, 0.52, 0.72] });

  /* p25.js writes "a--b" into the shader when a clip plane's distance is negative (a gun off to one side has those), which GLSL reads as a
     decrement. Harmless once p25.js puts the space in itself. */
  if (!window.P25CLIPFIX) { window.P25CLIPFIX = 1; const raw = p25primDist; p25primDist = p => raw(p).replace(/--/g, '- -'); }

  const S = [-1, 1], R2 = Math.SQRT1_2;
  /* shorthand for one model */
  function kit(M) {
    const k = {
      /* box by its extents, centred on y (o.y) */
      b(x0, x1, hw, z0, z1, rd, m, o = {}) { M.box([(x0 + x1) / 2, o.y || 0, (z0 + z1) / 2], [(x1 - x0) / 2, hw, (z1 - z0) / 2], rd, Object.assign({}, o, { m })); },
      /* the same with chamfered long edges: ct = top chamfer, cb = bottom chamfer */
      ch(x0, x1, hw, z0, z1, ct, cb, rd, m, o = {}) { const hz = (z1 - z0) / 2, c = []; for (const s of S) { if (ct) c.push([0, s * R2, R2, (hw + hz - ct) * R2]); if (cb) c.push([0, s * R2, -R2, (hw + hz - cb) * R2]); } k.b(x0, x1, hw, z0, z1, rd, m, Object.assign({ clip: c }, o)); },
      c(x0, x1, y, z, r, rd, m, o = {}) { M.cyl([x0, y, z], [x1, y, z], r, rd, Object.assign({}, o, { m })); },           // along the bore
      cy(x, y0, y1, z, r, rd, m, o = {}) { M.cyl([x, y0, z], [x, y1, z], r, rd, Object.assign({}, o, { m })); },         // crosswise
      cz(x, y, z0, z1, r, rd, m, o = {}) { M.cyl([x, y, z0], [x, y, z1], r, rd, Object.assign({}, o, { m })); },         // upright
      cut(x0, x1, y0, y1, z0, z1, rd = 0.04, m = 'gnHole') { M.box([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], rd, { m, sub: 1 }); },
      seam(x, hw, z0, z1, w = 0.13) { k.cut(x - w, x + w, -hw, hw, z0, z1, 0.02, 'gnHole'); },                               // a slit across the top
      bore(x, y, z, r, d = 2.5) { M.cyl([x - d, y, z], [x + 0.6, y, z], r, 0, { m: 'gnHole', sub: 1 }); },
      bolt(x, s, hw, z, r = 0.34, m = 'steel') { M.cyl([x, s * (hw - 0.3), z], [x, s * (hw + 0.16), z], r, 0.08, { m }); },
      /* cone frustum along x with flat ends (a clip on a cone is in the outer frame, so work it out from the placed points) */
      fr(x0, x1, y, z, r0, r1, m) { const A = M.pt([x0, y, z]), B = M.pt([x1, y, z]), l = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), n = B.map((v, i) => (v - A[i]) / l), d = p => n[0] * p[0] + n[1] * p[1] + n[2] * p[2]; M.cone([x0, y, z], [x1, y, z], r0, r1, { m, clip: [[1, 0, 0, d(B)], [-1, 0, 0, -d(A)]] }); },
      /* accessory rail with real teeth */
      rail(x0, x1, z, hw = 0.95, step = 1.35, y = 0) { k.b(x0, x1, hw * 0.72, z - 0.25, z + 0.28, 0.06, 'gnDark', { y }); for (let x = x0 + 0.45; x < x1 - 0.2; x += step) k.b(x - 0.36, x + 0.36, hw, z + 0.18, z + 0.7, 0.1, 'gnDark', { y }); },
      /* pistol grip with a finger swell, in the trigger hand */
      grip(m = 'gnPoly', o = {}) { M.frame([0, 0, 1.6], [0, o.a == null ? 16 : o.a, 0], () => { k.b(-1.7, 1.6, 1.25, -4.4, 2.2, 0.75, m); k.b(-1.9, 1.8, 1.35, -5.1, -4.0, 0.35, o.cap || 'gnDark'); for (const z of [-2.8, -1.4, 0]) k.cut(1.35, 2, -1.4, 1.4, z - 0.14, z + 0.14, 0.02); }); },
      guard(x1 = 4.2, z = -0.4) { M.cap([1.6, 0, z], [x1 - 0.5, 0, z], 0.32, { m: 'gnDark' }); M.cap([x1 - 0.5, 0, z], [x1, 0, 2], 0.32, { m: 'gnDark' }); M.cap([2.5, 0, 1.8], [2.2, 0, 0.5], 0.26, { m: 'steel' }); },
      hose(pts, r, m = 'gnRub') { M.chain(pts, pts.map(() => r), { m }); },
      /* stripes of hazard paint around a box: a list of thin plates proud of its sides and top */
      band(x0, x1, hw, z0, z1, m = 'gnYel', rd = 0.2) { k.b(x0, x1, hw, z0, z1, rd, m); },
      eachS(fn) { S.forEach(fn); },
    };
    return k;
  }

  const G = {};
  /* ---------- AR-7 Rifle: drab composite furniture, canted ribbed magazine, holo sight, side lamp ---------- */
  G.rifle = { pose: 'rifle', muzzle: [27.6, 0, 4.2], eject: [3.4, 2.4, 5], build(M, k) {
    M.group('stock', () => {
      k.ch(-11.2, -2.6, 1.45, 3.3, 5.7, 0.9, 0.3, 0.35, 'gnTan'); k.ch(-9.6, -4.4, 1.05, 5.2, 6.5, 0.6, 0, 0.3, 'gnTanD');   // comb and cheek pad
      M.cone([-10.6, 0, -0.4], [-2.8, 0, 2.4], 1.15, 1.0, { m: 'gnTanD' });                                                    // lower strut, open triangle above it
      k.b(-12.4, -10.7, 1.55, -1.9, 6.0, 0.55, 'gnRub'); k.b(-10.9, -9.9, 1.6, -1.5, 5.8, 0.3, 'gnTan');
      k.cut(-9.0, -8.7, -1.7, 1.7, 3, 5.0); k.cut(-7.8, -7.5, -1.7, 1.7, 3, 5.0); k.cy(-10.4, -1.95, 1.95, 1.0, 0.45, 0.1, 'steel');
    });
    M.group('rec', () => {
      k.ch(-3.2, 9.4, 1.75, 1.5, 4.2, 0, 0.7, 0.3, 'gnDark');
      k.ch(-3.6, 9.8, 2.1, 3.7, 6.7, 0.95, 0, 0.25, 'gnRec');
      k.b(3.4, 8.2, 1.95, 0.3, 2.6, 0.35, 'gnDark');                                                                      // magazine well
      k.cut(1.6, 5.3, 1.5, 2.6, 4.3, 5.7, 0.15); k.b(1.8, 4.3, 0.3, 4.45, 5.55, 0.12, 'steel', { y: 1.55 });               // ejection port and bolt
      M.box([1.0, 2.3, 5.0], [0.35, 0.45, 0.75], 0.15, { m: 'gnDark', rot: [0, 0, -25] });                                  // case deflector
      k.seam(-1.4, 2.4, 3.9, 7); k.seam(6.6, 2.4, 3.9, 7);
      for (const s of S) { k.bolt(-2.6, s, 2.1, 4.6); k.bolt(8.6, s, 2.1, 4.6); k.bolt(0.4, s, 1.75, 2.6, 0.45, 'gnDark'); k.cut(-0.9, 6.2, s * 2.05 - 0.12, s * 2.05 + 0.12, 3.95, 4.12, 0.02); }
      k.b(-3.75, -2.95, 2.18, 3.9, 6.2, 0.3, 'gnYel');                                                                    // the army's yellow, at the receiver's tail
      k.cy(7.4, -3.1, -1.9, 5.4, 0.42, 0.12, 'steel'); k.cy(7.4, -3.5, -2.9, 5.4, 0.65, 0.2, 'gnDark');                     // charging handle, left
    });
    k.grip(); k.guard();
    M.frame([5.8, 0, 1.4], [24, -6, 0], () => M.group('mag', () => {
      k.b(3.9, 7.8, 1.2, -3.4, 1.4, 0.35, 'gnPoly');
      M.frame([5.8, 0, -3.2], [0, -13, 0], () => { k.b(3.9, 7.8, 1.2, -7.4, -2.8, 0.35, 'gnPoly'); k.b(3.7, 8.0, 1.4, -8.4, -7.2, 0.3, 'gnTan'); k.cut(3.6, 8.1, 1.02, 1.5, -6.4, -6.1); k.cut(3.6, 8.1, 1.02, 1.5, -5.0, -4.7); });
      for (const z of [-2.2, -0.8]) k.cut(3.6, 8.1, 1.02, 1.5, z - 0.15, z + 0.15); k.cut(5.2, 6.4, 1.05, 1.5, -2.9, 0.4, 0.1, 'brass');   // round counter window
    }));
    M.group('guard', () => {
      k.ch(9.6, 19.4, 2.15, 1.7, 6.3, 1.25, 1.1, 0.2, 'gnTan');
      for (const s of S) for (let i = 0; i < 4; i++) M.box([11.6 + i * 2.1, s * 2.1, 4.2], [0.5, 0.55, 1.15], 0.2, { m: 'gnHole', sub: 1, rot: [0, 20, 0] });
      k.c(9.6, 19.6, 0, 4.2, 1.15, 0, 'copper'); k.seam(10.2, 2.4, 1.5, 6.6); k.b(18.7, 20.1, 2.05, 1.9, 6.1, 0.45, 'gnDark');
    });
    M.group('brl', () => {
      k.c(19, 24.4, 0, 4.2, 0.95, 0.1, 'gnBar'); k.b(20.3, 22, 0.8, 4.4, 6.4, 0.25, 'gnDark'); k.c(23.6, 27.6, 0, 4.2, 1.5, 0.25, 'gnDark');
      for (const x of [24.6, 26.0]) k.cut(x - 0.33, x + 0.33, -2, 2, 3.75, 4.65, 0.1); k.cut(24.0, 26.6, -0.35, 0.35, 5, 6, 0.1); k.bore(27.6, 0, 4.2, 0.75);
    });
    M.group('top', () => { k.rail(-2, 2.4, 6.8); k.rail(8.2, 19, 6.55); k.b(17.0, 17.7, 0.4, 6.8, 8.6, 0.15, 'gnDark'); for (const s of S) k.b(16.9, 17.8, 0.22, 6.9, 9.0, 0.1, 'gnDark', { y: s * 0.95 }); });
    M.group('optic', () => {
      k.ch(2.4, 8.0, 1.5, 6.6, 7.9, 0, 0.3, 0.25, 'gnPoly'); k.ch(3.0, 7.6, 1.75, 7.6, 11.0, 0.8, 0, 0.25, 'gnPoly'); k.cut(2.6, 8, -1.15, 1.15, 8.15, 10.35, 0.35);
      k.b(6.2, 6.5, 1.2, 8.1, 10.4, 0.05, 'gnGlass'); k.cy(4.0, 1.6, 2.35, 8.4, 0.6, 0.15, 'gnDark'); k.b(4.6, 6.4, 0.5, 10.9, 11.2, 0.1, 'gnYel');
    });
    M.group('lamp', () => { k.c(13.6, 18.6, -3.1, 4.6, 0.95, 0.2, 'gnDark'); k.c(17.8, 19.6, -3.1, 4.6, 1.25, 0.2, 'gnPoly'); k.c(19.3, 19.75, -3.1, 4.6, 0.95, 0.1, 'gnLamp'); k.b(14.8, 16.2, 0.8, 4.1, 5.1, 0.15, 'gnDark', { y: -2.3 }); });
  } };
  /* ---------- SG-8 Scattergun: two fat barrels side by side, wooden stock and pump, red shells carried on the receiver ---------- */
  G.shotgun = { pose: 'rifle', muzzle: [24.4, 0, 4.4], eject: [2.6, 2.6, 4.6], build(M, k) {
    M.group('stock', () => {
      M.frame([-3, 0, 4], [0, -7, 0], () => { k.ch(-11.4, -2.4, 1.6, 1.6, 5.4, 1.0, 0.7, 0.4, 'gnWood'); k.b(-12.6, -11.2, 1.7, 1.0, 5.6, 0.5, 'gnRub'); k.b(-11.3, -10.8, 1.72, 1.2, 5.5, 0.2, 'brass');
        k.b(-9.2, -5.0, 1.85, 2.2, 4.8, 0.3, 'canvasD'); for (let i = 0; i < 4; i++) k.cz(-8.5 + i * 0.98, 2.05, 1.7, 4.4, 0.42, 0.15, 'gnShell'); });          // shell cuff on the stock
      M.cone([-3.4, 0, 3.2], [0.4, 0, -3.4], 1.55, 1.3, { m: 'gnWood', k: 0.8 }); M.sph([0.55, 0, -4.2], 1.4, { m: 'gnDark' });                               // half-pistol grip
      for (const z of [-2.9, -2.0, -1.1]) k.cut(-3, 3, 1.0, 1.7, z - 0.1, z + 0.1);
    });
    M.group('rec', () => {
      k.ch(-3.6, 8.2, 2.35, 1.9, 6.9, 1.2, 0.9, 0.3, 'gnRec'); k.ch(-3.9, -2.9, 2.45, 2.0, 6.95, 1.2, 0.9, 0.2, 'brass'); k.seam(4.9, 2.6, 1.8, 7);
      k.cut(-0.6, 4.2, 1.9, 2.8, 3.6, 5.4, 0.2); k.b(-0.4, 3.0, 0.3, 3.8, 5.2, 0.15, 'steel', { y: 1.9 });
      k.b(-2.8, -1.4, 0.45, 6.7, 7.3, 0.2, 'brass'); for (const s of S) { k.bolt(-1.6, s, 2.35, 3.0, 0.4); k.bolt(6.6, s, 2.35, 4.3, 0.5, 'brass'); }
    });
    k.guard(3.6, -0.2);
    M.group('shells', () => { k.b(-1.2, 7.2, 0.35, 2.2, 5.6, 0.15, 'gnDark', { y: -2.55 }); for (let i = 0; i < 5; i++) { const x = -0.4 + i * 1.6; k.cz(x, -3.1, 2.9, 6.3, 0.68, 0.15, 'gnShell'); k.cz(x, -3.1, 2.0, 3.2, 0.72, 0.12, 'brass'); } });
    M.group('brl', () => {
      for (const s of S) { k.c(7.6, 24.2, s * 1.42, 4.9, 1.42, 0.12, 'gnBar'); k.c(22.6, 24.4, s * 1.42, 4.9, 1.72, 0.25, 'gnDark'); }
      k.b(8, 22.6, 0.55, 5.6, 6.6, 0.15, 'gnDark'); k.b(22.6, 23.8, 0.35, 6.2, 7.6, 0.12, 'brass'); for (const x of [10, 13, 16, 19]) k.b(x - 0.3, x + 0.3, 0.7, 5.6, 6.3, 0.05, 'gnHole');
      for (const s of S) k.bore(24.4, s * 1.42, 4.9, 1.0); k.c(8, 20.4, 0, 2.4, 1.0, 0.2, 'gnBar'); k.b(19.8, 21.2, 2.6, 1.6, 6.0, 0.35, 'gnDark');
    });
    M.group('pump', () => { k.ch(9.6, 17.0, 3.3, 1.0, 5.9, 0.9, 1.3, 0.4, 'gnWood'); for (let i = 0; i < 6; i++) for (const s of S) k.cut(10.5 + i * 1.1 - 0.2, 10.5 + i * 1.1 + 0.2, s * 3.3 - 0.45, s * 3.3 + 0.35, 1.4, 6.2, 0.08); k.ch(9.1, 9.8, 3.4, 0.9, 5.9, 0.9, 1.3, 0.2, 'gnDark'); k.ch(16.8, 17.5, 3.4, 0.9, 5.9, 0.9, 1.3, 0.2, 'gnDark'); });
  } };
  /* ---------- SMG-9 Ranger: stubby pale shell, long side magazine to the left, wire stock, fat suppressor ---------- */
  G.smg = { pose: 'rifle', muzzle: [20.6, 0, 4.2], eject: [2.6, 2.3, 4.8], build(M, k) {
    M.group('stock', () => { for (const s of S) M.cap([-9.6, s * 1.25, 4.4], [-2.6, s * 1.25, 4.4], 0.42, { m: 'steel' }); M.cap([-9.6, -1.25, 4.4], [-9.6, 1.25, 4.4], 0.42, { m: 'steel' });
      M.cap([-9.6, 0, 4.4], [-10, 0, -0.6], 0.42, { m: 'steel' }); k.b(-10.8, -9.6, 1.7, -1.4, 5.4, 0.4, 'gnRub'); k.b(-4.4, -2.6, 1.9, 3.2, 5.4, 0.35, 'gnDark'); });
    M.group('rec', () => {
      k.ch(-3.0, 9.2, 2.15, 2.9, 7.0, 1.2, 0.3, 0.3, 'gnWhite'); k.ch(-2.6, 8.4, 1.75, 1.4, 3.6, 0, 0.6, 0.3, 'gnDark');
      k.cut(1.2, 4.6, 1.6, 2.6, 4.2, 5.6, 0.15); k.b(1.4, 3.4, 0.3, 4.3, 5.5, 0.1, 'steel', { y: 1.6 }); k.seam(5.6, 2.5, 3.3, 7.2); k.seam(-1.6, 2.5, 3.3, 7.2);
      k.b(-3.2, -2.5, 2.2, 3.1, 6.6, 0.25, 'gnDark'); for (const s of S) { k.b(6.4, 8.6, 0.12, 5.1, 5.7, 0.05, 'gnYel', { y: s * 2.12 }); k.bolt(0.2, s, 2.15, 3.9); }
      for (let i = 0; i < 4; i++) k.cut(-0.9 + i * 0.55, -0.7 + i * 0.55, -2.4, -1.9, 4, 5.8);
    });
    k.grip('gnPoly', { a: 10 }); k.guard(4.0);
    M.group('mag', () => { k.b(4.7, 8.4, 0.9, 3.0, 5.4, 0.3, 'gnDark', { y: -2.6 }); M.frame([6.5, -2, 4.2], [0, 0, 8], () => { k.b(5.2, 7.9, 4.0, 3.3, 5.1, 0.35, 'gnPoly', { y: -6.4 }); k.b(5.0, 8.1, 0.55, 3.1, 5.3, 0.25, 'gnYel', { y: -10.4 }); for (let i = 0; i < 4; i++) k.cut(5.7, 7.4, -9.4 + i * 1.5, -8.6 + i * 1.5, 4.95, 5.3, 0.1, 'brass'); }); });
    M.group('fore', () => { k.ch(8.8, 12.4, 1.95, 2.0, 6.2, 1.0, 0.8, 0.3, 'gnPoly'); for (const x of [9.9, 10.9, 11.7]) k.cut(x - 0.14, x + 0.14, -2.2, 2.2, 3.2, 6.4); k.b(9.3, 11.6, 0.95, -2.2, 2.4, 0.5, 'gnPoly'); });
    M.group('sup', () => { k.c(12.2, 20.6, 0, 4.2, 1.95, 0.35, 'gnDark'); for (let i = 0; i < 5; i++) M.tor([13.6 + i * 1.35, 0, 4.2], 1.98, 0.16, { m: 'gnHole', sub: 1, rot: [0, 90, 0] }); k.c(12.1, 13.0, 0, 4.2, 2.15, 0.2, 'gnBar'); k.bore(20.6, 0, 4.2, 0.7); });
    M.group('top', () => { k.rail(-1.5, 8.4, 7.1); k.ch(1.2, 5.0, 1.2, 7.5, 10.0, 0.5, 0.3, 0.3, 'gnPoly'); k.c(4.8, 5.15, 0, 8.8, 0.85, 0.05, 'gnRedG'); k.c(1.0, 1.3, 0, 8.8, 0.7, 0.05, 'gnGlass'); });
  } };
  /* ---------- MR-3 Marksman: long and thin, big scope, thumbhole stock, fluted barrel with folded bipod ---------- */
  G.dmr = { pose: 'rifle', muzzle: [32.4, 0, 4.0], eject: [2.8, 2, 4.8], build(M, k) {
    M.group('stock', () => {
      k.ch(-11.6, -2.4, 1.4, 2.6, 5.2, 0.8, 0.4, 0.3, 'gnGreen'); k.ch(-9.8, -4.6, 1.15, 5.0, 7.0, 0.7, 0, 0.3, 'gnPoly'); k.cz(-8.6, 0, 4.6, 5.8, 0.4, 0.1, 'steel'); k.cz(-5.6, 0, 4.6, 5.8, 0.4, 0.1, 'steel');
      M.cone([-11, 0, -1.2], [-3.4, 0, 0.6], 1.25, 0.95, { m: 'gnGreen' }); M.cone([-3.4, 0, 0.6], [-2.2, 0, 3], 0.95, 1.1, { m: 'gnGreen' });
      k.b(-13.0, -11.3, 1.6, -2.6, 5.6, 0.5, 'gnRub'); k.b(-11.6, -10.9, 1.5, -2.2, 5.3, 0.2, 'gnDark'); k.b(-10.2, -8.0, 0.6, -3.2, -1.6, 0.3, 'gnPoly'); });
    M.group('rec', () => {
      k.ch(-3.0, 10.2, 1.75, 1.6, 6.0, 0.9, 0.6, 0.25, 'gnRec'); k.ch(-2.4, 9.6, 1.5, 1.2, 2.8, 0, 0.5, 0.25, 'gnGreen'); k.cut(1.4, 4.6, 1.2, 2.2, 4.0, 5.3, 0.15); k.b(1.6, 4.2, 0.3, 4.2, 5.1, 0.12, 'steel', { y: 1.15 });
      M.cap([1.0, 1.7, 4.7], [0.2, 3.2, 3.6], 0.32, { m: 'steel' }); M.sph([0.1, 3.4, 3.4], 0.72, { m: 'gnDark' }); k.seam(6.0, 2, 3.2, 6.2); k.seam(-1.4, 2, 3.2, 6.2); for (const s of S) { k.bolt(8.6, s, 1.75, 4.2); k.bolt(-2.2, s, 1.75, 3.9); } });
    k.grip('gnGreen', { a: 8 }); k.guard(4.0);
    M.group('mag', () => { M.frame([5.6, 0, 1], [12, -4, 0], () => { k.b(4.0, 7.4, 1.15, -4.0, 2, 0.3, 'gnPoly'); k.b(3.8, 7.6, 1.3, -4.8, -3.8, 0.25, 'gnDark'); for (const z of [-2.8, -1.4]) k.cut(3.9, 7.5, 1, 1.4, z - 0.14, z + 0.14); }); });
    M.group('fore', () => { k.ch(10.0, 20.6, 1.6, 1.9, 5.6, 0.9, 0.9, 0.25, 'gnGreen'); for (const s of S) for (let i = 0; i < 3; i++) k.cut(12 + i * 2.8, 13.9 + i * 2.8, s * 1.6 - 0.4, s * 1.6 + 0.4, 3.3, 4.3, 0.2); k.b(20.0, 21.0, 1.7, 2.1, 5.5, 0.3, 'gnDark'); k.b(10.0, 10.7, 1.7, 1.9, 5.6, 0.25, 'gnYel'); });
    M.group('brl', () => { k.c(20, 30, 0, 4.0, 0.85, 0.1, 'gnBar'); for (const x of [22, 24.5, 27]) k.c(x, x + 0.5, 0, 4.0, 1.02, 0.1, 'gnDark'); k.b(29.4, 32.4, 1.35, 3.2, 4.8, 0.3, 'gnDark'); for (const x of [30.3, 31.5]) k.cut(x - 0.25, x + 0.25, -1.6, 1.6, 3.55, 4.45, 0.06); k.bore(32.4, 0, 4, 0.55); });
    M.group('bipod', () => { for (const s of S) { M.cap([20.6, s * 1.1, 2.0], [28.4, s * 1.9, 1.5], 0.42, { m: 'gnDark' }); M.cap([25, s * 1.6, 1.7], [28.6, s * 1.95, 1.45], 0.55, { m: 'gnPoly' }); k.b(28.2, 29.6, 0.6, 0.9, 2.0, 0.3, 'gnRub', { y: s * 1.95 }); } k.b(19.8, 21.2, 1.5, 1.4, 2.6, 0.3, 'gnDark'); });
    M.group('scope', () => { k.rail(-2, 9.6, 6.1, 0.85); for (const x of [0.8, 6.4]) { k.b(x - 0.6, x + 0.6, 0.9, 6.6, 8, 0.2, 'gnDark'); k.c(x - 0.55, x + 0.55, 0, 8.7, 1.55, 0.2, 'gnRec'); }
      k.c(-3.4, 11.0, 0, 8.7, 1.2, 0.1, 'gnPoly'); k.fr(7.2, 9.4, 0, 8.7, 1.2, 1.9, 'gnPoly'); k.c(9.0, 12.4, 0, 8.7, 1.95, 0.3, 'gnPoly'); k.c(-4.8, -2.0, 0, 8.7, 1.65, 0.35, 'gnPoly');
      k.c(11.4, 13, 0, 8.7, 1.6, 0, 'gnHole', { sub: 1 }); k.c(11.0, 11.7, 0, 8.7, 1.6, 0.1, 'gnGlass'); k.c(-4.95, -4.6, 0, 8.7, 1.2, 0.1, 'gnGlass'); k.cz(3.6, 0, 9.4, 10.9, 0.95, 0.25, 'gnDark'); k.cy(3.6, 0.8, 2.4, 8.7, 0.85, 0.25, 'gnDark'); k.b(9.8, 10.4, 0.7, 10.3, 10.75, 0.1, 'gnYel'); });
  } };
  /* ---------- GL-6 Grenade Launcher: a huge revolving drum with six shells showing, short fat barrel ---------- */
  G.gl = { pose: 'rifle', muzzle: [21.4, 0, 5.2], eject: null, build(M, k) {
    M.group('stock', () => { M.cap([-9.6, 0, 4.4], [-3, 0, 4.4], 0.95, { m: 'gnBar' }); k.b(-11.0, -9.2, 1.7, -0.8, 6.0, 0.6, 'gnRub'); k.ch(-9.4, -5.0, 1.45, 2.8, 6.2, 0.7, 0.5, 0.35, 'gnGreen'); });
    M.group('rec', () => { k.ch(-3.4, 2.9, 2.2, 1.7, 6.8, 1.1, 0.6, 0.3, 'gnRec'); k.seam(-1.2, 2.5, 3.5, 7); for (const s of S) { k.bolt(-2.4, s, 2.2, 4.2, 0.42); k.bolt(1.4, s, 2.2, 4.2, 0.42); } k.b(-0.6, 13.6, 0.62, 9.1, 10.2, 0.25, 'gnRec'); k.b(4.6, 8.4, 0.75, 10, 10.35, 0.1, 'gnYel'); k.b(-0.8, 1.6, 1.25, 6.2, 10.1, 0.4, 'gnRec'); k.b(1.6, 13.0, 0.95, -0.4, 0.7, 0.3, 'gnRec'); });
    k.grip(); k.guard(3.4, -0.6);
    M.group('drum', () => { k.c(3.4, 11.4, 0, 5.0, 4.15, 0.5, 'gnBar'); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6, y = Math.cos(a) * 2.75, z = 5 + Math.sin(a) * 2.75, yo = Math.cos(a + Math.PI / 6) * 4.5, zo = 5 + Math.sin(a + Math.PI / 6) * 4.5;
        k.c(4.9, 9.9, yo, zo, 1.0, 0.2, 'gnDark', { sub: 1 }); k.c(10.6, 12.0, y, z, 1.12, 0.3, 'brass'); M.sph([11.9, y, z], 0.8, { m: 'gnYel' }); k.c(3.0, 4, y, z, 1.1, 0.12, 'brass'); }
      k.c(3.9, 4.5, 0, 5.0, 4.32, 0.2, 'gnDark'); k.c(10.2, 10.8, 0, 5.0, 4.32, 0.2, 'gnDark'); k.c(11, 12.8, 0, 5.0, 1.0, 0.2, 'steel'); });
    M.group('brl', () => { k.ch(12.6, 15.0, 2.4, 1.2, 9.6, 1.1, 1.1, 0.3, 'gnRec'); k.c(14.6, 21.4, 0, 5.2, 2.15, 0.25, 'gnBar'); k.c(19.8, 21.4, 0, 5.2, 2.5, 0.3, 'gnDark'); k.c(16.4, 17.0, 0, 5.2, 2.35, 0.15, 'gnDark'); k.bore(21.4, 0, 5.2, 1.6, 4); });
    M.group('fore', () => { k.b(14.6, 18.4, 1.3, 0.8, 3.4, 0.4, 'gnPoly'); M.frame([16, 0, 1], [0, 8, 0], () => { k.b(14.9, 17.2, 1.15, -4.2, 1.6, 0.6, 'gnPoly'); }); });
    M.group('sight', () => { k.b(14.2, 15.0, 1.5, 9.4, 10.0, 0.15, 'gnDark'); for (const s of S) k.b(14.3, 14.8, 0.22, 9.6, 12.6, 0.1, 'steel', { y: s * 1.2 }); for (const z of [10.8, 12.4]) k.b(14.3, 14.8, 1.3, z - 0.18, z + 0.18, 0.08, 'steel'); });
  } };
  /* ---------- AT-3 Arc Thrower: caged battery, three copper coils, a fork of electrodes with a live bead ---------- */
  G.arc = { pose: 'rifle', muzzle: [21.8, 0, 4.4], eject: null, build(M, k) {
    M.group('stock', () => { k.ch(-9.8, -3, 1.5, 2.6, 5.8, 0.8, 0.8, 0.35, 'gnPoly'); k.b(-11, -9.4, 1.65, -1.4, 6.1, 0.5, 'gnRub'); M.cone([-9.6, 0, -0.4], [-3.4, 0, 2.6], 1.0, 0.9, { m: 'gnPoly' }); });
    M.group('rec', () => { k.ch(-3.6, 6.6, 2.3, 1.6, 6.6, 1.0, 0.7, 0.3, 'gnRec'); k.seam(-1.8, 2.6, 3.4, 7); for (const s of S) { k.bolt(-2.8, s, 2.3, 3.6); k.bolt(5.6, s, 2.3, 2.7); k.b(0, 5, 0.2, 2.6, 3.3, 0.08, 'gnYel', { y: s * 2.28 }); } });
    M.group('batt', () => { k.ch(-1.8, 5.6, 2.55, 6.4, 10.0, 1.0, 0, 0.35, 'gnDark'); k.c(-1.2, 5.0, 0, 8.8, 1.45, 0.3, 'gnArc'); for (let i = 0; i < 4; i++) k.ch(-1.7 + i * 2, -0.9 + i * 2, 2.7, 6.6, 10.7, 1.2, 0, 0.2, 'gnRec'); k.cz(6.3, 1.4, 6.3, 7.9, 0.5, 0.15, 'copper'); k.cz(6.3, -1.4, 6.3, 7.9, 0.5, 0.15, 'copper'); });
    k.grip(); k.guard();
    M.group('coils', () => { k.c(6.2, 18.4, 0, 4.4, 1.25, 0.2, 'gnPoly'); k.c(7.6, 17, 0, 4.4, 1.55, 0.3, 'gnArc'); for (const x of [8.6, 11.8, 15.0]) { for (const d of [-0.62, 0, 0.62]) M.tor([x + d, 0, 4.4], 2.35, 0.46, { m: 'copper', rot: [0, 90, 0] }); k.c(x - 1.15, x - 0.85, 0, 4.4, 2.75, 0.1, 'gnPoly'); k.c(x + 0.85, x + 1.15, 0, 4.4, 2.75, 0.1, 'gnPoly'); }
      k.b(7, 17.2, 0.7, 0.9, 1.8, 0.25, 'gnRec'); k.b(16.9, 18.8, 2.5, 2.4, 6.4, 0.6, 'gnRec'); });
    M.group('fork', () => { for (const s of S) { M.cone([18.2, s * 1.9, 4.4], [21.4, s * 3.1, 4.4], 0.75, 0.55, { m: 'steel' }); M.cone([21.4, s * 3.1, 4.4], [25.0, s * 1.5, 4.4], 0.55, 0.22, { m: 'steel' }); M.cap([18.4, s * 1.9, 4.4], [19.6, s * 2.4, 4.4], 1.0, { m: 'gnPoly' }); } M.cone([18.2, 0, 6.2], [23.6, 0, 6.6], 0.5, 0.2, { m: 'steel' }); M.sph([20.9, 0, 4.4], 1.0, { m: 'gnArc' }); M.cap([18.6, 0, 4.4], [20.4, 0, 4.4], 0.4, { m: 'copper' }); });
    M.group('cable', () => { k.hose([[6.3, 1.4, 7.8], [7.2, 2.3, 8.8], [9.6, 3.0, 8.2], [12, 3.0, 6.8], [16.6, 2.4, 6.0]], 0.42); k.hose([[6.3, -1.4, 7.8], [7.2, -2.3, 8.8], [9.6, -3.0, 8.2], [12, -3.0, 6.8], [16.6, -2.4, 6.0]], 0.42, 'gnRedP'); });
  } };
  /* ---------- RG-2 Railgun: two long square rails with a glowing slot between them, white shrouds, capacitor block ---------- */
  G.rail = { pose: 'rifle', muzzle: [32.6, 0, 4.6], eject: null, build(M, k) {
    M.group('stock', () => { k.ch(-10.2, -3, 1.6, 1.4, 6.0, 1.0, 0.8, 0.35, 'gnWhite'); k.b(-11.6, -9.9, 1.7, -0.8, 6.3, 0.5, 'gnRub'); k.cut(-8.6, -5, -2, 2, 2.7, 4.0, 0.5); k.seam(-4.2, 1.9, 1, 6.4); });
    M.group('rec', () => { k.ch(-3.4, 9.6, 2.5, 1.7, 7.4, 1.3, 0.8, 0.3, 'gnRec'); k.ch(-2.4, 4.8, 2.75, 4.2, 7.9, 1.3, 0, 0.25, 'gnWhite'); k.seam(1.2, 3, 4, 8.2); for (const s of S) { k.bolt(-1.6, s, 2.75, 5.0); k.bolt(4.0, s, 2.75, 5.0); k.bolt(8.6, s, 2.5, 3.2); k.b(5.6, 8.8, 0.2, 4.6, 5.4, 0.08, 'gnArc', { y: s * 2.45 }); }
      k.b(5.4, 9.2, 1.4, 7.0, 7.9, 0.3, 'gnDark'); for (const x of [6.2, 7.2, 8.2]) k.b(x - 0.25, x + 0.25, 1.6, 7.6, 8.5, 0.1, 'gnBar'); });
    k.grip('gnPoly', { a: 12 }); k.guard();
    M.group('cap', () => { k.b(4.8, 10.4, 1.5, -1.8, 2.2, 0.4, 'gnPoly', { y: 0.6 }); for (const x of [6.2, 9.0]) { k.cz(x, 0.6, -3.0, -1.5, 1.15, 0.25, 'gnBar'); k.cz(x, 0.6, -2.4, -2.1, 1.22, 0.05, 'gnArc'); } });
    M.group('rails', () => { for (const s of S) { k.b(9.2, 32.4, 0.7, 3.2, 6.1, 0.2, 'gnBar', { y: s * 1.75 }); for (let i = 0; i < 4; i++) k.cut(13.5 + i * 4.4, 16.3 + i * 4.4, s * 2.45 - 0.22, s * 2.45 + 0.22, 4.1, 5.2, 0.1); k.b(31.4, 33.0, 0.95, 2.9, 6.4, 0.3, 'gnDark', { y: s * 1.85 }); } k.b(9.4, 31.6, 1.1, 2.9, 3.8, 0.2, 'gnDark'); k.b(9.4, 31.2, 0.5, 3.6, 4.5, 0.2, 'gnArc'); });
    M.group('brace', () => { for (const x of [13.0, 19.0, 25.0]) { k.ch(x - 0.7, x + 0.7, 2.85, 2.3, 7.1, 1.0, 1.0, 0.2, 'gnDark'); k.b(x - 0.4, x + 0.4, 0.9, 6.9, 7.4, 0.1, 'gnYel'); } k.ch(9.0, 11.6, 3.0, 2.2, 7.3, 1.2, 1.0, 0.25, 'gnWhite'); k.b(9.6, 21, 1.0, 1.6, 2.8, 0.3, 'gnDark'); });
    M.group('sight', () => { k.rail(-2, 3.6, 8.0); k.ch(-1.0, 3.0, 1.3, 8.4, 11.0, 0.6, 0.3, 0.3, 'gnPoly'); k.b(2.7, 3.2, 0.95, 8.9, 10.5, 0.2, 'gnGlass'); k.b(-1.2, -0.8, 0.85, 9.1, 10.3, 0.1, 'gnArc'); });
  } };
  /* ---------- F-12 Flamethrower: fat red fuel bottle slung along the right side, heat-blued lance, pilot flame ---------- */
  G.flame = { pose: 'rifle', muzzle: [23.6, 0, 4.4], eject: null, build(M, k) {
    M.group('stock', () => { M.cap([-9.4, 0, 4.6], [-3, 0, 4.6], 0.75, { m: 'gnBar' }); M.cap([-9.4, 0, 0.6], [-3, 0, 2.6], 0.6, { m: 'gnBar' }); k.b(-10.8, -9.2, 1.7, -0.8, 6.0, 0.5, 'gnRub'); });
    M.group('rec', () => { k.ch(-3.4, 7.0, 2.1, 1.7, 6.6, 1.1, 0.6, 0.3, 'gnDark'); k.ch(-2.2, 3.4, 2.25, 3.6, 6.9, 1.1, 0, 0.2, 'gnRec'); k.seam(4.6, 2.4, 3, 7); k.cy(5.6, -3.0, -1.8, 4.6, 1.15, 0.25, 'gnBar'); k.cy(5.6, -3.2, -2.9, 4.6, 0.85, 0.05, 'gnWhite'); for (const s of S) k.bolt(-1.4, s, 2.25, 4.8);
      k.cz(1, 0, 6.6, 7.6, 1.1, 0.2, 'gnYel'); M.tor([1, 0, 8.0], 1.25, 0.3, { m: 'gnRedP' }); k.cz(1, 0, 7.4, 8.1, 0.35, 0.1, 'steel'); });
    k.grip(); k.guard();
    M.group('tank', () => { M.cap([-0.4, 4.6, 2.2], [10.4, 4.6, 2.2], 2.55, { m: 'gnRedP' }); k.c(0.6, 1.5, 4.6, 2.2, 2.72, 0.15, 'gnDark'); k.c(8.4, 9.3, 4.6, 2.2, 2.72, 0.15, 'gnDark'); k.c(4.0, 5.8, 4.6, 2.2, 2.6, 0.05, 'gnYel'); k.c(12.4, 14.0, 4.6, 2.2, 0.85, 0.2, 'brass'); k.cz(13.4, 4.6, 2.4, 3.8, 0.5, 0.15, 'brass');
      k.b(0.7, 1.4, 1.6, 2.0, 4.2, 0.2, 'gnDark', { y: 2.4 }); k.b(8.5, 9.2, 1.6, 2.0, 4.2, 0.2, 'gnDark', { y: 2.4 }); k.hose([[13.4, 4.6, 3.6], [14.0, 4.2, 5.0], [13.0, 2.6, 5.8], [11.4, 1.2, 5.4]], 0.5); });
    M.group('lance', () => { k.c(6.6, 19.6, 0, 4.4, 1.05, 0.1, 'gnBar'); k.c(9, 18.6, 0, 4.4, 1.95, 0.25, 'gnHeat'); for (let i = 0; i < 4; i++) for (const a of [0, 60, 120, 180]) { const y = Math.cos(a * Math.PI / 180) * 1.95, z = 4.4 + Math.sin(a * Math.PI / 180) * 1.95; M.box([10.7 + i * 2.1, y, z], [0.65, 0.35, 0.35], 0.2, { m: 'gnHole', sub: 1 }); } k.c(8.4, 9.4, 0, 4.4, 2.15, 0.2, 'gnDark'); k.b(9.4, 14.4, 1.35, 1.0, 3.2, 0.4, 'gnPoly'); });
    M.group('nozzle', () => { k.c(18.4, 19.4, 0, 4.4, 2.15, 0.2, 'gnDark'); k.fr(19.2, 22.2, 0, 4.4, 1.3, 2.15, 'gnBar'); k.c(21.6, 23.6, 0, 4.4, 2.35, 0.25, 'gnHeat'); k.bore(23.6, 0, 4.4, 1.75, 2.4); k.c(21.2, 21.7, 0, 4.4, 0.9, 0.1, 'gnHot');
      M.cap([18.6, -1.8, 6.0], [23.2, -1.8, 6.0], 0.42, { m: 'copper' }); k.c(22.4, 23.8, -1.8, 6.0, 0.7, 0.15, 'gnDark'); M.ell([24.6, -1.8, 6.0], [1.0, 0.5, 0.5], { m: 'gnHot' }); });
    if (!k.raw) M.group('hose', () => k.hose([[-2.6, -1.2, 2.6], [-4.8, -2.6, 0.6], [-8.0, -4.4, 0.4], [-12.4, -5.2, 2.6]], 0.62));
  } };
  /* ---------- HB-3 Searline: a tall stack of cooling fins, glowing emitter, two red heat-sink cartridges ---------- */
  G.beam = { pose: 'rifle', muzzle: [23.2, 0, 4.6], eject: [4, 2.6, 5], build(M, k) {
    M.group('stock', () => { k.ch(-10, -3, 1.55, 2.2, 6.0, 0.9, 0.8, 0.35, 'gnPoly'); k.b(-11.4, -9.7, 1.7, -0.8, 6.3, 0.5, 'gnRub'); k.b(-9, -5, 0.6, 5.8, 6.4, 0.2, 'gnRedP'); });
    M.group('rec', () => { k.ch(-3.4, 8.6, 2.3, 1.7, 7.0, 1.2, 0.7, 0.3, 'gnWhite'); k.b(-3.6, -2.7, 2.45, 2, 6.6, 0.3, 'gnDark'); k.seam(0.6, 2.6, 3, 7.2); for (const s of S) { k.bolt(-1.6, s, 2.3, 4.4); k.b(1.4, 7.4, 0.2, 2.6, 3.4, 0.08, 'gnDark', { y: s * 2.3 }); k.b(1.8, 4.0, 0.2, 2.8, 3.2, 0.05, 'gnHot', { y: s * 2.4 }); } });
    k.grip('gnPoly', { a: 12 }); k.guard();
    M.group('sinks', () => { for (const x of [2.6, 5.8]) { M.frame([x, 1.8, 4.6], [-32, 0, 0], () => { k.cy(x, 1.8, 5.6, 4.8, 1.25, 0.25, 'gnRedP'); k.cy(x, 5.2, 6.4, 4.8, 1.0, 0.25, 'gnBar'); k.cy(x, 3.4, 3.8, 4.8, 1.32, 0.05, 'gnDark'); k.cy(x, 4.3, 4.6, 4.8, 1.32, 0.05, 'gnDark'); }); } });
    M.group('brl', () => { k.c(8.2, 20.4, 0, 4.6, 1.55, 0.2, 'gnDark'); k.c(9, 18, 0, 4.6, 1.85, 0.1, 'gnHot'); for (let i = 0; i < 7; i++) k.ch(8.9 + i * 1.35, 9.45 + i * 1.35, 2.75 - i * 0.07, 2.4, 8.7 - i * 0.28, 0.9, 0.9, 0.12, 'gnBar'); k.b(8.6, 18, 1.0, 1.4, 2.7, 0.3, 'gnPoly'); });
    M.group('emit', () => { k.c(18.2, 19.4, 0, 4.6, 2.5, 0.3, 'gnWhite'); k.c(19.2, 22.0, 0, 4.6, 1.9, 0.2, 'gnDark'); M.sph([21.6, 0, 4.6], 1.45, { m: 'gnHot' }); for (let i = 0; i < 3; i++) { const a = (i / 3 * 360 + 90) * Math.PI / 180, y = Math.cos(a) * 2.0, z = 4.6 + Math.sin(a) * 2.0; M.cone([19.6, y, z], [23.6, y * 0.92, 4.6 + (z - 4.6) * 0.92], 0.6, 0.35, { m: 'steel' }); } });
    M.group('top', () => { k.rail(-2.4, 6, 7.1); k.ch(0, 3.4, 1.15, 7.5, 9.8, 0.5, 0.3, 0.3, 'gnPoly'); k.c(3.2, 3.6, 0, 8.7, 0.8, 0.05, 'gnRedG'); k.hose([[6.6, -1.6, 6.6], [7.8, -2.6, 7.6], [9.8, -2.9, 7.2], [16.5, -2.5, 6.4], [18.4, -2.0, 6.0]], 0.4, 'copper'); });
  } };
  /* ---------- M-90 Machine Gun: slab receiver, olive ammunition box with a brass belt, perforated shroud, carry handle, bipod ---------- */
  G.mg = { pose: 'heavy', muzzle: [32.6, 0, 5.0], eject: [5.2, -2.9, 4], build(M, k) {
    M.group('stock', () => { k.ch(-9.6, -3.2, 1.75, 1.6, 6.4, 1.0, 0.9, 0.4, 'gnTan'); k.b(-11, -9.3, 1.9, -0.4, 6.8, 0.55, 'gnRub'); k.seam(-7.2, 2, 1.4, 6.6); k.seam(-6.4, 2, 1.4, 6.6); });
    M.group('rec', () => { k.ch(-3.6, 11.8, 2.5, 1.6, 6.4, 0, 0.7, 0.3, 'gnDark'); k.ch(-3.2, 10.6, 2.75, 5.0, 8.2, 1.1, 0, 0.3, 'gnRec'); k.seam(-0.6, 3, 5, 8.6); k.cut(0.6, 9.0, -1.1, -0.85, 7.8, 8.5); k.cut(0.6, 9.0, 0.85, 1.1, 7.8, 8.5);
      for (const s of S) { k.bolt(-2.4, s, 2.5, 3.6, 0.4); k.bolt(3.0, s, 2.5, 2.6, 0.4); k.bolt(10.8, s, 2.5, 4.0, 0.4); k.bolt(9.6, s, 2.75, 6.2, 0.4); } k.cy(6.4, -4.4, -2.4, 3.6, 0.45, 0.1, 'steel'); k.cy(6.4, -5.0, -4.2, 3.6, 0.75, 0.2, 'gnDark'); k.cut(3.4, 6.8, -3, -2.2, 3.2, 4.4, 0.1); k.b(-3.9, -3.0, 2.85, 1.8, 7.4, 0.25, 'gnYel'); });
    k.grip('gnTan'); k.guard(4.0);
    M.group('box', () => { k.b(2.6, 9.6, 2.9, -4.4, 2.4, 0.45, 'olive', { y: 5.0 }); k.b(2.3, 9.9, 3.05, 1.6, 2.9, 0.35, 'oliveD', { y: 5.0 }); k.b(3.6, 8.6, 0.2, -3.0, 0.4, 0.1, 'oliveD', { y: 7.9 }); k.b(5.2, 7.0, 0.25, -1.9, -0.7, 0.08, 'gnYel', { y: 8.0 }); k.b(5.4, 6.8, 0.3, 0.9, 3.2, 0.15, 'steel', { y: 8.0 }); k.b(2.4, 9.8, 0.3, -2.6, -2.1, 0.1, 'oliveD', { y: 7.9 }); });
    M.group('belt', () => { const P = [[4.9, 3.2], [4.7, 4.3], [4.2, 5.3], [3.4, 6.1], [2.5, 6.5]]; for (const [y, z] of P) { k.c(4.0, 7.2, y, z, 0.5, 0.12, 'brass'); M.cone([7.1, y, z], [8.4, y, z], 0.38, 0.12, { m: 'copper' }); } k.b(3.2, 9.0, 0.9, 6.2, 7.3, 0.25, 'gnDark', { y: 2.7 }); });
    M.group('shroud', () => { k.c(11.4, 28.6, 0, 5.0, 2.2, 0.25, 'gnRec'); k.c(11, 29, 0, 5.0, 1.0, 0, 'gnBar'); for (let i = 0; i < 6; i++) for (const a of [0, 55, 125, 180]) { const y = Math.cos(a * Math.PI / 180) * 2.2, z = 5 + Math.sin(a * Math.PI / 180) * 2.2; M.box([14 + i * 2.35, y, z], [0.78, 0.6, 0.6], 0.4, { m: 'gnHole', sub: 1 }); }
      k.c(11.2, 12.6, 0, 5.0, 2.5, 0.25, 'gnDark'); k.c(27.4, 28.8, 0, 5.0, 2.45, 0.25, 'gnDark'); });
    M.group('muz', () => { k.c(28.4, 30.6, 0, 5.0, 1.05, 0.1, 'gnBar'); k.fr(29.8, 32.6, 0, 5, 1.1, 2.0, 'gnDark'); k.bore(32.6, 0, 5, 1.1); k.b(27.7, 28.5, 0.3, 7.2, 9.2, 0.1, 'gnDark'); });
    M.group('handle', () => { M.cap([9.4, 0, 8], [9.8, -1.4, 11.2], 0.55, { m: 'gnDark' }); M.cap([9.8, -1.4, 11.2], [15.6, -1.4, 11.2], 0.55, { m: 'gnDark' }); M.cap([10.6, -1.4, 11.2], [14.8, -1.4, 11.2], 0.78, { m: 'gnPoly' }); M.cap([15.6, -1.4, 11.2], [15.2, 0, 7.2], 0.55, { m: 'gnDark' }); });
    M.group('bipod', () => { k.b(25.4, 27.2, 1.7, 1.8, 3.4, 0.3, 'gnDark'); for (const s of S) { M.cap([26.2, s * 1.5, 2.6], [19.4, s * 3.0, 1.2], 0.5, { m: 'gnBar' }); k.b(17.8, 19.8, 0.7, 0.6, 1.8, 0.3, 'gnRub', { y: s * 3.05 }); } k.rail(0.4, 4.6, 8.3); });
  } };
  /* ---------- AC-5 Thresher: the longest gun; green cradle, five flak shells standing in the top clip, recoil springs, slab muzzle brake ---------- */
  G.acannon = { pose: 'heavy', muzzle: [36.2, 0, 5.0], eject: [2, 3.2, 5], build(M, k) {
    M.group('stock', () => { k.c(-8.8, -3, 0, 4.8, 1.35, 0.2, 'gnBar'); for (const x of [-7.6, -6.6, -5.6, -4.6]) k.c(x - 0.25, x + 0.25, 0, 4.8, 1.65, 0.12, 'gnDark'); k.b(-10.6, -8.6, 2.3, 0.6, 7.6, 0.6, 'gnRub'); k.b(-8.9, -8.2, 2.2, 1.0, 7.4, 0.25, 'gnGreen'); });
    M.group('rec', () => { k.ch(-3.6, 13.2, 3.1, 1.5, 8.0, 1.5, 1.0, 0.35, 'gnGreen'); k.seam(1.0, 3.4, 1.4, 8.4); k.seam(9.6, 3.4, 1.4, 8.4); k.ch(-3.8, -2.6, 3.25, 1.7, 8.0, 1.5, 1, 0.25, 'gnDark');
      for (const s of S) { for (const x of [-1.6, 2.2, 8.4, 12]) k.bolt(x, s, 3.1, 3.0, 0.42); k.b(3.6, 7.4, 0.25, 4.2, 5.8, 0.1, 'gnWhite', { y: s * 3.02 }); k.b(4.2, 5.0, 0.2, 4.5, 5.5, 0.05, 'gnHole', { y: s * 3.15 }); k.b(5.6, 6.8, 0.2, 4.7, 5.3, 0.05, 'gnHole', { y: s * 3.15 }); }
      k.cut(-1.4, 0.4, 2.6, 3.5, 4.0, 6.0, 0.2); M.cap([10.6, 3, 5], [10.2, 5.2, 5.6], 0.45, { m: 'steel' }); M.sph([10.2, 5.4, 5.7], 0.95, { m: 'gnDark' }); });
    k.grip(); k.guard(4.2, -0.4);
    M.group('clip', () => { k.b(1.4, 9.0, 1.9, 7.6, 9.2, 0.35, 'gnDark'); for (let i = 0; i < 5; i++) { const x = 2.2 + i * 1.5; k.cy(x, -2.5, 1.4, 10.1, 0.72, 0.12, 'brass'); M.cone([x, 1.3, 10.1], [x, 3.0, 10.1], 0.62, 0.2, { m: 'gnRedP' }); } for (const y of [-1.7, 0.4]) k.b(1.2, 9.2, 0.25, 9.0, 10.5, 0.1, 'gnBar', { y }); });
    M.group('brl', () => { k.c(12.8, 21.4, 0, 5.0, 2.55, 0.3, 'gnGreen'); for (let i = 0; i < 4; i++) M.tor([14.4 + i * 1.7, 0, 5], 2.6, 0.2, { m: 'gnHole', sub: 1, rot: [0, 90, 0] }); k.c(21, 33, 0, 5.0, 1.45, 0.1, 'gnBar'); k.c(21.0, 22.2, 0, 5, 2.0, 0.25, 'gnDark'); k.c(26.4, 27.2, 0, 5, 1.75, 0.2, 'gnDark');
      for (const s of S) { k.c(12.6, 23.4, s * 1.9, 2.4, 0.7, 0.15, 'steel'); for (let i = 0; i < 5; i++) k.c(16.2 + i * 1.2, 16.8 + i * 1.2, s * 1.9, 2.4, 1.0, 0.15, 'gnDark'); } k.b(22.4, 23.8, 2.9, 1.5, 6.0, 0.35, 'gnDark'); });
    M.group('brake', () => { k.ch(31.2, 36.2, 3.0, 3.1, 6.9, 0.7, 0.7, 0.3, 'gnRec'); for (const x of [32.7, 34.6]) { k.cut(x - 0.5, x + 0.5, -3.3, 3.3, 3.8, 6.2, 0.15); for (const s of S) k.cut(x - 0.4, x + 0.4, s * 1.5 - 0.8, s * 1.5 + 0.8, 6.0, 7.2, 0.12); } k.c(31, 36, 0, 5, 1.55, 0.1, 'gnBar'); k.bore(36.2, 0, 5, 0.95, 3); k.b(30.4, 31.4, 2.0, 3.4, 6.6, 0.3, 'gnYel'); });
    M.group('hand', () => { M.cap([12.4, -2.4, 6], [12.2, -4.6, 5.0], 0.55, { m: 'gnDark' }); k.cz(12.2, -4.8, 1.8, 6.0, 0.95, 0.35, 'gnPoly'); k.b(24.6, 25.4, 0.3, 6.2, 8.6, 0.1, 'gnDark'); });
  } };
  /* ---------- EC-9 Lodestar: charge cannon; white capacitor housing, three great copper rings with a glowing core, split emitter jaws ---------- */
  G.ccannon = { pose: 'heavy', muzzle: [30.8, 0, 5.2], eject: null, build(M, k) {
    M.group('stock', () => { k.ch(-9.4, -3.4, 2.0, 1.8, 7.2, 1.2, 1.0, 0.4, 'gnPoly'); k.b(-10.8, -9.1, 2.1, 0.2, 7.4, 0.6, 'gnRub'); });
    M.group('rec', () => { k.ch(-4.0, 10.4, 3.2, 1.6, 8.8, 1.8, 1.0, 0.35, 'gnWhite'); k.ch(-2.2, 8.8, 1.7, 8.2, 9.6, 0.5, 0, 0.2, 'gnDark'); k.b(-1.4, 8.0, 0.8, 9.3, 9.9, 0.2, 'gnArc'); for (const x of [0.4, 2.8, 5.2]) k.b(x - 0.3, x + 0.3, 1.5, 9.2, 10.2, 0.1, 'gnDark');
      k.seam(-1.9, 3.5, 1.4, 9); k.seam(7.6, 3.5, 1.4, 9); for (const s of S) { k.bolt(-3.0, s, 3.2, 4.2, 0.45); k.bolt(9.2, s, 3.2, 4.2, 0.45); k.b(-0.8, 6.6, 0.25, 3.4, 5.4, 0.1, 'gnRec', { y: s * 3.15 }); for (let i = 0; i < 4; i++) k.b(0.2 + i * 1.7, 0.7 + i * 1.7, 0.2, 3.6, 5.2, 0.05, 'gnHole', { y: s * 3.32 }); } k.b(9.8, 11.4, 3.0, 2.0, 8.4, 0.6, 'gnDark'); });
    k.grip(); k.guard(4.2, -0.4);
    M.group('capac', () => { for (const x of [2.6, 6.8]) { k.cz(x, 4.7, -2.6, 4.6, 1.75, 0.4, 'gnDark'); k.cz(x, 4.7, -0.4, 2.4, 1.82, 0.05, 'gnArc'); for (const z of [0.2, 1.7]) k.cz(x, 4.7, z - 0.15, z + 0.15, 1.95, 0.05, 'gnDark'); k.cz(x, 4.7, 4.4, 5.3, 0.7, 0.2, 'copper'); } k.b(1.2, 8.2, 0.8, 0.6, 3.8, 0.3, 'gnRec', { y: 3.2 }); k.hose([[6.8, 4.7, 5.2], [8.6, 4.8, 6.6], [11.6, 4.0, 6.8], [13.2, 3.2, 6.0]], 0.5, 'gnRedP'); });
    M.group('core', () => { k.c(10.8, 27.4, 0, 5.2, 1.5, 0.1, 'gnBar'); k.c(12, 26, 0, 5.2, 1.85, 0.1, 'gnArc'); for (const a of [30, 90, 150, 270]) { const y = Math.cos(a * Math.PI / 180) * 2.4, z = 5.2 + Math.sin(a * Math.PI / 180) * 2.4; k.c(11, 27.2, y, z, 0.5, 0.1, 'gnDark'); }
      for (const x of [14.0, 18.8, 23.6]) { M.tor([x, 0, 5.2], 3.3, 0.95, { m: 'copper', rot: [0, 90, 0] }); M.tor([x - 0.55, 0, 5.2], 3.45, 0.85, { m: 'copper', rot: [0, 90, 0] }); k.c(x - 1.75, x - 1.35, 0, 5.2, 3.9, 0.12, 'gnWhite'); k.c(x + 0.85, x + 1.25, 0, 5.2, 3.9, 0.12, 'gnWhite'); } });
    M.group('jaws', () => { k.c(26.4, 28.0, 0, 5.2, 3.2, 0.35, 'gnDark'); for (const s of S) { k.ch(27.4, 32.2, 0.85, 3.2, 7.2, 0.4, 0.4, 0.25, 'gnWhite', { y: s * 2.5 }); k.b(27.6, 31.6, 0.2, 4.4, 6.0, 0.08, 'gnArc', { y: s * 1.6 }); } M.sph([28.6, 0, 5.2], 1.3, { m: 'gnArc' }); });
  } };
  /* ---------- RL-4 Rocket Launcher: reloadable green tube, flared venturi, warhead showing in the muzzle, boxy sight, shoulder pad ---------- */
  G.rocket = { pose: 'shoulder', muzzle: [23.4, 0, 4.5], eject: null, over: 1, build(M, k) {
    M.group('tube', () => { k.c(-17.4, 22.4, 0, 4.5, 3.25, 0.2, 'gnGreen'); k.bore(22.6, 0, 4.5, 2.75, 5); for (const x of [-12.5, -4.8, 12.6]) k.c(x - 0.6, x + 0.6, 0, 4.5, 3.5, 0.2, 'gnDark'); k.c(19.8, 23.4, 0, 4.5, 3.75, 0.4, 'gnDark'); k.bore(23.4, 0, 4.5, 2.8, 5); k.c(15.4, 17.2, 0, 4.5, 3.32, 0.08, 'gnYel'); k.seam(8.4, 3.6, 4.5, 8); });
    M.group('head', () => { M.cone([19.4, 0, 4.5], [23.2, 0, 4.5], 2.3, 0.75, { m: 'gnRedP' }); k.c(23.2, 24.4, 0, 4.5, 0.6, 0.2, 'brass'); });
    M.group('vent', () => { k.fr(-21, -17, 0, 4.5, 4.0, 2.7, 'gnRec'); k.c(-21.6, -20.4, 0, 4.5, 4.35, 0.3, 'gnHeat'); M.cyl([-22, 0, 4.5], [-18, 0, 4.5], 3.1, 0, { m: 'gnHole', sub: 1 }); });
    M.group('fit', () => { k.b(-1.4, 6.6, 1.5, 0.9, 2.4, 0.35, 'gnDark'); k.b(-9.2, -2.6, 2.6, 0.4, 2.2, 0.6, 'gnRub'); k.b(9.4, 11.4, 1.1, -3.4, 2.0, 0.55, 'gnPoly', { y: -1.4 }); k.b(-3.8, 11.4, 0.9, 7.4, 8.3, 0.2, 'gnDark'); for (let i = 0; i < 7; i++) k.b(-3.2 + i * 2.1, -2.2 + i * 2.1, 1.1, 8.0, 8.7, 0.1, 'gnDark'); });
    k.grip('gnPoly', { a: 10 }); k.guard(4.0, -0.4);
    M.group('sight', () => { k.b(5.4, 8.0, 0.9, 5, 6.6, 0.25, 'gnDark', { y: -3.8 }); k.ch(4.2, 9.6, 1.55, 5.4, 9.6, 0.7, 0.3, 0.3, 'gnRec', { y: -5.2 }); k.c(9.3, 10.4, -5.2, 7.6, 1.25, 0.2, 'gnDark'); k.c(10.2, 10.55, -5.2, 7.6, 0.95, 0.1, 'gnRedG'); k.c(3.2, 4.6, -5.2, 7.4, 0.95, 0.25, 'gnRub'); k.b(5.6, 8.0, 0.6, 9.4, 9.85, 0.1, 'gnYel', { y: -5.2 }); });
    M.group('misc', () => { for (const s of S) for (const x of [-15.2, 1.8]) k.bolt(x, s, 3.25, 4.5, 0.4); k.b(-10.6, -6.6, 1.0, 7.5, 7.95, 0.1, 'gnWhite'); k.b(-10.2, -9.4, 0.7, 7.7, 8.02, 0.05, 'gnHole'); k.b(-8.8, -7.0, 0.25, 7.7, 8.02, 0.05, 'gnHole'); M.cap([-12.5, 2.6, 2.4], [-4, 3.6, -0.2], 0.4, { m: 'strap' }); M.cap([-4, 3.6, -0.2], [12.6, 2.6, 2.4], 0.4, { m: 'strap' }); });
  } };
  /* ---------- DT-2 Gavel: throwaway tube; smooth tan fibreglass, big black end caps, yellow band, flip-up frame sight, carry strap ---------- */
  G.tube = { pose: 'shoulder', muzzle: [22.4, 0, 4.5], eject: null, over: 1, build(M, k) {
    M.group('tube', () => { k.c(-15.6, 20, 0, 4.5, 3.45, 0.2, 'gnTan'); for (const x of [-9, 1.8, 9.2]) k.c(x - 0.35, x + 0.35, 0, 4.5, 3.6, 0.2, 'gnTanD'); k.c(12.0, 14.6, 0, 4.5, 3.55, 0.1, 'gnYel'); k.c(15.3, 16.0, 0, 4.5, 3.55, 0.1, 'gnRub'); k.cut(-8, 8, -0.2, 0.2, 7.7, 8.2, 0.05); });
    M.group('caps', () => { k.c(18.8, 22.4, 0, 4.5, 4.05, 0.6, 'gnRub'); k.c(-18.4, -15.0, 0, 4.5, 4.05, 0.6, 'gnRub'); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.39, y = Math.cos(a) * 4.1, z = 4.5 + Math.sin(a) * 4.1; k.c(19.4, 21.8, y, z, 0.42, 0, 'gnHole', { sub: 1 }); k.c(-17.8, -15.6, y, z, 0.42, 0, 'gnHole', { sub: 1 }); } k.c(21.8, 22.8, 0, 4.5, 1.6, 0.2, 'gnRedP'); k.c(-18.9, -18, 0, 4.5, 1.6, 0.2, 'gnRedP'); });
    M.group('fit', () => { k.b(-1.6, 5.2, 1.3, 0.4, 1.9, 0.3, 'gnPoly'); k.b(-8.6, -3.2, 2.3, 0.3, 1.8, 0.5, 'gnRub'); k.b(-6.4, -1.0, 1.5, 7.7, 8.25, 0.12, 'gnWhite'); k.b(-5.8, -4.6, 0.9, 8.0, 8.35, 0.05, 'gnHole'); for (const y of [-0.8, 0, 0.8]) k.b(-4.0, -1.5, 0.18, 8.0, 8.35, 0.04, 'gnHole', { y }); k.b(3.2, 6.4, 0.9, 7.5, 8.9, 0.35, 'gnRedP'); });
    k.grip('gnPoly', { a: 6 }); k.guard(3.8, -0.4);
    M.group('sight', () => { k.b(7.4, 9.2, 0.8, 5.4, 7, 0.2, 'gnDark', { y: -3.7 }); for (const s of S) k.b(7.9, 8.5, 0.24, 6.4, 11.4, 0.08, 'gnBar', { y: -4.6 + s * 1.5 }); for (const z of [8.9, 11.4]) k.b(7.9, 8.5, 1.7, z - 0.24, z + 0.24, 0.08, 'gnBar', { y: -4.6 }); k.b(8.1, 8.3, 0.12, 8.8, 11.4, 0.03, 'gnRedP', { y: -4.6 }); });
    M.group('strap', () => { M.chain([[-13.4, 2.8, 2.6], [-8, 4.6, -1.2], [0, 5.0, -2.6], [8, 4.5, -1.0], [17.4, 2.8, 2.6]], [0.5, 0.5, 0.5, 0.5, 0.5], { m: 'strap' }); });
  } };
  /* ---------- ML-8 Kestrel: square missile box, orange-nosed missile, seeker pod with a glowing eye, fins at the back ---------- */
  G.kestrel = { pose: 'shoulder', muzzle: [21.6, 0, 4.7], eject: null, over: 1, build(M, k) {
    M.group('box', () => { k.ch(-15.4, 20.4, 3.4, 1.3, 8.1, 1.1, 1.1, 0.3, 'gnWhite'); k.cut(19, 21, -2.6, 2.6, 2.1, 7.3, 0.7); for (const x of [-10.4, 1.6, 9.4]) k.seam(x, 3.8, 1, 8.4); for (const x of [-15.2, 18.6]) k.ch(x - 0.9, x + 0.9, 3.75, 0.95, 8.45, 1.2, 1.2, 0.3, 'gnDark'); k.cut(18.4, 21, -2.6, 2.6, 2.1, 7.3, 0.7);
      k.ch(-10.2, 1.4, 3.62, 1.1, 8.3, 1.2, 1.1, 0.25, 'gnGreen'); for (const s of S) { k.b(-9.2, 0.2, 0.35, 3.8, 5.6, 0.1, 'gnRec', { y: s * 3.5 }); for (let i = 0; i < 5; i++) k.b(-8.4 + i * 1.8, -7.5 + i * 1.8, 0.2, 4.0, 5.4, 0.05, 'gnHole', { y: s * 3.75 }); k.b(3.0, 8.2, 0.2, 4.0, 5.4, 0.08, 'gnYel', { y: s * 3.38 }); } });
    M.group('missile', () => { k.c(15, 19.4, 0, 4.7, 1.9, 0.2, 'gnDark'); M.cone([19.2, 0, 4.7], [21.6, 0, 4.7], 1.9, 0.9, { m: 'gnWhite' }); M.sph([22.0, 0, 4.7], 0.85, { m: 'orange' }); });
    M.group('back', () => { k.b(-18.6, -15.8, 2.9, 1.9, 7.5, 0.5, 'gnRec'); M.box([-18.8, 0, 4.7], [0.9, 2.3, 2.2], 0.3, { m: 'gnHole', sub: 1 }); for (const z of [3.8, 5.6]) k.b(-18.6, -17.6, 2.6, z - 0.2, z + 0.2, 0.08, 'gnBar'); });
    M.group('fit', () => { k.b(-1.6, 6.0, 1.4, 0.3, 1.7, 0.3, 'gnDark'); k.b(-9, -3, 2.5, 0.2, 1.7, 0.5, 'gnRub'); k.b(9.2, 11.4, 1.1, -3.6, 1.8, 0.55, 'gnPoly', { y: -1.2 }); k.b(-7.8, -2.4, 1.6, 7.9, 8.9, 0.25, 'gnRec'); for (let i = 0; i < 4; i++) k.cut(-7 + i * 1.3, -6.5 + i * 1.3, -1.2, 1.2, 8.6, 9.2, 0.1); k.b(3.4, 7.6, 1.5, 7.9, 8.45, 0.15, 'gnDark'); for (const x of [4.1, 5.5, 6.9]) M.box([x, 0, 8.4], [0.32, 1.25, 0.18], 0.05, { m: 'gnYel', rot: [0, 0, 28] }); });
    k.grip('gnPoly', { a: 10 }); k.guard(4.0, -0.5);
    M.group('seeker', () => { k.b(6.2, 9.0, 0.9, 5, 7.4, 0.25, 'gnDark', { y: -4.0 }); k.ch(4.0, 11.4, 1.9, 5.2, 10.2, 0.9, 0.5, 0.35, 'gnRec', { y: -5.7 }); k.c(11.0, 12.8, -5.7, 7.7, 1.75, 0.3, 'gnDark'); M.sph([12.4, -5.7, 7.7], 1.3, { m: 'orange' }); k.b(2.6, 4.4, 1.3, 6.4, 9.2, 0.4, 'gnRub', { y: -5.7 }); k.b(3.9, 4.2, 0.9, 6.9, 8.7, 0.05, 'gnGlass', { y: -5.7 }); M.cap([5.4, -6.6, 10], [5.0, -6.8, 14.4], 0.2, { m: 'gnDark' }); M.sph([5.0, -6.8, 14.5], 0.42, { m: 'redL' }); });
  } };
  /* ---------- PS-4 Steward: chunky service pistol, yellow front sight ---------- */
  G.pistol = { pose: 'pistol', muzzle: [9.8, 0, 3.9], eject: [2.8, 1.6, 4.4], build(M, k) {
    M.group('all', () => { k.ch(-3.0, 9.6, 1.6, 2.7, 5.5, 0.6, 0, 0.25, 'gnRec'); k.ch(-2.2, 8.8, 1.42, 1.3, 2.9, 0, 0.4, 0.25, 'gnTan'); for (let i = 0; i < 5; i++) for (const s of S) k.cut(-2.4 + i * 0.6, -2.12 + i * 0.6, s * 1.6 - 0.25, s * 1.6 + 0.25, 3.1, 5.0); for (let i = 0; i < 3; i++) for (const s of S) k.cut(6.6 + i * 0.6, 6.88 + i * 0.6, s * 1.6 - 0.25, s * 1.6 + 0.25, 3.1, 5.0);
      k.cut(1.6, 4.4, 0.1, 1.9, 4.0, 5.8, 0.15); k.c(1.7, 4.3, 0, 4.6, 0.75, 0.1, 'steel'); k.c(8.6, 9.9, 0, 3.9, 0.95, 0.12, 'gnBar'); k.bore(9.9, 0, 3.9, 0.6); });
    M.group('det', () => { k.b(8.0, 8.9, 0.35, 5.3, 6.2, 0.1, 'gnYel'); for (const s of S) k.b(-2.6, -1.8, 0.35, 5.3, 6.2, 0.1, 'gnDark', { y: s * 0.75 }); k.b(4.6, 8.4, 0.95, 0.2, 1.6, 0.25, 'gnDark'); k.c(8.2, 8.6, 0, 0.9, 0.55, 0.05, 'gnRedG'); k.b(-3.5, -2.8, 0.5, 3.8, 5.2, 0.2, 'gnDark'); });
    k.grip('gnTan', { a: 14 }); k.guard(3.8, -0.1);
  } };
  /* ---------- HR-6 Magistrate: long steel revolver, fluted cylinder, wooden grip, brass sight ---------- */
  G.revolver = { pose: 'pistol', muzzle: [13.4, 0, 4.4], eject: null, build(M, k) {
    M.group('frame', () => { k.ch(-2.2, 1.4, 1.25, 1.6, 5.9, 0.6, 0, 0.3, 'gnDark'); k.b(0.8, 6.8, 0.85, 5.5, 6.4, 0.2, 'gnDark'); k.b(0.8, 6.8, 0.9, 1.3, 2.2, 0.25, 'gnDark'); k.ch(5.6, 7.6, 1.3, 1.6, 6.3, 0.5, 0.3, 0.25, 'gnDark'); M.cap([-2.2, 0, 4.8], [-3.6, 0, 6.6], 0.5, { m: 'gnDark' }); });
    M.group('cyl', () => { k.c(1.2, 5.8, 0, 3.7, 2.3, 0.35, 'gnBar'); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2, y = Math.cos(a) * 2.5, z = 3.7 + Math.sin(a) * 2.5; M.cap([3.2, y, z], [7, y, z], 0.55, { m: 'gnHole', sub: 1 }); } for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * Math.PI * 2; k.c(0.95, 1.5, Math.cos(a) * 1.45, 3.7 + Math.sin(a) * 1.45, 0.6, 0.08, 'brass'); } });
    M.group('brl', () => { k.ch(7.2, 13.2, 1.05, 3.2, 5.6, 0.45, 0.4, 0.2, 'gnBar'); k.b(7.2, 13.0, 0.5, 5.4, 6.3, 0.1, 'gnDark'); for (const x of [8.4, 9.8, 11.2]) k.cut(x - 0.35, x + 0.35, -0.7, 0.7, 5.6, 6.05, 0.08); k.b(7.2, 12.4, 0.75, 2.0, 3.4, 0.3, 'gnDark'); k.c(12.6, 13.4, 0, 4.4, 1.3, 0.2, 'gnDark'); k.bore(13.4, 0, 4.4, 0.72); k.b(12.0, 12.8, 0.28, 6.1, 7.3, 0.1, 'brass'); });
    M.frame([0, 0, 1.6], [0, 20, 0], () => M.group('grip', () => { M.cone([0, 0, 1.4], [0.1, 0, -3.8], 1.35, 1.7, { m: 'gnWood' }); k.b(-1.7, 1.9, 1.5, -5.2, -4.3, 0.4, 'brass'); for (const s of S) k.bolt(0, s, 1.55, -1, 0.4, 'brass'); })); k.guard(4.0, -0.2);
  } };
  /* ---------- MP-3 Hornet: machine pistol; long magazine forward of the grip, vented shroud, yellow and black tail ---------- */
  G.mpistol = { pose: 'pistol', muzzle: [12.4, 0, 4.0], eject: [2.4, 1.8, 4.6], build(M, k) {
    M.group('rec', () => { k.ch(-4.0, 8.4, 1.75, 2.0, 5.9, 0.8, 0.4, 0.3, 'gnDark'); for (const x of [-3.4, -2.0]) k.ch(x - 0.35, x + 0.35, 1.85, 2.1, 6.0, 0.8, 0.4, 0.15, 'gnYel'); k.cut(1.0, 3.8, 1.2, 2.2, 3.9, 5.1, 0.12); k.b(1.2, 3.0, 0.3, 4.0, 5.0, 0.1, 'steel', { y: 1.25 }); k.seam(5.0, 2, 3, 6.1); for (const s of S) k.bolt(6.4, s, 1.75, 3.6); k.cz(2.4, 0, 5.6, 6.9, 0.55, 0.15, 'steel'); });
    M.group('brl', () => { k.c(8.0, 12.4, 0, 4.0, 1.35, 0.25, 'gnRec'); for (const x of [9.2, 10.4, 11.5]) { k.cut(x - 0.3, x + 0.3, -1.6, 1.6, 3.75, 4.35, 0.08); k.cut(x - 0.3, x + 0.3, -0.35, 0.35, 5, 5.6, 0.08); } k.bore(12.4, 0, 4, 0.65); k.b(7.6, 8.4, 0.3, 5.7, 6.9, 0.1, 'gnRec'); });
    k.grip('gnPoly', { a: 8 }); k.guard(3.4, -0.2);
    M.group('mag', () => { M.frame([5.6, 0, 1.8], [30, -8, 0], () => { k.b(4.2, 7.0, 1.1, -6.6, 2.2, 0.3, 'gnPoly'); k.b(4.0, 7.2, 1.25, -7.4, -6.4, 0.25, 'gnYel'); for (const z of [-4.9, -3.3, -1.7]) k.cut(4.1, 7.1, 0.95, 1.4, z - 0.16, z + 0.16, 0.04, 'brass'); }); });
    M.group('dot', () => { k.b(-1.8, 1.2, 0.85, 5.7, 6.4, 0.15, 'gnDark'); k.ch(-1.2, 0.8, 1.05, 6.2, 8.1, 0.4, 0, 0.2, 'gnPoly'); k.b(0.6, 0.95, 0.7, 6.6, 7.7, 0.1, 'gnRedG'); });
  } };
  /* ---------- Combat knife: own frame at the hand (z 36 when added without raw): blade along +x, edge down ---------- */
  G.knife = { pose: 'knife', muzzle: [13.6, 0, 0.9], eject: null, build(M, k) {
    M.group('blade', () => { M.box([7.4, 0, 0.6], [6.4, 0.42, 1.75], 0.04, { m: 'gnBlade', clip: [[0.433, 0, 0.902, 2.23], [0.432, 0, -0.902, 3.306], [0, 0.94, -0.342, 0.72], [0, -0.94, -0.342, 0.72]] }); k.cut(2.2, 9.4, 0.26, 0.6, 1.0, 1.6, 0.05, 'gnBar'); k.cut(2.2, 9.4, -0.6, -0.26, 1.0, 1.6, 0.05, 'gnBar'); for (let i = 0; i < 5; i++) M.box([2.4 + i * 0.9, 0, 2.4], [0.3, 0.8, 0.3], 0.02, { m: 'gnBlade', sub: 1, rot: [0, 45, 0] }); });
    M.group('hilt', () => { k.b(0.4, 1.4, 0.95, -2.0, 3.0, 0.35, 'gnDark'); k.b(-5.2, 0.6, 0.9, -0.9, 1.6, 0.6, 'gnRub'); for (let i = 0; i < 4; i++) k.b(-4.6 + i * 1.3, -4.1 + i * 1.3, 1.02, -1.05, 1.75, 0.25, 'gnTanD'); k.b(-6.4, -5.0, 1.05, -1.1, 1.8, 0.35, 'steel'); k.b(-0.4, 0.2, 1.05, -1.0, 1.75, 0.2, 'gnYel'); });
  } };

  /* ================= registry ================= */
  const list = {}; for (const id in G) list[id] = { pose: G[id].pose, muzzle: G[id].muzzle, eject: G[id].eject || null, over: G[id].over || 0 };
  const anchor = id => (id === 'knife' ? [0, 0, 36] : RIG25.pose[G[id].pose].gun);
  window.P25GUN = { kit, // kit(M): the shorthand above, for gear packs
    list,
    at(id, key) { const p = G[id][key], a = anchor(id); return p ? p.map((v, i) => +(v + a[i]).toFixed(2)) : null; },
    add(M, id, o = {}) { const prev = M.cur, g = G[id]; if (!g) throw new Error('no gun ' + id); M.L(o.layer || 'gun'); const run = () => { const k = kit(M); k.raw = !!o.raw; g.build(M, k); }; if (o.raw) run(); else M.move(anchor(id), run); M.L(prev); return M; },
  };
  const memo = {};
  function model(id) { if (memo[id]) return memo[id]; const M = new P25Model('gun-' + id); P25GUN.add(M, id);
    if (id !== 'knife' && window.P25SOL && P25SOL.body) P25SOL.body(M, G[id].pose, 'm'); return memo[id] = M; }
  P25SETS.guns = o => p25bakeAll(Object.keys(G).map(id => { const n = +(o.n || 32); return {
    name: 'gun-' + id, cells: n, yaw: yaw25(n), ppu: 6, ss: 2, dust: 0.12, layers: 'cnhgs', vis: ['gun'], get occ() { return model(id).layers.body ? ['body'] : []; }, ctx: [], model: () => model(id),
    meta: { pose: G[id].pose, muzzle: P25GUN.at(id, 'muzzle'), eject: P25GUN.at(id, 'eject'), over: G[id].over || 0, angles: n, prims: model(id).layers.gun.length } }; }), o);
})();
