/* ===================== round-6 stratagems (added 2026-12-10) =====================
   kestrel   Kestrel Launcher   support weapon: aim at a heavy for 1 s to lock on, the missile steers into it; unlocked it flies straight
   stormrod  Stormrod Pylon     defense pod: an arc tower that zaps the nearest enemy and chains on; it zaps you too if you stand close (go prone)
   lance     Orbital Lance      strike: one rail shot that picks the biggest, most armoured enemy near the beacon
   creep     Creeping Barrage   strike: rows of shells that walk away from you along the throw for about 8 s
   veil      Orbital Veil       strike: a wall of smoke across the throw that enemies can't see through (uses G.smokes, 04-entities)
   pavise    Pavise Shield      backpack: a plate that stops hits from the front while it holds, recharges like the shield pack
   Loaded after 05c-emplace. Hooks: 04-entities (updatePlayer → lockFire, hurtPlayer → pavBlock), 05-callins (strikeShape → arsShape,
   inShape `along` lanes, triggerCallinRaw → arsTrigger, pod landing → spawnTower, updateCallins → updateArsenal), 06-mission
   startMission → arsReset, 09-render (drawFootprint `along`/`safe`, pod colour, drawArsGround, drawArsAir, drawLockOn, drawPlayer:
   pack colour, drawPavise, drawLockGun), 10-hud (ICON/WSIL merge, pack readout), 01a-audio (sounds). */
Object.assign(WEAPONS, {
  kestrel: { name: 'ML-8 Kestrel', short: 'KESTREL', lock: true, heavy: true, recoil: 12, mag: 1, mags: 7, maxMags: 8, rate: 0.7, dmg: 0, impact: 1300, ipen: 6, blast: { r: 58, dmg: 240 }, spread: 0, speed: 430, reload: 2.4,
    range: 1000, sound: 'kestrel', color: '#ff8a3a', backblast: true, pen: 4, long: 30, gh: 7, flags: 'Aim at a heavy for 1 s to lock on; the missile steers into it' },
});
Object.assign(PACKS, { pavise: { name: 'Pavise Shield', short: 'PAVISE', hp: 400, delay: 3, regen: 80 } }); // (+50 hp with the Engineering Bay)
{ // each new stratagem goes in after the last one of its category, so the loadout picker groups them
  const NEW = [
    { id: 'lance', name: 'Orbital Lance', code: 'RRLDR', cd: 80, delay: 1.4, kind: 'lance', icon: 'lance', cat: 'strike', tint: '#ff5a3c', desc: 'One huge rail shot at the biggest enemy near the beacon, and two lighter ones at the next heavies.' },
    { id: 'creep', name: 'Creeping Barrage', code: 'RDDLR', cd: 60, delay: 1.0, kind: 'creep', icon: 'creep', cat: 'strike', tint: '#ff5a3c', desc: 'Rows of shells walk away from you along your throw for 8 s. Don\'t follow too close.' },
    { id: 'veil', name: 'Orbital Veil', code: 'RURD', cd: 50, delay: 0.8, kind: 'veil', icon: 'veil', cat: 'strike', tint: '#c8d0d8', safe: true, desc: 'A wall of smoke across your throw for 20 s. Enemies can\'t see through it.' },
    { id: 'stormrod', name: 'Stormrod Pylon', code: 'DURLR', cd: 110, delay: 1.2, kind: 'pod', pod: 'stormrod', icon: 'stormrod', cat: 'defense', tint: '#7dd65a', desc: 'An arc tower that zaps nearby enemies for 50 s. It zaps you too if you get close; go prone to stay safe.' },
    { id: 'kestrel', name: 'Kestrel Launcher', code: 'DRDDU', cd: 130, delay: 1.5, kind: 'pod', pod: 'kestrel', icon: 'kestrel', cat: 'weapon', tint: '#4fc3ff', desc: 'Aim at a heavy for a second to lock on, then fire a missile that steers into it.' },
    { id: 'pavise', name: 'Pavise Shield', code: 'DULDR', cd: 120, delay: 1.5, kind: 'pod', pod: 'pavise', icon: 'pavise', cat: 'pack', tint: '#4fc3ff', desc: 'A plate that stops hits from the front while it holds. Your back stays open. Recharges when you stop getting hit.' },
  ];
  for (const c of NEW) {
    let at = -1; CALLINS.forEach((o, i) => { if (o.cat === c.cat && !o.bonus && o.id !== 'walker') at = i; });
    CALLINS.splice(at < 0 ? CALLINS.length - 1 : at + 1, 0, c);
    CALLIN_BY_ID[c.id] = c;
    for (const o of CALLINS) if (o !== c && (o.code.startsWith(c.code) || c.code.startsWith(o.code))) console.warn('Stratagem code clash:', o.id, c.id);
  }
}
Object.assign(UNLOCK_COST, { lance: { c: 10, r: 2 }, creep: { c: 8, r: 1 }, veil: { c: 4, r: 0 }, stormrod: { c: 7, r: 0 }, kestrel: { c: 8, r: 1 }, pavise: { c: 6, r: 0 } });

const TOWER_DEF = { stormrod: { life: 50, range: 250, rate: 0.9, dmg: 110, chain: 4, hop: 130, pen: 3, selfR: 75, selfDmg: 30 } };
const LOCK_T = 1, LOCK_CONE = 0.22, LOCK_TURN = 4.2; // seconds to lock, aim cone (rad), missile turn rate (rad/s)
const PAV_ARC = 1.1; // the pavise covers ±1.1 rad around your aim
const LANCE_R = 240, LANCE_DMG = 3500, LANCE_SIDE = 1500; // the biggest target, then the next two heavies
const ARS = { missiles: [], towers: [], later: [], lances: [], lock: { t: null, k: 0, tick: 0, seen: 0 } };

function arsReset() { ARS.missiles.length = 0; ARS.towers.length = 0; ARS.later.length = 0; ARS.lances.length = 0; ARS.lock.t = null; ARS.lock.k = 0; }

/* ---------- pure rules (tested in logic.mjs) ---------- */
/* heavies a lock can hold and the lance prefers: brutes, chargers, spewers, titans, Assessors, Levies, Requiems, the Cantor */
function arsBig(a) { return a.type === 'brute' || a.type === 'charger' || a.type === 'titan' || a.type === 'spewer' || !!a.d.hvy || !!a.big || !!a.alpha; }
function lanceScore(a) { return (a.big || a.type === 'titan' ? 4000 : arsBig(a) ? 2000 : 0) + (a.d.armor || 0) * 300 + (a.d.front || 0) * 100 + a.max; }
/* lock progress: the same target fills it over LOCK_T s, any change starts again. Returns true once locked. */
function lockStep(L, cand, dt) {
  if (cand !== L.t) { L.t = cand; L.k = 0; }
  if (cand) L.k = Math.min(1, L.k + dt / LOCK_T);
  return L.k >= 1;
}
/* the danger shapes (strikeShape falls back to this) */
function arsShape(c) {
  const k = tgtMul();
  if (c.kind === 'lance') return { r: LANCE_R * k };
  if (c.kind === 'creep') return { along: true, fwd: 240, len: 480 + 2 * 75 * k + 30, half: 65 + 75 * k + 15 }; // a lane from the beacon forward, away from you
  if (c.kind === 'veil') return { len: 420 * k + 2 * 90 * k, half: 90 * k };
  return null;
}
/* the pavise: what's left of a hit after the plate (front hits only, not your own blasts or fire) */
function pavBlock(p, dmg, quiet, sx, sy) {
  const k = p.pack;
  if (!k || k.id !== 'pavise' || k.sh <= 0 || sx == null || /^your/.test(G.hitBy || '')) return dmg;
  if (Math.abs(angDiff(p.ang, Math.atan2(sy - p.y, sx - p.x))) > PAV_ARC) return dmg;
  const ab = Math.min(k.sh, dmg); k.sh -= ab; k.shT = k.def.delay; k.hitT = 0.15;
  if (!quiet) {
    const a = Math.atan2(sy - p.y, sx - p.x), hx = p.x + Math.cos(a) * 20, hy = p.y + Math.sin(a) * 20;
    for (let i = 0; i < 5; i++) part(hx, hy, Math.cos(a + rand(-1, 1)) * rand(80, 200), Math.sin(a + rand(-1, 1)) * rand(80, 200), 0.25, 1.8, '#fff2b0', 0.85);
    AU.play('pavise'); G.shake = Math.max(G.shake, 2);
  }
  if (k.sh <= 0) { msg('Pavise buckled!', '#4fc3ff'); AU.play('pavbreak'); }
  return dmg - ab;
}

/* ---------- Kestrel: lock on and fire (replaces the generic weapon block of updatePlayer) ---------- */
function lockCandidate(p, d) {
  const R = d.range, ax = p.x + Math.cos(p.ang) * 20, ay = p.y + Math.sin(p.ang) * 20, m = screenToWorld(mouse.x, mouse.y);
  queryAliens(p.x, p.y, R);
  let best = null, bs = 1e9;
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]];
    if (a.hp <= 0 || a.emerge > 0 || a.under || !arsBig(a)) continue; // small bugs can't be locked
    const dd = d2(ax, ay, a.x, a.y); if (dd > R * R) continue;
    const off = Math.abs(angDiff(p.ang, Math.atan2(a.y - ay, a.x - ax))), onMouse = d2(m.x, m.y, a.x, a.y) < (a.r + 30) ** 2;
    if (off > LOCK_CONE && !onMouse) continue;
    const s = (onMouse ? 0 : off) + (a === ARS.lock.t ? -0.1 : 0); // keep the one you are already on
    if (s < bs) { bs = s; best = a; }
  }
  return best && lineOfSight(ax, ay, best.x, best.y) ? best : null;
}
function lockFire(p, w, d, dt, held) {
  const L = ARS.lock;
  if (G.t - L.seen > 0.2) { L.t = null; L.k = 0; } // swapped away: the lock starts again
  L.seen = G.t;
  p.fireT -= dt;
  const can = !p.sprint && p.reloadT <= 0 && w.ammo > 0 && !G.menu.open && !G.menu.ready && !(held && !d.oneHand);
  const was = L.k >= 1, locked = lockStep(L, can ? lockCandidate(p, d) : null, dt);
  if (locked && !was) AU.play('locked');
  else if (!locked && L.t) { L.tick -= dt; if (L.tick <= 0) { L.tick = 0.16; AU.play('locktone', L.k); } }
  if (p.reloadT > 0) {
    p.reloadT -= dt;
    if (p.reloadT <= 0) { w.ammo = d.mag; w.mags--; p.reloadT = 0; }
    return;
  }
  const trig = mouse.down && !mouse.consumed && !(held && !d.oneHand);
  if (!trig || G.menu.ready || G.menu.open || p.sprint || p.fireT > 0) return;
  if (w.ammo > 0) {
    w.ammo--; p.fireT = d.rate;
    launchMissile(p, d, locked ? L.t : null);
    L.t = null; L.k = 0;
    G.shake = Math.max(G.shake, 5); G.kick.x -= Math.cos(p.ang) * d.recoil; G.kick.y -= Math.sin(p.ang) * d.recoil; G.bloom = Math.min(14, G.bloom + d.recoil * 0.9);
    p.vx -= Math.cos(p.ang) * 120; p.vy -= Math.sin(p.ang) * 120;
    G.noise = Math.max(G.noise || 0, 520 * (hasModule('scramblers', 3) ? 0.7 : 1));
    if (w.ammo === 0 && w.mags > 0) startReload();
  } else if (w.mags > 0) startReload();
  else { AU.play('empty'); p.fireT = 0.3; const pw = p.weapons[0]; msg('Out of ammo'); swapWeapon(pw.ammo + pw.mags > 0 ? 0 : 2); }
}
function launchMissile(p, d, tgt) {
  const mx = p.x + Math.cos(p.ang) * 20, my = p.y + Math.sin(p.ang) * 20, blast = { r: d.blast.r, dmg: d.blast.dmg };
  const b = fireBullet(mx, my, p.ang, d.speed, 0, 0, tgt ? 3 : d.range / d.speed, blast, d.color);
  if (!b) return null;
  b.pen = d.pen; b.impact = d.impact; b.ipen = d.ipen; b.pb = 16; b.src = 'your own Kestrel'; b.att = p.cur === 0;
  ARS.missiles.push({ b, blast, tgt, t: 0 }); // blast is a fresh object: if the pool hands the bullet to another shot, b.blast no longer matches
  G.shots++;
  for (let i = 0; i < 6; i++) part(p.x - Math.cos(p.ang) * 14, p.y - Math.sin(p.ang) * 14, -Math.cos(p.ang + rand(-0.5, 0.5)) * 120, -Math.sin(p.ang + rand(-0.5, 0.5)) * 120, 0.5, 6, 'rgba(200,200,200,.6)', 0.9, 14); // backblast
  muzzleFx(mx, my, p.ang, true, null, 'c'); addLight(mx, my, 190, '255,200,120', 0.06, 1.3);
  AU.play(tgt ? 'kestrel' : 'rocket');
  return b;
}
function steerMissiles(dt) {
  for (let i = ARS.missiles.length - 1; i >= 0; i--) {
    const m = ARS.missiles[i], b = m.b;
    if (!b.on || b.blast !== m.blast) { ARS.missiles.splice(i, 1); continue; }
    m.t += dt;
    let sp = Math.hypot(b.vx, b.vy), ang = Math.atan2(b.vy, b.vx);
    sp = Math.min(820, sp + 700 * dt);
    if (m.tgt && m.tgt.hp > 0 && m.t > 0.1) ang += clamp(angDiff(ang, Math.atan2(m.tgt.y - b.y, m.tgt.x - b.x)), -LOCK_TURN * dt, LOCK_TURN * dt);
    b.vx = Math.cos(ang) * sp; b.vy = Math.sin(ang) * sp;
    if (G.world.h25 && m.tgt && m.tgt.hp > 0) s25Home(b, m.tgt);
    if (Math.random() < dt * 40 && !air25On()) { const q = part(b.x - Math.cos(ang) * 8, b.y - Math.sin(ang) * 8, rand(-15, 15), rand(-15, 15), 0.7, 3.5, 'rgba(210,210,210,.4)', 0.94, 9); q.kind = 3; }
  }
}

/* ---------- strikes ---------- */
function arsTrigger(b) {
  const c = b.c, x = b.x, y = b.y;
  if (c.kind === 'lance') fireLance(b);
  else if (c.kind === 'creep') { // 9 rows of 3 shells, each row 60 further from you than the last
    const ca = Math.cos(b.ang), sa = Math.sin(b.ang);
    for (let i = 0; i < 9; i++) for (let j = -1; j <= 1; j++) {
      const u = i * 60 + rand(-12, 12), v = j * 65 + rand(-15, 15);
      G.strikes.push({ x: x + ca * u - sa * v, y: y + sa * u + ca * v, r: 75, dmg: 300, t: 0.5 + i * 0.9 + rand(0, 0.25), warn: true });
    }
    msg('Creeping barrage incoming!', '#ff8a6a'); AU.play('creep', 0, x, y);
  } else if (c.kind === 'veil') {
    const k = tgtMul();
    crossLine(b, 5, 420 * k, (px, py, i) => ARS.later.push({ t: 0.15 + i * 0.09, fn: () => {
      G.smokes.push({ x: px, y: py, r: 0, R: 95 * k, life: 20, max: 20 });
      burst(px, py, 10, '#c8ccd0', 140, 0.5, 3); decal(px, py, 22, 'rgba(30,30,30,.3)', 4); AU.play('smoke', 0, px, py);
    } }));
    AU.play('veil', 0, x, y);
  }
}
function fireLance(b) {
  const L = moduleLvl('targeting'), R = LANCE_R * tgtMul();
  let tgt = b.stick && b.stick.hp > 0 ? b.stick : null; const rest = [];
  {
    const fixed = tgt; queryAliens(b.x, b.y, R + ALIEN_REACH); let bs = -1;
    for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp <= 0 || a.emerge > 0 || a.under || d2(a.x, a.y, b.x, b.y) > (R + a.r) ** 2) continue; const s = lanceScore(a); if (arsBig(a) && !a.colo) rest.push([s, a]); if (!fixed && s > bs) { bs = s; tgt = a; } }
  }
  const x = tgt ? tgt.x : b.x, y = tgt ? tgt.y : b.y;
  if (tgt) arsHeavyHit(tgt, LANCE_DMG * (L >= 3 ? 1.25 : 1), 0, 1);
  rest.sort((q, r) => r[0] - q[0]);
  for (const [, a] of rest.filter(q => q[1] !== tgt).slice(0, 2)) { // two lighter rails for the next heavies (never a second hit on a colossus)
    const ax = a.x, ay = a.y; arsHeavyHit(a, LANCE_SIDE * (L >= 3 ? 1.25 : 1), 0, 1);
    G.beams.push({ x: ax, y: ay, t: 0, max: 0.35, w: 18 }); ARS.lances.push({ x: ax, y: ay, t: 0 }); addLight(ax, ay, 420, '200,235,255', 0.3, 1.1);
  }
  G.blastSrc = 'your orbital lance'; fx2Kind('b'); explode(x, y, 45, 260, true); G.blastSrc = null;
  G.beams.push({ x, y, t: 0, max: 0.5, w: 34 }); ARS.lances.push({ x, y, t: 0 });
  G.booms.push({ x, y, r: 150, t: 0, max: 0.5, color: '200,235,255' });
  addLight(x, y, 900, '200,235,255', 0.5, 1.4); G.shake = Math.max(G.shake, 12); G.flash = Math.max(G.flash || 0, 0.25);
  AU.play('lance', 0, x, y);
  return tgt;
}
/* a very heavy hit: a Coda shield takes the first blow, the rest still lands (damageAlien alone stops at the shield) */
function arsHeavyHit(a, dmg, kx, ky) {
  if (a.shp > 0) { damageAlien(a, dmg, kx, ky, false, 6); if (a.shp > 0) return; dmg *= 0.8; }
  const hk = damageAlien(a, dmg, kx, ky, false, 6);
  if (!G.ally) { G.hitMark.t = 0.18; G.hitMark.kill = a.hp <= 0; G.hitMark.kind = hk || 'hit'; }
}

/* ---------- the Stormrod pylon ---------- */
function spawnTower(kind, x, y) {
  const D = TOWER_DEF[kind], lf = D.life * (hasModule('robotics') ? 1.5 : 1);
  const t = { kind, x, y, life: lf, maxLife: lf, fireT: 1.2, zapT: 0, warned: false, deploy: 0.8 };
  ARS.towers.push(t); AU.play('deploy', 0, x, y);
  return t;
}
const ZAP = [];
/* one discharge: the nearest enemy (or you, if you are closer and standing within selfR) and then a chain of hops */
function towerZap(t) {
  const D = TOWER_DEF[t.kind], p = G.player, tx = t.x, ty = t.y + (V25.on ? v25Lift(STORM25_Z - V25.AIM_Z) : -26); // arcs leave the ball on top
  ZAP.length = 0;
  queryAliens(t.x, t.y, D.range);
  let best = null, bd = D.range * D.range;
  for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp <= 0 || a.emerge > 0 || a.under) continue; const dd = d2(t.x, t.y, a.x, a.y); if (dd < bd && !(G.world.h25 && !s25Los(t.x, t.y, a.x, a.y))) { bd = dd; best = a; } }
  const pIn = !p.dead && p.dropT <= 0 && !p.mech && !p.car && p.proneT <= 0 && p.diveT <= 0 && p.jumpT <= 0 && d2(t.x, t.y, p.x, p.y) < D.selfR * D.selfR;
  if (pIn && (!best || d2(t.x, t.y, p.x, p.y) < bd)) { // too close: it arcs into you
    G.hitBy = 'your own arc tower'; hurtPlayer(D.selfDmg, false, t.x, t.y); G.hitBy = null;
    G.arcs.push({ pts: [tx, ty, p.x, p.y], t: 0.16 }); addLight(p.x, p.y, 140, '150,225,255', 0.15, 1);
    AU.play('arczap', 0, t.x, t.y); return 'player';
  }
  if (!best || !lineOfSight(t.x, t.y, best.x, best.y)) return null;
  ZAP.push(best);
  for (let k = 1; k < D.chain; k++) {
    const c = ZAP[ZAP.length - 1]; queryAliens(c.x, c.y, D.hop);
    let nx = null, nd = D.hop * D.hop;
    for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp <= 0 || a.emerge > 0 || a.under || ZAP.includes(a)) continue; const dd = d2(c.x, c.y, a.x, a.y); if (dd < nd && !(G.world.h25 && !s25Los(c.x, c.y, a.x, a.y))) { nd = dd; nx = a; } }
    if (!nx) break; ZAP.push(nx);
  }
  const pts = [tx, ty]; let px = t.x, py = t.y;
  G.ally = true; // the pylon's kills are not yours
  for (const a of ZAP) {
    damageAlien(a, D.dmg, (a.x - px) * 2, (a.y - py) * 2, false, D.pen);
    if (a.r <= 15 && a.hp > 0) a.stun = Math.max(a.stun || 0, 0.6);
    pts.push(a.x, a.y); px = a.x; py = a.y; addLight(a.x, a.y, 120, '150,225,255', 0.15, 1);
  }
  G.ally = false;
  G.arcs.push({ pts, t: 0.16 }); AU.play('arczap', 0, t.x, t.y);
  return ZAP.length;
}

/* ---------- every frame (from updateCallins) ---------- */
function updateArsenal(dt) {
  for (let i = ARS.later.length - 1; i >= 0; i--) { const e = ARS.later[i]; if ((e.t -= dt) <= 0) { ARS.later.splice(i, 1); e.fn(); } }
  for (let i = ARS.lances.length - 1; i >= 0; i--) if ((ARS.lances[i].t += dt) > 0.6) ARS.lances.splice(i, 1);
  steerMissiles(dt);
  const p = G.player, k = p && p.pack;
  if (k && k.id === 'pavise') { k.hitT = Math.max(0, k.hitT - dt); k.shT -= dt; if (k.shT <= 0 && k.sh < k.maxSh) k.sh = Math.min(k.maxSh, k.sh + k.def.regen * dt); }
  for (let i = ARS.towers.length - 1; i >= 0; i--) {
    const t = ARS.towers[i], D = TOWER_DEF[t.kind];
    t.life -= dt; t.zapT = Math.max(0, t.zapT - dt);
    if (t.deploy > 0) { t.deploy -= dt; continue; }
    if (t.life <= 0) { G.blastSrc = 'your arc tower'; explode(t.x, t.y, 40, 60, false, true); G.blastSrc = null; msg('Stormrod offline', '#9fb6c8'); ARS.towers.splice(i, 1); continue; }
    if (!t.warned && t.life < 5) { t.warned = true; AU.play('beep', 1, t.x, t.y); }
    if (Math.random() < dt * 6) part(t.x + rand(-4, 4), t.y - 26 + rand(-4, 4), rand(-40, 40), rand(-40, 40), 0.15, 1.5, '#cff4ff', 0.85);
    t.fireT -= dt;
    if (t.fireT <= 0) { const r = towerZap(t); t.fireT = r ? D.rate * (hasModule('robotics', 3) ? 0.77 : 1) : 0.2; if (r) t.zapT = 0.18; }
  }
}

/* ---------- drawing ---------- */
function drawArsGround(vis) {
  const p = G.player;
  for (const t of ARS.towers) {
    if (!vis(t.x, t.y, 80)) continue;
    if (V25.on && pl25TowerQ(t)) continue; // 2.5D (07p-machines25)
    const D = TOWER_DEF[t.kind], up = t.deploy > 0 ? 1 - t.deploy / 0.8 : 1, h = 26 * up, glow = t.zapT > 0 ? 1 : 0.35 + 0.25 * Math.sin(G.t * 8);
    const near = !p.dead && d2(p.x, p.y, t.x, t.y) < (D.selfR + 70) ** 2;
    if (near) { ctx.setLineDash([6, 6]); ctx.strokeStyle = 'rgba(255,90,60,' + (0.45 + 0.25 * Math.sin(G.t * 10)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(t.x, t.y, D.selfR, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(t.x + 4, t.y + 4, 17, 11, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2b3036'; ctx.beginPath(); ctx.moveTo(t.x - 15, t.y + 7); ctx.lineTo(t.x - 9, t.y - 5); ctx.lineTo(t.x + 9, t.y - 5); ctx.lineTo(t.x + 15, t.y + 7); ctx.closePath(); ctx.fill(); // tripod base
    ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#e8b82a'; ctx.fillRect(t.x - 10, t.y + 2, 20, 2.2);
    ctx.fillStyle = '#3d444c'; ctx.fillRect(t.x - 3, t.y - 4 - h, 6, h); // mast
    ctx.fillStyle = 'rgba(200,215,230,.35)'; ctx.fillRect(t.x - 3, t.y - 4 - h, 1.4, h);
    for (let k = 0; k < 3; k++) { const yy = t.y - 8 - k * 7 * up; ctx.fillStyle = '#b87333'; ctx.beginPath(); ctx.ellipse(t.x, yy, 8 - k * 1.5, 2.6, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 0.8; ctx.stroke(); } // copper coils
    const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = glow; ctx.drawImage(lightSprite('150,225,255'), t.x - 18, t.y - 4 - h - 18, 36, 36); ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = go;
    ctx.fillStyle = t.zapT > 0 ? '#ffffff' : '#bfefff'; ctx.beginPath(); ctx.arc(t.x, t.y - 4 - h, 4.5, 0, TAU); ctx.fill(); // the ball on top
    const f = t.life / t.maxLife; ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(t.x - 14, t.y + 12, 28, 3); ctx.fillStyle = f < 0.15 ? '#ff6a4a' : '#9fe8ff'; ctx.fillRect(t.x - 14, t.y + 12, 28 * f, 3);
  }
}
function drawArsAir(vis) {
  const go = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  if (!air25On()) for (const m of ARS.missiles) { // exhaust flame behind each Kestrel missile
    const b = m.b; if (!b.on || b.blast !== m.blast || !vis(b.x, b.y, 30)) continue;
    const a = Math.atan2(b.vy, b.vx), fl = 10 + Math.random() * 8;
    ctx.strokeStyle = 'rgba(255,180,90,.8)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - Math.cos(a) * fl, b.y - Math.sin(a) * fl); ctx.stroke();
    if (m.tgt && m.tgt.hp > 0) { ctx.fillStyle = 'rgba(255,90,60,' + (0.5 + 0.5 * Math.sin(G.t * 30)) + ')'; ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, TAU); ctx.fill(); } // seeker blink
  }
  if (!g25On()) for (const L of ARS.lances) { // the rail shot: a white-hot core, a blue sheath, a ring on the ground
    const f = 1 - L.t / 0.6, top = viewTopY(60);
    ctx.fillStyle = 'rgba(150,210,255,' + 0.35 * f + ')'; ctx.fillRect(L.x - 22 * f, top, 44 * f, L.y - top);
    ctx.fillStyle = 'rgba(255,255,255,' + 0.95 * f + ')'; ctx.fillRect(L.x - 5 * f, top, 10 * f, L.y - top);
    ctx.strokeStyle = 'rgba(190,230,255,' + f + ')'; ctx.lineWidth = 4 * f; ctx.beginPath(); ctx.arc(L.x, L.y, 30 + (1 - f) * 120, 0, TAU); ctx.stroke();
  }
  ctx.globalCompositeOperation = go;
}
/* screen space, after the world: brackets on the locked heavy and a ring that fills while the lock builds */
function drawLockOn() {
  const p = G.player, L = ARS.lock, w = !p.dead && curWeapon();
  if (!w || !w.def.lock || !L.t || L.t.hp <= 0 || G.t - L.seen > 0.2) return;
  const a = L.t, Z = SCALE, x = w2sx(a.x), y = w2sy(a.y, v25Z(a) + a.r * 0.5), R = (a.r + 12) * Z, on = L.k >= 1;
  const col = on ? '#ff4a2a' : '#ffc85a', c = R * 0.45, s = on ? 1 : 1.35 - 0.35 * L.k;
  ctx.save(); ctx.translate(x, y); if (!on) ctx.rotate((1 - L.k) * 0.8);
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.beginPath();
  for (const [ux, uy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const cx = ux * R * s, cy = uy * R * s; ctx.moveTo(cx - ux * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy - uy * c); }
  ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke();
  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.arc(0, 0, R * 0.6, 0, TAU); ctx.stroke();
  ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(0, 0, R * 0.6, -Math.PI / 2, -Math.PI / 2 + TAU * L.k); ctx.stroke();
  ctx.restore();
  ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.fillStyle = col;
  const txt = on ? 'LOCKED' : 'LOCKING'; ctx.strokeText(txt, x, y - R * s - 8); ctx.fillText(txt, x, y - R * s - 8);
}
/* drawPlayer (local frame, facing +x): the Kestrel's tube and seeker head */
function drawLockGun(p, w, bx, long, gh) {
  ctx.fillStyle = '#4a5a6a'; ctx.fillRect(-6, 1.5, long + 6, 9); ctx.fillStyle = 'rgba(210,230,250,.3)'; ctx.fillRect(-6, 1.5, long + 6, 2);
  ctx.fillStyle = '#1a1d22'; ctx.fillRect(long - 4, 0.5, 5, 11);
  ctx.fillStyle = '#22262c'; ctx.fillRect(8, -2.5, 8, 4); // seeker box
  const L = ARS.lock; ctx.fillStyle = L.k >= 1 ? '#ff4a2a' : L.t ? (Math.sin(G.t * 30) > 0 ? '#ffc85a' : '#5a4a2a') : '#3a5a3a'; ctx.fillRect(14.5, -1.8, 1.6, 2.4);
}
/* drawPlayer (local frame): the pavise plate on the off-hand side, curved round the front */
function drawPavise(p) {
  const k = p.pack; if (!k || k.id !== 'pavise') return;
  const up = k.sh > 0, f = up ? k.sh / k.maxSh : 0;
  ctx.lineCap = 'butt';
  ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 7.5; ctx.beginPath(); ctx.arc(1, 0, 18, -1.25, 0.05); ctx.stroke();
  ctx.strokeStyle = !up ? '#3a3e44' : k.hitT > 0 ? '#ffffff' : '#7e8a96'; ctx.lineWidth = 5.5; ctx.stroke();
  ctx.strokeStyle = up ? '#f2c230' : '#5a4a20'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(1, 0, 20.4, -1.2, 0); ctx.stroke(); // yellow rim
  ctx.fillStyle = 'rgba(20,24,28,.9)'; ctx.save(); ctx.rotate(-0.55); ctx.fillRect(17, -2.2, 2.4, 4.4); ctx.restore(); // view slit
  if (up && f < 0.4) { ctx.strokeStyle = 'rgba(30,30,30,.8)'; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.moveTo(15, -10); ctx.lineTo(18, -7); ctx.lineTo(16, -4); ctx.stroke(); } // dented
}

/* stratagem icons (48×48, class h = cream highlight) and the weapon silhouette, merged by 10-hud */
const ARS_ICON = {
  kestrel: '<g transform="rotate(-35 24 26)"><path d="M2 21h32v10H2zM34 19h7v14h-7zM10 31h6l-2 8H8z"/><path class="h" d="M13 17h9v4h-9z"/></g><path class="h" fill-rule="evenodd" d="M38 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm0 3a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"/><path class="h" d="M37 0h2v5h-2zM37 15h2v5h-2zM31 9h5v2h-5zM40 9h5v2h-5z"/>',
  stormrod: '<path d="M11 46l6-10h14l6 10z"/><path d="M21 11h6v25h-6z"/><path d="M14 15h20v4H14zM16 23h16v4H16zM18 31h12v3H18z"/><path class="h" d="M24 1a5 5 0 1 1 0 10 5 5 0 0 1 0-10z"/><path class="h" d="M37 4h8l-5 7h5L35 24l3-9h-4z"/>',
  lance: '<path d="M20 0h8v32h-8z"/><path class="h" d="M22.5 0h3v32h-3z"/><path fill-rule="evenodd" d="M24 29c6 0 11 3 11 7s-5 7-11 7-11-3-11-7 5-7 11-7zm0 4c-3.5 0-6 1.3-6 3s2.5 3 6 3 6-1.3 6-3-2.5-3-6-3z"/><path class="h" d="M3 37h8v2.5H3zM37 37h8v2.5h-8zM8 27l6 4-1.4 2-6-4zM40 27l-6 4 1.4 2 6-4z"/>',
  creep: '<path d="M10 33a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM22 21a7 7 0 1 1 0 14 7 7 0 0 1 0-14z"/><path class="h" fill-rule="evenodd" d="M36 3a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10z"/><path class="h" d="M30 36l6-6 6 6-2.5 2.5L36 35l-3.5 3.5zM30 44l6-6 6 6-2.5 2.5L36 43l-3.5 3.5z"/>',
  veil: '<path d="M3 38a6 6 0 0 1 7-8 9 9 0 0 1 15-4 8 8 0 0 1 14 3 6 6 0 0 1 6 9 5 5 0 0 1-3 6H6a5 5 0 0 1-3-6z"/><path class="h" d="M9 34a4 4 0 0 1 5-3 6 6 0 0 1 9-3l-1.5 3a3 3 0 0 0-5 2.5zM28 31a5 5 0 0 1 8 1l-2 2a3 3 0 0 0-5-.5z"/><path d="M22 1h4v10h-4z"/><path class="h" d="M18 9h12l-6 8z"/>',
  pavise: '<path d="M9 3h30v31L24 46 9 34z"/><path class="h" d="M13 13h22v4H13z"/><path class="h" d="M12.5 6.5h3v3h-3zM32.5 6.5h3v3h-3zM12.5 29h3v3h-3zM32.5 29h3v3h-3z"/><path class="h" d="M22.5 20h3v20l-1.5 1.2-1.5-1.2z"/>',
};
const ARS_WSIL = { kestrel: '<path d="M1 5h48v9H1zM49 4h8v11h-8zM12 14h5v6h-5zM24 14h4v4h-4zM18 1h10v4H18z"/><circle cx="60.5" cy="9.5" r="2.8"/>' };
