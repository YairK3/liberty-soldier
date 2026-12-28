/* ===================== speed readout and speed test: loaded only with ?perf in the address (index.html) =====================
   ?perf       a small readout in the bottom right corner while you play, and a log of every frame over 33 ms (PERFM.log, Copy log on the pause screen)
   ?perf=run   plays a fixed set of busy fights by itself, 2.5D first, then top-down after a reload, and ends on a page with a Copy button.
               Options: view=25d|top (only that view), scenes=a,b, secs=8. It never writes the save or any setting (PERF_RUN in 01-core).
   Numbers come from wrapping the game's own functions from here, so the game has no measuring code and pays nothing without ?perf.
   A frame's time is display to display; what is left after our script and uploads ("other") is the browser, the graphics card or waiting for the display. */
const PERFM = {
  cur: null, last: 0, ring: [], log: [], rec: null, gls: new Set(), inFrame: false, gc: null, t0: performance.now(), shown: 0,
  fresh: () => ({ dt: 0, script: 0, sim: 0, steps: 0, draw: 0, up: 0, upOut: 0, upMB: 0, ups: 0, tile: 0, blasts: 0, spawns: 0, gc: 0, draws: 0, passes: 0 })
};
PERFM.cur = PERFM.fresh();
function perfLow(list, q = 0.99) { // the frame time only 1 in 100 is longer than; list = frame times in ms
  if (!list.length) return 0; const a = [...list].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(a.length * q))];
}
function perfTex() { return GLX.on ? art25Mem().total : 0; }
function perfWhy(f) { // one long frame in words
  const n = v => Math.round(v), other = Math.max(0, f.dt - f.script - f.upOut), ev = [];
  if (f.blasts) ev.push(f.blasts + (f.blasts > 1 ? ' blasts' : ' blast'));
  if (f.spawns) ev.push(f.spawns + (f.spawns > 1 ? ' spawns' : ' spawn'));
  if (f.gc) ev.push('memory clean-up');
  return n(f.dt) + ' ms: sim ' + n(f.sim) + ', draw ' + n(Math.max(0, f.draw - f.tile - f.up)) + ', uploads ' + n(f.up + f.upOut) + ' (' + f.ups + ', ' + f.upMB.toFixed(1) + ' MB), ground ' + n(f.tile) +
    ', script rest ' + n(Math.max(0, f.script - f.sim - f.draw)) + ', other ' + n(other) + (ev.length ? ' | ' + ev.join(', ') : '');
}
{
  const M = PERFM, now = () => performance.now();
  const timed = (fn, add) => function (...a) { const t = now(); try { return fn.apply(this, a); } finally { add(now() - t, a); } };
  let depth = 0; // a ground step can call another one: count the outer one only
  const ground = fn => function (...a) { depth++; const t = now(), u = M.cur.up; try { return fn.apply(this, a); } finally { if (!--depth) M.cur.tile += now() - t - (M.cur.up - u); } }; // its uploads count as uploads
  simulationStep = timed(simulationStep, ms => { M.cur.sim += ms; M.cur.steps++; });
  draw = timed(draw, ms => { M.cur.draw += ms; });
  bakeTileJob = ground(bakeTileJob); bakeTileStep = ground(bakeTileStep); t25Marks = ground(t25Marks); t25Tick = ground(t25Tick);
  explode = timed(explode, () => { M.cur.blasts++; });
  spawnAlien = timed(spawnAlien, () => { M.cur.spawns++; });
  const watchGL = gl => { // every picture or data block handed to the graphics card
    if (!gl || M.gls.has(gl)) return; M.gls.add(gl);
    const put = bytes => (ms, a) => { const mb = bytes(a) / 1048576; if (M.inFrame) M.cur.up += ms; else M.cur.upOut += ms; if (mb) { M.cur.upMB += mb; if (mb > 0.02) M.cur.ups++; } };
    const per = f => f === gl.RED ? 1 : f === gl.RG ? 2 : f === gl.RGB ? 3 : 4, wide = t => t === gl.FLOAT ? 4 : t === gl.HALF_FLOAT ? 2 : 1;
    const pic = s => s ? (s.naturalWidth || s.width || 0) * (s.naturalHeight || s.height || 0) : 0;
    const wrap = (k, bytes) => { if (gl[k]) gl[k] = timed(gl[k], put(bytes)); };
    wrap('texImage2D', a => a.length < 9 ? pic(a[5]) * 4 : a[8] ? a[3] * a[4] * per(a[6]) * wide(a[7]) : 0);
    wrap('texSubImage2D', a => a.length < 9 ? pic(a[6]) * 4 : a[4] * a[5] * per(a[6]) * wide(a[7]));
    wrap('texSubImage3D', a => a[5] * a[6] * a[7] * 4);
    wrap('compressedTexImage2D', a => a[6] && a[6].byteLength || 0);
    wrap('compressedTexSubImage2D', a => a[7] && a[7].byteLength || 0);
    wrap('generateMipmap', () => 0);
  };
  document.addEventListener('visibilitychange', () => { M.live = false; if (document.hidden) PERFR.hidden = true; }); // no frames come while hidden: the gap isn't a long frame
  const game = frame;
  frame = function frame(t) {
    const f = M.cur, live = G.state === 'play' && !paintingWorld; f.dt = t - M.last; M.last = t;
    if (M.gc && !M.gc.deref()) f.gc = 1;
    if (!M.gc || f.gc) M.gc = new WeakRef({}); // gone at the browser's next full memory clean-up
    if (live && M.live && !document.hidden && f.dt > 0) perfFrame(t, f);
    M.live = live && !document.hidden; M.cur = M.fresh();
    watchGL(GLX.gl); if (typeof T25R !== 'undefined') watchGL(T25R.gl);
    if (PERF_RUN) perfDrive(t);
    M.inFrame = true; const s = now();
    try { game(t); } finally { M.inFrame = false; }
    M.cur.script = now() - s;
    if (GLX.on) { M.cur.draws = GLX.stats.draws; M.cur.passes = GLX.stats.passes; }
    if (t - M.shown > 500) { M.shown = t; perfShow(t); }
  };
  activeCap = undefined; configureFrames(SAVE.graphics.cap, SAVE.graphics.fps === 'On'); // take up the wrapped frame()
}
function perfFrame(t, f) {
  const M = PERFM; M.ring.push([t, f.dt]); while (M.ring.length && t - M.ring[0][0] > 10000) M.ring.shift();
  f.at = t;
  if (M.rec) M.rec.push(f);
  else if (f.dt > 33.4) { M.log.push(f); if (M.log.length > 400) M.log.shift(); }
  M.f = f;
}
/* ---------- the readout ---------- */
document.head.insertAdjacentHTML('beforeend', `<style>
#perfBox { position: fixed; right: 10px; bottom: 10px; z-index: 9998; pointer-events: none; padding: 6px 10px; background: rgba(9,11,15,.72); border: 1px solid var(--border-hairline); border-right: 2px solid var(--accent-amber);
  color: var(--text-muted); font: 500 11px/1.5 var(--font-mono); font-variant-numeric: tabular-nums; text-align: right; white-space: pre; }
#perfBox b { color: var(--text-primary); font-weight: 700; } #perfBox b.bad { color: #fca5a5; }
#perfBox button { pointer-events: auto; margin-top: 4px; height: 24px; padding: 0 10px; border: 1px solid var(--accent-amber); background: none; color: var(--accent-amber); font: 700 11px var(--font-mono); cursor: pointer; }
#perfPage { position: fixed; inset: 0; z-index: 9999; overflow: auto; display: grid; place-items: start center; padding: 28px 20px; background: var(--bg-obsidian); color: var(--text-primary); font: 500 15px/1.4 var(--font-head); }
#perfPage .pf { width: min(1120px, 100%); }
#perfPage h1 { margin: 0; font: 700 30px/1 var(--font-head); letter-spacing: .08em; text-transform: uppercase; } #perfPage h2 { margin: 22px 0 8px; font: 700 15px/1 var(--font-head); letter-spacing: .14em; text-transform: uppercase; color: var(--accent-amber); }
#perfPage p { margin: 8px 0; color: var(--text-muted); } #perfPage p.note { padding: 8px 12px; border-left: 2px solid var(--accent-amber); background: rgba(255,176,0,.07); color: var(--text-primary); }
#perfPage .t-panel { overflow-x: auto; }
#perfPage table { width: 100%; border-collapse: collapse; font: 500 13px/1 var(--font-mono); font-variant-numeric: tabular-nums; }
#perfPage th { padding: 6px 8px; color: var(--text-muted); font: 700 12px/1 var(--font-head); letter-spacing: .1em; text-transform: uppercase; text-align: right; white-space: nowrap; }
#perfPage td { padding: 7px 8px; border-top: 1px solid var(--border-hairline); text-align: right; white-space: nowrap; } #perfPage :is(td, th):is(:nth-child(1), :nth-child(2)) { text-align: left; }
#perfPage td.ok { color: var(--accent-owned-hi); } #perfPage td.bad { color: #fca5a5; }
#perfPage pre { margin: 0; font: 500 12px/1.6 var(--font-mono); color: var(--text-muted); white-space: pre-wrap; }
#perfPage .acts { display: flex; gap: 12px; margin: 18px 0; } #perfPage textarea { width: 100%; height: 200px; background: #05080d; color: var(--text-primary); font: 12px var(--font-mono); }
#perfPage.slim { inset: auto 0 16px; padding: 0; background: none; pointer-events: none; overflow: visible; } #perfPage.slim .pf { width: auto; padding: 8px 16px; background: rgba(9,11,15,.8); border: 1px solid var(--border-hairline); text-align: center; }
</style>`);
document.body.insertAdjacentHTML('beforeend', '<div id="perfBox" aria-hidden="true"><div></div><button hidden>COPY LOG</button></div>');
function perfShow(t) {
  const M = PERFM, box = $('perfBox'), f = M.f, ms = M.ring.map(r => r[1]), bad = (v, k) => '<b' + (k ? ' class="bad"' : '') + '>' + v + '</b>';
  box.lastChild.hidden = PERF_RUN || G.state === 'play' || !M.log.length;
  if (!ms.length || !f) { box.firstChild.textContent = 'speed readout: waiting for a mission'; return; }
  const recent = M.ring.filter(r => t - r[0] < 1000).map(r => r[1]), fps = recent.length ? 1000 / (recent.reduce((a, b) => a + b, 0) / recent.length) : 0, low = 1000 / perfLow(ms), worst = Math.max(...ms), h = M.log[M.log.length - 1];
  box.firstChild.innerHTML = bad(Math.round(fps), fps < 50) + ' fps   1% low ' + bad(Math.round(low), low < 30) + '   worst ' + bad(Math.round(worst), worst > 50) + ' ms' +
    '\n' + (GLX.on ? 'textures ' + bad(perfTex()) + ' MB   draws ' + bad(f.draws) + '   uploads ' + bad(f.ups) : '2D canvas, no graphics card') +
    (h && !PERF_RUN ? '\nlong frames ' + bad(M.log.length) + '   last ' + bad(Math.round(h.dt)) + ' ms, ' + Math.max(0, Math.round((t - h.at) / 1000)) + ' s ago' : '');
}
function perfHead() {
  let gpu = 'none'; try { const e = GLX.gl.getExtension('WEBGL_debug_renderer_info'); gpu = GLX.gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : GLX.gl.RENDERER); } catch (e) { /* 2D canvas */ }
  const ua = (navigator.userAgent.match(/(Edg|Firefox|Chrome|Version)\/[\d.]+/) || ['?'])[0];
  return 'Liberty Soldier speed test, build ' + window.__VER + ', ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC\n' + gpu + ' | ' + ua + ' | ' + (navigator.hardwareConcurrency || '?') + ' cores, ' + (navigator.deviceMemory || '?') + ' GB | window ' + VW + 'x' + VH + ' @' + (window.devicePixelRatio || 1) +
    'x, drawn at ' + cv.width + 'x' + cv.height + ' | ' + SAVE.graphics.preset + (GLX.on ? '' : ' | 2D canvas');
}
function perfLogText() {
  const M = PERFM; return perfHead() + ' | ' + (V25.on ? '2.5D' : 'top-down') + '\n' + M.log.length + ' frames over 33 ms' + (M.log.length ? ':\n' + M.log.map(f => '  ' + ((f.at - M.t0) / 1000).toFixed(1) + ' s  ' + perfWhy(f)).join('\n') : '');
}
async function perfCopy(text, btn) {
  const was = btn.textContent; let ok = true;
  try { await navigator.clipboard.writeText(text); }
  catch (e) { // no clipboard access: select it in a text box and copy the old way; the box stays when that fails too
    const a = document.createElement('textarea'); a.readOnly = true; a.value = text; btn.closest('.pf, #perfBox').append(a); a.select(); ok = document.execCommand('copy'); if (ok) a.remove();
  }
  btn.textContent = ok ? 'COPIED' : 'SELECT ALL AND COPY'; setTimeout(() => { btn.textContent = was; }, 2500);
}
$('perfBox').lastChild.onclick = e => perfCopy(perfLogText(), e.target);

/* ---------- the speed test ----------
   The fights are the ones of tools/perf/bench.mjs, but played by the game's own loop at the display's own rate. */
const PERF_SCENES = {
  hive:     { name: 'jungle fight', level: 1, hour: 13, n: 40, types: ['skitter', 'skitter', 'hunter', 'spitter', 'skitter', 'brute', 'hunter', 'spewer'] },
  hiveboom: { name: 'jungle, nonstop explosions', level: 1, hour: 18.6, n: 48, blast: 0.22, types: ['skitter', 'skitter', 'hunter', 'spitter', 'brute'] },
  blizzard: { name: 'blizzard', level: 3, hour: 9, weather: 'blizzard', n: 40, types: ['skitter', 'hunter', 'spitter', 'skitter', 'brute'] },
  tithe:    { name: 'Tithe machines', level: 6, faction: 'tithe', hour: 13, n: 36, types: ['bailiff', 'bailiff', 'shear', 'bailiff', 'lien', 'assessor', 'levy'] },
  ash:      { name: 'ash fight', level: 5, hour: 13, n: 40, types: ['skitter', 'skitter', 'hunter', 'spitter', 'skitter', 'brute', 'hunter', 'spewer'] },
  ashwalk:  { name: 'ash fight on the move', level: 5, hour: 13, n: 40, walk: true, types: ['skitter', 'skitter', 'hunter', 'spitter', 'skitter', 'brute', 'hunter', 'spewer'] },
  ashswarm: { name: 'ash, 96 bugs', level: 5, hour: 16, n: 96, types: ['skitter', 'skitter', 'hunter', 'skitter', 'spitter', 'skitter', 'hunter', 'charger'] },
  ashblasts:{ name: 'ash, nonstop explosions', level: 5, hour: 18.6, n: 48, blast: 0.22, types: ['skitter', 'skitter', 'hunter', 'spitter', 'brute'] },
  ashtitan: { name: 'ash, Bile Titan', level: 5, hour: 12, n: 24, types: ['titan', 'skitter', 'hunter', 'charger', 'skitter', 'spitter', 'brute', 'skitter'] }
};
const PERF_LIST = V25.on ? ['ash', 'ashwalk', 'ashswarm', 'ashblasts', 'ashtitan', 'hiveboom', 'blizzard', 'tithe'] : ['ash', 'ashswarm', 'ashblasts', 'hive', 'hiveboom', 'blizzard', 'tithe'];
const PERFR = { sc: null, k: 0, t: 0, last: 0, boom: 0, hidden: false, stop: false };
function perfKeep() { // the fight never ends: health, ammunition and the number of enemies are topped up
  const R = PERFR, sc = R.sc, p = G.player; p.hp = 1e9; p.dead = false; p.ragT = 0; G.clock = 0; G.lives = 9;
  for (const wp of p.weapons) if (wp) { wp.ammo = wp.def.mag; wp.mags = 9; }
  for (let i = 0; G.aliens.length < sc.n && i < 12; i++) {
    const an = R.k * 2.399, r = 230 + (R.k * 53) % 260, a = spawnAlien(sc.types[R.k++ % sc.types.length], p.x + Math.cos(an) * r, p.y + Math.sin(an) * r, true, true);
    if (a) { a.emerge = 0; a.dropIn = 0; a.warp = 0; pushOut(a, a.r, 2); }
  }
}
function perfDrive(now) { // before every frame of the test
  const R = PERFR, sc = R.sc; if (!sc) return;
  if (G.state !== 'play') G.state = 'play';
  const p = G.player, dt = Math.min(0.05, Math.max(0, (now - R.last) / 1000)); R.last = now; R.t += dt; perfKeep();
  const a = R.t * 0.7, dx = Math.cos(a) * 240, dy = Math.sin(a) * 150; mouse.sx = VW / 2 + dx; mouse.sy = VH / 2 + dy; mouse.down = true; p.ang = Math.atan2(dy, dx);
  const w = sc.walk ? Math.floor(R.t / 1.5) % 8 : -1; // round the compass, so new ground comes into view
  keys.KeyD = w >= 0 && (w < 2 || w === 7); keys.KeyS = w > 0 && w < 4; keys.KeyA = w > 2 && w < 6; keys.KeyW = w > 4;
  if (sc.blast && (R.boom += dt) > sc.blast) { R.boom = 0; const b = Math.random() * TAU, r = 170 + Math.random() * 200; explode(p.x + Math.cos(b) * r, p.y + Math.sin(b) * r, 80, 0, true); }
}
function perfStats(F) {
  const n = F.length || 1, sum = k => F.reduce((s, f) => s + f[k], 0), dts = F.map(f => f.dt), all = sum('dt') || 1;
  return { frames: F.length, fps: 1000 * F.length / all, low: 1000 / (perfLow(dts) || 1e9), worst: Math.max(0, ...dts), long: dts.filter(v => v > 33.4).length, sim: sum('sim') / n, draw: (sum('draw') - sum('tile') - sum('up')) / n, up: (sum('up') + sum('upOut')) / n,
    tile: sum('tile') / n, script: sum('script') / n, mbs: sum('upMB') / all * 1000, draws: sum('draws') / n, passes: sum('passes') / n };
}
async function perfScene(name, secs) {
  const R = PERFR, sc = PERF_SCENES[name], wait = ms => new Promise(r => setTimeout(r, ms));
  while (document.hidden && !R.stop) await wait(200);
  R.sc = null; G.state = 'menu'; PERFM.rec = null; PERFM.ring.length = 0;
  Math.random = mulberry32(47); // the same fight every time
  window.__faction = sc.faction || 'bugs'; window.__colossus = 'off'; SAVE.difficulty = 1; G.wantTut = false;
  hideScreen(); $('hud').classList.remove('hidden'); HUD.reset(); startMission(sc.level); G.started = true; buildActive();
  const p = G.player, w = G.world; G.intro = null; G.tut = null; input.active = true; p.dropT = 0; p.climbT = 0; p.reinforce = 0;
  w.hour = sc.hour; w.tod = todAt(sc.hour); w.weather = sc.weather || null; G.hz = null; envStart(); WX.dens = w.weather ? 1 : 0;
  await paintLoadAll(paintBiomeOf(w), null, 180000);
  while (dropWaiting(w, 0.1)) await wait(100);
  GT.w = null; G.aliens.length = 0; G.patrols = []; G.maxAliens = 400; G.cam.x = p.x; G.cam.y = p.y;
  Object.assign(R, { sc, k: 0, t: 0, boom: 0, last: performance.now(), hidden: document.hidden });
  for (let i = 0; i < 40; i++) perfKeep();
  buildAlienGrid(); G.state = 'play'; aqReset(true);
  const run = async (s, least) => { const F = PERFM.rec = [], end = performance.now() + s * 1000; while ((performance.now() < end || F.length < least) && !R.stop) await wait(50); PERFM.rec = null; return F; };
  const warm = await run(Math.min(2, secs), 4), F = await run(secs, 2);
  const hidden = R.hidden, out = { view: V25.on ? '2.5D' : 'top', name: sc.name, ...perfStats(F), start: Math.max(0, ...warm.map(f => f.dt)), tex: perfTex(), bugs: G.aliens.length,
    why: F.filter(f => f.dt > 33.4).sort((a, b) => b.dt - a.dt).slice(0, 6).sort((a, b) => a.at - b.at).map(f => '+' + ((f.at - F[0].at) / 1000).toFixed(1) + ' s  ' + perfWhy(f)) };
  R.sc = null; clearKeys(); G.state = 'menu';
  return R.stop ? null : hidden ? 'hidden' : out;
}
/* what makes a result hard to compare, in plain words */
function perfNotes(d) {
  const N = [];
  if (d.hid) N.push('The tab was hidden ' + (d.hid > 1 ? d.hid + ' times' : 'once') + ' during the test. Those fights were played again.');
  if (d.w < 1200 || d.h < 650) N.push('The window was small (' + d.w + 'x' + d.h + '). Make it bigger and run the test again.');
  if (d.hz && d.hz < 50) N.push('The browser only showed ' + d.hz + ' frames a second even with nothing to do. Turn battery saver off and run the test again.');
  return N;
}
async function perfRate() { // frames a second the browser gives an empty page: 30 in battery saver, 120 on a ProMotion display
  const raf = () => new Promise(r => requestAnimationFrame(r)), was = nextFrame, L = []; nextFrame = () => {}; await raf();
  for (let i = 0, t = await raf(); i < 40; i++) { const n = await raf(); L.push(n - t); t = n; }
  nextFrame = was; requestAnimationFrame(nextFrame); return Math.round(1000 / L.sort((a, b) => a - b)[20]);
}
function perfReport(d) {
  const c = (v, n, k = 0) => (typeof v === 'number' ? v.toFixed(k) : String(v)).padStart(n);
  return d.head + ' | display ' + d.hz + ' Hz' + perfNotes(d).map(s => '\nNote: ' + s).join('') + '\n\nview  scene                        fps 1%low worst  >33ms start |   sim  draw upload ground script | draws passes MB/s textures\n' +
    d.rows.map(r => r.view.padEnd(5) + ' ' + r.name.padEnd(27) + c(r.fps, 5) + c(r.low, 6) + c(r.worst, 6) + c(r.long, 7) + c(r.start, 6) + ' |' + c(r.sim, 6, 1) + c(r.draw, 6, 1) + c(r.up, 7, 1) + c(r.tile, 7, 1) + c(r.script, 7, 1) + ' |' + c(r.draws, 6) + c(r.passes, 7) + c(r.mbs, 5, 1) + c(r.tex, 6) + ' MB').join('\n') +
    '\n(ms per frame; worst and start in ms, start = longest frame of the first 2 s)' + perfLong(d);
}
function perfLong(d) {
  const L = d.rows.filter(r => r.why.length);
  return L.length ? '\n\nLongest frames over 33 ms\n' + L.map(r => r.view + ', ' + r.name + ' (' + r.long + ')\n' + r.why.map(s => '  ' + s).join('\n')).join('\n') : '\n\nNo frame took longer than 33 ms.';
}
function perfPage(html, slim) { $('perfPage')?.remove(); document.body.insertAdjacentHTML('beforeend', '<div id="perfPage"' + (slim ? ' class="slim"' : '') + '><div class="pf">' + html + '</div></div>'); return $('perfPage'); }
function perfResults(d) {
  const td = (v, k = 0, cls = '') => '<td class="' + cls + '">' + (typeof v === 'number' ? v.toFixed(k) : v) + '</td>', mark = (v, good, poor) => v >= good ? 'ok' : v < poor ? 'bad' : '';
  const pg = perfPage('<h1>Speed test</h1><p>' + (d.rows.length ? 'Done. Press Copy and paste the result into the chat.' : 'The test was stopped before the first result.') + '</p>' + perfNotes(d).map(s => '<p class="note">' + s + '</p>').join('') + '<div class="acts">' +
    (d.rows.length ? '<button class="t-btn amber big" id="perfCopy">COPY RESULTS</button>' : '') + '<button class="t-btn slate big" id="perfAgain">RUN AGAIN</button><button class="t-btn slate big" id="perfBack">BACK TO THE GAME</button></div>' +
    (d.rows.length ? '<div class="t-panel t-brk"><table><tr><th>View</th><th>Scene</th><th>FPS</th><th>1% low</th><th>Worst ms</th><th>Over 33 ms</th><th>Script ms</th><th>Draws</th><th>Textures MB</th></tr>' +
      d.rows.map(r => '<tr>' + td(r.view) + td(r.name) + td(r.fps, 0, mark(r.fps, 55, 40)) + td(r.low, 0, mark(r.low, 50, 28)) + td(r.worst, 0, r.worst > 50 ? 'bad' : '') + td(r.long, 0, r.long ? 'bad' : 'ok') + td(r.script, 1) + td(r.draws) + td(r.tex) + '</tr>').join('') + '</table></div>' +
      '<h2>Details</h2><div class="t-panel"><pre></pre></div>' : ''));
  if (d.rows.length) { pg.querySelector('pre').textContent = d.head + ' | display ' + d.hz + ' Hz' + perfLong(d); $('perfCopy').onclick = e => perfCopy(perfReport(d), e.target); $('perfCopy').focus(); }
  $('perfAgain').onclick = () => { const q = new URLSearchParams(location.search); if (q.has('perfstage')) { q.set('perfstage', '1'); q.set('view', '25d'); } location.search = q; };
  $('perfBack').onclick = () => { location.href = location.pathname; };
}
async function perfRun() {
  const q = new URLSearchParams(location.search), KEY = 'liberty.perfrun', stage = q.get('perfstage'), secs = clamp(+q.get('secs') || 8, 0.2, 60), names = (q.get('scenes') || '').split(',').filter(n => PERF_SCENES[n]);
  let d = { head: '', rows: [], hid: 0, w: 1e9, h: 1e9, hz: 0 }; if (stage === '2') try { d = JSON.parse(sessionStorage.getItem(KEY)) || d; } catch (e) { /* only this view then */ }
  while (paintingWorld) await new Promise(r => setTimeout(r, 100));
  GUIDE.end(); $('diffPick')?.remove(); SAVE.diffSet = SAVE.tutDone = true;
  SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); // the same picture every time, without auto quality
  input.onHide = null; $('perfBox').hidden = true;
  const R = PERFR; let running = true;
  for (const e of ['keydown', 'keyup', 'mousedown', 'mouseup', 'mousemove', 'pointerdown', 'wheel', 'click']) addEventListener(e, ev => { if (!running) return; ev.stopImmediatePropagation(); if (ev.code === 'Escape') R.stop = true; }, true);
  const list = names.length ? names : PERF_LIST;
  hideScreen(); perfPage('<h1>Speed test</h1><p>Starting.</p>'); d.hz = Math.max(d.hz, await perfRate());
  for (let i = 0; i < list.length && !R.stop; i++) {
    perfPage('<b>SPEED TEST ' + (i + 1) + ' / ' + list.length + (stage ? ' · part ' + stage + ' of 2' : '') + '</b> · ' + (V25.on ? '2.5D' : 'top-down') + ', ' + PERF_SCENES[list[i]].name + '<br>Keep this window in front. ' + (stage ? 'Takes about 4 minutes. ' : '') + 'Esc stops.', true);
    const r = await perfScene(list[i], secs);
    d.w = Math.min(d.w, VW); d.h = Math.min(d.h, VH);
    if (r === 'hidden') { d.hid++; i--; } else if (r) d.rows.push(r); // the tab was hidden: play it again
  }
  running = false; if (!d.head) d.head = perfHead();
  if (stage === '1' && !R.stop) { try { sessionStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* the second part shows its own rows */ } q.set('perfstage', '2'); q.set('view', 'top'); location.replace('?' + q); return; }
  sessionStorage.removeItem(KEY); $('hud').classList.add('hidden'); perfResults(d);
}
if (PERF_RUN) perfRun();
