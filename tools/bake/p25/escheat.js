/* p25 set `escheat`: the Tithe's walking foundry, the boss of mission 12, for the 2.5D view (js/09b-escheat25.js draws it).
   Bake: tools/bake/escheat25.sh (it needs with=_tithe for the shared Tithe palette and writes assets/painted/e25-*.webp).
   One model unit = 5 world units (meta.k); +x forward, +y right, z up, true heights. The machine from the ground up:
     foot, shin, thigh   one leg, joint by joint (the runtime poses them)
     hopper              the belly that hangs between the legs: hatch doors in front and at the sides (shut or open), furnace core behind
     gun                 the chin gun, on its own mount
     hull                the deck the legs hang from
     tower               furnace house, crane deck, foundry stack, mask, chimneys
     fallen, slump       burnt-out tower lying along +x in three pieces, burnt-out hull on the ground */
'use strict';
(() => {
  const D = Math.PI / 180, K = 5;
  mat25('esPane', { col: '#3a1404', rough: 0.3, det: 'none', wear: 0, emis: [0.62, 0.17, 0.02] });
  mat25('esFire', { col: '#3a1404', rough: 0.4, det: 'none', wear: 0, emis: [0.95, 0.25, 0.03] });
  mat25('esDim', { col: '#2a1206', rough: 0.5, det: 'none', wear: 0, emis: [0.34, 0.1, 0.02] });
  mat25('esSoot', { col: '#23211f', rough: 0.95, det: 'concrete', wear: 0.2 });
  const f = v => v.toFixed(3), sum = (...e) => e.join('+');
  let flat = false; // a toppled piece is no longer on its own axes, so the relief written in model axes is left out
  const rel = (...e) => flat ? undefined : sum(...e);
  const seam = (ax, at, dep = 0.22, w = 0.3) => `${f(dep)}*smoothstep(${f(w)},${f(w * 0.3)},abs(P.${ax}-(${f(at)})))`;
  const louv = (ax, per, dep = 0.35) => `${f(dep)}*smoothstep(-0.2,0.5,sin(P.${ax}*${f(Math.PI * 2 / per)}))`;
  const seams = (ax, per, off = 0, dep = 0.2, w = 0.26) => `${f(dep)}*smoothstep(${f(w)},${f(w * 0.3)},abs(mod(P.${ax}-(${f(off)}),${f(per)})-${f(per / 2)}))`;
  const rivs = (ax, per, bx, at, r = 0.42) => `-0.2*smoothstep(${f(r)},${f(r * 0.5)},length(vec2(mod(P.${ax},${f(per)})-${f(per / 2)},P.${bx}-(${f(at)}))))`;
  const oct = d => [[0.7071, 0.7071, 0, d], [0.7071, -0.7071, 0, d], [-0.7071, 0.7071, 0, d], [-0.7071, -0.7071, 0, d]];
  /* octagonal block: half sizes a (forward), b (sideways), z0..z1, c = how much the corners are cut */
  const block = (M, a, b, z0, z1, c, o) => M.box([0, 0, (z0 + z1) / 2], [a, b, (z1 - z0) / 2], 0.35, Object.assign({ clip: oct((a + b) * 0.7071 - c) }, o));
  const band = (M, a, b, z, h, c, m) => block(M, a, b, z - h, z + h, c, { m });
  function seg(M, A, B, fn) { const d = B.map((v, i) => v - A[i]), l = Math.hypot(...d), u = d.map(v => v / l), phi = Math.acos(Math.max(-1, Math.min(1, u[0]))) / D, psi = Math.atan2(u[1], -u[2]) / D;
    M.move(A, () => M.frame([0, 0, 0], [psi, 0, 0], () => M.frame([0, 0, 0], [0, phi, 0], () => fn(l)))); }
  function ram(M, a, b, r, t = 0.55, o = {}) { const at = q => a.map((v, i) => v + (b[i] - v) * q); M.cyl(a, at(t), r, 0.2, { m: 'tiGun', ...o }); M.cyl(at(t - 0.07), at(t), r * 1.25, 0.15, { m: 'tiBrass', ...o }); M.cyl(at(t), b, r * 0.55, 0, { m: 'tiSteel', ...o }); }
  /* hazard strip along y (or x) on a face that looks along +-x (or +-y) */
  function hazard(M, c, half, h, ax, sgn, n) { const face = 1 - ax, H = [0, 0, h]; H[ax] = half; H[face] = 0.25; M.box(c, H, 0.1, { m: 'tiHaz' }); const st = half * 2 / n;
    for (let i = 0; i < n; i++) { const p = c.slice(); p[ax] += -half + st * (i + 0.5); p[face] += sgn * 0.22; const b = [0, 0, h]; b[ax] = st * 0.25; b[face] = 0.12; M.box(p, b, 0, { m: 'tiInk' }); } }
  const lamp = (M, p, r = 0.55, m = 'tiEye') => { M.sph(p, r, { m }); };
  /* round furnace grate on a wall: c = centre, n = way it faces ([1,0,0] ...), r = radius */
  function grate(M, c, n, r, hot = 'esFire') { const at = q => c.map((v, i) => v + n[i] * q), side = n[0] ? 1 : 0;
    M.cyl(at(-0.6), at(0.7), r, 0.25, { m: 'tiBrass' }); M.cyl(at(0.2), at(1.0), r * 0.82, 0.05, { m: 'tiBore', sub: 1 }); M.cyl(at(-0.4), at(0.25), r * 0.82, 0, { m: hot }); if (hot === 'esFire') { const h = [r * 0.44, r * 0.44, r * 0.36]; h[1 - side] = 0.3; const p = at(0.15); p[2] -= r * 0.25; M.ell(p, h, { m: 'tiCore', k: 0.6 }); }
    const nb = Math.max(3, Math.round(r * 0.9)); for (let i = 0; i < nb; i++) { const q = -r * 0.82 + r * 1.64 * (i + 0.5) / nb, L = Math.sqrt(Math.max(0.1, r * r * 0.7 - q * q)), h = [0.22, 0.22, 0.22]; h[2] = L; const p = at(0.55); p[side] += q; M.box(p, h, 0.05, { m: 'tiGun' }); }
    const w = [0.25, 0.25, 0.25]; w[side] = r * 0.84; M.box(at(0.75), w, 0.05, { m: 'tiGun' }); }

  /* ---------- legs: the joint they hang from sits at z = J (nothing may dip under z = 0) ---------- */
  const TH = 27, SH = 60; // thigh and shin, joint to joint
  function thigh(M) { // along +x from the hip
    M.L('main').group('th', () => {
      M.cyl([0, -4.6, 0], [0, 4.6, 0], 5, 0.5, { m: 'tiGun' }); M.cyl([0, -5.4, 0], [0, 5.4, 0], 2.6, 0.3, { m: 'tiBrass' });
      M.box([TH * 0.5, 0, 0], [TH * 0.5, 2.8, 2.6], 0.6, { m: 'tiGun' });
      M.box([TH * 0.48, 0, 2.4], [TH * 0.36, 4.3, 2.8], 0.5, { m: 'tiHull', clip: [[0.8, 0, 0.6, 9.4], [-0.8, 0, 0.6, 9.4], [0, 0.8, 0.6, 4.4], [0, -0.8, 0.6, 4.4]] });
      M.box([TH * 0.48, 0, 5.1], [TH * 0.24, 1.6, 0.35], 0.1, { m: 'tiBrass' });
      for (const x of [0.28, 0.66]) M.box([TH * x, 0, 2.2], [0.7, 4.6, 3.05], 0.2, { m: 'tiHullD' });
      for (const s of [-1, 1]) ram(M, [2.5, s * 3, -3.4], [TH - 1, s * 3, -2.6], 1.15); });
  }
  function shin(M) { // along +x from the knee down to the ankle; +z = the outer face (the bake turns it over: a leg that hangs inward shows its -z side)
    M.L('main').group('kn', () => {
      M.cyl([0, -4.9, 0], [0, 4.9, 0], 4.9, 0.5, { m: 'tiGun' }); M.cyl([0, -5.7, 0], [0, 5.7, 0], 2.7, 0.3, { m: 'tiBrass' });
      M.box([-1.6, 0, 3.6], [6.2, 4.6, 2.6], 0.6, { m: 'tiHullL', rot: [0, 14, 0], clip: [[-0.8, 0, 0.6, 5.4], [0, 0.75, 0.66, 4.6], [0, -0.75, 0.66, 4.6]] }); // knee guard
      M.box([-0.6, 0, 6.15], [3.6, 1.1, 0.3], 0.1, { m: 'tiRed', rot: [0, 14, 0] }); });
    M.group('sh', () => {
      M.box([SH * 0.5, 0, 0], [SH * 0.48, 2.7, 2.7], 0.5, { m: 'tiGun' });
      M.box([SH * 0.42, 0, 2.2], [SH * 0.3, 4.5, 2.9], 0.5, { m: 'tiHull', clip: [[0.45, 0, 0.9, 10.4], [0, 0.8, 0.6, 4.6], [0, -0.8, 0.6, 4.6]] });
      M.box([SH * 0.44, 0, 5.1], [SH * 0.18, 1.2, 0.35], 0.1, { m: 'tiHullD' });
      for (const x of [0.2, 0.36, 0.52, 0.66]) M.box([SH * x, 0, 2], [0.55, 4.9, 3.2], 0.15, { m: 'tiHullD' });
      M.box([SH * 0.74, 0, 1.2], [1.2, 3.9, 3.4], 0.2, { m: 'tiHaz' }); for (const y of [-2.6, 0, 2.6]) M.box([SH * 0.74, y, 1.35], [1.24, 0.55, 3.4], 0.05, { m: 'tiInk' });
      M.box([SH * 0.87, 0, 0], [SH * 0.08, 3.5, 3.5], 0.6, { m: 'tiHullD' });
      for (const s of [-1, 1]) ram(M, [5, s * 3.5, -3], [SH - 7, s * 2.7, -2.9], 1.3, 0.5);
      M.chain([[2, 4.6, -3], [SH * 0.3, 5.5, -3.6], [SH * 0.6, 4.4, -3.2], [SH * 0.84, 3.4, -2.4]], [0.55, 0.55, 0.55, 0.55], { m: 'tiRub' }); });
  }
  function foot(M) { M.L('main').group('ft', () => { // ankle at (0, 0, 6); three broad toes ahead, a spur behind
    M.sph([0, 0, 6.2], 3.7, { m: 'tiGun' }); M.cyl([0, 0, 3.2], [0, 0, 6], 4.6, 0.5, { m: 'tiHullD' });
    M.box([0, 0, 2.8], [6.4, 6, 2.2], 0.6, { m: 'tiHull', clip: [[0.6, 0, 0.8, 5.2], [-0.6, 0, 0.8, 5.2], [0, 0.6, 0.8, 5], [0, -0.6, 0.8, 5], ...oct(7.2)] });
    M.box([0, 0, 0.8], [7.2, 6.8, 0.8], 0.3, { m: 'tiInk', clip: oct(8) });
    for (const t of [-34, 0, 34, 180]) M.frame([0, 0, 0], [0, 0, t], () => { const L = t === 180 ? 0.72 : 1;
      M.box([6.6 * L + 1, 0, 2], [3.4 * L + 0.6, 2.4, 2], 0.4, { m: 'tiHull', clip: [[0.55, 0, 0.83, 3.2]] }); M.box([10.2 * L + 0.6, 0, 1], [2.1, 1.6, 1.1], 0.2, { m: 'tiSteel', clip: [[0.6, 0, 0.8, 1.4], [0.75, 0.66, 0, 1.9], [0.75, -0.66, 0, 1.9]] });
      M.box([6 * L + 1, 0, 3.75], [1.4, 1.1, 0.35], 0.1, { m: 'tiHaz', rot: [0, 30, 0] }); }); }); }

  /* ---------- the belly ---------- */
  function hopper(M, open) {
    M.L('main').group('hop', () => {
      M.cyl([0, 0, 37], [0, 0, 47], 9.4, 0.5, { m: 'tiGun' });
      block(M, 10.4, 10.4, 22, 40, 2.6, { m: 'tiHull', disp: rel(seam('z', 31), rivs('z', 2.4, 'y', 8.8), rivs('z', 2.4, 'y', -8.8), rivs('z', 2.4, 'x', 8.8)) });
      band(M, 11, 11, 39.6, 1, 2.7, 'tiBrass'); band(M, 10.9, 10.9, 22, 0.9, 2.7, 'tiBrass'); });
    M.group('hopLow', () => {
      block(M, 9.8, 9.8, 5.4, 22, 2.6, { m: 'tiHullD' }); band(M, 10.5, 10.5, 6, 1, 2.7, 'tiGun');
      if (open) { M.box([0, 0, 13.4], [8.2, 11.4, 6.2], 0.2, { m: 'esPane', sub: 1 }); M.box([5, 0, 13.4], [7, 6.4, 6.2], 0.2, { m: 'esPane', sub: 1 }); // the lit hold, open at the front and at both sides
        M.box([0, 0, 13.4], [1.4, 1.4, 7], 0.2, { m: 'tiGun' }); for (const y of [-1, 1]) for (const x of [-7.6, 7.6]) M.box([x, y * 7.6, 13.4], [1, 1, 7.4], 0.2, { m: 'tiGun' }); } });
    M.group('doors', () => { // the ramps fold down on hinges at their foot
      const door = (rz, w) => M.frame([0, 0, 0], [0, 0, rz], () => M.frame([10, 0, 7], [0, open ? 78 : 0, 0], () => {
        M.box([10.2, 0, 13.6], [0.7, w, 6.4], 0.25, { m: 'tiHullL' }); M.box([10.9, 0, 13.6], [0.25, w * 0.72, 4.6], 0.1, { m: 'tiHull' });
        for (const y of [-1, 1]) { M.box([10.95, y * w * 0.86, 13.6], [0.35, 0.5, 5.8], 0.1, { m: 'tiBrass' }); M.box([10.95, y * w * 0.3, 13.6], [0.45, 0.35, 5.8], 0.1, { m: 'tiGun' }); }
        for (let i = 0; i < 4; i++) M.box([11.05, (i - 1.5) * w * 0.46, 8.1], [0.2, w * 0.13, 0.75], 0, { m: i & 1 ? 'tiInk' : 'tiHaz' }); }));
      door(0, 5.8); door(90, 6.6); door(-90, 6.6); });
    M.group('core', () => { // the furnace core at the back: the weak spot
      M.cyl([-9.4, 0, 15], [-12.6, 0, 15], 7.4, 0.4, { m: 'tiGun' }); grate(M, [-12.4, 0, 15], [-1, 0, 0], 6.4);
      for (const s of [-1, 1]) { M.chain([[-10, s * 7, 19], [-14, s * 9.4, 24], [-12, s * 9.6, 34], [-9, s * 8, 39]], [1.1, 1.1, 1.1, 1.1], { m: 'tiRust' }); M.tor([-13.2, s * 9.3, 26], 1.2, 0.5, { m: 'tiBrass' }); } });
    M.group('neck', () => { // mount for the chin gun
      M.box([11.8, 0, 26.6], [3.2, 3, 2.2], 0.5, { m: 'tiGun' }); lamp(M, [11, 6.4, 27.5], 0.75); lamp(M, [11, -6.4, 27.5], 0.75); M.box([10.6, 0, 34], [0.6, 5.4, 2.4], 0.2, { m: 'tiBrass' }); M.box([11.2, 0, 34], [0.25, 4.6, 0.35], 0.1, { m: 'tiInk' }); M.box([11.2, 0, 35.1], [0.25, 3.6, 0.25], 0.1, { m: 'tiInk' }); });
  }
  function chin(M) { M.L('main').group('gun', () => { // origin under the turret; barrels along +x, about 6 high
    M.cyl([0, 0, 8.4], [0, 0, 22], 1.5, 0.2, { m: 'tiSteel' }); M.cyl([0, 0, 12.5], [0, 0, 26], 2.3, 0.3, { m: 'tiGun' }); M.cyl([0, 0, 8.6], [0, 0, 10.2], 4.4, 0.4, { m: 'tiBrass' });
    M.box([0, 0, 6], [4.6, 4, 2.9], 0.6, { m: 'tiHull', clip: [[0.75, 0, 0.66, 4.4], [-0.75, 0, 0.66, 4.6], [0, 0.75, 0.66, 4.2], [0, -0.75, 0.66, 4.2]] }); M.box([-4.6, 0, 6.2], [1.6, 3, 2.2], 0.4, { m: 'tiHullD' });
    M.box([4.7, 0, 7.6], [0.4, 2.2, 0.35], 0.1, { m: 'tiEye' });
    for (const s of [-1, 1]) { M.cyl([-1, s * 4.8, 5.8], [-1, s * 4.1, 5.8], 2.2, 0.2, { m: 'tiGun' }); M.cyl([3, s * 1.9, 5.2], [9.4, s * 1.9, 5.2], 1.35, 0.15, { m: 'tiHullD' }); M.cyl([9, s * 1.9, 5.2], [14.4, s * 1.9, 5.2], 0.75, 0, { m: 'tiGun' }); M.cyl([13.2, s * 1.9, 5.2], [15.4, s * 1.9, 5.2], 1.2, 0.15, { m: 'tiSteel' }); M.cyl([14.6, s * 1.9, 5.2], [15.8, s * 1.9, 5.2], 0.6, 0, { m: 'tiBore', sub: 1 });
      for (const x of [4.6, 6.2, 7.8]) M.tor([x, s * 1.9, 5.2], 1.35, 0.25, { m: 'tiGun', rot: [0, 90, 0] }); } }); }

  /* ---------- hull ---------- */
  function hull(M) {
    M.L('main').group('deck', () => {
      block(M, 17, 14.5, 46, 58, 5, { m: 'tiHull', disp: rel(seams('x', 8.5, 0), seam('z', 52), rivs('x', 2.1, 'z', 56.6), rivs('x', 2.1, 'z', 47.6), rivs('y', 2.1, 'z', 56.6)) });
      block(M, 14, 11.5, 42, 47, 3, { m: 'tiGun' }); band(M, 17.7, 15.2, 57.6, 1.1, 5.1, 'tiBrass'); block(M, 15, 13, 58, 64, 4, { m: 'tiHullD', disp: rel(louv('z', 1.5)) }); band(M, 16, 14, 64, 0.8, 4.2, 'tiGun'); });
    M.group('hips', () => { for (const x of [-1, 1]) for (const y of [-1, 1]) { M.cyl([x * 8.6, y * 9, 50], [x * 8.6, y * 15.4, 50], 5.6, 0.6, { m: 'tiHullD' }); M.cyl([x * 8.6, y * 15, 50], [x * 8.6, y * 16.2, 50], 4, 0.4, { m: 'tiBrass' }); M.box([x * 8.6, y * 14.2, 57.4], [5.4, 3.2, 2], 0.6, { m: 'tiHullL', rot: [y * -18, 0, 0] }); } });
    M.group('front', () => { hazard(M, [17.2, 0, 48.4], 8.6, 1.3, 1, 1, 9); M.box([17.4, 0, 54], [0.6, 7, 1.5], 0.2, { m: 'tiInk' }); for (const y of [-4.6, -1.55, 1.55, 4.6]) M.box([17.9, y, 54], [0.3, 1.15, 0.6], 0.1, { m: 'tiEye' }); });
    M.group('rear', () => { M.box([-17.6, 0, 52.4], [1.6, 7.4, 4], 0.5, { m: 'tiGun', disp: rel(louv('z', 1.7)) }); for (const y of [-1, 1]) M.box([-18.6, y * 3.6, 52.4], [0.8, 2.6, 2.8], 0.1, { m: 'esDim' }); for (const y of [-1, 1]) M.chain([[-15, y * 11, 58], [-19, y * 12, 62], [-18, y * 11, 72], [-13, y * 9, 78]], [1.4, 1.4, 1.4, 1.4], { m: 'tiRust' }); });
    M.group('hsides', () => { for (const y of [-1, 1]) { hazard(M, [0, y * 14.7, 48.2], 2.2, 1.2, 0, y, 3); M.box([0, y * 14.7, 53.6], [2.2, 0.5, 2.2], 0.2, { m: 'tiBrass' }); lamp(M, [0, y * 15.4, 57.4], 0.8, 'tiLamp'); } });
  }

  /* ---------- tower, in three pieces so it can break ---------- */
  const rail = (M, a, b, z, c) => { for (const h of [1.4, 2.8]) { M.box([a, 0, z + h], [0.16, b - c, 0.16], 0, { m: 'tiSteel' }); M.box([-a, 0, z + h], [0.16, b - c, 0.16], 0, { m: 'tiSteel' }); M.box([0, b, z + h], [a - c, 0.16, 0.16], 0, { m: 'tiSteel' }); M.box([0, -b, z + h], [a - c, 0.16, 0.16], 0, { m: 'tiSteel' }); }
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const q = (i - 2) / 2; M.box([s * a, q * (b - c), z + 1.4], [0.2, 0.2, 1.5], 0, { m: 'tiGun' }); M.box([q * (a - c), s * b, z + 1.4], [0.2, 0.2, 1.5], 0, { m: 'tiGun' }); } };
  function low(M, dead) { const hot = dead ? 'tiEmber' : 'esFire', pane = dead ? 'tiInk' : 'esPane'; // furnace house and crane deck
    M.group('house', () => { block(M, 16, 16, 64, 98, 5.5, { m: 'tiBase', disp: rel(seams('z', 8.5, 64), rivs('z', 2.2, 'y', 9.6), rivs('z', 2.2, 'y', -9.6), rivs('z', 2.2, 'x', 9.6), rivs('z', 2.2, 'x', -9.6)) }); band(M, 16.8, 16.8, 66, 1.2, 5.6, 'tiBrass'); band(M, 16.6, 16.6, 82, 0.8, 5.6, 'tiGun'); band(M, 17.2, 17.2, 97.6, 1.4, 5.7, 'tiBrass'); });
    M.group('gratesF', () => { grate(M, [16, 0, 82], [1, 0, 0], 8.4, hot); grate(M, [-16, 0, 82], [-1, 0, 0], 6.4, hot); }); M.group('gratesS', () => { grate(M, [0, 16, 82], [0, 1, 0], 6.4, hot); grate(M, [0, -16, 82], [0, -1, 0], 6.4, hot); });
    M.group('butt', () => { for (const x of [-1, 1]) for (const y of [-1, 1]) { M.box([x * 13.4, y * 13.4, 78], [2.1, 2.1, 17], 0.4, { m: 'tiBaseD', rot: [0, 0, 45] }); M.cyl([x * 15.6, y * 12, 66], [x * 15.6, y * 12, 95], 0.9, 0.1, { m: 'tiRust' }); } });
    M.group('deck1', () => { block(M, 23, 21, 99, 102, 7, { m: 'tiBaseD', disp: rel(seams('y', 3, 0, 0.12)) }); band(M, 23.4, 21.4, 100.4, 0.7, 7, 'tiHaz'); for (const x of [-1, 1]) for (const y of [-1, 1]) M.cone([x * 13, y * 13, 90], [x * 18.6, y * 16.6, 99], 1, 1, { m: 'tiGun' }); }); M.group('rail1', () => rail(M, 22.6, 20.6, 102, 7));
    M.group('crates', () => { M.box([18.6, -12.5, 104.8], [2.6, 2.6, 2.6], 0.3, { m: 'tiHull' }); M.box([18.6, -12.5, 107.6], [2.8, 0.5, 0.3], 0.1, { m: 'tiBrass' }); M.box([-17.5, 13, 104.4], [3, 2.4, 2.2], 0.3, { m: 'tiRed' }); M.cyl([-18.5, -11, 102], [-18.5, -11, 109], 2.6, 0.4, { m: 'tiBaseD' }); });
    M.group('cage', () => { // a collected prize, hanging in a cage from the crane deck
      M.cap([8, 21.5, 99], [8, 21.5, 86], 0.25, { m: 'tiGun' }); M.box([8, 21.5, 85.4], [2.6, 2.6, 0.5], 0.1, { m: 'tiGun' }); M.box([8, 21.5, 76.6], [2.6, 2.6, 0.5], 0.1, { m: 'tiGun' }); for (const x of [-1, 1]) for (const y of [-1, 1]) M.box([8 + x * 2.3, 21.5 + y * 2.3, 81], [0.25, 0.25, 4.4], 0, { m: 'tiSteel' }); M.box([8, 21.5, 79.2], [1.7, 1.6, 2], 0.3, { m: 'tiBrass' }); });
    M.group('chain', () => { M.cap([10, -20.6, 99], [10, -20.6, 80], 0.25, { m: 'tiGun' }); M.tor([10, -20.6, 78.6], 1.2, 0.45, { m: 'tiSteel', rot: [90, 0, 0] }); });
    M.group('winH', () => { for (const y of [-1, 1]) { for (const x of [-7.6, 7.6]) for (const z of [70.5, 92.5]) M.box([x, y * 16.1, z], [0.8, 0.3, 1.1], 0.1, { m: pane }); for (const z of [70.5, 92.5]) M.box([16.1, y * 7.6, z], [0.3, 0.8, 1.1], 0.1, { m: pane }); } }); }
  function mid(M, dead) { const pane = dead ? 'tiInk' : 'esPane'; // foundry stack
    M.group('stack', () => { block(M, 12, 11.4, 101, 166, 3.6, { m: 'tiBase', disp: rel(seams('z', 13, 101), rivs('z', 2.6, 'y', 7.4), rivs('z', 2.6, 'y', -7.4), rivs('z', 2.6, 'x', 8), rivs('z', 2.6, 'x', -8)) }); for (const z of [114, 140]) band(M, 12.8, 12.2, z, 0.9, 3.7, 'tiBrass'); band(M, 12.6, 12, 127, 0.7, 3.7, 'tiRed'); });
    M.group('win', () => { for (const y of [-4.2, 0, 4.2]) { M.box([12.2, y, 120.6], [0.5, 1.1, 3.8], 0.2, { m: pane }); M.box([12.2, y, 133.5], [0.5, 1.1, 3.8], 0.2, { m: pane }); } }); M.group('winS', () => { for (const s of [-1, 1]) for (const x of [-4, 0.6, 5.2]) M.box([x, s * 11.6, 133.5], [1.1, 0.5, 3.8], 0.2, { m: pane }); });
    M.group('pipes', () => { for (const s of [-1, 1]) { M.chain([[-9, s * 12, 102], [-9, s * 13.8, 108], [-9, s * 13.8, 150], [-6, s * 11, 158]], [1.7, 1.7, 1.7, 1.7], { m: 'tiRust' }); for (const z of [112, 124, 136, 148]) M.cyl([-9, s * 13.8, z], [-9, s * 13.8, z + 1.3], 2.2, 0.2, { m: 'tiGun' }); M.cap([-12.8, s * 6, 102], [-12.8, s * 6, 162], 1.2, { m: 'tiGun' }); } M.cap([-13.2, 0, 102], [-13.2, 0, 162], 2.1, { m: 'tiRust' }); });
    M.group('press', () => { ram(M, [3.6, 14, 103], [3.6, 14, 128], 2, 0.6); ram(M, [3.6, -14, 103], [3.6, -14, 128], 2, 0.6); M.box([3.6, 13.6, 129], [2.6, 2.4, 1.4], 0.3, { m: 'tiHaz' }); M.box([3.6, -13.6, 129], [2.6, 2.4, 1.4], 0.3, { m: 'tiHaz' }); });
    M.group('ladder', () => { for (const s of [-0.9, 0.9]) M.box([8 + s, -12, 133], [0.18, 0.5, 32], 0, { m: 'tiSteel', rot: [0, 0, 0] }); for (let i = 0; i < 9; i++) M.box([8, -12.3, 105 + i * 7], [0.9, 0.2, 0.25], 0, { m: 'tiHaz' }); });
    M.group('plaque', () => { M.box([12.4, 0, 150.5], [0.8, 7.4, 7], 0.3, { m: 'tiBrass' }); M.box([13.2, 0, 150.5], [0.3, 6.3, 5.9], 0.1, { m: 'tiVerd' }); // the ledger: a balance cut in brass
      M.box([13.6, 0, 150.4], [0.3, 0.4, 4.8], 0.1, { m: 'tiBrass' }); M.box([13.6, 0, 154.4], [0.3, 4.8, 0.4], 0.1, { m: 'tiBrass' }); for (const s of [-1, 1]) { M.box([13.6, s * 4.4, 152.6], [0.2, 0.18, 1.7], 0, { m: 'tiBrass' }); M.box([13.6, s * 4.4, 150.6], [0.35, 1.7, 0.5], 0.1, { m: 'tiBrass' }); } M.box([13.6, 0, 145.8], [0.35, 2.6, 0.5], 0.1, { m: 'tiBrass' }); });
    M.group('deck2', () => { block(M, 18, 16.5, 165, 168, 5.5, { m: 'tiBaseD' }); band(M, 18.5, 17, 166.4, 0.7, 5.6, 'tiHaz'); for (const x of [-1, 1]) for (const y of [-1, 1]) M.cone([x * 10, y * 9, 157], [x * 14.4, y * 13, 165], 0.9, 0.9, { m: 'tiGun' }); }); M.group('rail2', () => rail(M, 17.6, 16.1, 168, 5.5)); }
  function top(M, dead) { const eye = dead ? 'tiInk' : 'tiEye', lit = dead ? 'tiInk' : 'tiLamp'; // the mask, the crane and the chimneys
    M.group('head', () => { block(M, 14, 13, 168, 206, 4.4, { m: 'tiHull', disp: rel(seams('z', 9.5, 168), rivs('z', 2.6, 'y', 8), rivs('z', 2.6, 'y', -8)) }); band(M, 14.8, 13.8, 170, 1, 4.5, 'tiBrass'); block(M, 15.4, 14.4, 203, 209, 4.6, { m: 'tiHullD' }); band(M, 16, 15, 209, 0.9, 4.7, 'tiBrass'); });
    M.group('mask', () => M.frame([14, 0, 176], [0, -15, 0], () => { // three red slits under a heavy brow, tipped up a little so it glares over your head
      M.box([15.2, 0, 188], [1.8, 10.6, 14.6], 0.5, { m: 'tiHullL', clip: [[0, 0.8, -0.6, 12.4], [0, -0.8, -0.6, 12.4]] }); M.box([15.6, 0, 203.4], [2.2, 11.6, 1.5], 0.5, { m: 'tiHullD' });
      for (const [z, w] of [[196, 8.4], [189.6, 6.8], [183.2, 5]]) { M.box([17, 0, z], [0.6, w + 0.8, 1.9], 0.15, { m: 'tiInk' }); M.box([17.5, 0, z], [0.45, w, 1.05], 0.1, { m: eye }); }
      for (const z of [199, 192.8, 186.4]) M.box([17.2, 0, z], [0.8, 9, 0.5], 0.1, { m: 'tiBrass' }); M.box([17, 0, 177], [0.8, 2.6, 2.4], 0.2, { m: 'tiBrass' }); for (const s of [-1, 1]) M.box([15.6, s * 10.8, 189], [1.6, 0.8, 13.4], 0.2, { m: 'tiBrass' }); }));
    M.group('port', () => { for (const x of [-9, -5.4]) for (const s of [-1, 1]) for (const z of [178, 197]) M.box([x, s * 13.1, z], [0.7, 0.3, 1], 0.1, { m: lit }); for (const y of [-6, -2, 2, 6]) for (const z of [180, 196]) M.box([-14.1, y, z], [0.3, 0.7, 1], 0.1, { m: lit }); });
    M.group('ears', () => { for (const s of [-1, 1]) { M.cyl([0, s * 12.4, 188], [0, s * 16.6, 188], 7, 0.5, { m: 'tiHullD' }); grate(M, [0, s * 16.4, 188], [0, s, 0], 5.6, dead ? 'tiInk' : 'esPane'); } });
    M.group('crane', () => { // the jib reaches out over the right shoulder
      M.cyl([-6, 9, 209], [-6, 9, 216], 3, 0.4, { m: 'tiGun' }); M.cone([-6, 9, 214], [26, 24, 226], 1.7, 1, { m: 'tiHaz' }); M.cone([-6, 9, 214], [-16, 4.4, 217], 1.7, 1.7, { m: 'tiHaz' }); M.box([-16, 4.4, 216.4], [2.6, 2.6, 2.6], 0.4, { m: 'tiGun' }); M.cap([-6, 9, 224], [26, 24, 226], 0.25, { m: 'tiSteel' }); M.cap([-6, 9, 214], [-6, 9, 224], 0.7, { m: 'tiGun' }); M.cap([25.5, 23.8, 226], [25.5, 23.8, 196], 0.28, { m: 'tiGun' }); M.box([25.5, 23.8, 195.4], [1.4, 1.4, 1.8], 0.3, { m: 'tiHaz' }); M.tor([25.5, 23.8, 191.6], 1.5, 0.5, { m: 'tiSteel', rot: [90, 0, 0] }); });
    const chim = (n, x, y, r, z1) => M.group('ch' + n, () => { M.cone([x, y, 207], [x, y, z1 - r - 6], r * 1.12, r, { m: 'tiBaseD' }); M.cyl([x, y, z1 - r - 7], [x, y, z1 - 4], r, 0, { m: 'tiBaseD' }); M.cyl([x, y, z1 - 5], [x, y, z1], r * 1.22, 0.3, { m: 'esSoot' }); M.cyl([x, y, z1 - 4], [x, y, z1 + 1], r * 0.86, 0, { m: 'tiBore', sub: 1 }); if (!dead) M.cyl([x, y, z1 - 4.2], [x, y, z1 - 3.2], r * 0.84, 0, { m: 'esPane' }); for (const q of [0.25, 0.5, 0.75]) { const z = 209 + (z1 - 209) * q; M.cyl([x, y, z], [x, y, z + 1.5], r * 1.24, 0.2, { m: 'tiBrass' }); } });
    chim('a', -5, -6.6, 4.3, 272); chim('b', -6.4, 4.4, 3.5, 254); chim('c', 5.6, -5.4, 2.8, 240);
    M.group('mast', () => { M.cone([7, 5, 208], [7, 5, 250], 0.8, 0.3, { m: 'tiSteel' }); M.box([7, 5, 236], [0.25, 3.4, 0.25], 0, { m: 'tiSteel' }); M.box([7, 5, 242], [0.25, 2.2, 0.25], 0, { m: 'tiSteel' }); M.sph([7, 5, 250.6], 1, { m: eye }); M.sph([13, 11, 211.4], 1, { m: lit }); M.sph([13, -11, 211.4], 1, { m: lit }); }); }

  /* ---------- wrecks ---------- */
  function fallen(M) { M.L('main'); flat = true; const lay = (z0, x, y, ry, rz, lift, fn) => M.move([x, y, lift], () => M.frame([0, 0, 0], [0, 0, rz], () => M.frame([0, 0, 0], [0, ry, 0], () => M.move([0, 0, -z0], fn)))); // up becomes +x
    lay(64, 6, 0, 84, 4, 14, () => low(M, true)); lay(101, 52, 5, 92, -7, 11.5, () => mid(M, true)); lay(167, 124, -3, 87, 9, 12.5, () => top(M, true)); flat = false;
    M.group('rubble', () => { const R = (i, s) => { const v = Math.sin(i * 12.9898 + s) * 43758.5; return v - Math.floor(v); }; for (let i = 0; i < 16; i++) { const h = 1 + 2.4 * R(i, 1); M.box([14 + R(i, 2) * 180, (R(i, 3) - 0.5) * 52, h * 0.5], [h * 1.5, h, h * 0.7], 0.2, { m: ['tiChar', 'tiHullD', 'tiBase', 'tiRust'][i & 3], rot: [R(i, 4) * 60, R(i, 5) * 60, R(i, 6) * 180] }); } M.box([60, 9, 1], [4, 3, 1], 0.4, { m: 'tiEmber' }); M.box([118, -8, 1], [3, 4, 1], 0.4, { m: 'tiEmber' }); }); }
  function slump(M) { M.L('main'); flat = true; M.frame([0, 0, 46], [7, 5, 0], () => { M.move([0, 0, -38], () => hull(M)); }); flat = false;
    M.box([0, 0, 21], [11, 10, 9], 0.8, { m: 'tiChar' }); M.group('coal', () => { M.ell([0, 0, 22], [11, 9.4, 6.4], { m: 'tiEmber' }); });
    M.group('legs', () => { for (const [x, y, r] of [[1, 1, 0], [1, -1, 1], [-1, 1, 2], [-1, -1, 3]]) { const a = [x * 9, y * 13, 11], k = [x * (17 + r), y * 32, 17 - r * 2], b = [x * (31 - r * 3), y * (25 + r * 4), 3]; M.cone(a, k, 3.4, 3.2, { m: 'tiGun' }); M.cone(k, b, 3.4, 2.6, { m: 'tiHullD' }); M.sph(k, 5, { m: 'tiHullD' }); M.box(b, [5, 4.4, 2.6], 0.6, { m: 'tiHullD', rot: [20, 12, r * 40] }); } }); }

  const once = fn => { const M = new P25Model('e25'); fn(M); return () => M; }, J = 64; // joint height of the leg parts in their cells
  const TP = [0, 25, 50], SP = [-50, -68, -86];
  const limb = (fn, P) => P.map(p => { const M = new P25Model('e25l' + p); M.move([0, 0, J], () => M.frame([0, 0, 0], [0, -p, 0], () => fn(M))); return M; });
  P25SETS.escheat = async o => {
    /* the light pass reads normals and height at half size and glow is soft: write them small (docs/25d.md, Memory) */
    const small = async (file, url) => { const f2 = /-[nh]\.webp$/.test(file) ? 2 : /-g\.webp$/.test(file) ? 4 : 1; if (f2 < 2) return window.__emit(file, url);
      const im = new Image(); im.src = url; await im.decode(); const c = p25canvas(Math.round(im.width / f2), Math.round(im.height / f2)), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); return window.__emit(file, c.toDataURL('image/webp', 0.86)); };
    const only = o.only ? o.only.split(',') : null, q = +(o.ppu || 1), PPU = 6.5 * q, out = {}, emit = small, n = v => +(o.n || v);
    const S = { dust: 0.2, ss: +(o.ss || 2), misc: { det: 0.55, ao: 1.05 }, expo: +(o.expo || 1.0), layers: 'cnhgs', q: 0.88, qn: 0.8, ppu: PPU };
    const T = {
      'e25-tower': () => ({ cells: n(24), model: once(M => { M.L('main'); low(M); mid(M); top(M); }) }),
      'e25-hull': () => ({ cells: n(24), model: once(hull) }),
      'e25-hopper': () => { const A = [once(M => hopper(M, false))(), once(M => hopper(M, true))()], N = n(24); return { cells: N * 2, model: i => A[i < N ? 0 : 1], key: i => i < N ? 's' : 'o', yaw: i => i % N / N * Math.PI * 2, meta: { yaws: N } }; },
      'e25-gun': () => ({ cells: n(32), model: once(chin) }),
      'e25-foot': () => ({ cells: n(16), model: once(foot) }),
      'e25-thigh': () => { const A = limb(thigh, TP), N = n(16); return { cells: N * 3, model: i => A[i / N | 0], key: i => 'p' + (i / N | 0), yaw: i => i % N / N * Math.PI * 2, meta: { yaws: N, pitches: TP, J, len: TH } }; },
      'e25-shin': () => { const A = limb(M => M.frame([0, 0, 0], [180, 0, 0], () => shin(M)), SP), N = n(16); return { cells: N * 3, model: i => A[i / N | 0], key: i => 'p' + (i / N | 0), yaw: i => i % N / N * Math.PI * 2, meta: { yaws: N, pitches: SP, J, len: SH } }; },
      'e25-fallen': () => ({ ppu: PPU * 0.8, cells: 2, model: once(fallen), yaw: i => i * Math.PI, misc: { det: 0.55, char: 0.75, ao: 1.05 } }),
      'e25-slump': () => ({ cells: n(8), model: once(slump), misc: { det: 0.55, char: 0.75, ao: 1.05 } }),
    };
    for (const name in T) { if (only && !only.some(w => name === 'e25-' + w)) continue; const s = Object.assign({ name }, S, T[name]()); const lay = await p25atlas(s, emit); lay.meta = Object.assign({ k: K, yaws: s.cells }, s.meta); out[name] = lay;
      p25drop(); }
    return out;
  };
})();
