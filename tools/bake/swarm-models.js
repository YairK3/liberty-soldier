/* The Swarm: creature models for the SDF baker (see swarm.js for the DSL and renderer, swarm-run.mjs to run it).
   One species family: umber chitin plates with a faint oily sheen, pale bone for blades / spikes / rams, dark soft tissue in the
   joints, amber-to-acid bile in translucent sacs, small hot amber eyes and green gland lights. Every type has its own silhouette.
   Layers: 'r' = abdomen (rear), 'f' = thorax + head + weapons (front, drawn over the rear), 'x' = extras only seen in corpses (legs).
   Units: 1 = hitbox radius. +x forward, z up, ground z = 0. */
'use strict';
mat('chitin', { col: '#4a3428', gloss: 0.62, spec: 0.95, bump: 0.7, iri: 0.22, pit: 0.6, mott: 0.55, wet: 0.55 });   // dark umber plate
mat('chitinD', { col: '#2a2020', gloss: 0.7, spec: 1.0, bump: 0.6, iri: 0.35, pit: 0.5, mott: 0.4, wet: 0.7 });      // near-black polished plate
mat('shell', { col: '#96683a', gloss: 0.5, spec: 0.8, bump: 0.8, iri: 0.1, pit: 0.7, mott: 0.7, wet: 0.35 });        // sandy ochre plate
mat('shellR', { col: '#8a3a26', gloss: 0.55, spec: 0.85, bump: 0.7, iri: 0.12, pit: 0.6, mott: 0.6, wet: 0.4 });     // oxblood plate
mat('shellG', { col: '#77704a', gloss: 0.5, spec: 0.8, bump: 0.8, iri: 0.1, pit: 0.7, mott: 0.7, wet: 0.4 });        // olive plate
mat('slate', { col: '#4b4a50', gloss: 0.55, spec: 0.9, bump: 0.8, iri: 0.3, pit: 0.7, mott: 0.6, wet: 0.5 });        // cold slate plate
mat('bone', { col: '#b9a988', gloss: 0.42, spec: 0.55, bump: 0.5, pit: 0.25, ridge: 0.8, mott: 0.5, wet: 0.2 });     // ivory: blades, spikes, rams
mat('boneD', { col: '#8a785c', gloss: 0.4, spec: 0.5, bump: 0.6, pit: 0.4, ridge: 0.7, mott: 0.6, wet: 0.2 });       // stained bone
mat('ram', { col: '#9c917c', gloss: 0.38, spec: 0.5, bump: 0.9, pit: 0.9, ridge: 0.12, mott: 0.9, wet: 0.2, wear: 0.8 });       // weathered ram bone
mat('tip', { col: '#2a1c16', gloss: 0.8, spec: 1.0, bump: 0.2, pit: 0.1, mott: 0.2, wet: 0.8 });                     // black polished points
mat('flesh', { col: '#6a4038', gloss: 0.35, spec: 0.4, sss: 0.22, bump: 0.5, pit: 0.2, mott: 0.6, wet: 0.5 });       // joint tissue
mat('pale', { col: '#a8957a', gloss: 0.4, spec: 0.5, sss: 0.25, bump: 0.6, pit: 0.3, mott: 0.6, wet: 0.5 });         // grub skin
mat('under', { col: '#241a18', gloss: 0.3, spec: 0.3, bump: 0.4, pit: 0.2, mott: 0.3, wet: 0.2 });                   // belly, cavities
mat('sac', { col: '#9c5e18', gloss: 0.9, spec: 1.0, sss: 1, bump: 0.12, pit: 0, mott: 0.25, wet: 1, emis: [0.10, 0.06, 0.0] });   // amber bile sac
mat('sacG', { col: '#5f6c22', gloss: 0.9, spec: 1.0, sss: 1, bump: 0.12, pit: 0, mott: 0.25, wet: 1, emis: [0.05, 0.08, 0.0] });  // acid bile sac
mat('gland', { col: '#5c9a2c', gloss: 0.8, spec: 0.9, sss: 0.6, bump: 0.5, pit: 0.3, mott: 0.5, wet: 1, emis: [0.07, 0.3, 0.03] }); // the weak spot
mat('eye', { col: '#ff9a30', gloss: 0.95, spec: 1.0, bump: 0, pit: 0, mott: 0, wet: 1, emis: [2.6, 1.0, 0.16] });
mat('lamp', { col: '#b0e050', gloss: 0.9, spec: 1.0, bump: 0, pit: 0, mott: 0, wet: 1, emis: [0.3, 0.7, 0.1] });     // spiracle lights
mat('husk', { col: '#6a5a32', gloss: 0.3, spec: 0.3, sss: 0.12, bump: 0.9, pit: 0.6, mott: 0.8, wet: 0.4 });                    // a burst, deflated sac
mat('maw', { col: '#ffb040', gloss: 0.8, spec: 0.8, sss: 0.8, bump: 0.2, pit: 0, mott: 0.2, wet: 1, emis: [1.6, 0.8, 0.1] });

const lerp = (a, b, t) => a + (b - a) * t, sm = t => t * t * (3 - 2 * t);
const SWARM = {};

/* corpse helper: six folded legs (femur out, tibia curled back over the belly), from the type's rig */
function deadLegs(M, T) { const G = T.rig, hv = G.legs === 'b', r1 = (hv ? 0.15 : 0.085) * G.l1 * (G.wk || 1), mF = hv ? 'chitinD' : 'chitin';
  M.part('x', () => { for (let k = 0; k < 3; k++) { const hx = G.hx[k], kx = hx + (1 - k) * 0.22, out = G.hy + G.l1 * 0.62, cu = (k * 37 % 5) * 0.03;
    M.cone([hx, G.hy, 0.22], [kx, out, 0.34 + cu], r1, r1 * 0.8, { m: mF, sym: true });
    M.cone([kx, out, 0.34 + cu], [kx + (1 - k) * 0.12 + 0.08, G.hy + G.l1 * 0.2, 0.52 + cu], r1 * 0.75, r1 * 0.2, { m: 'boneD', sym: true, k: 0.02 }); } }); }
function mk(name, P, T) { const M = new Model(name); if (P.dead) M.dead = Object.assign({ piv: T.rig.piv, roll: 24, kink: 16, pitch: 0, drop: 0.1 }, T.deadPose || {}); return M; }

/* ---------------- skitter: flat scuttler: a crescent head shield with swept cheek horns, pincers, a saw-edged ribbed tail and a whip spine ---------------- */
SWARM.skitter = { r: 11, ppu: 5.5,
  rig: { legs: 'a', hx: [0.46, 0.2, -0.06], hy: 0.2, fx: [1.1, 0.2, -0.8], fy: [1.0, 1.34, 1.06], l1: 0.74, l2: 0.9, A: 0.4, duty: 0.55, wk: 1.5, piv: 0.1, sway: 0.075, br: 0.012 },
  build(P = {}) { const T = this, M = mk('skitter', P, T);
  M.part('r', () => {
    M.ell([-0.5, 0, 0.24], [0.8, 0.34, 0.17], { m: 'under' });
    const NS = 6;
    for (let i = 0; i < NS; i++) { const u = i / (NS - 1), x = 0.06 - i * 0.215, w = lerp(0.5, 0.2, Math.pow(u, 1.25)), z = lerp(0.33, 0.25, u);
      M.ell([x, 0, z], [0.16, w, lerp(0.17, 0.1, u)], { m: 'shell', rot: [0, 11, 0], k: 0.006, grad: 0.5, tint: i % 2 ? 0.86 : 1 });        // pleural plate
      M.ell([x + 0.01, 0, z + lerp(0.1, 0.06, u)], [0.13, w * 0.42, lerp(0.13, 0.08, u)], { m: 'chitin', rot: [0, 11, 0], k: 0.03, grad: 0.4 }); // raised axial ring
      M.cone([x - 0.02, w * 0.86, z - 0.02], [x - 0.2, w + 0.13, z - 0.06], 0.055, 0.012, { m: 'bone', sym: true, k: 0.03 }); }               // side spine
    for (let i = 0; i < 2; i++) M.ell([-0.26 - i * 0.5, lerp(0.27, 0.16, i), 0.4 - i * 0.04], [0.03, 0.03, 0.026], { m: P.dead ? 'under' : 'lamp', sym: true, k: 0.008 });
    M.chain([[-1.1, 0, 0.26], [-1.5, 0, 0.24], [-1.95, 0, 0.17]], [0.085, 0.05, 0.012], { m: 'boneD', k: 0.05 });                             // whip spine
  });
  M.part('f', () => {
    M.ell([0.2, 0, 0.27], [0.4, 0.42, 0.18], { m: 'under' });
    M.ell([0.52, 0, 0.33], [0.5, 0.8, 0.19], { m: 'shell', rot: [0, 6, 0], disp: '0.007*sin(length(P.xy-vec2(0.1,0.0))*40.0)' });             // crescent shield with growth rings
    M.ell([-0.15, 0, 0.3], [0.42, 0.5, 0.4], { sub: true, k: 0.06, m: 'under' });                                                            // notch the rear edge into a crescent
    M.ell([0.62, 0, 0.44], [0.4, 0.24, 0.15], { m: 'chitin', k: 0.05, grad: 0.3 });                                                          // raised central lobe
    for (let i = 0; i < 3; i++) M.ell([0.42 + i * 0.17, 0, 0.6], [0.022, 0.3, 0.07], { sub: true, k: 0.03, m: 'under' });                    // furrows across it
    M.chain([[0.2, 0.7, 0.3], [-0.12, 0.88, 0.27], [-0.5, 0.92, 0.2]], [0.11, 0.07, 0.012], { m: 'bone', sym: true, k: 0.07 });               // cheek horns sweep back
    M.ell([0.9, 0.3, 0.4], [0.06, 0.05, 0.045], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.01 });
    M.ell([0.8, 0.44, 0.39], [0.04, 0.035, 0.03], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.008 });
    M.ell([1.0, 0, 0.24], [0.17, 0.24, 0.12], { m: 'chitinD', k: 0.03 });                                                                   // mouth block
    const op = P.open ? 0.17 : 0;
    M.chain([[1.03, 0.17, 0.22], [1.28, 0.32 + op, 0.2], [1.48, 0.25 + op, 0.18], [1.6, 0.09 + op, 0.17]], [0.095, 0.075, 0.05, 0.012], { m: 'bone', sym: true, k: 0.03 }); // pincers
    M.cone([1.48, 0.25 + op, 0.18], [1.6, 0.09 + op, 0.17], 0.048, 0.01, { m: 'tip', sym: true, k: 0.008 });
    M.cone([0.95, 0.12, 0.33], [1.45, 0.5, 0.42], 0.022, 0.008, { m: 'chitinD', sym: true, k: 0.02 });                                       // antennae
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- hunter: lean leaping predator: needle body, hammer head with wide-set eyes, two long bone scythes held forward ---------------- */
SWARM.hunter = { r: 9, ppu: 6,
  rig: { legs: 'a', hx: [0.5, 0.22, -0.08], hy: 0.13, fx: [0.95, 0.1, -1.3], fy: [0.95, 1.3, 1.15], l1: 0.8, l2: 1.0, lm: [0.9, 1, 1.35], A: 0.5, duty: 0.5, wk: 1.35, piv: 0.0, sway: 0.09, br: 0.012, wag: 0.05 },
  build(P = {}) { const T = this, M = mk('hunter', P, T);
  M.part('r', () => {
    M.ell([-0.75, 0, 0.3], [0.9, 0.17, 0.13], { m: 'under' });
    for (let i = 0; i < 7; i++) { const u = i / 6, x = -0.05 - i * 0.24, w = lerp(0.33, 0.1, Math.pow(u, 0.9));
      M.ell([x, 0, lerp(0.38, 0.3, u)], [0.17, w, lerp(0.17, 0.09, u)], { m: 'shellR', rot: [0, 12, 0], k: 0.006, grad: 0.55, tint: i % 2 ? 0.8 : 1 });
      M.cone([x, 0, lerp(0.52, 0.37, u)], [x - 0.16, 0, lerp(0.66, 0.44, u)], 0.045, 0.01, { m: 'bone', k: 0.02 }); }                       // dorsal fin spines
    M.chain([[-1.55, 0.04, 0.3], [-1.85, 0.16, 0.27], [-2.1, 0.12, 0.22]], [0.05, 0.035, 0.008], { m: 'bone', sym: true, k: 0.03 });           // forked tail
    for (let i = 0; i < 2; i++) M.ell([-0.3 - i * 0.5, 0.2 - i * 0.05, 0.4], [0.026, 0.026, 0.022], { m: P.dead ? 'under' : 'lamp', sym: true, k: 0.006 });
  });
  M.part('f', () => {
    M.ell([0.3, 0, 0.36], [0.45, 0.2, 0.17], { m: 'chitinD' });                                                                              // long neck
    M.ell([0.2, 0, 0.42], [0.34, 0.34, 0.2], { m: 'shellR', k: 0.04, grad: 0.4 });                                                           // shoulder plate
    M.ell([0.62, 0, 0.42], [0.22, 0.17, 0.14], { m: 'shellR', k: 0.03, tint: 0.85, rot: [0, 8, 0] });
    M.ell([1.0, 0, 0.36], [0.2, 0.36, 0.15], { m: 'chitinD', k: 0.05 });                                                                    // hammer head
    M.ell([1.08, 0, 0.44], [0.16, 0.14, 0.1], { m: 'shellR', k: 0.04 });
    M.ell([1.02, 0.33, 0.4], [0.085, 0.075, 0.06], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.012 });                                      // wide-set eyes
    M.cone([1.15, 0.1, 0.3], [1.36, 0.06, 0.26], 0.05, 0.012, { m: 'bone', sym: true, k: 0.02 });                                            // fangs
    // scythes: shoulder -> elbow (out and up) -> long blade forward
    const st = P.strike ? 1 : 0, ex = lerp(0.72, 1.05, st), ey = lerp(0.74, 0.5, st), tx = lerp(1.95, 2.25, st), ty = lerp(0.36, 0.1, st);
    M.chain([[0.5, 0.2, 0.4], [ex, ey, 0.56]], [0.085, 0.07], { m: 'chitinD', sym: true, k: 0.04 });
    M.ell([ex, ey, 0.56], [0.1, 0.1, 0.09], { m: 'shellR', sym: true, k: 0.03 });
    const bl = Math.hypot(tx - ex, ty - ey), ba = Math.atan2(ty - ey, tx - ex) * 180 / Math.PI;
    M.ell([(ex + tx) / 2, (ey + ty) / 2, 0.47], [bl * 0.52, 0.105, 0.05], { m: 'bone', sym: true, k: 0.03, rot: [18, 7, ba], grad: 0.25 });     // the blade (tilted so its edge catches light)
    M.cone([lerp(ex, tx, 0.75), lerp(ey, ty, 0.75), 0.44], [tx + 0.08, ty - 0.03, 0.36], 0.05, 0.006, { m: 'tip', sym: true, k: 0.02 });
    for (let i = 0; i < 4; i++) { const u = 0.25 + i * 0.17; M.cone([lerp(ex, tx, u), lerp(ey, ty, u) - 0.05, 0.46], [lerp(ex, tx, u) + 0.1, lerp(ey, ty, u) - 0.17, 0.42], 0.03, 0.005, { m: 'bone', sym: true, k: 0.015 }); } // serrations
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- spitter: a long ribbed nozzle head and a caged glowing bile bulb on its back ---------------- */
SWARM.spitter = { r: 15, ppu: 5.5,
  rig: { legs: 'a', hx: [0.42, 0.14, -0.14], hy: 0.3, fx: [0.95, 0.12, -0.8], fy: [1.08, 1.36, 1.12], l1: 0.74, l2: 0.88, A: 0.36, duty: 0.6, wk: 1.9, piv: -0.05, sway: 0.05, br: 0.03, brf: 2.0 },
  build(P = {}) { const T = this, M = mk('spitter', P, T), sac = P.dead ? 'husk' : 'sacG', sk = P.dead ? 0.72 : 1;
  M.part('r', () => {
    M.ell([-0.62, 0, 0.3], [0.62, 0.46, 0.22], { m: 'under' });
    M.ell([-0.78, 0, 0.56], [0.62 * sk, 0.56 * sk, 0.44 * sk], { m: sac, k: 0.03 });                                                         // the bile bulb
    for (let i = 0; i < 3; i++) M.ell([-0.42 - i * 0.36, 0, 0.56], [0.075, (0.6 - Math.abs(i - 1) * 0.06) * sk, (0.47 - Math.abs(i - 1) * 0.04) * sk], { m: 'chitin', k: 0.03 });                 // cage ribs
    M.ell([-0.78, 0, 0.6], [0.66 * sk, 0.085, 0.46 * sk], { m: 'chitin', k: 0.03 });                                                         // spine strap
    M.ell([-0.5, 0.5, 0.32], [0.5, 0.17, 0.2], { m: 'shellG', sym: true, k: 0.03, rot: [0, 0, -8], grad: 0.4 });                              // hip plates
    M.cone([-1.3, 0, 0.36], [-1.62, 0, 0.3], 0.16, 0.05, { m: 'shellG', k: 0.06 });
    M.cone([-1.5, 0.1, 0.32], [-1.78, 0.22, 0.26], 0.05, 0.01, { m: 'bone', sym: true, k: 0.03 });
  });
  M.part('f', () => {
    M.ell([0.12, 0, 0.3], [0.45, 0.4, 0.2], { m: 'under' });
    M.plates(3, 0.5, -0.28, u => lerp(0.4, 0.5, u), u => lerp(0.2, 0.26, u), u => lerp(0.4, 0.47, u), { m: 'shellG', tilt: -10, over: 1.05 });   // hunched thorax, rising toward the bulb
    M.ell([0.1, 0.42, 0.36], [0.2, 0.14, 0.13], { m: sac, sym: true, k: 0.04 });                                                             // cheek glands
    M.cone([0.5, 0, 0.36], [1.42, 0, 0.3], 0.21, 0.115, { m: 'chitin', k: 0.05, disp: '0.012*sin(P.x*44.0)' });                              // ribbed nozzle
    M.ell([1.42, 0, 0.3], [0.1, 0.16, 0.15], { m: 'boneD', k: 0.02 });                                                                      // lip ring
    M.ell([1.5, 0, 0.3], [0.1, 0.085, 0.085], { sub: true, k: 0.02, m: P.dead ? 'under' : 'maw' });                                          // bore with bile in it
    M.ell([0.56, 0.17, 0.5], [0.055, 0.05, 0.04], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.01 });
    M.ell([0.72, 0.13, 0.46], [0.035, 0.03, 0.028], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.008 });
    M.cone([0.6, 0.2, 0.3], [0.95, 0.42, 0.22], 0.05, 0.012, { m: 'bone', sym: true, k: 0.03 });                                             // palps
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- bile spewer: a small armoured front dragging a bloated cluster of glowing sacs with mortar siphons ---------------- */
SWARM.spewer = { r: 20, ppu: 5,
  rig: { legs: 'b', hx: [0.6, 0.3, 0.0], hy: 0.32, fx: [1.1, 0.3, -0.5], fy: [1.1, 1.5, 1.35], l1: 0.78, l2: 0.9, A: 0.3, duty: 0.65, wk: 0.85, piv: 0.1, sway: 0.035, br: 0.035, brf: 1.7 },
  build(P = {}) { const T = this, M = mk('spewer', P, T), sac = P.dead ? 'husk' : 'sac', sk = P.dead ? 0.6 : 1;
  M.part('r', () => {
    M.ell([-0.7, 0, 0.46], [0.9, 0.78, 0.42], { m: 'pale', disp: '0.012*sin(P.x*26.0)' });                                                   // stretched ringed skin
    M.ell([-0.38, 0.4, 0.72], [0.4 * sk, 0.36 * sk, 0.34 * sk], { m: sac, sym: true, k: 0.07 });
    M.ell([-0.98, 0.42, 0.66], [0.4 * sk, 0.38 * sk, 0.32 * sk], { m: sac, sym: true, k: 0.07 });
    M.ell([-1.42, 0, 0.52], [0.36 * sk, 0.4 * sk, 0.3 * sk], { m: sac, k: 0.07 });
    M.ell([-0.74, 0, 0.9], [0.34 * sk, 0.26 * sk, 0.26 * sk], { m: sac, k: 0.06 });
    for (let i = 0; i < 4; i++) M.ell([-0.18 - i * 0.37, 0, 0.83 - i * 0.07 + (i === 1 || i === 2 ? 0.12 : 0)], [0.13, 0.3 - i * 0.04, 0.07], { m: 'chitin', k: 0.02, rot: [0, 10, 0], grad: 0.4 }); // tergites riding the swell
    for (const y of [1, -1]) { M.cone([-0.18, y * 0.16, 0.8], [-0.12, y * 0.2, 1.08], 0.12, 0.1, { m: 'chitinD', k: 0.03 });                 // mortar siphons
      M.ell([-0.115, y * 0.205, 1.1], [0.07, 0.07, 0.07], { sub: true, k: 0.015, m: P.dead ? 'under' : 'maw' }); }
    M.cone([-1.1, 0.72, 0.36], [-1.4, 0.95, 0.26], 0.07, 0.014, { m: 'bone', sym: true, k: 0.04 });
    M.ell([-0.68, 0, 0.6], [0.06, 0.8 * sk, 0.4 * sk], { m: 'chitin', k: 0.03 });                                                              // girdle between the sac rows
    M.ell([-1.2, 0, 0.52], [0.05, 0.62 * sk, 0.34 * sk], { m: 'chitin', k: 0.03 });
  });
  M.part('f', () => {
    M.ell([0.45, 0, 0.3], [0.5, 0.42, 0.2], { m: 'under' });
    M.plates(3, 0.95, 0.05, u => lerp(0.34, 0.52, u), u => lerp(0.2, 0.26, u), u => lerp(0.36, 0.46, u), { m: 'chitin', tilt: -9, over: 1.05 });
    M.ell([0.5, 0.42, 0.34], [0.34, 0.16, 0.16], { m: 'chitinD', sym: true, k: 0.04, rot: [0, 0, 12] });
    M.ell([1.1, 0, 0.3], [0.22, 0.28, 0.16], { m: 'chitinD', k: 0.04 });                                                                    // head
    M.chain([[1.2, 0.16, 0.26], [1.42, 0.24, 0.24], [1.52, 0.1, 0.22]], [0.07, 0.05, 0.012], { m: 'bone', sym: true, k: 0.03 });
    M.ell([1.14, 0.2, 0.4], [0.045, 0.04, 0.035], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.008 });
    M.ell([1.0, 0.25, 0.4], [0.035, 0.03, 0.028], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.008 });
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- brute: a wide plated tank: spiked shoulder bosses, crushing tusks, and a green gland bulging between its tail plates ---------------- */
SWARM.brute = { r: 26, ppu: 4.0,
  rig: { legs: 'b', hx: [0.6, 0.12, -0.36], hy: 0.42, fx: [1.2, 0.12, -1.0], fy: [1.3, 1.58, 1.34], l1: 0.82, l2: 0.98, A: 0.38, duty: 0.65, wk: 1.1, piv: -0.12, sway: 0.03, br: 0.01 },
  build(P = {}) { const T = this, M = mk('brute', P, T);
  M.part('r', () => {
    M.ell([-0.65, 0, 0.36], [0.75, 0.68, 0.3], { m: 'under' });
    M.plates(3, -0.12, -1.05, u => lerp(0.9, 0.66, u), u => lerp(0.36, 0.28, u), u => lerp(0.5, 0.42, u), { m: 'chitin', tilt: 9, over: 1.1, disp: '0.006*sin(P.y*30.0)' });
    for (let i = 0; i < 3; i++) { const x = -0.3 - i * 0.31, w = lerp(0.86, 0.66, i / 2); M.cone([x, w * 0.92, 0.42], [x - 0.16, w + 0.24, 0.36], 0.09, 0.016, { m: 'bone', sym: true, k: 0.04 }); } // flank spikes
    for (let i = 0; i < 3; i++) M.cone([-0.28 - i * 0.3, 0, 0.82 - i * 0.05], [-0.42 - i * 0.3, 0, 1.0 - i * 0.05], 0.08, 0.014, { m: 'bone', k: 0.03 });                                // dorsal spikes
    M.ell([-1.05, 0.4, 0.46], [0.36, 0.26, 0.26], { m: 'chitinD', sym: true, k: 0.03, rot: [0, 0, 24] });                                      // tail plates parted over the gland
    M.ell([-1.2, 0, 0.42], [0.3, 0.3, 0.27], { m: P.dead ? 'husk' : 'gland', k: 0.025, disp: '0.01*sin(P.y*40.0)*sin(P.x*40.0)' });           // the weak spot
  });
  M.part('f', () => {
    M.ell([0.4, 0, 0.36], [0.7, 0.7, 0.3], { m: 'under' });
    M.ell([0.32, 0, 0.56], [0.72, 0.98, 0.4], { m: 'chitin', rot: [0, 5, 0], disp: '0.006*sin(P.y*30.0)' });                                   // pronotum
    M.ell([0.3, 0, 0.9], [0.56, 0.12, 0.12], { m: 'chitinD', k: 0.1 });                                                                      // crest
    M.ell([0.3, 0.72, 0.62], [0.42, 0.32, 0.32], { m: 'chitinD', sym: true, k: 0.07, rot: [0, 0, 12] });                                      // shoulder bosses
    M.cone([0.4, 0.92, 0.66], [0.62, 1.3, 0.56], 0.13, 0.02, { m: 'bone', sym: true, k: 0.05 });
    M.cone([0.1, 0.96, 0.64], [-0.02, 1.34, 0.56], 0.11, 0.018, { m: 'bone', sym: true, k: 0.05 });
    M.cone([0.72, 0.6, 0.6], [1.05, 0.82, 0.5], 0.1, 0.018, { m: 'bone', sym: true, k: 0.05 });
    M.ell([1.08, 0, 0.4], [0.3, 0.4, 0.24], { m: 'chitinD', k: 0.05 });                                                                     // head, tucked under the collar
    M.ell([1.2, 0.26, 0.5], [0.05, 0.045, 0.04], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.008 });
    M.ell([1.08, 0.36, 0.48], [0.04, 0.035, 0.03], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.008 });
    M.chain([[1.2, 0.28, 0.3], [1.55, 0.5, 0.3], [1.82, 0.36, 0.28], [1.9, 0.12, 0.27]], [0.15, 0.12, 0.08, 0.02], { m: 'bone', sym: true, k: 0.04 });   // tusks
    M.cone([1.82, 0.36, 0.28], [1.9, 0.12, 0.27], 0.07, 0.016, { m: 'tip', sym: true, k: 0.01 });
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- charger: a pale bone battering ram with swept horns on a dark tapering body; the same green gland at the tail ---------------- */
SWARM.charger = { r: 28, ppu: 4.0,
  rig: { legs: 'b', hx: [0.45, 0.02, -0.45], hy: 0.38, fx: [1.1, 0.02, -1.15], fy: [1.22, 1.46, 1.22], l1: 0.8, l2: 0.98, A: 0.42, duty: 0.6, wk: 1.05, piv: -0.2, sway: 0.03, br: 0.01 },
  build(P = {}) { const T = this, M = mk('charger', P, T);
  M.part('r', () => {
    M.ell([-0.8, 0, 0.34], [0.75, 0.46, 0.26], { m: 'under' });
    M.plates(4, -0.25, -1.4, u => lerp(0.62, 0.4, u), u => lerp(0.34, 0.24, u), u => lerp(0.48, 0.38, u), { m: 'chitin', tilt: 10, over: 1.1, tintf: i => i % 2 ? 0.82 : 1 });
    for (let i = 0; i < 4; i++) M.cone([-0.36 - i * 0.28, 0, 0.78 - i * 0.05], [-0.52 - i * 0.28, 0, 0.98 - i * 0.07], 0.07, 0.012, { m: 'boneD', k: 0.03 });
    M.ell([-1.32, 0.3, 0.42], [0.3, 0.2, 0.22], { m: 'chitinD', sym: true, k: 0.03, rot: [0, 0, 22] });
    M.ell([-1.46, 0, 0.38], [0.26, 0.26, 0.24], { m: P.dead ? 'husk' : 'gland', k: 0.02, disp: '0.01*sin(P.y*40.0)*sin(P.x*40.0)' });
  });
  M.part('f', () => {
    M.ell([0.1, 0, 0.36], [0.6, 0.56, 0.3], { m: 'under' });
    M.ell([0.0, 0, 0.56], [0.52, 0.62, 0.4], { m: 'chitinD', disp: '0.008*sin(P.x*30.0)' });                                                  // muscled hump behind the ram
    M.ell([0.9, 0, 0.5], [0.78, 0.88, 0.3], { m: 'ram', rot: [0, 11, 0], k: 0.02, grad: 0.35 });               // the ram shield
    M.ell([0.22, 0, 0.6], [0.3, 0.7, 0.34], { m: 'chitinD', k: 0.05, grad: 0.3 });                                                            // dark collar over the ram's rear edge
    for (let i = 0; i < 3; i++) M.ell([0.62 + i * 0.3, 0, 0.82 - i * 0.1], [0.03, 0.7 - i * 0.12, 0.1], { sub: true, k: 0.05, m: 'boneD', rot: [0, 11, 0] }); // growth furrows
    M.ell([1.12, 0, 0.62], [0.62, 0.2, 0.24], { m: 'boneD', k: 0.08, rot: [0, 10, 0] });                                                     // ram ridge
    M.ell([1.62, 0.24, 0.36], [0.2, 0.2, 0.18], { m: 'ram', sym: true, k: 0.06 });                                                          // blunt twin prow
    M.chain([[0.42, 0.8, 0.52], [0.0, 1.02, 0.5], [-0.42, 1.08, 0.44]], [0.17, 0.11, 0.02], { m: 'bone', sym: true, k: 0.08 });               // swept horns
    for (let i = 0; i < 3; i++) M.ell([0.75 + i * 0.3, 0.52 - i * 0.1, 0.62 - i * 0.07], [0.09, 0.09, 0.06], { m: 'boneD', sym: true, k: 0.05 }); // studs
    M.ell([1.0, 0.84, 0.36], [0.05, 0.045, 0.04], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.008 });
    M.ell([1.16, 0.76, 0.34], [0.04, 0.035, 0.03], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.008 });
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- bile titan: a colossus on stilts: a slate carapace crowned with spines, amber bile sacs along the flanks, a lit maw between serrated jaws ---------------- */
SWARM.titan = { r: 60, ppu: 2.6,
  rig: { legs: 'c', hx: [0.6, 0.1, -0.42], hy: 0.42, fx: [1.65, 0.15, -1.6], fy: [1.7, 2.15, 1.8], l1: 1.25, l2: 1.6, A: 0.5, duty: 0.7, wk: 1, piv: -0.05, sway: 0.02, br: 0.012, mouth: 1.42 },
  deadPose: { roll: 14, kink: 10, drop: 0.2 },
  build(P = {}) { const T = this, M = mk('titan', P, T), sac = P.dead ? 'husk' : 'sac', sk = P.dead ? 0.65 : 1;
  M.part('r', () => {
    M.ell([-0.62, 0, 0.5], [0.8, 0.56, 0.36], { m: 'under' });
    for (let i = 0; i < 3; i++) M.ell([-0.24 - i * 0.38, 0.56 - i * 0.05, 0.5], [0.25 * sk, 0.24 * sk, 0.22 * sk], { m: sac, sym: true, k: 0.04 });   // flank sacs
    M.plates(4, -0.1, -1.3, u => lerp(0.62, 0.36, u), u => lerp(0.34, 0.24, u), u => lerp(0.74, 0.56, u), { m: 'slate', tilt: 10, over: 1.12, disp: '0.006*sin(P.y*34.0)' });
    for (let i = 0; i < 4; i++) M.cone([-0.2 - i * 0.3, 0, 1.02 - i * 0.07], [-0.4 - i * 0.3, 0, 1.3 - i * 0.1], 0.09, 0.014, { m: 'bone', k: 0.03 });   // dorsal spines
    for (let i = 0; i < 3; i++) M.cone([-0.3 - i * 0.32, lerp(0.5, 0.36, i / 2), 0.86 - i * 0.07], [-0.44 - i * 0.32, lerp(0.74, 0.52, i / 2), 0.98 - i * 0.08], 0.06, 0.012, { m: 'bone', sym: true, k: 0.03 });
    M.cone([-1.3, 0, 0.5], [-1.62, 0, 0.42], 0.2, 0.05, { m: 'slate', k: 0.08 });
  });
  M.part('f', () => {
    M.ell([0.4, 0, 0.5], [0.7, 0.6, 0.34], { m: 'under' });
    M.ell([0.32, 0, 0.8], [0.72, 0.76, 0.42], { m: 'slate', rot: [0, 6, 0], disp: '0.006*sin(P.y*34.0)' });                                     // carapace
    for (const y of [0, 0.3]) M.ell([0.3, y, 1.16 - y * 0.25], [0.56, 0.07, 0.1], { m: 'chitinD', k: 0.08, sym: y > 0 });                      // three keels
    M.cone([0.2, 0.6, 0.92], [0.0, 1.05, 1.0], 0.13, 0.02, { m: 'bone', sym: true, k: 0.06 });                                               // shoulder horns
    M.cone([0.55, 0.56, 0.9], [0.72, 0.98, 0.92], 0.11, 0.018, { m: 'bone', sym: true, k: 0.06 });
    M.cone([0.5, 0, 1.12], [0.3, 0, 1.46], 0.1, 0.016, { m: 'bone', k: 0.04 });
    M.ell([1.05, 0, 0.52], [0.4, 0.42, 0.3], { m: 'chitinD', k: 0.06 });                                                                    // head
    for (let i = 0; i < 3; i++) M.ell([1.12 + i * 0.07, 0.3 - i * 0.07, 0.72 - i * 0.05], [0.05, 0.045, 0.04], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.008 });
    M.ell([1.42, 0, 0.42], [0.17, 0.13, 0.13], { m: P.dead ? 'under' : 'maw', k: 0.02 });                                                    // the maw
    M.chain([[1.25, 0.26, 0.42], [1.6, 0.44, 0.42], [1.9, 0.32, 0.38], [2.0, 0.1, 0.36]], [0.15, 0.12, 0.08, 0.02], { m: 'bone', sym: true, k: 0.04 });
    for (let i = 0; i < 3; i++) M.cone([1.5 + i * 0.14, 0.36 - i * 0.03, 0.4], [1.52 + i * 0.14, 0.2 - i * 0.04, 0.38], 0.035, 0.006, { m: 'tip', sym: true, k: 0.015 });
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- descant (flyer): wasp-waisted diver: dark hump, wide glossy head, hooked talons, a banded sting ---------------- */
SWARM.flyer = { r: 11, ppu: 5.5,
  rig: { legs: 'a', hx: [0.4, 0.2, 0.0], hy: 0.16, fx: [0.8, 0.2, -0.5], fy: [0.8, 1.0, 0.85], l1: 0.55, l2: 0.7, A: 0.3, duty: 0.5, wk: 1.2, piv: 0.0, sway: 0.05, br: 0.015, wag: 0.06 },
  build(P = {}) { const T = this, M = mk('flyer', P, T);
  M.part('r', () => {
    for (let i = 0; i < 7; i++) { const u = i / 6, x = -0.1 - i * 0.24, w = lerp(0.26, 0.09, u) + (i === 1 ? 0.05 : 0);
      M.ell([x, 0, lerp(0.42, 0.36, u)], [0.17, w, w * 0.95], { m: i % 2 ? 'chitinD' : 'shell', rot: [0, 10, 0], k: 0.006, grad: 0.4, tint: i % 2 ? 1 : 1.15 }); }
    M.cone([-1.6, 0, 0.36], [-1.98, 0, 0.3], 0.06, 0.006, { m: 'bone', k: 0.03 });                                                           // sting
    M.ell([-0.34, 0, 0.5], [0.04, 0.04, 0.03], { m: P.dead ? 'under' : 'lamp', k: 0.008 });
  });
  M.part('f', () => {
    M.ell([0.28, 0, 0.42], [0.46, 0.4, 0.3], { m: 'chitinD', disp: '0.006*sin(P.x*40.0)' });                                                // thorax hump
    M.ell([0.2, 0.2, 0.56], [0.2, 0.1, 0.08], { m: 'shell', sym: true, k: 0.04, rot: [0, 0, -14] });                                          // wing roots
    M.ell([0.82, 0, 0.4], [0.22, 0.36, 0.2], { m: 'chitin', k: 0.03 });                                                                     // wide head
    M.ell([0.86, 0.26, 0.44], [0.13, 0.13, 0.11], { m: 'tip', sym: true, k: 0.02 });                                                         // big dark eyes
    M.ell([0.93, 0.29, 0.5], [0.045, 0.045, 0.035], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.01 });                                      // with a hot core
    M.chain([[0.7, 0.2, 0.3], [1.15, 0.4, 0.28], [1.45, 0.3, 0.22], [1.55, 0.12, 0.2]], [0.07, 0.055, 0.04, 0.008], { m: 'bone', sym: true, k: 0.03 }); // talons
    M.cone([1.0, 0.06, 0.34], [1.2, 0.03, 0.3], 0.04, 0.008, { m: 'bone', sym: true, k: 0.02 });
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- undertone (burrower): a pale ringed grub behind a toothed shovel head and two great digging spades ---------------- */
SWARM.burrower = { r: 17, ppu: 5,
  rig: { legs: 'b', hx: [0.2, -0.1, -0.4], hy: 0.36, fx: [0.45, -0.1, -0.75], fy: [1.0, 1.12, 0.98], l1: 0.5, l2: 0.62, A: 0.28, duty: 0.6, wk: 1.0, piv: 0.1, sway: 0.06, br: 0.02, wag: 0.05 },
  build(P = {}) { const T = this, M = mk('burrower', P, T);
  M.part('r', () => {
    for (let i = 0; i < 6; i++) { const u = i / 5, x = -0.02 - i * 0.27, w = lerp(0.58, 0.24, Math.pow(u, 1.3));
      M.ell([x, 0, lerp(0.38, 0.28, u)], [0.2, w, lerp(0.34, 0.2, u)], { m: 'pale', k: 0.02, tint: i % 2 ? 0.9 : 1 });                         // fat rings
      M.ell([x, 0, lerp(0.66, 0.44, u)], [0.1, w * 0.55, 0.07], { m: 'chitin', k: 0.02, rot: [0, 8, 0] });                                    // a small dark plate on each
      M.cone([x, w * 0.9, 0.3], [x - 0.08, w + 0.14, 0.24], 0.045, 0.01, { m: 'boneD', sym: true, k: 0.03 }); }                               // bristle pegs
    M.chain([[-1.45, 0.08, 0.26], [-1.68, 0.2, 0.22], [-1.78, 0.08, 0.2]], [0.06, 0.04, 0.008], { m: 'bone', sym: true, k: 0.03 });           // tail hooks
  });
  M.part('f', () => {
    M.ell([0.12, 0, 0.42], [0.46, 0.56, 0.32], { m: 'chitin', disp: '0.006*sin(P.x*30.0)' });                                                 // collar
    M.ell([0.72, 0, 0.36], [0.56, 0.6, 0.22], { m: 'boneD', rot: [0, 10, 0], k: 0.03, disp: '0.006*sin(P.y*30.0)' });                          // shovel head
    M.ell([0.8, 0, 0.5], [0.4, 0.1, 0.1], { m: 'chitin', k: 0.07 });
    for (let i = -2; i <= 2; i++) { const an = i * 0.36; M.cone([0.72 + 0.5 * Math.cos(an), 0.56 * Math.sin(an), 0.26], [0.72 + 0.72 * Math.cos(an), 0.76 * Math.sin(an), 0.18], 0.07, 0.014, { m: 'bone', k: 0.03 }); } // teeth
    M.ell([0.62, 0.38, 0.5], [0.045, 0.04, 0.035], { m: P.dead ? 'tip' : 'eye', sym: true, k: 0.008 });
    // spades: arm out, then a broad flat blade with claws
    M.chain([[0.2, 0.46, 0.34], [0.55, 0.92, 0.36]], [0.14, 0.12], { m: 'chitinD', sym: true, k: 0.05 });
    M.ell([0.98, 1.0, 0.28], [0.5, 0.25, 0.09], { m: 'bone', sym: true, k: 0.05, rot: [-12, 6, -18], grad: 0.3 });
    for (let i = 0; i < 4; i++) M.cone([1.3 + i * 0.03, 0.74 + i * 0.13, 0.24], [1.56 - i * 0.03, 0.66 + i * 0.15, 0.16], 0.055, 0.01, { m: 'tip', sym: true, k: 0.03 });
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- legs: femur and tibia segments, unit length along +x (hip or knee at x = -0.5), lit per angle like the bodies ---------------- */
const LEGSETS = {
  a: { cell: 96, femur() { const M = new Model('femurA'); M.L('f');   // light, wiry: dark chitin with a plated thigh and a pale knee
      M.cone([-0.5, 0, 0.16], [0.5, 0, 0.42], 0.115, 0.085, { m: 'chitinD' });
      M.ell([-0.15, 0, 0.32], [0.3, 0.115, 0.085], { m: 'chitin', k: 0.04, rot: [0, -15, 0], grad: 0.4 });
      M.ell([0.5, 0, 0.42], [0.11, 0.11, 0.1], { m: 'boneD', k: 0.03 });
      return M; },
    tibia() { const M = new Model('tibiaA'); M.L('f');
      M.cone([-0.5, 0, 0.42], [0.15, 0, 0.17], 0.09, 0.06, { m: 'chitinD' });
      M.ell([-0.2, 0, 0.34], [0.22, 0.085, 0.06], { m: 'chitin', k: 0.03, rot: [0, 21, 0] });
      M.cone([0.15, 0, 0.17], [0.56, 0, 0.02], 0.06, 0.012, { m: 'tip', k: 0.03 });
      M.cone([-0.12, 0, 0.3], [-0.26, 0, 0.47], 0.035, 0.006, { m: 'boneD', k: 0.02 });
      return M; } },
  b: { cell: 128, femur() { const M = new Model('femurB'); M.L('f');   // heavy, armoured
      M.cone([-0.5, 0, 0.22], [0.5, 0, 0.5], 0.2, 0.16, { m: 'chitinD' });
      M.ell([-0.05, 0, 0.47], [0.42, 0.2, 0.11], { m: 'chitin', k: 0.03, rot: [0, -16, 0], grad: 0.4 });
      M.ell([0.5, 0, 0.5], [0.18, 0.19, 0.15], { m: 'chitin', k: 0.04 });
      M.cone([0.42, 0, 0.6], [0.2, 0, 0.86], 0.07, 0.012, { m: 'boneD', k: 0.04 });
      return M; },
    tibia() { const M = new Model('tibiaB'); M.L('f');
      M.cone([-0.5, 0, 0.5], [0.1, 0, 0.22], 0.16, 0.11, { m: 'chitinD' });
      M.ell([-0.2, 0, 0.43], [0.3, 0.14, 0.08], { m: 'chitin', k: 0.03, rot: [0, 25, 0] });
      M.cone([0.1, 0, 0.22], [0.56, 0, 0.02], 0.11, 0.02, { m: 'tip', k: 0.04 });
      for (let i = 0; i < 2; i++) M.cone([-0.25 + i * 0.25, 0, 0.44 - i * 0.11], [-0.38 + i * 0.25, 0, 0.62 - i * 0.11], 0.04, 0.006, { m: 'boneD', k: 0.02 });
      return M; } },
  c: { cell: 256, femur() { const M = new Model('femurC'); M.L('f');   // titan stilts: long, plated, spurred
      M.cone([-0.5, 0, 0.2], [0.5, 0, 0.46], 0.12, 0.085, { m: 'chitinD' });
      for (let i = 0; i < 3; i++) M.ell([-0.3 + i * 0.27, 0, 0.3 + i * 0.07], [0.15, 0.125 - i * 0.012, 0.07], { m: 'slate', k: 0.02, rot: [0, -15, 0], grad: 0.5 });
      M.ell([0.5, 0, 0.46], [0.11, 0.12, 0.1], { m: 'chitin', k: 0.03 });
      M.cone([0.46, 0, 0.52], [0.3, 0, 0.72], 0.045, 0.008, { m: 'bone', k: 0.03 });
      return M; },
    tibia() { const M = new Model('tibiaC'); M.L('f');
      M.cone([-0.5, 0, 0.46], [0.2, 0, 0.16], 0.085, 0.05, { m: 'chitinD' });
      for (let i = 0; i < 2; i++) M.ell([-0.32 + i * 0.26, 0, 0.42 - i * 0.11], [0.13, 0.09 - i * 0.015, 0.05], { m: 'slate', k: 0.02, rot: [0, 23, 0], grad: 0.5 });
      M.cone([0.2, 0, 0.16], [0.56, 0, 0.02], 0.05, 0.01, { m: 'tip', k: 0.03 });
      for (let i = 0; i < 3; i++) M.cone([-0.3 + i * 0.2, 0, 0.42 - i * 0.085], [-0.4 + i * 0.2, 0, 0.56 - i * 0.085], 0.022, 0.004, { m: 'bone', k: 0.015 });
      return M; } },
};
async function bakeLegs(o, layout, ss, q) {
  layout.legs = layout.legs || {};
  for (const k of Object.keys(LEGSETS)) { const S = LEGSETS[k], span = 1.3, at = mk2d(8 * S.cell, 8 * S.cell), g = at.getContext('2d');
    ['femur', 'tibia'].forEach((seg, j) => { const M = S[seg](), sh = genShader(M, 'f', { ground: 5 }); // no ground under a lone segment
      g.drawImage(bakeAtlas(program('leg' + k + seg, sh.src), { n: 32, cols: 8, cell: S.cell, span, cx: 0, ss: Math.max(ss, 3), ztop: 1.0 }), 0, j * 4 * S.cell); });
    layout.legs[k] = { c: S.cell, w: span }; await __emit(`sw-legs-${k}.webp`, at.toDataURL('image/webp', q)); dropPrograms(); }
}
/* ---------------- baking ---------------- */
const PREV_BG = [[112, 58, 38], [58, 56, 58], [92, 118, 160]]; // hive, ash, frost ground (for the contact sheets)
function sheetPreview(t, T, lay, at, N) { // contact sheet: big views on three grounds + gameplay-size rows
  const picks = [0.08, 0.3, 0.55, 0.8].map(f => Math.round(f * N) % N), ppu = T.ppu, R = T.r, pz = +(window.__pz || 1.6), big = Math.ceil((lay.f.w + (lay.r ? lay.r.w * 0.6 : 0)) * R * ppu * pz) + 20, small = Math.ceil(lay.x.w * R * 2.16) + 12;
  const W = picks.length * big, H = 3 * big + 3 * small, cv = mk2d(W, H), g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
  const drawBug = (cx, cy, k, i) => { const th = i / N * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
    const cell = (im, L, row0) => { const C = L.c, S = L.w * R * k, ox = (L.x || 0) * R * k; g.drawImage(im, (i % 8) * C, (row0 + Math.floor(i / 8)) * C, C, C, cx + c * ox - S / 2, cy + s * ox - S / 2, S, S); };
    cell(at.x, lay.x, lay.x.rows); if (at.r) cell(at.r, lay.r, 0); cell(at.f, lay.f, 0); };
  for (let b = 0; b < 3; b++) { g.fillStyle = `rgb(${PREV_BG[b]})`; g.fillRect(0, b * big, W, big); g.fillRect(0, 3 * big + b * small, W, small);
    picks.forEach((i, j) => { drawBug(j * big + big / 2, b * big + big / 2, ppu * pz, i); });
    for (let j = 0; j < N && (j + 1) * small <= W; j++) drawBug(j * small + small / 2, 3 * big + b * small + small / 2, 2.16, Math.round(j * N / Math.floor(W / small)) % N); }
  return cv;
}
window.bakeSwarm = async function (o) {
  const only = o.only ? o.only.split(',') : null, N = +(o.angles || 32), ss = +(o.ss || 2), pk = +(o.ppu || 1), q = +(o.q || 0.9);
  const layout = o.prev || { angles: 32, types: {} };
  const want = k => !only || only.includes(k);
  for (const t of Object.keys(SWARM)) { if (!want(t)) continue; const T = SWARM[t], t0 = performance.now();
    const M = T.build({}), lay = {}, at = {}, all = genShader(M, 'all'), ba = M.bounds('all'), ztop = ba.zmax + 0.06, cols = 8, rows = Math.ceil(N / cols);
    const prevL = (o.prev && o.prev.types[t]) || {}, lw = l => !o.layers || o.layers.split(',').includes(l); // layers=d,x rebakes only those atlases of a type
    for (const l of ['r', 'f']) { if (!M.layers[l].length) continue; if (!lw(l)) { lay[l] = prevL[l]; continue; }
      const sh = genShader(M, l), b = sh.bounds[l], span = 2 * b.rad + 0.06, cell = Math.ceil(span * T.r * T.ppu * pk / 8) * 8;
      at[l] = bakeAtlas(program(t + l, sh.src), { n: N, cols, cell, span, cx: b.cx, ss, ztop });
      lay[l] = { c: cell, w: +span.toFixed(4), x: +b.cx.toFixed(4) }; await __emit(`sw-${t}-${l}.webp`, at[l].toDataURL('image/webp', q)); }
    // glow (rows 0..) and ground shadow (rows below) of the whole body, quarter resolution
    if (!lw('x')) lay.x = prevL.x; else { const span = 2 * (ba.rad + ba.zmax * 1.1) + 0.5, cell = Math.ceil(span * T.r * T.ppu * pk / 4 / 8) * 8, pr = program(t + 'all', all.src);
      const glow = bakeAtlas(pr, { n: N, cols, cell, span, cx: ba.cx, ss: 2, ztop, mode: 1 }), shad = bakeAtlas(pr, { n: N, cols, cell, span, cx: ba.cx, ss: 2, ztop, mode: 2 });
      const x = mk2d(cols * cell, rows * 2 * cell), g = x.getContext('2d'); g.drawImage(glow, 0, 0); g.filter = `blur(${Math.max(0.6, cell * 0.012)}px)`; g.drawImage(shad, 0, rows * cell); g.filter = 'none';
      at.x = x; lay.x = { c: cell, w: +span.toFixed(4), x: +ba.cx.toFixed(4), rows }; await __emit(`sw-${t}-x.webp`, x.toDataURL('image/webp', 0.86)); }
    if (!lw('d')) lay.d = prevL.d; else { const D = T.build({ dead: true }), sh = genShader(D, 'all'), b = D.bounds('all'), span = 2 * (b.rad + b.zmax * 0.6) + 0.3, cell = Math.ceil(span * T.r * T.ppu * pk * (T.r > 40 ? 0.6 : 0.75) / 8) * 8, pr = program(t + 'dead', sh.src), o2 = { n: 16, cols: 4, cell, span, cx: b.cx, ss, ztop: b.zmax + 0.06 };
      const body = bakeAtlas(pr, Object.assign({ tone: [0.75, 0.52, 0.2] }, o2)), shad = bakeAtlas(pr, Object.assign({ mode: 2 }, o2));
      const dc = mk2d(body.width, body.height), g = dc.getContext('2d'); g.filter = `blur(${Math.max(0.6, cell * 0.01)}px)`; g.drawImage(shad, 0, 0); g.filter = 'none'; g.drawImage(body, 0, 0);
      lay.d = { c: cell, w: +span.toFixed(4), x: +b.cx.toFixed(4) }; if (o.preview) at.d = dc; await __emit(`sw-${t}-d.webp`, dc.toDataURL('image/webp', 0.88)); }
    lay.r0 = T.r; lay.rig = T.rig;
    layout.types[t] = lay;
    if (o.preview) await __emit(`prev-${t}.png`, sheetPreview(t, T, lay, at, N).toDataURL('image/png'));
    dropPrograms(); console.log(t, 'done in', ((performance.now() - t0) / 1000).toFixed(1), 's', JSON.stringify(lay));
  }
  if (want('legs')) await bakeLegs(o, layout, ss, q);
  await __emit('swarm.json', layout);
};

/* ---------------- 2.5D bake (tilted orthographic camera; see docs/aaa/swarm25.md) ----------------
   Camera: fixed heading, pitched `tilt` degrees above the horizon (default 55); screen x = world x, screen y = y*sin(p) - z*cos(p).
   Every cell is one yaw (no rotation at run time) and is square; the bug's ground point (0, 0, 0) sits at (0.5, ay) of the cell
   in every cell, so a cell is drawn with that point on the bug's projected ground position. The sun stays fixed in the world.
   Files (assets/painted/): sw25-<type>-r / -f (rear, front layers: same frame, the front layer is cut where the rear is nearer the
   camera), sw25-<type>-g (glow, half res), sw25-<type>-s (ground shadow, quarter res, centred on the ground point), sw25-<type>-d
   (corpse with its shadow, 16 yaws). Layout: swarm25.json (copied into js/07o-swarm25.js by swarm-run.mjs). */
const TILT = { deg: 55 };
function tiltFrame(b, p, pad) { // span (in radii) and centre height for a square cell holding the model at every yaw
  const cp = Math.cos(p), sp = Math.sin(p), rad = Math.abs(b.cx) + b.rad + pad, w = 2 * rad, h = 2 * rad * sp + b.zmax * cp;
  const span = Math.max(w, h) + 0.04, zc = b.zmax / 2; return { span, zc, ay: 0.5 + zc * cp / span, t0: rad + b.zmax + 1 };
}
async function bake25Type(t, o, N, ss, q, prevL) {
  const T = SWARM[t], p = TILT.deg * Math.PI / 180, pk = +(o.ppu || 1), cols = 8, lw = l => !o.layers || o.layers.split(',').includes(l);
  const M = T.build({ tilt: true }), ba = M.bounds('all'), fr = tiltFrame(ba, p, 0.03), lay = Object.assign({}, prevL), at = {};
  const cell = Math.ceil(fr.span * T.r * T.ppu * pk / 8) * 8, base = { n: N, cols, span: fr.span, cx: 0, cy: 0, pitch: p, zc: fr.zc, t0: fr.t0, ss };
  for (const l of ['r', 'f']) { if (!M.layers[l].length) continue; if (!lw(l)) continue;
    const sh = genShader(M, l); at[l] = bakeAtlas(program(t + l + '25', sh.src), Object.assign({ cell }, base));
    lay[l] = { c: cell, w: +fr.span.toFixed(4), ay: +fr.ay.toFixed(4) }; await __emit(`sw25-${t}-${l}.webp`, at[l].toDataURL('image/webp', q)); }
  const all = program(t + 'all25', genShader(M, 'all').src);
  if (lw('g')) { const c2 = Math.ceil(cell / 2 / 8) * 8; at.g = bakeAtlas(all, Object.assign({}, base, { cell: c2, mode: 1, ss: 2 }));
    lay.g = { c: c2, w: +fr.span.toFixed(4), ay: +fr.ay.toFixed(4) }; await __emit(`sw25-${t}-g.webp`, at.g.toDataURL('image/webp', 0.86)); }
  if (lw('s')) { const sp = 2 * (Math.abs(ba.cx) + ba.rad + ba.zmax * 1.25) + 0.4, c4 = Math.ceil(sp * T.r * T.ppu * pk / 4 / 8) * 8; // ground shadow, centred on the ground point
    const raw = bakeAtlas(all, Object.assign({}, base, { cell: c4, span: sp, zc: 0, mode: 2, ss: 2 })), s = mk2d(raw.width, raw.height), g = s.getContext('2d');
    g.filter = `blur(${Math.max(0.6, c4 * 0.012)}px)`; g.drawImage(raw, 0, 0); g.filter = 'none'; at.s = s;
    lay.s = { c: c4, w: +sp.toFixed(4), ay: 0.5 }; await __emit(`sw25-${t}-s.webp`, s.toDataURL('image/webp', 0.86)); }
  if (lw('d')) { const D = T.build({ dead: true, tilt: true }), b = D.bounds('all'), f2 = tiltFrame(b, p, 0.25), cd = Math.ceil(f2.span * T.r * T.ppu * pk * (T.r > 40 ? 0.6 : 0.75) / 8) * 8;
    const pr = program(t + 'dead25', genShader(D, 'all').src), o2 = { n: 16, cols: 4, cell: cd, span: f2.span, cx: 0, cy: 0, pitch: p, zc: f2.zc, t0: f2.t0, ss };
    const body = bakeAtlas(pr, Object.assign({ tone: [0.75, 0.52, 0.2] }, o2)), shad = bakeAtlas(pr, Object.assign({ mode: 2 }, o2));
    const dc = mk2d(body.width, body.height), g = dc.getContext('2d'); g.filter = `blur(${Math.max(0.6, cd * 0.01)}px)`; g.drawImage(shad, 0, 0); g.filter = 'none'; g.drawImage(body, 0, 0);
    lay.d = { c: cd, w: +f2.span.toFixed(4), ay: +f2.ay.toFixed(4) }; at.d = dc; await __emit(`sw25-${t}-d.webp`, dc.toDataURL('image/webp', 0.88)); }
  lay.r0 = T.r; lay.rig = T.rig; lay.zmax = +ba.zmax.toFixed(4);
  return { lay, at };
}
/* contact sheet on ash ground: shadow, rear, front of 8 yaws at preview scale, a gameplay-size row, and corpses */
function sheet25(t, T, lay, at, N) {
  const pz = +(window.__pz || 1.4), R = T.r, k = T.ppu * pz, big = Math.ceil(lay.f.w * R * k), n = 8, W = n * big, small = Math.ceil(lay.f.w * R * 2.4);
  const H = big + small + (at.d ? Math.ceil(lay.d.w * R * k * 0.75) : 0) + 20, cv = mk2d(W, H), g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.fillStyle = '#3a3836'; g.fillRect(0, 0, W, H);
  const p = TILT.deg * Math.PI / 180;
  const cellAt = (im, L, i, cols, gx, gy, kk) => { const C = L.c, S = L.w * R * kk; g.drawImage(im, (i % cols) * C, Math.floor(i / cols) * C, C, C, gx - S / 2, gy - L.ay * S, S, S); };
  const bug = (i, gx, gy, kk) => { if (at.s) cellAt(at.s, lay.s, i, 8, gx, gy, kk); if (at.r) cellAt(at.r, lay.r, i, 8, gx, gy, kk); cellAt(at.f, lay.f, i, 8, gx, gy, kk); };
  for (let j = 0; j < n; j++) { const i = Math.round(j * N / n) % N; bug(i, j * big + big / 2, lay.f.ay * big, k); }
  const m = Math.floor(W / small); for (let j = 0; j < m; j++) bug(Math.round(j * N / m) % N, j * small + small / 2, big + lay.f.ay * small, 2.4);
  if (at.d) { const kd = k * 0.75, sd = Math.ceil(lay.d.w * R * kd); for (let j = 0; j < 16 && (j + 1) * sd <= W; j++) cellAt(at.d, lay.d, j, 4, j * sd + sd / 2, big + small + 10 + lay.d.ay * sd, kd); }
  return cv;
}
window.bakeSwarm25 = async function (o) {
  if (o.tilt) TILT.deg = +o.tilt;
  const only = o.only ? o.only.split(',') : null, N = +(o.angles || 32), ss = +(o.ss || 2), q = +(o.q || 0.9);
  const layout = (o.prev && o.prev.tilt == TILT.deg && o.prev) || { tilt: TILT.deg, angles: N, types: {} };
  for (const t of Object.keys(SWARM)) { if (only && !only.includes(t)) continue; const t0 = performance.now();
    const { lay, at } = await bake25Type(t, o, N, ss, q, layout.types[t] || {}); layout.types[t] = lay;
    if (o.preview && at.f) await __emit(`prev25-${t}.png`, sheet25(t, SWARM[t], lay, at, N).toDataURL('image/png'));
    dropPrograms(); console.log(t, '2.5D done in', ((performance.now() - t0) / 1000).toFixed(1), 's', JSON.stringify(lay)); }
  await __emit('swarm25.json', layout);
};
