// Gear pack throwables (js/05g-throwables.js, js/13-throwables.js): what the four really do, flat and with heights, locks and menus.
import { game } from './harness.mjs';
const fx = await game({ freeze: true, init: () => localStorage.setItem('liberty.guide.seen', '1') }); let fail = 0;
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) fail++; };
const prep = () => {
  const ids = ['sinkhole', 'thermite', 'choir', 'knives']; document.getElementById('diffPick')?.remove(); GUIDE.end(); hideScreen(); SAVE.tutDone = true; SAVE.diffSet = true; SAVE.difficulty = 1; SAVE.ship = {}; SAVE.xp = 0; SAVE.armour = 'oathline'; G.wantTut = false; window.__colossus = 'off'; window.__faction = 'bugs';
  window.TICK = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) { G.t += dt; buildAlienGrid(); updatePlayer(dt); updateAliens(dt); buildAlienGrid(); updateBullets(dt); updateCallins(dt); updateEffects(dt); } };
  window.FRESH = k => { SAVE.unlocked = START_UNLOCKED.concat(ids); SAVE.nade = k; startMission(2); G.state = 'play'; G.intro = null; G.started = true; G.tut = null; G.hz = null; G.aliens.length = 0; G.patrols = []; G.world.nests.forEach(n => { n.spawnT = 1e9; });
    const p = G.player, w = G.world; w.rocks.length = 0; w.grid && Object.values(w.grid).forEach(c => { if (Array.isArray(c)) c.length = 0; }); w.props.length = 0; for (const b of BULLETS) b.on = false; input.active = false; clearKeys(); mouse.down = false; G.maxAliens = 200;
    Object.assign(p, { dropT: 0, climbT: 0, reinforce: 0, inv: 0, hp: 100, dead: false, nades: maxNades(), ang: 0, vx: 0, vy: 0 }); return p; };
  window.POINT = (dx, dy) => { const p = G.player; aimPoint = () => ({ x: p.x + dx, y: p.y + dy }); p.ang = Math.atan2(dy, dx); };
  window.FOE = (t, dx, dy, aggro) => { const a = spawnAlien(t, G.player.x + dx, G.player.y + dy, !!aggro, true); a.emerge = 0; if (!aggro) { a.wanderT = 99; a.wx = a.x; a.wy = a.y; } return a; };
  window.NADE = (k, x, y, o) => { const n = Object.assign({ x, y, sx: x, sy: y, tx: x, ty: y, t: 1, flight: 0.01, fuse: 0, k, h: 0, landed: true }, o); nadeBlast(n); };
};
const rules = () => {
  const o = {}, h25 = !!G.world.h25; let p, a;
  // Sinkhole: pulls small ones in, barely a brute, not a titan; then one blast that hurts them and you
  p = FRESH('sinkhole'); o.carry = maxNades() === 2; const X = p.x, Y = p.y; p.x -= 500;
  a = [FOE('skitter', 500 + 150, 0), FOE('spitter', 500, 140), FOE('brute', 500 - 130, 0), FOE('titan', 500, -150), FOE('skitter', 500 + 260, 0)]; for (const q of a) { q.stun = 5; q.x0 = q.x; q.y0 = q.y; } const hp = a.map(q => q.hp), ex = [], e0 = explode; explode = (...v) => { ex.push(v); return e0(...v); };
  NADE('sinkhole', X, Y); TICK(110); const D = q => Math.hypot(q.x - X, q.y - Y), M = q => Math.hypot(q.x - q.x0, q.y - q.y0);
  o.pull = D(a[0]) < 45 && D(a[1]) < 45; o.heavy = M(a[2]) > 8 && M(a[2]) < 80 && M(a[3]) < 3; o.out = M(a[4]) < 5; o.wait = ex.length === 0; TICK(20); explode = e0;
  o.boom = ex.length === 1 && ex[0][3] === WPY_NADE.sinkhole.dmg && a[0].hp <= 0 && a[1].hp <= 0 && a[2].hp < hp[2] && !THW.sinks.length; o.sinkR = THW.sink.r === WPY_NADE.sinkhole.r && THW.sink.t === WPY_NADE.sinkhole.dur;
  // Limpet: thrown over a skitter at a brute's armoured front: sticks, rides along, about 800 through armour
  p = FRESH('thermite'); a = FOE('charger', 200, 0); a.ang = Math.PI; a.hp = a.max = 5000; a.stun = 20; const s = FOE('skitter', 90, 0); s.stun = 20; const sh = s.hp; POINT(200, 0); throwGrenade(); o.count = p.nades === maxNades() - 1; TICK(90);
  o.stick = THW.burns.length === 1 && THW.burns[0].a === a; a.x += 60; TICK(2); o.ride = !!THW.burns[0] && Math.abs(THW.burns[0].x - a.x) < a.r; TICK(260); const dealt = 5000 - a.hp; o.limpet = Math.abs(dealt - WPY_NADE.thermite.dmg) < 40 && s.hp === sh && !THW.burns.length; o.dealt = dealt;
  a = FOE('brute', 220, 0); a.stun = 20; a.hp = 30; NADE('thermite', a.x, a.y, { hitA: a }); TICK(20); o.falls = a.hp <= 0 && THW.burns.length === 1 && !THW.burns[0].a; // its host dies: it drops and burns on
  p = FRESH('thermite'); const nst = G.world.nests[0], h = nst.holes[0]; p.x = h.x - 200; p.y = h.y; POINT(200, 0); throwGrenade(); TICK(60); const open = !h.dead; TICK(90); o.hole = open && h.dead;
  // Choirboy: unaware and hunting enemies walk over; nobody learns where the soldier is; bitten to pieces it pops early
  p = FRESH('choir'); p.x -= 600; const cx = p.x + 600, cy = p.y; a = [FOE('skitter', 600 + 300, 0), FOE('spitter', 600, 250), FOE('hunter', 600 - 200, 60, true)]; NADE('choir', cx, cy); const q = THW.lures[0]; TICK(200);
  o.lure = a.every(b => Math.hypot(b.x - cx, b.y - cy) < 60); o.quiet = !a[0].aggro && !a[0].spotted && !a[1].aggro; o.bitten = q.hp < THW.choir.hp && p.hp === 100; TICK(300); o.popped = !THW.lures.length && a.some(b => b.stun > 0);
  NADE('choir', cx, cy); const q2 = THW.lures[0]; TICK(30); for (let i = 0; i < 99 && q2.hp > 0; i++) q2.bite(a[0]); TICK(1); o.broken = !THW.lures.length && q2.gone;
  // Pinions: silent, straight, triple on the unaware, light armour, picked up again
  p = FRESH('knives'); o.many = maxNades() === 8; a = FOE('spewer', 200, 0); a.stun = 20; const back = a.hp; a.ang = Math.PI; a.sus = 0; POINT(200, 0); let n = p.nades; throwGrenade(); throwGrenade(); o.rate = p.nades === n - 1; G.noise = 0; TICK(30); o.triple = Math.round(back - a.hp); o.noise = !G.noise; a.stun = 20; TICK(20); const h1 = a.hp; throwGrenade(); TICK(30); o.once = Math.round(h1 - a.hp);
  o.lie = THW.stuck.length === 2; n = p.nades; const k = THW.stuck[0]; p.x = k.x - 5; p.y = k.y; TICK(3); o.pick = p.nades > n && THW.stuck.length < 2;
  p.nades = 5; POINT(0, 300); G.aliens.length = 0; THW.stuck.length = 0; TICK(20); throwGrenade(); TICK(60); o.far = THW.stuck.length === 1 && Math.hypot(THW.stuck[0].x - p.x, THW.stuck[0].y - p.y) > 200;
  startMission(2); o.reset = !THW.stuck.length && !THW.sinks.length && !THW.burns.length && !THW.lures.length; o.h25 = h25;
  // the thrown ones go off when the menu says
  o.fuse = ['sinkhole', 'choir'].map(id => { FRESH(id); POINT(100, 0); throwGrenade(); const f = G.nades[0]; let t = 0; while (G.nades.length && t < 300) { TICK(1); t++; } return Math.round(t / 6) / 10; });
  for (const id of ['sinkhole', 'thermite', 'choir', 'knives']) { const pl = FRESH(id); FOE('brute', 150, 0, true); POINT(150, 0); throwGrenade(); for (let i = 0; i < 40; i++) { TICK(4); G.cam.x = pl.x; G.cam.y = pl.y; draw(1 / 60); } }
  return o;
};
const report = (o, view) => {
  check(o.carry && o.pull && o.heavy && o.out, view + ': the Sinkhole pulls small enemies in, heavies barely, a titan not at all'); check(o.wait && o.boom && o.sinkR, view + ': then it collapses once, with the damage the menu shows');
  check(o.count && o.stick && o.ride && o.limpet, view + ': the Limpet skips the skitter, sticks to the charger and burns ' + Math.round(o.dealt) + ' through its plate'); check(o.falls && o.hole, view + ': it drops when its host dies, and burns a bug hole shut');
  check(o.lure && o.quiet && o.bitten && o.popped && o.broken, view + ': the Choirboy draws them without revealing the soldier, then pops with a stun; breaks when bitten enough ' + JSON.stringify([o.lure, o.quiet, o.bitten, o.popped, o.broken]));
  check(o.many && o.rate && o.noise && o.triple === 180 && o.once === 60, view + ': a Pinion does 180 unseen and 60 seen, without a sound (' + o.triple + ', ' + o.once + ')'); check(o.lie && o.pick && o.far, view + ': knives lie where they fell and are picked up again'); check(o.reset && Math.abs(o.fuse[0] - 1.1) < 0.35 && Math.abs(o.fuse[1] - 1.1) < 0.35, view + ': a new mission clears everything; fuses ' + o.fuse);
};
const errs = (o, v) => { const bad = Object.entries(o).filter(([, x]) => x === false).map(([k]) => k).join(); if (bad) console.log('       ' + v + ' false: ' + bad); };
await fx.page.evaluate(prep); let o = await fx.page.evaluate(rules); report(o, 'flat'); errs(o, 'flat');
const m = await fx.page.evaluate(() => {
  const ids = ['sinkhole', 'thermite', 'choir', 'knives'], o = {}; replaceSave({ tutDone: true, samples: { c: 200, r: 20 }, loadout: DEFAULT_LOADOUT.slice(), nade: 'sinkhole' });
  o.locked = nadeId() === 'frag' && ids.every(id => !isUnlocked(id) && UNLOCK_COST[id].c >= 4); o.old = JSON.stringify(sanitizeSave({ nade: 'frag' }).nade) === '"frag"';
  SAVE.diffSet = true; TERM.open(); TERM.go('weaponry', 'throwable'); const c0 = SAVE.samples.c; WPY.sel.throwable = 'knives'; weaponryRefresh(true); document.querySelector('#wpyEquip').click();  document.querySelector('#wpyEquip').click(); o.buy = isUnlocked('knives') && c0 - SAVE.samples.c === UNLOCK_COST.knives.c && SAVE.nade === 'knives';
  o.menu = ids.every(id => WPY_CLASS[id] && WPY_BLURB[id] && wpyTraits(id).length > 3 && wpyStats(id).length === 5 && wpyRealArt(id)); return o;
});
check(m.locked && m.old && m.buy, 'locked behind samples, bought and equipped on the Weaponry terminal'); check(m.menu, 'class, blurb, traits, stats and a render for each');
await fx.page.close(); fx.page = await fx.open('?view=25d'); await fx.page.evaluate(prep); o = await fx.page.evaluate(rules); check(o.h25, 'the tilted view has heights'); report(o, '2.5D'); errs(o, '2.5D');
if (fx.errors.length) { fail++; console.error(fx.errors.join('\n')); }
await fx.browser.close(); console.log(fail ? fail + ' FAILED' : 'all good'); process.exit(fail ? 1 : 0);
