// node tests/pacing.mjs [shots-dir] [fast] : the main loop's step count, auto quality's decisions, and the speed readout (?perf, ?perf=run).
// "fast" runs only the part without a browser.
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
  await t.page.close();
  const p = await t.open('?perf&view=top&webgl');
  await p.evaluate(() => { document.getElementById('diffPick')?.remove(); G.wantTut = false; deploy(); });
  await p.waitForFunction(() => PERFM.ring.length > 4 && PERFM.log.length, null, { timeout: 120000 }); await p.waitForTimeout(1500);
  await shot(p, 'overlay');
  const o = await p.evaluate(() => ({ box: $('perfBox').innerText, log: perfLogText(), f: PERFM.log.at(-1) }));
  console.log(o.box + '\n' + o.log.split('\n').slice(0, 5).join('\n'));
  assert.match(o.box, /fps\s+1% low/); assert.match(o.log, /ms: sim \d+, draw \d+/); assert.ok(o.f.draws > 0 && o.f.script >= o.f.draw, 'the split adds up');
  await p.evaluate(() => { G.state = 'menu'; }); await p.close();

  const keep = await t.context.newPage(); await keep.goto(t.url + 'logo.svg'); const store = () => keep.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())); const was = await store();
  const r = await t.open('?perf=run&perfstage=1&view=25d&scenes=ashblasts&secs=1&webgl');
  await r.waitForFunction(() => $('perfPage')?.classList.contains('slim') && PERFM.rec, null, { timeout: 240000 }); await shot(r, 'run');
  await r.waitForFunction(() => location.search.includes('perfstage=2') && document.getElementById('perfCopy'), null, { timeout: 420000 });
  await shot(r, 'results');
  await t.context.grantPermissions(['clipboard-read', 'clipboard-write']); await r.click('#perfCopy');
  const text = await r.evaluate(() => navigator.clipboard.readText()); console.log(text);
  assert.match(text, /2\.5D\s+ash, nonstop explosions/); assert.match(text, /top\s+ash, nonstop explosions/); assert.equal(await r.textContent('#perfCopy'), 'COPIED');
  assert.equal(await store(), was, 'the test leaves the save and every setting alone');
  await r.close();
  console.log('ok   speed readout and speed test');
} finally { await t.close(); }
