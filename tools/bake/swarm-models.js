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

// seen from the side the emitters are bigger on screen: the same lights with less heat, so they keep their colour and shape
mat('eyeT', { col: '#e8560e', gloss: 0.95, spec: 1.0, bump: 0, pit: 0, mott: 0, wet: 1, emis: [0.62, 0.11, 0.006] });
mat('mawT', { col: '#e07a18', gloss: 0.8, spec: 0.8, sss: 0.8, bump: 0.2, pit: 0, mott: 0.3, wet: 1, emis: [0.7, 0.26, 0.02] });
mat('glandT', { col: '#4f8a28', gloss: 0.8, spec: 0.9, sss: 0.6, bump: 0.5, pit: 0.3, mott: 0.6, wet: 1, emis: [0.03, 0.14, 0.012] });
/* 2.5D helpers for the six ground bugs (P.tilt only, so the top-down bake never sees them). lift25: everything built after it stands
   dz higher, on its legs (not in a corpse). coxae25: the ball joints the drawn legs plug into, at the hips of rig.t25; `dz` = that lift. */
function lift25(M, P, dz) { if (!P.tilt || P.dead) return; const part = M.part; M.part = (l, fn) => part.call(M, l, () => M.frame([0, 0, 0], [0, 0, 0], fn, [0, 0, dz])); }
function coxae25(M, T, dz, r, m = 'chitinD') { const G = Object.assign({}, T.rig, T.rig.t25), at = (v, k) => Array.isArray(v) ? v[k] : v;
  for (let k = 0; k < 3; k++) { const y = at(G.hy, k), z = at(G.hz, k) - dz; M.cone([G.hx[k], y * 0.35, z - r * 0.5], [G.hx[k], y - r * 0.35, z], r * 1.15, r * 0.95, { m, sym: true, k: 0.05 });
    M.ell([G.hx[k], y - r * 0.2, z + r * 0.35], [r * 0.95, r * 0.8, r * 0.8], { m: 'chitin', sym: true, k: 0.02 }); } }

/* ---------------- skitter: flat scuttler: a crescent head shield with swept cheek horns, pincers, a saw-edged ribbed tail and a whip spine ---------------- */
SWARM.skitter = { r: 11, ppu: 5.5,
  rig: { legs: 'a', hx: [0.46, 0.2, -0.06], hy: 0.2, fx: [1.1, 0.2, -0.8], fy: [1.0, 1.34, 1.06], l1: 0.74, l2: 0.9, A: 0.4, duty: 0.55, wk: 1.5, piv: 0.1, sway: 0.075, br: 0.012,
    t25: { hx: [0.6, 0.2, -0.25], hy: [0.74, 0.8, 0.5], hz: [0.4, 0.38, 0.36], kz: 0.66, l1: 0.62, l2: 1.02, fx: [1.2, 0.2, -0.95], fy: [1.45, 1.75, 1.4], wk: 1.3, lift: 0.34 } },
  build(P = {}) { const T = this, M = mk('skitter', P, T); lift25(M, P, 0.24);
  M.part('r', () => {
    M.ell([-0.5, 0, 0.24], [0.8, 0.34, 0.17], { m: 'under' });
    const NS = 6;
    for (let i = 0; i < NS; i++) { const u = i / (NS - 1), x = 0.06 - i * 0.215, w = lerp(0.5, 0.2, Math.pow(u, 1.25)), z = lerp(0.33, 0.25, u);
      M.ell([x, 0, z], [0.16, w, lerp(0.17, 0.1, u)], { m: 'shell', rot: [0, 11, 0], k: 0.006, grad: 0.5, tint: i % 2 ? 0.86 : 1 });        // pleural plate
      M.ell([x + 0.01, 0, z + lerp(0.1, 0.06, u)], [0.13, w * 0.42, lerp(0.13, 0.08, u)], { m: 'chitin', rot: [0, 11, 0], k: 0.03, grad: 0.4 }); // raised axial ring
      M.cone([x - 0.02, w * 0.86, z - 0.02], [x - 0.2, w + 0.13, z - 0.06], 0.055, 0.012, { m: 'bone', sym: true, k: 0.03 }); }               // side spine
    for (let i = 0; i < 2; i++) M.ell([-0.26 - i * 0.5, lerp(0.27, 0.16, i), 0.4 - i * 0.04], [0.03, 0.03, 0.026], { m: P.dead ? 'under' : 'lamp', sym: true, k: 0.008 });
    M.chain([[-1.1, 0, 0.26], [-1.5, 0, 0.24], [-1.95, 0, 0.17]], [0.085, 0.05, 0.012], { m: 'boneD', k: 0.05 });                             // whip spine
    if (P.tilt) { for (let i = 0; i < 5; i++) { const u = i / 5, x = 0.02 - i * 0.215, w = lerp(0.5, 0.2, Math.pow(u, 1.25));                  // flanks: soft pleats under the plates, then belly rings
        M.ell([x, w * 0.66, 0.19], [0.1, 0.11, 0.13], { m: 'flesh', sym: true, k: 0.03, tint: 1.1 });
        M.ell([x, 0, 0.13], [0.13, w * 0.72, 0.11], { m: 'chitinD', k: 0.015 }); } }
  });
  M.part('f', () => {
    M.ell([0.2, 0, 0.27], [0.4, 0.42, 0.18], { m: 'under' });
    M.ell([0.52, 0, 0.33], [0.5, 0.8, 0.19], { m: 'shell', rot: [0, 6, 0], disp: '0.007*sin(length(P.xy-vec2(0.1,0.0))*40.0)' });             // crescent shield with growth rings
    M.ell([-0.15, 0, 0.3], [0.42, 0.5, 0.4], { sub: true, k: 0.06, m: 'under' });                                                            // notch the rear edge into a crescent
    M.ell([0.62, 0, 0.44], [0.4, 0.24, 0.15], { m: 'chitin', k: 0.05, grad: 0.3 });                                                          // raised central lobe
    for (let i = 0; i < 3; i++) M.ell([0.42 + i * 0.17, 0, 0.6], [0.022, 0.3, 0.07], { sub: true, k: 0.03, m: 'under' });                    // furrows across it
    M.chain([[0.2, 0.7, 0.3], [-0.12, 0.88, 0.27], [-0.5, 0.92, 0.2]], [0.11, 0.07, 0.012], { m: 'bone', sym: true, k: 0.07 });               // cheek horns sweep back
    M.ell([0.9, 0.3, 0.4], [0.06, 0.05, 0.045], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.01 });
    M.ell([0.8, 0.44, 0.39], [0.04, 0.035, 0.03], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
    M.ell([1.0, 0, 0.24], [0.17, 0.24, 0.12], { m: 'chitinD', k: 0.03 });                                                                   // mouth block
    const op = P.open ? 0.17 : 0;
    M.chain([[1.03, 0.17, 0.22], [1.28, 0.32 + op, 0.2], [1.48, 0.25 + op, 0.18], [1.6, 0.09 + op, 0.17]], [0.095, 0.075, 0.05, 0.012], { m: 'bone', sym: true, k: 0.03 }); // pincers
    M.cone([1.48, 0.25 + op, 0.18], [1.6, 0.09 + op, 0.17], 0.048, 0.01, { m: 'tip', sym: true, k: 0.008 });
    M.cone([0.95, 0.12, 0.33], [1.45, 0.5, 0.42], 0.022, 0.008, { m: 'chitinD', sym: true, k: 0.02 });                                       // antennae
    if (P.tilt) { M.ell([0.2, 0, 0.14], [0.46, 0.38, 0.17], { m: 'chitinD', k: 0.04 }); coxae25(M, T, 0.24, 0.13);
      M.chain([[0.2, 0.78, 0.33], [0.62, 0.7, 0.36], [0.9, 0.42, 0.42], [0.98, 0.14, 0.46]], [0.04, 0.055, 0.055, 0.04], { m: 'shell', sym: true, k: 0.05, tint: 1.15 });   // rolled brow
      M.ell([1.0, 0, 0.27], [0.2, 0.33, 0.17], { m: 'chitinD', k: 0.03 });                                                                  // face below it
      M.ell([1.13, 0, 0.31], [0.11, 0.11, 0.13], { m: 'shellR', k: 0.03 });                                                                 // nose plate
      M.ell([1.06, 0.25, 0.36], [0.075, 0.07, 0.065], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.012 });
      M.ell([1.14, 0.15, 0.4], [0.036, 0.034, 0.032], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
      M.ell([1.06, 0.2, 0.2], [0.13, 0.12, 0.12], { m: 'boneD', sym: true, k: 0.04 });                                                      // jaw muscles
      for (let i = 0; i < 3; i++) M.cone([1.16, 0.03 + i * 0.055, 0.2], [1.27, 0.02 + i * 0.05, 0.1], 0.026, 0.005, { m: 'bone', sym: true, k: 0.01 }); } // teeth
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- hunter: lean leaping predator: needle body, hammer head with wide-set eyes, two long bone scythes held forward ---------------- */
SWARM.hunter = { r: 9, ppu: 6,
  rig: { legs: 'a', hx: [0.5, 0.22, -0.08], hy: 0.13, fx: [0.95, 0.1, -1.3], fy: [0.95, 1.3, 1.15], l1: 0.8, l2: 1.0, lm: [0.9, 1, 1.35], A: 0.5, duty: 0.5, wk: 1.35, piv: 0.0, sway: 0.09, br: 0.012, wag: 0.05,
    t25: { hx: [0.46, 0.18, -0.1], hy: [0.25, 0.27, 0.28], hz: [0.62, 0.58, 0.5], kz: 1.25, l1: 0.95, l2: 1.4, lm: [0.95, 1, 1.18], wk: 0.9, lift: 0.4 } },
  build(P = {}) { const T = this, M = mk('hunter', P, T); lift25(M, P, 0.36);
  M.part('r', () => {
    M.ell([-0.75, 0, 0.3], [0.9, 0.17, 0.13], { m: 'under' });
    for (let i = 0; i < 7; i++) { const u = i / 6, x = -0.05 - i * 0.24, w = lerp(0.33, 0.1, Math.pow(u, 0.9));
      M.ell([x, 0, lerp(0.38, 0.3, u)], [0.17, w, lerp(0.17, 0.09, u)], { m: 'shellR', rot: [0, 12, 0], k: 0.006, grad: 0.55, tint: i % 2 ? 0.8 : 1 });
      M.cone([x, 0, lerp(0.52, 0.37, u)], [x - 0.16, 0, lerp(0.66, 0.44, u)], 0.045, 0.01, { m: 'bone', k: 0.02 }); }                       // dorsal fin spines
    M.chain([[-1.55, 0.04, 0.3], [-1.85, 0.16, 0.27], [-2.1, 0.12, 0.22]], [0.05, 0.035, 0.008], { m: 'bone', sym: true, k: 0.03 });           // forked tail
    for (let i = 0; i < 2; i++) M.ell([-0.3 - i * 0.5, 0.2 - i * 0.05, 0.4], [0.026, 0.026, 0.022], { m: P.dead ? 'under' : 'lamp', sym: true, k: 0.006 });
    if (P.tilt) for (let i = 0; i < 6; i++) { const u = i / 6, x = -0.08 - i * 0.24, w = lerp(0.33, 0.1, Math.pow(u, 0.9));                    // belly rings and side keels
      M.ell([x, 0, 0.25], [0.12, w * 0.62, lerp(0.14, 0.07, u)], { m: 'chitinD', k: 0.012 });
      M.cone([x + 0.04, w * 0.8, 0.33], [x - 0.13, w + 0.09, 0.28], 0.04, 0.008, { m: 'boneD', sym: true, k: 0.02 }); }
  });
  M.part('f', () => {
    M.ell([0.3, 0, 0.36], [0.45, 0.2, 0.17], { m: 'chitinD' });                                                                              // long neck
    M.ell([0.2, 0, 0.42], [0.34, 0.34, 0.2], { m: 'shellR', k: 0.04, grad: 0.4 });                                                           // shoulder plate
    M.ell([0.62, 0, 0.42], [0.22, 0.17, 0.14], { m: 'shellR', k: 0.03, tint: 0.85, rot: [0, 8, 0] });
    M.ell([1.0, 0, 0.36], [0.2, 0.36, 0.15], { m: 'chitinD', k: 0.05 });                                                                    // hammer head
    M.ell([1.08, 0, 0.44], [0.16, 0.14, 0.1], { m: 'shellR', k: 0.04 });
    M.ell([1.02, 0.33, 0.4], [0.085, 0.075, 0.06], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.012 });                                      // wide-set eyes
    M.cone([1.15, 0.1, 0.3], [1.36, 0.06, 0.26], 0.05, 0.012, { m: 'bone', sym: true, k: 0.02 });                                            // fangs
    // scythes: shoulder -> elbow (out and up) -> long blade forward
    const st = P.strike ? 1 : 0, ex = lerp(0.72, 1.05, st), ey = lerp(0.74, 0.5, st), tx = lerp(1.95, 2.25, st), ty = lerp(0.36, 0.1, st);
    M.chain([[0.5, 0.2, 0.4], [ex, ey, 0.56]], [0.085, 0.07], { m: 'chitinD', sym: true, k: 0.04 });
    M.ell([ex, ey, 0.56], [0.1, 0.1, 0.09], { m: 'shellR', sym: true, k: 0.03 });
    const bl = Math.hypot(tx - ex, ty - ey), ba = Math.atan2(ty - ey, tx - ex) * 180 / Math.PI;
    M.ell([(ex + tx) / 2, (ey + ty) / 2, 0.47], [bl * 0.52, 0.105, 0.05], { m: 'bone', sym: true, k: 0.03, rot: [18, 7, ba], grad: 0.25 });     // the blade (tilted so its edge catches light)
    M.cone([lerp(ex, tx, 0.75), lerp(ey, ty, 0.75), 0.44], [tx + 0.08, ty - 0.03, 0.36], 0.05, 0.006, { m: 'tip', sym: true, k: 0.02 });
    for (let i = 0; i < 4; i++) { const u = 0.25 + i * 0.17; M.cone([lerp(ex, tx, u), lerp(ey, ty, u) - 0.05, 0.46], [lerp(ex, tx, u) + 0.1, lerp(ey, ty, u) - 0.17, 0.42], 0.03, 0.005, { m: 'bone', sym: true, k: 0.015 }); } // serrations
    if (P.tilt) { M.ell([0.28, 0, 0.24], [0.4, 0.2, 0.2], { m: 'chitinD', k: 0.04 }); coxae25(M, T, 0.36, 0.115);
      for (let i = 0; i < 3; i++) M.ell([0.42 - i * 0.17, 0.2, 0.26], [0.055, 0.07, 0.14], { m: 'flesh', sym: true, k: 0.025, rot: [0, 12, 0] });    // rib pleats
      M.ell([0.74, 0, 0.3], [0.22, 0.13, 0.16], { m: 'flesh', k: 0.05 });                                                                  // throat
      M.ell([1.14, 0, 0.33], [0.13, 0.2, 0.14], { m: 'chitinD', k: 0.04 });                                                                 // muzzle
      M.cone([0.98, 0, 0.5], [1.26, 0, 0.4], 0.06, 0.02, { m: 'shellR', k: 0.03 });                                                          // nose ridge
      M.ell([1.12, 0.29, 0.38], [0.085, 0.085, 0.08], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.012 });
      M.ell([1.2, 0.14, 0.41], [0.035, 0.032, 0.03], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
      M.cone([0.96, 0.32, 0.48], [0.8, 0.5, 0.6], 0.05, 0.008, { m: 'bone', sym: true, k: 0.03 });                                           // brow horns
      M.chain([[1.2, 0.11, 0.28], [1.36, 0.15, 0.2], [1.38, 0.08, 0.06]], [0.055, 0.042, 0.007], { m: 'bone', sym: true, k: 0.02 });          // hooked fangs
      M.ell([0.55, 0.32, 0.43], [0.14, 0.11, 0.1], { m: 'shellR', sym: true, k: 0.04 });
      M.plates(4, 0.52, -0.16, u => lerp(0.2, 0.33, sm(u)), u => lerp(0.13, 0.2, sm(u)), u => lerp(0.5, 0.49, u), { m: 'shellR', tilt: -12, over: 1.25, k: 0.006, grad: 0.7, tintf: i => i % 2 ? 0.62 : 0.85 });   // overlapping thorax plates instead of one smooth dome
      for (let i = 0; i < 3; i++) M.cone([0.36 - i * 0.2, 0, 0.6 + i * 0.03], [0.2 - i * 0.2, 0, 0.82 + i * 0.03], 0.05, 0.007, { m: 'bone', k: 0.025 });
      M.cone([0.1, 0.24, 0.55], [-0.12, 0.42, 0.68], 0.055, 0.008, { m: 'bone', sym: true, k: 0.03 }); }                                                   // scythe shoulders
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- spitter: a long ribbed nozzle head and a caged glowing bile bulb on its back ---------------- */
SWARM.spitter = { r: 15, ppu: 5.5,
  rig: { legs: 'a', hx: [0.42, 0.14, -0.14], hy: 0.3, fx: [0.95, 0.12, -0.8], fy: [1.08, 1.36, 1.12], l1: 0.74, l2: 0.88, A: 0.36, duty: 0.6, wk: 1.9, piv: -0.05, sway: 0.05, br: 0.03, brf: 2.0,
    t25: { hx: [0.44, 0.12, -0.2], hy: [0.46, 0.52, 0.55], hz: [0.54, 0.5, 0.44], kz: 1.0, l1: 0.84, l2: 1.2, wk: 1.35, lift: 0.32 } },
  build(P = {}) { const T = this, M = mk('spitter', P, T), sac = P.dead ? 'husk' : 'sacG', sk = P.dead ? 0.72 : 1; lift25(M, P, 0.28);
  M.part('r', () => {
    M.ell([-0.62, 0, 0.3], [0.62, 0.46, 0.22], { m: 'under' });
    M.ell([-0.78, 0, 0.56], [0.62 * sk, 0.56 * sk, 0.44 * sk], { m: sac, k: 0.03 });                                                         // the bile bulb
    for (let i = 0; i < 3; i++) M.ell([-0.42 - i * 0.36, 0, 0.56], [0.075, (0.6 - Math.abs(i - 1) * 0.06) * sk, (0.47 - Math.abs(i - 1) * 0.04) * sk], { m: 'chitin', k: 0.03 });                 // cage ribs
    M.ell([-0.78, 0, 0.6], [0.66 * sk, 0.085, 0.46 * sk], { m: 'chitin', k: 0.03 });                                                         // spine strap
    M.ell([-0.5, 0.5, 0.32], [0.5, 0.17, 0.2], { m: 'shellG', sym: true, k: 0.03, rot: [0, 0, -8], grad: 0.4 });                              // hip plates
    M.cone([-1.3, 0, 0.36], [-1.62, 0, 0.3], 0.16, 0.05, { m: 'shellG', k: 0.06 });
    M.cone([-1.5, 0.1, 0.32], [-1.78, 0.22, 0.26], 0.05, 0.01, { m: 'bone', sym: true, k: 0.03 });
    if (P.tilt) { M.ell([-0.27, 0, 0.55], [0.085, 0.53 * sk, 0.42 * sk], { m: 'chitin', k: 0.025 });                                             // front hoop of the cage, where the bulb meets the thorax
      for (let i = 0; i < 4; i++) { const x = -0.32 - i * 0.28, w = [0.44, 0.48, 0.42, 0.3][i];                                    // belly cradle: plates the bulb hangs in, with side spines
        M.ell([x, 0, 0.2], [0.17, w, 0.17], { m: 'chitinD', k: 0.015, rot: [0, 8, 0] });
        M.ell([x, w * 0.92, 0.3], [0.13, 0.1, 0.15], { m: 'shellG', sym: true, k: 0.02, grad: 0.5, tint: i % 2 ? 0.8 : 1 });
        M.cone([x - 0.04, w + 0.05, 0.27], [x - 0.18, w + 0.2, 0.2], 0.045, 0.008, { m: 'bone', sym: true, k: 0.025 }); }
      for (let i = 0; i < 3; i++) M.cone([-0.42 - i * 0.36, 0, 1.0 * sk + (i === 1 ? 0.04 : 0)], [-0.54 - i * 0.36, 0, 1.17 * sk + (i === 1 ? 0.04 : 0)], 0.055, 0.008, { m: 'bone', k: 0.03 }); } // spines on the cage
  });
  M.part('f', () => {
    M.ell([0.12, 0, 0.3], [0.45, 0.4, 0.2], { m: 'under' });
    M.plates(3, 0.5, -0.28, u => lerp(0.4, 0.5, u), u => lerp(0.2, 0.26, u), u => lerp(0.4, 0.47, u), { m: 'shellG', tilt: -10, over: 1.05 });   // hunched thorax, rising toward the bulb
    M.ell([0.1, 0.42, 0.36], [0.2, 0.14, 0.13], { m: sac, sym: true, k: 0.04 });                                                             // cheek glands
    M.cone([0.5, 0, 0.36], [1.42, 0, 0.3], 0.21, 0.115, { m: 'chitin', k: 0.05, disp: '0.012*sin(P.x*44.0)' });                              // ribbed nozzle
    M.ell([1.42, 0, 0.3], [0.1, 0.16, 0.15], { m: 'boneD', k: 0.02 });                                                                      // lip ring
    M.ell([1.5, 0, 0.3], [0.1, 0.085, 0.085], { sub: true, k: 0.02, m: P.dead ? 'under' : P.tilt ? 'mawT' : 'maw' });                                          // bore with bile in it
    M.ell([0.56, 0.17, 0.5], [0.055, 0.05, 0.04], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.01 });
    M.ell([0.72, 0.13, 0.46], [0.035, 0.03, 0.028], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
    M.cone([0.6, 0.2, 0.3], [0.95, 0.42, 0.22], 0.05, 0.012, { m: 'bone', sym: true, k: 0.03 });                                             // palps
    if (P.tilt) { M.ell([0.14, 0, 0.18], [0.44, 0.38, 0.18], { m: 'chitinD', k: 0.04 }); coxae25(M, T, 0.28, 0.15);
      M.ell([0.74, 0, 0.2], [0.27, 0.17, 0.15], { m: sac, k: 0.03 });                                                                       // the throat sac that feeds the nozzle
      for (let i = 0; i < 2; i++) M.ell([0.66 + i * 0.2, 0, 0.21], [0.035, 0.185 - i * 0.02, 0.165 - i * 0.02], { m: 'chitin', k: 0.02 });        // straps around it
      M.ell([0.6, 0, 0.47], [0.2, 0.24, 0.13], { m: 'shellG', k: 0.04, grad: 0.3 });                                                        // skull plate
      M.cone([0.5, 0.18, 0.54], [0.3, 0.36, 0.72], 0.06, 0.01, { m: 'bone', sym: true, k: 0.04 });                                           // brow horns
      M.ell([0.72, 0.2, 0.46], [0.08, 0.07, 0.065], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.012 });
      M.ell([0.84, 0.15, 0.43], [0.04, 0.038, 0.035], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
      for (let i = 0; i < 5; i++) { const an = (i / 5) * Math.PI * 2 + 0.3, c = Math.cos(an), q = Math.sin(an); M.chain([[1.4, c * 0.14, 0.3 + q * 0.13], [1.55, c * 0.19, 0.3 + q * 0.18], [1.67, c * 0.12, 0.3 + q * 0.11]], [0.045, 0.034, 0.006], { m: 'bone', k: 0.02 }); } } // petals around the bore
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- bile spewer: a small armoured front dragging a bloated cluster of glowing sacs with mortar siphons ---------------- */
SWARM.spewer = { r: 20, ppu: 5,
  rig: { legs: 'b', hx: [0.6, 0.3, 0.0], hy: 0.32, fx: [1.1, 0.3, -0.5], fy: [1.1, 1.5, 1.35], l1: 0.78, l2: 0.9, A: 0.3, duty: 0.65, wk: 0.85, piv: 0.1, sway: 0.035, br: 0.035, brf: 1.7,
    t25: { hx: [0.68, 0.34, 0.0], hy: [0.48, 0.54, 0.56], hz: 0.56, kz: 1.05, l1: 0.86, l2: 1.2, wk: 0.85, lift: 0.3 } },
  build(P = {}) { const T = this, M = mk('spewer', P, T), sac = P.dead ? 'husk' : 'sac', sk = P.dead ? 0.6 : 1; lift25(M, P, 0.26);
  M.part('r', () => {
    M.ell([-0.7, 0, 0.46], [0.9, 0.78, 0.42], { m: 'pale', disp: '0.012*sin(P.x*26.0)' });                                                   // stretched ringed skin
    M.ell([-0.38, 0.4, 0.72], [0.4 * sk, 0.36 * sk, 0.34 * sk], { m: sac, sym: true, k: 0.07 });
    M.ell([-0.98, 0.42, 0.66], [0.4 * sk, 0.38 * sk, 0.32 * sk], { m: sac, sym: true, k: 0.07 });
    M.ell([-1.42, 0, 0.52], [0.36 * sk, 0.4 * sk, 0.3 * sk], { m: sac, k: 0.07 });
    M.ell([-0.74, 0, 0.9], [0.34 * sk, 0.26 * sk, 0.26 * sk], { m: sac, k: 0.06 });
    for (let i = 0; i < 4; i++) M.ell([-0.18 - i * 0.37, 0, 0.83 - i * 0.07 + (i === 1 || i === 2 ? 0.12 : 0)], [0.13, 0.3 - i * 0.04, 0.07], { m: 'chitin', k: 0.02, rot: [0, 10, 0], grad: 0.4 }); // tergites riding the swell
    for (const y of [1, -1]) { M.cone([-0.18, y * 0.16, 0.8], [-0.12, y * 0.2, 1.08], 0.12, 0.1, { m: 'chitinD', k: 0.03 });                 // mortar siphons
      M.ell([-0.115, y * 0.205, 1.1], [0.07, 0.07, 0.07], { sub: true, k: 0.015, m: P.dead ? 'under' : P.tilt ? 'mawT' : 'maw' }); }
    M.cone([-1.1, 0.72, 0.36], [-1.4, 0.95, 0.26], 0.07, 0.014, { m: 'bone', sym: true, k: 0.04 });
    M.ell([-0.68, 0, 0.6], [0.06, 0.8 * sk, 0.4 * sk], { m: 'chitin', k: 0.03 });                                                              // girdle between the sac rows
    M.ell([-1.2, 0, 0.52], [0.05, 0.62 * sk, 0.34 * sk], { m: 'chitin', k: 0.03 });
    if (P.tilt) { M.ell([-0.78, 0, 0.2], [0.78, 0.62, 0.36], { m: 'pale', k: 0.06, disp: '0.014*sin(P.x*30.0)' });                               // the belly sags almost to the ground
      M.ell([-0.62, 0.62, 0.36], [0.3 * sk, 0.26 * sk, 0.27 * sk], { m: sac, sym: true, k: 0.06 });                                          // a lower row of sacs
      M.ell([-1.18, 0.52, 0.34], [0.26 * sk, 0.24 * sk, 0.24 * sk], { m: sac, sym: true, k: 0.06 });
      for (const y of [1, -1]) { M.chain([[-0.16, y * 0.2, 0.84], [-0.06, y * 0.27, 1.16], [0.04, y * 0.3, 1.38]], [0.15, 0.115, 0.105], { m: 'chitinD', k: 0.03, disp: '0.01*sin(P.z*52.0)' });   // tall ribbed siphons
        M.ell([0.05, y * 0.302, 1.4], [0.13, 0.13, 0.06], { m: 'boneD', k: 0.02, rot: [0, 25, 0] }); M.ell([0.075, y * 0.305, 1.45], [0.078, 0.078, 0.09], { sub: true, k: 0.015, m: P.dead ? 'under' : P.tilt ? 'mawT' : 'maw' }); }
      for (let i = 0; i < 4; i++) M.cone([-0.3 - i * 0.32, 0.74 - (i > 1 ? (i - 1) * 0.12 : 0), 0.2], [-0.4 - i * 0.32, 0.94 - (i > 1 ? (i - 1) * 0.12 : 0), 0.08], 0.06, 0.01, { m: 'bone', sym: true, k: 0.04 }); } // spines along the skirt
  });
  M.part('f', () => {
    M.ell([0.45, 0, 0.3], [0.5, 0.42, 0.2], { m: 'under' });
    M.plates(3, 0.95, 0.05, u => lerp(0.34, 0.52, u), u => lerp(0.2, 0.26, u), u => lerp(0.36, 0.46, u), { m: 'chitin', tilt: -9, over: 1.05 });
    M.ell([0.5, 0.42, 0.34], [0.34, 0.16, 0.16], { m: 'chitinD', sym: true, k: 0.04, rot: [0, 0, 12] });
    M.ell([1.1, 0, 0.3], [0.22, 0.28, 0.16], { m: 'chitinD', k: 0.04 });                                                                    // head
    M.chain([[1.2, 0.16, 0.26], [1.42, 0.24, 0.24], [1.52, 0.1, 0.22]], [0.07, 0.05, 0.012], { m: 'bone', sym: true, k: 0.03 });
    M.ell([1.14, 0.2, 0.4], [0.045, 0.04, 0.035], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
    M.ell([1.0, 0.25, 0.4], [0.035, 0.03, 0.028], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
    if (P.tilt) { M.ell([0.42, 0, 0.18], [0.5, 0.42, 0.2], { m: 'chitinD', k: 0.04 }); coxae25(M, T, 0.26, 0.17);
      M.ell([1.14, 0, 0.34], [0.24, 0.33, 0.2], { m: 'chitinD', k: 0.04 });                                                                 // a broad, heavy-jawed face
      M.ell([1.02, 0, 0.5], [0.2, 0.36, 0.09], { m: 'chitin', k: 0.02, rot: [0, 14, 0] });                                                   // brow plate
      for (const y of [0.12, 0.3]) M.cone([1.02, y, 0.54], [0.9, y * 1.35, 0.7], 0.05, 0.009, { m: 'bone', sym: true, k: 0.03 });               // brow spikes
      M.ell([1.26, 0.2, 0.42], [0.075, 0.07, 0.06], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.012 });
      M.ell([1.33, 0.09, 0.42], [0.038, 0.036, 0.034], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
      M.ell([1.33, 0, 0.25], [0.1, 0.17, 0.07], { sub: true, k: 0.02, m: P.dead ? 'under' : P.tilt ? 'mawT' : 'maw' });                                          // lit mouth
      for (let i = 0; i < 3; i++) M.cone([1.33, 0.03 + i * 0.06, 0.33], [1.4, 0.03 + i * 0.055, 0.2], 0.026, 0.005, { m: 'bone', sym: true, k: 0.01 });
      M.chain([[1.18, 0.28, 0.24], [1.44, 0.36, 0.22], [1.6, 0.18, 0.2]], [0.1, 0.075, 0.012], { m: 'bone', sym: true, k: 0.03 }); }            // jaws
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- brute: a wide plated tank: spiked shoulder bosses, crushing tusks, and a green gland bulging between its tail plates ---------------- */
SWARM.brute = { r: 26, ppu: 4.0,
  rig: { legs: 'b', hx: [0.6, 0.12, -0.36], hy: 0.42, fx: [1.2, 0.12, -1.0], fy: [1.3, 1.58, 1.34], l1: 0.82, l2: 0.98, A: 0.38, duty: 0.65, wk: 1.1, piv: -0.12, sway: 0.03, br: 0.01,
    t25: { hx: [0.62, 0.1, -0.44], hy: [0.74, 0.82, 0.74], hz: 0.58, kz: 1.12, l1: 0.86, l2: 1.2, wk: 1.12, lift: 0.3 } },
  build(P = {}) { const T = this, M = mk('brute', P, T); lift25(M, P, 0.32);
  M.part('r', () => {
    M.ell([-0.65, 0, 0.36], [0.75, 0.68, 0.3], { m: 'under' });
    M.plates(3, -0.12, -1.05, u => lerp(0.9, 0.66, u), u => lerp(0.36, 0.28, u), u => lerp(0.5, 0.42, u), { m: 'chitin', tilt: 9, over: 1.1, disp: '0.006*sin(P.y*30.0)' });
    for (let i = 0; i < 3; i++) { const x = -0.3 - i * 0.31, w = lerp(0.86, 0.66, i / 2); M.cone([x, w * 0.92, 0.42], [x - 0.16, w + 0.24, 0.36], 0.09, 0.016, { m: 'bone', sym: true, k: 0.04 }); } // flank spikes
    for (let i = 0; i < 3; i++) M.cone([-0.28 - i * 0.3, 0, 0.82 - i * 0.05], [-0.42 - i * 0.3, 0, 1.0 - i * 0.05], 0.08, 0.014, { m: 'bone', k: 0.03 });                                // dorsal spikes
    M.ell([-1.05, 0.4, 0.46], [0.36, 0.26, 0.26], { m: 'chitinD', sym: true, k: 0.03, rot: [0, 0, 24] });                                      // tail plates parted over the gland
    M.ell([-1.2, 0, 0.42], [0.3, 0.3, 0.27], { m: P.dead ? 'husk' : P.tilt ? 'glandT' : 'gland', k: 0.025, disp: '0.01*sin(P.y*40.0)*sin(P.x*40.0)' });           // the weak spot
    if (P.tilt) for (let i = 0; i < 4; i++) { const x = -0.14 - i * 0.27, w = [0.8, 0.78, 0.68, 0.52][i];                                       // side armour hanging over a ringed belly
      M.ell([x, w * 0.93, 0.32], [0.17, 0.12, 0.25], { m: 'chitin', sym: true, k: 0.012, rot: [10, 10, 0], grad: 0.55, tint: i % 2 ? 0.8 : 1.1 });
      M.ell([x, 0, 0.16], [0.16, w * 0.85, 0.17], { m: 'flesh', k: 0.02, tint: 0.7 }); }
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
    M.ell([1.2, 0.26, 0.5], [0.05, 0.045, 0.04], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
    M.ell([1.08, 0.36, 0.48], [0.04, 0.035, 0.03], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
    M.chain([[1.2, 0.28, 0.3], [1.55, 0.5, 0.3], [1.82, 0.36, 0.28], [1.9, 0.12, 0.27]], [0.15, 0.12, 0.08, 0.02], { m: 'bone', sym: true, k: 0.04 });   // tusks
    M.cone([1.82, 0.36, 0.28], [1.9, 0.12, 0.27], 0.07, 0.016, { m: 'tip', sym: true, k: 0.01 });
    if (P.tilt) { M.ell([0.35, 0, 0.2], [0.66, 0.68, 0.24], { m: 'chitinD', k: 0.05 }); coxae25(M, T, 0.32, 0.2);
      M.ell([1.16, 0, 0.36], [0.32, 0.42, 0.29], { m: 'chitinD', k: 0.05 });                                                                // a bull's face under the collar
      M.chain([[1.16, 0.44, 0.6], [1.36, 0.26, 0.62], [1.42, 0, 0.55]], [0.07, 0.085, 0.07], { m: 'boneD', sym: true, k: 0.04 });               // heavy brow
      M.cone([1.18, 0.42, 0.62], [1.24, 0.66, 0.9], 0.09, 0.012, { m: 'bone', sym: true, k: 0.05 });                                         // brow horns
      M.ell([1.42, 0.22, 0.5], [0.065, 0.075, 0.05], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.012 });
      M.ell([1.36, 0.36, 0.47], [0.045, 0.045, 0.04], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
      M.ell([1.48, 0, 0.42], [0.09, 0.12, 0.12], { m: 'chitin', k: 0.04 });                                                                 // snout plate
      M.ell([1.46, 0, 0.22], [0.12, 0.24, 0.08], { sub: true, k: 0.02, m: 'under' });                                                        // mouth
      for (let i = 0; i < 4; i++) M.cone([1.45, 0.035 + i * 0.062, 0.31], [1.53 - i * 0.02, 0.035 + i * 0.058, 0.18], 0.03, 0.006, { m: 'bone', sym: true, k: 0.01 });
      M.ell([1.32, 0, 0.12], [0.2, 0.28, 0.08], { m: 'chitinD', k: 0.03 }); }                                                               // lower jaw
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- charger: a pale bone battering ram with swept horns on a dark tapering body; the same green gland at the tail ---------------- */
SWARM.charger = { r: 28, ppu: 4.0,
  rig: { legs: 'b', hx: [0.45, 0.02, -0.45], hy: 0.38, fx: [1.1, 0.02, -1.15], fy: [1.22, 1.46, 1.22], l1: 0.8, l2: 0.98, A: 0.42, duty: 0.6, wk: 1.05, piv: -0.2, sway: 0.03, br: 0.01,
    t25: { hx: [0.42, -0.02, -0.48], hy: [0.6, 0.62, 0.54], hz: 0.58, kz: 1.12, l1: 0.86, l2: 1.2, wk: 1.08, lift: 0.3 } },
  build(P = {}) { const T = this, M = mk('charger', P, T); lift25(M, P, 0.3);
  M.part('r', () => {
    M.ell([-0.8, 0, 0.34], [0.75, 0.46, 0.26], { m: 'under' });
    M.plates(4, -0.25, -1.4, u => lerp(0.62, 0.4, u), u => lerp(0.34, 0.24, u), u => lerp(0.48, 0.38, u), { m: 'chitin', tilt: 10, over: 1.1, tintf: i => i % 2 ? 0.82 : 1 });
    for (let i = 0; i < 4; i++) M.cone([-0.36 - i * 0.28, 0, 0.78 - i * 0.05], [-0.52 - i * 0.28, 0, 0.98 - i * 0.07], 0.07, 0.012, { m: 'boneD', k: 0.03 });
    M.ell([-1.32, 0.3, 0.42], [0.3, 0.2, 0.22], { m: 'chitinD', sym: true, k: 0.03, rot: [0, 0, 22] });
    M.ell([-1.46, 0, 0.38], [0.26, 0.26, 0.24], { m: P.dead ? 'husk' : P.tilt ? 'glandT' : 'gland', k: 0.02, disp: '0.01*sin(P.y*40.0)*sin(P.x*40.0)' });
    if (P.tilt) for (let i = 0; i < 4; i++) { const x = -0.26 - i * 0.28, w = [0.6, 0.56, 0.47, 0.36][i];                                       // ribbed flanks and belly
      M.ell([x, w * 0.92, 0.3], [0.17, 0.11, 0.2], { m: 'chitin', sym: true, k: 0.012, rot: [10, 12, 0], grad: 0.55, tint: i % 2 ? 0.8 : 1.1 });
      M.ell([x, 0, 0.18], [0.17, w * 0.82, 0.16], { m: 'flesh', k: 0.02, tint: 0.7 });
      M.cone([x - 0.02, w + 0.02, 0.3], [x - 0.18, w + 0.18, 0.24], 0.055, 0.009, { m: 'boneD', sym: true, k: 0.03 }); }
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
    if (!P.tilt) M.ell([1.0, 0.84, 0.36], [0.05, 0.045, 0.04], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
    if (!P.tilt) M.ell([1.16, 0.76, 0.34], [0.04, 0.035, 0.03], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
    if (P.tilt) { M.ell([0.05, 0, 0.2], [0.6, 0.56, 0.22], { m: 'chitinD', k: 0.05 }); coxae25(M, T, 0.3, 0.19);
      M.ell([1.36, 0, 0.34], [0.42, 0.62, 0.32], { m: 'ram', k: 0.08 });                                                                    // the ram's front wall
      M.chain([[1.42, 0, 0.62], [1.72, 0, 0.78], [1.86, 0, 1.06]], [0.17, 0.12, 0.014], { m: 'bone', k: 0.1 });                                     // a single prow horn
      for (let i = 0; i < 3; i++) M.ell([1.6 - i * 0.14, 0.42 + i * 0.13, 0.3 + i * 0.02], [0.09, 0.09, 0.09], { m: 'boneD', sym: true, k: 0.05 });   // knuckles along the edge
      M.ell([1.6, 0.36, 0.47], [0.15, 0.13, 0.1], { sub: true, sym: true, k: 0.04, m: 'under' });                                              // eye pits
      M.ell([1.54, 0.36, 0.43], [0.07, 0.085, 0.055], { m: P.dead ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
      M.chain([[1.66, 0.15, 0.5], [1.52, 0.34, 0.63], [1.3, 0.58, 0.68], [1.02, 0.78, 0.74]], [0.07, 0.1, 0.09, 0.02], { m: 'boneD', sym: true, k: 0.05 });   // scowling brow, running out into a spike
      M.chain([[1.24, 0.56, 0.16], [1.62, 0.7, 0.14], [1.88, 0.6, 0.3], [1.96, 0.46, 0.5]], [0.13, 0.11, 0.075, 0.012], { m: 'bone', sym: true, k: 0.05 });  // upturned tusks
      M.ell([1.3, 0, 0.1], [0.36, 0.42, 0.12], { m: 'chitinD', k: 0.04 });                                                                  // jaw under the ram
      for (let i = 0; i < 4; i++) M.cone([1.62 - i * 0.04, 0.05 + i * 0.1, 0.16], [1.72 - i * 0.05, 0.05 + i * 0.1, 0.02], 0.04, 0.007, { m: 'bone', sym: true, k: 0.015 }); }
  });
  if (P.dead) deadLegs(M, T);
  return M; } };

/* ---------------- bile titan: a colossus on stilts: a slate carapace crowned with spines, amber bile sacs along the flanks, a lit maw between serrated jaws ---------------- */
SWARM.titan = { r: 60, ppu: 2.6, ppu25: 2.2, frame25: { zmin: 0.72, span: 4.36, sspan: 7.8, dk: 0.75 }, // 2.5D: finer control of cell sizes (R)
  rig: { legs: 'c', hx: [0.6, 0.1, -0.42], hy: 0.42, fx: [1.65, 0.15, -1.6], fy: [1.7, 2.15, 1.8], l1: 1.25, l2: 1.6, A: 0.5, duty: 0.7, wk: 1, piv: -0.05, sway: 0.02, br: 0.012, mouth: 1.42,
    t25: { hx: [0.52, 0.06, -0.4], hy: 0.44, fx: [1.42, 0.1, -1.4], fy: [1.62, 2.05, 1.7], hz: 1.72, kz: 2.42, l1: 1.08, l2: 2.52, A: 0.5, mouth: 1.45, mouthZ: 2.02 } },
  deadPose: { roll: 14, kink: 10, drop: 0.2 },
  build(P = {}) { if (P.tilt) return titan25(this, P);
  const T = this, M = mk('titan', P, T), sac = P.dead ? 'husk' : 'sac', sk = P.dead ? 0.65 : 1;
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

/*TITAN25<*/
/* The titan for the tilted camera: a cathedral on stilts. The body hangs about 1.2 R up (the soldier is 0.5 R tall), so its face,
   throat, flanks and belly are all seen: a four-jawed face tipped up toward the camera, a gorget of throat plates, amber bile sacs
   slung under the abdomen in a cage of ribs, and a crown of tall bone organ pipes. P: { open: maw flared for the beam, dead, stand } */
mat('slateB', { col: '#5b4a40', gloss: 0.55, spec: 0.9, bump: 0.8, iri: 0.25, pit: 0.6, mott: 0.7, wet: 0.5, wear: 0.9 });                      // the titan's warmer slate
mat('sacT', { col: '#a0600f', gloss: 0.92, spec: 1.0, sss: 0.72, bump: 0.25, pit: 0.05, mott: 0.75, wet: 1, wear: 0.2, emis: [0.05, 0.022, 0.0] });         // heavier, murkier bile sacs
mat('gorget', { col: '#6b4a3c', gloss: 0.5, spec: 0.8, sss: 0.12, bump: 0.8, iri: 0.12, pit: 0.4, ridge: 0.5, mott: 0.6, wet: 0.7 });        // leathery throat plates
mat('gum', { col: '#7a2f22', gloss: 0.7, spec: 0.9, sss: 0.35, bump: 0.5, pit: 0.2, mott: 0.6, wet: 1, emis: [0.10, 0.035, 0.0] });          // wet inside of the mouth
mat('bile', { col: '#d08a1c', gloss: 0.95, spec: 1.0, sss: 1, bump: 0.05, pit: 0, mott: 0.1, wet: 1, emis: [0.32, 0.18, 0.01] });             // hanging bile
function titan25(T, P) {
  const M = new Model('titan25'), dead = P.dead, open = P.open ? 1 : 0, sac = dead ? 'husk' : 'sacT', sk = dead ? 0.72 : 1;
  const curve = (pts, rad, o) => { const P2 = [], R2 = [], n = pts.length - 1, g = i => pts[Math.max(0, Math.min(n, i))]; // a chain with rounded bends (Catmull-Rom midpoints)
    for (let i = 0; i <= n; i++) { P2.push(pts[i]); R2.push(rad[i]); if (i < n) { P2.push(pts[i].map((v, c) => (9 * (v + g(i + 1)[c]) - g(i - 1)[c] - g(i + 2)[c]) / 16)); R2.push((rad[i] + rad[i + 1]) / 2 + (i === n - 1 ? 0.004 : 0)); } }
    for (let i = 0; i + 1 < P2.length; i++) M.cone(P2[i], P2[i + 1], R2[i], R2[i + 1], Object.assign({}, o, i ? { k: 0.004 } : {})); };
  const rear = () => { M.L('r');
    M.ell([-0.62, 0, 1.68], [0.8, 0.46, 0.34], { m: 'under' });
    for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6; M.ell([-0.02 - 1.4 * u - 0.016, 0, lerp(1.9, 1.7, u) + 0.1 * Math.sin(u * 3.1) - 0.004], [0.233, lerp(0.6, 0.27, u * u) + 0.004, lerp(0.34, 0.2, u)], { m: 'boneD', rot: [0, 13, 0], k: 0.004, tint: 0.62 }); } // worn hem of every plate
    M.plates(6, -0.02, -1.42, u => lerp(0.6, 0.27, u * u), u => lerp(0.34, 0.2, u), u => lerp(1.9, 1.7, u) + 0.1 * Math.sin(u * 3.1), { m: 'slateB', tilt: 13, over: 1.0, grad: 0.55, tintf: i => i % 2 ? [0.72, 0.75, 0.86] : [1.05, 0.95, 0.88], disp: '0.008*sin(P.y*30.0)' });
    for (let i = 0; i < 6; i++) { const u = i / 5, x = -0.12 - i * 0.235, w = lerp(0.56, 0.27, u);                                           // flank: a skirt of pointed side plates under every ring
      M.ell([x, w, 1.72 - u * 0.05], [0.17, 0.075, 0.25 - u * 0.07], { m: 'chitinD', sym: true, rot: [16, 12, 0], k: 0.012, grad: 0.35 });
      M.cone([x - 0.02, w + 0.07, 1.56], [x - 0.09, w + 0.16 - u * 0.03, 1.36 + u * 0.04], 0.05, 0.01, { m: 'boneD', sym: true, k: 0.03 }); }
    // sacs slung below
    M.ell([-0.52, 0, 1.24], [0.4 * sk, 0.34 * sk, 0.4 * sk], { m: sac, k: 0.05 });
    M.ell([-1.02, 0, 1.3], [0.27 * sk, 0.24 * sk, 0.31 * sk], { m: sac, k: 0.05 });
    [[-0.2, 0.52, 1.46, 0.23], [-0.64, 0.56, 1.44, 0.27], [-1.08, 0.4, 1.47, 0.21]].forEach(q => M.ell([q[0], q[1], q[2]], [q[3] * sk, q[3] * 0.92 * sk, q[3] * 1.3 * sk], { m: sac, sym: true, k: 0.035 }));
    M.ell([-0.4, 0.5, 1.72], [0.13, 0.12, 0.13], { m: 'chitinD', sym: true, k: 0.05 });                                                          // rear hip socket
    // the cage: thin ribs from the flanks round under the sacs
    for (let i = 0; i < 4; i++) { const x = -0.2 - i * 0.29, w = lerp(0.76, 0.52, i / 3); curve([[x, w * 0.76, 1.76], [x - 0.04, w + 0.1, 1.46], [x - 0.02, w * 0.95, [1.26, 1.14, 1.18, 1.23][i]], [x + 0.02, w * 0.5, [1.12, 0.93, 0.98, 1.05][i]]], [0.055, 0.042, 0.032, 0.008], { m: 'chitinD', sym: true, k: 0.02 }); }
    // the crown runs on along the back, shorter and shorter
    for (let i = 0; i < 5; i++) { const x = -0.14 - i * 0.26, z = 2.17 - i * 0.05, h = lerp(0.6, 0.2, i / 4); M.chain([[x, 0, z], [x - 0.09, 0, z + h * 0.6], [x - 0.22 - h * 0.12, 0, z + h]], [0.085 - i * 0.008, 0.055 - i * 0.005, 0.01], { m: 'bone', k: 0.04 }); }
    for (let i = 0; i < 4; i++) { const x = -0.2 - i * 0.28, w = lerp(0.42, 0.2, i / 3), z = 2.08 - i * 0.06, h = lerp(0.36, 0.16, i / 3); M.cone([x, w, z], [x - 0.16, w + h * 0.5, z + h], 0.06, 0.01, { m: 'bone', sym: true, k: 0.035 }); }
    // tail: a split anvil with two hooked blades and a lit vent, for the view from behind
    M.ell([-1.46, 0, 1.68], [0.2, 0.21, 0.17], { m: 'chitinD', k: 0.06 });
    M.ell([-1.6, 0, 1.7], [0.075, 0.085, 0.07], { m: dead ? 'under' : 'gland', k: 0.012 });
    curve([[-1.4, 0.14, 1.72], [-1.62, 0.31, 1.82], [-1.76, 0.4, 2.06], [-1.74, 0.36, 2.42]], [0.095, 0.075, 0.05, 0.008], { m: 'bone', sym: true, k: 0.04 });
    if (!dead) { for (const q of [[-0.46, 0.1, 0.88, 0.1], [-0.98, -0.05, 1.02, 0.12]]) { M.cone([q[0], q[1], q[2]], [q[0], q[1], q[2] - q[3]], 0.03, 0.01, { m: 'bile', k: 0.04 }); M.ell([q[0], q[1], q[2] - q[3] - 0.02], [0.022, 0.022, 0.03], { m: 'bile', k: 0.01 }); } }
  };
  const front = () => { M.L('f');
    M.ell([0.3, 0, 1.68], [0.58, 0.5, 0.42], { m: 'under' });
    [[-0.08, 0.6, 0.38, 1.95], [0.2, 0.66, 0.41, 1.97], [0.5, 0.58, 0.36, 1.95]].forEach((q, i) => { const r = [0.4, q[1], q[2]], t = [0, 12, 0];
      M.ell([q[0] - 0.02, 0, q[3] - 0.005], [r[0], r[1] + 0.002, r[2]], { m: 'boneD', rot: t, k: 0.004, tint: 0.62 }); M.ell([q[0], 0, q[3]], r, { m: 'slateB', rot: t, k: 0.006, grad: 0.5, tint: i % 2 ? [0.72, 0.75, 0.86] : 1, disp: '0.008*sin(P.y*30.0)' }); });                                   // carapace
    for (const y of [0, 0.3]) M.ell([0.24, y, 2.28 - y * 0.3], [0.5, 0.06, 0.1], { m: 'chitinD', k: 0.08, sym: y > 0 });
    for (let i = 0; i < 4; i++) { const x = 0.62 - i * 0.24, w = [0.5, 0.58, 0.6, 0.56][i];                                                      // flank ribs: plates shingled down the side
      M.ell([x, w, 1.8], [0.15, 0.08, 0.27], { m: 'slate', sym: true, rot: [18, 10, i === 0 ? -24 : 0], k: 0.014, grad: 0.4 });
      M.ell([x - 0.01, w - 0.07, 1.5], [0.12, 0.07, 0.19], { m: 'chitinD', sym: true, rot: [-22, 8, 0], k: 0.014, grad: 0.35 }); }
    for (const x of [0.52, 0.06]) M.ell([x, 0.5, 1.72], [0.13, 0.12, 0.13], { m: 'chitinD', sym: true, k: 0.05 });                               // hip sockets
    // gorget: throat and chest in layers, from the chin back under the belly
    for (let i = 0; i < 6; i++) { const u = i / 5, a = lerp(20, 78, u); M.ell([lerp(0.98, 0.3, u), 0, lerp(1.56, 1.24, Math.pow(u, 0.7))], [0.1, lerp(0.25, 0.43, Math.sin(u * 2.2)), 0.19], { m: 'gorget', rot: [0, a, 0], k: 0.014, tint: i % 2 ? 0.82 : 1.05, grad: 0.4 }); }
    M.ell([0.6, 0.4, 1.44], [0.17 * sk, 0.15 * sk, 0.22 * sk], { m: sac, sym: true, k: 0.03 });
    M.ell([1.02, 0, 1.26], [0.3 * sk, 0.25 * sk, 0.27 * sk], { m: sac, k: 0.04 });                                                                 // the crop: a lit pouch under the chin, strapped by the gorget
    for (const y of [0.13, 0.27]) M.chain([[0.8, y, 1.52], [1.2, y * 1.1, 1.42 - y * 0.1], [1.33 - y * 0.35, y, 1.22], [1.1, y * 0.8, 1.0]], [0.05, 0.036, 0.03, 0.014], { m: 'chitinD', sym: true, k: 0.02 });                                                   // throat sacs
    // the crown: a fan of organ pipes rising behind the head
    [[0, 1.35, 0.1], [0.16, 1.18, 0.09], [0.31, 0.92, 0.08], [0.45, 0.64, 0.07]].forEach((q, i) => { const y = q[0], h = q[1], x = 0.5 - i * 0.07, z = 2.22 - y * y * 0.9, f = 1 + 0.75 * y;
      M.chain([[x, y, z - 0.06], [x - 0.1, y * f * 1.12, z + h * 0.5], [x - 0.3, y * f * 1.35, z + h]], [q[2], q[2] * 0.7, 0.012], { m: 'bone', sym: y > 0, k: 0.035 });
      M.ell([x, y, z - 0.02], [0.13, 0.1, 0.1], { m: 'chitinD', sym: y > 0, k: 0.04 }); });
    M.chain([[0.3, 0.52, 2.08], [0.2, 0.84, 2.3], [0.0, 1.06, 2.62]], [0.12, 0.08, 0.012], { m: 'bone', sym: true, k: 0.06 });                  // shoulder horns
    M.chain([[-0.04, 0.5, 2.08], [-0.16, 0.74, 2.22], [-0.34, 0.88, 2.42]], [0.1, 0.065, 0.01], { m: 'bone', sym: true, k: 0.05 });
    M.ell([0.82, 0, 1.84], [0.34, 0.31, 0.27], { m: 'gorget', k: 0.05 });                                                                         // neck
    // head, tipped up toward the camera
    M.frame([0.95, 0, 1.84], [0, dead ? 12 : open ? -24 : -16, 0], () => {
      M.ell([1.08, 0, 1.88], [0.37, 0.42, 0.31], { m: 'slateB', k: 0.03, tint: 0.9 });
      M.ell([1.36, 0, 1.8], [0.26, 0.27 + open * 0.05, 0.22 + open * 0.05], { m: 'gum', sub: true, k: 0.05 });                                   // the mouth
      if (!dead) M.ell([1.17 - open * 0.02, 0, 1.8 - open * 0.02], [0.09 + open * 0.04, 0.17, 0.14 - open * 0.01], { m: 'maw', k: 0.03 });                      // light down the throat
      for (let i = 0; i < 12; i++) { const a = (i + 0.5) / 12 * Math.PI * 2, r0 = 0.27 + open * 0.05, r1 = 0.12 + open * 0.09, z = 0.8; M.cone([1.34, r0 * Math.cos(a), 1.8 + r0 * z * Math.sin(a)], [1.42, r1 * Math.cos(a), 1.8 + r1 * z * Math.sin(a)], 0.034, 0.006, { m: 'bone', k: 0.012 }); }
      M.ell([1.12, 0, 2.12], [0.3, 0.1, 0.09], { m: 'chitinD', k: 0.05, rot: [0, 16, 0] });                                                        // brow: a central keel and two hooded ridges
      M.ell([1.13, 0.22, 2.12], [0.24, 0.13, 0.07], { m: 'chitinD', sym: true, k: 0.03, rot: [24, 14, -22] });
      M.cone([1.02, 0.34, 2.06], [0.72, 0.6, 2.24], 0.085, 0.012, { m: 'bone', sym: true, k: 0.05 });
      [[1.355, 0.1, 2.06, 0.032], [1.315, 0.2, 2.05, 0.05], [1.24, 0.31, 2.02, 0.038]].forEach(q => M.ell([q[0], q[1], q[2]], [q[3], q[3], q[3] * 0.85], { m: dead ? 'tip' : 'eye', sym: true, k: 0.008 }));
      // four serrated jaws: closed they lace over the mouth, open they flare like petals
      const jaw = (up) => { const s = up ? 1 : -1, z0 = 1.8 + s * 0.2, fl = open, pts = [[1.2, 0.36, z0 - (up ? 0.1 : 0)], [lerp(1.48, 1.44, fl), lerp(0.5, 0.6, fl), 1.8 + s * lerp(0.2, 0.34, fl)], [lerp(1.76, 1.72, fl), lerp(0.4, 0.72, fl), 1.8 + s * lerp(0.17, 0.42, fl)], [lerp(1.93, 1.96, fl), lerp(0.12, 0.62, fl), 1.8 + s * lerp(0.08, 0.42, fl)]];
        M.ell(pts[0], [0.13, 0.12, 0.11], { m: 'chitinD', sym: true, k: 0.05 });
        curve(pts, [0.095, 0.078, 0.055, 0.008], { m: 'bone', sym: true, k: 0.03 });
        for (let j = 0; j < 5; j++) { const u = 0.35 + j * 0.38, i = Math.min(2, Math.floor(u)), f = u - i, a = [0, 1, 2].map(n => lerp(pts[i][n], pts[i + 1][n], f)), L = 0.2 - j * 0.02; // inner teeth
          M.cone([a[0], a[1], a[2]], [a[0] + 0.03, a[1] - L, a[2] - s * L * 0.55], 0.042 - j * 0.004, 0.005, { m: 'bone', sym: true, k: 0.012 }); } };
      jaw(true); jaw(false);
      M.ell([1.2, 0, 1.55], [0.22, 0.2, 0.09], { m: 'gorget', k: 0.05, rot: [0, 14, 0] });                                                        // chin
    });
    if (!dead) for (const q of [[1.33, 0.09, 1.66, 0.52], [1.3, -0.15, 1.66, 0.4], [1.24, -0.04, 1.62, 0.66], [1.22, 0.2, 1.62, 0.32]]) {                                 // bile strands from the chin and jaws
      M.cone([q[0], q[1], q[2]], [q[0], q[1], q[2] - q[3]], 0.026, 0.008, { m: 'bile', k: 0.03 }); M.ell([q[0], q[1], q[2] - q[3] - 0.02], [0.022, 0.022, 0.034], { m: 'bile', k: 0.012 }); }
  };
  if (dead) { // dropped on its chest, nose down, the abdomen slumped behind, the stilts folded round it, each its own way (only pitch: mirrored parts need the body upright about y = 0)
    M.frame([0, 0, 1.7], [0, 10, 0], () => { front(); M.frame([-0.05, 0, 1.7], [0, -19, 0], rear); }, [0.1, 0, -1.18]);
    M.L('x'); const F = [[0.5, 0.42, 0.62], [0.06, 0.44, 0.6], [-0.42, 0.42, 0.55]], K = [[[1.05, 1.05, 1.15], [0.75, 0.95, 1.3]], [[0.3, 1.25, 1.2], [-0.25, 1.3, 0.95]], [[-0.9, 1.1, 1.05], [-0.75, 1.2, 1.25]]],
      E = [[[2.05, 1.7, 0.06], [1.95, 0.5, 0.06]], [[1.35, 1.95, 0.06], [-1.2, 1.95, 0.06]], [[-2.1, 1.15, 0.06], [-1.75, 0.3, 0.1]]];
    for (let k = 0; k < 3; k++) for (const s of [1, -1]) { const i = s > 0 ? 0 : 1, m = v => [v[0], v[1] * s, v[2]]; stilt(M, m(F[k]), m(K[k][i]), m(E[k][i]), 0.55); }
    return M; }
  rear(); front();
  if (P.stand) { M.L('x'); const G = Object.assign({}, T.rig, T.rig.t25); // preview only: standing legs and a soldier-sized figure
    for (let k = 0; k < 3; k++) for (const s of [1, -1]) { const h = [G.hx[k], G.hy * s, G.hz], f = [G.fx[k] + (s > 0 ? 0.12 : -0.12), G.fy[k] * s, 0.02], dx = f[0] - h[0], dy = f[1] - h[1], dh = Math.hypot(dx, dy), dz = f[2] - h[2], d = Math.hypot(dh, dz);
      const a = (d * d + G.l1 * G.l1 - G.l2 * G.l2) / (2 * d), q = Math.sqrt(Math.max(0, G.l1 * G.l1 - a * a)), kh = dh / d * a - dz / d * q, kz = h[2] + dz / d * a + dh / d * q; // two-bone IK, knee up
      stilt(M, h, [h[0] + dx / dh * kh, h[1] + dy / dh * kh, kz], f); }
    M.cone([1.35, -0.75, 0.16], [1.35, -0.75, 0.36], 0.16, 0.13, { m: 'pale' }); }
  return M;
}
function stilt(M, h, k, f, tint = 1) { // one leg of the titan as geometry (corpse and preview): plated femur, spurred knee, long tibia to a black point
  const at = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
  M.cone(h, k, 0.13, 0.095, { m: 'chitinD', tint }); for (let i = 0; i < 3; i++) M.cone(at(h, k, 0.12 + i * 0.28), at(h, k, 0.34 + i * 0.28), 0.105, 0.15 - i * 0.012, { m: 'slate', k: 0.015, tint });
  M.ell(k, [0.13, 0.13, 0.12], { m: 'chitin', k: 0.03 }); M.cone(k, [k[0] + (k[0] - f[0]) * 0.12, k[1] + (k[1] - f[1]) * 0.12, k[2] + 0.28], 0.06, 0.01, { m: 'bone', k: 0.03 });
  M.cone(k, at(k, f, 0.7), 0.095, 0.06, { m: 'chitinD', k: 0.02, tint }); for (let i = 0; i < 3; i++) M.cone(at(k, f, 0.08 + i * 0.19), at(k, f, 0.24 + i * 0.19), 0.08 - i * 0.008, 0.112 - i * 0.012, { m: 'slate', k: 0.015, tint });
  M.cone(at(k, f, 0.68), f, 0.062, 0.014, { m: 'tip', k: 0.03 });
}
async function titanStand(T, o, p, ss) { // stand=1: the whole animal on its legs with its ground shadow (preview only)
  const M = T.build({ tilt: true, stand: 1, open: +o.open || 0 }), b = M.bounds('all'), sp = +o.standspan || 2 * (b.rad + b.zmax * 0.62), cell = Math.ceil(sp * T.r * +(o.standppu || 1.6) / 8) * 8, n = +(o.standn || 8), cols = Math.min(4, n);
  const pr = program('titanstand', genShader(M, 'all').src), q = { n, cols, cell, span: sp, cx: 0, cy: 0, pitch: p, zc: +o.standz || b.zmax * 0.35, t0: b.rad + b.zmax + 2, ss, yaw0: (+o.yaw0 || 0) * Math.PI / 180 };
  const sh = bakeAtlas(pr, Object.assign({}, q, { mode: 2 })), body = bakeAtlas(pr, q), cv = mk2d(body.width, body.height), g = cv.getContext('2d');
  g.fillStyle = '#4a4744'; g.fillRect(0, 0, cv.width, cv.height); g.filter = 'blur(2px)'; g.drawImage(sh, 0, 0); g.filter = 'none'; g.drawImage(body, 0, 0);
  await __emit('prev25-titan-stand.png', cv.toDataURL('image/png'));
}
/*>TITAN25*/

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
  if (P.xf) { const part = M.part; M.part = (l, fn) => part.call(M, l, () => M.frame(P.xf[0], P.xf[1], fn, P.xf[2])); } // 2.5D breach frames: the whole body reared out of the ground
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
  if (P.tilt) M.layers.r[0].o.k = 0; // blending the first primitive with nothing breaks the material choice when both layers are drawn as one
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
/* ---------------- 2.5D legs: straight segments (hip / knee at x = -0.5, knee / foot at +0.5, axis at z = 1, dorsal side up) ----------------
   Seen by the tilted camera from every direction a leg can point. The atlas is indexed by the segment's direction relative to the
   CAMERA: psi = its angle on the screen (LEG25.np steps) and th = its angle toward the camera (rows), so every cell of a row has the
   same projected length and one cell is always within half a step of the wanted view. Cells are stored turned so that the segment lies
   along the cell's x axis (tight boxes); the light is the world's sun for that cell's real direction. The game turns the cell back
   (js/07q-swarm25legs.js), so the light on it is right. Only directions inside `el` (elevation range per segment) are baked. */
const LEG25 = { np: 32, th: [-82.5, -67.5, -52.5, -37.5, -22.5, -7.5, 7.5, 22.5, 37.5, 52.5, 67.5, 82.5] };
const LEGSETS25 = {
  a: { d: 84, W: 2048, el: [[-40, 90], [-90, 35]], // light, wiry: a muscled thigh under sandy plates, a thin pale-kneed shin ending in a bone blade
    femur(M) {
      M.chain([[-0.5, 0, 0], [-0.2, 0, 0.008], [0.12, 0, 0.004], [0.5, 0, 0]], [0.07, 0.11, 0.074, 0.05], { m: 'chitinD', k: 0.04 });
      M.ell([-0.2, 0, 0.05], [0.27, 0.098, 0.08], { m: 'shell', k: 0.012, rot: [0, 5, 0], grad: 0.6, tint: 0.95 });
      M.ell([0.14, 0, 0.03], [0.2, 0.072, 0.056], { m: 'shell', k: 0.01, rot: [0, 4, 0], grad: 0.6, tint: 0.78 });
      M.ell([0.48, 0, 0.0], [0.08, 0.078, 0.076], { m: 'boneD', k: 0.03 });
      M.cone([0.45, 0, 0.045], [0.33, 0, 0.13], 0.034, 0.006, { m: 'bone', k: 0.025 }); },
    tibia(M) {
      M.chain([[-0.5, 0, 0], [-0.24, 0, 0.012], [0.12, 0, 0.004]], [0.058, 0.062, 0.036], { m: 'chitinD', k: 0.02 });
      M.ell([-0.25, 0, 0.03], [0.2, 0.054, 0.046], { m: 'shell', k: 0.012, rot: [0, 4, 0], grad: 0.6, tint: 0.7 });
      M.chain([[0.06, 0, 0.004], [0.3, 0, 0.006], [0.5, 0, 0]], [0.044, 0.032, 0.007], { m: 'bone', k: 0.02 });
      M.cone([0.4, 0, 0.003], [0.505, 0, 0], 0.022, 0.006, { m: 'tip', k: 0.02 });
      for (let i = 0; i < 2; i++) M.cone([-0.06 + i * 0.2, 0, 0.035 - i * 0.01], [0.02 + i * 0.2, 0, 0.105 - i * 0.02], 0.022, 0.004, { m: 'bone', k: 0.02 }); } },
  b: { d: 110, W: 2048, el: [[-40, 90], [-90, 35]], // heavy, armoured: overlapping plates, a horned knee, a clawed foot
    femur(M) {
      M.chain([[-0.5, 0, 0], [-0.18, 0, 0.0], [0.2, 0, 0], [0.5, 0, 0]], [0.13, 0.175, 0.125, 0.11], { m: 'chitinD', k: 0.04 });
      M.ell([-0.22, 0, 0.08], [0.25, 0.18, 0.13], { m: 'chitin', k: 0.012, rot: [0, 7, 0], grad: 0.6, tint: 1.25 });
      M.ell([0.12, 0, 0.055], [0.21, 0.14, 0.1], { m: 'chitin', k: 0.012, rot: [0, 7, 0], grad: 0.6 });
      for (let i = 0; i < 2; i++) M.cone([-0.2 + i * 0.27, 0.13 - i * 0.025, 0.05], [-0.13 + i * 0.27, 0.23 - i * 0.04, 0.07], 0.045, 0.007, { m: 'boneD', k: 0.03, sym: true });
      M.ell([0.47, 0, 0.0], [0.135, 0.145, 0.14], { m: 'chitin', k: 0.03, tint: 0.85 });
      M.ell([0.5, 0, 0.05], [0.1, 0.105, 0.11], { m: 'boneD', k: 0.03 });
      M.chain([[0.47, 0, 0.1], [0.38, 0, 0.2], [0.26, 0, 0.24]], [0.066, 0.04, 0.008], { m: 'bone', k: 0.04 }); },
    tibia(M) {
      M.chain([[-0.5, 0, 0], [-0.2, 0, 0.01], [0.28, 0, 0]], [0.105, 0.118, 0.064], { m: 'chitinD', k: 0.03 });
      M.ell([-0.24, 0, 0.055], [0.25, 0.118, 0.086], { m: 'chitin', k: 0.012, rot: [0, 6, 0], grad: 0.6, tint: 1.25 });
      M.ell([0.08, 0, 0.036], [0.18, 0.08, 0.06], { m: 'chitin', k: 0.012, rot: [0, 6, 0], grad: 0.6 });
      for (let i = 0; i < 2; i++) M.cone([-0.12 + i * 0.23, 0, 0.1 - i * 0.03], [-0.02 + i * 0.23, 0, 0.21 - i * 0.05], 0.038, 0.006, { m: 'bone', k: 0.03 });
      M.ell([0.29, 0, 0], [0.08, 0.084, 0.078], { m: 'chitinD', k: 0.03 });                                                    // ankle
      M.chain([[0.29, 0, 0.02], [0.41, 0, 0.05], [0.5, 0, 0.045]], [0.062, 0.05, 0.01], { m: 'bone', k: 0.02 });               // three claws
      M.chain([[0.29, 0.045, 0], [0.4, 0.11, -0.02], [0.5, 0.13, -0.03]], [0.054, 0.042, 0.009], { m: 'bone', k: 0.02, sym: true }); } },
  c: { d: [225, 430], W: 4096, el: [[-10, 90], [-90, -20]], // titan stilts: long bones waisted between the joints, overlapping slate plates, sinew, a horned knee and a spike foot
    femur(M) { // short and strong: the titan's shin is more than twice as long as its thigh, so this is stubby to meet it at the knee
      M.chain([[-0.5, 0, 0], [-0.22, 0, 0], [0.18, 0, 0], [0.5, 0, 0]], [0.15, 0.185, 0.115, 0.11], { m: 'chitinD', k: 0.05 });
      M.chain([[-0.48, 0.06, -0.08], [0, 0.035, -0.115], [0.46, 0.045, -0.06]], [0.065, 0.04, 0.05], { m: 'flesh', k: 0.025, sym: true });      // sinews underneath
      for (let i = 0; i < 3; i++) M.ell([-0.29 + i * 0.25, 0, 0.08 - i * 0.012], [0.2, 0.185 - i * 0.026, 0.145 - i * 0.02], { m: 'slate', k: 0.008, rot: [0, 8, 0], grad: 0.65, tint: i % 2 ? 1.0 : 1.3, disp: '0.0026*sin(P.x*52.0)' });
      for (let i = 0; i < 2; i++) M.cone([-0.2 + i * 0.26, 0.13 - i * 0.02, 0.09], [-0.09 + i * 0.26, 0.24 - i * 0.03, 0.13 - i * 0.01], 0.042, 0.006, { m: 'bone', k: 0.025, sym: true });
      M.ell([0.47, 0, 0], [0.155, 0.16, 0.155], { m: 'chitin', k: 0.03 });
      M.ell([0.49, 0.115, 0], [0.095, 0.06, 0.095], { m: 'boneD', k: 0.03, sym: true });                                        // knuckles
      M.chain([[0.44, 0, 0.11], [0.32, 0, 0.21], [0.1, 0, 0.26]], [0.085, 0.055, 0.008], { m: 'bone', k: 0.05 }); },             // knee horn, swept back
    tibia(M) {
      M.chain([[-0.5, 0, 0], [-0.34, 0, 0.004], [0.05, 0, 0.004], [0.32, 0, 0]], [0.05, 0.056, 0.031, 0.026], { m: 'chitinD', k: 0.02 });
      M.chain([[-0.47, 0.02, -0.03], [-0.1, 0.012, -0.04], [0.25, 0.008, -0.02]], [0.022, 0.013, 0.01], { m: 'flesh', k: 0.01, sym: true });
      for (let i = 0; i < 3; i++) M.ell([-0.33 + i * 0.2, 0, 0.026 - i * 0.004], [0.14, 0.058 - i * 0.009, 0.05 - i * 0.008], { m: 'slate', k: 0.005, rot: [0, 5, 0], grad: 0.65, tint: i % 2 ? 1.0 : 1.3, disp: '0.0012*sin(P.x*90.0)' });
      for (let i = 0; i < 3; i++) M.cone([-0.22 + i * 0.2, 0, 0.055 - i * 0.01], [-0.12 + i * 0.2, 0, 0.098 - i * 0.012], 0.019, 0.003, { m: 'bone', k: 0.012 });
      M.ell([0.28, 0, 0.0], [0.05, 0.043, 0.042], { m: 'boneD', k: 0.012 });                                                    // ankle collar
      M.chain([[0.28, 0, 0], [0.4, 0, 0.008], [0.5, 0, 0]], [0.038, 0.028, 0.005], { m: 'bone', k: 0.012 });
      M.cone([0.42, 0, 0.006], [0.502, 0, 0], 0.022, 0.005, { m: 'tip', k: 0.02 });
      M.chain([[0.29, 0.028, 0], [0.35, 0.068, 0.0], [0.42, 0.074, 0.0]], [0.021, 0.015, 0.003], { m: 'bone', k: 0.012, sym: true }); } }, // dew claws
};
function leg25Mask(el) { // rows of bits: which (th, psi) cells point somewhere this segment can go (el = elevation range in degrees)
  const p = TILT.deg * Math.PI / 180, half = 8; return LEG25.th.map(td => { let b = 0; for (let i = 0; i < LEG25.np; i++) { const D = leg25Dir(i / LEG25.np * Math.PI * 2, td * Math.PI / 180, p), e = Math.asin(D[2]) * 180 / Math.PI; if (e > el[0] - half && e < el[1] + half) b |= 1 << i; } return b >>> 0; });
}
function leg25Dir(psi, th, p) { const c = Math.cos(th), s = Math.sin(th), a = c * Math.sin(psi); return [c * Math.cos(psi), a * Math.sin(p) + s * Math.cos(p), -a * Math.cos(p) + s * Math.sin(p)]; } // world direction
function leg25Src(M) { // the body shader with a free camera: ray, light and "up" come from uniforms in the segment's own frame
  let s = genShader(M, 'f', { ground: 5 }).src; const rep = (a, b) => { if (!s.includes(a)) throw new Error('leg shader patch: ' + a); s = s.replace(a, b); };
  rep('uniform vec3 uTone;', 'uniform vec3 uX, uY, uD, uL, uF, uUp; uniform vec2 uRect;\nuniform vec3 uTone;');
  rep('V = -rd;', '{ vec2 q = (gl_FragCoord.xy/uRes - 0.5)*uRect; ro = vec3(0.0, 0.0, 1.0) + uX*q.x - uY*q.y - uD*1.5; rd = uD; tMax = 3.0; L = uL; F = uF; } V = -rd;');
  rep('0.5 + 0.5*dot(n, up)', '0.5 + 0.5*dot(n, uUp)'); // thin round limbs: every point is "convex" and most of it grazing, so the body's worn edges, rim and broad highlight would bleach them
  // shape cells (uMode 3): the normal on the screen, for the cell as it will be drawn, turned by its screen angle uPsi; the height comes from the two ends at run time
  rep('uniform vec2 uRect;', 'uniform vec2 uRect; uniform float uPsi;');
  { const a = s.indexOf('if (uMode == 3) {'), b = s.indexOf('return; }', a); s = s.slice(0, a) + 'if (uMode == 3) { vec3 w = normalize(mix(n0, n, 0.6)); float r = dot(w, uX), d = dot(w, uY); o = vec4((r*cos(uPsi) - d*sin(uPsi))*0.5 + 0.5, 0.5 - (r*sin(uPsi) + d*cos(uPsi))*0.5, 0.0, 1.0); ' + s.slice(b); }
  rep('(g1 + g2)', '(g1*0.45 + g2*0.8)'); rep('smoothstep(0.3, 1.1, curv)', 'smoothstep(0.7, 2.2, curv)'); rep('keyC*0.35*sh)*fres', 'keyC*0.2*sh)*fres*0.6'); return s;
}
async function bakeLegs25(o, layout, ss, q, shape) { // shape: the same cells as normals for the light pass, sw25-legs-<set>-n
  const gl = glInit(), p = TILT.deg * Math.PI / 180, sp = Math.sin(p), cp = Math.cos(p), pk = +(o.ppu || 1), un = v => { const l = Math.hypot(...v); return v.map(a => a / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], Lw = un([-0.5, 0.3, 0.81]), Fw = un([0.7, 0.55, 0.45]), pad = 3;
  const out = layout.legs = Object.assign({ np: LEG25.np, th: LEG25.th }, layout.legs), sets = o.legsets ? o.legsets.split(',') : Object.keys(LEGSETS25);
  for (const k of sets) { const S = LEGSETS25[k], ds = [].concat(S.d, S.d).slice(0, 2).map(v => Math.round(v * pk)), lay = { W: S.W, s: [] }, plan = []; let x = 0, y = 0;
    ['femur', 'tibia'].forEach((seg, j) => { const d = ds[j], M = new Model(seg + k); M.L('f'); M.frame([0, 0, 0], [0, 0, 0], () => S[seg](M), [0, 0, 1]);
      let rad = 0, e0 = 0.5; for (const q of M.layers.f) { if (q.o.sub) continue; const ad = (c, r) => { rad = Math.max(rad, Math.hypot(c[1], c[2] - 1) + r); e0 = Math.max(e0, Math.abs(c[0]) + r); };
        if (q.t === 'e') for (let ax = 0; ax < 3; ax++) for (const sg of [-1, 1]) { const e = [0, 0, 0]; e[ax] = sg * q.r[ax]; const w = mulMV(q.R, e); ad([q.c[0] + w[0], q.c[1] + w[1], q.c[2] + w[2]], 0); } else { ad(q.a, q.ra); ad(q.b, q.rb); } }
      const h = Math.ceil(2 * rad * d) + 2 * pad, w = LEG25.th.map(t => { t *= Math.PI / 180; return Math.ceil(2 * (e0 * Math.cos(t) + rad * Math.abs(Math.sin(t))) * d) + 2 * pad; }), mask = leg25Mask(S.el[j]);
      if (x) { x = 0; y += plan[plan.length - 1].h; }
      for (let r = 0; r < mask.length; r++) for (let i = 0; i < LEG25.np; i++) { if (!(mask[r] >>> i & 1)) continue; if (x + w[r] > S.W) { x = 0; y += h; } plan.push({ seg, d, r, i, x, y, w: w[r], h }); x += w[r]; }
      lay.s.push({ d, h, w, m: mask }); S['src' + j] = leg25Src(M); });
    lay.H = y + plan[plan.length - 1].h;
    const at = mk2d(S.W, lay.H), g = at.getContext('2d'), cv = SW.cv; g.imageSmoothingQuality = 'high'; const s2 = ss > 2 ? 2 : 1; let tmp = null;
    for (const c of plan) { const pr = program('leg25' + k + c.seg, S[c.seg === 'femur' ? 'src0' : 'src1']), psi = c.i / LEG25.np * Math.PI * 2, th = LEG25.th[c.r] * Math.PI / 180;
      const W = c.w * ss, H = c.h * ss; if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      const X = leg25Dir(psi, th, p), Y = un(cross([0, 0, 1], X)), Z = cross(X, Y), seg = v => [dot(v, X), dot(v, Y), dot(v, Z)]; // the segment's frame in the world: X along it, Z its dorsal side
      const sx = [Math.cos(psi), Math.sin(psi) * sp, -Math.sin(psi) * cp], sy = [-Math.sin(psi), Math.cos(psi) * sp, -Math.cos(psi) * cp], vd = [0, -cp, -sp]; // the cell's right and down axes, the view direction
      gl.viewport(0, 0, W, H); gl.useProgram(pr); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const U = n => gl.getUniformLocation(pr, n), u3 = (n, v) => gl.uniform3f(U(n), v[0], v[1], v[2]);
      gl.uniform2f(U('uRes'), W, H); gl.uniform1f(U('uSpan'), 1); gl.uniform1i(U('uMode'), shape ? 3 : 0); gl.uniform1f(U('uPsi'), psi); gl.uniform1f(U('uPitch'), 0); gl.uniform1f(U('uZTop'), 3); u3('uTone', [0, 1.12, 0]);
      gl.uniform2f(U('uRect'), c.w / c.d, c.h / c.d); u3('uX', seg(sx)); u3('uY', seg(sy)); u3('uD', seg(vd)); u3('uL', seg(Lw)); u3('uF', seg(Fw)); u3('uUp', seg([0, 0, 1]));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.finish();
      if (s2 === 2) { if (!tmp) tmp = mk2d(1, 1); tmp.width = c.w * 2; tmp.height = c.h * 2; const tg = tmp.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(cv, 0, 0, tmp.width, tmp.height); g.drawImage(tmp, c.x, c.y, c.w, c.h); }
      else g.drawImage(cv, c.x, c.y, c.w, c.h); }
    out[k] = lay; await __emit(`sw25-legs-${k}${shape ? '-n' : ''}.webp`, at.toDataURL('image/webp', shape ? 1 : q)); console.log('legs', k, S.W + 'x' + lay.H, plan.length + ' cells', (S.W * lay.H * 4 / 1048576).toFixed(0) + ' MB decoded'); dropPrograms(); }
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
   (corpse with its shadow, 16 yaws). Layout: swarm25.json (copied into js/07q-swarm25.js by swarm-run.mjs). */
const TILT = { deg: 55 };
function tiltFrame(b, p, pad) { // span (in radii) and centre height for a square cell holding the model at every yaw
  const z0 = b.zmin || 0, cp = Math.cos(p), sp = Math.sin(p), rad = Math.abs(b.cx) + b.rad + pad, w = 2 * rad, h = 2 * rad * sp + (b.zmax - z0) * cp;
  const span = b.span || Math.max(w, h) + 0.04, zc = (z0 + b.zmax) / 2; return { span, zc, ay: 0.5 + zc * cp / span, t0: rad + b.zmax + 1 };
}
/* Bodies thrown through the air (layer 't'): the dead bug turned as a whole, TUM25.n steps of one flip (rows) at TUM25.yaws headings (columns).
   The axis lies across the body, a little askew, so a flip is head over heels with some roll; step 0 is the pose of the corpse on the ground. No shadow in these cells. */
const TUM25 = { n: 12, yaws: 16, ax: [0.42, 0.88, 0.22] };
function tumMat25(a) { // column-major rotation about TUM25.ax
  const l = Math.hypot(...TUM25.ax), [x, y, z] = TUM25.ax.map(v => v / l), c = Math.cos(a), s = Math.sin(a), k = 1 - c;
  return [c + x * x * k, y * x * k + z * s, z * x * k - y * s, x * y * k - z * s, c + y * y * k, z * y * k + x * s, x * z * k + y * s, y * z * k - x * s, c + z * z * k]; }
function tumPt25(o, p) { const m = o.tum, x = p[0], y = p[1], z = p[2] - o.tumZ; return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z + o.tumZ]; }
async function bake25Type(t, o, N, ss, q, prevL) {
  const T = SWARM[t], p = TILT.deg * Math.PI / 180, pk = +(o.ppu || 1), cols = 8, lw = l => !o.layers || o.layers.split(',').includes(l);
  const M = T.build({ tilt: true }), F2 = T.frame25 || {}, ppu = T.ppu25 || Math.min(T.ppu, 3.6), ba = Object.assign(M.bounds('all'), { zmin: F2.zmin, span: F2.span }), fr = tiltFrame(ba, p, 0.03), lay = Object.assign({}, prevL), at = {}; // frame25: { zmin, span, sspan, dk } = lowest point of the body, measured cell spans, corpse resolution (stilt walkers: tighter cells)
  const cell = Math.ceil(fr.span * T.r * ppu * pk / 8) * 8, base = { n: N, cols, span: fr.span, cx: 0, cy: 0, pitch: p, zc: fr.zc, t0: fr.t0, ss };
  for (const l of ['r', 'f']) { if (!M.layers[l].length) continue; if (!lw(l)) continue;
    const sh = genShader(M, l); at[l] = bakeAtlas(program(t + l + '25', sh.src), Object.assign({ cell }, base));
    lay[l] = { c: cell, w: +fr.span.toFixed(4), ay: +fr.ay.toFixed(4) }; await __emit(`sw25-${t}-${l}.webp`, at[l].toDataURL('image/webp', q)); }
  if (t === 'titan' && lw('o')) { const sh = genShader(T.build({ tilt: true, open: 1 }), 'f'); at.o = bakeAtlas(program(t + 'o25', sh.src), Object.assign({ cell }, base)); // front layer with the maw open (beam attack)
    lay.o = { c: cell, w: +fr.span.toFixed(4), ay: +fr.ay.toFixed(4) }; await __emit(`sw25-${t}-o.webp`, at.o.toDataURL('image/webp', q)); }
  if (t === 'titan' && o.stand) await titanStand(T, o, p, ss);
  const all = program(t + 'all25', genShader(M, 'all').src);
  if (lw('g')) { const c2 = Math.ceil(cell / 2 / 8) * 8; at.g = bakeAtlas(all, Object.assign({}, base, { cell: c2, mode: 1, ss: 2 }));
    lay.g = { c: c2, w: +fr.span.toFixed(4), ay: +fr.ay.toFixed(4) }; await __emit(`sw25-${t}-g.webp`, at.g.toDataURL('image/webp', 0.86)); }
  if (lw('nh')) { const c2 = Math.ceil(cell / 2 / 8) * 8; at.nh = bakeAtlas(all, Object.assign({}, base, { cell: c2, mode: 3, ss: 2, tone: [T.r, 1, 0] })); // shape for the light pass
    lay.nh = { c: c2, w: +fr.span.toFixed(4), ay: +fr.ay.toFixed(4) }; await __emit(`sw25-${t}-nh.webp`, at.nh.toDataURL('image/webp', 1)); }
  if (lw('s')) { const sp = F2.sspan || 2 * (Math.abs(ba.cx) + ba.rad + ba.zmax * 1.25) + 0.4, c4 = Math.ceil(sp * T.r * ppu * pk / 4 / 8) * 8; // ground shadow, centred on the ground point
    const raw = bakeAtlas(all, Object.assign({}, base, { cell: c4, span: sp, zc: 0, mode: 2, ss: 2 })), s = mk2d(raw.width, raw.height), g = s.getContext('2d');
    g.filter = `blur(${Math.max(0.6, c4 * 0.012)}px)`; g.drawImage(raw, 0, 0); g.filter = 'none'; at.s = s;
    lay.s = { c: c4, w: +sp.toFixed(4), ay: 0.5 }; await __emit(`sw25-${t}-s.webp`, s.toDataURL('image/webp', 0.86)); }
  if (lw('d')) { const D = T.build({ dead: true, tilt: true }), b = D.bounds('all'), f2 = tiltFrame(b, p, 0.25), cd = Math.ceil(f2.span * T.r * ppu * pk * (F2.dk || (T.r > 40 ? 0.6 : 0.75)) / 8) * 8;
    const pr = program(t + 'dead25', genShader(D, 'all').src), o2 = { n: 16, cols: 4, cell: cd, span: f2.span, cx: 0, cy: 0, pitch: p, zc: f2.zc, t0: f2.t0, ss };
    const body = bakeAtlas(pr, Object.assign({ tone: [0.75, 0.52, 0.2] }, o2)), shad = bakeAtlas(pr, Object.assign({ mode: 2 }, o2));
    const dc = mk2d(body.width, body.height), g = dc.getContext('2d'); g.filter = `blur(${Math.max(0.6, cd * 0.01)}px)`; g.drawImage(shad, 0, 0); g.filter = 'none'; g.drawImage(body, 0, 0);
    lay.d = { c: cd, w: +f2.span.toFixed(4), ay: +f2.ay.toFixed(4) }; at.d = dc; await __emit(`sw25-${t}-d.webp`, dc.toDataURL('image/webp', 0.88)); }
  if (lw('dn')) { const D = T.build({ dead: true, tilt: true }), b = D.bounds('all'), f2 = tiltFrame(b, p, 0.25), cd = Math.ceil(f2.span * T.r * ppu * pk * (F2.dk || (T.r > 40 ? 0.6 : 0.75)) / 2 / 8) * 8; // the corpse's shape, half size
    const im = bakeAtlas(program(t + 'dead25', genShader(D, 'all').src), { n: 16, cols: 4, cell: cd, span: f2.span, cx: 0, cy: 0, pitch: p, zc: f2.zc, t0: f2.t0, ss: 2, mode: 3, tone: [T.r, 1, 0] });
    lay.dn = { c: cd, w: +f2.span.toFixed(4), ay: +f2.ay.toFixed(4) }; await __emit(`sw25-${t}-dn.webp`, im.toDataURL('image/webp', 1)); }
  for (const l of ['t', 'tn']) if (lw(l) && t !== 'titan') { const D = T.build({ dead: true, tilt: true }), b = D.bounds('all'), h = b.zmax * 0.45, rad = Math.max(Math.abs(b.cx) + b.rad, h), span = 2 * rad + 0.06, nh = l === 'tn';
    const ct = Math.ceil(span * T.r * ppu * pk * (T.r > 19 ? 0.65 : 0.85) / (nh ? 2 : 1) / 8) * 8, pr = program(t + 'air25', genShader(D, 'all', { ground: 50 }).src), at2 = mk2d(TUM25.yaws * ct, TUM25.n * ct), g = at2.getContext('2d');
    for (let k = 0; k < TUM25.n; k++) g.drawImage(bakeAtlas(pr, { n: TUM25.yaws, cols: TUM25.yaws, cell: ct, span, pitch: p, zc: h, t0: rad + 1, ss, mode: nh ? 3 : 0, hb: nh ? rad : 0, tone: nh ? [T.r, 1, 0] : [0.75, 0.52, 0.2], tum: tumMat25(k / TUM25.n * Math.PI * 2), tumZ: h }), 0, k * ct);
    lay[l] = { c: ct, w: +span.toFixed(4), ay: +(0.5 + h * Math.cos(p) / span).toFixed(4), n: TUM25.n }; if (nh) lay[l].hb = +rad.toFixed(4); // tn: the shape, its heights hb radii too high so none is below 0
    await __emit(`sw25-${t}-${l}.webp`, at2.toDataURL('image/webp', nh ? 1 : 0.88)); }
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
  for (const t of Object.keys(SWARM)) { if (only && !only.includes(t)) continue; if (t === 'flyer' && window.bakeSwarm25x) continue; const t0 = performance.now(); // the flyer is baked whole, wings and all, as flyer25
    const { lay, at } = await bake25Type(t, o, N, ss, q, layout.types[t] || {}); layout.types[t] = lay;
    if (o.preview && at.f) await __emit(`prev25-${t}.png`, sheet25(t, SWARM[t], lay, at, N).toDataURL('image/png'));
    dropPrograms(); console.log(t, '2.5D done in', ((performance.now() - t0) / 1000).toFixed(1), 's', JSON.stringify(lay)); }
  if (!only || only.includes('legs')) for (const shape of [false, true]) if (!o.layers || o.layers.split(',').includes(shape ? 'n' : 'c')) await bakeLegs25(o, layout, ss, q, shape);
  if (window.bakeSwarm25x) await window.bakeSwarm25x(o, layout); // swarm25-extras.js: flyer25, burrower25, bile25, shield25
  await __emit('swarm25.json', layout);
};
