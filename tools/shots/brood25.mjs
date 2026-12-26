// node tools/shots/brood25.mjs [out-dir] [scene,...] [biome=ash|hive|frost] [hour=13] [view=25d] [k=2]
// Stills of the Swarm's mission structures in the real game (WebGL), each beside the soldier and a few bugs for scale.
// Scenes: <belfry|tower|heart|eggs>[-hurt|-dead|-fall|-blast|-behind]; heart-beat = the top of a beat, eggs-hurt = about to hatch with some popped.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { game } from '../../tests/harness.mjs';
const args = process.argv.slice(2), plain = args.filter(a => !a.includes('=')), opt = Object.fromEntries(args.filter(a => a.includes('=')).map(a => a.split('='))), out = resolve(plain[0] || '/tmp/brood25');
const only = plain[1] ? plain[1].split(',') : ['belfry', 'belfry-hurt', 'belfry-fall', 'belfry-dead', 'belfry-behind', 'belfry-blast', 'tower', 'tower-hurt', 'tower-dead', 'tower-blast', 'heart', 'heart-beat', 'heart-dead', 'heart-blast', 'eggs', 'eggs-hurt', 'eggs-dead', 'eggs-blast'];
await mkdir(out, { recursive: true });
const init = () => { localStorage.setItem('liberty.guide.seen', '1'); window.__25d = true; window.__faction = 'bugs'; window.__colossus = 'off'; };
const fx = await game({ freeze: true, viewport: { width: 1280, height: 720 }, init });
const ctx = await fx.browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: +(opt.k || 2) });
await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
await ctx.addInitScript(init);
await ctx.addInitScript(() => { const raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = fn => fn.name === 'frame' || fn.name === 'capped' ? 0 : raf(fn); });
const page = await ctx.newPage(); page.on('pageerror', e => { fx.errors.push(e.message); console.error(e); });
await page.goto(fx.url + '?webgl&view=' + (opt.view || '25d')); await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 180000 });
for (const name of only) {
  const info = await page.evaluate(async ({ name, biome, hour }) => {
    Math.random = mulberry32(47); const S = 1 / 60, [what, state] = name.split('-');
    SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0;
    SAVE.difficulty = 1; SAVE.tutDone = SAVE.diffSet = true; G.wantTut = false; document.getElementById('diffPick')?.remove();
    GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset();
    let level = 5; if (biome !== 'ash') for (level = 3; level < 40; level += 2) if (paintBiomeOf(genWorld(level)) === biome) break;
    startMission(level); G.started = true; buildActive(); G.state = 'play'; G.intro = null; G.tut = null; input.active = true;
    const p = G.player, w = G.world; p.dropT = p.climbT = 0; p.reinforce = 0; w.hour = hour; w.tod = todAt(hour); w.weather = null; G.hz = null; envStart();
    await paintLoadAll(paintBiomeOf(w), null, 180000); G.aliens.length = 0; G.patrols = []; G.maxAliens = 200;
    // open flat ground
    let F = null; const far = [...w.pools, ...w.maws, ...w.pois, ...w.outposts, ...w.nests, ...w.terminals, ...w.props, ...w.cracks, w.extract, w.gen, w.start, w.evac, w.post].filter(Boolean);
    for (const D of [300, 220, 150]) for (let x = 500; x < w.W - 500 && !F; x += 60) for (let y = 500; y < w.H - 500 && !F; y += 60) { let ok = !far.some(q => d2(q.x, q.y, x, y) < D ** 2); for (let k = 0; k < 24 && ok; k++) for (const R of [0, 60, 120, 180]) { const q = k / 24 * TAU, X = x + Math.cos(q) * R, Y = y + Math.sin(q) * R; if (rockHit(X, Y, 10) || Math.abs(groundZ(X, Y)) > 6) ok = false; } if (ok) F = { x, y }; }
    for (const k of ['roost', 'tower', 'heart', 'clutch']) delete w[k];
    const o = { x: F.x, y: F.y, ph: 1, dead: false, flash: 0, spawnT: 99, seen: true };
    if (what === 'belfry') w.roost = Object.assign(o, { r: 30, hp: 1600, max: 1600 });
    if (what === 'tower') w.tower = Object.assign(o, { r: 26, hp: 1400, max: 1400 });
    if (what === 'heart') w.heart = Object.assign(o, { r: 46 });
    if (what === 'eggs') { const q = mulberry32(9); w.clutch = { x: F.x, y: F.y, hatchAt: 9999, warned: 0, done: false, hatched: false, eggs: Array.from({ length: 7 }, (_, k) => { const a = k / 6 * TAU + q() * 0.5, d = k ? 28 + q() * 18 : 0; return { x: F.x + Math.cos(a) * d, y: F.y + Math.sin(a) * d, r: 11 + q() * 3, ph: q() * TAU, hp: 90, dead: false }; }) }; }
    await paintLoadAll(paintBiomeOf(w), null, 180000); if (V25.on) { G.world = w; for (let i = 0; i < 600 && !brood25Ready(); i++) await new Promise(r => setTimeout(r, 50)); } // a planet loads only the structures it has
    GT.w = null; const cl = w.clutch, side = what === 'heart' ? 125 : 95;
    const at = (x, y) => { p.x = x; p.y = y; p.h25x = null; };
    if (state === 'behind') at(F.x + 10, F.y - 62); else at(F.x - side, F.y + 30);
    const bug = (t, x, y) => { const a = spawnAlien(t, x, y, false, true); if (a) { a.emerge = 0; a.stun = 9; a.ang = Math.atan2(p.y - y, p.x - x); } };
    bug('skitter', F.x + side - 10, F.y + 42); bug('hunter', F.x + side + 22, F.y + 12); bug('brute', F.x + side + 8, F.y - 38); bug('skitter', F.x - side + 40, F.y - 40);
    const step = n => { for (let i = 0; i < n; i++) { p.hp = 100; mouse.sx = w2sx(F.x); mouse.sy = w2sy(F.y, 0); simulationStep(); } };
    const z = { belfry: 1.45, tower: 1.75, heart: 1.6, eggs: 2.1 }[what], up = { belfry: 52, tower: 30, heart: 16, eggs: 6 }[what];
    const show = (n, dt) => { for (let i = 0; i < n; i++) { G.zoom = z; SCALE = BASE_SCALE * z; G.cam.x = F.x; G.cam.y = F.y - up; G.cam.z = 0; G.shake = 0; G.kick.x = G.kick.y = 0; G.stop = 0; AQ.deadline = performance.now() + 1e7; draw(dt); } };
    G.cam.x = p.x; G.cam.y = p.y; step(3); show(30, 0.05);
    if (state === 'hurt') { if (what === 'eggs') { cl.warned = 2; cl.eggs[2].dead = cl.eggs[5].dead = true; } else { o.hp = o.max * 0.35; o.flash = 0.05; } }
    if (state === 'dead' || state === 'fall') { if (what === 'belfry') damageRoost(1e5); if (what === 'tower') damageTower(1e5); if (what === 'heart') heartDown(o); if (what === 'eggs') for (const e of cl.eggs) damageEggs(e.x, e.y, 5, 1e4); show(1, S); G.aliens = G.aliens.filter(a => a.stun > 0); const n = state === 'fall' ? 24 : 200; for (let i = 0; i < n; i++) { step(1); if (i % 6 === 0) show(1, S); } }
    if (state === 'beat') while (Math.sin(G.t * 3.2 + o.ph) < 0.995) G.t += S;
    if (state === 'blast') { fx2Kind('a'); explode(F.x + side - 22, F.y + 40, 60, 1, true); step(5); }
    show(state === 'blast' || state === 'fall' ? 2 : 6, S);
    $('hud').style.visibility = 'hidden'; for (const id of ['bark', 'center', 'msgs', 'tut']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
    return { level, F, on: typeof brood25On === 'function' && brood25On(), nh: LIT25.on };
  }, { name, biome: opt.biome || 'ash', hour: +(opt.hour || 13) });
  await page.screenshot({ path: join(out, (opt.biome || 'ash') + '-' + name + '.png'), timeout: 180000 }); console.log(name, JSON.stringify(info));
}
await fx.close();
