// The 2.5D Diapason: boots the game with ?view=25d (and without), spawns the worm next to the soldier and steps it through
// hunt, tell, arc and rear (and its death), checking that nothing throws, that the 2.5D art draws, that the pose honours the
// gameplay hitboxes and that the game's random stream is untouched. Fails on any page error.
//   node tests/diapason25.mjs [shots-dir] [scene,scene]     (D25_GL=1 runs it on GLX)
// With a shots dir it only writes 1920x1080 JPGs of the scenes (mound, erupt, arc, dive, rear, loom, death) on level 11 (ash,
// Swarm boss world): <scene>.jpg through the game's own camera, <scene>-wide.jpg pulled back to the whole animal.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.argv[2] || null, ONLY = process.argv[3] ? process.argv[3].split(',') : ['mound', 'erupt', 'arc', 'dive', 'rear', 'loom', 'death'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ogg': 'audio/ogg', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (p.includes('..')) { res.writeHead(403).end(); return; }
  if (p === '' || p.endsWith('/')) p += 'index.html';
  try { let body = await readFile(join(ROOT, p)); if (p === 'js/01b-view25d.js') body += '\nif (!V25.sun) V25.sun = V25.SUN;\n'; /* 09b-falls.js still reads the old stub's name at load; drop this line once it is ported */ res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const failures = [], errors = [];
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failures.push(what); };
const browser = await chromium.launch(process.env.D25_GL ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {});

async function open(view) {
  const page = await browser.newPage({ viewport: SHOTS ? { width: 1920, height: 1080 } : { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errors.push(view + ' page error: ' + e.message + ' ' + String(e.stack).split('\n').slice(1, 3).join(' ')));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) errors.push(view + ' console error: ' + m.text()); });
  await page.addInitScript(() => {
    window.__colossus = 'off'; localStorage.setItem('liberty.guide.seen', '1');
    localStorage.setItem('hive_drop_v1', JSON.stringify({ level: 11, best: 11, tutDone: true, diffSet: true }));
    const raf = window.requestAnimationFrame.bind(window); // the test steps the game itself once it is in the mission
    window.requestAnimationFrame = cb => window.__manual && (cb.name === 'nextFrame' || cb.name === 'frame') ? 0 : raf(cb);
  });
  const gl = process.env.D25_GL ? 'webgl' : ''; // D25_GL=1: run on the game's WebGL renderer (GLX) instead of Canvas 2D
  await page.goto(BASE + (view === '25d' ? '?view=25d' + (gl ? '&' + gl : '') : gl ? '?' + gl : ''));
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 40000 });
  await page.evaluate(() => {
    window.__faction = 'bugs'; window.__colossus = 'off';
    Math.random = mulberry32(25); G.wantTut = false; SAVE.gfx = 'high';
    deploy(); G.intro = null; G.player.dropT = 0; window.__manual = true;
    window.__cam = dt => { const p = G.player, m = screenToWorld(VW / 2, VH / 2), k = 1 - Math.exp(-dt * 6); let tx = p.x + (m.x - p.x) * 0.18, ty = p.y + (m.y - p.y) * 0.18; if (is25d()) { tx += DIR.ox; ty += DIR.oy; } // the follow camera of 11-main
      G.cam.x = lerp(G.cam.x, tx, k); G.cam.y = lerp(G.cam.y, ty, k); G.shake = Math.max(0, G.shake - dt * 30); };
    window.__step = n => { for (let i = 0; i < n; i++) { simulationStep(); __cam(STEP); for (const l of LIGHTS) l.life -= STEP; } };
    window.__draw = (zoom, cx, cy) => { G.zoom = zoom; SCALE = BASE_SCALE * zoom; G.cam.x = cx; G.cam.y = cy; G.shake = 0; draw(1 / 60); };
  });
  await page.waitForFunction(() => G.state === 'play', null, { timeout: 15000 });
  return page;
}

/* put the worm into a scene and step to its moment; the same steps on every page, so the moments match */
const SCENE = async (page, kind) => page.evaluate(async kind => {
  Math.random = mulberry32(7);
  const w = G.world, p = G.player, cx0 = w.W * 0.5, cy0 = w.H * 0.5; // the middle of the map, away from its edge
  document.querySelectorAll('#msgs > *').forEach(e => e.remove());
  G.aliens.length = 0; G.colossi.length = 0; G.coloN = 0; G.lobs.length = 0; p.hp = 1e9; p.x = cx0; p.y = cy0; p.dropT = 0; G.cam.x = cx0; G.cam.y = cy0;
  w.weather = null; if (typeof WX !== 'undefined') WX.dens = 0; // clear air: level 11 has fog banks
  if (V25.on) { D25.DEB.length = 0; D25.CR.length = 0; }
  const side = kind === 'arc' || kind === 'dive' || kind === 'erupt', sx = side ? -330 : -110, sy = side ? -60 : -340; // arcs run across the screen, a rearing worm comes from the north
  const B = __g.spawnColossus('worm', cx0 + sx, cy0 + sy); buildAlienGrid();
  B.n = side ? 0 : 2; B.state = 'hunt'; B.stT = kind === 'mound' ? 99 : 0; B.x = cx0 + sx; B.y = cy0 + sy; B.ang = Math.atan2(-sy, -sx);
  for (let i = 0; i < 100 && V25.on && !d25Ready(); i++) await new Promise(r => setTimeout(r, 100)); // the 2.5D sheets load once a worm spawns in 2.5D
  const want = { mound: B => B.t > 0.7, erupt: B => B.state === 'arc' && B.s > 260, arc: B => B.state === 'arc' && B.s > 470, dive: B => B.state === 'arc' && B.s > 850, rear: B => B.state === 'rear' && B.hold < 2.95, loom: B => B.state === 'rear' && B.hold < 1.05, death: B => B.dead && B.deadT > 3 }[kind];
  const seen = new Set();
  for (let i = 0; i < 1500 && !want(B); i++) { __step(1); p.hp = 1e9; p.ragT = 0; seen.add(B.state); if (B.state === 'arc') { p.x = cx0 - 60; p.y = cy0 + 190; } else if (B.state === 'rear') { p.x = cx0 - 190; p.y = cy0 + 110; } else { p.x = cx0; p.y = cy0; }
    if (kind === 'death' && B.state === 'rear' && B.hold < 2.4 && !B.dead) coloDown(B, 1, 0); }
  G.shake = 0; for (const k in G.stat) G.stat[k] = 0; p.ang = Math.atan2(B.y - p.y, B.x - p.x); updateHUD(0.016); draw(1 / 60);
  return { state: B.state, seen: [...seen], ready: V25.on ? d25Ready() : null, nodes: V25.on && B.state !== 'hunt' ? d25Spine(B).length : 0, top: V25.on && D25.N.length ? Math.round(Math.max(...D25.N.map(n => n.h))) : 0 };
}, kind);
/* the same moment, pulled back so the whole animal is in the picture */
const WIDE = page => page.evaluate(() => { const B = G.colossi[0], o = {}, z = G.zoom, c = [G.cam.x, G.cam.y];
  if (!d25Frame(B, o)) { o.x = B.x; o.y = B.y; o.top = 100; }
  const need = Math.max(B.dead ? 1500 : 520, o.top * V25.KZ + 420); SCALE = VH / need; G.zoom = SCALE / BASE_SCALE; G.cam.x = o.x; G.cam.y = o.y - o.top * V25.KZ / V25.KY * 0.5; draw(1 / 60); draw(1 / 60); draw(1 / 60); return [z, c]; });

try {
  if (SHOTS) {
    await mkdir(SHOTS, { recursive: true }); const pg = await open('25d');
    for (const kind of ONLY) { const a = await SCENE(pg, kind); await pg.evaluate(async n => { for (let i = 0; i < n; i++) { draw(0); await new Promise(r => setTimeout(r)); } }, process.env.D25_GL ? 12 : 40); // let the ground tiles catch up
     
      await pg.screenshot({ path: join(SHOTS, kind + '.jpg'), type: 'jpeg', quality: 88, timeout: 240000 }); await WIDE(pg); await pg.evaluate(async n => { for (let i = 0; i < n; i++) { draw(0); await new Promise(r => setTimeout(r)); } }, process.env.D25_GL ? 12 : 40); await pg.screenshot({ path: join(SHOTS, kind + '-wide.jpg'), type: 'jpeg', quality: 88, timeout: 240000 }); console.log(kind, JSON.stringify(a)); }
    for (const e of new Set(errors)) console.log('  FAIL ' + e); await browser.close(); server.close(); process.exit(errors.length ? 1 : 0);
  }
  const p25 = await open('25d'), p2d = await open('2d');
  const asked = []; p2d.on('request', r => { if (/d25-/.test(r.url())) asked.push(r.url()); });
  check(await p25.evaluate(() => is25d()) && !(await p2d.evaluate(() => is25d())), 'the switch: ?view=25d turns the 2.5D view on, off by default');
  check(await p25.evaluate(() => !Object.keys(PAINT.img).some(k => /^d25-/.test(k))), 'the 2.5D sheets are not loaded before a worm spawns');
  for (const kind of ['rear', 'arc', 'loom', 'mound']) {
    const a = await SCENE(p25, kind), b = await SCENE(p2d, kind);
    check(a.state === b.state, `${kind}: both pages reach the same moment (${a.state}; went through ${a.seen.join(', ')})`);
    if (kind !== 'mound') check(a.ready && a.nodes > 4, `${kind}: the 2.5D sheets are loaded and the spine has ${a.nodes} sprites, ${a.top} units at its highest`);
    if (kind === 'rear') { check(a.top > 1500, 'rearing up, the 2.5D worm towers over 1500 units');
      check(await p25.evaluate(() => { const o = {}, B = G.colossi[0]; return d25Frame(B, o) && o.top > 1500 && Math.hypot(o.x - B.ex, o.y - B.ey) < 600; }), 'd25Frame hands the camera the body\'s ground centre and its height');
      check(await p25.evaluate(() => { const B = G.colossi[0]; return d25Spine(B).some(n => n.part === 'seg' && n.v === 2 && Math.hypot(n.x - B.head.gx, n.y - B.head.gy, n.h - d25Hit(B.head.h)) < n.r * 1.2); }), 'while it towers, a wound plate sits on the head\'s hitbox'); }
    if (kind === 'loom') check(await p25.evaluate(() => { const B = G.colossi[0], n = d25Spine(B)[0], o = D25.HEAD_U * 0.72; return Math.hypot(n.x + n.tx * o - B.head.gx, n.y + n.ty * o - B.head.gy, n.h + n.tz * o - d25Hit(B.head.h)) < 60; }), 'looming, the drawn mouth is on the head\'s hitbox');
    if (kind === 'arc') check(await p25.evaluate(() => { const B = G.colossi[0], n = d25Spine(B)[0], h = B.head; return Math.hypot(n.x - h.gx, n.y - h.gy) < 30 && Math.abs(n.h - d25Hit(h.h)) * V25.KZ < n.r * 1.35; }), 'arcing, the head\'s hitbox is inside the drawn head on screen');
    if (kind === 'mound') check(await p25.evaluate(() => d25Frame(G.colossi[0], {})) === false, 'd25Frame says no while it is under the ground');
  }
  check(!asked.length && await p2d.evaluate(() => !Object.keys(PAINT.img).some(k => /^d25-/.test(k))), 'with the switch off the 2.5D worm sheets are never asked for');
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
  const rs = page => page.evaluate(() => { const B = G.colossi[0]; let n = 0; const r = mulberry32(5); Math.random = () => { n++; return r(); }; for (let i = 0; i < 60; i++) { const t = Math.random; if (V25.on) d25Tick(B, 1 / 60); if (Math.random !== t) return -1; } return n; });
  check(await rs(p25) === 0, 'the 2.5D tick never draws from the game\'s random stream');
  check(await pos(p25) === await pos(p2d), 'the worm\'s parts (hitboxes) sit in the same places with the switch on and off');
} catch (e) {
  failures.push('crashed: ' + (e && e.message || e)); console.log('  FAIL crashed: ' + (e && e.stack || e));
}
await browser.close(); server.close();
for (const e of new Set(errors)) { console.log('  FAIL ' + e); failures.push(e); }
console.log(failures.length ? `\n${failures.length} problem(s).` : '\nAll good.');
process.exit(failures.length ? 1 : 0);
