// node tools/perf/fill.mjs [scenes=ashblasts,barrage,napalm,nuke] [secs=8] [w=1440] [h=900] [dsf=2] [root=dir] [top=30] [who=1] [cpu=1] [out=file.json]
// who=1 also lists which function drew the big quads (over 2% of the target). cpu=1 leaves the meter off and prints script time instead
// (GL calls still swallowed): draw(), the particles, and the functions with the most self time.
// How many pixels each frame fills, by target and texture: the cost of soft, stacked effects on a real card, which software WebGL
// can't show. The game runs at full size but the GL draw calls are swallowed; their triangles are clipped to the target and
// their areas added up. The clock is stepped (60 Hz) and seeded, so two checkouts (root=) see the same fight.
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const args = process.argv.slice(2), opt = (k, d) => { const a = args.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const root = resolve(opt('root', fileURLToPath(new URL('../../', import.meta.url)))), TOP = +opt('top', 30), out = {};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => { try { const f = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html')); if (!f.startsWith(root + sep)) throw 0; const d = await readFile(f); res.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream' }).end(d); } catch { res.writeHead(404).end(); } });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width: +opt('w', 1440), height: +opt('h', 900) }, deviceScaleFactor: +opt('dsf', 2) });
await context.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
await context.addInitScript(() => {
  localStorage.setItem('liberty.guide.seen', '1'); let n = 47; Math.random = () => { const v = n = (Math.imul(n, 1664525) + 1013904223) | 0; return (v >>> 0) / 4294967296; };
  const raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = fn => fn.name === 'frame' || fn.name === 'capped' || (typeof nextFrame !== 'undefined' && fn === nextFrame) ? 0 : raf(fn);
  // the meter
  const M = window.__fill = { on: false, by: {}, frames: 0 }, P = WebGL2RenderingContext.prototype, W = (n, f) => { const o = P[n]; P[n] = function (...a) { return f.call(this, o, a); }; }, name = new WeakMap(), fbo = new WeakMap();
  let act = 0, prog = null, vp = [0, 0, 1, 1], cur = null, tex2d = null, vf = null, ib = null, nv = 0, box = null; const units = [];
  W('activeTexture', function (o, a) { act = a[0] - this.TEXTURE0; o.apply(this, a); });
  W('bindTexture', function (o, a) { units[act] = tex2d = a[1]; o.apply(this, a); });
  W('texImage2D', function (o, a) { const s = a[a.length - 1]; if (tex2d && s && s.tagName) name.set(tex2d, s); o.apply(this, a); });
  W('texStorage2D', function (o, a) { if (tex2d) name.set(tex2d, 'surface ' + a[3] + 'x' + a[4]); o.apply(this, a); });
  W('bindFramebuffer', function (o, a) { cur = a[1]; o.apply(this, a); });
  W('framebufferRenderbuffer', function (o, a) { if (cur) fbo.set(cur, 1); o.apply(this, a); });
  W('viewport', function (o, a) { vp = a; o.apply(this, a); });
  W('useProgram', function (o, a) { prog = a[0]; o.apply(this, a); });
  W('shaderSource', function (o, a) { const m = /void main\(\)/.test(a[1]) && a[1]; a[0].__s = m; o.apply(this, a); });
  W('attachShader', function (o, a) { if (a[1].__s && !/gl_Position/.test(a[1].__s)) a[0].__f = a[1].__s; o.apply(this, a); });
  W('bufferData', function (o, a) { if (a[1] instanceof Float32Array) { vf = a[1]; nv = a[4] / 8; } else if (a[1] instanceof Uint16Array) ib = a[1]; o.apply(this, a); });
  const clip = (P, ax, lim, lo) => { const Q = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], ia = lo ? a[ax] >= lim : a[ax] <= lim, ib = lo ? b[ax] >= lim : b[ax] <= lim; if (ia) Q.push(a); if (ia !== ib) { const t = (lim - a[ax]) / (b[ax] - a[ax]); Q.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return Q; };
  const area = (P, w, h) => { if (P.some(p => p[0] < 0 || p[0] > w || p[1] < 0 || p[1] > h)) { P = clip(P, 0, 0, true); if (P.length) P = clip(P, 0, w, false); if (P.length) P = clip(P, 1, 0, true); if (P.length) P = clip(P, 1, h, false); } let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; };
  const label = t => { const s = name.get(t); if (!s) return '?'; if (typeof s === 'string') return s; if (typeof FX25 !== 'undefined') { for (const k in FX25.B || {}) if (FX25.B[k] === s) return 'fx:' + k; if (typeof SKY25 !== 'undefined' && SKY25.at === s) return 'sky atlas'; } if (s.src) return s.src.replace(/^.*assets\//, '').replace(/\?.*/, '').replace(/^painted\//, ''); return 'canvas'; };
  const put = (k, px, q) => { const e = M.by[k] || (M.by[k] = { px: 0, n: 0 }); e.px += px; e.n += q || 0; };
  const tgt = () => (cur && fbo.get(cur) ? 'main ' : 'tex ') + vp[2] + 'x' + vp[3];
  W('drawElements', function (o, a) { if (!M.on) return; const u = new Uint32Array(vf.buffer), T = tgt(); const memo = {};
    for (let i = 0; i < a[1]; i += 3) { const p = [ib[i], ib[i + 1], ib[i + 2]].map(v => [vf[v * 8], vf[v * 8 + 1]]), inf = u[ib[i] * 8 + 5], md = inf & 255, un = inf >> 8 & 15, add = inf >> 12 & 1, dep = inf >>> 16 && md === 1, q = area(p, vp[2], vp[3]);
      const k = md + '|' + un + '|' + add, L = memo[k] || (memo[k] = md === 1 || md === 4 || md === 5 ? label(units[un]) + (add ? ' +' : '') : 'mode ' + md); if (q || 1) put(T + '  ' + L, q, 0.5); } });
  W('drawArrays', function (o, a) { if (!M.on) return; const f = (prog && prog.__f) || '', nm = /u_par\b/.test(f) ? 'batch shader' : 'pass ' + (f.match(/uniform [^;]*;/g) || []).slice(0, 2).join(' ').slice(0, 60) + ' #' + f.length; put(tgt() + '  ' + nm, vp[2] * vp[3], 1); });
});
const page = await context.newPage(); page.on('pageerror', e => console.error('[page error]', e.message));
page.setDefaultTimeout(300000);
await page.goto('http://127.0.0.1:' + server.address().port + '/?view=25d&webgl'); await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 240000 });
for (const scene of opt('scenes', 'ashblasts').split(',')) {
  const cdp = opt('cpu') && await context.newCDPSession(page); if (cdp) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
  const r = await page.evaluate(async ({ scene, secs, who, cpu }) => {
    Math.random = mulberry32(47); SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0;
    SAVE.difficulty = 1; SAVE.mods = []; G.wantTut = false; SAVE.tutDone = true; SAVE.diffSet = true; document.getElementById('diffPick')?.remove(); window.__faction = 'bugs'; window.__colossus = 'off';
    GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset(); startMission(5); G.started = true; buildActive(); G.state = 'play'; G.intro = null; G.tut = null; input.active = true;
    const p = G.player, w = G.world; p.dropT = p.climbT = p.reinforce = 0; w.hour = 18.6; w.tod = todAt(18.6); w.weather = null; G.hz = null; envStart(); WX.dens = 0;
    await paintLoadAll(paintBiomeOf(w), null, 180000); GT.w = null; G.aliens.length = 0; G.patrols = []; G.maxAliens = 400; G.cam.x = p.x; G.cam.y = p.y;
    const T = ['skitter', 'skitter', 'hunter', 'spitter', 'brute'], M = __fill; M.who = {}; if (who && !window.__who) { window.__who = 1; const C = Object.getPrototypeOf(ctx); for (const f of ['fillRect', 'fill', 'drawImage']) { const o = C[f]; C[f] = function (...a) { if (M.on) { let w, h; if (f === 'fillRect') { w = a[2]; h = a[3]; } else if (f === 'drawImage') { w = a.length > 5 ? a[7] : a.length > 3 ? a[3] : a[0].width; h = a.length > 5 ? a[8] : a.length > 3 ? a[4] : a[0].height; } const m = this.getTransform(), S = this.canvas, W = S.width * S.height, q = w == null ? 0 : Math.abs((m.a * m.d - m.b * m.c) * w * h); if (q > W * 0.02 || w == null) { const st = new Error().stack.split('\n').slice(2, 5).map(l => l.trim().replace(/^at (\S+).*\/([^/]+?)\?[^:]*:(\d+).*$/, '$1 $2:$3')).join(' < '), k = S.width + 'x' + S.height + ' ' + f + ' ' + st, e = M.who[k] || (M.who[k] = [0, 0]); e[0] += Math.min(q, W); e[1]++; } } return o.apply(this, a); }; } } let k = 0, bt = 0; M.on = false; M.by = {}; M.frames = 0; Math.random = mulberry32(47);
    const keep = () => { p.hp = 1e9; p.dead = false; G.clock = 0; G.stop = 0; p.ragT = 0; for (const q of p.weapons) if (q) { q.ammo = q.def.mag; q.mags = 9; } for (let g = 0; G.aliens.length < 48 && g < 12; g++) { const an = k * 2.399, r = 230 + (k * 53) % 260, a = spawnAlien(T[k++ % 5], p.x + Math.cos(an) * r, p.y + Math.sin(an) * r, true, true); if (a) { a.emerge = 0; pushOut(a, a.r, 2); } } };
    for (let i = 0; i < 40; i++) keep(); buildAlienGrid();
    const at = (r0, r1, r, kind) => { const a = Math.random() * 6.28, d = r0 + Math.random() * (r1 - r0); fx2Kind(kind); explode(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, r, 0, true); };
    const live = []; let peak = 0, js = 0, up = 0, heavy = 0, warm = 150; const per = []; const uo = fx25Update, dro = fx25Draw; let ut = 0, dt = 0; window.fx25Update = d => { const a = performance.now(); uo(d); ut += performance.now() - a; }; window.fx25Draw = () => { const a = performance.now(); dro(); dt += performance.now() - a; };
    const sum = () => { let s = 0; for (const q in M.by) if (!q.startsWith('tex') || 1) s += M.by[q].px; return s; };
    const N = secs * 60; for (let f = -warm; f < N; f++) { keep(); const an = G.t * 0.7; mouse.sx = VW / 2 + Math.cos(an) * 240; mouse.sy = VH / 2 + Math.sin(an) * 150; p.ang = Math.atan2(Math.sin(an) * 150, Math.cos(an) * 240); mouse.down = true; simulationStep(); G.state = 'play';
      bt += 1 / 60; if (scene === 'ashblasts' && bt > 0.22) { bt = 0; at(170, 370, 80, 'a'); }
      if (scene === 'barrage' && f % 180 === 0) for (let i = 0; i < 12; i++) at(120, 520, 105, 'b');
      if (scene === 'creep' && f % 6 === 0) at(100, 500, 95, 'b');
      if (scene === 'napalm' && f % 20 === 0) at(120, 420, 90, 'c');
      if (scene === 'nuke' && (f + warm) % 300 === 150) at(200, 260, 420, 'b');
      const drawn = cpu || f < 0 || f % 6 === 0; if (!drawn) continue; M.on = f >= 0 && !cpu; if (f === 0) ut = dt = 0; const b = sum(); AQ.deadline = performance.now() + 1e7; const t0 = performance.now(); draw(1 / 60); if (f >= 0) { js += performance.now() - t0; M.frames++; per.push(sum() - b); live.push(FX25.n); if (FX25.lowres) heavy++; } if (f % 60 === 0) await new Promise(r => setTimeout(r)); }
    M.on = false; window.fx25Update = uo; window.fx25Draw = dro; mouse.down = false; per.sort((a, b) => a - b); const F = M.frames;
    return { px: cv.width + 'x' + cv.height, frames: F, mean: sum() / F / 1e6, p95: per[per.length * 0.95 | 0] / 1e6, max: per[per.length - 1] / 1e6, half: heavy / F, particles: live.reduce((a, b) => a + b, 0) / F, maxParticles: Math.max(...live), who: Object.entries(M.who).map(([k, v]) => [k, v[0] / F / 1e6, v[1] / F]).sort((a, b) => b[1] - a[1]).slice(0, 45), jsMs: js / F, upMs: ut / N, drMs: dt / F, by: Object.entries(M.by).map(([k, v]) => [k, v.px / F / 1e6, v.n / F]).sort((a, b) => b[1] - a[1]) };
  }, { scene, secs: +opt('secs', 8), who: !!opt('who'), cpu: !!opt('cpu') });
  out[scene] = r; console.log(`${scene}: ${r.px}, ${r.frames} frames | filled ${r.mean.toFixed(1)} Mpx a frame, p95 ${r.p95.toFixed(1)}, max ${r.max.toFixed(1)} | particles ${r.particles.toFixed(0)} (max ${r.maxParticles}) | half-size ${(r.half * 100).toFixed(0)}% | fx25Update ${r.upMs.toFixed(2)} ms, fx25Draw ${r.drMs.toFixed(2)} ms`);
  if (cdp) { const { profile: Q } = await cdp.send('Profiler.stop'), T = {}, by = {}; for (const n of Q.nodes) T[n.id] = n; let all = 0; Q.samples.forEach((id, i) => { const c = T[id].callFrame, k = (c.functionName || '(anon)') + ' ' + c.url.replace(/^.*\//, '').replace(/\?.*/, '') + ':' + (c.lineNumber + 1), d = Math.max(0, Q.timeDeltas[i]); by[k] = (by[k] || 0) + d; all += d; });
    console.log(`  draw() ${r.jsMs.toFixed(2)} ms script a frame`); for (const [k, v] of Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, TOP)) console.log('  ' + (v / 1000 / (r.frames + 150)).toFixed(3).padStart(8) + ' ms  ' + k); continue; }
  for (const [k, px, n] of r.who) console.log('  who ' + px.toFixed(2).padStart(7) + ' Mpx  ' + n.toFixed(1).padStart(6) + ' x  ' + k);
  for (const [k, px, n] of r.by.slice(0, TOP)) console.log('  ' + px.toFixed(2).padStart(7) + ' Mpx  ' + n.toFixed(0).padStart(5) + ' quads  ' + k);
}
if (opt('out')) await writeFile(resolve(opt('out')), JSON.stringify(out)); await browser.close(); server.close(); process.exit(0);
