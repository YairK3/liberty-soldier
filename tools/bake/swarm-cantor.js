/* The Cantor (mini-boss of the 'alpha' missions): two creatures for the Swarm baker, whole ('cantor') and after its shell has broken
   ('cantorb', phase 2). Loaded by swarm-run.mjs only when asked for; tools/bake/cantor.sh bakes, packs and writes the table in
   js/04o-cantor.js. Black polished shell trimmed in old gold, a crown of resonator horns round the collar (the brute has none), a
   glowing song sac under the jaw, bone chimes hanging from the shoulder yoke, egg clusters on the back, the green gland at the tail. */
'use strict';
mat('gilt', { col: '#a67a34', gloss: 0.6, spec: 1.0, bump: 0.7, iri: 0.12, pit: 0.6, mott: 0.7, wet: 0.45, wear: 0.9 });   // old gold rims
mat('ebon', { col: '#2b2228', gloss: 0.72, spec: 1.0, bump: 0.65, iri: 0.4, pit: 0.5, mott: 0.45, wet: 0.7 });            // black shell
mat('horn', { col: '#a3895c', gloss: 0.5, spec: 0.7, bump: 0.8, pit: 0.35, ridge: 1.0, mott: 0.8, wet: 0.25 });            // resonator ivory
mat('song', { col: '#d8761c', gloss: 0.9, spec: 1.0, sss: 1, bump: 0.2, pit: 0, mott: 0.4, wet: 1, emis: [0.5, 0.16, 0.012] });  // the lit song sac
mat('bell', { col: '#f08a24', gloss: 0.5, spec: 0.4, bump: 0, pit: 0, mott: 0.1, wet: 0.6, emis: [0.8, 0.3, 0.03] });     // light deep in a horn
mat('core', { col: '#f0701c', gloss: 0.9, spec: 1.0, sss: 1, bump: 0.6, pit: 0, mott: 0.8, wet: 1, emis: [0.8, 0.22, 0.02] });
mat('egg', { col: '#8a5a20', gloss: 0.95, spec: 1.0, sss: 1, bump: 0.08, pit: 0, mott: 0.3, wet: 1, emis: [0.16, 0.08, 0.0] });
mat('stem', { col: '#4a3a2c', gloss: 0.55, spec: 0.8, bump: 0.8, pit: 0.4, ridge: 1.0, mott: 0.7, wet: 0.4 });                           // the dark root of a horn
mat('wound', { col: '#7a2a20', gloss: 0.7, spec: 0.8, sss: 0.4, bump: 0.8, pit: 0.4, mott: 0.7, wet: 1 });

/* one resonator horn: a ribbed curved tube that opens into a lit bell. a = angle round the collar (deg, 0 = ahead), el = how steeply it
   stands, len, snapped = broken off half way */
function hornC(M, P, a, el, len, base, snapped, lit) {
  const d = a * Math.PI / 180, e = el * Math.PI / 180, ux = Math.cos(d), uy = Math.sin(d), ce = Math.cos(e), se = Math.sin(e);
  const at = (t, up) => { const q = 1 + 0.35 * (1 - t) * (1 - t) - 0.35 * (1 - t); return [base[0] + ux * ce * len * t * q, base[1] + uy * ce * len * t * q, base[2] + se * len * t * (2 - q) + (up || 0)]; }; // sweeps out as it rises
  if (snapped) { M.cone(at(0), at(0.42), 0.11, 0.09, { m: 'horn', k: 0.05 }); M.ell(at(0.44), [0.05, 0.05, 0.05], { m: 'wound', k: 0.02 });
    M.cone(at(0.38), at(0.56, 0.05), 0.045, 0.008, { m: 'horn', k: 0.02 }); return; }
  M.cone(at(0), at(0.45), 0.15, 0.085, { m: 'stem', k: 0.06 });
  M.chain([at(0.42), at(0.62), at(0.84)], [0.08, 0.068, 0.09], { m: 'horn', k: 0.07 });
  for (let i = 0; i < 3; i++) M.ell(at(0.3 + i * 0.16), [0.035, 0.125 - i * 0.012, 0.125 - i * 0.012], { m: 'gilt', rot: [0, -el, a], k: 0.012 });   // gold rings
  M.cone(at(0.82), at(1, 0), 0.085, 0.2, { m: 'horn', k: 0.05 });                                                                             // the bell
  M.cone(at(0.92, 0), at(1.14, 0), 0.115, 0.2, { sub: true, m: 'under', k: 0.012 });
  M.ell(at(0.97), [0.05, 0.1, 0.1], { m: P.dead ? 'under' : 'bell', rot: [0, -el, a] });
}
function chimeC(M, x, y, z, n, long) { // bone chimes on cords, hanging outside the shoulder
  for (let i = 0; i < n; i++) { const X = x - i * 0.17, L = long * (1 - (i % 3) * 0.18), Y = y + 0.03 * (i % 2);
    M.cone([X, Y - 0.05, z], [X, Y, z - 0.13], 0.018, 0.016, { m: 'tip', sym: true });
    M.cone([X, Y, z - 0.12], [X, Y + 0.02, z - 0.12 - L], 0.04, 0.05, { m: i % 2 ? 'gilt' : 'horn', sym: true });
    M.ell([X, Y + 0.02, z - 0.13 - L], [0.03, 0.03, 0.02], { m: 'tip', sym: true }); }
}
function cantorBuild(name, broken) { return function (P = {}) { const T = this, M = mk(name, P, T), DZ = 0.42; lift25(M, P, DZ);
  M.part('r', () => {
    M.ell([-0.65, 0, 0.38], [0.78, 0.7, 0.32], { m: 'under' });
    M.plates(4, -0.05, -1.1, u => lerp(0.94, 0.6, u), u => lerp(0.42, 0.3, u), u => lerp(0.54, 0.42, u), { m: 'ebon', tilt: 11, over: 1.05, disp: '0.006*sin(P.y*30.0)' });
    for (let i = 0; i < 4; i++) { const u = i / 3, x = -0.32 - i * 0.26, w = lerp(0.86, 0.56, u), z = lerp(0.6, 0.46, u);                                       // gold hems, not a solid line: worn through in places
      for (let j = 0; j < 4; j++) M.ell([x, w * (0.32 + j * 0.2), z + 0.34 - j * j * 0.045], [0.035, 0.085, 0.04], { m: 'gilt', sym: true, k: 0.03, rot: [-14 - j * 11, 0, 0] });
      M.cone([x, w * 0.95, 0.46], [x - 0.2, w + 0.22, 0.4], 0.09, 0.014, { m: 'horn', sym: true, k: 0.04 }); }
    const eggs = [[-0.42, 0.24, 0.98, 0.17], [-0.62, 0.42, 0.9, 0.14], [-0.68, 0.12, 0.96, 0.18], [-0.9, 0.28, 0.84, 0.15], [-0.3, 0.5, 0.92, 0.12], [-0.84, 0.5, 0.74, 0.11], [-1.02, 0.08, 0.8, 0.12]];
    eggs.forEach(([x, y, z, r], i) => { for (const s of [1, -1]) { const burst = broken && (i * 2 + (s > 0 ? 0 : 1)) % 3 !== 0;                                       // the brood it carries; most have hatched in phase 2
      M.ell([x + s * 0.03, y * s, z - 0.02], [r * 1.12, r * 1.12, r * 0.5], { m: 'flesh', k: 0.05 });
      if (burst) M.ell([x + s * 0.03, y * s, z + 0.03], [r * 0.9, r * 0.8, r * 0.35], { m: 'husk', k: 0.02 }); else M.ell([x + s * 0.03, y * s, z + r * 0.35], [r, r * 0.92, r * 1.12], { m: P.dead ? 'husk' : 'egg', k: 0.015 }); } });
    M.ell([-1.08, 0.38, 0.48], [0.34, 0.24, 0.27], { m: 'ebon', sym: true, k: 0.03, rot: [0, 0, 24] });
    M.ell([-1.22, 0, 0.44], [0.3, 0.3, 0.28], { m: P.dead ? 'husk' : P.tilt ? 'glandT' : 'gland', k: 0.025, disp: '0.01*sin(P.y*40.0)*sin(P.x*40.0)' });
    if (broken) { M.ell([-0.4, -0.62, 0.86], [0.3, 0.1, 0.12], { sub: true, m: 'wound', k: 0.03, rot: [0, 0, 24] }); M.ell([-0.8, 0.62, 0.7], [0.2, 0.09, 0.12], { sub: true, m: 'wound', k: 0.03, rot: [0, 0, -30] }); }
    if (P.tilt) for (let i = 0; i < 4; i++) { const x = -0.14 - i * 0.27, w = [0.84, 0.8, 0.68, 0.52][i];
      M.ell([x, w * 0.93, 0.32], [0.17, 0.12, 0.27], { m: 'ebon', sym: true, k: 0.012, rot: [10, 10, 0], grad: 0.55, tint: i % 2 ? 0.8 : 1.15 });
      M.ell([x, 0, 0.14], [0.16, w * 0.85, 0.18], { m: 'flesh', k: 0.02, tint: 0.7 }); }
  });
  M.part('f', () => {
    M.ell([0.35, 0, 0.42], [0.7, 0.74, 0.36], { m: 'under' });
    M.ell([0.28, 0, 0.66], [0.68, 0.94, 0.48], { m: 'ebon', rot: [0, 4, 0], disp: '0.006*sin(P.y*30.0)' });                                            // the hunched back
    if (!broken) {
      M.ell([0.24, 0.42, 0.98], [0.46, 0.34, 0.2], { m: 'ebon', sym: true, k: 0.02, rot: [-22, 0, 8], grad: 0.4, tint: 1.3 });                         // two breast plates closed over the core
      M.ell([0.24, 0, 1.12], [0.5, 0.05, 0.08], { m: 'gilt', k: 0.03 });
      for (let i = 0; i < 4; i++) M.ell([-0.06 + i * 0.2, 0.16, 1.12 - i * i * 0.012], [0.035, 0.1, 0.03], { m: 'gilt', sym: true, k: 0.02, rot: [-14, 0, 24] });   // clasped shut
      M.ell([0.42, -0.56, 1.0], [0.22, 0.03, 0.08], { sub: true, m: 'wound', k: 0.02, rot: [0, 0, 38] }); M.ell([0.26, -0.64, 0.98], [0.2, 0.028, 0.07], { sub: true, m: 'wound', k: 0.02, rot: [0, 0, 38] }); // old scars
    } else {
      M.ell([0.22, 0, 1.06], [0.46, 0.48, 0.34], { sub: true, m: 'wound', k: 0.05 });                                                                  // the shell is gone: an open chest
      M.ell([0.22, 0, 0.9], [0.31, 0.33, 0.29], { m: P.dead ? 'husk' : 'core', disp: '0.018*sin(P.y*26.0)*sin(P.x*26.0)' });                            // the singing core
      for (let i = 0; i < 4; i++) M.chain([[-0.08 + i * 0.19, 0.5, 0.94], [-0.1 + i * 0.19, 0.36, 1.2], [-0.1 + i * 0.19, 0.14, 1.27 - (i % 2) * 0.03]], [0.06, 0.042, 0.012], { m: 'horn', sym: true, k: 0.03 }); // ribs that no longer meet
      M.cone([-0.2, 0.62, 0.98], [-0.34, 0.74, 1.22], 0.12, 0.02, { m: 'ebon', k: 0.03 }); M.cone([0.56, -0.6, 0.9], [0.72, -0.76, 1.08], 0.13, 0.02, { m: 'ebon', k: 0.03 }); // jagged stumps of plate
      M.cone([0.1, -0.7, 0.96], [0.04, -0.8, 1.2], 0.1, 0.015, { m: 'ebon', k: 0.03 });
    }
    M.ell([0.26, 0.78, 0.68], [0.44, 0.3, 0.34], { m: 'ebon', sym: true, k: 0.05, rot: [0, 0, 10], tint: 1.15 });                                          // shoulder yoke with a gold rim, the chimes hang from it
    M.chain([[0.62, 0.92, 0.74], [0.28, 1.1, 0.82], [-0.1, 1.0, 0.76]], [0.05, 0.06, 0.045], { m: 'gilt', sym: true, k: 0.03 });
    M.cone([0.55, 0.92, 0.7], [0.86, 1.24, 0.64], 0.13, 0.018, { m: 'horn', sym: true, k: 0.05 });
    if (P.tilt || P.dead) chimeC(M, 0.5, 1.12, 0.78, broken ? 3 : 5, 0.36);
    else for (let i = 0; i < 4; i++) M.cone([0.44 - i * 0.18, 1.08, 0.7], [0.4 - i * 0.18, 1.32 + (i % 2) * 0.07, 0.42], 0.04, 0.05, { m: i % 2 ? 'gilt' : 'horn', sym: true });  // seen from above they swing outward
    // the crown: resonator horns fanned round the back of the collar
    const el = P.tilt ? 50 : 30, H = P.tilt ? 1.0 : 1.05, C = [0.34, 0, P.tilt ? 1.0 : 0.95];
    for (const [a, l, br] of [[180, 1.3, 0], [142, 1.18, 1], [-142, 1.18, 0], [104, 1.0, 0], [-104, 1.0, 1], [66, 0.84, 1], [-66, 0.84, 0]]) {
      const d = a * Math.PI / 180, r = 0.34; hornC(M, P, a, el + (Math.abs(a) < 80 ? -8 : 0), l * H * 0.92, [C[0] + Math.cos(d) * r, Math.sin(d) * r * 1.25, C[2] - 0.05], broken && br, true); }
    // head: a long skull, jaw hanging over the song sac
    M.ell([1.06, 0, 0.62], [0.42, 0.36, 0.28], { m: 'ebon', k: 0.05, tint: 1.1 });
    M.ell([1.28, 0, 0.72], [0.3, 0.2, 0.16], { m: 'horn', k: 0.05, rot: [0, 12, 0] });                                                                 // ivory mask
    M.ell([1.1, 0, 0.86], [0.3, 0.05, 0.08], { m: 'gilt', k: 0.03, rot: [0, 10, 0] });
    M.ell([1.36, 0.17, 0.74], [0.065, 0.06, 0.05], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.01 });
    M.ell([1.2, 0.27, 0.74], [0.05, 0.045, 0.04], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
    M.ell([1.12, 0.36, 0.4], [0.3, 0.26, 0.27], { m: P.dead ? 'husk' : 'song', sym: true, k: 0.08, disp: '0.014*sin(P.x*34.0)' });                       // the sac bulges out on both sides of the jaw
    M.ell([1.3, 0, 0.34], [0.3, 0.3, 0.26], { m: P.dead ? 'husk' : 'song', k: 0.1, disp: '0.014*sin(P.y*34.0)' });
    for (let i = 0; i < 3; i++) M.chain([[1.0 + i * 0.15, 0.2, 0.64], [1.04 + i * 0.16, 0.56 - i * 0.06, 0.48], [1.06 + i * 0.17, 0.52 - i * 0.07, 0.18]], [0.035, 0.03, 0.022], { m: 'ebon', sym: true, k: 0.02 }); // cords round it
    M.chain([[1.18, 0.34, 0.52], [1.5, 0.52, 0.5], [1.78, 0.4, 0.44], [1.88, 0.2, 0.4]], [0.12, 0.095, 0.06, 0.014], { m: 'horn', sym: true, k: 0.04 });   // tusks
    if (P.tilt) { M.ell([0.35, 0, 0.18], [0.66, 0.7, 0.26], { m: 'chitinD', k: 0.05 }); coxae25(M, T, DZ, 0.22);
      M.ell([1.58, 0, 0.56], [0.07, 0.13, 0.07], { sub: true, k: 0.02, m: 'bell' });
      for (let i = 0; i < 4; i++) M.cone([1.46, 0.035 + i * 0.055, 0.56], [1.52 - i * 0.02, 0.035 + i * 0.052, 0.44], 0.026, 0.006, { m: 'horn', sym: true, k: 0.01 }); }
  });
  if (P.dead) deadLegs(M, T);
  return M; }; }
const CANTOR_RIG = { legs: 'b', hx: [0.6, 0.12, -0.36], hy: 0.42, fx: [1.2, 0.12, -1.0], fy: [1.42, 1.66, 1.42], l1: 0.86, l2: 1.04, A: 0.36, duty: 0.68, wk: 1.12, piv: -0.12, sway: 0.03, br: 0.014,
  t25: { hx: [0.6, 0.08, -0.46], hy: [0.76, 0.84, 0.76], hz: 0.68, kz: 1.3, fy: [1.4, 1.62, 1.4], l1: 0.92, l2: 1.32, wk: 1.12, lift: 0.3 } };
SWARM.cantor = { r: 34, ppu: 2.9, rig: CANTOR_RIG, deadPose: { roll: 16, kink: 10 }, build: cantorBuild('cantor', false) };
SWARM.cantorb = { r: 34, ppu: 2.9, rig: CANTOR_RIG, deadPose: { roll: 16, kink: 10 }, build: cantorBuild('cantorb', true) };
