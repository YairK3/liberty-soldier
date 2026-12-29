// node tools/perf/bench.mjs [renderer=both|gl|2d] [scenes=a,b] [secs=8] [w=1440] [h=900] [dsf=1] [quality=Ultra] [channel=chrome] [headed=1]
//                           [uncapped=1] [root=dir] [out=file.json] [shots=dir] [force=1] [why=1] [view=top|25d] [pack=1]
// pack=1: sheets as BC7 also on a software renderer (?texpack); after each scene waits until all are packed and prints the texture memory then.
// view=25d tilts the camera; compare it on the ash scenes (scenes=ash,ashswarm,ashblasts,ashtitan), the planet with 2.5D art.
// Frame-rate benchmark of busy fights, for comparing the WebGL renderer (default) with the Canvas 2D one (?canvas2d).
// Each scene keeps a fixed number of enemies alive round an invulnerable, firing soldier and runs the real simulation and draw
// for `secs` seconds on requestAnimationFrame, with auto quality off so both renderers draw the same picture.
// On a machine with a graphics chip run it in real Chrome with a window: channel=chrome headed=1. uncapped=1 (default) lifts the
// display's frame-rate cap so numbers above 60 show the headroom (uncapped=0 keeps the cap, like real play). why=1 also prints what ended each WebGL batch. force=1 uses WebGL even when it is only software (no graphics chip). `root=` points at another checkout (a baseline worktree).
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2), opt = (k, d) => { const a = args.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const W = +opt('w', 1440), H = +opt('h', 900), DSF = +opt('dsf', 1), SECS = +opt('secs', 8), QUALITY = opt('quality', 'Ultra');
const root = resolve(opt('root', fileURLToPath(new URL('../../', import.meta.url))));
const whyOn2 = +opt('why', 0) > 1;
const renderers = opt('renderer', 'both') === 'both' ? ['2d', 'gl'] : [opt('renderer')];
const SCENES = {
  firefight: { level: 1, hour: 13, n: 40, types: ['skitter', 'skitter', 'hunter', 'spitter', 'skitter', 'brute', 'hunter', 'spewer'] },
  swarm:     { level: 1, hour: 16, n: 96, types: ['skitter', 'skitter', 'hunter', 'skitter', 'spitter', 'skitter', 'hunter', 'charger'] },
  night:     { level: 2, hour: 23.5, n: 40, types: ['skitter', 'hunter', 'spitter', 'brute', 'skitter', 'charger', 'spewer'] },
  blizzard:  { level: 3, hour: 9, weather: 'blizzard', n: 40, types: ['skitter', 'hunter', 'spitter', 'skitter', 'brute'] },
  blasts:    { level: 1, hour: 18.6, n: 48, blast: 0.22, types: ['skitter', 'skitter', 'hunter', 'spitter', 'brute'] },
  ash:       { level: 5, hour: 13, n: 40, types: ['skitter', 'skitter', 'hunter', 'spitter', 'skitter', 'brute', 'hunter', 'spewer'] },
  ashswarm:  { level: 5, hour: 16, n: 96, types: ['skitter', 'skitter', 'hunter', 'skitter', 'spitter', 'skitter', 'hunter', 'charger'] },
  ashblasts: { level: 5, hour: 18.6, n: 48, blast: 0.22, types: ['skitter', 'skitter', 'hunter', 'spitter', 'brute'] },
  ashtitan:  { level: 5, hour: 12, n: 24, types: ['titan', 'skitter', 'hunter', 'charger', 'skitter', 'spitter', 'brute', 'skitter'] },
  tithe:     { level: 6, faction: 'tithe', hour: 13, n: 36, types: ['bailiff', 'bailiff', 'shear', 'bailiff', 'lien', 'assessor', 'levy'] },
};
const only = opt('scenes', null) ? opt('scenes').split(',') : Object.keys(SCENES).filter(k => !k.startsWith('ash'));

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.webp': 'image/webp', '.json': 'application/json', '.wav': 'audio/wav', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  try { const url = new URL(req.url, 'http://localhost'), file = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
    if (!file.startsWith(root + sep)) throw Error();
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': 'max-age=3600' }).end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = 'http://127.0.0.1:' + server.address().port + '/';
const flags = opt('uncapped', '1') === '1' ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [];
const browser = await chromium.launch({ headless: opt('headed', '0') !== '1', ...(opt('channel') ? { channel: opt('channel') } : {}), args: flags });
const results = [];
for (const rend of renderers) {
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
  await context.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
  await context.addInitScript(() => {
    localStorage.setItem('liberty.guide.seen', '1');
    let n = 47; Math.random = () => { let v = n = (Math.imul(n, 1664525) + 1013904223) | 0; return (v >>> 0) / 4294967296; };
    const raf = requestAnimationFrame.bind(window); window.__raf = raf; // the game's own loop is parked; the benchmark drives the frames
    window.requestAnimationFrame = fn => fn.name === 'frame' || fn.name === 'capped' || (typeof nextFrame !== 'undefined' && fn === nextFrame) ? 0 : raf(fn);
  });
  const page = await context.newPage();
  page.on('pageerror', e => console.error('[page error]', e.message));
  await page.goto(base + '?view=' + opt('view', 'top') + (rend === '2d' ? '&canvas2d' : opt('force', '0') === '1' ? '&webgl' : '') + (opt('pack') ? '&texpack' : ''));
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 180000 });
  const info = await page.evaluate(() => { let r = ''; try { const c = document.createElement('canvas').getContext('webgl2'), e = c.getExtension('WEBGL_debug_renderer_info'); r = e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : c.getParameter(c.RENDERER); } catch (e) { }
    return { gpu: r, glx: typeof GLX !== 'undefined' && !!GLX.on, dpr: devicePixelRatio, ua: navigator.userAgent.replace(/^.*(Chrome\/[\d.]+).*$/, '$1') }; });
  if (rend === renderers[0]) console.log('GPU: ' + info.gpu + ' | ' + info.ua + ' | ' + W + 'x' + H + ' @' + info.dpr + 'x | ' + QUALITY + ' | ' + SECS + ' s per scene');
  if (rend === 'gl' && !info.glx) console.log('note: this checkout has no WebGL renderer; "gl" is its normal renderer');
  for (const name of only) {
    const sc = SCENES[name]; if (!sc) continue;
    const r = await page.evaluate(async ({ sc, secs, quality, whyOn }) => {
      Math.random = mulberry32(47);
      SAVE.graphics = graphicsPreset(quality); applyGraphics();
      AQ.auto = false; AQ.level = 0;
      SAVE.difficulty = 1; SAVE.mods = []; G.wantTut = false; SAVE.tutDone = true; SAVE.diffSet = true; document.getElementById('diffPick')?.remove();
      window.__faction = sc.faction || 'bugs'; window.__colossus = 'off';
      GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset();
      startMission(sc.level); G.started = true; buildActive();
      G.state = 'play'; G.intro = null; G.tut = null; input.active = true;
      const p = G.player, w = G.world;
      p.dropT = 0; p.climbT = 0; p.reinforce = 0; p.hp = 1e9;
      w.hour = sc.hour; w.tod = todAt(sc.hour); w.weather = sc.weather || null; G.hz = null;
      envStart(); WX.dens = w.weather ? 1 : 0; G.clock = 0;
      await paintLoadAll(paintBiomeOf(w), null, 180000);
      GT.w = null; G.aliens.length = 0; G.patrols = []; G.maxAliens = 400; G.cam.x = p.x; G.cam.y = p.y;
      let k = 0;
      const keep = () => { p.hp = 1e9; p.dead = false; G.clock = 0; G.stop = 0;
        for (const wp of p.weapons) if (wp) { wp.ammo = wp.def.mag; wp.mags = 9; }
        let guard = 0; while (G.aliens.length < sc.n && guard++ < 12) { const an = k * 2.399, r = 230 + (k * 53) % 260; const a = spawnAlien(sc.types[k++ % sc.types.length], p.x + Math.cos(an) * r, p.y + Math.sin(an) * r, true, true); if (a) { a.emerge = 0; a.dropIn = 0; a.warp = 0; pushOut(a, a.r, 2); } } };
      const aimAt = t => { const a = t * 0.7, dx = Math.cos(a) * 240, dy = Math.sin(a) * 150; mouse.sx = VW / 2 + dx; mouse.sy = VH / 2 + dy; p.ang = Math.atan2(dy, dx); };
      for (let i = 0; i < 40; i++) keep();
      buildAlienGrid();
      const frame = (dt) => { keep(); aimAt(G.t); mouse.down = true;
        let acc = Math.min(dt, 0.05), n = 0; while (acc > 1e-6 && n++ < 3) { simulationStep(); acc -= STEP; if (G.state !== 'play') G.state = 'play'; }
        if (sc.blast && (G.bt = (G.bt || 0) + dt) > sc.blast) { G.bt = 0; const a = Math.random() * 6.28, r = 170 + Math.random() * 200; explode(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 80, 0, true); p.ragT = 0; }
        AQ.deadline = performance.now() + 1e7; updateHUD(dt); draw(dt); };
      const raf = () => new Promise(r => window.__raf(r));
      // warm up: textures, sprite caches and ground tiles settle
      let t0 = await raf(); for (let i = 0; i < 90; i++) { const t = await raf(); frame(Math.min(0.05, (t - t0) / 1000)); t0 = t; }
      const iv = [], js = [], why = {}; let draws = 0, ups = 0, stencil = 0, passes = 0; if (typeof GLX !== 'undefined') GLX.debug = whyOn; const end = performance.now() + secs * 1000;
      while (performance.now() < end) { const t = await raf(); const a = performance.now(); frame(Math.min(0.05, (t - t0) / 1000)); js.push(performance.now() - a); iv.push(t - t0); t0 = t;
        if (typeof GLX !== 'undefined' && GLX.on) { draws += GLX.stats.draws; ups += GLX.stats.uploads; stencil += GLX.stats.stencil; passes += GLX.stats.passes || 0; if (GLX.stats.why) for (const k in GLX.stats.why) { const kk = whyOn > 1 ? k : k.replace(/^upload .*/, 'upload'); why[kk] = (why[kk] || 0) + GLX.stats.why[k]; } } }
      mouse.down = false;
      iv.sort((a, b) => a - b); js.sort((a, b) => a - b);
      const mean = a => a.reduce((s, v) => s + v, 0) / a.length, pc = (a, q) => a[Math.min(a.length - 1, Math.floor(a.length * q))];
      return { frames: iv.length, fps: 1000 / mean(iv), low1: 1000 / pc(iv, 0.99), p95ms: pc(iv, 0.95), jsMs: mean(js), jsP95: pc(js, 0.95), over33: iv.filter(v => v > 33.4).length,
        draws: draws / iv.length, uploads: ups / iv.length, stencil: stencil / iv.length, passes: passes / iv.length, why: whyOn ? Object.entries(why).map(([k, v]) => [k, +(v / iv.length).toFixed(1)]).sort((a, b) => b[1] - a[1]).slice(0, whyOn > 1 ? 60 : 14) : null, bugs: G.aliens.length, px: cv.width + 'x' + cv.height, texMB: typeof GLX !== 'undefined' && GLX.on ? Math.round(GLX.texBytes / 1048576) : null };
    }, { sc, secs: SECS, quality: QUALITY, whyOn: +opt('why', 0) });
    results.push({ renderer: rend, scene: name, ...r });
    console.log(rend.padEnd(3) + name.padEnd(10) + ' ' + r.fps.toFixed(1).padStart(6) + ' fps  1% low ' + r.low1.toFixed(1).padStart(6) + '  script ' + r.jsMs.toFixed(1).padStart(5) + ' ms  frames>33ms ' + String(r.over33).padStart(3) + '  ' + r.px + '  bugs ' + r.bugs + (r.texMB != null ? '  draws ' + r.draws.toFixed(0) + '  passes ' + r.passes.toFixed(0) + '  uploads ' + r.uploads.toFixed(2) + '  tex ' + r.texMB + ' MB' : ''));
    if (r.why) console.log('     stencil fills ' + r.stencil.toFixed(1) + ' | batch ends per frame: ' + r.why.map(e => e[0] + ' ' + e[1]).join(whyOn2 ? '\n       ' : ', '));
    if (rend === 'gl') { const m = await page.evaluate(async pack => { const t0 = performance.now(); while (pack && GLX.packWait() && performance.now() - t0 < 240000) await new Promise(r => setTimeout(r, 100)); const m = art25Mem(); return { ...m, packs: GLX.packs, left: Math.round(GLX.packWait() / 1048576), s: (performance.now() - t0) / 1000 }; }, !!opt('pack'));
      console.log('     textures: sheets and buffers ' + m.glx + ' MB, ground materials ' + m.ground + ' MB' + (opt('pack') ? ' with ' + m.packs + ' sheets packed (' + m.left + ' MB not yet, ' + m.s.toFixed(0) + ' s more)' : '')); }
    if (opt('shots')) { await mkdir(resolve(opt('shots')), { recursive: true }); await page.screenshot({ path: join(resolve(opt('shots')), rend + '-' + name + '.png') }); }
  }
  await context.close();
}
if (renderers.length === 2) { console.log('\nscene      2D fps   GL fps   speed-up   2D 1% low   GL 1% low');
  for (const name of only) { const a = results.find(r => r.renderer === '2d' && r.scene === name), b = results.find(r => r.renderer === 'gl' && r.scene === name); if (a && b) console.log(name.padEnd(10) + a.fps.toFixed(1).padStart(7) + b.fps.toFixed(1).padStart(9) + ('x' + (b.fps / a.fps).toFixed(2)).padStart(10) + a.low1.toFixed(1).padStart(12) + b.low1.toFixed(1).padStart(12)); } }
if (opt('out')) await writeFile(resolve(opt('out')), JSON.stringify({ w: W, h: H, dsf: DSF, quality: QUALITY, results }, null, 1));
await browser.close(); server.close(); process.exit(0);
