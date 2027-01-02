/* ===================== stealth: vision, sneaking, silent takedowns, detection feedback =====================
   Loaded after 04h-coda. Hooks: sightRange / updatePlayer (sneak speed) / damageAlien (ambush) / meleeAttack (takedowns) /
   updateAliens (cones, footsteps, idle look-around, "lost you") in 04-entities; drawStealth() in the 09-render overlay line;
   Alt is the sneak key (11-main controls, 01-core GAME_KEYS). */
const STEALTH = {
  full: 0.87,      // ±50°: a bug sees you at full range straight ahead
  side: 1.75,      // ±100°: then it falls to sideMul at the edge of its side vision
  sideMul: 0.55,
  backMul: 0.25,   // behind it: a quarter of the range
  sneakSpd: 0.55,  // Alt: walk slowly...
  sneak: 200,      // ...and be seen at 200 instead of 280
  steps: 150,      // sprinting footsteps: unaware bugs this close hear you (suspicion, never instant)
  ambush: 1.5,     // your hits on a bug that hasn't noticed you
  tdSus: 0.7,      // a takedown works while the bug's suspicion is below this
  witness: 150,    // bugs this close that can see the body get suspicious
};
const STL = { sus: 0, susA: null, hunt: 0, see: 0, sight: 280, lostT: -99, td: null };

/* how far an unaware bug can see you from where it's looking: 1 ahead, sideMul at its flanks, backMul behind. Flyers see all round. */
function coneMul(a, dx, dy) {
  if (a.d.fly || a.d.under) return 1;
  const off = Math.abs(angDiff(a.ang || 0, Math.atan2(dy, dx)));
  if (off <= STEALTH.full) return 1;
  if (off <= STEALTH.side) return lerp(1, STEALTH.sideMul, (off - STEALTH.full) / (STEALTH.side - STEALTH.full));
  return lerp(STEALTH.sideMul, STEALTH.backMul, Math.min(1, (off - STEALTH.side) / 0.6));
}
function sneakOn(p) { return !!(p.sneak && !p.sprint && !p.mech && !p.car && !p.emp); }

// Keep the strongest sound per simulation step, at its actual source.
function recordNoise(radius, source) {
  if (radius < G.noise) return;
  G.noise = radius; G.noiseX = source.x; G.noiseY = source.y;
}
/* ---------- unsuppressed gunfire that enemies see: muzzle flash and rounds landing near them ----------
   Hearing is G.noise (above). A suppressor (attachment `hush`) hides the flash and its rounds land unnoticed;
   a flash hider shrinks the flash. Both only ever raise suspicion: an enemy still has to see you to attack. */
const GUNSEE = { flash: 1.5, night: 0.6, hider: 0.6, snap: 120, back: 220, sus: 0.7, snapSus: 0.8, max: 6 };
const SHOTS = { fr: 0, fx: 0, fy: 0, n: 0, x: new Float32Array(6), y: new Float32Array(6), ux: new Float32Array(6), uy: new Float32Array(6) };
function gunSuppressed(d) { return !!(d && d.att && d.att.indexOf('hush') >= 0); }
/* how far away the muzzle flash of this gun shows (0 = none), from its noise radius */
function flashRange(d, noise) {
  if (!d || gunSuppressed(d) || d.arc) return 0;
  const dk = typeof DN !== 'undefined' ? DN.dark || 0 : 0;
  return noise * GUNSEE.flash * (1 + GUNSEE.night * dk) * (d.att && d.att.indexOf('hider') >= 0 ? GUNSEE.hider : 1);
}
/* a gun went off: sound, and the flash for enemies looking that way (from updatePlayer) */
function recordShot(noise, source, d) {
  recordNoise(noise, source);
  const fr = flashRange(d, noise);
  if (fr > SHOTS.fr) { SHOTS.fr = fr; SHOTS.fx = source.x; SHOTS.fy = source.y; }
}
/* a loud round ended at b.x, b.y (hit or miss): enemies close by notice it and look back along its path (from updateBullets) */
function recordSnap(b) {
  if (SHOTS.n >= GUNSEE.max) return;
  const l = Math.hypot(b.vx, b.vy) || 1, i = SHOTS.n++;
  SHOTS.x[i] = b.x; SHOTS.y[i] = b.y; SHOTS.ux[i] = b.vx / l; SHOTS.uy[i] = b.vy / l;
}
/* called once a frame after the enemies have looked (end of updateAliens) */
function shotsClear() { SHOTS.fr = 0; SHOTS.n = 0; }
/* does this unaware enemy see the flash or a round landing? Points it at where to look. */
function shotSeen(a, dt, p) {
  for (let i = 0; i < SHOTS.n; i++) {
    if (d2(a.x, a.y, SHOTS.x[i], SHOTS.y[i]) > GUNSEE.snap * GUNSEE.snap) continue;
    const back = Math.min(GUNSEE.back, Math.hypot(p.x - SHOTS.x[i], p.y - SHOTS.y[i]));
    investigate(a, SHOTS.x[i] - SHOTS.ux[i] * back, SHOTS.y[i] - SHOTS.uy[i] * back);
    a.sus = Math.max(a.sus || 0, GUNSEE.snapSus); return true;
  }
  if (a.flT > 0) a.flT -= dt;
  if (SHOTS.fr > 0 && !(a.flT > 0)) {
    const dx = SHOTS.fx - a.x, dy = SHOTS.fy - a.y, r = SHOTS.fr * coneMul(a, dx, dy);
    if (dx * dx + dy * dy < r * r) {
      a.flT = 0.25;
      if (lineOfSight(a.x, a.y, SHOTS.fx, SHOTS.fy)) { investigate(a, SHOTS.fx, SHOTS.fy); a.sus = Math.max(a.sus || 0, GUNSEE.sus); return true; }
    }
  }
  return false;
}
function investigate(a, x, y) {
  a.lastX = x; a.lastY = y; a.inspectT = 5;
}
function updateAwareness(a, dt, p, dx, dy, dist, sight, noise, ground) {
  if (G.world.h25) sight *= s25Seen(a, p); // 2.5D: you stand out on high ground (04l)
  const heard = noise > 0 && d2(a.x, a.y, G.noiseX, G.noiseY) < noise * noise;
  if (!a.aggro) {
    if (a.inspectT > 0) a.inspectT -= dt;
    const range = dist < sight ? sight * coneMul(a, dx, dy) : 0;
    if (dist < range && a.losT <= 0) {
      a.losT = 0.25; a.los = lineOfSight(a.x, a.y, p.x, p.y);
      if (a.los) { a.lastX = p.x; a.lastY = p.y; }
    }
    const seen = dist < range && a.los;
    const steps = p.sprint && !p.mech && !p.car && dist < STEALTH.steps * (armourHas('quiet') ? 0.75 : 1);
    let sus = a.sus || 0;
    if (seen) sus += dt * (0.8 + 2.2 * (1 - dist / range)) * (hasModule('scramblers') ? 0.8 : 1);
    else if (!steps) sus = Math.max(0, sus - dt * 0.4);
    if (steps && sus < 0.95) {
      sus = Math.min(0.95, sus + dt * 1.1);
      investigate(a, p.x, p.y);
    }
    if (heard && !seen) { investigate(a, G.noiseX, G.noiseY); sus = Math.max(sus, 0.7); }
    a.sus = sus;
    if (!seen && (SHOTS.n || SHOTS.fr > 0) && !a.d.under && shotSeen(a, dt, p)) sus = a.sus; // unsuppressed fire in view
    if (seen && sus >= 1) {
      // Recheck before committing a call if cover changed during the sight cache.
      if (lineOfSight(a.x, a.y, p.x, p.y)) {
        a.lastX = p.x; a.lastY = p.y; spotted(a);
      } else { a.los = false; a.sus = 0.95; }
    } else if (seen && sus >= 0.6) a.inspectT = 5;
  }
  // A wounded patrol member can also lose contact. Scripted assault waves
  // retain their orders. Only a visual detection can initiate a call.
  if (!a.aggro || !(ground || a.spotted)) return;
  if (a.guard || a.patrol) a.spotted = true;
  if (a.losT <= 0 || a.lastX == null) {
    a.losT = 0.3; a.los = dist < (a.spotted ? Math.max(sight, 420) : 900) && lineOfSight(a.x, a.y, p.x, p.y);
    if (a.los) { a.lastX = p.x; a.lastY = p.y; G.detected = true; }
    else if (a.lastX == null) { a.lastX = a.wx; a.lastY = a.wy; }
  }
  if (!a.los && heard) { a.lastX = G.noiseX; a.lastY = G.noiseY; }
  if (!a.spotted) return;
  a.unseen = a.los || heard ? 0 : (a.unseen || 0) + (G.world.h25 && h25Round(a) ? dt * 0.3 : dt); // 2.5D: walking round a cliff isn't losing the trail
  if (a.unseen > 6 && !a.calling && !a.state && !(a.bite > 0)) {
    STL.lost = true;
    a.aggro = a.spotted = false; a.inspectT = a.sus = a.losT = 0;
    a.wanderT = 0;
  }
}
function stealthLook(a, dt, moving) {
  if (a.tut || a.d.fly || a.d.under) return;
  if ((a.sus > 0.3 || a.inspectT > 0) && a.lastX != null) {
    const d = angDiff(a.ang, Math.atan2(a.lastY - a.y, a.lastX - a.x));
    a.ang += clamp(d, -3 * dt, 3 * dt); return;
  }
  if (moving) return;
  a.lookT = (a.lookT || rand(1, 3)) - dt;
  if (a.lookT <= 0) { a.lookT = rand(2, 4.5); a.lookA = a.ang + rand(-1.7, 1.7); }
  if (a.lookA != null) { const d = angDiff(a.ang, a.lookA); a.ang += clamp(d, -1.4 * dt, 1.4 * dt); }
}
/* tally for the HUD meter: the most suspicious bug, and how many are hunting you nearby */
function stealthTally(a, dist) {
  if (a.tut) return;
  if (!a.aggro) {
    const k = Math.max(a.sus || 0, a.inspectT > 0 ? 0.15 : 0);
    if (k > STL.sus) { STL.sus = k; STL.susA = a; }
  }
  else if (dist < 750) { STL.hunt++; if (a.los) STL.see++; }
}
function stealthReset() { STL.lost = false; STL.sus = 0; STL.susA = null; STL.hunt = 0; STL.see = 0; }
/* a hunting bug lost you: tell the player once in a while */
function stealthLost() {
  if (G.t - STL.lostT < 8) return;
  STL.lostT = G.t; msg('They lost you. Stay out of sight.', '#9fd8ff');
}

/* ---------- silent takedowns ---------- */
function tdHeavy(a) { return a.d.hvy || a.type === 'brute' || a.type === 'charger' || a.type === 'titan' || a.big || a.alpha; }
function canTakedown(a) {
  return a.hp > 0 && !a.colo && !a.aggro && !a.calling && !a.d.fly && !a.under && !a.emerge && a.type !== 'titan' && !a.big && !a.alpha && (a.sus || 0) < STEALTH.tdSus;
}
/* called from melStrike (04n-melee) for each bug the swing reaches; returns true when it handled the hit */
function tryTakedown(a, p) {
  if (!canTakedown(a) || G.tut && !a.tut) return false;
  const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 1;
  if (tdHeavy(a)) { // too big to finish in one move: a deep strike into the soft back and a long daze
    damageAlien(a, Math.max(MELEE.knife.dmg, a.d.hp * 0.45 * G.diff.hp), dx / d * 40, dy / d * 40, true);
    if (a.hp > 0) { a.stun = Math.max(a.stun || 0, 2); a.state = 0; }
  } else {
    G.tdQuiet = true; damageAlien(a, a.hp + 1, dx / d * 20, dy / d * 20, true); G.tdQuiet = false; // quiet: no kill tick, no death shriek
  }
  burst(a.x, a.y, 5, a.d.mach ? '#9aa4ae' : a.d.color, 70, 0.3, 2);
  AU.play('slash', 0); if (a.hp <= 0 && !G.tut) G.takedowns++; melTakedown(a, p); // the grab, stab and lowering (04n-melee)
  // anyone close that can see the body gets suspicious and looks over (never an instant alarm)
  const vx = a.x, vy = a.y;
  queryAliens(vx, vy, STEALTH.witness);
  for (let n = 0; n < nearN; n++) {
    const b = G.aliens[NEAR[n]];
    if (b === a || b.hp <= 0 || b.aggro || b.tut) continue;
    const bx = vx - b.x, by = vy - b.y, bd = Math.hypot(bx, by);
    if (bd > STEALTH.witness * coneMul(b, bx, by)) continue;
    if (!lineOfSight(b.x, b.y, vx, vy)) continue;
    b.sus = Math.max(b.sus || 0, 0.6); investigate(b, vx, vy);
  }
  return true;
}
/* the bug the soldier would take down if he pressed melee now (for the prompt) */
function takedownTarget() {
  const p = G.player;
  if (!p || p.dead || p.dropT > 0 || p.mech || p.car || p.emp || G.tut) return null;
  const m = MELEE[meleeHand()];
  let best = null, bd = 1e9;
  for (const a of G.aliens) {
    if (!canTakedown(a)) continue;
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy);
    if (d > m.range + a.r + p.r || (G.world.h25 && !s25Reach(a))) continue;
    if (d > a.r + 6 && Math.abs(angDiff(p.ang, Math.atan2(dy, dx))) > m.arc / 2) continue;
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}

/* ---------- drawing (screen space, after the lighting) ---------- */
/* the detection meter under the compass: an eye that opens with your visibility, a state word and a suspicion bar */
function drawStealthMeter() {
  const p = G.player; if (!p || p.dead || p.dropT > 0 || G.tut || G.intro > 0) return;
  let word, col, k = STL.sus;
  if (STL.hunt > 0) { word = STL.see > 0 ? 'SPOTTED' : 'SEARCHING'; col = STL.see > 0 ? '#ff4a32' : '#ff9a3a'; k = 1; }
  else if (STL.sus > 0.12) { word = STL.susA.inspectT > 0 ? 'INVESTIGATING' : 'SUSPICIOUS'; col = '#ffd23c'; }
  else { word = sneakOn(p) ? 'SNEAKING' : p.proneT > 0 ? 'HIDDEN' : 'UNSEEN'; col = '#9fd8ff'; }
  const vis = clamp(STL.sight / 380, 0.3, 1.2); // how open the eye is: your visibility right now
  const cx = 0, cy = -24, K = typeof hudK === 'function' ? hudK() : 1; // bottom centre, at the HUD size
  ctx.save(); ctx.translate(VW / 2, VH); ctx.scale(K, K);
  ctx.globalAlpha = STL.hunt > 0 || STL.sus > 0.12 || sneakOn(p) ? 0.95 : 0.55;
  ctx.fillStyle = 'rgba(10,12,16,.62)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - 97, cy - 13, 194, 30, 5) : ctx.rect(cx - 97, cy - 13, 194, 30); ctx.fill();
  // eye
  const ex = cx - 75, ey = cy + 1, ew = 15, eh = 8 * vis;
  ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
  ctx.moveTo(ex - ew, ey); ctx.quadraticCurveTo(ex, ey - eh * 1.6, ex + ew, ey); ctx.quadraticCurveTo(ex, ey + eh * 1.6, ex - ew, ey); ctx.stroke();
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ex, ey, Math.max(1.5, 4 * vis), 0, Math.PI * 2); ctx.fill();
  // word
  ctx.font = '700 14px "Barlow Condensed", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = col; ctx.fillText(word, cx - 53, cy - 3, 103);
  ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(200,208,218,.7)'; ctx.font = '600 11px "Barlow Condensed", sans-serif';
  ctx.fillText(Math.round(STL.sight / 10) + ' m', cx + 88, cy - 3);
  // bar
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(cx - 53, cy + 8, 141, 3);
  ctx.fillStyle = col; ctx.fillRect(cx - 53, cy + 8, 141 * clamp(k, 0, 1), 3);
  ctx.restore();
}
/* the melee key over the enemy you would finish silently now */
function drawTakedown() {
  const a = STL.td = takedownTarget();
  if (a) wPrompt(a.x, a.y + (V25.on ? v25Lift(v25Z(a) + a.r * 1.6) : -a.r - 10), 3, 'KeyV');
}
function drawStealth() {
  if (G.state !== 'play') return;
  drawTakedown(); drawStealthMeter();
}
