// 2.5D falling things (js/09b-falls.js): boots with ?view=25d, deploys, calls in a supply pod, an orbital barrage,
// a precision strike, a strafing run, a laser and the extraction Heron, and fails on any page or console error.
// Also checks that with the switch off the helpers give the flat game's old numbers.
//   node tests/falls.mjs [webgl]      webgl: on the GPU renderer (software WebGL is slow)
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
  await page.goto(`http://127.0.0.1:${server.address().port}/?view=25d${process.argv[2] === 'webgl' ? '&webgl' : ''}`);
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
  console.log('2.5D falling things');
  check(await page.evaluate(() => is25d() && typeof fallPod === 'function'), 'the 2.5D switch is on and 09b-falls.js is loaded');
  check(await page.evaluate(() => { // switch off: the helpers return the flat game's numbers
    V25.on = false; const kz = V25.KZ, ky = V25.KY; V25.KZ = 0; V25.KY = 1; const out = [];
    podFallAt(100, 200, 0.5); out.push(FP.x === 100 - Math.sin(POD_TILT) * 325 && FP.y === 200 - 325 && FP.s === 1.25);
    heronAt({ x: 10, y: 20, h: 300 }); out.push(FP.y === 20 - 105 && FP.s === 1.2);
    strikeHeadAt({ x: 0, y: 0, t: 0.15 }); out.push(Math.abs(FP.x - 47.5) < 1e-9 && Math.abs(FP.y + 190) < 1e-9);
    meteorAt({ x: 0, y: 0, t: 0.45 }); out.push(FP.x === -130 && FP.y === -210);
    jetAt({ x: 5, y: 7, ang: 0, t: 0.45, max: 0.9 }); out.push(Math.abs(FP.x - 5) < 1e-9 && FP.y === 7 && fallWin() === 0.3);
    out.push(fallHeronGlow() === false && fallJetGlow() === false && fallPodGlow() === false);
    V25.on = true; V25.KZ = kz; V25.KY = ky; return out.every(Boolean);
  }), 'with the switch off every helper gives the old flat numbers');
  check(await page.evaluate(() => { podFallAt(50, 60, 1); const up = w2sy(60, FP.h) - w2sy(60, 0), y = FP.y + (fallSky() ? S25K.pod.sy * FP.h : 0), hi = FP.h >= POD_H; podFallAt(50, 60, 0);
    return hi && Math.abs((y - 60) * V25.KY * SCALE - up) < 1e-6 && FP.x === 50 && FP.y === 60; }), 'a pod is drawn at its height above the landing spot and lands on it');
  check(await page.evaluate(() => { heronAt({ x: 10, y: 20, h: 200, state: 'approach' }); const a = FP.y; heronAt({ x: 10, y: 20, h: 200, state: 'land' }); const b = FP.y; heronAt({ x: 10, y: 20, h: 0, state: 'land' });
    return a < -100 && Math.abs(a - b) < 1e-9 && FP.x === 10 && FP.y === 20 && FP.s === 1; }), 'the Heron hands over from approach to landing without a jump and touches down on the pad');
  check(await page.evaluate(() => { fallShadowAt(0, 0, 100); return FP.x > 0 && FP.y < 0; }), 'shadows fall to the east and a little north');
  check(await page.evaluate(() => { // a strafing run: every bomb leaves its jet and lands on its strike point
    const T = FALL.bombT, ang = 0.7, s0 = G.strikes, j0 = G.jets, c = Math.cos(ang), n = Math.sin(ang); let ok = true;
    for (let i = 0; i < 10; i++) { const o = -220 + 440 * i / 9, j = { x: 300, y: 200, ang, t: 0, max: 0.9 }, s = { x: 300 + c * o + 9, y: 200 + n * o - 6, r: 52, t: jetT(o), warn: false }; G.jets = [j]; if (!fallOwns(s)) ok = false;
      j.t = s.t - T; jetAt(j); const jx = FP.x, jy = FP.y; s.t = T; strikeHeadAt(s); if (Math.hypot(FP.x - jx, FP.y - jy) > 2) ok = false; s.t = 0; strikeHeadAt(s); if (Math.hypot(FP.x - s.x, FP.y - s.y) > 1e-6) ok = false; }
    G.jets = []; if (strikeJet({ x: 0, y: 0, r: 85, t: 0.4 })) ok = false; G.jets = j0; G.strikes = s0; return ok;
  }), 'bombs start at the jet and land on their targets; orbital shells have no jet');
  await page.evaluate(() => deploy()); // the drop alone takes about 37 s without a graphics chip
  await page.waitForFunction(() => G.state === 'play' && G.player.dropT > 0 && G.player.dropT < 1.1, null, { timeout: 60000 }).catch(() => {});
  await page.waitForFunction(() => G.state === 'play' && G.player.dropT <= 0 && !G.intro, null, { timeout: 90000 }); // software rendering: the first 2.5D frame alone takes 15 s or more on a CI runner
  check(true, 'the opening drop pod lands');
  const call = async (id, dx, dy) => page.evaluate(({ id, dx, dy }) => {
    __g.god(); G.hz = null; G.cd[id] = 0; CM.ready = null; openMenu();
    for (const ch of CALLIN_BY_ID[id].code) menuArrow(ch, 'Arrow' + { U: 'Up', D: 'Down', L: 'Left', R: 'Right' }[ch]);
    const ok = !!(CM.ready && CM.ready.id === id); if (ok) { mouse.sx = VW / 2 + dx; mouse.sy = VH / 2 + dy; throwBeacon(); } closeMenu(); return ok;
  }, { id, dx, dy });
  check(await call('resupply', 200, 0), 'a supply pod is called in');
  await page.waitForFunction(() => G.pods.some(p => !p.landed), null, { timeout: 30000 });
  check(true, 'the supply pod is falling');
  await page.waitForFunction(() => G.pods.some(p => p.kind === 'supply' && p.landed), null, { timeout: 30000 });
  check(true, 'the supply pod lands');
  check(await call('barrage', 260, -120), 'an orbital barrage is called in');
  await page.waitForFunction(() => G.strikes.some(s => s.t < 0.4), null, { timeout: 30000 });
  check(true, 'barrage shells are falling');
  check(await call('precision', -220, -80), 'a precision strike is called in');
  check(await call('strafe', 0, -260), 'a strafing run is called in');
  await page.waitForFunction(() => G.jets.length > 0, null, { timeout: 30000 });
  check(true, 'the strike jet flies over');
  check(await call('laser', -260, 120), 'an orbital laser is called in');
  await sleep(4000);
  check(await page.evaluate(() => { __g.god(); G.hz = { k: 'meteor', t: 0.1, on: 0 }; G.strikes.push({ x: G.player.x + 200, y: G.player.y, r: 55, dmg: 0, t: 0.8, warn: true, meteor: true }); return true; }), 'a meteor is falling');
  await sleep(1500);
  await page.evaluate(() => { __g.god(); __g.win(); G.extractT = 9; const e = G.world.extract; G.shuttle = { x: e.x - 400, y: e.y - 150, h: 400, state: 'approach', t: 0, ramp: 0, board: 0 }; __g.tp(e.x + 120, e.y + 80); });
  await sleep(3000);
  check(await page.evaluate(() => G.state === 'play' || G.state === 'over'), 'the Heron comes in without errors');
  // an unbalanced restore in one queued drawing wipes out everything drawn after it, without an error
  const ends = await page.evaluate(() => { const f = V25Q.flush, out = []; const e = G.world.extract; V25Q.flush = function () { const n = this.fn.slice(0, this.n).map(q => q.name), a = ctx.getTransform(); f.call(this); const b = ctx.getTransform(); out.push(a.a === b.a && a.d === b.d && a.e === b.e && a.f === b.f, n.length); };
    try { for (const [h, state] of [[400, 'approach'], [90, 'land'], [0, 'wait']]) { G.shuttle = { x: e.x, y: e.y, h, state, t: 0.2, ramp: h ? 0 : 1, board: 0 }; draw(1 / 60); } } finally { V25Q.flush = f; } return out; });
  check(ends.length === 6 && ends[0] && ends[2] && ends[4] && ends[1] > 0, 'the depth queue leaves the camera as it found it with the Heron in the air, landing and on the pad ' + JSON.stringify(ends));
  // the other planets: thrown ground in their own colours, ash as it was, and everything that falls drawn without an error
  for (const [lv, deco] of [[3, 'frost'], [4, 'hive'], [2, 'ash'], [6, 'frost']]) {
    const r = await page.evaluate(lv => {
      G.state = 'menu'; window.__colossus = 'off'; SAVE.level = SAVE.best = lv; startMission(lv); G.wantTut = false; deploy(); G.intro = null; const p = G.player, w = G.world, o = { deco: w.pal.deco, fac: G.faction }; p.dropT = 0; __g.god();
      const e = earth25(); o.e = e && { d: [...e.dust], c: [...e.clod], glare: e.glare, heat: e.heat }; PARTS.forEach(q => { q.life = 0; }); landImpact(p.x + 90, p.y, true, 'hatch'); o.col = [...new Set(PARTS.filter(q => q.life > 0).map(q => q.color))];
      G.pods.push({ kind: 'supply', x: p.x + 120, y: p.y - 60, fall: 0.6, landed: false }); const ex = w.extract;
      G.jets.push({ x: p.x, y: p.y, ang: 0.4, t: 0.4, max: 0.9 }); G.strikes.push({ x: p.x + 60, y: p.y, r: 85, dmg: 0, t: 0.2, warn: true }, { x: p.x - 90, y: p.y, r: 55, dmg: 0, t: 0.5, warn: true, meteor: true });
      for (let i = 0; i < 8; i++) { simulationStep(); draw(1 / 60); }
      __g.tp(ex.x + 120, ex.y + 80); G.cam.x = ex.x; G.cam.y = ex.y; for (const h of [300, 60, 0]) { G.shuttle = { x: ex.x, y: ex.y, h, state: h ? 'land' : 'wait', t: 0.2, ramp: h ? 0 : 1, board: 0 }; draw(1 / 60); } G.shuttle = null; return o;
    }, lv);
    const c = r.e, ok = r.deco === deco && (deco === 'ash' ? c === null && r.col.includes('#5a4632') && r.col.includes('rgba(150,130,110,.42)') : !r.col.includes('#5a4632') && !r.col.includes('rgba(150,130,110,.42)') &&
      (deco === 'frost' ? c.d[2] > c.d[0] && Math.min(...c.d) > 180 : c.d[0] > c.d[2] && Math.max(...c.d) < 190) && c.glare < 1 && c.heat < 1);
    check(ok, 'level ' + lv + ' (' + r.deco + ', ' + r.fac + '): ' + (c ? 'dust ' + c.d + ', lumps ' + c.c : 'ash keeps its own colours') + '; pods, jets, meteors and the Heron draw');
  }
} catch (e) { failures.push(String(e && e.stack || e)); }
for (const e of errors) failures.push(e);
await browser.close(); server.close();
if (failures.length) { console.log('\nFAILED:\n' + failures.join('\n')); process.exit(1); }
console.log('\nAll 2.5D fall checks passed.');
