/* ===================== mission: setup, objectives, waves, exfil ===================== */
function startMission(level) {
  G.level = level;
  G.world = genWorld(level);
  const w = G.world; G.faction = w.faction || 'bugs';
  G.aliens.length = 0; G.beacons.length = 0; G.pods.length = 0; G.turrets.length = 0; G.strikes.length = 0; G.zones = [];
  G.booms.length = 0; G.nades.length = 0; G.jets.length = 0; G.breaches.length = 0;
  G.smokes.length = 0; // smoke grenade clouds
  G.lobs.length = 0; G.puddles.length = 0; G.patrols.length = 0; G.breachEv.length = 0; G.sampleDrops.length = 0;
  G.noise = 0; G.blastSrc = null; G.boomSnd = null; G.flash = 0; if (G.hitMark) G.hitMark.t = 0; for (const h of HITDIR) h.t = 0; G.orderDone = null; // nothing from the last mission may leak into this one
  G.carried = { c: 0, r: 0 }; G.optDone = false; G.kick.x = G.kick.y = 0; G.bloom = 0;
  falconReset(); walkerReset(); roverReset();
  falconReset(); walkerReset(); empReset();
  G.fires.length = 0; G.gas.length = 0; G.arcs.length = 0; G.beams.length = 0; G.lasers.length = 0; G.mines.length = 0; G.shields.length = 0;
  if (!SAVE.loadout) SAVE.loadout = DEFAULT_LOADOUT.slice();
  G.bonus = {};
  for (const t of w.terminals) { t.code = ''; const n = 4 + ((Math.random() * 3) | 0); for (let k = 0; k < n; k++) t.code += 'UDLR'[(Math.random() * 4) | 0]; t.unlocked = false; } // uplink codes
  w.extract.term = { x: w.extract.x + 112, y: w.extract.y + 14 };
  G.termPanel = null; G.oobT = 10; G.oob = false;
  if (typeof aqReset === 'function') aqReset(true);
  buildActive();
  for (const b of BULLETS) b.on = false;
  for (const p of PARTS) p.life = 0;
  for (const d of DECALS) d.on = false;
  for (const pr of POD_PROPS) pr.on = false;
  G.player = newPlayer(w.start.x, w.start.y);
  G.cam.x = w.start.x; G.cam.y = w.start.y;
  G.diffIdx = G.daily ? 2 : clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1); // a Daily Op is always Hard
  G.diff = Object.assign({ speed: 1 }, DIFFS[G.diffIdx]); // a copy: modifiers edit it
  G.mods = (G.daily ? dailyMods(dayKey()) : SAVE.mods).filter(id => modById(id)); G.modPay = 0;
  for (const id of G.mods) { const m = modById(id); m.apply(G.diff); G.modPay += m.pay; }
  { const h = document.getElementById('hud'); if (h) h.classList.toggle('noMap', G.mods.includes('blackout')); }
  G.shots = 0; G.hits = 0; G.stratUsed = 0;
  G.kills = 0; G.deaths = 0; G.ffDeaths = 0; G.lastHit = G.lastCause = G.failWhy = null; G.medal = ''; G.breachName = null; G.stop = 0; G.lives = G.maxLives = G.diff.lives + (hasBooster('budget') ? 2 : 0); G.time = 0;
  G.clock = 0; G.departed = false; G.warned = 0; G.reinfT = 0; G.ord = 0; ensureOrder(); // mission timer: the destroyer leaves orbit at MISSION_LIMIT
  G.hz = w.hazard ? { k: w.hazard, t: w.hazard === 'meteor' ? 20 : rand(45, 70), on: 0, quake: 0 } : null;
  envStart(); // day/night and weather (08b-daynight)
  G.phase = 'obj'; G.waveT = Math.max(28, 55 - lvlScale(level) * 3) * G.diff.wave; G.extractT = -1; G.shuttle = null; G.overT = -1; G.result = null;
  G.cd = {}; CM.open = false; CM.ready = null; CM.input = ''; G.tut = null;
  G.maxAliens = Math.round((50 + lvlScale(level) * 7) * G.diff.cap);
  G.msgs = []; G.msgDirty = true; G.storyQ = []; G.exBreach = 0;
  // the bugs placed now fill at most 60% of the cap: the rest is room for nest spawns (objective waves may pass the cap)
  const idleCap = Math.round(G.maxAliens * 0.6) - (G.world.roost ? 4 : 0), room = () => G.aliens.length < idleCap;
  // nest guards first, so every nest keeps its guard
  for (const n of w.nests) for (let i = 0; i < Math.max(1, Math.round((2 + lvlScale(level)) * G.diff.group)) && room(); i++) {
    const a = spawnAlien(i === 0 && level > 1 ? 'spitter' : 'skitter', n.x + rand(-90, 90), n.y + rand(-90, 90), false);
    if (a) { a.emerge = 0; pushOut(a, a.r); }
  }
  // patrols: groups of 4-8 walking between points; when they spot you, one calls for help
  const npat = Math.max(2, Math.round((4 + lvlScale(level)) * G.diff.group));
  for (let g = 0; g < npat && room(); g++) {
    for (let tries = 0; tries < 30; tries++) {
      const x = rand(300, w.W - 300), y = rand(300, w.H - 300);
      if (d2(x, y, w.start.x, w.start.y) < 1000 * 1000 || !freeSpot(x, y, 30)) continue;
      const pt = { wx: x, wy: y, members: [], alerted: false };
      const n = 4 + ((Math.random() * 5) | 0);
      for (let i = 0; i < n && room(); i++) {
        const a = spawnAlien(i < 2 ? 'skitter' : alienType(), x + rand(-50, 50), y + rand(-50, 50), false);
        if (a) { a.emerge = 0; a.patrol = pt; a.offX = rand(-45, 45); a.offY = rand(-45, 45); pushOut(a, a.r); pt.members.push(a); }
      }
      if (pt.members.length) G.patrols.push(pt);
      break;
    }
  }
  // idle groups scattered around the planet (not near the landing zone)
  const groups = Math.round((6 + lvlScale(level)) * G.diff.group);
  for (let g = 0; g < groups && room(); g++) {
    for (let tries = 0; tries < 30; tries++) {
      const x = rand(200, w.W - 200), y = rand(200, w.H - 200);
      if (d2(x, y, w.start.x, w.start.y) < 900 * 900 || !freeSpot(x, y, 30)) continue;
      const n = 2 + ((Math.random() * (2 + lvlScale(level) * 0.5)) | 0);
      for (let i = 0; i < n && room(); i++) {
        const a = spawnAlien(alienType(), x + rand(-50, 50), y + rand(-50, 50), false);
        if (a) { a.emerge = 0; pushOut(a, a.r); }
      }
      break;
    }
  }
  objStart(); machStart(); codaStart();
  buildMinimapBase();
}

/* spawn a group of aliens digging out around (cx,cy), between minR and maxR away from it, and out of the player's sight when possible */
function spawnGroup(cx, cy, n, minR, maxR, aggro) {
  n = Math.max(1, Math.round(n * G.diff.group));
  const p = G.player, w = G.world;
  let spawned = 0;
  for (let tries = 0; tries < 40 && spawned < n; tries++) {
    const a = Math.random() * TAU, r = rand(minR, maxR);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (!freeSpot(x, y, 30)) continue;
    if (d2(x, y, p.x, p.y) < 380 * 380) continue;
    if (G.faction === MACH_ID) { decal(x, y, 30, '', 4); } else if (G.faction === CODA_ID) { codaBlinkFx(x, y); } else { G.breaches.push({ x, y, t: 1.2 }); decal(x, y, 34, 'rgba(50,35,20,.5)', 2); } // machines fall from above instead of digging out
    const t0 = alienType(), pack = t0 === 'hunter'; // hunters come in packs of 3-5
    const k = Math.min(n - spawned, pack ? 3 + ((Math.random() * 3) | 0) : 2 + ((Math.random() * 3) | 0));
    for (let i = 0; i < k; i++) {
      const al = spawnAlien(pack ? 'hunter' : i === 0 ? t0 : alienType(), x + rand(-25, 25), y + rand(-25, 25), aggro, true); // objective waves may pass the cap (up to 2x), sleeping bugs must not starve them
      if (al) { al.emerge = 0.4 + i * 0.25; if (al.d.mach) { al.dropIn = true; al.emerge = Math.min(0.55, 0.3 + i * 0.08); } else if (al.d.coda) al.warp = true; pushOut(al, al.r); spawned++; }
    }
  }
  return spawned;
}
/* fewer and smaller breaches as hive nests die: 1 with all nests alive, 0.3 with none left */
function hiveFactor() { const n = G.world.nests.length; return n ? 0.3 + 0.7 * nestsLeft() / n : 1; }
function doneCount() { const w = G.world; return w.main === 'evac' || w.main === 'demo' ? m2Done3(w) : w.main === 'cells' ? w.gen.cells : w.main === 'alpha' ? (w.alphaDead ? 3 : 0) : w.terminals.filter(t => t.done).length; } // main objective progress out of 3
function nestsLeft() { return G.world.nests.filter(n => !n.dead).length; }

function checkObjectives() {
  if (G.phase !== 'obj') return;
  if (mainDone() && nestsLeft() === 0) {
    G.phase = 'exfil';
    msg('Objectives complete. Go to extraction!', '#ffd23c');
    AU.play('done');
  }
}
function codeStr(c) { return c.split('').map(k => ARW[k]).join(''); }

function updateMission(dt) {
  const w = G.world, p = G.player;
  const alive = !p.dead && p.dropT <= 0;
  G.time += dt;
  updateEnv(dt); // weather gusts, wind, flares (08b-daynight)
  if (G.tut) updateTutorial(dt);
  else if (!G.intro && G.result == null) { updateClock(dt); if (G.hz) updateHazard(dt); updateReinforce(dt); }
  // terminals
  for (const t of w.terminals) {
    if (t.done) continue;
    const inside = alive && d2(p.x, p.y, t.x, t.y) < t.r * t.r;
    t.inside = inside;
    if (!inside) { if (G.termPanel && G.termPanel.t === t) G.termPanel = null; continue; }
    if (!t.unlocked) continue; // press E and type the code first
    if (!t.active) {
      t.active = true;
      msg('Uplink ' + t.label + ': uploading…', '#4fc3ff');
      spawnGroup(t.x, t.y, (3 + lvlScale(G.level) * 1.5) * hiveFactor(), 500, 700, true);
      AU.play('alarm');
    }
    const before = t.progress;
    t.progress = Math.min(1, t.progress + dt / 16);
    if (((before * 20) | 0) !== ((t.progress * 20) | 0)) AU.play('upload');
    t.spawnT -= dt;
    if (t.spawnT <= 0) { t.spawnT = Math.max(5, 9 - lvlScale(G.level) * 0.4) * G.diff.wave / hiveFactor(); spawnGroup(t.x, t.y, (2 + lvlScale(G.level) * 0.7) * hiveFactor(), 480, 680, true); }
    if (t.progress >= 1) {
      t.done = true;
      const left = w.terminals.length - doneCount();
      msg(left ? 'Uplink ' + t.label + ' done' : 'All uplinks done', '#4fc3ff');
      if (doneCount() < 3) grantBonus('napalm2', 2); else grantBonus('nuke', 1); // uplink rewards
      storyLine(storyUplink(doneCount() - 1));
      AU.play('done');
      checkObjectives();
    }
  }
  // nests spawn defenders while you are close
  for (const n of w.nests) {
    if (n.dead) continue;
    n.flash = Math.max(0, n.flash - dt); n.pulse += dt * 2;
    const dd = alive && !G.tut ? d2(p.x, p.y, n.x, n.y) : 1e9;
    if (dd > 900 * 900) continue;
    n.spawnT -= dt;
    if (n.spawnT <= 0) {
      n.spawnT = Math.max(2.5, 6 - lvlScale(G.level) * 0.4) * rand(0.8, 1.2) * G.diff.nest;
      const live = n.holes.filter(h => !h.dead), h = live[(Math.random() * live.length) | 0]; // bugs crawl out of a random living hole
      const al = h && spawnAlien(Math.random() < 0.15 + lvlScale(G.level) * 0.03 ? 'spitter' : 'skitter', h.x + rand(-4, 4), h.y + rand(-4, 4), dd < 650 * 650);
      if (al) { al.emerge = 0.5; if (n.fab) fabSpawned(n, h, al); else if (n.spire) spireSpawned(n, h, al); else burst(al.x, al.y, 6, '#5a4028', 60, 0.4, 3); }
    }
  }
  // roaming breaches
  if (alive && !G.tut) {
    G.waveT -= dt;
    if (G.waveT <= 0) {
      G.waveT = Math.max(30, 60 - lvlScale(G.level) * 3) * rand(0.8, 1.2) * G.diff.wave / hiveFactor();
      const size = (4 + lvlScale(G.level) * 1.5 + doneCount()) * hiveFactor();
      for (let k = 0; k < 20; k++) { const a = Math.random() * TAU, d = rand(560, 760), bx = p.x + Math.cos(a) * d, by = p.y + Math.sin(a) * d; if (freeSpot(bx, by, 40)) { startBreach(bx, by, Math.round(size)); break; } } // breach waves crack open the ground
    }
  }
  // extraction
  if (G.extractT >= 0) {
    G.extractT -= dt;
    G.extractSpawnT -= dt;
    // every nest is dead by now, so hiveFactor() would always be at its 0.3 minimum: extraction keeps 80% strength instead
    if (G.extractSpawnT <= 0) { G.extractSpawnT = Math.max(4.5, 8 - lvlScale(G.level) * 0.4) * G.diff.wave / 0.8; spawnGroup(w.extract.x, w.extract.y, (2 + lvlScale(G.level) * 0.8) * 0.8, 520, 720, true); }
    if ((G.exBreach < 1 && G.extractT <= 40) || (G.exBreach < 2 && G.extractT <= 20)) { // two breaches near the pad make the wait a real fight
      G.exBreach++;
      for (let k = 0; k < 20; k++) { const a = Math.random() * TAU, d = rand(480, 640), bx = w.extract.x + Math.cos(a) * d, by = w.extract.y + Math.sin(a) * d; if (freeSpot(bx, by, 40)) { startBreach(bx, by, Math.round((6 + lvlScale(G.level) * 1.2) * G.diff.group)); break; } }
    }
    if (G.extractT <= 10 && !G.shuttle) { G.shuttle = { t: 0, state: 'approach', board: 0, ramp: 0, x: w.extract.x - 1500, y: w.extract.y - 500, h: 600 }; msg('Heron on approach', '#ffd23c'); AU.play('heron', 0, w.extract.x, w.extract.y); }
    if (G.extractT <= 0) { G.extractT = -1; G.shuttle.state = 'wait'; msg('Heron landed. Board the ramp!', '#ffd23c'); }
  }
  if (G.shuttle) updateHeron(dt);
  updateObjectives(dt);
  updateBreaches(dt);
  updateMachines(dt); // Tithe drops, rockets, fabricators (04f-machines)
  updateCodas(dt); // Coda rifts, shields, spires (04h-coda)
  if (w.tower && !w.tower.dead && Math.random() < dt * 5) { const q = part(w.tower.x + 12 + rand(-6, 6), w.tower.y - 46, rand(-15, 15), -rand(20, 45), rand(1.5, 2.5), rand(5, 9), 'rgba(255,140,40,.35)', 0.97, 12); q.kind = 3; }
  // patrols pick a new point when they reach theirs
  for (const pt of G.patrols) {
    if (pt.alerted) continue;
    const lead = pt.members.find(m => m.hp > 0); if (!lead) continue;
    if (d2(lead.x, lead.y, pt.wx, pt.wy) < 80 * 80) for (let k = 0; k < 10; k++) { const a = Math.random() * TAU, d = rand(500, 900), nx = clamp(pt.wx + Math.cos(a) * d, 200, w.W - 200), ny = clamp(pt.wy + Math.sin(a) * d, 200, w.H - 200); if (freeSpot(nx, ny, 30)) { pt.wx = nx; pt.wy = ny; break; } }
  }
  // samples: walk over them; they're lost on death unless you recover the drop
  if (alive) {
    for (const sm of w.samples) if (!sm.taken && d2(p.x, p.y, sm.x, sm.y) < 24 * 24) { sm.taken = true; if (sm.rare) G.carried.r++; else G.carried.c++; msg(sm.rare ? '+1 rare sample' : '+1 sample', sm.rare ? '#ff9a3a' : '#7dff8a'); AU.play('pickup'); }
    for (let i = G.sampleDrops.length - 1; i >= 0; i--) { const sd = G.sampleDrops[i]; if (d2(p.x, p.y, sd.x, sd.y) < 28 * 28) { G.carried.c += sd.c; G.carried.r += sd.r; G.sampleDrops.splice(i, 1); msg('Samples recovered', '#7dff8a'); AU.play('pickup'); } }
    const bb = w.blackbox; // optional: carry the black box to the landing pad
    if (bb && !bb.delivered) {
      if (bb.carried) { bb.x = p.x; bb.y = p.y; if (d2(p.x, p.y, w.extract.x, w.extract.y) < 96 * 96) { bb.carried = false; bb.delivered = true; G.optDone = true; G.carried.c += 3; G.carried.r += 1; msg('Black box delivered (+3 samples, +1 rare)', '#7dff8a'); AU.play('sting'); } }
      else if (!p.mech && !p.car && p.diveT <= 0 && p.ragT <= 0 && d2(p.x, p.y, bb.x, bb.y) < 26 * 26 && !bb.cool && !carrying()) { bb.carried = true; msg('Black box picked up: carry it to the landing pad (E to drop)', '#ffd23c'); AU.play('pickup'); }
      if (bb.cool) bb.cool = Math.max(0, bb.cool - dt);
    }
  }
  // leaving the mission area: 10 s warning, then an orbital strike on you
  G.oob = alive && (p.x < 0 || p.y < 0 || p.x > w.W || p.y > w.H);
  if (G.oob) { G.oobT -= dt; if (G.oobT <= 0) { G.strikes.push({ x: p.x, y: p.y, r: 75, dmg: 1100, t: 0.05, warn: false, src: 'leaving the mission area' }); G.beams.push({ x: p.x, y: p.y, t: 0, max: 0.35, w: 22 }); G.oobT = 10; } }
  else G.oobT = 10;
  if (G.overT > 0) { G.overT -= dt; if (G.overT <= 0) endMission(); }
  // story lines (queued 1.8 s after progress, on the game clock so a pause doesn't lose them)
  if (G.storyQ && G.storyQ.length && G.storyQ[0].at <= G.time) msg(G.storyQ.shift().t, '#9ad8ff');
  // messages expire
  if (G.msgs) for (let i = G.msgs.length - 1; i >= 0; i--) { G.msgs[i].t -= dt; if (G.msgs[i].t <= 0) { G.msgs.splice(i, 1); G.msgDirty = true; } }
}

/* the reinforcement budget recharges one at a time while you're below the maximum (not after the destroyer leaves) */
function reinforceTime() { return [150, 120, 90, 60][moduleLvl('bridge')] * (hasPerk('reinf') ? 0.9 : 1); }
function updateReinforce(dt) {
  if (G.departed || G.lives >= G.maxLives) { G.reinfT = 0; return; }
  if (G.player.dead) return; // paused while you wait for the pod
  G.reinfT += dt;
  if (G.reinfT >= reinforceTime()) { G.reinfT = 0; G.lives++; msg('Reinforcement budget +1', '#4fc3ff'); AU.play('ready'); }
}
/* Major Orders: one campaign goal at a time; progress counts in G.ord during a mission and is banked when it ends */
function newOrder(prev) {
  const pool = ORDER_TYPES.filter(o => (!prev || o.k !== prev.k) && (!o.min || (SAVE.best || 1) >= o.min)), o = pool[(Math.random() * pool.length) | 0];
  return { k: o.k, goal: o.goal, prog: 0, n: (prev ? prev.n : 0) + 1, reward: { c: 8, r: 2 } };
}
function ensureOrder() { if (!SAVE.order || !ORDER_TYPES.some(o => o.k === SAVE.order.k)) SAVE.order = newOrder(null); }
function orderText(o) { return ORDER_TYPES.find(t => t.k === o.k).text(o.goal); }
function orderTick(k, n) { if (!G.tut && SAVE.order && SAVE.order.k === k && n > 0) G.ord = (G.ord || 0) + n; }
function bankOrder() {
  const o = SAVE.order; G.orderDone = null;
  if (!o || !G.ord) return;
  o.prog = Math.min(o.goal, o.prog + G.ord);
  if (o.prog >= o.goal) { SAVE.samples.c += o.reward.c; SAVE.samples.r += o.reward.r; G.orderDone = { text: orderText(o), reward: o.reward }; SAVE.order = newOrder(o); }
}
/* mission timer: warnings at 5 and 1 minutes, then the destroyer leaves: no stratagems (extraction still works) and no reinforcements */
function updateClock(dt) {
  G.clock += dt;
  const left = MISSION_LIMIT - G.clock;
  if (left <= 300 && G.warned < 1) { G.warned = 1; msg('5 minutes until the destroyer leaves orbit', '#ffd23c'); AU.play('alarm'); }
  if (left <= 60 && G.warned < 2) { G.warned = 2; msg('1 minute until the destroyer leaves orbit!', '#ff6b5a'); AU.play('alarm'); }
  if (left <= 0 && !G.departed) { G.departed = true; CM.ready = null; closeMenu(); msg('The destroyer has left orbit. No stratagems, no reinforcements!', '#ff6b5a'); AU.play('lose'); }
}
/* planet hazards (G.hz.k): ion storms, meteor showers, tremors. Heat only changes stamina (updatePlayer). */
function updateHazard(dt) {
  const h = G.hz, p = G.player, alive = !p.dead && p.dropT <= 0;
  if (h.k === 'heat') return;
  h.t -= dt;
  if (h.k === 'ion') {
    if (h.on > 0) {
      h.on -= dt;
      if (Math.random() < dt * 1.2) { G.flash = Math.max(G.flash || 0, 0.12); AU.play('zap'); } // lightning
      if (Math.random() < dt * 20) part(p.x + rand(-300, 300), p.y + rand(-220, 220), 0, 0, 0.2, 2, '#9fd0ff', 0.9);
      if (h.on <= 0) { h.t = rand(60, 90); msg('Ion storm passed. Stratagems online.', '#7ab8ff'); }
    } else if (h.t <= 0) { const lost = CM.ready; h.on = 15; h.warned = false; CM.ready = null; closeMenu(); msg('Ion storm! Stratagems offline for 15 s', '#7ab8ff'); if (lost) msg('Beacon lost to the storm', '#ff9a6a'); AU.play('alarm'); }
    else if (h.t <= 6 && !h.warned) { h.warned = true; msg('Ion storm in 5 s: call stratagems now!', '#7ab8ff'); AU.play('beep'); }
  } else if (h.k === 'meteor') {
    if (h.t <= 0 && alive) {
      h.t = rand(2.5, 5);
      for (let k = 0; k < 10; k++) {
        const a = Math.random() * TAU, d = rand(120, 650), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
        if (!freeSpot(x, y, 20)) continue;
        G.strikes.push({ x, y, r: 55, dmg: 260, t: 1.6, warn: true, meteor: true });
        break;
      }
    }
  } else if (h.k === 'tremor') {
    if (h.quake > 0) { h.quake -= dt; G.shake = Math.max(G.shake, 6); }
    else if (h.t <= 0 && alive) {
      h.t = rand(45, 70); h.quake = 2.5;
      msg('Tremor!', '#c8a070'); AU.play('bigboom'); AU.muffle(0.8);
      spawnGroup(p.x, p.y, (2 + lvlScale(G.level)) * hiveFactor(), 420, 620, true); // the ground shakes bugs loose
    }
  }
}
/* the Heron: shadow sweeps in from T-10, lands over the last 3 s, drops its ramp; board by standing on the ramp */
function updateHeron(dt) {
  const s = G.shuttle, e = G.world.extract, p = G.player;
  s.t += dt;
  const ease = f => f * f * (3 - 2 * f);
  if (s.state === 'approach') {
    const f = clamp((10 - G.extractT) / 7, 0, 1), k = ease(f);
    s.x = lerp(e.x - 1500, e.x, k); s.y = lerp(e.y - 500, e.y, k); s.h = lerp(600, 200, k);
    if (G.extractT <= 3) s.state = 'land';
  } else if (s.state === 'land') {
    s.x = e.x; s.y = e.y; s.h = 200 * clamp(G.extractT / 3, 0, 1);
    if (Math.random() < 0.6) { const a = Math.random() * TAU; const q = part(e.x + Math.cos(a) * 30, e.y + Math.sin(a) * 30, Math.cos(a) * 220, Math.sin(a) * 220, 1.2, 9, 'rgba(160,140,120,.4)', 0.93, 20); q.kind = 3; } // rotor dust
  }
  if (s.state !== 'leave' && G.extractT < 7) { // the Heron's door gunner covers the pad while it comes in and waits
    s.gunT = (s.gunT || 0) - dt;
    if (s.gunT <= 0) {
      s.gunT = 0.11;
      const t = nearestAlien(e.x, e.y, 0, 420);
      if (t) {
        const gx = s.x + 20, gy = s.y - s.h * 0.4, a = Math.atan2(t.y - gy, t.x - gx) + rand(-0.04, 0.04);
        const b = fireBullet(gx, gy, a, 1300, 32, 2, 0.6, null, '#ffcf5a'); if (b) b.pen = 2;
        addLight(gx, gy, 120, '255,200,120', 0.06, 1);
        s.shots = (s.shots || 0) + 1; if (s.shots % 3 === 0) AU.play('mg');
      }
    }
  }
  if (s.state === 'wait') {
    s.h = 0; s.ramp = Math.min(1, s.ramp + dt / 0.6);
    const rx = e.x - 62 - 17, ry = e.y; // ramp centre
    const on = !p.dead && Math.abs(p.x - rx) < 24 && Math.abs(p.y - ry) < 20;
    if (on) { s.board += dt; if (s.board >= 1) { s.state = 'leave'; s.t = 0; G.result = 'win'; G.overT = 3; msg('Extracted!', '#7dff8a'); AU.play('done'); } }
    else s.board = Math.max(0, s.board - dt);
  } else if (s.state === 'leave') { s.ramp = Math.max(0, s.ramp - dt * 2); s.h = s.t * s.t * 160; s.x = e.x + s.t * s.t * 220; }
}
function endMission() {
  const win = G.result === 'win';
  // a loss always comes from dying, which drops the carried samples on the ground: count those too
  let lostC = G.carried.c, lostR = G.carried.r;
  if (!win) for (const sd of G.sampleDrops) { lostC += sd.c; lostR += sd.r; }
  G.samples = win ? G.carried.c + G.carried.r : lostC + lostR;
  const di0 = G.diffIdx, mult = Math.round(([1, 1, 1.4, 1.8][di0] || 1) * (1 + (G.modPay || 0) + vetPay()) * 100) / 100; // harder difficulty and modifiers pay more
  G.earn = win ? { c: Math.round(G.carried.c * mult), r: Math.round(G.carried.r * mult), mult } : null; // harder difficulty pays more
  G.salvage = win ? 0 : Math.floor(lostC / 2);
  if (win) { SAVE.samples.c += G.earn.c; SAVE.samples.r += G.earn.r; } // extracted samples count in full
  else SAVE.samples.c += G.salvage; // a failed mission still salvages half the common samples
  if (win && !G.daily) { // medals: gold = no deaths and quick for the map size; the best one per mission is kept
    const nests = (G.world.nests || []).length, gold = (8 + nests) * 60, silver = (12 + nests) * 60;
    const mt = G.clock || 0; // mission clock: leaves out the tutorial and the intro, which used to count against the medal
    G.medal = G.deaths === 0 && mt < gold ? 'gold' : G.deaths <= 2 && mt < silver ? 'silver' : 'bronze';
    if (!SAVE.medals || typeof SAVE.medals !== 'object') SAVE.medals = {};
    const rank = { bronze: 1, silver: 2, gold: 3 }, old = SAVE.medals[G.level];
    G.medalNew = !old || rank[G.medal] > rank[old]; if (G.medalNew) SAVE.medals[G.level] = G.medal;
  } else G.medal = '';
  { // veteran XP: a win pays most, but a loss still counts; harder difficulty pays more
    const before = vetRank();
    G.xpGain = Math.round(((win ? 150 : 40) + G.kills * 1.5 + (win && G.medal === 'gold' ? 50 : 0)) * (1 + 0.25 * G.diffIdx));
    SAVE.xp += G.xpGain; G.rankUp = vetRank() > before ? vetRank() : 0;
  }
  G.dayScore = null;
  if (G.daily) { // Daily Op: a local best-score board, and no campaign progress
    const k = dayKey(), sc = dailyScore(win, G.kills, win ? G.earn.c + G.earn.r : 0, G.deaths, G.clock || 0, G.modPay || 0), old = SAVE.daily[k];
    G.dayScore = { score: sc, best: !old || sc > old.score };
    if (G.dayScore.best) SAVE.daily[k] = { score: sc, win, kills: G.kills, time: Math.round(G.clock || 0) };
    for (const d of Object.keys(SAVE.daily).sort().slice(0, -30)) delete SAVE.daily[d];
  }
  SAVE.kills += G.kills; SAVE.deaths += G.deaths;
  if (win) { orderTick('extract', 1); orderTick('samples', G.carried.c + G.carried.r); }
  bankOrder();
  if (win) { SAVE.wins++; if (!G.daily) { SAVE.level = G.level + 1; SAVE.best = Math.max(SAVE.best, SAVE.level); } }
  // sector liberation: wins push it up (more on higher difficulty), losses push it back a little
  const di = G.diffIdx;
  G.warRes = null;
  if (!G.daily && typeof warEndMission === 'function') warEndMission(win); // sector war map (10b-warmap.js) drives SAVE.lib and SAVE.sector
  else {
  G.libGain = G.daily ? 0 : win ? 6 + di * 3 + (G.optDone ? 2 : 0) : -Math.min(3, SAVE.lib || 0);
  SAVE.lib = (SAVE.lib || 0) + G.libGain; G.libDone = false;
  if (SAVE.lib >= 100) { SAVE.lib = 0; SAVE.sector = (SAVE.sector || 1) + 1; G.libDone = true; }
  }
  saveGame();
  AU.play(win ? 'victory' : 'lose');
  showResult(win);
}

/* ---------- tutorial ----------
   Runs at the start of a mission (first play, or when ticked on the briefing screen). While it runs no waves
   come, nests don't spawn and aliens don't notice you; training targets are frozen aliens. */
function tutTarget(dist, side) {
  const p = G.player;
  for (let k = 0; k < 20; k++) {
    const a0 = p.ang + side * 0.35 + (k ? rand(-0.6, 0.6) : 0);
    const x = p.x + Math.cos(a0) * dist, y = p.y + Math.sin(a0) * dist;
    if (!freeSpot(x, y, 16)) continue;
    const a = spawnAlien('skitter', x, y, false);
    if (a) { a.emerge = 0; a.stun = 1e9; a.tut = true; a.ang = Math.atan2(p.y - y, p.x - x); }
    return a;
  }
  return null;
}
function tutCallin() { // the stratagem the tutorial teaches: Resupply if picked, otherwise the first one
  return G.active.find(c => c.id === 'resupply') || G.active.find(c => c.kind !== 'extract');
}
const TUT_STEPS = [
  { text: () => 'Move: <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd>', done: t => t.moved > 220 },
  { text: () => 'Sprint: hold <kbd>Shift</kbd>', done: t => t.sprint > 0.8 },
  { text: () => 'Dive: <kbd>C</kbd> while moving. Dodges bites and blasts', done: () => G.player.diveT > 0 },
  { text: () => 'Aim with the mouse, <b>click</b> to shoot the 3 frozen aliens', start: t => { t.targets = [tutTarget(210, -1), tutTarget(240, 0), tutTarget(210, 1)].filter(Boolean); },
    done: t => t.targets.every(a => a.hp <= 0) },
  { text: () => 'Melee: <kbd>V</kbd> the alien next to you', start: t => { t.melee = 0; t.targets = [tutTarget(48, 0)].filter(Boolean); },
    done: t => { // it has to be a melee kill: shooting it brings a new one
      if (!t.targets.every(a => a.hp <= 0)) return false;
      if (t.melee > 0) return true;
      t.targets = [tutTarget(48, 0)].filter(Boolean); msg('Press V to melee it', '#ffd23c'); return !t.targets.length;
    } },
  { text: () => 'Reload: <kbd>R</kbd>', done: t => G.player.reloadT > 0 || t.reloaded },
  { text: () => 'Grenade: <kbd>G</kbd>', done: t => G.player.nades < t.nades0 },
  { text: () => { const c = tutCallin(); return 'Stratagem: hold <kbd>Space</kbd>, type <span class="code">' + arrowsHtml(c.code) + '</span> (' + c.name + ')'; },
    done: () => !!G.menu.ready || G.beacons.length > 0 },
  { text: () => '<b>Click</b> to throw the beacon. Strikes hurt you too!', done: () => G.beacons.length > 0 || G.pods.length > 0 },
  { text: () => 'Supply cache: walk to the crate and press <kbd>E</kbd>', start: t => { const p = G.player; for (let k = 0; k < 12; k++) { const a = p.ang + k * 0.5, x = p.x + Math.cos(a) * 150, y = p.y + Math.sin(a) * 150; if (freeSpot(x, y, 24)) { t.cache = { x, y, open: false, rot: 0.2 }; G.world.caches.push(t.cache); break; } } },
    done: t => !t.cache || t.cache.open },
  { info: true, text: () => 'Stealth: bugs see far ahead but little behind, and not through rocks. Hold <b>Alt</b> to sneak. A yellow <b>?</b> means one is getting suspicious; a red <b>!</b> means it saw you. Press <b>V</b> on a bug that has not noticed you for a silent takedown. Sprinting and gunfire give you away.' },
  { text: () => 'Stim: <kbd>F</kbd> heals and fixes hurt limbs &nbsp;·&nbsp; Switch weapon: <kbd>Q</kbd> &nbsp;·&nbsp; Backpack: <kbd>X</kbd> &nbsp;·&nbsp; Pause: <kbd>Esc</kbd><br><small>Backpacks (jump pack, guard dog, supply, shield) are stratagems too. Spend samples on ship modules between missions.</small>', info: true },
  { big: true, info: true, text: () => '<div class="tut-obj">' +
      '<div class="o b"><i>1</i><b>UPLOAD DATA</b><span>At each of the 3 uplinks press E, type the code, then defend it. Each gives a bonus stratagem.</span></div>' +
      '<div class="o p"><i>2</i><b>DESTROY THE BUG NESTS</b><span>Seal every bug hole with explosives. Grenades fall right in.</span></div>' +
      '<div class="o y"><i>3</i><b>EXTRACT</b><span>Call the Heron at the landing pad terminal, survive, board the ramp.</span></div>' +
      '<div class="o r"><i>!</i><b>WATCH THE CLOCK</b><span>After 25 minutes the destroyer leaves: no more stratagems or reinforcements. Some planets have a hazard; its card sits under the objectives.</span></div></div>' },
];
function startTutorial() {
  const p = G.player;
  G.tut = { i: 0, moved: 0, lx: p.x, ly: p.y, sprint: 0, nades0: p.nades, targets: [], next: false };
  if (TUT_STEPS[0].start) TUT_STEPS[0].start(G.tut);
}
function endTutorial(skipped) {
  const t = G.tut; if (!t) return;
  for (const a of G.aliens) if (a.tut) a.hp = 0;
  G.player.nades = Math.max(G.player.nades, t.nades0);
  G.cd = {}; // practice stratagem is ready again
  G.tut = null;
  SAVE.tutDone = true; saveGame();
  if (!skipped) msg('Tutorial complete', '#7dff8a');
  if (!skipped) AU.play('done');
}
function updateTutorial(dt) {
  const t = G.tut, p = G.player;
  if (!t || p.dropT > 0) return;
  t.moved += Math.hypot(p.x - t.lx, p.y - t.ly); t.lx = p.x; t.ly = p.y;
  if (p.sprint) t.sprint += dt;
  const step = TUT_STEPS[t.i];
  if (step.info ? t.next : step.done(t)) {
    t.next = false; t.i++;
    AU.play('ready');
    if (t.i >= TUT_STEPS.length) { endTutorial(false); return; }
    if (TUT_STEPS[t.i].start) TUT_STEPS[t.i].start(t);
  }
}
