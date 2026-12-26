// The big moments of the 2.5D view through the real camera (js/09b-*): node tools/shots/moments25.mjs <out-dir> [drop,boss,arc,heron,jet,esc,escdie,escback] [w=1600] [h=900] [renderer=2d] [every=n] [level=n] [faction=bugs|tithe] [at=40,80]
// level= plays them on another planet (1 hive, 2 ash, 3 frost, 4 hive ...; even levels are Tithe unless faction= says otherwise); at= replaces the listed instants.
// Ground tiles still being baked are finished before each picture (a real GPU does that in passing), and the hurt and bile washes are kept off.
// Steps the real simulation and director camera. Without every= it saves the listed instants; every=3 saves each third step (20 fps) for a clip.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { game } from '../../tests/harness.mjs';
const args = process.argv.slice(2), opt = (k, d) => { const a = args.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; }, plain = args.filter(a => !a.includes('='));
const out = plain[0] || '/tmp/moments', W = +opt('w', 1600), H = +opt('h', 900), every = +opt('every', 0), level = +opt('level', 0), faction = opt('faction', ''), pick = opt('at', '');
// [first step, last step] of the clip and the instants worth a still
const S = { drop: [10, 260, [30, 110, 150, 175]], boss: [90, 470, [170, 200, 270, 360, 430]], arc: [90, 420, [150, 190, 240, 300]], heron: [0, 420, [60, 170, 230, 300]], jet: [0, 110, [8, 16, 24, 34]],
  esc: [20, 560, [110, 330, 470]], escdie: [40, 420, [120, 170, 200, 330]], escback: [60, 300, [120]] }; // the Escheat: wakes and walks at you, opens its belly; dies; from behind
await mkdir(out, { recursive: true });
const fx = await game({ freeze: true, seed: 47, viewport: { width: W, height: H }, init: () => localStorage.setItem('liberty.guide.seen', '1') });
await fx.page.close();
const page = await fx.open('?view=25d&' + (opt('renderer', 'gl') === '2d' ? 'canvas2d' : 'webgl'));
for (const name of (plain[1] || Object.keys(S).join(',')).split(',')) {
  const [a, z, still] = S[name];
  await page.evaluate(async ({ name, level, faction, clip }) => {
    window.__clip = clip; // a clip bakes only the ground in view that is still missing: many times faster
    const boss = name === 'boss' || name === 'arc', esc = name.startsWith('esc'), lv = level || (boss ? 11 : esc ? 12 : 5); window.__colossus = 'off'; if (faction) window.__faction = faction;
    SAVE.diffSet = true; SAVE.gfx = 'high'; SAVE.level = SAVE.best = lv; startMission(lv); G.wantTut = false; deploy(); document.querySelectorAll('#diffPick').forEach(e => e.remove());
    const w = G.world, p = G.player; G.aliens.length = 0; G.patrols = []; w.weather = null; WX.dens = 0;
    if (name !== 'drop') { G.intro = null; p.dropT = 0; }
    if (boss) { p.x = w.W * 0.5; p.y = w.H * 0.5; const B = __g.spawnColossus('worm', p.x + (name === 'arc' ? -330 : 120), p.y - (name === 'arc' ? 60 : 330)); B.n = name === 'arc' ? 0 : 2; B.stT = 0.4; window.__pin = [p.x, p.y]; for (let i = 0; i < 100 && !d25Ready(); i++) await new Promise(r => setTimeout(r, 100)); } else window.__pin = null;
    if (esc) { p.x = w.W * 0.5; p.y = w.H * 0.5; const B = __g.spawnColossus('foundry', p.x + (name === 'escdie' ? -330 : 70), p.y - (name === 'esc' ? 520 : 330)); window.__pin = [p.x, p.y]; B.ang = name === 'escback' ? -1.3 : 1.5; B.dropT = name === 'esc' ? 5.5 : 99;
      for (let i = 0; i < 4; i++) { const h = foundryFootHome(B, i); Object.assign(B.feet[i], { x: h.x, y: h.y, fx: h.x, fy: h.y, tx: h.x, ty: h.y, t: 0 }); } coloPlace(B, 0); buildAlienGrid();
      if (name === 'escback') B.gunT = 99; window.__at = name === 'escdie' ? { 100: () => coloDown(B, -1, 0) } : {}; for (let i = 0; i < 300 && !e25Ready(); i++) await new Promise(r => setTimeout(r, 100)); } else window.__at = {};
    if (name === 'heron') { p.x = w.extract.x + 150; p.y = w.extract.y + 120; for (const n of w.nests) n.dead = true; G.phase = 'exfil'; startExtraction(); G.extractT = 7; window.__pin = [p.x, p.y]; }
    if (name === 'jet') { const c = CALLIN_BY_ID.airstrike || CALLINS.find(c => c.falcon); triggerCallin({ c, x: p.x + 190, y: p.y - 70, ang: 0, ang0: 0 }); }
    mouse.sx = VW * 0.56; mouse.sy = VH * 0.45; G.cam.x = p.x; G.cam.y = p.y; window.__n = 0; // sheets a scene uses arrive while it plays
    window.__clean = () => { if (G.stat) for (const k in G.stat) G.stat[k] = 0; G.player.hurtT = 0; };
    window.__to = n => { while (window.__n < n) { window.__n++; if (window.__at[window.__n]) window.__at[window.__n](); p.hp = 100; p.dead = false; if (window.__pin) { p.x = window.__pin[0]; p.y = window.__pin[1]; p.ragT = 0; } simulationStep(); camFollow(1 / 60); G.shake = Math.max(0, G.shake - 0.5); } updateHUD(1 / 60); };
    if (!window.__bake) { const f = drawGround; let args; window.drawGround = function (...a) { args = a; return f.apply(this, a); };
      window.__bake = () => { // finish every tile in view
        const now = performance.now, dl = AQ.deadline; performance.now = () => 0; AQ.deadline = window.__clip ? -1 : 1; ctx.save(); G.world && draw(1 / 600);
        for (let i = 0; i < 400; i++) { const n = GT.map.size; f(...args); if (!GT.job && GT.map.size === n && (window.__clip || ![...GT.map.values()].some(t => t.stale && t.used === GT.frame))) break; }
        ctx.restore(); performance.now = now; AQ.deadline = dl; }; }
    for (let i = 0; i < 300 && dropWaiting(G.world, 0.05); i++) await new Promise(r => setTimeout(r, 50)); // as the game does
    __to(3); draw(1 / 60);
  }, { name, level, faction, clip: every > 0 });
  await page.waitForTimeout(1500); await page.evaluate(() => { for (let i = 0; i < 6; i++) draw(1 / 60); }); await page.waitForTimeout(500);
  const at = every ? Array.from({ length: Math.floor((z - a) / every) }, (_, i) => a + i * every) : pick ? pick.split(',').map(Number) : still;
  for (let i = 0; i < at.length; i++) {
    await page.evaluate(({ n, k }) => { __to(n); __clean(); for (let j = 1; j < k; j++) draw(1 / 60); __bake(); draw(1 / 60); }, { n: at[i], k: every ? 1 : 12 });
    await writeFile(join(out, name + '-' + String(every ? i : at[i]).padStart(4, '0') + '.jpg'), await page.screenshot({ type: 'jpeg', quality: 90, timeout: 180000 }));
  }
  console.log(name, at.length);
}
await fx.close();
