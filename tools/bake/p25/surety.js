/* p25 set `surety`: the Tithe's shield bearer (docs/aaa/enemy-surety.md). One model for both views: su-* for the tilted camera,
   sut-* (view=top) the same parts seen from straight above for the top-down game, baked into assets/painted/sut/.
   Bake: node tools/bake/p25-run.mjs surety with=_tithe,_tihelp [view=top out=assets/painted/sut] [only=su-body]
   World units, +x forward, +y its right, z up. The shield is its own atlas in three states, modelled where it is held (its face at x 22). */
'use strict';
(() => {
  const S2 = [-1, 1], add = (a, b) => a.map((v, i) => v + b[i]);
  const { D, seam, louv, riv, sum, seg, ram, knee, digits, hazard, tally, eye } = TI;
  mat25('suHot', { col: '#5a1404', rough: 0.4, det: 'none', wear: 0, emis: [1.3, 0.42, 0.07] }); // the cracks of a shield about to go
  function footAt(ph, right, st, lift) { const q = (right ? ph + 1 : ph) % 2; if (q >= 1) return { x: st / 2 - st * (q - 1), z: 0, p: 0 };
    const e = q * q * (3 - 2 * q); return { x: -st / 2 + st * e, z: lift * Math.sin(Math.PI * q), p: 26 * Math.cos(Math.PI * q) * Math.sin(Math.PI * q) }; }

  /* ---------- legs: short, wide, plated ---------- */
  const U = { hz: 36, hy: 9.4, fy: 13.4, step: 24 };
  function legs(M, f, hz) { S2.forEach((s, k) => { const ft = f[k], P = [0, s * U.hy, hz], An = [ft.x - 1, s * (ft.y || U.fy), ft.z + 7.4], K = knee(P, An, 16.4, 16.2, [1, 0, 0]);
      M.group('th' + k, () => { M.cyl([0, s * (U.hy - 4), hz], [0, s * (U.hy + 5.4), hz], 5.2, 0.8, { m: 'tiGun' }); M.cyl([0, s * (U.hy + 5), hz], [0, s * (U.hy + 6.6), hz], 3.2, 0.3, { m: 'tiBrass' });
        seg(M, P, K, l => { M.box([l * 0.5, 0, 0], [l * 0.46, 3.4, 3.6], 0.9, { m: 'tiGun' }); M.box([l * 0.52, 0, 2.6], [l * 0.42, 5.4, 3.6], 1, { m: 'tiHull', clip: [[0.7, 0, 0.71, 7.4], [0, 0.72, 0.7, 5.5], [0, -0.72, 0.7, 5.5]] }); ram(M, [2.4, 0, -5], [l - 1, 0, -4], 1.4); }); });
      M.group('sh' + k, () => { M.cyl(add(K, [0, -5, 0]), add(K, [0, 5, 0]), 3.9, 0.6, { m: 'tiHullD' });
        seg(M, K, An, l => { M.box([0.6, 0, 4.4], [4.2, 4.8, 1.4], 0.6, { m: 'tiHaz' }); for (const y of [-2.8, 0.4, 3.4]) M.box([0.6, y, 5.75], [4.2, 0.55, 0.25], 0.05, { m: 'tiInk', rot: [0, 0, 24] });
          M.box([l * 0.5, 0, 0], [l * 0.46, 3, 3.1], 0.8, { m: 'tiGun' }); M.box([l * 0.62, 0, 2.6], [l * 0.4, 6, 3.2], 1, { m: 'tiHullL', clip: [[-0.75, 0, 0.66, 4.6], [0, 0.72, 0.7, 5], [0, -0.72, 0.7, 5]], disp: seam('z', 14, 0.25) }); for (const e of S2) ram(M, [2.4, e * 3.6, -3], [l - 1, e * 3, -2.8], 1.1, 0.5); }); });
      M.group('ft' + k, () => { M.sph(An, 3.5, { m: 'tiSteel' }); M.frame(An, [0, ft.p * 0.7, 0], () => { const [X, Y] = An, Z = An[2] - 7.4;
        M.box([X + 1, Y, Z + 3.8], [7.6, 6.8, 3.2], 1, { m: 'tiHull', clip: [[0.6, 0, 0.8, 5.4], [-0.6, 0, 0.8, 5.4], [0, 0.6, 0.8, 5.2], [0, -0.6, 0.8, 5.2]] }); M.box([X + 1.2, Y, Z + 1.2], [9.2, 7.5, 1.2], 0.4, { m: 'tiInk' });
        for (const t of [-4.2, 0, 4.2]) M.box([X + 10, Y + t, Z + 2], [2.8, 1.7, 2], 0.4, { m: 'tiGun', clip: [[0.6, 0, 0.8, 2]] }); M.box([X - 8.6, Y, Z + 1.8], [2, 3.8, 1.8], 0.4, { m: 'tiGun' }); }); }); });
    M.group('pelvis', () => { M.box([-0.6, 0, hz + 0.6], [6.4, 6.6, 5], 1.2, { m: 'tiGun', disp: louv('z', 2.8, 0.3) }); M.box([6.6, 0, hz - 3], [1, 4.8, 6.4], 0.5, { m: 'tiHull', rot: [0, -8, 0], clip: [[0, 0.8, -0.6, 5.2], [0, -0.8, -0.6, 5.2]] }); M.box([7.7, 0, hz - 1], [0.35, 2.4, 1.7], 0.15, { m: 'tiBrass', rot: [0, -8, 0] });
      for (const s of S2) M.box([-5.6, s * 5, hz - 3.4], [1, 3.6, 5.4], 0.4, { m: 'tiHullD', rot: [0, 12, 0] }); }); }
  const BOB = [-2, -0.9, 0.5, -0.6, -2, -0.9, 0.5, -0.6, -1.4];
  const STAND = [{ x: -5, z: 0, p: 0, y: 14.6 }, { x: 5, z: 0, p: 0, y: 14.6 }];
  const legsM = i => { const M = new P25Model('suleg' + i); M.L('legs'); const ph = i / 4; legs(M, i === 8 ? STAND : [footAt(ph, 0, U.step, 7), footAt(ph, 1, U.step, 7)], U.hz + BOB[i]); M.L('cover'); M.box([-3, 0, 58], [14, 17, 13], 3, {}); return M; };

  /* ---------- the body ---------- */
  function arm(M, id, Sh, El, Ha, big) { M.group('arm' + id, () => { M.cap(Sh, El, 3.1, { m: 'tiGun' }); M.sph(El, 3.9, { m: 'tiHullD' }); M.cap(El, Ha, 2.6, { m: 'tiGun' });
    seg(M, Sh, El, l => M.box([l * 0.56, 0, 0], [l * 0.3, 3.7, 3.7], 0.8, { m: 'tiHullD' }));
    seg(M, El, Ha, l => { M.box([l * 0.52, 0, 0], [l * 0.38, big ? 4.8 : 4, big ? 4.8 : 4], 1, { m: 'tiHull', clip: [[0, 0.7, 0.7, 4.6], [0, -0.7, 0.7, 4.6], [0, 0.7, -0.7, 4.6], [0, -0.7, -0.7, 4.6]] }); M.box([l * 0.8, 0, 0], [0.9, 4.9, 4.9], 0.3, { m: 'tiHaz' }); }); M.box(Ha, [2.8, 2.5, 2.7], 0.8, { m: 'tiInk' }); }); }
  function baton(M, H, dir, hot) { const n = Math.hypot(...dir), u = dir.map(v => v / n), at = d => H.map((v, i) => v + u[i] * d); // a short shock baton
    M.group('baton', () => { M.cyl(at(-5), at(6), 1.3, 0.3, { m: 'tiRub' }); M.cyl(at(5), at(7), 2.6, 0.4, { m: 'tiBrass' }); M.cyl(at(6), at(25), 1.75, 0.3, { m: 'tiGun' }); for (const d of [11, 16, 21]) M.cyl(at(d), at(d + 1.6), 2.4, 0.2, { m: hot ? 'suHot' : 'tiHeat' }); M.cyl(at(24), at(27.4), 2.7, 0.5, { m: 'tiSteel' }); M.sph(at(28), 1.5, { m: hot ? 'suHot' : 'tiLamp' }); }); }
  function top(M, pose, wr) {
    M.group('waist', () => { M.cyl([0, 0, 39], [0, 0, 46], 7.4, 0.5, { m: 'tiGun', disp: '0.4*smoothstep(-0.2,0.5,sin(P.z*2.6))' }); for (const s of S2) ram(M, [3.6, s * 6.4, 40], [5, s * 8.6, 50], 1.3); });
    M.group('chest', () => { // a strongbox of a chest, wider than deep
      M.box([-1.5, 0, 58], [11, 15.6, 10.6], 1.6, { m: 'tiHull', clip: [[0.75, 0, -0.66, 10.4], [0, 0.72, -0.7, 14.4], [0, -0.72, -0.7, 14.4], [0, 0.6, 0.8, 15.4], [0, -0.6, 0.8, 15.4], [-0.7, 0, 0.71, 13]], disp: sum(seam('y', 8, 0.35), seam('y', -8, 0.35), riv('z', 4, 0, 'y', 11)) });
      M.box([8.6, 0, 60], [3, 11.4, 7], 0.9, { m: 'tiHullL', rot: [0, -10, 0], clip: [[0, 0.8, -0.6, 10.6], [0, -0.8, -0.6, 10.6], [0.8, 0.6, 0, 7], [0.8, -0.6, 0, 7]] });
      M.box([11.4, 0, 54.4], [0.5, 4.4, 1.4], 0.2, { m: 'tiBrass', rot: [0, 20, 0] }); M.box([7, 0, 49.4], [2, 7, 2], 0.5, { m: 'tiHullD', disp: louv('y', 2.2, 0.5) }); });
    M.group('head', () => { // a low helm between raised collar plates: a wide visor
      M.cyl([1, 0, 66], [2, 0, 71], 4.8, 0.4, { m: 'tiGun' }); M.box([-3, 0, 71], [3.6, 9.4, 3.6], 0.8, { m: 'tiHullD', clip: [[-0.7, 0, 0.7, 4], [0, 0.7, 0.7, 7.4], [0, -0.7, 0.7, 7.4]] });
      M.box([4, 0, 75], [6.4, 5.4, 4.8], 0.9, { m: 'tiHullL', clip: [[0.62, 0, 0.78, 6], [0.7, 0, -0.71, 6], [0.72, 0.7, 0, 6.6], [0.72, -0.7, 0, 6.6], [0, 0.7, 0.71, 6], [0, -0.7, 0.71, 6]] });
      M.box([9.4, 0, 75.4], [1.9, 5, 1.5], 0.3, { m: 'tiInk' }); M.box([10.5, 0, 75.4], [1.1, 4, 0.75], 0.25, { m: wr ? 'tiDead' : 'tiEye' }); M.box([0.6, 0, 80.2], [4.6, 1, 1.3], 0.3, { m: 'tiRed' }); M.cyl([-3.4, -5.4, 73], [-5, -6, 88], 0.4, 0, { m: 'tiInk' }); });
    M.group('pauld', () => { for (const s of S2) { const L = s < 0; if (wr && !L) { M.sph([0, 17, 62], 4.2, { m: 'tiGun' }); continue; } // the shield side carries the heavier plate
        M.box([-1, s * (L ? 19 : 18), 65.4], [L ? 10 : 8, L ? 7 : 5.6, L ? 6 : 5], 1.3, { m: 'tiHull', rot: [s * -18, 0, 0], clip: [[0.7, s * 0.3, 0.64, L ? 9.6 : 7.8], [-0.7, s * 0.3, 0.64, L ? 9.6 : 7.8], [0, s * 0.7, 0.71, L ? 8 : 6.6]], disp: seam('x', L ? 3 : 40, 0.3) });
        hazard(M, [-1, s * (L ? 25.4 : 23), 60.6], [L ? 8 : 6.4, 0.6, 1.7], 0, 1, s, 5); if (L) digits(M, '4', [-1, -18.4, 71.3], [0, 1, 0], [1, 0, 0], 6); else M.box([-1, 17.4, 70.6], [4, 2.6, 0.5], 0.2, { m: 'tiRed', rot: [-18, 0, 0] }); } });
    M.group('pack', () => { // the power pack: its weak spot
      M.box([-15, 0, 58], [4.4, 10.4, 9.6], 1.1, { m: 'tiRed', disp: sum(seam('z', 64, 0.3), riv('y', 3, 1.5, 'z', 66)) }); for (const y of [-6.6, 6.6]) M.box([-15.2, y, 58], [5, 1.1, 10], 0.3, { m: 'tiBrass' });
      M.cyl([-17, 0, 57], [-21.4, 0, 57], 5.8, 0.7, { m: 'tiGun' }); M.cyl([-20, 0, 57], [-23, 0, 57], 4.6, 0, { m: 'tiInk', sub: 1 }); M.sph([-19, 0, 57], 4.3, { m: wr ? 'tiEmber' : 'tiCore' }); for (const y of [-2.4, 2.4]) M.cap([-21.4, y, 52], [-21.4, y, 62], 0.6, { m: 'tiGun' });
      for (const s of S2) { M.cyl([-15.6, s * 9.4, 62], [-17.4, s * 10.4, 77], 2.1, 0.3, { m: 'tiHeat' }); M.cyl([-17, s * 10.2, 74], [-17.7, s * 10.5, 78.4], 1.4, 0, { m: 'tiInk', sub: 1 }); }
      M.box([-15, 0, 68.4], [2.8, 6, 0.6], 0.2, { m: wr ? 'tiInk' : 'tiCore' }); for (const y of [-4.5, -1.5, 1.5, 4.5]) M.box([-15, y, 69], [3.2, 0.5, 0.5], 0.1, { m: 'tiGun' });
      for (const s of S2) M.chain([[-15, s * 10, 54], [-13, s * 15, 50], [-4, s * 15, 50]], [1.1, 1.1, 1.1], { m: 'tiRub' }); });
    const SR = [0, 19, 61], SL = [0, -20, 61];
    if (pose === 'guard') { arm(M, 'R', SR, [7, 21, 51], [15, 12.4, 46], 0); arm(M, 'L', SL, [8, -20, 49], [15.4, -9, 46], 1); }
    else if (pose === 'heave') { arm(M, 'R', SR, [3, 24, 56], [12, 13, 62], 0); arm(M, 'L', SL, [4, -25, 56], [12, -9, 62], 1); }
    else if (pose === 'shove') { arm(M, 'R', SR, [12, 20, 56], [25, 12, 52], 0); arm(M, 'L', SL, [12, -20, 56], [25, -9, 52], 1); }
    else if (pose === 'baton') { arm(M, 'R', SR, [-1, 25, 48], [8, 26, 41], 0); baton(M, [8, 26, 41], [0.9, 0.12, 0.42]); }
    else if (pose === 'raise') { arm(M, 'R', SR, [-3, 28, 66], [-1, 25, 79], 0); baton(M, [-1, 25, 79], [-0.35, -0.1, 0.9], 1); }
    else if (pose === 'strike') { arm(M, 'R', SR, [13, 18, 54], [24, 7, 46], 0); baton(M, [24, 7, 46], [0.75, -0.62, -0.2], 1); }
    else { arm(M, 'R', SR, [6, 25, 50], [14, 30, 40], 0); }
    if (['baton', 'raise', 'strike', 'limp'].includes(pose)) { arm(M, 'L', SL, [4, -26, 50], pose === 'baton' ? [13, -21, 45] : [9, -28, 40], 1); const H = pose === 'baton' ? [13, -21, 45] : [9, -28, 40]; // a scrap of the shield still in its fist
      M.group('stub', () => { M.box(add(H, [3, 0, 0]), [1.2, 5.4, 6.4], 0.4, { m: 'tiHullD', rot: [0, 0, 8], clip: [[0, 0.6, 0.8, 5.2], [0, -0.8, -0.6, 5.4], [0, 0.9, -0.3, 4.6]] }); M.box(add(H, [4.2, 0.6, 2]), [0.5, 2.6, 1.1], 0.1, { m: 'tiHaz', rot: [0, 0, 8] }); }); }
  }
  const LEAN = { guard: 6, heave: -11, shove: 17, baton: 13, raise: -4, strike: 20 };
  const topM = pose => { const M = new P25Model('su' + pose); M.L('top'); M.frame([0, 0, 40], [0, LEAN[pose], 0], () => top(M, pose)); M.L('legs'); legs(M, STAND, U.hz); return M; };
  function wreckM() { const M = new P25Model('suwreck'); M.L('all'); top(M, 'limp', 1); legs(M, [{ x: -15, z: 5, p: 20, y: 18 }, { x: 13, z: 4, p: -12, y: 18 }], U.hz);
    M.group('emb', () => { M.sph([-4, 9, 67], 5, { m: 'tiInk', disp: '1.1*sin(P.x*1.4)*sin(P.z*1.6)*sin(P.y*1.3)' }); M.sph([-4, 9, 70.4], 2.2, { m: 'tiEmber', disp: '0.6*sin(P.x*2.2)*sin(P.y*2.3)' }); M.chain([[0, 17, 62], [4, 22, 60], [5, 23, 54]], [0.8, 0.8, 0.5], { m: 'tiBrass' }); }); return M; }

  /* ---------- the shield: five plates on an arc, a sensor slit, hazard paint. st 0 whole, 1 cracked, 2 glowing ---------- */
  const R = 46, X0 = 22 - R, TH = 1.9, xf = y => X0 + Math.sqrt(Math.max(1, R * R - y * y)) + TH;
  const CR = [ // cracks as (y, z) lines over its face; the first few are there from the second state on
    [[2, 58], [7, 51], [5, 45], [11, 38], [9, 30], [15, 23]], [[5, 45], [-3, 41], [-6, 34], [-13, 31]], [[7, 51], [15, 53], [21, 49], [28, 51]], [[-6, 34], [-4, 26], [-9, 18]], // 1
    [[-13, 31], [-21, 34], [-29, 30]], [[2, 58], [-6, 63], [-12, 61], [-19, 68]], [[11, 38], [20, 35], [29, 38]], [[-3, 41], [-10, 47], [-18, 46], [-24, 53]], [[9, 30], [2, 22], [4, 13]], [[-6, 63], [-3, 72]], [[15, 23], [23, 20], [26, 12]]];
  function shield(M, st) {
    M.group('slab', () => {
      for (let i = -2; i <= 2; i++) { const a = i * 15.4, y = R * Math.sin(a * D), x = X0 + R * Math.cos(a * D), e = Math.abs(i), h = [35, 34, 31][e];
        M.box([x, y, 41], [TH, 6.5, h], 0.7, { m: e === 1 ? 'tiHullL' : 'tiHull', rot: [0, 0, a], clip: e === 2 ? [[0, Math.sign(i) * 0.75, 0.66, 21.4], [0, Math.sign(i) * 0.75, -0.66, 21.4]] : null, disp: sum(seam('z', 27, 0.35), seam('z', 53, 0.35), riv('z', 6.5, 1, 'y', y + 4.6, 0.6), riv('z', 6.5, 1, 'y', y - 4.6, 0.6)) }); }
      for (const [y, z, r] of [[-17, 43, 5], [12, 66, 4], [20, 29, 5.5], [-8, 24, 4]]) M.sph([xf(y) + r * 0.72, y, z], r, { m: 'tiGun', sub: 1, k: 0.8 }); // dents
      if (st) { for (const [y, z, r] of st > 1 ? [[28, 70, 8], [-29, 14, 8.5], [30, 40, 4.6], [-27, 71, 6.5], [6, 77, 5], [13, 6, 5.4]] : [[28, 71, 7.5], [-29, 13, 7.5], [-14, 77, 4]]) M.ell([xf(y) - TH, y, z], [7, r, r], { m: 'tiInk', sub: 1, disp: '0.9*sin(P.y*1.3)*sin(P.z*1.1)' }); // bitten edges
        CR.slice(0, st > 1 ? 11 : 6).forEach((L, k) => { const w = (st > 1 ? 1.05 : 1) * (k < 4 ? 1 : 0.8); for (let i = 0; i + 1 < L.length; i++) { const [y0, z0] = L[i], [y1, z1] = L[i + 1]; M.cone([xf(y0) + 0.1, y0, z0], [xf(y1) + 0.1, y1, z1], w * (1 - i * 0.08), w * (0.92 - i * 0.08), { m: 'tiInk', sub: 1 }); } }); } });
    if (st > 1) M.group('hot', () => CR.forEach((L, k) => { for (let i = 0; i + 1 < L.length; i++) { const [y0, z0] = L[i], [y1, z1] = L[i + 1]; M.cone([xf(y0) - 0.35, y0, z0], [xf(y1) - 0.35, y1, z1], 0.85, 0.7, { m: 'suHot' }); } }));
    else if (st) M.group('hot', () => CR.slice(0, 3).forEach(L => { for (let i = 0; i < 3; i++) { const [y0, z0] = L[i], [y1, z1] = L[i + 1] || L[i]; M.cone([xf(y0) - 0.5, y0, z0], [xf(y1) - 0.5, y1, z1], 0.75, 0.6, { m: 'suHot' }); } }));
    M.group('slit', () => { for (let i = -1; i <= 1; i++) { const a = i * 15.4, y = R * Math.sin(a * D), x = X0 + R * Math.cos(a * D), q = [x + 1.5 * Math.cos(a * D), y + 1.5 * Math.sin(a * D)]; M.box([...q, 63], [1.2, 6.2, 3.3], 0.3, { m: 'tiInk', rot: [0, 0, a] }); M.box([q[0] + 0.7 * Math.cos(a * D), q[1] + 0.7 * Math.sin(a * D), 63], [0.9, st > 1 && i === 1 ? 2.4 : 5.6, 1.6], 0.2, { m: 'tiEye', rot: [0, 0, a] }); }
      M.box([22.7, 0, 67.4], [1.5, 7.4, 0.9], 0.3, { m: 'tiBrass' }); });
    M.group('stripe', () => { for (const i of [-2, 2]) { const a = i * 15.4; M.frame([X0, 0, 0], [0, 0, a], () => { if (st < 2 || i > 0) M.box([22 + TH, 0, 56.6], [0.45, 5.2, 1.7], 0.1, { m: 'tiRed' }); if (st < 2 || i < 0) M.box([22 + TH, 0, 23], [0.45, 5.2, 1.2], 0.1, { m: 'tiRed' }); }); } });
    M.group('band', () => { for (let i = -2; i <= 2; i++) { const a = i * 15.4; M.frame([X0, 0, 0], [0, 0, a], () => { hazard(M, [22 + TH + 0.1, 0, 13.6], [0.5, Math.abs(i) > 1 ? 4.6 : 6.2, 2.9], 1, 0, 1, Math.abs(i) > 1 ? 2 : 3); }); } });
    M.group('boss', () => { M.box([22 + TH, 0, 40], [0.9, 5.6, 7.6], 0.4, { m: 'tiRed', clip: [[0, 0.7, 0.71, 8], [0, -0.7, 0.71, 8], [0, 0.7, -0.71, 8], [0, -0.7, -0.71, 8]] }); if (st < 2) tally(M, [22 + TH + 1, 0, 40], [0, 1, 0], [0, 0, 1], 3.4);
      M.frame([X0, 0, 0], [0, 0, -15.4], () => digits(M, '12', [22 + TH + 0.1, 0, 36], [0, 1, 0], [0, 0, 1], 11)); });
    M.group('edge', () => { for (let i = -1; i <= 1; i++) { const a = i * 15.4; if (st > 1 && i > -1) continue; M.box([X0 + R * Math.cos(a * D), R * Math.sin(a * D), [75.8, 74.8][Math.abs(i)]], [2.5, 6.4, 1], 0.3, { m: 'tiBrass', rot: [0, 0, a] }); } });
    M.group('back', () => { for (const z of [27, 53]) for (let i = -1; i <= 1; i++) { const a = i * 15.4; M.box([X0 + (R - 3) * Math.cos(a * D), (R - 3) * Math.sin(a * D), z], [1.3, 6.4, 2], 0.4, { m: 'tiGun', rot: [0, 0, a] }); } for (const y of [-9, 12.4]) M.cap([16.4, y, 39], [16.4, y, 53], 1.1, { m: 'tiSteel' }); M.box([18.4, 1.6, 40], [1.6, 4.4, 6], 0.5, { m: 'tiHullD', disp: louv('z', 2, 0.4) }); M.sph([16.8, 1.6, 44], 1, { m: 'tiLamp' }); M.chain([[17, 1.6, 34], [15, 5, 29], [18, 9, 26]], [0.8, 0.8, 0.8], { m: 'tiRub' }); });
  }
  const LEANS = [0, -7, 0]; // its top leans back toward the bearer
  const shieldM = (st, flat) => { const M = new P25Model('sushield' + st); M.L('sh'); M.frame([22, 0, 6], flat ? [0, -20, 0] : LEANS, () => shield(M, st)); return M; };

  /* ---------- specs ---------- */
  window.P25SETS.surety = async o => { const TOP = o.view === 'top', n = o.n ? +o.n : 32, H = o.n ? +o.n : 16, pre = TOP ? 'sut' : 'su', cache = {}, mem = (k, fn) => cache[k] || (cache[k] = fn());
    const base = { ...TI.DUST, small: { al: 6, n: 3, h: 3, g: 6 }, sd: 7, fit: 1, expo: 0.8, misc: { rust: 0.85 }, ...(TOP ? { pitch: 90, sun: (l => l.map(v => v / Math.hypot(...l)))([-0.6, -0.8, 1.15]), layers: 'cgs' } : {}) }, p = v => TOP ? v * 1.1 : v;
    const fr = o.frames ? o.frames.split(',').map(Number) : [0, 1, 2, 3, 4, 5, 6, 7, 8];
    const POSE = [['guard', n * 3 / 4], ['heave', H * 3 / 4], ['shove', H * 3 / 4], ['baton', n * 3 / 4], ['raise', H * 3 / 4], ['strike', H * 3 / 4]], cells = [], at = {}; for (const [k, m] of POSE) { at[k] = [cells.length, m]; for (let i = 0; i < m; i++) cells.push([k, i / m * Math.PI * 2]); }
    const specs = [
      { name: pre + '-legs', cells: fr.length * H, model: i => mem('l' + ((i / H) | 0), () => legsM(fr[(i / H) | 0])), key: i => 'f' + ((i / H) | 0), yaw: i => yaw25(H)(i % H), vis: ['legs'], ctx: ['cover'], ppu: p(2), ...base, meta: { cell: 'frame * 16 + yaw', yaws: H, frames: 9, stand: 8, step: U.step, bob: BOB } },
      { name: pre + '-body', cells: cells.length, model: i => mem('b' + cells[i][0], () => topM(cells[i][0])), key: i => cells[i][0], yaw: i => cells[i][1], vis: ['top'], ctx: ['legs'], ppu: p(2.3), ...base, dust: 0.3, meta: { cell: 'poses[name][0] + yaw of poses[name][1]', poses: at, core: [-23, 0, 55], eye: [12, 0, 75], vent: [-17.7, 10.5, 79] } },
      { name: pre + '-shield', cells: 3 * n, model: i => mem('s' + ((i / n) | 0), () => shieldM((i / n) | 0, TOP)), key: i => 's' + ((i / n) | 0), yaw: i => yaw25(n)(i % n), vis: ['sh'], ppu: p(2.35), ...base, dust: 0.25, meta: { cell: 'state * 32 + yaw', yaws: n, states: 3, slit: [21, 0, 63], face: 24 } },
      { name: pre + '-dead', cells: H, model: () => mem('w', wreckM), yaw: yaw25(H), tilt: () => [12, 78, 0, -30], tiltAt: [0, 0, 42], vis: ['all'], ppu: p(1.9), ...base, dust: 0.3, misc: { char: 0.6, rust: 0.7 }, meta: { cell: 'yaw', yaws: H, smoke: [6, 6, 16] } },
      { name: pre + '-drop', cells: H / 2, model: () => mem('d', () => shieldM(1)), yaw: yaw25(H / 2), tilt: () => [4, 86, 0, -35], tiltAt: [22, 0, 40], vis: ['sh'], ppu: p(1.9), ...base, expo: 0.58, dust: 0.4, misc: { char: 0.45, rust: 0.9 }, meta: { cell: 'yaw', yaws: H / 2 } },
    ];
    const lay = await p25bakeAll(specs, o); return lay; };
})();
