/* ===================== render: canvas, world drawing, minimap ===================== */
const cv = $('cv');
/* The game canvas is drawn on the GPU (GLX in 08z-gl.js gives the Canvas 2D calls on WebGL2). ?canvas2d in the address, a saved
   'Compatibility' renderer or a browser without WebGL2 keeps the old 2D canvas; everything below works on either. */
/* The game draws through `ctx`. Normally that is GLX (08z-gl.js): the same Canvas 2D calls, run on the GPU with WebGL2. The browser's
   own 2D canvas is the fallback: no WebGL2, WebGL only in software (unless ?webgl asks for it anyway, as the tests do), the
   Compatibility renderer picked in Graphics settings (kept per device in localStorage), or ?canvas2d in the address. */
const RENDERER = (() => { try { return localStorage.getItem('liberty.renderer') || 'gpu'; } catch (e) { return 'gpu'; } })();
const FORCE_GL = /[?&]webgl\b/.test(location.search), WANT_GL = FORCE_GL || (!/[?&]canvas2d\b/.test(location.search) && RENDERER !== 'canvas');
let ctx = (WANT_GL && GLX.init(cv, { software: FORCE_GL })) || cv.getContext('2d', { alpha: false }); // swapped briefly by withCtx() so the game's art can draw into menu canvases
const GPU = !!ctx.gl; // the game canvas is a GLX context
/* Texture warm-up (WebGL renderer only). A painted sheet goes to the GPU the first time it is drawn; for a big atlas that takes a few
   tens of milliseconds, a hitch the first time each enemy type walks on screen. So the sheets a biome and faction really used are
   remembered per device (localStorage 'liberty.glwarm', names only) and uploaded ahead of time, one every 40 ms, from the moment the
   briefing picks the planet. '~m' and '~s' name the half-size copies (im.mip in 07c, im.scenery in 07l). */
const GLWARM = { key: '', names: null, q: [], dirty: false, tries: 0, timer: 0 };
function glWarmStart(w) { // from startMission
  if (!GPU) return;
  glWarmSave();
  GLWARM.key = paintBiomeOf(w) + '|' + (w.faction || 'bugs') + (V25.on ? '|25d' : '');
  let all = {}; try { all = JSON.parse(localStorage.getItem('liberty.glwarm') || '{}') || {}; } catch (e) { all = {}; }
  GLWARM.names = new Set(Array.isArray(all[GLWARM.key]) ? all[GLWARM.key].filter(n => typeof n === 'string') : []);
  GLWARM.q = [...GLWARM.names]; GLWARM.dirty = false; GLWARM.tries = 0;
  if (!GLWARM.timer) { GLWARM.timer = setInterval(glWarmStep, 40); GLX.onUpload = src => { const n = src.__pn; if (n && GLWARM.names && !GLWARM.names.has(n)) { GLWARM.names.add(n); GLWARM.dirty = true; } }; addEventListener('pagehide', glWarmSave); }
}
function glWarmStep() {
  const q = GLWARM.q;
  for (let i = 0; i < 6 && q.length; i++) {
    const n = q.shift(), k = n.indexOf('~'), base = k < 0 ? n : n.slice(0, k);
    if (V25.on && ART25.OWN.test(base) && ART25.names && !ART25.names.has(base)) continue; // another mission's
    pimg(base); const im = PAINT.img[base];
    if (!im || im.bad) continue;
    let src = !im.ok ? null : k < 0 ? im.bm || im : n.endsWith('~m') ? im.mip : im.scenery;
    if (im.ok && !src && n.endsWith('~s') && typeof scnHalf === 'function') scnHalf(im);
    if (!src) { if (GLWARM.tries++ < 3000) q.push(n); continue; } // still loading, or its half-size copy is still being made
    if (!GLX.has(src)) { GLX.warm(src); return; } // one upload a tick
  }
}
function glWarmSave() { // what this biome and faction drew, for next time (from endMission, the next startMission and on leaving the page)
  if (!GLWARM.dirty || !GLWARM.names) return; GLWARM.dirty = false;
  try { const all = JSON.parse(localStorage.getItem('liberty.glwarm') || '{}') || {}; all[GLWARM.key] = [...GLWARM.names].slice(-160); localStorage.setItem('liberty.glwarm', JSON.stringify(all)); } catch (e) { /* storage off: warm-up just starts empty */ }
}
v25Text(ctx); // 2.5D: labels in the tilted world stand up (01b-view25d)
function withCtx(g, fn) { const o = ctx, v = P25.on; ctx = g; P25.on = false; try { fn(); } finally { ctx = o; P25.on = v; } } // menu canvases are top-down
let VW = 1, VH = 1, DPR = 1, SCALE = 1, BASE_SCALE = 1, QUALITY = 1, vignette = null, hurtVig = null, statVig = null;
function resize() {
  VW = Math.max(1, innerWidth); VH = Math.max(1, innerHeight);
  // Bound fill cost even on ultrawide and high-DPI displays. HUD stays native.
  const native = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(1440000 / (VW * VH)));
  DPR = Math.min(native, Math.max(native * QUALITY, 320 / Math.min(VW, VH)));
  cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
  cv.style.width = VW + 'px'; cv.style.height = VH + 'px';
  BASE_SCALE = clamp(Math.min(VW, VH) / 600, 0.5, 2.4);
  SCALE = BASE_SCALE * (G.zoom || 1);
  vignette = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.35, VW / 2, VH / 2, Math.hypot(VW, VH) * 0.6);
  vignette.addColorStop(0, 'rgba(0,0,0,0)'); vignette.addColorStop(1, 'rgba(0,0,0,.55)');
  // red only at the screen edges, so the fight stays readable when hurt
  hurtVig = ctx.createRadialGradient(VW / 2, VH / 2, Math.hypot(VW, VH) * 0.5 * 0.55, VW / 2, VH / 2, Math.hypot(VW, VH) * 0.5);
  hurtVig.addColorStop(0, 'rgba(200,0,0,0)'); hurtVig.addColorStop(1, 'rgba(200,0,0,1)');
  statVig = {}; // status edge washes: burning, gas, bile, stim
  for (const [k, c] of [['fire', '255,110,20'], ['gas', '130,210,60'], ['bile', '235,165,20'], ['stim', '90,240,120'], ['acid', '170,230,40'], ['cold', '150,215,255']]) {
    const g = ctx.createRadialGradient(VW / 2, VH / 2, Math.hypot(VW, VH) * 0.5 * 0.5, VW / 2, VH / 2, Math.hypot(VW, VH) * 0.5);
    g.addColorStop(0, 'rgba(' + c + ',0)'); g.addColorStop(1, 'rgba(' + c + ',1)'); statVig[k] = g;
  }
  fxResize();
  hudDpr();
}
addEventListener('resize', resize);
/* zoom: pulls out while sprinting, extracting, aiming a stratagem, or holding / manning a long-range gun */
const ZOOM_GUN = { ccannon: 0.42, rail: 0.45, dmr: 0.5, tube: 0.5, rocket: 0.55, acannon: 0.55, gl: 0.65, mg: 0.7, beam: 0.8 }; // weapon id → camera zoom (smaller = further out)
const ZOOM_EMP = { cannon: 0.4, gun: 0.5 }; // by emplacement kind: Anchor Cannon, HMG nest
/* the zoom the equipped gun or manned emplacement asks for (1 = none) */
function gunZoom(p) {
  if (p.emp) return (p.emp.d && ZOOM_EMP[p.emp.d.kind]) || 1;
  if (p.mech || p.car) return 1;
  const w = p.weapons && (p.weapons[p.cur] || null);
  return (w && ZOOM_GUN[w.id]) || 1;
}
const VIEW_ZOOM = 1.2;
function updateZoom(dt) {
  const p = G.player;
  let target = 1;
  if (G.state === 'play' && p) {
    if (G.intro) target = p.dropT > 0 ? 0.7 : 1;
    else {
      if (G.menu.ready) target = throwRange(G.menu.ready) > 400 ? 0.65 : 0.8;
      else if (p.sprint || G.extractT >= 0 || G.shuttle) target = 0.88;
      else if (p.mech || p.emp) target = 0.78; // see more around the walker or a manned gun
      else if (p.car) target = 0.88 - Math.min(0.08, roverSpeed(p.car) / 4000); // and further at the wheel
      target *= VIEW_ZOOM; // closer camera for the painted art (long-range guns still pull out as far as before)
      if (!p.dead) target = Math.min(target, gunZoom(p));
      if (s25OnHigh()) target *= S25.VIEW; // 2.5D: a longer view from high ground (04l)
      if (mouse.focus && !p.dead && !p.mech && !p.car && !p.emp && !G.menu.ready) target *= 0.82;
    }
  }
  if (V25.on) target = dirZoom(target, dt); // director camera (09b): frames pods, bosses and the Heron
  G.zoom = lerp(G.zoom || 1, target, 1 - Math.exp(-dt * 3.5));
  SCALE = BASE_SCALE * G.zoom * (V25.on ? DIR.punch : 1);
}

/* minimap */
const mini = $('mini'), mctx = mini.getContext('2d'), MINI_S = 150;
let miniBase = null, miniT = 0, HUD_DPR = 1;
function hudDpr() { // the compass and minimap canvases are drawn at device resolution so text and dots stay sharp
  const d = Math.min(2, window.devicePixelRatio || 1);
  if (d === HUD_DPR && mini.width === Math.round(MINI_S * d)) return;
  HUD_DPR = d; mini.width = mini.height = Math.round(MINI_S * d);
  try { compassCv.width = Math.round(420 * d); compassCv.height = Math.round(46 * d); } catch (e) { /* compass not created yet */ }
  if (miniBase && G.world) buildMinimapBase();
}
function buildMinimapBase() {
  const w = G.world, S = MINI_S;
  miniBase = document.createElement('canvas'); miniBase.width = miniBase.height = Math.round(S * HUD_DPR);
  const g = miniBase.getContext('2d'), k = S / w.W; g.scale(HUD_DPR, HUD_DPR);
  g.fillStyle = w.pal.ground; g.fillRect(0, 0, S, S); g.fillStyle = 'rgba(4,8,14,.62)'; g.fillRect(0, 0, S, S); // a dark, desaturated read of the ground
  g.strokeStyle = 'rgba(' + w.pal.crack + ',.45)'; g.lineWidth = 0.8;
  for (const c of w.cracks) for (const l of c.lines) { g.beginPath(); g.moveTo(l[0] * k, l[1] * k); for (let i = 2; i < l.length; i += 2) g.lineTo(l[i] * k, l[i + 1] * k); g.stroke(); }
  for (const n of w.nests) { const R = (w.pal.creep ? n.creepR : 150) * k, gr = g.createRadialGradient(n.x * k, n.y * k, 0, n.x * k, n.y * k, R); gr.addColorStop(0, 'rgba(150,60,30,.55)'); gr.addColorStop(1, 'rgba(150,60,30,0)'); g.fillStyle = gr; g.beginPath(); g.arc(n.x * k, n.y * k, R, 0, TAU); g.fill(); }
  g.fillStyle = 'rgba(200,210,220,.17)';
  for (const r of w.rocks) { g.beginPath(); g.arc(r.x * k, r.y * k, Math.max(0.8, r.r * k), 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(160,200,255,.09)'; g.lineWidth = 1; g.beginPath(); // grid every 600 units, like the tactical map
  for (let x = 600; x < w.W; x += 600) { g.moveTo(Math.round(x * k) + 0.5, 0); g.lineTo(Math.round(x * k) + 0.5, S); g.moveTo(0, Math.round(x * k) + 0.5); g.lineTo(S, Math.round(x * k) + 0.5); }
  g.stroke();
}
function miniDiamond(g, x, y, r) { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); }
function drawMinimap() {
  const w = G.world, S = MINI_S, k = S / w.W, p = G.player, pulse = 0.5 + 0.5 * Math.sin(G.t * 5);
  mctx.setTransform(HUD_DPR, 0, 0, HUD_DPR, 0, 0);
  mctx.clearRect(0, 0, S, S);
  mctx.globalAlpha = 0.62;
  mctx.drawImage(miniBase, 0, 0, S, S);
  mctx.globalAlpha = 1;
  // view cone where the soldier is aiming
  mctx.save(); mctx.translate(p.x * k, p.y * k);
  const cone = mctx.createRadialGradient(0, 0, 0, 0, 0, 30); cone.addColorStop(0, 'rgba(255,240,200,.28)'); cone.addColorStop(1, 'rgba(255,240,200,0)');
  mctx.fillStyle = cone; mctx.beginPath(); mctx.moveTo(0, 0); mctx.arc(0, 0, 30, p.ang - 0.45, p.ang + 0.45); mctx.closePath(); mctx.fill(); mctx.restore();
  // view rect
  mctx.strokeStyle = 'rgba(255,255,255,.22)'; mctx.lineWidth = 1;
  mctx.strokeRect((G.cam.x - VW / 2 / SCALE) * k, (viewTopY(0)) * k, VW / SCALE * k, VH / SCALE / V25.KY * k);
  for (const a of G.aliens) {
    if (a.colo) continue; // colossi have their own marker (coloPoints)
    if (!(G.intel || G.radarT > 0 || a.aggro || sdaMarked(a) || d2(a.x, a.y, p.x, p.y) < 700 * 700)) continue;
    const big = a.type === 'brute' || a.type === 'charger' || a.type === 'titan' || a.type === 'spewer' || a.d.hvy;
    mctx.fillStyle = sdaMarked(a) ? '#ffa860' : a.aggro ? 'rgba(255,70,50,.95)' : 'rgba(255,150,120,.55)';
    const r = big ? 2 : 1.2; mctx.fillRect(a.x * k - r, a.y * k - r, r * 2, r * 2);
  }
  if (typeof terrMini === 'function') terrMini(mctx, k); // Sample Sense booster, fire whirls (06e)
  for (const c of w.caches) if (!c.open && d2(c.x, c.y, p.x, p.y) < 900 * 900) { mctx.fillStyle = 'rgba(224,200,74,.75)'; mctx.fillRect(c.x * k - 1.5, c.y * k - 1.5, 3, 3); }
  mctx.font = '700 8px "Barlow Condensed", sans-serif'; mctx.textAlign = 'center'; mctx.textBaseline = 'middle';
  for (const n of w.nests) {
    if (n.dead) continue;
    mctx.fillStyle = '#ff9a3a'; miniDiamond(mctx, n.x * k, n.y * k, 4.5); mctx.fill(); mctx.strokeStyle = 'rgba(0,0,0,.6)'; mctx.lineWidth = 1; mctx.stroke();
  }
  for (const t of w.terminals) {
    const x = t.x * k, y = t.y * k;
    if (!t.done && G.phase === 'obj') { mctx.strokeStyle = 'rgba(79,195,255,' + (0.25 + 0.5 * pulse) + ')'; mctx.lineWidth = 1; mctx.strokeRect(x - 6 - pulse * 2, y - 6 - pulse * 2, 12 + pulse * 4, 12 + pulse * 4); }
    mctx.fillStyle = t.done ? '#3a8a5a' : '#4fc3ff'; mctx.fillRect(x - 4.5, y - 4.5, 9, 9);
    mctx.fillStyle = '#0a0e14'; mctx.fillText(t.done ? '✓' : t.label, x, y + 0.5);
  }
  if (w.tower && !w.tower.dead) { mctx.fillStyle = '#ff6a3a'; mctx.beginPath(); mctx.moveTo(w.tower.x * k, w.tower.y * k - 5); mctx.lineTo(w.tower.x * k + 4, w.tower.y * k + 3); mctx.lineTo(w.tower.x * k - 4, w.tower.y * k + 3); mctx.closePath(); mctx.fill(); }
  if (w.blackbox && !w.blackbox.delivered && !w.blackbox.carried) { mctx.fillStyle = '#ffd23c'; mctx.fillRect(w.blackbox.x * k - 2.5, w.blackbox.y * k - 2.5, 5, 5); }
  objMini(mctx, k, pulse);
  codaMini(mctx, k, pulse);
  for (const sd of G.sampleDrops) { mctx.fillStyle = '#7dff8a'; miniDiamond(mctx, sd.x * k, sd.y * k, 3); mctx.fill(); }
  for (const t of G.turrets) { mctx.fillStyle = '#7dff6a'; mctx.fillRect(t.x * k - 2, t.y * k - 2, 4, 4); }
  roverMini(mctx, k);
  for (const s of G.shields) { mctx.strokeStyle = 'rgba(160,230,255,.8)'; mctx.lineWidth = 1; mctx.beginPath(); mctx.arc(s.x * k, s.y * k, Math.max(2.5, s.r * k), 0, TAU); mctx.stroke(); }
  for (const pod of G.pods) if (pod.landed && (pod.kind === 'weapon' || pod.kind === 'pack')) { mctx.fillStyle = '#4fc3ff'; miniDiamond(mctx, pod.x * k, pod.y * k, 3); mctx.fill(); }
  for (const b of G.beacons) { mctx.fillStyle = 'rgb(' + catRgb(b.c) + ')'; mctx.beginPath(); mctx.arc(b.x * k, b.y * k, 2 + pulse, 0, TAU); mctx.fill(); }
  const e = w.extract, ex = G.phase === 'exfil';
  mctx.strokeStyle = ex ? '#ffd23c' : 'rgba(255,210,60,.4)'; mctx.lineWidth = 2;
  mctx.beginPath(); mctx.arc(e.x * k, e.y * k, 6, 0, TAU); mctx.stroke();
  if (ex) { mctx.strokeStyle = 'rgba(255,210,60,' + (1 - pulse) * 0.8 + ')'; mctx.lineWidth = 1; mctx.beginPath(); mctx.arc(e.x * k, e.y * k, 7 + pulse * 7, 0, TAU); mctx.stroke(); }
  mctx.save(); mctx.translate(p.x * k, p.y * k); mctx.rotate(p.ang);
  mctx.fillStyle = p.dead ? '#ff5a4a' : '#fff'; mctx.strokeStyle = 'rgba(0,0,0,.75)'; mctx.lineWidth = 1.5;
  mctx.beginPath(); mctx.moveTo(6.5, 0); mctx.lineTo(-4, -4.5); mctx.lineTo(-2, 0); mctx.lineTo(-4, 4.5); mctx.closePath(); mctx.stroke(); mctx.fill();
  mctx.restore();
  mctx.textBaseline = 'alphabetic';
  // north marker
  mctx.fillStyle = 'rgba(255,90,60,.9)'; mctx.font = '700 10px "Barlow Condensed", sans-serif'; mctx.fillText('N', S / 2, 10);
}

/* ---------- world ---------- */
const TRACE = [];
let viewLeft, viewRight, viewTop, viewBottom, gndTop, gndBottom; // gnd*: the strip of ground on screen, without the margins
function inView(x, y, r) {
  return x + r > viewLeft && x - r < viewRight && y + r > viewTop && y - r < viewBottom;
}
/* WebGL: a splat decal is one tinted sprite. As a path it is six overlapping circles, which the GPU can only fill through
   the stencil buffer, one pair of draw calls per splat; a fight leaves dozens of them in view. */
const SPLAT_K = 128 / 122, SPLAT_T = new Map(); let SPLAT = null;
function splatSprite(color) {
  let t = SPLAT_T.get(color); if (t) return t;
  if (!SPLAT) { SPLAT = document.createElement('canvas'); SPLAT.width = SPLAT.height = 256; const g = SPLAT.getContext('2d'); g.translate(128, 128); g.scale(122, 122); g.fillStyle = '#fff'; g.beginPath();
    for (let k = 0; k < 5; k++) { const a = k * 1.3; g.moveTo(Math.cos(a) * 0.5, Math.sin(a) * 0.5); g.arc(Math.cos(a) * 0.5, Math.sin(a) * 0.5, 0.25 + (k % 3) * 0.12, 0, TAU); }
    g.arc(0, 0, 0.55, 0, TAU); g.fill(); }
  const c = GLX.color(color) || [255, 255, 255, 1]; t = GLX.tint(SPLAT, c[0], c[1], c[2], c[3]);
  if (SPLAT_T.size > 96) SPLAT_T.clear(); SPLAT_T.set(color, t); return t;
}
/* one shot that isn't a plain tracer; returns false for tracers (batched in draw) */
function drawShot(b) {
  if (b.from === 1 && isBolt(b)) { drawBolt(b); return true; } // Tithe bolts
  if (b.from === 1 && isOrb(b)) { drawOrb(b); return true; } // Lyre orbs
  if (b.from === 1) { ctx.strokeStyle = 'rgba(200,255,58,.45)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(b.x - b.vx * 0.04, b.y - b.vy * 0.04); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.fillStyle = b.color; ctx.strokeStyle = 'rgba(20,30,0,.8)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, TAU); ctx.fill(); ctx.stroke(); return true; } // acid: green with a trail
  if (b.blast) { if (V25.on && pl25Hook(pl25Round, b)) return true; const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.9; ctx.drawImage(lightSprite('255,170,70'), b.x - 16, b.y - 16, 32, 32); ctx.globalAlpha = 1; ctx.globalCompositeOperation = go; ctx.fillStyle = '#fff2c0'; ctx.beginPath(); ctx.arc(b.x, b.y, 3.5, 0, TAU); ctx.fill(); return true; }
  if (b.flame) {
    if (air25On()) return true; // 2.5D: 07p-air25
    const age = 1 - b.life / b.max;
    ctx.globalAlpha = clamp(1 - age, 0, 1) * 0.8;
    ctx.fillStyle = age < 0.3 ? '#ffe08a' : age < 0.6 ? '#ff9a3a' : '#e0481a';
    ctx.beginPath(); ctx.arc(b.x, b.y, 4 + age * 14, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; return true;
  }
  if (b.pierce) {
    ctx.strokeStyle = 'rgba(120,220,255,.35)'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.03, b.y - b.vy * 0.03); ctx.stroke();
    ctx.strokeStyle = '#eaffff'; ctx.lineWidth = 3; ctx.stroke(); return true;
  }
  return false;
}
function drawSoldierLayer(p, vis) {
  if (!p.dead && !(G.shuttle && G.shuttle.state === 'leave')) v25Put(drawPlayer, p);
  else if (p.dead && p.deadX != null) { if (V25.on) V25Q.add(v25Key(p.deadY, 0), drawDeadSoldier, p); else drawDeadSoldier(p); }
  if (G.arcade) Arcade.draw();
  drawEmplace(vis, true); // the manned gun, over the gunner (05c)
}
function draw(dt) {
  reliefBudget = AQ.glassOff ? 12000 : 36000;
  const w = G.world, p = G.player;
  if (!w) return;
  if (GPU) GLX.begin();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#111'; ctx.fillRect(0, 0, VW, VH);
  const sh = G.shake * SAVE.acc.shake;
  const so = shakeOffset(sh), sx = so[0] + G.kick.x * SAVE.acc.kick, sy = so[1] + G.kick.y * SAVE.acc.kick; // smooth shake + recoil/blast kick
  { const kd = Math.exp(-dt * 14); G.kick.x *= kd; G.kick.y *= kd; G.bloom = Math.max(0, G.bloom - dt * 25); }
  atmTick(dt, sx, sy); // 08c-atmos: wind drift for the cloud, fog and particle layers, and this frame's sky light
  const cx = G.cam.x, cy = G.cam.y;
  const hw = VW / 2 / SCALE, hh = VH / 2 / SCALE;
  const viewX = cx - sx / SCALE;
  viewLeft = viewX - hw - 24; viewRight = viewX + hw + 24;
  { const vh = v25ViewY(hh), vy = cy - (sy / SCALE + camZ() * V25.KZ) / V25.KY; // 2.5D: the view covers more ground vertically; leave room below for tall things
    gndTop = vy - vh; gndBottom = vy + vh; viewTop = vy - vh - 24; viewBottom = vy + vh + 24 + (V25.on ? V25.TALL * V25.KZ / V25.KY : 0); }
  const vis = inView, g25 = g25Begin(sx, sy) && g25On(); // 2.5D light and effects (08h); g25 = they draw the flat versions skipped below
  ctx.save();
  worldMul(ctx, sx, sy); // 01b-view25d: the old top-down transform, or the tilted 2.5D one

  // ground layer: texture, haze, craters, lava cracks, bones, acid, maws, hive creep
  drawGround(w, vis, viewX - hw, gndTop, viewX + hw, gndBottom);
  if (w.h25) drawH25(viewX - hw, gndTop, viewX + hw, gndBottom); // 2.5D heights without terrain art: hill shading (04j)
  for (const pr of w.props) if (vis(pr.x, pr.y, 60)) v25Put(drawProp, pr);
  if (w.dress25) pl25Dress(w, vis); // 2.5D: debris (07p-field25)
  // Use actual bounds plus a stroke margin so a nearby offscreen edge doesn't
  // submit dashes for the entire perimeter. Account for camera shake as above.
  drawOutside(w, viewX - hw - 4, gndTop - 4, viewX + hw + 4, gndBottom + 4);
  // decals
  for (const d of DECALS) {
    if (!d.on || !vis(d.x, d.y, d.r)) continue;
    if (d.kind === 4) { drawCrater(d); continue; }
    if (d.kind === 3) { if (!V25.on) drawCorpse(d); continue; } // 2.5D: after the blood, below
    if (d.kind === 6) { if (V25.on && pl25Hook(pl25Mag, d)) continue; ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot); ctx.fillStyle = d.color; ctx.fillRect(-3.5, -1.8, 7, 3.6); ctx.restore(); continue; } // dropped magazine
    if (d.kind === 2) { ctx.globalAlpha = 0.85; ctx.drawImage(ART.hazeDark, d.x - d.r * 1.5, d.y - d.r * 1.5, d.r * 3, d.r * 3); ctx.globalAlpha = 1; continue; } // soft scorch
    if (d.kind === 1 && ctx.gl) { const R = d.r * SPLAT_K; ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot); ctx.drawImage(splatSprite(d.color), -R, -R, R * 2, R * 2); ctx.restore(); continue; }
    ctx.fillStyle = d.color;
    ctx.beginPath();
    if (d.kind === 1) { // splat
      for (let k = 0; k < 5; k++) { const a = d.rot + k * 1.3; ctx.moveTo(d.x + Math.cos(a) * d.r * 0.5, d.y + Math.sin(a) * d.r * 0.5); ctx.arc(d.x + Math.cos(a) * d.r * 0.5, d.y + Math.sin(a) * d.r * 0.5, d.r * (0.25 + (k % 3) * 0.12), 0, TAU); }
      ctx.arc(d.x, d.y, d.r * 0.55, 0, TAU);
    } else ctx.arc(d.x, d.y, d.r, 0, TAU);
    ctx.fill();
  }

  if (g25) g25Ground(); // burnt marks, spatter and shadows of what is in the air
  if (V25.on) drawCorpses25(vis);
  // uplinks and the extraction pad
  for (const t of w.terminals) {
    if (!vis(t.x, t.y, t.r + 30)) continue;
    const col = t.done ? '80,220,140' : '79,195,255';
    ctx.strokeStyle = 'rgba(' + col + ',' + (t.inside ? 0.6 : 0.3) + ')'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -G.t * 20;
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    if (t.progress > 0 && !t.done) { ctx.strokeStyle = 'rgb(' + col + ')'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(t.x, t.y, t.r + 8, -Math.PI / 2, -Math.PI / 2 + t.progress * TAU); ctx.stroke(); }
    v25Put(drawTerminal, t);
  }
  if (vis(w.extract.x, w.extract.y, 160)) drawExtractPad(w.extract, G.phase === 'exfil');
  // nests
  for (const n of w.nests) if (vis(n.x, n.y, 200)) drawNest(n);
  drawAreaUnder(vis);
  if (typeof drawTerrainUnder === 'function') drawTerrainUnder(vis); // ripples, geyser vents and mist (06e)
  drawBile(vis);
  drawBreaches(vis);
  drawMachWorld(vis); // Tithe drop zones and rocket target rings
  drawCodaWorld(vis); // Coda rifts and blink marks
  drawSamples(w, vis);
  drawObjectives(vis);
  if (w.tower && vis(w.tower.x, w.tower.y, 100)) v25Put(drawTower, w.tower);

  // landed pods stay planted
  for (const pr of POD_PROPS) if (pr.on && vis(pr.x, pr.y, 30)) v25Put(drawPodProp, pr);
  // pods
  for (const pod of G.pods) {
    if (!vis(pod.x, pod.y, 40) && pod.landed) continue;
    if (!pod.landed) { podDanger(pod.x, pod.y, 1); if (!g25 && !(V25.on && pl25Hook(pl25Fall, pod))) drawPod(pod.x, pod.y, pod.fall / 1.0, pod.kind === 'supply' ? '255,210,80' : pod.kind === 'sentry' || pod.kind === 'mortar' || pod.kind === 'rsentry' || pod.kind === 'shield' || EMP_DEF[pod.kind] || TOWER_DEF[pod.kind] ? '120,255,110' : '90,190,255'); continue; }
    if (V25.on && pl25Hook(pl25Pickup, pod)) continue;
    if (pod.kind === 'weapon') {
      if (!paintPickup(pod)) {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(pod.x - 14, pod.y - 4, 32, 14);
      ctx.save(); ctx.translate(pod.x, pod.y); ctx.rotate(-0.3);
      ctx.fillStyle = '#2e3640'; ctx.fillRect(-16, -5, 32, 10);
      ctx.fillStyle = pod.weap.id === 'rocket' || pod.weap.id === 'tube' ? '#7a8a5a' : '#5a6878'; ctx.fillRect(-12, -3, 26, 6);
      ctx.restore(); }
      ctx.strokeStyle = 'rgba(79,195,255,' + (0.5 + 0.4 * Math.sin(G.t * 5)) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(pod.x, pod.y, 24, 0, TAU); ctx.stroke();
      if (pod.weap.def.w2) drawW2Pod(pod);
      ctx.fillStyle = '#bfe8ff'; ctx.font = 'bold 11px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center';
      if (!pod.recovery) ctx.fillText((pod.weap.def.w2 ? w2PodTxt(pod.weap, pod) : pod.weap.def.short + ' ' + (pod.weap.ammo + pod.weap.mags * pod.weap.def.mag)) + (pod.near && p.weapons[1] ? ' ' + usePrompt() : ''), pod.x, pod.y - 30);
    } else if (pod.kind === 'pack') { // a backpack waiting to be picked up
      if (!(pod.pack.def.drop && pod.pack.def.drop(pod)) && !paintPickup(pod)) {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(pod.x - 8, pod.y - 6, 20, 18);
      ctx.fillStyle = '#3a5a7a'; ctx.fillRect(pod.x - 10, pod.y - 9, 20, 18); ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 1; ctx.strokeRect(pod.x - 10, pod.y - 9, 20, 18);
      ctx.fillStyle = '#9fe8ff'; ctx.fillRect(pod.x - 4, pod.y - 3, 8, 3); }
      ctx.strokeStyle = 'rgba(79,195,255,' + (0.5 + 0.4 * Math.sin(G.t * 5)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(pod.x, pod.y, 22, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#bfe8ff'; ctx.font = 'bold 11px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center';
      if (!pod.recovery) ctx.fillText(pod.pack.def.short + (pod.near && p.pack ? ' ' + usePrompt() : ''), pod.x, pod.y - 28);
    } else if (pod.kind === 'supply') {
      if (!paintPickup(pod)) {
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(pod.x - 14, pod.y - 10, 32, 28);
      ctx.fillStyle = pod.used ? '#3a4a3c' : '#4c6a4e'; ctx.fillRect(pod.x - 16, pod.y - 14, 32, 28);
      ctx.fillStyle = pod.used ? '#4a5a4c' : '#7dff8a'; ctx.fillRect(pod.x - 3, pod.y - 10, 6, 20); ctx.fillRect(pod.x - 10, pod.y - 3, 20, 6); }
    }
  }
  // sentries
  for (const t of G.turrets) if (vis(t.x, t.y, 30)) v25Put(drawTurret, t);
  drawColoGround(vis); // 04i: worm mounds, holes and shadows, the factory's shadow
  drawWalkers(vis); // parked walkers (the piloted one draws in drawPlayer)
  drawRovers(vis); // parked rovers (05c-rover)
  drawW2Ground(vis); // spent Gavel tubes
  drawEmplace(vis, false); // walls and unmanned guns (05c)
  gearRun('ground', vis); // gear packs (02c)
  drawArsGround(vis); // Stormrod pylons (05d)
  // beacons
  for (const b of G.beacons) drawBeacon(b);
  for (const z of G.zones) drawFootprint(z.c, z.x, z.y, z.ang, Math.min(1, z.life / z.max * 2));
  // grenades
  for (const n of G.nades) {
    if (n.hole) continue; // dropped into a bug hole
    if (THROWABLES[n.k || 'frag'].draw && THROWABLES[n.k].draw(n)) continue; // gear packs (02c): own art, both views
    if (V25.on && pl25Hook(pl25Nade, n)) continue;
    if (!paintNade(n)) {
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(n.x, n.y, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = n.fuse < 0.5 && Math.sin(G.t * 40) > 0 ? '#ff4' : THROWABLES[n.k || 'frag'].col; ctx.beginPath(); ctx.arc(n.x, n.y - (n.h || 0), 5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(230,230,210,.5)'; ctx.fillRect(n.x - 1.5, n.y - (n.h || 0) - 6, 3, 2.5); } // cap
  }

  // Large crowds can submit over a thousand transformed leg segments before
  // Auto has accumulated enough frames to respond. Reserve full leg animation
  // for the inner ring and use the existing cached gait beyond it. Count only
  // visible bodies. Enter and leave at different counts to avoid flicker.
  if (AQ.auto && G.aliens.length >= 24) {
    let bodies = 0;
    for (const a of G.aliens) {
      if (!a.d.mach && !a.d.coda && !a.d.fly && vis(a.x,a.y,a.r*3) && ++bodies >= 34) break;
    }
    AQ.crowd = bodies >= (AQ.crowd ? 24 : 34);
  } else AQ.crowd = false;
  // aliens
  if (P25.on) for (const a of G.aliens) if (vis(a.x, a.y, a.r * 4)) sw25Hook(sw25Shade, a, groundZ(a.x, a.y)); // 2.5D: every ground shadow lies under every body
  for (const a of G.aliens) if (vis(a.x, a.y, a.r * 3)) { if (a.type === 'flyer') drawFlyerShadow(a); else v25Put(V25.on && ti25Pick(a) || (a.air ? drawAir25 : drawAlien), a); } // Descants: shadow now, body after the soldier; 2.5D: depth-sorted with the soldier
  if (V25.on) { // 2.5D: rocks and the soldier sort with everything queued above, far to near; smoke, shells and air effects go on top
    for (const r of w.rocks) if (vis(r.x, r.y, r.r + 30)) v25Put(drawRock, r);
    t25Queue(vis); // burnt trees (07o-scenery25)
    drawSoldierLayer(p, vis);
    ti25Queue(vis); // Collectors, their wrecks and Levy rockets (07s-tithe25)
    pl25Hook(pl25Air); // the Heron and the jets (07p-pods25)
    v25Flush();
  }
  drawAreaOver(vis);
  if (typeof drawHazardOver === 'function') drawHazardOver(vis); // fire whirls, geyser bursts (06e)
  drawLobs(vis);
  drawSmokes(vis);
  // player
  if (!V25.on) drawSoldierLayer(p, vis);
  for (const a of G.aliens) if (a.type === 'flyer' && vis(a.x, a.y, a.r * 3)) drawFlyer(a); // flyers sit above the ground layer
  if (G.range) drawRange(G.range);
  drawW2Fx(); // charge ring, charge bolts, heat beam
  drawMachAir(vis); // Tithe aim lasers, rockets, dropships
  drawCodaAir(vis); // Requiem beams
  gearRun('air', vis);
  drawArsAir(vis); // Kestrel exhaust, Orbital Lance (05d)
  drawOutAir(vis); // 06e: mortar shells, flak

  // arc thrower bolts: jagged, flickering lines
  const gunZ = V25.on ? v25Lift(groundZ(p.x, p.y) + V25.AIM_Z) : 0; // 2.5D: bolts and tracers fly at gun height
  if (G.arcs.length && !air25On()) { // 2.5D: 07p-air25
    if (gunZ) ctx.translate(0, gunZ);
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const ar of G.arcs) {
      for (let pass = 0; pass < 2; pass++) {
        ctx.strokeStyle = pass ? 'rgba(235,250,255,' + (ar.t / 0.14) + ')' : 'rgba(110,200,255,' + (0.6 * ar.t / 0.14) + ')'; ctx.lineWidth = pass ? 1.6 : 5;
        ctx.beginPath(); ctx.moveTo(ar.pts[0], ar.pts[1]);
        for (let i = 2; i < ar.pts.length; i += 2) {
          const x0 = ar.pts[i - 2], y0 = ar.pts[i - 1], x1 = ar.pts[i], y1 = ar.pts[i + 1], nx = -(y1 - y0), ny = x1 - x0, l = Math.hypot(nx, ny) || 1;
          for (let k = 1; k < 5; k++) { const f = k / 5, j = (Math.random() - 0.5) * 22; ctx.lineTo(x0 + (x1 - x0) * f + nx / l * j, y0 + (y1 - y0) * f + ny / l * j); }
          ctx.lineTo(x1, y1);
        }
        ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'butt';
    if (gunZ) ctx.translate(0, -gunZ);
  }
  // bullets
  ctx.lineCap = 'round';
  for (const b of BULLETS) {
    if (!b.on || !vis(b.x, b.y, 20)) continue;
    if (b.g && b.g.draw) { const gz = v25Shot(b); ctx.save(); ctx.translate(0, gz || 0); b.g.draw(b); ctx.restore(); continue; } // gear packs (02c)
    if (g25 && g25Tracer(b)) continue; // tracers with height (08g)
    const lz = v25Shot(b); if (lz) ctx.translate(0, lz);
    if (!drawShot(b)) TRACE.push(b);
    if (lz) ctx.translate(0, -lz);
  }
  if (TRACE.length) { // tracers: a warm glow streak, a coloured body and a white-hot head, all additive
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,170,70,.28)'; ctx.lineWidth = 5; ctx.beginPath();
    for (const b of TRACE) { const fl = Math.min(1, (b.max - b.life) * 40); ctx.moveTo(b.x, b.y + v25Shot(b)); ctx.lineTo(b.x - b.vx * 0.04 * fl, b.y + v25Shot(b) - b.vy * 0.04 * fl); }
    ctx.stroke();
    ctx.lineWidth = 2;
    for (let i = 0; i < TRACE.length; i++) {
      const b = TRACE[i], fl = Math.min(1, (b.max - b.life) * 40);
      if (!i || TRACE[i - 1].color !== b.color) {
        ctx.strokeStyle = b.color;
        ctx.beginPath();
      }
      ctx.moveTo(b.x, b.y + v25Shot(b));
      ctx.lineTo(b.x - b.vx * 0.026 * fl, b.y + v25Shot(b) - b.vy * 0.026 * fl);
      if (i + 1 === TRACE.length || TRACE[i + 1].color !== b.color) ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,255,240,.95)'; ctx.lineWidth = 1.3; ctx.beginPath();
    for (const b of TRACE) { ctx.moveTo(b.x, b.y + v25Shot(b)); ctx.lineTo(b.x - b.vx * 0.009, b.y + v25Shot(b) - b.vy * 0.009); }
    ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; TRACE.length = 0;
  }
  ctx.lineCap = 'butt';
  // incoming ordnance: shadow grows, a hot streak drops in
  if (is25d()) fallStrikes(vis); // 09b-falls: down the view axis
  else for (const s of G.strikes) {
    if (s.meteor || s.t > 0.3 || s.t <= 0 || !vis(s.x, s.y, 200)) continue;
    const k = s.t / 0.3, h = k * 380;
    ctx.fillStyle = 'rgba(0,0,0,' + (0.35 * (1 - k)) + ')'; ctx.beginPath(); ctx.ellipse(s.x, s.y, 4 + s.r * 0.3 * (1 - k), 3 + s.r * 0.2 * (1 - k), 0, 0, TAU); ctx.fill();
    const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,170,80,.55)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(s.x + h * 0.25 + 18, s.y - h - 70); ctx.lineTo(s.x + h * 0.25, s.y - h); ctx.stroke();
    ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(s.x + h * 0.25 + 8, s.y - h - 30); ctx.lineTo(s.x + h * 0.25, s.y - h); ctx.stroke();
    ctx.globalCompositeOperation = go; ctx.lineCap = 'butt';
  }
  // strike warnings
  for (const s of G.strikes) {
    if (!s.warn) continue;
    const f = clamp(1 - s.t / 1.2, 0, 1);
    ctx.strokeStyle = 'rgba(255,60,40,' + (0.3 + f * 0.6) + ')'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r * (1.4 - f * 0.4), 0, TAU); ctx.stroke();
    if (s.meteor && s.t < 0.9 && is25d()) { if (!g25) fallMeteor(s); } // 09b-falls
    else if (s.meteor && s.t < 0.9) { // a burning rock streaks in from the upper left
      const k = s.t / 0.9, hx = s.x - 260 * k, hy = s.y - 420 * k;
      ctx.strokeStyle = 'rgba(255,150,60,.55)'; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(hx - 70, hy - 110); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.fillStyle = '#ffe0a0'; ctx.beginPath(); ctx.arc(hx, hy, 7, 0, TAU); ctx.fill(); ctx.lineCap = 'butt';
    }
  }
  const hi = fxOn();
  drawParticles(vis, false); if (fx2On()) fx2Draw(vis, false); // smoke, dust, debris, ichor (and on low everything) (08-fx)
  if (!hi) drawBooms(vis);
  // rocks (entities can't overlap them)
  if (!V25.on) for (const r of w.rocks) if (vis(r.x, r.y, r.r + 30)) drawRock(r);
  drawColoAir(vis); // 04i: the surfaced worm, the walking factory, the conductor (tall: over the rocks)
  // jets
  for (const j of G.jets) {
    const f = j.t / j.max, dist = -1400 + f * 2800;
    const x = j.x + Math.cos(j.ang) * dist, y = j.y + Math.sin(j.ang) * dist;
    if (V25.on) { if (!pl25Hook(pl25AirDone, 'ship-jet')) fallJet(j, vis); continue; } // queued by pl25Air (07p-pods25), else 09b-falls
    if (!vis(x, y, 320) || paintJet(j, x, y)) continue; // painted (07j)
    ctx.save(); ctx.translate(x + 60, y + 90); ctx.rotate(j.ang);
    ctx.fillStyle = 'rgba(0,0,0,.25)'; jetShape(); ctx.restore();
    ctx.save(); ctx.translate(x, y); ctx.rotate(j.ang);
    ctx.fillStyle = '#c8d0d8'; jetShape(); ctx.restore();
  }
  // shuttle
  if (G.shuttle) drawHeron(G.shuttle);
  ctx.restore();

  // lighting, bloom and atmosphere (graphics: high); fire, flashes and sparks go on after the light map so dusk never dims them
  if (hi) { updateLighting(w, sx, sy, vis, dt); compositeLighting();
    ctx.save(); worldMul(ctx, sx, sy); drawParticles(vis, true); drawBooms(vis); if (fx2On()) fx2Draw(vis, true); ctx.restore();
    if (g25) g25Over();
    if (FX.weather) drawAtmosphere(sx, sy, dt);
    fxChroma(dt); }
  else {
    for (const l of LIGHTS) if (l.life > 0) l.life -= dt;
    G.ca = 0;
    if (FX.weather) drawAtmosphere(sx, sy, dt);
  }
  drawEnvOverlay(dt, hi); // night (low gfx), fog, snow, storms, flares (08b-daynight)
  if (typeof drawHazardScreen === 'function') drawHazardScreen(dt, hi); // acid rain streaks and warning banner (06e)
  if (G.flash > 0) { ctx.fillStyle = 'rgba(255,238,215,' + Math.min(0.9, G.flash) * SAVE.acc.flash + ')'; ctx.fillRect(0, 0, VW, VH); G.flash = Math.max(0, G.flash - dt * 2.2); }

  // screen space overlays
  if (G.oob) { ctx.globalAlpha = 0.25 + 0.2 * Math.sin(G.t * 8); ctx.fillStyle = hurtVig; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1; } // leaving the mission area
  for (const k in G.stat) { // standing in fire, gas or bile, or just stimmed: a coloured wash on the screen edge
    const v = G.stat[k]; if (v <= 0) continue; G.stat[k] = Math.max(0, v - dt);
    ctx.globalAlpha = Math.min(k === 'stim' ? 0.35 : k === 'fire' ? 0.6 : 0.45, v * (k === 'fire' ? 1.1 : 0.9)) * (k === 'fire' ? 0.8 + 0.2 * Math.sin(G.t * 20) : 1); ctx.fillStyle = statVig[k]; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1;
  }
  if (p.hurtT > 0) { ctx.globalAlpha = Math.min(0.55, p.hurtT * 1.6); ctx.fillStyle = hurtVig; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1; }
  if (hi) postProcess(dt); // includes the biome-tinted vignette
  else { ctx.fillStyle = vignette; ctx.fillRect(0, 0, VW, VH); }
  if (G.state === 'play') COMBAT.overlay(sx, sy);
  drawHitMarkers(dt, sx, sy); // reapply shake and kick so the direction aligns with the soldier
  drawIntro(dt);
  G.hitMark.t = Math.max(0, G.hitMark.t - dt);
  if (G.state === 'play') {
    if (p.dead) COMBAT.recap(p);
    else { drawThreatGlints(); drawStealth(); drawTelegraphs(); drawBugAlerts(); drawStealthMarkers(); drawPings(); drawLockOn(); gearRun('screen', p); drawMarkers(); drawCrosshair(); }
    if (keys.Tab) drawTacticalMap();
  }
  if (GPU) GLX.present();
}

function jetShape() { // the strike jet; the lit pass (fillStyle #c8d0d8) also gets shading, canopy, panel lines, nav lights and engine glow
  const lit = ctx.fillStyle === '#c8d0d8';
  ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(-10, -36); ctx.lineTo(-20, -36); ctx.lineTo(-8, -6); ctx.lineTo(-30, -6); ctx.lineTo(-38, -16); ctx.lineTo(-44, -16);
  ctx.lineTo(-40, 0); ctx.lineTo(-44, 16); ctx.lineTo(-38, 16); ctx.lineTo(-30, 6); ctx.lineTo(-8, 6); ctx.lineTo(-20, 36); ctx.lineTo(-10, 36); ctx.closePath(); ctx.fill();
  if (!lit) return;
  const g = ctx.createLinearGradient(0, -36, 0, 36); g.addColorStop(0, '#eef2f6'); g.addColorStop(0.45, '#aeb8c2'); g.addColorStop(1, '#5e6872');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = 'rgba(20,26,34,.8)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#7c8894'; ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(-40, -4); ctx.lineTo(-40, 4); ctx.closePath(); ctx.fill(); // spine
  ctx.strokeStyle = 'rgba(40,50,60,.45)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-4, -10); ctx.lineTo(-14, -30); ctx.moveTo(-4, 10); ctx.lineTo(-14, 30); ctx.moveTo(-30, -6); ctx.lineTo(-36, -13); ctx.moveTo(-30, 6); ctx.lineTo(-36, 13); ctx.stroke();
  ctx.fillStyle = '#1a2a3c'; ctx.beginPath(); ctx.ellipse(18, 0, 9, 3.4, 0, 0, TAU); ctx.fill(); // canopy
  ctx.fillStyle = 'rgba(200,235,255,.75)'; ctx.beginPath(); ctx.ellipse(20, -1.2, 4, 1.1, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#f2c230'; ctx.fillRect(-2, -24, 6, 2); ctx.fillRect(-2, 22, 6, 2); // wing chevrons
  ctx.fillStyle = Math.sin(G.t * 12) > 0 ? '#ff4a3a' : '#5a1a14'; ctx.beginPath(); ctx.arc(-15, -35, 1.8, 0, TAU); ctx.fill();
  ctx.fillStyle = Math.sin(G.t * 12) > 0 ? '#5aff7a' : '#1a5a24'; ctx.beginPath(); ctx.arc(-15, 35, 1.8, 0, TAU); ctx.fill();
  const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; // afterburner
  const eg = ctx.createLinearGradient(-40, 0, -70, 0); eg.addColorStop(0, 'rgba(255,240,200,.95)'); eg.addColorStop(0.3, 'rgba(255,150,60,.6)'); eg.addColorStop(1, 'rgba(255,80,20,0)');
  ctx.fillStyle = eg; ctx.beginPath(); ctx.moveTo(-40, -3.5); ctx.lineTo(-66 - Math.random() * 8, 0); ctx.lineTo(-40, 3.5); ctx.closePath(); ctx.fill();
  ctx.globalCompositeOperation = go;
}
function drawShuttle() {
  const s = G.shuttle, e = G.world.extract;
  let h = 0;
  if (s.state === 'land') h = (1 - Math.min(1, s.t / 3)) * 600;
  if (s.state === 'leave') h = s.t * s.t * 200;
  const x = e.x, y = e.y - h;
  ctx.fillStyle = 'rgba(0,0,0,' + clamp(0.4 - h / 1500, 0.05, 0.4) + ')';
  ctx.beginPath(); ctx.ellipse(e.x + h * 0.15, e.y + 10 + h * 0.2, 70, 44, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#5e6a76'; ctx.beginPath(); ctx.ellipse(0, 0, 62, 34, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#8894a0'; ctx.beginPath(); ctx.ellipse(0, -6, 48, 22, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2a3440'; ctx.fillRect(28, -12, 18, 14);
  ctx.fillStyle = '#ffd23c'; ctx.fillRect(-60, -3, 10, 6); ctx.fillRect(50, -3, 10, 6);
  if (s.state !== 'wait' || Math.sin(G.t * 8) > 0) { ctx.fillStyle = 'rgba(120,200,255,.8)'; ctx.beginPath(); ctx.arc(-64, 18, 6, 0, TAU); ctx.arc(64, 18, 6, 0, TAU); ctx.fill(); }
  ctx.restore();
  if (s.state === 'wait' && s.board > 0) bar(e.x, e.y - 60, 80, s.board / 2, '#7dff8a');
}

function bar(x, y, w, f, col) {
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
  ctx.fillStyle = col; ctx.fillRect(x - w / 2, y, w * clamp(f, 0, 1), 4);
}

/* a stratagem's real danger area (strikeShape): a circle or a lane across the throw. Red and pulsing when you stand in it. */
function drawFootprint(c, x, y, ang, alpha, dashed) {
  const podClose = c.kind === 'pod' && podDanger(x, y, alpha);
  const sh = strikeShape(c); if (!sh) return podClose;
  const p = G.player, hostile = c.cat === 'strike' || c.kind === 'mines' || c.kind === 'nuke' || c.cat === 'bonus';
  const danger = hostile && c.kind !== 'stun' && !c.safe && !p.dead && inShape(sh, x, y, ang, p.x, p.y, p.r);
  const rgb = danger ? '255,60,40' : catRgb(c), pulse = 0.75 + 0.25 * Math.sin(G.t * (danger ? 14 : 8));
  ctx.save(); ctx.translate(x, y);
  if (sh.along) { ctx.rotate(ang); ctx.translate(sh.fwd, 0); } // a lane along the throw (05d Creeping Barrage)
  else if (!sh.r) ctx.rotate(ang + Math.PI / 2);
  ctx.beginPath();
  if (sh.r) ctx.arc(0, 0, sh.r, 0, TAU); else ctx.rect(-sh.len / 2, -sh.half, sh.len, sh.half * 2);
  ctx.fillStyle = 'rgba(' + rgb + ',' + (danger ? 0.14 : 0.09) * alpha + ')'; ctx.fill();
  if (dashed) ctx.setLineDash([10, 8]);
  ctx.strokeStyle = 'rgba(' + rgb + ',' + (danger ? 0.8 : 0.55) * pulse * alpha + ')'; ctx.lineWidth = 2.5 / Math.max(0.6, G.zoom || 1); ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
  return danger || podClose;
}

function drawDeadSoldier(p) { // the fallen soldier lies where they died until the pod comes
  if (V25.on && pl25Hook(pl25Dead, p)) return; // 2.5D (07p-soldier25)
  if (typeof paintDeadSoldier === 'function' && paintDeadSoldier(p)) return;
  const k = Math.min(1, (G.t - p.deadT) / 0.25), ra = p.deadAng, lx = LIGHT_X * Math.cos(ra) + LIGHT_Y * Math.sin(ra), ly = LIGHT_Y * Math.cos(ra) - LIGHT_X * Math.sin(ra);
  ctx.save(); ctx.translate(p.deadX, p.deadY); ctx.rotate(ra); ctx.scale(1.38 * (1 + 0.15 * k), 1.38 * (1 - 0.15 * k));
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(3, 4, 17, 13, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#141820'; ctx.beginPath(); ctx.moveTo(-5, -11); ctx.quadraticCurveTo(-16, -15, -24, -12); ctx.lineTo(-26, 3); ctx.quadraticCurveTo(-22, 14, -5, 11); ctx.closePath(); ctx.fill(); // cape laid flat, rumpled
  ctx.strokeStyle = '#8a7020'; ctx.lineWidth = 1; ctx.stroke(); ctx.strokeStyle = 'rgba(197,214,226,.25)'; ctx.beginPath(); ctx.moveTo(-8, -4); ctx.lineTo(-22, -6); ctx.moveTo(-8, 4); ctx.lineTo(-21, 7); ctx.stroke();
  ctx.strokeStyle = '#8e8770'; ctx.lineWidth = 3.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(2, 9); ctx.quadraticCurveTo(9, 16, 15, 14); ctx.stroke(); // flung arm
  ctx.fillStyle = '#16191e'; ctx.save(); ctx.translate(14, -12); ctx.rotate(0.7); ctx.fillRect(0, -2, 22, 4); ctx.restore(); // dropped rifle
  ctx.fillStyle = '#9a9378'; ctx.beginPath(); ctx.ellipse(0, 0, 10, 12.5, 0, 0, TAU); ctx.fill(); soldierLit(0, 0, 10, 12.5, lx, ly, 0.5); ctx.strokeStyle = 'rgba(197,214,226,.25)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = '#1c1e22'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-7, -9); ctx.lineTo(6, 8); ctx.moveTo(-7, 9); ctx.lineTo(6, -8); ctx.stroke();
  ctx.fillStyle = '#a49d82'; ctx.beginPath(); ctx.arc(2, 0, 7, 0, TAU); ctx.fill(); soldierLit(2, 0, 7, 7, lx, ly, 0.6); ctx.strokeStyle = 'rgba(197,214,226,.25)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#333'; ctx.fillRect(5, -4, 2.4, 8);
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(5.4, -3); ctx.lineTo(6.6, 1); ctx.moveTo(6.2, -1); ctx.lineTo(5.4, 3); ctx.stroke(); // cracked visor
  ctx.restore();
}
/* soft key light over the current path: bright on the side facing the light, shaded on the far side (k = strength) */
function soldierLit(cx, cy, rx, ry, lx, ly, k) {
  const r = Math.max(rx, ry), g = ctx.createRadialGradient(cx + lx * rx * 0.55, cy + ly * ry * 0.55, 0, cx + lx * rx * 0.2, cy + ly * ry * 0.2, r * 1.45);
  g.addColorStop(0, 'rgba(255,250,232,' + k * 0.4 + ')'); g.addColorStop(0.3, 'rgba(255,250,232,0)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(30,22,10,' + Math.min(0.75, k * 1.1) + ')');
  ctx.fillStyle = g; ctx.fill();
}
/* smoke grenade clouds: overlapping soft grey puffs that churn slowly; drawn over the bugs, under the soldier */
function drawSmokes(vis) {
  if (air25On()) return; // 2.5D: 07p-air25
  for (const s of G.smokes) {
    if (!vis(s.x, s.y, s.R + 40)) continue;
    const fade = Math.min(1, s.life / 2) * Math.min(1, (s.max - s.life) / 0.3);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * TAU + G.t * 0.15 * (i % 2 ? 1 : -1), d = i ? s.r * 0.45 : 0, x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d - (i ? 0 : 6), r = s.r * (i ? 0.6 : 0.8) + Math.sin(G.t * 0.8 + i) * 4;
      if (r < 2) continue;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(178,182,186,' + 0.6 * fade + ')'); g.addColorStop(0.6, 'rgba(150,155,160,' + 0.42 * fade + ')'); g.addColorStop(1, 'rgba(140,145,150,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
  }
}
/* cape spring: the hem lags behind the body's turn and swings away from the way you move. Returns { o: bend (rad, in the
   soldier's frame), str: stretch 0..1 }. Pure per-frame state on the player, advanced by the real frame time. */
function soldierCape(p, ra, sp) {
  const dt = clamp(G.t - (p.capeT == null ? G.t : p.capeT), 0, 0.05); p.capeT = G.t;
  if (p.capeO == null) { p.capeO = 0; p.capeV = 0; p.capeA = ra; }
  let tgt = 0; const mv = Math.hypot(p.vx, p.vy);
  if (mv > 20) { const back = Math.atan2(-p.vy, -p.vx), d = Math.atan2(Math.sin(back - (ra + Math.PI)), Math.cos(back - (ra + Math.PI))); tgt = clamp(d, -1.1, 1.1) * Math.min(1, mv / 160); }
  const turn = Math.atan2(Math.sin(ra - p.capeA), Math.cos(ra - p.capeA)); p.capeA = ra; // turning flicks the hem the other way
  p.capeV += (-turn * 22) + ((tgt - p.capeO) * 60 - p.capeV * 9) * dt; p.capeO = clamp(p.capeO + p.capeV * dt, -1.3, 1.3);
  return { o: p.capeO, str: Math.min(1, sp) };
}
function drawPlayer(p) {
  if (p.dropT > 0) { // drop pod (mission start and reinforcements: a blue beam marks the spot first)
    if (PL25.shade) return;
    if (p.reinforce && !g25On()) drawBeam(p.x, p.y, '90,170,255', 1);
    if (p.dropT < 1.1 && !g25On() && !(V25.on && pl25Hook(drawFall25, p))) drawPod(p.x, p.y, p.dropT / 1.1, p.reinforce ? '90,170,255' : '255,210,80');
    return;
  }
  if (p.mech) { drawWalker(p.mech); return; }
  if (p.car) { drawRover(p.car); return; }
  const w = curWeapon();
  if (pl25Manned(p)) { if (!PL25.shade) drawPlayerMarks(p, w); return; } // 2.5D: drawn with the gun he mans (07p-machines25)
  if (V25.on && pl25Hook(pl25Soldier, p)) { if (!PL25.shade) drawPlayerMarks(p, w); return; } // 2.5D (07p-soldier25)
  // laser sight from the muzzle to the aim point
  if (G.state !== 'wing') { const t = aimPoint(attLaser()), lz = V25.on ? v25Lift(v25Z(p) + V25.AIM_Z) : 0, mx = p.x + Math.cos(p.ang) * 30, my = p.y + lz + Math.sin(p.ang) * 30;
    t.y += lz; // 2.5D: at gun height, so the dot sits under the crosshair
    const gr = ctx.createLinearGradient(mx, my, t.x, t.y);
    gr.addColorStop(0, 'rgba(255,60,40,.35)'); gr.addColorStop(0.7, 'rgba(255,60,40,.35)'); gr.addColorStop(1, 'rgba(255,60,40,0)');
    ctx.strokeStyle = gr; ctx.lineWidth = 1 / SCALE * 1.2; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(t.x, t.y); ctx.stroke();
    ctx.fillStyle = 'rgba(255,70,50,.85)'; ctx.beginPath(); ctx.arc(t.x, t.y, 3 / SCALE * 1.2, 0, TAU); ctx.fill(); }
  const climb = p.climbT > 0 ? 0.6 + 0.4 * (1 - p.climbT / 0.4) : 1; // pops out of the pod
  const jh = G.world.h25 ? lift25(p) : p.jumpT > 0 ? Math.sin((1 - p.jumpT / p.jumpMax) * Math.PI) : 0; // jump pack arc
  const ra = p.ragT > 0 ? p.ragAng : (p.diveT > 0 || p.proneT > 0) ? p.diveA : p.ang; // ragdoll spin / dive direction
  const PS = paintSoldier(p, w, ra); // painted soldier (07f): its own baked shadow and walking legs replace the ellipses and stick legs below
  if (jh > 0 && !PS) { ctx.fillStyle = 'rgba(0,0,0,' + (0.35 - jh * 0.15) + ')'; ctx.beginPath(); ctx.ellipse(p.x + 4, p.y + 6, 17 * (1 - jh * 0.3), 13 * (1 - jh * 0.3), 0, 0, TAU); ctx.fill(); }
  ctx.save(); ctx.translate(p.x, p.y - jh * 34); ctx.scale(1.38 * climb * (1 + jh * 0.3), 1.38 * climb * (1 + jh * 0.3)); // drawn bigger than the hitbox so you can find yourself
  if (jh === 0 && !PS) {
    ctx.fillStyle = 'rgba(3,5,10,.78)';
    ctx.beginPath();
    ctx.ellipse(3, 5, 14, 11, 0.48, 0, TAU);
    ctx.fill();
  }
  if (p.inv > 0 && Math.sin(G.t * 30) > 0) ctx.globalAlpha = 0.5;
  if (PS && typeof paintSoldierUnder === 'function') paintSoldierUnder(p, PS, ra, jh); // screen-lit shadow + legs facing the way he walks
  ctx.rotate(ra);
  const lx = LIGHT_X * Math.cos(ra) + LIGHT_Y * Math.sin(ra), ly = LIGHT_Y * Math.cos(ra) - LIGHT_X * Math.sin(ra); // light in the soldier's frame
  if (p.diveT > 0) ctx.scale(1.25, 0.82); else if (p.proneT > 0) ctx.scale(1.12, 0.9);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const sp = Math.hypot(p.vx, p.vy) / 165, wk = Math.min(1, sp), st = Math.sin(p.walk * 6) * 5 * wk * (p.sprint ? 1.4 : 1); // feet come together at rest
  if (p.ragT <= 0 && p.diveT <= 0 && p.proneT <= 0) { if (p.sprint && sp > 0.5) ctx.scale(1.06, 0.96); else { const bob = 1 + Math.sin(G.t * 2) * 0.012 + Math.abs(Math.cos(p.walk * 6)) * 0.02 * wk; ctx.scale(bob, bob); } } // sprint lean / breathing and step bob
  const limp = p.inj && p.inj.leg && p.ragT <= 0 && p.diveT <= 0 && p.proneT <= 0 ? wk : 0; // hurt leg: a lurch onto the good leg each step
  if (limp) { const lp = Math.max(0, Math.sin(p.walk * 6)); ctx.translate(-lp * 1.2 * limp, lp * 1.8 * limp); ctx.rotate(lp * 0.08 * limp); }
  if (!PS) {
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(0, 0, 14, 15, 0, 0, TAU); ctx.fill(); // dark underlay: readable on snow
  // legs and boots: thighs swing from the hips, toe caps catch the light
  ctx.strokeStyle = '#2a2e26'; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(-2, -5); ctx.lineTo(-1 + st * 0.9, -7); ctx.moveTo(-2, 5); ctx.lineTo(-1 - st * (limp ? 0.4 : 0.9), 7); ctx.stroke();
  for (let s = -1; s <= 1; s += 2) { const by = s * 7, bxx = s < 0 ? -1 + st : -1 - st * (limp ? 0.45 : 1);
    ctx.fillStyle = '#16191d'; ctx.beginPath(); ctx.ellipse(bxx, by, 5.8, 3.6, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(160,170,180,.35)'; ctx.beginPath(); ctx.ellipse(bxx + 2.4, by + ly * 1.2, 2.2, 1.6, 0, 0, TAU); ctx.fill(); }
  }
  // cape: charcoal cloth on a spring that trails behind the way you move (it swings out when you strafe or turn), shaded along
  // its length with folds, a yellow border and our own chevron emblem; flutters more when moving fast
  const cp = soldierCape(p, ra, sp), fl = Math.sin(G.t * 9 + p.walk) * (1.5 + sp * 2.5 + (p.diveT > 0 ? 4 : 0)), fl2 = Math.sin(G.t * 9 + p.walk - 1.3) * (1.2 + sp * 2), len = 21 + sp * 7 + cp.str * 3;
  if (PS) paintCape(p, PS, cp); else { const bend = cp.o, cr = (x, y, f) => { const a = bend * f, c = Math.cos(a), sn = Math.sin(a), dx = x + 5; return [-5 + dx * c - y * sn, dx * sn + y * c]; }; // rotate around the shoulders, more toward the hem
    const A = cr(-5, -11, 0), B = cr(-len * 0.6, -13 + fl, 0.55), C = cr(-len, -9 + fl * 1.5, 1), D = cr(-len - 3, fl2, 1), E = cr(-len - 2, 9 - fl, 1), F = cr(-len * 0.6, 13 - fl, 0.55), H = cr(-5, 11, 0);
    const cg = ctx.createLinearGradient(-5, 0, C[0], C[1]); cg.addColorStop(0, '#3a3d44'); cg.addColorStop(0.45, '#24272d'); cg.addColorStop(1, '#101216'); ctx.fillStyle = cg;
    ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.quadraticCurveTo(B[0], B[1], C[0], C[1]); ctx.quadraticCurveTo(D[0], D[1], E[0], E[1]); ctx.quadraticCurveTo(F[0], F[1], H[0], H[1]); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f2c230'; ctx.lineWidth = 1; ctx.stroke();
    ctx.save(); ctx.clip();
    const f1 = cr(-8, -5, 0), f2 = cr(-len * 0.6, -6 + fl * 0.6, 0.55), f3 = cr(-len + 1, -5 + fl * 1.1, 1), g1 = cr(-8, 5, 0), g2 = cr(-len * 0.6, 6 - fl * 0.4, 0.55), g3 = cr(-len + 1, 5 - fl * 0.7, 1);
    ctx.strokeStyle = 'rgba(196,218,236,.28)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(f1[0], f1[1]); ctx.quadraticCurveTo(f2[0], f2[1], f3[0], f3[1]); ctx.moveTo(g1[0], g1[1]); ctx.quadraticCurveTo(g2[0], g2[1], g3[0], g3[1]); ctx.stroke(); // folds
    ctx.strokeStyle = 'rgba(200,205,220,' + (0.14 + lx * -0.06) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(f1[0] - 1, f1[1] + 1.5); ctx.quadraticCurveTo(f2[0] - 1, f2[1] + 1.5, f3[0] + 1, f3[1] + 1.5); ctx.stroke(); // fold sheen
    ctx.restore();
    const em = cr(-len * 0.55, fl * 0.4, 0.55); ctx.save(); ctx.translate(em[0], em[1]); ctx.rotate(bend * 0.55); ctx.fillStyle = '#f2c230'; // emblem: three stacked chevrons
    for (let k = 0; k < 3; k++) { const o = k * 2.6; ctx.beginPath(); ctx.moveTo(o + 2, 0); ctx.lineTo(o - 1, -3.2 + k * 0.6); ctx.lineTo(o, 0); ctx.lineTo(o - 1, 3.2 - k * 0.6); ctx.closePath(); ctx.fill(); }
    ctx.restore(); }
  if (PS) paintSoldierBody(p, PS, w, ra, jh); else {
  // backpack with a swaying antenna whip (a bigger, coloured one when a stratagem backpack is equipped)
  if (p.pack) { const pc = { jump: '#5a6470', dog: '#3a5a7a', supplypack: '#4c6a4e', shieldpack: '#2e5f86', pavise: '#5c6670' }[p.pack.id] || p.pack.def.col; ctx.fillStyle = pc; ctx.beginPath(); ctx.rect(-17, -9, 12, 18); ctx.fill(); soldierLit(-11, 0, 6, 9, lx, ly, 0.35); ctx.strokeStyle = 'rgba(196,218,236,.28)'; ctx.lineWidth = 1; ctx.strokeRect(-17, -9, 12, 18);
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-16, -3.5, 10, 1); ctx.fillRect(-16, 2.5, 10, 1);
    if (p.pack.id === 'jump') { ctx.fillStyle = '#2a2d33'; ctx.fillRect(-20, -9, 4, 6); ctx.fillRect(-20, 3, 4, 6); ctx.fillStyle = '#6a3a1c'; ctx.fillRect(-21, -8, 1.5, 4); ctx.fillRect(-21, 4, 1.5, 4);
      if (jh > 0) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; for (const yy of [-6, 6]) { const fl2 = 10 + Math.random() * 7; const g2 = ctx.createLinearGradient(-20, 0, -20 - fl2, 0); g2.addColorStop(0, 'rgba(255,230,160,.95)'); g2.addColorStop(0.4, 'rgba(255,150,60,.7)'); g2.addColorStop(1, 'rgba(255,90,30,0)'); ctx.fillStyle = g2; ctx.beginPath(); ctx.moveTo(-20, yy - 2.5); ctx.lineTo(-20 - fl2, yy); ctx.lineTo(-20, yy + 2.5); ctx.closePath(); ctx.fill(); } ctx.globalCompositeOperation = go; } }
    if (p.pack.def.draw) p.pack.def.draw(p, jh); // gear packs (05g-packs)
    if (p.pack.id === 'supplypack') { ctx.fillStyle = '#7dff8a'; ctx.fillRect(-12, -4, 2, 8); ctx.fillRect(-15, -1, 8, 2); }
    if (p.pack.id === 'shieldpack') { ctx.fillStyle = '#9fe8ff'; ctx.fillRect(-14, -2, 6, 4); ctx.fillStyle = 'rgba(160,235,255,' + (0.3 + 0.3 * Math.sin(G.t * 5)) + ')'; ctx.fillRect(-15, -3, 8, 6); } }
  { // segmented field pack: three ribbed cells, lit tops, a yellow ID tab and side pouches
    ctx.fillStyle = '#16181c'; ctx.beginPath(); ctx.roundRect(-14, -8, 10, 16, 2); ctx.fill();
    for (let k = 0; k < 3; k++) { const y0 = -7.2 + k * 4.9; ctx.fillStyle = k === 1 ? '#3a3e45' : '#30343a'; ctx.beginPath(); ctx.roundRect(-13.4, y0, 8.8, 4.2, 1.2); ctx.fill();
      ctx.fillStyle = 'rgba(220,226,235,' + (0.1 + Math.max(0, -lx) * 0.12) + ')'; ctx.fillRect(-13, y0 + 0.3, 8, 0.8); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(-13, y0 + 3.4, 8, 0.7); }
    soldierLit(-9, 0, 5, 8, lx, ly, 0.3); ctx.strokeStyle = 'rgba(196,218,236,.28)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(-14, -8, 10, 16, 2); ctx.stroke();
    ctx.fillStyle = '#1e2126'; ctx.fillRect(-12.5, -10, 6, 2.4); ctx.fillRect(-12.5, 7.6, 6, 2.4); // side pouches
  }
  ctx.fillStyle = '#f2c230'; ctx.fillRect(-12.6, -1.2, 2.4, 2.4);
  ctx.fillStyle = Math.sin(G.t * 3) > 0.6 ? '#7dff5a' : '#2a5a1a'; ctx.fillRect(-7.5, -5.5, 1.4, 1.4); // radio blink
  { const sw = Math.sin(p.walk * 4) * 3 - p.vx * 0.01; ctx.strokeStyle = '#15171a'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-12, -6); ctx.quadraticCurveTo(-18, -10 + sw, -26 + sw, -15); ctx.stroke(); }
  // weapon
  const rk = w.def.rate ? clamp((p.fireT - w.def.rate + 0.06) / 0.06, 0, 1) : 0; // recoil kick right after a shot
  const rot = p.reloadT > 0 ? -0.6 * Math.sin((1 - p.reloadT / (p.reloadMax || w.def.reload)) * Math.PI) : p.sprint && sp > 0.5 ? -0.45 : 0; // reload tilt / port arms when sprinting
  ctx.save(); ctx.translate(-rk * (1.5 + (w.def.recoil || 1) * 0.4), 0); if (rot) { ctx.translate(6, 4); ctx.rotate(rot); ctx.translate(-6, -4); }
  const side = w.def.side, bx = side ? 14 : 4; // sidearms: a short pistol held out at arm's length
  const long = side ? { revolver: 15, mpistol: 13 }[w.id] || 12 : { rocket: 30, mg: 28, rail: 34, flame: 24, gl: 22, smg: 17, dmr: 31, shotgun: 25, arc: 24 }[w.id] || w.def.long || 24, gh = side ? 4 : w.def.gh || w.id === 'rocket' || w.id === 'gl' ? 7 : w.id === 'dmr' || w.id === 'smg' ? 4 : 5;
  if (side) { ctx.fillStyle = '#22262c'; ctx.fillRect(bx, 4.5, 3.2, 5.5); if (w.id === 'mpistol') { ctx.fillStyle = '#16191e'; ctx.fillRect(bx + 0.4, 9.5, 2.4, 4); } } // grip (and the Hornet's long magazine)
  ctx.fillStyle = '#16191e'; ctx.fillRect(bx, 2.5, long, gh);
  ctx.fillStyle = '#3c424a'; ctx.fillRect(bx + 2, 3.3, long * 0.45, side ? 1.4 : 2);
  ctx.fillStyle = 'rgba(200,215,230,.35)'; ctx.fillRect(bx + 1, 2.6, long - 2, 0.7); // metal edge catching the light
  if (w.id === 'revolver') { ctx.fillStyle = '#3a3f46'; ctx.beginPath(); ctx.arc(bx + 4, 4.2, 2.7, 0, TAU); ctx.fill(); ctx.fillStyle = '#c9a14a'; ctx.fillRect(bx + 3.4, 3.6, 1.2, 1.2); }
  if (w.id === 'smg') { ctx.fillStyle = '#16191e'; ctx.fillRect(11, 6.5, 3, 5); }
  if (w.id === 'shotgun') { ctx.fillStyle = '#0e1013'; ctx.fillRect(14, 2.5, 15, 1.6); ctx.fillRect(14, 5.6, 15, 1.6); ctx.fillStyle = '#6a4a2a'; ctx.fillRect(13, 2, 5, 6); }
  if (w.id === 'dmr') { ctx.fillStyle = '#22262c'; ctx.fillRect(9, -0.8, 9, 3.2); ctx.fillStyle = '#6ff0ff'; ctx.fillRect(17.2, 0, 1, 1.6); }
  if (w.id === 'mg') { ctx.fillStyle = '#2a2e34'; ctx.beginPath(); ctx.arc(11, 9.5, 4, 0, TAU); ctx.fill(); ctx.strokeStyle = '#16191e'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(30, 5); ctx.lineTo(33, 1); ctx.moveTo(30, 5); ctx.lineTo(33, 9); ctx.stroke(); }
  if (w.id === 'gl') { ctx.fillStyle = '#3a3f46'; ctx.beginPath(); ctx.arc(12, 6, 4.2, 0, TAU); ctx.fill(); ctx.fillStyle = '#16191e'; for (let k = 0; k < 4; k++) { const a2 = k / 4 * TAU + G.t; ctx.beginPath(); ctx.arc(12 + Math.cos(a2) * 2.2, 6 + Math.sin(a2) * 2.2, 0.9, 0, TAU); ctx.fill(); } }
  if (w.id === 'arc') { ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 1.2; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(12 + k * 4, 5, 1.4, 3.6, 0, 0, TAU); ctx.stroke(); } ctx.fillStyle = 'rgba(160,235,255,' + (0.6 + 0.4 * Math.random()) + ')'; ctx.beginPath(); ctx.arc(28.5, 5, 1.8, 0, TAU); ctx.fill(); }
  if (w.id === 'rocket') { ctx.fillStyle = '#5e6c44'; ctx.fillRect(-6, 1.5, 24, 10); ctx.fillStyle = 'rgba(220,235,180,.3)'; ctx.fillRect(-6, 1.5, 24, 2); ctx.fillStyle = '#1a1d22'; ctx.fillRect(16, 2.5, 4, 8); }
  if (w.id === 'rail') { ctx.fillStyle = '#9fe8ff'; ctx.fillRect(12, 4, 22, 1.6); }
  if (w.id === 'flame') { ctx.fillStyle = '#b4502a'; ctx.beginPath(); ctx.arc(-12, 0, 6, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(28, 5, 2 + Math.random(), 0, TAU); ctx.fill(); }
  if (w.def.w2) drawW2Gun(p, w, bx, long, gh);
  if (w.def.lock) drawLockGun(p, w, bx, long, gh); // Kestrel (05d)
  if (rk > 0.2 && !w.def.flame && !w.def.arc && w.id !== 'rocket') { // muzzle flash: a hot core and three uneven tongues
    const mx = bx + long + 1, my = 2.5 + gh / 2, fk = rk * (w.def.mag <= 1 || w.id === 'shotgun' || w.id === 'rail' || w.id === 'dmr' ? 1.5 : 1), go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
    const f1 = (7 + Math.random() * 6) * fk, f2 = (3 + Math.random() * 2.5) * fk;
    ctx.fillStyle = 'rgba(255,170,60,' + 0.75 * rk + ')'; ctx.beginPath(); ctx.moveTo(mx, my - 2.2 * fk); ctx.lineTo(mx + f1, my); ctx.lineTo(mx, my + 2.2 * fk); ctx.lineTo(mx + f2 * 0.7, my + f2); ctx.lineTo(mx - 0.5, my); ctx.lineTo(mx + f2 * 0.7, my - f2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,250,215,' + rk + ')'; ctx.beginPath(); ctx.ellipse(mx + f1 * 0.25, my, f1 * 0.3, 1.5 * fk, 0, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = go;
  }
  // arms: sleeves with lit gloves
  ctx.fillStyle = '#4a4f57'; ctx.beginPath(); ctx.ellipse(10, 5.5, 4, 3, 0, 0, TAU); ctx.ellipse(4, -6, 4, 3.2, 0.6, 0, TAU); ctx.fill();
  if (side) { // both arms out to the pistol
    ctx.strokeStyle = '#4a4f57'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(4, -6); ctx.lineTo(bx + 1, 4); ctx.moveTo(10, 5.5); ctx.lineTo(bx, 6.5); ctx.stroke();
    ctx.strokeStyle = 'rgba(196,218,236,.28)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(5, -4); ctx.lineTo(bx, 5.5); ctx.stroke();
    ctx.fillStyle = '#2a2d30'; ctx.beginPath(); ctx.arc(bx + 1.5, 5.2, 2.2, 0, TAU); ctx.arc(bx + 0.5, 7.4, 2, 0, TAU); ctx.fill();
  } else {
  ctx.strokeStyle = '#4a4f57'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(4, -6); ctx.lineTo(16, 4); ctx.stroke(); ctx.strokeStyle = 'rgba(230,235,245,.16)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(4, -7.5); ctx.lineTo(16, 2.6); ctx.stroke();
  ctx.strokeStyle = 'rgba(196,218,236,.28)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(5, -4); ctx.lineTo(15, 5.5); ctx.stroke();
  ctx.fillStyle = '#2a2d30'; ctx.beginPath(); ctx.arc(16, 4.5, 2.2, 0, TAU); ctx.arc(11.5, 6.5, 2, 0, TAU); ctx.fill();
  }
  ctx.restore(); // end recoil / reload pose
  drawPavise(p); // the pavise plate on the off-hand side (05d)
  // torso: shaded bone armour, black webbing with pouches, yellow-trimmed pauldrons (sways with the stride)
  ctx.rotate(Math.sin(p.walk * 6) * 0.05 * wk);
  const AR = armour(), awt = AR.wt, trx = awt === 'light' ? 9 : awt === 'heavy' ? 11 : 10, try_ = awt === 'light' ? 11.5 : awt === 'heavy' ? 13.5 : 12.5; // armour set: slimmer or bulkier torso
  ctx.fillStyle = awt === 'heavy' ? '#30343a' : '#383c43'; ctx.beginPath(); ctx.ellipse(0, 0, trx, try_, 0, 0, TAU); ctx.fill(); soldierLit(0, 0, trx, try_, lx, ly, 0.75);
  ctx.strokeStyle = 'rgba(196,218,236,.28)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, 0, trx, try_, 0, 0, TAU); ctx.stroke();
  { const la = Math.atan2(ly, lx); ctx.strokeStyle = 'rgba(214,224,238,.38)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.ellipse(0, 0, trx - 0.5, try_ - 0.5, 0, la - 1, la + 1); ctx.stroke(); } // sun-side edge light instead of an outline
  if (awt === 'heavy') { ctx.fillStyle = '#30343a'; ctx.beginPath(); ctx.ellipse(3, 0, 5.5, 9.5, 0, -1.4, 1.4); ctx.closePath(); ctx.fill(); ctx.strokeStyle = armourTrim(AR); ctx.lineWidth = 1; ctx.stroke(); } // heavy chest plate
  ctx.strokeStyle = 'rgba(210,215,225,.22)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.ellipse(-1, 0, 7, 9.5, 0, -1.2, 1.2); ctx.stroke(); // chest plate seam
  ctx.strokeStyle = armourTrim(AR); ctx.globalAlpha = 0.85; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.ellipse(0, 0, trx - 1.2, try_ - 1.2, 0, -0.55, 0.55); ctx.stroke(); ctx.globalAlpha = 1; // yellow collar trim
  ctx.strokeStyle = '#1c1e22'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-7, -9); ctx.lineTo(6, 8); ctx.moveTo(-7, 9); ctx.lineTo(6, -8); ctx.stroke();
  ctx.fillStyle = '#1c1e22'; ctx.fillRect(-3, -12, 3, 24);
  ctx.fillStyle = '#3a3e36'; ctx.fillRect(3, -4.5, 3, 3); ctx.fillRect(3, 1.5, 3, 3); // chest pouches
  { const pw = awt === 'light' ? 3.8 : awt === 'heavy' ? 6.2 : 5.2, ph = awt === 'light' ? 2.6 : awt === 'heavy' ? 4.3 : 3.5, py = awt === 'light' ? 9.5 : awt === 'heavy' ? 11.8 : 10.5; // pauldrons sized by weight, trimmed in the set colour
    for (let s = -1; s <= 1; s += 2) {
      if (awt === 'heavy') { ctx.fillStyle = '#25282d'; ctx.beginPath(); ctx.ellipse(-4, s * (py + 0.8), pw * 0.8, ph * 0.85, -s * 0.35, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(196,218,236,.28)'; ctx.lineWidth = 1; ctx.stroke(); } // a second plate layered behind
      ctx.fillStyle = '#2c3036'; ctx.beginPath(); ctx.ellipse(1, s * py, pw, ph, -s * 0.2, 0, TAU); ctx.fill(); soldierLit(1, s * py, pw, ph, lx, ly, 0.9);
      ctx.strokeStyle = armourTrim(AR); ctx.lineWidth = awt === 'heavy' ? 1.6 : 1.2; ctx.beginPath(); ctx.ellipse(1, s * py, pw, ph, -s * 0.2, 0, TAU); ctx.stroke();
      if (awt === 'heavy') { ctx.strokeStyle = 'rgba(60,52,36,.6)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.ellipse(1, s * py, pw * 0.62, ph * 0.55, -s * 0.2, 0, TAU); ctx.stroke(); } } } // raised inner plate
  if (p.inj && (p.inj.arm || p.inj.leg)) { ctx.fillStyle = '#c42a1e'; ctx.strokeStyle = 'rgba(196,218,236,.28)'; ctx.lineWidth = 0.8; // red field dressings: on the left shoulder for an arm, the right hip for a leg
    if (p.inj.arm) { ctx.beginPath(); ctx.rect(-0.6, -14.2, 2.6, 7.4); ctx.fill(); ctx.stroke(); }
    if (p.inj.leg) { ctx.beginPath(); ctx.ellipse(-7.5, 9.5, 2.8, 2.2, 0.5, 0, TAU); ctx.fill(); ctx.stroke(); } }
  // angular helmet with a black T-visor and a glint that sweeps across it (blue glow stays in the glow map)
  ctx.fillStyle = '#33373e'; ctx.beginPath();
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + Math.PI / 6, rr = k === 0 || k === 5 ? 7.8 : 7; if (k) ctx.lineTo(1 + Math.cos(a) * rr, Math.sin(a) * rr); else ctx.moveTo(1 + Math.cos(a) * rr, Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill(); soldierLit(1, 0, 7.5, 7.5, lx, ly, 1); ctx.strokeStyle = 'rgba(196,218,236,.28)'; ctx.lineWidth = 1.5; ctx.stroke();
  { const la = Math.atan2(ly, lx); ctx.strokeStyle = 'rgba(220,230,244,.42)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(1, 0, 6.8, la - 0.9, la + 0.9); ctx.stroke(); }
  ctx.strokeStyle = armourTrim(AR); ctx.lineWidth = AR.id === DEFAULT_ARMOUR ? 0.9 : 1.6; ctx.beginPath(); ctx.moveTo(-5, 0); ctx.lineTo(3, 0); ctx.stroke(); // crest ridge (set colour)
  ctx.fillStyle = '#0b0d10'; ctx.fillRect(4.2, -4.6, 2.4, 9.2); ctx.fillRect(5.5, -1.1, 3.4, 2.2);
  ctx.fillStyle = '#6ff0ff'; ctx.fillRect(5, -3.6, 1.2, 7.2); ctx.fillRect(6, -0.6, 2.4, 1.2);
  { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(90,230,255,.35)'; ctx.beginPath(); ctx.ellipse(6, 0, 3.4, 5.6, 0, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = go; } // visor glow
  { const gt = (G.t * 0.45 + p.walk * 0.05) % 1.6; if (gt < 0.5) { ctx.fillStyle = 'rgba(255,255,255,' + Math.sin(gt / 0.5 * Math.PI) * 0.95 + ')'; ctx.fillRect(4.6, -4 + gt / 0.5 * 7, 1.6, 1.2); } } // visor glint
  } // end procedural soldier body
  { const cr = carrying(); if (cr === G.world.blackbox) { ctx.fillStyle = '#16181b'; ctx.fillRect(-20, -7, 12, 14); ctx.fillStyle = '#f2c230'; ctx.fillRect(-20, -1, 12, 2); } else if (cr && cr.shell) drawShellHeld(); else if (cr) drawCell(-14, 0, 0.8); } // carrying the black box or a power cell
  if (CM.ready) { // holding the beacon
    ctx.fillStyle = 'rgb(' + catRgb(CM.ready) + ')'; ctx.beginPath(); ctx.arc(6, -10, 3.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(6, -10, 1.5, 0, TAU); ctx.fill();
  }
  if (p.swing > 0 && !gearAny('swingFlat', p)) { // melee animation (gear packs may draw their own, 02c)
    const k = 1 - p.swing / 0.2, side = p.swingSide;
    if (meleeHand() === 'fists') {
      const ext = Math.sin(k * Math.PI) * 16, fy = side * 6;
      ctx.strokeStyle = '#6c6f64'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(2, fy); ctx.lineTo(10 + ext, fy * 0.6); ctx.stroke();
      ctx.fillStyle = '#33363a'; ctx.beginPath(); ctx.arc(12 + ext, fy * 0.6, 4.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,' + (1 - k) * 0.6 + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(14 + ext, fy * 0.6, 8 + k * 6, -0.8, 0.8); ctx.stroke();
    } else {
      const a0 = -0.9 * side, a = a0 + (1.8 * side) * k, R = 30;
      ctx.strokeStyle = 'rgba(230,245,255,' + (1 - k) * 0.7 + ')'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, R, Math.min(a0, a), Math.max(a0, a)); ctx.stroke(); // slash trail
      ctx.save(); ctx.rotate(a); ctx.fillStyle = '#d8dde2'; ctx.beginPath(); ctx.moveTo(14, -1.8); ctx.lineTo(R + 4, 0); ctx.lineTo(14, 1.8); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2a2c30'; ctx.fillRect(8, -2, 7, 4); ctx.restore();
    }
  }
  ctx.restore(); ctx.globalAlpha = 1;
  const pk = p.pack;
  if (pk && pk.id === 'shieldpack' && pk.sh > 0) { // shield bubble
    const f = pk.sh / pk.maxSh, hit = pk.hitT > 0;
    ctx.strokeStyle = hit ? 'rgba(220,245,255,.9)' : 'rgba(110,200,255,' + (0.25 + 0.35 * f) + ')'; ctx.lineWidth = hit ? 3 : 1.6;
    ctx.beginPath(); ctx.arc(p.x, p.y - jh * 34, 27, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(110,200,255,' + (0.05 + 0.06 * f + (hit ? 0.15 : 0)) + ')'; ctx.fill();
  }
  if (pk && pk.id === 'dog' && !paintDog(p, pk)) { // guard dog drone circling (painted in 07j)
    const dx = p.x + Math.cos(pk.dogA) * 34, dy = p.y + Math.sin(pk.dogA) * 34 - 10;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(dx + 3, dy + 16, 7, 4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3a4048'; ctx.beginPath(); ctx.arc(dx, dy, 6, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(196,218,236,.28)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.strokeStyle = 'rgba(200,210,220,.55)'; ctx.lineWidth = 1.2; const ra = G.t * 40; ctx.beginPath(); ctx.moveTo(dx + Math.cos(ra) * 9, dy + Math.sin(ra) * 9); ctx.lineTo(dx - Math.cos(ra) * 9, dy - Math.sin(ra) * 9); ctx.stroke();
    ctx.fillStyle = pk.ammo > 0 ? '#9fe8ff' : '#ff5a3c'; ctx.beginPath(); ctx.arc(dx + 2, dy, 1.8, 0, TAU); ctx.fill();
  }
  drawPlayerMarks(p, w);
}
/* reload ring, stamina bar and the beacon throw preview */
function drawPlayerMarks(p, w) {
  if (p.reloadT > 0) {
    const f = 1 - p.reloadT / (p.reloadMax || w.def.reload);
    ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, 22, -Math.PI / 2, -Math.PI / 2 + f * TAU); ctx.stroke();
  }
  if (p.stam < 1) { ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(p.x - 16, p.y + 20, 32, 3); ctx.fillStyle = '#9fe8ff'; ctx.fillRect(p.x - 16, p.y + 20, 32 * p.stam, 3); }
  // beacon throw preview
  if (CM.ready) {
    const t = beaconTarget(CM.ready);
    if (!t.reason && drawFootprint(CM.ready, t.x, t.y, t.ang, 0.8, true)) { ctx.fillStyle = 'rgba(255,90,60,' + (0.6 + 0.4 * Math.sin(G.t * 14)) + ')'; ctx.font = '700 ' + (13 / SCALE * BASE_SCALE) + 'px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('DANGER CLOSE', p.x, p.y - 34); }
    ctx.strokeStyle = t.reason ? '#ff6847' : CM.ready.tint; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(p.x, p.y);
    ctx.quadraticCurveTo((p.x + t.x) / 2, (p.y + t.y) / 2 - 60, t.x, t.y); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(' + catRgb(CM.ready) + ',.2)'; ctx.beginPath(); ctx.arc(t.x, t.y, 18, 0, TAU); ctx.fill(); ctx.stroke(); // landing circle
    drawPlacement(CM.ready, t);
  }
}

/* the stratagem beacon: impact area, light column, countdown ring, a small blinking cylinder that bounces once */
function drawBeacon(b) {
  const rgb = catRgb(b.c);
  if (b.landed) {
    if (drawFootprint(b.c, b.x, b.y, b.ang, 1) && Math.sin(G.t * 14) > -0.3) { const p = G.player; ctx.fillStyle = '#ff5a3c'; ctx.font = '700 ' + (13 / SCALE * BASE_SCALE) + 'px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('DANGER CLOSE', p.x, p.y - 34); }
    if (!g25On()) drawBeam(b.x, b.y, rgb, 1);
    const prog = b.delay > 0 ? clamp(1 - b.timer / b.delay, 0, 1) : 1;
    ctx.strokeStyle = 'rgba(' + rgb + ',.9)'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(b.x, b.y, 16, -Math.PI / 2, -Math.PI / 2 + prog * TAU); ctx.stroke();
  }
  const lt = b.landed ? b.t - b.flight : 0, bounce = b.landed && lt < 0.3 ? Math.sin(lt / 0.3 * Math.PI) * 8 : 0, hy = b.h + bounce;
  if (b.landed) { const pr = (G.t * 1.6) % 1; ctx.strokeStyle = 'rgba(' + rgb + ',' + 0.6 * (1 - pr) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(b.x, b.y, 6 + pr * 22, (6 + pr * 22) * (V25.on ? 1 : 0.6), 0, 0, TAU); ctx.stroke(); } // signal pulse on the ground
  if (V25.on && pl25Hook(pl25Beacon, b, hy)) return;
  if (!paintBeacon(b, hy, rgb)) {
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(b.x + 1, b.y + 1, 5, 3, 0, 0, TAU); ctx.fill();
  { const g = ctx.createLinearGradient(b.x - 3, 0, b.x + 3, 0); g.addColorStop(0, '#5a606a'); g.addColorStop(0.4, '#3a3e46'); g.addColorStop(1, '#181a1e'); ctx.fillStyle = g; }
  ctx.fillRect(b.x - 3, b.y - hy - 9, 6, 9);
  ctx.fillStyle = 'rgb(' + rgb + ')'; ctx.globalAlpha = 0.7; ctx.fillRect(b.x - 3, b.y - hy - 5, 6, 1.2); ctx.globalAlpha = 1; // coloured band
  ctx.fillStyle = '#6a707a'; ctx.beginPath(); ctx.ellipse(b.x, b.y - hy - 9, 3, 1.4, 0, 0, TAU); ctx.fill(); }
  if (!b.landed || Math.sin(G.t * (b.timer < 1 ? 30 : 12)) > 0) { ctx.fillStyle = 'rgba(' + rgb + ',.35)'; ctx.beginPath(); ctx.arc(b.x, b.y - hy - 11, 5, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgb(' + rgb + ')'; ctx.beginPath(); ctx.arc(b.x, b.y - hy - 11, 2.5, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x - 0.6, b.y - hy - 11.6, 0.9, 0, TAU); ctx.fill(); }
}

/* red chevrons around the soldier pointing at whatever hurt them */
function drawHitMarkers(dt, sx = 0, sy = 0) {
  const p = G.player;
  const px = w2sx(p.x, sx), py = w2sy(p.y, v25Z(p), sy);
  for (const h of HITDIR) {
    if (h.t <= 0) continue;
    h.t -= dt;
    const a = h.ang, R = 90, f = clamp(h.t / 0.8, 0, 1);
    ctx.save(); ctx.translate(px + Math.cos(a) * R, py + Math.sin(a) * R); ctx.rotate(a);
    ctx.globalAlpha = f; ctx.fillStyle = '#ff3a2a';
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-4, -12); ctx.lineTo(0, 0); ctx.lineTo(-4, 12); ctx.closePath();
    ctx.lineWidth = 4; ctx.strokeStyle = '#090d14'; ctx.stroke(); ctx.fill();
    ctx.strokeStyle = '#ffe3cc'; ctx.lineWidth = 1.1; ctx.stroke();
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

/* Tab: a big translucent tactical map over the play view, with a grid reference, labels and a legend */
function drawTacticalMap() {
  const w = G.world, S = Math.min(VW - 40, VH - 130) * 0.96, ox = (VW - S) / 2, oy = (VH - S) / 2 + 8, k = S / w.W, p = G.player, pulse = 0.5 + 0.5 * Math.sin(G.t * 5);
  ctx.fillStyle = 'rgba(4,7,12,.72)'; ctx.fillRect(0, 0, VW, VH);
  ctx.globalAlpha = 0.95; ctx.imageSmoothingEnabled = true; ctx.drawImage(miniBase, ox, oy, S, S); ctx.globalAlpha = 1;
  // grid with letters across and numbers down
  const step = 600, n = Math.ceil(w.W / step);
  ctx.strokeStyle = 'rgba(160,200,255,.14)'; ctx.lineWidth = 1; ctx.beginPath();
  for (let g = step; g < w.W; g += step) { ctx.moveTo(ox + g * k, oy); ctx.lineTo(ox + g * k, oy + S); ctx.moveTo(ox, oy + g * k); ctx.lineTo(ox + S, oy + g * k); }
  ctx.stroke();
  ctx.font = '600 11px "Barlow Condensed", sans-serif'; ctx.fillStyle = 'rgba(160,200,255,.55)'; ctx.textAlign = 'center';
  for (let i = 0; i < n; i++) { const c = ox + (i + 0.5) * step * k; if (c > ox + S) break; ctx.fillText(String.fromCharCode(65 + i), c, oy - 5); ctx.fillText(i + 1, ox - 10, oy + (i + 0.5) * step * k + 4); }
  // frame with corner brackets
  ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.strokeRect(ox + 0.5, oy + 0.5, S - 1, S - 1);
  ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = 2; const B = 16;
  for (const [cx, cy, sx, sy] of [[ox, oy, 1, 1], [ox + S, oy, -1, 1], [ox, oy + S, 1, -1], [ox + S, oy + S, -1, -1]]) { ctx.beginPath(); ctx.moveTo(cx + sx * B, cy - sy * 3); ctx.lineTo(cx - sx * 3, cy - sy * 3); ctx.lineTo(cx - sx * 3, cy + sy * B); ctx.stroke(); }
  const label = (txt, x, y, col) => { ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(txt, x, y); ctx.fillStyle = col; ctx.fillText(txt, x, y); };
  ctx.font = '700 13px "Barlow Condensed", sans-serif';
  drawRecon(ctx, ox, oy, k, label);
  ctx.fillStyle = 'rgba(255,70,50,.9)';
  for (const a of G.aliens) if (a.aggro || sdaMarked(a)) ctx.fillRect(ox + a.x * k - 1.5, oy + a.y * k - 1.5, 3, 3);
  if (G.intel || G.radarT > 0) { ctx.fillStyle = 'rgba(255,150,120,.6)'; for (const a of G.aliens) if (!a.aggro && a.hp > 0) ctx.fillRect(ox + a.x * k - 1.5, oy + a.y * k - 1.5, 3, 3); } // the radar sweep / listening post: every bug
  for (const c of w.caches) if (!c.open) { ctx.fillStyle = '#e0c84a'; ctx.fillRect(ox + c.x * k - 3, oy + c.y * k - 3, 6, 6); }
  for (const nn of w.nests) { if (nn.dead) continue; const x = ox + nn.x * k, y = oy + nn.y * k; ctx.fillStyle = '#ff9a3a'; ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + 8, y); ctx.lineTo(x, y + 8); ctx.lineTo(x - 8, y); ctx.closePath(); ctx.fill(); label(nn.fab ? 'FABRICATOR · ' + nn.holes.filter(h => !h.dead).length + ' vents' : 'NEST · ' + nn.holes.filter(h => !h.dead).length + ' holes', x, y - 12, '#ff9a3a'); }
  for (const t of w.terminals) { const x = ox + t.x * k, y = oy + t.y * k; ctx.fillStyle = t.done ? '#50dc8c' : '#4fc3ff'; ctx.fillRect(x - 6, y - 6, 12, 12); if (!t.done) { ctx.strokeStyle = 'rgba(79,195,255,' + (0.3 + 0.5 * pulse) + ')'; ctx.lineWidth = 1.5; ctx.strokeRect(x - 9 - pulse * 3, y - 9 - pulse * 3, 18 + pulse * 6, 18 + pulse * 6); } label('UPLINK ' + t.label + (t.done ? ' ✓' : ''), x, y - 12, t.done ? '#50dc8c' : '#4fc3ff'); }
  if (w.tower && !w.tower.dead) { const x = ox + w.tower.x * k, y = oy + w.tower.y * k; ctx.fillStyle = '#ff6a3a'; ctx.beginPath(); ctx.moveTo(x, y - 8); ctx.lineTo(x + 7, y + 5); ctx.lineTo(x - 7, y + 5); ctx.closePath(); ctx.fill(); label('SPORE TOWER', x, y - 12, '#ff6a3a'); }
  if (w.blackbox && !w.blackbox.delivered && !w.blackbox.carried) { const x = ox + w.blackbox.x * k, y = oy + w.blackbox.y * k; ctx.fillStyle = '#ffd23c'; ctx.fillRect(x - 4, y - 4, 8, 8); label('BLACK BOX', x, y - 10, '#ffd23c'); }
  objTactical(ctx, ox, oy, k, label, pulse);
  for (const pod of G.pods) if (pod.recovery) {
    const x = ox + pod.x * k, y = oy + pod.y * k;
    ctx.fillStyle = '#8fdcff'; ctx.fillRect(x - 3, y - 3, 6, 6);
    label(pod.kind === 'pack' ? pod.pack.def.short + ' PACK' : pod.weap.def.short, x, y + (pod.kind === 'pack' ? 25 : 12), '#8fdcff');
  }
  for (const sd of G.sampleDrops) { const x = ox + sd.x * k, y = oy + sd.y * k; ctx.fillStyle = '#7dff8a'; ctx.beginPath(); ctx.moveTo(x, y - 5); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 5); ctx.lineTo(x - 5, y); ctx.closePath(); ctx.fill(); label('SAMPLES', x, y - 9, '#7dff8a'); }
  for (const t of G.turrets) { ctx.fillStyle = '#7dff6a'; ctx.fillRect(ox + t.x * k - 3, oy + t.y * k - 3, 6, 6); }
  roverTactical(ctx, ox, oy, k, label);
  { const x = ox + w.extract.x * k, y = oy + w.extract.y * k; ctx.strokeStyle = '#ffd23c'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.stroke(); if (G.phase === 'exfil') { ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,210,60,' + (1 - pulse) + ')'; ctx.beginPath(); ctx.arc(x, y, 10 + pulse * 12, 0, TAU); ctx.stroke(); } label('EXTRACTION', x, y - 14, '#ffd23c'); }
  for (const b of G.beacons) { ctx.fillStyle = 'rgb(' + catRgb(b.c) + ')'; ctx.beginPath(); ctx.arc(ox + b.x * k, oy + b.y * k, 4, 0, TAU); ctx.fill(); }
  { const x = ox + p.x * k, y = oy + p.y * k; // you, with a 50 m range ring
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.arc(x, y, 500 * k, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.save(); ctx.translate(x, y); ctx.rotate(p.ang); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(11, 0); ctx.lineTo(-6, -7); ctx.lineTo(-3, 0); ctx.lineTo(-6, 7); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
    ctx.font = '700 12px "Barlow Condensed", sans-serif'; label('YOU', x, y + 22, '#fff'); }
  // header: planet, grid square, objectives, clock
  const gx = String.fromCharCode(65 + clamp(Math.floor(p.x / step), 0, 25)), gy = clamp(Math.floor(p.y / step), 0, 98) + 1;
  ctx.textAlign = 'left'; ctx.font = '700 18px "Barlow Condensed", sans-serif'; label('TACTICAL MAP · ' + w.name.toUpperCase(), ox, oy - 22, '#e8ecf1');
  ctx.textAlign = 'right'; ctx.font = '600 14px "Barlow Condensed", sans-serif';
  const left = Math.max(0, missionLimit() - (G.clock || 0));
  label('GRID ' + gx + gy + '  ·  ' + (G.phase === 'obj' ? mainShort() + '  ·  NESTS ' + (w.nests.length - nestsLeft()) + '/' + w.nests.length : 'EXTRACT') + '  ·  ' + (G.departed ? 'DESTROYER GONE' : 'DESTROYER ' + fmtTime(Math.ceil(left))), ox + S, oy - 22, '#c8d0da');
  // legend
  const items = [[w.sabotage ? '#5affc8' : '#4fc3ff', 'sq', w.sabotage ? 'Fuse' : 'Objective'], ['#ff9a3a', 'dia', nestWord(w, 1)], ['#ffd23c', 'ring', 'Extraction'], ['#e0c84a', 'sq', 'Supply cache'], ['#7dff6a', 'sq', 'Sentry'], ['#ff4632', 'dot', 'Pursuer']];
  ctx.font = '600 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'left';
  let lx = ox; const ly = oy + S + 20;
  for (const [col, sh, txt] of items) {
    ctx.fillStyle = col; ctx.strokeStyle = col; ctx.lineWidth = 2;
    if (sh === 'sq') ctx.fillRect(lx, ly - 9, 9, 9); else if (sh === 'dot') ctx.fillRect(lx + 2, ly - 7, 4, 4); else if (sh === 'ring') { ctx.beginPath(); ctx.arc(lx + 4.5, ly - 4.5, 4.5, 0, TAU); ctx.stroke(); } else { ctx.beginPath(); ctx.moveTo(lx + 4.5, ly - 10); ctx.lineTo(lx + 9.5, ly - 4.5); ctx.lineTo(lx + 4.5, ly + 1); ctx.lineTo(lx - 0.5, ly - 4.5); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = '#c8d0da'; ctx.fillText(txt, lx + 15, ly); lx += 30 + ctx.measureText(txt).width;
  }
  ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(200,208,218,.6)'; ctx.fillText('Release ' + controlLabel('Tab') + ' to close', ox + S, ly);
  ctx.textAlign = 'left';
}

/* arrows at the screen edge pointing to objectives */
/* stealth feedback over each bug, in screen space so the lighting doesn't dim it: yellow ? while suspicious, red ! when it spots you */
/* danger lanes: where a winding-up charger/brute will run and where the titan's beam will sweep (screen space, above the lighting) */
function drawTelegraphs() {
  const z = SCALE;
  drawCacheQuote();
  drawCantor();
  drawFlyerMarks();
  missionMarks();
  m2Marks(); // 06c: Sunder Charge blast zone and countdown
  coloMarks(); // 04i: worm lanes, drop rings, the boss health bar
  qmMarks(); // 06e: Eradication kill bar
  for (const a of G.aliens) {
    if (a.hp <= 0 || a.state !== 1) continue;
    let len, w, ang;
    if (a.type === 'charger') { len = 380 * 1.4; w = a.r * 2; ang = Math.atan2(a.chy || 0, a.chx || 1); }
    else if (a.type === 'brute') { len = 340 * 0.9; w = a.r * 2; ang = Math.atan2(a.chy || 0, a.chx || 1); }
    else if (a.type === 'titan') { len = 380 + a.r; w = 56; ang = a.beamA; }
    else if (a.type === 'hunter') { len = 540 * 0.35; w = a.r * 2; ang = Math.atan2(a.chy || 0, a.chx || 1); } // the leap lane: 0.4 s of warning
    else continue;
    const sx = w2sx(a.x), sy = w2sy(a.y, v25Z(a));
    const reach = (len + w + a.r) * z;
    if (sx < -reach || sy < -reach || sx > VW + reach || sy > VH + reach) continue;
    const pulse = 0.5 + 0.5 * Math.sin(G.t * 22);
    ctx.save(); ctx.translate(sx, sy); ctx.scale(1, V25.KY); ctx.rotate(ang);
    ctx.fillStyle = a.type === 'titan' ? 'rgba(255,178,30,' + (0.12 + 0.1 * pulse) + ')' : 'rgba(255,90,40,' + (0.1 + 0.1 * pulse) + ')';
    ctx.fillRect(a.r * z * 0.6, -w / 2 * z, len * z, w * z);
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,15,20,.7)';
    ctx.strokeRect(a.r * z * 0.6, -w / 2 * z, len * z, w * z);
    ctx.strokeStyle = a.type === 'titan' ? 'rgba(255,190,60,.9)' : 'rgba(255,110,60,.7)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
    ctx.strokeRect(a.r * z * 0.6, -w / 2 * z, len * z, w * z); ctx.setLineDash([]);
    if (a.type !== 'titan') { const cs = w * z * 0.32, sp = cs * 2.4, off = (G.t * 260 * z) % sp; ctx.strokeStyle = 'rgba(255,140,80,' + (0.35 + 0.3 * pulse) + ')'; ctx.lineWidth = Math.max(2, cs * 0.3); ctx.beginPath(); // chevrons running along the lane
      for (let d = a.r * z + off; d < len * z; d += sp) { ctx.moveTo(d - cs * 0.6, -cs); ctx.lineTo(d, 0); ctx.lineTo(d - cs * 0.6, cs); } ctx.stroke(); }
    ctx.restore();
  }
}
function drawBugAlerts() {
  ctx.textAlign = 'center';
  for (const a of G.aliens) {
    if (a.hp <= 0 || a.tut) continue;
    if (a === G.calls.caller || a === (STL.target || STL.susA)) continue;
    const sus = !a.aggro && a.sus > 0.12, al = a.alertT > 0;
    if (!sus && !al) continue;
    const sx = w2sx(a.x), sy = w2sy(a.y - a.r - 10, v25Z(a) + a.r) - (al ? (0.8 - a.alertT) * 14 : 0);
    if (sx < -20 || sy < -20 || sx > VW + 20 || sy > VH + 20) continue;
    ctx.font = '800 ' + Math.round(20 * Math.max(0.8, SCALE / 1.2)) + 'px "Barlow Condensed", sans-serif';
    ctx.globalAlpha = sus ? clamp(0.35 + a.sus, 0.35, 1) : 1;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(sus ? '?' : '!', sx, sy);
    ctx.fillStyle = sus ? '#ffd23c' : '#ff4a32'; ctx.fillText(sus ? '?' : '!', sx, sy);
  }
  ctx.globalAlpha = 1;
}
/* screen rects of the HUD panels, so edge markers don't hide under them (refreshed a few times a second; the stratagem panel grows while Space is held) */
const HUD_RECTS = { t: -1, list: [] };
function hudRects() {
  if (G.t - HUD_RECTS.t < 0.25 && HUD_RECTS.t >= 0) return HUD_RECTS.list;
  HUD_RECTS.t = G.t; HUD_RECTS.list.length = 0;
  for (const id of ['strat', 'wpn', 'mini', 'mission', 'objectives']) {
    const el = $(id); if (!el) continue;
    const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) HUD_RECTS.list.push(r);
  }
  return HUD_RECTS.list;
}
function walkFrame(ca, sa, f) { // where a ray from the screen centre meets the frame inset by f = [left, right, top, bottom]
  const tx = ca > 0 ? (VW - f[1] - VW / 2) / ca : ca < 0 ? (f[0] - VW / 2) / ca : 1e9, ty = sa > 0 ? (VH - f[3] - VH / 2) / sa : sa < 0 ? (f[2] - VH / 2) / sa : 1e9, t = Math.max(0, Math.min(tx, ty));
  return [VW / 2 + ca * t, VH / 2 + sa * t];
}
function drawMarkers() {
  const w = G.world;
  const pts = [];
  if (G.phase === 'obj') {
    for (const t of w.terminals) if (!t.done) pts.push([t.x, t.y, '#4fc3ff', 'UPLINK ' + t.label]);
    for (const n of w.nests) if (!n.dead) pts.push([n.x, n.y, '#ff9a3a', nestTag()]);
  } else {
    const pad = w.extract, board = G.shuttle?.state === 'wait', call = G.extractT < 0 && !G.shuttle;
    pts.push([call ? pad.term.x : board ? pad.x - 79 : pad.x, call ? pad.term.y : pad.y, '#ffd23c', board ? 'BOARD RAMP' : call ? 'PAD TERMINAL' : 'EXTRACT']);
  }
  for (const b of G.beacons) if (b.landed) pts.push([b.x, b.y, 'rgb(' + catRgb(b.c) + ')', '']);
  if (w.tower && !w.tower.dead) pts.push([w.tower.x, w.tower.y, '#ff6a3a', 'SPORE TOWER']);
  if (w.blackbox && !w.blackbox.delivered && !w.blackbox.carried) pts.push([w.blackbox.x, w.blackbox.y, '#ffd23c', 'BLACK BOX']);
  for (const q of objPoints()) pts.push(q.slice(0, 4));
  for (const sd of G.sampleDrops) pts.push([sd.x, sd.y, '#7dff8a', 'SAMPLES']);
  for (const pod of G.pods) if (pod.recovery) pts.push([pod.x, pod.y, '#8fdcff', 'GEAR']);
  const p = G.player;
  // keep markers inside a frame that leaves room for the compass on top and the weapon panel at the bottom
  const mL = 40, mR = 40, mT = coloEngaged() ? 116 : 74, mB = 46; // 04i: clear the boss bar
  ctx.font = '600 9.5px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center';
  for (const q of pts) q.push(Math.hypot(q[0] - p.x, q[1] - p.y)); // nearest first, so it keeps its label when two crowd together
  pts.sort((a, b) => a[4] - b[4]);
  const boxes = [];
  let nestLbl = false; // only the nearest off-screen nest gets a label; the others keep their arrow (8 nest labels drowned the screen edge)
  for (const [x, y, col, label] of pts) {
    const sx = w2sx(x), sy = w2sy(y, groundZ(x, y));
    if (sx > 30 && sx < VW - 30 && sy > 30 && sy < VH - 30) continue;
    const a = Math.atan2(sy - VH / 2, sx - VW / 2), ca = Math.cos(a), sa = Math.sin(a);
    // walk out from the centre to the frame edge; if that spot is under a HUD panel, pull one side of the frame in past the panel
    // (the side or the top/bottom, whichever moves the marker less) and walk again
    let f = [mL, mR, mT, mB], e = walkFrame(ca, sa, f);
    for (let it = 0; it < 4; it++) {
      const o = hudRects().find(r => e[0] > r.left - 22 && e[0] < r.right + 22 && e[1] > r.top - 18 && e[1] < r.bottom + 18); if (!o) break;
      const side = f.slice(), vert = f.slice();
      if (ca < 0) side[0] = o.right + 34; else side[1] = VW - o.left + 34;
      if (sa < 0) vert[2] = o.bottom + 30; else vert[3] = VH - o.top + 30;
      let best = null, bd = 1e9;
      for (const g of [side, vert]) {
        if (g[0] > VW / 2 - 30 || g[1] > VW / 2 - 30 || g[2] > VH / 2 - 30 || g[3] > VH / 2 - 30) continue; // would cross the middle
        const q = walkFrame(ca, sa, g), d = Math.hypot(q[0] - e[0], q[1] - e[1]); if (d < bd) { bd = d; best = [g, q]; }
      }
      if (!best) break; // panels everywhere (tiny window): keep this spot
      f = best[0]; e = best[1];
    }
    const ex = e[0], ey = e[1];
    const dist = Math.round(Math.hypot(x - p.x, y - p.y) / 10);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(a); ctx.scale(0.62, 0.62); // smaller, quieter callouts
    ctx.globalAlpha = 0.72; ctx.fillStyle = col; ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-5, -9); ctx.lineTo(-1, 0); ctx.lineTo(-5, 9); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
    if (label === 'NEST' || label === 'FAB') { if (nestLbl) continue; nestLbl = true; }
    const txt = (label ? label + ' ' : '') + dist + 'm', lx = ex - ca * 22, ly = ey - sa * 18 + 4, tw = ctx.measureText(txt).width;
    if (boxes.some(b => Math.abs(b[0] - lx) < (b[2] + tw) / 2 + 8 && Math.abs(b[1] - ly) < 17)) continue; // the arrow stays, the crowded label goes
    boxes.push([lx, ly, tw]);
    ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(10,14,20,.42)'; ctx.fillRect(lx - tw / 2 - 4, ly - 9.5, tw + 8, 13);
    ctx.globalAlpha = 0.55; ctx.fillStyle = col; ctx.fillRect(lx - tw / 2 - 4, ly - 9.5, 1.5, 13);
    ctx.globalAlpha = 0.72; ctx.fillText(txt, lx, ly); ctx.globalAlpha = 1;
  }
}
/* crosshair: blooms with recoil; a ring around it shows the magazine (red when low) or the reload filling up */
function drawCrosshair() {
  let x = mouse.sx, y = mouse.sy;
  { const p = G.player; if (p && p.sway && !p.dead) { // hurt arm: the crosshair wobbles round the soldier with the aim
    const px = w2sx(p.x), py = w2sy(p.y, v25Z(p) + V25.AIM_Z), c = Math.cos(p.sway), s = Math.sin(p.sway), ox = x - px, oy = y - py;
    x = px + ox * c - oy * s; y = py + ox * s + oy * c;
    ctx.strokeStyle = 'rgba(255,90,70,.55)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(mouse.sx, mouse.sy, 4, 0, TAU); ctx.moveTo(mouse.sx, mouse.sy); ctx.lineTo(x, y); ctx.stroke(); } } // a faint mark where you point, tied to where the shot goes
  const bl = G.bloom; // crosshair blooms with recoil
  ctx.beginPath(); ctx.arc(x, y, 9 + bl, 0, TAU);
  ctx.moveTo(x - 15 - bl, y); ctx.lineTo(x - 5 - bl, y); ctx.moveTo(x + 5 + bl, y); ctx.lineTo(x + 15 + bl, y);
  ctx.moveTo(x, y - 15 - bl); ctx.lineTo(x, y - 5 - bl); ctx.moveTo(x, y + 5 + bl); ctx.lineTo(x, y + 15 + bl);
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 4; ctx.stroke(); // dark outline: readable on snow and explosions
  ctx.strokeStyle = CM.ready ? CM.ready.tint : '#fff'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 2, y - 2, 4, 4); ctx.fillStyle = CM.ready ? CM.ready.tint : '#fff'; ctx.fillRect(x - 1, y - 1, 2, 2); // centre dot
  { const p = G.player, wp = !CM.ready && p && !p.dead ? curWeapon() : null;
    if (wp && wp.def.w2 && w2Cross(x, y, bl, p, wp)) { /* charge, heat or clip ring (04e-weapons2) */ }
    else if (wp && wp.def.cross && wp.def.cross(x, y, bl, p, wp)) { /* gear packs (02c) */ }
    else if (wp && wp.def.mag > 1 || wp && p.reloadT > 0) {
      const R = 22 + bl, a0 = Math.PI * 0.38, span = Math.PI * 0.76; // an arc on the right of the crosshair, filling bottom to top
      const f = p.reloadT > 0 ? 1 - p.reloadT / (p.reloadMax || wp.def.reload) : wp.ammo / wp.def.mag;
      ctx.lineCap = 'butt';
      ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(x, y, R, a0 - span, a0); ctx.stroke();
      // the arc runs from the bottom (a0) up to the top (a0 - span), counter-clockwise
      ctx.strokeStyle = p.reloadT > 0 ? '#ffd23c' : f <= 0.25 ? '#ff5a4a' : 'rgba(255,255,255,.75)'; ctx.lineWidth = 3;
      if (f > 0) { ctx.beginPath(); ctx.arc(x, y, R, a0, a0 - span * clamp(f, 0, 1), true); ctx.stroke(); }
      if (p.reloadT <= 0 && wp.ammo === 0) { ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(wp.mags > 0 ? 'RELOAD [R]' : 'NO AMMO', x, y + 40 + bl); ctx.fillStyle = '#ff5a4a'; ctx.fillText(wp.mags > 0 ? 'RELOAD [R]' : 'NO AMMO', x, y + 40 + bl); }
    }
  }
  if (G.hitMark.t > 0) {
    // X for a hit, slash for reduced damage, barred ring for ricochet,
    // diamond for a critical. Preserve the shape on a lethal hit.
    const kind = G.hitMark.kind, k = 8 + (.18 - G.hitMark.t) * 22;
    ctx.save(); ctx.translate(x, y); ctx.beginPath();
    if (kind === 'bounce') {
      ctx.arc(0, 0, k, 0, TAU); ctx.moveTo(-k, 0); ctx.lineTo(k, 0);
    } else if (kind === 'crit') {
      ctx.moveTo(0, -k); ctx.lineTo(k, 0); ctx.lineTo(0, k); ctx.lineTo(-k, 0); ctx.closePath();
    } else {
      ctx.moveTo(-k, k); ctx.lineTo(-3, 3); ctx.moveTo(3, -3); ctx.lineTo(k, -k);
      if (kind !== 'half') { ctx.moveTo(-k, -k); ctx.lineTo(-3, -3); ctx.moveTo(3, 3); ctx.lineTo(k, k); }
    }
    ctx.globalAlpha = Math.min(1, G.hitMark.t / .08);
    ctx.lineWidth = 4.5; ctx.strokeStyle = '#060c15'; ctx.stroke();
    ctx.strokeStyle = G.hitMark.kill ? '#ff6046' : kind === 'crit' ? '#ffbf42' : kind === 'hit' ? '#fff' : '#bac7d6';
    ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  }
}
