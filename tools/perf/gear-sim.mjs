// Gear bench: measures every weapon, throwable, stratagem and pack through the game's own fire, damage and AI code.
// The page steps the simulation itself (no real-time loop), so the full run takes about a minute.
//   node tools/perf/gear-sim.mjs                      everything, both factions, Hard, planet 5
//   node tools/perf/gear-sim.mjs ids=rail,sentry      only these ids (primaries, sidearms, support weapons, melee, throwables, stratagems, packs)
//   options: diff=0..3  level=5  runs=3  faction=bugs|tithe  json=out.json  ship=robotics:3,cannons:1  att=scope,brake (on primaries)
//   base=a,b adds existing items to compare with. Method and limits: docs/balance-2026-12-28.md.
import { game } from '../../tests/harness.mjs';
import { writeFile } from 'node:fs/promises';
const opt = Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return i < 0 ? [a, '1'] : [a.slice(0, i), a.slice(i + 1)]; }));
const list = v => (v ? v.split(',').filter(Boolean) : []);
const cfg = { diff: +(opt.diff ?? 2), level: +(opt.level ?? 5), runs: +(opt.runs ?? 3), ids: [...list(opt.ids), ...list(opt.base)], att: list(opt.att),
  ship: Object.fromEntries(list(opt.ship).map(s => { const [k, v] = s.split(':'); return [k, +(v || 3)]; })) };
const factions = opt.faction ? [opt.faction] : ['bugs', 'tithe'];
const t0 = Date.now();
const { page, close } = await game({ freeze: true, seed: +(opt.seed ?? 2804) });

/* ---------- everything below runs in the page ---------- */
function install(cfg) {
  const S = window.SIM = { cfg, own: 0, taken: 0, by: {}, steps: 0 };
  replaceSave({ ...SAVE, level: 1, best: 12, difficulty: cfg.diff, xp: 0, ship: cfg.ship, wpn: {}, booster: 'lungs', armour: 'oathline', tutDone: true });
  SAVE.unlocked = [...new Set([...Object.keys(UNLOCK_COST), ...START_UNLOCKED])];
  for (const id of PRIMARIES) SAVE.wpn[id] = { k: 1e4, a: Object.fromEntries(cfg.att.map(a => [ATTACH[a].slot, a])) };
  ATT_CACHE.clear();
  // looks and sounds only: cut them out
  const junk = {}, none = () => junk, zero = () => {};
  for (const f of ['part', 'decal', 'brass']) window[f] = none;
  for (const f of ['burst', 'blastFx', 'addLight', 'ichor', 'sparkHit', 'muzzleFx', 'addScar', 'corpseKick', 'footprint', 'msg', 'bark', 'checkObjectives', 'storyLine']) if (typeof window[f] === 'function') window[f] = zero;
  AU.play = AU.loop = AU.tune = AU.muffle = zero;
  window.updateMission = dt => { updateMachines(dt); }; // no clock, waves or objectives; Tithe rockets still fly
  // the soldier can't die: every hit is measured on 1000 HP and undone. Hits from his own gear are counted apart.
  const hurt = window.hurtPlayer;
  window.hurtPlayer = function (dmg, quiet, sx, sy, cause) {
    const p = G.player, own = /^your|gas explosion|a mine/.test(G.hitBy || cause || '');
    p.inv = 0; p.hp = 1000; const r = hurt.call(this, dmg, quiet, sx, sy, cause), lost = 1000 - p.hp;
    p.hp = 100; p.dead = false; if (own) S.own += lost; else S.taken += lost; return r;
  };
  S.arena = faction => {
    window.__faction = faction; startMission(cfg.level); hideScreen();
    const w = G.world; S.faction = faction; S.nest = JSON.parse(JSON.stringify(w.nests[0].holes[0]));
    G.intro = null; G.started = true; G.state = 'play'; input.active = true; w.h25 = null; G.hz = null;
    Object.assign(w, { weather: null, hazard: null, blackbox: null, tower: null, optional: null, evac: null, heart: null, roost: null, clutch: null, post: null, gates: null, sabotage: null, colo: null, camp: null,
      props: [], rocks: [], pools: [], maws: [], pois: [], caches: [], samples: [], terminals: [], nests: [], outposts: [], cells: [], gen: null, vents: [], terr: [] });
    for (const c of w.grid) c.length = 0;
    Object.assign(w.extract, { x: 300, y: 300, term: { x: 300, y: 340 } });
    envStart(); if (typeof terrStart === 'function') terrStart(); G.colossi = [];
  };
  S.reset = () => {
    for (const k in G) if (Array.isArray(G[k]) && ['aliens', 'patrols', 'beacons', 'strikes', 'zones', 'pods', 'turrets', 'fires', 'gas', 'lasers', 'beams', 'arcs', 'mines', 'shields', 'smokes', 'nades', 'lobs', 'puddles', 'machRockets', 'machDrops', 'booms', 'jets', 'sampleDrops'].includes(k)) G[k].length = 0;
    for (const b of BULLETS) { b.on = false; b.g = null; }
    arsReset(); walkerReset(); roverReset(); empReset(); gearRun('reset'); falconReset(); FLARES.length = 0;
    clearKeys(); mouse.down = mouse.rdown = false; mouse.consumed = false; closeMenu(); cancelReady();
    G.cd = {}; G.uses = {}; G.bonus = {}; G.breachEv && (G.breachEv.length = 0); G.maxAliens = 300; G.departed = false; G.result = null; G.streak = 0;
    G.world.nests.length = 0;
    const p = G.player = newPlayer(1800, 1800); p.dropT = 0; p.ang = 0; G.cam.x = p.x; G.cam.y = p.y; G.zoom = 1; SCALE = BASE_SCALE;
    S.own = S.taken = 0; S.kills = { s: 0, m: 0, h: 0, hp: 0, n: 0 }; S.leak = 0; S.t = 0; S.next = 0; S.pack = 0; S.stun = 0; S.tgt = null; S.jit = 0; S.jitT = 0; S.react = 0;
  };
  S.step = () => { simulationStep(); S.steps++; S.t += STEP; const p = G.player; p.hp = 100; p.stam = 1; p.bleed = 0; p.ragT = 0; if (!p.mech && !p.car && !p.emp && !S.move) { p.x = S.px ?? 1800; p.y = S.py ?? 1800; p.vx = p.vy = 0; } G.cam.x = p.x; G.cam.y = p.y; };
  S.aim = (x, y) => { mouse.sx = w2sx(x); mouse.sy = w2sy(y); mouse.x = mouse.sx; mouse.y = mouse.sy; };
  const cls = a => a.r >= 24 ? 'h' : a.r >= 15 ? 'm' : 's';
  /* the standard wave: a pack every 8 s from the east, 11 light and medium units and a heavy in every pack */
  const PACK = { bugs: [['skitter', 6], ['hunter', 2], ['spitter', 2], ['spewer', 0.5]], tithe: [['shear', 5], ['bailiff', 3], ['lien', 2], ['levy', 0.5]] };
  S.spawn = () => {
    if (S.t < S.next) return; S.next += 8; const n = S.pack++, a0 = [0, 0.3, -0.3][n % 3], cx = 1800 + Math.cos(a0) * 640, cy = 1800 + Math.sin(a0) * 640;
    const put = t => { const r = Math.sqrt(Math.random()) * 120, a = Math.random() * TAU, q = spawnAlien(t, cx + Math.cos(a) * r, cy + Math.sin(a) * r, true, true); if (!q) return; q.emerge = 0; q.shield = q.stalk = false; q.front = undefined; q.hp = q.max = q.d.hp * (1 + (lvlScale(G.level) - 1) * 0.08) * G.diff.hp; q.simC = cls(q); q.simW = 1; };
    for (const [t, c] of PACK[S.faction]) for (let i = 0; i < (c < 1 ? (n % 2 ? 1 : 0) : c); i++) put(t);
    put(S.faction === 'tithe' ? 'assessor' : n % 2 ? 'charger' : 'brute');
  };
  /* before each step: count the dead, take out anything that has been biting the soldier for 2.5 s (it leaked through) */
  S.tally = () => {
    const p = G.player;
    for (const a of G.aliens) {
      if (!a.simW) continue;
      if (a.stun > 0) S.stun += STEP;
      if (a.hp > 0 && !p.mech && !p.car && d2(a.x, a.y, p.x, p.y) < (a.r + 60) ** 2) { a.simN = (a.simN || 0) + STEP; if (a.simN > 2.5) { a.simW = 0; a.hp = 0; a.gone = true; S.leak++; } }
    }
  };
  gearOn('kill', a => { if (!a.simW) return; S.kills[a.simC]++; S.kills.n++; S.kills.hp += a.max; a.simW = 0; });
  /* aim like a fair player: nearest target the weapon can hurt (heavies first with an anti-tank weapon), 0.25 s to switch, a few degrees of wobble */
  S.pick = (d, x, y) => {
    const at = d.impact >= 400 || d.lock || (d.pierce && d.dmg > 300); let best = null, bs = 1e9;
    for (const a of G.aliens) {
      if (a.hp <= 0 || a.under) continue; const D = Math.hypot(a.x - x, a.y - y); if (D > (d.range || 600) * 0.92) continue;
      if (d.blast && D < d.blast.r + 25) continue;

      const arm = armorFrom(a, x, y), pen = d.blast ? Math.max(d.impact ? d.ipen || 5 : 0, d.blast.r < 60 ? 3 : 4) : d.pen;
      let s = D; if (pen != null && pen < arm) s += 2000; if (at && a.r >= 17) s -= 500; if (a === S.tgt) s -= 80;
      if (s < bs) { bs = s; best = a; }
    }
    return best;
  };
  S.gun = (d, w, o) => { // one step of trigger work
    o = o || {}; const p = G.player; let t = o.fix || null;
    if (!t) { t = S.pick(d, p.x, p.y); if (t !== S.tgt) { S.tgt = t; S.react = 0.25; } }
    S.react -= STEP; S.jitT -= STEP; if (S.jitT <= 0) { S.jitT = 0.3; S.jit = o.fix ? 0 : rand(-0.035, 0.035); }
    if (!t || (S.react > 0 && !o.fix)) { mouse.down = false; return; }
    const D = Math.hypot(t.x - p.x, t.y - p.y), f = d.speed > 10 && !o.fix ? Math.min(0.5, D / d.speed) : 0, x = t.x + (t.vx || 0) * f, y = t.y + (t.vy || 0) * f, a = Math.atan2(y - p.y, x - p.x) + S.jit;
    S.aim(p.x + Math.cos(a) * D, p.y + Math.sin(a) * D);
    mouse.down = true;
    if (w && w.id === 'needle' && gprTagged() && ((t.gpD && t.gpD.length * 6 + gprBoom(t.gpD.length) >= t.hp + 6) || w.ammo === 0)) gearAny('key', 'KeyR'); // set off once it kills
    if (d.w2 === 'charge' && w) mouse.down = !(w.charge >= 1 || w.lock || w.cool > 0); // let go at full charge
    else if (d.lock === true) mouse.down = !(t.r >= 20 || t.d.hvy) || ARS.lock.k >= 1;
    else if (d.burst) mouse.down = !(p.trigLock && p.burstN <= 0);
    else if (w && w.id === 'ember') { if (w.heat >= 0.88 && !w.over && !(p.reloadT > 0)) startReload(p); mouse.down = !(w.heat >= 0.88) && !w.over && !(p.reloadT > 0); } // a flame vent just before it locks
    else if (d === WEAPONS.boltgun || (w && w.id === 'boltgun')) mouse.down = !(p.reloadT > 0) && S.steps % 2 === 0;
    else if (d.gear) mouse.down = (S.t % 1.6) < 1.5; // unknown trigger: hold 1.5 s, let go 0.1 s
  };
  S.hold = id => { const p = G.player, slot = PRIMARIES.includes(id) ? 0 : SIDEARMS.includes(id) ? 2 : 1, w = makeWeapon(id); p.weapons[slot] = w; p.cur = slot; p.lastMain = slot === 2 ? 0 : slot; p.fireT = p.reloadT = 0; return w; };
  S.dummy = (type, x, y, back, hp) => { const a = spawnAlien(type, x, y, true, true); Object.assign(a, { emerge: 0, shield: false, stalk: false, front: undefined, under: false }); a.hp = a.max = hp || a.d.hp * (1 + (lvlScale(G.level) - 1) * 0.08) * G.diff.hp; a.simX = x; a.simY = y; a.simA = back ? 0 : Math.PI; return a; };
  S.pin = () => { for (const a of G.aliens) if (a.simX != null) { a.x = a.simX; a.y = a.simY; a.ang = a.simA; a.vx = a.vy = 0; a.stun = 9; a.h = 0; a.state = 0; } };
  S.dist = d => Math.min(230, (d.range || 600) * 0.7);

  /* ---------- weapons ---------- */
  S.ttk = (id, type, back) => { S.reset(); const w = S.hold(id), d = w.def, a = S.dummy(type, 1800 + Math.max(S.dist(d), d.blast ? d.blast.r + 40 : 0), 1800, back); S.pin(); for (let i = 0; i < 6; i++) { S.pin(); S.gun(d, w, { fix: a }); mouse.down = false; S.step(); } const t = S.t; while (S.t - t < (type === 'titan' ? 40 : 14) && a.hp > 0) { S.pin(); S.gun(d, G.player.weapons[G.player.cur], { fix: a }); if (G.player.weapons[1] == null && !PRIMARIES.includes(id) && !SIDEARMS.includes(id)) S.hold(id); S.step(); } return a.hp <= 0 ? S.t - t : null; };
  S.mag = (id, type) => { // damage of one magazine (or one heat cycle) into one target
    S.reset(); const w = S.hold(id), d = w.def, a = S.dummy(type, 1800 + Math.max(S.dist(d), d.blast ? d.blast.r + 40 : 0), 1800, false, 1e7), n0 = w.ammo; let n = 0;
    while (S.t < 14) { S.pin(); S.gun(d, w, { fix: a }); S.step(); if (w.ammo <= 0 && n0) break; if (d.w2 === 'beam' && (w.swap || w.vent > 0)) break; if (d.w2 === 'charge' && w.cool > 0) break; }
    mouse.down = false; w.mags = 0; for (let i = 0; i < 200; i++) { S.pin(); S.step(); } return 1e7 - a.hp;
  };
  S.shoot = (id, sec) => { S.reset(); let w = S.hold(id), tubes = w.def.stock ? w.def.stock - 1 : 0, dry = 0; const d = w.def;
    while (S.t < sec) { S.spawn(); S.tally(); const p = G.player, mine = !PRIMARIES.includes(id) && !SIDEARMS.includes(id); if (mine && !p.weapons[1] && tubes > 0) { tubes--; w = S.hold(id); } if (p.weapons[p.cur] === w) S.gun(d, w); else { mouse.down = false; if (!dry) dry = S.t; } S.step(); }
    return { ...S.kills, leak: S.leak, taken: S.taken, own: S.own, dry }; };
  /* anti-tank test: a brute (or Assessor) walks in every 4 s for 48 s, nothing else around */
  S.line = (id, sec) => { S.reset(); let w = S.hold(id), tubes = w.def.stock ? w.def.stock - 1 : 0, next = 0, k = 0; const d = w.def;
    while (S.t < sec) { if (S.t >= next) { const q = spawnAlien(S.faction === 'tithe' ? 'assessor' : 'brute', 2400, 1800 + [0, 160, -160][k++ % 3], true, true); if (q) { q.emerge = 0; q.max = q.hp = q.d.hp * (1 + (lvlScale(G.level) - 1) * 0.08) * G.diff.hp; q.simC = 'h'; q.simW = 1; } next += 4; }
      S.tally(); const p = G.player; if (!p.weapons[1] && tubes > 0) { tubes--; w = S.hold(id); } if (p.weapons[p.cur] === w) S.gun(d, w); else mouse.down = false; S.step(); }
    return S.kills.h; };
  S.nestAt = (x, y, n) => { const nst = { x, y, r: 110, dead: false, holes: [], flash: 0, pulse: 0, spawnT: 99, eggs: [], stalks: [], veins: [], spores: [], fab: S.faction === 'tithe' }; for (let i = 0; i < n; i++) { const a = i / n * TAU + 0.3, R = n > 1 ? 72 : 0; nst.holes.push({ ...S.nest, x: x + Math.cos(a) * R, y: y + Math.sin(a) * R, dead: false, hp: S.nest.max }); } G.world.nests.push(nst); return nst; };
  S.holes = (id, sec) => { S.reset(); let w = S.hold(id), tubes = w.def.stock ? w.def.stock - 1 : 0; const d = w.def, D = d.flame ? 170 : 260, ns = S.nestAt(1800 + D, 1800, 5); let done = 0;
    while (S.t < sec) { const h = ns.holes.find(h => !h.dead); if (!h) { done = S.t; break; } const p = G.player; if (!p.weapons[1] && tubes > 0) { tubes--; w = S.hold(id); } if (p.weapons[p.cur] !== w && !tubes) break; mouse.down = p.weapons[p.cur] === w; S.aim(h.x, h.y); if (d.gear) mouse.down = (S.t % 1.6) < 1.5; S.step(); }
    return { n: ns.holes.filter(h => h.dead).length, t: done || S.t }; };

  /* ---------- stratagems ---------- */
  S.throwAt = (id, x, y) => { const c = CALLIN_BY_ID[id]; if (c.bonus) G.bonus[id] = 1; G.cd[id] = 0; if (!G.active.includes(c)) G.active.push(c); CM.ready = c; S.aim(x, y); throwBeacon(); const ok = CM.ready !== c; CM.ready = null; return ok; };
  S.dense = (R, max, lead) => { let best = null, bs = -1; const L = G.aliens.filter(a => a.hp > 0 && a.simW); for (const a of L) { const D = Math.hypot(a.x - 1800, a.y - 1800); if (D > max || D < 130) continue; let s = 0, x = 0, y = 0, n = 0; for (const b of L) if (d2(a.x, a.y, b.x, b.y) < R * R) { s += b.r >= 24 ? 3 : b.r >= 15 ? 2 : 1; x += b.x + b.vx * lead; y += b.y + b.vy * lead; n++; } if (s > bs) { bs = s; best = { x: x / n, y: y / n }; } } return best; };
  S.assist = (fire, sec) => { S.reset(); const w = S.hold('rifle'); let done = !fire, h0 = 0, k0 = 0, l0 = 0; while (S.t < 9.6 + sec) { S.spawn(); S.tally(); S.gun(w.def, w); if (S.t < 9.6) { h0 = S.taken; k0 = S.kills.n; l0 = S.leak; } else if (!done) { S.tgt = null; done = fire(); } S.step(); } return { n: S.kills.n - k0, taken: S.taken - h0, own: S.own, leak: S.leak - l0 }; };
  S.strike = (id, sec) => { const c = CALLIN_BY_ID[id]; S.reset(); let thrown = -1, base; while (S.t < 40) { S.spawn(); S.tally(); if (thrown < 0 && S.t > 9.6) { const sh = strikeShape(c), R = Math.min(130, sh ? sh.r || sh.half * 1.3 : 90), q = S.dense(R, throwRange(c) + 60, 0.2 + 0.25 + c.delay + firstImpact(c, 2100, 1800)); if (q && S.throwAt(id, q.x, q.y)) { thrown = S.t; base = S.taken; } } if (thrown > 0 && S.t - thrown > sec) break; S.step(); }
    return { ...S.kills, own: S.own, taken: S.taken - (base || 0), stun: S.stun, leak: S.leak }; };
  S.lead = id => id === 'contact' ? 0.45 : 1.2; // seconds from the throw to the blast
  S.nade = (id, sec) => { SAVE.nade = id; S.reset(); let thrown = -1; while (S.t < 30) { S.spawn(); S.tally(); if (thrown < 0 && S.t > 9.6) { const q = S.dense(90, 330, S.lead(id)); if (q) { S.aim(q.x, q.y); throwGrenade(); thrown = S.t; } } if (thrown > 0 && S.t - thrown > sec) break; S.step(); } return { ...S.kills, own: S.own, stun: S.stun, taken: S.taken }; };
  /* one hit at a pinned heavy: share of its health taken (a titan's too) */
  S.onHeavy = (fire, type, back, sec) => { S.reset(); const a = S.dummy(type, 2060, 1800, back, 1e6), m = a.d.hp * (1 + (lvlScale(G.level) - 1) * 0.08) * G.diff.hp; fire(2060, 1800); while (S.t < sec) { S.pin(); S.step(); } return (1e6 - a.hp) / m; };
  S.trio = (fire, type, sec) => { S.reset(); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU, q = S.dummy(type, 2060 + Math.cos(a) * 95, 1800 + Math.sin(a) * 95); q.simW = 1; q.simC = 'h'; } fire(2060, 1800); while (S.t < sec) { S.pin(); S.step(); } return S.kills.h; }; // three heavies standing 16 m apart
  S.onNest = (fire, sec) => { S.reset(); const n = S.nestAt(2060, 1800, 5); fire(2060, 1800); while (S.t < sec) S.step(); return n.holes.filter(h => h.dead).length; };
  S.risk = (fire, sec) => { S.reset(); fire(1920, 1800); while (S.t < sec) S.step(); return S.own; }; // standing 12 m from the middle, not moving
  /* deployables and vehicles over the same wave; the soldier only works what he can sit in */
  S.deploy = (id, sec, solo) => { const c = CALLIN_BY_ID[id] || {}; S.reset(); const D = c.kind === 'mines' ? 240 : c.pod === 'shield' ? 40 : 110; let ok = !id || S.throwAt(id, 1800 + D, 1800), seat = false, tried = 0, w = solo ? S.hold('rifle') : null, first = 0;
    while (S.t < sec) {
      S.spawn(); S.tally(); const p = G.player, v = p.mech || p.car || p.emp;
      if (!seat && S.t > tried && S.t > 2 && !w && c.kind === 'pod' && !TURRET_DEF[c.pod] && c.pod !== 'shield' && !TOWER_DEF[c.pod] && c.pod !== 'barrier') { tried = S.t + 0.5; S.px = p.x = 1800 + D - 40; interact(); seat = !!(p.mech || p.car || p.emp); if (seat) first = S.t; }
      if (v) { const dd = p.car ? { range: ROVER.gun.range, speed: 1150, pen: 2 } : p.mech ? { range: (p.mech.K || WALKER).range, speed: p.mech.K === HEARTH ? 5 : 1000, pen: p.mech.K === HEARTH ? 9 : 3 } : p.emp.d.kind === 'gun' ? p.emp.d : { ...p.emp.d, pen: 5 };
        S.gun(dd); mouse.rdown = !!(p.mech && p.mech.K !== HEARTH && S.tgt && (S.tgt.r >= 24 || S.t % 10 > 7));
        if (p.car || p.mech) { const a = S.t * (p.mech ? 0.4 : 0.9), // drive in a loop, as a player would
           tx = 2100 + Math.cos(a) * 260, ty = 1800 + Math.sin(a) * 200, ux = tx - p.x, uy = ty - p.y; keys.KeyD = ux > 30; keys.KeyA = ux < -30; keys.KeyS = uy > 30; keys.KeyW = uy < -30; } }
      else if (w) S.gun(w.def, w); else if (seat) mouse.down = false;
      S.step(); if (seat && !(G.player.mech || G.player.car || G.player.emp)) { S.px = undefined; break; }
    }
    S.px = undefined; return { ...S.kills, own: S.own, taken: S.taken, leak: S.leak, t: S.t, ok: ok ? 1 : 0 }; };
  S.packRun = (id, sec) => { S.reset(); const p = G.player, w = S.hold('rifle'); if (id) p.pack = makePack(id); let used = 0; S.move = id === 'jump';
    while (S.t < sec) { S.spawn(); S.tally(); S.gun(w.def, w); if (id && S.t > used) { used = S.t + 1; if (id === 'jump') { const n = G.aliens.filter(a => a.hp > 0 && d2(a.x, a.y, p.x, p.y) < 90 * 90).length; if (n >= 2) { keys.KeyA = true; usePack(); keys.KeyA = false; } } else if (id !== 'supplypack' || w.mags < 4) usePack(); } S.step(); if (S.move && p.jumpT <= 0) { p.x += clamp(1800 - p.x, -2, 2); p.y += clamp(1800 - p.y, -2, 2); } }
    S.move = false; return { ...S.kills, taken: S.taken, own: S.own, leak: S.leak }; };
  S.melee = (id, sec) => { SAVE.melee = id; S.reset(); while (S.t < sec) { S.spawn(); S.tally(); const p = G.player; let t = null, bd = 1e9; for (const a of G.aliens) { const D = d2(a.x, a.y, p.x, p.y); if (a.hp > 0 && D < bd) { bd = D; t = a; } } if (t && bd < 90 * 90) { S.aim(t.x, t.y); p.ang = Math.atan2(t.y - p.y, t.x - p.x); meleeAttack(); } S.step(); } return { ...S.kills, taken: S.taken, stun: S.stun, leak: S.leak }; };
  S.avg = (n, fn) => { let o = null; for (let i = 0; i < n; i++) { const r = fn(); if (!o) o = { ...r }; else for (const k in r) o[k] += r[k]; } for (const k in o) o[k] /= n; return o; };
}
function measure({ id, kind }) {
  const S = SIM, B = S.faction === 'bugs', o = { id, kind }, n = S.cfg.runs;
  const s0 = S.steps, t = performance.now();
  if (kind === 'gun') {
    const d = attDef(id); o.name = d.short;
    const T = B ? [['small', 'skitter'], ['med', 'spitter'], ['medA', 'spewer'], ['heavyF', 'brute'], ['heavyR', 'brute', 1]] : [['small', 'shear'], ['med', 'bailiff'], ['medA', 'levy'], ['heavyF', 'assessor'], ['heavyR', 'assessor', 1]];
    o.ttk = {}; for (const [k, ty, back] of T) o.ttk[k] = S.ttk(id, ty, back);
    if (B) { o.titan = S.ttk(id, 'titan'); o.mag = S.mag(id, 'spitter'); o.magF = S.mag(id, 'brute'); o.load = d.inf || d.w2 === 'charge' ? Infinity : d.w2 === 'tube' ? o.mag * d.stock : d.w2 === 'clip' ? o.mag * (1 + d.mags * d.clip / d.mag) : o.mag * (1 + d.mags); }
    o.wave = S.avg(n, () => S.shoot(id, 48));
    if (!PRIMARIES.includes(id) && !SIDEARMS.includes(id)) o.line = S.avg(n, () => ({ k: S.line(id, 48) })).k;
    if (B && (d.blast || d.flame || d.gear)) o.holes = S.holes(id, 45);
  } else if (kind === 'strike' || kind === 'nade') {
    const c = CALLIN_BY_ID[id], sec = kind === 'nade' ? 11 : c.kind === 'veil' ? 21 : 14, fire = kind === 'nade' ? (x, y) => { SAVE.nade = id; S.aim(x, y); throwGrenade(); } : (x, y) => S.throwAt(id, x, y);
    const tac = kind === 'nade' ? () => { const q = S.dense(90, 330, S.lead(id)); if (!q) return false; SAVE.nade = id; G.player.nades = 4; S.aim(q.x, q.y); throwGrenade(); return true; } : () => { const sh = strikeShape(c), q = S.dense(Math.min(130, sh ? sh.r || sh.half * 1.3 : 90), throwRange(c) + 60, 0.5 + c.delay); return !!q && S.throwAt(id, q.x, q.y); };
    o.assist = S.avg(2 * n, () => S.assist(tac, 20)); S.none = S.none || {}; o.alone = S.none[S.faction] = S.none[S.faction] || S.avg(2 * n + 2, () => S.assist(null, 20));
    if (kind === 'nade') SAVE.nade = id; o.name = kind === 'nade' ? THROWABLES[id].short : c.name;
    o.wave = S.avg(2 * n, () => kind === 'nade' ? S.nade(id, sec) : S.strike(id, sec));
    o.trio = S.avg(2, () => ({ k: S.trio(fire, B ? 'brute' : 'assessor', sec) })).k; o.heavy = S.onHeavy(fire, B ? 'brute' : 'assessor', 0, sec); if (B) { o.titan = S.onHeavy(fire, 'titan', 0, sec); o.holes = S.onNest(fire, sec); if (kind === 'nade') { S.reset(); const q = S.nestAt(2060, 1800, 5); fire(q.holes[0].x, q.holes[0].y); while (S.t < 4) S.step(); o.holes = q.holes.filter(h => h.dead).length; } o.risk = S.risk(fire, sec); }
    if (c) { o.cd = c.falcon ? falconRearm(c) / falconMax(c) + 4 : callinCd(c); o.perMin = o.wave.n * 60 / o.cd; o.hpMin = o.wave.hp * 60 / o.cd; } else { o.carry = maxNades(); }
  } else if (kind === 'deploy') {
    const c = CALLIN_BY_ID[id], sec = 64; o.name = c.name; o.cd = callinCd(c); o.wave = S.avg(Math.max(1, n - 1), () => S.deploy(id, sec)); o.guard = S.avg(n, () => S.deploy(id, sec, true)); S.bare = S.bare || {}; o.bare = S.bare[S.faction] = S.bare[S.faction] || S.avg(2 * n, () => S.deploy(null, sec, true)); o.perMin = o.wave.n * 60 / o.cd; o.hpMin = o.wave.hp * 60 / o.cd;
  } else if (kind === 'pack') { o.name = id === 'none' ? 'Rifle alone' : PACKS[id].name; o.wave = S.avg(n, () => S.packRun(id === 'none' ? null : id, 48)); }
  else if (kind === 'melee') { o.name = MELEE[id].short; o.wave = S.avg(n, () => S.melee(id, 32)); S.reset(); }
  o.gameS = (S.steps - s0) / 60; o.ms = performance.now() - t; return o;
}
function roster(ids) {
  const out = [], want = id => !ids.length || ids.includes(id), add = (kind, id) => { if (want(id) && !out.some(o => o.id === id && o.kind === kind)) out.push({ kind, id }); };
  for (const id of PRIMARIES) add('gun', id); for (const id of SIDEARMS) add('gun', id); for (const id in WEAPONS) if (CALLIN_BY_ID[id]) add('gun', id);
  for (const id in MELEE) add('melee', id); for (const id in THROWABLES) add('nade', id);
  for (const c of CALLINS) { if (c.kind === 'extract' || c.kind === 'battery' || c.pod === 'sunder' || c.id === 'flare' || c.id === 'resupply' || WEAPONS[c.id] || PACKS[c.id]) continue; add(c.kind === 'pod' || c.kind === 'mines' ? 'deploy' : 'strike', c.id); }
  const packs = Object.keys(PACKS).filter(want); if (packs.length) { out.push({ kind: 'pack', id: 'none' }); for (const id of packs) add('pack', id); }
  return out;
}

const res = {};
try {
  await page.evaluate(install, cfg);
  const items = await page.evaluate(roster, cfg.ids);
  for (const f of factions) {
    await page.evaluate(f => SIM.arena(f), f); res[f] = [];
    for (const it of items) { const r = await page.evaluate(measure, it); res[f].push(r); if (opt.v) console.error(f, it.id, Math.round(r.gameS) + ' s in ' + Math.round(r.ms) + ' ms'); }
  }
} finally { await close().catch(e => { console.error('page errors:', String(e.message).slice(0, 1500)); process.exitCode = 1; }); }

/* ---------- tables ---------- */
const f1 = v => v == null ? '-' : v === Infinity ? 'inf' : v >= 100 ? String(Math.round(v)) : v.toFixed(1), f2 = v => v == null ? '-' : v.toFixed(2), pc = v => v == null ? '-' : Math.round(v * 100) + '%';
const row = c => console.log('| ' + c.join(' | ') + ' |'), head = c => { row(c); row(c.map(() => '---')); };
const both = (id, kind, fn) => factions.map(f => { const r = res[f].find(r => r.id === id && r.kind === kind); return r ? fn(r) : '-'; }).join(' / ');
const ids = k => res[factions[0]].filter(r => r.kind === k), sect = (k, t) => { const L = ids(k); if (L.length) console.log('\n### ' + t + '\n'); return L; };
console.log('Hard=' + (cfg.diff === 2) + ' level=' + cfg.level + ' runs=' + cfg.runs + ' · pairs are ' + factions.join(' / '));
{ const L = sect('gun', 'Guns'); if (L.length) { head(['Gun', 'TTK small', 'medium', 'armoured medium', 'heavy front', 'heavy rear', 'titan', 'dmg/mag', 'mag on heavy front', 'full load', 'wave kills (heavies)', 'HP killed', 'heavies alone, of 12', 'dry at s', 'hurt', 'self', 'holes of 5 (s)']);
  for (const r of L) row([r.name, ...['small', 'med', 'medA', 'heavyF', 'heavyR'].map(k => both(r.id, 'gun', q => f2(q.ttk[k]))), f2(r.titan), f1(r.mag), f1(r.magF), f1(r.load), both(r.id, 'gun', q => f1(q.wave.n) + ' (' + f1(q.wave.h) + ')'), both(r.id, 'gun', q => f1(q.wave.hp / 1000) + 'k'), both(r.id, 'gun', q => f1(q.line)), both(r.id, 'gun', q => q.wave.dry ? f1(q.wave.dry) : '-'), both(r.id, 'gun', q => f1(q.wave.taken)), both(r.id, 'gun', q => f1(q.wave.own)), r.holes ? r.holes.n + ' (' + f1(r.holes.t) + ')' : '-']); } }
for (const [k, t] of [['strike', 'Strikes'], ['nade', 'Throwables']]) { const L = sect(k, t); if (L.length) { head(['Item', k === 'strike' ? 'cooldown s' : 'carried', 'kills per throw (heavies)', 'HP killed', ...(k === 'strike' ? ['kills/min', 'HP/min'] : ['kills per full carry']), 'one heavy, front', 'kills of 3 heavies', 'one titan', 'stun s', 'with your rifle, 20 s: kills', 'hurt', 'holes of 5', 'self at 12 m']);
  row(['*Rifle alone*', '-', '-', '-', ...(k === 'strike' ? ['-', '-'] : ['-']), '-', '-', '-', '-', both(L[0].id, k, q => f1(q.alone.n)), both(L[0].id, k, q => f1(q.alone.taken)), '-', '-']);
  for (const r of L) row([r.name, k === 'strike' ? f1(r.cd) : r.carry, both(r.id, k, q => f1(q.wave.n) + ' (' + f1(q.wave.h) + ')'), both(r.id, k, q => f1(q.wave.hp / 1000) + 'k'), ...(k === 'strike' ? [both(r.id, k, q => f1(q.perMin)), both(r.id, k, q => f1(q.hpMin / 1000) + 'k')] : [both(r.id, k, q => f1(q.wave.n * q.carry))]), both(r.id, k, q => pc(q.heavy)), both(r.id, k, q => f1(q.trio)), pc(r.titan), both(r.id, k, q => f1(q.wave.stun)), both(r.id, k, q => f1(q.assist.n)), both(r.id, k, q => f1(q.assist.taken)), r.holes ?? '-', f1(r.risk)]); } }
{ const L = sect('deploy', 'Deployables and vehicles, 64 s of wave'); if (L.length) { head(['Item', 'cooldown s', 'kills (heavies)', 'HP killed', 'kills/min', 'HP/min', 'used for s', 'hurt', 'self', 'with your rifle: kills', 'hurt', 'leaked']);
  row(['*Rifle alone*', ...Array(8).fill('-'), ...['n', 'taken', 'leak'].map(x => both(L[0].id, 'deploy', q => f1(q.bare[x])))]);
  for (const r of L) row([r.name + (both(r.id, 'deploy', q => q.wave.ok ? '' : '!').includes('!') ? ' (throw failed)' : ''), f1(r.cd), both(r.id, 'deploy', q => f1(q.wave.n) + ' (' + f1(q.wave.h) + ')'), both(r.id, 'deploy', q => f1(q.wave.hp / 1000) + 'k'), both(r.id, 'deploy', q => f1(q.perMin)), both(r.id, 'deploy', q => f1(q.hpMin / 1000) + 'k'), both(r.id, 'deploy', q => f1(q.wave.t)), both(r.id, 'deploy', q => f1(q.wave.taken)), both(r.id, 'deploy', q => f1(q.wave.own)), both(r.id, 'deploy', q => f1(q.guard.n)), both(r.id, 'deploy', q => f1(q.guard.taken)), both(r.id, 'deploy', q => f1(q.guard.leak))]); } }
for (const [k, t] of [['pack', 'Packs, 48 s of wave with a rifle'], ['melee', 'Melee, 32 s of wave']]) { const L = sect(k, t); if (L.length) { head(['Item', 'kills (heavies)', 'HP killed', 'hurt', 'leaked', 'stun s']); for (const r of L) row([r.name, both(r.id, k, q => f1(q.wave.n) + ' (' + f1(q.wave.h) + ')'), both(r.id, k, q => f1(q.wave.hp / 1000) + 'k'), both(r.id, k, q => f1(q.wave.taken)), both(r.id, k, q => f1(q.wave.leak)), both(r.id, k, q => f1(q.wave.stun))]); } }
const gs = Object.values(res).flat().reduce((s, r) => s + r.gameS, 0);
console.log('\n' + Math.round(gs) + ' s of game time in ' + Math.round((Date.now() - t0) / 1000) + ' s');
if (opt.json) await writeFile(opt.json, JSON.stringify(res, (k, v) => v === Infinity ? 'inf' : v, 1));
