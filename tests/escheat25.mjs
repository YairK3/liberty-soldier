// The 2.5D Escheat: boots the game with ?view=25d (and without), spawns the walking foundry next to the soldier and steps it through
// waking, walking, its belly drop, every attack and state of the fight (SCENES), the loss of its chin gun and its death. Checks that nothing throws, that the 2.5D art draws, that the
// feet and joints stay on the gameplay hitboxes, that the camera shows the whole tower when it wakes, and that the game's random stream
// and the hitboxes don't change with the view.
//   node tests/escheat25.mjs [shots-dir] [scene,scene]     (E25_GL=1 runs it on GLX, E25_LEVEL=12 picks the level)
// With a shots dir it only writes 1920x1080 JPGs of the scenes (wake, walk, open, back and the ones of SCENES) through the game's own camera.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.argv[2] || null, ONLY = process.argv[3] ? process.argv[3].split(',') : ['wake', 'walk', 'open', 'back', 'fall', 'wreck'];
const SCENES = ['stomp', 'slam', 'tell', 'beam', 'mortar', 'shells', 'legs', 'kneel', 'roar', 'hot', 'frost', 'die', 'fall', 'wreck'];
const LEVEL = +(process.env.E25_LEVEL || 12);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ogg': 'audio/ogg', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (p.includes('..')) { res.writeHead(403).end(); return; }
  if (p === '' || p.endsWith('/')) p += 'index.html';
  try { const body = await readFile(join(ROOT, p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}/`;
const failures = [], errors = [];
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failures.push(what); };
const browser = await chromium.launch(process.env.E25_GL ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {});

async function open(view) {
  const page = await browser.newPage({ viewport: SHOTS ? { width: 1920, height: 1080 } : { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errors.push(view + ' page error: ' + e.message + ' ' + String(e.stack).split('\n').slice(1, 3).join(' ')));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) errors.push(view + ' console error: ' + m.text()); });
  await page.addInitScript(LEVEL => {
    window.__colossus = 'off'; localStorage.setItem('liberty.guide.seen', '1');
    localStorage.setItem('hive_drop_v1', JSON.stringify({ level: LEVEL, best: 12, tutDone: true, diffSet: true }));
    const raf = window.requestAnimationFrame.bind(window); // the test steps the game itself once it is in the mission
    window.requestAnimationFrame = cb => window.__manual && (cb.name === 'nextFrame' || cb.name === 'frame') ? 0 : raf(cb);
  }, LEVEL);
  const gl = process.env.E25_GL ? 'webgl' : ''; // E25_GL=1: run on the game's WebGL renderer (GLX) instead of Canvas 2D
  await page.goto(BASE + (view === '25d' ? '?view=25d' + (gl ? '&' + gl : '') : '?view=top' + (gl ? '&' + gl : '')));
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 40000 });
  await page.evaluate(() => {
    window.__faction = 'tithe'; window.__colossus = 'off';
    Math.random = mulberry32(25); G.wantTut = false; SAVE.gfx = 'high';
    deploy(); G.intro = null; G.player.dropT = 0; window.__manual = true;
    window.__cam = dt => { camFollow(dt); G.shake = Math.max(0, G.shake - dt * 30); };
    window.__step = n => { for (let i = 0; i < n; i++) { simulationStep(); __cam(STEP); for (const l of LIGHTS) l.life -= STEP; } };
    window.__draw = (zoom, cx, cy) => { G.zoom = zoom; SCALE = BASE_SCALE * zoom; G.cam.x = cx; G.cam.y = cy; G.shake = 0; draw(1 / 60); };
  });
  await page.waitForFunction(() => G.state === 'play', null, { timeout: 60000 });
  return page;
}

/* the boss next to the soldier, stepped to a moment; the same steps on every page */
const SCENE = async (page, kind) => page.evaluate(async kind => {
  Math.random = mulberry32(7);
  const w = G.world, p = G.player, cx = w.W * 0.5, cy = w.H * 0.5; document.querySelectorAll('#msgs > *').forEach(e => e.remove()); G.msgs && (G.msgs.length = 0);
  G.aliens.length = 0; G.colossi.length = 0; G.coloN = 0; G.fires.length = 0; if (G.machDrops) G.machDrops.length = 0; bossKitReset(); p.hp = 1e9; p.x = cx; p.y = cy; p.dropT = 0; G.cam.x = cx; G.cam.y = cy; w.weather = null; if (typeof WX !== 'undefined') WX.dens = 0; if (V25.on) { E25.SM.length = 0; D25.DEB.length = 0; D25.CR.length = 0; }
  const B = __g.spawnColossus('foundry', cx + (kind === 'fall' || kind === 'wreck' ? 260 : 60), cy - (kind === 'walk' ? 420 : 250)); B.ang = kind === 'back' ? -1.2 : 1.9; for (let i = 0; i < 4; i++) { const h = foundryFootHome(B, i); Object.assign(B.feet[i], { x: h.x, y: h.y, fx: h.x, fy: h.y, tx: h.x, ty: h.y, t: 0 }); } coloPlace(B, 0); buildAlienGrid();
  for (let i = 0; i < 300 && V25.on && !e25Ready(); i++) await new Promise(r => setTimeout(r, 100));
  const run = n => { for (let i = 0; i < n; i++) { __step(1); p.hp = 1e9; p.ragT = 0; } };
  B.dropT = 99; B.atkGap = 99; // only what the scene asks for
  const atk = id => { bossStart(B, BOSS_ATK.foundry.find(a => a.id === id), p, Math.hypot(p.x - B.x, p.y - B.y)); }, ph = n => { while (B.phase < n) bossPhase(B, B.phase + 1); B.dropT = 99; B.atkGap = 99; }, up = () => { G.patrols && (G.patrols.length = 0); w.outposts && w.outposts.forEach(o => { o.off = true; }); G.aliens = G.aliens.filter(a => a.colo); coloWake(B); run(30); if (B.e25) B.e25.wake = 9; }, leg = i => { for (let k = 0; k < 3; k++) coloHit(B.legs[i], 1e5, 1, 0, false, 9); };
  if (kind === 'stomp' || kind === 'slam') { p.y += 60; up(); atk('stomp'); run(kind === 'stomp' ? 60 : 78); }
  else if (kind === 'tell' || kind === 'beam') { p.y += 130; p.x += 60; up(); atk('beam'); run(kind === 'tell' ? 60 : 130); }
  else if (kind === 'mortar' || kind === 'shells') { ph(2); up(); run(90); atk('mortar'); run(kind === 'mortar' ? 72 : 115); }
  else if (kind === 'legs') { p.y += 80; up(); B.legHp[0] = B.legHp[3] = 0; B.legBroke[0] = B.legBroke[3] = true; run(80); }
  else if (kind === 'kneel') { p.y += 80; up(); leg(0); run(75); }
  else if (kind === 'hot') { p.y += 80; ph(3); G.aliens = G.aliens.filter(a => a.colo); up(); run(150); }
  else if (kind === 'roar') { p.y += 80; up(); ph(3); run(50); }
  else if (kind === 'frost') { p.y += 60; up(); B.brittle = 6; bossStagger(B, 3, 'Frozen'); run(50); }
  else if (kind === 'cold') { p.y += 60; up(); B.brittle = 6; run(50); }
  else if (kind === 'side') { p.x = B.x + 330; p.y = B.y + 20; B.ang = 0.1; B.feet.forEach((f, i) => { const h = foundryFootHome(B, i); Object.assign(f, { x: h.x, y: h.y }); }); up(); atk('beam'); run(150); } // the beam to one side
  else if (kind === 'north') { p.x = B.x - 40; p.y = B.y - 190; B.ang = -1.6; B.feet.forEach((f, i) => { const h = foundryFootHome(B, i); Object.assign(f, { x: h.x, y: h.y }); }); up(); atk('beam'); run(150); } // the soldier behind the tower: it fades
  else if (kind === 'die') { p.y += 80; run(60); coloDown(B, 1, 0); run(72); }
  else   if (kind === 'wake') run(110);
  else if (kind === 'walk') run(360);
  else if (kind === 'open') { run(270); B.dropT = 0; run(130); }
  else if (kind === 'back') { B.turnless = 1; B.gunT = 99; run(270); }
  else if (kind === 'fall') { run(60); coloDown(B, 1, 0); run(158); }
  else { run(60); coloDown(B, 1, 0); run(330); }
  G.shake = 0; G.flash = 0; for (const k in G.stat) G.stat[k] = 0; p.hurtT = 0; updateHUD(0.016); draw(1 / 60);
  return { at: [w2sx(p.x) | 0, w2sy(p.y, groundZ(p.x, p.y)) | 0, p.dead, p.ragT, p.jumpT], end: B.beamX == null ? 0 : [w2sx(B.beamX) | 0, w2sy(B.beamY, groundZ(B.beamX, B.beamY)) | 0], ready: V25.on ? e25Ready() : null, zoom: +G.zoom.toFixed(2), open: B.open > 0, dead: B.dead, S: B.e25 && { dz: B.e25.dz | 0, ru: +B.e25.ru.toFixed(2), kn: +B.e25.kn.toFixed(2), bon: B.e25.bon, hot: B.e25.hot, fr: B.e25.fr }, n: G.aliens.length };
}, kind);

try {
  if (SHOTS) {
    await mkdir(SHOTS, { recursive: true }); const pg = await open('25d');
    for (const kind of ONLY) { const a = await SCENE(pg, kind); const ms = await pg.evaluate(async n => { const f = e25Over; let t = 0; window.e25Over = (a, b) => { const q = performance.now(); f(a, b); t += performance.now() - q; }; for (let i = 0; i < n; i++) { if (typeof AQ !== 'undefined') AQ.deadline = -1; draw(0); await new Promise(r => setTimeout(r)); } window.e25Over = f; return t / n; }, +(process.env.E25_DRAWS || (process.env.E25_GL ? 14 : 40))); // let the ground tiles catch up
      await pg.screenshot({ path: join(SHOTS, kind + '.jpg'), type: 'jpeg', quality: 88, timeout: 240000 }); console.log(kind, JSON.stringify(a), 'e25Over ' + ms.toFixed(2) + ' ms'); }
    for (const e of new Set(errors)) console.log('  FAIL ' + e); await browser.close(); server.close(); process.exit(errors.length ? 1 : 0);
  }
  const [p25, p2d] = await Promise.all([open('25d'), open('2d')]);
  check(await p25.evaluate(() => is25d()) && !(await p2d.evaluate(() => is25d())), 'the switch: ?view=25d is the 2.5D view, ?view=top the flat one');
  check(await p25.evaluate(() => { const w = G.world, S = PAINT_SETS.find(s => s.name === 'escheat25'), c = w.colo; w.colo = { kind: 'foundry' }; const a = S.files('frost', w).length; w.colo = { kind: 'worm' }; const b = S.files('frost', w).length; w.colo = c; return a > 20 && b === 0; }), 'its sheets belong to its own mission only');
  // by the third scene patrols have taken other ways round the cliffs, which only the 2.5D view has, so their number is no longer compared
  for (const kind of ['wake', 'open', 'back']) {
    const [a, b] = await Promise.all([SCENE(p25, kind), SCENE(p2d, kind)]); check(a.ready && a.open === b.open && (kind === 'back' || a.n === b.n), `${kind}: the 2.5D sheets are loaded and both views reach the same moment (${a.n} and ${b.n} enemies)`);
    if (kind === 'wake') check(await p25.evaluate(() => { const B = G.colossi[0], y = w2sy(B.y, groundZ(B.x, B.y) + 1200); return y > -20 && w2sy(G.player.y, 0) < VH - 20 && G.zoom < 0.95; }), 'as it wakes the camera takes in the whole tower and the soldier');
    if (kind === 'open') { check(a.open, 'the belly is open');
      check(await p25.evaluate(() => { const B = G.colossi[0]; return [0, 1, 2, 3].every(i => { const L = e25Leg(B, i), f = B.feet[i], th = Math.hypot(L.kx - L.hx, L.ky - L.hy, L.kz - L.hz), sh = Math.hypot(L.ax - L.kx, L.ay - L.ky, L.az - L.kz); return Math.hypot(L.ax - f.x, L.ay - f.y) < 1 && Math.abs(th - E25.TH) < 2 && Math.abs(sh - E25.SH) < 3 && L.kz > 200; }); }), 'the drawn legs stand on the gameplay feet and keep their length'); }
  }
  for (const kind of SCENES) {
    const a = await SCENE(p25, kind), r = await p25.evaluate(kind => {
      const B = G.colossi[0], S = B.e25, p = G.player, bad = [], ok = [], num = (o, at, d = 0) => { for (const k in o) { const v = o[k]; if (typeof v === 'number') { if (!Number.isFinite(v)) bad.push(at + k); } else if (v && typeof v === 'object' && d < 3 && k !== 'w' && k !== 'v') num(v, at + k + '.', d + 1); } }, want = (c, w) => { if (!c) ok.push(w); };
      num(S, 'S.'); E25.SM.forEach((q, i) => num(q, 'smoke' + i + '.')); E25.SC.forEach(q => num(q, 'melt.')); D25.DEB.forEach(q => num(q, 'deb.'));
      const W = e25Weak(B, []).map(q => q.slice()), has = k => W.some(q => q[0] === k), dist = (x, y, q) => Math.hypot(x - q.x, y - q.y);
      for (const [k, x, y, , rad] of W) want(k === 'gun' ? dist(x, y, B.gun) < 4 : k === 'leg' ? B.legs.some(q => dist(x, y, q) < 1 && Math.abs(q.r - rad) < 6) : dist(x, y, B.body) < B.body.r + 12, 'the mark on the ' + k + ' is off its hitbox');
      if (!B.dead) for (let i = 0; i < 4; i++) { const L = e25Leg(B, i), f = B.feet[i], up = i < 2 && B.rearUp > 0.02; if (!B.legBroke[i] && !up && !B.kneel) want(dist(L.ax, L.ay, f) < 4, 'foot ' + i + ' is drawn off its place'); if (B.legBroke[i]) want(L.kz < L.hz && S.bk[i] === 1, 'broken leg ' + i + ' still stands'); }
      const q0 = B.salvo && B.salvo[0], e = e25BeamEnd(B);
      if (kind === 'stomp') want(S.ru > 0.9 && S.dz > 30 && e25Leg(B, 0).up > 100, 'it does not rear');
      if (kind === 'slam') want(S.ru === 0 && D25.DEB.length > 10, 'no blow');
      if (kind === 'tell') want(S.btl > 0.5 && !B.beamOn, 'the mask is not charging');
      if (kind === 'beam') { want(B.beamOn && S.bon > 0.9 && E25.SC.length > 2, 'no beam'); want(dist(e.x, e.y, { x: B.beamX, y: B.beamY }) < 0.01 && e25Pt(B, ...E25.MASK).z > groundZ(B.x, B.y) + 700, 'the beam is not where the game has it'); want(has('front'), 'the open furnace door is not marked');
        const x = B.beamX0 + Math.cos(B.beamA) * 60, y = B.beamY0 + Math.sin(B.beamA) * 60, rk = { x, y, r: 26 }; G.world.rocks.push(rk); foundryBeamAt(B); const f = e25BeamEnd(B); want(Math.hypot(f.x - x, f.y - y) < 30, 'cover does not stop the drawn beam'); G.world.rocks.pop(); }
      if (kind === 'mortar' || kind === 'shells') { want(!!q0, 'no shells'); if (q0) { const t = e25Shell(q0, 1), d = Math.hypot(t.x - q0.x, t.y - q0.y, t.z - groundZ(q0.x, q0.y)), h = e25Shell(q0, 0).z, m = e25Shell(q0, 0.2).z; want(d < 30 && h > 1000 && m > h, 'the shells do not fly from the chimneys to their marks'); } }
      if (kind === 'legs') want(B.legBroke[0] && B.legBroke[3] && W.filter(q => q[0] === 'leg').length === 2, 'broken legs are still marked');
      if (kind === 'kneel') want(B.stag > 0 && S.kn > 0.7 && S.op > 0.7 && S.dz < -60 && has('belly') && has('core'), 'it is not down on its knees with belly and core open');
      if (kind === 'hot' || kind === 'roar') want(B.phase === 3 && (kind === 'roar' ? B.phaseT > 0 && S.surge > 0.3 : S.hot > 0.9), 'no overload');
      if (kind === 'hot') { const x = p.x, y = p.y; p.x = B.x - Math.sin(B.ang) * 200; p.y = B.y + Math.cos(B.ang) * 200; want(e25Weak(B, []).some(q => q[0] === 'core'), 'the core is not marked from the side'); p.x = x; p.y = y; }
      if (kind === 'frost') { want(S.fr > 0.9 && !!E25.FR['e25-hull'], 'no frost'); const st = B.stag, kn = B.kneel; B.stag = B.kneel = 0; const x = p.x, y = p.y; p.x = B.x + Math.cos(B.ang) * 200; p.y = B.y + Math.sin(B.ang) * 200; want(e25Weak(B, []).some(q => q[0] === 'front'), 'the frozen plates are not marked'); p.x = x; p.y = y; B.stag = st; B.kneel = kn; }
      if (B.dead) want(kind === 'die' ? S.bi > 6 && !S.hit : kind === 'fall' ? e25Tilt(B) > 0.3 && !S.hit : S.hit && S.wi > 4, 'the death is not at its stage');
      const t0 = performance.now(); for (const g of ['low', 'high']) { SAVE.gfx = g; draw(1 / 60); } return { bad: bad.slice(0, 4), ok, ms: performance.now() - t0 | 0 };
    }, kind);
    check(a.ready && !r.bad.length && !r.ok.length, `${kind}: drawn on high and low, all numbers finite, marks and feet on their hitboxes` + (r.bad.length ? ' | not finite: ' + r.bad : '') + (r.ok.length ? ' | ' + [...new Set(r.ok)].join('; ') : ''));
  }
  check(await p2d.evaluate(() => !Object.keys(PAINT.img).some(k => /^e25-/.test(k))), 'with the switch off its sheets are never asked for');
  const pos = page => page.evaluate(() => { const p = G.player; p.x = G.world.start.x; p.y = G.world.start.y; p.vx = p.vy = 0; /* the scenes before may leave him elsewhere: only the 2.5D view has cliffs and debris to walk round */ for (const n of G.world.nests) n.dead = true; if (G.patrols) G.patrols.length = 0; if (G.machDrops) G.machDrops.length = 0; bossKitReset(); G.fires.length = 0; /* no other spawns: their timers depend on what was drawn before */ G.aliens.length = 0; G.colossi.length = 0; G.coloN = 0; Math.random = mulberry32(3); const B = __g.spawnColossus('foundry', p.x, p.y - 300); B.dropT = 2; for (let i = 0; i < 400; i++) { __step(1); p.hp = 1e9; } return B.parts.map(a => [Math.round(a.x * 10), Math.round(a.y * 10)]).join(';') + '|' + G.aliens.length; });
  const [x, y] = await Promise.all([pos(p25), pos(p2d)]); if (x !== y) console.log(x + '\n' + y); check(x === y, 'hitboxes, feet and squads are the same with the switch on and off');
  const life = page => page.evaluate(() => { const p = G.player; let frames = 0, tick = 0; const B = G.colossi[0]; coloHit(B.gun, 1e6, 1, 0, false, 9); // the chin gun goes first
    for (const gfx of ['high', 'low']) { SAVE.gfx = gfx; for (let i = 0; i < 160; i++) { __step(1); p.hp = 1e9; if (i % 8 === 0) { draw(1 / 60); frames++; } } } SAVE.gfx = 'high';
    const gun = !!B.gunDead; if (V25.on) { const r = Math.random; let n = 0; const c = () => { n++; return 0.5; }; Math.random = c; for (let i = 0; i < 60; i++) e25Tick(B, 1 / 60); tick = n; Math.random = r; }
    coloDown(B, 1, 0); for (let i = 0; i < 260; i++) { __step(1); p.hp = 1e9; if (i % 10 === 0) { draw(1 / 60); frames++; } } const hit = V25.on ? !!B.e25.hit : true, t = ctx.getTransform ? 0 : 0; B.deadT = 60; draw(1 / 60); return { frames, gun, dead: B.dead, hit, tick, t }; });
  for (const [n, r] of [['2.5D', await life(p25)], ['flat', await life(p2d)]]) check(r.gun && r.dead && r.hit && !r.tick, `${n}: ${r.frames} frames without its gun, on high and low graphics, then killed (the tower comes down)`);
} catch (e) {
  failures.push('crashed: ' + (e && e.message || e)); console.log('  FAIL crashed: ' + (e && e.stack || e));
}
await browser.close(); server.close();
for (const e of new Set(errors)) { console.log('  FAIL ' + e); failures.push(e); }
console.log(failures.length ? `\n${failures.length} problem(s).` : '\nAll good.');
process.exit(failures.length ? 1 : 0);
