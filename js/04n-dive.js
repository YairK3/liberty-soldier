/* ===================== combat feel: dive, roll, getting up, jump pack (docs/feel.md) =====================
   One dive, by p.diveE = seconds since take-off (diveGo → diveStep, called from the dive branch of updatePlayer):
     0    .. 0.28  in the air: a burst that starts at full speed; bites can't land for the first 0.25 s (bugHit), no shooting
     0.28 .. 0.65  on his belly, sliding out: he turns towards the aim and shoots (diveGun), dust and a scrape on the ground
     0.65 .. 0.80  getting up. Same length, distance and stamina as the old constant-speed dive.
   Dive key still down after the slide = stays prone: tighter shots, hidden, half blast damage, but he can't move. Letting go, or pressing
   any move key, gets him up. A direction PRESSED while sliding = he rolls out that way (DIVE.roll) for a little stamina.
   Outside this file a dive looks as it always did: p.diveT > 0 (first 0.45 s), then p.proneT > 0 while he lies or gets up; p.diveA = where the body points.
   Early presses are kept (p.diveBuf, p.useBuf) and happen as soon as they can.
   Perfect dodge: diveThreat looks, at take-off, for a bite, lunge, shot, glob or rocket about to hit the spot he leaves. If that
   moment passes and he took no damage: a short slow beat, a whoosh and some stamina back.
   The pose slot 'dive' (04n-feel) holds the stretch, tuck and the gun's turn against the body; diveTick eases it back to rest. */
const DIVE = {
  cost: 0.25, len: 118.8, air: 0.28, down: 0.45, slide: 0.65, end: 0.8, fade: 8, // units and seconds; fade = how fast the slide dies away
  rest: 0.95, sprint: 1.1,                                                       // distance: from standing, from a full sprint (walking = 1)
  turn: 11, gun: 0.95,                                                           // belly turn (rad/s); how far the gun may point away from the body
  up: 0.2, buf: 0.4, again: 0.7,                                                 // getting up; how long an early press is kept; earliest next dive
  roll: 0.3, rollV: 235, rollCost: 0.06,
  see: 0.3, back: 0.12, beat: 0.1,                                               // perfect dodge: hits due within this, stamina back, slow beat
  peak: 0
};
function diveSpeed(t) { return t < DIVE.air ? 1 - 0.1 * t / DIVE.air : t < DIVE.slide ? 0.9 * Math.exp((DIVE.air - t) * DIVE.fade) : 0; } // share of the peak
{ let s = 0; for (let t = 0; t < DIVE.slide; t += 1 / 60) s += diveSpeed(t) / 60; DIVE.peak = DIVE.len / s; }
const DIVE_KEYS = ['KeyD', 'ArrowRight', 'KeyA', 'ArrowLeft', 'KeyS', 'ArrowDown', 'KeyW', 'ArrowUp'];
/* move keys as bits; none while they type a code */
function diveMask() { if (G.menu.open || G.termPanel) return 0; const mu = CM.mute; let m = 0; for (let i = 0; i < 8; i++) if (keys[DIVE_KEYS[i]] && !(mu && mu[DIVE_KEYS[i]])) m |= 1 << i; return m; }
const DIVE_D = { x: 0, y: 0 };
function diveDir(m) { const x = (m & 3 ? 1 : 0) - (m & 12 ? 1 : 0), y = (m & 48 ? 1 : 0) - (m & 192 ? 1 : 0), l = Math.hypot(x, y) || 1; DIVE_D.x = x / l; DIVE_D.y = y / l; return !!(x || y); }

/* the dive key (11-main). What only has to wait a moment is kept. */
function startDive() {
  const p = G.player; if (p.dead || p.dropT > 0 || p.mech || p.car || p.emp || G.menu.open || G.termPanel) return;
  if (diveGo(p, 0, 0)) return;
  p.diveBuf = DIVE.buf; p.diveBx = p.diveBy = 0; if (diveDir(diveMask())) { p.diveBx = DIVE_D.x; p.diveBy = DIVE_D.y; }
}
function diveGo(p, bx, by) {
  if (p.dead || p.dropT > 0 || p.jumpT > 0 || p.diveT > 0 || p.ragT > 0 || p.stam < DIVE.cost || G.menu.open || G.termPanel) return false;
  if (p.proneT > 0 && (p.rollT > 0 || !(p.diveE > DIVE.again)) || (p.z || 0) > 2) return false;
  let ux, uy; if (diveDir(diveMask())) { ux = DIVE_D.x; uy = DIVE_D.y; } else if (bx || by) { ux = bx; uy = by; } else { ux = Math.cos(p.ang); uy = Math.sin(p.ang); }
  const run = Math.max(0, p.vx * ux + p.vy * uy), k = run < 165 ? lerp(DIVE.rest, 1, run / 165) : lerp(1, DIVE.sprint, Math.min(1, (run - 165) / 85)); // speed he already has that way carries on
  const v = DIVE.peak * k * (injured('leg') ? INJ.legDive : 1); // a hurt leg: a short dive
  diveThreat(p); // before he leaves the spot
  p.stam -= DIVE.cost; p.diveA = Math.atan2(uy, ux); p.dvx = ux * v; p.dvy = uy * v; p.diveT = DIVE.down; p.proneT = 0;
  p.diveE = 0; p.diveLow = p.diveUp = false; p.diveBuf = p.rollT = 0; p.rollBuf = 0; p.dK = diveMask(); p.sprint = false;
  AU.play('swing'); diveDust(p, 5, -ux * 60, -uy * 60, 7);
  return true;
}
/* one step lying down: from updatePlayer, which returns right after */
function diveStep(p, dt) {
  const e = p.diveE = (p.diveE || 0) + dt, air = (p.z || 0) > 2, tap = p.dTap; // tap: a move key went down this step (diveTick)
  const gun = diveGun(p);
  if (p.rollT > 0) { rollStep(p, dt); diveReload(p, dt); return; }
  const f = diveSpeed(e - dt), vx = p.dvx * f, vy = p.dvy * f;
  if (f > 0) { const x = p.x, y = p.y; moveOnFoot(p, vx * dt, vy * dt, false); if (p.diveLow && !air) diveScrape(p, Math.hypot(p.x - x, p.y - y)); }
  p.vx = vx * 0.3; p.vy = vy * 0.3; // what enemies lead by, as before
  if (!p.diveLow && e >= DIVE.air && !air) { // belly down
    p.diveLow = true; AU.play('step', 2.4); feelKick(p.dvx / DIVE.peak, p.dvy / DIVE.peak, 2.5); feelShake(1.2); diveDust(p, 7, p.dvx * 0.25, p.dvy * 0.25, 9);
  }
  if (e > 0.1) { const d = angDiff(p.diveA, p.ang), st = DIVE.turn * dt; if (Math.abs(d) > 0.25) p.diveA += clamp(d - Math.sign(d) * 0.25, -st, st); } // twists round to face the aim
  if (tap && e > 0.12 && diveDir(tap)) { p.rollBuf = 1; p.rollX = DIVE_D.x; p.rollY = DIVE_D.y; } // pressed early in the flight it is still that dive's direction
  if (p.diveT > 0) { p.diveT -= dt; if (p.diveT <= 0) p.proneT = DIVE.end - DIVE.down; }
  else p.proneT -= dt;
  if (p.rollBuf && p.diveLow && e > 0.34 && e < DIVE.slide + 0.1) { p.rollBuf = 0; if (p.stam >= DIVE.rollCost && !air && !injured('leg')) { rollGo(p); return; } } // limping men don't roll: he just gets up
  if (p.diveT <= 0) {
    if (air) p.proneT = Math.max(p.proneT, DIVE.up); // still falling off a ledge
    else if (e > DIVE.end - DIVE.up && !p.diveUp) {
      if (keys.KeyC && !(tap && e > DIVE.slide)) { // stays down
        p.proneT = DIVE.up;
        if (e > DIVE.slide) p.stam = Math.min(1, p.stam + dt * 0.22 * (hasBooster('lungs') ? 1.4 : 1) * (G.hz && G.hz.k === 'heat' ? 0.5 : 1) * envStam() * armourWt().stam); // gets his breath back as if standing still
      } else p.diveUp = true;
    }
    if (p.proneT <= 0) diveStand(p, 70);
  }
  if (gun) { gunStep(p, dt, carrying()); G.bloom = Math.min(G.bloom, 7); } else { p.fireT -= dt; diveReload(p, dt); }
}
function diveStand(p, v) { p.proneT = p.diveT = p.rollT = 0; p.riseT = 0.14; p.fpX = null; if (diveDir(diveMask())) { p.vx = DIVE_D.x * v; p.vy = DIVE_D.y * v; } }
/* can he shoot lying down? On the ground, not rolling, and the gun reaches round to where he aims */
function diveGun(p) { return (p.diveT > 0 || p.proneT > 0) && p.diveLow && !(p.rollT > 0) && !((p.z || 0) > 2) && Math.abs(angDiff(p.diveA, p.ang)) <= DIVE.gun; }
/* spread of his shots: a little wild while he slides, steady once he lies still */
function diveSteady(p) { return p.diveT > 0 || p.proneT > 0 ? p.diveE < DIVE.slide - 0.1 ? 1.2 : 0.6 : 1; }
/* reloads go on through dives, rolls and jumps (updatePlayer's own reload lines don't run then) */
function diveReload(p, dt) {
  if (!(p.reloadT > 0)) return; const w = curWeapon();
  if (w.def.w2) { w2ReloadTick(p, w, dt); return; }
  p.reloadT -= dt; if (p.reloadT <= 0) { w.ammo = w.def.mag; if (!w.def.inf) w.mags--; p.reloadT = 0; }
}
/* rolling out of the slide: off his belly, over the shoulder and onto his feet, already running */
function rollGo(p) { p.stam -= DIVE.rollCost; p.rollT = DIVE.roll; p.diveT = 0; p.proneT = DIVE.roll; AU.play('swing'); diveDust(p, 4, -p.rollX * 50, -p.rollY * 50, 7); }
function rollStep(p, dt) {
  p.fireT -= dt; const f = 1 - p.rollT / DIVE.roll, v = lerp(DIVE.rollV, 165, f); // hands over to running speed
  p.rollT -= dt; p.proneT = Math.max(p.rollT, 0.001);
  moveOnFoot(p, p.rollX * v * dt, p.rollY * v * dt, false); p.vx = p.rollX * v * 0.3; p.vy = p.rollY * v * 0.3;
  p.diveA += clamp(angDiff(p.diveA, Math.atan2(p.rollY, p.rollX)), -20 * dt, 20 * dt);
  if (p.rollT > 0) return;
  AU.play('step', 1.6); diveStand(p, 165); p.vx = p.rollX * 165; p.vy = p.rollY * 165;
}
/* every step on foot, before ragdoll and dive: early presses, the dodge check, and the pose */
function diveTick(p, dt) {
  const m = diveMask(); p.dTap = m & ~(p.dK || 0); p.dK = m;
  if (p.diveBuf > 0) { p.diveBuf -= dt; if (diveGo(p, p.diveBx, p.diveBy)) p.diveBuf = 0; }
  if (p.useBuf > 0) { p.useBuf -= dt; if (p.diveT <= 0 && p.proneT > 0) p.diveUp = true; if (!(p.dropT > 0 || p.ragT > 0 || p.diveT > 0 || p.proneT > 0 || p.jumpT > 0) && !G.menu.open && !G.termPanel) { p.useBuf = 0; interact(); } } // E pressed on the way down
  if (p.dodgeT > 0) { p.dodgeT -= dt; if (p.dodgeT <= 0) diveDodged(p); }
  const q = poseSlot(p, 'dive'), lie = (p.diveT > 0 || p.proneT > 0) && !(p.ragT > 0); let sx = 1, sy = 1, z = 0, gr = 0, f = 0;
  if (p.riseT > 0) p.riseT -= dt;
  if (lie && p.rollT > 0) { const k = Math.sin((1 - p.rollT / DIVE.roll) * Math.PI); sx = 1 - 0.38 * k; sy = 1 + 0.06 * k; z = 9 * k; } // tucked up
  else if (lie) {
    if (p.diveE < DIVE.air) { const k = Math.sin(p.diveE / DIVE.air * Math.PI); sx = 1 + 0.13 * k; sy = 1 + 0.05 * k; } // long and a bit nearer the eye
    else if (p.diveLow && p.diveE < DIVE.air + 0.14) { const k = 1 - (p.diveE - DIVE.air) / 0.14; sx = 1 - 0.09 * k; sy = 1 + 0.08 * k; }
    if (p.diveUp && p.proneT < 0.12) { const k = 1 - p.proneT / 0.12; sx = 1 - 0.14 * k; z = 5 * k; } // knees under him
    if (p.diveE > 0.1) gr = clamp(angDiff(p.diveA, p.ang), -DIVE.gun, DIVE.gun);
  } else if (p.riseT > 0) { const k = p.riseT / 0.14; sx = 1 - 0.1 * k; sy = 1 - 0.05 * k; z = -4 * k; }
  if (p.jumpT > 0) { const k = clamp((p.jumpMax - p.jumpT) / 0.12, 0, 1); sx = lerp(0.84, 1.05, k); sy = lerp(1.12, 1, k); f = -2 * (1 - k); } // crouch, then stretched by the thrust
  else if (p.landT > 0) { p.landT -= dt; const k = Math.max(0, p.landT / 0.16), s = Math.sin(Math.min(1, k * 1.4) * Math.PI / 2); sx = 1 - 0.15 * s; sy = 1 + 0.12 * s; z = -5 * s; } // knees take it
  const k = lie || p.jumpT > 0 ? 1 - Math.exp(-dt * 40) : 1 - Math.exp(-dt * 30);
  q.sx += (sx - q.sx) * k; q.sy += (sy - q.sy) * k; q.z += (z - q.z) * k; q.f += (f - q.f) * k; q.gr = lie ? gr : 0;
}
/* 2.5D: how high the body is over the ground in a dive (07p): a flat leap, then a small bounce off the ground */
function diveLift(p) { const e = p.diveE || 0; return e < DIVE.air ? Math.sin(e / DIVE.air * Math.PI) * 15 : e < DIVE.air + 0.1 ? Math.sin((e - DIVE.air) * 10 * Math.PI) * 2.5 : 0; }

/* ---------- perfect dodge ---------- */
const DIVE_LUNGE = { hunter: [2, 540], brute: [2, 340], charger: [2, 380], shear: [4, 440], alpha: [6, 390] }; // state in which they fly at you, and how fast
/* is something about to hit the spot he stands on? Sets p.dodgeT = when */
function diveThreat(p) {
  p.dodgeT = 0; let best = 9; const h25 = G.world.h25;
  if (G.tut || shieldBlocks(p.x, p.y)) return;
  queryAliens(p.x, p.y, 170 + ALIEN_REACH);
  for (let i = 0; i < nearN; i++) {
    const a = G.aliens[NEAR[i]]; if (a.hp <= 0 || a.stun > 0 || a.stag > 0 || a.emerge > 0 || a.under || a.tut || (h25 && !s25Reach(a))) continue;
    const dx = p.x - a.x, dy = p.y - a.y;
    if (a.bite > 0 && dx * dx + dy * dy < (a.r + p.r + 14) ** 2) { best = Math.min(best, a.bite); continue; }
    const L = DIVE_LUNGE[a.alpha ? 'alpha' : a.type]; if (!L || a.state !== L[0] || a.hitDone) continue;
    const t = diveMeet(dx, dy, a.chx * L[1], a.chy * L[1], a.r + p.r + 6); if (t >= 0 && t < a.stT) best = Math.min(best, t);
  }
  for (const b of BULLETS) if (b.on && b.from === 1 && !(h25 && !s25HitsPlayer(b, p))) { const t = diveMeet(p.x - b.x, p.y - b.y, b.vx, b.vy, p.r + 5); if (t >= 0 && t < b.life && t < best && lineOfSight(b.x, b.y, p.x, p.y)) best = t; }
  for (const l of G.lobs) if (d2(l.tx, l.ty, p.x, p.y) < (60 + p.r) ** 2) best = Math.min(best, Math.max(0, l.flight - l.t));
  for (const r of G.machRockets) if (d2(r.tx, r.ty, p.x, p.y) < (50 + p.r) ** 2) best = Math.min(best, Math.max(0, r.flight - r.t));
  if (best > DIVE.see) return;
  p.dodgeT = best + 0.05; p.dodgeHp = p.hp + (p.pack && p.pack.sh || 0);
}
/* when a thing moving at (vx, vy) comes within R of a point (dx, dy) away; -1 = never */
function diveMeet(dx, dy, vx, vy, R) {
  const v = Math.hypot(vx, vy); if (v < 1) return -1; const al = (dx * vx + dy * vy) / v, q = R * R - (dx * dx + dy * dy - al * al);
  if (q <= 0 || al <= 0) return -1; return Math.max(0, al - Math.sqrt(q)) / v;
}
function diveDodged(p) {
  if (p.dead || p.ragT > 0 || p.hp + (p.pack && p.pack.sh || 0) < p.dodgeHp - 1) return; // it got him after all
  p.stam = Math.min(1, p.stam + DIVE.back); p.dodges = (p.dodges || 0) + 1; feelStop(DIVE.beat); feelPunch(0.02); AU.play('throw');
  const l = Math.hypot(p.dvx, p.dvy) || 1, ux = p.dvx / l, uy = p.dvy / l;
  for (let i = 0; i < 9; i++) { const s = rand(-17, 17), b = rand(0, 46); part(p.x - ux * b - uy * s, p.y - uy * b + ux * s, ux * 90, uy * 90, rand(0.16, 0.3), rand(1.4, 2.4), 'rgba(205,235,255,.75)', 0.9); } // torn air along his path
}

/* ---------- dust and scrapes ---------- */
function diveWet() { return typeof terrFoot === 'function' && terrFoot(G.player) === false; }
function diveDust(p, n, vx, vy, r) {
  if (diveWet()) { burst(p.x, p.y, n, 'rgba(170,205,225,.6)', 90, 0.35, 2.5); return; }
  if (!fxOn()) n = n >> 1;
  for (let i = 0; i < n; i++) { const q = part(p.x + rand(-9, 9), p.y + rand(-9, 9), vx * rand(0.4, 1.2) + rand(-45, 45), vy * rand(0.4, 1.2) + rand(-45, 45), rand(0.5, 0.9), r, 'rgba(150,130,110,.4)', 0.92, 13); q.kind = 3; }
}
function diveScrape(p, d) { // every 9 units slid: a scuff that thins out as he slows, and dust off his elbows
  p.scrD = (p.scrD || 0) + d; if (p.scrD < 9 || d < 0.6) return; p.scrD = 0;
  const l = Math.hypot(p.dvx, p.dvy) || 1, ux = p.dvx / l, uy = p.dvy / l, tf = typeof terrFoot === 'function' ? terrFoot(p) : null, w = clamp(d * 1.6, 3, 7);
  if (tf !== false) for (const s of [-5, 5]) addScar({ x: p.x - uy * s - ux * 8 + rand(-1, 1), y: p.y + ux * s - uy * 8 + rand(-1, 1), r: w, k: 5, rot: Math.atan2(uy, ux), t0: G.t, c: tf ? tf.c : G.world.pal.deco === 'frost' ? 'rgba(62,78,104,.4)' : 'rgba(26,16,8,.26)' });
  diveDust(p, 2, ux * 40, uy * 40, 6);
}

/* ---------- jump pack ---------- */
/* height along the jump, 0..1: kicked up hard, hangs, drops hard (09-render, 07f, 07p, 04k) */
function jumpArcAt(f) { return 1 - Math.pow(Math.abs(2 * f - 1), 2.4); }
function jumpArc(p) { return p.jumpT > 0 ? jumpArcAt(clamp(1 - p.jumpT / p.jumpMax, 0, 1)) : 0; }
function diveJumpGo(p) { p.rollT = 0; p.landT = 0; feelKick(0, 1, 4); feelShake(2.5); feelPunch(-0.02); }
function diveJumpLand(p) { // 80 kg from the sky
  const l = Math.hypot(p.jvx, p.jvy) || 1, ux = p.jvx / l, uy = p.jvy / l; p.landT = 0.16; p.fpX = null;
  if (diveDir(diveMask()) && DIVE_D.x * ux + DIVE_D.y * uy > 0.5) { p.vx = ux * 150; p.vy = uy * 150; } // lands running if he keeps pushing that way
  feelShake(5); feelKick(ux * 0.4, 1, 6); feelPunch(0.03);
  if (diveWet()) { diveDust(p, 14, 0, 0, 8); return; }
  for (let i = 0, n = fxOn() ? 14 : 7; i < n; i++) { const a = i / n * TAU, q = part(p.x + Math.cos(a) * 12, p.y + Math.sin(a) * 9, Math.cos(a) * 170, Math.sin(a) * 170, rand(0.5, 0.8), 8, 'rgba(150,130,110,.42)', 0.88, 16); q.kind = 3; } // a ring of dust rolls out
}
