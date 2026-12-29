/* 2.5D bakes for the defences gear pack: the Brazier sentry's head (it stands on tur-base), the Tripline fence post and the Effigy's projector.
   node tools/bake/p25-run.mjs g-defences with=turret      (turret.js brings the shared machine paint). Frame as in turret.js. */
'use strict';
(P25ModelBase => {
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  mat25('defFuel', { col: '#8f3a22', rough: 0.45, metal: 0.15, det: 'paint', wear: 0.9 });
  mat25('defSoot', { col: '#2b2623', rough: 0.8, metal: 0.4, det: 'metal', wear: 0.5 });
  mat25('defScorch', { col: '#6a5140', rough: 0.55, metal: 0.7, det: 'metal', wear: 0.6 });
  mat25('defPilot', { col: '#4a1c06', rough: 0.3, det: 'none', wear: 0, emis: [1.25, 0.42, 0.08] });
  mat25('defLas', { col: '#0f3a16', rough: 0.15, det: 'none', wear: 0, emis: [0.25, 1.1, 0.3] });
  mat25('defHolo', { col: '#0c2f52', rough: 0.12, det: 'none', wear: 0, emis: [0.16, 0.62, 1.15] });
  class P25Model extends P25ModelBase { _clip(o, c, R) { const q = super._clip(o, c, R); return q && q.map(v => v[3] < 0 ? [v[0], v[1], v[2], { valueOf: () => v[3], toFixed: n => '(' + v[3].toFixed(n) + ')' }] : v); } } // see turret.js
  const bx = (M, x0, x1, y0, y1, z0, z1, rd, o) => M.box([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], rd, o);
  const haz = (M, x0, x1, y0, y1, z0, z1, expr, w) => { bx(M, x0, x1, y0, y1, z0, z1, 0.15, { m: 'hazard' });
    bx(M, x0 - 0.07, x1 + 0.07, y0 - 0.07, y1 + 0.07, z0 - 0.07, z1 + 0.07, 0.15, { m: 'black', disp: `0.14*step(0.5, fract((${expr})*${(0.5 / w).toFixed(4)}))` }); };
  const bolt = (M, p, n, r, o = {}) => M.cyl(p, [p[0] + n[0] * r * 0.8, p[1] + n[1] * r * 0.8, p[2] + n[2] * r * 0.8], r, r * 0.3, { m: 'steel', ...o });
  const hose = (M, pts, r, o = {}) => M.chain(pts, pts.map(() => r), { m: 'turRub', ...o });
  const scuff = (M, x, y, r, h = 1.2) => M.ell([x, y, -0.35], [r * 0.95, r * 0.95, h + 0.5], { m: 'turDirt', disp: '(fbm(vec3(P.xy*0.3,2.0))-0.42)*3.0+(vnoise(P*1.6)-0.5)*0.3' });

  // ---------- Brazier head: two fuel tanks in a cage behind, a wide scorched nozzle between heat shields in front ----------
  const BZ = 33;
  function brazier() {
    const M = new P25Model('def-brazier'), z = BZ;
    M.group('nozA', () => { // first, because the mouth is carved out
      M.cone([13, 0, z], [27, 0, z - 1.4], 4.0, 8.2, { m: 'defSoot', clip: [[1, 0, 0, 29], [0, 0, 1, z + 5.8], [0, 0, -1, -(z - 7.2)]] });
      M.cone([15, 0, z], [30.5, 0, z - 1.6], 2.6, 7.0, { sub: 1, m: 'turBore' });
      for (const x of [16.5, 20, 23.5]) M.cyl([x, 0, z - 0.6], [x + 1.1, 0, z - 0.6], 5.2 + (x - 16.5) * 0.42, 0.3, { m: 'defScorch', clip: [[0, 0, 1, z + 6.6], [0, 0, -1, -(z - 8)]] });
      M.cone([18, 0, z], [31, 0, z - 1.6], 2.6, 6.6, { sub: 1, m: 'turBore' });
    });
    M.group('yoke', () => {
      M.cyl([0, 0, 17.2], [0, 0, 20.4], 8.4, 0.7, { m: 'turDark' }); M.cyl([0, 0, 20], [0, 0, 22.6], 6.6, 0.5, { m: 'turGun' });
      bx(M, -6, 6, -10.6, 10.6, 21.4, 24.8, 0.8, { m: 'turOlive' });
      bx(M, -4, 5, 8.2, 10.6, 23, z + 3, 0.8, { m: 'turOlive', sym: 1, clip: [[0.9, 0, 0.44, 6.4], [-0.9, 0, 0.44, 5.6]] });
      M.cyl([1, 7, z - 1], [1, 11.8, z - 1], 2.9, 0.5, { m: 'turGun', sym: 1 }); M.cyl([1, 11.4, z - 1], [1, 12.3, z - 1], 1.5, 0.3, { m: 'steel', sym: 1 });
      haz(M, 5.4, 6.5, -8.4, 8.4, 21.8, 24.4, 'P.y+P.z', 1.5);
    });
    M.group('body', () => { // valve block
      bx(M, -8, 12, -6, 6, z - 5, z + 4.6, 1.1, { m: 'turOlive', clip: [[0.55, 0, 0.84, 9.4], [0, 0.6, 0.8, 6.6], [0, -0.6, 0.8, 6.6]] });
      bx(M, 3.4, 3.8, -9, 9, z - 9, z + 9, 0, { sub: 1, m: 'black' });
      M.cyl([11, 0, z], [15.5, 0, z], 5, 0.7, { m: 'turGun' }); M.cyl([13, 0, z], [14.2, 0, z], 5.6, 0.3, { m: 'steel' });
      bx(M, -3, 2.4, -6.3, 6.3, z - 2, z + 1.4, 0, { m: 'turGun', disp: '0.45*step(0.5, fract(P.x*0.62))' });
      M.cyl([7, 0, z + 3.6], [7, 0, z + 7], 1.6, 0.3, { m: 'turGun' }); M.tor([7, 0, z + 7.4], 2.9, 0.6, { m: 'red' }); bx(M, 4.4, 9.6, -0.4, 0.4, z + 7, z + 7.7, 0.2, { m: 'red' }); // valve wheel
    });
    M.group('shield', () => { // heat shields either side of the nozzle
      M.box([15.4, 10.4, z - 0.6], [6.4, 0.8, 7.4], 0.5, { m: 'turOliveL', rot: [0, 0, 14], sym: 1, clip: [[0.75, 0, 0.66, 7], [0.75, 0, -0.66, 7], [-0.75, 0, 0.66, 8]] });
      M.box([15.0, 9.4, z - 0.6], [5.4, 0.5, 6], 0.3, { m: 'defSoot', rot: [0, 0, 14], sym: 1, clip: [[0.75, 0, 0.66, 6], [0.75, 0, -0.66, 6]] });
      M.cap([8, 6, z + 2.4], [12, 9.6, z + 2.4], 0.8, { m: 'turDark', sym: 1 }); M.cap([8, 6, z - 3], [12, 9.6, z - 3], 0.8, { m: 'turDark', sym: 1 });
      bolt(M, [12.6, 10.6, z + 4], [-0.24, 0.97, 0], 0.6, { sym: 1 }); bolt(M, [18, 12, z + 2], [-0.24, 0.97, 0], 0.6, { sym: 1 }); bolt(M, [14, 11, z - 5], [-0.24, 0.97, 0], 0.6, { sym: 1 });
    });
    M.group('tanks', () => {
      for (const y of [-5.6, 5.6]) {
        M.cyl([-13.5, y, z - 9], [-13.5, y, z + 11], 5.2, 2.2, { m: 'defFuel' });
        M.cyl([-13.5, y, z + 1.6], [-13.5, y, z + 4.6], 5.35, 0.1, { m: 'hazard' }); M.cyl([-13.5, y, z + 2.7], [-13.5, y, z + 3.5], 5.45, 0.05, { m: 'black' });
        M.cyl([-13.5, y, z + 10.6], [-13.5, y, z + 13], 1.7, 0.3, { m: 'steel' }); M.cyl([-13.5, y, z + 12.8], [-13.5, y, z + 14], 2.3, 0.3, { m: 'brass' });
      }
      for (const h of [-6, 7.6]) { M.box([-13.5, 0, z + h], [6.3, 11.8, 0.8], 0.6, { m: 'turDark' }); }                                                      // cage bands
      bx(M, -20.4, -19.2, -8, 8, z - 7.6, z + 9, 0.4, { m: 'turDark', disp: '0.5*step(0.62,fract(P.y*0.25+0.31))' });
      bx(M, -10, -6, -4.6, 4.6, z - 7, z + 1, 0.6, { m: 'turDark' });
    });
    M.group('lines', () => {
      hose(M, [[-13.5, 5.6, z + 13.4], [-9, 7.4, z + 14.6], [-3, 7.6, z + 9], [1, 5.6, z + 3.6]], 0.95); hose(M, [[-13.5, -5.6, z + 13.4], [-9, -7.4, z + 14.6], [-3, -7.6, z + 9], [1, -5.6, z + 3.6]], 0.95);
      M.cyl([-5, 0, z + 4], [-5, 0, z + 7.4], 2.1, 0.3, { m: 'turGun' }); M.cyl([-5, 0, z + 7.2], [-5, 0, z + 8], 2.5, 0.2, { m: 'white' }); M.sph([-5, 0, z + 8], 0.7, { m: 'redL' });                                                               // pressure gauge
      M.cap([10, -2.6, z - 7], [25, -2.2, z - 9.2], 0.75, { m: 'copper' }); M.cyl([24, -2.2, z - 9.2], [29.4, -2.2, z - 8], 1.35, 0.3, { m: 'turGun' });    // pilot light under the mouth
      M.cone([28.8, -2.2, z - 8], [31, -2.2, z - 7], 1.0, 0.4, { m: 'defPilot' });
      M.cyl([16.4, 0, z], [17.6, 0, z], 3, 0.2, { m: 'defPilot' });                                                                                        // glow deep in the throat
    });
    return M;
  }

  // ---------- Tripline fence post: the fence runs along x, the lenses face both ways ----------
  const PH = [11, 21, 31];
  function post() {
    const M = new P25Model('def-post');
    scuff(M, 0, 0, 7, 1.2);
    M.group('foot', () => {
      M.cyl([0, 0, 0], [0, 0, 2.4], 5.6, 0.7, { m: 'turDark' }); M.cyl([0, 0, 2], [0, 0, 5], 3.8, 0.5, { m: 'turGun' });
      for (const s of [-1, 1]) for (const c of [-1, 1]) { M.cap([s * 2.4, c * 2.4, 6.4], [s * 6.2, c * 8.4, 0.8], 0.95, { m: 'turDark' }); M.cyl([s * 6.2, c * 8.4, 0], [s * 6.2, c * 8.4, 1.3], 1.9, 0.3, { m: 'turGun' }); }
    });
    M.group('mast', () => {
      bx(M, -2.4, 2.4, -2.8, 2.8, 4, 37, 0.8, { m: 'turOlive' });
      bx(M, -1.4, 1.4, 2.6, 3.3, 7, 34, 0.2, { m: 'turDark', disp: '0.35*step(0.5,fract(P.z*0.4))' }); bx(M, -1.4, 1.4, -3.3, -2.6, 7, 34, 0.2, { m: 'turDark' });
      M.box([0, 0, 26], [2.5, 2.9, 1.5], 0.3, { m: 'hazard' }); M.box([0, 0, 26], [2.57, 2.97, 1.55], 0.3, { m: 'black', disp: '0.14*step(0.5, fract((P.x+P.y+P.z)*0.36))' });
    });
    for (const h of PH) M.group('e' + h, () => {
      for (const s of [-1, 1]) { M.cyl([s * 1.8, 0, h], [s * 4.6, 0, h], 2.3, 0.4, { m: 'turGun' }); M.cyl([s * 4.2, 0, h], [s * 4.95, 0, h], 1.35, 0.2, { m: 'defLas' }); M.box([s * 3.6, 0, h + 2.7], [1.7, 2.1, 0.4], 0.2, { m: 'turDark' }); }
    });
    M.group('cap', () => { M.cyl([0, 0, 36.6], [0, 0, 38.6], 3.3, 0.5, { m: 'turDark' }); M.cyl([0, 0, 38.4], [0, 0, 40.6], 1.9, 0.5, { m: 'turOliveL' }); M.sph([0, 0, 41], 1.25, { m: 'greenL' }); });
    return M;
  }

  // ---------- Effigy projector: a squat crawler that carries the hologram and the charge ----------
  function puck() {
    const M = new P25Model('def-puck');
    M.group('trk', () => {
      for (const s of [-1, 1]) { M.box([0, s * 9.6, 2.7], [11.4, 2.4, 2.7], 2.2, { m: 'turRub', disp: '0.35*step(0.5,fract(P.x*0.45))' }); M.box([0, s * 9.8, 5.2], [9.6, 2.7, 0.6], 0.4, { m: 'turOlive' }); for (const x of [-7.4, 0, 7.4]) M.cyl([x, s * 11.6, 2.7], [x, s * 12.3, 2.7], 1.6, 0.3, { m: 'steel' }); }
    });
    M.group('hull', () => {
      bx(M, -10.6, 10.6, -7.6, 7.6, 1.6, 6.6, 1.2, { m: 'turDark', clip: [[0.7, 0, 0.71, 10.2], [-0.7, 0, 0.71, 10.2]] });
      M.cyl([0, 0, 6], [0, 0, 8], 7.4, 0.6, { m: 'turOliveL' });
      M.cyl([0, 0, 7.4], [0, 0, 8.6], 6, 0.3, { m: 'turGun' }); M.cyl([0, 0, 7.8], [0, 0, 9.1], 4.4, 0.4, { m: 'defHolo' }); M.tor([0, 0, 8.8], 5.2, 0.45, { m: 'copper' });
      for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; M.cap([Math.cos(a) * 6.6, Math.sin(a) * 6.6, 7.6], [Math.cos(a) * 5, Math.sin(a) * 5, 11.4], 0.6, { m: 'turGun' }); M.sph([Math.cos(a) * 4.9, Math.sin(a) * 4.9, 11.6], 0.75, { m: 'defHolo' }); }
    });
    M.group('chg', () => { for (const s of [-1, 1]) { M.cyl([s * 9, -5, 6.4], [s * 9, 5, 6.4], 1.7, 0.4, { m: 'red' }); M.cyl([s * 9, -1, 6.4], [s * 9, 1, 6.4], 1.85, 0.2, { m: 'hazard' }); } });
    return M;
  }

  P25SETS['g-defences'] = o => {
    const one = {}, memo = (k, f) => one[k] || (one[k] = f()), dust = 0.22;
    return p25bakeAll([
      { name: 'def-brazier', cells: 32, model: () => memo('b', brazier), yaw: yaw25(32), vis: ['main'], ppu: 5, dust, maxW: 4000, small: 1, meta: { at: [0, 0, 17], muzzle: [[29, 0, BZ - 1.5], [29, 0, BZ - 1.5]], pilot: [31, -2.2, BZ - 7], lamp: [-5, 0, BZ + 8.4], recoil: 0.7 } },
      { name: 'def-post', cells: 16, model: () => memo('p', post), yaw: i => i / 16 * Math.PI, ppu: 5, dust: 0.3, maxW: 4000, small: 1, meta: { half: 1, z: PH, x: 4.9, lamp: [0, 0, 41] } }, // the same turned by half a turn
      { name: 'def-puck', cells: 16, model: () => memo('k', puck), yaw: i => i / 16 * Math.PI, ppu: 5, dust: 0.3, maxW: 4000, small: 1, meta: { half: 1, lens: [0, 0, 9] } },
    ], o);
  };
})(P25Model);
