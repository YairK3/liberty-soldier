/* ===================== Dustjack rover: a drivable recon buggy (stratagem pod, E to get in or out, mouse-aimed roof gun) =====================
   Loaded after 05b-walker. Hooks: hurtPlayer / killPlayer / updatePlayer / sightRange / explode (04-entities), pod landing,
   pod pick-ups, interact and updateCallins (05-callins), startMission (06-mission), black box / cell pick-ups (06-mission, 06b),
   renderLighting (08-fx), zoom, draw, drawPlayer, minimap and tactical map (09-render), the weapon panel (10-hud), keys,
   middle mouse and footsteps (11-main), tyre marks (stampScar kind 9, 07-art), sounds in 01a-audio. While driving, p.car = the rover. */
const ROVER = {
  hp: 650, r: 17, half: 15, // two collision circles of r 17, 15 ahead of and behind the centre; drawn about 70 × 42
  accel: 360, maxSpd: 400, rev: 170, brake: 900, roll: 120, // units/s and units/s²
  turn: 5.2, turnSpd: 150, grip: 7, slide: 1.4, ice: 0.55, // heading rad/s (a bit slower from a stop); lateral grip, Shift handbrake, frost worlds
  gun: { rate: 0.075, dmg: 28, pen: 2, speed: 1150, range: 640, turn: 7, heat: 4, cool: 0.6, lock: 2.2 }, // roof gun: 4 s of fire to overheat
  ram: 110, // below this speed bugs are just shoved aside
  expose: 0.2, // share of the hits on the rover that reach the driver (open top)
  crash: 170, // rock impacts faster than this dent the rover
  blast: { r: 95, dmg: 240 },
  board: 52, // E reach from the centre
};
ROVER.label = 'DUSTJACK'; ROVER.name = 'Rover'; ROVER.go = 'Dustjack: WASD drive (screen directions), Shift drift, E out';
/* other vehicles you ride are rovers with their own stats (05g-vehicles.js): c.K. Extra fields: step(c, mx, my, shift, dt) instead of roverStep, fire(p, c, dt)
   instead of roverGun, fixed = the guns point where the nose does, over = rocks up to this size pass under it, hover = no wheels, throwAt = a crash this fast
   throws you off, draw/lights/hud, ramMul, ramSelf, vol, noise */
function roverK(c) { return c.K || ROVER; }
const ROVER_SWALLOW = ['KeyR', 'KeyG', 'KeyV', 'KeyC', 'ControlLeft', 'ControlRight', 'Digit1', 'Digit2', 'Digit3', 'KeyQ', 'KeyX']; // no reloads, grenades, melee, dives, swaps or packs at the wheel (stims and stratagems work)
const RV_HITS = [];

{ // the stratagem: after the walker in the loadout picker; own code (no code may be a prefix of another)
  const RC = { id: 'rover', name: 'Dustjack Rover', code: 'LDUDR', cd: 150, delay: 1.5, kind: 'pod', pod: 'rover', icon: 'rover', cat: 'weapon', uses: 3, tint: '#4fc3ff', desc: 'E to drive · roof gun' };
  const at = CALLINS.findIndex(c => c.id === 'walker');
  CALLINS.splice(at < 0 ? CALLINS.length - 1 : at + 1, 0, RC);
  CALLIN_BY_ID.rover = RC;
  for (const c of CALLINS) if (c !== RC && (c.code.startsWith(RC.code) || RC.code.startsWith(c.code))) console.warn('Stratagem code clash:', c.id, 'rover');
  UNLOCK_COST.rover = { c: 8, r: 1 };
}

function roverReset() { G.rovers = []; roverIcons(); }
function spawnRover(x, y, K) {
  K = K || vehPick('rover', ROVER);
  const p = G.player, a = p && !p.dead ? Math.atan2(p.y - y, p.x - x) + Math.PI / 2 : -Math.PI / 2; // lands side-on to you
  const c = { x, y, a, vx: 0, vy: 0, steer: 0, K, hp: K.hp, maxHp: K.hp, gunA: a, heat: 0, hot: 0, fireT: 0, rec: 0, roll: 0, deploy: 1, driver: false, near: false,
    hitT: 0, smokeT: 0, skidT: 0, crashT: 0, ramT: 0, thr: 0, slip: 0, rpm: 0, lowWarn: false, dead: false };
  G.rovers.push(c);
  return c;
}
function roverAlive(c) { return !!c && !c.dead && !!G.rovers && G.rovers.includes(c); }
function roverSpeed(c) { return Math.hypot(c.vx, c.vy); }

/* E: get in (standing next to a stopped rover) or out */
function roverInteract(p) {
  if (!G.rovers) return false;
  if (p.car) { exitRover(p, false); return true; }
  if (p.mech || p.diveT > 0 || p.proneT > 0 || p.ragT > 0 || p.jumpT > 0 || carrying()) return false;
  let best = null, bd = ROVER.board ** 2;
  for (const c of G.rovers) if (c.deploy <= 0 && roverAlive(c) && roverSpeed(c) < 90) { const d = d2(p.x, p.y, c.x, c.y); if (d < bd) { bd = d; best = c; } }
  if (!best) return false;
  if (!reachableSeat(p.x,p.y,best)) { msg('Boarding blocked. Approach the ' + roverK(best).name.toLowerCase() + ' from another side.'); return true; }
  boardRover(p, best);
  return true;
}
function boardRover(p, c) {
  seatReset(p); p.car = c; c.driver = true; p.x = c.x; p.y = c.y; p.r = roverK(c).r; p.vx = c.vx; p.vy = c.vy;
  p.reloadT = 0; p.sprint = false; p.diveT = p.proneT = p.jumpT = 0; p.swing = 0;
  c.fireT = 0.3; c.gunA = p.ang;
  msg(roverK(c).go, '#4fc3ff');
  AU.play(roverK(c).start || 'roverstart', 0, c.x, c.y);
}
/* climb out on the left (or wherever there is room); eject = thrown clear of a wreck */
function exitRover(p, eject) {
  const c = p.car; if (!c) return false;
  const pos = findSeatExit(c,c.a - Math.PI / 2,44,eject);
  if (!pos) return false;
  seatReset(p); p.car = null; p.r = 13;
  c.driver = false; c.stuckT = 0;
  p.x = pos.x; p.y = pos.y;
  p.vx = c.vx * .3; p.vy = c.vy * .3;
  if (eject) { p.inv = Math.max(p.inv, 0.25); for (let i = 0; i < 8; i++) { const q = part(p.x, p.y, rand(-90, 90), rand(-90, 90), 0.9, 8, 'rgba(150,130,110,.4)', 0.92, 14); q.kind = 3; } }
  AU.play('equip'); return true;
}
/* keys at the wheel: E gets out; kit keys do nothing */
function roverKey(code) {
  const p = G.player; if (!p || !p.car) return false;
  if (code === 'KeyE') { exitRover(p, false); return true; }
  return ROVER_SWALLOW.includes(code);
}

/* hits on the driver land on the rover (hurtPlayer routes here); returns the share that still reaches the driver */
function roverHurt(c, dmg, quiet, sx, sy) {
  if (!roverAlive(c)) return dmg;
  c.hp -= dmg; c.hitT = 0.12;
  if (!quiet && sx != null) { const a = Math.atan2(sy - c.y, sx - c.x); burst(c.x + Math.cos(a) * 18, c.y + Math.sin(a) * 18, 4, '#ffd27a', 110, 0.25, 2); if (c.driver) AU.play('ping'); }
  if (!c.lowWarn && c.hp < c.maxHp * 0.3 && c.hp > 0) { c.lowWarn = true; if (c.driver) { msg(roverK(c).name + ' badly damaged', '#ff9a3a'); AU.play('beep', 1); } }
  if (c.hp <= 0) { roverDown(c); return 0; }
  return dmg * roverK(c).expose;
}
/* wrecked: the driver is thrown out, then the fuel goes up (the blast still reaches him at the edge) */
function roverDown(c) {
  if (c.dead) return;
  c.dead = true; c.hp = 0;
  const p = G.player;
  if (p.car === c) { exitRover(p, true); if (roverK(c).throwAt) roverFling(p, c.vx, c.vy); }
  msg(roverK(c).name + ' destroyed!', '#ff5a3c');
  c.boom = true; // the blast goes off in updateRovers (it may be wrecked mid-way through a NEAR loop)
}
function roverBoom(c) {
  const K = roverK(c);
  G.blastSrc = 'a ' + K.name.toLowerCase() + ' blowing up'; fx2Kind('c'); explode(c.x, c.y, K.blast.r, K.blast.dmg, true); G.blastSrc = null;
  G.fires.push({ x: c.x, y: c.y, r: K.hover ? 24 : 38, life: K.hover ? 3 : 6, max: K.hover ? 3 : 6 });
  if (!K.hover) for (let k = 0; k < 4; k++) { const a = c.a + k * Math.PI / 2 + 0.6, s = rand(140, 240), q = part(c.x, c.y, Math.cos(a) * s, Math.sin(a) * s, 1.4, 5, '#1c1d20', 0.9); q.kind = 1; q.h = 4; q.vh = rand(120, 200); } // the wheels fly off
  for (let k = 0; k < 8; k++) { const a = Math.random() * TAU, s = rand(100, 240), q = part(c.x, c.y, Math.cos(a) * s, Math.sin(a) * s, 1.2, rand(3, 5), '#8a7448', 0.9); q.kind = 1; q.h = 4; q.vh = rand(80, 160); }
  addScar({ x: c.x, y: c.y, r: 30, k: 2, t0: G.t });
}
function roverBlast(x, y, r, dmg) { // explode() hook: empty rovers take blast damage like a soldier would
  if (!G.rovers) return;
  for (let i = G.rovers.length - 1; i >= 0; i--) {
    const c = G.rovers[i]; if (c.driver || c.dead) continue;
    const d = Math.sqrt(d2(x, y, c.x, c.y));
    if (d < r + 20) roverHurt(c, dmg * (1 - 0.5 * d / (r + 20)) * 0.45, true);
  }
}

/* ---------- physics (pure: tested in logic.mjs) ----------
   Top-down arcade steering: mx, my = the stick in screen directions (W up the screen, D right...). The rover turns toward the
   stick, always drives toward it (pushing the opposite way is a U-turn, not a reverse) and slows a little while the nose is off.
   Sideways speed bleeds off by grip (Shift = handbrake: less grip, so it drifts through the turn). */
function roverStep(c, mx, my, hand, dt, gripMul) {
  const len = Math.min(1, Math.hypot(mx, my));
  let mode = 'coast', align = 1;
  if (len > 0.1) {
    const dir = Math.atan2(my, mx), d = angDiff(c.a, dir), off = Math.abs(d), vf0 = c.vx * Math.cos(c.a) + c.vy * Math.sin(c.a);
    mode = 'go'; align = clamp(1 - off / 2.2, 0.3, 1); // a sharp turn eases off the throttle
    const k = clamp(0.55 + Math.abs(vf0) / ROVER.turnSpd, 0.55, 1) * (hand ? 1.5 : 1); // can pivot a little from a stop, quicker while rolling
    c.a += clamp(d, -ROVER.turn * k * dt, ROVER.turn * k * dt);
    c.steer = lerp(c.steer, clamp(d, -0.5, 0.5), 1 - Math.exp(-dt * 10));
  } else c.steer = lerp(c.steer, 0, 1 - Math.exp(-dt * 6));
  const ca = Math.cos(c.a), sa = Math.sin(c.a);
  let vf = c.vx * ca + c.vy * sa, vr = -c.vx * sa + c.vy * ca; // the old velocity in the new heading: what's left over sideways is the drift
  const toward = (v, t, r) => v < t ? Math.min(t, v + r) : Math.max(t, v - r);
  if (mode === 'go') { const top = ROVER.maxSpd * len * align; vf = vf < 0 ? vf + ROVER.brake * dt : vf < top ? Math.min(top, vf + ROVER.accel * len * dt * (1 - 0.5 * vf / ROVER.maxSpd)) : toward(vf, top, ROVER.brake * 0.5 * dt); }
  else vf = toward(vf, 0, ROVER.roll * dt);
  // With no steering input the handbrake stops the car. With a turn it keeps the drift.
  if (hand) vf = toward(vf, 0, ROVER.brake * (len > .1 ? .3 : 1) * dt);
  vr *= Math.exp(-(hand ? ROVER.slide : ROVER.grip) * (gripMul || 1) * dt);
  c.vx = ca * vf - sa * vr; c.vy = sa * vf + ca * vr;
  c.thr = mode === 'go' ? len : 0; c.slip = Math.abs(vr);
  return mode;
}
/* rocks: two circles along the body; a hard hit bounces the rover off and dents it. Returns the impact speed (0 = none) */
function roverCollide(c) {
  const K = roverK(c), over = K.over || 24;
  let hit = 0, nx = 0, ny = 0;
  const ca = Math.cos(c.a), sa = Math.sin(c.a);
  for (const s of [1, -1]) {
    const cx = c.x + ca * K.half * s, cy = c.y + sa * K.half * s, list = rocksAt(cx, cy);
    for (let i = 0; i < list.length; i++) {
      const rk = list[i], dx = cx - rk.x, dy = cy - rk.y, rr = rk.r * 0.95 + K.r, dd = dx * dx + dy * dy;
      if (dd >= rr * rr) continue;
      // The two smallest rubble sizes fit under the chassis. Gates are always solid.
      if (!rk.gate && !rk.dress && rk.r <= over) { if (K.hover) c.lift = Math.max(c.lift || 0, Math.min(1, 1.6 * (1 - Math.sqrt(dd) / rr)) * rk.r); else { c.vx *= .994; c.vy *= .994; } continue; }
      const d = Math.sqrt(dd), ux = d ? dx / d : -ca * s, uy = d ? dy / d : -sa * s, push = rr - d;
      c.x += ux * push; c.y += uy * push;
      const vn = c.vx * ux + c.vy * uy;
      if (vn < 0) { hit = Math.max(hit, -vn); nx = ux; ny = uy; c.vx -= vn * ux * 1.35; c.vy -= vn * uy * 1.35; c.vx *= 0.8; c.vy *= 0.8; } // bounce off, lose speed
    }
    if (G.world.h25) { const v = h25RoverHit(c, c.x + ca * K.half * s, c.y + sa * K.half * s); if (v > hit) { hit = v; nx = HIT25.nx; ny = HIT25.ny; } } // 2.5D cliffs (04m)
  }
  const W = G.world, m = 380; c.x = clamp(c.x, K.r - m, W.W - K.r + m); c.y = clamp(c.y, K.r - m, W.H - K.r + m);
  if (hit > 60 && c.crashT <= 0) {
    c.crashT = 0.25;
    const k = clamp(hit / ROVER.maxSpd, 0, 1);
    AU.play('crash', k, c.x, c.y);
    burst(c.x - nx * 24, c.y - ny * 24, 6 + (k * 10 | 0), '#ffd27a', 160, 0.3, 2);
    if (c.driver) { G.shake = Math.max(G.shake, 3 + k * 10); G.kick.x += nx * 4 * k; G.kick.y += ny * 4 * k; }
    if (hit > K.crash) { const dmg = (hit - K.crash) * 0.45; c.hp -= dmg; c.hitT = 0.12; if (c.driver) { const p = G.player; G.hitBy = 'a ' + K.name.toLowerCase() + ' crash'; hurtPlayerRaw(dmg * 0.15); G.hitBy = null; } if (c.hp <= 0) roverDown(c); else if (K.throwAt && hit > K.throwAt) roverThrow(c, nx, ny, hit); }
  }
  return hit;
}
/* a light vehicle that stops dead throws its rider: flung on the way he was going, winded and hurt */
function roverThrow(c, nx, ny, hit) {
  const p = G.player; if (p.car !== c || p.dead) return;
  G.hitBy = 'a ' + roverK(c).name.toLowerCase() + ' crash'; hurtPlayerRaw(8 + hit * 0.03); G.hitBy = null;
  if (p.dead || p.car !== c || !exitRover(p, true)) return;
  roverFling(p, nx * hit, ny * hit); msg('Thrown off!', '#ff9a3a');
}
function roverFling(p, vx, vy) { // the ragdoll of 04-entities
  if (p.dead) return; const l = Math.hypot(vx, vy) || 1, s = Math.min(320, l);
  p.ragT = 0.6; p.diveT = 0; p.proneT = 0; p.ragAng = p.ang; p.rvx = vx / l * s; p.rvy = vy / l * s; p.spin = (Math.random() < 0.5 ? -1 : 1) * rand(9, 16); p.ragLand = 1;
}
function hurtPlayerRaw(dmg) { const p = G.player, car = p.car; p.car = null; hurtPlayer(dmg, true); if (!car) return; if (p.dead) { car.driver = false; p.r = 13; } else if (!car.dead && !p.car) p.car = car; } // crash knocks on the driver without counting twice on the rover
/* bugs in front of a moving rover: small ones are run over (damage grows with speed), heavy ones stop it and dent it */
function roverRam(c, dt) {
  const sp = roverSpeed(c); if (sp < 25) return;
  const ca = Math.cos(c.a), sa = Math.sin(c.a);
  RV_HITS.length = 0;
  queryAliens(c.x, c.y, 40 + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]];
    if (a.hp <= 0 || a.emerge > 0 || a.under || a.d.fly || a.h > 20 || a.tut && !G.tut || (a.ramT || 0) > G.t) continue;
    const dx = a.x - c.x, dy = a.y - c.y, lx = dx * ca + dy * sa, ly = -dx * sa + dy * ca;
    if (Math.abs(lx) < 32 + a.r * 0.7 && Math.abs(ly) < 19 + a.r * 0.7) RV_HITS.push(a);
  }
  for (const a of RV_HITS) { if (c.dead) break; roverHit(c, a, sp); }
}
function roverSmall(a) { return a.r <= 16 && !a.d.hvy; }
function roverHit(c, a, sp) {
  const K = roverK(c), dx = a.x - c.x, dy = a.y - c.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
  const vn = c.vx * ux + c.vy * uy; // closing speed toward the bug
  if (vn <= 10) return;
  a.ramT = G.t + 0.35;
  if (roverSmall(a)) {
    if (vn < K.ram) { a.x += ux * 10; a.y += uy * 10; pushOut(a, a.r); a.stun = Math.max(a.stun || 0, 0.3); return; } // too slow: a shove
    damageAlien(a, vn * (K.ramMul || 1.1), c.vx * 0.6, c.vy * 0.6, false); // run over (ignores armour)
    if (a.hp > 0) { a.x += ux * 18; a.y += uy * 18; pushOut(a, a.r); a.stun = Math.max(a.stun || 0, 0.8); }
    c.vx *= 0.94; c.vy *= 0.94; c.hp -= K.ramSelf || 2; if (c.hp <= 0) { roverDown(c); return; }
    AU.play('ram', 0, a.x, a.y);
    if (c.driver) G.shake = Math.max(G.shake, 2.5);
  } else { // brute, charger, spewer, titan, Assessor, Levy: a wall with teeth
    const big = a.type === 'titan' || a.big;
    damageAlien(a, vn * 0.5, ux * vn, uy * vn, false, 3);
    a.stun = Math.max(a.stun || 0, big ? 0.1 : 0.5);
    c.vx -= vn * ux * 1.3; c.vy -= vn * uy * 1.3; c.vx *= 0.5; c.vy *= 0.5; // stopped dead, bounced back
    c.x -= ux * 4; c.y -= uy * 4;
    const self = vn * (big ? 0.7 : 0.35);
    c.hp -= self; c.hitT = 0.12;
    AU.play('ram', 1, a.x, a.y); AU.play('crash', clamp(vn / ROVER.maxSpd, 0.3, 1), c.x, c.y);
    burst(c.x + ux * 24, c.y + uy * 24, 8, '#ffd27a', 150, 0.3, 2);
    if (c.driver) { G.shake = Math.max(G.shake, 4 + vn / 40); if (vn > 200) { G.hitBy = 'ramming a ' + (a.d.name || 'bug').toLowerCase(); hurtPlayerRaw(vn * 0.03); G.hitBy = null; } }
    if (c.hp <= 0) roverDown(c); else if (K.throwAt && vn > K.throwAt) roverThrow(c, -ux, -uy, vn);
  }
}

/* driving: called from updatePlayer instead of the soldier's own movement and weapons */
function driveRover(p, dt) {
  const c = p.car, K = roverK(c);
  if (!roverAlive(c)) { p.car = null; p.r = 13; return false; }
  p.hurtT = Math.max(0, p.hurtT - dt); p.meleeT = Math.max(0, p.meleeT - dt); p.swing = 0; p.climbT = 0;
  if (p.healT > 0) { p.healT -= dt; p.hp = Math.min(100, p.hp + 100 * dt); }
  if (p.hp < 35) { p.heartT = (p.heartT || 0) - dt; if (p.heartT <= 0) { p.heartT = 0.9; AU.play('heart'); } }
  p.stam = Math.min(1, p.stam + dt * 0.3); p.sprint = false; p.reloadT = 0;
  if (p.pack) updatePack(p, dt); // the guard dog keeps up, the shield keeps charging
  let mx = 0, my = 0, hand = false;
  const mu = CM.mute || {}, kd = k => keys[k] && !mu[k], typingArrows = G.menu.open && CM.via === 'arrows';
  if ((!G.menu.open || typingArrows) && !G.termPanel) {
    const ar = !typingArrows;
    if (kd('KeyW') || (ar && kd('ArrowUp'))) my -= 1; if (kd('KeyS') || (ar && kd('ArrowDown'))) my += 1;
    if (kd('KeyA') || (ar && kd('ArrowLeft'))) mx -= 1; if (kd('KeyD') || (ar && kd('ArrowRight'))) mx += 1;
    if (typingArrows) { mx *= 0.6; my *= 0.6; }
    hand = !!(keys.ShiftLeft || keys.ShiftRight);
  }
  const grip = (G.world.pal.deco === 'frost' ? ROVER.ice : 1) * (G.hz && G.hz.quake > 0 ? 0.7 : 1);
  const x0 = c.x, y0 = c.y;
  if (K.step) K.step(c, mx, my, hand, dt); else roverStep(c, mx, my, hand, dt, grip);
  if (G.world.h25 && !K.hover) h25Pull(c, dt); // 2.5D slopes (04m)
  roverMove(c, dt);
  if (c.dead || p.car !== c || p.dead) return true; // a crash may have already ejected the driver
  c.stuckT = (mx || my) && d2(x0,y0,c.x,c.y) < (dt*9)**2 ? (c.stuckT || 0) + dt : 0;
  if (c.stuckT > .85) {
    c.stuckT = 0;
    // Back off or sidestep with a bounded impulse. Still use collision checks every step.
    for (const off of [Math.PI, -Math.PI/2, Math.PI/2]) {
      const ux = Math.cos(c.a+off), uy = Math.sin(c.a+off);
      if (!terrainRoom(c.x+ux*24,c.y+uy*24,K.r,null,K.over||true)) continue;
      c.vx=ux*115; c.vy=uy*115; msg(K.name + ' unsticking · steer clear'); break;
    }
  }
  p.x = c.x; p.y = c.y; p.vx = c.vx; p.vy = c.vy; // bugs lead their shots off this
  p.walk += roverSpeed(c) * dt * 0.02;
  // aim: the roof gun follows the mouse at a capped rate
  if (K.fixed) c.gunA = c.a; else { const m = screenToWorld(mouse.sx, mouse.sy), want = Math.atan2(m.y - c.y, m.x - c.x); c.gunA += clamp(angDiff(c.gunA, want), -ROVER.gun.turn * dt, ROVER.gun.turn * dt); }
  p.ang = c.gunA;
  (K.fire || roverGun)(p, c, dt);
  // engine: pitch follows speed and throttle; loud enough to draw bugs
  c.rpm = lerp(c.rpm, clamp(roverSpeed(c) / K.maxSpd * 0.8 + Math.abs(c.thr) * 0.3, 0, 1.1), 1 - Math.exp(-dt * 4));
  AU.loop('engine', (0.7 + c.rpm * 0.5) * (K.vol || 1), c.x, c.y); AU.tune('engine', c.rpm + (K.pitch || 0));
  recordNoise((180 + c.rpm * 260) * (K.noise || 1), c);
  return true;
}
/* moves a rover by its velocity, then rocks, ramming, tyre marks and dust (driven or coasting) */
function roverMove(c, dt) {
  const K = roverK(c); c.crashT -= dt; if (c.lift) c.lift = c.lift < 0.2 ? 0 : c.lift * Math.exp(-dt * 7);
  const steps = Math.max(1,Math.ceil(roverSpeed(c)*dt/5));
  for (let n=0;n<steps;n++) {
    const x = c.x, y = c.y;
    c.x += c.vx * dt/steps; c.y += c.vy * dt/steps;
    roverCollide(c);
    if (c.dead || !c.driver && G.player.dead) break;
    for (const side of [-1,1]) {
      const dx=Math.cos(c.a)*side*K.half, dy=Math.sin(c.a)*side*K.half;
      const q={x:c.x+dx,y:c.y+dy};
      for (const e of EMP.list) if (e.hp>0 && empPushBody(q,e,K.r)) {
        c.vx *= .5; c.vy *= .5;
        c.x=q.x-dx; c.y=q.y-dy;
      }
    }
    if (!terrainRoom(c.x,c.y,K.r-.02,null,K.over||true) && terrainRoom(x,y,K.r-.02,null,K.over||true)) { c.x=x; c.y=y; }
  }
  if (c.dead) return;
  roverRam(c, dt);
  if (c.dead) return;
  const sp = roverSpeed(c); c.roll += sp * dt * (c.vx * Math.cos(c.a) + c.vy * Math.sin(c.a) < 0 ? -1 : 1);
  const ca = Math.cos(c.a), sa = Math.sin(c.a);
  if (K.trail) { K.trail(c, dt, sp); return; }
  if (sp > 40) { // dust off the back wheels (thicker when sliding)
    c.smokeT -= dt;
    if (c.smokeT <= 0) {
      c.smokeT = c.slip > 70 ? 0.03 : 0.08 - Math.min(0.05, sp / 8000);
      const side = Math.random() < 0.5 ? -1 : 1, bx = c.x - ca * 22 - sa * side * 16, by = c.y - sa * 22 + ca * side * 16;
      const q = part(bx, by, -c.vx * 0.15 + rand(-25, 25), -c.vy * 0.15 + rand(-25, 25), 0.9 + c.slip / 300, 7 + sp / 60, G.world.pal.deco === 'frost' ? 'rgba(220,230,240,.35)' : 'rgba(150,128,100,.35)', 0.93, 16); q.kind = 3;
    }
  }
  if (c.slip > 80 && sp > 90) { // sliding: tyre marks and a squeal
    c.skidT -= dt;
    if (c.skidT <= 0) {
      c.skidT = 0.035;
      const col = G.world.pal.deco === 'frost' ? 'rgba(60,72,96,.45)' : 'rgba(22,14,8,.32)';
      for (const side of [-1, 1]) addScar({ x: c.x - ca * 20 - sa * side * 17, y: c.y - sa * 20 + ca * side * 17, r: 5, k: 9, rot: Math.atan2(c.vy, c.vx), t0: G.t, c: col });
      if (c.driver && Math.random() < 0.25) AU.play('skid', 0, c.x, c.y);
    }
  }
}
function roverGun(p, c, dt) {
  const g = ROVER.gun;
  c.fireT -= dt; c.rec = Math.max(0, c.rec - dt * 10);
  if (c.hot > 0) { c.hot -= dt; c.heat = Math.max(0, c.hot / g.lock); if (Math.random() < dt * 20) { const q = part(c.x - Math.cos(c.a) * 8, c.y - Math.sin(c.a) * 8, rand(-15, 15), -rand(20, 50), 0.8, 5, 'rgba(230,230,230,.35)', 0.95, 10); q.kind = 3; } return; }
  const busy = G.menu.ready || G.menu.open || G.termPanel;
  if (mouse.down && !mouse.consumed && !busy) {
    if (c.fireT <= 0) {
      c.fireT = g.rate; c.rec = 1; c.heat += g.rate / g.heat;
      const ca = Math.cos(c.gunA), sa = Math.sin(c.gunA), bx = c.x - Math.cos(c.a) * 9, by = c.y - Math.sin(c.a) * 9, mx = bx + ca * 24, my = by + sa * 24;
      const t = aimPoint(700), a = (d2(t.x, t.y, bx, by) < 70 * 70 ? c.gunA : Math.atan2(t.y - my, t.x - mx)) + rand(-0.035, 0.035);
      const b = fireBullet(mx, my, a, g.speed, g.dmg, 0, g.range / g.speed, null, '#ffe27a');
      if (b) { b.pen = g.pen; b.pb = 26; }
      G.shots++;
      muzzleFx(mx, my, a, false, null, 'b'); addLight(mx, my, 170, '255,210,120', 0.05, V25.on ? 0.4 : 1.1);
      { const ea = c.gunA + Math.PI / 2 + rand(-0.4, 0.4); brass(bx, by, ea, 2.8); }
      G.shake = Math.max(G.shake, 1.2); G.kick.x -= ca * 0.6; G.kick.y -= sa * 0.6; G.bloom = Math.min(10, G.bloom + 0.6);
      AU.play('rovergun');
      recordNoise(480 * (hasModule('scramblers', 3) ? 0.7 : 1), c);
      if (c.heat >= 1) { c.heat = 1; c.hot = g.lock; msg('Gun overheated', '#ff9a3a'); AU.play('roverhot', 0, c.x, c.y); }
    }
  } else if (c.fireT < -0.3) c.heat = Math.max(0, c.heat - g.cool * dt);
}

/* every frame (from updateCallins): landing, coasting empty rovers, damage smoke, the "get in" prompt */
function updateRovers(dt) {
  if (!G.rovers) return;
  const p = G.player;
  for (let i = G.rovers.length - 1; i >= 0; i--) {
    const c = G.rovers[i];
    if (c.dead) { G.rovers.splice(i, 1); if (c.boom) roverBoom(c); continue; }
    c.hitT = Math.max(0, c.hitT - dt);
    if (c.deploy > 0) { c.deploy -= dt; if (c.deploy <= 0) { AU.play('equip', 0, c.x, c.y); G.shake = Math.max(G.shake, 1.5); } }
    if (!c.driver) { // nobody at the wheel: it rolls to a stop, still dangerous while it moves
      if (roverSpeed(c) > 1) { const K = roverK(c); if (K.step) K.step(c, 0, 0, false, dt); else roverStep(c, 0, 0, true, dt, 1); roverMove(c, dt); if (c.dead) continue; }
      if (roverK(c).idle) roverK(c).idle(c, dt);
      c.rec = Math.max(0, c.rec - dt * 10); c.heat = Math.max(0, c.heat - ROVER.gun.cool * dt); c.hot = Math.max(0, c.hot - dt); c.rpm = 0;
    }
    c.near = !p.dead && !p.car && !p.mech && p.dropT <= 0 && c.deploy <= 0 && roverAlive(c) && d2(p.x, p.y, c.x, c.y) < ROVER.board ** 2;
    if (c.hp < c.maxHp * 0.4 && Math.random() < dt * (c.hp < c.maxHp * 0.2 ? 14 : 6)) { const q = part(c.x + Math.cos(c.a) * 16 + rand(-5, 5), c.y + Math.sin(c.a) * 16 + rand(-5, 5), G.wind.x * 2 + rand(-8, 8), -rand(20, 40), 1.5, 7, 'rgba(40,36,34,.42)', 0.97, 16); q.kind = 3; } // smoking engine
    if (c.hp < c.maxHp * 0.2 && Math.random() < dt * 8) part(c.x + Math.cos(c.a) * 16, c.y + Math.sin(c.a) * 16, rand(-40, 40), -rand(30, 80), 0.35, 2, '#ffb347', 0.9); // and sparking
  }
}

/* ---------- drawing ---------- */
function drawRovers(vis) { if (G.rovers) for (const c of G.rovers) if (!c.driver && !c.dead && vis(c.x, c.y, 60)) v25Put(drawRover, c); }
function drawRover(c) {
  if (V25.on && pl25Hook(pl25Rover, c)) return; // 2.5D (07p-machines25)
  if (c.K && c.K.draw) { c.K.draw(c); return; }
  const t = G.t, dep = c.deploy > 0 ? 1 - c.deploy : 1, e = 1 - (1 - dep) * (1 - dep), sc = (0.8 + 0.2 * e) * 1.25, flash = c.hitT > 0 ? c.hitT / 0.12 : 0;
  const wreck = c.hp < c.maxHp * 0.3;
  if (!paintRover(c)) { // painted art (07j) or the procedural rover
  ctx.save(); ctx.translate(c.x, c.y);
  if (c.driver) { ctx.strokeStyle = 'rgba(255,210,60,.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(0, 3, 46, 40, 0, 0, TAU); ctx.stroke(); } // you are here
  ctx.rotate(c.a); ctx.scale(sc, sc); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const ra = c.a, lx = LIGHT_X * Math.cos(ra) + LIGHT_Y * Math.sin(ra), ly = LIGHT_Y * Math.cos(ra) - LIGHT_X * Math.sin(ra); // light in the rover's frame
  ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.beginPath(); ctx.roundRect(-27 + 4 * ly, -19 - 4 * lx + 3, 58, 40, 9); ctx.fill(); // shadow
  // wheels: chunky tyres, tread bars scroll with distance, the front pair steers
  for (const [wx, wy, st] of [[17, -14, 1], [17, 14, 1], [-16, -14, 0], [-16, 14, 0]]) {
    ctx.save(); ctx.translate(wx, wy); if (st) ctx.rotate(c.steer);
    ctx.fillStyle = '#141518'; ctx.beginPath(); ctx.roundRect(-7.5, -4.5, 15, 9, 2.5); ctx.fill();
    ctx.fillStyle = '#2c2e33'; const off = ((c.roll * 0.35) % 3 + 3) % 3;
    for (let k = -7.5 + off; k < 7.5; k += 3) ctx.fillRect(k, -4.5, 1.3, 9);
    ctx.fillStyle = 'rgba(200,205,210,.18)'; ctx.fillRect(-7, wy < 0 ? -4.4 : 3, 14, 1.2);
    ctx.restore();
  }
  // suspension arms
  ctx.strokeStyle = '#25272b'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(17, -9); ctx.lineTo(17, 9); ctx.moveTo(-16, -9); ctx.lineTo(-16, 9); ctx.stroke();
  // hull: a low wedge, sand paint with a lit edge
  ctx.beginPath(); ctx.moveTo(27, -7); ctx.lineTo(29, 0); ctx.lineTo(27, 7); ctx.lineTo(20, 11); ctx.lineTo(-20, 11); ctx.lineTo(-26, 8); ctx.lineTo(-26, -8); ctx.lineTo(-20, -11); ctx.lineTo(20, -11); ctx.closePath();
  { const g = ctx.createLinearGradient(lx * 26, ly * 12, -lx * 26, -ly * 12); g.addColorStop(0, wreck ? '#6a5a40' : '#d8b878'); g.addColorStop(0.5, wreck ? '#4e4230' : '#b08d55'); g.addColorStop(1, wreck ? '#2e2620' : '#6e5532'); ctx.fillStyle = g; }
  ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.85)'; ctx.lineWidth = 1.3; ctx.stroke();
  if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + 0.45 * flash + ')'; ctx.fill(); }
  // bonnet: louvres, a hazard-striped bull bar, headlights
  ctx.fillStyle = 'rgba(0,0,0,.35)'; for (let k = 0; k < 3; k++) ctx.fillRect(12 + k * 3.4, -5, 1.6, 10);
  ctx.save(); ctx.beginPath(); ctx.rect(26, -9, 5, 18); ctx.clip(); ctx.fillStyle = '#f2c230'; ctx.fillRect(26, -9, 5, 18); ctx.fillStyle = '#16181b'; for (let k = -12; k < 12; k += 4) { ctx.beginPath(); ctx.moveTo(26, k); ctx.lineTo(31, k + 3); ctx.lineTo(31, k + 5); ctx.lineTo(26, k + 2); ctx.closePath(); ctx.fill(); } ctx.restore();
  ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 1; ctx.strokeRect(26, -9, 5, 18);
  ctx.fillStyle = c.driver ? '#fff6d0' : '#8a8670'; ctx.fillRect(24, -9.5, 3, 4); ctx.fillRect(24, 5.5, 3, 4); // headlights
  ctx.fillStyle = c.driver ? '#ff3a28' : '#5a2018'; ctx.fillRect(-26.5, -8, 1.8, 3.5); ctx.fillRect(-26.5, 4.5, 1.8, 3.5); // tail lights
  // cockpit tub with two seats, roll cage over it
  ctx.fillStyle = '#2a2620'; ctx.beginPath(); ctx.roundRect(-11, -9, 19, 18, 3); ctx.fill();
  ctx.fillStyle = '#3c3a34'; ctx.beginPath(); ctx.roundRect(-6, -8, 7, 7, 2); ctx.fill(); ctx.beginPath(); ctx.roundRect(-6, 1, 7, 7, 2); ctx.fill();
  if (c.driver) { // the soldier at the wheel (left seat): helmet with the visor glow, armour-coloured shoulders
    const ac = armour().col;
    ctx.fillStyle = '#2b2f36'; ctx.beginPath(); ctx.ellipse(-2, -4.5, 4.2, 5.4, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = ac; ctx.beginPath(); ctx.ellipse(-2.5, -9, 2.6, 1.8, 0, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.ellipse(-2.5, 0, 2.6, 1.8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#4a4f57'; ctx.beginPath(); ctx.arc(-1, -4.5, 3.4, 0, TAU); ctx.fill(); ctx.fillStyle = '#0c0f14'; ctx.fillRect(0.6, -6, 1.8, 3); ctx.fillStyle = 'rgba(140,240,255,.9)'; ctx.fillRect(1.8, -5.6, 0.8, 2.2);
    ctx.strokeStyle = '#111'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(4.5, -4.5, 3, -1.2, 1.2); ctx.stroke(); // wheel
  }
  ctx.strokeStyle = '#1a1b1e'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(6, -10.5); ctx.lineTo(6, 10.5); ctx.moveTo(-10, -10.5); ctx.lineTo(-10, 10.5); ctx.moveTo(6, -10.5); ctx.lineTo(-10, -10.5); ctx.moveTo(6, 10.5); ctx.lineTo(-10, 10.5); ctx.stroke();
  ctx.strokeStyle = 'rgba(220,225,230,.35)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(6, -10.5); ctx.lineTo(-10, -10.5); ctx.moveTo(6, -10.5); ctx.lineTo(6, 10.5); ctx.stroke();
  // rear deck: engine grille, exhausts, a spare tyre, the antenna with a pennant
  ctx.fillStyle = '#1e1f22'; ctx.fillRect(-25, -6, 6, 12); ctx.fillStyle = 'rgba(160,165,170,.3)'; for (let k = -5; k < 6; k += 2.2) ctx.fillRect(-24.5, k, 5, 0.8);
  ctx.fillStyle = '#3a3c40'; ctx.fillRect(-28, -10.5, 4, 2.4); ctx.fillStyle = c.driver ? 'rgba(255,140,60,' + (0.4 + 0.3 * Math.sin(t * 20)) + ')' : '#2a2018'; ctx.fillRect(-28.5, -10, 1.2, 1.4);
  ctx.fillStyle = '#141518'; ctx.beginPath(); ctx.arc(-21, 7.5, 3.6, 0, TAU); ctx.fill(); ctx.fillStyle = '#3a3c40'; ctx.beginPath(); ctx.arc(-21, 7.5, 1.4, 0, TAU); ctx.fill();
  { const sw = Math.sin(t * 3 + c.roll * 0.05) * 2 - Math.min(6, roverSpeed(c) / 60); ctx.strokeStyle = '#121315'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-19, -9); ctx.quadraticCurveTo(-26, -12 + sw * 0.3, -34 + sw * 0.2, -13 + sw); ctx.stroke();
    ctx.fillStyle = '#f2c230'; ctx.beginPath(); ctx.moveTo(-33 + sw * 0.2, -13 + sw); ctx.lineTo(-39 + sw * 0.4, -11 + sw * 1.2); ctx.lineTo(-33.5 + sw * 0.2, -10.5 + sw); ctx.closePath(); ctx.fill(); }
  // the Liberty star on the bonnet
  ctx.fillStyle = wreck ? 'rgba(40,30,20,.5)' : 'rgba(30,26,20,.6)'; ctx.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 1.6 : 4, a = k * Math.PI / 5 - Math.PI / 2; ctx.lineTo(17 + Math.cos(a) * r, Math.sin(a) * r); } ctx.closePath(); ctx.fill();
  // roof gun on its ring mount behind the seats (turns on its own)
  ctx.save(); ctx.translate(-9, 0); ctx.rotate(c.gunA - c.a);
  { const rc = c.rec * 2.5;
    ctx.fillStyle = '#2c2f34'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#121316'; ctx.fillRect(2 - rc, -1.4, 22, 2.8); ctx.fillStyle = 'rgba(200,205,215,.35)'; ctx.fillRect(3 - rc, -1.3, 20, 0.7);
    ctx.fillStyle = '#0a0b0c'; ctx.fillRect(21 - rc, -2.2, 4, 4.4);
    if (c.heat > 0.05) { ctx.fillStyle = 'rgba(255,' + (140 - 100 * c.heat | 0) + ',40,' + (c.heat * 0.85) + ')'; ctx.fillRect(10 - rc, -1.4, 13, 2.8); } // barrel glows as it heats
    ctx.fillStyle = '#4a4e55'; ctx.beginPath(); ctx.moveTo(4, -6); ctx.lineTo(8, -5); ctx.lineTo(8, 5); ctx.lineTo(4, 6); ctx.closePath(); ctx.fill(); ctx.stroke(); // gun shield
    ctx.fillStyle = '#5a4a2a'; ctx.fillRect(-4, 2, 5, 4); // ammo can
    if (c.rec > 0.5) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,210,110,' + c.rec * 0.9 + ')'; const fl = 6 + Math.random() * 6; ctx.beginPath(); ctx.moveTo(25 - rc, -2); ctx.lineTo(25 - rc + fl, 0); ctx.lineTo(25 - rc, 2); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = go; }
  }
  ctx.restore();
  ctx.restore();
  }
  if (c.driver) { // laser sight from the gun to the aim point
    const ca = Math.cos(c.gunA), sa = Math.sin(c.gunA), bx = c.x - Math.cos(c.a) * 11 + ca * 33, by = c.y - Math.sin(c.a) * 11 + sa * 33, tp = aimPoint(700);
    const gr = ctx.createLinearGradient(bx, by, tp.x, tp.y); gr.addColorStop(0, 'rgba(255,60,40,.35)'); gr.addColorStop(0.7, 'rgba(255,60,40,.3)'); gr.addColorStop(1, 'rgba(255,60,40,0)');
    ctx.strokeStyle = gr; ctx.lineWidth = 1.2 / SCALE; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tp.x, tp.y); ctx.stroke();
    ctx.fillStyle = 'rgba(255,70,50,.85)'; ctx.beginPath(); ctx.arc(tp.x, tp.y, 3.6 / SCALE, 0, TAU); ctx.fill();
  } else if (c.deploy <= 0) { // parked: health bar and a prompt when you are close
    const p = G.player;
    if (!p.dead && d2(p.x, p.y, c.x, c.y) < 220 * 220) {
      bar(c.x, c.y - 48, 40, c.hp / c.maxHp, c.hp < c.maxHp * 0.3 ? '#ff5a3c' : '#4fc3ff');
      ctx.fillStyle = '#bfe8ff'; ctx.font = 'bold 11px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center';
      const lb = roverK(c).label + (c.near ? ' ' + usePrompt() + ' DRIVE' : ''); ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.lineJoin = 'round'; ctx.strokeText(lb, c.x, c.y - 54); ctx.fillText(lb, c.x, c.y - 54);
    }
  }
}
/* headlights (cones in the light map), tail lights and the hot barrel (from renderLighting) */
function roverLights(L, E, lg) {
  if (!G.rovers) return;
  const leave = G.shuttle && G.shuttle.state === 'leave';
  for (const c of G.rovers) {
    if (c.driver && leave) continue;
    if (c.K && c.K.lights) { c.K.lights(c, L, E, lg); continue; }
    const ca = Math.cos(c.a), sa = Math.sin(c.a);
    if (c.driver) {
      if (lg && FX.cone) { lg.save(); lg.translate(c.x + ca * 33, c.y + sa * 33); lg.rotate(c.a); lg.globalAlpha = 0.7; lg.drawImage(FX.cone, 0, -150, 360, 300); lg.restore(); }
      for (const s of [-1, 1]) { E(c.x + ca * 32 - sa * 9.5 * s, c.y + sa * 32 + ca * 9.5 * s + mc25Up(c.x, c.y, 21), 10, '255,245,210', 0.9); E(c.x - ca * 33 - sa * 7.5 * s, c.y - sa * 33 + ca * 7.5 * s + mc25Up(c.x, c.y, 18), 7, '255,50,30', 0.7); }
    } else L(c.x, c.y, 80, '120,200,255', 0.2);
    if (c.heat > 0.3) E(c.x - ca * 11 + Math.cos(c.gunA) * 22, c.y - sa * 11 + Math.sin(c.gunA) * 22 + mc25Up(c.x, c.y, 50), 8, '255,120,40', c.heat * 0.8);
  }
}
/* map markers: minimap (k = map scale) and tactical map (label from drawTacticalMap) */
function roverMini(g, k) {
  if (!G.rovers) return;
  for (const c of G.rovers) if (!c.driver) { g.save(); g.translate(c.x * k, c.y * k); g.rotate(c.a); g.fillStyle = '#4fc3ff'; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 1; g.fillRect(-3.5, -2.2, 7, 4.4); g.strokeRect(-3.5, -2.2, 7, 4.4); g.restore(); }
}
function roverTactical(g, ox, oy, k, label) {
  if (!G.rovers) return;
  for (const c of G.rovers) if (!c.driver) { const x = ox + c.x * k, y = oy + c.y * k; g.save(); g.translate(x, y); g.rotate(c.a); g.fillStyle = '#4fc3ff'; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.fillRect(-6, -3.5, 12, 7); g.strokeRect(-6, -3.5, 12, 7); g.restore(); label(roverK(c).name.toUpperCase(), x, y - 9, '#4fc3ff'); }
}
/* weapon panel while driving: rover armour in the health bar, speed big, gun heat in the bar, the driver's health small */
function roverHud(p, dt) {
  const c = p.car, K = roverK(c), hp = clamp(c.hp / c.maxHp * 100, 0, 100), kmh = Math.round(roverSpeed(c) * 0.36);
  HUD.set('slot', 'text', K.name.toUpperCase());
  HUD.set('wName', 'text', K.label);
  HUD.set('wSil', 'html', '<svg viewBox="0 0 64 20">' + WSIL[K.sil || 'rover'] + '</svg>');
  HUD.set('roundTxt', 'html', '<b class="' + (c.hot > 0 ? 'empty' : '') + '">' + kmh + '</b><small>KM/H</small>');
  HUD.set('magPips', 'html', c.hot > 0 ? '<span class="rkl">OVERHEAT</span>' : '<span class="rkl">GUN ' + Math.round(c.heat * 100) + '%</span>');
  HUD.set('ammoFill', 'width', (clamp(c.heat, 0, 1) * 100).toFixed(1) + '%');
  HUD.set('ammoBar', 'cls', 'w-bar' + (c.heat > 0.7 || c.hot > 0 ? ' low' : ''));
  if (hp >= HUD.trail) { HUD.trail = hp; HUD.trailT = 0; } else { HUD.trailT += dt; if (HUD.trailT > 0.45) HUD.trail = Math.max(hp, HUD.trail - dt * 60); }
  if (hp < (HUD.lastHp == null ? hp : HUD.lastHp) - 0.5) { const el = $('hpBar'); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
  HUD.lastHp = hp;
  HUD.set('hpFill', 'width', hp.toFixed(1) + '%'); HUD.set('hpTrail', 'width', HUD.trail.toFixed(1) + '%'); HUD.set('shFill', 'width', '0%');
  HUD.set('hpNum', 'text', Math.ceil(c.hp));
  HUD.set('wpn', 'cls', 'mech' + (hp < 30 ? ' low' : ''));
  HUD.set('stFill', 'width', (clamp(p.hp, 0, 100)).toFixed(1) + '%');
  HUD.set('nadeTxt', 'html', '<span>DRIVER</span><small>' + Math.ceil(clamp(p.hp, 0, 100)) + '</small>');
  HUD.set('stimTxt', 'html', '<span>STIM</span><small>' + p.stims + '</small>');
  HUD.set('wAlt', 'html', '<span><kbd>Shift</kbd>' + (K.shift || 'DRIFT') + '</span><span><kbd>E</kbd>EXIT</span>');
  HUD.set('wPack', 'html', '');
  if (K.hud) K.hud(c);
}
/* the stratagem icon and the panel silhouette (ICON and WSIL live in 10-hud, which loads later) */
function roverIcons() {
  if (typeof ICON !== 'undefined' && !ICON.rover) ICON.rover = '<path d="M6 30h4l3-10h18l7 10h4v8H6z"/><path class="h" d="M15 22h7v7h-9zM24 22h5l5 7h-10z"/><path d="M14 12h2v9h-2zM15 12h10v3H15z"/><path d="M8 34a6 6 0 1 1 0 .1zM34 34a6 6 0 1 1 0 .1z"/><path class="h" d="M10.5 37.5a2.5 2.5 0 1 1 0 .1zM36.5 37.5a2.5 2.5 0 1 1 0 .1z"/>';
  if (typeof WSIL !== 'undefined' && !WSIL.rover) WSIL.rover = '<path d="M4 11h6l4-6h22l6 6h16v5H4z"/><path d="M20 2h3v4h-3zM21 2h18v2H21z"/><circle cx="14" cy="16" r="4"/><circle cx="48" cy="16" r="4"/>';
}
