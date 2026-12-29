// node tools/shots/air25.mjs <out-dir> [scene,scene...] [n=1] [dt=0.3] [root=dir] [w=1280] [h=720] [scenes=file.json]
// Weather, air and sky in the tilted view: n stills of each scene, dt seconds of game time apart, through the real frame. [off=1]
// Scene: level, hour, weather, gust (0-1, held), front (seconds since a storm broke: the wall rolls in; negative = before it),
// at (JS that gives the spot from w, default w.start), x/y (offset from it), ang (where the lamp points), pack (enemies), run (seconds stepped first), rain,
// hz (hazard state), js (run once before the first still), step (run before every step).
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const A = process.argv.slice(2), opt = (k, d) => { const a = A.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; }, plain = A.filter(s => !/^\w+=/.test(s));
const out = plain[0] || '/tmp/air25', only = plain[1] && plain[1].split(','), N = +opt('n', 1), DT = +opt('dt', 0.3), root = opt('root'), OFF = opt('off'); // off=1: without 08l-air25, for a before
const TRENCH = '(w.h25&&w.h25.trenches[0]?{x:w.h25.trenches[0].pts[w.h25.trenches[0].pts.length>>1][0],y:w.h25.trenches[0].pts[w.h25.trenches[0].pts.length>>1][1]}:w.start)', CLIFF = '(w.h25&&w.h25.cliffs[0]||w.start)';
const S = {
  'hive-day': { level: 1, hour: 12 }, 'hive-dawn': { level: 4, hour: 6.4, at: TRENCH, y: 120 }, 'hive-dusk': { level: 7, hour: 18.8 }, 'hive-night': { level: 7, hour: 23, at: TRENCH, y: 90 }, 'hive-dust': { level: 10, hour: 15, weather: 'duststorm', gust: 1 }, 'hive-front': { level: 10, hour: 15, weather: 'duststorm', front: 0 }, 'hive-rain': { level: 4, hour: 11, rain: 1 },
  'ash-day': { level: 5, hour: 13 }, 'ash-dusk': { level: 5, hour: 18.7, at: CLIFF, y: 260 }, 'ash-night': { level: 5, hour: 23, at: TRENCH, y: 90 }, 'ash-storm': { level: 5, hour: 16, weather: 'ashstorm', gust: 1 }, 'ash-front': { level: 5, hour: 16, weather: 'ashstorm', front: 0 },
  'ash-meteors': { level: 2, hour: 23, hz: 'meteor' }, 'ash-ion': { level: 8, hour: 22, hz: 'ion' }, 'ash-fog': { level: 5, hour: 18, weather: 'fog', at: CLIFF, y: 260 },
  'frost-day': { level: 3, hour: 12 }, 'frost-dawn': { level: 3, hour: 6.4, at: CLIFF, y: 260 }, 'frost-night': { level: 9, hour: 0.5 }, 'frost-blizzard': { level: 6, hour: 10, weather: 'blizzard' }, 'frost-fog': { level: 3, hour: 8, weather: 'fog', at: TRENCH, y: 90 },
  ...(opt('scenes') ? JSON.parse(readFileSync(opt('scenes'), 'utf8')) : {}) };
mkdirSync(out, { recursive: true });
const dir = resolve(root || fileURLToPath(new URL('../../', import.meta.url))), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.ogg': 'audio/ogg', '.woff2': 'font/woff2' };
const server = createServer(async (q, r) => { const p = new URL(q.url, 'http://x').pathname; let d; try { d = await readFile(dir + (p === '/' ? '/index.html' : decodeURIComponent(p))); } catch { return r.writeHead(404).end(); } r.writeHead(200, { 'Content-Type': types[extname(p)] || 'text/html' }).end(d); }); await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: +opt('w', 1280), height: +opt('h', 720) } }), errs = []; page.on('pageerror', e => errs.push(e.stack || e.message)); page.on('console', m => { if (m.type() === 'error' && !/status of 404/.test(m.text())) console.log('  console:', m.text().slice(0, 900)); });
await page.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
await page.addInitScript(() => { localStorage.setItem('liberty.guide.seen', '1'); let n = 47; Math.random = () => { const v = n = (Math.imul(n, 1664525) + 1013904223) | 0; return (v >>> 0) / 4294967296; };
  const raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = f => f.name === 'frame' || f.name === 'capped' || (typeof nextFrame !== 'undefined' && f === nextFrame) ? 0 : raf(f); });
await page.goto('http://127.0.0.1:' + server.address().port + '/?dev&webgl&view=25d'); await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 300000 });
if (OFF) await page.evaluate(() => { WX25.off = true; });
for (const [name, sc] of Object.entries(S)) {
  if (only && !only.includes(name)) continue; const t0 = Date.now();
  await page.evaluate(async sc => {
    Math.random = mulberry32(47); window.__colossus = 'off'; SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0; GUIDE.end(); hideScreen(); document.getElementById('diffPick')?.remove(); $('hud').classList.remove('hidden');
    startMission(sc.level); G.started = true; buildActive(); G.state = 'play'; G.tut = null; const w = G.world, p = G.player;
    const t0 = performance.now(); while (art25Waiting(w, 0.05) && performance.now() - t0 < 60000) await new Promise(r => setTimeout(r, 100));
    await paintLoadAll(paintBiomeOf(w), null, 60000); G.intro = null; p.dropT = 0; p.climbT = 0; $('hud').style.visibility = 'hidden';
    w.hour = sc.hour; w.tod = todAt(sc.hour); w.weather = sc.weather || null; G.hz = sc.hz ? { k: sc.hz, t: 999, on: 0, quake: 0 } : null; envStart(); G.clock = 1; WX.next = 999; if (w.weather) WX.dens = sc.gust || sc.weather === 'fog' || sc.weather === 'blizzard' ? 0.95 : 0.12;
    const at = sc.at ? new Function('w', 'return ' + sc.at)(w) : w.start; p.x = at.x + (sc.x || 0); p.y = at.y + (sc.y || 0); pushOut(p, p.r, 2); p.ang = sc.ang == null ? -0.9 : sc.ang;
    G.aliens.length = 0; G.patrols = []; const ts = w.faction === 'tithe' ? ['bailiff', 'bailiff', 'shear', 'assessor'] : ['skitter', 'skitter', 'hunter', 'brute'];
    if (sc.pack !== 0) ts.forEach((t, i) => { const a = -1.5 + i * 0.6; spawnAlien(t, p.x + Math.cos(a) * (190 + i * 40), p.y + Math.sin(a) * (170 + i * 30), false); }); GT.w = null;
    const S0 = { x: p.x, y: p.y }, sf = sc.step ? new Function('w', 'p', sc.step) : null;
    window.__air = (dt, last) => { const n = Math.max(1, Math.round(dt / STEP)); for (let i = 0; i < n; i++) { p.hp = 1e9; p.x = S0.x; p.y = S0.y; p.ang = sc.ang == null ? -0.9 : sc.ang; mouse.x = innerWidth / 2 + Math.cos(p.ang) * 220; mouse.y = innerHeight / 2 + Math.sin(p.ang) * 180; G.clock = 1; for (const a of G.aliens) { a.aggro = false; a.sus = 0; }
        if (sc.gust != null) { WX.on = 20; WX.gust = sc.gust; WX.next = 999; } if (sc.rain) TERR.rainK = 1; if (sf) sf(w, p); simulationStep(); if (sc.rain) TERR.rainK = 1;
        G.cam.x = p.x; G.cam.y = p.y - 40; G.zoom = 1; SCALE = BASE_SCALE * VIEW_ZOOM; if (i % 12 === 11) draw(0.2); } for (let k = 0; k < (last ? 4 : 1); k++) draw(1 / 60); };
    __air(sc.run || 0.6, true); if (sc.js) new Function('w', 'p', sc.js)(w, p);
    if (sc.front != null) { WX.next = Math.max(0, -sc.front); WX.warned = true; if (sc.front > 0) __air(sc.front, true); }
  }, sc);
  for (let i = 0; i < N; i++) { await page.evaluate(([d, l]) => __air(d, l), [i ? DT : 0.05, true]); await page.screenshot({ path: `${out}/${name}${N > 1 ? '-' + String(i).padStart(2, '0') : ''}.jpg`, type: 'jpeg', quality: 90 }); }
  console.log(name, ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
if (errs.length) console.log('PAGE ERRORS', [...new Set(errs)].slice(0, 6).join('\n'));
await browser.close(); process.exit(0);
