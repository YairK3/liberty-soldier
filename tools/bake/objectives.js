/* Objectives baker (painted art part 2): mission structures, objective objects and points of interest.
   Run: node tools/bake/run.mjs objectives [only=uplink,pad,heron,relay,bug,small,evac,poi] [preview=1]
   Output: assets/painted/obj/*.webp + obj/objectives.json.

   Authoring model ("M"): each object is built in its own frame (world units, origin = the game's pivot) as layered maps:
   a height field (H, px), albedo / spec / emissive / glow canvases drawn with the 2D canvas API, plus height operations
   (bevelled slabs, domes, grooves, rivets, noise). A weathering pass adds edge wear on convex edges, dust in cavities, grime,
   rust and scratches. render() then resamples the model at each angle (so the light never turns with the sprite), shades it
   (normals, multi-radius AO, soft self-shadow marched toward the top-left light, spec by gloss map), and casts a long soft shadow
   plus a contact-AO ring onto the ground (dark alpha outside the object). Glow masks are grayscale. */

/* ======================= model ======================= */
const SH_RISE = 0.62; // cast shadows use a lower sun than the shading, for the long shadows of the reference
const L2D = Math.hypot(LIGHT[0], LIGHT[1]), LDX = LIGHT[0] / L2D, LDY = LIGHT[1] / L2D, LRISE = LIGHT[2] / L2D;
const HV = (() => { const h = [LIGHT[0], LIGHT[1], LIGHT[2] + 1], n = Math.hypot(...h); return h.map(v => v / n); })();
function hexc(h) { return [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255]; }

class M {
  constructor(wu, hu, K, seed = 1) { // wu x hu world units around the origin, K px per unit
    this.K = K; this.w = Math.ceil(wu * K); this.h = Math.ceil(hu * K); this.ox = this.w / 2; this.oy = this.h / 2; this.seed = seed;
    const mk = () => { const c = canvas(this.w, this.h), g = c.getContext('2d'); g.setTransform(K, 0, 0, K, this.ox, this.oy); g.lineJoin = 'round'; g.lineCap = 'round'; return g; };
    this.a = mk(); this.s = mk(); this.e = mk(); this.g = mk(); this.sc = mk(); this.wm = mk(); this.wm.fillStyle = '#fff'; this.wm.fillRect(-1e4, -1e4, 2e4, 2e4); // wear mask: black = no weathering (rubber, glass, emissive)
    this.s.fillStyle = 'rgb(40,60,0)'; this.s.fillRect(-1e4, -1e4, 2e4, 2e4); // default: low spec, mid gloss, not metal
    this.H = new Float32Array(this.w * this.h); this.rnd = rng(seed);
  }
  mask(path, o = {}) { // rasterise a path into a Float32 coverage mask; o.stroke = line width
    const g = this.sc; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.w, this.h); g.restore();
    g.beginPath(); path(g); if (o.stroke) { g.lineWidth = o.stroke; g.strokeStyle = '#fff'; g.stroke(); } else { g.fillStyle = '#fff'; g.fill(o.rule || 'nonzero'); }
    const d = g.getImageData(0, 0, this.w, this.h).data, m = new Float32Array(this.w * this.h); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] / 255; return m;
  }
  dist(m) { // chamfer distance (px) from outside, inside the mask
    const w = this.w, h = this.h, D = new Float32Array(w * h), BIG = 1e6, A = 1, B = 1.4142;
    for (let i = 0; i < D.length; i++) D[i] = m[i] > 0.5 ? BIG : 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (!D[i]) continue; let v = D[i];
      if (x > 0) v = Math.min(v, D[i - 1] + A); else v = Math.min(v, A); if (y > 0) { v = Math.min(v, D[i - w] + A); if (x > 0) v = Math.min(v, D[i - w - 1] + B); if (x < w - 1) v = Math.min(v, D[i - w + 1] + B); } else v = Math.min(v, A); D[i] = v; }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; if (!D[i]) continue; let v = D[i];
      if (x < w - 1) v = Math.min(v, D[i + 1] + A); else v = Math.min(v, A); if (y < h - 1) { v = Math.min(v, D[i + w] + A); if (x < w - 1) v = Math.min(v, D[i + w + 1] + B); if (x > 0) v = Math.min(v, D[i + w - 1] + B); } else v = Math.min(v, A); D[i] = v; }
    for (let i = 0; i < D.length; i++) if (D[i]) D[i] -= 0.5 - (m[i] - 0.5); // sub-pixel edge from the AA coverage
    return D;
  }
  /* height op: h, bev in world units. prof: round | lin | smooth | flat. mode: max | add | sub | set. base: number (units) or 'top' */
  raise(path, h, bev = 1, o = {}) {
    const K = this.K, m = o.m || this.mask(path, o), D = this.dist(m), H = this.H, bv = Math.max(0.5, bev * K), hp = h * K, prof = o.prof || 'round', mode = o.mode || 'max';
    let base = (o.base ?? 0) * K;
    if (o.base === 'top') { base = 0; for (let i = 0; i < m.length; i++) if (m[i] > 0.5 && H[i] > base) base = H[i]; base += (o.lift || 0) * K; }
    const nz = o.noise || 0, ns = (o.nscale || 3) * K;
    for (let i = 0; i < m.length; i++) { const c = m[i]; if (c <= 0) continue;
      let t = Math.min(1, D[i] / bv); t = prof === 'round' ? Math.sqrt(1 - (1 - t) * (1 - t)) : prof === 'smooth' ? t * t * (3 - 2 * t) : prof === 'flat' ? 1 : t;
      let v = hp * t; if (nz) { const x = i % this.w, y = (i / this.w) | 0; v += nz * K * (fbm2(x / ns, y / ns, this.seed + 7) - 0.5) * t; }
      if (mode === 'max') { const tg = base + v; if (tg > H[i]) H[i] = H[i] + (tg - H[i]) * c; }
      else if (mode === 'add') H[i] += v * c; else if (mode === 'sub') H[i] -= v * c; else H[i] = H[i] + (base + v - H[i]) * c; }
    return m;
  }
  dome(x, y, r, h, o = {}) { return this.raise(g => g.arc(x, y, r, 0, TAU), h, r, Object.assign({ prof: 'round' }, o)); }
  groove(path, wid, depth, o = {}) { return this.raise(path, depth, wid / 2, Object.assign({ stroke: wid, mode: 'sub', prof: 'smooth' }, o)); }
  ridge(path, wid, h, o = {}) { return this.raise(path, h, wid / 2, Object.assign({ stroke: wid, mode: o.mode || 'add', prof: 'round' }, o)); }
  rivet(x, y, r = 0.7, col = '#8a8e92') { this.dome(x, y, r, r * 0.7, { mode: 'add' }); this.a.fillStyle = col; this.a.beginPath(); this.a.arc(x, y, r, 0, TAU); this.a.fill(); this.spec(g => g.arc(x, y, r, 0, TAU), 0.7, 0.75, 1); }
  /* layers */
  paint(path, style, o = {}) { const g = o.g ? this[o.g] : this.a; g.save(); if (o.alpha != null) g.globalAlpha = o.alpha; if (o.op) g.globalCompositeOperation = o.op; g.beginPath(); path(g); if (o.stroke) { g.lineWidth = o.stroke; g.strokeStyle = style; g.stroke(); } else { g.fillStyle = style; g.fill(o.rule || 'nonzero'); } g.restore(); }
  spec(path, s, gloss, metal = 0, o = {}) { this.paint(path, 'rgb(' + (s * 255 | 0) + ',' + (gloss * 255 | 0) + ',' + (metal * 255 | 0) + ')', Object.assign({ g: 's' }, o)); }
  wear(path, v, o = {}) { const c = v * 255 | 0; this.paint(path, 'rgb(' + c + ',' + c + ',' + c + ')', Object.assign({ g: 'wm' }, o)); }
  emis(path, col, o = {}) { this.paint(path, col, Object.assign({ g: 'e' }, o)); }
  glow(path, v = 1, o = {}) { this.paint(path, 'rgba(255,255,255,' + v + ')', Object.assign({ g: 'g' }, o)); }
  /* a part: height slab + albedo + material in one go */
  part(path, o) {
    const m = this.raise(path, o.h, o.bev ?? 1, o);
    if (o.col) this.paint(path, o.col, { rule: o.rule }); if (o.wear != null) this.wear(path, o.wear, { rule: o.rule }); if (o.spec != null) this.spec(path, o.spec, o.gloss ?? 0.5, o.metal ?? 0, { rule: o.rule });
    return m;
  }
  noiseH(amp, sc, o = {}) { const K = this.K, H = this.H, s = sc * K, sd = this.seed + (o.seed || 3); const al = this.a.getImageData(0, 0, this.w, this.h).data;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const i = y * this.w + x; if (al[i * 4 + 3] < 8) continue; H[i] += amp * K * (fbm2(x / s, y / s, sd) - 0.5) * (al[i * 4 + 3] / 255); } }
  /* weathering on the albedo/spec layers from the height field */
  weather(o = {}) {
    const w = this.w, h = this.h, K = this.K, H = this.H, A = this.a.getImageData(0, 0, w, h), S = this.s.getImageData(0, 0, w, h), a = A.data, s = S.data, sd = this.seed, WM = this.wm.getImageData(0, 0, w, h).data;
    const r = Math.max(1, Math.round((o.r || 0.6) * K)), wear = o.wear ?? 0.7, dust = o.dust ?? 0.5, grime = o.grime ?? 0.35, rust = o.rust ?? 0.15, bare = hexc(o.bare || '#9a9a94'), dc = hexc(o.dustCol || '#4a3c30'), rc = hexc(o.rustCol || '#6a3a1c');
    const g = (x, y) => H[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, j = i * 4; if (a[j + 3] < 4) continue;
      const c = H[i], lap = (g(x - r, y) + g(x + r, y) + g(x, y - r) + g(x, y + r) + g(x - r, y - r) + g(x + r, y + r) + g(x - r, y + r) + g(x + r, y - r)) / 8 - c; // >0 cavity, <0 convex
      const k = lap / (r * 0.9), n1 = fbm2(x / (4 * K), y / (4 * K), sd + 11), n2 = fbm2(x / (1.2 * K), y / (1.2 * K), sd + 23), n3 = fbm2(x / (9 * K), y / (9 * K), sd + 41);
      let R = a[j] / 255, G = a[j + 1] / 255, B = a[j + 2] / 255, sp = s[j] / 255, gl = s[j + 1] / 255;
      const metal = s[j + 2] / 255, wk = WM[j] / 255;
      const we = smooth(0.12, 0.55, -k) * smooth(0.35, 0.62, n2 * 0.6 + n1 * 0.6) * wear * wk; // chipped paint on convex edges
      if (we > 0) { R = mix(R, bare[0] * (0.85 + 0.3 * n2), we); G = mix(G, bare[1] * (0.85 + 0.3 * n2), we); B = mix(B, bare[2] * (0.85 + 0.3 * n2), we); sp = mix(sp, 0.55, we); gl = mix(gl, 0.7, we); }
      const du = (smooth(0.08, 0.6, k) * dust + smooth(0.55, 0.8, n3) * dust * 0.35) * (0.3 + 0.7 * wk); // dust in cavities and patches
      if (du > 0) { const t = Math.min(0.85, du); R = mix(R, dc[0], t); G = mix(G, dc[1], t); B = mix(B, dc[2], t); sp *= 1 - t * 0.8; gl *= 1 - t * 0.5; }
      const gr = grime * (0.55 + 0.9 * (n1 - 0.5)) ; // broad grime
      R *= 1 - gr * 0.45; G *= 1 - gr * 0.45; B *= 1 - gr * 0.42;
      const ru = smooth(0.62, 0.78, n1 * 0.7 + n3 * 0.5 - 0.1) * rust * (0.6 + 0.8 * smooth(-0.1, 0.4, k)) * wk;
      if (ru > 0) { R = mix(R, rc[0] * (0.7 + 0.6 * n2), ru); G = mix(G, rc[1] * (0.7 + 0.6 * n2), ru); B = mix(B, rc[2] * (0.7 + 0.6 * n2), ru); sp *= 1 - ru * 0.7; gl *= 1 - ru * 0.6; }
      const fv = 0.94 + 0.12 * hash2(x, y, sd); R *= fv; G *= fv; B *= fv; // fine grain
      a[j] = 255 * clamp(R, 0, 1); a[j + 1] = 255 * clamp(G, 0, 1); a[j + 2] = 255 * clamp(B, 0, 1); s[j] = 255 * clamp(sp, 0, 1); s[j + 1] = 255 * clamp(gl, 0, 1); s[j + 2] = 255 * metal;
    }
    this.a.putImageData(A, 0, 0); this.s.putImageData(S, 0, 0);
    if (o.scratch) this.scratches(o.scratch, o.scratchCol);
  }
  scratches(n, col = 'rgba(200,198,188,.22)') { const rnd = rng(this.seed + 99), g = this.sc; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.w, this.h); g.restore(); g.save(); g.strokeStyle = col; g.lineCap = 'round';
    const W = this.w / this.K, Hh = this.h / this.K;
    for (let k = 0; k < n; k++) { let x = (rnd() - 0.5) * W, y = (rnd() - 0.5) * Hh, a = rnd() * TAU; const l = 0.8 + rnd() * 4; g.lineWidth = (0.06 + rnd() * 0.12); g.globalAlpha = 0.25 + rnd() * 0.6; g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 4; s++) { a += (rnd() - 0.5) * 0.3; x += Math.cos(a) * l / 4; y += Math.sin(a) * l / 4; g.lineTo(x, y); } g.stroke(); }
    g.restore();
    const S = g.getImageData(0, 0, this.w, this.h).data, A = this.a.getImageData(0, 0, this.w, this.h), a = A.data, WM = this.wm.getImageData(0, 0, this.w, this.h).data;
    for (let j = 0; j < a.length; j += 4) { const t = S[j + 3] / 255 * WM[j] / 255; if (t <= 0 || a[j + 3] < 8) continue; for (let c = 0; c < 3; c++) a[j + c] += (S[j + c] - a[j + c]) * t; }
    this.a.putImageData(A, 0, 0); }
  /* freeze the layers into float arrays for rendering */
  bake() {
    const n = this.w * this.h, f = (g, k) => { const d = g.getImageData(0, 0, this.w, this.h).data, o = new Float32Array(n * k); for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) o[i * k + c] = d[i * 4 + c] / 255; return { d, o }; };
    const A = this.a.getImageData(0, 0, this.w, this.h).data, S = this.s.getImageData(0, 0, this.w, this.h).data, E = this.e.getImageData(0, 0, this.w, this.h).data, Gd = this.g.getImageData(0, 0, this.w, this.h).data;
    const L = new Float32Array(n * 10); // 0-2 albedo (linear), 3 alpha, 4 spec, 5 gloss, 6 metal, 7-8 emis rg... keep emis in 3 + glow
    const EM = new Float32Array(n * 3), GL = new Float32Array(n);
    for (let i = 0; i < n; i++) { const j = i * 4, al = A[j + 3] / 255;
      for (let c = 0; c < 3; c++) L[i * 10 + c] = al > 0 ? Math.pow(A[j + c] / 255, 2.2) : 0; L[i * 10 + 3] = al;
      L[i * 10 + 4] = S[j] / 255; L[i * 10 + 5] = S[j + 1] / 255; L[i * 10 + 6] = S[j + 2] / 255;
      for (let c = 0; c < 3; c++) EM[i * 3 + c] = Math.pow(E[j + c] / 255, 2.2) * (E[j + 3] / 255) * 1.1; GL[i] = Gd[j] / 255 * (Gd[j + 3] / 255); }
    this.L = L; this.EM = EM; this.GL = GL; this.a = this.s = this.e = this.g = this.sc = this.wm = null; return this;
  }
}
function fbm2(x, y, s) { let t = 0, a = 1, n = 0; for (let i = 0; i < 4; i++) { t += a * vnoise(x, y, 1 << 20, s + i * 17); n += a; a *= 0.5; x *= 2.07; y *= 2.07; } return t / n; }

/* render one cell: angle ang (radians, clockwise as in canvas), cell px, px per unit of output kOut.
   Returns { rgba, glow } Uint8ClampedArrays of cell*cell (or cw*ch). */
function renderCell(m, ang, cw, ch, kOut, o = {}) {
  const sc = m.K / kOut, ca = Math.cos(ang), sa = Math.sin(ang), n = cw * ch, mw = m.w, mh = m.h, L = m.L;
  const H = new Float32Array(n), A = new Float32Array(n * 3), AL = new Float32Array(n), SP = new Float32Array(n), GLS = new Float32Array(n), MT = new Float32Array(n), EM = new Float32Array(n * 3), GW = new Float32Array(n);
  const cx = cw / 2 + (o.px || 0) * kOut, cy = ch / 2 + (o.py || 0) * kOut; // where the model origin goes
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const dx = (x + 0.5 - cx) * sc, dy = (y + 0.5 - cy) * sc, mx = dx * ca + dy * sa + m.ox - 0.5, my = -dx * sa + dy * ca + m.oy - 0.5; // inverse rotation into the model
    const x0 = Math.floor(mx), y0 = Math.floor(my); if (x0 < -1 || y0 < -1 || x0 >= mw || y0 >= mh) continue;
    const fx = mx - x0, fy = my - y0, i = y * cw + x;
    let al = 0, h = 0, r = 0, gg = 0, b = 0, sp = 0, gl = 0, mt = 0, e0 = 0, e1 = 0, e2 = 0, gw = 0, wsum = 0;
    for (let k = 0; k < 4; k++) { const xx = x0 + (k & 1), yy = y0 + (k >> 1); if (xx < 0 || yy < 0 || xx >= mw || yy >= mh) continue; const wt = ((k & 1) ? fx : 1 - fx) * ((k >> 1) ? fy : 1 - fy); const q = yy * mw + xx, j = q * 10, a2 = L[j + 3];
      h += m.H[q] * wt; al += a2 * wt; const wa = wt * a2; r += L[j] * wa; gg += L[j + 1] * wa; b += L[j + 2] * wa; sp += L[j + 4] * wa; gl += L[j + 5] * wa; mt += L[j + 6] * wa; wsum += wa;
      e0 += m.EM[q * 3] * wt; e1 += m.EM[q * 3 + 1] * wt; e2 += m.EM[q * 3 + 2] * wt; gw += m.GL[q] * wt; }
    H[i] = h / sc; AL[i] = al; if (wsum > 0) { A[i * 3] = r / wsum; A[i * 3 + 1] = gg / wsum; A[i * 3 + 2] = b / wsum; SP[i] = sp / wsum; GLS[i] = gl / wsum; MT[i] = mt / wsum; }
    EM[i * 3] = e0; EM[i * 3 + 1] = e1; EM[i * 3 + 2] = e2; GW[i] = gw;
  }
  const g = (x, y) => H[(y < 0 ? 0 : y >= ch ? ch - 1 : y) * cw + (x < 0 ? 0 : x >= cw ? cw - 1 : x)];
  let maxH = 0; for (let i = 0; i < n; i++) if (H[i] > maxH) maxH = H[i];
  // AO
  const AO = new Float32Array(n).fill(1), R = (o.aoR || [0.5, 1.5, 4]).map(v => Math.max(1, Math.round(v * kOut))), aoK = o.ao ?? 0.9;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = y * cw + x; if (AL[i] <= 0.01) continue; const c = H[i]; let occ = 0;
    for (const rr of R) { let s = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.39; const d = g(x + Math.round(Math.cos(a) * rr), y + Math.round(Math.sin(a) * rr)) - c; if (d > 0) s += Math.atan(d / rr); } occ += s / 8; }
    AO[i] = clamp(1 - occ / R.length * aoK * 1.3, 0, 1); }
  // shadows: self (shading light) + cast (lower sun) on the ground
  const SHD = new Float32Array(n).fill(1), CAST = new Float32Array(n), soft = (o.shSoft || 0.6) * kOut, maxL = Math.min(cw + ch, maxH / SH_RISE + 4);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = y * cw + x, onObj = AL[i] > 0.5, h0 = (onObj ? H[i] : 0) + 0.4, rise = SH_RISE; let pen = 0;
    if (maxH <= h0) continue;
    for (let t = 1; t < maxL; t += t < 6 ? 1 : t < 30 ? 1.5 : 2.5) { const sx = Math.round(x + LDX * t), sy = Math.round(y + LDY * t); if (sx < 0 || sy < 0 || sx >= cw || sy >= ch) break; const zr = h0 + rise * t; if (zr > maxH) break; const d = H[sy * cw + sx] - zr; if (d > pen) pen = d; }
    if (onObj) SHD[i] = 1 - smooth(0, soft, pen) * (o.selfSh ?? 0.8); else CAST[i] = smooth(0, soft * 1.5, pen); }
  // compose
  const out = new Uint8ClampedArray(n * 4), glow = new Uint8ClampedArray(n * 4), amb = o.amb ?? 0.36, kd = o.kd ?? 1.05, ex = o.exposure ?? 1;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = y * cw + x, al = AL[i], j = i * 4; glow[j] = glow[j + 1] = glow[j + 2] = 255 * clamp(GW[i], 0, 1); glow[j + 3] = 255;
    if (al <= 0.003) continue;
    const dx = (g(x + 1, y) - g(x - 1, y)) * 0.5, dy = (g(x, y + 1) - g(x, y - 1)) * 0.5, nl = Math.hypot(dx, dy, 1), nx = -dx / nl, ny = -dy / nl, nz = 1 / nl;
    const ndl = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]), sh = SHD[i], ao = AO[i];
    const gloss = GLS[i], shine = 6 + gloss * gloss * 120, nh = Math.max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]), spv = Math.pow(nh, shine) * SP[i] * (0.4 + shine / 60) * sh;
    const sky = amb * (0.6 + 0.4 * nz) * ao, bounce = 0.08 * Math.max(0, -ny * 0.5 + 0.5 - nz * 0.5) * ao, mt = MT[i];
    const rim = 0.12 * Math.pow(1 - nz, 2) * Math.max(0, nx * LIGHT[0] + ny * LIGHT[1]) / (L2D || 1) * sh;
    for (let c = 0; c < 3; c++) { const al3 = A[i * 3 + c], sc3 = mix(1, al3 * 2.2 + 0.05, mt); // metals tint the highlight
      let v = al3 * (sky + ndl * kd * sh * (0.4 + 0.6 * ao) + bounce * (c === 0 ? 1.15 : c === 1 ? 1 : 0.85)) + spv * sc3 * (0.5 + 0.5 * ao) + rim * al3 + EM[i * 3 + c];
      v *= ex; v = v / (1 + v * 0.18); out[j + c] = 255 * Math.pow(clamp(v * 1.18, 0, 1), 1 / 2.2); }
    out[j + 3] = 255 * al;
  }
  // ground shadow: long soft cast + contact AO, under the object
  if (o.ground !== false) {
    const S = new Float32Array(n), ca2 = (o.contact ?? 0.55), str = o.shStr ?? 0.62;
    const ef = Math.max(4, Math.min(cw, ch) * 0.1); // fade the cast shadow out toward the cell edge, so it never ends in a straight cut
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = y * cw + x, e = Math.min(x, y, cw - 1 - x, ch - 1 - y); S[i] = Math.max(CAST[i] * str, 0) * smooth(0, ef, e); }
    const blurC = canvas(cw, ch), bg = blurC.getContext('2d'), sd = new ImageData(cw, ch), ad = new ImageData(cw, ch);
    for (let i = 0; i < n; i++) { sd.data[i * 4 + 3] = 255 * S[i]; ad.data[i * 4 + 3] = 255 * Math.min(1, AL[i] * 1.0); }
    const t1 = canvas(cw, ch), t2 = canvas(cw, ch); t1.getContext('2d').putImageData(sd, 0, 0); t2.getContext('2d').putImageData(ad, 0, 0);
    bg.filter = 'blur(' + Math.max(1, (o.shBlur ?? 0.7) * kOut).toFixed(1) + 'px)'; bg.drawImage(t1, 0, 0);
    bg.globalAlpha = ca2; bg.filter = 'blur(' + Math.max(1, (o.contactR ?? 1.6) * kOut).toFixed(1) + 'px)'; bg.drawImage(t2, 0, 0); bg.globalAlpha = 1; bg.filter = 'none';
    const sh = bg.getImageData(0, 0, cw, ch).data, shc = o.shCol || [10, 9, 8];
    for (let i = 0; i < n; i++) { const j = i * 4, a = out[j + 3] / 255, s = Math.min(0.85, sh[j + 3] / 255) * (1 - a); if (s <= 0) continue; const ta = a + s;
      for (let c = 0; c < 3; c++) out[j + c] = (out[j + c] * a + shc[c] * s) / ta; out[j + 3] = 255 * ta; }
  }
  return { rgba: out, glow };
}
/* atlas of nA angles (cell px square), cols per row; returns [sprite canvas, glow canvas] */
function atlas(m, nA, cell, kOut, cols, o = {}) {
  const rows = Math.ceil(nA / cols), A = canvas(cols * cell, rows * cell), Gc = canvas(cols * cell, rows * cell), ga = A.getContext('2d'), gg = Gc.getContext('2d');
  gg.fillStyle = '#000'; gg.fillRect(0, 0, Gc.width, Gc.height);
  for (let i = 0; i < nA; i++) { const r = renderCell(m, i / nA * TAU, cell, cell, kOut, o);
    ga.putImageData(new ImageData(r.rgba, cell, cell), (i % cols) * cell, ((i / cols) | 0) * cell); gg.putImageData(new ImageData(r.glow, cell, cell), (i % cols) * cell, ((i / cols) | 0) * cell); }
  return [A, Gc];
}
function single(m, cw, ch, kOut, o = {}) { const r = renderCell(m, o.ang || 0, cw, ch, kOut, o); const A = canvas(cw, ch), Gc = canvas(cw, ch); A.getContext('2d').putImageData(new ImageData(r.rgba, cw, ch), 0, 0); Gc.getContext('2d').putImageData(new ImageData(r.glow, cw, ch), 0, 0); return [A, Gc]; }
function hasGlow(c) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) if (d[i] > 8) return true; return false; }
function grayGlow(c, scale = 1) { if (scale === 1) return c; const o = canvas(Math.round(c.width * scale), Math.round(c.height * scale)), g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height); return o; }

/* ======================= shared look helpers ======================= */
const PAINT_COL = { olive: '#4c5240', gun: '#3a3f45', dark: '#24272b', steel: '#5d636a', concrete: '#77756e', yellow: '#d8a826', red: '#a8321e', white: '#c9c7bd', bone: '#b8ae94' };
function rect(x, y, w, h) { return g => g.rect(x, y, w, h); }
function rrect(x, y, w, h, r) { return g => g.roundRect(x, y, w, h, r); }
function circ(x, y, r) { return g => g.arc(x, y, r, 0, TAU); }
function ellp(x, y, a, b, rot = 0) { return g => g.ellipse(x, y, a, b, rot, 0, TAU); }
function poly(pts) { return g => { g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); }; }
function ngon(x, y, r, n, rot = 0, ry) { return g => { for (let k = 0; k < n; k++) { const a = rot + k / n * TAU; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * (ry || r)); } g.closePath(); }; }
function hazard(m, path, x0, y0, len, wid, ang = 0, s = 3, cols = ['#d8a826', '#1c1c1c']) { // diagonal hazard stripes clipped to path
  const g = m.a; g.save(); g.beginPath(); path(g); g.clip(); g.translate(x0, y0); g.rotate(ang);
  for (let k = -2; k < len / s + 2; k++) { g.fillStyle = cols[((k % 2) + 2) % 2]; g.beginPath(); g.moveTo(k * s, -wid); g.lineTo(k * s + s, -wid); g.lineTo(k * s + s + wid * 2, wid); g.lineTo(k * s + wid * 2, wid); g.closePath(); g.fill(); }
  g.restore(); }
function concreteTex(m, path, base, seed) { // mottled concrete on the albedo layer
  const g = m.a, rnd = rng(seed); g.save(); g.beginPath(); path(g); g.clip(); g.fillStyle = base; g.fillRect(-1e3, -1e3, 2e3, 2e3);
  const W = m.w / m.K, Hh = m.h / m.K;
  for (let k = 0; k < 900; k++) { const x = (rnd() - 0.5) * W, y = (rnd() - 0.5) * Hh, r = 0.15 + rnd() * rnd() * 3; g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,' + (0.03 + rnd() * 0.08) + ')' : 'rgba(255,250,240,' + (0.02 + rnd() * 0.06) + ')'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  g.restore(); }
function panelLines(m, pts, wid = 0.35, depth = 0.35) { m.groove(g => { for (let i = 0; i < pts.length; i += 4) { g.moveTo(pts[i], pts[i + 1]); g.lineTo(pts[i + 2], pts[i + 3]); } }, wid, depth); m.paint(g => { for (let i = 0; i < pts.length; i += 4) { g.moveTo(pts[i], pts[i + 1]); g.lineTo(pts[i + 2], pts[i + 3]); } }, 'rgba(10,10,10,.45)', { stroke: wid * 0.6 }); }
function cable(m, pts, wid = 1.6, col = '#1a1b1d', h = 1) { const p = g => { g.moveTo(pts[0], pts[1]); if (pts.length === 6) g.quadraticCurveTo(pts[2], pts[3], pts[4], pts[5]); else for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); };
  m.raise(p, h, wid / 2, { stroke: wid, base: 'top', prof: 'round', mode: 'max' }); m.paint(p, col, { stroke: wid }); m.wear(p, 0, { stroke: wid + 0.3 }); m.spec(p, 0.35, 0.6, 0, { stroke: wid }); }
function screen(m, x, y, w, h, col, glowV = 1) { // recessed screen with emissive
  m.raise(rect(x, y, w, h), 0.5, 0.3, { mode: 'sub' }); m.paint(rect(x, y, w, h), '#06090b'); m.wear(rect(x, y, w, h), 0); m.spec(rect(x, y, w, h), 0.9, 0.95, 0);
  if (col) { m.emis(rect(x + 0.4, y + 0.4, w - 0.8, h - 0.8), col); m.glow(rect(x + 0.4, y + 0.4, w - 0.8, h - 0.8), glowV); } }
function lamp(m, x, y, r, col, glowV = 1, housing = '#2a2d31') { m.part(circ(x, y, r * 1.6), { h: r * 1.1, bev: r * 0.8, col: housing, spec: 0.4, gloss: 0.6, metal: 0.6, base: 'top' }); m.dome(x, y, r, r * 0.6, { base: 'top' });
  if (col) { m.paint(circ(x, y, r), col); m.emis(circ(x, y, r), col); m.glow(circ(x, y, r * 1.05), glowV); } else m.paint(circ(x, y, r), '#3a2c24'); m.wear(circ(x, y, r), 0); m.spec(circ(x, y, r), 0.9, 0.95, 0); }
function sandbag(m, x, y, a, l = 10, w = 6, col = '#7d6c4c') { const p = ellp(x, y, l / 2, w / 2, a); m.raise(p, w * 0.55, w * 0.5, { prof: 'round', mode: 'max', noise: 0.6, nscale: 1.2 }); m.paint(p, col); m.spec(p, 0.06, 0.15, 0);
  m.paint(g => { const c = Math.cos(a), s = Math.sin(a); for (const t of [-0.32, 0.32]) { g.moveTo(x + c * l * t - s * w * 0.45, y + s * l * t + c * w * 0.45); g.lineTo(x + c * l * t + s * w * 0.45, y + s * l * t - c * w * 0.45); } }, 'rgba(40,30,16,.5)', { stroke: 0.35 }); }
function out(file, c, q = 0.88) { return { file: 'obj/' + file + '.webp', url: webp(c, q) }; }

/* ======================= objects ======================= */
const OBJ = {}; // name -> () => [entries], and the manifest
const MAN = {};

/* ---- uplink terminal: pad 100x100 units around (x,y); dish separate (32 angles) ---- */
OBJ.uplink = () => {
  const K = 9, U = 112, m = new M(U, U, K, 101), P = 38;
  const pad = rect(-P, -P, P * 2, P * 2);
  m.part(pad, { h: 1.6, bev: 1.2, col: '#74726b', spec: 0.08, gloss: 0.25, noise: 0.15 }); concreteTex(m, pad, '#6f6d66', 5);
  // slab seams + grooves
  panelLines(m, [0, -P, 0, P, -P, 0, P, 0, -P, -P / 2, -P * 0.1, -P / 2], 0.5, 0.5);
  hazard(m, rect(-P, -P, P * 2, 6), -P, -P + 3, P * 2, 3, 0, 4); hazard(m, rect(-P, -P, 6, P * 2), -P + 3, -P, P * 2, 3, Math.PI / 2, 4);
  m.raise(rect(-P, -P, P * 2, 6), 0.25, 0.3, { mode: 'add' }); m.raise(rect(-P, -P, 6, P * 2), 0.25, 0.3, { mode: 'add' });
  // anchor bolts
  for (const [bx, by] of [[-P + 10, P - 4], [P - 4, P - 4], [P - 4, -P + 10], [-P + 3, -P + 3]]) m.rivet(bx, by, 1.4, '#55585c');
  // generator box (bottom right)
  m.part(rrect(20, 16, 14, 12, 1.2), { h: 9, bev: 1.2, col: '#4a5a46', spec: 0.3, gloss: 0.55, metal: 0.3, base: 'top' });
  for (let k = 0; k < 4; k++) m.groove(g => { g.moveTo(22, 19 + k * 2.2); g.lineTo(31, 19 + k * 2.2); }, 0.7, 0.6);
  m.part(rect(29.5, 25.5, 3, 1.6), { h: 0.4, bev: 0.2, col: '#d8b030', base: 'top', mode: 'max' });
  m.rivet(21.5, 17.5, 0.5); m.rivet(32.5, 17.5, 0.5); m.rivet(21.5, 26.5, 0.5); m.rivet(32.5, 26.5, 0.5);
  // cables (bottom)
  cable(m, [-10, 16, 10, 34, 26, 22], 2.2); cable(m, [12, -8, 30, 4, 27, 18], 2.2); cable(m, [-22, 14, -30, 26, -36, 30], 1.4, '#22201c');
  // console (bottom left): a wedge-shaped desk; the screen recess is lit live by the game
  m.part(rrect(-22, 8, 22, 16, 1.5), { h: 8, bev: 1.6, col: '#3a4048', spec: 0.35, gloss: 0.55, metal: 0.5, base: 'top' });
  m.raise(rect(-22, 8, 22, 4), 2.5, 2.5, { mode: 'add', prof: 'lin' }); // sloped top lip
  m.raise(rect(-19.5, 10.5, 17, 9), 1.2, 0.4, { mode: 'sub' }); m.paint(rect(-19.5, 10.5, 17, 9), '#07090b'); m.wear(rect(-19.5, 10.5, 17, 9), 0); m.spec(rect(-19.5, 10.5, 17, 9), 0.95, 0.95, 0);
  for (let k = 0; k < 5; k++) { const p = rect(-19 + k * 3.4, 21, 2.4, 1.6); m.part(p, { h: 0.5, bev: 0.3, col: k === 2 ? '#c84030' : '#20242a', base: 'top', spec: 0.6, gloss: 0.8 }); if (k === 2) { m.emis(p, '#5a140c'); m.glow(p, 0.4); } }
  // dish mount (the dish sprite sits on it)
  m.part(circ(12, -10, 8.5), { h: 3, bev: 1.5, col: '#33373c', spec: 0.4, gloss: 0.5, metal: 0.6, base: 'top' });
  m.part(circ(12, -10, 5.5), { h: 2, bev: 1, col: '#4c5056', spec: 0.5, gloss: 0.6, metal: 0.7, base: 'top' });
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; m.rivet(12 + Math.cos(a) * 7.2, -10 + Math.sin(a) * 7.2, 0.45); }
  // equipment crate (top left) and a vent grille
  m.part(rrect(-30, -28, 16, 11, 1), { h: 6, bev: 1, col: '#4a503e', spec: 0.25, gloss: 0.5, metal: 0.3, base: 'top' });
  m.paint(rect(-30, -23.5, 16, 2), '#c49a22'); m.groove(g => { g.moveTo(-22, -28); g.lineTo(-22, -17); }, 0.5, 0.5);
  for (let k = 0; k < 6; k++) m.groove(g => { g.moveTo(-6, -30 + k * 1.6); g.lineTo(4, -30 + k * 1.6); }, 0.6, 0.5);
  // lamp housings (the blink is drawn live)
  lamp(m, P - 5, -P + 10, 2.4, null); lamp(m, -P + 10, P - 5, 2.4, null);
  m.noiseH(0.25, 0.8);
  m.weather({ wear: 0.8, dust: 0.55, grime: 0.35, rust: 0.12, scratch: 260 });
  m.bake();
  const [S] = single(m, 1008, 1008, 9, { shStr: 0.5 });
  MAN.uplink = { file: 'obj/uplink', world: 112 };
  // the dish: 40 units, 32 angles
  const d = new M(44, 44, 9, 202);
  d.part(ellp(0, 0, 15, 12), { h: 5, bev: 4, col: '#a4a8ac', spec: 0.55, gloss: 0.7, metal: 0.5, prof: 'round' });
  d.raise(ellp(1, 1, 11.5, 9.2), 3.5, 9, { mode: 'sub', prof: 'round' }); // the bowl
  d.paint(ellp(1, 1, 11.5, 9.2), '#b4b8bb');
  for (let k = 1; k <= 3; k++) d.paint(ellp(1, 1, 11.5 * k / 4, 9.2 * k / 4), 'rgba(40,44,50,.35)', { stroke: 0.3 });
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; d.paint(g => { g.moveTo(1, 1); g.lineTo(1 + Math.cos(a) * 11, 1 + Math.sin(a) * 8.8); }, 'rgba(40,44,50,.25)', { stroke: 0.25 }); }
  cable(d, [0, 0, 5, -3, 9, -6], 1.4, '#2e3136', 4); d.part(circ(9, -6, 2.2), { h: 6, bev: 1.4, col: '#2e3136', spec: 0.6, gloss: 0.7, metal: 0.8, base: 'top' });
  d.paint(circ(9, -6, 0.9), '#ff3a2a'); d.emis(circ(9, -6, 0.9), '#ff3a2a'); d.glow(circ(9, -6, 1.1), 0.8);
  for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; d.rivet(Math.cos(a) * 13.5, Math.sin(a) * 10.8, 0.4, '#9a9ea2'); }
  d.weather({ wear: 0.5, dust: 0.4, grime: 0.3, rust: 0.1, bare: '#d8d8d2', scratch: 80 });
  d.bake();
  const [DA, DG] = atlas(d, 32, 412, 9, 8, { shStr: 0.45 });
  MAN.dish = { file: 'obj/dish', cell: 412, cols: 8, world: 412 / 9 };
  return [out('uplink', S), out('dish', DA), out('dishglow', DG, 0.8)];
};

/* ---- extraction pad: hex R 96; one painted pad, lamp lenses and runway lights go in the glow mask ---- */
OBJ.pad = () => {
  const K = 8, U = 232, R = 96, m = new M(U, U, K, 303);
  const hexp = r => ngon(0, 0, r, 6, 0);
  m.part(hexp(R + 4), { h: 2.2, bev: 2, col: '#2b2b2a', spec: 0.15, gloss: 0.4, metal: 0.3 }); // steel rim
  m.part(hexp(R - 1), { h: 2.8, bev: 1.2, col: '#6c6a64', spec: 0.08, gloss: 0.25, base: 0 }); concreteTex(m, hexp(R - 1), '#686660', 31);
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, b = (k + 1) / 6 * TAU; m.paint(poly([0, 0, Math.cos(a) * R, Math.sin(a) * R, Math.cos(b) * R, Math.sin(b) * R]), k % 2 ? 'rgba(0,0,0,.07)' : 'rgba(255,250,240,.05)'); }
  const seams = []; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; seams.push(Math.cos(a) * 14, Math.sin(a) * 14, Math.cos(a) * (R - 2), Math.sin(a) * (R - 2)); }
  panelLines(m, seams, 0.7, 0.7);
  m.groove(hexp(R * 0.62), 0.7, 0.6); m.groove(hexp(R * 0.3), 0.6, 0.5);
  // engine scorch from landings
  { const g = m.a, sc = g.createRadialGradient(0, 0, 8, 0, 0, 72); sc.addColorStop(0, 'rgba(16,13,10,.6)'); sc.addColorStop(0.6, 'rgba(20,16,12,.3)'); sc.addColorStop(1, 'rgba(16,13,10,0)'); g.save(); g.beginPath(); hexp(R - 1)(g); g.clip(); g.fillStyle = sc; g.fillRect(-80, -80, 160, 160); g.restore(); }
  // yellow painted ring and H (worn paint)
  m.paint(circ(0, 0, 40), '#d4a52a', { stroke: 4.2 }); m.paint(circ(0, 0, 33.5), 'rgba(212,165,42,.55)', { stroke: 1 });
  m.paint(g => { g.rect(-17, -20, 7, 40); g.rect(10, -20, 7, 40); g.rect(-10, -3.5, 20, 7); }, '#d4a52a');
  // hazard dashed rim
  { const g = m.a; g.save(); g.beginPath(); hexp(R + 3.5)(g); hexp(R - 5)(g); g.clip('evenodd'); g.lineWidth = 8.5; g.lineCap = 'butt'; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, b = (k + 1) / 6 * TAU, x0 = Math.cos(a) * (R - 0.8), y0 = Math.sin(a) * (R - 0.8), x1 = Math.cos(b) * (R - 0.8), y1 = Math.sin(b) * (R - 0.8), L = Math.hypot(x1 - x0, y1 - y0), n = Math.round(L / 10);
    for (let i = 0; i < n; i++) { g.strokeStyle = i % 2 ? '#1a1a1a' : '#d6a628'; g.beginPath(); g.moveTo(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n); g.lineTo(x0 + (x1 - x0) * (i + 1) / n, y0 + (y1 - y0) * (i + 1) / n); g.stroke(); } } g.restore(); }
  m.raise(g => { hexp(R + 3.5)(g); hexp(R - 5)(g); }, 0.5, 0.4, { rule: 'evenodd', mode: 'add' });
  // runway lights round the inner ring (glow) and tie-down rings
  for (let k = 0; k < 12; k++) { const a = k / 12 * TAU + 0.26, x = Math.cos(a) * 46, y = Math.sin(a) * 46; m.part(circ(x, y, 1.6), { h: 0.8, bev: 0.6, col: '#2a2a2a', base: 'top', spec: 0.4, gloss: 0.6, metal: 0.6 }); m.paint(circ(x, y, 0.9), '#e8dcb0'); m.wear(circ(x, y, 1.6), 0); m.glow(circ(x, y, 1.1), 1); }
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + TAU / 12, x = Math.cos(a) * 70, y = Math.sin(a) * 70; m.ridge(circ(x, y, 2.2), 0.7, 0.7); m.paint(circ(x, y, 2.2), '#4a4a48', { stroke: 0.7 }); }
  // floodlight housings: a = (k|0)/6 turn for k = 0, 1.5, 3, 4.5
  for (const k of [0, 1, 3, 4]) { const a = k / 6 * TAU, fx = Math.cos(a) * (R - 8), fy = Math.sin(a) * (R - 8);
    m.part(rrect(fx - 5.5, fy - 5.5, 11, 11, 1.5), { h: 4.5, bev: 1.2, col: '#33373c', spec: 0.4, gloss: 0.6, metal: 0.7, base: 'top' });
    m.part(circ(fx, fy, 3.6), { h: 1, bev: 0.6, col: '#141516', base: 'top', spec: 0.9, gloss: 0.95, wear: 0 }); m.paint(circ(fx, fy, 2.6), '#d8d0b0'); m.glow(circ(fx, fy, 3), 1);
    for (const [dx, dy] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) m.rivet(fx + dx, fy + dy, 0.5); }
  m.noiseH(0.3, 1.5);
  m.weather({ wear: 0.7, dust: 0.6, grime: 0.4, rust: 0.12, scratch: 700 });
  m.bake(); const [S, Gl] = single(m, 1856, 1856, 8, { shStr: 0.45, aoR: [0.5, 1.5, 4] });
  MAN.pad = { file: 'obj/pad', world: 232 };
  // extraction console (22 x 18 at e.term)
  const t = new M(34, 30, 9, 304);
  t.part(rrect(-11, -9, 22, 18, 1.5), { h: 9, bev: 1.4, col: '#2f343a', spec: 0.4, gloss: 0.55, metal: 0.6 });
  t.raise(rect(-11, -9, 22, 5), 2, 3, { mode: 'add', prof: 'lin' });
  t.raise(rect(-9, -7, 18, 10), 1, 0.3, { mode: 'sub' }); t.paint(rect(-9, -7, 18, 10), '#07090b'); t.wear(rect(-9, -7, 18, 10), 0); t.spec(rect(-9, -7, 18, 10), 0.95, 0.95, 0);
  hazard(t, rect(-11, 5, 22, 4), -11, 7, 22, 2, 0, 2.5); for (const [x, y] of [[-9.5, -7.8], [9.5, -7.8], [-9.5, 7.8], [9.5, 7.8]]) t.rivet(x, y, 0.45);
  cable(t, [6, 9, 9, 13, 14, 14], 1.4);
  t.weather({ wear: 0.8, dust: 0.5, grime: 0.3, rust: 0.12, scratch: 60 }); t.bake();
  const [T] = single(t, 306, 270, 9, { shStr: 0.5 });
  MAN.padterm = { file: 'obj/padterm', w: 34, h: 30 };
  return [out('pad', S), out('padglow', Gl, 0.8), out('padterm', T)];
};

/* ---- the Heron dropship: nose +x; body, ramp, ground shadow silhouette, glow ---- */
OBJ.heron = () => {
  const K = 8, m = new M(176, 140, K, 404); // x -88..88 (origin = ship centre)
  const hull = poly([80, 0, 66, -13, 50, -22, -40, -24, -64, -20, -70, -10, -70, 10, -64, 20, -40, 24, 50, 22, 66, 13]);
  // wings + nacelles first
  for (const sd of [-1, 1]) {
    m.part(poly([-34, sd * 18, 8, sd * 58, 26, sd * 60, 28, sd * 52, 20, sd * 18]), { h: 6, bev: 2.5, col: '#3a4048', spec: 0.35, gloss: 0.55, metal: 0.6, prof: 'round' });
    panelLines(m, [-10, sd * 30, 18, sd * 28, 0, sd * 44, 22, sd * 44], 0.4, 0.4);
    m.paint(poly([14, sd * 50, 24, sd * 51, 23, sd * 56, 12, sd * 55]), '#c8a024');
    m.part(rrect(8, sd * 48 - 8, 34, 16, 7), { h: 13, bev: 6, col: '#2e3338', spec: 0.5, gloss: 0.65, metal: 0.8, base: 'top' }); // nacelle
    { const g = m.a, gr = g.createLinearGradient(10, 0, -16, 0); gr.addColorStop(0, 'rgba(14,10,8,.7)'); gr.addColorStop(1, 'rgba(14,10,8,0)'); g.save(); g.beginPath(); poly([-34, sd * 18, 8, sd * 58, 26, sd * 60, 28, sd * 52, 20, sd * 18])(g); g.clip(); g.fillStyle = gr; g.beginPath(); g.ellipse(-2, sd * 48, 14, 6, 0, 0, TAU); g.fill(); g.restore(); }
    m.raise(circ(10, sd * 48, 5.5), 6, 3, { mode: 'sub' }); m.paint(circ(10, sd * 48, 5.5), '#120c08'); m.wear(circ(10, sd * 48, 6), 0); // exhaust
    m.paint(circ(10, sd * 48, 3.2), '#2a1608'); m.emis(circ(10, sd * 48, 2.4), 'rgba(255,120,40,.55)'); m.glow(circ(10, sd * 48, 4.6), 1);
    for (let i = 0; i < 5; i++) m.groove(g => { g.moveTo(22 + i * 3.4, sd * 48 - 6); g.lineTo(22 + i * 3.4, sd * 48 + 6); }, 0.6, 0.6);
    lamp(m, 26, sd * 59, 1, sd < 0 ? '#ff3a2a' : '#5aff7a', 1, '#222');
  }
  m.part(hull, { h: 20, bev: 9, col: '#47505a', spec: 0.4, gloss: 0.6, metal: 0.6, prof: 'round', base: 0 });
  m.raise(poly([70, 0, 56, -10, -60, -9, -66, 0, -60, 9, 56, 10]), 3, 6, { mode: 'add', prof: 'round' }); // dorsal spine
  panelLines(m, [-50, -22.5, -50, 22.5, -20, -23, -20, 23, 20, -22, 20, 22, -60, 0, 40, 0, -40, -12, 10, -12, -40, 12, 10, 12], 0.45, 0.6);
  { const hc = g => { hull(g); }; const g = m.a; g.save(); g.beginPath(); hull(g); g.clip(); // panel tone variation, soot and streaks, clipped to the hull
    const rr = rng(4041); for (let k = 0; k < 26; k++) { const x = -64 + rr() * 120, y = -22 + rr() * 44, w = 8 + rr() * 22, h = 5 + rr() * 9; g.fillStyle = rr() < 0.5 ? 'rgba(255,255,255,' + (0.03 + rr() * 0.05) + ')' : 'rgba(0,0,0,' + (0.05 + rr() * 0.08) + ')'; g.fillRect(x, y, w, h); }
    for (let k = 0; k < 40; k++) { const y = -22 + rr() * 44, x = -66 + rr() * 110, l = 6 + rr() * 26; const gr = g.createLinearGradient(x, 0, x - l, 0); gr.addColorStop(0, 'rgba(20,16,12,' + (0.12 + rr() * 0.2) + ')'); gr.addColorStop(1, 'rgba(20,16,12,0)'); g.fillStyle = gr; g.fillRect(x - l, y, l, 0.5 + rr() * 1.2); }
    const sg = g.createRadialGradient(-70, 0, 2, -70, 0, 26); sg.addColorStop(0, 'rgba(10,8,6,.55)'); sg.addColorStop(1, 'rgba(10,8,6,0)'); g.fillStyle = sg; g.fillRect(-72, -24, 30, 48); g.restore(); }
  m.paint(rect(-22, -24, 6, 48), '#d0a428'); m.paint(rect(-14, -24, 2, 48), '#d0a428');
  hazard(m, rect(-70, -20, 6, 40), -70, -20, 40, 6, Math.PI / 2, 3);
  // cockpit canopy (glossy glass)
  const can = poly([74, 0, 60, -11, 44, -11, 40, 0, 44, 11, 60, 11]);
  m.part(can, { h: 3, bev: 5, col: '#0f1e2a', base: 'top', spec: 1, gloss: 1, metal: 0, wear: 0, prof: 'round' });
  m.paint(g => { g.moveTo(48, 0); g.lineTo(72, 0); }, '#1a2c3a', { stroke: 0.8 });
  m.emis(poly([58, -8, 66, -5, 64, -3, 56, -6]), 'rgba(80,150,190,.5)');
  // dorsal details: turret blister, vents, antennae, hatches
  m.part(circ(28, 0, 7), { h: 3, bev: 3, col: '#2a2f35', base: 'top', spec: 0.6, gloss: 0.7, metal: 0.8 });
  m.part(rect(28, -1.2, 16, 2.4), { h: 2.5, bev: 1, col: '#1a1c1e', base: 'top', spec: 0.5, gloss: 0.6, metal: 0.9 });
  for (let i = 0; i < 6; i++) m.groove(g => { g.moveTo(-44 + i * 3, -8); g.lineTo(-44 + i * 3, 8); }, 0.7, 0.8);
  m.part(rrect(-8, -17, 14, 8, 1), { h: 1.2, bev: 0.6, col: '#3c444c', base: 'top', spec: 0.4, gloss: 0.6, metal: 0.6 });
  m.part(rrect(-8, 9, 14, 8, 1), { h: 1.2, bev: 0.6, col: '#3c444c', base: 'top', spec: 0.4, gloss: 0.6, metal: 0.6 });
  for (let x = -62; x < 56; x += 6) { m.rivet(x, -21.5 + Math.max(0, x - 40) * 0.25, 0.35, '#70767c'); m.rivet(x, 21.5 - Math.max(0, x - 40) * 0.25, 0.35, '#70767c'); }
  m.paint(g => { g.font = 'bold 7px sans-serif'; g.textAlign = 'center'; g.fillText('H-7', 2, 3); }, 'rgba(210,205,190,.55)');
  lamp(m, -66, -15, 1, '#ff3a2a', 1, '#222'); lamp(m, -66, 15, 1, '#5aff7a', 1, '#222');
  m.noiseH(0.2, 1);
  m.weather({ wear: 0.75, dust: 0.35, grime: 0.45, rust: 0.08, scratch: 600 });
  m.bake();
  const [S, Gl] = single(m, 1408, 1120, 8, { ground: false });
  // shadow silhouette (blurred black), drawn on the ground by the game
  const sh = canvas(264, 210), sg = sh.getContext('2d'); sg.filter = 'blur(3px)'; sg.drawImage(S, 0, 0, 264, 210); sg.filter = 'none'; sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#000'; sg.fillRect(0, 0, 264, 210);
  // the ramp (34 x 26 units, hinge at +x)
  const r = new M(36, 28, 8, 405);
  r.part(rect(-17, -13, 34, 26), { h: 2, bev: 0.8, col: '#5c636b', spec: 0.4, gloss: 0.5, metal: 0.7 });
  for (let i = 0; i < 9; i++) r.ridge(g => { g.moveTo(-15 + i * 3.6, -11); g.lineTo(-15 + i * 3.6, 11); }, 0.8, 0.5);
  for (let k = 0; k < 3; k++) { r.paint(rect(-13 + k * 10, -2, 5, 4), '#e0b028'); }
  hazard(r, rect(-17, -13, 34, 3), -17, -11.5, 34, 1.5, 0, 2.5); hazard(r, rect(-17, 10, 34, 3), -17, 11.5, 34, 1.5, 0, 2.5);
  r.weather({ wear: 0.9, dust: 0.5, grime: 0.4, rust: 0.15, scratch: 120 }); r.bake();
  const [Rp] = single(r, 288, 224, 8, { ground: false });
  MAN.heron = { file: 'obj/heron', w: 176, h: 140, ramp: [36, 28] };
  return [out('heron', S), out('heronglow', Gl, 0.8), out('heronsh', sh, 0.8), out('heronramp', Rp)];
};

/* ---- Warden relay (generator) + turbine + Warden core ---- */
OBJ.relay = () => {
  const K = 9, m = new M(104, 96, K, 505);
  const oct = ngon(0, 0, 34, 8, Math.PI / 8, 28);
  m.part(ngon(0, 0, 38, 8, Math.PI / 8, 32), { h: 2, bev: 2, col: '#3c3a34', spec: 0.1, gloss: 0.3, noise: 0.5 }); // plinth
  m.part(oct, { h: 9, bev: 3, col: '#5a5246', spec: 0.25, gloss: 0.45, metal: 0.3, base: 'top' });
  // alien glyph channels (glow when active)
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.4, p = g => { g.moveTo(Math.cos(a) * 22, Math.sin(a) * 18); g.lineTo(Math.cos(a) * 25, Math.sin(a) * 20.5); g.lineTo(Math.cos(a + 0.12) * 27, Math.sin(a + 0.12) * 22.5); g.lineTo(Math.cos(a) * 29, Math.sin(a) * 24); };
    m.groove(p, 1.4, 0.8); m.paint(p, '#1a3640', { stroke: 1 }); m.wear(p, 0, { stroke: 1.5 }); m.glow(p, 1, { stroke: 1.3 }); m.emis(p, 'rgba(60,170,220,.18)', { stroke: 0.5 }); }
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + Math.PI / 8; m.rivet(Math.cos(a) * 31, Math.sin(a) * 25.5, 0.9, '#7a7262'); }
  // turbine well (blades drawn live) at (0,-4)
  m.part(circ(0, -4, 17.5), { h: 4, bev: 2, col: '#6a6252', spec: 0.35, gloss: 0.5, metal: 0.5, base: 'top' });
  m.raise(circ(0, -4, 14.5), 7, 1.2, { mode: 'sub' }); m.paint(circ(0, -4, 14.5), '#121416'); m.wear(circ(0, -4, 14.5), 0);
  m.emis(circ(0, -4, 6), 'rgba(40,120,170,.12)'); m.glow(circ(0, -4, 12), 0.6);
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU; m.rivet(Math.cos(a) * 16, -4 + Math.sin(a) * 16, 0.45); }
  // three sockets
  for (let k = 0; k < 3; k++) { const sx = -20 + k * 20, sy = 18; m.part(rrect(sx - 6.5, sy - 5.5, 13, 11, 1.5), { h: 2, bev: 1, col: '#3e4044', spec: 0.4, gloss: 0.6, metal: 0.7, base: 'top' }); m.raise(rect(sx - 5, sy - 4, 10, 8), 2.5, 0.5, { mode: 'sub' }); m.paint(rect(sx - 5, sy - 4, 10, 8), '#0e1113'); m.wear(rect(sx - 5, sy - 4, 10, 8), 0); }
  m.noiseH(0.3, 1.2);
  m.weather({ wear: 0.6, dust: 0.6, grime: 0.45, rust: 0.2, bare: '#9a927e', scratch: 200, rustCol: '#5a3a20' });
  m.bake(); const [S, Gl] = single(m, 936, 864, 9, { shStr: 0.55 });
  // turbine (3 blades, 30 units)
  const t = new M(32, 32, 9, 506);
  t.part(circ(0, 0, 4), { h: 6, bev: 2, col: '#7a838c', spec: 0.6, gloss: 0.7, metal: 0.9 });
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU, c = Math.cos(a), s = Math.sin(a), P = (x, y) => [x * c - y * s, x * s + y * c];
    const pts = [...P(2, -2.2), ...P(13.5, -3.5), ...P(14, 1), ...P(3, 2.4)]; t.part(poly(pts), { h: 3.5, bev: 1.6, col: '#6c757e', spec: 0.6, gloss: 0.7, metal: 0.9, base: 2 }); }
  t.weather({ wear: 0.5, dust: 0.2, grime: 0.3, rust: 0.05, scratch: 40 }); t.bake(); const [T] = single(t, 288, 288, 9, { ground: false });
  // Warden core: 14 x 20 canister
  const c = new M(20, 26, 12, 507);
  c.part(rrect(-6, -9, 12, 18, 1.5), { h: 6, bev: 2.2, col: '#1c2228', spec: 0.5, gloss: 0.7, metal: 0.7 });
  c.part(rrect(-4, -6, 8, 12, 1.2), { h: 1, bev: 1, col: '#5affc8', base: 'top', spec: 1, gloss: 1, wear: 0 }); c.emis(rrect(-3.6, -5.6, 7.2, 11.2, 1), '#2ec8a0'); c.glow(rrect(-4, -6, 8, 12, 1.2), 1);
  for (const y of [-10, 7]) c.part(rrect(-7, y, 14, 3, 0.8), { h: 7.5, bev: 1, col: '#b8bcc0', spec: 0.6, gloss: 0.7, metal: 0.9 });
  for (const y of [-6, -2, 2]) c.paint(rect(-4, y + 1.6, 8, 0.4), 'rgba(10,40,30,.6)');
  c.weather({ wear: 0.6, dust: 0.3, grime: 0.3, rust: 0.05, scratch: 30 }); c.bake(); const [C, CG] = single(c, 240, 312, 12, { shStr: 0.5 });
  MAN.relay = { file: 'obj/relay', w: 104, h: 96 };
  return [out('relay', S), out('relayglow', Gl, 0.8), out('turbine', T), out('core', C), out('coreglow', CG, 0.8)];
};

/* ---- organic (Chorus) objects: Belfry spire, spore tower, brood heart, brood farm eggs, bait crate ---- */
function chitinSeg(m, x, y, rx, ry, z, h, cA, cB, o = {}) { // a domed chitin ring segment with a shaded rim and grain
  const p = ellp(x, y, rx, ry);
  m.raise(p, h, Math.min(rx, ry) * 0.9, { prof: 'round', base: z, noise: o.noise ?? 0.8, nscale: o.ns ?? 1.6 });
  const g = m.a, gr = g.createRadialGradient(x - rx * 0.3, y - ry * 0.35, rx * 0.1, x, y, rx * 1.05); gr.addColorStop(0, cA); gr.addColorStop(0.75, cB); gr.addColorStop(1, o.edge || '#1e1008');
  g.fillStyle = gr; g.beginPath(); p(g); g.fill(); m.spec(p, o.spec ?? 0.45, o.gloss ?? 0.65, 0); m.wear(p, 0.25);
  if (o.ridges) for (let k = 0; k < o.ridges; k++) { const a = k / o.ridges * TAU + (o.rot || 0); m.ridge(g2 => { g2.moveTo(x + Math.cos(a) * rx * 0.35, y + Math.sin(a) * ry * 0.35); g2.lineTo(x + Math.cos(a) * rx * 0.92, y + Math.sin(a) * ry * 0.92); }, Math.max(0.6, rx * 0.08), rx * 0.06); }
}
function mound(m, x, y, rx, ry, h, seed, cols = ['#4a3424', '#2a1c12']) {
  const p = g => { for (let k = 0; k <= 40; k++) { const a = k / 40 * TAU, n = 0.86 + 0.18 * vnoise(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, 1 << 20, seed); g.lineTo(x + Math.cos(a) * rx * n, y + Math.sin(a) * ry * n); } g.closePath(); };
  m.raise(p, h, Math.min(rx, ry) * 0.7, { prof: 'smooth', noise: h * 0.5, nscale: 3 });
  const g = m.a, gr = g.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry)); gr.addColorStop(0, cols[0]); gr.addColorStop(1, cols[1]); g.fillStyle = gr; g.beginPath(); p(g); g.fill(); m.spec(p, 0.12, 0.3, 0);
  const rnd = rng(seed); for (let k = 0; k < 60; k++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * 0.9, px = x + Math.cos(a) * rx * d, py = y + Math.sin(a) * ry * d, r = 0.6 + rnd() * 2; m.dome(px, py, r, r * 0.6, { mode: 'add' }); m.paint(circ(px, py, r), rnd() < 0.5 ? 'rgba(90,64,40,.6)' : 'rgba(20,12,8,.5)'); }
}
OBJ.bug = () => {
  const res = [];
  // Belfry spire (origin = ro.x, ro.y): drawn rising up the screen like the procedural one
  for (const dead of [0, 1]) {
    const K = 5, m = new M(180, 240, K, 600 + dead); // y -150..90
    m.oy = Math.round(150 * K); m.a.setTransform(K, 0, 0, K, m.ox, m.oy); for (const k of ['s', 'e', 'g', 'sc', 'wm']) m[k].setTransform(K, 0, 0, K, m.ox, m.oy);
    mound(m, 0, 0, 62, 56, 6, 611, ['#4a3222', '#24170e']);
    if (!dead) {
      const H = 95, N = 9;
      for (let k = 0; k < N; k++) { const f = k / (N - 1), y = -f * H, x = f * H * 0.06 + Math.sin(f * 5) * 3, r = 26 * (1 - f * 0.72);
        chitinSeg(m, x, y, r, r * 0.82, 4 + f * 70, r * 0.55, k % 2 ? '#a07048' : '#b88458', k % 2 ? '#6a4026' : '#7a4c2c', { ridges: 10, rot: k });
        if (k % 2 === 0 && k > 0 && k < N - 1) for (const sd of [-1, 1]) { const p = g => { g.moveTo(x + sd * r * 0.8, y); g.lineTo(x + sd * (r + 9), y - 7); }; m.raise(p, 3, 1.2, { stroke: 2.4, base: 4 + f * 70, prof: 'round' }); m.paint(p, '#d8b484', { stroke: 2.4 }); m.spec(p, 0.6, 0.7, 0, { stroke: 2.4 }); }
        if (k === 3 || k === 5) { const p = ellp(x - r * 0.3, y + r * 0.1, r * 0.28, r * 0.2); m.raise(p, 2, 1, { mode: 'sub' }); m.paint(p, '#ff9a5a'); m.emis(p, 'rgba(255,130,70,.8)'); m.glow(p, 1); m.wear(p, 0); }
      }
      const cx = H * 0.06 + 4, cy = -H; // crown bell + glowing throat
      const bell = g => { for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; g.lineTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 12); g.lineTo(cx + Math.cos(a + 0.45) * 9, cy + Math.sin(a + 0.45) * 7); } g.closePath(); };
      m.raise(bell, 5, 3, { base: 76, prof: 'round' }); m.paint(bell, '#5a3420'); m.spec(bell, 0.4, 0.6, 0);
      const th = ellp(cx, cy, 7.5, 5.5); m.raise(th, 4, 3, { mode: 'sub', prof: 'round' }); m.paint(th, '#ffb070'); m.emis(th, 'rgba(255,150,90,.9)'); m.glow(ellp(cx, cy, 9, 7), 1); m.wear(th, 0);
    } else { // a broken stump
      const p = poly([-22, 6, -14, -22, -4, -12, 6, -28, 20, 6, 8, 14, -10, 14]);
      m.raise(p, 16, 8, { prof: 'round', noise: 4, nscale: 2 }); m.paint(p, '#3a2618'); m.spec(p, 0.2, 0.4, 0);
      for (let k = 0; k < 7; k++) { const a = k * 0.9, r = 26 + (k % 3) * 9; chitinSeg(m, Math.cos(a) * r, Math.sin(a) * r * 0.8, 6 + (k % 3), 4, 0, 2, '#7a4c2c', '#3a2214', { noise: 1 }); }
    }
    m.weather({ wear: 0.2, dust: 0.6, grime: 0.4, rust: 0, dustCol: '#3a2a1c' }); m.bake();
    const cw = 900, ch = 1200, [S, Gl] = single(m, cw, ch, K, { py: 30, shStr: 0.55 }); // origin at (cw/2, ch/2 + 30 units)
    res.push(out(dead ? 'roostdead' : 'roost', S)); if (!dead) res.push(out('roostglow', Gl, 0.8));
  }
  MAN.roost = { w: 180, h: 240, oy: 120 + 30 };
  // spore tower (origin t.x, t.y)
  for (const dead of [0, 1]) {
    const K = 6, m = new M(130, 150, K, 620 + dead);
    m.oy = Math.round(90 * K); for (const k of ['a', 's', 'e', 'g', 'sc', 'wm']) m[k].setTransform(K, 0, 0, K, m.ox, m.oy);
    mound(m, 0, 0, 50, 46, 6, 621, ['#4a3222', '#24170e']);
    if (!dead) {
      for (let k = 0; k < 6; k++) { const r = 24 - k * 3, x = k * 2, y = -k * 7; chitinSeg(m, x, y, r, r, 4 + k * 8, r * 0.5, k % 2 ? '#8a5428' : '#a8682e', k % 2 ? '#5a3418' : '#6a4020', { ridges: 8, rot: k * 0.7 }); }
      const b = circ(12, -44, 10); m.raise(b, 9, 8, { base: 50, prof: 'round' }); { const g = m.a, gr = g.createRadialGradient(9, -47, 1, 12, -44, 10); gr.addColorStop(0, '#fff0c0'); gr.addColorStop(0.5, '#ffa040'); gr.addColorStop(1, '#a04010'); g.fillStyle = gr; g.beginPath(); b(g); g.fill(); }
      m.emis(b, 'rgba(255,140,40,.8)'); m.glow(circ(12, -44, 11), 1); m.spec(b, 0.8, 0.9, 0); m.wear(b, 0);
      for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; const p = circ(12 + Math.cos(a) * 6, -44 + Math.sin(a) * 6, 1.6); m.raise(p, 1.4, 1, { mode: 'add' }); m.paint(p, '#ffd890'); }
    } else { const p = circ(0, 0, 22); m.raise(p, 5, 4, { mode: 'sub', prof: 'smooth' }); m.paint(p, '#140a04'); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; chitinSeg(m, Math.cos(a) * 26, Math.sin(a) * 24, 5, 3.5, 2, 2.5, '#5a3418', '#2a160a', { noise: 1 }); } }
    m.weather({ wear: 0.2, dust: 0.6, grime: 0.4, rust: 0, dustCol: '#3a2a1c' }); m.bake();
    const [S, Gl] = single(m, 780, 900, K, { py: 15, shStr: 0.55 });
    res.push(out(dead ? 'towerdead' : 'tower', S)); if (!dead) res.push(out('towerglow', Gl, 0.8));
  }
  MAN.tower = { w: 130, h: 150, oy: 75 + 15 };
  // brood heart: base (mound + roots), the beating body (scaled live), and the dead husk. r = 46
  { const K = 5, R = 46, m = new M(220, 210, K, 640);
    mound(m, 0, 4, 90, 82, 7, 641, ['#4a2a2a', '#22120e']);
    for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, r1 = R * 0.8, r2 = R + 34 + (k % 3) * 12, p = g => { g.moveTo(Math.cos(a) * r1, Math.sin(a) * r1); g.quadraticCurveTo(Math.cos(a + 0.3) * (r1 + r2) / 2, Math.sin(a + 0.3) * (r1 + r2) / 2, Math.cos(a + 0.15) * r2, Math.sin(a + 0.15) * r2); };
      m.raise(p, 3.5, 2.2, { stroke: 5, base: 'top', prof: 'round', noise: 1.5, nscale: 1.5 }); m.paint(p, '#4a1622', { stroke: 5 }); m.paint(p, 'rgba(255,120,120,.25)', { stroke: 1.2 }); m.spec(p, 0.6, 0.75, 0, { stroke: 5 }); m.wear(p, 0, { stroke: 5 }); }
    m.weather({ wear: 0, dust: 0.5, grime: 0.3, rust: 0, dustCol: '#3a2a1c' }); m.bake(); const [S] = single(m, 1100, 1050, K, { shStr: 0.5 }); res.push(out('heartbase', S)); }
  { const K = 6, R = 46, m = new M(120, 110, K, 650);
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, lx = Math.cos(a) * R * 0.5, ly = Math.sin(a) * R * 0.42, lr = R * 0.6; const p = ellp(lx, ly, lr, lr * 0.85, a);
      m.raise(p, 16, lr * 0.9, { prof: 'round', noise: 2, nscale: 4 }); const g = m.a, gr = g.createRadialGradient(lx - lr * 0.4, ly - lr * 0.4, lr * 0.1, lx, ly, lr); gr.addColorStop(0, '#b0485a'); gr.addColorStop(0.6, '#6e2034'); gr.addColorStop(1, '#2a0a14'); g.fillStyle = gr; g.beginPath(); p(g); g.fill(); }
    const core = circ(0, 0, R * 0.7); m.raise(core, 24, R * 0.6, { prof: 'round', noise: 2, nscale: 3 }); { const g = m.a, gr = g.createRadialGradient(-10, -12, 4, 0, 0, R * 0.7); gr.addColorStop(0, '#d8687a'); gr.addColorStop(0.7, '#7a2438'); gr.addColorStop(1, '#3a0e1c'); g.fillStyle = gr; g.beginPath(); core(g); g.fill(); }
    m.spec(g => g.rect(-60, -60, 120, 120), 0.75, 0.8, 0); m.wear(g => g.rect(-60, -60, 120, 120), 0);
    const rnd = rng(651); for (let k = 0; k < 90; k++) { const a = rnd() * TAU, d = rnd() * R * 0.9; let x = Math.cos(a) * d, y = Math.sin(a) * d * 0.9; const p = g => { g.moveTo(x, y); for (let i = 0; i < 4; i++) { x += (rnd() - 0.5) * 7; y += (rnd() - 0.5) * 7; g.lineTo(x, y); } }; m.paint(p, 'rgba(40,6,16,.35)', { stroke: 0.4 + rnd() * 0.6 }); m.groove(p, 0.8, 0.4); }
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + 0.6, p = g => { g.moveTo(Math.cos(a) * 6, Math.sin(a) * 6); g.quadraticCurveTo(Math.cos(a + 0.4) * R * 0.5, Math.sin(a + 0.4) * R * 0.5, Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.8); };
      m.groove(p, 2.4, 1.2); m.paint(p, '#a8483a', { stroke: 1.6 }); m.emis(p, 'rgba(255,120,80,.35)', { stroke: 1 }); m.glow(p, 1, { stroke: 2.4 }); }
    const ey = circ(-3, -4, 6); m.paint(ey, '#ffd0a0'); m.emis(ey, 'rgba(255,200,150,.8)'); m.glow(circ(-3, -4, 8), 1);
    m.bake(); const [S, Gl] = single(m, 720, 660, K, { ground: false, amb: 0.4 }); res.push(out('heart', S), out('heartglow', Gl, 0.8)); }
  { const K = 5, m = new M(110, 100, K, 660);
    const p = g => { for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, r = (k % 2 ? 22 : 36); g.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.8); } g.closePath(); };
    m.raise(p, 8, 8, { prof: 'round', noise: 4, nscale: 3 }); m.paint(p, '#2a1018'); m.raise(circ(0, 0, 14), 6, 6, { mode: 'sub' }); m.paint(circ(0, 0, 14), '#120608'); m.spec(p, 0.4, 0.6, 0);
    m.weather({ wear: 0, dust: 0.5, grime: 0.3, rust: 0, dustCol: '#2a1a12' }); m.bake(); const [S] = single(m, 550, 500, K, { shStr: 0.5 }); res.push(out('heartdead', S)); }
  MAN.heart = { base: [220, 210], body: [120, 110], dead: [110, 100] };
  // egg (r 1 = 12 units; ellipse r x 1.2r) and burst egg
  for (const dead of [0, 1]) { const K = 10, m = new M(34, 38, K, 670 + dead);
    if (!dead) { const p = ellp(0, 0, 12, 14.4); m.raise(p, 10, 11, { prof: 'round', noise: 0.8, nscale: 2 }); { const g = m.a, gr = g.createRadialGradient(-3, -4, 1, 0, 0, 14); gr.addColorStop(0, '#ece6c0'); gr.addColorStop(0.7, '#c8bc88'); gr.addColorStop(1, '#6a6030'); g.fillStyle = gr; g.beginPath(); p(g); g.fill(); }
      const rnd = rng(672); for (let k = 0; k < 14; k++) { let x = (rnd() - 0.5) * 14, y = (rnd() - 0.5) * 18; const q = g => { g.moveTo(x, y); for (let i = 0; i < 5; i++) { x += (rnd() - 0.5) * 5; y += (rnd() - 0.5) * 5; g.lineTo(x, y); } }; m.paint(q, 'rgba(110,120,50,.45)', { stroke: 0.3 + rnd() * 0.3 }); m.ridge(q, 0.6, 0.25); }
      const c = ellp(0, 0, 5.4, 8.6); m.emis(c, 'rgba(150,220,70,.35)'); m.glow(c, 0.8); m.spec(p, 0.55, 0.75, 0); m.wear(p, 0);
    } else { const rnd = rng(673); for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + rnd() * 0.3, x = Math.cos(a) * 8, y = Math.sin(a) * 9, p = poly([x, y, x + Math.cos(a + 1) * 5, y + Math.sin(a + 1) * 5, x + Math.cos(a) * 6, y + Math.sin(a) * 7]); m.raise(p, 2, 1.5, { prof: 'round' }); m.paint(p, '#b8ae80'); }
      const sp = ellp(0, 0, 9, 10); m.raise(sp, 0.5, 2, { mode: 'max' }); m.paint(sp, 'rgba(80,96,36,.75)'); m.spec(sp, 0.8, 0.9, 0); m.wear(sp, 0); }
    m.weather({ wear: 0, dust: 0.3, grime: 0.2, rust: 0 }); m.bake(); const [S, Gl] = single(m, 340, 380, K, { shStr: 0.5 }); res.push(out(dead ? 'eggdead' : 'egg2', S)); if (!dead) res.push(out('egg2glow', Gl, 0.8)); }
  // Tollmen bait crate (26 x 18) with its toll seal
  { const K = 10, m = new M(40, 32, K, 680);
    m.part(rrect(-13, -9, 26, 18, 1), { h: 9, bev: 1.2, col: '#5a4a32', spec: 0.15, gloss: 0.35 });
    for (let k = -1; k <= 1; k++) m.groove(g => { g.moveTo(-13, k * 5.6); g.lineTo(13, k * 5.6); }, 0.5, 0.6);
    for (const x of [-12, 11]) m.part(rect(x, -9, 1.4, 18), { h: 0.6, bev: 0.3, col: '#3a3a36', spec: 0.5, gloss: 0.6, metal: 0.8, base: 'top' });
    m.ridge(circ(0, 0, 5), 1.2, 0.8); m.paint(circ(0, 0, 5), '#d8a838', { stroke: 1.2 }); m.spec(circ(0, 0, 5.6), 0.8, 0.8, 1); m.paint(ngon(0, 0, 2.4, 3, -Math.PI / 2), '#d8a838');
    m.weather({ wear: 0.6, dust: 0.5, grime: 0.4, rust: 0.2, scratch: 50 }); m.bake(); const [S] = single(m, 400, 320, K, { shStr: 0.5 }); res.push(out('baitcrate', S)); }
  return res;
};

/* ---- small objective props: listening post, black box, Sunder charge, artillery shell (32 angles) ---- */
OBJ.small = () => {
  const res = [];
  { const K = 10, m = new M(30, 20, K, 700); // listening post case 22 x 12
    m.part(rrect(-11, -6, 22, 12, 1.5), { h: 6, bev: 1.5, col: '#2c3238', spec: 0.45, gloss: 0.6, metal: 0.5 });
    m.paint(rect(-11, -1, 22, 2), '#7fb8e0'); m.groove(g => { g.moveTo(-11, -1.2); g.lineTo(11, -1.2); g.moveTo(-11, 1.2); g.lineTo(11, 1.2); }, 0.4, 0.4);
    for (const x of [-7, 7]) m.part(rect(x - 2, -6.6, 4, 1.4), { h: 0.8, bev: 0.3, col: '#888c90', base: 'top', spec: 0.7, gloss: 0.7, metal: 1 });
    m.part(rrect(-3, 2.5, 6, 2.5, 0.6), { h: 0.6, bev: 0.3, col: '#1a1c1e', base: 'top' });
    m.weather({ wear: 0.8, dust: 0.4, grime: 0.3, rust: 0.05, scratch: 50 }); m.bake(); res.push(out('postcase', single(m, 300, 200, K, { shStr: 0.5 })[0])); }
  { const K = 10, m = new M(34, 46, K, 701); m.oy = Math.round(32 * K); for (const k of ['a', 's', 'e', 'g', 'sc', 'wm']) m[k].setTransform(K, 0, 0, K, m.ox, m.oy); // planted post, origin at the foot
    m.part(ngon(0, 0, 5, 3, 0.3), { h: 2, bev: 1, col: '#3a4048', spec: 0.5, gloss: 0.6, metal: 0.8 });
    for (let k = 0; k < 13; k++) { const y = -k * 2; m.part(rect(-2, y - 1.2, 4, 2.4), { h: 2, bev: 1, col: '#3a4048', base: 2 + k * 2.2, spec: 0.6, gloss: 0.6, metal: 0.9 }); }
    m.part(ellp(0, -26, 9, 4, -0.3), { h: 3, bev: 2.5, col: '#9aa4ae', base: 30, spec: 0.7, gloss: 0.8, metal: 0.8 }); m.raise(ellp(0.6, -25.6, 6.5, 2.6, -0.3), 1.5, 2, { mode: 'sub' });
    m.part(circ(0, -30, 1.4), { h: 1.5, bev: 1, col: '#2a4a6a', base: 'top', wear: 0 });
    m.weather({ wear: 0.6, dust: 0.3, grime: 0.3, rust: 0.05, scratch: 40 }); m.bake(); res.push(out('postplanted', single(m, 340, 460, K, { py: 9, shStr: 0.5 })[0])); }
  { const K = 12, m = new M(28, 22, K, 702); // black box 20 x 14
    m.part(rrect(-10, -7, 20, 14, 1.8), { h: 7, bev: 1.8, col: '#1a1c1f', spec: 0.4, gloss: 0.55, metal: 0.4 });
    m.paint(rect(-10, -1.2, 20, 2.4), '#e8b42a'); m.groove(g => { g.moveTo(-10, -1.3); g.lineTo(10, -1.3); g.moveTo(-10, 1.3); g.lineTo(10, 1.3); }, 0.35, 0.35);
    for (const [x, y] of [[-8, -5], [8, -5], [-8, 5], [8, 5]]) m.rivet(x, y, 0.6, '#6a6e72');
    m.part(rect(-4, -6.6, 8, 2), { h: 1, bev: 0.4, col: '#2a2c30', base: 'top', spec: 0.5, gloss: 0.6, metal: 0.8 });
    m.part(circ(6, -4, 1.4), { h: 0.6, bev: 0.5, col: '#3a1410', base: 'top', wear: 0 });
    m.paint(g => { g.font = 'bold 2.6px sans-serif'; g.fillText('REC', -9, 5.6); }, 'rgba(220,210,190,.55)');
    m.weather({ wear: 0.9, dust: 0.4, grime: 0.3, rust: 0.05, bare: '#8a8a84', scratch: 80 }); m.bake(); res.push(out('blackbox', single(m, 336, 264, K, { shStr: 0.5 })[0])); }
  { const K = 9, m = new M(62, 62, K, 703); // Sunder charge r 24
    m.part(ngon(0, 0, 24, 8, Math.PI / 8), { h: 4, bev: 1.5, col: '#2e3236', spec: 0.4, gloss: 0.55, metal: 0.7 });
    { const g = m.a; g.save(); g.beginPath(); g.arc(0, 0, 21.5, 0, TAU); g.arc(0, 0, 16.5, 0, TAU, true); g.clip(); for (let k = 0; k < 16; k++) { g.fillStyle = k % 2 ? '#d8a82c' : '#161616'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 23, k / 16 * TAU, (k + 1) / 16 * TAU); g.fill(); } g.restore(); }
    m.raise(g => { g.arc(0, 0, 21.5, 0, TAU); g.arc(0, 0, 16.5, 0, TAU, true); }, 1, 0.5, { mode: 'add', rule: 'evenodd' });
    m.part(circ(0, 0, 15), { h: 6, bev: 9, col: '#5a6268', spec: 0.6, gloss: 0.7, metal: 0.9, base: 'top', prof: 'round' });
    m.raise(rect(-9.5, 1.5, 19, 9), 1.6, 0.4, { mode: 'sub' }); m.paint(rect(-9.5, 1.5, 19, 9), '#0c0d0e'); m.wear(rect(-9.5, 1.5, 19, 9), 0);
    m.part(circ(0, -5, 4.8), { h: 1, bev: 0.8, col: '#1a1a1a', base: 'top', wear: 0 });
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + Math.PI / 8; m.rivet(Math.cos(a) * 22.5, Math.sin(a) * 22.5, 0.7); }
    for (const a of [0.6, 2.2, 3.8, 5.2]) cable(m, [Math.cos(a) * 14, Math.sin(a) * 14, Math.cos(a + 0.3) * 19, Math.sin(a + 0.3) * 19, Math.cos(a + 0.2) * 26, Math.sin(a + 0.2) * 26], 1.2, '#7a1a12');
    m.weather({ wear: 0.8, dust: 0.4, grime: 0.35, rust: 0.1, scratch: 120 }); m.bake(); res.push(out('charge', single(m, 558, 558, K, { shStr: 0.5 })[0])); }
  { const K = 7, m = new M(30, 30, K, 704); // shell, 22 long along +x
    const L = 22; m.part(rrect(-L / 2, -3.2, L * 0.72, 6.4, 1.5), { h: 6, bev: 3, col: '#b98a3a', spec: 0.8, gloss: 0.8, metal: 1, prof: 'round' });
    m.part(g => { g.moveTo(L * 0.2, -3.2); g.quadraticCurveTo(L * 0.55, -2.6, L / 2, 0); g.quadraticCurveTo(L * 0.55, 2.6, L * 0.2, 3.2); g.closePath(); }, { h: 6, bev: 3, col: '#5c6268', spec: 0.6, gloss: 0.7, metal: 0.8, prof: 'round' });
    m.paint(rect(L * 0.16, -3.3, 2, 6.6), '#c83a28'); m.part(rect(-L / 2 - 0.6, -3.6, 1.6, 7.2), { h: 6.4, bev: 1.5, col: '#8a6428', spec: 0.7, gloss: 0.7, metal: 1, prof: 'round' });
    m.weather({ wear: 0.4, dust: 0.3, grime: 0.3, rust: 0.05, bare: '#d8b070', scratch: 20 }); m.bake();
    const [A] = atlas(m, 32, 210, K, 8, { shStr: 0.5 }); res.push(out('shell', A)); }
  MAN.small = { shell: { cell: 210, world: 30 } };
  return res;
};

/* ---- evacuation: shelter (32 angles), doors, lift pad, lifter (32 angles), colonists (16 angles x 5 frames x hood, one atlas per suit) ---- */
OBJ.evac = () => {
  const res = [];
  { const K = 5, m = new M(150, 150, K * 1.0, 800);
    for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; if (Math.cos(a) > 0.8) continue; sandbag(m, Math.cos(a) * 56, Math.sin(a) * 46, a + Math.PI / 2, 22, 13, k % 2 ? '#7a6a4a' : '#8a7a56'); }
    const body = rrect(-46, -38, 92, 76, 14); m.part(body, { h: 12, bev: 4, col: '#86867e', spec: 0.1, gloss: 0.3, base: 0, prof: 'round' }); concreteTex(m, body, '#82827a', 801);
    const roof = rrect(-34, -26, 56, 52, 10); m.part(roof, { h: 3, bev: 2, col: '#6c6c66', base: 'top', spec: 0.1, gloss: 0.3 });
    for (let k = -1; k <= 1; k++) m.groove(g => { g.moveTo(-30, k * 14); g.lineTo(18, k * 14); }, 0.8, 0.7);
    m.part(circ(-14, -4, 8), { h: 4, bev: 2, col: '#3a3c3e', base: 'top', spec: 0.4, gloss: 0.6, metal: 0.8 }); for (let k = 0; k < 6; k++) m.groove(g => { g.moveTo(-20, -8 + k * 1.6); g.lineTo(-8, -8 + k * 1.6); }, 0.6, 0.6);
    cable(m, [-28, 18, -33, 24, -38, 30], 1.4, '#2a2a28', 6); m.part(circ(-38, 30, 2.2), { h: 4, bev: 1, col: '#5a2a1e', base: 'top', wear: 0 });
    m.paint(g => { g.save(); g.rotate(Math.PI / 2); g.font = '800 13px sans-serif'; g.textAlign = 'center'; g.fillText('S-7', 0, -26); g.restore(); }, 'rgba(232,226,206,.7)');
    m.raise(rect(37, -21, 12, 42), 12, 0.6, { mode: 'set', base: 0.5, prof: 'flat' }); m.paint(rect(37, -21, 12, 42), '#121416'); m.wear(rect(37, -21, 12, 42), 0); // door bay (the doors are drawn live)
    m.part(rect(46, -21, 4, 42), { h: 12.5, bev: 0.6, col: '#d8a828', base: 0 }); hazard(m, rect(46, -21, 4, 42), 48, -21, 42, 2, Math.PI / 2, 3);
    m.part(circ(44, -25, 2.2), { h: 13, bev: 1, col: '#2a2a2a', base: 0, wear: 0 });
    m.noiseH(0.6, 2);
    m.weather({ wear: 0.6, dust: 0.6, grime: 0.45, rust: 0.15, scratch: 300 }); m.bake();
    const [A, Gl] = atlas(m, 16, 750, K, 4, { shStr: 0.55 }); res.push(out('shelter', A));
    MAN.shelter = { cell: 750, world: 150, n: 16, cols: 4 }; }
  { const K = 10, m = new M(12, 22, K, 802); // one door leaf, 9 x 20 (x 38..47, y -20..0 in the shelter frame)
    m.part(rect(-4.5, -10, 9, 20), { h: 3, bev: 0.6, col: '#7c7e78', spec: 0.3, gloss: 0.5, metal: 0.6 }); for (let k = 0; k < 4; k++) m.ridge(g => { g.moveTo(-3.5, -8 + k * 5); g.lineTo(3.5, -8 + k * 5); }, 0.8, 0.5);
    m.weather({ wear: 0.8, dust: 0.4, grime: 0.4, rust: 0.2, scratch: 30 }); m.bake(); res.push(out('door', single(m, 120, 220, K, { ground: false })[0])); }
  { const K = 6, m = new M(134, 134, K, 803); // lift pad r 60
    m.part(circ(0, 0, 60), { h: 2.5, bev: 2, col: '#4a4c4e', spec: 0.2, gloss: 0.4, metal: 0.4 }); concreteTex(m, circ(0, 0, 60), '#4c4e50', 804);
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; m.groove(g => { g.moveTo(Math.cos(a) * 12, Math.sin(a) * 12); g.lineTo(Math.cos(a) * 58, Math.sin(a) * 58); }, 0.6, 0.6); }
    m.paint(circ(0, 0, 50), '#d8b83a', { stroke: 3 }); { const g = m.a; g.save(); g.setLineDash([8, 6]); g.lineCap = 'butt'; g.strokeStyle = 'rgba(216,184,58,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, 34, 0, TAU); g.stroke(); g.restore(); }
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; m.part(circ(Math.cos(a) * 57, Math.sin(a) * 57, 2.8), { h: 1, bev: 0.6, col: '#2a2a28', base: 'top', spec: 0.5, gloss: 0.7, metal: 0.7 }); }
    m.part(circ(0, 0, 10), { h: 0.6, bev: 1, col: '#3a3c3e', base: 'top', spec: 0.4, gloss: 0.6, metal: 0.8 }); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; m.rivet(Math.cos(a) * 8, Math.sin(a) * 8, 0.6); }
    m.weather({ wear: 0.6, dust: 0.6, grime: 0.4, rust: 0.12, scratch: 300 }); m.bake(); res.push(out('liftpad', single(m, 804, 804, K, { shStr: 0.45 })[0])); }
  { const K = 6, m = new M(100, 100, K, 805); // the lifter: stubby shuttle, nose +x
    for (const ey of [-17, 17]) { m.part(rrect(4, ey - 7, 32, 14, 6), { h: 10, bev: 5, col: '#5a6066', spec: 0.5, gloss: 0.6, metal: 0.8, prof: 'round' }); m.raise(circ(6, ey, 4), 4, 2, { mode: 'sub' }); m.paint(circ(6, ey, 4), '#140c08'); m.wear(circ(6, ey, 4), 0); for (let i = 0; i < 4; i++) m.groove(g => { g.moveTo(16 + i * 4, ey - 6); g.lineTo(16 + i * 4, ey + 6); }, 0.6, 0.6); }
    const hull = g => { g.moveTo(-36, -10); g.lineTo(24, -13); g.quadraticCurveTo(40, 0, 24, 13); g.lineTo(-36, 10); g.closePath(); };
    m.part(hull, { h: 15, bev: 7, col: '#c4c8c2', spec: 0.35, gloss: 0.55, metal: 0.4, base: 0, prof: 'round' });
    m.part(g => { g.moveTo(22, -8); g.quadraticCurveTo(34, 0, 22, 8); g.closePath(); }, { h: 2, bev: 3, col: '#1e4a64', base: 'top', spec: 1, gloss: 1, wear: 0, prof: 'round' });
    m.paint(rect(-12, -12.5, 6, 25), '#b8442a'); panelLines(m, [-26, -10, -26, 10, 6, -12, 6, 12, -34, 0, 16, 0], 0.4, 0.5);
    for (let x = -32; x < 22; x += 5) { m.rivet(x, -9.6 - Math.max(0, x) * 0.1, 0.3, '#8a8e8a'); m.rivet(x, 9.6 + Math.max(0, x) * 0.1, 0.3, '#8a8e8a'); }
    m.part(rect(-30, -5, 10, 10), { h: 1.5, bev: 0.6, col: '#9a9e98', base: 'top', spec: 0.3, gloss: 0.5, metal: 0.5 });
    m.weather({ wear: 0.7, dust: 0.3, grime: 0.45, rust: 0.12, scratch: 200 }); m.bake();
    const [A] = atlas(m, 16, 600, K, 4, { ground: false }); res.push(out('lifter', A));
    const sh = canvas(A.width / 4, A.height / 4), sg = sh.getContext('2d'); sg.filter = 'blur(2px)'; sg.drawImage(A, 0, 0, sh.width, sh.height); sg.filter = 'none'; sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#000'; sg.fillRect(0, 0, sh.width, sh.height); res.push(out('liftersh', sh, 0.8));
    MAN.lifter = { cell: 600, world: 100, shCell: 150, n: 16, cols: 4 }; }
  { const K = 8, r = new M(16, 16, K, 806); r.part(rect(-6.5, -7, 13, 14), { h: 1.5, bev: 0.5, col: '#6a7074', spec: 0.4, gloss: 0.5, metal: 0.7 }); for (let i = 0; i < 4; i++) r.ridge(g => { g.moveTo(-5 + i * 3.4, -6); g.lineTo(-5 + i * 3.4, 6); }, 0.6, 0.4);
    r.weather({ wear: 0.8, dust: 0.4, grime: 0.3, rust: 0.1 }); r.bake(); res.push(out('lifterramp', single(r, 128, 128, K, { ground: false })[0])); }
  // colonists
  const SUITS = ['#c86b2a', '#3f8f8a', '#d4a92e', '#7a6fae', '#a24a5a', '#5f8a3a'], SKINS = ['#e8c09a', '#c89670', '#9a6a48', '#6e4a32', '#f0d0b0', '#c89670'];
  const NA = 16, CELL = 80, KO = 4;
  SUITS.forEach((suit, si) => {
    const A = canvas(NA * CELL, 10 * CELL), ga = A.getContext('2d');
    for (let fr = 0; fr < 5; fr++) for (let hood = 0; hood < 2; hood++) {
      const m = new M(20, 20, KO * 2, 900 + si * 10 + fr * 2 + hood), skin = SKINS[si];
      if (fr === 4) { m.part(ellp(0, 0, 8, 4.5), { h: 3, bev: 2, col: suit, spec: 0.15, gloss: 0.35, prof: 'round' }); m.part(circ(9, 0, 3.4), { h: 3.5, bev: 2, col: skin, spec: 0.3, gloss: 0.5, prof: 'round' }); m.part(rect(-7.5, -4.5, 4, 3), { h: 2, bev: 1, col: '#5a4630' }); }
      else { const cower = fr === 3, sw = cower ? 0 : fr - 1;
        if (!cower) { m.part(rrect(-2 + sw * 5, -4.5, 5, 3, 1), { h: 1.5, bev: 0.8, col: '#2a2622' }); m.part(rrect(-2 - sw * 5, 1.5, 5, 3, 1), { h: 1.5, bev: 0.8, col: '#2a2622' }); }
        m.part(rrect(-8, -4, 4.5, 8, 1), { h: 5, bev: 1.5, col: '#5a4630', spec: 0.1, gloss: 0.3, prof: 'round' }); // bundle
        const bx = cower ? 5 : 5.5, by = cower ? 6 : 6.5; m.part(ellp(0, 0, bx, by), { h: 7, bev: 4, col: suit, spec: 0.2, gloss: 0.45, prof: 'round', base: 0 });
        m.paint(rect(-1.5, -by, 2, by * 2), 'rgba(235,235,210,.8)'); m.spec(rect(-1.5, -by, 2, by * 2), 0.8, 0.8, 0);
        if (cower) { m.part(circ(1.5, -4.5, 2), { h: 9, bev: 1.5, col: skin, base: 0, prof: 'round' }); m.part(circ(1.5, 4.5, 2), { h: 9, bev: 1.5, col: skin, base: 0, prof: 'round' }); }
        else { m.part(circ(1 - sw * 3, -6.5, 2), { h: 6, bev: 1.5, col: suit, base: 0, prof: 'round' }); m.part(circ(1 + sw * 3, 6.5, 2), { h: 6, bev: 1.5, col: suit, base: 0, prof: 'round' }); }
        m.part(circ(1.5, 0, 3.6), { h: 10, bev: 3, col: skin, base: 0, spec: 0.3, gloss: 0.5, prof: 'round' });
        m.paint(g => g.arc(0.5, 0, 3.8, Math.PI * 0.5, Math.PI * 1.5), hood ? suit : '#2a1e14'); if (hood) m.raise(g => g.arc(0.5, 0, 3.8, Math.PI * 0.5, Math.PI * 1.5), 0.6, 0.5, { mode: 'add' });
      }
      m.weather({ wear: 0, dust: 0.3, grime: 0.2, rust: 0 }); m.bake();
      for (let i = 0; i < NA; i++) { const rc = renderCell(m, i / NA * TAU, CELL, CELL, KO, { shStr: 0.5, aoR: [0.4, 1, 2.5] }); ga.putImageData(new ImageData(rc.rgba, CELL, CELL), i * CELL, (fr * 2 + hood) * CELL); }
    }
    res.push(out('colonist' + si, A));
  });
  MAN.colonist = { cell: CELL, world: 20, angles: NA, rows: 'frame*2+hood; frames 0 left step, 1 stand, 2 right step, 3 cower, 4 dead' };
  return res;
};

/* ---- points of interest: battery base + gun (32 angles), mast base + dish (32), vault (32) + door, wreck (32), sandbag, rack slot ---- */
OBJ.poi = () => {
  const res = [];
  { const K = 5, m = new M(130, 130, K, 1000);
    const oct = ngon(0, 0, 52, 8, Math.PI / 8); m.part(oct, { h: 4, bev: 2.5, col: '#8a877e', spec: 0.08, gloss: 0.3, noise: 0.4 }); concreteTex(m, oct, '#7e7b72', 1001);
    m.groove(circ(0, 0, 40), 0.8, 0.6); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + Math.PI / 8; m.groove(g => { g.moveTo(Math.cos(a) * 41, Math.sin(a) * 41); g.lineTo(Math.cos(a) * 51, Math.sin(a) * 51); }, 0.6, 0.6); }
    m.part(circ(0, 0, 27), { h: 1.5, bev: 1, col: '#3a3c36', base: 'top', spec: 0.4, gloss: 0.6, metal: 0.8 }); m.raise(circ(0, 0, 25), 1.4, 0.5, { mode: 'sub' }); m.paint(circ(0, 0, 25), '#1c1e1a');
    for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; m.rivet(Math.cos(a) * 26, Math.sin(a) * 26, 0.5); }
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, x = Math.cos(a) * 46, y = Math.sin(a) * 46; m.rivet(x, y, 1.1, '#5a5a56'); }
    m.weather({ wear: 0.5, dust: 0.6, grime: 0.4, rust: 0.12, scratch: 200 }); m.bake(); res.push(out('batbase', single(m, 650, 650, K, { shStr: 0.45 })[0])); }
  { const K = 4.4, m = new M(140, 140, K, 1002); // the gun, pivot at the origin, barrel +x
    m.part(circ(0, 0, 24), { h: 6, bev: 2.5, col: '#3c4234', spec: 0.35, gloss: 0.55, metal: 0.6 });
    for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; m.rivet(Math.cos(a) * 20, Math.sin(a) * 20, 1.2, '#22261e'); }
    m.part(rect(8, -5, 54, 10), { h: 6, bev: 5, col: '#2e3328', base: 8, spec: 0.6, gloss: 0.7, metal: 0.9, prof: 'round' });
    m.part(rect(58, -7, 9, 14), { h: 7, bev: 3, col: '#1c1f19', base: 7, spec: 0.5, gloss: 0.6, metal: 0.9, prof: 'round' }); for (const x of [60, 63]) m.groove(g => { g.moveTo(x, -7); g.lineTo(x, 7); }, 0.8, 1);
    m.part(rect(20, -6, 5, 12), { h: 7, bev: 1.5, col: '#3a4032', base: 8, spec: 0.4, gloss: 0.5, metal: 0.8 });
    m.part(g => { g.moveTo(14, -20); g.quadraticCurveTo(26, 0, 14, 20); g.lineTo(8, 18); g.quadraticCurveTo(18, 0, 8, -18); g.closePath(); }, { h: 14, bev: 2, col: '#566048', spec: 0.3, gloss: 0.5, metal: 0.6, base: 0 });
    m.part(rrect(-16, -11, 22, 22, 4), { h: 13, bev: 3, col: '#4c5440', base: 0, spec: 0.35, gloss: 0.55, metal: 0.7 }); m.raise(circ(-10, 0, 3.2), 1, 0.6, { mode: 'sub' }); m.paint(circ(-10, 0, 3), '#2a1a10'); m.wear(circ(-10, 0, 3.2), 0);
    panelLines(m, [-16, -4, 6, -4, -16, 4, 6, 4], 0.4, 0.5); m.paint(rect(-4, -11, 2, 22), 'rgba(216,168,40,.8)');
    m.weather({ wear: 0.8, dust: 0.45, grime: 0.4, rust: 0.18, bare: '#7a7a6e', scratch: 300 }); m.bake();
    const [A] = atlas(m, 32, 616, K, 8, { shStr: 0.55 }); res.push(out('batgun', A)); MAN.batgun = { cell: 616, world: 616 / K }; }
  { const K = 10, m = new M(16, 12, K, 1003); sandbag(m, 0, 0, 0, 13, 8, '#86744f'); m.weather({ wear: 0, dust: 0.4, grime: 0.3, rust: 0 }); m.bake(); res.push(out('sandbag', single(m, 160, 120, K, { shStr: 0.4 })[0])); }
  { const K = 10, m = new M(12, 22, K, 1004); m.part(rect(-4.5, -9, 9, 18), { h: 2.5, bev: 0.6, col: '#26282a', spec: 0.4, gloss: 0.5, metal: 0.8 }); m.raise(rect(-3.5, -8, 7, 16), 2, 0.5, { mode: 'sub' }); m.paint(rect(-3.5, -8, 7, 16), '#101112');
    m.weather({ wear: 0.6, dust: 0.4, grime: 0.3, rust: 0.1 }); m.bake(); res.push(out('rackslot', single(m, 120, 220, K, { shStr: 0.4 })[0])); }
  { const K = 6, m = new M(116, 104, K, 1005); // radar mast base
    m.part(rect(-30, -30, 60, 60), { h: 3, bev: 1.5, col: '#6a6c66', spec: 0.1, gloss: 0.3 }); concreteTex(m, rect(-30, -30, 60, 60), '#686a64', 1006);
    hazard(m, rect(-30, 26, 60, 4), -30, 28, 60, 2, 0, 3);
    for (const [sx, sy] of [[-24, -24], [24, -24], [24, 24], [-24, 24]]) { m.part(rect(sx - 3, sy - 3, 6, 6), { h: 2, bev: 0.8, col: '#3a3e42', base: 'top', spec: 0.4, gloss: 0.5, metal: 0.8 });
      const p = g => { g.moveTo(sx, sy); g.lineTo(sx * 0.25, sy * 0.25 - 6); }; m.raise(p, 3, 1.5, { stroke: 3, base: 4, prof: 'round' });
      const H = m.H, mk = m.mask(p, { stroke: 3 }); for (let i = 0; i < mk.length; i++) if (mk[i] > 0) { const x = (i % m.w) / K - 58, y = ((i / m.w) | 0) / K - 52, t = 1 - Math.hypot(x - sx * 0.25, y - sy * 0.25 + 6) / Math.hypot(sx * 0.75, sy * 0.75 + 6); H[i] = Math.max(H[i], (4 + t * 26) * K * mk[i]); }
      m.paint(p, '#3a3e42', { stroke: 3 }); m.spec(p, 0.5, 0.6, 0.8, { stroke: 3 }); }
    m.paint(g => { g.moveTo(-24, -24); g.lineTo(24, 24); g.moveTo(24, -24); g.lineTo(-24, 24); }, 'rgba(58,62,66,.8)', { stroke: 1.2 }); m.ridge(g => { g.moveTo(-24, -24); g.lineTo(24, 24); g.moveTo(24, -24); g.lineTo(-24, 24); }, 1.2, 2);
    m.part(rect(32, -4, 14, 16), { h: 8, bev: 1.2, col: '#3a4048', spec: 0.4, gloss: 0.55, metal: 0.6 }); m.raise(rect(35, -1, 8, 5), 1, 0.3, { mode: 'sub' }); m.paint(rect(35, -1, 8, 5), '#0a0b0c'); m.wear(rect(35, -1, 8, 5), 0);
    cable(m, [32, 8, 26, 14, 18, 14], 1.4);
    m.weather({ wear: 0.6, dust: 0.55, grime: 0.4, rust: 0.18, scratch: 200 }); m.bake(); res.push(out('mastbase', single(m, 696, 624, K, { px: 0, shStr: 0.5 })[0])); }
  { const K = 5, m = new M(64, 64, K, 1007); // the mast dish, pivot = the mast head
    m.part(g => { g.ellipse(0, 0, 26, 12, 0, Math.PI, TAU); g.quadraticCurveTo(0, 6, -26, 0); g.closePath(); }, { h: 5, bev: 4, col: '#9aa2a8', base: 26, spec: 0.6, gloss: 0.7, metal: 0.7, prof: 'round' });
    m.raise(ellp(0, -3, 20, 7), 2.5, 5, { mode: 'sub', prof: 'round' });
    for (let k = -2; k <= 2; k++) m.paint(g => { g.moveTo(k * 8, 2); g.lineTo(k * 6, -9); }, 'rgba(40,44,50,.4)', { stroke: 0.4 });
    const ant = g => { g.moveTo(0, -2); g.lineTo(0, -18); }; m.raise(ant, 3, 0.8, { stroke: 2, base: 30, prof: 'round' }); m.paint(ant, '#3a4046', { stroke: 2 });
    m.part(circ(0, -18, 3), { h: 4, bev: 2, col: '#33454e', base: 32, wear: 0, prof: 'round' }); m.glow(circ(0, -18, 3), 1);
    m.weather({ wear: 0.5, dust: 0.3, grime: 0.3, rust: 0.08, bare: '#c8c8c0', scratch: 60 }); m.bake();
    const [A, Gl] = atlas(m, 32, 320, K, 8, { shStr: 0.45 }); res.push(out('mastdish', A), out('mastdishglow', Gl, 0.8)); MAN.mastdish = { cell: 320, world: 64 }; }
  { const K = 5, m = new M(160, 160, K, 1008); // vault (Warden strongbox), door face at +x
    mound(m, -6, 0, 68, 58, 5, 1009, ['#5a4a38', '#352a20']);
    const body = rrect(-46, -38, 88, 76, 10); m.part(body, { h: 16, bev: 4, col: '#6e6e74', base: 0, spec: 0.25, gloss: 0.5, metal: 0.4, prof: 'round' }); concreteTex(m, body, '#6a6a70', 1010);
    for (let k = 0; k < 6; k++) { const y = -26 + k * 10, p = g => { g.moveTo(-36, y); g.lineTo(-30, y + 4); g.lineTo(-24, y); }; m.groove(p, 1.4, 0.8); m.paint(p, '#3a2a48', { stroke: 1.2 }); m.glow(p, 1, { stroke: 1.4 }); m.wear(p, 0, { stroke: 1.6 }); }
    m.part(rect(-18, -28, 30, 56), { h: 2, bev: 1, col: '#56565c', base: 'top', spec: 0.3, gloss: 0.5, metal: 0.5 }); panelLines(m, [-18, 0, 12, 0, -3, -28, -3, 28], 0.6, 0.6);
    for (const [x, y] of [[-15, -25], [9, -25], [-15, 25], [9, 25]]) m.rivet(x, y, 1.1, '#5a5a60');
    m.raise(circ(44, 0, 19), 12, 1, { mode: 'set', base: 2, prof: 'flat' }); m.paint(circ(44, 0, 19), '#121216'); m.wear(circ(44, 0, 19), 0);
    m.ridge(circ(44, 0, 20), 2, 2, { mode: 'max', base: 'top' }); m.paint(circ(44, 0, 20), '#4a4a50', { stroke: 2 });
    m.part(circ(36, -24, 2.4), { h: 1, bev: 0.8, col: '#1a1a1a', base: 'top', wear: 0 });
    m.weather({ wear: 0.6, dust: 0.6, grime: 0.45, rust: 0.12, scratch: 300 }); m.bake();
    const [A, Gl] = atlas(m, 16, 800, K, 4, { shStr: 0.55 }); res.push(out('vault', A), out('vaultglow', Gl, 0.8)); MAN.vault = { cell: 800, world: 160, n: 16, cols: 4 }; }
  { const K = 10, m = new M(40, 40, K, 1011); // vault door r 17
    m.part(circ(0, 0, 17), { h: 4, bev: 3, col: '#a4a6ac', spec: 0.6, gloss: 0.7, metal: 0.9, prof: 'round' });
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.3; m.ridge(g => { g.moveTo(Math.cos(a) * 5, Math.sin(a) * 5); g.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); }, 2.5, 1.2); m.paint(g => { g.moveTo(Math.cos(a) * 5, Math.sin(a) * 5); g.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); }, '#4a4a50', { stroke: 2.5 }); }
    m.part(circ(0, 0, 5), { h: 2, bev: 2, col: '#2a2a2e', base: 'top', spec: 0.6, gloss: 0.7, metal: 0.9 }); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; m.rivet(Math.cos(a) * 15.5, Math.sin(a) * 15.5, 0.5); }
    m.weather({ wear: 0.6, dust: 0.3, grime: 0.35, rust: 0.1, scratch: 60 }); m.bake(); res.push(out('vaultdoor', single(m, 400, 400, K, { ground: false })[0])); }
  { const K = 5.5, m = new M(120, 120, K, 1012); // downed courier, nose +x
    m.part(poly([-8, -14, -30, -40, -20, -42, 10, -14]), { h: 3, bev: 1.5, col: '#5c6a5a', spec: 0.3, gloss: 0.5, metal: 0.6 }); panelLines(m, [-10, -18, -24, -36], 0.4, 0.5);
    { const p = poly([-6, 14, -18, 30, -12, 34, 2, 16]); m.part(p, { h: 2, bev: 1, col: '#4a5648' }); } // a torn wing stub
    const hull = g => { g.moveTo(-36, -12); g.lineTo(18, -15); g.quadraticCurveTo(36, 0, 18, 15); g.lineTo(-36, 12); g.closePath(); };
    m.part(hull, { h: 14, bev: 7, col: '#8a9488', spec: 0.35, gloss: 0.5, metal: 0.5, base: 0, prof: 'round' });
    const torn = poly([-37, -13, -24, -6, -30, 2, -22, 9, -37, 13]); m.raise(torn, 10, 1, { mode: 'set', base: 1, prof: 'flat' }); m.paint(torn, '#14150f'); m.wear(torn, 0);
    for (let k = 0; k < 7; k++) { const y = -9 + k * 3; m.ridge(g => { g.moveTo(-24 - (k % 3) * 2, y); g.lineTo(-30 + (k % 2) * 3, y + 1); }, 0.8, 2, { mode: 'max', base: 6 }); m.paint(g => { g.moveTo(-24 - (k % 3) * 2, y); g.lineTo(-30 + (k % 2) * 3, y + 1); }, '#3a3a36', { stroke: 0.8 }); }
    m.paint(rect(-6, -14, 5, 28), '#b8442a'); m.paint(circ(4, 4, 9), 'rgba(24,22,20,.6)'); m.raise(circ(4, 4, 4), 2, 2, { mode: 'sub' });
    m.part(g => { g.moveTo(16, -9); g.quadraticCurveTo(28, 0, 16, 9); g.closePath(); }, { h: 2, bev: 2, col: '#2e5a6a', base: 'top', spec: 1, gloss: 1, wear: 0, prof: 'round' });
    for (const [a, b] of [[22, -4], [25, 3], [19, 5]]) m.paint(g => { g.moveTo(a, b); g.lineTo(a + 3, b - 2); }, 'rgba(220,235,240,.6)', { stroke: 0.3 });
    panelLines(m, [-16, -13, -16, 13, 6, -14, 6, 14], 0.4, 0.5);
    m.part(rect(-6, 18, 18, 12), { h: 7, bev: 1, col: '#5c6440', spec: 0.2, gloss: 0.4, metal: 0.3 }); m.paint(rect(-6, 23, 18, 2), '#d8c048'); m.groove(g => { g.moveTo(3, 18); g.lineTo(3, 30); }, 0.5, 0.5);
    const rnd = rng(1013); for (let k = 0; k < 10; k++) { const x = -40 + rnd() * 70, y = (rnd() - 0.5) * 70; if (Math.abs(y) < 18 && x > -36 && x < 30) continue; const p = poly([x, y, x + 3 + rnd() * 4, y + rnd() * 2, x + rnd() * 3, y + 3 + rnd() * 3]); m.part(p, { h: 1, bev: 0.6, col: rnd() < 0.5 ? '#5c6a5a' : '#3a3c38', spec: 0.4, gloss: 0.6, metal: 0.8 }); }
    m.weather({ wear: 0.9, dust: 0.6, grime: 0.6, rust: 0.25, scratch: 300, dustCol: '#3a2e24' }); m.bake();
    const [A, Gl] = atlas(m, 16, 660, K, 4, { shStr: 0.55 }); res.push(out('wreck', A)); MAN.wreck = { cell: 660, world: 120, n: 16, cols: 4 }; }
  return res;
};

/* ======================= entry ======================= */
window.bake = async (opts = {}) => {
  const only = (opts.only || Object.keys(OBJ).join(',')).split(','), res = [];
  for (const k of only) { if (!OBJ[k]) continue; const t0 = performance.now(); const r = await OBJ[k](); res.push(...r); console.log(k, ((performance.now() - t0) / 1000).toFixed(1) + ' s'); }
  res.push({ file: opts.only ? 'obj/objectives-' + only.join('-') + '.json' : 'obj/objectives.json', json: MAN });
  if (opts.preview) { // contact sheet over a ground-ish colour (written by the preview runner only)
    const imgs = []; for (const r of res) if (r.url && !/glow/.test(r.file)) { const im = new Image(); im.src = r.url; await im.decode(); imgs.push([r.file, im]); }
    const W = 2400; let x = 0, y = 0, rowH = 0; const pos = [];
    for (const [f, im] of imgs) { const s = Math.min(1, 1100 / Math.max(im.width, im.height)), w = im.width * s, h = im.height * s; if (x + w > W) { x = 0; y += rowH + 10; rowH = 0; } pos.push([im, x, y, w, h]); x += w + 10; rowH = Math.max(rowH, h); }
    const c = canvas(W, y + rowH), g = c.getContext('2d'); g.fillStyle = '#5a4436'; g.fillRect(0, 0, c.width, c.height);
    for (const [im, x, y, w, h] of pos) g.drawImage(im, x, y, w, h);
    res.length = 0; res.push({ preview: true, file: 'sheet-' + only.join('-') + '.png', url: c.toDataURL('image/png') });
  }
  return res;
};
