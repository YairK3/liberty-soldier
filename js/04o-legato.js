/* Legato: rules, resin and top-down art hooks (registry: 04n-specials.js, docs/enemies.md, docs/aaa/enemy-legato.md). Its sheets are in 07t-legato25.js.
   A resin spinner on long legs. d.climb: cliffs don't stop it (04m). It looks for a perch 190-340 from you (a ledge, a rock, your flank), lays resin
   between you and itself, and now and then curls its tail over its head for 0.55 s and throws a strand at the spot you stand on.
   LEG.sn = the snare, at most one: 40% speed, no sprint, a slow pull towards the Legato. Dive, melee, stim, jump pack, stunning or killing it, or getting
   into anything with a hull ends it at once; then 4.2 s in which no strand is thrown. p.snareT, p.mireT are read by terrSpeed (06e) and updatePlayer.
   LEG.sh = the strand in flight, LEG.pt = resin patches (t < 0: the glob is still flying), LEG.fall = strands lying loose. */
const LGT = { wind: 0.55, hold: 2.5, slow: 0.4, pull: 24, imm: 4.2, spd: 430, min: 95, max: 400, patches: 4, life: 12, pr: 31, mire: 0.62, rush: 135, reach: 540 };
const LEG = { sn: null, sh: null, imm: 0, pt: [], fall: [], scanT: 0, tip: { x: 0, y: 0, z: 0 }, breaks: 0, last: '' };
special('legato', { name: 'Legato', r: 16, hp: 130, speed: 105, dmg: 12, atk: 5, color: '#c08a3a', dark: '#40301c', keep: 260, armor: 0, climb: true }, {
  fac: 'bugs', ready: true, max: 4, weight: () => 6,
  init(a) { a.pose = 0; a.resT = rand(1, 2.5); a.pickT = 0; a.rushT = 0; a.atkT = rand(1.2, 3); a.spot = { x: a.x, y: a.y, sc: -1e9 }; a.goto = null; a.pose25 = { x: 0, y: 0, z: 0 }; a.art25 = null; },
  step: legStep, face: legFace, marked: a => a.state !== 0,
  die(a) { if (LEG.sn && LEG.sn.a === a) legBreak('dead'); },
  start: legStart, tick: legTick, draw: legDraw,
  ground: legGround, air: legAir, lights: legLights, marks: legMarks,
});
function legStart() { LEG.sn = LEG.sh = null; LEG.imm = 0; LEG.pt.length = LEG.fall.length = 0; if (G.player) G.player.snareT = G.player.mireT = 0; if (typeof legLoad === 'function') legLoad(); }

/* ---------- AI ---------- */
function legStep(a, dt, p, dx, dy, dist, pAlive, searching) {
  const ux = dx / dist, uy = dy / dist, free = pAlive && !G.tut; a.goto = null; a.stT -= dt; a.resT -= dt; a.pickT -= dt; a.rushT -= dt;
  FLY.x = ux; FLY.y = uy; FLY.s = a.d.speed * G.diff.speed;
  if (a.state === 1) { // tail over the head: the way to stop it is a stagger, a stun or cover
    FLY.s = 0;
    if (a.stag > 0 || !free || !a.los && a.stT < 0.2) { a.state = 0; a.atkT = 1.6; return; }
    if (a.stT <= 0) { a.state = 0; a.atkT = a.d.atk * rand(0.85, 1.2); a.throwT = 0.22; legThrow(a, p); }
    return;
  }
  if (a.state === 2) { FLY.x = -ux; FLY.y = -uy; FLY.s = dist < 330 ? 26 : 0; return; } // reeling in: leans back on the line
  if (a.bite > 0) { a.bite -= dt; FLY.s *= 0.2; if (a.bite <= 0) { a.lunge = 0.12; if (pAlive && dist < a.r + p.r + 14) bugHit(a.d.dmg, a); } return; }
  if (!pAlive) { if (dist < 120) FLY.s = 0; return; }
  if (dist < a.r + p.r + 6 && a.nipT > G.t) { /* just bit: keep running */ }
  else if (dist < a.r + p.r + 6 && !(G.world.h25 && !s25Reach(a))) { a.nipT = G.t + 1.3; a.bite = 0.16; return; }
  if (dist < LGT.rush || a.rushT > 0) { legRush(a, ux, uy, dist); return; }
  if (free && a.los && a.atkT <= 0 && dist > LGT.min && dist < LGT.max && !LEG.sn && !LEG.sh && LEG.imm <= 0 && !legHull(p) && !(p.inv > 0.6)) {
    a.state = 1; a.stT = LGT.wind; FLY.s = 0; LEG.sh = null; AU.play('orbcharge', 2, a.x, a.y); AU.play('growl', 0, a.x, a.y); return;
  }
  if (free && a.los && a.resT <= 0 && dist > 165 && dist < 460) legLay(a, p, dx, dy, dist);
  // perch
  const q = a.spot; let sd = Math.hypot(q.x - a.x, q.y - a.y);
  if (a.pickT <= 0) { a.pickT = rand(1.5, 2.4); legPick(a, p); sd = Math.hypot(q.x - a.x, q.y - a.y); }
  if (q.sc > -1e8 && sd > 14) { FLY.x = (q.x - a.x) / sd; FLY.y = (q.y - a.y) / sd; FLY.s *= Math.min(1.15, 0.35 + sd / 60); a.goto = q; }
  else if (q.sc <= -1e8) { if (dist < a.d.keep) { FLY.x = -ux; FLY.y = -uy; } }
  else FLY.s = 0;
}
/* rushed: along the slope or the foot of the cliff if there is one, else away and to the side; keeps that side for a moment */
function legRush(a, ux, uy, dist) {
  if (a.rushT <= 0) {
    a.rushT = rand(0.7, 1.1); let tx = -uy * a.side, ty = ux * a.side;
    if (G.world.h25) { const e = 22, gx = h25At(a.x + e, a.y) - h25At(a.x - e, a.y), gy = h25At(a.x, a.y + e) - h25At(a.x, a.y - e), l = Math.hypot(gx, gy); if (l > 5) { const s = -gy * -ux + gx * -uy >= 0 ? 1 : -1; tx = -gy / l * s; ty = gx / l * s; } }
    if (rockHit(a.x + tx * 60, a.y + ty * 60, a.r)) { tx = -tx; ty = -ty; a.side = -a.side; }
    a.rx = tx; a.ry = ty; a.pickT = 0;
  }
  const w = dist < 90 ? 0.8 : 0.55, x = a.rx - ux * w, y = a.ry - uy * w, l = Math.hypot(x, y) || 1; FLY.x = x / l; FLY.y = y / l; FLY.s *= 1.5;
}
/* the best of a few places round the soldier (and the one it has): high ground at an edge, a rock to stand by, his flank, not far */
function legPick(a, p) {
  const w = G.world, q = a.spot, pz = w.h25 ? h25At(p.x, p.y) : 0, a0 = Math.atan2(a.y - p.y, a.x - p.x); let bx = q.x, by = q.y, best = q.sc > -1e8 ? legScore(a, p, q.x, q.y, pz) + 18 : -1e9;
  if (best < -40) best = -1e9;
  for (let i = 0; i < 9; i++) {
    const an = a0 + (i ? rand(-1.9, 1.9) : 0), d = rand(190, 340), x = p.x + Math.cos(an) * d, y = p.y + Math.sin(an) * d; if (!freeSpot(x, y, a.r)) continue;
    let s = legScore(a, p, x, y, pz); if (s <= best) continue; if (!lineOfSight(x, y, p.x, p.y)) { s -= 70; if (s <= best) continue; }
    best = s; bx = x; by = y;
  }
  q.x = bx; q.y = by; q.sc = best;
}
function legScore(a, p, x, y, pz) {
  const d = Math.hypot(x - p.x, y - p.y); if (d < 150 || d > 400) return -60; let s = -Math.hypot(x - a.x, y - a.y) * 0.13 + Math.abs(angDiff(p.ang, Math.atan2(y - p.y, x - p.x))) * 13;
  if (G.world.h25) { const dz = h25At(x, y) - pz; if (dz > 15) s += Math.min(90, dz) * 1.1 + (h25Clr(x, y) < 44 ? 25 : 0); }
  const L = rocksAt(x, y); for (let i = 0; i < L.length; i++) { const r = L[i].r + a.r + 34; if (d2(x, y, L[i].x, L[i].y) < r * r) { s += 24; break; } }
  for (let i = 0; i < LEG.pt.length; i++) if (d2(x, y, LEG.pt[i].x, LEG.pt[i].y) < 2500) s -= 8;
  return s;
}
function legFace(a, dt, dx, dy) { // watches you while it sidesteps; turns to run when rushed
  const run = a.rushT > 0 && a.state === 0 && !(a.bite > 0), t = run ? Math.atan2(a.vy, a.vx) : a.throwT > 0 ? a.thA : Math.atan2(dy, dx);
  a.ang += angDiff(a.ang, t) * Math.min(1, dt * (a.state === 1 ? 5 : run ? 9 : 7));
}
const legHull = p => !!(p.mech || p.car || p.emp);

/* ---------- strand ---------- */
/* the spinneret's opening: tail behind (pose 0) to curled over the head (2). z above the ground; top-down keeps the height out */
function legTip(a) {
  const k = clamp((a.pose || 0) / 2, 0, 1), f = lerp(-1.45, 0.38, k), z = lerp(1.0, 1.85, k) + 0.5 * k * (1 - k), O = LEG.tip, R = a.r, P = a.pose25;
  O.x = a.x + Math.cos(a.ang) * f * R + P.x; O.y = a.y + Math.sin(a.ang) * f * R + P.y; O.z = z * R + P.z + (V25.on || G.world.h25 ? groundZ(a.x, a.y) : 0); return O;
}
function legThrow(a, p) {
  const T = legTip(a), x = T.x, y = T.y, dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1, z0 = G.world.h25 ? h25At(a.x, a.y) + a.r * 1.8 : a.r * 1.8, z1 = (G.world.h25 ? h25At(p.x, p.y) : 0) + 13, life = (d + 46) / LGT.spd;
  a.thA = Math.atan2(dy, dx);
  LEG.sh = { a, x, y, sx: x, sy: y, z0, vx: dx / d * LGT.spd, vy: dy / d * LGT.spd, az: z0, vz: (z1 - z0) / (d / LGT.spd), life, t: 0, from: 1, g0: G.world.h25 ? h25At(a.x, a.y) : 0, dmg: 4, pen: 1 };
  AU.play('throw', 0, a.x, a.y); AU.play('acid', 0, a.x, a.y); addLight(x, y, 90, '255,190,90', 0.12, 0.7);
  for (let i = 0; i < 6; i++) { const an = a.thA + rand(-0.5, 0.5), q = part(x, y, Math.cos(an) * rand(60, 160), Math.sin(an) * rand(60, 160), rand(0.25, 0.45), rand(1.5, 3), '#ffc25a', 0.9); q.kind = 6; }
}
function legFly(dt, p) {
  const s = LEG.sh, w = G.world, n = Math.max(1, Math.ceil(LGT.spd * dt / 8)), h = dt / n; s.t += dt; let end = false;
  for (let i = 0; i < n && !end; i++) {
    s.x += s.vx * h; s.y += s.vy * h;
    if (w.h25 ? s25Step(s, h) : (s.az += s.vz * h, false)) end = true;
    else if (rockHit(s.x, s.y, 0) || (EMP.list.length && empBullet(s)) || shieldBlocks(s.x, s.y)) end = true;
    else if (!p.dead && p.dropT <= 0 && d2(s.x, s.y, p.x, p.y) < (p.r + 7) ** 2 && !(w.h25 && !s25HitsPlayer(s, p))) {
      if (legHull(p)) end = true; // splats on the hull
      else if (!(p.diveT > 0 || p.jumpT > 0 || p.ragT > 0 || p.inv > 0 || p.swing > 0)) { legCatch(s, p); return; } // dives under it, or cuts it out of the air
      else if (p.swing > 0) { end = true; AU.play('slash'); }
    }
  }
  if ((s.life -= dt) <= 0) end = true;
  if (end) { legDrop(s.a, s.x, s.y, s.az); legBits(s.x, s.y, s.az, 7); LEG.sh = null; AU.play('hit', 0, s.x, s.y); }
}
function legCatch(s, p) {
  LEG.sh = null; const hp = p.hp; hurtPlayer(s.dmg, false, s.a.x, s.a.y, 'Legato strand'); if (p.dead) return;
  if (s.a.hp <= 0 || LEG.imm > 0) return;
  LEG.sn = { a: s.a, t: LGT.hold, max: LGT.hold, t0: G.t, st: p.stims, heal: p.healT || 0 }; p.snareT = 0.1; p.sprint = false;
  s.a.state = 2; s.a.stT = LGT.hold; p.vx *= 0.3; p.vy *= 0.3; G.shake = Math.max(G.shake, 5); AU.play('stagger', 0, p.x, p.y); AU.play('acid', 0, p.x, p.y); legBits(p.x, p.y, 10 + groundZ(p.x, p.y), 10);
}
function legBreak(why) {
  const s = LEG.sn; if (!s) return; const p = G.player; LEG.sn = null; LEG.imm = LGT.imm; LEG.breaks++; LEG.last = why; p.snareT = 0;
  if (s.a.state === 2) { s.a.state = 0; s.a.atkT = Math.max(s.a.atkT, LGT.imm); }
  legDrop(s.a, p.x, p.y, groundZ(p.x, p.y) + 12, true); if (p.dead) return;
  legBits(p.x, p.y, 12 + groundZ(p.x, p.y), why === 'time' ? 5 : 12); if (why !== 'time') AU.play('slash', 0, p.x, p.y); else AU.play('hit', 0, p.x, p.y);
}
function legDrop(a, x, y, z, whip) { // the thread goes slack where it was; whip = it snaps back toward the Legato
  const T = legTip(a); if (LEG.fall.length > 3) LEG.fall.shift(); LEG.fall.push({ x0: T.x, y0: T.y, z0: T.z, x1: x, y1: y, z1: z, t: 0, max: 0.7, whip: !!whip });
}
function legBits(x, y, z, n) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = rand(30, 130), q = part(x, y + (V25.on ? v25Lift(z) : 0), Math.cos(a) * v, Math.sin(a) * v * V25.KY, rand(0.3, 0.6), rand(1.2, 2.8), Math.random() < 0.5 ? '#ffcf74' : '#b8741c', 0.92); q.kind = 6; } }
/* why the snare ends this frame, or null */
function legWhy(s, p) {
  const a = s.a;
  if (a.hp <= 0) return 'dead'; if (p.dead || p.dropT > 0 || G.result != null || G.state !== 'play') return 'gone'; if (legHull(p)) return 'hull';
  if (p.diveT > 0) return 'dive'; if (p.jumpT > 0 || p.ragT > 0) return 'jump'; if (p.swing > 0) return 'melee'; if (p.stims < s.st || p.healT > s.heal + 0.01) return 'stim';
  if (a.stun > 0 || a.stag > 0 || a.air || a.lure || a.prey || !a.aggro) return 'stun';
  s.heal = p.healT; s.st = p.stims;
  if (d2(a.x, a.y, p.x, p.y) > LGT.reach * LGT.reach) return 'far';
  if ((s.t -= 0) <= 0) return 'time'; return null;
}

/* ---------- resin ---------- */
function legLay(a, p, dx, dy, dist) { // a glob onto the way between them, never close to him
  a.resT = 0.7; let n = 0; for (let i = 0; i < LEG.pt.length; i++) if (LEG.pt[i].a === a) n++; if (n >= LGT.patches || LEG.pt.length >= 12) return;
  for (let k = 0; k < 4; k++) {
    const f = rand(0.3, 0.72), o = rand(-46, 46), x = a.x + dx * f - dy / dist * o, y = a.y + dy * f + dx / dist * o;
    if (d2(x, y, p.x, p.y) < 85 * 85 || !freeSpot(x, y, 16) || shieldBlocks(x, y) || (G.world.h25 && h25Clr(x, y) < 24)) continue;
    let near = false; for (let i = 0; i < LEG.pt.length && !near; i++) near = d2(x, y, LEG.pt[i].x, LEG.pt[i].y) < 50 * 50; if (near) continue;
    const T = legTip(a); LEG.pt.push({ a, x, y, r: LGT.pr * rand(0.9, 1.12), t: -0.5, life: LGT.life, burn: 0, v: (Math.random() * 3) | 0, sx: T.x, sy: T.y, sz: T.z, z: groundZ(x, y) }); a.resT = rand(2.4, 3.8); a.flick = 0.3; AU.play('acid', 0, a.x, a.y); return;
  }
}
function legIgnite(q) { if (q.burn > 0 || q.t < 0) return; q.burn = 1.1; AU.play('flameon', 0, q.x, q.y); addLight(q.x, q.y, 130, '255,150,60', 0.5, 0.8); }
function legPatches(dt, p) {
  const L = LEG.pt; let mire = false; LEG.scanT -= dt; const scan = LEG.scanT <= 0; if (scan) LEG.scanT = 0.1;
  for (let i = L.length - 1; i >= 0; i--) {
    const q = L[i], was = q.t; q.t += dt; if (was < 0 && q.t >= 0) { AU.play('hit', 0, q.x, q.y); legBits(q.x, q.y, q.z + 3, 6); }
    if (q.burn > 0) { q.burn -= dt; if (Math.random() < dt * 40) part(q.x + rand(-q.r, q.r) * 0.6, q.y + v25Lift(q.z) + rand(-q.r, q.r) * 0.6 * V25.KY, rand(-12, 12), rand(-70, -30), rand(0.3, 0.6), rand(4, 8), Math.random() < 0.5 ? '#ff8a2a' : '#ffd25a', 0.93); }
    if (q.t > q.life || q.burn < 0) { L[i] = L[L.length - 1]; L.length--; continue; }
    if (q.t < 0.1) continue;
    if (q.burn <= 0 && !p.dead && p.dropT <= 0 && !legHull(p) && !(p.jumpT > 0) && !(p.diveT > 0) && !((p.z || 0) > 6) && d2(p.x, p.y, q.x, q.y) < (q.r + 3) ** 2) mire = true;
    if (scan && q.burn <= 0) { if (G.world.h25) q.z = groundZ(q.x, q.y); if (legHot(q)) legIgnite(q); }
  }
  if (mire) { if (!(p.mireT > 0)) AU.play('hit', 0, p.x, p.y); p.mireT = 0.12; } else if (p.mireT > 0) p.mireT -= dt;
}
function legHot(q) { // fire, flamethrower or a fresh blast on it
  for (const f of G.fires) if (d2(f.x, f.y, q.x, q.y) < (f.r * 0.8 + q.r * 0.6) ** 2) return true;
  for (const b of G.booms) if (!b.stun && b.t < 0.2 && d2(b.x, b.y, q.x, q.y) < (b.r * 0.8 + q.r * 0.5) ** 2) return true;
  const w = G.player.weapons && curWeapon(); if (w && w.def.flame && mouse.down) for (let i = 0; i < BULLETS.length; i++) { const b = BULLETS[i]; if (b.on && b.flame && d2(b.x, b.y, q.x, q.y) < (q.r + 6) ** 2) return true; }
  for (const o of LEG.pt) if (o !== q && o.burn > 0 && o.burn < 0.8 && d2(o.x, o.y, q.x, q.y) < (o.r + q.r) ** 2) return true; // it spreads from one to the next
  return false;
}

/* ---------- every frame (updateMission) ---------- */
function legTick(dt) {
  const p = G.player; if (!p) return; const S = SPECIALS.legato; if (LEG.imm > 0) LEG.imm -= dt;
  if (S.n) for (let i = 0; i < G.aliens.length; i++) { const a = G.aliens[i]; if (a.d.sp !== S || a.hp <= 0) continue; // pose: eased, so a stun or a stagger lowers the tail as well
    if (a.state && (a.stun > 0 || a.air || !a.aggro) || (a.state === 2 && !(LEG.sn && LEG.sn.a === a))) { a.state = 0; a.atkT = Math.max(a.atkT, 1.5); }
    if (a.throwT > 0) a.throwT -= dt; if (a.flick > 0) a.flick -= dt;
    const want = a.state === 1 || a.throwT > 0 ? 2 : a.state === 2 ? 2 : a.flick > 0 ? 1 : 0; a.pose += clamp(want - a.pose, -dt * 7, dt * 11);
    a.art25 = a.pose < 0.5 ? null : a.pose < 1.5 ? 'legatom' : 'legatoa';
    const P = a.pose25, c = Math.cos(a.ang), s = Math.sin(a.ang), R = a.r; let f = 0, z = 0; // leans back on its planted feet while it winds up, forward as it lets go, back again on the line
    if (a.state === 1) { const k = clamp(1 - a.stT / LGT.wind, 0, 1); f = -0.42 * Math.min(1, k * 1.6); z = 0.22 * Math.min(1, k * 2); if (k > 0.55) f += Math.sin(G.t * 70) * 0.03; } else if (a.throwT > 0) { f = 0.4; z = -0.05; } else if (a.state === 2) { f = -0.34 + Math.sin(G.t * 9) * 0.05; z = -0.16; }
    const e = Math.min(1, dt * (a.throwT > 0 ? 30 : 11)); P.x += (c * f * R - P.x) * e; P.y += (s * f * R - P.y) * e; P.z += (z * R - P.z) * e; }
  if (LEG.sh) legFly(dt, p);
  const n = LEG.sn;
  if (n) { n.t -= dt; const why = legWhy(n, p);
    if (why) legBreak(why);
    else { p.snareT = 0.1; const dx = n.a.x - p.x, dy = n.a.y - p.y, d = Math.hypot(dx, dy) || 1; if (d > 70 && !legMaw(p)) moveOnFoot(p, dx / d * LGT.pull * dt, dy / d * LGT.pull * dt, false); } }
  else if (p.snareT > 0) p.snareT = 0;
  if (LEG.pt.length) legPatches(dt, p); else if (p.mireT > 0) p.mireT -= dt;
  for (let i = LEG.fall.length - 1; i >= 0; i--) if ((LEG.fall[i].t += dt) > LEG.fall[i].max) LEG.fall.splice(i, 1);
}
function legMaw(p) { const M = G.world.maws; for (let i = 0; i < M.length; i++) if (d2(p.x, p.y, M[i].x, M[i].y) < (M[i].r + 70) ** 2) return true; return false; } // never dragged into a sinkhole

/* ---------- drawing ---------- */
/* resin sprites: 3 patches and a glob, shaded from a height field (light from the top left), made once */
const LEGR = [];
function legSprites() {
  if (LEGR.length) return;
  for (let v = 0; v < 4; v++) {
    const S = v < 3 ? 176 : 48, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), im = g.createImageData(S, S), D = im.data, H = new Float32Array(S * S), B = []; let h = 911 + v * 7717; const rn = () => (h = h * 16807 % 2147483647) / 2147483647;
    if (v === 3) B.push([S / 2, S / 2, S * 0.3, 1], [S * 0.62, S * 0.44, S * 0.2, 1]);
    else { B.push([S / 2, S / 2, S * 0.2, 1]); for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rn() * 0.5, d = S * (0.13 + rn() * 0.13); B.push([S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, S * (0.07 + rn() * 0.06), 1]); }
      for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + rn() * 0.5, d0 = S * 0.22, d1 = S * (0.34 + rn() * 0.13), n = 14, w = S * (0.012 + rn() * 0.012), bend = (rn() - 0.5) * 0.7; // strings pulled out over the ground, each ending in a bead
        for (let k = 0; k <= n; k++) { const t = k / n, r = lerp(d0, d1, t), b = a + bend * t * t; B.push([S / 2 + Math.cos(b) * r, S / 2 + Math.sin(b) * r, w * (1.9 - 1.3 * t) + (k === n ? S * 0.016 : 0), 0.8]); } } }
    for (const [x, y, r, k] of B) { const R = r * 2, x0 = Math.max(0, x - R | 0), x1 = Math.min(S - 1, x + R + 1 | 0), y0 = Math.max(0, y - R | 0), y1 = Math.min(S - 1, y + R + 1 | 0);
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const q = 1 - ((i - x) ** 2 + (j - y) ** 2) / (R * R); if (q > 0) H[j * S + i] += q * q * q * k; } }
    const f = (i, j) => { const q = H[clamp(j, 0, S - 1) * S + clamp(i, 0, S - 1)]; return q < 0.36 ? 0 : 1 - Math.exp(-(q - 0.36) * 2.1); };
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const z = f(i, j), o = (j * S + i) * 4, q = H[j * S + i]; if (q < 0.3) continue;
      const K = S * 0.09, nx = (f(i - 1, j) - f(i + 1, j)) * K, ny = (f(i, j - 1) - f(i, j + 1)) * K, l = 1 / Math.hypot(nx, ny, 1), dl = clamp((-0.5 * nx - 0.62 * ny + 0.62) * l, 0, 1), sp = Math.pow(clamp((-0.34 * nx - 0.46 * ny + 0.82) * l, 0, 1), 46), rim = 1 - clamp((q - 0.36) / 0.3, 0, 1);
      const m = 0.5 + 0.5 * Math.sin(i * 0.13 + 3 * Math.sin(j * 0.07 + v)) * Math.sin(j * 0.11 + v * 2), thick = clamp(z * 1.15 - m * 0.18, 0, 1), L = 0.42 + dl * 0.72 + (nx + ny > 0 ? 0.22 * clamp((nx + ny) * l, 0, 1) : 0); // light also gathers on the far side, as in amber
      D[o] = Math.min(255, (lerp(206, 124, thick) * L) * (1 - rim * 0.62) + sp * 235); D[o + 1] = Math.min(255, (lerp(136, 70, thick) * L) * (1 - rim * 0.66) + sp * 215); D[o + 2] = Math.min(255, (lerp(38, 10, thick) * L) * (1 - rim * 0.6) + sp * 165); D[o + 3] = 255 * clamp((q - 0.3) / 0.07, 0, 1) * (v === 3 ? 1 : lerp(0.66, 0.9, z));
    }
    g.putImageData(im, 0, 0); LEGR.push(c);
  }
}
function legGround(vis) {
  if (!LEG.pt.length) return; legSprites(); const ga = ctx.globalAlpha, go = ctx.globalCompositeOperation;
  for (const q of LEG.pt) {
    if (!vis(q.x, q.y, 90)) continue; const y = q.y + v25Lift(q.z);
    if (q.t < 0) { const w = q.r * (0.5 + (q.t + 0.5)); ctx.globalAlpha = ga * 0.35; ctx.fillStyle = '#1a0e04'; ctx.beginPath(); ctx.ellipse(q.x, y, w * 0.6, w * 0.6, 0, 0, TAU); ctx.fill(); continue; } // the shadow where the glob is going to land
    const pop = q.t < 0.22 ? 0.35 + 0.65 * Math.sin(q.t / 0.22 * 1.9) / Math.sin(1.9) : 1, end = clamp((q.life - q.t) / 1.6, 0, 1), b = q.burn > 0 ? q.burn / 1.1 : 1, w = q.r * 1.62 * pop * (0.72 + 0.28 * Math.min(end, b));
    ctx.globalAlpha = ga * Math.min(1, end * 1.4) * Math.min(1, b * 1.6); ctx.drawImage(LEGR[q.v], q.x - w, y - w, w * 2, w * 2);
    if (q.burn > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * Math.min(1, b * 2) * (0.75 + 0.25 * Math.sin(G.t * 31 + q.x)); ctx.drawImage(lightSprite('255,120,30'), q.x - w, y - w, w * 2, w * 2); ctx.globalCompositeOperation = go; }
  }
  ctx.globalAlpha = ga;
}
/* a resin thread between two points of the drawing frame: sag down the screen, wob = how far it shivers; dark core, amber body, a lit edge and beads */
function legThread(x0, y0, x1, y1, w, sag, wob, al, run) {
  const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, n = 14, ga = ctx.globalAlpha; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let k = 0; k < 3; k++) {
    ctx.beginPath(); for (let i = 0; i <= n; i++) { const t = i / n, m = 4 * t * (1 - t), s = Math.sin(t * 19 - G.t * 46) * wob * m; ctx.lineTo(x0 + dx * t + nx * s - (k === 2 ? w * 0.22 : 0), y0 + dy * t + ny * s + sag * m - (k === 2 ? w * 0.28 : 0)); }
    ctx.globalAlpha = ga * al * (k ? 1 : 0.7); ctx.lineWidth = k === 0 ? w + 2 : k === 1 ? w : w * 0.34; ctx.strokeStyle = k === 0 ? '#2a1404' : k === 1 ? '#d98a26' : '#fff0c0'; ctx.stroke();
  }
  const nb = Math.max(2, d / 34 | 0), u = run ? (G.t * run) % 1 : 0; ctx.globalAlpha = ga * al; // beads of resin run along it
  for (let i = 0; i < nb; i++) { const t = (i + u + 0.3) / nb; if (t > 0.97) continue; const m = 4 * t * (1 - t), s = Math.sin(t * 19 - G.t * 46) * wob * m, r = w * (1.25 + 0.5 * Math.sin(i * 2.4)); ctx.drawImage(LEGR[3], x0 + dx * t + nx * s - r, y0 + dy * t + ny * s + sag * m - r, r * 2, r * 2); }
  ctx.globalAlpha = ga;
}
function legAir(vis) {
  if (!LEG.sh && !LEG.sn && !LEG.fall.length && !LEG.pt.length) return; legSprites(); const p = G.player, ga = ctx.globalAlpha;
  for (const q of LEG.pt) if (q.t < 0) { const t = 1 + q.t / 0.5, z = lerp(q.sz, q.z, t) + 150 * t * (1 - t), r = V25.on ? 6 : 5.5 + 9 * t * (1 - t), x = lerp(q.sx, q.x, t), y = lerp(q.sy, q.y, t) + v25Lift(z); ctx.drawImage(LEGR[3], x - r, y - r, r * 2, r * 2); }
  for (const f of LEG.fall) { const k = f.t / f.max, g1 = groundZ(f.x1, f.y1), q = f.whip ? Math.min(1, k * 2.2) * 0.8 : 0, x1 = lerp(f.x1, f.x0, q), y1 = lerp(f.y1, f.y0, q); // torn off: the loose end whips back, then the thread drops
    legThread(f.x0, f.y0 + v25Lift(f.z0), x1, y1 + v25Lift(Math.max(g1, f.z1 - 60 * k * k)), 2.2 * (1 - k * 0.6), 10 + 30 * k, 9 * (1 - k), 1 - k, 0); }
  const s = LEG.sh;
  if (s) { const T = legTip(s.a), x = s.x, y = s.y + v25Lift(s.az), a = Math.atan2(y - (T.y + v25Lift(T.z)), x - T.x); // the head: a gob of resin with the thread paying out behind it
    legThread(T.x, T.y + v25Lift(T.z), x, y, 2.6, 5, 6 * Math.max(0.3, 1 - s.t * 1.2), 1, 2); ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.drawImage(LEGR[3], -13, -7.5, 22, 15); ctx.restore(); }
  const n = LEG.sn;
  if (n) { const T = legTip(n.a), z = groundZ(p.x, p.y) + (p.z || 0), t = G.t - n.t0, jerk = Math.max(0, 1 - t * 3), hold = 0.7 + 0.3 * clamp(n.t / 0.5, 0, 1); // round the soldier's waist, and taut to the spinneret
    const K = V25.on ? 1 : 0.55, bx = p.x, by = p.y + v25Lift(z + 15 * K * (V25.on ? 1 : 0));
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) { const yy = V25.on ? p.y + v25Lift(z + 8 + i * 6.5) : p.y + (i - 1) * 4, r = V25.on ? 9.5 - i * 0.6 : 13 - i, e = V25.on ? 0.42 / V25.KY * P25.sp : 0.55, ro = (V25.on ? 0.16 : 0.8) * (i - 1) + Math.sin(G.t * 13 + i) * 0.04, from = V25.on ? -0.25 : 0, to = V25.on ? Math.PI + 0.25 : TAU; // tilted view: only the near half of each loop shows
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(bx - (k === 2 ? 0.5 : 0), yy - (k === 2 ? 0.6 : 0), r, r * e, ro, from, to); ctx.lineWidth = k === 0 ? 4.4 : k === 1 ? 2.9 : 0.9; ctx.strokeStyle = k === 0 ? '#2a1404' : k === 1 ? '#d98a26' : '#fff0c0'; ctx.stroke(); } }
    legThread(T.x, T.y + v25Lift(T.z), bx, by, (2.4 + jerk * 1.6) * hold, 1.5, 1.1 + jerk * 7, 1, 1.4); const r = V25.on ? 5 : 5.5; ctx.drawImage(LEGR[3], bx - r, by - r, r * 2, r * 2); }
  ctx.globalAlpha = ga;
}
function legLights(L, E, vis) {
  const S = SPECIALS.legato; if (S.n) for (const a of G.aliens) if (a.d.sp === S && a.hp > 0 && vis(a.x, a.y, 160)) {
    const k = a.state === 1 ? clamp(1 - a.stT / LGT.wind, 0, 1) : a.state === 2 ? 0.6 : 0, T = legTip(a), y = T.y + v25Lift(T.z); L(T.x, y, 60 + 70 * k, '255,160,60', 0.2 + 0.28 * k); if (k > 0) E(T.x, y, 8 + 8 * k, '255,165,60', 0.2 + 0.3 * k); }
  for (const q of LEG.pt) if (q.t > 0) { const y = q.y + v25Lift(q.z); if (q.burn > 0) { L(q.x, y, q.r * 4, '255,130,40', 0.8 * Math.min(1, q.burn * 2)); E(q.x, y, q.r * 1.3, '255,130,40', 0.6 * Math.min(1, q.burn * 2)); } else L(q.x, y, q.r * 2, '255,170,70', 0.24); } // enough to see them at night
  const s = LEG.sh; if (s) { const y = s.y + v25Lift(s.az); L(s.x, y, 100, '255,180,80', 0.6); E(s.x, y, 15, '255,190,90', 0.7); }
  const n = LEG.sn; if (n) { const p = G.player, z = groundZ(p.x, p.y) + 14; L(p.x, p.y + v25Lift(z), 80, '255,170,70', 0.35); }
}
/* screen space: a ring closing on the spinneret while it aims, with a thin line to where the strand will go; the way out while snared */
function legMarks() {
  const p = G.player, S = SPECIALS.legato;
  if (S.n) for (const a of G.aliens) if (a.d.sp === S && a.state === 1 && a.hp > 0) {
    const k = clamp(1 - a.stT / LGT.wind, 0, 1), T = legTip(a), x = w2sx(T.x), y = w2sy(T.y, T.z), px = w2sx(p.x), py = w2sy(p.y, groundZ(p.x, p.y) + (V25.on ? 10 : 0)), d = Math.hypot(px - x, py - y) || 1, r = (30 - 18 * k) * SCALE / 1.4;
    ctx.save(); ctx.globalAlpha = 0.35 + 0.65 * k; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = k > 0.75 ? '#fff' : '#ffb347'; ctx.stroke();
    ctx.globalAlpha = 0.16 + 0.44 * k; ctx.lineWidth = 1.5; ctx.strokeStyle = '#ffb347'; ctx.setLineDash([7, 7]); ctx.beginPath(); ctx.moveTo(x + (px - x) / d * r, y + (py - y) / d * r); ctx.lineTo(px - (px - x) / d * 16, py - (py - y) / d * 16); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
  }
  const n = LEG.sn; if (!n || p.dead || G.state !== 'play') return;
  const x = w2sx(p.x), y = w2sy(p.y, groundZ(p.x, p.y)) + 46 * SCALE / 1.4, dive = p.stam >= 0.25; ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  const w = legHint(x, y, dive, false); ctx.fillStyle = 'rgba(10,12,16,.72)'; ctx.fillRect(x - w / 2 - 10, y - 14, w + 20, 31); ctx.fillStyle = '#ffb347'; ctx.fillRect(x - w / 2 - 10, y + 15, (w + 20) * clamp(n.t / n.max, 0, 1), 2); legHint(x, y, dive, true); ctx.restore();
}
const LEGH = [];
function legHint(x, y, dive, put) { // "SNARED [C] dive or [V] melee": returns its width, draws it when put
  const L = LEGH; L.length = 0; L.push(0, 'SNARED'); if (dive) L.push(1, controlLabel('KeyC'), 0, 'dive or'); L.push(1, controlLabel('KeyV'), 0, 'melee to break free');
  let w = 0; for (let k = 0; k < 2; k++) { let u = x - w / 2; w = 0;
    for (let i = 0; i < L.length; i += 2) { const key = L[i]; ctx.font = (i ? '700 14px ' : '800 17px ') + '"Barlow Condensed", sans-serif'; const tw = ctx.measureText(L[i + 1]).width, q = key ? Math.max(20, tw + 10) : tw;
      if (k && put) { const cx = u + q / 2; if (key) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(cx - q / 2, y - 9, q, 19); } ctx.fillStyle = i ? '#fff' : '#ffb347'; ctx.fillText(L[i + 1], cx, y + 1); } u += q + 7; w += q + 7; } w -= 7; if (!put) return w; }
  return w;
}
/* top-down body: the pose sheets are types of their own (07t) */
function legDraw(a) {
  const t = a.art25 || 'legato'; if (!SWL.types[t] || !pimg('sw-' + t + '-f')) return false;
  const jo = bugJolt(a, a.r); if (a.pose25) { jo.x += a.pose25.x; jo.y += a.pose25.y; } a.type = t; const ok = swarmAlien(a, jo); a.type = 'legato'; if (!ok) return false; drawAlienMarks(a, jo); return true;
}
