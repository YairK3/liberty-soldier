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
  await key('5'); // the fifth screen of the bar; C = its next tab
  assert.equal(await page.evaluate(() => TERM.id + ':' + TERM.tabId), 'settings:game');
  await capture('menu');
  await key('c');
  await capture('settings');
  await key('ArrowRight');
  assert.equal(await page.evaluate(() => SAVE.graphics.preset), 'Low');
  await key('ArrowDown');
  await key('ArrowRight'); // the frame rate has its own row and leaves the quality alone
  assert.deepEqual(await page.evaluate(() => [SAVE.graphics.preset, SAVE.graphics.cap, FX.reducedWeather, FX.weather]), ['Low', '60', false, false]);
  await page.click('[data-opt="fps"]');
  await page.reload();
  await ready();
  assert.deepEqual(await page.evaluate(() => [SAVE.graphics.preset, SAVE.graphics.cap, QUALITY, !!$('fpsCounter')]), ['Low', '60', 0.5, true]);
  // a mix of details from an older save is kept until a quality is picked
  await page.evaluate(() => { SAVE.graphics = { ...graphicsPreset('Low'), preset: 'Custom', lighting: 'Low', fps: 'On' }; saveGame(); });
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
    await page.waitForFunction(i => !!(PAD_INPUT.last & (1 << i)), index);
    await page.evaluate(() => { window.pad.buttons = []; });
    await page.waitForFunction(() => !PAD_INPUT.last);
  };
  await page.evaluate(() => { $('resumeBtn').focus(); openSettings(); });
  assert.equal(await page.$('#settings [data-opt="diff"], #settings #svReset, #settings #tutChk'), null); // ship only
  await press(5); // RB: the next tab
  assert.equal(await page.getAttribute('#settings .t-tab.on', 'data-stab'), 'graphics');
  assert.equal(await page.$('#settings [data-opt="view"], #settings [data-opt="renderer"]'), null); // they need a reload
  await press(15); // no quality matches the old mix: the first one
  assert.equal(await page.evaluate(() => SAVE.graphics.preset + SAVE.graphics.lighting), 'AutoHigh');
  await press(13);
  await press(13);
  await press(14);
  assert.equal(await page.evaluate(() => AQ.auto && !$('fpsCounter')), true);
  await press(1);
  assert.deepEqual(await page.evaluate(() => [G.state, !!$('settings'), document.activeElement.id]), ['pause', false, 'resumeBtn']);
  const quality = (i) => page.click('#settings [data-opt="quality"] [data-v="' + i + '"]');
  await page.evaluate(() => openSettings('graphics'));
  await quality(3);
  assert.equal(await page.evaluate(() => SAVE.graphics.preset), 'High');
  await capture('pause');
  for (const preset of ['Low', 'Ultra']) {
    await quality({ Low: 1, Ultra: 4 }[preset]);
    assert.equal(await page.evaluate(() => {
      const scale = QUALITY;
      G.state = 'play';
      for (let i = 0; i < 300; i++) autoQuality(0.08, 70);
      G.state = 'pause';
      return scale === QUALITY && AQ.level === 0;
    }), true);
    await page.evaluate(() => {
      $('settings').close();
      $('screen').classList.add('hidden');
      GT.w = null;
      draw(0);
    });
    await capture(preset.toLowerCase());
    await page.evaluate(() => $('screen').classList.remove('hidden'));
    await page.evaluate(() => openSettings('graphics'));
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
