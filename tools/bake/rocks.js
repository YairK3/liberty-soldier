/* Rocks + nests baker (painted-art pass). Run: node tools/bake/run.mjs rocks [only=rocks,nest,web,sac] [preview=1]
   Output (assets/painted/): rocks-<biome>.webp (4x4 atlas, cell 768), rocksglow-ash.webp, nest-<biome>.webp (3x2, cell 768),
   nestglow.webp, nestweb-<biome>.webp (2048), nestwebglow.webp, sac.webp, egg.webp, rocks.json.
   Everything is per-pixel shaded height fields lit from the top-left (LIGHT in lib.js). */
const BIOMES = ['hive', 'ash', 'frost'];
const CELL = 768, RC = 4, RR = 4, NC = 3, NR = 2; // CELL was 384 in part 1; pixel-sized features are scaled by CELL / 384
const L2 = Math.hypot(LIGHT[0], LIGHT[1]), LDX = LIGHT[0] / L2, LDY = LIGHT[1] / L2, LRISE = LIGHT[2] / L2; // light: screen dir + height gain per px

/* ---------- generic shader: height + albedo + spec + emission -> RGBA ---------- */
function shadeField(f, w, h, o) {
  const { H, A, AL, SP, SH, E } = f, out = new Uint8ClampedArray(w * h * 4), amb = o.amb ?? 0.34, kd = o.kd ?? 1.1;
  const g = (x, y) => H[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
  // ambient occlusion: three radii, eight directions
  const AO = new Float32Array(w * h).fill(1);
  if (o.ao) { const R = o.aoR || [3, 8, 20];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (AL[i] <= 0) continue; const c = H[i]; let occ = 0;
      for (const r of R) { let s = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.3; const d = g(x + Math.round(Math.cos(a) * r), y + Math.round(Math.sin(a) * r)) - c; s += Math.max(0, Math.atan(d / r)); } occ += s / 8; }
      AO[i] = clamp(1 - occ / R.length * o.ao, 0, 1); } }
  // soft self-shadow: march toward the light
  const SHD = new Float32Array(w * h).fill(1);
  if (o.shadow) { const N = o.shadow;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (AL[i] <= 0) continue; const h0 = H[i] + 0.6; let pen = 0;
      for (let t = 1.5; t < N; t += t < 8 ? 1 : 2) { const sx = Math.round(x + LDX * t), sy = Math.round(y + LDY * t); if (sx < 0 || sy < 0 || sx >= w || sy >= h) break; const d = H[sy * w + sx] - (h0 + LRISE * t); if (d > pen) pen = d; }
      SHD[i] = 1 - smooth(0, o.shSoft || 3, pen) * (o.shStr ?? 0.75); } }
  const hv = [LIGHT[0], LIGHT[1], LIGHT[2] + 1], hn = Math.hypot(...hv); hv[0] /= hn; hv[1] /= hn; hv[2] /= hn;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, al = AL[i]; if (al <= 0) continue;
    const dx = (g(x + 1, y) - g(x - 1, y)) * 0.5, dy = (g(x, y + 1) - g(x, y - 1)) * 0.5, nl = Math.hypot(dx, dy, 1), nx = -dx / nl, ny = -dy / nl, nz = 1 / nl;
    const d = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) * SHD[i], ao = AO[i];
    const sp = Math.pow(Math.max(0, nx * hv[0] + ny * hv[1] + nz * hv[2]), SH ? SH[i] : 30) * SP[i] * SHD[i];
    const lit = amb * (0.55 + 0.45 * nz) * ao + d * kd * (0.35 + 0.65 * ao);
    for (let c = 0; c < 3; c++) { const v = A[i * 3 + c] * lit + sp * (0.5 + 0.5 * ao) + (E ? E[i * 3 + c] : 0); out[i * 4 + c] = 255 * Math.pow(clamp(v, 0, 1.5) / 1.5, 1) * 1.5; }
    out[i * 4 + 3] = 255 * al;
  }
  return out;
}
function field(w, h, emis) { return { H: new Float32Array(w * h), A: new Float32Array(w * h * 3), AL: new Float32Array(w * h), SP: new Float32Array(w * h), SH: new Float32Array(w * h).fill(30), E: emis ? new Float32Array(w * h * 3) : null }; }
function strokeMask(w, h, draw) { const c = canvas(w, h), g = c.getContext('2d'); draw(g); const d = g.getImageData(0, 0, w, h).data, m = new Float32Array(w * h); for (let i = 0; i < w * h; i++) m[i] = d[i * 4 + 3] / 255; return m; }
const hx = (x, y, s) => hash2(x | 0, y | 0, s);
/* fine pixel noise, non tiling (value noise over pixel coords) */
const pn = (x, y, sc, s) => vnoise(x / sc, y / sc, 1 << 20, s);
function crackPath(g, rnd, x, y, a, len, step, branch) { // random-walk crack polyline, maybe a branch
  g.beginPath(); g.moveTo(x, y); const pts = [];
  for (let t = 0; t < len; t += step) { a += (rnd() - 0.5) * (rnd() < 0.15 ? 1.4 : 0.35); x += Math.cos(a) * step; y += Math.sin(a) * step; g.lineTo(x, y); pts.push([x, y, a]); }
  g.stroke();
  if (branch && pts.length > 4) { const p = pts[(pts.length * (0.3 + rnd() * 0.4)) | 0]; crackPath(g, rnd, p[0], p[1], p[2] + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.5), len * 0.35, step, false); }
}

/* ---------- boulders ---------- */
const ROCK_LOOK = {
  hive: { base: [0.43, 0.425, 0.40], var: 0.16, spec: 0.16, shine: 26 },
  ash: { base: [0.20, 0.185, 0.18], var: 0.18, spec: 0.12, shine: 22 },
  frost: { base: [0.36, 0.385, 0.43], var: 0.15, spec: 0.16, shine: 34 },
};
function rockPlanes(rnd) {
  const R0 = 140, P = [], Htop = R0 * (0.34 + 0.2 * rnd()), ax = 0.85 + 0.3 * rnd(), ay = 2 - ax, rot = rnd() * TAU;
  const ell = a => { const c = Math.cos(a - rot), s = Math.sin(a - rot); return ax * ay / Math.hypot(ay * c, ax * s); };
  const N1 = 7 + ((rnd() * 3) | 0), o1 = rnd() * TAU;
  for (let i = 0; i < N1; i++) { const a = o1 + (i + (rnd() - 0.5) * 0.5) / N1 * TAU, s = 1.0 + 0.9 * rnd(), R = R0 * ell(a) * (0.93 + 0.14 * rnd()); P.push([s * Math.cos(a), s * Math.sin(a), s * R]); }
  const N2 = 5 + ((rnd() * 4) | 0), o2 = rnd() * TAU, inner = 0.5 + 0.22 * rnd();
  for (let i = 0; i < N2; i++) { const a = o2 + (i + (rnd() - 0.5) * 0.6) / N2 * TAU, s = 0.28 + 0.36 * rnd(), R = R0 * ell(a) * inner * (0.88 + 0.24 * rnd()); P.push([s * Math.cos(a), s * Math.sin(a), Htop + s * R]); }
  const nt = 1 + ((rnd() * 3) | 0); // top: 1-3 slightly tilted planes form a ridge or two
  for (let i = 0; i < nt; i++) { const a = rnd() * TAU, s = nt === 1 ? 0.04 * rnd() : 0.07 + 0.1 * rnd(); P.push([s * Math.cos(a), s * Math.sin(a), Htop * (1 + 0.08 * rnd()) + (nt > 1 ? R0 * 0.12 * s : 0)]); }
  const nc = (rnd() * 3) | 0; // corner cuts
  for (let i = 0; i < nc; i++) { const a = rnd() * TAU, s = 0.55 + 0.35 * rnd(), R = R0 * ell(a) * (0.72 + 0.12 * rnd()); P.push([s * Math.cos(a), s * Math.sin(a), Htop * 0.35 + s * R]); }
  return P;
}
const pmin = (P, x, y) => { let m = 1e9; for (const p of P) { const v = p[2] - p[0] * x - p[1] * y; if (v < m) m = v; } return m; };
function fitRock(seed) { // planes scaled so the silhouette's mean radius is 0.40 of the cell, within [0.33, 0.46]
  for (let tries = 0; tries < 40; tries++) {
    const rnd = rng(seed * 7919 + tries * 131), P = rockPlanes(rnd); const rs = [];
    for (let k = 0; k < 180; k++) { const a = k / 180 * TAU, c = Math.cos(a), s = Math.sin(a); let r = 0; while (r < 400 && pmin(P, c * r, s * r) > 0) r += 0.5; rs.push(r); }
    const mean = rs.reduce((a, b) => a + b) / rs.length, sc = 0.40 * CELL / mean, mn = Math.min(...rs) * sc / CELL, mx = Math.max(...rs) * sc / CELL;
    if (mn < 0.345 || mx > 0.45) continue;
    for (const p of P) p[2] *= sc;
    return { P, rnd, stats: [0.40, mn, mx] };
  }
  throw new Error('rock fit failed ' + seed);
}
function bakeRock(biome, seed) {
  // authored at the old 384 px cell; Z scales every pixel-sized feature, and native-res micro layers add the new detail
  const W = CELL, Z = CELL / 384, look = ROCK_LOOK[biome], { P, rnd, stats } = fitRock(seed + (biome === 'ash' ? 100 : biome === 'frost' ? 200 : 0)), f = field(W, W, true), C = W / 2, K = 0.9 * Z;
  const GM = new Float32Array(W * W), EDGE = new Float32Array(W * W), FID = new Int16Array(W * W), RAW = new Float32Array(W * W), S = seed * 13 + 7;
  // cracks (thin), halo (blurred) and ember fissures (ash)
  const nCr = 1 + ((rnd() * 3) | 0), crs = [];
  for (let i = 0; i < nCr; i++) { const a = rnd() * TAU, r = rnd() * 60 * Z; crs.push([C + Math.cos(a) * r, C + Math.sin(a) * r, rnd() * TAU, (50 + rnd() * 110) * Z, i < 1 && rnd() < 0.6]); }
  const ember = biome === 'ash' && (seed % 3 !== 1), cseed = seed * 31 + 5;
  const drawCr = (g, lw, col, blur, only) => { g.strokeStyle = col; g.lineWidth = lw * Z; g.lineJoin = 'round'; g.lineCap = 'round'; if (blur) g.filter = `blur(${blur * Z}px)`;
    crs.forEach((c, i) => { const r3 = rng(cseed + i * 7); if (only == null || only === i) crackPath(g, r3, c[0], c[1], c[2], c[3], 6 * Z, c[4]); }); };
  const CR = strokeMask(W, W, g => drawCr(g, 0.7, '#000', 0)), CRW = strokeMask(W, W, g => drawCr(g, 2.6, '#000', 0.8)), HALO = strokeMask(W, W, g => drawCr(g, 7, '#000', 5));
  const EMB = ember ? strokeMask(W, W, g => drawCr(g, 1.8, '#000', 0.6, 0)) : null, EMH = ember ? strokeMask(W, W, g => drawCr(g, 6, '#000', 4, 0)) : null;
  // scratches / weathering streaks: short thin straight-ish strokes, mostly down the slope (light grey on dark stone)
  const SCR = strokeMask(W, W, g => { const r5 = rng(S + 55); g.strokeStyle = '#000'; g.lineCap = 'round';
    for (let i = 0; i < 70; i++) { const a = r5() * TAU, rr = Math.sqrt(r5()) * W * 0.36, x = C + Math.cos(a) * rr, y = C + Math.sin(a) * rr, d = a + (r5() - 0.5) * 0.9, l = (4 + r5() * 16) * Z;
      g.globalAlpha = 0.35 + 0.6 * r5(); g.lineWidth = (0.35 + r5() * 0.5) * Z; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(d) * l, y + Math.sin(d) * l); g.stroke(); } });
  // 1) planar height (soft min) with chips
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, px = x + 0.5 - C, py = y + 0.5 - C; let m = 1e9, m2 = 1e9, id = 0;
    for (let j = 0; j < P.length; j++) { const p = P[j], v = p[2] - p[0] * px - p[1] * py; if (v < m) { m2 = m; m = v; id = j; } else if (v < m2) m2 = v; }
    let s = 0; for (const p of P) s += Math.exp(-(p[2] - p[0] * px - p[1] * py - m) / K);
    const u = x / W, v = y / W, edge = 1 - smooth(0, 5 * Z, m2 - m), gm = Math.hypot(P[id][0], P[id][1]);
    let hh = m - K * Math.log(s);
    const chipN = fbm(u, v, 9, 3, S + 3);
    hh -= edge * smooth(0.66, 0.72, chipN) * 3 * Z;                         // chipped ridges (small flat chips)
    hh -= edge * smooth(0.7, 0.74, fbm(u, v, 31, 2, S + 6)) * 1.6 * Z;      // fine nicks along the edges
    hh -= (fbm(u, v, 14, 3, S + 4) - 0.5) * 5 * Z * Math.min(1, gm);         // ragged silhouette
    RAW[i] = hh; GM[i] = Math.max(0.25, gm); EDGE[i] = edge; FID[i] = id;
  }
  // 2) material
  const base = look.base, DUST = biome === 'hive' ? [0.62, 0.44, 0.31] : biome === 'ash' ? [0.42, 0.40, 0.38] : [0.82, 0.86, 0.92];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, raw = RAW[i], al = clamp(raw / GM[i] + 0.5, 0, 1); f.AL[i] = al; if (al <= 0) continue;
    const u = x / W, v = y / W, xo = x / Z, yo = y / Z, hb = Math.max(0, raw), gm = GM[i], nz = 1 / Math.hypot(gm, 1), top = smooth(0.55, 0.95, nz);
    const big = fbm(u, v, 4, 4, S + 11), mid = fbm(u, v, 12, 3, S + 12), fine = pn(xo, yo, 1.3, S + 13), fine2 = pn(xo, yo, 3.5, S + 14), micro = pn(x, y, 0.9, S + 15), mic2 = pn(x, y, 2.2, S + 16);
    const fv = 0.94 + 0.12 * hx(FID[i], seed, 77), cr = CR[i], crw = CRW[i], halo = HALO[i], scr = SCR[i], ed = EDGE[i];
    // micro relief: grain, pits, cracks (old-scale terms × Z, plus native-res grain)
    let hh = hb + Z * ((big - 0.5) * 3 + (mid - 0.5) * 0.9 + (fine2 - 0.5) * 0.7 + (fine - 0.5) * 0.45 - cr * 2.2 - crw * 0.9) + (micro - 0.5) * 0.55 + (mic2 - 0.5) * 0.5 - scr * 0.5;
    if (fine > 0.9) hh -= 0.8 * Z;
    if (micro > 0.93) hh -= 0.6; // pinholes
    let r = base[0], g = base[1], b = base[2];
    const tone = fv * (1 + (big - 0.5) * look.var * 2.2 + (mid - 0.5) * look.var);
    r *= tone; g *= tone; b *= tone;
    // granite speckle: dark mica and pale feldspar, plus fine crystal grain at the native resolution
    { const mt = 0.9 + 0.2 * fine2; r *= mt; g *= mt; b *= mt; const mg = 0.94 + 0.12 * mic2; r *= mg; g *= mg; b *= mg; }
    if (fine > 0.82) { const k = biome === 'ash' ? 0.84 : 0.86; r *= k; g *= k; b *= k; }
    else if (fine < 0.12) { const k = biome === 'ash' ? 1.2 : 1.12; r *= k; g *= k; b *= k; }
    if (micro < 0.06) { r *= 1.15; g *= 1.15; b *= 1.15; }
    // edge wear: convex ridges are scuffed paler; scratches show the paler stone under the weathered skin
    { const w = ed * (0.5 + 0.5 * smooth(0.4, 0.7, fbm(u, v, 20, 2, S + 17))) * 0.16 + scr * 0.13; r += w * (0.75 - r); g += w * (0.73 - g); b += w * (0.7 - b); }
    let sp = look.spec * (0.6 + 0.8 * ed), sh = look.shine, e0 = 0, e1 = 0, e2 = 0;
    if (biome === 'hive') {
      const warm = smooth(0.62, 0.75, fbm(u, v, 7, 3, S + 21)); r += warm * 0.025; g += warm * 0.008; b -= warm * 0.015;
      const blot = smooth(0.55, 0.7, fbm(u, v, 10, 4, S + 28)); r *= 1 - blot * 0.22; g *= 1 - blot * 0.2; b *= 1 - blot * 0.18;
      const streak = fbm(u * 0.4, v * 3, 8, 3, S + 29); r *= 0.92 + 0.16 * streak; g *= 0.92 + 0.16 * streak; b *= 0.92 + 0.16 * streak; // warm stains
      if (pn(xo, yo, 7, S + 22) > 0.9 && fbm(u, v, 20, 2, S + 23) > 0.68) { r = mix(r, 0.6, 0.6); g = mix(g, 0.4, 0.6); b = mix(b, 0.26, 0.6); } // rust flecks
      const lf = fbm(u, v, 7, 4, S + 25), lichen = clamp(smooth(0.6, 0.72, lf * 0.9 + 0.08 * top + 0.4 * halo) * (0.3 + 0.7 * Math.max(top * 0.7, halo)), 0, 1)
        * smooth(0.35, 0.65, pn(xo, yo, 2.2, S + 26) * 0.6 + lf * 0.55);
      if (lichen > 0) { const lv = pn(xo, yo, 4, S + 27), dots = 0.85 + 0.3 * micro; const lr = mix(0.46, 0.66, lv) * dots, lg = mix(0.48, 0.62, lv) * dots, lb = mix(0.18, 0.26, lv);
        r = mix(r, lr, lichen * 0.75); g = mix(g, lg, lichen * 0.75); b = mix(b, lb, lichen * 0.75); hh += lichen * (0.6 * Z + 0.5 * micro); sp *= 1 - lichen * 0.7; }
      const moss = smooth(0.62, 0.7, fbm(u, v, 5, 4, S + 30) + 0.25 * halo - 0.15 * top) * (1 - lichen); // dark green moss in sheltered cracks
      if (moss > 0) { r = mix(r, 0.2, moss * 0.55); g = mix(g, 0.25, moss * 0.55); b = mix(b, 0.12, moss * 0.55); sp *= 1 - moss * 0.6; }
    } else if (biome === 'ash') {
      const soot = smooth(0.45, 0.7, fbm(u, v, 5, 4, S + 31)); r *= 1 - soot * 0.45; g *= 1 - soot * 0.45; b *= 1 - soot * 0.42;
      const rustA = smooth(0.66, 0.78, fbm(u, v, 8, 3, S + 32)); r += rustA * 0.05; g += rustA * 0.015;
      if (pn(xo, yo, 1.6, S + 33) > 0.86) { r += 0.06; g += 0.05; b += 0.05; sp += 0.2; sh = 60; } // glassy flecks
      if (micro > 0.88) hh -= 0.9; // vesicles
      if (ember) { const ec = EMB[i], eh = EMH[i], fl = 0.7 + 0.3 * pn(xo, yo, 6, S + 34);
        hh -= ec * 2.5 * Z; r = mix(r, 0.08, eh * 0.6); g = mix(g, 0.05, eh * 0.6); b = mix(b, 0.04, eh * 0.6);
        e0 = (ec * 1.25 + eh * 0.32) * fl; e1 = (ec * 0.62 + eh * 0.1) * fl; e2 = ec * 0.12 * fl; }
    } else {
      const cool = fbm(u, v, 6, 3, S + 41); b += (cool - 0.5) * 0.06;
      const snowN = fbm(u, v, 5, 4, S + 42), snow = smooth(0.55, 0.62, snowN * 0.9 + top * 0.1 + (hb / (90 * Z)) * 0.05 + (pn(xo, yo, 2.5, S + 43) - 0.5) * 0.035) * smooth(0.62, 0.85, nz);
      const rime = clamp(ed * smooth(0.4, 0.6, fbm(u, v, 18, 2, S + 44)) + crw * 0.6, 0, 1) * 0.6;
      r = mix(r, 0.70, rime); g = mix(g, 0.77, rime); b = mix(b, 0.86, rime); sp += rime * 0.15;
      if (snow > 0) { const sv = 0.9 + 0.1 * pn(xo, yo, 3, S + 45) + 0.05 * (micro - 0.5); r = mix(r, 0.74 * sv, snow); g = mix(g, 0.78 * sv, snow); b = mix(b, 0.85 * sv, snow);
        hh += snow * (2.5 + fbm(u, v, 10, 3, S + 46) * 4) * Z; sp = mix(sp, micro > 0.9 ? 0.8 : 0.22, snow); sh = mix(sh, micro > 0.9 ? 120 : 50, snow); }
    }
    // dust settled on the flat tops and in the cracks
    { const dd = (smooth(0.86, 0.98, nz) * smooth(0.45, 0.7, fbm(u, v, 9, 3, S + 50)) * 0.35 + crw * 0.25) * (biome === 'frost' ? 0.3 : 1); r = mix(r, DUST[0] * 0.8, dd); g = mix(g, DUST[1] * 0.8, dd); b = mix(b, DUST[2] * 0.8, dd); sp *= 1 - dd; }
    // crack interiors dark
    r *= 1 - cr * 0.5 - crw * 0.12; g *= 1 - cr * 0.5 - crw * 0.12; b *= 1 - cr * 0.48 - crw * 0.12;
    // grime streaks running down from the cracks
    // contact AO right at the base (inside the silhouette)
    const bao = 0.45 + 0.55 * smooth(0, 16 * Z, hb);
    f.H[i] = hh; f.A[i * 3] = r * bao; f.A[i * 3 + 1] = g * bao; f.A[i * 3 + 2] = b * bao; f.SP[i] = sp * bao; f.SH[i] = sh;
    f.E[i * 3] = e0; f.E[i * 3 + 1] = e1; f.E[i * 3 + 2] = e2;
  }
  const rgba = shadeField(f, W, W, { ao: 0.55, aoR: [1.5, 2 * Z, 5 * Z, 12 * Z], shadow: 24 * Z, shSoft: 2.5 * Z, shStr: 0.6, amb: 0.26, kd: 1.3 });
  let glow = null; if (ember) { glow = new Uint8ClampedArray(W * W * 4); for (let i = 0; i < W * W; i++) { const v = clamp((EMB[i] * 1 + EMH[i] * 0.45) * f.AL[i], 0, 1) * 255; glow[i * 4] = glow[i * 4 + 1] = glow[i * 4 + 2] = v; glow[i * 4 + 3] = 255; } }
  return { rgba, glow, stats };
}

/* ---------- bug-hole mounds ---------- */
const NEST_LOOK = {
  hive: { bulb: [0.44, 0.31, 0.21], bulb2: [0.30, 0.20, 0.13], throat: [0.30, 0.13, 0.07] },
  ash: { bulb: [0.30, 0.205, 0.20], bulb2: [0.17, 0.11, 0.12], throat: [0.26, 0.10, 0.09] },
  frost: { bulb: [0.56, 0.50, 0.45], bulb2: [0.40, 0.35, 0.31], throat: [0.28, 0.14, 0.10] },
};
function bakeNest(biome, variant, dead) {
  const W = CELL, C = W / 2, look = NEST_LOOK[biome], rnd = rng(1000 + variant * 97), f = field(W, W, true), S = 500 + variant * 31 + (dead ? 7 : 0);
  const Z = W / 384, OUT = 0.46 * W, MOUTH = 0.2 * W, glow = new Float32Array(W * W);
  // lobes: outer ring, inner ring, a few fillers
  const lobes = [], col = dead ? 0.82 : 1;
  const ring = (n, rad, lr, hgt) => { const o = rnd() * TAU; for (let i = 0; i < n; i++) { const a = o + (i + (rnd() - 0.5) * 0.35) / n * TAU, rr = rad + (rnd() - 0.5) * 8 * Z, l = lr * (0.85 + 0.3 * rnd());
    lobes.push({ x: C + Math.cos(a) * rr, y: C + Math.sin(a) * rr, r: l, h: hgt * (0.85 + 0.3 * rnd()) * col, sq: (0.75 + 0.2 * rnd()) * (dead ? 0.6 : 1), k: rnd(), dead: dead && rnd() < 0.5 }); } };
  ring(14, OUT - 34 * Z, 36 * Z, 10 * Z); ring(11, MOUTH + 34 * Z, 31 * Z, 26 * Z); ring(9, MOUTH + 62 * Z, 26 * Z, 22 * Z); ring(16, MOUTH + 48 * Z, 12 * Z, 30 * Z); // small knobbly lobes between the big ones
  // teeth
  const NT = 9 + ((rnd() * 4) | 0), teeth = [], curl = (rnd() < 0.5 ? 1 : -1) * (0.28 + 0.12 * rnd());
  for (let i = 0; i < NT; i++) { const a = (i + (rnd() - 0.5) * 0.3) / NT * TAU; let len = MOUTH * (0.68 + 0.16 * rnd());
    if (dead) { if (rnd() < 0.3) continue; len *= 0.25 + 0.4 * rnd(); }
    teeth.push({ a, len: len * 1.05, w: (26 + 8 * rnd()) * Z, rb: MOUTH + (22 + rnd() * 6) * Z, cv: curl * (0.8 + 0.4 * rnd()) }); }
  const tpts = teeth.map(t => { const pts = []; for (let k = 0; k <= 14; k++) { const s = k / 14, rr = t.rb - s * t.len, a = t.a + t.cv * s * s; pts.push([C + Math.cos(a) * rr, C + Math.sin(a) * rr, s]); } return pts; });
  // dead: cracks + rubble
  const CRK = dead ? strokeMask(W, W, g => { g.strokeStyle = '#000'; g.lineWidth = 1.2 * Z; g.lineCap = 'round'; const r2 = rng(S + 3); for (let i = 0; i < 6; i++) { const a = r2() * TAU; crackPath(g, r2, C + Math.cos(a) * (MOUTH + 10 * Z), C + Math.sin(a) * (MOUTH + 10 * Z), a + (r2() - 0.5) * 0.6, (50 + r2() * 60) * Z, 5 * Z, true); } }) : null;
  const rubble = []; if (dead) { const r4 = rng(S + 21); for (let i = 0; i < 70; i++) { const a = r4() * TAU, rr = Math.sqrt(r4()) * MOUTH * 1.05, sz = (5 + r4() * 13) * Z; rubble.push([C + Math.cos(a) * rr, C + Math.sin(a) * rr, sz, (4 + r4() * 6 + (rr / MOUTH) * 8) * Z, 0.05 + 0.1 * r4()]); } }
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, px = x + 0.5, py = y + 0.5, dx = px - C, dy = py - C, r = Math.hypot(dx, dy), u = x / W, v = y / W;
    const edgeN = (fbm(u, v, 10, 3, S + 1) - 0.5) * 14 * Z;
    if (r > OUT + 10 * Z) continue;
    // mound base dome + lobes (soft max)
    let hm = (14 * (1 - smooth(MOUTH, OUT + edgeN, r)) + 6) * Z, best = -1, bi = -1, lsum = 0;
    for (let j = 0; j < lobes.length; j++) { const L = lobes[j], d2 = (px - L.x) ** 2 + (py - L.y) ** 2; if (d2 >= L.r * L.r) continue; const z = L.h + Math.sqrt(L.r * L.r - d2) * L.sq; if (z > best) { best = z; bi = j; } lsum += Math.exp(z / (3 * Z)); }
    let h = hm, lobeT = 0, lob = null;
    if (bi >= 0) { const sm = 3 * Z * Math.log(lsum + Math.exp(hm / (3 * Z))); h = Math.max(hm, sm); lob = lobes[bi]; lobeT = Math.hypot(px - lob.x, py - lob.y) / lob.r; }
    // ground falloff alpha
    let al = 1 - smooth(OUT - 8 * Z + edgeN, OUT + 4 * Z + edgeN, r);
    if (bi < 0 && r > OUT - 30 * Z + edgeN) al *= 1 - smooth(OUT - 30 * Z + edgeN, OUT + edgeN, r) * 0.9;
    // albedo of bulbs: mottled brown with concentric wrinkles
    const mott = fbm(u, v, 8, 4, S + 5), lv = lob ? lob.k : 0.5;
    let cr = mix(look.bulb2[0], look.bulb[0], 0.4 + 0.5 * mott + 0.55 * (lv - 0.5)), cg = mix(look.bulb2[1], look.bulb[1], 0.4 + 0.5 * mott + 0.55 * (lv - 0.5)), cb = mix(look.bulb2[2], look.bulb[2], 0.4 + 0.5 * mott + 0.45 * (lv - 0.5));
    if (lob) { const wr = Math.sin(lobeT * 13 + Math.atan2(py - lob.y, px - lob.x) * 1.0 + mott * 6) * 0.5 + 0.5; h += (wr - 0.5) * 0.7 * Z * (1 - lobeT); const dk = 1 - 0.12 * wr * (1 - lobeT * 0.5); cr *= dk; cg *= dk; cb *= dk;
      h += (pn(px / Z, py / Z, 4, S + 6) - 0.5) * 0.6 * Z + (pn(px, py, 1.5, S + 17) - 0.5) * 0.35 + (pn(px, py, 0.8, S + 20) - 0.5) * 0.25; const pore = pn(px / Z, py / Z, 2.2, S + 21); if (pore > 0.86) { h -= (pore - 0.86) * 8 * Z; cr *= 0.85; cg *= 0.85; cb *= 0.85; } }
    else h += (pn(px / Z, py / Z, 2, S + 7) - 0.5) * 1.4 * Z + (pn(px, py, 1, S + 22) - 0.5) * 0.4;
    let sp = 0.42 * (dead ? 0.25 : 1), sh = 28, e0 = 0, e1 = 0, e2 = 0;
    if (biome === 'frost') { const fr = smooth(0.5, 0.7, fbm(u, v, 14, 3, S + 8) * 0.7 + pn(px, py, 1.5, S + 9) * 0.3 + (lob ? 0.15 * (1 - lobeT) : 0)); cr = mix(cr, 0.8, fr * 0.45); cg = mix(cg, 0.84, fr * 0.45); cb = mix(cb, 0.9, fr * 0.45); sp += fr * 0.08; }
    // throat
    const rimH = 22 * Z, rN = MOUTH + (fbm(u, v, 12, 2, S + 10) - 0.5) * 8 * Z;
    if (r < rN + 22 * Z) { const fun = rimH + (r - rN) * 2.2; if (fun < h) { const tt = clamp(r / rN, 0, 1);
        h = r < rN ? rimH - (1 - tt) ** 0.6 * 60 * Z : fun;
        if (r < rN + 4 * Z) { const rib = Math.sin(r * 0.45 / Z + fbm(u, v, 16, 2, S + 11) * 6) * 0.5 + 0.5; h += rib * 0.8 * Z * tt * tt;
          cr = mix(look.throat[0] * 0.5, look.throat[0], tt) * (0.85 + 0.25 * rib); cg = mix(look.throat[1] * 0.5, look.throat[1], tt) * (0.85 + 0.25 * rib); cb = mix(look.throat[2] * 0.5, look.throat[2], tt);
          sp = dead ? 0.05 : 0.3 * tt; sh = 40;
          if (!dead) { const core = Math.pow(clamp(1 - r / (rN * 0.85), 0, 1), 1.3), hot = Math.pow(clamp(1 - r / (rN * 0.42), 0, 1), 1.5), fl = 0.85 + 0.15 * fbm(u, v, 10, 3, S + 12);
            e0 = (core * 1.1 + hot * 0.4) * fl; e1 = (core * 0.45 + hot * 0.55) * fl; e2 = (core * 0.04 + hot * 0.2) * fl; glow[i] = clamp(core * 0.85 + hot * 0.3, 0, 1); cr *= 1 - core * 0.5; cg *= 1 - core * 0.5; }
          else { // rubble-filled, black
            let sh2 = -22 * Z, gv = 0.06; for (const st of rubble) { const d2 = (px - st[0]) ** 2 + (py - st[1]) ** 2; if (d2 < st[2] * st[2]) { const z = -24 * Z + st[3] + Math.sqrt(st[2] * st[2] - d2) * 0.8; if (z > sh2) { sh2 = z; gv = st[4]; } } }
            h = Math.max(h, sh2 + (pn(px / Z, py / Z, 2, S + 18) - 0.5) * 0.8 * Z + (pn(px, py, 0.9, S + 23) - 0.5) * 0.4); const gq = gv * (0.85 + 0.3 * pn(px, py, 2.5, S + 19)); cr = gq * 1.15; cg = gq * 1.02; cb = gq * 0.92; sp = 0.06; }
        } } }
    // teeth on top
    if (r < MOUTH + 34 * Z && r > MOUTH * 0.2) for (let t = 0; t < teeth.length; t++) { const T = teeth[t], pts = tpts[t]; let bd = 1e9, bs = 0;
      let side = 0;
      for (let k = 0; k < pts.length - 1; k++) { const ax = pts[k][0], ay = pts[k][1], ex = pts[k + 1][0] - ax, ey = pts[k + 1][1] - ay, ll = ex * ex + ey * ey, tt = clamp(((px - ax) * ex + (py - ay) * ey) / ll, 0, 1), qx = ax + ex * tt - px, qy = ay + ey * tt - py, d = qx * qx + qy * qy;
        if (d < bd) { bd = d; bs = pts[k][2] + (pts[k + 1][2] - pts[k][2]) * tt; side = Math.sign(ex * (py - ay) - ey * (px - ax)); } }
      if (bs <= 0.001 && bd > 4 * Z * Z) continue;
      const wd = T.w * Math.pow(1 - bs, 1.1) * 0.5 + 0.3, d = Math.sqrt(bd); if (d > wd) continue;
      const q = d / wd, prof = side * (T.cv > 0 ? 1 : -1) > 0 ? 1 - q * q : 1 - q; // asymmetric blade: rounded back, sharp cutting edge
      const th = rimH + (8 + 14 * (1 - bs) - (dead ? 4 : 0)) * Z + prof * wd * 0.35 + (pn(px, py, 1.2, S + 24) - 0.5) * 0.3; if (th <= h) continue;
      h = th; const ivory = smooth(-0.1, 0.55, bs), tv = 0.95 + 0.08 * pn(px, py, 3, S + 14);
      cr = mix(0.62, 0.90, ivory) * tv; cg = mix(0.50, 0.84, ivory) * tv; cb = mix(0.34, 0.64, ivory) * tv; sp = 0.45; sh = 50; e0 = e1 = e2 = 0;
      if (dead) { cr *= 0.6; cg *= 0.55; cb *= 0.5; } }
    if (dead) { const sc = smooth(0.35, 0.75, fbm(u, v, 5, 4, S + 15)) * 0.7 + (r < MOUTH + 40 * Z ? 0.3 * (1 - smooth(MOUTH, MOUTH + 40 * Z, r)) : 0), ck = CRK[i];
      const k2 = 1 - clamp(sc, 0, 0.85); cr = cr * k2 + 0.03 * sc; cg = cg * k2 + 0.025 * sc; cb = cb * k2 + 0.02 * sc; h -= ck * 4 * Z; cr *= 1 - ck * 0.7; cg *= 1 - ck * 0.7; cb *= 1 - ck * 0.7;
      }
    // base contact darkening
    const ba = 0.5 + 0.5 * smooth(2 * Z, 16 * Z, h + (r < MOUTH ? 100 * Z : 0));
    f.H[i] = h; f.AL[i] = al; f.A[i * 3] = cr * ba; f.A[i * 3 + 1] = cg * ba; f.A[i * 3 + 2] = cb * ba; f.SP[i] = sp * ba; f.SH[i] = sh;
    f.E[i * 3] = e0; f.E[i * 3 + 1] = e1; f.E[i * 3 + 2] = e2;
  }
  const rgba = shadeField(f, W, W, { ao: 0.9, aoR: [1.5, 3 * Z, 8 * Z, 18 * Z], shadow: 40 * Z, shSoft: 4 * Z, shStr: 0.7, amb: 0.34, kd: 1.12 });
  return { rgba, glow };
}

/* ---------- web / roots overlay ---------- */
const WEB_LOOK = {
  hive: { root: [62, 40, 24], hi: [150, 104, 62], silk: [170, 175, 150], green: [130, 230, 60] },
  ash: { root: [48, 30, 36], hi: [118, 80, 88], silk: [150, 140, 150], green: [130, 230, 60] },
  frost: { root: [70, 60, 54], hi: [170, 160, 150], silk: [200, 210, 215], green: [130, 230, 90] },
};
function bakeWeb(biome) {
  const W = 1024, WZ = 2, C = W / 2, lk = WEB_LOOK[biome], rnd = rng(77), c = canvas(W * WZ, W * WZ), g = c.getContext('2d'), gc = canvas(W * WZ, W * WZ), gg = gc.getContext('2d'); // drawn in 1024 units at 2x
  g.scale(WZ, WZ); gg.scale(WZ, WZ); gg.fillStyle = '#000'; gg.fillRect(0, 0, W, W);
  const segs = [], pts = [];
  const grow = (x, y, a, w, n) => { for (let i = 0; i < n && w > 0.5; i++) { const st = 7 + rnd() * 6, na = a + (rnd() - 0.5) * 0.65; const x2 = x + Math.cos(na) * st, y2 = y + Math.sin(na) * st;
      if (Math.hypot(x2 - C, y2 - C) > W * 0.47) break; segs.push([x, y, x2, y2, w]); pts.push([x2, y2]); x = x2; y = y2; { let dA = Math.atan2(y - C, x - C) - na; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); a = na + dA * 0.035; } w *= 0.972;
      if (rnd() < 0.1) grow(x, y, a + (rnd() < 0.5 ? 1 : -1) * (0.5 + rnd() * 0.6), w * 0.65, n - i); } };
  for (let i = 0; i < 34; i++) { const a = i / 34 * TAU + rnd() * 0.25, r0 = 40 + rnd() * 140; grow(C + Math.cos(a) * r0, C + Math.sin(a) * r0, a + (rnd() - 0.5) * 1.1 + (rnd() < 0.3 ? (rnd() < 0.5 ? 1 : -1) * 0.9 : 0), 4 + rnd() * 7, 60); }
  { // damp dark stain under the mat
    for (let i = 0; i < 60; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()) * W * 0.36, R = 40 + rnd() * 90, x = C + Math.cos(a) * r, y = C + Math.sin(a) * r, rg = g.createRadialGradient(x, y, 0, x, y, R);
      rg.addColorStop(0, 'rgba(20,12,8,.10)'); rg.addColorStop(1, 'rgba(20,12,8,0)'); g.fillStyle = rg; g.fillRect(x - R, y - R, R * 2, R * 2); } }
  // fine silk/dead-grass filaments first (under roots)
  g.lineCap = 'round';
  for (let i = 0; i < 900; i++) { const p = pts[(rnd() * pts.length) | 0], a = rnd() * TAU, l = 15 + rnd() * 70; let x = p[0], y = p[1];
    g.strokeStyle = `rgba(${lk.silk.join(',')},${0.12 + rnd() * 0.22})`; g.lineWidth = 0.6 + rnd() * 0.6; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 4; k++) { x += Math.cos(a + (rnd() - 0.5) * 0.8) * l / 4; y += Math.sin(a + (rnd() - 0.5) * 0.8) * l / 4; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 260; i++) { const p = pts[(rnd() * pts.length) | 0], q = pts[(rnd() * pts.length) | 0]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 130) continue;
    g.strokeStyle = `rgba(${lk.silk.join(',')},${0.1 + rnd() * 0.15})`; g.lineWidth = 0.6; g.beginPath(); g.moveTo(p[0], p[1]); g.quadraticCurveTo((p[0] + q[0]) / 2 + (rnd() - 0.5) * 20, (p[1] + q[1]) / 2 + 12, q[0], q[1]); g.stroke(); }
  // roots: shadow, body, lit edge (light from the top-left)
  const pass = (dx, dy, wm, col, gx = g) => { gx.strokeStyle = col; for (const s of segs) { gx.lineWidth = s[4] * wm; gx.beginPath(); gx.moveTo(s[0] + dx * s[4], s[1] + dy * s[4]); gx.lineTo(s[2] + dx * s[4], s[3] + dy * s[4]); gx.stroke(); } };
  { const sc = canvas(W * WZ, W * WZ), sg = sc.getContext('2d'); sg.scale(WZ, WZ); sg.lineCap = 'round'; pass(0.5, 0.6, 1.5, 'rgba(10,6,4,.5)', sg); g.filter = `blur(${2 * WZ}px)`; g.drawImage(sc, 0, 0, W, W); g.filter = 'none'; }
  pass(0, 0, 1, `rgb(${lk.root.join(',')})`);
  pass(0.1, 0.12, 0.6, `rgb(${lk.root.map(v => v * 0.75 | 0).join(',')})`);
  pass(-0.22, -0.28, 0.32, `rgba(${lk.hi.join(',')},.85)`);
  pass(-0.28, -0.34, 0.12, 'rgba(235,205,160,.35)');
  g.filter = 'none';
  // glowing green spore nodes with radiating filaments
  const nodes = 9;
  for (let i = 0; i < nodes; i++) { const na = (i + rnd() * 0.6) / nodes * TAU, nr = 140 + rnd() * 260, nx = C + Math.cos(na) * nr, ny = C + Math.sin(na) * nr; let p = pts[0], bd = 1e9; for (const q of pts) { const d = (q[0] - nx) ** 2 + (q[1] - ny) ** 2; if (d < bd) { bd = d; p = q; } } const R = 10 + rnd() * 16, n = 14 + ((rnd() * 12) | 0), G = lk.green;
    for (const [ctx, col, core] of [[g, G, true], [gg, [255, 255, 255], false]]) {
      ctx.lineCap = 'round';
      for (let k = 0; k < n; k++) { const a = rnd() * TAU, l = R * (1.2 + rnd() * 2.6); ctx.strokeStyle = `rgba(${col.join(',')},${0.45 + rnd() * 0.4})`; ctx.lineWidth = 0.8 + rnd() * 1.4;
        ctx.beginPath(); ctx.moveTo(p[0], p[1]); const mx = p[0] + Math.cos(a) * l * 0.5 + (rnd() - 0.5) * 6, my = p[1] + Math.sin(a) * l * 0.5 + (rnd() - 0.5) * 6; ctx.quadraticCurveTo(mx, my, p[0] + Math.cos(a) * l, p[1] + Math.sin(a) * l); ctx.stroke(); }
      const rg = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], R);
      rg.addColorStop(0, core ? 'rgba(235,255,190,1)' : 'rgba(255,255,255,1)'); rg.addColorStop(0.35, `rgba(${col.join(',')},.95)`); rg.addColorStop(1, `rgba(${col.join(',')},0)`);
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(p[0], p[1], R, 0, TAU); ctx.fill(); }
  }
  // a few thin glowing filaments along roots
  for (let i = 0; i < 40; i++) { const s = segs[(rnd() * segs.length) | 0]; let x = s[2], y = s[3], a = rnd() * TAU;
    for (const [ctx, col] of [[g, `rgba(${lk.green.join(',')},.55)`], [gg, 'rgba(255,255,255,.55)']]) { ctx.strokeStyle = col; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(x, y); let xx = x, yy = y; const r2 = rng(i * 11 + 3);
      for (let k = 0; k < 6; k++) { xx += Math.cos(a + (r2() - 0.5)) * 9; yy += Math.sin(a + (r2() - 0.5)) * 9; ctx.lineTo(xx, yy); } ctx.stroke(); } }
  // radial fade
  const fade = (ctx, keepAlpha) => { const rg = ctx.createRadialGradient(C, C, W * 0.25, C, C, W * 0.49); rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(0.55, 'rgba(0,0,0,.7)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = keepAlpha ? 'destination-in' : 'source-over'; ctx.fillStyle = rg; ctx.fillRect(0, 0, W, W); ctx.globalCompositeOperation = 'source-over'; };
  fade(g, true);
  { const rg = gg.createRadialGradient(C, C, W * 0.25, C, C, W * 0.49); rg.addColorStop(0, 'rgba(0,0,0,0)'); rg.addColorStop(0.55, 'rgba(0,0,0,.3)'); rg.addColorStop(1, 'rgba(0,0,0,1)'); gg.fillStyle = rg; gg.fillRect(0, 0, W, W); }
  return { c, gc };
}

/* ---------- sac and egg ---------- */
function bakeSac() {
  const Z = 2, W = 128 * Z, C = 64 * Z, R = 50 * Z, f = field(W, W, true), S = 901;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x, dx = x + 0.5 - C, dy = y + 0.5 - C - 2 * Z, r = Math.hypot(dx * 1.02, dy) + (fbm(x / W, y / W, 6, 2, S) - 0.5) * 4 * Z; if (r > R + 1) continue;
    const t = r / R, z = Math.sqrt(Math.max(0, 1 - t * t)) * R * 0.9, vein = smooth(0.06, 0.0, Math.abs(Math.sin(Math.atan2(dy, dx) * 6 + fbm(x / W, y / W, 4, 3, S + 1) * 5))) * t;
    // translucent: light passes through and lights the far (bottom-right) side from inside
    const through = clamp((dx * -LDX + dy * -LDY) / R * 0.6 + 0.4, 0, 1) * (1 - t * 0.3);
    f.H[i] = z + (pn(x / Z, y / Z, 4, S + 2) - 0.5) * 0.3 * Z - vein * 0.5 * Z + (pn(x, y, 1.2, S + 4) - 0.5) * 0.25; f.AL[i] = clamp(R + 0.5 - r, 0, 1);
    const k = 0.35 + 0.65 * (1 - t * t * t), mot = fbm(x / W, y / W, 5, 3, S + 3), vv = 1 - vein * 0.12;
    f.A[i * 3] = (0.30 + 0.22 * mot) * k * vv; f.A[i * 3 + 1] = (0.40 + 0.16 * mot) * k * vv; f.A[i * 3 + 2] = 0.08 * k;
    const sss = through * (1 - t * t) * (0.8 + 0.4 * mot);
    f.E[i * 3] = sss * 0.5; f.E[i * 3 + 1] = sss * 0.72; f.E[i * 3 + 2] = sss * 0.1;
    f.SP[i] = 1.0; f.SH[i] = 70; }
  return toCanvas(shadeField(f, W, W, { ao: 0.2, amb: 0.4, kd: 1.0 }), W, W);
}
function bakeEgg() {
  const Z = 2, W = 128 * Z, C = 64 * Z, f = field(W, W, false), S = 911;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x, dx = (x + 0.5 - C) / (40 * Z), dy = (y + 0.5 - C) / (54 * Z), rr = Math.hypot(dx, dy * (1 + dy * 0.12)); if (rr > 1.03) continue;
    const z = Math.sqrt(Math.max(0, 1 - rr * rr)) * 34 * Z, wr = fbm(x / W, y / W, 7, 4, S), lw = Math.sin((dy + wr * 0.5) * 30) * 0.5 + 0.5;
    f.H[i] = z + ((wr - 0.5) * 3 + lw * 0.6) * Z + (pn(x, y, 1.5, S + 1) - 0.5) * 0.5; f.AL[i] = clamp((1 - rr) * 40 * Z + 0.5, 0, 1);
    const tn = 0.85 + 0.2 * wr - lw * 0.05; f.A[i * 3] = 0.86 * tn; f.A[i * 3 + 1] = 0.80 * tn; f.A[i * 3 + 2] = 0.64 * tn; f.SP[i] = 0.12; f.SH[i] = 18; }
  return toCanvas(shadeField(f, W, W, { ao: 0.5, aoR: [2 * Z, 5 * Z, 10 * Z], amb: 0.36, kd: 1.1 }), W, W);
}

/* ---------- atlas helpers and preview ---------- */
function atlas(cols, rows, cell) { const c = canvas(cols * cell, rows * cell); return c; }
function put(c, rgba, i, cols, cell) { c.getContext('2d').putImageData(new ImageData(rgba, cell, cell), (i % cols) * cell, ((i / cols) | 0) * cell); }
function preview(c, bg, maxW) { const s = Math.min(1, (maxW || 1536) / c.width), p = canvas(c.width * s | 0, c.height * s | 0), g = p.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, p.width, p.height);
  g.drawImage(c, 0, 0, p.width, p.height); return p; }
const BG = { hive: '#6e4129', ash: '#2b2626', frost: '#b9c3cc' };

window.bake = async (o = {}) => {
  const only = (o.only || 'rocks,nest,web,sac').split(','), res = [], pv = o.preview !== '0', biomes = o.biomes ? o.biomes.split(',') : BIOMES, man = { rocks: { cols: RC, rows: RR, cell: CELL, radiusFrac: 0.40, stats: {} }, nest: { cols: NC, rows: NR, cell: CELL, live: [0, 1, 2], dead: [3, 4, 5], outerFrac: 0.46, mouthFrac: 0.2 }, web: { size: 2048 }, biomes: BIOMES };
  const q = 0.85;
  if (only.includes('rocks')) for (const b of biomes) {
    const at = atlas(RC, RR, CELL), gl = b === 'ash' ? atlas(RC, RR, CELL) : null; if (gl) { const g = gl.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, gl.width, gl.height); }
    man.rocks.stats[b] = [];
    for (let i = 0; i < RC * RR; i++) { const r = bakeRock(b, i + 1); put(at, r.rgba, i, RC, CELL); if (gl && r.glow) put(gl, r.glow, i, RC, CELL); man.rocks.stats[b].push(r.stats.map(v => +v.toFixed(3))); }
    res.push({ file: `rocks-${b}.webp`, url: webp(at, q) }); if (gl) res.push({ file: 'rocksglow-ash.webp', url: webp(gl, 0.8) });
    if (pv) res.push({ file: `_preview-rocks-${b}.png`, url: preview(at, BG[b]).toDataURL('image/png') });
  }
  if (only.includes('nest')) { let gl = null;
    for (const b of biomes) { const at = atlas(NC, NR, CELL); if (!gl) { gl = atlas(NC, NR, CELL); const g = gl.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, gl.width, gl.height); }
      for (let i = 0; i < 6; i++) { const n = bakeNest(b, i % 3, i >= 3); put(at, n.rgba, i, NC, CELL);
        if (b === biomes[0] && i < 3) { const d = new Uint8ClampedArray(CELL * CELL * 4); for (let k = 0; k < CELL * CELL; k++) { d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = n.glow[k] * 255; d[k * 4 + 3] = 255; } put(gl, d, i, NC, CELL); } }
      res.push({ file: `nest-${b}.webp`, url: webp(at, q) }); if (pv) res.push({ file: `_preview-nest-${b}.png`, url: preview(at, BG[b]).toDataURL('image/png') }); }
    res.push({ file: 'nestglow.webp', url: webp(gl, 0.8) }); }
  if (only.includes('web')) for (const b of biomes) { const { c, gc } = bakeWeb(b); res.push({ file: `nestweb-${b}.webp`, url: webp(c, 0.7) }); if (b === biomes[0]) res.push({ file: 'nestwebglow.webp', url: webp(gc, 0.8) });
    if (pv) res.push({ file: `_preview-web-${b}.png`, url: preview(c, BG[b], 1024).toDataURL('image/png') }); }
  if (only.includes('sac')) { const s = bakeSac(), e = bakeEgg(); res.push({ file: 'sac.webp', url: webp(s, 0.9) }, { file: 'egg.webp', url: webp(e, 0.9) });
    if (pv) { const p = canvas(512, 256), g = p.getContext('2d'); g.fillStyle = BG.hive; g.fillRect(0, 0, 512, 256); g.drawImage(s, 0, 0); g.drawImage(e, 256, 0); res.push({ file: '_preview-sac.png', url: p.toDataURL('image/png') }); } }
  if (only.length === 4 || only.includes('manifest')) res.push({ file: 'rocks.json', json: man });
  return res;
};
