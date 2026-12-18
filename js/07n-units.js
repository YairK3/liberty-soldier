/* Soldier, Tithe machines and player vehicles: extra unit rendering for the AAA pass (loaded after the painted-art files, before 08-fx). */

/* ===================== unit sprite cache (UC) =====================
   Drawing a big atlas cell rotated and scaled is the most expensive thing a 2D canvas does (every pixel is filtered; in software
   raster a rotated cell costs ~20x an unscaled, pixel-aligned copy). Units are drawn from 32-angle atlases with a small remaining
   rotation, so UC keeps each (atlas cell, size on screen, rotation step) once, already rotated and scaled to device pixels and
   cropped to the cell's opaque part, in a small canvas of its own, and draws it with an unrotated, unscaled drawImage at a whole
   device pixel. The rotation step is fine enough that the outermost pixel moves at most UC.STEP px between steps, so turning looks
   the same. ucBegin(g) reads g's transform (it must be a uniform scale + translate, like the world camera); ucDraw returns false
   when it can't help (other transforms, huge sprites, the per-frame build budget spent) and the caller draws the old way. */
const UC = { f: 0, t: -1, built: 0, budget: 48, crops: 0, STEP: 1, a: 1, e: 0, f2: 0, ok: false, g: null, maxSide: 400,
  all: new Map(), px: 0, maxPx: 24e6, free: [], seq: 0, maps: new Set(), prune: 0, win: 40, hits: 0, miss: 0, off: false }; // UC.off = true in the console: draw everything the direct way (A/B)
function ucTick() {
  if (G.t === UC.t) return;
  UC.t = G.t; UC.f++; UC.built = 0; UC.crops = 0;
  if (UC.px > UC.maxPx) ucEvict();
  if (++UC.prune >= 180) { UC.prune = 0; for (const m of UC.maps) { for (const [k, e] of m) if (!e.cv && e.f < UC.f - UC.win) m.delete(k); if (!m.size) UC.maps.delete(m); } } // forget one-off requests
}
/* over budget: drop sprites not drawn in the last two frames, oldest first, down to 85% */
function ucEvict() {
  for (const [id, e] of UC.all) {
    if (UC.px <= UC.maxPx * 0.85) break;
    if (e.u >= UC.f - 2) continue;
    UC.all.delete(id); e.m.delete(e.k); UC.px -= e.cv.width * e.cv.height;
    if (UC.free.length < 64) UC.free.push(e.cv); else e.cv.width = 0;
  }
}
/* read g's transform; false unless it is a similarity (uniform scale, rotation, translation; no mirror or skew) */
function ucBegin(g) {
  ucTick();
  const m = g.getTransform(), k = Math.hypot(m.a, m.b);
  UC.g = g;
  UC.ok = !UC.off && !g.gl && k > 0 && Math.abs(m.a - m.d) < 1e-6 * k && Math.abs(m.b + m.c) < 1e-6 * k;
  UC.a = k; UC.ma = m.a; UC.mb = m.b; UC.e = m.e; UC.f2 = m.f; UC.rot = Math.atan2(m.b, m.a);
  return UC.ok;
}
/* opaque bounds of every C x C cell of an atlas (fractions of the cell, padded), measured once on a quarter-size copy */
function ucCrop(im, C, th) {
  const t = im.__ucc || (im.__ucc = {});
  const ck = C * 16 + (th || 0);
  if (ck in t) return t[ck];
  if (!(im instanceof HTMLImageElement) || !im.naturalWidth || UC.crops >= 1) return null;
  UC.crops++;
  const cols = Math.round(im.naturalWidth / C), rows = Math.round(im.naturalHeight / C), q = Math.min(0.25, 64 / C), c = Math.max(4, Math.round(C * q));
  const cv = document.createElement('canvas'); cv.width = cols * c; cv.height = rows * c;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
  g.drawImage(im, 0, 0, cols * C, rows * C, 0, 0, cols * c, rows * c);
  const d = g.getImageData(0, 0, cv.width, cv.height).data, out = new Float32Array(cols * rows * 4);
  for (let j = 0; j < cols * rows; j++) {
    const ox = (j % cols) * c, oy = ((j / cols) | 0) * c; let x0 = c, y0 = c, x1 = -1, y1 = -1;
    for (let y = 0; y < c; y++) for (let x = 0; x < c; x++) if (d[((oy + y) * cv.width + ox + x) * 4 + 3] > (th || 0)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const o = j * 4;
    if (x1 < 0) { out[o] = out[o + 1] = 0.5; out[o + 2] = out[o + 3] = 0.5; continue; } // empty cell
    out[o] = Math.max(0, (x0 - 1) / c); out[o + 1] = Math.max(0, (y0 - 1) / c); out[o + 2] = Math.min(1, (x1 + 2) / c); out[o + 3] = Math.min(1, (y1 + 2) / c);
  }
  cv.width = cv.height = 0;
  return (t[ck] = { cols, b: out });
}
/* Draw cell (sx, sy, C x C; `cell` = its index in a C-sized grid) of `im` as a sw x sh world-unit rectangle centred on world point
   (wx, wy), rotated by `ang`. sil: a white silhouette of it (the hurt flash). Uses the g given to ucBegin; returns false when the
   caller must draw it itself. */
function ucDraw(im, cell, sx, sy, C, sw, sh, ang, wx, wy, sil, step) {
  if (!UC.ok) return false;
  const k = UC.a, wp = sw * k, hp = sh * k;
  if (wp > UC.maxSide || hp > UC.maxSide || wp < 1 || hp < 1) return false;
  const cr = ucCrop(im, C, step > 2 ? 3 : 0); let u0 = 0, v0 = 0, u1 = 1, v1 = 1;
  if (cr) { const o = cell * 4; u0 = cr.b[o]; v0 = cr.b[o + 1]; u1 = cr.b[o + 2]; v1 = cr.b[o + 3]; if (u1 <= u0) return true; }
  // rotation step: the farthest opaque pixel moves at most UC.STEP px between steps
  const ex = Math.max(Math.abs(u0 - 0.5), Math.abs(u1 - 0.5)) * wp, ey = Math.max(Math.abs(v0 - 0.5), Math.abs(v1 - 0.5)) * hp;
  const n = Math.min(2048, Math.max(32, Math.ceil(TAU * Math.hypot(ex, ey) / (step || UC.STEP) / 32) * 32));
  ang += UC.rot; // the frame's own turn (Tithe bodies are drawn inside a frame rotated by the unit's heading)
  let q = Math.round(ang / TAU * n) % n; if (q < 0) q += n;
  const W2 = Math.round(wp) * 2, H2 = Math.round(hp) * 2, key = ((cell * 4096 + q + (sil ? 2048 : 0)) * 4096 + W2) * 4096 + H2;
  const map = im.__uc || (im.__uc = new Map());
  let e = map.get(key);
  if (!e || !e.cv) { // not built: build it now while there is room (or on a second request when the cache is full)
    UC.miss++;
    if (!e) { e = { cv: null, f: UC.px < UC.maxPx ? UC.f - 1 : UC.f }; map.set(key, e); UC.maps.add(map); }
    if (e.f === UC.f || e.f < UC.f - UC.win || UC.built >= UC.budget) { e.f = UC.f; return false; }
    const wq = W2 / 2, hq = H2 / 2;
    if (!ucBuild(e, im, sx + u0 * C, sy + v0 * C, (u1 - u0) * C, (v1 - v0) * C, (u0 - 0.5) * wq, (v0 - 0.5) * hq, (u1 - u0) * wq, (v1 - v0) * hq, q / n * TAU, sil)) { e.f = UC.f; return false; }
    e.m = map; e.k = key; UC.all.set(++UC.seq, e);
  } else UC.hits++;
  e.u = UC.f;
  const g = UC.g;
  g.setTransform(1, 0, 0, 1, 0, 0);
  const ma = UC.ma, mb = UC.mb;
  g.drawImage(e.cv, Math.round(ma * wx - mb * wy + UC.e - e.ox), Math.round(mb * wx + ma * wy + UC.f2 - e.oy));
  g.setTransform(ma, mb, -mb, ma, UC.e, UC.f2);
  return true;
}
/* drawImage(im, sx, sy, sw, sh, dx, dy, dw, dh) in the current frame of the context given to ucBegin, through the cache: the sprite
   turns about the frame's origin. id = a small whole number naming this source rect within im (with its dx, dy). lazy: build only once it is asked for
   again (for things that turn all the time, like the soldier's aim). */
function ucRect(im, id, sx, sy, sw, sh, dx, dy, dw, dh, step, lazy) {
  if (!UC.ok) return false;
  const k = UC.a, ex = Math.max(Math.abs(dx), Math.abs(dx + dw)) * k, ey = Math.max(Math.abs(dy), Math.abs(dy + dh)) * k;
  if (dw * k > UC.maxSide || dh * k > UC.maxSide || dw * k < 1 || dh * k < 1) return false;
  const n = Math.min(2048, Math.max(32, Math.ceil(TAU * Math.hypot(ex, ey) / (step || UC.STEP) / 32) * 32));
  let q = Math.round(UC.rot / TAU * n) % n; if (q < 0) q += n;
  const W2 = Math.round(dw * k * 2), H2 = Math.round(dh * k * 2), key = ((id * 4096 + q) * 4096 + W2) * 4096 + H2;
  const map = im.__ucr || (im.__ucr = new Map());
  let e = map.get(key);
  if (!e || !e.cv) {
    UC.miss++;
    if (!e) { e = { cv: null, f: UC.px < UC.maxPx && !lazy ? UC.f - 1 : UC.f }; map.set(key, e); UC.maps.add(map); }
    if (e.f === UC.f || e.f < UC.f - UC.win || UC.built >= UC.budget) { e.f = UC.f; return false; }
    const r = W2 / 2 / dw; // device px per unit, after rounding the width
    if (!ucBuild(e, im, sx, sy, sw, sh, dx * r, dy * r, W2 / 2, H2 / 2, q / n * TAU, false)) { e.f = UC.f; return false; }
    e.m = map; e.k = key; UC.all.set(++UC.seq, e);
  } else UC.hits++;
  e.u = UC.f;
  const g = UC.g;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(e.cv, Math.round(UC.e - e.ox), Math.round(UC.f2 - e.oy));
  g.setTransform(UC.ma, UC.mb, -UC.mb, UC.ma, UC.e, UC.f2);
  return true;
}
/* render source rect (sx, sy, sw, sh) into the device-pixel rect (dx, dy, dw, dh) around the pivot, turned by a, into e's canvas */
function ucBuild(e, im, sx, sy, sw, sh, dx, dy, dw, dh, a, sil) {
  UC.built++;
  const c = Math.cos(a), s = Math.sin(a);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < 4; i++) { const px = dx + (i & 1 ? dw : 0), py = dy + (i & 2 ? dh : 0), rx = c * px - s * py, ry = s * px + c * py;
    if (rx < x0) x0 = rx; if (rx > x1) x1 = rx; if (ry < y0) y0 = ry; if (ry > y1) y1 = ry; }
  const ox = 1 - Math.floor(x0), oy = 1 - Math.floor(y0), w = Math.ceil(x1) + ox + 1, h = Math.ceil(y1) + oy + 1;
  const cv = UC.free.pop() || document.createElement('canvas'); cv.width = w; cv.height = h; // setting the size also clears it
  const g = cv.getContext('2d');
  g.setTransform(c, s, -s, c, ox, oy);
  g.drawImage(im, sx, sy, sw, sh, dx, dy, dw, dh);
  if (sil) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); }
  e.cv = cv; e.ox = ox; e.oy = oy; UC.px += w * h;
  return true;
}
/* the whole cache, for tests and debugging */
function ucStats() { return { entries: UC.all.size, MiB: +(UC.px * 4 / 1048576).toFixed(1), hits: UC.hits, miss: UC.miss }; }
function ucClear() { for (const e of UC.all.values()) { e.m.delete(e.k); e.cv.width = 0; } UC.all.clear(); UC.px = 0; UC.free.length = 0; for (const m of UC.maps) m.clear(); UC.maps.clear(); }
/* draw cell (sx, sy, C x C) of im into the rectangle (dx, dy, dw, dh) like drawImage, but only its opaque part (same pixels, less
   area to filter): the direct path for anything UC doesn't hold */
function ucCell(g, im, cell, sx, sy, C, dx, dy, dw, dh, th) {
  const cr = im.__ucc && (im.__ucc[C * 16 + (th || 0)]);
  if (!cr) { g.drawImage(im, sx, sy, C, C, dx, dy, dw, dh); return; }
  const o = cell * 4, u0 = cr.b[o], v0 = cr.b[o + 1], u1 = cr.b[o + 2], v1 = cr.b[o + 3];
  if (u1 <= u0) return;
  g.drawImage(im, sx + u0 * C, sy + v0 * C, (u1 - u0) * C, (v1 - v0) * C, dx + u0 * dw, dy + v0 * dh, (u1 - u0) * dw, (v1 - v0) * dh);
}
