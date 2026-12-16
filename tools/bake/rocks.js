/* Rock baker (AAA pass). Run: node tools/bake/scenery.mjs rocks [biome=hive|ash|frost|all] [only=s|l] [shape=n] [ss=2] [sheet=1]
   Needs the Poly Haven models (node tools/bake/scenery-fetch.mjs). Output per biome in assets/painted/:
     rocks-<b>.webp        16 small/medium boulders, 4x4 cells of 512 px (rock radius = FRAC of the cell)
     rocks-<b>-l.webp      8 large outcrops, 4x2 cells of 1024 px
     rocks-<b>-base.webp / rocks-<b>-lbase.webp   what lies on the ground around each rock: scree skirt, satellite stones, snow
                           banks, contact AO and the long cast shadow (black with alpha). Stamped into the ground tiles; the
                           rock body is drawn live on top (it must cover units that stand behind its top-left edge).
     rocksglow-ash.webp / rocksglow-ash-l.webp     fissure emission of the ash rocks, RGB on black, half size (added live
                           and into the glow map, only on rocks flagged rk.crack)
     rocks.json            the layout the runtime mirrors in js/07l-scenery.js (SCN.rock)
   How a shape is built: scanned boulders are placed, clustered until they fill the collision circle, then warped radially
   so the footprint follows the circle (radius 1 = rk.r) within a few percent; scree stones are scattered round the foot;
   the scene is rasterised top-down into a G-buffer, regraded per biome (sandstone + moss, basalt + fissures, granite +
   snow) and lit by scenery-lib.js. Everything is seeded: the same command gives the same files. */
const RK = {
  FRAC: 0.44,                      // rock radius / body cell
  small: { cell: 512, cols: 4, rows: 4 }, large: { cell: 1024, cols: 4, rows: 2 },
  BASE_EXT: 3.4, BASE_OFF: 0.3,    // the base cell covers BASE_EXT radii, centred BASE_OFF radii toward the bottom-right
  GROUND_RISE: 0.44,               // ground shadows are marched with a lower sun than the rock's own shading: longer, grounding shadows
};
/* source shapes: [model, part]. Roundish ones can stand alone; the others are clustered. */
const BODY = [
  ['boulder_01', 0], ['namaqualand_boulder_03', 0], ['namaqualand_boulder_04', 0], ['namaqualand_boulder_05', 0], ['namaqualand_boulder_06', 0],
  ['rock_07', 0], ['rock_09', 0], ['stone_01', 0],
  ['rock_moss_set_01', 0], ['rock_moss_set_01', 1], ['rock_moss_set_01', 2], ['rock_moss_set_01', 3], ['rock_moss_set_01', 4], ['rock_moss_set_01', 5],
  ['rock_moss_set_02', 0], ['rock_moss_set_02', 1], ['rock_moss_set_02', 2], ['rock_moss_set_02', 3], ['rock_moss_set_02', 4], ['rock_moss_set_02', 5], ['rock_moss_set_02', 6],
  ['moon_rock_02', 0], ['moon_rock_03', 0], ['moon_rock_04', 0], ['moon_rock_05', 0], ['moon_rock_06', 0], ['moon_rock_07', 0],
  ['namaqualand_stones_01', 0], ['namaqualand_stones_01', 2], ['namaqualand_stones_01', 4],
  ['namaqualand_rocks_01', 0], ['namaqualand_rocks_01', 1], ['namaqualand_rocks_01', 2], ['namaqualand_rocks_01', 3],
  ['namaqualand_boulders_01', 0], ['namaqualand_boulders_01', 1], ['namaqualand_boulder_02', 0],
];
const SCREE = [['namaqualand_stones_01', 0], ['namaqualand_stones_01', 1], ['namaqualand_stones_01', 2], ['namaqualand_stones_01', 3], ['namaqualand_stones_01', 4],
  ['namaqualand_rocks_01', 0], ['namaqualand_rocks_01', 1], ['namaqualand_rocks_01', 2], ['namaqualand_rocks_01', 3], ['stone_01', 0], ['rock_09', 0], ['moon_rock_03', 0], ['moon_rock_05', 0], ['moon_rock_06', 0]];
/* per-biome picks: main shapes for the 16 small and 8 large cells (indices into BODY), chosen for variety of silhouette */
const PICK = {
  hive:  { s: [0, 2, 8, 11, 14, 16, 18, 20, 3, 5, 10, 13, 27, 30, 33, 34], l: [1, 11, 0, 36, 15, 19, 2, 12] },
  ash:   { s: [21, 22, 23, 24, 25, 26, 14, 7, 31, 6, 17, 19, 28, 35, 5, 2], l: [36, 21, 24, 14, 1, 23, 17, 0] },
  frost: { s: [1, 2, 3, 17, 18, 19, 20, 15, 29, 32, 34, 4, 0, 9, 12, 24], l: [1, 18, 2, 36, 17, 0, 15, 20] },
};
const LOOK = {
  hive:  { bounce: [0.55, 0.36, 0.26], kb: 0.26, hk: [0.52, 0.8] },
  ash:   { bounce: [0.24, 0.23, 0.25], kb: 0.2, hk: [0.5, 0.85] },
  frost: { bounce: [0.62, 0.72, 0.92], kb: 0.42, hk: [0.5, 0.78] },
};

/* ---------- building a shape ---------- */
function measure(draws, half = 1.7, size = 256) { // footprint of the body draws: centroid, max radius per angular bin, top height
  const G = gbuffer(size, { cx: 0, cy: 0, half, zmax: 6 }, draws), n = size * size, rho = new Float32Array(64); let sx = 0, sy = 0, a = 0, top = 0;
  for (let i = 0; i < n; i++) if (G.id[i]) { sx += i % size; sy += (i / size) | 0; a++; if (G.hgt[i] > top) top = G.hgt[i]; }
  const cx = (sx / a + 0.5 - size / 2) / G.ppu, cy = (sy / a + 0.5 - size / 2) / G.ppu;
  return { G, cx, cy, top: top / G.ppu, area: a / (G.ppu * G.ppu), size, half,
    radial(ox, oy) { rho.fill(0); for (let i = 0; i < n; i++) if (G.id[i]) { const x = (i % size + 0.5 - size / 2) / G.ppu - ox, y = (((i / size) | 0) + 0.5 - size / 2) / G.ppu - oy, r = Math.hypot(x, y); const b = Math.floor((Math.atan2(y, x) / TAU + 0.5) * 64) & 63; if (r > rho[b]) rho[b] = r; } return rho; },
    hole(ox, oy, R) { let miss = 0, tot = 0; for (let i = 0; i < n; i++) { const x = (i % size + 0.5 - size / 2) / G.ppu - ox, y = (((i / size) | 0) + 0.5 - size / 2) / G.ppu - oy; if (x * x + y * y < R * R) { tot++; if (!G.id[i]) miss++; } } return miss / tot; } };
}
function smoothRing(a, sig) { const n = a.length, o = new Float32Array(n), R = Math.ceil(sig * 3); for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let k = -R; k <= R; k++) { const g = Math.exp(-k * k / (2 * sig * sig)); s += a[(i + k + n * 4) % n] * g; w += g; } o[i] = s / w; } return o; }
function placed(part, sc, yaw, tilt, x, z, lift) { // scaled to bounding size `sc`, turned, centred on its own box at (x, z), base at ground + lift
  const k = sc / Math.max(part.hi[0] - part.lo[0], part.hi[2] - part.lo[2]);
  return M4.chain(M4.trans(x, lift || 0, z), M4.scale(k), M4.rotY(yaw), M4.rotX(tilt || 0), M4.trans(-part.c[0], -part.lo[1], -part.c[2]));
}
async function buildShape(biome, cls, idx, seed) {
  const r = rng(seed), pick = PICK[biome][cls][idx], look = LOOK[biome], large = cls === 'l';
  const main = (await loadModel(BODY[pick][0])).parts[BODY[pick][1]];
  const body = [{ part: main, sc: 2, yaw: r() * TAU, tilt: (r() - 0.5) * 0.3, x: 0, z: 0, id: 1 }];
  const mk = () => body.map(b => ({ part: b.part, M: placed(b.part, b.sc, b.yaw, b.tilt, b.x, b.z, -0.04 * b.sc), id: b.id }));
  const norm = () => { const m = measure(mk()); for (const b of body) { b.x -= m.cx; b.z -= m.cy; } const m2 = measure(mk()), rho = m2.radial(0, 0); let mean = 0; for (const v of rho) mean += v / 64; const k = 0.98 / mean; for (const b of body) { b.sc *= k; b.x *= k; b.z *= k; } };
  norm();
  // large outcrops always get company; anything that leaves a side of the circle empty gets a partner there
  for (let it = 0, want = large ? 2 + ((r() * 2) | 0) : 0; it < 4; it++) {
    const m = measure(mk()), rs = smoothRing(m.radial(0, 0), 2.5); let lo = 9, at = 0; for (let b = 0; b < 64; b++) if (rs[b] < lo) { lo = rs[b]; at = b; }
    if (lo > 0.8 && it >= want) break;
    const a = (at + 0.5) / 64 * TAU - Math.PI + (r() - 0.5) * 0.3, q = BODY[(pick + 3 + ((r() * 9) | 0) * (large ? 1 : 0) + it * 5 * (large ? 1 : 0)) % BODY.length], pm = large ? (await loadModel(q[0])).parts[q[1]] : main;
    const d = 0.42 + r() * 0.16, sc = (large ? 0.95 : 0.8) + r() * 0.35;
    body.push({ part: pm, sc, yaw: r() * TAU, tilt: (r() - 0.5) * 0.5, x: Math.cos(a) * d, z: Math.sin(a) * d, id: body.length + 1 });
    norm();
  }
  // radial warp onto the collision circle: only the low frequencies of the outline are corrected, chips and corners stay
  let draws = mk(); const m = measure(draws), rs = smoothRing(m.radial(0, 0), 2.2), f = new Float32Array(65);
  const wob = k => 1 + 0.05 * Math.sin(k / 64 * TAU * 2 + seed) + 0.035 * Math.sin(k / 64 * TAU * 3 + seed * 1.7); // the target is a slightly lumpy circle
  for (let b = 0; b < 64; b++) f[b] = clamp(0.985 * wob(b) / rs[b], 0.72, 1.5);
  let fs = smoothRing(f.subarray(0, 64), 1.2); for (let b = 0; b < 64; b++) f[b] = fs[b]; f[64] = f[0];
  const warp = { cx: 0, cy: 0, f }; draws.forEach(d => { d.warp = warp; });
  for (let it = 0; it < 3; it++) { const m3 = measure(draws), sm = smoothRing(m3.radial(0, 0), 1.3); let mean = 0; for (const v of sm) mean += v / 64;
    if (it < 2) { const c = new Float32Array(64); for (let b = 0; b < 64; b++) c[b] = clamp(0.985 * wob(b) / sm[b], 0.85, 1.18); const cs2 = smoothRing(c, 1); for (let b = 0; b < 64; b++) f[b] *= cs2[b]; f[64] = f[0]; } // a second, finer correction
    else for (let b = 0; b < 65; b++) f[b] *= 0.975 / mean; }
  const mf = measure(draws, 1.4, 384), rho = mf.radial(0, 0); let lo = 9, hi = 0, mean = 0; for (const v of rho) { lo = Math.min(lo, v); hi = Math.max(hi, v); mean += v / 64; }
  const hk = lerp2(look.hk[0], look.hk[1], r()) * (large ? 0.82 : 1), squash = clamp(hk / mf.top, 0.5, 1.7);
  draws.forEach(d => { d.squash = squash; });
  const fit = { lo: +lo.toFixed(3), hi: +hi.toFixed(3), mean: +mean.toFixed(3), hole: +mf.hole(0, 0, 0.88).toFixed(4), top: +(mf.top * squash).toFixed(2), parts: body.length };
  // scree skirt and satellite stones: clustered round the foot, half buried
  const scree = [], nCl = 2 + ((r() * 2) | 0), cl = []; for (let k = 0; k < nCl; k++) cl.push(r() * TAU);
  const stone = async (a, d, s) => { const q = SCREE[(r() * SCREE.length) | 0], p = (await loadModel(q[0])).parts[q[1]], k = s / p.size;
    scree.push({ part: p, id: 100 + (scree.length % 100), M: M4.chain(M4.trans(Math.cos(a) * d, s * (0.02 + r() * 0.1), Math.sin(a) * d), M4.scale(k), M4.rotY(r() * TAU), M4.rotX(r() * TAU), M4.rotZ(r() * TAU), M4.trans(-p.c[0], -p.c[1], -p.c[2])) }); };
  const edge = a => { const t = (a / TAU + 0.5) * 64, b = ((Math.floor(t) % 64) + 64) % 64; return rho[b]; };
  const nBig = (large ? 6 : 3) + ((r() * 3) | 0), nMid = (large ? 44 : 22) + ((r() * 10) | 0), nGrit = large ? 150 : 70;
  for (let k = 0; k < nBig; k++) { const a = cl[k % nCl] + (r() - 0.5) * 0.9, s = (large ? 0.1 : 0.15) + r() * 0.1; await stone(a, edge(a) + s * (0.15 + r() * 0.5) + r() * 0.1, s); }
  for (let k = 0; k < nMid; k++) { const a = r() < 0.7 ? cl[(r() * nCl) | 0] + (r() - 0.5) * 1.3 : r() * TAU, s = 0.04 + r() * r() * 0.07; await stone(a, edge(a) + s * 0.3 + r() * r() * 0.32, s); }
  for (let k = 0; k < nGrit; k++) { const a = r() < 0.6 ? cl[(r() * nCl) | 0] + (r() - 0.5) * 1.6 : r() * TAU, s = 0.016 + r() * 0.022; await stone(a, edge(a) - 0.02 + r() * r() * 0.36, s); }
  return { draws, scree, fit, seed };
}
const lerp2 = (a, b, t) => a + (b - a) * t;

/* ---------- biome materials: regrade the scanned surface ---------- */
function meanLumById(G) { const s = new Float64Array(256), c = new Float64Array(256), n = G.w * G.h; for (let i = 0; i < n; i++) { const id = G.id[i]; if (id) { s[id] += lum(G.alb, i * 3); c[id]++; } } const o = new Float32Array(256); for (let k = 0; k < 256; k++) o[k] = c[k] ? s[k] / c[k] : 1; return o; }
function bump(G, E, k) { const { w, h, nrm } = G; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!G.id[i]) continue; const j = i * 3, dx = (E[i + 1] - E[i - 1]) * 0.5 * k, dy = (E[i + w] - E[i - w]) * 0.5 * k; let nx = nrm[j] - dx, ny = nrm[j + 1] - dy, nz = nrm[j + 2]; const m = Math.hypot(nx, ny, nz); nrm[j] = nx / m; nrm[j + 1] = ny / m; nrm[j + 2] = nz / m; } }
function gradeRock(G, biome, Rpx, seed, ox, oy) { // ox, oy: pixel position of the rock centre (so body and base renders agree)
  const { w, h, alb, nrm, hgt, rgh } = G, n = w * h, ml = meanLumById(G), E = new Float32Array(n);
  let hmax = 1; for (let i = 0; i < n; i++) if (G.id[i] && G.id[i] < 100 && hgt[i] > hmax) hmax = hgt[i];
  const hb = boxBlur(hgt, Rpx * 0.05, 2), hs2 = biome === 'frost' ? boxBlur(hgt, Rpx * 0.022, 2) : null;
  if (biome === 'ash') G.emi = new Float32Array(n * 3);
  if (biome === 'frost') G.sss = new Float32Array(n);
  const tA = [0.47, 0.40, 0.31], tB = [0.37, 0.275, 0.205], tC = [0.235, 0.20, 0.17], sx = Math.cos(seed) * 0.5, sy = Math.sin(seed) * 0.5;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, id = G.id[i]; if (!id) continue;
    const j = i * 3, u = (x - ox) / Rpx, v = (y - oy) / Rpx, Y = Math.max(1e-4, lum(alb, j)), d = clamp(Y / ml[id], 0.3, 2.4);
    const cr = Math.pow(alb[j] / Y, 0.18), cg = Math.pow(alb[j + 1] / Y, 0.18), cb = Math.pow(alb[j + 2] / Y, 0.18), up = nrm[j + 2], hz = hgt[i] / Rpx, cav = clamp((hb[i] - hgt[i]) / (Rpx * 0.03), -1, 1);
    const n1 = fb2(u * 2.1 + seed, v * 2.1, 4, seed | 0), n2 = fb2(u * 9 + 5, v * 9 - seed, 3, (seed | 0) + 7);
    if (biome === 'hive') { // layered sandstone: strata follow the height with a slight dip, darker seams, moss in the sheltered hollows
      const s = hz * 9 + (u * sx + v * sy) * 3 + n1 * 1.6, b1 = vn2(s, seed, 11), b2 = vn2(s * 3.1, seed + 9, 12), seam = smooth(0.42, 0.5, Math.abs((s * 1.3) % 1 - 0.5));
      let c = [0, 0, 0]; const t = clamp(b1 * 1.5 - 0.25, 0, 1), dk = (1 - seam) * 0.38 * (1 - up * 0.7) + (b2 < 0.3 ? 0.12 : 0);
      for (let k = 0; k < 3; k++) c[k] = (tA[k] * (1 - t) + tB[k] * t) * (1 - dk) + tC[k] * dk;
      const g = Math.pow(d, 0.85);
      let r = c[0] * g * cr, gg = c[1] * g * cg, b = c[2] * g * cb;
      E[i] = -(1 - seam) * Rpx * 0.012 * (1 - up * 0.6); // seams are recessed on the flanks
      const lee = clamp(0.5 - (nrm[j] * LIGHT[0] + nrm[j + 1] * LIGHT[1]) * 0.9, 0, 1);
      let moss = smooth(0.5, 0.66, n1 * 0.75 + cav * 0.3 + lee * 0.22 + (1 - Math.min(1, hz * 2.2)) * 0.12) * smooth(0.35, 0.7, up);
      moss *= 0.86; const mv = 0.55 + n2 * 0.9; r = r * (1 - moss) + 0.075 * mv * moss; gg = gg * (1 - moss) + 0.105 * mv * moss; b = b * (1 - moss) + 0.038 * mv * moss;
      E[i] += moss * Rpx * 0.008 * n2; rgh[i] = rgh[i] * (1 - moss) + moss;
      const lich = smooth(0.74, 0.8, fb2(u * 6 - 3, v * 6 + seed, 3, (seed | 0) + 21)) * smooth(0.6, 0.9, up) * (1 - moss) * 0.55; // pale crust lichen on sunlit tops
      r = r * (1 - lich) + 0.50 * lich; gg = gg * (1 - lich) + 0.49 * lich; b = b * (1 - lich) + 0.37 * lich;
      const dust = smooth(0.16, 0.0, hz) * 0.5; r = r * (1 - dust) + 0.30 * dust * g; gg = gg * (1 - dust) + 0.17 * dust * g; b = b * (1 - dust) + 0.11 * dust * g; // soil at the foot
      alb[j] = r; alb[j + 1] = gg; alb[j + 2] = b;
    } else if (biome === 'ash') { // basalt with glassy obsidian faces, pale ash settled on top, deep fissures
      const vo = vor2(u * 3.2 + n1 * 0.8, v * 3.2 - n1 * 0.8, (seed | 0) + 3), obs = vo[2] > 0.62 ? smooth(0.02, 0.1, vo[1] - vo[0]) * smooth(0.9, 0.5, up) : 0;
      const g = Math.min(1.7, Math.pow(d, 1.35)) * (0.78 + n2 * 0.5) * (hash2(x >> 1, y >> 1, 3) > 0.86 ? 1.3 : 1), rust = smooth(0.55, 0.75, n1) * 0.5;
      let r = (0.07 + rust * 0.032) * g * cr, gg = (0.068 + rust * 0.011) * g * cg, b = 0.076 * g * cb;
      r = r * (1 - obs * 0.8); gg = gg * (1 - obs * 0.8); b = b * (1 - obs * 0.72); rgh[i] = clamp(rgh[i] * 0.75 - obs * 0.5, 0.1, 1);
      const ashd = smooth(0.72, 0.95, up + (n2 - 0.5) * 0.3) * smooth(0.25, 0.65, n1 * 0.6 + hz * 0.5 + 0.15) * 0.5 * (1 - obs);
      r = r * (1 - ashd) + 0.24 * ashd; gg = gg * (1 - ashd) + 0.232 * ashd; b = b * (1 - ashd) + 0.23 * ashd; rgh[i] = rgh[i] * (1 - ashd) + ashd;
      if (id < 100) { // fissures: a warped cell network, open only where the low-frequency gate says so
        const fv = vor2(u * 1.9 + fb2(u * 3, v * 3, 2, 5) * 0.9 + seed * 0.37, v * 1.9 + fb2(u * 3 + 9, v * 3, 2, 6) * 0.9, (seed | 0) + 41), e = fv[1] - fv[0];
        const gate = smooth(0.46, 0.66, fb2(u * 1.3 + 4 + seed, v * 1.3 - 2, 3, (seed | 0) + 13)) * smooth(0.04, 0.12, hz), wd = (0.011 + 0.02 * gate) * (0.6 + 0.8 * fb2(u * 5, v * 5, 2, 77));
        const crack = (1 - smooth(wd * 0.35, wd, e)), dark = (1 - smooth(wd * 0.8, wd * 3.6, e)) * 0.8;
        r *= 1 - dark; gg *= 1 - dark; b *= 1 - dark; E[i] -= crack * Rpx * 0.035; if (crack > 0.3) rgh[i] = 0.9;
        const hot = gate * gate * smooth(0.25, 0.7, fb2(u * 2.6 - seed, v * 2.6 + 3, 2, (seed | 0) + 51)), heat = (1 - smooth(0, wd * 0.7, e)) * hot, core = (1 - smooth(0, wd * 0.22, e)) * hot;
        const fl = 0.55 + 0.45 * fb2(u * 4 + 11, v * 4, 2, 91); G.emi[j] = (heat * 1.0 + core * 0.8) * fl; G.emi[j + 1] = (heat * 0.2 + core * 0.5) * fl; G.emi[j + 2] = (heat * 0.015 + core * 0.12) * fl;
      }
      alb[j] = r; alb[j + 1] = gg; alb[j + 2] = b;
    } else { // granite: speckled grey, snow loaded on everything that faces up, ice glaze on the shaded flanks
      const g = Math.pow(d, 0.9), fl = hash2(x >> 1, y >> 1, seed | 0), sp = fl > 0.9 ? 1.35 : fl < 0.12 ? 0.6 : 1, wa = 0.9 + n1 * 0.25;
      let r = 0.27 * g * sp * wa * (0.6 + 0.4 * cr), gg = 0.278 * g * sp * wa, b = 0.30 * g * sp * wa * (0.6 + 0.4 * cb);
      const lee = clamp(0.5 - (nrm[j] * LIGHT[0] + nrm[j + 1] * LIGHT[1]) * 0.9, 0, 1), ice = smooth(0.55, 0.2, up) * smooth(0.45, 0.8, lee + n1 * 0.4) * 0.6;
      r *= 1 - ice * 0.25; b *= 1 + ice * 0.12; rgh[i] = clamp(rgh[i] - ice * 0.6, 0.12, 1);
      const ups = (() => { if (x < 1 || y < 1 || x > w - 2 || y > h - 2) return up; const ax = (hs2[i + 1] - hs2[i - 1]) * 0.5, ay = (hs2[i + w] - hs2[i - w]) * 0.5; return 1 / Math.hypot(ax, ay, 1); })();
      const sn = smooth(0.78, 0.93, up * 0.3 + ups * 0.7 + (n1 - 0.5) * 0.62 + (n2 - 0.5) * 0.16 + (hz / (hmax / Rpx) - 0.5) * 0.22 + cav * 0.12 + (id >= 100 ? 0.12 : 0));
      const sv = 0.86 + n2 * 0.2; r = r * (1 - sn) + 0.44 * sv * sn; gg = gg * (1 - sn) + 0.485 * sv * sn; b = b * (1 - sn) + 0.55 * sv * sn; rgh[i] = rgh[i] * (1 - sn) + 0.62 * sn;
      G.sss[i] = sn; E[i] = sn * Rpx * (0.016 * (0.6 + n1 * 0.8) + 0.03 * fb2(u * 3.3 + v * 1.5, v * 4.2 - u, 3, 61));
      alb[j] = r; alb[j + 1] = gg; alb[j + 2] = b;
    }
  }
  // the relief edits change shading through the normals (and the height field, for shadows and AO)
  if (biome === 'frost') { const Es = boxBlur(E, Rpx * 0.012, 2), hs = boxBlur(hgt, Rpx * 0.018, 2); for (let i = 0; i < n; i++) if (G.id[i]) hgt[i] += Es[i]; normalsFromHeight(G, i => G.sss[i] * 0.8, hs); bump(G, Es, 1); }
  else { const Es = boxBlur(E, 1, 1); bump(G, Es, biome === 'ash' ? 1.2 : 1); for (let i = 0; i < n; i++) if (G.id[i]) hgt[i] += Es[i]; }
}
/* frost only, base layer: wind-packed snow banked against the foot (thicker on the lee side), as extra height-field geometry */
function snowBank(G, Rpx, seed, ox, oy) {
  const { w, h, hgt } = G, n = w * h, mask = new Uint8Array(n); for (let i = 0; i < n; i++) mask[i] = G.id[i] && G.id[i] < 100 ? 1 : 0;
  const df = distField(mask, w, h, Rpx * 0.6), add = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (mask[i]) continue; const u = (x - ox) / Rpx, v = (y - oy) / Rpx, a = Math.atan2(v, u), nz = fb2(u * 2.4 + seed, v * 2.4, 3, (seed | 0) + 5), lee = (0.35 + 0.65 * Math.max(0, Math.cos(a - 0.75 - seed))) * smooth(0.34, 0.6, fb2(Math.cos(a) * 1.1 + seed, Math.sin(a) * 1.1, 2, (seed | 0) + 8));
    const reach = Rpx * (0.02 + 0.22 * lee) * (0.5 + nz), t = 1 - df[i] / reach; if (t <= 0) continue; add[i] = Rpx * 0.075 * (0.25 + 0.75 * lee) * t * t * (3 - 2 * t) * (0.6 + nz * 0.7); }
  const sm = boxBlur(add, Rpx * 0.012, 2); G.fade = new Float32Array(n).fill(1);
  for (let i = 0; i < n; i++) { if (mask[i] || sm[i] < 0.15) continue; const hNew = sm[i]; if (G.id[i] && hgt[i] > hNew) continue; // scree stones poke through
    const j = i * 3; G.id[i] = 250; hgt[i] = hNew; G.alb[j] = 0.44; G.alb[j + 1] = 0.485; G.alb[j + 2] = 0.55; G.rgh[i] = 0.62; G.ao[i] = 1; G.sss[i] = 1; G.nrm[j] = 0; G.nrm[j + 1] = 0; G.nrm[j + 2] = 1; G.fade[i] = 0.85 * smooth(0.15, Rpx * 0.04, hNew); }
  normalsFromHeight(G, i => G.id[i] === 250 ? 1 : 0);
}

/* ---------- one cell: body + base (+ glow) ---------- */
async function bakeShape(biome, cls, idx, o) {
  const L = RK[cls === 'l' ? 'large' : 'small'], C = L.cell, SS = o.ss, look = LOOK[biome], seed = 1000 + idx * 37 + (cls === 'l' ? 500 : 0) + { hive: 0, ash: 7000, frost: 14000 }[biome];
  const sh = await buildShape(biome, cls, idx, seed), all = sh.draws.concat(sh.scree), lightOpt = { kd: 1.75, ka: 0.42, key: [1, 0.95, 0.86], bounce: look.bounce, kb: look.kb, spec: biome === 'ash' ? 2.2 : biome === 'frost' ? 1.3 : 0.7 };
  // body: the rock alone decides its pixels (scree is left to the base layer) but everything is in the scene for shading
  const bs = C * SS, bh = 0.5 / RK.FRAC, B = gbuffer(bs, { cx: 0, cy: 0, half: bh, zmax: 3 }, all), Rb = bs * RK.FRAC;
  gradeRock(B, biome, Rb, seed, bs / 2, bs / 2); lightMaps(B, { aoR: [2, 5, 12, 28, 64].map(v => v * bs / 1024) }); const emiB = B.emi; B.emi = null; lightG(B, lightOpt); B.emi = emiB; // the glow is a separate layer: only rocks flagged rk.crack are lit from inside
  const body = resolveG(B, SS, { keep: i => B.id[i] < 100 });
  const glow = biome === 'ash' ? emiResolve(B, SS, 1.15, i => B.id[i] < 100) : null;
  // base: wider view, lower density; ground shadow + AO as black alpha under the stones
  const be = RK.BASE_EXT / 2, G2 = gbuffer(bs, { cx: RK.BASE_OFF, cy: RK.BASE_OFF, half: be, zmax: 3 }, all), R2 = bs / RK.BASE_EXT, ox = bs / 2 - RK.BASE_OFF * R2, oy = ox;
  gradeRock(G2, biome, R2, seed, ox, oy); G2.emi = null; if (biome === 'frost') snowBank(G2, R2, seed, ox, oy);
  lightMaps(G2, { groundRise: RK.GROUND_RISE, shSoft: 0.2, aoR: [2, 5, 12, 28, 64, 120].map(v => v * bs / 1024 * RK.FRAC * 2 / (RK.BASE_EXT / 1.0) * 1.7) }); lightG(G2, lightOpt);
  const under = new Float32Array(bs * bs), kS = biome === 'frost' ? 0.5 : 0.62;
  for (let y = 0; y < bs; y++) for (let x = 0; x < bs; x++) { const i = y * bs + x; if (G2.id[i]) continue; const ed = Math.min(x, y, bs - 1 - x, bs - 1 - y) / (bs * 0.04);
    under[i] = (1 - (1 - kS * (1 - G2.sh[i])) * (1 - 0.7 * Math.pow(1 - G2.occ[i], 1.25))) * Math.min(1, ed); }
  { const ub = boxBlur(under, bs * 0.004, 2); for (let i = 0; i < bs * bs; i++) under[i] = ub[i]; }
  const base = resolveG(G2, SS, { under, fadeMap: G2.fade });
  console.log(biome, cls, idx, JSON.stringify(sh.fit));
  return { body, base, glow, fit: sh.fit };
}
window.bake = async (o) => {
  o.ss = +(o.ss || 2);
  const biomes = !o.biome || o.biome === 'all' ? ['hive', 'ash', 'frost'] : o.biome.split(','), classes = o.only ? o.only.split(',') : ['s', 'l'], fits = {};
  for (const b of biomes) for (const cls of classes) {
    const L = RK[cls === 'l' ? 'large' : 'small'], C = L.cell, n = L.cols * L.rows, sfx = cls === 'l' ? '-l' : '';
    const one = o.shape != null ? [+o.shape] : [...Array(n).keys()];
    const cb = canvas(L.cols * C, L.rows * C), cs = canvas(L.cols * C, L.rows * C), cg = b === 'ash' ? canvas(L.cols * C / 2, L.rows * C / 2) : null;
    if (cg) { cg.getContext('2d').fillStyle = '#000'; cg.getContext('2d').fillRect(0, 0, cg.width, cg.height); }
    for (const k of one) { const r = await bakeShape(b, cls, k, o), x = (k % L.cols) * C, y = ((k / L.cols) | 0) * C;
      putCell(cb.getContext('2d'), r.body, x, y); putCell(cs.getContext('2d'), r.base, x, y); if (cg) putCell(cg.getContext('2d'), r.glow, x / 2, y / 2); (fits[b + sfx] = fits[b + sfx] || []).push(r.fit); }
    if (o.shape != null || o.sheet) { // preview on a ground-coloured card: base, then body (each rock with its whole base cell)
      const S = Math.ceil(C * RK.FRAC * RK.BASE_EXT), cols = o.shape != null ? 1 : L.cols, rows = o.shape != null ? 1 : L.rows, pv = canvas(cols * S, rows * S), g = pv.getContext('2d'); g.fillStyle = { hive: '#4a3a30', ash: '#2e2c2e', frost: '#9aa6b4' }[b]; g.fillRect(0, 0, pv.width, pv.height);
      for (const k of one) { const x = (k % L.cols) * C, y = ((k / L.cols) | 0) * C, px = o.shape != null ? 0 : (k % L.cols) * S, py = o.shape != null ? 0 : ((k / L.cols) | 0) * S, bx = px + S / 2 - RK.BASE_OFF * C * RK.FRAC - C / 2, by = py + S / 2 - RK.BASE_OFF * C * RK.FRAC - C / 2;
        g.drawImage(cs, x, y, C, C, px, py, S, S); if (!o.nobody) g.drawImage(cb, x, y, C, C, bx, by, C, C); if (cg) { g.globalCompositeOperation = 'lighter'; g.drawImage(cg, x / 2, y / 2, C / 2, C / 2, bx, by, C, C); g.globalCompositeOperation = 'source-over'; }
        if (o.ring) { g.strokeStyle = 'rgba(0,255,255,.6)'; g.lineWidth = 1; g.beginPath(); g.arc(bx + C / 2, by + C / 2, C * RK.FRAC * 0.95, 0, TAU); g.stroke(); } }
      await saveCanvas('_rocks-' + b + sfx + (o.shape != null ? '-' + o.shape : '') + '.png', pv);
      if (o.shape != null) continue;
    }
    await saveCanvas('rocks-' + b + sfx + '.webp', cb, 0.9); await saveCanvas('rocks-' + b + (cls === 'l' ? '-lbase' : '-base') + '.webp', cs, 0.86);
    if (cg) await saveCanvas('rocksglow-ash' + sfx + '.webp', cg, 0.86);
  }
  if (o.shape == null && !o.only && biomes.length === 3) await saveFile('rocks.json', { frac: RK.FRAC, small: RK.small, large: RK.large, baseExt: RK.BASE_EXT, baseOff: RK.BASE_OFF, fits });
  else console.log(JSON.stringify(fits));
};
