/* Notary: the Tithe's field engineer, and the Writs it plants (registry: 04n-specials.js, docs/enemies.md, docs/aaa/enemy-notary.md).
   Rules, sounds and the top-down stand-in art; sheets for both views are drawn by 07t-notary25.js.
   A Notary keeps behind the others, hammers automatic stake guns into spots that cover the soldier's way (state 1, 1.6 s, red outline on
   the ground; a hard hit or a stun stops it), welds hurt heavies (3) and spits a short torch flame at anyone in arm's reach (4).
   A Writ is an enemy of its own (type writ), so everything that hits a unit hits it. It never moves, calls or searches: ntPin holds it. */
const NT = {
  PLANT: 1.6, BLOWS: 4, ARM: 28,         // seconds of hammering, blows, how far in front of it the stake goes in
  EACH: 2, ALL: 4, GAP: 6.5, FAIL: 3.5,  // Writs per Notary and in all, seconds until the next one, after a stopped try
  RANGE: 420, NEAR: 190, PAD: 300,       // reach of a Writ, no closer to the soldier than this, nor to the drop and landing pads
  LIFE: 40, OPEN: 0.8, AIM: 0.5, REST: 2.3, TURN: 1.5, SHUT: 0.9, // a Writ: seconds of life, unfolding, aim warning, pause; turn rate; how fast it dies with its Notary
  HEAL: 12, WELD: 420, CLEAR: 210,       // welding: HP a second, how far it goes for it, how far the soldier has to be from the patient
  FLEE: 180, FLAME: 50, WIND: 0.4, BURN: 0.45, // torch: reach past its body, warning, length
  writs: [], scan: 0, said: -99, q: { x: 0, y: 0, z: 0 },
};
const ntBusy = a => a.state === 1 || a.state === 3 || a.state === 4;
function ntStop(a, wait) { a.state = 0; a.spot = a.job = null; a.plantT = Math.max(a.plantT || 0, wait); }

/* ---------- where a Writ goes ---------- */
function ntRoute() { // the place the soldier is probably heading for: the nearest thing left to do, else the squad (null)
  const w = G.world, p = G.player; let bd = 1e12; const o = NT.goal || (NT.goal = { x: 0, y: 0, on: false }); o.on = false;
  const add = (x, y) => { const d = d2(x, y, p.x, p.y); if (d > 120 * 120 && d < bd) { bd = d; o.x = x; o.y = y; o.on = true; } };
  if (G.phase === 'exfil') { add(w.extract.x, w.extract.y); return o; }
  for (const q of objPoints()) if (q[4] === 2 && q[5] !== 'ping') add(q[0], q[1]);
  for (const t of w.terminals) if (!t.done) add(t.x, t.y);
  if (!o.on) for (const n of w.nests) if (!n.dead) add(n.x, n.y);
  return o;
}
/* a place a stake can stand in: open level ground, off the pads and doorways, room for the Notary behind it */
function ntFree(x, y, px, py) {
  const w = G.world; if (navBlocked(x, y, 13, true) || (w.h25 && h25Clr(x, y) < 14)) return false;
  if (d2(x, y, w.start.x, w.start.y) < NT.PAD ** 2 || d2(x, y, w.extract.x, w.extract.y) < NT.PAD ** 2 || d2(x, y, px, py) < NT.NEAR ** 2) return false;
  for (const n of w.nests) if (d2(x, y, n.x, n.y) < (n.r + 50) ** 2) return false;
  for (const t of w.terminals) if (d2(x, y, t.x, t.y) < 80 * 80) return false;
  for (const q of w.props) if (d2(x, y, q.x, q.y) < 40 * 40) return false;
  for (const o of NT.writs) if (o.hp > 0 && d2(x, y, o.x, o.y) < 120 * 120) return false;
  for (const o of G.aliens) if (o.spot && o.hp > 0 && d2(x, y, o.spot.x, o.spot.y) < 120 * 120) return false; // another Notary's
  return true;
}
/* tries a few places round the Notary and keeps the best: it has to see the soldier, better his way ahead too, with a rock beside it or up on a ledge */
function ntFind(a, p) {
  const go = ntRoute(), w = G.world, gd = go.on ? Math.hypot(go.x - p.x, go.y - p.y) : 1, fx = go.on ? p.x + (go.x - p.x) / gd * Math.min(gd, 200) : p.x, fy = go.on ? p.y + (go.y - p.y) / gd * Math.min(gd, 200) : p.y;
  const z0 = w.h25 ? h25At(p.x, p.y) : 0, toP = Math.atan2(p.y - a.y, p.x - a.x); let best = null, bs = 0.9;
  for (let i = 0; i < (w.h25 ? 36 : 7); i++) { // on maps with heights, the later tries only look for ledges above the soldier
    const an = toP + rand(-1.9, 1.9), r = rand(40, i < 7 ? 240 : 300), x = a.x + Math.cos(an) * r, y = a.y + Math.sin(an) * r, d = Math.hypot(p.x - x, p.y - y);
    if (i >= 7 && h25At(x, y) - z0 < 25) continue;
    if (d > NT.RANGE - 25 || !ntFree(x, y, p.x, p.y)) continue;
    const bx = (x - p.x) / d, by = (y - p.y) / d, sx = x + bx * NT.ARM, sy = y + by * NT.ARM; if (navBlocked(sx, sy, a.r, true) || (w.h25 && h25LineBlocked(sx, sy, x, y))) continue;
    if (!lineOfSight(x, y, p.x, p.y)) continue;
    let s = 1 - r / 600 - Math.abs(d - 300) / 500; if (go.on && d2(x, y, fx, fy) < NT.RANGE ** 2 && lineOfSight(x, y, fx, fy)) s += 0.5;
    if (rockHit(x, y, 34)) s += 0.35;
    if (w.h25) { const up = h25At(x, y) - z0; if (up >= 25) s += h25Clr(x, y) < 40 ? 0.8 : 0.4; else if (up < -20) s -= 0.4; }
    if (s > bs) { bs = s; best = { x, y, sx, sy, ang: Math.atan2(-by, -bx), t: 0 }; }
  }
  return best;
}
/* ---------- what to do next: runs from tick, a few times a second, one Notary at a time, whether or not it sees the soldier ---------- */
function ntThink(a, p) {
  const dp = d2(a.x, a.y, p.x, p.y); a.ally = null; let bj = 1e12, ba = 1e12; const near = dp < NT.FLEE ** 2;
  for (const o of G.aliens) {
    if (o === a || o.hp <= 0 || !o.d.mach || o.d.fly || o.type === 'writ' || o.type === 'notary' || o.colo) continue; const d = d2(a.x, a.y, o.x, o.y);
    if ((o.d.hvy || o.type === 'surety') && o.hp < o.max * 0.95 && !(o.emerge > 0) && d < NT.WELD ** 2 && d2(o.x, o.y, p.x, p.y) > NT.CLEAR ** 2 && !(o.weldBy && o.weldBy !== a && o.weldBy.hp > 0 && o.weldBy.job === o)) { const s = d * (0.3 + o.hp / o.max); if (s < bj) { bj = s; a.next = o; } }
    if (o.aggro && d < 700 * 700 && d * (o.d.hvy ? 0.3 : 1) < ba) { ba = d * (o.d.hvy ? 0.3 : 1); a.ally = o; }
  }
  if (near) return;
  if (bj < 1e12) { a.job = a.next; a.job.weldBy = a; a.state = 6; a.stT = 7; return; }
  let mine = 0, all = 0; for (const o of NT.writs) if (o.hp > 0 && !o.off) { all++; if (o.own === a) mine++; }
  for (const o of G.aliens) if (o !== a && o.type === 'notary' && o.hp > 0 && o.state === 1) all++; // one going in counts
  if (a.plantT > 0 || mine >= NT.EACH || all >= NT.ALL || dp > 760 * 760) return;
  a.spot = ntFind(a, p); if (a.spot) { a.state = 5; a.stT = 7; }
}
function ntWalk(a, x, y, dt) { // to a place, round rocks and cliffs; writes FLY and returns the distance left
  const spd = a.d.speed * G.diff.speed * 1.15, q = navWaypoint(a, x, y, dt, spd), d = Math.hypot(x - a.x, y - a.y) || 1, tx = q ? q.x : x, ty = q ? q.y : y, l = Math.hypot(tx - a.x, ty - a.y) || 1;
  FLY.x = (tx - a.x) / l; FLY.y = (ty - a.y) / l; FLY.s = spd * Math.min(1, d / 14 + 0.15); return d;
}
/* the working end of the crane, in the world: x, y and height above the ground there */
function ntTip(a) { const k = a.r / 14, w = a.state === 1 ? 27 : 35, c = Math.cos(a.ang), s = Math.sin(a.ang), sd = a.state === 1 ? 0 : -5.2, q = NT.q; q.x = a.x + (w * c - sd * s) * k; q.y = a.y + (w * s + sd * c) * k; q.z = (a.state === 1 ? 12 : 40) * k; return q; }
/* where in its swing the hammer is: 0 = just struck .. 1 = about to strike */
function ntBlow(a) { return 1 - (a.stT / NT.PLANT * NT.BLOWS) % 1; }
function ntSpark(x, y, z, n) { // bright drops from the hammer or the arc: heights only matter in the tilted view
  if (V25.on && g25On()) { for (let i = 0; i < n; i++) fx25Impact(x, y, z, rand(-90, 90), rand(-90, 90), 1, 'a'); return; }
  for (let i = 0; i < n; i++) { const t = Math.random() * TAU, sp = rand(80, 260), q = part(x, y, Math.cos(t) * sp, Math.sin(t) * sp, rand(0.15, 0.4), rand(0.9, 1.5), i % 2 ? '#dff0ff' : '#ffe2a0', 0.88); q.kind = 5; }
}

special('notary', { name: 'Notary', r: 14, hp: 150, speed: 84, dmg: 9, atk: 1.6, color: '#7c858e', dark: '#262b31', keep: 430, reach: 520, armor: 0, mach: 1 }, {
  fac: 'tithe', ready: true, max: 2, weight: L => Math.min(7, 3 + L * 0.4), tex: ['nt-'],
  init(a) { a.plantT = rand(1.2, 2.6); a.spot = a.job = a.ally = null; a.thinkT = Math.random() * 0.4; },
  start() { NT.writs.length = 0; NT.scan = 0; NT.said = -99; },
  step(a, dt, p, dx, dy, dist, pAlive, searching) {
    const st = a.state, ux = dx / dist, uy = dy / dist; let spd = a.d.speed * G.diff.speed; FLY.x = FLY.y = 0; a.stT -= dt; a.fireT = 0;
    if (st && a.stag > 0 && st !== 4) { if (st === 1) { AU.play('stagger', 0, a.x, a.y); ntStop(a, NT.FAIL); } else if (st === 3) ntStop(a, 1); } // knocked off its work
    if (a.state === 5) { // to the place for the next Writ
      const s = a.spot, left = s ? ntWalk(a, s.sx, s.sy, dt) : 0;
      if (!s || a.stT <= 0 || !pAlive || dist < NT.FLEE - 30 || d2(s.x, s.y, p.x, p.y) < (NT.NEAR - 40) ** 2) ntStop(a, 1.5);
      else if (left < 9) { a.state = 1; a.stT = NT.PLANT; a.blow = NT.BLOWS; a.nav = null; FLY.s = 0; AU.play('servo', 3, a.x, a.y); }
    } else if (a.state === 1) { // hammering
      FLY.s = 0; const s = a.spot, n = Math.floor(a.stT / NT.PLANT * NT.BLOWS);
      if (d2(s.x, s.y, p.x, p.y) < 34 * 34 || dist < 70) { ntStop(a, 2); return; } // you stand on it, or in its face
      if (n < a.blow) { a.blow = n; const g = G.world.pal; AU.play('wallhit', 0, s.x, s.y); AU.play('metalhit', 0, s.x, s.y); ntSpark(s.x, s.y, 14, 4); addLight(s.x, s.y, 80, '255,190,110', 0.12, 0.7);
        for (let i = 0; i < 4; i++) { const t = Math.random() * TAU, q = part(s.x, s.y, Math.cos(t) * 60, Math.sin(t) * 60, 0.5, 5, 'rgba(' + hexRgb(g.ground) + ',.45)', 0.88, 16); q.kind = 3; } if (d2(s.x, s.y, p.x, p.y) < 260 * 260) G.shake = Math.max(G.shake, 1); }
      if (a.stT <= 0) { ntPlant(a, s); ntStop(a, NT.GAP * rand(0.85, 1.2)); }
    } else if (a.state === 6 || a.state === 3) { // to a hurt heavy, and welding it
      const o = a.job; if (!o || o.hp <= 0 || o.hp >= o.max || (a.state === 6 && a.stT <= 0) || dist < NT.FLEE - 30 || d2(o.x, o.y, p.x, p.y) < (NT.CLEAR - 40) ** 2) { ntStop(a, 0.6); return; }
      const d = Math.hypot(o.x - a.x, o.y - a.y), want = o.r + a.r + 16;
      if (a.state === 6) { ntWalk(a, o.x, o.y, dt); if (d < want) { a.state = 3; a.weld = 0; a.nav = null; } }
      else if (d > want + 26) { a.state = 6; a.stT = 7; }
      else { FLY.x = (o.x - a.x) / d; FLY.y = (o.y - a.y) / d; FLY.s = d > want ? spd * 0.8 : 0; a.weld += dt; if (a.weld > 0.35) { o.hp = Math.min(o.max, o.hp + NT.HEAL * dt); o.weldT = G.t; } // the arc needs a moment to strike
        AU.loop('fire', 0.55, a.x, a.y); a.zapT = (a.zapT || 0) - dt; if (a.zapT <= 0) { a.zapT = rand(0.12, 0.4); const q = ntArc(a, o); AU.play('zap', 0, q.x, q.y); ntSpark(q.x, q.y, q.z, 3); if (Math.random() < 0.4) { const s = part(q.x, q.y + v25Lift(q.z), rand(-8, 8), -25, 1.2, 4, 'rgba(150,155,165,.35)', 0.96, 10); s.kind = 3; } } }
    } else if (a.state === 4) { // the torch: a warning flicker, then a short flame
      FLY.x = -ux; FLY.y = -uy; FLY.s = spd * 0.3;
      if (a.stT <= 0) { a.state = 0; a.atkT = a.d.atk; a.burnN = 0; }
      else if (a.stT <= NT.BURN) { if (!a.burnN) { a.burnN = 1; AU.play('flameon', 0, a.x, a.y); } AU.loop('flame', 0.5, a.x, a.y);
        if (a.burnN < 3 && a.stT <= NT.BURN * (a.burnN === 1 ? 0.8 : 0.3)) { a.burnN++; if (pAlive && dist < a.r + p.r + NT.FLAME && Math.abs(angDiff(a.ang, Math.atan2(p.y - a.y, p.x - a.x))) < 0.55 && lineOfSight(a.x, a.y, p.x, p.y)) { bugHit(a.d.dmg * 0.5, a); if (G.stat) G.stat.fire = Math.max(G.stat.fire || 0, 0.5); } } }
    } else { // behind the others: near the biggest machine around, on its far side from the soldier
      if (pAlive && !searching && a.los && dist < a.r + p.r + NT.FLAME - 12 && a.atkT <= 0 && !G.tut) { a.state = 4; a.stT = NT.WIND + NT.BURN; a.burnN = 0; AU.play('vent', 0, a.x, a.y); return; }
      const o = a.ally && a.ally.hp > 0 ? a.ally : null;
      if (dist < NT.FLEE) { FLY.x = -ux; FLY.y = -uy; }
      else if (o && d2(o.x, o.y, p.x, p.y) > 160 * 160) { const l = Math.hypot(o.x - p.x, o.y - p.y) || 1, gx = o.x + (o.x - p.x) / l * 70 - a.x, gy = o.y + (o.y - p.y) / l * 70 - a.y, d = Math.hypot(gx, gy); if (d > 34) { FLY.x = gx / d; FLY.y = gy / d; } else spd = 0; }
      else if (dist > a.d.keep + 50) { FLY.x = ux; FLY.y = uy; } else if (dist < a.d.keep - 110) { FLY.x = -ux; FLY.y = -uy; } else { FLY.x = -uy * a.side; FLY.y = ux * a.side; spd *= 0.4; if (Math.random() < dt * 0.3) a.side = -a.side; }
      FLY.s = spd;
    }
  },
  face(a, dt, dx, dy) {
    const o = a.state === 1 ? a.spot : a.state === 3 ? a.job : null, sp = a.vx * a.vx + a.vy * a.vy;
    const t = o ? Math.atan2(o.y - a.y, o.x - a.x) : (a.state === 5 || a.state === 6) && sp > 200 ? Math.atan2(a.vy, a.vx) : Math.atan2(dy, dx), r = a.state === 4 && a.stT < NT.BURN ? 0.9 : 5;
    const d = angDiff(a.ang, t); a.ang += clamp(d, -r * dt, r * dt);
  },
  die(a) { let n = 0; for (const o of NT.writs) if (o.own === a && o.hp > 0 && !o.off) { o.off = rand(0.45, NT.SHUT); n++; } if (n) { msg(n > 1 ? 'Notary down · Writs shut off' : 'Notary down · Writ shut off', '#9fd8ff'); } a.spot = a.job = null; },
  tick(dt) { // also when it is stunned, thrown or searching: the step hook doesn't run then
    const p = G.player, ok = !p.dead && p.dropT <= 0 && !G.tut; NT.scan -= dt; let free = NT.scan <= 0;
    for (const a of G.aliens) {
      if (a.type !== 'notary' || a.hp <= 0) continue; if (a.plantT > 0) a.plantT -= dt;
      if ((a.air || a.stun > 0 || a.prey || a.lure || !a.aggro) && (a.spot || a.job || a.state)) ntStop(a, NT.FAIL);
      a.thinkT -= dt; if (free && ok && a.thinkT <= 0 && a.aggro && !a.state && !a.air && !(a.stun > 0) && !(a.emerge > 0) && !(a.calling > 0)) { a.thinkT = rand(0.35, 0.5); NT.scan = 0.08; free = false; ntThink(a, p); }
    }
  },
  ground(vis) { if (typeof ntGround === 'function') ntGround(vis); }, air(vis) { ntAir(vis); }, lights(L, E, vis) { ntLights(L, E, vis); },
  draw: a => !V25.on && ntDraw(a), corpse: d => !V25.on && ntCorpse(d), pick25: () => V25.on && ntOn25() ? drawNotary25 : null,
});
/* a point on the near side of the patient's hull, a little different every moment, where the arc lands */
function ntArc(a, o) { const q = NT.q, an = Math.atan2(a.y - o.y, a.x - o.x) + Math.sin(G.t * 1.7 + a.leg) * 0.35; q.x = o.x + Math.cos(an) * o.r * 0.95; q.y = o.y + Math.sin(an) * o.r * 0.95; q.z = Math.min(44, o.r * 1.6) + Math.sin(G.t * 2.3) * 4; return q; }

/* ===================== Writs ===================== */
function ntPlant(a, s) {
  const w = spawnAlien('writ', s.x, s.y, true, true); if (!w) return null;
  w.x = w.ax = s.x; w.y = w.ay = s.y; w.ang = w.home = s.ang; w.own = a; w.emerge = 0; w.state = 1; w.stT = NT.OPEN; w.life = NT.LIFE; w.off = 0; w.beam = 0; w.beamT = 0; NT.writs.push(w);
  AU.play('deploy', 0, s.x, s.y); const p = G.player; if (G.t - NT.said > 8 && d2(s.x, s.y, p.x, p.y) < 900 * 900) { NT.said = G.t; msg('Writ planted', '#ff5a48'); }
  return w;
}
/* it runs out, or its Notary is gone: slumps where it stands. Not a kill */
function ntSlump(w) {
  w.hp = 0; w.state = 7; const cd = decal(w.x, w.y, w.r, '', 3); cd.type = 'writ'; cd.rot = w.ang; if (G.world.h25) cd.az = h25At(w.x, w.y);
  ntSpark(w.x, w.y, 22, 6); AU.play('mdie', 0, w.x, w.y); addLight(w.x, w.y, 90, '255,170,90', 0.25, 0.7);
}
special('writ', { name: 'Writ', r: 10, hp: 110, speed: 0, dmg: 6, atk: 2.3, color: '#7c858e', dark: '#262b31', armor: 0, mach: 1 }, {
  fac: 'tithe', ready: true, weight: () => 0, max: 0,
  init(a) { a.ax = a.x; a.ay = a.y; a.state = 1; a.stT = NT.OPEN; a.life = NT.LIFE; a.off = 0; a.beam = 0; a.beamT = 0; a.home = a.ang; a.sweep = Math.random() * 6; },
  step(a, dt, p, dx, dy, dist, pAlive) {
    FLY.x = FLY.y = FLY.s = 0; a.stT -= dt; a.fireT = Math.max(0, a.fireT - dt); if (a.state === 1) { if (a.stT <= 0) { a.state = 3; a.atkT = rand(0.3, 0.8); } return; } // unfolding
    const D = Math.hypot(p.x - a.x, p.y - a.y), sees = pAlive && a.los && D < NT.RANGE && !G.tut && !a.off, to = Math.atan2(p.y - a.y, p.x - a.x);
    a.sweep += dt; const want = sees ? to : a.home + Math.sin(a.sweep * 0.9) * 0.7, r = (a.state === 4 ? 0.45 : a.state === 6 ? 0 : sees ? 1 : 0.6) * NT.TURN * (a.slow > 0 ? 0.5 : 1); a.ang += clamp(angDiff(a.ang, want), -r * dt, r * dt);
    if (a.state === 3) { if (sees && a.atkT <= 0 && Math.abs(angDiff(a.ang, to)) < 0.1) { a.state = 4; a.stT = NT.AIM; AU.play('lockon', 0, a.x, a.y); } }
    else if (a.state === 4) { if (!sees && a.stT > 0.2) { a.state = 3; a.atkT = 0.5; } else if (a.stT <= 0) { a.state = 6; a.burstN = 2; a.stT = 0; } }
    else if (a.state === 6 && a.stT <= 0) {
      if (a.burstN > 0) { a.burstN--; a.stT = 0.17; machBolt(a, a.r * 1.9, (a.burstN ? 1 : -1) * 4.4, 500, a.d.dmg, 0.025, BOLT_COL, Math.cos(a.ang), Math.sin(a.ang)); AU.play('bolt', 0, a.x, a.y); }
      else { a.state = 3; a.atkT = a.d.atk * rand(0.85, 1.2); }
    }
  },
  face() {},
  tick(dt) { // holds every Writ where it was planted, whatever pushed, threw, lured or stunned it, and ends it in time
    const W = NT.writs; let j = 0;
    for (const a of G.aliens) if (a.type === 'writ' && a.hp > 0) {
      a.x = a.ax; a.y = a.ay; a.vx = a.vy = 0; a.air = false; a.z = 0; a.prey = a.lure = a.rally = null; a.patrol = null; a.calling = 0; a.spotted = false; a.aggro = true; a.inspectT = 0;
      if (!W.includes(a)) W.push(a); if (!a.state) { a.state = 3; a.burstN = 0; } a.life -= dt;
      if (a.off) { a.off -= dt; if (a.off <= 0) { ntSlump(a); continue; } if (Math.random() < dt * 14) ntSpark(a.x, a.y, 26, 1); } else if (a.own && a.own.hp <= 0) a.off = rand(0.45, NT.SHUT); else if (a.life <= 0) { ntSlump(a); continue; }
      a.beamT -= dt; if (a.beamT <= 0) { a.beamT = 0.12; ntReach(a); }
    }
    for (const a of W) if (a.hp > 0) W[j++] = a; W.length = j;
  },
  draw: a => !V25.on && ntDrawWrit(a), corpse: d => !V25.on && ntCorpse(d), pick25: () => V25.on && ntOn25() ? drawWrit25 : null,
});
function ntReach(a) { // how far its red line gets before a rock or a cliff
  const c = Math.cos(a.ang), s = Math.sin(a.ang), z = G.world.h25 ? h25At(a.x, a.y) + 28 : 0; let L = 24;
  for (; L < NT.RANGE; L += 22) { const x = a.x + c * L, y = a.y + s * L; if (rockHit(x, y, 0) || (G.world.h25 && h25At(x, y) > z)) break; } a.beam = L;
}

/* ===================== stand-in bodies while the top-down sheets load (or painting is off): forward = +x, R = hit radius ===================== */
MACH_VS.notary = 1.4; MACH_VS.writ = 1.35;
MACH_BODY.notary = (a, R, P, lx, ly) => {
  const st = Math.sin(a.ph || 0) * R * 0.2; ctx.strokeStyle = P.hullD; ctx.lineWidth = R * 0.22; for (const sx of [-1, 1]) for (const s of [-1, 1]) { const x = sx * R * 0.95 + st * sx * s, y = s * R * 0.95; ctx.beginPath(); ctx.moveTo(sx * R * 0.4, s * R * 0.4); ctx.lineTo(x, y); ctx.stroke(); mFoot(x, y, R * 0.36, R * 0.36, P); }
  mFill([R * 0.85, -R * 0.35, R * 0.6, -R * 0.62, -R * 0.75, -R * 0.55, -R * 0.75, R * 0.55, R * 0.6, R * 0.62, R * 0.85, R * 0.35], mGrad(R, lx, ly, P.hullL, P.hullD));
  ctx.fillStyle = P.hullD; for (let i = 0; i < 4; i++) ctx.fillRect(-R * 1.05, (-0.45 + i * 0.26) * R, R * 0.4, R * 0.1);
  const L = a.state === 1 ? (a.stT % 0.4 > 0.2 ? 1.1 : 1.7) : a.state === 3 || a.state === 4 ? 1.8 : 0.9; ctx.strokeStyle = P.glow ? '#c9a227' : P.hull; ctx.lineWidth = R * 0.2; ctx.beginPath(); ctx.moveTo(-R * 0.2, 0); ctx.lineTo(R * L, 0); ctx.stroke(); ctx.fillStyle = P.plateL; ctx.fillRect(R * L - 2, -R * 0.18, R * 0.36, R * 0.36); mEye(R * 0.72, R * 0.3, R * 0.07, R * 0.16, P);
};
MACH_BODY.writ = (a, R, P, lx, ly) => {
  const f = a.state === 1 && a.stT > 0 ? clamp(1 - a.stT / NT.OPEN, 0.1, 1) : 1; ctx.strokeStyle = P.hullD; ctx.lineWidth = R * 0.24; ctx.beginPath(); for (let k = 0; k < 4; k++) { const t = (k + 0.5) * Math.PI / 2; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(t) * R * 1.1 * f, Math.sin(t) * R * 1.1 * f); } ctx.stroke();
  ctx.fillStyle = P.hullD; for (const s of [-1, 1]) ctx.fillRect(0, s * R * 0.4 - 1, R * 1.5 * f, 2); mFill([R * 0.4, -R * 0.5, -R * 0.7, -R * 0.4, -R * 0.7, R * 0.4, R * 0.4, R * 0.5], mGrad(R, lx, ly, P.hullL, P.hullD)); ctx.fillStyle = P.glow ? '#a2321f' : P.hull; ctx.fillRect(R * 0.4, -R * 0.7, R * 0.22, R * 1.4); mEye(R * 0.66, 0, R * 0.06, R * 0.2, P);
};
