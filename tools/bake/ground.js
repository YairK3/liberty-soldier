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
function bakeTile(bio) {
  const P = BIO[bio], N = 2048, S = N * N, sd = P.seed, H = new Float32Array(S), A = new Float32Array(S * 3), R = new Float32Array(S), C = new Float32Array(S);
  const macro = makeFbm(2, 4, sd + 1), damp = makeFbm(7, 6, sd + 2, 0.55), dust = makeFbm(5, 6, sd + 3, 0.55), bump = makeFbm(6, 7, sd + 4, 0.55), wa = makeFbm(5, 4, sd + 5), wb = makeFbm(5, 4, sd + 6);
  const jag = makeFbm(48, 2, sd + 7), crk = makeVor(7, sd + 8), crk2 = makeVor(19, sd + 9), cmask = makeFbm(3, 3, sd + 10), clod = makeVor(220, sd + 11, 1), mid = makeFbm(32, 3, sd + 12), wid = makeFbm(12, 3, sd + 13);
  const rip = makeFbm(4, 3, sd + 14), ice = makeFbm(3, 4, sd + 15), icec = makeVor(16, sd + 16), flake = makeVor(90, sd + 17, 1), mwa = makeFbm(20, 3, sd + 18), mwb = makeFbm(20, 3, sd + 19), brk = makeFbm(16, 3, sd + 21), mot = makeFbm(12, 5, sd + 22, 0.6), fine = makeFbm(256, 2, sd + 23);
  const crackW = bio === 'hive' ? [0.9, 1.5] : bio === 'ash' ? [0.8, 1.0] : [0.5, 0.7], keep1 = bio === 'hive' ? 0.7 : bio === 'ash' ? 0.45 : 0, keep2 = bio === 'hive' ? 0.55 : bio === 'ash' ? 0.4 : 0;
  const CC = bio === 'hive' ? [0.2, 0.1, 0.06] : bio === 'ash' ? [0.06, 0.05, 0.05] : [0.3, 0.36, 0.44];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, u = (x + 0.5) / N, v = (y + 0.5) / N;
    const jg = jag(u, v), jg2 = jag(v + 0.37, u + 0.11);
    const wx = u + 0.03 * wa(u, v) + 0.014 * mwa(u, v) + 0.0022 * jg, wy = v + 0.03 * wb(u, v) + 0.014 * mwb(u, v) + 0.0022 * jg2;
    let h = 2.6 * bump(u, v) + 0.8 * mid(u, v) + 0.35 * fine(u, v), c = 0;
    // big crack plates: wiggly, varying width, broken into segments
    let o = crk(wx * 7, wy * 7); const e1 = o.e / 7 * N, k1 = edgeHash(o.id, o.nid, sd) < keep1, cm = cmask(u, v);
    if (k1) { const seg = sm(-0.5, -0.05, brk(u, v)); const ww = (crackW[0] + crackW[1] * (0.5 + 0.5 * wid(u, v))) * seg; if (ww > 0.15) { const t = (1 - sm(ww * 0.45, ww * 0.45 + 1.1, e1)) * sm(0.1, 0.5, ww); c = t; h -= 2.4 * t; h += 0.5 * Math.exp(-e1 / 4) * seg * (1 - t); } }
    o = crk2(wx * 19, wy * 19); const e2 = o.e / 19 * N;
    if (edgeHash(o.id, o.nid, sd + 1) < keep2 && cm > -0.1) { const seg = sm(-0.1, 0.25, brk(u * 2 + 0.5, v * 2)) * sm(-0.1, 0.2, cm); const ww = 0.45 + 0.6 * seg; const t = (1 - sm(ww * 0.5, ww * 0.5 + 0.9, e2)) * seg * 0.85; if (t > c) c = t; h -= 1.3 * t; h += 0.25 * Math.exp(-e2 / 3) * seg * (1 - t); }
    // clods / grain lumps
    o = clod(u * 220, v * 220); const lump = Math.max(0, 1 - o.f1 * 1.6) * sm(-0.2, 0.4, mot(u * 2, v * 2)); const lh = hash2(o.id, 1, sd);
    h += lump * lump * (0.3 + 0.9 * lh) * (bio === 'frost' ? 0.3 : 1);
    const gr = hash2(x, y, sd) - 0.5; h += gr * (bio === 'ash' ? 0.7 : 0.35);
    // colour
    const m = macro(u, v), dm = sm(0.0, 0.5, damp(u, v)), du = sm(0.05, 0.5, dust(u, v)), md = mid(u * 2, v * 2), mo = mot(u, v), sp2 = hash2(x >> 1, y >> 1, sd + 8) - 0.5;
    let r0 = P.base[0], g0 = P.base[1], b0 = P.base[2], rough = 0.88;
    const br = 1 + 0.05 * m + 0.09 * mo + 0.05 * md + 0.07 * gr + 0.06 * sp2 + 0.08 * (lh - 0.5) * lump;
    if (bio === 'hive') {
      r0 *= br; g0 *= br * (1 + 0.05 * mo); b0 *= br * (1 + 0.07 * mo);
      r0 = mix(r0, r0 * 0.74, dm * 0.75); g0 = mix(g0, g0 * 0.7, dm * 0.75); b0 = mix(b0, b0 * 0.72, dm * 0.75); rough -= dm * 0.25;
      r0 = mix(r0, P.dust[0], du * 0.28); g0 = mix(g0, P.dust[1], du * 0.28); b0 = mix(b0, P.dust[2], du * 0.28);
      const hs = hash2(x, y, sd + 5); if (hs < 0.03) { const k = hash2(x, y, sd + 6); r0 *= 0.55 + k * 0.8; g0 *= 0.55 + k * 0.85; b0 *= 0.6 + k * 0.9; }
      r0 *= 1 + 0.05 * gr; g0 *= 1 + 0.06 * gr;
      h -= dm * 0.8;
    } else if (bio === 'ash') {
      // cinder grit: strong speckle, basalt flakes, pale ash dust lying in the low spots
      o = flake(wx * 90, wy * 90); const fl = hash2(o.id, 3, sd), fa = hash2(o.id, 4, sd) * TAU;
      if (fl < 0.24 * sm(-0.35, 0.25, mot(u * 0.5 + 0.2, v * 0.5)) * (1 - sm(-0.15, 0.3, dust(u, v)))) { const bev = sm(0.0, 0.05, o.e), k = 0.6 + fl * 2.2; h += bev * (1.2 + 6 * fl) + bev * 3.5 * (Math.cos(fa) * o.rx + Math.sin(fa) * o.ry); r0 = mix(r0, r0 * k * 0.8, bev); g0 = mix(g0, g0 * k * 0.8, bev); b0 = mix(b0, b0 * k * 0.85, bev); rough = mix(rough, 0.3, bev); }
      const sp = hash2(x >> 1, y >> 1, sd + 5), k = 0.8 + sp * 0.4; r0 *= br * k; g0 *= br * k; b0 *= br * k;
      if (sp > 0.992) { r0 *= 1.8; g0 *= 1.6; b0 *= 1.5; }
      r0 = mix(r0, r0 * 1.25 + 0.015, dm * 0.5); g0 = mix(g0, g0 * 1.05, dm * 0.5); b0 = mix(b0, b0 * 0.92, dm * 0.5); // warm undertone
      const ad = sm(-0.15, 0.35, dust(u, v)) * (0.55 + 0.45 * sm(1.5, -1.5, h)); r0 = mix(r0, P.dust[0], ad * 0.6); g0 = mix(g0, P.dust[1], ad * 0.6); b0 = mix(b0, P.dust[2], ad * 0.6); h = mix(h, h * 0.4, ad);
    } else {
      // packed snow with wind ripples, wind-scoured thin snow over dark rock, ice sheets
      const ph = (u * 46 + v * 17) + 1.6 * rip(u, v) + 0.5 * mwa(u, v), f = ph - Math.floor(ph), saw = f < 0.75 ? f / 0.75 : (1 - f) / 0.25; const ra = sm(-0.1, 0.6, wa(u * 2 + 0.2, v * 2)) * sm(-0.3, 0.3, mot(u, v));
      const sc = sm(0.05, 0.45, dust(u + 0.5, v)); // scoured
      h = h * 0.5 + 2.3 * (0.3 + 0.7 * ra) * saw * saw * (1 - sc) + sc * (1.2 * bump(u * 2, v * 2) + 0.8 * gr);
      r0 *= br; g0 *= br; b0 *= br;
      const rock = sc * sm(-0.2, 0.4, mid(u * 2, v * 2) + 0.4 * (lh - 0.5) * lump); r0 = mix(r0, 0.3, rock * 0.75); g0 = mix(g0, 0.33, rock * 0.75); b0 = mix(b0, 0.38, rock * 0.75);
      r0 = mix(r0, r0 * 0.88, sc * 0.5); g0 = mix(g0, g0 * 0.92, sc * 0.5);
      const iv = ice(u, v), iz = sm(0.235, 0.25, iv), rim = sm(0.2, 0.235, iv) * (1 - iz);
      r0 = mix(r0, 0.86, rim * 0.5); g0 = mix(g0, 0.9, rim * 0.5); b0 = mix(b0, 0.95, rim * 0.5); h += rim * 0.6;
      if (iz > 0) { h = mix(h, 0.15 * bump(u, v) - 0.4, iz); o = icec(wx * 16, wy * 16); const ic = (1 - sm(0.25, 1.0, o.e / 16 * N)) * iz; const deep = sm(0.25, 0.4, iv), cl = 0.5 + 0.5 * mot(u * 2, v * 2);
        r0 = mix(r0, mix(0.42, 0.2, deep) + 0.06 * cl, iz); g0 = mix(g0, mix(0.55, 0.32, deep) + 0.06 * cl, iz); b0 = mix(b0, mix(0.66, 0.45, deep) + 0.05 * cl, iz); rough = mix(rough, 0.06, iz);
        const st = mot(u * 2 + v, v), sheen = sm(0.0, 0.6, st) * 0.22, dsn = sm(0.15, 0.55, mwa(u * 2, v * 2) + 0.4 * st) * 0.8;
        r0 += sheen * iz; g0 += sheen * iz; b0 += sheen * 0.9 * iz;
        r0 = mix(r0, 0.88, ic * 0.75); g0 = mix(g0, 0.94, ic * 0.75); b0 = mix(b0, 0.98, ic * 0.75); h += 0.3 * ic;
        r0 = mix(r0, 0.8, dsn * iz); g0 = mix(g0, 0.85, dsn * iz); b0 = mix(b0, 0.9, dsn * iz); rough = mix(rough, 0.6, dsn * iz); h += dsn * iz * 0.4 * (1 + gr); }
    }
    // crack interior darker
    r0 = mix(r0, CC[0], c * 0.85); g0 = mix(g0, CC[1], c * 0.85); b0 = mix(b0, CC[2], c * 0.85);
    H[i] = h; C[i] = c; R[i] = rough; A[i * 3] = r0; A[i * 3 + 1] = g0; A[i * 3 + 2] = b0;
  }
  // stones: pebbles + grit, wrapped, clustered by a low-frequency density
  const r = rng(sd * 31 + 5), dens = makeFbm(3, 3, sd + 20), nP = bio === 'frost' ? 380 : bio === 'ash' ? 520 : 420, nG = bio === 'frost' ? 2500 : 7000;
  const place = (cnt, rmin, rmax, grit) => {
    let made = 0, tries = 0;
    while (made < cnt && tries < cnt * 20) { tries++;
      const u = r(), v = r(), d = bio === 'frost' ? 2.2 * (sm(0.0, 0.4, dust(u + 0.5, v)) - 0.5) : dens(u, v); if (r() > sm(-0.45, 0.35, d) * 0.92 + 0.08) continue;
      let rad = rmin * Math.pow(rmax / rmin, Math.pow(r(), grit ? 1 : 2.2)); made++;
      const kind = bio === 'ash' ? (r() < 0.5 ? 'flake' : 'chunk') : r() < 0.25 ? 'round' : 'chunk';
      const sh = stoneShape(r, rad, kind), col = P.stone[r() * P.stone.length | 0], tint = 0.8 + r() * 0.4, cx = u * N, cy = v * N, bury = rad * (0.08 + r() * 0.25), ns = r() * 1000 | 0;
      const R0 = Math.ceil(rad * 1.6), sx = Math.floor(cx), sy = Math.floor(cy);
      for (let j = -R0; j <= R0; j++) for (let k = -R0; k <= R0; k++) {
        const hh = sh(sx + k + 0.5 - cx, sy + j + 0.5 - cy); if (hh <= 0) continue;
        const xx = (sx + k) & (N - 1), yy = (sy + j) & (N - 1), i = yy * N + xx, top = hh - bury; if (top <= 0) continue;
        const nh = H[i] * 0.3 + top + 0.2; if (nh <= H[i]) continue; H[i] = nh;
        const sp = 0.86 + 0.28 * hash2(xx, yy, ns); let rr = col[0] * tint * sp, gg = col[1] * tint * sp, bb = col[2] * tint * sp;
        if (bio === 'frost') { const sn = sm(0.5, 0.95, top / (rad * 0.6)) * 0.7 * (0.55 + 0.45 * hash2(xx >> 1, yy >> 1, ns + 1)); rr = mix(rr, 0.88, sn); gg = mix(gg, 0.92, sn); bb = mix(bb, 0.97, sn); }
        A[i * 3] = rr; A[i * 3 + 1] = gg; A[i * 3 + 2] = bb; R[i] = bio === 'ash' && kind === 'flake' ? 0.35 : 0.65;
      }
    }
  };
  { // crumbs of the ground itself: crumbly dirt texture (frost: dark grit only on scoured patches)
    const rc = rng(sd + 77), nC = bio === 'hive' ? 26000 : bio === 'ash' ? 18000 : 30000;
    for (let n = 0; n < nC; n++) { const cx = rc() * N, cy = rc() * N, rad = 0.8 + 2.6 * rc() * rc(), hh = rad * (0.35 + 0.4 * rc()), sx = Math.floor(cx), sy = Math.floor(cy), R0 = Math.ceil(rad) + 1; let tint = 0.82 + rc() * 0.32;
      if (bio === 'frost') { const sc = sm(0.1, 0.5, dust(cx / N + 0.5, cy / N)); if (rc() > sc) continue; tint *= 0.5; }
      for (let j = -R0; j <= R0; j++) for (let k = -R0; k <= R0; k++) { const dd = Math.hypot(sx + k + 0.5 - cx, sy + j + 0.5 - cy) / rad; if (dd >= 1) continue;
        const i = ((sy + j) & (N - 1)) * N + ((sx + k) & (N - 1)); H[i] += hh * Math.sqrt(1 - dd * dd); if (dd < 0.8) { A[i * 3] *= tint; A[i * 3 + 1] *= tint; A[i * 3 + 2] *= tint; } } }
  }
  place(nP, 3.5, bio === 'ash' ? 18 : 22, false);
  place(nG, 0.9, 2.6, true);
  const res = shade({ w: N, h: N, H, A, R, wrap: true, str: 1.1, amb: bio === 'frost' ? 0.55 : 0.5, ao: [[2, 0.35], [6, 0.12], [20, 0.035]], shLen: 40, shTan: 0.6, shSoft: 0.2, shStr: 0.75,
    spec: bio === 'frost' ? 0.28 : bio === 'ash' ? 0.12 : 0.05, shine: bio === 'frost' ? 60 : 40 });
  return toCanvas(res.rgba, N, N);
}
/* ---------- pebble atlas ---------- */
function bakePebbles(bio) {
  const P = BIO[bio], CW = 96, cols = 8, rows = 4, W = CW * cols, Hh = CW * rows, out = canvas(W, Hh), cx2 = out.getContext('2d'), r = rng(P.seed * 7 + 99);
  for (let n = 0; n < cols * rows; n++) {
    const S = CW * CW, H = new Float32Array(S), A = new Float32Array(S * 3), R = new Float32Array(S), M = new Float32Array(S);
    const sizeF = 0.25 + 0.65 * ((n * 0.618 + r() * 0.3) % 1), rad = CW * sizeF * 0.5 * 0.92;
    let kind = bio === 'ash' ? (n % 3 === 0 ? 'flake' : 'chunk') : (n % 4 === 0 ? 'round' : 'chunk'); if (bio === 'frost' && n % 4 === 3) kind = 'shard';
    const sh = stoneShape(r, rad, kind), col = P.stone[n % P.stone.length], tint = 0.85 + r() * 0.3, cx = CW * 0.46, cy = CW * 0.46, ns = n * 77 + P.seed, nz = makeFbm(4, 4, ns);
    const pits = bio === 'ash' && kind === 'chunk' && n % 2 ? makeVor(9, ns + 3, 1) : null;
    for (let y = 0; y < CW; y++) for (let x = 0; x < CW; x++) {
      const i = y * CW + x, hh = sh(x + 0.5 - cx, y + 0.5 - cy); if (hh <= 0) continue;
      const u = x / CW, v = y / CW; let hgt = hh + 1.2 * nz(u, v) * Math.min(1, rad / 20) + 0.4 * (hash2(x, y, ns) - 0.5);
      let rr = col[0] * tint, gg = col[1] * tint, bb = col[2] * tint; const sp = 0.85 + 0.3 * (0.5 + 0.5 * nz(u * 2, v * 2)) + 0.1 * (hash2(x, y, ns + 1) - 0.5);
      rr *= sp; gg *= sp; bb *= sp; let rough = 0.65;
      if (bio === 'hive' && hash2(x >> 1, y >> 1, ns + 2) < 0.04) { rr *= 1.25; gg *= 1.1; bb *= 0.9; } // lichen-ish/iron flecks
      if (bio === 'hive') { const dirt = sm(0.35, 0, hh / (rad * 0.5)) * 0.5; rr = mix(rr, 0.45, dirt); gg = mix(gg, 0.27, dirt); bb = mix(bb, 0.17, dirt); }
      if (pits) { const o = pits(u * 9, v * 9); const pd = Math.max(0, 0.32 - o.f1) * 4; hgt -= pd * 3; rr *= 1 - pd * 0.5; gg *= 1 - pd * 0.55; bb *= 1 - pd * 0.55; if (hash2(o.id, 0, ns) < 0.2) { rr += pd * 0.12; gg += pd * 0.03; } }
      if (bio === 'ash' && kind === 'flake') rough = 0.3;
      if (bio === 'frost') {
        if (kind === 'shard') { rr = 0.55 + 0.25 * sp - 0.2; gg = 0.7 + 0.2 * sp - 0.15; bb = 0.82 + 0.15 * sp - 0.1; rough = 0.08; }
        else { const snow = sm(0.6, 0.95, hh / (rad * 0.55) * 0.8 + 0.45 * nz(u * 3, v * 3)) * 0.8; rr = mix(rr, 0.88, snow); gg = mix(gg, 0.92, snow); bb = mix(bb, 0.97, snow); rough = mix(rough, 0.5, snow); }
      }
      H[i] = hgt; M[i] = 1; R[i] = rough; A[i * 3] = rr; A[i * 3 + 1] = gg; A[i * 3 + 2] = bb;
    }
    const res = shade({ w: CW, h: CW, H, A, R, wrap: false, str: 1.15, amb: 0.42, ao: [[2, 0.12], [5, 0.04]], aoCap: 3, shLen: 48, shTan: 0.6, shSoft: 0.08, shStr: 1, spec: bio === 'frost' ? 0.35 : bio === 'ash' ? 0.22 : 0.1, shine: 40, sky: 0.3 });
    // ground pixels -> transparent black, alpha = cast shadow + contact occlusion
    const px = res.rgba, Mb = boxBlur(M, CW, CW, 2, false, 2);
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
  const P = BIO[bio], N = 512, S = N * N, sd = P.seed * 13 + vi * 101, H = new Float32Array(S), A = new Float32Array(S * 3), R = new Float32Array(S), AL = new Float32Array(S);
  const Rr = 0.4 * N * (0.92 + 0.08 * vi / 2), c = N / 2, ang = makeFbm(3, 4, sd), rays = makeFbm(14, 3, sd + 1, 0.45), rays2 = makeFbm(26, 2, sd + 2), fb = makeFbm(6, 5, sd + 3), chunk = makeVor(26, sd + 4, 1);
  const depth = 17 + vi * 3, rimH = 10 + vi * 1.5, sq = 1 - 0.08 * vi;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = x + 0.5 - c, dy = (y + 0.5 - c) / sq, rr = Math.hypot(dx, dy), a = Math.atan2(dy, dx), ca = Math.cos(a), sa = Math.sin(a);
    const pr = 1 + 0.09 * ang(0.5 + 0.25 * ca, 0.5 + 0.25 * sa) + 0.035 * fb(x / N, y / N), rn = rr / (Rr * pr), u = x / N, v = y / N;
    const ry = Math.max(0, rays(0.5 + 0.3 * ca, 0.5 + 0.3 * sa) + 0.15), ry2 = Math.max(0, rays2(0.5 + 0.3 * ca, 0.5 + 0.3 * sa));
    let h = 0;
    if (rn < 1.05) h -= depth * sm(1.05, 0.05, rn);
    h += rimH * Math.exp(-Math.pow((rn - 0.98) / 0.17, 2));
    h += rimH * 0.7 * Math.exp(-Math.max(0, rn - 0.95) * 5) * ry * 1.6 * sm(0.85, 1.0, rn);
    const o = chunk(u * 26, v * 26), cl = sm(0.02, 0.14, o.e) * (0.6 + 0.4 * sm(0.5, 0.1, o.f1)), chk = hash2(o.id, 5, sd) < sm(1.3, 0.9, rn) * 0.16 * (rn > 0.8 ? 1 : 0.25);
    if (chk) h += cl * (2 + 4 * hash2(o.id, 6, sd));
    h += 1.8 * fb(u * 2, v * 2) + 1.6 * fb(u * 5, v * 5) * sm(1.08, 0.85, rn) + 0.4 * (hash2(x, y, sd) - 0.5);
    // colour
    let br = 1 + 0.08 * fb(u * 3, v * 3) + 0.06 * (hash2(x, y, sd + 1) - 0.5);
    let col = [P.base[0] * br, P.base[1] * br, P.base[2] * br];
    if (bio === 'frost') { col = [mix(col[0], 0.36, sm(1.15, 0.85, rn)), mix(col[1], 0.37, sm(1.15, 0.85, rn)), mix(col[2], 0.4, sm(1.15, 0.85, rn))]; }
    const fresh = Math.exp(-Math.pow((rn - 0.98) / 0.1, 2)) * 0.25; col = col.map((q, k) => mix(q, P.dust[k], fresh));
    const soot = clamp(sm(1.02, 0.3, rn) * 0.85 + sm(0.6, 0.0, rn) * 0.15 + (ry2 * 1.4 * sm(0.6, 0.95, rn) * sm(1.3, 0.95, rn) + ry * 0.45 * sm(1.2, 0.9, rn)) * sm(0.35, 0.75, rn) + 0.1 * fb(u * 4, v * 4), 0, 1);
    col = col.map((q, k) => mix(q, P.scorch[k], soot * (bio === 'frost' ? 0.55 : 0.9)));
    if (chk && cl > 0.1) { const sc = P.stone[o.id % 4]; const t = sm(0.1, 0.3, cl); col = col.map((q, k) => mix(q, sc[k] * (rn < 0.9 ? 0.45 : 0.9), t)); }
    let al = 1;
    if (rn > 1.0) { al = Math.max(sm(1.24, 1.02, rn), clamp((ry * 1.4 + ry2 * 1.2) * sm(1.32, 1.04, rn), 0, 1), chk && cl > 0.1 ? sm(1.34, 1.2, rn) : 0); }
    al *= sm(N / 2, N / 2 - 6, Math.hypot(x + 0.5 - c, y + 0.5 - c));
    H[i] = h; AL[i] = al; R[i] = 0.85; A[i * 3] = col[0]; A[i * 3 + 1] = col[1]; A[i * 3 + 2] = col[2];
  }
  const res = shade({ w: N, h: N, H, A, R, wrap: false, str: 1.35, amb: 0.45, ao: [[2, 0.3], [8, 0.08], [24, 0.03]], shLen: 40, shSoft: 0.15, shStr: 0.75, spec: 0.05, alpha: AL });
  return toCanvas(res.rgba, N, N);
}
function bakeScorch() {
  const N = 256, S = N * N, out = new Uint8ClampedArray(S * 4), ang = makeFbm(4, 4, 991), fb = makeFbm(5, 5, 992), sp = makeFbm(20, 2, 993);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, dx = x + 0.5 - N / 2, dy = y + 0.5 - N / 2, a = Math.atan2(dy, dx), rn = Math.hypot(dx, dy) / (N * 0.36 * (1 + 0.18 * ang(0.5 + 0.3 * Math.cos(a), 0.5 + 0.3 * Math.sin(a))));
    const spike = Math.max(0, sp(0.5 + 0.3 * Math.cos(a), 0.5 + 0.3 * Math.sin(a))) * 0.6;
    let al = sm(1.0 + spike, 0.15, rn) * (0.75 + 0.25 * fb(x / N, y / N)); al = clamp(al * 0.95, 0, 0.92) * sm(N / 2, N / 2 - 8, Math.hypot(dx, dy));
    out[i * 4] = 20; out[i * 4 + 1] = 14; out[i * 4 + 2] = 10; out[i * 4 + 3] = 255 * al;
  }
  return toCanvas(out, N, N);
}
/* ---------- lava fissure patches ---------- */
function ramp(stops, t) { t = clamp(t, 0, 1); for (let k = 1; k < stops.length; k++) if (t <= stops[k][0]) { const [t0, a] = stops[k - 1], [t1, b] = stops[k], f = (t - t0) / (t1 - t0); return [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]; } return stops[stops.length - 1][1]; }
const LAVA_HOT = [[0, [0.35, 0.04, 0.01]], [0.25, [0.78, 0.17, 0.02]], [0.5, [1.0, 0.43, 0.04]], [0.78, [1.0, 0.64, 0.12]], [1, [1.0, 0.88, 0.48]]];
const LAVA_COLD = [[0, [0.01, 0.1, 0.22]], [0.25, [0.03, 0.3, 0.55]], [0.5, [0.1, 0.6, 0.9]], [0.78, [0.35, 0.85, 1.0]], [1, [0.75, 0.97, 1.0]]];
function bakeLava(bio, vi) {
  const P = BIO[bio], N = 768, S = N * N, sd = P.seed * 17 + vi * 211, H = new Float32Array(S), A = new Float32Array(S * 3), R = new Float32Array(S), AL = new Float32Array(S), E = new Float32Array(S * 3), G = new Float32Array(S);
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
    const cr = crust(u, v), noisy = 2.2 * jag(u * 3, v * 3) + 1.6 * cr;
    const gw = 1.0 + 13 * Math.pow(heat, 1.7) * (0.35 + 1.3 * sm(-0.6, 0.7, tn(u * 2, v * 2))), gs = heat > 0.5 ? 0.6 + 6 * (heat - 0.5) : 0;
    let d = eb - gw + noisy; if (gs > 0) d = Math.min(d, es - gs + noisy * 0.5);
    if (heat > 0.85 && hz(u * 2, v * 2) > 0.05) d = Math.min(d, -2 - 6 * (heat - 0.85)); // open pools
    let h = 0, col = plateC, em = 0, emT = 0, al = 1, cracked = false;
    if (!cellIn && !(eb < gw + 1 && m > -0.12)) { // outside the patch: transparent, a soft scorch, glowing hairline cracks running on into the ground
      al = 0.36 * sm(-0.2, 0.0, m); col = [plateC[0] * 0.55, plateC[1] * 0.5, plateC[2] * 0.5]; h = 0;
      const ext = edgeHash(bid, bnid, sd + 9) < 0.6 ? (1 - sm(0.3, 1.3, eb)) * sm(-0.3, -0.02, m) : 0;
      if (ext > 0.02) { em = ext * 0.9; emT = 0.35; h = -1.5 * ext; col = [0.06, 0.04, 0.03]; al = Math.max(al, clamp(ext * 1.4, 0, 1)); }
    } else if (d < 0 || !cellIn) { // molten channel
      cracked = true; const depthIn = cellIn ? -d : 1;
      emT = clamp(heat * 0.6 + 0.4 * sm(0, 8, depthIn) + 0.15 * tn(u * 3, v * 3), 0, 1) * (0.5 + 0.5 * sm(-0.05, 0.25, m));
      h = -3 + 0.6 * cr; col = [0.08, 0.05, 0.04]; em = 1; al = 1;
    } else {
      const edge = sm(0, 5 + 3 * heat, d); h = 9 * edge + 3.5 * (1 - bf1) + 2.4 * cr + 0.8 * (hash2(x, y, sd) - 0.5) + 1.2 * jag(u * 4, v * 4);
      const fr = fk ? 1 - sm(0.3, 1.4, ef) : 0; h -= 2.8 * fr;
      const k = 0.85 + 0.3 * hash2(bid, 2, sd) + 0.22 * cr; col = [plateC[0] * k, plateC[1] * k, plateC[2] * k];
      const dustA = sm(0.1, 0.6, crust(u * 0.5 + 0.3, v * 0.5)) * edge * 0.35; col = col.map((q, kk) => mix(q, P.dust[kk] * 0.55, dustA));
      if (bio === 'frost') { const rime = sm(0.55, 0.95, cr + 0.25 * edge + 0.3 * jag(u * 6, v * 6)) * edge; col = col.map((q, kk) => mix(q, [0.72, 0.8, 0.88][kk], rime * 0.4)); }
      col = col.map(q => q * (1 - 0.6 * fr));
      const spill = Math.exp(-d / (2 + 3 * heat)) * (0.2 + 0.8 * heat); // glow spilling onto plate edges and up fractures
      em = spill * 0.5; emT = 0.25 + 0.3 * heat;
      if (fr > 0 && heat > 0.3) { em = Math.max(em, fr * (heat - 0.3) * 1.1); emT = Math.max(emT, 0.35 + 0.3 * heat); }
      al = sm(-0.5, 1.0, d + 1); // soft plate rim where it meets transparent ground
    }
    H[i] = h; AL[i] = al;
    R[i] = cracked ? 0.3 : 0.75; A[i * 3] = col[0]; A[i * 3 + 1] = col[1]; A[i * 3 + 2] = col[2];
    const ec = ramp(RAMP, emT); E[i * 3] = ec[0] * em; E[i * 3 + 1] = ec[1] * em; E[i * 3 + 2] = ec[2] * em;
    G[i] = em * (0.25 + 0.75 * emT);
  }
  const res = shade({ w: N, h: N, H, A, R, wrap: false, str: 1.0, amb: 0.45, ao: [[2, 0.35], [6, 0.12], [18, 0.04]], shLen: 30, shSoft: 0.15, shStr: 0.8, spec: 0.08, E, alpha: AL });
  const gc = new Uint8ClampedArray(S * 4); const Gb = boxBlur(G, N, N, 1, false, 1);
  for (let i = 0; i < S; i++) { const g = 255 * clamp(Gb[i] * AL[i], 0, 1); gc[i * 4] = gc[i * 4 + 1] = gc[i * 4 + 2] = g; gc[i * 4 + 3] = 255; }
  return [toCanvas(res.rgba, N, N), toCanvas(gc, N, N)];
}
/* ---------- entry ---------- */
window.bake = async (opts = {}) => {
  const only = (opts.only || 'tile,pebbles,crater,scorch,lava,manifest').split(','), biomes = (opts.biomes || 'hive,ash,frost').split(','), out = [], t0 = performance.now();
  const q = +(opts.q || 0.84), log = s => console.log(s + ' ' + ((performance.now() - t0) / 1000).toFixed(1) + 's');
  for (const b of biomes) {
    if (only.includes('tile')) { out.push({ file: `ground-${b}.webp`, url: webp(bakeTile(b), +(opts.tq || 0.78)) }); log('tile ' + b); }
    if (only.includes('pebbles')) { out.push({ file: `pebbles-${b}.webp`, url: webp(bakePebbles(b), 0.88) }); log('pebbles ' + b); }
    if (only.includes('crater')) for (let v = 0; v < 3; v++) { out.push({ file: `crater-${b}-${v}.webp`, url: webp(bakeCrater(b, v), q) }); log('crater ' + b + v); }
    if (only.includes('lava')) for (let v = 0; v < 3; v++) { const [c, g] = bakeLava(b, v); out.push({ file: `lava-${b}-${v}.webp`, url: webp(c, q) }, { file: `lavaglow-${b}-${v}.webp`, url: webp(g, 0.8) }); log('lava ' + b + v); }
  }
  if (only.includes('scorch')) out.push({ file: 'scorch.webp', url: webp(bakeScorch(), 0.86) });
  if (only.includes('manifest')) out.push({ file: 'ground.json', json: { tile: { size: 2048, world: 512 }, pebbles: { cols: 8, rows: 4, cell: 96, worldPerCell: 24 }, crater: { variants: 3, radiusFrac: 0.4 }, lava: { variants: 3, size: 768 }, biomes: ['hive', 'ash', 'frost'] } });
  return out;
};
