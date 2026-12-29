/* ===================== combat feel: melee and takedowns (docs/feel.md) =====================
   V / middle mouse = meleeAttack(). One soldier, one swing at a time: everything lives in MEL (never in the save or snapshots);
   p.swing (seconds left) and p.swingSide stay on the player because the drawing code asks for them.
   Rules
     - A press in reach hurts AT ONCE; the pose, blood, freeze and shake catch up two steps later, when the drawn blade crosses the
       target (melContact). So a press never feels late and never loses to a bite landing during a wind-up.
     - Just out of reach: a short lunge (at most ~0.1 s) at the enemy nearest the aim, and the blow lands on arrival. Costs stamina,
       and never happens while backing off, off a cliff, through a rock or at a colossus.
     - Rhythm: left, right, heavy finisher when the next press comes within MEL_K.link of being ready. The finisher hits harder and
       takes longer: MEL_HEAVY keeps damage per second where a plain swing has it. Early presses are buffered, never lost.
     - Sprinting: a running slash (wide, harder, longer recovery, costs stamina). A stunned or staggered light enemy that needs two
       blows gets both in one, for the time of two.
     - Swarmed (4+ around you): a swing also shoves the light ones off you, for stamina.
     - A frontal blow on a heavy moves YOU back a step. The gun can't fire and a reload waits while the arms are busy, then carry on.
     - Takedowns (tryTakedown, 04i-stealth) kill at once and in silence; the 0.35 s grab, stab and lowering is played out on the
       dead unit (its corpse is held back until then), slows you down, and any damage or a dive breaks it off. */
const MEL_K = { link: 0.4, buffer: 0.28, lunge: 36, lungeV: 540, lungeT: 0.1, lungeStam: 0.06, runStam: 0.12, crowdStam: 0.06, tdT: 0.36 };
const MEL_HEAVY = { knife: { dmg: 110, cd: 0.66, arc: 2.2 }, fists: { dmg: 70, cd: 0.477, arc: 1.6 } }; // (2 plain + finisher) / their time = the plain dps
/* drawn swings: wind-up w, sweep s, whole length t (s); a0..a1 the blade's path across the aim (times the side), z0..z1 its height, r0..r1 the hand and the tip */
const MEL_ANIM = {
  cut: { w: 0.017, s: 0.085, t: 0.22, a0: 1.3, a1: -1.2, z0: 40, z1: 32, r0: 25, r1: 47, f: 6, turn: 0.55, life: 0.13 },
  heavy: { w: 0.034, s: 0.1, t: 0.36, a0: 1.75, a1: -1.5, z0: 58, z1: 20, r0: 24, r1: 53, f: 11, turn: 0.75, life: 0.18 },
  run: { w: 0.017, s: 0.12, t: 0.32, a0: 1.9, a1: -1.7, z0: 36, z1: 36, r0: 24, r1: 51, f: 8, turn: 0.8, life: 0.18 },
  jab: { w: 0.017, s: 0.06, t: 0.18, a0: 0.5, a1: -0.1, z0: 36, z1: 40, r0: 10, r1: 31, f: 8, turn: 0.6, life: 0.07 },
  hook: { w: 0.034, s: 0.085, t: 0.32, a0: 1.3, a1: -0.35, z0: 24, z1: 52, r0: 14, r1: 35, f: 13, turn: 0.9, life: 0.12 },
  td: { w: 0.02, s: 0.07, t: MEL_K.tdT, a0: 0.9, a1: -0.15, z0: 44, z1: 30, r0: 20, r1: 34, f: 10, turn: 0.45, life: 0.06 },
};
const MEL = {
  p: null, m: null, own: false, now: false, t: 9, last: -9, an: MEL_ANIM.cut, id: 'knife', fist: false, kind: 'cut', ang: 0, n: 0, linkT: -9, buf: -9, pend: null, pendT: 0, hits: [], hit: false, done: true, rise: 0,
  vic: null, w: null, cd: null, cdT: 0, vx: 0, vy: 0, vang: 0, hp: 0, // the takedown's victim and its corpse decal
  b: { q: 0, z: 0, u: 0, r: 0 }, nh: 0, N: 72, tr: new Float32Array(72 * 7), i: 0, k: 0, // blade now; ribbon samples: hand x y z, tip x y z, time
};
for (let i = 0; i < 8; i++) MEL.hits.push({ x: 0, y: 0, dx: 0, dy: 0, r: 0, mach: false, dead: false, kind: '' });
const MEL_LIST = []; // the enemies one blow reaches

function melHeavy(id) { const m = MELEE[id]; return MEL_HEAVY[id] || (MEL_HEAVY[id] = { dmg: m.dmg * 2, cd: m.cd * 2, arc: m.arc }); } // gear packs bring only the plain blow
function melLight(a) { return !tdHeavy(a) && !a.colo && a.r <= 17; }
function melBusy(p) { return p.ragT > 0; }
function melFresh(p) { // a new soldier, or time passed without him (dead, in a machine): nothing carries over
  if (MEL.p === p && G.t - MEL.last < 0.1 && G.t >= MEL.last) return;
  melVicEnd(); MEL.p = p; MEL.t = 9; MEL.pend = null; MEL.buf = MEL.linkT = -9; MEL.n = 0; MEL.done = true; MEL.k = 0; MEL.rise = 0; MEL.last = G.t;
}
function meleeAttack() {
  const p = G.player;
  if (p.dead || p.dropT > 0 || G.menu.open) return;
  melFresh(p);
  const id = meleeHand(), m = MELEE[id];
  if (m.attack) { // gear packs (02c) keep their own rhythm and drawing: true = handled, an object = the numbers for this swing
    if (p.meleeT > 0 || melBusy(p)) { MEL.buf = G.t; return; }
    MEL.buf = -9; const own = m.attack(p, m); if (own !== true) melOwn(p, id, own || m); return;
  }
  if (p.meleeT > 0 || melBusy(p) || MEL.pend) { MEL.buf = G.t; return; } // too early: it goes off the moment he can
  melSwing(p);
}
function melOwn(p, id, m) { // one blow of a gear pack's weapon: no lunge, no combo
  MEL.id = id; MEL.m = m; MEL.own = true; MEL.fist = false; MEL.kind = 'plain'; MEL.n = 0; MEL.linkT = -9;
  melPlay(p, 'cut'); p.meleeT = m.cd; melStrike(p);
}
function melSwing(p) {
  MEL.buf = -9;
  const id = meleeHand(), m = MELEE[id], fist = id === 'fists', H = melHeavy(id); MEL.id = id; MEL.m = m; MEL.own = false;
  const up = !(p.diveT > 0 || p.proneT > 0 || p.jumpT > 0 || p.ragT > 0), run = up && p.sprint && Math.hypot(p.vx, p.vy) > 190 && p.stam >= MEL_K.runStam;
  MEL.n = !run && G.t < MEL.linkT ? (MEL.n + 1) % 3 : 0;
  const heavy = !run && MEL.n === 2;
  MEL.fist = fist; MEL.kind = run ? 'run' : heavy ? 'heavy' : 'plain';
  if (run) p.stam -= MEL_K.runStam;
  melPlay(p, run ? 'run' : heavy ? (fist ? 'hook' : 'heavy') : fist ? 'jab' : 'cut');
  p.meleeT = run ? m.cd * 1.35 : heavy ? H.cd : m.cd; MEL.linkT = G.t + p.meleeT + MEL_K.link;
  if (!melReach(p, m, run ? 2.3 : heavy ? H.arc : m.arc)) {
    const a = up && !run && melLungeAt(p, m);
    if (a) { MEL.pend = a; MEL.pendT = MEL_K.lungeT; p.stam -= MEL_K.lungeStam; AU.play('swing'); return; }
  }
  melStrike(p);
}
function melPlay(p, name) {
  melVicEnd(); MEL.an = MEL_ANIM[name]; MEL.t = 0; MEL.ang = p.ang; MEL.done = MEL.hit = false; MEL.nh = 0; MEL.k = 0;
  p.swing = MEL.an.t; p.swingSide = -p.swingSide;
}
/* fills MEL_LIST with everything the blow touches */
function melReach(p, m, arc) {
  MEL_LIST.length = 0;
  queryAliens(p.x, p.y, m.range + p.r + ALIEN_REACH); // hit test is d < range + a.r + p.r
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]];
    if (a.hp <= 0 || a.emerge > 0 || a.under) continue;
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy);
    if (d > m.range + (a.wide || a.r) + p.r || (G.world.h25 && !s25Reach(a))) continue; // 2.5D: not up or down a cliff (04l)
    if (d > a.r + 6 && Math.abs(angDiff(p.ang, Math.atan2(dy, dx))) > arc / 2) continue;
    MEL_LIST.push(a);
  }
  return MEL_LIST.length;
}
/* who to lunge at: nearest the aim, a step out of reach, with open ground all the way */
function melLungeAt(p, m) {
  if (p.stam < 0.1 || carrying()) return null;
  let best = null, bs = 1e9; const R = m.range + p.r;
  queryAliens(p.x, p.y, R + MEL_K.lunge + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]];
    if (a.hp <= 0 || a.emerge > 0 || a.under || a.colo || a.h > 20) continue;
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 1, off = Math.abs(angDiff(p.ang, Math.atan2(dy, dx)));
    if (d > R + a.r + MEL_K.lunge || off > 0.7 || (p.vx * dx + p.vy * dy) / d < -30) continue; // backing off: he means it
    const s = off * 80 + d * 0.3; if (s < bs) { bs = s; best = a; }
  }
  return best && melClear(p, best, m) ? best : null;
}
function melClear(p, a, m) {
  const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 1, go = Math.max(0, d - (m.range + p.r + a.r)) + 10;
  if (G.world.h25 && (!s25Reach(a) || h25LineBlocked(p.x, p.y, a.x, a.y))) return false;
  for (let s = 6; s < go + 6; s += 6) { const q = Math.min(s, go); if (!terrainRoom(p.x + dx / d * q, p.y + dy / d * q, p.r - 0.5)) return false; }
  return true;
}
function melHurt(a, dmg, kx, ky, pen) { MEL.now = true; const k = damageAlien(a, dmg, kx, ky, false, pen); MEL.now = false; return k; } // MEL.now: this damage is a melee blow
/* the blow itself */
function melStrike(p) {
  const m = MEL.m, H = melHeavy(MEL.id), heavy = MEL.kind === 'heavy', run = MEL.kind === 'run', side = p.swingSide;
  MEL.pend = null; MEL.ang = p.ang;
  const nh = melReach(p, m, run ? 2.3 : heavy ? H.arc : m.arc), ax = Math.cos(p.ang), ay = Math.sin(p.ang);
  if (G.tut && MEL_LIST.some(a => a.tut)) G.tut.melee = (G.tut.melee || 0) + 1; // the tutorial's melee step wants a hit on its target
  let dmg = heavy ? H.dmg : run ? m.dmg * 1.25 : m.dmg, two = null, tdN = 0, back = 0;
  if (!heavy && !run && !MEL.own) for (const a of MEL_LIST) if (a.aggro && melLight(a) && (a.stag > 0 || a.stun > 0) && a.hp > dmg && a.hp <= dmg * 2 && !(a.shp > 0)) { two = a; break; } // reeling and one blow short: both blows in one
  STATS.by = 'melee';
  for (const a of MEL_LIST) { // act after the NEAR loop
    if (tryTakedown(a, p)) { tdN++; continue; } // an unaware bug: silent takedown (04i-stealth)
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 1, light = melLight(a), plate = a.front != null || a.d.front != null || a.d.back != null;
    let ux = dx / d, uy = dy / d; const sx = uy * side, sy = -ux * side; // sx, sy: the way the blade travels (it starts on +side)
    if (light && !plate) { const c = MEL.fist ? 0.25 : 0.6, l = Math.hypot(1, c); ux = (ux + sx * c) / l; uy = (uy + sy * c) / l; } // armour asks where the hit came from, so plated ones keep the true direction
    const kn = m.knock * (heavy ? (MEL.fist ? 1.5 : 2.2) : run ? 1.6 : 1), mk = melHurt(a, a === two ? dmg * 2 : dmg, ux * kn, uy * kn, m.pen);
    if (a.hp > 0 && !a.colo && light && mk !== 'bounce') {
      if (m.stun) a.stun = Math.max(a.stun || 0, m.stun * (heavy ? 1.3 : 1)); // a punch that bounces off armour doesn't daze
      const v = MEL.fist ? kn * 0.4 : kn * 0.8; a.vx = ux * v; a.vy = uy * v;
    } else if (a.hp > 0 && m.stun && mk !== 'bounce' && !a.colo) { a.stun = Math.max(a.stun || 0, m.stun); a.vx = dx / d * m.knock * 0.4; a.vy = dy / d * m.knock * 0.4; }
    if (a.hp > 0 && !light && mk !== 'crit') back = 1; // like punching a wall
    if (m.hit) m.hit(a, p, mk); // gear packs (02c)
    if (MEL.nh < 8) { const h = MEL.hits[MEL.nh++]; h.x = a.x - dx / d * a.r * 0.7; h.y = a.y - dy / d * a.r * 0.7; h.dx = dx / d * 0.6 + sx; h.dy = dy / d * 0.6 + sy; h.r = a.r; h.mach = !!a.d.mach; h.dead = a.hp <= 0; h.kind = mk || ''; }
  }
  STATS.by = null;
  if (two) { p.meleeT = m.cd * 2; MEL.linkT = -9; MEL.kind = 'heavy'; MEL.an = MEL_ANIM[MEL.fist ? 'hook' : 'heavy']; p.swing = MEL.an.t; }
  if (tdN && tdN === nh) { MEL.linkT = -9; return; } // a clean takedown makes no other sound
  if (back && p.diveT <= 0 && p.jumpT <= 0) { p.vx -= ax * 240; p.vy -= ay * 240; } // about 15 units, through the normal movement (rocks and cliffs stop it)
  melCrowd(p, heavy || run);
  MEL.hit = nh > 0;
  AU.play(nh ? m.sound || (MEL.fist ? 'punch' : 'slash') : 'swing'); if (nh && (heavy || run)) AU.play('swing');
}
/* swarmed: elbows and shoulders. Light enemies around him are pushed off a step and lose a beat; costs stamina */
function melCrowd(p, all) {
  if (p.stam < MEL_K.crowdStam + 0.04) return;
  let c = 0; const R = 46 + p.r;
  queryAliens(p.x, p.y, R + ALIEN_REACH);
  const ok = a => a.hp > 0 && a.aggro && !a.under && !(a.emerge > 0) && !(a.h > 20) && !a.air && melLight(a) && d2(a.x, a.y, p.x, p.y) < (R + a.r) ** 2 && !(G.world.h25 && !s25Reach(a));
  for (let n = 0; n < nearN; n++) if (ok(G.aliens[NEAR[n]])) c++;
  if (c < 4) return;
  p.stam -= MEL_K.crowdStam;
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]]; if (!ok(a) || a.stun > 0) continue;
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (!all && Math.abs(angDiff(p.ang, Math.atan2(dy, dx))) > 1.6) continue;
    a.vx = dx / d * 210; a.vy = dy / d * 210; a.atkT = Math.max(a.atkT || 0, 0.25); a.bite = 0;
  }
}
/* once per step from updatePlayer, before movement and the weapon */
function melStep(p, dt) {
  melFresh(p); MEL.last = G.t;
  p.meleeT = Math.max(0, p.meleeT - dt);
  const down = p.diveT > 0 || p.jumpT > 0 || p.ragT > 0;
  if (MEL.pend) { // lunging: his own legs carry him, so walls, slopes and footprints work as always
    const a = MEL.pend, m = MELEE[MEL.id], dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 1; MEL.pendT -= dt;
    if (down) { MEL.pend = null; MEL.t = 9; p.swing = 0; }
    else if (d <= m.range + a.r + p.r - 4 || MEL.pendT <= 0 || a.hp <= 0 || !melClear(p, a, m)) melStrike(p);
    else { p.vx = dx / d * MEL_K.lungeV; p.vy = dy / d * MEL_K.lungeV; }
  } else if (MEL.t < 9) {
    const t0 = MEL.t; MEL.t += dt; if (MEL.t >= MEL.an.t) MEL.t = 9;
    if (!MEL.done && MEL.t >= MEL.an.w + 0.016) { MEL.done = true; melContact(p); }
    if (MEL.t < 9) for (let i = 1; i <= 6; i++) melSample(p, t0 + dt * i / 6);
    if (MEL.kind === 'td') melTdStep(p, dt, down);
  } else MEL.t = 9;
  if (!MEL.pend) p.swing = MEL.t < 9 ? MEL.an.t - MEL.t : 0;
  if (p.swing > 0) { MEL.rise = 1; p.fireT = Math.max(p.fireT, 0.02); if (p.reloadT > 0 && !down && !(p.proneT > 0)) p.reloadT += dt; } // arms busy: no shot, and a reload waits where it was
  else MEL.rise = Math.max(0, MEL.rise - dt * (mouse.down ? 16 : 8)); // the gun comes back up, at once if you want to shoot
  melPose(p, dt);
  if (p.meleeT <= 0 && !MEL.pend && G.t - MEL.buf < MEL_K.buffer && !G.menu.open) { if (melBusy(p)) MEL.buf = Math.max(MEL.buf, G.t - 0.1); else if (MELEE[meleeHand()].attack) meleeAttack(); else melSwing(p); } // flung: the press waits for the landing
}
/* where the blade is at time t of the swing: angle off the aim, height, share of the sweep done */
function melBlade(t) {
  const A = MEL.an, b = MEL.b, u = clamp((t - A.w) / A.s, 0, 1), e = 1 - Math.pow(1 - u, 2.2);
  b.u = u; b.q = lerp(A.a0, A.a1, e) + (u >= 1 ? (A.a1 < 0 ? -0.12 : 0.12) * Math.min(1, (t - A.w - A.s) / 0.1) : u <= 0 ? 0.12 : 0); b.z = lerp(A.z0, A.z1, e);
  b.r = MEL.fist && MEL.kind !== 'run' ? A.r1 * (0.5 + 0.5 * Math.sin(Math.min(1, 0.25 + u * 0.75) * Math.PI / 2)) : A.r1; return b;
}
function melSample(p, t) { // the ribbon is laid in the world, six samples a step
  const A = MEL.an, b = melBlade(t); if (MEL.own || b.u <= 0 || b.u >= 1) return;
  const q = MEL.ang + b.q * p.swingSide, c = Math.cos(q), s = Math.sin(q), o = MEL.i * 7, T = MEL.tr, h = p.z > 0 ? p.z : 0;
  T[o] = p.x + c * A.r0; T[o + 1] = p.y + s * A.r0; T[o + 2] = b.z + h + 2; T[o + 3] = p.x + c * b.r; T[o + 4] = p.y + s * b.r; T[o + 5] = b.z + h - 3; T[o + 6] = G.t;
  MEL.i = (MEL.i + 1) % MEL.N; MEL.k = Math.min(MEL.k + 1, MEL.N);
}
/* the drawn blade meets the target: freeze, blood or sparks along the cut, the picture shoved with the blow */
function melContact(p) {
  if (!MEL.hit) return;
  const heavy = MEL.kind === 'heavy' || MEL.kind === 'run', side = p.swingSide, fist = MEL.fist, tx = Math.sin(MEL.ang) * side, ty = -Math.cos(MEL.ang) * side; let wall = false;
  for (let i = 0; i < MEL.nh; i++) {
    const h = MEL.hits[i]; if (h.kind === 'bounce') wall = true;
    if (i >= 4) continue; // a crowd: enough is enough
    if (h.kind === 'bounce' || h.mach) sparkHit(h.x, h.y, -h.dx, -h.dy, fist ? 2 : 4, 'a');
    else if (!fist && G.faction !== CODA_ID) ichor(h.x, h.y, h.dx, h.dy, h.dead ? 2 : heavy ? 7 : 4, '#c8801c', heavy ? 300 : 230);
    if (fist) burst(h.x, h.y, 5, '#fff1c0', 110, 0.2, 2.2);
  }
  feelStop(heavy ? 0.06 : fist ? 0.045 : 0.03);
  const c = fist ? 1 : 0.45, k = heavy ? 6 : fist ? 4 : 3; feelKick(Math.cos(MEL.ang) * c + tx * (1 - c * 0.7), Math.sin(MEL.ang) * c + ty * (1 - c * 0.7), wall ? -k : k); // a blow stopped by armour jars back
  feelShake(heavy ? 5 : fist ? 3 : 2); if (heavy) feelPunch(0.02);
}
/* the soldier's body: shoulders turn with the blade, a step into the blow, back to rest */
function melPose(p, dt) {
  const q = poseSlot(p, 'melee');
  let f = 0, s = 0, z = 0, r = 0, k = 1 - Math.exp(-dt * 16);
  if (p.swing > 0) {
    const A = MEL.an, b = melBlade(MEL.pend ? 0 : MEL.t), sd = p.swingSide; k = 1 - Math.exp(-dt * 55);
    const end = MEL.pend ? 0 : clamp((MEL.t - A.w - A.s) / (A.t - A.w - A.s), 0, 1), ease = 1 - end * end * (3 - 2 * end);
    r = b.q * A.turn * sd * ease; f = (b.u > 0 ? A.f : -2.5) * ease; s = -b.q * 1.5 * sd * ease;
    if (MEL.kind === 'heavy') z = MEL.fist ? (b.u > 0 ? 3 : -2) * ease : (b.u > 0 ? -3 : 3) * ease; // up with the fist, down with the knife
    if (MEL.kind === 'td') { const l = clamp((MEL.t - 0.15) / 0.12, 0, 1) * ease; z = -7 * l; f = (4 + 6 * b.u) * ease - 3 * l; } // bends down with the body
  }
  q.f += (f - q.f) * k; q.s += (s - q.s) * k; q.z += (z - q.z) * k; q.r += (r - q.r) * k;
  const g = MEL.rise; q.gr = V25.on && !(p.swing > 0) ? 0.8 * g * g : 1.15 * g * g * (3 - 2 * g); q.gf = -9 * g * g; // top-down the gun hangs at his right hip while he swings
  if (Math.abs(q.f) + Math.abs(q.s) + Math.abs(q.z) + Math.abs(q.r) * 20 < 0.05 && !(p.swing > 0)) q.f = q.s = q.z = q.r = 0;
}

/* ---------- takedowns ---------- */
/* from tryTakedown: a was just finished (or, a heavy, stabbed). Plays the grab on the first one of the swing */
function melTakedown(a, p) {
  if (MEL.p !== p || p.mech || p.car || p.emp || (MEL.kind === 'td' && MEL.t < 9 && MEL.vic)) return;
  melPlay(p, 'td'); p.swingSide = -p.swingSide; // the blow already picked a side
  MEL.kind = 'td'; MEL.done = true; MEL.hp = p.hp; MEL.n = 0; MEL.fist = meleeHand() === 'fists'; p.meleeT = Math.max(p.meleeT, MEL_K.tdT);
  if (a.hp > 0) return;
  for (let i = 1; i <= 12; i++) { // its corpse waits until he has laid it down
    const d = DECALS[(decalIdx - i + DECALS.length) % DECALS.length];
    if (d.on && d.kind === 3 && d.type === a.type && d.t0 === G.t) { d.on = false; MEL.vic = a; MEL.cd = d; MEL.w = G.world; MEL.cdT = d.t0; MEL.vx = a.x; MEL.vy = a.y; MEL.vang = a.ang; a.vx = a.vy = 0; break; }
  }
}
function melVicEnd() { // laid down, or dropped
  const d = MEL.cd, a = MEL.vic; MEL.vic = MEL.cd = null;
  if (!a || !d || MEL.w !== G.world || d.on || d.t0 !== MEL.cdT || d.type !== a.type) return; // the slot went to something else: let it be
  d.on = true; d.t0 = G.t;
}
function melTdStep(p, dt, down) {
  if (p.hp < MEL.hp - 0.01 || down) { MEL.t = 9; MEL.buf = -9; p.meleeT = 0; melVicEnd(); return; } // hurt: hands free at once
  if (MEL.t >= 9) { melVicEnd(); return; }
  p.vx *= 0.5; p.vy *= 0.5; // his weight is on the body
  if (MEL.t < 0.16) feelPunch(0.004); // a soft push in
  const a = MEL.vic; if (!a) return;
  const k = clamp(MEL.t / 0.09, 0, 1), dx = p.x + Math.cos(MEL.ang) * (a.r + 13) - MEL.vx, dy = p.y + Math.sin(MEL.ang) * (a.r + 13) - MEL.vy;
  a.x = MEL.vx + dx * k * 0.7; a.y = MEL.vy + dy * k * 0.7; a.ang = MEL.vang + Math.sin(MEL.t * 55) * 0.16 * Math.max(0, 1 - MEL.t / 0.22); a.flash = 0; // dragged in, a last struggle
  if (MEL.t > 0.27) melVicEnd();
}
function melVictim() { return MEL.vic && MEL.w === G.world && !G.player.dead ? MEL.vic : null; } // 09-render draws it with the living

/* ---------- drawing (pure) ---------- */
/* the cut: a crescent through the air, pointed at both ends, laid over the same ground points in both views. Drawn last, over blood and bodies.
   Short quads fading along the ARC, so the middle of a wide cut doesn't vanish; batched as plain fills */
function melDrawTrail(sx, sy) {
  if (!MEL.k || MEL.kind === 'td' || G.player.dead) return;
  const T = MEL.tr, N = MEL.N, L = MEL.an.life; let n = 0;
  while (n < MEL.k && G.t - T[((MEL.i - 1 - n + N) % N) * 7 + 6] < L) n++;
  if (n < 6) return;
  const P = V25.on, gz = P ? groundZ(G.player.x, G.player.y) : 0, fist = MEL.fist, rgb = fist ? '255,236,205' : '226,241,255', A = (fist ? 0.3 : 0.5) * (1 - 0.45 * DN.dark) * clamp(1.2 - 1.4 * (G.t - T[((MEL.i - 1 + N) % N) * 7 + 6]) / L, 0, 1), W = MEL.kind === 'plain' ? 0.4 : 0.55, R = P ? 0.88 : 1;
  ctx.save(); worldMul(ctx, sx, sy); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'lighter';
  let px = 0, py = 0, qx = 0, qy = 0;
  for (let j = 0; j < n; j++) {
    const o = ((MEL.i - 1 - j + N) % N) * 7, u = j / (n - 1), v = Math.sin(Math.PI * Math.pow(1 - u, 1.6)) * W + 0.02, up0 = P ? v25Lift(gz + T[o + 2]) : 0, up1 = P ? v25Lift(gz + T[o + 5]) : 0;
    const x = lerp(T[o], T[o + 3], R), y = lerp(T[o + 1], T[o + 4], R) + up1, ix = lerp(x, T[o], v), iy = lerp(y, T[o + 1] + up0, v);
    if (j) {
      const a = A * Math.pow(1 - u, 0.8) + 0.02;
      ctx.fillStyle = 'rgba(' + rgb + ',' + a.toFixed(3) + ')'; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.lineTo(ix, iy); ctx.lineTo(qx, qy); ctx.closePath(); ctx.fill();
      if (!fist) { ctx.strokeStyle = ctx.fillStyle; ctx.lineWidth = 1.7 * (1 - u) + 0.3; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(x, y); ctx.stroke(); } // the edge catches the light
    }
    px = x; py = y; qx = ix; qy = iy;
  }
  ctx.restore();
}
/* top-down: the arm and what is in the fist, in the soldier's own frame (already turned by the pose) */
function melDrawArm(p) {
  const b = melBlade(MEL.pend ? 0 : MEL.t), sd = p.swingSide, q = b.q * sd - (p.poses && p.poses.melee ? p.poses.melee.r : 0), K = 1 / 1.38, c = Math.cos(q), s = Math.sin(q), end = MEL.pend ? 0 : clamp((MEL.t - 0.13) / (MEL.an.t - 0.13), 0, 1);
  const hr = (MEL.fist ? b.r : MEL.kind === 'heavy' ? 25 : 22) * K * (1 - end * 0.45), sy = MEL.fist ? sd * 8 : 8, hx = c * hr, hy = s * hr; // knife: always the right arm; fists: the shoulder on the side it comes from
  ctx.lineCap = 'round'; ctx.strokeStyle = '#23262a'; ctx.lineWidth = 6.6; ctx.beginPath(); ctx.moveTo(2, sy); ctx.quadraticCurveTo(hx * 0.45 + 2, hy * 0.45 + sy * 0.8, hx, hy); ctx.stroke();
  ctx.strokeStyle = '#5f6356'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#aaa48c'; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(hx * 0.62 + 1, hy * 0.62 + sy * 0.3); ctx.lineTo(hx * 0.86, hy * 0.86 + sy * 0.08); ctx.stroke(); // sleeve and forearm plate
  if (!MEL.fist) { ctx.save(); ctx.translate(hx, hy); ctx.rotate(q + 0.25 * sd * (1 - 2 * b.u)); // the wrist leads, then whips through
    ctx.fillStyle = '#16181c'; ctx.fillRect(-3, -1.7, 7, 3.4); ctx.fillStyle = '#6a717a'; ctx.beginPath(); ctx.moveTo(4, -2.1); ctx.lineTo(15, -1.6); ctx.lineTo(19, 0.6); ctx.lineTo(4, 2.1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#eef3f8'; ctx.beginPath(); ctx.moveTo(4, 0.4); ctx.lineTo(19, 0.6); ctx.lineTo(4, 2.1); ctx.closePath(); ctx.fill(); ctx.restore(); }
  ctx.fillStyle = '#25282d'; ctx.beginPath(); ctx.arc(hx, hy, MEL.fist ? 4.4 : 3.3, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(214,224,238,.35)'; ctx.beginPath(); ctx.arc(hx - 0.8, hy - 1, MEL.fist ? 2.2 : 1.5, 0, TAU); ctx.fill();
}
/* 2.5D: the blade as its own atlas, or bare hands (the body holds them out and turns with the pose). bob = the body's */
function melDrawBlade25(p, bob) {
  if (MEL.fist || !pl25Ok('gun-knife')) return;
  const b = melBlade(MEL.pend ? 0 : MEL.t), q = p.ang + b.q * p.swingSide * (p.swing < 0.1 ? 0.6 + p.swing * 4 : 1), R = 22;
  pl25Cell('gun-knife', pl25Yaw(q, 32), Math.cos(q) * R, Math.sin(q) * R, bob + (b.z - 36) * 0.75);
}
