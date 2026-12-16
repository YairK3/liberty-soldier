/* Nest baker (AAA pass). Run: node tools/bake/scenery.mjs nests [biome=hive|ash|frost|all] [only=hole,floor,sac] [sheet=1] [ss=2]
   No models needed: everything is a synthesised height field (resin collars, burrow throats, tendrils, crust) lit by scenery-lib.js
   with the same sun, height-field shadows and horizon AO as the rocks. Output in assets/painted/:
     nest-<b>.webp      3 live burrow mouths + 3 collapsed ones, 3x2 cells of 512 px. Hole radius h.r = HOLE_FRAC of the cell.
     nestglow.webp      what glows down the three live throats (RGB on black, half size; added live and into the glow map)
     nestweb-<b>.webp   the nest floor, 2048 px = FLOOR_EXT creep radii: thick half-buried tendrils with shadow, resin crust, pustules
     nestwebglow.webp   the few glowing pores of the floor (RGB on black, 1024)
     sac.webp           one spore sac in its resin cup, 256 px (sac radius 0.4 of the cell)
     nests.json         the layout js/07l-scenery.js mirrors (SCN.nest)
   Same seeds for every biome: only the materials differ, so the glow files are shared. */
const NS = { cell: 512, cols: 3, HOLE_FRAC: 0.225, floor: 2048, FLOOR_EXT: 2.3, sac: 256 };
const MAT = { // linear albedo
  hive:  { resin: [0.034, 0.019, 0.009], pale: [0.095, 0.058, 0.024], flesh: [0.075, 0.022, 0.016], crust: [0.03, 0.018, 0.011], bounce: [0.5, 0.33, 0.24], dust: [0.11, 0.06, 0.04], frost: 0 },
  ash:   { resin: [0.02, 0.015, 0.021], pale: [0.085, 0.062, 0.08], flesh: [0.065, 0.018, 0.024], crust: [0.013, 0.011, 0.015], bounce: [0.22, 0.2, 0.22], dust: [0.04, 0.038, 0.04], frost: 0 },
  frost: { resin: [0.028, 0.023, 0.021], pale: [0.08, 0.072, 0.068], flesh: [0.065, 0.022, 0.022], crust: [0.024, 0.024, 0.028], bounce: [0.55, 0.65, 0.85], dust: [0.44, 0.485, 0.55], frost: 1 },
};
const GLOWC = [0.55, 1.0, 0.22]; // bioluminescence: yellow-green, kept small and deep
const wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/* a G-buffer filled from a function f(u, v, out) (u, v in scene units, y down); out = { h, c, rgh, a, emi, sss } */
function fieldG(size, half, f) {
  const n = size * size, ppu = size / (half * 2), G = { w: size, h: size, ppu, alb: new Float32Array(n * 3), nrm: new Float32Array(n * 3), hgt: new Float32Array(n), rgh: new Float32Array(n).fill(1), ao: new Float32Array(n).fill(1), id: new Uint8Array(n), fade: new Float32Array(n), emi: new Float32Array(n * 3), sss: new Float32Array(n) };
  const o = { h: 0, c: [0, 0, 0], rgh: 0.6, a: 0, emi: 0, sss: 0 };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, j = i * 3; o.a = 0; o.h = 0; o.emi = 0; o.sss = 0; o.rgh = 0.6;
    f((x + 0.5) / ppu - half, (y + 0.5) / ppu - half, o); G.hgt[i] = o.h * ppu; G.nrm[j + 2] = 1;
    if (o.a > 0.004) { G.id[i] = 1; G.fade[i] = Math.min(1, o.a); G.alb[j] = o.c[0]; G.alb[j + 1] = o.c[1]; G.alb[j + 2] = o.c[2]; G.rgh[i] = o.rgh; G.sss[i] = o.sss; G.emi[j] = GLOWC[0] * o.emi; G.emi[j + 1] = GLOWC[1] * o.emi; G.emi[j + 2] = GLOWC[2] * o.emi; } }
  normalsFromHeight(G, () => 1);
  return G;
}
function finish(G, ss, look, o = {}) { // light, ground shadow as black alpha, resolve. Returns { body, glow }
  const n = G.w * G.h, emi = G.emi; G.emi = null;
  lightMaps(G, { groundRise: o.rise || 0.5, shSoft: 0.16, aoR: (o.aoR || [2, 5, 12, 28, 60]).map(v => v * G.w / 1024) });
  lightG(G, { kd: 1.7, ka: 0.42, key: [1, 0.95, 0.86], bounce: look.bounce, kb: 0.24, spec: o.spec ?? 2.4 });
  if (o.selfGlow) for (let i = 0; i < n * 3; i++) G.rgb[i] += emi[i] * o.selfGlow;
  const under = new Float32Array(n), kS = o.kS ?? 0.6;
  for (let i = 0; i < n; i++) { const x = i % G.w, y = (i / G.w) | 0, ed = Math.min(x, y, G.w - 1 - x, G.h - 1 - y) / (G.w * 0.05); under[i] = (1 - (1 - kS * (1 - G.sh[i])) * (1 - 0.65 * Math.pow(1 - G.occ[i], 1.2))) * Math.min(1, ed); }
  const ub = boxBlur(under, G.w * 0.003, 2), body = resolveG(G, ss, { under: ub, fadeMap: G.fade });
  G.emi = emi; const glow = o.glow ? emiResolve(G, ss, o.glow) : null;
  return { body, glow };
}

/* ---------- burrow mouths ---------- */
function holeField(biome, v, dead) {
  const M = MAT[biome], seed = 300 + v * 41, r = rng(seed);
  const nR = 5 + ((r() * 3) | 0), roots = []; for (let k = 0; k < nR; k++) roots.push({ a: (k + r() * 0.7) / nR * TAU, w: 0.24 + r() * 0.16, len: 1.0 + r() * 0.25, m1: (r() - 0.5) * 0.45, m2: r() * TAU, f: 2 + r() * 2 });
  const strands = []; if (0) for (let k = 0, m = 2 + (v % 2); k < m; k++) { const a = r() * TAU, off = (r() - 0.5) * 0.75; strands.push({ nx: Math.cos(a), ny: Math.sin(a), off, w: 0.022 + r() * 0.02 }); }
  const Hc = dead ? 0.34 : 0.62, t0 = 0.74;
  return (u, vv, o) => {
    const rr = Math.hypot(u, vv), a = Math.atan2(vv, u), ca = Math.cos(a), sa = Math.sin(a);
    const lob = fb2(ca * 1.6 + seed, sa * 1.6, 3, seed) - 0.5, lob2 = fb2(ca * 4 + 9, sa * 4 + seed, 2, seed + 5) - 0.5;
    const rw = rr * (1 - lob * 0.3 - lob2 * 0.1), foot = 1.72 + lob * 0.5, rc = 1.04;
    const n1 = fb2(u * 2.2 + seed, vv * 2.2, 4, seed + 1), n2 = fb2(u * 8, vv * 8 + seed, 3, seed + 2);
    // collar: a swollen ring of stacked secretion; ropes run down its outer slope; chunks are missing on a collapsed one
    let gate = 1; if (dead) gate = 0.35 + 0.65 * smooth(0.36, 0.58, fb2(ca * 2.2 + seed * 0.3, sa * 2.2, 3, seed + 31));
    let h = 0, wall = 0, mat = 0; // mat: 0 resin, 1 flesh (inner wall), 2 rubble
    if (rw >= rc) { const t = clamp((rw - rc) / (foot - rc), 0, 1); h = Hc * gate * Math.pow(1 - t, 1.55) * (1 + 0.12 * (n1 - 0.5));
      const rope = Math.pow(Math.abs(Math.sin(a * (7 + v) + n1 * 5 + rr * 1.2)), 0.6); h *= 0.8 + 0.2 * rope; h += 0.045 * Hc * Math.sin(rw * 17 + n1 * 9) * (1 - t) * (1 - t); // terraces of layered resin
    } else { const t = clamp((rc - rw) / (rc - t0 * 0.3), 0, 1); wall = t; const depth = dead ? 0.5 : 2.1;
      h = Hc * gate * (1 - 0.1 * t) - depth * smooth(0.1, 0.9, t) + 0.03 * Math.sin(rw * 46 + n1 * 4) * smooth(0.15, 0.4, t) + 0.035 * Math.abs(Math.sin(a * 9 + rw * 6)) * t; mat = smooth(0.12, 0.4, t);
      if (dead) { const rub = vor2(u * 2.3 + seed, vv * 2.3, seed + 3), lump = smooth(0.42, 0.05, rub[0]) * 0.16 + n2 * 0.08; const fill = 0.02 + lump + 0.12 * n1 - 0.1 * (rw / rc); if (fill > h) { h = fill; mat = 2; } } }
    // tendrils leaving the collar
    let rootH = 0;
    for (const q of roots) { const s = (rr - 0.95) / q.len; if (s < 0 || s > 1) continue; const da = wrapA(a - q.a - q.m1 * s - 0.07 * Math.sin(s * q.f * 2 + q.m2)), d = Math.abs(da) * rr, w = q.w * Math.pow(1 - s, 0.6) * (dead ? 0.7 : 1) * (0.9 + 0.2 * n1); if (d < w) { const hh = Math.sqrt(1 - (d / w) * (d / w)) * w * 0.6 * Math.min(1, (1 - s) * 3) + 0.004; if (hh > rootH) rootH = hh; } }
    let c, rgh, isRoot = 0; if (rootH > h && rw > rc * 0.98) { h = rootH; isRoot = 1; }
    const body = rw < rc ? 1 : smooth(0.0, 0.028, h);
    if (body <= 0.004) { o.a = 0; return; }
    const wet = 0.5 + 0.5 * n1;
    if (mat >= 2) { const g = 0.6 + n2 * 0.8; c = [M.dust[0] * g * 0.3, M.dust[1] * g * 0.3, M.dust[2] * g * 0.3]; rgh = 0.9; }
    else { c = mix3(M.resin, M.pale, clamp((isRoot ? 0.25 : 0.1) + (n2 - 0.5) * 0.5 + smooth(0.3, 0.85, h / Hc) * 0.6, 0, 1)); c = mix3(c, M.flesh, mat * 0.7); rgh = isRoot ? 0.42 : mix(0.5, 0.2, mat) - wet * 0.14;
      const k = 0.75 + 0.5 * n1; c = [c[0] * k, c[1] * k, c[2] * k];
      const deep = smooth(0.2, 1, wall); c = [c[0] * (1 - deep * 0.9), c[1] * (1 - deep * 0.93), c[2] * (1 - deep * 0.93)]; }
    if (dead) { const soot = 0.55 + 0.35 * smooth(0.3, 0.7, n1); c = [c[0] * (1 - soot) + 0.018 * soot, c[1] * (1 - soot) + 0.017 * soot, c[2] * (1 - soot) + 0.018 * soot]; rgh = Math.max(rgh, 0.75); }
    const dust = smooth(0.07, 0.0, h) * (rw > rc ? 0.55 : 0) + (M.frost && rw > rc ? smooth(0.5, 0.75, n1 + (isRoot ? 0.1 : 0)) * 0.7 : 0); // the foot takes the ground's colour; frost dusts the tops
    if (dust > 0) { const d = Math.min(1, dust); c = mix3(c, M.dust, d); rgh = mix(rgh, 0.8, d); o.sss = M.frost ? d : 0; }
    // mucus strands stretched across a live mouth (they cast shadows down the throat)
    for (const s of strands) { const d = Math.abs(u * s.nx + vv * s.ny - s.off), along = Math.abs(-u * s.ny + vv * s.nx); if (d < s.w && rw < rc * 1.02) { const sag = 0.16 * (1 - Math.min(1, along / 0.9) ** 2), top = Hc * 0.9 - sag + Math.sqrt(1 - (d / s.w) ** 2) * s.w; if (top > h) { h = top; c = mix3(M.pale, [0.5, 0.46, 0.3], 0.5); rgh = 0.16; mat = 0; wall = 0; } } }
    o.h = h; o.c = c; o.rgh = clamp(rgh, 0.08, 1); o.a = body;
    if (!dead) { const core = smooth(0.21, 0.0, rw / t0), rim = smooth(0.5, 0.95, wall) * 0.03 * (0.5 + n2); o.emi = core * core * 1.2 + rim; }
  };
}
/* ---------- nest floor ---------- */
function floorMaps(size, half) { // tendril height (px) stamped from meandering, branching centre lines; same for every biome
  const n = size * size, T = new Float32Array(n), ppu = size / (half * 2), r = rng(977), pores = [];
  const stamp = (x, y, w) => { const R = w * ppu, cx = (x + half) * ppu, cy = (y + half) * ppu, x0 = Math.max(0, Math.floor(cx - R)), x1 = Math.min(size - 1, Math.ceil(cx + R)), y0 = Math.max(0, Math.floor(cy - R)), y1 = Math.min(size - 1, Math.ceil(cy + R));
    for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) { const d2 = (px + 0.5 - cx) ** 2 + (py + 0.5 - cy) ** 2; if (d2 < R * R) { const hh = Math.sqrt(R * R - d2) * 0.8; const i = py * size + px; if (hh > T[i]) T[i] = hh; } } };
  const run = (x, y, a, w, len, depth) => { const step = 0.5 / ppu, ph = r() * TAU, f1 = 3 + r() * 4, bend = (r() - 0.5) * 1.2, total = len; let s = 0, nextB = len * (0.22 + r() * 0.2);
    while (s < total) { const t = s / total, ww = w * Math.pow(1 - t, 0.7) * (0.35 + 0.65 * smooth(0, 0.1, t)) * (1 + 0.1 * Math.sin(s * 38 + ph) + 0.07 * Math.sin(s * 97 + ph * 2)) + 0.003; stamp(x, y, ww);
      a += (Math.sin(s * f1 + ph) * (1.6 + depth * 1.6) + Math.sin(s * f1 * 2.7 + ph * 3) * 1.4 + bend) * step; x += Math.cos(a) * step; y += Math.sin(a) * step; s += step;
      if (depth < 3 && s > nextB) { nextB += len * (0.13 + r() * 0.2); const sg = r() < 0.5 ? -1 : 1; run(x, y, a + sg * (0.45 + r() * 0.5), ww * (0.5 + r() * 0.2), (total - s) * (0.55 + r() * 0.45) + 0.03, depth + 1); if (depth === 0 && r() < 0.5) pores.push([x, y, 0.012 + r() * 0.01]); }
      if (Math.hypot(x, y) > half * 0.97) break; } };
  const N = 10; for (let k = 0; k < N; k++) { const a = (k + r() * 0.8) / N * TAU, r0 = 0.1 + r() * 0.2; run(Math.cos(a + 0.4) * r0, Math.sin(a + 0.4) * r0, a + (r() - 0.5) * 0.5, 0.027 + r() * 0.016, 0.66 + r() * 0.36, 0); }
  for (let k = 0; k < 7; k++) { const a = r() * TAU, r0 = 0.15 + r() * 0.25; run(Math.cos(a) * r0, Math.sin(a) * r0, a + 1.2 + r(), 0.018 + r() * 0.012, 0.3 + r() * 0.2, 1); } // short cross roots that knit the centre together
  const mask = new Uint8Array(n); for (let i = 0; i < n; i++) mask[i] = T[i] > 0 ? 1 : 0;
  return { T, near: distField(mask, size, size, ppu * 0.2), ppu, pores };
}
function floorField(biome, FM, half) {
  const M = MAT[biome], size = Math.round(FM.ppu * half * 2), ppu = FM.ppu;
  return (u, v, o) => {
    const x = Math.min(size - 1, ((u + half) * ppu) | 0), y = Math.min(size - 1, ((v + half) * ppu) | 0), i = y * size + x, rr = Math.hypot(u, v);
    const th = FM.T[i] / ppu, nd = FM.near[i] / ppu, n1 = fb2(u * 5 + 3, v * 5, 4, 71), n2 = fb2(u * 22, v * 22 + 7, 3, 72), n0 = fb2(u * 1.8 + 11, v * 1.8, 3, 73);
    const edge = smooth(1.08, 0.8, rr + (n0 - 0.5) * 0.3);
    if (th > 0) { const k = 0.7 + 0.6 * n1, top = smooth(0, 0.03, th), c = mix3(M.resin, M.pale, clamp(0.12 + top * 0.3 + (n2 - 0.5) * 0.5, 0, 1)); const wr = fb2(u * 60 + 5, v * 60, 3, 81); o.h = th * (1 + 0.22 * (wr - 0.5) + 0.12 * (n2 - 0.5)) + 0.004; const kk = k * (0.72 + 0.56 * wr); o.c = [c[0] * kk, c[1] * kk, c[2] * kk]; o.rgh = 0.3 + 0.25 * wr; o.a = edge > 0.02 ? 1 : 0;
      if (M.frost) { const f = smooth(0.52, 0.72, n1 + top * 0.15) * 0.75; o.c = mix3(o.c, M.dust, f); o.rgh = mix(o.rgh, 0.7, f); o.sss = f; } return; }
    // crust: cracked plates of dried secretion, thick in the middle and hugging the tendrils further out
    const hug = smooth(0.11, 0.0, nd), dens = smooth(0.8, 0.25, rr) + hug * 0.8 * smooth(1.05, 0.55, rr), g = smooth(0.56, 0.36, n0 * 0.55 + n1 * 0.45 + (1 - Math.min(1, dens)) * 0.6);
    let a = g * edge * 0.94; if (a <= 0.004) { o.a = 0; return; }
    const vo = vor2(u * 13 + n1 * 1.2, v * 13 - n1 * 1.2, 75), seam = smooth(0.0, 0.07, vo[1] - vo[0]), pl = 0.5 + vo[2] * 0.5;
    let h = (0.004 + 0.011 * seam * pl) * g + hug * 0.012, c = [M.crust[0] * (0.7 + 0.6 * pl) * (0.45 + 0.55 * seam), M.crust[1] * (0.7 + 0.6 * pl) * (0.45 + 0.55 * seam), M.crust[2] * (0.7 + 0.6 * pl) * (0.45 + 0.55 * seam)], rgh = 0.3 + 0.3 * n2, emi = 0;
    // pustule clusters beside the tendrils
    const pg = smooth(0.6, 0.72, fb2(u * 5.2 + 31, v * 5.2, 3, 77)) * smooth(0.09, 0.02, nd) * smooth(0.95, 0.6, rr);
    if (pg > 0) { const pv = vor2(u * 46, v * 46, 79), R = 0.34 + pv[2] * 0.14; if (pv[0] < R) { const b = Math.sqrt(1 - (pv[0] / R) ** 2) * R / 46 * 0.9 * pg; h += b; c = mix3(c, mix3(M.pale, [0.2, 0.15, 0.05], 0.5), 0.85 * pg); rgh = 0.14; a = Math.max(a, pg); if (pv[2] > 0.86) emi = smooth(R * 0.7, 0, pv[0]) * pg * 0.7; } }
    if (M.frost) { const f = smooth(0.55, 0.75, n1) * 0.6; c = mix3(c, M.dust, f); rgh = mix(rgh, 0.7, f); o.sss = f; }
    o.h = h; o.c = c; o.rgh = rgh; o.a = a; o.emi = emi;
  };
}
/* ---------- spore sac ---------- */
function sacField(u, v, o) {
  const rr = Math.hypot(u, v), a = Math.atan2(v, u), n1 = fb2(u * 3 + 5, v * 3, 3, 91), R = 0.78 * (1 + 0.05 * Math.sin(a * 3 + 1));
  const cup = 1.12 + 0.12 * Math.sin(a * 5 + 2) + (n1 - 0.5) * 0.2;
  if (rr < R) { const z = Math.sqrt(1 - (rr / R) ** 2), vein = smooth(0.05, 0.0, Math.abs(Math.sin(a * 4 + rr * 3 + n1 * 3)) * rr) * 0.35, emb = smooth(0.5, 0.15, Math.hypot(u + 0.06, v - 0.04) / R);
    o.h = 0.16 + z * R * 0.9; const k = 1 - vein; o.c = [0.34 * k * (1 - emb * 0.75), 0.36 * k * (1 - emb * 0.6), 0.10 * k * (1 - emb * 0.6)]; o.rgh = 0.1; o.a = 1; o.emi = (0.1 + 0.32 * smooth(1, 0.3, rr / R)) * (1 - emb * 0.8) * (1 - vein); return; }
  if (rr < cup) { const t = (rr - R) / (cup - R); o.h = 0.3 * Math.pow(1 - t, 1.3) * (0.8 + 0.2 * Math.abs(Math.sin(a * 6 + n1 * 4))); const k = 0.7 + 0.6 * n1; o.c = [0.16 * k, 0.1 * k, 0.05 * k]; o.rgh = 0.4; o.a = smooth(0, 0.06, o.h); return; }
  o.a = 0;
}

window.bake = async (o) => {
  const SS = +(o.ss || 2), biomes = !o.biome || o.biome === 'all' ? ['hive', 'ash', 'frost'] : o.biome.split(','), only = (o.only || 'hole,floor,sac').split(',');
  const BG = { hive: '#4a3a30', ash: '#2e2c2e', frost: '#9aa6b4' };
  if (only.includes('hole')) { let gl = null;
    for (const b of biomes) { const C = NS.cell, at = canvas(C * 3, C * 2), half = 0.5 / NS.HOLE_FRAC;
      if (!gl) { gl = canvas(C * 3 / 2, C / 2); gl.getContext('2d').fillStyle = '#000'; gl.getContext('2d').fillRect(0, 0, gl.width, gl.height); gl.fresh = true; }
      for (let k = 0; k < 6; k++) { const dead = k >= 3, G = fieldG(C * SS, half, holeField(b, k % 3, dead)), res = finish(G, SS, MAT[b], { glow: !dead && gl.fresh ? 1.25 : 0, selfGlow: dead ? 0 : 0.3, rise: 0.55 });
        putCell(at.getContext('2d'), res.body, (k % 3) * C, ((k / 3) | 0) * C); if (res.glow) putCell(gl.getContext('2d'), res.glow, k * C / 2, 0); console.log('hole', b, k); }
      if (gl.fresh) { gl.fresh = false; await saveCanvas('nestglow.webp', gl, 0.86); }
      if (o.sheet) { const pv = canvas(at.width, at.height), g = pv.getContext('2d'); g.fillStyle = BG[b]; g.fillRect(0, 0, pv.width, pv.height); g.drawImage(at, 0, 0); g.globalCompositeOperation = 'lighter'; g.drawImage(gl, 0, 0, C * 3, C); await saveCanvas('_nest-' + b + '.png', pv); }
      await saveCanvas('nest-' + b + '.webp', at, 0.9); } }
  if (only.includes('floor')) { const S = NS.floor, half = NS.FLOOR_EXT / 2, FM = floorMaps(S, half); let first = true;
    for (const b of biomes) { const G = fieldG(S, half, floorField(b, FM, half)), res = finish(G, 1, MAT[b], { glow: first ? 1.3 : 0, selfGlow: 0.25, rise: 0.6, kS: 0.55, spec: 2 });
      const c = canvas(S, S); putCell(c.getContext('2d'), res.body, 0, 0);
      if (first) { const gc = canvas(S / 2, S / 2); putCell(gc.getContext('2d'), res.glow, 0, 0); await saveCanvas('nestwebglow.webp', gc, 0.8); first = false; }
      if (o.sheet) { const pv = canvas(S, S), g = pv.getContext('2d'); g.fillStyle = BG[b]; g.fillRect(0, 0, S, S); g.drawImage(c, 0, 0); await saveCanvas('_nestfloor-' + b + '.png', pv); }
      await saveCanvas('nestweb-' + b + '.webp', c, 0.86); console.log('floor', b); } }
  if (only.includes('sac')) { const S = NS.sac, G = fieldG(S * SS, 1.25, sacField), res = finish(G, SS, MAT.hive, { selfGlow: 0.5, spec: 3, rise: 0.7 }); const c = canvas(S, S); putCell(c.getContext('2d'), res.body, 0, 0); await saveCanvas('sac.webp', c, 0.9);
    if (o.sheet) { const pv = canvas(S, S), g = pv.getContext('2d'); g.fillStyle = BG.hive; g.fillRect(0, 0, S, S); g.drawImage(c, 0, 0); await saveCanvas('_sac.png', pv); } }
  await saveFile('nests.json', { cell: NS.cell, cols: NS.cols, holeFrac: NS.HOLE_FRAC, floor: NS.floor, floorExt: NS.FLOOR_EXT, sac: NS.sac, sacFrac: 0.78 / 2.5 });
};
