'use strict';
/* Gear pack: throwables (rules and drawing). See docs/gear-kit.md. Menus: js/13-throwables.js. 2.5D atlas thw-kit: tools/bake/p25/g-throwables.js.
   sinkhole  pulls enemies in for THW.sink.t s, then collapses (THW.sinks)
   thermite  the Limpet: clamps onto the first heavy, bug hole or ground it touches and burns there, ignoring armour (THW.burns)
   choir     the Choirboy: a noisy lure on legs that enemies walk to and bite; pops with a stun (THW.lures)
   knives    the Pinions: thrown straight as a bullet with b.g = THW_KNIFE; lie where they fall until picked up (THW.stuck)
   All four are G.nades until they go off, except the knives, which never are. n.k picks the art through THROWABLES[k].draw (09-render). */
const THW = {
  sink: { r: 170, t: 2, pull: 260, heavy: 0.14, me: 30, br: 85, dmg: 170 },
  limp: { t: 4, dps: 200, area: 60, r: 30, hole: 1.4 },
  choir: { t: 7, hp: 400, r: 430, max: 14, sr: 120, stun: 2.5, heavy: 1.2 },
  knife: { dmg: 60, speed: 640, range: 440, pen: 2, sneak: 2, cd: 0.26, max: 24, reach: 18 }, // sneak x the 1.5 of any ambush = triple
  sinks: [], burns: [], lures: [], stuck: [], nextT: 0, flat: {},
};
Object.assign(THROWABLES, {
  sinkhole: { name: 'GX-4 Sinkhole', short: 'SINKHOLE', extra: -2, seal: true, col: '#4b4a86', desc: 'Pulls enemies in for 2 s, then collapses', fuse: 1.1, blast: thwSink, draw: thwDraw },
  thermite: { name: 'TB-2 Limpet', short: 'LIMPET', extra: -1, seal: true, col: '#a3482a', desc: 'Sticks to a heavy or a hole · burns 4 s through armour', fuse: 9, blast: thwLimpet, step: thwLimpetStep, draw: thwDraw },
  choir: { name: 'DL-7 Choirboy', short: 'CHOIRBOY', extra: -1, seal: false, col: '#2f7a70', desc: 'Noisy lure for 7 s, then a small stun', fuse: 1.1, blast: thwChoir, draw: thwDraw },
  knives: { name: 'TK-8 Pinions', short: 'PINIONS', extra: 4, seal: false, col: '#aab4be', desc: 'Silent throwing knives · pick them up again', throw: thwKnife },
});
Object.assign(UNLOCK_COST, { sinkhole: { c: 30, r: 2 }, thermite: { c: 28, r: 1 }, choir: { c: 24, r: 1 }, knives: { c: 20, r: 0 } });
GEAR.sets.push('g-throwables');
GEAR.sheets.push(() => THROWABLES[nadeId()].draw === thwDraw || nadeId() === 'knives' ? ['thw-kit'] : []);
gearOn('reset', () => { THW.sinks.length = THW.burns.length = THW.lures.length = THW.stuck.length = 0; THW.nextT = 0; });

/* ---------- Sinkhole ---------- */
const thwBoss = a => !!(a.colo || a.big || a.alpha || a.type === 'titan');
function thwSink(n, wide) {
  const s = { x: n.x, y: n.y, t: 0, max: THW.sink.t, r: THW.sink.r * wide, br: THW.sink.br * wide, a: n.a25 || 0, hole: !!n.hole };
  THW.sinks.push(s); AU.play('riftopen', 0, s.x, s.y); AU.play('orbcharge', 0, s.x, s.y); addLight(s.x, s.y, 220, '170,140,255', 0.3, 1.2); recordNoise(200, s);
}
function thwSinkStep(s, dt) {
  s.t += dt; const S = THW.sink, k = Math.min(1, s.t / 0.25), L = [];
  queryAliens(s.x, s.y, s.r + ALIEN_REACH);
  for (let i = 0; i < nearN; i++) L.push(G.aliens[NEAR[i]]); // pushOut may query
  for (const a of L) {
    if (a.hp <= 0 || a.under || a.emerge > 0 || a.dropIn > 0 || a.rangeDummy || thwBoss(a)) continue;
    const dx = s.x - a.x, dy = s.y - a.y, d = Math.hypot(dx, dy); if (d > s.r || d < 4) continue;
    const v = S.pull * k * (0.65 + 0.35 * (1 - d / s.r)) * (arsBig(a) ? S.heavy : 1), m = Math.min(d - 3, v * dt);
    a.x += dx / d * m; a.y += dy / d * m; if (!a.air && !a.d.fly) pushOut(a, a.r);
    if (!arsBig(a)) { a.state = 0; a.atkT = Math.max(a.atkT, 0.25); a.bite = 0; } // off its feet: no leaps, no bites
  }
  const p = G.player, d = Math.hypot(s.x - p.x, s.y - p.y); // it tugs at you too
  if (!p.dead && !p.mech && !p.car && !p.emp && p.dropT <= 0 && !(p.jumpT > 0) && !(p.ragT > 0) && d < s.r && d > 8) { p.x += (s.x - p.x) / d * S.me * k * dt; p.y += (s.y - p.y) / d * S.me * k * dt; pushOut(p, p.r, 380); }
  G.shake = Math.max(G.shake, 2.2 * clamp(1.2 - d / 420, 0, 1) * s.t / s.max);
}
function thwCollapse(s) {
  const was = G.blastSrc; G.blastSrc = 'your Sinkhole'; fx2Kind('b'); explode(s.x, s.y, s.br, THW.sink.dmg, true); G.blastSrc = was; G.booms.push({ x: s.x, y: s.y, r: s.br * 1.15, t: 0, max: 0.45, color: '180,150,255', stun: 1 });
  AU.play('cpop', 0, s.x, s.y); addLight(s.x, s.y, 300, '180,150,255', 0.3, 1.8);
  for (let i = 0; i < 18; i++) { const a = Math.random() * TAU, q = part(s.x, s.y, Math.cos(a) * rand(120, 380), Math.sin(a) * rand(120, 380), rand(0.3, 0.6), rand(2, 3.5), '#c9b4ff', 0.92); q.kind = 5; }
}

/* ---------- Limpet ---------- */
function thwGrab(n, reach, air) { // the nearest heavy the thrown Limpet touches
  let best = null, bd = 1e9; queryAliens(n.x, n.y, reach + ALIEN_REACH);
  for (let i = 0; i < nearN; i++) { const a = G.aliens[NEAR[i]]; if (a.hp <= 0 || a.under || a.emerge > 0 || !(a.colo || arsBig(a))) continue; const d = Math.hypot(a.x - n.x, a.y - n.y) - a.r; if (d < reach && d < bd && (!air || nadeTouch(n, a))) { bd = d; best = a; } }
  return best;
}
function thwLimpetStep(n) {
  if (n.fuse <= 0 || n.t < 0.06) return;
  const hit = n.hole ? null : thwGrab(n, n.landed ? 34 : 7, !n.landed); // on the ground its claws still reach for a heavy close by
  if (hit) { n.hitA = hit; n.fuse = 0; } else if (n.landed && (n.az == null || n.gr || n.h < 1)) n.fuse = 0;
}
function thwLimpet(n, wide) {
  const b = { x: n.x, y: n.y, t: 0, max: THW.limp.t, a: null, off: 0, d: 0, z: 0, hole: n.hole || null, r: THW.limp.r * wide, tick: 0, st: 0, yaw: Math.random() * TAU }; n.hole = null; // the hole is burned shut, not blown
  if (n.hitA) { const a = n.hitA, l = Math.hypot(n.x - a.x, n.y - a.y); b.a = a; b.off = angDiff(a.ang, Math.atan2(n.y - a.y, n.x - a.x)); b.d = Math.min(l, a.r * 0.6); a.aggro = true; }
  THW.burns.push(b); thwLimpetPos(b); AU.play('tubedrop', 0, b.x, b.y); AU.play('flameon', 0, b.x, b.y); recordNoise(160, b);
}
function thwLimpetPos(b) { const a = b.a; if (!a) return; const q = a.ang + b.off; b.x = a.x + Math.cos(q) * b.d; b.y = a.y + Math.sin(q) * b.d; b.z = (a.z || 0) + Math.min(64, a.r * 0.95) + (a.d.fly ? a.h || 0 : 0); }
function thwLimpetWork(b, dt) { // one frame of burning
  const L = THW.limp;
  if (b.a) { const a = b.a, h = a.hp; damageAlien(a, L.dps * dt, 0, 0, true); if (a.hp <= 0 && h > 0) { G.hitMark.t = 0.18; G.hitMark.kill = true; G.hitMark.kind = 'hit'; } return; }
  if (b.hole) { if (!b.hole.h.dead && b.t > L.hole) { killHole(b.hole.n, b.hole.h); b.hole = null; } return; }
  b.tick -= dt; if (b.tick > 0) return; b.tick = 0.25; // lying on the ground: a small hot patch, and it eats through whatever is built there
  const T = []; queryAliens(b.x, b.y, b.r + ALIEN_REACH); for (let i = 0; i < nearN; i++) { const a = G.aliens[NEAR[i]]; if (a.hp > 0 && !a.under && !a.d.fly && !(a.emerge > 0) && d2(a.x, a.y, b.x, b.y) < (b.r + a.r * 0.5) ** 2) T.push(a); }
  for (const a of T) damageAlien(a, (arsBig(a) || a.colo ? L.dps : L.area) * 0.25, 0, 0, true);
  const w = G.world, dmg = L.dps * 0.25, r = 26;
  if (w.clutch) damageEggs(b.x, b.y, r, dmg); if (w.gates) blastGates(b.x, b.y, r, dmg); if (w.pois) poiBlast(b.x, b.y, r, dmg); if (w.outposts) outBlast(b.x, b.y, r, dmg); if (w.roost) roostBlast(b.x, b.y, r, dmg);
  if (w.tower && !w.tower.dead && d2(b.x, b.y, w.tower.x, w.tower.y) < (r + w.tower.r) ** 2) damageTower(dmg);
}
function thwLimpetStepOn(b, dt) {
  b.t += dt;
  if (b.a && (b.a.hp <= 0 || b.a.under)) { b.a = null; b.z = 0; b.d = 0; AU.play('tubedrop', 0, b.x, b.y); } // whatever it sat on is gone: it drops and burns on
  thwLimpetPos(b); thwLimpetWork(b, dt); if (b.a && b.a.hp <= 0) return;
  const p = G.player; if (!p.dead && !p.mech && !p.car && p.dropT <= 0 && !(p.jumpT > 0) && d2(p.x, p.y, b.x, b.y) < (22 + p.r) ** 2) { G.stat.fire = Math.max(G.stat.fire || 0, 0.4); hurtPlayer(22 * dt, true, null, null, 'your own Limpet'); }
  AU.loop('fire', 0.5, b.x, b.y);
  b.st -= dt; if (b.st > 0 || d2(b.x, b.y, G.cam.x, G.cam.y) > 900 * 900) return; b.st = 0.05;
  const y = b.y + v25Lift(b.z + 5), a = Math.random() * TAU, v = rand(90, 260);
  let q = part(b.x, y, Math.cos(a) * v, Math.sin(a) * v * 0.6 - 60, rand(0.18, 0.4), rand(1.6, 2.6), Math.random() < 0.6 ? '#ffd27a' : '#ff8a2a', 0.9); q.kind = 5;
  if (Math.random() < 0.35) { q = part(b.x + rand(-3, 3), y - 3, rand(-14, 14), rand(-50, -26), rand(0.8, 1.4), rand(4, 6), 'rgba(170,150,140,.34)', 0.97, 11); q.kind = 3; }
  if (Math.random() < 0.5) { q = part(b.x, y, rand(-24, 24), rand(-90, -40), rand(0.7, 1.2), rand(1, 1.6), '#ffb050', 0.97); q.kind = 7; }
}

/* ---------- Choirboy ---------- */
function thwChoir(n, wide) {
  const q = { x: n.x, y: n.y, r: 11, life: THW.choir.t, max: THW.choir.t, hp: THW.choir.hp, sr: THW.choir.sr * wide, tick: 0, n: 0, hit: 0, ph: 0, a: Math.random() * TAU, bite(a) { q.hp -= a.d.dmg; q.hit = 0.16; AU.play('metalhit', 0, q.x, q.y); sparkHit(q.x, q.y, q.x - a.x, q.y - a.y, 2, 'a'); if (q.hp <= 0) q.life = Math.min(q.life, 0); } };
  if (n.az == null) pushOut(q, q.r); THW.lures.push(q); AU.play('chargeready', 0, q.x, q.y);
}
function thwChoirStep(q, dt) {
  q.life -= dt; q.hit = Math.max(0, q.hit - dt); q.tick -= dt; q.ph += dt; if (q.life <= 0) return;
  if (q.tick <= 0) { q.tick = 0.5; q.n++; gearLureArea(q, THW.choir.r, THW.choir.max); recordNoise(THW.choir.r, q); AU.play(q.n % 4 === 0 ? 'cshup' : 'chime', 0, q.x, q.y); } // the noise is made there: it tells nobody where you are
}
function thwChoirPop(q) {
  q.gone = true; const C = THW.choir; stunArea(q.x, q.y, q.sr, C.stun, C.heavy, 0);
  G.booms.push({ x: q.x, y: q.y, r: q.sr, t: 0, max: 0.5, color: '120,235,220', stun: 1 }); addLight(q.x, q.y, q.sr * 1.7, '150,240,225', 0.25, 1.5); AU.play('stun', 0, q.x, q.y); AU.play('fracture', 0, q.x, q.y);
  for (let i = 0; i < 12; i++) { const a = Math.random() * TAU, s = rand(60, 170), b = part(q.x, q.y, Math.cos(a) * s, Math.sin(a) * s, rand(0.8, 1.3), rand(1.6, 2.8), i % 3 ? '#2f7a70' : '#d0a040', 0.97); b.kind = 1; b.h = 8; b.vh = rand(120, 300); }
}

/* ---------- Pinions ---------- */
const THW_KNIFE = {
  dark: true, // not a tracer: no streak (08h), no glow (08-fx)
  end(b, a) {
    const S = THW.knife;
    if (a) {
      const un = !a.aggro && !a.tut, k0 = G.tdQuiet, dmg = S.dmg * s25Dmg(b, a) * (un ? S.sneak : 1);
      if (un) G.tdQuiet = true; const kind = damageAlien(a, dmg, b.vx * 0.5, b.vy * 0.5, false, S.pen); G.tdQuiet = k0; // a kill from hiding makes no death shriek
      G.hits++; G.hitMark.t = 0.18; G.hitMark.kill = a.hp <= 0; G.hitMark.kind = kind; AU.play('slash', 0, a.x, a.y);
      const l = Math.hypot(b.vx, b.vy) || 1; thwDrop(b.x - b.vx / l * 10, b.y - b.vy / l * 10, Math.atan2(b.vy, b.vx));
    } else { const l = Math.hypot(b.vx, b.vy) || 1, o = b.wall ? 9 : 0; thwDrop(b.x - b.vx / l * o, b.y - b.vy / l * o, Math.atan2(b.vy, b.vx)); if (!b.wall) AU.play('step', 0, b.x, b.y); }
    return true;
  },
  draw(b) {
    const a = Math.atan2(b.vy, b.vx);
    if (thwOk()) { ctx.translate(0, -v25Shot(b)); pl25Begin(b.x, b.y, -2.6, pl25ShotAbs(b)); PL25.nh = false; PL25.ga = 0; thwCell('knives', a, 0.95); pl25End(); return; }
    ctx.translate(b.x, b.y); if (V25.on) ctx.scale(1, 1 / V25.KY); ctx.rotate(V25.on ? Math.atan2(b.vy * V25.KY, b.vx) : a);
    ctx.fillStyle = 'rgba(225,235,245,.16)'; ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-6, -1.6); ctx.lineTo(-6, 1.6); ctx.fill(); thwPaint('knives', 0, 0, 0, 0.95);
  },
};
function thwDrop(x, y, ang) {
  const w = G.world, q = { x: clamp(x, 20, w.W - 20), y: clamp(y, 20, w.H - 20), ang, r: 5, t: 0 }; pushOut(q, 5); THW.stuck.push(q); if (THW.stuck.length > THW.knife.max) THW.stuck.shift();
}
function thwKnife(p) {
  if (G.t < THW.nextT && THW.nextT - G.t < 1) return true;
  if (p.mech || p.car || p.emp) return true;
  const S = THW.knife, m = aimPoint(S.range), a = Math.atan2(m.y - p.y, m.x - p.x), far = S.range * gearMul('throw', p), b = fireBullet(p.x + Math.cos(a) * 20, p.y + Math.sin(a) * 20, a, S.speed, S.dmg, 0, far / S.speed, null, '#dfe8ee');
  if (!b) return true;
  b.g = THW_KNIFE; b.pen = S.pen; b.pb = 16; b.loud = false; p.nades--; G.shots++; THW.nextT = G.t + S.cd; AU.play('throw'); return true;
}

/* ---------- every frame ---------- */
gearOn('tick', dt => {
  for (let i = THW.sinks.length - 1; i >= 0; i--) { const s = THW.sinks[i]; thwSinkStep(s, dt); if (s.t >= s.max) { THW.sinks.splice(i, 1); thwCollapse(s); } }
  for (let i = THW.burns.length - 1; i >= 0; i--) { const b = THW.burns[i]; thwLimpetStepOn(b, dt); if (b.t >= b.max) { THW.burns.splice(i, 1); if (!b.a) decal(b.x, b.y, 20, '', 2); AU.play('flameoff', 0, b.x, b.y); } }
  for (let i = THW.lures.length - 1; i >= 0; i--) { const q = THW.lures[i]; thwChoirStep(q, dt); if (q.life <= 0) { THW.lures.splice(i, 1); thwChoirPop(q); } }
  const p = G.player;
  for (let i = THW.stuck.length - 1; i >= 0; i--) { const q = THW.stuck[i]; q.t += dt;
    if (q.t > 0.25 && !p.dead && p.dropT <= 0 && !p.mech && !p.car && p.nades < maxNades() && nadeId() === 'knives' && d2(p.x, p.y, q.x, q.y) < (p.r + THW.knife.reach) ** 2) { THW.stuck.splice(i, 1); p.nades++; AU.play('equip'); } }
});

/* ===================== drawing ===================== */
{ let once = false; gearOn('reset', () => { if (!once && V25.on) { once = true; pl25Shadows('thwNade25', 'thwSink25', 'thwLimpet25', 'thwChoir25', 'thwStuck25'); } }); } // 07p loads later than this file
function thwOk() { return V25.on && P25.on && PL25.ready && paintOn() && pl25Ok('thw-kit'); }
function thwCell(id, ang, k, dz, dx, dy) { const c = PL25.meta['thw-kit'].at[id]; pl25Cell('thw-kit', c[0] + pl25Yaw(ang, c[1]), dx, dy, dz, null, k); }
const thwUp = (x, y, z) => y + v25Lift(groundZ(x, y) + (z || 0)); // a point z up, for things drawn in the ground's frame

/* thrown bodies (THROWABLES[k].draw, from the grenade loop in 09-render) */
function thwDraw(n) {
  if (thwOk()) { V25Q.add(v25Key(n.y, n.h || 0), thwNade25, n); return true; }
  const h = n.h || 0, y = thwUp(n.x, n.y, 0); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(n.x + h * 0.1, y + h * 0.1, 6, 4.5, 0, 0, TAU); ctx.fill();
  if (h > 0.5 || n.a25 === undefined) n.a25 = n.t * 11 + n.sx; thwPaint(n.k, n.x, V25.on ? thwUp(n.x, n.y, h + 4) : n.y - h, n.a25, 1 + h / 160); return true;
}
function thwNade25(n) {
  if (n.h > 0.5 || n.a25 === undefined) n.a25 = n.t * 13 + n.sx; pl25Begin(n.x, n.y, n.h || 0);
  if (n.k !== 'thermite' && n.fuse < 0.5 && Math.sin(G.t * 40) > 0) PL25.fl = 0.6; thwCell(n.k, n.a25, 1.3); pl25End();
}

gearOn('ground', vis => {
  const ok = thwOk();
  for (const s of THW.sinks) if (vis(s.x, s.y, s.r)) { thwWell(s); if (ok) V25Q.add(v25Key(s.y, 14), thwSink25, s); else thwPaint('sinkOpen', s.x, V25.on ? thwUp(s.x, s.y, 14) : s.y, s.t * 3 + s.a, 1.25 + 0.06 * Math.sin(s.t * 30)); }
  for (const b of THW.burns) if (vis(b.x, b.y, 80)) { if (!b.a) thwScorch(b); if (ok) V25Q.add(v25Key(b.a ? b.a.y + b.a.r * 0.8 + 1 : b.y, b.z), thwLimpet25, b); }
  for (const q of THW.lures) if (vis(q.x, q.y, 200)) { thwSong(q); if (ok) V25Q.add(v25Key(q.y, 0), thwChoir25, q); else { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(q.x + 4, thwUp(q.x, q.y) + 4, 13, 9, 0, 0, TAU); ctx.fill(); thwPaint('choirUp', q.x + thwJig(q), V25.on ? thwUp(q.x, q.y, 9) : q.y, q.a, 1.25 * thwRise(q)); thwChoirBar(q, V25.on ? 32 : 24); } }
  for (const q of THW.stuck) if (vis(q.x, q.y, 20)) { thwGlint(q); if (ok) V25Q.add(v25Key(q.y, 0), thwStuck25, q); else thwPaint('knifeStuck', q.x, thwUp(q.x, q.y), q.ang, 1); }
});
gearOn('air', vis => {
  for (const s of THW.sinks) if (vis(s.x, s.y, s.r)) thwDebris(s);
  for (const b of THW.burns) if (vis(b.x, b.y, 80)) { if (!thwOk()) thwPaint('limpetOn', b.x, V25.on ? thwUp(b.x, b.y, b.z) : b.y, b.yaw, 1.15); thwFlare(b); }
});
function thwSink25(s) {
  const k = Math.min(1, s.t / 0.2), j = s.t / s.max; pl25Begin(s.x, s.y, 10 * k + 2 * Math.sin(s.t * 9)); PL25.ga = 1; if (j > 0.8 && Math.sin(G.t * 50) > 0) PL25.fl = 0.6;
  thwCell('sinkOpen', s.t * (3 + j * 9) + s.a, 1.45 - 0.35 * j); pl25End();
}
function thwLimpet25(b) { pl25Begin(b.x, b.y, b.z); PL25.ga = 0.8 + 0.2 * Math.sin(G.t * 31 + b.yaw); thwCell('limpetOn', b.yaw, b.a ? 1.35 : 1.25); pl25End(); }
const thwRise = q => Math.min(1, 0.4 + q.ph * 4), thwJig = q => q.hit > 0 ? Math.sin(G.t * 90) * 2 : 0;
function thwChoir25(q) { const b = Math.abs(Math.sin(q.ph * TAU)) * 1.6; pl25Begin(q.x + thwJig(q), q.y, 0); PL25.ga = 0.7 + 0.3 * Math.sin(q.ph * TAU * 2); if (q.hit > 0) PL25.fl = q.hit * 3; thwCell('choirUp', q.a, 1.35 * thwRise(q) * (1 + b * 0.012)); pl25End(); if (!PL25.shade) thwChoirBar(q, 38); }
function thwStuck25(q) { pl25Begin(q.x, q.y, 0); thwCell('knifeStuck', q.ang - Math.PI / 4, 1.15); pl25End(); }
function thwChoirBar(q, z) { const w = 26, x = q.x - w / 2, y = V25.on ? thwUp(q.x, q.y, z) : q.y - z; ctx.fillStyle = 'rgba(8,12,16,.75)'; ctx.fillRect(x - 1, y - 1, w + 2, 5); ctx.fillStyle = '#7ff0dc'; ctx.fillRect(x, y, w * clamp(q.hp / THW.choir.hp, 0, 1), 1.6); ctx.fillStyle = '#ffd27a'; ctx.fillRect(x, y + 2.1, w * clamp(q.life / q.max, 0, 1), 1); }

/* the Sinkhole's well on the ground: a dark pit with light bent round it, arms winding inward, and the edge of the collapse in red */
function thwWell(s) {
  const y = thwUp(s.x, s.y), k = Math.min(1, s.t / 0.25), j = s.t / s.max, R = s.r * k, go = ctx.globalCompositeOperation;
  let g = ctx.createRadialGradient(s.x, y, 0, s.x, y, R); g.addColorStop(0, 'rgba(4,2,12,.94)'); g.addColorStop(0.16, 'rgba(10,5,26,.86)'); g.addColorStop(0.45, 'rgba(24,14,52,.42)'); g.addColorStop(1, 'rgba(24,14,52,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, y, R, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) { // arms: each a short arc sliding inward as it turns
    const f = ((i / 9 + s.t * 0.9) % 1), r = R * (1 - f) * 0.96 + 8, a0 = i * 2.4 + s.t * (2 + 5 * f), al = Math.sin(f * Math.PI) * (0.3 + 0.3 * j);
    ctx.strokeStyle = 'rgba(' + (i % 3 ? '150,120,255' : '215,190,255') + ',' + al + ')'; ctx.lineWidth = 1 + 3 * f; ctx.beginPath(); ctx.arc(s.x, y, r, a0, a0 + 1.1 - f * 0.3); ctx.stroke();
  }
  const rr = 26 - 8 * j; g = ctx.createRadialGradient(s.x, y, rr * 0.5, s.x, y, rr * 1.7); g.addColorStop(0, 'rgba(190,160,255,0)'); g.addColorStop(0.35, 'rgba(225,205,255,' + (0.3 + 0.45 * j) * k + ')'); g.addColorStop(1, 'rgba(110,70,230,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x, y, rr * 1.7, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = go; ctx.lineCap = 'butt';
  ctx.strokeStyle = 'rgba(255,90,60,' + (0.25 + 0.35 * j + 0.15 * Math.sin(G.t * 14)) + ')'; ctx.lineWidth = 1.5; ctx.setLineDash([7, 6]); ctx.beginPath(); ctx.arc(s.x, y, s.br, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
}
function thwDebris(s) { // stones and dust winding up into it
  const col = G.world.pal.pebble || '#463428', n = fxOn() ? 34 : 16;
  for (let i = 0; i < n; i++) {
    const f = (i * 0.618 + s.t * (0.55 + (i % 5) * 0.09)) % 1; if (s.t < f * 0.5) continue;
    const r = s.r * 0.95 * Math.pow(1 - f, 1.3) + 3, a = i * 2.399 + f * 3.4 + s.t * 1.2, z = 2 + 16 * f * f, x = s.x + Math.cos(a) * r, y0 = s.y + Math.sin(a) * r, y = V25.on ? thwUp(x, y0, z) : y0 - z * 0.4, q = 1.1 + (i % 4) * 0.55;
    if (i % 3) { ctx.fillStyle = i % 2 ? col : i % 4 ? '#17131c' : '#8d829c'; ctx.globalAlpha = Math.min(1, f * 5) * 0.9; ctx.beginPath(); ctx.ellipse(x, y, q, q * 0.7, a, 0, TAU); ctx.fill(); }
    else { ctx.globalAlpha = Math.min(1, f * 4) * 0.55; ctx.strokeStyle = 'rgba(200,180,255,.9)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * (6 + 12 * f) + Math.sin(a) * 6, y + Math.sin(a) * (6 + 12 * f) - Math.cos(a) * 6); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
}
function thwScorch(b) { const y = thwUp(b.x, b.y), k = Math.min(1, b.t / 1.2) * Math.min(1, (b.max - b.t) / 0.6 + 0.4), g = ctx.createRadialGradient(b.x, y, 3, b.x, y, 30); g.addColorStop(0, 'rgba(255,150,50,' + 0.75 * k + ')'); g.addColorStop(0.35, 'rgba(120,30,8,' + 0.7 * k + ')'); g.addColorStop(1, 'rgba(12,8,6,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, y, 30, 0, TAU); ctx.fill(); }
function thwFlare(b) { // the white-hot jet out of its top
  const y = V25.on ? thwUp(b.x, b.y, b.z + 7) : b.y, go = ctx.globalCompositeOperation, f = 0.8 + 0.2 * Math.sin(G.t * 47) * Math.sin(G.t * 31), k = Math.min(1, (b.max - b.t) / 0.4); ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.5 * k; let r = 30 * f; ctx.drawImage(lightSprite('255,140,50'), b.x - r, y - r, r * 2, r * 2); ctx.globalAlpha = k; r = 6.5 * f; ctx.drawImage(lightSprite('255,240,205'), b.x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = go;
}
function thwSong(q) { // rings of sound running out over the ground
  const y = thwUp(q.x, q.y); for (let i = 0; i < 3; i++) { const f = (q.ph * 0.9 + i / 3) % 1; if (q.ph < f * 1.1) continue; ctx.strokeStyle = 'rgba(' + (i % 2 ? '255,214,130' : '130,240,222') + ',' + 0.42 * (1 - f) * (1 - f) + ')'; ctx.lineWidth = 3.2 - 2 * f; for (let k = 0; k < 3; k++) { const a = q.a + k * TAU / 3; ctx.beginPath(); ctx.arc(q.x, y, 14 + f * 130, a - 0.62, a + 0.62); ctx.stroke(); } }
}
function thwGlint(q) { const p = G.player, near = d2(p.x, p.y, q.x, q.y) < 220 * 220, y = thwUp(q.x, q.y); ctx.strokeStyle = 'rgba(190,230,255,' + (near ? 0.45 + 0.25 * Math.sin(G.t * 5 + q.x) : 0.18) + ')'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(q.x, y, 10, 0, TAU); ctx.stroke(); }

gearOn('lights', (L, E, vis) => {
  for (const s of THW.sinks) if (vis(s.x, s.y, 200)) { const j = s.t / s.max; L(s.x, s.y, 150 + 40 * Math.sin(s.t * 20), '150,120,255', 0.55 + 0.4 * j); E(s.x, thwUp(s.x, s.y, 16), 13 + 16 * j * j, '190,165,255', 0.45 + 0.5 * j * j); }
  for (const b of THW.burns) if (vis(b.x, b.y, 160)) { const f = 0.85 + 0.15 * Math.sin(G.t * 40); L(b.x, b.y, 190 * f, '255,165,80', 0.95); E(b.x, thwUp(b.x, b.y, b.z + 7), 13 * f, '255,195,115', 0.8); }
  for (const q of THW.lures) if (vis(q.x, q.y, 120)) { const f = 0.5 + 0.5 * Math.sin(q.ph * TAU * 2); L(q.x, q.y, 100, '130,240,222', 0.35 + 0.25 * f); E(q.x, thwUp(q.x, q.y, 25), 7, '140,245,228', 0.5 + 0.4 * f); }
  if (!V25.on) for (const n of G.nades) if (n.k === 'sinkhole') E(n.x, n.y - (n.h || 0), 9, '170,140,255', 0.7);
});

/* ---------- top-down art: small shaded drawings baked once at 8 px per unit, 40 units square (light from the top left) ---------- */
function thwPaint(id, x, y, ang, k) { const c = THW.flat[id] || (THW.flat[id] = thwBake(id)), s = 20 * k; ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.drawImage(c, -s, -s, s * 2, s * 2); ctx.restore(); }
function thwBake(id) {
  const c = document.createElement('canvas'); c.width = c.height = 320; const g = c.getContext('2d'); g.translate(160, 160); g.scale(8, 8); g.lineJoin = 'round';
  const lg = (y0, y1, ...cs) => { const q = g.createLinearGradient(0, y0, 0, y1); cs.forEach((v, i) => q.addColorStop(i / (cs.length - 1), v)); return q; }, rg = (x, y, r, ...cs) => { const q = g.createRadialGradient(x - r * 0.3, y - r * 0.35, r * 0.05, x, y, r); cs.forEach((v, i) => q.addColorStop(i / (cs.length - 1), v)); return q; };
  const box = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(x, y, w, h); }, disc = (x, y, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }, poly = (f, ...p) => { g.fillStyle = f; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); }, line = (s, w, ...p) => { g.strokeStyle = s; g.lineWidth = w; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const steel = () => lg(-5, 5, '#8d98a4', '#4a525c', '#1d2228'), brass = () => lg(-4, 4, '#ffe6a0', '#c8963a', '#5a3c10');
  if (id === 'sinkhole' || id === 'sinkOpen') {
    const o = id === 'sinkOpen' ? 2.2 : 0; if (o) { line('#6f7a86', 0.5, -4, -2.6, 4, -2.6); line('#3a424c', 0.5, -4, 2.6, 4, 2.6); disc(0, 0, 3, rg(0, 0, 3, '#ffffff', '#cdb4ff', 'rgba(110,70,230,0)')); } else { box(-1.1, -3.7, 2.2, 7.4, '#120c26'); box(-0.9, -1.2, 1.8, 2.4, '#b79cff'); box(-1, -3.8, 2, 0.9, '#e8b82a'); box(-1, 2.9, 2, 0.9, '#a07812'); }
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); g.translate(o, 0); g.fillStyle = lg(-4.2, 4.2, '#9a98dc', '#4b4a86', '#1c1b3a'); g.beginPath(); g.moveTo(0.9, -4.1); g.quadraticCurveTo(4.8, -3.6, 4.9, 0); g.quadraticCurveTo(4.8, 3.6, 0.9, 4.1); g.closePath(); g.fill(); box(0.8, -4.3, 0.9, 8.6, steel()); box(4.6, -1.5, 1.3, 3, steel()); for (const y of [-2.9, -0.9, 1.1]) box(2.3, y, 1.7, 0.8, 'rgba(12,12,30,.55)'); line('rgba(255,255,255,.45)', 0.25, 1.9, -3.6, 3.6, -2.7); g.restore(); }
  } else if (id === 'thermite' || id === 'limpetOn') {
    const on = id === 'limpetOn'; if (on) { disc(0, 0, 9, rg(0, 0, 9, '#fff3c4', '#ff9a34', 'rgba(150,40,8,.75)', 'rgba(60,16,4,0)')); }
    for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * TAU / 3 + 0.5); box(3.4, -0.9, 3.4, 1.8, steel()); poly('#69737e', 6.4, -1.1, on ? 9.2 : 7.6, -0.3, on ? 9.2 : 7.6, 0.3, 6.4, 1.1); disc(6.4, 0, 1, '#2a3036'); g.restore(); }
    disc(0.3, 0.4, 4.6, '#14100e'); disc(0, 0, 4.4, rg(0, 0, 4.4, '#e08a5c', '#a3482a', '#4a1a0c')); g.strokeStyle = '#e8b82a'; g.lineWidth = 0.45; g.beginPath(); g.arc(0, 0, 3.5, 0, TAU); g.stroke(); disc(0, 0, 2.6, rg(0, 0, 2.6, '#7d8894', '#30373f')); disc(0, 0, 1.5, on ? '#fffbe6' : rg(0, 0, 1.5, '#ff9a5a', '#8a2408'));
  } else if (id === 'choir') {
    for (const y of [-3.5, 0, 3.1]) box(-4.8, y, 7.4, 0.7, '#59636e'); box(-4.6, -3.2, 7.4, 6.4, lg(-3.2, 3.2, '#7fd0c2', '#2f7a70', '#10332f')); box(-3.6, -3.4, 0.8, 6.8, brass()); box(0.9, -3.4, 0.8, 6.8, brass()); box(-1.8, -1, 1.7, 2, '#8ff5e4');
    g.fillStyle = brass(); g.beginPath(); g.moveTo(2.6, -1.8); g.quadraticCurveTo(4.4, -2.2, 5.4, -4); g.lineTo(5.4, 4); g.quadraticCurveTo(4.4, 2.2, 2.6, 1.8); g.closePath(); g.fill(); box(5.2, -4.1, 0.6, 8.2, '#fff0c0');
  } else if (id === 'choirUp') {
    for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * TAU / 3 + 1.05); box(2, -0.55, 5.4, 1.1, steel()); disc(7.5, 0, 0.95, '#2a3036'); g.restore(); }
    for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * TAU / 3); g.fillStyle = brass(); g.beginPath(); g.moveTo(1.6, -0.9); g.quadraticCurveTo(4.6, -1.1, 6.2, -3); g.lineTo(6.2, 3); g.quadraticCurveTo(4.6, 1.1, 1.6, 0.9); g.closePath(); g.fill(); box(6, -3.1, 0.7, 6.2, '#fff0c0'); disc(5, 0, 0.7, '#8ff5e4'); g.restore(); }
    disc(0.2, 0.3, 3.4, '#0c1c1a'); disc(0, 0, 3.1, rg(0, 0, 3.1, '#9fe6d8', '#2f7a70', '#12403a')); g.strokeStyle = '#d0a040'; g.lineWidth = 0.5; g.beginPath(); g.arc(0, 0, 2.7, 0, TAU); g.stroke(); disc(0, 0, 1.3, '#20272d'); disc(0, 0, 0.7, '#b6fff2');
  } else { // the knife: a steel feather, point right; stuck = foreshortened, its point in the ground
    const st = id === 'knifeStuck'; if (st) { g.save(); g.translate(2.2, 1.6); g.scale(0.72, 0.5); g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(0, 0, 10, 2.6, 0.2, 0, TAU); g.fill(); g.restore(); g.scale(0.62, 1); }
    g.fillStyle = lg(-2.4, 2.4, '#f6fbff', '#a4b0bc', '#59636e'); g.beginPath(); g.moveTo(-3.6, -1.1); g.quadraticCurveTo(1, -3.2, 5, -1.9); g.quadraticCurveTo(8.4, -0.9, 9.8, 0); g.quadraticCurveTo(8.4, 0.9, 5, 1.9); g.quadraticCurveTo(1, 3.2, -3.6, 1.1); g.closePath(); g.fill();
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) poly('#1a2026', -1.8 + i * 2.5, s * 2.9, -0.2 + i * 2.5, s * 1.5, -0.7 + i * 2.5, s * 3); line('#39424c', 0.5, -3.4, 0, 8.6, 0);
    box(-8.4, -0.95, 5, 1.9, '#23282e'); for (let i = 0; i < 4; i++) box(-8 + i * 1.15, -1.05, 0.55, 2.1, '#b8392a'); box(-3.9, -2.1, 0.8, 4.2, steel()); g.strokeStyle = '#8d98a4'; g.lineWidth = 0.8; g.beginPath(); g.arc(-9.6, 0, 1.3, 0, TAU); g.stroke();
    if (st) disc(9.6, 0, 1.6, 'rgba(30,22,16,.8)');
  }
  return c;
}
