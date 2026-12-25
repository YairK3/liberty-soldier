/* 2.5D bakes: call-in turrets, gun emplacements, the Breakwater wall, the Stormrod pylon and the shield dome emitter.
   Model frame: +x = facing, +y = its right, +z up, ground z = 0; everything is in world units at true height, in place on the owner's
   anchor, so a head is drawn at the same ground point as its base. Muzzles and pivots are in each spec's meta. */
'use strict';
(P25ModelBase => {
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  mat25('turDirt', { col: '#5a5249', rough: 1, det: 'concrete', wear: 0, grime: 0.3 });
  mat25('turSand', { col: '#8c7e60', rough: 0.95, det: 'cloth', wear: 0.15, grime: 0.9 });
  mat25('turSand2', { col: '#7a6d50', rough: 0.95, det: 'cloth', wear: 0.15, grime: 0.9 });
  mat25('turOlive', { col: '#656b49', rough: 0.55, metal: 0.12, det: 'paint', wear: 0.9 });
  mat25('turOliveL', { col: '#7c8160', rough: 0.52, metal: 0.12, det: 'paint', wear: 0.9 });
  mat25('turDark', { col: '#4a4e50', rough: 0.5, metal: 0.4, det: 'paint', wear: 0.9 });
  mat25('turGun', { col: '#565c64', rough: 0.36, metal: 0.75, det: 'metal', wear: 0.9 });
  mat25('turBore', { col: '#070707', rough: 1, det: 'none', wear: 0, grime: 0 });
  mat25('turRub', { col: '#262626', rough: 0.9, det: 'rubber', wear: 0.1 });
  mat25('turConc', { col: '#9a958a', rough: 0.95, det: 'concrete', wear: 0.5 });
  mat25('turConcIn', { col: '#6f6a61', rough: 1, det: 'concrete', wear: 0.2, bump: 2 });
  mat25('turRust', { col: '#6b3d22', rough: 0.85, metal: 0.4, det: 'metal', wear: 0.3 });
  mat25('turCer', { col: '#d6d0c0', rough: 0.2, det: 'glass', wear: 0, grime: 0.8 });
  mat25('turTip', { col: '#b8441f', rough: 0.45, det: 'paint', wear: 0.5 });
  mat25('turLensR', { col: '#3a0806', rough: 0.15, det: 'none', wear: 0, emis: [1.1, 0.14, 0.07] });
  mat25('turCoil', { col: '#d98a4c', rough: 0.42, metal: 0.45, det: 'metal', wear: 0.4 });
  mat25('turCoilL', { col: '#d98a4c', rough: 0.42, metal: 0.45, det: 'metal', wear: 0.4, emis: [0.02, 0.16, 0.26] });
  mat25('turOrb', { col: '#8fb2bd', rough: 0.12, metal: 0.6, det: 'none', wear: 0, emis: [0.0, 0.05, 0.08] });
  mat25('turOrbL', { col: '#6fc4e6', rough: 0.12, det: 'none', wear: 0, emis: [0.1, 0.62, 0.95] });
  mat25('turOffL', { col: '#123038', rough: 0.2, det: 'none', wear: 0, emis: [0.0, 0.07, 0.1] });

  // a negative clip offset would print as "--5.9" in the generated GLSL (p25primDist): hand it a number that prints in brackets
  class P25Model extends P25ModelBase { _clip(o, c, R) { const q = super._clip(o, c, R); return q && q.map(v => v[3] < 0 ? [v[0], v[1], v[2], { valueOf: () => v[3], toFixed: n => '(' + v[3].toFixed(n) + ')' }] : v); } }

  // ---------- helpers ----------
  const bx = (M, x0, x1, y0, y1, z0, z1, rd, o) => M.box([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], rd, o);
  /* a yellow plate with black slanted bands: expr is a GLSL coordinate in model space, w the band width */
  const haz = (M, x0, x1, y0, y1, z0, z1, expr, w, o = {}) => { bx(M, x0, x1, y0, y1, z0, z1, 0.15, { ...o, m: 'hazard' });
    bx(M, x0 - 0.07, x1 + 0.07, y0 - 0.07, y1 + 0.07, z0 - 0.07, z1 + 0.07, 0.15, { ...o, m: 'black', disp: `0.14*step(0.5, fract((${expr})*${(0.5 / w).toFixed(4)}))` }); };
  const bolt = (M, p, n, r, o = {}) => M.cyl(p, [p[0] + n[0] * r * 0.8, p[1] + n[1] * r * 0.8, p[2] + n[2] * r * 0.8], r, r * 0.3, { m: 'steel', ...o });
  const hose = (M, pts, r, o = {}) => M.chain(pts, pts.map(() => r), { m: 'turRub', ...o });
  const pol = (r, a, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
  const oct = (M, r, z0, z1, rd, o) => { const c = []; for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; c.push([Math.cos(a), Math.sin(a), 0, r * 0.924]); } M.box([0, 0, (z0 + z1) / 2], [r, r, (z1 - z0) / 2], rd, { ...o, clip: c }); };
  /* dirt thrown up round a foot */
  const scuff = (M, x, y, r, h = 1.5) => M.ell([x, y, -0.35], [r * 0.95, r * 0.95, h + 0.5], { m: 'turDirt', disp: '(fbm(vec3(P.xy*0.3,2.0))-0.42)*3.6+(vnoise(P*1.6)-0.5)*0.35' });

  /* a striped yellow band on a leg built along +x in a frame turned by a (radians) and sloping down by ry degrees */
  const band = (M, a, c, h, ry) => { const cs = Math.cos(a), sn = Math.sin(a), e = `P.x*${(cs - sn).toFixed(4)}+P.y*${(sn + cs).toFixed(4)}`; M.box(c, h, 0.3, { m: 'hazard', rot: [0, ry, 0] });
    M.box(c, h.map(v => v + 0.07), 0.3, { m: 'black', rot: [0, ry, 0], disp: `0.14*step(0.5, fract((${e})*0.36))` }); };

  // ---------- turret bases ----------
  function leg(M, a, R, z, wide) { // one jointed leg on azimuth a (built along +x)
    M.frame([0, 0, 0], [0, 0, a / D2R], () => M.group('leg' + a.toFixed(2), () => {
      const kx = R * 0.6, kz = z * 0.86;
      scuff(M, R, 0, 7.6);
      for (const s of [-1, 1]) M.cone([5, s * 2.1, z], [kx, s * 1.7, kz], 1.5, 1.35, { m: 'turDark' });                 // twin upper arms
      M.cyl([kx, -3.6, kz], [kx, 3.6, kz], 2.5, 0.5, { m: 'turGun' }); M.cyl([kx, -4.2, kz], [kx, 4.2, kz], 1.1, 0.3, { m: 'steel' }); // knee
      M.box([(kx + R) / 2, 0, (kz + 2.6) / 2], [Math.hypot(R - kx, kz - 2.6) / 2, 2.3 * wide, 1.7], 0.6, { m: 'turOlive', rot: [0, Math.atan2(kz - 2.6, R - kx) / D2R, 0] }); // shin
      band(M, a, [(kx + R) / 2 + 0.9, 0, (kz + 2.6) / 2 + 1.0], [1.7, 2.15 * wide, 1.0], Math.atan2(kz - 2.6, R - kx) / D2R);
      M.cap([4, 0, z * 0.42], [kx + 1.5, 0, kz * 0.62], 1.25, { m: 'turDark' }); M.cap([kx * 0.62, 0, z * 0.52], [kx + 2.4, 0, kz * 0.58], 0.75, { m: 'steel' }); // damper
      M.cyl([R, 0, 0], [R, 0, 1.8], 4.6, 0.6, { m: 'turGun' }); M.cyl([R, 0, 1.6], [R, 0, 3.0], 2.5, 0.5, { m: 'turDark' });
      for (const q of [-1, 0, 1]) bolt(M, [R + Math.cos(q * 1.1) * 3.5, Math.sin(q * 1.1) * 3.5, 1.7], [0, 0, 1], 0.6);
    }));
  }
  function base(kind) {
    const M = new P25Model('tur-base-' + kind), mor = kind === 'mortar', roc = kind === 'rsentry', z = mor ? 9 : roc ? 14 : 16, R = mor ? 20 : roc ? 20 : 19, n = mor || roc ? 4 : 3, a0 = n === 4 ? TAU / 8 : TAU / 4;
    for (let i = 0; i < n; i++) leg(M, (a0 + i / n * TAU) % TAU, R, z, mor ? 1.35 : 1.1);
    M.group('col', () => {
      scuff(M, 0, 0, 9, 1.2);
      M.cyl([0, 0, 0.5], [0, 0, z], 5.6, 0.6, { m: 'turDark' });
      M.cyl([0, 0, z * 0.3], [0, 0, z * 0.3 + 1], 6.3, 0.3, { m: 'turGun' });
      oct(M, 9.4, z - 2.4, z + 1.6, 0.7, { m: 'turOlive' });
      M.cyl([0, 0, z + 1.4], [0, 0, z + 3], 8.4, 0.5, { m: 'turGun', disp: '-0.25*step(0.5, fract(atan(P.y,P.x)*4.456))' }); // toothed slewing ring
      for (let i = 0; i < 8; i++) bolt(M, pol(8.75, (i + 0.5) / 8 * TAU, z + 1.5), [0, 0, 1], 0.5);
      bx(M, -3, 3, 7.4, 10.6, z * 0.25, z - 0.6, 0.6, { m: 'turOliveL' });               // battery box facing the camera
      bx(M, -2.2, 2.2, 10.4, 10.9, z * 0.45, z * 0.45 + 0.7, 0.1, { m: 'black' }); bx(M, -2.2, 2.2, 10.4, 10.9, z * 0.45 + 1.4, z * 0.45 + 2.1, 0.1, { m: 'black' });
      M.sph([1.7, 10.6, z - 2.1], 0.6, { m: 'amber' });
      hose(M, [[-3, 9, z * 0.4], [-6.5, 9.5, 1.6], [-9, 6, 1.2], [-6, 3, z * 0.5]], 0.7);
    });
    return M;
  }

  // ---------- sentry head: twin machine guns in a yoke ----------
  const SZ = 36;
  function sentry() {
    const M = new P25Model('tur-sentry'), z = SZ;
    M.group('yoke', () => {
      M.cyl([0, 0, 19], [0, 0, 22], 8.2, 0.7, { m: 'turDark' }); M.cyl([0, 0, 21.8], [0, 0, 24], 6.4, 0.5, { m: 'turGun' });
      bx(M, -5, 5, -10.2, 10.2, 22.6, 25.6, 0.8, { m: 'turOlive' });
      bx(M, -4.2, 4.2, 8, 10.4, 24, z + 3.4, 0.9, { m: 'turOlive', sym: 1, clip: [[0.9, 0, 0.44, 5.4], [-0.9, 0, 0.44, 5.4]] }); // arms
      M.cyl([0, 7, z], [0, 11.6, z], 3.1, 0.5, { m: 'turGun', sym: 1 }); M.cyl([0, 11.2, z], [0, 12.2, z], 1.7, 0.3, { m: 'steel', sym: 1 });
      bx(M, -2.6, 2.6, 10.2, 10.75, 26.4, 31, 0.15, { m: 'turDark', sym: 1 });
      bolt(M, [2.8, 10.3, 25], [0, 1, 0], 0.55, { sym: 1 }); bolt(M, [-2.8, 10.3, 25], [0, 1, 0], 0.55, { sym: 1 });
    });
    M.group('body', () => {
      bx(M, -14, 9, -6.4, 6.4, z - 5.2, z + 5, 1.2, { m: 'turOlive', clip: [[0.5, 0, 0.87, 7.6], [-0.6, 0, 0.8, 9.6], [0, 0.6, 0.8, 7], [0, -0.6, 0.8, 7]] });
      bx(M, -3.2, -2.8, -9, 9, z - 9, z + 9, 0, { sub: 1, m: 'black' }); bx(M, 4.4, 4.75, -9, 9, z - 9, z + 9, 0, { sub: 1, m: 'black' }); // seams
      bx(M, -12.5, -5, -9, 9, z - 1.6, z + 1.8, 0.4, { sub: 1, m: 'turDark', clip: [[0, 1, 0, -5.9]] });
      bx(M, -12.5, -5, 5.8, 9, z - 1.6, z + 1.8, 0.4, { sub: 1, m: 'turDark' });
      bx(M, -12, -5.5, -6.3, 6.3, z - 1.4, z + 1.6, 0, { m: 'turGun', disp: '0.45*step(0.5, fract(P.x*0.62))' });         // side vents
      bx(M, -11.6, -8.4, -4.6, -3.7, z + 4.6, z + 5.08, 0.05, { m: 'white' }); bx(M, -11.6, -8.4, -2.9, -2, z + 4.6, z + 5.08, 0.05, { m: 'white' });
      haz(M, -14.3, -13.2, -5.2, 5.2, z - 3.6, z + 1.2, 'P.y+P.z', 1.5);
    });
    M.group('face', () => { // wedge gun mantlet
      bx(M, 7.5, 12, -7.4, 7.4, z - 5.6, z + 4.6, 0.8, { m: 'turOliveL', clip: [[0.83, 0, 0.55, 3.4], [0.8, 0, -0.6, 3.6], [0.7, 0.72, 0, 5.6], [0.7, -0.72, 0, 5.6]] });
      bx(M, 8, 14, -5, 5, z - 2.3, z + 2.3, 0.5, { m: 'black' });
      bolt(M, [9.6, 6.1, z + 2.6], [0.6, 0, 0.8], 0.5, { sym: 1 }); bolt(M, [10.4, 6.1, z - 3.4], [1, 0, 0], 0.5, { sym: 1 });
    });
    M.group('guns', () => {
      M.cyl([12, 3, z], [15, 3, z], 2.5, 0.4, { m: 'turDark', sym: 1 });
      M.cyl([14.5, 3, z], [27, 3, z], 1.95, 0.3, { m: 'turGun', sym: 1, disp: '0.55*step(0.5,fract(P.x*0.42))*step(0.45,abs(sin(atan(P.z-36.0,P.y-3.0)*3.0)))' }); // slotted shrouds
      M.cyl([26, 3, z], [31, 3, z], 1.15, 0.2, { m: 'turGun', sym: 1 }); M.cyl([30.5, 3, z], [34, 3, z], 1.75, 0.3, { m: 'steel', sym: 1 });
      M.cyl([33, 3, z], [35, 3, z], 0.85, 0, { sub: 1, m: 'turBore', sym: 1 });
      bx(M, 31.6, 32.8, -9, 9, z - 0.45, z + 0.45, 0, { sub: 1, m: 'turBore' });
      bx(M, 20, 21.6, -5.4, 5.4, z - 1.1, z + 1.1, 0.3, { m: 'turDark' });
    });
    M.group('drum', () => { // ammunition drum on the left, belt into the receiver; optics on the right
      M.cyl([-5, -11.6, z + 5.5], [-5, -18.6, z + 5.5], 6.2, 0.8, { m: 'turOliveL' }); M.cyl([-5, -13.6, z + 5.5], [-5, -14.4, z + 5.5], 6.45, 0.1, { m: 'hazard' }); M.cyl([-5, -16.2, z + 5.5], [-5, -17, z + 5.5], 6.45, 0.1, { m: 'hazard' });
      M.cyl([-5, -18.4, z + 5.5], [-5, -19.4, z + 5.5], 3.8, 0.4, { m: 'turDark' }); M.cyl([-5, -19, z + 5.5], [-5, -20, z + 5.5], 1.4, 0.3, { m: 'steel' });
      M.cyl([-5, -11.8, z + 5.5], [-5, -10.4, z + 5.5], 4.6, 0.4, { m: 'turDark' });
      M.box([-1, -8, z + 7.4], [2, 4.4, 0.9], 0.3, { m: 'brass', rot: [16, 0, 0], disp: '0.35*step(0.55,fract(P.y*0.8))' });
    });
    M.group('eye', () => {
      M.cyl([-1, 2.4, z + 4], [-1, 2.4, z + 7.2], 2, 0.3, { m: 'turGun' });
      bx(M, -5, 4, -0.8, 5.6, z + 6.6, z + 11.6, 0.9, { m: 'turDark', clip: [[-0.6, 0, 0.8, 3.6]] });
      bx(M, -4.6, 5.4, -0.2, 5, z + 11.2, z + 12, 0.3, { m: 'turOlive' });
      M.cyl([3.4, 2.4, z + 9.1], [5, 2.4, z + 9.1], 2.2, 0.3, { m: 'turGun' }); M.sph([4.2, 2.4, z + 9.1], 1.6, { m: 'turLensR' });
      M.cap([-10, 4, z + 4], [-13.5, 5, z + 18], 0.35, { m: 'black' }); M.cyl([-10, 4, z + 3.4], [-10.5, 4.1, z + 6], 0.95, 0.2, { m: 'turGun' }); M.sph([-13.5, 5, z + 18], 0.65, { m: 'turLensR' });
    });
    return M;
  }

  // ---------- mortar head ----------
  const MP = [-3, 0, 18], ME = 60, ML = 34, MU = [Math.cos(ME * D2R), 0, Math.sin(ME * D2R)], MZ = [MP[0] + MU[0] * ML, 0, MP[2] + MU[2] * ML];
  function mortar() {
    const M = new P25Model('tur-mortar'), at = (u, y = 0, v = 0) => [MP[0] + MU[0] * u - MU[2] * v, y, MP[2] + MU[2] * u + MU[0] * v]; // u along the bore, v above it
    M.group('deck', () => {
      M.cyl([0, 0, 12], [0, 0, 14.6], 13.6, 0.8, { m: 'turOlive' }); M.cyl([0, 0, 14.2], [0, 0, 15.2], 11.6, 0.3, { m: 'turDark' });
      M.cyl([0, 0, 12.7], [0, 0, 13.9], 13.75, 0.1, { m: 'black' }); M.cyl([0, 0, 12.7], [0, 0, 13.9], 13.85, 0.1, { m: 'hazard', disp: '0.2*step(0.5,fract(atan(P.y,P.x)*2.546+P.z*0.25))' });
      bx(M, -8, 4.5, 6.6, 9.4, 14, 27.5, 0.9, { m: 'turOlive', sym: 1, clip: [[0.88, 0, 0.47, 5.2], [-0.8, 0, 0.6, 6.4]] });           // cheeks
      bx(M, -4.6, 0.6, 9.2, 9.8, 16.4, 21, 0.3, { m: 'turDark', sym: 1 });
      M.cyl([-1.2, 6, 23.4], [-1.2, 10.8, 23.4], 2.7, 0.5, { m: 'turGun', sym: 1 }); M.cyl([-1.2, 10.4, 23.4], [-1.2, 11.4, 23.4], 1.4, 0.3, { m: 'steel', sym: 1 });
      bolt(M, [2.6, 9.3, 15.8], [0, 1, 0], 0.6, { sym: 1 }); bolt(M, [-6.6, 9.3, 15.8], [0, 1, 0], 0.6, { sym: 1 });
    });
    M.group('tube', () => {
      M.cyl(at(-3), at(6), 6.9, 1.4, { m: 'turDark' }); M.sph(at(-3), 4.6, { m: 'turGun' });
      M.cyl(at(2), at(ML - 2), 5.7, 0.4, { m: 'turGun' });
      for (const u of [9, 11.4, 13.8]) M.cyl(at(u), at(u + 1.2), 6.5, 0.3, { m: 'turDark' });                                      // cooling fins
      M.cyl(at(17), at(20.4), 7, 0.5, { m: 'turOliveL' });
      M.cyl(at(23), at(26), 5.95, 0.1, { m: 'hazard' }); M.cyl(at(24), at(25), 6.05, 0.05, { m: 'black' });
      M.cyl(at(ML - 5), at(ML), 6.9, 0.8, { m: 'turDark' }); M.cyl(at(ML - 3.4), at(ML - 2.4), 7.3, 0.3, { m: 'steel' });
      M.cyl(at(ML - 14), at(ML + 1), 4.5, 0, { sub: 1, m: 'turBore' });
    });
    M.group('rec', () => {
      M.cyl(at(4, 7.6, 3), at(16, 7.6, 3), 1.6, 0.4, { m: 'turDark', sym: 1 }); M.cyl(at(15, 7.6, 3), at(20, 7.6, 3), 0.95, 0.2, { m: 'steel', sym: 1 });
      M.box(at(18.7, 6.6, 2.4), [1.7, 2, 1.8], 0.4, { m: 'turOliveL', rot: [0, -ME, 0], sym: 1 });
      M.cap([10, 0, 15.5], [8.2, 0, 24.5], 1.7, { m: 'turDark' }); M.cap([8.4, 0, 23.5], at(16, 0, -5), 1.05, { m: 'steel' }); // elevation jack
      M.box([10.2, 0, 15.6], [2.4, 3, 1.4], 0.4, { m: 'turGun' });
    });
    M.group('mag', () => { // shell carousel behind, aiming box on the right
      bx(M, -14.5, -8.6, -6, 6, 14, 17.4, 0.7, { m: 'turOliveL' });
      for (const y of [-3.9, 0, 3.9]) { M.cyl([-11.6, y, 16], [-11.6, y, 23], 1.75, 0.3, { m: 'turDark' }); M.cyl([-11.6, y, 21], [-11.6, y, 21.8], 1.85, 0.1, { m: 'brass' }); M.cone([-11.6, y, 23], [-11.6, y, 26], 1.55, 0.5, { m: 'turTip' }); }
      bx(M, -13.6, -9.6, -5.9, 5.9, 19.4, 20.4, 0.3, { m: 'turOlive' });
      bx(M, 3, 8.6, 6.4, 11, 14.4, 20.4, 0.7, { m: 'turDark' }); bx(M, 3.8, 7.8, 10.8, 11.3, 16.6, 19.4, 0.1, { m: 'black' }); M.sph([5.8, 8.7, 20.6], 1.25, { m: 'greenL' });
      M.cyl([5.8, 8.7, 19.8], [5.8, 8.7, 20.8], 1.8, 0.2, { m: 'turGun' });
      bx(M, 3, 8, -10.6, -6.6, 14.4, 18.4, 0.6, { m: 'turOlive' }); hose(M, [[4, -10.4, 16], [-2, -12, 15.8], [-7, -9.5, 16], [-10, -6, 16.5]], 0.65);
    });
    return M;
  }

  // ---------- rocket sentry head ----------
  const RZ = 35, RP = 8; // pods pitched up 8 degrees
  function rsentry() {
    const M = new P25Model('tur-rsentry'), z = RZ;
    M.group('neck', () => {
      M.cyl([0, 0, 17], [0, 0, 20], 9, 0.7, { m: 'turDark' }); M.cone([0, 0, 19], [0, 0, 28], 6, 4.4, { m: 'turGun' });
      M.cyl([0, 0, 22.4], [0, 0, 23.4], 7.2, 0.3, { m: 'turDark' });
      bx(M, -8, 7, -5.4, 5.4, 26, 40, 1.2, { m: 'turOlive', clip: [[0.7, 0, 0.71, 8.2], [-0.7, 0, 0.71, 9.2]] });
      bx(M, -0.2, 0.2, -9, 9, 20, 50, 0, { sub: 1, m: 'black' });
      M.cyl([0, -8.4, z], [0, 8.4, z], 3.2, 0.5, { m: 'turGun' });
      haz(M, 6.4, 7.35, -4, 4, 27.4, 29.8, 'P.y+P.z', 1.3);
      bx(M, -9, -7.6, -3.6, 3.6, 28, 36, 0.3, { m: 'black', disp: '0.4*step(0.5,fract(P.z*0.55))' });
    });
    M.group('head', () => { // seeker
      M.cyl([0, 0, 39.5], [0, 0, 42], 3, 0.4, { m: 'turGun' });
      bx(M, -4.5, 4.5, -4, 4, 41.4, 47.6, 1.1, { m: 'turDark', clip: [[0.75, 0, 0.66, 4.6]] });
      M.cyl([3.4, 1.2, 44], [5.4, 1.2, 44], 2.1, 0.3, { m: 'turGun' }); M.sph([4.6, 1.2, 44], 1.55, { m: 'orange' }); M.cyl([3.4, -2.4, 43.6], [5, -2.4, 43.6], 1.05, 0.2, { m: 'glass' });
      M.cyl([-1.5, 0, 47], [-1.5, 0, 48.6], 2.2, 0.3, { m: 'turOliveL' }); M.sph([-1.5, 0, 48.7], 1.0, { m: 'orange' });
    });
    for (const s of [-1, 1]) M.frame([0, 0, z], [0, -RP, 0], () => M.group('pod' + s, () => {
      const y = s * 14.4, h = 6.6;
      bx(M, -13, 13, y - h, y + h, z - h, z + h, 1.1, { m: 'turOlive' });
      for (const x of [-6, 5]) bx(M, x, x + 1.8, y - h - 0.45, y + h + 0.45, z - h - 0.45, z + h + 0.45, 0.6, { m: 'turDark' });                 // clamp bands
      bx(M, 11.6, 14, y - h - 0.35, y + h + 0.35, z - h - 0.35, z + h + 0.35, 0.7, { m: 'turOliveL' });
      for (const b of [-3, 3]) for (const c of [-3, 3]) { M.cyl([8, y + b, z + c], [15, y + b, z + c], 2.45, 0, { sub: 1, m: 'turBore' }); }
      for (const b of [-3, 3]) for (const c of [-3, 3]) M.cone([9, y + b, z + c], [13.9, y + b, z + c], 2.05, 0.8, { m: 'turTip' });
      haz(M, -3.6, 4.4, y + (s > 0 ? h - 0.6 : -h - 0.3), y + (s > 0 ? h + 0.3 : -h + 0.6), z - 2.6, z + 1.4, 'P.x+P.z', 1.5);
    }));
    for (const s of [-1, 1]) M.frame([0, 0, z], [0, -RP, 0], () => M.group('bk' + s, () => {
      const y = s * 14.4;
      bx(M, -15.6, -12.4, y - 5.6, y + 5.6, z - 5.6, z + 5.6, 0.8, { m: 'turGun' });
      for (const b of [-2.7, 2.7]) for (const c of [-2.7, 2.7]) M.cyl([-17, y + b, z + c], [-14.6, y + b, z + c], 2, 0, { sub: 1, m: 'turBore' });
      bx(M, -11.4, -7.6, y - 3.4, y + 3.4, z + 6.2, z + 7.4, 0.4, { m: 'turDark' }); bx(M, 0.5, 3.6, y - 4.6, y - 3.4, z + 6, z + 6.7, 0.05, { m: 'white' }); bx(M, 0.5, 3.6, y - 2.6, y - 1.9, z + 6, z + 6.7, 0.05, { m: 'white' });
      bx(M, -4, -1, y - 0.5, y + 0.5, z + 6.4, z + 8, 0.35, { m: 'steel' });
      for (const x of [9.4, -4]) for (const q of [-1, 1]) bolt(M, [x, y + q * 5, z + 6.5], [0, 0, 1], 0.55);
      M.cap([-8, y * 0.62, z + 2], [-3, s * 4.5, z + 3.5], 0.7, { m: 'turRub' });
    }));
    return M;
  }

  // ---------- emplacement bases ----------
  function nest(at) {
    const M = new P25Model(at ? 'tur-atbase' : 'tur-hmgbase'), R = at ? 28 : 26, span = at ? 1.12 : 1.38, nb = at ? 9 : 8, rr = R + 11.5, rng = i => { const v = Math.sin(i * 127.1 + 3.3) * 43758.5; return v - Math.floor(v); };
    for (let row = 0; row < 2; row++) for (let i = 0; i < nb - row; i++) { const a = -span + 2 * span * (i + 0.5 + row * 0.5) / nb, q = row * 20 + i, r2 = rr + (rng(q) - 0.5) * 1.6;
      M.group('bag' + (row * 3 + Math.floor(i / 3)), () => { const rot = [(rng(q + 5) - 0.5) * 10, (rng(q + 9) - 0.5) * 8, a / D2R + 90 + (rng(q + 2) - 0.5) * 12], c = pol(r2, a, row ? 11.6 : 4.2), m = (i + row) % 2 ? 'turSand' : 'turSand2';
        M.box(c, [row ? 7.6 : 8.2, 5, row ? 3.7 : 4.4], 3.4, { m, rot, disp: '(fbm(P*0.45)-0.45)*1.1' });
        const u = pol(1, a + Math.PI / 2, 0), sd = rng(q + 7) > 0.5 ? 1 : -1; M.ell([c[0] + u[0] * 7.6 * sd, c[1] + u[1] * 7.6 * sd, c[2]], [1.5, 2.6, 1.8], { m, rot, k: 0.8 }); }); } // tied end
    M.group('earth', () => { for (const a of [-1, -0.35, 0.35, 1]) M.ell([...pol(rr + 1, a * span, -0.4).slice(0, 2), -0.4], [11, 11, 1.6], { m: 'turDirt', disp: '(fbm(P*0.4)-0.45)*2.2' }); });
    const legs = at ? [0.72, -0.72, 2.42, -2.42] : [0, 2.2, -2.2], lr = at ? 34 : 27;
    for (const a of legs) M.frame([0, 0, 0], [0, 0, a / D2R], () => M.group('l' + a, () => {
      const front = Math.abs(a) < 1, L = front && at ? 26 : lr;
      if (!front) scuff(M, L, 0, 8);
      M.box([(6 + L) / 2, 0, 5.8], [(L - 6) / 2 + 0.6, at ? 3 : 2.4, 2], 0.7, { m: 'turOlive', rot: [0, 8, 0] });
      M.box([(6 + L) / 2, 0, 7.4], [(L - 6) / 2 - 3, 0.9, 0.7], 0.3, { m: 'turDark', rot: [0, 8, 0] });
      M.cyl([L, 0, 0], [L, 0, 2.2], at ? 5 : 4.2, 0.6, { m: 'turGun' });
      M.cyl([L, 0, 1.6], [L, 0, 8.6], 1.4, 0.3, { m: 'steel' }); M.cyl([L, 0, 8], [L, 0, 9.4], 2.3, 0.4, { m: 'hazard' });        // spike
      M.cap([6, 0, 14], [L * 0.6, 0, 8], 1.1, { m: 'turDark' });
    }));
    M.group('ped', () => {
      const r = at ? 13 : 11; oct(M, r, 1.4, 6.4, 0.9, { m: 'turDark' }); oct(M, r - 2.4, 6, 9, 0.6, { m: 'turOlive' });
      for (let i = 0; i < 8; i++) bolt(M, pol(r - 1.6, (i + 0.5) / 8 * TAU, 6.3), [0, 0, 1], 0.65);
      M.cyl([0, 0, 8.6], [0, 0, at ? 20 : 21], at ? 6.2 : 4.6, 0.6, { m: 'turGun' }); M.cyl([0, 0, 12], [0, 0, 13.2], at ? 7 : 5.4, 0.3, { m: 'steel' });
      M.cyl([0, 0, at ? 18 : 18.6], [0, 0, 21.6], at ? 8.4 : 6.6, 0.6, { m: 'turDark' });
    });
    if (at) M.group('box', () => M.frame([-14, 27, 0], [0, 0, 24], () => { // spare ammunition beside the right trail
      bx(M, -23, -8, 22, 31, 0.2, 8, 0.8, { m: 'turOliveL' }); bx(M, -23.4, -7.6, 21.6, 31.4, 5.6, 6.6, 0.3, { m: 'turDark' }); bx(M, -17.5, -13.5, 31, 31.8, 3, 4.6, 0.3, { m: 'steel' }); haz(M, -22.6, -19.6, 30.6, 31.3, 0.8, 5, 'P.x+P.z', 1.2); }));
    else M.group('can', () => M.frame([-3, 24, 0], [0, 0, -14], () => { for (const x of [-10, -3]) { bx(M, x, x + 5.6, 19.5, 28.5, 0.2, 9, 0.7, { m: 'turOliveL' }); bx(M, x - 0.2, x + 5.8, 19.3, 28.7, 7, 8, 0.25, { m: 'turDark' }); bx(M, x + 2.2, x + 3.4, 21.5, 26.5, 8.6, 10.2, 0.4, { m: 'steel' }); } }));
    return M;
  }
  /* curved gun shield of three plates, sight gap at y = -w..w */
  function gshield(M, x, W, z0, z1, gap) {
    M.group('sh', () => {
      bx(M, x + 2, x + 4.2, -W * 0.5, W * 0.5, z0, z1 - 1.5, 0.5, { m: 'turOlive' });
      bx(M, x, x + 9, -gap, gap, z0 + 6, z1 - 5, 0.8, { sub: 1, m: 'turDark' });                                              // gun port
      M.box([x + 0.2, W * 0.74, (z0 + z1) / 2], [1.1, W * 0.29, (z1 - z0) / 2], 0.5, { m: 'turOlive', rot: [0, 0, 24], sym: 1, clip: [[0, 0.6, 0.8, (z1 - z0) / 2 * 0.8 + W * 0.05], [0, 0.6, -0.8, (z1 - z0) / 2 * 0.8 + W * 0.05]] }); // swept wings
      M.box([x + 1.6, W * 0.74 + 0.4, (z0 + z1) / 2], [0.5, W * 0.2, (z1 - z0) / 2 - 4], 0.3, { m: 'turOliveL', rot: [0, 0, 24], sym: 1 });   // applique
      M.cyl([x + 3.6, W * 0.49, z0 + 1], [x + 3.6, W * 0.49, z1 - 2.6], 0.9, 0.2, { m: 'turGun', sym: 1 });
      M.cap([x + 1, W * 0.45, z0 + 5], [x - 7, W * 0.2, z0 + 9], 0.8, { m: 'turDark', sym: 1 });
      M.cap([x + 1, W * 0.45, z1 - 6], [x - 6, W * 0.2, z0 + 13], 0.8, { m: 'turDark', sym: 1 });
    });
    M.group('shd', () => {
      haz(M, x + 3.6, x + 4.6, -W * 0.44, W * 0.44, z0 + 0.8, z0 + 4, 'P.y+P.z', 1.9);
      for (const z of [z0 + 7, z1 - 4]) bolt(M, [x + 4.1, W * 0.4, z], [1, 0, 0], 0.7, { sym: 1 });
    });
  }
  // ---------- Holdfast HMG ----------
  const HZ = 35;
  function hmg() {
    const M = new P25Model('tur-hmg'), z = HZ;
    gshield(M, 8.5, 24, 22, 50, 6); // first: its gun port is a carve and would cut the barrel
    M.group('cradle', () => {
      M.cyl([0, 0, 21], [0, 0, 25], 5.4, 0.5, { m: 'turGun' }); bx(M, -6, 7, -6.6, 6.6, 24, 27, 0.7, { m: 'turOlive' });
      bx(M, -4, 4, 5.6, 7.4, 25, z + 2, 0.6, { m: 'turOlive', sym: 1, clip: [[0.85, 0, 0.5, 4.6], [-0.85, 0, 0.5, 4.6]] }); M.cyl([0, 5, z - 0.5], [0, 8.4, z - 0.5], 1.9, 0.3, { m: 'steel', sym: 1 });
      M.cap([-5, 0, 26], [-12, 0, z - 5], 1.2, { m: 'turDark' });
    });
    M.group('rec', () => {
      bx(M, -17, 13, -5, 5, z - 5, z + 4.6, 0.9, { m: 'turDark', clip: [[-0.6, 0, 0.8, 11]] });
      bx(M, -15, -7, -9, 9, z + 0.6, z + 1, 0, { sub: 1, m: 'black' }); bx(M, 1, 1.4, -9, 9, z - 9, z + 9, 0, { sub: 1, m: 'black' });
      bx(M, -9, 3, -4, 4, z + 4, z + 6, 0.6, { m: 'turGun' }); bx(M, -5, 0, 4.7, 5.4, z - 1.4, z + 1.8, 0.2, { m: 'black' });
      bx(M, 4, 12, -5.3, 5.3, z - 3, z + 2.6, 0.3, { m: 'turGun', disp: '0.45*step(0.5,fract(P.x*0.6))' });
      bx(M, -19, -16.6, -4.2, 4.2, z - 3.4, z + 2, 0.6, { m: 'turGun' });
      M.cap([-18, 5, z - 1.5], [-21.5, 5.6, z - 1.5], 1, { m: 'turGun', sym: 1 }); M.cap([-21.5, 5.6, z - 4], [-21.5, 5.6, z + 2.4], 1.5, { m: 'turRub', sym: 1 }); // spade grips
      bx(M, -20.6, -19.2, -3.2, 3.2, z - 1.8, z - 0.4, 0.3, { m: 'red' });
      M.cyl([-2, 0, z + 5.6], [-2, 0, z + 8.6], 0.8, 0.1, { m: 'turGun' }); bx(M, -6, 3, -1.6, 1.6, z + 8, z + 10.8, 0.5, { m: 'turGun' }); M.cyl([2.8, 0, z + 9.4], [3.5, 0, z + 9.4], 1.1, 0.1, { m: 'cyan' });
    });
    M.group('brl', () => {
      M.cyl([13, 0, z], [16.5, 0, z], 5.2, 0.6, { m: 'turGun' });
      M.cyl([16, 0, z], [45, 0, z], 4.3, 0.4, { m: 'turGun' });
      M.cyl([18, 0, z], [43, 0, z], 4.45, 0.1, { m: 'turBore', disp: '0.35-0.5*step(0.62,fract(P.x*0.2))*step(0.3,abs(sin(atan(P.z-35.0,P.y)*3.0)))' }); // jacket slots
      M.cyl([24, 0, z], [25.6, 0, z], 4.9, 0.3, { m: 'turDark' }); M.cyl([34, 0, z], [35.6, 0, z], 4.9, 0.3, { m: 'turDark' }); M.cyl([43.6, 0, z], [46.4, 0, z], 4.8, 0.5, { m: 'turDark' });
      M.cyl([46, 0, z], [56, 0, z], 2.2, 0.2, { m: 'turGun' }); M.cyl([55.4, 0, z], [62, 0, z], 3.3, 0.5, { m: 'steel' });
      for (const x of [57, 59.4]) bx(M, x, x + 1.1, -5, 5, z - 1.2, z + 1.2, 0, { sub: 1, m: 'turBore' }); M.cyl([59, 0, z], [63, 0, z], 1.5, 0, { sub: 1, m: 'turBore' });
      M.cyl([16, 0, z - 6], [30, 0, z - 6], 1.5, 0.4, { m: 'turDark' }); M.cyl([29, 0, z - 6], [36, 0, z - 5.4], 0.9, 0.2, { m: 'steel' });
    });
    M.group('ammo', () => { // big belt box on the gun's right, belt arching in
      bx(M, -11, 4, 9.4, 18.4, z - 13, z - 1, 0.9, { m: 'turOliveL' }); bx(M, -11.4, 4.4, 9, 18.8, z - 3.4, z - 2.4, 0.3, { m: 'turDark' }); haz(M, -10, -6.4, 18, 18.7, z - 11.6, z - 5, 'P.x+P.z', 1.4);
      bx(M, -2, 2, 18.2, 18.8, z - 10, z - 6, 0.2, { m: 'white' }); bx(M, -6, 0, 6, 11, z - 12, z - 9.6, 0.4, { m: 'turDark' });
      M.chain([[-3, 13, z - 2], [-3, 12.2, z + 1.8], [-3, 9, z + 3.2], [-3, 5, z + 1]], [1.9, 1.9, 1.9, 1.9], { m: 'brass', disp: '0.4*step(0.5,fract((P.y-P.z)*0.55))+0.4*step(1.2,abs(P.x+3.0))' });
    });
    return M;
  }
  // ---------- Anchor Cannon ----------
  const AZ = 36;
  function atgun() {
    const M = new P25Model('tur-atgun'), z = AZ;
    gshield(M, 7.5, 31, 21, 54, 11); // first, as above
    M.group('cradle', () => {
      M.cyl([0, 0, 20.6], [0, 0, 25], 8, 0.6, { m: 'turGun' }); bx(M, -11, 10, -9.6, 9.6, 23.6, 27, 0.8, { m: 'turOlive' });
      bx(M, -6, 6, 8.4, 11, 25, z + 4, 0.8, { m: 'turOlive', sym: 1, clip: [[0.85, 0, 0.5, 6.6], [-0.85, 0, 0.5, 6.6]] }); M.cyl([0, 8, z], [0, 12.2, z], 2.9, 0.5, { m: 'turGun', sym: 1 }); M.cyl([0, 12, z], [0, 12.8, z], 1.5, 0.2, { m: 'steel', sym: 1 });
    });
    M.group('breech', () => {
      bx(M, -21, 8, -7.6, 7.6, z - 6.6, z + 6.6, 1.2, { m: 'turDark', clip: [[0, 0.7, 0.71, 8.8], [0, -0.7, 0.71, 8.8]] });
      bx(M, -9, -8.5, -9, 9, z - 9, z + 9, 0, { sub: 1, m: 'black' });
      bx(M, -27, -20, -6, 6, z - 5.6, z + 5.4, 1, { m: 'turGun' }); bx(M, -25.4, -22, -4, 9, z - 3.6, z + 3.6, 0.4, { m: 'steel' });         // sliding wedge
      M.cyl([-28, 0, z], [-26, 0, z], 3, 0, { sub: 1, m: 'turBore' });
      M.cap([-23, 7.4, z], [-27, 10.4, z + 5], 0.9, { m: 'steel' }); M.sph([-27, 10.4, z + 5], 1.7, { m: 'red' });
      bx(M, -18, -11, -3, 3, z + 6, z + 7.6, 0.5, { m: 'turOlive' }); for (const x of [-18.6, -3, 5]) bolt(M, [x, 7.5, z + 1.5], [0, 1, 0], 0.8, { sym: 1 });
      M.cap([-20, 8.4, z - 5], [-28, 9.4, z - 5], 1.0, { m: 'turGun', sym: 1 }); M.cap([-28, 9.4, z - 8], [-28, 9.4, z - 1.5], 1.5, { m: 'turRub', sym: 1 }); // handles
    });
    M.group('brl', () => {
      M.cyl([8, 0, z], [16, 0, z], 7, 0.8, { m: 'turDark' }); M.cyl([15, 0, z], [42, 0, z], 5.6, 0.5, { m: 'turOlive' });
      M.cyl([41, 0, z], [44, 0, z], 6.2, 0.5, { m: 'turGun' }); M.cyl([43, 0, z], [68, 0, z], 4.2, 0.3, { m: 'turGun' });
      M.cyl([26, 0, z], [28, 0, z], 5.9, 0.2, { m: 'hazard' }); M.cyl([30, 0, z], [32, 0, z], 5.9, 0.2, { m: 'hazard' }); M.cyl([55, 0, z], [56.6, 0, z], 4.8, 0.3, { m: 'turDark' });
      bx(M, 66, 80, -7, 7, z - 5.2, z + 5.2, 1.3, { m: 'turDark', clip: [[-0.7, 0.7, 0, 7.6], [-0.7, -0.7, 0, 7.6]] });
      for (const x of [69.4, 74.4]) bx(M, x, x + 2.6, -9, 9, z - 3.2, z + 3.2, 0.5, { sub: 1, m: 'turBore' });
      M.cyl([66, 0, z], [82, 0, z], 2.9, 0, { sub: 1, m: 'turBore' });
    });
    M.group('buf', () => {
      M.cyl([2, 9.2, z - 1], [30, 9.2, z - 1], 2.4, 0.5, { m: 'turGun', sym: 1 }); M.cyl([29, 9.2, z - 1], [41, 9.2, z - 1], 1.4, 0.2, { m: 'steel', sym: 1 });
      bx(M, 39.6, 43.4, -11, 11, z - 3, z + 1.6, 0.6, { m: 'turDark' });
      M.cyl([-9, -9, z + 9], [6, -9, z + 9], 2.3, 0.5, { m: 'turGun' }); M.cyl([5.6, -9, z + 9], [7.4, -9, z + 9], 2.9, 0.3, { m: 'turDark' }); M.sph([6.4, -9, z + 9], 2, { m: 'cyan' }); bx(M, -4, 0, -9.6, -7, z + 1, z + 7.4, 0.4, { m: 'turGun' }); // sight
      M.cyl([-9.6, -9, z + 9], [-12, -9, z + 9], 1.7, 0.4, { m: 'turRub' });
    });
    M.group('rack', () => { // ready rounds on the right
      bx(M, -21, 1, 13, 21, z - 13, z - 9.6, 0.7, { m: 'turOliveL' }); bx(M, -21, 1, 12.6, 14, z - 12, z - 2, 0.5, { m: 'turOlive' }); bx(M, -8, -4, 7, 14, z - 12, z - 10, 0.4, { m: 'turDark' });
    });
    M.group('shells', () => { for (let i = 0; i < 5; i++) { const x = -18.4 + i * 4.2; M.cyl([x, 17.3, z - 10], [x, 17.3, z - 0.4], 1.8, 0.2, { m: 'brass' }); M.cone([x, 17.3, z - 0.4], [x, 17.3, z + 4.6], 1.5, 0.35, { m: i % 2 ? 'turTip' : 'turDark' }); }
      bx(M, -21, 1, 15.4, 19.2, z - 5.6, z - 4.4, 0.2, { m: 'turDark' }); });
    return M;
  }
  /* the gunner's saddle: turns with the gun, drawn under the soldier (he stands astride it at x = -seat) */
  function saddle(L) {
    const M = new P25Model('tur-seat'); M.group('s', () => {
      M.cyl([0, 0, 9.4], [0, 0, 11.4], 7.2, 0.4, { m: 'turDark' }); M.box([-L / 2, 0, 9.6], [L / 2 - 2, 1.5, 1.2], 0.5, { m: 'turOlive' });
      M.cyl([-L + 2, 0, 9], [-L + 2, 0, 17], 1.4, 0.2, { m: 'steel' }); M.cyl([-L + 2, 0, 9], [-L + 2, 0, 12.6], 2.1, 0.3, { m: 'turGun' });
      M.box([-L, 0, 18.4], [5.4, 4.6, 1.7], 1.4, { m: 'turRub' }); M.box([-L - 4.4, 0, 20.4], [1.4, 4.8, 3], 1.1, { m: 'turRub', rot: [0, -14, 0] }); M.box([-L, 0, 16.6], [4.6, 3.8, 0.6], 0.3, { m: 'turGun' });
      M.box([-L + 6, 0, 3.4], [3.4, 8.6, 0.8], 0.4, { m: 'turGun', disp: '0.25*step(0.5,fract(P.y*0.5))*step(4.0,P.z)' }); M.cap([-L + 6, 0, 3.6], [-L + 7, 0, 9], 1.1, { m: 'turDark' }); // footboard
    }); return M;
  }

  // ---------- Breakwater wall: panel (34 long, the enemy side is -y) and end post ----------
  function wall(dmg) {
    const M = new P25Model('tur-wall' + dmg), H = 34, hx = 17;
    const gouge = (c, r, s) => M.ell(c, r, { sub: 1, m: 'turConcIn', disp: `(fbm(P*0.5+${s.toFixed(1)})-0.45)*3.2` });
    M.group('body', () => {
      M.box([0, 0, H / 2 - 1], [hx - 0.25, 8, H / 2 - 1], 0.9, { m: 'turConc', clip: [[0, 0.985, 0.17, 4.6], [0, -0.985, 0.17, 4.6]] });  // tapered slab
      for (const x of [-8.5, 8.5]) for (const s of [-1, 1]) M.box([x, s * 6.4, 17], [5.4, 1.2, 8], 0.8, { sub: 1, m: 'turConc', tint: 0.86, rot: [s * 9.8, 0, 0] }); // cast recesses
      if (dmg > 0) { gouge([13, -3, 33], [8, 9, 6], 1); gouge([-7, -7.6, 15], [5.5, 3, 5], 3); gouge([4, 7.4, 20], [4.5, 2.6, 5], 6); gouge([-15, 6, 5], [5, 4, 5], 8);
        for (const [a, b] of [[[-9, 15], [-2, 25]], [[-2, 25], [-4, 32]], [[6, 21], [11, 9]], [[11, 9], [9, 3]]]) for (const s of [-1, 1]) M.box([(a[0] + b[0]) / 2, s * (8.6 - (a[1] + b[1]) / 2 * 0.17), (a[1] + b[1]) / 2], [Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, 2.2, 0.32], 0.1, { sub: 1, m: 'turBore', rot: [0, -Math.atan2(b[1] - a[1], b[0] - a[0]) / D2R, 0], disp: '(vnoise(P*1.3)-0.5)*0.5' }); }
      if (dmg > 1) { gouge([-9, 0, 35], [9.5, 12, 11], 11); gouge([7, -7, 13], [7, 4.4, 7], 14); gouge([-3, 7.5, 9], [6, 3.2, 5], 17); gouge([16, 0, 20], [4, 9, 7], 20); }
    });
    if (dmg > 0) M.group('bar', () => { // reinforcement shows where the concrete is gone
      for (const [x, dx] of [[11, 1.2], [14.6, -0.6]]) for (const y of [-2, 2]) M.chain([[x, y, 24], [x, y, 32], [x + dx, y * 1.4, 35.5]], [0.5, 0.5, 0.45], { m: 'turRust' });
      if (dmg > 1) { for (const [x, dx, h] of [[-14, -1, 34], [-10, 0.8, 37], [-6, 2, 33.5], [-2.4, -0.6, 35]]) for (const y of [-2, 2]) M.chain([[x, y, 18], [x, y, 28], [x + dx, y * 1.6, h]], [0.5, 0.5, 0.45], { m: 'turRust' }); M.cap([-16, 0, 27], [0, 0, 28.4], 0.45, { m: 'turRust' }); } });
    M.group('foot', () => {
      bx(M, -hx + 0.2, hx - 0.2, -9.6, 9.6, 0, 3.2, 0.7, { m: 'turDark' });
      for (const x of [-11, 11]) { bx(M, x - 2.2, x + 2.2, -11.4, 11.4, 0, 2, 0.5, { m: 'turGun' }); for (const s of [-1, 1]) M.cyl([x, s * 10, 0], [x, s * 10, 4.2], 1.1, 0.3, { m: 'steel' }); }
      M.ell([0, -9, -0.6], [18, 5, 2.2], { m: 'turDirt', disp: '(fbm(P*0.5)-0.45)*2.0' }); M.ell([2, 9, -0.6], [15, 4.6, 2], { m: 'turDirt', disp: '(fbm(P*0.5+5.0)-0.45)*2.0' });
    });
    const cl = dmg > 1 ? [[-1, 0, 0, -1]] : null, c2 = dmg > 1 ? [[-1, 0, 0, -12]] : null;
    M.group('cap', () => { // steel cap rail with hazard edge, side frames, lifting eyes
      const x1 = dmg > 0 ? 7 : hx - 0.25, x0 = dmg > 1 ? 0.5 : -hx + 0.25, w = 4.1;
      bx(M, x0, x1, -w, w, H - 3, H, 0.6, { m: 'turOlive', ...(dmg > 1 ? { rot: [0, 6, 0] } : {}) });
      if (dmg < 2) { haz(M, x0 + 0.6, x1 - 0.6, -w - 0.35, w + 0.35, H - 2.5, H - 0.7, 'P.x+P.z+P.y', 2.1); M.tor([-8, 0, H + 0.6], 1.7, 0.55, { m: 'steel', rot: [90, 0, 0] }); }
      else { haz(M, x0 + 0.6, x1 - 0.6, -w - 0.35, w + 0.35, H - 2.5, H - 0.7, 'P.x+P.z+P.y', 2.1, { rot: [0, 6, 0] }); }
      if (!dmg) M.tor([8, 0, H + 0.6], 1.7, 0.55, { m: 'steel', rot: [90, 0, 0] });
      for (const x of [-hx + 1.3, hx - 1.3]) { const top = (dmg > 0 && x > 0) ? 23 : (dmg > 1 ? 21 : 31); for (const s of [-1, 1]) M.box([x, s * (8.35 - top * 0.085), top / 2 + 1], [1.05, 0.7, top / 2 - 0.5], 0.3, { m: 'turOlive', rot: [s * 9.8, 0, 0] }); }
    });
    M.group('fit', () => { // applique plate and marking on each face
      if (dmg < 2) M.box([8.5, -7.15, 15], [4.6, 0.8, 6.4], 0.5, { m: dmg ? 'turDark' : 'turOliveL', rot: dmg ? [-9.8, 9, 0] : [-9.8, 0, 0] });
      M.box([-8.5, 6.7, 17.5], [4.4, 0.8, 5.4], 0.5, { m: 'turOliveL', rot: [9.8, dmg ? -7 : 0, 0] });
      for (const x of [-11.8, -5.2]) for (const q of [13.6, 21.4]) bolt(M, [x, 8.35 - q * 0.075, q], [0, 1, 0.17], 0.6);
      if (dmg < 2) for (const x of [5.2, 11.8]) for (const q of [10.4, 19.6]) bolt(M, [x, -8.9 + q * 0.09, q], [0, -1, 0.17], 0.6);
    });
    if (dmg > 0) M.group('rub', () => { const n = dmg > 1 ? 9 : 4; for (let i = 0; i < n; i++) { const a = i * 2.4, s = 1 + (i * 7 % 5) * 0.4 + dmg * 0.3; M.box([Math.cos(a) * 14, (i % 2 ? 1 : -1) * (11 + (i * 3 % 4)), s * 0.6], [s * 1.3, s, s * 0.9], 0.3, { m: i % 3 ? 'turConc' : 'turConcIn', rot: [i * 37, i * 53, i * 71], disp: '(vnoise(P*0.8)-0.5)*0.9' }); } });
    return M;
  }
  function post(dmg) {
    const M = new P25Model('tur-wpost' + dmg), H = 38; M.group('p', () => {
      scuff(M, 0, 0, 10, 1.5);
      bx(M, -6.6, 6.6, -9, 9, 0, 3.6, 0.8, { m: 'turDark' }); for (const y of [-7, 7]) bolt(M, [4.6, y, 3.5], [0, 0, 1], 0.9), bolt(M, [-4.6, y, 3.5], [0, 0, 1], 0.9);
      M.box([0, 0, H / 2], [4.8, 5.8, H / 2 - 1], 1.2, { m: 'turOlive' }); 
      for (const s of [-1, 1]) { M.box([s * 4.7, 0, 18], [0.7, 3, 11], 0.4, { sub: 1, m: 'turDark' }); M.cyl([s * 4.2, 0, 8], [s * 4.2, 0, 28], 1.1, 0.2, { m: 'steel' }); }
      bx(M, -3, 3, 5.4, 6.5, 8, 20, 0.4, { m: 'turOliveL', sym: 1 }); bx(M, -2, 2, 6.2, 6.8, 10, 14, 0.1, { m: 'black', sym: 1, disp: '0.4*step(0.5,fract(P.z*0.7))' });
      haz(M, -5.1, 5.1, -6.1, 6.1, 26, 31, 'P.x+P.y+P.z', 1.8); bx(M, -5.6, 5.6, -6.6, 6.6, H - 4, H - 1, 0.8, { m: 'turDark' });
      M.cyl([0, 0, H - 1.6], [0, 0, H + 0.6], 3.4, 0.4, { m: 'turGun' }); M.cyl([0, 0, H], [0, 0, H + 3], 2.2, 0.8, { m: dmg ? 'redL' : 'greenL' }); M.cyl([0, 0, H + 2.6], [0, 0, H + 3.8], 2.6, 0.3, { m: 'turGun' });
      for (const a of [0.8, 2.4, 3.9, 5.5]) M.cap(pol(2.6, a, H), pol(2.6, a, H + 3), 0.35, { m: 'turGun' });
    }); return M;
  }

  // ---------- Stormrod pylon ----------
  const TZ = 68;
  function stormrod(lit) {
    const M = new P25Model('tur-stormrod' + lit), glow = lit ? 'turOrbL' : 'turOffL';
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU; M.frame([0, 0, 0], [0, 0, a / D2R], () => M.group('l' + i, () => {
      scuff(M, 21, 0, 7.4);
      M.box([13, 0, 7], [8.8, 2.4, 1.9], 0.7, { m: 'turOlive', rot: [0, 27, 0] }); band(M, a, [13.4, 0, 8.1], [2.2, 2.2, 1.1], 27);
      M.cyl([21, 0, 0], [21, 0, 2.2], 4.5, 0.6, { m: 'turGun' }); M.cyl([21, 0, 1.8], [21, 0, 6], 1.4, 0.3, { m: 'steel' });
      M.cap([7, 0, 19], [16, 0, 6.6], 0.9, { m: 'steel' });
      M.cap([8.4, 0, 15], [7.4, 0, 45], 0.75, { m: 'turGun' });                                                     // cage uprights
    })); }
    M.group('base', () => {
      oct(M, 10.6, 2, 13, 1, { m: 'turOlive' }); oct(M, 11.4, 5.4, 6.8, 0.3, { m: 'turDark' }); oct(M, 8.8, 12.6, 16, 0.7, { m: 'turDark' });
      bx(M, -4, 4, 9.2, 12, 3, 12, 0.7, { m: 'turOliveL' }); bx(M, -2.8, 2.8, 11.8, 12.3, 4.2, 7.8, 0.15, { m: 'black', disp: '0.35*step(0.5,fract(P.z*0.7))' });
      M.sph([-2, 12, 10], 0.75, { m: lit ? 'cyan' : 'amber' }); M.sph([1.2, 12, 10], 0.75, { m: 'redL' });
      for (let i = 0; i < 4; i++) M.cyl(pol(7.4, i / 4 * TAU, 15), pol(7.4, i / 4 * TAU, 17.4), 1.2, 0.3, { m: glow });
      hose(M, [[4, 11, 8], [9, 12, 4], [12, 7, 2], [9, 3, 6]], 0.8); hose(M, [[-9, 5, 8], [-13, 8, 3], [-10, 12, 1.4], [-4, 11.6, 4]], 0.8);
    });
    M.group('coil', () => {
      M.cyl([0, 0, 15], [0, 0, 42], 3.6, 0.3, { m: 'turGun' });
      M.cyl([0, 0, 18], [0, 0, 41], 5.9, 0.5, { m: lit ? 'turCoilL' : 'turCoil', disp: '0.2*sin(P.z*3.4)' });   // primary winding
      for (const z of [17, 28.6, 40.6]) M.cyl([0, 0, z], [0, 0, z + 1.5], 6.9, 0.4, { m: 'turDark' });
      M.tor([0, 0, 24], 8.4, 0.5, { m: 'steel' }); M.tor([0, 0, 35.4], 8, 0.5, { m: 'steel' });
      M.cone([0, 0, 43.4], [0, 0, 45.6], 8.6, 6.2, { m: 'turOlive', clip: [[0, 0, 1, 46.6], [0, 0, -1, -43.2]] }); for (let i = 0; i < 6; i++) bolt(M, pol(6, (i + 0.5) / 6 * TAU, 46.4), [0, 0, 1], 0.6);
    });
    M.group('ins', () => { // insulator stack: glazed sheds, wide to narrow
      M.cyl([0, 0, 42], [0, 0, TZ - 2], 2.4, 0.3, { m: 'turCer' });
      for (let i = 0; i < 5; i++) M.ell([0, 0, 48.6 + i * 3.2], [5.6 - i * 0.35, 5.6 - i * 0.35, 1.5], { m: 'turCer', clip: [[0, 0, -1, 0.5]] });
    });
    M.group('top', () => { // discharge terminal: a domed toroid with a copper corona ring, an orb and three arc horns
      M.cyl([0, 0, TZ - 4.4], [0, 0, TZ - 1.6], 4.2, 0.5, { m: 'turGun' });
      M.tor([0, 0, TZ], 6.8, 2.7, { m: 'steel' }); M.ell([0, 0, TZ + 1], [6.8, 6.8, 3], { m: 'turDark' });
      M.tor([0, 0, TZ - 0.4], 10.6, 0.5, { m: lit ? 'turOrbL' : 'turCoil' }); for (let i = 0; i < 3; i++) M.cap(pol(8.6, i / 3 * TAU + 0.5, TZ - 0.6), pol(10.6, i / 3 * TAU + 0.5, TZ - 0.4), 0.55, { m: 'turGun' });
      M.cyl([0, 0, TZ + 3], [0, 0, TZ + 6.6], 1.7, 0.3, { m: 'turCoil' }); M.cyl([0, 0, TZ + 3.4], [0, 0, TZ + 4.4], 2.9, 0.3, { m: 'turCer' }); M.sph([0, 0, TZ + 9.4], 3.7, { m: lit ? 'turOrbL' : 'turOrb' }); M.tor([0, 0, TZ + 9.4], 3.75, 0.45, { m: 'turGun' });
      for (let i = 0; i < 3; i++) { const a = -TAU / 4 + i / 3 * TAU; M.chain([pol(6.8, a, TZ + 2), pol(9, a, TZ + 7), pol(7.4, a, TZ + 13)], [1.1, 0.85, 0.4], { m: 'turCoil' }); if (lit) M.sph(pol(7.4, a, TZ + 13.2), 0.8, { m: 'turOrbL' }); }
    });
    return M;
  }

  // ---------- shield dome emitter ----------
  function emitter() {
    const M = new P25Model('tur-emitter');
    for (let i = 0; i < 3; i++) { const a = TAU / 4 + i / 3 * TAU; M.frame([0, 0, 0], [0, 0, a / D2R], () => M.group('l' + i, () => {
      scuff(M, 13.5, 0, 4.8, 1); M.box([9.4, 0, 4], [5, 1.5, 1.2], 0.5, { m: 'turOlive', rot: [0, 28, 0] }); M.cyl([13.5, 0, 0], [13.5, 0, 1.6], 2.7, 0.4, { m: 'turGun' }); bolt(M, [13.5, 0, 1.5], [0, 0, 1], 0.9);
      M.chain([[5.2, 0, 10], [7.4, 0, 14], [5.4, 0, 19.4]], [1.1, 0.95, 0.5], { m: 'turDark' }); M.sph([5.3, 0, 19.8], 0.75, { m: 'cyan' }); })); }        // field prongs
    M.group('b', () => {
      M.cyl([0, 0, 1], [0, 0, 8], 6.4, 0.8, { m: 'turDark' }); M.cyl([0, 0, 3], [0, 0, 5], 6.55, 0.1, { m: 'black' }); M.cyl([0, 0, 3], [0, 0, 5], 6.65, 0.1, { m: 'hazard', disp: '0.2*step(0.5,fract(atan(P.y,P.x)*1.592+P.z*0.25))' });
      M.cyl([0, 0, 7.6], [0, 0, 10.4], 5.2, 0.5, { m: 'turGun', disp: '0.35*step(0.5,fract(atan(P.y,P.x)*2.546))' }); M.cyl([0, 0, 10], [0, 0, 11.6], 4.4, 0.4, { m: 'steel' });
      M.cone([0, 0, 11], [0, 0, 14.5], 2.4, 3, { m: 'turOrbL' }); M.cone([0, 0, 14.5], [0, 0, 21], 3, 0.4, { m: 'turOrbL', clip: [0, 1, 2, 3, 4].map(i => [Math.cos(i * TAU / 5 + 0.3) * 0.94, Math.sin(i * TAU / 5 + 0.3) * 0.94, 0.34, 7.6]) });
      M.tor([0, 0, 13.4], 4.4, 0.55, { m: 'copper' });
      hose(M, [[-5, 3, 5], [-9, 6, 1.6], [-6, 10, 0.9], [-2, 13, 0.8]], 0.65);
    });
    return M;
  }

  const R = v => v.map(n => +n.toFixed(2)), dust = 0.22;
  /* the core writes normals at q 0.92 (more than half of this set): these smooth painted plates hold up at 0.8, colour at 0.85 */
  const emit0 = window.__emit; let slim = false;
  const emit = async (f, url) => { const q = !slim || !/^tur-/.test(f) || /-[hgts]\.webp$/.test(f) ? 0 : /-n\.webp$/.test(f) ? 0.8 : 0.85; if (!q) return emit0(f, url);
    const im = new Image(); im.src = url; await im.decode(); const c = p25canvas(im.width, im.height); c.getContext('2d').drawImage(im, 0, 0); return emit0(f, c.toDataURL('image/webp', q)); };
  P25SETS.turret = o => {
    slim = true; window.__emit = emit;
    const n32 = +(o.n || 32), n16 = Math.min(16, +(o.n || 16)), one = {}, memo = (k, f) => one[k] || (one[k] = f());
    const turn = (name, f, n, ppu, meta) => ({ name, cells: n, model: () => memo(name, f), yaw: yaw25(n), vis: ['main'], ppu, dust, maxW: 4000, meta });
    const kinds = ['sentry', 'mortar', 'rsentry'];
    return p25bakeAll([
      { name: 'tur-base', cells: 3, model: i => memo('b' + i, () => base(kinds[i])), key: i => kinds[i], yaw: () => 0, ppu: 6, dust, meta: { cells: kinds } },
      turn('tur-sentry', sentry, n32, 6, { at: [0, 0, 19], muzzle: [[34, -3, SZ], [34, 3, SZ]], eject: [0, 6.5, SZ], lamp: [4.8, 2.4, SZ + 9.1], recoil: 2.5 }),
      turn('tur-mortar', mortar, n32, 6, { at: [0, 0, 12], muzzle: [R(MZ)], dir: R(MU), lamp: [5.8, 8.7, 21], recoil: 3 }),
      turn('tur-rsentry', rsentry, n32, 6, { at: [0, 0, 17], muzzle: [-1, 1].map(s => R([14 * Math.cos(RP * D2R), s * 14.4, RZ + 14 * Math.sin(RP * D2R)])), exhaust: [-1, 1].map(s => R([-15.6 * Math.cos(RP * D2R), s * 14.4, RZ - 15.6 * Math.sin(RP * D2R)])), lamp: [4.8, 1.2, 44], recoil: 3 }),
      turn('tur-hmgbase', () => nest(false), n16, 5, { gunAt: [0, 0, 21.6] }),
      turn('tur-atbase', () => nest(true), n16, 4.5, { gunAt: [0, 0, 21.6] }),
      turn('tur-hmg', hmg, n32, 5, { at: [0, 0, 21], muzzle: [[62, 0, HZ]], barrel: [[16, 0, HZ], [61, 0, HZ]], eject: [-2, -5, HZ], grips: [[-21.5, -5.6, HZ], [-21.5, 5.6, HZ]], recoil: 2.5 }),
      turn('tur-atgun', atgun, n32, 4.5, { at: [0, 0, 20.6], muzzle: [[80, 0, AZ]], breech: [-27, 0, AZ], grips: [[-28, -9.4, AZ - 5], [-28, 9.4, AZ - 5]], recoil: 6 }),
      turn('tur-hmgseat', () => saddle(30), n32, 5, { seat: [-30, 0, 20] }),
      turn('tur-atseat', () => saddle(33), n32, 5, { seat: [-33, 0, 20] }),
      { name: 'tur-wall', cells: n32 * 3, model: i => memo('w' + (i / n32 | 0), () => wall(i / n32 | 0)), key: i => 'd' + (i / n32 | 0), yaw: i => yaw25(n32)(i % n32), ppu: 5, dust: 0.3, maxW: 4000, meta: { len: 34, h: 34, variants: 3, front: 'local -y', x: 'along the wall' } },
      { name: 'tur-wpost', cells: n32 * 2, model: i => memo('p' + (i / n32 | 0), () => post(i / n32 | 0)), key: i => 'd' + (i / n32 | 0), yaw: i => yaw25(n32)(i % n32), ppu: 5, dust: 0.3, maxW: 4000, meta: { lamp: [0, 0, 39.5], variants: 2, off: 4.8 } },
      { name: 'tur-stormrod', cells: 2, model: i => memo('s' + i, () => stormrod(i)), key: i => 'l' + i, yaw: () => 0, ppu: 6, dust, meta: { cells: ['idle', 'lit'], arc: [0, 0, TZ + 9.4] } },
      { name: 'tur-emitter', cells: 1, model: emitter, yaw: () => 0, ppu: 6, dust, meta: { lamp: [0, 0, 16] } },
    ], o);
  };
})(P25Model);
