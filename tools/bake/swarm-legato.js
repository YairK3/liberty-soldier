/* Legato: model for the Swarm baker (loaded by swarm-run.mjs after swarm-models.js; docs/aaa/enemy-legato.md).
   A resin spinner: a small eyed head and a narrow waist slung low between very long arched legs, and an abdomen that ends in a swollen amber
   spinneret. Three poses, baked as types of their own: legato (at rest), legatom (tail half up) and legatoa (tail curled over the
   head, spinneret pointing ahead: the throw). The hips never move between them, so the same live legs carry all three. */
'use strict';
mat('lgShell', { col: '#6e5a44', gloss: 0.55, spec: 0.85, bump: 0.8, iri: 0.2, pit: 0.6, mott: 0.75, wet: 0.5 });       // smoky plate
mat('lgPale', { col: '#c2a878', gloss: 0.45, spec: 0.6, bump: 0.6, pit: 0.3, ridge: 0.4, mott: 0.6, wet: 0.35 });       // dried resin along the plate edges
mat('lgResin', { col: '#ad6a18', gloss: 0.9, spec: 1.0, sss: 0.7, bump: 0.2, pit: 0, mott: 0.4, wet: 1, wear: 2.35, emis: [0.12, 0.05, 0.0] }); // wear > 2: a skin the light comes through (swarm.js)
mat('lgResinH', { col: '#c47a1c', gloss: 0.92, spec: 1.0, sss: 0.7, bump: 0.2, pit: 0, mott: 0.4, wet: 1, wear: 2.7, emis: [0.3, 0.13, 0.004] }); // swollen and lit before a throw
mat('lgHusk', { col: '#7a5524', gloss: 0.5, spec: 0.5, sss: 0.3, bump: 0.9, pit: 0.5, mott: 0.8, wet: 0.7 });

const LGRIG = { legs: 'a', hx: [0.4, 0.1, -0.16], hy: 0.22, fx: [1.75, 0.25, -1.55], fy: [1.55, 2.3, 1.7], l1: 1.05, l2: 1.5, A: 0.6, duty: 0.6, wk: 0.78, piv: -0.12, sway: 0.04, br: 0.02, brf: 1.8,
  t25: { hx: [0.42, 0.12, -0.18], hy: [0.27, 0.31, 0.27], hz: [0.74, 0.72, 0.7], kz: 1.95, l1: 1.55, l2: 2.4, fx: [1.95, 0.3, -1.75], fy: [1.65, 2.45, 1.85], wk: 0.62, lift: 0.55, grip: 1 } };
const LGDZ = 0.4; // how high the body hangs over its top-down height

/* the abdomen as a curve from the waist: seg(i) = centre, pitch and size of piece i. curl = how far every joint bends up (degrees) */
function lgTail(curl) { let x = -0.2, z = 0.36, t = curl * 0.5; const o = [], L = [0.2, 0.25, 0.27, 0.25, 0.21];
  for (let i = 0; i < 5; i++) { const c = Math.cos(t * Math.PI / 180), s = Math.sin(t * Math.PI / 180); o.push([x - c * L[i] * 0.5, z + s * L[i] * 0.5, t]); x -= c * L[i]; z += s * L[i]; t += curl; } o.push([x, z, t - curl]); return o; }
function lgBuild(name, curl, hot) { return function (P = {}) {
  const T = this, M = mk(name, P, T), dead = P.dead; lift25(M, P, LGDZ);
  const eye = dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', res = dead ? 'lgHusk' : hot ? 'lgResinH' : 'lgResin', S = lgTail(dead ? -7 : curl);
  const at = (i, dx, dy, dz) => { const [x, z, t] = S[i], a = t * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [x + dx * c + dz * s, dy, z - dx * s + dz * c]; }; // local: x toward the head, z out of the back
  M.part('r', () => {
    M.ell(at(0, 0, 0, 0), [0.2, 0.13, 0.12], { m: 'flesh' });                                                          // the waist
    const w = [0.2, 0.33, 0.4, 0.36], h = [0.15, 0.25, 0.31, 0.29];
    for (let i = 1; i < 4; i++) { const t = S[i][2];
      M.ell(at(i, 0, 0, -0.02), [0.2, w[i] * 0.93, h[i] * 0.95], { m: 'chitinD', k: 0.05, rot: [0, t, 0] });
      M.ell(at(i, 0.02, 0, 0.05), [0.19, w[i], h[i]], { m: 'lgShell', k: 0.01, rot: [0, t + 9, 0], grad: 0.5, tint: i % 2 ? 0.86 : 1.05 }); // back plates
      M.ell(at(i, -0.1, 0, h[i] * 0.3), [0.035, w[i] * 0.93, h[i] * 0.86], { m: 'lgPale', k: 0.02, rot: [0, t + 9, 0] });                    // pale rim of dried resin
      M.cone(at(i, -0.05, w[i] * 0.82, 0.05), at(i, -0.2, w[i] + 0.13, 0.03), 0.045, 0.008, { m: 'bone', sym: true, k: 0.025 });
      if (!dead) M.ell(at(i, 0.0, w[i] * 0.55, h[i] * 0.8), [0.05, 0.035, 0.03], { m: res, sym: true, k: 0.012 }); }                        // resin showing between the plates
    const sk = dead ? 0.7 : hot ? 1.12 : 1, t4 = S[4][2];                                                              // the spinneret: a swollen bulb in a cradle of ribs, three spigots
    M.ell(at(4, 0.02, 0, 0.02), [0.31 * sk, 0.35 * sk, 0.31 * sk], { m: res, k: 0.02, rot: [0, t4, 0] });
    for (let q = 0; q < 2; q++) M.ell(at(4, -0.02, 0.2 * sk, -0.08), [0.17 * sk, 0.18 * sk, 0.18 * sk], { m: res, sym: true, k: 0.05, rot: [0, t4, 0] });
    for (let q = -1; q <= 1; q++) M.chain([at(4, 0.22, q * 0.2, 0.26 - Math.abs(q) * 0.08), at(4, 0.0, q * 0.23 * sk, 0.33 * sk - Math.abs(q) * 0.11), at(4, -0.22, q * 0.13, 0.22 - Math.abs(q) * 0.06)], [0.05, 0.042, 0.02], { m: 'chitin', k: 0.025 });
    for (let q = -1; q <= 1; q++) { M.cone(at(5, 0.05, q * 0.09, q ? -0.05 : 0.07), at(5, -0.17, q * 0.12, q ? -0.07 : 0.1), 0.062, 0.03, { m: 'lgPale', k: 0.03 });
      if (!dead) M.ell(at(5, -0.18, q * 0.122, q ? -0.072 : 0.102), [0.028, 0.028, 0.028], { m: hot ? 'mawT' : 'lgResinH', k: 0.008 }); }
  });
  M.part('f', () => { const nod = curl > 20 ? 0.07 : 0;                                                                // the head goes down as the tail comes over
    M.ell([0.12, 0, 0.32], [0.42, 0.24, 0.19], { m: 'chitinD' });
    M.ell([0.1, 0, 0.43], [0.36, 0.27, 0.17], { m: 'lgShell', k: 0.03, rot: [0, 4, 0], grad: 0.45, disp: '0.006*sin(P.x*46.0)' });   // carapace
    M.ell([0.08, 0, 0.58], [0.26, 0.045, 0.05], { m: 'lgPale', k: 0.04 });                                             // pale ridge down its middle
    for (let i = 0; i < 2; i++) M.cone([0.12 - i * 0.18, 0.05, 0.6 - i * 0.02], [-0.02 - i * 0.18, 0.09, 0.76 - i * 0.03], 0.04, 0.006, { m: 'bone', sym: true, k: 0.025 });
    M.ell([0.56, 0, 0.36 - nod], [0.23, 0.22, 0.18], { m: 'lgShell', k: 0.05, tint: 0.92, rot: [0, 12, 0] });              // head
    M.ell([0.6, 0, 0.26 - nod], [0.19, 0.18, 0.13], { m: 'chitinD', k: 0.03 });
    M.ell([0.75, 0.075, 0.42 - nod], [0.062, 0.062, 0.06], { m: eye, sym: true, k: 0.008 });                               // eyes: two big in front, a row of small ones round the brow
    M.ell([0.7, 0.175, 0.44 - nod], [0.045, 0.045, 0.043], { m: eye, sym: true, k: 0.008 });
    M.ell([0.64, 0.085, 0.53 - nod], [0.036, 0.036, 0.034], { m: eye, sym: true, k: 0.007 });
    M.ell([0.56, 0.18, 0.51 - nod], [0.032, 0.032, 0.03], { m: eye, sym: true, k: 0.007 });
    M.ell([0.62, 0.0, 0.5 - nod], [0.12, 0.04, 0.06], { m: 'lgPale', k: 0.03 });
    M.chain([[0.7, 0.09, 0.27 - nod], [0.86, 0.12, 0.24 - nod], [0.9, 0.08, 0.06 - nod]], [0.085, 0.07, 0.03], { m: 'chitin', sym: true, k: 0.03 });   // jaws, fangs down
    M.cone([0.9, 0.08, 0.1 - nod], [0.87, 0.03, -0.12 - nod], 0.035, 0.005, { m: 'bone', sym: true, k: 0.012 });
    M.chain([[0.58, 0.2, 0.26 - nod], [0.86, 0.36, 0.36 - nod], [1.06, 0.26, 0.14 - nod], [1.1, 0.19, 0.0]], [0.05, 0.042, 0.03, 0.01], { m: 'lgPale', sym: true, k: 0.02 }); // feelers
    if (P.tilt) { M.ell([0.1, 0, 0.18], [0.38, 0.21, 0.13], { m: 'under', k: 0.04 }); if (!dead) coxae25(M, T, LGDZ, 0.115); }
  });
  if (dead) M.part('x', () => { // long legs drawn in: thighs up and out, shins folded back over the body, no two alike
    for (let i = 0; i < 6; i++) { const k = i >> 1, s = i & 1 ? 1 : -1, j = (i * 37 % 11) / 11, hx = 0.42 - k * 0.3, a = [0.75, 0.05, -0.8][k] + (j - 0.5) * 0.3, kx = hx + a * 0.75, ky = s * (0.95 + j * 0.25), kz = 0.62 + j * 0.3;
      const fx = kx - a * (0.25 + j * 0.3) + 0.1, fy = s * (0.12 + 0.3 * j), fz = 0.95 - j * 0.35, mx = (kx + fx) / 2 + a * 0.18, my = (ky + fy) / 2 + s * 0.12, mz = (kz + fz) / 2 + 0.25;
      M.chain([[hx, s * 0.2, 0.3], [(hx + kx) / 2, s * 0.62, 0.62 + j * 0.2], [kx, ky, kz]], [0.075, 0.1, 0.065], { m: 'chitin', k: 0.03 });
      M.ell([kx, ky, kz], [0.085, 0.085, 0.085], { m: 'lgPale', k: 0.03 });
      M.chain([[kx, ky, kz], [mx, my, mz], [fx, fy, fz]], [0.06, 0.045, 0.01], { m: 'boneD', k: 0.02 }); } });
  return M; }; }
const lgType = (name, curl, hot) => ({ r: 16, ppu: 5.5, ppu25: 3.6, rig: LGRIG, deadPose: { roll: 32, kink: 14, pitch: 0, drop: 0.12 }, build: lgBuild(name, curl, hot) });
SWARM.legato = lgType('legato', 5, false);
SWARM.legatom = lgType('legatom', 22, true);
SWARM.legatoa = lgType('legatoa', 39, true);
