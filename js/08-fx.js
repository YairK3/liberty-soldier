/* ===================== fx: dynamic lighting, bloom, soft particles, atmosphere, post-processing ===================== */
/*
  Each frame (graphics "high"):
  1. the world is drawn normally (09-render.js),
  2. renderLighting() paints a half-resolution light map (dusk ambient + additive light sprites) and a
     quarter-resolution glow map (only emissive things: fire, muzzle flashes, lava, eyes ...),
  3. the light map is multiplied over the scene and the glow map added on top (cheap bloom),
  4. fog, drifting dust, colour grading, film grain and impact flashes finish the frame.
*/
const FX = { light: null, lctx: null, glow: null, gctx: null, lk: 0.5, gk: 0.25, lightSprites: {}, softSprites: {}, colorInfo: {},
  soft: null, fire: null, cone: null, cloud: null, grainPat: null, ready: false };
const AMBIENT = 'rgb(146,138,166)'; // dusk: everything outside a light is darkened and cooled
function fxOn() { return SAVE.gfx !== 'low'; }

/* short-lived lights from events (muzzle flashes, explosions) */
const LIGHTS = [];
for (let i = 0; i < 64; i++) LIGHTS.push({ life: 0, max: 1, x: 0, y: 0, r: 0, col: '255,255,255', a: 1, sh: false });
let lightIdx = 0;
function addLight(x, y, r, col, life, a, sh, gk) { // sh: casts rock shadows (explosions); gk: scale of its dot in the glow map (default 1)
  FX.reuse = false;
  const L = LIGHTS[lightIdx]; lightIdx = (lightIdx + 1) % LIGHTS.length;
  L.x = x; L.y = y; L.r = r; L.col = col; L.life = L.max = life; L.a = a == null ? 1 : a; L.sh = !!sh; L.gk = gk == null ? 1 : gk;
}
/* shadows in the light map: quads behind rocks (and big bugs) facing a light, filled with the ambient colour so that light is taken back out */
const SHROCKS = []; let SHK = -1;
function castShadows(lg, w, lx, ly, R, alpha, amb, vis, bugs, ca, sa, cosHalf, cut) { // cut: erase the shadows (destination-out) instead of filling them with ambient
  if (!FX.shadows) return;
  const sv = typeof fx2V === 'function' && fx2On() ? fx2V('shadow') : 'a', soft = sv !== 'a' && !cut; // b, c: units and props cast too, with a stepped penumbra
  lg.globalCompositeOperation = cut ? 'destination-out' : 'source-over'; lg.fillStyle = cut ? '#000' : amb;
  const up = v25Flat(lx, ly); if (up) lg.translate(0, up); // on the level the lamp stands on
  let wk = 1;
  const quad = (ox, oy, rr, len, unit) => { // unit: a body, not a rock. Its shadow stays short and narrow, and a body right at the lamp casts none (it threw a huge wedge)
    const dx = ox - lx, dy = oy - ly, d = Math.hypot(dx, dy); if (d < rr + (unit ? 26 : 4) || d > R + rr) return;
    if (cosHalf != null && (dx * ca + dy * sa) / d < cosHalf - rr / d) return; // outside the flashlight cone
    const ux = dx / d, uy = dy / d, nx = -uy * rr * wk, ny = ux * rr * wk, ext = Math.min(unit ? rr * 5 + 20 : 1e9, Math.max(40, (R - d) * len)) * (soft ? 0.75 + 0.25 * wk : 1), bx = ox + ux * rr * 0.35, by = oy + uy * rr * 0.35;
    const sp = Math.min(unit ? 1.5 : soft ? 2.6 : 1e9, 1 + ext / d); // the shadow widens with distance from the light
    lg.moveTo(bx + nx * 0.85, by + ny * 0.85); lg.lineTo(bx + ux * ext + nx * sp, by + uy * ext + ny * sp); lg.lineTo(bx + ux * ext - nx * sp, by + uy * ext - ny * sp); lg.lineTo(bx - nx * 0.85, by - ny * 0.85); lg.closePath();
  };
  if (SHK !== G.t) { SHK = G.t; SHROCKS.length = 0; for (const rk of w.rocks) if (!rk.mk25 && vis(rk.x, rk.y, 700 + rk.r)) SHROCKS.push(rk); if (w.arena) for (const rk of w.arena.stones) if (!rk.down) SHROCKS.push(rk); } // rocks near the screen, gathered once per frame for every light (not 2.5D landmarks: the edge would cut across their tall picture)
  const pl = G.player;
  for (let pass = 0, np = soft ? 3 : 1; pass < np; pass++) {
    wk = soft ? [1.18, 0.92, 0.66][pass] : 1; lg.globalAlpha = soft ? alpha * 0.5 : alpha;
    lg.beginPath();
    for (let i = 0; i < SHROCKS.length; i++) { const rk = SHROCKS[i]; if (vis(rk.x, rk.y, R * 0.5 + rk.r) && Math.abs(rk.x - lx) < R + rk.r && Math.abs(rk.y - ly) < R + rk.r) quad(rk.x, rk.y, rk.r * 0.82, 1); }
    if (bugs || sv !== 'a') for (const a of G.aliens) if (a.r >= (sv !== 'a' ? 7 : 16) && a.emerge <= 0 && !a.under && !a.colo && Math.abs(a.x - lx) < R && Math.abs(a.y - ly) < R) quad(a.x, a.y, a.r * 0.8, a.r >= 16 ? 0.4 : 0.28, sv !== 'a');
    if (sv !== 'a') {
      if (!pl.dead && pl.dropT <= 0) quad(pl.x, pl.y, pl.r * 0.75, 0.3, true);
      for (const t of G.turrets) quad(t.x, t.y, 11, 0.3, true);
      if (w.props) for (const pr of w.props) if (Math.abs(pr.x - lx) < R && Math.abs(pr.y - ly) < R) quad(pr.x, pr.y, 20, 0.5);
    }
    lg.fill();
  }
  if (up) lg.translate(0, -up);
  lg.globalAlpha = 1; lg.globalCompositeOperation = 'lighter';
}

/* a buffer that is redrawn every frame from the light or glow maps. Chrome keeps canvases smaller than 128×129 pixels in CPU memory,
   and drawing a GPU canvas into one reads it back from the GPU (a stall that waits for the frame so far). So small buffers are made
   tall enough to stay on the GPU; lw × lh is the part in use and every draw names it as a source rectangle. */
function fxSurf(w, h, o) { w = Math.max(1, Math.ceil(w)); h = Math.max(1, Math.ceil(h)); if (GLX.on) return GLX.surface(w, h, o); const c = fxCanvas(w, Math.max(h, Math.ceil(16512 / w))); c.lw = w; c.lh = h; return c; }
/* a buffer that is drawn into every frame (light map, glow map, weather layers): a GPU render target on the WebGL renderer (08z-gl),
   a canvas otherwise. o: { msaa, opaque } for the GPU target. Sprites that are built once stay canvases (fxCanvas) and become textures. */
function fxTarget(w, h, o) { return GLX.on ? GLX.surface(w, h, o) : fxCanvas(w, h); }
function fxCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
function buildFxSprites() {
  if (FX.ready) return;
  FX.ready = true;
  // soft white disc used for particles and smoke
  FX.soft = fxCanvas(64, 64);
  { const g = FX.soft.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  // fireball: white-hot core fading to orange and red
  FX.fire = fxCanvas(128, 128);
  { const g = FX.fire.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.2, 'rgba(255,230,150,.95)'); gr.addColorStop(0.45, 'rgba(255,140,40,.7)');
    gr.addColorStop(0.75, 'rgba(200,50,10,.25)'); gr.addColorStop(1, 'rgba(120,20,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  // flashlight cone pointing right from (0,128), soft edges built from stacked wedges
  FX.cone = fxCanvas(512, 256);
  { const g = FX.cone.getContext('2d');
    for (let i = 0; i < 8; i++) { // stacked wedges: soft edges; each a multi-stop falloff (hot near the lens, a long even throw, a soft end)
      const half = 0.2 + i * 0.045, gr = g.createRadialGradient(0, 128, 0, 0, 128, 512);
      gr.addColorStop(0, 'rgba(255,255,255,.2)'); gr.addColorStop(0.12, 'rgba(255,255,255,.15)'); gr.addColorStop(0.4, 'rgba(255,255,255,.11)'); gr.addColorStop(0.7, 'rgba(255,255,255,.06)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, 128); g.lineTo(512 * Math.cos(half), 128 - 512 * Math.sin(half)); g.lineTo(512 * Math.cos(half), 128 + 512 * Math.sin(half)); g.closePath(); g.fill();
    }
    const hot = g.createRadialGradient(0, 128, 0, 0, 128, 300); hot.addColorStop(0, 'rgba(255,255,255,.22)'); hot.addColorStop(0.5, 'rgba(255,255,255,.07)'); hot.addColorStop(1, 'rgba(255,255,255,0)'); // the hot centre of the beam
    g.fillStyle = hot; g.beginPath(); g.moveTo(0, 128); g.lineTo(300, 128 - 300 * Math.tan(0.13)); g.lineTo(300, 128 + 300 * Math.tan(0.13)); g.closePath(); g.fill(); }
  // volumetric beam: light scattered by dust in the air, warm white, brightest along the axis (glow map, additive)
  FX.beam = fxCanvas(512, 256);
  { const g = FX.beam.getContext('2d');
    for (let i = 0; i < 6; i++) {
      const half = 0.12 + i * 0.07, gr = g.createRadialGradient(0, 128, 0, 0, 128, 512);
      gr.addColorStop(0, 'rgba(255,240,215,.34)'); gr.addColorStop(0.2, 'rgba(255,236,205,.2)'); gr.addColorStop(0.6, 'rgba(255,230,200,.07)'); gr.addColorStop(1, 'rgba(255,230,200,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, 128); g.lineTo(512 * Math.cos(half), 128 - 512 * Math.sin(half)); g.lineTo(512 * Math.cos(half), 128 + 512 * Math.sin(half)); g.closePath(); g.fill();
    } }
  // fog cloud: lumpy soft blob
  FX.cloud = fxCanvas(256, 256);
  { const g = FX.cloud.getContext('2d'), r = mulberry32(5);
    for (let i = 0; i < 14; i++) {
      const x = 128 + (r() - 0.5) * 120, y = 128 + (r() - 0.5) * 90, s = 50 + r() * 60, gr = g.createRadialGradient(x, y, 0, x, y, s);
      gr.addColorStop(0, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    } }
  // film grain
  { const n = fxCanvas(128, 128), g = n.getContext('2d'), id = g.createImageData(128, 128);
    for (let i = 0; i < id.data.length; i += 4) { const v = Math.random() * 255; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    g.putImageData(id, 0, 0); FX.grainPat = ctx.createPattern(n, 'repeat'); }
  buildCraterStamps();
}
function fxResize() {
  buildFxSprites();
  FX.halfRate = AQ.level >= 8 || SAVE.graphics.lighting === 'Low';
  FX.lk = Math.min(FX.halfRate || !fxOn() ? 0.25 : 0.5, DPR * 0.5);
  FX.gk = FX.lk * 0.5;
  FX.reuse = false;
  if (FX.light && FX.light.destroy) { FX.light.destroy(); FX.glow.destroy(); }
  FX.light = fxTarget(VW * FX.lk, VH * FX.lk, { msaa: true, opaque: true, late: true }); FX.lctx = FX.light.getContext('2d');
  FX.glow = fxTarget(VW * FX.gk, VH * FX.gk, { msaa: true, late: true }); FX.gctx = FX.glow.getContext('2d');
  FX.grainTile = null;
  ATM.vigKey = ''; ATM.key = ''; // the vignette and tinted sky sprites follow the new size (08c-atmos)
}

/* colour helpers (cached per colour string) */
function colorInfo(col) {
  let ci = FX.colorInfo[col];
  if (ci) return ci;
  const c = fxCanvas(1, 1), g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = col; g.fillRect(0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data, mx = Math.max(d[0], d[1], d[2]), mn = Math.min(d[0], d[1], d[2]);
  ci = { add: mx >= 225 && (mx - mn > 40 || mx >= 250) }; // bright, saturated or white -> additive glow
  return (FX.colorInfo[col] = ci);
}
function softSprite(col) { // soft disc tinted with a colour (keeps the colour's own alpha)
  let s = FX.softSprites[col];
  if (s) return s;
  if (GLX.on) { const c = GLX.color(col); if (c) return (FX.softSprites[col] = GLX.tint(FX.soft, c[0], c[1], c[2], c[3])); } // GPU: the white disc, tinted as it is drawn
  s = fxCanvas(64, 64); const g = s.getContext('2d');
  g.drawImage(FX.soft, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, 64, 64);
  return (FX.softSprites[col] = s);
}
function lightSprite(rgb) {
  let s = FX.lightSprites[rgb];
  if (s) return s;
  if (GLX.on) { // GPU: one white falloff sprite, tinted as it is drawn, so every light shares a texture and a batch
    if (!FX.lightW) FX.lightW = lightSprite0('255,255,255');
    const c = rgb.split(','); return (FX.lightSprites[rgb] = GLX.tint(FX.lightW, +c[0], +c[1], +c[2], 1));
  }
  return (FX.lightSprites[rgb] = lightSprite0(rgb));
}
function lightSprite0(rgb) {
  const s = fxCanvas(128, 128), g = s.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(' + rgb + ',1)'); gr.addColorStop(0.25, 'rgba(' + rgb + ',.62)'); gr.addColorStop(0.6, 'rgba(' + rgb + ',.18)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return s;
}

/* ambient colour: atmSky (08c-atmos) works out the sunlit and shadow colours for the biome, hour and weather (blue-dark in an ion
   storm, warmer on hot planets). ambientNow returns the mean of the two: what shadow quads are filled with to take a light back out. */
function ambientNow(pal) { atmSky(pal); return ATM.ambS; }
/* ---------- light + glow maps ---------- */
// Only reuse the finished maps for small movements. A new flash, zoom,
// camera jump or quick turn needs a fresh map even at the lowest setting.
function updateLighting(w, sx, sy, vis, dt) {
  if (GLX.on) { if (LIT25.on) GLX.warm(GLX.main); else GLX.scene(GLX.main); } // finish the scene before other buffers are drawn: coming back to it later costs the whole multisampled buffer twice
  const x = G.cam.x - sx / SCALE, y = G.cam.y - sy / SCALE;
  if (FX.reuse && FX.world === w && (Math.abs(x - FX.x) + Math.abs(y - FX.y)) * SCALE < 6 &&
      Math.abs(G.player.ang - FX.angle) < 0.025 && Math.abs(FX.scale - SCALE) < 0.001) {
    FX.reuse = false;
    for (const l of LIGHTS) if (l.life > 0) l.life -= dt;
    return;
  }
  FX.world = w; FX.x = x; FX.y = y; FX.angle = G.player.ang; FX.scale = SCALE;
  renderLighting(w, sx, sy, vis, dt);
  atmLightPost(FX.lctx, w, vis); // lightning, then the lens vignette (08c-atmos)
  if (FX.glowStrength) bloomGlow();
  FX.reuse = FX.halfRate;
}

function lightDisc(x, y, r, rgb, a) {
  if (!inView(x, y, r)) return; if (LIT25.on) a *= l25Note(x, y, r, rgb, a); // 08k
  FX.lctx.globalAlpha = Math.min(1, a);
  FX.lctx.drawImage(lightSprite(rgb), x - r, y - r, r * 2, r * 2);
}
function glowDisc(x, y, r, rgb, a) {
  if (!inView(x, y, r)) return;
  FX.gctx.globalAlpha = Math.min(1, a);
  FX.gctx.drawImage(lightSprite(rgb), x - r, y - r, r * 2, r * 2);
}
/* the same at the height of the ground there (maps with cliffs) */
function groundLight(x, y, r, rgb, a) { lightDisc(x, y + v25Flat(x, y), r, rgb, a); }
function groundGlow(x, y, r, rgb, a) { glowDisc(x, y + v25Flat(x, y), r, rgb, a); }
function renderLighting(w, sx, sy, vis, dt) {
  if (!FX.light) fxResize();
  const lg = FX.lctx, gg = FX.gctx, p = G.player, cx = G.cam.x, cy = G.cam.y;
  const setT = (g, k) => worldXf(g, k, sx, sy);
  lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = 'source-over'; lg.globalAlpha = 1;
  const amb = ambientNow(w.pal);
  if (GLX.on) lg.clearRect(0, 0, FX.light.width, FX.light.height); // the fill below covers it all: a cleared buffer need not be read back
  lg.fillStyle = ATM.litS; lg.fillRect(0, 0, FX.light.width, FX.light.height); // sunlit (or moonlit) ground ...
  atmSkyLight(lg); // ... under drifting cloud shadows (08c-atmos)
  lg.setTransform(1, 0, 0, 1, 0, 0); lg.globalCompositeOperation = 'source-over'; lg.globalAlpha = 1;
  gg.setTransform(1, 0, 0, 1, 0, 0); gg.globalCompositeOperation = 'source-over'; gg.globalAlpha = 1;
  gg.clearRect(0, 0, FX.glow.width, FX.glow.height);
  setT(lg, FX.lk); setT(gg, FX.gk);
  lg.globalCompositeOperation = 'lighter'; gg.globalCompositeOperation = 'lighter';
  const L = V25.on && w.h25 ? groundLight : lightDisc, E = glowDisc, EG = V25.on && w.h25 ? groundGlow : glowDisc; // L, EG: a pool on the ground at (x, y); lightDisc and E: where it is on screen
  if (LIT25.on) l25Begin();
  const t = G.t;

  // the soldier: flashlight cone + a warm fill around them
  if (V25.on) pl25PodLights(L, E, w, vis); // 2.5D: pods, pad, Heron, jets, samples and mines at their real height (07p-pods25)
  if (!V25.on && p.dropT > 0 && p.dropT < 1.1) { const f = p.dropT / 1.1, h = f * POD_H, px = p.x - Math.sin(POD_TILT) * h; L(px, p.y - h, 80 + (1 - f) * 180, '255,170,80', 0.9); E(px, p.y - h, 40, '255,190,110', 0.9); }
  if (p.dropT > 0 && p.reinforce && !g25On()) { L(p.x, p.y, 160, '90,170,255', 0.8); gg.globalAlpha = 1; gg.strokeStyle = 'rgba(90,170,255,.5)'; gg.lineWidth = 18 / SCALE; gg.beginPath(); gg.moveTo(p.x, p.y); gg.lineTo(p.x, cy - VH / 2 / SCALE - 60); gg.stroke(); }
  if (!p.dead && p.dropT <= 0 && !(G.shuttle && G.shuttle.state === 'leave')) {
    const TK = ATM.torch, AL = attLight(); // the torch only shows once it is dark enough to matter (night, deep dusk, a storm's brownout)
    L(p.x, p.y, 430, '150,140,130', 0.35 * (0.12 + 0.88 * TK));
    L(p.x, p.y, 210, '255,225,190', 0.6 * (0.1 + 0.9 * TK));
    if (TK > 0.02) {
      if (g25On()) g25Torch(lg, p, 0.95 * TK, 560 * AL, AL); else { lg.save(); lg.translate(p.x, p.y); lg.rotate(p.ang); lg.globalAlpha = 0.95 * TK;
      lg.drawImage(FX.cone, 0, -260, 560 * AL, 520); if (AL > 1) { lg.globalAlpha = 0.45 * TK; lg.drawImage(FX.cone, 0, -180, 620 * AL, 360); } lg.restore(); } // rail light (04g)
      castShadows(lg, w, p.x, p.y, 520 * AL, 0.75 * TK, amb, vis, false, Math.cos(p.ang), Math.sin(p.ang), Math.cos(0.62)); // rocks block the flashlight
    }
    { // volumetric beam: dust in the air catches the light, stronger at night and in fog; rocks cut it off (a shadow wedge is erased
      // from the glow map, so this goes first, before any other glow is drawn into it)
      const dk = DN.dark, fogK = w.weather && !G.tut ? WX.dens : 0, vk = TK * (0.14 + dk * 0.2 + fogK * 0.16);
      if (vk > 0.01) { if (g25On()) g25TorchAir(gg, p, vk, 470 * AL); else { gg.save(); gg.translate(p.x, p.y); gg.rotate(p.ang); gg.globalAlpha = vk; gg.drawImage(FX.beam, 4, -200 * AL, 470 * AL, 400 * AL); gg.restore(); }
        castShadows(gg, w, p.x, p.y, 470 * AL, 1, null, vis, false, Math.cos(p.ang), Math.sin(p.ang), Math.cos(0.62), true); }
      gg.globalCompositeOperation = 'lighter'; }
    if (!(typeof SOL2 !== 'undefined' && SOL2.t === G.t) && PL25.solT !== G.t && !(V25.on && (p.mech || p.car))) E(p.x + Math.cos(p.ang) * 6, p.y + Math.sin(p.ang) * 6, 14, '120,240,255', 0.8); // helmet visor (the painted soldier has its own visor glow)
    if (G.menu.ready) E(p.x + Math.cos(p.ang - 1) * 12, p.y + Math.sin(p.ang - 1) * 12 + (V25.on ? v25Lift(v25Z(p) + 33) : 0), 26, catRgb(G.menu.ready), 1); // beacon in hand
    const ld = aimLaser(); if (V25.on) ld.y += v25Lift(groundZ(p.x, p.y) + V25.AIM_Z); lightDisc(ld.x, ld.y, 26, '255,60,40', 0.5); E(ld.x, ld.y, 8, '255,70,50', 0.9); // laser dot
  }
  // event lights (muzzle flashes, explosions)
  let nSh = 0, events = 0;
  for (const l of LIGHTS) {
    if (l.life <= 0) continue;
    l.life -= dt;
    if (l.life <= 0 || !vis(l.x, l.y, l.r) || ++events > (FX.halfRate ? 16 : 48)) continue;
    const f = Math.max(0, l.life / l.max);
    if (LIT25.on) continue; // a real light in the 2.5D light pass (08y)
    L(l.x, l.y, l.r, l.col, l.a * f); if (l.gk) EG(l.x, l.y, Math.min(l.r * 0.5, 70), l.col, l.a * f * 0.7 * l.gk); // the glow stays tight: big lights only light the ground
    if (l.sh && f > 0.15 && nSh < (typeof fx2V === 'function' && fx2On() && fx2V('shadow') !== 'a' ? 5 : 2) && vis(l.x, l.y, l.r)) { nSh++; castShadows(lg, w, l.x, l.y, l.r * 0.8, Math.min(0.85, l.a * f * 0.8), amb, vis, false); }
  }
  g25Glow(gg); // 2.5D effects (08h)
  if (fx2On()) fx2Glow(E); // fire and flashes bloom (08e-fx2)
  // lava cracks glow on the ground around them
  lg.lineCap = gg.lineCap = 'round'; lg.lineJoin = gg.lineJoin = 'round';
  const PGR = paintGround(w), rel = V25.on && t25Ready(w); // rel: the 2.5D ash world lights its own lava, rocks and hives (07o-scenery25)
  if (rel) { t25Lights(lightDisc, gg, w, vis); gg.globalCompositeOperation = 'lighter'; }
  if (FX.glowStrength && PGR) { paintGlow(gg, w, vis); paintGlowVehicles(gg, w, vis); paintGlowProps(gg, w, vis); paintGlowTithe(gg, w, vis); if (P25.on) sw25GlowAll(gg, vis); else paintGlowBugs(gg, w, vis); if (!rel) paintGlowTerrain(gg, w, vis); if (V25.on) d25Glow(gg, w, vis); gg.globalCompositeOperation = 'lighter'; }
  if (FX.glowStrength) paintGlowObjectives(gg, w, vis);
  if (V25.on) pl25GlowAll(gg); // 07p-player25
  if (!rel && FX.glowStrength && typeof sceneryGlow === 'function') { sceneryGlow(gg, w, vis); gg.globalCompositeOperation = 'lighter'; } // AAA scenery hook (07l): rock fissures, nest throats and sacs, set dressing
  if (!rel) for (const cr of w.cracks) {
    if (!vis(cr.x, cr.y, cr.r + 60)) continue;
    const pulse = 0.8 + 0.2 * Math.sin(t * 2 + cr.ph);
    const J = crackJag(cr), path = (g) => { g.beginPath(); for (const l of J) { g.moveTo(l[0], l[1]); for (let k = 2; k < l.length; k += 2) g.lineTo(l[k], l[k + 1]); } };
    const cc = w.pal.crack; // a low warm spill on the ground and a tight bloom on the core, no wide neon ribbon
    lg.globalAlpha = 1; lg.strokeStyle = 'rgba(' + cc + ',' + 0.1 * pulse + ')'; lg.lineWidth = 20; path(lg); lg.stroke();
    lg.strokeStyle = 'rgba(' + cc + ',' + 0.22 * pulse + ')'; lg.lineWidth = 7; lg.stroke();
    gg.globalAlpha = 1; gg.strokeStyle = 'rgba(' + cc + ',' + 0.45 * pulse + ')'; gg.lineWidth = 3.5; path(gg); gg.stroke();
  }
  // hives: glowing bug-hole throats and pulsing spore stalks (cyan creep light only on creep worlds)
  if (!rel) for (const n of w.nests) {
    if (!vis(n.x, n.y, 260) || n.fab || n.spire) continue; // fabricators light themselves in machLights
    if (w.pal.creep) L(n.x, n.y, n.creepR * 1.25, '90,200,220', n.dead ? 0.12 : 0.32);
    if (n.dead) continue;
    for (const h of n.holes) if (!h.dead) { const gl = 0.6 + 0.4 * Math.sin(t * 2 + h.rot); const color = n.fab ? '255,90,30' : '138,231,45'; L(h.x, h.y, 48, color, 0.28 * gl); E(h.x, h.y, 9, color, 0.25 * gl); }
    for (const s of n.stalks) { const pu = 0.6 + 0.4 * Math.sin(t * 3 + s.ph); L(s.x, s.y - 14, 90, '170,255,80', 0.5 * pu); E(s.x, s.y - 14, 14, '190,255,100', pu); }
    if (n.sacs) { L(n.x, n.y, 230, '140,255,80', 0.22); for (const q of n.sacs) { const pu = 0.5 + 0.5 * Math.sin(t * 2.4 + q.ph); E(q.x, q.y, q.s * 3.2, '160,255,90', 0.45 + 0.45 * pu); } } // spore sacs in the web
    if (w.pal.creep) for (const s of n.spores) E(n.x + s.x + Math.sin(t * 0.6 + s.ph) * 8, n.y + s.y + Math.cos(t * 0.5 + s.ph) * 6, 16, '120,255,235', 0.7);
  }
  if (!rel && w.deco && w.deco.kind === 'ash') {
    for (const e of w.deco.embers) E(e.x, e.y, 7, '255,120,40', 0.45 + 0.3 * Math.sin(t * 3 + e.ph));
    for (const rk of w.rocks) if (rk.det && vis(rk.x, rk.y, rk.r)) { L(rk.x - rk.r * 0.1, rk.y - rk.r * 0.15, rk.r * 1.1, '255,110,40', 0.12); E(rk.x - rk.r * 0.1, rk.y - rk.r * 0.15, rk.r * 0.3, '255,110,40', 0.16); }
  }
  const e25 = earth25(), sg = e25 ? e25.heat : 1; // 2.5D: snow and damp earth don't smoulder
  if (w.scars) for (let i = w.scars.length - 1; i >= 0; i--) { // fresh craters glow as they cool
    const s = w.scars[i]; if (s.t0 == null) continue; const age = t - s.t0; if (age > 2.5 || age < 0) break;
    if (s.k === 4) { const f = (1 - age / 2.5) * sg; L(s.x, s.y, s.r * 1.8, '255,110,30', 0.4 * f); EG(s.x, s.y, s.r * 0.7, '255,120,40', 0.55 * f * f); if (age < 0.35) EG(s.x, s.y, s.r * 1.1, '255,190,110', (1 - age / 0.35) * 0.5 * sg); } // scorch: a hot flash, then embers cooling
  }
  if (!rel) for (const pl of w.pools) { L(pl.x, pl.y, pl.r * 3.2, w.pal.pool[3], 0.45); E(pl.x, pl.y, pl.r * 1.3, w.pal.pool[3], 0.5); }
  if (!rel) for (const m of w.maws) { L(m.x, m.y, m.r * 3, '255,50,80', 0.3); E(m.x, m.y, m.r * 0.9, '255,60,90', 0.4); }
  // objectives
  for (const tm of w.terminals) {
    const col = tm.done ? '80,230,150' : tm.unlocked ? '80,190,255' : '255,210,80';
    L(tm.x, tm.y, 170, col, tm.inside ? 0.7 : 0.45); E(tm.x - 11, tm.y + 15 + v25Lift(27), 14, col, 0.8);
    E(tm.x + 33, tm.y - 28 + v25Lift(17), 7, tm.done ? '90,255,150' : '255,60,40', tm.done || Math.sin(t * 5) > 0 ? 0.9 : 0.1);
    if (tm.done) { gg.globalAlpha = 1; gg.strokeStyle = 'rgba(120,255,170,.35)'; gg.lineWidth = 8 / SCALE; gg.beginPath(); gg.moveTo(tm.x + 12, tm.y - 10 + v25Lift(88)); gg.lineTo(tm.x + 12, cy - VH / 2 / SCALE - 60); gg.stroke(); }
  }
  objLights(L, E);
  if (typeof terrLights === 'function') terrLights(L, E); // fire whirls, geysers (06e)
  walkerLights(L, E);
  roverLights(L, E, lg);
  w2Lights(L, E);
  gearRun('lights', L, E, vis); // gear packs (02c)
  machLights(L, E, vis);
  specialsDraw('lights', L, E, vis);
  codaLights(L, E, vis);
  dnLights(L, E, lg, gg, amb, w, vis); // night extras and flares (08b-daynight)
  if (!V25.on) { const e = w.extract; if (G.phase === 'exfil') for (let k = 0; k < 6; k += 1.5) { const a = (k | 0) / 6 * TAU; L(e.x + Math.cos(a) * 88, e.y + Math.sin(a) * 88, 110, '255,240,200', 0.5); E(e.x + Math.cos(a) * 88, e.y + Math.sin(a) * 88, 8, '255,250,220', 1); }
    if (e.term) E(e.term.x, e.term.y - 2, 12, '255,210,80', G.phase === 'exfil' ? 0.9 : 0.2); }
  if (!V25.on && G.phase === 'exfil') L(w.extract.x, w.extract.y, 260, '255,210,80', 0.45 + 0.1 * Math.sin(t * 3));
  if (!V25.on && G.shuttle) { const sh = G.shuttle, lift = sh.h * 0.35, sc = 1 + sh.h / 1500;
    for (let sd = -1; sd <= 1; sd += 2) E(sh.x + 25 * sc, sh.y - lift + sd * 48 * sc, 34, '255,170,80', 1);
    if (sh.state !== 'leave') for (let k = 0; k < 2; k++) { const a = t * 1.4 + k * Math.PI; L(w.extract.x + Math.cos(a) * 70, w.extract.y + Math.sin(a) * 50, 120, '220,240,255', 0.7); } // landing lights sweep the pad
  }
  // aliens: glowing eyes and acid sacs
  for (const a of G.aliens) {
    if (a.colo) continue; // colossi light themselves (coloLights)
    if (a.d.mach) { if (vis(a.x, a.y, 60)) machLight(a, L, E); continue; }
    if (a.d.coda) { if (vis(a.x, a.y, 80)) codaLight(a, L, E); continue; }
    if (a.emerge > 0 || a.under || !vis(a.x, a.y, 40)) continue;
    const hx = a.x + Math.cos(a.ang) * a.r * 1.1, hy = a.y + Math.sin(a.ang) * a.r * 1.1;
    if ((PGR && pBugOk(a.boss ? cantorSkin(a) : a.type)) || (a.d.sp && a.d.sp.lights)) { if (a.type === 'spitter') L(a.x, a.y, 60, '190,200,60', 0.15); if (a.stun > 0 && !blaDown(a)) L(a.x, a.y, 50, '120,200,255', 0.5); if (a.burn > 0) L(a.x, a.y, 60, '255,130,40', 0.4); continue; } // painted bugs carry their own glow masks (07c)
    E(hx, hy, a.type === 'brute' ? 16 : 10, '255,220,80', a.stalk && !stalkerSeen(a) ? 0.25 : 0.75); // a cloaked Stalker only shows faint eyes
    if (a.type === 'spitter') { L(a.x, a.y, 70, '255,170,40', 0.35); E(a.x - Math.cos(a.ang) * a.r * 0.8, a.y - Math.sin(a.ang) * a.r * 0.8, 26, '255,178,30', 0.55); }
    if (a.stun > 0 && !blaDown(a)) L(a.x, a.y, 50, '120,200,255', 0.5);
    if (a.d.rear) E(a.x - Math.cos(a.ang) * a.r * 0.9, a.y - Math.sin(a.ang) * a.r * 0.9, 16, '140,255,80', 0.55 + 0.3 * Math.sin(G.t * 6 + a.leg)); // the weak spot glows
    else if (a.type === 'skitter' || a.type === 'hunter') E(a.x - Math.cos(a.ang) * a.r * 1.35, a.y - Math.sin(a.ang) * a.r * 1.35, 9, '140,255,80', 0.35 + 0.15 * Math.sin(G.t * 5 + a.leg)); // breathing vents
    if (a.burn > 0) L(a.x, a.y, 60, '255,130,40', 0.4);
  }
  // projectiles
  for (const b of BULLETS) {
    if (!b.on || (b.g && b.g.dark) || !vis(b.x, b.y, 60)) continue; const by = b.y + v25Shot(b); // the glow sits on the shot, its light on the ground
    if (b.from === 1 && isBolt(b)) { L(b.x, b.y, 60, '255,70,40', 0.55); E(b.x, by, 16, '255,110,70', 1); }
    else if (b.from === 1 && !isOrb(b)) { L(b.x, b.y, 55, '190,255,60', 0.5); E(b.x, by, 16, '200,255,80', 0.9); }
    else if (b.flame) { L(b.x, b.y, 70, '255,130,40', 0.22); E(b.x, by, 22, '255,150,60', 0.3); }
    else if (b.blast) { L(b.x, b.y, 90, '255,160,70', 0.6); E(b.x, by, 24, '255,180,90', 1); }
    else if (b.pierce) { L(b.x, b.y, 110, '140,220,255', 0.7); E(b.x, by, 30, '180,240,255', 1); }
    else if (!(b.g && b.g.dark)) E(b.x, by, 9, '255,220,140', 0.7);
  }
  // stratagem effects
  for (const g of G.gas) { const f = Math.min(1, g.life / 1.5); L(g.x, g.y, g.r * 1.5, '130,220,90', 0.16 * f); EG(g.x, g.y, g.r * 0.9, '140,230,90', 0.18 * f); } // toxic glow on the ground
  for (const f of G.fires) { const fl = 0.78 + 0.12 * Math.sin(t * 13 + f.x) + 0.1 * Math.sin(t * 31 + f.y); L(f.x, f.y, f.r * 3.5, '255,120,40', 0.55 * fl * Math.min(1, f.life / 1.5)); EG(f.x, f.y, f.r * 0.9, '255,150,60', 0.3 * fl); }
  for (const bm of G.booms) { const f = (1 - bm.t / bm.max) * Math.cbrt(SAVE.controls.blast); L(bm.x, bm.y, bm.r * 2.8, bm.color || '255,170,90', f * f * f * 1.1); EG(bm.x, bm.y, bm.r * 0.75, bm.color || '255,150,70', f * f * f * 0.75); }
  for (const s of G.strikes) if (s.warn) { const f = clamp(1 - s.t / 1.2, 0, 1); L(s.x, s.y, s.r * 1.6, '255,60,40', 0.25 + 0.35 * f); }
  for (const s of G.strikes) { // falling meteors and ordnance glow, and light the ground as they come in
    if (s.meteor && s.t < 0.9) { const k = s.t / 0.9; meteorAt(s); E(FP.x, FP.y, 30, '255,190,90', 1); L(s.x, s.y, 60 + 140 * (1 - k), '255,150,60', 0.5 * (1 - k)); }
    else if (!s.meteor && s.t > 0 && s.t < fallWin()) { strikeHeadAt(s); E(FP.x, FP.y, 14, '255,200,120', is25d() && s.jb && !s.fire ? 0 : 0.8); }
  }
  for (const b of G.beacons) {
    const rgb = b.c.cat === 'strike' ? '255,80,60' : b.c.cat === 'supply' ? '255,210,80' : b.c.cat === 'defense' ? '120,255,110' : '90,190,255';
    const pu = b.landed ? 0.6 + 0.3 * Math.sin(t * 12) : 0.5;
    L(b.x, b.y, 150, rgb, pu); if (!thrStuck(b)) EG(b.x, V25.on ? b.y + v25Lift(b.h + 20) : b.y - b.h - 11, V25.on ? 11 : 20, rgb, V25.on ? 0.6 : 1);
    if (b.landed && !g25On()) { const top = cy - VH / 2 / SCALE - 60; gg.globalAlpha = 1; gg.strokeStyle = 'rgba(' + catRgb(b.c) + ',.5)'; gg.lineWidth = 18 / SCALE; gg.beginPath(); gg.moveTo(b.x, b.y); gg.lineTo(b.x, top); gg.stroke(); }
  }
  for (const L2 of G.lasers) { L(L2.x, L2.y, 300, '255,80,60', 1); L(L2.x, L2.y, 90, '255,240,230', 1); EG(L2.x, L2.y, 70, '255,120,100', 1); }
  for (const b of G.beams) { const f = 1 - b.t / b.max; L(b.x, b.y, 220, '200,240,255', f); EG(b.x, b.y, 60, '220,250,255', f); }
  for (const s of G.shields) L(s.x, s.y, s.r * 1.4, '120,200,255', 0.35);
  for (const b of G.breachEv) { const f = Math.min(1, b.t / 1.5); L(b.x, b.y, 220 * f, '255,120,30', 0.8); EG(b.x, b.y, 40 * f, '255,150,50', 0.9); }
  if (!V25.on) for (const sm of w.samples) if (!sm.taken) E(sm.x, sm.y, 12, sm.rare ? '255,150,50' : '120,255,140', 0.8);
  if (!V25.on) for (const c of w.caches) if (!c.open) E(c.x + 6, c.y - 4, 10, '224,200,74', 0.7);
  if (w.tower && !w.tower.dead && !(V25.on && brood25Light('tower', w.tower, L))) { L(w.tower.x + 12, w.tower.y - 44, 160, '255,130,40', 0.6); E(w.tower.x + 12, w.tower.y - 44, 22, '255,150,60', 1); }
  for (const a of G.aliens) if (a.calling > 0) L(a.x, a.y, 120, '255,130,40', 0.6);
  for (const a of G.aliens) if (a.burn > 0) L(a.x, a.y, 90, '255,140,50', 0.45);
  for (const pu of G.puddles) L(pu.x, pu.y, pu.r * 2.2, '255,160,30', 0.4 * Math.min(1, pu.life));
  if (!P25.on) for (const l of G.lobs) { const f = l.t / l.flight; E(lerp(l.sx, l.tx, f), lerp(l.sy, l.ty, f) - Math.sin(f * Math.PI) * 140, 16, '255,180,40', 1); }
  for (const a of G.aliens) if (a.type === 'titan' && a.state >= 1) { const ca = Math.cos(a.beamA), sa = Math.sin(a.beamA);
    for (let k = 0; k <= (a.state === 2 ? 3 : 0); k++) { const x = a.x + ca * (a.r + k * 120), y = a.y + sa * (a.r + k * 120); L(x, y, 150, '255,170,40', 0.8); EG(x, y, 40, '255,200,80', 0.9); } }
  if (!V25.on) for (const m of G.mines) if (m.arm <= 0 && Math.sin(m.blink * 4) > 0.3) E(m.x, m.y, 8, '255,60,40', 0.9);
  for (const tu of G.turrets) { L(tu.x, tu.y, 80, tu.type === 'mortar' ? '120,255,90' : '255,70,60', 0.35); if (!(V25.on && PL25.ready)) E(tu.x, tu.y, 10, tu.type === 'mortar' ? '120,255,90' : '255,70,60', 0.9); }
  if (!V25.on) for (const pod of G.pods) if (!pod.landed) { const h = pod.fall * POD_H, px = pod.x - Math.sin(POD_TILT) * h; L(px, pod.y - h, 80 + (1 - pod.fall) * 160, '255,170,80', 0.9); E(px, pod.y - h, 40, '255,190,110', 0.9); }
  else if (pod.kind === 'weapon' || pod.kind === 'pack') L(pod.x, pod.y, 70, '90,190,255', 0.35);
  if (!V25.on) for (const n of G.nades) if (thrLit(n)) E(n.x, n.y - (n.h || 0), 10, '255,255,90', 1);
  if (!V25.on) for (const j of G.jets) {
    const f = j.t / j.max, dist = -1400 + f * 2800, x = j.x + Math.cos(j.ang) * dist, y = j.y + Math.sin(j.ang) * dist;
    E(x - Math.cos(j.ang) * 42, y - Math.sin(j.ang) * 42, 34, '255,170,90', 1); L(x, y, 160, '255,200,150', 0.3);
  }
  lg.globalAlpha = 1; gg.globalAlpha = 1;
}
function bloomGlow() { // three blurred levels of the glow map summed back in: tight halo + wide soft bloom
  const gw = FX.glow.width, gh = FX.glow.height;
  if (!FX.g2 || FX.g2.lw !== Math.max(1, gw >> 1) || FX.g2.lh !== Math.max(1, gh >> 1)) { for (const k of ['g2', 'g4', 'g8']) if (FX[k] && FX[k].destroy) FX[k].destroy(); FX.g2 = fxSurf(gw >> 1, gh >> 1); FX.g4 = fxSurf(gw >> 2, gh >> 2); FX.g8 = fxSurf(gw >> 3, gh >> 3); }
  const g2 = FX.g2, g4 = FX.g4, g8 = FX.g8, c2 = g2.getContext('2d'), c4 = g4.getContext('2d'), c8 = g8.getContext('2d');
  c2.setTransform(1, 0, 0, 1, 0, 0); c2.globalCompositeOperation = 'copy'; c2.drawImage(FX.glow, 0, 0, g2.lw, g2.lh);
  c4.setTransform(1, 0, 0, 1, 0, 0); c4.globalCompositeOperation = 'copy'; c4.drawImage(g2, 0, 0, g2.lw, g2.lh, 0, 0, g4.lw, g4.lh);
  c8.setTransform(1, 0, 0, 1, 0, 0); c8.globalCompositeOperation = 'copy'; c8.drawImage(g4, 0, 0, g4.lw, g4.lh, 0, 0, g8.lw, g8.lh);
  c4.globalCompositeOperation = 'lighter'; c4.globalAlpha = 0.7; c4.drawImage(g8, 0, 0, g8.lw, g8.lh, 0, 0, g4.lw, g4.lh); c4.globalAlpha = 1;
  c2.globalCompositeOperation = 'lighter'; c2.globalAlpha = 0.6; c2.drawImage(g4, 0, 0, g4.lw, g4.lh, 0, 0, g2.lw, g2.lh); c2.globalAlpha = 1;
  const haze = Math.max(ATM.sky.mist * 0.5, G.world && G.world.weather && !G.tut ? WX.dens * 0.8 : 0, DN.dark * 0.35); // thick or dark air scatters more light: wider halos
  const gg = FX.gctx; gg.setTransform(1, 0, 0, 1, 0, 0); gg.globalCompositeOperation = 'lighter'; gg.globalAlpha = 0.42 + 0.3 * haze; gg.imageSmoothingQuality = 'high';
  gg.drawImage(g2, 0, 0, g2.lw, g2.lh, 0, 0, gw, gh); gg.globalAlpha = 1;
}
function compositeLighting() {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (!g25Light(FX.light)) { ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(FX.light, 0, 0, VW, VH); }
  if (!FX.glowStrength) { ctx.globalCompositeOperation = 'source-over'; return; }
  let nb = 0; for (const b of G.booms) if (b.t < 0.4) nb++;
  ctx.globalCompositeOperation = g25On() ? 'screen' : 'lighter'; /* 2.5D: sprites face the light and are bright already, so the glow rolls off instead of burning them out */ const bv = fx2On() ? fx2V('bloom') : 'a'; ctx.globalAlpha = Math.min(1, FX.glowStrength * (bv === 'c' ? 1.7 : bv === 'b' ? 1.3 : 1) / (1 + nb * 0.12)); const gs = AQ.level < 2 ? atmBloom() : FX.glow; ctx.drawImage(gs, 0, 0, gs.lw || gs.width, gs.lh || gs.height, 0, 0, VW, VH); // glow map + highlight bloom (08c); exposure falls as blasts pile up
  if (bv === 'c' && FX.g8) { ctx.globalAlpha = 0.55; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(FX.g8, 0, 0, FX.g8.lw, FX.g8.lh, 0, 0, VW, VH); } // heavy: a wide haze of light on top
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}

/* fog banks drift over the world, dust motes float in front of the camera */
/* dust motes drifting through the flashlight beam (world space, additive): a fixed field that wraps round the soldier, each
   mote drawn only inside the cone, fading with distance; brighter at night and in fog. High graphics only (drawAtmosphere). */
const MOTES_B = []; for (let i = 0; i < 70; i++) { const r = mulberry32(900 + i); MOTES_B.push({ x: r() * 900, y: r() * 900, vx: (r() - 0.5) * 14, vy: (r() - 0.5) * 10 - 4, s: 0.6 + r() * 1.3, ph: r() * TAU }); }
function beamMotes() {
  const p = G.player; if (!p || p.dead || p.dropT > 0 || p.mech || p.car) return;
  const dk = DN.dark, fogK = G.world.weather && !G.tut ? WX.dens : 0, k = ATM.torch * (0.35 + dk * 0.55 + fogK * 0.3); if (k < 0.03) return;
  const ca = Math.cos(p.ang), sa = Math.sin(p.ang), go = ctx.globalCompositeOperation, spr = lightSprite('255,240,215'); ctx.globalCompositeOperation = 'lighter';
  for (const m of MOTES_B) {
    const x = p.x + ((((m.x + G.t * m.vx + Math.sin(G.t * 0.7 + m.ph) * 6) - p.x) % 900) + 900) % 900 - 450, y = p.y + ((((m.y + G.t * m.vy) - p.y) % 900) + 900) % 900 - 450;
    const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy); if (d < 30 || d > 440) continue;
    const c = (dx * ca + dy * sa) / d; if (c < 0.83) continue; // outside the ~34° cone
    const a = k * (1 - d / 440) * clamp((c - 0.83) / 0.08, 0, 1) * (0.55 + 0.45 * Math.sin(G.t * 2.2 + m.ph)); if (a < 0.03) continue;
    ctx.globalAlpha = Math.min(1, a); const r = m.s * 3; ctx.drawImage(spr, x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = go;
}
function drawAtmosphere(sx, sy, dt) {
  if (fxOn() && !FX.reducedWeather && ATM.torch > 0.03) {
    ctx.save(); worldMul(ctx, sx, sy);
    beamMotes();
    ctx.restore();
  }
  if (!g25Air(G.world.pal.weather)) atmMotes(fxOn()); // spores, ash and embers, light snow, in three depth layers (08c-atmos)
}
/* the final image: the per-biome, per-hour grade (BIOME_LOOK and atmGrade in 08c-atmos), the low-HP wash and film grain.
   The vignette is no longer drawn here: it is multiplied into the light map (atmLightPost). */
function fxGrainTile() {
  const side = Math.round(512 * DPR);
  FX.grainTile = fxCanvas(side, side);
  const grain = FX.grainTile.getContext('2d', { alpha: false });
  grain.scale(side / 512, side / 512);
  grain.fillStyle = FX.grainPat;
  grain.fillRect(0, 0, 512, 512);
}
function postProcess(dt) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const pal = G.world.pal; atmGrade(pal);
  if (ctx.gl) { // WebGL renderer: the same steps as below, as one shader pass (GLX.grade in 08z-gl)
    const p = G.player, grain = AQ.level < 2;
    if (grain && !FX.grainTile) fxGrainTile();
    GLX.grade(ctx, { curve: AQ.level < 3, toe: ATM.toe, sho: ATM.sho, sat: Math.abs(ATM.sat) > 0.01 ? ATM.sat : 0, lift: ATM.lift, drain: p && !p.dead && p.hp < 35 ? 0.15 + 0.35 * (1 - p.hp / 35) : 0,
      grain: grain ? FX.grainTile : null, ga: 0.085, gx: Math.round(((Math.random() * 128) | 0) * DPR), gy: Math.round(((Math.random() * 128) | 0) * DPR) });
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; return;
  }
  if (AQ.level < 3) {
    ctx.globalCompositeOperation = 'soft-light'; ctx.fillStyle = ATM.toe; ctx.fillRect(0, 0, VW, VH);   // toe: deeper low tones
    ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = ATM.sho; ctx.fillRect(0, 0, VW, VH);      // gain below the middle, a warm shoulder above it
    if (ATM.sat > 0.01) { ctx.globalCompositeOperation = 'saturation'; ctx.globalAlpha = ATM.sat; ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1; }
  }
  ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = ATM.lift; ctx.fillRect(0, 0, VW, VH); // lifted, cool blacks: deep but never crushed
  const p = G.player;
  if (p && !p.dead && p.hp < 35) { ctx.globalCompositeOperation = 'saturation'; ctx.globalAlpha = 0.15 + 0.35 * (1 - p.hp / 35); ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, VW, VH); } // low HP: colour drains away
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  if (AQ.level >= 2) return;
  // A repeating CanvasPattern can trigger a full-screen software sampling pass.
  // Expand an integer number of repeats once. Copy aligned pixels at a new phase each frame.
  if (!FX.grainTile) fxGrainTile();
  const tile = FX.grainTile;
  const x0 = Math.round(((Math.random() * 128) | 0) * DPR) - tile.width;
  const y0 = Math.round(((Math.random() * 128) | 0) * DPR) - tile.height;
  ctx.globalAlpha = 0.085; ctx.globalCompositeOperation = 'overlay'; // grain sits in the middle tones and leaves blacks and whites clean
  ctx.resetTransform();
  for (let y = y0; y < cv.height; y += tile.height) {
    for (let x = x0; x < cv.width; x += tile.width) ctx.drawImage(tile, x, y);
  }
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

/* ===================== call-in drama: beacon beams, drop pods, crater stamps, mission intro ===================== */
const POD_TILT = 0.31, POD_H = 650; // pods come in from the upper left (~18°) from 650 units up
function catRgb(c) {
  return c.cat === 'strike' ? '255,80,60' : c.cat === 'defense' ? '120,255,110' : c.cat === 'weapon' || c.cat === 'pack' ? '90,190,255'
    : c.cat === 'bonus' ? '255,150,40' : '255,210,80';
}
function buildCraterStamps() { // dark centre + radial scorch streaks, 3 sizes
  FX.craters = [64, 128, 256].map((S, bi) => {
    const c = fxCanvas(S, S), g = c.getContext('2d'), r = mulberry32(31 + bi), m = S / 2;
    const gr = g.createRadialGradient(m, m, 0, m, m, m);
    gr.addColorStop(0, 'rgba(12,8,6,.85)'); gr.addColorStop(0.35, 'rgba(25,18,12,.6)'); gr.addColorStop(0.7, 'rgba(30,22,16,.22)'); gr.addColorStop(1, 'rgba(30,22,16,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    const n = 10 + ((r() * 7) | 0);
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, len = m * (0.55 + r() * 0.45), w = 0.05 + r() * 0.08;
      g.fillStyle = 'rgba(15,10,8,' + (0.25 + r() * 0.35) + ')';
      g.beginPath(); g.moveTo(m + Math.cos(a - w) * m * 0.2, m + Math.sin(a - w) * m * 0.2); g.lineTo(m + Math.cos(a) * len, m + Math.sin(a) * len); g.lineTo(m + Math.cos(a + w) * m * 0.2, m + Math.sin(a + w) * m * 0.2); g.fill();
    }
    for (let i = 0; i < S; i++) { const a = r() * TAU, d = m * (0.3 + r() * 0.35); g.fillStyle = r() < 0.5 ? 'rgba(90,80,70,.5)' : 'rgba(10,8,6,.5)'; g.fillRect(m + Math.cos(a) * d, m + Math.sin(a) * d, 1.5, 1.5); }
    return c;
  });
}
function drawCrater(d) {
  const img = FX.craters[d.r < 40 ? 0 : d.r < 90 ? 1 : 2];
  ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot); ctx.globalAlpha = 0.9;
  ctx.drawImage(img, -d.r, -d.r, d.r * 2, d.r * 2); ctx.restore(); ctx.globalAlpha = 1;
}

/* the stratagem light column, from the beacon to the top of the screen */
function drawBeam(x, y, rgb, a) {
  const top = viewTopY(60);
  if (y < top) return;
  const H = y - top, pulse = 1 + 0.15 * Math.sin(G.t * 6 * TAU), k = 1 / SCALE;
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const w = i === 0 ? 40 * k * pulse : i === 1 ? 10 * k * pulse : 2.5 * k, col = i === 2 ? '255,255,255' : rgb, al = (i === 0 ? 0.15 : i === 1 ? 0.8 : 0.95) * a;
    const gr = ctx.createLinearGradient(x, y, x, top);
    gr.addColorStop(0, 'rgba(' + col + ',' + al + ')'); gr.addColorStop(0.6, 'rgba(' + col + ',' + al * 0.55 + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = gr; ctx.fillRect(x - w / 2, top, w, H);
  }
  ctx.globalCompositeOperation = 'source-over';
}

/* drop pods: a dark capsule falling at an angle with a fiery trail; shadow grows and sharpens */
function podBody(x, y, s) {
  if (paintPodBody(x, y, s)) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(1, Math.sin(POD_TILT))); ctx.scale(s, s);
  ctx.fillStyle = '#1b1e23';
  for (let sd = -1; sd <= 1; sd += 2) { ctx.beginPath(); ctx.moveTo(-12, sd * 5); ctx.lineTo(-22, sd * 12); ctx.lineTo(-7, sd * 6); ctx.closePath(); ctx.fill(); }
  ctx.fillStyle = '#2a2f36'; ctx.beginPath(); ctx.ellipse(0, 0, 19, 7.5, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#454c56'; ctx.beginPath(); ctx.ellipse(2, -2.5, 13, 2.6, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#f2c230'; ctx.fillRect(-5, -7.2, 3.5, 14.4);
  ctx.fillStyle = '#ffcf8a'; ctx.beginPath(); ctx.arc(18, 0, 3, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawPod(x, y, fall, tint) {
  if (is25d()) return fallPod(x, y, fall, tint); // 09b-falls
  fall = clamp(fall, 0, 1);
  const k = 1 - fall, h = fall * POD_H, px = x - Math.sin(POD_TILT) * h, py = y - h;
  const sw = 10 + k * 22, shh = 8 + k * 16;
  ctx.globalAlpha = 0.15 + k * 0.45; ctx.drawImage(ART.hazeDark, x - sw, y - shh, sw * 2, shh * 2);
  if (k > 0.7) { ctx.globalAlpha = (k - 0.7) / 0.3 * 0.45; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(x + 3, y + 4, 15, 11, 0, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = 1;
  if (fall <= 0) return;
  ctx.strokeStyle = 'rgba(' + tint + ',' + (0.4 + 0.4 * Math.sin(G.t * 20)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 24, 0, TAU); ctx.stroke();
  const tx = -Math.sin(POD_TILT), ty = -1, L = 140 + fall * 180;
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  const gr = ctx.createLinearGradient(px, py, px + tx * L, py + ty * L);
  gr.addColorStop(0, 'rgba(255,240,200,.9)'); gr.addColorStop(0.3, 'rgba(255,150,50,.55)'); gr.addColorStop(1, 'rgba(255,80,20,0)');
  ctx.strokeStyle = gr; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + tx * L, py + ty * L); ctx.stroke();
  ctx.lineWidth = 4; ctx.stroke();
  ctx.drawImage(lightSprite('255,170,80'), px - 45, py - 45, 90, 90);
  ctx.globalCompositeOperation = 'source-over';
  const ghosts = fall < 0.14 ? 3 : 0; // motion blur on the last moment
  for (let gi = ghosts; gi >= 0; gi--) { ctx.globalAlpha = gi ? 0.22 : 1; podBody(px + tx * gi * 22, py + ty * gi * 22, 1 + fall * 0.5); }
  ctx.globalAlpha = 1;
}
function podSparks(x, y, fall) {
  if (V25.on) { pl25FallSparks(x, y, fall); return; }
  if (Math.random() > 0.7) return;
  podFallAt(x, y, fall); const px = FP.x, py = FP.y; // 09b-falls (flat: the POD_TILT line)
  part(px, py, rand(-60, 60) - 80, rand(-60, 60) - 220, rand(0.2, 0.4), rand(1.5, 3), Math.random() < 0.5 ? '#ffd27a' : '#ff9a3a', 0.9);
}
/* landed pods stay as props (open hatch for the soldier's pod, open petals for supply/weapon pods) */
const POD_PROPS = [];
for (let i = 0; i < 24; i++) POD_PROPS.push({ on: false, x: 0, y: 0, rot: 0, kind: 'hatch' });
let podPropIdx = 0;
function addPodProp(x, y, kind) { const pr = POD_PROPS[podPropIdx]; podPropIdx = (podPropIdx + 1) % POD_PROPS.length; pr.on = true; pr.x = x; pr.y = y; pr.kind = kind; pr.rot = Math.random() * TAU; }
function drawPodProp(pr) {
  if (V25.on && pl25Hook(pl25PodProp, pr)) return;
  if (paintPodProp(pr)) return;
  ctx.save(); ctx.translate(pr.x, pr.y);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(3, 4, 18, 15, 0, 0, TAU); ctx.fill();
  if (pr.kind === 'petal') {
    for (let k = 0; k < 4; k++) {
      const a = pr.rot + k * Math.PI / 2;
      ctx.save(); ctx.rotate(a); ctx.fillStyle = '#3a4048'; ctx.beginPath(); ctx.moveTo(8, -7); ctx.lineTo(24, 0); ctx.lineTo(8, 7); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = '#f2c230'; ctx.fillRect(12, -1, 6, 2); ctx.restore();
    }
    ctx.fillStyle = '#2a2f36'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, TAU); ctx.fill(); ctx.fillStyle = '#121417'; ctx.beginPath(); ctx.arc(0, 0, 6.5, 0, TAU); ctx.fill();
  } else {
    ctx.fillStyle = '#2a2f36'; ctx.beginPath(); ctx.arc(0, 0, 12, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#121417'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
    ctx.save(); ctx.rotate(pr.rot); ctx.translate(13, -4); ctx.rotate(0.6); ctx.fillStyle = '#3a4048'; ctx.fillRect(-7, -5, 14, 10); ctx.fillStyle = '#f2c230'; ctx.fillRect(-7, -1, 14, 2); ctx.restore();
  }
  ctx.restore();
}

/* mission intro: fade from black, ship and planet name, then the drop */
function drawIntro(dt) {
  const I = G.intro; if (!I) return;
  I.t += dt; const t = I.t;
  const black = clamp(1 - t / 1.2, 0, 1);
  if (black > 0) { ctx.fillStyle = 'rgba(0,0,0,' + black + ')'; ctx.fillRect(0, 0, VW, VH); }
  const a = t < 0.4 ? t / 0.4 : t < 2.4 ? 1 : clamp(1 - (t - 2.4) / 0.6, 0, 1);
  if (a > 0) {
    ctx.globalAlpha = a; ctx.textAlign = 'center';
    ctx.font = '600 ' + Math.round(clamp(VW / 45, 12, 20)) + 'px "Barlow Condensed", sans-serif'; ctx.fillStyle = '#ffd23c';
    ctx.fillText(SHIP_NAME.toUpperCase() + '  →  ' + G.world.name.toUpperCase(), VW / 2, VH * 0.28);
    ctx.font = '700 ' + Math.round(clamp(VW / 15, 30, 72)) + 'px "Barlow Condensed", sans-serif'; ctx.fillStyle = '#fff';
    ctx.fillText(G.world.name.toUpperCase(), VW / 2, VH * 0.28 + clamp(VW / 15, 30, 72));
    ctx.font = '600 ' + Math.round(clamp(VW / 60, 11, 15)) + 'px "Barlow Condensed", sans-serif'; ctx.fillStyle = '#aab4c0';
    const q = planName(G.level); ctx.fillText('MISSION ' + G.level + (q ? ' · ' + q.title.toUpperCase() : '') + ' · ' + storyIntroLine() + (G.world.hazard ? ' · HAZARD: ' + HAZARDS[G.world.hazard].name.toUpperCase() : '') + envIntro(), VW / 2, VH * 0.28 + clamp(VW / 15, 30, 72) + 26);
    ctx.globalAlpha = 1;
  }
  if (t > 3.2) G.intro = null;
}

/* ===================== blasts, particles, tracers, screen feel ===================== */
/* sprites baked once: lumpy fireball stages, shaded smoke puffs, a shockwave ring, a muzzle flash star, a flame tongue */
const FIRE_STAGES = ['#fff6d0', '#ffe07a', '#ffb53a', '#ff8a22', '#e8561a', '#a8320f', '#4a2a1c', '#2c2622'];
function lumpyMask(S, seed, n, spread, dense) {
  const c = fxCanvas(S, S), g = c.getContext('2d'), r = mulberry32(seed), m = S / 2;
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, d = r() * m * spread, x = m + Math.cos(a) * d, y = m + Math.sin(a) * d, s = m * (0.35 + r() * 0.35), gr = g.createRadialGradient(x, y, 0, x, y, s);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(dense ? 0.7 : 0.55, 'rgba(255,255,255,' + (dense ? 0.85 : 0.55) + ')'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  }
  return c;
}
function buildBlastSprites() {
  if (FX.blastReady) return; FX.blastReady = true;
  FX.fireMask = [0, 1, 2].map(v => lumpyMask(96, 101 + v, 10, 0.4, true));
  FX.smokeMask = [0, 1, 2].map(v => lumpyMask(64, 211 + v, 8, 0.45));
  FX.fireSpr = {}; FX.smokeSpr = {};
  // shockwave ring: bright leading edge, soft trailing band
  FX.ring = fxCanvas(256, 256);
  { const g = FX.ring.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.62, 'rgba(255,255,255,0)'); gr.addColorStop(0.86, 'rgba(255,255,255,.28)');
    gr.addColorStop(0.95, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
  FX.ringDark = fxCanvas(256, 256); // the refraction band just inside the ring (drawn normally, darkens a touch)
  { const g = FX.ringDark.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.7, 'rgba(0,0,0,0)'); gr.addColorStop(0.86, 'rgba(20,10,0,.35)'); gr.addColorStop(0.93, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
  // muzzle flash: a hot star with a long forward prong (points right)
  FX.flash = fxCanvas(96, 48);
  { const g = FX.flash.getContext('2d');
    g.globalCompositeOperation = 'lighter';
    const prong = (len, wd, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(14, 24 - wd); g.quadraticCurveTo(14 + len * 0.4, 24 - wd * 0.6, 14 + len, 24); g.quadraticCurveTo(14 + len * 0.4, 24 + wd * 0.6, 14, 24 + wd); g.closePath(); g.fill(); };
    g.save(); g.translate(14, 24);
    for (const [a, l] of [[0.75, 22], [-0.75, 22], [1.6, 12], [-1.6, 12]]) { g.save(); g.rotate(a); g.translate(-14, -24); prong(l, 4, 'rgba(255,170,60,.75)'); g.restore(); }
    g.restore();
    prong(80, 9, 'rgba(255,150,50,.55)'); prong(60, 5, 'rgba(255,220,130,.9)'); prong(36, 2.5, 'rgba(255,255,240,1)');
    const gr = g.createRadialGradient(16, 24, 0, 16, 24, 18); gr.addColorStop(0, 'rgba(255,255,245,1)'); gr.addColorStop(0.4, 'rgba(255,210,120,.7)'); gr.addColorStop(1, 'rgba(255,120,30,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 40, 48); }
}
function fireSprite(stage, v) { // tinted lumpy fireball with a hotter core
  const k = stage * 3 + v; let s = FX.fireSpr[k]; if (s) return s;
  s = fxCanvas(96, 96); const g = s.getContext('2d');
  g.drawImage(FX.fireMask[v], 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = FIRE_STAGES[stage]; g.fillRect(0, 0, 96, 96);
  if (stage < 6) { g.globalCompositeOperation = 'source-atop'; const hot = FIRE_STAGES[Math.max(0, stage - 2)], gr = g.createRadialGradient(44, 42, 0, 48, 48, 40);
    gr.addColorStop(0, hot); gr.addColorStop(0.5, hot + '80'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 96, 96); }
  else { g.globalCompositeOperation = 'source-atop'; const gr = g.createLinearGradient(20, 10, 76, 86); gr.addColorStop(0, 'rgba(255,170,90,.25)'); gr.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = gr; g.fillRect(0, 0, 96, 96); }
  return (FX.fireSpr[k] = s);
}
function smokeSprite(col, v) { // shaded puff: lit from the upper left, dark underneath
  const k = col + v; let s = FX.smokeSpr[k]; if (s) return s;
  s = fxCanvas(64, 64); const g = s.getContext('2d');
  g.drawImage(FX.smokeMask[v], 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, 64, 64);
  g.globalCompositeOperation = 'source-atop'; const gr = g.createLinearGradient(12, 8, 52, 58);
  gr.addColorStop(0, 'rgba(255,245,230,.22)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return (FX.smokeSpr[k] = s);
}

/* particle kinds: 0 soft dot, 1 debris (fake height), 2 fireball (burns out into smoke), 3 smoke puff, 4 muzzle flash, 5 spark streak, 6 ichor droplet, 7 floating ember */
/* classes: 0 lit by the light map (smoke, dust, debris, ichor, burnt-out fireballs), 1 emissive opaque (burning fireball puffs), 2 emissive additive (flash, sparks, embers, glowing dots).
   On high, drawParticles(vis, false) draws class 0 in the world pass and drawParticles(vis, true) classes 1-2 after the light map, so fire is never darkened by dusk. */
// Preserve pool order and the sprite variant chosen by pool index across both lighting passes.
const particlePasses = [[], [], []];
function groupParticles(vis) {
  for (const pass of particlePasses) pass.length = 0;
  for (let i = 0; i < PARTS.length; i++) {
    const q = PARTS[i];
    if (q.life <= 0 || !vis(q.x, q.y, q.size * 3)) continue;
    // Thin only decorative debris, sparks and embers, with stable pool indices.
    if (FX.thinParticles && (i & 1) && (q.kind === 1 || q.kind === 5 || q.kind === 7)) continue;
    let pass = 0;
    if (q.kind === 2) {
      const life = q.life / q.max;
      pass = life > 0.93 ? 2 : life > 0.4 ? 1 : 0;
    } else if (q.kind === 4 || q.kind === 5 || q.kind === 7) {
      pass = 2;
    } else if (q.kind === 0) {
      if (q.add < 0) q.add = colorInfo(q.color).add ? 2 : 0;
      pass = q.add;
    }
    particlePasses[pass].push(i);
  }
}
function drawParticles(vis, emis) {
  if (!emis) groupParticles(vis);
  buildBlastSprites();
  const hi = fxOn(), base = ctx.getTransform(), high = V25.on; // high: each sits at the height of the ground it was thrown from
  if (high) for (const L of particlePasses) for (const i of L) PARTS[i].y += PARTS[i].gy;
  let nb = 0; for (const b of G.booms) if (b.t < 0.5) nb++;
  const fireK = SAVE.controls.blast / Math.sqrt(Math.max(1, nb / 2)); // many blasts at once: keep the additive fire from blowing out to white
  for (let pass = emis ? 1 : 0; pass < (emis || !hi ? 3 : 1); pass++) {
    ctx.globalCompositeOperation = pass === 2 ? 'lighter' : 'source-over';
    for (const i of particlePasses[pass]) {
      const q = PARTS[i], k = q.kind, lf = q.life / q.max;
      const a = lf > 1 ? 1 : lf;
      if (k === 0) {
        ctx.globalAlpha = a;
        if (q.size < 2.2 && !pass && k === 0) { ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size, q.y - q.size * 0.5, q.size * 2, q.size); continue; } // casings and grit
        const s = q.size * 2.4; ctx.drawImage(softSprite(q.color), q.x - s, q.y - s, s * 2, s * 2); continue;
      }
      if (k === 8) { // brass casing: shadow on the ground, a spinning bright cylinder above it with a glint that flickers as it turns
        ctx.globalAlpha = Math.min(1, lf * 3); const L = q.size, c = Math.cos(q.ang), s = Math.sin(q.ang);
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(q.x - L * 0.5 + q.h * 0.25, q.y - 0.4 + q.h * 0.3, L, 1);
        ctx.translate(q.x, q.y - q.h); ctx.transform(c, s, -s, c, 0, 0);
        const W = Math.max(1, L * 0.4);
        ctx.fillStyle = '#5a3c10'; ctx.fillRect(-L * 0.5, -W * 0.5, L, W);
        ctx.fillStyle = q.color; ctx.fillRect(-L * 0.5, -W * 0.5, L, W * 0.7);
        ctx.fillStyle = q.color === '#d9a441' ? '#ffe9a0' : '#e8c070'; ctx.fillRect(L * 0.22, -W * 0.5, L * 0.28, W); // the base / brass head
        if (Math.abs(s) > 0.7) { ctx.fillStyle = 'rgba(255,252,225,.95)'; ctx.fillRect(-L * 0.42, -W * 0.5, L * 0.55, W * 0.32); }
        ctx.setTransform(base); continue;
      }
      if (k === 1) { // debris chunk with a ground shadow; hot chunks glow
        ctx.globalAlpha = a; ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(q.x - q.size, q.y - q.size * 0.4, q.size * 2, q.size * 0.8);
        ctx.fillStyle = q.color; ctx.fillRect(q.x - q.size, q.y - q.h - q.size, q.size * 2, q.size * 1.6); continue;
      }
      if (k === 2) { // fireball: white-hot → yellow → orange → red, then dark smoke (drawn in the normal pass)
        const age = 1 - lf, st = Math.min(7, (age * 8.5 + q.h) | 0), s2 = q.size * (pass === 2 ? 2 : 2.3);
        ctx.globalAlpha = pass === 2 ? 0.45 * fireK : pass === 1 ? clamp((lf - 0.4) * 4, 0, 1) * 0.95 * SAVE.controls.blast : Math.min(1, lf * 2.5) * 0.85;
        if (ctx.globalAlpha < 0.03) continue;
        const spr = fireSprite(st, i % 3);
        if (hi) { ctx.translate(q.x, q.y); ctx.rotate(q.ang); ctx.drawImage(spr, -s2, -s2, s2 * 2, s2 * 2); ctx.setTransform(base); }
        else ctx.drawImage(spr, q.x - s2, q.y - s2, s2 * 2, s2 * 2);
        continue;
      }
      if (k === 3) { // smoke: fades in, drifts and turns slowly
        ctx.globalAlpha = Math.min(1, lf * 1.3) * Math.min(1, (q.max - q.life) / 0.25); if (ctx.globalAlpha < 0.03) continue;
        const s = q.size * 2.4, spr = hi ? smokeSprite(q.color, i % 3) : softSprite(q.color);
        if (hi) { ctx.translate(q.x, q.y); ctx.rotate(q.ang); ctx.drawImage(spr, -s, -s, s * 2, s * 2); ctx.setTransform(base); }
        else ctx.drawImage(spr, q.x - s, q.y - s, s * 2, s * 2);
        continue;
      }
      if (k === 4) { // muzzle flash star, rotated with the shot
        ctx.globalAlpha = Math.min(1, a * 1.4); const s = q.size;
        ctx.translate(q.x, q.y); ctx.rotate(q.ang); ctx.drawImage(FX.flash, -s * 0.3, -s * 0.5, s * 2, s); ctx.setTransform(base); continue;
      }
      if (k === 5) { const b = SPARKB[Math.min(3, (a * 4) | 0)]; b.push(q.x, q.y, q.x - q.vx * 0.05, q.y - q.vy * 0.05); continue; } // sparks: batched by brightness, stroked below
      if (k === 6) { // ichor droplet: a stretched blob that thins out
        ctx.globalAlpha = Math.min(1, a * 1.5); ctx.strokeStyle = q.color; ctx.lineWidth = q.size * (0.4 + 0.6 * a);
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * 0.025, q.y - q.vy * 0.025); ctx.stroke(); continue;
      }
      if (k === 7) { // ember: flickering hot fleck
        ctx.globalAlpha = a * (0.55 + 0.45 * Math.sin(G.t * 23 + i)); const s = q.size * 2.2;
        ctx.drawImage(softSprite(q.color), q.x - s, q.y - s, s * 2, s * 2); continue;
      }
    }
    if (pass === 2) for (let j = 0; j < 4; j++) { // spark streaks, one path per brightness step
      const b = SPARKB[j]; if (!b.length) continue;
      ctx.globalAlpha = (j + 1) / 4; ctx.strokeStyle = j > 1 ? '#fff0c0' : '#ffc070'; ctx.lineWidth = 1.2 + j * 0.45; ctx.beginPath();
      for (let m = 0; m < b.length; m += 4) { ctx.moveTo(b[m], b[m + 1]); ctx.lineTo(b[m + 2], b[m + 3]); }
      ctx.stroke(); b.length = 0;
    }
  }
  if (high) for (const L of particlePasses) for (const i of L) PARTS[i].y -= PARTS[i].gy;
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineCap = 'butt';
}
const SPARKB = [[], [], [], []];

/* blasts: flash core, glow, shockwave ring with a refraction band (and real distortion on high, see fxDistort) */
function drawBooms(vis) {
  buildBlastSprites();
  if (!G.booms.length) return;
  const n = G.booms.length, k0 = SAVE.controls.blast / Math.sqrt(Math.max(1, n / 2));
  for (const b of G.booms) { // dark band inside the ring first, normal blending
    if (b.fx2 || !vis(b.x, b.y, b.r * 2.6)) continue;
    const rf = Math.min(1, b.t / 0.3); if (rf >= 1 || b.r < 30) continue;
    const R = b.r * (0.3 + 2.1 * Math.pow(rf, 0.6)); ctx.globalAlpha = 0.8 * (1 - rf); ctx.drawImage(FX.ringDark, b.x - R, b.y + v25Flat(b.x, b.y) - R, R * 2, R * 2);
  }
  ctx.globalCompositeOperation = 'lighter';
  for (const b of G.booms) {
    if (b.fx2 || !vis(b.x, b.y, b.r * 2.6)) continue;
    const f = b.t / b.max, k = 1 - f, col = b.color || '255,236,200', up = v25Flat(b.x, b.y); if (up) ctx.translate(0, up);
    if (!b.color && b.t < 0.07) { // white-hot flash core, ~4 frames
      const fk = SAVE.acc.flash * (1 - b.t / 0.07); ctx.globalAlpha = fk * k0; const s = b.r * (0.7 + 0.5 * (1 - fk));
      ctx.drawImage(lightSprite('255,252,235'), b.x - s, b.y - s, s * 2, s * 2);
      ctx.globalAlpha = fk * 0.6 * k0; ctx.drawImage(lightSprite('255,250,240'), b.x - s * 2.2, b.y - s * 0.25, s * 4.4, s * 0.5); // anamorphic streak
    }
    const s = b.r * (0.55 + f * 0.7);
    ctx.globalAlpha = k * k * (b.color ? 0.7 : 0.45) * k0;
    ctx.drawImage(b.color ? lightSprite(b.color) : FX.fire, b.x - s, b.y - s, s * 2, s * 2);
    const rf = Math.min(1, b.t / 0.3);
    if (rf < 1) { // shockwave: fast out, slowing down
      const R = b.r * (0.3 + 2.1 * Math.pow(rf, 0.6)); ctx.globalAlpha = 0.65 * (1 - rf) * (1 - rf) * k0;
      ctx.drawImage(b.color ? lightSprite(col) : FX.ring, b.x - R, b.y - R, R * 2, R * 2);
      if (b.color) { ctx.strokeStyle = 'rgba(' + col + ',1)'; ctx.lineWidth = 2 + 3 * (1 - rf); ctx.beginPath(); ctx.arc(b.x, b.y, R, 0, TAU); ctx.stroke(); }
    }
    if (up) ctx.translate(0, -up);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}

/* lens fringe after a huge blast close by: the bloom map is added again split into red and cyan, offset in opposite directions */
function fxChroma(dt) {
  if (!(G.ca > 0.02)) { G.ca = 0; return; }
  const gw = FX.glow.width, gh = FX.glow.height, a = Math.min(0.8, G.ca * 0.8), d = 3 + G.ca * 7;
  if (LIT25.on) { // the glow map tinted as it is drawn: the way below washes over the whole picture on the GPU and leaves squares round the glow sprites
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * 0.6;
    ctx.drawImage(GLX.tint(FX.glow, 255, 42, 16), -d * 1.4, -d * 0.5, VW + d * 2.8, VH + d); ctx.drawImage(GLX.tint(FX.glow, 16, 160, 255), d * 0.7, d * 0.25, VW - d * 1.4, VH - d * 0.5);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; G.ca = Math.max(0, G.ca - dt * 2.5); return;
  }
  if (!FX.caR || FX.caR.width !== gw || FX.caR.height !== gh) { FX.caR = fxTarget(gw, gh); FX.caC = fxTarget(gw, gh); }
  const r = FX.caR.getContext('2d'), c = FX.caC.getContext('2d');
  r.globalCompositeOperation = 'copy'; r.drawImage(FX.glow, 0, 0); r.globalCompositeOperation = 'multiply'; r.fillStyle = '#ff2a10'; r.fillRect(0, 0, gw, gh); r.globalCompositeOperation = 'destination-in'; r.drawImage(FX.glow, 0, 0);
  c.globalCompositeOperation = 'copy'; c.drawImage(FX.glow, 0, 0); c.globalCompositeOperation = 'multiply'; c.fillStyle = '#10a0ff'; c.fillRect(0, 0, gw, gh); c.globalCompositeOperation = 'destination-in'; c.drawImage(FX.glow, 0, 0);
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a;
  ctx.drawImage(FX.caR, -d * 1.4, -d * 0.5, VW + d * 2.8, VH + d); ctx.drawImage(FX.caC, d * 0.7, d * 0.25, VW - d * 1.4, VH - d * 0.5);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  G.ca = Math.max(0, G.ca - dt * 2.5);
}
/* explosion visuals (called by explode(); no gameplay in here) */
function blastFx(x, y, r) {
  const hi = fxOn(), big = r >= 70, pl = G.player, pd = Math.hypot(pl.x - x, pl.y - y) || 1;
  const ld = clamp(1.5 - G.booms.length * 0.12, 0.4, 1); // carpet bombing: fewer particles per blast once many are going off
  const f2 = fx2On(), g25 = fx25On(), e25 = earth25();
  G.booms.push({ x, y, r, t: 0, max: big ? 0.7 : 0.5, fx2: f2 || g25 });
  if (g25) g25Blast(x, y, r, fx2Look()); else if (f2) fx2Blast(x, y, r); else {
  const nfb = Math.ceil((hi ? (big ? 8 : 6) : (big ? 5 : 4)) * ld); // layered fireball: puffs of different sizes, rising and turning, burning out into smoke
  for (let i = 0; i < nfb; i++) { const a = Math.random() * TAU, d = Math.random() * r * 0.4, q = part(x + Math.cos(a) * d, y + Math.sin(a) * d, Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6 - rand(30, 70), rand(0.6, 1.05) * (big ? 1.25 : 1), r * rand(0.22, 0.4), '#fff', 0.92, r * 0.28); q.kind = 2; q.ang = Math.random() * TAU; q.sp = rand(-1.5, 1.5); q.h = i < 2 ? 0 : rand(0.3, 1.8); } // q.h: stage offset so puffs differ in heat
  const ns = ((hi ? 12 : 6) + r / (hi ? 6 : 14)) * ld; // sparks: fast hot streaks
  for (let i = 0; i < ns; i++) { const a = Math.random() * TAU, sp = rand(260, 620) * Math.min(1.8, r / 70); const q = part(x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.3, 0.75), rand(1.6, 2.8), i % 3 ? '#ffc870' : '#fff0c0', 0.93); q.kind = 5; }
  if (hi) for (let i = 0, n = (3 + r / 14) * ld; i < n; i++) { const a = Math.random() * TAU, sp = rand(40, 160) * Math.min(1.6, r / 70); const q = part(x, y, Math.cos(a) * sp, Math.sin(a) * sp - 30, rand(1.2, 2.8), rand(0.9, 1.6), i % 2 ? '#ffb050' : '#ff7a2a', 0.95); q.kind = 7; } // embers that float on the wind
  for (let i = 0, n = Math.min(14, 8 + r / 12) * ld; i < n; i++) { // chunks thrown up, bounce once
    const a = Math.random() * TAU, sp = rand(60, 200) * Math.min(1.6, r / 70);
    const q = part(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.2, 1.8), rand(1.6, 2.8), i % 4 === 0 ? '#ff9a3a' : (e25 ? e25.clodS : G.world ? G.world.pal.pebble : '#2e2824'), 0.985); q.kind = 1; q.h = 2; q.vh = rand(160, 360) * Math.min(1.5, r / 70);
  }
  if (r >= 40 && G.world) { // dust ring rolling out along the ground
    const nd = Math.min(16, 8 + r / 12) * (hi ? 1 : 0.6) * ld, dc = 'rgba(' + (e25 ? e25.dust : hexRgb(G.world.pal.ground)) + ',.34)';
    for (let i = 0; i < nd; i++) { const a = i / nd * TAU + rand(-0.15, 0.15), sp = r * rand(2.6, 3.8); const q = part(x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.8, 1.3), r * 0.1, dc, 0.88, r * 0.38); q.kind = 3; q.ang = Math.random() * TAU; q.sp = rand(-1, 1); }
  }
  for (let i = 0, n = (big ? 7 : 4) * ld; i < n; i++) { // lingering smoke column drifting with the wind
    const q = part(x + rand(-r, r) * 0.35, y + rand(-r, r) * 0.35, rand(-15, 15), -rand(10, 35), big ? rand(3.5, 6) : rand(1.8, 3), r * rand(0.18, 0.27), i % 3 ? 'rgba(74,66,60,.6)' : 'rgba(118,108,98,.5)', 0.97, r * 0.07);
    q.kind = 3; q.ang = Math.random() * TAU; q.sp = rand(-0.5, 0.5);
  }
  addLight(x, y, r * 3.4, '255,180,110', big ? 0.62 : 0.42, 0.9 * SAVE.controls.blast, true); } // the blast lights the ground and throws rock shadows
  const near = clamp(1.2 - pd / 800, 0.15, 1.2);
  { const k = Math.min(9, r / 12) * near / pd; feelKick((pl.x - x) * k, (pl.y - y) * k, 1); } // the camera is shoved away from the blast
  if (r >= 95 && hi) G.ca = Math.max(G.ca || 0, clamp(1.1 - pd / 900, 0, 1) * Math.min(1, r / 140));
}
/* small hit effects (visual only) */
function sparkHit(x, y, vx, vy, n, kind) { // a bullet hitting rock: sparks thrown back, a puff of grit. kind (GPU renderer): 'a' metal sparks, 'b' rock grit (default), 'c' a ricochet off armour
  if (g25Spark(x, y, vx, vy, n, kind)) return;
  if (fx2On()) return fx2Spark(x, y, vx, vy, n, kind);
  const a0 = Math.atan2(-vy, -vx);
  for (let i = 0; i < n; i++) { const a = a0 + rand(-0.9, 0.9), sp = rand(150, 380); const q = part(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.1, 0.25), rand(0.9, 1.4), '#ffe2a0', 0.86); q.kind = 5; }
  const q = part(x, y, Math.cos(a0) * 30, Math.sin(a0) * 30, 0.5, 4, 'rgba(170,160,150,.35)', 0.9, 14); q.kind = 3; q.ang = Math.random() * TAU;
  if (fxOn()) addLight(x, y, 50, '255,210,150', 0.05, 0.7);
}
function ichor(x, y, dx, dy, n, col, sp) { // bug blood: droplets flung along the hit
  if (col[0] === '#' && g25Ichor(x, y, dx, dy, n, col, sp)) return;
  if (fx2On() && col[0] === '#') return fx2Ichor(x, y, dx, dy, n, col, sp);
  const l = Math.hypot(dx, dy) || 1, a0 = Math.atan2(dy / l, dx / l);
  for (let i = 0; i < n; i++) { const a = a0 + rand(-0.7, 0.7), s = (sp || 160) * rand(0.5, 1.3); const q = part(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(0.25, 0.5), rand(1.6, 3.2), col, 0.86); q.kind = 6; }
}
function muzzleFx(x, y, ang, big, col, kind) { // flash star + a wisp of smoke. kind (GPU renderer): a star, b tongue, c burst (muzzleKind in 08e)
  if (g25Muzzle(x, y, ang, big, col, kind)) return;
  if (fx2On()) return fx2Muzzle(x, y, ang, big, col, kind);
  const q = part(x, y, Math.cos(ang) * 40, Math.sin(ang) * 40, 0.05, big ? 34 : 22 + Math.random() * 6, '#fff', 0.8); q.kind = 4; q.ang = ang + rand(-0.06, 0.06);
  if (fxOn() && Math.random() < 0.5) { const s = part(x + Math.cos(ang) * 8, y + Math.sin(ang) * 8, Math.cos(ang) * 50, Math.sin(ang) * 50, 0.45, 3, 'rgba(200,200,200,.22)', 0.9, 14); s.kind = 3; s.ang = Math.random() * TAU; }
}
