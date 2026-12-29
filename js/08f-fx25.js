/* ===================== fx25: explosions, muzzle flashes, blood, fire and bullet impacts for the 2.5D camera =====================
   Runs only while the 2.5D light pass (08y-lit25) is on. Every particle has a real position and velocity in the world: x, y on the
   ground, h up; fx25Draw projects them with d25Y. Three looks for blasts as in 08e-fx2: a fireball, b shockwave, c firestorm.

   Per frame:  fx25Update(dt)  →  lit25Begin …  →  fx25Lights()  →  fx25DrawGround()  →  lit25Pass  →  fx25Draw()   and fx25Glow(E) for the bloom map.
   Both draw calls use the global ctx, already in screen-world coordinates.

   Smoke and fire are one kind of particle, the puff: a billow baked below from a small 3D density field, lit from 16 directions,
   so the CPU can turn the lit side toward the sun or the nearest fire (up to 3 quads: smoke, light on it, its own fire).
   A puff's `heat` picks one of 12 burn stages: white-hot, orange with black creases, glowing cracks, plain smoke. */
const FX25 = {
  N: 2600, P: [], fr: 0, n: 0, live: 0, quads: 0, // pool, search start, number of particles in ORD, last frame's counts
  ORD: new Uint16Array(5200), KEY: new Float32Array(5200), // twice N: a particle that ends and is reborn while the list is stepped is in it twice
  em: [], li: [], bl: [], caps: [], wake: [], // ground fires, short lights, blast lights, mushroom caps, smoke columns
  amb: null, // [r, g, b] 0..1: light on smoke; null = from the atmosphere (08c) or LIT25.sunK
  A: null, step: 0, tmp: null, // baked art
  nSp: 0, // stains on the ground
  lit: new Float32Array(5), xf: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, w: 1280, h: 800 },
};
const FX25_CELL = 128, FX25_DIRS = 16, FX25_VAR = 4, FX25_STG = 12, FX25_FLM = 20;
const FX25_PUFF = 0, FX25_ROCK = 1, FX25_DIRT = 2, FX25_DROP = 3, FX25_FLAME = 4, FX25_STREAK = 5, FX25_EMBER = 6, FX25_FLASH = 7, FX25_MARK = 8, FX25_GLOWG = 9, FX25_MUZ = 10; // particle kinds; up to FLAME they are depth sorted
function fx25On() { return lit25Enabled() && FX2.loaded === FX2_TEX.length; }

/* ---------- baked art (about half a second of work, sliced over frames by fx25BakeStep; a first blast finishes it at once) ---------- */
function fx25Ramp(t, o) { // black-body-like colour, t 0..1
  const R = fx25Ramp.K || (fx25Ramp.K = [[0, 0, 0, 0], [0.14, 58, 9, 2], [0.32, 176, 42, 6], [0.52, 250, 104, 18], [0.74, 255, 176, 62], [0.92, 255, 226, 138], [1.01, 255, 244, 200]]);
  t = t < 0 ? 0 : t > 1 ? 1 : t; let j = 1; while (R[j][0] < t) j++; const a = R[j - 1], b = R[j], f = (t - a[0]) / (b[0] - a[0]);
  o[0] = a[1] + (b[1] - a[1]) * f; o[1] = a[2] + (b[2] - a[2]) * f; o[2] = a[3] + (b[3] - a[3]) * f; return o;
}
function fx25Rng(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function fx25Cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
/* a tiling 64³ volume of round cells (1 in a cell's middle, 0 at its edge): billows are sums of it at a few sizes */
function fx25Vol(cells, seed) {
  const S = 64, V = new Float32Array(S * S * S), R = fx25Rng(seed), n = cells * cells * cells, px = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) px[i] = R();
  for (let z = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const fx = x / S * cells, fy = y / S * cells, fz = z / S * cells, ix = fx | 0, iy = fy | 0, iz = fz | 0; let m = 9;
    for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
      const gx = ix + a, gy = iy + b, gz = iz + c, q = (((gz + cells) % cells) * cells + (gy + cells) % cells) * cells + (gx + cells) % cells, dx = gx + px[q * 3] - fx, dy = gy + px[q * 3 + 1] - fy, dz = gz + px[q * 3 + 2] - fz, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; }
    V[(z * S + y) * S + x] = Math.max(0, 1 - Math.sqrt(m) * 1.05); }
  return V;
}
function fx25Smp(V, x, y, z) { // trilinear, 1 = one period
  x *= 64; y *= 64; z *= 64; const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z), a = x - fx, b = y - fy, c = z - fz, x0 = fx & 63, y0 = (fy & 63) * 64, z0 = (fz & 63) * 4096, x1 = (x0 + 1) & 63, y1 = (y0 + 64) & 4095, z1 = (z0 + 4096) & 262143;
  const p = V[z0 + y0 + x0] * (1 - a) + V[z0 + y0 + x1] * a, q = V[z0 + y1 + x0] * (1 - a) + V[z0 + y1 + x1] * a, r = V[z1 + y0 + x0] * (1 - a) + V[z1 + y0 + x1] * a, s = V[z1 + y1 + x0] * (1 - a) + V[z1 + y1 + x1] * a;
  return (p * (1 - b) + q * b) * (1 - c) + (r * (1 - b) + s * b) * c;
}
const FX25_BAKE = [
  () => { FX25.tmp = { V: fx25Vol(4, 11) }; const C = FX25_CELL; FX25.B = { lit: fx25Cv(C * FX25_DIRS, C * FX25_VAR), em: fx25Cv(C * FX25_STG, C * FX25_VAR) }; },
  () => fx25BakePuff(0), () => fx25BakePuff(1), () => fx25BakePuff(2), () => fx25BakePuff(3),
  () => fx25BakeFlames(), () => { fx25BakeRocks(); fx25BakeDirt(); }, () => { fx25BakeGround(); fx25BakeSplats(); },
  () => { const B = FX25.B, A = {}; for (const k in B) A[k] = GLX.tint(B[k], 255, 255, 255, 1); for (const k of ['trace_01', 'star_04', 'star_08', 'flare_01', ...FX2_MUZ, 'flame_01', 'flame_02', 'flame_03', 'flame_04']) A[k] = GLX.tint(FX2.tex[k], 255, 255, 255, 1); for (const k in A) GLX.warm(A[k].glSrc); // on the graphics card before the first blast
    A.mz = FX2_MUZ.map(k => A[k]); FX25.tmp = null; FX25.A0 = A; },
  () => { const A = FX25.A0, C = FX25_CELL; for (const k in A) if (A[k].glSrc) fx25Boxes(A[k], ...({ lit: [C, C], em: [C, C], fl: [FX25_FW, FX25_FH], sp: [160, 160], dt: [64, 160], rk: [FX25_RK, FX25_RK] }[k] || [])); A.dot.soft = true; FX25.A = A; },
];
/* where each cell of a sheet has a picture at all (a puff covers half of its cell): fx25Q draws only that part */
function fx25Boxes(tn, w, h) {
  const s = tn.glSrc, W = s.naturalWidth || s.width, H = s.naturalHeight || s.height, c = document.createElement('canvas'); c.width = W; c.height = H; w = w || W; h = h || H;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(s, 0, 0); const D = new Uint32Array(g.getImageData(0, 0, W, H).data.buffer), n = W / w | 0, B = new Uint16Array(n * (H / h | 0) * 4);
  for (let q = 0; q < B.length; q += 4) { const X = (q / 4 % n) * w, Y = (q / 4 / n | 0) * h; let l = w, t = h, r = 0, b = 0;
    for (let y = 0; y < h; y++) for (let x = 0, p = (Y + y) * W + X; x < w; x++, p++) if (D[p] >>> 24) { if (x < l) l = x; if (x >= r) r = x + 1; if (y < t) t = y; b = y + 1; }
    if (r) { B[q] = Math.max(0, l - 2); B[q + 1] = Math.max(0, t - 2); B[q + 2] = Math.min(w, r + 2); B[q + 3] = Math.min(h, b + 2); } }
  tn.box = B; tn.boxN = n;
}
function fx25BakeStep() { if (FX25.A) return true; FX25_BAKE[FX25.step++](); return !!FX25.A; }
function fx25Ready() { while (!fx25BakeStep()); return true; }
function fx25BakePuff(v) {
  const C = FX25_CELL, D = 44, V = FX25.tmp.V, n = C * C * D, dn = FX25.tmp.dn || (FX25.tmp.dn = new Float32Array(n)), T = FX25.tmp.T || (FX25.tmp.T = [0, 1, 2, 3].map(() => new Float32Array(n)));
  const R = fx25Rng(100 + v * 7), ox = R(), oy = R(), oz = R(), lobes = []; for (let i = 0; i < 7; i++) { const a = R() * TAU, d = 0.18 + R() * 0.2; lobes.push([Math.cos(a) * d, Math.sin(a) * d, (R() - 0.5) * 0.4, 0.3 + R() * 0.16]); } lobes.push([0, 0, 0, 0.5]);
  for (let k = 0; k < D; k++) for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    const x = (i + 0.5) / C * 2 - 1, y = (j + 0.5) / C * 2 - 1, z = (k + 0.5) / D * 1.7 - 0.85; let s = -9;
    for (const l of lobes) { const a = x - l[0], b = y - l[1], c = z - l[2], q = l[3] - Math.sqrt(a * a + b * b + c * c); if (q > s) s = q; }
    let den = 0; if (s > -0.32) { const w = fx25Smp(V, x * 0.42 + ox, y * 0.42 + oy, z * 0.42 + oz) * 0.36 + fx25Smp(V, x * 0.95 + oy, y * 0.95 + oz, z * 0.95 + ox) * 0.2 + (s < 0.2 ? fx25Smp(V, x * 2.1 + oz, y * 2.1 + ox, z * 2.1 + oy) * 0.11 : 0.04), d = s + w - 0.27, e = Math.max(Math.abs(x), Math.abs(y)); den = d <= 0 ? 0 : d > 0.2 ? 1 : d * 5; den *= den * (3 - 2 * den); if (e > 0.86) den *= Math.max(0, (0.97 - e) / 0.11); }
    dn[(k * C + j) * C + i] = den;
  }
  const K = 0.085; // light reaching each voxel from the right, left, below, above
  for (let k = 0; k < D; k++) for (let j = 0; j < C; j++) { let o = 0; const q = (k * C + j) * C; for (let i = C - 1; i >= 0; i--) { o += dn[q + i]; T[0][q + i] = Math.exp(-o * K); } o = 0; for (let i = 0; i < C; i++) { o += dn[q + i]; T[1][q + i] = Math.exp(-o * K); } }
  for (let k = 0; k < D; k++) for (let i = 0; i < C; i++) { let o = 0; const q = k * C * C + i; for (let j = C - 1; j >= 0; j--) { o += dn[q + j * C]; T[2][q + j * C] = Math.exp(-o * K); } o = 0; for (let j = 0; j < C; j++) { o += dn[q + j * C]; T[3][q + j * C] = Math.exp(-o * K); } }
  const L = new Float32Array(C * C * 6), P = C * C;
  for (let p = 0; p < P; p++) { let tr = 1, zs = 0, al = 0; for (let k = D - 1; k >= 0 && tr > 0.01; k--) { const q = k * P + p, d = dn[q]; if (!d) continue; const a = 1 - Math.exp(-d * 0.2), w = tr * a; for (let m = 0; m < 4; m++) L[p * 6 + m] += w * T[m][q]; L[p * 6 + 4] += w * tr; zs += w * k; al += w; tr *= 1 - a; } L[p * 6 + 5] = al; if (al > 0) { for (let m = 0; m < 5; m++) L[p * 6 + m] /= al; } FX25.tmp.Z = FX25.tmp.Z || new Float32Array(P); FX25.tmp.Z[p] = al > 0 ? zs / al / D : 0; }
  // the 16 lit views
  const gl = FX25.B.lit.getContext('2d'), im = gl.createImageData(C, C), X = im.data;
  for (let d = 0; d < FX25_DIRS; d++) { const a = d / FX25_DIRS * TAU, c = Math.cos(a), s = Math.sin(a), wx = c * c, wy = s * s, mx = c > 0 ? 0 : 1, my = s > 0 ? 2 : 3;
    for (let p = 0; p < P; p++) { const q = p * 6, al = L[q + 5], u = (L[q + mx] * wx + L[q + my] * wy), l = 0.14 + 0.2 * L[q + 4] + 1.05 * Math.pow(u, 0.8); X[p * 4] = X[p * 4 + 1] = X[p * 4 + 2] = Math.min(255, l * 235); X[p * 4 + 3] = Math.min(1, al * 1.04) * 255; }
    gl.putImageData(im, d * C, v * C); }
  // the burn stages: billow crests stay hot, creases go black first
  const ge = FX25.B.em.getContext('2d'), Z = FX25.tmp.Z, B = new Float32Array(P), H = new Float32Array(P), o = [0, 0, 0]; { // crests = depth minus blurred depth
    const w = 7; for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { let s = 0, m = 0; for (let b = -w; b <= w; b += 2) for (let a = -w; a <= w; a += 2) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= C || y >= C) continue; s += Z[y * C + x]; m++; } B[j * C + i] = s / m; }
    for (let p = 0; p < P; p++) { const i = p % C, j = p / C | 0, x = i / C, y = j / C; H[p] = clamp(0.42 + (Z[p] - B[p]) * 5.5 + (fx25Smp(V, x * 0.9 + oy, y * 0.9 + ox, 0.3 + v * 0.21) - 0.35) * 0.9 + (fx25Smp(V, x * 2.3 + ox, y * 2.3 + oz, 0.7) - 0.35) * 0.45, 0, 1); } }
  for (let f = 0; f < FX25_STG; f++) { const heat = 1 - f / (FX25_STG - 1);
    for (let p = 0; p < P; p++) { const al = L[p * 6 + 5], i = p % C / C * 2 - 1, j = (p / C | 0) / C * 2 - 1, t = al * (heat * 1.38 - 0.75 + (H[p] - 0.3) * (1.25 - heat * 0.35) - (i * i + j * j) * 0.34 * (1.2 - heat)); fx25Ramp(t, o); const m = Math.max(o[0], 1), a = Math.min(1, m / 255) * Math.min(1, al * 1.3); X[p * 4] = o[0] / m * 255; X[p * 4 + 1] = o[1] / m * 255; X[p * 4 + 2] = o[2] / m * 255; X[p * 4 + 3] = f === FX25_STG - 1 ? 0 : a * 255; }
    ge.putImageData(im, f * C, v * C); }
}
const FX25_FW = 72, FX25_FH = 128;
function fx25BakeFlames() { // two tongues of flame, 20 looping frames each
  const W = FX25_FW, H = FX25_FH, V = FX25.tmp.V, c = FX25.B.fl = fx25Cv(W * FX25_FLM, H * 2), g = c.getContext('2d'), im = g.createImageData(W, H), X = im.data, o = [0, 0, 0];
  for (let v = 0; v < 2; v++) for (let f = 0; f < FX25_FLM; f++) { const t = f / FX25_FLM;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const up = 1 - (j + 0.5) / H, q = (i + 0.5) / W * 2 - 1;
      const sway = (fx25Smp(V, 0.13 + v * 0.4, up * 0.33 - t, 0.2 + v * 0.3) - 0.4) * 1.5 * up, u = q - sway, wd = 0.62 * Math.pow(Math.max(0, 1 - up), 0.62) * Math.min(1, 0.55 + up * 3.2);
      const n = fx25Smp(V, u * 0.34 + v * 0.37, up * 0.55 - t, 0.5 + v * 0.27), n2 = fx25Smp(V, u * 0.8 + 0.3, up * 1.25 - t * 2, 0.1 + v * 0.31);
      let d = wd > 0.02 ? 1 - Math.abs(u) / wd : -1; d = d * 0.95 + (n - 0.42) * (0.5 + up * 2.1) + (n2 - 0.42) * (0.3 + up * 0.9); d *= Math.min(1, (1 - Math.abs(q)) * 5) * Math.min(1, up * 9 + 0.1);
      const T = clamp(d * 1.05 + 0.1 - up * 0.32, 0, 1), a = d <= 0 ? 0 : Math.min(1, d * 3.2); fx25Ramp(0.3 + T * 0.72, o); const p = (j * W + i) * 4; X[p] = o[0]; X[p + 1] = o[1]; X[p + 2] = o[2]; X[p + 3] = a * a * (3 - 2 * a) * 255; }
    g.putImageData(im, f * W, v * H); }
}
const FX25_RK = 48, FX25_RF = 12;
function fx25BakeRocks() { // 4 stones, 12 tumbling frames, lit from the top left
  const C = FX25_RK, c = FX25.B.rk = fx25Cv(C * FX25_RF, C * 4), g = c.getContext('2d'), im = g.createImageData(C, C), X = im.data, R = fx25Rng(5), l = LIT25.sunView;
  for (let v = 0; v < 4; v++) { const N = [], ax = R() * TAU, kx = Math.cos(ax), ky = Math.sin(ax); for (let i = 0; i < 16; i++) { const z = R() * 2 - 1, a = R() * TAU, s = Math.sqrt(1 - z * z); N.push([Math.cos(a) * s, Math.sin(a) * s, z, 0.5 + R() * 0.32]); }
    for (let f = 0; f < FX25_RF; f++) { const th = f / FX25_RF * TAU, ct = Math.cos(th), st = Math.sin(th), Q = N.map(n => { const d = (n[0] * kx + n[1] * ky) * (1 - ct); return [n[0] * ct + ky * n[2] * st + kx * d, n[1] * ct - kx * n[2] * st + ky * d, n[2] * ct + (kx * n[1] - ky * n[0]) * st, n[3]]; });
      for (let p = 0; p < C * C; p++) { let hit = 0, lum = 0; for (let s = 0; s < 4; s++) { const x = (p % C + 0.25 + (s & 1) * 0.5) / C * 2 - 1, y = 1 - ((p / C | 0) + 0.25 + (s >> 1) * 0.5) / C * 2; let hi = 9, lo = -9, w = null; for (const n of Q) { const r = n[3] - n[0] * x - n[1] * y; if (n[2] > 1e-3) { const z = r / n[2]; if (z < hi) { hi = z; w = n; } } else if (n[2] < -1e-3) { const z = r / n[2]; if (z > lo) lo = z; } else if (r < 0) hi = -9; } if (hi > lo && w) { hit++; lum += 0.26 + 0.85 * Math.max(0, w[0] * l[0] + w[1] * l[1] + w[2] * l[2]); } }
        X[p * 4] = X[p * 4 + 1] = X[p * 4 + 2] = hit ? Math.min(255, lum / hit * 235) : 0; X[p * 4 + 3] = hit * 63.75; }
      g.putImageData(im, f * C, v * C); } }
}
function fx25BakeDirt() { // sprays of thrown earth, pointing up: clods in front, streaks behind
  const W = 64, H = 160, V = FX25.tmp.V, c = FX25.B.dt = fx25Cv(W * 4, H), g = c.getContext('2d'), im = g.createImageData(W, H), X = im.data, R = fx25Rng(77);
  for (let v = 0; v < 4; v++) { const cl = []; for (let i = 0; i < 120; i++) { const y = Math.pow(R(), 0.8); cl.push([(R() + R() - 1) * 0.72 * (0.35 + 0.65 * (1 - y)), y, 0.35 + R() * R() * R() * 2.6, 1 + R() * 2.4]); }
    for (let p = 0; p < W * H; p++) { const px = p % W, py = p / W | 0, x = (px + 0.5) / W * 2 - 1, y = 1 - (py + 0.5) / H, w = 0.2 + 0.5 * Math.sin(Math.min(1, y * 1.1) * 2.6);
      const n = fx25Smp(V, x * 0.75 + v * 0.23, y * 0.5 + v * 0.4, 0.3) * 0.6 + fx25Smp(V, x * 1.9, y * 1.1 + v * 0.3, 0.6) * 0.5; let a = clamp((1 - Math.abs(x) / w) * 1.1 * Math.min(1, y * 4) * Math.min(1, (1 - y) * 2.2) + (n - 0.5) * 1.5, 0, 1) * clamp((1 - y) * 4, 0, 1) * Math.min(1, y * 6) * 0.72, l = 0.5 + n * 0.45 - x * 0.18;
      for (const q of cl) { const dx = (x - q[0]) * W / 2, dy = (y - q[1]) * H, d = Math.hypot(dx, dy / (dy < 0 ? q[3] : 1)) - q[2]; if (d < 0.5) { const k = clamp(0.5 - d, 0, 1); a = Math.max(a, k); l = 0.62 + (dy - dx) / q[2] * 0.22; } }
      X[p * 4] = X[p * 4 + 1] = X[p * 4 + 2] = clamp(l, 0.2, 1) * 255; X[p * 4 + 3] = a * 255 * Math.min(1, (1 - Math.abs(x)) * 8); }
    g.putImageData(im, v * W, 0); }
}
function fx25BakeGround() { // seen from straight above; the draw call squashes them: the shock ring, a burnt patch, its embers. Plus a soft dot
  const V = FX25.tmp.V, S = 320, o = [0, 0, 0], mk = (k, s, fn) => { const c = FX25.B[k] = fx25Cv(s, s), g = c.getContext('2d'), im = g.createImageData(s, s); for (let p = 0; p < s * s; p++) { const x = (p % s + 0.5) / s * 2 - 1, y = ((p / s | 0) + 0.5) / s * 2 - 1; fn(im.data, p * 4, x, y, Math.hypot(x, y)); } g.putImageData(im, 0, 0); };
  mk('ring', S, (X, p, x, y, r) => { const n = fx25Smp(V, x * 0.9, y * 0.9, 0.2) - 0.4, e = 0.9 + n * 0.05, d = e - r, a = d < 0 ? Math.max(0, 1 + d / 0.03) : Math.exp(-d / (0.07 + n * 0.1)) * (0.55 + n * 1.6) * clamp((r - 0.55) * 4, 0, 1); X[p] = X[p + 1] = X[p + 2] = 255; X[p + 3] = clamp(a, 0, 1) * 255; });
  const burn = (x, y, r) => { const a = Math.atan2(y, x), n = fx25Smp(V, x * 0.7, y * 0.7, 0.8), m = fx25Smp(V, x * 2, y * 2, 0.4), sp = fx25Smp(V, Math.cos(a) * 0.62 + 0.5, Math.sin(a) * 0.62 + 0.5, 0.1); return clamp((0.62 + sp * 0.42 - r) * 2.1 + (n - 0.4) * 0.9 + (m - 0.4) * 0.5, 0, 1) * clamp((1 - r) * 6, 0, 1); };
  mk('burn', S, (X, p, x, y, r) => { X[p] = 255; X[p + 1] = 255; X[p + 2] = 255; X[p + 3] = burn(x, y, r) * 235; });
  mk('coal', S, (X, p, x, y, r) => { const wx = (fx25Smp(V, x, y, 0.15) - 0.4) * 0.4, wy = (fx25Smp(V, x, y, 0.65) - 0.4) * 0.4, n = fx25Smp(V, x * 2.6 + wx + 0.2, y * 2.6 + wy, 0.55), m = fx25Smp(V, x * 5.2 + wy, y * 5.2 + wx, 0.25), big = fx25Smp(V, x * 0.8, y * 0.8, 0.35), t = burn(x, y, r) * clamp(0.78 - n * 0.95 - m * 0.45 + (big - 0.35) * 1.1, 0, 0.85) * clamp(1.1 - r * 1.2, 0, 1); fx25Ramp(t, o); X[p] = 255; X[p + 1] = o[1] / Math.max(1, o[0]) * 255; X[p + 2] = o[2] / Math.max(1, o[0]) * 255; X[p + 3] = o[0]; });
  mk('dot', 128, (X, p, x, y, r) => { X[p] = X[p + 1] = X[p + 2] = 255; X[p + 3] = r >= 1 ? 0 : (Math.exp(-r * r * 4.5) - 0.011) * 255; });
  mk('core', 128, (X, p, x, y, r) => { X[p] = X[p + 1] = X[p + 2] = 255; const n = fx25Smp(V, x * 0.8, y * 0.8, 0.9) - 0.4; X[p + 3] = clamp((0.8 + n * 0.4 - r) * 3, 0, 1) * 255 * (r < 1 ? 1 : 0); });
}
function fx25BakeSplats() { // four wet stains, from above
  const S = 160, V = FX25.tmp.V, c = FX25.B.sp = fx25Cv(S * 4, S), g = c.getContext('2d'), im = g.createImageData(S, S), X = im.data, R = fx25Rng(31);
  for (let v = 0; v < 4; v++) { const b = [[0, 0, 0.23]]; for (let i = 0; i < 9; i++) { const a = R() * TAU, d = 0.18 + R() * 0.3; b.push([Math.cos(a) * d, Math.sin(a) * d, 0.05 + R() * 0.12]); } for (let i = 0; i < 26; i++) { const a = R() * TAU, d = 0.42 + R() * 0.45; b.push([Math.cos(a) * d, Math.sin(a) * d, 0.012 + R() * R() * 0.05]); }
    const F = new Float32Array(S * S); for (let p = 0; p < S * S; p++) { const x = (p % S + 0.5) / S * 2 - 1, y = ((p / S | 0) + 0.5) / S * 2 - 1; let s = 0; for (const q of b) { const d2 = (x - q[0]) ** 2 + (y - q[1]) ** 2; s += q[2] * q[2] / (d2 + 1e-4); } F[p] = s + (fx25Smp(V, x * 1.1 + v * 0.3, y * 1.1, 0.4) - 0.4) * 0.7; }
    for (let p = 0; p < S * S; p++) { const s = F[p], a = clamp((s - 0.86) * 5, 0, 1), i = p % S, gx = i ? F[p] - F[p - 1] : 0, gy = p >= S ? F[p] - F[p - S] : 0, rim = clamp((1.5 - s) * 1.6, 0, 1), gloss = Math.pow(clamp((gx + gy) * 9, 0, 1), 2) * rim; X[p * 4] = X[p * 4 + 1] = X[p * 4 + 2] = clamp(0.4 + rim * 0.22 + gloss * 1.1 + (fx25Smp(V, p % S / S * 3, (p / S | 0) / S * 3, 0.6) - 0.4) * 0.3, 0, 1) * 255; X[p * 4 + 3] = a * 238; }
    g.putImageData(im, v * S, 0); }
}

/* ---------- particles ---------- */
function fx25P(k, x, y, h, vx, vy, vh, life, s0, s1) { // a particle, with every field at its default. h is above the ground at (x, y), kept in gz
  const P = FX25.P, O = FX25.ORD; if (!P.length) for (let i = 0; i < FX25.N; i++) P.push({ on: false, listed: false, x: 0, y: 0, h: 0, vx: 0, vy: 0, vh: 0, t: 0, life: 0, s0: 0, s1: 0, tex: null, cap: null });
  let i = FX25.fr, n = 0; while (P[i].on || P[i].listed) { i = i + 1 === FX25.N ? 0 : i + 1; if (++n >= FX25.N) return FX25.spare || (FX25.spare = {}); } FX25.fr = i + 1 === FX25.N ? 0 : i + 1;
  const q = P[i]; q.on = true; q.k = k; q.x = x; q.y = y; q.h = h; q.gz = d25G(x, y); q.vx = vx; q.vy = vy; q.vh = vh; q.t = 0; q.life = life; q.s0 = s0; q.s1 = s1;
  q.r = q.g = q.b = 255; q.a = 1; q.v = (Math.random() * 4) | 0; q.rot = Math.random() * TAU; q.spin = 0; q.drag = 0; q.grav = 0; q.wind = 0; q.rise = 0; q.fin = 0; q.fout = 0.5; q.delay = 0;
  q.heat = 0; q.cool = 1; q.hot = 1; q.str = 0; q.len = 0; q.flick = 0; q.trail = 0; q.tt = 0; q.tex = null; q.cap = null; q.orb = null; q.fill = 0; q.ca = q.cp = q.cr = 0; q.sh = 0; q.ng = false; q.splat = 0; q.lift = 0; q.sx = q.sy = 0; q.flip = Math.random() < 0.5 ? -1 : 1;
  q.listed = true; O[FX25.n++] = i; return q;
}
function fx25Puff(x, y, h, vx, vy, vh, life, s0, s1, r, g, b, a) { const q = fx25P(FX25_PUFF, x, y, h, vx, vy, vh, life, s0, s1); q.r = r; q.g = g; q.b = b; q.a = a; q.spin = rand(-0.5, 0.5); return q; }
function fx25Light(x, y, h, r, cr, cg, cb, a, life, sh) { // a short light (muzzle flash, impact)
  let o = null; for (const l of FX25.li) if (l.t >= l.life) { o = l; break; } if (!o) { if (FX25.li.length > 24) return; FX25.li.push(o = { c: [0, 0, 0] }); }
  o.x = x; o.y = y; o.h = h; o.r = r; o.c[0] = cr; o.c[1] = cg; o.c[2] = cb; o.a = a; o.life = life; o.t = 0; o.sh = !!sh;
}
function fx25Clear() { for (const q of FX25.P) q.on = q.listed = false; FX25.n = 0; FX25.em.length = FX25.li.length = FX25.bl.length = FX25.caps.length = FX25.wake.length = 0; }

function fx25Update(dt) {
  if (!fx25On()) return; if (!FX25.A) { fx25BakeStep(); }
  const P = FX25.P, O = FX25.ORD, K = FX25.KEY, wx = G.wind.x, wy = G.wind.y, sy = V25.KY, hz = V25.KZ;
  for (const c of FX25.caps) { c.t += dt; const u = c.t / c.T, e = 1 - Math.exp(-2.1 * u); c.h = c.r * (0.3 + c.up * e); c.R = c.r * (0.2 + 0.5 * e); c.rho = c.r * (0.16 + 0.16 * e); c.w = 5.2 * Math.exp(-1.5 * u); c.x += wx * 0.9 * dt * e; c.y += wy * 0.9 * dt * e; }
  while (FX25.caps.length && FX25.caps[0].t > 9) FX25.caps.shift();
  let m = 0, ns = 0; const ks = Math.max(1, (FX25.nSp / 500) ** 2); // stains lie for ten seconds and more: over 500 of them they all fade faster, or they use up the pool and the next blast has no particles
  for (let z = 0; z < FX25.n; z++) { // particles born in this loop are appended and stepped too
    const i = O[z], q = P[i]; if (!q.on) { q.listed = false; continue; }

    O[m++] = i;
    if (q.delay > 0) { q.delay -= dt; continue; }
    q.t += q.tex === 'sp' ? dt * ks : dt; if (q.t >= q.life) { q.on = false; q.listed = false; m--; continue; }
    if (q.k === FX25_MARK) { if (q.tex === 'sp') ns++; continue; } // lies still
    if (q.drag) { const d = Math.exp(-q.drag * dt); q.vx *= d; q.vy *= d; q.vh *= d; }
    if (q.orb) { q.h += q.vh * dt; haz25Orb(q, q.orb); q.rot += q.spin * dt; continue; } // part of a fire whirl (08j-hazard25)
    if (q.cap) { // carried round the rolling ring of a mushroom cap: up through the middle, out over the top, down the outside
      const c = q.cap; q.cp -= c.w * dt; const R = c.R * q.cr + Math.cos(q.cp) * c.rho; q.x = c.x + Math.cos(q.ca) * R; q.y = c.y + Math.sin(q.ca) * R; q.h = c.h + Math.sin(q.cp) * c.rho * 1.1 + q.lift * c.r; q.rot += q.spin * dt; continue; }
    q.vh += (q.rise - q.grav) * dt; q.x += (q.vx + wx * q.wind) * dt; q.y += (q.vy + wy * q.wind) * dt; q.h += q.vh * dt; q.rot += q.spin * dt;
    const fl = typeof hAt === 'function' ? d25G(q.x, q.y) - q.gz : 0; // the ground may be higher or lower than where it was thrown up
    if (q.h < fl) { q.h = fl;
      if (q.k === FX25_ROCK) { if (q.vh < -70) { q.vh *= -0.34; q.vx *= 0.55; q.vy *= 0.55; q.spin *= 0.5; if (q.s0 > 4 && Math.random() < 0.5) { const d = fx25Dust(q.x, q.y, q.s0 * 1.2, q.s0 * 4, 0.7, 0.3); d.vh = 14; } } else { q.vh = q.grav = q.vx = q.vy = q.spin = q.trail = 0; } }
      else if (q.k === FX25_DROP) { if (q.splat) { const m = fx25Splat(q.x, q.y, q.splat, q.r * 0.85, q.g * 0.8, q.b * 0.75, 9), e = rand(1.05, 1.9); m.rot = Math.atan2(q.vy, q.vx); m.sx = e; m.sy = 1 / e; } q.on = q.listed = false; m--; continue; }
      else if (q.k === FX25_DIRT || q.k === FX25_STREAK) { q.on = q.listed = false; m--; continue; }
      else if (q.vh < 0) q.vh = 0; }
    if (q.trail && q.t < q.life * 0.7 && (q.tt -= dt) <= 0) { q.tt = (q.hot > 0 ? 0.07 : 0.08) * (FX25.n > 700 ? 2 : 1); const f = 1 - q.t / q.life; // smoke, and fire if it burns, left hanging behind a chunk
      const s = fx25Puff(q.x, q.y, q.h, q.vx * 0.12 + rand(-5, 5), q.vy * 0.12 + rand(-5, 5), 8, rand(0.55, 1.05) * (0.5 + f), q.trail * 0.55, q.trail * rand(1.3, 2), 44, 40, 38, 0.5 * f); s.wind = 0.9; s.rise = 14; s.fout = 0.15; s.drag = 1.5; if (q.hot > 0) { s.heat = 0.95; s.cool = rand(0.16, 0.3); s.a = 0.62 * f; } }
  }
  FX25.n = m; FX25.nSp = ns;
  for (const w of FX25.wake) { w.t += dt; if ((w.n -= dt) > 0) continue; w.n = w.gap; const f = 1 - w.t / w.life, d = Math.random() * w.r * 0.22, a = Math.random() * TAU; // the stem under a cap: hot at first, then only smoke
    const s = fx25Puff(w.x + Math.cos(a) * d, w.y + Math.sin(a) * d, w.r * 0.1, Math.cos(a) * 6, Math.sin(a) * 6, w.r * rand(1, 1.5) * (0.45 + 0.55 * f), rand(1.9, 2.9) * w.L, w.r * rand(0.16, 0.24), w.r * rand(0.4, 0.62), w.cr, w.cg, w.cb, 0.8 * w.a); s.drag = 0.8; s.wind = 0.9; s.rise = 8; s.fin = 0.12; s.fout = 0.3; s.heat = w.heat * f; s.cool = 0.5 + 0.5 * f; s.sh = 0.5; }
  for (let i = FX25.wake.length; i-- > 0;) if (FX25.wake[i].t >= FX25.wake[i].life) FX25.wake.splice(i, 1);
  for (let i = FX25.em.length; i-- > 0;) { const e = FX25.em[i]; e.t += dt; if (e.t >= e.life) { FX25.em.splice(i, 1); continue; }
    const k = Math.min(1, (e.life - e.t) / (e.life * 0.45)); if ((e.n -= dt) > 0) continue; e.n = 0.16;
    if (Math.random() < 0.75) { const s = fx25Puff(e.x + rand(-1, 1) * e.r * 0.4, e.y + rand(-1, 1) * e.r * 0.3, e.r * (0.9 + k * 0.7), rand(-5, 5), rand(-5, 5), rand(38, 60), rand(1.3, 2.2), e.r * 0.3, e.r * rand(0.9, 1.3), 40, 36, 34, 0.5 * (0.3 + 0.7 * k)); s.wind = 1.2; s.drag = 0.4; s.fin = 0.25; s.fout = 0.3; }
    if (Math.random() < 0.6 * k) fx25Ember(e.x, e.y, e.r * 0.8, e.r * 0.7, 26, rand(0.8, 1.7)); }
  for (const l of FX25.li) l.t += dt; for (let i = FX25.bl.length; i-- > 0;) { const b = FX25.bl[i]; b.t += dt; if (b.t >= b.life) FX25.bl.splice(i, 1); }
  // back to front along the view: nearly sorted from the last frame, so an insertion sort is cheap
  const n = FX25.n; for (let z = 0; z < n; z++) { const i = O[z], q = P[i]; K[i] = q.k <= FX25_FLAME ? q.y * hz + (q.gz + q.h) * sy + (q.k === FX25_FLAME ? 6 : 0) : 1e9; }
  for (let z = 1; z < n; z++) { const i = O[z], k = K[i]; let j = z - 1; while (j >= 0 && K[O[j]] > k) { O[j + 1] = O[j]; j--; } O[j + 1] = i; }
  FX25.live = n;
}
function fx25Dust(x, y, s0, s1, life, a) { const c = fx25Earth(), q = fx25Puff(x, y, 2, 0, 0, 0, life, s0, s1, c[0], c[1], c[2], a); q.drag = 3; q.wind = 0.7; q.fin = 0.05; q.fout = 0.2; return q; }
function fx25Earth() { // the planet's dust colour
  const e = earth25(); if (e) return e.dust;
  const hx = G.world && G.world.pal ? G.world.pal.ground : '#5a5048', E = FX25.earth || (FX25.earth = [0, 0, 0]); if (FX25.earthK !== hx) { FX25.earthK = hx; const v = parseInt(hx.slice(1), 16); E[0] = Math.min(230, (v >> 16 & 255) * 1.45 + 30); E[1] = Math.min(220, (v >> 8 & 255) * 1.4 + 25); E[2] = Math.min(210, (v & 255) * 1.3 + 20); } return E;
}
function fx25Ember(x, y, h, spread, up, life) { const a = Math.random() * TAU, d = Math.random() * spread, q = fx25P(FX25_EMBER, x + Math.cos(a) * d, y + Math.sin(a) * d, h, Math.cos(a) * rand(4, 30), Math.sin(a) * rand(4, 30), rand(0.5, 1.4) * up, life, rand(0.9, 1.7), 0.5); q.g = rand(110, 180); q.b = 40; q.drag = 0.6; q.wind = 1.7; q.rise = 10; q.flick = rand(12, 26); q.fout = 0.4; return q; }
function fx25Splat(x, y, s, r, g, b, life) { const q = fx25P(FX25_MARK, x, y, 0, 0, 0, 0, life, s, s * 1.05); q.tex = 'sp'; q.r = r; q.g = g; q.b = b; q.a = 0.92; q.fin = 0.07; q.fout = 0.7; return q; }

/* ---------- the effects ---------- */
/* an explosion at x, y, height h above the ground, blast radius r. look: a fireball, b shockwave, c firestorm */
function fx25Blast(x, y, h, r, look) {
  if (!fx25On()) return; fx25Ready(); const e25 = earth25(), lift = e25 ? e25.lift : 1;
  const v = (window.__fxv && window.__fxv.blast) || look || (FX2.next && FX2.nextT === G.t ? FX2.next : FX2_DEF.blast), B = SAVE.controls.blast;
  let act = 0; for (const b of FX25.bl) if (b.t < 1.2) act++; const ld = clamp(1.2 - act * 0.2, 0.3, 1) * (AQ.level > 0 ? 0.75 : 1), S = r > 150 ? 150 + (r - 150) * 0.7 : r, sp0 = Math.min(1.7, 0.45 + S / 140); h = h || 0;
  let near = 0; for (const b of FX25.bl) if (b.t < 0.22 && Math.abs(b.x - x) + Math.abs(b.y - y) < (b.r + S) * 1.6) near++;
  const fl = B * (SAVE.acc.flash == null ? 1 : SAVE.acc.flash) / (1 + near * 0.9) * (e25 ? Math.sqrt(e25.glare) : 1); // a stick of bombs: each flash adds to its neighbours', so later ones are dimmer
  const N = n => Math.max(1, Math.round(n * ld)), E = fx25Earth(), T = Math.sqrt(clamp(S / 90, 0.45, 2.2));
  // on the ground: burnt patch and its coals
  { const m = fx25P(FX25_MARK, x, y, 0, 0, 0, 0, 11, r * 1.05, r * 1.05); m.tex = 'burn'; m.r = 20; m.g = 17; m.b = 15; m.a = v === 'b' ? 0.6 : 0.8; m.fout = 0.6; m.fin = 0.05;
    const c = fx25P(FX25_GLOWG, x, y, 0, 0, 0, 0, v === 'c' ? 5 : 2.8, r * 0.95, r * 0.95); c.tex = 'coal'; c.a = (v === 'b' ? 0.5 : 0.9) * B; c.fout = 0.05; c.rot = m.rot; c.fin = 0.1; }
  // flash
  { const q = fx25P(FX25_FLASH, x, y, h + S * 0.3, 0, 0, 0, v === 'b' ? 0.12 : 0.085, S * (v === 'b' ? 1.25 : 0.95), S * (v === 'b' ? 1.8 : 1.35)); q.tex = 'dot'; q.r = 255; q.g = v === 'b' ? 246 : 226; q.b = v === 'b' ? 228 : 170; q.a = (v === 'b' ? 0.8 : 0.6) * fl; q.fout = 0; q.rot = 0;
    const s = fx25P(FX25_FLASH, x, y, h + S * 0.3, 0, 0, 0, 0.075, S * 1.5, S * 2.2); s.tex = 'star_08'; s.g = 232; s.b = 190; s.a = 0.7 * fl; s.fout = 0; s.rot = rand(-0.3, 0.3);
    const f = fx25P(FX25_FLASH, x, y, h + S * 0.35, 0, 0, 0, 0.17, S * 2.8, S * 3.6); f.tex = 'flare_01'; f.g = 190; f.b = 120; f.a = 0.45 * fl; f.fout = 0; f.rot = 0; }
  // the shock ring runs along the ground
  if (h < S * 0.8) { const q = fx25P(FX25_GLOWG, x, y, 0, 0, 0, 0, v === 'b' ? 0.42 : 0.26, S * 0.4, S * (v === 'b' ? 3.3 : 2.1)); q.tex = 'ring'; q.g = 214; q.b = 172; q.a = v === 'b' ? 0.62 : 0.3; q.fout = 0; q.ng = true; }
  // fireball: a dome of rolling fire that turns to soot
  const soot = v === 'b' ? [E[0] * 0.62, E[1] * 0.58, E[2] * 0.56] : [38, 34, 32]; if (e25) for (let i = 0; i < 3; i++) soot[i] += (E[i] - soot[i]) * e25.steam;
  for (let i = 0, n = N(v === 'c' ? 20 : v === 'b' ? 11 : 17); i < n; i++) { const a = i * 2.4 + rand(-0.4, 0.4), el = i / n, ce = Math.cos(el * 1.45), sp = S * rand(2.6, 4.3) * (v === 'c' ? 1.25 : 1), cool = (v === 'c' ? rand(0.7, 1.35) : v === 'b' ? rand(0.16, 0.34) : rand(0.4, 0.8)) * T;
    const q = fx25Puff(x + Math.cos(a) * S * 0.1, y + Math.sin(a) * S * 0.1, h + S * 0.12, Math.cos(a) * ce * sp, Math.sin(a) * ce * sp, (0.25 + Math.sin(el * 1.45)) * sp * (v === 'c' ? 0.7 : 1), cool * 1.2 + rand(0.5, 1.1) * T, S * rand(0.24, 0.32), S * rand(0.54, 0.74), soot[0], soot[1], soot[2], 0.95); q.drag = 4.6; q.rise = 46 * T; q.wind = 0.7; q.heat = B; q.cool = cool; q.fout = 0.42; q.spin = rand(-1.1, 1.1); q.sh = 0.6; }
  // the core rolls up into a mushroom cap on a stem of smoke
  if (r >= 34 && ld > 0.5) { const c = { x, y, h: h, r: S, R: S * 0.2, rho: S * 0.16, w: 5, t: 0, T: 1.15 * T, up: v === 'c' ? 1.3 : v === 'b' ? 1.45 : 1.75 }; FX25.caps.push(c);
    for (let i = 0, n = N(v === 'a' ? 20 : v === 'c' ? 18 : 14); i < n; i++) { const inner = i % 3 === 2, cool = (v === 'c' ? rand(0.9, 1.5) : v === 'b' ? rand(0.2, 0.45) : rand(0.65, 1.25)) * T; const q = fx25Puff(x, y, h + S * 0.3, 0, 0, 0, rand(2.3, 3.7) * T * (v === 'c' ? 1.1 : 1), S * rand(0.24, 0.32), S * rand(0.58, 0.86), soot[0], soot[1], soot[2], v === 'b' ? 0.62 : 0.9); q.cap = c; q.ca = i * 2.4 + rand(-0.3, 0.3); q.cp = rand(0, TAU); q.cr = inner ? 0.25 : rand(0.7, 1.15); q.lift = inner ? 0.14 : 0; q.heat = B; q.cool = cool; q.fout = 0.4; q.spin = rand(-0.7, 0.7); q.sh = 0.9; q.fin = 0.05; }
    FX25.wake.push({ x, y, r: S, t: 0, n: 0.12, gap: (v === 'b' ? 0.11 : 0.085) / ld, life: 1.15 * T, L: T, cr: soot[0], cg: soot[1], cb: soot[2], heat: v === 'b' ? 0.3 : 0.85, a: v === 'b' ? 0.7 : 1 }); }
  // dust pushed out along the ground: a low skirt, for shells a rolling wall
  for (let i = 0, n = N(v === 'b' ? 52 : 20); i < n; i++) { const a = i / n * TAU + rand(-0.15, 0.15), sp = S * (v === 'b' ? (i & 1 ? rand(5.2, 6.8) : rand(2.6, 4.8)) : rand(3, 5)), c = rand(0.85, 1.12);
    const q = fx25Puff(x + Math.cos(a) * S * 0.35, y + Math.sin(a) * S * 0.35, S * 0.04, Math.cos(a) * sp, Math.sin(a) * sp, S * (v === 'b' ? rand(0.35, 1.1) : rand(0.1, 0.4)), rand(1, 1.9) * T * (v === 'b' ? 0.7 + 0.6 * ld : 1), S * rand(0.13, 0.2), S * (v === 'b' ? rand(0.5, 0.92) : rand(0.36, 0.6)), E[0] * c, E[1] * c, E[2] * c, (v === 'b' ? 0.52 : 0.36) * (0.6 + 0.4 * ld)); q.drag = 3.7; q.wind = 0.6; q.fin = 0.04; q.fout = 0.12; q.spin = rand(-0.9, 0.9); q.sh = 0.3; }
  // the crown: jets of earth thrown up that hang, fall apart and rain back
  if (h < S * 0.5) for (let i = 0, n = N(v === 'b' ? 17 : 9); i < n; i++) { const a = i / n * TAU + rand(-0.2, 0.2), lean = rand(0.25, 0.62), V = rand(330, 560) * sp0 * (v === 'b' ? 1.25 : 1), dk = rand(0.38, 0.6) * lift;
    for (let j = 0; j < 3; j++) { const k = 1 - j * 0.24; const q = fx25P(FX25_DIRT, x + Math.cos(a) * S * 0.16, y + Math.sin(a) * S * 0.16, 3, Math.cos(a) * V * lean * k, Math.sin(a) * V * lean * k, V * k, rand(1.1, 1.6), S * rand(0.1, 0.15), S * rand(0.2, 0.3)); q.grav = 780; q.str = 0.17; q.r = E[0] * dk; q.g = E[1] * dk; q.b = E[2] * dk; q.fout = 0.45; q.len = S * 0.34; q.drag = 0.25; } }
  // stones, some of them burning
  for (let i = 0, n = N(v === 'b' ? 22 : 15); i < n; i++) { const a = Math.random() * TAU, sp = rand(60, 250) * sp0, burn = v === 'c' ? i % 4 !== 3 : v === 'a' ? i % 3 === 0 : false, sm = !burn && i % 4 === 1; const q = fx25P(FX25_ROCK, x, y, h + 4, Math.cos(a) * sp, Math.sin(a) * sp, rand(210, 470) * sp0, rand(2.2, 3.6), 0, 0); q.s0 = q.s1 = (burn ? rand(3, 5) : rand(1.6, 5.4)) * Math.min(1.5, 0.6 + S / 180); q.grav = 820; q.spin = rand(-11, 11); q.fout = 0.85; q.r = E[0] * 0.6; q.g = E[1] * 0.58; q.b = E[2] * 0.58; q.hot = burn ? 1 : 0; q.trail = burn ? rand(6, 9.5) * sp0 : sm ? rand(4, 6) * sp0 : 0; }
  // sparks and embers
  for (let i = 0, n = N(v === 'b' ? 38 : 28); i < n; i++) { const a = Math.random() * TAU, el = Math.random() * 1.35, V = rand(300, 900) * sp0, q = fx25P(FX25_STREAK, x, y, h + S * 0.15, Math.cos(a) * Math.cos(el) * V, Math.sin(a) * Math.cos(el) * V, Math.sin(el) * V * 0.9, rand(0.3, 0.9), rand(1.1, 1.9), 0.5); q.g = i % 3 ? 196 : 236; q.b = i % 3 ? 110 : 190; q.drag = 2.8; q.grav = 420; q.str = 0.05; q.fout = 0.35; }
  for (let i = 0, n = N(v === 'c' ? 34 : 16); i < n; i++) { const q = fx25Ember(x, y, h + S * rand(0.1, 0.8), S * 0.7, S * 1.1, rand(1.3, v === 'c' ? 3.8 : 2.4)); q.vx *= 3 * sp0; q.vy *= 3 * sp0; q.delay = rand(0, 0.35); }
  if (v === 'c') for (let i = 0, n = N(r >= 70 ? 6 : 4); i < n; i++) { const a = i * 2.4 + rand(-0.4, 0.4), d = rand(0.3, 1) * r; fx25Fire(x + Math.cos(a) * d, y + Math.sin(a) * d, rand(12, 22) * Math.min(1.6, 0.4 + r / 130), rand(2.8, 5)); }
  if (FX25.bl.length > 14) FX25.bl.shift(); FX25.bl.push({ x, y, h, r: S, t: 0, life: (v === 'c' ? 2.6 : v === 'b' ? 1.1 : 1.9) * T, T, v, c: [255, 240, 215], dim: 1 / (1 + near * 0.6) });
}
/* a fire burning on the ground (napalm, a wreck, debris): upright flames, embers, thin smoke, a flickering light */
function fx25Fire(x, y, r, life) {
  if (!fx25On()) return; fx25Ready(); if (FX25.em.length > 40) return;
  const n = r > 26 ? 7 : r > 14 ? 5 : 4;
  for (let i = 0; i < n; i++) { const a = i * 2.4 + rand(-0.5, 0.5), d = i ? Math.sqrt(i / n) * r * 0.85 : 0, s = r * (i ? rand(0.5, 0.85) : 1.05), q = fx25P(FX25_FLAME, x + Math.cos(a) * d, y + Math.sin(a) * d, 0, 0, 0, 0, life * (i ? rand(0.6, 1) : 1), s, s * 0.45); q.fin = 0.25; q.fout = 0.8; q.ca = Math.random() * FX25_FLM; q.v &= 1; q.cr = rand(16, 23); }
  const c = fx25P(FX25_GLOWG, x, y, 0, 0, 0, 0, life * 1.15, r * 1.5, r * 1.5); c.tex = 'coal'; c.a = 0.8; c.fin = 0.4; c.fout = 0.4;
  const m = fx25P(FX25_MARK, x, y, 0, 0, 0, 0, life + 5, r * 1.6, r * 1.6); m.tex = 'burn'; m.r = 18; m.g = 15; m.b = 13; m.a = 0.7; m.fin = 0.6; m.fout = 0.6;
  FX25.em.push({ x, y, r, t: 0, life, n: rand(0, 0.15), ph: Math.random() * 9 });
}
/* muzzle flash at height h, firing along ang on the ground. kind: a star, b tongue, c burst */
function fx25Muzzle(x, y, h, ang, big, col, kind) {
  if (!fx25On()) return; fx25Ready();
  const v = (window.__fxv && window.__fxv.muzzle) || kind || FX2_DEF.muzzle, A = FX25.A, S = big ? 1.5 : 1, ca = Math.cos(ang), sa = Math.sin(ang), M = SAVE.controls.muzzle == null ? 1 : SAVE.controls.muzzle;
  let cr = 255, cg = 186, cb = 96; if (col && col[0] === '#') { const c = parseInt(col.slice(1), 16); cr = c >> 16 & 255; cg = c >> 8 & 255; cb = c & 255; }
  // a jet from the muzzle along a world direction (dx, dy, dh); the projection shortens it, the width stays
  const jet = (tex, dx, dy, dh, len, wd, life, a, g, b) => { const q = fx25P(FX25_MUZ, x, y, h, dx, dy, dh, life, wd, wd); q.tex = tex; q.len = len; q.a = a * M; q.r = cr; q.g = g || cg; q.b = b || cb; q.fout = 0.25; q.ng = true; return q; };
  const core = (s, a) => { const q = fx25P(FX25_FLASH, x + ca * 3, y + sa * 3, h, 0, 0, 0, 0.05, s, s * 1.15); q.tex = 'dot'; q.g = 238; q.b = 196; q.a = a * M; q.fout = 0; q.ng = true; };
  const wisp = (n, life, s1, a, heat) => { for (let i = 0; i < n; i++) { const d = ang + rand(-0.35, 0.35), sp = rand(40, 95), s = fx25Puff(x + ca * 8, y + sa * 8, h, Math.cos(d) * sp, Math.sin(d) * sp, rand(4, 16), life * rand(0.8, 1.2), 2.5, s1 * rand(0.8, 1.2), 176, 172, 168, a); s.drag = 2.6; s.wind = 1; s.rise = 12; s.fin = 0.06; s.fout = 0.2; s.heat = heat; s.cool = 0.09; s.ng = true; } };
  const mz = A.mz[(Math.random() * A.mz.length) | 0];
  if (v === 'a') {
    jet(mz, ca, sa, 0, 58 * S, 12 * S, 0.055, 1); jet(mz, ca, sa, 0, 34 * S, 7 * S, 0.045, 0.9, 236, 190);
    for (let o = -1; o < 2; o += 2) { jet(A.trace_01, ca * 0.6 - sa * o * 0.8, sa * 0.6 + ca * o * 0.8, 0.1, 30 * S, 4.5 * S, 0.045, 0.95); jet(A.trace_01, -sa * o, ca * o, 0.25, 18 * S, 4 * S, 0.04, 0.9); }
    jet(A.trace_01, ca * 0.35, sa * 0.35, 1, 26 * S, 4.5 * S, 0.045, 0.95); // the prong that stands up
    core(9 * S, 1); if (Math.random() < 0.5) wisp(1, 0.7, 11, 0.24, 0.35); fx25Light(x + ca * 12, y + sa * 12, h + 4, 230 * S, 255, 188, 112, 1.5 * M, 0.07, true);
  } else if (v === 'b') {
    jet(mz, ca, sa, 0, 118 * S, 13 * S, 0.07, 1, 158, 66); jet(A.mz[3], ca, sa, 0, 62 * S, 8 * S, 0.055, 1, 226, 160);
    for (let o = -1; o < 2; o += 2) jet(mz, -sa * o, ca * o, 0.2, 26 * S, 5 * S, 0.05, 0.9);
    for (let i = 0, n = big ? 6 : 3; i < n; i++) { const a = ang + rand(-0.2, 0.2), V = rand(420, 900), q = fx25P(FX25_STREAK, x + ca * 10, y + sa * 10, h, Math.cos(a) * V, Math.sin(a) * V, rand(-40, 140), rand(0.12, 0.3), 1, 0.4); q.g = 205; q.b = 120; q.drag = 4; q.str = 0.045; q.fout = 0.2; q.ng = true; }
    core(8 * S, 1); wisp(1, 1, 15, 0.26, 0.4); fx25Light(x + ca * 34, y + sa * 34, h + 4, 300 * S, 255, 178, 100, 1.6 * M, 0.08, true);
  } else {
    for (let i = 0; i < 3; i++) { const q = fx25Puff(x + ca * (6 + i * 7) * S, y + sa * (6 + i * 7) * S, h, ca * 130 + rand(-30, 30), sa * 130 + rand(-30, 30), rand(0, 24), 0.42, 5 * S, (15 - i * 2) * S, 110, 102, 96, 0.6); q.heat = 1; q.cool = 0.13; q.drag = 8; q.fout = 0.1; q.ng = true; }
    for (let i = -1; i < 2; i++) jet(mz, Math.cos(ang + i * 0.38), Math.sin(ang + i * 0.38), 0, (i ? 34 : 50) * S, 13 * S, 0.05, 0.9);
    core(13 * S, 1); wisp(2, 1.8, 24, 0.36, 0.5); fx25Light(x + ca * 14, y + sa * 14, h + 5, 330 * S, 255, 212, 150, 1.9 * M, 0.065, true);
  }
}
/* bug blood from a hit at height h flying along dx, dy. n >= 9: a kill */
function fx25Blood(x, y, h, dx, dy, n, col, sp) {
  if (!fx25On()) return; fx25Ready();
  const l = Math.hypot(dx, dy) || 1, a0 = Math.atan2(dy / l, dx / l), S = sp || 160, kill = n >= 9, c = parseInt((col || '#e09a24').slice(1), 16), r = c >> 16 & 255, g = c >> 8 & 255, b = c & 255; if (h == null) h = 12;
  const drop = (spread, v0, v1, up0, up1, w, str, splat) => { const a = a0 + rand(-spread, spread), s = S * rand(v0, v1), q = fx25P(FX25_DROP, x, y, h, Math.cos(a) * s, Math.sin(a) * s, rand(up0, up1), 1.6, w, w * 0.8); q.r = r; q.g = g; q.b = b; q.a = 0.95; q.grav = 620; q.str = str; q.drag = 0.7; q.fout = 0.9; q.splat = splat; };
  for (let i = 0, m = Math.min(26, n * (kill ? 1.6 : 4)); i < m; i++) drop(0.45, 0.7, 2.6, 10, 130, rand(0.8, 1.5), 0.045, Math.random() < 0.35 ? rand(2.5, 5) : 0);
  if (kill) for (let i = 0, m = Math.min(22, n * 1.4); i < m; i++) drop(1.3, 0.15, 1.1, 90, 260, rand(1.5, 3), 0.028, rand(5, 13)); // gobs that arc and splash
  for (let i = 0, m = kill ? 4 : 1; i < m; i++) { const q = fx25Puff(x, y, h, Math.cos(a0) * S * rand(0.1, 0.5), Math.sin(a0) * S * rand(0.1, 0.5), rand(8, 40), kill ? rand(0.4, 0.65) : 0.28, 4, kill ? rand(16, 26) : 11, r * 0.8, g * 0.8, b * 0.8, 0.5); q.drag = 4; q.fin = 0.02; q.fout = 0.15; q.grav = 30; }
  if (kill) { const p = fx25Splat(x + Math.cos(a0) * 8, y + Math.sin(a0) * 8, 44, r * 0.8, g * 0.75, b * 0.7, 16); p.s0 = 12; p.cool = 5; p.delay = 0.06; p.fin = 0.12; }
}
const FX25_GRIT = [176, 166, 154], FX25_CHIP = [150, 140, 130]; // dust and chips of ash rock; the other planets have their own (earth25)
/* a bullet stopping at height h while flying along vx, vy. kind: a sparks (metal), b grit (rock), c ricochet (armour) */
function fx25Impact(x, y, h, vx, vy, n, kind) {
  if (!fx25On()) return; fx25Ready();
  let v = fx2V('impact'); if (v === 'm') v = kind || 'b'; if (h == null) h = 14; n = n || 3; const e25 = earth25(), gr = e25 && v === 'b' ? e25.dust : FX25_GRIT, cl = e25 ? e25.clod : FX25_CHIP, a0 = Math.atan2(-vy, -vx), ca = Math.cos(a0), sa = Math.sin(a0);
  const spark = (spread, v0, v1, up, life) => { const a = a0 + rand(-spread, spread), s = rand(v0, v1), q = fx25P(FX25_STREAK, x, y, h, Math.cos(a) * s, Math.sin(a) * s, rand(-0.1, up) * s, life * rand(0.6, 1.4), 1.1, 0.4); q.g = 208; q.b = 128; q.drag = 3.2; q.grav = 520; q.str = 0.045; q.fout = 0.3; q.ng = true; return q; };
  const dust = (s1, a, life, sp) => { const q = fx25Puff(x, y, h, ca * sp + rand(-18, 18), sa * sp + rand(-18, 18), rand(10, 50), life, 2.5, s1, gr[0], gr[1], gr[2], a); q.drag = 3; q.wind = 1; q.fin = 0.03; q.fout = 0.2; return q; };
  const star = (tex, s0, s1, life) => { const q = fx25P(FX25_FLASH, x, y, h, 0, 0, 0, life, s0, s1); q.tex = tex; q.g = 226; q.b = 170; q.fout = 0; q.ng = true; return q; };
  if (v === 'a') { for (let i = 0, m = n * 3 + 2; i < m; i++) spark(1.05, 240, 720, 0.9, 0.38); star('star_04', 15, 24, 0.08); dust(15, 0.35, 0.6, 50); fx25Light(x, y, h, 95, 255, 208, 140, 1.1, 0.07); }
  else if (v === 'b') { for (let i = 0; i < 4; i++) dust(rand(17, 29), 0.6, rand(0.7, 1.2), rand(40, 150));
    for (let i = 0, m = n + 3; i < m; i++) { const a = a0 + rand(-1.1, 1.1), s = rand(60, 210), q = fx25P(FX25_ROCK, x, y, h, Math.cos(a) * s, Math.sin(a) * s, rand(70, 210), rand(0.7, 1.2), 0, 0); q.s0 = q.s1 = rand(1.6, 3.2); q.hot = 0; q.grav = 700; q.spin = rand(-14, 14); q.r = cl[0]; q.g = cl[1]; q.b = cl[2]; q.fout = 0.75; }
    for (let i = 0; i < 2; i++) spark(0.8, 200, 420, 0.7, 0.15); fx25Light(x, y, h, 60, 255, 208, 140, 0.6, 0.05); }
  else { const f = star('star_08', 14, 32, 0.1); f.spin = 6; const q = spark(1.2, 850, 1200, 0.5, 0.4); q.s0 = 1.7; q.drag = 1.2; q.str = 0.075; for (let i = 0; i < n; i++) spark(0.7, 200, 480, 0.8, 0.18); dust(8, 0.22, 0.4, 30); fx25Light(x, y, h, 125, 255, 220, 160, 1.2, 0.08); }
}

/* ---------- lights ---------- */
function fx25Lights() {
  if (!LIT25.on) return; const t = G.t, e25 = earth25(), B = SAVE.controls.blast * (e25 ? e25.glare : 1);
  for (const b of FX25.bl) { const u = b.t / b.T, S = b.r, c = b.c, f = 1 - b.t / b.life, fk = 0.88 + 0.12 * Math.sin(t * 31 + b.x) * Math.sin(t * 19 + b.y);
    if (b.t < 0.13) lit25Light(b.x, b.y, b.h + d25G(b.x, b.y) + S * 0.35, S * (b.v === 'b' ? 7.5 : 6), '255,242,216', (b.v === 'b' ? 3.4 : 2.6) * B * b.dim * (1 - b.t / 0.13), true);
    const k = Math.min(1, u * 1.1); c[0] = 255; c[1] = 176 - 72 * k; c[2] = 96 - 62 * k; // the fireball: low and orange, then higher and redder
    lit25Light(b.x + G.wind.x * b.t * 0.6, b.y + S * 0.12, b.h + d25G(b.x, b.y) + S * (0.32 + 0.95 * (1 - Math.exp(-1.6 * u))), S * 6.4, c, (b.v === 'b' ? 2.6 : 3.8) * B * b.dim * f * f * fk, true); }
  for (const l of FX25.li) if (l.t < l.life) lit25Light(l.x, l.y, l.h + d25G(l.x, l.y), l.r, l.c, l.a * (1 - l.t / l.life), l.sh);
  for (const e of FX25.em) { const k = Math.min(1, e.t * 4) * Math.min(1, (e.life - e.t) / (e.life * 0.5)), fk = 0.8 + 0.13 * Math.sin(t * 17 + e.ph) + 0.1 * Math.sin(t * 29 + e.ph * 3); lit25Light(e.x + Math.sin(t * 13 + e.ph) * 1.5, e.y, e.r * 1.1 + d25G(e.x, e.y), e.r * 9 + 40, '255,134,52', 1.5 * k * fk, e.r > 12); }
}

/* ---------- drawing ---------- */
function fx25Start() { const m = ctx.getTransform(), X = FX25.xf; X.a = m.a; X.b = m.b; X.c = m.c; X.d = m.d; X.e = m.e; X.f = m.f; X.w = LIT25.nh ? LIT25.nh.width : 1e5; X.h = LIT25.nh ? LIT25.nh.height : 1e5; FX25.quads = 0; }
function fx25End() { const X = FX25.xf; ctx.setTransform(X.a, X.b, X.c, X.d, X.e, X.f); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
/* one quad: cell of a tinted sheet centred on screen-world (x, y), half sizes w, h, turned by rot, then flattened by q (1 = upright billboard, V25.KY = lying on the ground) */
function fx25Q(tn, sx, sy, sw, sh, x, y, w, h, rot, q, r, g, b, a) {
  const X = FX25.xf, px = X.a * x + X.e, py = X.d * y + X.f, R = (w > h ? w : h) * 1.42 * X.d; if (px < -R || py < -R || px > X.w + R || py > X.h + R) return; // the camera never turns, so X.b = X.c = 0
  const c = rot ? Math.cos(rot) : 1, s = rot ? Math.sin(rot) : 0;
  let x0 = -w, y0 = -h, x1 = w, y1 = h; const B = tn.box; FX25.quads++;
  if (B && (w > 0 ? w : -w) * X.a * 3.4 > sw) { // the empty margins of the picture are not drawn (small quads read blurred copies, whose edges reach further out, and cost nothing)
    if (tn.soft) { const e = 0.002 / a + 0.011; if (e >= 1) return; const m = Math.ceil((1 - Math.sqrt(Math.log(e) / -4.5)) * 64) - 2; if (m > 0) { sx += m; sy += m; sw -= m * 2; sh -= m * 2; x0 += w * m / 64; x1 = -x0; y0 += h * m / 64; y1 = -y0; } } // a faint dot is smaller: past here it changes no pixel by even half a step
    else { const i = (Math.round(sy / sh) * tn.boxN + Math.round(sx / sw)) * 4, l = B[i], u = B[i + 1], r = B[i + 2], d = B[i + 3], kx = 2 * w / sw, ky = 2 * h / sh; if (!r) return; sx += l; sy += u; sw = r - l; sh = d - u; x0 += l * kx; y0 += u * ky; x1 = x0 + sw * kx; y1 = y0 + sh * ky; } }
  if (X.box) { if (px - R < X.x0) X.x0 = px - R; if (py - R < X.y0) X.y0 = py - R; if (px + R > X.x1) X.x1 = px + R; if (py + R > X.y1) X.y1 = py + R; }
  const Q = GLX.Q, M = FX25.m || (FX25.m = { a: 1.5, b: 0, c: 0, d: 1.5, e: 0.5, f: 0.5 }), mx = (x0 + x1) / 2, my = (y0 + y1) / 2; M.a = X.a; M.d = X.d * q; M.e = px; M.f = py; // GLX.sprite (08z): no context state and no boxed numbers per puff
  Q[0] = sx; Q[1] = sy; Q[2] = sw; Q[3] = sh; Q[4] = mx * c - my * s; Q[5] = mx * s + my * c; Q[6] = x1 - x0; Q[7] = y1 - y0; Q[8] = c; Q[9] = s; Q[12] = r > 255 ? 255 : r; Q[13] = g > 255 ? 255 : g; Q[14] = b > 255 ? 255 : b;
  ctx.globalAlpha = a > 1 ? 1 : a; GLX.sprite(ctx, M, tn.glSrc, false, true);
}
function fx25Fade(q, k) { return q.a * (q.fin && q.t < q.fin ? q.t / q.fin : 1) * (k > q.fout ? (1 - k) / (1 - q.fout) : 1); }
function fx25Size(q, k) { return q.s0 + (q.s1 - q.s0) * (1 - (1 - k) * (1 - k)); }
function fx25Amb() { // the light smoke gets from sun and sky
  const o = FX25.ab || (FX25.ab = [1, 1, 1]); if (FX25.amb) { o[0] = FX25.amb[0]; o[1] = FX25.amb[1]; o[2] = FX25.amb[2]; return o; }
  if (typeof ATM !== 'undefined' && ATM.lit) { o[0] = ATM.lit[0]; o[1] = ATM.lit[1]; o[2] = ATM.lit[2]; return o; }
  const s = LIT25.sunK; o[0] = 0.2 + 0.8 * s; o[1] = 0.235 + 0.765 * s; o[2] = 0.36 + 0.62 * s; return o;
}

function fx25DrawGround() {
  if (!LIT25.on || !FX25.A || !FX25.n) return; fx25Start();
  const P = FX25.P, O = FX25.ORD, A = FX25.A, sy = V25.KY, sun = FX25.sw || (FX25.sw = lit25ToWorld(LIT25.sunView)), sk = LIT25.sunK, shx = -sun[0] / sun[2] * sk, shy = -sun[1] / sun[2] * sk;
  ctx.globalCompositeOperation = 'source-over';
  for (let z = FX25.n; z-- > 0;) { const q = P[O[z]]; if (q.k !== FX25_MARK) continue; if (!q.on || q.delay > 0) continue; // marks sort to the end of the list
    const k = q.t / q.life, s = q.cool > 1 ? q.s0 + (q.s1 - q.s0) * (1 - Math.exp(-q.t * q.cool)) : q.s1, a = fx25Fade(q, k);
    if (q.tex === 'sp') fx25Q(A.sp, q.v * 160, 0, 160, 160, q.x, d25Y(q.y, q.gz), s * (q.sx || 1), s * (q.sy || 1), q.rot, sy, q.r, q.g, q.b, a); else fx25Q(A.burn, 0, 0, 320, 320, q.x, d25Y(q.y, q.gz), s, s, q.rot, sy, q.r, q.g, q.b, a); }
  // shadows of what is in the air, thrown along the sun by day, straight below and faint at night
  const n = FX25.n; for (let z = 0; z < n; z++) { const q = P[O[z]]; if (q.k > FX25_ROCK || !q.on || q.delay > 0) continue; const k = q.t / q.life;
    if (q.k === FX25_ROCK) { if (q.s0 > 2) fx25Q(A.dot, 0, 0, 128, 128, q.x + shx * q.h, d25Y(q.y + shy * q.h, q.gz), q.s0 * 1.7, q.s0 * 1.7, 0, sy, 0, 0, 0, 0.6 * fx25Fade(q, k) / (1 + q.h * 0.012)); continue; }
    if (!q.sh || (n > 500 && O[z] & 1)) continue; const hot = q.heat > 0 ? 1 - Math.min(1, q.t / q.cool) : 0, s = fx25Size(q, k) * 1.25 + q.h * 0.1, a = q.sh * fx25Fade(q, k) * (0.1 + 0.22 * sk) * (1 - hot * 0.8) / (1 + q.h * 0.002); if (a > 0.01) fx25Q(A.dot, 0, 0, 128, 128, q.x + shx * q.h, d25Y(q.y + shy * q.h, q.gz), s, s, 0, sy, 8, 8, 12, a); }
  fx25End();
}

/* light from the point lights at a spot, for smoke, dirt and blood: colour into lit[0..2] (0..1+), screen angle it comes from into lit[3] */
function fx25At(x, y, h, s) {
  const o = FX25.lit, L = LIT25.L, sy = V25.KY, hz = V25.KZ; let r = 0, g = 0, b = 0, vx = 0, vy = 0;
  for (let i = 0; i < LIT25.n; i++) { const l = L[i], dx = l.x - x, dy = l.y - y, dh = l.h - h, d2 = dx * dx + dy * dy + dh * dh; if (d2 >= l.rad * l.rad) continue;
    const d = Math.sqrt(d2), at = (1 - d / l.rad) * (1 - d / l.rad) * l.a, sx = dx, su = dy * sy - dh * hz, near = d < s ? d / s : 1, w = at * (l.r + l.g) / 510 / (d + 8); r += l.r * at; g += l.g * at; b += l.b * at; vx += sx * w * near; vy += su * w * near; }
  const m = 1 / (255 + 0.55 * (r > g ? r : g)); o[0] = r * m; o[1] = g * m; o[2] = b * m; o[3] = Math.atan2(vy, vx); return o;
}
function fx25Heavy() { const f = FX25.fill || 0; return f > (FX25.lowres ? 0.6 : 1) * (AQ.level > 0 ? 0.8 : 1.5); } // by last frame's puffs, with some slack so it doesn't flip back and forth
function fx25Draw() {
  if (!LIT25.on || !FX25.A || !FX25.n) return; fx25Start();
  const P = FX25.P, O = FX25.ORD, A = FX25.A, n = FX25.n, sy = V25.KY, hz = V25.KZ, C = FX25_CELL, amb = fx25Amb(), ar = amb[0], ag = amb[1], ab = amb[2], DS = FX25_DIRS / TAU, sunA = LIT25.sunK > 0.05 ? Math.atan2(-LIT25.sunView[1], LIT25.sunView[0]) : -Math.PI / 2, X = FX25.xf, t = G.t;
  lit25Depth(true); // from here on, hidden behind whatever stands nearer the camera
  // glow lying on the ground first
  ctx.globalCompositeOperation = 'lighter';
  for (let z = n; z-- > 0;) { const q = P[O[z]]; if (q.k !== FX25_GLOWG || !q.on || q.delay > 0) continue; lit25Line(q.y); const k = q.t / q.life, s = q.tex === 'ring' ? q.s0 + (q.s1 - q.s0) * (1 - Math.pow(1 - k, 2.4)) : q.s1, a = fx25Fade(q, k); fx25Q(A[q.tex], 0, 0, 320, 320, q.x, d25Y(q.y, q.gz), s, s, q.rot, sy, q.r, q.g, q.b, q.tex === 'ring' ? a * a : a); }
  // A barrage stacks hundreds of soft puffs over each other: past a few screens' worth of them they go into a half-size buffer that is laid over the scene
  const big = ctx, half = FX25.lowres = fx25Heavy(); let fill = 0, H2 = null, base = null;
  { const w = Math.ceil(X.w / 2), h = Math.ceil(X.h / 2); H2 = FX25.half; if (!H2 || H2.width !== w || H2.height !== h) { if (H2) H2.destroy(); H2 = FX25.half = GLX.surface(w, h, { glow: true }); } } // made with the first effect, not in the middle of a barrage
  if (half) { const w = H2.width, h = H2.height;
    lit25Depth(false); fx25End(); base = big.getTransform(); ctx = H2.getContext(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.clearRect(0, 0, w, h);
    ctx.setTransform(X.a / 2, 0, 0, X.d / 2, X.e / 2, X.f / 2); fx25Start(); X.w = w; X.h = h; X.box = true; X.x0 = w; X.y0 = h; X.x1 = X.y1 = 0; lit25Depth(true, 2); }
  // smoke, fire, earth, stones, flames: back to front ('lighter' and 'source-over' share a batch on an opaque buffer)
  for (let z = 0; z < n; z++) { const q = P[O[z]]; if (q.k > FX25_FLAME) break; if (!q.on || q.delay > 0) continue;
    const k = q.t / q.life, s = fx25Size(q, k), a = fx25Fade(q, k); if (a < 0.01) continue; lit25Line(q.y + s * 0.4);
    if (q.k === FX25_PUFF) {
      fill += s * s; const hh = q.h > s * 0.34 ? q.h : s * 0.34 + q.h * 0.3, yy = d25Y(q.y, q.gz + hh); // a puff on the ground sits on it instead of sinking halfway in
      const hot = q.heat > 0 ? q.heat * (1 - q.t / q.cool) : 0, l = fx25At(q.x, q.y, q.gz + hh, s), S = s * 1.12, v = q.v * C;
      let d = Math.round((sunA - q.rot) * DS) % FX25_DIRS; if (d < 0) d += FX25_DIRS;
      ctx.globalCompositeOperation = 'source-over'; fx25Q(A.lit, d * C, v, C, C, q.x, yy, S, S, q.rot, 1, q.r * ar, q.g * ag, q.b * ab, a);
      ctx.globalCompositeOperation = 'lighter';
      if (q.fill) fx25Q(A.lit, ((d + 8) % FX25_DIRS) * C, v, C, C, q.x, yy, S, S, q.rot, 1, q.r * ar * q.fill, q.g * ag * q.fill, q.b * ab * q.fill, a); // steam: light goes through it, so its far side is not dark
      if (l[0] > 0.03) { d = Math.round((l[3] - q.rot) * DS) % FX25_DIRS; if (d < 0) d += FX25_DIRS; const m = 0.62 * (1 - 0.7 * Math.max(0, hot)); fx25Q(A.lit, d * C, v, C, C, q.x, yy, S, S, q.rot, 1, (q.r * 0.72 + 46) * l[0] * m, (q.g * 0.72 + 46) * l[1] * m, (q.b * 0.72 + 46) * l[2] * m, a); }
      if (hot > 0) { const f = Math.min(FX25_STG - 1, (1 - hot) * FX25_STG), i = f | 0, w = f - i; fx25Q(A.em, i * C, v, C, C, q.x, yy, S, S, q.rot, 1, 255, 255, 255, Math.min(1, a * 1.1) * (1 - w)); if (w > 0.04 && i < FX25_STG - 1) fx25Q(A.em, (i + 1) * C, v, C, C, q.x, yy, S, S, q.rot, 1, 255, 255, 255, Math.min(1, a * 1.1) * w); }
    } else if (q.k === FX25_ROCK) {
      ctx.globalCompositeOperation = 'source-over'; const l = fx25At(q.x, q.y, q.gz + q.h, 0); let f = (q.rot * FX25_RF / TAU | 0) % FX25_RF; if (f < 0) f += FX25_RF; const yy = d25Y(q.y, q.gz + q.h + s * 0.6);
      fx25Q(A.rk, f * FX25_RK, q.v * FX25_RK, FX25_RK, FX25_RK, q.x, yy, s * 1.4, s * 1.4, 0, 1, q.r * (ar + l[0] * 0.8), q.g * (ag + l[1] * 0.8), q.b * (ab + l[2] * 0.8), a);
      if (q.hot > 0 && k < 0.8) { ctx.globalCompositeOperation = 'lighter'; const m = 1 - k / 0.8; fx25Q(A.dot, 0, 0, 128, 128, q.x, yy, s * 2.2, s * 2.2, 0, 1, 255, 120, 36, m); fx25Q(A.dot, 0, 0, 128, 128, q.x, yy, s, s, 0, 1, 255, 220, 140, m); }
    } else if (q.k === FX25_DIRT || q.k === FX25_DROP) { // stretched along the way they fly on the screen
      ctx.globalCompositeOperation = 'source-over'; const l = fx25At(q.x, q.y, q.gz + q.h, 0), sx = q.vx, su = q.vy * sy - q.vh * hz, sp = Math.sqrt(sx * sx + su * su), yy = d25Y(q.y, q.gz + q.h), rot = Math.atan2(su, sx) + Math.PI / 2, m = q.k === FX25_DIRT ? 0.7 : 0.9;
      if (q.k === FX25_DIRT) fx25Q(A.dt, q.v * 64, 0, 64, 160, q.x, yy, s * 1.25 * q.flip, (q.len + sp * q.str) * 0.5, rot, 1, q.r * (ar + l[0] * m), q.g * (ag + l[1] * m), q.b * (ab + l[2] * m), a);
      else fx25Q(A.core, 0, 0, 128, 128, q.x, yy, s, Math.max(s, sp * q.str * 0.5), rot, 1, q.r * (ar + l[0] * m), q.g * (ag + l[1] * m), q.b * (ab + l[2] * m), a);
    } else { // flame: stands on its foot
      const grow = Math.min(1, q.t / q.fin) * (k > q.fout ? (1 - k) / (1 - q.fout) : 1), H = s * 1.9 * grow * (0.9 + 0.1 * Math.sin(t * 9 + q.ca)), f = ((t * q.cr + q.ca) | 0) % FX25_FLM; if (H < 0.6) continue;
      ctx.globalCompositeOperation = 'source-over'; fx25Q(A.fl, f * FX25_FW, q.v * FX25_FH, FX25_FW, FX25_FH, q.x + G.wind.x * H * 0.004, d25Y(q.y, q.gz) - H * 0.92, s * 0.92 * q.flip, H, G.wind.x * 0.006, 1, 255, 255, 255, Math.min(1, grow * 1.5) * 0.96);
    } }
  FX25.fill = fill * 4.5 * LIT25.cam.k * LIT25.cam.k / (LIT25.nh.width * LIT25.nh.height); // screens' worth of puffs
  if (half) { X.box = false; lit25Depth(false); fx25End(); ctx = big; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const x0 = Math.max(0, Math.floor(X.x0) - 2), y0 = Math.max(0, Math.floor(X.y0) - 2), w = Math.min(H2.width, Math.ceil(X.x1) + 2) - x0, h = Math.min(H2.height, Math.ceil(X.y1) + 2) - y0; if (w > 0 && h > 0) ctx.drawImage(H2, x0, y0, w, h, x0 * 2, y0 * 2, w * 2, h * 2); // only where something was drawn
    ctx.setTransform(base); fx25Start(); lit25Depth(true); }
  // sparks, embers, flashes on top
  ctx.globalCompositeOperation = 'lighter';
  for (let z = n; z-- > 0;) { const q = P[O[z]]; if (q.k < FX25_STREAK) break; if (!q.on || q.delay > 0 || q.k === FX25_MARK || q.k === FX25_GLOWG) continue;
    const k = q.t / q.life, s = fx25Size(q, k); let a = fx25Fade(q, k); const yy = d25Y(q.y, q.gz + q.h); lit25Line(q.y + s * 0.4);
    if (q.k === FX25_STREAK) { const sx = q.vx, su = q.vy * sy - q.vh * hz, sp = Math.sqrt(sx * sx + su * su); fx25Q(A.trace_01, 0, 0, 256, 256, q.x, yy, s * 2.4, Math.max(s * 1.5, sp * q.str * 0.62), Math.atan2(su, sx) + Math.PI / 2, 1, q.r, q.g * (1 - k * 0.45), q.b * (1 - k * 0.7), a); }
    else if (q.k === FX25_EMBER) { a *= 0.6 + 0.4 * Math.sin(t * q.flick + q.rot); fx25Q(A.dot, 0, 0, 128, 128, q.x, yy, s * 1.7, s * 1.7, 0, 1, 255, q.g * (1 - k * 0.5), q.b * (1 - k), a); }
    else if (q.k === FX25_FLASH) { const T = A[q.tex], w = T.width; fx25Q(T, 0, 0, w, w, q.x, yy, s, s, q.rot, 1, q.r, q.g, q.b, a); }
    else { const sx = q.vx, su = q.vy * sy - q.vh * hz, sp = Math.sqrt(sx * sx + su * su) || 0.01, L = q.len * sp * 0.5; fx25Q(q.tex, 0, 0, 256, 256, q.x + sx / sp * L * 0.86, yy + su / sp * L * 0.86, s, Math.max(L, s * 0.5), Math.atan2(su, sx) + Math.PI / 2, 1, q.r, q.g, q.b, a); } }
  lit25Depth(false); fx25End();
}

/* the bloom map: E(x, y, radius, 'r,g,b', alpha) in screen-world coordinates */
function fx25Glow(E) {
  if (!LIT25.on || !FX25.A) return; const bv = fx2V('bloom'), K = bv === 'c' ? 0.8 : bv === 'b' ? 0.5 : 0.22, P = FX25.P, O = FX25.ORD;
  for (let z = 0; z < FX25.n; z++) { const q = P[O[z]]; if (!q.on || q.ng || q.delay > 0) continue; const k = q.t / q.life;
    if (q.k === FX25_PUFF) { if (q.heat <= 0 || q.t >= q.cool) continue; const hot = q.heat * (1 - q.t / q.cool), s = fx25Size(q, k); if (s < 5) continue; const hh = Math.max(q.h, s * 0.34); E(q.x, d25Y(q.y, q.gz + hh), s * 1.35, hot > 0.7 ? '255,206,128' : hot > 0.35 ? '255,128,42' : '196,58,16', K * hot * 0.36 * q.a); }
    else if (q.k === FX25_FLASH) E(q.x, d25Y(q.y, q.gz + q.h), fx25Size(q, k) * 0.8, '255,226,180', fx25Fade(q, k) * K * 0.8);
    else if (q.k === FX25_FLAME) E(q.x, d25Y(q.y, q.gz + q.s0 * 0.8), q.s0 * 1.5, '255,120,36', K * 0.26 * Math.min(1, q.t / q.fin) * (k > q.fout ? (1 - k) / (1 - q.fout) : 1));
    else if (q.k === FX25_EMBER) E(q.x, d25Y(q.y, q.gz + q.h), 5, '255,130,40', K * 0.7 * fx25Fade(q, k)); }
}
