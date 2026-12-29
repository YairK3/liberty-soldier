/* ===================== main: input wiring, loop ===================== */
if (DEV) document.body.insertAdjacentHTML('beforeend', '<div id="devTag">DEV MODE</div>');
const ARROW_OF = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R', KeyW: 'U', KeyS: 'D', KeyA: 'L', KeyD: 'R' };

input.onDown = (code, e) => {
  if (code === 'Escape') {
    if (G.state === 'play') { if (G.termPanel) G.termPanel = null; else if (CM.ready) cancelReady(); else if (CM.open) closeMenu(); else pauseGame(); }
    else if (G.state === 'pause') resumeGame();
    return;
  }
  if (G.state !== 'play') return;
  const p = G.player;
  if (code === 'Enter' && G.tut) { G.tut.next = true; return; }
  if (G.termPanel) { if (ARROW_OF[code]) { termArrow(ARROW_OF[code]); (CM.mute ||= {})[code] = 1; } return; }
  if (code === 'Space') { if (SAVE.acc.sticky && CM.open) closeMenu(); else openMenu(); return; } // Toggle mode: Space opens and closes the menu
  if (CM.open && ARROW_OF[code]) { menuArrow(ARROW_OF[code], code); if (!(CM.via === 'arrows' && !code.startsWith('Arrow'))) return; }
  if (CM.open || (p.dead && code !== 'KeyM')) return;
  if (walkerKey(code)) return; // piloting: E climbs out, kit keys do nothing
  if (roverKey(code)) return; // driving: E gets out (05c-rover)
  if (gearAny('key', code)) return; // gear packs (02c)
  if (empKey(code)) return; // manning a gun: E leaves, kit keys do nothing (05c)
  if (code === 'KeyE' && (p.dropT > 0 || p.ragT > 0 || p.diveT > 0 || p.proneT > 0 || p.jumpT > 0)) { p.useBuf = 0.4; return; } // kept until he can (04n-dive)
  if (code === 'KeyR') startReload();
  else if (code === 'KeyG') thrPress(); // tap = quick throw, hold = aim (04n-throw)
  else if (code === 'KeyF') useStim();
  else if (code === 'KeyE') interact();
  else if (code === 'KeyV') meleeAttack();
  else if (code === 'KeyC' || code === 'ControlLeft' || code === 'ControlRight') startDive();
  else if (code === 'Digit1') swapWeapon(0);
  else if (code === 'Digit2') swapWeapon(1);
  else if (code === 'Digit3') swapWeapon(2); // sidearm
  else if (code === 'KeyQ') swapWeapon();
  else if (code === 'KeyX') usePack();
  else if (code === 'KeyZ') ping(); // mark the ground or tag a bug (05c)
  else if (code === 'Tab') { /* held: tactical map (drawn while keys.Tab) */ }
  else if (code === 'KeyM') { SAVE.sound = !SAVE.sound; saveGame(); msg('Sound ' + (SAVE.sound ? 'on' : 'off')); }
  if (p.dead) return;
};
input.onUp = code => { if (code === 'KeyG') thrRelease(); if (code === 'Space' && CM.open && !SAVE.acc.sticky) closeMenu(); };
input.onClear = () => { BIND.down.clear(); CM.mute = {}; if (CM.open) closeMenu(); };
// Ctrl+W (Ctrl is the dive key, W walks) or a stray close would end a mission silently: ask first while one is running
addEventListener('beforeunload', e => { if (G.state === 'play' || G.state === 'pause') { e.preventDefault(); e.returnValue = ''; } });
input.onHide = () => { if (G.state === 'play' && (document.hidden || !G.arcade?.duo)) pauseGame(); };

addEventListener('mousemove', e => { mouse.sx = e.clientX; mouse.sy = e.clientY; mouse.moved = true; });
installControls();
cv.addEventListener('contextmenu', e => e.preventDefault());
$('tut').addEventListener('click', e => { if (e.target.id === 'tutSkip') { endTutorial(true); e.stopPropagation(); } });
/* wheel: one swap per scroll gesture. A trackpad swipe (and its momentum) sends dozens of small events, so add them up
   to a notch's worth, swap once, then ignore the wheel until it has been still for 200 ms. */
const WHEEL = { acc: 0, last: 0, locked: false };
cv.addEventListener('wheel', e => {
  if (G.state !== 'play') return;
  e.preventDefault();
  if (G.termPanel || CM.open || G.player.dead || G.player.mech || G.player.car || G.player.emp) return;
  const now = performance.now();
  if (now - WHEEL.last > 200) { WHEEL.acc = 0; WHEEL.locked = false; }
  WHEEL.last = now;
  if (WHEEL.locked) return;
  WHEEL.acc += Math.abs(e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1);
  if (WHEEL.acc >= 40) { swapWeapon(); WHEEL.locked = true; }
}, { passive: false });

/* ---------- auto quality ----------
   Judge real display intervals, including sustained frames slower than the simulation's
   50 ms cap. Ignore isolated stalls and leave headroom for explosions and camera motion. */
const AQ = {
  buf: new Float32Array(24), n: 0, grace: 0, med: 0, fast: 0,
  deadline: Infinity, level: 0, simpleLegs: false, glassOff: false,
  hot: 0, wait: 6, since: 99 // seconds of overload in a row, calm needed before going up a level, seconds since the last step up
};
function aqReset(newMission) {
  if (newMission) { AQ.crowd = false; AQ.wait = 6; }
  AQ.n = AQ.fast = AQ.hot = 0;
  AQ.grace = newMission ? 0.45 : 0.25;
  stepDebt = 0;
}
document.addEventListener('visibilitychange', () => aqReset(false));
addEventListener('resize', () => { aqReset(false); });

const WORLD_SCALE = [1, 1, 1, 1, 1, 1, 0.8, 0.67, 0.67, 0.56, 0.5, 0.4];
function autoQuality(rawDt, work) {
  if (!AQ.auto || G.state !== 'play' || document.hidden) return;
  if (AQ.grace > 0) { AQ.grace -= Math.min(rawDt, 0.1); return; }
  AQ.buf[AQ.n++] = rawDt;
  // React within eight frames to sustained overload. A single long frame
  // (e.g. a tab switch) must never lower quality on its own.
  if (AQ.n === 4) {
    for (let i = 0; i < 4; i++) if (AQ.buf[i] <= 0.05) return;
  } else if (AQ.n === 8) {
    let misses = 0;
    for (let i = 0; i < 8; i++) if (AQ.buf[i] > 0.032) misses++;
    if (misses < 6) return;
  } else if (AQ.n < AQ.buf.length) return;
  const count = AQ.n;
  AQ.n = 0;
  const samples = count === AQ.buf.length ? AQ.buf : AQ.buf.subarray(0, count);
  samples.sort();
  AQ.med = samples[count >> 1];
  // Leave headroom for camera motion. Exclude the worst outlier and
  // cap the contribution of individual stalls to the frame budget.
  let total = 0, span = 0;
  for (let i = 0; i < count; i++) { span += samples[i]; if (i < count - 1) total += Math.min(samples[i], 0.05); }
  AQ.since += span;
  const slow = AQ.med > 0.032 || total > 0.029 * (count - 1) || samples[count - 3] > 0.034;
  // One change per window. Allow several seconds of headroom before probing
  // the next level up, including in the same mission.
  if (slow) {
    AQ.fast = 0; AQ.hot += span;
    if (AQ.level === WORLD_SCALE.length - 1) return;
    // A burst of blasts may cost the cheap extras, but the resolution only gives way to 1.5 s of a really low frame rate.
    if (WORLD_SCALE[AQ.level + 1] !== WORLD_SCALE[AQ.level] && (AQ.hot < 1.5 || AQ.med < 0.028)) return;
    AQ.level++;
    if (AQ.since < 20) AQ.wait = Math.min(96, AQ.wait * 2); // the last step up didn't hold: try the next one later, so it doesn't swing back and forth
    AQ.since = 99;
  } else {
    AQ.hot = 0;
    AQ.fast = AQ.med < 0.020 && samples[count - 3] < 0.025 && work < 14 ? AQ.fast + count * AQ.med : 0;
    if (AQ.fast < AQ.wait || !AQ.level) return;
    AQ.fast = AQ.since = 0;
    AQ.level--;
  }
  AQ.grace = 0.15;
  // HUD blur, grain, colour grading, cached gait, particles, then smaller buffers.
  AQ.simpleLegs = AQ.level >= 4;
  FX.thinParticles = FX.reducedWeather = AQ.level >= 5;
  const quality = WORLD_SCALE[AQ.level];
  if (QUALITY !== quality) {
    QUALITY = quality;
    resize();
  } else if (FX.halfRate !== (AQ.level >= 8)) fxResize();
  syncGlass();
}

function syncGlass() {
  const low = !fxOn() || AQ.level > 0;
  if (low !== AQ.glassOff) {
    AQ.glassOff = low;
    document.body.classList.toggle('fx-low', low);
  }
}

/* ---------- loop ---------- */
/* what the music should feel right now: stealth tension, a boss nearby, the final seconds of extraction */
function musicMood() {
  const p = G.player; let ten = 0, boss = false;
  for (let i = 0; i < G.aliens.length; i++) {
    const a = G.aliens[i];
    if (!a.aggro && a.sus > ten) ten = a.sus;
    if (!boss && (a.alpha || (a.boss && a.aggro) || a.type === 'titan' || (a.big && (!a.colo || a.colo.awake))) && a.hp > 0 && d2(a.x, a.y, p.x, p.y) < 1000 * 1000) boss = true;
  }
  let nest = null;
  if (G.world) for (const n of G.world.nests) if (!n.dead) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (nest == null || d < nest) nest = d; }
  return { tension: (G.aggroN || 0) > 3 ? 0 : Math.min(1, ten), boss, final: G.extractT >= 0 && G.extractT <= 10, left: G.extractT, biome: G.world ? { spores: 'hive', ash: 'ash', snow: 'frost' }[G.world.pal.weather] : null, live: true, nest };
}
const STEP = 1 / 60;
let stepDebt = 0, lastT = performance.now(), lastWork = 0;
/* How many simulation steps a frame of dt seconds runs. Frame times of a 60 Hz display wobble by a tenth of a millisecond, and the
   time left over can sit right on a step's edge: plain division then runs 0, 2, 0, 2 steps, which looks like stutter. So a frame
   that lasts k steps runs k as long as the leftover stays within 3 ms of its range. Nothing is lost: the leftover is carried on. */
function stepsDue(debt, dt) {
  const k = Math.round(dt / STEP), left = debt - k * STEP;
  if (k && Math.abs(dt - k * STEP) < 0.0025 && left > -0.003 && left < STEP + 0.003) return k;
  return Math.max(0, Math.floor(debt / STEP + 1e-6));
}
// Single simulation authority for both solo and local team operations.
function simulationStep() {
  G.t += STEP; camMark();
  if (CAM.real < 0) updateZoom(STEP); // in frame() the zoom follows the camera's clock, once per drawn frame
  buildAlienGrid();
  updatePlayer(STEP);
  if (G.arcade) Arcade.step(STEP);
  updateAliens(STEP);
  buildAlienGrid();
  updateBullets(STEP);
  updateCallins(STEP);
  updateEffects(STEP);
  updateMission(STEP);
}
function drawHeld() { // a black screen with the planet's name, while the drop is held
  if (GPU) GLX.begin();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, VH);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '700 ' + Math.round(clamp(VW / 15, 30, 72)) + 'px "Barlow Condensed", sans-serif';
  ctx.fillText(G.world.name.toUpperCase(), VW / 2, VH * 0.28 + clamp(VW / 15, 30, 72));
  { const f = art25Done(), W = Math.min(280, VW * 0.4); if (f < 1) { ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect((VW - W) / 2, VH * 0.6, W, 2); ctx.fillStyle = '#ffb000'; ctx.fillRect((VW - W) / 2, VH * 0.6, W * f, 2); } } // how much of the planet's art is in
  if (GPU) GLX.present();
}
function frame(now) {
  requestAnimationFrame(nextFrame); const fT0 = performance.now();
  const rawDt = (now - lastT) / 1000; lastT = now;
  if (G.state === 'wing') return; // second window paints the host snapshots only
  let dt = camDt(rawDt); // 09c, at most 50 ms
  if (dt <= 0) return;
  if (G.state === 'pause') dt = 0;
  if ((GLX.dark = V25.on && G.state === 'play' && !!G.intro && G.intro.t < 0.02 && dropWaiting(G.world, rawDt))) { drawHeld(); return; } // the drop waits in the dark until the planet's art is in
  dt = camTime(dt); const real = CAM.real; // hitstop and slow beats (09c); the camera runs on real time
  dt = bossShowTime(real, dt); // slow motion of a boss's entrance, phases and death (09c-boss-show)
  if (G.state === 'play') {
    // Keep the existing 50 ms catch-up ceiling. Hitstop scales game time,
    // while rendering and input remain responsive between simulation ticks.
    stepDebt += dt;
    for (let n = stepsDue(stepDebt, dt); n > 0 && G.state === 'play'; n--) {
      stepDebt -= STEP;
      simulationStep();
    }
    updateZoom(real);
    if (G.state === 'play') updateHUD(dt);
  } else if (G.state !== 'pause') {
    G.t += dt;
    updateZoom(dt);
  }
  if (G.state === 'menu' && G.world) {
    // slow pan over the landing zone behind the menu
    G.cam.x = G.world.start.x + Math.cos(G.t * 0.1) * 200; G.cam.y = G.world.start.y + Math.sin(G.t * 0.1) * 120;
  }
  camAhead(stepDebt / STEP); // until camBack: bodies where this moment, between two steps, finds them
  if (G.state === 'play' || G.state === 'over') camFollow(real);
  G.shake = Math.max(0, G.shake - real * 30);
  G.barkCD = Math.max(0, (G.barkCD || 0) - dt); if (G.bark) G.bark.t -= dt;
  { const play = G.state === 'play', p = G.player; AU.update(dt, play && (G.aggroN || 0) > 6, play && (G.extractT >= 0 || (G.shuttle && G.shuttle.state !== 'leave')), G.extractT >= 0 ? 1 - G.extractT / 60 : 1, play && p && !p.dead && p.hp < 35, play ? musicMood() : G.state === 'pause' || G.state === 'over' ? { live: false } : null); }
  // Terrain images invalidate the tile cache as they arrive. Wait for the opaque loader to leave.
  if (paintingWorld) { camBack(); CAM.real = -1; return; }
  AQ.deadline = fT0 + 1000 / 30 - 10; // reserve raster time before optional tile and material work
  autoQuality(rawDt, lastWork); // before the drawing: a new resolution clears the canvas
  if (G.state === 'play' || ((G.menuDrawT = (G.menuDrawT || 0) - rawDt) <= 0 && !(G.state === 'menu' && art25Loading(G.world)))) { draw(dt); if (G.state !== 'play') G.menuDrawT = 0.1; } // behind the near-opaque menus ~10 fps is plenty
  camBack(); CAM.real = -1;
  lastWork = performance.now() - fT0;
  syncGlass();
}

/* ---------- boot ---------- */
let paintingWorld = true;
applyGraphics();
mouse.sx = VW / 2; mouse.sy = VH / 2;
startMission(SAVE.level);
showStart();
{ // painted art: load what this biome needs before showing the game (it keeps loading in the background after the cap)
  paintLoadAll(paintBiomeOf(G.world), (d, n) => loadStep(n ? .2 + .8 * d / n : 1, n ? 'Painting the world ' + d + ' / ' + n : ''), 120000) // #loadPct follows the bar width (observer in index.html)
    .then(() => { paintingWorld = false; const l = $('loading'); if (l) l.remove(); GT.w = null; });
}
requestAnimationFrame(nextFrame);

window.__g = {
  G, SAVE, CM, startMission, spawnAlien, spawnGroup, explode, menuArrow,
  win() { const w0 = G.world; if (w0.gen) { w0.gen.cells = 3; w0.gen.done = true; w0.cells.forEach(c => { c.carried = false; c.delivered = true; }); } if (w0.main === 'alpha') { w0.alphaDead = true; if (G.alpha) G.alpha.hp = 0; } if (w0.main === 'boss' && w0.colo) { w0.colo.dead = true; for (const B of G.colossi || []) B.dead = true; } m2Win(w0); qmWin(w0); { const m = mxMain(w0); if (m && m.win) m.win(w0); } G.world.terminals.forEach(t => { t.done = true; t.progress = 1; t.unlocked = true; }); G.world.nests.forEach(n => { n.dead = true; n.hp = 0; n.holes.forEach(h => { h.dead = true; }); }); checkObjectives(); },
  tp(x, y) { G.player.x = x; G.player.y = y; },
  god() { G.player.hp = 1e9; },
  AQ, FX,
  spawnColossus(kind, x, y) { const p = G.player, B = spawnColossus(kind, x == null ? p.x + 500 : x, y == null ? p.y : y); if (B) coloWake(B); return B; }, // 04i: 'worm' | 'foundry' | 'fermata', awake
};
