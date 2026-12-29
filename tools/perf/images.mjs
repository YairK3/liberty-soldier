// node tools/perf/images.mjs [view=25d|top] [level=5] [renderer=gl|2d] [runs=2] [w=960] [h=600] [why=1] [root=dir]
// Where painted sheets sit and when they reach the card. Loads the game, drops into a level and plays a fixed fight without a pause between
// frames (so nothing that warms up in the background can help): what was uploaded before the drop, in the first 60 frames, at the first blast,
// and when wrecks, pods and the Heron first show. Prints decoded pictures kept in main memory (ImageBitmaps, canvases) and the size of the
// renderer process. runs=2 repeats it in the same profile: the second run knows what the first one drew. No graphics chip needed.
import { readFileSync, readdirSync } from 'node:fs';
import { game } from '../../tests/harness.mjs';
const opt = (k, d) => { const a = process.argv.slice(2).find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const view = opt('view', '25d'), level = +opt('level', 5), rend = opt('renderer', 'gl'), why = +opt('why', 0);
const fx = await game({ root: opt('root'), freeze: true, seed: 47, viewport: { width: +opt('w', 960), height: +opt('h', 600) }, init: () => {
  localStorage.setItem('liberty.guide.seen', '1');
  const B = window.__bm = new Set(), C = window.__cv = new Set(), cib = window.createImageBitmap.bind(window), ce = document.createElement.bind(document);
  window.createImageBitmap = async (...a) => { const b = await cib(...a); B.add(new WeakRef(b)); return b; };
  document.createElement = (n, ...a) => { const e = ce(n, ...a); if (n === 'canvas') { C.add(new WeakRef(e)); e.__by = (new Error().stack.split('\n').slice(2).map(l => l.trim().split(' ')[1]).filter(l => !/^(fxCanvas|http)/.test(l)).slice(0, 2).join('<')); } return e; };
  const U = window.__up = { L: [], tag: 'load' }, P = WebGL2RenderingContext.prototype; let last = null;
  for (const f of ['texImage2D', 'texSubImage2D', 'texSubImage3D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'generateMipmap']) { const o = P[f];
    P[f] = function (...a) { const t = performance.now(), r = o.apply(this, a), ms = performance.now() - t, s = a[a.length - 1];
      if (f === 'generateMipmap') { if (last) last.ms += ms; return r; }
      const im = s && typeof s === 'object' && !ArrayBuffer.isView(s), w = im ? s.naturalWidth || s.width : /Tex/.test(f) && !/Sub/.test(f) ? a[3] : 0, h = im ? s.naturalHeight || s.height : w ? a[4] : 0;
      if (w * h > 4096) U.L.push(last = { tag: U.tag, ms, mb: w * h * 4 / 1048576, n: im ? s.__pn || (s.src || '').replace(/^.*painted\/|\?.*$/g, '') || s.__by || s.constructor.name : 'data', w, h, kind: im ? s.constructor.name : 'data' }); else last = null;
      return r; }; }
} });
const rss = async () => { // of the biggest renderer process and of the GPU process, MB
  const out = { renderer: 0, gpu: 0 };
  for (const p of readdirSync('/proc').filter(n => /^\d+$/.test(n))) try { const c = readFileSync(`/proc/${p}/cmdline`, 'latin1'), up = +process.pid; let q = p, mine = false; for (let i = 0; i < 6 && +q > 1; i++) { q = readFileSync(`/proc/${q}/stat`, 'latin1').replace(/^.*\) /, '').split(' ')[1]; if (+q === up) { mine = true; break; } }
    if (!mine) continue; const m = +/RssAnon:\s+(\d+)/.exec(readFileSync(`/proc/${p}/status`, 'latin1'))[1] / 1024, k = /--type=renderer/.test(c) ? 'renderer' : /--type=gpu/.test(c) ? 'gpu' : null; if (k) out[k] = Math.max(out[k], Math.round(m)); } catch { }
  return out; };
await fx.page.close();
for (let run = 1; run <= +opt('runs', 2); run++) {
  const page = await fx.open('?dev&view=' + view + (rend === 'gl' ? '&webgl' : '&canvas2d')), cdp = await fx.context.newCDPSession(page);
  const mem = async tag => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(400);
    const m = await page.evaluate(() => { const live = (S, own) => { let mb = 0, n = 0; const L = []; for (const r of S) { const o = r.deref(); if (!o || !o.width || (own && o === cv)) continue; n++; mb += o.width * o.height * 4 / 1048576; L.push(o); } return { mb: Math.round(mb), n, L }; };
      const b = live(__bm), c = live(__cv, true), top = L => L.sort((p, q) => q.width * q.height - p.width * p.height).slice(0, 14).map(o => (o.__pn || o.id || o.__by || '?') + ' ' + o.width + 'x' + o.height);
      return { bitmaps: b.mb, nb: b.n, canvases: c.mb, nc: c.n, tex: GLX.on ? Math.round(GLX.texBytes / 1048576) : 0, sheets: Object.keys(PAINT.img).length, topB: top(b.L), topC: top(c.L) }; });
    const p = await rss(); console.log(`run ${run} ${tag.padEnd(12)} kept: bitmaps ${m.bitmaps} MB (${m.nb}), canvases ${m.canvases} MB (${m.nc}); textures ${m.tex} MB; process ${p.renderer} MB, gpu process ${p.gpu} MB; ${m.sheets} sheets asked for`);
    if (why) console.log('   bitmaps: ' + m.topB.join(', ') + '\n   canvases: ' + m.topC.join(', ')); };
  await mem('briefing');
  const held = await page.evaluate(async level => {
    __up.tag = 'drop'; Math.random = mulberry32(47); SAVE.difficulty = 1; SAVE.tutDone = true; SAVE.diffSet = true; document.getElementById('diffPick')?.remove(); window.__colossus = 'off';
    SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0; GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset();
    startMission(level); G.started = true; buildActive(); G.state = 'play'; input.active = true; G.intro = { t: 0 }; if (typeof ART25 !== 'undefined') ART25.room = 1e6; /* sheets aren't packed here: leave out the limit */ const t0 = performance.now(); let worst = 0, last = t0;
    while (performance.now() - t0 < 170000 && (V25.on ? dropWaiting(G.world, 0.02) : typeof sheetsWaiting === 'function' && sheetsWaiting(G.world, 0.02))) { await new Promise(r => setTimeout(r, 20)); const n = performance.now(); worst = Math.max(worst, n - last); last = n; }
    G.intro = null; return { s: ((performance.now() - t0) / 1000).toFixed(1), worst: Math.round(worst) }; }, level);
  console.log(`run ${run} drop held ${held.s} s, longest gap in it ${held.worst} ms`);
  await page.evaluate(() => { const p = G.player, w = G.world; w.weather = null; G.hz = null; G.patrols = []; G.maxAliens = 400; p.dropT = 0; p.climbT = 0; p.reinforce = 0; G.aliens.length = 0; G.cam.x = p.x; G.cam.y = p.y;
    const T = G.faction === 'tithe' ? ['bailiff', 'shear', 'lien', 'assessor', 'levy'] : ['skitter', 'hunter', 'spitter', 'brute', 'charger', 'spewer', 'flyer', 'burrower'];
    let k = 0; window.__sp = n => { for (let i = 0; i < n; i++) { const an = k * 2.399, r = 200 + (k * 53) % 200, a = spawnAlien(T[k++ % T.length], p.x + Math.cos(an) * r, p.y + Math.sin(an) * r, true, true); if (a) a.emerge = a.dropIn = 0; } };
    window.__go = (tag, n) => { __up.tag = tag; for (let i = 0; i < n; i++) { p.hp = 1e9; p.dead = false; G.stop = 0; G.clock = 0; mouse.sx = VW / 2 + 200; mouse.sy = VH / 2 + 60 * Math.sin(i / 9); mouse.down = true; for (let s = 0; s < 3; s++) simulationStep(); if (G.state !== 'play') G.state = 'play'; AQ.deadline = performance.now() + 1e7; draw(1 / 20); } }; });
  const steps = [['fight', "__sp(16); __go('fight', 12)"], ['fight', "__go('fight', 12)"], ['fight', "__go('fight', 12)"], ['fight', "__go('fight', 12)"], ['fight', "__go('fight', 12)"],
    ['blast', "explode(G.player.x + 160, G.player.y, 80, 0, true); __go('blast', 5)"],
    ['wrecks', "for (const a of G.aliens) if (a.hp > 0) damageAlien(a, 9999, 1, 0); __go('wrecks', 8)"],
    ['pod', "G.pods.push({ x: G.player.x + 120, y: G.player.y + 60, t: 0.5, fall: 1, kind: 'supply' }); __go('pod', 10)"],
    ['melee', "swapWeapon(2); __go('melee', 3); meleeAttack(); startDive && startDive(); __go('melee', 8)"],
    ['heron', "G.extractT = 3; G.world.extract.x = G.player.x + 200; G.world.extract.y = G.player.y; G.phase = 'exfil'; __go('heron', 6)"]];
  for (const [tag, code] of steps) try { await page.evaluate(code); } catch (e) { console.log('  step ' + tag + ' failed: ' + e.message.split('\n')[0]); }
  const L = await page.evaluate(() => __up.L);
  if (view === '25d') console.log(`run ${run} asked for in play, not on the mission's list: ` + (await page.evaluate(() => Object.keys(PAINT.img).filter(n => ART25.names && !ART25.names.has(n) && n !== 'scorch').join(', ')) || 'none'));
  for (const tag of ['load', 'drop', ...new Set(steps.map(s => s[0]))]) { const l = L.filter(u => u.tag === tag), pic = l.filter(u => u.kind === 'HTMLImageElement' || (u.kind === 'ImageBitmap' && u.w * u.h > 65536)), big = [...l].sort((a, b) => b.ms - a.ms);
    console.log(`run ${run} ${tag.padEnd(7)} uploads ${String(l.length).padStart(4)}, ${l.reduce((s, u) => s + u.mb, 0).toFixed(0).padStart(5)} MB, ${l.reduce((s, u) => s + u.ms, 0).toFixed(0).padStart(6)} ms; sheets ${String(pic.length).padStart(3)}, ${pic.reduce((s, u) => s + u.mb, 0).toFixed(0).padStart(5)} MB; longest ${big[0] ? big[0].ms.toFixed(0) + ' ms ' + big[0].n + ' ' + big[0].w + 'x' + big[0].h : '-'}`);
    if (why && tag !== 'load' && tag !== 'drop') console.log('   ' + l.filter(u => u.mb > 0.5).map(u => u.n + ' ' + u.mb.toFixed(0) + 'MB ' + u.ms.toFixed(0) + 'ms ' + u.kind[0]).join(', ')); }
  await mem('after fight');
  await page.close();
}
await fx.close();
