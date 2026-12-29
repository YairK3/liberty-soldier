/* ===================== sky25: tracers, everything that comes from the sky, and weather for the 2.5D camera =====================
   GPU renderer only, and only while LIT25.on (js/08y-lit25.js). Nothing here touches the top-down game.

   Per frame, in this order (screen-world transform on ctx, see d25Y):
     sky25Update(dt)                    once per game step: clock and wind drift
     sky25Tracer / Laser / Column / Shell / Strike / Weather(...)   say what exists this frame (they only queue; the queue empties after the frame was drawn)
     sky25Lights()                      between lit25Begin and lit25Pass: pushes the 3D lights
     sky25DrawGround()                  on the bare ground, before units and the light pass: scorch, shadows, rain rings
     sky25Draw()                        after the light pass: the air (two shader passes), then flakes, rain, beams, ordnance, tracers
     sky25Glow(E)                       bloom map, E(screenX, screenY, radius, 'r,g,b', alpha)
   sky25Clear() resets everything (new mission).

   Knobs the game may set: SKY25.amb = [r, g, b] 0-1 (light on the air and flakes; default from LIT25.sunK), SKY25.eye = { x, y, r, k }
   (the air thins to k around this ground point, so the soldier stays readable; null = off).

   The air (fog, storm dust, rain mist, haze) is a real height volume: the shader rebuilds each pixel's world point from the NH
   buffer and marches from that surface toward the camera, so a skitter drowns in ground fog while a titan's back stands clear. */
const SKY25 = { t: 0, ready: false, low: null, at: null, tn: null, S: {}, done: true, amb: null, air: [1, 1, 1], eye: null, map: null, mw: [1, 1], lm: null, // written by 08l-air25: ground heights and low ground of this world; the frame's light map
  sky: { mist: 0, mistC: [0.62, 0.66, 0.7], shaft: 0, sunC: [1, 0.8, 0.55], cloud: 0, aur: 0, snake: 0, snakeC: [0.7, 0.6, 0.5], front: 0, fx: 0, ahead: 1 }, cx: 0, cy: 0,
  dx: 0, dy: 0, wx: 14, wy: -4, roll: 0, flash: 0, bolt: { x: 0, y: 0 },
  n: { tr: 0, la: 0, co: 0, sh: 0, st: 0, we: 0 }, Q: { tr: [], la: [], co: [], sh: [], st: [], we: [] }, V: { x0: 0, y0: 0, x1: 0, y1: 0 }, m: { k: 1, e: 0, f: 0 }, g: null, nz: null, bits: 0 };
const S25R = new Float32Array(4096); { let s = 90210; for (let i = 0; i < 4096; i++) { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; S25R[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296; } }
function s25r(i, s) { return S25R[(Math.imul(i, 13) + Math.imul(s, 397)) & 4095]; }
function s25ss(a, b, x) { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
function s25wrap(v, n) { v %= n; return v < 0 ? v + n : v; }
const S25RGB = new Map();
function s25rgb(c) { if (typeof c !== 'string') return c; let v = S25RGB.get(c); if (!v) { v = c[0] === '#' ? [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)) : (c.match(/[\d.]+/g) || [255, 255, 255]).slice(0, 3).map(Number); if (S25RGB.size > 200) S25RGB.clear(); S25RGB.set(c, v); } return v; }

/* ---------- baked once: a noise tile for the air shader and one sprite atlas ---------- */
function s25noise(T, cells, oct, seed, gain) { // tiling value noise, 0-1
  const o = new Float32Array(T * T); let amp = 1, tot = 0;
  for (let q = 0; q < oct; q++, cells *= 2, amp *= gain) {
    const c = Math.min(cells, T); tot += amp;
    for (let y = 0; y < T; y++) { const fy = y * c / T, y0 = fy | 0, ty = fy - y0, sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10), a0 = y0 % c, a1 = (y0 + 1) % c;
      for (let x = 0; x < T; x++) { const fx = x * c / T, x0 = fx | 0, tx = fx - x0, sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10), b0 = x0 % c, b1 = (x0 + 1) % c, s = seed + q * 31;
        const h = (i, j) => S25R[(Math.imul(i + 1, 1597) ^ Math.imul(j + 1, 3571) ^ Math.imul(s, 911)) & 4095];
        const u = h(b0, a0) + (h(b1, a0) - h(b0, a0)) * sx, v = h(b0, a1) + (h(b1, a1) - h(b0, a1)) * sx; o[y * T + x] += (u + (v - u) * sy) * amp; } } }
  let lo = 9, hi = -9; for (const v of o) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < o.length; i++) o[i] = (o[i] - lo) / (hi - lo); return o;
}
function s25warp(n, T, wa, wb, amt) { const o = new Float32Array(T * T); for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const i = y * T + x, fx = x + (wa[i] - 0.5) * amt + T * 4, fy = y + (wb[i] - 0.5) * amt + T * 4, x0 = fx | 0, y0 = fy | 0, a = fx - x0, b = fy - y0, X0 = x0 % T, X1 = (x0 + 1) % T, Y0 = y0 % T * T, Y1 = (y0 + 1) % T * T;
  o[i] = (n[Y0 + X0] * (1 - a) + n[Y0 + X1] * a) * (1 - b) + (n[Y1 + X0] * (1 - a) + n[Y1 + X1] * a) * b; } return o; }
function s25build() {
  if (SKY25.ready) return; SKY25.ready = true;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const T = 256, wa = s25noise(T, 3, 3, 5, 0.5), wb = s25noise(T, 3, 3, 9, 0.5), nA = s25warp(s25noise(T, 4, 5, 1, 0.5), T, wa, wb, 60), nB = s25warp(s25noise(T, 6, 5, 2, 0.55), T, wb, wa, 40), nC = s25noise(T, 16, 4, 3, 0.6), nD = s25warp(s25noise(T, 5, 6, 4, 0.52), T, wa, wb, 16);
  { // 257 px: the last row and column repeat the first, so fract() in the shader has no seam. R soft masses, G billows, B fine grain
    const c = SKY25.nz = mk(T + 1, T + 1), g = c.getContext('2d'), d = g.createImageData(T + 1, T + 1); for (let y = 0; y <= T; y++) for (let x = 0; x <= T; x++) { const i = (y % T) * T + x % T, p = (y * (T + 1) + x) * 4; d.data[p] = nA[i] * 255; d.data[p + 1] = nD[i] * 255; d.data[p + 2] = nC[i] * 255; d.data[p + 3] = 255; } g.putImageData(d, 0, 0); }
  { // cloud cover for the light map (08l): the same field the light shafts read in S25_AIR, so a shaft ends in its own patch of sun
    const cl = (a, b) => { const c = mk(T, T), g = c.getContext('2d'), d = g.createImageData(T, T); for (let i = 0; i < T * T; i++) { d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = 255 * s25ss(a, b, nA[i]); } g.putImageData(d, 0, 0); return c; };
    SKY25.c0 = cl(0.5, 0.68); SKY25.c1 = cl(0.24, 0.5); }
  SKY25.lo = nA; // the CPU reads it too: where gusts thicken the flakes
  const AT = mk(1024, 1088), g = AT.getContext('2d'), S = SKY25.S; let px = 0, py = 0, row = 0;
  const N = (n, x, y) => n[((y | 0) & 255) * T + ((x | 0) & 255)];
  /* fn(u, v, x, y) -> alpha, or [r, g, b, a] (0-1); u, v in -1..1 */
  const spr = (id, w, h, fn) => { if (px + w > 1024) { px = 0; py += row + 2; row = 0; } const d = g.createImageData(w, h), D = d.data; for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p += 4) { const r = fn((x + 0.5) / w * 2 - 1, (y + 0.5) / h * 2 - 1, x, y); if (typeof r === 'number') { D[p] = D[p + 1] = D[p + 2] = 255; D[p + 3] = r * 255 + S25R[(x * 7 + y * 131) & 4095] * 0.99; if (r <= 0.0005) D[p + 3] = 0; } else { D[p] = r[0] * 255; D[p + 1] = r[1] * 255; D[p + 2] = r[2] * 255; D[p + 3] = r[3] * 255; } }
    g.putImageData(d, px, py); S[id] = [px, py, w, h]; px += w + 2; if (h > row) row = h; };
  const halo = r => { r = Math.abs(r); return r >= 1 ? 0 : (0.72 * Math.exp(-r * r * 7) + 0.28 * Math.exp(-r * 3)) * (1 - r * r) * (1 - r * r); };
  const core = r => s25ss(1, 0.35, Math.abs(r));
  spr('halo', 128, 128, (u, v) => halo(Math.hypot(u, v))); spr('core', 64, 64, (u, v) => core(Math.hypot(u, v)));
  spr('bhalo', 128, 8, u => halo(u)); spr('bcore', 64, 8, u => core(u));
  spr('fhalo', 64, 256, (u, v) => halo(u) * Math.pow((v + 1) / 2, 1.5)); spr('fcore', 32, 256, (u, v) => core(u) * Math.pow((v + 1) / 2, 1.1));
  // a tracer lying along x, head on the right
  spr('streak', 256, 32, (u, v) => { const x = (u + 1) / 2, w = 0.25 + 0.75 * x, hd = x > 0.94 ? Math.sqrt(Math.max(0, 1 - ((x - 0.94) / 0.06) ** 2)) : 1, r = Math.abs(v) / Math.max(0.02, w * hd); return r >= 1 ? 0 : Math.pow(x, 1.7) * (1 - r * r) * (1 - r * r); });
  // energy that runs down a beam: braided filaments, tiles vertically
  spr('energy', 128, 512, (u, v, x, y) => { const a = y / 512 * TAU; let s = 0; for (let q = 0; q < 5; q++) { const c = 0.62 * Math.sin(a * (1 + q % 3) + q * 1.9) * (0.55 + 0.35 * Math.sin(a * 2 + q)) , w = 0.035 + 0.03 * Math.sin(a * 3 + q * 2.2) ** 2; s += Math.exp(-(((u - c) / w) ** 2)) * (0.35 + 0.65 * Math.sin(a * (2 + q) + q * 3) ** 2); }
    const n = N(nB, x * 1.6, y / 2); return Math.min(1, s * 0.75 + s25ss(0.55, 0.9, n) * 0.5) * (1 - u * u) * (1 - u * u); });
  spr('ring', 256, 256, (u, v) => { const r = Math.hypot(u, v), a = Math.atan2(v, u); if (r >= 1) return 0; const n = N(nB, 128 + Math.cos(a) * 70, 128 + Math.sin(a) * 70), c = 0.8 + 0.1 * (n - 0.5), e = Math.abs(r - c); return Math.min(1, (r > c ? Math.exp(-((e / 0.045) ** 2)) : 0.75 * Math.exp(-((e / 0.05) ** 2)) + 0.25 * Math.exp(-e / 0.1)) * (0.25 + 1.1 * n)) * s25ss(1, 0.93, r) * s25ss(0.15, 0.6, r); });
  spr('rip', 64, 64, (u, v) => { const r = Math.hypot(u, v); return Math.min(1, Math.exp(-(((r - 0.86) / 0.07) ** 2)) + 0.4 * Math.exp(-(((r - 0.5) / 0.07) ** 2))); });
  spr('scorch', 256, 256, (u, v, x, y) => { const r = Math.hypot(u, v) + (N(nB, x, y) - 0.5) * 0.5; return s25ss(0.92, 0.25, r) * (0.75 + 0.25 * N(nC, x, y)) * s25ss(1, 0.85, Math.hypot(u, v)); });
  spr('molten', 256, 256, (u, v, x, y) => { const r = Math.hypot(u, v), n = N(nB, x * 1.3, y * 1.3), k = 1 - Math.abs(2 * n - 1), c = N(nC, x, y); const vein = s25ss(0.72 - 0.35 * (1 - r), 0.98, k); return Math.min(1, vein * 0.9 + s25ss(0.5, 0.05, r) * (0.6 + 0.4 * c)) * s25ss(0.98, 0.3, r + (n - 0.5) * 0.25); });
  for (let q = 0; q < 4; q++) spr('puff' + q, 128, 128, (u, v, x, y) => { // a lit smoke puff: grey carries the shading (light from the top left)
    const ox = q * 61, oy = q * 97, n = N(nD, x * 0.8 + ox, y * 0.8 + oy), f = N(nC, x * 0.7 + oy, y * 0.7 + ox), r = Math.hypot(u, v) + (0.5 - n) * 0.8 + (f - 0.5) * 0.12; const a = s25ss(0.86, 0.38, r) * s25ss(1, 0.8, Math.hypot(u, v));
    const e = n - N(nD, (x - 7) * 0.8 + ox, (y - 9) * 0.8 + oy), l = Math.max(0.3, Math.min(1, 0.68 - u * 0.12 - v * 0.24 + e * 1.4)); return [l, l, l, a * 0.9]; });
  for (let q = 0; q < 6; q++) spr('flake' + q, 24, 24, (u, v) => { const a = Math.atan2(v, u), r = Math.hypot(u, v), R = 0.5 + 0.22 * Math.sin(a * 2 + q * 2.1) + 0.14 * Math.sin(a * 3 + q * 4.4) + 0.08 * Math.sin(a * 7 + q); const l = 0.75 + 0.25 * Math.sin(u * 4 + v * 3 + q); return [l, l, l, s25ss(R + 0.16, R - 0.16, r)]; });
  for (let q = 0; q < 2; q++) spr('soft' + q, 64, 64, (u, v) => { const a = Math.atan2(v, u), r = Math.hypot(u, v * (1.25 + q * 0.3)) + 0.07 * Math.sin(a * 2 + q * 2) + 0.04 * Math.sin(a * 5 + q); return s25ss(0.86, 0.1, r) * s25ss(1, 0.85, Math.hypot(u, v)); });
  spr('rain', 16, 128, (u, v) => { const y = (v + 1) / 2; return Math.pow(y, 1.5) * s25ss(1, 0.94, y) * Math.exp(-u * u * 7) * (1 - u * u); });
  spr('drip', 64, 32, (u, v, x, y) => { let s = 0; for (let i = 0; i < 8; i++) { const a = (i + 0.15 + 0.7 * s25r(i, 5)) / 8 * Math.PI, R = 0.22 + 0.68 * s25r(i, 3), cx = Math.cos(a) * R, cy = 0.9 - Math.sin(a) * R * 1.5, d = Math.hypot(u - cx, (v - cy) * 0.5); s += (0.4 + 0.6 * s25r(i, 6)) * Math.exp(-((d / (0.03 + 0.05 * s25r(i, 7))) ** 2)); } return Math.min(1, s); });
  for (let q = 0; q < 3; q++) spr('lick' + q, 64, 128, (u, v, x, y) => { // a tongue of plasma, root at the bottom
    const t = (1 - v) / 2, n = N(nB, x * 1.4 + q * 70, y * 0.9 + q * 41) - 0.5, w = (0.62 * Math.pow(1 - t, 0.75) + 0.06) * s25ss(0, 0.1, t + 0.03), c = n * 0.8 * t + 0.12 * Math.sin(t * 5 + q * 2); const r = Math.abs(u - c) / Math.max(0.03, w); return s25ss(1, 0.1, r) * s25ss(1, 0.5, t) * (0.7 + 0.6 * (N(nC, x, y) - 0.2)) * s25ss(1, 0.9, Math.abs(u)); });
  /* solid bodies, nose down: a surface of revolution lit from the top left, the nose glowing with re-entry heat */
  const body = (id, w, h, R, C, heat) => spr(id, w, h, (u, v, x, y) => { const t = (v + 1) / 2, r = R(t); if (r <= 0) return [0, 0, 0, 0]; const s = u / r, aa = s25ss(1.03, 1 - 2.4 / (w * r), Math.abs(s)); if (aa <= 0) return [0, 0, 0, 0]; const z = Math.sqrt(Math.max(0, 1 - s * s)), dr = (R(Math.min(1, t + 0.02)) - R(Math.max(0, t - 0.02))) / 0.04 * w / h, ny = dr, l = Math.hypot(s, ny, z) || 1;
    const df = Math.max(0, (-s * 0.55 - ny * 0.45 + z * 0.62) / l), sp = Math.pow(Math.max(0, (-s * 0.42 - ny * 0.3 + z * 0.86) / l), 26), c = C(t, s, x, y), k = 0.2 + 0.95 * df, q = heat * s25ss(0.45, 1, t + (N(nC, x, y) - 0.5) * 0.25), rim = Math.pow(1 - z / l, 2) * q; return [Math.min(1, c[0] * k + sp * 0.35 + q * 1.05 + rim), Math.min(1, c[1] * k + sp * 0.35 + q * q * 0.75 + rim * 0.5), Math.min(1, c[2] * k + sp * 0.35 + q * q * q * 0.45), aa * s25ss(0, 0.012, t) * s25ss(1, 0.99, t)]; });
  body('pod', 96, 176, t => t < 0.08 ? 0.5 + t * 2 : t < 0.7 ? 0.66 + 0.1 * Math.min(1, (t - 0.08) * 6) : 0.76 * Math.sqrt(Math.max(0, 1 - ((t - 0.7) / 0.3) ** 2)), (t, s) => { const seam = Math.abs(((s + 1.05) * 2.6) % 1 - 0.5) > 0.455 || Math.abs((t * 7) % 1 - 0.5) > 0.47, st = t > 0.2 && t < 0.29; return seam ? [0.09, 0.1, 0.11] : st ? [0.85, 0.63, 0.12] : [0.3, 0.33, 0.37]; }, 0.85);
  body('bomb', 48, 144, t => t < 0.2 ? 0.75 - t * 1.4 : t < 0.32 ? 0.47 : t < 0.72 ? 0.47 + 0.13 * Math.sin((t - 0.32) / 0.4 * Math.PI / 2) : 0.6 * Math.sqrt(Math.max(0, 1 - ((t - 0.72) / 0.28) ** 2)), (t, s) => t < 0.2 ? (Math.abs(s) < 0.12 || Math.abs(s) > 0.8 ? [0.32, 0.33, 0.33] : [0.1, 0.1, 0.11]) : t > 0.64 && t < 0.69 ? [0.8, 0.6, 0.12] : [0.27, 0.29, 0.25], 0.12);
  body('shell', 32, 112, t => t < 0.62 ? 0.5 : 0.5 * Math.sqrt(Math.max(0, 1 - ((t - 0.62) / 0.38) ** 2)), () => [0.5, 0.42, 0.34], 1.2);
  spr('rock', 128, 128, (u, v, x, y) => { const a = Math.atan2(v, u), r = Math.hypot(u, v), R = 0.72 + 0.09 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 5 + 2) + 0.03 * Math.sin(a * 11); if (r > R + 0.02) return [0, 0, 0, 0]; const e = N(nB, x * 1.5 + 6, y * 1.5 + 6) - N(nB, x * 1.5, y * 1.5), z = Math.sqrt(Math.max(0, 1 - (r / R) ** 2)), k = Math.max(0.1, 0.25 + z * 0.4 - (u * 0.3 + v * 0.35) + e * 2), n = 1 - Math.abs(2 * N(nB, x * 1.2 + 40, y * 1.2 + 9) - 1), q = s25ss(0.8, 0.98, n) * 0.9 + s25ss(-0.1, 0.8, v + u * 0.4) * 0.95; return [Math.min(1, 0.3 * k + q), Math.min(1, 0.25 * k + q * q * 0.6), Math.min(1, 0.22 * k + q * q * q * 0.25), s25ss(R, R - 0.05, r)]; });
  { const c = SKY25.map0 = mk(2, 2), g = c.getContext('2d'); g.fillStyle = 'rgb(64,0,0)'; g.fillRect(0, 0, 2, 2); const d = SKY25.white = mk(2, 2), q = d.getContext('2d'); q.fillStyle = '#fff'; q.fillRect(0, 0, 2, 2); }
  SKY25.at = AT; SKY25.tn = GLX.tint(AT, 255, 255, 255, 1);
}

/* ---------- quads: everything airborne is one atlas, so the whole sky is one or two batches ---------- */
function s25open() { s25build(); const g = SKY25.g = ctx, M = g.getTransform(), m = SKY25.m; m.k = M.a; m.e = M.e; m.f = M.f; return g; }
function s25close() { const m = SKY25.m, g = SKY25.g; g.setTransform(m.k, 0, 0, m.k, m.e, m.f); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
/* sprite id centred at screen-world (x, y), w × h units, turned by a cosine and sine; v0..v1 = the part of its height to use */
function s25q(s, x, y, w, h, c, n, cr, cg, cb, a, v0, v1) {
  if (!(a > 0.003)) return; const g = SKY25.g, m = SKY25.m, t = SKY25.tn.glTint, k = m.k; if (a > 1) a = 1;
  t[0] = cr > 255 ? 255 : cr; t[1] = cg > 255 ? 255 : cg; t[2] = cb > 255 ? 255 : cb; g.globalAlpha = a;
  g.setTransform(k * c, k * n, -k * n, k * c, k * x + m.e, k * y + m.f);
  if (v0 === undefined) g.drawImage(SKY25.tn, s[0], s[1], s[2], s[3], -w / 2, -h / 2, w, h); else g.drawImage(SKY25.tn, s[0], s[1] + s[3] * v0, s[2], s[3] * (v1 - v0), -w / 2, -h / 2, w, h);
}
/* a sprite that lies along x, stretched from (x0, y0) to its head (x1, y1) */
function s25line(s, x0, y0, x1, y1, w, cr, cg, cb, a) { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1; s25q(s, (x0 + x1) / 2, (y0 + y1) / 2, l, w, dx / l, dy / l, cr, cg, cb, a); }
/* a vertical beam of width w from the ground point (x, by) up to top, with a round foot that lies on the ground */
function s25beam(kind, x, by, top, w, cr, cg, cb, a) { const S = SKY25.S; if (by <= top) return; s25q(S['b' + kind], x, (by + top) / 2, w, by - top, 1, 0, cr, cg, cb, a); const h = w * 0.5 * V25.KY; s25q(S[kind], x, by + h / 2, w, h, 1, 0, cr, cg, cb, a, 0.5, 1); }

/* ---------- the queue ---------- */
function s25push(k) { if (SKY25.done) s25empty(); const q = SKY25.Q[k], i = SKY25.n[k]++; return q[i] || (q[i] = {}); }
function s25empty() { const n = SKY25.n; n.tr = n.la = n.co = n.sh = n.st = n.we = 0; SKY25.done = false; }
function sky25Tracer(x0, y0, h0, x1, y1, h1, col, w) { if (!LIT25.on) return; const o = s25push('tr'); o.x0 = x0; o.y0 = y0; o.h0 = h0; o.x1 = x1; o.y1 = y1; o.h1 = h1; o.g0 = d25G(x0, y0); o.g1 = d25G(x1, y1); o.c = s25rgb(col || '255,190,90'); o.w = w || 2; } // 0 = tail, 1 = head
function sky25Laser(x, y, t, w) { if (!LIT25.on) return; const o = s25push('la'); o.x = x; o.y = y; o.gz = d25G(x, y); o.t = t; o.w = w || 16; } // t: its age in seconds (drives the switch-on)
function sky25Column(x, y, rgb, a, h, up) { if (!LIT25.on) return; const o = s25push('co'); o.x = x; o.y = y; o.gz = d25G(x, y); o.c = s25rgb(rgb); o.a = a == null ? 1 : a; o.h = h || 1500; o.up = (up || 0) * V25.KZ; } // up: height its foot starts at (a beacon's lamp)
function sky25Shell(x, y, k, kind, q) { if (!LIT25.on) return; const o = s25push('sh'); o.x = x; o.y = y; o.gz = d25G(x, y); o.k = k < 0 ? 0 : k > 1 ? 1 : k; o.d = S25K[kind] || S25K.shell; o.q = q || null; } // q: whose pod it is (the soldier or a G.pods entry), for its baked art
function sky25Strike(x, y, k) { if (!LIT25.on) return; const o = s25push('st'); o.x = x; o.y = y; o.gz = d25G(x, y); o.k = k < 0 ? 0 : k > 1 ? 1 : k; }
/* kind: 'ash' | 'ashstorm' | 'duststorm' | 'snow' | 'blizzard' | 'fog' | 'acidrain' | 'lightning'; several can be active together */
function sky25Weather(kind, density, view) { if (!LIT25.on || !(density > 0.01)) return; const o = s25push('we'); o.k = kind; o.d = density > 1 ? 1 : density; if (view) { const V = SKY25.V; V.x0 = view.x0; V.y0 = view.y0; V.x1 = view.x1; V.y1 = view.y1; } }
function sky25Clear() { s25empty(); SKY25.t = SKY25.dx = SKY25.dy = SKY25.roll = SKY25.flash = 0; }

/* H: height it is first seen at; sx, sy: how far it leans back per unit of height (world); s: body size; light */
const S25K = {
  shell: { id: 'shell', H: 1100, sx: 0.2, sy: 0.12, w: 7, L: 24, trail: 190, tw: 15, puffs: 0, c: [255, 170, 80], r: 230, a: 1.3, sr: 24, glow: 34 },
  bomb: { id: 'bomb', H: 620, sx: 0.55, sy: -0.1, w: 15, L: 45, trail: 0, tw: 9, puffs: 0, c: [255, 190, 120], r: 0, a: 0, sr: 34, glow: 0 },
  meteor: { id: 'rock', H: 1000, sx: 0.62, sy: 0.18, w: 44, L: 44, trail: 270, tw: 74, puffs: 15, c: [255, 130, 45], r: 480, a: 2, sr: 58, glow: 120 },
  pod: { id: 'pod', H: 1100, sx: 0.31, sy: 0.05, w: 32, L: 58, trail: 230, tw: 50, puffs: 11, c: [255, 160, 70], r: 380, a: 1.6, sr: 42, glow: 90 },
};

function sky25Update(dt) {
  const s = SKY25; s.t += dt; const w = typeof G !== 'undefined' && G.wind; if (w) { s.wx = w.x; s.wy = w.y; } s.dx += s.wx * dt; s.dy += s.wy * dt;
  s.roll += dt * (170 + 60 * Math.sin(s.t * 0.7) + 30 * Math.sin(s.t * 1.9)); // how far the storm has rolled along the wind
}
/* distant lightning: one slot of 6.5 s holds one stroke of two or three flickers, all from the clock */
function s25lightning(d) {
  const T = 6.5, i = Math.floor(SKY25.t / T), u = SKY25.t - i * T - 0.6 - s25r(i, 71) * 4.6; let f = 0;
  if (u > 0 && u < 0.9) { f = Math.exp(-u * 16) + (u > 0.11 ? 0.75 * Math.exp(-(u - 0.11) * 11) : 0) + (u > 0.3 ? 0.45 * Math.exp(-(u - 0.3) * 6) : 0); }
  const a = -2.4 + s25r(i, 72) * 1.7; SKY25.bolt.x = Math.cos(a) * 900; SKY25.bolt.y = Math.sin(a) * 900; return Math.min(1.2, f) * d;
}
/* the flash setting (Accessibility) dims lightning too; under a lit sky a stroke is only a flicker, or it bleaches the whole screen */
function s25FlashK() { return (typeof SAVE === 'undefined' || SAVE.acc.flash == null ? 1 : SAVE.acc.flash) * (typeof DN === 'undefined' ? 1 : lerp(0.3, 1, clamp(DN.dark, 0, 1))); }
function s25weather(k) { const s = SKY25; for (let i = 0; i < s.n.we; i++) if (s.Q.we[i].k === k) return s.Q.we[i].d; return 0; }

function sky25Lights() {
  if (!LIT25.on) return; if (SKY25.done) s25empty();
  const s = SKY25, Q = s.Q, n = s.n, t = s.t, V = s.V, C = LIT25.cam;
  if (LIT25.nh && !n.we) { V.x0 = C.ox; V.y0 = C.oy; V.x1 = C.ox + LIT25.nh.width / C.k; V.y1 = C.oy + LIT25.nh.height / C.k; }
  s.flash = Math.max(s25lightning(s25weather('lightning')), s25lightning(s25weather('acidrain') * 0.8)) * s25FlashK();
  if (s.flash > 0.01) lit25Light((V.x0 + V.x1) / 2 + s.bolt.x, (V.y0 + V.y1) / 2 / V25.KY + s.bolt.y, 1000, 3600, S25C.bolt, s.flash * 6, true); s.flash = Math.max(s.flash, s.fl2 || 0); // fl2: the bolts of 08l, which bring their own light
  for (let i = 0; i < n.la; i++) { const o = Q.la[i], f = o.w / 16 * Math.min(1, o.t * 5), j = 0.85 + 0.15 * Math.sin(t * 47 + i) * Math.sin(t * 29);
    lit25Light(o.x, o.y + 4, o.gz + 26, 520, S25C.hot, 2.3 * f * j, true); lit25Light(o.x, o.y, o.gz + 120, 440, S25C.red, 1.1 * f * j, false); lit25Light(o.x, o.y, o.gz + 260, 460, S25C.red, 0.8 * f, false); }
  for (let i = 0; i < n.st; i++) { const o = Q.st[i], f = s25strikeK(o.k); lit25Light(o.x, o.y + 6, o.gz + 50, 900, S25C.lance, 4.2 * f, true); lit25Light(o.x, o.y, o.gz + 300, 700, S25C.lance, 1.8 * f, false); }
  for (let i = 0; i < n.sh; i++) { const o = Q.sh[i], d = o.d; if (!d.r) continue; const h = d.H * (1 - o.k); if (h > 760) continue; lit25Light(o.x - d.sx * h, o.y - d.sy * h, o.gz + h + 16, d.r + h * 0.7, d.c, d.a * (0.45 + 0.55 * o.k) * (0.9 + 0.1 * Math.sin(t * 60 + i)), i < 2); }
  for (let i = 0; i < n.co; i++) { const o = Q.co[i], p = 0.85 + 0.15 * Math.sin(t * 6 * TAU); lit25Light(o.x, o.y + 3, o.gz + 14, 170, o.c, 1.1 * o.a * p, i < 1); lit25Light(o.x, o.y, o.gz + 90, 210, o.c, 0.45 * o.a, false); }
  for (let i = Math.max(0, n.tr - 6); i < n.tr; i++) { const o = Q.tr[i]; lit25Light(o.x1, o.y1, o.h1, 95 + o.w * 14, o.c, 0.5, false); }
}
const S25C = { hot: [255, 120, 55], red: [255, 60, 30], lance: [170, 215, 255], bolt: [190, 205, 255] };
function s25strikeK(k) { return k < 0.12 ? k * 1.2 : k < 0.2 ? 0.14 + (k - 0.12) / 0.08 * 0.86 : Math.pow(1 - (k - 0.2) / 0.8, 2.2); }

/* ---------- on the ground, before the light pass ---------- */
function sky25DrawGround() {
  if (!LIT25.on) return; const s = SKY25, Q = s.Q, n = s.n; if (!(n.la + n.sh + n.st + n.we)) return;
  const g = s25open(), S = s.S, sy = V25.KY, t = s.t; g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < n.la; i++) { const o = Q.la[i], r = o.w * 11 * Math.min(1, 0.4 + o.t); s25q(S.scorch, o.x, d25Y(o.y, o.gz), r, r * sy, 1, 0, 12, 7, 5, 0.92); }
  for (let i = 0; i < n.st; i++) { const o = Q.st[i], k = s25ss(0.14, 0.24, o.k); s25q(S.scorch, o.x, d25Y(o.y, o.gz), 210, 210 * sy, 1, 0, 9, 9, 12, 0.9 * k); }
  for (let i = 0; i < n.sh; i++) { const o = Q.sh[i], d = o.d, r = d.sr * (3.4 - 1.6 * o.k); s25q(S.halo, o.x, d25Y(o.y, o.gz), r * 2, r * 2 * sy, 1, 0, 0, 0, 0, 0.15 + 0.5 * o.k); if (o.k > 0.45) { const q = (o.k - 0.45) / 0.55, w = d.sr * (1.7 - 0.4 * q) ; s25q(S.core, o.x, d25Y(o.y, o.gz), w, w * sy, 1, 0, 0, 0, 0, 0.72 * q * q); } }
  const rain = s25weather('acidrain'); if (rain) s25rain(rain, true);
  s25close();
}

/* acid rain: every drop has a ground point; it falls to it and leaves a ring there, so streaks and splashes are the same drops */
const S25FALL = 1250, S25RH = 1300;
function s25rain(d, ground) {
  const s = SKY25, S = s.S, V = s.V, t = s.t, sy = V25.KY, hz = V25.KZ, W = Math.max(1500, Math.ceil((V.x1 - V.x0 + 300) / 300) * 300), Hy = Math.max(1100, Math.ceil(((V.y1 - V.y0) / sy + 260) / 300) * 300), cx = (V.x0 + V.x1) / 2, cy = (V.y0 + V.y1) / 2 / sy;
  const vx = s.wx * 9 + 60, vy = s.wy * 6, N = Math.round(900 * d * W * Hy / 1650000), TF = S25RH / S25FALL, TS = 0.42, P = TF + TS, A = s.air, lum = 0.55 + 0.4 * A[1] + s.flash * 0.6;
  const dx = vx / S25FALL, dy = (vy / S25FALL) * sy + hz, dl = Math.hypot(dx, dy), c = dy / dl, n = -dx / dl; // unit fall direction on screen
  for (let i = 0; i < N; i++) {
    const q = t / P + s25r(i, 1), cyc = Math.floor(q), u = (q - cyc) * P, e = i + cyc * 57;
    const x = cx + s25wrap(s25r(e, 2) * W + s25r(e, 12) * 17 - cx, W) - W / 2, y = cy + s25wrap(s25r(e, 3) * Hy + s25r(e, 13) * 13 - cy, Hy) - Hy / 2;
    if (u < TF) { if (ground) continue;
      const h = S25RH - u * S25FALL, X = x - dx * h, Y = d25Y(y, 0) - dy * h; if (X < V.x0 - 60 || X > V.x1 + 60 || Y < V.y0 - 20 || Y > V.y1 + 60) continue;
      const z = s25r(i, 4), near = z > 0.9 ? 1 : 0, L = near ? 150 : 38 + z * 60, w = near ? 8 : 1.6 + z * 2, a = (near ? 0.2 : 0.28 + 0.5 * z) * lum;
      s25q(S.rain, X - dx / dl * L / 2, Y - dy / dl * L / 2, w, L, c, n, 206, 240, 150, a);
    } else { const k = (u - TF) / TS, Y = d25Y(y, 0); if (x < V.x0 - 20 || x > V.x1 + 20 || Y < V.y0 - 20 || Y > V.y1 + 20) continue; const z = 0.6 + s25r(i, 4) * 0.8;
      if (ground) { const r = (2 + 8 * Math.sqrt(k)) * z; s25q(S.rip, x, Y, r * 2, r * 2 * sy, 1, 0, 226, 250, 170, 0.8 * (1 - k) * (1 - k)); if (k < 0.5) s25q(S.core, x, Y, 5 * z, 5 * z * sy, 1, 0, 20, 24, 12, 0.5); }
      else { const f = k * 1.6; if (f < 1) { const h = 9 * z * Math.sin(f * Math.PI) + 2; s25q(S.drip, x, Y - h / 2, 17 * z * (0.5 + f * 0.7), h * 1.3, 1, 0, 220, 250, 150, 1.1 * lum * (1 - f)); } } }
  }
}

/* ---------- airborne flakes ---------- */
/* light from the frame's strongest point lights on a mote at screen (X, Y): cheap, in screen space. Result in s25lit */
const s25lit = [0, 0, 0];
function s25litAt(X, Y, nl) { const P = LIT25.arrP, C = LIT25.arrC, A = SKY25.air, f = SKY25.flash * 0.7; let r = A[0] + f, g = A[1] + f, b = A[2] + f; for (let i = 0; i < nl; i++) { const j = i * 4, R = P[j + 3]; if (R > 1500) continue; const dx = P[j] - X, dy = P[j + 1] * V25.KY - P[j + 2] * V25.KZ - Y, d2 = (dx * dx + dy * dy) / (R * R); if (d2 >= 1) continue; const k = (1 - d2) * (1 - d2) * 0.8; r += C[j] * k; g += C[j + 1] * k; b += C[j + 2] * k; } s25lit[0] = r; s25lit[1] = g; s25lit[2] = b; }
function s25gust(X, Y, sc) { return SKY25.lo[((((Y / sc) | 0) & 255) << 8) + (((X / sc) | 0) & 255)]; }
function s25ash(d, storm) {
  const s = SKY25, S = s.S, V = s.V, t = s.t, cx = (V.x0 + V.x1) / 2, cy = (V.y0 + V.y1) / 2, W = Math.max(1400, Math.ceil((V.x1 - V.x0 + 160) / 200) * 200), H = Math.max(950, Math.ceil((V.y1 - V.y0 + 160) / 200) * 200), nl = Math.min(LIT25.n, 6), area = W * H / 1330000;
  const wx = s.dx * 2.2 + (storm ? s.roll * 0.9 : 0), wy = s.dy * 1.6, N = Math.round(640 * d * area);
  for (let i = 0; i < N; i++) {
    const z = s25r(i, 21), z2 = z * z, h = z * 420, f = 1 + h / 750, p = s25r(i, 22) * TAU, sp = 0.6 + s25r(i, 23);
    const X = cx + s25wrap(s25r(i, 24) * W + s25r(i, 34) * 9 + wx * f + Math.sin(t * sp * 0.9 + p) * 16 * f - cx * f, W) - W / 2, Y = cy + s25wrap(s25r(i, 25) * H + s25r(i, 35) * 9 + (t * (15 + 13 * sp)) * f + wy * f + Math.cos(t * sp * 1.3 + p * 2) * 7 * f - cy * f, H) - H / 2;
    if (X < V.x0 - 30 || X > V.x1 + 30 || Y < V.y0 - 30 || Y > V.y1 + 30) continue;
    const gu = s25gust(X * 1 - wx * 0.8 + 5000, Y + 5000, 3.4), th = s25ss(0.25, 0.7, gu) * (storm ? s25front(X, Y / V25.KY) : 1); if (th < 0.04) continue;
    s25litAt(X, Y, nl); const L = s25lit, sh = 150 + 75 * s25r(i, 26), a = t * sp * 1.7 + p, c = Math.cos(a), n = Math.sin(a), fl = 0.35 + 0.65 * Math.abs(Math.sin(t * sp * 2.3 + p * 3));
    if (z < 0.8) { const w = 3.4 + 5.5 * z2 + s25r(i, 27) * 2; s25q(S['flake' + (i % 6)], X, Y, w * 1.5, w * 1.5 * fl, c, n, sh * L[0], sh * L[1] * 0.97, sh * L[2] * 0.95, (0.95 - 0.3 * z) * th); }
    else { const q = (z - 0.8) * 5, w = 9 + 20 * q * q; s25q(S['soft' + (i & 1)], X, Y, w * 1.3, w * (0.6 + 0.4 * fl), c, n, sh * L[0] * 0.95, sh * L[1] * 0.92, sh * L[2] * 0.9, (0.4 - 0.2 * q) * th); }
  }
}
/* falling snow in three depths: fine flakes near the ground, tumbling clumps, a few large blurred ones close to the lens.
   bz = how hard it blows (0 calm): then the flakes ride the wind and come in waves with the gusts */
function s25snow(d, bz) {
  const s = SKY25, S = s.S, V = s.V, t = s.t, cx = (V.x0 + V.x1) / 2, cy = (V.y0 + V.y1) / 2, W = Math.max(1400, Math.ceil((V.x1 - V.x0 + 160) / 200) * 200), H = Math.max(950, Math.ceil((V.y1 - V.y0 + 160) / 200) * 200), nl = Math.min(LIT25.n, 6), N = Math.round(900 * d * W * H / 1330000);
  const wl = Math.hypot(s.wx, s.wy) || 1, wx = s.dx * 2.4 + (bz ? s.roll * 1.3 * s.wx / wl : 0), wy = (s.dy * 1.7 + (bz ? s.roll * 1.3 * s.wy / wl : 0)) * V25.KY, fall = 26 + 30 * bz;
  for (let i = 0; i < N; i++) {
    const z = s25r(i, 21), z2 = z * z, f = 1 + z * 0.75, p = s25r(i, 22) * TAU, sp = 0.6 + s25r(i, 23), sw = 13 - 7 * bz;
    const X = cx + s25wrap(s25r(i, 24) * W + s25r(i, 34) * 9 + wx * f + Math.sin(t * sp * 0.8 + p) * sw * f - cx * f, W) - W / 2, Y = cy + s25wrap(s25r(i, 25) * H + s25r(i, 35) * 9 + t * fall * (0.6 + 0.6 * sp) * f + wy * f + Math.cos(t * sp * 1.1 + p * 2) * 4 * f - cy * f, H) - H / 2;
    if (X < V.x0 - 30 || X > V.x1 + 30 || Y < V.y0 - 30 || Y > V.y1 + 30) continue;
    const th = 1 - (0.55 + 0.3 * bz) * s25ss(0.62, 0.3, s25gust(X - wx * 0.8 + 5000, Y - wy * 0.8 + 5000, 3.4));
    s25litAt(X, Y, nl); const L = s25lit;
    if (bz > 0.05 && i % 5 < 3) { const v = 0.6 + 0.8 * z, l = (16 + 40 * v * s25r(i, 28)) * (0.5 + bz), wY = s.wy * V25.KY + 0.32 * wl, wq = Math.hypot(s.wx, wY); s25q(S['soft' + (i & 1)], X, Y, l, 1.7 + 2.6 * z2, s.wx / wq, wY / wq, 240 * L[0], 246 * L[1], 255 * L[2], (0.42 + 0.3 * z) * th); continue; } // driven snow: drawn out along the wind
    if (z < 0.9) { const w = 2.1 + 3.4 * z2 + s25r(i, 27) * 1.5, a = t * sp * 1.4 + p; s25q(S['flake' + (i % 6)], X, Y, w * 1.5, w * 1.5 * (0.6 + 0.4 * Math.abs(Math.sin(t * sp * 1.7 + p * 3))), Math.cos(a), Math.sin(a), 236 * L[0], 243 * L[1], 252 * L[2], (0.5 + 0.45 * z) * th); }
    else { const q = (z - 0.9) * 10, w = 8 + 15 * q * q; s25q(S['soft' + (i & 1)], X, Y, w, w, 1, 0, 232 * L[0], 240 * L[1], 252 * L[2], (0.42 - 0.24 * q) * th); }
  }
}
function s25embers(d, storm) {
  const s = SKY25, S = s.S, V = s.V, t = s.t, cx = (V.x0 + V.x1) / 2, cy = (V.y0 + V.y1) / 2, W = Math.max(1400, Math.ceil((V.x1 - V.x0 + 160) / 200) * 200), H = Math.max(950, Math.ceil((V.y1 - V.y0 + 160) / 200) * 200), N = Math.round(120 * d * W * H / 1330000);
  const wx = s.dx * 3.2 + (storm ? s.roll * 1.15 : 0), wy = s.dy * 2;
  for (let i = 0; i < N; i++) {
    const z = s25r(i, 41), f = 1 + z * 0.55, sp = 0.6 + s25r(i, 42), p = s25r(i, 43) * TAU, T = 3.2 + 3 * s25r(i, 44), q = t / T + s25r(i, 45), cyc = Math.floor(q), u = q - cyc, e = i + cyc * 31;
    // it starts somewhere new each life, climbs in a widening curl and cools
    const cu = u * (3 + 3 * sp) + p, R = 8 + 34 * u;
    const X = cx + s25wrap(s25r(e, 46) * W + s25r(e, 56) * 9 + wx * f + Math.cos(cu) * R - cx * f, W) - W / 2, Y = cy + s25wrap(s25r(e, 47) * H + s25r(e, 57) * 9 + wy * f - u * T * (13 + 20 * sp) + Math.sin(cu) * R * 0.5 - cy * f, H) - H / 2;
    if (X < V.x0 - 40 || X > V.x1 + 40 || Y < V.y0 - 40 || Y > V.y1 + 40) continue;
    const fk = 0.6 + 0.4 * Math.sin(t * (9 + 8 * sp) + p * 5), hot = (1 - u * 0.75) * fk, a = Math.min(1, u * 8) * (1 - u) * 1.5 * s25ss(0.2, 0.6, s25gust(X - wx * 0.7 + 3000, Y + 7000, 3)), cg = 60 + 150 * hot, cb = 14 + 80 * hot * hot;
    if (z < 0.86) { const w = (1.1 + 1.5 * z) * (0.7 + 0.7 * s25r(i, 48)); // the direction it moves in, for a short smear
      const vx = (s.wx * 3.2 + (storm ? 190 : 0)) * f - Math.sin(cu) * R * 1.2, vy = -(13 + 20 * sp) + Math.cos(cu) * R * 0.6, v = Math.hypot(vx, vy) || 1, L = w * 1.4 + v * 0.026 * (0.5 + s25r(i, 49));
      s25q(S.halo, X, Y, w * 11, w * 11, 1, 0, 255, 90, 25, a * 0.34 * fk); s25q(S.core, X, Y, L, w, vx / v, vy / v, 255, cg, cb, a); if (hot > 0.55) s25q(S.core, X, Y, w * 0.8, w * 0.6, 1, 0, 255, 235, 190, a * (hot - 0.4)); }
    else { const w = 12 + 22 * (z - 0.86) * 7; s25q(S.soft0, X, Y, w, w, 1, 0, 255, 90 + 40 * hot, 34, a * 0.13); s25q(S.halo, X, Y, w * 2.4, w * 2.4, 1, 0, 255, 80, 25, a * 0.12); }
  }
}
function s25grit(d, warm) { // storm grit: streaks along the wind, in bursts that follow the gusts
  const s = SKY25, S = s.S, V = s.V, cx = (V.x0 + V.x1) / 2, cy = (V.y0 + V.y1) / 2, W = Math.max(1500, Math.ceil((V.x1 - V.x0 + 300) / 200) * 200), H = Math.max(950, Math.ceil((V.y1 - V.y0 + 160) / 200) * 200), N = Math.round(420 * d * W * H / 1430000), nl = Math.min(LIT25.n, 6), wl = Math.hypot(s.wx, s.wy * V25.KY) || 1, c = s.wx / wl, n = s.wy * V25.KY / wl;
  for (let i = 0; i < N; i++) {
    const z = s25r(i, 61), f = 1 + z * 1.3, r = s.roll * (2.6 + s25r(i, 62)) * f, X = cx + s25wrap(s25r(i, 63) * W + r * c - cx * (1 + z * 0.5), W) - W / 2, Y = cy + s25wrap(s25r(i, 64) * H + s25r(i, 65) * 11 + r * n + Math.sin(s.t * 3 + i) * 6 - cy * (1 + z * 0.5), H) - H / 2;
    if (X < V.x0 - 90 || X > V.x1 + 90 || Y < V.y0 - 20 || Y > V.y1 + 20) continue;
    const th = s25ss(0.4, 0.75, s25gust((X * c + Y * n) - s.roll * 1.6 + 9000, Y * c - X * n + 5000, 2.6)) * s25front(X, Y / V25.KY); if (th < 0.05) continue; s25litAt(X, Y, nl);
    const near = z > 0.88, L = near ? 110 : 16 + 44 * z, w = near ? 10 : 1.1 + 1.5 * z, a = (near ? 0.13 : 0.24 + 0.3 * z) * th; s25q(S.streak, X, Y, L, w, c, n, warm[0] * s25lit[0] * 1.5, warm[1] * s25lit[1] * 1.5, warm[2] * s25lit[2] * 1.5, a);
  }
}

/* ---------- the air: a half-resolution march and one full-screen pass over the lit scene ---------- */
const S25_HEAD = `#version 300 es
precision highp float;
uniform sampler2D u_dst, u_nh, u_nz, u_lo;
uniform vec2 u_res, u_o, u_wd, u_drift; uniform float u_k, u_sy, u_hz, u_hmax, u_t, u_roll, u_wet, u_flash; uniform vec3 u_sun, u_amb; uniform vec4 u_fog, u_st, u_eye;
uniform int u_n; uniform vec4 u_LP[24], u_LC[24]; uniform float u_fh;
uniform sampler2D u_map, u_lm; uniform vec2 u_mw, u_cd; uniform vec4 u_mist, u_front, u_snk, u_sft; uniform float u_aur, u_cl;
out vec4 o;
vec3 nz(vec2 p) { return texture(u_nz, (fract(p) * 256.0 + 0.5) / 257.0).rgb; }
ivec2 lim(ivec2 p) { return clamp(p, ivec2(0), ivec2(u_res) - 1); }
float hAt(ivec2 p) { vec4 n = texelFetch(u_nh, lim(p), 0); return n.a > 0.5 ? n.b / n.a * u_hmax : 0.0; }
vec3 gm(vec2 p) { vec3 t = textureLod(u_map, p / u_mw, 0.0).rgb; return vec3(t.r * 255.0 - 64.0, t.g, t.b); } // ground height, how low it lies between its surroundings (0-1), cliff crest
vec3 aurora(vec2 p) { // curtains of light seen by what they cast: bands that fold and drift, with rays that run along them
  float w = nz(p / 2100.0 + vec2(u_t * 0.0035, -u_t * 0.0022)).r, f = p.y / 640.0 + p.x / 1900.0 + (w - 0.5) * 3.4 + u_t * 0.045, e = fract(f), a = floor(f);
  float c = smoothstep(0.0, 0.34, e) * exp(-e * 2.5) * smoothstep(1.0, 0.8, e) * 1.25, r = nz(vec2(p.x / 1150.0 + p.y / 2600.0 + f * 0.3 + u_t * 0.014, a * 0.37 + u_t * 0.006)).g, s = smoothstep(0.25, 0.75, nz(vec2(p.x / 2600.0 - u_t * 0.006, a * 0.23 + 0.1)).r);
  return mix(vec3(0.10, 1.0, 0.52), vec3(0.55, 0.22, 1.0), smoothstep(0.12, 0.7, e)) * c * (0.45 + 1.0 * smoothstep(0.25, 0.8, r)) * (0.25 + 1.1 * s) * u_aur;
}
vec3 wp(vec2 fc, float h) { vec2 ws = vec2(fc.x, u_res.y - fc.y) / u_k + u_o; return vec3(ws.x, (ws.y + h * u_hz) / u_sy, h); }
`;
/* half resolution: colour scattered toward the camera in rgb, how much of the scene is hidden in a */
const S25_AIR = S25_HEAD + `
float n3(vec2 p, float z) { float i = floor(z), f = z - i; f = f * f * (3.0 - 2.0 * f); vec2 a = vec2(0.371, 0.173); return mix(nz(p + i * a).g, nz(p + (i + 1.0) * a).g, f); } // slices of the tile stand in for a 3D texture
float fogD(vec3 Q) {
  vec2 p = Q.xy - u_drift; float a = nz(p / 1150.0 + vec2(0.0, Q.z * 0.0006)).r, b = nz((p + vec2(Q.z * 0.8, -Q.z * 0.5) - u_drift * 0.7) / 430.0).g;
  float v = a * 0.62 + b * 0.38, top = u_fh * (0.35 + 1.9 * smoothstep(0.34, 0.72, v)); // the bank's own height rolls
  return (0.16 + 1.5 * smoothstep(0.3, 0.68, v)) * exp(-Q.z / top) * smoothstep(top * 4.0, top * 2.0, Q.z);
}
// rolling dust: gust fronts (big) lift it into tall heads that tumble forward, thin sheets run along the ground between them
float stD(vec3 Q, float big, float fine) {
  vec2 q = vec2(dot(Q.xy, u_wd) - u_roll * 1.3, dot(Q.xy, vec2(-u_wd.y, u_wd.x)));
  float n = n3(q / vec2(640.0, 470.0), Q.z / 44.0 + u_t * 0.2); if (fine > 0.0) n = n * 0.68 + 0.32 * n3((q - vec2(u_roll * 0.25, 0.0)) / vec2(235.0, 165.0) + 0.4, Q.z / 21.0 + u_t * 0.4);
  float top = 22.0 + 190.0 * big * (0.25 + 1.2 * n), k = 1.0;
  if (u_front.x > 0.5) { // the storm's edge: nothing ahead of it but the breeze, a tumbling wall where it stands, the storm behind
    float s = u_front.y - dot(Q.xy, u_wd) + (n - 0.5) * 210.0 + (nz(Q.yx / 900.0).r - 0.5) * 260.0, wall = exp(-pow((s - 110.0) / 130.0, 2.0));
    k = mix(u_front.z, 1.0, smoothstep(0.0, 90.0, s - Q.z * 0.12)); top = mix(top, 170.0 + 330.0 * n, wall); big = max(big, wall * 1.25);
  }
  return smoothstep(top, top * 0.25, Q.z) * (0.09 + 1.6 * smoothstep(0.36, 0.7, n)) * (0.3 + 1.05 * big) * k;
}
void main() {
  vec2 fc = floor(gl_FragCoord.xy) * 2.0 + 1.0; float h0 = hAt(ivec2(fc)); vec3 P = wp(fc, h0), C = vec3(0.0, u_hz, u_sy), acc = vec3(0.0), G = gm(P.xy);
  if (h0 < 1.0) { P = wp(fc, min(G.x, 0.0)); G = gm(P.xy); P = wp(fc, min(G.x, 0.0)); } // the buffer has no heights below 0: the floor of a trench comes from the map
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), zf = max(u_fog.a > 0.0 ? u_fh * 5.0 : 0.0, u_mist.a > 0.0 ? 64.0 : 0.0), zt = max(zf, u_st.a > 0.0 ? (u_front.x > 0.5 ? 430.0 : 230.0) : 0.0), tr = 1.0;
  float eye = 1.0; if (u_eye.z > 0.0) eye = mix(u_eye.w, 1.0, smoothstep(u_eye.z * 0.42, u_eye.z * 1.5, length(P.xy - u_eye.xy)));
  // the light map holds the lamp, lava, nests and cloud shadows: read a little up the ray, it lights the air there too
  vec3 lm = textureLod(u_lm, vec2(fc.x, fc.y) / u_res + vec2(0.0, 12.0 * u_k / u_res.y), 2.0).rgb, amb = mix(u_amb, lm * 1.08, u_front.w); if (u_aur > 0.0) amb += aurora(P.xy) * 0.5;
  if (u_snk.a > 0.0 && P.z - G.x < 5.0) { // sand or snow that snakes over the ground, in gusts you can follow
    vec2 q = vec2(dot(P.xy, u_wd), dot(P.xy, vec2(-u_wd.y, u_wd.x))); float gu = smoothstep(0.44, 0.66, nz(vec2((q.x - u_roll * 1.15) / 1500.0, q.y / 1250.0)).r);
    if (gu > 0.01) { q.y += (nz(vec2((q.x - u_roll * 0.6) / 1300.0, q.y / 700.0)).r - 0.5) * 120.0; float a = nz(vec2((q.x - u_roll * 1.75) / 2300.0, q.y / 330.0)).g, b = nz(vec2((q.x - u_roll * 2.3) / 1500.0, q.y / 190.0 + 0.4)).g;
      float k = (smoothstep(0.5, 0.8, a) * 0.75 + smoothstep(0.55, 0.85, b) * 0.5) * gu * u_snk.a * (0.55 + 0.45 * eye); k = min(k, 0.7); acc = u_snk.rgb * amb * k; tr = 1.0 - k; } }
  if (P.z < zt) {
    float S = (zt - P.z) / u_sy; int NS = u_st.a > 0.0 || u_fog.a > 0.4 ? 10 : 6; float u0 = 0.0; vec3 Ld = vec3(u_sun.xy * 46.0, 30.0);
    for (int i = 0; i < 10; i++) { if (i >= NS) break; // calm air is thin: six steps do
      float u1 = (float(i) + 1.0) / float(NS), s0 = S * pow(u0, 1.6), s1 = S * pow(u1, 1.6), s = mix(s0, s1, jit), ds = s1 - s0; u0 = u1; vec3 Q = P + C * s; float lift = clamp(Q.z / zt, 0.0, 1.0);
      if (Q.z < zf) { vec3 g = gm(Q.xy); float up = Q.z - g.x; if (up > -3.0) {
        if (u_mist.a > 0.0 && g.y > 0.02 && up < g.y * 55.0) { // mist lies in low ground like water, up to a level of its own, with a torn top
          vec2 p = Q.xy + vec2(-u_wd.y, u_wd.x) * g.x * 0.7 - u_drift * 0.8; float n = nz(p / 330.0 + vec2(0.0, Q.z * 0.002)).g * 0.35 + nz(p / 900.0 - u_t * 0.002).r * 0.25 + nz((p - u_drift * 0.5) / 145.0 + vec2(Q.z * 0.004, u_t * 0.006)).g * 0.4;
          float lv = g.y * (15.0 + 40.0 * n), d = smoothstep(lv, lv * 0.35, up) * smoothstep(0.02, 0.3, g.y) * (0.03 + 1.6 * smoothstep(0.38, 0.66, n)), k = 1.0 - exp(-d * u_mist.a * (0.12 + 0.88 * eye) * ds * 0.07);
          acc = mix(acc, u_mist.rgb * (min(amb, u_amb * 0.55 + 0.36) * (0.62 + 0.7 * clamp(up / max(lv, 1.0), 0.0, 1.0) + 0.35 * (n - 0.5)) + u_flash * vec3(0.55, 0.6, 0.7)), k); tr *= 1.0 - k; }
        if (u_fog.a > 0.0) { vec3 F = Q; F.xy += vec2(-u_wd.y, u_wd.x) * g.x * 0.7; F.z = up * 0.6 + Q.z * 0.4; float d = fogD(F) * (1.0 + 1.2 * g.y), k = 1.0 - exp(-d * u_fog.a * eye * ds * 0.0125), e = fogD(F + vec3(u_sun.xy * 40.0, 14.0)); vec3 c = u_fog.rgb * (amb * clamp(0.72 + (d - e) * 0.3 + 0.5 * lift, 0.45, 1.2) + u_flash * vec3(0.55, 0.6, 0.7)); acc = mix(acc, c, k); tr *= 1.0 - k; } } }
      if (u_st.a > 0.0) {
        vec2 p = vec2(dot(Q.xy, u_wd) - u_roll, dot(Q.xy, vec2(-u_wd.y, u_wd.x))); float big = smoothstep(0.32, 0.68, nz(p / vec2(1500.0, 1900.0) + 0.3).r);
        float d = stD(Q, big, 1.0), d2 = stD(Q + Ld, big, 0.0), hz = u_front.x > 0.5 ? mix(u_front.z, 1.0, smoothstep(0.0, 120.0, u_front.y - dot(Q.xy, u_wd))) : 1.0, k = 1.0 - exp(-(d * eye + 0.2 * hz * exp(-Q.z / 110.0) * (0.12 + 0.88 * eye)) * u_st.a * ds * 0.017); // lit from the sun side: the lee of a billow is dark
        float l = clamp(0.5 + (d - d2) * 0.5 + lift * 0.75, 0.24, 1.3); acc = mix(acc, mix(u_st.rgb * vec3(0.8, 0.86, 0.95), u_st.rgb, clamp(l, 0.0, 1.0)) * (amb * l + u_flash * 0.7), k); tr *= 1.0 - k; }
    }
    // lights scatter in what the ray crossed: closed-form airlight along the view ray
    float am = 1.0 - tr; vec3 al = vec3(0.0);
    for (int i = 0; i < 12; i++) { if (i >= u_n) break; vec4 L = u_LP[i]; if (L.w > 1500.0) continue; vec3 D = L.xyz - P; float b = dot(D, C), a = length(D - C * b); if (a > L.w) continue; float f = 1.0 - a / L.w; a = max(a, 26.0) + 10.0; float I = (atan((S - b) / a) + atan(b / a)) / a; al += u_LC[i].rgb * max(I, 0.0) * f * f; }
    acc += (u_st.a > 0.0 ? u_st.rgb : u_fog.a > 0.0 ? u_fog.rgb : u_mist.rgb) * al * am * (u_st.a + u_fog.a > 0.0 ? 9.0 : 4.5);
  }
  if (u_sft.a > 0.0) { // sun through the gaps: a tall column of haze, each point lit or not by the cloud between it and the sun (u_sun)
    vec2 sl = C.xy / C.z - u_sun.xy / max(u_sun.z, 0.3) * 1.35; float T = 0.0, W = 0.0;
    for (int i = 0; i < 5; i++) { float z = (float(i) + jit) / 5.0 * 620.0, w = exp(-z / 420.0), n = nz((P.xy + sl * z - u_cd) / 1900.0).r; T += w * (1.0 - smoothstep(0.45, 0.6, n)); W += w; }
    T /= W; acc += u_sft.rgb * u_sft.a * T * T * (0.4 + 0.6 * eye);
  }
  o = clamp(vec4(acc, 1.0 - tr) + (fract(jit * 7.31) - 0.5) / 255.0, 0.0, 1.0);
}`;
/* full resolution: standing acid on the ground, then the air laid over it, upsampled along the edges of things. Both only dim what is there and
   add to it, so the result is blended over the scene (rgb added, a = how much of the scene goes) and the scene is never read. */
const S25_MIX = S25_HEAD + `
void main() {
  ivec2 fp = ivec2(gl_FragCoord.xy); vec3 col = vec3(0.0); float keep = 1.0; vec4 nh = texelFetch(u_nh, fp, 0); float h = nh.a > 0.5 ? nh.b / nh.a * u_hmax : 0.0;
  if (u_wet > 0.0) { // dark hollows that mirror the lights and the lightning
    vec3 P = wp(gl_FragCoord.xy, 0.0), C = vec3(0.0, u_hz, u_sy); float g = 1.0 - nh.a, m = smoothstep(0.585, 0.65, nz(P.xy / 820.0 + 0.2).r * 0.55 + nz(P.xy / 260.0).g * 0.45) * g * u_wet;
    vec2 rp = P.xy / 330.0, e = vec2(0.012, 0.0); float t = u_t * 0.05, n0 = nz(rp + t).b + nz(rp * 1.7 - t).b; vec2 wv = vec2(n0 - nz(rp + e + t).b - nz(rp * 1.7 + e - t).b, n0 - nz(rp + e.yx + t).b - nz(rp * 1.7 + e.yx - t).b);
    vec3 N = normalize(vec3(wv * 0.38, 1.0)); keep = 1.0 - g * u_wet * 0.2 - m * 0.45;
    float sky = nz(P.xy / 620.0 + wv * 0.12 - u_drift / 900.0).r; vec3 sp = u_amb * vec3(0.10, 0.125, 0.08) * (0.25 + 1.2 * smoothstep(0.3, 0.8, sky)) + u_flash * vec3(0.3, 0.34, 0.4) * (0.4 + sky);
    for (int i = 0; i < 8; i++) { if (i >= u_n) break; if (u_LP[i].w > 1500.0) continue; vec3 D = u_LP[i].xyz - P; float d = length(D), at = max(0.0, 1.0 - d / u_LP[i].w); sp += u_LC[i].rgb * at * (pow(max(dot(N, normalize(D / d + C)), 0.0), 70.0) * 1.1 + 0.04); }
    col += sp * m;
  }
  if (u_aur > 0.0) { vec3 P = wp(gl_FragCoord.xy, h); float l = max(col.r, max(col.g, col.b)); col += aurora(P.xy) * (col * 1.7 + 0.012) * (1.0 - smoothstep(0.3, 0.75, l)); } // it lights what is dark, and gives way to the lamp and fire
  vec2 q = gl_FragCoord.xy * 0.5 - 0.5, b = floor(q + 0.5), f = q - b; ivec2 mx = textureSize(u_lo, 0) - 1; vec4 a = vec4(0.0); float w = 0.0; // 3x3 tent: also hides the dither of the march
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { ivec2 c = clamp(ivec2(b) + ivec2(x, y), ivec2(0), mx); vec2 t = max(vec2(0.0), 1.5 - abs(vec2(x, y) - f)); float k = t.x * t.y / (1.0 + abs(hAt(c * 2 + 1) - h) * 0.25) + 1e-4; a += texelFetch(u_lo, c, 0) * k; w += k; }
  a /= w; o = clamp(vec4(col * (1.0 - a.a) + a.rgb, 1.0 - keep * (1.0 - a.a)), 0.0, 1.0);
}`;
/* rgb = the colour of the stuff itself; fog: density of the height fog, fh: how high it stands; st: storm density */
const S25W = {
  ash: { rgb: [0.6, 0.55, 0.52], fog: 0.2, fh: 44, st: 0 }, fog: { rgb: [0.6, 0.63, 0.655], fog: 1.15, fh: 24, st: 0 }, acidrain: { rgb: [0.55, 0.62, 0.45], fog: 0.5, fh: 30, st: 0 },
  snow: { rgb: [0.6, 0.66, 0.74], fog: 0.16, fh: 34, st: 0 }, blizzard: { rgb: [0.66, 0.72, 0.8], fog: 0.3, fh: 30, st: 0.68 },
  ashstorm: { rgb: [0.43, 0.375, 0.345], fog: 0, fh: 30, st: 1 }, duststorm: { rgb: [0.72, 0.54, 0.36], fog: 0, fh: 30, st: 1 },
};
function s25airU(gl, U) { // what 08l-air25 asks for
  const s = SKY25, K = s.sky, m = s.map ? s.mw : S25ONE;
  gl.uniform2f(U.u('u_mw'), m[0], m[1]); gl.uniform2f(U.u('u_cd'), s.cx, s.cy); gl.uniform4f(U.u('u_mist'), K.mistC[0], K.mistC[1], K.mistC[2], K.mist > 0.01 ? K.mist : 0);
  gl.uniform4f(U.u('u_front'), K.front ? 1 : 0, K.fx, K.ahead, s.lm ? 0.75 : 0); gl.uniform4f(U.u('u_snk'), K.snakeC[0], K.snakeC[1], K.snakeC[2], K.snake > 0.01 ? K.snake : 0); gl.uniform4f(U.u('u_sft'), K.sunC[0], K.sunC[1], K.sunC[2], K.shaft > 0.01 ? K.shaft : 0); gl.uniform1f(U.u('u_aur'), K.aur > 0.01 ? K.aur : 0);
}
const S25ONE = [1, 1];
/* how much of the storm stands at a ground point: 1 behind its front (or without one), K.ahead before it */
function s25front(x, y) { const s = SKY25, K = s.sky; if (!K.front) return 1; const l = Math.hypot(s.wx, s.wy) || 1; return K.ahead + (1 - K.ahead) * s25ss(-60, 90, K.fx - (x * s.wx + y * s.wy) / l); }
const S25F = new Float32Array(4), S25T = new Float32Array(4), S25_LAY = { blend: true };
function s25light(s) { const A = s.air, m = s.amb, q = LIT25.sunK; for (let i = 0; i < 3; i++) A[i] = m ? m[i] : i === 0 ? 0.17 + 0.83 * q : i === 1 ? 0.2 + 0.78 * q : 0.3 + 0.65 * q; }
/* the march needs only the shape buffer and the lights: done right after the light pass (g25Light), so the drawing on the scene that follows is not interrupted */
function sky25March() {
  const s = SKY25; if (!LIT25.on || !s.n.we) return; s25build();
  s25light(s); s.lay = s25air();
}
function s25air() {
  const s = SKY25, Q = s.Q.we, F = S25F, T = S25T; let fh = 1, wet = 0; F.fill(0); T.fill(0);
  for (let i = 0; i < s.n.we; i++) { const w = S25W[Q[i].k], d = Q[i].d; if (!w) continue; if (Q[i].k === 'acidrain') wet = d;
    if (w.fog) { const a = w.fog * d, k = a / (F[3] + a); for (let j = 0; j < 3; j++) F[j] += (w.rgb[j] - F[j]) * k; fh += (w.fh - fh) * k; F[3] += a; }
    if (w.st) { for (let j = 0; j < 3; j++) T[j] = w.rgb[j]; T[3] = d * w.st; } }
  const K = s.sky; if (!F[3] && !T[3] && !(K.mist > 0.01) && !(K.shaft > 0.01) && !(K.aur > 0.01) && !(K.snake > 0.01)) return null; if (K.front && T[3]) T[3] = 1;
  const N = LIT25.nh, C = LIT25.cam, sun = lit25ToWorld(LIT25.sunView), wl = Math.hypot(s.wx, s.wy) || 1, e = s.eye, lw = (N.width + 1) >> 1, lh = (N.height + 1) >> 1;
  if (!s.low || s.low.width !== lw || s.low.height !== lh) { if (s.low) s.low.destroy(); s.low = GLX.surface(lw, lh); }
  const set = (gl, U) => { s25airU(gl, U);
    gl.uniform2f(U.u('u_res'), N.width, N.height); gl.uniform2f(U.u('u_o'), C.ox, C.oy); gl.uniform1f(U.u('u_k'), C.k); gl.uniform1f(U.u('u_sy'), V25.KY); gl.uniform1f(U.u('u_hz'), V25.KZ); gl.uniform1f(U.u('u_hmax'), LIT25.HMAX);
    gl.uniform2f(U.u('u_wd'), s.wx / wl, s.wy / wl); gl.uniform2f(U.u('u_drift'), s.dx * 1.6, s.dy * 1.6); gl.uniform1f(U.u('u_t'), s.t % 1000); gl.uniform1f(U.u('u_roll'), s.roll); gl.uniform1f(U.u('u_wet'), wet); gl.uniform1f(U.u('u_flash'), s.flash);
    gl.uniform3f(U.u('u_sun'), sun[0], sun[1], sun[2]); gl.uniform3f(U.u('u_amb'), s.air[0], s.air[1], s.air[2]); gl.uniform4fv(U.u('u_fog'), F); gl.uniform4fv(U.u('u_st'), T); gl.uniform1f(U.u('u_fh'), fh);
    gl.uniform4f(U.u('u_eye'), e ? e.x : 0, e ? e.y : 0, e ? e.r : 0, e ? e.k : 1); gl.uniform1i(U.u('u_n'), Math.min(LIT25.n, LIT25.MAXL)); gl.uniform4fv(U.u('u_LP'), LIT25.arrP); gl.uniform4fv(U.u('u_LC'), LIT25.arrC); };
  GLX.pass(s.low, S25_AIR, [['u_nh', N, 'near'], ['u_nz', s.nz, 'lin'], ['u_map', s.map || s.map0, 'lin'], ['u_lm', s.lm || s.white, 'lin']], set);
  return () => GLX.pass(s.g, S25_MIX, [['u_nh', N, 'near'], ['u_nz', s.nz, 'lin'], ['u_lo', s.low, 'near']], set, S25_LAY);
}

/* ---------- after the light pass ---------- */
function sky25Draw() {
  if (!LIT25.on) return; const s = SKY25, n = s.n; s.done = true; if (!(n.tr + n.la + n.co + n.sh + n.st + n.we)) return;
  if (!s.lay) sky25March(); s25light(s); const g = s25open(), Q = s.Q; if (s.lay) { s.lay(); s.lay = null; }
  const bz = s25weather('blizzard'), snow = s25weather('snow'), storm = Math.max(s25weather('ashstorm'), s25weather('duststorm')), ash = s25weather('ash'), as = s25weather('ashstorm'), rain = s25weather('acidrain');
  lit25Depth(true); g.globalCompositeOperation = 'source-over';
  if (ash || as) s25ash(Math.min(1, ash + as * 0.6), as > 0); if (storm) s25grit(storm, s25weather('duststorm') ? S25GD : S25GW);
  if (snow || bz) s25snow(Math.min(1, snow + bz * 0.6), bz); if (bz) s25grit(bz * 2, S25GS);
  for (let i = 0; i < n.sh; i++) { const o = Q.sh[i]; lit25Line(o.y - o.d.sy * o.d.H * (1 - o.k)); s25shell(o, i); } for (let i = 0; i < n.la; i++) { lit25Line(Q.la[i].y); s25laser(Q.la[i]); } for (let i = 0; i < n.st; i++) { lit25Line(Q.st[i].y); s25strike(Q.st[i]); }
  lit25Line(null);
  g.globalCompositeOperation = 'lighter';
  if (ash || as) s25embers(Math.max(ash, as), as > 0); if (rain) s25rain(rain, false);
  for (let i = 0; i < n.co; i++) { lit25Line(Q.co[i].y); s25column(Q.co[i], i); } if (n.tr) s25tracers();
  lit25Depth(false);
  s25close();
}
const S25GW = [150, 120, 100], S25GD = [184, 138, 92], S25GS = [196, 206, 222];
function s25tracers() {
  const s = SKY25, S = s.S, q = s.Q.tr, sy = V25.KY;
  for (let i = 0; i < s.n.tr; i++) { const o = q[i], c = o.c; lit25Line(Math.max(o.y0, o.y1)); const X0 = o.x0, Y0 = d25Y(o.y0, o.h0), X1 = o.x1, Y1 = d25Y(o.y1, o.h1), w = o.w, mx = X1 - (X1 - X0) * 0.3, my = Y1 - (Y1 - Y0) * 0.3;
    { const gx0 = X0, gy0 = d25Y(o.y0, o.g0), gy1 = d25Y(o.y1, o.g1); s25line(S.streak, gx0, gy0, X1 + w * 6, gy1 + (gy1 - gy0) * 0.04, w * 13 * (0.6 + 0.4 * sy), c[0], c[1] * 0.75, c[2] * 0.6, 0.13); s25q(S.halo, X1, gy1, w * 26, w * 26 * sy, 1, 0, c[0], c[1], c[2], 0.16); } // light on the ground beneath
    s25line(S.streak, X0, Y0, X1 + (X1 - X0) * 0.02, Y1 + (Y1 - Y0) * 0.02, w * 7.5, c[0], c[1] * 0.72, c[2] * 0.5, 0.3); s25line(S.streak, X0, Y0, X1, Y1, w * 2.3, c[0], c[1], c[2], 1);
    s25line(S.streak, mx, my, X1, Y1, w * 1.35, 255, 250, 235, 1); s25q(S.halo, X1, Y1, w * 9, w * 9, 1, 0, c[0], c[1], c[2], 0.75); }
}
/* a puff of smoke in the air, already lit: base grey × the air's light, plus the glow of the fire it is near */
function s25puff(i, X, Y, w, a, base, hot, c) { const A = SKY25.air, p = s25r(i, 88) * TAU; s25q(SKY25.S['puff' + (i & 3)], X, Y, w, w, Math.cos(p), Math.sin(p), base * A[0] + c[0] * hot, base * 0.95 * A[1] + c[1] * hot, base * 0.92 * A[2] + c[2] * hot, a); }
function s25laser(o) {
  const s = SKY25, S = s.S, g = s.g, t = s.t, x = o.x, y = d25Y(o.y, o.gz), top = Math.min(s.V.y0, LIT25.cam.oy) - 30, sy = V25.KY, on = s25ss(0, 0.22, o.t), fl = 1 + Math.sin(t * 47) * 0.07 + Math.sin(t * 29 + 1) * 0.05, w = o.w * fl * on, W = o.w; if (on <= 0) return;
  const dust = back => { g.globalCompositeOperation = 'source-over'; for (let i = 0; i < 26; i++) { const T = 1.5 + s25r(i, 101), q = t / T + s25r(i, 102), cyc = Math.floor(q), u = q - cyc, a = s25r(i + cyc * 7, 103) * TAU + u * 5.5, R = W * (1.6 + 3.2 * Math.sin(Math.min(1, u * 1.5) * 1.57)) * (0.8 + 0.4 * s25r(i, 104)), yy = Math.sin(a); if ((yy < 0) !== back) continue;
      const h = 230 * Math.pow(u, 1.25) * (0.6 + 0.6 * s25r(i, 105)), sz = W * (2 + 5 * u); s25puff(i + cyc * 3, x + Math.cos(a) * R + s.wx * u * 1.6, y + yy * R * sy - h * V25.KZ, sz, 0.72 * Math.min(1, u * 7) * (1 - u) * on, 66, 0.75 * Math.pow(1 - u, 2.2), S25C.hot); } g.globalCompositeOperation = 'lighter'; };
  const spark = back => { for (let i = 0; i < 64; i++) { const T = 0.5 + 0.55 * s25r(i, 111), q = t / T + s25r(i, 112), cyc = Math.floor(q), u = (q - cyc) * T, e = i + cyc * 11, a = s25r(e, 113) * TAU; if ((Math.sin(a) < 0) !== back) continue; const v = 60 + 190 * s25r(e, 114), vh = 130 + 260 * s25r(e, 115), gr = 720, h = vh * u - gr * u * u / 2; if (h < 0) continue; const k = 1 - u / T, d = 0.075;
      const X = x + Math.cos(a) * v * u, Y = y + Math.sin(a) * v * u * sy - h * V25.KZ, vX = Math.cos(a) * v, vY = Math.sin(a) * v * sy - (vh - gr * u) * V25.KZ; s25line(S.streak, X - vX * d, Y - vY * d, X, Y, 4.6, 255, 130 + 110 * k, 40 + 110 * k * k, Math.min(1, k * 1.6) * on); } };
  dust(true);
  // the burning pool, flat on the ground
  s25q(S.halo, x, y, W * 25, W * 25 * sy, 1, 0, 255, 60, 22, 0.6 * on * fl); { const a = t * 0.13, r = W * 9.5; g.setTransform(1, 0, 0, 1, 0, 0); s25q(S.molten, x, y, r, r * sy, 1, 0, 255, 120, 40, 0.95 * on); s25q(S.molten, x, y, r * 0.62, r * 0.62 * sy, -1, 0, 255, 200, 120, (0.65 + 0.25 * Math.sin(t * 13)) * on); }
  for (let i = 0; i < 2; i++) { const u = (t * 1.5 + i * 0.5) % 1, r = W * (4 + 11 * u); s25q(S.ring, x, y, r * 2, r * 2 * sy, 1, 0, 255, 120, 60, 0.38 * (1 - u) * (1 - u) * on); }
  spark(true);
  // the column: wide halo, red body, two sheets of energy running down at different speeds, white core
  s25beam('halo', x, y, top, w * 13, 255, 38, 18, 0.5); s25beam('halo', x, y, top, w * 5.4, 255, 74, 30, 0.95);
  for (let q = 0; q < 2; q++) { const ew = w * (q ? 2.8 : 5), P = W * (q ? 17 : 24), sc = s25wrap(t * (q ? 5.2 : 3.4), 1); const a = q ? 0.9 : 0.75; for (let yb = y - 2 + sc * P; yb > top; yb -= P) { const b = Math.min(yb, y), v1 = 1 - (yb - b) / P; if (v1 <= 0.01) continue; s25q(S.energy, x, (yb - P + b) / 2, ew, b - yb + P, 1, 0, 255, q ? 205 : 110, q ? 140 : 46, a, 0, v1); } }
  s25beam('halo', x, y, top, w * 2.5, 255, 170, 100, 0.95); s25beam('core', x, y, top, w * 0.92, 255, 246, 232, 1);
  // plasma thrown up round the foot, and the flash where it strikes
  for (let i = 0; i < 9; i++) { const T = 0.24 + 0.16 * s25r(i, 121), q = t / T + s25r(i, 122), cyc = Math.floor(q), u = q - cyc, a = (i + s25r(i + cyc, 123)) / 9 * TAU, r = W * (0.5 + 1.4 * u), L = W * (2.2 + 2.6 * s25r(i + cyc, 124)) * (0.5 + u * 0.7), lean = Math.cos(a) * 0.95, cc = Math.cos(lean), nn = Math.sin(lean), X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r * sy; s25q(S['lick' + i % 3], X + nn * L / 2, Y - cc * L / 2, L * 0.62, L, cc, nn, 255, 150 - 60 * u, 60 - 30 * u, 0.85 * (1 - u) * on); }
  s25q(S.halo, x, y - W * 0.4, W * 10, W * 7.6, 1, 0, 255, 150, 80, 0.9 * on * fl); s25q(S.halo, x, y - W * 0.2, W * 4.6, W * 3.4, 1, 0, 255, 245, 225, on);
  spark(false); dust(false); g.globalCompositeOperation = 'source-over';
}
function s25column(o, i) {
  let y = d25Y(o.y, o.gz); const s = SKY25, S = s.S, t = s.t, c = o.c, x = o.x, L = o.h * V25.KZ, sy = V25.KY, p = 1 + 0.12 * Math.sin(t * 6 * TAU), a = o.a; if (a <= 0) return;
  const bm = (k, w, r, g, b, al) => { s25q(S['f' + k], x, y - L / 2, w, L, 1, 0, r, g, b, al); s25q(S[k], x, y + w * sy / 4, w, w * sy / 2, 1, 0, r, g, b, al, 0.5, 1); };
  s25q(S.halo, x, y, 130, 130 * sy, 1, 0, c[0], c[1], c[2], 0.5 * a * p);
  for (let q = 0; q < 2; q++) { const u = (t * 0.9 + q * 0.5 + i * 0.3) % 1, r = 8 + 46 * u; s25q(S.ring, x, y, r * 2, r * 2 * sy, 1, 0, c[0], c[1], c[2], 0.75 * a * (1 - u) * Math.min(1, u * 6)); }
  y -= o.up;
  bm('halo', 78 * p, c[0], c[1], c[2], 0.34 * a); bm('halo', 26 * p, c[0], c[1], c[2], 0.8 * a); bm('core', 6.5, c[0], c[1], c[2], 0.9 * a); bm('core', 2.8, 255, 255, 255, 0.95 * a);
  for (let q = 0; q < 14; q++) { const T = 1.2 + 1.4 * s25r(q, 131), u = (t / T + s25r(q, 132)) % 1, an = s25r(q, 133) * TAU + t * 2.2, R = 9 + 7 * s25r(q, 134), h = u * L * 0.55, k = Math.sin(an) * 0.35 + 0.65; s25q(S.core, x + Math.cos(an) * R, y + Math.sin(an) * R * sy - h, 1.8, 5 + 6 * s25r(q, 135), 1, 0, c[0] * 0.6 + 100, c[1] * 0.6 + 100, c[2] * 0.6 + 100, 0.85 * a * k * (1 - u) * Math.min(1, u * 9)); } // sparks of the signal climbing round it
  if (o.up) s25q(S.halo, x, y, 16, 13, 1, 0, 255, 255, 255, 0.75 * a); else s25q(S.halo, x, y - 2, 30, 24, 1, 0, 255, 255, 255, 0.75 * a);
}
function s25shell(o, i) {
  const s = SKY25, S = s.S, g = s.g, t = s.t, d = o.d, k = o.k, hz = V25.KZ, h = d.H * (1 - k), vx = d.sx, vy = d.sy * V25.KY + hz, vl = Math.hypot(vx, vy), cx = vx / vl, cy = vy / vl; // unit fall direction on screen
  const at = h => o.x - vx * h, ay = h => d25Y(o.y, o.gz) - vy * h, X = at(h), Y = ay(h) - d.L * 0.38 * cy, z = 1 + h * 0.00045, c = d.c, fl = 0.88 + 0.12 * Math.sin(t * 71 + i * 2), A = s.air;
  const px = -cy, py = cx;
  if (d.puffs) { // smoke left behind, anchored where it was made
    g.globalCompositeOperation = 'source-over'; const dk = 0.03, k0 = Math.floor(k / dk);
    for (let j = d.puffs; j >= 0; j--) { const e = k0 - j, age = (k - e * dk) / dk / d.puffs; if (age > 1 || age < 0) continue; const hh = d.H * (1 - e * dk), r = s25r(e + 40, 141 + i) - 0.5, sz = d.tw * (0.75 + 1.7 * age); s25puff(e + 40 + i * 9, at(hh) + px * r * d.tw * (0.3 + age) + s.wx * age * 1.5, ay(hh) + py * r * d.tw * 0.5 - 14 * age, sz, 0.62 * Math.pow(1 - age, 0.8) * Math.min(1, age * 14), 58, 0.75 * Math.pow(1 - age, 3), c); } }
  g.globalCompositeOperation = 'lighter';
  if (d.trail) { const L = d.trail * z, x1 = X + cx * d.w * 0.5, y1 = Y + cy * d.w * 0.5;
    s25line(S.streak, x1 - cx * L, y1 - cy * L, x1, y1, d.tw * 1.5, 255, 80, 24, 0.5 * fl); s25line(S.streak, x1 - cx * L * 0.72, y1 - cy * L * 0.72, x1, y1, d.tw * 0.8, 255, 140, 50, 0.85); s25line(S.streak, x1 - cx * L * 0.42, y1 - cy * L * 0.42, x1, y1, d.tw * 0.4, 255, 225, 170, 0.95);
    if (d.puffs) for (let j = 0; j < 9; j++) { const T = 0.13 + 0.08 * s25r(j, 151), q = t / T + s25r(j, 152), cyc = Math.floor(q), u = q - cyc, sd = (s25r(j + cyc * 5, 153) - 0.5) * 2, LL = d.tw * (1.2 + 1.2 * s25r(j + cyc, 154)), dd = d.L * 0.1 + u * L * 0.4, lx = X - cx * dd + px * sd * d.w * 0.36, ly = Y - cy * dd + py * sd * d.w * 0.36; s25q(S['lick' + j % 3], lx - cx * LL / 2, ly - cy * LL / 2, LL * 0.5, LL, cy, -cx, 255, 170 - 90 * u, 70 - 45 * u, 0.7 * (1 - u) * Math.min(1, u * 5)); } }
  g.globalCompositeOperation = 'source-over'; const lit = d.r ? 1 : Math.max(0.25, A[1]), q = 255 * (d.r ? Math.max(0.62, A[1]) : lit);
  if (d.id === 'pod' && typeof pl25FallBody === 'function' && pl25FallBody(g, s.m, o, X, ay(h), h, cx, cy, A)); else if (d.id === 'rock') { const a = t * 3; s25q(S.rock, X, Y, d.w * z, d.L * z, 1, 0, q, q, q, 1); } else s25q(S[d.id], X, Y, d.w * z, d.L * z, cy, -cx, q, q, q, 1);
  if (d.r) { g.globalCompositeOperation = 'lighter'; const nx = X + cx * d.L * 0.36, ny = Y + cy * d.L * 0.36; s25q(S.halo, nx, ny, d.glow * 2, d.glow * 2, 1, 0, c[0], c[1] * 0.85, c[2] * 0.8, 0.5 * fl); s25q(S.halo, nx, ny, d.w * 1.7, d.w * 1.25, cy, -cx, 255, 225, 180, 0.85 * fl); // the bow shock it pushes
  }
  g.globalCompositeOperation = 'source-over';
}
function s25strike(o) {
  const e25 = earth25(), s = SKY25, S = s.S, g = s.g, t = s.t, k = o.k, x = o.x, y = d25Y(o.y, o.gz), sy = V25.KY, top = Math.min(s.V.y0, LIT25.cam.oy) - 30, f = s25strikeK(k); g.globalCompositeOperation = 'lighter';
  if (k < 0.14) { const q = k / 0.14; s25beam('halo', x, y, top, 14 * (1 - q * 0.6), 120, 180, 255, 0.5 * q); s25beam('core', x, y, top, 1.8, 225, 240, 255, 0.9 * q); const r = 120 * (1 - q) + 18; s25q(S.ring, x, y, r * 2, r * 2 * sy, 1, 0, 130, 190, 255, 0.7 * q); return void (g.globalCompositeOperation = 'source-over'); } // aiming thread, and a ring that closes on the target
  const u = (k - 0.14) / 0.86, w = 44 * Math.pow(1 - u, 1.6) * s25ss(0.12, 0.19, k) + 1.5, R = 330 * (1 - Math.pow(1 - u, 3));
  // dust the blow pushes out along the ground, the far half first
  g.globalCompositeOperation = 'source-over'; for (let p = 0; p < 2; p++) { for (let i = 0; i < 30; i++) { const a = (i + 0.5 * s25r(i, 161)) / 30 * TAU, yy = Math.sin(a); if ((yy < 0) !== (p === 0)) continue; const r = R * (0.62 + 0.24 * s25r(i, 162)), sz = 34 + 90 * u * (0.7 + 0.6 * s25r(i, 163)); s25puff(i, x + Math.cos(a) * r, y + yy * r * sy - sz * 0.22 - 26 * u * s25r(i, 164), sz, 0.62 * Math.pow(1 - u, 1.1) * Math.min(1, u * 10), e25 ? e25.dust[1] : 128, 0.25 * f, S25C.lance); }
    if (p === 0) { g.globalCompositeOperation = 'lighter';
      s25q(S.halo, x, y, 900, 900 * sy, 1, 0, 90, 140, 255, 0.55 * f); s25q(S.molten, x, y, 200, 200 * sy, 1, 0, 150 + 105 * u, 200 - 60 * u, 255 - 200 * u, Math.pow(1 - u, 0.7)); s25q(S.ring, x, y, R * 2.2, R * 2.2 * sy, 1, 0, 170, 215, 255, 0.95 * Math.pow(1 - u, 1.5)); s25q(S.ring, x, y, R * 1.3, R * 1.3 * sy, 1, 0, 120, 170, 255, 0.5 * Math.pow(1 - u, 2));
      s25beam('halo', x, y, top, w * 11 + 26 * (1 - u), 60, 110, 255, 0.6 * Math.pow(1 - u, 1.2)); s25beam('halo', x, y, top, w * 4.4, 110, 180, 255, 0.95 * (1 - u)); 
      const P = 620, sc = s25wrap(t * 4.5, 1); for (let yb = y + sc * P; yb > top; yb -= P) { const b = Math.min(yb, y), v1 = 1 - (yb - b) / P; if (v1 > 0.01) s25q(S.energy, x, (yb - P + b) / 2, w * 2.6 + 34 * u, b - yb + P, 1, 0, 150, 205, 255, 0.85 * Math.pow(1 - u, 1.4), 0, v1); }
      s25beam('core', x, y, top, w * 1.25, 245, 250, 255, Math.min(1, (1 - u) * 1.7)); s25q(S.halo, x, y, 360 * f + 40, (360 * f + 40) * 0.72, 1, 0, 215, 235, 255, f); g.globalCompositeOperation = 'source-over'; } }
  g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 34; i++) { const a = s25r(i, 171) * TAU, v = 240 + 420 * s25r(i, 172), vh = 220 + 520 * s25r(i, 173), tt = u * 0.9, h = vh * tt - 420 * tt * tt; if (h < 0) continue; const X = x + Math.cos(a) * v * tt, Y = y + Math.sin(a) * v * tt * sy - h * V25.KZ, vX = Math.cos(a) * v, vY = Math.sin(a) * v * sy - (vh - 840 * tt) * V25.KZ; s25line(S.streak, X - vX * 0.035, Y - vY * 0.035, X, Y, 4, 190, 225, 255, Math.pow(1 - u, 0.8)); }
  g.globalCompositeOperation = 'source-over';
}

/* ---------- bloom map ---------- */
const S25GK = new Map(); function s25key(c) { let k = S25GK.get(c); if (!k) { if (S25GK.size > 200) S25GK.clear(); S25GK.set(c, k = c.join(',')); } return k; }
function sky25Glow(E) {
  if (!LIT25.on) return; const s = SKY25, Q = s.Q, n = s.n, top = Math.min(s.V.y0, LIT25.cam.oy);
  for (let i = 0; i < n.tr; i++) { const o = Q.tr[i]; E(o.x1, d25Y(o.y1, o.h1), o.w * 6, s25key(o.c), 0.6); }
  for (let i = 0; i < n.la; i++) { const o = Q.la[i], y = d25Y(o.y, o.gz); E(o.x, y, o.w * 8, '255,120,60', 0.9); for (let Y = y - o.w * 3; Y > top; Y -= o.w * 3.2) E(o.x, Y, o.w * 3.4, '255,80,40', 0.4); }
  for (let i = 0; i < n.co; i++) { const o = Q.co[i], y = d25Y(o.y, o.gz) - o.up; E(o.x, y, o.up ? 22 : 40, s25key(o.c), (o.up ? 0.4 : 0.6) * o.a); for (let j = 1; j < 7; j++) E(o.x, y - j * 34, 24, s25key(o.c), 0.3 * o.a * (1 - j / 8)); }
  for (let i = 0; i < n.sh; i++) { const o = Q.sh[i], d = o.d, h = d.H * (1 - o.k); if (d.glow) E(o.x - d.sx * h, d25Y(o.y - d.sy * h, o.gz + h), d.glow * 0.8, s25key(d.c), 0.8); }
  for (let i = 0; i < n.st; i++) { const o = Q.st[i], y = d25Y(o.y, o.gz), f = s25strikeK(o.k); E(o.x, y, 260 * f + 20, '190,225,255', f); for (let Y = y - 60; Y > top; Y -= 70) E(o.x, Y, 70, '140,195,255', 0.6 * f); }
}
