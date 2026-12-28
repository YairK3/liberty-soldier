/* Sforzando: model for the Swarm baker (swarm.js DSL, swarm-models.js materials and helpers). Load it with model=sforza, see docs/aaa/enemy-sforza.md.
   A taut, veined gas sac carried on six stilts, a small armoured head hanging low in front of it. SWARM.sforza is the unit at rest;
   sforza1..3 are the same body swelling before it bursts (P.sw 0..1), baked without corpse and shadows of their own.
   Units: 1 = hitbox radius (13). +x forward, z up. */
'use strict';
mat('sfSac', { col: '#8f5f17', gloss: 0.8, spec: 0.85, sss: 0.86, bump: 0.3, pit: 0.05, mott: 0.8, wet: 0.9, emis: [0.02, 0.014, 0.0] });    // the skin of the sac: murky amber ...
mat('sfSacG', { col: '#5d6420', gloss: 0.84, spec: 0.85, sss: 0.9, bump: 0.3, pit: 0.05, mott: 0.8, wet: 0.95, emis: [0.02, 0.035, 0.0] });  // ... going acid green where the bile has sunk
mat('sfMid', { col: '#a87a1a', gloss: 0.84, spec: 0.85, sss: 0.92, bump: 0.22, pit: 0, mott: 0.65, wet: 0.9, emis: [0.05, 0.042, 0.0] });
mat('sfHot', { col: '#b8961e', gloss: 0.86, spec: 0.85, sss: 1, bump: 0.18, pit: 0, mott: 0.6, wet: 0.9, emis: [0.1, 0.092, 0.004] });       // stretched thin
mat('sfMurk', { col: '#4a3212', gloss: 0.8, spec: 0.8, sss: 0.6, bump: 0.3, pit: 0.05, mott: 0.8, wet: 0.9 });                              // something dark drifting inside
mat('sfVein', { col: '#3a1a12', gloss: 0.7, spec: 0.7, sss: 0.15, bump: 0.3, pit: 0.1, mott: 0.4, wet: 0.8 });
mat('sfFlap', { col: '#6e6426', gloss: 0.6, spec: 0.8, sss: 0.3, bump: 0.9, pit: 0.3, mott: 0.8, wet: 0.9 });                               // torn skin
mat('sfWet', { col: '#8a7a1c', gloss: 0.9, spec: 1, sss: 0.7, bump: 0.3, pit: 0, mott: 0.5, wet: 1, emis: [0.05, 0.06, 0.0] });

const SF_RIG = { legs: 'a', hx: [0.44, 0.1, -0.24], hy: 0.26, fx: [1.12, 0.12, -1.0], fy: [1.02, 1.4, 1.12], l1: 0.78, l2: 0.96, A: 0.52, duty: 0.48, wk: 1.05, piv: 0.12, sway: 0.06, br: 0.03, brf: 3.4,
  t25: { hx: [0.46, 0.12, -0.24], hy: [0.32, 0.36, 0.34], hz: [0.86, 0.84, 0.84], kz: 1.42, l1: 0.86, l2: 1.62, wk: 0.62, lift: 0.5, A: 0.56 } };
const sfV = (c, r, th, ph) => [c[0] + r[0] * Math.sin(th) * Math.cos(ph), c[1] + r[1] * Math.sin(th) * Math.sin(ph), c[2] + r[2] * Math.cos(th)]; // a point on the sac: th from its top, ph round it

function sfBuild(sw) { return function (P = {}) {
  const T = SWARM.sforza, M = mk('sforza', P, T), tilt = P.tilt, e = sm(sw), dz = tilt ? 0.62 : 0.3; // how high the body hangs between the legs
  if (P.dead) return sfDead(M, P);
  // the sac: rest radius 0.84, swollen 1.24, and it rears up over the body as it fills
  const R = lerp(0.84, 1.24, e), S = [R * lerp(1.06, 1.0, e), R * lerp(0.94, 1.0, e), R * lerp(0.98, 1.04, e)], C = [lerp(-0.5, -0.36, e), 0, dz + 0.36 + S[2] * 0.86];
  const skin = sw > 0.8 ? 'sfHot' : sw > 0.5 ? 'sfMid' : 'sfSac';
  M.part('r', () => {
    M.ell(C, S, { m: skin });
    M.ell([C[0] - 0.04, 0, C[2] - S[2] * 0.42], [S[0] * 0.86, S[1] * 0.86, S[2] * 0.62], { m: 'sfSacG', k: 0.14 });                           // the bile lies in the lower half
    M.ell([C[0] - S[0] * 0.42, S[1] * 0.1, C[2] + S[2] * 0.2], [S[0] * 0.78, S[1] * 0.8, S[2] * 0.76], { m: skin, k: 0.2 });                  // it sags to the back and leans a little: no perfect ball
    for (const q of [[0.75, 0.7, 0.3], [1.15, -1.5, 0.34], [0.9, 2.6, 0.32], [1.5, -0.45, 0.26], [1.45, 1.9, 0.3]]) M.ell(sfV(C, S.map(v => v * 0.83), q[0], q[1]), [R * q[2], R * q[2], R * q[2] * 0.9], { m: 'sfMurk', k: 0.1 }); // dark lumps seen through the skin
    const lob = [[1.25, 1.1, 1], [1.5, -0.8, 0.85], [1.0, -2.2, 0.9], [1.6, 2.5, 1], [0.6, 0.4, 0.6], [1.75, -2.7, 0.8], [0.95, 1.9, 0.7]];     // blisters where the skin gives way, bigger as it swells
    lob.forEach((l, i) => { const q = sfV(C, S.map(v => v * 0.84), l[0], l[1]), r = R * lerp(0.2, 0.36, e) * l[2]; M.ell(q, [r, r, r], { m: i & 1 ? 'sfSacG' : skin, k: 0.14 }); });
    // veins: branching cords from the stalk up over the skin
    const n = 5; for (let i = 0; i < n; i++) { const ph = (i + 0.5) / n * Math.PI, pts = [], rad = []; for (let j = 0; j < 7; j++) { const u = j / 6; pts.push(sfV(C, S.map(v => v * 1.0), lerp(2.55, 0.42 + (i % 2) * 0.25, u), ph + Math.sin(u * 7 + i * 2.1) * 0.17)); rad.push(lerp(0.05, 0.014, u)); }
      M.chain(pts, rad, { m: 'sfVein', sym: true, k: 0.035 });
      const a = sfV(C, S, 1.6, ph + Math.sin(0.44 * 7 + i * 2.1) * 0.17), b = sfV(C, S, 1.1, ph + 0.34), c = sfV(C, S, 0.72, ph + 0.42); M.chain([a, b, c], [0.03, 0.02, 0.008], { m: 'sfVein', sym: true, k: 0.03 }); }
    // the shell it has outgrown: arched ribs that once closed over the back, forced open and further apart the fuller it is
    for (let i = 0; i < 4; i++) { const tx = lerp(-0.62, 0.72, i / 3) * lerp(1, 1.12, e), gap = lerp(0.16, 0.62, e) + (i % 2) * 0.1, len = [1.35, 1.6, 1.55, 1.25][i];
      for (const sd of [1, -1]) { const pts = [], rad = []; for (let j = 0; j < 6; j++) { const t = (lerp(len, gap, j / 5) + (sd < 0 ? 0.07 * (i - 1) : 0)) * sd, k = 1.0; pts.push([C[0] - Math.sin(tx) * Math.cos(t * 0.55) * S[0] * k * 1.05, C[1] + Math.sin(t) * Math.cos(tx * 0.8) * S[1] * k, C[2] + Math.cos(t) * Math.cos(tx * 0.8) * S[2] * k]); rad.push([0.085, 0.1, 0.1, 0.085, 0.065, 0.02][j]); }
        M.chain(pts, rad, { m: i === 1 ? 'chitinD' : 'chitin', k: 0.02 });
        const q = pts[3]; M.cone(q, [q[0] - 0.16, q[1] * 1.12, q[2] + 0.2], 0.05, 0.008, { m: 'bone', k: 0.03 }); } }
    // the valve at the back, pinched shut; it gapes when the sac is full
    { const q = [C[0] - S[0] * 0.97, 0, C[2] - S[2] * 0.12]; M.ell(q, [0.13, 0.17, 0.17], { m: 'flesh', k: 0.06, disp: '0.012*sin(atan(P.z-' + f4(q[2]) + ',P.y)*9.0)' }); M.ell([q[0] - 0.1, 0, q[2]], [0.1, lerp(0.035, 0.09, e), lerp(0.05, 0.1, e)], { sub: true, k: 0.02, m: sw > 0.5 ? 'mawT' : 'under' }); }
    // short tail behind the hips, the only abdomen left
    M.chain([[-0.2, 0, dz + 0.2], [-0.55, 0, dz + 0.12], [-0.92, 0, dz + 0.02]], [0.19, 0.13, 0.03], { m: 'chitinD', k: 0.05 });
  });
  M.part('f', () => {
    const hz = dz + lerp(0.1, 0.0, e), hx = 0.84 + e * 0.06; // the head sinks as the sac rises
    M.ell([0.12, 0, dz + 0.2], [0.46, 0.27, 0.19], { m: 'chitinD' });                                                                      // narrow thorax, a frame for the legs
    M.plates(3, 0.5, -0.24, u => lerp(0.2, 0.29, u), u => lerp(0.12, 0.17, u), u => dz + lerp(0.22, 0.32, u), { m: 'shellR', tilt: -8, over: 1.15, grad: 0.55, tintf: i => i % 2 ? 0.75 : 1 });
    for (let i = 0; i < 3; i++) M.cone([0.3 - i * 0.26, 0.17, dz + 0.3], [C[0] + S[0] * (0.42 - i * 0.36), S[1] * 0.46, C[2] - S[2] * 0.66], 0.055, 0.03, { m: 'flesh', sym: true, k: 0.05 }); // sinews that hold the sac down
    M.chain([[0.46, 0, dz + 0.2], [0.68, 0, dz + 0.24], [hx, 0, hz + 0.12]], [0.13, 0.1, 0.12], { m: 'flesh', k: 0.05, disp: '0.01*sin(P.x*46.0)' });   // ringed neck, bent down
    M.ell([hx + 0.08, 0, hz + 0.1], [0.23, 0.2, 0.14], { m: 'chitinD', k: 0.03 });                                                           // small head
    M.ell([hx + 0.02, 0, hz + 0.18], [0.2, 0.19, 0.09], { m: 'shellR', k: 0.02, rot: [0, 16, 0], grad: 0.4 });
    M.cone([hx - 0.04, 0.12, hz + 0.22], [hx - 0.3, 0.27, hz + 0.36], 0.045, 0.008, { m: 'bone', sym: true, k: 0.03 });                      // swept brow horns
    M.ell([hx + 0.2, 0.125, hz + 0.14], [0.055, 0.05, 0.048], { m: tilt ? 'eyeT' : 'eye', sym: true, k: 0.01 });
    M.ell([hx + 0.11, 0.18, hz + 0.13], [0.034, 0.03, 0.03], { m: tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
    M.chain([[hx + 0.22, 0.09, hz + 0.03], [hx + 0.4, 0.14 + e * 0.07, hz - 0.03], [hx + 0.47, 0.04 + e * 0.1, hz - 0.07]], [0.05, 0.036, 0.007], { m: 'bone', sym: true, k: 0.02 });    // mandibles, open when it shrieks
    if (sw > 0.5) M.ell([hx + 0.27, 0, hz + 0.02], [0.09, 0.075, 0.06], { sub: true, k: 0.02, m: 'mawT' });
    if (tilt) { M.ell([0.12, 0, dz + 0.1], [0.4, 0.21, 0.14], { m: 'flesh', k: 0.04, tint: 0.8 }); coxae25(M, T, 0, 0.1); }
  });
  return M; }; }

/* what is left: a frame with the sac hanging off it in rags, legs torn loose */
function sfDead(M, P) {
  M.dead = Object.assign({}, M.dead, { roll: 9, kink: 6, drop: 0.12 });
  M.part('r', () => {
    M.ell([-0.62, 0, 0.17], [0.86, 0.8, 0.15], { m: 'sfFlap', disp: '0.05*sin(P.x*7.0+1.0)*sin(P.y*8.0)+0.018*sin(P.x*19.0)*sin(P.y*23.0+1.0)' });      // the empty skin, slumped flat
    M.ell([-0.66, 0.02, 0.36], [0.56, 0.42, 0.2], { sub: true, k: 0.1, m: 'sfWet', disp: '0.05*sin(P.x*11.0)*sin(P.y*9.0)' });                         // split open along the back
    const rag = [[0.35, 0.95], [1.05, 1.1], [1.75, 1.0], [2.45, 1.16], [3.1, 1.0], [3.85, 1.14], [4.5, 0.98], [5.2, 1.12], [5.9, 0.96]];                       // rags of it, peeled outward
    rag.forEach((q, i) => { const c = Math.cos(q[0]), s = Math.sin(q[0]), k = q[1], up = i % 3 === 1 ? 0.34 : 0.14; M.chain([[-0.62 + c * 0.55, s * 0.5, 0.22], [-0.62 + c * 0.88 * k, s * 0.82 * k, 0.2 + up], [-0.62 + c * 1.16 * k, s * 1.08 * k, 0.07 + up * 0.6]], [0.15, 0.1, 0.02], { m: 'sfFlap', k: 0.09, tint: i % 2 ? 0.75 : 1.1 }); });
    for (let i = 0; i < 4; i++) M.chain([[-0.1 - i * 0.3, 0.3, 0.27], [-0.25 - i * 0.28, 0.6, 0.29], [-0.34 - i * 0.3, 0.86, 0.17]], [0.035, 0.026, 0.01], { m: 'sfVein', sym: true, k: 0.03 });
    for (const q of [[-0.2, 0.28, 0.32, 20], [-0.95, -0.34, 0.31, -35], [-1.25, 0.3, 0.2, 60]]) M.ell([q[0], q[1], q[2]], [0.19, 0.27, 0.06], { m: 'chitin', rot: [14, 8, q[3]], k: 0.015, grad: 0.4 });       // its plates, adrift
    M.ell([-0.7, 0, 0.2], [0.3, 0.22, 0.1], { m: 'sfWet', k: 0.05 });
  });
  M.part('f', () => {
    M.ell([0.2, 0, 0.24], [0.44, 0.27, 0.18], { m: 'chitinD' });
    M.plates(3, 0.55, -0.12, u => lerp(0.2, 0.28, u), u => lerp(0.12, 0.16, u), u => lerp(0.26, 0.32, u), { m: 'shellR', tilt: -8, over: 1.1, grad: 0.55 });
    M.chain([[0.5, 0, 0.22], [0.74, 0.08, 0.18], [0.92, 0.16, 0.15]], [0.12, 0.09, 0.1], { m: 'flesh', k: 0.05 });
    M.ell([1.02, 0.2, 0.16], [0.22, 0.19, 0.13], { m: 'chitinD', rot: [0, 0, 24], k: 0.03 }); M.ell([0.98, 0.18, 0.23], [0.19, 0.18, 0.08], { m: 'shellR', rot: [0, 10, 24], k: 0.02 });
    M.chain([[1.16, 0.32, 0.12], [1.34, 0.42, 0.1], [1.42, 0.36, 0.08]], [0.045, 0.03, 0.006], { m: 'bone', k: 0.02 }); M.chain([[1.2, 0.2, 0.12], [1.4, 0.18, 0.1], [1.46, 0.26, 0.08]], [0.045, 0.03, 0.006], { m: 'bone', k: 0.02 });
  });
  const leg = (x, y, a, z, l1, l2, bend) => { const c = Math.cos(a), s = Math.sin(a), c2 = Math.cos(a + bend), s2 = Math.sin(a + bend), kx = x + c * l1, ky = y + s * l1; // femur, then the tibia folded at the knee
    M.cone([x, y, z], [kx, ky, z + 0.12], 0.075, 0.06, { m: 'chitinD' }); M.chain([[kx, ky, z + 0.12], [kx + c2 * l2 * 0.5, ky + s2 * l2 * 0.5, z + 0.1], [kx + c2 * l2, ky + s2 * l2, z - 0.02]], [0.06, 0.045, 0.012], { m: 'boneD', k: 0.02 }); };
  M.part('x', () => { leg(0.42, 0.26, 0.9, 0.14, 0.62, 0.8, -1.5); leg(0.4, -0.26, -1.0, 0.16, 0.6, 0.78, 1.3); leg(0.1, 0.3, 1.9, 0.14, 0.7, 0.8, 1.1); leg(-0.05, -0.32, -1.75, 0.14, 0.66, 0.85, -1.2);
    leg(0.62, -1.02, 0.35, 0.06, 0.6, 0.72, 0.8); leg(-1.2, 1.12, 2.5, 0.06, 0.55, 0.7, -0.9); }); // two of them lie loose
  return M;
}
SWARM.sforza = { r: 13, ppu: 6, ppu25: 3.6, rig: SF_RIG, build: sfBuild(0) };
for (let i = 1; i < 4; i++) SWARM['sforza' + i] = { r: 13, ppu: 6, ppu25: 3.6, rig: SF_RIG, build: sfBuild(i / 3) };
