// node tests/pacing.mjs [shots-dir] [fast] : the main loop's step count, auto quality's decisions, and the speed readout (?perf, ?perf=run).
// "fast" runs only the part without a browser, "loop" stops before the speed readout.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const src = await readFile(new URL('../js/11-main.js', import.meta.url), 'utf8');
const cut = (a, b) => { const i = src.indexOf(a), j = src.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return src.slice(i, j); };

// ---- steps per frame
const { stepsDue, STEP } = new Function(cut('const STEP = 1 / 60;', 'let stepDebt') + cut('function stepsDue', '/* Displays faster') + 'return { stepsDue, STEP };')();
function play(hz, secs, { start = 0, jitter = 0, spike = 0 } = {}) { // frame times rounded to 0.1 ms, as Chrome gives them
  let debt = start, last = 0, steps = 0, real = 0; const per = [];
  for (let i = 1; i <= secs * hz; i++) {
    const t = Math.round((i / hz * 1000 + (jitter ? Math.sin(i * 12.9) * jitter : 0) + (i > 100 ? spike : 0)) * 10) / 10, raw = (t - last) / 1000, dt = Math.min(0.05, raw); last = t; real += dt;
    debt += dt; const n = stepsDue(debt, dt); debt -= n * STEP; steps += n; per.push(n);
    assert.ok(debt > -0.0031 && debt < STEP + 0.0031, 'the leftover stays bounded');
  }
  return { per, steps, real, off: per.filter(n => n !== 1).length };
}
for (const start of [0, STEP / 2, STEP - 1e-5]) for (const jitter of [0, 0.3]) assert.ok(play(60, 60, { start, jitter }).off <= 1, '60 Hz: one step a frame, from any leftover');
assert.ok(play(59.94, 60).off <= 5, '59.94 Hz: a lone double step now and then, never a run of 0, 2, 0, 2');
for (const hz of [30, 48, 59.94, 60, 75, 90, 120, 144]) { const r = play(hz, 60, { jitter: 0.2 }); assert.ok(Math.abs(r.steps * STEP - r.real) < 0.025, hz + ' Hz: the game runs at exact speed'); }
{ const r = play(60, 5, { spike: 80 }); assert.deepEqual([r.per[100], r.per.slice(101, 160).every(n => n === 1)], [3, true], 'a 97 ms frame is followed by three steps at once, then one a frame again'); }
console.log('ok   steps per frame');

// ---- frame cap: which display frames are shown
const gfx = await readFile(new URL('../js/10c-graphics.js', import.meta.url), 'utf8'), capSrc = gfx.slice(gfx.indexOf('let nextFrame'), gfx.indexOf('function applyGraphics'));
function capped(cap, hz, secs = 60) {
  const seen = [], next = new Function('RENDERER', 'V25', '$', 'frame', 'requestAnimationFrame', capSrc + 'configureFrames("' + cap + '", false); return nextFrame;')(1, {}, () => null, t => seen.push(t), () => {});
  for (let i = 1; i <= secs * hz; i++) next(Math.round((i / hz * 1000 + Math.sin(i * 12.9) * 0.3) * 10) / 10);
  const gaps = seen.slice(1).map((t, i) => t - seen[i]).slice(5); return { n: seen.length / secs, max: Math.max(...gaps), min: Math.min(...gaps) };
}
for (const hz of [59.94, 60, 60.1, 120, 120.2]) { const r = capped(60, hz); assert.ok(r.max < 18.5 && r.min > 15 && Math.abs(r.n - Math.min(60.1, hz)) < 0.3, 'cap 60 on ' + hz + ' Hz never drops a frame ' + JSON.stringify(r)); }
for (const hz of [60, 60.1, 120]) { const r = capped(30, hz); assert.ok(r.max < 35 && r.min > 32, 'cap 30 on ' + hz + ' Hz ' + JSON.stringify(r)); }
{ const r = capped(60, 144); assert.ok(Math.abs(r.n - 60) < 1 && r.max < 22, 'cap 60 on 144 Hz ' + JSON.stringify(r)); }
console.log('ok   frame cap');

// ---- auto quality
const quality = () => new Function('let QUALITY = 1, resizes = 0, stepDebt = 0; const G = { state: "play" }, FX = {}, document = { hidden: false, addEventListener() {} }, addEventListener = () => {}, resize = () => { resizes++; }, fxResize = resize, syncGlass = () => {};' +
  cut('const AQ = {', 'function syncGlass') + 'AQ.auto = true; return { AQ, step: autoQuality, get q() { return QUALITY; }, get resizes() { return resizes; } };')();
{ const a = quality(); for (let i = 0; i < 3600; i++) a.step(i % 240 === 100 ? 0.09 : 1 / 60, 8); assert.equal(a.AQ.level, 0, 'a spike every 4 s changes nothing'); }
{ const a = quality(); for (let s = 0; s < 40; s++) { for (let i = 0; i < 12; i++) a.step(0.07, 12); for (let i = 0; i < 120; i++) a.step(1 / 60, 8); } assert.equal(a.q, 1, 'bursts of slow frames never cost resolution'); }
{ const a = quality(); let t = 0; while (a.q === 1 && t < 30) { a.step(0.045, 12); t += 0.045; } assert.ok(t < 9, 'a steady 22 fps does (after ' + t.toFixed(1) + ' s)'); }
{ // a machine that is only fast enough one level down: it may try the better picture, less and less often
  const a = quality(); let ups = 0, was = 0; for (let t = 0, dt; t < 300; t += dt) { dt = a.AQ.level < 2 ? 0.036 : 1 / 60; a.step(dt, 8); if (a.AQ.level < was) ups++; was = a.AQ.level; }
  assert.ok(ups >= 1 && ups <= 6, 'it stops swinging back and forth (' + ups + ' tries in 5 min)');
}
console.log('ok   auto quality');
if (process.argv.includes('fast')) process.exit(0);

// ---- in the browser
const { game } = await import('./harness.mjs');
const shots = process.argv[2], real = JSON.stringify({ level: 2, best: 2, wins: 1, tutDone: true, difficulty: 1 });
const t = await game({ viewport: { width: 1440, height: 900 }, seed: null, init: `if (!localStorage.getItem('hive_drop_v1')) { localStorage.setItem('hive_drop_v1', '${real}'); localStorage.setItem('liberty.guide.seen', '1'); }` });
const shot = async (p, name) => { if (shots) await p.screenshot({ path: `${shots}/pacing-${name}.png` }); };
try {
  assert.deepEqual(await t.page.evaluate(() => [typeof PERFM, !!document.getElementById('perfBox')]), ['undefined', false], 'nothing of it is there without ?perf');
  // drawing between two steps gives every position back
  assert.deepEqual(await t.page.evaluate(() => {
    startMission(2); G.state = 'play'; G.intro = null; const p = G.player, all = () => JSON.stringify([p, ...G.aliens].map(o => [o.x, o.y, o.z]));
    SMOOTH.on = true; p.x += 3; const a = spawnAlien('hunter', p.x + 200, p.y, true, true); a.emerge = 0; smoothMark(); p.x += 4; a.x -= 8; stepDebt = STEP / 2;
    const before = all(); smoothPut(); const mid = [p.x - G.player.x, a.x]; const drawn = [p.x, a.x]; smoothBack(); const same = all() === before; SMOOTH.on = false; SMOOTH.n = 0; G.state = 'menu';
    return [Math.round((p.x - drawn[0]) * 100) / 100, Math.round((drawn[1] - a.x) * 100) / 100, same];
  }), [2, 4, true], 'positions between steps');
  // the real loop, fed with frame times of different displays: how far the soldier and the camera move from one picture to the next
  const motion = await t.page.evaluate(() => {
    const raf = window.requestAnimationFrame, draw0 = draw, out = {}; window.requestAnimationFrame = () => 0;
    const drive = (times, stop) => {
      startMission(1); hideScreen(); G.state = 'play'; G.intro = null; G.tut = null; input.active = true; G.stop = 0; const p = G.player; p.dropT = p.climbT = 0; p.hp = 1e9; G.patrols = []; G.world.grid = G.world.grid.map(() => []); TERR.whirls = []; terrSpeed = () => 1; clearKeys(); input.active = true;
      const seen = []; let now = lastT = performance.now(), n = 0; SMOOTH.score = 0; SMOOTH.on = false; stepDebt = 0;
      draw = () => { seen.push([p.x, G.t]); };
      for (const ms of times) { G.aliens.length = 0; keys.KeyD = true; p.stam = 1; p.inj = null; if (stop && ++n === 200) G.stop = 0.06; now += ms; frame(now); }
      clearKeys(); return seen;
    };
    const dx = s => s.slice(1).map((v, i) => v[0] - s[i][0]), even = (hz, jit = 0.2) => { const v = dx(drive(Array.from({ length: hz * 4 }, (_, i) => Math.round((1000 / hz + (Math.sin(i * 12.9) - Math.sin((i - 1) * 12.9)) * jit) * 10) / 10))).slice(-hz * 2); const m = v.reduce((a, b) => a + b) / v.length; return { per: +(m * hz).toFixed(1), off: +(Math.max(...v.map(d => Math.abs(d - m))) / m).toFixed(2) }; };
    for (const hz of [30, 60, 120, 144]) out[hz] = even(hz);
    { const s = drive([...Array(120).fill(16.7), 90, ...Array(60).fill(16.7)]), v = dx(s).slice(110); const m = v[0]; out.spike = [+(v[9] / m).toFixed(2), Math.max(...v.slice(10).map(d => +(Math.abs(d - m) / m).toFixed(2)))]; }
    { const a = drive(Array(300).fill(1000 / 60), false), b = drive(Array(300).fill(1000 / 60), true); out.stop = +(a.at(-1)[1] - a[0][1] - (b.at(-1)[1] - b[0][1])).toFixed(3); }
    draw = draw0; window.requestAnimationFrame = raf; G.state = 'menu'; raf(nextFrame); return out;
  });
  console.log(JSON.stringify(motion));
  for (const hz of [30, 60, 120, 144]) { assert.ok(motion[hz].off < 0.12, hz + ' Hz: even motion'); assert.ok(Math.abs(motion[hz].per / motion[60].per - 1) < 0.01, hz + ' Hz: the same walking speed'); }
  assert.ok(motion.spike[0] <= 3.05 && motion.spike[1] < 0.05, 'after a 90 ms frame: three steps, then even again'); assert.ok(motion.stop > 0.03 && motion.stop < 0.09, 'hitstop slows the game');
  // auto quality lowering the resolution keeps the baked ground and the picture is never blank
  const low = await t.page.evaluate(() => {
    startMission(2); hideScreen(); G.state = 'play'; G.intro = null; G.stop = 0; G.player.dropT = 0; SAVE.graphics = graphicsPreset('Auto'); applyGraphics(); for (let i = 0; i < 30; i++) draw(0.016);
    const tiles = () => [...GT.map.values()].map(t => t.k + ':' + !!t.stale).join(), was = tiles().split(',').slice(0, 6).join(), had = new Map(GT.map), k = GT.k, w = cv.width; let bakes = 0; const job = bakeTileJob; bakeTileJob = (...a) => { bakes += had.has(a[1] * 100003 + a[2]) ? 1 : 0; return job(...a); };
    const time = fn => { const a = performance.now(); fn(); return Math.round((performance.now() - a) * 10) / 10; }, plain = time(() => draw(0.016));
    AQ.level = 5; AQ.hot = 9; AQ.grace = 0; AQ.n = 0; for (let i = 0; i < 24 && AQ.level === 5; i++) autoQuality(0.06, 12);
    const ms = time(() => draw(0.016)); for (let i = 0; i < 40; i++) draw(0.016); const px = cv.width; bakeTileJob = job; const r = { level: AQ.level, smaller: px < w, k: GT.k === k, bakes, plain, ms }; applyGraphics(); G.state = 'menu'; return r;
  });
  console.log(JSON.stringify(low)); assert.deepEqual([low.level, low.smaller, low.k, low.bakes], [6, true, true, 0], 'a lower resolution bakes no ground again');
  console.log('ok   the real loop: even motion, spikes, hitstop, resolution');
  if (process.argv.includes('loop')) process.exit(0);
  await t.page.close();
  const p = await t.open('?perf&view=top&webgl');
  await p.evaluate(() => { document.getElementById('diffPick')?.remove(); G.wantTut = false; deploy(); });
  await p.waitForFunction(() => PERFM.ring.length > 4 && PERFM.log.length, null, { timeout: 120000 }); await p.waitForTimeout(1500);
  await shot(p, 'overlay');
  const o = await p.evaluate(() => ({ box: $('perfBox').innerText, log: perfLogText(), f: PERFM.log.at(-1) }));
  console.log(o.box + '\n' + o.log.split('\n').slice(0, 5).join('\n'));
  assert.match(o.box, /fps\s+1% low/); assert.match(o.log, /ms: sim \d+, draw \d+/); assert.ok(o.f.draws > 0 && o.f.script >= o.f.draw, 'the split adds up');
  await p.evaluate(() => pauseGame()); await p.waitForFunction(() => !$('perfBox').lastChild.hidden, null, { timeout: 60000 }); await shot(p, 'pause');
  await p.evaluate(() => { G.state = 'menu'; }); await p.close();

  const keep = await t.context.newPage(); await keep.goto(t.url + 'logo.svg'); const store = () => keep.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())); const was = await store();
  const r = await t.open('?perf=run&perfstage=1&view=25d&scenes=ashblasts&secs=1&webgl');
  await r.waitForFunction(() => $('perfPage')?.classList.contains('slim') && PERFM.rec, null, { timeout: 240000 }); await shot(r, 'run');
  await r.evaluate(() => { let h = true; Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); document.dispatchEvent(new Event('visibilitychange')); setTimeout(() => { h = false; document.dispatchEvent(new Event('visibilitychange')); }, 1500); });
  await r.waitForFunction(() => location.search.includes('perfstage=2') && document.getElementById('perfCopy'), null, { timeout: 420000 });
  await shot(r, 'results');
  await t.context.grantPermissions(['clipboard-read', 'clipboard-write']); await r.click('#perfCopy');
  const text = await r.evaluate(() => navigator.clipboard.readText()); console.log(text);
  assert.match(text, /2\.5D\s+ash, nonstop explosions/); assert.match(text, /top\s+ash, nonstop explosions/); assert.equal(await r.textContent('#perfCopy'), 'COPIED');
  assert.equal(await store(), was, 'the test leaves the save and every setting alone');
  assert.match(text, /Note: The tab was hidden once/, 'it says that the tab was hidden'); assert.equal(text.match(/^2\.5D +ash.*\|/gm).length, 1, 'and plays that fight again');
  assert.deepEqual(await r.evaluate(() => [perfNotes({ hid: 0, w: 1440, h: 789, hz: 60 }).length, perfNotes({ hid: 0, w: 800, h: 600, hz: 30 }).length]), [0, 2]);
  await r.close();
  console.log('ok   speed readout and speed test');
} finally { await t.close(); }
