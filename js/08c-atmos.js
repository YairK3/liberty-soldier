/* Atmosphere: sky light, weather, fog and post effects for the AAA pass (loaded after 08b-daynight, before 09-render). */
/*
  What lives here (called from 08-fx.js, 08b-daynight.js and draw() in 09-render.js):
  - the sky model: atmSky(pal) turns the hour, biome and weather into a sunlit colour and a shadow colour (ATM.lit / ATM.shd).
    renderLighting fills the light map with the sunlit colour and atmSkyLight() lays drifting, world-anchored cloud shadows over
    it in the shadow colour (long and streaked along the sun at dawn and dusk), so ground and units darken and cool together.
  - atmGlow(): sun (or moon) shafts in the glow map; atmLightPost(): lightning that lights the world and throws rock shadows,
    then the lens vignette multiplied into the light map (no separate full-screen pass).
  - atmAir(): one low-resolution "air" buffer per frame with the moving volume: fog banks in two parallax layers, blizzard and
    storm sheets, spindrift low over snow, ground mist at dawn and night, light scattered by the fog. It keeps the visibility
    hole round the soldier (WEATHER[k].clear / veil) and is drawn over the scene once.
  - atmMotes() / atmStorm(): biome motes and weather particles in three depth layers (far small and sharp, near big and soft).
  - atmBloom(): highlight bloom / halation taken from a quarter-resolution copy of the lit scene, added with the glow map.
  - atmGrade(): the filmic grade: a toe, a warm shoulder and cool lifted blacks as three flat fills, per biome and hour.
  Everything is Canvas 2D calls; on the WebGL renderer (08z-gl.js, docs/webgl.md) the same calls run on the GPU and the per-frame
  buffers here are GPU render targets (fxTarget / fxSurf).
*/
const ATM = { T: 512, tex: null, slot: {}, key: '', dx: 0, dy: 0, wt: 0, sx: 0, sy: 0,
  lit: [1, 1, 1], shd: [0.6, 0.6, 0.6], litS: 'rgb(255,255,255)', shdS: '153,153,153', ambS: 'rgb(255,255,255)', lum: 1, cloudK: 1, torch: 0,
  sky: { stretch: 1, shaft: 0, mist: 0, sun: [255, 240, 220] }, bolt: { t: 9, dx: 0, dy: 0, k: 0 }, pf: 0,
  air: null, actx: null, vig: null, vigKey: '', b4: null, b8: null, b16: null, gfin: null, gradeKey: '', toe: '', sho: '', lift: '', sat: 0 };

/* light over the day. Per key: sunlit r g b, shadow r g b (both × the biome's daylight colour), cloud-shadow stretch along the
   sun, shaft strength, ground mist. The key light always comes from the top-left (the baked shadows cannot turn), so the hour
   changes colour, contrast, softness and haze, never the direction. */
const SKY_N = [0.215, 0.275, 0.44, 0.12, 0.16, 0.285, 1.25, 0.16, 0.22];
const SKY_D = [1.0, 0.985, 0.955, 0.53, 0.61, 0.79, 1, 0.08, 0.04];
const SKY_KEYS = [[0, SKY_N], [4.7, SKY_N], [6.3, [0.98, 0.79, 0.62, 0.47, 0.51, 0.72, 2.6, 1, 0.5]], [8.2, SKY_D], [16.3, SKY_D],
  [18.7, [1.0, 0.8, 0.55, 0.45, 0.5, 0.76, 3, 1, 0.16]], [20.6, SKY_N], [24, SKY_N]];
const SUN_TH = Math.atan2(0.8, 0.6); // ground direction of the key light (top-left to bottom-right), as LIGHT_X / LIGHT_Y in 07-art
/* per-biome air: how much ground mist, its colour, light tint of storms, skylight colour in cloud shadow, how blue the shade is */
const ATM_BIOME = {
  spores: { mist: 1, mistC: [168, 176, 170], storm: [205, 160, 110], sky: '16,26,52', cool: 1 },
  ash: { mist: 0.8, mistC: [120, 112, 110], storm: [150, 118, 100], sky: '20,20,26', cool: 0.4 },   // a smoky sky: little blue in the shade
  snow: { mist: 0.9, mistC: [200, 212, 226], storm: [200, 212, 230], sky: '14,24,46', cool: 0.8 },
};

function atmSS(a, b, x) { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
function atmQ(v) { return clamp((Math.round(v) >> 2) << 2, 0, 255); } // colours in steps of 4, so tinted sprites are rebuilt rarely
function atmRgb(c, k) { return atmQ(c[0] * k) + ',' + atmQ(c[1] * k) + ',' + atmQ(c[2] * k); }

/* ---------- textures: tiling noise masks (white, alpha = density), built once ---------- */
function atmBuild() {
  if (ATM.tex) return;
  const T = ATM.T, mk = (fn) => { const c = fxCanvas(T, T), g = c.getContext('2d'), id = g.createImageData(T, T), d = id.data; for (let i = 0, j = 0; i < T * T; i++, j += 4) { d[j] = d[j + 1] = d[j + 2] = 255; d[j + 3] = fn(i) * 255; } g.putImageData(id, 0, 0); return c; };
  // value noise is grid-aligned (it reads as boxes once stretched), so the base fields are bent by two slow warp fields first
  const wA = fbm(T, 2, 3, 1213, 0.5), wB = fbm(T, 2, 3, 8087, 0.5);
  const warp = (n, amt) => { const o = new Float32Array(T * T); for (let y = 0, i = 0; y < T; y++) for (let x = 0; x < T; x++, i++) {
    const fx = x + (wA[i] - 0.5) * amt + T * 4, fy = y + (wB[i] - 0.5) * amt + T * 4, x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0, xa = x0 % T, xb = (x0 + 1) % T, ya = (y0 % T) * T, yb = ((y0 + 1) % T) * T;
    o[i] = (n[ya + xa] * (1 - tx) + n[ya + xb] * tx) * (1 - ty) + (n[yb + xa] * (1 - tx) + n[yb + xb] * tx) * ty; } return o; };
  // streaks: value noise on a stretched lattice (cx cells along, cy across), so it tiles without repeating across the wind
  const aniso = (cx, cy, seed) => { const r = mulberry32(seed), L = new Float32Array(cx * cy), o = new Float32Array(T * T); for (let i = 0; i < L.length; i++) L[i] = r();
    for (let y = 0, i = 0; y < T; y++) { const fy = y * cy / T, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), r0 = (y0 % cy) * cx, r1 = ((y0 + 1) % cy) * cx;
      for (let x = 0; x < T; x++, i++) { const fx = x * cx / T, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), c0 = x0 % cx, c1 = (x0 + 1) % cx;
        const a = L[r0 + c0] + (L[r0 + c1] - L[r0 + c0]) * sx, b = L[r1 + c0] + (L[r1 + c1] - L[r1 + c0]) * sx; o[i] = a + (b - a) * sy; } } return o; };
  const n1 = warp(fbm(T, 4, 5, 7711, 0.52), 150), n2 = fbm(T, 8, 5, 9133, 0.55), n3 = warp(fbm(T, 4, 4, 5501, 0.5), 170), n4 = warp(fbm(T, 16, 4, 3307, 0.6), 60);
  const s1 = warp(aniso(10, 56, 611), 44), s2 = warp(aniso(20, 128, 977), 22);
  ATM.tex = {
    cloud: mk(i => atmSS(0.42, 0.78, n1[i])),                // cloud cover: soft-edged masses with open sky between
    gap: mk(i => 1 - atmSS(0.42, 0.6, n1[i])),               // the open sky between them (sun shafts)
    puff: mk(i => atmSS(0.3, 0.72, n3[i])),                  // smooth density, for fog banks
    wisp: mk(i => { const v = 1 - Math.abs(2 * n2[i] - 1); return atmSS(0.7, 0.98, v) * atmSS(0.3, 0.62, n3[i]); }), // filaments
    grit: mk(i => atmSS(0.52, 0.8, n4[i]) * atmSS(0.35, 0.6, n1[i])), // fine streaky sheets, patchy
    // spindrift: soft streamers along x that come in patches, thin to nothing between them
    drift: mk(i => atmSS(0.52, 0.9, s1[i] * 0.6 + s2[i] * 0.4) * atmSS(0.46, 0.72, n3[i])),
    sheet: mk(i => atmSS(0.4, 0.85, s1[i] * 0.5 + s2[i] * 0.5) * (0.35 + 0.65 * atmSS(0.3, 0.7, n1[i]))), // storm sheets: long soft streaks
  };
  // near-camera streak (soft line) for big out-of-focus flakes and grit
  ATM.streak = fxCanvas(96, 24);
  { const g = ATM.streak.getContext('2d'); for (let i = 0; i < 7; i++) { const gr = g.createRadialGradient(18 + i * 10, 12, 0, 18 + i * 10, 12, 12); gr.addColorStop(0, 'rgba(255,255,255,' + (0.1 + 0.05 * Math.sin(i / 6 * Math.PI)) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 96, 24); } }
}
function atmPat(slot, tex, rgb) { // a repeating pattern of one mask tinted with one colour; re-tinted only when that colour changes
  atmBuild();
  let s = ATM.slot[slot]; if (!s) s = ATM.slot[slot] = { c: fxCanvas(ATM.T, ATM.T), key: '', pat: null };
  const key = tex + rgb; if (s.key === key) return s.pat;
  const g = s.c.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(ATM.tex[tex], 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(' + rgb + ')'; g.fillRect(0, 0, ATM.T, ATM.T);
  s.key = key; s.pat = g.createPattern(s.c, 'repeat'); return s.pat;
}
/* fill a buffer with a pattern layer anchored in the world. k: buffer pixels per screen pixel; par: parallax (1 = on the ground,
   more = nearer the camera); th: rotation; ux, uy: world units per texel along and across; dx, dy: drift so far (world units). */
function atmLayer(g, pat, k, par, th, ux, uy, dx, dy, alpha, m) { // m: extra margin in buffer pixels round the view (atmLayerC)
  if (alpha < 0.004) return;
  m = m || 0;
  const S = SCALE * k, cx = G.cam.x * par, cy = camPY() * par, c = Math.cos(th), s = Math.sin(th), T = ATM.T;
  const qx = ((c * dx + s * dy) / ux) % T, qy = ((-s * dx + c * dy) / uy) % T;
  g.setTransform(S, 0, 0, S, (VW / 2 + ATM.sx) * k + m - cx * S, (VH / 2 + ATM.sy) * k + m - cy * S);
  g.rotate(th); g.scale(ux, uy); g.translate(qx, qy);
  const lx = (c * cx + s * cy) / ux - qx, ly = (-s * cx + c * cy) / uy - qy, L = (Math.hypot(VW, VH) * 0.5 / SCALE + m * 1.5 / S) / Math.min(ux, uy) + 2;
  g.globalAlpha = Math.min(1, alpha); g.fillStyle = pat; g.fillRect(lx - L, ly - L, L * 2, L * 2);
}
/* The same layer through a cache: a rotated, stretched pattern fill is the costly part (several ms a layer in software raster), and
   every layer is a rigid function of the camera, the zoom and its own drift. So each slot keeps the layer rendered once, at full
   strength, over the view plus a margin, and every frame draws that buffer back moved by how far the camera and the drift went
   since (and scaled by the zoom change), at this frame's alpha and blend mode. Content and alpha are exactly those of atmLayer up to
   one bilinear resample of very soft noise. A slot re-renders when its pattern or shape changes, when the zoom has changed by more
   than 2%, or when the margin runs short; at most one slot that is merely running short re-renders per frame (ATM.cf). */
const ATM_C = {}, ATM_CM = 40; // slots; margin in buffer pixels
function atmLayerC(g, slot, pat, k, par, th, ux, uy, dx, dy, alpha) {
  if (alpha < 0.004) return;
  const bw = Math.ceil(VW * k), bh = Math.ceil(VH * k), S1 = SCALE * k;
  let L = ATM_C[slot];
  if (!L) L = ATM_C[slot] = { c: null, g: null, m: ATM_CM, pat: null, k: 0, par: 0, th: 0, ux: 0, uy: 0, S0: 0, ox: 0, oy: 0, cx: 0, cy: 0, dx: 0, dy: 0, used: 0, at: 0 };
  let m = L.m;
  L.used = ATM.frame;
  const O1x = (VW / 2 + ATM.sx) * k, O1y = (VH / 2 + ATM.sy) * k;
  let fresh = !L.c || L.c.width !== bw + m * 2 || L.c.height !== bh + m * 2 || L.pat !== pat || L.k !== k || L.par !== par || L.th !== th || L.ux !== ux || L.uy !== uy;
  let r = 0, e = 0, f = 0;
  if (!fresh) {
    r = S1 / L.S0;
    const Dx = G.cam.x * par - L.cx - (dx - L.dx), Dy = camPY() * par - L.cy - (dy - L.dy);
    e = O1x - r * (L.ox + L.S0 * Dx); f = O1y - r * (L.oy + L.S0 * Dy);
    const sl = Math.min(-e, -f, e + L.c.width * r - bw, f + L.c.height * r - bh); // spare margin left on the tightest side
    if (sl < 0 || Math.abs(r - 1) > 0.02) { fresh = true; if (sl < 0 && ATM.frame - L.at < 12 && m < 192) m = L.m = Math.round(m * 1.5); } // a fast layer (storm sheets) gets a wider margin
    else if (sl < m * 0.4 && ATM.cf !== ATM.frame) { ATM.cf = ATM.frame; fresh = true; } // running short: re-render, one slot a frame
  }
  if (fresh) {
    if (!L.c || L.c.width !== bw + m * 2 || L.c.height !== bh + m * 2) { if (L.c && L.c.destroy) L.c.destroy(); L.c = fxTarget(bw + m * 2, bh + m * 2); L.g = L.c.getContext('2d'); }
    const cg = L.g; cg.setTransform(1, 0, 0, 1, 0, 0); cg.globalCompositeOperation = 'source-over'; cg.globalAlpha = 1; cg.clearRect(0, 0, L.c.width, L.c.height);
    atmLayer(cg, pat, k, par, th, ux, uy, dx, dy, 1, m);
    L.pat = pat; L.k = k; L.par = par; L.th = th; L.ux = ux; L.uy = uy; L.S0 = S1; L.ox = O1x + m; L.oy = O1y + m;
    L.cx = G.cam.x * par; L.cy = camPY() * par; L.dx = dx; L.dy = dy; L.at = ATM.frame;
    r = 1; e = O1x - L.ox; f = O1y - L.oy;
  }
  // At half resolution and finer, an unscaled redraw snaps to whole pixels (an aligned copy instead of a filtered resample, a third of
  // the cost in software raster); the soft layers land at most a pixel of a half-size buffer from where they belong.
  if (k >= 0.5 && Math.abs(r - 1) < 0.0005) { r = 1; e = Math.round(e); f = Math.round(f); }
  g.setTransform(r, 0, 0, r, e, f); g.globalAlpha = Math.min(1, alpha); g.drawImage(L.c, 0, 0);
}
function atmCacheTrim() { // from atmTick: drop the buffers of layers not drawn for a few seconds (weather ended, time of day moved on)
  ATM.frame = (ATM.frame || 0) + 1;
  if (ATM.frame % 120) return;
  for (const k in ATM_C) if (ATM.frame - ATM_C[k].used > 240) { const c = ATM_C[k].c; if (c && c.destroy) c.destroy(); delete ATM_C[k]; }
}

/* ---------- the sky: sunlit and shadow colours for this hour, biome and weather ---------- */
function atmSky(pal) {
  const hzK = G.hz ? (G.hz.k === 'ion' && G.hz.on > 0 ? 'i' : G.hz.k === 'heat' ? 'h' : '') : '';
  const key = pal.name + envAmbKey() + hzK; // envAmbKey also refreshes DN
  if (key === ATM.key) return; ATM.key = key;
  const h = DN.h; let i = 0; while (i < SKY_KEYS.length - 2 && SKY_KEYS[i + 1][0] <= h) i++;
  const h0 = SKY_KEYS[i][0], a = SKY_KEYS[i][1], h1 = SKY_KEYS[i + 1][0], b = SKY_KEYS[i + 1][1], f = h1 > h0 ? clamp((h - h0) / (h1 - h0), 0, 1) : 0;
  const base = (pal.ambient || AMBIENT).match(/\d+/g), lit = ATM.lit, shd = ATM.shd, S = ATM.sky, B = ATM_BIOME[pal.weather] || ATM_BIOME.ash;
  for (let c = 0; c < 3; c++) { const bc = base[c] / 255; lit[c] = lerp(a[c], b[c], f) * bc; shd[c] = lerp(a[c + 3], b[c + 3], f) * (0.35 + 0.65 * bc); S.sun[c] = lerp(a[c], b[c], f) * 255; }
  { const gy = shd[0] * 0.3 + shd[1] * 0.55 + shd[2] * 0.15; for (let c = 0; c < 3; c++) shd[c] = lerp(gy, shd[c], B.cool); }
  S.stretch = lerp(a[6], b[6], f); S.shaft = lerp(a[7], b[7], f); S.mist = lerp(a[8], b[8], f) * B.mist;
  if (V25.on) l25Sky(pal, h, lit, shd, S); // 2.5D: a look per planet and hour (08k)
  let cloudK = 1;
  const k = G.tut ? null : G.world && G.world.weather, dens = WX.dens, l = (lit[0] * 0.3 + lit[1] * 0.55 + lit[2] * 0.15);
  if (k === 'fog') { const gy = (lit[0] + lit[1] + lit[2]) / 3 * 0.86; for (let c = 0; c < 3; c++) lit[c] = lerp(lit[c], gy, 0.4 * dens); cloudK = 1 - 0.8 * dens; } // flat, soft grey light
  else if (k === 'blizzard') { const cc = [0.8, 0.86, 0.95]; for (let c = 0; c < 3; c++) lit[c] = lerp(lit[c], cc[c] * (0.25 + 0.75 * l), 0.5 * dens); cloudK = 1 - 0.85 * dens; }
  else if (isStorm(k)) { const cc = B.storm; for (let c = 0; c < 3; c++) lit[c] = lerp(lit[c], cc[c] / 255 * (0.3 + 0.7 * l) * 0.74, 0.62 * dens); cloudK = 1 - 0.75 * dens; } // brownout
  if (hzK === 'i') { lit[0] *= 0.62; lit[1] *= 0.68; lit[2] *= 0.86; cloudK *= 0.4; } // ion storm: a dark, charged sky
  if (hzK === 'h') { lit[0] = Math.min(1, lit[0] * 1.03); lit[2] *= 0.9; shd[2] *= 0.92; }
  for (let c = 0; c < 3; c++) { lit[c] = clamp(lit[c], 0, 1); shd[c] = Math.min(shd[c], lit[c] * 0.97); shd[c] = lerp(lit[c], shd[c], cloudK * 0.62); } // 0.62: cloud shadows stay a soft dimming, never dark pools
  ATM.cloudK = cloudK; ATM.lum = lit[0] * 0.3 + lit[1] * 0.55 + lit[2] * 0.15;
  ATM.torch = atmSS(0.3, 0.62, 1 - ATM.lum); // how much hand-held light matters: 0 in daylight, 1 at night
  ATM.litS = 'rgb(' + ((lit[0] * 255) | 0) + ',' + ((lit[1] * 255) | 0) + ',' + ((lit[2] * 255) | 0) + ')';
  ATM.shdS = atmRgb(shd, 255);
  ATM.ambS = 'rgb(' + (((lit[0] * 0.7 + shd[0] * 0.3) * 255) | 0) + ',' + (((lit[1] * 0.7 + shd[1] * 0.3) * 255) | 0) + ',' + (((lit[2] * 0.7 + shd[2] * 0.3) * 255) | 0) + ')';
}
function atmTick(dt, sx, sy) { // once a frame, from draw(): wind drift (integrated, so a turning wind never makes the layers jump)
  atmCacheTrim();
  const g = 1 + 2.2 * (WX.gust || 0) + (G.world && G.world.weather === 'blizzard' ? 1.2 * WX.dens : 0), a = WX.ang || 0;
  ATM.dx += Math.cos(a) * dt * g; ATM.dy += Math.sin(a) * dt * g; ATM.wt += dt; ATM.sx = sx; ATM.sy = sy;
  if (ATM.bolt.t < 9) ATM.bolt.t += dt;
  if (G.world) atmSky(G.world.pal);
}
function atmReset() { ATM.dx = ATM.dy = ATM.wt = 0; ATM.key = ''; ATM.bolt.t = 9; ATM.pf = 0; } // from envStart: the same scene always starts the same

/* ---------- light map: cloud shadows, shafts, lightning, vignette ---------- */
function atmSkyLight(lg) { // right after the light map is filled with the sunlit colour
  const K = ATM.cloudK; if (K < 0.04 || FX.reducedWeather) return; if (wx25Clouds(lg)) return; // 2.5D: 08l-air25
  const pat = atmPat('cs', 'cloud', ATM.shdS), st = ATM.sky.stretch, U = 3.4, go = lg.globalCompositeOperation;
  lg.save(); lg.globalCompositeOperation = 'source-over';
  atmLayerC(lg, 'L1', pat, FX.lk, 1, SUN_TH, U * st, U, ATM.dx * 15, ATM.dy * 15, 0.9 * K);           // high, slow deck
  atmLayerC(lg, 'L2', pat, FX.lk, 1, SUN_TH, U * 0.52 * st, U * 0.52, ATM.dx * 27 + 370, ATM.dy * 27 + 140, 0.34 * K); // lower, faster scud
  lg.restore(); lg.globalAlpha = 1; lg.globalCompositeOperation = go;
}
function atmGlow(gg) { if (g25On()) return; // (2.5D: 08l-air25) from dnLights (after the flashlight beam): light shafts hanging in the air where the sun gets through
  const S = ATM.sky, w = G.world, fogK = w.weather && !G.tut ? WX.dens : 0;
  const a = S.shaft * ATM.cloudK * (0.1 + 0.12 * S.mist) + S.shaft * fogK * 0.05, f = ATM.cloudK * (1 - DN.dark) * (0.45 + 0.55 * S.shaft); if (FX.reducedWeather) return;
  const st = S.stretch, U = 3.4, go = gg.globalCompositeOperation;
  gg.save(); gg.globalCompositeOperation = 'lighter';
  // skylight: where a cloud hides the sun, the blue of the sky is what is left (it is this that makes the shadows cool on red ground)
  if (f > 0.05) atmLayerC(gg, 'L3', atmPat('fill', 'cloud', (ATM_BIOME[w.pal.weather] || ATM_BIOME.ash).sky), FX.gk, 1, SUN_TH, U * st, U, ATM.dx * 15, ATM.dy * 15, f * 0.3);
  if (a >= 0.012) atmLayerC(gg, 'L4', atmPat('gap', 'gap', atmRgb(S.sun, ATM.lum > 0.4 ? 0.9 : 0.55)), FX.gk, 1.06, SUN_TH, U * st, U, ATM.dx * 15 - 26, ATM.dy * 15 - 34, a);
  gg.restore(); gg.globalAlpha = 1; gg.globalCompositeOperation = go;
}
function atmVig() { // lens vignette: soft, neutral, a little cool; multiplied into the light map
  const key = VW + 'x' + VH; if (ATM.vigKey === key && ATM.vig) return ATM.vig;
  ATM.vigKey = key; const W = 256, H = Math.max(8, Math.round(256 * VH / VW)), c = ATM.vig = fxCanvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.save(); g.translate(W / 2, H / 2); g.scale(1, H / W); // elliptical, like a lens on a wide frame
  const gr = g.createRadialGradient(0, 0, W * 0.3, 0, 0, W * 0.74);
  gr.addColorStop(0, 'rgba(118,122,134,0)'); gr.addColorStop(0.5, 'rgba(118,122,134,.2)'); gr.addColorStop(0.8, 'rgba(96,100,114,.5)'); gr.addColorStop(1, 'rgba(84,88,104,.72)');
  g.fillStyle = gr; g.fillRect(-W, -W, W * 2, W * 2); g.restore();
  return c;
}
function atmLightPost(lg, w, vis) { // from updateLighting, after every light is in
  const B = ATM.bolt, ion = G.hz && G.hz.k === 'ion' && G.hz.on > 0;
  if (ion && G.flash > ATM.pf + 0.04 && B.t > 0.3) { const a = Math.random() * TAU; B.t = 0; B.dx = Math.cos(a); B.dy = Math.sin(a); B.k = 0.7 + Math.random() * 0.3; } // a strike somewhere off-screen
  ATM.pf = G.flash || 0;
  if (B.t < 0.5 && !g25On()) { // two quick pulses, then the afterglow; the world is lit from the strike's side and rocks throw hard shadows away from it
    const t = B.t, I = (t < 0.07 ? 1 : t < 0.12 ? 0.25 : t < 0.2 ? 0.75 : 0.75 * Math.max(0, 1 - (t - 0.2) / 0.3)) * B.k * SAVE.acc.flash;
    if (I > 0.01) {
      lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = 'lighter'; lg.globalAlpha = 1;
      lg.fillStyle = 'rgba(176,200,255,' + (0.62 * I).toFixed(3) + ')'; lg.fillRect(0, 0, FX.light.width, FX.light.height);
      if (FX.shadows) {
        worldXf(lg, FX.lk, ATM.sx, ATM.sy);
        lg.globalCompositeOperation = 'source-over'; lg.fillStyle = ATM.ambS; lg.globalAlpha = Math.min(0.8, 0.85 * I); lg.beginPath();
        const ux = -B.dx, uy = -B.dy, nx = -uy, ny = ux;
        for (const rk of w.rocks) { if (!vis(rk.x, rk.y, rk.r * 4)) continue; const r = rk.r * 0.82, e = rk.r * 2.6;
          lg.moveTo(rk.x + nx * r, rk.y + ny * r); lg.lineTo(rk.x + ux * e + nx * r * 1.25, rk.y + uy * e + ny * r * 1.25); lg.lineTo(rk.x + ux * e - nx * r * 1.25, rk.y + uy * e - ny * r * 1.25); lg.lineTo(rk.x - nx * r, rk.y - ny * r); lg.closePath(); }
        for (const al of G.aliens) { if (al.r < 16 || al.emerge > 0 || al.under || !vis(al.x, al.y, al.r * 4)) continue; const r = al.r * 0.8, e = al.r * 2;
          lg.moveTo(al.x + nx * r, al.y + ny * r); lg.lineTo(al.x + ux * e + nx * r, al.y + uy * e + ny * r); lg.lineTo(al.x + ux * e - nx * r, al.y + uy * e - ny * r); lg.lineTo(al.x - nx * r, al.y - ny * r); lg.closePath(); }
        lg.fill();
      }
    }
  }
  lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalAlpha = 1; lg.globalCompositeOperation = 'multiply';
  lg.drawImage(atmVig(), 0, 0, FX.light.width, FX.light.height);
  lg.globalCompositeOperation = 'source-over';
}

/* ---------- highlight bloom / halation ---------- */
/* The lit scene is copied to a quarter-size buffer, everything below a threshold is burnt away (color-burn with a constant is a
   per-channel threshold), the rest is blurred by down- and up-scaling, tinted warm and added to a copy of the glow map, which
   compositeLighting then draws once. No extra full-screen pass. */
const ATM_BURN = `#version 300 es
precision highp float; uniform sampler2D u_src; uniform vec2 u_px; out vec4 o;
void main() { vec3 b = floor(textureLod(u_src, gl_FragCoord.xy * u_px, 0.0).rgb * 255.0 + 0.5) / 255.0, s = vec3(66.0, 70.0, 78.0) / 255.0; o = vec4(mix(1.0 - min(vec3(1.0), (1.0 - b) / s), vec3(1.0), step(1.0, b)), 1.0); }`;
const ATM_BURNU = (gl, U) => gl.uniform2f(U.u('u_px'), 1 / ATM.b4.width, 1 / ATM.b4.height);
function atmBloom() {
  const gw = FX.glow.width, gh = FX.glow.height;
  if (!ATM.b4 || ATM.b4.lw !== gw || ATM.b4.lh !== gh) { for (const k of ['b4', 'b8', 'b16', 'gfin']) if (ATM[k] && ATM[k].destroy) ATM[k].destroy(); ATM.b4 = fxSurf(gw, gh); ATM.b8 = fxSurf(gw >> 1, gh >> 1, { opaque: true }); ATM.b16 = fxSurf(gw >> 2, gh >> 2); ATM.gfin = fxSurf(gw, gh); }
  const b4 = ATM.b4, b8 = ATM.b8, b16 = ATM.b16, c4 = b4.getContext('2d'), c8 = b8.getContext('2d'), c16 = b16.getContext('2d'), gf = ATM.gfin.getContext('2d');
  if (!GLX.on || !V25.on || !GLX.pass(b4, ATM_BURN, [['u_src', GLX.main, 'lin']], ATM_BURNU)) { // 2.5D: both steps in one (a rounding step apart from these)
    c4.globalCompositeOperation = 'copy'; c4.globalAlpha = 1; c4.drawImage(cv, 0, 0, gw, gh);
    c4.globalCompositeOperation = 'color-burn'; c4.fillStyle = 'rgb(66,70,78)'; c4.fillRect(0, 0, gw, gh); // keep what is brighter than ~0.72
  }
  c8.globalCompositeOperation = 'copy'; c8.drawImage(b4, 0, 0, gw, gh, 0, 0, b8.lw, b8.lh);
  c16.globalCompositeOperation = 'copy'; c16.drawImage(b8, 0, 0, b8.lw, b8.lh, 0, 0, b16.lw, b16.lh);
  c8.globalCompositeOperation = 'lighter'; c8.globalAlpha = 0.8; c8.drawImage(b16, 0, 0, b16.lw, b16.lh, 0, 0, b8.lw, b8.lh); c8.globalAlpha = 1;
  c8.globalCompositeOperation = 'multiply'; c8.fillStyle = 'rgb(255,226,196)'; c8.fillRect(0, 0, b8.lw, b8.lh); // halation: the spill is warm
  gf.globalCompositeOperation = 'copy'; gf.globalAlpha = 1; gf.drawImage(FX.glow, 0, 0);
  gf.globalCompositeOperation = 'lighter'; gf.globalAlpha = 0.3 + 0.16 * ATM.sky.shaft; gf.imageSmoothingQuality = 'high'; gf.drawImage(b8, 0, 0, b8.lw, b8.lh, 0, 0, gw, gh); gf.globalAlpha = 1;
  // lights glow in murk: the veil drawn later dims everything under it, so the blurred glow is put back in ahead of it. (It cannot go
  // into the air buffer itself: glow masks carry alpha where they are black, and that alpha would show as dark boxes in the fog.)
  const wd = G.world && G.world.weather && !G.tut ? WX.dens * WEATHER[G.world.weather].veil : ATM.sky.mist * 0.4;
  if (wd > 0.05 && FX.g2) { gf.globalAlpha = Math.min(1, 0.75 * wd); gf.drawImage(FX.g2, 0, 0, FX.g2.lw, FX.g2.lh, 0, 0, gw, gh); gf.globalAlpha = 1; }
  return ATM.gfin;
}

/* ---------- the air buffer: fog, storm sheets, spindrift, ground mist, scattered light ---------- */
function atmAir(hi, k, dens, psx, psy, ca, sa, air) {
  const w = G.world, S = ATM.sky, W = k ? WEATHER[k] : null, pal = w.pal, B = ATM_BIOME[pal.weather] || ATM_BIOME.ash, lo = !hi || FX.reducedWeather;
  const mist = lo ? 0 : S.mist, snow = pal.weather === 'snow' && !lo;
  if (!W && mist < 0.06 && !snow) return;
  atmBuild();
  const sc = W ? FX.lk : Math.max(FX.gk, 0.25), bw = Math.ceil(VW * sc), bh = Math.ceil(VH * sc);
  if (!ATM.air || ATM.air.width !== bw || ATM.air.height !== bh) { if (ATM.air && ATM.air.destroy) ATM.air.destroy(); ATM.air = fxTarget(bw, bh); ATM.actx = ATM.air.getContext('2d'); }
  const g = ATM.actx, wa = w.windA || 0, dx = ATM.dx, dy = ATM.dy;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, bw, bh);
  if (W) {
    const c = W.rgb, col = atmRgb(c, air), A = 0.53 * W.veil * dens;
    // the body of the weather: an even veil plus two drifting layers at different depths, so it thickens and thins as it moves
    g.globalAlpha = A * (k === 'fog' ? 0.5 : 0.42); g.fillStyle = 'rgb(' + col + ')'; g.fillRect(0, 0, bw, bh);
    if (!lo) {
      if (k === 'fog') {
        atmLayerC(g, 'L5', atmPat('a1', 'puff', col), sc, 1, 0.3, 2.7, 2.7, dx * 9, dy * 9, A * 0.62);
        atmLayerC(g, 'L6', atmPat('a2', 'cloud', col), sc, 1.3, 1.1, 1.7, 1.7, dx * 21 + 90, dy * 21 + 310, A * 0.5);
      } else if (k === 'blizzard') {
        atmLayerC(g, 'L7', atmPat('a1', 'puff', col), sc, 1.15, wa, 5.2, 2.2, dx * 150, dy * 150, A * 0.6);       // gust fronts sweeping through
        atmLayerC(g, 'L8', atmPat('a2', 'sheet', atmRgb([236, 242, 252], air)), sc, 1.45, wa, 2.6, 2.2, dx * 330 + 200, dy * 330, 0.4 * dens);
      } else {
        atmLayerC(g, 'L9', atmPat('a1', 'puff', col), sc, 1.2, wa, 6, 2.2, dx * 120, dy * 120, A * 0.75);         // rolling dust walls
        atmLayerC(g, 'L10', atmPat('a2', 'sheet', atmRgb(c, air * 1.25)), sc, 1.5, wa, 3, 2.4, dx * 260 + 120, dy * 260 + 60, 0.45 * dens);
      }
      if (S.shaft > 0.25 && ATM.cloudK < 0.9) { g.globalCompositeOperation = 'lighter'; // low sun through the murk
        atmLayerC(g, 'L11', atmPat('a3', 'gap', atmRgb(S.sun, 0.5)), sc, 1.1, SUN_TH, 3.4 * S.stretch, 3.4, dx * 15 - 40, dy * 15 - 52, 0.3 * S.shaft * dens * (1 - ATM.cloudK)); g.globalCompositeOperation = 'source-over'; }
    }
    // the clear pocket round the soldier (the same radii and falloff as the visibility rules: W.clear, W.veil)
    const R0 = W.clear * (1.25 - 0.25 * dens) * SCALE, R1 = R0 + (k === 'fog' ? 95 : 130) * SCALE, cx = psx + ca * 50 * SCALE, cy = psy + sa * 50 * SCALE;
    const keep = 0.06 + (isStorm(k) ? 0.2 * WX.gust : 0);
    g.setTransform(sc, 0, 0, sc, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out';
    g.drawImage(atmPocket(R0 * 0.5 / R1, keep), cx - R1, cy - R1, R1 * 2, R1 * 2); g.globalCompositeOperation = 'source-over'; // nothing changes beyond R1
  } else if (mist >= 0.06) { // no weather: thin ground mist at dawn, dusk and night, lit by whatever shines through it
    const lt = ATM.lit, mc = [B.mistC[0] * (0.45 + 0.55 * lt[0]), B.mistC[1] * (0.45 + 0.55 * lt[1]), B.mistC[2] * (0.45 + 0.55 * lt[2])], col = atmRgb(mc, 1); // mist takes the colour of the light on it
    atmLayerC(g, 'L12', atmPat('a1', 'puff', col), sc, 1, 0.3, 2.4, 2.4, dx * 7, dy * 7, mist * 0.3);
    atmLayerC(g, 'L13', atmPat('a2', 'wisp', col), sc, 1.25, 0.9, 3.2, 1.8, dx * 16 + 200, dy * 16 + 80, mist * 0.34);
  }
  if (snow) { // spindrift: snow snaking low over the ground along the wind (also inside the clear pocket: it is at your feet)
    const bz = k === 'blizzard' ? dens : 0, col = atmRgb([232, 240, 252], 0.2 + 0.8 * air);
    const sp = atmPat('s1', 'drift', col);
    atmLayerC(g, 'L14', sp, sc, 1, wa, 1.5, 1.5, dx * (64 + bz * 70), dy * (64 + bz * 70), 0.24 + 0.22 * bz);
    atmLayerC(g, 'L15', sp, sc, 1.03, wa + 0.05, 0.9, 0.9, dx * 96 + 160, dy * 96 + 420, 0.2 + 0.22 * bz);
  } else if (isStorm(k) && !lo && W) { // grit racing over the ground in a gust
    atmLayerC(g, 'L16', atmPat('s1', 'drift', atmRgb(W.rgb, air * 1.3)), sc, 1, wa, 2, 1.6, dx * 140, dy * 140, 0.4 * WX.gust);
  }
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
  ctx.drawImage(ATM.air, 0, 0, VW, VH);
}

/* the clear pocket's falloff as a sprite (the radial gradient atmAir used to fill the whole buffer with every frame): alpha 1 - keep
   inside q of the radius, .36 at 55% of the way out, 0 at the edge and beyond. Rebuilt only when q or keep moves by a hundredth. */
const ATM_POCKET = { key: -1, c: null };
function atmPocket(q, keep) {
  const key = Math.round(q * 100) * 1000 + Math.round(keep * 100); if (ATM_POCKET.key === key) return ATM_POCKET.c;
  const c = ATM_POCKET.c || (ATM_POCKET.c = fxCanvas(256, 256)), g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 128 * Math.round(q * 100) / 100, 128, 128, 128);
  gr.addColorStop(0, 'rgba(0,0,0,' + (1 - Math.round(keep * 100) / 100).toFixed(3) + ')'); gr.addColorStop(0.55, 'rgba(0,0,0,.36)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'copy'; g.fillStyle = gr; g.fillRect(0, 0, 256, 256); ATM_POCKET.key = key; return c;
}

/* ---------- particles in three depth layers ---------- */
const ATM_P = [];
{ const r = mulberry32(4177); for (let i = 0; i < 360; i++) ATM_P.push({ x: r(), y: r(), s: 0.55 + r() * 0.9, v: 0.7 + r() * 0.6, ph: r() * TAU }); }
/* screen position of particle m in a layer: vx, vy px/s, par parallax; wraps over the view plus a margin so nothing pops at the edge */
let ATM_X = 0, ATM_Y = 0;
function atmPos(m, t, vx, vy, par, sway) {
  const M = 60, W = VW + M * 2, H = VH + M * 2;
  ATM_X = ((m.x * W + t * vx * m.v - G.cam.x * SCALE * par + Math.sin(t * 0.8 + m.ph) * sway) % W + W) % W - M;
  ATM_Y = ((m.y * H + t * vy * m.v - camPY() * SCALE * par + Math.cos(t * 0.63 + m.ph * 1.7) * sway * 0.6) % H + H) % H - M;
}
/* biome motes, always in the air (drawAtmosphere): spores, ash and embers, light snow */
function atmMotes(hi) {
  const w = G.world, pal = w.pal, kind = pal.weather, lo = !hi || FX.reducedWeather, t = ATM.wt, u = Math.min(VW, VH) / 900, air = 0.22 + 0.78 * ATM.lum;
  const wx = Math.cos(WX.ang || 0), wy = Math.sin(WX.ang || 0), bz = w.weather === 'blizzard' && !G.tut ? WX.dens : 0;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.lineCap = 'round';
  if (kind === 'snow') {
    if (bz > 0.3) { ctx.lineCap = 'butt'; return; } // the blizzard draws its own
    const n = lo ? 60 : 150, vx = wx * 85 * u, vy = (wy * 85 + 46) * u, l = Math.hypot(vx, vy) || 1, col = atmRgb([236, 242, 252], air);
    ctx.fillStyle = ctx.strokeStyle = 'rgb(' + col + ')';
    ctx.globalAlpha = 0.62; ctx.beginPath(); // far: fine flakes close to the ground
    for (let i = 0; i < n; i += 2) { const m = ATM_P[i]; atmPos(m, t, vx * 0.7, vy * 0.7, 1.05, 10); const s = (1 + m.s * 0.8) * u; ctx.rect(ATM_X, ATM_Y, s, s); }
    ctx.fill();
    ctx.globalAlpha = 0.5; ctx.lineWidth = 1.5 * u; ctx.beginPath(); // middle: short streaks
    for (let i = 1; i < n; i += 3) { const m = ATM_P[i]; atmPos(m, t, vx * 1.5, vy * 1.5, 1.5, 14); const L = (3 + m.s * 3) * u; ctx.moveTo(ATM_X, ATM_Y); ctx.lineTo(ATM_X - vx / l * L, ATM_Y - vy / l * L); }
    ctx.stroke();
    if (!lo) { const spr = lightSprite(col); ctx.globalAlpha = 0.2; // near: big, soft, fast (out of focus)
      for (let i = 2; i < 48; i += 3) { const m = ATM_P[i]; atmPos(m, t, vx * 3.1, vy * 3.1, 2.3, 20); const r = (7 + m.s * 9) * u; ctx.drawImage(spr, ATM_X - r, ATM_Y - r, r * 2, r * 2); } }
  } else if (kind === 'ash') {
    const n = lo ? 40 : 110, vx = (wx * 22 + 8) * u, vy = 30 * u;
    ctx.fillStyle = 'rgb(' + atmRgb([150, 144, 140], air) + ')'; ctx.globalAlpha = 0.55; ctx.beginPath(); // far ash flakes drifting down
    for (let i = 0; i < n; i += 2) { const m = ATM_P[i]; atmPos(m, t, vx, vy, 1.05, 16); const s = (1 + m.s) * u; ctx.rect(ATM_X, ATM_Y, s, s * 0.8); }
    ctx.fill();
    if (!lo) { const spr = softSprite('rgba(70,66,64,.55)'); ctx.globalAlpha = 0.5 * (0.35 + 0.65 * air); // middle: dark soft flakes
      for (let i = 1; i < 60; i += 3) { const m = ATM_P[i]; atmPos(m, t, vx * 1.7, vy * 1.7, 1.6, 22); const r = (2.5 + m.s * 2.5) * u; ctx.drawImage(spr, ATM_X - r, ATM_Y - r, r * 2, r * 2); } }
    ctx.globalCompositeOperation = 'lighter'; // embers ride the heat upward, wobbling and winking out
    const e1 = lightSprite('255,140,50'), e2 = lightSprite('255,214,150'), ne = lo ? 12 : 34;
    for (let i = 0; i < ne; i++) { const m = ATM_P[200 + i], near = i % 5 === 0 && !lo; atmPos(m, t, (wx * 26 + 6) * u * (near ? 2.4 : 1), -(34 + m.s * 26) * u * (near ? 2.2 : 1), near ? 2.2 : 1.25, 26);
      const fl = 0.5 + 0.5 * Math.sin(t * (2.2 + m.s) + m.ph * 3), a = fl * fl; if (a < 0.06) continue;
      if (near) { const r = (9 + m.s * 8) * u; ctx.globalAlpha = 0.2 * a; ctx.drawImage(e1, ATM_X - r, ATM_Y - r, r * 2, r * 2); }
      else { const r = (2.6 + m.s * 2.2) * u; ctx.globalAlpha = 0.75 * a; ctx.drawImage(e1, ATM_X - r, ATM_Y - r, r * 2, r * 2); ctx.globalAlpha = 0.9 * a; ctx.drawImage(e2, ATM_X - r * 0.4, ATM_Y - r * 0.4, r * 0.8, r * 0.8); } }
    ctx.globalCompositeOperation = 'source-over';
  } else { // spores: pale motes rising slowly, a few close to the lens
    const n = lo ? 30 : 80, vx = (wx * 12 + 4) * u, vy = -13 * u, glowA = 0.3 + 0.7 * ATM.torch, col = atmRgb(pal.mote.split(',').map(Number), 0.45 + 0.55 * air);
    ctx.globalCompositeOperation = 'lighter';
    const s0 = lightSprite(col);
    for (let i = 0; i < n; i++) { const m = ATM_P[i], L = i % 9 === 0 && !lo ? 2 : i % 3 === 0 ? 1 : 0; atmPos(m, t, vx * (1 + L * 0.9), vy * (1 + L * 0.9), 1.05 + L * 0.6, 18 + L * 10);
      const tw = 0.6 + 0.4 * Math.sin(t * 1.3 + m.ph * 2), r = (L === 2 ? 10 + m.s * 9 : L === 1 ? 3.4 + m.s * 2 : 1.6 + m.s * 1.1) * u;
      ctx.globalAlpha = (L === 2 ? 0.1 : L === 1 ? 0.3 : 0.42) * tw * (0.55 + 0.45 * glowA); ctx.drawImage(s0, ATM_X - r, ATM_Y - r, r * 2, r * 2); }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt';
}
/* driving snow or grit in a blizzard or storm gust (drawEnvOverlay, after the air buffer) */
function atmStorm(k, dens, air, lo) {
  const t = ATM.wt, u = Math.min(VW, VH) / 900, wx = Math.cos(WX.ang), wy = Math.sin(WX.ang), bz = k === 'blizzard';
  const spd = (bz ? 520 : 760) * u, vx = wx * spd, vy = wy * spd + (bz ? 120 * u : 0), l = Math.hypot(vx, vy) || 1, ux = vx / l, uy = vy / l;
  const c = bz ? [240, 246, 255] : [Math.min(255, WEATHER[k].rgb[0] + 60), Math.min(255, WEATHER[k].rgb[1] + 46), Math.min(255, WEATHER[k].rgb[2] + 34)], la = Math.max(air, 0.35);
  const col = 'rgb(' + atmRgb(c, la) + ')', n = Math.round((lo ? 90 : 300) * Math.min(1, dens * 1.15));
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.strokeStyle = ctx.fillStyle = col; ctx.lineCap = 'round';
  ctx.globalAlpha = 0.5 * Math.min(1, dens * 1.3); ctx.lineWidth = (bz ? 1.2 : 0.9) * u; ctx.beginPath(); // far: fine and dense
  for (let i = 0; i < n; i += 2) { const m = ATM_P[i]; atmPos(m, t, vx * 0.62, vy * 0.62, 1.05, 8); const L = (bz ? 5 : 9) * m.s * u; ctx.moveTo(ATM_X, ATM_Y); ctx.lineTo(ATM_X - ux * L, ATM_Y - uy * L); }
  ctx.stroke();
  ctx.globalAlpha = 0.62 * Math.min(1, dens * 1.3); ctx.lineWidth = (bz ? 2.1 : 1.4) * u; ctx.beginPath(); // middle
  for (let i = 1; i < n; i += 3) { const m = ATM_P[i]; atmPos(m, t, vx, vy, 1.5, 12); const L = (bz ? 11 : 17) * m.s * u; ctx.moveTo(ATM_X, ATM_Y); ctx.lineTo(ATM_X - ux * L, ATM_Y - uy * L); }
  ctx.stroke();
  if (!lo) { // near: a few big soft streaks whipping past the lens
    atmBuild(); const a = Math.atan2(uy, ux), ca = Math.cos(a) * DPR, sa = Math.sin(a) * DPR, nn = Math.round(26 * Math.min(1, dens * 1.15));
    ctx.globalAlpha = bz ? 0.5 : 0.3; if (!bz) ctx.globalCompositeOperation = 'source-over';
    const spr = atmStreak(col);
    for (let i = 0; i < nn; i++) { const m = ATM_P[300 + i]; atmPos(m, t, vx * 1.9, vy * 1.9, 2.4, 16); const L = (70 + m.s * 60) * u, Wd = (9 + m.s * 7) * u;
      ctx.setTransform(ca, sa, -sa, ca, ATM_X * DPR, ATM_Y * DPR); ctx.drawImage(spr, -L, -Wd / 2, L, Wd); }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  ctx.globalAlpha = 1; ctx.lineCap = 'butt';
}
const ATM_STREAK = { key: '', c: null };
function atmStreak(col) { if (ATM_STREAK.key === col) return ATM_STREAK.c; const c = ATM_STREAK.c || (ATM_STREAK.c = fxCanvas(96, 24)), g = c.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(ATM.streak, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, 96, 24); ATM_STREAK.key = col; return c; }

/* ---------- the grade: a toe, a warm shoulder and cool lifted blacks, as three flat fills ---------- */
/* soft-light with a dark constant bends the low and middle tones down (a toe); overlay with a constant above 0.5 gives the lower
   half gain and rolls the upper half off (a shoulder), warm because red gets a little more; screen with a dark blue lifts and
   cools the blacks. Each biome has a day look, and night and the golden hours push it. */
const BIOME_LOOK = {
  spores: { toe: [96, 96, 101], sho: [174, 163, 146], lift: [6, 9, 17], sat: 0 },   // hive: warm earth, teal-blue shadow
  ash: { toe: [98, 98, 100], sho: [176, 169, 160], lift: [8, 8, 11], sat: 0.06 },    // ash: hard, nearly neutral, embers carry the colour
  snow: { toe: [92, 92, 92], sho: [164, 162, 160], lift: [5, 9, 16], sat: 0.2 },  // frost: cold and crisp, held back from pure blue
};
const LOOK_NIGHT = { toe: [8, 6, 0], sho: [-14, -10, -4], lift: [-1, 0, 5], sat: 0 }, LOOK_GOLD = { toe: [-2, 0, 4], sho: [5, 0, -6], lift: [5, 0, 6], sat: 0 };
function atmGrade(pal) {
  const key = ATM.key; if (ATM.gradeKey === key) return; ATM.gradeKey = key;
  const L = BIOME_LOOK[pal.weather] || BIOME_LOOK.ash, n = DN.dark, gd = ATM.sky.shaft * (1 - n) * ATM.cloudK;
  const mix = (f) => 'rgb(' + clamp(Math.round(L[f][0] + LOOK_NIGHT[f][0] * n + LOOK_GOLD[f][0] * gd), 0, 255) + ',' + clamp(Math.round(L[f][1] + LOOK_NIGHT[f][1] * n + LOOK_GOLD[f][1] * gd), 0, 255) + ',' + clamp(Math.round(L[f][2] + LOOK_NIGHT[f][2] * n + LOOK_GOLD[f][2] * gd), 0, 255) + ')';
  ATM.toe = mix('toe'); ATM.sho = mix('sho'); ATM.lift = mix('lift'); ATM.sat = L.sat * (1 + 0.4 * n); if (V25.on) l25Grade();
}
