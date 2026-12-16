/* Ground surface: extra terrain rendering for the AAA pass (loaded after the painted-art files, before 08-fx). */
/* ===================== layered ground (assets/painted/gm-*, baked by tools/bake/ground2.py) =====================
   Each biome has four photo-scanned, relit, seamless materials (512 world units each). Material 0 is the base; 1..3 are laid
   over it per ground tile (bakeGroundTile in 07-art) through a world-space splat that this file computes once per planet:
     gkWorld(w)   macro height field + three weight maps (own seeded noise and the planet's features: rocks, nests, pads,
                  lava, pools, terrain patches, drifts, ice sheets), 8 world units per cell, plus a relief-shading canvas
     gkTile(...)  composites one tile: base pattern, then every layer through its weight map and blend-height mask
                  (alpha = min(1, weight + mask) ^ 32, so a soft weight turns into a crisp, material-shaped edge), then the
                  macro relief (sun-facing slopes lighter, lee slopes and hollows darker).
   Everything is cached in the ground tiles, so it costs nothing per frame. Falls back to the procedural ground while the
   base material is loading, and to fewer layers while the others load (tiles re-bake when an image arrives). */
const GK = { b: null, PT: null, lay: [null, null, null, null, null, null], w: null, C: 8, M: 1024, nx: 0, ny: 0, wt: [null, null, null, null, null], wa: [null, null, null, null, null], shade: null, H: null, sc: null, soft: 0.5, mip: {} };
const GK_SIZE = 512; // world units covered by one material image
function gkPattern(im, world) { const p = document.createElement('canvas').getContext('2d').createPattern(im, 'repeat'); p.setTransform(new DOMMatrix().scale(world / (im.naturalWidth || im.width))); return p; }
function gkSource(im) { // a half-size copy for low tile densities (bilinear minification of a 4 px/unit sheet shimmers below ~1.5 px/unit)
  if (GT.k > 1.6 || !im.naturalWidth) return im;
  let m = GK.mip[im.src];
  if (!m) { m = GK.mip[im.src] = document.createElement('canvas'); m.width = im.naturalWidth >> 1; m.height = im.naturalHeight >> 1; const g = m.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, m.width, m.height); }
  return m;
}
function gkReset(b) { GK.b = b; GK.PT = null; GK.lay = [null, null, null, null, null, null]; GK.mip = {}; }
const GK_N = { hive: 5, ash: 4, frost: 4 }; // layers over the base: 1..3 the macro splat, 4 mud / deep powder, 5 shallow water (06e terrain patches; 256 world units each)
const GK_SOFT = [0, 0.5, 0.5, 0.5, 0.42, 0.1]; // how far each layer's blend-height mask may push its edge (water keeps a smooth shoreline)
function gkGround(b) { // the PT object bakeGroundTile and the other painted hooks pass around: { b, pat, source }
  const im = pimg('gm-' + b + '-0'); if (!im) return null;
  if (GK.b !== b) gkReset(b);
  const src = gkSource(im);
  if (!GK.PT || GK.PT.source !== src) GK.PT = { b, pat: gkPattern(src, GK_SIZE), source: src, gk: true };
  return GK.PT;
}
function gkLayer(b, i) { // material i (1..5): its pattern and the blend-height mask as an alpha pattern
  if (i > GK_N[b]) return null;
  const im = pimg('gm-' + b + '-' + i), mk = pimg('gm-' + b + '-' + i + 'm'); if (!im || !mk) return null;
  const src = gkSource(im); let l = GK.lay[i];
  if (!l || l.src !== src || l.mk !== mk) {
    const c = document.createElement('canvas'); c.width = mk.naturalWidth; c.height = mk.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(mk, 0, 0); const id = g.getImageData(0, 0, c.width, c.height), d = id.data, s = GK_SOFT[i], W = i > 3 ? 256 : GK_SIZE;
    for (let j = 0; j < d.length; j += 4) { d[j + 3] = d[j] * s; d[j] = d[j + 1] = d[j + 2] = 255; }
    g.putImageData(id, 0, 0);
    l = GK.lay[i] = { src, mk, pat: gkPattern(src, W), mask: gkPattern(c, W) };
  }
  return l;
}
/* ---------- macro fields ---------- */
function gkHash(x, y, s) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function gkVal(x, y, s) { // value noise, quintic fade, [0, 1]
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const a = gkHash(xi, yi, s), b = gkHash(xi + 1, yi, s), c = gkHash(xi, yi + 1, s), d = gkHash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function gkFbm(x, y, s, oct) { // octaves are rotated against each other so the lattice never lines up; roughly [0.15, 0.85]
  let t = 0, a = 0.5, n = 0;
  for (let o = 0; o < oct; o++) { t += a * gkVal(x, y, s + o * 31); n += a; a *= 0.5; const nx = x * 1.6 + y * 1.2 + 7.3, ny = y * 1.6 - x * 1.2 + 3.1; x = nx; y = ny; }
  return t / n;
}
const gkStep = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/* per biome: what each layer is, used by the rules in gkWorld
   hive  1 red-brown soil   2 gravel and scree      3 dark damp soil
   ash   1 fine ash drifts  2 basalt / lava crust   3 cinders and scree
   frost 1 exposed ice      2 frozen gravel         3 dark rock            (0 = wind-packed snow) */
const GK_WIND = 0.25; // prevailing wind on every planet (genDeco lays the frost drifts along it)
function gkWorld(w) {
  if (GK.w === w) return GK;
  const b = paintBiomeOf(w), C = GK.C, M = GK.M, nx = Math.ceil((w.W + M * 2) / C) + 1, ny = Math.ceil((w.H + M * 2) / C) + 1, N = nx * ny;
  const H = new Float32Array(N), W1 = new Float32Array(N), W2 = new Float32Array(N), W3 = new Float32Array(N), W4 = new Float32Array(N), W5 = new Float32Array(N), T = new Float32Array(N);
  const sd = ((w.level | 0) * 7349 + 0x51ed) | 0, wc = Math.cos(GK_WIND), ws = Math.sin(GK_WIND);
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) {
    const x = i * C - M, y = j * C - M;
    const big = gkFbm(x / 900, y / 900, sd + 1, 4), mid = gkFbm(x / 260, y / 260, sd + 2, 3);
    const ax = (x * wc + y * ws), ay = (-x * ws + y * wc), dune = gkFbm(ax / 340, ay / 95, sd + 3, 3); // long shapes lying across the wind
    const n1 = gkFbm(x / 620 + 31, y / 620 - 17, sd + 4, 4), n2 = gkFbm(x / 380 - 9, y / 380 + 23, sd + 5, 4), vein = Math.abs(gkFbm(x / 520 + 5, y / 520 + 11, sd + 6, 3) - 0.5) * 2;
    T[k] = n1;
    if (b === 'frost') {
      const h = (big - 0.5) * 1.1 + (dune - 0.5) * 0.9 + (mid - 0.5) * 0.25; H[k] = h;
      W1[k] = gkStep(0.3, 0.02, h + 0.5 - (0.62 - n2) * 0.9) * 0.9;                         // ice where the land dips and the snow has blown off
      const scour = gkStep(0.1, 0.42, h + (n1 - 0.5) * 0.9);                               // wind-scoured rises
      W2[k] = scour * 0.95; W3[k] = gkStep(0.42, 0.7, h + (n1 - 0.5) * 0.9 + (0.25 - vein) * 0.5) * 0.9;
    } else if (b === 'ash') {
      const h = (big - 0.5) * 1.2 + (mid - 0.5) * 0.4 + (dune - 0.5) * 0.35; H[k] = h;
      W1[k] = gkStep(0.08, -0.22, h - (n2 - 0.5) * 0.7) * 0.95 + gkStep(0.6, 0.78, dune) * 0.35; // ash settles in the low ground
      W2[k] = gkStep(0.12, 0.4, h + (n1 - 0.5) * 0.8) * 0.9;                                 // basalt on the high ground
      W3[k] = gkStep(0.16, 0.04, vein) * 0.85 * gkStep(0.3, 0.5, n2 + 0.1);                  // bands of cinders
    } else {
      const h = (big - 0.5) * 1.2 + (mid - 0.5) * 0.45; H[k] = h;
      W1[k] = gkStep(0.46, 0.6, n1 + (mid - 0.5) * 0.2) * 0.95;                              // broad reaches of loose red soil
      W2[k] = Math.max(gkStep(0.13, 0.03, vein) * 0.8, gkStep(0.2, 0.5, h + (n2 - 0.5) * 0.5) * 0.85); // dry washes and stony rises
      W3[k] = gkStep(-0.12, -0.38, h + (n2 - 0.5) * 0.4) * 0.9;                              // damp hollows
    }
  }
  // the planet's own features
  const each = (x, y, R, fn) => { // fn(k, d, dx, dy) for every cell within R of (x, y)
    const i0 = Math.max(0, Math.floor((x - R + M) / C)), i1 = Math.min(nx - 1, Math.ceil((x + R + M) / C)), j0 = Math.max(0, Math.floor((y - R + M) / C)), j1 = Math.min(ny - 1, Math.ceil((y + R + M) / C));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = i * C - M - x, dy = j * C - M - y, d = Math.hypot(dx, dy); if (d < R) fn(j * nx + i, d, dx, dy); }
  };
  const blob = (o, R, dx, dy) => { const e = o.edge; if (!e) return R; const a = Math.atan2(dy, dx), f = ((a / TAU + 1) % 1) * e.length, i = f | 0, t = f - i; return R * (e[i % e.length] * (1 - t) + e[(i + 1) % e.length] * t); };
  const up = (A, k, v) => { if (v > A[k]) A[k] = v; }, cut = (A, k, v) => { A[k] *= 1 - clamp(v, 0, 1); };
  for (const rk of w.rocks) {
    const r = rk.r;
    each(rk.x, rk.y, r * 2.4 + 30, (k, d, dx, dy) => {
      const e = d - r, ring = gkStep(r * 0.9 + 14, r * 0.1, e) * (0.75 + 0.5 * T[k]), lee = (dx * wc + dy * ws) / (d || 1); // lee > 0: downwind of the rock
      H[k] += gkStep(r * 1.4 + 20, 0, e) * 0.16;                                               // rocks sit on a slight rise
      if (b === 'frost') { up(W2, k, ring * gkStep(0.2, -0.7, lee)); const tail = gkStep(r * 1.4 + 30, r * 0.2, e) * gkStep(0.35, 0.95, lee); cut(W1, k, tail); cut(W2, k, tail * 0.9); cut(W3, k, tail); H[k] += tail * 0.22; } // scoured windward, a snow tail downwind
      else if (b === 'ash') { up(W3, k, ring); const tail = gkStep(r * 1.2 + 24, r * 0.2, e) * gkStep(0.4, 0.95, lee); up(W1, k, tail * 0.9); }
      else { up(W2, k, ring); up(W3, k, gkStep(r * 0.5, 0, e) * 0.55); }                      // scree, darker soil right at the foot
    });
  }
  for (const n of w.nests) { // trampled, darker, organic ground around nests
    const R = (n.creepR || 220) * 1.25;
    each(n.x, n.y, R, (k, d) => { const f = gkStep(R, R * 0.45, d) * (0.8 + 0.4 * T[k]); if (b === 'hive') { up(W3, k, f); cut(W2, k, f * 0.6); } else if (b === 'ash') { cut(W1, k, f); up(W3, k, f * 0.8); } else { cut(W1, k, f); up(W2, k, f * 0.95); cut(W3, k, f * 0.5); } H[k] -= f * 0.06; });
  }
  const pads = [[w.start, 190], [w.extract, 260]]; for (const t of w.terminals) pads.push([t, 130]);
  for (const [p, R] of pads) { // compacted, cleared ground at the landing zone, the pad and the uplinks
    if (!p) continue;
    each(p.x, p.y, R, (k, d) => { const f = gkStep(R, R * 0.55, d); H[k] *= 1 - f * 0.7;
      if (b === 'hive') { up(W1, k, f * 1.05); cut(W2, k, f * 0.8); cut(W3, k, f); } else if (b === 'ash') { cut(W1, k, f); cut(W2, k, f * 0.6); up(W3, k, f * 0.7); } else { cut(W1, k, f); up(W2, k, f * 0.8); cut(W3, k, f); } });
  }
  for (const cr of w.cracks) { // scorched / broken ground along the fissures
    for (const l of cr.lines) for (let q = 0; q < l.length - 2; q += 2) {
      const ax = l[q], ay = l[q + 1], bx = l[q + 2], by = l[q + 3], mx = (ax + bx) / 2, my = (ay + by) / 2, len = Math.hypot(bx - ax, by - ay) || 1, R = len / 2 + 60;
      each(mx, my, R, (k, d, dx, dy) => { const px = mx + dx, py = my + dy, t = clamp(((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / (len * len), 0, 1), dd = Math.hypot(px - ax - (bx - ax) * t, py - ay - (by - ay) * t), f = gkStep(52, 10, dd) * (0.7 + 0.6 * T[k]);
        if (f <= 0) return; if (b === 'ash') { up(W2, k, f * 1.1); cut(W1, k, f); } else if (b === 'frost') { up(W1, k, f); cut(W2, k, f); cut(W3, k, f); } else { up(W2, k, f * 0.75); cut(W1, k, f * 0.6); } H[k] += gkStep(40, 8, dd) * 0.08; });
    }
  }
  for (const p of w.pools) each(p.x, p.y, p.r * 2.6, (k, d) => { const f = gkStep(p.r * 2.6, p.r * 1.1, d); if (b === 'hive') up(W3, k, f); else if (b === 'ash') { up(W3, k, f * 0.8); cut(W1, k, f); } else { up(W1, k, f); cut(W2, k, f); cut(W3, k, f); } H[k] -= f * 0.1; });
  if (w.terr) for (const t of w.terr) each(t.x, t.y, t.R * 1.45, (k, d, dx, dy) => { // mud, shallow water, deep snow (06e): their own materials, edge on the gameplay edge (inPatch)
    const R = blob(t, t.R, dx, dy) * 0.92, f = gkStep(R * 1.12, R * 0.9, d);
    if (t.k === 'snow') { up(W4, k, f * 1.15); H[k] += gkStep(R * 1.15, R * 0.6, d) * 0.3; }
    else if (t.k === 'water') { up(W5, k, gkStep(R * 1.07, R * 0.95, d) * 1.2); up(W4, k, gkStep(R * 1.42, R * 1.05, d) * (0.75 + 0.4 * T[k])); up(W3, k, gkStep(R * 1.55, R * 1.2, d)); H[k] -= gkStep(R * 1.35, R * 0.9, d) * 0.22; } // a muddy shore, damp soil beyond
    else { up(W4, k, f * 1.15); H[k] -= gkStep(R * 1.2, R * 0.6, d) * 0.2; if (b === 'hive') up(W3, k, gkStep(R * 1.4, R * 1.05, d)); else cut(W1, k, gkStep(R * 1.3, R, d)); }
  });
  const dc = w.deco;
  if (dc) {
    for (const ic of dc.ice) each(ic.x, ic.y, ic.R * 1.3, (k, d, dx, dy) => { const R = blob(ic, ic.R, dx, dy), f = gkStep(R * 1.12, R * 0.8, d); up(W1, k, f * 1.1); cut(W2, k, f); cut(W3, k, f); H[k] -= f * 0.12; });
    for (const d of dc.drifts) { const ca = Math.cos(d.a), sa = Math.sin(d.a); // snow drifts: cover the scoured ground and stand up from it
      each(d.x, d.y, d.rx * 1.2, (k, dd, dx, dy) => { const u = (dx * ca + dy * sa) / d.rx, v = (-dx * sa + dy * ca) / (d.ry * 1.6), q = u * u + v * v; if (q >= 1) return; const f = (1 - q) * (1 - q); cut(W1, k, f * 1.6); cut(W2, k, f * 1.6); cut(W3, k, f * 1.6); H[k] += f * 0.2; }); }
    for (const ln of dc.lanes) { const bl = ln.blobs; for (let q = 0; q < bl.length; q += 3) each(bl[q], bl[q + 1], bl[q + 2] * 1.5, (k, d) => { const f = gkStep(bl[q + 2] * 1.5, bl[q + 2] * 0.7, d); up(W2, k, f * 1.15); cut(W1, k, f); cut(W3, k, f * 0.7); H[k] += f * 0.05; }); } // old basalt flows
  }
  // canvases: weights as alpha, relief as an overlay grey (128 = no change) with a slight warm/cool split and a broad colour drift
  const mk = () => { const c = document.createElement('canvas'); c.width = nx; c.height = ny; return c; };
  [W1, W2, W3, W4, W5].forEach((A, li) => { const c = mk(), g = c.getContext('2d'), id = g.createImageData(nx, ny), d = id.data; for (let k = 0, j = 0; k < N; k++, j += 4) { d[j] = d[j + 1] = d[j + 2] = 255; d[j + 3] = clamp(A[k], 0, 1) * 255; } g.putImageData(id, 0, 0); GK.wt[li] = c; GK.wa[li] = A; });
  { const c = mk(), g = c.getContext('2d'), id = g.createImageData(nx, ny), d = id.data, K = b === 'frost' ? 60 : b === 'ash' ? 46 : 42;
    for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) {
      const hl = H[k - (i > 0 ? 1 : 0)], hr = H[k + (i < nx - 1 ? 1 : 0)], hu = H[k - (j > 0 ? nx : 0)], hd = H[k + (j < ny - 1 ? nx : 0)];
      const s = ((hr - hl) * -LIGHT_X + (hd - hu) * -LIGHT_Y) * -K / C * 8, lo = clamp(H[k], -0.7, 0.7) * 0.07; // slope toward the sun, plus a little height (hollows darker)
      const v = clamp(0.5 + 0.11 * Math.tanh(s / 0.11) + lo, 0.3, 0.7), t = (T[k] - 0.5) * 0.06, wm = (v - 0.5) * 0.12; // soft-limited, so slopes never flatten into blobs
      const o = k * 4; d[o] = (v + wm + t) * 255; d[o + 1] = (v + t * 0.2) * 255; d[o + 2] = (v - wm - t) * 255; d[o + 3] = 255;
    }
    g.putImageData(id, 0, 0); GK.shade = c; }
  GK.w = w; GK.nx = nx; GK.ny = ny; GK.H = H;
  return GK;
}
function gkWeight(w, li, x, y) { // layer weight (0..1) at a world point: lets decor follow the materials (pebbles on scree and so on)
  if (GK.w !== w) return 0; const i = Math.round((x + GK.M) / GK.C), j = Math.round((y + GK.M) / GK.C); if (i < 0 || j < 0 || i >= GK.nx || j >= GK.ny) return 0; return GK.wa[li][j * GK.nx + i];
}
const GK_SCREE = { hive: 1, ash: 2, frost: 1 }; // index into GK.wa of the stony layer
function gkPebble(w, x, y) { // loose stones gather on the scree and thin out elsewhere, and never lie on water, mud or deep snow
  if (GK.w !== w) return true; const h = pHash(x, y) % 100;
  if (gkWeight(w, 3, x, y) > 0.4 || gkWeight(w, 4, x, y) > 0.4) return false;
  return gkWeight(w, GK_SCREE[GK.b] || 1, x, y) > 0.5 ? h < 85 : h < 22;
}
function gkScratch(px) { let c = GK.sc; if (!c) { c = GK.sc = document.createElement('canvas'); c.getContext('2d', { willReadFrequently: true }); } if (c.width !== px) { c.width = px; c.height = px; } return c; }
const GK_LUT32 = new Uint8ClampedArray(256), GK_LUT16 = new Uint8ClampedArray(256);
for (let i = 0; i < 256; i++) { GK_LUT32[i] = Math.pow(i / 255, 32) * 255; GK_LUT16[i] = Math.pow(i / 255, 16) * 255; }
/* composite one ground tile into g (already in world units: g's transform is k, 0, 0, k, -x0 k, -y0 k). size = tile side in world units.
   Built as a job (gkTileJob) so drawGround can spread a tile over several frames: begin = base fill and the list of layers this tile
   needs, then one layer per step (each one a weight upscale, a blend-height fill, a readback through the alpha^32 table and the
   material fill on a CPU scratch), then the macro relief. gkTile runs the whole job at once. */
function gkTileJob(g, w, PT, x0, y0, size, k) {
  const K = gkWorld(w), C = K.C, M = K.M;
  g.fillStyle = PT.pat; g.fillRect(x0, y0, size, size);
  // the cells this tile reads, padded so the smooth upscale is identical on both sides of a tile edge
  const ci0 = Math.floor((x0 + M) / C) - 2, cj0 = Math.floor((y0 + M) / C) - 2, cn = Math.ceil(size / C) + 5;
  const sx = clamp(ci0, 0, K.nx - 1), sy = clamp(cj0, 0, K.ny - 1), ex = clamp(ci0 + cn, 0, K.nx), ey = clamp(cj0 + cn, 0, K.ny), sw = ex - sx, sh = ey - sy;
  const J = { g, w, PT, x0, y0, size, k, K, sx, sy, sw, sh, dx: sx * C - M - C / 2, dy: sy * C - M - C / 2, dw: sw * C, dh: sh * C, todo: [], done: false }; // a cell's sample sits at its centre
  if (sw < 2 || sh < 2) { J.done = true; return J; } // beyond the macro field: plain base ground
  for (let li = 0; li < 5; li++) {
    if (!gkLayer(PT.b, li + 1)) continue;
    const A = K.wa[li]; let lo = 1, hi = 0;
    for (let j = Math.max(sy, cj0 + 1); j < Math.min(ey, cj0 + cn - 1); j++) for (let i = Math.max(sx, ci0 + 1), q = j * K.nx + i; i < Math.min(ex, ci0 + cn - 1); i++, q++) { const v = A[q]; if (v < lo) lo = v; if (v > hi) hi = v; }
    if (hi < 0.4) continue;                                                      // nothing of this material here
    J.todo.push(lo >= 1 ? -1 - li : li);                                         // negative: all of it (a plain fill)
  }
  return J;
}
function gkTileStep(J) { // one masked layer, or the relief once every layer is in; returns true when the job is finished
  if (J.done) return true;
  const { g, PT, x0, y0, size, k, K, sx, sy, sw, sh, dx, dy, dw, dh } = J;
  while (J.todo.length && J.todo[0] < 0) { const lay = gkLayer(PT.b, -J.todo.shift()); if (lay) { g.fillStyle = lay.pat; g.fillRect(x0, y0, size, size); } } // whole-tile layers, in order
  if (J.todo.length) {
    const li = J.todo.shift(), lay = gkLayer(PT.b, li + 1);
    if (!lay) return false;
    const px = g.canvas.width, sc = gkScratch(px), s = sc.getContext('2d', { willReadFrequently: true }); s.imageSmoothingEnabled = true; s.imageSmoothingQuality = 'low';
    s.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); s.globalAlpha = 1;
    s.globalCompositeOperation = 'copy'; s.drawImage(K.wt[li], sx, sy, sw, sh, dx, dy, dw, dh);          // alpha = weight
    s.globalCompositeOperation = 'lighter'; s.fillStyle = lay.mask; s.fillRect(x0, y0, size, size);      // + blend height
    s.setTransform(1, 0, 0, 1, 0, 0);                                                                     // alpha ^ 32 through a table: a crisp edge that follows the material's own relief
    { const id = s.getImageData(0, 0, px, px), d = id.data, lut = PT.b === 'frost' && li === 0 ? GK_LUT16 : GK_LUT32; for (let q = 3, n = d.length; q < n; q += 4) d[q] = lut[d[q]]; s.putImageData(id, 0, 0); }
    s.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); s.globalCompositeOperation = 'source-in'; s.fillStyle = lay.pat; s.fillRect(x0, y0, size, size);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(sc, 0, 0); g.restore();
    return false;
  }
  g.save(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = 'overlay';
  g.drawImage(K.shade, sx, sy, sw, sh, dx, dy, dw, dh); g.restore();
  J.done = true;
  return true;
}
function gkTile(g, w, PT, x0, y0, size, k) {
  const J = gkTileJob(g, w, PT, x0, y0, size, k);
  while (!gkTileStep(J));
  return true;
}

/* ===================== fissures (the planet's "lava cracks") =====================
   Geometry: crackJag (07-art) gives the fracture lines; gkCrackShape gives each vertex a half-width (narrow seams that open
   into pockets, branches taper to nothing). Baked into the ground tiles: a stained shoulder, the opening with its sun-facing
   wall lit and the near wall in shadow, and a dim hot floor in the pockets. Live: only the pockets' glow, added, breathing. */
const GK_CRACK = { // per biome: shoulder stain, lit wall, depth, how strongly the floor glows (baked, live)
  hive:  { stain: '18,12,6',  wall: '#6a5440', deep: '#0b0805', glow: 0.5,  live: 0.3, hot: '150,160,48', core: '226,232,140' },   // sulphur seep
  ash:   { stain: '8,5,4',    wall: '#5e3a2a', deep: '#0a0504', glow: 0.95, live: 0.5, hot: '255,84,14', core: '255,224,160' },   // lava
  frost: { stain: '50,70,92', wall: '#a9c3d2', deep: '#0f2230', glow: 0.55, live: 0.16, hot: '64,128,170', core: '170,214,236' },  // a crevasse in blue ice
};
function gkCrackShape(cr) {
  if (cr.gk) return cr.gk;
  const J = crackJag(cr), hv = (a, b) => { const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return h - Math.floor(h); };
  const vn = (t, sd) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return hv(i, sd) * (1 - u) + hv(i + 1, sd) * u; };
  const out = [];
  J.forEach((l, li) => { const n = l.length / 2, hw = new Float32Array(n), nx = new Float32Array(n), ny = new Float32Array(n), sd = cr.ph * 7 + li * 5.3; let run = 0;
    for (let j = 0; j < n; j++) {
      const a = Math.max(0, j - 1), b = Math.min(n - 1, j + 1), dx = l[b * 2] - l[a * 2], dy = l[b * 2 + 1] - l[a * 2 + 1], d = Math.hypot(dx, dy) || 1;
      if (j) run += Math.hypot(l[j * 2] - l[j * 2 - 2], l[j * 2 + 1] - l[j * 2 - 1]);
      const t = j / (n - 1), taper = li ? Math.pow(1 - t, 0.8) * 0.62 : Math.min(1, t * 9, (1 - t) * 9), pk = vn(run / 34, sd), pocket = pk * pk * (3 - 2 * pk);
      hw[j] = taper * (0.9 + pocket * pocket * 5.2 + vn(run / 5, sd + 3) * 0.9); nx[j] = -dy / d; ny[j] = dx / d;
    }
    out.push({ l, n, hw, nx, ny }); });
  cr.gk = out;
  // the glowing floor as one path (live pass)
  const P = new Path2D(); for (const q of out) gkCrackPoly(P, q, 1, 0, 0, true); cr.gkGlow = P;
  return out;
}
function gkCrackPoly(g, q, sc, ox, oy, floor) { // one branch as a closed ribbon; floor: only the part wider than a seam, narrowed
  const { l, n, hw, nx, ny } = q; let open = false;
  for (let pass = 0; pass < 2; pass++) for (let jj = 0; jj < n; jj++) {
    const j = pass ? n - 1 - jj : jj, w = floor ? Math.max(0, hw[j] - 1.7) * 0.62 : hw[j] * sc, sg = pass ? -1 : 1, x = l[j * 2] + ox + nx[j] * w * sg, y = l[j * 2 + 1] + oy + ny[j] * w * sg;
    if (!open) { g.moveTo(x, y); open = true; } else g.lineTo(x, y);
  }
  g.closePath();
}
function gkCrackBake(g, w, cr) {
  const S = GK_CRACK[paintBiomeOf(w)] || GK_CRACK.hive, Q = gkCrackShape(cr), pal = w.pal;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  const line = () => { g.beginPath(); for (const q of Q) { g.moveTo(q.l[0], q.l[1]); for (let k = 2; k < q.l.length; k += 2) g.lineTo(q.l[k], q.l[k + 1]); } };
  line(); g.strokeStyle = 'rgba(' + S.stain + ',.07)'; g.lineWidth = 30; g.stroke(); g.strokeStyle = 'rgba(' + S.stain + ',.12)'; g.lineWidth = 17; g.stroke(); g.strokeStyle = 'rgba(' + S.stain + ',.2)'; g.lineWidth = 8; g.stroke(); // stained, broken shoulders
  g.beginPath(); for (const q of Q) gkCrackPoly(g, q, 1.25, 0.9, 1.1); g.fillStyle = 'rgba(255,248,235,.2)'; g.fill();     // a sliver of lit ground on the far lip
  g.beginPath(); for (const q of Q) gkCrackPoly(g, q, 1.25, -0.7, -0.9); g.fillStyle = 'rgba(0,0,0,.35)'; g.fill();         // the near lip falls away into shadow
  g.beginPath(); for (const q of Q) gkCrackPoly(g, q, 1, 0, 0); g.fillStyle = S.wall; g.fill(); g.clip();                   // the opening: its sun-facing wall...
  g.beginPath(); for (const q of Q) gkCrackPoly(g, q, 1.05, -1.5, -1.9); g.fillStyle = S.deep; g.fill();                    // ...and the dark below
  g.beginPath(); for (const q of Q) gkCrackPoly(g, q, 0.5, -0.7, -0.9); g.fillStyle = S.deep; g.fill();
  g.translate(-0.5, -0.65);
  g.beginPath(); for (const q of Q) gkCrackPoly(g, q, 1, 0, 0, true); g.fillStyle = 'rgba(' + S.hot + ',' + S.glow * 0.55 + ')'; g.fill(); // hot floor in the pockets
  g.lineWidth = 0.9; g.strokeStyle = 'rgba(' + S.core + ',' + S.glow * 0.5 + ')'; g.beginPath();
  for (const q of Q) { let on = false; for (let j = 0; j < q.n; j++) { if (q.hw[j] > 3.4) { if (on) g.lineTo(q.l[j * 2], q.l[j * 2 + 1]); else { g.moveTo(q.l[j * 2], q.l[j * 2 + 1]); on = true; } } else on = false; } }
  g.stroke();
  g.restore();
}
function gkCrackLive(w, cr) {
  const S = GK_CRACK[paintBiomeOf(w)] || GK_CRACK.hive; if (!cr.gkGlow) gkCrackShape(cr);
  const pulse = 0.7 + 0.3 * Math.sin(G.t * 1.6 + cr.ph);
  ctx.save(); ctx.translate(-0.5, -0.65); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(' + S.hot + ',' + S.live * pulse + ')'; ctx.fill(cr.gkGlow); ctx.restore();
}
