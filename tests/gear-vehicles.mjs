// Vehicles gear pack (05g-vehicles, 13-vehicles): node tests/gear-vehicles.mjs
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
const fx = await game({ freeze: true, init: () => { localStorage.setItem('liberty.guide.seen', '1'); } }), page = fx.page; let n = 0;
const check = (r, names) => { for (const [k, text] of Object.entries(names)) { n++; assert.ok(r[k], text + ' (' + k + ' = ' + JSON.stringify(r[k]) + ')'); } };
const lib = () => { // runs in the page
  window.T = {
    begin(level = 4) { SAVE.tutDone = true; SAVE.diffSet = true; G.wantTut = false; window.__faction = 'bugs'; window.__colossus = 'off'; startMission(level); hideScreen(); G.state = 'play'; G.started = true; G.intro = null; G.tut = null; G.hz = null; input.active = true; T.clear(); const p = G.player; p.dropT = p.climbT = 0; p.reinforce = 0; p.hp = 100; p.inv = 0; return p; },
    clear() { G.aliens.length = 0; G.patrols = []; G.pods.length = 0; mouse.down = mouse.rdown = mouse.consumed = false; for (const k in keys) keys[k] = false; for (const b of BULLETS) b.on = false; buildAlienGrid(); },
    aim(x, y) { G.cam.x = G.player.x; G.cam.y = G.player.y; const s = { x: VW / 2 + (x - G.cam.x) * SCALE, y: VH / 2 + (y - G.cam.y) * SCALE * (V25.on ? V25.KY : 1) }; mouse.sx = mouse.x = s.x; mouse.sy = mouse.y = s.y; },
    put(type, x, y) { const a = spawnAlien(type, x, y, false); a.emerge = 0; a.x = x; a.y = y; buildAlienGrid(); return a; },
    land(id, dx = 70) { const c = CALLIN_BY_ID[id], p = G.player; G.pods.push({ kind: c.pod, x: p.x + dx, y: p.y, ang: 0, source: c, fall: 0.01, landed: false, used: false, life: 0 }); updatePods(0.05); },
    on(v, list) { v.deploy = 0; const p = G.player; p.x = v.x + 30; p.y = v.y; p.inv = 0; return list === 'mech' ? walkerInteract(p) : roverInteract(p); },
  };
};
await page.evaluate(lib);

console.log('data, codes, costs, saves');
check(await page.evaluate(() => {
  const o = {}, ids = ['skiff', 'bulwarkmech'], codes = CALLINS.filter(c => c.code);
  o.there = ids.every(i => CALLIN_BY_ID[i] && CALLINS.includes(CALLIN_BY_ID[i]) && loPickable(CALLIN_BY_ID[i]) && loSection(CALLIN_BY_ID[i]).k === 'vehicle' && stratagemFamily(i).key === 'vehicle');
  o.codes = CALLIN_BY_ID.skiff.code === 'LDRRU' && CALLIN_BY_ID.bulwarkmech.code === 'LDURL' && codes.every(a => codes.every(b => a === b || !a.code.startsWith(b.code)));
  o.icons = ids.every(i => ICON[i] && WSIL[i] && MENU_ART.ICONS[i] && MENU_ART.sceneKit.SCENE_OF[i]);
  o.ship = ids.every(i => SM_DEPTS.some(d => d.strat.includes(i)));
  o.costs = [...ids, 'vo_rotary', 'vo_launcher'].every(i => UNLOCK_COST[i] && !isUnlocked(i)) && UNLOCK_COST.walker.c === 10;
  const s = sanitizeSave({ level: 3, vopt: { walker: 'vo_rotary', rover: 7, evil: 'x' } }), old = sanitizeSave({ level: 5, best: 5 });
  o.save = s.vopt.walker === 'vo_rotary' && !('rover' in s.vopt) && !('evil' in s.vopt) && JSON.stringify(old.vopt) === '{}';
  SAVE.vopt = { walker: 'vo_rotary' }; o.locked = vehPick('walker', WALKER) === WALKER; SAVE.vopt = { walker: 'nonsense' }; o.bad = vehPick('walker', WALKER) === WALKER; SAVE.vopt = {};
  o.def = vehPick('walker', WALKER) === WALKER && vehPick('rover', ROVER) === ROVER;
  return o;
}), { there: 'both stratagems are pickable vehicles', codes: 'codes are right and none is a prefix of another', icons: 'icons, silhouettes and previews', ship: 'listed in Ship Management', costs: 'new gear is locked, the walker keeps its price', save: 'vopt is sanitised and old saves load', locked: 'an option you do not own is not used', bad: 'unknown options fall back', def: 'default options are the old vehicles' });

console.log('the option picker');
check(await page.evaluate(async () => {
  const o = {}; SAVE.unlocked = START_UNLOCKED.concat('rover', 'walker'); SAVE.samples = { c: 8, r: 1 }; SAVE.vopt = {}; showStart(); setBriefTab('loadout'); LO.focus = 'walker'; LO.hover = null; loInfo(true);
  const b = i => document.querySelector('[data-vopt="walker:' + i + '"]'); o.shown = !!b(1) && !!b(1).querySelector('.t-cost');
  b(1).click(); o.bought = SAVE.samples.c === 0 && SAVE.samples.r === 0 && isUnlocked('vo_rotary') && SAVE.vopt.walker === 'vo_rotary' && b(1).getAttribute('aria-pressed') === 'true'; o.trait = loTraits(CALLIN_BY_ID.walker).some(t => /rotary/i.test(t));
  b(0).click(); o.back = !SAVE.vopt.walker && vehPick('walker', WALKER) === WALKER; b(1).click(); o.free = SAVE.vopt.walker === 'vo_rotary' && SAVE.samples.c === 0;
  LO.focus = 'rover'; loInfo(true); document.querySelector('[data-vopt="rover:1"]').click(); o.poor = !SAVE.vopt.rover && !isUnlocked('vo_launcher');
  LO.focus = 'skiff'; loInfo(true); o.none = !document.querySelector('[data-vopt]'); return o;
}), { shown: 'the walker shows its options with the price', bought: 'a click pays once and fits it', trait: 'traits follow the fitted gun', back: 'the old gun is one click away', free: 'an owned option costs nothing to refit', poor: 'too few samples buys nothing', none: 'other stratagems have no picker' });

console.log('Kite Skiff');
check(await page.evaluate(() => {
  const o = {}; SAVE.unlocked.push('skiff', 'bulwarkmech', 'vo_launcher'); SAVE.loadout = ['skiff', 'bulwarkmech', 'walker', 'rover']; const p = T.begin(); buildActive();
  T.land('skiff'); const c = G.rovers[0]; o.land = !!c && c.K === SKIFF && G.pods.length === 0; o.board = T.on(c) && p.car === c;
  const run = (st, sh, sec) => { for (let i = 0; i < sec * 60; i++) skiffStep(st, 1, 0, sh, 1 / 60); return Math.hypot(st.vx, st.vy); }, S = () => ({ a: 0, vx: 0, vy: 0, steer: 0 });
  const v = run(S(), false, 6), q = S(); run(q, false, 3); const vb = run(q, true, 0.9); o.fast = v > ROVER.maxSpd * 1.2 && v <= SKIFF.maxSpd + 1 && vb > v * 1.2; run(q, true, 2); o.spent = q.bstLock && !q.boosting && q.bst < 1; const e0 = q.bst; run(q, false, 5); o.refill = q.bst > 0.95 && e0 < 0.6;
  const g = S(); run(g, false, 3); for (let i = 0; i < 12; i++) skiffStep(g, 0, 1, false, 1 / 60); o.drift = Math.abs(g.slip) > 80;
  c.x = p.x = 2000; c.y = p.y = 2000; const keep = rocksAt; let rk = { x: 2030, y: 2000, r: 30 }; rocksAt = () => [rk]; c.a = 0; c.vx = 400; c.vy = 0; roverCollide(c); o.over = c.vx > 390 && c.lift > 0;
  const hp0 = p.hp; rk = { x: c.x + 60, y: 2000, r: 50 }; c.vx = 500; c.vy = 0; c.crashT = 0; roverCollide(c); rocksAt = keep; o.thrown = !p.car && p.ragT > 0 && p.hp < hp0 && !p.dead;
  p.ragT = 0; p.hp = 100; c.hp = c.maxHp; c.vx = c.vy = 0; T.on(c); T.clear();
  c.a = 0; T.aim(c.x - 300, c.y); mouse.down = true; c.fireT = 0; c.heat = 0; skiffFire(p, c, 0.016); const b = BULLETS.find(b => b.on); o.ahead = !!b && b.vx > 900 && Math.abs(b.vy) < 80; for (let i = 0; i < 700 && !(c.hot > 0); i++) skiffFire(p, c, 0.016); o.heat = c.hot > 0; T.clear(); c.hot = 0;
  o.keys = roverKey('KeyG') && !roverKey('Space'); HUD.reset(); updateHUD(0.016); o.hud = document.getElementById('wName').textContent === 'KITE SKIFF' && /BOOST/.test(document.getElementById('magPips').textContent);
  p.inv = 0; p.hp = 100; hurtPlayer(1e4 / G.diff.dmg, false); buildAlienGrid(); updateRovers(0.016); o.dies = !p.car && !G.rovers.includes(c) && !p.dead; return o;
}), { land: 'the pod drops a skiff', board: 'E gets on', fast: 'faster than the rover, faster still on boost', spent: 'boost runs out and locks until Shift is let go', refill: 'and refills', drift: 'it slides through turns', over: 'small rocks pass under it', thrown: 'a big rock at speed throws you off, hurt but alive', ahead: 'guns fire where the nose points, not at the cursor', heat: 'guns overheat', keys: 'kit keys are swallowed, stratagems are not', hud: 'HUD shows it', dies: 'a dead skiff throws you off' });

console.log('Hearthguard');
check(await page.evaluate(() => {
  const o = {}, p = T.begin(); T.land('bulwarkmech'); const wk = G.walkers[0]; o.land = !!wk && wk.K === HEARTH; o.board = T.on(wk, 'mech') && p.mech === wk; const step = s => { for (let i = 0; i < s * 60; i++) { hearthTick(wk, 1 / 60); hearthGuns(p, wk, 1 / 60); } };
  wk.torsoA = 0; step(0.05); T.clear(); T.aim(wk.x + 200, wk.y); const f0 = wk.ammo; wk.fireT = 0; mouse.down = true; step(0.3); const b = BULLETS.find(b => b.on); o.flame = b && b.flame && b.pen == null && wk.ammo < f0; T.clear();
  mouse.rdown = true; step(0.4); o.up = hearthShield(wk) && HEARTH.mul(wk) < 0.7; wk.hp = wk.maxHp; p.inv = 0; hurtPlayer(50, false, wk.x + 200, wk.y); o.front = wk.hp === wk.maxHp && wk.shHp < HEARTH.sh.hp; const h = wk.shHp; hurtPlayer(50, false, wk.x - 200, wk.y); o.back = wk.hp < wk.maxHp && wk.shHp === h;
  G.hitBy = 'your own explosion'; const h2 = wk.hp; hurtPlayer(50, false, wk.x + 200, wk.y); G.hitBy = null; o.own = wk.hp < h2 && wk.shHp === h;
  const s = T.put('skitter', wk.x + 80, wk.y), k = T.put('brute', wk.x + 85, wk.y + 30), z = T.put('skitter', wk.x - 80, wk.y), kx = k.hp, n0 = wk.ammo; mouse.down = true; step(0.05); o.shove = s.hp <= 0 || s.stun > 0.5; o.heavy = k.hp < kx && k.stun > 0; o.behind = z.hp === z.maxHp || !(z.stun > 0); o.noflame = wk.ammo === n0; T.clear();
  mouse.rdown = true; step(0.3); hurtPlayer(5000 / G.diff.dmg, false, wk.x + 200, wk.y); o.breaks = wk.shHp === 0 && wk.shOut > 0; const alive = walkerAlive(wk); mouse.rdown = false; if (alive) { step(HEARTH.sh.broke + 0.1); o.returns = wk.shHp > 0; }
  else { const w2 = spawnWalker(wk.x, wk.y, HEARTH); hearthTick(w2, 0.01); w2.shHp = 0; w2.shOut = 1; for (let i = 0; i < 80; i++) hearthTick(w2, 1 / 60); o.returns = w2.shHp > 0; }
  const w3 = spawnWalker(2000, 2000, HEARTH); if (p.mech) exitWalker(p, true); p.x = 2030; p.y = 2000; p.ragT = 0; T.on(w3, 'mech'); hearthTick(w3, 0.01); HUD.reset(); updateHUD(0.016); o.hud = /HEARTHGUARD/.test(document.getElementById('wName').textContent) && /SHIELD/.test(document.getElementById('stimTxt').textContent) && /FUEL/.test(document.getElementById('roundTxt').textContent);
  w3.ammo = 0; pilotWalker(p, 0.016); o.stay = p.mech === w3; p.inv = 0; hurtPlayer(1e6, false); o.doom = !p.mech && !p.dead && w3.doom > 0; o.limit = usesLeft(CALLIN_BY_ID.bulwarkmech) === 2; return o;
}), { land: 'the pod drops a Hearthguard', board: 'E boards it', flame: 'left mouse burns fuel and ignores armour', up: 'right mouse raises the shield and slows it', front: 'the shield takes hits from the front', back: 'hits from behind reach the hull', own: 'your own blasts are not blocked', shove: 'a shove throws small bugs back', heavy: 'and staggers a brute', behind: 'nothing behind it is touched', noflame: 'no flames while the shield is up', breaks: 'it breaks', returns: 'and comes back', hud: 'HUD shows fuel and shield', stay: 'an empty tank does not eject you: the shield still works', doom: 'a breach ejects the pilot', limit: 'two per mission' });

console.log('options in the field, drawing');
check(await page.evaluate(() => {
  const o = {}, p = T.begin(); SAVE.vopt = { walker: 'vo_rotary', rover: 'vo_launcher' }; T.land('walker'); T.land('rover', -90); const wk = G.walkers[0], c = G.rovers[0]; o.picked = wk.K === VEH_ROTARY && c.K === VEH_LAUNCH;
  T.on(wk, 'mech'); wk.torsoA = 0; T.aim(wk.x + 300, wk.y); wk.fireT = 0; mouse.down = true; for (let i = 0; i < 20; i++) walkerGuns(p, wk, 1 / 60); o.spin = wk.ammo === 600; for (let i = 0; i < 90; i++) walkerGuns(p, wk, 1 / 60); o.rate = wk.ammo < 585 && wk.ammo > 565; o.same = Math.abs(VEH_ROTARY.ammo * VEH_ROTARY.dmg / (WALKER.ammo * WALKER.dmg) - 1) < 0.05; T.clear(); exitWalker(p, true);
  T.on(c); c.gunA = 0; T.aim(c.x + 250, c.y); mouse.down = true; c.fireT = 0; vehLauncher(p, c, 0.016); const b = BULLETS.find(b => b.on); o.shell = b && b.blast && b.tx != null && Math.hypot(b.tx - c.x, b.ty - c.y) < 330 && /^your/.test(b.src); T.clear();
  exitRover(p, true); SAVE.vopt = {}; o.stock = spawnWalker(1000, 1000).K === WALKER && spawnRover(1200, 1000).K === ROVER;
  G.walkers.length = G.rovers.length = 0; G.world.rocks = []; for (const c of G.world.grid) c.length = 0;
  for (const [f, K, x] of [[spawnWalker, HEARTH, 60], [spawnWalker, VEH_ROTARY, -90], [spawnRover, SKIFF, 160], [spawnRover, VEH_LAUNCH, -170]]) f(p.x + x, p.y + 40, K).deploy = 0;
  const w = G.walkers; w[w.length - 1].spent = 3; for (let i = 0; i < 4; i++) { updateWalkers(0.016); updateRovers(0.016); G.t += 0.016; draw(0.016); } const s = G.rovers.find(r => r.K === SKIFF); T.on(s); for (let i = 0; i < 3; i++) { keys.KeyD = true; mouse.down = true; driveRover(p, 0.016); draw(0.016); updateHUD(0.016); } keys.KeyD = false; o.drew = true; return o;
}), { picked: 'pods bring the fitted options', spin: 'the rotary gun spins up first', rate: 'then fires 20 a second', same: 'same total damage as the cannon belt', shell: 'the launcher bursts at the crosshair and names you', stock: 'without options the old vehicles land', drew: 'everything draws top-down' });

console.log('2.5D');
await page.close(); const p25 = await fx.open('?view=25d'); await p25.evaluate(lib);
check(await p25.evaluate(async () => {
  const o = {}; SAVE.unlocked = START_UNLOCKED.concat('skiff', 'bulwarkmech', 'walker', 'rover', 'vo_rotary', 'vo_launcher'); SAVE.loadout = ['skiff', 'bulwarkmech', 'walker', 'rover']; SAVE.vopt = { walker: 'vo_rotary', rover: 'vo_launcher' }; const p = T.begin(5); buildActive(); await PL25.wait;
  const F = pl25Files('', G.world).join(' '); o.files = ['veh-skiff', 'veh-rider', 'veh-hearth', 'veh-hshield', 'veh-rotary', 'veh-rgl', 'mech-legs', 'mech-rover'].every(n => F.includes(n)) && !/mech-torso|mech-rgun/.test(F);
  SAVE.vopt = {}; SAVE.loadout = ['walker', 'rover']; const F2 = pl25Files('', G.world).join(' '); o.lean = !F2.includes('veh-') && F2.includes('mech-torso') && F2.includes('mech-rgun'); SAVE.loadout = ['skiff', 'bulwarkmech', 'walker', 'rover'];
  const N = []; for (const n in PL25.at) if (/^(veh-|mech-)/.test(n)) N.push(PL25.at[n].f.c, PL25.at[n].f.s); for (let t = 0; t < 200 && N.some(f => f && !pimg(f)); t++) await new Promise(r => setTimeout(r, 50));
  const seen = new Set(), cell = pl25Cell; pl25Cell = (...a) => { seen.add(a[0]); return cell(...a); };
  for (const [f, K, x] of [[spawnWalker, HEARTH, 60], [spawnWalker, VEH_ROTARY, -90], [spawnRover, SKIFF, 160], [spawnRover, VEH_LAUNCH, -170]]) f(p.x + x, p.y + 40, K).deploy = 0;
  G.cam.x = p.x; G.cam.y = p.y; for (let i = 0; i < 3; i++) { updateWalkers(0.016); updateRovers(0.016); G.t += 0.016; draw(0.016); } const s = G.rovers.find(r => r.K === SKIFF); T.on(s); draw(0.016); const m = pl25MachMuzzle(s.x + Math.cos(s.a) * 38, s.y + Math.sin(s.a) * 38); o.muzzle = !!m && m.z > 8 && m.z < 24; pl25Cell = cell;
  o.drawn = ['veh-skiff', 'veh-rider', 'veh-hearth', 'veh-hshield', 'veh-rotary', 'veh-rgl', 'mech-legs'].filter(n => !seen.has(n)).length === 0; return o;
}), { files: 'a mission loads the sheets of what you bring, and not the guns you replaced', lean: 'and none of them otherwise', muzzle: 'shots leave at the skiff guns', drawn: 'all of it draws from its own 2.5D sheets' });
await fx.close(); console.log(n + ' checks passed');
