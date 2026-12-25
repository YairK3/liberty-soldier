// The 2.5D Diapason: boots the game with ?view=25d (and without), spawns the worm next to the soldier and steps it through
// hunt, tell, arc and rear (and its death), checking that nothing throws and that the 2.5D art draws. Fails on any page error.
//   node tests/diapason25.mjs [shots-dir]      (D25_GL=1 runs it on GLX)
// With a shots dir it also writes side-by-side JPGs (2.5D left, the switch off right) of the worm rearing up, mid-arc, looming
// down and burrowing, on the ash Swarm boss world (level 11), at deviceScaleFactor 2.
import { createServer } from 'node:http';
import { readFile, mkdir, unlink } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.argv[2] || null;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ogg': 'audio/ogg', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (p.includes('..')) { res.writeHead(403).end(); return; }
  if (p === '' || p.endsWith('/')) p += 'index.html';
  try { const body = await readFile(join(ROOT, p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const failures = [], errors = [];
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failures.push(what); };
const browser = await chromium.launch(process.env.D25_GL ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {});

async function open(view) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  page.on('pageerror', e => errors.push(view + ' page error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) errors.push(view + ' console error: ' + m.text()); });
  await page.addInitScript(() => {
    localStorage.setItem('liberty.guide.seen', '1');
    localStorage.setItem('hive_drop_v1', JSON.stringify({ level: 11, best: 11, tutDone: true, diffSet: true }));
    const raf = window.requestAnimationFrame.bind(window); // the test steps the game itself once it is in the mission
    window.requestAnimationFrame = cb => window.__manual && (cb.name === 'nextFrame' || cb.name === 'frame') ? 0 : raf(cb);
  });
  const gl = process.env.D25_GL ? 'webgl' : ''; // D25_GL=1: run on the game's WebGL renderer (GLX) instead of Canvas 2D
  await page.goto(BASE + (view === '25d' ? '?view=25d' + (gl ? '&' + gl : '') : gl ? '?' + gl : ''));
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
  await page.evaluate(() => {
    window.__faction = 'bugs'; window.__colossus = 'off';
    Math.random = mulberry32(25); G.wantTut = false; SAVE.gfx = 'high';
    deploy(); G.intro = null; G.player.dropT = 0; window.__manual = true;
    window.__step = n => { for (let i = 0; i < n; i++) simulationStep(); };
    window.__draw = (zoom, cx, cy) => { G.zoom = zoom; SCALE = BASE_SCALE * zoom; G.cam.x = cx; G.cam.y = cy; G.shake = 0; draw(1 / 60); };
  });
  await page.waitForFunction(() => G.state === 'play', null, { timeout: 15000 });
  return page;
}

/* put the worm into a scene: kind = 'rear' | 'loom' | 'arc' | 'mound'; same steps on both pages so the moments match */
const SCENE = async (page, kind) => page.evaluate(async kind => {
  Math.random = mulberry32(7);
  const w = G.world, p = G.player, cx0 = w.W * 0.5, cy0 = w.H * 0.5; // the middle of the map, away from its edge
  w.weather = null; if (typeof WX !== 'undefined') WX.dens = 0; // clear air for the pictures (same on both pages)
  G.aliens.length = 0; G.colossi.length = 0; G.coloN = 0; p.hp = 1e9; p.x = cx0; p.y = cy0;
  const B = __g.spawnColossus('worm', cx0 + 300, cy0); buildAlienGrid(); // comes at you from the east, so the arc is seen side-on
  B.n = kind === 'arc' ? 0 : 2; B.state = 'hunt'; B.stT = kind === 'mound' ? 99 : 0; B.x = cx0 + 300; B.y = cy0; B.ang = Math.PI;
  const want = { rear: B => B.state === 'rear' && B.hold < 3.1, loom: B => B.state === 'rear' && B.hold < 0.9, arc: B => B.state === 'arc' && B.s > 470, mound: B => B.t > 0.45 }[kind];
  const seen = new Set();
  for (let i = 0; i < 1200 && !want(B); i++) { __step(1); p.hp = 1e9; p.x = cx0; p.y = cy0; seen.add(B.state); }
  for (let i = 0; i < 100 && V25.on && !d25Ready(); i++) await new Promise(r => setTimeout(r, 100)); // the 2.5D sheets load once a worm spawns in 2.5D
  const mx = (B.ex + (B.ex + B.ux * B.d.lane)) / 2;
  const cx = kind === 'mound' ? B.x : kind === 'arc' ? mx : B.ex + B.ux * (kind === 'loom' ? 280 : 0);
  const cy = (kind === 'mound' ? B.y : B.ey) - (V25.on && kind !== 'mound' ? (kind === 'rear' ? 520 : kind === 'arc' ? 230 : 230) : 0);
  const z = kind === 'mound' ? 1.2 : kind === 'rear' ? 0.36 : 0.6;
  window.__draw(z, cx, cy); window.__draw(z, cx, cy);
  return { state: B.state, seen: [...seen], ready: V25.on ? d25Ready() : null, nodes: V25.on && B.state !== 'hunt' ? d25Finish(B, d25Spine(B)).length : 0, top: V25.on && D25.N.length ? Math.round(Math.max(...D25.N.map(n => n.h))) : 0 };
}, kind);

try {
  const p25 = await open('25d'), p2d = await open('2d');
  check(await p25.evaluate(() => is25d()) && !(await p2d.evaluate(() => is25d())), 'the switch: ?view=25d turns the 2.5D view on, off by default');
  check(await p2d.evaluate(() => !PAINT.img['d25-seg']), 'with the switch off the 2.5D worm sheets are never asked for');
  if (SHOTS) await mkdir(SHOTS, { recursive: true });
  for (const kind of ['rear', 'arc', 'loom', 'mound']) {
    const a = await SCENE(p25, kind), b = await SCENE(p2d, kind);
    check(a.state === b.state, `${kind}: both pages reach the same moment (${a.state}; went through ${a.seen.join(', ')})`);
    if (kind !== 'mound') check(a.ready && a.nodes > 4, `${kind}: the 2.5D sheets are loaded and the spine has ${a.nodes} sprites, ${a.top} units at its highest`);
    if (kind === 'rear') check(a.top > 1500, 'rearing up, the 2.5D worm towers over 1500 units');
    if (SHOTS) {
      const fa = join(SHOTS, `_${kind}-25d.png`), fb = join(SHOTS, `_${kind}-2d.png`);
      await p25.screenshot({ path: fa }); await p2d.screenshot({ path: fb });
      const out = join(SHOTS, `diapason-${kind}.jpg`);
      execFileSync('convert', [fa, fb, '+append', '-resize', '50%', '-quality', '86', out]);
      await unlink(fa); await unlink(fb); console.log('  wrote ' + out);
    }
  }
  // run it for a while in each state, kill it mid-rear and let it fall, on both pages and on low graphics
  for (const page of [p25, p2d]) {
    const r = await page.evaluate(() => {
      const B = G.colossi[0], p = G.player; let frames = 0, bad = 0;
      for (const gfx of ['high', 'low']) { SAVE.gfx = gfx; for (let i = 0; i < 400; i++) { __step(1); p.hp = 1e9; if (i % 4 === 0) { draw(1 / 60); frames++; } } }
      SAVE.gfx = 'high';
      B.n = 2; B.state = 'hunt'; B.stT = 0; B.x = p.x; B.y = p.y - 300;
      for (let i = 0; i < 900 && !(B.state === 'rear' && B.hold < 2); i++) { __step(1); p.hp = 1e9; }
      const st = B.state; coloDown(B, 1, 0);
      for (let i = 0; i < 200; i++) { __step(1); if (i % 5 === 0) { draw(1 / 60); frames++; } }
      for (const a of G.colossi) if (!a.dead) bad++;
      return { frames, st, dead: B.dead, bad, fell: V25.on ? !!B.d25fell : true };
    });
    check(r.dead && r.st === 'rear' && r.fell && !r.bad, `${await page.evaluate(() => V25.on ? '2.5D' : 'flat')}: ${r.frames} frames over every state, high and low graphics, then killed while rearing (it topples)`);
  }
  // the hitboxes do not change with the view: same parts, same positions
  const pos = async page => page.evaluate(() => { const p = G.player; G.aliens.length = 0; G.colossi.length = 0; Math.random = mulberry32(3);
    const B = __g.spawnColossus('worm', p.x, p.y - 300); B.n = 0; B.state = 'hunt'; B.stT = 0; for (let i = 0; i < 160; i++) { __step(1); G.player.hp = 1e9; }
    return B.parts.map(a => [Math.round(a.x), Math.round(a.y), Math.round(a.h), a.under ? 1 : 0]).join(';'); });
  check(await pos(p25) === await pos(p2d), 'the worm\'s parts (hitboxes) sit in the same places with the switch on and off');
} catch (e) {
  failures.push('crashed: ' + (e && e.message || e)); console.log('  FAIL crashed: ' + (e && e.stack || e));
}
await browser.close(); server.close();
for (const e of new Set(errors)) { console.log('  FAIL ' + e); failures.push(e); }
console.log(failures.length ? `\n${failures.length} problem(s).` : '\nAll good.');
process.exit(failures.length ? 1 : 0);
