/* ===================== extra objectives =====================
   Main objective rotation (w.main): 'uplink' (3 uplinks, 06-mission), 'cells' (carry 3 power cells to a generator, then hold it
   while it spins up) or 'alpha' (track and kill one big armoured brute that roams with a guard; a signal ping shows roughly where it is).
   Extra optionals (w.optional): 'eggs' (destroy an egg clutch before it hatches) and 'post' (plant a listening post
   near a nest without being hunted; reward: every bug shows on the minimap). Mission 1 is always uplinks. Placement uses its own RNG,
   so the seeded layout in genWorld never shifts. Nests stay on every map (hiveFactor and the breach pacing depend on them). */
const MAINS = ['uplink', 'cells', 'alpha', 'evac', 'demo']; // evac and demo: 06c-missions2.js
/* the main objective for a level: never the same as the level before */
function mainFor(level) {
  let m = 'uplink';
  for (let L = 2; L <= level; L++) { const q = typeof quickFor === 'function' ? quickFor(L, m) : null; if (q) { m = q; continue; } /* 06e: Blitz or Eradication */ const opts = MAINS.filter(x => x !== m && !((x === 'alpha' || x === 'demo') && factionFor(L) !== 'bugs') && !(x === 'evac' && factionFor(L) === CODA_ID)); /* no Cantor or brood heart on Tithe maps */ m = opts[(mulberry32((L * 7919) ^ 0x0b1ec7)() * opts.length) | 0]; }
  // One new slot per seven. Never alter the RNG choices for existing missions.
  if (typeof campBoss === 'function' && campBoss(level)) return 'boss';
  { const q = planMain(level); if (q) return q; } // 06f: the campaign plan; // 04f: the last world of each campaign path
  return level > 0 && level % 7 === 0 ? 'sabotage' : m;
}
function genObjectives(w, level) {
  const rnd = mulberry32((level * 40503) ^ 0x0b7ec7), W = w.W, H = w.H;
  w.main = (typeof opMainFor === 'function' && opMainFor(level)) || mainFor(level); // 06e: an operation picks its own mission chain
  const clear = (x, y, pad) => x > 200 && y > 200 && x < W - 200 && y < H - 200 &&
    !w.rocks.some(r => d2(x, y, r.x, r.y) < (r.r + pad) ** 2) && !w.pools.some(q => d2(x, y, q.x, q.y) < (q.r + pad) ** 2) && !w.maws.some(m => d2(x, y, m.x, m.y) < (m.r + pad) ** 2) && !w.props.some(o => d2(x, y, o.x, o.y) < (pad + 60) ** 2);
  const around = (cx, cy, lo, hi, pad) => {
    for (let i = 0; i < 300; i++) { const a = rnd() * TAU, d = lo + rnd() * (hi - lo), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; if (clear(x, y, pad)) return { x, y }; }
    return { x: clamp(cx + lo, 250, W - 250), y: cy };
  };
  const slots = w.terminals.slice();
  const plan = planFor(level), mod = mxMain(w); w.plan = plan;
  if (w.main === plan.main) w.nestNeed = plan.nests;
  w.exit = MX.by[plan.exit] ? plan.exit : 'heron';
  if (mod) { w.terminals = []; if (mod.gen) mod.gen(w, level, { rnd, clear, around, slots }); }
  else if (w.main === 'sabotage') genSabotage(w, slots, level);
  else if (w.main === 'cells') { // the generator takes the uplink spot nearest the middle, two cells the other two, the third sits by the farthest nest
    slots.sort((a, b) => d2(a.x, a.y, W / 2, H / 2) - d2(b.x, b.y, W / 2, H / 2));
    const g = slots[0];
    w.gen = { x: g.x, y: g.y, r: 85, cells: 0, spin: 0, active: false, done: false };
    const far = w.nests.slice().sort((a, b) => d2(b.x, b.y, g.x, g.y) - d2(a.x, a.y, g.x, g.y))[0];
    const c3 = far ? around(far.x, far.y, 200, 270, 30) : around(g.x, g.y, 900, 1300, 30);
    w.cells = [slots[1], slots[2], c3].map(s => ({ x: s.x, y: s.y, carried: false, delivered: false, cool: 0, touched: false }));
    w.terminals = [];
  } else if (w.main === 'alpha') { // the alpha starts at the uplink spot farthest from the landing zone
    slots.sort((a, b) => d2(b.x, b.y, w.start.x, w.start.y) - d2(a.x, a.y, w.start.x, w.start.y));
    w.den = { x: slots[0].x, y: slots[0].y };
    w.terminals = [];
  } else if (w.main === 'boss') { // the colossus waits at the uplink spot farthest from the landing zone (genColossus places it)
    slots.sort((a, b) => d2(b.x, b.y, w.start.x, w.start.y) - d2(a.x, a.y, w.start.x, w.start.y));
    w.den = { x: slots[0].x, y: slots[0].y };
    w.terminals = []; w.nestFree = true; // the giant is the job; nests are optional
  } else if (w.main === 'evac') genEvac(w, slots, rnd, clear, around); // 06c: the shelter, the route and the lifter pad
  else if (w.main === 'demo') genDemo(w, slots, rnd); // 06c: the brood heart
  else if (w.main === 'blitz' || w.main === 'erad') genQuick(w, slots, clear, level); // 06e: more nests, or the field camp
  // optionals: from mission 2, half the maps swap the tower / black box for one of the new ones (and power-cell maps never get the black box)
  let opt = w.optional;
  const swap = rnd() < 0.5;
  if (level >= 2 && (swap || (w.main === 'cells' && opt === 'blackbox') || (w.main === 'demo' && opt === 'tower'))) opt = rnd() < 0.5 ? 'eggs' : 'post';
  if (w.faction && w.faction !== 'bugs' && (opt === 'eggs' || opt === 'tower')) opt = 'post'; // Tithe maps: no brood farm or spore tower
  if (w.main === 'boss' && opt === 'tower') opt = 'post'; // no stratagem jammer on a boss world
  { const po = plan.opt; const mo = MX.by[po]; if (po && (mo && mo.kind === 'opt' && (!mo.fac || mo.fac.includes(w.faction || 'bugs')) || po === 'blackbox' && w.blackbox)) opt = po; } // 06f: the plan's side objective
  if (opt !== w.optional) { delete w.tower; delete w.blackbox; w.optional = opt; }
  const keys = () => [w.start, w.extract].concat(slots, w.nests, w.evac ? [w.evac.pad] : [], mxKeep(w).map(q => ({ x: q[0], y: q[1] })));
  const spot = (minStart, pad) => {
    for (let i = 0; i < 400; i++) {
      const x = 300 + rnd() * (W - 600), y = 300 + rnd() * (H - 600);
      if (d2(x, y, w.start.x, w.start.y) < minStart * minStart || d2(x, y, w.extract.x, w.extract.y) < 600 * 600) continue;
      if (keys().some(k => d2(x, y, k.x, k.y) < 420 * 420) || !clear(x, y, pad)) continue;
      return { x, y };
    }
    return around(W / 2, H / 2, 200, 500, pad);
  };
  if (opt === 'eggs') {
    const c = spot(1100, 70), eggs = [];
    for (let k = 0; k < 7; k++) { const a = k / 6 * TAU + rnd() * 0.5, d = k ? 28 + rnd() * 18 : 0; eggs.push({ x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d, r: 11 + rnd() * 3, ph: rnd() * TAU, hp: 90, dead: false }); }
    w.clutch = { x: c.x, y: c.y, eggs, hatchAt: 540 + rnd() * 240, warned: 0, done: false, hatched: false, touched: false };
  } else if (opt === 'post') {
    const n = w.nests[(rnd() * w.nests.length) | 0], c = around(n.x, n.y, 700, 820, 40); // outside the range where the nest sends out hunting bugs (650)
    w.post = { x: c.x, y: c.y, prog: 0, planting: false, done: false };
  }
  w.optMod = opt; { const m = MX.by[opt]; if (m && m.kind === 'opt' && m.gen) m.gen(w, level, { rnd, clear, around, spot, slots }); }
  genRoost(w, level, clear);
  genColossus(w, level, clear); // 04i: an optional giant from mission 6 (own RNG)
}

/* story lines for the new objectives (the Chorus campaign, 02b-story), shown like the uplink lines */
const RELAY_LINES = ['Oath Actual: "Warden script on the relay: it was built to answer the Chorus."', 'Varga: "Whoever built this heard the tone long before we did."', 'Oath Actual: "Last core. The relay is listening. I recommend we let it."'];
function storyLine(t) { if (t) (G.storyQ = G.storyQ || []).push({ t, at: (G.time || 0) + 1.8 }); } // shown by updateMission on the game clock

/* runtime setup, called at the end of startMission */
function objStart() {
  const w = G.world;
  G.carryWas = false; G.player.carrySwap = null;
  G.alpha = null; G.alphaPing = null; G.alphaPingT = 3; G.alphaSeen = G.alphaLost = false; G.intel = false;
  roostStart(w); // first: its flock fills the room startMission kept for it under the idle cap
  if (w.main === 'alpha') spawnAlphaPack(w);
  m2Start(w); // 06c: evac and brood heart (after the Belfry flock, whose spawns respect the idle cap)
  poiStart(w); // 06d: points of interest
  coloStart(w); // 04i: the colossus (if this map has one)
  outStart(w); // 06e: enemy installations
  qmStart(w); // 06e: Eradication camp, Blitz message
  mxStart(w); // 06f: mission modules
}
function spawnAlphaPack(w) {
  const pt = { wx: w.den.x, wy: w.den.y, members: [] };
  const a = spawnAlien('brute', w.den.x, w.den.y, false, true);
  if (!a) return;
  a.alpha = true; a.songNext = false; a.open = false; a.emerge = 0; a.r = 34; a.hp = a.max = a.hp * Math.min(9, 4.5 + G.level * 0.5); a.patrol = pt; a.offX = 0; a.offY = 0; pt.members.push(a);
  const n = 4 + Math.min(3, (G.level / 3) | 0);
  for (let i = 0; i < n; i++) {
    const g = spawnAlien(i % 2 ? 'hunter' : alienType(), w.den.x + rand(-60, 60), w.den.y + rand(-60, 60), false, true);
    if (g) { g.emerge = 0; g.patrol = pt; g.offX = rand(-55, 55); g.offY = rand(-55, 55); pushOut(g, g.r); pt.members.push(g); }
  }
  G.patrols.push(pt); G.alpha = a;
}
function mainDone() {
  const w = G.world;
  { const m = mxMain(w); if (m) return !!m.done(w); }
  if (w.sabotage) return w.sabotage.done;
  if (w.main === 'cells') return w.gen.done;
  if (w.main === 'alpha') return !!w.alphaDead;
  if (w.main === 'boss') return !!(w.colo && w.colo.dead);
  if (w.main === 'evac' || w.main === 'demo') return m2MainDone(w);
  if (w.main === 'blitz' || w.main === 'erad') return qmMainDone(w); // 06e
  return w.terminals.every(t => t.done);
}
/* what the soldier is carrying with both hands (black box or a power cell), or null */
function carrying() {
  const w = G.world;
  if (w.blackbox && w.blackbox.carried) return w.blackbox;
  if (w.cells) for (const c of w.cells) if (c.carried) return c;
  return poiCarried() || mxAny('carried', w); // 06d: a battery shell; 06f
}
function dropCarried(p, cool) {
  const c = carrying(); if (!c) return false;
  c.carried = false; c.dropped = true; Object.assign(c, missionSpot(G.world, p.x, p.y)); if (cool) c.cool = 1;
  return true;
}
/* E near the listening post starts planting it */
function objInteract(p) {
  if (circuitInteract(p)) return true;
  if (m2Interact(p)) return true; // 06c: shelter console, Sunder Charge
  if (qmInteract(p)) return true; // 06e: camp crate
  if (poiInteract(p)) return true; // 06d: mast, wreck, strongbox
  if (mxAny('interact', G.world, p)) return true; // 06f
  if (outInteract(p)) return true; // 06e: tower console, supply crate, demolition charge
  const po = G.world.post;
  if (po && !po.done && !po.planting && d2(p.x, p.y, po.x, po.y) < 40 * 40) { po.planting = true; po.prog = 0; msg('Planting the listening post: stay unseen', '#9fd0ff'); AU.play('beep', 0); return true; }
  return false;
}

function updateObjectives(dt) {
  const w = G.world, p = G.player, alive = !p.dead && p.dropT <= 0;
  const L = lvlScale(G.level);
  if (w.sabotage) updateCircuit(w, dt, alive);
  // power cells and the generator
  if (w.main === 'cells' && G.phase === 'obj') {
    const g = w.gen;
    checkCoreDrops(w, dt);
    if (V25.on) solidRing(g.x, g.y, 34); // a standing tower in 2.5D: nobody walks through it
    for (const c of w.cells) {
      if (c.delivered) continue;
      if (c.cool) c.cool = Math.max(0, c.cool - dt);
      if (c.carried) {
        c.x = p.x; c.y = p.y;
        if (d2(p.x, p.y, g.x, g.y) < g.r * g.r) {
          c.carried = false; c.delivered = true; c.x = g.x; c.y = g.y; g.cells++;
          msg(g.cells < 3 ? 'Warden core installed (' + g.cells + '/3)' : 'All Warden cores installed', '#4fc3ff'); AU.play('done'); storyLine(RELAY_LINES[g.cells - 1]);
          if (g.cells < 3) { grantBonus('napalm2', 2); spawnGroup(g.x, g.y, (2 + L * 0.6) * hiveFactor()); }
        }
      } else if (alive && !p.mech && !p.car && !carrying() && p.diveT <= 0 && p.ragT <= 0 && !c.cool && d2(p.x, p.y, c.x, c.y) < 28 * 28) {
        c.carried = true; msg('Warden core picked up: carry it to the relay (E to drop)', '#ffd23c'); AU.play('pickup');
        if (!c.touched) { c.touched = true; spawnGroup(c.x, c.y, (2 + L * 0.8) * hiveFactor()); } // the bugs feel it move
      }
    }
    if (g.cells >= 3 && !g.done) {
      const inside = alive && d2(p.x, p.y, g.x, g.y) < 150 * 150;
      g.inside = inside;
      if (!g.active) { g.active = true; msg('The relay is waking: hold the area', '#4fc3ff'); AU.play('alarm'); spawnGroup(g.x, g.y, (3 + L * 1.5) * hiveFactor(), 17); }
      if (inside) {
        const before = g.spin; g.spin = Math.min(1, g.spin + dt / 20);
        if (((before * 20) | 0) !== ((g.spin * 20) | 0)) AU.play('upload');
        if (before < 0.5 && g.spin >= 0.5) spawnGroup(g.x, g.y, (3 + L) * hiveFactor(), 9);
      }
      if (g.spin >= 1) { g.done = true; msg('Warden relay online', '#4fc3ff'); storyLine('Oath Actual: "The relay is answering the Chorus. In a voice I do not know."'); grantBonus('nuke', 1); AU.play('done'); checkObjectives(); }
    }
  }
  // the alpha: signal pings until you get close, a roar for help at half health, samples when it dies
  if (w.main === 'alpha' && !w.alphaDead) {
    const a = G.alpha;
    if (!a || a.hp <= 0) alphaDown(a);
    else {
      const d = Math.hypot(a.x - p.x, a.y - p.y);
      if (!G.alphaSeen && alive && d < 600) { G.alphaSeen = true; msg('Cantor located: kill it!', '#ff6a3a'); AU.play('roar'); grantBonus('napalm2', 2); }
      const contact = alive && d < 600 && lineOfSight(p.x, p.y, a.x, a.y);
      if (G.alphaSeen && !G.alphaLost && !contact) {
        G.alphaLost = true; G.alphaPingT = 0;
      } else if (G.alphaLost && contact) { G.alphaLost = false; G.alphaPing = null; }
      if (!G.alphaSeen || G.alphaLost) {
        G.alphaPingT -= dt;
        if (G.alphaPingT <= 0) {
          G.alphaPingT = G.alphaSeen ? 4 : 12;
          const r = G.alphaSeen ? 85 : clamp(d * 0.22, 90, 420), oa = Math.random() * TAU, od = Math.random() * r * 0.7;
          G.alphaPing = { x: clamp(a.x + Math.cos(oa) * od, 10, w.W - 10), y: clamp(a.y + Math.sin(oa) * od, 10, w.H - 10), r, t: 0 };
          AU.play('beep', 0);
        }
      }
      if (G.alphaPing) G.alphaPing.t += dt;
      if (!a.roared && a.hp < a.max * 0.5) { a.roared = true; spawnGroup(a.x, a.y, (4 + L) * hiveFactor()); msg('Cantor phase II · triple resonance!', '#ff6a3a'); }
    }
  }
  // egg clutch: hatches at a set mission time unless every egg is destroyed
  const cl = w.clutch;
  if (cl && !cl.done && !cl.hatched && !G.tut) {
    for (const f of G.fires) if (d2(f.x, f.y, cl.x, cl.y) < (f.r + 60) ** 2) damageEggs(f.x, f.y, f.r, 60 * dt, true);
    const left = cl.hatchAt - (G.clock || 0);
    if (left <= 120 && cl.warned < 1) { cl.warned = 1; msg('The brood farm hatches in 2 minutes', '#c8ff6a'); }
    if (left <= 30 && cl.warned < 2) { cl.warned = 2; msg('The brood farm is about to hatch!', '#c8ff6a'); AU.play('alarm'); }
    if (left <= 0 && !cl.done) {
      cl.hatched = true;
      for (const e of cl.eggs) if (!e.dead) { e.dead = true; spawnAlien('skitter', e.x, e.y, false); burst(e.x, e.y, 10, '#b8e05a', 120, 0.6, 3); }
      msg('The brood farm hatched', '#ff9a3a');
    }
  }
  // listening post: plant it (6 s) without a hunting bug close by
  const po = w.post;
  if (po && po.planting && !po.done) {
    let why = null;
    if (!alive || d2(p.x, p.y, po.x, po.y) > 50 * 50) why = 'Planting interrupted';
    else for (const a of G.aliens) if (a.aggro && a.hp > 0 && d2(a.x, a.y, p.x, p.y) < 450 * 450) { why = 'Spotted: planting interrupted'; break; }
    if (why) { po.planting = false; po.prog = 0; msg(why, '#ff9a6a'); }
    else {
      const before = po.prog; po.prog = Math.min(1, po.prog + dt / 6);
      if (((before * 10) | 0) !== ((po.prog * 10) | 0)) AU.play('upload');
      if (po.prog >= 1) { po.done = true; po.planting = false; G.optDone = true; G.intel = true; G.carried.c += 2; msg('Listening post online: Oath Actual tracks every bug (+2 samples)', '#7dff8a'); AU.play('sting'); storyLine('Oath Actual: "I can hear all of them now. I wish I could not."'); }
    }
  }
  updateMissions2(dt, alive); // 06c
  updatePoi(dt, alive); // 06d
  updateOutposts(dt, alive); // 06e
  updateQuick(dt, alive); // 06e
  updateRoost(dt, alive);
  updateColossi(dt); // 04i
  mxUpdate(w, dt, alive); // 06f
  carryHands(p);
}
/* picking up a core, the black box or a shell draws the sidearm (one-handed, so you can still shoot); putting it down goes back to the gun you had */
function carryHands(p) {
  const held = !!carrying() && !p.dead && !p.mech && !p.car && !p.emp;
  if (p.dead) p.carrySwap = null;
  if (held && !G.carryWas) {
    const w = curWeapon();
    if (w && !w.def.oneHand && p.weapons[2]) { p.carrySwap = p.cur; swapWeapon(2); msg('Sidearm drawn: it fires one-handed', '#ffd23c'); }
  } else if (!held && G.carryWas && p.carrySwap != null) {
    if (p.cur === 2 && p.weapons[p.carrySwap]) swapWeapon(p.carrySwap);
    p.carrySwap = null;
  }
  G.carryWas = held;
}
function alphaDown(a) {
  const w = G.world;
  if (w.alphaDead || w.main !== 'alpha') return;
  w.alphaDead = true;
  G.radarT = Math.max(G.radarT, 45);
  const x = a ? a.x : w.den.x, y = a ? a.y : w.den.y;
  w.samples.push({ x: x + 14, y, rare: true, taken: false }, { x: x - 14, y: y + 8, rare: false, taken: false }, { x, y: y - 16, rare: false, taken: false });
  G.booms.push({ x, y, r: 110, t: 0, max: 0.8 }); burst(x, y, 40, '#ff6a3a', 220, 1, 5); G.shake = Math.max(G.shake, 12);
  msg('Cantor down · samples dropped · Echo sweep 45 s', '#ff6a3a'); AU.play('sting'); storyLine('Varga: "One voice fewer. The Chorus will notice the gap."');
  if (G.phase === 'obj') grantBonus('nuke', 1);
  checkObjectives();
}
/* eggs: explosions, fire and bullets pop them */
function damageEggs(x, y, r, dmg, quiet) {
  const cl = G.world.clutch; if (!cl || cl.done || cl.hatched || d2(x, y, cl.x, cl.y) > (r + 70) ** 2) return false;
  let hit = false;
  for (const e of cl.eggs) {
    if (e.dead || d2(x, y, e.x, e.y) > (r + e.r) ** 2) continue;
    hit = true; e.hp -= dmg; e.flash = 0.08;
    if (e.hp <= 0) { e.dead = true; burst(e.x, e.y, 14, '#b8e05a', 140, 0.6, 3); decal(e.x, e.y, 16, 'rgba(150,200,60,.45)', 1); AU.play('die', 0, e.x, e.y); }
  }
  if (hit && !cl.touched) { cl.touched = true; spawnGroup(cl.x, cl.y, (2 + lvlScale(G.level) * 0.6) * hiveFactor()); }
  if (hit && cl.eggs.every(e => e.dead)) { cl.done = true; G.optDone = true; G.carried.c += 2; G.carried.r += 1; msg('Brood farm destroyed (+2 samples, +1 rare)', '#7dff8a'); AU.play('sting'); storyLine('Varga: "Tollmen bait, burned. Put it on their invoice."'); }
  return hit && !quiet;
}
function bulletEgg(b) {
  const cl = G.world.clutch; if (!cl || cl.done || cl.hatched || d2(b.x, b.y, cl.x, cl.y) > 70 * 70) return false;
  for (const e of cl.eggs) if (!e.dead && d2(b.x, b.y, e.x, e.y) < e.r * e.r) { damageEggs(e.x, e.y, 0, b.dmg); return true; }
  return false;
}

/* ---------- HUD text ---------- */
function mainCards(card, pips) {
  const w = G.world;
  const op = opCard(card); // 06e: operation progress on top
  { const m = mxMain(w); if (m) return op + m.cards(w, card, pips); }
  if (w.sabotage) return op + circuitCards(w.sabotage, card);
  if (w.main === 'blitz' || w.main === 'erad') return op + qmCards(card);
  if (w.main === 'evac' || w.main === 'demo') return op + m2Cards(card, pips);
  if (w.main === 'cells') {
    const g = w.gen, c = carrying(), held = c && c !== w.blackbox && !c.shell;
    let h = op + card('b' + (g.done ? ' ok' : ''), 'WAKE THE RELAY', g.cells + '/3', held ? 'Carry the core to the relay' : pips(g.cells, 3));
    if (g.active && !g.done) h += card('b sub up', 'RELAY WAKING', Math.floor(g.spin * 100) + '%', g.inside ? 'Hold the perimeter' : 'Paused · return to resume', g.spin);
    return h;
  }
  if (w.main === 'alpha') {
    const a = G.alpha;
    if (w.alphaDead) return op + card('o ok', 'KILL THE CANTOR', '✔');
    return op + card('o', 'KILL THE CANTOR', '', G.alphaLost ? 'Contact lost · follow the 4 s pulse' : G.alphaSeen ? 'Flank it · core opens after attacks' : 'Follow its song on the map', G.alphaSeen && a ? a.hp / a.max : null);
  }
  if (w.main === 'boss') return op + bossCard(card);
  const done = doneCount();
  let h = op + card('b' + (done === 3 ? ' ok' : ''), 'UPLOAD DATA', done + '/3', pips(done, 3));
  for (const t of w.terminals) if (t.inside && !t.done && t.unlocked) h += card('b sub up', 'UPLOADING ' + t.label, Math.floor(t.progress * 100) + '%', '', t.progress);
  const paused = w.terminals.filter(o => !o.done && !o.inside && o.progress > 0);
  if (paused.length) h += card('b sub', 'PAUSED · RETURN TO RESUME', '', paused.map(t => t.label + ' ' + Math.floor(t.progress * 100) + '%').join(' · '));
  return h;
}
function extraOptCard(card) {
  const w = G.world;
  { const m = MX.by[w.optional]; if (m && m.kind === 'opt') return m.cards ? m.cards(w, card) : ''; }
  if (w.clutch) { const cl = w.clutch, left = cl.hatchAt - (G.clock || 0); return card('g opt' + (cl.done ? ' ok' : ''), 'BROOD FARM', cl.done ? '✔' : cl.hatched ? '✖' : fmtTime(Math.max(0, Math.ceil(left))), cl.hatched ? 'Hatched' : ''); }
  if (w.post) { const po = w.post; return card('b opt' + (po.done ? ' ok' : ''), 'LISTENING POST', po.done ? '✔' : po.planting ? Math.floor(po.prog * 100) + '%' : '', po.planting ? '' : 'Plant it unseen · E', po.planting ? po.prog : null); }
  return '';
}
function mainShort() { // tactical map header
  const w = G.world;
  { const m = mxMain(w); if (m) return m.short(w); }
  if (w.sabotage) return w.sabotage.done ? 'GRID OFFLINE' : w.sabotage.active ? 'OVERRIDE ' + Math.floor(w.sabotage.hub.progress * 100) + '%' : 'FUSES ' + w.sabotage.count + '/2';
  if (w.main === 'evac' || w.main === 'demo') return m2Short();
  if (w.main === 'blitz' || w.main === 'erad') return qmShort(); // 06e
  if (w.main === 'cells') return 'CORES ' + w.gen.cells + '/3';
  if (w.main === 'alpha') return 'CANTOR ' + (w.alphaDead ? '✓' : 'AT LARGE');
  if (w.main === 'boss') return bossName(w).toUpperCase() + ' ' + (mainDone() ? '✓' : 'ALIVE');
  return 'UPLINKS ' + doneCount() + '/3';
}
function mainStat() { // pause screen tile: [label, value]
  const w = G.world;
  { const m = mxMain(w); if (m) return m.stat(w); }
  if (w.sabotage) return ['Sabotage', mainShort()];
  if (w.main === 'evac' || w.main === 'demo') return m2Stat();
  if (w.main === 'blitz' || w.main === 'erad') return qmStat(); // 06e
  if (w.main === 'cells') return ['Cores', w.gen.cells + '/3'];
  if (w.main === 'alpha') return ['Cantor', w.alphaDead ? 'DOWN' : 'ALIVE'];
  if (w.main === 'boss') return [bossName(w), mainDone() ? 'DOWN' : 'ALIVE'];
  return ['Uplinks', doneCount() + '/3'];
}
function mainBrief(objRow) {
  const w = G.world;
  { const m = mxMain(w); if (m) return m.brief(w, objRow); }
  if (w.sabotage) return objRow('b', 'relay', 'Sabotage · Dead Circuit', 'Cut both fuses unseen or defend the override hub for 24 s');
  if (w.main === 'evac' || w.main === 'demo') return m2Brief(objRow);
  if (w.main === 'blitz' || w.main === 'erad') return qmBrief(objRow); // 06e
  if (w.main === 'cells') return objRow('b', 'relay', 'Warden relay', 'Carry 3 cores with a sidearm, then defend the relay');
  if (w.main === 'alpha') return objRow('o', 'cantor', 'The Cantor', 'Follow its song on the map and target its back');
  if (w.main === 'boss') return bossBrief(objRow);
  return objRow('b', 'uplink', '3 Uplinks', 'Enter each code and hold for 16 s');
}
function optBrief(objRow) {
  const w = G.world;
  { const m = MX.by[w.optional]; if (m && m.kind === 'opt') return m.brief ? m.brief(w, objRow) : ''; }
  if (w.optional === 'tower') return objRow('o opt', 'tower', 'Spore tower', 'Destroy the jammer with explosives or heavy rounds', 'Optional');
  if (w.optional === 'eggs') return objRow('g opt', 'eggs', 'Brood farm', 'Destroy the eggs before they hatch', 'Optional');
  if (w.optional === 'post') return objRow('b opt', 'post', 'Listening post', 'Plant near a nest undetected to track enemies', 'Optional');
  return objRow('y opt', 'blackbox', 'Black box', 'Carry to the landing pad', 'Optional');
}

/* ---------- markers: [x, y, colour, label, compass priority] for the minimap, tactical map, edge markers and compass ---------- */
function objPoints() {
  const w = G.world, out = [];
  if (G.phase === 'obj') {
    if (w.sabotage) circuitPoints(w.sabotage, out);
    if (w.main === 'cells') {
      const g = w.gen;
      if (!g.done) out.push([g.x, g.y, '#4fc3ff', 'WARDEN RELAY', 2, 'gen']);
      for (const c of w.cells) if (!c.delivered && !c.carried) out.push([c.x, c.y, '#5affc8', c.dropped ? 'RECOVER CORE' : 'WARDEN CORE', 2, 'cell']);
    }
    if (w.main === 'alpha' && !w.alphaDead) {
      if (G.alphaSeen && !G.alphaLost && G.alpha) out.push([G.alpha.x, G.alpha.y, '#ff4a2a', 'CANTOR', 2, 'alpha']);
      else if (G.alphaPing) out.push([G.alphaPing.x, G.alphaPing.y, '#ff6a3a', 'CHORUS SIGNAL', 2, 'ping']);
    }
  }
  m2Points(out); // 06c
  for (const q of w.pois || []) if (q.k === 'mast' && !q.done) out.push([q.x, q.y, POI_DEF.mast.col, 'RADAR TOWER', 1, 'radar']); // 06d: on the compass and the screen edge until it's online (poiMini/poiTactical draw its glyph)
  qmPoints(out); // 06e: the field camp
  const cl = w.clutch; if (cl && !cl.done && !cl.hatched) out.push([cl.x, cl.y, '#c8ff6a', 'BROOD FARM', 1, 'eggs']);
  const po = w.post; if (po && !po.done) out.push([po.x, po.y, '#9fd0ff', 'LISTENING POST', 1, 'post']);
  const ro = w.roost; if (ro && !ro.dead) out.push([ro.x, ro.y, '#ff8a5a', 'BELFRY', 1, 'roost']);
  coloPoints(out); // 04i
  mxRun('points', w, out); // 06f
  outPoints(out); // 06e: found enemy sites (glyphs drawn by outMini / outTactical)
  return out;
}
function objMini(c, k, pulse) {
  const pg = G.alphaPing;
  if (G.world.main === 'alpha' && !G.world.alphaDead && (!G.alphaSeen || G.alphaLost) && pg) { const f = clamp(pg.t / (G.alphaLost ? 4 : 12), 0, 1); c.strokeStyle = 'rgba(255,106,58,' + (0.9 - f * 0.6) + ')'; c.lineWidth = 1.2; c.beginPath(); c.arc(pg.x * k, pg.y * k, Math.max(3, pg.r * k), 0, TAU); c.stroke(); }
  m2Mini(c, k, pulse); // 06c: colonists, the evac route, the blast zone
  poiMini(c, k, pulse); // 06d: sites (? until found), scanned caches and samples
  outMini(c, k, pulse); // 06e
  mxRun('mini', G.world, c, k, pulse); // 06f
  for (const q of objPoints()) {
    if (q[5] === 'ping' || q[5] === 'radar' || q[5] === 'out') continue;
    const x = q[0] * k, y = q[1] * k; c.fillStyle = q[2];
    if (q[5] === 'gen') { c.fillRect(x - 4.5, y - 4.5, 9, 9); c.strokeStyle = 'rgba(79,195,255,' + (0.25 + 0.5 * pulse) + ')'; c.lineWidth = 1; c.strokeRect(x - 6 - pulse * 2, y - 6 - pulse * 2, 12 + pulse * 4, 12 + pulse * 4); }
    else if (q[5] === 'alpha' || (q[5] === 'colo' && q[4] > 1)) { c.beginPath(); c.arc(x, y, 3.5 + pulse, 0, TAU); c.fill(); }
    else { c.beginPath(); c.arc(x, y, 2.6, 0, TAU); c.fill(); }
  }
}
function objTactical(c, ox, oy, k, label, pulse) {
  const pg = G.alphaPing;
  if (G.world.main === 'alpha' && !G.world.alphaDead && (!G.alphaSeen || G.alphaLost) && pg) { const f = clamp(pg.t / (G.alphaLost ? 4 : 12), 0, 1); c.strokeStyle = 'rgba(255,106,58,' + (0.9 - f * 0.6) + ')'; c.lineWidth = 2; c.setLineDash([6, 5]); c.beginPath(); c.arc(ox + pg.x * k, oy + pg.y * k, Math.max(6, pg.r * k), 0, TAU); c.stroke(); c.setLineDash([]); }
  for (const q of objPoints()) {
    if (q[5] === 'radar' || q[5] === 'out') continue; // poiTactical and 06e draw their own
    const x = ox + q[0] * k, y = oy + q[1] * k;
    c.fillStyle = q[2];
    if (q[5] === 'gen') c.fillRect(x - 6, y - 6, 12, 12);
    else if (q[5] !== 'ping') { c.beginPath(); c.arc(x, y, q[5] === 'alpha' ? 7 : 5, 0, TAU); c.fill(); }
    label(q[3] + (q[5] === 'gen' ? ' ' + G.world.gen.cells + '/3' : ''), x, y - 12, q[2]);
  }
  poiTactical(c, ox, oy, k, label, pulse); // 06d
  outTactical(c, ox, oy, k, label, pulse); // 06e
  mxRun('tactical', G.world, c, ox, oy, k, label, pulse); // 06f
}

/* ---------- world drawing (under the bugs) ---------- */
function drawObjectives(vis) {
  const w = G.world, p = G.player, t = G.t;
  ctx.textAlign = 'center'; ctx.font = '700 11px "Barlow Condensed", sans-serif';
  if (w.sabotage) drawCircuit(w.sabotage, vis);
  if (w.gen && vis(w.gen.x, w.gen.y, 160)) v25Put(drawGenerator, w.gen);
  if (w.cells) for (const c of w.cells) if (!c.carried && !c.delivered && vis(c.x, c.y, 30)) {
    if (V25.on) { v25Put(drawCore25, c); continue; } // 07p-mission25
    if (!paintCell(c.x, c.y, 1)) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(c.x + 3, c.y + 7, 10, 5, 0, 0, TAU); ctx.fill();
    drawCell(c.x, c.y, 1); }
    ctx.fillStyle = '#5affc8'; ctx.textAlign = 'center'; ctx.font = '700 11px "Barlow Condensed", sans-serif'; ctx.fillText(c.dropped ? 'RECOVER CORE' : 'WARDEN CORE', c.x, c.y - 18);
  }
  if (G.alpha && G.alpha.hp > 0 && vis(G.alpha.x, G.alpha.y, 80)) { // a red ring marks the alpha
    const a = G.alpha; ctx.strokeStyle = 'rgba(255,60,30,' + (0.45 + 0.25 * Math.sin(t * 4)) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(a.x, a.y, a.r + 12, 0, TAU); ctx.stroke();
  }
  const cl = w.clutch;
  if (cl && vis(cl.x, cl.y, 90)) {
    const b25 = V25.on && brood25Nest(cl); // 2.5D (07r-brood25)
    if (!b25) { ctx.fillStyle = 'rgba(60,70,20,.35)'; ctx.beginPath(); ctx.ellipse(cl.x, cl.y, 70, 58, 0, 0, TAU); ctx.fill(); }
    if (!(V25.on && pl25Hook(pl25Bait, cl))) { const bx = cl.x + 58, by = cl.y + 30; if (!paintObj('baitcrate', bx, by, 40, 32)) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(bx - 11, by - 6, 26, 18); ctx.fillStyle = '#5a4a32'; ctx.fillRect(bx - 13, by - 9, 26, 18); ctx.strokeStyle = '#2e2418'; ctx.lineWidth = 1.5; ctx.strokeRect(bx - 13, by - 9, 26, 18); ctx.strokeStyle = '#e0b040'; ctx.beginPath(); ctx.arc(bx, by, 5, 0, TAU); ctx.stroke(); } } // Tollmen bait crate with its toll seal
    for (const e of cl.eggs) {
      if (V25.on && brood25Egg(e, cl)) continue;
      if (paintEgg(e, t, cl)) { if (e.flash > 0) e.flash -= 1 / 60; continue; }
      if (e.dead) { ctx.fillStyle = 'rgba(120,150,60,.6)'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * 0.6, 0, TAU); ctx.fill(); continue; }
      const s = 1 + 0.06 * Math.sin(t * 3 + e.ph) * (cl.warned ? 2.5 : 1);
      ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#d8d2a0'; ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r * s, e.r * 1.2 * s, e.ph, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(70,60,30,.8)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = 'rgba(170,230,80,' + (0.35 + 0.25 * Math.sin(t * 4 + e.ph)) + ')'; ctx.beginPath(); ctx.ellipse(e.x, e.y, e.r * 0.45 * s, e.r * 0.6 * s, e.ph, 0, TAU); ctx.fill();
      if (e.flash > 0) e.flash -= 1 / 60;
    }
    if (!b25 && !cl.done && !cl.hatched && d2(p.x, p.y, cl.x, cl.y) < 300 * 300) { ctx.fillStyle = '#c8ff6a'; ctx.fillText('TOLLMEN BROOD FARM', cl.x, cl.y - 62); }
  }
  const po = w.post;
  if (V25.on && po && vis(po.x, po.y, 60)) v25Put(drawPost25, po); // 07p-mission25
  else if (po && vis(po.x, po.y, 60)) {
    const pp = paintPost(po); if (!pp) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(po.x + 3, po.y + 5, 12, 5, 0, 0, TAU); ctx.fill(); }
    if (po.done) { // planted spike with a little dish
      if (!pp) { ctx.fillStyle = '#3a4048'; ctx.fillRect(po.x - 2, po.y - 26, 4, 28); ctx.fillStyle = '#9aa4ae'; ctx.beginPath(); ctx.ellipse(po.x, po.y - 26, 9, 4, -0.3, 0, TAU); ctx.fill(); }
      ctx.fillStyle = Math.sin(t * 6) > 0 ? '#9fd0ff' : '#2a4a6a'; ctx.beginPath(); ctx.arc(po.x, po.y - 30, 2, 0, TAU); ctx.fill();
    } else { // the case on the ground
      if (!pp) { ctx.fillStyle = '#2c3238'; ctx.fillRect(po.x - 11, po.y - 6, 22, 12); ctx.fillStyle = '#9fd0ff'; ctx.fillRect(po.x - 11, po.y - 1, 22, 2); }
      if (po.planting) { ctx.strokeStyle = '#9fd0ff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(po.x, po.y, 26, -Math.PI / 2, -Math.PI / 2 + po.prog * TAU); ctx.stroke(); }
      const dd = d2(p.x, p.y, po.x, po.y);
      if (dd < 120 * 120) { ctx.fillStyle = '#9fd0ff'; ctx.fillText(po.planting ? 'PLANTING… STAY HIDDEN' : dd < 40 * 40 ? usePrompt() + ' PLANT LISTENING POST' : 'LISTENING POST', po.x, po.y - 16); }
    }
  }
  if (w.roost && vis(w.roost.x, w.roost.y - 60, 160)) v25Put(drawRoost, w.roost);
  drawMissions2(vis); // 06c
  drawPoi(vis); // 06d
  drawOutposts(vis); // 06e
  drawQuick(vis); // 06e
  mxRun('draw', w, vis); // 06f
}
function drawCell(x, y, s) {
  if (paintCell(x, y, s)) return;
  ctx.fillStyle = '#1c2228'; ctx.fillRect(x - 6 * s, y - 9 * s, 12 * s, 18 * s);
  ctx.fillStyle = 'rgba(90,255,200,' + (0.6 + 0.3 * Math.sin(G.t * 5)) + ')'; ctx.fillRect(x - 4 * s, y - 6 * s, 8 * s, 12 * s);
  ctx.fillStyle = '#c8ccd0'; ctx.fillRect(x - 7 * s, y - 10 * s, 14 * s, 3 * s); ctx.fillRect(x - 7 * s, y + 7 * s, 14 * s, 3 * s);
}
function drawGenerator(g) {
  if (V25.on && pl25Hook(pl25Relay, g)) return; // 2.5D (07p-mission25)
  const t = G.t, col = g.done ? '80,220,140' : '79,195,255', radius = g.active && !g.done ? 150 : g.r;
  ctx.strokeStyle = 'rgba(' + col + ',.35)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -t * 20;
  ctx.beginPath(); ctx.arc(g.x, g.y, radius, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  if (g.active && !g.done) { ctx.strokeStyle = 'rgb(' + col + ')'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(g.x, g.y, radius + 8, -Math.PI / 2, -Math.PI / 2 + g.spin * TAU); ctx.stroke(); }
  if (paintGenerator(g)) return;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(g.x + 5, g.y + 8, 40, 26, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#4c463c'; ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + Math.PI / 8; ctx.lineTo(g.x + Math.cos(a) * 34, g.y + Math.sin(a) * 28); } ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#26221c'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(' + col + ',.55)'; ctx.lineWidth = 1.5; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.4; ctx.beginPath(); ctx.moveTo(g.x + Math.cos(a) * 22, g.y + Math.sin(a) * 18); ctx.lineTo(g.x + Math.cos(a) * 29, g.y + Math.sin(a) * 24); ctx.stroke(); } // Warden glyphs
  ctx.fillStyle = '#5e574a'; ctx.beginPath(); ctx.arc(g.x, g.y - 4, 16, 0, TAU); ctx.fill();
  const spin = g.done ? t * 6 : g.active ? t * (1 + g.spin * 5) : 0; // turbine blades
  ctx.strokeStyle = g.done || g.active ? 'rgb(' + col + ')' : '#7a838c'; ctx.lineWidth = 3;
  for (let k = 0; k < 3; k++) { const a = spin + k / 3 * TAU; ctx.beginPath(); ctx.moveTo(g.x, g.y - 4); ctx.lineTo(g.x + Math.cos(a) * 13, g.y - 4 + Math.sin(a) * 13); ctx.stroke(); }
  for (let k = 0; k < 3; k++) { // sockets light up as cells go in
    const sx = g.x - 20 + k * 20, sy = g.y + 18;
    ctx.fillStyle = '#15191d'; ctx.fillRect(sx - 5, sy - 4, 10, 8);
    if (k < g.cells) { ctx.fillStyle = '#5affc8'; ctx.fillRect(sx - 3, sy - 2, 6, 4); }
  }
  if (d2(G.player.x, G.player.y, g.x, g.y) < 260 * 260) { ctx.fillStyle = 'rgb(' + col + ')'; ctx.textAlign = 'center'; ctx.font = '700 11px "Barlow Condensed", sans-serif'; ctx.fillText(g.done ? 'WARDEN RELAY ONLINE' : 'WARDEN RELAY ' + g.cells + '/3', g.x, g.y - 40); }
}
/* lights for renderLighting (08-fx): L = light map, E = glow map */
function objLights(L, E) {
  const w = G.world, t = G.t;
  if (w.gen) { const col = w.gen.done ? '80,230,150' : '80,190,255'; L(w.gen.x, w.gen.y, 170, col, 0.5); E(w.gen.x, w.gen.y - 4 + v25Lift(41), 14, col, w.gen.active || w.gen.done ? 0.9 : 0.3); }
  if (w.cells) for (const c of w.cells) if (!c.delivered && !c.carried) { L(c.x, c.y, 90, '90,255,200', 0.5); E(c.x, c.y + v25Lift(16), 9, '90,255,200', 0.8); }
  const cl = w.clutch; if (cl && !cl.done && !cl.hatched && !(V25.on && brood25Light('eggs', cl, L))) { L(cl.x, cl.y, 140, '170,230,80', 0.35 + 0.1 * Math.sin(t * 3)); E(cl.x, cl.y, 24, '170,230,80', 0.4); }
  const po = w.post; if (po) E(po.x, V25.on ? po.y + v25Lift(po.done ? 90 : 12) : po.y - (po.done ? 30 : 0), 6, '160,210,255', po.done ? (Math.sin(t * 6) > 0 ? 1 : 0.1) : 0.5);
  if (G.alpha && G.alpha.hp > 0) L(G.alpha.x, G.alpha.y, 110, '255,70,40', 0.35);
  m2Lights(L, E); // 06c
  poiLights(L, E); // 06d
  coloLights(L, E); // 04i
  outLights(L, E); // 06e
  qmLights(L, E); // 06e
  mxRun('lights', w, L, E); // 06f
  const ro = w.roost; if (ro && !ro.dead && !(V25.on && brood25Light('roost', ro, L))) { const pu = 0.75 + 0.25 * Math.sin(t * 2.6 + ro.ph); L(ro.x, ro.y - 40, 190, '255,120,70', 0.5 * pu); E(ro.x + 4, ro.y - 92, 18, '255,150,90', pu); E(ro.x - 6, ro.y - 52, 9, '255,130,70', 0.6 * pu); }
}

/* ---------- Belfry (w.roost): an optional spire from mission 3 on some maps. It keeps loosing Descants (flyers) while you are within
   900; only blasts and pen 3+ rounds hurt it. Its idle Descants loop round the spire top (a.home). Own RNG: the layout never shifts. ---------- */
const ROOST_R = 900;
function genRoost(w, level, clear) {
  if (w.faction && w.faction !== 'bugs') return; // no Belfry on Tithe maps
  const rnd = mulberry32((level * 26189) ^ 0x500575);
  if (level < 3 || rnd() > 0.45) return;
  const keys = [w.start, w.extract, w.tower, w.gen, w.den, w.clutch, w.post, w.evac, w.evac && w.evac.pad, w.heart].concat(w.terminals, w.cells || [], w.sabotage ? w.sabotage.nodes : [], w.nests, mxKeep(w).map(q => ({ x: q[0], y: q[1] }))).filter(Boolean);
  for (let i = 0; i < 400; i++) {
    const x = 300 + rnd() * (w.W - 600), y = 300 + rnd() * (w.H - 600);
    if (d2(x, y, w.start.x, w.start.y) < 1200 * 1200 || d2(x, y, w.extract.x, w.extract.y) < 700 * 700) continue;
    if (keys.some(k => d2(x, y, k.x, k.y) < 450 * 450) || !clear(x, y, 70)) continue;
    w.roost = { x, y, r: 30, hp: 1600, max: 1600, dead: false, ph: rnd() * TAU, spawnT: 2, seen: false, flash: 0 };
    return;
  }
}
function roostStart(w) {
  const ro = w.roost; if (!ro || ro.dead || G.tut) return;
  for (let i = 0; i < 4 && G.aliens.length < Math.round(G.maxAliens * 0.6); i++) { const a = spawnAlien('flyer', ro.x + rand(-60, 60), ro.y - 70 + rand(-40, 40), false, true); if (a) { a.emerge = 0; a.home = ro; a.hr = rand(45, 110); a.h = 60; } }
}
function updateRoost(dt, alive) {
  const ro = G.world.roost, p = G.player; if (!ro || ro.dead) return;
  ro.flash = Math.max(0, ro.flash - dt);
  const dd = d2(p.x, p.y, ro.x, ro.y);
  if (alive && dd < (ro.r + p.r) ** 2) { const d = Math.sqrt(dd) || 1; p.x = ro.x + (p.x - ro.x) / d * (ro.r + p.r); p.y = ro.y + (p.y - ro.y) / d * (ro.r + p.r); } // solid
  if (Math.random() < dt * 4) { const q = part(ro.x + 4 + rand(-8, 8), ro.y + brood25Y(ro, 164, -96), rand(-15, 15), -rand(20, 40), rand(1.5, 2.5), rand(4, 8), 'rgba(255,140,90,.3)', 0.97, 12); q.kind = 3; }
  if (!alive || G.tut || dd > ROOST_R * ROOST_R) return;
  if (!ro.seen) { ro.seen = true; msg('Belfry: it keeps loosing Descants. Blast it', '#ff8a5a'); storyLine('Oath Actual: "That spire is singing the high part. The flyers answer it."'); }
  ro.spawnT -= dt;
  if (ro.spawnT > 0) return;
  ro.spawnT = Math.max(3.5, 7 - lvlScale(G.level) * 0.25) * G.diff.wave;
  let n = 0; for (const a of G.aliens) if (a.home === ro && a.hp > 0) n++;
  if (n >= 4 + G.diffIdx) return; // Include unaware circling flyers in the limit.
  const a = spawnAlien('flyer', ro.x + 4, ro.y - 90, false);
  if (a) { a.home = ro; a.hr = rand(45, 110); a.h = 70; a.emerge = 0.3; a.stT = rand(1.5, 2.5); burst(ro.x + 4, ro.y + brood25Y(ro, 160, -90), 8, '#ffb08a', 90, 0.5, 2.5); AU.play('screech', 0, ro.x, ro.y); }
}
/* the spire is a capsule from its base up to its crown (where it is drawn) */
function roostHitAt(x, y, pad) {
  const ro = G.world.roost; if (!ro || ro.dead) return false;
  if (V25.on) return d2(x, y, ro.x, ro.y) < (ro.r * 0.9 + pad) ** 2; // the spire stands up there: only its foot is in the way
  const ty = clamp(y, ro.y - 85, ro.y), rr = (ro.r * (ty < ro.y - 40 ? 0.6 : 0.9)) + pad;
  return d2(x, y, ro.x + (ro.y - ty) * 0.06, ty) < rr * rr;
}
function bulletRoost(b) { // true if the bullet stops here
  if (!roostHitAt(b.x, b.y, 0)) return false;
  if (b.pen >= 3) damageRoost(b.dmg);
  else { sparkHit(b.x, b.y, b.vx, b.vy, 3, 'c'); if (b.from === 0) { AU.play('ping', 0, b.x, b.y); aimHit(null, 'bounce'); } }
  return true;
}
function roostBlast(x, y, r, dmg) {
  const ro = G.world.roost; if (!ro || ro.dead) return;
  const d = Math.sqrt(d2(x, y, ro.x, ro.y)); if (d < r + ro.r) damageRoost(dmg * (1 - 0.5 * d / (r + ro.r)));
}
function damageRoost(dmg) {
  const ro = G.world.roost; if (!ro || ro.dead) return;
  ro.hp -= dmg; ro.flash = 0.08;
  if (ro.hp > 0) return;
  ro.dead = true;
  G.booms.push({ x: ro.x, y: ro.y - 30, r: 120, t: 0, max: 0.8 }); burst(ro.x, ro.y - 50, 50, '#ff8a5a', 240, 1, 5); decal(ro.x, ro.y, 60, '', 4); G.shake = Math.max(G.shake, 10);
  for (let i = 0; i < 14; i++) { const q = part(ro.x + rand(-14, 14), ro.y - rand(10, 80), rand(-160, 160), rand(-160, 160), rand(0.9, 1.5), rand(2.5, 4), '#5a3a22', 0.97); q.kind = 1; q.h = 3; q.vh = rand(200, 420); } // chitin shards
  for (const a of G.aliens) if (a.home === ro && a.hp > 0) { a.home = null; a.aggro = true; } // the flock scatters onto you
  G.carried.c += 3; G.carried.r += 1;
  msg('Belfry down (+3 samples, +1 rare)', '#7dff8a'); AU.play('sting'); AU.play('bigboom', 0, ro.x, ro.y);
  storyLine('Varga: "Belfry is rubble. Enjoy the quiet while it lasts."');
}
function roostCard(card) {
  const ro = G.world.roost; if (!ro) return '';
  return card('o opt' + (ro.dead ? ' ok' : ''), 'BELFRY', ro.dead ? '✔' : '', '', !ro.dead && ro.hp < ro.max ? ro.hp / ro.max : null);
}
function roostBrief(objRow) {
  if (!G.world.roost) return '';
  return objRow('o opt', 'roost', 'Belfry', 'Stop Descants with explosives or penetration 3+', 'Optional');
}
function drawRoost(ro) {
  if (V25.on && brood25Hook(brood25Roost, ro)) return; // 2.5D (07r-brood25)
  if (paintRoost(ro)) return;
  const t = G.t, pu = 0.6 + 0.4 * Math.sin(t * 2.6 + ro.ph), lean = 0.06;
  ctx.drawImage(ART.mound, ro.x - 62, ro.y - 62, 124, 124);
  if (ro.dead) { // a broken stump
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(ro.x + 14, ro.y + 12, 30, 14, 0.4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3a2618'; ctx.beginPath(); ctx.moveTo(ro.x - 22, ro.y + 6); ctx.lineTo(ro.x - 14, ro.y - 22); ctx.lineTo(ro.x - 4, ro.y - 12); ctx.lineTo(ro.x + 6, ro.y - 28); ctx.lineTo(ro.x + 20, ro.y + 6); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(20,10,4,.8)'; ctx.lineWidth = 2; ctx.stroke(); return;
  }
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(ro.x + 44, ro.y + 30, 58, 18, 0.55, 0, TAU); ctx.fill(); // long shadow away from the light
  const H = 95, N = 9, fl = ro.flash > 0;
  for (let k = 0; k < N; k++) { // twisted chitin segments, narrowing toward the crown
    const f = k / (N - 1), y = ro.y - f * H, x = ro.x + f * H * lean + Math.sin(f * 5 + ro.ph) * 3, r = 26 * (1 - f * 0.72);
    const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.1, x, y, r * 1.1);
    g.addColorStop(0, fl ? '#fff' : k % 2 ? '#a07048' : '#b88458'); g.addColorStop(0.6, fl ? '#ffd8c0' : k % 2 ? '#6a4026' : '#7a4c2c'); g.addColorStop(1, '#2a160a');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.82, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(30,14,4,.65)'; ctx.lineWidth = 1.6; ctx.stroke();
    if (k % 2 === 0 && k > 0 && k < N - 1) for (let sd = -1; sd <= 1; sd += 2) { // rib spurs
      ctx.strokeStyle = '#d8b484'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(x + sd * r * 0.8, y); ctx.lineTo(x + sd * (r + 9), y - 7); ctx.stroke();
    }
    if (k === 3 || k === 5) { ctx.fillStyle = 'rgba(255,' + (140 + 40 * pu | 0) + ',90,' + (0.55 + 0.35 * pu) + ')'; ctx.beginPath(); ctx.ellipse(x - r * 0.3, y + r * 0.1, r * 0.28, r * 0.2, 0, 0, TAU); ctx.fill(); } // glowing vents
  }
  const cx = ro.x + H * lean + 4, cy = ro.y - H; // the crown: an open bell with a glowing throat
  ctx.fillStyle = '#4a2a16'; ctx.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + t * 0.3; ctx.lineTo(cx + Math.cos(a) * 16, cy + Math.sin(a) * 12); ctx.lineTo(cx + Math.cos(a + 0.45) * 9, cy + Math.sin(a + 0.45) * 7); } ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#1e0e06'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = fl ? '#fff' : 'rgba(255,' + (150 + 50 * pu | 0) + ',100,' + (0.75 + 0.25 * pu) + ')'; ctx.beginPath(); ctx.ellipse(cx, cy, 7 + pu * 2, 5 + pu * 1.5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,240,210,.85)'; ctx.beginPath(); ctx.arc(cx - 1.5, cy - 1.5, 2.4, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(40,20,10,.75)'; // far-off Descants wheeling high above the crown
  for (let k = 0; k < 6; k++) { const a = t * (0.8 + k * 0.07) + k * 1.05 + ro.ph, rr = 70 + (k % 3) * 22, x = cx + Math.cos(a) * rr, y = cy - 30 + Math.sin(a) * rr * 0.45, w = 5 + Math.abs(Math.sin(t * 14 + k)) * 3;
    ctx.beginPath(); ctx.moveTo(x - w, y - 2); ctx.quadraticCurveTo(x - w * 0.4, y - 3, x, y + 1); ctx.quadraticCurveTo(x + w * 0.4, y - 3, x + w, y - 2); ctx.quadraticCurveTo(x, y + 0.5, x - w, y - 2); ctx.fill(); }
  if (ro.hp < ro.max) bar(ro.x, ro.y - H - 30, 70, ro.hp / ro.max, '#ff8a5a');
  if (d2(G.player.x, G.player.y, ro.x, ro.y) < 700 * 700) { ctx.fillStyle = '#ff8a5a'; ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('BELFRY', ro.x, ro.y - H - 38); }
}
