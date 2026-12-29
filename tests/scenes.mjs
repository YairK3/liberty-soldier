// node tests/scenes.mjs [output-directory]
// FULL=1 disables adaptation. PROFILE=1 adds forced-raster pass timings.
// STAGES=1 profiles successive adaptive levels on the updated renderer.
// GAME_ROOT can point to an unpacked baseline. SCENE selects a single fixture.
// Measure animation intervals without instrumentation, then count six draws.
// Keep the battle state fixed while animating the camera and enemy poses.
// The real-loop fight and traversal benchmarks in smoke.mjs cover simulation.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = process.env.GAME_ROOT || join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (p.includes('..')) {
    res.writeHead(403).end();
    return;
  }
  if (p === '' || p.endsWith('/')) p += 'index.html';
  try {
    const body = await readFile(join(ROOT, p));
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL_GAME = `http://127.0.0.1:${server.address().port}/?view=top`; // its numbers are for the flat top-down view
const out = process.argv[2] || '/tmp/scenes';
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
try {
  for (const scene of ['firefight', 'swarm', 'night', 'fog', 'blizzard', 'explosions']) {
    if (process.env.SCENE && scene !== process.env.SCENE) continue;
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error));
    const session = await page.context().newCDPSession(page);
    await page.addInitScript(() => {
      const raf = requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (fn) => (fn.name === 'frame' ? 0 : raf(fn));
      const create = document.createElement.bind(document);
      window.surfaces = [];
      document.createElement = (...args) => {
        const el = create(...args);
        if (el instanceof HTMLCanvasElement) surfaces.push(new WeakRef(el));
        return el;
      };
    });
    await page.goto(URL_GAME);
    await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });
    const metrics = await page.evaluate(
      async ({ scene, profile, full, stages }) => {
        Math.random = mulberry32(47);
        SAVE.gfx = 'high';
        G.wantTut = false;
        deploy();
        G.intro = null;
        G.player.dropT = 0;
        G.zoom = VIEW_ZOOM;
        SCALE = BASE_SCALE * G.zoom;
        const { x, y } = G.player;
        G.world.hour = scene === 'night' ? 23 : 12;
        G.world.weather = WEATHER[scene] ? scene : null;
        envStart();
        WX.dens = G.world.weather ? 1 : 0;
        G.aliens.length = 0;
        G.maxAliens = 100;
        const cols = scene === 'swarm' ? 12 : 5;
        for (let i = 0; i < cols * (cols === 12 ? 8 : 3); i++) {
          const a = spawnAlien(
            ['skitter', 'hunter', 'spitter', 'brute'][i % 4],
            x + ((i % cols) - cols / 2) * 58,
            y + Math.floor(i / cols) * 52 - (cols === 12 ? 180 : 75),
            true,
            true,
          );
          a.emerge = 0;
        }
        buildAlienGrid();
        for (let i = 0; i < 16; i++) fireBullet(x + i * 17, y - i * 5, -0.3, 600, 10, 0, 1);
        if (scene === 'explosions') {
          for (let i = 0; i < 8; i++) blastFx(x + ((i % 4) - 1.5) * 150, y + (i < 4 ? -100 : 100), 90);
          updateEffects(0.09);
          G.shake = 0;
        }
        function render(i) {
          G.t = 20 + i / 60;
          G.cam.x = x + 95 * Math.sin(i / 32);
          G.cam.y = y + 25 * Math.cos(i / 18);
          for (const a of G.aliens) {
            a.gait = i / 9 + a.x;
            a.ang = i * 0.024 + a.y;
          }
          updateHUD(1 / 60);
          draw(1 / 60);
        }
        const raster = {};
        function rasterMedian() {
          const times = [];
          for (let i = -12; i < 24; i++) {
            const start = performance.now();
            render(i);
            ctx.getImageData(0, 0, 1, 1);
            if (i >= 0) times.push(performance.now() - start);
          }
          return +times.sort((a,b) => a-b)[12].toFixed(2);
        }
        if (stages) {
          for (let level = 0; level < WORLD_SCALE.length; level++) {
            for (let i = 0; AQ.level < level && i < 24; i++) autoQuality(0.08, 60);
            if (AQ.level !== level) throw new Error('Quality level did not advance');
            raster[level] = rasterMedian();
          }
        }
        if (profile && !stages) {
          for (const key of [
            'all',
            'postProcess',
            'drawAtmosphere',
            'compositeLighting',
            'renderLighting',
            'drawGround',
            'drawAlien',
            'drawEnvOverlay',
            'drawParticles',
          ]) {
            const saved = window[key];
            if (key !== 'all' && typeof saved !== 'function') throw new Error('Unknown pass ' + key);
            if (key !== 'all') window[key] = () => {};
            raster[key] = rasterMedian();
            if (key !== 'all') window[key] = saved;
          }
        }
        const gaps = [],
          work = [];
        let last;
        for (let i = -90; i < 90; i++) {
          const now = await new Promise(requestAnimationFrame);
          const start = performance.now();
          render(i);
          const ms = performance.now() - start;
          if (!full && !stages && last && now > last) autoQuality((now - last) / 1000, ms);
          document.body.classList.toggle('fx-low', !fxOn() || AQ.simpleLegs || QUALITY < 1 || AQ.glassOff);
          if (i >= 0) {
            gaps.push(now - last);
            work.push(ms);
          }
          last = now;
        }
        const avg = (a) => +(a.reduce((x, y) => x + y) / a.length).toFixed(2);
        let worst30 = 0;
        for (let i = 0; i <= gaps.length - 30; i++) worst30 = Math.max(worst30, avg(gaps.slice(i, i + 30)));
        let calls = 0,
          sprites = 0;
        const proto = CanvasRenderingContext2D.prototype;
        for (const name of [
          'drawImage',
          'fill',
          'stroke',
          'fillRect',
          'clearRect',
          'strokeRect',
          'fillText',
          'strokeText',
        ]) {
          const original = proto[name];
          proto[name] = function (...args) {
            calls++;
            if (name === 'drawImage') sprites++;
            return original.apply(this, args);
          };
        }
        for (let i = 90; i < 96; i++) render(i);
        return {
          scene,
          ms: avg(gaps),
          fps: +(1000 / avg(gaps)).toFixed(1),
          slowest30: +(1000 / worst30).toFixed(1),
          p95: +gaps.sort((a, b) => a - b)[85].toFixed(1),
          over50: gaps.filter((t) => t > 50).length,
          work: avg(work),
          calls: Math.round(calls / 6),
          sprites: Math.round(sprites / 6),
          bugs: G.aliens.length,
          height: cv.height,
          lighting: fxOn(),
          painted: !!pimg('sw-skitter-f'),
          raster,
        };
      },
      { scene, profile: !!process.env.PROFILE, full: !!process.env.FULL, stages: !!process.env.STAGES },
    );
    await page.screenshot({ path: join(out, scene + '.jpg'), quality: 90 });
    await session.send('HeapProfiler.collectGarbage');
    Object.assign(
      metrics,
      await page.evaluate(() => {
        // Estimate live detached canvas RGBA bytes, excluding decoded images and GPU copies.
        const live = surfaces.map((ref) => ref.deref()).filter((c) => c && !c.isConnected);
        return {
          canvases: live.length,
          sceneryMiB: +(Object.values(PAINT.img).reduce((sum, im) =>
            sum + (im.scenery ? im.scenery.width * im.scenery.height * 4 : 0), 0) / 1048576).toFixed(1),
          MiB: +(live.reduce((s, c) => s + c.width * c.height * 4, 0) / 1048576).toFixed(1),
        };
      }),
    );
    if (errors.length) throw errors[0];
    if (!metrics.painted || !metrics.calls || !metrics.sprites) throw new Error('Incomplete scene ' + scene);
    console.log(JSON.stringify(metrics));
    await writeFile(join(out, scene + '.json'), JSON.stringify(metrics, null, 2));
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
