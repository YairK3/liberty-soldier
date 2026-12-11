/* Shared helpers for the offline bakers (runs in the browser page). Everything is deterministic from seeds. */
const TAU = Math.PI * 2;
const LIGHT = (() => { const l = [-0.6, -0.8, 0.9], n = Math.hypot(...l); return l.map(v => v / n); })(); // sun from the top-left (matches the game's LIGHT_X/LIGHT_Y), fairly high
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
/* tileable value noise: period p cells */
function vnoise(x, y, p, s) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = fade(xf), v = fade(yf), m = (a) => ((a % p) + p) % p;
  const a = hash2(m(xi), m(yi), s), b = hash2(m(xi + 1), m(yi), s), c = hash2(m(xi), m(yi + 1), s), d = hash2(m(xi + 1), m(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
/* tileable fBm over [0,1)^2: base period p, oct octaves */
function fbm(x, y, p, oct, s, gain = 0.5) { let a = 1, f = 1, t = 0, n = 0; for (let i = 0; i < oct; i++) { t += a * vnoise(x * p * f, y * p * f, p * f, s + i * 17); n += a; a *= gain; f *= 2; } return t / n; }
/* tileable Voronoi over [0,1)^2 with n cells per side: returns [F1, F2, cellId] */
function voronoi(x, y, n, s) { const gx = x * n, gy = y * n, xi = Math.floor(gx), yi = Math.floor(gy); let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const cx = xi + i, cy = yi + j, mx = ((cx % n) + n) % n, my = ((cy % n) + n) % n, px = cx + hash2(mx, my, s), py = cy + hash2(mx, my, s + 9), d = Math.hypot(px - gx, py - gy);
    if (d < f1) { f2 = f1; f1 = d; id = mx + my * n; } else if (d < f2) f2 = d; }
  return [f1, f2, id]; }
/* Height field H (Float32Array w*h, wrap = tileable) -> lit RGBA using albedo A (Float32Array w*h*3, 0..1).
   o: { strength (normal z scale), ao (0..1), aoR (px), spec (0..1), shine, rough (Float32Array optional), amb, wrap, alpha (Float32Array opt), emis (Float32Array w*h*3 opt) } */
function shadeHeight(H, A, w, h, o = {}) {
  const st = o.strength ?? 4, wrap = o.wrap ?? true, out = new Uint8ClampedArray(w * h * 4), amb = o.amb ?? 0.32, spec = o.spec ?? 0.15, shine = o.shine ?? 24;
  const g = (x, y) => { if (wrap) { x = (x + w) % w; y = (y + h) % h; } else { x = Math.max(0, Math.min(w - 1, x)); y = Math.max(0, Math.min(h - 1, y)); } return H[y * w + x]; };
  let AO = null; if (o.ao) { AO = new Float32Array(w * h); const R = [o.aoR || 6, (o.aoR || 6) * 2.5, (o.aoR || 6) * 6].map(Math.round);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = H[y * w + x]; let occ = 0; for (const r of R) { let s = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; s += Math.max(0, g(x + Math.round(Math.cos(a) * r), y + Math.round(Math.sin(a) * r)) - c); } occ += s / 8 / (r * 0.02 + 0.02); } AO[y * w + x] = Math.max(0, 1 - occ * o.ao * 0.12); } }
  const hv = [LIGHT[0], LIGHT[1], LIGHT[2] + 1]; { const n = Math.hypot(...hv); hv[0] /= n; hv[1] /= n; hv[2] /= n; } // half vector for a viewer straight above
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, dx = (g(x + 1, y) - g(x - 1, y)) * st, dy = (g(x, y + 1) - g(x, y - 1)) * st, nl = Math.hypot(dx, dy, 1), nx = -dx / nl, ny = -dy / nl, nz = 1 / nl;
    const d = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]), ao = AO ? AO[i] : 1, sp = Math.pow(Math.max(0, nx * hv[0] + ny * hv[1] + nz * hv[2]), shine) * spec * (o.rough ? 1 - o.rough[i] : 1);
    const lit = (amb + d * (1 - amb) * 1.15) * ao;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = 255 * (A[i * 3 + c] * lit + sp * ao + (o.emis ? o.emis[i * 3 + c] : 0));
    out[i * 4 + 3] = o.alpha ? 255 * o.alpha[i] : 255;
  }
  return out;
}
function toCanvas(rgba, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').putImageData(new ImageData(rgba, w, h), 0, 0); return c; }
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function webp(c, q = 0.86) { return c.toDataURL('image/webp', q); }
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/* simple raymarch-free 3D sprite helper: render a top-down sprite from a height+material function.
   f(x, y) -> null (empty) or { h: height in px, c: [r,g,b] 0..1, rough, emis: [r,g,b], a: alpha } for x,y in pixel coords */
function renderSprite(w, h, f, o = {}) {
  const H = new Float32Array(w * h), A = new Float32Array(w * h * 3), AL = new Float32Array(w * h), R = new Float32Array(w * h), E = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, s = f(x + 0.5, y + 0.5); if (!s) continue; H[i] = s.h; A[i * 3] = s.c[0]; A[i * 3 + 1] = s.c[1]; A[i * 3 + 2] = s.c[2]; AL[i] = s.a ?? 1; R[i] = s.rough ?? 0.5; if (s.emis) { E[i * 3] = s.emis[0]; E[i * 3 + 1] = s.emis[1]; E[i * 3 + 2] = s.emis[2]; } }
  return shadeHeight(H, A, w, h, Object.assign({ wrap: false, alpha: AL, rough: R, emis: E }, o));
}
