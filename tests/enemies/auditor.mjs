/* Auditor (js/04o-auditor.js): perch, deploy, aim, lock, shot and every way out of it, rush, limits, both views. node tests/enemies/auditor.mjs [only=flat|25d] [shots=dir] */
import { game } from '../harness.mjs';
import assert from 'node:assert/strict';
const arg = k => (process.argv.find(s => s.startsWith(k + '=')) || '').split('=')[1], only = arg('only'), shots = arg('shots'), t0 = Date.now();
const setup = () => {
  window.step = (n, fn) => { for (let i = 0; i < n; i++) { G.t += 1 / 60; buildAlienGrid(); updatePlayer(1 / 60); updateAliens(1 / 60); buildAlienGrid(); updateBullets(1 / 60); updateCallins(1 / 60); updateEffects(1 / 60); updateMission(1 / 60); if (fn && fn(i)) return i; } return -1; };
  window.clean = () => {
    G.aliens.length = 0; SPECIALS.auditor.start(); G.fires.length = G.booms.length = G.shields.length = G.smokes.length = EMP.list.length = 0; G.patrols = []; BULLETS.forEach(b => { b.on = false; }); const P = G.player; for (const c of Object.keys(keys)) keys[c] = false;
    Object.assign(P, { dead: false, hp: 100, dropT: 0, stam: 1, stims: 3, healT: 0, diveT: 0, proneT: 0, ragT: 0, jumpT: 0, inv: 0, vx: 0, vy: 0, sprint: false }); injClear(P);
    if (!window.SPOT) { const w = G.world; let best = 1e9; for (let i = 0; i < 5000; i++) { const x = 700 + (i * 137) % (w.W - 1400), y = 700 + (i * 331) % (w.H - 1400); let bad = 0; for (let k = 0; k <= 36; k++) { const X = x + k * 18; if (rockHit(X, y, 16) || auProp(X, y) || bulletFabAt(X, y)) bad++; if (w.h25 && Math.abs(h25At(X, y) - h25At(x, y)) > 5) bad++; } for (const n of w.nests) if (d2(x, y, n.x, n.y) < 700 * 700) bad += 20; if (TERR.grid && terrAt(x, y)) bad += 50; if (bad < best) { best = bad; window.SPOT = { x, y }; if (!bad) break; } } window.SPOTBAD = best; }
    P.x = SPOT.x; P.y = SPOT.y;
  };
  window.put = (...q) => { G.maxAliens = 99; const a = spawnAlien(...q); G.maxAliens = 0; return a; }; // nobody else may spawn
  window.unit = (d, dy) => { const P = G.player, a = put('auditor', P.x + d, P.y + (dy || 0), true); a.emerge = 0; a.aggro = a.spotted = true; a.los = true; a.lastX = P.x; a.lastY = P.y; return a; };
  window.dug = (d = 560, dy) => { const a = unit(d, dy); auDeploy(a); a.ang = Math.PI; a.auWant = 9; return a; }; // already on its perch
  window.till = (a, s, n = 300) => step(n, () => { G.player.vx = G.player.vy = 0; return a.state === s; });
};
for (const view of ['flat', '25d']) {
  if (only && only !== view) continue;
  const g = await game({ freeze: true, init: "window.__specials='auditor'" }), p = await g.open(view === '25d' ? '?view=25d' : '');
  try {
    await p.evaluate(setup);
    const r = await p.evaluate(() => {
      const o = {}, S = AU_ST; startMission(6); G.state = 'play'; G.intro = null; G.maxAliens = 0; G.diffIdx = 1; const P = G.player; clean(); o.h25 = !!G.world.h25; o.on = specialOn(G.world, 'auditor'); o.bad = SPOTBAD;
      // the whole routine from a walk: perch in range with a view, deploy, aim, lock, fire, move to another one
      let a = unit(420, 90), seen = [], was = 0, perches = []; const T = {}; let t = 0;
      step(2600, () => { t++; P.hp = 100; P.x = SPOT.x; P.y = SPOT.y; P.dead = false; if (a.state !== was) { if (T.k != null) (T[was] = T[was] || []).push((t - T.k) / 60); T.k = t; was = a.state; seen.push(was); if (was === S.DEPLOY) perches.push([Math.round(a.x), Math.round(a.y), Math.round(Math.hypot(a.x - P.x, a.y - P.y)), Math.round(h25At(a.x, a.y) - h25At(P.x, P.y))]); } return perches.length >= 3; });
      o.seen = seen.join(''); o.times = Object.fromEntries(Object.entries(T).filter(([k]) => k !== 'k').map(([k, v]) => [k, +(v.reduce((s, x) => s + x, 0) / v.length).toFixed(2)])); o.perches = perches;
      // standing still: hit for about 42
      clean(); a = dug(); till(a, S.LOCK); const h0 = P.hp; o.lockLine = +Math.abs(angDiff(a.aimA, Math.atan2(P.y - a.y, P.x - a.x))).toFixed(3); till(a, S.RECOIL); o.dmg = Math.round((h0 - P.hp) / G.diff.dmg); o.cause = G.lastHit;
      // walking off the line at the lock: a miss, and the slug flies on
      clean(); a = dug(); till(a, S.LOCK); step(40, () => { P.y += 2.6; return a.state === S.RECOIL; }); o.walked = 100 - P.hp; o.reach = Math.round(a.beamL);
      // crossing all the time
      clean(); a = dug(); let n = 0; step(420, () => { P.y += 2.7; if (P.y > SPOT.y + 420) P.y = SPOT.y + 420; if (a.state === S.RECOIL) n = 1; return n; }); o.crossed = 100 - P.hp;
      // a dive as it fires
      clean(); a = dug(); till(a, S.LOCK); step(40, () => { P.diveT = 0.3; P.vx = P.vy = 0; P.x = SPOT.x; P.y = SPOT.y; return a.state === S.RECOIL; }); o.dived = Math.round(100 - P.hp); P.diveT = 0;
      // a dome, smoke and a wall
      clean(); a = dug(); till(a, S.AIM); G.shields.push({ x: P.x, y: P.y, r: 90, t: 30, life: 30 }); till(a, S.RECOIL); o.dome = Math.round(100 - P.hp); o.domeEnd = AUD.end; G.shields.length = 0;
      clean(); a = dug(); till(a, S.AIM); step(10); G.smokes.push({ x: P.x + 200, y: P.y, r: 90, R: 95, life: 9, max: 9 }); o.smokeSees = lineOfSight(a.x, a.y, P.x, P.y); step(60); o.smoke = a.state; G.smokes.length = 0;
      clean(); a = dug(); spawnEmplace('barrier', P.x + 120, P.y); for (const e of EMP.list) { e.t = 9; if (e.dep != null) e.dep = 1; } till(a, S.RECOIL, 400); o.wall = Math.round(100 - P.hp); o.walls = EMP.list.length; EMP.list.length = 0;
      // the lens: crit from the front while it aims, plain when not, and enough damage breaks the aim
      clean(); a = dug(); till(a, S.AIM); let h = a.hp; o.crit = damageAlien(a, 10, 200, 0, false, 1); o.critDmg = h - a.hp; h = a.hp; o.back = damageAlien(a, 10, -200, 0, false, 1); o.backDmg = h - a.hp; damageAlien(a, 14, 200, 0, false, 1); step(2); o.broke = a.state; h = a.hp; damageAlien(a, 10, 200, 0, false, 1); o.plain = h - a.hp;
      // stun drops the aim
      clean(); a = dug(); till(a, S.AIM); stunArea(a.x, a.y, 80, 2, 2, 2); step(20); o.stun = a.state; o.stunBeam = AUD.n;
      // rushed
      clean(); a = dug(200); step(4); o.rush = a.state; const d0 = Math.hypot(a.x - P.x, a.y - P.y); let bolts = 0; step(110, () => { for (const b of BULLETS) if (b.on && b.from === 1) bolts = 1; }); o.gain = Math.round(Math.hypot(a.x - P.x, a.y - P.y) - d0); o.bolts = bolts;
      // one at a time, two on Hard
      const most = di => { clean(); G.diffIdx = di; const A = [dug(560, -60), dug(570, 0), dug(560, 60)]; let m = 0, tot = 0; step(500, () => { P.hp = 100; P.x = SPOT.x; P.y = SPOT.y; const c = A.filter(auAiming).length; m = Math.max(m, c); }); return m; }; o.one = most(1); o.two = most(2); G.diffIdx = 1;
      // its own side, off-screen marks, death
      clean(); a = dug(); const s = put('bailiff', P.x + 260, P.y, false); s.emerge = 0; s.stun = 9; const sh = s.hp; step(400, () => { s.x = (a.x + P.x) / 2; s.y = (a.y + P.y) / 2; return a.state === S.RECOIL; }); o.ownDmg = Math.round(sh - s.hp);
      clean(); a = dug(); till(a, S.AIM); damageAlien(a, 9999, 200, 0); o.dead = a.hp <= 0; step(3); o.left = G.aliens.length; o.snd = !!a.auSnd;
      // tutorial: nothing moves
      clean(); a = dug(); a.state = 0; G.tut = { i: 0, step: 0 }; let sum = ''; try { for (let i = 0; i < 30; i++) SPECIALS.auditor.step(a, 1 / 60, P, -560, 0, 560, true); } catch (e) { sum = String(e); } G.tut = null; o.tut = a.state + sum; return o;
    });
    console.log(view, JSON.stringify(r));
    assert.equal(r.h25, view === '25d'); assert.ok(r.on); assert.match(r.seen, /^2+3456?7?/); assert.ok(r.seen.includes('34567'), 'deploy, watch, aim, lock, recoil: ' + r.seen); assert.ok(r.seen.includes('4823') && r.seen.includes('67'), 'folds up and walks on');
    assert.ok(Math.abs(r.times[3] - 0.6) < 0.05 && Math.abs(r.times[5] + r.times[6] - 1.6) < 0.08, JSON.stringify(r.times));
    assert.equal(r.perches.length, 3); for (let i = 0; i < 3; i++) { assert.ok(r.perches[i][2] > 300 && r.perches[i][2] < 880, 'perch distance'); if (i) assert.ok(Math.hypot(r.perches[i][0] - r.perches[i - 1][0], r.perches[i][1] - r.perches[i - 1][1]) > 120, 'another perch'); }
    assert.ok(r.dmg >= 30 && r.dmg <= 50, 'hit ' + r.dmg); assert.ok(r.lockLine < 0.03); assert.match(String(r.cause), /Auditor/); assert.equal(r.walked, 0); assert.equal(r.crossed, 0); assert.equal(r.dived, 0);
    assert.equal(r.dome, 0); assert.equal(r.domeEnd, 2); assert.equal(r.smokeSees, false); assert.equal(r.smoke, 4); assert.ok(r.walls); assert.equal(r.wall, 0);
    assert.equal(r.crit, 'crit'); assert.ok(Math.abs(r.critDmg - 20) < 0.1); assert.ok(Math.abs(r.backDmg - 10) < 0.1 && r.back !== 'crit'); assert.equal(r.broke, 4); assert.ok(Math.abs(r.plain - 10) < 0.1); assert.ok(r.stun === 0 && r.stunBeam === 0);
    assert.equal(r.rush, 9); assert.ok(r.gain > 60, 'backs off ' + r.gain); assert.ok(r.bolts); assert.equal(r.one, 1); assert.equal(r.two, 2); assert.ok(r.ownDmg > 0 && r.ownDmg <= 20); assert.ok(r.dead && !r.left && !r.snd); assert.equal(r.tut, '0');
    // drawing: every pose and the wreck through the real frame, painted (not the fallback)
    const d = await p.evaluate(async view => {
      const names = view === '25d' ? [...AU25_ALL, 'au-dead', 'au-tum'] : ['aut-travel', 'aut-half', 'aut-aim', 'aut-recoil', 'aut-rifle', 'aut-femur', 'aut-tibia', 'aut-dead'], ok = () => names.every(n => pimg('p25/' + n)); for (let i = 0; i < 300 && !ok(); i++) await new Promise(r => setTimeout(r, 50));
      const o = { art: ok() }, S = AU_ST; clean(); updateZoom(1); const P = G.player, cam = (x, y) => { G.cam.x = x; G.cam.y = y; }; let a = unit(150, 0), n = 0; cam(P.x + 80, P.y);
      const ds = [['walk', S.WALK, 0], ['deploy', S.DEPLOY, 0.5], ['aim', S.AIM, 1], ['lock', S.LOCK, 1], ['recoil', S.RECOIL, 1], ['rush', S.RUSH, 0]];
      for (const [, st, dep] of ds) { a.state = st; a.auDep = dep; a.stT = 0.3; a.aimA = a.ang = Math.PI; a.beamL = auRay(a, false); a.beamZ = AUD.ez; G.t += 0.03; draw(1 / 60); n++; } a.burn = 1; a.flash = 0.1; draw(1 / 60); a.stun = 1; draw(1 / 60); a.stun = a.burn = 0;
      o.painted = view === '25d' ? !!au25Pick(a) : !!auTopOk('aut-aim'); a.state = S.AIM; cam(P.x - 900, P.y); draw(1 / 60); cam(P.x + 80, P.y); auFire(a); draw(1 / 60); damageAlien(a, 9999, 300, 0); for (let i = 0; i < 40; i++) { step(1); if (i % 8 === 0) draw(1 / 60); } o.n = n; return o;
    }, view); console.log(view, JSON.stringify(d)); assert.ok(d.art && d.painted, 'sheets loaded and used');
    if (shots) await (await import('node:fs/promises')).writeFile(`${shots}/${view}.jpg`, await p.locator('#game, canvas').first().screenshot({ type: 'jpeg' }));
  } finally { await g.close(); }
}
console.log('auditor ok', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
