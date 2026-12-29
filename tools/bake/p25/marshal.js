/* p25 set `marshal`: the Distrainer, the Tithe's mini-boss (js/04o-marshal.js), for both views. An officer of the collection: a tall machine
   in a coat of plate with a peaked cap, a monocle and a vault door on its back (the weak spot), a tower shield on the left arm and a winch
   gauntlet with a grappling claw on the right; without the shield the left hand has a second winch.
   Bake: node tools/bake/p25-run.mjs marshal with=_tithe,_tihelp [only=md-body]. md-* are for the tilted camera, mdt-* the same models seen
   from nearly straight above (TOP degrees) for the top-down view, with the flat view's sun.
   World units, +x forward, +y right, z up, ground at 0. Hands, core and eye are in each spec's meta. */
'use strict';
(() => {
  const S2 = [-1, 1], add = (a, b) => a.map((v, i) => v + b[i]), { D, seam, louv, riv, sum, seg, ram, knee, digits, hazard, tally, eye, hole } = TI;
  const BOXYAW = 1.1, TOP = 76, TSUN = [-0.42, -0.42, 0.8];
  mat25('mdCoat', { col: '#46525f', rough: 0.45, metal: 0.45, det: 'paint', wear: 1.0, grime: 0.7 });   // the coat: near-black blue plate
  mat25('mdLine', { col: '#8c2417', rough: 0.6, metal: 0.05, det: 'paint', wear: 0.8 });                // its red lining, the sash

  /* ---------- legs ---------- */
  const Q = { hz: 53, hy: 9, fy: 13, step: 42, l1: 24.5, l2: 24.5 };
  function footAt(ph, right, st, lift) { const q = (right ? ph + 1 : ph) % 2; if (q >= 1) return { x: st / 2 - st * (q - 1), z: 0, p: 0 };
    const e = q * q * (3 - 2 * q); return { x: -st / 2 + st * e, z: lift * Math.sin(Math.PI * q), p: 34 * Math.cos(Math.PI * q) * Math.sin(Math.PI * q) }; }
  function legs(M, f, hz) { S2.forEach((s, k) => { const ft = f[k], P = [0, s * Q.hy, hz], An = [ft.x - 1.5, s * (ft.y || Q.fy), ft.z + 9], K = knee(P, An, Q.l1, Q.l2, [1, s * 0.12, 0]);
      M.group('th' + k, () => { M.cyl([0, s * (Q.hy - 4), hz], [0, s * (Q.hy + 5), hz], 5.2, 0.8, { m: 'tiGun' });
        seg(M, P, K, l => { M.box([l * 0.5, 0, 0], [l * 0.47, 3.2, 3.4], 0.9, { m: 'tiGun' }); M.box([l * 0.56, 0, 2.2], [l * 0.36, 5, 3.6], 1, { m: 'tiHull', clip: [[0, 0.72, 0.7, 5], [0, -0.72, 0.7, 5]] }); ram(M, [3, 0, -4.6], [l - 1, 0, -4], 1.3); }); });
      M.group('sh' + k, () => { M.cyl(add(K, [0, -4.8, 0]), add(K, [0, 4.8, 0]), 4, 0.6, { m: 'tiHullD' }); M.cyl(add(K, [0, -5.6, 0]), add(K, [0, 5.6, 0]), 2, 0.3, { m: 'tiBrass' });
        seg(M, K, An, l => { M.box([0.4, 0, 4.2], [4.6, 4.2, 1.7], 0.8, { m: 'tiHullL', clip: [[-0.8, 0, 0.6, 4.4]] }); M.box([0.4, 0, 5.8], [2.2, 1.2, 0.5], 0.2, { m: 'tiBrass' });
          M.box([l * 0.5, 0, 0], [l * 0.47, 2.8, 2.8], 0.8, { m: 'tiGun' }); M.box([l * 0.6, 0, 2.2], [l * 0.36, 4.9, 3], 1, { m: 'tiHullD', clip: [[0, 0.75, 0.66, 4.6], [0, -0.75, 0.66, 4.6]] }); M.box([l * 0.6, 0, 5], [l * 0.33, 0.7, 0.7], 0.2, { m: 'tiSteel' });
          for (const e of S2) ram(M, [3, e * 3, -3], [l - 1, e * 2.6, -2.8], 1.1, 0.5); M.box([l * 0.9, 0, 0.6], [1.4, 5.4, 4.8], 0.5, { m: 'tiBrass' }); }); });
      M.group('ft' + k, () => { M.sph(An, 3.6, { m: 'tiSteel' }); M.frame(An, [0, ft.p * 0.8, 0], () => { const [X, Y] = An, Z = An[2] - 9;
        M.box([X + 3, Y, Z + 4.2], [9, 5.6, 3.6], 1.2, { m: 'tiHullD', clip: [[0.55, 0, 0.84, 6.4], [-0.6, 0, 0.8, 7]] }); M.box([X + 3, Y, Z + 1.3], [10.4, 6.2, 1.3], 0.5, { m: 'tiInk' }); M.box([X + 12.6, Y, Z + 2.6], [2.4, 4.4, 2.4], 0.6, { m: 'tiSteel', clip: [[0.7, 0, 0.72, 2]] }); }); }); });
    M.group('pelvis', () => { M.box([-0.5, 0, hz], [6.4, 7.4, 5], 1.2, { m: 'tiGun', disp: louv('z', 3, 0.3) }); }); }
  const BOB = [-2.4, 0.4, -0.8, -2.4, 0.4, -0.8, -1.2, -21], HX = [0, 0, 0, 0, 0, 0, 0, -2];
  function legsM(i) { const M = new P25Model('mdleg' + i); M.L('legs'); // 0-5 a stride, 6 standing guard, 7 down on one knee
    const f = i === 6 ? [{ x: 7, z: 0, p: 0, y: 14 }, { x: -7, z: 0, p: 0, y: 15 }] : i === 7 ? [{ x: 15, z: 0, p: 0, y: 14 }, { x: -24, z: 1, p: 38, y: 13 }] : [footAt(i / 3, 0, Q.step, 11), footAt(i / 3, 1, Q.step, 11)];
    legs(M, f, Q.hz + BOB[i]); M.L('cover'); M.box([-2, 0, 84 + BOB[i]], [13, 20, 20], 4, {}); return M; }

  /* ---------- body: coat, chest, collar, epaulettes, head, vault ---------- */
  function plate(M, c, h, rot, x = {}) { M.box(c, h, 0.6, { m: 'mdCoat', rot, ...x }); }
  function body(M, wr) {
    M.group('waist', () => { M.cyl([0, 0, 54], [0, 0, 64], 8.6, 0.6, { m: 'tiGun', disp: '0.4*smoothstep(-0.2,0.5,sin(P.z*2.6))' }); M.cyl([0, 0, 57], [0, 0, 61], 11, 0.6, { m: 'mdLine' }); M.box([10.6, 0, 59], [1.2, 4, 3.2], 0.4, { m: 'tiBrass' }); M.box([11.6, 0, 59], [0.5, 2.2, 1.6], 0.2, { m: 'tiInk' }); });
    // the coat: front lappets, side plates and long tails, red inside, brass hems
    M.group('coatf', () => { for (const s of S2) M.frame([9, s * 6, 57], [s * -7, -15, s * 6], () => { M.box([10.2, s * 7.4, 45], [0.9, 5.8, 12.4], 0.4, { m: 'mdCoat', clip: [[0, s * -0.55, -0.83, 11.4]], disp: seam('y', s * 7.4, 0.3) }); M.box([9.2, s * 7.4, 45.4], [0.4, 5.4, 11.8], 0.2, { m: 'mdLine', clip: [[0, s * -0.55, -0.83, 11]] }); M.box([10.9, s * 12.4, 45.6], [0.5, 0.6, 11], 0.2, { m: 'tiBrass' }); }); });
    M.group('coats', () => { for (const s of S2) M.frame([-1, s * 11, 58], [s * 20, 0, 0], () => { M.box([-1.4, s * 12.4, 45], [8.4, 0.9, 13.4], 0.4, { m: 'mdCoat', disp: seam('x', -1, 0.3) }); M.box([-1.4, s * 11.4, 45.4], [7.8, 0.4, 12.6], 0.2, { m: 'mdLine' }); M.box([-1.4, s * 13.2, 32.6], [8.2, 0.5, 0.8], 0.2, { m: 'tiBrass' }); }); });
    M.group('coatb', () => { for (const s of S2) M.frame([-9, s * 5, 58], [s * 5, 20, s * -5], () => { M.box([-11.4, s * 6.8, 39], [0.9, 6.2, 19.4], 0.4, { m: 'mdCoat', clip: [[0, s * 0.5, -0.87, 17.6]], disp: seam('y', s * 7, 0.3) }); M.box([-10.4, s * 6.8, 39.4], [0.4, 5.8, 18.6], 0.2, { m: 'mdLine', clip: [[0, s * 0.5, -0.87, 17]] }); M.box([-12.2, s * 1.4, 40], [0.5, 0.6, 17], 0.2, { m: 'tiBrass' }); }); });
    M.group('chest', () => {
      M.box([-1, 0, 78], [11, 17, 14], 1.8, { m: 'mdCoat', clip: [[0.75, 0, -0.66, 11.5], [0, 0.72, -0.69, 15], [0, -0.72, -0.69, 15], [0, 0.55, 0.83, 16.6], [0, -0.55, 0.83, 16.6], [-0.7, 0, 0.72, 15.5]], disp: sum(seam('y', 9, 0.3), seam('y', -9, 0.3)) });
      M.box([8.6, 0, 80.5], [3, 13, 9.6], 1.1, { m: 'tiHullL', rot: [0, -9, 0], clip: [[0, 0.8, -0.6, 11.4], [0, -0.8, -0.6, 11.4], [0.75, 0.66, 0, 9], [0.75, -0.66, 0, 9], [0, 0.7, 0.71, 13.5], [0, -0.7, 0.71, 13.5]] });
      for (const s of S2) for (let i = 0; i < 4; i++) M.cyl([10, s * 4.4, 73.4 + i * 4.6], [13 - i * 0.2, s * (4.4 + i * 0.5), 73.4 + i * 4.6], 1.05, 0.3, { m: 'tiBrass' }); }); // the buttons
    M.group('sash', () => { M.box([10.6, 0, 80], [1.3, 15.4, 2], 0.3, { m: 'mdLine', rot: [-36, -9, 0], clip: [[0, 1, 0, 14], [0, -1, 0, 14]] }); M.box([11.9, 9.4, 86.4], [0.5, 2.6, 2.2], 0.2, { m: 'tiBrass', rot: [0, -9, 0] }); tally(M, [12.6, 9.4, 86.4], [0, 1, 0], [0, 0, 1], 1.4, 'tiInk'); });
    M.group('collar', () => { M.cyl([-1.4, 0, 90], [-2.6, 0, 103], 9.4, 0.5, { m: 'mdCoat', clip: [[0.8, 0, 0.6, 62.2]] }); M.cyl([-1.2, 0, 92], [-2.4, 0, 108], 7.8, 0, { m: 'mdLine', sub: 1 }); M.cyl([-1, 0, 90], [0, 0, 99], 4.2, 0.4, { m: 'tiGun' }); });
    M.group('epaul', () => { for (const s of S2) { if (wr && s < 0) { M.sph([0, -17, 86], 4, { m: 'tiGun' }); continue; }
        M.sph([-1, s * 20, 86], 6, { m: 'tiGun' }); M.box([-1, s * 22.4, 92], [8.4, 7.4, 3.4], 1.6, { m: 'mdCoat', rot: [s * -14, 0, 0], clip: [[0.6, s * 0.5, 0.62, 8.6], [-0.6, s * 0.5, 0.62, 8.6]] }); M.box([-1, s * 22, 95.4], [5.2, 5.4, 0.7], 0.3, { m: 'tiBrass', rot: [s * -14, 0, 0] });
        for (let i = 0; i < 6; i++) M.cyl([-7.6 + i * 2.7, s * 29.6, 91], [-7.6 + i * 2.7, s * 30.6, 85.4], 1, 0.3, { m: 'tiBrass' }); } }); // brass fringe
    M.group('head', () => { M.box([1.6, 0, 105], [5.8, 5, 6.8], 1, { m: 'tiHullL', clip: [[0.7, 0.7, 0, 5.8], [0.7, -0.7, 0, 5.8], [0.6, 0, -0.8, 6.6], [-0.7, 0.7, 0, 6.2], [-0.7, -0.7, 0, 6.2]] });
      M.box([7, 0, 107], [1.2, 4.4, 1.5], 0.2, { m: 'tiInk' }); M.box([7.6, -2, 107], [1, 2, 0.8], 0.2, { m: wr ? 'tiDead' : 'tiEye' }); eye(M, [9.4, 2.4, 106.8], 2.1, wr); // slit and monocle
      M.box([6.8, 0, 101.8], [1.2, 2.6, 2.2], 0.3, { m: 'tiInk', disp: louv('z', 1.5, 0.4) }); for (const s of S2) M.cyl([0.6, s * 4, 105], [0.6, s * 5.8, 105], 2, 0.3, { m: 'tiGun' }); M.chain([[9, 3.8, 105.2], [9.4, 5.6, 101], [8.4, 6.8, 97]], [0.35, 0.35, 0.35], { m: 'tiBrass' }); });
    M.group('cap', () => { M.frame([0, 0, 110], [0, -14, 0], () => { M.cyl([0, 0, 110.4], [0, 0, 113.8], 6, 0.5, { m: 'mdLine' }); M.cyl([-0.6, 0, 113.6], [-0.8, 0, 116.4], 7.9, 0.9, { m: 'mdCoat' }); M.tor([-0.7, 0, 114.8], 7.8, 0.45, { m: 'tiBrass' }); });
      M.box([6.6, 0, 111.6], [3, 4.8, 0.5], 0.25, { m: 'tiInk', rot: [0, 8, 0], clip: [[0.75, 0.66, 0, 3.8], [0.75, -0.66, 0, 3.8]] }); M.box([6.3, 0, 114.6], [0.7, 2.3, 2.2], 0.4, { m: 'tiBrass', rot: [0, -20, 0] }); M.sph([7, 0, 114.8], 0.9, { m: wr ? 'tiDead' : 'tiLamp' }); });
    // the vault on its back: a round door round the core
    M.group('vault', () => { M.box([-14, 0, 79], [5, 13, 12.4], 1.4, { m: 'tiHullD', clip: [[-0.7, 0.72, 0, 11], [-0.7, -0.72, 0, 11], [-0.7, 0, 0.72, 10.6]], disp: riv('y', 4.2, 2.1, 'z', 89) }); M.cyl([-17, 0, 78], [-21.4, 0, 78], 9.6, 1, { m: 'tiBrass' }); M.cyl([-20, 0, 78], [-23, 0, 78], 7, 0, { m: 'tiInk', sub: 1 }); M.sph([-18, 0, 78], 5.6, { m: wr ? 'tiEmber' : 'tiCore' }); });
    M.group('bars', () => { for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3 + 0.5, c = Math.cos(a) * 9, n = Math.sin(a) * 9; M.cap([-21.6, c, 78 + n], [-21.6, -c, 78 - n], 0.75, { m: 'tiSteel' }); } M.cyl([-23, 0, 78], [-21, 0, 78], 2.2, 0.4, { m: 'tiGun' }); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; M.sph([-21, Math.cos(a) * 8.4, 78 + Math.sin(a) * 8.4], 0.9, { m: 'tiSteel' }); } });
    M.group('pipes', () => { for (const s of S2) { M.cyl([-13, s * 9.4, 88], [-16, s * 10.4, 106], 2.4, 0.4, { m: 'tiHeat' }); M.cyl([-15.4, s * 10.2, 102], [-16.4, s * 10.5, 108], 1.6, 0, { m: 'tiInk', sub: 1 }); M.tor([-14.8, s * 10, 99], 2.4, 0.5, { m: 'tiGun' }); } });
    if (wr) M.group('dmg', () => { hole(M, [9, -6, 84], 4.4); M.chain([[0, -18, 86], [4, -23, 82], [5, -24, 74]], [0.8, 0.7, 0.5], { m: 'tiRub' }); }); }

  /* ---------- the winch arm (s = 1 right, -1 left): rest = ready at the hip, thrust = shot or swung out, raise = overhead ---------- */
  const ARM = { rest: { e: [-5, 29, 66], h: [9, 29.5, 58], r: [0, 4, 0] }, thrust: { e: [14, 27, 83], h: [27, 24, 81], r: [0, 0, -2] }, raise: { e: [2, 32, 101], h: [6, 31, 117], r: [0, -64, 0] } };
  const SH = [-1, 20, 86], MUZ = 19; // the claw's seat, ahead of the drum
  const handAt = pose => { const p = ARM[pose], R = p25rot(...p.r), v = p25mv(R, [MUZ, 0, 0]); return add(p.h, v); };
  function claw(M, m = 'tiSteel') { // at the origin, prongs forward
    M.group('claw', () => { M.cyl([-4, 0, 0], [3, 0, 0], 2.6, 0.5, { m: 'tiGun' }); M.tor([-5.4, 0, 0], 1.7, 0.7, { m, rot: [90, 0, 0] }); for (let k = 0; k < 3; k++) { const a = k * TI25K + Math.PI / 2, y = Math.cos(a), z = Math.sin(a); M.chain([[2, y * 2, z * 2], [6, y * 7, z * 7], [12, y * 7.4, z * 7.4], [16.6, y * 3, z * 3]], [1.6, 1.5, 1.2, 0.3], { m }); M.box([7.4, y * 6.6, z * 6.6], [1.2, 1.3, 1.3], 0.3, { m: 'tiHaz' }); } M.sph([3.4, 0, 0], 1.5, { m: 'tiEye' }); }); }
  const TI25K = Math.PI * 2 / 3;
  function arm(M, s, pose, wr) { const p = ARM[pose], Y = v => [v[0], v[1] * s, v[2]], S = Y(SH), E = Y(p.e), H = Y(p.h);
    M.group('up' + s, () => { M.cap(S, E, 3.6, { m: 'tiGun' }); seg(M, S, E, l => { M.box([l * 0.62, 0, 0], [l * 0.3, 4.6, 4.6], 1.2, { m: 'mdCoat', clip: [[0, 0.72, 0.7, 5], [0, -0.72, 0.7, 5], [0, 0.72, -0.7, 5], [0, -0.72, -0.7, 5]] }); M.box([l * 0.88, 0, 0], [0.8, 5, 5], 0.4, { m: 'tiBrass' }); }); M.sph(E, 4.4, { m: 'tiSteel' }); M.cap(E, H, 3.2, { m: 'tiGun' }); });
    M.move(H, () => M.frame([0, 0, 0], [p.r[0], p.r[1], p.r[2] * s], () => {
      M.group('drum' + s, () => { M.box([-1, 0, 0], [9.6, 4.4, 6], 1.2, { m: 'tiHullD', clip: [[0.7, 0, 0.71, 9], [-0.7, 0, -0.71, 9]] }); M.cyl([-1, -5, 1], [-1, 5, 1], 7.4, 0.5, { m: 'tiBrass', disp: '0.7*smoothstep(-0.3,0.6,sin(P.y*3.4))' }); for (const e of S2) { M.cyl([-1, e * 5, 1], [-1, e * 7, 1], 9, 0.7, { m: e === s ? 'tiHullL' : 'tiHullD' }); } });
      M.group('hub' + s, () => { M.cyl([-1, s * 6.6, 1], [-1, s * 8, 1], 3.4, 0.4, { m: 'mdLine' }); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; M.sph([-1 + Math.cos(a) * 6.4, s * 7.2, 1 + Math.sin(a) * 6.4], 0.9, { m: 'tiBrass' }); } M.box([2, 0, 8.6], [5, 3.4, 0.8], 0.3, { m: 'tiHaz' }); });
      M.group('snout' + s, () => { M.cyl([6, 0, 0], [15, 0, 0], 4, 0.6, { m: 'tiGun' }); for (const x of [8.5, 11.5]) M.tor([x, 0, 0], 4, 0.6, { m: 'tiHullD', rot: [0, 90, 0] }); M.cyl([13.4, 0, 0], [16, 0, 0], 4.8, 0.4, { m: 'tiBrass' }); M.cyl([14.4, 0, 0], [17, 0, 0], 3, 0, { m: 'tiInk', sub: 1 }); });
      if (pose !== 'thrust' && !wr) M.move([MUZ, 0, 0], () => claw(M)); })); }

  /* ---------- the shield: as tall as a man, a seizure notice in steel. Centre line x = SX, held a little to the left ---------- */
  const SX = 27, SY = -5;
  function shield(M, cracked) { const c = [SX, SY, 49];
    M.group('face', () => { M.box(c, [2.6, 20, 42], 1, { m: 'tiHull', clip: [[0, 0.62, 0.78, 40], [0, -0.62, 0.78, 40], [0, 0.72, -0.69, 41], [0, -0.72, -0.69, 41]], disp: sum(seam('z', 70, 0.4), seam('z', 34, 0.4), riv('z', 6, 0, 'y', SY + 17.4), riv('z', 6, 0, 'y', SY - 17.4)) }); });
    M.group('rim', () => { for (const s of S2) M.box([SX + 1, SY + s * 19.6, 50], [2.8, 1.3, 32], 0.5, { m: 'tiBrass' }); M.box([SX + 1, SY, 90.4], [2.8, 11.6, 1.3], 0.5, { m: 'tiBrass' }); for (const s of S2) M.box([SX + 1, SY + s * 15.8, 87.4], [2.8, 1.3, 6.2], 0.5, { m: 'tiBrass', rot: [s * 52, 0, 0] }); });
    M.group('boss', () => { M.box([SX + 2.4, SY, 55], [1.4, 15.6, 11], 0.6, { m: 'mdLine', disp: seam('z', 55, 0.2) }); tally(M, [SX + 4.1, SY, 55], [0, 1, 0], [0, 0, 1], 8.4); });
    M.group('slit', () => { M.box([SX + 2.4, SY, 77], [1.6, 9.6, 3], 0.5, { m: 'tiHullD' }); M.box([SX + 3.8, SY, 77], [0.6, 8, 1.2], 0.2, { m: 'tiInk' }); for (const s of S2) { M.box([SX + 2.8, SY + s * 11.6, 71], [1.2, 1.4, 1.4], 0.3, { m: 'tiLamp' }); } });
    M.group('skirt', () => { hazard(M, [SX + 2.4, SY, 25], [1.2, 17, 5], 1, 0, 1, 6); M.box([SX + 1.4, SY, 9.4], [3.2, 10.6, 3], 0.8, { m: 'tiSteel' }); });
    M.group('back', () => { M.box([SX - 3, SY, 52], [1, 3, 30], 0.4, { m: 'tiGun' }); M.box([SX - 3, SY, 60], [1.2, 14, 2.4], 0.4, { m: 'tiGun' }); });
    if (cracked) M.group('crack', () => { M.chain([[SX + 4, SY - 18, 66], [SX + 4, SY - 6, 58], [SX + 4, SY + 3, 63], [SX + 4, SY + 18, 46]], [0.7, 1.3, 1.3, 0.6], { m: 'tiInk', sub: 1 }); }); }
  function shieldArm(M) { const S = [-1, -20, 86], E = [6, -27, 69], H = [23, -9, 60]; M.group('sarm', () => { M.cap(S, E, 3.6, { m: 'tiGun' }); seg(M, S, E, l => M.box([l * 0.6, 0, 0], [l * 0.3, 4.6, 4.6], 1.2, { m: 'mdCoat' })); M.sph(E, 4.2, { m: 'tiSteel' }); M.cap(E, H, 3.2, { m: 'tiGun' }); seg(M, E, H, l => M.box([l * 0.5, 0, 0], [l * 0.32, 4.4, 4.4], 1, { m: 'tiHullD' })); }); }

  const bodyM = () => { const M = new P25Model('mdbody'); M.L('top'); body(M); M.L('legs'); legs(M, [{ x: 7, z: 0, p: 0, y: 14 }, { x: -7, z: 0, p: 0, y: 15 }], Q.hz); return M; };
  const armM = (s, pose) => { const M = new P25Model('mdarm' + s + pose); M.L('arm'); arm(M, s, pose); M.L('body'); body(M); return M; };
  const shieldM = () => { const M = new P25Model('mdsh'); M.L('sh'); shield(M); shieldArm(M); return M; };
  const lieM = () => { const M = new P25Model('mdshl'); M.L('sh'); shield(M, 1); return M; };
  const clawM = () => { const M = new P25Model('mdclaw'); M.L('claw'); M.move([0, 0, 10], () => claw(M)); return M; };
  function deadM() { const M = new P25Model('mddead'); M.L('all'); body(M, 1); arm(M, 1, 'rest', 1); legs(M, [{ x: 10, z: 6, p: 20, y: 18 }, { x: -9, z: 3, p: -14, y: 16 }], Q.hz); return M; }

  /* what it guards: a seized strongbox, closed under a red writ, and thrown open */
  function boxM(open) { const M = new P25Model('mdbox' + open); M.L('box');
    M.group('case', () => { M.box([0, 0, 12], [16, 24, 11], 1.6, { m: 'mdCoat', disp: sum(riv('y', 6, 0, 'z', 4), riv('y', 6, 0, 'z', 20)) }); for (const s of S2) { M.box([0, s * 16, 12], [16.8, 1.3, 11.8], 0.5, { m: 'tiBrass' }); M.box([0, s * 21, 1.6], [17, 2.6, 1.6], 0.5, { m: 'tiInk' }); } if (open) M.box([0, 0, 21], [13, 20.4, 6], 0.4, { m: 'tiInk', sub: 1 }); });
    if (open) { M.group('goods', () => { for (let i = 0; i < 5; i++) M.cyl([-6 + (i % 2) * 11, -14 + i * 7, 14], [-6 + (i % 2) * 11, -14 + i * 7, 21 + (i % 3)], 3, 0.5, { m: i % 2 ? 'tiBrass' : 'tiCore' }); });
      M.group('lid', () => M.frame([-16, 0, 23], [0, -104, 0], () => { M.box([0, 0, 26], [16, 24, 3], 1.4, { m: 'mdCoat' }); for (const s of S2) M.box([0, s * 16, 26], [16.8, 1.3, 3.6], 0.6, { m: 'tiBrass' }); })); }
    else { M.group('lid', () => { M.box([0, 0, 26], [16, 24, 3.4], 1.6, { m: 'mdCoat', disp: seam('y', 0, 0.3), clip: [[0.7, 0, 0.71, 28], [-0.7, 0, 0.71, 28]] }); for (const s of S2) M.box([0, s * 16, 26], [16.8, 1.3, 4], 0.5, { m: 'tiBrass' }); });
      M.group('writ', () => { M.box([0, 0, 29.8], [16.4, 3.4, 0.6], 0.2, { m: 'mdLine' }); M.box([16.8, 0, 14], [0.6, 3.4, 13], 0.2, { m: 'mdLine' }); M.cyl([16.4, 0, 20], [19, 0, 20], 5, 0.5, { m: 'tiBrass' }); tally(M, [19.4, 0, 20], [0, 1, 0], [0, 0, 1], 2.4, 'tiInk'); M.sph([17.4, 9, 20], 1.4, { m: 'tiLamp' }); }); }
    return M; }

  window.P25SETS.marshal = async o => { const nn = d => o.n ? +o.n : d, T = nn(32), L = nn(16), base = { ...TI.DUST, small: 1, expo: 0.8, misc: { rust: 0.6 } }, cache = {}, mem = (k, fn) => cache[k] || (cache[k] = fn());
    const fr = o.frames ? o.frames.split(',').map(Number) : [0, 1, 2, 3, 4, 5, 6, 7], out = {};
    const set = (pre, k, x) => { const A = (name, d) => ({ name: pre + name, ...base, ...x, ...d, ppu: d.ppu * k }), arms = (name, s, poses) => A(name, { cells: poses.length * T, model: i => mem('arm' + s + poses[(i / T) | 0], () => armM(s, poses[(i / T) | 0])), key: i => 'p' + ((i / T) | 0), yaw: i => yaw25(T)(i % T), vis: ['arm'], occ: ['body'], ppu: 2.9, dust: 0.2, meta: { cell: 'pose * 32 + yaw', yaws: T, poses, hand: poses.map(p => { const q = handAt(p); return [q[0], q[1] * s, q[2]]; }) } });
      return [
        A('legs', { cells: fr.length * L, model: i => mem('l' + fr[(i / L) | 0], () => legsM(fr[(i / L) | 0])), key: i => 'f' + ((i / L) | 0), yaw: i => yaw25(L)(i % L), vis: ['legs'], ctx: ['cover'], ppu: 2.4, meta: { cell: 'frame * 16 + yaw', yaws: L, frames: 6, stand: 6, kneel: 7, step: Q.step, bob: BOB, kx: HX } }),
        A('body', { cells: T, model: () => mem('b', bodyM), yaw: yaw25(T), vis: ['top'], ctx: ['legs'], ppu: 3.3, dust: 0.25, meta: { cell: 'yaw', yaws: T, eye: [9.4, 2.4, 106.8], slit: [7.6, -2, 107], core: [-20, 0, 78], vent: [-16, 10.4, 108], lamp: [7, 0, 114.8] } }),
        arms('armr', 1, ['rest', 'thrust', 'raise']), arms('arml', -1, ['rest', 'thrust']),
        A('shield', { cells: T, model: () => mem('s', shieldM), yaw: yaw25(T), vis: ['sh'], ppu: 3.2, meta: { cell: 'yaw', yaws: T, at: [SX, SY, 49] } }),
        A('lie', { cells: L, model: () => mem('sl', lieM), yaw: yaw25(L), tilt: () => [0, -90, 0, -46.2], tiltAt: [SX, SY, 49], vis: ['sh'], ppu: 2.3, meta: { cell: 'yaw', yaws: L, at: [SX, SY, 2.8] } }),
        A('claw', { cells: L, model: () => mem('c', clawM), yaw: yaw25(L), vis: ['claw'], ppu: 3.6, dust: 0, meta: { cell: 'yaw', yaws: L, z: 10, ring: [-6, 0, 0] } }),
        A('box', { cells: 2, model: i => mem('x' + i, () => boxM(i)), key: i => 'o' + i, yaw: () => BOXYAW, vis: ['box'], ppu: 3, meta: { cell: 'open' } }),
        A('dead', { cells: L, model: () => mem('d', deadM), yaw: yaw25(L), tilt: () => [14, 83, 0, -43], tiltAt: [0, 0, 60], vis: ['all'], ppu: 2.6, dust: 0.3, misc: { char: 0.5, rust: 0.7 }, meta: { cell: 'yaw', yaws: L, smoke: [22, 0, 18] } }),
      ]; };
    const tilted = o.top ? [] : set('md-', 1, {}), flat = o.tilt ? [] : set('mdt-', 1.12, { pitch: TOP, sun: TSUN, layers: 'cgs' });
    return p25bakeAll([...tilted, ...flat], o); };
})();
