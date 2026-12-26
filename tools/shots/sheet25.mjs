// Contact sheet of 2.5D things in the real game: one page load, many small stills of the same spot.
//   node tools/shots/sheet25.mjs <cases.js> <out.png> [level=5] [hour=12] [zoom=2.4] [w=400] [h=360] [cols=4] [view=25d] [renderer=gl|2d] [faction=bugs|tithe] [only=a,b]
// cases.js holds one expression: { name: (p, G, w) => { ...set the scene up around the soldier p... } }. Every case starts from a clean spot
// (no enemies, pods, turrets or vehicles), aims at p.ang and may return { x, y } = camera offset from the soldier, { zoom }, { frames }.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { game } from '../../tests/harness.mjs';
const [file, out] = process.argv.slice(2), opt = (k, d) => { const a = process.argv.find(v => v.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const W = +opt('w', 400), H = +opt('h', 360), cols = +opt('cols', 4), src = await readFile(resolve(file), 'utf8');
const fx = await game({ freeze: true, seed: 47, viewport: { width: W, height: H }, init: () => { localStorage.setItem('liberty.guide.seen', '1'); } }), page = fx.page;
await page.goto(fx.url + (opt('renderer', 'gl') === '2d' ? '?canvas2d' : '?webgl') + '&view=' + opt('view', '25d')); await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
await page.evaluate(async ({ src, level, hour, faction }) => {
  window.CASES = (0, eval)('(' + src.trim().replace(/;$/, '') + ')'); Math.random = mulberry32(47); SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0;
  SAVE.difficulty = 1; SAVE.tutDone = true; SAVE.diffSet = true; G.wantTut = false; window.__faction = faction; window.__colossus = 'off'; document.getElementById('diffPick')?.remove(); GUIDE.end(); hideScreen(); HUD.reset();
  startMission(level); G.started = true; G.state = 'play'; G.intro = null; G.tut = null; input.active = true; G.world.hour = hour; G.world.tod = todAt(hour); G.world.weather = null; G.hz = null; envStart(); WX.dens = 0; G.clock = 0;
  await paintLoadAll(paintBiomeOf(G.world), null, 110000); GT.w = null;
  if (typeof ART25 !== 'undefined') { clearTimeout(ART25.timer); ART25.w = G.world; } // nothing is let go while the sheet is made
  if (typeof PL25 !== 'undefined') { const L = []; for (const n in PL25.at) if (!/^sol-.*-[lh]$/.test(n) && !PL25.at[n].cut) L.push(...Object.values(PL25.at[n].f)); // every sheet, not only this mission's
    for (let t = 0; t < 600 && L.filter(n => !pimg(n)).length; t++) await new Promise(r => setTimeout(r, 100)); }
  document.getElementById('hud').style.display = 'none';
}, { src, level: +opt('level', 5), hour: +opt('hour', 12), faction: opt('faction', 'bugs') });
const names = (await page.evaluate(() => Object.keys(CASES))).filter(n => !opt('only') || opt('only').split(',').includes(n)), shots = [];
for (const name of names) {
  await page.evaluate(({ name, zoom }) => {
    const w = G.world, p = G.player; Object.assign(p, { x: w.start.x, y: w.start.y, vx: 0, vy: 0, dropT: 0, climbT: 0, reinforce: 0, hp: 1e9, dead: false, ang: 0.6, l25: null, diveT: 0, proneT: 0, ragT: 0, jumpT: 0, swing: 0, reloadT: 0, fireT: 0, mech: null, car: null, emp: null, pack: null, sprint: false, inv: 0, cur: 0 });
    G.aliens.length = 0; G.patrols = []; G.turrets.length = 0; G.pods.length = 0; if (G.walkers) G.walkers.length = 0; if (G.rovers) G.rovers.length = 0; if (EMP.list) EMP.list.length = 0; CM.ready = null; G.state = 'play';
    for (const q of POD_PROPS) q.on = false;
    const r = CASES[name](p, G, w) || {}, z = r.zoom || zoom, a = p.ang; let n = r.frames || 3; if (!window.__warm) { window.__warm = 1; n += 12; }
    for (let i = 0; i < n; i++) { G.zoom = z; SCALE = BASE_SCALE * z; G.cam.x = p.x + (r.x || 0); G.cam.y = p.y + (r.y == null ? -30 : r.y); mouse.sx = VW / 2 + Math.cos(a) * 170; mouse.sy = VH / 2 + Math.sin(a) * 130; p.ang = a; G.shake = 0; AQ.deadline = performance.now() + 1e7; G.t += 1 / 60; draw(1 / 60); }
  }, { name, zoom: +opt('zoom', 2.4) });
  shots.push({ name, b: (await page.screenshot({ type: 'jpeg', quality: 92 })).toString('base64') });
}
const pg = await fx.browser.newPage({ viewport: { width: W * Math.min(cols, shots.length), height: (H + 18) * Math.ceil(shots.length / cols) } });
await pg.setContent('<body style="margin:0;background:#111;display:flex;flex-wrap:wrap;font:13px sans-serif;color:#eee">' + shots.map(s => `<div style="width:${W}px;height:${H + 18}px">${s.name}<br><img style="display:block" src="data:image/jpeg;base64,${s.b}"></div>`).join(''));
await pg.screenshot({ path: out }); if (fx.errors.length) console.error('PAGE ERRORS:\n' + fx.errors.join('\n')); await fx.browser.close(); process.exit(fx.errors.length ? 1 : 0);
