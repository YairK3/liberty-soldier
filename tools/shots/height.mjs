// node tools/shots/height.mjs [out-dir] [scene,...] [view=25d] [level=5]
// Stills of the 2.5D height rules on the ash planet (level 5, or another): plateau, air burst with flying bodies, dug crater, pile, grenade arc, tumble = every kind of body in the air without the fire and smoke.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { game } from '../../tests/harness.mjs';
const args = process.argv.slice(2), plain = args.filter(a => !a.includes('=')), out = resolve(plain[0] || '/tmp/height');
const only = plain[1] ? plain[1].split(',') : ['plateau', 'bodies', 'crater', 'pile', 'arc'];
await mkdir(out, { recursive: true });
const fx = await game({ freeze: true, viewport: { width: 1280, height: 720 }, init: () => { localStorage.setItem('liberty.guide.seen', '1'); window.__25d = true; window.__faction = 'bugs'; window.__colossus = 'off'; } });
const ctx = await fx.browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
await ctx.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
await ctx.addInitScript(() => {
  localStorage.setItem('liberty.guide.seen', '1'); window.__25d = true; window.__faction = 'bugs'; window.__colossus = 'off';
  const raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = fn => fn.name === 'frame' || fn.name === 'capped' ? 0 : raf(fn);
});
const page = await ctx.newPage(); page.on('pageerror', e => { fx.errors.push(e.message); console.error(e); });
const view = args.find(a => a.startsWith('view='));
await page.goto(fx.url + '?webgl' + (view ? '&' + view : '')); await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
for (const name of only) {
  await page.evaluate(async ([name, level]) => {
    Math.random = mulberry32(47); const S = 1 / 60;
    SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0;
    SAVE.difficulty = 1; SAVE.tutDone = SAVE.diffSet = true; G.wantTut = false; document.getElementById('diffPick')?.remove();
    GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset();
    startMission(level); G.started = true; buildActive(); G.state = 'play'; G.intro = null; G.tut = null; input.active = true;
    const p = G.player, w = G.world, hf = w.h25; p.dropT = p.climbT = 0; p.reinforce = 0; w.hour = 13; w.tod = todAt(13); w.weather = null; G.hz = null; envStart();
    await paintLoadAll(paintBiomeOf(w), null, 120000); GT.w = null; G.aliens.length = 0; G.patrols = []; G.maxAliens = 200;
    const at = (x, y) => { p.x = x; p.y = y; p.h25x = null; pushOut(p, p.r, 4); G.cam.x = p.x; G.cam.y = p.y; G.cam.z = h25At(p.x, p.y); };
    const bug = (t, x, y, aggro) => { const a = spawnAlien(t, x, y, aggro, true); if (a) { a.emerge = 0; a.dropIn = 0; } return a; };
    const step = (n, cb) => { for (let i = 0; i < n; i++) { p.hp = 100; if (cb) cb(i); simulationStep(); } };
    const look = (x, y) => { mouse.sx = w2sx(x); mouse.sy = w2sy(y, groundZ(x, y)); };
    const c = hf.cliffs.slice().sort((a, b) => b.R - a.R)[0], r = hf.ramps.find(r => r.top === c);
    // open flat ground for the blast scenes
    let F = null; for (const gap of [330, 240, 170]) for (let x = 500; x < 3100 && !F; x += 60) for (let y = 500; y < 3100 && !F; y += 60) { let ok = h25CanDig(x, y, 150) && ![...w.pools, ...w.maws, ...w.pois, ...w.outposts].some(q => d2(q.x, q.y, x, y) < gap ** 2); for (let k = 0; k < 24 && ok; k++) for (const R of [60, 140, 230]) { const q = k / 24 * TAU, X = x + Math.cos(q) * R, Y = y + Math.sin(q) * R; if (rockHit(X, Y, 10) || Math.abs(h25At(X, Y)) > 6) ok = false; } if (ok) F = { x, y }; }
    G.zoom = 1.2; SCALE = BASE_SCALE * G.zoom; let z = 1.2, cx, cy;
    if (name === 'plateau') { // on top near a ramp: bugs come up it, the rest go round
      const ix = Math.cos(r.ang), iy = Math.sin(r.ang); at(r.ex + ix * 90, r.ey + iy * 90);
      for (let i = 0; i < 16; i++) bug(['skitter', 'hunter', 'skitter', 'spitter', 'brute'][i % 5], r.ox - ix * 60 + rand(-110, 110), r.oy - iy * 60 + rand(-110, 110), true);
      step(95, i => { look(r.ox, r.oy); mouse.down = i > 60; }); mouse.down = false; cx = r.ex; cy = r.ey; z = 1.05;
    } else if (name === 'arc') { // grenades thrown up onto the plateau, frozen along their arc
      const ix = Math.cos(r.ang + 2.2), iy = Math.sin(r.ang + 2.2); let e = 0; while (h25PtInPoly(c.x + ix * e, c.y + iy * e, c.pts)) e += 4;
      at(c.x + ix * (e + 130), c.y + iy * (e + 130)); const T = [c.x + ix * (e - 80), c.y + iy * (e - 80)]; for (let i = 0; i < 6; i++) bug('skitter', T[0] + rand(-50, 50), T[1] + rand(-50, 50), false);
      p.nades = 9; step(28, i => { look(...T); if (i % 6 === 0) throwGrenade(); }); cx = c.x + ix * (e + 20); cy = c.y + iy * (e + 20);
    } else {
      at(F.x - 190, F.y + 60); G.wind.x = 0;
      for (let i = 0; i < (name === 'tumble' ? 18 : 26); i++) { const q = i * 2.4, R = 16 + 11 * Math.sqrt(i) * 1.6; const a = bug(name === 'tumble' ? ['skitter', 'brute', 'hunter', 'spitter', 'charger', 'spewer', 'skitter'][i % 7] : ['skitter', 'skitter', 'hunter', 'spitter'][i % 4], F.x + Math.cos(q) * R, F.y + Math.sin(q) * R, false); if (a) a.stun = 3; }
      step(4, () => look(F.x, F.y));
      if (name === 'bodies') { fx2Kind('b'); explode(F.x, F.y, 125, 420, true); step(26); }
      if (name === 'tumble') { fx2Kind('b'); for (let k = 0; k < 7; k++) spawnAlien('flyer', F.x - 80 + k * 28, F.y - 30, true, true); for (const a of G.aliens) a.hp = 1; buildAlienGrid(); explode(F.x, F.y, 125, 2000, true); if (typeof fx25Clear === 'function') fx25Clear(); for (const q of PARTS) q.life = 0; if (typeof fx2Clear === 'function') fx2Clear(); step(18); z = 1.9; } // the bodies without the fire and smoke
      if (name === 'crater') { for (const [dx, dy] of [[0, 0], [95, -50], [-40, 90]]) { fx2Kind('b'); explode(F.x + dx, F.y + dy, 125, 420, true); } at(F.x, F.y); step(300); look(F.x + 200, F.y); }
      if (name === 'pile') { G.aliens.length = 0; for (let k = 0; k < 3; k++) { for (let i = 0; i < 6; i++) { const a = bug(i % 3 ? 'skitter' : 'hunter', F.x + rand(-26, 26), F.y + rand(-26, 26), true); if (a) { a.stun = 2; } } buildAlienGrid(); for (const a of G.aliens.slice()) if (a.hp > 0) damageAlien(a, 9999, rand(-60, 60), rand(-60, 60), false, 5); step(50); } step(240); z = 2.4; }
      cx = F.x; cy = F.y;
    }
    G.shake = 0; G.kick.x = G.kick.y = 0; G.stop = 0;
    for (let i = 0; i < 14; i++) { G.zoom = z; SCALE = BASE_SCALE * z; G.cam.x = cx; G.cam.y = cy; G.cam.z = h25At(p.x, p.y); AQ.deadline = performance.now() + 1e7; draw(name === 'bodies' ? 1 / 60 : 0.1); }
    $('hud').style.visibility = 'hidden'; for (const id of ['bark', 'center', 'msgs', 'tut']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
  }, [name, +(args.find(a => a.startsWith('level=')) || '=5').split('=')[1]]);
  await page.screenshot({ path: join(out, name + '.png'), timeout: 120000 }); console.log(name);
}
await fx.close();
