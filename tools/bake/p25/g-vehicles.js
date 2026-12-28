/* p25 set `g-vehicles` (bake with=mech): the Kite Skiff and its rider, the Hearthguard's torso and shield, the Oathkeeper with the rotary arm and
   the Dustjack's roof launcher. The walkers' legs and pilot, the rover and its driver come from set `mech`. World units, +x forward, +y right, z up. */
'use strict';
(() => {
  const { legsModel, torsoModel, person, digits, hazard, ram, seam, louv, riv, sum } = window.MECH25, D = Math.PI / 180, f = v => v.toFixed(3);
  mat25('gvHearth', { col: '#7b3d2a', rough: 0.55, metal: 0.12, det: 'paint', wear: 0.9 });  // Hearthguard brick red
  mat25('gvHearth2', { col: '#4a3a34', rough: 0.6, metal: 0.2, det: 'paint', wear: 0.95 });
  mat25('gvCream', { col: '#cfc3a2', rough: 0.55, det: 'paint', wear: 0.9 });
  mat25('gvBurnt', { col: '#5a4a44', rough: 0.4, metal: 0.8, det: 'metal', wear: 0.9 });     // heat-blued nozzle
  mat25('gvEmber', { col: '#3a1505', rough: 0.4, det: 'none', wear: 0, emis: [1.15, 0.42, 0.08] });
  mat25('gvHull', { col: '#51636a', rough: 0.45, metal: 0.15, det: 'paint', wear: 0.8 });     // skiff: slate blue
  mat25('gvHull2', { col: '#2f3b41', rough: 0.5, metal: 0.2, det: 'paint', wear: 0.8 });
  mat25('gvSail', { col: '#c9622c', rough: 0.85, det: 'cloth', wear: 0.1 });                  // kite cloth
  mat25('gvSail2', { col: '#e0d4b4', rough: 0.85, det: 'cloth', wear: 0.1 });
  mat25('gvLift', { col: '#0b3038', rough: 0.2, det: 'none', wear: 0, emis: [0.12, 0.75, 0.95] });

  /* ---------- Kite Skiff: a spine with four ducted lifters on outriggers, kite cloth stretched between them. lean: degrees, + = to the right */
  function skiff(lean) { const M = new P25Model('gvskiff'); const all = fn => M.frame([0, 0, 13], [lean, 0, 0], fn);
    M.L('bike'); all(() => {
      M.group('spine', () => {
        M.box([-2, 0, 15], [24, 4.4, 3.6], 1.6, { m: 'gvHull', disp: sum(seam('x', -12), seam('x', 6)) });
        M.cone([20, 0, 15.5], [41, 0, 13], 4.6, 1.5, { m: 'gvHull', k: 1.5 }); M.cone([41, 0, 13], [44.5, 0, 12.4], 1.3, 0.5, { m: 'steel' });
        M.box([13, 0, 20], [8.5, 4.6, 3.6], 1.8, { m: 'gvHull', rot: [0, 16, 0], clip: [[0.8, 0, 0.6, 8]] });
        M.box([12, 0, 23.7], [5, 1.3, 0.35], 0.15, { m: 'gvSail2', rot: [0, 16, 0] });
        M.box([-9, 0, 20], [9.5, 3.8, 1.9], 1.4, { m: 'mxSeat', rot: [0, -5, 0], disp: louv('x', 3.2, 0.25) }); M.box([-18.5, 0, 23], [1.6, 3.8, 3], 1.1, { m: 'mxSeat', rot: [0, -18, 0] });
        M.box([-2, 4.6, 14.5], [10, 0.6, 1.4], 0.3, { m: 'mxDark', sym: 1, disp: louv('x', 2.2, 0.3) }); });
      M.group('screen', () => { M.box([16.5, 0, 27.6], [0.5, 4.4, 4.2], 0.4, { m: 'glass', rot: [0, -38, 0], clip: [[0, 0.7, 0.7, 4.4], [0, -0.7, 0.7, 4.4]] }); M.box([18, 0, 24.6], [1.2, 4.8, 0.9], 0.4, { m: 'mxDark' }); M.box([10, 0, 24.8], [0.4, 2.6, 1.2], 0.2, { m: 'cyan', rot: [0, -40, 0] });
        M.cap([8.5, -8, 27.6], [10, 0, 26], 0.75, { m: 'gun' }); M.cap([8.5, 8, 27.6], [10, 0, 26], 0.75, { m: 'gun' }); M.cap([8, -8.6, 27.8], [8.4, -6, 27.6], 1.15, { m: 'black' }); M.cap([8, 8.6, 27.8], [8.4, 6, 27.6], 1.15, { m: 'black' }); });
      M.group('lamp', () => { M.cyl([27, 0, 18.4], [31.5, 0, 17.8], 2, 0.4, { m: 'mxDark' }); M.cyl([31, 0, 17.9], [32.1, 0, 17.7], 1.6, 0.2, { m: 'mxLamp' }); });
      M.group('guns', () => { M.box([15, 6.6, 12.4], [7, 1.7, 1.9], 0.5, { m: 'mxDark', sym: 1, disp: seam('x', 14, 0.25) }); M.cyl([20, 6.6, 12.4], [36, 6.6, 12.4], 0.95, 0.1, { m: 'gun', sym: 1 }); M.cyl([33, 6.6, 12.4], [37.6, 6.6, 12.4], 1.5, 0.3, { m: 'mxDark', sym: 1, disp: '0.5*smoothstep(0.2,0.6,sin(P.x*3.2))' }); M.cyl([22, 6.6, 12.4], [27, 6.6, 12.4], 1.5, 0.3, { m: 'hazard', sym: 1 }); });
      const duct = (x, y, z, r, id) => { M.group('d' + id, () => {
        M.tor([x, y, z], r, 1.75, { m: 'gvHull2', sym: 1 }); M.tor([x, y, z + 1.4], r, 0.75, { m: 'gvSail', sym: 1 });
        M.cyl([x, y, z - 0.9], [x, y, z - 0.2], r - 0.6, 0.1, { m: 'black', sym: 1 }); M.sph([x, y, z + 0.6], 1.7, { m: 'steel', sym: 1 });
        for (let k = 0; k < 5; k++) { const a = (k * 72 + 20) * D; M.box([x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, z + 0.3], [r * 0.46, 1.05, 0.25], 0.1, { m: 'mxDark', sym: 1, rot: [18, 0, k * 72 + 20] }); } });
        M.group('l' + id, () => { M.cyl([x, y, z - 2.7], [x, y, z - 1.5], r - 0.9, 0.3, { m: 'gvLift', sym: 1 }); }); };
      duct(17, 16.5, 12.5, 6.6, 'f'); duct(-18, 18.5, 13.5, 8.2, 'r');
      M.group('arms', () => { M.cap([14, 3, 15], [17, 11, 13], 1.3, { m: 'steel', sym: 1 }); M.cap([-14, 3, 15.5], [-17, 11.5, 14], 1.6, { m: 'steel', sym: 1 }); M.cap([17, 22.5, 13.5], [-15, 26, 14.8], 0.65, { m: 'gun', sym: 1 }); });
      M.group('sail', () => { // the kite: cloth from the spine to the outer rail, pale stripe, stitched seams
        for (const s of [-1, 1]) { M.box([-0.5, s * 15, 15.6], [8.8, 8.4, 0.35], 0.2, { m: 'gvSail', rot: [s * -7, 0, s * -6], disp: '0.22*sin(P.x*0.8+P.y*0.35)' }); M.box([-0.5, s * 15, 16.05], [1.9, 8.2, 0.2], 0.05, { m: 'gvSail2', rot: [s * -7, 0, s * -6] }); }
        M.cap([8.4, 6, 16.4], [8.2, 23, 14.4], 0.45, { m: 'mxDark', sym: 1 }); M.cap([-9.4, 6, 16.6], [-8.2, 24, 14.7], 0.45, { m: 'mxDark', sym: 1 }); });
      M.group('tail', () => { M.cyl([-24, 0, 15.5], [-33, 0, 15.5], 4.3, 0.8, { m: 'mxDark', disp: '0.5*smoothstep(0.2,0.6,sin(P.x*2.4))' }); M.cyl([-31, 0, 15.5], [-34.5, 0, 15.5], 3.2, 0, { m: 'black', sub: 1 }); M.cyl([-32, 0, 15.5], [-31.4, 0, 15.5], 2.9, 0.1, { m: 'gvEmber' }); M.tor([-33, 0, 15.5], 4, 0.7, { m: 'gvBurnt', rot: [0, 90, 0] });
        M.box([-28, 0, 27], [5.4, 0.55, 8], 0.3, { m: 'gvSail', clip: [[0.8, 0, 0.6, 4.6]] }); M.box([-27, 0, 25], [6, 0.7, 1], 0.1, { m: 'gvSail2', clip: [[0.8, 0, 0.6, 5.6]] }); M.cap([-33.2, 0, 18], [-33.8, 0, 36], 0.6, { m: 'gun' }); M.sph([-33.8, 0, 36.6], 0.95, { m: 'redL' });
        M.box([-21, 4.4, 19], [4, 1.6, 2.2], 0.6, { m: 'canvas', sym: 1 }); }); });
    M.L('rider'); all(() => M.group('rider', () => {
      M.frame([-10, 0, 21.5], [0, 24, 0], () => person(M, -9.5, 0, 21.5));
      M.chain([[-3.5, 6.8, 31], [2.5, 9.6, 27.4], [7.8, 7.4, 28]], [2.2, 1.9, 1.5], { m: 'suit', sym: 1 }); M.sph([8, 7.4, 28.4], 1.7, { m: 'glove', sym: 1 });
      M.chain([[-9.5, 3.4, 21.5], [2, 7, 19.6], [-5, 7.4, 13]], [2.7, 2.3, 1.9], { m: 'trouser', sym: 1 }); M.box([-3.6, 7.6, 11.4], [3.4, 1.6, 1.5], 0.7, { m: 'boot', sym: 1 }); }));
    return M; }

  /* ---------- Hearthguard: brick-red cab, flame projector on the left, twin fuel tanks; the shield is its own atlas */
  const cy = -28, cz = 80;
  const hearth = torsoModel(false, { name: 'h', P1: 'gvHearth', P2: 'gvHearth2', num: '12', numAt: [-9, 16.05, 73],
    left(M, P1, P2) {
      M.group('proj', () => {
        M.box([6, cy, cz], [13, 5.8, 6.4], 1.3, { m: P2, clip: [[0.7, 0, 0.7, 12]], disp: sum(seam('x', 1), riv('x', 5, -8, 'z', 75.5)) });
        M.cyl([18, cy, cz], [40, cy, cz], 4.9, 0.8, { m: 'gvBurnt', disp: '1.2*smoothstep(0.0,0.5,sin(P.x*1.5))*smoothstep(0.1,0.5,sin(5.0*atan(P.z-80.0,P.y+28.0)))' });
        M.cone([39, cy, cz], [52, cy, cz], 3.4, 6.2, { m: 'gvBurnt', clip: [[1, 0, 0, 51.5]] }); M.cone([44, cy, cz], [56, cy, cz], 2.6, 5.4, { m: 'black', sub: 1 }); M.cyl([44, cy, cz], [46, cy, cz], 2.4, 0.2, { m: 'gvEmber' });
        M.cap([22, cy + 1, cz - 6.6], [46, cy + 1, cz - 5.6], 0.9, { m: 'copper' }); M.cyl([46, cy + 1, cz - 5.6], [51, cy + 1, cz - 4.6], 1.3, 0.3, { m: 'steel' }); M.sph([51.6, cy + 1, cz - 4.4], 0.9, { m: 'gvEmber' });
        M.tor([20, cy, cz], 5, 0.8, { m: 'hazard', rot: [0, 90, 0] }); });
      M.group('tanks', () => { for (const [x, y] of [[-17, -31], [-17, -20.5]]) { M.cyl([x, y, 58], [x, y, 90], 5.2, 2.6, { m: 'gvCream', disp: '0.25*smoothstep(0.35,0.1,abs(P.z-74.0))' }); M.cyl([x, y, 66], [x, y, 69], 5.5, 0.3, { m: 'hazard' }); M.cyl([x, y, 90], [x, y, 93.5], 1.7, 0.3, { m: 'steel' }); }
        M.box([-17, -25.8, 80], [2, 9, 1.4], 0.4, { m: 'mxDark' }); M.chain([[-17, -31, 93], [-10, -32.5, 95], [-3, -31, 87]], [1.2, 1.2, 1.2], { m: 'black' }); }); },
    right(M, P1, P2) {
      M.group('shoulderR', () => { M.cyl([-2, 16, 84], [-2, 28, 84], 6.6, 1, { m: 'mxDark' }); M.cyl([-2, 26, 84], [-2, 32, 84], 5, 0.8, { m: 'steel' });
        M.box([-3, 26, 93], [10.5, 8, 1.8], 0.8, { m: P1, rot: [-16, 0, 0], clip: [[0.7, 0.7, 0, 9.6], [-0.7, 0.7, 0, 9.6]], disp: seam('x', -3) }); M.box([-3, 26, 94.9], [2, 6.4, 0.16], 0, { m: 'gvCream', rot: [-16, 0, 0] }); });
      M.group('furnace', () => { M.box([-19, 21, 78], [5, 4.5, 8], 1, { m: P2, disp: louv('z', 2.8, 0.6) }); M.box([-24.2, 21, 78], [0.4, 3.2, 5], 0.2, { m: 'gvEmber', disp: louv('z', 2.8, 0.5) }); }); } });
  function plate(M) { // the shield, its middle at the origin, facing +x: three facets, a sight slit, a hearth painted on it
    const m = 'gvHearth', c = 'gvCream';
    M.box([0, 0, 0], [1.9, 14.5, 32], 0.9, { m, clip: [[0, 0.75, -0.66, 26], [0, -0.75, -0.66, 26]], disp: sum(seam('z', -14, 0.35), riv('z', 6, 0, 'y', 12.6), riv('z', 6, 0, 'y', -12.6)) });
    for (const s of [-1, 1]) { M.box([-3.6, s * 23.4, 1], [1.7, 10.6, 28], 0.9, { m, rot: [0, 0, s * 22], clip: [[0, s * 0.6, 0.8, 26.5], [0, s * 0.75, -0.66, 23.5]], disp: seam('z', -14, 0.3) }); M.box([-6.4, s * 32.4, 0], [1.9, 1.1, 21], 0.5, { m: 'mxDark', rot: [0, 0, s * 22] });
      M.box([1.4, s * 14.2, 0], [1.3, 0.9, 28], 0.4, { m: 'mxDark' }); }
    M.box([1.4, 0, 20], [1.8, 9.5, 2], 0.5, { m: 'mxDark' }); M.box([2.6, 0, 20], [0.8, 8, 1], 0.2, { m: 'glass' });
    M.tor([1.7, 0, -1], 7.6, 0.75, { m: c, rot: [0, 90, 0] }); M.cone([1.6, 0, -5], [1.6, 0, 5.6], 3.4, 0.5, { m: c }); M.cone([2.2, 0.4, -5], [2.2, 0.4, 0.6], 1.8, 0.4, { m: 'gvEmber' });
    hazard(M, [1.9, 0, -20], [0.45, 11, 2.4], 1, 0, 1, 6); M.box([1.2, 0, 31], [1.8, 13.4, 1.2], 0.5, { m: 'mxDark' });
    for (const s of [-1, 1]) M.box([-1.2, s * 23.6, 15], [1.8, 8, 0.6], 0.2, { m: 'gvEmber', rot: [0, 0, s * 22] }); }
  function shield(up) { const M = new P25Model('gvshield' + up); M.L('torso'); hearthLayers(M); M.L('shield');
    if (up) { M.group('plate', () => M.frame([0, 0, 0], [0, -4, 0], () => plate(M), [63, 1, 76]));
      M.group('arm', () => { M.chain([[-2, 30, 84], [26, 36, 76], [57, 16, 78]], [4.6, 4.4, 3.4], { m: 'mxDark' }); M.sph([26, 36, 76], 5.4, { m: 'steel' }); ram(M, [2, 26, 78], [54, 9, 72], 2); M.box([58, 6, 76], [2, 15, 3], 0.8, { m: 'gvHearth2' }); M.box([59, 0, 66], [1.6, 4, 12], 0.8, { m: 'mxDark' }); }); }
    else { M.group('plate', () => M.frame([0, 0, 0], [0, 0, 90], () => M.frame([0, 0, 0], [0, 7, 0], () => plate(M)), [0, 49, 74]));
      M.group('arm', () => { M.chain([[-2, 30, 84], [-4, 38, 74], [0, 45, 74]], [4.6, 4.4, 3.4], { m: 'mxDark' }); M.sph([-4, 38, 74], 5, { m: 'steel' }); M.box([0, 44.6, 74], [15, 1.6, 3], 0.8, { m: 'gvHearth2' }); }); }
    return M; }
  function hearthLayers(M) { M.layers.torso = hearth.layers.torso; }

  /* ---------- Oathkeeper with the rotary arm: six barrels in a cage, a fat belt drum */
  const rotary = torsoModel(false, { name: 'r', left(M, P1, P2) { M.group('rot', () => {
      M.box([5, cy, cz], [12, 5.6, 6.2], 1.1, { m: P2, clip: [[0.7, 0, 0.7, 11.4]], disp: sum(seam('x', 0), riv('x', 5, -8, 'z', 75.5)) }); M.cyl([-10, cy, cz + 1], [-5, cy, cz + 1], 4.6, 0.6, { m: 'steel' });
      M.cyl([16, cy, cz], [23, cy, cz], 6, 0.8, { m: 'mxDark', disp: '0.5*smoothstep(0.1,0.5,sin(16.0*atan(P.z-80.0,P.y+28.0)))' }); M.tor([23.5, cy, cz], 5.4, 0.9, { m: 'hazard', rot: [0, 90, 0] });
      for (let k = 0; k < 6; k++) { const a = (k * 60 + 30) * D, y = cy + Math.cos(a) * 3.5, z = cz + Math.sin(a) * 3.5; M.cyl([22, y, z], [60, y, z], 1.25, 0.1, { m: 'gun' }); M.cyl([57, y, z], [61, y, z], 0.75, 0, { m: 'black', sub: 1 }); }
      M.cyl([22, cy, cz], [56, cy, cz], 1.5, 0.2, { m: 'mxDark' }); for (const x of [38, 54]) M.cyl([x, cy, cz], [x + 2.4, cy, cz], 5.3, 0.5, { m: x > 50 ? 'steel' : 'mxDark' }); ram(M, [14, cy, cz - 6.4], [36, cy, cz - 6], 1.3); });
    M.group('rdrum', () => { M.cyl([-8, cy - 8, 69], [-8, cy + 6, 69], 9.6, 1.2, { m: P1, disp: '0.35*smoothstep(0.35,0.1,abs(P.y+29.0))' }); M.cyl([-8, cy - 9, 69], [-8, cy, 69], 5.6, 0.4, { m: P2 }); M.cyl([-8, cy - 9.8, 69], [-8, cy, 69], 2, 0.3, { m: 'steel' }); M.cyl([-8, cy - 8.4, 69], [-8, cy - 7.4, 69], 8.4, 0.2, { m: 'hazard' });
      M.chain([[-1, cy + 1, 62], [9, cy + 1, 65], [12, cy + 1, 74]], [2.4, 2.4, 2.4], { m: 'brass', disp: '0.45*smoothstep(0.0,0.5,sin(P.x*3.6+P.z*2.0))' }); }); } });

  /* ---------- Dustjack roof launcher: a short fat barrel, a revolving drum. Origin = the ring's centre, like mech-rgun */
  function launcher() { const M = new P25Model('gvrgl'); M.L('gun'); const z = 50.5;
    M.group('mount', () => { M.cyl([0, 0, 43.4], [0, 0, 45], 5.6, 0.5, { m: 'mxDark' }); M.box([0, 4.6, 47.4], [3.4, 0.9, 4], 0.4, { m: 'mxSand2', sym: 1 }); M.cyl([0, -6, 49.8], [0, 6, 49.8], 1.7, 0.3, { m: 'steel' }); });
    M.group('gl', () => { M.box([-5.5, 0, z], [4.5, 3, 3.2], 0.7, { m: 'gun', disp: seam('x', -4, 0.25) }); M.cyl([-1.5, 0, z], [8, 0, z], 6.4, 0.9, { m: 'olive', disp: `0.9*smoothstep(0.3,0.9,sin(6.0*atan(P.z-${f(z)},P.y)))` }); M.cyl([7.6, 0, z], [9.6, 0, z], 5, 0.5, { m: 'mxDark' }); M.cyl([-2.6, 0, z], [-1.2, 0, z], 5.4, 0.3, { m: 'mxDark' });
      M.cyl([9, 0, z + 1.6], [27, 0, z + 1.6], 2.9, 0.4, { m: 'gun' }); M.cyl([22.5, 0, z + 1.6], [27.6, 0, z + 1.6], 3.7, 0.6, { m: 'mxDark', disp: '0.6*smoothstep(0.2,0.6,sin(P.x*2.6))' }); M.cyl([24, 0, z + 1.6], [29, 0, z + 1.6], 2.1, 0, { m: 'black', sub: 1 }); M.tor([12, 0, z + 1.6], 3.1, 0.6, { m: 'hazard', rot: [0, 90, 0] });
      M.box([-1, 0, z + 7.4], [3, 1, 1.2], 0.4, { m: 'mxDark' }); M.chain([[-9.6, 2.8, z + 1], [-12.4, 2.8, z + 0.6], [-12.4, 2.8, z - 3]], [0.6, 0.75, 0.75], { m: 'black', sym: 1 }); });
    M.group('shield', () => { M.box([10, 8, z + 0.5], [0.6, 3.6, 6.6], 0.3, { m: 'mxSand', sym: 1, rot: [0, -10, 14], clip: [[0, 0.7, 0.7, 5.8], [0, 0.7, -0.7, 5.8]] }); M.box([10, 10.2, z + 1], [0.8, 0.9, 4], 0.2, { m: 'hazard', sym: 1, rot: [0, -10, 14] }); M.box([6, 6.8, z - 3], [4, 0.6, 0.6], 0.2, { m: 'gun', sym: 1 }); });
    M.group('shells', () => { M.box([-6, 7.4, z - 2.4], [4, 2.4, 3], 0.5, { m: 'olive' }); for (const x of [-8, -5.4, -2.8]) M.cone([x, 7.4, z + 0.4], [x, 7.4, z + 2.4], 1.15, 0.6, { m: 'mxNose' }); });
    return M; }

  const DUST = { q: 0.84, qn: 0.74, dust: 0.35, dustC: [0.47, 0.41, 0.33] };
  /* top-down view: the same models from straight above, colour only. node tools/bake/p25-run.mjs g-vehicles with=mech top=1 out=/tmp/vt && python3 tools/bake/p25-topgrid.py /tmp/vt/g-vehicles.json
     cuts them into the 8-column grids of js/07j-paint-vehicles.js (PV: v-skiff, v-rider, v-hearth, v-rotary, v-rgl) */
  const TOP = o => { const T = 32, t = (name, ppu, model, vis, occ) => ({ name, cells: T, model: () => model, key: () => name, yaw: yaw25(T), pitch: 89.9, layers: 'c', vis, occ, ppu, dust: 0.25 }), sk = skiff(0);
    return p25bakeAll([t('v-skiff', 4, sk, ['bike']), t('v-rider', 4, sk, ['rider'], ['bike']), t('v-hearth', 3.5, hearth, ['torso']), t('v-rotary', 3.5, rotary, ['torso']), t('v-rgl', 5, launcher(), ['gun'])], o); };
  /* menu stills, almost from the side, turned a little toward the camera: menu=1 out=/tmp/vm && python3 tools/bake/p25/g-vehicles-menu.py */
  const MENU = o => { const V = 0.42, t = (name, ppu, model, vis, occ, yaw = V) => ({ name, cells: 1, model: () => model, key: () => name, yaw: () => yaw, pitch: 9, layers: 'c', vis, occ, ppu, dust: 0.25 }), sk = skiff(0), sh = [shield(0), shield(1)], L = [1, 3, 5, 7, 8].map(legsModel);
    return p25bakeAll([t('m-skiff', 6, sk, ['bike']), t('m-rider', 6, sk, ['rider'], ['bike']), t('m-hearth', 4.5, hearth, ['torso']), t('m-shield0', 4.5, sh[0], ['shield'], ['torso']), t('m-shield1', 4.5, sh[1], ['shield'], ['torso']), ...L.map((m, i) => t('m-legs' + i, 4.5, m, ['legs']))], o); };
  P25SETS['g-vehicles'] = o => { if (o.top) return TOP(o); if (o.menu) return MENU(o); const T = 32, LEAN = [-15, 0, 15], sk = LEAN.map(skiff), sh = [shield(0), shield(1)], rgl = launcher(), at = (n, k) => i => k[(i / n) | 0];
    return p25bakeAll([
      { name: 'veh-skiff', cells: 96, model: at(T, sk), key: i => 'l' + ((i / T) | 0), yaw: i => yaw25(T)(i % T), vis: ['bike'], ppu: 4, ...DUST,
        meta: { cell: 'lean * 32 + yaw (0 left, 1 level, 2 right)', yaws: 32, muzzle: [38, 6.6, 12.4], lamp: [32, 0, 17.8], tail: [-34, 0, 15.5], lift: [[17, 16.5, 9.5], [17, -16.5, 9.5], [-18, 18.5, 10], [-18, -18.5, 10]] } },
      { name: 'veh-rider', cells: 96, model: at(T, sk), key: i => 'l' + ((i / T) | 0), yaw: i => yaw25(T)(i % T), vis: ['rider'], occ: ['bike'], ppu: 4.5, layers: 'cnhgt', dust: 0.15, meta: { cell: 'as veh-skiff, over it, only while ridden' } },
      { name: 'veh-hearth', cells: T, model: () => hearth, yaw: yaw25(T), vis: ['torso'], ppu: 4.5, ...DUST, meta: { cell: 'yaw', yaws: 32, on: 'mech-legs, like mech-torso', muzzle: [52, -28, 80], pilot: [51.6, -27, 75.6], lamps: [[11, -7.4, 105], [11, 7.4, 105], [32, 0, 70.5]] } },
      { name: 'veh-hshield', cells: 64, model: at(T, sh), key: i => 's' + ((i / T) | 0), yaw: i => yaw25(T)(i % T), vis: ['shield'], occ: ['torso'], ppu: 3.6, ...DUST, meta: { cell: 'raised * 32 + yaw', yaws: 32, shadow: 'the torso is in it too: draw it instead of veh-hearth in the shadow pass', front: [66, 0, 76] } },
      { name: 'veh-rotary', cells: T, model: () => rotary, yaw: yaw25(T), vis: ['torso'], ppu: 4.5, ...DUST, meta: { cell: 'yaw', yaws: 32, on: 'instead of mech-torso', muzzle: [62, -28, 80], hot: [[30, -28, 80], [58, -28, 80]], rockets: [[21, 24, 95.4], [21, 32.8, 95.4], [21, 24, 86.6], [21, 32.8, 86.6]], lamps: [[11, -7.4, 105], [11, 7.4, 105], [32, 0, 70.5]] } },
      { name: 'veh-rgl', cells: T, model: () => rgl, yaw: yaw25(T), vis: ['gun'], ppu: 5, ...DUST, meta: { cell: 'yaw (gun angle)', yaws: 32, at: [-11, 0, 0], muzzle: [28, 0, 52.1] } },
    ], o); };
})();
