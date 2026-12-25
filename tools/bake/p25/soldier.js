/* p25 set `soldier`: the trooper. Upper body (torso, helmet, arms) and legs are baked apart, because he can run one way and aim
   another. World units, +x = facing (upper body: the aim; legs: the direction of travel), +y = his right, z up; about 57 tall.
     sol-<rifle|heavy|shoulder|pistol>-<l|m|h>  32 yaws: upper body per gun pose and armour weight (guns, packs and capes are cut by it)
     sol-legs-<walk|run|sprint|stand>-<l|m|h>  cells = frame * 16 + yaw16, 8 frames a cycle (meta: distance per cycle, body bob per frame)
     sol-prone-<l|m|h> 32 yaws, lying face down, hands forward (the gun sprite is drawn shifted to meta.gunShift)
     sol-dead-<l|m|h>  16 yaws, fallen */
'use strict';
(() => {
  mat25('slPlate', { col: '#7f8474', rough: 0.5, metal: 0.1, det: 'plate', wear: 0.85 });
  mat25('slPlate2', { col: '#5e6358', rough: 0.55, metal: 0.1, det: 'plate', wear: 0.8 });
  mat25('slDark', { col: '#2c2f32', rough: 0.55, metal: 0.25, det: 'plate', wear: 0.7 });
  mat25('slHole', { col: '#121314', rough: 0.9, det: 'none', wear: 0 });
  mat25('slSuit', { col: '#33363a', rough: 0.9, det: 'cloth', wear: 0 });
  mat25('slTrou', { col: '#57533e', rough: 0.93, det: 'cloth', wear: 0 });
  mat25('slGlass', { col: '#05141a', rough: 0.05, metal: 0.4, det: 'glass', wear: 0, emis: [0.0, 0.035, 0.05] });
  mat25('slVisor', { col: '#0b3a48', rough: 0.1, det: 'none', wear: 0, emis: [0.08, 0.72, 0.95] });
  mat25('slLed', { col: '#1a3a12', rough: 0.3, det: 'none', wear: 0, emis: [0.2, 0.95, 0.25] });
  mat25('slStencil', { col: '#c4c2b4', rough: 0.6, det: 'plate', wear: 0.6 });

  const S = [-1, 1], add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), len = v => Math.hypot(...v), nrm = v => { const l = len(v) || 1; return v.map(x => x / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], mixv = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  /* two-bone joint: the elbow or knee between S and H, bent toward the pole direction */
  function joint(P, H, l1, l2, pole) { let d = sub(H, P), L = len(d), u = nrm(d); const Lc = Math.min(L, l1 + l2 - 0.05), a = (l1 * l1 - l2 * l2 + Lc * Lc) / (2 * Lc), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); let p = add(pole, u, -dot(pole, u)); p = nrm(p); return add(add(P, u, a * L / Lc), p, h); }
  /* Euler angles that turn +x onto direction u (yaw then pitch), for boxes laid along a limb */
  const along = u => [0, -Math.asin(Math.max(-1, Math.min(1, u[2]))) * 180 / Math.PI, Math.atan2(u[1], u[0]) * 180 / Math.PI];
  const WT = { // armour weights: plate thickness, pauldron size, extra plates
    l: { t: 0.82, pw: 0.84, neck: 0, thigh: 0, coll: 0.8, arm: 0.9 }, m: { t: 1, pw: 1, neck: 1, thigh: 1, coll: 1, arm: 1 }, h: { t: 1.2, pw: 1.2, neck: 1, thigh: 1.25, coll: 1.25, arm: 1.14 } };
  const R2 = Math.SQRT1_2, FOLD = 'P*0.55';
  const folds = (a = 0.35) => `${(a * 0.6).toFixed(3)}*sin(P.z*1.7 + 5.0*vnoise(${FOLD}))`;

  function helmet(M, W, h, pitch = 0) { // h = centre
    M.frame(h, [0, pitch, 0], () => { const [x, y, z] = h, k = W.t > 1.1 ? 1.06 : 1;
      M.group('helm', () => {
        M.ell([x - 0.3, y, z + 0.4], [6.3 * k, 5.35 * k, 5.9 * k], { m: 'slPlate' });
        M.box([x + 1.6, y, z - 2.7], [4.5 * k, 4.0 * k, 2.9], 1.7, { m: 'slPlate', k: 0.9 });                                               // jaw
M.ell([x + 0.45, y, z + 0.5], [6.55 * k, 5.6 * k, 5.6 * k], { m: 'slPlate2', clip: [[0, 0, 1, 1.75], [0, 0, -1, -0.95], [-1, 0, 0, -0.2]] });                    // brow rim
        M.box([x + 5.2 * k, y, z - 0.35], [2.6, 4.3 * k, 1.75], 0.7, { m: 'slHole', sub: 1, k: 0.15 });                                      // visor slot
        M.ell([x + 0.3, y, z - 0.2], [5.85 * k, 4.85 * k, 3.6], { m: 'slGlass', clip: [[0, 0, 1, 1.45], [0, 0, -1, 1.95], [-1, 0, 0, -2.2]] });
        M.box([x - 0.2, y, z + 5.0 * k], [4.6, 0.2, 2.2], 0.1, { m: 'slHole', sub: 1 });
      });
      M.group('visor', () => { M.ell([x + 0.42, y, z - 0.2], [6.0 * k, 4.95 * k, 3.8], { m: 'slVisor', clip: [[0, 0, 1, 0.62], [0, 0, -1, 0.3], [-1, 0, 0, -3.0]] });
        M.box([x + 6.35 * k, y, z - 3.6], [0.75, 1.5, 1.35], 0.45, { m: 'slDark' }); for (const i of [-1, 0, 1]) M.box([x + 7.0 * k, y + i * 0.85, z - 3.6], [0.4, 0.2, 0.85], 0.05, { m: 'slHole', sub: 1 });
        for (const s of S) { M.cyl([x + 4.2, y + s * 3.4, z - 4.0], [x + 5.9, y + s * 4.0, z - 4.3], 1.25, 0.3, { m: 'slDark' }); M.cyl([x + 5.6, y + s * 3.9, z - 4.25], [x + 6.2, y + s * 4.1, z - 4.35], 0.8, 0.1, { m: 'steel' }); } });
      M.group('ears', () => { for (const s of S) { M.cyl([x - 0.8, y + s * 4.7 * k, z - 0.6], [x - 0.8, y + s * 6.1 * k, z - 0.6], 2.2, 0.4, { m: 'slPlate2' }); M.cyl([x - 0.8, y + s * 5.9 * k, z - 0.6], [x - 0.8, y + s * 6.4 * k, z - 0.6], 1.2, 0.2, { m: 'slDark' }); }
        M.box([x + 2.4, y - 5.6 * k, z + 2.3], [1.9, 0.8, 0.85], 0.3, { m: 'slDark' }); M.cyl([x + 4.1, y - 5.6 * k, z + 2.3], [x + 4.6, y - 5.6 * k, z + 2.3], 0.7, 0.1, { m: 'visorHot' });               // side lamp
        M.cap([x - 2.2, y + 5.9 * k, z + 0.5], [x - 3.6, y + 6.1 * k, z + 8.0], 0.24, { m: 'slDark' }); M.sph([x - 3.6, y + 6.1 * k, z + 8.0], 0.42, { m: 'redL' }); });
      M.group('crest', () => { M.ell([x - 0.35, y, z + 0.45], [6.55 * k, 5.6 * k, 6.15 * k], { m: 'trim', clip: [[0, 1, 0, 1.15], [0, -1, 0, 1.15], [0, 0, -1, -2.8], [1, 0, 0, 3.7]] });
        M.box([x - 5.6 * k, y, z - 1.4], [1.1, 2.6, 1.6], 0.5, { m: 'slDark' }); for (const i of [-1, 1]) M.box([x - 6.6 * k, y + i * 1.1, z - 1.4], [0.4, 0.5, 0.9], 0.1, { m: 'slHole', sub: 1 }); });
    });
  }
  function torso(M, W) { const t = W.t, F = 3.9 * t; // front plate surface sits near x = 3 + F
    M.group('core', () => { M.box([0, 0, 36.5], [4.6, 7.6, 7.6], 3.2, { m: 'slSuit', disp: folds(0.3) }); M.ell([0, 0, 28.6], [4.7, 6.2, 3.6], { m: 'slSuit', k: 1.6, disp: folds(0.4) }); M.cyl([0.4, 0, 43], [0.8, 0, 47], 3.1, 0.4, { m: 'slSuit', k: 0.8 });
      M.ell([-0.5, 9, 41], [3.4, 3.2, 3.6], { m: 'slSuit', sym: 1, k: 1.2 }); });
    const chest = { m: 'slPlate' };
    M.group('chest', () => { // two pectoral plates over a carrier, a sternum block, a collar
      M.box([3.0, 0, 38.6], [2.6 * t, 7.0, 5.5], 1.0, { m: 'slPlate2', clip: [[R2, 0, R2, 5.2], [0, R2, -R2, 6.9], [0, -R2, -R2, 6.9]] });
      for (const s of S) M.box([4.4 * t + 0.1, s * 3.65, 40.0], [1.9 * t, 3.2, 3.5], 0.7, { ...chest, rot: [0, -9, s * 9], clip: [[0, s * R2, -R2, 3.1], [0, s * R2, R2, 3.7]] });
      M.box([4.9 * t + 0.6, 0, 38.8], [1.3, 0.85, 3.9], 0.35, { m: 'slDark', rot: [0, -8, 0] });
      M.box([5.9 * t + 0.5, 0, 40.2], [0.5, 0.5, 0.9], 0.15, { m: 'slLed' }); });
    M.group('chest2', () => {
      M.box([5.9 * t + 0.45, -3.8, 41.6], [0.45, 1.9, 0.5], 0.1, { m: 'trim', rot: [0, -9, -9] });                                            // set-colour bar and stencil on the left pec
      for (const i of [0, 1]) M.box([6.05 * t + 0.35, 2.7 + i * 1.6, 40.6], [0.35, 0.5, 1.0], 0.05, { m: 'slStencil', rot: [24, -9, 9] });
      for (const s of S) { M.box([4.8, s * 6.0, 43.6], [1.2, 1.0, 0.9], 0.35, { m: 'steel', rot: [0, -40, 0] }); for (const z of [37.9]) M.sph([5.5 * t + 0.5, s * 5.6, z], 0.42, { m: 'steel' }); } });
    M.group('abs', () => { for (let i = 0; i < 3; i++) M.box([4.6 - i * 0.25, 0, 33.3 - i * 2.1], [1.4 * t, 4.6 - i * 0.35, 1.15], 0.5, { m: i % 2 ? 'slPlate' : 'slPlate2', rot: [0, 8, 0] });
      for (const s of S) M.box([1.2, s * 6.9, 33.6], [3.2, 1.0, 3.4], 0.6, { m: 'slPlate2', rot: [s * -7, 0, 0] }); });                                    // flank plates
    M.group('collar', () => { M.tor([0.1, 0, 45.0], 4.9 * (0.9 + 0.1 * W.coll), 1.25 * W.coll, { m: 'slPlate2', rot: [0, 10, 0] }); if (W.neck) M.box([-3.6, 0, 46.2], [1.0, 4.2, 2.3 * W.coll], 0.7, { m: 'slPlate', rot: [0, -12, 0] }); M.tor([0.3, 0, 46.2], 3.7, 0.8, { m: 'strap', rot: [0, 10, 0] }); });
    M.group('back', () => { M.box([-4.3, 0, 38.4], [2.0 * t, 6.5, 6.6], 1.1, { m: 'slPlate', clip: [[-R2, 0, R2, 5.6], [0, R2, R2, 7.4], [0, -R2, R2, 7.4], [0, R2, -R2, 7.4], [0, -R2, -R2, 7.4]] }); M.box([-6.3 * t, 0, 38.4], [0.5, 0.18, 5.6], 0.05, { m: 'slHole', sub: 1 }); M.box([-6.1 * t, 0, 34.6], [0.6, 3.6, 1.3], 0.3, { m: 'slDark' }); for (const i of [-1, 0, 1]) M.box([-6.7 * t, i * 2.1, 34.6], [0.3, 0.7, 0.75], 0.1, { m: 'slHole', sub: 1 }); });
    M.group('straps', () => { for (const s of S) { M.chain([[5.1 * t, s * 5.0, 38.4], [4.0 * t, s * 5.3, 43.3], [0, s * 5.5, 45.0], [-4.8, s * 5.2, 43]], [0.55, 0.55, 0.6, 0.55], { m: 'strap' }); M.box([5.2 * t + 0.3, s * 5.1, 39.2], [0.6, 0.9, 0.8], 0.2, { m: 'steel' }); } });
    belt(M, W);
  }
  function belt(M, W) {
    M.group('belt', () => { M.tor([0, 0, 28.2], 5.0, 0.95, { m: 'strap', disp: '-0.35*abs(P.y)/6.0' }); M.box([5.2, 0, 28.2], [0.8, 1.5, 1.2], 0.3, { m: 'steel' });
      for (const y of [-4.1, 3.9]) { M.box([4.6, y, 27.6], [1.8, 1.5, 2.3], 0.5, { m: 'canvas', rot: [0, 0, y > 0 ? 24 : -24], disp: '0.14*(vnoise(P*0.9)-0.5)' }); M.box([5.0, y, 29.0], [1.8, 1.65, 0.9], 0.35, { m: 'canvasD', rot: [0, 0, y > 0 ? 24 : -24] }); } });
    M.group('belt2', () => { M.box([0.4, -6.5, 27.2], [2.2, 1.6, 2.5], 0.6, { m: 'canvas', disp: '0.14*(vnoise(P*0.9)-0.5)' }); M.box([0.4, -6.6, 28.8], [2.3, 1.8, 0.9], 0.35, { m: 'canvasD' }); M.box([-4.6, 3.4, 27.0], [1.6, 2.2, 2.3], 0.6, { m: 'canvas' }); M.box([-4.8, -3.0, 27.2], [1.5, 2.0, 1.9], 0.6, { m: 'canvasD' });
      for (const x of [-1.0, 1.4]) { M.cyl([x, 6.9, 25.6], [x, 6.9, 28.6], 1.05, 0.4, { m: 'oliveD' }); M.cyl([x, 6.9, 28.4], [x, 6.9, 29.5], 0.5, 0.1, { m: 'steel' }); } }); // two grenades on the hip
  }
  function pauldron(M, W, s) { const k = W.pw; M.group('pd' + s, () => M.frame([-0.5, s * 10.4, 42.4], [s * -16, 0, 0], () => { const c = [-0.5, s * 11.0, 42.9];
    M.ell(c, [4.9 * k, 4.4 * k, 4.3 * k], { m: 'slPlate', clip: [[0, 0, -1, 0.9 * k], [0, -s, 0, 2.6 * k], [1, 0, 0, 4.0 * k], [-1, 0, 0, 4.0 * k]] });
    M.ell(c, [5.15 * k, 4.65 * k, 4.5 * k], { m: 'trim', clip: [[0, 0, -1, 1.7 * k], [0, 0, 1, -0.2 * k], [0, -s, 0, 1.6 * k], [1, 0, 0, 4.25 * k], [-1, 0, 0, 4.25 * k]] });
    M.box(add(c, [0, s * 2.7 * k, -3.2 * k]), [3.4 * k, 1.1 * k, 1.9 * k], 0.5, { m: 'slPlate2', rot: [s * 8, 0, 0] });
    M.sph(add(c, [2.7 * k, s * 1.8 * k, 2.6 * k]), 0.42, { m: 'steel' }); M.sph(add(c, [-2.7 * k, s * 1.8 * k, 2.6 * k]), 0.42, { m: 'steel' });
    if (W.pw > 1.1) M.box(add(c, [0, s * -2.6, 3.4]), [3.6, 0.8, 2.0], 0.5, { m: 'slPlate2', rot: [s * -14, 0, 0] });
    if (s < 0) for (const i of [0, 1]) for (const q of S) M.box(add(c, [q * 0.75, s * (2.55 + 0.75 * i) * k, (3.42 - 1.05 * i) * k]), [1.0, 0.45, 0.5], 0.05, { m: 'slStencil', rot: [s * -42, 0, q * 32] }); })); }   // two chevrons on the left shoulder
  function hand(M, H, u, side, g) { // a gloved fist at H; u = forearm direction
    M.group(g, () => { M.ell(add(H, u, -0.7), [2.3, 1.95, 2.0], { m: 'glove', rot: along(u) }); M.box(add(H, [0.4, side * 1.2, 0.5]), [1.7, 0.65, 1.3], 0.4, { m: 'slDark', k: 0.2 });
      for (let i = 0; i < 4; i++) M.cap(add(H, [1.35 - i * 0.05, side * 0.9, 1.2 - i * 1.05]), add(H, [1.75, -side * 1.3, 1.0 - i * 1.0]), 0.62, { m: 'glove', k: 0.15 }); M.cap(add(H, [0.2, -side * 1.3, 1.5]), add(H, [2.0, -side * 1.5, 1.9]), 0.65, { m: 'glove', k: 0.2 }); });
  }
  function arm(M, W, s, H, pole, SH) { const Sx = SH || [-0.5, s * 9.8, 41.6], l1 = 12.4, l2 = 12.8, E = joint(Sx, H, l1, l2, pole), a = nrm(sub(E, Sx)), b = nrm(sub(H, E)), lb = len(sub(H, E)), k = W.arm;
    M.group('ua' + s, () => { M.cone(Sx, E, 3.0 * k, 2.45 * k, { m: 'slSuit', disp: folds(0.35) }); M.box(add(Sx, a, 7.4), [2.4, 2.75 * k, 2.75 * k], 1.3, { m: 'slPlate2', rot: along(a) }); });
    M.group('el' + s, () => { const o = nrm(sub(E, mixv(Sx, H, 0.5))); M.sph(E, 2.55 * k, { m: 'slSuit' }); M.ell(add(E, o, 1.1), [2.3 * k, 2.3 * k, 2.3 * k], { m: 'slPlate' }); M.ell(add(E, o, 2.7), [1.0, 1.0, 1.0], { m: 'slDark' }); });
    M.group('fa' + s, () => { M.cone(E, add(H, b, -1.6), 2.4 * k, 1.75, { m: 'slSuit', disp: folds(0.2) }); M.box(mixv(E, H, 0.48), [lb * 0.27, 2.45 * k, 2.5 * k], 1.0, { m: 'slPlate', rot: along(b) }); M.box(mixv(E, H, 0.7), [0.65, 2.6 * k, 2.65 * k], 1.0, { m: s < 0 ? 'trim' : 'slPlate2', rot: along(b) }); M.cyl(add(H, b, -3.1), add(H, b, -1.8), 2.15, 0.4, { m: 'strap' });
      if (s < 0) { const up = nrm(add([0, 0, 1], b, -b[2])); M.box(add(mixv(E, H, 0.45), up, 2.6 * k), [2.0, 1.5, 0.5], 0.2, { m: 'slDark', rot: along(b) }); M.box(add(mixv(E, H, 0.45), up, 2.95 * k), [1.45, 1.0, 0.3], 0.1, { m: 'visor', rot: along(b) }); } });                                      // wrist screen
    hand(M, H, b, s, 'hd' + s); }

  function body(M, pose = 'rifle', wt = 'm') { const W = WT[wt], prev = M.cur, P = RIG25.pose[pose]; M.L('body');
    torso(M, W); helmet(M, W, [RIG25.head[0] + (pose === 'pistol' || pose === 'rifle' ? 0.8 : 0), pose === 'shoulder' ? -1.2 : pose === 'rifle' ? 0.6 : 0, RIG25.head[2]], pose === 'heavy' ? 3 : 0);
    const g = P.gun, su = P.support, hr = [g[0], g[1], g[2] - 1.6], hl = [su[0], su[1], su[2] - (pose === 'pistol' ? 1.6 : 0.8)];
    const pr = { rifle: [-0.35, 0.8, -0.6], heavy: [-1, 0.45, -0.1], shoulder: [-0.1, 0.5, -1], pistol: [-0.1, 0.8, -0.6] }[pose], pl = { rifle: [-0.1, -0.55, -0.8], heavy: [-0.2, -0.9, -0.3], shoulder: [0.1, -0.5, -1], pistol: [-0.1, -0.8, -0.6] }[pose];
    arm(M, W, 1, hr, pr, pose === 'pistol' ? [1.0, 9.0, 41.6] : null); arm(M, W, -1, hl, pl, pose === 'pistol' ? [1.0, -9.0, 41.6] : [1.2, -9.2, 41.4]);
    for (const s of S) pauldron(M, W, s); M.L(prev); return M; }

  /* ---------- legs ---------- */
  function leg(M, W, s, hip, ank, toe, kneePole = [1, 0, 0.1]) { // ank = ankle [x,y,z]; toe = boot pitch in degrees (+ = heel up)
    const K = joint(hip, ank, 11.6, 11.4, [kneePole[0], s * 0.12 + kneePole[1], kneePole[2]]), a = nrm(sub(K, hip)), b = nrm(sub(ank, K)), front = nrm(add([1, 0, 0], b, -b[0]));
    M.group('th' + s, () => { M.cone(hip, K, 4.0, 3.0, { m: 'slTrou', disp: folds(0.5) }); if (W.thigh) M.box(add(mixv(hip, K, 0.52), nrm(add([0.55, s * 0.8, 0], a, -dot([0.55, s * 0.8, 0], a))), 2.4), [3.6 * W.thigh, 1.9, 2.1], 1.0, { m: 'slPlate', rot: along(a) });
      M.cyl(add(hip, a, 3.0), add(hip, a, 4.0), 4.05, 0.3, { m: 'strap' }); if (s > 0) M.box(add(add(hip, a, 6.0), [-0.4, s * 3.5, 0]), [2.7, 1.1, 1.8], 0.5, { m: 'canvas', rot: along(a) }); });
    M.group('kn' + s, () => { M.sph(K, 3.0, { m: 'slTrou' }); M.ell(add(K, front, 1.4), [2.5, 2.6, 2.9], { m: 'slPlate' }); M.box(add(K, front, 3.4), [0.9, 1.3, 1.5], 0.4, { m: 'slDark', rot: along(front) }); });
    M.group('sh' + s, () => { M.cone(K, add(ank, b, -1.5), 2.9, 2.3, { m: 'slTrou', disp: folds(0.35) }); M.box(add(mixv(K, ank, 0.52), front, 1.1), [3.9, 2.3 * (0.9 + 0.1 * W.t), 2.0 * W.t], 0.9, { m: 'slPlate2', rot: along(b) }); M.box(add(mixv(K, ank, 0.34), front, 2.6 * W.t + 0.25), [0.6, 1.7, 0.7], 0.2, { m: 'trim', rot: along(b) }); M.cyl(add(ank, b, -3.4), add(ank, b, 0.4), 2.75, 0.6, { m: 'boot' }); });
    M.group('ft' + s, () => M.frame(ank, [0, toe, s * 5], () => { const [x, y, z] = ank; M.box([x + 1.7, y, z - 0.9], [4.5, 2.15, 1.55], 1.3, { m: 'boot' }); M.ell([x + 0.2, y, z + 0.4], [2.7, 2.2, 2.2], { m: 'boot', k: 0.8 }); M.box([x + 1.5, y, z - 2.3], [4.9, 2.4, 0.75], 0.35, { m: 'sole' }); M.box([x + 4.7, y, z - 1.0], [1.7, 2.25, 1.35], 0.8, { m: 'slDark' }); M.box([x + 0.9, y, z + 0.9], [0.6, 2.4, 1.6], 0.3, { m: 'strap', rot: [0, 30, 0] }); })); }
  function pelvis(M, W, z = 0) { M.group('pel', () => { M.ell([-0.2, 0, 25.6 + z], [4.8, 6.6, 3.8], { m: 'slTrou', disp: folds(0.35) }); M.box([4.0, 0, 24.6 + z], [1.2, 2.2, 2.4], 0.6, { m: 'slPlate2', rot: [0, 10, 0] }); for (const s of S) if (W.thigh) M.box([0.4, s * 7.0, 24.4 + z], [3.1, 0.9 * W.t, 2.7], 0.5, { m: 'slPlate', rot: [s * -12, 0, 0] }); }); }
  /* gaits: A = how far a planted foot reaches ahead and behind, duty = share of the cycle on the ground, lift, bob, stance width */
  const GAIT = { walk: { A: 8.5, duty: 0.56, lift: 3.6, bob: 0.7, w: 3.9, drop: 1.2, lean: 0 }, run: { A: 12, duty: 0.36, lift: 9, bob: 1.6, w: 3.3, drop: 2.0, lean: 1.2 }, sprint: { A: 14.5, duty: 0.28, lift: 12.5, bob: 2.2, w: 2.7, drop: 2.4, lean: 2.2 } };
  const cycle = g => 2 * g.A / g.duty, smooth = t => t * t * (3 - 2 * t);
  function footAt(g, ph) { ph = ((ph % 1) + 1) % 1; if (ph < g.duty) { const t = ph / g.duty; return [g.A - 2 * g.A * t, 3.2 + (t > 0.72 ? (t - 0.72) * 9 : 0), t > 0.6 ? (t - 0.6) * 85 : t < 0.12 ? -14 * (1 - t / 0.12) : 0]; }
    const t = (ph - g.duty) / (1 - g.duty), e = smooth(t); return [-g.A + 2 * g.A * e - (g.lift > 6 ? 3 * Math.sin(Math.PI * t) * (1 - t) : 0), 3.2 + 2.5 * (1 - t) * (1 - t) + g.lift * Math.sin(Math.PI * Math.pow(t, 0.8)) * (1 - 0.35 * t), 34 + (g.lift > 6 ? 40 * Math.sin(Math.PI * t) : 0) - 50 * e + (1 - t) * 0]; }
  const bobAt = (g, ph) => -g.drop + g.bob * Math.cos((ph - g.duty / 2) * 4 * Math.PI) * (g.lift > 6 ? -1 : 1);
  function legs(M, W, gait, ph) { const prev = M.cur; M.L('legs');
    if (!gait) { pelvis(M, W, -0.6); leg(M, W, -1, [0, -4.4, 24.4], [3.6, -5.8, 3.2], 0); leg(M, W, 1, [0, 4.4, 24.4], [-3.4, 6.4, 3.2], 0, [1, 0.35, 0.1]); }
    else { const g = GAIT[gait], z = bobAt(g, ph); pelvis(M, W, z - 0.6); for (const s of S) { const [fx, fz, toe] = footAt(g, ph + (s > 0 ? 0.5 : 0)); let a = [fx - g.lean, s * g.w, fz]; const hip = [0, s * 4.4, 24.4 + z], d = sub(a, hip), L = len(d); if (L > 22.7) a = add(hip, d, 22.7 / L); leg(M, W, s, hip, a, toe); } }
    M.L(prev); return M; }

  /* ---------- lying down: the standing frame tipped forward (local z becomes forward, local +x becomes down) ---------- */
  function prone(M, W) { const prev = M.cur; M.L('body'); M.frame([0, 0, 0], [0, 86, 0], () => {
    torso(M, W); helmet(M, W, [-0.6, 0.4, 50], -62); arm(M, W, 1, [-0.4, 5.0, 53.5], [0.1, 1, -0.2], [-0.5, 9.4, 42.5]); arm(M, W, -1, [-0.6, 0.6, 62], [0.1, -1, -0.1], [-0.5, -9.4, 42.5]); for (const s of S) pauldron(M, W, s);
    pelvis(M, W, -0.6); leg(M, W, -1, [0, -4.4, 24.4], [0.5, -8.6, 2.8], 74, [0.1, -1, 0]); leg(M, W, 1, [0, 4.4, 24.4], [1.0, 7.4, 2.6], 74, [0.1, 1, 0]); }, [-30, 0, 6.4]); M.L(prev); return M; }
  function dead(M, W) { const prev = M.cur; M.L('body'); M.frame([0, 0, 0], [0, 88, 6], () => {
    torso(M, W); M.frame([0, 0, 46], [10, 0, 58], () => helmet(M, W, [-0.8, 0, 50], -8)); arm(M, W, 1, [1.8, 21, 55], [0, 1, -0.4], [-0.5, 9.4, 42]); arm(M, W, -1, [2.0, -14.5, 22], [0, -1, 0.2], [-0.5, -9.4, 41]); for (const s of S) pauldron(M, W, s);
    pelvis(M, W, -0.6); leg(M, W, -1, [0, -4.4, 24.4], [0.6, -6.6, 2.4], 70, [0.1, -1, 0]); leg(M, W, 1, [0, 4.4, 24.4], [1.4, 13.5, 9.5], 60, [0.05, 1, 0.3]); }, [-28, 0, 6.2]);
    if (window.P25GUN) M.frame([0, 0, 0], [88, 0, -38], () => P25GUN.add(M, 'rifle', { raw: 1, layer: 'body' }), [10, 30, 2.2]);
    M.L(prev); return M; }

  window.P25SOL = { body, legs: (M, wt, gait, ph) => legs(M, WT[wt], gait, ph), prone: (M, wt) => prone(M, WT[wt]), dead: (M, wt) => dead(M, WT[wt]), GAIT, cycle };
  P25SETS.soldier = o => { const n = +(o.n || 32), specs = [], one = f => { let m; return () => m || (m = (() => { const M = new P25Model('sol'); f(M); return M; })()); }, WTS = o.wt ? [o.wt] : ['m', 'l', 'h'], base = { ppu: 6, dust: 0.22 };
    if (o.demo) { const parts = (o.demo + '').split('+'); specs.push({ ...base, name: 'sol-demo', cells: n, yaw: yaw25(n), vis: ['legs', 'body', 'gun', 'cape', 'pack'], model: one(M => { P25SOL.legs(M, o.wt || 'm', o.gait || '', +(o.ph || 0)); const gid = parts[0]; P25SOL.body(M, P25GUN.list[gid].pose, o.wt || 'm'); P25GUN.add(M, gid); if (parts[1]) { M.L('pack'); P25KIT.pack(M, parts[1]); } if (parts[2]) { M.L('cape'); P25KIT.cape(M, +parts[2]); } }) }); }
    else for (const w of WTS) {
      for (const p of Object.keys(RIG25.pose)) specs.push({ ...base, name: `sol-${p}-${w}`, cells: n, yaw: yaw25(n), vis: ['body'], model: one(M => P25SOL.body(M, p, w)) });
      { const Y = Math.min(n, 16); for (const g of [...Object.keys(GAIT), 'stand']) { const F = g === 'stand' ? 1 : 8, st = o.fstep ? +o.fstep : 1, mods = [], mk = f => mods[f] || (mods[f] = one(M => P25SOL.legs(M, w, g === 'stand' ? '' : g, f * st / 8)));
        specs.push({ ...base, name: `sol-legs-${g}-${w}`, cells: Math.ceil(F / st) * Y, yaw: i => (i % Y) / Y * TAU25, key: i => 'f' + ((i / Y) | 0), vis: ['legs'], model: i => mk((i / Y) | 0)(), meta: g === 'stand' ? { yaws: Y } : { yaws: Y, frames: 8, cycle: +cycle(GAIT[g]).toFixed(1), bob: Array.from({ length: 8 }, (_, j) => +bobAt(GAIT[g], j / 8).toFixed(2)) } }); } }
      specs.push({ ...base, name: `sol-prone-${w}`, cells: n, yaw: yaw25(n), vis: ['body'], model: one(M => P25SOL.prone(M, w)), meta: { gunShift: [13.5, 0, -29] } });
      specs.push({ ...base, name: `sol-dead-${w}`, cells: Math.min(n, 16), yaw: yaw25(Math.min(n, 16)), vis: ['body'], model: one(M => P25SOL.dead(M, w)) }); }
    return p25bakeAll(specs, o); };
  const TAU25 = Math.PI * 2;
})();
