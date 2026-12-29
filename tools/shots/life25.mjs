// node tools/shots/life25.mjs <out-dir> <name> [level=3] [hour=11] [weather=] [walk=east|west|north|south|none] [shoot=4] [secs=8] [skip=0] [fps=10] [at=start|edge|water] [enemies=] [off=1] [strip=6] [w=1280] [h=720] [do='js run once']
// A film of the ambient life (js/07v-life25.js): the game steps at 60 Hz, one picture every 60/fps steps; <name>.mp4 and a strip of `strip` frames.
import { mkdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { game } from '../../tests/harness.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const a = A.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; }, pl = A.filter(s => !s.includes('='));
const out = resolve(pl[0]), name = pl[1], tmp = join(out, '.' + name), fps = +opt('fps', 10), secs = +opt('secs', 8), strip = +opt('strip', 6); await mkdir(tmp, { recursive: true });
const sc = { level: +opt('level', 3), hour: +opt('hour', 11), weather: opt('weather', '') || null, walk: opt('walk', 'east'), shoot: +opt('shoot', 99), skip: +opt('skip', 0), at: opt('at', 'start'), enemies: opt('enemies', ''), off: opt('off', '') === '1', fps, code: opt('do', ''), cvs: opt('renderer', 'gl') };
const fx = await game({ freeze: true, seed: 47, viewport: { width: +opt('w', 1280), height: +opt('h', 720) }, init: () => localStorage.setItem('liberty.guide.seen', '1') }), errs = [];
await fx.page.close(); const page = await fx.open('?dev&view=25d&' + (sc.cvs === '2d' ? 'canvas2d' : 'webgl')); page.on('pageerror', e => errs.push(e.message));
await page.evaluate(async sc => {
  Math.random = mulberry32(47); SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0; GUIDE.end(); hideScreen(); document.getElementById('diffPick')?.remove(); window.__colossus = 'off';
  startMission(sc.level); G.started = true; buildActive(); G.state = 'play'; G.tut = null; const w = G.world, p = G.player, t0 = performance.now(); while (art25Waiting(w, 0.05) && performance.now() - t0 < 60000) await new Promise(r => setTimeout(r, 100));
  await paintLoadAll(paintBiomeOf(w), null, 60000); G.intro = null; p.dropT = p.climbT = p.reinforce = 0; $('hud').style.visibility = 'hidden'; w.hour = sc.hour; w.tod = todAt(sc.hour); w.weather = sc.weather; G.hz = null; envStart(); G.clock = 0;
  let x = w.start.x, y = w.start.y; if (sc.at === 'edge') { x = 60; y = w.H * 0.5; } if (sc.at === 'water') { const t = (w.terr || []).find(t => t.k === 'water'); x = t.x - t.R - 60; y = t.y; } p.x = x; p.y = y; pushOut(p, p.r, 2);
  G.aliens.length = 0; G.patrols = []; sc.enemies.split(',').filter(Boolean).forEach((t, i) => spawnAlien(t, p.x + 230 + i * 40, p.y - 120 + i * 70, true)); if (sc.off) LF25.off = true; GT.w = null; p.ang = -0.5; mouse.x = innerWidth * 0.75; mouse.y = innerHeight * 0.35;
  const dir = { east: ['KeyD'], west: ['KeyA'], north: ['KeyW'], south: ['KeyS'], none: [] }[sc.walk]; let n = 0;
  window.__f = draws => { const steps = 60 / sc.fps; for (let k = 0; k < steps; k++) { p.hp = 1e9; G.clock = 1; if (!sc.enemies) G.aliens.length = 0; const t = n++ / 60; for (const c of dir) keys[c] = true; keys.ShiftLeft = false; mouse.down = t > sc.shoot && t < sc.shoot + 0.7; simulationStep(); G.cam.x = lerp(G.cam.x, p.x, 0.2); G.cam.y = lerp(G.cam.y, p.y - 20, 0.2); if (n < 3) { G.cam.x = p.x; G.cam.y = p.y - 20; } } G.zoom = 1; SCALE = BASE_SCALE * VIEW_ZOOM; if (draws) draw(1 / sc.fps); else if (typeof life25Ground === 'function' && LF25.w === w) { life25Update(w); } };
  G.cam.x = p.x; G.cam.y = p.y - 20; G.zoom = 1; SCALE = BASE_SCALE * VIEW_ZOOM; draw(1 / 60); (0, eval)(sc.code); for (let i = 0; i < sc.skip * sc.fps; i++) __f(i < 2);
}, sc);
const N = Math.round(secs * fps); for (let i = 0; i < N; i++) { await page.evaluate(() => __f(true)); await page.screenshot({ path: `${tmp}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 90 }); }
console.log(name, await page.evaluate(() => JSON.stringify({ animals: LF25.A.filter(c => c.on).map(c => c.kind + c.st).join(' '), birds: LF25.F.filter(b => b.on).length, bits: LF25.B.filter(b => b.on).length, tracks: LF25.T.filter(t => t.t > -1e8).length, ok: LF25.ok })), errs.slice(0, 5), fx.errors.slice(0, 5));
await fx.close().catch(() => {});
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${tmp}/%04d.jpg`, '-c:v', 'libx264', '-crf', '21', '-pix_fmt', 'yuv420p', `${out}/${name}.mp4`]);
const step = Math.max(1, Math.floor(N / strip)); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${tmp}/%04d.jpg`, '-vf', `select='not(mod(n\\,${step}))',scale=960:-1,tile=2x${Math.ceil(strip / 2)}`, '-frames:v', '1', '-q:v', '3', `${out}/${name}.jpg`]);
if (opt('keep', '') !== '1') await rm(tmp, { recursive: true });
process.exit(0);
