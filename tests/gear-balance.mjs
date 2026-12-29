// The rules added by the 28 December balance pass (docs/balance-2026-12-28.md).
import { game } from './harness.mjs';
import assert from 'node:assert/strict';
const { page, close } = await game({ freeze: true });
const r = await page.evaluate(() => {
  const o = {}; window.__faction = 'bugs';
  const arena = () => {
    startMission(3); hideScreen(); const w = G.world, p = G.player; G.intro = null; G.started = true; G.state = 'play'; input.active = true; p.dropT = 0; p.inv = 0; p.x = 1800; p.y = 1800;
    w.rocks.length = 0; for (const c of w.grid) c.length = 0; w.nests.length = 0; w.outposts = []; w.props = []; w.pools = []; w.hazard = null; w.weather = null; G.hz = null; G.aliens.length = 0; G.patrols.length = 0; G.cam.x = 1800; G.cam.y = 1800; return p;
  };
  const put = (t, x, y, hp) => { const a = spawnAlien(t, x, y, true, true); a.emerge = 0; a.shield = false; a.front = undefined; a.hp = a.max = hp || a.hp; a.ang = Math.PI; return a; };
  const run = (n, f) => { for (let i = 0; i < n; i++) { if (f) f(i); simulationStep(); } };
  let p = arena();
  { // Orbital Lance: the biggest, then two more heavies; light units are left alone
    const T = put('titan', 2000, 1800, 9000), B = put('brute', 1920, 1800), C = put('charger', 2110, 1880), D = put('brute', 2000, 2010, 5000), s = put('skitter', 2090, 1700);
    buildAlienGrid(); fireLance({ x: 2000, y: 1800 }); o.lance = T.hp < 6000 && [B, C, D].filter(a => a.hp < a.max).length === 2 && s.hp === s.max; }
  p = arena(); { // stunned by a field: +30%, and only while it lasts; a zero hold doesn't break an attack
    const a = put('brute', 2000, 1800, 5000), hit = () => { const h = a.hp; damageAlien(a, 100, 1, 0, true, undefined); return h - a.hp; };
    const plain = hit(); buildAlienGrid(); stunArea(2000, 1800, 100, 6, 3.5, 1.5, true); const held = hit(); a.stun = 0; a.frail = G.t - 1; const after = hit(); a.state = 1; stunArea(2000, 1800, 100, 2, 0, 0);
    o.frail = Math.abs(held / plain - FRAIL) < 0.01 && after === plain && a.state === 1; }
  p = arena(); { // a shield pack that breaks pushes small enemies off
    p.pack = makePack('shieldpack'); p.pack.sh = 1; const a = put('skitter', 1840, 1800); buildAlienGrid(); hurtPlayer(5, false, 1840, 1800); updatePack(p, STEP); o.burst = a.x > 1875 && a.stun > 1 && !p.pack.burst; }
  p = arena(); { // the rocket sentry's direct hit goes through a brute's plate
    const t = { type: 'rsentry', x: 1700, y: 1800, ang: 0, ammo: 5, maxAmmo: 5, life: 50, maxLife: 50, fireT: 0, target: null, retarget: 0, losT: 0, ringT: 3 }; G.turrets.push(t); p.x = 1400;
    const a = put('brute', 2000, 1800); let n = 0; while (a.hp > 0 && n++ < 240) { a.x = 2000; a.y = 1800; a.ang = Math.PI; a.stun = 9; simulationStep(); } o.rocket = a.hp <= 0 && t.ammo >= 3; }
  for (const k of ['hmgnest', 'atnest']) { p = arena(); // mounted guns hit what stands against the barrel
    EMP.list.length = 0; const e = spawnEmplace(k, 1800, 1800, 0) || EMP.list[0]; e.deploy = 0; const a = put('brute', 1846, 1800, 5000); p.emp = e; e.man = true; const h = a.hp;
    run(20, () => { a.x = 1846; a.y = 1800; a.stun = 9; mouse.sx = w2sx(2300); mouse.sy = w2sy(1800); mouse.down = true; }); mouse.down = false; o[k] = a.hp < h; p.emp = null; e.man = false; }
  p = arena(); { // Searline: at full build-up it goes through a front plate
    const w = makeWeapon('beam'), d = w.def; p.weapons[1] = w; p.cur = 1; const a = put('brute', 1950, 1800, 50000), loss = []; let last = a.hp;
    run(150, i => { a.x = 1950; a.y = 1800; a.ang = Math.PI; a.stun = 9; mouse.sx = w2sx(1950); mouse.sy = w2sy(1800); mouse.down = true; if (i % 30 === 29) { loss.push(last - a.hp); last = a.hp; } }); mouse.down = false; o.melt = loss[4] > d.dmgMax * 0.5 * 0.9 && loss[4] > loss[1] * 2; o.loss = loss; }
  { SAVE.nade = 'frag'; const f = maxNades(); SAVE.nade = 'contact'; SAVE.unlocked.push('contact'); o.contact = maxNades() === f + 2; SAVE.nade = 'frag'; }
  p = arena(); { // Hellpod Bay II and III
    SAVE.ship = { hellpod: 2 }; const a = put('skitter', 1950, 1800, 500), b = put('skitter', 1858, 1800, 500); buildAlienGrid(); landImpact(1800, 1800, true, null); o.nose = !(a.stun > 1) && b.stun > 1 && b.hp < 500; 
    const c = put('skitter', 1920, 1800, 500); buildAlienGrid(); landImpact(1800, 1800, true, null); o.nose = o.nose && c.stun > 1 && c.hp === 500;
    G.aliens.length = 0; SAVE.ship = { hellpod: 3 }; p.dropT = 0.01; run(1); o.safe = p.inv > 4; SAVE.ship = {}; }
  p = arena(); { const n = G.stratUsed; startExtraction(); o.extract = G.stratUsed === n + 1; }
  { const c = CALLINS.map(c => c.code), bad = []; for (const x of c) for (const y of c) if (x !== y && y.startsWith(x)) bad.push(x + ' ' + y); o.codes = !bad.length && new Set(c).size === c.length; }
  o.free = !UNLOCK_COST.gas && !UNLOCK_COST.arc;
  return o;
});
console.log(JSON.stringify(r)); await close();
for (const k in r) if (k !== 'loss') assert.ok(r[k], k);
console.log('gear balance rules ok');
