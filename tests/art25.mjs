// 2.5D: a mission loads only its own sheets, lets go of the others, and holds the drop until they are in (js/08i-art25.js).
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
import { loadGame, missions, heavyLoadout, sheetSize, PARTS } from '../tools/perf/sheets.mjs';

/* What a mission may load, MB as RGBA8 with mips (packed as BC7 it is about a third). The game's own lists, worked out without a browser. The table:
   node tools/perf/texmem.mjs missions. A part marked * is over its allowance in docs/25d.md (Memory): its limit is the value of 2026-12-29. Shrink
   the sheet or load it only where it is needed before raising a number. */
const LIMIT = { ground: 300, scenery: 395 /* * 200; with the landmarks and animals of PR 77 */, units: 485 /* * 400 */, special: 75, bases: 120, soldier: 175 /* * 150 */, machines: 176 /* a vehicle that lies on the map: the freighter's rover or walker, the heist's cart; 84 without */, objectives: 222 /* * with machines 250; sites and surprise events included */, boss: 285 /* * 250 */, mini: 65, arena: 30 };
const TOTAL = 700, TOTAL_HEAVY = 800; // packed, all parts; tiles, light buffers and effects need up to 350 more, and 1200 is the end
{
  const G = await loadGame(), over = [], rows = missions(G), heavy = missions(G, { loadout: heavyLoadout(G, 5) });
  for (const m of rows) for (const p in LIMIT) if (m.cost[p] > LIMIT[p]) over.push(`mission ${m.level} (${m.planet}, ${m.faction}) ${p}: ${m.cost[p].toFixed(0)} MB, limit ${LIMIT[p]}`);
  for (const [L, max, what] of [[rows, TOTAL, ''], [heavy, TOTAL_HEAVY, ' with the heaviest loadout']]) for (const m of L) if (m.packed.total > max) over.push(`mission ${m.level}${what}: ${m.packed.total.toFixed(0)} MB packed, limit ${max}`);
  assert.deepEqual(over, [], 'sheets over budget');
  for (const m of rows) {
    const has = re => m.names.filter(n => re.test(n)).slice(0, 4), at = 'mission ' + m.level;
    assert.deepEqual(m.names.filter(n => !sheetSize(n)[0]), [], at + ': every sheet on the list exists'); assert.equal(m.cost.other, 0, at + ': every sheet belongs to a part (partOf in tools/perf/sheets.mjs)');
    assert.deepEqual(has(m.faction === 'tithe' ? /^(sw25|brood25|site25|d25)-/ : /^(p25\/ti-|e25-)/), [], at + ': no sheets of the other faction');
    if (m.main !== 'boss') assert.deepEqual(has(/^[de]25-/), [], at + ': no boss');
    for (const [k, re] of [['hive', /^t25\/(m-)?hv-/], ['frost', /^t25\/(m-)?f[vr]-/], ['ash', /^t25\/(rocks|p25-|m-(ash|crust|molten))/]]) if (k !== m.planet) assert.deepEqual(has(re), [], at + ': no sheets of another planet');
  }
  console.log('budgets ok; heaviest: ' + PARTS.filter(p => LIMIT[p]).map(p => p + ' ' + Math.max(...rows.map(m => m.cost[p])).toFixed(0)).join(', ') + '; packed ' + Math.max(...rows.map(m => m.packed.total)).toFixed(0) + ', heavy loadout ' + Math.max(...heavy.map(m => m.packed.total)).toFixed(0));
}
const fx = await game({ freeze: true, seed: 47, init: () => localStorage.setItem('liberty.guide.seen', '1') });
try {
  await fx.page.close(); const page = await fx.open('?dev&view=25d&webgl');
  const go = level => page.evaluate(async level => {
    startMission(level); G.state = 'play'; const w = G.world; let held = 0; const t0 = performance.now();
    while (art25Waiting(w, 0.1) && performance.now() - t0 < 60000) { held++; await new Promise(r => setTimeout(r, 100)); }
    const own = Object.keys(PAINT.img).filter(n => ART25.OWN.test(n));
    return { held, left: art25Left(), own: own.length, listed: ART25.names.size, stray: own.filter(n => !ART25.names.has(n)).slice(0, 5), d25: own.filter(n => n.startsWith('d25-')).length, ash: own.filter(n => n.startsWith('t25/m-')).length, bad: own.filter(n => PAINT.img[n].bad), flat: Object.keys(PAINT.img).filter(n => !ART25.OWN.test(n) && n !== 'scorch') };
  }, level);
  const a = await go(5); assert.equal(a.left, 0, 'everything in before the drop'); assert.deepEqual(a.stray, []); assert.deepEqual(a.bad, []); assert.equal(a.d25, 0, 'no worm on level 5'); assert.deepEqual(a.flat, [], 'the top-down sheets stay out of the tilted view');
  const mem = await page.evaluate(() => { // one busy picture: what it keeps on the card, and what lets go
    G.intro = null; G.player.dropT = 0; for (const [i, t] of ['skitter', 'hunter', 'spitter', 'brute', 'charger', 'spewer', 'skitter', 'hunter'].entries()) spawnAlien(t, G.player.x + 90 * Math.cos(i), G.player.y + 90 * Math.sin(i), true);
    for (let i = 0; i < 3; i++) draw(1 / 60); const m = art25Mem(); const im = pimg('sw25-skitter-f'), had = GLX.has(im); return { ...m, had, flat: Object.keys(PAINT.img).filter(n => !ART25.OWN.test(n) && n !== 'scorch'), dropped: (art25Drop('sw25-skitter-f'), GLX.has(im)) }; });
  console.log('level 5', a, mem); assert.ok(mem.had, 'the skitter was drawn from its 2.5D sheet'); assert.deepEqual(mem.flat, [], 'a fight asks for no top-down sheets'); assert.ok(!mem.dropped, 'a dropped sheet leaves the card'); assert.ok(mem.total < 1229, 'under 1.2 GB: ' + mem.total);
  const b = await go(11); console.log('level 11', b); assert.ok(b.d25 > 0 && b.left === 0, 'the worm is loaded with its mission'); assert.deepEqual(b.stray, []);
  const c = await go(8); console.log('level 8', c); assert.equal(c.d25, 0, 'and let go after it'); assert.deepEqual(c.stray, []);
  for (const l of [7, 4]) { const h = await go(l), r = await page.evaluate(() => ({ ready: t25Ready(G.world), kit: t25KitOf(G.world) === T25_KITS.hive, total: art25Mem().total })); console.log('level ' + l + ' (hive)', h, r); assert.ok(r.ready && r.kit, 'the hive has its own ground'); assert.deepEqual(h.stray, []); assert.deepEqual(h.bad, []); assert.ok(r.total < 1229, 'under 1.2 GB: ' + r.total); }
  await go(8);
  const same = await page.evaluate(() => { const n = Object.values(PAINT.img).length; startMission(8); art25Use(G.world); return Object.values(PAINT.img).length - n; }); assert.equal(same, 0, 'restarting a mission loads nothing again');
  // a flat sheet first asked for in play still loads, and is on the card before anything draws it
  const late = await page.evaluate(async () => { const n = 'props-misc', t0 = performance.now(), first = pimg(n); while (!pimg(n) && performance.now() - t0 < 20000) await new Promise(r => setTimeout(r, 20)); const im = pimg(n); return { first: !!first, in: !!im, card: !!im && GLX.has(im), listed: ART25.names.has(n) }; });
  assert.deepEqual(late, { first: false, in: true, card: true, listed: false }, 'a late flat sheet');
  // a sheet that is missing or never arrives does not hold the drop for good, and the mission draws without it
  await page.route(/sw25-brute-f\.webp/, r => r.abort()); await page.route(/sw25-hunter-f\.webp/, () => {});
  const fail = await page.evaluate(async () => { for (const n in PAINT.img) if (/^sw25-/.test(n)) art25Drop(n); const max = ART25.MAX; ART25.MAX = 12; startMission(5); G.state = 'play'; let held = 0, t0 = performance.now();
    while (dropWaiting(G.world, 0.1) && performance.now() - t0 < 60000) { held++; await new Promise(r => setTimeout(r, 100)); }
    ART25.MAX = max; G.intro = null; G.player.dropT = 0; for (const t of ['brute', 'hunter', 'skitter']) spawnAlien(t, G.player.x + 90, G.player.y, true); for (let i = 0; i < 3; i++) draw(1 / 60);
    return { held, left: art25Left(), bad: PAINT.img['sw25-brute-f'].bad === true }; });
  console.log('missing sheets', fail); assert.ok(fail.held < 200, 'the drop goes ahead'); assert.ok(fail.bad && fail.left === 1);
  await page.close(); const top = await fx.open('?view=top&webgl');
  assert.equal(await top.evaluate(() => { startMission(5); return Object.keys(PAINT.img).filter(n => ART25.OWN.test(n)).length + (art25Waiting(G.world, 0.1) ? 1000 : 0); }), 0, 'top-down loads none of it');
  console.log('art25: ok');
} finally { await fx.close(); }
