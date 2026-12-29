/* Legato (js/04o-legato.js): perch, wind-up, strand, snare and every way out of it, resin, both views. node tests/enemies/legato.mjs [only=flat|25d] */
import assert from 'node:assert/strict'; import { game } from '../harness.mjs';
const only = (process.argv[2] || '').split('=')[1], t0 = Date.now();
const setup = () => {
  window.step = (n, fn) => { for (let i = 0; i < n; i++) { G.t += 1 / 60; buildAlienGrid(); updatePlayer(1 / 60); updateAliens(1 / 60); buildAlienGrid(); updateBullets(1 / 60); updateCallins(1 / 60); updateEffects(1 / 60); updateMission(1 / 60); if (fn && fn(i)) return i; } return -1; };
  window.fresh = (d = 230) => { // a clean open spot with one Legato that has just seen the soldier
    G.aliens.length = 0; legStart(); G.fires.length = G.booms.length = 0; G.shields.length = 0; G.patrols = []; const P = G.player; for (const c of Object.keys(keys)) keys[c] = false;
    Object.assign(P, { dead: false, hp: 100, dropT: 0, stam: 1, stims: 3, healT: 0, diveT: 0, proneT: 0, ragT: 0, jumpT: 0, swing: 0, meleeT: 0, inv: 0, vx: 0, vy: 0, z: 0, sprint: false, windDown: false });
    if (!window.SPOT) { const w = G.world; let best = 1e9; outCutRocks(w, w.rocks.slice()); /* room to move */ for (let i = 0; i < 12000; i++) { const x = 500 + (i * 137) % (w.W - 1000), y = 500 + (i * 331) % (w.H - 1000); let bad = 0; for (let k = 0; k < 24; k++) { const a = k / 24 * 6.283; for (const r of [60, 140, 230, 300]) { const X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r; if (!freeSpot(X, Y, 24)) bad += r < 200 ? 9 : 1; if (w.h25 && Math.abs(h25At(X, Y) - h25At(x, y)) > 6) bad++; } } for (const n of w.nests) if (d2(x, y, n.x, n.y) < 700 * 700) bad += 20; if (TERR.grid && terrAt(x, y)) bad += 50; for (const m of w.maws) if (d2(x, y, m.x, m.y) < 400 * 400) bad += 50; if (bad < best) { best = bad; window.SPOT = { x, y }; if (!bad) break; } } }
    P.x = SPOT.x; P.y = SPOT.y; G.maxAliens = 99; const a = spawnAlien('legato', P.x + d, P.y, true); G.maxAliens = 0; a.losT = 0; a.emerge = 0; a.aggro = a.spotted = true; a.los = true; return a;
  };
  window.snare = () => { const a = fresh(); a.atkT = 0; const n = step(240, () => { a.atkT = Math.min(a.atkT, 0); G.player.hp = 100; return !!LEG.sn; }); return n < 0 ? null : a; };
};
for (const view of ['flat', '25d']) {
  if (only && only !== view) continue;
  const g = await game({ freeze: true, init: "window.__specials='legato'" }), p = await g.open('?view=' + (view === '25d' ? '25d' : 'top'));
  try {
    await p.evaluate(setup);
    const r = await p.evaluate(view => {
      const o = {}; startMission(7); G.state = 'play'; G.intro = null; G.maxAliens = 0; const P = G.player; G.aliens.length = 0; o.h25 = !!G.world.h25; o.ready = SPECIALS.legato.ready; o.on = specialOn(G.world, 'legato');
      // wind-up, then a strand that misses a soldier who walks sideways and snares one who stands
      let a = fresh(); a.atkT = 0; o.windAt = step(200, () => a.state === 1); let w = 0; step(90, () => { if (a.state === 1) w++; return !!LEG.sh; }); o.wind = w / 60; o.poseUp = +a.pose.toFixed(2);
      step(120, () => !LEG.sh || (P.y += 3.2, 0)); o.dodged = !LEG.sn;
      a = snare(); o.snared = !!a; o.state = a && a.state; const x0 = P.x, d0 = Math.hypot(a.x - P.x, a.y - P.y); step(20); o.pulled = +(P.x - x0).toFixed(1);
      // 40% speed and no sprint
      const run = () => { const s = { x: P.x, y: P.y }; keys.KeyW = keys.ShiftLeft = true; step(20); const q = { x: P.x, y: P.y }; step(12); keys.KeyW = keys.ShiftLeft = false; return { d: Math.hypot(P.x - q.x, P.y - q.y) / 0.2, sprint: P.sprint }; };
      o.slow = run(); o.left = LEG.sn ? +LEG.sn.t.toFixed(2) : 0; let t = 0; step(240, () => { P.hp = 100; if (LEG.sn) t++; return !LEG.sn; }); o.timeout = LEG.last; o.imm = +LEG.imm.toFixed(1); fresh(); G.aliens.length = 0; step(30); o.free = run();
      // immunity: no second strand for four seconds
      a = snare(); legBreak('test'); let first = -1; step(420, i => { a.atkT = 0; P.hp = 100; if ((LEG.sh || a.state === 1) && first < 0) first = i; return first >= 0; }); o.next = +(first / 60).toFixed(2);
      // ways out
      const out = {}; const way = (k, fn) => { a = snare(); if (!a) { out[k] = 'no snare'; return; } fn(a); step(3); out[k] = LEG.sn ? 'still held' : LEG.last; };
      way('dive', () => { P.diveT = 0; startDive(); }); way('melee', () => { P.meleeT = 0; meleeAttack(); }); way('stim', () => { P.hp = 100; useStim(); }); way('kill', a => damageAlien(a, 9999, 1, 0)); way('stun', a => { a.stun = 2; });
      way('jump', () => { P.jumpT = 0.4; }); P.jumpT = 0; way('death', () => killPlayer()); o.deadClean = !(P.snareT > 0); way('hull', () => { P.car = { dead: false }; const c = P.car; const why = legWhy(LEG.sn, P); legBreak(why); P.car = null; });
      o.out = out;
      // resin: laid on the way, at most four, slows, burns
      a = fresh(260); let mx = 0, near = 1e9; step(900, () => { a.atkT = 9; a.hp = a.max; P.hp = 100; mx = Math.max(mx, LEG.pt.length); for (const q of LEG.pt) if (q.t < 0) near = Math.min(near, Math.hypot(q.x - P.x, q.y - P.y)); }); o.patches = mx; o.nearest = near | 0;
      G.aliens.length = 0; LEG.pt.length = 1; Object.assign(LEG.pt[0], { x: P.x, y: P.y, t: 1, burn: 0, z: groundZ(P.x, P.y) }); step(8); o.mire = terrSpeed(P); const q = LEG.pt[0]; G.booms.push({ x: q.x, y: q.y, r: 60, t: 0, max: 0.4 }); step(8); o.burning = q.burn > 0; step(90); o.gone = !LEG.pt.includes(q);
      // rushed: it runs
      a = fresh(70); a.atkT = 9; step(90, () => { P.hp = 100; }); o.fled = Math.hypot(a.x - P.x, a.y - P.y) | 0;
      // tutorial: nothing is thrown; hits and death
      a = fresh(); G.tut = { i: 0 }; a.atkT = 0; for (let i = 0; i < 60; i++) { G.t += 1 / 60; const dx = P.x - a.x, dy = P.y - a.y; legStep(a, 1 / 60, P, dx, dy, Math.hypot(dx, dy), true, false); } o.tut = a.state === 0 && !LEG.sh; G.tut = null;
      a = fresh(); const h = a.hp; damageAlien(a, 20, 1, 0); o.hurt = a.hp < h; damageAlien(a, 9999, 1, 0); step(2); o.dead = !G.aliens.includes(a);
      if (G.world.h25) { // cliffs don't stop it
        const w = G.world; let c = null; for (let i = 0; i < 60000 && !c; i++) { const x = 400 + (i * 97) % (w.W - 800), y = 400 + (i * 211) % (w.H - 800); for (const [ux, uy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) if (Math.abs(h25At(x + ux * 60, y + uy * 60) - h25At(x, y)) > 40 && freeSpot(x, y, 20) && freeSpot(x + ux * 60, y + uy * 60, 20) && h25LineBlocked(x, y, x + ux * 60, y + uy * 60)) { c = { x, y, X: x + ux * 60, Y: y + uy * 60 }; break; } }
        if (c) { a = fresh(); a.x = c.x; a.y = c.y; P.x = c.X + (c.X - c.x) * 4; P.y = c.Y + (c.Y - c.y) * 4; let sec = -1; const step0 = SPECIALS.legato.step; SPECIALS.legato.step = b => { const d = Math.hypot(c.X - b.x, c.Y - b.y) || 1; FLY.x = (c.X - b.x) / d; FLY.y = (c.Y - b.y) / d; FLY.s = 105; b.goto = { x: c.X, y: c.Y }; }; sec = step(300, () => { P.hp = 100; a.los = true; a.losT = 9; /* else it goes looking for him */ return Math.hypot(a.x - c.X, a.y - c.Y) < 12; }); SPECIALS.legato.step = step0; o.climb = +(sec / 60).toFixed(2); o.dz = (h25At(c.X, c.Y) - h25At(c.x, c.y)) | 0; } else o.climb = 'no cliff'; }
      return o;
    }, view);
    console.log(view, JSON.stringify(r));
    assert.ok(r.ready && r.on); assert.equal(r.h25, view === '25d'); assert.ok(r.windAt >= 0 && r.wind >= 0.45 && r.wind <= 0.7 && r.poseUp > 1.5, 'wind-up');
    assert.ok(r.dodged && r.snared && r.state === 2, 'strand'); assert.ok(r.pulled > 3 && r.pulled < 15, 'pull ' + r.pulled); assert.ok(!r.slow.sprint && r.free.sprint && r.slow.d < r.free.d * 0.5, 'slow'); assert.equal(r.timeout, 'time'); assert.ok(r.next >= 4, 'immunity ' + r.next);
    for (const [k, v] of Object.entries({ dive: 'dive', melee: 'melee', stim: 'stim', kill: 'dead', stun: 'stun', jump: 'jump', death: 'gone', hull: 'hull' })) assert.equal(r.out[k], v, k);
    assert.ok(r.deadClean && r.patches >= 3 && r.patches <= 4 && r.nearest >= 75, 'patches'); assert.ok(r.mire < 0.7 && r.burning && r.gone, 'resin'); assert.ok(r.fled > 120, 'fled ' + r.fled); assert.ok(r.tut && r.hurt && r.dead);
    if (view === '25d' && typeof r.climb === 'number') assert.ok(r.climb > 0 && r.climb < 4, 'climb ' + r.climb);
    // every state drawn, art loaded or not
    const art = await p.evaluate(async () => {
      const names = V25.on ? Object.keys(LEGART.pk) : Object.keys(LEGART.top).flatMap(t => ['r', 'f', 'x', 'd'].filter(l => LEGART.top[t][l]).map(l => 'sw-' + t + '-' + l)); if (!V25.on) legLoad();
      draw(1 / 60); for (let i = 0; i < 200 && names.some(n => !pimg(n)); i++) await new Promise(r => setTimeout(r, 50));
      const miss = names.filter(n => !pimg(n)); let a = snare(); draw(1 / 60); G.stop = 0; legBreak('test'); draw(1 / 60); LEG.imm = 0; step(200, () => { a.atkT = 0; draw(1 / 60); return !!LEG.sh; }); draw(1 / 60); a.pose = 1; draw(1 / 60); step(400, () => LEG.pt.length > 0); draw(1 / 60);
      const P = G.player; damageAlien(a, 9999, 1, 0); step(3); draw(1 / 60); G.state = 'pause'; draw(1 / 60); G.state = 'play'; return { n: names.length, miss };
    });
    console.log(view, 'sheets', JSON.stringify(art)); assert.ok(art.n > 0); assert.deepEqual(art.miss, []);
    if (g.errors) assert.deepEqual(g.errors, []);
  } finally { await g.close(); }
}
console.log('legato ok', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
