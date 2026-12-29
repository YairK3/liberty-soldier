// node tests/graphics.mjs [capture directory]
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
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.json': 'application/json', '.svg': 'image/svg+xml' };

const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (p.includes('..')) { res.writeHead(403).end(); return; }
  if (p === '' || p.endsWith('/')) p += 'index.html';
  try { const body = await readFile(join(ROOT, p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_GAME = `http://127.0.0.1:${server.address().port}/?view=top`;

const out = process.argv[2] || join(ROOT, 'docs/graphics');
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error));
  const capture = name => page.screenshot({ path: join(out, name + '.jpg'), quality: 88, animations: 'disabled' });
  const key = code => page.keyboard.press(code);
  const ready = () => page.waitForFunction(() => !$('loading'), null, { timeout: 90000 });
  await page.goto(URL_GAME);
  await ready();
  if (await page.$('#diffPick')) await key('Escape'); // first launch asks for a difficulty and nothing else; Esc keeps Normal and shows the ship
  await page.click('#howBtn');
  await page.click('#guideSkip');
  await key('Shift+T'); // the ship terminal: Shift+T steps back from the loadout terminal to Systems, 1 = its Settings tab
  await key('1');
  assert.equal(await page.evaluate(() => TERM.id + ':' + TERM.tabId), 'systems:settings');
  await capture('menu');
  await page.click('#graphicsBtn');
  await capture('settings');
  await key('ArrowRight');
  assert.equal(await page.evaluate(() => SAVE.graphics.preset), 'Low');
  await key('ArrowDown');
  await key('ArrowRight');
  assert.equal(await page.evaluate(() => SAVE.graphics.preset), 'Custom');
  await page.selectOption('#graphics-fps', 'On');
  await page.reload();
  await ready();
  assert.deepEqual(await page.evaluate(() => [SAVE.graphics.preset, FX.halfRate, QUALITY, !!$('fpsCounter')]), ['Custom', true, 0.5, true]);
  await page.evaluate(() => {
    Math.random = mulberry32(47);
    G.wantTut = false;
    deploy();
    G.intro = null;
    G.player.dropT = 0;
    G.zoom = VIEW_ZOOM;
    G.world.hour = 19;
    envStart();
    const { x, y } = G.player;
    G.cam.x = x; G.cam.y = y;
    for (let i = 0; i < 8; i++) spawnAlien('hunter', x + 130 + i * 18, y - 160 + i * 40, true, true).emerge = 0;
    buildAlienGrid();
    updateHUD(1 / 60);
    pauseGame();
  });
  const clock = await page.evaluate(() => G.t);
  // Exercise the same polling path as a connected standard controller.
  await page.evaluate(() => {
    window.pad = { buttons: [], axes: [0, 0] };
    navigator.getGamepads = () => [window.pad];
    window.dispatchEvent(new Event('gamepadconnected'));
  });
  const press = async index => {
    await page.evaluate(i => { window.pad.buttons[i] = { pressed: true }; }, index);
    await page.waitForTimeout(150);
    await page.evaluate(() => { window.pad.buttons = []; });
    await page.waitForTimeout(150);
  };
  await page.click('#howBtn');
  await press(0);
  assert.equal(await page.textContent('#guideCount'), '2 / 6');
  await press(1);
  assert.equal(await page.textContent('#guideCount'), '1 / 6');
  await press(9);
  assert.equal(await page.isVisible('#guide[open]'), false);
  assert.equal(await page.evaluate(() => G.state), 'pause');
  await press(0);
  await press(13);
  await press(15);
  assert.equal(await page.evaluate(() => SAVE.graphics.lighting), 'High');
  await press(1);
  assert.equal(await page.evaluate(() => G.state), 'pause');
  await page.click('#graphicsBtn');
  await page.click('#graphics footer button:first-child');
  assert.equal(await page.evaluate(() => AQ.auto && !$('fpsCounter')), true);
  await page.selectOption('#graphics-preset', 'High');
  await capture('pause');
  for (const preset of ['Low', 'Ultra']) {
    await page.selectOption('#graphics-preset', preset);
    assert.equal(await page.evaluate(() => {
      const scale = QUALITY;
      G.state = 'play';
      for (let i = 0; i < 300; i++) autoQuality(0.08, 70);
      G.state = 'pause';
      return scale === QUALITY && AQ.level === 0;
    }), true);
    await page.evaluate(() => {
      $('graphics').close();
      $('screen').classList.add('hidden');
      GT.w = null;
      draw(0);
    });
    await capture(preset.toLowerCase());
    await page.evaluate(() => $('screen').classList.remove('hidden'));
    await page.click('#graphicsBtn');
  }
  await key('Escape');
  assert.deepEqual(await page.evaluate(() => [G.state, G.t]), ['pause', clock]);
  await key('Escape');
  assert.equal(await page.evaluate(() => G.state), 'play');
  assert.deepEqual(errors, []);
  console.log('Graphics checks passed');
} finally {
  await browser.close();
  server.close();
}
