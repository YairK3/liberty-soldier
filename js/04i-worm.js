/* The Diapason (Swarm boss): how it hunts and attacks, and its top-down look. Shared code is in 04i-colossi, phases and danger
   zones in 04i-bosskit, the 2.5D body in 09b-diapason25.
   B.state   under the ground: idle (asleep), hunt (the mound comes for you), tell (it gathers under the marked spot, B.mode = what
             comes next), recover (moving off after an attack). Above it (WORM_UP): arc, rear, maw, song, slam, down.
   Attacks   (BOSS_ATK.worm; the first three of a fight are always arc, maw, rear so each is met once; a new phase opens with B.next)
     arc     bursts up under you and dives back in 820 further on. Under the middle of the arch you are safe. Phase 2+ chains 2-3.
     rear    stands out of its hole and spits bile, then hangs low with its mouth open.
     maw     the ground sinks and drags you to the middle, then the jaws shoot up (B.s to 170) and stay open: B.gape. An explosion in
             them (wormFeed, from explode) tears a chunk off its health and staggers it.
     song    rears with every joint glowing (B.sing 1) and sends three rings out: dive or jump through. Then it hangs there, spent.
     slam    rears, turns after you, locks, and falls its whole length (B.fall 0..1): the lane, then a ring from the head. Lies there.
   down      on the ground (after a slam, or staggered while B.stag > 0); every joint is open; B.slide 0..1 = it drags itself back in.
   Plates    B.brk[k] = damage taken by joint k (1..11), B.broke[k] = cracked for good (a weak spot small arms can use). Every third
             one staggers it (B.brkOwed waits for the next chance).
   B.lure    { x, y, t }: for t seconds it hunts that spot instead of the soldier (arena machines). */
/* ---------- the Diapason (worm) ---------- */
const WORM_UP = { arc: 1, rear: 1, maw: 1, song: 1, slam: 1, down: 1 }; // the states in which it is above the ground (see wormPlace)
const WORM = {
  tell: [1.45, 1.25, 1.1], chainTell: 1.0, gap: [0.5, 0.35, 0.2], rec: [1.0, 0.8, 0.6], // seconds by phase: warning, pause before an attack, time to move off
  burst: 100, pitR: 260, pitT: 2.5, jawR: 112, mawTop: 170, gape: 2.5, feedR: 70, feedHp: 0.06, // pit radius and length, jaws, how long the mouth stays open, share of its health a fed grenade takes
  beat: [1.3, 1.3, 1.1], ringTell: 0.8, laneW: 104, lock: 1.0, fallT: 0.7, lie: 3.5, slideT: 0.8, plate: 0.016, plateN: 3 // song beat, slam: last second is locked, fall, time on the ground; damage that cracks a plate (share of health)
};
const WORM_LIE = 860; // length of the body when it lies on the ground
function wormInit(B) { B.brk = {}; B.broke = {}; B.brkN = 0; B.brkOwed = false; B.fall = 0; B.slide = 0; B.sing = 0; B.gape = false; B.chain = 0; B.next = null; B.lure = null; B.huntT = 0; B.leave = false; for (const a of B.parts) a.r0 = a.r; }
function wormPh(B, L) { return L[clamp((B.phase || 1) - 1, 0, L.length - 1)]; }
function wormSpd() { return G.diff ? G.diff.speed || 1 : 1; }

BOSS_ON.worm.phase = (B, n) => { // breaks off, goes under, calls a few of the brood up and comes back with its new attack
  B.next = n === 2 ? 'song' : 'slam'; B.chain = 0; B.stag = 0; wormLeave(B);
  if (G.tut || G.range || !G.player || G.state !== 'play') return;
  const p = G.player, a = Math.atan2(p.y - B.ey, p.x - B.ex) + (Math.random() < 0.5 ? 1 : -1) * 1.2, w = G.world;
  startBreach(clamp(p.x + Math.cos(a) * 430, 120, w.W - 120), clamp(p.y + Math.sin(a) * 430, 120, w.H - 120), n === 2 ? 10 : 13);
  const e = G.breachEv[G.breachEv.length - 1]; if (e && e.th !== undefined) { e.th = n === 2 ? 'swarm' : 'pack'; G.breachName = n === 2 ? 'SWARM BREACH' : 'PACK BREACH'; }
};
BOSS_ON.worm.stagger = B => { // thrown out of the ground, it topples along the lane and lies there, open from end to end
  if (!coloSurfaced(B)) { B.ex = clamp(B.x, 90, G.world.W - 90); B.ey = clamp(B.y, 90, G.world.H - 90); wormBreak(B, 60); }
  const a = B.state === 'arc' ? Math.atan2(B.uy, B.ux) : wormLane(B.ex, B.ey, Math.atan2(B.uy, B.ux), 0, WORM_LIE) || 0;
  B.ux = Math.cos(a); B.uy = Math.sin(a); B.ang = a;
  if (B.state !== 'down') { B.fall = 0.02; B.downT = 0; B.s = Math.max(B.state === 'maw' || !coloSurfaced(B) ? WORM.mawTop : 0, B.s); }
  B.state = 'down'; B.slide = 0; B.sing = 0; B.gape = false; B.chain = 0; B.leave = false; B.stT = WORM.slideT;
};
BOSS_ON.worm.recover = B => { if (B.state === 'down') B.stT = WORM.slideT; };

/* ---------- attack table ---------- */
const wormStep = (B, dt, p, alive) => !wormRun(B, dt, p, alive);
BOSS_ATK.worm.push(
  { id: 'arc', w: B => wormPh(B, [3, 2.4, 2]), start(B, p, dist) { B.chain = wormPh(B, [0, Math.random() < 0.65 ? 1 : 0, Math.random() < 0.5 ? 2 : 1]); wormArc(B, p, wormPh(B, WORM.tell)); void dist; }, step: wormStep },
  { id: 'rear', w: B => wormPh(B, [2, 1.1, 1]), cd: 9, start(B, p) { wormStand(B, p, 'rear', 250); }, step: wormStep },
  { id: 'maw', w: B => wormPh(B, [2.4, 2.2, 2]), cd: 13, can: (B, p, dist) => dist < 900, start(B, p) { wormMaw(B, p); }, step: wormStep },
  { id: 'song', ph: 2, w: 2.4, cd: 17, can: (B, p, dist) => dist < 800, start(B, p) { wormStand(B, p, 'song', 230); }, step: wormStep },
  { id: 'slam', ph: 2, w: B => B.phase >= 3 ? 2.8 : 0.6, cd: 11, can: (B, p, dist) => dist < 900, start(B, p) { wormStand(B, p, 'slam', 300); }, step: wormStep }
);
function wormStartAttack(B, p, dist) {
  const L = BOSS_ATK.worm, id = B.next || (B.phase < 2 && B.n < 3 ? ['arc', 'maw', 'rear'][B.n] : null);
  B.next = null; B.huntT = 0;
  bossStart(B, (id && L.find(a => a.id === id)) || bossPick(B, p, dist) || L[0], p, dist);
}
/* the angle nearest to a for which the line through (x, y), back units behind and fwd ahead, stays on the map (null: none does) */
function wormLane(x, y, a, back, fwd) {
  const w = G.world, m = 80, ok = (px, py) => px >= m && py >= m && px <= w.W - m && py <= w.H - m;
  for (let i = 0; i <= 26; i++) { const t = a + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 13), c = Math.cos(t), s = Math.sin(t); if (ok(x - c * back, y - s * back) && ok(x + c * fwd, y + s * fwd)) return t; }
  return null;
}
function wormTell(B, mode, ex, ey, ang, sec) { // gather under (ex, ey); the ground there is marked until it comes up
  const w = G.world;
  B.mode = mode; B.state = 'tell'; { const o = { x: ex, y: ey, vx: 0, vy: 0 }; pushOut(o, mode === 'maw' ? 44 : 36, 0); ex = o.x; ey = o.y; } // not through a rock
  B.ex = clamp(ex, 80, w.W - 80); B.ey = clamp(ey, 80, w.H - 80);
  B.ux = Math.cos(ang); B.uy = Math.sin(ang); B.ang = ang; B.tellMax = B.stT = bossTell(sec);
  B.fall = B.slide = B.sing = 0; B.gape = false; B.leave = false; B.s = 0;
  bossZone({ k: 'disc', x: B.ex, y: B.ey, r: mode === 'maw' ? WORM.jawR : WORM.burst, tell: B.tellMax, exact: true, dmg: mode === 'maw' ? 65 : B.d.dmg, src: 'the Diapason', own: B, hit: wormGrace });
  AU.play('rumble', 0, B.ex, B.ey);
}
function wormGrace(z) { if (z.own) z.own.hitP = Math.max(z.own.hitP, 1.25); } // caught once: nothing else of this attack lands while you get up
function wormArc(B, p, sec) { // bursts up under you, then runs on along the lane
  const w = G.world, dx = p.x - B.x, dy = p.y - B.y, l = Math.hypot(dx, dy) || 1, x = clamp(p.x + p.vx * 0.35 - dx / l * 50, 90, w.W - 90), y = clamp(p.y + p.vy * 0.35 - dy / l * 50, 90, w.H - 90), a = wormLane(x, y, Math.atan2(dy, dx), 0, B.d.lane) || 0;
  wormTell(B, 'arc', x, y, a, sec);
  bossZone({ k: 'disc', x: B.ex + B.ux * B.d.lane, y: B.ey + B.uy * B.d.lane, r: 88, tell: B.tellMax + B.d.lane / (B.d.arcSpd * wormSpd()), exact: true, dmg: B.d.dmg * 0.8, src: 'the Diapason', own: B, hit: wormGrace }); // where the head comes down
}
function wormStand(B, p, mode, off) { // rises off units away, facing you
  const w = G.world, x = clamp(p.x, 90, w.W - 90), y = clamp(p.y, 90, w.H - 90), a0 = Math.atan2(p.y - B.y, p.x - B.x); let a = null;
  for (; a == null && off > 40; off *= 0.6) { a = wormLane(x, y, a0, off, mode === 'slam' ? WORM_LIE - off : 60); if (a != null) break; } // in a corner it comes up closer
  if (a == null) { off = 0; a = wormLane(x, y, a0, 0, WORM_LIE) || 0; }
  wormTell(B, mode, x - Math.cos(a) * off, y - Math.sin(a) * off, a, wormPh(B, WORM.tell) * (mode === 'slam' ? 0.8 : 1)); // the slam's own lane is a second warning
}
function wormMaw(B, p) { wormTell(B, 'maw', p.x + p.vx * 0.3, p.y + p.vy * 0.3, B.ang, WORM.pitT); B.crumT = 0; }

/* ---------- per frame ---------- */
function updateWorm(B, dt, p, alive) {
  if (!B.brk) wormInit(B);
  if (B.brkOwed && coloSurfaced(B) && B.state !== 'down' && bossStagger(B, 5, 'Plates broken')) B.brkOwed = false;
  if (B.awake && p.ragT > 0 && !(G.oob > 0)) { const w = G.world, m = p.r + 6; if (p.x > 0 && p.x < m) p.rvx = Math.abs(p.rvx); if (p.x < w.W && p.x > w.W - m) p.rvx = -Math.abs(p.rvx); if (p.y > 0 && p.y < m) p.rvy = Math.abs(p.rvy); if (p.y < w.H && p.y > w.H - m) p.rvy = -Math.abs(p.rvy); } // never flung off the map
  if (B.state === 'idle' || B.state === 'hunt' || B.state === 'recover') { wormDig(B, dt, p, alive); wormPlace(B); return; }
  if (B.atk) bossStep(B, dt, p, alive); else wormRun(B, dt, p, alive);
  wormPlace(B);
  if (!coloSurfaced(B)) return;
  // while it moves, the low parts of the body smash whatever they cross (standing still it hurts nobody: get close and shoot); dirt sprays where it goes in and out
  if (B.state === 'maw' || B.state === 'down') { if (B.state === 'down' && B.fall >= 1) wormBlock(B, p); }
  else if (!(B.fall > 0) && (B.state === 'arc' || B.s < B.d.lane * 0.36)) for (const a of B.parts) if (!a.under && a.h < B.d.H * 0.45) coloSmash(B, a.gx, a.gy, a.r * 0.9, B.d.dmg * 0.75, 'the Diapason');
  const L = B.d.lane;
  if (Math.random() < dt * 14 && B.state !== 'down') { const s0 = Math.random() < 0.5 || B.state === 'maw' ? 0 : L; if (B.parts.some(a => !a.under && Math.abs(a.s - s0) < B.d.gap * 1.5)) coloDirt(B.ex + B.ux * s0, B.ey + B.uy * s0, 2, 160); }
}
function wormDig(B, dt, p, alive) {
  const d = B.d, lure = B.lure && B.lure.t > 0 ? B.lure : null, q = lure || p, w = G.world;
  if (lure) lure.t -= dt; else B.lure = null;
  B.stT -= dt;
  const dx = q.x - B.x, dy = q.y - B.y, dist = Math.hypot(dx, dy) || 1;
  let tx, ty, v;
  if (B.state === 'idle' || !(alive || lure)) { const c = B.lair || B, an = B.t * 0.35; tx = c.x + Math.cos(an) * 140; ty = c.y + Math.sin(an) * 140; v = 60; }
  else if (B.state === 'recover') { tx = B.x - dx / dist * 200; ty = B.y - dy / dist * 200; v = dist < 260 ? d.dig * 0.5 : 0; }
  else { tx = q.x; ty = q.y; v = d.dig * wormSpd() * (1 + clamp((dist - 420) / 350, 0, 2)); } // a long way off it comes much faster
  const mx = tx - B.x, my = ty - B.y;
  if (Math.hypot(mx, my) > 8) { B.ang += angDiff(B.ang, Math.atan2(my, mx)) * Math.min(1, dt * 2.5); B.x += Math.cos(B.ang) * v * dt; B.y += Math.sin(B.ang) * v * dt; }
  B.x = clamp(B.x, 60, w.W - 60); B.y = clamp(B.y, 60, w.H - 60);
  const lt = B.trail[0]; if (!lt || d2(lt.x, lt.y, B.x, B.y) > 34 * 34) { B.trail.unshift({ x: B.x, y: B.y }); if (B.trail.length > 6) B.trail.pop(); }
  if (B.awake && alive && dist < 1000) { G.shake = Math.max(G.shake, 2.5 * (1 - dist / 1000)); B.rumT = (B.rumT || 0) - dt; if (B.rumT <= 0) { B.rumT = 1.4; AU.play('rumble', 0, B.x, B.y); } }
  if (B.awake && Math.random() < dt * 8) coloDirt(B.x + rand(-20, 20), B.y + rand(-20, 20), 1, 60);
  if (B.state === 'recover' && B.stT <= 0) { B.state = 'hunt'; B.stT = wormPh(B, WORM.gap) * rand(0.8, 1.3); B.huntT = 0; }
  if (B.state !== 'hunt' || !alive || G.tut) return;
  B.huntT += dt;
  if (!lure && B.stT <= 0 && (dist < 420 || (B.huntT > 1.8 && dist < 1100)) && p.ragT <= 0) wormStartAttack(B, p, dist);
  else if (lure && dist < 40) { B.huntT = 0; bossStart(B, BOSS_ATK.worm[0], { x: q.x, y: q.y, vx: 0, vy: 0 }, dist); } // it goes for the lure itself
}
function wormUnder(B, x, y) { // back in the ground
  B.state = 'recover'; B.stT = wormPh(B, WORM.rec) * rand(0.85, 1.25) * (G.diffIdx === 0 ? 1.3 : 1); B.x = x; B.y = y; B.trail.length = 0;
  B.fall = B.slide = B.sing = 0; B.gape = false; B.leave = false; B.chain = 0; B.s = 0; for (const a of B.parts) a.r = a.r0;
}
function wormLeave(B) { // end whatever it is doing as fast as it can without popping out of sight
  B.leave = true; B.sing = 0; B.gape = false;
  if (B.state === 'tell') wormUnder(B, B.ex, B.ey);
  else if (B.state === 'down') B.stT = Math.max(WORM.slideT, BOSS_K.roar);
  else if (B.state === 'slam') { if (B.fall > 0.25) { B.state = 'down'; B.downT = 0.4 * Math.sqrt(B.fall); B.stT = 1.4; } else { B.fall = 0; B.state = 'rear'; B.hold = 0; } }
  else if (B.state !== 'arc') B.hold = 0;
}
function wormBreak(B, r) { decal(B.ex, B.ey, r, '', 4); coloDirt(B.ex, B.ey, 26, 300); G.shake = Math.max(G.shake, 14); AU.play('bigboom', 0, B.ex, B.ey); AU.play('roar', 0, B.ex, B.ey); addLight(B.ex, B.ey, 300, '255,160,90', 0.3, 0.8); }
/* the marked spot and everything above the ground; true while it is busy */
function wormRun(B, dt, p, alive) {
  const d = B.d, L = d.lane, top = L * 0.36, st = B.state;
  if (st === 'tell') { // the mound slides to the spot and swells
    B.stT -= dt; B.x += (B.ex - B.x) * Math.min(1, dt * 6); B.y += (B.ey - B.y) * Math.min(1, dt * 6);
    const f = 1 - clamp(B.stT / B.tellMax, 0, 1), near = clamp(1.2 - Math.hypot(p.x - B.ex, p.y - B.ey) / 700, 0, 1);
    G.shake = Math.max(G.shake, (B.mode === 'maw' ? 1.5 + 4 * f : 3 + 4 * f) * near);
    if (B.mode === 'maw') wormPull(B, dt, p, alive, 45 + 85 * f); else if (Math.random() < dt * 30) coloDirt(B.ex + rand(-40, 40), B.ey + rand(-40, 40), 1, 120);
    if (B.stT > 0) return true;
    B.state = B.mode; B.s = 0; B.hold = B.mode === 'maw' ? WORM.gape : 3.6; B.spit = 0.9; B.dove = false; B.songN = 0; B.songT = 0; B.fed = false;
    wormBreak(B, B.mode === 'maw' ? 95 : 70); coloSmash(B, B.ex, B.ey, WORM.burst * 0.85, d.dmg, 'the Diapason'); // the zone has already hit the soldier; this is for everything else
    if (B.mode === 'slam') wormAim(B, p);
    return true;
  }
  if (st === 'arc') { // once the head is back in the tail drags after it, slower, every joint open
    B.s += d.arcSpd * wormSpd() * (B.leave ? 1.7 : B.dove ? 0.72 : 1) * dt;
    const ex = B.ex + B.ux * L, ey = B.ey + B.uy * L;
    if (!B.dove && B.s >= L) { B.dove = true; decal(ex, ey, 60, '', 4); coloDirt(ex, ey, 18, 240); G.shake = Math.max(G.shake, 7); AU.play('boom', 0, ex, ey); }
    if (B.s - d.segs * d.gap < L) return true;
    const more = B.chain - 1; wormUnder(B, ex, ey);
    if (more >= 0 && alive && Math.hypot(p.x - ex, p.y - ey) < 1200) { wormArc(B, p, WORM.chainTell); B.chain = more; return true; }
    return false;
  }
  if (st === 'rear' || st === 'song') {
    if (B.hold <= 0) { B.s -= 340 * dt; if (B.s > 0) return true; wormUnder(B, B.ex, B.ey); return false; }
    if (B.s < top) { B.s = Math.min(top, B.s + 520 * dt); return true; }
    if (st === 'song' && (B.sing || !B.songN)) { wormSing(B, dt); return true; }
    B.hold -= dt; B.spit -= dt;
    if (st === 'rear' && B.spit <= 0 && alive && B.hold > 0.3) { // bile: one glob, then two and three as it gets angrier
      B.spit = wormPh(B, [1.15, 1.05, 0.9]); const h = B.head, n = B.phase, a = Math.atan2(p.y - B.ey, p.x - B.ex) + Math.PI / 2;
      for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 95; lobBile(h.x, h.y + 30, p.x + p.vx * 0.5 + Math.cos(a) * o, p.y + p.vy * 0.5 + Math.sin(a) * o); }
      AU.play('screech', 0, h.x, h.y);
    }
    return true;
  }
  if (st === 'maw') {
    if (B.hold <= 0) { B.gape = false; B.s -= 300 * dt; if (B.s > 0) return true; wormUnder(B, B.ex, B.ey); return false; }
    B.s = Math.min(WORM.mawTop, B.s + 900 * dt); B.gape = B.s > WORM.mawTop * 0.8 && !B.fed;
    if (B.s >= WORM.mawTop) B.hold -= dt; B.stT = B.hold;
    wormPull(B, dt, p, alive, 40); coloSmash(B, B.ex, B.ey, 26, d.dmg * 0.6, 'the Diapason');
    return true;
  }
  if (st === 'slam') { wormFall(B, dt, p); return true; }
  if (st === 'down') {
    if (B.fall < 1) { B.downT = (B.downT || 0) + dt; B.fall = Math.min(1, Math.max(B.fall, (B.downT / 0.4) ** 2)); if (B.fall >= 1) wormThud(B); }
    if (B.stag > 0) return true;
    B.stT -= dt; B.slide = clamp(1 - B.stT / WORM.slideT, 0, 1) ** 1.5;
    if (Math.random() < dt * 20 && B.slide > 0) coloDirt(B.ex, B.ey, 2, 150);
    if (B.stT > 0) return true;
    wormUnder(B, B.ex, B.ey); return false;
  }
  return false;
}
function wormPull(B, dt, p, alive, v) { // the ground runs into the hole and takes you with it: sprint or dive out
  const R = WORM.pitR; const dx = B.ex - p.x, dy = B.ey - p.y, l = Math.hypot(dx, dy);
  if (alive && l < R && l > 6 && !(p.jumpT > 0) && !(p.ragT > 0) && !p.emp) { const k = Math.min(l, v * (0.55 + 0.45 * (1 - l / R)) * (p.mech ? 0.35 : p.car ? 0.6 : p.diveT > 0 ? 0.4 : 1) * dt) / l; moveOnFoot(p, dx * k, dy * k, false); }
  queryAliens(B.ex, B.ey, R); for (let i = 0; i < nearN; i++) { const a = G.aliens[NEAR[i]]; if (a.hp <= 0 || a.colo || a.under || a.d.fly || a.d.hvy || a.r > 16) continue; const x = B.ex - a.x, y = B.ey - a.y, m = Math.hypot(x, y); if (m > R || m < 10) continue; a.x += x / m * v * 0.9 * dt; a.y += y / m * v * 0.9 * dt; }
  if (Math.random() < dt * (fxOn() ? 26 : 12)) { const a = Math.random() * TAU, r = rand(0.5, 0.95) * R, q = part(B.ex + Math.cos(a) * r, B.ey + Math.sin(a) * r, -Math.cos(a) * r * 1.1, -Math.sin(a) * r * 1.1, rand(0.6, 0.85), rand(2, 4), G.world.pal.pebble || '#3a3028', 0.995); q.kind = 1; q.h = 2; q.vh = 40; }
}
function wormSing(B, dt) { // three rings, one a beat
  B.sing = 1; B.songT -= dt; B.hold = Math.max(2.6, B.hold - dt);
  if (B.songT > 0) return;
  if (B.songN < 3) {
    const n = B.songN++; B.songT = bossTell(wormPh(B, WORM.beat));
    bossZone({ k: 'wave', x: B.ex, y: B.ey, r0: 70, r1: 680, spd: 500 * wormSpd(), band: 34, tell: WORM.ringTell, dmg: 32, src: 'the Diapason\'s song', own: B, col: '255,176,64', hit: wormGrace, on: () => { G.shake = Math.max(G.shake, 8); AU.play('screech', 0, B.ex, B.ey); addLight(B.ex, B.ey, 260, '255,170,70', 0.25, 0.7); } });
    if (!n) AU.play('roar', 0, B.ex, B.ey);
  } else { B.sing = 0; B.songN = 4; } // spent: it sags and hangs there
}
function wormAim(B, p) { // the slam's lane: turns with you, then locks for the last second
  const t = 0.57 + WORM.lock + 0.35; B.slamT = bossTell(t) + 0.1; B.fall = 0;
  bossZone({ k: 'lane', x: B.ex, y: B.ey, ang: B.ang, len: WORM_LIE + 30, w: WORM.laneW, tell: B.slamT, exact: true, dmg: 75, src: 'the Diapason', own: B, hit: wormGrace, follow(z, dt) {
    const left = z.tell - z.t; if (left < WORM.lock) return;
    const q = G.player, a = B.ang + clamp(angDiff(B.ang, Math.atan2(q.y - B.ey, q.x - B.ex)), -1.1 * dt, 1.1 * dt), w = G.world, x = B.ex + Math.cos(a) * WORM_LIE, y = B.ey + Math.sin(a) * WORM_LIE;
    if (q.dead || x < 60 || y < 60 || x > w.W - 60 || y > w.H - 60) return;
    B.ang = z.ang = a; B.ux = Math.cos(a); B.uy = Math.sin(a);
  } });
  void p;
}
function wormFall(B, dt, p) {
  if (B.slamT == null) wormAim(B, p);
  B.s = Math.min(B.d.lane * 0.36, B.s + 520 * dt); B.hold = Math.max(2.6, B.hold - dt);
  const was = B.slamT; B.slamT -= dt;
  if (was > WORM.fallT && B.slamT <= WORM.fallT) { // it tips over: the ring that will run out from the head is marked too
    AU.play('roar', 0, B.ex, B.ey);
    bossZone({ k: 'wave', x: B.ex + B.ux * WORM_LIE, y: B.ey + B.uy * WORM_LIE, r0: 70, r1: 740, spd: 500, band: 36, tell: WORM.fallT + 0.12, exact: true, dmg: 30, src: 'the Diapason', own: B, hit: wormGrace });
  }
  if (B.slamT < WORM.fallT) B.fall = clamp(1 - B.slamT / WORM.fallT, 0.001, 1) ** 2;
  if (B.slamT > 0) return;
  B.fall = 1; B.slamT = null; B.state = 'down'; B.stT = WORM.lie + WORM.slideT; wormPlace(B); wormThud(B); G.shake = Math.max(G.shake, 20);
  for (const a of B.parts) coloSmash(B, a.gx, a.gy, 36, B.d.dmg, 'the Diapason'); // the lane has already hit the soldier
}
function wormThud(B) { // the body hits the ground
  B.s = B.d.lane * 0.36; B.slide = B.slide || 0; G.shake = Math.max(G.shake, 13); AU.play('bigboom', 0, B.ex + B.ux * 400, B.ey + B.uy * 400);
  for (let i = 1; i <= 8; i++) { const x = B.ex + B.ux * WORM_LIE * i / 8, y = B.ey + B.uy * WORM_LIE * i / 8; coloDirt(x, y, i === 8 ? 12 : 4, 200); decal(x, y, 40, '', 4); }
}
function wormBlock(B, p) { // it is a wall while it lies there; roll or jump over it
  if (p.dead || p.dropT > 0 || p.jumpT > 0 || p.diveT > 0 || p.ragT > 0 || B.slide > 0) return;
  const dx = p.x - B.ex, dy = p.y - B.ey, f = dx * B.ux + dy * B.uy, s = -dx * B.uy + dy * B.ux, m = 26 + p.r - Math.abs(s);
  if (f < 0 || f > WORM_LIE + 20 || m <= 0) return;
  const k = (s < 0 ? -1 : 1) * Math.min(m, 6); moveOnFoot(p, -B.uy * k, B.ux * k, false);
}
/* an explosion (from explode): down the open throat it goes */
function wormFeed(x, y, r, dmg) {
  for (const B of G.colossi) {
    if (B.kind !== 'worm' || B.dead || !B.gape || B.fed || r < 30 || dmg < 40) continue;
    const h = B.head; if (Math.min(d2(x, y, B.ex, B.ey), d2(x, y, h.x, h.y)) > WORM.feedR ** 2) continue;
    B.fed = true; B.gape = false; h.flash = 0.2; B.flash = 0.2;
    blastFx(h.x, h.y, 70); ichor(h.x, h.y, 0, -1, 14, '#d8901e', 320); G.shake = Math.max(G.shake, 12); AU.play('crit', 0, h.x, h.y); AU.play('roar', 0, h.x, h.y);
    const ph = B.phase; if (bossHurt(B, B.max * WORM.feedHp)) { coloDown(B, 0, -1); continue; }
    if (B.phase === ph && !bossStagger(B, 4.5, 'It swallowed that')) B.hold = Math.min(B.hold, 0.5); // too soon after the last stagger: it chokes and sinks
  }
}
/* damage to a joint (from coloHit) adds up until its plate cracks */
function wormWound(B, a, dealt) {
  let k = a.k; if (!B.brk || !k || !(dealt > 0) || B.phaseT > 0) return;
  if (B.broke[k]) { dealt *= 0.6; let n = 1; while (n < 11 && (B.broke[k + n] !== undefined || k + n > B.d.segs) && (B.broke[k - n] !== undefined || k - n < 1)) n++; k = k + n <= B.d.segs && !B.broke[k + n] ? k + n : k - n; if (k < 1) return; a = B.parts.find(q => q.k === k) || a; } // the crack runs on into the nearest sound plate
  B.brk[k] = (B.brk[k] || 0) + dealt; if (B.brk[k] < B.max * WORM.plate) return;
  B.broke[k] = true; B.brkN++; a.flash = 0.2;
  burst(a.x, a.y, 14, '#6a4026', 260, 0.8, 4); ichor(a.x, a.y, 0, -1, 10, '#d8901e', 260); addLight(a.x, a.y, 160, '255,150,60', 0.25, 0.8); AU.play('fracture', 0, a.x, a.y); AU.play('crit', 0, a.x, a.y); G.shake = Math.max(G.shake, 5);
  const m = B.brkN % WORM.plateN; msg('Plate cracked · ' + (m || WORM.plateN) + '/' + WORM.plateN, '#ffb45a');
  if (!m) B.brkOwed = true;
}
/* how open a joint is, 0..1 (coloGlow): a wave of light runs down the body; over 0.55 is a weak spot */
function wormGlow(B, k) {
  if (B.sing || B.state === 'down' || B.stag > 0 || (B.broke && B.broke[k])) return 0.86 + 0.14 * Math.sin(B.t * 9 - k);
  const g = 0.5 + 0.5 * Math.sin(B.t * 3.2 - k * 0.9); return B.state === 'arc' && B.dove ? Math.max(g, 0.7) : g;
}
/* parts follow the head along the lane; s < 0 or s > lane = under the ground */
function wormPlace(B) {
  const d = B.d, L = d.lane, surf = !!WORM_UP[B.state], lay = B.state === 'slam' || B.state === 'down' ? B.fall || 0 : 0;
  for (const a of B.parts) {
    const k = a.role === 'head' ? 0 : a.k;
    if (a.r0) a.r = a.r0 * (1 + 0.45 * lay); // lying down it is closer and flatter, and there are no gaps between the hitboxes
    if (!surf) { const tr = B.trail[Math.min(B.trail.length - 1, k >> 1)] || B; a.x = a.gx = tr.x; a.y = a.gy = tr.y; a.h = 0; a.under = true; a.s = -1; continue; }
    const s = B.s - k * d.gap; a.s = s;
    if (B.state === 'maw') { a.gx = B.ex; a.gy = B.ey; a.ang = B.ang; a.under = s <= 0; a.h = Math.max(0, s); a.x = a.gx; a.y = a.gy - a.h; continue; } // straight up out of its hole
    if (lay > 0) { // falling (B.fall 0..1) or lying along the lane: the whole body is out, WORM_LIE long; B.slide draws it back into the hole
      const f = (1 - k / (d.segs + 0.5) - (B.slide || 0)) * WORM_LIE, s1 = clamp(s, 0, L), h0 = s > 0 ? d.H * Math.sin(Math.PI * s1 / L) : 0;
      const g = Math.max(0, lerp(s1, f, lay)); a.gx = B.ex + B.ux * g; a.gy = B.ey + B.uy * g; a.ang = B.ang; a.under = f <= 0 || (lay < 0.5 && s <= 0); a.h = lerp(h0, a.r0 ? a.r0 * 0.5 : a.r * 0.5, lay); a.x = a.gx; a.y = a.gy - a.h; continue;
    }
    const sc = clamp(s, 0, L), gx = B.ex + B.ux * sc, gy = B.ey + B.uy * sc;
    a.gx = gx; a.gy = gy; a.ang = B.ang;
    if (s <= 0 || s >= L) { a.under = true; a.h = 0; a.x = gx; a.y = gy; continue; }
    a.under = false;
    a.h = d.H * Math.sin(Math.PI * s / L) * (B.state === 'rear' || B.state === 'song' ? 1 + 0.06 * Math.sin(B.t * 3) : 1);
    a.x = gx; a.y = gy - a.h;
  }
}

/* ---------- drawing (top-down; the 2.5D worm is 09b-diapason25) ----------
   Baked parts: wt-head-0/1 (jaws shut / open), wt-seg-0/1/2 (plain, spined, cracked), wt-tail, each with -g (glow), made by
   tools/bake/diapason-top.mjs: 16 headings x the spine pitches WTOP.pit. Until they are loaded, or with painted art off, drawWormOld draws. */
const WTOP = { yaws: 16, pit: [-66, -33, 0, 33, 66, 88], head: { c: 352, span: 5.7 }, seg: { c: 208, span: 3.3 }, tail: { c: 176, span: 3.6 }, files: ['wt-head-0', 'wt-head-1', 'wt-seg-0', 'wt-seg-1', 'wt-seg-2', 'wt-tail'], k: 1.32, N: [], n: 0 };
function wtopPreload() { if ((typeof is25d === 'function' && is25d()) || typeof pimg !== 'function' || !paintOn()) return; for (const f of WTOP.files) { pimg(f); pimg(f + '-g'); } }
function wtopReady() { if ((typeof is25d === 'function' && is25d()) || typeof pimg !== 'function' || !paintOn()) return false; for (const f of WTOP.files) if (!pimg(f)) return false; return true; }
function wtopNode() { return WTOP.N[WTOP.n] || (WTOP.N[WTOP.n] = { x: 0, y: 0, R: 0, part: 'seg', v: 0, ang: 0, pit: 0, gl: 0, fl: 0, al: 1 }); }
function wtopRow(p) { let b = 0, d = 1e9; for (let i = 0; i < WTOP.pit.length; i++) { const e = Math.abs(WTOP.pit[i] - p); if (e < d) { d = e; b = i; } } return b; }
/* the body as drawn: one node per part and plates filled in between where they lie far apart, tail first */
function wtopNodes(B) {
  const P = B.parts, dead = B.dead, st = B.state, lay = st === 'slam' || st === 'down' ? B.fall || 0 : 0; WTOP.n = 0;
  const up = a => dead ? !a.under || a.dh !== undefined && a.s > 0 && a.s < B.d.lane : !a.under;
  for (let i = P.length - 1; i >= 0; i--) {
    const a = P[i]; if (!up(a)) continue;
    const f = i > 0 && up(P[i - 1]) ? P[i - 1] : null, b = i < P.length - 1 && up(P[i + 1]) ? P[i + 1] : null, q0 = f || a, q1 = b || a;
    const gd = Math.hypot(q0.gx - q1.gx, q0.gy - q1.gy), hh = st === 'maw' && !dead ? 1e3 : (q0.h - q1.h) * 1.5; let pit = q0 === q1 ? 0 : Math.atan2(hh, Math.max(gd, 0.01)) * 180 / Math.PI;
    if (!i && !dead && st !== 'arc') pit = st === 'maw' ? 88 : lerp(33, 0, lay); // reared up it bares its mouth
    const o = wtopNode(); WTOP.n++; const R = a.r * WTOP.k * (1 + 0.015 * Math.sin(B.t * 5 - i * 0.7)), edge = st === 'arc' ? Math.min(a.s, B.d.lane - a.s) : lay > 0 ? 99 : a.s;
    o.x = a.x; o.y = a.y; o.R = R; o.ang = a.ang; o.pit = pit; o.part = !i ? 'head' : i === P.length - 1 ? 'tail' : 'seg'; o.v = B.broke && B.broke[a.k] ? 2 : i % 3 === 1 ? 1 : 0;
    o.gl = dead ? 0 : i ? coloGlow(B, a.k) : 0.8; o.fl = dead ? 0 : a.flash > 0 ? 1 : 0; o.al = dead ? 1 : clamp(edge / (B.d.gap * 0.6), 0, 1);
    if (f) { // fill the way to the next part
      const n = Math.min(3, Math.floor(Math.hypot(f.x - a.x, f.y - a.y) / (R * 1.12)));
      for (let k = 1; k <= n; k++) { const t = k / (n + 1), e = wtopNode(); WTOP.n++; e.x = lerp(a.x, f.x, t); e.y = lerp(a.y, f.y, t); e.R = lerp(R, f.r * (i === 1 ? 0.8 : 1) * WTOP.k, t); e.ang = a.ang; e.pit = pit; e.part = 'seg'; e.v = 0; e.gl = o.gl; e.fl = o.fl; e.al = o.al; }
    }
  }
  return WTOP.n;
}
function wtopPut(o, file, g, al) {
  const D = WTOP[o.part], im = pimg(file); if (!im || al < 0.01) return;
  const s = g ? D.c / 2 : D.c, y = ((Math.round(o.ang / TAU * WTOP.yaws) % WTOP.yaws) + WTOP.yaws) % WTOP.yaws, S = D.span * o.R;
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(angDiff(y / WTOP.yaws * TAU, o.ang)); ctx.globalAlpha = al;
  ctx.drawImage(im, y * s, wtopRow(o.pit) * s, s, s, -S / 2, -S / 2, S, S); ctx.restore();
}
function drawWorm(B) {
  if (!wtopReady()) { wtopPreload(); drawWormOld(B); return; }
  const dead = B.dead, n = wtopNodes(B), fade = dead ? clamp((30 - B.deadT) / 4, 0, 1) : 1, cool = dead ? Math.exp(-B.deadT * 0.5) : 1, hot = lightSprite('255,130,40');
  const want = dead ? 0.5 : B.state === 'rear' || B.state === 'song' ? 1 : B.state === 'maw' ? (B.fed || B.hold <= 0 ? 0 : 1) : B.state === 'down' ? 0.5 + 0.5 * Math.sin(B.t * 4) : 0;
  const dt = clamp(G.t - (B.jawT || 0), 0, 0.1); B.jawT = G.t; B.jaw = B.jaw == null ? want : B.jaw + (want - B.jaw) * Math.min(1, dt * 12);
  for (let i = 0; i < n; i++) {
    const o = WTOP.N[i], al = o.al * fade; if (al < 0.01) continue;
    if (o.part === 'head') {
      const j = clamp(B.jaw * 1.6 - 0.3, 0, 1); if (j < 1) wtopPut(o, 'wt-head-0', false, al); wtopPut(o, 'wt-head-1', false, al * j);
      ctx.globalCompositeOperation = 'lighter'; wtopPut(o, 'wt-head-' + (j > 0.5 ? 1 : 0) + '-g', true, al * cool * (0.75 + 0.25 * Math.sin(B.t * 8)));
      if (o.fl) wtopPut(o, 'wt-head-' + (j > 0.5 ? 1 : 0), false, 0.6 * al);
    } else {
      const f = o.part === 'tail' ? 'wt-tail' : 'wt-seg-' + o.v; wtopPut(o, f, false, al);
      ctx.globalCompositeOperation = 'lighter'; const g = dead ? cool : o.gl; wtopPut(o, f + '-g', true, al * (0.12 + 0.88 * g * g));
      if (!dead && g > 0.55) { const S = o.R * 0.9, k = o.R * 0.6; ctx.globalAlpha = al * (g - 0.45) * 0.55; ctx.drawImage(hot, o.x - Math.cos(o.ang) * k - S, o.y - Math.sin(o.ang) * k - S, S * 2, S * 2); } // over 0.55 the joint is a weak spot: say so
      if (o.fl) wtopPut(o, f, false, 0.6 * al);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.globalAlpha = 1;
}
/* the shadow of the whole body as one stroke, thrown away from the light by its height */
function drawWormShadow(B) {
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
  for (const [w, al] of [[2.7, 0.16], [2, 0.26]]) {
    let on = false, r = 0; ctx.beginPath();
    for (const a of B.parts) { if (a.under) continue; const x = a.gx + a.h * 0.4 + 6, y = a.gy + a.h * 0.22 + 8; if (on) ctx.lineTo(x, y); else ctx.moveTo(x, y); on = true; r = Math.max(r, a.r); if (B.state === 'maw' && a.k === 11) ctx.lineTo(B.ex, B.ey); }
    if (on) { ctx.strokeStyle = 'rgba(0,0,0,' + al + ')'; ctx.lineWidth = r * w; ctx.stroke(); }
  }
  ctx.restore();
}
/* a torn hole in the ground, rim at about R */
function drawWormHole(x, y, R, al) {
  const b = typeof paintOn === 'function' && paintOn() ? pimg('crater2-' + paintBiomeOf(G.world) + '-1') : null, S = R / 0.3;
  ctx.save(); ctx.translate(x, y); ctx.globalAlpha = al;
  if (b) ctx.drawImage(b, -S / 2, -S / 2, S, S);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R * 0.95); g.addColorStop(0, 'rgba(6,3,2,1)'); g.addColorStop(0.6, 'rgba(10,6,4,.94)'); g.addColorStop(1, 'rgba(14,9,6,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * 0.95, 0, TAU); ctx.fill();
  const h = ctx.createRadialGradient(R * 0.15, R * 0.2, 0, R * 0.1, R * 0.15, R * 0.7); h.addColorStop(0, 'rgba(255,110,30,.35)'); h.addColorStop(1, 'rgba(255,80,20,0)'); // heat from below
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = h; ctx.beginPath(); ctx.arc(0, 0, R * 0.8, 0, TAU); ctx.fill();
  ctx.restore();
}
/* the funnel itself, baked once per ground colour: a cone with slumped terraces winding inward, lit from the top-left */
function wtopPit(gr) {
  const key = gr.join(), N = 300; if (WTOP.pitKey === key) return WTOP.pitIm;
  const cv = fxCanvas(N, N), g = cv.getContext('2d'), im = g.createImageData(N, N), H = new Float32Array(N * N), rnd = mulberry32(77), T = [];
  for (let i = 0; i < 33 * 33; i++) T.push(rnd());
  const no = (x, y) => { x = ((x % 32) + 32) % 32; y = ((y % 32) + 32) % 32; const i = x | 0, j = y | 0, u = x - i, v = y - j, q = j * 33 + i; return (T[q] * (1 - u) + T[q + 1] * u) * (1 - v) + (T[q + 33] * (1 - u) + T[q + 34] * u) * v; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const dx = x / N * 2 - 1, dy = y / N * 2 - 1, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), wob = no(x * 0.045, y * 0.045) * 0.22 + no(x * 0.16, y * 0.16) * 0.07;
    let u = r * 5.2 + a / TAU + wob * 5; const f = u - Math.floor(u), step = f < 0.72 ? f * 0.35 : 0.25 + (f - 0.72) / 0.28 * 0.75; // flat treads, steep risers
    H[y * N + x] = Math.min(1, r) * 46 + step * 7 + no(x * 0.35, y * 0.35) * 2.2 + no(x * 0.8, y * 0.8) * 1.2;
  }
  for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) {
    const i = y * N + x, r = Math.hypot(x / N * 2 - 1, y / N * 2 - 1); if (r > 1) continue;
    const nx = H[i - 1] - H[i + 1], ny = H[i - N] - H[i + N], l = Math.hypot(nx, ny, 2.4), li = clamp((nx * -0.5 + ny * -0.66 + 2.4 * 0.56) / l, 0, 1), dep = clamp((r - 0.12) / 0.75, 0, 1), k = (0.25 + 1.9 * li) * (0.12 + 0.88 * dep) * (0.85 + 0.3 * no(x * 0.5, y * 0.5));
    for (let c = 0; c < 3; c++) im.data[i * 4 + c] = Math.min(255, gr[c] * 1.35 * k);
    im.data[i * 4 + 3] = 255 * clamp((1 - r) * 5 - no(x * 0.09, y * 0.09) * 0.9, 0, 1) * 0.96;
  }
  g.putImageData(im, 0, 0); WTOP.pitKey = key; return WTOP.pitIm = cv;
}
/* the maw's pit: a funnel that sinks and runs inward. k 0..1 how deep it has got, al fades it out as it fills in */
function drawWormPit(B, k, al) {
  const R = WORM.pitR * (0.35 + 0.65 * k), gr = hexRgb(G.world.pal.ground), lit = gr.map(c => Math.min(255, c * 2.3 + 34) | 0).join(','), t = G.t;
  ctx.save(); ctx.translate(B.ex, B.ey);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, R); g.addColorStop(0, 'rgba(5,3,2,' + 0.96 * al + ')'); g.addColorStop(0.3, 'rgba(8,5,3,' + 0.8 * al * k + ')'); g.addColorStop(0.75, 'rgba(12,8,5,' + 0.42 * al * k + ')'); g.addColorStop(1, 'rgba(12,8,5,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
  const im = wtopPit(gr); ctx.globalAlpha = al * Math.min(1, k * 1.6); ctx.drawImage(im, -R * 1.05, -R * 1.05, R * 2.1, R * 2.1); ctx.globalAlpha = 1;
  // grit tumbling down the slope, faster toward the middle
  for (const [c, off, w] of [['0,0,0', 0, 5], [lit, 0.35, 3]]) {
    ctx.fillStyle = 'rgba(' + c + ',' + 0.55 * al * k + ')'; ctx.beginPath();
    for (let i = 0; i < 46; i++) { const u = ((i * 0.618 - t * 0.8 + off) % 1 + 1) % 1, an = i * 2.4 + off * 3 + (1 - u) * 1.1, r = R * (0.2 + 0.74 * Math.sqrt(u)), z = w * (0.5 + 0.5 * ((i * 7) % 5) / 4) * (0.5 + 0.5 * u), x = Math.cos(an) * r, y = Math.sin(an) * r; ctx.rect(x - z / 2, y - z / 2, z, z); }
    ctx.fill();
  }
  ctx.restore();
  if (B.state === 'tell') { // the jaws wait at the bottom
    const e = ctx.createRadialGradient(B.ex, B.ey, 0, B.ex, B.ey, 60 * k + 1); e.addColorStop(0, 'rgba(255,170,60,' + (0.35 + 0.65 * k) * (0.75 + 0.25 * Math.sin(t * 14)) + ')'); e.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = e; ctx.beginPath(); ctx.arc(B.ex, B.ey, 60 * k + 1, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(16,8,5,.95)'; for (let i = 0; i < 5; i++) { const an = i / 5 * TAU + t * 0.6, q = 58 * k; ctx.beginPath(); ctx.moveTo(B.ex + Math.cos(an - 0.35) * q, B.ey + Math.sin(an - 0.35) * q); ctx.lineTo(B.ex + Math.cos(an) * q * 0.25, B.ey + Math.sin(an) * q * 0.25); ctx.lineTo(B.ex + Math.cos(an + 0.35) * q, B.ey + Math.sin(an + 0.35) * q); ctx.closePath(); ctx.fill(); }
  }
}
/* everything on the ground while it is alive (from drawColoGround) */
function drawWormGround(B, vis) {
  if (!coloSurfaced(B)) {
    if (B.state === 'tell' && B.mode === 'maw') { if (vis(B.ex, B.ey, WORM.pitR)) drawWormPit(B, 1 - clamp(B.stT / B.tellMax, 0, 1) ** 1.6, 1); return; }
    if (vis(B.x, B.y, 120)) drawWormMound(B); return;
  }
  if (B.state === 'maw' && vis(B.ex, B.ey, WORM.pitR)) drawWormPit(B, 1, B.hold > 0 ? 1 : clamp(B.s / WORM.mawTop, 0, 1));
  if (vis(B.ex, B.ey, 80)) drawWormHole(B.ex, B.ey, B.state === 'maw' ? 50 : 46, B.state === 'maw' ? 0.8 : 1);
  if (B.state === 'arc' && B.s > B.d.lane - 30) { const x = B.ex + B.ux * B.d.lane, y = B.ey + B.uy * B.d.lane; if (vis(x, y, 80)) drawWormHole(x, y, 46, clamp((B.s - B.d.lane + 30) / 30, 0, 1)); }
  drawWormShadow(B);
}
function drawWormMound(B) {
  const pal = G.world.pal, dirt = pal.dirt || '#6e5232', rim = pal.rim || '#a88a5c', still = !B.awake;
  const sw = B.state === 'tell' ? 1 - clamp(B.stT / B.tellMax, 0, 1) : 0, R = 46 * (1 + sw * 0.45), o = WTOP.mound || (WTOP.mound = { leg: 0 });
  for (let i = B.trail.length - 1; i >= 1; i--) { const t = B.trail[i], k = 1 - i / 7; ctx.fillStyle = 'rgba(20,13,8,' + (0.34 * k * (still ? 0.45 : 1)) + ')'; ctx.beginPath(); ctx.ellipse(t.x, t.y, 34 * k + 8, 24 * k + 6, B.ang, 0, TAU); ctx.fill(); }
  o.x = B.x; o.y = B.y; o.ang = B.ang; o.r = 38; o.aggro = !still; o.state = sw > 0 ? 1 : 0; o.stT = 0.7 * (1 - sw); // the burrower's painted mound, a good deal bigger
  if (typeof paintMound === 'function') { coloShadow(B.x + 10, B.y + 10, R * 1.35, R * 1.05, 0.28); if (paintMound(o)) return; }
  ctx.save(); ctx.globalAlpha = still ? 0.45 : 1;
  for (let i = B.trail.length - 1; i >= 1; i--) { const t = B.trail[i], k = 1 - i / 7; ctx.fillStyle = 'rgba(30,20,10,' + (0.35 * k) + ')'; ctx.beginPath(); ctx.ellipse(t.x, t.y, 30 * k + 8, 22 * k + 6, B.ang, 0, TAU); ctx.fill(); }
  const bob = Math.sin(G.t * 12) * (still ? 0.5 : 2);
  coloShadow(B.x + 8, B.y + 8, R * 1.15, R * 0.85, 0.3);
  const g = ctx.createRadialGradient(B.x - R * 0.3, B.y - R * 0.35, 0, B.x, B.y, R);
  g.addColorStop(0, rim); g.addColorStop(0.55, dirt); g.addColorStop(1, 'rgba(30,20,10,.9)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(B.x + bob, B.y, R * 1.25, R * 0.95, B.ang, 0, TAU); ctx.fill();
  ctx.strokeStyle = sw > 0 ? 'rgba(255,140,50,' + (0.4 + 0.5 * sw) + ')' : 'rgba(30,18,8,.6)'; ctx.lineWidth = sw > 0 ? 3 : 1.6; ctx.beginPath();
  for (let k = 0; k < 7; k++) { const an = k * 0.9 + B.t * 0.2, l = R * (0.6 + 0.3 * (k % 2)); ctx.moveTo(B.x, B.y); ctx.lineTo(B.x + Math.cos(an) * l * 1.2, B.y + Math.sin(an) * l * 0.9); }
  ctx.stroke();
  ctx.restore();
}
/* the drawn-in-code worm: only until the sheets are in */
function drawWormOld(B) {
  const d = B.d, dead = B.dead, segs = [];
  for (const a of B.parts) if (dead ? a.s > 0 && a.s < d.lane : !a.under) segs.push(a);
  segs.sort((p, q) => (q.role === 'head' ? -1 : q.k) - (p.role === 'head' ? -1 : p.k)); // tail first, head on top
  const fa = dead ? Math.max(0.35, 1 - B.deadT / 3) : 1;
  for (const a of segs) {
    const x = a.x, y = a.y, R = a.r * (a.role === 'head' ? 1.05 : 1.08), fl = a.flash > 0 && !dead;
    if (a.role === 'head') { drawWormHead(B, a, R, fl, dead); continue; }
    const gl = dead ? 0 : coloGlow(B, a.k);
    ctx.save(); ctx.translate(x, y); ctx.rotate(B.ang);
    ctx.globalAlpha = fa;
    ctx.fillStyle = 'rgba(255,' + (120 + gl * 80 | 0) + ',40,' + (0.35 + gl * 0.6) + ')'; ctx.beginPath(); ctx.ellipse(-R * 0.55, 0, R * 0.5, R * 0.95, 0, 0, TAU); ctx.fill(); // the joint behind the plate
    const g = ctx.createRadialGradient(-R * 0.2, -R * 0.4, R * 0.1, 0, 0, R);
    g.addColorStop(0, fl ? '#fff' : '#9a6a44'); g.addColorStop(0.6, fl ? '#e8d0b0' : '#5e3a22'); g.addColorStop(1, '#22120a');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, R * 0.8, R, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(15,8,4,.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(200,160,110,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, R * 0.55, R * 0.75, 0, -2.2, -0.9); ctx.stroke(); // plate sheen
    ctx.fillStyle = '#2a160a'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(R * 0.1, s * R * 0.8); ctx.lineTo(-R * 0.2, s * R * 1.25); ctx.lineTo(-R * 0.35, s * R * 0.8); ctx.fill(); } // spines
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function drawWormHead(B, a, R, fl, dead) {
  const open = B.state === 'rear' ? 1 : 0.55 + 0.25 * Math.sin(B.t * 8);
  ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(B.ang); if (dead) ctx.globalAlpha = Math.max(0.35, 1 - B.deadT / 3);
  ctx.fillStyle = '#2a160a'; // four mandibles spread round the maw
  for (let k = 0; k < 4; k++) { const an = (k - 1.5) * 0.55 * (0.7 + open * 0.6); ctx.save(); ctx.rotate(an); ctx.beginPath(); ctx.moveTo(R * 0.5, -R * 0.22); ctx.quadraticCurveTo(R * 1.5, -R * 0.35, R * 1.75, 0); ctx.quadraticCurveTo(R * 1.3, R * 0.08, R * 0.5, R * 0.22); ctx.fill(); ctx.restore(); }
  const g = ctx.createRadialGradient(-R * 0.3, -R * 0.4, R * 0.1, 0, 0, R * 1.1);
  g.addColorStop(0, fl ? '#fff' : '#a87048'); g.addColorStop(0.6, fl ? '#e8d0b0' : '#5a3620'); g.addColorStop(1, '#1e1008');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, R * 1.0, R * 1.1, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(15,8,4,.85)'; ctx.lineWidth = 2.5; ctx.stroke();
  if (!dead) { // the glowing maw: the weak point
    const mg = ctx.createRadialGradient(R * 0.45, 0, 0, R * 0.45, 0, R * 0.65 * (0.7 + open * 0.5));
    mg.addColorStop(0, '#fff2c0'); mg.addColorStop(0.4, '#ffb040'); mg.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(R * 0.45, 0, R * 0.65 * (0.7 + open * 0.5), 0, TAU); ctx.fill();
    ctx.fillStyle = '#1a0a04'; for (let k = 0; k < 8; k++) { const an = k / 8 * TAU; ctx.beginPath(); ctx.moveTo(R * 0.45 + Math.cos(an) * R * 0.42 * (0.7 + open * 0.5), Math.sin(an) * R * 0.42 * (0.7 + open * 0.5)); ctx.lineTo(R * 0.45 + Math.cos(an + 0.2) * R * 0.2, Math.sin(an + 0.2) * R * 0.2); ctx.lineTo(R * 0.45 + Math.cos(an - 0.2) * R * 0.2, Math.sin(an - 0.2) * R * 0.2); ctx.fill(); } // teeth ring
  }
  ctx.fillStyle = 'rgba(210,170,120,.4)'; ctx.beginPath(); ctx.ellipse(-R * 0.35, -R * 0.5, R * 0.35, R * 0.18, -0.4, 0, TAU); ctx.fill();
  ctx.restore();
}
