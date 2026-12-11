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
const STL = { sus: 0, susA: null, hunt: 0, see: 0, sight: 280, lostT: -99, td: null, tdN: 0, pops: [] };

/* how far an unaware bug can see you from where it's looking: 1 ahead, sideMul at its flanks, backMul behind. Flyers see all round. */
function coneMul(a, dx, dy) {
  if (a.d.fly || a.d.under) return 1;
  const off = Math.abs(angDiff(a.ang || 0, Math.atan2(dy, dx)));
  if (off <= STEALTH.full) return 1;
  if (off <= STEALTH.side) return lerp(1, STEALTH.sideMul, (off - STEALTH.full) / (STEALTH.side - STEALTH.full));
  return lerp(STEALTH.sideMul, STEALTH.backMul, Math.min(1, (off - STEALTH.side) / 0.6));
}
function sneakOn(p) { return !!(p.sneak && !p.sprint && !p.mech && !p.car && !p.emp); }

/* the part of updateAliens that is about one unaware bug: footsteps it hears and where it looks */
function stealthHear(a, dist, dt, p, dx, dy) {
  if (p.sprint && !p.mech && !p.car && dist < STEALTH.steps * (armourHas('quiet') ? 0.75 : 1)) { // pounding boots
    a.sus = Math.min(0.95, (a.sus || 0) + dt * 1.1);
  }
}
/* facing of a bug that isn't hunting you: turns toward you while suspicious, otherwise looks around now and then while it stands */
function stealthLook(a, dt, dx, dy, moving) {
  if (a.tut || a.d.fly || a.d.under) return;
  if ((a.sus || 0) > 0.3) { const d = angDiff(a.ang, Math.atan2(dy, dx)); a.ang += clamp(d, -3 * dt, 3 * dt); return; }
  if (moving) return;
  a.lookT = (a.lookT || rand(1, 3)) - dt;
  if (a.lookT <= 0) { a.lookT = rand(2, 4.5); a.lookA = a.ang + rand(-1.7, 1.7); }
  if (a.lookA != null) { const d = angDiff(a.ang, a.lookA); a.ang += clamp(d, -1.4 * dt, 1.4 * dt); }
}
/* tally for the HUD meter: the most suspicious bug, and how many are hunting you nearby */
function stealthTally(a, dist) {
  if (a.tut) return;
  if (!a.aggro) { if ((a.sus || 0) > STL.sus) { STL.sus = a.sus; STL.susA = a; } }
  else if (dist < 750) { STL.hunt++; if (a.spotted && a.los) STL.see++; }
}
function stealthReset() { STL.sus = 0; STL.susA = null; STL.hunt = 0; STL.see = 0; }
/* a hunting bug lost you: tell the player once in a while */
function stealthLost() {
  if (G.t - STL.lostT < 8) return;
  STL.lostT = G.t; msg('They lost you. Stay out of sight.', '#9fd8ff');
}

/* ---------- silent takedowns ---------- */
function tdHeavy(a) { return a.d.hvy || a.type === 'brute' || a.type === 'charger' || a.type === 'titan' || a.big || a.alpha; }
function canTakedown(a) {
  return a.hp > 0 && !a.aggro && !a.calling && !a.d.fly && !a.under && !a.emerge && a.type !== 'titan' && !a.big && !a.alpha && (a.sus || 0) < STEALTH.tdSus;
}
/* called from meleeAttack for each bug the swing reaches; returns true when it handled the hit */
function tryTakedown(a, p) {
  if (!canTakedown(a) || G.tut && !a.tut) return false;
  const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 1;
  if (tdHeavy(a)) { // too big to finish in one move: a deep strike into the soft back and a long daze
    damageAlien(a, Math.max(MELEE.knife.dmg, a.d.hp * 0.45 * G.diff.hp), dx / d * 40, dy / d * 40, true);
    if (a.hp > 0) { a.stun = Math.max(a.stun || 0, 2); a.state = 0; }
  } else {
    damageAlien(a, a.hp + 1, dx / d * 20, dy / d * 20, true); // quiet: no kill tick, no death shriek
    const cd = decal(a.x, a.y, a.r, '', 3); cd.type = a.type; cd.rot = a.ang;
  }
  burst(a.x, a.y, 5, a.d.mach ? '#9aa4ae' : a.d.color, 70, 0.3, 2);
  AU.play('slash', 0); STL.tdN++; G.takedowns = (G.takedowns || 0) + 1;
  STL.pops.push({ x: a.x, y: a.y - a.r - 6, t: 0, heavy: tdHeavy(a) && a.hp > 0 });
  // anyone close that can see the body gets suspicious and looks over (never an instant alarm)
  const vx = a.x, vy = a.y;
  queryAliens(vx, vy, STEALTH.witness);
  for (let n = 0; n < nearN; n++) {
    const b = G.aliens[NEAR[n]];
    if (b === a || b.hp <= 0 || b.aggro || b.tut) continue;
    const bx = vx - b.x, by = vy - b.y, bd = Math.hypot(bx, by);
    if (bd > STEALTH.witness * coneMul(b, bx, by)) continue;
    if (!lineOfSight(b.x, b.y, vx, vy)) continue;
    b.sus = Math.max(b.sus || 0, 0.6); b.wx = vx; b.wy = vy; b.wanderT = 4;
  }
  return true;
}
/* the bug the soldier would take down if he pressed melee now (for the prompt) */
function takedownTarget() {
  const p = G.player;
  if (!p || p.dead || p.dropT > 0 || p.mech || p.car || p.emp || G.tut) return null;
  const m = MELEE[SAVE.melee] || MELEE.knife;
  let best = null, bd = 1e9;
  for (const a of G.aliens) {
    if (!canTakedown(a)) continue;
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy);
    if (d > m.range + a.r + p.r + 14) continue;
    if (d > a.r + 6 && Math.abs(angDiff(p.ang, Math.atan2(dy, dx))) > m.arc / 2) continue;
    if (d < bd) { bd = d; best = a; }
  }
  return best;
}

/* ---------- drawing (screen space, after the lighting) ---------- */
function stealthScr(x, y) { return [(x - G.cam.x) * SCALE + VW / 2, (y - G.cam.y) * SCALE + VH / 2]; }
/* the vision cones of unaware bugs near you: always for bugs that are getting suspicious, all of them while you sneak or lie prone */
function drawCones() {
  const p = G.player; if (!p || p.dead || G.tut) return;
  const show = sneakOn(p) || p.proneT > 0, S = STL.sight;
  for (const a of G.aliens) {
    if (a.hp <= 0 || a.aggro || a.tut || a.d.fly || a.d.under || a.emerge > 0) continue;
    const sus = a.sus || 0;
    if (!show && sus < 0.12) continue;
    const dd = d2(a.x, a.y, p.x, p.y); if (dd > 700 * 700) continue;
    const [sx, sy] = stealthScr(a.x, a.y), R = S * SCALE;
    if (sx < -R || sy < -R || sx > VW + R || sy > VH + R) continue;
    const fade = clamp((700 - Math.sqrt(dd)) / 200, 0, 1) * (show ? 1 : clamp(sus * 2, 0, 1));
    const col = sus > 0.12 ? '255,200,60' : '255,255,255';
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(a.ang || 0);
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
  if (STL.hunt > 0) { word = STL.see > 0 ? 'SPOTTED' : 'HUNTED'; col = STL.see > 0 ? '#ff4a32' : '#ff9a3a'; k = 1; }
  else if (STL.sus > 0.12) { word = STL.sus > 0.6 ? 'ALERT' : 'SUSPICIOUS'; col = '#ffd23c'; }
  else { word = sneakOn(p) ? 'SNEAKING' : p.proneT > 0 ? 'HIDDEN' : 'UNSEEN'; col = '#9fd8ff'; }
  const vis = clamp(STL.sight / 380, 0.3, 1.2); // how open the eye is: your visibility right now
  const cx = VW / 2, cy = VH - 24; // bottom centre, below the edge-marker frame
  ctx.save();
  ctx.globalAlpha = STL.hunt > 0 || STL.sus > 0.12 || sneakOn(p) ? 0.95 : 0.55;
  ctx.fillStyle = 'rgba(10,12,16,.62)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - 74, cy - 13, 148, 30, 5) : ctx.rect(cx - 74, cy - 13, 148, 30); ctx.fill();
  // eye
  const ex = cx - 52, ey = cy + 1, ew = 15, eh = 8 * vis;
  ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
  ctx.moveTo(ex - ew, ey); ctx.quadraticCurveTo(ex, ey - eh * 1.6, ex + ew, ey); ctx.quadraticCurveTo(ex, ey + eh * 1.6, ex - ew, ey); ctx.stroke();
  ctx.fillStyle = col; ctx.beginPath(); ctx.arc(ex, ey, Math.max(1.5, 4 * vis), 0, Math.PI * 2); ctx.fill();
  // word
  ctx.font = '700 14px "Barlow Condensed", sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = col; ctx.fillText(word, cx - 30, cy - 3);
  ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(200,208,218,.7)'; ctx.font = '600 11px "Barlow Condensed", sans-serif';
  ctx.fillText(Math.round(STL.sight / 10) + ' m', cx + 66, cy - 3);
  // bar
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(cx - 30, cy + 8, 96, 3);
  ctx.fillStyle = col; ctx.fillRect(cx - 30, cy + 8, 96 * clamp(k, 0, 1), 3);
  ctx.restore();
}
/* yellow / red wedges at the screen edge toward suspicious bugs you can't see on screen */
function drawStealthEdges() {
  const p = G.player; if (!p || p.dead || G.tut) return;
  for (const a of G.aliens) {
    if (a.hp <= 0 || a.tut || a.aggro || (a.sus || 0) < 0.2) continue;
    const [sx, sy] = stealthScr(a.x, a.y);
    if (sx > 20 && sy > 20 && sx < VW - 20 && sy < VH - 20) continue;
    const ang = Math.atan2(sy - VH / 2, sx - VW / 2), ca = Math.cos(ang), sa = Math.sin(ang);
    const [ex, ey] = walkFrame(ca, sa, [30, 30, 84, 56]);
    ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
    ctx.globalAlpha = clamp(0.4 + a.sus, 0.4, 1);
    ctx.fillStyle = a.sus > 0.6 ? '#ffb02a' : '#ffd23c'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -8); ctx.lineTo(-2, 0); ctx.lineTo(-6, 8); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.rotate(-ang); ctx.font = '800 15px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeText('?', -ca * 16, -sa * 16); ctx.fillText('?', -ca * 16, -sa * 16);
    ctx.restore();
  }
}
/* "V TAKEDOWN" over the bug you'd finish, and the pop-up after one */
function drawTakedown(dt) {
  const a = takedownTarget(); STL.td = a;
  if (a) {
    const [sx, sy] = stealthScr(a.x, a.y - a.r - 14), pulse = 0.75 + 0.25 * Math.sin(G.t * 9);
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.globalAlpha = pulse;
    ctx.fillStyle = 'rgba(10,12,16,.8)'; ctx.fillRect(sx - 9, sy - 9, 18, 18);
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.strokeRect(sx - 9, sy - 9, 18, 18);
    ctx.font = '800 13px "Barlow Condensed", sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('V', sx, sy + 1);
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
  drawCones(); drawTakedown(dt); drawStealthEdges(); drawStealthMeter();
}
