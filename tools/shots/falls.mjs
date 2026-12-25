// 2.5D falling-things stills: the same frozen moment drawn with the 2.5D switch on and off, side by side.
//   node tools/shots/falls.mjs <out-dir> [renderer=2d|gl]
// Boots with ?view=25d, freezes the main loop, stages each scene (pod mid-fall, Heron, orbital strike, jet strike),
// draws it with V25.on = false and true and writes <scene>-flat.png, <scene>-25d.png and a <scene>.jpg pair.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { extname, join, normalize, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const out = resolve(process.argv[2] || 'falls-shots');
const opt = (k, d) => { const a = process.argv.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (p.includes('..')) { res.writeHead(403).end(); return; }
  if (p === '' || p.endsWith('/')) p += 'index.html';
  try { res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(await readFile(join(ROOT, p))); } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
await mkdir(out, { recursive: true });
const W = 960, H = 600;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
await ctx.addInitScript(() => {
  localStorage.setItem('liberty.guide.seen', '1');
  const raf = requestAnimationFrame.bind(window);
  window.requestAnimationFrame = fn => fn.name === 'frame' || fn.name === 'capped' || (typeof nextFrame !== 'undefined' && fn === nextFrame) ? 0 : raf(fn);
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.stack || e.message));
const q = opt('renderer', '2d') === 'gl' ? '&webgl' : '&canvas2d';
await page.goto(`http://127.0.0.1:${server.address().port}/?view=25d${q}`);
await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 180000 });
await page.evaluate(async () => {
  SAVE.difficulty = 1; SAVE.tutDone = true; SAVE.diffSet = true; document.getElementById('diffPick')?.remove();
  window.__faction = 'bugs'; window.__colossus = 'off';
  GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset();
  startMission(1); G.started = true; buildActive();
  G.state = 'play'; G.intro = null; G.tut = null; input.active = true;
  const w = G.world; w.hour = 13; w.tod = todAt(13); w.weather = null; G.hz = null; envStart(); WX.dens = 0;
  await paintLoadAll(paintBiomeOf(w), null, 120000); GT.w = null;
});
const SCENES = {
  pod: () => { const p = G.player, w = G.world; p.x = w.start.x; p.y = w.start.y; G.cam.x = p.x + 60; G.cam.y = p.y - 60;
    p.dropT = 0.55; p.reinforce = false;
    G.pods.push({ kind: 'supply', x: p.x + 170, y: p.y - 40, ang: 0, source: CALLIN_BY_ID.resupply || CALLINS[0], fall: 0.35, landed: false, used: false, life: 0 });
    G.pods.push({ kind: 'weapon', x: p.x - 140, y: p.y - 120, ang: 0, source: CALLINS[0], fall: 0.75, landed: false, used: false, life: 0 }); },
  heron: () => { const e = G.world.extract, p = G.player; p.x = e.x + 140; p.y = e.y + 110; G.cam.x = e.x + 40; G.cam.y = e.y;
    G.phase = 'exfil'; G.shuttle = { x: e.x - 130, y: e.y - 45, h: 330, state: 'approach', ramp: 0, t: 4, board: 0 }; },
  heronland: () => { const e = G.world.extract, p = G.player; p.x = e.x + 140; p.y = e.y + 110; G.cam.x = e.x + 20; G.cam.y = e.y;
    G.phase = 'exfil'; G.shuttle = { x: e.x, y: e.y, h: 60, state: 'land', ramp: 0, t: 8, board: 0 }; },
  strike: () => { const p = G.player, w = G.world; p.x = w.start.x; p.y = w.start.y + 120; G.cam.x = p.x; G.cam.y = p.y - 120;
    G.strikes.push({ x: p.x - 60, y: p.y - 190, r: 150, dmg: 0, t: 0.22, warn: true });
    G.strikes.push({ x: p.x + 190, y: p.y - 120, r: 85, dmg: 0, t: 0.12, warn: true });
    G.strikes.push({ x: p.x + 120, y: p.y - 260, r: 55, dmg: 0, t: 0.45, warn: true, meteor: true });
    G.lasers.push({ x: p.x - 250, y: p.y - 60, life: 8, target: null, retarget: 0 }); },
  jet: () => { const p = G.player, w = G.world; p.x = w.start.x; p.y = w.start.y + 160; G.cam.x = p.x; G.cam.y = p.y - 140;
    const ang = 0.15; G.jets.push({ x: p.x, y: p.y - 150, ang, t: 0.44, max: 0.9 });
    for (let i = 0; i < 6; i++) { const o = -40 + i * 30; G.strikes.push({ x: p.x + Math.cos(ang) * o, y: p.y - 150 + Math.sin(ang) * o, r: 52, dmg: 0, t: jetT(o) - 0.44, warn: false }); } },
};
const files = [];
for (const name of Object.keys(SCENES)) {
  for (const mode of ['flat', '25d']) {
    await page.evaluate(({ src, on }) => {
      const w = G.world, p = G.player;
      G.pods.length = 0; G.strikes.length = 0; G.jets.length = 0; G.lasers.length = 0; G.shuttle = null; G.aliens.length = 0; G.patrols = [];
      p.dropT = 0; p.climbT = 0; p.hp = 1e9; p.ang = -0.6; G.phase = 'obj';
      (0, eval)('(' + src + ')')();
      V25.on = on; Math.random = mulberry32(47); G.t = 100;
      G.shake = 0; G.kick.x = G.kick.y = 0; mouse.sx = VW / 2 + 200; mouse.sy = VH / 2 - 80;
      for (let i = 0; i < 24; i++) { G.zoom = VIEW_ZOOM; SCALE = BASE_SCALE * G.zoom; AQ.deadline = performance.now() + 1e7; updateHUD(0); draw(0); }
      document.getElementById('hud').style.visibility = 'hidden';
      for (const id of ['bark', 'center', 'msgs', 'tut']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
    }, { src: SCENES[name].toString(), on: mode === '25d' });
    const f = join(out, `${name}-${mode}.png`); await page.screenshot({ path: f }); files.push(f);
  }
  // side by side: flat left, 2.5D right
  const pair = await page.evaluate(async ({ a, b }) => {
    const load = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = u; });
    const [A, B] = await Promise.all([load(a), load(b)]);
    const c = document.createElement('canvas'); c.width = A.width * 2 + 16; c.height = A.height; const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.drawImage(A, 0, 0); g.drawImage(B, A.width + 16, 0);
    g.font = 'bold 40px sans-serif'; g.fillStyle = '#ffd23c'; g.fillText('FLAT (switch off)', 30, 60); g.fillText('2.5D (?view=25d)', A.width + 46, 60);
    return c.toDataURL('image/jpeg', 0.86).split(',')[1];
  }, { a: 'data:image/png;base64,' + (await readFile(join(out, `${name}-flat.png`))).toString('base64'), b: 'data:image/png;base64,' + (await readFile(join(out, `${name}-25d.png`))).toString('base64') });
  await writeFile(join(out, name + '.jpg'), Buffer.from(pair, 'base64'));
  console.log(name);
}
if (errors.length) { console.error('PAGE ERRORS:\n' + errors.join('\n')); process.exitCode = 1; }
await browser.close(); server.close();
