/* 2.5D terrain: the ground with real relief (docs/aaa/terrain25.md). Only runs while V25.on on a planet that has a kit; the top-down view
   never calls into it. Loaded after 07n and before the 08 files.

   T25_KITS holds one kit per biome (pal.deco): its materials, the material part of the ground shader, its sprite sheets and its hooks.
   The ash kit is at the end of this file, its ground shader in 07o-ash25.js; hive and frost live in 07o-hive25.js and 07o-frost25.js. Only the current planet's kit is
   in memory (t25GL; sheets: 08i-art25).

   The ground is still drawn as cached 256-unit tiles by drawGround (07-art), with its scheduling. What changes is how a tile is made:
   t25TileJob renders it on a WebGL2 canvas of its own. For every pixel the shader walks the camera's view ray down onto the height
   field, so cliffs show their faces and lips, trenches and craters have a near and a far side, and things behind a cliff are hidden
   by it. It then picks materials (volcanic grit, ash drifts, basalt slabs, scree, cut earth, cliff rock, lava) by slope, height and
   noise, and lights them with V25.SUN, terrain shadows and ambient occlusion. A tile lives in the squashed ground frame: its pixel
   (x, y') shows whichever surface point projects to y' = y - z * KZ / KY.

   With the WebGL renderer all of this happens in GLX's own context (t25GStep): a tile is a set of GLX surfaces, the shader's result is copied
   into them on the GPU, decals and later marks are drawn as sprites, and a crater redraws only the rectangle it changed. Nothing goes through a
   2D canvas except the small material masks, once per tile. The Canvas 2D renderer keeps t25TileStep's own context and canvases.

   Per tile: cv (colour), nh (view-space normal and height for the light pass, 08y), em (molten light on black, drawn live so it breathes),
   oc (colour cut out where the surface hides ground behind it) and strips: pieces of oc that go through the depth queue, so units
   behind a cliff are covered and units on top of it are not.

   Heights: w.h25 (js/04j-height.js) says what the ground is in play. t25Field rebuilds the same shapes at 2 units per texel with
   ragged edges and a talus foot; craters dug at run time arrive through window.h25Changed. */
const T25R = {
  F: 2,                 // world units per texel of the fine height field
  gl: null, cv: null, prog: null, kit: null, bad: false, tex: {}, w: null, hf: null, dirty: [], K: 0,
};
/* A kit (all hooks optional unless said otherwise; `near(x, y, r)` = touches the tile, `g` / `m` = canvases in plain ground coordinates):
     mats       8 material names, files t25/m-<name>(.webp, -n.webp); mats[0] also shows under a tile that is still baking   (required)
     extra      more files the ground needs before it is ready;  heat: a grey sheet for uHeat (repeats), or null
     glsl       the material part of the shader; reads and sets the variables listed at T25_FS_A                         (required)
     fns        GLSL functions placed before main();  post: GLSL run on the lit colour `col` (sh, ao, nd, hv, N, alb, p, z in scope)
     lit        { sun: [r, g, b], sunK, sky: [r, g, b], skyK, bounce: [r, g, b], bounceK } light on the ground
     region(w)            the lie of the land: { cell, off, dir: [x, y], nx, ny, layers: [Uint8Array RGBA, Uint8Array RGBA] }, seen in the shader as rg, rg2 (smooth) or
                          reg(p, layer). Decide there what covers 500 to 1500 units, and use it in field() too, so shape and material agree
     steep      [from, to, from, to]: the slope where ground turns into wall, over 12 and over 3 units (default 2.2, 4.5, 1.2, 2.6)
     masks(w, m, near)    draws what steers the materials: r, g, b of mk (additive, 'lighter'); masks2(w, m, near) = r, g, b of mk2
     decals(w, g, near)   flat things on the ground, after the nest floor and under the shadows; shadows(w, g, near) after the shared shadows
     emits(w, near)       true when the tile has light of its own (em);  emK: its strength (default 1)
     field(w, f, box)     last word on the fine height field (looks only: a few units at most); box(x0, y0, x1, y1, fn(x, y, k)), f.H[k]
     sheets     names in T25S to load                                                                                      (required)
     skin(w, rk, pick)    a rock's look { n, i, k, h, glow };  deco(w, flat) = { trees, litter }: items { x, y, i, k, n: sheet, r, h, glow }
     queue(w, vis), live(w, vis)   standing things of its own (v25Put) / flat live things after the tiles
     lights(L, gg, w, vis, up)     replaces the light of cracks and pools;  rockLight: colour of glowing rocks
     nest       { hole, stalk, ...: other sheets for the shared hive, floor: 't25/...' (with -n), floorTint: [r, g, b], light: 'r,g,b' }
     plateaus, trenches   how many of each at least (default 3) */
const T25_KITS = {};
const t25KitOf = w => w && w.pal && T25_KITS[w.pal.deco] || null;
T25R.K = V25.KZ / Math.max(V25.KY, 1e-6); // how far up the ground frame one unit of height moves a point
const t25Name = n => 't25/m-' + n;
const t25FloorName = kit => kit.nest && kit.nest.floor || 't25/floor';
const t25Hives = w => !w || !w.nests || w.nests.some(n => !n.fab && !n.spire); // does this mission have a hive?
function t25Files(kit, w) { // what the ground needs; the hive's floor only where there is one
  if (!kit.files) { const f = kit.files = [...(kit.extra || [])]; if (kit.heat) f.unshift(kit.heat); for (const m of kit.mats) f.push(t25Name(m), t25Name(m) + '-n'); kit.filesN = [t25FloorName(kit), t25FloorName(kit) + '-n', ...f]; }
  return t25Hives(w) ? kit.filesN : kit.files;
}
function t25World(w) { return V25.on && !!t25KitOf(w) && paintOn(); }
/* everything the tiles need is here (the loading screen waits for the files; a missing one keeps the old ground) */
function t25Ready(w) {
  if (!t25World(w) || T25R.bad) return false;
  const kit = t25KitOf(w); let ok = true; for (const n of t25Files(kit, w)) if (!pimg(n)) ok = false;
  return ok && t25GL(kit);
}

/* the drop into a 2.5D world is held while its ground art loads (11-main), 30 s at most */
function t25Waiting(w, dt) {
  if (!t25World(w) || T25R.bad || t25Ready(w) || T25R.bad || t25Files(t25KitOf(w), w).some(n => PAINT.img[n] && PAINT.img[n].bad)) return false;
  if (T25R.waitW !== w) { T25R.waitW = w; T25R.waitT = 0; }
  return (T25R.waitT += dt) < 30;
}

/* ---------- the fine height field ---------- */
const t25Hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function t25Noise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = t25Hash(xi, yi), b = t25Hash(xi + 1, yi), c = t25Hash(xi, yi + 1), d = t25Hash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
/* the shader's own noise, to the bit (hash, vn, fb of T25_FS_A): what field() raises, the shader can find again */
const t25GHash = (x, y) => { let h = Math.imul(x + 32768, 374761393) + Math.imul(y + 32768, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) & 0xffffff) / 16777215; };
function t25GVn(x, y) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = t25GHash(xi, yi), b = t25GHash(xi + 1, yi), c = t25GHash(xi, yi + 1), d = t25GHash(xi + 1, yi + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function t25GFb(x, y) { let a = 0.8 * x - 0.6 * y, b = 0.6 * x + 0.8 * y, v = 0, t; const w0 = t25GVn(a * 1.3 + 71, b * 1.3 + 71), w1 = t25GVn(a * 1.3 + 13, b * 1.3 + 13); a += (w0 - 0.5) * 0.9; b += (w1 - 0.5) * 0.9; v = t25GVn(a, b) * 0.5;
  for (const [m, o, k] of [[2.03, 17, 0.27], [2.02, 5, 0.15], [2.02, 31, 0.08]]) { t = (0.8 * a - 0.6 * b) * m + o; b = (0.6 * a + 0.8 * b) * m + o; a = t; v += t25GVn(a, b) * k; } return v; }
const t25Sm = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
function t25Seg(x, y, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - ax - dx * t, y - ay - dy * t); }
function t25Poly(x, y, p, closed) { // distance to an outline; for a closed one negative outside, positive inside
  let m = 1e9, ins = false; const n = p.length;
  for (let i = 0, j = n - 1; i < n; j = i++) { if (!closed && i === 0) continue; m = Math.min(m, t25Seg(x, y, p[j][0], p[j][1], p[i][0], p[i][1]));
    if (closed && (p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) ins = !ins; }
  return closed && !ins ? -m : m;
}
function t25Field(w) {
  if (w.t25f) return w.t25f;
  const F = T25R.F, nx = Math.ceil(w.W / F) + 1, ny = Math.ceil(w.H / F) + 1, H = new Float32Array(nx * ny), hf = w.h25;
  const f = w.t25f = { nx, ny, H, src: hf || null };
  if (!hf) return f;
  const box = (x0, y0, x1, y1, fn) => { for (let gy = Math.max(0, Math.floor(y0 / F)); gy <= Math.min(ny - 1, Math.ceil(y1 / F)); gy++) for (let gx = Math.max(0, Math.floor(x0 / F)); gx <= Math.min(nx - 1, Math.ceil(x1 / F)); gx++) fn(gx * F, gy * F, gx + gy * nx); };
  for (const c of hf.cliffs) box(c.bb[0] - 26, c.bb[1] - 26, c.bb[2] + 26, c.bb[3] + 26, (x, y, k) => {
    const d = t25Poly(x, y, c.pts, true); if (d < -26) return;
    // ragged edge: buttresses, then columns, then chips (kept within the 8-unit gameplay cells)
    const e = d < 14 ? d + (t25Noise(x / 34, y / 34) - 0.5) * 11 + (t25Noise(x / 11 + 40, y / 11) - 0.5) * 6 + (t25Noise(x / 4.5, y / 4.5 + 70) - 0.5) * 2.2 : d;
    const talus = 7 * Math.pow(Math.max(0, 1 + (e + 1) / 20), 2) * (0.35 + 0.65 * t25Noise(x / 19 + 9, y / 19)); // rubble banked against the foot
    const top = c.h * t25Sm(-2.2, 2.6, e);
    H[k] = Math.max(H[k], e > 2.6 ? top : Math.max(top, e > -21 ? Math.min(talus, 7) : 0)); });
  for (const r of hf.ramps) { const ux = Math.cos(r.ang), uy = Math.sin(r.ang), L = Math.hypot(r.ex + ux * 6 - r.ox, r.ey + uy * 6 - r.oy), R = L + r.w;
    box(r.x - R, r.y - R, r.x + R, r.y + R, (x, y, k) => { const px = x - r.ox, py = y - r.oy, al = px * ux + py * uy, ac = Math.abs(-px * uy + py * ux) + (t25Noise(x / 13, y / 13 + 30) - 0.5) * 7;
      if (al < 0 || al > L + 10 || ac > r.w / 2 + 14) return; const h = r.h * Math.min(1, al / L);
      H[k] = Math.max(H[k], h * t25Sm(r.w / 2 + 12, r.w / 2 - 3, ac)); }); } // the flanks slump instead of ending in a wall
  for (const t of hf.trenches) { const half = t.w / 2, side = Math.max(t.d * 0.6, half * 0.55); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of t.pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    box(x0 - half - 14, y0 - half - 14, x1 + half + 14, y1 + half + 14, (x, y, k) => { const d = t25Poly(x, y, t.pts, false) + (t25Noise(x / 24, y / 24 + 11) - 0.5) * 8 + (t25Noise(x / 7, y / 7) - 0.5) * 2.5; if (d >= half + 12) return;
      if (d >= half) { if (H[k] >= 0) H[k] += 2.6 * Math.sin((d - half) / 12 * Math.PI); return; } // a low bank of spoil along the rim
      const s = t25Sm(0, 1, (half - d) / side); H[k] = Math.min(H[k], -t.d * s); }); }
  for (const c of w.craters || []) { const d = Math.min(12, c.r * 0.14); if (d > 2) t25Bowl(f, c.x, c.y, c.r, d, true); }
  for (const c of hf.craters) t25Bowl(f, c.x, c.y, c.r, c.d, true);
  const kit = t25KitOf(w); if (kit && kit.field) kit.field(w, f, box);
  return f;
}
function t25Bowl(f, x, y, r, d, rim) { // the same bowl as h25Bowl, with a broken rim
  const F = T25R.F, R = r * 1.3, { nx, ny, H } = f, x0 = Math.max(0, Math.floor((x - R) / F)), y0 = Math.max(0, Math.floor((y - R) / F)), x1 = Math.min(nx - 1, Math.ceil((x + R) / F)), y1 = Math.min(ny - 1, Math.ceil((y + R) / F));
  for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) { const px = gx * F, py = gy * F, k = gx + gy * nx, t = Math.hypot(px - x, py - y) / r + (t25Noise(px / (r * 0.3), py / (r * 0.3)) - 0.5) * 0.14;
    if (t < 1) H[k] = Math.max(-70, H[k] - d * (1 - t * t)); else if (rim && t < 1.3) H[k] += d * 0.24 * Math.sin((t - 1) / 0.3 * Math.PI) * (0.5 + t25Noise(px / 9, py / 9)); }
  return [x0, y0, x1, y1];
}
function t25At(w, x, y) { // height of the drawn surface
  const f = t25Field(w), F = T25R.F, fx = Math.max(0, Math.min(f.nx - 1.001, x / F)), fy = Math.max(0, Math.min(f.ny - 1.001, y / F)), gx = fx | 0, gy = fy | 0, u = fx - gx, v = fy - gy, k = gx + gy * f.nx, H = f.H;
  return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + f.nx] * (1 - u) + H[k + f.nx + 1] * u) * v;
}
/* a crater was dug: batched, one update a frame (t25Tick) */
if (V25.on) window.h25Changed = function (x, y, r) { const hf = G.world && G.world.h25; if (hf && hf.craters.length) T25R.dirty.push(hf.craters[hf.craters.length - 1]); };
function t25Tick(w) {
  if (!T25R.dirty.length) return;
  if (t25Gpu()) return t25GTick(w);
  const f = t25Field(w), S = GT.S; let any = null;
  for (const c of T25R.dirty) { const b = t25Bowl(f, c.x, c.y, c.r, c.d, true); any = any ? [Math.min(any[0], b[0]), Math.min(any[1], b[1]), Math.max(any[2], b[2]), Math.max(any[3], b[3])] : b;
    const R = c.r * 1.3 + 70, z = Math.abs(t25At(w, c.x, c.y)) * T25R.K + 12; // shadows and occlusion reach a little past the hole
    for (const t of GT.map.values()) if (t.x25 && (t.tx + 1) * S > c.x - R && t.tx * S < c.x + R && (t.ty + 1) * S > c.y - R - z && t.ty * S < c.y + R + z) t.stale = true;
    if (GT.job && GT.job.t25) GT.job.stale = true; }
  T25R.dirty.length = 0;
  if (T25R.w === w && T25R.gl) t25Upload(w, any);
}

/* ---------- WebGL ---------- */
const t25Gpu = () => typeof GLX !== 'undefined' && GLX.on;
function t25GL(kit) { // the context, with this kit's shader and materials in it: GLX's own when the game runs on it
  if (T25R.gl && T25R.kit === kit && !T25R.gl.isContextLost()) return !T25R.arr;
  if (!t25Gpu()) return t25Make(kit); if (GLX.lost) return false;
  if (!T25R.rst) { T25R.rst = true; GLX.onRestore(() => { T25R.gl = T25R.kit = T25R.fbo = T25R.w = T25R.arr = T25R.pk = T25R.pkGL = null; T25R.tex = {}; T25R.ep = (T25R.ep || 0) + 1; GT.w = null; }); }
  let ok = false; GLX.raw(() => { ok = t25Make(kit); }); return ok;
}
function t25Make(kit) {
  if (T25R.gl && T25R.gl.isContextLost()) { T25R.gl = null; T25R.arr = null; T25R.pk = null; T25R.w = null; T25R.tex = {}; T25R.fbo = null; T25R.kit = null; }
  if (T25R.gl && T25R.kit === kit) return !T25R.arr;
  try {
    T25R.arr = null; if (T25R.kit) { const o = T25R.gl; for (const n in T25R.tex) o.deleteTexture(T25R.tex[n]); o.deleteProgram(T25R.prog); o.deleteProgram(T25R.fin); T25R.kit = null; T25R.w = null; T25R.floor = null; T25R.bare = null; } // the last planet's
    if (T25R.gl) T25R.gl = null;
    const cv = T25R.cv = t25Gpu() ? null : T25R.cv && T25R.cv.getContext('webgl2') && !T25R.cv.getContext('webgl2').isContextLost() ? T25R.cv : document.createElement('canvas'), gl = t25Gpu() ? GLX.gl : cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('no WebGL2');
    if (T25R.pkGL !== gl) { T25R.pkGL = gl; T25R.pk = GLX.texpack && (t25Gpu() || !GT_SOFT) ? TexPack(gl) : null; } const pk = T25R.pk;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const link = fs => { const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; };
    const p = link(t25FS(kit)), q = T25R.fin = link(edge25Fin(T25_FS_FIN)); gl.useProgram(q); ['uA', 'uB', 'uC'].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(q, n), 8 + i)); T25R.uq = { uP: gl.getUniformLocation(q, 'uP'), uSun: gl.getUniformLocation(q, 'uSun') };
    T25R.prog = p; T25R.u = {}; T25R.w = null; T25R.tex = {};
    gl.useProgram(p); for (const n of ['uTile', 'uK', 'uZ', 'uSun', 'uFS', 'uWH', 'uMR', 'uRG', 'uRD', 'uMD', 'uShd', 'uSD']) T25R.u[n] = gl.getUniformLocation(p, n); gl.uniform1i(T25R.u.uShd, 11);
    const an = gl.getExtension('EXT_texture_filter_anisotropic');
    const up = (unit, name, srgb) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D_ARRAY, t); return T25R.tex[name] = t; };
    // the material sheets as two texture arrays (colour in sRGB, normal + relief), colour at 2048 px, normals at 1024 to save video memory
    const cvs = document.createElement('canvas'), g = cvs.getContext('2d', { willReadFrequently: false });
    for (const [unit, sfx, fmt, N] of [[0, '', gl.SRGB8_ALPHA8, 2048], [1, '-n', gl.RGBA8, 1024]]) {
      cvs.width = cvs.height = N; g.imageSmoothingQuality = 'high'; up(unit, 'arr' + unit);
      if (!unit && pk) { gl.deleteTexture(T25R.tex.arr0); T25R.tex.arr0 = pk.alloc(N, N, kit.mats.length, true); T25R.arr = { i: 0, at: null, src: null, N }; } // filled below, a slice at a time
      else { gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(N) + 1, fmt, N, N, kit.mats.length);
      kit.mats.forEach((m, i) => { g.globalCompositeOperation = 'copy'; g.drawImage(pimg(t25Name(m) + sfx), 0, 0, N, N); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, N, N, 1, gl.RGBA, gl.UNSIGNED_BYTE, cvs); });
      gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      gl.uniform1i(gl.getUniformLocation(p, unit ? 'uNor' : 'uAlb'), unit); }
    const t2 = (unit, n, rep) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); const w = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE; for (const q of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, q, w); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.uniform1i(gl.getUniformLocation(p, n), unit); return t; };
    T25R.tex.heat = t2(2, 'uHeat', true); if (kit.heat) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, pimg(kit.heat)); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    T25R.tex.h = t2(3, 'uH'); T25R.tex.dec = t2(4, 'uDec'); T25R.tex.mask = t2(5, 'uMask'); if (kit.masks2) T25R.tex.mask2 = t2(6, 'uMask2');
    T25R.tex.reg = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, T25R.tex.reg); gl.uniform1i(gl.getUniformLocation(p, 'uReg'), 7); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, 1, 1, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(8));
    for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, a, b);
    T25R.scr = T25R.scr || [0, 1, 2].map(() => document.createElement('canvas'));
    T25R.gl = gl; T25R.kit = kit; if (T25R.arr) setTimeout(t25ArrStep, 0, T25R.arr); return !T25R.arr;
  } catch (e) { console.warn('2.5D terrain off:', e.message); T25R.bad = true; T25R.gl = null; return false; }
}
/* The colour sheets of the ground as BC7 (js/08y-texpack.js), a quarter of the video memory: each goes up as RGBA8, is encoded into its layer and
   let go. A little per timer tick while the drop waits in the dark; t25Ready says no until the last one is in. Normals stay as they are (BC7 shows on them). */
function t25ArrStep(A) { if (t25Gpu() && GLX.lost) return; if (t25Gpu()) GLX.raw(() => t25ArrStep0(A)); else t25ArrStep0(A); } // GLX shares its context: set its open batch aside
function t25ArrStep0(A) {
  const gl = T25R.gl, pk = T25R.pk, kit = T25R.kit; if (!gl || T25R.arr !== A || gl.isContextLost()) return;
  const ok = pk.ready(); let wait = 8;
  if (ok === null) { T25R.arr = null; T25R.pk = null; GLX.texpack = false; T25R.kit = null; for (const n in T25R.tex) gl.deleteTexture(T25R.tex[n]); T25R.tex = {}; gl.deleteProgram(T25R.prog); gl.deleteProgram(T25R.fin); return; } // not here: the next t25GL takes the plain way
  if (ok && !pk.busy()) {
    gl.activeTexture(gl.TEXTURE0);
    if (!A.at) {
      if (!A.cv) { A.cv = document.createElement('canvas'); A.cv.width = A.cv.height = A.N; }
      const g = A.cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = 'copy'; const im = pimg(t25Name(kit.mats[A.i])); if (!im) { setTimeout(t25ArrStep, 50, A); return; } g.drawImage(im, 0, 0, A.N, A.N);
      if (!A.src) { A.src = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, A.src); gl.texStorage2D(gl.TEXTURE_2D, pk.levels(A.N, A.N), gl.SRGB8_ALPHA8, A.N, A.N); }
      gl.bindTexture(gl.TEXTURE_2D, A.src); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, A.cv); gl.generateMipmap(gl.TEXTURE_2D); A.at = { l: 0, x: 0, y: 0 };
    } else if (!pk.step(A.src, T25R.tex.arr0, A.N, A.N, A.at, 32768, A.i, true)) { A.at = null; A.i++; wait = 0; }
    if (A.i === kit.mats.length) { gl.deleteTexture(A.src); T25R.arr = null; }
    pk.mark(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(T25R.prog); gl.bindTexture(gl.TEXTURE_2D_ARRAY, T25R.tex.arr0);
  }
  if (T25R.arr) setTimeout(t25ArrStep, wait, A);
}
function t25Upload(w, r) { if (t25Gpu()) GLX.raw(() => t25Upload0(w, r)); else t25Upload0(w, r); } // the height field (or the texel rectangle r of it) to the GPU
function t25Upload0(w, r) {
  const gl = T25R.gl, f = t25Field(w); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, T25R.tex.h);
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH, f.nx);
  if (!r) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, f.nx, f.ny, 0, gl.RED, gl.FLOAT, f.H);
  else { gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, r[0]); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, r[1]); gl.texSubImage2D(gl.TEXTURE_2D, 0, r[0], r[1], r[2] - r[0] + 1, r[3] - r[1] + 1, gl.RED, gl.FLOAT, f.H); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); }
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); if (T25R.w === w) return; T25R.w = w;
  const kit = t25KitOf(w), M = T25R.reg = kit.region ? kit.region(w) : null; if (!M) return; // the lie of the land, once per world
  gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, T25R.tex.reg); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.RGBA8, M.nx, M.ny, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  M.layers.forEach((d, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, M.nx, M.ny, 1, gl.RGBA, gl.UNSIGNED_BYTE, d));
}
function t25First(gl, px) { // where the first pass goes: the tile with T25R.ap pixels round it
  const n1 = T25R.px1 = px + T25R.ap * 2; T25R.fb1 = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T25R.fb1); // the first pass: colour + share of direct sun, normal + height + fine relief, own light + what hides ground
  T25R.t1 = [0, 1, 2].map(i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE8 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, n1, n1); for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); return t; });
  gl.drawBuffers([0, 1, 2].map(i => gl.COLOR_ATTACHMENT0 + i));
}
function t25Targets(px) {
  const gl = T25R.gl; if (T25R.fbo && T25R.px === px) return;
  if (T25R.fbo) { gl.deleteFramebuffer(T25R.fb1); T25R.t1.forEach(t => gl.deleteTexture(t)); gl.deleteFramebuffer(T25R.fbo); T25R.rb.forEach(b => gl.deleteRenderbuffer(b)); T25R.rd.forEach(b => gl.deleteFramebuffer(b)); }
  T25R.px = px; T25R.cv.width = T25R.cv.height = px; T25R.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T25R.fbo); T25R.rb = []; T25R.rd = [];
  for (let i = 0; i < 4; i++) { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, px, px); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.RENDERBUFFER, b); T25R.rb.push(b); }
  gl.drawBuffers([0, 1, 2, 3].map(i => gl.COLOR_ATTACHMENT0 + i));
  t25First(gl, px);
  for (let i = 0; i < 4; i++) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, T25R.rb[i]); T25R.rd.push(f); }
}
/* The ground shader: T25_FS_A walks the view ray and prepares, the kit's glsl picks the material, T25_FS_B lights it.
   In scope for a kit: p (ground point), z (height), g1/g2 (slope, fine and broad), s1, steep (0..1 cliff face), N0 (relief normal), sw (swells),
   mk / mk2 (its masks), n1 n2 n3 (noise, features of about 330, 120, 46 units), slope, foot, crest, helpers H vn fb mat mixm ground wall uHeat.
   It sets alb (linear), N (world normal), rel (0..1 relief, for occlusion), gl (gloss) and em (light it gives off).
   Also open to every kit (leave them alone and nothing changes):
     mh      fine relief in world units (0..8): stones, slabs, folds. The second pass (T25_FS_FIN) lets it throw small shadows, darkens its
             gaps and pales its edges. Not set: taken from rel
     glass   0..1: how much sky and sun the surface mirrors (wet stone, ice, glassy lava), by its own normal
     rg, rg2 the kit's region map at p (reg(p, layer) elsewhere), px1 = world units per pixel, for fading out detail that is too small
     cellv(p, jitter) = nearest and second centre of a wandering honeycomb: { c, id, e (distance to the border), g (its direction) } */
const T25_FS_A = `#version 300 es
precision highp float; precision highp sampler2DArray;
uniform sampler2DArray uAlb, uNor; uniform sampler2D uHeat, uH, uDec, uMask, uMask2;
uniform vec4 uTile;  // x0, y0 (ground frame), px per unit, px size
uniform vec2 uZ;     // lowest and highest ground that can show in this tile
uniform vec4 uMR, uMD; // ground rectangles of the masks and of the decals: x0, y0, w, h
uniform sampler2D uShd; uniform float uSD; // GPU tiles: how strong the shadows among the decals are (cold25Shadows), where mask 2 can't hold it
uniform sampler2DArray uReg; uniform vec4 uRG; uniform vec2 uRD; // the region map; its cell size (0: none), columns, rows, first column's x and y; a direction of the kit's own
uniform vec3 uSun; uniform float uK, uFS; uniform vec2 uWH;
layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oN; layout(location = 2) out vec4 oE;
const float KY = 0.8191520, KZ = 0.5735764;
float H(vec2 p) { return textureLod(uH, (p / uFS + 0.5) / uWH, 0.0).r; }
float hash(vec2 p) { uvec2 q = uvec2(ivec2(p) + 32768); uint h = q.x * 374761393u + q.y * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; return float((h ^ (h >> 16)) & 0xffffffu) / 16777215.0; }
float vn(vec2 p) { vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y); }
const mat2 RT = mat2(0.8, 0.6, -0.6, 0.8); // every octave turned, so no edge follows the grid
float fb(vec2 p) { p = RT * p + (vec2(vn(p * 1.3 + 71.0), vn(p * 1.3 + 13.0)) - 0.5) * 0.9; float v = vn(p) * 0.5; p = RT * p * 2.03 + 17.0; v += vn(p) * 0.27; p = RT * p * 2.02 + 5.0; v += vn(p) * 0.15; return v + vn(RT * p * 2.02 + 31.0) * 0.08; }
struct Mat { vec3 c; vec3 n; float h; }; // colour (linear), tangent normal (x right, y down), relief
Mat mat(int i, vec2 uv, float lod) { vec4 a = texture(uAlb, vec3(uv, float(i)), lod), b = texture(uNor, vec3(uv, float(i)), lod); vec2 n = b.rg * 2.0 - 1.0; return Mat(a.rgb, vec3(n, sqrt(max(0.0, 1.0 - dot(n, n)))), b.b); }
Mat mixm(Mat a, Mat b, float t) { return Mat(mix(a.c, b.c, t), mix(a.n, b.n, t), mix(a.h, b.h, t)); }
// the same at a fixed level of detail: for ground seen from above, and safe inside an if()
Mat matL(int i, vec2 uv, float units) { float l = log2(2048.0 / (units * uTile.z)); vec4 a = textureLod(uAlb, vec3(uv, float(i)), max(l, 0.0)), b = textureLod(uNor, vec3(uv, float(i)), max(l - 1.0, 0.0)); vec2 n = b.rg * 2.0 - 1.0; return Mat(a.rgb, vec3(n, sqrt(max(0.0, 1.0 - dot(n, n)))), b.b); }
vec4 reg(vec2 p, float l) { return uRG.x > 0.0 ? textureLod(uReg, vec3(((p - uRG.w) / uRG.x + 0.5) / uRG.yz, l), 0.0) : vec4(0); }
struct Cell { vec2 c; float id; float e; vec2 g; };
vec2 hash2(vec2 i) { return vec2(hash(i), hash(i + vec2(57, 113))); }
Cell cellv(vec2 p, float jit) { // honeycomb: every other row shifted by half, rows 0.866 apart
  float rw = floor(p.y / 0.8660254 + 0.5); vec2 bi = vec2(0), bc = vec2(0); float bd = 1e9; vec2 cs[9]; int k = 0;
  for (int j = -1; j <= 1; j++) { float r = rw + float(j), sh = mod(r, 2.0) * 0.5, x0 = floor(p.x - sh + 0.5); for (int i = -1; i <= 1; i++) { vec2 id = vec2(x0 + float(i), r), c = vec2(id.x + sh, r * 0.8660254) + (hash2(id) - 0.5) * jit; cs[k++] = c; float d = dot(c - p, c - p); if (d < bd) { bd = d; bc = c; bi = id; } } }
  float e = 1e9; vec2 g = vec2(0); for (int i = 0; i < 9; i++) { vec2 d = cs[i] - bc; float l = length(d); if (l > 0.01) { float q = dot((cs[i] + bc) * 0.5 - p, d) / l; if (q < e) { e = q; g = d / l; } } }
  return Cell(bc, hash(bi + 911.0), max(e, 0.0), g); }
// a ground sheet seen twice (turned and shifted), swapped by broad noise along the relief, so its repeat never shows
Mat ground(int i, vec2 p, float units) { Mat a = matL(i, p / units, units); vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * p; Mat b = matL(i, q / units + 0.37, units); b.n.xy = b.n.xy * mat2(0.8, 0.6, -0.6, 0.8);
  float t = smoothstep(0.42, 0.58, vn(p / 90.0 + float(i) * 7.0) + (b.h - a.h) * 0.25); return mixm(a, b, t); }
// a cliff face: a wall sheet seen from the side, by the way the face looks. n = world normal
Mat wall(int i, vec3 q, vec2 g2, vec3 N0, float units) {
  vec2 p = q.xy; float z = q.z;
  vec2 f = normalize(-g2 + 1e-5), w2 = pow(abs(f), vec2(4.0)); w2 /= w2.x + w2.y; float wob = (vn(p / 60.0) - 0.5) * 26.0;
  Mat a = mat(i, vec2(p.x + wob, -z + floor(vn(p / 700.0) * 3.0) * 81.0) / units, -0.4), b = mat(i, vec2(p.y + wob + 97.0, -z * 1.0 + 133.0) / units, -0.4);
  vec3 na = normalize(vec3(a.n.x, f.y * a.n.z, -a.n.y)), nb = normalize(vec3(f.x * b.n.z, b.n.x, -b.n.y)); // tangent right = +x / +y, down = -z
  return Mat(a.c * w2.y + b.c * w2.x, normalize(na * w2.y + nb * w2.x + vec3(N0.xy, 0.0) * 0.7), a.h * w2.y + b.h * w2.x);
}
FNS
void main() {
  vec2 px = vec2(gl_FragCoord.x, uTile.w - gl_FragCoord.y); float x = uTile.x + px.x / uTile.z, yp = uTile.y + px.y / uTile.z;
  // walk the view ray from the highest ground down to the first surface: y = yp + z * K
  float z = 0.0, y = yp; float range = (uZ.y - uZ.x) * uK, hide = 0.0;
  if (range > 0.5) {
    float st = 1.2, ya = yp + uZ.y * uK + 0.01, yb = ya; int n = int(range / st) + 2; bool hit = false;
    for (int i = 0; i < 140; i++) { if (i >= n) break; yb = ya - st; if ((yb - yp) / uK <= H(vec2(x, yb))) { hit = true; break; } ya = yb; }
    if (hit) for (int i = 0; i < 6; i++) { float m = (ya + yb) * 0.5; if ((m - yp) / uK <= H(vec2(x, m))) yb = m; else ya = m; }
    y = yb; z = (y - yp) / uK;
    for (int i = 2; i < 70; i++) { float q = y - float(i) * 1.6, zq = (q - yp) / uK; if (zq < uZ.x) break; if (H(vec2(x, q)) < zq - 1.5) { hide = 1.0; break; } } // ground lies hidden behind this surface
  }
  vec2 p = vec2(x, y);
  vec2 g1 = vec2(H(p + vec2(1.5, 0)) - H(p - vec2(1.5, 0)), H(p + vec2(0, 1.5)) - H(p - vec2(0, 1.5))) / 3.0;
  vec2 g2 = vec2(H(p + vec2(6, 0)) - H(p - vec2(6, 0)), H(p + vec2(0, 6)) - H(p - vec2(0, 6))) / 12.0;
  float s1 = length(g1), steep = smoothstep(STEEP.x, STEEP.y, max(s1, length(g2) * 1.15)) * smoothstep(STEEP.z, STEEP.w, s1);
  // gentle swells that are only shaded, never displaced
  vec2 sw = vec2(fb((p + vec2(4, 0)) / 95.0) - fb((p - vec2(4, 0)) / 95.0), fb((p + vec2(0, 4)) / 95.0) - fb((p - vec2(0, 4)) / 95.0)) * 2.2;
  vec3 N0 = normalize(vec3(-mix(g1, g2, 0.35) - sw * (1.0 - steep), 1.0));
  vec4 mk = texture(uMask, (p - uMR.xy) / uMR.zw); mk.rgb = mk.a > 0.004 ? mk.rgb / mk.a * mk.a : vec3(0);
  vec4 mk2 = MASK2;
  vec4 dc = texture(uDec, (p - uMD.xy) / uMD.zw); if (uSD > 0.5) mk2.b = texture(uShd, (p - uMD.xy) / uMD.zw).a;
  // broad noise fields, slope and what stands near: foot = just below higher ground, crest = just above lower ground
  float n1 = fb(p / 330.0), n2 = fb(p / 120.0 + 40.0), n3 = fb(p / 46.0 + 9.0), slope = length(mix(g1, g2, 0.6));
  float foot = 0.0, crest = 0.0; for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; vec2 d = vec2(cos(a), sin(a)); float h1 = H(p + d * 13.0) - z, h2 = H(p + d * 28.0) - z; foot = max(foot, max(smoothstep(9.0, 26.0, h1), smoothstep(16.0, 44.0, h2) * 0.7)); crest = max(crest, smoothstep(12.0, 30.0, -h1)); }
  vec4 rg = reg(p, 0.0), rg2 = reg(p, 1.0); float px1 = 1.0 / uTile.z;
  vec3 alb = vec3(0.1), tn = vec3(0, 0, 1), N = N0, em = vec3(0); float rel = 0.5, gl = 0.0, mh = -1.0, glass = 0.0;
`;
const T25_FS_B = `  // sun shadow from the terrain, and how much sky the point sees
  float Lxy = length(uSun.xy), rise = uSun.z / Lxy; vec2 ld = uSun.xy / Lxy; float sh = 1.0, occ = 0.0;
  if (uZ.y - uZ.x > 1.0) {
    float t = 2.0, z0 = z + 0.8 + steep * 1.6; vec2 ps = p + (steep > 0.3 ? normalize(-g2 + 1e-5) * 1.5 : vec2(0));
    for (int i = 0; i < 34; i++) { float r = z0 + rise * t; if (r > uZ.y + 14.0) break; sh = min(sh, 1.0 - clamp((H(ps + ld * t) - r) / (1.2 + t * 0.09), 0.0, 1.0)); t += 1.4 + t * 0.055; }
    for (int i = 0; i < 10; i++) { float a = (float(i) + 0.37) * 0.6283185; vec2 d = vec2(cos(a), sin(a)); float h = 0.0; for (int j = 0; j < 4; j++) { float r = j == 0 ? 5.0 : j == 1 ? 13.0 : j == 2 ? 30.0 : 62.0; h = max(h, (H(p + d * r) - z - 0.5) / r); } occ += h / sqrt(1.0 + h * h) * mix(1.0, max(0.0, 0.35 + dot(d, normalize(N.xy + 1e-4))), steep); }
    occ *= 0.1; }
  float ao = clamp(1.0 - occ * 1.05, 0.12, 1.0) * mix(1.0, 0.55 + 0.75 * rel, 0.75), nd = max(0.0, dot(N, uSun)) * sh;
  vec3 V = vec3(0, KZ, KY), hv = normalize(uSun + V); float sp = pow(max(0.0, dot(N, hv)), 38.0) * gl * 0.5 * sh;
  vec3 col = alb * (SUNC * nd * SUNK + SKYC * (SKYK * ao * (0.5 + 0.5 * max(N.z, 0.0))) + BNCC * BNCK * ao * (1.0 - max(N.z, 0.0))) + sp * vec3(1.0, 0.95, 0.88);
POST
  if (glass > 0.0) { vec3 R = reflect(-V, N); float hz = smoothstep(-0.25, 0.9, R.z), fr = 0.25 + 0.75 * pow(1.0 - max(0.0, dot(N, V)), 3.0); // what it mirrors: a sky brightest round the sun
    vec3 ev = SKYC * (0.10 + 0.34 * hz) + SUNC * (0.55 * pow(max(0.0, dot(R, uSun)), 5.0) + 2.2 * pow(max(0.0, dot(R, uSun)), 40.0)) * sh; col += ev * glass * fr * ao; }
  col = mix(col, pow(dc.rgb / max(dc.a, 0.004), vec3(2.2)) * (0.32 + 0.68 * sh), dc.a * (1.0 - steep * 0.85)); // decals: shadows, scorch, tracks, the nest floor
  float lum1 = dot(col, vec3(0.3, 0.6, 0.1)), dir = clamp(dot(alb * SUNC * nd * SUNK, vec3(0.3, 0.6, 0.1)) / max(lum1, 1e-3), 0.0, 1.0) * (1.0 - dc.a * 0.6);
  if (mh < 0.0) mh = rel * 2.0; mh *= 1.0 - steep;
  oC = vec4(sqrt(clamp(col * 0.4, 0.0, 1.0)), dir);
  oN = vec4(N.x * 0.5 + 0.5, (-N.y * KY + N.z * KZ) * 0.5 + 0.5, clamp(z / 512.0, 0.0, 1.0), clamp(mh / 8.0, 0.0, 1.0));
  oE = vec4(sqrt(clamp(em * 0.25, 0.0, 1.0)), hide);
}`;
/* The second pass, the same for every planet: small shadows and gaps from the fine relief, then the tone curve and the four pictures.
   It reads the first pass with a margin of T25_AP units round the tile, so nothing changes at a seam. */
const T25_AP = 6;
const T25_FS_FIN = `#version 300 es
precision highp float; uniform sampler2D uA, uB, uC; uniform vec4 uP; uniform vec3 uSun; // uP: margin in pixels, px per unit
layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oN; layout(location = 2) out vec4 oE; layout(location = 3) out vec4 oO;
float hs(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 iS; float R(vec2 q) { return textureLod(uB, q * iS, 0.0).a * 8.0; }
void main() {
  iS = 1.0 / vec2(textureSize(uA, 0)); vec2 q = gl_FragCoord.xy + uP.x; float k = uP.y; vec4 a = texelFetch(uA, ivec2(q), 0), b = texelFetch(uB, ivec2(q), 0), c = texelFetch(uC, ivec2(q), 0);
  vec3 col = a.rgb * a.rgb * 2.5, em = c.rgb * c.rgb * 4.0; float h = b.a * 8.0, hide = c.a;
  vec2 ld = normalize(uSun.xy) * vec2(k, -k); float rise = uSun.z / length(uSun.xy) * 0.62, sh = 0.0; // a lower sun than the real one, so even gravel throws a shadow
  float st = max(0.3, 0.8 / k), t = st; for (int i = 0; i < 11; i++) { sh = max(sh, (R(q + ld * t) - h - rise * t) / (0.12 + 0.10 * t)); t += st * (1.0 + 0.16 * float(i)); if (t > 5.5) break; }
  sh = 1.0 - clamp(sh, 0.0, 1.0);
  float o1 = 0.0, o2 = 0.0, r1 = max(0.8, 1.2 / k); for (int i = 0; i < 8; i++) { float w = float(i) * 0.7853982 + 0.3; vec2 d = vec2(cos(w), sin(w)) * k; o1 += R(q + d * r1) - h; o2 += R(q + d * 3.2) - h; }
  o1 *= 0.125 / r1; o2 *= 0.125 / 3.2; float gap = clamp(max(o1, 0.0) * 0.8 + max(o2, 0.0) * 1.3, 0.0, 0.75), edge = clamp(-o1 * 0.45 - o2 * 0.35, 0.0, 0.3);
  col *= mix(1.0, sh, a.a * 0.85) * (1.0 - gap) * (1.0 + edge);
  col += em; col = mix(col, 0.7 + (col - 0.7) / (1.0 + (col - 0.7) * 1.1), step(0.7, col)); col = pow(clamp(col, 0.0, 1.0), vec3(1.0 / 2.2)); col = mix(col, col * col * (3.0 - 2.0 * col), 0.45); col = mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, 1.12);
  col += (hs(q) - 0.5) / 255.0; oC = vec4(col, 1.0); oN = vec4(b.rgb, 1.0); oE = vec4(pow(clamp(em, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0); oO = vec4(col * hide, hide);
}`;
function t25FS(kit) {
  const L = Object.assign({ sun: [1, 0.95, 0.86], sunK: 2.2, sky: [0.56, 0.68, 0.92], skyK: 0.4, bounce: [0.5, 0.42, 0.36], bounceK: 0.2 }, kit.lit), f = v => Number(v).toFixed(4), v3 = a => 'vec3(' + a.map(f).join(', ') + ')';
  const c = `const vec4 STEEP = vec4(${(kit.steep || [2.2, 4.5, 1.2, 2.6]).map(f).join(', ')});\nconst vec3 SUNC = ${v3(L.sun)}, SKYC = ${v3(L.sky)}, BNCC = ${v3(L.bounce)}; const float SUNK = ${f(L.sunK)}, SKYK = ${f(L.skyK)}, BNCK = ${f(L.bounceK)};\n`;
  return edge25Splice(T25_FS_A.replace('FNS\n', () => c + (kit.fns || '')).replace('MASK2', kit.masks2 ? 'texture(uMask2, (p - uMR.xy) / uMR.zw)' : 'vec4(0)') + kit.glsl + T25_FS_B.replace('POST\n', () => kit.post || ''), kit); // edge25Splice: where the ground ends (07w-edge25)
}

/* ---------- one tile ---------- */
const t25Cv = (o, k, px) => { let c = o && o[k]; if (!c) c = document.createElement('canvas'); if (c.width !== px) c.width = c.height = px; return c; };
function t25Masks(w, m, near, m2) { // the kit's masks, in plain ground coordinates
  const kit = t25KitOf(w); m.globalCompositeOperation = 'lighter'; m.lineCap = m.lineJoin = 'round'; // additive, so masks mix in one canvas
  if (kit.masks) kit.masks(w, m, near); if (m2) { m2.globalCompositeOperation = 'lighter'; m2.lineCap = m2.lineJoin = 'round'; kit.masks2(w, m2, near); }
  brk25Masks(w, m, near); // gravel where a rock was (07u-break25)
}
function t25Decals(w, g, near) { // what lies on the ground, in plain ground coordinates
  const kit = t25KitOf(w);
  for (const n of w.nests) if (!n.fab && !n.spire && near(n.x, n.y, n.creepR * 1.2)) { const im = t25Floor(); if (im) { const S = n.creepR * 2.3; g.save(); g.translate(n.x, n.y); g.rotate(((n.x * 7 + n.y * 3) | 0) % 2 ? Math.PI : 0); g.globalAlpha = n.dead ? 0.7 : 0.96; g.drawImage(im, -S / 2, -S / 2, S, S); g.restore(); } }
  if (typeof site25Ground === 'function') site25Ground(w, g, near); // 07r-sites25: floor and wall shadows of the Swarm's sites
  if (typeof brood25Ground === 'function') brood25Ground(w, g, near); // 07r-brood25: the floor under the Belfry, spore tower, heart and eggs
  if (kit.decals) kit.decals(w, g, near);
  if (w.arena) arenaGround(w, g, near); // the boss arena's floor (07t)
  haz25Ground(w, g, near); // 08j-hazard25: the mouths of the ice geysers
  if (typeof t25Shadows === 'function') t25Shadows(w, g, near); // 07o-scenery25: rocks, spires, trees
  if (typeof t25FlatShadows === 'function') t25FlatShadows(w, g, near);
  if (kit.shadows) kit.shadows(w, g, near);
  const soft = (x, y, rx, ry, a) => { const q = g.createRadialGradient(0, 0, 0.45, 0, 0, 1); q.addColorStop(0, 'rgba(5,4,4,' + a + ')'); q.addColorStop(1, 'rgba(5,4,4,0)'); g.save(); g.translate(x, y); g.scale(rx, ry); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  for (const t of w.terminals) if (near(t.x, t.y, 90)) soft(t.x + 8, t.y - 3, 74, 70, 0.6);
  for (const e of w.pads || [w.extract]) { if (near(e.x, e.y, 170)) soft(e.x + 9, e.y - 4, 150, 146, 0.6); if (e.term && near(e.term.x, e.term.y, 30)) soft(e.term.x + 4, e.term.y - 1, 22, 18, 0.6); }
  for (const p of w.props) if (near(p.x, p.y, 70)) soft(p.x + 7, p.y - 3, p.kind === 'bunker' ? 58 : 34, p.kind === 'bunker' ? 48 : 24, 0.55);
  if (w.scars) for (const s of w.scars) if (near(s.x, s.y, s.r * 1.6)) t25Scar(w, g, s);
}
const dcEmber = w => w.deco && w.deco.embers;
function t25Scar(w, g, s) { // where the ground really has a hole, a crater scar is just its soot
  if (s.b25) { brk25Mark(g, s); return; } // 07u-break25
  if (g.gl && s.k !== 2 && s.k !== 4) { t25Print(g, s); return; }
  if (s.k === 4 && w.h25) { const im = pimg('scorch'); if (im) { g.save(); g.translate(s.x, s.y); g.rotate(s.rot || 0); g.globalAlpha = w.pal.deco === 'frost' ? 0.28 : 0.6; g.drawImage(im, -s.r * 1.25, -s.r * 1.25, s.r * 2.5, s.r * 2.5); g.restore(); g.globalAlpha = 1; } return; }
  stampScar(g, s);
}
const T25_PRINT = new Map();
function t25Print(g, s) { // boot, walker and tyre prints on a GPU tile: a sprite per shape, so their edges stay smooth without multisampling
  const R = s.r * 1.5 + 2, key = s.k + '|' + s.r + '|' + s.c; let c = T25_PRINT.get(key);
  if (!c) { if (T25_PRINT.size > 60) T25_PRINT.clear(); c = document.createElement('canvas'); c.width = c.height = Math.ceil(R * 12); const q = c.getContext('2d'); q.scale(c.width / R / 2, c.width / R / 2); stampScar(q, { x: R, y: R, r: s.r, k: s.k, c: s.c, rot: 0 }); T25_PRINT.set(key, c); }
  g.save(); g.translate(s.x, s.y); g.rotate(s.rot || 0); g.globalAlpha = 1; g.drawImage(c, -R, -R, R * 2, R * 2); g.restore();
}
function t25Floor() { // the nest floor, lit once with its normals
  if (T25R.floor) return T25R.floor; const kit = t25KitOf(G.world) || {}, nm = t25FloorName(kit), a = pimg(nm), b = pimg(nm + '-n'), T = kit.nest && kit.nest.floorTint || [1, 1, 1]; if (!a || !b) return null;
  const N = 1536, c = document.createElement('canvas'), d = document.createElement('canvas'); c.width = c.height = d.width = d.height = N; const g = c.getContext('2d', { willReadFrequently: true }), h = d.getContext('2d', { willReadFrequently: true }); g.drawImage(a, 0, 0, N, N); h.drawImage(b, 0, 0, N, N);
  const A = g.getImageData(0, 0, N, N), B = h.getImageData(0, 0, N, N).data, D = A.data, L = V25.SUN, hv = [L[0], L[1] + V25.KZ, L[2] + V25.KY], hn = Math.hypot(...hv);
  for (let i = 0; i < D.length; i += 4) { if (!D[i + 3]) continue; const x = B[i] / 127.5 - 1, y = B[i + 1] / 127.5 - 1, z = B[i + 2] / 127.5 - 1, nd = Math.max(0, x * L[0] + y * L[1] + z * L[2]), k = 0.34 + nd * 0.86, s = 48 * Math.pow(Math.max(0, (x * hv[0] + y * hv[1] + z * hv[2]) / hn), 30);
    D[i] = D[i] * k * T[0] + s; D[i + 1] = D[i + 1] * k * T[1] + s * 0.92; D[i + 2] = D[i + 2] * k * T[2] + s * 0.86; }
  g.putImageData(A, 0, 0); return T25R.floor = c;
}
function t25TileJob(w, tx, ty, cv, old) { if (t25Gpu()) return t25GJob(w, tx, ty, old); return { w, tx, ty, k: GT.k, cv, g: cv.getContext('2d'), t25: true, done: false, old25: old && old.x25 }; }
/* one tile in 4 or 5 small steps, so a crater never holds up a frame: its decals, masks and the first half of the relief (T25_BANDS bands on the GPU),
   the rest of the relief, the two half-size maps (normals, molten light), the cliff pieces if it has any, and last the picture itself. Only one tile is in the works at a time (GT.job), so the
   scratch canvases and targets stay its own between steps. */
const T25_BANDS = 2;
function t25Range(f, x0, y0, SZ) { // the lowest and highest ground a tile can show (its own columns, with room for shadows and occlusion)
  const K = T25R.K, F = T25R.F; let lo = 0, hi = 0; if (f.src) { const a = Math.max(0, Math.floor((x0 - 70) / F)), b = Math.min(f.nx - 1, Math.ceil((x0 + SZ + 10) / F)), c = Math.max(0, Math.floor((y0 - 72 * K - 8) / F)), d = Math.min(f.ny - 1, Math.ceil((y0 + SZ + 110 * K + 44) / F)); for (let y = c; y <= d; y += 2) for (let x = a; x <= b; x += 2) { const h = f.H[x + y * f.nx]; if (h < lo) lo = h; if (h > hi) hi = h; } if (hi - lo > 0.5) { hi += 3; lo -= 3; } }
  return [lo, hi];
}
function t25TileStep(J) {
  if (J.gpu) return t25GStep(J);
  if (J.ph) return t25TileMore(J);
  const { w, tx, ty, k } = J, gl = T25R.gl, S = GT.S, P = GT.P, px = J.cv.width, ap = T25R.ap = Math.ceil(T25_AP * k), x0 = tx * S - P - ap / k, y0 = ty * S - P - ap / k, SZ = (px + ap * 2) / k, K = T25R.K, f = t25Field(w), F = T25R.F; // with the margin the second pass looks into
  if (T25R.w !== w) t25Upload(w);
  let [lo, hi] = t25Range(f, x0, y0, SZ); if (edge25Reach(w, x0, y0, SZ)) lo = Math.min(lo, -EDGE25.D - 4); // 07w-edge25: past the border the ground breaks off
  // decals and masks, in ground coordinates over everything the tile can see
  const gy0 = y0 + lo * K - 2, gy1 = y0 + SZ + hi * K + 2, gh = gy1 - gy0, dk = Math.min(k, 3), mkk = 1.25;
  const kit = t25KitOf(w), cx = (kit.masks2 ? [0, 1, 2] : [0, 1]).map(i => { const c = T25R.scr[i], q = i ? mkk : dk, W = Math.ceil(SZ * q), Hh = Math.ceil(gh * q); if (c.width !== W || c.height !== Hh) { c.width = W; c.height = Hh; } const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, Hh); g.setTransform(W / SZ, 0, 0, Hh / gh, -x0 * W / SZ, -gy0 * Hh / gh); return g; });
  const near = (x, y, r) => x + r > x0 && x - r < x0 + SZ && y + r > gy0 && y - r < gy1;
  t25Masks(w, cx[1], near, cx[2]); t25Decals(w, cx[0], near);
  const lava = !!kit.emits && kit.emits(w, near);
  J.gy0 = gy0; J.gh = gh; J.lo = lo; J.hi = hi; J.lava = lava; J.ph = 1; return t25TileMore(J);
}
const t25RegU = gl => { const U = T25R.u, M = T25R.reg; gl.uniform4f(U.uRG, M ? M.cell : 0, M ? M.nx : 1, M ? M.ny : 1, M && M.off || 0); gl.uniform2f(U.uRD, ...(M && M.dir || [1, 0])); };
function t25TileMore(J) {
  const { w, tx, ty, k, lo, hi, gy0, gh, lava } = J, gl = T25R.gl, S = GT.S, P = GT.P, px = J.cv.width, x0 = tx * S - P, y0 = ty * S - P, SZ = S + P * 2, K = T25R.K, f = t25Field(w), F = T25R.F;
  if (J.ph <= T25_BANDS) { const ap = T25R.ap, n1 = px + ap * 2, m0 = ap / k;
  if (J.ph === 1) {
  t25Targets(px); gl.useProgram(T25R.prog);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  [['dec', 4], ['mask', 5], ['mask2', 6]].forEach(([n, u], i) => { if (!T25R.tex[n]) return; gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, T25R.tex[n]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, T25R.scr[i]); });
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const U = T25R.u; gl.uniform4f(U.uTile, x0 - m0, y0 - m0, k, n1); t25RegU(gl); gl.uniform1f(U.uK, K); gl.uniform2f(U.uZ, lo, hi); gl.uniform3f(U.uSun, ...V25.SUN); gl.uniform1f(U.uFS, F); gl.uniform2f(U.uWH, f.nx, f.ny); for (const q of [U.uMR, U.uMD]) gl.uniform4f(q, x0 - m0, gy0, n1 / k, gh); gl.uniform1f(U.uSD, 0); edge25Uniform(gl, w, lo);
  }
  const b0 = Math.floor(n1 * (J.ph - 1) / T25_BANDS), b1 = Math.floor(n1 * J.ph / T25_BANDS); gl.useProgram(T25R.prog);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T25R.fb1); gl.viewport(0, 0, n1, n1); gl.disable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, b0, n1, b1 - b0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
  if (J.ph === T25_BANDS) { gl.useProgram(T25R.fin); gl.uniform4f(T25R.uq.uP, ap, k, 0, 0); gl.uniform3f(T25R.uq.uSun, ...V25.SUN); T25R.t1.forEach((t, i) => { gl.activeTexture(gl.TEXTURE8 + i); gl.bindTexture(gl.TEXTURE_2D, t); }); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, T25R.fbo); gl.viewport(0, 0, px, px); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  J.ph++; return false; }
  const X = J.x25 = J.x25 || { strips: hi > lo ? t25Strips(w, x0 + P, y0 + P, S, Math.max(lo, -76), hi) : [], lava, em: null, oc: null, nh: null }, O = J.old25 || {};
  const out = (i, c, s) => { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, T25R.rd[i]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, px, px, 0, 0, px, px, gl.COLOR_BUFFER_BIT, gl.NEAREST); const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'copy'; g.drawImage(T25R.cv, 0, 0, s, s); g.globalCompositeOperation = 'source-over'; return c; };
  if (J.ph === T25_BANDS + 1) { J.ph++; if (lit25Enabled()) { X.nh = out(1, t25Cv(O, 'nh', px >> 1), px >> 1); } if (lava) X.em = out(2, t25Cv(O, 'em', px >> 1), px >> 1); if (X.nh || X.em) return false; }
  if (J.ph === T25_BANDS + 2) { J.ph++; if (X.strips.length) { X.oc = out(3, t25Cv(O, 'oc', px), px); return false; } }
  out(0, J.cv, px);
  if (typeof t25Litter === 'function') t25Litter(w, J.g, k, x0, y0, SZ); // small stones and debris, stamped upright
  brk25Ground(w, J.g, k, x0, y0, SZ); // fallen trees and stumps (07u-break25)
  J.done = true; return true;
}
/* ---------- the same tile on the GPU (GLX) ----------
   A tile's pictures are surfaces with mip chains: cv, nh and em (half size), oc. A job marches the shader into shared targets (T25R.s0 = colour,
   the rest renderbuffers) a bounded number of pixels per step, then copies the finished rectangle into the tile in one go.
   A tile that was only dug (tile.dig, ground rectangle) or marked (tile.mk: marks stamped since it was baked, which the shader shades a little
   differently) redraws just that rectangle; tile.full (images changed, new size) or a new tile redraws all of it. */
const t25Union = (a, b) => !a ? b : !b ? a : [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
function t25Surf(px) { const L = T25R.pool || (T25R.pool = []), i = L.findIndex(s => s.width === px); return i >= 0 ? L.splice(i, 1)[0] : GLX.surface(px, px, { mips: true }); }
function t25Keep(s) { if (!s) return; const L = T25R.pool || (T25R.pool = []); L.push(s); if (L.length > 10) L.shift().destroy(); }
function t25Free(X) { for (const n of ['cv', 'nh', 'em', 'oc']) { t25Keep(X[n]); X[n] = null; } t25MaskFree(X.mk); X.mk = null; } // a tile's pictures, back into the pool
function t25MaskFree(m) { if (!m || !m.t.length) return; if (m.ep === (T25R.ep | 0)) { for (const t of m.t) GLX.gl.deleteTexture(t); GLX.texBytes -= m.bytes; } m.t = []; }
function t25GTick(w) { // dig what was blown up since the last frame. A tile on its way keeps the heights it started with: its craters wait the few frames
  const f = t25Field(w), S = GT.S, K = T25R.K, J = GT.job, wait = []; let n = 0;
  for (const c of T25R.dirty) {
    const m = c.d > 8 ? 70 : 34, R = c.r * 1.3 + m, z = Math.max(70, Math.abs(t25At(w, c.x, c.y)) + 12) * K; // how far shadows and occlusion of the new hole reach
    const at = (tx, ty) => (tx + 1) * S > c.x - R && tx * S < c.x + R && (ty + 1) * S > c.y - R - z && ty * S < c.y + R + z;
    if (n >= 4 || (J && J.gpu && J.ph && at(J.tx, J.ty))) { wait.push(c); continue; }
    n++; t25Upload(w, t25Bowl(f, c.x, c.y, c.r, c.d, true)); const g = [c.x - R, c.y - R, c.x + R, c.y + R];
    for (const t of GT.map.values()) if (t.x25 && at(t.tx, t.ty)) { t.stale = true; t.dig = t25Union(t.dig, g); }
  }
  T25R.dirty = wait;
}
function t25GMeans(L) { // mean colour of some tiles, read back once (the drop, under the black)
  const s = GLX.surface(16 * L.length, 16), g = s.getContext(); L.forEach((t, i) => g.drawImage(t.cv, i * 16, 0, 16, 16)); const d = GLX.pixels(0, 0, 16 * L.length, 16, s); s.destroy();
  return L.map((t, i) => { const m = [0, 0, 0]; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) for (let q = 0; q < 3; q++) m[q] += d[((y * L.length + i) * 16 + x) * 4 + q] / 256; return m; });
}
function t25GJob(w, tx, ty, old) { const k = GT.k; return { w, tx, ty, k, px: 2 * Math.ceil((GT.S + GT.P * 2) * k / 2), t25: true, gpu: true, done: false, ph: 0, old: old && old.x25 && old.x25.gpu ? old : null, cv: null, g: null }; }
function t25GTargets(px) {
  const gl = GLX.gl; if (T25R.fbo && T25R.px === px) return; if (T25R.fbo) { gl.deleteFramebuffer(T25R.fb1); T25R.t1.forEach(t => gl.deleteTexture(t)); gl.deleteFramebuffer(T25R.fbo); T25R.rb.forEach(b => b && gl.deleteRenderbuffer(b)); T25R.rd.forEach(b => b && gl.deleteFramebuffer(b)); }
  if (T25R.s0) T25R.s0.destroy(); T25R.s0 = GLX.surface(px, px); T25R.px = px;
  GLX.raw(() => { const at = gl.COLOR_ATTACHMENT0; T25R.fbo = gl.createFramebuffer(); T25R.rb = [null]; T25R.rd = [null];
    for (let i = 1; i < 4; i++) { const b = gl.createRenderbuffer(), f = gl.createFramebuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA8, px, px); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); T25R.rb.push(b); T25R.rd.push(f); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, T25R.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, T25R.s0.tex, 0); for (let i = 1; i < 4; i++) gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at + i, gl.RENDERBUFFER, T25R.rb[i]);
    gl.drawBuffers([0, 1, 2, 3].map(i => at + i)); t25First(gl, px); });
}
function t25GMask(w, x0, y0, SZ, lo, hi) { // a tile's material masks: digging doesn't change them, so they are drawn and uploaded once, with room for the deepest hole
  const kit = t25KitOf(w), K = T25R.K, q = 1.25, deep = w.h25 ? Math.min(lo, -74) : lo, y = y0 + Math.floor((deep * K - 2) * q) / q, W = Math.ceil(SZ * q), H = Math.ceil((SZ + ((w.h25 ? hi + 10 : hi) - deep) * K + 5) * q), h = H / q; // on a fixed pixel grid, so a tile looks the same however deep it is dug
  const near = (a, b, r) => a + r > x0 && a - r < x0 + SZ && b + r > y && b - r < y + h, gl = GLX.gl;
  const cx = (kit.masks2 ? [1, 2] : [1]).map(i => { const c = T25R.scr[i]; if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const g = c.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H); g.setTransform(W / SZ, 0, 0, H / h, -x0 * W / SZ, -y * H / h); return g; });
  t25Masks(w, cx[0], near, cx[1]);
  const m = { t: [], r: [x0, y, SZ, h], lo: deep, hi: w.h25 ? hi + 10 : hi, lava: !!kit.emits && kit.emits(w, near), ep: T25R.ep | 0, bytes: W * H * 4 * cx.length }; GLX.texBytes += m.bytes;
  GLX.raw(() => { gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.activeTexture(gl.TEXTURE5);
    cx.forEach((g, i) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [a, b] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, a, b); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, g.canvas); m.t.push(t); }); });
  return m;
}
function t25GWarm(w) { // with the first view: everything that lies on this map's ground, drawn once very small, so its pictures are built and uploaded now and not in the middle of a run
  if (t25Hives(w)) t25Floor(); const s = GLX.surface(64, 64), g = s.getContext(), k = 64 / Math.max(w.W, w.H); g.setTransform(k, 0, 0, k, 0, 0); t25Decals(w, g, () => true); GLX.warm(s); s.destroy();
}
function t25GPrep(J) { // masks if the tile has none yet, and what lies on the ground
  const { w, tx, ty, k, px } = J, S = GT.S, P = GT.P, tx0 = tx * S - P, ty0 = ty * S - P, ap = T25R.ap = Math.ceil(T25_AP * k), m0 = ap / k, x0 = tx0 - m0, y0 = ty0 - m0, SZ = (px + ap * 2) / k, K = T25R.K, f = t25Field(w), t = J.old; // x0, y0, SZ: with the margin the second pass looks into
  if (T25R.w !== w) t25Upload(w);
  let [lo, hi] = t25Range(f, x0, y0, SZ); if (edge25Reach(w, x0, y0, SZ)) lo = Math.min(lo, -EDGE25.D - 4); J.lo = lo; J.ap = ap; J.hi = hi; let R = null;
  if (t) { const X = t.x25; if (X.k === k && !t.full && (X.nh || !lit25Enabled())) R = t25Union(t.dig, t.mk); J.was = { dig: t.dig, mk: t.mk, pend: t.pend, full: t.full }; if (X.mk && !X.mk.old && !t.full && X.mk.lo <= lo && X.mk.hi >= hi) J.mk = X.mk; t.dig = t.mk = t.pend = null; t.stale = t.full = false; }
  if (!J.mk) J.mk = t25GMask(w, x0, y0, SZ, lo, hi);
  // the pixel rectangle to redraw: even, so the half-size maps line up
  J.r = [0, 0, px, px]; if (R) { const a = v => clamp(Math.floor((v) * k / 2) * 2, 0, px), b = v => clamp(Math.ceil((v) * k / 2) * 2, 0, px); J.r = [a(R[0] - tx0 - m0), a(R[1] - hi * K - ty0 - m0), b(R[2] - tx0 + m0), b(R[3] - lo * K - ty0 + m0)]; } // what changed also shades T25_AP units round it
  const [r0, r1, r2, r3] = J.r; J.row = r1; if (r2 <= r0 || r3 <= r1) { J.r[2] = J.r[0]; return; } // the change lies outside this tile after all
  t25GTargets(px);
  // decals over the ground this rectangle can show
  const dk = Math.min(k, 3), X0 = x0 + r0 / k, X1 = x0 + r2 / k + m0 * 2, Y0 = y0 + r1 / k + lo * K - 2, Y1 = y0 + r3 / k + m0 * 2 + hi * K + 2, W = Math.ceil(SZ * dk), need = Math.ceil((SZ + (hi - lo) * K + 5) * dk / 64) * 64;
  let D = T25R.scr[0]; if (!GLX.isSurface(D) || D.width !== W || D.height < need) { if (GLX.isSurface(D)) D.destroy(); D = T25R.scr[0] = GLX.surface(W, need, { msaa: true }); }
  const g = D.getContext(), gy = y0 + Math.floor((lo * K - 2) * dk) / dk; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, D.width, D.height); g.setTransform(dk, 0, 0, dk, -x0 * dk, -gy * dk);
  T25R.shdOn = false; t25Decals(w, g, (x, y, r) => x + r > X0 && x - r < X1 && y + r > Y0 && y - r < Y1);
  J.dec = [x0, gy + D.height / dk, W / dk, -D.height / dk]; // upside down: surfaces are the GL way up
}
function t25GMarch(J, rows) { // so many rows more of the first pass, and with the last ones the second
  const { w, k, px, lo, hi, ap } = J, [r0, r1, r2, r3] = J.r, n1 = px + ap * 2, m0 = ap / k, f = t25Field(w), D = T25R.scr[0], sh = T25R.shdOn ? T25R.shd : null, y1 = Math.min(r3 + ap * 2, J.row + rows), last = y1 === r3 + ap * 2; GLX.warm(D); if (sh) GLX.warm(sh); if (last) GLX.touch(T25R.s0);
  GLX.raw(gl => { const T = T25R.tex, U = T25R.u, m = J.mk;
    gl.useProgram(T25R.prog); [['arr0', 0], ['arr1', 1], ['reg', 7]].forEach(([n, u]) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindTexture(gl.TEXTURE_2D_ARRAY, T[n]); });
    [T.heat, T.h, D.tex, m.t[0], m.t[1]].forEach((t, i) => { if (t) { gl.activeTexture(gl.TEXTURE2 + i); gl.bindTexture(gl.TEXTURE_2D, t); } }); gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D, sh ? sh.tex : null); if (sh) sh.bu |= 1 << 11;
    gl.uniform4f(U.uTile, J.tx * GT.S - GT.P - m0, J.ty * GT.S - GT.P - m0, k, n1); t25RegU(gl); gl.uniform1f(U.uK, T25R.K); gl.uniform2f(U.uZ, lo, hi); gl.uniform3f(U.uSun, ...V25.SUN); gl.uniform1f(U.uFS, T25R.F); gl.uniform2f(U.uWH, f.nx, f.ny); gl.uniform4f(U.uMR, ...m.r); gl.uniform4f(U.uMD, ...J.dec); gl.uniform1f(U.uSD, sh ? 1 : 0); edge25Uniform(gl, w, lo);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T25R.fb1); gl.viewport(0, 0, n1, n1); gl.enable(gl.SCISSOR_TEST); gl.scissor(r0, n1 - y1, r2 - r0 + ap * 2, y1 - J.row); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!last) return; gl.useProgram(T25R.fin); gl.uniform4f(T25R.uq.uP, ap, k, 0, 0); gl.uniform3f(T25R.uq.uSun, ...V25.SUN); T25R.t1.forEach((t, i) => { gl.activeTexture(gl.TEXTURE8 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, T25R.fbo); gl.viewport(0, 0, px, px); gl.scissor(r0, px - r3, r2 - r0, r3 - r1); gl.drawArrays(gl.TRIANGLES, 0, 3); });
  J.row = y1; GLX.stats.passes += last ? 2 : 1;
}
function t25GLand(J) { // the finished rectangle into the tile's own pictures
  const { w, tx, ty, k, px, lo, hi } = J, S = GT.S, P = GT.P, x0 = tx * S - P, y0 = ty * S - P, [r0, r1, r2, r3] = J.r, O = J.old && J.old.x25, same = O && O.k === k;
  const X = J.x25 = { gpu: true, k, mk: J.mk, lava: J.mk.lava, strips: hi > lo ? t25Strips(w, x0 + P, y0 + P, S, Math.max(lo, -76), hi) : [], cv: null, nh: null, em: null, oc: null }, s0 = T25R.s0;
  if (typeof t25Litter === 'function') { const g = s0.getContext(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; t25Litter(w, g, k, x0, y0, S + P * 2); brk25Ground(w, g, k, x0, y0, S + P * 2); } GLX.warm(s0);
  const part = r2 - r0 < px || r3 - r1 < px, out = [];
  const to = (n, i, on, half) => { let s = same ? O[n] : null; if (!on) return; if (s) O[n] = null; else { s = t25Surf(half ? px / 2 : px); if (part) { const g = s.getContext(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px); } } X[n] = s; GLX.touch(s); out.push([i, s, half ? 2 : 1]); };
  to('cv', 0, true); to('nh', 1, lit25Enabled(), true); to('em', 2, X.lava, true); to('oc', 3, X.strips.length > 0);
  GLX.raw(gl => { for (const [i, s, h] of out) { gl.bindFramebuffer(gl.READ_FRAMEBUFFER, i ? T25R.rd[i] : s0.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, s.fbo); gl.blitFramebuffer(r0, px - r3, r2, px - r1, r0 / h, (px - r3) / h, r2 / h, (px - r1) / h, gl.COLOR_BUFFER_BIT, h > 1 ? gl.LINEAR : gl.NEAREST); GLX.stats.passes++; } });
  for (const o of out) GLX.warm(o[1]); // mip chains now, one tile a frame, not all at once when a row of tiles scrolls into view
  J.cv = X.cv; if (O && O.mk === J.mk) O.mk = null; if (O) t25Free(O);
}
function t25GStep(J) {
  const px = J.px;
  if (!J.ph) { t25GPrep(J); J.ph = 1; if (J.r[2] <= J.r[0]) { J.x25 = null; return J.done = true; } if ((J.r[2] - J.r[0]) * (J.r[3] - J.r[1]) > px * px * 0.5) return false; } // a small patch is drawn at once
  if (J.row < J.r[3] + J.ap * 2) { t25GMarch(J, Math.ceil(px * px * (J.hi - J.lo > 0.5 ? 0.5 : 1) / (J.r[2] - J.r[0]))); return false; }
  t25GLand(J); return J.done = true;
}
function t25GDone(J) { // a finished job into the map
  const t = J.old, X = J.x25;
  if (t) { if (X) { t.cv = X.cv; t.k = J.k; t.x25 = X; } }
  else if (X) GT.map.set(J.key, { cv: X.cv, k: J.k, used: GT.frame, stale: !!J.stale, full: !!J.stale, tx: J.tx, ty: J.ty, x25: X, pend: J.pend, mk: J.pend ? J.pend.reduce((m, s) => t25Union(m, t25MarkBox(s)), null) : null });
}
function t25GDrop(J) { // left behind before it was finished: the tile still owes what the job was for
  const t = J.old, q = J.was; if (J.mk && !(t && t.x25 && t.x25.mk === J.mk)) t25MaskFree(J.mk);
  if (t && q) { t.stale = true; t.dig = t25Union(t.dig, q.dig); t.mk = t25Union(t.mk, q.mk); t.full = t.full || q.full; if (q.pend) t.pend = q.pend.concat(t.pend || []); }
}
const t25MarkBox = s => { const r = s.r * 1.5 + 2; return [s.x - r, s.y - r, s.x + r, s.y + r]; };
/* Where the surface hides ground behind it: per 16-unit column, runs of hidden ground with the y of the edge that hides them. */
function t25Strips(w, x0, y0, S, lo, hi) {
  const K = T25R.K, out = [], C = 16;
  for (let cx = 0; cx < S; cx += C) {
    const runs = [];
    for (let j = 0; j < 3; j++) { const x = x0 + cx + 1 + j * (C - 2) / 2; let m = 1e9, ey = 0, cur = null;
      for (let y = y0 + S + hi * K + 4; y > y0 + lo * K - 4; y -= 2) { const p = y - t25At(w, x, y) * K;
        if (p <= m) { if (cur) { runs.push(cur); cur = null; } m = p; ey = y; }
        else if (p > m + 3) { if (!cur) cur = { key: ey, a: m, b: p }; else if (p > cur.b) cur.b = p; } }
      if (cur) runs.push(cur); }
    runs.sort((p, q) => p.key - q.key); const mg = [];
    for (const r of runs) { const q = mg.find(q => Math.abs(q.key - r.key) < 24); if (q) { q.key = Math.min(q.key, r.key); q.a = Math.min(q.a, r.a); q.b = Math.max(q.b, r.b); } else mg.push({ ...r }); }
    for (const r of mg) { const a = Math.max(y0, r.a - 6), b = Math.min(y0 + S, r.b + 2); if (b - a > 1) out.push({ x: x0 + cx, y: a, w: C, h: b - a, key: r.key, d: r.b - r.a, fa: 1 }); }
  }
  return out;
}

/* ---------- drawing ---------- */
function t25Marks(w) { // scorch, craters and prints left since a tile was baked: the tile in or next to the view that has waited longest, one a frame
  let t = null; for (const q of GT.map.values()) if (q.pend && q.used >= GT.frame - 1 && !(GT.job && GT.job.gpu && GT.job.old === q) && (!t || (q.pend[0].n25 || 0) < (t.pend[0].n25 || 0))) t = q;
  if (!t) return;
  const g = t.cv.getContext('2d'), k = t.k, x0 = t.tx * GT.S - GT.P, y0 = t.ty * GT.S - GT.P;
  for (const s of t.pend) { g.setTransform(k, 0, 0, k, -x0 * k, -(y0 + t25At(w, s.x, s.y) * T25R.K) * k); t25Scar(w, g, s); }
  t.pend = null;
}
function t25TileDraw(t, tx, ty) { // right after the tile's colour (drawGround): its normals for the light pass, its glow, its strips into the queue
  const X = t.x25; if (!X) return; const S = GT.S, P = GT.P, hk = X.gpu ? X.k / 2 : X.nh ? X.nh.width / (S + P * 2) : 1, x = tx * S - 0.5, y = ty * S - 0.5;
  if (X.nh) { const c = lit25Ctx(ctx); if (c) c.drawImage(X.nh, (P - 0.5) * hk, (P - 0.5) * hk, (S + 1) * hk, (S + 1) * hk, x, y, S + 1, S + 1); }
  if (X.em) { const op = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (t25KitOf(G.world).emK ?? 1) * (0.16 + 0.1 * Math.sin(G.t * 1.3 + tx) + 0.05 * Math.sin(G.t * 3.1 + ty * 2)); t25Em(ctx, X, tx, ty); ctx.globalAlpha = 1; ctx.globalCompositeOperation = op; }
  if (X.oc) for (const s of X.strips) V25Q.add(s.key, t25Strip, X, s);
}
function t25Em(g, X, tx, ty) { const S = GT.S, P = GT.P, k = X.gpu ? X.k / 2 : X.em.width / (S + P * 2); g.drawImage(X.em, P * k, P * k, S * k, S * k, tx * S, ty * S, S, S); }
function t25Strip(X, s) {
  const p = G.player, P = GT.P, S = GT.S, k = X.gpu ? X.k : X.oc.width / (S + P * 2), hid = p && !p.dead && p.y < s.key && Math.abs(p.x - s.x - 8) < 44 && p.y - t25At(G.world, p.x, p.y) * T25R.K > s.y - 14 && p.y > s.key - s.d - 30;
  s.fa += ((hid ? V25.FADE_A : 1) - s.fa) * 0.12;
  const tx = Math.floor(s.x / S) * S - P, ty = Math.floor((s.y + 0.01) / S) * S - P; ctx.globalAlpha = s.fa;
  ctx.drawImage(X.oc, (s.x - tx) * k, (s.y - ty) * k, s.w * k, s.h * k, s.x, s.y, s.w, s.h); ctx.globalAlpha = 1;
}
/* under a tile that is still baking: the planet's main material, brought to the colour the finished tiles have (they carry the sun and the other
   materials), so that ground coming into view doesn't show as squares. drawGround makes it with the first view, under the black. */
function t25Bare() {
  if (T25R.bare) return T25R.bare;
  const im = pimg(t25Name(t25KitOf(G.world).mats[0])), N = 1024, c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, N, N);
  const s = document.createElement('canvas'); s.width = s.height = 16; const sg = s.getContext('2d', { willReadFrequently: true }); sg.imageSmoothingQuality = 'high';
  const mean = cv => { sg.clearRect(0, 0, 16, 16); sg.drawImage(cv, 0, 0, 16, 16); const d = sg.getImageData(0, 0, 16, 16).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let q = 0; q < 3; q++) m[q] += d[i + q] / 256; return m; };
  const some = [...GT.map.values()].slice(0, 24), from = mean(c), tiles = some.length && some[0].x25 && some[0].x25.gpu ? t25GMeans(some) : some.map(t => mean(t.cv)), I = g.getImageData(0, 0, N, N), D = I.data;
  for (let q = 0; q < 3; q++) { const L = tiles.map(m => m[q]).sort((a, b) => a - b), k = L.length ? clamp(L[L.length >> 1] / Math.max(1, from[q]), 0.4, 2.2) : 0.88; for (let i = q; i < D.length; i += 4) D[i] *= k; } // the middle one: lava and pits don't count
  g.putImageData(I, 0, 0); return T25R.bare = c;
}
/* what still moves on the relief (drawGround, after the tiles): sinkhole maws, at the height of their ground */
function t25Live(w, vis) {
  for (const m of w.maws) if (vis(m.x, m.y, m.r * 3) && !t25Maw(m)) { ctx.save(); ctx.translate(0, v25Lift(t25At(w, m.x, m.y))); drawMaw(m); ctx.restore(); }
  const kit = t25KitOf(w); liq25Draw(w); if (kit.live) kit.live(w, vis); life25Ground(w); // liq25Draw: 07w-liquid25, everything that flows
}
/* the molten light in the glow map (renderLighting), in place of the flat crack and pool glows */
function t25Glow(g) { const w = G.world; if (!t25World(w) || GT.w !== w) return false; const emK = (t25KitOf(w).emK ?? 1) * liq25EmK(); let any = false; g.save(); g.globalCompositeOperation = 'lighter';
  for (const [key, t] of GT.map) if (t.x25) { any = true; if (t.x25.em && t.used === GT.frame) { const tx = Math.round(key / 100003), ty = key - tx * 100003; g.globalAlpha = emK * (0.5 + 0.12 * Math.sin(G.t * 1.3 + tx)); t25Em(g, t.x25, tx, ty); } }
  g.restore(); liq25Glow(g); life25Glow(g); edge25Glow(g, w); return any; }
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'terrain25', files: (b, w) => V25.on && T25_KITS[b] ? t25Files(T25_KITS[b], w) : [] });

/* ---------- the ash kit ---------- */
T25_KITS.ash = {
  mats: ['grit', 'ash', 'slab', 'scree', 'wall', 'dirt', 'crust', 'molten'], heat: 't25/m-crust-g', plateaus: 5, trenches: 5,
  sheets: ['egg-dead', 'egg', 'hole-dead', 'hole', 'maw', 'p25-bones', 'p25-column', 'p25-litter', 'p25-spire', 'p25-tree', 'p25-vent', 'rocks-l', 'rocks', 'sac', 'spire', 'stalk-dead', 'stalk', 'tentacle'],
  masks(w, m, near) { // r lava, g scree round rocks, b mud
    for (const cr of w.cracks) { if (!near(cr.x, cr.y, cr.r + 40)) continue; const Q = gkCrackShape(cr);
      for (const [wd, a] of [[30, 0.1], [20, 0.12], [12, 0.13]]) { m.strokeStyle = 'rgba(255,0,0,' + a + ')'; m.lineWidth = wd; m.beginPath(); for (const q of Q) { m.moveTo(q.l[0], q.l[1]); for (let k = 2; k < q.l.length; k += 2) m.lineTo(q.l[k], q.l[k + 1]); } m.stroke(); }
      for (const [sc, a] of [[2.1, 0.22], [1.4, 0.28]]) { m.fillStyle = 'rgba(255,0,0,' + a + ')'; m.beginPath(); for (const q of Q) gkCrackPoly(m, q, sc, 0, 0); m.fill(); } }
    for (const p of w.pools) if (near(p.x, p.y, p.r * 1.7)) for (let i = 0; i < 12; i++) { smoothBlob(m, p.x, p.y, p.r * (1.5 - i * 0.075), p.edge); m.fillStyle = 'rgba(255,0,0,.085)'; m.fill(); }
    for (const t of w.terr || []) if (t.k === 'mud' && near(t.x, t.y, t.R * 1.9)) for (let i = 0; i < 10; i++) { smoothBlob(m, t.x, t.y, t.R * (1.2 - i * 0.05), t.edge); m.fillStyle = 'rgba(0,0,255,.1)'; m.fill(); }
    for (const k of w.rocks) if (near(k.x, k.y, k.r * 1.8)) { const q = m.createRadialGradient(k.x, k.y, k.r * 0.8, k.x, k.y, k.r * 1.75); q.addColorStop(0, 'rgba(0,255,0,.95)'); q.addColorStop(0.45, 'rgba(0,255,0,.6)'); q.addColorStop(1, 'rgba(0,255,0,0)'); m.fillStyle = q; m.fillRect(k.x - k.r * 1.8, k.y - k.r * 1.8, k.r * 3.6, k.r * 3.6); }
      if (dcEmber(w)) for (const e of w.deco.embers) if (near(e.x, e.y, 3)) { m.fillStyle = 'rgba(255,0,0,.8)'; m.beginPath(); m.arc(e.x, e.y, 1.1, 0, TAU); m.fill(); }
  },
  emits: (w, near) => w.cracks.some(c => near(c.x, c.y, c.r + 20)) || w.pools.some(p => near(p.x, p.y, p.r * 1.5)) || (dcEmber(w) && w.deco.embers.some(e => near(e.x, e.y, 3))),
  // region, field, fns and glsl: 07o-ash25.js, next to the land they paint
};
