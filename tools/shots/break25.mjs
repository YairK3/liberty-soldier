// node tools/shots/break25.mjs <out-dir> [levels=1,2,3] [hour=13] [case=rocks,fire] [w=1280] [h=720]
// Before / during / after of a firefight wrecking a spot (js/07u-break25.js): the spot with the most rocks and trees is picked by itself.
import { mkdirSync } from 'node:fs';
import { game } from '../../tests/harness.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const a = A.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const out = A.find(s => !s.includes('=')) || '/tmp/break25', W = +opt('w', 1280), H = +opt('h', 720), hour = opt('hour', null), zoom = +opt('zoom', 1);
mkdirSync(out, { recursive: true });
for (const lv of opt('levels', '1,2,3').split(',').map(Number)) {
  const fx = await game({ freeze: true, seed: 47, viewport: { width: W, height: H }, init: () => localStorage.setItem('liberty.guide.seen', '1') });
  try {
    await fx.page.close(); const page = await fx.open(opt('renderer', 'gl') === '2d' ? '?dev&canvas2d&view=25d' : '?dev&webgl&view=25d');
    for (const kase of opt('case', 'rocks,fire').split(',')) {
      const info = await page.evaluate(async ({ lv, hour, kase, zoom }) => {
        SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0; GUIDE.end(); hideScreen(); document.getElementById('diffPick')?.remove(); $('hud').classList.remove('hidden');
        startMission(lv); G.started = true; buildActive(); G.state = 'play'; G.tut = null; const w = G.world, p = G.player;
        const t0 = performance.now(); while (art25Waiting(w, 0.05) && performance.now() - t0 < 60000) await new Promise(r => setTimeout(r, 100));
        await paintLoadAll(paintBiomeOf(w), null, 60000); G.intro = null; p.dropT = 0; p.climbT = 0; $('hud').style.visibility = 'hidden'; drawMarkers = () => {}; drawStealth = () => {}; drawCrosshair = () => {}; w.weather = null; G.hz = null; w.hazard = null;
        if (hour) { w.hour = +hour; w.tod = todAt(+hour); } envStart();
        const D = t25Deco(w), H = w.hv25 ? w.hv25.plants : []; let best = null, bs = -1;
        for (const r of w.rocks) { if (r.mark25 || r.r > 60 || r.r < 27) continue; if (r.x < 500 || r.y < 400 || r.x > w.W - 500 || r.y > w.H - 400) continue;
          const near = L => L.filter(o => Math.hypot(o.x - r.x, (o.y - r.y) * 1.3) < 260 && o.x !== undefined);
          let s = Math.min(3, near(w.rocks).filter(o => !o.mark25).length) * 2 + Math.min(6, near(D.trees).length * (kase === 'fire' ? 2 : 1)) + Math.min(4, near(H).length * 0.2); if (kase === 'ice') s += t25Skin(w, r).n === 'fr-ice' ? 20 : 0; if (kase === 'column') s += /column|spire/.test(t25Skin(w, r).n) ? 20 : 0; if (kase === 'lava') { let d = 1e9; for (const c of w.cracks) for (const l of c.lines) for (let k = 0; k < l.length; k += 2) d = Math.min(d, Math.hypot(l[k] - r.x, l[k + 1] - r.y)); s += d < 160 ? 20 : 0; }
          if (s > bs) { bs = s; best = r; } }
        const c = window.SPOT = { x: best.x, y: best.y }; p.x = c.x - 170; p.y = c.y + 120; pushOut(p, p.r, 4); p.h25x = null;
        window.BRKCAM = () => { AQ.deadline = performance.now() + 1e7; G.aliens.length = 0; G.patrols = []; p.hp = 1e9; G.clock = 1; G.cam.x = c.x; G.cam.y = c.y - 20; G.zoom = zoom; SCALE = BASE_SCALE * VIEW_ZOOM * zoom; G.shake = 0; G.state = 'play'; };
        window.RUN = async (s, ev = 4) => { const n = Math.round(s * 60); for (let i = 0; i < n; i++) { BRKCAM(); simulationStep(); BRKCAM(); if (i % ev === ev - 1 || i > n - 4) { draw(1 / 15); ctx.gl && ctx.gl.finish && ctx.gl.finish(); if (i % 20 < ev) await new Promise(r => setTimeout(r, 0)); } } };
        BRKCAM(); GT.w = null; await RUN(0.5); for (let i = 0; i < 8; i++) draw(1 / 60);
        window.SETTLE = async () => { GT.w = null; for (let i = 0; i < 12; i++) { BRKCAM(); draw(1 / 60); await new Promise(r => setTimeout(r, 0)); let q = false; for (const t of GT.map.values()) if ((t.stale || t.pend) && t.used === GT.frame) { q = true; break; } if (!q && !GT.job && i > 3) break; } };
        window.NEAR25 = (L, r) => L.filter(o => Math.hypot(o.x - c.x, (o.y - c.y) * 1.3) < r);
        return [w.name, w.pal.deco, best.r | 0, t25Skin(w, best).n, 'rocks ' + w.rocks.length, 'trees near ' + NEAR25(D.trees, 260).length].join(' ');
      }, { lv, hour, kase, zoom });
      console.log(lv, kase, info); const shot = n => page.screenshot({ path: `${out}/${lv}-${kase}-${n}.jpg`, type: 'jpeg', quality: 90, timeout: 120000 });
      await shot('0'); const step = (f, a) => page.evaluate(f, a);
      if (kase === 'fire') {
        await step(() => { const T = NEAR25(t25Deco(G.world).trees, 260), o = T[0] || SPOT; for (const t of [o, T[1] || SPOT]) G.fires.push({ x: t.x + 14, y: t.y + 10, r: 80, life: 8, max: 8 }); return RUN(1.5); }); await shot('1');
        await step(() => RUN(2.5)); await shot('2'); await step(async () => { await RUN(9, 12); G.fires.length = 0; await RUN(3, 12); await SETTLE(); }); await shot('3');
      } else {
        await step(() => { explode(SPOT.x - 34, SPOT.y + 24, 70, 200, true); return RUN(0.12); }); await shot('1');
        await step(() => RUN(1.6)); await shot('2');
        await step(() => { explode(SPOT.x + 16, SPOT.y + 8, 110, 400, true); for (const r of NEAR25(G.world.rocks, 260).slice(0, 3)) { explode(r.x - r.r, r.y + 6, 95, 300, true); } return RUN(0.35); }); await shot('3');
        await step(() => RUN(0.5)); await shot('4'); await step(async () => { await RUN(6, 12); await SETTLE(); }); await shot('5');
      }
      console.log('   ', await step(() => { const B = G.world.brk25; return JSON.stringify(B ? { gone: B.gone.length, done: B.done.length, falls: B.falls.length, litter: B.added, batch: B.batch.length, live: BRK25.P.filter(p => p.on).length, st: B.st.size } : null); }));
    }
  } catch (e) { console.log('   FAILED', lv, e.message.slice(0, 600)); }
  if (fx.errors.length) console.log('ERRORS', [...new Set(fx.errors)].slice(0, 5).join('\n')); await fx.close().catch(e => console.log(String(e.message).slice(0, 200)));
}
