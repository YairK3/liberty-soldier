/* ===================== stealth: vision cones, sneaking, silent takedowns, detection feedback =====================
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
const STL = { sus: 0, susA: null, hunt: 0, see: 0, sight: 280, lostT: -99, td: null, pops: [] };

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
  else if (dist < 750) { STL.hunt++; if (a.los) { STL.see++; if (a.spotted && (!STL.target || a === STL.detector)) STL.target = a; } }
}
function stealthReset() { STL.lost = false; STL.target = null; STL.sus = 0; STL.susA = null; STL.hunt = 0; STL.see = 0; }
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
  STL.pops.push({ x: a.x, y: a.y - a.r - (V25.on ? 48 : 24), /* clear of the hands */ t: 0, heavy: tdHeavy(a) && a.hp > 0 });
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
function stealthScr(x, y) { return [w2sx(x), w2sy(y, groundZ(x, y))]; }
/* the vision cones of unaware bugs near you: always for bugs that are getting suspicious, all of them while you sneak or lie prone */
function drawCones() {
  const p = G.player; if (!p || p.dead || G.tut) return;
  const show = sneakOn(p) || p.proneT > 0, S = STL.sight;
  for (const a of G.aliens) {
    if (a.hp <= 0 || a.colo || a.aggro || a.tut || a.d.fly || a.d.under || a.emerge > 0 || a.asleep) continue;
    const sus = a.sus || 0;
    if (!show && sus < 0.12) continue;
    const dd = d2(a.x, a.y, p.x, p.y); if (dd > 700 * 700) continue;
    const [sx, sy] = stealthScr(a.x, a.y), R = S * SCALE;
    if (sx < -R || sy < -R || sx > VW + R || sy > VH + R) continue;
    const fade = (a === STL.susA ? 1 : STL.susA ? 0.16 : 0.43) * clamp((700 - Math.sqrt(dd)) / 200, 0, 1) * (show ? 1 : clamp(sus * 2, 0, 1));
    const col = sus > 0.12 ? '255,200,60' : '255,255,255';
    ctx.save(); ctx.translate(sx, sy); ctx.scale(1, V25.KY); ctx.rotate(a.ang || 0);
    ctx.beginPath(); ctx.moveTo(0, 0);
    const N = 28;
    for (let i = 0; i <= N; i++) { const t = -Math.PI + (i / N) * Math.PI * 2, r = R * coneMulAt(Math.abs(t)); ctx.lineTo(Math.cos(t) * r, Math.sin(t) * r); }
    ctx.closePath();
    ctx.fillStyle = 'rgba(' + col + ',' + (0.05 * fade) + ')'; ctx.fill(); // all-round awareness, faint
    ctx.strokeStyle = 'rgba(' + col + ',' + (0.22 * fade) + ')'; ctx.lineWidth = 1; ctx.setLineDash([4, 6]); ctx.stroke(); ctx.setLineDash([]);
    const F = STEALTH.full, g = ctx.createRadialGradient(0, 0, 0, 0, 0, R); // the main view: a bright wedge ahead
    g.addColorStop(0, 'rgba(' + col + ',' + (0.2 * fade) + ')'); g.addColorStop(1, 'rgba(' + col + ',' + (0.06 * fade) + ')');
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, -F, F); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(' + col + ',' + (0.55 * fade) + ')'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }
}
function coneMulAt(off) { return off <= STEALTH.full ? 1 : off <= STEALTH.side ? lerp(1, STEALTH.sideMul, (off - STEALTH.full) / (STEALTH.side - STEALTH.full)) : lerp(STEALTH.sideMul, STEALTH.backMul, Math.min(1, (off - STEALTH.side) / 0.6)); }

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
// Keep one focus marker and a separate countdown when another unit calls.
function drawStealthFocus(a, calling) {
  if (!a || a.hp <= 0 || a.tut || G.player.dead || G.tut || (a.boss && a.aggro)) return;
  if (!calling && a.d.sp && a.d.sp.marked && a.d.sp.marked(a)) return; // it shows a warning of its own (04n-specials)
  let [x, y] = stealthScr(a.x, a.y);
  const color = calling ? a.d.mach ? '#ff807b' : a.d.coda ? '#c08cff' : '#ffb14a' : a.aggro ? '#ff6752' : '#ffd23c';
  const label = calling ? (a.d.mach ? 'DROP ' : a.d.coda ? 'RIFT ' : 'BREACH ') + a.calling.toFixed(1) + 's' : a.aggro ? 'SPOTTER' : a.inspectT > 0 ? 'INVESTIGATING' : 'SUSPICIOUS';
  const off = x < 65 || x > VW - 65 || y < 95 || y > VH - 55;
  ctx.save();
  if (off) {
    const angle = Math.atan2(y - VH / 2, x - VW / 2);
    [x, y] = walkFrame(Math.cos(angle), Math.sin(angle), [70, 70, 95, 65]);
    ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8); ctx.fill(); ctx.restore();
    y -= 20;
  } else {
    const r = a.r * SCALE + 6;
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.beginPath(); groundArc(ctx, x, y, r, 0, TAU); ctx.stroke();
    y -= r + (calling ? 39 : 22);
  }
  ctx.font = '800 13px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const width = ctx.measureText(label).width + 14;
  ctx.fillStyle = 'rgba(10,12,16,.92)'; ctx.fillRect(x - width / 2, y - 10, width, 20);
  ctx.fillStyle = color; ctx.fillText(label, x, y + 1);
  ctx.restore();
}
/* "V TAKEDOWN" over the bug you'd finish, and the pop-up after one */
function drawTakedown(dt) {
  const a = takedownTarget(); STL.td = a;
  if (a) {
    const [sx, sy] = stealthScr(a.x, a.y - a.r - 14), pulse = 0.75 + 0.25 * Math.sin(G.t * 9);
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = pulse;
    ctx.fillStyle = 'rgba(10,12,16,.8)'; ctx.fillRect(sx - 17, sy - 9, 34, 18);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.strokeRect(sx - 17, sy - 9, 34, 18);
    ctx.font = '800 13px "Barlow Condensed", sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(controlLabel('KeyV'), sx, sy + 1, 31);
    ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)';
    const t = tdHeavy(a) ? 'BACKSTAB' : 'TAKEDOWN';
    ctx.strokeText(t, sx, sy - 17); ctx.fillStyle = '#e8f4ff'; ctx.fillText(t, sx, sy - 17);
    ctx.restore();
  }
  for (let i = STL.pops.length - 1; i >= 0; i--) {
    const q = STL.pops[i]; q.t += dt; if (q.t > 1.1) { STL.pops.splice(i, 1); continue; }
    const [sx, sy] = stealthScr(q.x, q.y);
    ctx.save(); ctx.globalAlpha = clamp(1.1 - q.t, 0, 1); ctx.textAlign = 'center';
    ctx.font = '800 15px "Barlow Condensed", sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)';
    const t = q.heavy ? 'BACKSTAB' : 'SILENT KILL';
    ctx.strokeText(t, sx, sy - q.t * 22); ctx.fillStyle = '#bfe6ff'; ctx.fillText(t, sx, sy - q.t * 22);
    ctx.restore();
  }
}
let stealthLastT = 0;
function drawStealth() {
  const dt = Math.min(0.05, Math.max(0, G.t - stealthLastT)); stealthLastT = G.t;
  if (G.state !== 'play') return;
  drawCones(); drawTakedown(dt);
  drawStealthMeter();
}
function drawStealthMarkers() {
  const focus = STL.target || (STL.sus > 0.12 ? STL.susA : null);
  if (focus !== G.calls.caller && focus !== STL.td) drawStealthFocus(focus, false);
  drawStealthFocus(G.calls.caller, true);
}
