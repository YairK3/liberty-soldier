// node tools/25d/game.mjs <out-dir> [scene,...] [level=5] [view=25d] [w=1280] [h=720]
// Stills of the 2.5D light and effects in the real game on software WebGL, with the clock stepped by hand. A scene sets the
// ground up (`go`, run in the page) and is photographed after `at` seconds; at may be a list.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { game } from '../../tests/harness.mjs';
const args = process.argv.slice(2), opt = (k, d) => (args.find(s => s.startsWith(k + '=')) || '=' + d).split('=')[1], plain = args.filter(s => !s.includes('='));
const out = resolve(plain[0] || '/tmp/game25'), only = plain[1] && plain[1].split(',');
const SCENES = {
  blast: { hour: 13, at: [0.06, 0.25, 0.9], go: () => { fx2Kind('a'); explode(G.player.x + 190, G.player.y - 60, 95, 40, true); } },
  shell: { hour: 18.8, at: [0.1, 0.4], go: () => { fx2Kind('b'); explode(G.player.x + 200, G.player.y - 90, 130, 40, true); } },
  fire: { hour: 23, at: [1.2], go: () => { const p = G.player; for (let i = 0; i < 4; i++) G.fires.push({ x: p.x + 90 + i * 70, y: p.y - 110 + i * 12, r: 48, life: 9 }); } },
  gun: { hour: 23, at: [0.5], fire: true, go: () => {} },
  laser: { hour: 21, at: [1.2], go: () => { G.lasers.push({ x: G.player.x + 170, y: G.player.y - 80, life: 8 }); } },
  strike: { hour: 15, at: [0.12], go: () => { const p = G.player; for (let i = 0; i < 4; i++) G.strikes.push({ x: p.x + 60 + i * 80, y: p.y - 110 + (i % 2) * 60, r: i === 1 ? 150 : 70, dmg: 10, t: 0.2 + i * 0.05, warn: true }); G.beams.push({ x: p.x - 150, y: p.y - 60, t: 0, max: 0.5, w: 22 }); } },
  storm: { hour: 15, weather: 'ashstorm', at: [0.8], go: () => { WX.on = 20; WX.gust = 1; } },
  drop: { hour: 13, at: [0.7], go: () => { G.player.dropT = 1.1; G.player.reinforce = 1; } },
};
await mkdir(out, { recursive: true });
const fx = await game({ ...(opt('root', '') && { root: resolve(opt('root', '')) }), freeze: true, seed: 47, viewport: { width: +opt('w', 1280), height: +opt('h', 720) }, init: () => localStorage.setItem('liberty.guide.seen', '1') }), page = fx.page;
await page.goto(fx.url + '?webgl&view=' + opt('view', '25d')); await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
for (const [name, sc] of Object.entries(SCENES)) {
  if (only && !only.includes(name)) continue;
  await page.evaluate(async ({ sc, level, go }) => {
    Math.random = mulberry32(47); SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0;
    SAVE.difficulty = 1; G.wantTut = false; SAVE.tutDone = true; SAVE.diffSet = true; window.__faction = 'bugs'; window.__colossus = 'off';
    document.getElementById('diffPick')?.remove(); GUIDE.end(); hideScreen(); $('hud').classList.add('hidden');
    startMission(level); G.started = true; buildActive(); G.state = 'play'; G.intro = null; G.tut = null; input.active = true;
    const p = G.player, w = G.world; p.dropT = p.climbT = p.reinforce = 0; p.hp = 1e9;
    w.hour = sc.hour; w.tod = todAt(sc.hour); w.weather = sc.weather || null; G.hz = null; envStart(); WX.dens = w.weather ? 1 : 0; G.clock = 0;
    await paintLoadAll(paintBiomeOf(w), null, 120000); GT.w = null; G.aliens.length = 0; G.patrols = []; G.cam.x = p.x + 60; G.cam.y = p.y - 40;
    ['skitter', 'hunter', 'brute', 'skitter', 'charger', 'spitter', 'skitter'].forEach((t, i) => { const a = spawnAlien(t, p.x + 90 + i * 50, p.y - 160 + (i * 71) % 190, true, true); if (a) { a.emerge = 0; a.hp = 1e6; } });
    mouse.sx = VW / 2 + 260; mouse.sy = VH / 2 - 60; p.ang = -0.25; buildAlienGrid(); G.zoom = VIEW_ZOOM; SCALE = BASE_SCALE * G.zoom;
    window.__step = (t, fire) => { for (let i = 0, n = Math.round(t / STEP); i < n; i++) { p.hp = 1e9; mouse.down = fire; simulationStep(); if (G.state !== 'play') G.state = 'play'; } };
    for (let i = 0; i < 10; i++) { AQ.deadline = performance.now() + 1e7; draw(1 / 60); }
    (0, eval)('(' + go + ')')();
  }, { sc: { ...sc, go: 0 }, level: +opt('level', 5), go: String(sc.go) });
  let t = 0;
  for (const at of sc.at) {
    const r = await page.evaluate(([dt, fire]) => { __step(dt, fire); G.shake = 0; G.kick.x = G.kick.y = 0; G.flash = 0; const s = performance.now(); draw(1 / 60); return { ms: Math.round(performance.now() - s), ...(typeof g25On === 'function' && { n: FX25.n, on: g25On(), lights: LIT25.n }) }; }, [at - t, !!sc.fire]); t = at;
    await page.screenshot({ path: join(out, name + '-' + at + '.jpg'), quality: 88, type: 'jpeg' }); console.log(name, at, JSON.stringify(r));
  }
}
if (fx.errors.length) console.error('PAGE ERRORS:\n' + fx.errors.join('\n'));
await fx.browser.close(); process.exit(fx.errors.length ? 1 : 0);
