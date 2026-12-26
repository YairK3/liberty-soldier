/* 2.5D bakes: the Tithe's bases (run with with=_tithe; runtime js/07s-tithe-bases25.js). Fabricator and its vent hatches, the Redoubt
   (walls, towers, gate, yard), Flak Array, Mortar Pit, Watch Pylon and console, the Dead Circuit's deck and fences, and what is left of
   each when it is destroyed. Model frame as in turret.js: +x = facing, +y = its right (toward the camera at yaw 0), +z up, world units.
   A soldier stands 57 tall, so doors are about 40 high and walls about 50. */
'use strict';
(P25ModelBase => {
  const TAU = Math.PI * 2, D2R = Math.PI / 180, RT = Math.SQRT1_2;
  mat25('tbCon', { col: '#6d6a63', rough: 0.95, det: 'concrete', wear: 0.6 });
  mat25('tbConD', { col: '#4d4b47', rough: 0.95, det: 'concrete', wear: 0.5 });
  mat25('tbSoot', { col: '#1d1b1a', rough: 1, det: 'concrete', wear: 0.2 });
  mat25('tbHot', { col: '#7a3a08', rough: 0.4, det: 'none', wear: 0, emis: [1.5, 0.95, 0.42] });
  mat25('tbBeam', { col: '#6a5a30', rough: 0.2, det: 'none', wear: 0, emis: [1.3, 1.1, 0.7] });
  mat25('tbLens', { col: '#23282b', rough: 0.08, metal: 0.3, det: 'glass', wear: 0 });
  mat25('tbOk', { col: '#0f2a16', rough: 0.3, det: 'none', wear: 0, emis: [0.2, 0.85, 0.35] });
  mat25('tbOil', { col: '#2b2824', rough: 0.35, det: 'none', wear: 0 });
  class P25Model extends P25ModelBase { _clip(o, c, R) { const q = super._clip(o, c, R); return q && q.map(v => v[3] < 0 ? [v[0], v[1], v[2], { valueOf: () => v[3], toFixed: n => '(' + v[3].toFixed(n) + ')' }] : v); } } // see turret.js

  // ---------- helpers ----------
  const f = v => (+v).toFixed(4);
  const bx = (M, x0, x1, y0, y1, z0, z1, rd, o) => M.box([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], rd, o);
  /* yellow plate with slanted black bands; expr = GLSL coordinate in model space, w = band width */
  const haz = (M, x0, x1, y0, y1, z0, z1, expr, w, o = {}) => { bx(M, x0, x1, y0, y1, z0, z1, 0.15, { ...o, m: 'tiHaz' });
    bx(M, x0 - 0.1, x1 + 0.1, y0 - 0.1, y1 + 0.1, z0 - 0.1, z1 + 0.1, 0.15, { ...o, m: 'tiInk', disp: `0.2*step(0.5, fract((${expr})*${f(0.5 / w)}))` }); };
  const bolt = (M, p, n, r, o = {}) => M.cyl(p, [p[0] + n[0] * r * 0.8, p[1] + n[1] * r * 0.8, p[2] + n[2] * r * 0.8], r, r * 0.3, { m: 'tiSteel', ...o });
  const hose = (M, pts, r, o = {}) => M.chain(pts, pts.map(() => r), { m: 'tiRub', ...o });
  const pol = (r, a, z) => [Math.cos(a) * r, Math.sin(a) * r, z];
  /* a regular n-gon frustum, corner radius r0 at z0 to r1 at z1; faces at a0 + k * turn / n */
  const gon = (M, n, r0, r1, z0, z1, rd, o = {}, a0 = 0, at = [0, 0]) => { const ap = Math.cos(Math.PI / n), k = (r0 - r1) * ap / (z1 - z0), l = Math.hypot(1, k), zc = (z0 + z1) / 2, c = [], R = Math.max(r0, r1);
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU; c.push([Math.cos(a) / l, Math.sin(a) / l, k / l, (r0 * ap - k * (zc - z0)) / l]); }
    M.box([at[0], at[1], zc], [R, R, (z1 - z0) / 2], rd, { ...o, clip: c.concat(o.clip || []) }); };
  /* a round red sensor in a dark collar, looking along n */
  const eye = (M, p, n, r, m = 'tiEye') => { M.cyl(p, p.map((v, i) => v + n[i] * r * 0.9), r * 1.35, r * 0.2, { m: 'tiGun' }); M.sph(p.map((v, i) => v + n[i] * r * 0.55), r * 0.95, { m }); };
  /* an engraved brass ledger plaque on a face whose outward normal is +y (z up): rows of tally marks */
  const ledger = (M, x, y, z, hw, hh) => { bx(M, x - hw - 0.8, x + hw + 0.8, y - 0.8, y + 0.5, z - hh - 0.8, z + hh + 0.8, 0.3, { m: 'tiHullD' });
    bx(M, x - hw, x + hw, y - 0.5, y + 1.1, z - hh, z + hh, 0.2, { m: 'tiBrass', disp: '0.28*step(0.45,fract(P.z*0.42))*step(0.38,fract(P.x*0.83+floor(P.z*0.42)*0.37))' });
    bx(M, x - hw, x + hw, y - 0.5, y + 1.02, z - hh, z - hh + 1.6, 0.2, { m: 'tiVerd' });
    for (const s of [-1, 1]) for (const t of [-1, 1]) bolt(M, [x + s * (hw - 0.6), y + 1, z + t * (hh - 0.6)], [0, 1, 0], 0.5); };
  const seams = (w, d = 0.35) => `${d}*(1.0-smoothstep(0.0,0.5,abs(fract(P.x*${f(1 / w)})-0.5)*${f(w)}))`;
  const rubble = (M, list, m) => { for (const [x, y, z, s, a, b, c, mm] of list) M.box([x, y, z], [s * 1.5, s, s * 0.55], s * 0.1, { m: mm || m, rot: [a, b, c] }); };
  const torn = (s, q) => `(fbm(P*${f(q)}+${f(s)})-0.45)*`; // ragged edge: append a depth

  // ======================================================= the fabricator =======================================================
  const WALL = 42;
  function fabBody(M, dead) {
    const base = dead ? 'tiChar' : 'tiBase';
    M.group('found', () => { gon(M, 8, 57, 56, 0, 3.4, 0.6, { m: 'tbCon' }, TAU / 16 * 0); gon(M, 8, 52.6, 52.2, 3, 6.6, 0.3, { m: 'tiHaz' });
      gon(M, 8, 52.8, 52.4, 3, 6.7, 0.3, { m: 'tiInk', disp: '0.25*step(0.5,fract((P.x+P.z)*0.11))' }); });
    M.group('walls', () => {
      gon(M, 8, 50, 48, 0, WALL, 0.8, { m: base, disp: '0.3*step(0.94,fract(P.z*0.0833))' });
      if (dead) { M.sph([30, 26, 44], 17, { sub: 1, m: 'tbSoot', disp: torn(3, 0.16) + '14.0' }); M.sph([-34, 8, 48], 15, { sub: 1, m: 'tbSoot', disp: torn(9, 0.18) + '12.0' }); M.cyl([0, 0, 12], [0, 0, 70], 38, 0, { sub: 1, m: 'tbSoot', disp: torn(5, 0.12) + '9.0' }); }
    });
    for (let k = 0; k < 8; k++) M.frame([0, 0, 0], [0, 0, k * 45], () => M.group('face' + k, () => { // +x = out of this face
      const a = 45.2;
      if (k === 2 && !dead) return; // the plaque's side, below
      bx(M, a - 1, a + 1.4, -14, 14, 9, 34, 0.7, { m: k & 1 ? 'tiHullD' : 'tiBaseD', clip: [[0.94, 0, 0.35, 5.2]] });
      if (k & 1) { bx(M, a - 0.5, a + 2.1, -10, 10, 13, 28, 0.4, { m: 'tiGun', disp: '0.7*step(0.5,fract(P.z*0.42))' }); if (!dead) bx(M, a - 0.5, a + 1.5, -9, 9, 14, 27, 0, { m: 'tiEmber' }); }
      else { bx(M, a, a + 2.2, -11, -1, 12, 30, 0.4, { m: 'tiHull' }); bx(M, a, a + 2.2, 1, 11, 12, 30, 0.4, { m: 'tiHull' }); }
      for (const y of [-12.4, 12.4]) for (const z of [11, 21, 31]) bolt(M, [a + 1.3, y, z], [1, 0, 0], 0.7);
    }));
    if (!dead) M.group('ledger', () => { bx(M, -16, 16, 44.4, 46.4, 8, 36, 0.6, { m: 'tiHullD' }); ledger(M, 0, 46.2, 22, 13, 11); });
    for (let k = 0; k < 8; k++) { const cut = dead && (k === 0 || k === 3); M.frame([0, 0, 0], [0, 0, 22.5 + k * 45], () => M.group('butt' + k, () => { // corner buttresses
      bx(M, 42, 56, -5.4, 5.4, 0, cut ? 27 : 51, 0.9, { m: dead ? 'tiChar' : 'tiHullD', clip: [[0.95, 0, 0.31, cut ? 10 : 8.4]] });
      if (cut) { M.sph([50, 0, 30], 7, { sub: 1, m: 'tbSoot', disp: torn(k, 0.3) + '7.0' }); return; }
      bx(M, 41, 51.6, -6.1, 6.1, 45.5, 48.2, 0.4, { m: 'tiBrass' }); bx(M, 42, 50, -4, 4, 50, 53, 0.8, { m: 'tiHull' });
      bx(M, 49, 57.2, -6, 6, 0, 8, 0.8, { m: 'tiGun' }); for (const y of [-3.6, 3.6]) bolt(M, [54, y, 24], [0.95, 0, 0.31], 0.9);
      if (!dead) M.sph([48, 0, 53], 1.5, { m: k & 1 ? 'tiEye' : 'tiLamp' });
    })); }
  }
  const CH = [[-27, -17, 126, 8.2], [25, -20, 108, 7.4]]; // chimneys: x, y, top, radius
  function chimney(M, x, y, z1, r, z0) {
    M.cyl([x, y, z0], [x, y, z0 + 12], r + 3, 1, { m: 'tiHullD' }); M.cyl([x, y, z0], [x, y, z1], r, 0.4, { m: 'tiHull' });
    for (const u of [0.3, 0.52, 0.74]) M.cyl([x, y, z0 + (z1 - z0) * u], [x, y, z0 + (z1 - z0) * u + 2.6], r + 0.9, 0.4, { m: 'tiBrass' });
    M.cyl([x, y, z1 - 9], [x, y, z1 - 1], r + 0.35, 0.3, { m: 'tbSoot' }); M.cyl([x, y, z1 - 4], [x, y, z1], r + 2.2, 0.7, { m: 'tiGun' });
    M.cyl([x, y, z1 - 6], [x, y, z1 + 4], r - 1.2, 0, { sub: 1, m: 'tbSoot' }); M.cyl([x, y, z1 - 7], [x, y, z1 - 5], r - 1, 0, { m: 'tiEmber' });
    for (let i = 0; i < 9; i++) bx(M, x - 2, x + 2, y + r - 0.2, y + r + 1.1, z0 + 15 + i * 7.4, z0 + 15.8 + i * 7.4, 0.2, { m: 'tiSteel' }); // rungs
  }
  function fab() {
    const M = new P25Model('tb-fab'); fabBody(M, false);
    M.group('eave', () => { gon(M, 8, 53.4, 51, 40.5, 46, 0.7, { m: 'tiHull' }); gon(M, 8, 53.9, 53.3, 42, 44, 0.3, { m: 'tiBrass' }); });
    M.group('roof', () => {
      gon(M, 8, 49, 29, 45, 63, 0.6, { m: 'tiBase', disp: '0.45*step(0.93,fract(P.z*0.16667))' });
      for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU; M.cone(pol(48, a, 46.6), pol(28, a, 64), 2.1, 1.8, { m: 'tiHullD' }); }
      gon(M, 8, 30.5, 28, 61, 69, 0.8, { m: 'tiHullD' }); gon(M, 8, 31, 30.6, 63.5, 65.4, 0.2, { m: 'tiBrass' });
      M.cyl([0, 0, 58], [0, 0, 74], 20.5, 0, { sub: 1, m: 'tiBore' });
    });
    M.group('furnace', () => {
      M.cyl([0, 0, 57], [0, 0, 60.5], 20.4, 0, { m: 'tiCore', disp: '(fbm(P*0.22)-0.5)*2.6' }); M.ell([0, 0, 59], [11, 11, 3.6], { m: 'tbHot', disp: '(fbm(P*0.3+4.0)-0.5)*2.0' });
      M.tor([0, 0, 69], 21, 1.7, { m: 'tiSteel' });
      for (const u of [-12.5, 0, 12.5]) { const l = Math.sqrt(20.8 ** 2 - u * u); M.cap([u, -l, 68.4], [u, l, 68.4], 1.15, { m: 'tiGun' }); M.cap([-l, u, 67.2], [l, u, 67.2], 1.15, { m: 'tiGun' }); }
      for (let i = 0; i < 12; i++) bolt(M, pol(24.6, (i + 0.5) / 12 * TAU, 68.8), [0, 0, 1], 0.9);
    });
    CH.forEach(([x, y, z, r], i) => M.group('ch' + i, () => chimney(M, x, y, z, r, 48)));
    M.group('pipes', () => {
      for (const s of [-1, 1]) M.chain([[s * 27, -10, 60], [s * 30, 6, 60], [s * 28, 19, 55], [s * 16, 26, 62]], [2.4, 2.4, 2.4, 2.4], { m: 'tiGun' });
      M.cyl([-34, 14, 58], [-24, 27, 58], 5.4, 1.8, { m: 'tiRed' }); M.cyl([-31, 18, 58], [-30, 19.3, 58], 5.7, 0.2, { m: 'tiSteel' }); M.cyl([-28, 22, 58], [-27, 23.3, 58], 5.7, 0.2, { m: 'tiSteel' });
    });
    M.group('dome', () => { // the sensor that watches the yard
      M.cyl([27, 24, 50], [27, 24, 62], 5.6, 0.7, { m: 'tiHullD' }); M.sph([27, 24, 62.5], 5.4, { m: 'tiHullL' }); eye(M, [28, 28.2, 63], [0.2, 0.86, 0.46], 2.4);
      M.cap([31, 20, 60], [34, 18, 84], 0.6, { m: 'tiGun' }); M.sph([34, 18, 84.5], 1.2, { m: 'tiEye' });
    });
    return M;
  }
  function fabDead() {
    const M = new P25Model('tb-fabx'); fabBody(M, true);
    M.group('guts', () => {
      M.cyl([0, 0, 0], [0, 0, 13], 40, 0, { m: 'tbSoot', disp: '(fbm(P*0.13)-0.5)*9.0' }); M.ell([-4, 4, 12], [22, 18, 4.5], { m: 'tiEmber', disp: '(fbm(P*0.28+2.0)-0.5)*7.0' });
      M.ell([8, -14, 13], [10, 7, 4], { m: 'tiEmber', disp: '(fbm(P*0.3+8.0)-0.5)*6.0' });
    });
    M.group('ribs', () => { // what is left of the roof: bent rafters, a slab that slid in
      M.chain([pol(47, 2.75, 44), pol(33, 2.9, 58), pol(18, 3.1, 50)], [2.2, 1.9, 1.3], { m: 'tiGun' }); M.chain([pol(47, 5.1, 44), pol(35, 5.0, 60), pol(24, 4.8, 66)], [2.2, 1.9, 1.2], { m: 'tiGun' });
      M.chain([pol(47, 0.4, 42), pol(30, 0.5, 44), pol(16, 0.6, 26)], [2.2, 1.9, 1.3], { m: 'tiGun' }); M.chain([pol(47, 1.96, 44), pol(36, 1.9, 53), pol(27, 1.6, 40)], [2.2, 1.9, 1.3], { m: 'tiGun' });
      M.box([-12, -26, 40], [22, 14, 1.6], 0.3, { m: 'tiChar', rot: [38, 8, 14], disp: torn(2, 0.22) + '4.0' }); M.box([20, -8, 28], [16, 12, 1.4], 0.3, { m: 'tiChar', rot: [-20, 40, 30], disp: torn(6, 0.22) + '4.0' });
    });
    M.group('stub', () => { M.cyl([-27, -17, 20], [-27, -17, 74], 8.2, 0.4, { m: 'tiChar' }); M.sph([-23, -13, 76], 10, { sub: 1, m: 'tbSoot', disp: torn(4, 0.3) + '9.0' }); M.cyl([-27, -17, 40], [-27, -17, 90], 7, 0, { sub: 1, m: 'tbSoot' }); M.cyl([-27, -17, 58], [-27, -17, 60.6], 9.1, 0.4, { m: 'tiBrass' }); });
    M.group('fallen', () => { // the other chimney lies over the broken wall
      const a = [2, 2, 34], b = [50, 47, 14], q = t => a.map((v, i) => v + (b[i] - v) * t); M.cyl(a, b, 7.4, 0.4, { m: 'tiChar' }); M.cyl(q(0.5), q(1.2), 6.2, 0, { sub: 1, m: 'tbSoot' });
      for (const t of [0.3, 0.62]) M.cyl(q(t), q(t + 0.04), 8.3, 0.3, { m: 'tiBrass' }); M.cyl(q(0.93), q(1), 9.4, 0.5, { m: 'tiGun' }); M.cyl(q(0.8), q(1.2), 6.2, 0, { sub: 1, m: 'tbSoot' });
    });
    rubble(M, [[40, 50, 2, 5, 14, 9, 30], [20, 54, 2, 4, 6, 20, 80], [56, 36, 1.6, 3.6, 24, 4, 12], [-48, 40, 2, 4.6, 10, 16, 140], [-20, 56, 1.6, 3.2, 0, 24, 40, 'tiHaz'], [58, 4, 1.6, 3.4, 18, 0, 100], [30, 60, 1.2, 2.4, 5, 5, 10, 'tiBrass'], [-60, 10, 1.4, 3, 12, 12, 60]], 'tiChar');
    return M;
  }

  /* a vent hatch: +x is the way out, its back stands against the building's wall. op 0..1 = the shutter, null = blown in */
  function vent(op) {
    const M = new P25Model('tb-vent' + op), dead = op == null, hull = dead ? 'tiChar' : 'tiHull', dark = dead ? 'tiChar' : 'tiHullD';
    M.group('house', () => {
      bx(M, -20, 6, -18, 18, 0, 50, 1.4, { m: hull, clip: [[0.88, 0, 0.47, 18], [0, 0.8, 0.6, 24.5], [0, -0.8, 0.6, 24.5]] });
      bx(M, -15, 12, -12.6, 12.6, 1.4, 39, 0.4, { sub: 1, m: 'tiBore' });
      if (dead) { M.sph([6, 9, 43], 13, { sub: 1, m: 'tbSoot', disp: torn(2, 0.24) + '11.0' }); M.sph([-10, -8, 50], 9, { sub: 1, m: 'tbSoot', disp: torn(7, 0.28) + '9.0' }); }
    });
    M.group('in', () => { if (dead) { M.ell([-6, 0, 2], [11, 10, 6], { m: 'tbSoot', disp: '(fbm(P*0.4)-0.5)*4.0' }); M.ell([-7, 2, 5], [6, 6, 3.4], { m: 'tiEmber', disp: '(fbm(P*0.5+3.0)-0.5)*3.0' }); return; }
      bx(M, -15.4, -14, -12, 12, 2, 38, 0, { m: 'tiCore', disp: '0.5*step(0.5,fract(P.y*0.2))' }); bx(M, -14, 5, -12.4, 12.4, 1, 2, 0, { m: 'tiGun', disp: '0.3*step(0.5,fract(P.x*0.25))' });
      for (const y of [-7, 7]) bx(M, -14, 5, y - 0.8, y + 0.8, 1.6, 2.6, 0.1, { m: 'tiSteel' }); });
    M.group('door', () => {
      if (dead) { bx(M, 9, 11, -13, 9, 0, 17, 0.3, { m: 'tiChar', rot: [0, 62, 12], disp: '0.5*step(0.5,fract(P.y*0.25))' }); return; }
      const z = 2 + op * 33; bx(M, -1, 1.6, -12.7, 12.7, z, 39, 0.3, { m: 'tiSteel', disp: '0.8*abs(fract(P.z*0.26)-0.5)' }); haz(M, -1.6, 2.2, -12.6, 12.6, z, z + 3.6, 'P.y+P.z', 2.4);
    });
    M.group('frame', () => {
      if (!dead) haz(M, 3.6, 6.9, -14.4, 14.4, 39.4, 43.4, 'P.y+P.z', 3); else bx(M, 3.6, 6.6, -14, -2, 39.4, 43.4, 0.3, { m: 'tiInk' });
      for (const s of [-1, 1]) { bx(M, 1, 9.4, s < 0 ? -18.6 : 13, s < 0 ? -13 : 18.6, 0, dead && s > 0 ? 20 : 41, 0.8, { m: dark, clip: [[0.96, 0, 0.28, dead ? 7 : 6.6]] }); if (!dead || s < 0) { bx(M, 6, 10.4, s < 0 ? -18.8 : 13.4, s < 0 ? -13.4 : 18.8, 0, 9, 0.5, { m: 'tiGun' }); if (!dead) M.sph([6.8, s * 15.8, 34], 1.7, { m: 'tiEye' }); } }
    });
    M.group('top', () => { // a grille in the roof, so a hatch behind the building still shows that it is lit
      if (dead) { bx(M, -14, -4, -10, 2, 46, 48, 0.3, { m: 'tiGun', rot: [12, -16, 8] }); return; }
      bx(M, -16, -3, -11, 11, 48.6, 51.4, 0.6, { m: dark }); bx(M, -14.6, -4.4, -9.6, 9.6, 48, 55, 0, { sub: 1, m: 'tiBore' }); bx(M, -14.6, -4.4, -9.6, 9.6, 48.4, 49.4, 0, { m: 'tiCore' });
      for (let i = 0; i < 6; i++) bx(M, -14.8, -4.2, -8.6 + i * 3.44 - 0.55, -8.6 + i * 3.44 + 0.55, 50.2, 51.6, 0.2, { m: 'tiGun' });
      M.cyl([-18, 14, 40], [-18, 14, 56], 1, 0.2, { m: 'tiGun' }); M.sph([-18, 14, 57], 2, { m: 'tiEye' });
    });
    M.group('ramp', () => { bx(M, 6, 27, -14, 14, -4, 3, 0.4, { m: dead ? 'tbSoot' : 'tiGun', clip: [[0.15, 0, 0.99, 1.4]], disp: '0.25*step(0.6,fract((P.x+P.y)*0.3))*step(0.5,fract((P.x-P.y)*0.3))' });
      if (!dead) for (const s of [-1, 1]) haz(M, 6, 26, s * 14.6 - 1.4, s * 14.6 + 1.4, -3, 2.9, 'P.x', 2.4, { clip: [[0.12, 0, 0.99, 3]] });
      else rubble(M, [[20, 11, 1.6, 3, 20, 10, 30], [15, -13, 1.4, 2.6, 4, 24, 70], [28, -4, 1, 2.2, 10, 10, 120, 'tiHaz']], 'tiChar'); });
    return M;
  }

  // ========================================================= the Redoubt =========================================================
  const WH = 50, WL = 25; // wall height, half a piece
  function wall(v) { // along x; +y is the outside
    const M = new P25Model('tb-wall' + v);
    M.group('kerb', () => { bx(M, -WL, WL, -10, 11, 0, 6, 1.2, { m: 'tbCon', disp: seams(25, 0.5) }); });
    M.group('slab', () => {
      bx(M, -WL, WL, -4.6, 5, 4, WH, 0.6, { m: 'tiBaseD', clip: [[0, 0.99, 0.12, 5.4]] });
      for (const s of [-1, 1]) { const x = s * 12.5; bx(M, x - 11.9, x + 11.9, 2, 7.6, 8, 37, 1, { m: s * (v ? -1 : 1) > 0 ? 'tiHull' : 'tiBase', clip: [[0, 0.985, 0.17, 3.4]] });
        for (const a of [-10, 10]) for (const z of [12, 32]) bolt(M, [x + a, 8.2 - z * 0.17 * 0.6, z], [0, 0.98, 0.17], 0.8); }
      haz(M, -WL, WL, 1.6, 4.9, 38.6, 44.6, 'P.x+P.z', 4);
      bx(M, -WL, WL, -5.6, 5.6, WH - 3, WH, 0.7, { m: 'tiGun' }); bx(M, -WL, WL, 4.6, 6, WH - 2.4, WH - 0.8, 0.2, { m: 'tiBrass' });
    });
    M.group('face', () => {
      if (v === 0) { bx(M, -8, -7, 4, 6.4, 9, 36, 0, { sub: 1, m: 'tiInk' }); bx(M, 4, 21, 3, 8.4, 14, 27, 0.5, { m: 'tiGun', disp: '0.7*step(0.5,fract(P.z*0.32))' }); }
      else { ledger(M, -12.4, 6.6, 22, 8, 7); bx(M, 6, 19, 3, 8, 12, 14, 0.3, { m: 'tiRust' }); }
      M.cap([-WL, 9.4, 7.4], [WL, 9.4, 7.4], 1.2, { m: 'tiRub' });
    });
    M.group('back', () => { // the inside: struts, a firing step
      for (const x of [-16, 16]) { bx(M, x - 1.8, x + 1.8, -9, -4, 0, WH - 4, 0.5, { m: 'tiGun' }); M.cap([x, -17, 2], [x, -6, 34], 1.8, { m: 'tiHullD' }); bx(M, x - 3.4, x + 3.4, -20, -13, 0, 2.4, 0.4, { m: 'tiGun' }); }
      bx(M, -WL, WL, -6, -4, 18, 21, 0.3, { m: 'tiSteel' }); bx(M, -WL, WL, -6, -4, 36, 39, 0.3, { m: 'tiSteel' });
      if (v) { bx(M, -9, 3, -8, -4, 22, 34, 0.6, { m: 'tiBase' }); M.sph([0, -8, 31], 1, { m: 'tiLamp' }); bx(M, -7.4, -2, -8.4, -7.8, 24, 31, 0.1, { m: 'tiInk' }); }
      else hose(M, [[-WL, -6.4, 28], [-10, -7, 25], [4, -7, 29], [WL, -6.4, 28]], 0.9);
    });
    M.group('wire', () => { for (let i = 0; i < 9; i++) M.tor([-22.2 + i * 5.55, 0, WH + 3.8], 4.3, 0.34, { m: 'tiSteel', rot: [0, 78, i % 2 ? 14 : -14] }); for (const x of [-18, 0, 18]) M.cap([x, 0, WH - 1], [x, 0, WH + 8], 0.6, { m: 'tiGun' }); });
    return M;
  }
  function tower() { // corner bastion, +x = outward (the fort's diagonal)
    const M = new P25Model('tb-tower');
    M.group('foot', () => { gon(M, 8, 23, 22, 0, 6, 1, { m: 'tbCon' }); gon(M, 8, 19.6, 17.6, 5, 62, 0.8, { m: 'tiBase', disp: '0.35*step(0.95,fract(P.z*0.0833))' }); });
    for (let k = 0; k < 8; k++) M.frame([0, 0, 0], [0, 0, k * 45], () => M.group('s' + k, () => { bx(M, 15.4, 18.6, -5.2, 5.2, 10, 40, 0.6, { m: k & 1 ? 'tiHull' : 'tiHullD', clip: [[0.995, 0, 0.05, 1.5]] }); bolt(M, [17.9, 3.6, 36], [1, 0, 0], 0.7, {}); bolt(M, [17.9, -3.6, 14], [1, 0, 0], 0.7, {});
      if (k % 2 === 0) bx(M, 15.6, 19.2, -3.6, 3.6, 24, 27, 0.2, { m: 'tiInk' }); }));
    M.group('haz', () => { gon(M, 8, 19.2, 19, 44, 49, 0.3, { m: 'tiHaz' }); gon(M, 8, 19.35, 19.15, 43.9, 49.1, 0.3, { m: 'tiInk', disp: '0.2*step(0.5,fract(atan(P.y,P.x)*1.9099+P.z*0.1))' }); });
    M.group('head', () => {
      gon(M, 8, 18, 24, 56, 63, 0.6, { m: 'tiHullD' }); gon(M, 8, 24, 24.4, 62, 74, 0.8, { m: 'tiHull' }); gon(M, 8, 24.8, 24.8, 72.4, 74.4, 0.3, { m: 'tiBrass' }); gon(M, 8, 20.6, 20.6, 65, 90, 0, { sub: 1, m: 'tiInk' });
      for (let k = 0; k < 4; k++) M.box(pol(22, k * TAU / 4, 74), [3, 3.4, 4], 0, { sub: 1, m: 'tiInk', rot: [0, 0, k * 90] });
      gon(M, 8, 20, 20, 62, 66, 0, { m: 'tiGun', disp: '0.3*step(0.5,fract(P.x*0.3))' });
    });
    M.group('gun', () => { // an automatic lamp and optic on a post
      M.cyl([0, 0, 64], [0, 0, 84], 4.4, 0.6, { m: 'tiHullD' }); bx(M, -8, 8, -7, 7, 82, 94, 1.4, { m: 'tiHull', clip: [[0.8, 0, 0.6, 8.4]] }); bx(M, -8.4, 5, -7.4, 7.4, 86, 87.6, 0.2, { m: 'tiBrass' });
      M.cyl([6, 0, 87], [11, 0, 87], 4.6, 0.6, { m: 'tiGun' }); M.cyl([10, 0, 87], [11.6, 0, 87], 3.6, 0.2, { m: 'tiEye' });
      M.cap([-5, 5, 92], [-7, 6, 112], 0.6, { m: 'tiGun' }); M.sph([-7, 6, 113], 1.7, { m: 'tiEye' });
    });
    return M;
  }
  const GZ = 74;
  function gatePost() { const M = new P25Model('tb-post');
    M.group('p', () => { bx(M, -11, 11, -11, 11, 0, 7, 1.2, { m: 'tbCon' }); bx(M, -7.6, 7.6, -7.6, 7.6, 5, GZ, 1, { m: 'tiHull' }); for (const z of [30, 54]) bx(M, -8.2, 8.2, -8.2, 8.2, z, z + 2.4, 0.3, { m: 'tiBrass' });
      haz(M, -8.4, 8.4, -8.4, 8.4, 9, 25, 'P.x+P.y+P.z', 4); bx(M, -9, 9, -9, 9, GZ - 3, GZ + 1, 0.6, { m: 'tiHullD' }); });
    M.group('l', () => { bx(M, -5, 5, 7, 9.4, 38, 48, 0.5, { m: 'tiGun' }); M.sph([0, 9, 43], 2.4, { m: 'tiLamp' }); for (const s of [-1, 1]) for (const z of [36, 50, 64]) bolt(M, [s * 5.6, 7.5, z], [0, 1, 0], 0.7); M.cyl([0, 0, GZ], [0, 0, GZ + 5], 3.2, 0.5, { m: 'tiGun' }); M.sph([0, 0, GZ + 6], 2.6, { m: 'tiEye' }); });
    return M; }
  function gantry() { // over the gate, along x between two posts 88 apart; +y is the outside
    const M = new P25Model('tb-gantry'), h = 43;
    M.group('b', () => { for (const y of [-5, 5]) for (const z of [62, 72]) M.cap([-h, y, z], [h, y, z], 1.3, { m: 'tiGun' });
      for (let i = 0; i < 6; i++) { const a = -h + i * h / 3, b = a + h / 6, c = b + h / 6; for (const y of [-5, 5]) { M.cap([a, y, 62], [b, y, 72], 0.9, { m: 'tiGun' }); M.cap([b, y, 72], [c, y, 62], 0.9, { m: 'tiGun' }); } } });
    M.group('deck', () => { bx(M, -h, h, -5.4, 5.4, 72, 74, 0.3, { m: 'tiHullD', disp: '0.3*step(0.5,fract(P.x*0.2))' }); haz(M, -h, h, 5, 6.8, 59.6, 63, 'P.x+P.z', 3); });
    M.group('sign', () => { ledger(M, 0, 6.4, 71, 17, 6.4); for (const s of [-1, 1]) { bx(M, s * 30 - 5, s * 30 + 5, 4, 8, 64, 70, 0.6, { m: 'tiGun' }); bx(M, s * 30 - 4, s * 30 + 4, 7, 8.6, 65, 69, 0.3, { m: 'tiLamp' }); } });
    return M;
  }
  function yard(i) { const M = new P25Model('tb-yard' + i); // stores along the inside of the wall
    if (i === 0) { const c = (x, y, z, m, r) => M.frame([x, y, 0], [0, 0, r], () => M.group('c' + x + z, () => { bx(M, x - 9, x + 9, y - 7, y + 7, z, z + 13, 0.7, { m }); bx(M, x - 9.4, x - 6, y - 7.4, y + 7.4, z, z + 13.3, 0.3, { m: 'tiHullD' }); bx(M, x + 6, x + 9.4, y - 7.4, y + 7.4, z, z + 13.3, 0.3, { m: 'tiHullD' }); bx(M, x - 3, x + 3, y + 6.6, y + 7.8, z + 4, z + 9, 0.2, { m: 'tiBrass' }); bx(M, x - 9.2, x + 9.2, y - 7.2, y + 7.2, z + 10, z + 10.7, 0, { m: 'tiInk' }); }));
      c(-10, 0, 0, 'tiBase', 5); c(12, 2, 0, 'tiHull', -8); c(-2, 0, 13.2, 'tiBase', 14); }
    else if (i === 1) { for (const [x, y, m] of [[-13, 0, 'tiRed'], [-2, -5, 'tiHullD'], [-1, 6, 'tiRed']]) M.group('d' + x, () => { M.cyl([x, y, 0], [x, y, 19], 5.4, 0.7, { m }); for (const z of [5, 12]) M.tor([x, y, z], 5.4, 0.5, { m: 'tiGun' }); M.cyl([x + 2, y, 18.6], [x + 2, y, 19.8], 1.2, 0.2, { m: 'tiSteel' }); });
      M.group('g', () => { bx(M, 7, 27, -8, 8, 3, 21, 1, { m: 'tiBase' }); bx(M, 6, 28, -9, 9, 0, 4, 0.6, { m: 'tiGun' }); bx(M, 10, 20, 7, 8.8, 7, 17, 0.3, { m: 'tiGun', disp: '0.6*step(0.5,fract(P.x*0.5))' }); M.cyl([23, -3, 20], [23, -3, 34], 1.9, 0.3, { m: 'tiGun' }); M.sph([24, 8.4, 15], 1.2, { m: 'tiLamp' }); haz(M, 6.8, 27.2, 7.4, 8.6, 18, 20.6, 'P.x+P.z', 2.2); hose(M, [[7, 5, 8], [3, 9, 1], [-6, 14, 0.8], [-16, 12, 0.8]], 0.9); }); }
    else { M.group('s', () => { for (const [x, y, z] of [[-12, -3, 0], [-4, -3, 0], [4, -3, 0], [12, -3, 0], [-8, -3, 0], [0, -3, 0], [8, -3, 0]]) { M.cyl([x, y, 3], [x, y, 20], 3.4, 0.5, { m: 'tiBase' }); M.cone([x, y, 20], [x, y, 27], 3.1, 0.7, { m: 'tiRed' }); M.cyl([x, y, 17], [x, y, 18.4], 3.6, 0.1, { m: 'tiBrass' }); } bx(M, -17, 17, -8, 2, 0, 3.4, 0.4, { m: 'tiGun' }); bx(M, -17, 17, 1, 2.4, 9, 11.4, 0.3, { m: 'tiHaz' }); for (const s of [-1, 1]) bx(M, s * 16.5 - 1, s * 16.5 + 1, -8, 2.4, 0, 14, 0.3, { m: 'tiGun' }); }); }
    return M; }

  // ======================================================= the installations =======================================================
  function flakBase() { const M = new P25Model('tb-flakbase');
    M.group('pad', () => { gon(M, 8, 47, 45, 0, 5, 0.8, { m: 'tbCon', disp: '0.35*step(0.96,fract(P.x*0.05))' }, TAU / 16); gon(M, 8, 41, 40.6, 4, 6.4, 0.3, { m: 'tiHaz' }, TAU / 16); gon(M, 8, 41.2, 40.8, 4, 6.5, 0.3, { m: 'tiInk', disp: '0.2*step(0.5,fract((P.x+P.y)*0.09))' }, TAU / 16); gon(M, 8, 36, 35.6, 5, 7.4, 0.4, { m: 'tiGun', disp: '0.25*step(0.6,fract((P.x+P.y)*0.22))*step(0.5,fract((P.x-P.y)*0.22))' }, TAU / 16); });
    M.group('ped', () => { M.cyl([0, 0, 6], [0, 0, 20], 21, 1.4, { m: 'tiBase' }); M.cyl([0, 0, 18], [0, 0, 23], 18.6, 0.6, { m: 'tiGun', disp: '-0.5*step(0.5,fract(atan(P.y,P.x)*5.093))' }); for (let i = 0; i < 12; i++) bolt(M, pol(19.6, (i + 0.5) / 12 * TAU, 19.6), [0, 0, 1], 0.9); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; M.box(pol(23, a, 11), [4, 1.6, 5.6], 0.4, { m: 'tiHullD', rot: [0, 0, a / D2R], clip: [[0.7, 0, 0.7, 3.6]] }); } });
    for (const s of [-1, 1]) M.group('ammo' + s, () => { bx(M, s * 30 - 9, s * 30 + 9, 18, 30, 5, 21, 0.8, { m: 'tiBase' }); bx(M, s * 30 - 9.4, s * 30 + 9.4, 17.6, 30.4, 18, 22, 0.6, { m: 'tiHullD' }); bx(M, s * 30 - 5, s * 30 + 5, 29.6, 30.8, 8, 15, 0.2, { m: 'tiRed' }); M.sph([s * 30 + 6, 30.4, 16], 1, { m: 'tiLamp' });
      M.box([s * 21, 19, 20], [7, 2.6, 1.3], 0.4, { m: 'tiBrass', rot: [0, s * -16, s * 38], disp: '0.45*step(0.5,fract(P.x*0.6))' });
      M.cyl([s * 36, -16, 5], [s * 36, -16, 28], 1.3, 0.2, { m: 'tiGun' }); M.sph([s * 36, -16, 29.6], 2.2, { m: 'tiEye' }); });
    return M; }
  const FE = 52 * D2R, FP = [2, 0, 50], FL = 46, FU = [Math.cos(FE), 0, Math.sin(FE)], fat = (u, y, v = 0) => [FP[0] + FU[0] * u - FU[2] * v, y, FP[2] + FU[2] * u + FU[0] * v], FY = [-20.5, -13.5, 13.5, 20.5];
  function flakBarrel(M, y, L) { M.cyl(fat(-10, y), fat(12, y), 3.6, 0.6, { m: 'tiHullD' }); M.cyl(fat(8, y), fat(L - 6, y), 1.9, 0.2, { m: 'tiGun' }); M.cyl(fat(12, y), fat(22, y), 2.9, 0.3, { m: 'tiSteel', disp: '0.5*step(0.5,fract(dot(P,vec3(0.616,0.0,0.788))*0.6))' }); M.cyl(fat(L - 8, y), fat(L, y), 3.1, 0.5, { m: 'tiGun' }); M.cyl(fat(L - 5.6, y), fat(L - 4.4, y), 3.3, 0, { m: 'tiBrass' }); M.cyl(fat(L - 3, y), fat(L + 2, y), 1.5, 0, { sub: 1, m: 'tiBore' }); }
  function flak() { const M = new P25Model('tb-flak');
    M.group('table', () => { M.cyl([0, 0, 22], [0, 0, 27], 19, 1, { m: 'tiHull' }); M.cyl([0, 0, 24], [0, 0, 25.4], 19.4, 0.2, { m: 'tiBrass' }); bx(M, -13, 13, -9, 9, 26, 34, 1, { m: 'tiHullD' }); });
    M.group('cheeks', () => { bx(M, -13, 12, 6.6, 10.4, 26, 58, 1.2, { m: 'tiHull', sym: 1, clip: [[0.85, 0, 0.53, 12.6], [-0.8, 0, 0.6, 13]] }); M.cyl([2, 10, 50], [2, 12.4, 50], 5, 0.6, { m: 'tiGun', sym: 1 }); bolt(M, [-7, 10.4, 34], [0, 1, 0], 1, { sym: 1 }); bolt(M, [6, 10.4, 34], [0, 1, 0], 1, { sym: 1 }); M.cyl([2, -24, 50], [2, 24, 50], 2.7, 0.4, { m: 'tiGun' }); });
    M.group('cradle', () => { M.box(fat(0, 0, 0), [15, 6.4, 6], 1.2, { m: 'tiHullL', rot: [0, -52, 0] }); M.box(fat(6, 0, 6.4), [6, 4, 1.2], 0.4, { m: 'tiBrass', rot: [0, -52, 0], disp: '0.3*step(0.5,fract(P.y*0.5))' }); M.cyl(fat(14, 0), fat(18, 0), 4.2, 0.6, { m: 'tiGun' }); M.cyl(fat(17, 0), fat(18.8, 0), 3.2, 0.2, { m: 'tiEye' }); M.cap([-10, 0, 30], fat(-8, 0, -3), 2, { m: 'tiSteel' }); });
    for (const y of FY) M.group('b' + y, () => flakBarrel(M, y, FL));
    M.group('boxes', () => { for (const s of [-1, 1]) { M.box(fat(-9, s * 17), [6, 8.4, 6.4], 1, { m: 'tiBase', rot: [0, -52, 0] }); M.box(fat(-9, s * 17), [1.4, 8.8, 6.8], 0.3, { m: 'tiHaz', rot: [0, -52, 0] }); } });
    M.group('shield', () => { for (const s of [-1, 1]) M.box([15, s * 13, 38], [1.3, 7.6, 10], 0.6, { m: 'tiHull', rot: [0, -14, s * 16] }); for (const s of [-1, 1]) M.box([17.6, s * 13.4, 30], [1.2, 7, 1.6], 0.2, { m: 'tiHaz', rot: [0, -14, s * 16] }); });
    M.group('radar', () => { M.cyl([-15, 0, 30], [-15, 0, 60], 1.8, 0.3, { m: 'tiGun' }); M.ell([-16, 0, 64], [4, 11, 6], { m: 'tiHullL' }); M.ell([-11, 0, 65], [5.6, 10, 5.4], { sub: 1, m: 'tiHullD' }); M.cap([-15, 0, 64], [-9, 0, 66], 0.6, { m: 'tiGun' }); M.sph([-8.6, 0, 66.2], 1.3, { m: 'tiEye' }); });
    return M; }
  function flakDead() { const M = new P25Model('tb-flakx');
    M.group('pad', () => { gon(M, 8, 47, 45, 0, 5, 0.8, { m: 'tbConD' }, TAU / 16); M.sph([14, 14, 9], 17, { sub: 1, m: 'tbSoot', disp: torn(3, 0.2) + '9.0' }); M.ell([14, 14, -3], [15, 14, 4], { m: 'tbSoot' }); gon(M, 8, 41, 40.6, 4, 5.8, 0.3, { m: 'tiInk', disp: torn(5, 0.12) + '6.0' }, TAU / 16); });
    M.group('ped', () => { M.cyl([-4, -4, 4], [-4, -4, 19], 20, 1.2, { m: 'tiChar' }); M.sph([8, 10, 18], 14, { sub: 1, m: 'tbSoot', disp: torn(8, 0.25) + '9.0' }); M.cyl([-4, -4, 12], [-4, -4, 24], 15, 0, { sub: 1, m: 'tbSoot' }); M.ell([-4, -4, 10], [12, 12, 4], { m: 'tiEmber', disp: '(fbm(P*0.4)-0.5)*5.0' }); });
    M.group('tur', () => { M.box([-13, 2, 27], [15, 7, 7], 1.2, { m: 'tiChar', rot: [16, 28, 20] }); M.box([-20, -12, 24], [12, 2, 12], 0.8, { m: 'tiChar', rot: [24, 10, 30] }); M.cyl([-10, 10, 30], [32, 28, 8], 2.1, 0.3, { m: 'tiGun' }); M.cyl([28, 26.3, 10], [33, 28.4, 7.4], 3.2, 0.4, { m: 'tiGun' }); M.cyl([-12, 16, 28], [18, 40, 5], 2.1, 0.3, { m: 'tiGun' }); M.chain([[-14, -8, 30], [4, -20, 36], [16, -24, 26]], [2.1, 2, 1.8], { m: 'tiGun' }); M.cyl([-30, -20, 6], [-34, 12, 6.6], 2.1, 0.3, { m: 'tiGun' }); });
    rubble(M, [[34, 8, 6, 3, 10, 20, 40, 'tiHaz'], [30, -18, 7, 3.4, 20, 6, 80], [-34, 24, 7, 4, 0, 14, 30, 'tiBaseD'], [44, 26, 2, 3, 14, 6, 10], [4, 46, 2, 3.4, 8, 18, 70], [-44, -4, 6, 2.4, 0, 10, 20, 'tiBrass'], [24, 38, 3, 2.6, 30, 0, 10]], 'tiChar');
    return M; }

  function pit(dead) { const M = new P25Model('tb-pit' + dead);
    M.group('floor', () => { M.cyl([0, 0, 0], [0, 0, 2.4], 37, 0.5, { m: dead ? 'tbConD' : 'tbCon', disp: '0.4*step(0.96,fract(atan(P.y,P.x)*1.2732))' }); if (dead) M.ell([2, 2, 2], [20, 18, 2.4], { m: 'tbSoot', disp: '(fbm(P*0.3)-0.5)*4.0' }); });
    for (let k = 0; k < 10; k++) { const a = (k + 0.5) / 10 * 360, gone = dead && (k === 1 || k === 2 || k === 6); M.frame([0, 0, 0], [0, 0, a], () => M.group('r' + k, () => { // the blast ring: leaning steel plates on concrete feet
      bx(M, 34, 44, -12.6, 12.6, 0, 5, 1, { m: dead ? 'tbConD' : 'tbCon' }); if (gone) { M.box([40, 2, 6], [6, 10, 1.3], 0.3, { m: 'tiChar', rot: [6, 10, 12] }); return; }
      M.box([39.4, 0, 12.5], [1.8, 11.9, 9.6], 0.6, { m: dead ? 'tiChar' : k & 1 ? 'tiHull' : 'tiBase', rot: [0, 13, 0] }); M.box([41.8, 0, 21.6], [2.5, 12, 1.1], 0.3, { m: dead ? 'tiChar' : 'tiBrass', rot: [0, 13, 0] });
      for (const y of [-8, 8]) M.cap([45.5, y, 3], [41.4, y, 15], 1.2, { m: 'tiGun' }); if (!dead && k % 3 === 0) bx(M, 35.4, 38.4, -7, 7, 6, 9, 0.2, { m: 'tiHaz', rot: [0, 13, 0] }); })); }
    if (!dead) { M.group('rack', () => { bx(M, -30, -10, -29, -20, 2, 6, 0.4, { m: 'tiGun' }); for (let i = 0; i < 4; i++) { const x = -27.4 + i * 5; M.cyl([x, -24.4, 5], [x, -24.4, 21], 2.2, 0.4, { m: 'tiBase' }); M.cone([x, -24.4, 21], [x, -24.4, 26], 2, 0.5, { m: 'tiRed' }); M.cyl([x, -24.4, 17], [x, -24.4, 18], 2.35, 0, { m: 'tiBrass' }); } bx(M, -30, -10, -21, -19.8, 11, 13, 0.2, { m: 'tiHaz' }); });
      M.group('post', () => { M.cyl([27, -22, 2], [27, -22, 34], 1.4, 0.2, { m: 'tiGun' }); M.sph([27, -22, 35.6], 2.3, { m: 'tiEye' }); bx(M, 22, 32, -26, -20, 2, 14, 0.6, { m: 'tiHullD' }); M.sph([25, -19.8, 10], 0.9, { m: 'tiLamp' }); }); }
    else { M.group('tube', () => { M.cyl([-8, -6, 7], [24, 14, 13], 7, 0.6, { m: 'tiChar' }); M.cyl([16, 9, 11.5], [30, 17.8, 14], 5.2, 0, { sub: 1, m: 'tbSoot' }); M.box([-12, -2, 7], [11, 11, 3], 0.6, { m: 'tiChar', rot: [14, 12, 30] }); M.ell([-4, 10, 4], [10, 7, 3], { m: 'tiEmber', disp: '(fbm(P*0.4)-0.5)*4.0' }); }); rubble(M, [[20, -14, 4, 3.4, 20, 12, 30], [-22, 16, 4, 3, 10, 24, 80, 'tiHaz'], [34, 38, 2, 3, 10, 0, 40], [6, 46, 2, 2.6, 24, 10, 10], [-24, -22, 5, 3, 0, 40, 10, 'tiRed']], 'tiChar'); }
    return M; }
  const TE = 63 * D2R, TP = [-4, 0, 17], TL = 47, TU = [Math.cos(TE), 0, Math.sin(TE)], tat = (u, y = 0, v = 0) => [TP[0] + TU[0] * u - TU[2] * v, y, TP[2] + TU[2] * u + TU[0] * v];
  function tube() { const M = new P25Model('tb-tube');
    M.group('table', () => { M.cyl([0, 0, 2], [0, 0, 7], 20, 0.8, { m: 'tiHullD' }); M.cyl([0, 0, 6], [0, 0, 8.4], 17, 0.4, { m: 'tiGun', disp: '-0.4*step(0.5,fract(atan(P.y,P.x)*4.456))' }); bx(M, -13, 9, 9, 13.4, 7, 33, 1, { m: 'tiHull', sym: 1, clip: [[0.8, 0, 0.6, 9], [-0.86, 0, 0.5, 9.6]] }); bx(M, -8, 4, 13, 14.2, 11, 19, 0.3, { m: 'tiHullD', sym: 1 }); M.cyl(tat(6, 8.6), tat(6, 15.4), 4, 0.6, { m: 'tiGun', sym: 1 }); for (const x of [-9, 5]) bolt(M, [x, 13.4, 10], [0, 1, 0], 0.9, { sym: 1 }); });
    M.group('tube', () => { M.sph(tat(-3), 8.6, { m: 'tiGun' }); M.cyl(tat(-2), tat(TL - 2), 7.4, 0.6, { m: 'tiHull' }); M.cyl(tat(9), tat(13), 8.6, 0.6, { m: 'tiGun' }); M.cyl(tat(26), tat(28.4), 8.1, 0.3, { m: 'tiBrass' }); M.cyl(tat(30), tat(37), 7.7, 0.1, { m: 'tiHaz' }); M.cyl(tat(29.9), tat(37.1), 7.85, 0.1, { m: 'tiInk', disp: '0.25*step(0.5,fract(P.y*0.14+dot(P,vec3(0.454,0.0,0.891))*0.09))' }); M.cyl(tat(TL - 5), tat(TL), 8.8, 0.9, { m: 'tiGun' }); M.cyl(tat(TL - 14), tat(TL + 4), 5.9, 0, { sub: 1, m: 'tiBore' }); });
    M.group('rec', () => { for (const s of [-1, 1]) { M.cyl(tat(4, s * 5, 8), tat(25, s * 5, 8), 2.3, 0.4, { m: 'tiGun' }); M.cyl(tat(24, s * 5, 8), tat(31, s * 5, 8), 1.2, 0.2, { m: 'tiSteel' }); } M.cyl([-6, -14, 24], [-6, -17.4, 24], 4.4, 0.4, { m: 'tiRed' }); M.cyl([-6, -17, 24], [-6, -18.4, 24], 1.4, 0.2, { m: 'tiSteel' }); bx(M, -17, -10, -6, 6, 8, 20, 0.7, { m: 'tiBase' }); eye(M, [-3, 11.4, 33], [0.5, 0, 0.86], 2); });
    return M; }

  const LZ = 128; // the pylon's lamp
  function pylon(dead) { const M = new P25Model('tb-pylon' + dead), top = dead ? 46 : 112, w = z => 16 - z * 0.075;
    M.group('feet', () => { bx(M, -22, 22, -22, 22, 0, 4, 1, { m: dead ? 'tbConD' : 'tbCon' }); for (const x of [-16, 16]) for (const y of [-16, 16]) { bx(M, x - 5, x + 5, y - 5, y + 5, 3, 9, 0.7, { m: 'tiHaz' }); M.box([x, y, 6], [5.12, 5.12, 3.1], 0.7, { m: 'tiInk', disp: '0.2*step(0.5,fract((P.x+P.y+P.z)*0.16))' }); } });
    const tiers = dead ? [[6, 46]] : [[6, 42], [42, 78], [78, 112]];
    tiers.forEach(([a, b], t) => M.group('t' + t, () => { const A = w(a), B = w(b); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) M.cone([x * A, y * A, a], [x * B, y * B, b], 1.9, 1.7, { m: dead ? 'tiChar' : 'tiHull' });
      for (const s of [-1, 1]) { M.cap([-A, s * A, a], [B, s * B, b], 0.9, { m: 'tiGun' }); M.cap([A, s * A, a], [-B, s * B, b], 0.9, { m: 'tiGun' }); M.cap([s * A, -A, a], [s * B, B, b], 0.9, { m: 'tiGun' }); M.cap([s * A, A, a], [s * B, -B, b], 0.9, { m: 'tiGun' }); M.cap([-B, s * B, b], [B, s * B, b], 1.1, { m: 'tiBrass' }); M.cap([s * B, -B, b], [s * B, B, b], 1.1, { m: 'tiBrass' }); } }));
    if (dead) { M.group('fall', () => { // the upper half lies toward the camera's right
        for (const [y, z] of [[-6, 0], [6, 0], [-6, 11], [6, 11]]) M.cap([10, 14 + y * 0.6, 44 + z * 0.4], [74, 38 + y, 4 + z * 0.8], 1.7, { m: 'tiChar' }); for (let i = 0; i < 5; i++) { const q = i / 5, r = (i + 1) / 5, X = u => 10 + 64 * u, Y = u => 14 + 24 * u, Z = u => 44 - 40 * u; M.cap([X(q), Y(q) + 5, Z(q)], [X(r), Y(r) + 5, Z(r) + 8], 0.9, { m: 'tiGun' }); M.cap([X(q), Y(q) + 5, Z(q) + 8], [X(r), Y(r) + 5, Z(r)], 0.9, { m: 'tiGun' }); }
        M.cyl([72, 40, 9], [84, 46, 10], 9, 1, { m: 'tiChar' }); M.cyl([82, 45, 9.8], [86, 47, 10], 7, 0, { sub: 1, m: 'tbSoot' }); M.box([66, 40, 7], [6, 9, 5], 0.8, { m: 'tiChar', rot: [10, 20, 24] }); });
      rubble(M, [[26, 26, 2, 3, 10, 14, 30], [50, 52, 1.6, 2.6, 20, 0, 60, 'tiHaz'], [-26, 20, 2, 3, 0, 20, 100], [88, 34, 1.4, 2.2, 12, 8, 20, 'tiBrass']], 'tiChar'); return M; }
    M.group('ladder', () => { for (const x of [-2.6, 2.6]) M.cap([x, 17.6, 4], [x, 8.6, 112], 0.55, { m: 'tiSteel' }); for (let i = 0; i < 13; i++) { const z = 10 + i * 7.8; M.cap([-2.6, 17.6 - (z - 4) / 12, z], [2.6, 17.6 - (z - 4) / 12, z], 0.42, { m: 'tiSteel' }); } });
    M.group('deck', () => { bx(M, -14, 14, -14, 14, 111, 114.4, 0.6, { m: 'tiHullD' }); haz(M, -14.4, 14.4, -14.4, 14.4, 112, 114, 'P.x+P.y', 2.6); for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) M.cap([x * 13, y * 13, 114], [x * 13, y * 13, 123], 0.6, { m: 'tiGun' }); for (const s of [-1, 1]) { M.cap([-13, s * 13, 122.6], [13, s * 13, 122.6], 0.6, { m: 'tiGun' }); M.cap([s * 13, -13, 122.6], [s * 13, 13, 122.6], 0.6, { m: 'tiGun' }); } M.cyl([0, 0, 113], [0, 0, 119], 5, 0.6, { m: 'tiGun' }); });
    M.group('cab', () => { bx(M, -19, -9, -8, 8, 2, 30, 0.8, { m: 'tiBase' }); bx(M, -20, -8, 7, 8.6, 6, 26, 0.3, { m: 'tiHullD' }); M.sph([-11, 8.8, 23], 1, { m: 'tiEye' }); });
    return M; }
  function lamp(on) { const M = new P25Model('tb-lamp' + on); // the head: turns with the sweep
    M.group('yoke', () => { M.cyl([0, 0, 118], [0, 0, 121], 7, 0.6, { m: 'tiHullD' }); bx(M, -3.4, 3.4, 10, 12.4, 119, LZ + 4, 0.7, { m: 'tiHull', sym: 1 }); bx(M, -3.4, 3.4, -12, 12, 119, 121.6, 0.5, { m: 'tiHull' }); M.cyl([0, 9, LZ], [0, 14, LZ], 2.6, 0.4, { m: 'tiGun', sym: 1 }); });
    M.frame([0, 0, LZ], [0, 12, 0], () => M.group('drum', () => { M.cyl([-9, 0, LZ], [10, 0, LZ], 9, 1.2, { m: 'tiHullL' }); M.cyl([8, 0, LZ], [12, 0, LZ], 10, 0.6, { m: 'tiGun' }); M.cyl([10, 0, LZ], [16, 0, LZ], 8.2, 0, { sub: 1, m: 'tiInk' }); M.cyl([8, 0, LZ], [10.8, 0, LZ], 8, 0.2, { m: on ? 'tbBeam' : 'tbLens' }); for (const y of [-4, 0, 4]) bx(M, 10.6, 11.8, y - 0.4, y + 0.4, LZ - 8.2, LZ + 8.2, 0, { m: 'tiGun' });
      M.cyl([-13, 0, LZ], [-8, 0, LZ], 6.6, 1, { m: 'tiHullD', disp: '0.5*step(0.5,fract(P.x*0.5))' }); M.cyl([0, 0, LZ], [1.6, 0, LZ], 9.4, 0.2, { m: 'tiBrass' }); bx(M, -6, 4, -3, 3, LZ + 8.4, LZ + 12, 0.5, { m: 'tiBase' }); if (on) M.sph([5, 0, LZ + 10.4], 1.7, { m: 'tiEye' }); }));
    return M; }
  function con(st) { const M = new P25Model('tb-con' + st), dead = st === 2; // 0 live, 1 hacked, 2 wrecked; it always faces the camera
    M.group('b', () => { bx(M, -13, 13, -9, 11, 0, 4, 0.7, { m: 'tbCon' }); bx(M, -10, 10, -7, 7, 3, 27, 0.9, { m: dead ? 'tiChar' : 'tiHull' }); bx(M, -7, 7, 6.4, 7.8, 7, 21, 0.3, { m: dead ? 'tiChar' : 'tiBaseD', disp: '0.4*step(0.5,fract(P.z*0.4))' }); M.box([0, 4, 28], [11, 7, 1.6], 0.5, { m: dead ? 'tiChar' : 'tiHullD', rot: [-28, 0, 0] }); if (dead) M.sph([7, 6, 27], 8, { sub: 1, m: 'tbSoot', disp: torn(4, 0.4) + '6.0' }); });
    M.group('s', () => { if (dead) { M.ell([5, 3, 20], [4, 3, 2], { m: 'tiEmber' }); hose(M, [[4, 4, 24], [9, 9, 26], [12, 12, 18]], 0.7); return; }
      bx(M, -11, 11, -7.6, -4, 28, 47, 0.9, { m: 'tiHullD' }); bx(M, -9, 9, -4.6, -3.6, 31, 44.6, 0.3, { m: st ? 'tbOk' : 'tiLamp', disp: '0.8*step(0.55,fract(P.z*0.42))*step(0.3,fract(P.x*0.19+floor(P.z*0.42)*0.31))' }); bx(M, -9, 9, -4.7, -3.9, 31, 44.6, 0.2, { m: 'tiInk' });
      for (let i = 0; i < 5; i++) M.box([-6.4 + i * 3.2, 5, 29.6], [1.1, 1.8, 1.1], 0.3, { m: i === 2 ? (st ? 'tbOk' : 'tiEye') : 'tiSteel', rot: [-28, 0, 0] }); haz(M, -10.3, 10.3, 6.9, 7.5, 22.4, 25, 'P.x+P.z', 2); M.cyl([9, -6, 44], [9, -6, 58], 0.6, 0.1, { m: 'tiGun' }); M.sph([9, -6, 59], 1.5, { m: st ? 'tbOk' : 'tiEye' }); });
    M.group('c', () => hose(M, [[10, 0, 6], [16, 2, 1], [24, -3, 0.9]], 1));
    return M; }

  // ==================================================== the Dead Circuit's fences ====================================================
  function fence(st) { const M = new P25Model('tb-fence' + st); // one of nine blocks, 18 along y, +x = the outside; 0 whole, 1 beaten, 2 down
    const h = 9.3; if (st === 2) { bx(M, -9, 9, -h, h, 0, 4, 0.8, { m: 'tbConD' }); M.box([10, 2, 4], [8, 7, 1.4], 0.4, { m: 'tiChar', rot: [12, 14, 26] }); bx(M, -3, 3, -7, -3, 3, 12, 0.3, { m: 'tiChar', disp: torn(3, 0.5) + '4.0' }); M.chain([[0, 5, 3], [1, 6, 11], [5, 5, 15]], [1, 0.9, 0.7], { m: 'tiGun' }); M.ell([-4, 0, 4], [3.6, 5, 1.6], { m: 'tiEmber' }); return M; }
    bx(M, -10, 10, -h, h, 0, 5, 0.9, { m: 'tbCon' }); bx(M, -5.4, 5.4, -h, h, 4, 44, 0.7, { m: 'tiHullD' });
    bx(M, 3, 8, -h + 0.4, h - 0.4, 8, 39, 0.9, { m: 'tiHull', clip: [[0.97, 0, 0.24, 3]] }); bx(M, -7.4, -3, -h + 0.4, h - 0.4, 8, 39, 0.9, { m: 'tiBase' });
    for (const s of [1, -1]) for (const y of [1, -1]) M.box([s > 0 ? 8.4 : -7.4, y * 3.6, 24], [0.9, 5.2, 2.2], 0.2, { m: 'tiHaz', rot: [y * 42, s > 0 ? -14 : 0, 0] });
    bx(M, -6.4, 6.4, -h, h, 41.4, 45, 0.6, { m: 'tiGun' }); bx(M, 5.4, 6.8, -h, h, 42.4, 43.8, 0.2, { m: 'tiBrass' }); M.sph([0, 0, 45.4], 1.5, { m: 'tiEye' });
    if (st === 1) { M.sph([10, 3, 33], 6, { sub: 1, m: 'tbSoot', disp: torn(2, 0.5) + '5.0' }); M.sph([-9, -4, 20], 5, { sub: 1, m: 'tbSoot', disp: torn(6, 0.5) + '5.0' }); M.ell([4, 3, 31], [2, 3, 3], { m: 'tiEmber' }); }
    return M; }
  function fpost(st) { const M = new P25Model('tb-fpost' + st); gon(M, 8, 14, 13.4, 0, 6, 0.8, { m: 'tbCon' }); if (st) { gon(M, 8, 9, 9, 5, 24, 0.6, { m: 'tiChar' }); M.sph([3, 4, 26], 9, { sub: 1, m: 'tbSoot', disp: torn(3, 0.4) + '7.0' }); M.ell([0, 0, 15], [5, 5, 3], { m: 'tiEmber' }); return M; }
    gon(M, 8, 9.4, 8.6, 5, 54, 0.6, { m: 'tiHull' }); gon(M, 8, 9.8, 9.7, 10, 20, 0.3, { m: 'tiHaz' }); gon(M, 8, 9.95, 9.85, 9.9, 20.1, 0.3, { m: 'tiInk', disp: '0.2*step(0.5,fract((P.x+P.z)*0.12))' }); gon(M, 8, 10.6, 10, 50, 56, 0.6, { m: 'tiHullD' }); gon(M, 8, 9.7, 9.6, 36, 38, 0.2, { m: 'tiBrass' }); M.cyl([0, 0, 55], [0, 0, 59], 4, 0.5, { m: 'tiGun' }); M.sph([0, 0, 60], 3, { m: 'tiLamp' }); return M; }

  // ================================================== floors, seen from straight above ==================================================
  function pad() { const M = new P25Model('tb-pad'); // the fabricator's apron: 3 rings of concrete slabs, drains, cable trays, spills
    M.group('a', () => { M.cyl([0, 0, -3], [0, 0, 1], 168, 0, { m: 'tbConD', disp: '(fbm(vec3(P.xy*0.05,1.0))-0.5)*46.0*smoothstep(110.0,160.0,length(P.xy))+0.6*step(0.965,fract(P.x*0.025))+0.6*step(0.965,fract(P.y*0.025))' });
      M.cyl([0, 0, -3], [0, 0, 1.8], 122, 0, { m: 'tbCon', disp: '(fbm(vec3(P.xy*0.09,5.0))-0.5)*16.0*smoothstep(100.0,122.0,length(P.xy))+0.8*step(0.97,fract(atan(P.y,P.x)*2.5465))+0.8*step(0.97,fract(length(P.xy)*0.03333))' });
      gon(M, 8, 80, 80, -3, 2.0, 0.2, { m: 'tiHaz' }); gon(M, 8, 80.2, 80.2, -3, 2.1, 0.2, { m: 'tiInk', disp: '0.25*step(0.5,fract((P.x+P.y*0.4)*0.07))' });
      gon(M, 8, 75, 75, -9, 9, 0, { sub: 1, m: 'tbConD' }); M.cyl([0, 0, -3], [0, 0, 1], 90, 0, { m: 'tiInk' }); gon(M, 8, 74, 74, -3, 2.3, 0.2, { m: 'tiGun', disp: '0.3*step(0.6,fract((P.x+P.y)*0.18))*step(0.5,fract((P.x-P.y)*0.18))+0.6*step(0.97,fract(atan(P.y,P.x)*1.2732))' }); });
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * 360; M.frame([0, 0, 0], [0, 0, a], () => M.group('d' + k, () => { bx(M, 86, 116, -4, 4, -1, 2.3, 0.2, { m: 'tiGun', disp: '0.8*step(0.5,fract(P.x*0.28+P.y*0.28))' }); if (k & 1) M.cap([112, 7, 1.6], [150, 14 + k, 1.4], 1.5, { m: 'tiRub' }); })); }
    M.group('oil', () => { for (const [x, y, r] of [[-92, 40, 15], [70, 78, 11], [96, -30, 13], [-20, -98, 16], [-66, -76, 9]]) M.ell([x, y, 1.6], [r, r * 0.7, 0.7], { m: 'tbOil', disp: '(fbm(vec3(P.xy*0.14,2.0))-0.5)*1.2' }); });
    return M; }
  function yardFloor() { const M = new P25Model('tb-yardfloor'), R = 150; // the Redoubt's yard, 300 square, wheel ruts to the middle
    M.box([0, 0, -1], [R, R, 2], 0, { m: 'tbConD', disp: '(fbm(vec3(P.xy*0.05,3.0))-0.5)*40.0*smoothstep(110.0,150.0,max(abs(P.x),abs(P.y)))+0.7*step(0.97,fract(P.x*0.02667))+0.7*step(0.97,fract(P.y*0.02667))+smoothstep(0.62,0.7,fbm(vec3(P.xy*0.035,9.0)))*1.6' });
    M.box([0, 0, -1], [48, 48, 2.2], 0.2, { m: 'tiHaz' }); M.box([0, 0, -1], [48.2, 48.2, 2.3], 0.2, { m: 'tiInk', disp: '0.25*step(0.5,fract((P.x+P.y)*0.07))' }); M.box([0, 0, 0], [45, 45, 9], 0, { sub: 1, m: 'tiInk' }); M.box([0, 0, -1], [46, 46, 1.4], 0, { m: 'tiInk' });
    M.box([0, 0, -1], [44, 44, 2.6], 0.2, { m: 'tiGun', disp: '0.3*step(0.6,fract((P.x+P.y)*0.16))*step(0.5,fract((P.x-P.y)*0.16))+0.6*step(0.97,fract(P.x*0.04545+0.5))+0.6*step(0.97,fract(P.y*0.04545+0.5))' });
    for (const [x, y, r] of [[-84, 60, 14], [78, 92, 10], [92, -72, 16], [-70, -94, 11]]) M.ell([x, y, 0.9], [r, r * 0.7, 0.8], { m: 'tbOil', disp: '(fbm(vec3(P.xy*0.14,2.0))-0.5)*1.2' });
    return M; }
  function deck() { const M = new P25Model('tb-deck'); // 12-sided steel deck, 240 across
    M.group('a', () => { gon(M, 12, 124, 124, -3, 1.2, 0.4, { m: 'tiInk' }, TAU / 24); gon(M, 12, 120, 119, -3, 2.4, 0.4, { m: 'tiHaz' }, TAU / 24); gon(M, 12, 120.2, 119.2, -3, 2.5, 0.4, { m: 'tiInk', disp: '0.25*step(0.5,fract((P.x+P.y*0.4)*0.07))' }, TAU / 24); gon(M, 12, 111, 111, -9, 9, 0, { sub: 1, m: 'tiInk' }, TAU / 24); gon(M, 12, 113, 113, -3, 1.4, 0, { m: 'tiInk' }, TAU / 24);
      gon(M, 12, 110, 110, -3, 3, 0.3, { m: 'tiHullD', disp: '0.9*step(0.955,fract(P.x*0.025+0.5))+0.9*step(0.955,fract(P.y*0.03333+0.5))+0.3*step(0.6,fract((P.x+P.y)*0.15))*step(0.5,fract((P.x-P.y)*0.15))' }, TAU / 24); });
    M.group('b', () => { M.cyl([0, 0, -2], [0, 0, 3.3], 64, 0.3, { m: 'tiGun', disp: '0.5*step(0.5,fract(length(P.xy)*0.125))*step(0.15,fract(atan(P.y,P.x)*1.9099))' }); M.cyl([0, 0, -2], [0, 0, 3.7], 46, 0.3, { m: 'tiHull', disp: '0.6*step(0.97,fract(atan(P.y,P.x)*1.2732))' }); M.tor([0, 0, 3], 55, 1.2, { m: 'tiBrass' }); });
    for (let k = 0; k < 6; k++) M.frame([0, 0, 0], [0, 0, k * 60], () => M.group('c' + k, () => { bx(M, 62, 104, -5, 5, -1, 3.6, 0.3, { m: 'tiGun', disp: '0.8*step(0.5,fract(P.x*0.2))' }); M.cap([48, 9, 3.4], [100, 9, 3.4], 1.3, { m: 'tiRub' }); for (const x of [70, 96]) bolt(M, [x, -12, 3], [0, 0, 1], 1.6); }));
    return M; }

  /* colour at 0.88; normals and heights at half size and lossless (the light pass reads heights out of them), glow at half size */
  const emit0 = window.__emit; let slim = false;
  const emit = async (file, url) => { const l = (/-([nhgs])\.webp$/.exec(file) || [])[1]; if (!slim || !/^tb-/.test(file) || l === 's') return emit0(file, url);
    const im = new Image(); im.src = url; await im.decode(); const k = l ? 2 : 1, c = p25canvas(Math.ceil(im.width / k), Math.ceil(im.height / k)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, im.width / k, im.height / k);
    return emit0(file, c.toDataURL('image/webp', l === 'n' || l === 'h' ? 1 : l === 'g' ? 0.86 : 0.88)); };
  P25SETS.tbase = o => { slim = true; window.__emit = emit;
    const N = +(o.n || 32), n16 = Math.min(16, N), one = {}, memo = (k, fn) => one[k] || (one[k] = fn()), dust = 0.2, ppu = 4, W = 4000;
    const VS = [0, 0.5, 1, null], q4 = i => (i % 4) * TAU / 4;
    const turn = (name, fn, n, meta) => ({ name, cells: n, model: () => memo(name, fn), yaw: yaw25(n), ppu, dust, maxW: W, meta });
    return p25bakeAll([
      { name: 'tb-fab', cells: 1, model: () => memo('fab', fab), yaw: () => 0, ppu, dust, meta: { stacks: CH.map(c => [c[0], c[1], c[2]]), core: [0, 0, 64], top: 126 } },
      { name: 'tb-vent', cells: n16 * 4, model: i => memo('v' + (i / n16 | 0), () => vent(VS[i / n16 | 0])), key: i => 'v' + (i / n16 | 0), yaw: i => yaw25(n16)(i % n16), ppu, dust, maxW: W, meta: { n: n16, door: [6, 0, 20], top: 52 } },
      { name: 'tb-wall', cells: 8, model: i => memo('w' + (i >> 2), () => wall(i >> 2)), key: i => 'w' + (i >> 2), yaw: q4, ppu, dust, maxW: 2048, meta: { len: 50, h: WH } },
      { name: 'tb-tower', cells: 4, model: () => memo('tw', tower), yaw: i => TAU / 8 + q4(i), ppu, dust, meta: { lamp: [-7, 6, 113], eye: [11, 0, 87] } },
      { name: 'tb-gate', cells: 5, model: i => i ? memo('ga', gantry) : memo('gp', gatePost), key: i => i ? 'g' : 'p', yaw: i => i ? q4(i - 1) : 0, ppu, dust, meta: { lamp: [0, 0, 80] } },
      { name: 'tb-yard', cells: 3, model: i => memo('y' + i, () => yard(i)), key: i => 'y' + i, yaw: () => 0, ppu, dust },
      { name: 'tb-base', cells: 3, model: i => memo('b' + i, [flakBase, () => pit(0), () => pylon(0)][i]), key: i => 'b' + i, yaw: () => 0, ppu, dust, meta: { cells: ['aa', 'mortar', 'watch'] } },
      { name: 'tb-wreck', cells: 4, model: i => memo('x' + i, [flakDead, () => pit(1), () => pylon(1), fabDead][i]), key: i => 'x' + i, yaw: () => 0, ppu, dust: 0.1, misc: { char: 0.45 }, meta: { cells: ['aa', 'mortar', 'watch', 'fab'] } },
      turn('tb-flak', flak, N, { muzzle: FY.map(y => fat(FL + 3, y).map(v => +v.toFixed(1))), eye: fat(19, 0).map(v => +v.toFixed(1)) }),
      turn('tb-tube', tube, N, { muzzle: tat(TL + 2).map(v => +v.toFixed(1)), dir: [+TU[0].toFixed(3), 0, +TU[2].toFixed(3)] }),
      { name: 'tb-lamp', cells: N + n16, model: i => i < N ? memo('l1', () => lamp(1)) : memo('l0', () => lamp(0)), key: i => i < N ? 'on' : 'off', yaw: i => i < N ? yaw25(N)(i) : yaw25(n16)(i - N), ppu, dust, maxW: W, meta: { n: N, off: n16, lamp: [13, 0, LZ - 2] } },
      { name: 'tb-con', cells: 3, model: i => memo('c' + i, () => con(i)), key: i => 'c' + i, yaw: () => 0, ppu: 5, dust, meta: { cells: ['live', 'hacked', 'dead'], screen: [0, -4, 38] } },
      { name: 'tb-fence', cells: n16 * 2 * 3, model: i => memo('f' + (i / (n16 * 2) | 0), () => fence(i / (n16 * 2) | 0)), key: i => 'f' + (i / (n16 * 2) | 0), yaw: i => yaw25(n16 * 2)(i % (n16 * 2)), ppu, dust, maxW: W, meta: { n: n16 * 2 } },
      { name: 'tb-fpost', cells: 2, model: i => memo('fp' + i, () => fpost(i)), key: i => 'p' + i, yaw: () => 0, ppu, dust, meta: { lamp: [0, 0, 60] } },
      { name: 'tb-pad', cells: 2, model: i => memo('pf' + i, [pad, yardFloor][i]), key: i => 'f' + i, yaw: () => 0, ppu: 3, pitch: 90, layers: 'c', dust: 0.45, maxW: 4000, meta: { cells: ['fab', 'fort'] } },
      { name: 'tb-deck', cells: 1, model: () => memo('dk', deck), yaw: () => 0, ppu: 4, pitch: 90, layers: 'c', dust: 0.25 },
    ], o); };
})(P25Model);
