// 2.5D height and physics (js/04j-height.js). Run: node tests/height.mjs [--map=dir] (saves height map pictures).
import { game } from './harness.mjs';
import { writeFile, mkdir } from 'node:fs/promises';
const mapDir = process.argv.find(a => a.startsWith('--map='))?.slice(6);
let bad = 0;
const check = (ok, name, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) bad++; };
const g = await game({ freeze: true }), { page } = g;
try {
  console.log('Switch off');
  check(await page.evaluate(() => {
    const flat = genWorld(2);
    window.__25d = true; const high = genWorld(2); window.__25d = false;
    const pick = w => JSON.stringify([w.start, w.extract, w.rocks.map(r => [r.x, r.y, r.r]), w.nests.map(n => [n.x, n.y]), w.pois.map(q => [q.x, q.y]), w.terminals.map(t => [t.x, t.y])]);
    return flat.h25 === null && !!high.h25 && pick(flat) === pick(high);
  }), 'flat maps have no heightfield, and the switch leaves the flat layout alone');

  console.log('Maps');
  const maps = await page.evaluate(() => {
    window.__25d = true;
    const out = [], keep = G.world;
    for (let level = 1; level <= 12; level++) {
      const w = genWorld(level); G.world = w; H25.flow = null;
      const hf = w.h25, F = H25.FLOW;
      h25FlowBuild(w.start.x, w.start.y);
      const fl = H25.flow, reach = (x, y) => fl.D[((x / F) | 0) + ((y / F) | 0) * fl.nx] < 65535;
      const keys = [w.extract, ...w.terminals, ...w.nests, ...w.caches, ...w.pois];
      out.push({ level, biome: w.pal.deco, cliffs: hf.cliffs.length, ramps: hf.ramps.length, trenches: hf.trenches.length,
        tops: hf.cliffs.filter(c => !reach(c.x, c.y)).length,
        cut: keys.filter(k => !reach(k.x, k.y)).length,
        buried: keys.concat(w.start, w.samples).filter(k => h25Solid(k.x, k.y, 11)).length,
        min: Math.min(...hf.H.filter((_, i) => i % 7 === 0)), max: Math.max(...hf.H.filter((_, i) => i % 7 === 0)) });
    }
    G.world = keep; return out;
  });
  if (process.argv.includes('-v')) console.table(maps);
  check(maps.every(m => m.cliffs >= 1 && m.trenches >= 1), 'every map gets high ground and trenches', maps);
  check(maps.every(m => m.tops === 0), 'every plateau top can be walked to from the start', maps.filter(m => m.tops));
  check(maps.every(m => m.cut === 0 && m.buried === 0), 'extraction, uplinks, nests, caches and sites stay reachable and off the cliffs', maps.filter(m => m.cut || m.buried));
  if (mapDir) {
    await mkdir(mapDir, { recursive: true });
    for (const level of [2, 5, 8]) {
      const url = await page.evaluate(level => {
        const w = genWorld(level), hf = w.h25, c = document.createElement('canvas'); c.width = hf.nx; c.height = hf.ny;
        const x = c.getContext('2d'), im = x.createImageData(hf.nx, hf.ny);
        for (let i = 0; i < hf.H.length; i++) { const v = 110 + hf.H[i] * 1.4; im.data.set(hf.M[i] ? [230, 90, 40, 255] : [v, v, v, 255], i * 4); }
        x.putImageData(im, 0, 0); x.fillStyle = '#3a6ad0'; for (const r of w.rocks) { x.beginPath(); x.arc(r.x / 8, r.y / 8, r.r / 8, 0, 7); x.fill(); }
        x.fillStyle = '#5f5'; for (const p of [w.start, w.extract, ...w.terminals]) x.fillRect(p.x / 8 - 4, p.y / 8 - 4, 8, 8);
        x.fillStyle = '#f5f'; for (const p of w.nests) x.fillRect(p.x / 8 - 4, p.y / 8 - 4, 8, 8);
        return c.toDataURL();
      }, level);
      await writeFile(`${mapDir}/height-${level}.png`, Buffer.from(url.split(',')[1], 'base64'));
    }
  }
} finally { await g.close(); }
console.log(bad ? `\n${bad} problem(s).` : '\nAll good.');
process.exit(bad ? 1 : 0);
