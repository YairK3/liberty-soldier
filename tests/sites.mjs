// Sites (js/06h-sites.js): placement, every flow, the soldier dying in the middle, retry, nothing left over in the next mission.
//   node tests/sites.mjs [view]      view = 25d for the tilted one
import { game } from './harness.mjs';
import { missionPaths } from './mission-paths.mjs';
const view = process.argv[2] || '', g = await game({ freeze: true }); let failed = 0;
const check = (ok, name, more = '') => { if (!ok) failed++; console.log((ok ? '  ok    ' : '  FAIL  ') + name + (ok ? '' : ' ' + JSON.stringify(more))); };
try {
  const page = view ? await g.open('?view=' + view) : g.page;
  const gen = await page.evaluate(() => {
    const o = { same: [], count: [], mixes: [], gap: 1e9, water: [], near: [], far: [], mast: true };
    for (let L = 1; L <= 40; L++) {
      const w = genWorld(L), sig = w => JSON.stringify(w.sites.map(s => [s.k, s.x, s.y, s.ang, s.v, s.bits, s.mines, s.cell, s.trail]));
      if (sig(w) !== sig(genWorld(L))) o.same.push(L); if (w.sites.length !== sitePlan(L).sites.length) o.count.push([L, w.sites.length]);
      if (L <= 12) o.mixes.push(w.pois.map(q => q.k).concat(w.sites.map(s => s.k)).sort().join());
      const R = siteRoutes(w), P = sitePlan(L).sites;
      w.sites.forEach((s, i) => { for (const q of [w.start, w.extract, ...w.terminals, ...w.nests, ...w.pois, ...w.sites, w.gen, w.heart, w.camp].filter(q => q && q !== s)) o.gap = Math.min(o.gap, Math.hypot(q.x - s.x, q.y - s.y));
        if (w.pools.concat(w.maws).some(q => Math.hypot(q.x - s.x, q.y - s.y) < q.r + 40)) o.water.push([L, s.k]); const p = P.find(q => q[0] === s.k); if (L <= 12 && p) o[p[1]].push(Math.round(siteOff(R, s.x, s.y))); });
      if (w.pois.filter(q => q.k === 'mast').length !== 1) o.mast = false;
    }
    return o;
  });
  const avg = a => Math.round(a.reduce((x, y) => x + y, 0) / a.length);
  check(!gen.same.length && !gen.count.length, 'levels 1-40: every planned site is placed, the same each time', [gen.same, gen.count]);
  check(new Set(gen.mixes).size === 12 && gen.mast, 'the 12 missions have 12 different mixes, all with the radar tower', gen.mixes);
  check(gen.gap > 190 && !gen.water.length, 'sites keep clear of everything else (closest ' + Math.round(gen.gap) + ')', gen.water);
  check(avg(gen.near) < avg(gen.far), 'near sites lie ' + avg(gen.near) + ' off the walking lines on average, far ones ' + avg(gen.far));
  const paths = await page.evaluate(missionPaths, { from: 1, to: 24 }); check(!paths.bad.length, 'every site, cell, rack and stone can be walked to (' + paths.checks + ' checks)', paths.bad.slice(0, 5));

  const r = await page.evaluate(() => {
    const o = {}, D = STEP, step = (s, cb) => { for (let i = 0; i < s / D; i++) { if (cb) cb(i); simulationStep(D); } };
    const go = (kind, opt = {}) => { // the first campaign mission with this site, soldier on the spot, nobody else about
      const L = SITE_PLAN.findIndex(q => q.sites.some(s => s[0] === kind && (!opt.v || s[2] === opt.v))) + 1; startMission(L); G.state = 'play'; G.intro = null; G.tut = null; G.result = null; const p = G.player; p.dropT = p.climbT = 0; p.inv = 0; G.hz = null;
      if (!opt.keep) { for (const a of G.aliens) if (!a.asleep) a.hp = 0; G.patrols = []; } G.waveT = 1e9; return G.world.sites.find(s => s.k === kind); };
    const at = q => { const p = G.player; p.x = q.x; p.y = q.y; p.vx = p.vy = 0; p.h25x = null; p.dropT = p.climbT = p.reinforce = 0; p.dead = false; p.ragT = p.diveT = 0; buildAlienGrid(); }, calm = () => { const p = G.player; p.hp = 100; p.dead = false; for (const a of G.aliens) if (!a.asleep) a.hp = 0; };
    const die = () => { const p = G.player; p.hp = 1; p.inv = 0; p.jumpT = 0; hurtPlayer(500); step(9, () => { for (const a of G.aliens) if (!a.asleep) a.hp = 0; }); }, E = () => interact();
    { // outpost
      let s = go('outpost'); o.lane = true; for (let d = 330; d > 40; d -= 6) { const q = siteRel(s, d, 0); if (s.mines.some(m => Math.hypot(m.x - q.x, m.y - q.y) < 30)) o.lane = false; }
      const m = s.mines[0]; at(m); step(0.1); o.trip = m.t > 0 && m.on; at({ x: m.x + 300, y: m.y }); step(1); o.minegone = !m.on && G.player.hp === 100;
      at(siteRel(s, 40, 10)); E(); step(2, calm); o.fixing = s.on && s.prog > 0.25 && s.prog < 0.5; const f = s.prog; die(); o.fixKept = !s.done && s.prog >= f; at(siteRel(s, 40, 10)); step(6, calm); o.fixed = s.done && G.turrets.includes(s.tur);
      step(0.1); at({ x: s.x + 30, y: s.y }); if (!s.tur) return { dbg: [s.on, s.done, s.prog, s.spent, s.kit, d2(G.player.x, G.player.y, s.x, s.y) ** 0.5, G.player.dead] }; const am = s.tur.ammo; E(); o.packed = carrying() === s.kit && !G.turrets.length; at({ x: s.x + 600, y: s.y }); step(0.1); dropCarried(G.player, true); step(0.1); o.placed = !carrying() && G.turrets.length === 1 && Math.abs(s.tur.x - s.x - 600) < 80 && s.tur.ammo === am;
      at({ x: s.tur.x + 20, y: s.tur.y }); E(); step(0.1); die(); o.kitDrop = !carrying() && G.turrets.length === 1; s.tur.life = 0.01; step(0.3); o.spent = s.spent && !G.turrets.length;
    }
    { // shrine
      let s = go('shrine'); at(s.stones[0]); G.player.stims = 1; E(); o.poor = !s.pick; G.player.stims = 3; E(); o.blood = s.done && G.player.stims === 0 && G.bonus.nuke >= 1; at(s.stones[1]); E(); o.oneOnly = s.pick === 'blood' && !SI.hunt;
      s = go('shrine'); at(s.stones[1]); const n0 = G.bonus.napalm2 || 0; E(); o.wake = !!SI.hunt && G.intel && G.bonus.napalm2 === n0 + 2; let seen = 0; step(75, () => { const p = G.player; p.hp = 100; seen = Math.max(seen, SI.hunt ? SI.hunt.n : 3); for (const a of G.aliens) if (a.aggro && Math.random() < 0.05) a.hp = 0; }); o.hunts = seen === 3 && !SI.hunt;
      go('shrine'); o.huntReset = !SI.hunt && !G.world.sites.find(s => s.k === 'shrine').pick;
    }
    { // armoury
      const s = go('armoury'); at(siteRel(s, 70, 0)); E(); o.sealed = !s.open; at(s.cell); step(0.2, calm); o.cell = carrying() === s.cell; const n = G.world.sites.length; die(); o.cellDrop = !carrying() && !s.cell.used && s.cell.dropped !== undefined && n === G.world.sites.length; at(s.cell); step(1.5, calm); at(siteRel(s, 90, 0)); step(2, calm); o.open = s.open && !carrying();
      at(s.racks[1]); step(0.1, calm); E(); const w = G.player.weapons[1]; o.took = s.done && !!w && w.id === s.guns[1] && w.mags === w.def.maxMags; at(s.racks[2]); E(); o.onlyOne = G.player.weapons[1].id === s.guns[1];
    }
    for (const v of ['rover', 'walker']) { // hold
      const s = go('hold', { v }), l = v === 'rover' ? 'rovers' : 'walkers'; at(siteRel(s, 72, 0)); const n = G[l].length; E(); step(5, () => { calm(); }); o[v] = s.done && G[l].length === n + 1; at(G[l][n]); E(); o[v + 'In'] = !!(v === 'rover' ? G.player.car : G.player.mech); step(0.5, calm);
    }
    { // survivor
      const s = go('survivor', { keep: true }), c = s.c; o.foes = s.foes.length >= 3; at({ x: s.x + 400, y: s.y }); step(12, () => { G.player.hp = 100; }); o.stand = !c.down && c.hp > 0; calm(); at({ x: c.x + 30, y: c.y }); E(); o.join = c.with && s.done && G.world.pois.every(q => q.found) && G.world.sites.every(q => q.found);
      const p = G.player; let far = 0; const gx = p.x < G.world.W / 2 ? 1 : -1; step(6, () => { calm(); p.x += gx * 150 * D; pushOut(p, p.r); far = Math.max(far, Math.hypot(c.x - p.x, c.y - p.y)); }); o.follow = far < 320; o.farthest = Math.round(far);
      const f = spawnAlien('skitter', c.x + 160, c.y, true, true); if (f) f.emerge = 0; at({ x: c.x - 200, y: c.y }); step(3, () => { p.hp = 100; }); o.shoots = !f || f.hp <= 0;
      s.T.hurt(999); o.down = c.down; calm(); at({ x: c.x + 20, y: c.y }); E(); step(2.3, calm); o.up = !c.down && c.hp > 40; die(); o.survives = !c.home && c.with; at({ x: c.x + 60, y: c.y });
      const r0 = G.carried.r; G.shuttle = { state: 'wait', t: 0 }; updateSites(G.world, D, true); o.home = c.home && G.carried.r === r0 + 1; G.shuttle = null;
    }
    { // sleepers
      let s = go('sleepers'); o.asleep = s.units.length >= 4; keys.AltLeft = true; at(siteRel(s, 130, 0)); step(4, () => { G.player.hp = 100; G.player.sneak = true; }); o.quiet = !s.woke && s.noise < 0.05; o.unaware = s.units.every(a => a.asleep && !a.aggro);
      for (const q of s.loot) { G.player.sneak = true; at(q); step(0.2); } o.silentLoot = s.done && !s.woke; keys.AltLeft = false;
      s = go('sleepers'); at(siteRel(s, 220, 0)); { const p = G.player; p.dropT = 0; p.ang = s.ang; recordShot(baseNoise(p.weapons[0].def), p, p.weapons[0].def); } step(0.3); o.shotWakes = s.woke && s.units.every(a => a.hp <= 0 || a.aggro); o.sw = [s.woke, s.noise, s.units.map(a => [a.type, a.hp, a.aggro, a.asleep ? 1 : 0])];
      s = go('sleepers'); const a = s.units[0]; damageAlien(a, a.hp + 50, 1, 0, true); step(0.2); o.takedown = true; s = go('sleepers'); o.sleepReset = !s.woke && s.noise === 0 && s.loot.every(q => !q.taken) && G.aliens.filter(a => a.asleep === s).length === s.units.length;
    }
    { // chest
      const s = go('chest'), p = G.player; at(siteRel(s, 45, 0)); E(); o.shut = s.on; step(1); at({ x: s.x + 600, y: s.y }); step(0.1); o.ring = Math.hypot(p.x - s.x, p.y - s.y) < CHEST_R; die(); o.relock = !s.on && !s.done; const lives = G.lives; let n = 0; at(siteRel(s, 45, 0)); E(); step(CHEST_T + 1, () => { p.hp = 100; n = Math.max(n, G.aliens.filter(a => a.aggro && a.hp > 0).length); if (G.t % 1 < D) for (const a of G.aliens) a.hp = 0; }); o.pays = s.done && G.lives >= lives + 1; o.waves = n;
    }
    { // relay and the decoy
      const s = go('relay'), p = G.player; at(siteRel(s, 40, 0)); E(); step(9, calm); o.lure = s.done && G.bonus.lure === 2 && G.active.some(c => c.id === 'lure'); calm(); step(0.2); const T0 = { x: p.x + 420, y: p.y }; const L = []; for (let i = 0; i < 6; i++) { const q = missionSpot(G.world, T0.x + 260, T0.y - 60 + i * 24, 12), a = spawnAlien('skitter', q.x, q.y, true, true); if (a) { a.emerge = 0; a.dropIn = 0; L.push(a); } }
      triggerCallin({ c: SITE_SONG, x: T0.x, y: T0.y, ang: 0 }); step(1); o.pull = L.filter(a => a.siege === SI.decoys[0]).length; step(16, () => { p.hp = 100; }); o.burst = !SI.decoys.length && !MX.siege.some(q => q.t !== undefined && !q.dead);
    }
    { // nothing left over
      G.world.sites = G.world.sites; startMission(1); o.clean = !SI.decoys.length && !SI.flares.length && !SI.hunt && G.world.sites.every(s => !s.done && !s.on) && MX.siege.length === G.world.sites.filter(s => s.k === 'survivor').length;
      startTutorial && (o.tut = true);
    }
    // both draw paths, every site idle, found and not
    for (let L = 1; L <= 12; L++) { startMission(L); G.state = 'play'; G.intro = null; G.player.dropT = 0; for (const s of G.world.sites) { at(siteRel(s, 60, 20)); G.cam.x = s.x; G.cam.y = s.y; G.cam.z = groundZ(s.x, s.y); draw(1 / 60); updateHUD(1 / 60); } drawTacticalMap(); }
    return o;
  });
  const want = { lane: 'the tracks lead in between the mines', trip: 'a mine clicks before it blows', minegone: 'and running clear saves you', fixing: 'the sentry repair needs time beside it', fixKept: 'dying keeps the progress', fixed: 'the sentry stands again', packed: 'it can be packed up', placed: 'and put down elsewhere with its ammunition', kitDrop: 'dying with it sets it up where you fell', spent: 'and it ends when it is used up',
    poor: 'the shrine refuses too few stims', blood: 'stims buy a nuke', oneOnly: 'one bargain only', wake: 'waking it shows the enemy and gives napalm', hunts: 'three hunting parties come', huntReset: 'and stop with the mission', sealed: 'the armoury needs power', cell: 'its cell is carried', cellDrop: 'and dropped on death', open: 'the door opens', took: 'the weapon comes fully loaded', onlyOne: 'one weapon only',
    rover: 'the rover comes free', roverIn: 'and drives', walker: 'the walker comes free', walkerIn: 'and walks', foes: 'the survivor is under attack', stand: 'and lasts until you come', join: 'joining marks every site', follow: 'the survivor keeps up', shoots: 'and shoots', down: 'goes down', up: 'is helped up', survives: 'outlives your death', home: 'and pays on the ramp',
    asleep: 'sleepers sleep', quiet: 'sneaking is silent', unaware: 'they do not notice', silentLoot: 'the loot can be had without waking them', shotWakes: 'a shot wakes them all', sleepReset: 'a retry puts them back', shut: 'the chest locks you in', ring: 'nothing gets out of the ring', relock: 'dying resets it', pays: 'holding out pays', lure: 'the broadcast post grants two decoys', burst: 'a decoy ends in a burst', clean: 'nothing leaks into the next mission' };
  if (!r.shotWakes) console.log(JSON.stringify(r.sw)); for (const k in want) check(r[k], want[k], k);
  check(r.pull >= 5 && r.waves >= 2, 'decoy pulls ' + r.pull + '/6, chest peak ' + r.waves + ' enemies, survivor at most ' + r.farthest + ' away');
} finally { await g.close(); }
console.log(failed ? failed + ' failed' : 'sites ok'); process.exit(failed ? 1 : 0);
