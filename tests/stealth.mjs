// node tests/stealth.mjs [screenshot directory]
// Normal difficulty, fresh save, seed 20261214. Pause RAF to advance exact game ticks.
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ogg': 'audio/ogg', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (p.includes('..')) { res.writeHead(403).end(); return; }
  if (p === '' || p.endsWith('/')) p += 'index.html';
  let body; try { body = await readFile(join(ROOT, p)); } catch { if (process.env.LOG404) console.error("404", p); res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(body);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_GAME = `http://127.0.0.1:${server.address().port}/?view=top`; // its numbers are for the flat top-down view
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const out = process.argv[2], errors = [];
page.on('pageerror', e => errors.push(e.message));
const capture = async name => {
  if (!out) return;
  await page.evaluate(() => { updateHUD(STEP); draw(STEP); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(out, name + '.jpg'), quality: 90 });
};
try {
  if (out) await mkdir(out, { recursive: true });
  await page.addInitScript(() => {
    localStorage.setItem('liberty.guide.seen', '1');
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = cb => cb.name === 'frame' ? 0 : raf(cb);
  });
  await page.goto(URL_GAME);
  await page.waitForFunction(() => !$('loading'), null, { timeout: 90000 });
  await page.evaluate(() => {
    SAVE.difficulty = 1; G.wantTut = false; deploy();
    window.setup = (level = 1, faction = 'bugs') => {
      Math.random = mulberry32(20261214);
      window.__faction = faction;
      startMission(level); G.state = 'play'; G.intro = null; G.player.dropT = 0;
      G.zoom = VIEW_ZOOM; SCALE = BASE_SCALE * G.zoom;
      G.aliens.length = G.patrols.length = 0;
      G.world.hour = 12; G.world.weather = null; envStart();
      return G.player;
    };
    window.sentry = (x, y, ang = Math.PI) => {
      const a = spawnAlien('skitter', G.player.x + x, G.player.y + y, false);
      Object.assign(a, { emerge: 0, ang, guard: G.world.nests[0], wanderT: 30 });
      return a;
    };
    window.tick = (n, play = false) => {
      for (let i = 0; i < n; i++) {
        G.t += STEP; buildAlienGrid();
        if (play) updatePlayer(STEP);
        updateAliens(STEP);
        if (play) { buildAlienGrid(); updateBullets(STEP); updateCallins(STEP); updateEffects(STEP); updateMission(STEP); }
      }
    };
  });
  const bypass = await page.evaluate(() => {
    const p = setup(), x = p.x, y = p.y;
    const group = { wx: x + 360, wy: y - 175, members: [sentry(0, -175, 0), sentry(50, -175, 0)] };
    G.patrols.push(group);
    group.members.forEach((a, i) => Object.assign(a, { guard: null, patrol: group, offX: i * 50, offY: 0 }));
    keys.AltLeft = keys.KeyD = true;
    tick(150, true);
    clearKeys();
    return { passed: p.x > group.members[1].x && group.members[0].x > x + 40, detected: G.detected };
  });
  assert.deepEqual(bypass, { passed: true, detected: false });
  await page.evaluate(() => {
    const p = setup(), a = sentry(105, 0, 0);
    if (!(coneMul(a, -1, 0) < coneMul(a, 1, 0))) throw Error('rear cone');
    G.world.props.push({ x: p.x + 52, y: p.y });
    a.ang = Math.PI; tick(65);
    if (a.sus || a.aggro) throw Error('saw through cover');
    G.world.props.pop();
    G.smokes.push({ x: p.x, y: p.y, r: 70, life: 12 });
    const source = { x: p.x + 130, y: p.y + 100 };
    recordNoise(200, source); source.x += 80;
    tick(30);
    if (a.aggro || a.lastX !== p.x + 130 || a.y <= p.y || !a.inspectT) throw Error('sound origin');
    tick(300);
    if (a.inspectT > 0 || a.aggro || a.sus) throw Error('investigation timeout');
    setup();
    const victim = sentry(20, 0, 0); G.player.ang = 0; buildAlienGrid(); meleeAttack();
    if (victim.hp > 0 || G.takedowns !== 1 || G.detected || G.calls.caller) throw Error('silent melee');
    const heavy = spawnAlien('brute', G.player.x + 30, G.player.y, false); heavy.emerge = 0;
    if (!tryTakedown(heavy, G.player) || heavy.hp <= 0 || G.takedowns !== 1) throw Error('nonlethal backstab');
  });
  console.log('Passed moving patrol, cover, smoke, investigation and melee');
  await page.evaluate(() => {
    const p = setup(); p.sneak = true;
    sentry(120, 0); sentry(120, 65); sentry(185, -55); sentry(215, 40);
    tick(28);
    if (!STL.susA || STL.hunt) throw Error('no focus');
  });
  await capture('focus');
  await page.evaluate(() => {
    const [a, b] = G.aliens;
    a.sus = b.sus = 0.999; tick(1);
    if (G.calls.caller !== a || b.calling || a.calling < 2.95) throw Error('simultaneous calls');
    tick(45);
  });
  await capture('caller');
  await page.evaluate(() => {
    const p = G.player, a = G.calls.caller;
    const patrol = { members: [a], wx: a.x + 300, wy: a.y };
    Object.assign(a, { patrol, offX: 0, offY: 0 });
    stunArea(a.x, a.y, 5, 1, 1, 1); tick(1);
    if (G.calls.caller || a.calling || G.calls.used || G.interruptions !== 1) throw Error('stun interruption');
    G.smokes.push({ x: p.x, y: p.y, r: 110, life: 12, R: 110, max: 12 });
    const last = a.lastX; p.x -= 60; tick(100);
    if (!a.aggro || a.los || a.lastX !== last || STL.see) throw Error('tracking hidden player');
    tick(360);
    if (a.aggro || a.wx !== patrol.wx || G.breachEv.length || G.interruptions !== 1) throw Error('resume route');
    const bonus = stealthBonus();
    G.time = G.calls.ready; spotted(a); damageAlien(a, 1e6, 0, 0, true); tick(2);
    if (G.interruptions !== 2 || stealthBonus() !== bonus) throw Error('repeat reward');
  });
  for (const [level, faction] of [[2, 'bugs'], [5, 'tithe']]) {
    const counts = await page.evaluate(([level, faction]) => {
      setup(level, faction);
      if (G.interruptions || G.detected || G.takedowns || stealthBonus()) throw Error('mission reset');
      sentry(100, 0); tick(240, true);
      return [G.faction, G.calls.used, G.breachEv.length, G.machDrops.length];
    }, [level, faction]);
    assert.deepEqual(counts, [faction, 1, +(faction === 'bugs'), +(faction === 'tithe')]);
  }
  console.log('Passed caller arbitration, interruption, search, reset and both faction responses');
  const gains = [];
  for (const loud of [true, false]) {
    gains.push(await page.evaluate(loud => {
      const p = setup(), t = G.world.terminals[0];
      if (loud) { sentry(95, 0); tick(60, true); }
      // Isolate scoring by moving onto the same unlocked terminal and forcing extraction.
      G.aliens.length = 0;
      p.x = t.x; p.y = t.y; t.unlocked = true;
      for (let i = 0; i < 965; i++) updateMission(STEP);
      checkObjectives(); checkObjectives();
      if (!t.done || G.quietObjectives !== Number(!loud)) throw Error('objective counted incorrectly');
      const xp = SAVE.xp; G.result = 'win'; endMission();
      if (SAVE.xp - xp !== G.xpGain) throw Error('XP bank');
      return G.xpGain;
    }, loud));
  }
  assert.equal(gains[1] - gains[0], 10);
  console.log('Loud / quiet XP', gains);
  if (out) {
    await page.waitForSelector('#medal .medal');
    await page.screenshot({ path: join(out, 'results.jpg'), quality: 90 });
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.close();
}
