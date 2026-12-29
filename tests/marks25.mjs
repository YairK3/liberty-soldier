// 2.5D landmarks (js/07t-marks25.js): placement on all 12 maps, nothing of the game moved, sheets, fading over the soldier and enemies near him.
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
// stand-ins from sheets that exist, for a planet whose own landmarks aren't there yet (or ?dummy=1 in the arguments: for all)
const DUMMY = `for (const [d, rock, spire, bones] of [['ash', 'rocks-l', 'spire', 'p25-bones'], ['frost', 'fr-rocks-l', 'fr-spire', 'fr-bones'], ['hive', 'hv-rocks-l', 'hv-spire', 'hv-bones']]) { if (window.__dummy) delete MARKS25[d]; if (!MARKS25[d]) marks25Add(d, { kinds: [
  { id: 'a', cls: 'rock', n: rock, cells: [0], by: 2, size: [50, 110], lights: [{ x: 0, y: 60, z: 40, r: 300, c: '255,120,40', a: 1 }] }, { id: 'b', cls: 'rock', n: spire, cells: [0], by: 1.6, size: [45, 110] },
  { id: 'c', cls: 'over', n: bones, cells: [2], k: 2.4, max: 2 }, { id: 'd', cls: 'edge', n: spire, cells: [1], k: 2.5 }, { id: 'e', cls: 'span', n: spire, spans: [{ i: 2, dx: 280, dy: 0, foot: 20 }] }] }); }`;
const fx = await game({ freeze: true, seed: 47, init: () => localStorage.setItem('liberty.guide.seen', '1') });
try {
  await fx.page.close(); const page = await fx.open('?dev&view=25d&webgl');
  if (process.argv.includes('dummy')) await page.evaluate(() => { window.__dummy = 1; }); await page.addScriptTag({ content: DUMMY });
  const L = await page.evaluate(() => { const out = [], keepK = { ...MARKS25 };
    const snap = w => JSON.stringify([w.rocks.map(r => [r.x, r.y, r.r, r.seed]), w.nests.map(n => [n.x, n.y]), w.start, w.extract, w.caches.map(c => [c.x, c.y]), w.samples.map(s => [s.x, s.y])]);
    for (let l = 1; l <= 12; l++) { let calls = 0; const mr = Math.random; const count = f => { calls = 0; Math.random = () => { calls++; return mr(); }; try { return [f(), calls]; } finally { Math.random = mr; } };
      const [w, c1] = count(() => genWorld(l)), [w2] = count(() => genWorld(l)); for (const k in MARKS25) delete MARKS25[k]; const [w0, c0] = count(() => genWorld(l)); Object.assign(MARKS25, keepK);
      const M = w.marks25, near = (o, q) => Math.hypot(o.x - q.x, o.y - q.y), key = [w.start, w.extract, ...(w.terminals || []), ...w.nests, ...(w.pois || []), ...(w.outposts || [])].filter(Boolean); let gap = 1e9, obj = 1e9;
      M.forEach((o, i) => { for (const p of M.slice(i + 1)) gap = Math.min(gap, near(o, p)); for (const q of key) obj = Math.min(obj, near(o, q)); });
      out.push({ l, deco: w.pal.deco, n: M.length, kinds: [...new Set(M.map(o => o.K.id))].join(' '), gap, obj, first: M.length ? Math.min(...M.filter(o => o.cls !== 'edge').map(o => near(o, w.start))) : -1, same: marksKey(w) === marksKey(w2), layout: snap(w) === snap(w0), rnd: c1 === c0, none0: !w0.marks25,
        marked: w.rocks.filter(r => r.mark25).length, want: M.reduce((s, o) => s + (o.rk ? 1 : o.rks ? 2 : 0), 0), inside: M.filter(o => o.cls === 'over').every(o => o.K.solid || (o.K.foot || [[0, 0, o.q[0].r / o.k]]).every(([x, y, r]) => w.rocks.every(k => Math.hypot(k.x - o.x - x * o.k, k.y - o.y - y * o.k) > k.r + r * o.k))),
        rocks: M.filter(o => o.rk).every(o => Math.abs(o.q[0].r / o.rk.r - (o.K.by || 1.05)) < 0.01 && o.x === o.rk.x) }); }
    return out; function marksKey(w) { return w.marks25.map(o => o.K.id + [o.x, o.y, o.k, o.sd].join()).join(' '); } });
  for (const r of L) { console.log(`level ${r.l} ${r.deco}: ${r.n} landmarks (${r.kinds}), ${r.marked} rocks, closest pair ${r.gap | 0}, to an objective ${r.obj | 0}, first ${r.first | 0} from the start`);
    assert.ok(r.n >= 3 && r.n <= 14, 'level ' + r.l + ' has a few landmarks'); assert.ok(r.same, 'the same every time'); assert.ok(r.layout, 'no rock or objective moved'); assert.ok(r.rnd, 'no Math.random call added'); assert.ok(r.none0);
    assert.equal(r.marked, r.want, 'rk.mark25 on the rocks in use'); assert.ok(r.gap >= 850, 'apart'); assert.ok(r.obj >= 170, 'clear of objectives'); assert.ok(r.inside, 'no rock inside a foot'); assert.ok(r.rocks, 'the foot fills the circle'); assert.ok(r.first > 100 && r.first < 1400, 'one near the drop'); }
  // in the game, on level 5 (or level=n)
  const lv = +(process.argv.find(a => a.startsWith('level=')) || 'level=5').slice(6);
  const g = await page.evaluate(async lv => {
    startMission(lv); G.started = true; G.state = 'play'; G.tut = null; const w = G.world, p = G.player, t0 = performance.now(); while (art25Waiting(w, 0.05) && performance.now() - t0 < 60000) await new Promise(r => setTimeout(r, 100));
    G.intro = null; p.dropT = p.climbT = 0; G.patrols = []; G.aliens.length = 0; const own = marks25Files(w), foreign = Object.keys(MARKS25).filter(d => d !== w.pal.deco).flatMap(d => MARKS25[d].kinds.flatMap(K => K.parts ? K.parts.map(q => q.n) : [K.n])).filter(n => /^lm-/.test(n) && PAINT.img['t25/' + n]);
    const res = []; const step = (n, o, q) => { for (let i = 0; i < n; i++) { G.t += 1 / 30; G.cam.x = q.x; G.cam.y = q.y - 60; G.cam.z = 0; if (i === n - 1) draw(1 / 30); else { marks25Queue(); V25Q.n = 0; } } };
    for (const o of w.marks25) { if (res.some(r => r.id === o.K.id)) continue; for (const q of o.q) { const m = mk25Mask(q.n, q.i); if (!m) { res.push({ id: o.K.id, mask: false }); continue; } const z = t25Z(w, q);
        let spot = null; for (let d = 20; d < q.up / V25.KY && !spot; d += 6) for (let sx = -60; sx <= 60 && !spot; sx += 12) if ([24, 7].every(h => mk25Hit(q, m, q.x + sx, q.y - d, groundZ(q.x + sx, q.y - d) + h, z))) spot = [q.x + sx, q.y - d];
        if (!spot) { res.push({ id: o.K.id, spot: false }); continue; }
        p.x = q.x; p.y = q.y + 200; step(25, o, q); const front = q.fa; p.x = spot[0]; p.y = spot[1]; step(25, o, q); const behind = q.fa; p.x = q.x; p.y = q.y + 200; step(40, o, q); const back = q.fa;
        G.aliens.push({ x: spot[0], y: spot[1], r: 12, hp: 1, d: ALIENS.skitter, type: 'skitter' }); for (let i = 0; i < 25; i++) { G.t += 1 / 30; marks25Queue(); V25Q.n = 0; } const bug = q.fa; p.y = q.y + 700; for (let i = 0; i < 40; i++) { G.t += 1 / 30; G.cam.y = q.y; marks25Queue(); V25Q.n = 0; } const far = q.fa; G.aliens.length = 0; res.push({ id: o.K.id, front, behind, back, bug, far }); } }
    return { res, own: own.length, asked: own.filter(n => !PAINT.img[n]).length, bad: own.filter(n => PAINT.img[n] && PAINT.img[n].bad), foreign, mem: art25Mem() }; }, lv);
  console.log(g); assert.equal(g.asked, 0); assert.deepEqual(g.bad, []); assert.deepEqual(g.foreign, [], 'no landmark of another planet in memory'); assert.ok(g.mem.total < 1330, 'every landmark drawn, nothing packed (a software renderer has no BC7): ' + g.mem.total); // packed, as the Mac holds it, tests/art25.mjs checks the budget
  for (const r of g.res) { if (r.spot === false) continue; assert.ok(r.mask !== false); assert.ok(r.front > 0.99 && r.behind < 0.35 && r.back > 0.99 && r.bug < 0.35 && r.far > 0.99, 'fades for the soldier and enemies near him: ' + JSON.stringify(r)); }
  await page.close(); const top = await fx.open('?view=top&webgl');
  assert.equal(await top.evaluate(() => { startMission(5); return (G.world.marks25 ? 1 : 0) + Object.keys(PAINT.img).filter(n => n.includes('/lm-')).length; }), 0, 'nothing of it top-down');
  console.log('marks25: ok');
} finally { await fx.close(); }
