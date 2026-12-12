/* GROUND baker: seamless ground tiles, loose pebble atlases, blast craters, scorch decal and lava fissure patches per biome.
   node tools/bake/run.mjs ground [only=tile,pebbles,crater,scorch,lava,manifest] [biomes=hive,ash,frost]
   Everything is shaded from height fields with real normals, AO, soft cast shadows (sun from the top-left) and specular. */
const GB = {};
GB.L = LIGHT; // toward the light, normalised
/* ---------- noise ---------- */
function perlinT(p, seed) { // tileable gradient noise, period p lattice cells; sampler(x, y) in lattice units -> about [-1, 1]
  const r = rng(seed * 7919 + 13), gx = new Float32Array(p * p), gy = new Float32Array(p * p);
  for (let i = 0; i < p * p; i++) { const a = r() * TAU; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  return (x, y) => {
    let xi = Math.floor(x), yi = Math.floor(y); const xf = x - xi, yf = y - yi;
    xi %= p; if (xi < 0) xi += p; yi %= p; if (yi < 0) yi += p;
    const x1 = xi + 1 === p ? 0 : xi + 1, y1 = yi + 1 === p ? 0 : yi + 1;
    const i00 = yi * p + xi, i10 = yi * p + x1, i01 = y1 * p + xi, i11 = y1 * p + x1;
    const n00 = gx[i00] * xf + gy[i00] * yf, n10 = gx[i10] * (xf - 1) + gy[i10] * yf, n01 = gx[i01] * xf + gy[i01] * (yf - 1), n11 = gx[i11] * (xf - 1) + gy[i11] * (yf - 1);
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10), a = n00 + (n10 - n00) * u, b = n01 + (n11 - n01) * u;
    return 1.45 * (a + (b - a) * v);
  };
}
function makeFbm(p, oct, seed, gain = 0.5) { // over [0,1)^2, tileable; about [-1, 1]
  const L = [], amp = []; let a = 1, n = 0;
  for (let i = 0; i < oct; i++) { L.push([perlinT(p << i, seed + i * 31), p << i]); amp.push(a); n += a; a *= gain; }
  for (let i = 0; i < oct; i++) amp[i] /= n;
  return (u, v) => { let t = 0; for (let i = 0; i < oct; i++) t += amp[i] * L[i][0](u * L[i][1], v * L[i][1]); return t; };
}
const VO = { e: 0, f1: 0, id: 0, nid: 0, rx: 0, ry: 0 };
function makeVor(n, seed, jit = 0.9) { // tileable Voronoi with true distance to the cell border (cell units)
  const r = rng(seed * 104729 + 7), px = new Float32Array(n * n), py = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) { px[i] = 0.5 + (r() - 0.5) * jit; py[i] = 0.5 + (r() - 0.5) * jit; }
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y); let md = 9, mrx = 0, mry = 0, mcx = 0, mcy = 0, mid = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = xi + i, cy = yi + j, m = (((cy % n) + n) % n) * n + (((cx % n) + n) % n), rx = cx + px[m] - x, ry = cy + py[m] - y, d = rx * rx + ry * ry;
      if (d < md) { md = d; mrx = rx; mry = ry; mcx = cx; mcy = cy; mid = m; }
    }
    let ed = 9, eid = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      if (!i && !j) continue;
      const cx = mcx + i, cy = mcy + j, m = (((cy % n) + n) % n) * n + (((cx % n) + n) % n), rx = cx + px[m] - x, ry = cy + py[m] - y, dx = rx - mrx, dy = ry - mry, l = Math.hypot(dx, dy);
      if (l < 1e-6) continue;
      const d = ((mrx + rx) * 0.5 * dx + (mry + ry) * 0.5 * dy) / l; if (d < ed) { ed = d; eid = m; }
    }
    VO.e = ed; VO.f1 = Math.sqrt(md); VO.id = mid; VO.nid = eid; VO.rx = mrx; VO.ry = mry; return VO;
  };
}
const edgeHash = (a, b, s) => hash2(Math.min(a, b), Math.max(a, b), s);
const sm = (a, b, v) => { let t = (v - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
/* ---------- image ops ---------- */
function boxBlur(src, w, h, r, wrap, passes = 2) {
  let a = Float32Array.from(src), b = new Float32Array(w * h); const k = 1 / (2 * r + 1);
  const gi = (i, n) => wrap ? ((i % n) + n) % n : (i < 0 ? 0 : i >= n ? n - 1 : i);
  for (let p = 0; p < passes; p++) {
    for (let y = 0; y < h; y++) { const o = y * w; let s = 0; for (let i = -r; i <= r; i++) s += a[o + gi(i, w)];
      for (let x = 0; x < w; x++) { b[o + x] = s * k; s += a[o + gi(x + r + 1, w)] - a[o + gi(x - r, w)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += b[gi(i, h) * w + x];
      for (let y = 0; y < h; y++) { a[y * w + x] = s * k; s += b[gi(y + r + 1, h) * w + x] - b[gi(y - r, h) * w + x]; } }
  }
  return a;
}
/* Shade a height field (px units). o: { w, h, H, A (rgb 0..1), R rough, wrap, str, amb, ao: [[r, k]...], shLen, shSoft, spec, shine, E (rgb emissive), alpha, sky } */
function shade(o) {
  const { w, h, H, A } = o, wrap = !!o.wrap, S = w * h, str = o.str ?? 1, amb = o.amb ?? 0.45, L = GB.L, out = new Uint8ClampedArray(S * 4);
  const occ = new Float32Array(S), cap = o.aoCap ?? 4;
  for (const [r, k] of (o.ao || [])) { const B = boxBlur(H, w, h, r, wrap); for (let i = 0; i < S; i++) { const d = B[i] - H[i]; if (d > 0) occ[i] += (d < cap ? d : cap) * k; } }
  const g = wrap ? (x, y) => H[(y & (h - 1)) * w + (x & (w - 1))] : (x, y) => H[(y < 0 ? 0 : y >= h ? h - 1 : y) * w + (x < 0 ? 0 : x >= w ? w - 1 : x)];
  // soft cast shadows: march toward the light
  let SH = null;
  if (o.shLen) {
    SH = new Float32Array(S); const tan = o.shTan ?? L[2] / Math.hypot(L[0], L[1]), dx = L[0] / Math.hypot(L[0], L[1]), dy = L[1] / Math.hypot(L[0], L[1]), soft = o.shSoft ?? 0.18;
    const steps = []; for (let t = 1; t <= o.shLen; t += t < 10 ? 1 : t < 24 ? 2 : 3) steps.push(t);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, h0 = H[i]; let m = 0;
      for (const t of steps) { const q = g(Math.round(x + dx * t), Math.round(y + dy * t)) - h0 - t * tan; if (q > 0) { const s = q / (0.6 + soft * t); if (s > m) { m = s; if (m >= 1) break; } } }
      SH[i] = 1 - (m > 1 ? 1 : m);
    }
    SH = boxBlur(SH, w, h, 1, wrap, 1);
  }
  const hv = [L[0], L[1], L[2] + 1], hn = Math.hypot(...hv); hv[0] /= hn; hv[1] /= hn; hv[2] /= hn;
  const d0 = L[2], spec = o.spec ?? 0.1, shine = o.shine ?? 30, shStr = o.shStr ?? 0.85, sky = o.sky ?? 0.25;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, ddx = (g(x + 1, y) - g(x - 1, y)) * 0.5 * str, ddy = (g(x, y + 1) - g(x, y - 1)) * 0.5 * str, nl = Math.hypot(ddx, ddy, 1), nx = -ddx / nl, ny = -ddy / nl, nz = 1 / nl;
    let d = (nx * L[0] + ny * L[1] + nz * L[2]) / d0; if (d < 0) d = 0;
    const ao = 1 / (1 + occ[i]), sh = SH ? 1 - shStr * (1 - SH[i]) : 1;
    const lit = (amb * (1 - sky + sky * nz) ) * ao + (1 - amb) * d * sh * (0.55 + 0.45 * ao);
    const rough = o.R ? o.R[i] : 0.8, sp = Math.pow(Math.max(0, nx * hv[0] + ny * hv[1] + nz * hv[2]), shine * (1.6 - rough)) * spec * (1 - rough) * sh * 2;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = 255 * (A[i * 3 + c] * lit + sp + (o.E ? o.E[i * 3 + c] : 0));
    out[i * 4 + 3] = o.alpha ? 255 * o.alpha[i] : 255;
  }
  return { rgba: out, SH, occ };
}
/* ---------- stones (shared by tile stamping and the atlas) ---------- */
function stoneShape(r, rad, kind) { // returns a sampler (dx, dy) -> height (px) or -1 outside; rad = base radius px
  const harm = []; for (let k = 2; k <= 6; k++) harm.push([k, (r() - 0.5) * (kind === 'flake' ? 0.34 : 0.22) / (k * 0.55), r() * TAU]);
  const el = kind === 'shard' ? 0.38 + r() * 0.2 : kind === 'flake' ? 0.6 + r() * 0.3 : 0.72 + r() * 0.28, rot = r() * TAU, cs = Math.cos(rot), sn = Math.sin(rot);
  const hmax = rad * (kind === 'flake' ? 0.32 + r() * 0.15 : kind === 'shard' ? 0.7 : 0.55 + r() * 0.35);
  const planes = []; const np = kind === 'round' ? 2 : 4 + (r() * 3 | 0);
  for (let k = 0; k < np; k++) { const a = r() * TAU, tilt = 0.4 + r() * (kind === 'round' ? 0.3 : 0.9); planes.push([Math.cos(a) * tilt, Math.sin(a) * tilt, hmax * (0.85 + r() * 0.35)]); }
  const peakx = (r() - 0.5) * 0.4, peaky = (r() - 0.5) * 0.4;
  return (dx, dy) => {
    const lx = (dx * cs + dy * sn) / el, ly = -dx * sn + dy * cs, a = Math.atan2(ly, lx); let rr = 1;
    for (const [k, amp, ph] of harm) rr += amp * Math.cos(k * a + ph);
    const dn = Math.hypot(lx, ly) / (rad * rr); if (dn >= 1) return -1;
    let hh = hmax * Math.pow(1 - dn * dn, kind === 'flake' ? 0.35 : 0.55);
    const ux = dx / rad - peakx, uy = dy / rad - peaky;
    for (const [px, py, c] of planes) { const p = c - (ux * px + uy * py) * hmax * 1.2; if (p < hh) hh = p; }
    return hh < hmax * 0.06 ? -1 : hh;
  };
}
/* ---------- biome looks ---------- */
const BIO = {
  hive: { seed: 101, base: [0.53, 0.305, 0.19], stone: [[0.40, 0.37, 0.34], [0.36, 0.31, 0.27], [0.46, 0.43, 0.40], [0.31, 0.26, 0.22], [0.42, 0.33, 0.26]], scorch: [0.09, 0.065, 0.05], dust: [0.66, 0.46, 0.32] },
  ash: { seed: 202, base: [0.235, 0.215, 0.205], stone: [[0.13, 0.12, 0.12], [0.18, 0.165, 0.16], [0.1, 0.09, 0.09], [0.22, 0.18, 0.16]], scorch: [0.05, 0.045, 0.04], dust: [0.42, 0.40, 0.38] },
  frost: { seed: 303, base: [0.70, 0.75, 0.81], stone: [[0.38, 0.39, 0.41], [0.30, 0.31, 0.33], [0.46, 0.47, 0.49], [0.26, 0.27, 0.30]], scorch: [0.08, 0.08, 0.09], dust: [0.86, 0.9, 0.95] },
};
/* ---------- ground tile ---------- */
function bakeTile(bio, N = 4096) {
  // N px for 512 world units. Feature sizes are authored in "old px" (2048 tile = 4 px per world unit); Z rescales them, and
  // the extra resolution gets its own micro layers (sand grains, crazing, fine noise octaves) so the detail is real, not upscaled.
  const P = BIO[bio], S = N * N, Z = N / 2048, N0 = 2048, sd = P.seed, H = new Float32Array(S), A = new Float32Array(S * 3), R = new Float32Array(S);
  const macro = makeFbm(2, 4, sd + 1), damp = makeFbm(7, 6, sd + 2, 0.55), dust = makeFbm(5, 6, sd + 3, 0.55), bump = makeFbm(6, 7, sd + 4, 0.55), wa = makeFbm(5, 4, sd + 5), wb = makeFbm(5, 4, sd + 6);
  const jag = makeFbm(48, 2, sd + 7), crk = makeVor(7, sd + 8), crk2 = makeVor(19, sd + 9), cmask = makeFbm(3, 3, sd + 10), clod = makeVor(220, sd + 11, 1), mid = makeFbm(32, 3, sd + 12), wid = makeFbm(12, 3, sd + 13);
  const rip = makeFbm(4, 3, sd + 14), ice = makeFbm(3, 4, sd + 15), icec = makeVor(16, sd + 16), flake = makeVor(90, sd + 17, 1), mwa = makeFbm(20, 3, sd + 18), mwb = makeFbm(20, 3, sd + 19), brk = makeFbm(16, 3, sd + 21), mot = makeFbm(12, 5, sd + 22, 0.6), fine = makeFbm(256, 2, sd + 23);
  const craz = makeVor(64, sd + 30, 0.95), dry = makeFbm(4, 4, sd + 31), hue = makeFbm(3, 4, sd + 32), fine2 = makeFbm(1024, 1, sd + 34), crz2 = makeVor(150, sd + 35, 0.9), sand = makeFbm(48, 4, sd + 36, 0.6);
  const crackW = bio === 'hive' ? [0.9, 1.5] : bio === 'ash' ? [0.8, 1.0] : [0.5, 0.7], keep1 = bio === 'hive' ? 0.7 : bio === 'ash' ? 0.45 : 0, keep2 = bio === 'hive' ? 0.55 : bio === 'ash' ? 0.4 : 0;
  const CC = bio === 'hive' ? [0.2, 0.1, 0.06] : bio === 'ash' ? [0.06, 0.05, 0.05] : [0.3, 0.36, 0.44];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, u = (x + 0.5) / N, v = (y + 0.5) / N, xs = (x / Z) | 0, ys = (y / Z) | 0;
    const jg = jag(u, v), jg2 = jag(v + 0.37, u + 0.11);
    const wx = u + 0.03 * wa(u, v) + 0.014 * mwa(u, v) + 0.0022 * jg, wy = v + 0.03 * wb(u, v) + 0.014 * mwb(u, v) + 0.0022 * jg2;
    const f2 = fine2(u, v), sa = sand(u, v);
    let h = 2.6 * bump(u, v) + 0.8 * mid(u, v) + 0.35 * fine(u, v) + 0.16 * f2 + 0.35 * sa, c = 0;
    // big crack plates: wiggly, varying width, broken into segments
    let o = crk(wx * 7, wy * 7); const e1 = o.e / 7 * N0, k1 = edgeHash(o.id, o.nid, sd) < keep1, cm = cmask(u, v);
    if (k1) { const seg = sm(-0.5, -0.05, brk(u, v)); const ww = (crackW[0] + crackW[1] * (0.5 + 0.5 * wid(u, v))) * seg; if (ww > 0.15) { const t = (1 - sm(ww * 0.45, ww * 0.45 + 1.1, e1)) * sm(0.1, 0.5, ww); c = t; h -= 2.4 * t; h += 0.5 * Math.exp(-e1 / 4) * seg * (1 - t); } }
    o = crk2(wx * 19, wy * 19); const e2 = o.e / 19 * N0;
    if (edgeHash(o.id, o.nid, sd + 1) < keep2 && cm > -0.1) { const seg = sm(-0.1, 0.25, brk(u * 2 + 0.5, v * 2)) * sm(-0.1, 0.2, cm); const ww = 0.45 + 0.6 * seg; const t = (1 - sm(ww * 0.5, ww * 0.5 + 0.9, e2)) * seg * 0.85; if (t > c) c = t; h -= 1.3 * t; h += 0.25 * Math.exp(-e2 / 3) * seg * (1 - t); }
    // dried-mud crazing in dry patches: a fine polygon net (only resolvable at the new resolution), plus hairline sub-cracks
    const dz = sm(0.02, 0.32, dry(u, v)) * (bio === 'frost' ? 0 : bio === 'ash' ? 0.6 : 1);
    if (dz > 0) {
      o = craz(wx * 64 + 0.4 * jg, wy * 64 + 0.4 * jg2); const e3 = o.e / 64 * N0, w3 = 0.22 + 0.25 * hash2(Math.min(o.id, o.nid), Math.max(o.id, o.nid), sd + 3);
      const t3 = (1 - sm(w3 * 0.5, w3 * 0.5 + 0.55, e3)) * dz; if (t3 > 0.02) { h -= 0.9 * t3; if (t3 * 0.7 > c) c = t3 * 0.7; }
      h += 0.35 * dz * sm(0, 6, e3) * (0.6 + 0.4 * hash2(o.id, 9, sd)); // plates dome up a little (curl)
      o = crz2(wx * 150, wy * 150); const e4 = o.e / 150 * N0; if (edgeHash(o.id, o.nid, sd + 4) < 0.35) { const t4 = (1 - sm(0.08, 0.36, e4)) * dz * 0.8; h -= 0.4 * t4; if (t4 * 0.45 > c) c = t4 * 0.45; }
    }
    // clods / grain lumps
    o = clod(u * 220, v * 220); const lump = Math.max(0, 1 - o.f1 * 1.6) * sm(-0.2, 0.4, mot(u * 2, v * 2)); const lh = hash2(o.id, 1, sd);
    h += lump * lump * (0.3 + 0.9 * lh) * (bio === 'frost' ? 0.3 : 1);
    const gr = hash2(xs, ys, sd) - 0.5, gm = hash2(x, y, sd + 40) - 0.5; h += gr * (bio === 'ash' ? 0.5 : 0.25) + gm * (bio === 'ash' ? 0.35 : 0.18);
    // colour
    const m = macro(u, v), dm = sm(0.0, 0.5, damp(u, v)), du = sm(0.05, 0.5, dust(u, v)), md = mid(u * 2, v * 2), mo = mot(u, v), sp2 = hash2(x >> 1, y >> 1, sd + 8) - 0.5, hu = hue(u, v);
    let r0 = P.base[0], g0 = P.base[1], b0 = P.base[2], rough = 0.88;
    const br = 1 + 0.06 * m + 0.09 * mo + 0.05 * md + 0.06 * gr + 0.045 * gm + 0.05 * sp2 + 0.08 * (lh - 0.5) * lump + 0.05 * sa;
    if (bio === 'hive') {
      // hue drift: ochre (dry, sunlit) <-> rust <-> umber, so the 512-unit tile never reads flat
      const och = sm(-0.05, 0.45, hu), umb = sm(0.05, -0.45, hu);
      r0 = mix(r0, 0.6, och * 0.25); g0 = mix(g0, 0.4, och * 0.3); b0 = mix(b0, 0.22, och * 0.25);
      r0 = mix(r0, 0.36, umb * 0.5); g0 = mix(g0, 0.22, umb * 0.5); b0 = mix(b0, 0.15, umb * 0.5);
      r0 *= br; g0 *= br * (1 + 0.05 * mo); b0 *= br * (1 + 0.07 * mo);
      r0 = mix(r0, r0 * 0.72, dm * 0.75); g0 = mix(g0, g0 * 0.68, dm * 0.75); b0 = mix(b0, b0 * 0.7, dm * 0.75); rough -= dm * 0.3;
      r0 = mix(r0, P.dust[0], du * 0.3); g0 = mix(g0, P.dust[1], du * 0.3); b0 = mix(b0, P.dust[2], du * 0.3);
      r0 = mix(r0, r0 * 1.08 + 0.02, dz * 0.4); g0 = mix(g0, g0 * 1.08 + 0.015, dz * 0.4); b0 = mix(b0, b0 * 1.05 + 0.01, dz * 0.4); // dry crust a shade paler
      const hs = hash2(x, y, sd + 5); if (hs < 0.025) { const k = hash2(x, y, sd + 6); r0 *= 0.55 + k * 0.8; g0 *= 0.55 + k * 0.85; b0 *= 0.6 + k * 0.9; } // mineral grains
      r0 *= 1 + 0.05 * gr; g0 *= 1 + 0.06 * gr;
      h -= dm * 0.8;
    } else if (bio === 'ash') {
      // cinder grit: strong speckle, basalt flakes, pale ash dust lying in the low spots
      o = flake(wx * 90, wy * 90); const fl = hash2(o.id, 3, sd), fa = hash2(o.id, 4, sd) * TAU;
      if (fl < 0.24 * sm(-0.35, 0.25, mot(u * 0.5 + 0.2, v * 0.5)) * (1 - sm(-0.15, 0.3, dust(u, v)))) { const bev = sm(0.0, 0.05, o.e), k = 0.6 + fl * 2.2; h += bev * (1.2 + 6 * fl) + bev * 3.5 * (Math.cos(fa) * o.rx + Math.sin(fa) * o.ry); r0 = mix(r0, r0 * k * 0.8, bev); g0 = mix(g0, g0 * k * 0.8, bev); b0 = mix(b0, b0 * k * 0.85, bev); rough = mix(rough, 0.3, bev); }
      const sp = hash2(x >> 1, y >> 1, sd + 5), k = 0.8 + sp * 0.4; r0 *= br * k; g0 *= br * k; b0 *= br * k;
      if (sp > 0.992) { r0 *= 1.8; g0 *= 1.6; b0 *= 1.5; }
      if (hash2(x, y, sd + 41) > 0.996) { r0 += 0.12; g0 += 0.11; b0 += 0.1; rough = 0.15; } // glassy obsidian glints
      const warm = sm(-0.1, 0.4, hu); r0 = mix(r0, r0 * 1.35 + 0.02, warm * 0.5); g0 = mix(g0, g0 * 1.08, warm * 0.5); b0 = mix(b0, b0 * 0.9, warm * 0.5); // rusty iron-rich patches
      r0 = mix(r0, r0 * 1.25 + 0.015, dm * 0.5); g0 = mix(g0, g0 * 1.05, dm * 0.5); b0 = mix(b0, b0 * 0.92, dm * 0.5); // warm undertone
      const ad = sm(-0.15, 0.35, dust(u, v)) * (0.55 + 0.45 * sm(1.5, -1.5, h)); r0 = mix(r0, P.dust[0], ad * 0.6); g0 = mix(g0, P.dust[1], ad * 0.6); b0 = mix(b0, P.dust[2], ad * 0.6); h = mix(h, h * 0.4, ad);
    } else {
      // packed snow with wind ripples, wind-scoured thin snow over dark rock, ice sheets
      const ph = (u * 46 + v * 17) + 1.6 * rip(u, v) + 0.5 * mwa(u, v), f = ph - Math.floor(ph), saw = f < 0.75 ? f / 0.75 : (1 - f) / 0.25; const ra = sm(-0.1, 0.6, wa(u * 2 + 0.2, v * 2)) * sm(-0.3, 0.3, mot(u, v));
      const ph2 = (u * 160 + v * 58) + 3 * rip(u * 2, v * 2), f2b = ph2 - Math.floor(ph2), saw2 = f2b < 0.7 ? f2b / 0.7 : (1 - f2b) / 0.3; // fine ripples on the big ones
      const sc = sm(0.05, 0.45, dust(u + 0.5, v)); // scoured
      h = h * 0.5 + 2.3 * (0.3 + 0.7 * ra) * saw * saw * (1 - sc) + 0.35 * saw2 * (1 - sc) * (0.4 + 0.6 * ra) + sc * (1.2 * bump(u * 2, v * 2) + 0.8 * gr);
      r0 *= br; g0 *= br; b0 *= br;
      const cool = sm(-0.4, 0.4, hu); b0 += 0.03 * cool; r0 -= 0.02 * cool; // bluer in the hollows of the macro field
      const rock = sc * sm(-0.2, 0.4, mid(u * 2, v * 2) + 0.4 * (lh - 0.5) * lump); r0 = mix(r0, 0.3, rock * 0.75); g0 = mix(g0, 0.33, rock * 0.75); b0 = mix(b0, 0.38, rock * 0.75);
      r0 = mix(r0, r0 * 0.88, sc * 0.5); g0 = mix(g0, g0 * 0.92, sc * 0.5);
      if (hash2(x, y, sd + 42) > 0.994 && rock < 0.3) { rough = 0.0; r0 += 0.08; g0 += 0.08; b0 += 0.08; } // snow crystals glint
      const iv = ice(u, v), iz = sm(0.235, 0.25, iv), rim = sm(0.2, 0.235, iv) * (1 - iz);
      r0 = mix(r0, 0.86, rim * 0.5); g0 = mix(g0, 0.9, rim * 0.5); b0 = mix(b0, 0.95, rim * 0.5); h += rim * 0.6;
      if (iz > 0) { h = mix(h, 0.15 * bump(u, v) - 0.4, iz); o = icec(wx * 16, wy * 16); const ic = (1 - sm(0.25, 1.0, o.e / 16 * N0)) * iz; const deep = sm(0.25, 0.4, iv), cl = 0.5 + 0.5 * mot(u * 2, v * 2);
        r0 = mix(r0, mix(0.42, 0.2, deep) + 0.06 * cl, iz); g0 = mix(g0, mix(0.55, 0.32, deep) + 0.06 * cl, iz); b0 = mix(b0, mix(0.66, 0.45, deep) + 0.05 * cl, iz); rough = mix(rough, 0.06, iz);
        const st = mot(u * 2 + v, v), sheen = sm(0.0, 0.6, st) * 0.22, dsn = sm(0.15, 0.55, mwa(u * 2, v * 2) + 0.4 * st) * 0.8;
        r0 += sheen * iz; g0 += sheen * iz; b0 += sheen * 0.9 * iz;
        const bub = hash2(x >> 1, y >> 1, sd + 43) > 0.985 ? 0.12 : 0; r0 += bub * iz; g0 += bub * iz; b0 += bub * iz; // trapped air bubbles
        r0 = mix(r0, 0.88, ic * 0.75); g0 = mix(g0, 0.94, ic * 0.75); b0 = mix(b0, 0.98, ic * 0.75); h += 0.3 * ic;
        r0 = mix(r0, 0.8, dsn * iz); g0 = mix(g0, 0.85, dsn * iz); b0 = mix(b0, 0.9, dsn * iz); rough = mix(rough, 0.6, dsn * iz); h += dsn * iz * 0.4 * (1 + gr); }
    }
    // crack interior darker
    r0 = mix(r0, CC[0], c * 0.85); g0 = mix(g0, CC[1], c * 0.85); b0 = mix(b0, CC[2], c * 0.85);
    H[i] = h; R[i] = rough; A[i * 3] = r0; A[i * 3 + 1] = g0; A[i * 3 + 2] = b0;
  }
  // stamp helper: a radial height/colour function around (cx, cy), wrapped
  const stamp = (cx, cy, R0, fn) => { const sx = Math.floor(cx), sy = Math.floor(cy); for (let j = -R0; j <= R0; j++) for (let k = -R0; k <= R0; k++) { const i = ((sy + j) & (N - 1)) * N + ((sx + k) & (N - 1)); fn(i, sx + k + 0.5 - cx, sy + j + 0.5 - cy); } };
  // stones: pebbles + grit, wrapped, clustered by a low-frequency density
  const r = rng(sd * 31 + 5), dens = makeFbm(3, 3, sd + 20), nP = bio === 'frost' ? 380 : bio === 'ash' ? 520 : 420, nG = bio === 'frost' ? 2500 : 7000;
  const place = (cnt, rmin, rmax, grit) => {
    let made = 0, tries = 0;
    while (made < cnt && tries < cnt * 20) { tries++;
      const u = r(), v = r(), d = bio === 'frost' ? 2.2 * (sm(0.0, 0.4, dust(u + 0.5, v)) - 0.5) : dens(u, v); if (r() > sm(-0.45, 0.35, d) * 0.92 + 0.08) continue;
      const rad = rmin * Math.pow(rmax / rmin, Math.pow(r(), grit ? 1 : 2.2)); made++;
      const kind = bio === 'ash' ? (r() < 0.5 ? 'flake' : 'chunk') : r() < 0.25 ? 'round' : 'chunk';
      const radN = rad * Z, sh = stoneShape(r, radN, kind), col = P.stone[r() * P.stone.length | 0], tint = 0.8 + r() * 0.4, cx = u * N, cy = v * N, bury = rad * (0.08 + r() * 0.25), ns = r() * 1000 | 0;
      const dusty = bio !== 'frost' && r() < 0.5 ? 0.25 + 0.35 * r() : 0; // half the stones wear a coat of dust on top
      stamp(cx, cy, Math.ceil(radN * 1.6), (i, dx, dy) => {
        const hh = sh(dx, dy); if (hh <= 0) return; const top = hh / Z - bury; if (top <= 0) return;
        const nh = H[i] * 0.3 + top + 0.2; if (nh <= H[i]) return; H[i] = nh;
        const sp = 0.86 + 0.28 * hash2(i % N, (i / N) | 0, ns) * (1 - 0.4 * (grit ? 1 : 0)) + 0.1 * (hash2(i, 7, ns) - 0.5); let rr = col[0] * tint * sp, gg = col[1] * tint * sp, bb = col[2] * tint * sp;
        if (dusty) { const dd = dusty * sm(0.3, 0.9, top / (rad * 0.6)) * (0.6 + 0.4 * hash2(i >> 1, 3, ns)); rr = mix(rr, P.dust[0] * 0.9, dd); gg = mix(gg, P.dust[1] * 0.9, dd); bb = mix(bb, P.dust[2] * 0.9, dd); }
        if (bio === 'frost') { const sn = sm(0.5, 0.95, top / (rad * 0.6)) * 0.7 * (0.55 + 0.45 * hash2(i >> 1, 1, ns)); rr = mix(rr, 0.88, sn); gg = mix(gg, 0.92, sn); bb = mix(bb, 0.97, sn); }
        A[i * 3] = rr; A[i * 3 + 1] = gg; A[i * 3 + 2] = bb; R[i] = bio === 'ash' && kind === 'flake' ? 0.35 : 0.62;
      });
    }
  };
  { // crumbs of the ground itself: crumbly dirt texture (frost: dark grit only on scoured patches); then fine native-res crumbs
    const rc = rng(sd + 77), nC = bio === 'hive' ? 26000 : bio === 'ash' ? 18000 : 30000;
    for (let pass = 0; pass < 2; pass++) for (let n = 0; n < (pass ? nC * 3 : nC); n++) {
      const cx = rc() * N, cy = rc() * N, rad = pass ? 0.7 + 1.1 * rc() : (0.8 + 2.6 * rc() * rc()) * Z, hh = (pass ? rad : rad / Z) * (0.35 + 0.4 * rc()) * (pass ? 0.5 : 0.55); let tint = pass ? 0.86 + rc() * 0.26 : 0.82 + rc() * 0.32;
      if (bio === 'frost') { const sc = sm(0.1, 0.5, dust(cx / N + 0.5, cy / N)); if (rc() > sc) continue; tint *= 0.5; }
      stamp(cx, cy, Math.ceil(rad) + 1, (i, dx, dy) => { const dd = Math.hypot(dx, dy) / rad; if (dd >= 1) return; H[i] += hh * Math.sqrt(1 - dd * dd); if (dd < 0.8) { A[i * 3] *= tint; A[i * 3 + 1] *= tint; A[i * 3 + 2] *= tint; } });
    }
  }
  if (bio !== 'frost') { // pockmarks: small pits with a raised, dusty lip (old impacts, burrows)
    const rq = rng(sd + 88);
    for (let n = 0; n < 420; n++) { const cx = rq() * N, cy = rq() * N, rad = (2 + 6 * rq() * rq()) * Z, dep = 0.8 + 1.4 * rq();
      stamp(cx, cy, Math.ceil(rad * 1.7), (i, dx, dy) => { const t = Math.hypot(dx, dy) / rad; if (t >= 1.7) return; const bowl = t < 1 ? -(1 - t * t) * dep : 0, lip = 0.45 * dep * Math.exp(-(((t - 1.05) / 0.28) ** 2)); H[i] += bowl + lip;
        if (t < 0.9) { const k = 0.78 + 0.1 * t; A[i * 3] *= k; A[i * 3 + 1] *= k; A[i * 3 + 2] *= k; } else if (t < 1.4) { const k = lip * 0.08; A[i * 3] = mix(A[i * 3], P.dust[0], k); A[i * 3 + 1] = mix(A[i * 3 + 1], P.dust[1], k); A[i * 3 + 2] = mix(A[i * 3 + 2], P.dust[2], k); } }); }
  }
  place(nP, 3.5, bio === 'ash' ? 18 : 22, false);
  place(nG, 0.9, 2.6, true);
  place(nG * 2, 0.45, 1.0, true); // sand-grain grit at the native resolution
  const res = shade({ w: N, h: N, H, A, R, wrap: true, str: 1.1 * Z, amb: bio === 'frost' ? 0.55 : 0.5, ao: [[1, 0.12], [2 * Z, 0.35], [6 * Z, 0.12], [20 * Z, 0.035]], shLen: 40 * Z, shTan: 0.6 / Z, shSoft: 0.2 / Z, shStr: 0.75,
    spec: bio === 'frost' ? 0.28 : bio === 'ash' ? 0.12 : 0.06, shine: bio === 'frost' ? 60 : 40 });
  return toCanvas(res.rgba, N, N);
}
/* ---------- pebble atlas ---------- */
const FBC = {}; function makeFbmCache(sd) { return FBC[sd] || (FBC[sd] = makeFbm(24, 3, sd)); }
function bakePebbles(bio) {
  const P = BIO[bio], Z = 2, CW = 96 * Z, cols = 8, rows = 4, W = CW * cols, Hh = CW * rows, out = canvas(W, Hh), cx2 = out.getContext('2d'), r = rng(P.seed * 7 + 99);
  for (let n = 0; n < cols * rows; n++) {
    const S = CW * CW, H = new Float32Array(S), A = new Float32Array(S * 3), R = new Float32Array(S), M = new Float32Array(S);
    const sizeF = 0.25 + 0.65 * ((n * 0.618 + r() * 0.3) % 1), rad = CW * sizeF * 0.5 * 0.92;
    let kind = bio === 'ash' ? (n % 3 === 0 ? 'flake' : 'chunk') : (n % 4 === 0 ? 'round' : 'chunk'); if (bio === 'frost' && n % 4 === 3) kind = 'shard';
    const sh = stoneShape(r, rad, kind), col = P.stone[n % P.stone.length], tint = 0.85 + r() * 0.3, cx = CW * 0.46, cy = CW * 0.46, ns = n * 77 + P.seed, nz = makeFbm(4, 4, ns);
    const pits = bio === 'ash' && kind === 'chunk' && n % 2 ? makeVor(9, ns + 3, 1) : null;
    for (let y = 0; y < CW; y++) for (let x = 0; x < CW; x++) {
      const i = y * CW + x, hh = sh(x + 0.5 - cx, y + 0.5 - cy); if (hh <= 0) continue;
      const u = x / CW, v = y / CW; let hgt = hh + 1.2 * Z * nz(u, v) * Math.min(1, rad / (20 * Z)) + 0.4 * (hash2(x, y, ns) - 0.5) + 0.5 * Z * (makeFbmCache(ns + 5)(u, v));
      let rr = col[0] * tint, gg = col[1] * tint, bb = col[2] * tint; const sp = 0.85 + 0.3 * (0.5 + 0.5 * nz(u * 2, v * 2)) + 0.1 * (hash2(x >> 1, y >> 1, ns + 1) - 0.5) + 0.07 * (hash2(x, y, ns + 9) - 0.5);
      rr *= sp; gg *= sp; bb *= sp; let rough = 0.65;
      if (bio === 'hive' && hash2(x >> 2, y >> 2, ns + 2) < 0.04) { rr *= 1.25; gg *= 1.1; bb *= 0.9; } // lichen-ish/iron flecks
      if (bio === 'hive') { const dirt = sm(0.35, 0, hh / (rad * 0.5)) * 0.5; rr = mix(rr, 0.45, dirt); gg = mix(gg, 0.27, dirt); bb = mix(bb, 0.17, dirt); }
      if (pits) { const o = pits(u * 9, v * 9); const pd = Math.max(0, 0.32 - o.f1) * 4; hgt -= pd * 3 * Z; rr *= 1 - pd * 0.5; gg *= 1 - pd * 0.55; bb *= 1 - pd * 0.55; if (hash2(o.id, 0, ns) < 0.2) { rr += pd * 0.12; gg += pd * 0.03; } }
      if (bio === 'ash' && kind === 'flake') rough = 0.3;
      if (bio === 'frost') {
        if (kind === 'shard') { rr = 0.55 + 0.25 * sp - 0.2; gg = 0.7 + 0.2 * sp - 0.15; bb = 0.82 + 0.15 * sp - 0.1; rough = 0.08; }
        else { const snow = sm(0.6, 0.95, hh / (rad * 0.55) * 0.8 + 0.45 * nz(u * 3, v * 3)) * 0.8; rr = mix(rr, 0.88, snow); gg = mix(gg, 0.92, snow); bb = mix(bb, 0.97, snow); rough = mix(rough, 0.5, snow); }
      }
      H[i] = hgt; M[i] = 1; R[i] = rough; A[i * 3] = rr; A[i * 3 + 1] = gg; A[i * 3 + 2] = bb;
    }
    const res = shade({ w: CW, h: CW, H, A, R, wrap: false, str: 1.15, amb: 0.42, ao: [[1, 0.08], [2 * Z, 0.12], [5 * Z, 0.04]], aoCap: 3 * Z, shLen: 48 * Z, shTan: 0.6, shSoft: 0.08, shStr: 1, spec: bio === 'frost' ? 0.35 : bio === 'ash' ? 0.22 : 0.1, shine: 40, sky: 0.3 });
    // ground pixels -> transparent black, alpha = cast shadow + contact occlusion
    const px = res.rgba, Mb = boxBlur(M, CW, CW, 2 * Z, false, 2);
    for (let i = 0; i < S; i++) {
      if (M[i]) { // soft 1px edge
        continue;
      }
      const shd = 1 - res.SH[i], con = Mb[i]; const a = clamp(shd * 0.62 + con * 0.5, 0, 0.8);
      px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 8; px[i * 4 + 3] = 255 * a;
    }
    // antialias stone edge: fade edge pixels a little
    for (let i = 0; i < S; i++) if (M[i] && Mb[i] < 0.55) px[i * 4 + 3] = 255 * clamp(0.35 + Mb[i] * 1.2, 0, 1);
    cx2.drawImage(toCanvas(px, CW, CW), (n % cols) * CW, (n / cols | 0) * CW);
  }
  return out;
}
/* ---------- craters ---------- */
function bakeCrater(bio, vi) {
  const P = BIO[bio], Z = 2, N = 512 * Z, S = N * N, sd = P.seed * 13 + vi * 101, H = new Float32Array(S), A = new Float32Array(S * 3), R = new Float32Array(S), AL = new Float32Array(S);
  const Rr = 0.4 * N * (0.92 + 0.08 * vi / 2), c = N / 2, ang = makeFbm(3, 4, sd), rays = makeFbm(14, 3, sd + 1, 0.45), rays2 = makeFbm(26, 2, sd + 2), fb = makeFbm(6, 5, sd + 3), chunk = makeVor(26, sd + 4, 1);
  const depth = (17 + vi * 3) * Z, rimH = (10 + vi * 1.5) * Z, sq = 1 - 0.08 * vi;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = x + 0.5 - c, dy = (y + 0.5 - c) / sq, rr = Math.hypot(dx, dy), a = Math.atan2(dy, dx), ca = Math.cos(a), sa = Math.sin(a);
    const pr = 1 + 0.09 * ang(0.5 + 0.25 * ca, 0.5 + 0.25 * sa) + 0.035 * fb(x / N, y / N), rn = rr / (Rr * pr), u = x / N, v = y / N;
    const ry = Math.max(0, rays(0.5 + 0.3 * ca, 0.5 + 0.3 * sa) + 0.15), ry2 = Math.max(0, rays2(0.5 + 0.3 * ca, 0.5 + 0.3 * sa));
    let h = 0;
    if (rn < 1.05) h -= depth * sm(1.05, 0.05, rn);
    h += rimH * Math.exp(-Math.pow((rn - 0.98) / 0.17, 2));
    h += rimH * 0.7 * Math.exp(-Math.max(0, rn - 0.95) * 5) * ry * 1.6 * sm(0.85, 1.0, rn);
    const o = chunk(u * 26, v * 26), cl = sm(0.02, 0.14, o.e) * (0.6 + 0.4 * sm(0.5, 0.1, o.f1)), chk = hash2(o.id, 5, sd) < sm(1.3, 0.9, rn) * 0.16 * (rn > 0.8 ? 1 : 0.25);
    if (chk) h += cl * (2 + 4 * hash2(o.id, 6, sd)) * Z;
    h += Z * (1.8 * fb(u * 2, v * 2) + 1.6 * fb(u * 5, v * 5) * sm(1.08, 0.85, rn) + 0.6 * fb(u * 16, v * 16)) + 0.4 * (hash2(x, y, sd) - 0.5) + 0.3 * (hash2(x >> 1, y >> 1, sd + 3) - 0.5);
    // colour
    let br = 1 + 0.08 * fb(u * 3, v * 3) + 0.05 * (hash2(x >> 1, y >> 1, sd + 1) - 0.5) + 0.04 * (hash2(x, y, sd + 2) - 0.5);
    let col = [P.base[0] * br, P.base[1] * br, P.base[2] * br];
    if (bio === 'frost') { col = [mix(col[0], 0.36, sm(1.15, 0.85, rn)), mix(col[1], 0.37, sm(1.15, 0.85, rn)), mix(col[2], 0.4, sm(1.15, 0.85, rn))]; }
    const fresh = Math.exp(-Math.pow((rn - 0.98) / 0.1, 2)) * 0.25; col = col.map((q, k) => mix(q, P.dust[k], fresh));
    const soot = clamp(sm(1.02, 0.3, rn) * 0.85 + sm(0.6, 0.0, rn) * 0.15 + (ry2 * 1.4 * sm(0.6, 0.95, rn) * sm(1.3, 0.95, rn) + ry * 0.45 * sm(1.2, 0.9, rn)) * sm(0.35, 0.75, rn) + 0.1 * fb(u * 4, v * 4), 0, 1);
    col = col.map((q, k) => mix(q, P.scorch[k], soot * (bio === 'frost' ? 0.55 : 0.9)));
    if (chk && cl > 0.1) { const sc = P.stone[o.id % 4]; const t = sm(0.1, 0.3, cl); col = col.map((q, k) => mix(q, sc[k] * (rn < 0.9 ? 0.45 : 0.9), t)); }
    let al = 1;
    if (rn > 1.0) { al = Math.max(sm(1.24, 1.02, rn), clamp((ry * 1.4 + ry2 * 1.2) * sm(1.32, 1.04, rn), 0, 1), chk && cl > 0.1 ? sm(1.34, 1.2, rn) : 0); }
    al *= sm(N / 2, N / 2 - 6 * Z, Math.hypot(x + 0.5 - c, y + 0.5 - c));
    H[i] = h; AL[i] = al; R[i] = 0.85; A[i * 3] = col[0]; A[i * 3 + 1] = col[1]; A[i * 3 + 2] = col[2];
  }
  const res = shade({ w: N, h: N, H, A, R, wrap: false, str: 1.35, amb: 0.45, ao: [[1, 0.1], [2 * Z, 0.3], [8 * Z, 0.08], [24 * Z, 0.03]], aoCap: 4 * Z, shLen: 40 * Z, shSoft: 0.15, shStr: 0.75, spec: 0.05, alpha: AL });
  return toCanvas(res.rgba, N, N);
}
function bakeScorch() {
  const N = 512, S = N * N, out = new Uint8ClampedArray(S * 4), ang = makeFbm(4, 4, 991), fb = makeFbm(5, 5, 992), sp = makeFbm(20, 2, 993);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = x + 0.5 - N / 2, dy = y + 0.5 - N / 2, a = Math.atan2(dy, dx), rn = Math.hypot(dx, dy) / (N * 0.36 * (1 + 0.18 * ang(0.5 + 0.3 * Math.cos(a), 0.5 + 0.3 * Math.sin(a))));
    const spike = Math.max(0, sp(0.5 + 0.3 * Math.cos(a), 0.5 + 0.3 * Math.sin(a))) * 0.6;
    let al = sm(1.0 + spike, 0.15, rn) * (0.75 + 0.25 * fb(x / N, y / N)); al = clamp(al * 0.95 * (0.85 + 0.3 * hash2(x >> 1, y >> 1, 994)), 0, 0.92) * sm(N / 2, N / 2 - 16, Math.hypot(dx, dy));
    out[i * 4] = 20; out[i * 4 + 1] = 14; out[i * 4 + 2] = 10; out[i * 4 + 3] = 255 * al;
  }
  return toCanvas(out, N, N);
}
/* ---------- lava fissure patches ---------- */
function ramp(stops, t) { t = clamp(t, 0, 1); for (let k = 1; k < stops.length; k++) if (t <= stops[k][0]) { const [t0, a] = stops[k - 1], [t1, b] = stops[k], f = (t - t0) / (t1 - t0); return [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]; } return stops[stops.length - 1][1]; }
const LAVA_HOT = [[0, [0.35, 0.04, 0.01]], [0.25, [0.78, 0.17, 0.02]], [0.5, [1.0, 0.43, 0.04]], [0.78, [1.0, 0.64, 0.12]], [1, [1.0, 0.88, 0.48]]];
const LAVA_COLD = [[0, [0.01, 0.1, 0.22]], [0.25, [0.03, 0.3, 0.55]], [0.5, [0.1, 0.6, 0.9]], [0.78, [0.35, 0.85, 1.0]], [1, [0.75, 0.97, 1.0]]];
function bakeLava(bio, vi) {
  const P = BIO[bio], Z = 2, N = 768 * Z, S = N * N, sd = P.seed * 17 + vi * 211, H = new Float32Array(S), A = new Float32Array(S * 3), R = new Float32Array(S), AL = new Float32Array(S), E = new Float32Array(S * 3), G = new Float32Array(S);
  const shp = makeFbm(2, 4, sd), hz = makeFbm(3, 4, sd + 1), wa = makeFbm(4, 3, sd + 2), wb = makeFbm(4, 3, sd + 3), jag = makeFbm(40, 2, sd + 4), big = makeVor(6, sd + 5), small = makeVor(17, sd + 6), frac = makeVor(11, sd + 7), crust = makeFbm(10, 5, sd + 8), tn = makeFbm(8, 3, sd + 9);
  const rot = vi * 1.1 + 0.4, el = 0.78 + 0.1 * vi, RAMP = bio === 'frost' ? LAVA_COLD : LAVA_HOT;
  const plateC = bio === 'ash' ? [0.15, 0.135, 0.125] : bio === 'frost' ? [0.24, 0.26, 0.29] : [0.25, 0.2, 0.17];
  // pseudo hot spots
  const rr = rng(sd), spots = []; for (let k = 0; k < 3; k++) spots.push([0.5 + (rr() - 0.5) * 0.35, 0.5 + (rr() - 0.5) * 0.35, 0.09 + rr() * 0.08]);
  const cR = Math.cos(rot), sR = Math.sin(rot), mw = makeFbm(16, 3, sd + 10), mw2 = makeFbm(16, 3, sd + 11);
  const mf = (uu, vv) => { const du = uu - 0.5, dv = vv - 0.5, lx = du * cR + dv * sR, ly = (-du * sR + dv * cR) / el; return 1 - Math.hypot(lx, ly) / 0.42 + 0.3 * shp(uu, vv); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, u = (x + 0.5) / N, v = (y + 0.5) / N;
    const m = mf(u, v) + 0.05 * jag(u * 0.5, v * 0.5); // >0 inside
    let heat = sm(0.05, 0.75, m + 0.25 * hz(u, v)); for (const [sx, sy, sr] of spots) heat = Math.max(heat, sm(sr * 1.6, 0, Math.hypot(u - sx, v - sy)) * sm(0, 0.3, m));
    const wx = u + 0.045 * wa(u, v) + 0.012 * mw(u, v) + 0.004 * jag(u, v), wy = v + 0.045 * wb(u, v) + 0.012 * mw2(u, v) + 0.004 * jag(v + 0.3, u);
    let o = big(wx * 6, wy * 6); const eb = o.e / 6 * N, bf1 = o.f1, bid = o.id, bnid = o.nid, cellIn = mf(wx + o.rx / 6, wy + o.ry / 6) > 0;
    o = small(wx * 17 + 0.3 * mw(u * 2, v * 2), wy * 17); const es = o.e / 17 * N;
    o = frac(wx * 11 + 0.2, wy * 11); const ef = o.e / 11 * N, fk = edgeHash(o.id, o.nid, sd) < 0.45;
    const cr = crust(u, v), noisy = (2.2 * jag(u * 3, v * 3) + 1.6 * cr) * Z;
    const gw = (1.0 + 13 * Math.pow(heat, 1.7) * (0.35 + 1.3 * sm(-0.6, 0.7, tn(u * 2, v * 2)))) * Z, gs = heat > 0.5 ? (0.6 + 6 * (heat - 0.5)) * Z : 0;
    let d = eb - gw + noisy; if (gs > 0) d = Math.min(d, es - gs + noisy * 0.5);
    if (heat > 0.85 && hz(u * 2, v * 2) > 0.05) d = Math.min(d, (-2 - 6 * (heat - 0.85)) * Z); // open pools
    let h = 0, col = plateC, em = 0, emT = 0, al = 1, cracked = false;
    if (!cellIn && !(eb < gw + Z && m > -0.12)) { // outside the patch: transparent, a soft scorch, glowing hairline cracks running on into the ground
      al = 0.36 * sm(-0.2, 0.0, m); col = [plateC[0] * 0.55, plateC[1] * 0.5, plateC[2] * 0.5]; h = 0;
      const ext = edgeHash(bid, bnid, sd + 9) < 0.6 ? (1 - sm(0.3 * Z, 1.3 * Z, eb)) * sm(-0.3, -0.02, m) : 0;
      if (ext > 0.02) { em = ext * 0.9; emT = 0.35; h = -1.5 * ext * Z; col = [0.06, 0.04, 0.03]; al = Math.max(al, clamp(ext * 1.4, 0, 1)); }
    } else if (d < 0 || !cellIn) { // molten channel
      cracked = true; const depthIn = cellIn ? -d : 1;
      emT = clamp(heat * 0.6 + 0.4 * sm(0, 8 * Z, depthIn) + 0.15 * tn(u * 3, v * 3), 0, 1) * (0.5 + 0.5 * sm(-0.05, 0.25, m));
      h = (-3 + 0.6 * cr) * Z + 0.3 * (hash2(x, y, sd + 4) - 0.5); col = [0.08, 0.05, 0.04]; em = 1; al = 1;
    } else {
      const edge = sm(0, (5 + 3 * heat) * Z, d); h = Z * (9 * edge + 3.5 * (1 - bf1) + 2.4 * cr + 1.2 * jag(u * 4, v * 4) + 0.5 * jag(u * 12, v * 12)) + 0.8 * (hash2(x, y, sd) - 0.5) + 0.5 * (hash2(x >> 1, y >> 1, sd + 5) - 0.5);
      const fr = fk ? 1 - sm(0.3 * Z, 1.4 * Z, ef) : 0; h -= 2.8 * fr * Z;
      const k = 0.85 + 0.3 * hash2(bid, 2, sd) + 0.22 * cr; col = [plateC[0] * k, plateC[1] * k, plateC[2] * k];
      const dustA = sm(0.1, 0.6, crust(u * 0.5 + 0.3, v * 0.5)) * edge * 0.35; col = col.map((q, kk) => mix(q, P.dust[kk] * 0.55, dustA));
      if (bio === 'frost') { const rime = sm(0.55, 0.95, cr + 0.25 * edge + 0.3 * jag(u * 6, v * 6)) * edge; col = col.map((q, kk) => mix(q, [0.72, 0.8, 0.88][kk], rime * 0.4)); }
      col = col.map(q => q * (1 - 0.6 * fr));
      const spill = Math.exp(-d / ((2 + 3 * heat) * Z)) * (0.2 + 0.8 * heat); // glow spilling onto plate edges and up fractures
      em = spill * 0.5; emT = 0.25 + 0.3 * heat;
      if (fr > 0 && heat > 0.3) { em = Math.max(em, fr * (heat - 0.3) * 1.1); emT = Math.max(emT, 0.35 + 0.3 * heat); }
      al = sm(-0.5 * Z, 1.0 * Z, d + Z); // soft plate rim where it meets transparent ground
    }
    H[i] = h; AL[i] = al;
    R[i] = cracked ? 0.3 : 0.75; A[i * 3] = col[0]; A[i * 3 + 1] = col[1]; A[i * 3 + 2] = col[2];
    const ec = ramp(RAMP, emT); E[i * 3] = ec[0] * em; E[i * 3 + 1] = ec[1] * em; E[i * 3 + 2] = ec[2] * em;
    G[i] = em * (0.25 + 0.75 * emT);
  }
  const res = shade({ w: N, h: N, H, A, R, wrap: false, str: 1.0, amb: 0.45, ao: [[1, 0.12], [2 * Z, 0.35], [6 * Z, 0.12], [18 * Z, 0.04]], aoCap: 4 * Z, shLen: 30 * Z, shSoft: 0.15, shStr: 0.8, spec: 0.08, E, alpha: AL });
  const gc = new Uint8ClampedArray(S * 4); const Gb = boxBlur(G, N, N, Z, false, 1);
  for (let i = 0; i < S; i++) { const g = 255 * clamp(Gb[i] * AL[i], 0, 1); gc[i * 4] = gc[i * 4 + 1] = gc[i * 4 + 2] = g; gc[i * 4 + 3] = 255; }
  return [toCanvas(res.rgba, N, N), toCanvas(gc, N, N)];
}
/* ---------- ground decor sprites (part 2): acid pools, ice sheets, snow drifts, basalt flow texture, grass tufts, resin, clumps, bones ---------- */
function fieldBake(w, h, fn, o) { // fn(F, i, x, y) fills F.H, F.A (rgb), F.R, F.AL, F.E (rgb), F.G (glow 0..1) -> { rgba, F }
  const S = w * h, F = { H: new Float32Array(S), A: new Float32Array(S * 3), R: new Float32Array(S).fill(0.8), AL: new Float32Array(S), E: o.emis ? new Float32Array(S * 3) : null, G: o.glow ? new Float32Array(S) : null };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) fn(F, y * w + x, x + 0.5, y + 0.5);
  const res = shade(Object.assign({ w, h, H: F.H, A: F.A, R: F.R, wrap: false, alpha: F.AL, E: F.E }, o));
  return { rgba: res.rgba, F };
}
function dropShadow(rgba, AL, w, h, dx, dy, blur, k) { // darken transparent pixels with the blurred, offset silhouette (things that never rotate)
  const M = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const sx = Math.round(x - dx), sy = Math.round(y - dy); if (sx >= 0 && sy >= 0 && sx < w && sy < h) M[y * w + x] = AL[sy * w + sx]; }
  const B = boxBlur(M, w, h, blur, false, 2);
  for (let i = 0; i < w * h; i++) { const a = rgba[i * 4 + 3] / 255, s = clamp(B[i] * k, 0, 1) * (1 - a); if (s <= 0) continue; const na = a + s; for (let c = 0; c < 3; c++) rgba[i * 4 + c] = (rgba[i * 4 + c] * a + 6 * s) / na; rgba[i * 4 + 3] = 255 * na; }
  return rgba;
}
const glowCanvas = (G, w, h) => { const d = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255 * clamp(G[i], 0, 1); d[i * 4 + 3] = 255; } return toCanvas(d, w, h); };
const hexC = h => [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16) / 255);
const POOL = { hive: { deep: hexC('#6a3a04'), mid: hexC('#b07a10'), hi: hexC('#f0b02a'), crust: [0.86, 0.78, 0.5], scum: [0.55, 0.4, 0.12] },
  ash: { deep: hexC('#163c0a'), mid: hexC('#4fae1e'), hi: hexC('#9cf048'), crust: [0.7, 0.78, 0.55], scum: [0.25, 0.32, 0.12] },
  frost: { deep: hexC('#0e3650'), mid: hexC('#3a8ab0'), hi: hexC('#8adcff'), crust: [0.85, 0.92, 0.97], scum: [0.6, 0.72, 0.8] } };
function bakePool(bio, v) { // acid pool basin: liquid radius 0.28 N, crust lip, wet stain fading out by 0.48 N
  const N = 1024, Z = N / 768, C = N / 2, P = BIO[bio], K = POOL[bio], sd = 700 + v * 37, Rl = 0.28 * N, ang = makeFbm(3, 4, sd), fb = makeFbm(8, 5, sd + 1), fn = makeFbm(40, 3, sd + 2), crust = makeVor(48, sd + 3, 1), rip = makeFbm(14, 3, sd + 4);
  const rb = rng(sd), bubs = []; for (let k = 0; k < 14; k++) { const a = rb() * TAU, d = Math.sqrt(rb()) * Rl * 0.8; bubs.push([C + Math.cos(a) * d, C + Math.sin(a) * d, (2 + rb() * 7) * (k < 4 ? 1.6 : 1) * Z]); }
  return fieldBake(N, N, (F, i, x, y) => {
    const dx = x - C, dy = y - C, a = Math.atan2(dy, dx), u = x / N, vv = y / N, pr = 1 + 0.16 * ang(0.5 + 0.25 * Math.cos(a), 0.5 + 0.25 * Math.sin(a)) + 0.03 * fb(u, vv), rn = Math.hypot(dx, dy) / (Rl * pr);
    let h, col, rough = 0.85, al = 1, g = 0, e = 0;
    if (rn < 1) { // liquid
      const dep = sm(1, 0.25, rn), rp = rip(u, vv);
      h = -6 - 0.25 * rp; col = [0, 1, 2].map(c => mix(mix(K.hi[c], K.mid[c], sm(0.75, 1, 1 - rn) * 0 + dep * 0.6), K.deep[c], dep * dep * 0.85));
      const sc = sm(0.25, 0.5, fn(u * 0.5, vv * 0.5) + 0.3 * sm(0.75, 1, rn)) * sm(0.55, 1, rn); col = col.map((q, c) => mix(q, K.scum[c], sc * 0.7)); h += sc * 1.2 * (0.5 + fn(u, vv)); rough = mix(0.04, 0.6, sc);
      for (const [bx, by, br] of bubs) { const d = Math.hypot(x - bx, y - by) / br; if (d < 1) { h += Math.sqrt(1 - d * d) * br * 0.7; col = col.map((q, c) => mix(q, K.hi[c], 0.35)); rough = 0.02; } }
      g = (0.45 + 0.55 * dep) * (1 - sc * 0.6); e = 0.04 * g; col = col.map(q => q * 0.72);
    } else if (rn < 1.3) { // mineral crust lip
      const t = (rn - 1) / 0.3, o = crust(u * 48, vv * 48), cell = sm(0.0, 0.12, o.e), lip = Math.exp(-(((t - 0.25) / 0.3) ** 2));
      h = -2 + 5 * lip + 1.6 * cell * lip + 1.2 * fb(u * 3, vv * 3) + 0.3 * (hash2(x | 0, y | 0, sd) - 0.5);
      const ck = sm(0.9, 0.2, t) * (0.6 + 0.4 * cell); col = [0, 1, 2].map(c => mix(P.base[c] * 0.55, K.crust[c] * (0.75 + 0.25 * hash2(o.id, 0, sd)), ck));
      if (t < 0.12) { col = col.map((q, c) => mix(q, K.mid[c] * 0.5, sm(0.12, 0, t))); g = 0.25 * sm(0.12, 0, t); }
      rough = mix(0.7, 0.35, ck); al = 1;
    } else { // wet, stained ground fading into the tile
      const t = (rn - 1.3) / 0.45; h = 0.8 * fb(u * 3, vv * 3) + 0.25 * (hash2(x | 0, y | 0, sd + 1) - 0.5); const wet = sm(1, 0, t);
      col = [0, 1, 2].map(c => mix(P.base[c], K.scum[c] * 0.5, 0.25 * wet) * (0.55 + 0.45 * t));
      al = sm(1, 0.35, t + 0.25 * (fn(u, vv) + 0.3)) * sm(N / 2, N / 2 - 10, Math.hypot(dx, dy)); rough = mix(0.85, 0.5, wet);
    }
    F.H[i] = h; F.R[i] = rough; F.AL[i] = al; F.A[i * 3] = col[0]; F.A[i * 3 + 1] = col[1]; F.A[i * 3 + 2] = col[2]; F.G[i] = g;
    if (e) { F.E[i * 3] = K.hi[0] * e; F.E[i * 3 + 1] = K.hi[1] * e; F.E[i * 3 + 2] = K.hi[2] * e; }
  }, { str: 1.2, amb: 0.5, ao: [[1, 0.1], [2 * Z, 0.3], [8 * Z, 0.1], [24 * Z, 0.03]], shLen: 40 * Z, shSoft: 0.15, shStr: 0.8, spec: 0.55, shine: 70, emis: 1, glow: 1 });
}
function bakeIce(v) { // frost ice sheet: radius 0.42 N
  const N = 1024, C = N / 2, sd = 950 + v * 53, ang = makeFbm(3, 4, sd), fb = makeFbm(6, 5, sd + 1), crk = makeVor(9, sd + 2, 0.9), crk2 = makeVor(26, sd + 3, 0.9), fn = makeFbm(30, 3, sd + 4), mot = makeFbm(12, 4, sd + 5), Rl = 0.4 * N;
  const rb = rng(sd), bub = []; for (let k = 0; k < 260; k++) { const a = rb() * TAU, d = Math.sqrt(rb()) * Rl * 0.9; bub.push([C + Math.cos(a) * d, C + Math.sin(a) * d, 1 + rb() * 3.5]); }
  return fieldBake(N, N, (F, i, x, y) => {
    const dx = x - C, dy = y - C, a = Math.atan2(dy, dx), u = x / N, vv = y / N, pr = 1 + 0.14 * ang(0.5 + 0.25 * Math.cos(a), 0.5 + 0.25 * Math.sin(a)) + 0.04 * fb(u, vv), rn = Math.hypot(dx, dy) / (Rl * pr);
    if (rn > 1.12) { F.AL[i] = 0; return; }
    const deep = sm(1.0, 0.2, rn) * (0.6 + 0.4 * sm(-0.3, 0.4, fb(u, vv))), cl = 0.5 + 0.5 * mot(u, vv);
    let col = [mix(0.62, 0.16, deep) + 0.05 * cl, mix(0.76, 0.32, deep) + 0.05 * cl, mix(0.86, 0.46, deep) + 0.04 * cl], h = -1 + 0.2 * fn(u, vv), rough = 0.04;
    let o = crk(u * 9 + 0.02 * fn(u, vv), vv * 9); const e1 = o.e / 9 * N, c1 = (1 - sm(0.6, 2.4, e1)) * (edgeHash(o.id, o.nid, sd) < 0.75 ? 1 : 0); // big fracture planes: a white sheet down into the ice
    o = crk2(u * 26, vv * 26); const e2 = o.e / 26 * N, c2 = (1 - sm(0.3, 1.2, e2)) * (edgeHash(o.id, o.nid, sd + 1) < 0.4 ? 0.7 : 0) * sm(0.95, 0.5, rn);
    const fr = Math.exp(-e1 / 9) * 0.35 * (edgeHash(o.id, o.nid, sd) < 0.75 ? 1 : 0); // milky fracture haze beside the cracks
    col = col.map((q, c) => mix(q, [0.9, 0.95, 1][c], Math.max(c1 * 0.85, c2 * 0.7, fr))); h += c1 * 0.4 - c2 * 0.3;
    for (let k = 0; k < bub.length; k += 1) { const b = bub[k], d = Math.hypot(x - b[0], y - b[1]) / b[2]; if (d < 1) { col = col.map((q, c) => mix(q, [0.85, 0.93, 1][c], 0.5 * (1 - d))); break; } }
    const snow = sm(0.45, 0.8, fn(u * 0.5 + 0.3, vv * 0.5) + 0.4 * rn - 0.3) * 0.85; // wind-blown snow dusting
    col = col.map((q, c) => mix(q, [0.86, 0.9, 0.95][c], snow)); rough = mix(rough, 0.6, snow); h += snow * 0.8;
    const rim = sm(0.92, 1.02, rn); // frosted, raised rim where the sheet meets the snow
    col = col.map((q, c) => mix(q, [0.88, 0.92, 0.97][c], rim)); h += rim * (2.5 + fn(u * 2, vv * 2)) - sm(1.02, 1.12, rn) * 3; rough = mix(rough, 0.7, rim);
    col = col.map(q => q * 0.84); F.AL[i] = sm(1.12, 1.03, rn); F.H[i] = h; F.R[i] = rough; F.A[i * 3] = col[0]; F.A[i * 3 + 1] = col[1]; F.A[i * 3 + 2] = col[2];
  }, { str: 1.4, amb: 0.55, ao: [[2, 0.2], [8, 0.06]], shLen: 30, shSoft: 0.15, shStr: 0.6, spec: 0.7, shine: 90 });
}
function bakeDrift(v) { // snow drift along +x, baked with the light turned by -0.25 rad (drifts lie at about +0.25 rad)
  const W = 1024, Hh = 384, sd = 980 + v * 29, fb = makeFbm(6, 4, sd), fn = makeFbm(24, 3, sd + 1), rip = makeFbm(8, 3, sd + 2), L0 = GB.L;
  const c = Math.cos(-0.25), s = Math.sin(-0.25); GB.L = [L0[0] * c - L0[1] * s, L0[0] * s + L0[1] * c, L0[2]];
  const res = fieldBake(W, Hh, (F, i, x, y) => {
    const u = x / W - 0.5, w = y / Hh - 0.5, len = 0.46 * (1 + 0.06 * fb(x / W, y / Hh)), ex = u / len; if (Math.abs(ex) > 1) { F.AL[i] = 0; return; }
    const wid = 0.42 * Math.sqrt(1 - ex * ex) * (0.85 + 0.25 * fb(x / W + 0.3, 0.2)), crest = -0.08 * wid + 0.05 * fb(x / W, 0.7) * wid; // crest line, a bit windward
    const t = (w - crest) / wid; if (Math.abs(t) > 1.25) { F.AL[i] = 0; return; }
    const prof = t < 0 ? Math.pow(Math.max(0, 1 + t / 1.2), 1.6) : Math.pow(Math.max(0, 1 - t), 0.7); // gentle windward slope, steep lee
    const hgt = 46 * prof * Math.sqrt(1 - ex * ex), ph = x / W * 60 + 2 * rip(x / W, y / Hh), rr = (ph - Math.floor(ph));
    F.H[i] = hgt + (t < 0 ? 0.8 * rr * prof : 0) + 0.6 * fn(x / W, y / Hh);
    const k = 0.95 + 0.05 * fn(x / W * 2, y / Hh * 2); F.A[i * 3] = 0.86 * k; F.A[i * 3 + 1] = 0.9 * k; F.A[i * 3 + 2] = 0.96 * k; F.R[i] = hash2(x | 0, y | 0, sd) > 0.996 ? 0 : 0.55;
    F.AL[i] = clamp(sm(0, 0.18, prof) * sm(1, 0.85, Math.abs(ex)) * 1.05, 0, 1);
  }, { str: 1.1, amb: 0.5, ao: [[4, 0.1], [16, 0.04]], shLen: 60, shTan: 0.55, shSoft: 0.12, shStr: 0.55, spec: 0.25, shine: 60, sky: 0.5 });
  GB.L = L0; // blue lee shadow: tint the darker pixels
  const d = res.rgba; for (let i = 0; i < W * Hh; i++) { const l = (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 765; if (l < 0.75) { const k = (0.75 - l) * 0.45; d[i * 4] *= 1 - k; d[i * 4 + 1] *= 1 - k * 0.5; } }
  return res;
}
function bakeBasalt() { // tileable 1024 px (= 256 world units) ropy pahoehoe basalt with cooling cracks and glassy sheen
  const N = 1024, sd = 1201, wa = makeFbm(3, 4, sd), wb = makeFbm(3, 4, sd + 1), fb = makeFbm(8, 5, sd + 2), fn = makeFbm(64, 2, sd + 3), crk = makeVor(10, sd + 4, 0.9), crk2 = makeVor(30, sd + 5, 0.9), ves = makeVor(120, sd + 6, 1);
  return fieldBake(N, N, (F, i, x, y) => {
    const u = x / N, v = y / N, wx = u + 0.08 * wa(u, v), wy = v + 0.08 * wb(u, v), lobe = makeBasaltLobe(wx, wy);
    const ph = (wx * 18 + 1.4 * fb(u, v)) + 0.6 * Math.sin(wy * TAU * 4 + 3 * wa(u * 2, v * 2)), rope = Math.pow(0.5 + 0.5 * Math.cos(ph * TAU), 2);
    let h = 3 * fb(u, v) + 1.6 * rope * lobe + 0.3 * fn(u, v), o = crk(wx * 10, wy * 10); const e1 = o.e / 10 * N, c1 = (1 - sm(0.8, 2.2, e1)) * (edgeHash(o.id, o.nid, sd) < 0.7 ? 1 : 0); h -= c1 * 3; h += 0.8 * Math.exp(-e1 / 6);
    o = crk2(wx * 30, wy * 30); const e2 = o.e / 30 * N, c2 = (1 - sm(0.4, 1.1, e2)) * (edgeHash(o.id, o.nid, sd + 1) < 0.4 ? 0.8 : 0); h -= c2 * 1.4;
    o = ves(u * 120, v * 120); const pit = hash2(o.id, 1, sd) < 0.25 ? sm(0.28, 0.12, o.f1) : 0; h -= pit * 1.2;
    const k = 0.85 + 0.3 * hash2(x >> 1, y >> 1, sd) * 0.5 + 0.12 * fb(u * 2, v * 2); let r = 0.1 * k, g = 0.095 * k, b = 0.1 * k;
    const ox = sm(0.2, 0.6, wa(u * 2 + 0.5, v * 2)) * 0.5; r += 0.05 * ox; g += 0.02 * ox; // oxidised patches
    const cr = Math.max(c1, c2); r *= 1 - cr * 0.6; g *= 1 - cr * 0.6; b *= 1 - cr * 0.6;
    F.H[i] = h; F.R[i] = 0.25 + 0.4 * (1 - rope) + 0.2 * cr; F.AL[i] = 1; F.A[i * 3] = r; F.A[i * 3 + 1] = g; F.A[i * 3 + 2] = b;
  }, { wrap: true, str: 1.4, amb: 0.45, ao: [[2, 0.3], [6, 0.1]], shLen: 24, shSoft: 0.15, shStr: 0.7, spec: 0.35, shine: 45 });
}
function makeBasaltLobe(u, v) { return 0.6 + 0.4 * Math.sin(u * 7.3 + v * 3.1) * Math.sin(v * 5.7 - u * 2.3); }
function bakeTufts() { // 8 dry alien grass tufts, 128 px cells (≈ 32 world units each), not rotated at runtime
  const CW = 160, cols = 8, out = canvas(CW * cols, CW), og = out.getContext('2d'), r = rng(1301);
  for (let n = 0; n < cols; n++) {
    const c = canvas(CW, CW), g = c.getContext('2d'), sh = canvas(CW, CW), sg = sh.getContext('2d'), nb = 9 + (r() * 9 | 0), hue = n / cols;
    const blades = []; for (let k = 0; k < nb; k++) { const a = -Math.PI / 2 + (k / (nb - 1) - 0.5) * (1.6 + r() * 0.8) + (r() - 0.5) * 0.3, l = CW * (0.24 + r() * 0.2), bx = CW / 2 + (r() - 0.5) * 12, by = CW * 0.62 + (r() - 0.5) * 8, bend = (r() - 0.5) * 0.9, w = 2.2 + r() * 2.5; blades.push({ a, l, bx, by, bend, w, t: r() }); }
    blades.sort((p, q) => p.by - q.by);
    const path = (gx, b, ox, oy, wk) => { const tx = b.bx + Math.cos(b.a + b.bend) * b.l, ty = b.by + Math.sin(b.a + b.bend) * b.l, mx = b.bx + Math.cos(b.a) * b.l * 0.55, my = b.by + Math.sin(b.a) * b.l * 0.55, nx = -Math.sin(b.a) * b.w * wk, ny = Math.cos(b.a) * b.w * wk;
      gx.beginPath(); gx.moveTo(b.bx + nx + ox, b.by + ny + oy); gx.quadraticCurveTo(mx + nx * 0.6 + ox, my + ny * 0.6 + oy, tx + ox, ty + oy); gx.quadraticCurveTo(mx - nx * 0.6 + ox, my - ny * 0.6 + oy, b.bx - nx + ox, b.by - ny + oy); gx.closePath(); };
    sg.fillStyle = '#000'; for (const b of blades) { path(sg, b, 7, 9, 0.9); sg.fill(); }
    g.filter = 'blur(3px)'; g.globalAlpha = 0.45; g.drawImage(sh, 0, 0); g.filter = 'none'; g.globalAlpha = 1;
    g.fillStyle = 'rgba(30,18,8,.5)'; g.beginPath(); g.ellipse(CW / 2 + 2, CW * 0.63, 14, 6, 0, 0, TAU); g.fill();
    for (const b of blades) { const dry = clamp(b.t + hue * 0.4 - 0.1, 0, 1), base = [mix(118, 205, dry), mix(116, 178, dry), mix(52, 92, dry)], lit = Math.cos(b.a + b.bend + 2.2) * 0.5 + 0.5; // blades facing the top-left light are brighter
      const gr = g.createLinearGradient(b.bx, b.by, b.bx + Math.cos(b.a) * b.l, b.by + Math.sin(b.a) * b.l); gr.addColorStop(0, `rgb(${base.map(q => q * 0.45 | 0)})`); gr.addColorStop(0.5, `rgb(${base.map(q => q * (0.75 + 0.35 * lit) | 0)})`); gr.addColorStop(1, `rgb(${base.map(q => Math.min(255, q * (0.95 + 0.4 * lit)) | 0)})`);
      path(g, b, 0, 0, 1); g.fillStyle = gr; g.fill(); path(g, b, -0.4, -0.5, 0.25); g.fillStyle = `rgba(255,240,190,${0.18 + 0.25 * lit})`; g.fill(); }
    og.drawImage(c, n * CW, 0);
  }
  return out;
}
function bakeResin(v) { // glossy amber resin blob, 256 px, radius 0.36
  const N = 256, C = N / 2, sd = 1401 + v * 17, ang = makeFbm(3, 3, sd), fb = makeFbm(6, 4, sd + 1), R0 = 0.34 * N, rb = rng(sd), bub = []; for (let k = 0; k < 9; k++) { const a = rb() * TAU, d = Math.sqrt(rb()) * R0 * 0.7; bub.push([C + Math.cos(a) * d, C + Math.sin(a) * d, 2 + rb() * 6]); }
  const res = fieldBake(N, N, (F, i, x, y) => {
    const dx = x - C, dy = y - C, a = Math.atan2(dy, dx), rn = Math.hypot(dx, dy) / (R0 * (1 + 0.18 * ang(0.5 + 0.25 * Math.cos(a), 0.5 + 0.25 * Math.sin(a)))); if (rn > 1.05) return;
    const z = Math.sqrt(Math.max(0, 1 - rn * rn)); let col = [mix(0.45, 0.95, z * 0.8), mix(0.2, 0.55, z * 0.8), mix(0.03, 0.1, z)]; F.H[i] = z * 26 + 1.2 * fb(x / N, y / N);
    for (const b of bub) { const d = Math.hypot(x - b[0], y - b[1]) / b[2]; if (d < 1) { col = col.map((q, c) => q * (0.55 + 0.45 * d)); break; } }
    F.AL[i] = sm(1.05, 0.97, rn); F.R[i] = 0.03; F.A[i * 3] = col[0]; F.A[i * 3 + 1] = col[1]; F.A[i * 3 + 2] = col[2]; F.E[i * 3] = 0.12 * z; F.E[i * 3 + 1] = 0.05 * z;
  }, { str: 1.0, amb: 0.5, ao: [[3, 0.15]], spec: 1.2, shine: 120, emis: 1 });
  return dropShadow(res.rgba, res.F.AL, N, N, 7, 9, 6, 0.55);
}
function bakeClumps(bio) { // 8 small biome clumps per biome, cell 160 (≈ 40 world units): lichen rosettes / soot burns / ice crystals
  const CW = 160, cols = 8, out = canvas(CW * cols, CW), og = out.getContext('2d');
  for (let n = 0; n < cols; n++) {
    const sd = 1500 + n * 31 + BIO[bio].seed, r = rng(sd), C = CW / 2, lobes = [], fb = makeFbm(6, 4, sd), fn = makeFbm(30, 2, sd + 1);
    if (bio === 'hive') for (let k = 0; k < 7 + n; k++) { const a = r() * TAU, d = r() * 26; lobes.push([C + Math.cos(a) * d, C + Math.sin(a) * d, 7 + r() * 10]); }
    if (bio === 'frost') for (let k = 0; k < 5 + (n % 4); k++) { const a = n * 0.7 + k / 5 * TAU + r() * 0.5, l = 18 + r() * 30, w = 4 + r() * 5; lobes.push([a, l, w, r()]); }
    const res = fieldBake(CW, CW, (F, i, x, y) => {
      const dx = x - C, dy = y - C, rr = Math.hypot(dx, dy), u = x / CW, v = y / CW;
      if (bio === 'hive') { let best = 0, bk = 0; for (const [lx, ly, lr] of lobes) { const d = Math.hypot(x - lx, y - ly) / lr; if (d < 1) { const z = Math.sqrt(1 - d * d); if (z > best) { best = z; bk = lr; } } } if (best <= 0) return;
        const ring = 0.5 + 0.5 * Math.sin(best * 9 + fb(u, v) * 4), ol = n % 2 ? [0.42, 0.5, 0.17] : [0.62, 0.4, 0.15]; F.H[i] = best * 4 + ring * 0.6 + fn(u, v) * 0.5; F.AL[i] = sm(0, 0.15, best);
        const k = 0.7 + 0.45 * best + 0.1 * ring; F.A[i * 3] = ol[0] * k; F.A[i * 3 + 1] = ol[1] * k; F.A[i * 3 + 2] = ol[2] * k * (best > 0.8 ? 1.6 : 1); F.R[i] = 0.7; }
      else if (bio === 'ash') { const a = Math.atan2(dy, dx), rn = rr / (C * 0.85 * (1 + 0.3 * fb(0.5 + 0.3 * Math.cos(a), 0.5 + 0.3 * Math.sin(a)))); if (rn > 1) return; const t = 1 - rn;
        F.AL[i] = clamp(t * 1.6, 0, 0.9); F.H[i] = fn(u, v) * 1.2 + (hash2(x | 0, y | 0, sd) > 0.9 ? 1.2 : 0); const pale = rn > 0.75 && fn(u * 2, v * 2) > 0.2 ? 0.25 : 0;
        F.A[i * 3] = 0.05 + pale + 0.03 * fb(u, v); F.A[i * 3 + 1] = 0.045 + pale; F.A[i * 3 + 2] = 0.045 + pale; F.R[i] = 0.9; if (hash2(x >> 1, y >> 1, sd + 2) > 0.985) { F.A[i * 3] = 0.6; F.A[i * 3 + 1] = 0.22; F.A[i * 3 + 2] = 0.05; } }
      else { let best = -1, lit = 0; const a = Math.atan2(dy, dx); for (const [la, l, w] of lobes) { let da = a - la; da = Math.atan2(Math.sin(da), Math.cos(da)); const along = rr * Math.cos(da), across = rr * Math.sin(da); if (along < 0 || along > l) continue; const half = w * (1 - along / l); if (Math.abs(across) > half) continue;
          const z = (l - along) * 0.6 + (half - Math.abs(across)) * 1.6; if (z > best) { best = z; lit = across; } } if (best < 0) return;
        F.H[i] = best; F.AL[i] = 1; F.A[i * 3] = 0.62; F.A[i * 3 + 1] = 0.78; F.A[i * 3 + 2] = 0.9; F.R[i] = 0.05; }
    }, bio === 'frost' ? { str: 0.9, amb: 0.5, spec: 1.1, shine: 80, ao: [[2, 0.1]] } : { str: 1.0, amb: 0.45, ao: [[2, 0.2], [5, 0.05]], spec: 0.08 });
    if (bio !== 'ash') dropShadow(res.rgba, res.F.AL, CW, CW, 5, 7, 4, 0.5);
    og.putImageData(new ImageData(res.rgba, CW, CW), n * CW, 0);
  }
  return out;
}
function bakeBones(v) { // a bleached skeleton (spine + ribs + skull) along +x, 1024 x 512 (≈ 160 x 80 world units); its shadow is drawn at runtime
  const W = 1024, Hh = 512, sd = 1700 + v * 13, r = rng(sd), fb = makeFbm(10, 4, sd), fn = makeFbm(60, 2, sd + 1), caps = [], cy = Hh / 2, n = 15 + (v ? 3 : 0), bend = v ? -0.25 : 0.18;
  const at = t => [W * (0.1 + 0.68 * t), cy + Math.sin(t * Math.PI) * bend * Hh * 0.4];
  for (let k = 0; k <= n; k++) { const [x, y] = at(k / n); caps.push([x, y, x, y, k > n - 3 ? 7 : 11, 1]); } // vertebrae
  for (let k = 2; k < n - 3; k++) { if (v && k === 6) continue; const [x, y] = at(k / n), sz = 120 * Math.sin((k / n) * Math.PI) + 40; for (const s of [-1, 1]) { if (r() < 0.12) continue; let px = x, py = y; const brk = r() < 0.2 ? 0.55 : 1;
      for (let j = 1; j <= 6 * brk; j++) { const t = j / 6, nx = x - 34 * t * t - 6 * t, ny = y + s * sz * (0.2 + 0.8 * Math.sin(t * Math.PI / 2)); caps.push([px, py, nx, ny, 5.5 * (1 - 0.35 * t), 0]); px = nx; py = ny; } } }
  const [hx, hy] = at(1); // skull
  return fieldBake(W, Hh, (F, i, x, y) => {
    let best = -1, kind = 0;
    for (const [ax, ay, bx, by, rad, vk] of caps) { const ex = bx - ax, ey = by - ay, ll = ex * ex + ey * ey, t = ll ? clamp(((x - ax) * ex + (y - ay) * ey) / ll, 0, 1) : 0, d = Math.hypot(ax + ex * t - x, ay + ey * t - y); if (d < rad) { const z = Math.sqrt(rad * rad - d * d) * (vk ? 1 : 0.8) + (vk ? 2 : 0); if (z > best) { best = z; kind = vk; } } }
    const sx = (x - hx - 34) / 46, sy = (y - hy) / 36, sr = Math.hypot(sx, sy); if (sr < 1) { const z = Math.sqrt(1 - sr * sr) * 30 + 4; const eye = Math.hypot((x - hx - 52) / 9, (Math.abs(y - hy) - 14) / 9) < 1; const zz = eye ? z - 14 : z; if (zz > best) { best = zz; kind = eye ? 3 : 2; } }
    const jaw = Math.hypot((x - hx - 78) / 22, (y - hy) / 26); if (jaw < 1 && best < 14) { best = 14 * Math.sqrt(1 - jaw * jaw); kind = 2; }
    if (best < 0) return; const u = x / W, vv = y / Hh, stain = sm(0.1, 0.6, fb(u, vv)), k = 0.82 + 0.18 * fn(u, vv);
    let col = [0.9 * k, 0.86 * k, 0.76 * k]; col = col.map((q, c) => mix(q, [0.48, 0.36, 0.24][c], stain * 0.55)); if (kind === 3) col = [0.08, 0.06, 0.05];
    if (hash2(x >> 1, y >> 1, sd) > 0.97) col = col.map(q => q * 0.7);
    F.H[i] = best + 0.6 * fn(u * 2, vv * 2) - (fb(u * 4, vv * 4) > 0.55 ? 1.2 : 0); F.AL[i] = clamp(best * 0.8, 0, 1); F.R[i] = 0.55; F.A[i * 3] = col[0]; F.A[i * 3 + 1] = col[1]; F.A[i * 3 + 2] = col[2];
  }, { str: 0.8, amb: 0.55, ao: [[2, 0.2], [6, 0.08]], shLen: 30, shSoft: 0.15, shStr: 0.5, spec: 0.15, shine: 30 });
}
/* ---------- nest decor: sinkhole maw, tentacle strip, spore stalk bulbs + stem, ash creep membrane, ember ---------- */
function bakeMaw() { // 1024 px = 3.6 maw radii: pushed-up crater rim, wet flesh lips with folds, 14 inward teeth, black throat
  const N = 1024, C = N / 2, R = N / 3.6, sd = 2101, fb = makeFbm(6, 5, sd), fn = makeFbm(40, 3, sd + 1), ang = makeFbm(3, 4, sd + 2), rays = makeFbm(16, 3, sd + 3), chunk = makeVor(30, sd + 4, 1), NT = 14, ph = 0.13;
  const res = fieldBake(N, N, (F, i, x, y) => {
    const dx = x - C, dy = y - C, a = Math.atan2(dy, dx), u = x / N, v = y / N, pr = 1 + 0.06 * ang(0.5 + 0.25 * Math.cos(a), 0.5 + 0.25 * Math.sin(a)), r = Math.hypot(dx, dy) / pr, rn = r / R;
    if (rn > 1.8) return;
    let h, col, rough = 0.85, al = 1;
    if (rn > 1.18) { // crater rim of torn ground
      const t = (rn - 1.18) / 0.62, ry = Math.max(0, rays(0.5 + 0.3 * Math.cos(a), 0.5 + 0.3 * Math.sin(a)));
      h = 26 * Math.exp(-(((rn - 1.3) / 0.16) ** 2)) + 14 * ry * sm(1.8, 1.25, rn) + 4 * fb(u * 2, v * 2) + 1.2 * fn(u, v);
      const o = chunk(u * 30, v * 30), ck = hash2(o.id, 1, sd) < 0.3 * sm(1.75, 1.3, rn) ? sm(0.02, 0.12, o.e) : 0; h += ck * (5 + 6 * hash2(o.id, 2, sd));
      const k = 0.8 + 0.25 * fb(u * 3, v * 3) + 0.08 * (hash2(x | 0, y | 0, sd) - 0.5); col = [0.44 * k, 0.27 * k, 0.2 * k];
      col = col.map((q, c) => mix(q, [0.26, 0.08, 0.1][c], sm(1.45, 1.18, rn) * 0.6)); // stained red near the lips
      if (ck > 0.1) col = col.map(q => q * 0.75);
      al = sm(1.8, 1.5, rn + 0.1 * fb(u * 2, v * 2)) ; if (rn > 1.45) al = Math.max(al * 0.9, ry * sm(1.8, 1.45, rn));
    } else if (rn > 0.86) { // flesh lips, radial folds
      const t = (rn - 0.86) / 0.32, fold = Math.cos(a * 18 + 2.5 * fb(u, v)) * 0.5 + 0.5, fine = Math.cos(a * 61 + 6 * fn(u, v));
      h = 22 * Math.sin(Math.PI * t) ** 0.7 + 5 * fold * Math.sin(Math.PI * t) + 0.8 * fine + 1.2 * fn(u * 2, v * 2);
      const m = 0.5 + 0.5 * fb(u * 4, v * 4); col = [mix(0.42, 0.75, m) * (0.8 + 0.25 * fold), mix(0.05, 0.14, m), mix(0.1, 0.22, m)]; rough = 0.25;
      if (fn(u * 3, v * 3) > 0.35) { col = col.map((q, c) => mix(q, [0.85, 0.42, 0.5][c], 0.35)); rough = 0.12; } // slimy patches
    } else if (rn > 0.47) { // gum + teeth
      let tooth = 0; for (let k = 0; k < NT; k++) { const ta = (k / NT) * TAU + ph; let da = a - ta; da = Math.atan2(Math.sin(da), Math.cos(da)); const tt = (rn - 0.47) / 0.42, hw = 0.11 * tt * (0.9 + 0.2 * hash2(k, 3, sd)); const q = Math.abs(da) * rn / (hw + 1e-4); if (q < 1) tooth = Math.max(tooth, (1 - q * q) * (0.4 + 0.6 * tt)); }
      h = -10 * sm(0.86, 0.47, rn) + 3 * fn(u * 2, v * 2); col = [0.3, 0.03, 0.07]; rough = 0.2;
      if (tooth > 0) { h += 26 * Math.sqrt(tooth); const yel = sm(0.86, 0.6, rn); col = [mix(0.55, 0.92, tooth) * mix(1, 0.92, yel), mix(0.45, 0.86, tooth) * mix(1, 0.85, yel), mix(0.35, 0.74, tooth) * mix(1, 0.7, yel)]; rough = 0.35; if (hash2(x >> 1, y >> 1, sd + 5) > 0.97) col = col.map(q => q * 0.8); }
    } else { // throat
      const t = rn / 0.47; h = -10 - 70 * (1 - t) ** 0.6 + 2 * Math.cos(rn * 60 + 4 * fb(u, v)) * t; const k = t * t; col = [0.28 * k + 0.01, 0.02 * k, 0.04 * k]; rough = mix(0.97, 0.2, sm(0.3, 1, t));
    }
    F.H[i] = h; F.R[i] = rough; F.AL[i] = al; F.A[i * 3] = col[0]; F.A[i * 3 + 1] = col[1]; F.A[i * 3 + 2] = col[2];
  }, { str: 1.2, amb: 0.45, ao: [[1, 0.1], [3, 0.3], [10, 0.1], [30, 0.03]], shLen: 60, shSoft: 0.12, shStr: 0.85, spec: 0.8, shine: 60 });
  return toCanvas(res.rgba, N, N);
}
function bakeTentacle() { // 512 x 192: row 0 = a tapered fleshy tentacle along +x (base left), lit from straight above so it can turn; row 1 = its soft shadow
  const W = 512, Hh = 96, sd = 2201, fn = makeFbm(30, 3, sd), L0 = GB.L; GB.L = [-0.18, -0.24, 0.95].map((q, _, a) => q / Math.hypot(...a));
  const hw = x => 34 * Math.pow(1 - x / W, 0.8) + 3;
  const res = fieldBake(W, Hh, (F, i, x, y) => {
    const w = hw(x), dy = (y - Hh / 2) / w; if (Math.abs(dy) >= 1 || x > W - 2) return;
    const z = Math.sqrt(1 - dy * dy), ring = Math.cos(x * 0.5 + 1.5 * fn(x / W, y / Hh)) * 0.5 + 0.5, suck = dy > 0.15 && dy < 0.75 ? Math.max(0, 1 - Math.hypot(((x % 22) - 11) / 6, (dy - 0.45) * w / 6)) : 0;
    F.H[i] = z * w * 0.8 + ring * 1.5 * z - suck * 4; F.AL[i] = sm(1, 0.85, Math.abs(dy)); F.R[i] = 0.2;
    const k = 0.8 + 0.2 * ring; let col = [0.72 * k, 0.16 * k, 0.3 * k]; col = col.map((q, c) => mix(q, [0.4, 0.05, 0.12][c], sm(0.3, 1, Math.abs(dy)) * 0.5)); if (suck > 0) col = col.map((q, c) => mix(q, [0.95, 0.65, 0.7][c], suck * 0.7));
    F.A[i * 3] = col[0]; F.A[i * 3 + 1] = col[1]; F.A[i * 3 + 2] = col[2];
  }, { str: 0.9, amb: 0.5, ao: [[2, 0.2]], spec: 0.9, shine: 50 });
  GB.L = L0;
  const out = canvas(W, Hh * 2), g = out.getContext('2d'); g.putImageData(new ImageData(res.rgba, W, Hh), 0, 0);
  const M = new Float32Array(W * Hh); for (let i = 0; i < W * Hh; i++) M[i] = res.F.AL[i]; const B = boxBlur(M, W, Hh, 5, false, 2), d = new Uint8ClampedArray(W * Hh * 4);
  for (let i = 0; i < W * Hh; i++) { d[i * 4] = 8; d[i * 4 + 1] = 4; d[i * 4 + 2] = 4; d[i * 4 + 3] = 255 * clamp(B[i] * 0.55, 0, 1); }
  g.putImageData(new ImageData(d, W, Hh), 0, Hh); return out;
}
function bakeBulbs() { // 768 x 256: live spore bulb, dead bulb, live glow mask (grey); then a 256 x 64 stem strip below (row 2 of a 1024-wide canvas)
  const CW = 256, C = CW / 2, R0 = 0.42 * CW, out = canvas(CW * 4, CW), og = out.getContext('2d');
  for (let n = 0; n < 2; n++) {
    const dead = n === 1, sd = 2301 + n, fb = makeFbm(6, 4, sd), fn = makeFbm(24, 3, sd + 1), vein = makeVor(7, sd + 2, 0.9);
    const res = fieldBake(CW, CW, (F, i, x, y) => {
      const dx = x - C, dy = y - C, a = Math.atan2(dy, dx), u = x / CW, v = y / CW, rr = R0 * (1 + (dead ? 0.12 : 0.05) * fb(0.5 + 0.3 * Math.cos(a), 0.5 + 0.3 * Math.sin(a))), rn = Math.hypot(dx, dy) / rr; if (rn > 1.04) return;
      const z = Math.sqrt(Math.max(0, 1 - rn * rn)), o = vein(u * 7 + 0.2 * fn(u, v), v * 7), ve = 1 - sm(0.01, 0.05, o.e);
      let h = z * rr * 0.75 + 1.5 * fn(u, v) + ve * 2.5, col, rough = 0.15, e = null, gl = 0;
      if (!dead) { const core = Math.pow(z, 1.5); col = [mix(0.1, 0.62, core), mix(0.28, 0.95, core), mix(0.04, 0.3, core)]; col = col.map((q, c) => mix(q, [0.1, 0.22, 0.03][c], ve * 0.8)); e = [0.25 * core * (1 - ve), 0.45 * core * (1 - ve), 0.08 * core]; gl = core * (1 - 0.6 * ve); }
      else { const wr = Math.cos(a * 9 + rn * 14 + 3 * fb(u, v)) * 0.5 + 0.5; h += -3 * wr * z; col = [0.3 + 0.08 * wr, 0.24 + 0.06 * wr, 0.15]; rough = 0.7; }
      F.H[i] = h; F.AL[i] = sm(1.04, 0.97, rn); F.R[i] = rough; F.A[i * 3] = col[0]; F.A[i * 3 + 1] = col[1]; F.A[i * 3 + 2] = col[2]; if (e) { F.E[i * 3] = e[0]; F.E[i * 3 + 1] = e[1]; F.E[i * 3 + 2] = e[2]; } F.G[i] = gl;
    }, { str: 1.0, amb: 0.5, ao: [[2, 0.15], [6, 0.05]], spec: dead ? 0.1 : 1.0, shine: 70, emis: 1, glow: 1 });
    og.putImageData(new ImageData(res.rgba, CW, CW), n * CW, 0);
    if (!dead) og.drawImage(glowCanvas(res.F.G, CW, CW), 2 * CW, 0);
  }
  { // stem: a fleshy sinew along +x, 256 x 64, top-lit
    const W = 256, Hh = 64, fn = makeFbm(16, 3, 2311), L0 = GB.L; GB.L = [-0.18, -0.24, 0.95].map((q, _, a) => q / Math.hypot(...a));
    const res = fieldBake(W, Hh, (F, i, x, y) => { const w = 20 - 6 * (x / W), dy = (y - Hh / 2) / w; if (Math.abs(dy) >= 1) return; const z = Math.sqrt(1 - dy * dy), sin = Math.cos(dy * 9 + 2 * fn(x / W, y / Hh)) * 0.5 + 0.5;
      F.H[i] = z * w * 0.7 + sin * 1.2; F.AL[i] = sm(1, 0.8, Math.abs(dy)); F.R[i] = 0.45; const k = 0.75 + 0.3 * sin; F.A[i * 3] = 0.43 * k; F.A[i * 3 + 1] = 0.35 * k; F.A[i * 3 + 2] = 0.17 * k; }, { str: 0.9, amb: 0.5, ao: [[2, 0.2]], spec: 0.4, shine: 30 });
    GB.L = L0; og.putImageData(new ImageData(res.rgba, W, Hh), 3 * CW, 0);
  }
  return out;
}
function bakeCreep() { // tileable 2048 px (= 256 world units): purple living membrane, domed cells, pustules, dark-lined cyan veins; + vein glow mask
  const N = 2048, sd = 2401, fb = makeFbm(4, 5, sd), fn = makeFbm(64, 3, sd + 1), wa = makeFbm(4, 3, sd + 2), wb = makeFbm(4, 3, sd + 3), cell = makeVor(22, sd + 4, 0.95), vein = makeVor(5, sd + 5, 0.9), vein2 = makeVor(13, sd + 6, 0.9), pus = makeVor(90, sd + 7, 1);
  const res = fieldBake(N, N, (F, i, x, y) => {
    const u = x / N, v = y / N, wx = u + 0.05 * wa(u, v), wy = v + 0.05 * wb(u, v);
    let o = cell(wx * 22, wy * 22); const ce = o.e / 22 * N, cid = o.id; let h = 6 * sm(0, 30, ce) + 2 * fb(u * 2, v * 2) + 0.6 * fn(u, v);
    const m = hash2(cid, 1, sd); let col = [mix(0.26, 0.42, m), mix(0.12, 0.2, m), mix(0.32, 0.5, m)], rough = 0.3, e = 0, g = 0;
    const groove = 1 - sm(0, 6, ce); h -= groove * 3; col = col.map((q, c) => q * (1 - groove * 0.55));
    o = pus(u * 90, v * 90); if (hash2(o.id, 2, sd) < 0.18) { const pd = Math.max(0, 1 - o.f1 / 0.32); if (pd > 0) { h += pd * pd * 6; col = col.map((q, c) => mix(q, [0.72, 0.5, 0.78][c], pd * 0.6)); rough = 0.1; } }
    o = vein(wx * 5 + 0.08 * fn(u, v), wy * 5); const e1 = o.e / 5 * N, k1 = edgeHash(o.id, o.nid, sd) < 0.8;
    o = vein2(wx * 13, wy * 13); const e2 = o.e / 13 * N, k2 = edgeHash(o.id, o.nid, sd + 1) < 0.45;
    const vw1 = k1 ? 1 - sm(4, 9, e1) : 0, vw2 = k2 ? 1 - sm(2, 5, e2) : 0, vw = Math.max(vw1, vw2 * 0.8);
    if (vw > 0) { h += vw * (k1 && vw1 >= vw2 ? 7 : 4); const core = k1 && vw1 >= vw2 ? 1 - sm(0.5, 3, e1) : 1 - sm(0.3, 1.6, e2); col = col.map((q, c) => mix(q, [0.08, 0.04, 0.1][c], vw * 0.8)); col = col.map((q, c) => mix(q, [0.35, 0.95, 0.9][c], core * 0.85)); e = core * 0.5; g = core; rough = 0.1; }
    F.H[i] = h; F.R[i] = rough; F.AL[i] = 1; F.A[i * 3] = col[0]; F.A[i * 3 + 1] = col[1]; F.A[i * 3 + 2] = col[2]; F.E[i * 3] = 0.3 * e; F.E[i * 3 + 1] = 0.9 * e; F.E[i * 3 + 2] = 0.85 * e; F.G[i] = g;
  }, { wrap: true, str: 1.1, amb: 0.5, ao: [[2, 0.25], [8, 0.08], [24, 0.03]], shLen: 30, shSoft: 0.15, shStr: 0.6, spec: 0.35, shine: 45, emis: 1, glow: 1 });
  return [toCanvas(res.rgba, N, N), glowCanvas(res.F.G, N, N)];
}
function bakeEmber() { // 128 px: a charred clinker with glowing cracks (+ glow mask in the right half)
  const N = 128, C = N / 2, sd = 2501, fb = makeFbm(4, 3, sd), cr = makeVor(5, sd + 1, 0.9);
  const res = fieldBake(N, N, (F, i, x, y) => { const dx = x - C, dy = y - C, a = Math.atan2(dy, dx), rn = Math.hypot(dx, dy) / (N * 0.3 * (1 + 0.25 * fb(0.5 + 0.3 * Math.cos(a), 0.5 + 0.3 * Math.sin(a)))); if (rn > 1.05) return;
    const z = Math.sqrt(Math.max(0, 1 - rn * rn)), o = cr(x / N * 5, y / N * 5), c = 1 - sm(0.01, 0.06, o.e), hot = c * sm(1, 0.3, rn);
    F.H[i] = z * 14 - c * 3; F.AL[i] = sm(1.05, 0.95, rn); F.R[i] = 0.6; F.A[i * 3] = 0.08 + 0.9 * hot; F.A[i * 3 + 1] = 0.06 + 0.35 * hot; F.A[i * 3 + 2] = 0.05 + 0.05 * hot; F.E[i * 3] = 0.9 * hot; F.E[i * 3 + 1] = 0.35 * hot; F.E[i * 3 + 2] = 0.05 * hot; F.G[i] = hot; },
    { str: 1, amb: 0.45, ao: [[2, 0.2]], spec: 0.2, shine: 30, emis: 1, glow: 1 });
  const out = canvas(N * 2, N), g = out.getContext('2d'); g.putImageData(new ImageData(res.rgba, N, N), 0, 0); g.drawImage(glowCanvas(res.F.G, N, N), N, 0); return out;
}
/* ---------- entry ---------- */
window.bake = async (opts = {}) => {
  const only = (opts.only || 'tile,pebbles,crater,scorch,lava,manifest').split(','), biomes = (opts.biomes || 'hive,ash,frost').split(','), out = [], t0 = performance.now();
  const q = +(opts.q || 0.84), log = s => console.log(s + ' ' + ((performance.now() - t0) / 1000).toFixed(1) + 's');
  for (const b of biomes) {
    if (only.includes('tile')) { const T = bakeTile(b, +(opts.tsize || 4096)); out.push({ file: `ground-${b}.webp`, url: webp(T, +(opts.tq || 0.78)) }); log('tile ' + b);
      if (opts.prev) { const c = canvas(1400, 900), g = c.getContext('2d'); g.drawImage(T, -600, -900); out.push({ file: `_prev-tile-${b}-crop.png`, url: c.toDataURL('image/png') });
        const d = canvas(1400, 1400), g2 = d.getContext('2d'); g2.drawImage(T, 0, 0, 1400, 1400); out.push({ file: `_prev-tile-${b}-full.jpg`, url: d.toDataURL('image/jpeg', 0.9) }); } }
    if (only.includes('pebbles')) { out.push({ file: `pebbles-${b}.webp`, url: webp(bakePebbles(b), 0.88) }); log('pebbles ' + b); }
    if (only.includes('crater')) for (let v = 0; v < 3; v++) { out.push({ file: `crater-${b}-${v}.webp`, url: webp(bakeCrater(b, v), q) }); log('crater ' + b + v); }
    if (only.includes('lava')) for (let v = 0; v < 3; v++) { const [c, g] = bakeLava(b, v); out.push({ file: `lava-${b}-${v}.webp`, url: webp(c, q) }, { file: `lavaglow-${b}-${v}.webp`, url: webp(g, 0.8) }); log('lava ' + b + v); }
  }
  if (only.includes('decor')) { // pools per biome, ice + drifts (frost), basalt (ash), tufts + resin (hive), clumps per biome, bones
    const pv = (name, c, bg) => { if (!opts.prev) return; const p = canvas(c.width, c.height), g = p.getContext('2d'); g.fillStyle = bg || '#6e4129'; g.fillRect(0, 0, p.width, p.height); g.drawImage(c, 0, 0); out.push({ file: `_prev-${name}.png`, url: p.toDataURL('image/png') }); };
    const BGc = { hive: '#7a4228', ash: '#3a3634', frost: '#bcc8d2' };
    for (const b of biomes) { for (let v = 0; v < 2; v++) { const r = bakePool(b, v), c = toCanvas(r.rgba, 1024, 1024); out.push({ file: `pool-${b}-${v}.webp`, url: webp(c, q) }); if (b === 'hive') out.push({ file: `poolglow-${v}.webp`, url: webp(glowCanvas(r.F.G, 1024, 1024), 0.8) }); pv(`pool-${b}-${v}`, c, BGc[b]); } log('pools ' + b);
      const cl = bakeClumps(b); out.push({ file: `clumps-${b}.webp`, url: webp(cl, 0.9) }); pv('clumps-' + b, cl, BGc[b]); log('clumps ' + b); }
    if (biomes.includes('frost')) { for (let v = 0; v < 3; v++) { const r = bakeIce(v), c = toCanvas(r.rgba, 1024, 1024); out.push({ file: `ice-${v}.webp`, url: webp(c, q) }); pv('ice-' + v, c, BGc.frost); }
      for (let v = 0; v < 3; v++) { const r = bakeDrift(v), c = toCanvas(r.rgba, 1024, 384); out.push({ file: `drift-${v}.webp`, url: webp(c, q) }); pv('drift-' + v, c, BGc.frost); } log('ice + drifts'); }
    if (biomes.includes('ash')) { const r = bakeBasalt(), c = toCanvas(r.rgba, 1024, 1024); out.push({ file: 'basalt.webp', url: webp(c, q) }); pv('basalt', c); log('basalt'); }
    if (biomes.includes('hive')) { const t = bakeTufts(); out.push({ file: 'tufts.webp', url: webp(t, 0.9) }); pv('tufts', t, BGc.hive);
      for (let v = 0; v < 3; v++) { const c = toCanvas(bakeResin(v), 256, 256); out.push({ file: `resin-${v}.webp`, url: webp(c, 0.9) }); pv('resin-' + v, c, BGc.hive); } log('tufts + resin'); }
    for (let v = 0; v < 2; v++) { const r = bakeBones(v), c = toCanvas(r.rgba, 1024, 512); out.push({ file: `bones-${v}.webp`, url: webp(c, 0.88) }); pv('bones-' + v, c); } log('bones');
  }
  if (only.includes('nestdeco')) {
    const pv = (name, c, bg) => { if (!opts.prev) return; const p = canvas(c.width, c.height), g = p.getContext('2d'); g.fillStyle = bg || '#6e4129'; g.fillRect(0, 0, p.width, p.height); g.drawImage(c, 0, 0); out.push({ file: `_prev-${name}.png`, url: p.toDataURL('image/png') }); };
    const m = bakeMaw(); out.push({ file: 'maw.webp', url: webp(m, q) }); pv('maw', m); log('maw');
    const t = bakeTentacle(); out.push({ file: 'mawtent.webp', url: webp(t, 0.9) }); pv('mawtent', t); log('tentacle');
    const b = bakeBulbs(); out.push({ file: 'bulbs.webp', url: webp(b, 0.9) }); pv('bulbs', b); log('bulbs');
    const e = bakeEmber(); out.push({ file: 'ember.webp', url: webp(e, 0.9) }); pv('ember', e, '#222');
    if (biomes.includes('ash')) { const [c, gl] = bakeCreep(); out.push({ file: 'creep.webp', url: webp(c, 0.8) }, { file: 'creepglow.webp', url: webp(gl, 0.8) }); if (opts.prev) { const p = canvas(1024, 1024); p.getContext('2d').drawImage(c, 0, 0); out.push({ file: '_prev-creep.png', url: p.toDataURL('image/png') }); } log('creep'); }
  }
  if (only.includes('scorch')) out.push({ file: 'scorch.webp', url: webp(bakeScorch(), 0.86) });
  if (only.includes('manifest')) out.push({ file: 'ground.json', json: { tile: { size: 4096, world: 512 }, pebbles: { cols: 8, rows: 4, cell: 192, worldPerCell: 24 }, crater: { variants: 3, radiusFrac: 0.4, size: 1024 }, lava: { variants: 3, size: 1536 }, scorch: 512, biomes: ['hive', 'ash', 'frost'] } });
  return out;
};
