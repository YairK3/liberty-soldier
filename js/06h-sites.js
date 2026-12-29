/* ===================== sites: small places with a story and a choice (mission module 'sites', 06f) =====================
   w.sites = [{ k, x, y, ang, bits, trail, ... }], 2-3 per map: SITE_PLAN names them for the first 12 missions, later ones draw them by
   level. Like the points of interest (06d) each is a "?" on the maps until you come near or the radar tower is online. From farther away
   the world points at them: tracks on the ground (s.trail), smoke, and flares over places where somebody is still alive (06h-sites-art).
   'outpost'   Lost outpost: a dead sentry inside its own minefield (SITE_MINES; the boot tracks lead in through the gap). Repair it (E,
               stay close), then E picks it up and puts it down anywhere, as often as you like.
   'shrine'    Warden shrine, two stones, one bargain: every stim you carry for a Tactical Nuke, or wake it: you see every enemy on the
               map for the rest of the mission and get napalm, and three hunting parties come for you.
   'armoury'   Sealed armoury: carry its power cell (at the other end of the cable) to the door, then take one of three support weapons.
   'hold'      Crashed freighter with a rover or a walker clamped inside: cut the clamps (loud), drive off, short on ammo.
   'survivor'  A soldier holding out. Reach them: they mark every site and base, follow you, shoot, hand you magazines, and can be
               picked up when they go down. On the ramp with you they are worth samples.
   'sleepers'  A sleeping nest (or a parked squad) round a dead soldier's pack and samples. Sneaking is silent, everything else adds up.
   'chest'     Tithe pay chest: opening it locks you in a ring with two waves. Pays one reinforcement, rare samples, every call-in ready.
   'relay'     Broadcast post: put it on the air for two Song Decoys (stratagem SITE_SONG): everything within LURE_PULL goes for the decoy
               instead of you, until it bursts.
   Drawing: 06h-sites-art.js. Test: tests/sites.mjs. */
const SITE_DEF = {
  outpost: { name: 'Lost outpost', col: '#ffb27a', keep: 205 },
  shrine: { name: 'Warden shrine', col: '#8ff0d8', keep: 120 },
  armoury: { name: 'Sealed armoury', col: '#7fc4ff', keep: 135 },
  hold: { name: 'Crashed freighter', col: '#ffd27a', keep: 140 },
  survivor: { name: 'Survivor', col: '#9dff9a', keep: 125 },
  sleepers: { name: 'Quiet ground', col: '#d8c8a0', keep: 170 },
  chest: { name: 'Tithe pay chest', col: '#ffcf4a', keep: 215 },
  relay: { name: 'Broadcast post', col: '#ff9ad0', keep: 125 }
};
const SITE_KINDS = Object.keys(SITE_DEF);
/* old = which of the battery, strongbox and courier wreck stay (the radar tower always does); sites = [kind, near or far from the
   natural routes, variant] */
const SITE_PLAN = [
  { old: ['battery', 'vault'], sites: [['survivor', 'near'], ['outpost', 'near', 'sentry']] },
  { old: ['wreck'], sites: [['outpost', 'near', 'sentry'], ['armoury', 'far', ['mg', 'arc', 'gl']]] },
  { old: ['vault'], sites: [['relay', 'near'], ['sleepers', 'far', 'jump']] },
  { old: ['battery', 'vault'], sites: [['hold', 'near', 'rover'], ['survivor', 'far']] },
  { old: ['battery'], sites: [['shrine', 'near'], ['sleepers', 'far', 'shieldpack'], ['armoury', 'far', ['rail', 'rocket', 'flame']]] },
  { old: [], sites: [['relay', 'far'], ['hold', 'near', 'rover'], ['chest', 'far']] },
  { old: ['wreck'], sites: [['sleepers', 'near', 'supplypack'], ['shrine', 'far'], ['outpost', 'far', 'rsentry']] },
  { old: ['vault'], sites: [['survivor', 'near'], ['relay', 'near'], ['chest', 'far']] },
  { old: ['battery'], sites: [['outpost', 'near', 'mortar'], ['armoury', 'far', ['acannon', 'flame', 'mg']], ['hold', 'far', 'walker']] },
  { old: ['wreck', 'vault'], sites: [['chest', 'near'], ['shrine', 'far'], ['survivor', 'far']] },
  { old: ['battery'], sites: [['armoury', 'near', ['acannon', 'rail', 'kestrel']], ['shrine', 'far'], ['relay', 'far']] },
  { old: ['vault'], sites: [['hold', 'near', 'walker'], ['survivor', 'near'], ['chest', 'far']] }
];
const SITE_WPN = [['mg', 'rail', 'gl'], ['rocket', 'arc', 'flame'], ['acannon', 'beam', 'gl'], ['rail', 'kestrel', 'flame'], ['ccannon', 'mg', 'arc']];
const SITE_NAMES = ['Cpl. Vance', 'Sgt. Okoro', 'Pvt. Lindqvist', 'Lt. Haddad', 'Cpl. Reyes', 'Pvt. Tamm'];
const SITE_SEE = 480, SITE_FIX_T = 6, SITE_CUT_T = 4, SITE_AIR_T = 8, SITE_MINES = 12, SITE_MINE_R = 62, SITE_MINE_DMG = 95;
const CHEST_R = 195, CHEST_T = 24, SURV_HP = 140, SLEEP_R = 170, LURE_PULL = 900, LURE_T = 15, LURE_HP = 520;
const SI = { decoys: [], flares: [], flareT: 0, hunt: null, pullT: 0, surv: null }; // running state, reset by sitesStart

const SITE_SONG = { id: 'lure', name: 'Song Decoy', code: 'LRLRU', cd: 6, delay: 0.5, kind: 'lure', icon: 'lure', cat: 'bonus', tint: '#ff9ad0', bonus: true, desc: 'From a broadcast post. Enemies within ' + LURE_PULL / 10 + ' m go for it for ' + LURE_T + ' s, then it bursts.' };
if (!CALLIN_BY_ID.lure) {
  CALLINS.forEach(c => { if (c.code.startsWith(SITE_SONG.code) || SITE_SONG.code.startsWith(c.code)) console.warn('Stratagem code clash:', c.id, 'lure'); });
  CALLINS.push(SITE_SONG); CALLIN_BY_ID.lure = SITE_SONG;
}

/* ---------- which sites a level gets ---------- */
function sitePlan(level) {
  if (level >= 1 && level <= SITE_PLAN.length) return SITE_PLAN[level - 1];
  const r = mulberry32((level * 9176) ^ 0x51e5), take = (pool, n) => { const out = []; while (out.length < n && pool.length) out.push(pool.splice((r() * pool.length) | 0, 1)[0]); return out; };
  const last = level > SITE_PLAN.length + 1 ? sitePlan0(level - 1) : [], old = take(['battery', 'vault', 'wreck'], r() < 0.5 ? 1 : 2);
  return { old, sites: take(SITE_KINDS.filter(k => k !== last[0]), 3).map((k, i) => [k, i ? 'far' : 'near', siteVariant(k, r)]) };
}
function sitePlan0(level) { const r = mulberry32((level * 9176) ^ 0x51e5); r(); return [SITE_KINDS[(r() * SITE_KINDS.length) | 0]]; } // a light push against repeats
function siteVariant(k, r) {
  const one = a => a[(r() * a.length) | 0];
  return k === 'outpost' ? one(['sentry', 'rsentry', 'mortar']) : k === 'armoury' ? one(SITE_WPN) : k === 'hold' ? one(['rover', 'walker']) : k === 'sleepers' ? one(['jump', 'shieldpack', 'dog', 'supplypack']) : null;
}

/* ---------- placement ---------- */
const siteRel = (s, f, r) => { const c = Math.cos(s.ang), n = Math.sin(s.ang); return { x: s.x + f * c - r * n, y: s.y + f * n + r * c }; };
/* lines a player is likely to walk: landing zone to each job, and from there to the pad */
function siteRoutes(w) {
  const E = w.evac, P = [w.gen, w.den, w.heart, w.camp, E, E && E.pad].concat(w.terminals || [], w.cells || [], w.sabotage ? w.sabotage.nodes : [], w.colo || []).filter(q => q && q.x != null), L = [];
  for (const q of P.length ? P : w.nests) L.push([w.start.x, w.start.y, q.x, q.y], [q.x, q.y, w.extract.x, w.extract.y]);
  return L;
}
function siteOff(L, x, y) { // distance to the nearest of those lines
  let b = 1e18;
  for (const [ax, ay, bx, by] of L) { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); b = Math.min(b, d2(x, y, ax + dx * t, ay + dy * t)); }
  return Math.sqrt(b);
}
function genSites(w, level, c) {
  w.sites = []; const L = siteRoutes(w), rnd = c.rnd;
  for (const [k, where, v] of sitePlan(level).sites) {
    let best = null, bs = 1e9;
    const wet = q => { const R = SITE_DEF[k].keep - 10; return w.maws.concat(w.pools).some(o => d2(o.x, o.y, q.x, q.y) < (R + o.r) ** 2) || w.caches.some(o => d2(o.x, o.y, q.x, q.y) < 130 * 130); };
    for (let i = 0; i < 12; i++) {
      const q = c.spot(k === 'survivor' ? 700 : 850, i < 8 ? 95 : 75, 460) || c.spot(600, 62, 380); if (!q) continue;
      const off = siteOff(L, q.x, q.y), sc = (where === 'near' ? Math.abs(off - 330) : Math.max(0, 1000 - off)) + (wet(q) ? 5000 : 0);
      if (sc < bs) { bs = sc; best = q; }
    }
    if (!best) continue;
    const s = { k, x: Math.round(best.x), y: Math.round(best.y), ang: rnd() * TAU, v: v || null, id: w.sites.length, seed: (rnd() * 1e6) | 0 };
    siteBuild(w, s, c, L); w.sites.push(s);
  }
}
/* the pieces standing at a site: b = { b: kind, x, y, a: heading, r: solid radius or 0 }, plus its own data */
function siteBuild(w, s, c, L) {
  const rnd = c.rnd, B = s.bits = [], at = (b, f, r, a, solid) => { const q = siteRel(s, f, r); B.push({ b, x: q.x, y: q.y, a: s.ang + (a || 0), r: solid || 0 }); };
  if (s.k === 'armoury' || s.k === 'chest') s.ang = Math.PI / 2 + (rnd() - 0.5) * 1.2; // doors face the camera
  if (s.k === 'outpost') {
    at('bunker', -62, -30, 0, 30); at('bags', 48, -34, -0.6); at('bags', 50, 36, 0.6); at('flag', -30, 62, 0.4); at('crates', -20, -84, 0.5, 18); at('wire', -4, 100, 1.5);
    s.gun = { x: s.x, y: s.y };
    s.mines = []; const gap = 0; // the tracks come in along s.ang + gap
    for (let i = 0; i < SITE_MINES; i++) { const a = s.ang + gap + 0.42 + (i + 0.5) / SITE_MINES * (TAU - 0.84), d = 122 + (i % 2) * 44 + rnd() * 14; s.mines.push({ x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d }); }
  } else if (s.k === 'shrine') {
    s.ang = Math.PI / 2; s.stones = [Object.assign(siteRel(s, 66, 74), { id: 'blood' }), Object.assign(siteRel(s, 66, -74), { id: 'wake' })];
  } else if (s.k === 'armoury') {
    at('shelter', 0, 0, 0, 46); at('crates', -34, 78, 0.8, 18); at('barrels', -22, -82, 0, 17); at('antenna', -70, 30, 0.4);
    s.guns = s.v; s.racks = [0, 1, 2].map(i => Object.assign(siteRel(s, 92, (i - 1) * 46), { id: s.guns[i] }));
    for (let i = 0; i < 300 && !s.cell; i++) { // the cell: a walk away, on open ground, at the end of the cable
      const a = rnd() * TAU, d = 380 + rnd() * 260, x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d;
      if (c.clear(x, y, i < 200 ? 60 : 34) && !(i < 200 && w.maws.concat(w.pools).some(q => siteOff([[s.x, s.y, x, y]], q.x, q.y) < q.r + 40)) && !w.nests.some(n => d2(x, y, n.x, n.y) < 330 * 330) && ![w.start, w.extract].some(q => d2(x, y, q.x, q.y) < 260 * 260)) s.cell = { x, y };
    }
    if (!s.cell) s.cell = siteRel(s, 150, 40);
  } else if (s.k === 'hold') {
    at('lifter', -58, 0, 0, 38); at('crates', 6, 88, 0.3, 18); at('barrels', -10, -84, 0, 17); at('crate', 62, 66, 1.1);
    s.bay = siteRel(s, 34, 0);
  } else if (s.k === 'survivor') {
    at('pod', -34, 6, 0.5, 20); at('bags', 34, -30, -0.7); at('bags', 36, 32, 0.7); at('crate', -10, 58, 0.4); at('radio', -8, -52, 0);
    s.who = SITE_NAMES[s.seed % SITE_NAMES.length];
  } else if (s.k === 'sleepers') {
    at('flag', -26, -20, 0.2); at('pod', -46, 34, 2.1, 20);
    s.spots = []; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rnd() * 0.4, d = 72 + (i % 3) * 34 + rnd() * 14; s.spots.push({ x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d }); }
    s.loot = [[14, 0, 1], [30, 34, 0], [26, -38, 0], [-8, 58, 0], [54, 6, 0]].map(q => Object.assign(siteRel(s, q[0], q[1]), { rare: !!q[2], taken: false }));
    w.samples.push(...s.loot);
  } else if (s.k === 'chest') {
    s.posts = []; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; s.posts.push({ x: s.x + Math.cos(a) * CHEST_R, y: s.y + Math.sin(a) * CHEST_R }); }
  } else if (s.k === 'relay') {
    at('post', 0, 0, 0, 16); at('radio', 26, 36, 0.3); at('antenna', -44, -34, 0); at('crates', -30, 56, 0.4, 18);
  }
  // tracks: from the nearest walking line in to the site (the outpost's come in through the gap in its minefield)
  const kind = { outpost: 'boots', survivor: 'boots', hold: 'skid', sleepers: w.faction === MACH_ID ? 'boots' : 'claws', chest: 'wheels', relay: 'wheels' }[s.k];
  if (kind) {
    let a = s.ang; if (s.k !== 'outpost') { let b = 1e18; for (let i = 0; i < 24; i++) { const t = i / 24 * TAU, o = siteOff(L, s.x + Math.cos(t) * 500, s.y + Math.sin(t) * 500); if (o < b) { b = o; a = t; } } }
    if (s.k === 'hold') a = s.ang + Math.PI; // the furrow it ploughed
    const T = [], step = 16; let x = s.x + Math.cos(a) * 60, y = s.y + Math.sin(a) * 60, h = a;
    for (let i = 0; i < (kind === 'skid' ? 34 : 46); i++) {
      x += Math.cos(h) * step; y += Math.sin(h) * step; if (i > 12) h += (rnd() - 0.5) * (kind === 'skid' ? 0.05 : 0.22); else h += (rnd() - 0.5) * 0.02;
      if (x < 80 || y < 80 || x > w.W - 80 || y > w.H - 80) break;
      if (c.clear(x, y, 6)) T.push([Math.round(x), Math.round(y), +h.toFixed(2)]);
    }
    s.trail = { k: kind, p: T };
  } else if (s.cell) { // the cable, sagging from side to side
    const T = [], dx = s.cell.x - s.x, dy = s.cell.y - s.y, d = Math.hypot(dx, dy), n = Math.ceil(d / 18), wob = 16 + rnd() * 16;
    for (let i = 2; i <= n; i++) { const t = i / n, o = Math.sin(t * 9 + s.seed) * wob * Math.sin(t * Math.PI); T.push([Math.round(s.x + dx * t - dy / d * o), Math.round(s.y + dy * t + dx / d * o)]); }
    s.trail = { k: 'cable', p: T };
  }
}
function siteKeep(w) {
  const out = [];
  for (const s of w.sites) { out.push([s.x, s.y, SITE_DEF[s.k].keep]); if (s.cell) out.push([s.cell.x, s.cell.y, 46]); }
  return out;
}
function siteSolid(w) {
  if (w === G.world && w.siteSolid) return w.siteSolid;
  const L = []; for (const s of w.sites) { for (const b of s.bits) if (b.r) L.push([b.x, b.y, b.r]); if (s.k === 'shrine') L.push([s.x, s.y, 30]); if (s.k === 'chest') L.push([s.x, s.y, 26]); }
  return w.siteSolid = L;
}

/* ---------- mission start: everything that changes during a mission ---------- */
function sitesStart(w) {
  siteIcons(); poiIcons(); siteTracks(w); if (!SITE_ART.sh) siteShadows();
  Object.assign(SI, { decoys: [], flares: [], flareT: 9, hunt: null, pullT: 0, surv: null });
  for (const s of w.sites) {
    Object.assign(s, { found: false, done: false, on: false, prog: 0, t: 0, flash: 0, wave: 0 });
    if (s.k === 'outpost') { for (const m of s.mines) { m.on = true; m.t = 0; } s.tur = null; s.kit = null; s.spent = false; }
    if (s.k === 'shrine') s.pick = null;
    if (s.k === 'armoury') { Object.assign(s.cell, { carried: false, dropped: false, cool: 0, used: false }); if (!s.home) s.home = { x: s.cell.x, y: s.cell.y }; Object.assign(s.cell, s.home); s.open = false; s.openT = 0; s.took = null; }
    if (s.k === 'hold') s.ride = siteRide(s);
    if (s.k === 'survivor') siteSurvStart(s);
    if (s.k === 'sleepers') siteSleepStart(s);
    if (s.k === 'chest') { s.openT = 0; s.shut = 0; }
  }
}
function siteFind(s, near) {
  if (s.found) return; s.found = true;
  if (near) { msg('Site found: ' + SITE_DEF[s.k].name, SITE_DEF[s.k].col); AU.play('ping'); }
}
function siteClear(s, text) { s.done = true; siteFind(s); G.poiDone = (G.poiDone || 0) + 1; msg(text, SITE_DEF[s.k].col); AU.play('sting'); }
function siteWave(s, f) { if (!G.tut) spawnGroup(s.x, s.y, (2 + lvlScale(G.level) * 0.5) * f * hiveFactor()); }
const siteOnFoot = p => !p.dead && p.dropT <= 0 && !p.mech && !p.car && !p.emp;

/* ---------- E ---------- */
function siteInteract(w, p) {
  if (!siteOnFoot(p) || p.diveT > 0 || p.ragT > 0) return false;
  for (const s of w.sites) {
    const near = r => d2(p.x, p.y, s.x, s.y) < r * r, C = SITE_DEF[s.k].col;
    if (s.k === 'outpost') {
      if (!s.done && !s.on && near(52)) { s.on = true; siteFind(s); msg('Repairing the sentry: stay close', C); AU.play('empmount', 0, s.x, s.y); siteWave(s, 0.6); return true; }
      if (s.done && !s.spent && s.tur && mxNear(s.tur, p, 44)) { // pack it up
        const i = G.turrets.indexOf(s.tur); if (i >= 0) G.turrets.splice(i, 1);
        Object.assign(s.kit, { carried: true, dropped: false, cool: 0, x: p.x, y: p.y }); s.keep = s.tur; s.tur = null;
        msg(usePrompt() + ' puts the sentry down', C); AU.play('equip'); return true;
      }
    } else if (s.k === 'shrine' && !s.pick) {
      for (const q of s.stones) if (mxNear(q, p, 40)) { siteBargain(s, q.id, p); return true; }
    } else if (s.k === 'armoury') {
      if (s.open && !s.took) for (const q of s.racks) if (s.openT >= 1 && mxNear(q, p, 32)) { siteTake(s, q); return true; }
      if (!s.open && near(96)) { msg('No power. Follow the cable to its cell', C); AU.play('err'); return true; }
    } else if (s.k === 'hold') {
      if (!s.done && !s.on && mxNear(s.bay, p, 66)) { s.on = true; siteFind(s); msg('Cutting the clamps: loud work, stay close', C); AU.play('spinup', 0, s.x, s.y); recordNoise(650, s); siteWave(s, 0.9); return true; }
    } else if (s.k === 'survivor') {
      const c = s.c; if (c.down && mxNear(c, p, 44)) { c.lift = 0.01; AU.play('stim'); return true; }
      if (!s.done && !c.down && mxNear(c, p, 60)) { siteJoin(s); return true; }
    } else if (s.k === 'chest') {
      if (!s.done && !s.on && near(58)) { s.on = true; s.t = CHEST_T; s.wave = 0; siteFind(s); msg('The chest has locked you in: hold out ' + CHEST_T + ' s', C); AU.play('alarm'); AU.play('shieldup', 0, s.x, s.y); G.shake = Math.max(G.shake, 6); return true; }
    } else if (s.k === 'relay') {
      if (!s.done && !s.on && near(52)) { s.on = true; siteFind(s); msg('Going on the air: stay close', C); AU.play('spinup', 0, s.x, s.y); siteWave(s, 0.8); return true; }
    }
  }
  return false;
}
function siteBargain(s, id, p) {
  const C = SITE_DEF.shrine.col;
  if (id === 'blood') {
    if (p.stims < 2) { msg('It wants at least 2 stims', C); AU.play('err'); return; }
    p.stims = 0; s.pick = id; burst(p.x, p.y, 16, '#ff7a6a', 110, 0.8, 3); grantBonus('nuke', 1); siteClear(s, 'The shrine keeps its word: one Tactical Nuke');
  } else {
    s.pick = id; G.intel = true; grantBonus('napalm2', 2); SI.hunt = { n: 0, t: 7, s }; siteClear(s, 'It is awake. You see all of them, and they are coming');
    AU.play('roar', 0, s.x, s.y); G.shake = Math.max(G.shake, 10);
  }
  addLight(s.x, s.y, 420, '140,255,220', 1.2, 1);
}
function siteTake(s, q) {
  s.took = q.id; const p = G.player, pod = { kind: 'weapon', weap: makeWeapon(q.id), x: q.x, y: q.y, fall: 0, landed: true, used: false, life: 0 };
  G.pods.push(pod); pickUpWeapon(pod, G.pods.length - 1); p.weapons[1].mags = p.weapons[1].def.maxMags;
  siteClear(s, 'Armoury: ' + p.weapons[1].def.name + ', fully loaded');
}

/* ---------- per frame ---------- */
/* stay-close work: fills s.prog while the soldier is within R; true on the frame it is finished */
function siteWork(s, dt, R, T, alive) {
  if (!s.on || s.done || !alive || d2(G.player.x, G.player.y, s.x, s.y) > R * R) return false;
  const b = s.prog; s.prog = Math.min(1, b + dt / T); if (((b * 8) | 0) !== ((s.prog * 8) | 0)) AU.play('upload', 0, s.x, s.y);
  if (s.prog >= 1) { s.on = false; return true; }
  return false;
}
function updateSites(w, dt, alive) {
  const p = G.player, C = k => SITE_DEF[k].col;
  for (const s of w.sites) {
    const dd = d2(p.x, p.y, s.x, s.y); if (s.flash > 0) s.flash -= dt;
    if (!s.found && (G.poiScan || (alive && dd < SITE_SEE * SITE_SEE * (s25OnHigh() ? 1.5 : 1)))) siteFind(s, !G.poiScan);
    if (s.k === 'outpost') siteOutpost(s, dt, alive, p, dd);
    else if (s.k === 'armoury') siteArmoury(s, dt, alive, p);
    else if (s.k === 'hold') { if (siteWork(s, dt, 130, SITE_CUT_T, alive)) siteFree(s); else if (s.on && Math.random() < dt * 20) { const q = siteRel(s, 30 + rand(-14, 14), rand(-24, 24)); sparkHit(q.x, q.y, rand(-60, 60), rand(-60, 60), 3, 'a'); } }
    else if (s.k === 'survivor') siteSurvivor(w, s, dt, alive, p);
    else if (s.k === 'sleepers') siteSleepers(s, dt, alive, p, dd);
    else if (s.k === 'chest') siteChest(s, dt, alive, p, dd);
    else if (s.k === 'relay' && siteWork(s, dt, 140, SITE_AIR_T, alive)) { siteClear(s, 'On the air: two Song Decoys. Throw one where you want them'); grantBonus('lure', 2); }
  }
  siteHunt(dt, alive, p); siteDecoys(dt); siteFlares(w, dt, alive, p);
}
function siteOutpost(s, dt, alive, p, dd) {
  if (siteWork(s, dt, 105, SITE_FIX_T, alive)) {
    const D = TURRET_DEF[s.v];
    s.kit = { carried: false, dropped: false, cool: 0, x: s.x, y: s.y, mxName: 'Sentry', sheet: 'tur-' + s.v };
    s.keep = { type: s.v, x: s.x, y: s.y, ang: s.ang, ammo: Math.round(D.ammo * 1.6), maxAmmo: Math.round(D.ammo * 1.6), life: 1500, maxLife: 1500, fireT: 0.6, target: null, retarget: 0, losT: 0, ringT: 3, warned: false };
    siteClear(s, 'Sentry repaired. ' + usePrompt() + ' beside it to carry it along');
  }
  if (s.done && !s.spent) { // where the kit is not in his hands, the sentry stands
    if (s.tur && !G.turrets.includes(s.tur)) { s.spent = true; s.tur = null; }
    else if (s.kit.carried) { s.kit.x = p.x; s.kit.y = p.y; }
    else if (!s.tur && s.keep) { s.tur = s.keep; Object.assign(s.tur, { x: s.kit.x, y: s.kit.y, ringT: 3, fireT: 0.7, target: null, ang: s.kit.dropped ? p.ang : s.ang }); G.turrets.push(s.tur); s.keep = null; if (s.kit.dropped) AU.play('empmount', 0, s.tur.x, s.tur.y); }
  }
  if (dd > 1500 * 1500) return;
  for (const m of s.mines) {
    if (!m.on) continue;
    if (m.t > 0) { if ((m.t -= dt) <= 0) siteMineGo(m); continue; }
    const rr = p.car || p.mech ? 34 : 20;
    if (alive && !(p.jumpT > 0) && d2(p.x, p.y, m.x, m.y) < rr * rr) { m.t = 0.55; AU.play('minetrip', 0, m.x, m.y); if (!s.told) { s.told = true; msg('Mine! Get clear', '#ff5a48'); } }
  }
  s.scan = (s.scan || 0) - dt; if (s.scan > 0) return; s.scan = 0.2; // hunting enemies set them off too
  for (const m of s.mines) if (m.on && !(m.t > 0)) { queryAliens(m.x, m.y, 40); for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp > 0 && a.aggro && !a.d.fly && !a.under && !(a.emerge > 0) && d2(a.x, a.y, m.x, m.y) < (a.r + 12) ** 2) { m.t = 0.12; break; } } }
}
function siteMineGo(m) { if (!m.on) return; m.on = false; G.blastSrc = 'an old mine'; fx2Kind('a'); explode(m.x, m.y, SITE_MINE_R, SITE_MINE_DMG, true); G.blastSrc = null; }
function siteArmoury(s, dt, alive, p) {
  const c = s.cell; if (s.open) { s.openT = Math.min(1, s.openT + dt / 1.4); return; }
  if (c.cool) c.cool = Math.max(0, c.cool - dt);
  if (c.carried) {
    c.x = p.x; c.y = p.y; const d = siteRel(s, 56, 0);
    if (alive && mxNear(d, p, 62)) {
      c.carried = false; c.used = true; s.open = true; siteFind(s); msg('Power on. Take one weapon, the rest lock', SITE_DEF.armoury.col); AU.play('doors', 0, s.x, s.y); addLight(d.x, d.y, 260, '140,200,255', 1, 1);
      if (V25.on) for (const g of s.guns) pl25Ok('gun-' + g); // on their way before he picks one
    }
  } else if (alive && siteOnFoot(p) && !carrying() && p.diveT <= 0 && p.ragT <= 0 && !c.cool && mxNear(c, p, 28)) {
    c.carried = true; siteFind(s); msg('Power cell: follow the cable to the armoury (' + usePrompt() + ' drops it)', SITE_DEF.armoury.col); AU.play('pickup');
    if (!s.wave) { s.wave = 1; siteWave(s, 0.7); }
  }
}
/* the clamped vehicle, drawn by its own art while it is not in play yet */
function siteRide(s) {
  const L = s.v === 'walker' ? 'walkers' : 'rovers', c = s.v === 'walker' ? spawnWalker(s.bay.x, s.bay.y) : spawnRover(s.bay.x, s.bay.y); G[L].pop(); c.deploy = 0;
  if (s.v === 'walker') { c.legA = c.torsoA = s.ang; c.hp = WALKER.hp * 0.6; c.ammo = 110; c.rockets = 4; } else { c.a = c.gunA = s.ang; c.hp = ROVER.hp * 0.65; }
  return c;
}
function siteFree(s) {
  G[s.v === 'walker' ? 'walkers' : 'rovers'].push(s.ride);
  AU.play('clank', 0, s.x, s.y); AU.play(s.v === 'walker' ? 'mechboot' : 'roverstart', 0, s.x, s.y); G.shake = Math.max(G.shake, 5); recordNoise(800, s);
  siteClear(s, s.v === 'walker' ? 'Walker free: thin armour, one salvo of rockets' : 'Rover free: get in and go'); s.ride = null;
}
function siteChest(s, dt, alive, p, dd) {
  if (s.done) { s.openT = Math.min(1, s.openT + dt * 1.5); s.shut = Math.max(0, s.shut - dt * 1.5); return; }
  if (!s.on) { s.shut = Math.max(0, s.shut - dt * 2); return; }
  if (!alive) { s.on = false; msg('The chest locked itself again', SITE_DEF.chest.col); return; } // he can come back and try once more
  s.shut = Math.min(1, s.shut + dt * 2.5); s.t -= dt;
  if (dd > (CHEST_R - 16) ** 2) { const d = Math.sqrt(dd) || 1, k = (CHEST_R - 16) / d; // the wall
    p.x = s.x + (p.x - s.x) * k; p.y = s.y + (p.y - s.y) * k; for (const v of [p.car, p.mech]) if (v) { v.x = p.x; v.y = p.y; v.vx = v.vy = 0; }
    if (!(s.hum > G.t)) { s.hum = G.t + 0.5; AU.play('shieldhit', 0, p.x, p.y); } }
  const L = lvlScale(G.level);
  if (s.wave === 0 && s.t < CHEST_T - 1.5 || s.wave === 1 && s.t < CHEST_T - 11.5) { s.wave++; const a = Math.atan2(s.y - p.y, s.x - p.x) + rand(-0.5, 0.5); startBreach(s.x + Math.cos(a) * 125, s.y + Math.sin(a) * 125, Math.round((s.wave === 1 ? 5 : 6) + L * 0.6)); }
  if (s.t <= 0) {
    s.on = false; G.lives++; for (const id in G.cd) if (id !== 'extract') G.cd[id] = 0; falconReset();
    const q = siteRel(s, 50, 0); for (let i = 0; i < 4; i++) G.world.samples.push(Object.assign(missionSpot(G.world, q.x + (i - 1.5) * 22, q.y + (i % 2) * 14, 8), { rare: i > 1, taken: false }));
    AU.play('podopen', 0, s.x, s.y); burst(s.x, s.y, 22, '#ffd25a', 170, 0.9, 3); siteClear(s, 'Pay chest open: +1 reinforcement, every call-in ready');
  }
}

/* ---------- the hunt a woken shrine sends ---------- */
function siteHunt(dt, alive, p) {
  const H = SI.hunt; if (!H || !alive || G.tut) return;
  if ((H.t -= dt) > 0) return;
  H.n++; H.t = 26; const n = 3 + lvlScale(G.level) * 0.6, got = spawnGroup(p.x, p.y, n);
  if (got < 2) { const a = Math.random() * TAU, q = missionSpot(G.world, p.x + Math.cos(a) * 460, p.y + Math.sin(a) * 460, 40); startBreach(q.x, q.y, Math.round(n * G.diff.group)); }
  msg('Hunting party ' + H.n + '/3 is after you', '#ff8a6a'); AU.play('growl');
  if (H.n >= 3) SI.hunt = null;
}

/* ---------- Song Decoy ---------- */
function siteDecoy(b) {
  const T = { x: b.x, y: b.y, r: 16, hp: LURE_HP, max: LURE_HP, dead: false, t: LURE_T, ph: 0, hurt(dmg) { this.hp -= dmg; this.flash = 0.1; if (this.hp <= 0 && !this.dead) siteBurst(this); } };
  SI.decoys.push(T); MX.siege.push(T); SI.pullT = 0; AU.play('siren', 0, b.x, b.y); msg('Decoy singing: they are turning', SITE_SONG.tint); return true;
}
function siteBurst(T) {
  T.dead = true; const i = MX.siege.indexOf(T); if (i >= 0) MX.siege.splice(i, 1);
  G.blastSrc = 'your song decoy'; fx2Kind('b'); explode(T.x, T.y, 150, 420, true); G.blastSrc = null;
}
function siteDecoys(dt) {
  if (!SI.decoys.length) return;
  for (const T of SI.decoys) { if (T.dead) continue; if (T.flash > 0) T.flash -= dt; T.t -= dt; T.ph += dt; if (((T.ph - dt) / 1.5 | 0) !== (T.ph / 1.5 | 0)) AU.play('tone', 0, T.x, T.y); if (T.t <= 0) siteBurst(T); }
  SI.decoys = SI.decoys.filter(T => !T.dead);
  SI.pullT -= dt; if (SI.pullT > 0) return; SI.pullT = 0.3;
  const p = G.player;
  for (const T of SI.decoys) {
    let n = 0; const go = [];
    for (const a of G.aliens) { if (a.hp <= 0 || a.asleep || a.emerge > 0 || a.air) continue; if (a.siege === T) { n++; if (d2(a.x, a.y, p.x, p.y) > 170 * 170) { a.aggro = a.spotted = false; a.inspectT = 0; } continue; }
      if (go.length + n < 30 && !a.siege && !(a.calling > 0) && !a.prey && d2(a.x, a.y, T.x, T.y) < LURE_PULL * LURE_PULL && d2(a.x, a.y, p.x, p.y) > 110 * 110) go.push(a); }
    for (const a of go) if (!a.d.fly && !a.d.under) { a.aggro = a.spotted = false; a.inspectT = a.sus = 0; }
    siegeSend(T, go);
  }
}

/* ---------- sleepers ---------- */
function siteSleepStart(s) {
  s.noise = 0; s.woke = false; s.units = []; s.hushT = 0; for (const q of s.loot) q.taken = false;
  if (G.tut || G.arcade) return;
  const n = Math.min(s.spots.length, Math.round((5 + lvlScale(G.level) * 0.35) * G.diff.group));
  for (let i = 0; i < n; i++) {
    const q = s.spots[i], a = spawnAlien(i === 1 ? 'brute' : i % 3 === 2 ? 'hunter' : 'skitter', q.x, q.y, false, true); if (!a) break;
    Object.assign(a, { emerge: 0, asleep: s, lure: true, stalk: false, ang: Math.atan2(q.y - s.y, q.x - s.x) + rand(-0.6, 0.6), slHp: a.hp }); s.units.push(a);
  }
  G.pods.push({ kind: 'pack', pack: makePack(s.v || 'jump'), x: s.x, y: s.y, fall: 0, landed: true, used: false, life: 0 });
}
function siteAsleep(a, noise) { a.vx = a.vy = 0; if (noise > 0 && d2(a.x, a.y, G.noiseX, G.noiseY) < noise * noise) a.asleep.noise = 1; } // from updateAliens: a shot heard wakes the lot, a suppressed one has to be close
function siteWake(s) {
  if (s.woke) return; s.woke = true; s.noise = 1; let n = 0;
  for (const a of s.units) if (a.hp > 0) { n++; Object.assign(a, { asleep: null, lure: null, aggro: true, spotted: true, alertT: 0.8, lastX: G.player.x, lastY: G.player.y }); }
  if (n) { msg('They are awake!', '#ff5a48'); AU.play(G.faction === MACH_ID ? 'alarm' : 'roar', 0, s.x, s.y); G.shake = Math.max(G.shake, 6); }
}
function siteSleepers(s, dt, alive, p, dd) {
  if (!s.woke && s.noise >= 1) siteWake(s);
  if (!s.woke) {
    let live = 0; for (const a of s.units) { if (a.hp <= 0) continue; live++; if (a.hp < a.slHp - 0.01 || a.aggro) { siteWake(s); break; } }
    if (!live) s.woke = true;
    else if (alive && !s.woke) {
      let add = -0.06; const v = Math.hypot(p.vx, p.vy);
      if (dd < 420 * 420 && (p.car || p.mech)) add = 2;
      else if (dd < 300 * 300 && p.sprint) add = 0.7;
      else if (dd < (SLEEP_R + 30) ** 2 && v > 40 && !sneakOn(p) && !(p.proneT > 0)) add = 0.16;
      if (dd < (SLEEP_R + 30) ** 2) for (const a of s.units) if (a.hp > 0 && d2(a.x, a.y, p.x, p.y) < (a.r + p.r + 3) ** 2) { add = Math.max(add, 0.6); break; } // he walked into one
      s.noise = clamp(s.noise + add * dt, 0, 1);
      if (s.noise > 0.55 && !(s.hushT > G.t)) { s.hushT = G.t + 2.5; AU.play(G.faction === MACH_ID ? 'servo' : 'chitter', 6, s.x, s.y); }
      if (s.noise >= 1) siteWake(s);
      if (dd < 300 * 300 && !s.told) { s.told = true; msg('They are asleep. Hold Alt to sneak', SITE_DEF.sleepers.col); }
    }
  }
  if (!s.done && s.loot.every(q => q.taken)) siteClear(s, s.woke ? 'Quiet ground cleared' : 'Out without a sound');
}

/* ---------- the survivor ---------- */
function siteSurvStart(s) {
  const q = siteRel(s, 6, 0);
  s.c = { x: q.x, y: q.y, vx: 0, vy: 0, r: 11, ang: s.ang, side: 1, d: { hvy: false }, hp: SURV_HP, max: SURV_HP, st: 'run', anim: 0, scare: 0, calm: 0, flash: 0, deadT: 10, suit: COL_SUIT[1], hood: false, with: false, down: false, lift: 0, fireT: 0, burst: 0, tgt: null, lookT: 0, farT: 0, ammoT: 25, mz: 0, r25: 0 };
  const T = s.T = { get x() { return s.c.x; }, get y() { return s.c.y; }, r: 13, get hp() { return s.c.hp; }, max: SURV_HP, get dead() { return s.c.down || s.c.ride || s.c.home; }, hurt(dmg) { siteSurvHurt(s, dmg); } };
  MX.siege.push(T); s.foes = []; s.fight = false; SI.surv = s;
  if (G.tut || G.arcade) return;
  for (let i = 0, n = G.level < 3 ? 3 : 4; i < n; i++) { const a = s.ang + (i - (n - 1) / 2) * 0.7, x = s.x + Math.cos(a) * 230, y = s.y + Math.sin(a) * 230, e = spawnAlien('skitter', x, y, false, true); if (e) { e.emerge = 0; pushOut(e, e.r); s.foes.push(e); } }
}
function siteSurvHurt(s, dmg) {
  const c = s.c; if (c.down || c.ride || c.home) return;
  c.hp -= dmg * 0.8; c.flash = 0.15; c.calmT = 5; if (!c.with) c.hp = Math.max(c.hp, 45); // nobody dies before you get there
  if (c.hp <= 0) { c.hp = 0; c.down = true; c.lift = 0; c.vx = c.vy = 0; c.st = 'dead'; msg(s.who + ' is down: get there and help', '#ff8a6a'); AU.play('yelp', 0, c.x, c.y); }
}
function siteJoin(s) {
  s.c.with = true; for (const q of G.world.pois || []) poiFind(q); for (const q of G.world.sites) siteFind(q); for (const q of G.world.outposts || []) outFind(q, false);
  AU.play('rescue'); siteClear(s, s.who + ' joins you: every site and enemy base is on your map'); storyLine(s.who + ': "Three days alone. Get me to that pad and I will carry your spare magazines."');
}
function siteSurvivor(w, s, dt, alive, p) {
  const c = s.c; if (c.home) return; if (c.flash > 0) c.flash -= dt; if (c.mz > 0) c.mz -= dt;
  if (!c.with && !s.fight && alive && d2(p.x, p.y, s.x, s.y) < 760 * 760) { s.fight = true; siegeSend(s.T, s.foes); } // the last stand starts when you can hear it
  if (c.down) { // picked up by standing next to them for a moment after E
    c.st = 'dead'; c.deadT = 10;
    if (c.lift > 0) { if (!alive || !mxNear(c, p, 60)) c.lift = 0; else if ((c.lift += dt / 2) >= 1) { c.down = false; c.lift = 0; c.st = 'run'; c.hp = SURV_HP * 0.6; AU.play('rescue'); msg(s.who + ' is back up', SITE_DEF.survivor.col); } }
    return;
  }
  if (c.ride) { if (alive && (p.car || p.mech)) { c.x = p.x; c.y = p.y; c.vx = c.vy = 0; } else { c.ride = false; const q = missionSpot(w, p.x - Math.cos(p.ang) * 44, p.y - Math.sin(p.ang) * 44, 12); c.x = q.x; c.y = q.y; } return; }
  if (c.calmT > 0) c.calmT -= dt; else c.hp = Math.min(SURV_HP, c.hp + dt * 5);
  const pd = Math.hypot(p.x - c.x, p.y - c.y); let gx = c.x, gy = c.y, spd = 0;
  if (c.with && alive) {
    if ((p.car || p.mech) && pd < 70) { c.ride = true; return; }
    const hx = p.x - Math.cos(p.ang) * 62 - Math.sin(p.ang) * 26, hy = p.y - Math.sin(p.ang) * 62 + Math.cos(p.ang) * 26, hd = Math.hypot(hx - c.x, hy - c.y);
    if (hd > (c.go ? 16 : 46)) { c.go = true; gx = hx; gy = hy; spd = pd > 260 ? 275 : p.sprint ? 262 : Math.min(200, 70 + hd * 1.6); } else c.go = false;
    c.farT = pd > 620 ? c.farT + dt : 0;
    if (c.farT > 5 && !inView(c.x, c.y, 40)) { const a = Math.atan2(c.y - p.y, c.x - p.x), q = missionSpot(w, p.x + Math.cos(a) * 560, p.y + Math.sin(a) * 560, 14); c.x = q.x; c.y = q.y; c.nav = null; c.farT = 0; } // lost behind a ridge: catches up out of sight
    c.ammoT -= dt; const g = p.weapons[0]; // a magazine when you run low
    if (c.ammoT <= 0 && pd < 120 && g && g.mags <= 1 && g.def.maxMags) { c.ammoT = 50; g.mags = Math.min(g.def.maxMags, g.mags + 2); msg(s.who + ' hands you two magazines', SITE_DEF.survivor.col); AU.play('pickup'); }
    if (G.shuttle && G.shuttle.state === 'wait' && pd < 200) { c.home = true; G.carried.c += 3; G.carried.r += 1; msg(s.who + ' is aboard: +3 samples, 1 rare', SITE_DEF.survivor.col); AU.play('rescue'); return; }
  }
  // the way there: straight, or round what stands between
  let mx = 0, my = 0; const L = Math.hypot(gx - c.x, gy - c.y);
  if (spd && L > 6) { c.aggro = false; const q = navWaypoint(c, gx, gy, dt, spd), tx = q && q.x != null ? q.x : gx, ty = q && q.y != null ? q.y : gy, l = Math.hypot(tx - c.x, ty - c.y) || 1; mx = (tx - c.x) / l * spd; my = (ty - c.y) / l * spd; }
  if (alive && c.with && pd < 320 && !p.mech) { const ax = Math.cos(p.ang), ay = Math.sin(p.ang), rx = c.x - p.x, ry = c.y - p.y, al = rx * ax + ry * ay, pe = ry * ax - rx * ay; if (al > 0 && al < 300 && Math.abs(pe) < 26) { const k = pe >= 0 ? 170 : -170; mx = mx * 0.3 - ay * k; my = my * 0.3 + ax * k; } } // never in your line of fire
  const k = 1 - Math.exp(-dt * 9); c.vx = lerp(c.vx, mx, k); c.vy = lerp(c.vy, my, k); c.x += c.vx * dt; c.y += c.vy * dt; if (c.with || Math.abs(c.vx) + Math.abs(c.vy) > 4) pushOut(c, c.r);
  for (const q of siteSolid(w)) { const dx = c.x - q[0], dy = c.y - q[1], d = Math.hypot(dx, dy) || 1, r = q[2] + c.r; if (d < r) { c.x = q[0] + dx / d * r; c.y = q[1] + dy / d * r; } }
  const sp = Math.hypot(c.vx, c.vy); c.anim += dt * sp * 0.09;
  // shooting: only at what is already hunting, and never while you sneak
  c.lookT -= dt; if (c.lookT <= 0) {
    c.lookT = 0.25; c.tgt = null; let bd = 390 * 390; const bites = []; queryAliens(c.x, c.y, 390);
    for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp <= 0 || a.emerge > 0 || a.under || !(a.aggro || a.siege) || armorFrom(a, c.x, c.y) > 2) continue; const d = d2(a.x, a.y, c.x, c.y); if (d < bd && lineOfSight(c.x, c.y, a.x, a.y)) { bd = d; c.tgt = a; } }
    siegePull(s.T, 230, c.with ? 1 : 4);
  }
  const t = c.tgt; if (t && t.hp > 0 && !(sneakOn(p) && !t.aggro)) {
    c.ang += clamp(angDiff(c.ang, Math.atan2(t.y - c.y, t.x - c.x)), -9 * dt, 9 * dt); c.fireT -= dt;
    if (c.fireT <= 0) {
      c.burst = (c.burst + 1) % 5; c.fireT = c.burst ? 0.11 : 0.75; const a = c.ang + rand(-0.045, 0.045), ax = Math.cos(a), ay = Math.sin(a);
      const rx = p.x - c.x, ry = p.y - c.y, al = rx * ax + ry * ay; // not through you
      if (!(alive && al > 0 && Math.abs(ry * ax - rx * ay) < 20 && al * al < d2(t.x, t.y, c.x, c.y))) { const b = fireBullet(c.x + ax * 18, c.y + ay * 18, a, 950, 19, 2, 0.45, null, '#ffe08a'); if (b) b.pen = 2; c.mz = 0.05; addLight(c.x + ax * 20, c.y + ay * 20, 110, '255,210,140', 0.06, 0.8); AU.play('smg', 0, c.x, c.y); }
    }
  } else if (sp > 15) c.ang += clamp(angDiff(c.ang, Math.atan2(c.vy, c.vx)), -8 * dt, 8 * dt);
}

/* ---------- flares over the living, seen from far off ---------- */
function siteFlares(w, dt, alive, p) {
  for (let i = SI.flares.length - 1; i >= 0; i--) if ((SI.flares[i].t += dt) > 5) SI.flares.splice(i, 1);
  SI.flareT -= dt; if (SI.flareT > 0 || !alive) return; SI.flareT = 24;
  let best = null, bd = 2100 * 2100; for (const s of w.sites) if (s.k === 'survivor' && !s.done) { const d = d2(p.x, p.y, s.x, s.y); if (d < bd && d > 420 * 420) { bd = d; best = s; } }
  if (best) { SI.flares.push({ x: best.x, y: best.y, t: 0 }); AU.play('flare', 0, p.x + (best.x - p.x) * 0.3, p.y + (best.y - p.y) * 0.3); if (!best.lit) { best.lit = true; msg('A flare on the horizon: somebody is alive', SITE_DEF.survivor.col); } }
}

/* ---------- rounds and blasts ---------- */
function siteBullet(w, b) {
  for (const s of w.sites) {
    if (s.k === 'outpost') { if (d2(b.x, b.y, s.x, s.y) < 210 * 210) for (const m of s.mines) if (m.on && b.from === 0 && !b.flame && d2(b.x, b.y, m.x, m.y) < 11 * 11) { m.t = 0.01; return true; } }
  }
  for (const q of siteSolid(w)) if (d2(b.x, b.y, q[0], q[1]) < (q[2] - 5) ** 2) { if (!b.blast && !b.flame) sparkHit(b.x, b.y, b.vx, b.vy, 3, 'a'); return true; }
  return false;
}
function siteFoeBullet(w, b) { for (const q of siteSolid(w)) if (d2(b.x, b.y, q[0], q[1]) < (q[2] - 5) ** 2) { sparkHit(b.x, b.y, b.vx, b.vy, 2, 'a'); return true; } return false; }
function siteBlast(w, x, y, r) {
  for (const s of w.sites) {
    if (s.k === 'outpost') { for (const m of s.mines) if (m.on && !(m.t > 0) && d2(x, y, m.x, m.y) < (r + 6) ** 2) m.t = 0.08 + Math.random() * 0.2; }
    else if (s.k === 'sleepers' && !s.woke && s.units.length && d2(x, y, s.x, s.y) < (r + 380) ** 2) s.noise = 1;
  }
}

/* ---------- HUD, maps ---------- */
function siteCards(w, card) {
  let h = ''; const p = G.player, near = (s, r) => d2(p.x, p.y, s.x, s.y) < r * r;
  for (const s of w.sites) {
    const T = SITE_DEF[s.k].name.toUpperCase();
    if (s.kit && s.kit.carried) h += card('o poi act', T, '', 'Put the sentry down where you need it');
    if (s.cell && s.cell.carried) h += card('b poi act', T, '', 'Carry the cell to the door');
    if (s.on && !s.done) {
      if (s.k === 'chest') h += card('y poi act', T, Math.ceil(s.t) + ' s', 'Hold out', 1 - s.t / CHEST_T);
      else h += card('y poi act', T, Math.floor(s.prog * 100) + '%', near(s, 105) ? 'Stay close' : 'Get back to it', s.prog);
    }
    if (s.k === 'sleepers' && !s.woke && s.units.length && near(s, 330)) h += card((s.noise > 0.55 ? 'r' : 'y') + ' poi act', 'NOISE', s.noise > 0.55 ? 'STIRRING' : 'ASLEEP', '', s.noise);
    if (s.k === 'survivor' && s.c.with && !s.c.home) h += card((s.c.down ? 'r act' : 'g') + ' poi', s.who.toUpperCase(), s.c.down ? 'DOWN' : Math.round(s.c.hp / SURV_HP * 100) + '%', s.c.down ? 'Help them up' : '');
  }
  if (SI.hunt) h += card('r poi act', 'HUNTED', SI.hunt.n + '/3', 'Next party in ' + Math.max(0, Math.ceil(SI.hunt.t)) + ' s');
  return h;
}
function sitePoints(w, out) { // edge markers only for what the soldier has taken on
  for (const s of w.sites) {
    if (s.cell && !s.cell.carried && !s.cell.used && (s.found || s.cell.dropped) && !s.open) out.push([s.cell.x, s.cell.y, SITE_DEF.armoury.col, 'POWER CELL', 1, 'cell']);
    if (s.cell && s.cell.carried) out.push([s.x, s.y, SITE_DEF.armoury.col, 'ARMOURY', 2, 'site']);
    if (s.k === 'survivor' && s.c.down) out.push([s.c.x, s.c.y, '#ff8a6a', s.who.toUpperCase(), 2, 'site']);
  }
}
function siteBrief(w, objRow) { return w.sites.length ? objRow('g opt', 'site_survivor', 'Signs of life', 'Smoke, tracks and flares lead to ' + w.sites.length + ' unknown sites. Each has something for this mission.', 'Optional') : ''; }
/* glyphs, as outlines in a box from -1 to 1 */
const SITE_GLYPH = {
  outpost: [[-1, 0.9, -0.5, 0.1, 0.5, 0.1, 1, 0.9], [-0.5, 0, -0.5, -0.6, 0.2, -0.6, 0.2, -0.45, 1.1, -0.45, 1.1, -0.15, 0.2, -0.15, 0.2, 0]],
  shrine: [[-0.35, 0.9, -0.45, -0.5, 0, -1, 0.45, -0.5, 0.35, 0.9], [-1, 0.9, -0.95, 0.2, -0.6, 0.2, -0.55, 0.9], [0.55, 0.9, 0.6, 0.2, 0.95, 0.2, 1, 0.9]],
  armoury: [[-1, -0.35, 1, -0.35, 1, 0, 0.1, 0, -0.1, 0.8, -0.5, 0.8, -0.35, 0, -1, 0.3], [-0.2, -0.75, 0.4, -0.75, 0.4, -0.45, -0.2, -0.45]],
  hold: [[-1, 0.4, -1, -0.6, 0.3, -0.6, 0.3, -0.2, 0.8, -0.1, 1, 0.4], [-0.8, 0.5, -0.3, 0.5, -0.3, 0.9, -0.8, 0.9], [0.3, 0.5, 0.8, 0.5, 0.8, 0.9, 0.3, 0.9]],
  survivor: [[-0.35, -0.95, 0.35, -0.95, 0.45, -0.45, 0, -0.1, -0.45, -0.45], [-0.85, 0.95, -0.7, 0.15, 0, 0, 0.7, 0.15, 0.85, 0.95]],
  sleepers: [[-0.9, -0.9, 0.3, -0.9, 0.3, -0.65, -0.45, 0.1, 0.3, 0.1, 0.3, 0.4, -0.9, 0.4, -0.9, 0.15, -0.2, -0.6, -0.9, -0.6], [0.35, 0.2, 1, 0.2, 1, 0.38, 0.65, 0.75, 1, 0.75, 1, 0.95, 0.35, 0.95, 0.35, 0.78, 0.7, 0.4, 0.35, 0.4]],
  chest: [[-1, -0.1, -0.8, -0.7, 0.8, -0.7, 1, -0.1], [-1, 0.05, -0.2, 0.05, -0.2, 0.35, 0.2, 0.35, 0.2, 0.05, 1, 0.05, 1, 0.8, -1, 0.8]],
  relay: [[-0.12, -0.2, 0.12, -0.2, 0.4, 1, -0.4, 1], [-0.45, -0.75, -0.2, -0.6, -0.2, -0.2, -0.45, -0.05, -0.75, -0.4], [0.45, -0.75, 0.2, -0.6, 0.2, -0.2, 0.45, -0.05, 0.75, -0.4]]
};
function siteGlyph(c, k, x, y, s) { for (const P of SITE_GLYPH[k]) { c.beginPath(); for (let i = 0; i < P.length; i += 2) c.lineTo(x + P[i] * s, y + P[i + 1] * s); c.closePath(); c.fill(); } }
function siteIcons() {
  if (typeof OBJ_ICON !== 'undefined' && !OBJ_ICON.site_relay) for (const k of SITE_KINDS) OBJ_ICON['site_' + k] = SITE_GLYPH[k].map((P, i) => { let d = ''; for (let j = 0; j < P.length; j += 2) d += (j ? 'L' : 'M') + (24 + P[j] * 20).toFixed(1) + ' ' + (24 + P[j + 1] * 20).toFixed(1); return '<path' + (i ? ' class="h"' : '') + ' d="' + d + 'z"/>'; }).join('');
  if (typeof ICON !== 'undefined' && !ICON.lure) ICON.lure = '<path d="M17 30h14l5 14H12z"/><path class="h" d="M20 14h8v14h-8z"/><path d="M14 6l4 4a12 12 0 0 0 0 16l-4 4a18 18 0 0 1 0-24zM34 6l-4 4a12 12 0 0 1 0 16l4 4a18 18 0 0 0 0-24z"/>';
}
function siteIconKey(t) { // HUD card title -> glyph
  if (/HUNTED/.test(t)) return 'site_shrine'; if (/NOISE/.test(t)) return 'site_sleepers'; const s = SI.surv; if (s && t === s.who.toUpperCase()) return 'site_survivor';
  for (const k of SITE_KINDS) if (t === SITE_DEF[k].name.toUpperCase()) return 'site_' + k; return null;
}
function siteMini(w, c, k) {
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 9px "Barlow Condensed", sans-serif';
  for (const s of w.sites) {
    const live = s.k === 'survivor' && s.c.with && !s.c.home, x = (live ? s.c.x : s.x) * k, y = (live ? s.c.y : s.y) * k;
    if (!s.found) { c.fillStyle = 'rgba(230,236,242,.45)'; c.fillText('?', x, y + 0.5); continue; }
    if (live) { c.fillStyle = s.c.down ? '#ff6a4a' : '#9dff9a'; c.beginPath(); c.arc(x, y, 2.4, 0, TAU); c.fill(); continue; }
    c.globalAlpha = s.done ? 0.4 : 1; c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.arc(x, y, 4.8, 0, TAU); c.fill(); c.fillStyle = s.done ? '#9aa2aa' : SITE_DEF[s.k].col; siteGlyph(c, s.k, x, y, 3); c.globalAlpha = 1;
  }
  for (const T of SI.decoys) { c.strokeStyle = SITE_SONG.tint; c.lineWidth = 1; c.beginPath(); c.arc(T.x * k, T.y * k, 3 + (T.ph * 4) % 6, 0, TAU); c.stroke(); }
}
function siteTactical(w, c, ox, oy, k, label) {
  for (const s of w.sites) {
    const live = s.k === 'survivor' && s.c.with && !s.c.home, x = ox + (live ? s.c.x : s.x) * k, y = oy + (live ? s.c.y : s.y) * k, D = SITE_DEF[s.k];
    if (!s.found) { c.textAlign = 'center'; c.font = '800 16px "Barlow Condensed", sans-serif'; c.fillStyle = 'rgba(230,236,242,.5)'; c.fillText('?', x, y + 5); continue; }
    c.globalAlpha = s.done && !live ? 0.5 : 1; c.fillStyle = 'rgba(0,0,0,.6)'; c.beginPath(); c.arc(x, y, 9, 0, TAU); c.fill();
    c.fillStyle = s.done && !live ? '#9aa2aa' : D.col; siteGlyph(c, s.k, x, y, 5.5); c.font = '700 13px "Barlow Condensed", sans-serif';
    label(live ? s.who.toUpperCase() : D.name.toUpperCase() + (s.done ? ' ✓' : ''), x, y - 13, s.done && !live ? '#9aa2aa' : D.col); c.globalAlpha = 1;
  }
}

mxAdd({
  id: 'sites', kind: 'poi', on: w => !!(w.sites && w.sites.length),
  gen: genSites, keep: siteKeep, solid: siteSolid, start: sitesStart, update: updateSites, interact: siteInteract,
  carried(w) { for (const s of w.sites) { if (s.cell && s.cell.carried) return s.cell; if (s.kit && s.kit.carried) return s.kit; } return null; },
  callin(w, b) { return b.c.kind === 'lure' && siteDecoy(b); },
  bullet: siteBullet, foeBullet: siteFoeBullet, blast: siteBlast,
  cards: siteCards, points: sitePoints, brief: siteBrief, mini: siteMini, tactical: siteTactical,
  draw: (w, vis) => drawSites(w, vis), air: (w, vis) => drawSitesAir(w, vis), marks: w => drawSitesMarks(w), lights: (w, L, E) => siteLights(w, L, E), sheets: (w, L) => siteSheets(w, L)
});
