/* p25 set `tithe`: the Tithe's troops and machines for the 2.5D view. Bailiff (rifle trooper), Shear (blade runner), Assessor (heavy; the
   Prime is the same sheets drawn bigger), Levy (rocket carrier), Lien (drone), the Collector dropship and the Levy's rocket; each with its
   wreck and, for the ones light enough to be thrown, a tumbling body. Bake: node tools/bake/p25-run.mjs tithe with=_tithe,_tihelp [only=ti-bailiff]
   World units, +x forward, +y right, z up, ground at 0; the soldier is 57 tall. Pivots and muzzles are in each spec's meta. */
'use strict';
(() => {
  const S2 = [-1, 1], add = (a, b) => a.map((v, i) => v + b[i]);
  const { D, seam, louv, riv, sum, seg, ram, knee, digits, hazard, tally, eye, hole } = TI;
  /* a planted foot moves back at the body's speed, a swinging one arcs forward. ph 0..2, st = world units per step */
  function footAt(ph, right, st, lift) { const q = (right ? ph + 1 : ph) % 2; if (q >= 1) return { x: st / 2 - st * (q - 1), z: 0, p: 0 };
    const e = q * q * (3 - 2 * q); return { x: -st / 2 + st * e, z: lift * Math.sin(Math.PI * q), p: 30 * Math.cos(Math.PI * q) * Math.sin(Math.PI * q) }; }

  /* ===================== Bailiff ===================== */
  const B = { hz: 27, hy: 5.4, fy: 6.6, step: 22 };
  function bailiffLegs(M, f, hz, limp) {
    S2.forEach((s, k) => { const ft = f[k], H = [0, s * B.hy, hz], A = [ft.x, s * (ft.y || B.fy), ft.z + 5], K = knee(H, A, 12.4, 12, [1, 0, 0]);
      M.group('th' + k, () => { M.sph(H, 3.6, { m: 'tiGun' });
        seg(M, H, K, l => { M.box([l * 0.5, 0, 0], [l * 0.46, 2.4, 2.4], 0.7, { m: 'tiGun' }); M.box([l * 0.45, 0, 1.6], [l * 0.36, 3.5, 2.4], 0.7, { m: 'tiHull', clip: [[0.7, 0, 0.7, 4.6], [0, 0.75, 0.66, 3.4], [0, -0.75, 0.66, 3.4]] });
          M.box([l * 0.42, s * 3.5, -0.4], [l * 0.24, 0.5, 1.7], 0.2, { m: 'tiRed' }); ram(M, [2, 0, -3], [l - 0.5, 0, -2.6], 0.9); }); });
      M.group('sh' + k, () => { M.cyl(add(K, [0, -3.3, 0]), add(K, [0, 3.3, 0]), 2.6, 0.4, { m: 'tiGun' });
        seg(M, K, A, l => { M.box([0.2, 0, 2.6], [2.9, 2.9, 1.2], 0.5, { m: 'tiHaz' }); // knee cap
          M.box([l * 0.5, 0, 0], [l * 0.45, 2, 2], 0.6, { m: 'tiGun' }); M.box([l * 0.56, 0, 1.9], [l * 0.34, 3.3, 2], 0.6, { m: 'tiHullL', clip: [[0.5, 0, 0.87, 5.2], [0, 0.75, 0.66, 3.1], [0, -0.75, 0.66, 3.1]] });
          M.box([l * 0.55, 0, -1.9], [l * 0.28, 2, 1], 0.4, { m: 'tiHullD' }); }); });
      M.group('ft' + k, () => { M.sph(A, 2.4, { m: 'tiGun' }); M.frame(A, [0, ft.p, 0], () => { const [X, Y] = A, Z = A[2] - 5;
        M.box([X + 1.6, Y, Z + 2], [6, 3.7, 2], 0.6, { m: 'tiHullD', clip: [[0.45, 0, 0.89, 3.6], [-0.7, 0, 0.7, 4.9]] }); M.box([X + 1.4, Y, Z + 0.8], [6.6, 3.9, 0.8], 0.3, { m: 'tiInk' });
        for (const t of [-1.9, 1.9]) M.box([X + 7.6, Y + t, Z + 1.3], [2, 1.5, 1.3], 0.3, { m: 'tiGun', clip: [[0.6, 0, 0.8, 1.2]] }); }); }); });
    M.group('pelvis', () => { M.box([-0.4, 0, hz + 0.6], [4, 5.4, 3], 0.9, { m: 'tiGun' }); M.box([4, 0, hz - 1.2], [0.8, 3, 4], 0.4, { m: 'tiHull', clip: [[0, 0.8, -0.6, 3.4], [0, -0.8, -0.6, 3.4]] }); M.box([4.7, 0, hz - 0.2], [0.3, 1.5, 1.2], 0.1, { m: 'tiBrass' });
      M.box([0, 0, hz + 3], [4.8, 6.4, 1], 0.4, { m: 'tiHullD' }); for (const s of S2) M.box([0, s * 7, hz], [2.2, 1, 2.4], 0.4, { m: 'tiInk' }); }); }
  /* the rifle: the grip at the origin, bore along +x */
  function levyRifle(M) { const g = 'rifle'; M.group(g, () => {
    M.box([2, 0, 0.5], [8, 1.6, 2.4], 0.4, { m: 'tiGun', clip: [[-0.6, 0, 0.8, 5.6]] }); M.box([3, 0, 3.1], [6.6, 1.1, 0.7], 0.2, { m: 'tiHullD' });
    M.box([4, 1.7, 0.4], [3.6, 0.3, 1.2], 0.1, { m: 'tiBrass' }); M.box([-8.6, 0, -0.4], [3.4, 1.2, 2.2], 0.5, { m: 'tiHullD', clip: [[0.5, 0, -0.87, 1.6]] });
    M.cyl([4.2, 0, -5.6], [4.8, 0, -1], 2.3, 0.4, { m: 'tiRed' }); M.cyl([4.1, 0, -6], [4.2, 0, -5.2], 1.7, 0.1, { m: 'tiBrass' });
    M.cyl([9, 0, 1.2], [18, 0, 1.2], 1.9, 0.3, { m: 'tiHullD' }); for (const x of [11, 13.4, 15.8]) M.tor([x, 0, 1.2], 1.9, 0.42, { m: 'tiGun', rot: [0, 90, 0] });
    M.cyl([17, 0, 1.2], [25, 0, 1.2], 0.95, 0.1, { m: 'tiSteel' }); M.box([24.4, 0, 1.2], [1.8, 1.5, 1.5], 0.3, { m: 'tiGun' }); M.box([12.5, 0, -1.4], [4.4, 1, 0.8], 0.3, { m: 'tiInk' });
    M.box([2.6, 0, 5], [2.6, 0.9, 1.1], 0.3, { m: 'tiInk' }); M.cyl([5, 0, 5], [5.6, 0, 5], 0.8, 0.1, { m: 'tiEye' }); M.box([25.9, 0, 1.2], [0.4, 0.8, 0.8], 0.1, { m: 'tiEye' }); }); }
  function arm(M, id, Sh, El, Ha, s) { M.group('arm' + id, () => { M.cap(Sh, El, 2, { m: 'tiGun' }); M.sph(El, 2.5, { m: 'tiHullD' }); M.cap(El, Ha, 1.7, { m: 'tiGun' });
    seg(M, El, Ha, l => { M.box([l * 0.5, 0, 0], [l * 0.34, 2.6, 2.6], 0.7, { m: 'tiHull', clip: [[0, 0.7, 0.7, 2.9], [0, -0.7, 0.7, 2.9], [0, 0.7, -0.7, 2.9], [0, -0.7, -0.7, 2.9]] }); }); M.box(Ha, [2, 1.7, 1.9], 0.6, { m: 'tiInk' }); }); }
  function bailiffTop(M, pose, wr) { // pose: 'aim' the rifle up, 'port' the rifle held low across the chest
    M.group('waist', () => { M.cyl([0, 0, 28], [0, 0, 34], 4.2, 0.4, { m: 'tiGun', disp: '0.35*smoothstep(-0.2,0.5,sin(P.z*3.4))' }); for (const s of S2) ram(M, [2.6, s * 3.8, 29], [3.4, s * 5.2, 36], 0.9); });
    M.group('chest', () => {
      M.box([-0.6, 0, 40.4], [6.6, 9.2, 7.2], 1.2, { m: 'tiHull', clip: [[0.75, 0, -0.66, 5.8], [0, 0.72, -0.7, 8.6], [0, -0.72, -0.7, 8.6], [0, 0.6, 0.8, 9.2], [0, -0.6, 0.8, 9.2]], disp: sum(seam('y', 5.4, 0.25), seam('y', -5.4, 0.25)) });
      M.box([5.4, 0, 42.4], [2.2, 7, 4.6], 0.7, { m: 'tiHullL', rot: [0, -10, 0], clip: [[0, 0.8, -0.6, 6.6], [0, -0.8, -0.6, 6.6], [0.8, 0.6, 0, 4.4], [0.8, -0.6, 0, 4.4]] });
      M.box([7.5, 0, 38.4], [0.4, 2.8, 1], 0.15, { m: 'tiBrass', rot: [0, 24, 0] }); M.box([4.6, 0, 35.6], [1.6, 4.4, 1.6], 0.4, { m: 'tiHullD', disp: louv('y', 1.7, 0.4) }); });
    M.group('head', () => { M.cyl([0.6, 0, 46], [1.2, 0, 49], 3, 0.3, { m: 'tiGun' }); M.box([-0.6, 0, 48], [3.6, 6, 1.6], 0.6, { m: 'tiHullD', clip: [[0.7, 0.7, 0, 4.4], [0.7, -0.7, 0, 4.4]] });
      M.box([2.6, 0, 52], [5, 3.9, 3.8], 0.7, { m: 'tiHullL', clip: [[0.62, 0, 0.78, 4.8], [0.7, 0, -0.71, 4.4], [0.72, 0.7, 0, 4.7], [0.72, -0.7, 0, 4.7], [0, 0.7, 0.71, 4.5], [0, -0.7, 0.71, 4.5]] });
      M.box([6.9, 0, 52.2], [1.5, 3.6, 1.15], 0.2, { m: 'tiInk' }); M.box([7.6, 0, 52.2], [1, 2.9, 0.6], 0.2, { m: wr ? 'tiDead' : 'tiEye' });
      M.box([-0.6, 0, 56], [3.2, 0.7, 1], 0.3, { m: 'tiRed' }); M.cyl([-2.4, -3.4, 52], [-3.2, -3.6, 60], 0.3, 0, { m: 'tiInk' }); for (const s of S2) M.cyl([1, s * 3.4, 52], [1, s * 4.6, 52], 1.5, 0.2, { m: 'tiGun' }); });
    // the strongbox on its back
    M.group('box', () => { M.box([-10.4, 0, 41.4], [4.4, 7.4, 8.4], 0.9, { m: 'tiRed', disp: sum(seam('z', 46.4, 0.3), riv('y', 2.5, 1.25, 'z', 48.4)) });
      for (const y of [-4.6, 4.6]) M.box([-10.6, y, 41.4], [4.9, 0.9, 8.8], 0.3, { m: 'tiBrass' }); M.cyl([-15.4, 0, 41], [-14.4, 0, 41], 2.6, 0.3, { m: 'tiBrass' }); M.tor([-15.6, 0, 41], 1.8, 0.4, { m: 'tiSteel', rot: [0, 90, 0] });
      tally(M, [-10.4, 0, 49.9], [0, 1, 0], [1, 0, 0], 2.2); M.box([-5.4, 0, 41], [1.4, 6, 6.6], 0.4, { m: 'tiGun' });
      for (const s of S2) { M.cyl([-9.4, s * 8.6, 38], [-10.6, s * 9.2, 52], 1.35, 0.2, { m: 'tiHeat' }); M.cyl([-10.4, s * 9.1, 50], [-10.9, s * 9.3, 53.4], 0.85, 0, { m: 'tiInk', sub: 1 }); } });
    M.group('pauld', () => { for (const s of S2) { if (wr && s < 0) { M.sph([0, -10, 43], 3, { m: 'tiGun' }); continue; }
        M.box([-0.6, s * 12, 46], [5.8, 4, 3.6], 1, { m: 'tiHull', rot: [s * -16, 0, 0], clip: [[0.7, s * 0.3, 0.64, 5.6], [-0.7, s * 0.3, 0.64, 5.6], [0, s * 0.7, 0.71, 4.6]] });
        M.box([-0.6, s * 15.6, 43.4], [5.4, 0.7, 1.3], 0.2, { m: 'tiHaz', rot: [s * -16, 0, 0] }); for (const x of [-4, -1.8, 0.4, 2.6]) M.box([x, s * 16.15, 43.3], [0.55, 0.25, 1.4], 0, { m: 'tiInk', rot: [s * -16, 26, 0] });
        M.box([5, s * 12, 46.4], [0.6, 2.4, 1.4], 0.2, { m: 'tiHullD' }); } tally(M, [-0.8, 12.4, 49.65], [0, 1, 0], [1, 0, 0], 1.7); });
    if (pose === 'aim') { M.frame([0, 0, 0], [0, 0, 0], () => levyRifle(M), [11, 5.2, 37.4]); arm(M, 'R', [0, 11.5, 43.4], [3.4, 13.6, 35], [10.2, 6, 35.4], 1); arm(M, 'L', [0, -11.5, 43.4], [9.5, -11.4, 36], [21, 3.2, 36], -1); }
    else if (pose === 'port') { M.frame([0, 0, 0], [0, 26, -38], () => levyRifle(M), [9.6, 6.4, 35]); arm(M, 'R', [0, 11.5, 43.4], [1.6, 14.4, 34.6], [9, 7, 33.4], 1); arm(M, 'L', [0, -11.5, 43.4], [5.6, -14, 35.4], [17.6, -3.6, 31], -1); }
    else { arm(M, 'R', [0, 11.5, 43.4], [4, 15.6, 34.4], [11, 18, 27], 1); if (!wr) arm(M, 'L', [0, -11.5, 43.4], [-2, -16.6, 34.6], [4, -20, 26], -1); else M.cap([0, -10.5, 43], [1.5, -13.6, 39], 1.6, { m: 'tiInk' }); } }
  const bLegs = i => { const M = new P25Model('tibleg' + i); M.L('legs'); const ph = i / 4; bailiffLegs(M, i === 8 ? [{ x: -4.5, z: 0, p: 0, y: 7.6 }, { x: 4.5, z: 0, p: 0, y: 7.6 }] : [footAt(ph, 0, B.step, 7.5), footAt(ph, 1, B.step, 7.5)], B.hz + bBob[i]);
    M.L('cover'); M.box([-2, 0, 42], [10, 10, 9], 3, {}); return M; };
  const bBob = [-1.4, -0.6, 0.4, -0.4, -1.4, -0.6, 0.4, -0.4, -0.8];
  const bTop = pose => { const M = new P25Model('tib' + pose); M.L('top'); bailiffTop(M, pose); M.L('legs'); bailiffLegs(M, [{ x: -4.5, z: 0, p: 0 }, { x: 4.5, z: 0, p: 0 }], B.hz); return M; };
  function bailiffLimp(wr) { const M = new P25Model('tiblimp' + (wr ? 'w' : '')); M.L('all'); bailiffTop(M, 'limp', wr); bailiffLegs(M, [{ x: -8, z: 3, p: 24, y: 9 }, { x: 6, z: 4, p: -12, y: 10 }], B.hz, 1);
    if (wr) M.group('dmg', () => { M.sph([-9, -4, 47.5], 4.6, { m: 'tiInk', sub: 1, disp: '0.9*sin(P.x*1.7)*sin(P.z*1.9)*sin(P.y*1.5)' }); }); if (wr) M.group('emb', () => { M.sph([-9, -3.4, 43.4], 2.2, { m: 'tiEmber', disp: '0.4*sin(P.x*3.0)*sin(P.y*3.1)' }); M.box([-6, -9, 45], [1, 4, 0.4], 0.1, { m: 'tiHullD', rot: [40, 10, 0] }); M.chain([[0, -10, 43], [3, -15, 43], [5, -15, 38]], [0.5, 0.5, 0.4], { m: 'tiBrass' }); }); return M; }

  /* ===================== Shear ===================== */
  const H = { hz: 25, step: 30 };
  function shearLegs(M, f, hz) { S2.forEach((s, k) => { const ft = f[k], P = [-3, s * 4.4, hz], A = [ft.x - 5.5, s * (ft.y || 6.6), ft.z + 9.5], K = knee(P, A, 13, 13.5, [1, 0, 0.1]), T = [ft.x + 1.5, s * (ft.y || 6.6), ft.z + 1.6];
      M.group('th' + k, () => { M.sph(P, 3.3, { m: 'tiGun' }); seg(M, P, K, l => { M.box([l * 0.5, 0, 0], [l * 0.46, 1.8, 2], 0.6, { m: 'tiGun' }); M.box([l * 0.44, s * 0.8, 0.8], [l * 0.4, 2.3, 3], 0.7, { m: 'tiHull', clip: [[0.65, 0, 0.76, 4.6], [0.6, 0, -0.8, 3.8]] }); M.box([l * 0.4, s * 3.1, 1], [l * 0.22, 0.35, 0.8], 0.1, { m: 'tiRed' }); }); });
      M.group('sh' + k, () => { M.cyl(add(K, [0, -2.4, 0]), add(K, [0, 2.4, 0]), 2, 0.3, { m: 'tiSteel' }); seg(M, K, A, l => { M.box([l * 0.5, 0, 0], [l * 0.46, 1.4, 1.5], 0.5, { m: 'tiHullD' }); M.box([l * 0.4, 0, 1.5], [l * 0.34, 1.9, 1], 0.4, { m: 'tiHullL', clip: [[0.5, 0, 0.87, 3.6]] }); ram(M, [1, 0, -2.2], [l - 1, 0, -1.8], 0.8); }); });
      M.group('ft' + k, () => { M.cyl(add(A, [0, -2, 0]), add(A, [0, 2, 0]), 1.7, 0.3, { m: 'tiGun' }); M.cone(A, T, 1.6, 1.7, { m: 'tiHullD' });
        for (const e of [-1, 1]) M.cone(T, add(T, [6.4, e * 2.4, -1.1]), 1.5, 0.35, { m: 'tiSteel' }); M.cone(T, add(T, [-3.6, 0, -1]), 1.2, 0.3, { m: 'tiSteel' }); }); }); }
  /* a curved cutting blade from wrist W through mid point C to tip T; e: which way the edge looks (local z) */
  function blade(M, id, W, C, T, hot) { M.group('bl' + id, () => {
      seg(M, W, C, l => { M.box([l * 0.5, 0, 0], [l * 0.55, 0.62, 2.5], 0.15, { m: 'tiSteel' }); M.box([l * 0.42, 0, -1.7], [l * 0.46, 0.95, 0.9], 0.2, { m: 'tiGun' }); M.box([l * 0.52, 0, 2.5], [l * 0.52, 0.3, 0.4], 0, { m: hot ? 'tiHot' : 'tiSteel' }); });
      seg(M, C, T, l => { M.box([l * 0.45, 0, 0], [l * 0.55, 0.52, 2.5], 0.1, { m: 'tiSteel', clip: [[4.7 / Math.hypot(4.7, l), 0, -l / Math.hypot(4.7, l), 0.385 * l / Math.hypot(4.7, l)]] }); M.box([l * 0.42, 0, 2.45], [l * 0.52, 0.28, 0.4], 0, { m: hot ? 'tiHot' : 'tiSteel' }); }); }); }
  const SHP = { // elbow, wrist, blade middle, tip per pose (y for the right side)
    run: [[2, 15, 33], [11, 17.5, 28], [24, 18.5, 25], [38, 12, 27]], wind: [[-1, 15.5, 43], [7, 19, 51], [18, 22, 58], [33, 19, 60]], cut: [[11, 12, 31], [20, 9, 26], [31, 2, 21], [40, -9, 19]], limp: [[-2, 16, 30], [2, 21, 22], [10, 26, 16], [20, 29, 9]] };
  function shearTop(M, pose, wr) { const hot = pose === 'wind' || pose === 'cut';
    M.group('spine', () => { M.cone([-6, 0, 27], [4, 0, 33], 4, 3.6, { m: 'tiGun' }); M.cyl([-3, -4.6, 25.4], [-3, 4.6, 25.4], 2.8, 0.4, { m: 'tiGun' }); });
    M.group('hull', () => { M.box([1, 0, 35], [12, 5.6, 4.8], 0.9, { m: 'tiHull', rot: [0, 8, 0], clip: [[0.55, 0, 0.84, 8], [0.5, 0.87, 0, 7], [0.5, -0.87, 0, 7], [0, 0.7, 0.71, 5.4], [0, -0.7, 0.71, 5.4], [-0.7, 0, -0.7, 8], [-0.6, 0.8, 0, 8.4], [-0.6, -0.8, 0, 8.4], [0, 0.7, -0.71, 5.6], [0, -0.7, -0.71, 5.6]], disp: seam('x', 3, 0.3) });
      M.box([-0.6, 0, 40], [7, 1.8, 0.7], 0.2, { m: 'tiRed', rot: [0, 8, 0] }); for (const s of S2) M.box([-2, s * 5.2, 35.4], [5, 0.6, 1.5], 0.2, { m: 'tiInk', rot: [0, 8, 0], disp: louv('x', 1.7, 0.4) }); });
    M.group('fins', () => { [[-1, 8.5, 5.2], [-6, 7.6, 5.4], [-10.6, 6, 5]].forEach(([x, h, w]) => M.box([x, 0, 39 + h * 0.4], [w * 0.62, 0.45, h * 0.75], 0.1, { m: 'tiHullL', rot: [0, -34, 0], clip: [[0.72, 0, 0.7, h * 0.42]] })); });
    M.group('head', () => { M.cone([9, 0, 34], [13.5, 0, 34], 2.6, 2.2, { m: 'tiGun' }); M.box([16.6, 0, 34.4], [5.4, 3, 2.7], 0.5, { m: 'tiHullL', rot: [0, 12, 0], clip: [[0.42, 0, 0.91, 2.9], [0.55, 0.83, 0, 3.5], [0.55, -0.83, 0, 3.5], [0.5, 0, -0.87, 3.2]] });
      for (const s of S2) { M.box([18.4, s * 2.1, 35], [1.7, 0.9, 0.95], 0.2, { m: 'tiInk', rot: [0, 12, s * 30] }); M.box([19, s * 2.3, 35.1], [1.1, 0.7, 0.5], 0.15, { m: wr ? 'tiDead' : 'tiEye', rot: [0, 12, s * 30] }); } M.box([13.4, 0, 37], [2.6, 0.5, 0.8], 0.1, { m: 'tiHaz', rot: [0, 14, 0] }); });
    M.group('tank', () => { M.cyl([-12, 0, 32.6], [-6, 0, 33.4], 3, 0.6, { m: 'tiHullD' }); for (const s of S2) { M.cyl([-15, s * 2.6, 34.6], [-8, s * 2.8, 35.6], 1.3, 0.2, { m: 'tiHeat' }); M.cyl([-16, s * 2.55, 34.4], [-13, s * 2.6, 34.9], 0.8, 0, { m: 'tiInk', sub: 1 }); } });
    S2.forEach((s, k) => { if (wr && s < 0) return; const q = SHP[pose].map(v => [v[0], s * v[1], v[2]]), Sh = [4, s * 7, 37];
      M.group('arm' + k, () => { M.sph(Sh, 3.2, { m: 'tiGun' }); M.box([3.4, s * 8.4, 39.6], [4.2, 2.8, 1.5], 0.6, { m: 'tiHull', rot: [s * -26, 0, 0], clip: [[0.7, s * 0.7, 0, 4], [-0.7, s * 0.7, 0, 4]] }); M.box([3.4, s * 10.9, 38], [3, 0.4, 0.8], 0.1, { m: 'tiHaz', rot: [s * -26, 0, 0] });
        M.cap(Sh, q[0], 1.6, { m: 'tiGun' }); M.sph(q[0], 2.2, { m: 'tiSteel' }); seg(M, q[0], q[1], l => { M.box([l * 0.5, 0, 0], [l * 0.5, 1.9, 2.2], 0.5, { m: 'tiHull', clip: [[0, 0.7, 0.7, 2.4], [0, -0.7, 0.7, 2.4]] }); M.box([l * 0.9, 0, 0], [1.2, 2.2, 2.6], 0.3, { m: 'tiBrass' }); }); });
      blade(M, k, q[1], q[2], q[3], hot); }); }
  const hBob = [-1.8, -0.6, 1, -0.4, -1.8, -0.6, 1, -0.4, -1];
  const hLegs = i => { const M = new P25Model('tihleg' + i); M.L('legs'); const ph = i / 4; shearLegs(M, i === 8 ? [{ x: -5, z: 0, y: 8 }, { x: 6, z: 0, y: 8 }] : [footAt(ph, 0, H.step, 9), footAt(ph, 1, H.step, 9)], H.hz + hBob[i]); M.L('cover'); M.box([0, 0, 36], [13, 6, 5], 2, {}); return M; };
  const hTop = pose => { const M = new P25Model('tih' + pose); M.L('top'); shearTop(M, pose); return M; };
  function shearLimp(wr) { const M = new P25Model('tihlimp' + (wr ? 'w' : '')); M.L('all'); shearTop(M, 'limp', wr); shearLegs(M, [{ x: -14, z: 6, y: 10 }, { x: 4, z: 8, y: 11 }], H.hz);
    if (wr) M.group('dmg', () => { M.sph([-3, -2, 40.5], 3.6, { m: 'tiInk', sub: 1, disp: '0.7*sin(P.x*1.7)*sin(P.z*1.9)*sin(P.y*1.5)' }); }); if (wr) M.group('emb', () => { M.sph([-3, -1.6, 36.6], 1.7, { m: 'tiEmber', disp: '0.4*sin(P.x*3.0)*sin(P.y*3.1)' }); M.chain([[4, -7, 37], [7, -11, 36], [8, -12, 31]], [0.5, 0.5, 0.4], { m: 'tiBrass' }); }); return M; }

  /* ===================== Assessor ===================== */
  const A = { hz: 42, hy: 13, fy: 18, step: 34 };
  function assessorLegs(M, f, hz) { S2.forEach((s, k) => { const ft = f[k], P = [0, s * A.hy, hz], An = [ft.x - 1, s * (ft.y || A.fy), ft.z + 9], K = knee(P, An, 19, 19.5, [1, 0, 0]);
      M.group('th' + k, () => { M.cyl([0, s * (A.hy - 6), hz], [0, s * (A.hy + 7), hz], 6.6, 1, { m: 'tiGun' }); M.cyl([0, s * (A.hy + 6.4), hz], [0, s * (A.hy + 8.4), hz], 4.4, 0.4, { m: 'tiHullD' });
        seg(M, P, K, l => { M.box([l * 0.5, 0, 0], [l * 0.46, 4.2, 4.4], 1, { m: 'tiGun' }); M.box([l * 0.5, 0, 3], [l * 0.4, 6.6, 4.4], 1.1, { m: 'tiHull', clip: [[0.7, 0, 0.71, 8.4], [0, 0.72, 0.7, 6.6], [0, -0.72, 0.7, 6.6]] }); M.box([l * 0.46, s * 6.5, 0.4], [l * 0.26, 0.6, 2.4], 0.2, { m: 'tiRed' }); ram(M, [3, 0, -6], [l - 1, 0, -5], 1.7); }); });
      M.group('sh' + k, () => { M.cyl(add(K, [0, -6, 0]), add(K, [0, 6, 0]), 4.8, 0.8, { m: 'tiHullD' }); M.cyl(add(K, [0, -7, 0]), add(K, [0, 7, 0]), 2.6, 0.3, { m: 'tiSteel' });
        seg(M, K, An, l => { M.box([1, 0, 5.4], [5, 5.4, 1.5], 0.7, { m: 'tiHaz' }); for (const y of [-3.4, 0, 3.4]) M.box([1, y, 6.8], [5, 0.7, 0.3], 0.05, { m: 'tiInk', rot: [0, 0, 24] });
          M.box([l * 0.5, 0, 0], [l * 0.46, 3.8, 3.8], 0.9, { m: 'tiGun' }); M.box([l * 0.6, 0, 3.4], [l * 0.36, 6.4, 3.4], 1, { m: 'tiHullL', clip: [[-0.75, 0, 0.66, 5.4], [0, 0.72, 0.7, 5.6], [0, -0.72, 0.7, 5.6]] }); for (const e of S2) ram(M, [3, e * 4.6, -3.6], [l - 1, e * 3.8, -3.4], 1.4, 0.5); }); });
      M.group('ft' + k, () => { M.sph(An, 4.2, { m: 'tiSteel' }); M.frame(An, [0, ft.p * 0.7, 0], () => { const [X, Y] = An, Z = An[2] - 9;
        M.box([X + 1, Y, Z + 4.6], [9, 8, 3.8], 1.2, { m: 'tiHull', clip: [[0.6, 0, 0.8, 6.4], [-0.6, 0, 0.8, 6.4], [0, 0.6, 0.8, 6.2], [0, -0.6, 0.8, 6.2]] }); M.box([X + 1.4, Y, Z + 1.4], [11, 8.8, 1.4], 0.5, { m: 'tiInk' });
        for (const t of [-5.4, 0, 5.4]) M.box([X + 12, Y + t, Z + 2.4], [4, 2.2, 2.4], 0.5, { m: 'tiGun', clip: [[0.6, 0, 0.8, 2.4]] }); M.box([X - 10, Y, Z + 2], [2.4, 4.6, 2], 0.5, { m: 'tiGun' }); }); }); });
    M.group('pelvis', () => { M.box([-1, 0, hz], [8, 8, 6], 1.4, { m: 'tiGun', disp: louv('z', 3, 0.3) }); M.cyl([0, 0, hz + 3], [0, 0, hz + 8], 11, 0.8, { m: 'tiGun', disp: '0.35*smoothstep(0.1,0.5,sin(24.0*atan(P.y,P.x)))' }); M.box([8.6, 0, hz - 3], [1.1, 5.6, 7], 0.6, { m: 'tiHull', rot: [0, -10, 0], clip: [[0, 0.8, -0.6, 6], [0, -0.8, -0.6, 6]] }); M.box([9.9, 0, hz - 1], [0.4, 3, 2], 0.2, { m: 'tiBrass', rot: [0, -10, 0] }); }); }
  function assessorTop(M, wr) {
    M.group('ring', () => { M.cyl([0, 0, 49], [0, 0, 54], 13, 0.8, { m: 'tiGun' }); });
    M.group('hull', () => {
      M.box([-3, 0, 68], [20, 21, 14.5], 1.8, { m: 'tiHull', clip: [[0.72, 0, -0.7, 18], [0, 0.72, -0.7, 18], [0, -0.72, -0.7, 18], [-0.7, 0, 0.72, 19], [0, 0.6, 0.8, 20.6], [0, -0.6, 0.8, 20.6], [-0.7, 0.72, 0, 23], [-0.7, -0.72, 0, 23]], disp: sum(seam('x', -4, 0.35), seam('y', 11, 0.3), seam('y', -11, 0.3), riv('y', 4, 0, 'x', 6.5)) });
      for (const s of S2) M.box([-5, s * 21, 68], [8, 0.7, 6], 0.3, { m: 'tiInk', disp: louv('z', 2.6, 0.7) }); });
    M.group('front', () => { // the thick plate shots bounce off
      M.box([18, 0, 66], [4, 19, 14], 1.2, { m: 'tiHullL', rot: [0, -8, 0], clip: [[0, 0.7, -0.71, 18.5], [0, -0.7, -0.71, 18.5], [0, 0.72, 0.7, 20], [0, -0.72, 0.7, 20], [0.7, 0.72, 0, 14], [0.7, -0.72, 0, 14]], disp: sum(seam('y', 9, 0.4), seam('y', -9, 0.4), riv('z', 4.4, 0, 'y', 11), riv('z', 4.4, 0, 'y', -11)) });
      M.box([22, 0, 72.4], [2.4, 9.4, 2.4], 0.4, { m: 'tiInk', rot: [0, -8, 0] }); M.box([23.3, 0, 72.5], [1.4, 8, 1], 0.3, { m: wr ? 'tiDead' : 'tiEye', rot: [0, -8, 0] });
      M.box([21, 0, 76.6], [3.4, 10.4, 1.2], 0.5, { m: 'tiHullD', rot: [0, -8, 0] }); hazard(M, [23.6, 0, 58.6], [0.4, 9, 2.2], 1, 0, 1, 6); M.box([22.6, 0, 65.4], [0.8, 5, 2.6], 0.3, { m: 'tiBrass' }); tally(M, [23.5, 0, 65.4], [0, 1, 0], [0, 0, 1], 1.8, 'tiInk'); });
    M.group('roof', () => { M.box([-4, 0, 83.4], [11, 9, 1.6], 0.7, { m: 'tiHullD', disp: louv('x', 3.2, 0.5) }); M.box([8, 0, 82.6], [4, 11, 1.2], 0.5, { m: 'tiRed' }); tally(M, [8, 0, 84], [0, 1, 0], [1, 0, 0], 2.6);
      for (const s of S2) { M.cyl([-14, s * 13, 76], [-16, s * 14, 95], 3, 0.4, { m: 'tiHeat' }); M.cyl([-15.6, s * 13.8, 90], [-16.2, s * 14.1, 97], 2.1, 0, { m: 'tiInk', sub: 1 }); M.tor([-15.2, s * 13.6, 87], 3, 0.6, { m: 'tiGun' }); }
      M.cyl([4, -10, 82], [3, -11, 98], 0.45, 0, { m: 'tiInk' }); if (!wr) M.box([3, -11, 98.4], [0.9, 0.9, 0.9], 0.3, { m: 'tiEye' }); M.box([0, 11, 84], [2.4, 2.4, 2], 0.5, { m: 'tiGun' }); M.cyl([2.4, 11, 84.4], [3.2, 11, 84.4], 1.2, 0.1, { m: wr ? 'tiDead' : 'tiLamp' }); });
    M.group('core', () => { // the reactor on the back: its weak spot
      M.cyl([-19, 0, 69], [-26, 0, 69], 10, 1.2, { m: 'tiHullD' }); M.cyl([-24, 0, 69], [-28, 0, 69], 7.6, 0, { m: 'tiInk', sub: 1 }); M.sph([-23.6, 0, 69], 6.2, { m: wr ? 'tiEmber' : 'tiCore' }); M.tor([-26, 0, 69], 8.8, 1.1, { m: 'tiGun', rot: [0, 90, 0] });
      for (const y of [-4.4, 0, 4.4]) M.cap([-27, y, 61], [-27, y, 77], 0.8, { m: 'tiGun' }); for (const s of S2) M.chain([[-20, s * 9, 74], [-24, s * 14, 72], [-18, s * 18, 68]], [1.2, 1.2, 1.2], { m: 'tiRub' }); });
    S2.forEach((s, k) => { const lost = wr && s < 0;
      M.group('shield' + k, () => { M.cyl([-1, s * 20, 72], [-1, s * 30, 72], 5.6, 0.8, { m: 'tiGun' }); if (lost) return;
        M.box([-2, s * 32, 80], [14, 2, 10.5], 1, { m: 'tiHull', rot: [s * 22, 0, 0], clip: [[0.7, 0, 0.71, 15], [-0.7, 0, 0.71, 15], [0.72, 0, -0.7, 14.5], [-0.72, 0, -0.7, 14.5]], disp: seam('x', -2, 0.35) });
        M.box([-2, s * 29.6, 88.6], [7.6, 2.4, 1], 0.4, { m: 'tiHaz', rot: [s * 22, 0, 0] }); M.box([-2, s * 34.6, 79], [6, 0.4, 3.2], 0.2, { m: 'tiRed', rot: [s * 22, 0, 0] }); });
      M.group('gun' + k, () => { const y = s * 30, z = 59; if (lost) { M.cone([-1, y * 0.94, 70], [2, y, 62], 3.6, 2.2, { m: 'tiInk' }); M.chain([[1, y, 63], [4, y - 2, 58], [3, y - 3, 53]], [0.7, 0.6, 0.5], { m: 'tiBrass' }); return; }
        M.box([-1, y, 65], [5, 4, 6], 1, { m: 'tiGun' }); M.box([4, y, z], [13, 5.6, 6], 1.1, { m: 'tiHullD', clip: [[0.7, 0, 0.7, 11], [-0.7, 0, -0.7, 11.5]] }); M.box([3, y + s * 5.6, z], [8, 0.8, 3.6], 0.3, { m: 'tiHull' }); M.box([4, y, z + 6.2], [7, 2.6, 0.8], 0.3, { m: 'tiBrass' });
        for (const e of [-2.7, 2.7]) { M.cyl([15, y + e, z], [28, y + e, z], 2.5, 0.3, { m: 'tiGun' }); for (const x of [18, 21, 24]) M.tor([x, y + e, z], 2.5, 0.45, { m: 'tiHullD', rot: [0, 90, 0] }); M.cyl([27, y + e, z], [41, y + e, z], 1.5, 0.1, { m: 'tiHeat' }); M.cyl([38, y + e, z], [42, y + e, z], 2.2, 0.3, { m: 'tiGun' }); M.cyl([40, y + e, z], [43, y + e, z], 1.1, 0, { m: 'tiInk', sub: 1 }); }
        M.box([34, y, z], [1, 4.6, 2.2], 0.3, { m: 'tiHullD' }); M.cyl([-2, y - s * 3, 50.6], [-2, y + s * 4.6, 50.6], 5.4, 0.6, { m: 'tiRed' }); M.cyl([-2, y + s * 4, 50.6], [-2, y + s * 5.4, 50.6], 3, 0.3, { m: 'tiBrass' }); M.chain([[1, y, 47], [8, y, 49], [10, y, 55]], [1.7, 1.7, 1.7], { m: 'tiBrass' }); }); });
    if (wr) { M.group('dmgcut', () => {}); M.group('hull', () => {}); } }
  const aBob = [-2.6, -1.2, 0.6, -0.8, -2.6, -1.2, 0.6, -0.8, -1.4];
  const aLegs = i => { const M = new P25Model('tialeg' + i); M.L('legs'); const ph = i / 4; assessorLegs(M, i === 8 ? [{ x: -4, z: 0, p: 0, y: 19 }, { x: 5, z: 0, p: 0, y: 19 }] : [footAt(ph, 0, A.step, 10), footAt(ph, 1, A.step, 10)], A.hz + aBob[i]); M.L('cover'); M.box([-3, 0, 68], [20, 21, 14], 3, {}); return M; };
  function assessorTopM() { const M = new P25Model('tiatop'); M.L('top'); assessorTop(M); return M; }
  function assessorWreck() { const M = new P25Model('tiawreck'); M.L('all'); assessorTop(M, 1); assessorLegs(M, [{ x: -20, z: 6, p: 20, y: 26 }, { x: 17, z: 4, p: -10, y: 25 }], A.hz);
    M.group('emb', () => { M.sph([-2, -13, 82], 6, { m: 'tiInk', disp: '1.4*sin(P.x*1.3)*sin(P.z*1.5)*sin(P.y*1.2)' }); M.sph([-2, -13, 85.4], 2.6, { m: 'tiEmber', disp: '0.8*sin(P.x*2.0)*sin(P.y*2.1)' }); M.box([6, -15, 84], [5, 3.6, 0.6], 0.2, { m: 'tiHullD', rot: [30, -20, 10] }); M.box([-9, -9, 85], [4, 3, 0.6], 0.2, { m: 'tiHullD', rot: [-28, 24, 0] }); }); return M; }

  /* ===================== Levy ===================== */
  function levyHull(M, fr, wr) {
    const TW = 6.2; // one track link; a quarter of it per frame
    for (const sx of S2) for (const s of S2) { const x = sx * 15.5, y = s * 16, id = 'tr' + sx + s; if (wr && sx > 0 && s < 0) { M.group(id, () => { M.cyl([x - 4, y, 4], [x - 4, y + 5, 4], 4.4, 0.5, { m: 'tiGun' }); M.box([x + 6, y - 5, 1], [9, 4, 0.9], 0.3, { m: 'tiRub', rot: [0, 0, 24], disp: louv('x', TW / 2, 0.5) }); }); continue; }
      M.group(id, () => { M.box([x, y, 8.2], [11, 4.6, 8.2], 0.6, { m: 'tiRub', clip: [[0.75, 0, 0.66, 9.8], [-0.75, 0, 0.66, 9.8], [0.72, 0, -0.7, 10.6], [-0.72, 0, -0.7, 10.6]], disp: `0.85*smoothstep(-0.1,0.4,sin((P.x*(P.z>8.2?1.0:-1.0)-${TI.f(fr * TW / 4)})*${TI.f(Math.PI * 2 / TW)}))` });
        for (const [wx, wz, r] of [[-5.6, 6.6, 3.6], [0.2, 5, 2.6], [5.6, 6.6, 3.6]]) { M.cyl([x + wx, y + s * 3.6, wz], [x + wx, y + s * 5.3, wz], r, 0.4, { m: 'tiGun' }); M.cyl([x + wx, y + s * 5, wz], [x + wx, y + s * 5.9, wz], r * 0.4, 0.2, { m: 'tiSteel' }); }
        M.box([x, y + s * 0.4, 17], [10.6, 5.6, 1], 0.4, { m: 'tiHull', clip: [[0.4, 0, 0.92, 4.6], [-0.4, 0, 0.92, 4.6]] }); M.box([x, y + s * 6, 14.8], [8, 0.6, 2.2], 0.2, { m: 'tiHull' }); M.box([x + 4, y + s * 6.5, 14.8], [2.4, 0.2, 1.5], 0.05, { m: 'tiHaz' }); }); }
    M.group('hull', () => { M.box([0, 0, 15], [25, 11.4, 7], 1.2, { m: 'tiHull', clip: [[0.6, 0, 0.8, 16], [0.7, 0, -0.71, 17], [-0.6, 0, 0.8, 17.4], [-0.7, 0, -0.71, 18]], disp: sum(seam('x', 8, 0.35), seam('x', -11, 0.35)) }); M.cyl([15.5, -14, 9], [15.5, 14, 9], 2.6, 0.2, { m: 'tiGun' }); M.cyl([-15.5, -14, 9], [-15.5, 14, 9], 2.6, 0.2, { m: 'tiGun' });
      M.box([21.6, 0, 17], [3.4, 8.4, 2.6], 0.6, { m: 'tiHullL', rot: [0, 34, 0] }); hazard(M, [25, 0, 13], [0.4, 8, 1.8], 1, 0, 1, 6); });
    M.group('head', () => { M.box([15, 0, 24], [4.4, 4.6, 3.6], 0.8, { m: 'tiHullL', clip: [[0.7, 0, 0.71, 4.6], [0.72, 0.7, 0, 4.8], [0.72, -0.7, 0, 4.8]] }); eye(M, [19.8, 0, 24], 1.6, wr); for (const s of S2) { M.cyl([17.4, s * 6.4, 20.6], [20.6, s * 6.4, 20.4], 1.5, 0.3, { m: 'tiGun' }); M.cyl([20.4, s * 6.4, 20.4], [21, s * 6.4, 20.4], 1.1, 0.1, { m: wr ? 'tiDead' : 'tiLamp' }); } });
    M.group('deck', () => { M.box([-19.4, 0, 22], [5, 9.4, 1.2], 0.4, { m: 'tiInk', disp: louv('y', 2.6, 0.7) }); for (const s of S2) { M.cyl([-22, s * 7.4, 22], [-25, s * 7.8, 30], 1.7, 0.2, { m: 'tiHeat' }); M.cyl([-24, s * 7.7, 27], [-25.4, s * 7.9, 31.4], 1.1, 0, { m: 'tiInk', sub: 1 }); } M.box([-25, 0, 15], [0.6, 6, 3], 0.2, { m: 'tiBrass' }); M.box([-13.4, 0, 22.6], [1, 10.4, 1], 0.3, { m: 'tiRed' });
      M.box([4, -9.6, 23], [5, 2, 1.6], 0.4, { m: 'tiHullD' }); digits(M, '12', [2, 11.6, 17.4], [1, 0, 0], [0, 0, 1], 5); });
    M.group('mount', () => { M.cyl([-3, 0, 20], [-3, 0, 25], 8, 0.6, { m: 'tiGun' }); for (const s of S2) M.box([-8, s * 9.4, 27], [3, 1.1, 5], 0.4, { m: 'tiHullD' }); }); }
  function levyPod(M, el, wr) { // hinged at the rear; el = how far the tubes look up
    if (el > 30) M.group('lift', () => ram(M, [4, 0, 23], [2, 0, 32], 2)); M.frame([-9, 0, 30], [0, -el, 0], () => { const x = 1, z = 32.5;
      M.group('pod', () => { M.box([x, 0, z], [13, 11, 6.6], 1, { m: 'tiRed', clip: [[-0.7, 0, 0.71, 12.4], [-0.7, 0, -0.71, 12.4]] }); M.box([x + 12.6, 0, z], [1.4, 11.6, 7.2], 0.5, { m: 'tiGun' });
        for (const y of [-7, 0, 7]) for (const e of [-3.2, 3.2]) M.cyl([x + 6, y, z + e], [x + 17, y, z + e], 2.75, 0, { m: 'tiInk', sub: 1 }); });
      M.group('nose', () => { let n = 0; for (const y of [-7, 0, 7]) for (const e of [-3.2, 3.2]) { n++; if (wr && n % 2) continue; M.cone([x + 8, y, z + e], [x + 13.4, y, z + e], 2.1, 0.7, { m: 'tiBone' }); M.tor([x + 10, y, z + e], 2.05, 0.35, { m: 'tiHaz', rot: [0, 90, 0] }); } });
      M.group('bands', () => { for (const bx of [-6, 5]) M.box([x + bx, 0, z], [1.1, 11.4, 7], 0.4, { m: 'tiBrass' }); for (const s of S2) hazard(M, [x + 9.4, s * 7.6, z + 6.6], [2.6, 3, 0.4], 1, 2, 1, 3); tally(M, [x - 0.6, 0, z + 6.75], [0, 1, 0], [1, 0, 0], 3); for (const s of S2) for (const bz of [-3, 0, 3]) M.box([x - 1, s * 11.1, z + bz], [4, 0.3, 0.6], 0.1, { m: 'tiInk' }); M.cyl([-9, -10.6, 30], [-9, 10.6, 30], 2, 0.3, { m: 'tiGun' }); }); }); }
  const vBody = fr => { const M = new P25Model('tiv' + fr); M.L('body'); levyHull(M, fr); M.L('cover'); M.box([-4, 0, 34], [13, 11, 6], 1, {}); return M; };
  const vPod = el => { const M = new P25Model('tivpod' + el); M.L('pod'); levyPod(M, el); M.L('body'); levyHull(M, 0); return M; };
  const vWreck = () => { const M = new P25Model('tivwreck'); M.L('all'); levyHull(M, 0, 1); M.frame([-9, 0, 30], [14, -9, 16], () => levyPod(M, 0, 1), [-3, 4, -4]); M.group('emb', () => { M.sph([12, -6, 21], 4.6, { m: 'tiInk', disp: '1.1*sin(P.x*1.5)*sin(P.z*1.7)*sin(P.y*1.4)' }); M.sph([12, -6, 24], 1.9, { m: 'tiEmber', disp: '0.6*sin(P.x*2.4)*sin(P.y*2.5)' }); M.sph([-19, 3, 22], 2.4, { m: 'tiEmber', disp: '0.6*sin(P.x*2.4)*sin(P.y*2.5)' }); M.box([17, -10, 21], [4, 3, 0.5], 0.1, { m: 'tiHullD', rot: [-24, -30, 0] }); }); return M; };

  /* ===================== Lien ===================== */
  const RO = [[8.6, 10.2], [8.6, -10.2], [-9.4, 10.2], [-9.4, -10.2]];
  function lien(M, wr) { M.L('body'); // modelled with its belly gun just above z = 0
    M.group('hull', () => { M.box([0, 0, 10], [8, 5.6, 4], 0.8, { m: 'tiHull', clip: [[0.55, 0, 0.84, 6], [0.72, 0.7, 0, 6.6], [0.72, -0.7, 0, 6.6], [-0.72, 0.7, 0, 6.8], [-0.72, -0.7, 0, 6.8], [0, 0.6, 0.8, 5], [0, -0.6, 0.8, 5], [0, 0.7, -0.71, 5], [0, -0.7, -0.71, 5]], disp: seam('x', -1, 0.25) }); M.box([-1, 0, 14], [4, 1.8, 0.5], 0.2, { m: 'tiRed' }); M.box([-4.8, 0, 13.4], [1.4, 3, 1], 0.3, { m: 'tiInk', disp: louv('y', 1.4, 0.4) }); tally(M, [-1, 0, 14.6], [0, 1, 0], [1, 0, 0], 1.1);
      eye(M, [8.2, 0, 10.4], 2, wr); M.cyl([-4, -3, 14], [-6, -3.6, 21], 0.25, 0, { m: 'tiInk' }); });
    M.group('gun', () => { M.box([1.6, 0, 4.4], [3.6, 1.7, 1.8], 0.4, { m: 'tiGun' }); M.cyl([4, 0, 4], [13, 0, 3.8], 0.85, 0.1, { m: 'tiSteel' }); M.cyl([11, 0, 3.8], [14, 0, 3.8], 1.3, 0.2, { m: 'tiGun' }); M.cyl([-2.4, -2.6, 4.2], [-2.4, 2.6, 4.2], 2.2, 0.3, { m: 'tiBrass' }); for (const s of S2) M.chain([[-3, s * 3, 6], [-3, s * 5.4, 2.6], [0, s * 5, 0.6]], [0.7, 0.6, 0.4], { m: 'tiGun' }); });
    RO.forEach(([x, y], k) => { const gone = wr && k === 1; M.group('ro' + k, () => { M.cone([x * 0.4, y * 0.35, 10.4], [x * (gone ? 0.75 : 0.98), y * (gone ? 0.75 : 0.98), 11.4], 1.5, 1, { m: 'tiGun' }); if (gone) return; M.tor([x, y, 12], 6.4, 0.95, { m: 'tiHullD' }); M.tor([x, y, 13], 6.4, 0.42, { m: k < 2 ? 'tiHaz' : 'tiHull' }); M.cyl([x, y, 9.6], [x, y, 13], 1.4, 0.4, { m: 'tiSteel' });
      M.cap([x - 6, y, 11], [x + 6, y, 11], 0.4, { m: 'tiGun' }); if (wr) M.box([x, y, 13.2], [5.4, 0.7, 0.15], 0, { m: 'tiInk', rot: [0, 0, 30 + k * 50] }); else M.sph([x + Math.sign(x) * 5, y + Math.sign(y) * 4.4, 12.6], 0.75, { m: x > 0 ? 'tiLamp' : 'tiEye' }); }); });
    if (wr) M.group('emb', () => { M.sph([-2, 2, 13.6], 1.8, { m: 'tiEmber', disp: '0.4*sin(P.x*3.0)*sin(P.y*3.1)' }); M.chain([[4, -4, 10], [7, -8, 9], [10, -8, 6]], [0.4, 0.4, 0.3], { m: 'tiBrass' }); }); return M; }

  /* ===================== the Collector ===================== */
  function collector(wr) { const M = new P25Model('tiship' + (wr ? 'w' : '')); M.L('ship');
    M.group('hull', () => { M.box([-4, 0, 26], [74, 24, 14], 3, { m: 'tiBase', clip: [[0.32, 0, 0.95, 26], [0.45, 0, -0.89, 33], [0.42, 0.91, 0, 41], [0.42, -0.91, 0, 41], [0, 0.7, 0.71, 21], [0, -0.7, 0.71, 21], [0, 0.6, -0.8, 21], [0, -0.6, -0.8, 21], [-0.5, 0, 0.87, 44]], disp: sum(seam('x', 24, 0.6, 0.6), seam('x', -8, 0.6, 0.6), seam('x', -40, 0.6, 0.6), seam('y', 9, 0.4, 0.5), seam('y', -9, 0.4, 0.5)) });
      M.box([-30, 0, 41], [34, 12, 5], 1.6, { m: 'tiBaseD', clip: [[0.5, 0, 0.87, 20], [0, 0.6, 0.8, 9], [0, -0.6, 0.8, 9]], disp: sum(seam('x', -20, 0.4, 0.4), riv('x', 6, 0, 'y', 8, 0.9)) }); });
    M.group('wings', () => { for (const s of S2) { M.box([-28, s * 44, 24], [34, 26, 3.4], 1.4, { m: 'tiBase', rot: [s * -5, 0, 0], clip: [[0.6, s * 0.8, 0, 26], [-0.94, s * 0.34, 0, 34]], disp: sum(seam('x', -36, 0.4, 0.5), seam('y', 40, 0.4, 0.5), seam('y', -40, 0.4, 0.5)) });
        M.box([-34, s * 50, 28.6], [16, 3.4, 0.7], 0.2, { m: 'tiRed', rot: [s * -5, 0, 0], clip: [[0.6, s * 0.8, 0, 13]] }); M.box([-34, s * 58, 29], [12, 1.6, 0.7], 0.2, { m: 'tiRed', rot: [s * -5, 0, 0], clip: [[0.6, s * 0.8, 0, 9]] }); } });
    M.group('fins', () => { for (const s of S2) { M.box([-62, s * 20, 48], [13, 1.4, 14], 0.6, { m: 'tiBase', rot: [s * -14, 0, 0], clip: [[0.75, 0, 0.66, 10], [-0.95, 0, 0.3, 12]] }); M.box([-65, s * 23, 57], [5, 1.7, 2.6], 0.3, { m: 'tiRed', rot: [s * -14, 0, 0] }); } });
    [[4, 40, 11.5], [-50, 62, 11.5]].forEach(([x, y0, r], k) => { for (const s of S2) { const y = s * y0; if (wr && k === 0 && s < 0) { M.group('en' + k + s, () => { M.cone([-8, y * 0.72, 24], [-4, y * 0.94, 26], 7, 3, { m: 'tiInk', disp: '1.2*sin(P.x*0.9)*sin(P.y*1.1)' }); M.sph([-6, y * 0.8, 28], 3, { m: 'tiEmber' }); }); continue; }
      M.group('en' + k + s, () => { // tilting lift engines: a drum on edge, intake on top, a hot nozzle below and behind
        M.cone([x - 8, s * (y0 - 22), 24], [x - 2, s * (y0 - 8), 26], 5, 5, { m: 'tiGun' }); M.cyl([x + 1, y, 38], [x - 5, y, 11], r, 1.6, { m: 'tiBase' }); M.cyl([x + 1.6, y, 41], [x + 0.6, y, 36], r - 2.6, 0, { m: 'tiInk', sub: 1 }); M.tor([x + 1, y, 38.2], r - 0.8, 1.3, { m: 'tiHaz', rot: [0, 12.5, 0] });
        M.cyl([x - 5, y, 12], [x - 6.6, y, 5], r - 1.6, 0.6, { m: 'tiHeat' }); M.cyl([x - 6.2, y, 7], [x - 7, y, 3.4], r - 3.4, 0, { m: wr ? 'tiInk' : 'tiHot' }); M.cyl([x + 0.6, y, 36.4], [x - 0.4, y, 32], 2.6, 0.8, { m: 'tiSteel' }); for (let a = 0; a < 3; a++) M.box([x + 0.5, y, 36], [r - 2.4, 1, 0.5], 0.1, { m: 'tiGun', rot: [0, 12, a * 60] });
        M.cyl([x - 1.6, y, 27], [x - 2.4, y, 23], r + 0.7, 0.4, { m: 'tiBrass' }); }); } });
    M.group('nose', () => { M.box([53, 0, 23], [10, 9, 6.4], 1.4, { m: 'tiHullL', clip: [[0.6, 0, 0.8, 7.4], [0.72, 0.7, 0, 9.4], [0.72, -0.7, 0, 9.4], [0.7, 0, -0.71, 8.6]] }); M.cyl([58, 0, 24], [64, 0, 23], 5, 0.8, { m: 'tiGun' }); M.sph([62.4, 0, 23.4], 3.7, { m: wr ? 'tiDead' : 'tiEye' }); M.tor([63.4, 0, 23.2], 4.4, 0.8, { m: 'tiSteel', rot: [0, 100, 0] });
      for (const s of S2) { M.box([40, s * 15.6, 27.5], [8, 0.7, 1.2], 0.2, { m: 'tiInk', rot: [0, 6, s * -24] }); if (!wr) M.box([41, s * 15.8, 27.5], [6, 0.7, 0.55], 0.1, { m: 'tiEye', rot: [0, 6, s * -24] }); } });
    M.group('deck', () => { hazard(M, [14, 0, 40.2], [2.4, 14, 0.5], 1, 2, 1, 8); M.box([-2, 0, 40.3], [10, 9, 0.8], 0.3, { m: 'tiBaseD' }); M.box([-2, 0, 41.2], [6, 5.4, 0.5], 0.2, { m: 'tiBrass' }); tally(M, [-2, 0, 41.9], [0, 1, 0], [1, 0, 0], 3.6, 'tiInk'); });
    M.group('spine', () => { for (const x of [-18, -30, -42]) M.box([x, 0, 47], [3.6, 7, 1.4], 0.4, { m: 'tiInk', disp: louv('y', 2.6, 0.8) }); digits(M, '10', [-54, 0, 46.4], [0, 1, 0], [1, 0, 0], 8); M.cyl([-60, 0, 44], [-62, 0, 62], 0.7, 0, { m: 'tiInk' }); if (!wr) M.sph([-62, 0, 62.4], 1.6, { m: 'tiEye' }); });
    M.group('turret', () => { for (const s of S2) { M.cyl([26, s * 12, 34], [26, s * 12, 39], 4.6, 0.6, { m: 'tiHullD' }); M.box([27, s * 12, 40.4], [4.4, 2.8, 2.2], 0.6, { m: 'tiHull' }); for (const e of [-1.1, 1.1]) M.cyl([30, s * 12 + e, 40.4], [40, s * 12 + e, 40.2], 0.7, 0.1, { m: 'tiGun' }); } });
    M.group('lamps', () => { for (const s of S2) { M.sph([-26, s * 69, 28], 1.5, { m: wr ? 'tiDead' : 'tiLamp' }); M.box([-79, s * 9, 27], [1.6, 6, 4.6], 0.4, { m: wr ? 'tiInk' : 'tiHot' }); M.box([-78, s * 9, 27], [2.4, 7.4, 6], 0.6, { m: 'tiHeat', disp: louv('y', 2.8, 0.6) }); } });
    M.group('bay', () => { M.box([-18, 0, 12], [26, 16, 3], 1, { m: 'tiGun' }); for (const s of S2) M.box([-18, s * 17, 13], [26, 1, 2.4], 0.3, { m: 'tiHaz' }); });
    if (wr) M.group('dmg', () => { M.sph([-20, -12, 44], 8, { m: 'tiInk', disp: '1.8*sin(P.x*0.8)*sin(P.z*0.9)*sin(P.y*0.7)' }); M.sph([-20, -12, 49.6], 3.2, { m: 'tiEmber', disp: '1.0*sin(P.x*1.6)*sin(P.y*1.5)' }); M.box([-10, -15, 48], [7, 5, 0.8], 0.2, { m: 'tiBaseD', rot: [28, -24, 10] }); M.box([-31, -8, 50], [6, 4, 0.8], 0.2, { m: 'tiBaseD', rot: [-20, 30, 0] }); }); return M; }

  /* the Levy's rocket, centred on the origin of the tilt */
  function rocket() { const M = new P25Model('tirocket'); M.L('r'); M.group('r', () => { M.cyl([-12, 0, 0], [7, 0, 0], 2.5, 0.3, { m: 'tiBone' }); M.cone([7, 0, 0], [14, 0, 0], 2.4, 0.5, { m: 'tiRed' }); M.cyl([3, 0, 0], [5, 0, 0], 2.7, 0.2, { m: 'tiHaz' }); M.cyl([-6, 0, 0], [-3.4, 0, 0], 2.7, 0.2, { m: 'tiBrass' }); M.cyl([-14, 0, 0], [-11.4, 0, 0], 2, 0.2, { m: 'tiHeat' }); M.sph([-14, 0, 0], 1.6, { m: 'tiHot' });
      for (let k = 0; k < 4; k++) { const a = k * 90 + 45; M.box([-10.4, 0, 0], [3, 5.6, 0.35], 0.1, { m: 'tiGun', rot: [a, 0, 0], clip: [[0.7, 0.7, 0, 3], [0.7, -0.7, 0, 3]] }); } }); return M; }

  /* ===================== specs ===================== */
  window.P25SETS.tithe = o => { const nn = d => o.n ? +o.n : d, T = nn(32), L = nn(16), fr = o.frames ? o.frames.split(',').map(Number) : [0, 1, 2, 3, 4, 5, 6, 7, 8], FL = o.flips ? +o.flips : 8;
    const base = { ...TI.DUST, small: 1, expo: 0.8, misc: { rust: 0.85 } }, cache = {}, mem = (k, fn) => cache[k] || (cache[k] = fn());
    const legs = (name, mk, ppu, meta) => ({ name, cells: fr.length * L, model: i => mem(name + ((i / L) | 0), () => mk(fr[(i / L) | 0])), key: i => 'f' + ((i / L) | 0), yaw: i => yaw25(L)(i % L), vis: ['legs'], ctx: ['cover'], ppu, ...base, meta: { cell: 'frame * 16 + yaw', yaws: L, frames: 9, stand: 8, ...meta } });
    const tops = (name, mk, poses, ppu, vis, meta, x = {}) => ({ name, cells: poses.length * T, model: i => mem(name + ((i / T) | 0), () => mk(poses[(i / T) | 0])), key: i => 'p' + ((i / T) | 0), yaw: i => yaw25(T)(i % T), vis, ppu, ...base, dust: 0.3, ...x, meta: { cell: 'pose * 32 + yaw', yaws: T, poses, ...meta } });
    /* a body turning head over heels about its middle c; up lifts it clear of the ground (the runtime takes it off again) */
    const tumb = (name, mk, c, up, ppu, meta) => ({ name, cells: FL * L, model: () => mem(name, mk), yaw: i => yaw25(L)(i % L), tilt: i => [((i / L) | 0) % 2 ? 9 : -9, ((i / L) | 0) / FL * 360, 0, up - c[2]], tiltAt: c, vis: ['all'], ppu, ...base, dust: 0.1, misc: { char: 0.3, rust: 0.6 }, meta: { cell: 'flip * 16 + yaw', yaws: L, flips: FL, up, ...meta } });
    const wrk = (name, mk, vis, tilt, at, ppu, char, meta) => ({ name, cells: L, model: () => mem(name, mk), yaw: yaw25(L), tilt: () => tilt, tiltAt: at, vis, ppu, ...base, dust: 0.3, misc: { char, rust: 0.7 }, meta: { cell: 'yaw', yaws: L, ...meta } });
    const specs = [
      legs('ti-bailiff-legs', bLegs, 4, { step: B.step, bob: bBob }),
      tops('ti-bailiff', bTop, ['aim', 'port'], 4.3, ['top'], { muzzle: [37.4, 5.2, 38.6], eye: [8.6, 0, 52.2], vent: [-10.8, 9.3, 53] }, { ctx: ['legs'] }),
      wrk('ti-bailiff-dead', () => bailiffLimp(1), ['all'], [9, 84, 0, -25], [0, 0, 32], 4, 0.55, { smoke: [6, -4, 14] }),
      tumb('ti-bailiff-tum', () => bailiffLimp(0), [-1, 0, 32], 34, 3),
      legs('ti-shear-legs', hLegs, 4, { step: H.step, bob: hBob }),
      tops('ti-shear', hTop, ['run', 'wind', 'cut'], 4.3, ['top'], { eye: [19, 0, 35] }),
      wrk('ti-shear-dead', () => shearLimp(1), ['all'], [-26, 10, 0, -20.5], [0, 0, 28], 4, 0.55, { smoke: [-3, -2, 18] }),
      tumb('ti-shear-tum', () => shearLimp(0), [0, 0, 30], 32, 3),
      legs('ti-assessor-legs', aLegs, 3.1, { step: A.step, bob: aBob }),
      tops('ti-assessor', assessorTopM, ['aim'], 3.6, ['top'], { muzzle: [43, 30, 59], barrel: 2.7, core: [-27, 0, 69], eye: [24.4, 0, 72.5], vent: [-16.2, 14.1, 97] }),
      wrk('ti-assessor-dead', assessorWreck, ['all'], [-9, 14, 0, -26], [0, 0, 50], 3.3, 0.6, { smoke: [6, -12, 56] }),
      { name: 'ti-levy', cells: 4 * T, model: i => mem('lv' + ((i / T) | 0), () => vBody((i / T) | 0)), key: i => 'f' + ((i / T) | 0), yaw: i => yaw25(T)(i % T), vis: ['body'], ctx: ['cover'], ppu: 3.5, ...base, meta: { cell: 'tread * 32 + yaw', yaws: T, frames: 4, link: 6.2, eye: [20, 0, 24], vent: [-25.4, 7.9, 31.4] } },
      tops('ti-levy-pod', vPod, [6, 38], 4, ['pod'], { muzzle: [10, 0, 46], cells: 'pod down, pod raised' }, { occ: ['body'], layers: 'cnhs' }),
      wrk('ti-levy-dead', vWreck, ['all'], [5, 4, 0, -2.4], [0, 0, 10], 3.7, 0.6, { smoke: [12, -6, 24] }),
      { name: 'ti-lien', cells: T, model: () => mem('ln', () => lien(new P25Model('tilien'))), yaw: yaw25(T), vis: ['body'], ppu: 4.6, ...base, dust: 0.1, meta: { cell: 'yaw', yaws: T, mid: 10, rotors: RO, rotorZ: 13.2, rotorR: 5.8, muzzle: [14, 0, 3.8], eye: [9.6, 0, 10.4] } },
      { name: 'ti-lien-dead', cells: FL * L, model: () => mem('lnw', () => lien(new P25Model('tilienw'), 1)), yaw: i => yaw25(L)(i % L), tilt: i => ((i / L) | 0) ? [((i / L) | 0) % 2 ? 10 : -10, ((i / L) | 0) / FL * 360, 0, 12] : [16, 12, 0, -2.5], tiltAt: [0, 0, 10], vis: ['body'], ppu: 3.6, ...base, dust: 0.1, misc: { char: 0.5, rust: 0.7 }, meta: { cell: 'flip * 16 + yaw', yaws: L, flips: FL, up: 22, rest: 'flip 0 lies on the ground', smoke: [0, 0, 12] } },
      { name: 'ti-ship', cells: L, model: () => mem('sh', () => collector()), yaw: yaw25(L), vis: ['ship'], ppu: 3, ...base, dust: 0.25, meta: { cell: 'yaw', yaws: L, engines: [[-2.6, 40, 3.4], [-2.6, -40, 3.4], [-56.6, 62, 3.4], [-56.6, -62, 3.4]], jets: [[-81, 9, 27], [-81, -9, 27]], eye: [66, 0, 23.4], lamps: [[-26, 69, 28], [-26, -69, 28]], mid: 26 } },
      { name: 'ti-ship-dead', cells: L, model: () => mem('shw', () => collector(1)), yaw: yaw25(L), vis: ['ship'], ppu: 2.4, ...base, dust: 0.2, misc: { char: 0.45, rust: 0.7 }, meta: { cell: 'yaw', yaws: L, smoke: [-20, -12, 50], mid: 26 } },
      { name: 'ti-rocket', cells: 7 * T, model: () => mem('rk', rocket), yaw: i => yaw25(T)(i % T), tilt: i => [0, 75 - ((i / T) | 0) * 25, 0, 16], vis: ['r'], ppu: 4, ...base, dust: 0, layers: 'cnhg', meta: { cell: 'pitch * 32 + yaw', yaws: T, pitches: [-75, -50, -25, 0, 25, 50, 75], up: 16, tail: -15 } },
    ];
    if (o.count) { for (const s of specs) { const seen = new Set(); for (let i = 0; i < s.cells; i++) { const m = s.model(i); if (seen.has(m)) continue; seen.add(m); console.log(m.name, Object.entries(m.layers).map(([k, v]) => k + ':' + v.length).join(' ')); } } return {}; }
    return p25bakeAll(specs, o); };
})();
