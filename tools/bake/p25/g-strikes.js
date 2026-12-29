/* 2.5D set `g-strikes` (gear pack strikes): the Falcon Lookout, Falcon-1 fitted out to loiter: wingtip tanks and a cannon in a door mount
   on its right cheek, baked in the bank it holds while it circles (right wing down, the pylon turn is always clockwise).
   Run: node tools/bake/p25-run.mjs g-strikes with=ship ss=2, then python3 tools/bake/p25-fit.py g-strikes.
   Meta (in the plane's own banked frame, z above its centre): gun = the cannon's muzzle, jet = the two nozzles, lamp = red and green tips. */
'use strict';
(() => {
  const { paint, rng, seams, groove, specs } = window.P25SHIP, JZ = 16, BANK = -30, UP = 14; // JZ: ship.js models the jet that high
  mat25('gsGun', { col: '#2b3034', rough: 0.36, metal: 0.8, det: 'metal', wear: 0.7 });
  let M = null;
  const lookout = () => {
    if (M) return M; M = specs.find(s => s.name === 'ship-jet').model();
    M.move([0, 0, JZ], () => {
      for (const s of [-1, 1]) M.group('tank' + s, () => { M.chain([[-19, s * 38, -0.8], [-13, s * 38, -0.8], [5, s * 38, -0.8], [12, s * 38, -0.8]], [1, 2.9, 2.9, 0.7], { m: 'shJet', tint: paint('shJet', [[rng('P.x', -2, 1.5), '#d8a428'], ['step(7.0,P.x)', '#33393e']]) }); M.box([-15, s * 38, 1.8], [3, 0.3, 2.2], 0.1, { m: 'shJetD' }); });
      M.group('door', () => { // cheek fairing, the mount and a long barrel over the side
        M.box([25, 4.6, 0.4], [6.5, 3.4, 2.7], 1.3, { m: 'shJetD', k: 0.8 }); M.box([25, 7.6, 1.5], [3.6, 1.6, 1.9], 0.5, { m: 'shYel' });
        M.sph([25, 8.6, 0.4], 2.9, { m: 'gsGun' }); M.box([25, 11.5, 0.2], [2.4, 4.4, 1.9], 0.6, { m: 'gsGun' });
        M.cyl([25, 12, 0], [25, 33, -1.6], 1.15, 0.1, { m: 'gsGun', disp: groove(seams('P.y', 3, 0, 0.4), 0.18) }); M.cyl([25, 15, 0], [25, 20, -0.4], 1.75, 0.3, { m: 'shDark' });
        M.cyl([25, 31.5, -1.5], [25, 36, -1.8], 1.9, 0.3, { m: 'gsGun' }); M.cyl([25, 34, -1.6], [25, 38, -2], 1.1, 0, { m: 'black', sub: 1 });
      });
    });
    return M;
  };
  const b = BANK * Math.PI / 180, at = (x, y, z) => [x, +(y * Math.cos(b) - z * Math.sin(b)).toFixed(2), +(y * Math.sin(b) + z * Math.cos(b)).toFixed(2)];
  P25SETS['g-strikes'] = async o => {
    const L = await p25bakeAll([{ name: 'gs-lookout', cells: 32, model: lookout, yaw: yaw25(32), ppu: 4, dust: 0.05, small: 1, tilt: () => [BANK, 0, 0, UP], tiltAt: [0, 0, JZ],
      meta: { bank: BANK, gun: at(25, 37, -2), jet: [at(-42, 4.1, 0), at(-42, -4.1, 0)], lamp: [at(-8, -38, 2), at(-8, 38, 2)] } }], o), j = L['gs-lookout'];
    if (j) for (const c of j.cells) c[5] = +(c[5] - (JZ + UP) * Math.cos(P25.pitch * Math.PI / 180) * j.ppu).toFixed(2); // anchored on the plane's centre, as ship-jet
    return L;
  };
})();
