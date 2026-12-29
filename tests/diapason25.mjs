// The 2.5D Diapason: boots the game with ?view=25d (and without), spawns the worm next to the soldier and steps it through
// hunt, tell, arc and rear (and its death), checking that nothing throws, that the 2.5D art draws, that the pose honours the
// gameplay hitboxes and that the game's random stream is untouched. Fails on any page error.
//   node tests/diapason25.mjs [shots-dir] [scene,scene]     (D25_GL=1 runs it on GLX)
// With a shots dir it only writes JPGs of the scenes (see SCENES) on level 11 (ash, Swarm boss world): <scene>.jpg through the game's own
// camera, <scene>-wide.jpg pulled back to the whole animal. D25_W=1280 sets the width of the pictures (1920).
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = process.argv[2] || null, ONLY = process.argv[3] ? process.argv[3].split(',') : ['mound', 'erupt', 'arc', 'dive', 'rear', 'loom', 'pit', 'jaws', 'maw', 'song', 'spent', 'wind', 'fall', 'down', 'slide', 'stagger', 'cracked', 'death', 'corpse', 'deatharc', 'corpsearc', 'deathlie', 'corpselie'], W0 = +(process.env.D25_W || 1920);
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
const browser = await chromium.launch(process.env.D25_GL ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {});

async function open(view) {
  const page = await browser.newPage({ viewport: SHOTS ? { width: W0, height: Math.round(W0 * 9 / 16) } : { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errors.push(view + ' page error: ' + e.message + ' ' + String(e.stack).split('\n').slice(1, 3).join(' ')));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) errors.push(view + ' console error: ' + m.text()); });
  await page.addInitScript(() => {
    window.__colossus = 'off'; localStorage.setItem('liberty.guide.seen', '1');
    localStorage.setItem('hive_drop_v1', JSON.stringify({ level: 11, best: 11, tutDone: true, diffSet: true }));
    const raf = window.requestAnimationFrame.bind(window); // the test steps the game itself once it is in the mission
    window.requestAnimationFrame = cb => window.__manual && (cb.name === 'nextFrame' || cb.name === 'frame') ? 0 : raf(cb);
  });
  const gl = process.env.D25_GL ? 'webgl' : ''; // D25_GL=1: run on the game's WebGL renderer (GLX) instead of Canvas 2D
  await page.goto(BASE + (view === '25d' ? '?view=25d' + (gl ? '&' + gl : '') : '?view=top' + (gl ? '&' + gl : '')));
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 40000 });
  await page.evaluate(() => {
    window.__faction = 'bugs'; window.__colossus = 'off';
    Math.random = mulberry32(25); G.wantTut = false; SAVE.gfx = 'high';
    deploy(); G.intro = null; G.player.dropT = 0; window.__manual = true;
    window.__cam = dt => { camFollow(dt); G.shake = Math.max(0, G.shake - dt * 30); };
    window.__step = n => { for (let i = 0; i < n; i++) { simulationStep(); __cam(STEP); for (const l of LIGHTS) l.life -= STEP; } };
    window.__draw = (zoom, cx, cy) => { G.zoom = zoom; SCALE = BASE_SCALE * zoom; G.cam.x = cx; G.cam.y = cy; G.shake = 0; draw(1 / 60); };
  });
  await page.waitForFunction(() => G.state === 'play', null, { timeout: 60000 });
  return page;
}

/* put the worm into a scene and step to its moment; the same steps on every page, so the moments match */
const SCENE = async (page, kind) => page.evaluate(async kind => {
  Math.random = mulberry32(7);
  const w = G.world, p = G.player, cx0 = w.W * 0.5, cy0 = w.H * 0.5; // the middle of the map, away from its edge
  document.querySelectorAll('#msgs > *').forEach(e => e.remove());
  G.aliens.length = 0; G.colossi.length = 0; G.coloN = 0; G.lobs.length = 0; p.hp = 1e9; p.x = cx0; p.y = cy0; p.dropT = 0; G.cam.x = cx0; G.cam.y = cy0;
  w.weather = null; if (typeof WX !== 'undefined') WX.dens = 0; // clear air: level 11 has fog banks
  if (V25.on) { D25.DEB.length = 0; D25.CR.length = 0; D25.HL.length = 0; MK.cracks.length = 0; }
  const K = { // the attack it starts, the moment to stop at, what happens on the way
    mound: [null, B => B.t > 0.7], erupt: ['arc', B => B.state === 'arc' && B.s > 260], arc: ['arc', B => B.state === 'arc' && B.s > 470], dive: ['arc', B => B.state === 'arc' && B.s > 850],
    rear: ['rear', B => B.state === 'rear' && B.hold < 2.95], loom: ['rear', B => B.state === 'rear' && B.hold < 1.05],
    pit: ['maw', B => B.state === 'tell' && B.stT < 0.5], jaws: ['maw', B => B.state === 'maw' && B.s > 90], maw: ['maw', B => B.gape && B.hold < 1.6],
    song: ['song', B => B.sing && B.songN === 2 && B.songT < 0.7], spent: ['song', B => B.state === 'song' && !B.sing && B.songN > 3 && B.hold < 1.2],
    wind: ['slam', B => B.state === 'slam' && B.slamT < 0.75], fall: ['slam', B => B.fall > 0.45], down: ['slam', B => B.state === 'down' && B.stT < 2.6], slide: ['slam', B => B.slide > 0.4],
    stagger: ['rear', B => B.state === 'down' && B.stag < 3.2, B => B.state === 'rear' && B.hold < 2.5 && !B.stag && bossStagger(B, 5, 'test')],
    cracked: ['rear', B => B.state === 'rear' && B.hold < 2.4],
    death: ['rear', B => B.deadT > 1.9, B => B.state === 'rear' && B.hold < 2.4 && coloDown(B, 1, 0)], corpse: ['rear', B => B.deadT > 6, B => B.state === 'rear' && B.hold < 2.4 && coloDown(B, 1, 0)],
    deatharc: ['arc', B => B.deadT > 0.7, B => B.state === 'arc' && B.s > 600 && coloDown(B, 1, 0)], corpsearc: ['arc', B => B.deadT > 6, B => B.state === 'arc' && B.s > 600 && coloDown(B, 1, 0)],
    deathlie: ['slam', B => B.deadT > 0.7, B => B.state === 'down' && B.stT < 3 && coloDown(B, 1, 0)], corpselie: ['slam', B => B.deadT > 6, B => B.state === 'down' && B.stT < 3 && coloDown(B, 1, 0)] };
  const [id, want, act] = K[kind], side = id === 'arc' || id === 'slam', sx = side ? -330 : -110, sy = side ? -60 : -340; // these run across the screen, a rearing worm comes from the north
  const B = __g.spawnColossus('worm', cx0 + sx, cy0 + sy); buildAlienGrid();
  B.awake = true; B.n = 5; B.next = id; B.state = 'hunt'; B.stT = kind === 'mound' ? 99 : 0; B.x = cx0 + sx; B.y = cy0 + sy; B.ang = Math.atan2(-sy, -sx);
  if (kind === 'cracked') for (const k of [2, 3, 5, 8]) { B.broke[k] = true; B.brkN++; }
  for (let i = 0; i < 100 && V25.on && !d25Ready(); i++) await new Promise(r => setTimeout(r, 100)); // the 2.5D sheets load once a worm spawns in 2.5D
  const seen = new Set(), done = () => (want(B) || (B.dead && !/death|corpse/.test(kind)));
  for (let i = 0; i < 1500 && !done(); i++) { __step(1); p.hp = 1e9; p.ragT = 0; p.z = 0; seen.add(B.state);
    if (B.state === 'arc') { p.x = cx0 - 60; p.y = cy0 + 190; } else if (B.state === 'rear' || B.state === 'song') { p.x = cx0 - 190; p.y = cy0 + 110; } else if (B.state === 'maw') { p.x = B.ex - 210; p.y = B.ey + 90; } else if (B.state === 'slam' || B.state === 'down') { p.x = cx0 + 60; p.y = cy0 + 150; } else { p.x = cx0; p.y = cy0; }
    if (act && !B.dead) act(B); }
  G.shake = G.flash = 0; for (const k in G.stat) G.stat[k] = 0; { const q = B.state === 'hunt' || B.state === 'tell' ? B : B.head; p.ang = Math.atan2(q.y - p.y, q.x - p.x); } updateHUD(0.016); draw(1 / 60);
  return { state: B.state, seen: [...seen], ready: V25.on ? d25Ready() : null, nodes: V25.on && coloSurfaced(B) ? d25Spine(B).length : 0, top: V25.on && D25.N.length ? Math.round(Math.max(...D25.N.map(n => n.h))) : 0 };
}, kind);
/* the same moment, pulled back so the whole animal is in the picture */
const WIDE = page => page.evaluate(() => { const B = G.colossi[0], o = {}, z = G.zoom, c = [G.cam.x, G.cam.y];
  if (!d25Frame(B, o)) { o.x = B.x; o.y = B.y; o.top = 100; }
  const need = Math.max(B.dead ? 1300 : 700, o.top * V25.KZ + 420); SCALE = VH / need; G.zoom = SCALE / BASE_SCALE; G.cam.z = 0; G.cam.x = o.x; G.cam.y = o.y - o.top * V25.KZ / V25.KY * 0.5; draw(1 / 60); draw(1 / 60); draw(1 / 60); return [z, c]; });

try {
  if (SHOTS) {
    await mkdir(SHOTS, { recursive: true }); const pg = await open('25d');
    for (const kind of ONLY) { const a = await SCENE(pg, kind); await pg.evaluate(async n => { for (let i = 0; i < n; i++) { draw(0); await new Promise(r => setTimeout(r)); } }, +(process.env.D25_DRAWS || (process.env.D25_GL ? 12 : 40))); // let the ground tiles catch up
     
      await pg.screenshot({ path: join(SHOTS, kind + '.jpg'), type: 'jpeg', quality: 88, timeout: 240000 }); await WIDE(pg); await pg.evaluate(async n => { for (let i = 0; i < n; i++) { draw(0); await new Promise(r => setTimeout(r)); } }, +(process.env.D25_DRAWS || (process.env.D25_GL ? 12 : 40))); await pg.screenshot({ path: join(SHOTS, kind + '-wide.jpg'), type: 'jpeg', quality: 88, timeout: 240000 }); console.log(kind, JSON.stringify(a)); }
    for (const e of new Set(errors)) console.log('  FAIL ' + e); await browser.close(); server.close(); process.exit(errors.length ? 1 : 0);
  }
  const p25 = await open('25d'), p2d = await open('2d');
  const asked = []; p2d.on('request', r => { if (/d25-/.test(r.url())) asked.push(r.url()); });
  check(await p25.evaluate(() => is25d()) && !(await p2d.evaluate(() => is25d())), 'the switch: ?view=25d is the 2.5D view, ?view=top the flat one');
  check(await p25.evaluate(() => !Object.keys(PAINT.img).some(k => /^d25-/.test(k))), 'the 2.5D sheets are not loaded before a worm spawns');
  for (const kind of ['rear', 'arc', 'loom', 'mound']) {
    const a = await SCENE(p25, kind), b = await SCENE(p2d, kind);
    check(a.state === b.state, `${kind}: both pages reach the same moment (${a.state}; went through ${a.seen.join(', ')})`);
    if (kind !== 'mound') check(a.ready && a.nodes > 4, `${kind}: the 2.5D sheets are loaded and the spine has ${a.nodes} sprites, ${a.top} units at its highest`);
    if (kind === 'rear') { check(a.top > 1500, 'rearing up, the 2.5D worm towers over 1500 units');
      check(await p25.evaluate(() => { const o = {}, B = G.colossi[0]; return d25Frame(B, o) && o.top > 1500 && Math.hypot(o.x - B.ex, o.y - B.ey) < 600; }), 'd25Frame hands the camera the body\'s ground centre and its height');
      check(await p25.evaluate(() => { const B = G.colossi[0]; return d25Spine(B).some(n => n.part === 'seg' && n.v === 2 && Math.hypot(n.x - B.head.gx, n.y - B.head.gy, n.h - d25Hit(B.head.h)) < n.r * 1.2); }), 'while it towers, a wound plate sits on the head\'s hitbox'); }
    if (kind === 'loom') check(await p25.evaluate(() => { const B = G.colossi[0], n = d25Spine(B)[0], o = D25.HEAD_U * 0.72; return Math.hypot(n.x + n.tx * o - B.head.gx, n.y + n.ty * o - B.head.gy, n.h + n.tz * o - d25Hit(B.head.h)) < 60; }), 'looming, the drawn mouth is on the head\'s hitbox');
    if (kind === 'arc') check(await p25.evaluate(() => { const B = G.colossi[0], n = d25Spine(B)[0], h = B.head; return Math.hypot(n.x - h.gx, n.y - h.gy) < 30 && Math.abs(n.h - d25Hit(h.h)) * V25.KZ < n.r * 1.35; }), 'arcing, the head\'s hitbox is inside the drawn head on screen');
    if (kind === 'mound') check(await p25.evaluate(() => d25Frame(G.colossi[0], {})) === false, 'd25Frame says no while it is under the ground');
  }
  // what is drawn and what can be hit: shots are fired straight at drawn plates, and just past them, in every state
  await p25.evaluate(() => { // every sprite node of the body: does a player's shot stop there, and not beside the body?
    window.__fair = () => { const B = G.colossi[0], N = d25Spine(B).slice(), p = G.player, r = { n: N.length, miss: 0, air: 0, tried: 0, bad: 0, wide: 0, crush: 0, part: 0, trunk: 0 }, px = p.x, py = p.y, b = { on: true, from: 0, vx: 0, vy: -900, pierce: false, hits: null, pen: 2, dmg: 1 };
      for (const n of N) if (![n.x, n.y, n.h, n.yaw, n.pit, n.r].every(Number.isFinite)) r.bad++;
      p.y = Math.max(...N.map(n => n.y)) + 400; // he stands in front of it
      const at = (x, sy) => { let y = sy / V25.KY; for (let i = 0; i < 12; i++) y = (sy + (groundZ(x, y) + V25.AIM_Z) * V25.KZ) / V25.KY; b.x = x; b.y = y; if (Math.abs(y * V25.KY - (groundZ(x, y) + V25.AIM_Z) * V25.KZ - sy) > 4) return -1; /* at a cliff edge no ground is drawn there: nobody can aim at it */ return d25Bullet(b, b.x, b.y); }; // the ground spot whose shot is drawn at this place on screen
      for (const n of N) { const sy = d25SY(n.y, n.h); if (n.h < n.r * 0.3 && Math.hypot(n.x - B.ex, n.y - B.ey) < D25.HOLE) continue; // still in its hole
        for (const [ox, oy] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.75]]) { const a = at(n.x + ox * n.r, sy + oy * n.r); if (a === -1) { r.cliff = (r.cliff || 0) + 1; continue; } r.tried++; if (!a) r.miss++; else if (a.role === 'trunk') r.trunk++; else r.part++; } }
      const free = (x, sy) => N.every(n => Math.hypot(x - n.x, sy - d25SY(n.y, n.h)) > n.r * 0.92 + 4) && B.parts.every(a => a.under || Math.hypot(x - a.x, sy - (a.y * V25.KY)) > a.r + 14);
      for (const n of N) for (const k of [1.25, -1.25, 1.6, -1.6]) { const x = n.x + k * n.r, sy = d25SY(n.y, n.h); if (free(x, sy)) { const a = at(x, sy); if (a && a !== -1) r.air++; } }
      for (const a of B.parts) { if (a.under) continue; if (a.wide > 60) r.wide++; if (a.r > a.r0 * 1.46) r.crush++; }
      p.x = px; p.y = py; return r; };
  });
  const STATES = ['jaws', 'maw', 'song', 'spent', 'rear', 'loom', 'erupt', 'arc', 'dive', 'wind', 'fall', 'down', 'slide', 'stagger', 'cracked'];
  for (const kind of STATES) {
    const a = await SCENE(p25, kind), f = await p25.evaluate(() => __fair()), hit = (f.part + f.trunk) / Math.max(1, f.tried);
    check(a.ready && f.n > 1 && !f.bad && hit > 0.97 && (f.cliff || 0) <= f.tried * 0.15 && f.air <= f.n * 0.1 && !f.crush, `${kind}: ${f.n} sprites, ${Math.round(hit * 100)}% of the shots at the drawn body hit (${f.part} parts, ${f.trunk} trunk), ${f.air} of the shots beside it, crush radius unchanged`);
    if (kind === 'maw') check(await p25.evaluate(() => { const B = G.colossi[0], n = d25Spine(B)[0], o = D25G.hu * 0.72, h = B.head; return B.gape && B.d25j > 0.7 && Math.hypot(n.x + n.tx * o - h.gx, n.y + n.ty * o - h.gy, n.h + n.tz * o - groundZ(B.ex, B.ey) - d25Hit(h.h)) < 40; }), 'maw: the open mouth is drawn on the hitbox a grenade has to find');
    if (kind === 'down' || kind === 'stagger') check(f.trunk === 0 && await p25.evaluate(() => { const B = G.colossi[0], N = d25Spine(B); return B.parts.every(a => a.under || N.some(n => Math.hypot(n.x - a.gx, (n.y - a.gy) * V25.KY - (n.h - groundZ(a.gx, a.gy) - d25Hit(a.h)) * V25.KZ) < n.r)); }), kind + ': every hitbox lies inside the drawn body');
    if (kind === 'cracked') check(await p25.evaluate(() => { const B = G.colossi[0], N = d25Spine(B), w = N.filter(n => n.br), up = w.find(n => n.k < 0); return w.length >= 4 && w.every(n => n.v === 2 && n.hal > 0.3) && !!up && coloArmour({ colo: B, role: 'trunk', br: true, k: 0 }, 1, 0)[2] === 'crit'; }), 'cracked: every broken plate shows a glowing wound, and a shot into one counts');
  }
  // no popping: the whole fight, cut short in ugly places, with the head never jumping
  for (const seed of [3, 5]) { await SCENE(p25, 'mound'); const jump = await p25.evaluate(seed => { window.__seed = seed; const p = G.player, B = G.colossi[0], out = { max: 0, at: '', seen: {}, cuts: 0 }; G.aliens = G.aliens.filter(a => a.colo && a.colo === B); B.broke = {}; const ids = ['arc', 'maw', 'song', 'rear', 'slam', 'song', 'slam', 'maw', 'rear', 'arc']; let last = null, ii = 0, cut = 0; Math.random = mulberry32(__seed); B.phase = 3; B.stT = 0; B.stag = 0; B.stagCd = 0;
    for (let i = 0; i < 60 * 80; i++) { if (B.state === 'hunt' && !B.atk) B.next = ids[ii % ids.length]; const was = B.state; __step(1); p.hp = 1e9; p.ragT = 0; p.x = clamp(p.x, 900, G.world.W - 900); p.y = clamp(p.y, 900, G.world.H - 900); if (was !== 'tell' && B.state === 'tell') { ii++; cut = 0; }
      if (ii > ids.length / 2 && !cut && coloSurfaced(B) && Math.random() < 0.012) { cut = 1; B.stagCd = 0; if (ii % 2) { if (bossStagger(B, 1.5, 'test')) out.cuts++; } else { BOSS_ON.worm.phase(B, 3); out.cuts++; } }
      out.seen[B.state] = 1; const N = d25Spine(B), h = N[0], q = h && h.part === 'head' ? { x: h.x, y: h.y, h: h.h, st: B.state, vis: h.h - groundZ(h.x, h.y) } : null;
      if (N.some(n => !Number.isFinite(n.x + n.y + n.h))) out.bad = B.state;
      if (q && last) { const v = Math.hypot(q.x - last.x, q.y - last.y, q.h - last.h); const wh = B.fall > 0 && B.fall < 1; if (wh) { if (v > (out.whip || 0)) { out.whip = Math.round(v); out.wat = [last.st, q.st, Math.round(last.vis), Math.round(q.vis), B.fall.toFixed(2), D25G.e, was].join(' '); } } else if (v > out.max) { out.max = Math.round(v); out.at = last.st + ' > ' + q.st + ' at ' + Math.round(last.vis) + ' fall ' + (B.fall || 0).toFixed(2); } }
      else if (last && !q && last.vis > 160) { out.gone = Math.max(out.gone || 0, Math.round(last.vis)); out.goneAt = last.st; } last = q; }
    return out; }, seed);
  check(jump.max < 190 && jump.whip < 420 && !jump.bad && !(jump.gone > 200) && Object.keys(jump.seen).length >= 9, `80 s of fight with ${jump.cuts} cut-short attacks: the head never moves more than ${jump.max} units in a step (${jump.at}; ${jump.whip} while it falls, ${jump.wat}), never vanishes in the open (${jump.gone || 0} ${jump.goneAt || ''}); states ${Object.keys(jump.seen).join(', ')}`); }
  for (const kind of ['corpse', 'corpsearc', 'corpselie']) { await SCENE(p25, kind); const r = await p25.evaluate(() => { const B = G.colossi[0], N = d25Spine(B), z = Math.max(...N.map(n => n.h - groundZ(n.x, n.y))), a = [N[0].x, N[0].y]; for (let i = 0; i < 60 * 34; i++) { __step(1); G.player.hp = 1e9; } const M = d25Spine(B); draw(1 / 60); return { z: Math.round(z), n: N.length, fell: !!B.d25fell, still: Math.round(Math.hypot(M[0].x - a[0], M[0].y - a[1])), al: M[0].al, t: B.deadT, ok: N.every(n => Number.isFinite(n.x + n.y + n.h)) }; }); check(r.ok && r.fell && r.z < 190 && r.n > 4 && r.still < 5 && r.t > 38, `${kind}: it lies on the ground (${r.z} high, ${r.n} sprites) and is still there after ${Math.round(r.t)} s`); }
  check(!asked.length && await p2d.evaluate(() => !Object.keys(PAINT.img).some(k => /^d25-/.test(k))), 'with the switch off the 2.5D worm sheets are never asked for');
  // run it for a while in each state, kill it mid-rear and let it fall, on both pages and on low graphics
  for (const page of [p25, p2d]) {
    await SCENE(page, 'mound');
    const r = await page.evaluate(() => {
      const B = G.colossi[0], p = G.player; let frames = 0, bad = 0;
      for (const gfx of ['high', 'low']) { SAVE.gfx = gfx; for (let i = 0; i < 400; i++) { __step(1); p.hp = 1e9; if (i % 4 === 0) { draw(1 / 60); frames++; } } }
      SAVE.gfx = 'high';
      B.n = 2; B.state = 'hunt'; B.stT = 0; B.x = p.x; B.y = p.y - 300;
      for (let i = 0; i < 900 && !(B.state === 'rear' && B.hold < 2); i++) { __step(1); p.hp = 1e9; }
      const st = B.state; coloDown(B, 1, 0);
      for (let i = 0; i < 200; i++) { __step(1); if (i % 5 === 0) { draw(1 / 60); frames++; } }
      for (const a of G.colossi) if (!a.dead) bad++;
      return { frames, st, dead: B.dead, bad, fell: V25.on ? !!B.d25fell : true };
    });
    check(r.dead && r.st === 'rear' && r.fell && !r.bad, `${await page.evaluate(() => V25.on ? '2.5D' : 'flat')}: ${r.frames} frames over every state, high and low graphics, then killed while rearing (it topples)`);
  }
  // the hitboxes do not change with the view: same parts, same positions (on a fresh map: in 2.5D the scenes above have broken rocks)
  const pos = async page => page.evaluate(() => { Math.random = mulberry32(3); startMission(11); G.state = 'play'; G.intro = null; const p = G.player; p.dropT = p.climbT = 0; G.t = 100; p.x = G.world.W / 2; p.y = G.world.H / 2; p.vx = p.vy = p.ragT = p.diveT = 0; G.fires.length = 0; G.nades && (G.nades.length = 0); BOSS_Z.length = 0; G.aliens.length = 0; G.colossi.length = 0; Math.random = mulberry32(3);
    const B = __g.spawnColossus('worm', p.x, p.y - 300); B.n = 0; B.state = 'hunt'; B.stT = 0; for (let i = 0; i < 160; i++) { __step(1); G.player.hp = 1e9; }
    return B.parts.map(a => [Math.round(a.x), Math.round(a.y), Math.round(a.h), a.r, a.under ? 1 : 0]).join(';'); });
  const rs = page => page.evaluate(() => { const B = G.colossi[0]; let n = 0; const r = mulberry32(5); Math.random = () => { n++; return r(); }; for (let i = 0; i < 60; i++) { const t = Math.random; if (V25.on) d25Tick(B, 1 / 60); if (Math.random !== t) return -1; } return n; });
  check(await rs(p25) === 0, 'the 2.5D tick never draws from the game\'s random stream');
  const q1 = await pos(p25), q2 = await pos(p2d); if (q1 !== q2) console.log(q1 + '\n' + q2);
  check(q1 === q2, 'the worm\'s parts (hitboxes) sit in the same places with the switch on and off');
} catch (e) {
  failures.push('crashed: ' + (e && e.message || e)); console.log('  FAIL crashed: ' + (e && e.stack || e));
}
await browser.close(); server.close();
for (const e of new Set(errors)) { console.log('  FAIL ' + e); failures.push(e); }
console.log(failures.length ? `\n${failures.length} problem(s).` : '\nAll good.');
process.exit(failures.length ? 1 : 0);
