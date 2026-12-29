// node tools/shots/capture.mjs [out-dir] [scene,scene...] [hud=1] [w=1600] [h=900] [dsf=1] [root=dir] [renderer=2d]
// Deterministic in-game stills for graphics work: every scene runs on Ultra with the
// real-time loop stopped, so the same scene gives the same picture before and after a change.
// `root=` points at another checkout (for example a baseline worktree). The pictures come from the WebGL renderer; `renderer=2d`
// takes them with the Canvas 2D one. `view=25d` turns the tilted camera on (docs/25d.md).
// `pack=1` packs the painted sheets to BC7 (js/08y-texpack.js; off by default on a software renderer) and waits for that before the last frame.
// `scenes=file.json` adds or overrides scenes ({ "name": { level, hour, at, pack, ... } }); `list=1` prints the names.
// `passes=1` also prints the render passes, fill and target memory of one more frame (tools/perf/passes.mjs); w=1440 h=900 dsf=2 is a MacBook.
// Scene fields: level, hour, weather (fog|blizzard|ashstorm|duststorm), gust, faction ('tithe'), at (start|nest|uplink|extract),
// blast (an explosion every so many steps of the fight), pack (mixed|heavy|guards|few|tithe), fight (seconds of simulated firefight), lineup ([unit types]), vehicles, zoom,
// x/y (camera offset in world units from the `at` spot).
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { game } from '../../tests/harness.mjs';
import { passesInit, passesFrame } from '../perf/passes.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const plain = args.filter(s => !s.includes('='));
const out = resolve(plain[0] || '/tmp/shots');
const only = plain[1] ? plain[1].split(',') : null;
const W = +opt('w', 1600), H = +opt('h', 900), DSF = +opt('dsf', 1), HUD = opt('hud', '0') === '1';
const root = opt('root', null), PASSES = opt('passes', '0') === '1';

/* level -> biome: 1 hive, 2 ash, 3 frost, then it repeats. `at` picks the camera spot. */
const SCENES = {
  'hive-day':       { level: 1, hour: 13, at: 'start', pack: 'mixed', fight: 0.7 },
  'hive-dusk':      { level: 1, hour: 18.6, at: 'start', pack: 'mixed', fight: 0.7 },
  'hive-nest':      { level: 1, hour: 11, at: 'nest', pack: 'guards' },
  'hive-fog':       { level: 4, hour: 7, weather: 'fog', at: 'start', pack: 'mixed', fight: 0.5 },
  'hive-dust':      { level: 4, hour: 15, weather: 'duststorm', gust: 1, at: 'start', pack: 'mixed', fight: 0.5 },
  'ash-day':        { level: 2, hour: 14, at: 'start', pack: 'heavy', fight: 0.6 },
  'ash-night':      { level: 2, hour: 23.5, at: 'start', pack: 'heavy', fight: 0.6 },
  'ash-storm':      { level: 2, hour: 16, weather: 'ashstorm', gust: 1, at: 'start', pack: 'mixed', fight: 0.5 },
  'ash-nest':       { level: 2, hour: 20, at: 'nest', pack: 'guards' },
  'ash5-day':       { level: 5, hour: 14, at: 'start', pack: 'heavy', fight: 0.6 },   // the 2.5D planet: ash, Swarm
  'ash5-blasts':    { level: 5, hour: 18.6, at: 'start', pack: 'heavy', fight: 0.9, blast: 9 },
  'ash5-nest':      { level: 5, hour: 11, at: 'nest', pack: 'guards' },
  'ash5-units':     { level: 5, hour: 12, at: 'start', lineup: ['titan', 'brute', 'charger', 'skitter'], zoom: 1.25 },
  'frost-day':      { level: 3, hour: 12, at: 'start', pack: 'mixed', fight: 0.6 },
  'frost-blizzard': { level: 3, hour: 9, weather: 'blizzard', at: 'start', pack: 'mixed', fight: 0.5 },
  'frost-night':    { level: 3, hour: 1, at: 'start', pack: 'heavy', fight: 0.6 },
  'frost-nest':     { level: 3, hour: 15, at: 'nest', pack: 'guards' },
  'uplink':         { level: 1, hour: 17.5, at: 'uplink', pack: 'few' },
  'extract':        { level: 3, hour: 16, at: 'extract', pack: 'few' },
  'tithe-day':      { level: 6, faction: 'tithe', hour: 13, at: 'start', pack: 'tithe', fight: 0.6 },
  'tithe-night':    { level: 5, faction: 'tithe', hour: 22.5, at: 'nest', pack: 'tithe', fight: 0.4 },
  'units-swarm':    { level: 1, hour: 12, at: 'start', lineup: ['skitter', 'hunter', 'spitter', 'spewer', 'brute', 'charger', 'flyer'], zoom: 2.1 },
  'units-swarm-night': { level: 2, hour: 23, at: 'start', lineup: ['skitter', 'hunter', 'spitter', 'spewer', 'brute', 'charger'], zoom: 2.1 },
  'units-titan':    { level: 3, hour: 12, at: 'start', lineup: ['titan', 'brute', 'skitter'], zoom: 1.25 },
  'units-tithe':    { level: 6, faction: 'tithe', hour: 12, at: 'start', lineup: ['bailiff', 'shear', 'assessor', 'levy', 'lien'], zoom: 2.1 },
  'units-soldier':  { level: 1, hour: 12, at: 'start', lineup: [], zoom: 3.2 },
  'units-vehicles': { level: 3, hour: 14, at: 'start', vehicles: 1, zoom: 1.5 },
};

if (opt('scenes')) Object.assign(SCENES, JSON.parse(await readFile(resolve(opt('scenes')), 'utf8')));
if (opt('list')) { console.log(Object.keys(SCENES).join('\n')); process.exit(0); }
await mkdir(out, { recursive: true });
const fx = await game({ freeze: true, seed: 47, viewport: { width: W, height: H }, ...(root ? { root: resolve(root) } : {}),
  init: PASSES ? `localStorage.setItem('liberty.guide.seen', '1'); (${passesInit})();` : () => { localStorage.setItem('liberty.guide.seen', '1'); } });
const page = fx.page;
// a second context only if a device scale factor other than 1 is asked for
let shotPage = page;
const QUERY = (opt('renderer', 'gl') === '2d' ? '?canvas2d' : '?webgl') + '&view=' + opt('view', 'top') + (opt('pack') ? '&texpack' : '');
if (DSF === 1) { await page.goto(fx.url + QUERY); await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 }); }
if (DSF !== 1) {
  const ctx2 = await fx.browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DSF });
  await ctx2.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
  await ctx2.addInitScript(() => {
    localStorage.setItem('liberty.guide.seen', '1');
    let n = 47; Math.random = () => { let v = n = (Math.imul(n, 1664525) + 1013904223) | 0; return (v >>> 0) / 4294967296; };
    const raf = requestAnimationFrame.bind(window);
    window.requestAnimationFrame = fn => fn.name === 'frame' || fn.name === 'capped' || (typeof nextFrame !== 'undefined' && fn === nextFrame) ? 0 : raf(fn);
  });
  if (PASSES) await ctx2.addInitScript(passesInit);
  shotPage = await ctx2.newPage();
  shotPage.on('pageerror', e => { fx.errors.push(e.stack || e.message); console.error(e); });
  await shotPage.goto(fx.url + QUERY);
  await shotPage.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
}

for (const [name, sc] of Object.entries(SCENES)) {
  if (only && !only.includes(name)) continue;
  const t0 = Date.now();
  const dbg = await shotPage.evaluate(async ({ sc, hud }) => {
    Math.random = mulberry32(47);
    SAVE.graphics = graphicsPreset('Ultra'); applyGraphics();
    AQ.auto = false; AQ.level = 0;
    SAVE.difficulty = 1; SAVE.mods = []; G.wantTut = false; SAVE.tutDone = true;
    window.__faction = sc.faction || 'bugs'; window.__colossus = 'off';
    if (sc.lineup || sc.vehicles) SAVE.unlocked = START_UNLOCKED.concat(SAVE.loadout = ['walker', 'rover', 'sentry', 'mortar', 'rsentry']);
    SAVE.diffSet = true; document.getElementById('diffPick')?.remove(); // the first-launch difficulty dialog would cover the picture
    GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset();
    startMission(sc.level); G.started = true; buildActive();
    G.state = 'play'; G.intro = null; G.tut = null; input.active = true;
    const p = G.player, w = G.world;
    p.dropT = 0; p.climbT = 0; p.reinforce = 0; p.hp = 1e9;
    w.hour = sc.hour; w.tod = todAt(sc.hour); w.weather = sc.weather || null;
    G.hz = null;
    envStart(); WX.dens = w.weather ? 1 : 0; if (sc.gust) { WX.on = 20; WX.gust = 1; }
    G.clock = 0;
    await paintLoadAll(paintBiomeOf(w), null, 120000);
    GT.w = null;
    // camera spot
    let cx = w.start.x, cy = w.start.y;
    const near = (pts) => pts.slice().sort((a, b) => d2(a.x, a.y, w.start.x, w.start.y) - d2(b.x, b.y, w.start.x, w.start.y))[0];
    if (sc.at === 'nest') { const n = near(w.nests); cx = n.x + 150; cy = n.y + 110; }
    if (sc.at === 'uplink' && w.terminals.length) { const t = near(w.terminals); cx = t.x + 90; cy = t.y + 70; }
    if (sc.at === 'extract') { cx = w.extract.x + 110; cy = w.extract.y + 80; }
    if (sc.spot) { const q = near([].concat(new Function('w', 'return ' + sc.spot)(w))); if (q) { cx = q.x; cy = q.y; } } // any list in the world, e.g. "w.pools"
    if (sc.rain) TERR.rainK = 1;
    p.x = cx + (sc.x || 0); p.y = cy + (sc.y || 0); pushOut(p, p.r, 4);
    G.aliens.length = 0; G.patrols = []; G.maxAliens = 200;
    const A = (type, dx, dy, aggro) => { const a = spawnAlien(type, p.x + dx, p.y + dy, aggro, true); if (a) { a.emerge = 0; a.dropIn = 0; a.warp = 0; pushOut(a, a.r, 2); } return a; };
    const ring = (types, n, r0, r1, a0, a1, aggro) => { for (let i = 0; i < n; i++) { const an = a0 + (a1 - a0) * (i + 0.5) / n + (Math.random() - 0.5) * 0.25, r = r0 + Math.random() * (r1 - r0); A(types[i % types.length], Math.cos(an) * r, Math.sin(an) * r, aggro); } };
    if (sc.pack === 'mixed') { ring(['skitter', 'skitter', 'hunter', 'spitter', 'skitter', 'hunter'], 11, 150, 330, -1.1, 0.9, true); A('brute', 300, -120, true); }
    if (sc.pack === 'heavy') { ring(['skitter', 'hunter', 'skitter', 'spitter'], 7, 160, 320, -1.0, 0.8, true); A('brute', 280, -150, true); A('charger', 330, 90, true); A('spewer', 400, -30, true); }
    if (sc.pack === 'guards') { const n = near(w.nests); for (let i = 0; i < 9; i++) { const an = i * 0.7, r = 50 + (i % 3) * 45; const a = spawnAlien(['skitter', 'hunter', 'skitter', 'spitter', 'brute'][i % 5], n.x + Math.cos(an) * r, n.y + Math.sin(an) * r, false, true); if (a) { a.emerge = 0; a.ang = an + 1.6; } } }
    if (sc.pack === 'few') ring(['skitter', 'hunter', 'spitter'], 5, 200, 330, -0.6, 0.6, true);
    if (sc.pack === 'tithe') { ring(['bailiff', 'bailiff', 'shear', 'bailiff', 'lien'], 8, 190, 340, -1.0, 0.8, true); A('assessor', 330, -110, true); A('levy', 420, 60, true); }
    const aim = (dx, dy) => { const s = { x: VW / 2 + dx, y: VH / 2 + dy }; mouse.sx = s.x; mouse.sy = s.y; p.ang = Math.atan2(dy, dx); };
    aim(260, -60);
    if (sc.lineup) {
      const L = sc.lineup, big = t => (ALIENS[t] ? ALIENS[t].r : 14);
      let x = -((L.length - 1) / 2) * 1; let acc = 0; const gaps = L.map(t => big(t) * 3.4 + 26); const tot = gaps.reduce((s, v) => s + v, 0);
      L.forEach((t, i) => { const gx = -tot / 2 + acc + gaps[i] / 2; acc += gaps[i]; const a = A(t, gx, -70 - big(t) * 0.6, false); if (a) { a.x = p.x + gx; a.y = p.y - 70 - big(t) * 0.6; a.ang = Math.PI / 2 + (i - L.length / 2) * 0.12; a.gait = i * 1.3; a.h = t === 'flyer' || t === 'lien' ? 30 : a.h; a.sus = 0; } });
      void x; aim(0, -200);
    }
    if (sc.vehicles) {
      if (typeof spawnWalker === 'function') spawnWalker(p.x - 150, p.y - 40);
      if (typeof spawnRover === 'function') spawnRover(p.x + 150, p.y - 30);
      [['sentry', -40, -130], ['mortar', 40, -130], ['rsentry', 0, 110]].forEach(([type, dx, dy]) => G.turrets.push({ type, x: p.x + dx, y: p.y + dy, ang: -1.2, ammo: 100, maxAmmo: 100, life: 99, maxLife: 99, fireT: 1, target: null, retarget: 9, losT: 0, ringT: 0, warned: false }));
      aim(0, -200);
    }
    G.cam.x = p.x; G.cam.y = p.y;
    buildAlienGrid();
    const steps = Math.round((sc.fight || 0) / STEP);
    for (let i = 0; i < steps; i++) { p.hp = 1e9; if (i > steps - 14) mouse.down = true; if (sc.blast && i % sc.blast === 0) { const a = Math.random() * 6.28, r = 120 + Math.random() * 200; explode(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, 80, 0, true); p.ragT = 0; } simulationStep(); G.cam.x = lerp(G.cam.x, p.x + 40, 0.1); G.cam.y = lerp(G.cam.y, p.y - 10, 0.1); if (G.state !== 'play') break; }
    mouse.down = false;
    if (!sc.fight) { for (let i = 0; i < 20; i++) { updateEffects(STEP); G.t += STEP; if (typeof updateEnv === 'function') updateEnv(STEP); } }
    G.shake = 0; G.kick.x = G.kick.y = 0; G.stop = 0; p.hurtT = 0;
    let z = sc.zoom ? sc.zoom : VIEW_ZOOM;
    if (sc.lineup && sc.lineup.length) { const tot = sc.lineup.reduce((s, t) => s + (ALIENS[t] ? ALIENS[t].r : 14) * 3.4 + 26, 0); z = Math.min(z, VW / BASE_SCALE / (tot + 60)); }
    const frames = 14;
    for (let i = 0; i < frames; i++) {
      if (i === frames - 1 && typeof GLX !== 'undefined' && GLX.packWait) while (GLX.packWait()) await new Promise(r => setTimeout(r, 50));
      G.zoom = z; SCALE = BASE_SCALE * G.zoom;
      if (sc.lineup || sc.vehicles) { G.cam.x = p.x; G.cam.y = p.y - (sc.zoom > 3 ? 0 : 55); }
      AQ.deadline = performance.now() + 1e7;
      G.t += 1 / 60; updateHUD(1 / 60); draw(1 / 60);
    }
    document.getElementById('hud').style.visibility = hud ? '' : 'hidden';
    for (const id of ['bark', 'center', 'msgs', 'tut']) { const e = document.getElementById(id); if (e && !hud) e.style.visibility = 'hidden'; }
    return { p: [p.x | 0, p.y | 0], cam: [G.cam.x | 0, G.cam.y | 0], scale: SCALE, state: G.state, map: [w.W, w.H], bugs: G.aliens.length, hp: p.hp, dead: p.dead };
  }, { sc, hud: HUD });
  if (opt('debug')) console.log(dbg);
  await shotPage.screenshot({ path: join(out, name + '.png'), timeout: 180000 });
  console.log(name, ((Date.now() - t0) / 1000).toFixed(1) + 's');
  if (PASSES) { const r = await shotPage.evaluate(passesFrame); console.log('  ' + r.rows.join('\n  ') + '\n  ' + JSON.stringify(r.sum) + '\n  targets MB: ' + r.mem); }
}
if (fx.errors.length) console.error('PAGE ERRORS:\n' + fx.errors.join('\n'));
await fx.browser.close();
process.exit(fx.errors.length ? 1 : 0);
