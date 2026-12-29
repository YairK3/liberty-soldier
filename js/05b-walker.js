/* ===================== Oathkeeper walker: a pilotable stratagem mech (call-in, board with E, two weapons, own armour) ===================== */
const WALKER = {
  hp: 1400, r: 24, speed: 105, legTurn: 6, torsoTurn: 8, stride: 44,
  ammo: 300, rate: 0.12, dmg: 40, range: 650, // autocannon arm, pen 3
  rockets: 12, salvo: 4, gap: 0.14, salvoCd: 1.5, blast: { r: 62, dmg: 220 }, impact: 450, // rocket pod: 3 salvos of 4, pen 4 blast / 5 direct
  doom: 1.8, // seconds from breach to blast
};
WALKER.label = 'OATHKEEPER'; WALKER.online = 'Oathkeeper online. RMB: rockets. E: climb out';
/* other walkers and the rotary arm are WALKER with changed fields (05g-vehicles.js): wk.K. Extra fields: spin (s to full speed), guns(p, wk, dt) instead of
   walkerGuns, block(wk, dmg, quiet, sx, sy) = damage left for the hull, mul(wk) = speed, tick(wk, dt), top(wk) = arms of the top-down art, hud(wk) */
function walkerK(wk) { return wk.K || WALKER; }
const WALKER_SWALLOW = ['KeyR', 'KeyG', 'KeyF', 'KeyV', 'KeyC', 'ControlLeft', 'ControlRight', 'Digit1', 'Digit2', 'Digit3', 'KeyQ', 'KeyX']; // no grenades, stims, melee, dives, swaps or packs inside
const WK_HITS = [];

function walkerReset() { G.walkers = []; G.uses = {}; }
function spawnWalker(x, y, K) {
  K = K || vehPick('walker', WALKER);
  const p = G.player, a = p && !p.dead ? Math.atan2(p.y - y, p.x - x) : -Math.PI / 2;
  const wk = { x, y, vx: 0, vy: 0, K, hp: K.hp, maxHp: K.hp, legA: a, torsoA: a, ammo: K.ammo, rockets: K.rockets, salvoN: 0, salvoT: 0, salvoCd: 0, fireT: 0, tube: 0,
    recC: 0, recR: 0, step: 0, mv: 0, deploy: 1, pilot: false, doom: 0, spent: 0, hitT: 0, smokeT: 0, beepT: 0, near: false, lowWarn: false };
  G.walkers.push(wk);
  return wk;
}
function walkerAlive(wk) { return !!wk && !wk.doom && !wk.spent && G.walkers && G.walkers.includes(wk); }

/* E: climb in or out */
function walkerInteract(p) {
  if (!G.walkers) return false;
  if (p.mech) { exitWalker(p, false); return true; }
  if (p.diveT > 0 || p.proneT > 0 || p.ragT > 0 || p.jumpT > 0) return false;
  let best = null, bd = (WALKER.r + 36) ** 2;
  for (const wk of G.walkers) if (wk.deploy <= 0 && walkerAlive(wk)) { const d = d2(p.x, p.y, wk.x, wk.y); if (d < bd) { bd = d; best = wk; } }
  if (!best) return false;
  if (!reachableSeat(p.x,p.y,best)) { msg('Boarding blocked. Approach the walker from another side.'); return true; }
  boardWalker(p, best);
  return true;
}
function boardWalker(p, wk) {
  seatReset(p); p.mech = wk; wk.pilot = true; p.x = wk.x; p.y = wk.y; p.r = WALKER.r; p.vx = p.vy = 0;
  p.reloadT = 0; p.sprint = false; p.diveT = p.proneT = p.jumpT = 0; p.swing = 0;
  wk.vx = wk.vy = 0; wk.fireT = 0.3;
  msg(walkerK(wk).online, '#4fc3ff');
  AU.play('mechboot');
  for (let i = 0; i < 6; i++) { const q = part(wk.x + rand(-14, 14), wk.y + rand(-14, 14), rand(-40, 40), rand(-40, 40), 0.8, 8, 'rgba(160,150,140,.35)', 0.92, 12); q.kind = 3; }
}
/* step out behind the torso (or wherever there is room); eject = thrown clear of a breached walker */
function exitWalker(p, eject) {
  const wk = p.mech; if (!wk) return false;
  const pos = findSeatExit(wk,wk.torsoA + Math.PI,44,eject);
  if (!pos) return false;
  seatReset(p); p.mech = null; p.r = 13; p.vx = p.vy = 0;
  wk.pilot = false; wk.vx = wk.vy = 0; wk.salvoN = 0;
  p.x = pos.x; p.y = pos.y;
  if (wk.ammo === 0 && wk.rockets === 0 && walkerK(wk).rockets) wk.spent = 5;
  if (eject) { p.inv = Math.max(p.inv, 0.6); for (let i = 0; i < 8; i++) { const q = part(p.x, p.y, rand(-90, 90), rand(-90, 90), 0.9, 8, 'rgba(150,130,110,.4)', 0.92, 14); q.kind = 3; } }
  AU.play('equip'); return true;
}
/* keys while piloting: E climbs out; kit keys do nothing (RMB or F fires rockets, read in walkerGuns) */
function walkerKey(code) {
  const p = G.player; if (!p || !p.mech) return false;
  if (code === 'KeyE') { exitWalker(p, false); return true; }
  return WALKER_SWALLOW.includes(code);
}

/* damage that would hit the pilot hits the walker (hurtPlayer routes here); parked walkers take blast damage via walkerBlast */
function walkerHurt(wk, dmg, quiet, sx, sy) {
  if (!walkerAlive(wk)) return;
  if (wk.K && wk.K.block && (dmg = wk.K.block(wk, dmg, quiet, sx, sy)) <= 0) return; // a raised shield (05g-vehicles)
  wk.hp -= dmg; wk.hitT = 0.12;
  if (wk.pilot) {
    const p = G.player; p.calmT = 0; G.lastHit = G.hitBy || 'the bugs';
    if (!quiet) { G.shake = Math.max(G.shake, clamp(2 + dmg * 0.12, 2, 8)); AU.play('ping'); }
    if (sx != null) { const h = HITDIR[hitIdx]; hitIdx = (hitIdx + 1) % HITDIR.length; h.ang = Math.atan2(sy - p.y, sx - p.x); h.t = 0.8; }
  }
  if (!quiet && sx != null) { const a = Math.atan2(sy - wk.y, sx - wk.x); burst(wk.x + Math.cos(a) * WALKER.r, wk.y + Math.sin(a) * WALKER.r, 4, '#ffd27a', 110, 0.25, 2); }
  if (wk.hp > 0 && wk.hp <= wk.maxHp * .55 && !wk.driveHit) {
    wk.driveHit = true;
    if (wk.pilot) msg('Leg actuator damaged · movement −15%', '#ffbd65');
  }
  if (wk.hp > 0 && wk.hp <= wk.maxHp * .3 && !wk.feedHit) {
    wk.feedHit = true;
    if (wk.pilot) msg(walkerK(wk).feedMsg || 'Feed damaged · slower cannon cycle', '#ffbd65');
  }
  if (!wk.lowWarn && wk.hp < wk.maxHp * 0.3 && wk.hp > 0) { wk.lowWarn = true; if (wk.pilot) { msg('Walker armour critical', '#ff9a3a'); AU.play('beep', 1); } }
  if (wk.hp <= 0) walkerDown(wk);
}
function walkerDown(wk) {
  wk.hp = 0; wk.doom = WALKER.doom;
  if (G.player.mech === wk) exitWalker(G.player, true);
  msg('Walker breached. Get clear!', '#ff5a3c'); AU.play('alarm', 0, wk.x, wk.y);
}
function walkerBlast(x, y, r, dmg) { // explode() hook: parked walkers take blast damage like a soldier would
  if (!G.walkers) return;
  for (const wk of G.walkers) {
    if (wk.pilot || !walkerAlive(wk)) continue;
    const d = Math.sqrt(d2(x, y, wk.x, wk.y));
    if (d < r + WALKER.r) walkerHurt(wk, dmg * (1 - 0.5 * d / (r + WALKER.r)) * 0.45, true);
  }
}

/* piloting: called from updatePlayer instead of the soldier's own movement and weapons */
function pilotWalker(p, dt) {
  const wk = p.mech, K = walkerK(wk);
  if (!walkerAlive(wk)) { p.mech = null; p.r = 13; return false; }
  p.hurtT = Math.max(0, p.hurtT - dt); p.meleeT = Math.max(0, p.meleeT - dt); p.swing = 0; p.climbT = 0;
  if (p.healT > 0) { p.healT -= dt; p.hp = Math.min(100, p.hp + 100 * dt); }
  p.stam = Math.min(1, p.stam + dt * 0.22); p.sprint = false; p.reloadT = 0;
  if (p.pack) updatePack(p, dt); // the guard dog keeps flying, the shield keeps charging
  // torso follows the mouse at a capped rate
  { const m = screenToWorld(mouse.sx, mouse.sy), want = Math.atan2(m.y - wk.y, m.x - wk.x); wk.torsoA += clamp(angDiff(wk.torsoA, want), -K.torsoTurn * dt, K.torsoTurn * dt); }
  p.ang = wk.torsoA;
  // legs: turn toward the stick (screen directions) quickly and walk that way
  let mx = 0, my = 0;
  const mu = CM.mute || {}, kd = k => keys[k] && !mu[k], typingArrows = G.menu.open && CM.via === 'arrows';
  if ((!G.menu.open || typingArrows) && !G.termPanel) {
    const ar = !typingArrows;
    if (kd('KeyW') || (ar && kd('ArrowUp'))) my -= 1; if (kd('KeyS') || (ar && kd('ArrowDown'))) my += 1;
    if (kd('KeyA') || (ar && kd('ArrowLeft'))) mx -= 1; if (kd('KeyD') || (ar && kd('ArrowRight'))) mx += 1;
    if (typingArrows) { mx *= 0.6; my *= 0.6; }
  }
  const len = Math.min(1, Math.hypot(mx, my)), la0 = wk.legA;
  let spd = 0;
  if (len > 0.1) { // top-down: the legs swing to face the stick (W up the screen...) and it walks that way; the torso aims with the mouse
    const dir = Math.atan2(my, mx);
    wk.legA += clamp(angDiff(wk.legA, dir), -K.legTurn * dt, K.legTurn * dt);
    const f = Math.max(0.35, Math.cos(angDiff(wk.legA, dir))); // a sharp turn slows it, but it never stalls
    spd = K.speed * (K.mul ? K.mul(wk) : 1) * (wk.driveHit ? .85 : 1) * f * len * (G.hz && G.hz.quake > 0 ? 0.7 : 1);
    if (G.world.h25) spd *= h25SlopeMul(wk.x, wk.y, mx, my); // 2.5D slopes (04m)
  }
  const k = 1 - Math.exp(-dt * 5), ox = wk.x, oy = wk.y;
  wk.vx = lerp(wk.vx, Math.cos(wk.legA) * spd, k); wk.vy = lerp(wk.vy, Math.sin(wk.legA) * spd, k);
  p.x = wk.x; p.y = wk.y;
  moveOnFoot(p,wk.vx*dt,wk.vy*dt,len > .1);
  wk.x = p.x; wk.y = p.y;
  p.vx = wk.vx; p.vy = wk.vy; // bugs lead their shots off this
  const moved = Math.hypot(wk.x - ox, wk.y - oy);
  walkerStride(wk, moved + Math.abs(angDiff(la0, wk.legA)) * 16, dt);
  p.walk += moved * 0.06;
  if (moved > 0.3) walkerCrush(wk);
  (K.guns || walkerGuns)(p, wk, dt);
  if (K.rockets && wk.ammo <= 0 && wk.rockets <= 0 && wk.salvoN <= 0 && !wk.dry) {
    wk.dry = true; if (exitWalker(p, false)) msg('Walker dry. Climbing out', '#9fb6c8');
  }
  return true;
}
function walkerStride(wk, dist, dt) {
  wk.mv = lerp(wk.mv, dist > 0.05 ? 1 : 0, 1 - Math.exp(-dt * 6));
  const s0 = wk.step; wk.step += dist / WALKER.stride;
  if (Math.floor(wk.step) !== Math.floor(s0)) walkerFootfall(wk, Math.floor(wk.step) % 2 ? -1 : 1);
}
/* a foot comes down: thud, camera bump, dust, a print in the ground, and small bugs under it are crushed */
function walkerFootfall(wk, side) {
  const ca = Math.cos(wk.legA), sa = Math.sin(wk.legA), fx = wk.x + ca * 18 - sa * side * 36, fy = wk.y + sa * 18 + ca * side * 36;
  AU.play('mechstep', 0, fx, fy);
  if (wk.pilot) { G.shake = Math.max(G.shake, 3); G.kick.x += ca * 0.6; G.kick.y += 1.4; }
  recordNoise(240, wk);
  for (let i = 0; i < 4; i++) { const q = part(fx + rand(-6, 6), fy + rand(-6, 6), rand(-50, 50), rand(-50, 50), 0.7, 6, 'rgba(150,130,110,.35)', 0.9, 12); q.kind = 3; }
  addScar({ x: fx, y: fy, r: 9, k: 8, rot: wk.legA, t0: G.t, c: G.world.pal.deco === 'frost' ? 'rgba(62,78,104,.55)' : 'rgba(26,16,8,.38)' });
  WK_HITS.length = 0;
  queryAliens(fx, fy, 22 + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp > 0 && a.emerge <= 0 && d2(a.x, a.y, fx, fy) < (20 + a.r) ** 2) WK_HITS.push(a); }
  for (const a of WK_HITS) walkerSquash(a, fx, fy);
}
function walkerCrush(wk) { // walking into small bugs flattens them
  const ca = Math.cos(wk.legA), sa = Math.sin(wk.legA);
  WK_HITS.length = 0;
  queryAliens(wk.x, wk.y, WALKER.r + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]]; if (a.hp <= 0 || a.emerge > 0 || a.r > 15) continue;
    const dx = a.x - wk.x, dy = a.y - wk.y;
    if (dx * dx + dy * dy < (WALKER.r * 0.85 + a.r * 0.4) ** 2 && dx * ca + dy * sa > -4) WK_HITS.push(a);
  }
  for (const a of WK_HITS) walkerSquash(a, wk.x, wk.y);
}
function walkerSquash(a, x, y) {
  const dx = a.x - x, dy = a.y - y, l = Math.hypot(dx, dy) || 1;
  if (a.r <= 15) { damageAlien(a, 500, dx / l * 150, dy / l * 150, false); if (a.hp <= 0) burst(a.x, a.y, 8, a.d.color, 120, 0.35, 3); }
  else { damageAlien(a, 25, dx / l * 120, dy / l * 120, true, 3); a.stun = Math.max(a.stun || 0, 0.2); }
}
function walkerGuns(p, wk, dt) {
  const K = walkerK(wk);
  wk.fireT -= dt; wk.salvoCd -= dt; wk.recC = Math.max(0, wk.recC - dt * 9); wk.recR = Math.max(0, wk.recR - dt * 6);
  const busy = G.menu.ready || G.menu.open || G.termPanel, ca = Math.cos(wk.torsoA), sa = Math.sin(wk.torsoA);
  const at = (ox, oy) => ({ x: wk.x + ca * ox - sa * oy, y: wk.y + sa * ox + ca * oy });
  const aimFrom = (m, maxD, spread) => {
    const t = aimPoint(maxD), a = Math.atan2(t.y - m.y, t.x - m.x);
    return wk.torsoA + clamp(angDiff(wk.torsoA, a), -.38, .38) + rand(-spread, spread);
  };
  // left arm: autocannon
  const trig = mouse.down && !mouse.consumed && !busy;
  if (K.spin) wk.spin = clamp((wk.spin || 0) + (trig && wk.ammo > 0 ? dt : -dt) / K.spin, 0, 1); // rotary arm: runs up before the first round
  if (trig && wk.fireT <= 0 && (!K.spin || wk.spin >= 1 || wk.ammo <= 0)) {
    if (wk.ammo > 0) {
      wk.ammo--; if (wk.ammo === (K.lowN || 20)) msg('Walker · ' + wk.ammo + ' rounds left', '#ffb351'); wk.fireT = (K.spin ? Math.max(wk.fireT, -dt) : 0) + K.rate * (wk.feedHit ? 1.25 : 1); wk.recC = 1;
      const m = at(58, -24), a = aimFrom(m, 700, K.spread || 0.03);
      const b = fireBullet(m.x, m.y, a, 1150, K.dmg, 0, K.range / 1150, null, '#ffd27a');
      if (b) { b.pen = K.pen || 3; b.pb = 40; }
      G.shots++;
      muzzleFx(m.x, m.y, a, true, null, 'b'); addLight(m.x, m.y, 230, '255,200,120', 0.06, V25.on ? 0.4 : 1.3);
      { const c = at(10, -24), ea = wk.torsoA - Math.PI / 2 + rand(-0.4, 0.4); brass(c.x, c.y, ea, 3.36); }
      { const kk = K.spin ? 0.4 : 1.4; G.shake = Math.max(G.shake, K.spin ? 1.2 : 2); G.kick.x -= ca * kk; G.kick.y -= sa * kk; } G.bloom = Math.min(14, G.bloom + 1.1);
      AU.play(K.sound || 'mechgun');
      recordNoise(520 * (hasModule('scramblers', 3) ? 0.7 : 1), wk);
    } else { AU.play('empty'); wk.fireT = 0.4; }
  }
  // right shoulder: rocket salvo (RMB or F), aimed live so a salvo can be swept
  const wantR = (mouse.rdown || keys.KeyF) && !busy;
  if (wantR && wk.salvoN <= 0 && wk.salvoCd <= 0) {
    if (wk.rockets > 0) wk.salvoN = Math.min(WALKER.salvo, wk.rockets), wk.salvoT = 0;
    else if (!wk.dryT || G.t > wk.dryT) { wk.dryT = G.t + 1; AU.play('empty'); }
  }
  if (wk.salvoN > 0 && (wk.salvoT -= dt) <= 0) {
    wk.salvoT = WALKER.gap; wk.salvoN--; wk.rockets--; if (wk.rockets === 0) msg('Walker · rockets empty', '#ffb351'); wk.tube = (wk.tube + 1) % 4; wk.recR = 1;
    const m = at(28, wk.tube % 2 ? 30 : 20), a = aimFrom(m, 650, 0.06);
    const b = fireBullet(m.x, m.y, a, 640, 0, 0, 1.05, WALKER.blast, '#ff8a3a');
    armAt(b, m.x, m.y, WALKER.blast.r + 40, 650); // the salvo bursts round the crosshair (04-entities)
    if (b) { b.pen = 4; b.impact = WALKER.impact; b.ff = 0.35; b.src = 'your own walker rockets'; }
    G.shots++;
    for (let i = 0; i < 4; i++) { const q = part(m.x - ca * 26, m.y - sa * 26, -ca * rand(60, 140) + rand(-30, 30), -sa * rand(60, 140) + rand(-30, 30), 0.6, 8, 'rgba(200,200,200,.45)', 0.9, 14); q.kind = 3; }
    addLight(m.x, m.y, 200, '255,170,90', 0.1, V25.on ? 0.4 : 1.2);
    G.shake = Math.max(G.shake, 4); G.kick.x -= ca * 2.5; G.kick.y -= sa * 2.5;
    AU.play('rocket');
    recordNoise(520, wk);
    if (wk.salvoN <= 0) wk.salvoCd = WALKER.salvoCd;
  }
}

/* every frame (from updateCallins): unfold after landing, idle legs, damage smoke, breach countdown, powered-down walkers */
function updateWalkers(dt) {
  if (!G.walkers) return;
  const p = G.player;
  for (let i = G.walkers.length - 1; i >= 0; i--) {
    const wk = G.walkers[i];
    wk.hitT = Math.max(0, wk.hitT - dt);
    if (wk.deploy > 0) { wk.deploy -= dt; if (wk.deploy <= 0) { AU.play('mechstep', 0, wk.x, wk.y); G.shake = Math.max(G.shake, 2); } }
    if (wk.K && wk.K.tick) wk.K.tick(wk, dt);
    if (!wk.pilot) { if (wk.spin) wk.spin = Math.max(0, wk.spin - dt); wk.mv = lerp(wk.mv, 0, 1 - Math.exp(-dt * 4)); wk.recC = Math.max(0, wk.recC - dt * 9); wk.recR = Math.max(0, wk.recR - dt * 6); }
    wk.near = !p.dead && !p.mech && p.dropT <= 0 && wk.deploy <= 0 && walkerAlive(wk) && d2(p.x, p.y, wk.x, wk.y) < (WALKER.r + 36) ** 2;
    wk.smokeT -= dt;
    if (wk.doom > 0) { // breached: sparks, smoke and a fast beep, then it goes up
      wk.doom -= dt; wk.beepT -= dt;
      if (wk.beepT <= 0) { wk.beepT = wk.doom < 0.8 ? 0.12 : 0.3; AU.play('beep', 1, wk.x, wk.y); }
      if (Math.random() < dt * 30) part(wk.x + rand(-16, 16), wk.y + rand(-16, 16), rand(-120, 120), rand(-120, 120), 0.3, 2, Math.random() < 0.5 ? '#ffd27a' : '#fff', 0.85);
      if (wk.smokeT <= 0) { wk.smokeT = 0.05; const q = part(wk.x + rand(-10, 10), wk.y + rand(-10, 10), G.wind.x * 2 + rand(-10, 10), -rand(30, 60), 1.4, 10, 'rgba(30,26,24,.5)', 0.97, 22); q.kind = 3; }
      if (wk.doom <= 0) {
        G.walkers.splice(i, 1);
        G.blastSrc = 'a walker blowing up'; fx2Kind('c'); explode(wk.x, wk.y, 95, 260, true); G.blastSrc = null;
        G.fires.push({ x: wk.x, y: wk.y, r: 40, life: 5, max: 5 });
        for (let k = 0; k < 10; k++) { const a = Math.random() * TAU, s = rand(120, 260), q = part(wk.x, wk.y, Math.cos(a) * s, Math.sin(a) * s, 1.2, rand(3, 5), '#3a3c40', 0.9); q.kind = 1; q.h = 4; q.vh = rand(80, 160); }
      }
      continue;
    }
    if (wk.spent > 0) { // out of ammo: powers down and is lifted away (smoke puff)
      wk.spent -= dt;
      if (wk.spent <= 0) { G.walkers.splice(i, 1); for (let k = 0; k < 12; k++) { const q = part(wk.x + rand(-18, 18), wk.y + rand(-18, 18), rand(-60, 60), rand(-60, 60), 1.2, 12, 'rgba(160,150,140,.4)', 0.94, 18); q.kind = 3; } AU.play('equip', 0, wk.x, wk.y); }
      continue;
    }
    if (wk.hp < wk.maxHp * 0.4 && wk.smokeT <= 0) { wk.smokeT = wk.hp < wk.maxHp * 0.2 ? 0.08 : 0.18; const q = part(wk.x - Math.cos(wk.torsoA) * 14 + rand(-6, 6), wk.y - Math.sin(wk.torsoA) * 14 + rand(-6, 6), G.wind.x * 2 + rand(-8, 8), -rand(20, 40), 1.6, 7, 'rgba(40,36,34,.4)', 0.97, 16); q.kind = 3; }
  }
}

/* ---------- drawing ---------- */
function drawWalkers(vis) { if (G.walkers) for (const wk of G.walkers) if (!wk.pilot && vis(wk.x, wk.y, 70)) v25Put(drawWalker, wk); }
function drawWalker(wk) {
  if (V25.on && pl25Hook(pl25Walker, wk)) return; // 2.5D (07p-machines25)
  const t = G.t, dep = wk.deploy > 0 ? 1 - wk.deploy : 1, e = 1 - (1 - dep) * (1 - dep), sc = (0.72 + 0.28 * e) * 1.25; // drawn bigger than the hitbox, like the soldier
  const dark = wk.doom > 0 || wk.spent > 0, flash = wk.hitT > 0 ? wk.hitT / 0.12 : 0;
  if (!paintWalker(wk)) { // painted art (07j) or the procedural walker
  ctx.save(); ctx.translate(wk.x, wk.y);
  if (wk.pilot) { ctx.strokeStyle = 'rgba(255,210,60,.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, 3, 40, 34, 0, 0, TAU); ctx.stroke(); } // ground ring: you are here
  bugCheck(); ctx.globalAlpha = 0.9; ctx.drawImage(BUG_SPR.shadow, -38 * sc + 6, -32 * sc + 8, 80 * sc, 68 * sc); ctx.globalAlpha = 1; // soft contact shadow
  ctx.scale(sc, sc); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // legs (leg frame): reverse-knee struts, three-toed feet; the swinging foot lifts and moves forward
  ctx.save(); ctx.rotate(wk.legA);
  const ph = ((wk.step % 2) + 2) % 2, S = 16 * wk.mv;
  for (const side of [-1, 1]) {
    const sw = side < 0 ? ph < 1 : ph >= 1, f = ph % 1, rest = side * 8 * (1 - wk.mv), off = (sw ? lerp(-S, S, f) : lerp(S, -S, f)) + rest, lift = sw ? Math.sin(f * Math.PI) * wk.mv : 0; // standing: one foot ahead, one behind
    const fy = side * 30, ky = side * 33, kx = off * 0.5 - 8 + lift * 2; // wide stance: the legs show outside the arms
    if (lift > 0.05) { ctx.fillStyle = 'rgba(0,0,0,' + 0.25 * lift + ')'; ctx.beginPath(); ctx.ellipse(off + 3, fy + 4, 9, 6, 0, 0, TAU); ctx.fill(); }
    for (let pass = 0; pass < 2; pass++) { // strut: hip → knee → foot
      ctx.strokeStyle = pass ? '#5a6068' : '#1c1f23'; ctx.lineWidth = pass ? 2 : 7;
      ctx.beginPath(); ctx.moveTo(-1, side * 10); ctx.lineTo(kx, ky); ctx.lineTo(off, fy); ctx.stroke();
    }
    ctx.fillStyle = '#2c3036'; ctx.beginPath(); ctx.arc(kx, ky, 4.2, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(200,210,220,.3)'; ctx.beginPath(); ctx.arc(kx - 1, ky - 1, 1.6, 0, TAU); ctx.fill(); // knee actuator
    ctx.save(); ctx.translate(off, fy - lift * 3); ctx.scale(1 + lift * 0.18, 1 + lift * 0.18);
    ctx.fillStyle = '#23262b'; ctx.beginPath(); ctx.moveTo(-7, -5); ctx.lineTo(4, -6); ctx.lineTo(11, -7); ctx.lineTo(12, -4); ctx.lineTo(7, -1); ctx.lineTo(13, 0); ctx.lineTo(7, 1); ctx.lineTo(12, 4); ctx.lineTo(11, 7); ctx.lineTo(4, 6); ctx.lineTo(-7, 5); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(197,214,226,.25)'; ctx.lineWidth = 1; ctx.stroke(); ctx.fillStyle = 'rgba(170,180,190,.28)'; ctx.fillRect(-5, -4.5, 9, 2);
    ctx.restore();
  }
  { const g = metalFill(-10, -12, 8, 12, '#4a5058', '#30353b', '#1a1d21'); ctx.fillStyle = g; ctx.beginPath(); ctx.rect(-10, -13, 18, 26); ctx.fill(); ctx.strokeStyle = 'rgba(197,214,226,.25)'; ctx.lineWidth = 1; ctx.stroke(); } // hip block
  ctx.restore();
  // torso (torso frame, x = forward)
  ctx.rotate(wk.torsoA);
  const ra = wk.torsoA, lx = LIGHT_X * Math.cos(ra) + LIGHT_Y * Math.sin(ra), ly = LIGHT_Y * Math.cos(ra) - LIGHT_X * Math.sin(ra);
  const M = (x0, y0, w, h) => metalFill(x0 + w / 2 + lx * w / 2, y0 + h / 2 + ly * h / 2, x0 + w / 2 - lx * w / 2, y0 + h / 2 - ly * h / 2, '#a8aeb6', '#5c6168', '#2a2d32');
  ctx.strokeStyle = 'rgba(197,214,226,.25)'; ctx.lineWidth = 1.2;
  if (wk.K && wk.K.top) wk.K.top(wk, dark); else {
  // left arm: autocannon (recoils along the barrel)
  { const rc = wk.recC * 5;
    ctx.fillStyle = '#16191d'; ctx.fillRect(12 - rc, -21.5, 32, 5); ctx.fillStyle = 'rgba(190,200,210,.4)'; ctx.fillRect(13 - rc, -21.4, 30, 1);
    ctx.fillStyle = '#0d0e10'; ctx.fillRect(41 - rc, -23, 7, 8); ctx.fillStyle = '#3a3f45'; ctx.fillRect(43 - rc, -23, 1.4, 8); ctx.fillRect(45.5 - rc, -23, 1.4, 8); // muzzle brake
    ctx.fillStyle = M(-6, -27, 20, 14); ctx.beginPath(); ctx.rect(-6 - rc * 0.4, -27, 20, 14); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#2a2e34'; ctx.fillRect(-4 - rc * 0.4, -14, 12, 3); // belt feed
    if (wk.recC > 0.5) { const go = ctx.globalCompositeOperation, fl = 8 + Math.random() * 8; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,200,100,' + wk.recC * 0.9 + ')';
      ctx.beginPath(); ctx.moveTo(48, -22); ctx.lineTo(48 + fl, -19); ctx.lineTo(48, -16); ctx.lineTo(51, -12); ctx.lineTo(50, -19); ctx.lineTo(51, -26); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = go; } }
  // right shoulder: rocket pod, four tubes, loaded noses glow orange
  { const rc = wk.recR * 2.5;
    ctx.fillStyle = M(-10, 11, 30, 18); ctx.beginPath(); ctx.rect(-10 - rc, 11, 30, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f2c230'; ctx.fillRect(-8 - rc, 11.5, 3, 17); ctx.fillStyle = '#16181b'; for (let k = 0; k < 4; k++) ctx.fillRect(-8 - rc, 13 + k * 4, 3, 1.6); // hazard band
    const loaded = Math.max(0, Math.min(4, wk.rockets - (wk.salvoN > 0 ? 0 : 0)));
    for (let k = 0; k < 4; k++) { const ty = 14.5 + (k % 2) * 8, tx = k < 2 ? 2 : 10;
      ctx.fillStyle = '#0c0d0f'; ctx.beginPath(); ctx.arc(tx - rc, ty, 3.1, 0, TAU); ctx.fill();
      if (k < loaded && !dark) { ctx.fillStyle = '#ff8a3a'; ctx.beginPath(); ctx.arc(tx - rc + 0.6, ty, 1.7, 0, TAU); ctx.fill(); } }
    ctx.fillStyle = '#1a1c20'; ctx.fillRect(18 - rc, 12, 3, 16); }
  }
  // hull: angular khaki armour with a lit edge, side plates and seams
  ctx.beginPath(); ctx.moveTo(24, -10); ctx.lineTo(28, 0); ctx.lineTo(24, 10); ctx.lineTo(8, 16); ctx.lineTo(-12, 15); ctx.lineTo(-19, 8); ctx.lineTo(-19, -8); ctx.lineTo(-12, -15); ctx.lineTo(8, -16); ctx.closePath();
  { const g = ctx.createLinearGradient(lx * 22, ly * 18, -lx * 22, -ly * 18); g.addColorStop(0, dark ? '#5a5648' : '#b4ae8c'); g.addColorStop(0.45, dark ? '#46433a' : '#8f8a6e'); g.addColorStop(1, dark ? '#2a2822' : '#5a5644'); ctx.fillStyle = g; }
  ctx.fill(); soldierLit(4, 0, 24, 16, lx, ly, 0.45); ctx.strokeStyle = 'rgba(197,214,226,.25)'; ctx.lineWidth = 1.4; ctx.stroke();
  if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + 0.45 * flash + ')'; ctx.fill(); }
  if (wk.doom > 0 && Math.sin(t * 30) > 0) { ctx.fillStyle = 'rgba(255,60,30,.35)'; ctx.fill(); }
  ctx.strokeStyle = 'rgba(197,214,226,.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-6, -15); ctx.lineTo(-8, 15); ctx.moveTo(8, -16); ctx.lineTo(6, -9); ctx.moveTo(8, 16); ctx.lineTo(6, 9); ctx.stroke(); // panel seams
  ctx.strokeStyle = 'rgba(255,250,230,.22)'; ctx.beginPath(); ctx.moveTo(-12, -14.5); ctx.lineTo(8, -15.5); ctx.lineTo(24, -9.5); ctx.stroke(); // lit top edge
  // back: twin exhaust vents, antenna whip, Liberty chevrons
  ctx.fillStyle = '#1a1d21'; ctx.fillRect(-20, -7, 4, 5); ctx.fillRect(-20, 2, 4, 5); ctx.fillStyle = dark ? '#3a2010' : 'rgba(255,140,60,' + (0.35 + 0.25 * Math.sin(t * 6)) + ')'; ctx.fillRect(-20.5, -6, 1.5, 3); ctx.fillRect(-20.5, 3, 1.5, 3);
  { const sw = Math.sin(t * 2.5 + wk.step * 3) * 3; ctx.strokeStyle = '#15171a'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(-14, -11); ctx.quadraticCurveTo(-22, -15 + sw, -32 + sw, -19); ctx.stroke(); }
  ctx.fillStyle = '#f2c230'; for (let k = 0; k < 3; k++) { const o = -12 + k * 3.2; ctx.beginPath(); ctx.moveTo(o + 2.6, 0); ctx.lineTo(o - 1, -4 + k * 0.6); ctx.lineTo(o + 0.2, 0); ctx.lineTo(o - 1, 4 - k * 0.6); ctx.closePath(); ctx.fill(); }
  // cockpit canopy: dark glass, a glowing visor strip when someone is inside
  ctx.beginPath(); ctx.moveTo(21, -7); ctx.lineTo(25, 0); ctx.lineTo(21, 7); ctx.lineTo(11, 8); ctx.lineTo(8, 0); ctx.lineTo(11, -8); ctx.closePath();
  { const g = ctx.createLinearGradient(8 + lx * 6, ly * 6, 24 - lx * 6, -ly * 6); g.addColorStop(0, '#2f6a78'); g.addColorStop(1, '#0f2228'); ctx.fillStyle = g; } ctx.fill(); ctx.strokeStyle = 'rgba(197,214,226,.25)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = wk.pilot ? '#8ff4ff' : dark ? '#1a2a2e' : 'rgba(120,200,220,' + (0.25 + 0.2 * Math.sin(t * 2)) + ')'; ctx.fillRect(18, -5, 2.4, 10);
  ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.beginPath(); ctx.moveTo(12, -6); ctx.lineTo(17, -6); ctx.lineTo(13, -2); ctx.closePath(); ctx.fill(); // glint
  ctx.fillStyle = (Math.sin(t * 3) > 0.5) ? (wk.pilot ? '#7dff5a' : '#ffd23c') : '#2a3a1a'; ctx.fillRect(-4, -12, 2, 2); // status blink
  ctx.restore();
  }
  if (wk.pilot) { // laser sight from the cannon to the aim point
    const ca = Math.cos(wk.torsoA), sa = Math.sin(wk.torsoA), mx = wk.x + ca * 60 + sa * 24, my = wk.y + sa * 60 - ca * 24, tp = aimPoint(700);
    const gr = ctx.createLinearGradient(mx, my, tp.x, tp.y); gr.addColorStop(0, 'rgba(255,60,40,.35)'); gr.addColorStop(0.7, 'rgba(255,60,40,.3)'); gr.addColorStop(1, 'rgba(255,60,40,0)');
    ctx.strokeStyle = gr; ctx.lineWidth = 1.2 / SCALE; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(tp.x, tp.y); ctx.stroke();
    ctx.fillStyle = 'rgba(255,70,50,.85)'; ctx.beginPath(); ctx.arc(tp.x, tp.y, 3.6 / SCALE, 0, TAU); ctx.fill();
  } else if (wk.deploy <= 0 && !dark) { // parked: armour and ammo bars, a prompt when you are close
    const p = G.player, close = !p.dead && d2(p.x, p.y, wk.x, wk.y) < 220 * 220;
    if (close) {
      bar(wk.x, wk.y - 56, 44, wk.hp / wk.maxHp, wk.hp < wk.maxHp * 0.3 ? '#ff5a3c' : '#4fc3ff');
      ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(wk.x - 22, wk.y - 50, 44, 3); ctx.fillStyle = '#ffd27a'; ctx.fillRect(wk.x - 21, wk.y - 49.5, 42 * clamp(wk.ammo / walkerK(wk).ammo, 0, 1), 2);
      ctx.fillStyle = '#bfe8ff'; ctx.font = 'bold 11px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center';
      const lb = walkerK(wk).label + (wk.near ? ' ' + usePrompt() + ' BOARD' : ''); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineJoin = 'round'; ctx.strokeText(lb, wk.x, wk.y - 62); ctx.fillText(lb, wk.x, wk.y - 62);
    }
  }
}
function walkerLights(L, E) {
  if (!G.walkers) return;
  const t = G.t, leave = G.shuttle && G.shuttle.state === 'leave';
  for (const wk of G.walkers) {
    if (wk.pilot && leave) continue;
    const ca = Math.cos(wk.torsoA), sa = Math.sin(wk.torsoA);
    if (wk.doom > 0) { L(wk.x, wk.y, 140, '255,70,40', 0.5 + 0.4 * Math.sin(t * 30)); E(wk.x, wk.y + mc25Up(wk.x, wk.y, 85), 20, '255,90,50', 0.9); continue; }
    if (wk.spent > 0) continue;
    E(wk.x + ca * 24, wk.y + sa * 24 + mc25Up(wk.x, wk.y, 97), 11, '140,240,255', wk.pilot ? 0.9 : 0.35); // visor strip
    E(wk.x - ca * 25, wk.y - sa * 25 + mc25Up(wk.x, wk.y, 106), 9, '255,140,60', 0.5); // exhausts
    if (!wk.pilot) L(wk.x, wk.y, 90, '120,200,255', 0.25);
    if (wk.recC > 0.5) E(wk.x + ca * 62 + sa * 24, wk.y + sa * 62 - ca * 24 + mc25Up(wk.x, wk.y, 80), 18, '255,200,110', wk.recC);
  }
}
