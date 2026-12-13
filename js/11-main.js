/* ===================== main: input wiring, loop ===================== */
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
  if (G.termPanel && ARROW_OF[code]) { termArrow(ARROW_OF[code]); return; }
  if (code === 'Space') { if (SAVE.acc.sticky && CM.open) closeMenu(); else openMenu(); return; } // Toggle mode: Space opens and closes the menu
  if (CM.open && ARROW_OF[code]) { menuArrow(ARROW_OF[code], code); if (!(CM.via === 'arrows' && !code.startsWith('Arrow'))) return; }
  if (walkerKey(code)) return; // piloting: E climbs out, kit keys do nothing
  if (roverKey(code)) return; // driving: E gets out (05c-rover)
  if (empKey(code)) return; // manning a gun: E leaves, kit keys do nothing (05c)
  if (code === 'KeyR') startReload();
  else if (code === 'KeyG') throwGrenade();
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
input.onUp = code => { if (code === 'Space' && CM.open && !SAVE.acc.sticky) closeMenu(); };
input.onClear = () => { if (CM.open) closeMenu(); };
// Ctrl+W (Ctrl is the dive key, W walks) or a stray close would end a mission silently: ask first while one is running
addEventListener('beforeunload', e => { if (G.state === 'play' || G.state === 'pause') { e.preventDefault(); e.returnValue = ''; } });
input.onHide = () => { if (G.state === 'play') pauseGame(); };

addEventListener('mousemove', e => { mouse.sx = e.clientX; mouse.sy = e.clientY; mouse.moved = true; });
cv.addEventListener('mousedown', e => {
  mouse.sx = e.clientX; mouse.sy = e.clientY;
  if (G.state !== 'play') return;
  if (e.button === 2) { if (!CM.ready && G.player.mech) mouse.rdown = true; cancelReady(); return; } // RMB: walker rockets
  if (e.button === 1) { e.preventDefault(); if (!G.player.mech && !G.player.car && !G.player.emp) meleeAttack(); return; }
  if (e.button !== 0) return;
  if (CM.ready) { throwBeacon(); mouse.down = true; mouse.consumed = true; return; }
  mouse.down = true; mouse.consumed = false;
});
addEventListener('mouseup', e => { if (e.button === 0) { mouse.down = false; mouse.consumed = false; } if (e.button === 2) mouse.rdown = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());
$('tut').addEventListener('click', e => { if (e.target.id === 'tutSkip') { endTutorial(true); e.stopPropagation(); } });
/* wheel: one swap per scroll gesture. A trackpad swipe (and its momentum) sends dozens of small events, so add them up
   to a notch's worth, swap once, then ignore the wheel until it has been still for 200 ms. */
const WHEEL = { acc: 0, last: 0, locked: false };
cv.addEventListener('wheel', e => {
  if (G.state !== 'play') return;
  e.preventDefault();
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
  ceil: 1, lightDropped: false, legsDropped: false, simpleLegs: false, warned: false, glassOff: false
};
function aqReset(newMission) {
  AQ.n = AQ.fast = 0;
  AQ.grace = newMission ? 0.45 : 0.25;
  if (newMission) { AQ.ceil = 1; AQ.lightDropped = AQ.legsDropped = false; }
}
document.addEventListener('visibilitychange', () => aqReset(false));
addEventListener('resize', () => { AQ.ceil = 1; aqReset(false); });

function autoQuality(rawDt, work) {
  if (G.state !== 'play' || document.hidden) return;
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
  let total = 0;
  for (let i = 0; i < count - 1; i++) total += Math.min(samples[i], 0.1);
  const slow = AQ.med > 0.032 || total > 0.029 * (count - 1) || samples[count - 3] > 0.034;
  const nativeHeight = Math.min(VW, VH) * Math.min(2, window.devicePixelRatio || 1);
  const floor = Math.min(1, Math.max(0.25, 360 / nativeHeight));
  if (slow) {
    AQ.fast = 0;
    // Simplify tiny moving limbs and lighting before shrinking below 720p.
    if (QUALITY * nativeHeight <= 720 && !AQ.simpleLegs) {
      AQ.simpleLegs = true;
      AQ.legsDropped = true;
    } else if (QUALITY * nativeHeight <= 720 && fxOn()) {
      FX.autoLow = true;
      AQ.lightDropped = true;
      if (!AQ.warned) {
        AQ.warned = true;
        msg('Lighting reduced for speed. Esc to change.', '#ffd23c');
      }
    } else if (QUALITY > floor) {
      const step = Math.floor(QUALITY * Math.sqrt(0.026 / Math.max(0.034, AQ.med)) * 8) / 8;
      QUALITY = Math.max(floor, step);
      AQ.ceil = QUALITY;
      resize();
    } else return;
    AQ.grace = 0.2;
  } else {
    AQ.fast = AQ.med < 0.019 && AQ.buf[count - 3] < 0.024 && work < 10 ? AQ.fast + count * AQ.med : 0;
    if (AQ.fast < 8) return;
    AQ.fast = 0;
    if (QUALITY < AQ.ceil) {
      QUALITY = Math.min(AQ.ceil, QUALITY + 0.125);
      resize();
    } else if (FX.autoLow && SAVE.gfx !== 'low') {
      // Avoid bringing a costly lighting pass back mid-fight after a quiet
      // stretch. The next mission can probe again, or the player can opt in.
      if (!AQ.lightDropped) FX.autoLow = false;
    } else if (AQ.simpleLegs && !AQ.legsDropped) AQ.simpleLegs = false;
  }
}

/* ---------- loop ---------- */
/* what the music should feel right now: stealth tension, a boss nearby, the final seconds of extraction */
function musicMood() {
  const p = G.player; let ten = 0, boss = false;
  for (let i = 0; i < G.aliens.length; i++) {
    const a = G.aliens[i];
    if (!a.aggro && a.sus > ten) ten = a.sus;
    if (!boss && (a.alpha || a.type === 'titan' || a.big) && a.hp > 0 && d2(a.x, a.y, p.x, p.y) < 1000 * 1000) boss = true;
  }
  let nest = null;
  if (G.world) for (const n of G.world.nests) if (!n.dead) { const d = Math.hypot(n.x - p.x, n.y - p.y); if (nest == null || d < nest) nest = d; }
  return { tension: (G.aggroN || 0) > 3 ? 0 : Math.min(1, ten), boss, final: G.extractT >= 0 && G.extractT <= 10, left: G.extractT, biome: G.world ? { spores: 'hive', ash: 'ash', snow: 'frost' }[G.world.pal.weather] : null, live: true, nest };
}
/* footfalls while you walk or sprint: one every 44 units walking, 34 sprinting; none while diving, jumping, prone or in the drop */
let stepD = 0;
function footsteps(dt) {
  const p = G.player; if (!p || p.dead || p.dropT > 0 || p.diveT > 0 || p.proneT > 0 || p.jumpT > 0 || p.ragT > 0 || p.mech || p.car) return; // the walker has its own footfalls
  const sp = Math.hypot(p.vx || 0, p.vy || 0); if (sp < 40) { stepD = 0; return; }
  stepD += sp * dt;
  if (stepD > (p.sprint ? 34 : p.sneak ? 30 : 44)) { stepD = 0; AU.play('step', p.sprint ? 1.5 : p.sneak ? 0.45 : 1); }
}
let lastT = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const fT0 = performance.now();
  const rawDt = (now - lastT) / 1000; lastT = now;
  let dt = rawDt > 0.05 ? 0.05 : rawDt;
  if (dt <= 0) return;
  if (G.stop > 0) { G.stop -= dt; if (SAVE.acc.stop) dt *= 0.15; } // hitstop (can be switched off in the settings)
  G.t += dt;
  updateZoom(dt);
  if (G.state === 'play') {
    buildAlienGrid();
    updatePlayer(dt);
    updateAliens(dt);
    buildAlienGrid();
    updateBullets(dt);
    updateCallins(dt);
    updateEffects(dt);
    updateMission(dt);
    updateHUD(dt);
  } else if (G.state === 'menu' && G.world) {
    // slow pan over the landing zone behind the menu
    G.cam.x = G.world.start.x + Math.cos(G.t * 0.1) * 200; G.cam.y = G.world.start.y + Math.sin(G.t * 0.1) * 120;
  }
  if (G.state === 'play' || G.state === 'over') {
    const p = G.player;
    const m = screenToWorld(mouse.sx, mouse.sy);
    const tx = p.x + (m.x - p.x) * 0.18, ty = p.y + (m.y - p.y) * 0.18;
    // A distant respawn or teleport can sweep several screens of uncached
    // terrain through the camera. Snap to the player on those jumps only.
    if (Math.abs(p.x - G.cam.x) * SCALE > VW || Math.abs(p.y - G.cam.y) * SCALE > VH) {
      G.cam.x = p.x; G.cam.y = p.y;
    } else {
      const k = 1 - Math.exp(-dt * 6);
      G.cam.x = lerp(G.cam.x, tx, k); G.cam.y = lerp(G.cam.y, ty, k);
    }
  }
  if (G.state === 'play') footsteps(dt);
  G.shake = Math.max(0, G.shake - dt * 30);
  G.barkCD = Math.max(0, (G.barkCD || 0) - dt); if (G.bark) G.bark.t -= dt;
  { const play = G.state === 'play', p = G.player; AU.update(dt, play && (G.aggroN || 0) > 6, play && (G.extractT >= 0 || (G.shuttle && G.shuttle.state !== 'leave')), G.extractT >= 0 ? 1 - G.extractT / 60 : 1, play && p && !p.dead && p.hp < 35, play ? musicMood() : G.state === 'pause' || G.state === 'over' ? { live: false } : null); }
  // Terrain images invalidate the tile cache as they arrive. Wait for the opaque loader to leave.
  if (paintingWorld) return;
  if (G.state === 'play' || (G.menuDrawT = (G.menuDrawT || 0) - rawDt) <= 0) { draw(dt); if (G.state !== 'play') G.menuDrawT = 0.1; } // behind the near-opaque menus ~10 fps is plenty
  autoQuality(rawDt, performance.now() - fT0);
  { const low = !fxOn() || AQ.simpleLegs || QUALITY < 1; if (low !== AQ.glassOff) { AQ.glassOff = low; document.body.classList.toggle('fx-low', low); } } // frosted-glass HUD blur off with the lighting or at reduced resolution
}

/* ---------- boot ---------- */
let paintingWorld = true;
resize();
mouse.sx = VW / 2; mouse.sy = VH / 2;
startMission(SAVE.level);
showStart();
{ // painted art: load what this biome needs before showing the game (it keeps loading in the background after the cap)
  const lt = $('loadTxt'), lb = $('loadBar');
  if (lt) lt.textContent = 'Painting the world…';
  paintLoadAll(paintBiomeOf(G.world), (d, n) => { if (lb) lb.style.width = (n ? d / n * 100 : 100) + '%'; if (lt) lt.textContent = 'Painting the world… ' + Math.round(n ? d / n * 100 : 100) + '%'; }, 120000)
    .then(() => { paintingWorld = false; const l = $('loading'); if (l) l.remove(); GT.w = null; });
}
requestAnimationFrame(frame);

window.__g = {
  G, SAVE, CM, startMission, spawnAlien, spawnGroup, explode, menuArrow,
  win() { const w0 = G.world; if (w0.gen) { w0.gen.cells = 3; w0.gen.done = true; w0.cells.forEach(c => { c.carried = false; c.delivered = true; }); } if (w0.main === 'alpha') { w0.alphaDead = true; if (G.alpha) G.alpha.hp = 0; } m2Win(w0); G.world.terminals.forEach(t => { t.done = true; t.progress = 1; t.unlocked = true; }); G.world.nests.forEach(n => { n.dead = true; n.hp = 0; n.holes.forEach(h => { h.dead = true; }); }); checkObjectives(); },
  tp(x, y) { G.player.x = x; G.player.y = y; },
  god() { G.player.hp = 1e9; },
  AQ, FX,
};
