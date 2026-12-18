// node tools/shots/clip.mjs <out-dir> <name> [act=blast|fire|grenade] [level=2] [hour=23] [weapon=rifle] [r=110] [secs=2.6]
//   [fx='{"blast":"b"}'] [w=1280] [h=720] [zoom=1.2] [pack=1] [strip=5]
// Short in-game clips for comparing effect variants: the game clock is stepped by hand (two 60 Hz steps per frame, 30 fps),
// every frame is a JPEG, ffmpeg joins them into <name>.mp4 and a <name>.jpg strip of `strip` frames. `fx=` is copied to
// window.__fxv, which effect code may read to pick a variant while variants are being compared.
import { mkdir, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { game } from '../../tests/harness.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const plain = args.filter(s => !s.includes('='));
const out = resolve(plain[0] || '/tmp/clips'), name = plain[1] || 'clip';
const W = +opt('w', 1280), H = +opt('h', 720), SECS = +opt('secs', 2.6), STRIP = +opt('strip', 5);
const sc = { act: opt('act', 'blast'), level: +opt('level', 2), hour: +opt('hour', 23), weapon: opt('weapon', 'rifle'), r: +opt('r', 110),
  zoom: +opt('zoom', 1.2), pack: opt('pack', '1') === '1', fx: JSON.parse(opt('fx', '{}')), faction: opt('faction', 'bugs') };
const tmp = join(out, '.' + name);
await mkdir(tmp, { recursive: true });
const fx = await game({ freeze: true, seed: 47, viewport: { width: W, height: H }, init: () => { localStorage.setItem('liberty.guide.seen', '1'); } });
const page = fx.page;
await page.goto(fx.url + (opt('renderer', 'gl') === '2d' ? '?canvas2d' : '?webgl'));
await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
await page.evaluate(async (sc) => {
  Math.random = mulberry32(47);
  window.__fxv = sc.fx;
  SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0;
  SAVE.difficulty = 1; SAVE.mods = []; G.wantTut = false; SAVE.tutDone = true; SAVE.diffSet = true; document.getElementById('diffPick')?.remove();
  window.__faction = sc.faction; window.__colossus = 'off';
  if (WEAPONS[sc.weapon] && PRIMARIES.includes(sc.weapon)) SAVE.primary = sc.weapon;
  GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset();
  startMission(sc.level); G.started = true; buildActive();
  G.state = 'play'; G.intro = null; G.tut = null; input.active = true;
  const p = G.player, w = G.world;
  p.dropT = 0; p.climbT = 0; p.reinforce = 0; p.hp = 1e9;
  if (WEAPONS[sc.weapon] && !PRIMARIES.includes(sc.weapon)) { p.weapons[1] = makeWeapon(sc.weapon); p.cur = 1; }
  w.hour = sc.hour; w.tod = todAt(sc.hour); w.weather = null; G.hz = null; envStart(); G.clock = 0;
  await paintLoadAll(paintBiomeOf(w), null, 120000); GT.w = null;
  p.x = w.start.x; p.y = w.start.y; pushOut(p, p.r, 4);
  if (sc.act === 'impact') { let rk = null, bd = 1e18; for (const q of w.rocks) { const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2; if (q.r >= 34 && d < bd) { bd = d; rk = q; } } if (rk) { const D = rk.r + 150; p.x = rk.x - D; p.y = rk.y + D * 40 / 260; } }
  G.aliens.length = 0; G.patrols = []; G.maxAliens = 200;
  if (sc.pack && sc.act !== 'impact') { const hot = sc.act !== 'blast', T = hot ? ['skitter', 'spitter', 'skitter', 'skitter'] : ['skitter', 'hunter', 'skitter', 'spitter', 'skitter', 'brute'], hot0 = sc.act === 'fire'; for (let i = 0; i < 9; i++) { const an = hot ? -0.75 + i * 0.17 : i * 0.7, r = hot ? 190 + (i % 3) * 55 : 60 + (i % 3) * 40; const a = spawnAlien(T[i % T.length], p.x + (hot ? 0 : 230) + Math.cos(an) * r, p.y - (hot ? 0 : 40) + Math.sin(an) * r, hot, true); if (a) { a.emerge = 0; pushOut(a, a.r, 2); if (!hot) a.ang = an + 2; } } }
  mouse.sx = VW / 2 + 260; mouse.sy = VH / 2 - 40; p.ang = Math.atan2(-40, 260);
  G.cam.x = p.x + 70; G.cam.y = p.y - 10; buildAlienGrid();
  document.getElementById('hud').style.visibility = 'hidden';
  for (const id of ['bark', 'center', 'msgs', 'tut']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
  window.__clip = (i) => { // one 30 fps frame
    const p = G.player, t = i / 30;
    for (let k = 0; k < 2; k++) {
      p.hp = 1e9; p.hurtT = 0; if (sc.act === 'blast') for (const a of G.aliens) { a.aggro = false; a.sus = 0; a.spotted = false; }
      if (sc.act === 'fire' || sc.act === 'both' || sc.act === 'impact') mouse.down = t > 0.3 && t < 1.9;
      if (sc.act === 'both' && i === 62 && k === 0) explode(p.x + 200, p.y + 40, sc.r, 300, true);
      if (sc.act === 'blast' && i === 10 && k === 0) explode(p.x + 230, p.y - 40, sc.r, 300, true);
      if (sc.act === 'grenade' && i === 4 && k === 0) throwGrenade && throwGrenade();
      simulationStep();
      G.cam.x = lerp(G.cam.x, p.x + 70, 0.1); G.cam.y = lerp(G.cam.y, p.y - 10, 0.1);
    }
    G.zoom = sc.zoom; SCALE = BASE_SCALE * G.zoom; AQ.deadline = performance.now() + 1e7;
    draw(1 / 30);
  };
  for (let i = 0; i < 20; i++) { G.zoom = sc.zoom; SCALE = BASE_SCALE * G.zoom; AQ.deadline = performance.now() + 1e7; G.t += 1 / 60; draw(1 / 60); } // ground tiles bake over a few frames
}, sc);
const N = Math.round(SECS * 30), t0 = Date.now();
for (let i = 0; i < N; i++) {
  await page.evaluate(i => window.__clip(i), i);
  await page.screenshot({ path: join(tmp, String(i).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 88 });
}
const ff = (a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
ff(['-framerate', '30', '-i', join(tmp, '%04d.jpg'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', join(out, name + '.mp4')]);
if (STRIP) { const first = sc.act === 'blast' ? 11 : 10, step = Math.max(1, Math.floor((Math.min(N, first + 36) - first) / STRIP)); ff(['-start_number', String(first), '-framerate', '30', '-i', join(tmp, '%04d.jpg'), '-vf', `select='not(mod(n\\,${step}))',scale=${Math.round(W / 2)}:-1,tile=${STRIP}x1`, '-frames:v', '1', '-q:v', '3', join(out, name + '.jpg')]); }
if (!opt('keep')) await rm(tmp, { recursive: true, force: true });
console.log(name, N, 'frames', ((Date.now() - t0) / 1000).toFixed(0) + 's');
if (fx.errors.length) console.error('PAGE ERRORS:\n' + fx.errors.join('\n'));
await fx.browser.close();
process.exit(fx.errors.length ? 1 : 0);
