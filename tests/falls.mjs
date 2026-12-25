// 2.5D falling things (js/09b-falls.js): boots with ?view=25d, deploys, calls in a supply pod, an orbital barrage,
// a precision strike, a strafing run, a laser and the extraction Heron, and fails on any page or console error.
// Also checks that with the switch off the helpers give the flat game's old numbers.
//   node tests/falls.mjs
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (p.includes('..')) { res.writeHead(403).end(); return; }
  if (p === '' || p.endsWith('/')) p += 'index.html';
  try { res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(await readFile(join(ROOT, p))); } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const failures = [], errors = [];
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failures.push(what); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', e => errors.push('page error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) errors.push('console error: ' + m.text()); });
  await page.addInitScript(() => { localStorage.setItem('liberty.guide.seen', '1');
    localStorage.setItem('hive_drop_v1', JSON.stringify({ level: 3, best: 3, difficulty: 1, tutDone: true, diffSet: true, loadout: ['resupply', 'barrage', 'precision', 'strafe', 'laser'], unlocked: ['resupply', 'barrage', 'precision', 'strafe', 'laser'] })); });
  await page.goto(`http://127.0.0.1:${server.address().port}/?view=25d`);
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
  console.log('2.5D falling things');
  check(await page.evaluate(() => is25d() && typeof fallPod === 'function'), 'the 2.5D switch is on and 09b-falls.js is loaded');
  check(await page.evaluate(() => { // switch off: the helpers return the flat game's numbers
    V25.on = false; const out = [];
    podFallAt(100, 200, 0.5); out.push(FP.x === 100 - Math.sin(POD_TILT) * 325 && FP.y === 200 - 325 && FP.s === 1.25);
    heronAt({ x: 10, y: 20, h: 300 }); out.push(FP.y === 20 - 105 && FP.s === 1.2);
    strikeHeadAt({ x: 0, y: 0, t: 0.15 }); out.push(Math.abs(FP.x - 47.5) < 1e-9 && Math.abs(FP.y + 190) < 1e-9);
    meteorAt({ x: 0, y: 0, t: 0.45 }); out.push(FP.x === -130 && FP.y === -210);
    out.push(jetUp() === 0 && fallWin() === 0.3);
    V25.on = true; return out.every(Boolean);
  }), 'with the switch off every helper gives the old flat numbers');
  check(await page.evaluate(() => { podFallAt(0, 0, 1); const hi = FP.s, y = FP.y; podFallAt(0, 0, 0); return hi < 0.5 && FP.s === 1 && FP.y === 0 && y < 0; }), 'in 2.5D a pod grows from small to full size and lands on its spot');
  await page.evaluate(() => deploy());
  await page.waitForFunction(() => G.state === 'play' && G.player.dropT > 0 && G.player.dropT < 1.1, null, { timeout: 20000 }).catch(() => {});
  await page.waitForFunction(() => G.state === 'play' && G.player.dropT <= 0 && !G.intro, null, { timeout: 20000 });
  check(true, 'the opening drop pod lands');
  const call = async (id, dx, dy) => page.evaluate(({ id, dx, dy }) => {
    __g.god(); G.hz = null; G.cd[id] = 0; CM.ready = null; openMenu();
    for (const ch of CALLIN_BY_ID[id].code) menuArrow(ch, 'Arrow' + { U: 'Up', D: 'Down', L: 'Left', R: 'Right' }[ch]);
    const ok = !!(CM.ready && CM.ready.id === id); if (ok) { mouse.sx = VW / 2 + dx; mouse.sy = VH / 2 + dy; throwBeacon(); } closeMenu(); return ok;
  }, { id, dx, dy });
  check(await call('resupply', 200, 0), 'a supply pod is called in');
  await page.waitForFunction(() => G.pods.some(p => !p.landed), null, { timeout: 8000 });
  check(true, 'the supply pod is falling');
  await page.waitForFunction(() => G.pods.some(p => p.kind === 'supply' && p.landed), null, { timeout: 8000 });
  check(true, 'the supply pod lands');
  check(await call('barrage', 260, -120), 'an orbital barrage is called in');
  await page.waitForFunction(() => G.strikes.some(s => s.t < 0.4), null, { timeout: 8000 });
  check(true, 'barrage shells are falling');
  check(await call('precision', -220, -80), 'a precision strike is called in');
  check(await call('strafe', 0, -260), 'a strafing run is called in');
  await page.waitForFunction(() => G.jets.length > 0, null, { timeout: 8000 });
  check(true, 'the strike jet flies over');
  check(await call('laser', -260, 120), 'an orbital laser is called in');
  await sleep(4000);
  check(await page.evaluate(() => { __g.god(); G.hz = { k: 'meteor', t: 0.1, on: 0 }; G.strikes.push({ x: G.player.x + 200, y: G.player.y, r: 55, dmg: 0, t: 0.8, warn: true, meteor: true }); return true; }), 'a meteor is falling');
  await sleep(1500);
  await page.evaluate(() => { __g.god(); __g.win(); G.extractT = 9; const e = G.world.extract; G.shuttle = { x: e.x - 400, y: e.y - 150, h: 400, state: 'approach', t: 0, ramp: 0, board: 0 }; __g.tp(e.x + 120, e.y + 80); });
  await sleep(3000);
  check(await page.evaluate(() => G.state === 'play' || G.state === 'over'), 'the Heron comes in without errors');
} catch (e) { failures.push(String(e && e.stack || e)); }
for (const e of errors) failures.push(e);
await browser.close(); server.close();
if (failures.length) { console.log('\nFAILED:\n' + failures.join('\n')); process.exit(1); }
console.log('\nAll 2.5D fall checks passed.');
