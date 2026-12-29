/* ===================== entities: state, player, aliens, bullets, effects ===================== */
const G = {
  state: 'menu', // menu | play | pause | over
  t: 0, time: 0, level: 1, world: null, player: null,
  aliens: [], beacons: [], pods: [], turrets: [], strikes: [], zones: [], booms: [], nades: [], jets: [], breaches: [],
  fires: [], gas: [], arcs: [], beams: [], lasers: [], mines: [], shields: [], active: [],
  shake: 0, cam: { x: 0, y: 0 }, kills: 0, deaths: 0, lives: 5, maxLives: 5,
  phase: 'obj', calls: null, extractT: -1, shuttle: null, overT: -1, result: null,
  cd: {}, menu: { open: false, input: '', ready: null, err: 0 }, maxAliens: 80, diff: DIFFS[1], tut: null, bonus: {}, wind: { x: 10, y: -4 }, stat: { fire: 0, gas: 0, bile: 0, stim: 0 }, windA: 0, lobs: [], puddles: [], patrols: [], breachEv: [], kick: { x: 0, y: 0 }, bloom: 0, falcon: { uses: {}, rearm: 0, re: {} }, carried: { c: 0, r: 0 }, sampleDrops: [], optDone: false, intro: null, zoom: 1, shots: 0, hits: 0, stratUsed: 0, hitMark: { t: 0, kill: false },
};

/* ---------- pools (no per-frame allocation) ---------- */
/* tells the JS engine up front that these fields hold fractions; found out one by one mid-fight, each makes it throw its compiled code away */
function warmShape(o) { for (const k in o) { const v = o[k]; if (typeof v === 'number') { o[k] = 0.5; o[k] = v; } } return o; }
const BULLETS = [];
for (let i = 0; i < 500; i++) BULLETS.push(warmShape({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, dmg: 0, from: 0, blast: null, color: '#fff', flame: false, pierce: false, hits: null, pen: 1, impact: 0, ff: null, src: null, pb: 0, ipen: 0, mz: 0, att: false, tx: null, ty: 0, loud: false,
  az: 0, vz: 0, za: 0, zd: 0, zg: 0, g0: 0, hg: 0, lift: 0, hz0: 0, hzd: 0 }));
let bulletIdx = 0;
function fireBullet(x, y, ang, speed, dmg, from, life, blast, color) {
  for (let n = 0; n < BULLETS.length; n++) {
    const b = BULLETS[bulletIdx];
    bulletIdx = (bulletIdx + 1) % BULLETS.length;
    if (b.on) continue;
    b.on = true; b.x = x; b.y = y; b.vx = Math.cos(ang) * speed; b.vy = Math.sin(ang) * speed;
    b.life = b.max = life; b.dmg = dmg; b.from = from; b.blast = blast || null; b.color = color || '#fff'; b.flame = false; b.pierce = false; b.hits = null; b.pen = 1; b.impact = 0; b.ff = null; b.src = null; b.pb = 0; b.ipen = 0; b.mz = 0; b.att = false; b.tx = null; b.loud = from === 0; b.g = null; b.wall = false; b.az = 0; b.vz = 0;
    if (G.world && G.world.h25) s25Launch(b, ang, speed, from); // 2.5D: height and slope (04l)
    return b;
  }
  return null;
}
/* explosive shots (rockets, grenade launcher, Gavel, autocannon, walker rockets) go off at the crosshair: b.tx/ty is the aim
   point's distance along the shot's own heading, at least minD out (so it never bursts in your face) and at most the range.
   updateBullets detonates the round there unless it hits something first. */
function armAt(b, x0, y0, minD, maxD) {
  if (!b) return;
  const l = Math.hypot(b.vx, b.vy) || 1, t = aimPoint(maxD), d = clamp(Math.hypot(t.x - x0, t.y - y0), minD, b.life * l);
  b.tx = x0 + b.vx / l * d; b.ty = y0 + b.vy / l * d;
}
const PARTS = [];
for (let i = 0; i < 1000; i++) PARTS.push(warmShape({ life: 0, max: 1, x: 0, y: 0, vx: 0, vy: 0, size: 1, color: '#fff', drag: 0.9, grow: 0, kind: 0, h: 0, vh: 0, bounced: false, ang: 0, sp: 0, add: -1 }));
let partIdx = 0;
function part(x, y, vx, vy, life, size, color, drag, grow) {
  const p = PARTS[partIdx]; partIdx = (partIdx + 1) % PARTS.length;
  p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.life = p.max = life; p.size = size; p.color = color; p.drag = drag == null ? 0.9 : drag; p.grow = grow || 0;
  p.kind = 0; p.h = 0; p.vh = 0; p.bounced = false; p.ang = 0; p.sp = 0; p.add = -1; // add: additive blend, looked up lazily when drawn
  return p;
}
function brass(x, y, ea, len, col) { // an ejected casing (kind 8): thrown sideways and up, spinning; shotgun hulls are red
  const sp = rand(110, 170), q = part(x, y, Math.cos(ea) * sp, Math.sin(ea) * sp, rand(1.4, 2), len, col || '#d9a441', 0.97);
  q.kind = 8; q.h = 6; q.vh = rand(150, 230); q.ang = Math.random() * TAU; q.sp = rand(-28, 28); return q;
}
const DECALS = [];
for (let i = 0; i < 400; i++) DECALS.push({ on: false, x: 0, y: 0, r: 0, color: '', rot: 0, kind: 0 });
let decalIdx = 0;
const SCAR_DUMMY = { on: false, x: 0, y: 0, r: 0, rot: 0 };
function decal(x, y, r, color, kind) {
  if ((kind === 2 || kind === 4) && G.world && G.world.scars) { addScar({ x, y, r, k: kind, rot: Math.random() * TAU, t0: G.t }); return SCAR_DUMMY; } // lasting, baked into the ground tiles
  const d = DECALS[decalIdx]; decalIdx = (decalIdx + 1) % DECALS.length;
  d.on = true; d.x = x; d.y = y; d.r = r; d.color = color; d.kind = kind || 0; d.rot = Math.random() * TAU; d.t0 = G.t; d.vx = 0; d.vy = 0; d.spin = 0; d.z = 0; d.body = 0; d.big = false;
  return d;
}
/* a kill shoves the corpse along the killing blow: it slides (and spins a little) and settles in ~0.3 s. Drawn by corpseOff (07-art). */
function corpseKick(cd, a, kx, ky) {
  if (G.world.h25) { if (cd && cd !== SCAR_DUMMY) corpse25(cd, a, kx, ky); return; } // 2.5D: a real flying body (04k)
  const k = Math.hypot(kx, ky); if (!k || !cd || cd === SCAR_DUMMY) return;
  const v = Math.min(k * 0.4, 380) * Math.pow(11 / Math.max(11, a.r), (a.d && a.d.hvy) || a.r > 24 ? 1.1 : 0.7);
  cd.vx = kx / k * v; cd.vy = ky / k * v; cd.spin = rand(-1, 1) * v / 120;
}
function burst(x, y, n, color, speed, life, size) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, s = speed * (0.3 + Math.random());
    part(x, y, Math.cos(a) * s, Math.sin(a) * s, life * (0.6 + Math.random() * 0.6), size * (0.6 + Math.random() * 0.8), color, 0.88);
  }
}

/* ---------- messages ---------- */
/* voice barks: a short subtitle line, at most one every 4 s (our own lines) */
const BARKS = {
  throw: ['Calling it in!', 'Beacon out!', 'Marking the spot!', 'Incoming, stand clear!'],
  reload: ['Reloading!', 'Swapping mags!', 'Cover me, reloading!'],
  lowhp: ['Need a stim!', 'I\'m hit bad!', 'Patching up soon!'],
  kills: ['Bugs down!', 'That\'s how Liberty does it!', 'Next!', 'Keep them coming!'],
  nest: ['Nest\'s gone!', 'Hole sealed for good!'],
  extract: ['Heron, we\'re ready!', 'Hold the pad!'],
  leg: ['Leg\'s hit. Stim it.', 'Leg\'s gone stiff!', 'Can\'t run on this leg!'],
  arm: ['Arm\'s hit. Aim\'s off.', 'Can\'t hold it steady!', 'Arm\'s shot. Stim it.'],
};
function bark(kind) {
  if ((G.barkCD || 0) > 0) return;
  const L = BARKS[kind]; G.bark = { text: L[(Math.random() * L.length) | 0], t: 1.5 }; G.barkCD = 4;
}
function msg(text, color) {
  G.msgs = G.msgs || [];
  const dup = G.msgs.find(m => m.text === text);
  if (dup) { dup.t = 4.5; dup.count++; G.msgDirty = true; return; }
  const priority = /failed|killed|no reinforcements|lost|breach|interrupted|incoming|critical|destroyed|evacuat|depart|left orbit|blocked|unsafe|clear!/i.test(text) ? 2
    : /injured|shield down|bleeding|empty|damaged|jammed|dropped|out of ammo/i.test(text) ? 1 : 0;
  G.msgs.push({ text, color: color || '#fff', t: 4.5, priority, count: 1 });
  if (G.msgs.length > 4) {
    const lowest = Math.min(...G.msgs.map(m => m.priority));
    G.msgs.splice(G.msgs.findIndex(m => m.priority === lowest), 1);
  }
  G.msgDirty = true;
}

/* ---------- player ---------- */
function primaryId() { const id = SAVE.primary; return PRIMARIES.includes(id) && isUnlocked(id) ? id : 'rifle'; }
function sidearmId() { const id = SAVE.sidearm; return SIDEARMS.includes(id) && isUnlocked(id) ? id : 'pistol'; }
function nadeId() { if (G.range?.nade) return G.range.nade; const id = SAVE.nade; return THROWABLES[id] && isUnlocked(id) ? id : 'frag'; }
function hasBooster(id) { return SAVE.booster === id && (!UNLOCK_COST[id] || isUnlocked(id)); } // a locked booster in an edited save does nothing
function armourId() { const id = SAVE.armour; return ARMOUR_BY_ID[id] && isUnlocked(id) ? id : DEFAULT_ARMOUR; }
function armour() { return ARMOUR_BY_ID[armourId()]; }
function armourWt() { return ARMOUR_WT[armour().wt]; }
function armourHas(k) { return armour().pas === k; }
function moduleLvl(id) { return DEV ? SHIP_TIER_COST.length : (SAVE.ship && SAVE.ship[id]) | 0; }
function hasModule(id, tier) { return moduleLvl(id) >= (tier || 1); }
function cdFactor() { return [1, 0.9, 0.82, 0.75][moduleLvl('cannons')]; }
function maxNades() { return 4 + Math.min(2, moduleLvl('armory')) + (hasPerk('nade') ? 1 : 0) + (armourHas('bandolier') ? 2 : 0) + gearSum('nades') + THROWABLES[nadeId()].extra; }
function maxStims() { return 4 + Math.min(2, moduleLvl('armory')) + (hasModule('medical', 3) ? 2 : 0) + (hasPerk('stim') ? 1 : 0) + (armourHas('medkit') ? 2 : 0) + gearSum('stims'); }
function makePack(id) {
  const d = PACKS[id], eng = hasModule('engineering', 2);
  return { id, def: d, cd: 0, charges: d.charges ? d.charges + (eng ? 1 : 0) : 0, ammo: d.ammo ? d.ammo + (eng ? 100 : 0) : 0, maxAmmo: d.ammo ? d.ammo + (eng ? 100 : 0) : 0,
    sh: d.hp ? d.hp + (eng ? 50 : 0) : 0, maxSh: d.hp ? d.hp + (eng ? 50 : 0) : 0, shT: 0, hitT: 0, dogA: 0, fireT: 0, target: null, retarget: 0 };
}
/* X: use the backpack (jump or supply); the guard dog and the shield work on their own */
function usePack() {
  const p = G.player, k = p.pack;
  if (!k || p.dead || p.dropT > 0 || p.ragT > 0 || p.jumpT > 0 || G.menu.open || G.termPanel) return;
  if (k.def.use) { k.def.use(p, k); return; } // gear packs (02c)
  if (k.id === 'jump') {
    if (k.cd > 0) { AU.play('err'); return; }
    let mx = 0, my = 0;
    if (keys.KeyW || keys.ArrowUp) my -= 1; if (keys.KeyS || keys.ArrowDown) my += 1; if (keys.KeyA || keys.ArrowLeft) mx -= 1; if (keys.KeyD || keys.ArrowRight) mx += 1;
    const l = Math.hypot(mx, my), a = l > 0 ? Math.atan2(my, mx) : p.ang;
    p.jumpT = p.jumpMax = 0.55; p.jvx = Math.cos(a) * k.def.dist / 0.55; p.jvy = Math.sin(a) * k.def.dist / 0.55; k.cd = k.def.cd; p.diveT = 0; p.proneT = 0; // a reload in progress keeps going
    for (let i = 0; i < 10; i++) { const q = part(p.x, p.y, rand(-80, 80), rand(-80, 80), 0.8, 9, 'rgba(160,150,140,.4)', 0.92, 16); q.kind = 3; }
    AU.play('jump'); addLight(p.x, p.y, 200, '255,170,90', 0.2, 1);
  } else if (k.id === 'supplypack') {
    if (k.charges <= 0) { msg('Supply pack empty', '#ff9a3a'); AU.play('err'); return; }
    const need = p.weapons.some(w => reserveGain(w, 1)) || p.nades < maxNades() || p.stims < maxStims();
    if (!need) { msg('Already full'); return; }
    k.charges--;
    replenish(p, 0.5);
    p.nades = Math.min(maxNades(), p.nades + 1); p.stims = Math.min(maxStims(), p.stims + 1);
    msg('Supply pack: resupplied (' + k.charges + ' left)', '#7dff8a'); AU.play('supply');
  }
}
function makeWeapon(id) { const d = attDef(id); /* primaries: a copy with attachments fitted (04g) */ return { id, def: d, ammo: d.mag, mags: d.mags }; }
function newPlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, r: 13, hp: 100, ang: -Math.PI / 2, weapons: [makeWeapon(primaryId()), null, makeWeapon(sidearmId())], cur: 0, lastMain: 0, burstN: 0, pack: null, jumpT: 0,
    fireT: 0, reloadT: 0, stims: maxStims(), nades: maxNades() - 1, stam: 1, dead: false, respawnT: 0, inv: 0, walk: 0, hurtT: 0,
    dropT: 1.1, healT: 0, sprint: false, meleeT: 0, swing: 0, swingSide: 1, diveT: 0, proneT: 0, ragT: 0, ragAng: 0, spin: 0, rvx: 0, rvy: 0, dvx: 0, dvy: 0, diveA: 0,
  };
}
function curWeapon() { const p = G.player; return p.weapons[p.cur] || p.weapons[0]; }
function screenToWorld(sx, sy) { // 2.5D: the ground point under the cursor at aiming height (01b-view25d); top-down it is the old maths
  if (V25.on) { const q = s2wGround(sx, sy, V25.AIM_Z); return { x: q.x, y: q.y }; }
  return { x: (sx - VW / 2) / SCALE + G.cam.x, y: (sy - VH / 2) / SCALE + G.cam.y };
}

function startReload() {
  const p = G.player, w = curWeapon();
  if (w.def.w2) { w2StartReload(p, w); return; } // support weapons with their own reloads (04e-weapons2)
  if (w.def.gearReload && w.def.gearReload(p, w)) return; // gear packs (02c): a weapon's own R
  if (p.reloadT > 0 || p.dead || w.ammo >= w.def.mag || w.mags <= 0) return;
  p.reloadT = p.reloadMax = w.def.reload * (p.cur === 1 && hasModule('engineering', 3) ? 0.75 : 1) * (armourHas('hands') ? 0.75 : 1) * gearMul('reload', p, w) * (injured('arm') ? INJ.armReload : 1); AU.play('reload', w.id); if (w.def.mag > 1) bark('reload'); // single-shot weapons reload every shot: no bark spam
  if (w.def.mag > 1) { const md = decal(p.x + rand(-6, 6), p.y + rand(-6, 6), 3, '#25272b', 6); md.rot = p.ang + rand(-1, 1); } // the old magazine drops, with whatever was left in it
  if (G.tut) G.tut.reloaded = true;
}
/* slots: 0 primary, 1 support, 2 sidearm. Q / wheel toggle primary and support (sidearm if there's no support); from the sidearm they go back. 3 again goes back too. */
function swapWeapon(i) {
  const p = G.player;
  if (i == null) i = p.cur === 2 ? p.lastMain : p.cur ? 0 : p.weapons[1] ? 1 : 2;
  else if (i === 2 && p.cur === 2) i = p.lastMain;
  if (!p.weapons[i]) i = i === 1 ? 0 : i;
  if (!p.weapons[i] || i === p.cur) return;
  if (p.cur !== 2) p.lastMain = p.cur;
  p.cur = i; p.reloadT = 0; p.burstN = 0; p.fireT = i === 2 ? 0.08 : 0.25; AU.play('equip'); // the sidearm draws fast
}
function throwGrenade() {
  const p = G.player;
  if (p.dead || p.dropT > 0 || p.nades <= 0) return;
  if (THROWABLES[nadeId()].throw && THROWABLES[nadeId()].throw(p)) return; // gear packs (02c): thrown its own way
  p.nades--;
  const m = aimPoint(320 * gearMul('throw', p));
  const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy) || 1;
  const k = nadeId();
  G.nades.push({ x: p.x, y: p.y, sx: p.x, sy: p.y, tx: m.x, ty: m.y, t: 0, flight: 0.25 + d / 700, fuse: THROWABLES[k].fuse || (k === 'contact' ? 9 : k === 'frag' ? 1.6 : 1.1), k });
  if (G.world.h25) nadeThrow(G.nades[G.nades.length - 1]); // 2.5D: a real arc over the terrain (04k)
  AU.play('nade');
}
function useStim() {
  const p = G.player;
  if (p.dead || p.stims <= 0 || (p.hp >= 100 && !(hasModule('medical') && p.stam < 1) && !injNeedsStim(p))) return; // with the Medical Bay a stim at full health still refills stamina; a stim also fixes hurt limbs and bleeding
  p.stims--; p.healT = 1; G.stat.stim = 0.9; AU.play('stim'); if (hasModule('medical')) p.stam = 1; injStim(p); if (hasBooster('rush')) { p.rushT = 6; p.stam = 1; } // Adrenal Dose booster (06e)
  burst(p.x, p.y, 12, '#7dff8a', 80, 0.6, 3);
}
/* melee: V or middle mouse. Hits every alien in an arc in front of the soldier. */
const MELEE_HITS = [];
function meleeAttack() {
  const p = G.player;
  if (p.dead || p.dropT > 0 || p.meleeT > 0 || G.menu.open) return;
  const m = MELEE[SAVE.melee] || MELEE.knife;
  if (m.attack && m.attack(p, m)) return; // gear packs (02c)
  p.meleeT = m.cd; p.swing = 0.2; p.swingSide = -p.swingSide;
  MELEE_HITS.length = 0;
  queryAliens(p.x, p.y, m.range + p.r + ALIEN_REACH); // hit test is d < range + a.r + p.r
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]];
    if (a.hp <= 0 || a.emerge > 0 || a.under) continue;
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy);
    if (d > m.range + a.r + p.r || (G.world.h25 && !s25Reach(a))) continue; // 2.5D: not up or down a cliff (04l)
    if (d > a.r + 6 && Math.abs(angDiff(p.ang, Math.atan2(dy, dx))) > m.arc / 2) continue;
    MELEE_HITS.push(a);
  }
  if (G.tut && MELEE_HITS.some(a => a.tut)) G.tut.melee = (G.tut.melee || 0) + 1; // the tutorial's melee step wants a hit on its target
  let tdN = 0;
  for (const a of MELEE_HITS) { // act after the NEAR loop (damageAlien never queries, but keep the rule)
    if (tryTakedown(a, p)) { tdN++; continue; } // an unaware bug: silent takedown (04i-stealth)
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 1;
    const mk = damageAlien(a, m.dmg, dx / d * m.knock, dy / d * m.knock, false, m.pen);
    if (a.hp > 0 && m.stun && mk !== 'bounce') { /* a punch that bounces off armour doesn't daze */ a.stun = Math.max(a.stun || 0, m.stun); a.vx = dx / d * m.knock * 0.4; a.vy = dy / d * m.knock * 0.4; }
    if (m.hit) m.hit(a, p, mk); // gear packs (02c)
    burst(a.x - dx / d * a.r, a.y - dy / d * a.r, 6, SAVE.melee === 'fists' ? '#fff1c0' : a.d.color, 120, 0.25, 2.5);
  }
  if (tdN && tdN === MELEE_HITS.length) return; // a clean takedown makes no other sound
  AU.play(MELEE_HITS.length ? m.sound || (SAVE.melee === 'fists' ? 'punch' : 'slash') : 'swing');
  if (MELEE_HITS.length) G.shake = Math.max(G.shake, SAVE.melee === 'fists' ? 3 : 2);
}

/* dive: C or Ctrl. 0.45 s forward at 1.6x, then 0.35 s getting up; costs 25% stamina */
function startDive() {
  const p = G.player;
  if (p.dead || p.dropT > 0 || p.jumpT > 0 || p.diveT > 0 || p.proneT > 0 || p.ragT > 0 || p.stam < 0.25 || G.menu.open || G.termPanel) return;
  let mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0), my = (keys.KeyS || keys.ArrowDown ? 1 : 0) - (keys.KeyW || keys.ArrowUp ? 1 : 0);
  if (!mx && !my) { mx = Math.cos(p.ang); my = Math.sin(p.ang); }
  const l = Math.hypot(mx, my) || 1;
  const dl = injured('leg') ? INJ.legDive : 1; // a hurt leg: a short dive
  p.stam -= 0.25; p.diveA = Math.atan2(my, mx); p.dvx = mx / l * 165 * 1.6 * dl; p.dvy = my / l * 165 * 1.6 * dl; p.diveT = 0.45;
  AU.play('swing');
}

/* the point the player is aiming at, clamped to maxD from the player */
function aimPoint(maxD) {
  const p = G.player;
  const m = screenToWorld(mouse.sx, mouse.sy);
  let tx = m.x, ty = m.y;
  if (p.sway) { const c = Math.cos(p.sway), s = Math.sin(p.sway), ox = tx - p.x, oy = ty - p.y; tx = p.x + ox * c - oy * s; ty = p.y + ox * s + oy * c; } // a hurt arm wobbles the aim
  const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
  if (d > maxD) { tx = p.x + (dx / d) * maxD; ty = p.y + (dy / d) * maxD; }
  return { x: clamp(tx, 20, G.world.W - 20), y: clamp(ty, 20, G.world.H - 20) };
}

const HITDIR = [];
for (let i = 0; i < 4; i++) HITDIR.push({ ang: 0, t: 0 });
let hitIdx = 0;
function hurtPlayer(dmg, quiet, sx, sy, cause) {
  const p = G.player;
  if (p.dead || p.inv > 0 || p.dropT > 0 || G.state !== 'play' || G.result) return;
  if (G.tut) dmg *= 0.25; // the tutorial is forgiving
  if (hasBooster('vitals')) dmg *= 0.8;
  dmg *= G.diff.dmg;
  if (p.mech) { walkerHurt(p.mech, dmg, quiet, sx, sy); return; } // the walker takes the hit
  if (p.car) { dmg = roverHurt(p.car, dmg, quiet, sx, sy); if (dmg <= 0) return; } // the rover soaks most of it (05c-rover)
  if (p.emp && (dmg = empShield(p, dmg, quiet, sx, sy)) <= 0) return; // the gun shield takes frontal hits (05c-emplace)
  if (p.pack && p.pack.id === 'pavise' && (dmg = pavBlock(p, dmg, quiet, sx, sy)) <= 0) return; // the pavise plate takes frontal hits (05d-arsenal)
  if ((dmg = gearVal('hurt', dmg, p, quiet, sx, sy)) <= 0) return; // gear packs (02c): packs and armour that soak a hit
  dmg *= armourWt().dmg; // armour weight class (the walker's own armour ignores it)
  const src = cause || G.hitBy || (G.faction === MACH_ID ? 'the Tithe' : G.faction === CODA_ID ? 'the Coda' : 'the bugs');
  const k = p.pack;
  if (k && k.id === 'shieldpack' && k.sh > 0) { // the shield bubble soaks damage first
    const ab = Math.min(k.sh, dmg); k.sh -= ab; dmg -= ab; k.shT = k.def.delay; k.hitT = 0.15;
    COMBAT.damage(p, src, 0, ab);
    if (k.sh <= 0) { p.shieldLostT = G.time + 1.25; msg('Shield down!', '#4fc3ff'); AU.play('shieldbreak'); }
    if (dmg <= 0) { if (!quiet) AU.play('shieldhit'); return; }
  }
  const hpBefore = p.hp;
  p.hp -= dmg; p.calmT = 0; G.lastHit = src;
  COMBAT.damage(p, src, Math.min(hpBefore, dmg));
  if (hpBefore >= 35 && p.hp < 35 && p.hp > 0) bark('lowhp'); p.hurtT = Math.max(p.hurtT, quiet ? 0.12 : 0.3);
  if (!quiet) { G.shake = Math.max(G.shake, clamp(4 + dmg * 0.25, 3, 14)); AU.play('hurt'); burst(p.x, p.y, 6, '#d33', 90, 0.4, 3); if (dmg >= 30) AU.muffle(0.4); }
  if (sx != null) { const h = HITDIR[hitIdx]; hitIdx = (hitIdx + 1) % HITDIR.length; h.ang = Math.atan2(sy - p.y, sx - p.x); h.t = 0.8; }
  gearRun('hurtDone', p, hpBefore - p.hp, quiet);
  if (p.hp <= 0 && !gearAny('lethal', p)) killPlayer(); // gear packs (02c): true = saved, and the hook has set p.hp above 0
}
function killPlayer() {
  const p = G.player;
  if (G.range || G.tut) {
    p.hp = 100; p.inv = 2; injClear(p);
    if (G.range) rangeEnd(false, 'Out of health. Reset the drill to try again.');
    else msg('Practice recovery · full health');
    return;
  }
  if (p.dead) return;
  if (p.mech) exitWalker(p, true);
  if (p.car) exitRover(p, true);
  if (p.emp) leaveEmplace(p, true);
  if (p.jumpT > 0) { pushOut(p, p.r, 380); p.jumpT = 0; } // killed mid-jump: drop onto free ground so the gear can be picked up
  if (G.world.h25 && (p.z > 0 || p.rag25)) ground25(p); // 2.5D: killed in the air (04k)
  p.deadX = p.x; p.deadY = p.y; p.deadAng = p.ragT > 0 ? p.ragAng : p.ang; p.deadT = G.t;
  if (p.hp > 0 && G.lastHit) COMBAT.damage(p, G.lastHit, p.hp); // instant death, e.g. the Sunder Charge
  COMBAT.died(p);
  p.dead = true; p.hp = 0; G.deaths++;
  if (p.recap.self) G.ffDeaths = (G.ffDeaths || 0) + 1;
  G.lastCause = p.recap.src;
  G.shake = Math.max(G.shake, 12); p.hurtT = 1.2; AU.muffle(1.5); AU.play('pdeath');
  burst(p.x, p.y, 30, '#b22', 160, 0.8, 4);
  decal(p.x, p.y, 26, 'rgba(120,10,10,.55)', 1);
  G.menu.open = false; G.menu.ready = null; G.menu.input = '';
  COMBAT.dropGear(p);
  if (G.departed) { p.respawnT = 999; msg('No destroyer, no reinforcements.', '#ff6b5a'); G.overT = 2.5; G.result = 'lose'; G.failWhy = 'Killed after the destroyer left orbit'; }
  else if (G.lives > 0) { G.lives--; p.respawnT = hasModule('hellpod', 3) ? 2 : 4; }
  else { p.respawnT = 999; msg('No reinforcements left.', '#ff6b5a'); G.overT = 2.5; G.result = 'lose'; G.failWhy = 'Out of reinforcements'; }
}
function respawn() {
  const p = G.player;
  const { x, y } = COMBAT.landing(p);
  COMBAT.resetLife(p);
  injClear(p); p.x = x; p.y = y; p.vx = p.vy = 0; p.hp = 100; p.dead = false; p.ragT = p.diveT = p.proneT = p.jumpT = p.healT = 0; p.z = 0; p.rag25 = false; p.jz = null; p.stam = 1; p.dropT = 2.8; p.inv = 0; p.reinforce = true; // blue beam first, then the pod (steerable with WASD)
  msg(G.departed || !G.lives ? 'FINAL LIFE · Steer your pod clear of danger' : 'Steer the pod · ' + G.lives + ' in reserve', '#8fdcff');
  p.weapons[0] = makeWeapon(primaryId()); p.weapons[2] = makeWeapon(sidearmId()); p.cur = 0; p.lastMain = 0; p.burstN = 0; p.reloadT = 0;
  p.stims = Math.max(p.stims, 2); p.nades = Math.max(p.nades, 2);
  if (hasBooster('packed')) { p.weapons[0].mags = p.weapons[0].def.maxMags; p.stims = Math.max(p.stims, maxStims()); p.nades = Math.max(p.nades, maxNades()); }
}

function jumpStomp(p) { // landing a jump knocks small bugs away and stuns them, and dents the big ones
  queryAliens(p.x, p.y, 60 + ALIEN_REACH); const hit = [];
  for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp > 0 && a.emerge <= 0 && !a.under && !(a.h > 20) && !(G.world.h25 && Math.abs(h25Above(a.x, a.y, p.x, p.y)) > 30) && d2(a.x, a.y, p.x, p.y) < (60 + a.r) ** 2) hit.push(a); }
  for (const a of hit) {
    const dx = a.x - p.x, dy = a.y - p.y, l = Math.hypot(dx, dy) || 1;
    if (a.r <= 15) { a.stun = Math.max(a.stun || 0, 0.8); a.x += dx / l * 20; a.y += dy / l * 20; pushOut(a, a.r); damageAlien(a, 25, dx / l * 200, dy / l * 200, true, 3); }
    else damageAlien(a, 40, dx / l * 100, dy / l * 100, true, 3);
  }
  G.booms.push({ x: p.x, y: p.y, r: 60, t: 0.05, max: 0.35, color: '255,200,140', stun: 1 }); G.shake = Math.max(G.shake, 4);
}
function footprint(p) { // boot prints every 26 units walked, stamped into the ground for good
  if (p.fpX == null || d2(p.x, p.y, p.fpX, p.fpY) > 80 * 80) { p.fpX = p.x; p.fpY = p.y; return; }
  const dx = p.x - p.fpX, dy = p.y - p.fpY;
  if (dx * dx + dy * dy < 26 * 26) return;
  const a = Math.atan2(dy, dx), sd = (p.fpS = -(p.fpS || 1)) * 3.5, frost = G.world.pal.deco === 'frost';
  const tf = typeof terrFoot === 'function' ? terrFoot(p) : null; // mud and deep snow leave deeper prints, water none (06e)
  if (tf !== false) addScar({ x: p.x - Math.sin(a) * sd, y: p.y + Math.cos(a) * sd, r: tf ? tf.r : 5, k: 5, rot: a, t0: G.t, c: tf ? tf.c : frost ? 'rgba(62,78,104,.5)' : 'rgba(26,16,8,.32)' });
  p.fpX = p.x; p.fpY = p.y;
}
function updatePlayer(dt) {
  const p = G.player;
  if (p.dead) {
    p.respawnT -= dt;
    if (p.respawnT <= 0 && G.result == null) respawn();
    return;
  }
  if (hasModule('medical', 2)) { p.calmT = (p.calmT || 0) + dt; if (p.calmT > 5 && p.hp < 50) p.hp = Math.min(50, p.hp + dt * 2); } // Medical Bay: slow regen out of combat
  if (p.dropT > 0) { // arriving in a drop pod
    p.dropT -= dt;
    if (p.reinforce && !G.menu.open) { // steer the reinforcement pod
      let sx = 0, sy = 0;
      if (keys.KeyW || keys.ArrowUp) sy -= 1; if (keys.KeyS || keys.ArrowDown) sy += 1;
      if (keys.KeyA || keys.ArrowLeft) sx -= 1; if (keys.KeyD || keys.ArrowRight) sx += 1;
      const sl = Math.hypot(sx, sy);
      if (sl > 0) { p.x += sx / sl * 260 * dt; p.y += sy / sl * 260 * dt; }
      p.x = clamp(p.x, 20, G.world.W - 20); p.y = clamp(p.y, 20, G.world.H - 20); pushOut(p, p.r + 8);
    }
    if (p.reinforce) COMBAT.descend(p);
    if (p.dropT < 1.1 && p.dropT + dt >= 1.1) AU.play('podfall');
    if (p.dropT < 1.1) podSparks(p.x, p.y, p.dropT / 1.1);
    if (p.dropT <= 0) { landImpact(p.x, p.y, false, 'hatch'); p.inv = 1.5; p.climbT = 0.4; p.reinforce = false; }
    return;
  }
  p.inv = Math.max(0, p.inv - dt);
  w2Tick(p, dt); // charge cool-downs, beam heat, spent tubes (04e-weapons2)
  { const mu = CM.mute; if (mu) for (const k in mu) if (!keys[k]) delete mu[k]; } // un-mute released code keys before any branch: the walker, rover and gun seats return early, and a key left muted there stopped them moving that way
  if (p.mech && pilotWalker(p, dt)) return; // piloting the walker: its own movement and weapons
  if (p.car && driveRover(p, dt)) return; // driving the rover (05c-rover)
  if (p.emp && manEmplace(p, dt)) return; // manning an emplacement (05c-emplace)
  if (p.pack) updatePack(p, dt);
  p.hurtT = Math.max(0, p.hurtT - dt);
  p.meleeT = Math.max(0, p.meleeT - dt); p.swing = Math.max(0, p.swing - dt); p.climbT = Math.max(0, (p.climbT || 0) - dt);
  if (p.hp < 35) { p.heartT = (p.heartT || 0) - dt; if (p.heartT <= 0) { p.heartT = 0.9; AU.play('heart'); } }
  if (p.healT > 0) { p.healT -= dt; p.hp = Math.min(100, p.hp + 100 * dt); }
  updateInjury(p, dt); // limb injuries: aim sway, bleeding (04c-injury)

  // aim
  { const m = screenToWorld(mouse.sx, mouse.sy); p.ang = closeAim(p,m) + (p.sway || 0); }

  // ragdoll (flung by a blast), dive and getting up: no other actions
  if (p.ragT > 0) {
    if (G.world.h25) { ragStep25(p, dt); return; } // 2.5D: flung through the air, off ledges too (04k)
    p.ragT -= dt; p.ragAng += p.spin * dt; p.x += p.rvx * dt; p.y += p.rvy * dt;
    const f = Math.pow(0.03, dt); p.rvx *= f; p.rvy *= f; p.vx = p.vy = 0; pushOut(p, p.r, 380);
    if (p.ragT <= 0) for (let i = 0; i < 8; i++) { const q = part(p.x, p.y, rand(-90, 90), rand(-90, 90), 1, 8, 'rgba(150,130,110,.4)', 0.92, 14); q.kind = 3; }
    return;
  }
  if (G.world.h25 && p.z > 0 && p.jumpT <= 0) { h25Fall(p, dt); if (p.dead) return; } // 2.5D: falling after a dive off an edge (04m)
  if (p.reloadT > 0 && (p.diveT > 0 || p.jumpT > 0 || p.proneT > 0) && curWeapon().def.w2) w2ReloadTick(p, curWeapon(), dt);
  else if (p.reloadT > 0 && (p.diveT > 0 || p.jumpT > 0 || p.proneT > 0)) { p.reloadT -= dt; if (p.reloadT <= 0) { const rw = curWeapon(); rw.ammo = rw.def.mag; if (!rw.def.inf) rw.mags--; p.reloadT = 0; } } // reloading carries on through dives and jumps
  if (p.diveT > 0) {
    p.diveT -= dt; moveOnFoot(p,p.dvx * dt,p.dvy * dt,false); p.vx = p.dvx * 0.3; p.vy = p.dvy * 0.3;
    if (p.diveT <= 0) { p.proneT = 0.35; for (let i = 0; i < 6; i++) { const q = part(p.x, p.y, rand(-70, 70), rand(-70, 70), 0.8, 7, 'rgba(150,130,110,.4)', 0.92, 12); q.kind = 3; } }
    return;
  }
  if (p.proneT > 0) { p.proneT -= dt; p.vx *= 0.8; p.vy *= 0.8; return; }
  if (p.jumpT > 0) { // jump pack: flies over bugs and rocks, lands where it can
    if (G.world.h25) jumpStep25(p, dt); // 2.5D: up onto ledges and down again (04k)
    else { p.jumpT -= dt; p.x += p.jvx * dt; p.y += p.jvy * dt; p.vx = p.jvx * 0.2; p.vy = p.jvy * 0.2; }
    if (Math.random() < dt * 40) part(p.x - p.jvx * 0.02, p.y - p.jvy * 0.02 + 6, rand(-30, 30), rand(10, 60), 0.3, rand(3, 5), Math.random() < 0.5 ? '#ffb04a' : '#ffe08a', 0.9);
    if (p.jumpT <= 0) { pushOut(p, p.r, 380); for (let i = 0; i < 8; i++) { const q = part(p.x, p.y, rand(-90, 90), rand(-90, 90), 0.9, 8, 'rgba(150,130,110,.4)', 0.92, 14); q.kind = 3; } AU.play('jumpland'); jumpStomp(p); }
    return;
  }

  // move
  let mx = 0, my = 0;
  const mu = CM.mute || {};
  const kd = k => keys[k] && !mu[k], typingArrows = G.menu.open && CM.via === 'arrows';
  if ((!G.menu.open || typingArrows) && !G.termPanel) { // while typing a code with the arrows, WASD still moves (slower)
    const ar = !typingArrows;
    if (kd('KeyW') || (ar && kd('ArrowUp'))) my -= 1;
    if (kd('KeyS') || (ar && kd('ArrowDown'))) my += 1;
    if (kd('KeyA') || (ar && kd('ArrowLeft'))) mx -= 1;
    if (kd('KeyD') || (ar && kd('ArrowRight'))) mx += 1;
    if (typingArrows) { mx *= 0.6; my *= 0.6; }
  }
  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }
  const wantSprint = (keys.ShiftLeft || keys.ShiftRight) && len > 0.1;
  const wantFire = mouse.down && !mouse.consumed && !G.menu.ready && !G.menu.open && p.reloadT <= 0 && !(carrying() && !curWeapon().def.oneHand); // pulling the trigger ends a sprint
  p.sneak = !!(keys.AltLeft || keys.AltRight); // Alt: sneak (04i-stealth)
  if (p.stam <= 0.02) p.windDown = true;
  else if (p.stam >= 0.20) p.windDown = false; // stop the one-frame sprint/recovery loop at exhaustion
  p.sprint = wantSprint && (!p.windDown || (typeof lastWind === 'function' && lastWind(p, dt))) && !wantFire && !p.sneak; // Last Wind booster burns HP (06e)
  const lungs = hasBooster('lungs'), heat = G.hz && G.hz.k === 'heat' ? 0.5 : 1;
  if (p.sprint) p.stam = Math.max(0, p.stam - dt * (lungs ? 0.18 : 0.28) * (injured('leg') ? 1.6 : 1)); else p.stam = Math.min(1, p.stam + dt * (len > 0.1 ? 0.12 : 0.22) * (lungs ? 1.4 : 1) * heat * envStam() * armourWt().stam);
  const wcur = curWeapon(), held = carrying();
  const slow = (p.reloadT > 0 ? 0.85 : 1) * (wcur.def.heavy ? 0.85 : 1) * (held ? 0.65 : 1) * (G.hz && G.hz.quake > 0 && !hasBooster('surefoot') ? 0.55 : 1) * (typeof terrSpeed === 'function' ? terrSpeed(p) : 1) * (G.world.h25 ? h25SlopeMul(p.x, p.y, mx, my) : 1); // 2.5D: slopes (04m)
  const sp = 165 * (p.sprint ? (injured('leg') ? INJ.legSprint : 1.55) : p.sneak ? STEALTH.sneakSpd : 1) * slow * injSpeed(p, slow) * armourWt().spd * gearMul('speed', p); // a hurt leg limps (capped against the other slows)
  const k = 1 - Math.exp(-dt * 14);
  p.vx = lerp(p.vx, mx * sp, k); p.vy = lerp(p.vy, my * sp, k);
  moveOnFoot(p, (p.vx + WX.px) * dt, (p.vy + WX.py) * dt, len > 0.1);
  footprint(p);
  p.walk += Math.hypot(p.vx, p.vy) * dt * 0.06;

  // weapon
  const w = curWeapon(), d = w.def;
  if (d.w2) { w2Fire(p, w, d, dt, held); return; } // charge cannon, tubes, autocannon, heat beam (04e-weapons2)
  if (d.gear) { d.gear(p, w, d, dt, held); return; } // gear packs with their own trigger (02c)
  if (d.lock) { lockFire(p, w, d, dt, held); return; } // Kestrel lock-on launcher (05d-arsenal)
  p.fireT -= dt;
  if (p.reloadT > 0) {
    p.reloadT -= dt;
    if (p.reloadT <= 0) { w.ammo = d.mag; if (!d.inf) w.mags--; p.reloadT = 0; }
  } else {
    const trig = mouse.down && !mouse.consumed && !(held && !d.oneHand);
    if (!mouse.down) p.trigLock = false;
    const firing = d.burst ? p.burstN > 0 || (trig && !p.trigLock) : trig; // burst weapons: one burst per click
    if (!firing && (p.heat || 0) > 4 && Math.random() < dt * 12) { const q = part(p.x + Math.cos(p.ang) * 24, p.y + Math.sin(p.ang) * 24, rand(-10, 10), -rand(10, 30), 0.9, 3, 'rgba(190,190,190,.35)', 0.95, 8); q.kind = 3; } // muzzle smoke after a burst
    if (!firing) p.heat = Math.max(0, (p.heat || 0) - dt * 6);
    if (firing && !G.menu.ready && !G.menu.open && !p.sprint && p.fireT <= 0) {
      if (w.ammo > 0) {
        w.ammo--; COMBAT.lowMag(w); p.fireT = d.rate;
        if (d.burst) { if (p.burstN <= 0) { p.burstN = d.burst; p.trigLock = true; } if (--p.burstN > 0 && w.ammo > 0) p.fireT = d.rate; else { p.burstN = 0; p.fireT = d.gap; } }
        const mx2 = p.x + Math.cos(p.ang) * 20, my2 = p.y + Math.sin(p.ang) * 20;
        let a = p.ang;
        if (d.arc) { fireArc(p, d, mx2, my2); G.shots++; }
        else for (let pi = 0; pi < (d.pellets || 1); pi++) { // the scattergun fires several pellets
          a = p.ang + (Math.random() - 0.5) * d.spread * (injured('arm') ? INJ.armSpread : 1) * gearMul('spread', p, w);
          const nb = fireBullet(mx2, my2, a, d.speed * (d.flame ? rand(0.8, 1.1) : d.pellets ? rand(0.85, 1.1) : 1), d.dmg, 0, d.range / d.speed, d.blast, d.color);
          if (nb && d.blast) { nb.src = 'your ' + d.name; armAt(nb, mx2, my2, d.blast.r + 20, d.range); } // explosive rounds burst at the crosshair
          if (nb) { nb.flame = !!d.flame; nb.inc = !!d.incendiary; nb.pierce = !!d.pierce; nb.pen = d.pen; nb.impact = d.impact || 0; if (d.pierce) nb.hits = []; nb.pb = 16; nb.att = p.cur === 0; nb.loud = !d.flame && !gunSuppressed(d); if (d.shot) d.shot(nb, p, w); } // pb: also checks the 16 units between the body and the muzzle
          if (!d.flame) G.shots++;
        }
        if (d.flame) part(mx2, my2, Math.cos(a) * 60, Math.sin(a) * 60, 0.06, 6, '#ffd27a', 0.8); else muzzleFx(mx2, my2, p.ang, d.blast || d.pierce || d.pellets, null, muzzleKind(d));
        if (d.flame || d.pierce || !fx2On()) addLight(mx2, my2, d.flame ? 110 : d.pierce ? 240 : 190, d.flame ? '255,140,60' : d.pierce ? '150,225,255' : '255,200,120', d.flame ? 0.08 : 0.06, d.flame ? 1 : 1.3);
        if (!d.flame && !d.blast) { // ejected shell casing
          const ea = p.ang + Math.PI / 2 + rand(-0.3, 0.3);
          brass(p.x + Math.cos(p.ang) * 8, p.y + Math.sin(p.ang) * 8, ea, d.pellets ? 3.2 : d.pierce ? 3 : 2.4, d.pellets ? '#b8342a' : null);
        }
        if (d.backblast) { for (let i = 0; i < 6; i++) part(p.x - Math.cos(p.ang) * 14, p.y - Math.sin(p.ang) * 14, -Math.cos(p.ang + rand(-0.5, 0.5)) * 120, -Math.sin(p.ang + rand(-0.5, 0.5)) * 120, 0.5, 6, 'rgba(200,200,200,.6)', 0.9, 14); }
        G.shake = Math.max(G.shake, d.backblast || d.pierce ? 5 : d.flame ? 0.5 : 1.5);
        G.kick.x -= Math.cos(p.ang) * (d.recoil || 0); G.kick.y -= Math.sin(p.ang) * (d.recoil || 0); G.bloom = Math.min(injured('arm') ? 20 : 14, G.bloom + (d.recoil || 0) * (injured('arm') ? 1.6 : 0.9) + (injured('arm') ? 1.5 : 0)); p.heat = (p.heat || 0) + 1; // recoil
        const kick = d.backblast || d.pierce ? 120 : d.flame ? 1 : 8; p.vx -= Math.cos(p.ang) * kick; p.vy -= Math.sin(p.ang) * kick;
        if (d.flame) AU.loop('flame'); else AU.play(d.sound);
        recordShot((d.noise || (d.flame ? 220 : d.blast || d.backblast ? 520 : d.pierce ? 480 : d.oneHand ? 300 : 380)) * (hasModule('scramblers', 3) ? 0.7 : 1), p, d); // bugs hear gunfire and see the flash (04i)
        if (w.ammo === 0 && w.mags > 0) startReload();
      } else if (w.mags > 0) startReload();
      else { AU.play('empty'); p.fireT = 0.3; if (p.cur !== 2) { const pw = p.weapons[0]; msg('Out of ammo'); swapWeapon(p.cur === 1 && pw.ammo + pw.mags > 0 ? 0 : 2); } } // fall back to the primary, then the sidearm
    }
  }
}

/* a thrown grenade goes off, by type (THROWABLES). Armory T3 widens the blasts 30%. */
function nadeBlast(n) {
  const k = n.k || 'frag', wide = hasModule('armory', 3) ? 1.3 : 1;
  const prior = G.blastSrc; G.blastSrc = 'your ' + (THROWABLES[k]?.name || 'grenade');
  if (THROWABLES[k]?.blast) { THROWABLES[k].blast(n, wide); G.blastSrc = prior; if (n.hole) killHole(n.hole.n, n.hole.h); return; } // gear packs (02c)
  if (k !== 'firebrand') fx2Kind('a');
  if (k === 'frag') explode(n.x, n.y, 110 * wide, 260, true);
  else if (k === 'contact') explode(n.x, n.y, 78 * wide, 210, true);
  else if (k === 'firebrand') { fx2Kind('c'); explode(n.x, n.y, 55 * wide, 70, true, true); G.fires.push({ x: n.x, y: n.y, r: 85 * wide, life: 8, max: 8 }); AU.play('napalm', 0, n.x, n.y); }
  else if (k === 'stunnade') {
    const R = 150 * wide; stunArea(n.x, n.y, R, 4, 2, 0.8);
    G.booms.push({ x: n.x, y: n.y, r: R, t: 0, max: 0.6, color: '120,200,255', stun: 1 }); addLight(n.x, n.y, R * 1.6, '150,215,255', 0.25, 1.6);
    for (let i = 0; i < 28; i++) { const a = Math.random() * TAU, r = Math.random() * R; part(n.x + Math.cos(a) * r, n.y + Math.sin(a) * r, 0, 0, rand(0.3, 0.8), 3, '#9fe8ff', 0.9); }
    AU.play('stun', 0, n.x, n.y); recordNoise(200, n);
  } else if (k === 'smokecan') { G.smokes.push({ x: n.x, y: n.y, r: 0, R: 115 * wide, life: 12, max: 12 }); AU.play('smoke', 0, n.x, n.y); }
  G.blastSrc = prior;
  if (n.hole) killHole(n.hole.n, n.hole.h); // only blast types ever drop into a hole
}
/* smoke clouds: grow over 1 s, block bug line of sight (lineOfSight), thin out over the last 2 s */
G.smokes = [];
function smokeBlocks(x0, y0, x1, y1) {
  for (const s of G.smokes) {
    const r = s.r * Math.min(1, s.life / 2) * 0.85; if (r < 20) continue;
    const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1, t = clamp(((s.x - x0) * dx + (s.y - y0) * dy) / L, 0, 1);
    if (d2(s.x, s.y, x0 + dx * t, y0 + dy * t) < r * r) return true;
  }
  return false;
}
function updateSmokes(dt) {
  for (let i = G.smokes.length - 1; i >= 0; i--) {
    const s = G.smokes[i]; s.life -= dt; s.r = Math.min(s.R, s.r + s.R * dt * 1.4);
    if (s.life <= 0) { G.smokes.splice(i, 1); continue; }
    if (fxOn() && Math.random() < dt * 6 && s.life > 1.5) { const a = Math.random() * TAU, rr = Math.random() * s.r * 0.8, q = part(s.x + Math.cos(a) * rr, s.y + Math.sin(a) * rr, rand(-12, 12), rand(-12, 6), rand(1.5, 2.5), rand(10, 16), 'rgba(170,175,180,.35)', 0.97, 26); q.kind = 3; }
  }
}

/* arc thrower: a bolt to the nearest bug in front, then hops to the nearest unhit bug up to chain times. Small bugs are stunned briefly. */
const ARC_HITS = [];
function fireArc(p, d, x0, y0) {
  ARC_HITS.length = 0;
  let cx = x0, cy = y0, first = true;
  for (let k = 0; k < d.arc.chain; k++) {
    const R = first ? d.range : d.arc.hop;
    queryAliens(cx, cy, R);
    let best = null, bd = R * R;
    for (let n = 0; n < nearN; n++) {
      const a = G.aliens[NEAR[n]]; if (a.hp <= 0 || a.emerge > 0 || a.under || ARC_HITS.includes(a)) continue;
      const dd = d2(cx, cy, a.x, a.y); if (dd >= bd) continue;
      if (first && Math.abs(angDiff(p.ang, Math.atan2(a.y - y0, a.x - x0))) > 0.45) continue; // must be roughly where you aim
      if (G.world.h25 && !s25Los(cx, cy, a.x, a.y)) continue; // 2.5D: skip the ones behind a cliff
      best = a; bd = dd;
    }
    if (!best || !lineOfSight(cx, cy, best.x, best.y)) break;
    ARC_HITS.push(best); cx = best.x; cy = best.y; first = false;
  }
  const pts = [x0, y0];
  if (!ARC_HITS.length) pts.push(x0 + Math.cos(p.ang) * d.range * 0.7, y0 + Math.sin(p.ang) * d.range * 0.7); // a miss fizzles out
  let px = x0, py = y0;
  for (const a of ARC_HITS) { // act after the queries
    damageAlien(a, d.dmg, (a.x - px) * 2, (a.y - py) * 2, false, d.pen);
    if (a.r <= 15 && a.hp > 0) a.stun = Math.max(a.stun || 0, 0.5);
    pts.push(a.x, a.y); px = a.x; py = a.y;
    addLight(a.x, a.y, 120, '150,225,255', 0.15, 1);
  }
  if (ARC_HITS.length) { G.hits++; G.hitMark.t = 0.18; G.hitMark.kill = ARC_HITS.some(a => a.hp <= 0); G.hitMark.kind = 'hit'; }
  G.arcs.push({ pts, t: 0.14 });
}

/* backpack upkeep: jump recharge, shield regen, guard dog orbit and fire */
function updatePack(p, dt) {
  const k = p.pack;
  k.cd = Math.max(0, k.cd - dt); k.hitT = Math.max(0, k.hitT - dt);
  if (k.def.tick) { k.def.tick(p, k, dt); return; } // gear packs (02c)
  if (k.id === 'shieldpack') { k.shT -= dt; if (k.shT <= 0 && k.sh < k.maxSh) k.sh = Math.min(k.maxSh, k.sh + k.def.regen * dt); }
  if (k.id !== 'dog' || k.ammo <= 0) return;
  k.dogA += dt * 1.6; k.fireT -= dt; k.retarget -= dt;
  const dx = p.x + Math.cos(k.dogA) * 34, dy = p.y + Math.sin(k.dogA) * 34;
  if (k.target && (k.target.hp <= 0 || d2(dx, dy, k.target.x, k.target.y) > (k.def.range + 30) ** 2)) k.target = null;
  if (!k.target && k.retarget <= 0) { // only bugs that are onto you (keeps stealth), and not an armoured front it can't dent
    k.retarget = 0.25; const t = nearestAlien(dx, dy, 0, k.def.range);
    k.target = t && (t.aggro || d2(t.x, t.y, p.x, p.y) < 120 * 120) && armorFrom(t, dx, dy) <= 2 && lineOfSight(dx, dy, t.x, t.y) ? t : null;
  }
  if (k.target && k.fireT <= 0) {
    k.fireT = k.def.rate; k.ammo--;
    const a = Math.atan2(k.target.y + k.target.vy * 0.15 - dy, k.target.x + k.target.vx * 0.15 - dx) + rand(-0.02, 0.02); // leads the target a little
    const b = fireBullet(dx, dy, a, 1000, k.def.dmg, 2, k.def.range / 1000 + 0.05, null, '#9fe8ff'); if (b) b.pen = 2;
    addLight(dx, dy, 90, '160,220,255', 0.05, 1);
    AU.play('dog', 0, dx, dy);
    if (k.ammo <= 0) msg('Guard Dog out of ammo: resupply', '#ff9a3a');
  }
}

/* drop-pod / respawn landing */
const POD_HITS = [];
const POD_DANGER = 30;
function landImpact(x, y, friendly, propKind) {
  POD_HITS.length = 0;
  const cr = friendly ? 40 : hasModule('hellpod', 2) ? 80 : 52; // the soldier's own pod is bigger and kills anything it lands on
  queryAliens(x, y, cr + 70);
  for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp > 0 && d2(x, y, a.x, a.y) < (cr + a.r) ** 2) POD_HITS.push(a); }
  for (const a of POD_HITS) { const d = Math.hypot(a.x - x, a.y - y) || 1; damageAlien(a, friendly ? 200 : a.hp + 1, (a.x - x) / d * 600, (a.y - y) / d * 600); } // pods crush bugs
  const p = G.player;
  if (friendly && !p.dead && d2(x, y, p.x, p.y) < POD_DANGER ** 2) hurtPlayer(80, false, x, y, 'your supply pod');
  { const pd = Math.hypot(p.x - x, p.y - y); G.shake = Math.max(G.shake, 14 * clamp(1.2 - pd / 700, 0.2, 1)); }
  const e25 = earth25(), clod = e25 ? e25.clodS : '#5a4632', puff = e25 ? 'rgba(' + e25.dust + ',.42)' : 'rgba(150,130,110,.42)'; // 2.5D: snow on frost, damp earth on hive
  for (let i = 0; i < 12; i++) { const a = Math.random() * TAU, sp = rand(80, 180); const q = part(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1, 1.5), rand(1.8, 3), clod, 0.985); q.kind = 1; q.h = 2; q.vh = rand(120, 260); }
  for (let i = 0; i < 14; i++) { const a = i / 14 * TAU, sp = rand(140, 200); const q = part(x + Math.cos(a) * 10, y + Math.sin(a) * 10, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.4, 2.2), 10, puff, 0.93, 26); q.kind = 3; }
  decal(x, y, 46, '', 4);
  addLight(x, y, 260, '255,200,140', 0.25, 1);
  AU.play('podland', 0, x, y);
  if (propKind) addPodProp(x, y, propKind);
}

/* ---------- aliens ---------- */
/* add to an area query's radius when the hit test uses the bug's own radius (d < R + a.r): the biggest bug (titan, r 60) must still be found.
   A plain + 30 missed a titan whose body was in the area but whose centre was in a grid cell the query didn't reach. */
const ALIEN_REACH = 64;
const AG = { cs: 80, gw: 0, gh: 0, head: null, next: new Int32Array(1024) };
const NEAR = new Int32Array(1024);
let nearN = 0;
function buildAlienGrid() {
  const w = G.world;
  if (!AG.head || AG.w !== w) { AG.gw = Math.ceil(w.W / AG.cs); AG.gh = Math.ceil(w.H / AG.cs); AG.head = new Int32Array(AG.gw * AG.gh); AG.w = w; }
  AG.head.fill(-1);
  const A = G.aliens;
  if (A.length > AG.next.length) AG.next = new Int32Array(A.length * 2); // past 1024 bugs the links would be lost and queryAliens would never end
  for (let i = 0; i < A.length; i++) {
    const a = A[i];
    const c = clamp((a.x / AG.cs) | 0, 0, AG.gw - 1) + clamp((a.y / AG.cs) | 0, 0, AG.gh - 1) * AG.gw;
    AG.next[i] = AG.head[c]; AG.head[c] = i;
  }
}
/* fills NEAR[0..nearN) with indices of aliens whose cell is within rad of (x,y) */
function queryAliens(x, y, rad) {
  // A click may reach melee before the first fixed step of a fresh world.
  if (AG.w !== G.world || !AG.head) buildAlienGrid();
  nearN = 0;
  const x0 = clamp(((x - rad) / AG.cs) | 0, 0, AG.gw - 1), x1 = clamp(((x + rad) / AG.cs) | 0, 0, AG.gw - 1);
  const y0 = clamp(((y - rad) / AG.cs) | 0, 0, AG.gh - 1), y1 = clamp(((y + rad) / AG.cs) | 0, 0, AG.gh - 1);
  for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
    for (let i = AG.head[gx + gy * AG.gw]; i !== -1; i = AG.next[i]) if (nearN < NEAR.length) NEAR[nearN++] = i;
  }
}

/* Every field a unit may get later, so all units share one hidden class: with fields added on the fly there were ~50 of them, and each
   number read or written in updateAliens went through the slow path and left garbage. undefined where some code tests for null. */
function newUnit(type, d, x, y, hp, atkT, aggro, ang, leg, side) {
  return {
    type, d, x, y, vx: 0, vy: 0, r: d.r, hp, max: hp, atkT, aggro,
    ang, wanderT: 0, wx: x, wy: y, state: 0, stT: 0, chx: 0, chy: 0, flash: 0, emerge: 0.5, leg, side,
    gait: undefined, losT: 0, alertT: 0, sus: 0, lookT: 0, lookA: undefined, lastX: undefined, lastY: undefined, inspectT: 0, flT: 0, los: undefined, spotted: undefined, unseen: 0,
    nav: undefined, h25x: undefined, h25y: undefined, guard: undefined, patrol: undefined, rally: undefined, push: undefined, prey: undefined, lure: undefined, offX: 0, offY: 0, home: undefined, hr: 0,
    jolt: 0, jx: 0, jy: 0, stun: 0, stag: 0, stagCd: 0, slow: 0, burn: 0, hitT0: 0, hitSum: 0, plateDamage: 0, bite: 0, lunge: 0, hitDone: undefined, calling: 0, callMax: 0,
    cue: undefined, cueUntil: 0, heardHeavy: undefined, stalk: undefined, reveal: 0, shield: undefined, front: undefined, big: undefined, alpha: undefined, songNext: undefined, open: undefined, marks: undefined,
    h: 0, orb: undefined, orbR: 0, under: undefined, z: 0, lz0: undefined, lz1: 0, az: 0, vz: 0, top: 0, imp: 0, asp: 0, air: undefined, gr: undefined, fell: 0, colo: undefined, tut: undefined, rangeDummy: undefined,
    mlosT: 0, mlos: undefined, burstN: 0, fireT: 0, stepT: 0, tx: 0, ty: 0, beepT: 0, aimX: 0, aimY: 0, atkT2: undefined, dropIn: undefined, landed: undefined, ucA: undefined,
  };
}
warmShape(newUnit('skitter', ALIENS.skitter, 0, 0, 1, 0, false, 0, 0, 1));
function spawnAlien(type, x, y, aggro, force) {
  if (G.aliens.length - (G.coloN || 0) >= (force ? G.maxAliens * 2 : G.maxAliens)) return null; // forced spawns (breaches, the titan) may pass the cap, but not without end
  const was = type; if (G.faction === MACH_ID) type = machSwap(type); else if (G.faction === CODA_ID) type = codaSwap(type); // Tithe / Coda maps: bug types become their units (04f, 04h)
  const d = ALIENS[type];
  const hp = d.hp * (1 + (lvlScale(G.level) - 1) * 0.08) * G.diff.hp;
  const a = newUnit(type, d, x, y, hp, Math.random() * d.atk, !!aggro, Math.random() * TAU, Math.random() * 10, Math.random() < 0.5 ? 1 : -1);
  // variants (not in the tutorial or on early missions): a Stalker is a cloaked hunter, a Shield Skitter hides behind a plate
  if (!G.tut) {
    const L = lvlScale(G.level);
    if (type === 'hunter' && L >= 5 && Math.random() < Math.min(0.3, (L - 4) * 0.04)) { a.stalk = true; a.reveal = 0; }
    else if (type === 'skitter' && L >= 4 && Math.random() < Math.min(0.18, (L - 3) * 0.03)) { a.shield = true; a.hp = a.max = hp * 1.75; a.front = 2; }
  }
  // An explicit pursuit spawn starts with the location supplied by the alert.
  if (aggro && G.player) { a.lastX = G.player.x; a.lastY = G.player.y; }
  if (d.fly) { a.h = 0; a.orbR = rand(150, 210); a.stT = rand(0.9, 2); }
  if (d.under) { a.under = true; a.stT = 1.5; }
  if (d.mach) machInit(a, was);
  if (d.coda) codaInit(a, was);
  if (G.world.h25) h25Place(a); // 2.5D: never inside a cliff or a pocket without a way out (04m)
  G.aliens.push(a);
  return a;
}
/* a Stalker shows itself when it is burning, gassed, stunned, hurt in the last 1.5 s, or within 110 of you */
function stalkerSeen(a) { const p = G.player; return a.reveal > 0 || a.burn > 0 || a.slow > 0 || a.stun > 0 || d2(a.x, a.y, p.x, p.y) < 110 * 110; }
/* bug mix: relative weights that are normalised, so the odds always add up to 100% and skitters stay part of the swarm */
function alienType() {
  if (G.faction === MACH_ID) return machType();
  if (G.faction === CODA_ID) return codaType();
  const L = lvlScale(G.level), heavy = G.diff.heavy || 1;
  const w = [
    ['skitter', Math.max(30, 60 - L * 3)],
    ['spitter', Math.min(26, 18 + L)],
    ['hunter', Math.min(20, 10 + L * 1.2)],
    ['brute', heavy * Math.min(12, 4 + L * 1.2)],
    ['charger', L >= 2 ? heavy * Math.min(8, 1 + L * 0.8) : 0],
    ['spewer', L >= 3 ? heavy * Math.min(9, 1 + L * 0.9) : 0],
    ['flyer', L >= 3 ? Math.min(7, 2.5 + (L - 3) * 0.8) : 0],
    ['burrower', L >= 4 ? Math.min(5, 1.5 + (L - 4) * 0.6) : 0],
  ];
  let total = 0; for (const e of w) total += e[1];
  let r = Math.random() * total;
  for (const e of w) { r -= e[1]; if (r < 0) return e[0]; }
  return 'skitter';
}
/* line of sight: blocked by rocks (sampled every 40 units) */
/* rocks and battle props (wrecks, bunkers...) block a bug's view */
function lineOfSight(x0, y0, x1, y1) {
  if (G.world.gates && fenceOccludes(x0, y0, x1, y1)) return false;
  if (G.smokes.length && smokeBlocks(x0, y0, x1, y1)) return false; // smoke grenades
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, (d / 30) | 0), props = G.world.props;
  for (let i = 1; i < n; i++) {
    const f = i / n, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f;
    if (rockHit(x, y, 0)) return false;
    for (let k = 0; k < props.length; k++) if (d2(x, y, props[k].x, props[k].y) < 30 * 30) return false;
  }
  if (G.world.h25 && !s25Los(x0, y0, x1, y1)) return false; // 2.5D: ridges, cliffs and crater rims block the view (04j, 04l)
  return true;
}
/* how far bugs can see you: crouched behind cover helps, sprinting gives you away. Shots make noise. */
const SIGHT = { still: 170, sneak: 200, walk: 280, sprint: 380 };
function sightRange() {
  const p = G.player;
  if (p.mech || p.car) return SIGHT.sprint * 1.15; // a walker or a rover is hard to miss
  if (p.proneT > 0 || p.diveT > 0) return SIGHT.still * (hasModule('scramblers', 2) ? 0.85 : 1);
  const sp = Math.hypot(p.vx, p.vy);
  return (p.sprint ? SIGHT.sprint : sp > 30 ? (p.sneak ? SIGHT.sneak : SIGHT.walk) : SIGHT.still) * (hasModule('scramblers', 2) ? 0.85 : 1);
}
// A shared mission budget prevents nearby squads and newly produced guards chaining calls.
function requestHelp(caller) {
  const calls = G.calls;
  if (calls.used >= G.diff.callLimit || G.time < calls.ready || calls.caller || G.tut) return;
  if (caller.under || caller.d.fly || caller.emerge > 0 || caller.hp <= 0) return;
  calls.caller = caller;
  calls.ready = G.time + G.diff.callCooldown;
  caller.calling = caller.callMax = G.diff.callWindup * (hasBooster('muffle') ? 5 / 3 : 1); // Signal Static booster
  if (caller.stalk) caller.reveal = caller.callMax;
  if (G.faction === MACH_ID) { msg('A ' + caller.d.name + ' is calling a drop: kill or stun it!', '#ff5a48'); AU.play('machinecall'); } else if (G.faction === CODA_ID) { msg('A ' + caller.d.name + ' is opening a rift: kill or stun it!', CODA_COL); AU.play('codacall'); } else { msg('A bug is calling for help: kill or stun it!', '#ff9a3a'); AU.play('bugcall'); }
}
function spotted(a) {
  G.detected = true;
  STL.detector = a;
  const alert = b => {
    b.aggro = b.spotted = true;
    b.alertT = 0.8;
    b.lastX = a.lastX; b.lastY = a.lastY;
    b.inspectT = b.losT = 0;
    b.unseen = b.sus = 0;
    b.rally = null;
  };
  if (a.lastX == null) { a.lastX = G.player.x; a.lastY = G.player.y; }
  alert(a);
  if (a.patrol) {
    for (const m of a.patrol.members) if (m.hp > 0) alert(m);
    requestHelp(a);
  } else {
    if (a.guard && !a.guard.dead) requestHelp(a);
    queryAliens(a.x, a.y, 160);
    for (let i = 0; i < nearN; i++) {
      const b = G.aliens[NEAR[i]];
      if (b.hp > 0 && !b.aggro && !b.patrol && !b.tut) alert(b);
    }
  }
}
/* bug breach: the ground cracks open with an orange glow, then 10-20 bugs climb out one after another */
function startBreach(x, y, n) {
  for (let k = 0; k < 10 && !freeSpot(x, y, 40); k++) { x += rand(-40, 40); y += rand(-40, 40); }
  if (G.faction === MACH_ID) return machDrop(x, y, n); // the Tithe drops in from a Collector instead
  if (G.faction === CODA_ID) return codaRift(x, y, n); // the Coda warp in through a rift (04h-coda)
  const th = G.level >= 3 && !G.tut && Math.random() < 0.6 ? ['swarm', 'pack', 'heavy', 'artillery'][(Math.random() * 4) | 0] : null; // themed breaches: a clear threat to answer
  const mul = th === 'swarm' ? 1.4 : th === 'heavy' ? 0.5 : 1;
  G.breachEv.push({ x, y, t: 0, n: Math.max(4, Math.round(n * 0.65 * mul)), spawned: 0, next: 0, th }); // breaches were too big: 65%, at least 4
  G.breachName = th ? th.toUpperCase() + ' BREACH' : 'BUG BREACH';
  msg(G.breachName, '#ff9a3a'); AU.play('alarm'); AU.play('rumble', 0, x, y); G.breachBanner = 2.5;
}
function breachType(b) {
  const k = b.spawned;
  if (G.level >= 4 && k >= 2 && b.th !== 'heavy' && Math.random() < 0.1) return 'flyer'; // later breaches carry a few Descants
  if (b.th === 'swarm') return Math.random() < 0.85 ? 'skitter' : 'hunter';
  if (b.th === 'pack') return Math.random() < 0.8 ? 'hunter' : 'skitter';
  if (b.th === 'heavy') return k < 2 ? (G.level >= 3 && Math.random() < 0.5 ? 'charger' : 'brute') : 'skitter';
  if (b.th === 'artillery') return k === 0 && G.level >= 4 ? 'spewer' : k < 4 ? 'skitter' : 'spitter';
  return alienType();
}
function updateBreaches(dt) {
  for (let i = G.breachEv.length - 1; i >= 0; i--) {
    const b = G.breachEv[i]; b.t += dt;
    if (Math.random() < dt * 25) { const q = part(b.x + rand(-30, 30), b.y + rand(-30, 30), rand(-40, 40), rand(-40, 40), 0.8, rand(2, 3), '#5a4028', 0.97); q.kind = 1; q.h = 1; q.vh = rand(150, 320); } // dirt bursting up
    if (b.t < 1.5) continue;
    b.next -= dt;
    if (b.next <= 0 && b.spawned < b.n) {
      b.next = 0.15;
      const a = spawnAlien(breachType(b), b.x + rand(-25, 25), b.y + rand(-25, 25), true, true);
      if (a) { a.emerge = 0.5; }
      b.spawned++;
    }
    if (b.spawned >= b.n && b.t > 4) { decal(b.x, b.y, 50, '', 4); G.breachEv.splice(i, 1); }
  }
  G.breachBanner = Math.max(0, (G.breachBanner || 0) - dt);
}

/* bug melee: skipped during the first 0.25 s of a dive */
/* brutes and chargers turn slowly (rad/s), so you can get round to their unarmoured back */
const HEAVY_TURN = 1.1;
function heavyTurn(a, dx, dy, dt, rate) { const d = angDiff(a.ang, Math.atan2(dy, dx)); a.ang += clamp(d, -rate * dt, rate * dt); }
function bugHit(dmg, a) { const p = G.player; if (p.diveT > 0.2 || p.jumpT > 0) return; if (G.world.h25 && !(a.alpha && a.state === CANTOR.pulse) && !s25Reach(a)) return; for (const sh of G.shields) if (d2(p.x, p.y, sh.x, sh.y) < sh.r * sh.r && d2(a.x, a.y, sh.x, sh.y) >= sh.r * sh.r) return;
  const hp0 = p.hp; hurtPlayer(dmg, false, a.x, a.y, a.alpha ? (a.state === CANTOR.pulse ? 'Cantor resonance' : 'Cantor charge') : a.d.name + ' strike');
  if (!p.dead) injHit(hp0 - p.hp, a.type === 'brute' || a.type === 'charger' || a.type === 'titan' || a.d.hvy ? 'heavy' : Math.abs(angDiff(p.ang, Math.atan2(a.y - p.y, a.x - p.x))) < 1 ? 'front' : 'side'); } // heavy hits can injure a limb
/* Descant (flyer): ignores rocks, circles you, then screeches, hovers 0.6 s (its dive spot shows as a growing shadow) and dives
   through that spot; one hit, then it climbs away. Only one Descant starts a dive every 0.5 s. a.h = drawn height. Writes FLY. */
const FLY = { x: 0, y: 0, s: 0 };
function updateFlyer(a, dt, p, dx, dy, dist, pAlive) {
  a.stT -= dt;
  let spd = a.d.speed * G.diff.speed, hT = 32, tx, ty;
  if (!a.aggro || !pAlive) { // drifting: loops round its roost (high, around the spire top) or its patrol / wander point
    a.state = 0;
    const home = a.home && !a.home.dead ? a.home : null;
    const cx = home ? home.x : a.patrol ? a.patrol.wx + a.offX : a.wx, cy = home ? home.y - 70 : a.patrol ? a.patrol.wy + a.offY : a.wy;
    a.orb = (a.orb == null ? Math.random() * TAU : a.orb) + dt * a.side * (home ? 1.5 : 0.7);
    const R = home ? a.hr : 55; tx = cx + Math.cos(a.orb) * R; ty = cy + Math.sin(a.orb) * R * 0.7;
    spd *= home ? 0.6 : 0.4; hT = home ? 64 : 34;
  } else if (a.state === 0) { // circling at a distance, sliding round you
    const th = Math.atan2(a.y - p.y, a.x - p.x) + a.side * 0.8;
    tx = p.x + Math.cos(th) * a.orbR; ty = p.y + Math.sin(th) * a.orbR;
    if (a.stT <= 0 && dist < 380 && G.t >= (G.flyDive || 0) && !G.tut) {
      a.state = 1; a.stT = 0.6; G.flyDive = G.t + 0.5; a.tx = p.x; a.ty = p.y; AU.play('screech', 0, a.x, a.y);
    }
  } else if (a.state === 1) { // screech and hover: the spot follows you until the last 0.25 s
    if (a.stT > 0.25) { a.tx = p.x + p.vx * 0.15; a.ty = p.y + p.vy * 0.15; }
    tx = a.x - dx * 0.2; ty = a.y - dy * 0.2; spd *= 0.25; hT = 42; // rears back a little
    a.ang += angDiff(a.ang, Math.atan2(a.ty - a.y, a.tx - a.x)) * Math.min(1, dt * 12);
    if (a.stT <= 0) {
      const ex = a.tx - a.x, ey = a.ty - a.y, el = Math.hypot(ex, ey) || 1;
      a.chx = ex / el; a.chy = ey / el; a.state = 2; a.stT = Math.min(1, el / 560 + 0.12); a.hitDone = false;
    }
  } else if (a.state === 2) { // the dive: straight through the marked spot
    FLY.x = a.chx; FLY.y = a.chy; FLY.s = 560; a.h = Math.max(4, a.h - dt * 90);
    if (!a.hitDone && pAlive && dist < a.r + p.r + 6) { a.hitDone = true; bugHit(a.d.dmg, a); p.vx += a.chx * 180; p.vy += a.chy * 180; }
    if (a.stT <= 0) { a.state = 3; a.stT = 0.7; }
    return;
  } else { // climbing away
    FLY.x = a.chx; FLY.y = a.chy; FLY.s = 300; a.h = Math.min(32, a.h + dt * 60);
    if (a.stT <= 0) { a.state = 0; a.stT = rand(2.6, 4.2) * G.diff.wave; a.side = Math.random() < 0.5 ? 1 : -1; }
    return;
  }
  a.h = (a.h || 0) + (hT - (a.h || 0)) * Math.min(1, dt * 3);
  const ox = tx - a.x, oy = ty - a.y, ol = Math.hypot(ox, oy);
  if (ol > 4) { FLY.x = ox / ol; FLY.y = oy / ol; FLY.s = spd * Math.min(1, ol / 60); } else { FLY.x = FLY.y = 0; FLY.s = 0; }
}
/* Undertone (burrower): tunnels toward you as a moving dirt mound (bullets can't touch it; blasts do half), stops under you for 0.7 s
   while the mound swells and rumbles, then bursts up (hits within 50 and knocks you back), fights on the surface for 3.5 s, digs back in.
   Unaware ones lie still underground. a.under = underground, states: 0 tunnel, 1 swell, 2 surfaced, 3 digging down. Writes FLY. */
function updateBurrower(a, dt, p, dx, dy, dist, pAlive) {
  a.stT -= dt; FLY.x = FLY.y = 0; FLY.s = 0;
  if (a.state === 0) {
    a.under = true;
    if (!a.aggro || !pAlive) return;
    FLY.x = dx / dist; FLY.y = dy / dist; FLY.s = a.d.speed * G.diff.speed;
    if (Math.random() < dt * 14) { const q = part(a.x + rand(-10, 10), a.y + rand(-10, 10), rand(-40, 40), rand(-40, 40), 0.6, rand(1.6, 2.6), G.world.pal.dirt || '#5a4028', 0.96); q.kind = 1; q.h = 1; q.vh = rand(60, 160); }
    if (dist < 34 && a.stT <= 0) { a.state = 1; a.stT = 0.7; AU.play('rumble', 0, a.x, a.y); }
  } else if (a.state === 1) { // swelling: stays put, so a sidestep beats it
    if (Math.random() < dt * 30) { const q = part(a.x + rand(-16, 16), a.y + rand(-16, 16), rand(-60, 60), rand(-60, 60), 0.7, rand(2, 3), G.world.pal.dirt || '#5a4028', 0.96); q.kind = 1; q.h = 1; q.vh = rand(120, 260); }
    if (a.stT <= 0) {
      a.state = 2; a.stT = 3.5; a.under = false; a.flash = 0.06;
      for (let i = 0; i < 16; i++) { const q = part(a.x + rand(-10, 10), a.y + rand(-10, 10), rand(-120, 120), rand(-120, 120), rand(0.8, 1.3), rand(2, 3.5), G.world.pal.dirt || '#5a4028', 0.97); q.kind = 1; q.h = 2; q.vh = rand(220, 420); }
      decal(a.x, a.y, 30, '', 4); G.shake = Math.max(G.shake, 4); AU.play('boom', 0, a.x, a.y);
      if (pAlive && dist < 50 + p.r) { bugHit(a.d.dmg, a); p.vx += dx / dist * 420; p.vy += dy / dist * 420; }
    }
  } else if (a.state === 2) { // on the surface: bites like a slow brute
    FLY.x = dx / dist; FLY.y = dy / dist; FLY.s = a.d.speed * 0.5 * G.diff.speed;
    if (dist < a.r + p.r + 6 && a.atkT <= 0) { a.atkT = a.d.atk; bugHit(a.d.dmg * 0.6, a); }
    if (a.stT <= 0 && (a.aggro || dist > 200)) { a.state = 3; a.stT = 0.6; }
  } else if (a.stT <= 0) { a.state = 0; a.stT = 2.5; a.under = true; }
  else if (Math.random() < dt * 20) { const q = part(a.x + rand(-12, 12), a.y + rand(-12, 12), rand(-50, 50), rand(-50, 50), 0.5, 2, G.world.pal.dirt || '#5a4028', 0.96); q.kind = 1; q.h = 1; q.vh = rand(80, 180); }
}
/* bile spewer artillery: an arcing glob with a ground marker, splash damage and a lingering puddle */
function lobBile(x, y, tx, ty) { G.lobs.push({ sx: x, sy: y, tx, ty, t: 0, flight: 1.1 }); if (G.world.h25) lobAim(G.lobs[G.lobs.length - 1]); AU.play('acid', 0, x, y); }
/* armour: pen below armour bounces off with sparks, equal pen does half damage, higher pen full. pen undefined = ignores armour (fire, lasers, crushing). */
/* hit reactions: every hit jolts the sprite back along the shot (a.jolt, drawn by drawAlien); hits that add up to STAG.dmg
   within STAG.win s stagger a light bug (a.stag: slowed, can't attack, a leaping hunter drops out of its leap), then it can't
   be staggered again for STAG.cd s, so heavy guns punch without stun-locking. Heavies only jolt. */
const STAG = { dmg: 45, win: 0.06, cd: 0.55, min: 0.14, max: 0.32 };
function hitReact(a, dmg, kx, ky) {
  const kl = Math.hypot(kx, ky);
  if (kl > 0) { a.jx = kx / kl; a.jy = ky / kl; a.jolt = 0.09; }
  if (a.d.hvy || a.d.fly || a.under || a.type === 'brute' || a.type === 'charger' || a.type === 'titan' || a.type === 'spewer' || a.big) return;
  if (G.t - (a.hitT0 || -9) > STAG.win) { a.hitT0 = G.t; a.hitSum = 0; }
  a.hitSum += dmg;
  if (a.hitSum >= STAG.dmg && G.t >= (a.stagCd || 0)) {
    a.stag = clamp(STAG.min + (a.hitSum / a.max) * 0.2, STAG.min, STAG.max); a.stagCd = G.t + a.stag + STAG.cd; a.hitSum = -1e9; // once per window
    a.atkT = Math.max(a.atkT, a.stag); a.bite = 0;
    if (a.type === 'hunter' && a.state >= 1) { a.state = 0; a.stT = 1.2; } // knocked out of the crouch or leap
  }
}
function damageAlien(a, dmg, kx, ky, quiet, pen) {
  if (a.hp <= 0) return;
  if (a.colo) return coloHit(a, dmg, kx, ky, quiet, pen); // a colossus part: its own armour, damage goes to the boss (04i-colossi)
  if (GEAR.on.dealt) dmg *= gearMul('dealt', a, pen, quiet); // gear packs (02c)
  if (a.under) dmg *= 0.5; // a tunnelling Undertone: only blasts reach it, at half
  if (a.shp > 0) {
    const hit = codaShieldHit(a, dmg, kx, ky, quiet, pen);
    if (a.shp <= 0) COMBAT.event(a, 'shield');
    return hit;
  }
  let kind = 'hit', plateHit = false;
  if (pen != null) {
    let arm = a.d.armor || 0;
    const off = Math.abs(angDiff(a.ang, Math.atan2(-ky, -kx))); // 0 = hit from straight ahead, PI = from behind
    const dFront = a.front != null ? a.front : a.d.front; // a Shield Skitter carries its own front plate
    if (dFront != null || a.d.back != null) {
      const front = off < Math.PI / 3;
      if (front && dFront != null) { arm = dFront; plateHit = arm > (a.d.armor || 0); } else if (!front && a.d.back != null) arm = a.d.back;
    }
    if (a.d.rear && off > Math.PI * 0.75) { arm = 0; dmg *= 1.5; kind = 'crit'; } // the glowing weak spot on the back
    if (a.type === 'titan' && a.state >= 1 && off < 0.6) { arm = 3; kind = 'crit'; } // open mouth while it charges and fires the beam
    if (a.open) { arm = 0; dmg *= 2; kind = 'crit'; } // a venting Requiem's open heart (04h-coda)
    if (pen < arm) { // ricochet
      a.aggro = true;
      const kl = Math.hypot(kx, ky) || 1, ra = Math.atan2(-ky, -kx) + rand(-1, 1);
      for (let i = 0; i < 4; i++) part(a.x - kx / kl * a.r * 0.8, a.y - ky / kl * a.r * 0.8, Math.cos(ra + rand(-0.4, 0.4)) * rand(150, 300), Math.sin(ra + rand(-0.4, 0.4)) * rand(150, 300), 0.25, 1.8, '#fff2b0', 0.85);
      if (!quiet) { COMBAT.event(a, 'bounce'); AU.play('ping', 0, a.x, a.y); if (fx2On()) { const kl = Math.hypot(kx, ky) || 1; sparkHit(a.x - kx / kl * a.r * 0.7, a.y - ky / kl * a.r * 0.7, kx, ky, 2, 'c'); } } // a ricochet flash where the shot glanced off
      return 'bounce';
    }
    if (pen === arm) { dmg *= 0.5; kind = 'half'; }
  }
  const weak = kind === 'crit';
  if (G.range?.lane === 5 && weak && G.attB && !G.ally) G.range.weak = true;
  if (!a.aggro && !quiet && !G.ally && !a.tut && pen != null) { dmg *= STEALTH.ambush; kind = 'crit'; } // caught unaware (04i-stealth)
  a.hp -= dmg; if (!quiet) a.flash = 0.08; a.aggro = true; if (a.stalk && !quiet) a.reveal = 1.5;
  if (a.hp > 0 && plateHit && !a.open) COMBAT.plate(a, dmg);
  if (!quiet) {
    const staggering = a.stag > 0;
    hitReact(a, dmg, kx, ky);
    if (kind === 'crit') COMBAT.event(a, weak ? 'weak' : 'ambush');
    else if (kind === 'half') COMBAT.event(a, 'half');
    if (a.hp > 0 && !staggering && a.stag > 0) { COMBAT.event(a, 'stagger'); AU.play('stagger', 0, a.x, a.y); }
  }
  const kb = a.type === 'brute' || a.type === 'charger' || a.type === 'titan' || a.d.hvy ? 0.02 : a.type === 'spewer' ? 0.06 : 0.12;
  a.vx += kx * kb; a.vy += ky * kb;
  if (!quiet && a.d.mach) machHitFx(a, kx, ky);
  else if (!quiet && a.d.coda) codaHitFx(a, kx, ky);
  else if (!quiet) { const kl = Math.hypot(kx, ky) || 1; ichor(a.x + kx / kl * a.r * 0.4, a.y + ky / kl * a.r * 0.4, kx, ky, 3, Math.random() < 0.5 ? '#d8901e' : '#a8620e', 170); } // bile spray
  if (a.hp <= 0) {
    if (G.attB && !a.tut) { G.attB = false; attKill(); } // primary kills level the weapon (04g)
    G.kills++; if (!a.tut) orderTick(a.d.ord || a.type, 1); gearRun('kill', a, kx, ky, kind); qmOnKill(a); // 06e: Eradication count; // ord: a Coda unit counts as its bug counterpart for Major Orders
    if (a.type === 'titan') { G.booms.push({ x: a.x, y: a.y, r: 160, t: 0, max: 1 }); burst(a.x, a.y, 60, '#ffb21e', 260, 1.2, 5); G.shake = Math.max(G.shake, 18); AU.play('bigboom', 0, a.x, a.y); msg('Bile Titan down!', '#ffb21e'); }
    const pk = G.player, mine = !G.ally && d2(a.x, a.y, pk.x, pk.y) < 900 * 900; // sentries, the dog, the Heron gunner and far-off kills don't tick or count toward the streak
    if (mine) { G.streak = G.t - (G.lastKillT || 0) < 3 ? (G.streak || 0) + 1 : 1; G.lastKillT = G.t; }
    const chain = G.streak; // kill confirm: a tick that climbs with the chain, and a 2-frame hitstop for kills near you
    if (!quiet && !a.tut && mine) { AU.play('killtick', chain); if (kind === 'crit') AU.play('crit'); const pp = G.player; if (SAVE.acc.stop && G.stop < 0.02 && d2(a.x, a.y, pp.x, pp.y) < 450 * 450) G.stop = 0.02; }
    if (mine && G.streak >= 5) { bark(a.d.mach ? 'killsM' : a.d.coda ? 'killsC' : 'kills'); G.streak = 0; }
    if (a.d.mach) machDeath(a, kx, ky); else if (a.d.coda) codaDeath(a, kx, ky); else {
    burst(a.x, a.y, a.type === 'brute' ? 26 : 12, a.d.color, 140, 0.6, 3.5);
    burst(a.x, a.y, 6, a.d.dark, 80, 0.8, 4);
    ichor(a.x, a.y, kx || 1, ky, a.r > 16 ? 16 : 9, '#e09a24', 260); ichor(a.x, a.y, -(kx || 1), -ky, 5, '#9a5a10', 140); // gush of ichor
    if (!fx2On()) decal(a.x, a.y, a.r * 1.5, 'rgba(230,160,30,.45)', 1); // bile splat (08e leaves its own stains on the GPU renderer)
    const cd = decal(a.x, a.y, a.r, '', 3); cd.type = a.type; cd.rot = a.ang; corpseKick(cd, a, kx, ky); // corpse, stays 20 s; slides along the killing blow
    if (!G.tdQuiet) AU.play('die', 0, a.x, a.y); } // a silent takedown (04i-stealth) skips the death shriek
    if (a.type === 'brute' || a.type === 'charger' || a.type === 'spewer' || a.type === 'titan' || a.d.hvy) { G.stop = 0.06; G.shake = Math.max(G.shake, 8); } // a beat of hitstop on heavy kills
  } else if (!quiet) AU.play(kind === 'crit' ? 'crit' : a.d.mach || kind === 'half' ? 'metalhit' : 'hit', 0, a.x, a.y);
  return kind;
}
function updateAliens(dt) {
  navBegin();
  const p = G.player, A = G.aliens;
  const pAlive = !p.dead && p.dropT <= 0;
  let nearN2 = 0, aggroN = 0;
  const stealth = armourHas('quiet') ? 0.75 : 1, sight = sightRange() * stealth * envSight(p.x, p.y) * attSight() * gearMul('sight', p), noise = (G.noise || 0) * stealth * gearMul('noise', p); G.noise = 0; // Low Profile armour
  const caller = G.calls.caller;
  if (caller && (caller.hp <= 0 || caller.stun > 0)) {
    caller.calling = 0;
    G.calls.caller = null;
    G.interruptions++;
    msg(caller.hp <= 0 ? 'Caller down · call stopped' : 'Caller stunned · call stopped', '#9fd8ff');
    AU.play('done');
  }
  STL.sight = sight; stealthReset();
  for (let i = 0; i < A.length; i++) {
    const a = A[i];
    if (a.hp <= 0) continue;
    a.flash = Math.max(0, a.flash - dt); if (a.reveal > 0) a.reveal -= dt; if (a.jolt > 0) a.jolt -= dt; if (a.lunge > 0) a.lunge -= dt;
    if (a.colo) { a.burn = a.stun = a.slow = 0; continue; } // colossus parts are moved by their boss (04i-colossi)
    if (a.emerge > 0) { a.emerge -= dt; continue; }
    if (a.burn > 0) { // burning: damage over time, ignores armour
      a.burn -= dt; damageAlien(a, 18 * dt, 0, 0, true);
      if (Math.random() < dt * 18) part(a.x + rand(-a.r, a.r) * 0.6, a.y + rand(-a.r, a.r) * 0.6, rand(-10, 10), rand(-50, -20), rand(0.25, 0.5), rand(3, 6), Math.random() < 0.5 ? '#ff8a2a' : '#ffd25a', 0.92);
      if (a.hp <= 0) continue;
    }
    const ground = !a.d.fly && !a.d.under && !a.d.coda;
    const oldX = a.x, oldY = a.y;
    if (G.range && a.rangeDummy) { a.vx = a.vy = 0; continue; }
    if (a.air) { airStep(a, dt); continue; } // 2.5D: thrown by a blast (04k)
    if (a.stun > 0) { // stunned: drift to a stop, no attacks
      a.stun -= dt; a.vx *= 0.85; a.vy *= 0.85; a.x += a.vx * dt; a.y += a.vy * dt; if (a.d.fly || a.under) { a.h = Math.max(6, (a.h || 0) - dt * 60); } else pushOut(a, a.r);
      if (ground) navCheckContact(a, oldX, oldY);
      if (Math.random() < dt * 6) part(a.x + rand(-a.r, a.r), a.y + rand(-a.r, a.r), 0, -20, 0.3, 2, '#9fe8ff', 0.9);
      continue;
    }
    a.atkT -= dt; a.leg += dt; a.gait = (a.gait || 0) + dt * (0.4 + Math.hypot(a.vx, a.vy) / (a.r * 0.9));
    const away = (p.dead || p.dropT > 0) && p.deadX != null; // while you're down, hunting bugs gather where you fell (not on the steerable pod)
    let tx = away ? p.deadX : p.x, ty = away ? p.deadY : p.y;
    let dx = tx - a.x, dy = ty - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    const committed = a.state || a.bite > 0 || a.lunge > 0;
    let wantX = 0, wantY = 0, spd = a.d.speed * G.diff.speed;
    a.losT = (a.losT || 0) - dt; a.alertT = Math.max(0, (a.alertT || 0) - dt);
    if (pAlive && !G.tut) updateAwareness(a, dt, p, dx, dy, dist, sight, noise, ground);
    if (a.aggro && dist > 1600 && !a.calling) a.aggro = a.spotted = false;
    if (a.alpha && a.state && !a.aggro) { // A lost contact cannot resume an old charge on reacquisition.
      a.state = 0; a.open = false; a.marks = null; a.stT = 0.8;
    }
    if (a.aggro) aggroN++;
    if (!a.heardHeavy && pAlive && a.aggro && dist < 480 && (a.r >= 25 || a.d.hvy)) COMBAT.heavy(a);
    const inspecting = !a.aggro && a.inspectT > 0;
    const searching = (ground || a.spotted) && a.aggro && pAlive && !a.los && !G.tut;
    if (searching || inspecting) {
      tx = a.lastX; ty = a.lastY; dx = tx - a.x; dy = ty - a.y;
      // Wind-ups use a direction scaled to the real contact distance.
      if (committed) {
        const scale = dist / (Math.hypot(dx, dy) || 1);
        dx *= scale; dy *= scale;
      }
    }
    if (pAlive) stealthTally(a, dist);
    if (dist < 400) nearN2++;
    if (a.glure && !(a.calling > 0) && gearLure(a, dt)) { // a decoy or bait (02c-gear)
      wantX = GLURE.x; wantY = GLURE.y; spd = GLURE.s;
    } else if (a.calling > 0) { // calling for help: stands still in an orange spore plume
      a.calling -= dt; spd = 0;
      if (Math.random() < dt * 20) { const q = part(a.x + rand(-8, 8), a.y + rand(-8, 8), rand(-15, 15), -rand(30, 60), rand(1, 1.6), rand(6, 10), a.d.mach ? 'rgba(255,70,50,.4)' : 'rgba(255,140,40,.45)', 0.96, 14); q.kind = 3; }
      if (a.calling <= 0) {
        G.calls.caller = null;
        G.calls.used++;
        startBreach(a.x, a.y, Math.round((10 + lvlScale(G.level) * 1.5) * hiveFactor() * G.diff.group));
      }
    } else if (a.rally && !inspecting && !a.aggro && !a.prey && !a.lure) {
      // Search the alarm location at full speed. The player still has to be detected.
      const rx = a.rally.x - a.x, ry = a.rally.y - a.y, r = Math.hypot(rx, ry);
      // The last escort marches in fast. Restore normal speed on contact.
      if (a.push === 3) spd = Math.max(spd, 105);
      if (r < 60) a.rally = null;
      else { wantX = rx / r; wantY = ry / r; }
    } else if ((searching || inspecting) && !committed && !a.prey && !a.lure) {
      const range = Math.hypot(dx, dy);
      if (range > 12) { wantX = dx / range; wantY = dy / range; }
      a.stT -= dt;
      if (inspecting) spd *= 0.62;
      if (tdHeavy(a)) heavyTurn(a, dx, dy, dt, HEAVY_TURN);
    } else if (a.d.mach && (a.aggro || a.d.fly)) { // Tithe machines: their own AI (04f-machines), writes FLY
      updateMachine(a, dt, p, dx, dy, dist, pAlive, searching);
      wantX = FLY.x; wantY = FLY.y; spd = FLY.s;
    } else if (a.d.coda && a.aggro) { // the Coda: their own AI (04h-coda), writes FLY
      updateCoda(a, dt, p, dx, dy, dist, pAlive);
      wantX = FLY.x; wantY = FLY.y; spd = FLY.s;
    } else if (a.lure && lureMove(a, dt)) { // drawn to an armed Sunder Charge (06c)
      wantX = LURE.x; wantY = LURE.y; spd = LURE.s;
    } else if (a.prey && preyMove(a, dt)) { // hunting a colonist (06c)
      wantX = PREY.x; wantY = PREY.y; spd = PREY.s;
    } else if (a.d.fly || a.d.under) { // Descant / Undertone: their own movers (below), write FLY
      if (a.d.fly) updateFlyer(a, dt, p, dx, dy, dist, pAlive); else updateBurrower(a, dt, p, dx, dy, dist, pAlive);
      wantX = FLY.x; wantY = FLY.y; spd = FLY.s;
    } else if (!a.aggro) { // wander
      a.wanderT -= dt;
      if (a.patrol) { a.wx = a.patrol.wx + a.offX; a.wy = a.patrol.wy + a.offY; a.wanderT = 1; }
      else if (a.wanderT <= 0) { a.wanderT = rand(2, 5); a.wx = a.x + rand(-120, 120); a.wy = a.y + rand(-120, 120); }
      const wx = a.wx - a.x, wy = a.wy - a.y, wd = Math.hypot(wx, wy);
      if (wd > 10) { wantX = wx / wd; wantY = wy / wd; spd *= a.patrol ? 0.42 : 0.3; }
    } else if (a.alpha) {
      cantorStep(a, dt, p, dx, dy, dist, pAlive);
      wantX = FLY.x; wantY = FLY.y; spd = FLY.s;
    } else if (a.type === 'skitter') {
      wantX = dx / dist; wantY = dy / dist;
      // slight weave so swarms don't move in single file
      const s = Math.sin(a.leg * 3) * 0.35 * a.side;
      wantX += -dy / dist * s; wantY += dx / dist * s;
      // bite: a short rear-back (0.16 s, a.bite) then the snap; it only lands if you're still in reach, so a dodge beats it
      if (a.bite > 0) { a.bite -= dt; spd *= 0.3; if (a.bite <= 0) { a.lunge = 0.12; if (pAlive && dist < a.r + p.r + 14) bugHit(a.d.dmg, a); } }
      else if (pAlive && dist < a.r + p.r + 6 && a.atkT <= 0 && !(G.world.h25 && !s25Reach(a))) { a.atkT = a.d.atk; a.bite = 0.16; }
    } else if (a.type === 'spitter') {
      const keep = a.d.keep;
      if (dist > keep + 40) { wantX = dx / dist; wantY = dy / dist; }
      else if (dist < keep - 70) { wantX = -dx / dist; wantY = -dy / dist; }
      else { wantX = -dy / dist * a.side * 0.6; wantY = dx / dist * a.side * 0.6; spd *= 0.6; }
      if (a.atkT <= 0 && dist < 520 && pAlive) {
        a.atkT = a.d.atk * rand(0.8, 1.2);
        const lead = dist / 380;
        const ang = Math.atan2(p.y + p.vy * lead * 0.6 - a.y, p.x + p.vx * lead * 0.6 - a.x);
        fireBullet(a.x + Math.cos(ang) * a.r, a.y + Math.sin(ang) * a.r, ang, 380, a.d.dmg, 1, 1.6, null, '#c8ff3a');
        AU.play('acid', 0, a.x, a.y);
      }
      if (dist < a.r + p.r + 4 && a.atkT <= 0) { a.atkT = a.d.atk; bugHit(a.d.dmg * 0.6, a); }
    } else if (a.type === 'hunter') { // fast, leaps at you
      a.stT -= dt;
      if (a.state === 0) {
        wantX = dx / dist; wantY = dy / dist;
        const s2 = (dist > 200 ? 0.48 : Math.sin(a.leg * 4) * 0.4) * a.side; wantX += -dy / dist * s2; wantY += dx / dist * s2;
        if (dist < 190 && a.stT <= 0 && pAlive) { a.state = 1; a.stT = 0.4; a.chx = dx / dist; a.chy = dy / dist; AU.play('growl', 0, a.x, a.y); }
        if (dist < a.r + p.r + 5 && a.atkT <= 0) { a.atkT = a.d.atk; bugHit(a.d.dmg * 0.7, a); }
      } else if (a.state === 1) { spd = 0; a.chx = dx / dist; a.chy = dy / dist; if (a.stT <= 0) { a.state = 2; a.stT = 0.35; a.hitDone = false; } } // crouch
      else {
        wantX = a.chx; wantY = a.chy; spd = 540;
        if (!a.hitDone && dist < a.r + p.r + 8) { a.hitDone = true; bugHit(a.d.dmg, a); }
        if (a.stT <= 0) { a.state = 0; a.stT = 1.6; }
      }
    } else if (a.type === 'spewer') { // slow artillery
      const keep = a.d.keep;
      if (dist > keep + 40) { wantX = dx / dist; wantY = dy / dist; }
      else if (dist < keep - 90) { wantX = -dx / dist; wantY = -dy / dist; }
      else spd = 0;
      if (a.atkT <= 0 && dist < 640 && pAlive) { a.atkT = a.d.atk * rand(0.85, 1.15); lobBile(a.x, a.y, p.x + p.vx * 0.55, p.y + p.vy * 0.55); }
    } else if (a.type === 'titan') { // boss: walks, winds up, sweeps a bile beam
      a.stT -= dt;
      if (a.state === 0) {
        wantX = dx / dist; wantY = dy / dist;
        if (a.stT <= 0 && dist < 520 && pAlive) { a.state = 1; a.stT = 1.0; a.beamA = Math.atan2(dy, dx); AU.play('roar', 0, a.x, a.y); }
        if (dist < a.r + p.r + 6 && a.atkT <= 0) { a.atkT = a.d.atk; bugHit(a.d.dmg, a); p.vx += dx / dist * 500; p.vy += dy / dist * 500; }
      } else {
        spd = 0;
        a.beamA += clamp(angDiff(a.beamA, Math.atan2(dy, dx)), -dt * (a.state === 1 ? 1.5 : 0.6), dt * (a.state === 1 ? 1.5 : 0.6));
        a.ang = a.beamA;
        if (a.state === 1) { if (a.stT <= 0) { a.state = 2; a.stT = 1.6; } }
        else {
          const ca = Math.cos(a.beamA), sa = Math.sin(a.beamA), mx0 = a.x + ca * a.r, my0 = a.y + sa * a.r;
          let bl = 380; // the beam stops at a shield dome
          for (const sh of G.shields) { const fx = sh.x - mx0, fy = sh.y - my0, tc = fx * ca + fy * sa, dq = fx * fx + fy * fy - tc * tc; if (tc > 0 && dq < sh.r * sh.r && d2(mx0, my0, sh.x, sh.y) > sh.r * sh.r) bl = Math.min(bl, Math.max(0, tc - Math.sqrt(sh.r * sh.r - dq))); }
          if (G.world.h25) bl = s25Beam(a, mx0, my0, ca, sa, bl); // 2.5D: and at cliffs and rims (04l)
          a.beamL = bl;
          const t2 = clamp((p.x - mx0) * ca + (p.y - my0) * sa, 0, bl), qx = mx0 + ca * t2, qy = my0 + sa * t2;
          if (pAlive && d2(p.x, p.y, qx, qy) < (28 + p.r) ** 2) { G.stat.bile = 0.5; hurtPlayer(45 * dt, true, a.x, a.y, 'Bile Titan beam'); }
          if (Math.random() < 0.8) { const tt = Math.random() * bl; part(mx0 + ca * tt, my0 + sa * tt, rand(-40, 40), rand(-40, 40), 0.4, rand(3, 6), '#ffb21e', 0.9); }
          if (a.stT <= 0) { a.state = 0; a.stT = 6; }
        }
      }
    } else if (a.type === 'charger') { // charges in a straight line, can't turn, crashes into rocks
      a.stT -= dt;
      if (a.state === 0) {
        heavyTurn(a, dx, dy, dt, HEAVY_TURN); wantX = Math.cos(a.ang); wantY = Math.sin(a.ang);
        const facing = Math.abs(angDiff(a.ang, Math.atan2(dy, dx))) < 0.5;
        if (dist < 420 && a.stT <= 0 && pAlive && facing && !(G.world.h25 && h25Round(a))) { a.state = 1; a.stT = 0.7; AU.play('roar', 0, a.x, a.y); }
        if (dist < a.r + p.r + 6 && a.atkT <= 0 && Math.abs(angDiff(a.ang, Math.atan2(dy, dx))) < 1.1) { a.atkT = a.d.atk; bugHit(a.d.dmg * 0.6, a); }
      } else if (a.state === 1) { // wind-up: aim tracks slowly
        spd = 0; heavyTurn(a, dx, dy, dt, HEAVY_TURN * 0.6); a.chx = Math.cos(a.ang); a.chy = Math.sin(a.ang);
        if (a.stT <= 0) { a.state = 2; a.stT = 1.4; a.hitDone = false; }
      } else {
        wantX = a.chx; wantY = a.chy; spd = 380;
        if (!a.hitDone && dist < a.r + p.r + 8) { a.hitDone = true; bugHit(a.d.dmg, a); p.vx += a.chx * 600; p.vy += a.chy * 600; }
        if (Math.random() < 0.6) part(a.x, a.y, rand(-30, 30), rand(-30, 30), 0.5, 8, 'rgba(140,120,100,.4)', 0.9, 12);
        if (a.stT <= 0) { a.state = 0; a.stT = 2.5; a.stun = 1.6; } // winded after a charge: a window to flank
      }
    } else { // brute: walk, wind up, charge (turns while charging, unlike the charger)
      a.stT -= dt;
      if (a.state === 0) {
        heavyTurn(a, dx, dy, dt, HEAVY_TURN * 1.3); wantX = Math.cos(a.ang); wantY = Math.sin(a.ang);
        const facing = Math.abs(angDiff(a.ang, Math.atan2(dy, dx))) < 0.5;
        if (dist < 280 && a.stT <= 0 && pAlive && facing && !(G.world.h25 && h25Round(a))) { a.state = 1; a.stT = 0.6; AU.play('roar', 0, a.x, a.y); }
        if (dist < a.r + p.r + 6 && a.atkT <= 0 && Math.abs(angDiff(a.ang, Math.atan2(dy, dx))) < 1.1) { a.atkT = a.d.atk; bugHit(a.d.dmg, a); }
      } else if (a.state === 1) { // wind-up: aim tracks slowly
        heavyTurn(a, dx, dy, dt, HEAVY_TURN * 0.8); a.chx = Math.cos(a.ang); a.chy = Math.sin(a.ang);
        spd = 0;
        if (a.stT <= 0) { a.state = 2; a.stT = 0.9; a.hitDone = false; }
      } else {
        wantX = a.chx; wantY = a.chy; spd = 340;
        if (!a.hitDone && dist < a.r + p.r + 8) { a.hitDone = true; bugHit(a.d.dmg * 1.2, a); p.vx += a.chx * 500; p.vy += a.chy * 500; }
        if (Math.random() < 0.5) part(a.x, a.y, rand(-30, 30), rand(-30, 30), 0.5, 7, 'rgba(140,120,100,.4)', 0.9, 10);
        if (a.stT <= 0) { a.state = 0; a.stT = 2.2; a.stun = 1.1; } // winded after a charge
      }
    }
    if (ground && !G.tut && !committed && !a.state && !(a.bite > 0) && spd > 0 && (wantX || wantY)) {
      const goal = a.lure || a.prey || (!a.aggro && !inspecting && a.rally);
      const gx = goal ? goal.x : a.aggro || inspecting ? tx : a.wx, gy = goal ? goal.y : a.aggro || inspecting ? ty : a.wy;
      // Preserve strafing and retreats when a ranged unit has a clear shot.
      if (d2(a.x, a.y, gx, gy) > 36 ** 2 && (gx - a.x) * wantX + (gy - a.y) * wantY > 1) {
        const q = navWaypoint(a, gx, gy, dt, spd);
        if (q) {
          const len = Math.hypot(q.x - a.x, q.y - a.y) || 1;
          wantX = (q.x - a.x) / len; wantY = (q.y - a.y) / len;
        }
      }
    }
    if (a.slow > 0) { a.slow -= dt; spd *= 0.4; } // choking in gas
    if (a.stag > 0) { a.stag -= dt; spd *= 0.12; } // staggered by a heavy hit (hitReact)
    if (TERR.grid && a.r < 16 && !a.d.fly) spd *= terrBugMul(a); // small bugs wade through mud, water and snow (06e)
    if (G.world.h25) spd *= h25BugMul(a); // 2.5D: titans haul themselves over cliffs (04m)
    const k = 1 - Math.exp(-dt * (a.d.fly ? (a.state === 2 ? 40 : 4) : a.type === 'hunter' && a.state === 2 ? 60 : a.state === 2 ? 3 : 8));
    a.vx = lerp(a.vx, wantX * spd, k); a.vy = lerp(a.vy, wantY * spd, k);
    // separation
    queryAliens(a.x, a.y, a.r + 30);
    for (let n = 0; n < nearN; n++) {
      const j = NEAR[n]; if (j === i) continue;
      const b = A[j]; if (b.hp <= 0 || !a.d.fly !== !b.d.fly || a.under || b.under || b.air) continue; // flyers only shove flyers, tunnellers nobody
      const sx = a.x - b.x, sy = a.y - b.y, rr = a.r + b.r;
      const dd = sx * sx + sy * sy;
      if (ground && dd <= 0.01) {
        a.y += i < j ? -1 : 1;
      } else if (ground && !committed && dd >= rr * rr && dd < (rr + 7) ** 2) {
        const spread = (rr + 7 - Math.sqrt(dd)) * .035 / rr;
        a.x += sx * spread; a.y += sy * spread;
      } else if (dd < rr * rr && dd > 0.01) {
        const dl = Math.sqrt(dd), push = (rr - dl) * 0.5 * (b.r / rr) * 2;
        a.x += (sx / dl) * push * 0.5; a.y += (sy / dl) * push * 0.5;
      }
    }
    // Limit the combined crowd shove so a dense spawn cannot jump a thin wall.
    if (ground && d2(a.x, a.y, oldX, oldY) > 8 ** 2) {
      const ratio = 8 / Math.hypot(a.x - oldX, a.y - oldY);
      a.x = lerp(oldX, a.x, ratio); a.y = lerp(oldY, a.y, ratio);
    }
    a.x += a.vx * dt; a.y += a.vy * dt;
    const bx = a.x, by = a.y;
    if (a.d.fly || a.under) { a.x = clamp(a.x, 20, G.world.W - 20); a.y = clamp(a.y, 20, G.world.H - 20); } // over the rocks / under them
    else pushOut(a, a.r);
    if (a.alpha && a.state === CANTOR.dash && Math.hypot(a.x - bx, a.y - by) > 1.5) cantorRecover(a);
    if ((a.type === 'charger' || (G.world.h25 && a.type === 'brute' && !a.alpha && h25Clr(bx, by) < 19)) && a.state === 2 && Math.hypot(a.x - bx, a.y - by) > 1.5) { // crashed into a rock (2.5D: brutes crash into cliffs too)
      a.state = 0; a.stT = 2.5; a.stun = a.type === 'brute' ? 2.4 : 3.5; a.vx = a.vy = 0;
      for (let q = 0; q < 10; q++) { const pq = part(a.x + a.chx * a.r, a.y + a.chy * a.r, rand(-160, 160), rand(-160, 160), rand(0.8, 1.3), rand(1.8, 3), '#4a4440', 0.98); pq.kind = 1; pq.h = 2; pq.vh = rand(120, 260); }
      AU.play('boom', 0, a.x, a.y); G.shake = Math.max(G.shake, 4);
    }
    for (let k = 0; k < G.shields.length; k++) { // shield domes keep aliens out
      const sh = G.shields[k], sx = a.x - sh.x, sy = a.y - sh.y, rr = sh.r + a.r, dd = sx * sx + sy * sy;
      if (dd < rr * rr) { const dl = Math.sqrt(dd) || 1; a.x = sh.x + sx / dl * rr; a.y = sh.y + sy / dl * rr; }
    }
    empPush(a); // walls and emplacements are solid; hunting bugs attack them (05c)
    if (ground) navCheckContact(a, oldX, oldY);
    const sp = a.vx * a.vx + a.vy * a.vy;
    if (a.aggro && (a.type === 'brute' || a.type === 'charger')) { if (a.state === 2) a.ang = Math.atan2(a.chy, a.chx); }
    else if (a.aggro && a.d.mach) machFace(a, dt, dx, dy);
    else if (a.aggro && a.d.coda) codaFace(a, dt, dx, dy);
    else if (sp > 25) { const ta = Math.atan2(a.vy, a.vx); a.ang += angDiff(a.ang, a.aggro && a.state !== 2 && (a.type === 'spitter' || a.type === 'spewer') ? Math.atan2(dy, dx) : ta) * Math.min(1, dt * 10); }
    else if (a.aggro) a.ang += angDiff(a.ang, Math.atan2(dy, dx)) * Math.min(1, dt * 6);
    if (!a.aggro && pAlive && !G.tut) stealthLook(a, dt, sp > 25); // look around, turn toward what it noticed
  }
  if (STL.lost && !STL.hunt) stealthLost();
  G.aggroN = aggroN; // drives the music
  shotsClear(); // flashes and landed rounds have been looked at (04i)
  G.chitT = (G.chitT || 0) - dt;
  if (nearN2 > 0 && G.chitT <= 0) { AU.play(G.faction === MACH_ID ? 'servo' : G.faction === CODA_ID ? 'chime' : 'chitter', nearN2); G.chitT = rand(0.2, 0.55) / Math.sqrt(nearN2); } // chittering scales with how many are close
  // compact dead
  let j = 0;
  for (let i = 0; i < A.length; i++) if (A[i].hp > 0) A[j++] = A[i];
  A.length = j;
}

/* ---------- bullets ---------- */
/* the bug a non-bug bullet at (x, y) hits, or null. Piercing bullets damage every bug they touch once and keep going (returns null). */
function bulletAlienAt(b, x, y) {
  const A = G.aliens;
  queryAliens(x, y, 3 + ALIEN_REACH); // hit test is d < a.r + 3; the reach keeps a titan's edge in the query
  for (let n = 0; n < nearN; n++) {
    const a = A[NEAR[n]];
    if (a.hp > 0 && a.emerge <= 0 && !a.under && d2(x, y, a.x, a.y) < (a.r + 3) * (a.r + 3) && !(G.world.h25 && !s25Hits(b, a))) {
      if (b.pierce) { if (!b.hits.includes(a)) { b.hits.push(a); const hk = damageAlien(a, b.dmg * s25Dmg(b, a), b.vx * 0.3, b.vy * 0.3, false, b.pen); if (b.from === 0) { if (b.hits.length === 1) G.hits++; G.hitMark.t = 0.18; G.hitMark.kill = a.hp <= 0; G.hitMark.kind = hk; } } continue; }
      return a;
    }
  }
  return null;
}
function updateBullets(dt) {
  const p = G.player, w = G.world, A = G.aliens;
  for (let i = 0; i < BULLETS.length; i++) {
    const b = BULLETS[i];
    if (!b.on) continue;
    G.ally = b.from === 2; // sentry, guard dog or Heron gunner: their kills aren't yours
    if (b.g && b.g.step) b.g.step(b, dt); // gear packs (02c)
    const steps = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 10));
    const sdt = dt / steps;
    let hitA = null, hitN = null, dead = false;
    if (b.pb) { // first update of a player shot: sweep from the soldier's body to the muzzle, so a bug right on top of you gets hit
      const l = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / l, uy = b.vy / l;
      for (let o = b.pb; o > 0 && !hitA; o -= 8) { const x = b.x - ux * o, y = b.y - uy * o; hitA = bulletAlienAt(b, x, y); if (hitA) { b.x = x; b.y = y; dead = true; } }
      b.pb = 0;
    }
    for (let s = 0; s < steps && !dead; s++) {
      b.x += b.vx * sdt; b.y += b.vy * sdt;
      if (w.h25 && s25Step(b, sdt)) { dead = b.wall = true; if (!b.blast && !b.flame) { sparkHit(b.x, b.y, b.vx, b.vy, 4); if (b.from === 0) AU.play('stonehit', 0, b.x, b.y); } break; } // 2.5D: cliffs, trench lips, rims (04l)
      if (b.tx != null && (b.tx - b.x) * b.vx + (b.ty - b.y) * b.vy <= 0) { b.x = b.tx; b.y = b.ty; dead = true; break; } // reached the crosshair (armAt)
      if (b.blast && Math.random() < 0.6) part(b.x, b.y, rand(-20, 20), rand(-20, 20), 0.5, 4, 'rgba(200,200,200,.5)', 0.9, 10);
      if (b.x < 0 || b.y < 0 || b.x > w.W || b.y > w.H || (w.gates && bulletGate(b)) || rockHit(b.x, b.y, 0)) { dead = b.wall = true; if (!b.blast && !b.flame) { sparkHit(b.x, b.y, b.vx, b.vy, 4); if (b.from === 0) AU.play('stonehit', 0, b.x, b.y); } break; }
      if (G.faction === MACH_ID && bulletFab(b)) { dead = true; break; } // fabricator walls
      if (G.faction === MACH_ID && b.from !== 1 && G.machDrops.length && bulletShip(b)) { dead = true; break; } // Tithe dropship hull
      if (G.faction === CODA_ID && bulletSpire(b)) { dead = true; break; } // spire crystal
      if (b.from !== 1) {
        hitA = bulletAlienAt(b, b.x, b.y);
        if (hitA) { dead = true; break; }
        if (w.clutch && bulletEgg(b)) { dead = true; break; }
        if ((w.evac || w.heart) && m2Bullet(b)) { dead = true; break; } // colonists (friendly fire) and the brood heart, 06c
        if (w.tower && !w.tower.dead && d2(b.x, b.y, w.tower.x, w.tower.y) < w.tower.r * w.tower.r) { damageTower(b.dmg * (b.pen >= 2 ? 1 : 0.25)); dead = true; break; }
        if (w.roost && !w.roost.dead && bulletRoost(b)) { dead = true; break; }
        if (w.outposts && w.outposts.length && outBullet(b)) { dead = true; break; } // enemy installations, 06e
        if (b.flame) for (const nst of w.nests) if (!nst.dead) for (const h of nst.holes) if (!h.dead && d2(b.x, b.y, h.x, h.y) < h.r * h.r) damageHole(nst, h, b.dmg * 0.1, true); // bug holes only fear explosives
      } else if (EMP.list.length && empBullet(b)) { // a wall or emplacement stops enemy shots (05c)
        dead = true; break;
      } else if (shieldBlocks(b.x, b.y)) {
        dead = true; burst(b.x, b.y, 6, '#9fe8ff', 80, 0.3, 2.5); break;
      } else if (!p.dead && p.dropT <= 0 && d2(b.x, b.y, p.x, p.y) < (p.r + 5) * (p.r + 5) && !(w.h25 && !s25HitsPlayer(b, p))) {
        { const hp0 = p.hp; hurtPlayer(b.dmg, false, b.x - b.vx, b.y - b.vy, b.src || 'Spitter acid'); if (!p.dead) injHit(hp0 - p.hp, 'front'); } dead = true;
        decal(b.x, b.y, 10, 'rgba(240,170,40,.35)', 1);
        break;
      }
    }
    b.life -= dt;
    if (b.life <= 0) dead = true;
    if (dead) {
      b.on = false;
      if (b.g && b.g.end && b.g.end(b, hitA)) continue; // gear packs (02c): true = handled (it may set b.on again to fly on)
      if (b.loud && b.from === 0) recordSnap(b); // unsuppressed rounds landing near enemies make them suspicious (04i)
      if (b.blast) { if (hitA && b.impact) damageAlien(hitA, b.impact, b.vx, b.vy, false, b.ipen || 5); if (b.src) G.blastSrc = b.src; fx2Kind('a'); if (w.h25) S25.z = b.az; explode(b.x, b.y, b.blast.r, b.blast.dmg, true, false, b.ff); G.blastSrc = null; } // rockets: a direct hit first
      else if (hitA) { G.attB = b.att; const hk = damageAlien(hitA, b.dmg * s25Dmg(b, hitA), b.vx, b.vy, false, b.pen); G.attB = false; if (b.g && b.g.hit) b.g.hit(b, hitA, hk); if ((b.inc || b.flame) && b.from === 0 && hitA.hp > 0 && (b.flame || hk !== 'bounce')) hitA.burn = Math.max(hitA.burn || 0, b.inc ? 3 : 2); /* set on fire */ if (b.from === 0) { if (!b.flame) G.hits++; G.hitMark.t = 0.18; G.hitMark.kill = hitA.hp <= 0; G.hitMark.kind = hk; } }
      else if (b.from === 1) burst(b.x, b.y, 5, isOrb(b) ? '#e2b8ff' : '#c8ff3a', 50, 0.3, 2.5);
    }
  }
  G.ally = false;
}

/* ---------- nests ---------- */
function shieldBlocks(x, y) {
  for (let k = 0; k < G.shields.length; k++) { const sh = G.shields[k]; if (d2(x, y, sh.x, sh.y) < sh.r * sh.r) return true; }
  return false;
}
/* bug holes: only explosions hurt them (flamethrower 10%); a nest is destroyed when all its holes are sealed */
function damageHole(n, h, dmg, quiet) {
  if (h.dead || n.dead) return;
  h.hp -= dmg; h.flash = 0.08;
  if (!quiet) burst(h.x + rand(-8, 8), h.y + rand(-8, 8), 4, '#5a4028', 80, 0.4, 3);
  if (h.hp <= 0) killHole(n, h);
}
function killHole(n, h) {
  if (h.dead) return;
  h.dead = true; h.hp = 0; orderTick('holes', 1);
  for (let i = 0; i < 18; i++) { const q = part(h.x + rand(-8, 8), h.y + rand(-8, 8), rand(-45, 45), rand(-45, 45), rand(1, 1.6), rand(2, 3.5), '#5a4028', 0.97); q.kind = 1; q.h = 2; q.vh = rand(300, 540); } // dirt geyser
  for (let i = 0; i < 6; i++) { const q = part(h.x, h.y, rand(-30, 30), rand(-30, 30), rand(1.5, 2.5), 12, 'rgba(110,84,56,.45)', 0.95, 18); q.kind = 3; }
  decal(h.x, h.y, 32, '', 4);
  G.shake = Math.max(G.shake, 5);
  const left = n.holes.filter(o => !o.dead).length;
  if (left) { msg((n.fab ? 'Vent sealed (' : n.spire ? 'Prong shattered (' : 'Bug hole sealed (') + left + ' left)', '#d59cff'); AU.play('boom'); return; }
  n.dead = true;
  G.booms.push({ x: n.x, y: n.y, r: 110, t: 0, max: 0.7 });
  const nl = G.world.nests.filter(x => !x.dead).length;
  if (n.fab) { fabDown(n); msg(nl ? 'Fabricator destroyed (' + nl + ' left)' : 'All fabricators destroyed', '#d59cff'); bark('fab'); }
  else if (n.spire) { spireDown(n); msg(nl ? 'Spire shattered (' + nl + ' left)' : 'All spires shattered', '#d59cff'); bark('spire'); }
  else { msg(nl ? 'Nest destroyed (' + nl + ' left)' : 'All nests destroyed', '#d59cff'); bark('nest'); }
  AU.play('sting');
  checkObjectives();
}
function damageTower(dmg) {
  const t = G.world.tower; if (!t || t.dead) return;
  t.hp -= dmg; t.flash = 0.08;
  if (t.hp <= 0) {
    t.dead = true; G.optDone = true;
    G.booms.push({ x: t.x, y: t.y, r: 120, t: 0, max: 0.8 }); burst(t.x, t.y, 50, '#ff9a3a', 240, 1, 5); decal(t.x, t.y, 60, '', 4);
    G.carried.c += 4; G.carried.r += 1;
    msg('Spore tower destroyed: stratagems back online (+4 samples, +1 rare)', '#7dff8a'); AU.play('sting');
  }
}
function holeNear(x, y, r) { // nearest living bug hole within r (or null)
  let best = null, bd = r * r;
  for (const n of G.world.nests) if (!n.dead) for (const h of n.holes) if (!h.dead) { const dd = d2(x, y, h.x, h.y); if (dd < bd) { bd = dd; best = { n, h }; } }
  return best;
}

/* ---------- explosions ---------- */
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255); }
function explode(x, y, r, dmg, friendly, quiet, ffMul) { // ffMul: extra scale on the damage to the player (mortar shells 0.5)
  const h25 = G.world.h25, bz = S25.z; S25.z = null; // 2.5D: height of the blast (04l)
  const blastCause = G.blastSrc; // a secondary explosion may replace the global source
  if (V25.on) dirBlast(x, y, r); // director camera lean (09b-director, 2.5D only)
  blastFx(x, y, r); // fireball, sparks, embers, debris, dust ring, smoke, flash lights, camera shove (08-fx)
  if (r > 100) { G.flash = Math.max(G.flash || 0, 0.15); AU.muffle(0.6); }
  decal(x, y, r * 0.9, '', 4); // scorch crater stamp
  { const pl = G.player, pd = Math.hypot(pl.x - x, pl.y - y); G.shake = Math.max(G.shake, r / 9 * clamp(1.2 - pd / 800, 0.15, 1.2)); } // shake by distance
  const bk = FX2.nextT === G.t ? FX2.next : null; // 08e fx2Kind: a grenade or rocket, b a shell or bomb
  AU.play(G.boomSnd || (bk === 'a' ? 'boom' : bk === 'b' ? 'bigboom' : !quiet && r > 75 ? 'bigboom' : 'boom'), 0, x, y); // G.boomSnd: a caller's own blast sound (meteors)
  queryAliens(x, y, r + ALIEN_REACH);
  const A = G.aliens; if (G.world.h25) B25.blast = r; // 2.5D: what this kills flies (04k)
  for (let n = 0; n < nearN; n++) {
    const a = A[NEAR[n]];
    const d = Math.sqrt(d2(x, y, a.x, a.y));
    if (d < r + a.r) { const f = (1 - 0.5 * d / (r + a.r)) * (h25 && !a.colo ? s25Cover(x, y, a.x, a.y, s25BugMid(a), bz) : 1); damageAlien(a, dmg * f, (a.x - x) / (d || 1) * 900, (a.y - y) / (d || 1) * 900, false, r < 60 ? 3 : r < 100 ? 4 : 5); } // blast pen 3-5 by size
  }
  if (G.world.h25) blastLift(x, y, r); // and light bugs that lived are thrown
  for (const nst of G.world.nests) {
    if (nst.dead || d2(x, y, nst.x, nst.y) > (r + 140) ** 2) continue;
    for (const h of nst.holes) { if (h.dead) continue; const d = Math.sqrt(d2(x, y, h.x, h.y)); if (d < r + h.r) damageHole(nst, h, dmg * (1 - 0.5 * d / (r + h.r))); }
  }
  if (G.world.clutch) damageEggs(x, y, r, dmg);
  if (G.world.gates) blastGates(x, y, r, dmg);
  if (G.world.evac) m2Blast(x, y, r, dmg); // colonists, 06c
  if (G.world.pois) poiBlast(x, y, r, dmg); // strongbox doors, 06d
  if (G.machDrops.length) shipBlast(x, y, r, dmg);
  if (G.world.outposts) outBlast(x, y, r, dmg); // enemy installations, 06e
  walkerBlast(x, y, r, dmg);
  roverBlast(x, y, r, dmg);
  empBlast(x, y, r, dmg); // walls and emplacements (05c)
  const tw = G.world.tower;
  if (tw && !tw.dead) { const d = Math.sqrt(d2(x, y, tw.x, tw.y)); if (d < r + tw.r) damageTower(dmg * (1 - 0.5 * d / (r + tw.r))); }
  if (G.world.roost) roostBlast(x, y, r, dmg);
  const p = G.player;
  if (friendly !== false && !p.dead) {
    const d = Math.sqrt(d2(x, y, p.x, p.y));
    if (d < r + p.r) {
      const dealt = dmg * (1 - 0.5 * d / (r + p.r)) * 0.45 * (p.diveT > 0 || p.proneT > 0 ? 0.5 : 1) * (ffMul == null ? 1 : ffMul) * (armourHas('lining') ? 0.5 : 1) * (h25 ? s25Cover(x, y, p.x, p.y, s25PlayerMid(p), bz) : 1); // diving halves blast damage, so does Blast Lining; 2.5D: so does ground in between
      const hp0 = p.hp; G.hitBy = blastCause || 'your own explosion'; hurtPlayer(dealt, false, x, y); G.hitBy = null;
      p.vx += (p.x - x) / (d || 1) * 300; p.vy += (p.y - y) / (d || 1) * 300;
      if (dealt >= 15 && hp0 - p.hp >= 8 && !p.dead && !armourHas('lining')) { // ragdoll: flung away, spinning (not when the shield pack soaked it)
        p.ragT = 0.6; p.diveT = 0; p.proneT = 0; p.ragAng = p.ang;
        p.rvx = (p.x - x) / (d || 1) * 520; p.rvy = (p.y - y) / (d || 1) * 520; p.spin = (Math.random() < 0.5 ? -1 : 1) * rand(10.5, 21);
        p.ragLand = 1; // may hurt a leg on landing (updateInjury)
      }
      if (!p.dead) injHit(hp0 - p.hp, 'blast', d < (r + p.r) * 0.45); // a blast at your feet hurts a leg, farther out an arm
    }
  }
  if (h25) s25Dig(x, y, r, bk, bz); // 2.5D: the hole it leaves (04l)
}

/* ---------- small effects ---------- */
function updateEffects(dt) {
  if (FX2.P.length) fx2Update(dt);
  g25Update(dt); // 2.5D effects (08h)
  for (let i = 0; i < PARTS.length; i++) {
    const p = PARTS[i];
    if (p.life <= 0) continue;
    p.life -= dt;
    // Expire remote cosmetic particles without integrating invisible debris.
    if (p.life <= 0 || Math.abs(p.x - G.cam.x) > VW / SCALE / 2 + 900 ||
        Math.abs(p.y - G.cam.y) > VH / SCALE / 2 / V25.KY + 900) { p.life = 0; continue; }
    const f = Math.pow(p.drag, dt * 60);
    p.vx *= f; p.vy *= f;
    p.x += p.vx * dt; p.y += p.vy * dt; p.size += p.grow * dt;
    if (p.kind === 1) { // debris with fake height: falls, bounces once, rests
      p.vh -= 900 * dt; p.h += p.vh * dt;
      if (p.h < 0) { if (!p.bounced) { p.h = 0; p.vh = -p.vh * 0.35; p.bounced = true; p.vx *= 0.5; p.vy *= 0.5; } else { p.h = 0; p.vh = 0; p.vx = p.vy = 0; } }
    } else if (p.kind === 8) { // brass casing: tumbles up, rings off the ground, rolls to a stop and lies there a while
      p.vh -= 1100 * dt; p.h += p.vh * dt; p.ang += p.sp * dt;
      if (p.h < 0) { p.h = 0; if (p.vh < -60) { p.vh = -p.vh * 0.32; p.vx *= 0.55; p.vy *= 0.55; p.sp *= 0.5; } else { p.vh = 0; p.vx *= 0.8; p.vy *= 0.8; p.sp *= 0.85; } }
    } else if (p.kind === 3) { p.x += G.wind.x * dt; p.y += G.wind.y * dt; p.ang += p.sp * dt; } // smoke drifts with the wind
    else if (p.kind === 2) p.ang += p.sp * dt;
    else if (p.kind === 7) { p.x += G.wind.x * 2 * dt; p.y += (G.wind.y * 2 - 18) * dt; p.vx += Math.sin(G.t * 3 + i) * 40 * dt; } // embers ride the wind
  }
  if (G.fires.length && fxOn()) for (const f of G.fires) if (Math.random() < dt * 5 && d2(f.x, f.y, G.cam.x, G.cam.y) < 900 * 900) { const q = part(f.x + rand(-f.r, f.r) * 0.6, f.y + rand(-f.r, f.r) * 0.6, rand(-20, 20), -rand(30, 70), rand(1, 2.2), rand(0.8, 1.4), Math.random() < 0.5 ? '#ffb050' : '#ff7a2a', 0.96); q.kind = 7; } // embers off fires (visual)
  G.windA += dt * 0.05; G.wind.x = Math.cos(G.windA) * 16; G.wind.y = Math.sin(G.windA) * 7 - 5;
  for (let i = G.booms.length - 1; i >= 0; i--) { const b = G.booms[i]; b.t += dt; if (b.t >= b.max) G.booms.splice(i, 1); }
  updateSmokes(dt);
  if (G.world.h25) updateBodies25(dt); // 2.5D: flying and sliding bodies (04k)
  // grenades
  for (let i = G.nades.length - 1; i >= 0; i--) {
    const n = G.nades[i];
    n.t += dt;
    if (n.az != null) nadeStep(n, dt); // 2.5D: real flight (04k)
    else if (n.t < n.flight) { const f = n.t / n.flight; n.x = lerp(n.sx, n.tx, f); n.y = lerp(n.sy, n.ty, f); n.h = Math.sin(f * Math.PI) * 40; }
    else {
      n.h = 0;
      if (!n.landed) { n.landed = true; const T = THROWABLES[n.k || 'frag'], hit = T.seal && holeNear(n.x, n.y, 30); if (hit) { n.x = hit.h.x; n.y = hit.h.y; n.hole = hit; n.fuse = Math.min(n.fuse, 0.3); } else if (n.k === 'contact' || T.touch) n.fuse = 0; } // it rolls into the hole (stun and smoke bounce off)
    }
    if ((n.k === 'contact' || THROWABLES[n.k || 'frag'].touch) && !n.landed && n.t > 0.08) { queryAliens(n.x, n.y, 12 + ALIEN_REACH); for (let q = 0; q < nearN; q++) { const a = G.aliens[NEAR[q]]; if (a.hp > 0 && a.emerge <= 0 && d2(a.x, a.y, n.x, n.y) < (a.r + 6) ** 2 && nadeTouch(n, a)) { n.fuse = 0; n.hitA = a; break; } } } // goes off on the first bug it touches
    n.fuse -= dt;
    if (THROWABLES[n.k || 'frag'].step) THROWABLES[n.k].step(n, dt); // gear packs (02c)
    if (n.fuse <= 0) { G.nades.splice(i, 1); nadeBlast(n); }
  }
  // bile globs and puddles
  const pl = G.player;
  for (let i = G.lobs.length - 1; i >= 0; i--) {
    const l = G.lobs[i]; l.t += dt; if (l.arc) lobStep(l);
    if (l.t < l.flight) continue;
    if (shieldBlocks(l.tx, l.ty)) { burst(l.tx, l.ty, 12, '#9fe8ff', 120, 0.4, 3); AU.play('shieldhit', 0, l.tx, l.ty); G.lobs.splice(i, 1); continue; } // splashes on the dome
    if (!pl.dead && d2(pl.x, pl.y, l.tx, l.ty) < (60 + pl.r) ** 2) { G.stat.bile = 1.2; const hp0 = pl.hp; hurtPlayer(28, false, l.tx, l.ty, 'Bile Spewer splash'); if (!pl.dead) injHit(hp0 - pl.hp, 'bile'); }
    G.puddles.push({ x: l.tx, y: l.ty, r: 52, life: 4, max: 4 });
    burst(l.tx, l.ty, 14, '#ffb21e', 140, 0.5, 3); decal(l.tx, l.ty, 40, 'rgba(230,150,20,.4)', 1); AU.play('acid', 0, l.tx, l.ty);
    G.lobs.splice(i, 1);
  }
  let inBile = false; // overlapping pools burn once, not once each
  for (let i = G.puddles.length - 1; i >= 0; i--) {
    const pu = G.puddles[i]; pu.life -= dt;
    if (!inBile && !pl.dead && pl.dropT <= 0 && pl.jumpT <= 0 && d2(pl.x, pl.y, pu.x, pu.y) < pu.r * pu.r) { G.stat.bile = Math.max(G.stat.bile, 0.5); hurtPlayer(14 * dt, true, null, null, 'Bile pool'); inBile = true; } // a jump clears it, like bites
    if (pu.life <= 0) G.puddles.splice(i, 1);
  }
  // breaches (dirt bursts where aliens dig out)
  for (let i = G.breaches.length - 1; i >= 0; i--) {
    const b = G.breaches[i]; b.t -= dt;
    if (Math.random() < 0.5) part(b.x + rand(-20, 20), b.y + rand(-20, 20), rand(-60, 60), rand(-60, 60), 0.6, 6, 'rgba(120,90,60,.6)', 0.88, 6);
    if (b.t <= 0) G.breaches.splice(i, 1);
  }
}
