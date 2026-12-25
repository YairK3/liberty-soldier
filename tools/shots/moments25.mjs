// The big moments of the 2.5D view through the real camera (js/09b-*): node tools/shots/moments25.mjs <out-dir> [drop,boss,heron,jet] [w=1600] [h=900] [renderer=2d] [every=n]
// Steps the real simulation and director camera. Without every= it saves the listed instants; every=3 saves each third step (20 fps) for a clip.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { game } from '../../tests/harness.mjs';
const args = process.argv.slice(2), opt = (k, d) => { const a = args.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; }, plain = args.filter(a => !a.includes('='));
const out = plain[0] || '/tmp/moments', W = +opt('w', 1600), H = +opt('h', 900), every = +opt('every', 0);
// [first step, last step] of the clip and the instants worth a still
const S = { drop: [10, 260, [30, 110, 150, 175]], boss: [90, 470, [170, 200, 270, 360, 430]], arc: [90, 420, [150, 190, 240, 300]], heron: [0, 420, [60, 170, 230, 300]], jet: [0, 110, [8, 16, 24, 34]] };
await mkdir(out, { recursive: true });
const fx = await game({ freeze: true, seed: 47, viewport: { width: W, height: H }, init: () => localStorage.setItem('liberty.guide.seen', '1') });
await fx.page.close();
const page = await fx.open('?view=25d&' + (opt('renderer', 'gl') === '2d' ? 'canvas2d' : 'webgl'));
for (const name of (plain[1] || Object.keys(S).join(',')).split(',')) {
  const [a, z, still] = S[name];
  await page.evaluate(async name => {
    const boss = name === 'boss' || name === 'arc', lv = boss ? 11 : 5; window.__colossus = 'off';
    SAVE.diffSet = true; SAVE.gfx = 'high'; SAVE.level = SAVE.best = lv; startMission(lv); G.wantTut = false; deploy(); document.querySelectorAll('#diffPick').forEach(e => e.remove());
    const w = G.world, p = G.player; G.aliens.length = 0; G.patrols = []; w.weather = null; WX.dens = 0;
    if (name !== 'drop') { G.intro = null; p.dropT = 0; }
    if (boss) { p.x = w.W * 0.5; p.y = w.H * 0.5; const B = __g.spawnColossus('worm', p.x + (name === 'arc' ? -330 : 120), p.y - (name === 'arc' ? 60 : 330)); B.n = name === 'arc' ? 0 : 2; B.stT = 0.4; window.__pin = [p.x, p.y]; for (let i = 0; i < 100 && !d25Ready(); i++) await new Promise(r => setTimeout(r, 100)); } else window.__pin = null;
    if (name === 'heron') { p.x = w.extract.x + 150; p.y = w.extract.y + 120; for (const n of w.nests) n.dead = true; G.phase = 'exfil'; startExtraction(); G.extractT = 7; window.__pin = [p.x, p.y]; }
    if (name === 'jet') { const c = CALLIN_BY_ID.airstrike || CALLINS.find(c => c.falcon); triggerCallin({ c, x: p.x + 190, y: p.y - 70, ang: 0, ang0: 0 }); }
    mouse.sx = VW * 0.56; mouse.sy = VH * 0.45; G.cam.x = p.x; G.cam.y = p.y; window.__n = 0; // sheets a scene uses arrive while it plays
    window.__to = n => { while (window.__n < n) { window.__n++; p.hp = 100; p.dead = false; if (window.__pin) { p.x = window.__pin[0]; p.y = window.__pin[1]; p.ragT = 0; } simulationStep(); camFollow(1 / 60); G.shake = Math.max(0, G.shake - 0.5); } updateHUD(1 / 60); };
    __to(3); draw(1 / 60);
  }, name);
  await page.waitForTimeout(1500); await page.evaluate(() => { for (let i = 0; i < 6; i++) draw(1 / 60); }); await page.waitForTimeout(500);
  const at = every ? Array.from({ length: Math.floor((z - a) / every) }, (_, i) => a + i * every) : still;
  for (let i = 0; i < at.length; i++) {
    await page.evaluate(({ n, k }) => { __to(n); for (let j = 0; j < k; j++) draw(1 / 60); }, { n: at[i], k: every ? 1 : 12 });
    await writeFile(join(out, name + '-' + String(every ? i : at[i]).padStart(4, '0') + '.jpg'), await page.screenshot({ type: 'jpeg', quality: 90 }));
  }
  console.log(name, at.length);
}
await fx.close();
