/* p25 set `notary`: the Tithe's field engineer and the stake guns it plants (Writs), docs/aaa/enemy-notary.md. The same models are baked twice:
   from the tilted camera (nt-*, assets/painted/p25/) and, with top=1, from straight above under the top-down view's sun (ntt-*).
   node tools/bake/p25-run.mjs notary with=_tithe,_tihelp [top=1 out=assets/painted/ntt] [only=nt-body]
   World units, +x forward, +y right, z up, ground at 0. The crane is its own sheet, cut by the body in front of it (occ), so it is drawn over.
   Shadows: the legs' sheet carries the one of legs and hull together, the gun's sheet the one of gun and stake; body and crane have none. */
'use strict';
(() => {
  const S2 = [-1, 1], add = (a, b) => a.map((v, i) => v + b[i]), { seam, louv, riv, sum, seg, ram, knee, hazard, tally, eye, digits } = TI;
  /* a planted foot moves back at the body's speed, a swinging one arcs forward; ph 0..2 */
  function footAt(ph, st, lift) { const q = ((ph % 2) + 2) % 2; if (q >= 1) return [st / 2 - st * (q - 1), 0]; const e = q * q * (3 - 2 * q); return [-st / 2 + st * e, lift * Math.sin(Math.PI * q)]; }

  /* ===================== legs: four stubby spider legs, diagonal pairs step together ===================== */
  const STEP = 18, HZ = 25, FR = 6;
  function legs(M, foot, hz) { let k = 0;
    for (const sx of S2) for (const s of S2) { const [fx, fz] = foot(sx, s), id = 'l' + k++, H = [sx * 10, s * 9, hz], A = [sx * 18 + fx, s * 19, 5.4 + fz], K = knee(H, A, 13.5, 21, [sx * 0.55, s * 0.6, 1.1]), c = sx > 0;
      M.group(id + 'a', () => { M.sph(H, 4, { m: 'tiGun' }); seg(M, H, K, l => { M.box([l * 0.5, 0, 0], [l * 0.5, 2.3, 2.3], 0.6, { m: 'tiGun' }); }); M.sph(K, 3.2, { m: 'tiHullD' }); M.cyl(add(K, [-sx * 2.4, s * 2.4, 0]), add(K, [sx * 2.4, -s * 2.4, 0]), 1.7, 0.3, { m: 'tiSteel' });
        M.cone(add(H, [0, 0, 3]), add(K, [0, 0, 2.4]), 3.4, 2.6, { m: 'tiHull' }); });
      M.group(id + 'b', () => { M.cone(K, A, 2.9, 1.8, { m: 'tiGun' }); const m1 = TI.mixp(K, A, 0.12), m2 = TI.mixp(K, A, 0.66), o = [sx * 1.5, s * 1.5, 0.4];
        M.cone(add(m1, o), add(m2, o), 3, 2.2, { m: c ? 'tiHullL' : 'tiHull' }); const h1 = TI.mixp(K, A, 0.5), h2 = TI.mixp(K, A, 0.6); M.cone(add(h1, o), add(h2, o), 2.75, 2.65, { m: 'tiHaz' }); });
      M.group(id + 'c', () => { M.sph(A, 2.6, { m: 'tiSteel' }); M.cyl([A[0], A[1], A[2] - 4.2], [A[0], A[1], A[2] - 1.4], 5, 0.8, { m: 'tiHullD' }); M.cyl([A[0], A[1], A[2] - 5.3], [A[0], A[1], A[2] - 3.8], 5.7, 0.5, { m: 'tiInk' });
        for (const t of [-0.5, 0.5]) { const an = Math.atan2(s, sx) + t; M.box([A[0] + Math.cos(an) * 5.4, A[1] + Math.sin(an) * 5.4, A[2] - 4], [1.9, 1.3, 1.3], 0.3, { m: 'tiGun', rot: [0, 0, an / TI.D] }); } }); } }

  /* ===================== body: a low hull, the seal plate in front, gas bottles, tool chest, a rack of stakes behind ===================== */
  function stake(M, a, b, r) { const u = b.map((v, i) => v - a[i]), l = Math.hypot(...u), d = u.map(v => v / l), at = t => a.map((v, i) => v + d[i] * t);
    M.cone(at(0), at(l * 0.28), 0.4, r, { m: 'tiSteel' }); M.cyl(at(l * 0.26), at(l - 3), r, 0.3, { m: 'tiGun' }); M.cyl(at(l - 3.4), at(l), r * 1.75, 0.5, { m: 'tiHullL' }); M.cyl(at(l - 0.3), at(l + 0.5), r * 1.15, 0.2, { m: 'tiBrass' }); M.cyl(at(l - 7), at(l - 5.4), r * 1.35, 0.2, { m: 'tiRed' }); }
  function body(M, wr) {
    M.group('belly', () => { M.box([0, 0, 24], [13, 9, 4.6], 1.4, { m: 'tiGun', disp: louv('x', 3, 0.3) }); M.cyl([0, 0, 17.6], [0, 0, 22], 5.4, 0.6, { m: 'tiHullD' }); });
    M.group('hull', () => { M.box([0, 0, 31], [16.5, 11.6, 6.6], 1.3, { m: 'tiHull', clip: [[0.62, 0, 0.78, 13.2], [-0.6, 0, 0.8, 13.6], [0, 0.66, 0.75, 11], [0, -0.66, 0.75, 11], [0.72, 0.7, 0, 17.4], [0.72, -0.7, 0, 17.4], [-0.72, 0.7, 0, 17.6], [-0.72, -0.7, 0, 17.6], [0.7, 0, -0.71, 14]], disp: sum(seam('x', 6.5, 0.3), seam('x', -7.5, 0.3), seam('y', 0, 0.2), riv('x', 3.2, 0, 'y', 7), riv('x', 3.2, 0, 'y', -7)) });
      for (const s of S2) M.box([3, s * 11.4, 32.6], [5.4, 0.5, 1.5], 0.2, { m: 'tiInk', disp: louv('x', 1.9, 0.5) }); });
    M.group('face', () => { // the seal: a brass-rimmed plate with one wide eye
      M.box([16.4, 0, 30], [2.6, 9, 6.2], 0.8, { m: 'tiHullL', rot: [0, -10, 0], clip: [[0, 0.72, 0.7, 9.4], [0, -0.72, 0.7, 9.4], [0, 0.72, -0.7, 9.2], [0, -0.72, -0.7, 9.2]] });
      M.box([19, 0, 32], [0.9, 6.4, 1.7], 0.4, { m: 'tiInk', rot: [0, -10, 0] }); M.box([19.7, 0, 32], [0.7, 5, 0.75], 0.25, { m: wr ? 'tiDead' : 'tiEye', rot: [0, -10, 0] });
      M.cyl([17.4, 0, 27], [19.5, 0, 26.7], 2.5, 0.3, { m: 'tiBrass' }); hazard(M, [17.6, 0, 23.4], [0.5, 8, 1.2], 1, 0, 1, 6); });
    M.group('brow', () => { M.box([12.6, 0, 37.2], [4.6, 7.2, 1.1], 0.5, { m: 'tiHullD', rot: [0, 14, 0] }); for (const s of S2) { M.cyl([12, s * 7.6, 37.8], [15.4, s * 7.6, 37], 1.9, 0.4, { m: 'tiGun' }); M.cyl([15, s * 7.6, 37.1], [16, s * 7.6, 36.9], 1.35, 0.1, { m: wr ? 'tiDead' : 'tiLamp' }); } });
    M.group('deck', () => { M.cyl([-4, 0, 36], [-4, 0, 39.4], 6.6, 0.7, { m: 'tiGun' }); M.cyl([-4, 0, 38.8], [-4, 0, 40.2], 5.2, 0.4, { m: 'tiBrass' }); M.box([5.4, 0, 37.6], [2, 6.6, 0.5], 0.2, { m: 'tiRed' }); tally(M, [5.4, 0, 38.2], [0, 1, 0], [1, 0, 0], 1.5); });
    M.group('chest', () => { M.box([-1.6, -13.6, 32], [7.4, 3.6, 4.6], 0.7, { m: 'tiRed', disp: seam('z', 33.6, 0.35) }); for (const x of [-6, 2.8]) M.box([x, -13.8, 32], [0.8, 4, 5], 0.3, { m: 'tiBrass' }); M.box([-1.6, -17.4, 31.4], [1.5, 0.5, 1.2], 0.2, { m: 'tiSteel' }); tally(M, [-1.6, -13.4, 36.7], [1, 0, 0], [0, 1, 0], 1.8); });
    M.group('gas', () => { [['tiHaz', 34.4], ['tiVerd', 28.6]].forEach(([m, z], i) => { const y = 14 + i * 0.8; M.cyl([-9.4, y, z], [6, y, z], 2.9, 1.1, { m }); M.cyl([5.6, y, z], [8.4, y, z], 1.2, 0.2, { m: 'tiBrass' }); M.cyl([-4, y, z], [-2.6, y, z], 3.15, 0.2, { m: 'tiInk' }); }); for (const x of [-7.4, 3.6]) M.box([x, 14, 31.6], [0.8, 3.6, 6.6], 0.3, { m: 'tiGun' });
      M.chain([[8.4, 14, 34.4], [11, 12, 37], [6, 8, 39.6], [-1, 5, 39.6]], [0.75, 0.75, 0.75, 0.75], { m: 'tiRub' }); });
    M.group('rack', () => { M.box([-17.6, 0, 26.4], [3.2, 10.6, 1.6], 0.5, { m: 'tiGun' }); M.box([-18, 0, 38.6], [2.7, 11, 1], 0.4, { m: 'tiHullD', rot: [0, -8, 0] }); for (const s of S2) M.box([-17.4, s * 10.6, 32.4], [1.6, 0.8, 7], 0.3, { m: 'tiHullD', rot: [0, -8, 0] }); });
    (wr ? [-7.2, 2.4] : [-7.2, -2.4, 2.4, 7.2]).forEach((y, i) => M.group('st' + i, () => stake(M, wr && i ? [-14, y + 5, 22] : [-16.6, y, 21], wr && i ? [-27, y + 9, 42] : [-21, y, 52 + (i % 2) * 2], 1.5)));
    M.group('rear', () => { M.cyl([-13, -8.6, 36], [-15, -9.6, 44], 1.4, 0.2, { m: 'tiHeat' }); M.cyl([-14.6, -9.4, 42], [-15.3, -9.8, 45], 0.9, 0, { m: 'tiInk', sub: 1 }); });
    if (wr) M.group('dmg', () => { M.sph([4, 6, 38], 5, { m: 'tiInk', disp: '1.0*sin(P.x*1.5)*sin(P.z*1.7)*sin(P.y*1.4)' }); M.sph([4, 6, 41], 2.1, { m: 'tiEmber', disp: '0.6*sin(P.x*2.4)*sin(P.y*2.5)' }); M.box([9, 9, 38], [4, 3, 0.5], 0.1, { m: 'tiHullD', rot: [-24, -30, 0] }); }); }

  /* ===================== the crane: a boom, a telescopic forearm, at its end a pile hammer with the torch beside it ===================== */
  const CR = { fold: [[10, 50], [20, 34], 80], up: [[-10, 57], [9, 65], 70], reach: [[5, 55], [25, 47], 28], down: [[11, 49], [27, 25], 90], wreck: [[8, 47], [24, 30], 120] }; // elbow, wrist (x, z), how far the tool points down
  function crane(M, pose, wr) { const [e, w, t] = CR[pose], B = [-4, 0, 41], E = [e[0], 0, e[1]], W = [w[0], 0, w[1]];
    M.group('cb', () => { M.box([-4, 0, 41.6], [3.4, 3.6, 2.6], 0.7, { m: 'tiHullD' }); M.cyl([-4, -4.6, 42], [-4, 4.6, 42], 2.6, 0.4, { m: 'tiSteel' }); });
    M.group('c1', () => { seg(M, B, E, l => { M.box([l * 0.5, 0, 0], [l * 0.5, 2.1, 2.3], 0.6, { m: 'tiHaz' }); for (let i = 0; i < 3; i++) M.box([l * (0.28 + i * 0.22), 0, 0], [1, 2.2, 2.4], 0.1, { m: 'tiInk', rot: [0, 24, 0] }); ram(M, [2, 0, 4], [l - 2.5, 0, 2.9], 1.25); }); });
    M.group('c2', () => { M.cyl([E[0], -3.7, E[2]], [E[0], 3.7, E[2]], 2.9, 0.5, { m: 'tiGun' }); for (const s of S2) M.cyl([E[0], s * 3.6, E[2]], [E[0], s * 4.2, E[2]], 1.6, 0.1, { m: 'tiBrass' });
      seg(M, E, W, l => { M.box([l * 0.32, 0, 0], [l * 0.34, 1.9, 2], 0.5, { m: 'tiHull' }); M.box([l * 0.3, 0, 0], [l * 0.12, 2.1, 2.2], 0.3, { m: 'tiRed' }); M.cyl([l * 0.5, 0, 0], [l, 0, 0], 1.25, 0.1, { m: 'tiSteel' }); M.chain([[2, 2.4, 1], [l * 0.5, 3.4, 3], [l - 1, 2.6, 1.6]], [0.6, 0.6, 0.6], { m: 'tiRub' }); }); });
    M.group('c3', () => M.frame([0, 0, 0], [0, t, 0], () => { // local +x = where the hammer strikes
      M.sph([0, 0, 0], 2.5, { m: 'tiGun' }); M.box([2.6, 0, 0], [2.6, 2.9, 2.9], 0.6, { m: 'tiHullD' }); M.cyl([4, 0, 0], [9.4, 0, 0], 4, 0.6, { m: 'tiSteel' }); M.cyl([5, 0, 0], [6.4, 0, 0], 4.3, 0.2, { m: 'tiHaz' }); M.cyl([9, 0, 0], [10.2, 0, 0], 3, 0.3, { m: 'tiBrass' });
      M.cyl([0, -4.6, 0], [8, -5, 0], 1.35, 0.2, { m: 'tiBrass' }); M.cyl([7.6, -5, 0], [12.6, -5.2, 0], 0.85, 0.1, { m: 'tiHeat' }); if (!wr) M.sph([12.8, -5.2, 0], 0.7, { m: 'tiLamp' }); }, W)); }
  const tip = p => { const [, w, t] = CR[p], a = t * TI.D; return [w[0] + Math.cos(a) * 13.4, -5.2, w[1] - Math.sin(a) * 13.4].map(v => +v.toFixed(1)); };

  /* ===================== the Writ: an iron stake that opens into a small twin gun ===================== */
  function writBase(M, st, wr) { // st 0 = driven in and shut, 1 = half open, 2 = open
    M.group('shaft', () => { M.cone([0, 0, 0], [0, 0, 9], 4.2, 3.1, { m: 'tiGun' }); M.cyl([0, 0, 8], [0, 0, 21], 2.5, 0.3, { m: 'tiGun' }); M.cyl([0, 0, 11], [0, 0, 13.2], 3.4, 0.4, { m: 'tiRed' }); M.cyl([0, 0, 18.6], [0, 0, 21.4], 3.7, 0.5, { m: 'tiHullL' }); M.cyl([0, 0, 21], [0, 0, 22.6], 2.9, 0.3, { m: 'tiBrass' }); });
    const f = [0, 0.55, 1][st]; for (let k = 0; k < 4; k++) M.group('claw' + k, () => { const a = (k + 0.5) * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), at = (r, z) => [c * r, s * r, z], R = 4 + 9.5 * f, z = 17 * (1 - f) + 1.2, e = at(4 + 3.4 * f, 10 + 5 * (1 - f)); if (wr && k === 0) { M.cone(at(3, 6), at(7, 5), 1.7, 1, { m: 'tiInk' }); return; }
      M.cone(at(2.6, 6.5), e, 2, 1.8, { m: 'tiHullD' }); M.cone(e, at(R, z), 1.8, 1, { m: 'tiHull' }); M.cone(at(R, z), at(R + 2 * f, z - 1.8 * f + 1.6 * (1 - f)), 1.1, 0.3, { m: 'tiSteel' }); });
    M.group('earth', () => { M.cyl([0, 0, -1], [0, 0, 0.9], 5.6, 0.6, { m: 'tiRust', disp: '0.7*sin(P.x*2.1)*sin(P.y*1.9)' }); }); }
  function writGun(M, wr) { // turns on top of the shaft
    M.group('yoke', () => { M.cyl([0, 0, 22.4], [0, 0, 25], 3.4, 0.5, { m: 'tiGun' }); for (const s of S2) M.box([0, s * 4.6, 27.4], [2.4, 0.8, 3.6], 0.3, { m: 'tiHullD' }); });
    M.group('box', () => { M.box([-1.4, 0, 29], [6.4, 3.9, 3.6], 0.7, { m: 'tiHull', clip: [[-0.6, 0, 0.8, 5.4], [0, 0.7, 0.71, 4.4], [0, -0.7, 0.71, 4.4]] }); M.box([-2, 0, 33], [3, 1.4, 0.7], 0.2, { m: 'tiHaz' }); M.cyl([-5.4, -4.6, 27.6], [-5.4, 4.6, 27.6], 3.1, 0.5, { m: 'tiBrass' }); M.cyl([-5.4, -5.1, 27.6], [-5.4, 5.1, 27.6], 1.3, 0.2, { m: 'tiGun' }); });
    M.group('plate', () => { // the notice nailed on: a red shield with the ledger tally
      M.box([6.2, 0, 31], [0.9, 7.6, 6], 0.4, { m: 'tiRed', rot: [0, -12, 0], clip: [[0, 0.72, 0.7, 8], [0, -0.72, 0.7, 8], [0, 0.72, -0.7, 7.4], [0, -0.72, -0.7, 7.4], ...(wr ? [[0, -0.8, 0.6, 3.6]] : [])] }); M.box([7, 0, 26.4], [0.6, 5.8, 0.7], 0.2, { m: 'tiBrass', rot: [0, -12, 0] }); if (!wr) { tally(M, [6.4, -0.2, 34.9], [0, 1, 0], [-0.2, 0, 0.98], 1.5); M.box([7.3, 0, 30.8], [0.6, 2.7, 0.85], 0.2, { m: 'tiInk' }); M.box([7.8, 0, 30.8], [0.4, 2.1, 0.42], 0.1, { m: 'tiEye' }); } });
    for (const s of S2) M.group('b' + s, () => { M.cyl([4, s * 4.4, 28.2], [11, s * 4.4, 28.2], 1.7, 0.3, { m: 'tiGun' }); M.cyl([10, s * 4.4, 28.2], [17.6, s * 4.4, 28.2], 1, 0.1, { m: 'tiSteel' }); M.cyl([16, s * 4.4, 28.2], [18.6, s * 4.4, 28.2], 1.5, 0.2, { m: 'tiGun' }); M.cyl([18, s * 4.4, 28.2], [19, s * 4.4, 28.2], 0.8, 0, { m: 'tiInk', sub: 1 }); }); }
  function writCap(M, st) { // the shut gun: the plates folded round the top of the stake
    M.group('cap', () => { if (st === 0) { M.box([0, 0, 28], [3.6, 3.9, 5.6], 0.7, { m: 'tiHull', clip: [[0.5, 0.5, 0.7, 6], [0.5, -0.5, 0.7, 6], [-0.5, 0.5, 0.7, 6], [-0.5, -0.5, 0.7, 6]] }); M.box([3.7, 0, 27.6], [0.5, 3.2, 4.2], 0.2, { m: 'tiRed' }); M.cyl([0, 0, 33], [0, 0, 35], 3, 0.5, { m: 'tiHullL' }); M.cyl([0, 0, 34.6], [0, 0, 35.6], 2, 0.2, { m: 'tiBrass' }); for (const s of S2) M.cyl([-1, s * 4.3, 23], [-1, s * 4.3, 33], 1.1, 0.2, { m: 'tiGun' }); return; }
      M.box([-1, 0, 28.6], [5, 3.9, 4.2], 0.7, { m: 'tiHull', rot: [0, 26, 0] }); M.box([4.6, 0, 29.6], [0.8, 5.4, 5.2], 0.3, { m: 'tiRed', rot: [0, 20, 0] }); for (const s of S2) { M.cyl([2, s * 4.4, 28], [10, s * 4.4, 22], 1.3, 0.2, { m: 'tiGun' }); } M.cyl([-5, -4.4, 29.4], [-5, 4.4, 29.4], 2.7, 0.4, { m: 'tiBrass' }); M.box([5.4, 0, 30.4], [0.5, 2, 0.4], 0.1, { m: 'tiEye' }); }); }

  window.P25SETS.notary = o => { const top = !!o.top, nn = d => o.n ? Math.min(+o.n, d) : d, T = nn(32), T2 = nn(24), L = nn(16), W8 = nn(8), W6 = nn(6), cache = {}, mem = (k, fn) => cache[k] || (cache[k] = fn()), pre = top ? 'ntt-' : 'nt-';
    const base = { ...TI.DUST, small: 1, expo: 0.8, misc: { rust: 0.85 }, ...(top ? { pitch: 90, sun: (l => l.map(v => v / Math.hypot(...l)))([-0.6, -0.8, 1.15]), layers: 'cs', expo: 0.95 } : {}) }, pp = (a, b) => top ? b : a;
    const mk = (name, fn) => () => mem(name, () => { const M = new P25Model('nt' + name); fn(M); return M; }), stand = (sx, s) => [0, 0];
    const lg = f => mk('leg' + f, M => { M.L('legs'); legs(M, f === FR ? stand : (sx, s) => footAt(f / FR * 2 + (sx * s > 0 ? 0 : 1), STEP, 6), HZ + BOB[f]); M.L('body'); M.frame([0, 0, 0], [0, 0, 0], () => body(M), [0, 0, BOB[f]]); });
    const BOB = [-1, 0.5, -0.3, -1, 0.5, -0.3, -0.6], POSES = ['fold', 'up', 'reach', 'down'], frames = (o.frames ? o.frames.split(',').map(Number) : [0, 1, 2, 3, 4, 5, 6]);
    const all = wr => M => { M.L('all'); body(M, wr); crane(M, wr ? 'wreck' : 'fold', wr); legs(M, (sx, s) => [sx * 3 + (s > 0 ? 4 : -2), 4 + (sx * s > 0 ? 3 : 0)], HZ); };
    const specs = [
      { name: pre + 'legs', cells: frames.length * L, model: i => lg(frames[(i / L) | 0])(), key: i => 'f' + ((i / L) | 0), yaw: i => yaw25(L)(i % L), vis: ['legs'], occ: ['body'], ppu: pp(1.8, 2.2), ...base, layers: top ? 'cs' : 'cnhs', meta: { yaws: L, frames: FR, stand: FR, step: STEP, bob: BOB } },
      { name: pre + 'body', cells: T2, model: mk('body', M => { M.L('body'); body(M); M.L('legs'); legs(M, stand, HZ); }), yaw: yaw25(T2), vis: ['body'], ctx: ['legs'], ppu: pp(2.9, 3.4), ...base, layers: top ? 'c' : 'cnhg', dust: 0.3, meta: { yaws: T2, eye: [20.4, 0, 32], vent: [-15.3, -9.8, 45] } },
      { name: pre + 'crane', cells: POSES.length * T2, model: i => mk('cr' + ((i / T2) | 0), M => { M.L('crane'); crane(M, POSES[(i / T2) | 0]); M.L('body'); body(M); M.L('legs'); legs(M, stand, HZ); })(), key: i => 'p' + ((i / T2) | 0), yaw: i => yaw25(T2)(i % T2), vis: ['crane'], occ: ['body', 'legs'], ppu: pp(2.8, 3.2), ...base, layers: top ? 'c' : 'cnh', dust: 0.15, meta: { yaws: T2, poses: POSES, tips: POSES.map(tip) } },
      { name: pre + 'dead', cells: L, model: mk('dead', all(1)), yaw: yaw25(L), tilt: () => [14, 8, 0, -15], tiltAt: [0, 0, 22], vis: ['all'], ppu: pp(2.3, 2.7), ...base, misc: { char: 0.6, rust: 0.7 }, meta: { yaws: L, smoke: [4, 6, 26] } },
      { name: pre + 'writ', cells: 3 * W8, model: i => { const s = (i / W8) | 0; return mk('w' + s, M => { M.L('b'); writBase(M, s); if (s < 2) writCap(M, s); })(); }, key: i => 's' + ((i / W8) | 0), yaw: i => yaw25(W8)(i % W8), vis: ['b'], ppu: pp(3.3, 3.8), ...base, meta: { yaws: W8, states: ['shut', 'half', 'open'] } },
      { name: pre + 'writd', cells: L, model: mk('wd', M => { M.L('b'); writBase(M, 2, 1); M.frame([0, 0, 23], [16, 34, 20], () => writGun(M, 1), [2.4, 1, -1.5]); M.group('em', () => M.sph([-1, 0, 25], 2, { m: 'tiEmber', disp: '0.4*sin(P.x*3.0)*sin(P.y*3.1)' })); }), yaw: yaw25(L), tilt: () => [9, 11, 0, -1.4], vis: ['b'], ppu: pp(2.9, 3.4), ...base, misc: { char: 0.55, rust: 0.7 }, meta: { yaws: L, smoke: [3, 1, 24] } },
      { name: pre + 'gun', cells: T, model: mk('gun', M => { M.L('g'); writGun(M); M.L('b'); writBase(M, 2); }), yaw: yaw25(T), vis: ['g'], occ: ['b'], ppu: pp(3.3, 3.8), ...base, dust: 0.2, meta: { yaws: T, muzzle: [19, 4.4, 28.2], eye: [8.4, 0, 30.8] } },
    ];
    if (!top) specs.push({ name: 'nt-tum', cells: 6 * W6, model: mk('tum', all(0)), yaw: i => yaw25(W6)(i % W6), tilt: i => [((i / W6) | 0) % 2 ? 9 : -9, ((i / W6) | 0) / 6 * 360, 0, 34 - 26], tiltAt: [0, 0, 26], vis: ['all'], ppu: 1.25, ...base, layers: 'cs', dust: 0.1, misc: { char: 0.3, rust: 0.6 }, meta: { yaws: W6, flips: 6, up: 34 } });
    return p25bakeAll(specs, o); };
})();
