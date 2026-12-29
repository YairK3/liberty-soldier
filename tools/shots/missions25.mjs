// node tools/shots/missions25.mjs <out-dir> [levels=1,2,...] [view=25d|top] [spots=start,nest,fort,main,extract] [root=dir] [w=1280] [h=720]
// Every mission from the same spots, stepped by hand (no real time), for checking the whole campaign in the tilted view.
// Prints per mission: graphics memory of the 2.5D sheets by part, sheets that failed, page errors.
import { mkdirSync } from 'node:fs';
import { game } from '../../tests/harness.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const a = A.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const out = A.find(s => !s.includes('=')) || '/tmp/missions25', view = opt('view', '25d'), root = opt('root', undefined), W = +opt('w', 1280), H = +opt('h', 720);
const levels = opt('levels', '1,2,3,4,5,6,7,8,9,10,11,12').split(',').map(Number), spots = opt('spots', 'start,nest,fort,main,extract').split(',');
mkdirSync(out, { recursive: true });
for (const lv of levels) {
  const fx = await game({ ...(root ? { root } : {}), freeze: true, seed: 47, viewport: { width: W, height: H }, init: () => localStorage.setItem('liberty.guide.seen', '1') });
  try {
    await fx.page.close(); const page = await fx.open('?dev&webgl' + (view === '25d' ? '&view=25d' : '')), errs = [];
    page.on('pageerror', e => errs.push(e.message)); page.on('response', r => { if (r.status() >= 400) errs.push(r.status() + ' ' + r.url().replace(/^.*?\/\/[^/]*/, '')); });
    const info = await page.evaluate(async lv => {
      SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0; GUIDE.end(); hideScreen(); document.getElementById('diffPick')?.remove(); $('hud').classList.remove('hidden');
      startMission(lv); G.started = true; buildActive(); G.state = 'play'; G.tut = null; const w = G.world, p = G.player;
      const t0 = performance.now(); if (V25.on) while (art25Waiting(w, 0.05) && performance.now() - t0 < 60000) await new Promise(r => setTimeout(r, 100));
      await paintLoadAll(paintBiomeOf(w), null, 60000); G.intro = null; p.dropT = 0; p.climbT = 0; $('hud').style.visibility = 'hidden';
      return [w.name, w.pal.deco, w.faction, w.main, G.hz && G.hz.k, w.weather, w.tod, (w.outposts || []).map(q => q.k).join('+')].join(' ');
    }, lv);
    console.log('== ' + lv, info);
    for (const s of spots) {
      const ok = await page.evaluate(s => {
        const w = G.world, p = G.player, q = (w.outposts || []).find(o => o.k === s), n = w.nests[0], m = (w.terminals || [])[0] || w.gen || w.evac || w.heart || w.camp || w.den || w.drill || w.heist || w.skygun || w.convoy;
        const at = s === 'start' ? w.start : s === 'nest' ? n : s === 'main' ? m : s === 'extract' ? w.extract : q; if (!at) return false;
        const back = s === 'start' ? 0 : s === 'fort' ? 260 : 190; p.x = at.x - back * 0.7; p.y = at.y + back * 0.8; if (typeof pushOut === 'function') pushOut(p, p.r, 2);
        const cam = () => { G.cam.x = p.x; G.cam.y = p.y - (V25.on ? 40 : 0); G.zoom = 1; SCALE = BASE_SCALE * VIEW_ZOOM; }; p.ang = -0.9; mouse.x = innerWidth * 0.62; mouse.y = innerHeight * 0.3; cam(); GT.w = null; /* bake the whole view at once */
        G.aliens.length = 0; G.patrols = []; const ts = w.faction === 'tithe' ? ['bailiff', 'bailiff', 'shear', 'assessor', 'levy', 'lien'] : ['skitter', 'skitter', 'hunter', 'spitter', 'brute', 'charger'];
        ts.forEach((t, i) => { const a = -1.5 + i * 0.5; spawnAlien(t, p.x + Math.cos(a) * (170 + i * 22), p.y + Math.sin(a) * (150 + i * 14), true); });
        for (let k = 0; k < 24; k++) { p.hp = 1e9; G.clock = 1; simulationStep(); cam(); if (k % 6 === 5) draw(1 / 15); } for (let k = 0; k < 6; k++) { cam(); draw(1 / 60); } return true;
      }, s);
      if (ok) await page.screenshot({ path: `${out}/${String(lv).padStart(2, '0')}-${s}-${view}.jpg`, type: 'jpeg', quality: 88 });
    }
    if (view === '25d') console.log('   memory', JSON.stringify(await page.evaluate(() => art25Mem())).slice(0, 700));
    if (errs.length) console.log('   ERRORS', [...new Set(errs)].slice(0, 8).join('\n          '));
  } catch (e) { console.log('   FAILED', lv, e.message.slice(0, 400)); }
  await fx.close().catch(e => console.log('   ', String(e.message).slice(0, 300)));
}
