// 2.5D: a mission loads only its own sheets, lets go of the others, and holds the drop until they are in (js/08i-art25.js).
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
const fx = await game({ freeze: true, seed: 47, init: () => localStorage.setItem('liberty.guide.seen', '1') });
try {
  await fx.page.close(); const page = await fx.open('?dev&view=25d&webgl');
  const go = level => page.evaluate(async level => {
    startMission(level); G.state = 'play'; const w = G.world; let held = 0; const t0 = performance.now();
    while (art25Waiting(w, 0.1) && performance.now() - t0 < 60000) { held++; await new Promise(r => setTimeout(r, 100)); }
    const own = Object.keys(PAINT.img).filter(n => ART25.OWN.test(n));
    return { held, left: art25Left(), own: own.length, listed: ART25.names.size, stray: own.filter(n => !ART25.names.has(n)).slice(0, 5), d25: own.filter(n => n.startsWith('d25-')).length, ash: own.filter(n => n.startsWith('t25/m-')).length, bad: own.filter(n => PAINT.img[n].bad) };
  }, level);
  const a = await go(5); assert.equal(a.left, 0, 'everything in before the drop'); assert.deepEqual(a.stray, []); assert.deepEqual(a.bad, []); assert.equal(a.d25, 0, 'no worm on level 5');
  const mem = await page.evaluate(() => { // one busy picture: what it keeps on the card, and what lets go
    G.intro = null; G.player.dropT = 0; for (const [i, t] of ['skitter', 'hunter', 'spitter', 'brute', 'charger', 'spewer', 'skitter', 'hunter'].entries()) spawnAlien(t, G.player.x + 90 * Math.cos(i), G.player.y + 90 * Math.sin(i), true);
    for (let i = 0; i < 3; i++) draw(1 / 60); const m = art25Mem(); const im = pimg('sw25-skitter-f'), had = GLX.has(im); return { ...m, had, dropped: (art25Drop('sw25-skitter-f'), GLX.has(im)) }; });
  console.log('level 5', a, mem); assert.ok(mem.had, 'the skitter was drawn from its 2.5D sheet'); assert.ok(!mem.dropped, 'a dropped sheet leaves the card'); assert.ok(mem.total < 1229, 'under 1.2 GB: ' + mem.total);
  const b = await go(11); console.log('level 11', b); assert.ok(b.d25 > 0 && b.left === 0, 'the worm is loaded with its mission'); assert.deepEqual(b.stray, []);
  const c = await go(8); console.log('level 8', c); assert.equal(c.d25, 0, 'and let go after it'); assert.deepEqual(c.stray, []);
  for (const l of [7, 4]) { const h = await go(l), r = await page.evaluate(() => ({ ready: t25Ready(G.world), kit: t25KitOf(G.world) === T25_KITS.hive, total: art25Mem().total })); console.log('level ' + l + ' (hive)', h, r); assert.ok(r.ready && r.kit, 'the hive has its own ground'); assert.deepEqual(h.stray, []); assert.deepEqual(h.bad, []); assert.ok(r.total < 1229, 'under 1.2 GB: ' + r.total); }
  await go(8);
  const same = await page.evaluate(() => { const n = Object.values(PAINT.img).length; startMission(8); art25Use(G.world); return Object.values(PAINT.img).length - n; }); assert.equal(same, 0, 'restarting a mission loads nothing again');
  await page.close(); const top = await fx.open('?view=top&webgl');
  assert.equal(await top.evaluate(() => { startMission(5); return Object.keys(PAINT.img).filter(n => ART25.OWN.test(n)).length + (art25Waiting(G.world, 0.1) ? 1000 : 0); }), 0, 'top-down loads none of it');
  console.log('art25: ok');
} finally { await fx.close(); }
