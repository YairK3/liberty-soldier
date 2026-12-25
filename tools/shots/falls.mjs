// Stills of falling and flying things in the 2.5D view (js/09b-falls.js), 1920x1080.
//   node tools/shots/falls.mjs <out-dir> [renderer=2d|gl] [only=pod,heron,...] [view=25d|top] [level=5]
// Freezes the main loop, stages each scene (pod mid-fall, the Heron at several heights, jet strike, orbital strike, meteor) and writes <scene>.jpg.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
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
const W = 1920, H = 1080, only = opt('only', '').split(',').filter(Boolean), VIEW = opt('view', '25d'), LEVEL = +opt('level', 5);
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
await ctx.addInitScript(() => {
  localStorage.setItem('liberty.guide.seen', '1');
  const raf = requestAnimationFrame.bind(window);
  window.requestAnimationFrame = fn => fn.name === 'frame' || fn.name === 'capped' || (typeof nextFrame !== 'undefined' && fn === nextFrame) ? 0 : raf(fn);
});
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.stack || e.message); console.error(e.stack || e.message); });
const q = opt('renderer', '2d') === 'gl' ? '&webgl' : '&canvas2d';
await page.goto(`http://127.0.0.1:${server.address().port}/?view=${VIEW}${q}`);
await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 180000 });
await page.evaluate(async level => {
  SAVE.difficulty = 1; SAVE.tutDone = true; SAVE.diffSet = true; document.getElementById('diffPick')?.remove();
  window.__faction = 'bugs'; window.__colossus = 'off';
  GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset();
  startMission(level); G.started = true; buildActive();
  G.state = 'play'; G.intro = null; G.tut = null; input.active = true;
  const w = G.world; w.hour = 13; w.tod = todAt(13); w.weather = null; G.hz = null; envStart(); WX.dens = 0;
  await paintLoadAll(paintBiomeOf(w), null, 120000); GT.w = null;
}, LEVEL);
const SCENES = {
  pod: () => { const w = G.world; at(w.start.x, w.start.y, 40, -110);
    const pod = (kind, dx, dy, fall) => G.pods.push({ kind, x: G.player.x + dx, y: G.player.y + dy, ang: 0, source: CALLIN_BY_ID.resupply, fall, landed: false, used: false, life: 0 });
    pod('supply', 120, 70, 0.34); pod('weapon', -150, 40, 0.1); },
  heronhigh: () => { heron({ x: -560, y: -187, h: 370, state: 'approach', t: 4 }, -330, -260); },
  heronnear: () => { heron({ x: -90, y: -30, h: 222, state: 'approach', t: 6 }, 0, -90); },
  heronland: () => { heron({ x: 0, y: 0, h: 70, state: 'land', t: 9 }, 0, -40); },
  herondown: () => { heron({ x: 0, y: 0, h: 0, state: 'wait', t: 10.4, wT: 10, ramp: 0.6 }, 0, -30); },
  heronleave: () => { heron({ x: 220, y: 0, h: 160, state: 'leave', t: 1 }, 90, -90); G.result = 'win'; G.player.x += 4000; },
  jet: () => { const w = G.world; at(w.start.x, w.start.y, 0, -130); const p = G.player, ang = 0.12, T = JET_T;
    const j = { x: p.x, y: p.y - 100, ang, t: T, max: 0.9 }; G.jets.push(j);
    for (let i = 0; i < 10; i++) { const o = -220 + 440 * i / 9; const t = jetT(o) - T; if (t > 0) G.strikes.push({ x: j.x + Math.cos(ang) * o, y: j.y + Math.sin(ang) * o, r: 52, dmg: 0, t, warn: false }); else { G.booms.length < 9 && blastFx(j.x + Math.cos(ang) * o, j.y + Math.sin(ang) * o, 52); } } for (let i = 0; i < 6; i++) updateEffects(0.016); },
  strike: () => { const w = G.world; at(w.start.x, w.start.y, 0, -130); const p = G.player;
    const S = (dx, dy, t, m) => G.strikes.push({ x: p.x + dx, y: p.y + dy, r: m ? 55 : 85, dmg: 0, t, warn: true, meteor: m });
    S(-190, -110, 0.05); S(20, -150, 0.15); S(230, -70, 0.1); },
  meteor: () => { const w = G.world; at(w.start.x, w.start.y, 0, -130); const p = G.player;
    G.strikes.push({ x: p.x + 90, y: p.y - 90, r: 55, dmg: 0, t: 0.24, warn: true, meteor: true }); G.lasers.push({ x: p.x - 230, y: p.y - 90, life: 6, target: null, retarget: 0 }); },
};
const HELPERS = `
window.JET_T = 0.48; window.FRAMES = ${opt('renderer', '2d') === 'gl' ? 10 : 60}; // enough for the ground tiles to finish; software WebGL is slow
window.at = (x, y, ox, oy) => { const p = G.player; p.x = x; p.y = y; G.cam.x = x + ox; G.cam.y = y + oy; };
window.heron = (s, ox, oy) => { const e = G.world.extract; at(e.x + 150, e.y + 110, 0, 0); G.cam.x = e.x + ox; G.cam.y = e.y + oy; G.phase = 'exfil'; G.shuttle = Object.assign({ ramp: 0, board: 0 }, s, { x: e.x + s.x, y: e.y + s.y }); };`;
await page.evaluate(HELPERS);
for (const name of Object.keys(SCENES)) {
  if (only.length && !only.includes(name)) continue;
  await page.evaluate(({ src }) => {
    const p = G.player;
    G.pods.length = G.strikes.length = G.jets.length = G.lasers.length = G.booms.length = 0; G.shuttle = null; for (const l of LIGHTS) l.life = 0; if (typeof g25Clear === 'function') g25Clear(); G.aliens.length = 0; G.patrols = [];
    for (const q of PARTS) q.on = false; for (const q of PARTS) q.life = 0;
    p.dropT = 0; p.climbT = 0; p.hp = 1e9; p.ang = -0.6; G.phase = 'obj'; G.result = null;
    Math.random = mulberry32(47); G.t = 100;
    (0, eval)('(' + src + ')')();
    G.shake = 0; G.kick.x = G.kick.y = 0; mouse.sx = VW / 2 + 200; mouse.sy = VH / 2 - 80;
    for (let i = 0; i < FRAMES; i++) { G.zoom = VIEW_ZOOM; SCALE = BASE_SCALE * G.zoom; AQ.deadline = performance.now() + 1e7; draw(0); if (!G.booms.length) G.flash = 0; }
    document.getElementById('hud').style.visibility = 'hidden';
    for (const id of ['bark', 'center', 'msgs', 'tut']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
  }, { src: SCENES[name].toString() });
  await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 88, timeout: 240000 });
  console.log(name);
}
if (errors.length) { console.error('PAGE ERRORS:\n' + errors.join('\n')); process.exitCode = 1; }
await browser.close(); server.close();
