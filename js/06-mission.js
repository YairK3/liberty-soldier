/* ===================== mission: setup, objectives, waves, exfil ===================== */
function startMission(level) {
  if (typeof fx2Clear === 'function') fx2Clear();
  if (typeof g25Clear === 'function') g25Clear();
  clearKeys();
  G.level = level;
  AU.resetField();
  G.hitBy = G.bark = null; G.barkCD = 0;
  for (const k in G.stat) G.stat[k] = 0;
  G.world = genWorld(level);
  const w = G.world; G.faction = w.faction || 'bugs';
  if (typeof art25Start === 'function') art25Start(w); // 2.5D: the sheets of this mission (08i)
  if (typeof glWarmStart === 'function') glWarmStart(w); // WebGL renderer: upload this planet's sprite sheets ahead of the fight (09-render)
  G.aliens.length = 0; G.beacons.length = 0; G.pods.length = 0; G.turrets.length = 0; G.strikes.length = 0; G.zones = [];
  G.booms.length = 0; G.nades.length = 0; G.jets.length = 0; G.breaches.length = 0;
  G.smokes.length = 0; // smoke grenade clouds
  G.lobs.length = 0; G.puddles.length = 0; G.patrols.length = 0; G.breachEv.length = 0; G.sampleDrops.length = 0;
  stealthReset(); STL.detector = STL.td = null; STL.pops.length = 0; STL.lostT = -99;
  G.detected = G.quietOptional = false;
  G.quietObjectives = G.takedowns = G.interruptions = G.stealthXP = 0;
  G.noise = 0; G.blastSrc = null; G.boomSnd = null; G.flash = G.shake = G.ca = 0; for (const l of LIGHTS) l.life = 0; D25.CR.length = D25.DEB.length = 0; if (G.hitMark) G.hitMark.t = 0; for (const h of HITDIR) h.t = 0; G.orderDone = null; // nothing from the last mission may leak into this one
  G.carried = { c: 0, r: 0 }; G.optDone = false; G.kick.x = G.kick.y = 0; G.bloom = 0;
  falconReset(); walkerReset(); roverReset();
  falconReset(); walkerReset(); empReset(); arsReset(); gearRun('reset');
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
  G.cam.x = w.start.x; G.cam.y = w.start.y; G.cam.z = 0;
  G.diffIdx = G.daily ? 2 : clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1); // a Daily Op is always Hard
  G.diff = Object.assign({ speed: 1 }, DIFFS[G.diffIdx]); // a copy: modifiers edit it
  G.mods = playerMods().filter(id => modById(id)); G.modPay = 0;
  for (const id of G.mods) { const m = modById(id); m.apply(G.diff); G.modPay += m.pay; }
  opApplyMods(); // 06e: operation-wide modifiers
  { const h = document.getElementById('hud'); if (h) h.classList.toggle('noMap', G.mods.includes('blackout')); }
  G.shots = 0; G.hits = 0; G.stratUsed = 0;
  G.kills = 0; G.deaths = 0; G.ffDeaths = 0; G.lastHit = G.lastCause = G.failWhy = null; G.medal = ''; G.breachName = null; G.stop = 0; G.lives = G.maxLives = G.diff.lives + (hasBooster('budget') ? 2 : 0); G.time = 0;
  G.clock = 0; G.departed = false; G.warned = 0; G.reinfT = 0; G.ord = 0; ensureOrder(); // mission timer: the destroyer leaves orbit at MISSION_LIMIT
  G.hz = w.hazard ? { k: w.hazard, t: w.hazard === 'meteor' ? 20 : rand(45, 70), on: 0, quake: 0 } : null;
  envStart(); // day/night and weather (08b-daynight)
  if (typeof terrStart === 'function') terrStart(); // terrain patches, fire whirls, acid rain, cryo geysers (06e)
  G.phase = 'obj'; G.extractT = -1; G.shuttle = null; G.overT = -1; G.result = null;
  G.cd = {}; CM.open = false; CM.ready = null; CM.input = ''; G.tut = null;
  G.maxAliens = Math.round((50 + lvlScale(level) * 7) * G.diff.cap);
  G.msgs = []; G.msgDirty = true; G.storyQ = []; G.breachBanner = 0; G.calls = { used: 0, ready: 0, caller: null };
  // the bugs placed now fill at most 60% of the cap: the rest is room for nest spawns (objective waves may pass the cap)
  const idleCap = Math.round(G.maxAliens * 0.6) - (G.world.roost ? 4 : 0) - (typeof outGuardRoom === 'function' ? outGuardRoom(G.world) : 0), room = () => G.aliens.length < idleCap;
  // nest guards first, so every nest keeps its guard
  for (const n of w.nests) for (let i = 0; i < G.diff.guards && room(); i++) {
    const a = spawnAlien(i === 0 && level > 1 ? 'spitter' : 'skitter', n.x + rand(-90, 90), n.y + rand(-90, 90), false);
    if (a) { a.guard = n; a.emerge = 0; pushOut(a, a.r); }
  }
  // The extraction heavy can be scouted and killed before calling the shuttle.
  if (level >= 4 && (level >= 6 || Math.random() < 0.6)) {
    const e = w.extract;
    for (let k = 0; k < 30; k++) {
      const a = Math.random() * TAU, x = e.x + Math.cos(a) * 800, y = e.y + Math.sin(a) * 800;
      if (!freeSpot(x, y, 64) || d2(x, y, w.start.x, w.start.y) < 900 ** 2) continue;
      e.titan = spawnAlien('titan', x, y, false);
      if (e.titan) { e.titan.emerge = 0; e.titan.stT = 4; }
      break;
    }
  }
  // Keep patrols within the idle budget. Seed a route near each defence site so alarms
  // can draw local attackers even after the player seals the last hole.
  const sites = w.sabotage ? w.sabotage.nodes : w.evac ? [w.evac, w.evac.pad] : w.heart ? [w.heart] : w.gen ? [w.gen] : w.terminals;
  const slots = idleCap - G.aliens.length;
  const npat = Math.min(G.diff.patrols + Math.floor(lvlScale(level) / 3), Math.floor(slots / (G.diff.patrolSize - 1)));
  for (let g = 0; g < npat && room(); g++) {
    for (let tries = 0; tries < 30; tries++) {
      const site = tries < 20 ? sites[g] : null;
      const angle = Math.random() * TAU, radius = rand(400, 620);
      const x = site ? site.x + Math.cos(angle) * radius : rand(300, w.W - 300);
      const y = site ? site.y + Math.sin(angle) * radius : rand(300, w.H - 300);
      if (site && !lineOfSight(x, y, site.x, site.y)) continue;
      if (d2(x, y, w.start.x, w.start.y) < 1000 * 1000 || !freeSpot(x, y, 30)) continue;
      const pt = { wx: x, wy: y, site, members: [] };
      const remaining = idleCap - G.aliens.length;
      const n = Math.min(G.diff.patrolSize + Math.floor(Math.random() * 3) - 1, Math.floor(remaining / (npat - g)));
      for (let i = 0; i < n && room(); i++) {
        const a = spawnAlien(i < 2 ? 'skitter' : groundType(), x + rand(-50, 50), y + rand(-50, 50), false);
        if (a) { a.emerge = 0; a.patrol = pt; a.offX = rand(-45, 45); a.offY = rand(-45, 45); pushOut(a, a.r); pt.members.push(a); }
      }
      if (pt.members.length) G.patrols.push(pt);
      break;
    }
  }
  campaignStart();
  objStart(); machStart(); codaStart();
  buildMinimapBase();
}

// Walking units can follow routes, show vision cones and be intercepted on foot.
function groundType() {
  const type = alienType();
  return ALIENS[type].fly || ALIENS[type].under ? 'hunter' : type;
}

// The Heron signal brings in fresh squads even after every nest is sealed.
// Enter on foot outside the camera, never through the detection-only breach system.
function extractionWave(push = 1) {
  const w = G.world, pad = w.extract, p = G.player;
  const count = G.diff.extractWave + Math.floor(lvlScale(G.level) / 2);
  const lanes = [], base = Math.atan2(w.H / 2 - pad.y, w.W / 2 - pad.x);
  // Search the near off-screen ring first, then widen for long-range
  // zoom or unusually large windows. Prefer clear lanes on different bearings.
  for (const radius of [524, 610, 710, 820, 1020, 1280, 1690, 2120]) {
    for (let i = 0; i < 24; i++) {
      const angle = base + (i * 5 + push * 2.5) * TAU / 24;
      const x = pad.x + Math.cos(angle) * radius, y = pad.y + Math.sin(angle) * radius;
      if (inView(x, y, 90) || !freeSpot(x, y, 78) || d2(x, y, p.x, p.y) < 510 ** 2) continue;
      if (lanes.some(q => d2(q.x, q.y, x, y) < 170 ** 2)) continue;
      const clear = lineOfSight(x, y, pad.x, pad.y);
      lanes.push({ x, y, angle, score: radius + (clear ? 0 : 260) });
    }
    if (lanes.length >= 6) break;
  }
  lanes.sort((a, b) => a.score - b.score);
  const target = {x:pad.x, y:pad.y};
  let sent = 0;
  for (; lanes.length && sent < count; sent++) {
    const lane = lanes[Math.floor(sent / 5) % Math.min(6, lanes.length)];
    const a0 = sent * 2.4, r = 16 + (sent % 3) * 12;
    const x = lane.x + Math.cos(a0) * r, y = lane.y + Math.sin(a0) * r;
    // Ground roles are translated by spawnAlien into the planet's faction.
    const type = push === 1 ? (sent % 5 === 4 ? 'hunter' : 'skitter') :
      push === 2 ? (sent % 4 === 0 ? (w.faction === MACH_ID && (G.level < 4 || sent % 8) ? 'skitter' : w.faction === MACH_ID ? 'spewer' : 'spitter') : sent % 2 ? 'hunter' : 'skitter') :
      sent === 0 ? 'brute' : sent % 3 ? 'hunter' : 'skitter';
    const a = spawnAlien(type, x, y, false, true);
    if (!a) break; // the hard population cap still wins on a crowded map
    a.emerge = 0; a.rally = target; a.push = push;
  }
  const heading = sent ? ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'][(Math.round(lanes[0].angle * 8 / TAU) + 8) % 8] : '';
  pad.push = push; pad.signal = ['','Infantry','Specialists','Heavy escort'][push] + (heading ? ' · ' + heading : ' · pad contested');
  return sent;
}

// Alarms mobilise units that can reach the defense before its timer runs out.
// No defenders teleport, and a cleared outpost stays clear.
function spawnGroup(cx, cy, n, seconds = Infinity) {
  const count = Math.max(1, Math.round(n * G.diff.group));
  const distance = a => d2(a.x, a.y, cx, cy);
  const speed = G.diff.speed || 1;
  const nearby = G.aliens.filter(a => a.hp > 0 && !a.aggro && !a.rally && !a.under && !a.d.fly && !a.tut && !a.alpha && !a.prey && !a.lure &&
    distance(a) < Math.min(1400, a.d.speed * speed * seconds) ** 2);
  nearby.sort((a, b) => distance(a) - distance(b));
  const source = G.world.nests.filter(n => !n.dead && n.holes.some(h => !h.dead))
    .sort((a, b) => distance(a) - distance(b))[0];
  const maxDistance = Math.max(0, (seconds - 1) * 155 * speed - 100);
  let sent = 0;
  for (; sent < count; sent++) {
    let a = nearby[sent];
    if (!a && source && distance(source) <= maxDistance ** 2) {
      const type = groundType(), slow = distance(source) > ((seconds - 1) * ALIENS[type].speed * speed) ** 2;
      a = spawnGuard(source, slow ? 'hunter' : type, true);
    }
    if (!a) break;
    a.rally = { x: cx, y: cy };
  }
  return sent;
}

function spawnGuard(n, type, force = false) {
  const live = n.holes.filter(h => !h.dead), h = live[(Math.random() * live.length) | 0];
  const a = h && spawnAlien(type, h.x + rand(-4, 4), h.y + rand(-4, 4), false, force);
  if (a) {
    a.guard = n;
    if (n.fab) fabSpawned(n, h, a);
    else if (n.spire) spireSpawned(n, h, a);
    else burst(a.x, a.y, 6, '#5a4028', 60, 0.4, 3);
  }
  return a;
}
/* smaller reinforcements as hive nests die: 1 with all nests alive, 0.3 with none left */
function hiveFactor() { const n = G.world.nests.length; return n ? 0.3 + 0.7 * nestsLeft() / n : 1; }
function doneCount() { const w = G.world; if (w.main === 'blitz' || w.main === 'erad') return qmDone3(w); if (w.sabotage) return w.sabotage.done ? 3 : w.sabotage.active ? Math.floor(w.sabotage.hub.progress * 3) : w.sabotage.count; return w.main === 'evac' || w.main === 'demo' ? m2Done3(w) : w.main === 'cells' ? w.gen.cells : w.main === 'alpha' ? (w.alphaDead ? 3 : 0) : w.main === 'boss' ? (mainDone() ? 3 : 0) : w.terminals.filter(t => t.done).length; } // main objective progress out of 3
function nestsLeft() { return G.world.nests.filter(n => !n.dead).length; }

function checkObjectives() {
  if (G.range || G.tut) return;
  if (G.phase !== 'obj') return;
  frontCheck();
  // Count completed sites only, never partial progress or repeat checks.
  if (!G.detected && !G.tut) {
    const w = G.world;
    const primary = ['cells', 'alpha', 'evac', 'demo', 'sabotage'].includes(w.main) ? Number(mainDone()) : doneCount();
    G.quietObjectives = primary + w.nests.length - nestsLeft();
  }
  if (mainDone() && (nestsLeft() === 0 || G.world.nestFree)) { // nestFree: Eradication (06e), nests are optional
    G.phase = 'exfil';
    msg('Objectives complete. Go to extraction!', '#ffd23c');
    AU.play('done');
  }
}
function codeStr(c) { return c.split('').map(k => ARW[k]).join(''); }

function recoverSampleDrops(p) {
  for (let i = G.sampleDrops.length - 1; i >= 0; i--) { const sd = G.sampleDrops[i]; if (d2(p.x, p.y, sd.x, sd.y) < 28 * 28) { G.carried.c += sd.c; G.carried.r += sd.r; G.sampleDrops.splice(i, 1); msg('Samples recovered', '#7dff8a'); AU.play('pickup'); } }
}
function expireMessages(dt) {
  if (G.msgs) for (let i = G.msgs.length - 1; i >= 0; i--) { G.msgs[i].t -= dt; if (G.msgs[i].t <= 0) { G.msgs.splice(i, 1); G.msgDirty = true; } }
}
function updateMission(dt) {
  if (G.range) return rangeTick(dt);
  const w = G.world, p = G.player;
  const alive = !p.dead && p.dropT <= 0;
  G.time += dt;
  updateEnv(dt); // weather gusts, wind, flares (08b-daynight)
  if (typeof updateTerrain === 'function') updateTerrain(dt); // terrain patches, burning, chill, boosters (06e)
  if (G.tut) { expireMessages(dt); updateTutorial(dt); return; }
  if (!G.intro && G.result == null) { updateClock(dt); if (G.hz) updateHazard(dt); updateReinforce(dt); }
  if (keys.Tab && G.phase === 'obj' && !w.routes && !G.tut && !G.arcade) w.routes = planRecon(w);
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
      spawnGroup(t.x, t.y, (3 + lvlScale(G.level) * 1.5) * hiveFactor(), 14);
      AU.play('alarm');
    }
    const before = t.progress;
    t.progress = Math.min(1, t.progress + dt / 16);
    if (((before * 20) | 0) !== ((t.progress * 20) | 0)) AU.play('upload');
    if (before < 0.5 && t.progress >= 0.5) spawnGroup(t.x, t.y, (3 + lvlScale(G.level)) * hiveFactor(), 7);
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
    if (dd > 900 * 900 || d2(p.x, p.y, w.start.x, w.start.y) < 250 ** 2) continue;
    n.spawnT -= dt;
    if (n.spawnT <= 0) {
      n.spawnT = Math.max(2.5, 6 - lvlScale(G.level) * 0.4) * rand(0.8, 1.2) * G.diff.nest;
      spawnGuard(n, Math.random() < 0.15 + lvlScale(G.level) * 0.03 ? 'spitter' : 'skitter');
    }
  }
  // extraction
  if (G.extractT >= 0) {
    const before = G.extractT;
    G.extractT -= dt;
    // One push midway to approach, then a final push as the Heron arrives.
    if (before > 35 && G.extractT <= 35) extractionWave(2);
    if (before > 10 && G.extractT <= 10) extractionWave(3);
    if (G.extractT <= 10 && !G.shuttle) { G.shuttle = { t: 0, state: 'approach', board: 0, ramp: 0, x: w.extract.x - 1500, y: w.extract.y - 500, h: 600 }; msg('Heron on approach', '#ffd23c'); AU.play('heron', 0, w.extract.x, w.extract.y); }
    if (G.extractT <= 0) { G.extractT = -1; G.shuttle.state = 'wait'; msg('Heron landed. Board the ramp!', '#ffd23c'); }
  }
  if (G.shuttle) updateHeron(dt);
  updateObjectives(dt);
  updateBreaches(dt);
  updateMachines(dt); // Tithe drops, rockets, fabricators (04f-machines)
  updateCodas(dt); // Coda rifts, shields, spires (04h-coda)
  if (w.tower && !w.tower.dead && Math.random() < dt * 5) { const q = part(w.tower.x + 12 + rand(-6, 6), w.tower.y + brood25Y(w.tower, 122, -46), rand(-15, 15), -rand(20, 45), rand(1.5, 2.5), rand(5, 9), 'rgba(255,140,40,.35)', 0.97, 12); q.kind = 3; if (V25.on && brood25On()) q.gy = 0; }
  // patrols pick a new point when they reach theirs
  for (const pt of G.patrols) {
    if (pt.members.some(m => m.hp > 0 && (m.aggro || m.rally || m.inspectT > 0))) continue;
    const lead = pt.members.find(m => m.hp > 0); if (!lead) continue;
    if (d2(lead.x, lead.y, pt.wx, pt.wy) >= 80 * 80) continue;
    for (let k = 0; k < 10; k++) {
      const a = Math.random() * TAU, d = pt.site ? rand(350, 700) : rand(500, 900);
      const nx = clamp((pt.site ? pt.site.x : pt.wx) + Math.cos(a) * d, 200, w.W - 200);
      const ny = clamp((pt.site ? pt.site.y : pt.wy) + Math.sin(a) * d, 200, w.H - 200);
      if (G.phase === 'obj' && d2(nx, ny, w.start.x, w.start.y) < 650 ** 2) continue;
      if (freeSpot(nx, ny, 30) && lineOfSight(lead.x, lead.y, nx, ny)) { pt.wx = nx; pt.wy = ny; break; }
    }
  }
  // samples: walk over them; they're lost on death unless you recover the drop
  if (alive) {
    for (const sm of w.samples) if (!sm.taken && d2(p.x, p.y, sm.x, sm.y) < 24 * 24) { sm.taken = true; if (sm.rare) G.carried.r++; else G.carried.c++; msg(sm.rare ? '+1 rare sample' : '+1 sample', sm.rare ? '#ff9a3a' : '#7dff8a'); AU.play('pickup'); }
    recoverSampleDrops(p);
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
  campaignReserve();
  if (G.optDone && !G.detected && !G.tut) G.quietOptional = true;
  // messages expire
  expireMessages(dt);
}

/* the reinforcement budget recharges one at a time while you're below the maximum (not after the destroyer leaves) */
function reinforceTime() { return [150, 120, 90, 60][moduleLvl('bridge')] * G.diff.recover * (hasPerk('reinf') ? 0.9 : 1); }
function updateReinforce(dt) {
  if (G.arcade || G.elite || G.departed || G.lives >= G.maxLives) { G.reinfT = 0; return; }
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
let ORDERS_ON = false; // Major Orders are switched off: nothing counts, nothing is paid, no card shows
function orderTick(k, n) { if (ORDERS_ON && !G.range && !G.tut && SAVE.order && SAVE.order.k === k && n > 0) G.ord = (G.ord || 0) + n; }
function bankOrder() {
  const o = SAVE.order; G.orderDone = null;
  if (!ORDERS_ON || !o || !G.ord) return;
  o.prog = Math.min(o.goal, o.prog + G.ord);
  if (o.prog >= o.goal) { SAVE.samples.c += o.reward.c; SAVE.samples.r += o.reward.r; G.orderDone = { text: orderText(o), reward: o.reward }; SAVE.order = newOrder(o); }
}
/* mission timer: warnings at 5 and 1 minutes, then the destroyer leaves: no stratagems (extraction still works) and no reinforcements */
function updateClock(dt) {
  G.clock += dt;
  const left = missionLimit() - G.clock; // 06e: Blitz and Eradication run shorter
  if (left <= 300 && G.warned < 1) { G.warned = 1; msg('5 min to departure · stock up on supplies', '#ffd23c'); AU.play('alarm'); }
  if (left <= 60 && G.warned < 2) { G.warned = 2; msg(G.world.heart && !G.world.heart.dead && !G.charge ? '60 s left · deploy Sunder before departure!' : '60 s to departure · final resupply and reinforcement window', '#ff6b5a'); AU.play('alarm'); }
  if (left <= 0 && !G.departed) { G.departed = true; CM.ready = null; closeMenu(); msg('Destroyer gone · no call-ins or lives. Caches and extraction still work.', '#ff6b5a'); AU.play('lose'); }
}
/* planet hazards (G.hz.k): ion storms, meteor showers, tremors. Heat only changes stamina (updatePlayer). */
function updateHazard(dt) {
  const h = G.hz, p = G.player, alive = !p.dead && p.dropT <= 0;
  if (h.k === 'heat') return;
  if (typeof updateHazard2 === 'function' && updateHazard2(h, dt)) return; // fire whirls, acid rain, cryo geysers (06e)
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
        const gx = s.x + (V25.on ? 67 : 20), gy = V25.on ? s.y + 43 : s.y - s.h * 0.4, a = Math.atan2(t.y - gy, t.x - gx) + rand(-0.04, 0.04);
        const b = fireBullet(gx, gy, a, 1300, 32, 2, 0.6, null, '#ffcf5a'); if (b) { b.pen = 2; if (V25.on) pl25HeronShot(b, s, t); } if (G.world.h25) s25High(b, 30 + s.h);
        addLight(gx, gy, 120, '255,200,120', 0.06, 1);
        s.shots = (s.shots || 0) + 1; if (s.shots % 3 === 0) AU.play('mg');
      }
    }
  }
  if (s.state === 'wait') {
    s.h = 0; s.ramp = Math.min(1, s.ramp + dt / 0.6);
    const rx = e.x - 62 - 17, ry = e.y; // ramp centre
    const on = !p.dead && p.dropT <= 0 && !G.result && Math.abs(p.x - rx) < 24 && Math.abs(p.y - ry) < 20;
    if (on) { s.board += dt; if (s.board >= 1) { s.state = 'leave'; s.t = 0; G.result = 'win'; G.overT = 3; msg('Extracted!', '#7dff8a'); AU.play('done'); } }
    else s.board = 0;
  } else if (s.state === 'leave') { s.ramp = Math.max(0, s.ramp - dt * 2); s.h = s.t * s.t * 160; s.x = e.x + s.t * s.t * 220; }
}
// One award per category per successful deployment. Repeated alarms pay nothing.
function stealthBonus() {
  return (G.quietObjectives + Number(G.quietOptional)) * 10 + (G.takedowns ? 5 : 0) + (G.interruptions ? 5 : 0);
}
function endMission() {
  if (G.range) return;
  if (G.arcade) return Arcade.finish();
  if (G.settled || G.tut || (G.result !== 'win' && G.result !== 'lose')) return;
  G.settled = true;
  if (typeof glWarmSave === 'function') glWarmSave();
  const win = G.result === 'win';
  // a loss always comes from dying, which drops the carried samples on the ground: count those too
  let lostC = G.carried.c, lostR = G.carried.r;
  if (!win) for (const sd of G.sampleDrops) { lostC += sd.c; lostR += sd.r; }
  G.samples = win ? G.carried.c + G.carried.r : lostC + lostR;
  const bankBefore = SAVE.samples.c + SAVE.samples.r;
  const mult = Math.round((G.diff.pay || 1) * (1 + (G.modPay || 0) + vetPay()) * 100) / 100; // harder difficulty and modifiers pay more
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
  const xp = { base: win ? 150 : 40, kills: G.kills * 1.5, medal: win && G.medal === 'gold' ? 50 : 0, scale: G.diff.xp || (1 + 0.25 * G.diffIdx) };
  { // veteran XP: a win pays most, but a loss still counts; harder difficulty pays more
    const before = vetRank();
    G.stealthXP = win ? stealthBonus() : 0;
    G.xpGain = G.stealthXP + Math.round((xp.base + xp.kills + xp.medal + outXp()) * xp.scale);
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
  campaignBank(win, lostC, lostR, xp);
  G.receipt.total = SAVE.samples.c + SAVE.samples.r - bankBefore;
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
  opAfterMission(win); // 06e: operation progress and its end bonus (after the war map, which may move SAVE.level)
  saveGame();
  if (!G.daily && !G.range && !G.arcade) communityRecord(win ? 'win' : 'lose');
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
    if (!freeSpot(x, y, 16) || k < 18 && !lineOfSight(p.x, p.y, x, y)) continue; // not behind a rock: the lesson is to shoot it from here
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
  { text: () => 'Sprint: ' + (SAVE.controls.sprint ? 'tap' : 'hold') + ' <kbd>Shift</kbd>', done: t => t.sprint > 0.8 },
  { text: () => 'Dive: <kbd>C</kbd> while moving. Dodges bites and blasts', done: t => { if (G.player.diveT > 0) t.dived = true; return t.dived && G.player.diveT <= 0; } }, // once he is down: the next step places targets in sight of him
  { text: () => 'Aim with the mouse, <b>click</b> to shoot the 3 frozen aliens', start: t => { t.targets = [tutTarget(210, -1), tutTarget(240, 0), tutTarget(210, 1)].filter(Boolean); },
    done: t => t.targets.every(a => a.hp <= 0) },
  { text: () => 'Melee: <kbd>V</kbd> the alien next to you', start: t => { t.melee = 0; t.targets = [tutTarget(48, 0)].filter(Boolean); },
    done: t => { // it has to be a melee kill: shooting it brings a new one
      if (!t.targets.every(a => a.hp <= 0)) return false;
      if (t.melee > 0) return true;
      t.targets = [tutTarget(48, 0)].filter(Boolean); msg('Press V to melee it', '#ffd23c'); return !t.targets.length;
    } },
  { text: () => 'Reload: <kbd>R</kbd>', done: t => G.player.reloadT > 0 || t.reloaded || curWeapon().ammo === curWeapon().def.mag },
  { text: () => 'Grenade: <kbd>G</kbd> · hold it to aim', done: t => G.player.nades < t.nades0 },
  { text: () => { const c = tutCallin(); return 'Stratagem: ' + (SAVE.acc.sticky ? 'tap' : 'hold') + ' <kbd>Space</kbd>, type <span class="code">' + arrowsHtml(c.code) + '</span> (' + c.name + ')'; },
    start: () => { // loan a fresh non-offensive code even on a strike-only loadout
      G.active = [CALLIN_BY_ID.resupply, ...G.active.filter(c => c.id !== 'resupply')];
      G.cd.resupply = 0;
    }, done: () => !!G.menu.ready || G.beacons.length > 0 },
  { text: () => '<b>Click</b> to throw the beacon. Strikes hurt you too! If blocked, aim at open ground.', done: () => G.beacons.length > 0 || G.pods.length > 0 },
  { text: () => 'Supply cache: walk to the crate and press <kbd>E</kbd>', start: t => { const p = G.player; for (let k = 0; k < 12; k++) { const a = p.ang + k * 0.5, x = p.x + Math.cos(a) * 150, y = p.y + Math.sin(a) * 150; if (freeSpot(x, y, 24)) { t.cache = { x, y, open: false, rot: 0.2 }; G.world.caches.push(t.cache); break; } } },
    done: t => !t.cache || t.cache.open },
  { info: true, text: () => 'Stealth: bugs see far ahead but little behind, and not through rocks. Use <kbd>Alt</kbd> to sneak. A yellow <b>?</b> means one is getting suspicious; a red <b>!</b> means it saw you. Press <kbd>V</kbd> on a bug that has not noticed you for a silent takedown. Sprinting and gunfire give you away.' },
  { text: () => 'Stim: <kbd>F</kbd> heals and fixes hurt limbs &nbsp;·&nbsp; Switch weapon: <kbd>Q</kbd> &nbsp;·&nbsp; Backpack: <kbd>X</kbd> &nbsp;·&nbsp; Pause: <kbd>Esc</kbd><br><small>Backpacks (jump pack, guard dog, supply, shield) are stratagems too. Spend samples on ship modules between missions.</small>', info: true },
  { big: true, info: true, text: () => '<div class="tut-obj">' +
      tutorialObjectives(G.world) +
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
  // Neither practice kills nor a late airstrike can spill into the live drop.
  clearKeys();
  startMission(G.level); HUD.reset();
  G.intro = null; G.player.dropT = 0.65; G.player.inv = 2;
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
