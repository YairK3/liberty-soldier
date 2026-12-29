'use strict';
/* Gear pack: armour (rules and drawing). See docs/gear-kit.md.
   Six armour sets and three boosters. Numbers in ARM, per-mission state in ARMS (cleared by the `reset` hook).
     light   magpie   Scavenger   your kills sometimes drop a magazine or a grenade; supply caches hold more
             whisper  Ghost       3 s nearly unseen after a silent takedown (shooting ends it); hunters lose you twice as fast
     medium  sapper   Long Arm    grenades and beacons fly 35% farther; heavy support weapons don't slow you
             oathlast Last Stand  the first deadly hit of each life leaves 25 HP and 3 s in which nothing hurts
     heavy   rampart  Brace       still for 0.6 s: tighter spread, -30% damage from the front, blows barely move you
             cinder   Reactive    a big hit sets off a shock that burns and shoves enemies close by (12 s recharge); fire hurts half
     boosters: opener (first stratagem of each life is back in 10 s), hardland (your pods land with a stunning shock wave),
               cornered (kills under 35 HP refill stamina and heal 5)
   Looks: 2.5D add-on atlases arm-<id> (set g-armour) go over the body sprite through gearRun('body25', cell, dx, dy, dz) in 07p-soldier25 and
   07p-machines25; top-down and the Weaponry stand use arm-<id>-top through gearRun('body2d', g, cell, colour, set id) in 07f and 10e-weaponry.
   Wrapped here because no hook exists: tryTakedown (04i), throwRange, throwBeacon (05), landImpact (04). In 13-armour: cacheContents, refundPod, drawPlayer. */
const ARM = {
  drop: { p: 0.13, big: 0.5, nade: 0.25, life: 25, max: 10, reach: 34, pull: 90 }, // Scavenger: chance per kill, chance on a heavy, share of grenades
  cache: 1.5,                                    // Scavenger: caches give this much more ammo, and one sample on top
  ghost: 3, ghostSight: 0.15, ghostNear: 70, lose: 2, // Ghost: seconds, sight multiplier, still seen this close, how fast hunters give up
  reach: 1.35,                                   // Long Arm
  oathHp: 25, oathT: 3,
  brace: 0.6, braceSpread: 0.5, braceDmg: 0.7, braceArc: 1.05, bracePush: 0.35,
  shock: { hit: 12, r: 125, dmg: 45, burn: 3, push: 420, cd: 12 }, fire: 0.5,
  openCd: 10,
  land: { r: 170, dmg: 30, stun: 1.6, stunBig: 0.6, push: 380 },
  low: 35, lowHeal: 5,
};
const ARMS = { drops: [], ghost: 0, shots: 0, oath: true, brace: 0, hit: false, cd: 0, shock: false, fresh: true, openId: null };
gearOn('reset', () => { ARMS.drops.length = 0; ARMS.ghost = ARMS.brace = ARMS.cd = 0; ARMS.oath = ARMS.fresh = true; ARMS.hit = ARMS.shock = false; ARMS.openId = null; ARMS.shots = 0; });

Object.assign(ARMOUR_PAS, {
  scavenge: { name: 'Scavenger', desc: 'Kills sometimes drop ammo or a grenade · caches hold more' },
  ghost: { name: 'Ghost', desc: 'Nearly unseen for 3 s after a silent takedown · hunters lose you twice as fast' },
  reach: { name: 'Long Arm', desc: 'Grenades and beacons fly 35% farther · support weapons don\'t slow you' },
  oath: { name: 'Last Stand', desc: 'The first deadly hit of each life leaves you 25 HP and 3 s unhurt' },
  brace: { name: 'Brace', desc: 'Stand still to brace: steadier aim, −30% damage from the front, no knockdown' },
  reactive: { name: 'Reactive', desc: 'A big hit burns and shoves enemies around you, every 12 s · fire hurts half' },
});
for (const a of [
  { id: 'magpie', name: 'LC-17 Magpie Rig', wt: 'light', pas: 'scavenge', col: '#b48cff' },
  { id: 'whisper', name: 'LC-19 Whisper Shroud', wt: 'light', pas: 'ghost', col: '#8fa8d8' },
  { id: 'sapper', name: 'LC-41 Sapper Harness', wt: 'medium', pas: 'reach', col: '#ff9a2e' },
  { id: 'oathlast', name: 'LC-44 Last Oath', wt: 'medium', pas: 'oath', col: '#d8323c' },
  { id: 'rampart', name: 'LC-72 Rampart Shell', wt: 'heavy', pas: 'brace', col: '#5fc4b0' },
  { id: 'cinder', name: 'LC-77 Cinder Plate', wt: 'heavy', pas: 'reactive', col: '#ff5a26' },
]) { ARMOURS.push(a); ARMOUR_BY_ID[a.id] = a; }
Object.assign(BOOSTERS, {
  opener: { name: 'Opening Move', desc: 'The first stratagem you call each life is ready again in 10 s.' },
  hardland: { name: 'Hard Landing', desc: 'Every pod you call lands with a shock wave that stuns and shoves enemies. So does your own.' },
  cornered: { name: 'Cornered', desc: 'Below 35 HP, each of your kills refills your stamina and heals 5 HP.' },
});
Object.assign(UNLOCK_COST, { magpie: { c: 12, r: 1 }, whisper: { c: 14, r: 2 }, sapper: { c: 14, r: 1 }, oathlast: { c: 18, r: 3 }, rampart: { c: 14, r: 1 }, cinder: { c: 16, r: 2 },
  opener: { c: 12, r: 1 }, hardland: { c: 10, r: 1 }, cornered: { c: 8, r: 0 } });

/* ---------- small helpers ---------- */
function armMine(a) { const p = G.player; return !G.ally && !a.tut && !p.dead && p.dropT <= 0 && d2(a.x, a.y, p.x, p.y) < 900 * 900; } // his own kills only, near him
function armBig(a) { return a.r > 16 || !!a.d.hvy || !!a.big; }
const ARM_HITS = [];
/* everything within R is hurt, shoved away and stunned or set alight; bosses take the damage only */
function armShock(x, y, R, o) {
  ARM_HITS.length = 0; queryAliens(x, y, R + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp > 0 && !(a.emerge > 0) && !a.under && !(a.h > 24) && d2(a.x, a.y, x, y) < (R + a.r) ** 2) ARM_HITS.push(a); }
  for (const a of ARM_HITS) {
    const dx = a.x - x, dy = a.y - y, l = Math.hypot(dx, dy) || 1, big = armBig(a), k = o.push * (big ? 0.15 : 1);
    damageAlien(a, o.dmg, dx / l, dy / l, true); if (a.hp <= 0 || a.colo) continue;
    a.vx += dx / l * k; a.vy += dy / l * k; if (!big) { a.x += dx / l * 18; a.y += dy / l * 18; pushOut(a, a.r); }
    if (o.burn) a.burn = Math.max(a.burn || 0, o.burn);
    a.stun = Math.max(a.stun || 0, big ? o.stunBig : o.stun);
  }
  return ARM_HITS.length;
}

/* ---------- Scavenger ---------- */
gearOn('kill', a => {
  const p = G.player;
  if (hasBooster('cornered') && p.hp > 0 && p.hp < ARM.low && armMine(a)) {
    p.stam = 1; p.windDown = false; p.hp = Math.min(ARM.low, p.hp + ARM.lowHeal);
    for (let i = 0; i < 6; i++) part(p.x + rand(-10, 10), p.y + rand(-10, 10), rand(-15, 15), rand(-60, -25), 0.5, 2.4, '#ff8a6a', 0.92);
  }
  if (!armourHas('scavenge') || !armMine(a) || a.under || G.range || G.tut) return;
  if (Math.random() < (armBig(a) ? ARM.drop.big : ARM.drop.p)) armDrop(a.x, a.y, Math.random() < ARM.drop.nade ? 'nade' : 'mag');
});
function armDrop(x, y, k) {
  if (ARMS.drops.length >= ARM.drop.max) ARMS.drops.shift();
  const q = { x, y, k, z: 0, vz: 120, life: ARM.drop.life, t: 0, rot: rand(0, TAU) }; ARMS.drops.push(q); return q;
}
/* does he have room for it? A magazine goes to the primary first, then to the support weapon's bag */
function armTake(p, q) {
  if (q.k === 'nade') { if (p.nades >= maxNades()) return false; p.nades++; msg('+1 grenade', '#cbb0ff'); return true; }
  const w = [p.weapons[0], p.weapons[1]].find(w => w && !w.def.inf && w.def.maxMags && w.mags < w.def.maxMags); if (!w) return false;
  w.mags++; msg('+1 magazine · ' + (w.def.short || w.def.name), '#cbb0ff'); return true;
}
function armDropsTick(dt, p) {
  const on = !p.dead && p.dropT <= 0 && !p.mech && !p.car, D = ARM.drop;
  for (let i = ARMS.drops.length - 1; i >= 0; i--) {
    const q = ARMS.drops[i]; q.t += dt; q.life -= dt; if (q.life <= 0) { ARMS.drops.splice(i, 1); continue; }
    if (q.vz || q.z > 0) { q.vz -= 420 * dt; q.z += q.vz * dt; if (q.z <= 0) { q.z = 0; q.vz = q.vz < -60 ? -q.vz * 0.35 : 0; } }
    if (!on || q.t < 0.35) continue; const d = Math.hypot(p.x - q.x, p.y - q.y) || 1; if (d > D.pull) { q.full = false; continue; }
    if (d < D.reach) { if (armTake(p, q)) { AU.play('pickup'); ARMS.drops.splice(i, 1); } else q.full = true; } // full: it stays where it is
    else if (!q.full) { q.x += (p.x - q.x) / d * 150 * dt; q.y += (p.y - q.y) / d * 150 * dt; }
  }
}

/* ---------- Ghost ---------- */
const armTakedown0 = tryTakedown;
tryTakedown = function (a, p) {
  const r = armTakedown0(a, p);
  if (r && armourHas('ghost') && !G.tut) { ARMS.ghost = ARM.ghost; ARMS.shots = G.shots; AU.play('smoke'); for (let i = 0; i < 9; i++) { const q = part(p.x + rand(-9, 9), p.y + rand(-9, 9), rand(-30, 30), rand(-30, 30), 0.7, 6, 'rgba(70,80,110,.35)', 0.93, 12); q.kind = 3; } }
  return r;
};
gearOn('sight', () => ARMS.ghost > 0 ? ARM.ghostSight : 1);
function armGhostTick(dt, p) {
  if (ARMS.ghost > 0) { ARMS.ghost -= dt; if (G.shots !== ARMS.shots || p.dead || p.mech || p.car || (mouse.down && p.heat > 0)) ARMS.ghost = 0; }
  if (!p.dead) for (const a of G.aliens) if (a.spotted && a.aggro && a.hp > 0) {
    if (ARMS.ghost > 0 && d2(a.x, a.y, p.x, p.y) > ARM.ghostNear ** 2) { a.los = false; a.losT = 0.1; } // they look straight through him
    if (!a.los && a.unseen > 0) a.unseen += dt * (ARM.lose - 1);
  }
}

/* ---------- Long Arm ---------- */
gearOn('throw', () => armourHas('reach') ? ARM.reach : 1);
gearOn('speed', p => armourHas('reach') && curWeapon().def.heavy ? 1 / 0.85 : 1); // undoes the heavy-weapon slow in updatePlayer
const armRange0 = throwRange;
throwRange = function (c) { return armRange0(c) * (armourHas('reach') ? ARM.reach : 1); };

/* ---------- Last Stand ---------- */
gearOn('lethal', p => {
  if (!ARMS.oath || !armourHas('oath') || G.range || G.tut || G.lastHit === 'leaving the mission area') return false;
  ARMS.oath = false; p.hp = ARM.oathHp; p.inv = ARM.oathT; p.bleed = 0;
  msg('LAST OATH · not yet', '#ff6a5a'); AU.play('shieldbreak'); AU.play('heart'); G.shake = Math.max(G.shake, 10); G.stop = 0.06;
  G.booms.push({ x: p.x, y: p.y, r: 90, t: 0, max: 0.6, color: '255,90,70', stun: 1 }); addLight(p.x, p.y, 260, '255,110,80', 0.5, 1.2);
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; part(p.x, p.y, Math.cos(a) * 170, Math.sin(a) * 170, 0.5, 3, '#ff7a5a', 0.9); }
  return true;
});

/* ---------- Brace and Reactive ---------- */
function armBraced() { return ARMS.brace >= ARM.brace && armourHas('brace'); }
function armFire(quiet, sx) { const h = G.hitBy || ''; return quiet && sx == null && /fire|napalm|burn|whirl|inferno/i.test(h) || G.stat.fire === 0.5 && quiet && sx == null && !/gas|acid|laser/i.test(h); } // standing in flames sets the wash to 0.5 just before
gearOn('spread', () => armBraced() ? ARM.braceSpread : 1);
gearOn('hurt', (dmg, p, quiet, sx, sy) => {
  if (armBraced() && sx != null && !/^your/.test(G.hitBy || '') && Math.abs(angDiff(p.ang, Math.atan2(sy - p.y, sx - p.x))) < ARM.braceArc) {
    dmg *= ARM.braceDmg;
    if (!quiet) { const a = Math.atan2(sy - p.y, sx - p.x); for (let i = 0; i < 4; i++) part(p.x + Math.cos(a) * 16, p.y + Math.sin(a) * 16, Math.cos(a + rand(-0.9, 0.9)) * 150, Math.sin(a + rand(-0.9, 0.9)) * 150, 0.22, 1.8, '#d8fff4', 0.86); AU.play('metalhit', 0, p.x, p.y); }
  }
  if (armourHas('reactive') && armFire(quiet, sx)) dmg *= ARM.fire;
  return dmg;
});
gearOn('hurtDone', (p, lost, quiet) => {
  if (quiet) return; if (armBraced()) ARMS.hit = true;
  if (lost >= ARM.shock.hit && ARMS.cd <= 0 && armourHas('reactive') && !p.mech && !p.car) { ARMS.shock = true; ARMS.cd = ARM.shock.cd; } // set off in the tick: a hit can land in the middle of a grid query
});
function armBraceTick(dt, p) {
  if (ARMS.hit) { ARMS.hit = false; p.vx *= ARM.bracePush; p.vy *= ARM.bracePush; if (p.ragT > 0 && !p.rag25) { p.ragT = 0; p.ragLand = 0; p.spin = 0; } } // planted: no knockdown
  const still = !p.dead && p.dropT <= 0 && !p.mech && !p.car && !p.sprint && p.diveT <= 0 && p.jumpT <= 0 && p.ragT <= 0 && Math.hypot(p.vx, p.vy) < 16, was = ARMS.brace >= ARM.brace;
  ARMS.brace = still ? ARMS.brace + dt : 0;
  if (ARMS.brace >= ARM.brace) { G.bloom = Math.min(G.bloom, 5); if (!was) { AU.play('empmount'); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, q = part(p.x + Math.cos(a) * 12, p.y + Math.sin(a) * 12, Math.cos(a) * 45, Math.sin(a) * 45, 0.5, 5, 'rgba(150,140,125,.35)', 0.92, 12); q.kind = 3; } } }
}
function armReact(p) {
  const S = ARM.shock, n = armShock(p.x, p.y, S.r, { dmg: S.dmg, push: S.push, burn: S.burn, stun: 0.45, stunBig: 0.2 });
  G.booms.push({ x: p.x, y: p.y, r: S.r, t: 0.03, max: 0.4, color: '255,140,60', stun: 1 }); addLight(p.x, p.y, 320, '255,140,60', 0.3, 1.4); G.shake = Math.max(G.shake, 8);
  for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + rand(-0.1, 0.1), s = rand(220, 420); part(p.x + Math.cos(a) * 16, p.y + Math.sin(a) * 16, Math.cos(a) * s, Math.sin(a) * s, rand(0.25, 0.5), rand(3, 7), i % 3 ? '#ff8a2a' : '#ffd25a', 0.88); }
  AU.play('boom', 0, p.x, p.y); if (typeof recordNoise === 'function') recordNoise(320, p); return n;
}

/* ---------- boosters ---------- */
const armBeacon0 = throwBeacon;
throwBeacon = function () {
  const c = CM.ready, n = G.stratUsed; armBeacon0();
  if (!c || G.stratUsed === n || !ARMS.fresh || !hasBooster('opener') || c.kind === 'extract' || c.bonus || c.uses || G.range) return; // limited and mission stratagems don't count
  ARMS.fresh = false; ARMS.openId = c.id;
  if (c.falcon) { G.falcon.uses[c.id] = Math.min(falconMax(c), (G.falcon.uses[c.id] || 0) + 1); delete G.falcon.re[c.id]; }
  else G.cd[c.id] = Math.min(G.cd[c.id], ARM.openCd);
  msg(c.falcon ? 'Opening Move · charge kept' : 'Opening Move · ready again in ' + ARM.openCd + ' s', '#cbb0ff');
};
const armLand0 = landImpact;
landImpact = function (x, y, friendly, kind) {
  armLand0(x, y, friendly, kind);
  if (!hasBooster('hardland')) return;
  const L = ARM.land; armShock(x, y, L.r, L);
  G.booms.push({ x, y, r: L.r, t: 0.03, max: 0.5, color: '190,150,255', stun: 1 }); addLight(x, y, 340, '190,150,255', 0.3, 1.1); AU.play('stagger', 0, x, y);
};

gearOn('tick', dt => {
  const p = G.player; if (!p) return;
  if (p.dead) { ARMS.oath = ARMS.fresh = true; ARMS.openId = null; ARMS.brace = 0; ARMS.shock = false; } // a new life
  if (ARMS.cd > 0 && (ARMS.cd -= dt) <= 0 && armourHas('reactive')) AU.play('ready');
  if (ARMS.shock) { ARMS.shock = false; armReact(p); }
  if (ARMS.drops.length) armDropsTick(dt, p);
  if (armourHas('ghost')) armGhostTick(dt, p); else ARMS.ghost = 0;
  if (armourHas('brace')) armBraceTick(dt, p); else ARMS.brace = 0;
});

/* ===================== drawing ===================== */
GEAR.sets.push('g-armour');
GEAR.sheets.push(() => ['arm-' + armourId() + '!']);
gearOn('body25', (i, dx, dy, dz) => { // 07p-soldier25: the set's own plates over the body; cells: 0-31 standing, 32-63 prone, 64-79 fallen
  const n = 'arm-' + armourId(); if (!PL25.at[n] || PL25.shade || !pl25Ok(n)) return;
  const P = PL25, ga = P.ga; if (n === 'arm-cinder') P.ga = ga * (ARMS.cd > 0 ? 0.25 + 0.35 * (1 - ARMS.cd / ARM.shock.cd) : 0.85 + 0.15 * Math.sin(G.t * 5)); // the ember bed is dark while it recharges
  pl25Cell(n, i, dx, dy, dz, armourTrim()); P.ga = ga;
});
/* top-down: one image per set, joined to the soldier's own atlas list so his cell, trim and cache code draws it */
const ARM_TOP = { man: null };
fetch('assets/painted/p25/g-armtop.json?v=' + (window.__VER || 1)).then(r => r.ok ? r.json() : null).then(m => { ARM_TOP.man = m; }).catch(() => {});
function armTop(id) { // the atlas name once its layout is known
  const n = 'p25/arm-' + id + '-top', M = SOL2.man; if (!M || !ARM_TOP.man) return null;
  if (!M.atlases[n]) { const A = ARM_TOP.man['arm-' + id + '-top']; if (!A) return null; const s = A.ppu * SOL2.k; M.atlases[n] = { s, trim: 1, cells: A.cells.map(c => [c[0], c[1], c[2], c[3], -c[4], -c[5]]) }; }
  return n;
}
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'armtop', files: () => { const id = armourId(); return V25.on || !ARM_TOP.man || !ARM_TOP.man['arm-' + id + '-top'] ? [] : ['p25/arm-' + id + '-top', 'p25/arm-' + id + '-top-trim']; } });
const ARM_TK = 1.16, ARM_TP = 13; // the top-down soldier is broader in the shoulders than the 2.5D one, and lies with his head near the origin
gearOn('body2d', (g, i, col, id) => {
  const n = armTop(id || armourId()), im = n && pimg(n); if (!im) return; const lie = i >= 32, a = i / 32 * TAU;
  g.save(); if (lie) g.translate(-Math.cos(a) * ARM_TP, -Math.sin(a) * ARM_TP); g.scale(ARM_TK, ARM_TK); sol2Cell(g, n, i, im); sol2TrimDraw(g, n, i, col); g.restore();
});

/* what Scavenger kills leave: a magazine or a grenade with a violet ring */
gearOn('ground', vis => { for (const q of ARMS.drops) { if (!vis(q.x, q.y, 20) || (q.life < 4 && Math.sin(G.t * 14) < -0.3)) continue;
  if (V25.on && PL25.ready && pl25Ok('fld-mag', 'kit-nades')) V25Q.add(v25Key(q.y, q.z), armDrop25, q); else armDrop2d(q); } });
function armRing(x, y, ky) { const k = (G.t * 0.9) % 1; ctx.strokeStyle = 'rgba(190,150,255,' + (0.75 * (1 - k)) + ')'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.ellipse(x, y, 6 + 9 * k, (6 + 9 * k) * ky, 0, 0, TAU); ctx.stroke(); }
function armDrop25(q) {
  pl25Begin(q.x, q.y, q.z); if (!PL25.shade) { armRing(0, 0, V25.KY); const ga = ctx.globalAlpha, go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(lightSprite('170,120,255'), -15, -12 - q.z * V25.KZ, 30, 24); ctx.globalAlpha = ga; ctx.globalCompositeOperation = go; }
  if (q.k === 'nade') pl25Cell('kit-nades', Math.max(0, POD25_NADES.indexOf(nadeId())) * 8 + pl25Yaw(q.rot, 8), 0, 0, 0, null, 1.5); else pl25Cell('fld-mag', pl25Yaw(q.rot, 16), 0, 0, 0, null, 1.7);
  pl25End();
}
function armDrop2d(q) {
  armRing(q.x, q.y, 1); ctx.save(); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(q.x + 2, q.y + 2, 6, 5, 0, 0, TAU); ctx.fill();
  ctx.translate(q.x, q.y - q.z * 0.6); ctx.rotate(q.rot);
  if (q.k === 'nade') { ctx.fillStyle = THROWABLES[nadeId()].col; ctx.beginPath(); ctx.ellipse(0, 0, 5.5, 4.2, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-1.6, -4); ctx.lineTo(-1.6, 4); ctx.moveTo(1.6, -4); ctx.lineTo(1.6, 4); ctx.stroke(); ctx.fillStyle = '#b9bec6'; ctx.fillRect(4.4, -1.5, 3.2, 3); ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.beginPath(); ctx.ellipse(-1, -1.8, 2.4, 1, 0, 0, TAU); ctx.fill(); }
  else { ctx.fillStyle = '#23262c'; ctx.beginPath(); ctx.moveTo(-6.5, -2.8); ctx.lineTo(5, -3.4); ctx.lineTo(6.5, 1.6); ctx.lineTo(-6, 3); ctx.closePath(); ctx.fill(); ctx.fillStyle = 'rgba(210,220,235,.28)'; ctx.fillRect(-6, -2.7, 11, 1.1); ctx.fillStyle = '#d8a23a'; ctx.fillRect(4.6, -2.8, 2.4, 3.6); ctx.fillStyle = '#b48cff'; ctx.fillRect(-3, -2.9, 1.8, 5.7); }
  ctx.restore();
}
gearOn('lights', (L, E, vis) => { for (const q of ARMS.drops) if (vis(q.x, q.y, 30)) { L(q.x, q.y, 46, '180,140,255', 0.35); E(q.x, q.y, 12, '180,140,255', 0.35); }
  const p = G.player; if (armourHas('oath') && ARMS.oath && !p.dead) L(p.x, p.y, 70, '255,190,110', 0.14); if (armourHas('reactive') && ARMS.cd <= 0 && !p.dead) L(p.x, p.y, 80, '255,130,50', 0.2); }); // reliquary, ember bed

/* a chip above the visibility meter, only while a passive is doing something: [text, colour, 0..1] */
function armChip(p) {
  if (ARMS.ghost > 0) return ['GHOST', '#a9c0f0', ARMS.ghost / ARM.ghost];
  if (armourHas('oath') && !ARMS.oath && p.inv > 0) return ['LAST OATH', '#ff6a5a', p.inv / ARM.oathT];
  if (armBraced()) return ['BRACED', '#7fe0cc', 1];
  if (ARMS.cd > 0 && armourHas('reactive')) return ['REACTIVE ' + Math.ceil(ARMS.cd) + 's', '#ff9a5a', 1 - ARMS.cd / ARM.shock.cd];
  if (hasBooster('cornered') && p.hp < ARM.low) return ['CORNERED', '#ff8a6a', p.hp / ARM.low];
  return null;
}
gearOn('screen', p => {
  if (!p || p.dead || p.dropT > 0 || p.mech || p.car || G.intro > 0) return; const c = armChip(p); if (!c) return;
  const w = 104, x = VW / 2 - w / 2, y = VH - 64; ctx.save();
  ctx.fillStyle = 'rgba(10,12,16,.66)'; ctx.fillRect(x, y, w, 20); ctx.fillStyle = c[1]; ctx.fillRect(x, y, 3, 20); ctx.fillRect(x + 3, y + 18, (w - 3) * clamp(c[2], 0, 1), 2);
  ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(c[0], x + w / 2 + 1, y + 10); ctx.restore();
});
