// node tools/perf/frame.mjs [scenes=ashblasts,ashswarm,tithe] [view=25d|top] [n=600] [w=1440] [h=900] [dsf=2] [root=dir] [top=30] [alloc=1] [why=1] [out=dir] [glass=0]
// Script cost of a frame on the WebGL renderer, without a graphics chip: the GL calls that make a software renderer slow are replaced by empty
// functions, so what is left is the game's and GLX's own JavaScript. Runs a fixed number of 1/60 s frames of a seeded fight, so two checkouts do the
// same work. Prints ms per frame (simulation, HUD, draw), draws, stencil fills, uploads and MB, KB allocated per frame, and the functions with the most
// self time and allocation (Chrome's profiler). It says nothing about GPU time. glass=1 lets auto quality's cheap mode on.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, resolve, sep, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), opt = (k, d) => { const a = args.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const root = resolve(opt('root', fileURLToPath(new URL('../../', import.meta.url)))), N = +opt('n', 600), TOP = +opt('top', 30);
const SCENES = {
  ashblasts: { level: 5, hour: 18.6, n: 48, blast: 0.22, types: ['skitter', 'skitter', 'hunter', 'spitter', 'brute'] },
  ashswarm:  { level: 5, hour: 16, n: 96, types: ['skitter', 'skitter', 'hunter', 'skitter', 'spitter', 'skitter', 'hunter', 'charger'] },
  tithe:     { level: 6, faction: 'tithe', hour: 13, n: 36, types: ['bailiff', 'bailiff', 'shear', 'bailiff', 'lien', 'assessor', 'levy'] },
};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  try { const file = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname).replace(/\/$/, '/index.html')); if (!file.startsWith(root + sep)) throw Error();
    res.writeHead(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' }).end(await readFile(file)); } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: +opt('w', 1440), height: +opt('h', 900) }, deviceScaleFactor: +opt('dsf', 2) });
await context.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
await context.addInitScript(() => {
  localStorage.setItem('liberty.guide.seen', '1');
  let n = 47; Math.random = () => { n = (Math.imul(n, 1664525) + 1013904223) | 0; return (n >>> 0) / 4294967296; };
  const raf = requestAnimationFrame.bind(window); window.__raf = raf;
  window.requestAnimationFrame = fn => fn.name === 'frame' || fn.name === 'capped' || (typeof nextFrame !== 'undefined' && fn === nextFrame) ? 0 : raf(fn);
  const P = WebGL2RenderingContext.prototype, up = window.__up = { px: 0, vb: 0 };
  for (const k of Object.getOwnPropertyNames(P)) { const d = Object.getOwnPropertyDescriptor(P, k); if (typeof d.value !== 'function' || /^(get|is|check|create|compile|link|attach|shaderSource|bindAttrib)/.test(k)) continue; P[k] = function () { }; }
  P.texImage2D = function (...a) { const s = a[5]; if (a.length === 6 && s) up.px += (s.naturalWidth || s.width) * (s.naturalHeight || s.height); }; // counted, not sent
  P.bufferData = function (t, d, u, o, n) { if (n) up.vb += n * d.BYTES_PER_ELEMENT; };
});
const page = await context.newPage(); page.on('pageerror', e => console.error('[page error]', e.message));
await page.goto('http://127.0.0.1:' + server.address().port + '/?webgl&view=' + opt('view', '25d'));
await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 180000 });
const cdp = await context.newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('HeapProfiler.enable'); await cdp.send('Performance.enable');
const short = u => u.replace(/^.*\/js\//, '').replace(/\?.*/, '');
const table = (m, unit, per) => [...m].sort((a, b) => b[1] - a[1]).slice(0, TOP).map(([k, v]) => '  ' + (v / per).toFixed(unit === 'ms' ? 3 : 2).padStart(8) + ' ' + unit + '  ' + k).join('\n');
for (const name of opt('scenes', 'ashblasts,ashswarm,tithe').split(',')) {
  const sc = SCENES[name]; if (!sc) continue;
  await page.evaluate(async ({ sc, glass }) => {
    Math.random = mulberry32(47); SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0;
    SAVE.difficulty = 1; SAVE.mods = []; G.wantTut = false; SAVE.tutDone = true; SAVE.diffSet = true; document.getElementById('diffPick')?.remove();
    window.__faction = sc.faction || 'bugs'; window.__colossus = 'off'; GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset();
    startMission(sc.level); G.started = true; buildActive(); G.state = 'play'; G.intro = null; G.tut = null; input.active = true;
    const p = G.player, w = G.world; p.dropT = 0; p.climbT = 0; p.reinforce = 0; p.hp = 1e9; w.hour = sc.hour; w.tod = todAt(sc.hour); w.weather = null; G.hz = null; envStart(); WX.dens = 0; G.clock = 0;
    await paintLoadAll(paintBiomeOf(w), null, 180000);
    GT.w = null; G.aliens.length = 0; G.patrols = []; G.maxAliens = 400; G.cam.x = p.x; G.cam.y = p.y; Math.random = mulberry32(48);
    let k = 0; const keep = () => { p.hp = 1e9; p.dead = false; G.clock = 0; G.stop = 0; for (const q of p.weapons) if (q) { q.ammo = q.def.mag; q.mags = 9; }
      let guard = 0; while (G.aliens.length < sc.n && guard++ < 12) { const an = k * 2.399, r = 230 + (k * 53) % 260, a = spawnAlien(sc.types[k++ % sc.types.length], p.x + Math.cos(an) * r, p.y + Math.sin(an) * r, true, true); if (a) { a.emerge = 0; a.dropIn = 0; a.warp = 0; pushOut(a, a.r, 2); } } };
    for (let i = 0; i < 40; i++) keep(); buildAlienGrid();
    const T = window.__T = { sim: 0, hud: 0, draw: 0, n: 0, max: 0, draws: 0, stencil: 0, uploads: 0, passes: 0, text: 0, why: {} };
    let run = async function (n) { // yields every 20 frames, so the page's own work (image decode, timers) goes on
      for (let i = 0; i < n; i++) {
        const t0 = performance.now(); keep(); const an = G.t * 0.7, dx = Math.cos(an) * 240, dy = Math.sin(an) * 150; mouse.sx = VW / 2 + dx; mouse.sy = VH / 2 + dy; p.ang = Math.atan2(dy, dx); mouse.down = true;
        simulationStep(); if (G.state !== 'play') G.state = 'play';
        if (sc.blast && (G.bt = (G.bt || 0) + 1 / 60) > sc.blast) { G.bt = 0; const a = Math.random() * 6.28, r = 170 + Math.random() * 200; explode(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 80, 0, true); p.ragT = 0; }
        AQ.deadline = performance.now() + 1e7; AQ.glassOff = !!glass; const t1 = performance.now(); updateHUD(1 / 60); const t2 = performance.now(); draw(1 / 60); const t3 = performance.now();
        T.sim += t1 - t0; T.hud += t2 - t1; T.draw += t3 - t2; T.max = Math.max(T.max, t3 - t1); T.n++; const s = GLX.stats; T.draws += s.draws; T.stencil += s.stencil; T.uploads += s.uploads; T.passes += s.passes; T.text += s.text;
        if (s.why) for (const q in s.why) T.why[q.replace(/^upload HTMLCanvasElement \S+/, 'upload canvas')] = (T.why[q.replace(/^upload HTMLCanvasElement \S+/, 'upload canvas')] || 0) + s.why[q];
        if (i % 20 === 19) await new Promise(r => setTimeout(r));
      }
      mouse.down = false; };
    window.__run = run;
    window.__reset = () => { for (const q in T) T[q] = q === 'why' ? {} : 0; __up.px = __up.vb = 0; };
    await run(240); __reset();
  }, { sc, glass: +opt('glass', 0) });
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const m0 = await metrics(); await page.evaluate(n => __run(n), N); const m1 = await metrics();
  const T = await page.evaluate(() => ({ ...__T, up: { ...__up } })), f = v => (v / T.n).toFixed(2);
  console.log(name + ' (' + opt('view', '25d') + ', ' + N + ' frames)  script ms/frame: sim ' + f(T.sim) + '  hud ' + f(T.hud) + '  draw ' + f(T.draw) + '  slowest hud+draw ' + T.max.toFixed(1) + '  | draws ' + f(T.draws) + '  passes ' + f(T.passes) + '  stencil ' + f(T.stencil) + '  uploads ' + f(T.uploads) + ' (' + (T.up.px * 4 / 1048576 / T.n).toFixed(3) + ' MB)  vertex KB ' + f(T.up.vb / 1024) + '  texts ' + f(T.text) + '  | forced layouts ' + ((m1.LayoutCount - m0.LayoutCount) / T.n).toFixed(2) + ' styles ' + ((m1.RecalcStyleCount - m0.RecalcStyleCount) / T.n).toFixed(2) + ' (all: one evaluate paints about every 20 frames)');
  if (+opt('why', 0)) { await page.evaluate(async () => { __reset(); GLX.debug = true; await __run(120); GLX.debug = false; }); const W = await page.evaluate(() => __T.why); console.log('batch ends per frame:\n' + Object.entries(W).sort((a, b) => b[1] - a[1]).slice(0, 45).map(([k, v]) => '  ' + (v / 120).toFixed(2).padStart(7) + '  ' + k).join('\n')); }
  if (TOP) {
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); await page.evaluate(n => __run(n), N); const { profile } = await cdp.send('Profiler.stop');
    const self = new Map(), files = new Map(), dt = new Map(); profile.samples.forEach((id, i) => dt.set(id, (dt.get(id) || 0) + profile.timeDeltas[i] / 1000));
    for (const nd of profile.nodes) { const c = nd.callFrame, v = dt.get(nd.id) || 0, u = short(c.url), nm = (c.functionName || '(anon)') + (u ? ' ' + u + ':' + (c.lineNumber + 1) : ''); if (!v || c.functionName === '(idle)' || c.functionName === '(program)') continue; self.set(nm, (self.get(nm) || 0) + v); files.set(u || c.functionName, (files.get(u || c.functionName) || 0) + v); }
    console.log('self time by file:\n' + [...files].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => '  ' + (v / N).toFixed(3).padStart(8) + ' ms  ' + k).join('\n') + '\nself time:\n' + table(self, 'ms', N));
    if (opt('out')) { await mkdir(resolve(opt('out')), { recursive: true }); await writeFile(join(resolve(opt('out')), name + '.cpuprofile'), JSON.stringify(profile)); }
  }
  if (+opt('alloc', 1)) {
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 8192, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }); await page.evaluate(n => __run(n), N);
    const { profile } = await cdp.send('HeapProfiler.stopSampling'), al = new Map(); let tot = 0;
    (function walk(nd) { const c = nd.callFrame, nm = (c.functionName || '(anon)') + (c.url ? ' ' + short(c.url) + ':' + (c.lineNumber + 1) : ''), v = nd.selfSize / 1024; tot += v; if (v) al.set(nm, (al.get(nm) || 0) + v); nd.children.forEach(walk); })(profile.head);
    console.log('allocated ' + (tot / N).toFixed(0) + ' KB/frame\n' + table(al, 'KB', N));
  }
}
await browser.close(); server.close(); process.exit(0);
