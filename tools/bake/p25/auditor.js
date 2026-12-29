/* p25 set `auditor`: the Tithe's marksman (js/04o-auditor.js, js/07t-auditor25.js). A surveyor's theodolite on three stilts: a brass-ringed
   lens for a head, a rail rifle longer than its body, and a cloth antenna mantle that hangs like a cloak on the march and stands up as a fan
   when it deploys. The legs are single segments (femur, tibia) that the game puts between live joints, so feet stay planted and the stance can
   change freely; body and rifle are ordinary yaw sheets. `auditor-top` is the same models seen from straight above for the top-down view.
     node tools/bake/p25-run.mjs auditor with=_tithe,_tihelp [only=au-body] [preview=1]
     node tools/bake/p25-run.mjs auditor-top with=_tithe,_tihelp,auditor
   World units, +x forward, +y right, z up; the hip ring is modelled at z = 44 (AU.hz) and moved by the game. */
'use strict';
mat25('auCloth', { col: '#74241a', rough: 0.95, det: 'cloth', wear: 0.35, grime: 0.75 });  // the mantle: oxblood canvas
mat25('auClothD', { col: '#4d1a14', rough: 0.95, det: 'cloth', wear: 0.3, grime: 0.8 });  // its inner folds
mat25('auGlass', { col: '#12080a', rough: 0.08, metal: 0.2, det: 'glass', wear: 0, emis: [0.34, 0.03, 0.02] }); // the big lens: dark glass, red deep inside
(() => {
  const S2 = [-1, 1], { seam, louv, riv, sum, seg, ram, tally, D } = TI;
  const AU = { hz: 44, L1: 29, L2: 47, grip: [7, 7.2, 60] };

  /* ---------- the rail rifle: grip at the origin, bore along +x, muzzle at x = 66 ---------- */
  function rifle(M, wr) {
    M.group('rRec', () => {
      M.box([0, 0, 1], [11, 1.9, 3.1], 0.5, { m: 'tiGun', clip: [[-0.6, 0, 0.8, 7.4], [0.7, 0, -0.7, 7]], disp: seam('x', 3, 0.25) }); M.box([1, 0, 4.4], [8, 1.2, 0.8], 0.2, { m: 'tiHullL' });
      for (const s of S2) M.box([2, s * 2, 1], [4.4, 0.25, 1.4], 0.1, { m: 'tiBrass' });
      M.cyl([-4, -3.2, -2.2], [-4, 3.2, -2.2], 2.9, 0.5, { m: 'tiRed' }); for (const s of S2) M.cyl([-4, s * 3, -2.2], [-4, s * 3.7, -2.2], 1.9, 0.2, { m: 'tiBrass' }); // capacitor drum
      M.cyl([-19, 0, 1.6], [-10, 0, 1.6], 1.2, 0.2, { m: 'tiSteel' }); for (const x of [-17, -15, -13]) M.tor([x, 0, 1.6], 1.5, 0.4, { m: 'tiGun', rot: [0, 90, 0] }); // buffer
      M.box([-21, 0, 0], [2.4, 1.5, 4.2], 0.6, { m: 'tiHullD' }); });
    M.group('rRail', () => {
      for (const s of S2) M.box([35, s * 1.35, 1.6], [27, 0.55, 1.5], 0.15, { m: 'tiSteel', disp: seam('x', 36, 0.3) });
      M.box([34, 0, 1.4], [26, 0.6, 0.5], 0.1, { m: 'tiInk' }); M.box([30, 0, -0.9], [20, 0.9, 0.7], 0.2, { m: 'tiGun' }); });
    M.group('rCoil', () => { for (let k = 0; k < 7; k++) M.box([14 + k * 7, 0, 1.6], [1.2, 2.3, 2.4], 0.4, { m: k % 2 ? 'tiHullD' : 'tiBrass' }); });
    M.group('rMuz', () => { M.box([62.6, 0, 1.6], [3.4, 2.5, 2.7], 0.5, { m: 'tiHull', clip: [[0.6, 0.8, 0, 3.6], [0.6, -0.8, 0, 3.6]] }); M.box([62.6, 0, 1.6], [2, 2.8, 0.8], 0.1, { m: 'tiInk' }); M.cyl([65.4, 0, 1.6], [66.4, 0, 1.6], 1, 0, { m: 'tiInk' }); M.box([57.6, 0, 1.6], [0.7, 2.7, 2.9], 0.2, { m: 'tiRed' });
      M.cyl([22, 0, -3], [33, 0, -3], 1.25, 0.2, { m: 'tiGun' }); M.cyl([33, 0, -3], [33.6, 0, -3], 0.7, 0.1, { m: wr ? 'tiDead' : 'tiEye' }); }); } // the designator under the rails

  /* ---------- the mantle: 8 ribs with canvas between them, folding about a collar behind the head ----------
     open 0..1: 0 hangs down the back like a cloak, 1 stands up as a fan; back = how far the fan leans back (degrees) */
  function mantle(M, open, back, L = 27) {
    const n = 8, mid = 180 * (1 - open), half = 26 + open * 72, piv = [-5.5, 0, 63], lean = open < 0.01 ? -13 : back, da = half * 2 / (n - 1);
    M.frame([0, 0, 0], [0, -lean, 0], () => {
      for (let k = 0; k < n; k++) { const an = -half + da * k; // ribs: the angle from up, in the y-z plane; hanging, the fan is turned over
        M.group('rib' + (k >> 2), () => M.frame([0, 0, 0], [open < 0.5 ? 180 + an * 1 : an, 0, 0], () => { M.cone([0, 0, 2], [0, 0, L + 1.5], 0.62, 0.4, { m: 'tiBrass' }); M.sph([0, 0, L + 2.4], 0.85, { m: k === 3 || k === 4 ? 'tiLamp' : 'tiSteel' }); }));
        if (k === n - 1) continue; const h = da / 2 * D, w = Math.tan(h) * L + 0.6, a2 = an + da / 2; // one gore of canvas, cut to a wedge, its rim sagging between the ribs
        M.group('gore' + (k >> 1), () => M.frame([0, 0, 0], [open < 0.5 ? 180 + a2 : a2, 0, 0], () => M.box([(k % 2 ? 0.35 : -0.35) - (1 - open) * 0.5, 0, L / 2 + 0.5], [0.42, w, L / 2 - 1.2], 0.1, { m: k % 2 ? 'auClothD' : 'auCloth', rot: [0, 0, (k % 2 ? -1 : 1) * (15 + 12 * (1 - open))], // pleated like a paper fan
          clip: [[0, Math.cos(h), -Math.sin(h), Math.sin(h) * (L / 2 + 0.5)], [0, -Math.cos(h), -Math.sin(h), Math.sin(h) * (L / 2 + 0.5)]], disp: `0.32*sin(length(P.yz-vec2(0.0,63.0))*0.9)*0.6+0.2*sin(P.y*1.3)` }))); }
      M.group('collar', () => { M.sph([0, 0, 0], 3, { m: 'tiGun' }); M.cyl([-1.6, 0, 0], [1.4, 0, 0], 3.6, 0.4, { m: 'tiBrass' }); M.cyl([-2.4, 0, 0], [-1.4, 0, 0], 1.6, 0.2, { m: 'tiInk' }); });
    }, piv);
  }

  /* ---------- body: hip ring, thin column, lens head, arms ---------- pose: travel | half | aim | recoil | wreck */
  const POSE = {
    travel: { open: 0, back: 0, nod: 8, gun: [[-6.5, 7.5, 57], [0, -74, 0]], el: [[2, 11, 53], [3, -11, 53]], ha: [[-4, 8, 58], [8, -6, 50]] },
    half: { open: 0.55, back: 30, nod: 4, gun: [[1, 8, 59], [0, -36, 0]], el: [[1, 13, 52], [8, -10, 54]], ha: [[1.5, 8, 58], [14, 4, 66]] },
    aim: { open: 1, back: 34, nod: 0, gun: null, el: [[1.5, 13.5, 53], [13, -8, 53]], ha: [[7, 8, 57.5], [24, 5.6, 57.6]] },
    recoil: { open: 0.9, back: 52, nod: -11, gun: null, el: [[-4, 15, 54], [6, -10, 52]], ha: [[-1, 8, 57.5], [16, 5.6, 57.6]] },
    wreck: { open: 0.62, back: 12, nod: 26, gun: null, el: [[4, 14, 52], [8, -12, 50]], ha: [[10, 16, 44], [12, -16, 42]] },
  };
  function body(M, pose, wr) { const Q = POSE[pose], hz = AU.hz;
    M.group('hip', () => { M.cyl([0, 0, hz - 3.4], [0, 0, hz + 2.6], 6.6, 1, { m: 'tiGun' }); M.cyl([0, 0, hz + 2.4], [0, 0, hz + 4.4], 7.4, 0.5, { m: 'tiBrass', disp: '0.4*smoothstep(0.1,0.5,sin(30.0*atan(P.y,P.x)))' }); M.cone([0, 0, hz - 3], [0, 0, hz - 9.5], 3.4, 1, { m: 'tiHullD' }); M.sph([0, 0, hz - 10], 1.5, { m: 'tiBrass' }); }); // a plumb weight under the hub
    M.group('col', () => { M.cyl([0, 0, hz + 4], [0, 0, 60], 2.7, 0.2, { m: 'tiGun', disp: '0.3*smoothstep(-0.2,0.5,sin(P.z*2.6))' }); for (const s of S2) ram(M, [1.5, s * 4.6, hz + 4], [1, s * 3.4, 62], 0.9);
      M.box([3.4, 0, 53.5], [1, 3.4, 4.6], 0.4, { m: 'tiHullL', clip: [[0, 0.8, -0.6, 4], [0, -0.8, -0.6, 4]] }); M.box([4.5, 0, 54.4], [0.3, 2.2, 1.7], 0.1, { m: 'tiBrass' }); tally(M, [4.9, 0, 54.4], [0, 1, 0], [0, 0, 1], 1.1, 'tiInk');
      M.box([-4.4, 0, 54], [2.4, 3.6, 5], 0.6, { m: 'tiHullD', disp: louv('z', 1.7, 0.45) }); });
    M.group('yoke', () => { M.box([0, 0, 62], [4, 8.4, 2.3], 0.7, { m: 'tiHull', clip: [[0.7, 0.7, 0, 7.6], [0.7, -0.7, 0, 7.6], [0, 0.7, 0.72, 6.8], [0, -0.7, 0.72, 6.8]], disp: sum(seam('y', 4, 0.25), seam('y', -4, 0.25)) });
      for (const s of S2) { M.sph([0.5, s * 8.6, 61.4], 2.6, { m: 'tiGun' }); M.box([0.4, s * 9.4, 64], [3.4, 2.2, 0.8], 0.4, { m: s > 0 ? 'tiHaz' : 'tiHull', rot: [s * -28, 0, 0] }); M.box([0, s * 6.3, 69], [1.5, 0.7, 6.4], 0.3, { m: 'tiHullD' }); } }); // the fork that carries the head
    M.frame([0, 0, 73], [0, Q.nod, 0], () => {
      M.group('head', () => { // the lens barrel between the fork's arms
        M.cyl([-7, 0, 73], [9, 0, 73], 5.5, 0.7, { m: 'tiHull', disp: sum(seam('x', 1.5, 0.35), seam('x', -3.5, 0.3)) }); M.cyl([3.4, 0, 73], [7.6, 0, 73], 6.2, 0.4, { m: 'tiGun', disp: '0.35*smoothstep(0.0,0.6,sin(26.0*atan(P.z-73.0,P.y)))' }); // focus ring
        M.cyl([9, 0, 73], [13.4, 0, 73], 7.7, 0.5, { m: 'tiHullL' }); M.tor([13.6, 0, 73], 7.2, 0.95, { m: 'tiBrass', rot: [0, 90, 0] }); M.cyl([12.4, 0, 73], [16, 0, 73], 6.4, 0, { m: 'tiInk', sub: 1 });
        for (const s of S2) M.cyl([0, s * 5, 73], [0, s * 7.4, 73], 2.5, 0.3, { m: 'tiBrass' }); });
      M.group('lens', () => { M.sph([10.6, 0, 73], 6.4, { m: wr ? 'tiDead' : 'auGlass' }); if (!wr) { M.sph([15.6, 0, 73.8], 2.3, { m: 'tiEye' }); } M.tor([14.6, 0, 73], 4.8, 0.32, { m: 'tiSteel', rot: [0, 90, 0] }); });
      M.group('hood', () => { M.box([12.6, 0, 81.2], [3, 4.6, 0.6], 0.2, { m: 'tiHullD', rot: [0, -10, 0], clip: [[0.75, 0.66, 0, 4.4], [0.75, -0.66, 0, 4.4]] }); M.box([-9.4, 0, 73], [2.8, 3.8, 4], 0.6, { m: 'tiRed', disp: seam('z', 73, 0.3) }); M.box([-12.4, 0, 73], [0.4, 2.2, 2.2], 0.1, { m: 'tiInk' });
        M.cyl([-2, -2.6, 80.6], [7, -2.6, 80.6], 1.5, 0.2, { m: 'tiGun' }); M.cyl([7, -2.6, 80.6], [7.6, -2.6, 80.6], 1, 0.1, { m: wr ? 'tiDead' : 'tiLamp' }); M.box([1, -1.6, 78.8], [1.6, 1, 1], 0.2, { m: 'tiHullD' }); // range finder
        M.cyl([-5, 3, 77], [-7, 3.4, 91], 0.32, 0, { m: 'tiInk' }); M.box([-6.6, 3.3, 88], [1.6, 0.2, 1.1], 0, { m: 'tiRed' }); });
    });
    S2.forEach((s, k) => { const i = s > 0 ? 0 : 1, Sh = [0.5, s * 8.8, 61.4], El = Q.el[i], Ha = Q.ha[i]; if (wr && s < 0) return; M.group('arm' + k, () => { M.cap(Sh, El, 1.35, { m: 'tiGun' }); M.sph(El, 1.9, { m: 'tiBrass' }); seg(M, El, Ha, l => { M.box([l * 0.5, 0, 0], [l * 0.46, 1.3, 1.4], 0.4, { m: 'tiHull' }); }); M.box(Ha, [1.6, 1.4, 1.6], 0.5, { m: 'tiInk' }); }); });
    mantle(M, Q.open, Q.back);
    if (Q.gun) M.frame([0, 0, 0], Q.gun[1], () => rifle(M), Q.gun[0]);
  }
  /* ---------- leg segments, joint at the origin, along +x, z = the outer side ---------- */
  function femur(M, l) { M.group('fe', () => { M.sph([0, 0, 0], 3.1, { m: 'tiGun' }); M.cyl([0, -3.4, 0], [0, 3.4, 0], 1.9, 0.3, { m: 'tiBrass' });
    for (const s of S2) M.box([l / 2, s * 1.7, 0], [l / 2, 0.55, 1.5], 0.2, { m: 'tiHullD' }); M.box([l * 0.48, 0, 1.7], [l * 0.36, 2.4, 1], 0.4, { m: 'tiHull', clip: [[0.4, 0, 0.92, 5.2], [-0.4, 0, 0.92, 5.2]] }); M.box([l * 0.5, 0, 2.8], [l * 0.2, 0.9, 0.25], 0.1, { m: 'tiRed' }); ram(M, [3, 0, -2.6], [l - 3, 0, -2], 0.95);
    M.cyl([l, -2.7, 0], [l, 2.7, 0], 2.7, 0.4, { m: 'tiGun' }); M.cyl([l, -3.2, 0], [l, 3.2, 0], 1.3, 0.2, { m: 'tiSteel' }); }); }
  function tibia(M, l) { M.group('ti', () => { M.box([1.5, 0, 2], [3.6, 2.2, 1.1], 0.5, { m: 'tiHaz' }); M.box([1.5, 0, 3], [0.5, 2.3, 0.35], 0, { m: 'tiInk' });
    M.cone([0, 0, 0], [l * 0.8, 0, 0], 1.9, 1.15, { m: 'tiGun' }); M.box([l * 0.33, 0, 1.5], [l * 0.27, 1.8, 1.1], 0.4, { m: 'tiHullL', clip: [[0.12, 0, 0.99, 1.4], [0, 0.7, 0.7, 1.9], [0, -0.7, 0.7, 1.9]] }); M.box([l * 0.3, 0, -1.7], [l * 0.2, 0.7, 0.7], 0.2, { m: 'tiHullD' });
    M.cyl([l * 0.62, 0, 0], [l * 0.68, 0, 0], 2, 0.3, { m: 'tiBrass' }); M.cyl([l * 0.68, 0, 0], [l * 0.84, 0, 0], 1.1, 0.1, { m: 'tiSteel' }); });
    M.group('tt', () => { M.cone([l * 0.84, 0, 0], [l * 0.9, 0, 0], 1.3, 2.3, { m: 'tiBrass' }); M.cone([l * 0.9, 0, 0], [l, 0, 0], 2.2, 0.5, { m: 'tiSteel' }); }); } // a spiked brass shoe

  function whole(name, pose, feet, hz, wr) { const M = new P25Model(name); M.L('all'); M.frame([0, 0, 0], [0, 0, 0], () => body(M, pose, wr), [0, 0, hz - AU.hz]);
    feet.forEach(([az, r, z], k) => { M.frame([0, 0, 0], [0, 0, az], () => { const H = [5, 0, hz], F = [r, 0, z], dx = F[0] - H[0], dz = F[2] - H[2], d = Math.min(Math.hypot(dx, dz), AU.L1 + AU.L2 - 0.5), a = Math.atan2(dz, dx), b = Math.acos(Math.max(-1, Math.min(1, (AU.L1 ** 2 + d * d - AU.L2 ** 2) / (2 * AU.L1 * d)))), t1 = a + b, K = [H[0] + Math.cos(t1) * AU.L1, 0, H[2] + Math.sin(t1) * AU.L1], t2 = Math.atan2(F[2] - K[2], F[0] - K[0]);
      M.move(H, () => M.frame([0, 0, 0], [0, -t1 / D, 0], () => M.with({}, () => femurG(M, k)))); M.move(K, () => M.frame([0, 0, 0], [0, -t2 / D, 0], () => tibiaG(M, k))); }); });
    return M; }
  const regroup = (M, k, fn) => { const g = M.group; M.group = (n, f) => g.call(M, n + k, f); fn(); M.group = g; }, femurG = (M, k) => regroup(M, 'L' + k, () => femur(M, AU.L1)), tibiaG = (M, k) => regroup(M, 'L' + k, () => tibia(M, AU.L2));
  function wreck() { const M = whole('auwreck', 'wreck', [[20, 46, 30], [150, 40, 22], [262, 44, 50]], 44, 1);
    M.frame([0, 0, 0], [0, 30, 20], () => rifle(M, 1), [16, 20, 40]);
    M.group('dmg', () => { M.sph([4, -4, 57], 4, { m: 'tiInk', sub: 0, disp: '0.8*sin(P.x*1.7)*sin(P.z*1.9)*sin(P.y*1.5)' }); M.sph([4, -5, 59], 1.7, { m: 'tiEmber', disp: '0.4*sin(P.x*3.0)*sin(P.y*3.1)' }); M.chain([[1, -9, 61], [6, -14, 59], [7, -17, 52]], [0.5, 0.5, 0.4], { m: 'tiBrass' }); }); return M; }
  const tumble = () => { const M = whole('autum', 'travel', [[30, 24, 20], [150, 22, 16], [270, 24, 24]], 44); return M; };

  const FP = [-60, -35, -10, 15, 40, 65], TP = [-90, -72, -54, -34]; // baked pitches of femur and tibia
  function specs(o, top) { const nn = d => o.n ? +o.n : d, cache = {}, mem = (k, fn) => cache[k] || (cache[k] = fn());
    const base = top ? { ...TI.DUST, small: { al: 6, n: 3, h: 3, g: 6 }, fit: 1, expo: 0.92, misc: { rust: 0.85 }, pitch: 90, sun: [-0.45, -0.5, 0.74], layers: 'cgs' } : { ...TI.DUST, small: { al: 6, n: 3, h: 3, g: 6 }, fit: 1, expo: 0.8, misc: { rust: 0.85 } }, pre = top ? 'aut-' : 'au-';
    const mk = pose => () => { const M = new P25Model('au' + pose); M.L('body'); body(M, pose); M.L('gun'); M.frame([0, 0, 0], [0, 0, 0], () => rifle(M), AU.grip); return M; };
    const T = nn(24), pose = (name, p, n, ppu, meta) => ({ name: pre + name, cells: n, model: () => mem(p, mk(p)), yaw: yaw25(n), vis: ['body'], ppu, ...base, dust: 0.22, meta: { cell: 'yaw', yaws: n, ...meta } });
    const limb = (name, fn, l, P, n, ppu, up) => ({ name: pre + name, cells: P.length * n, model: () => mem(name, () => { const M = new P25Model('au' + name); M.L('s'); fn(M, l); return M; }), yaw: i => yaw25(n)(i % n), tilt: i => [0, -P[(i / n) | 0], 0, up], vis: ['s'], ppu, ...base, layers: top ? 'c' : 'cnh', dust: 0.2, meta: { cell: 'pitch * yaws + yaw', yaws: n, pitches: P, up, len: l } });
    const k = top ? 1.05 : 1, L = [
      pose('travel', 'travel', T, 3.1 * k, { muzzle: [-6.5 + Math.cos(74 * D) * 66, 7.5, 57 + 66 * Math.sin(74 * D)] }),
      pose('half', 'half', nn(12), 2.7 * k), pose('aim', 'aim', T, 3.2 * k, { lens: [15, 0, 73], muzzle: [AU.grip[0] + 66.4, AU.grip[1], AU.grip[2] + 1.6], hip: AU.hz }), pose('recoil', 'recoil', nn(16), 2.8 * k),
      { ...pose('rifle', 'aim', T, 3.2 * k), vis: ['gun'], occ: ['body'], ctx: [], dust: 0.12 },
      limb('femur', femur, AU.L1, FP, nn(12), 3.4 * k, 40), limb('tibia', tibia, AU.L2, TP, nn(12), 3.4 * k, 58),
      { name: pre + 'dead', cells: nn(16), model: () => mem('wr', wreck), yaw: yaw25(nn(16)), tilt: () => [58, 24, 0, -24], tiltAt: [0, 0, 48], vis: ['all'], ppu: 2.4 * k, ...base, dust: 0.3, misc: { char: 0.5, rust: 0.7 }, meta: { cell: 'yaw', yaws: nn(16), smoke: [4, -4, 20] } },
    ];
    if (!top) L.push({ name: 'au-tum', cells: 6 * nn(6), model: () => mem('tm', tumble), yaw: i => yaw25(nn(6))(i % nn(6)), tilt: i => [((i / nn(6)) | 0) % 2 ? 12 : -12, ((i / nn(6)) | 0) * 60, 0, 48 - 46], tiltAt: [0, 0, 46], vis: ['all'], ppu: 1.8, ...base, dust: 0.1, misc: { char: 0.3, rust: 0.6 }, meta: { cell: 'flip * yaws + yaw', yaws: nn(6), flips: 6, up: 48 } });
    return L; }
  const run = top => o => p25bakeAll(specs(o, top), o); window.P25SETS.auditor = run(0); window.P25SETS['auditor-top'] = run(1);
})();
