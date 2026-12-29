/* The Refrain (docs/aaa/enemy-refrain.md): model and bake of both views, loaded by swarm-run.mjs after swarm-models.js.
     node tools/bake/swarm-run.mjs only=refrain tilt=55 out=<dir>      2.5D sheets, then tools/swarm25/pack-refrain.py <dir>
     node tools/bake/swarm-run.mjs only=refrain out=<dir>              top-down sheets (same script packs them)
   layers=r2,f,... bakes only those sheets; preview=1 writes prev-refrain*.png contact sheets.
   Two layers that move apart from each other: r = abdomen + the fan of plates in three positions, f = thorax, head and arms in three poses.
   The game draws the nearer one last. */
mat('rfPlate', { col: '#8a5a3c', gloss: 0.6, spec: 0.95, bump: 0.7, iri: 0.3, pit: 0.35, ridge: 0.6, mott: 0.55, wet: 0.5, wear: 0.9 });   // thin horn plates
mat('rfDark', { col: '#3a2426', gloss: 0.68, spec: 1.0, bump: 0.6, iri: 0.4, pit: 0.4, mott: 0.45, wet: 0.7 });                            // plum-black chitin of the body
mat('rfHide', { col: '#7c4634', gloss: 0.55, spec: 0.85, bump: 0.75, iri: 0.18, pit: 0.5, mott: 0.6, wet: 0.45 });                         // its plates
mat('rfSkin', { col: '#a03a68', gloss: 0.85, spec: 0.9, sss: 0.55, bump: 0.2, pit: 0, mott: 0.35, wet: 0.9, emis: [0.10, 0.012, 0.045] }); // resonating skin of a plate, at rest
mat('rfLit', { col: '#ff6aa8', gloss: 0.85, spec: 0.9, sss: 0.6, bump: 0.1, pit: 0, mott: 0.2, wet: 0.9, emis: [1.7, 0.30, 0.80] });       // sounding (glow sheets)
mat('rfThroat', { col: '#c84a7c', gloss: 0.9, spec: 1.0, sss: 0.8, bump: 0.15, pit: 0, mott: 0.4, wet: 1, emis: [0.5, 0.07, 0.24] });
mat('rfAsh', { col: '#3c322e', gloss: 0.3, spec: 0.35, bump: 0.9, pit: 0.7, mott: 0.8, wet: 0.2, wear: 0.3 });                             // dead plates

const RF_N = 4; // plates run from -RF_N to RF_N; the outermost pair are the bone arms of the lyre
const RF_FAN = { tilt: [[6.5, 66], [13, 42], [19.5, 15]], top: [[7, 80], [14, 70], [21, 60]] }; // per position: degrees between plates, lean back
const RF = { r: 18, ppu: 5, ppu25: 3.5,
  rig: { legs: 'a', hx: [0.36, 0.12, -0.14], hy: 0.22, fx: [0.85, 0.1, -0.95], fy: [1.0, 1.3, 1.1], l1: 0.76, l2: 0.92, A: 0.36, duty: 0.6, wk: 1.15, piv: -0.05, sway: 0.04, br: 0.015, brf: 1.6,
    t25: { hx: [0.36, 0.1, -0.18], hy: [0.27, 0.3, 0.28], hz: [0.66, 0.64, 0.6], kz: 1.2, l1: 0.86, l2: 1.32, fx: [1.0, 0.08, -1.05], fy: [1.0, 1.32, 1.12], wk: 0.95, lift: 0.34 } },
  build(P = {}) { const T = this, M = mk('refrain', P, T), D = P.dead, up = P.tilt ? 1 : 0.62, dz = P.tilt && !D ? 0.3 : 0; // up: from above a tall body hides behind its own head, so it stands lower there
  const fan = (P.tilt ? RF_FAN.tilt : RF_FAN.top)[P.fan || 0], skin = D ? 'rfAsh' : 'rfSkin';
  /* ---- abdomen and fan ---- */
  M.part('r', () => {
    M.ell([-0.3, 0, 0.4 + dz], [0.42, 0.24, 0.2], { m: 'under' });
    for (let i = 0; i < 7; i++) { const u = i / 6, x = -0.12 - i * 0.2, w = lerp(0.36, 0.1, Math.pow(u, 1.4)) * (i === 0 ? 0.85 : 1), z = 0.46 + dz + 0.12 * Math.sin(u * 3.0) - u * u * 0.12;   // a slender ringed abdomen, arched
      M.ell([x, 0, z], [0.16, w, w * 0.8], { m: 'rfHide', rot: [0, 12, 0], k: 0.006, grad: 0.55, tint: i % 2 ? 0.74 : 1 });
      M.ell([x, 0, z - w * 0.45], [0.12, w * 0.75, w * 0.5], { m: 'flesh', k: 0.02, tint: 0.7 });
      if (i < 5) M.cone([x, w * 0.86, z - 0.03], [x - 0.15, w + 0.12, z - 0.07], 0.045, 0.008, { m: 'boneD', sym: true, k: 0.025 });
      if (i > 0 && i < 5) M.ell([x + 0.02, w * 0.72, z + w * 0.42], [0.03, 0.026, 0.026], { m: D ? 'under' : 'rfThroat', sym: true, k: 0.008 }); }
    M.chain([[-1.3, 0.03, 0.36 + dz], [-1.52, 0.12, 0.42 + dz], [-1.7, 0.1, 0.56 + dz]], [0.055, 0.035, 0.007], { m: 'bone', sym: true, k: 0.03 });
    // the hump the fan grows from
    const bz = (D ? 0.52 : 0.86 * (P.tilt ? 1 : 0.8)) + dz, bx = -0.1;
    M.ell([bx + 0.04, 0, bz - 0.12], [0.24, 0.3, 0.22], { m: 'rfDark', k: 0.05 });
    for (let s = 0; s < 3; s++) M.ell([bx - 0.02, 0.09 + s * 0.09, bz - 0.02 - s * 0.05], [0.13, 0.07, 0.09], { m: 'rfHide', sym: true, k: 0.02 });
    if (!P.bare) for (let i = -RF_N; i <= RF_N; i++) { const n = Math.abs(i), sg = Math.sign(i), H = n * 37 % 11 / 11;
      let th = i * fan[0], lean = fan[1] - (n % 2) * 3, L = [1.62, 1.6, 1.5, 1.34, 1.5][n];                                                  // every other plate a little in front, so they overlap like a fan's leaves
      if (!P.tilt) L *= 0.94; let snap = 1;
      if (D) { th = i * 17 + [6, -9, 13, -4, 8, -12, 10, -5, 7][i + RF_N]; lean = 74 + [4, 11, -6, 9, 2, 12, -3, 8, 5][i + RF_N]; snap = [0.95, 0.42, 0.8, 0.5, 0.62, 0.9, 0.36, 0.72, 0.98][i + RF_N]; }
      const R = rotM(-th, -lean, 0), at = (f, x, y) => { const q = mulMV(R, [x || 0, y || 0, f * L]); return [bx + q[0], sg * n * 0.035 + q[1], bz + q[2]]; }, rot = [-th, -lean, 0];
      const lit = P.lit != null && (P.lit === 'all' || P.lit === (n === 0 ? 0 : n === 4 ? 2 : n === 3 ? 2 : n === 2 ? 1 : 0)), mem = P.lit != null ? (lit ? 'rfLit' : 'under') : skin;
      if (n === RF_N) { // a horn of the lyre: sweeps out, then curls in at the tip
        const c = sg * 0.16, P3 = [[0, 0], [0.3, 0.05], [0.58, 0.16], [0.82, 0.13], [1.0, -0.08]].filter((q, j) => q[0] <= snap + 0.05).map(q => at(q[0], 0.02, sg * q[1] * 1.2));
        M.chain(P3, [0.1, 0.088, 0.072, 0.052, 0.012].slice(0, P3.length), { m: D ? 'boneD' : 'bone', k: 0.03, tint: D ? 0.45 : 1 });
        for (let j = 0; j < 3; j++) if (0.34 + j * 0.2 < snap) M.cone(at(0.34 + j * 0.2, 0, sg * (0.1 + j * 0.05)), at(0.4 + j * 0.2, 0.01, sg * (0.3 + j * 0.03)), 0.035, 0.006, { m: D ? 'boneD' : 'bone', k: 0.02, tint: D ? 0.45 : 1 });
        M.ell(at(0.36, 0.075, sg * 0.05), [0.035, 0.035, L * 0.2 * snap], { m: mem, rot, k: 0.01 }); continue; }
      const w = 0.155 - n * 0.008, c = 0.55 * snap, h = L * 0.47 * snap;                                                                       // a leaf: horn blade, midrib, the skin stretched in it, a barbed tip
      M.cone(at(0), at(0.24 * snap), 0.05, 0.036, { m: 'rfDark', k: 0.02 });
      M.ell(at(c), [0.036, w, h], { m: D ? 'rfAsh' : 'rfPlate', rot, k: 0.008, tint: (n % 2 ? 0.76 : 1) * (0.92 + H * 0.16) });
      M.ell(at(c + 0.03), [0.052, w * 0.52, h * 0.7], { m: mem, rot, k: 0.006 });
      for (let j = 0; j < 4; j++) if (c - 0.26 + j * 0.17 < snap * 0.94) M.ell(at(c - 0.24 + j * 0.17 * snap), [0.058, w * 0.62, 0.018], { m: 'rfDark', rot, k: 0.008 }); // bars across it, like a fretboard
      if (snap > 0.75) M.cone(at(snap * 0.96), at(snap * 0.96 + 0.13), 0.045, 0.006, { m: D ? 'boneD' : 'bone', k: 0.03, tint: D ? 0.45 : 1 }); }
  });
  /* ---- thorax, head, arms ---- */
  M.part('f', () => {
    const z0 = dz, zt = 1.62 * up + dz * 0.5; // head height
    M.ell([0.12, 0, 0.4 + z0], [0.4, 0.27, 0.2], { m: 'under' });
    M.plates(3, 0.42, -0.24, u => lerp(0.25, 0.33, u), u => lerp(0.16, 0.2, u), u => lerp(0.46, 0.52, u) + z0, { m: 'rfHide', tilt: -9, over: 1.05, grad: 0.5, tintf: i => i % 2 ? 0.74 : 1 });
    if (P.tilt) { M.ell([0.1, 0, 0.28 + z0], [0.4, 0.26, 0.16], { m: 'rfDark', k: 0.04 }); coxae25(M, T, D ? 0.3 : 0, 0.11, 'rfDark'); }
    const torso = () => {
      const S = [[0.3, 0.52 + z0], [0.4, lerp(0.52, 1.62 * up, 0.4) + z0], [0.44, lerp(0.52, 1.62 * up, 0.72) + z0 * 0.7], [0.52, zt - 0.06]];                       // the upright front body
      M.chain(S.map(q => [q[0], 0, q[1]]), [0.2, 0.175, 0.14, 0.12], { m: 'rfDark', k: 0.06 });
      for (let i = 0; i < 5; i++) { const u = i / 4, z = lerp(S[0][1] + 0.06, S[3][1] - 0.1, u), x = lerp(0.3, 0.47, u); M.ell([x - 0.05, 0, z], [0.17 - u * 0.03, 0.24 - u * 0.07, 0.085], { m: 'rfHide', rot: [0, 24, 0], k: 0.012, grad: 0.4, tint: i % 2 ? 0.76 : 1.05 });  // back plates up the neck
        if (i < 4) M.ell([x + 0.12, 0, z + 0.02], [0.08, 0.13 - u * 0.02, 0.06], { m: 'flesh', k: 0.02, tint: i % 2 ? 0.8 : 1 }); }                                 // soft rings down the chest
      M.ell([0.62, 0, zt - 0.3 * up - 0.02], [0.17, 0.155, 0.19 * up + 0.02], { m: D ? 'husk' : 'rfThroat', k: 0.03 });                                            // the throat
      for (let i = 0; i < 2; i++) M.ell([0.63, 0, zt - 0.36 * up + i * 0.13 * up], [0.16, 0.165, 0.016], { m: 'rfDark', k: 0.012 });
      M.ell([0.42, 0.2, zt - 0.42 * up], [0.13, 0.12, 0.12], { m: 'rfHide', sym: true, k: 0.04 });                                                              // shoulders
      // head: a narrow mask with a swept double crest
      M.ell([0.66, 0, zt], [0.26, 0.17, 0.15], { m: 'rfDark', rot: [0, 16, 0], k: 0.05 });
      M.ell([0.62, 0, zt + 0.08], [0.24, 0.13, 0.1], { m: 'rfHide', rot: [0, 18, 0], k: 0.02, grad: 0.3 });
      M.ell([0.85, 0, zt - 0.08], [0.1, 0.09, 0.09], { m: 'boneD', k: 0.03 });
      M.chain([[0.55, 0.1, zt + 0.08], [0.32, 0.17, zt + 0.2], [0.08, 0.2, zt + 0.22]], [0.07, 0.045, 0.008], { m: 'bone', sym: true, k: 0.04 });
      M.ell([0.78, 0.115, zt + 0.02], [0.06, 0.045, 0.045], { m: D ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.01 });
      M.ell([0.7, 0.15, zt + 0.055], [0.034, 0.028, 0.028], { m: D ? 'tip' : P.tilt ? 'eyeT' : 'eye', sym: true, k: 0.008 });
      for (let i = 0; i < 2; i++) M.cone([0.87, 0.035 + i * 0.04, zt - 0.12], [0.94, 0.03 + i * 0.07, zt - 0.28], 0.026, 0.005, { m: 'bone', sym: true, k: 0.012 });
      M.chain([[0.8, 0.07, zt + 0.1], [1.0, 0.24, zt + 0.3], [1.02, 0.4, zt + 0.42]], [0.02, 0.014, 0.006], { m: 'rfDark', sym: true, k: 0.015 });                     // feelers
      // arms: thin, held up in front like a conductor's (0), raised to strike (1), struck out (2)
      const sh = [0.46, 0.24, zt - 0.42 * up], A = P.arms || 0, el = [[0.72, 0.56, zt - 0.68 * up], [0.3, 0.68, zt - 0.02], [0.86, 0.5, zt - 0.62 * up]][A], wr = [[1.02, 0.4, zt - 0.12 * up], [0.24, 0.62, zt + 0.52], [1.36, 0.3, zt - 0.7 * up]][A], hd = [[0.1, -0.1, 0.26], [0.24, -0.1, 0.2], [0.3, -0.12, -0.12]][A];
      M.chain([sh, el], [0.07, 0.05], { m: 'rfDark', sym: true, k: 0.03 }); M.ell(el, [0.065, 0.065, 0.065], { m: 'boneD', sym: true, k: 0.02 });
      M.cone(el, [el[0] - 0.1, el[1] + 0.1, el[2] - 0.06], 0.035, 0.006, { m: 'bone', sym: true, k: 0.02 });
      M.chain([el, wr], [0.046, 0.036], { m: 'rfHide', sym: true, k: 0.02 }); M.ell(wr, [0.05, 0.05, 0.05], { m: 'rfDark', sym: true, k: 0.02 });
      for (let j = 0; j < 3; j++) { const f = (j - 1) * 0.16, tip = [wr[0] + hd[0] * (1 + (j === 1 ? 0.25 : 0)) + (A === 0 ? f * 0.3 : 0), wr[1] + hd[1] + f, wr[2] + hd[2] - Math.abs(f) * 0.3], md = [(wr[0] + tip[0]) / 2 + 0.03, (wr[1] + tip[1]) / 2 + f * 0.35, (wr[2] + tip[2]) / 2 + 0.03];
        M.chain([wr, md, tip], [0.034, 0.028, 0.005], { m: 'bone', sym: true, k: 0.015 }); }
    };
    if (D) M.frame([0.3, 0, 0.5], [0, 76, 0], torso, [0, 0, -0.12]); else torso(); // dead: the neck lies out along the ground
  });
  if (D) { deadLegs(M, T); if (!P.air) { M.L('x'); [[-0.7, 0.95, 40], [0.35, -1.05, -70], [-1.25, -0.8, 15], [0.9, 0.75, 110]].forEach((q, i) => { M.ell([q[0], q[1], 0.04], [0.26 - i * 0.03, 0.1, 0.035], { m: 'rfAsh', rot: [6, 4, q[2]], k: i ? 0.002 : 0 }); }); } } // splinters of the fan on the ground
  for (const l in M.layers) if (M.layers[l].length) M.layers[l][0].o.k = 0; // see swarm25.md: blending the first part with nothing picks the wrong material
  return M; } };

const rfShader = genShader; // f leaves out what is inside r (built without the fan for it: the plates move, the abdomen and the hump don't)
const RF_POSES = { r: { fan: 0 }, r1: { fan: 1 }, r2: { fan: 2 }, f: { fan: 1 }, f1: { fan: 0, arms: 1 }, f2: { fan: 0, arms: 2 } };
async function bakeRefrain25(o) {
  const T = RF, N = +(o.angles || 32), ss = +(o.ss || 2), q = +(o.q || 0.92), p = TILT.deg * Math.PI / 180, ppu = T.ppu25 * +(o.ppu || 1), cols = 8, lw = l => !o.layers || o.layers.split(',').includes(l);
  const lay = (o.prev && o.prev.types.refrain) || {}, at = {}, B = P => T.build(Object.assign({ tilt: true }, P));
  const r8 = v => Math.ceil(v / 8) * 8, L = (c, w, ay) => ({ c, w: +w.toFixed(4), ay: +ay.toFixed(4) }), out = async (l, cv, ql) => { at[l] = cv; await __emit(`sw25-refrain-${l}.webp`, cv.toDataURL('image/webp', ql)); };
  // one frame for all positions, the open fan's
  const b0 = B({ fan: 2, arms: 1 }).bounds('all'), b1 = B({ fan: 0, arms: 2 }).bounds('all'), rr = Math.max(Math.abs(b0.cx) + b0.rad, Math.abs(b1.cx) + b1.rad), ba = { cx: 0, rad: rr, zmax: Math.max(b0.zmax, b1.zmax) }, fr = tiltFrame(ba, p, 0.03);
  const cell = r8(fr.span * T.r * ppu), base = { n: N, cols, span: fr.span, cx: 0, cy: 0, pitch: p, zc: fr.zc, t0: fr.t0, ss };
  for (const l in RF_POSES) { const v = l[0], nh = 'n' + l; if (!lw(l) && !lw(nh)) continue; const pr = program('rf' + l, rfShader(B(Object.assign({ bare: v === 'f' }, RF_POSES[l])), v).src);
    if (lw(l)) { await out(l, bakeAtlas(pr, Object.assign({ cell }, base)), q); lay[l] = L(cell, fr.span, fr.ay); }
    if (lw(nh)) { const c2 = r8(cell / 2); await out(nh, bakeAtlas(pr, Object.assign({}, base, { cell: c2, mode: 3, ss: 2, tone: [T.r, 1, 0] })), 1); lay[nh] = L(c2, fr.span, fr.ay); }
    dropPrograms(); console.log(l, 'done'); }
  // glow: g = eyes, throat and the skins at rest; a0 = half open, all sounding; w0..w2 = open, one third of the plates sounding each, from the middle out
  for (const [l, P] of [['g', { fan: 0 }], ['a0', { fan: 1, lit: 'all' }], ['w0', { fan: 2, lit: 0 }], ['w1', { fan: 2, lit: 1 }], ['w2', { fan: 2, lit: 2 }]]) if (lw(l)) { const c2 = r8(cell / 2);
    const pr = program('rfg' + l, rfShader(B(P), l === 'g' ? 'all' : 'r').src); await out(l, bakeAtlas(pr, Object.assign({}, base, { cell: c2, mode: 1, ss: 2 })), 0.88); lay[l] = L(c2, fr.span, fr.ay); }
  for (const [l, P] of [['s', { fan: 0 }], ['s2', { fan: 2 }]]) if (lw(l)) { const sp = 2 * (rr + ba.zmax * 0.95) + 0.3, c4 = r8(sp * T.r * ppu / 4), pr = program('rf' + l, rfShader(B(P), 'all').src);
    const raw = bakeAtlas(pr, Object.assign({}, base, { cell: c4, span: sp, zc: 0, mode: 2, ss: 2 })), s = mk2d(raw.width, raw.height), g = s.getContext('2d'); g.filter = `blur(${Math.max(0.6, c4 * 0.012)}px)`; g.drawImage(raw, 0, 0); await out(l, s, 0.86); lay[l] = L(c4, sp, 0.5); }
  if (lw('d') || lw('dn')) { const D = B({ dead: true }), b = D.bounds('all'), f2 = tiltFrame(b, p, 0.25), cd = r8(f2.span * T.r * ppu * 0.85), pr = program('rfdead', rfShader(D, 'all').src), o2 = { n: 16, cols: 4, cell: cd, span: f2.span, cx: 0, cy: 0, pitch: p, zc: f2.zc, t0: f2.t0, ss };
    if (lw('d')) { const body = bakeAtlas(pr, Object.assign({ tone: [0.6, 0.6, 0.2] }, o2)), shad = bakeAtlas(pr, Object.assign({ mode: 2 }, o2)), dc = mk2d(body.width, body.height), g = dc.getContext('2d'); g.filter = `blur(${Math.max(0.6, cd * 0.01)}px)`; g.drawImage(shad, 0, 0); g.filter = 'none'; g.drawImage(body, 0, 0); await out('d', dc, 0.9); lay.d = L(cd, f2.span, f2.ay); }
    if (lw('dn')) { const c2 = r8(cd / 2); await out('dn', bakeAtlas(pr, Object.assign({}, o2, { cell: c2, ss: 2, mode: 3, tone: [T.r, 1, 0] })), 1); lay.dn = L(c2, f2.span, f2.ay); } dropPrograms(); }
  for (const l of ['t', 'tn']) if (lw(l)) { const D = B({ dead: true, air: true }), b = D.bounds('all'), h = b.zmax * 0.45, rad = Math.max(Math.abs(b.cx) + b.rad, h), span = 2 * rad + 0.06, nh = l === 'tn'; // the body in the air (see swarm25.md, layer t)
    const ct = r8(span * T.r * ppu * (nh ? 0.3 : 0.55)), pr = program('rfair', rfShader(D, 'all', { ground: 50 }).src), cv = mk2d(TUM25.yaws * ct, TUM25.n * ct), g = cv.getContext('2d');
    for (let k = 0; k < TUM25.n; k++) g.drawImage(bakeAtlas(pr, { n: TUM25.yaws, cols: TUM25.yaws, cell: ct, span, pitch: p, zc: h, t0: rad + 1, ss: 2, mode: nh ? 3 : 0, hb: nh ? rad : 0, tone: nh ? [T.r, 1, 0] : [0.6, 0.6, 0.2], tum: tumMat25(k / TUM25.n * Math.PI * 2), tumZ: h }), 0, k * ct);
    lay[l] = Object.assign(L(ct, span, 0.5 + h * Math.cos(p) / span), { n: TUM25.n }); if (nh) lay[l].hb = +rad.toFixed(4); await out(l, cv, nh ? 1 : 0.88); }
  lay.r0 = T.r; lay.rig = T.rig; lay.zmax = 2.1;
  if (o.preview) { // rows: closed, half, open, raise, strike, closed from behind the head; then the corpse; shadow, layers in the game's order, glow on top
    const k = +(o.pz || 1.6), S = Math.ceil(fr.span * T.r * ppu * k), rows = [['r', 'f', 'g'], ['r1', 'f', 'a0'], ['r2', 'f', 'w1'], ['r2', 'f'], ['r', 'f1'], ['r', 'f2']].filter(r => r.every(l => at[l])), nn = Math.min(8, N), cv = mk2d(nn * S, rows.length * S + (at.d ? S : 0)), g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#4a4744'; g.fillRect(0, 0, cv.width, cv.height);
    const put = (l, i, c, x, y) => { const Y = lay[l], W = Y.w * T.r * ppu * k; g.drawImage(at[l], (i % c) * Y.c, Math.floor(i / c) * Y.c, Y.c, Y.c, x - W / 2, y - Y.ay * W, W, W); };
    rows.forEach((r, j) => { for (let n = 0; n < nn; n++) { const i = Math.round(n * N / nn) % N, x = n * S + S / 2, y = j * S + fr.ay * S, back = Math.sin(i / N * Math.PI * 2) < -0.12; if (at.s) put(r[0] === 'r2' && at.s2 ? 's2' : 's', i, 8, x, y); put(back ? r[1] : r[0], i, 8, x, y); put(back ? r[0] : r[1], i, 8, x, y); if (r[2]) { g.globalCompositeOperation = 'lighter'; put(r[2], i, 8, x, y); g.globalCompositeOperation = 'source-over'; } } });
    if (at.d) for (let n = 0; n < nn; n++) put('d', n * 2, 4, n * S + S / 2, rows.length * S + S * 0.55);
    await __emit('prev-refrain25.png', cv.toDataURL('image/png')); }
  await __emit('swarm25.json', { tilt: TILT.deg, angles: N, types: { refrain: lay } });
}
/* top-down: refrain = closed, refrain1 = half, refrain2 = open, refrain3 = arms raised, refrain4 = struck; a pose only has the layers that differ from the first */
async function bakeRefrain(o) {
  const T = RF, N = +(o.angles || 32), ss = +(o.ss || 2), ppu = T.ppu * +(o.ppu || 1), q = +(o.q || 0.9), cols = 8, rows = Math.ceil(N / cols), types = {}, at = {}, r8 = v => Math.ceil(v / 8) * 8, lw = l => !o.layers || o.layers.split(',').includes(l);
  const V = [{ fan: 0 }, { fan: 1 }, { fan: 2 }, { fan: 0, arms: 1 }, { fan: 0, arms: 2 }], W = ['rfxd', 'r', 'rx', 'f', 'f'];
  for (let v = 0; v < 5; v++) { const t = 'refrain' + (v || ''), M = T.build(V[v]), ba = M.bounds('all'), ztop = ba.zmax + 0.06, lay = types[t] = {};
    for (const l of ['r', 'f']) if (W[v].includes(l)) { const sh = rfShader(l === 'f' ? T.build(Object.assign({ bare: true }, V[v])) : M, l), b = sh.bounds[l], span = 2 * b.rad + 0.06, cell = r8(span * T.r * ppu); lay[l] = { c: cell, w: +span.toFixed(4), x: +b.cx.toFixed(4) }; if (!lw(l)) continue;
      at[t + l] = bakeAtlas(program(t + l, sh.src), { n: N, cols, cell, span, cx: b.cx, ss, ztop }); await __emit(`sw-${t}-${l}.webp`, at[t + l].toDataURL('image/webp', q)); }
    if (W[v].includes('x')) { const span = 2 * (ba.rad + ba.zmax * 1.1) + 0.5, cell = r8(span * T.r * ppu / 4), pr = program(t + 'all', rfShader(M, 'all').src), glow = bakeAtlas(program(t + 'gl', rfShader(T.build(Object.assign({}, V[v], v ? { lit: 'all' } : {})), 'all').src), { n: N, cols, cell, span, cx: ba.cx, ss: 2, ztop, mode: 1 }), shad = bakeAtlas(pr, { n: N, cols, cell, span, cx: ba.cx, ss: 2, ztop, mode: 2 });
      const x = mk2d(cols * cell, rows * 2 * cell), g = x.getContext('2d'); g.drawImage(glow, 0, 0); g.filter = `blur(${Math.max(0.6, cell * 0.012)}px)`; g.drawImage(shad, 0, rows * cell); at[t + 'x'] = x; lay.x = { c: cell, w: +span.toFixed(4), x: +ba.cx.toFixed(4), rows }; await __emit(`sw-${t}-x.webp`, x.toDataURL('image/webp', 0.88)); }
    if (!v) { const D = T.build({ dead: true }), sh = rfShader(D, 'all'), b = D.bounds('all'), span = 2 * (b.rad + b.zmax * 0.6) + 0.3, cell = r8(span * T.r * ppu * 0.75), pr = program(t + 'dead', sh.src), o2 = { n: 16, cols: 4, cell, span, cx: b.cx, ss, ztop: b.zmax + 0.06 };
      const body = bakeAtlas(pr, Object.assign({ tone: [0.6, 0.6, 0.2] }, o2)), shad = bakeAtlas(pr, Object.assign({ mode: 2 }, o2)), dc = mk2d(body.width, body.height), g = dc.getContext('2d'); g.filter = `blur(${Math.max(0.6, cell * 0.01)}px)`; g.drawImage(shad, 0, 0); g.filter = 'none'; g.drawImage(body, 0, 0); at.d = dc; lay.d = { c: cell, w: +span.toFixed(4), x: +b.cx.toFixed(4) }; await __emit(`sw-${t}-d.webp`, dc.toDataURL('image/webp', 0.88)); lay.r0 = T.r; lay.rig = T.rig; }
    dropPrograms(); }
  if (o.preview && !o.layers) { const k = T.ppu * +(o.ppu || 1) * +(o.pz || 1.4), S = Math.ceil(types.refrain2.x.w * T.r * k * 0.72), nn = Math.min(8, N), cv = mk2d(nn * S, 6 * S), g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#4a4744'; g.fillRect(0, 0, cv.width, cv.height);
    for (let v = 0; v < 6; v++) for (let n = 0; n < nn; n++) { const A = v === 5 ? 16 : N, i = v === 5 ? n * 2 : Math.round(n * N / nn) % N, th = i / A * Math.PI * 2, cx = n * S + S / 2, cy = v * S + S / 2, put = (im, Y, cc, r0) => { const w = Y.w * T.r * k, ox = Y.x * T.r * k; g.drawImage(im, (i % cc) * Y.c, (r0 + Math.floor(i / cc)) * Y.c, Y.c, Y.c, cx + Math.cos(th) * ox - w / 2, cy + Math.sin(th) * ox - w / 2, w, w); };
      if (v === 5) { put(at.d, types.refrain.d, 4, 0); continue; } const t = 'refrain' + (v || ''), g1 = l => types[t][l] ? t : 'refrain'; put(at[g1('x') + 'x'], types[g1('x')].x, 8, rows); put(at[g1('r') + 'r'], types[g1('r')].r, 8, 0); put(at[g1('f') + 'f'], types[g1('f')].f, 8, 0); }
    await __emit('prev-refrain.png', cv.toDataURL('image/png')); }
  await __emit('swarm.json', { angles: N, types });
}
{ const b25 = window.bakeSwarm25, b0 = window.bakeSwarm; window.bakeSwarm25 = async o => { if (o.only !== 'refrain') return b25(o); if (o.tilt) TILT.deg = +o.tilt; await bakeRefrain25(o); }; window.bakeSwarm = o => o.only === 'refrain' ? bakeRefrain(o) : b0(o); } // never part of a full bake: its tables live in js/07t-refrain25.js
