/* Surety: the Tithe's shield bearer (registry: 04n-specials.js, docs/aaa/enemy-surety.md). A slow two-legged machine behind a slab shield
   that is a real wall: shots from the front stop on it (suretyBullet, from updateBullets), for whatever walks behind it as well. Ways past
   it: run round it (it turns 1.4 rad/s), blasts behind it, fire, gas, arcs, orbital strikes, a stun (the shield drops), or break the shield.
   a.st: a.state 0 walks, 1 lifts the shield (0.5 s, open), 5 shoves, 6 recovers; without the shield 3 raises the baton, 4 swings.
   Its fields: suH/suMax shield health, suB broken, suFl shield flash, suL lift 0..1, suD how far it hangs down (stun) 0..1, fa facing.
   Drawing in both views: 07t-surety25.js. */
const SURETY = {
  HP: 900, HALF: 32, X: 18, IN: 10, OUT: 26, TOP: 78, // the slab, in its own frame: half width, distance ahead of the body and the band that stops shots, top edge (2.5D)
  TURN: 1.4, SLAM_R: 80, WIND: 0.5, SHOVE: 0.18, REST: 0.7, PUSH: 640, DAZE: 1.5, // seconds, units/s
  BAT_WIND: 0.42, BAT_SWING: 0.2, BAT_DMG: 14, BAT_SPD: 2.15, BAT_R: 62,
  PEN: [0.1, 0.15, 0.45, 0.8, 1, 1, 1], // damage to the shield by armour penetration
  drops: [], pos: { x: 0, y: 0, s: 0 }, dt: 0.016,
};
/* the shield is between the machine and the world: not while broken, stunned, lifted for the slam or still falling out of the ship */
function suretyUp(a) { return !a.suB && !(a.stun > 0) && !(a.emerge > 0) && !a.air && !(a.state === 1 && a.stT < SURETY.WIND - 0.2) && !G.tut; }
const suretyPen = pen => SURETY.PEN[pen == null ? 5 : clamp(pen | 0, 0, 6)];
/* damage to the shield; returns the hit kind for the crosshair */
function suretyShieldHit(a, dmg, pen, x, y, vx, vy, quiet) {
  const k = suretyPen(pen), s0 = suretyStage(a); a.suH -= dmg * k; a.aggro = true;
  if (!quiet) {
    a.suFl = 0.1; sparkHit(x, y, vx, vy, k < 0.4 ? 3 : 7, k < 0.4 ? 'c' : 'a');
    if (G.t - (a.suSnd || -1) > 0.05) { a.suSnd = G.t; AU.play(k < 0.4 ? 'ping' : 'wallhit', 0, x, y); if (k >= 0.4) AU.play('metalhit', 0, x, y); }
    if (k < 0.4) COMBAT.event(a, 'bounce');
  }
  if (a.suH <= 0) suretyBreak(a);
  else if (suretyStage(a) !== s0) { AU.play('fracture', 0, x, y); suretyChips(a, 8); }
  return k < 0.4 ? 'bounce' : k < 0.7 ? 'half' : 'hit';
}
function suretyStage(a) { const f = a.suH / a.suMax; return f > 0.66 ? 0 : f > 0.33 ? 1 : 2; }
function suretyChips(a, n) { // plate splinters off the slab
  const c = Math.cos(a.ang), s = Math.sin(a.ang);
  for (let i = 0; i < n; i++) { const l = rand(-SURETY.HALF, SURETY.HALF), an = a.ang + rand(-1, 1), sp = rand(60, 260), q = part(a.x + c * SURETY.X - s * l, a.y + s * SURETY.X + c * l, Math.cos(an) * sp, Math.sin(an) * sp, rand(0.7, 1.3), rand(1.6, n > 12 ? 5 : 3), i % 3 ? '#5b636b' : i % 2 ? '#d9b24a' : '#ff7a3a', 0.97); q.kind = 1; q.h = rand(4, 50); q.vh = rand(60, 300); }
}
function suretyBreak(a) {
  if (a.suB) return; a.suB = true; a.suH = 0; a.stun = Math.max(a.stun || 0, SURETY.DAZE); a.state = 0; a.stT = 0; a.atkT = 0.3; a.front = 1; a.vx *= 0.2; a.vy *= 0.2; a.navT = 0;
  const x = a.x + Math.cos(a.ang) * SURETY.X, y = a.y + Math.sin(a.ang) * SURETY.X; suretyChips(a, 34);
  for (let i = 0; i < 16; i++) { const an = a.ang + rand(-1.3, 1.3), sp = rand(160, 460), q = part(x, y, Math.cos(an) * sp, Math.sin(an) * sp, rand(0.2, 0.5), rand(1, 1.8), i % 2 ? '#ffd890' : '#ff6a40', 0.88); q.kind = 5; }
  addLight(x, y, 170, '255,150,70', 0.28, 1); COMBAT.event(a, 'shield'); AU.play('shieldbreak', 0, x, y); AU.play('fracture', 0, x, y); AU.play('crash', 0.9, x, y);
  if (d2(x, y, G.player.x, G.player.y) < 500 * 500) G.shake = Math.max(G.shake, 6);
}
/* a shot of the soldier's side against every raised shield (updateBullets). It only stops what flies at its face. */
function suretyBullet(b) {
  if (!SPECIALS.surety.n || b.flame) return false;
  for (const a of G.aliens) {
    if (a.type !== 'surety' || a.hp <= 0 || !suretyUp(a)) continue;
    const dx = b.x - a.x, dy = b.y - a.y; if (dx * dx + dy * dy > 1800) continue;
    const c = Math.cos(a.ang), s = Math.sin(a.ang), lx = dx * c + dy * s, ly = dy * c - dx * s;
    if (lx < SURETY.IN || lx > SURETY.OUT || Math.abs(ly) > SURETY.HALF || b.vx * c + b.vy * s > 0) continue;
    if (G.world.h25 && b.az !== undefined) { const z = b.az - groundZ(a.x, a.y); if (z > SURETY.TOP || z < -12) continue; } // over the top, or from a trench below it
    const hk = suretyShieldHit(a, b.impact || b.dmg || 0, b.impact ? b.ipen || 5 : b.pen, b.x, b.y, b.vx, b.vy, false);
    if (b.from === 0) { G.hits++; G.hitMark.t = 0.18; G.hitMark.kill = false; G.hitMark.kind = hk; }
    return true;
  }
  return false;
}
/* the best place behind the nearest living Surety for unit a (within 350), or null. The object is reused: read it at once.
   Each unit keeps its own slot, so a squad spreads over three files and two ranks. */
function suretyCover(a) {
  if (!SPECIALS.surety.n || a.type === 'surety') return null;
  let best = null, bd = 350 * 350; for (const q of G.aliens) if (q.type === 'surety' && q.hp > 0 && !q.suB && !(q.emerge > 0) && q.aggro) { const d = d2(a.x, a.y, q.x, q.y); if (d < bd) { bd = d; best = q; } }
  if (!best) return null;
  if (a.suOf !== best || a.suSlot == null) { a.suOf = best; let u = 0; for (const q of G.aliens) if (q !== a && q.hp > 0 && q.suOf === best && q.suSlot != null) u |= 1 << q.suSlot; let i = 0; while (i < 5 && u >> i & 1) i++; a.suSlot = i; }
  const i = a.suSlot, back = best.r + a.r + 14 + (i > 2 ? 30 : 0), side = [0, -1, 1][i % 3] * 22, c = Math.cos(best.ang), s = Math.sin(best.ang), o = SURETY.pos;
  o.x = best.x - c * back - s * side; o.y = best.y - s * back + c * side; o.s = best; return o;
}
function suretyStep(a, dt, p, dx, dy, dist, pAlive) {
  const S = SURETY, c = Math.cos(a.ang), s = Math.sin(a.ang), off = Math.abs(angDiff(a.ang, Math.atan2(dy, dx))); a.stT -= dt; FLY.x = c; FLY.y = s; FLY.s = 0;
  const lx = dx * c + dy * s, ly = Math.abs(dy * c - dx * s);
  if (a.suB) { // baton: a fast, clumsy charge
    if (a.state === 0) { FLY.x = dx / dist; FLY.y = dy / dist; FLY.s = dist > a.r + p.r + 10 ? a.d.speed * G.diff.speed * S.BAT_SPD : 0;
      if (dist < S.BAT_R && off < 0.7 && a.atkT <= 0 && pAlive && !G.tut) { a.state = 3; a.stT = S.BAT_WIND; AU.play('servo', 2, a.x, a.y); } }
    else if (a.state === 3) { FLY.s = 30; if (a.stT <= 0) { a.state = 4; a.stT = S.BAT_SWING; a.hitDone = false; AU.play('slash', 0, a.x, a.y); } }
    else { FLY.s = 250; if (!a.hitDone && pAlive && lx > -4 && lx < a.r + p.r + 22 && ly < 30) { a.hitDone = true; bugHit(S.BAT_DMG, a); } if (a.stT <= 0) { a.state = 0; a.atkT = 1.25; } }
    return;
  }
  if (a.state === 0) {
    if (dist > a.r + p.r + 18) FLY.s = a.d.speed * G.diff.speed * (off < 0.8 ? 1 : 0.35);
    if (dist < S.SLAM_R && off < 0.6 && a.atkT <= 0 && pAlive && !G.tut) { a.state = 1; a.stT = S.WIND; AU.play('heavyservo', 0, a.x, a.y); }
  } else if (a.state === 1) { if (a.stT <= 0) { a.state = 5; a.stT = S.SHOVE; a.hitDone = false; AU.play('mstep', 1, a.x, a.y); } }
  else if (a.state === 5) {
    FLY.s = 330; a.vx = lerp(a.vx, c * 330, 0.5); a.vy = lerp(a.vy, s * 330, 0.5);
    if (!a.hitDone && pAlive && lx > 0 && lx < S.X + p.r + 20 && ly < S.HALF + p.r) { a.hitDone = true; suretyShove(a, p, c, s); }
    if (a.stT <= 0) { a.state = 6; a.stT = S.REST; }
  } else if (a.stT <= 0) { a.state = 0; a.atkT = a.d.atk; }
}
function suretyShove(a, p, c, s) {
  const hp0 = p.hp; bugHit(a.d.dmg, a); AU.play('wallhit', 0, p.x, p.y); if (p.dead || p.hp === hp0 && !(p.pack && p.jumpT <= 0 && p.diveT <= 0.2 && !p.inv && (p.pack.id === 'pavise' || p.pack.id === 'shieldpack'))) return; // dodged, or a dome stopped it
  if (p.mech || p.car || p.emp) return; p.vx += c * SURETY.PUSH; p.vy += s * SURETY.PUSH; p.stam = Math.min(p.stam, 0.15); p.windDown = true; p.sprint = false; // knocked out of a sprint
  G.shake = Math.max(G.shake, 7); G.kick.x += c * 8; G.kick.y += s * 8;
}
/* facing: the shield follows him no faster than TURN, whatever the shared code did to a.ang in between */
function suretyFace(a, dt, dx, dy) {
  if (a.fa == null || G.t - (a.faT || 0) > 0.2) a.fa = a.ang; a.faT = G.t;
  const r = a.suB ? (a.state === 4 ? 0 : 3.2) : a.state === 5 ? 0 : a.state === 1 ? SURETY.TURN * 0.5 : SURETY.TURN; a.fa += clamp(angDiff(a.fa, Math.atan2(dy, dx)), -r * dt, r * dt); a.ang = a.fa;
}
/* damage that reached the machine itself: what came through its front goes into the shield instead */
function suretyHurt(a, dmg, kx, ky, quiet, pen) {
  if (a.suB) { a.front = 1; return dmg; } const up = suretyUp(a); a.front = up ? 4 : 1; if (!up || quiet || pen == null || a.tut) { a.front = 1; return dmg; }
  const kl = Math.hypot(kx, ky), off = kl > 0.01 ? Math.abs(angDiff(a.ang, Math.atan2(-ky, -kx))) : 3; a.front = 1; // past the shield its chest is thin
  if (off > 1.13) return dmg;
  const c = Math.cos(a.ang), s = Math.sin(a.ang), x = a.x + c * SURETY.X, y = a.y + s * SURETY.X, blast = Math.abs(kl - 900) < 1 && pen >= 3;
  if (blast) { suretyShieldHit(a, dmg, pen, x, y, -c, -s, true); a.suFl = 0.1; if (pen >= 5) return dmg; return 'half'; } // orbital blasts come over the top too
  const p = G.player, w = p.weapons[p.cur], near = d2(p.x, p.y, a.x, a.y) < 70 * 70 && !(w && w.def.arc && !(p.meleeT > 0)) && pen < 6, beam = Math.abs(kl - 60) < 1 && pen === 3; // melee, a muzzle inside the shield's band, the heat beam
  if (near && !G.ally || beam) return suretyShieldHit(a, dmg, pen, x, y, kx, ky, beam && Math.random() < 0.7);
  return dmg; // it got past: arcs, shots along the rim
}
special('surety', { name: 'Surety', r: 18, hp: 300, speed: 58, dmg: 20, atk: 1.6, color: '#7c858e', dark: '#262b31', armor: 1, front: 4, back: 0, rear: 1, mach: 1, hvy: 1 }, {
  fac: 'tithe', ready: true, max: 4, weight: () => 6,
  init(a) { a.suH = a.suMax = SURETY.HP * (a.max ? a.max / a.d.hp : 1); a.suB = false; a.suFl = a.suL = a.suD = 0; a.front = 4; },
  start() { SURETY.drops.length = 0; suretyTopLoad(); },
  step: suretyStep, face: suretyFace, hurt: suretyHurt,
  die(a) { if (!a.suB) { const D = SURETY.drops; if (D.length > 11) D.shift(); D.push({ x: a.x + Math.cos(a.ang) * 50, y: a.y + Math.sin(a.ang) * 50, rot: a.ang + rand(-0.35, 0.35), t0: G.t, r: a.r }); AU.play('crash', 0.6, a.x, a.y); } },
  tick(dt) {
    const S = SURETY, p = G.player, D = S.drops; while (D.length && G.t - D[0].t0 > 20) D.shift(); if (!SPECIALS.surety.n) return;
    for (const a of G.aliens) {
      if (a.type !== 'surety' || a.hp <= 0) continue; const up = suretyUp(a), k = Math.min(1, dt * 9);
      a.suFl = Math.max(0, a.suFl - dt); a.suL += ((a.state === 1 ? 1 : 0) - a.suL) * Math.min(1, dt * (a.state === 1 ? 7 : 22)); a.suD += ((a.stun > 0 && !a.suB ? 1 : 0) - a.suD) * k; a.front = a.suB ? 1 : up ? 4 : 1;
      if (a.stun > 0 && a.state && !a.suB) { a.state = 0; a.atkT = Math.max(a.atkT, 0.6); } // a stun breaks the slam off
      if (!a.suB && a.suH < a.suMax * 0.33 && Math.random() < dt * 5) { const l = rand(-28, 28), c = Math.cos(a.ang), s = Math.sin(a.ang), q = part(a.x + c * 22 - s * l, a.y + s * 22 + c * l, c * 40 + rand(-30, 30), s * 40 + rand(-30, 30), 0.4, 1.4, '#ff9a4a', 0.9); q.kind = 5; }
      if (!up || p.dead || p.dropT > 0 || p.jumpT > 0 || p.mech || p.car || p.emp || !a.aggro) continue; // the slab is solid: nobody walks through it from the front
      const c = Math.cos(a.ang), s = Math.sin(a.ang), dx = p.x - a.x, dy = p.y - a.y, lx = dx * c + dy * s, ly = dy * c - dx * s, need = S.X + 5 + p.r * 0.7;
      if (lx > S.X - 6 && lx < need && Math.abs(ly) < S.HALF + 3) { p.x += c * (need - lx) * 0.5; p.y += s * (need - lx) * 0.5; pushOut(p, p.r); }
    }
  },
  draw: a => surety2D(a), corpse: d => suretyWreck(d), pick25: a => suretyPick(a), ground: vis => suretyGround(vis), lights: (L, E, vis) => suretyLights(L, E, vis), marks: () => suretyMarks(),
});
