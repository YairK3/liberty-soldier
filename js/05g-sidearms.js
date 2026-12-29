'use strict';
/* Gear pack: sidearms (rules and drawing). See docs/gear-kit.md. Menus and icons are in 13-sidearms.js, models in tools/bake/p25/g-sidearms.js.
   Sidearms: `flarepistol` FP-1 Candle (a flare that sticks, burns, lights the dark and marks enemies near it) and `sawnoff` SG-2 Docket.
   Melee: `maul` Breach Maul (hold V to charge, full charge = ground shock) and `hatchet` Throwing Hatchet (hold V, let go to throw).
   A melee weapon that is held works through SDA.hold (started by MELEE[id].attack, run by sdaTick while keys.KeyV is down); letting go
   calls meleeAttack() again with SDA.go set, and attack() then hands back the numbers for that swing.
   meleeId() / meleeHand() (04-entities): what you own and what is in your hand right now (fists while the hatchet is out). */
const SDA = { hold: null, go: null, sw: null, hat: null, flares: [], rings: [], tick: 0 };
const SDA_C = { // the numbers in one place
  charge: 0.8, windup: 0.13, slam: 0.1, holdSpd: 0.72, fullDmg: 240, fullPen: 3, fullCd: 1.2, fullKnock: 700, shockR: 95, shockAt: 38, shockDmg: 25, shockPush: 260, shockStag: 0.7, plate: 0.12,
  aim: 0.25, throwR: 380, throwSpd: 640, throwDmg: 115, throwPen: 2, back: 8, pick: 30,
  flares: 3, flareR: 320, flareT: 16, flareBurn: 6, touch: 24, mark: 4,
};
Object.assign(WEAPONS, {
  flarepistol: { name: 'FP-1 Candle', short: 'CANDLE', side: true, oneHand: true, inf: true, mag: 1, mags: 4, maxMags: 4, recoil: 3, rate: 0.35, dmg: 30, spread: 0.01, speed: 620, reload: 1.5, range: 520, sound: 'flare', color: '#ff8a4a', pen: 1, noise: 220,
    flags: 'The flare sticks, burns and marks', shot: sdaFlareShot },
  sawnoff: { name: 'SG-2 Docket', short: 'DOCKET', side: true, both: true, inf: true, mag: 2, mags: 4, maxMags: 4, recoil: 9, rate: 0.24, dmg: 26, pellets: 11, spread: 0.52, speed: 860, reload: 2.4, range: 210, sound: 'shotgun', color: '#ffc06a', pen: 1, noise: 480,
    flags: 'Two shells, kicks you back. Needs both hands', shot: sdaDocketShot },
});
SIDEARMS.push('flarepistol', 'sawnoff');
Object.assign(SIDEARM_DESC, { flarepistol: 'One flare that sticks, burns, lights and marks', sawnoff: 'Two shells, huge up close, both hands' });
Object.assign(MELEE, {
  maul: { name: 'Breach Maul', short: 'MAUL', dmg: 105, range: 42, arc: 1.9, cd: 1, knock: 420, stun: 0, pen: 2, sound: 'wallhit', desc: 'Slow and heavy. Hold to charge a ground shock', attack: sdaMaulAttack, hit: sdaMaulHit },
  hatchet: { name: 'Throwing Hatchet', short: 'HATCHET', dmg: 55, range: 32, arc: 1.3, cd: 0.32, knock: 120, stun: 0, pen: 1, desc: 'Quick chops. Hold, then let go to throw it', attack: sdaHatAttack },
});
Object.assign(UNLOCK_COST, { flarepistol: { c: 5, r: 0 }, sawnoff: { c: 7, r: 1 }, maul: { c: 7, r: 1 }, hatchet: { c: 5, r: 0 } });

/* ---------- holding V ---------- */
function sdaFree(p) { return !(p.dead || p.dropT > 0 || p.mech || p.car || p.emp || p.ragT > 0 || p.diveT > 0 || p.proneT > 0 || p.jumpT > 0 || p.climbT > 0 || G.menu.open || G.menu.ready || G.termPanel); }
function sdaSwing(id, full, dur) { SDA.sw = { id, full: !!full, t: 0, dur, side: -G.player.swingSide }; }
function sdaMaulFull(m) { return Object.assign({}, m, { dmg: SDA_C.fullDmg, pen: SDA_C.fullPen, cd: SDA_C.fullCd, knock: SDA_C.fullKnock }); }
function sdaMaulAttack(p, m) {
  if (SDA.go) return SDA.go.full ? sdaMaulFull(m) : false; // the head comes down now: the usual arc and damage code runs
  if (SDA.hold || SDA.sw && SDA.sw.hitAt) return true;     // already winding up
  if (!keys.KeyV || takedownTarget()) { sdaSwing('maul', false, 0.3); return false; } // a silent takedown never waits
  SDA.hold = { id: 'maul', t: 0 }; AU.play('heavyservo', 0, p.x, p.y); return true;
}
function sdaMaulHit(a, p, kind) { // a full charge cracks front plates: light ones (up to 2) at once, a brute's or a charger's on the second blow
  if (!SDA.go || !SDA.go.full || a.hp <= 0 || a.colo || a.broken || kind === 'crit' || kind === 'bounce') return;
  const f = a.front != null ? a.front : a.d.front; if (f == null || f <= (a.d.armor || 0)) return;
  if (Math.abs(angDiff(a.ang, Math.atan2(p.y - a.y, p.x - a.x))) >= Math.PI / 3) return; // struck behind the plate
  COMBAT.plate(a, a.max * (f <= 2 ? 1 : SDA_C.plate));
}
function sdaHatAttack(p, m) {
  if (SDA.go) return false;
  if (SDA.hold) return true;
  if (keys.KeyV) SDA.hold = { id: 'hatchet', t: 0 };
  if (keys.KeyV && !takedownTarget() && !sdaReach(p, m)) { SDA.hold.wait = true; return true; } // nothing in reach: a tap chops when the key comes up, so holding never wastes a swing
  sdaSwing('hatchet', false, 0.2); return false;
}
function sdaReach(p, m) {
  queryAliens(p.x, p.y, m.range + p.r + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp > 0 && a.emerge <= 0 && !a.under && Math.hypot(a.x - p.x, a.y - p.y) <= m.range + a.r + p.r) return true; }
  return false;
}
function sdaStrike(full) { SDA.go = { full }; meleeAttack(); SDA.go = null; if (full) sdaSlam(G.player); }
/* the shock of a full charge: throws dust, staggers small enemies and shoves them back */
const SDA_L = [];
function sdaSlam(p) {
  let x = p.x + Math.cos(p.ang) * SDA_C.shockAt, y = p.y + Math.sin(p.ang) * SDA_C.shockAt; const R = SDA_C.shockR;
  if (rockHit(x, y, 0)) { x = p.x + Math.cos(p.ang) * 20; y = p.y + Math.sin(p.ang) * 20; }
  SDA_L.length = 0; queryAliens(x, y, R + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp > 0 && a.emerge <= 0 && !a.under && !a.d.fly && !a.colo && Math.hypot(a.x - x, a.y - y) < R + a.r && !(G.world.h25 && !s25Reach(a))) SDA_L.push(a); }
  for (const a of SDA_L) {
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 1, big = tdHeavy(a) || a.type === 'spewer';
    if (big) continue; // heavies only feel the head itself
    if (MEL_LIST.indexOf(a) < 0) damageAlien(a, SDA_C.shockDmg, dx / d * 80, dy / d * 80, false, 1);
    if (a.hp <= 0) continue;
    a.stag = Math.max(a.stag || 0, SDA_C.shockStag); a.atkT = Math.max(a.atkT, a.stag); a.bite = 0; if (a.type === 'hunter' && a.state >= 1) { a.state = 0; a.stT = 1.2; }
    a.vx = dx / d * SDA_C.shockPush; a.vy = dy / d * SDA_C.shockPush;
  }
  SDA.rings.push({ x, y, t: 0, r: R, rot: Math.random() * TAU });
  for (let i = 0; i < 18; i++) { const a = i / 18 * TAU + rand(-0.15, 0.15), v = rand(110, 190), q = part(x + Math.cos(a) * 12, y + Math.sin(a) * 12, Math.cos(a) * v, Math.sin(a) * v, rand(0.5, 0.9), 7, 'rgba(' + hexRgb(G.world.pal.ground) + ',.5)', 0.9, 16); q.kind = 3; }
  for (let i = 0; i < 9; i++) { const q = part(x, y, rand(-150, 150), rand(-150, 150), 0.9, rand(2, 3.6), G.world.pal.pebble, 0.95); q.kind = 1; q.h = 2; q.vh = rand(90, 190); }
  feelShake(7); feelKick(Math.cos(p.ang), Math.sin(p.ang), 5); feelStop(0.05); AU.play('mechstep', 0, x, y); AU.play('stonehit', 0, x, y); recordNoise(280, p); // it is not a quiet weapon
}

/* ---------- the hatchet out of your hand: SDA.hat = { st: 'air' | 'stuck' | 'ground', x, y, z, ang, t, a } ---------- */
const SDA_HAT_G = { step: sdaHatStep, end: sdaHatEnd, hit: sdaHatHit, draw: sdaHatFly, dark: 1 }; // dark: no tracer glow (08-fx)
function sdaThrow(p) {
  const x = p.x + Math.cos(p.ang) * 14, y = p.y + Math.sin(p.ang) * 14, b = fireBullet(x, y, p.ang, SDA_C.throwSpd, SDA_C.throwDmg, 0, SDA_C.throwR / SDA_C.throwSpd, null, '#dfe6ea');
  if (!b) return;
  b.pen = SDA_C.throwPen; b.loud = false; b.pb = 10; b.g = SDA_HAT_G; b.src = 'your hatchet'; armAt(b, x, y, 40, SDA_C.throwR); G.shots++;
  SDA.hat = { st: 'air', x, y, z: 0, ang: p.ang, t: 0, a: null };
  p.meleeT = 0.35; p.swing = 0.18; sdaSwing('hatchet', true, 0.18); AU.play('throw');
}
function sdaHatStep(b, dt) { const h = SDA.hat; if (h) { h.x = b.x; h.y = b.y; } }
function sdaHatLand(x, y) { const h = SDA.hat; if (!h) return; h.st = 'ground'; h.a = null; h.x = x; h.y = y; h.z = 0; }
function sdaHatEnd(b, a) {
  const h = SDA.hat; if (!h) return !a; h.ang = Math.atan2(b.vy, b.vx);
  if (a) { h.x = b.x; h.y = b.y; return false; } // the usual damage runs, then sdaHatHit
  const l = Math.hypot(b.vx, b.vy) || 1, k = b.wall ? 12 : 0; // stopped by a rock: it drops at the foot of it, in reach
  sdaHatLand(clamp(b.x - b.vx / l * k, 20, G.world.W - 20), clamp(b.y - b.vy / l * k, 20, G.world.H - 20));
  AU.play(b.wall ? 'metalhit' : 'stonehit', 0, b.x, b.y);
  for (let i = 0; i < 5; i++) { const q = part(h.x, h.y, rand(-60, 60), rand(-60, 60), 0.5, 4, 'rgba(' + hexRgb(G.world.pal.ground) + ',.5)', 0.9, 8); q.kind = 3; }
  return true;
}
function sdaHatHit(b, a, kind) {
  const h = SDA.hat; if (!h) return;
  if (a.hp <= 0 || kind === 'bounce' || a.colo) { sdaHatLand(b.x - b.vx * 0.02, b.y - b.vy * 0.02); return; }
  h.st = 'stuck'; h.a = a; h.off = angDiff(a.ang, Math.atan2(b.y - a.y, b.x - a.x)); AU.play('slash', 0, a.x, a.y);
}
function sdaHatBack(how) { SDA.hat = null; AU.play(how ? 'pickup' : 'equip'); if (!how) msg('Spare hatchet drawn', '#9fd8ff'); }

/* ---------- the Candle's flares: SDA.flares = { x, y, t, a (the enemy it stuck to), off } ---------- */
const SDA_FLARE_G = { end: sdaFlareEnd, hit: sdaFlareHit, draw: sdaFlareFly, step: sdaFlareStep };
function sdaFlareShot(b, p) { b.g = SDA_FLARE_G; b.loud = false; b.src = 'your flare'; armAt(b, b.x, b.y, 30, 520); }
function sdaFlareStep(b, dt) { if (Math.random() < dt * 60) { const q = part(b.x, b.y + v25Shot(b), rand(-12, 12), rand(-12, 12), 0.5, 3, 'rgba(220,205,200,.4)', 0.95, 9); q.kind = 3; } }
function sdaFlareLand(x, y, a, off) {
  if (SDA.flares.length >= SDA_C.flares) SDA.flares.shift();
  SDA.flares.push({ x, y, t: 0, a: a || null, off: off || 0, tick: 0, z: 0 }); AU.play('flare', 1, x, y);
}
function sdaFlareEnd(b, a) {
  if (a) return false;
  const l = Math.hypot(b.vx, b.vy) || 1, k = b.wall ? 10 : 0; sdaFlareLand(b.x - b.vx / l * k, b.y - b.vy / l * k); return true;
}
function sdaFlareHit(b, a, kind) {
  if (a.hp <= 0 || a.colo || kind === 'bounce') { sdaFlareLand(b.x - b.vx * 0.02, b.y - b.vy * 0.02); return; } // glanced off, or it dropped with the body
  sdaFlareLand(b.x, b.y, a, angDiff(a.ang, Math.atan2(b.y - a.y, b.x - a.x)));
}
function sdaFlareI(f) { return Math.min(1, f.t / 0.2) * Math.min(1, (SDA_C.flareT - f.t) / 3); }
/* stuck things ride on their enemy; false once it is dead or gone under */
function sdaRide(o) {
  const a = o.a; if (!a) return false;
  if (a.hp <= 0 || a.under || G.aliens.indexOf(a) < 0) { o.a = null; o.z = 0; return false; }
  const g = a.ang + o.off, r = a.r * 0.62; o.x = a.x + Math.cos(g) * r; o.y = a.y + Math.sin(g) * r; o.z = Math.min(60, a.r * 1.05 + 4) + (a.h || 0); return true;
}
function sdaFlares(dt) {
  for (let i = SDA.flares.length - 1; i >= 0; i--) {
    const f = SDA.flares[i]; f.t += dt;
    if (f.t >= SDA_C.flareT) { SDA.flares.splice(i, 1); continue; }
    if (sdaRide(f) && f.t < SDA_C.flareBurn) f.a.burn = Math.max(f.a.burn || 0, 0.4); // the burn lasts, but it never stacks
    if (Math.random() < dt * 14) { const q = part(f.x + rand(-2, 2), f.y + v25Lift(f.z + 8), rand(-35, 35), -rand(20, 70), rand(0.3, 0.6), rand(1.2, 2), '#ffd0a0', 0.95); q.kind = 5; }
    if (Math.random() < dt * 5) { const q = part(f.x, f.y + v25Lift(f.z + 12), rand(-6, 6), -rand(14, 30), 1.3, 4, 'rgba(210,150,140,.28)', 0.97, 14); q.kind = 3; }
    if ((f.tick -= dt) > 0) continue;
    f.tick = 0.25; queryAliens(f.x, f.y, SDA_C.flareR);
    for (let n = 0; n < nearN; n++) {
      const a = G.aliens[NEAR[n]]; if (a.hp <= 0 || a.colo || a.under || a.emerge > 0) continue;
      const d = Math.hypot(a.x - f.x, a.y - f.y); if (d > SDA_C.flareR) continue;
      a.sdaMark = G.t + SDA_C.mark;
      if (a !== f.a && d < SDA_C.touch + a.r && !a.d.fly) a.burn = Math.max(a.burn || 0, 0.6); // walking over it sets them alight for a moment
    }
  }
}
function sdaMarked(a) { return a.sdaMark > G.t; }

/* ---------- the Docket ---------- */
function sdaDocketShot(b, p) { // called for each pellet: the shove comes once, with the first
  if (SDA.kickT === G.t) return; SDA.kickT = G.t;
  p.vx -= Math.cos(p.ang) * 240; p.vy -= Math.sin(p.ang) * 240;
}

/* ---------- hooks ---------- */
gearOn('reset', () => { SDA.hold = SDA.go = SDA.sw = SDA.hat = null; SDA.flares.length = SDA.rings.length = 0; SDA.cw = SDA.mc = false; });
gearOn('melee', id => id === 'hatchet' && SDA.hat ? 'fists' : id); // empty hand while it is out
gearOn('speed', () => SDA.hold && SDA.hold.id === 'maul' && SDA.hold.t > 0.12 ? SDA_C.holdSpd : 1);
gearOn('tick', dt => {
  const p = G.player; if (!p) return;
  const H = SDA.hold, sw = SDA.sw;
  if (!H && SDA.mc) { SDA.mc = false; if (!G.menu.ready) mouse.consumed = false; } // a trigger held through the wind-up fires again after it
  if (sw) {
    sw.t += dt; if (sdaFree(p)) p.swing = Math.max(p.swing, 0.03);
    if (sw.hitAt && sw.t >= sw.hitAt) { sw.hitAt = 0; if (sdaFree(p)) sdaStrike(sw.full); }
    if (sw.t >= sw.dur) SDA.sw = null;
  }
  if (H) {
    if (!sdaFree(p) || meleeHand() !== H.id) SDA.hold = null;
    else if (keys.KeyV) {
      const k = H.id === 'maul' ? SDA_C.charge : SDA_C.aim, was = H.t; H.t += dt;
      if (was < k && H.t >= k) { AU.play(H.id === 'maul' ? 'chargeready' : 'tick', 0); if (H.id === 'maul') addLight(p.x, p.y, 90, '255,200,110', 0.15, 0.8); }
      if (H.t > 0.12) { p.swing = Math.max(p.swing, 0.03); if (mouse.down && !mouse.consumed) mouse.consumed = SDA.mc = true; } // both hands are busy
    } else {
      SDA.hold = null;
      if (H.id === 'maul') { const full = H.t >= SDA_C.charge; sdaSwing('maul', full, full ? 0.34 : 0.32); SDA.sw.hitAt = full ? SDA_C.slam : SDA_C.windup; p.swing = 0.1; }
      else if (H.t >= SDA_C.aim) sdaThrow(p);
      else if (H.wait) { SDA.go = { full: false }; sdaSwing('hatchet', false, 0.2); meleeAttack(); SDA.go = null; }
    }
  }
  const h = SDA.hat;
  if (h) {
    h.t += dt;
    if (h.st === 'stuck' && !sdaRide(h)) h.st = 'ground';
    if (h.t >= SDA_C.back) sdaHatBack(false);
    else if (h.st !== 'air' && h.t > 0.3 && !p.dead && p.dropT <= 0 && !p.mech && !p.car && d2(p.x, p.y, h.x, h.y) < (SDA_C.pick + (h.a ? h.a.r : 0)) ** 2) sdaHatBack(true);
  }
  sdaFlares(dt);
  for (let i = SDA.rings.length - 1; i >= 0; i--) if ((SDA.rings[i].t += dt) > 0.7) SDA.rings.splice(i, 1);
  const cw = !!(carrying() && curWeapon().def.both); if (cw && !SDA.cw) msg('The Docket needs both hands. Drop the load to fire', '#ffd23c'); SDA.cw = cw;
});
gearOn('flareLit', (v, x, y) => { for (const f of SDA.flares) { const d = Math.hypot(x - f.x, y - f.y); if (d < SDA_C.flareR) v = Math.max(v, sdaFlareI(f) * Math.min(1, (1 - d / SDA_C.flareR) * 2.5)); } return v; });
gearOn('lights', (L, E, vis) => {
  for (const f of SDA.flares) {
    if (!vis(f.x, f.y, SDA_C.flareR)) continue; const I = sdaFlareI(f) * (0.9 + 0.1 * Math.sin(G.t * 31 + f.t) * Math.sin(G.t * 17)), dk = 0.45 + 0.55 * (DN.dark || 0);
    L(f.x, f.y, SDA_C.flareR, '255,170,120', 0.6 * I * dk); L(f.x, f.y, 90, '255,200,160', 0.28 * I); E(f.x, f.y + v25Lift(f.z + 8), 15, '255,130,75', 0.6 * I);
  }
  for (const b of BULLETS) if (b.on && b.g === SDA_FLARE_G) { L(b.x, b.y, 150, '255,170,120', 0.7); E(b.x, b.y + v25Shot(b), 12, '255,170,120', 0.9); }
  const H = SDA.hold; if (H && H.id === 'maul') L(G.player.x, G.player.y, 60, '255,190,110', 0.4 * Math.min(1, H.t / SDA_C.charge));
});

/* ---------- drawing ---------- */
const SDA25 = { flat: 0, stuck: 32, maul: 48, up: 80, low: 96, flare: 112 }; // cells of sda-kit (tools/bake/p25/g-sidearms.js)
const sdaEase = k => 1 - (1 - k) * (1 - k);
/* where the weapon is in the swing: q = angle off the aim, r = reach, cell set, and how far through it is */
function sdaPose() {
  const H = SDA.hold, s = SDA.sw, o = sdaPose.o || (sdaPose.o = {});
  o.id = H ? H.id : s ? s.id : null; if (!o.id) return null;
  o.full = !!(s && !H && s.full); o.k = 0; o.up = 0;
  if (H) { const c = Math.min(1, H.t / (H.id === 'maul' ? SDA_C.charge : SDA_C.aim)); o.up = 0.4 + 0.6 * c; o.side = -G.player.swingSide; o.q = -o.side * (H.id === 'maul' ? 0.8 + 0.4 * c : 0.9 + 0.5 * c); o.hold = c; return o; }
  o.hold = 0; o.side = s.side; const w = s.id === 'maul' && !s.full ? SDA_C.windup * 0.6 : 0, k = clamp((s.t - w) / (s.dur - w) * 1.25, 0, 1); o.k = sdaEase(k);
  o.q = o.full ? 0 : o.side * (2.2 * o.k - 1.1); return o;
}
gearOn('swing25', (p, a, bob) => { // 07p-soldier25 sol25Melee: true = drawn
  const o = sdaPose(); if (!o || !pl25Ok('sda-kit')) return false;
  const maul = o.id === 'maul', z = 36 + bob; // baked with the hand 36 up (the struck-down maul 20)
  if (!maul && o.full) return o.k > 0.35; // the hatchet has left the hand
  const q = a + o.q; let cell, R = maul ? 15 : 17;
  if (maul) { // raised over the shoulder, a wide sweep, or down on the ground
    if (o.hold || o.full && o.k < 0.2) cell = SDA25.up + pl25Yaw(q, 16); else if (o.full) cell = SDA25.low + pl25Yaw(q, 16); else cell = SDA25.maul + pl25Yaw(q, 32);
    if (o.hold) R = 14;
  } else cell = SDA25.flat + pl25Yaw(q + (o.hold ? -o.side * 0.4 : 0), 32);
  const shiver = o.hold >= 1 && maul ? Math.sin(G.t * 70) * 0.5 : 0;
  if (o.hold >= 1) PL25.fl = 0.1 + 0.08 * Math.sin(G.t * 14);
  pl25Cell('sda-kit', cell, Math.cos(q) * R + shiver, Math.sin(q) * R, o.full && o.k >= 0.2 ? 0 : bob + (o.hold && maul ? 5 : 0)); PL25.fl = 0;
  if (o.hold) return true;
  const y0 = -(z + PL25.z) * V25.KZ, r0 = maul ? 46 : 33;
  if (o.full) { const g = ctx.globalAlpha; ctx.globalAlpha = g * (1 - o.k); ctx.strokeStyle = 'rgba(255,236,200,.8)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10 * V25.KY - (z + 34) * V25.KZ); ctx.quadraticCurveTo(Math.cos(a) * 46, Math.sin(a) * 46 * V25.KY - (z + 22) * V25.KZ, Math.cos(a) * 44, Math.sin(a) * 44 * V25.KY); ctx.stroke(); ctx.globalAlpha = g; return true; }
  const s0 = a - 1.1 * o.side; sdaArc(0, y0, r0, V25.KY, Math.min(s0, q), Math.max(s0, q), 1 - o.k, maul); return true;
});
/* the blur a swing leaves: a band that is thin where it began */
function sdaArc(x, y, r, ky, s0, s1, al, maul) {
  if (al <= 0.01) return; const g = ctx.globalAlpha;
  for (const [dr, w, c] of maul ? [[0, 7, '255,232,196'], [-9, 5, '255,214,160']] : [[0, 3, '232,246,255'], [-5, 2, '200,225,240']]) { ctx.globalAlpha = g * al * 0.55; ctx.strokeStyle = 'rgb(' + c + ')'; ctx.lineWidth = w; ctx.beginPath(); ctx.ellipse(x, y, r + dr, (r + dr) * ky, 0, s0, s1); ctx.stroke(); }
  ctx.globalAlpha = g;
}
/* top-down stand-ins, drawn at the grip with the head along +x */
function sdaMaulShape(g) {
  g.fillStyle = '#17191c'; g.fillRect(-9, -1.7, 32, 3.4); g.fillStyle = '#54432c'; g.fillRect(-8, -1.1, 14, 2.2); g.fillStyle = '#6b7178'; g.fillRect(8, -1, 12, 2);
  g.fillStyle = '#17191c'; g.fillRect(17, -8.6, 10.6, 17.2); g.fillStyle = '#636a72'; g.fillRect(18, -7.6, 8.6, 15.2); g.fillStyle = '#8f979e'; g.fillRect(18, -7.6, 2.2, 15.2); g.fillStyle = '#c79a2c'; g.fillRect(18, -4.8, 8.6, 2); g.fillRect(18, 2.8, 8.6, 2);
}
function sdaHatShape(g) {
  g.fillStyle = '#17191c'; g.fillRect(-8, -1.5, 19, 3); g.fillStyle = '#7a5230'; g.fillRect(-7, -0.9, 13, 1.8);
  g.fillStyle = '#17191c'; g.beginPath(); g.moveTo(6, -3); g.lineTo(12.6, -3); g.lineTo(15, 9.4); g.lineTo(3.6, 9.4); g.closePath(); g.fill();
  g.fillStyle = '#8c949b'; g.beginPath(); g.moveTo(7, -2); g.lineTo(11.8, -2); g.lineTo(13.6, 8.4); g.lineTo(5, 8.4); g.closePath(); g.fill(); g.fillStyle = '#e3eaee'; g.fillRect(4.6, 7, 9.4, 1.7);
}
gearOn('swingFlat', p => { // 09-render drawPlayer, in the soldier's frame: true = drawn
  const o = sdaPose(); if (!o) return false; const maul = o.id === 'maul';
  if (!maul && o.full && o.k > 0.35) return true;
  ctx.save(); if (p.poses && p.poses.melee) ctx.rotate(-p.poses.melee.r); // the shoulders are already turned (04n-melee)
  ctx.save(); ctx.rotate(o.q); const s = o.hold ? 0.8 + 0.2 * o.hold : o.full ? 1.25 - 0.25 * o.k : 1; ctx.translate(maul ? 11 : 13, 0); ctx.scale(s, s * (o.side > 0 || maul ? 1 : -1)); (maul ? sdaMaulShape : sdaHatShape)(ctx); ctx.restore();
  if (!o.hold && !o.full) { const s0 = -1.1 * o.side; sdaArc(0, 0, maul ? 38 : 28, 1, Math.min(s0, o.q), Math.max(s0, o.q), 1 - o.k, maul); }
  ctx.restore(); return true;
});
function sdaHatFly(b) { // it spins flat, 3 turns a second
  const q = (G.t * 20) % TAU;
  if (V25.on && pl25Ok('sda-kit')) { const gz = groundZ(b.x, b.y), z = pl25ShotAbs(b) - gz; ctx.translate(0, -v25Shot(b)); pl25Begin(b.x, b.y, z, gz); pl25Cell('sda-kit', SDA25.flat + pl25Yaw(q, 32), 0, 0, -36); pl25End(); return; }
  ctx.translate(b.x, b.y); ctx.rotate(q); ctx.scale(1.25, 1.25); sdaHatShape(ctx);
}
function sdaFlareFly(b) {
  const l = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / l, uy = b.vy / l; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,120,60,.5)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - ux * 26, b.y - uy * 26); ctx.stroke();
  ctx.strokeStyle = '#fff0dc'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - ux * 12, b.y - uy * 12); ctx.stroke(); ctx.drawImage(lightSprite('255,150,90'), b.x - 16, b.y - 16, 32, 32); ctx.globalCompositeOperation = 'source-over';
}
function sdaFlareDraw(f) {
  const I = sdaFlareI(f), fk = 0.85 + 0.15 * Math.sin(G.t * 40 + f.t * 7);
  if (V25.on) { if (!pl25Ok('sda-kit')) return; pl25Begin(f.x, f.y, f.z); pl25Cell('sda-kit', SDA25.flare + (f.a ? pl25Yaw(f.a.ang + f.off, 8) : (Math.abs(f.x * 3 | 0) & 7)), 0, 0, 0); if (PL25.shade) { pl25End(); return; } ctx.translate(0, -(f.z + 9) * V25.KZ); }
  else { ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.x % TAU); ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(-6, -1, 12, 5); ctx.fillStyle = '#1b1d20'; ctx.fillRect(-7, -2.6, 13, 5.2); ctx.fillStyle = '#c4472a'; ctx.fillRect(-6, -1.7, 8, 3.4); ctx.fillStyle = '#d8dde0'; ctx.fillRect(2, -1.7, 2, 3.4); ctx.translate(6, 0); }
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = I * fk * 0.7; ctx.drawImage(lightSprite('255,110,50'), -16, -16, 32, 32); ctx.drawImage(lightSprite('255,235,210'), -5, -5, 10, 10); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.restore();
}
function sdaHatDraw(h) {
  if (V25.on) { if (!pl25Ok('sda-kit')) return; pl25Begin(h.x, h.y, h.a ? h.z - 3 : 0); pl25Cell('sda-kit', SDA25.stuck + pl25Yaw(h.a ? h.a.ang + h.off + Math.PI : h.ang, 16), 0, 0, 0); pl25End(); return; }
  ctx.save(); ctx.translate(h.x, h.y); ctx.rotate((h.a ? h.a.ang + h.off : h.ang) + Math.PI); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(3, 3, 13, 5, 0, 0, TAU); ctx.fill(); ctx.scale(1.25, 1.25); sdaHatShape(ctx); ctx.restore();
}
function sdaRing(r) { // the shock running out over the ground, and the cracks it leaves
  const k = r.t / 0.7, e = sdaEase(Math.min(1, k * 1.7)), kc = 1 - k; ctx.save(); ctx.translate(r.x, r.y);
  ctx.globalAlpha = kc * 0.8; ctx.strokeStyle = 'rgba(14,10,8,.9)'; ctx.lineWidth = 2.4; ctx.beginPath();
  for (let i = 0; i < 9; i++) { const a = r.rot + i * 0.7, l = Math.min(e * r.r * 0.75, 26 + (i * 37 % 31)); ctx.moveTo(Math.cos(a) * 6, Math.sin(a) * 6); ctx.lineTo(Math.cos(a + 0.2) * l * 0.55, Math.sin(a + 0.2) * l * 0.55); ctx.lineTo(Math.cos(a) * l, Math.sin(a) * l); } ctx.stroke();
  ctx.globalAlpha = Math.max(0, 1 - k * 1.7); ctx.strokeStyle = 'rgba(255,226,180,.75)'; ctx.lineWidth = 4 * (1 - e) + 1; ctx.beginPath(); ctx.arc(0, 0, r.r * e, 0, TAU); ctx.stroke(); ctx.restore();
}
gearOn('ground', vis => {
  for (const r of SDA.rings) if (vis(r.x, r.y, r.r)) sdaRing(r);
  for (const f of SDA.flares) if (!f.a && vis(f.x, f.y, 40)) v25Put(sdaFlareDraw, f);
  const h = SDA.hat; if (h && h.st === 'ground' && vis(h.x, h.y, 40)) v25Put(sdaHatDraw, h);
});
gearOn('air', vis => { // what sticks out of an enemy goes over it
  for (const f of SDA.flares) if (f.a && vis(f.x, f.y, 60)) sdaFlareDraw(f);
  const h = SDA.hat; if (h && h.st === 'stuck' && vis(h.x, h.y, 60)) sdaHatDraw(h);
});
if (typeof pl25Shadows === 'function') pl25Shadows('sdaFlareDraw', 'sdaHatDraw');
/* screen space: enemies a flare has marked, the hatchet on the ground, the charge round the crosshair */
gearOn('screen', p => {
  for (const a of G.aliens) {
    if (!sdaMarked(a) || a.hp <= 0 || a.under) continue;
    const x = w2sx(a.x), y = w2sy(a.y, groundZ(a.x, a.y)) - (a.r * 1.5 + (a.h || 0)) * SCALE - 8; if (x < 0 || y < 0 || x > VW || y > VH) continue;
    ctx.globalAlpha = 0.9 * Math.min(1, a.sdaMark - G.t); ctx.beginPath(); ctx.moveTo(x - 5, y - 6); ctx.lineTo(x + 5, y - 6); ctx.lineTo(x, y); ctx.closePath(); ctx.strokeStyle = 'rgba(12,8,6,.85)'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = '#ff9a5a'; ctx.fill();
  }
  ctx.globalAlpha = 1; const h = SDA.hat;
  if (h && h.st === 'ground' && !p.dead) {
    const x = clamp(w2sx(h.x), 26, VW - 26), y = clamp(w2sy(h.y, groundZ(h.x, h.y)) - 34 * SCALE - 6 - Math.sin(G.t * 5) * 3, 90, VH - 60), k = 1 - h.t / SDA_C.back;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,12,18,.85)'; ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = '#ffd23c'; ctx.beginPath(); ctx.arc(x, y, 9, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke(); // how long until the spare
    ctx.fillStyle = '#ffd23c'; ctx.beginPath(); ctx.moveTo(x - 4, y - 2.5); ctx.lineTo(x + 4, y - 2.5); ctx.lineTo(x, y + 4); ctx.closePath(); ctx.fill();
  }
  const H = SDA.hold; if (!H || H.t < 0.12) return;
  const c = Math.min(1, H.t / (H.id === 'maul' ? SDA_C.charge : SDA_C.aim)), x = mouse.sx, y = mouse.sy, r = 22; ctx.lineCap = 'round';
  ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(8,12,18,.7)'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); ctx.lineWidth = 3.5; ctx.strokeStyle = c >= 1 ? '#fff4d0' : '#ffb03c'; ctx.beginPath(); ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * c); ctx.stroke(); ctx.lineCap = 'butt';
  if (c >= 1) { const t = H.id === 'maul' ? 'RELEASE' : 'THROW'; ctx.font = '800 14px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,12,18,.85)'; ctx.strokeText(t, x, y + r + 13); ctx.fillStyle = '#ffe9b0'; ctx.fillText(t, x, y + r + 13); ctx.textBaseline = 'alphabetic'; }
});
GEAR.sets.push('g-sidearms');
GEAR.sheets.push(() => ['maul', 'hatchet'].includes(meleeId()) || sidearmId() === 'flarepistol' ? ['sda-kit!'] : []);
