// Stills of the 2.5D landmarks (js/07t-marks25.js) in the real game.
//   node tools/shots/marks25.mjs <out> [levels=5] [kinds=id,id] [hour=12] [at=0,150] [zoom=1] [units=1] [pre=file.js] [every=1] [w=1280] [h=720]
// One picture per kind (every=1: per landmark), the soldier `at` = x, y from it. pre = a script run before the mission starts. Prints the placement.
import { mkdirSync, readFileSync } from 'node:fs';
import { game } from '../../tests/harness.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const a = A.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; }, out = A.find(s => !s.includes('=')) || '/tmp/marks25';
mkdirSync(out, { recursive: true }); const kinds = opt('kinds', ''), at = opt('at', '0,150').split(',').map(Number), pre = opt('pre', '');
for (const lv of opt('levels', '5').split(',').map(Number)) {
  const fx = await game({ freeze: true, seed: 47, viewport: { width: +opt('w', 1280), height: +opt('h', 720) }, init: () => localStorage.setItem('liberty.guide.seen', '1') });
  try {
    await fx.page.close(); const page = await fx.open('?dev&webgl&view=25d'), errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 200)); });
    if (pre) await page.addScriptTag({ content: readFileSync(pre, 'utf8') });
    const list = await page.evaluate(async ({ lv, hour }) => {
      SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0; GUIDE.end(); hideScreen(); document.getElementById('diffPick')?.remove(); $('hud').classList.remove('hidden');
      startMission(lv); G.started = true; buildActive(); G.state = 'play'; G.tut = null; const w = G.world, p = G.player; if (hour) { w.hour = +hour; }
      const t0 = performance.now(); while (art25Waiting(w, 0.05) && performance.now() - t0 < 60000) await new Promise(r => setTimeout(r, 100));
      await paintLoadAll(paintBiomeOf(w), null, 60000); G.intro = null; p.dropT = 0; p.climbT = 0; $('hud').style.visibility = 'hidden'; G.patrols = []; return marks25List();
    }, { lv, hour: opt('hour', '') });
    console.log('== ' + lv, list.length, '\n   ' + list.join('\n   ')); const seen = new Set();
    for (let i = 0; i < list.length; i++) { const id = list[i].split(' ')[0]; if (kinds && !kinds.split(',').includes(id)) continue; if (seen.has(id) && !opt('every', '')) continue; seen.add(id);
      await page.evaluate(({ i, at, zoom, units }) => { const w = G.world, p = G.player, o = w.marks25[i], cam = () => { G.cam.x = p.x; G.cam.y = p.y - 40; G.cam.z = groundZ(p.x, p.y); G.zoom = zoom; SCALE = BASE_SCALE * VIEW_ZOOM * zoom; };
        p.x = o.x + at[0]; p.y = o.y + at[1] + (o.rk ? o.rk.r * 0.6 : 0); pushOut(p, p.r, 300); p.ang = -0.9; mouse.x = innerWidth * 0.62; mouse.y = innerHeight * 0.3; G.aliens.length = 0; cam(); GT.w = null;
        if (units) (w.faction === 'tithe' ? ['bailiff', 'shear', 'assessor', 'levy'] : ['skitter', 'hunter', 'spitter', 'brute']).forEach((t, k) => { const a = -1.7 + k * 0.45; spawnAlien(t, p.x + Math.cos(a) * (150 + k * 22), p.y + Math.sin(a) * (120 + k * 14), true); });
        for (let k = 0; k < 90; k++) { p.hp = 1e9; G.clock = 1; G.oob = false; G.oobT = 10; simulationStep(); p.x = o.x + at[0]; p.y = o.y + at[1] + (o.rk ? o.rk.r * 0.6 : 0); if (!units) G.aliens.length = 0; cam(); if (k % 6 === 5) draw(1 / 15); } for (let k = 0; k < 4; k++) { cam(); draw(1 / 60); }
      }, { i, at, zoom: +opt('zoom', 1), units: opt('units', '') });
      await page.screenshot({ path: `${out}/${String(lv).padStart(2, '0')}-${id}${opt('every', '') ? '-' + i : ''}${opt('tag', '')}.jpg`, type: 'jpeg', quality: 88 }); }
    console.log('   memory', JSON.stringify(await page.evaluate(() => art25Mem()))); if (errs.length) console.log('   ERRORS', [...new Set(errs)].slice(0, 8).join('\n          '));
  } catch (e) { console.log('   FAILED', lv, e.message.slice(0, 600)); }
  await fx.close().catch(e => console.log('   ', String(e.message).slice(0, 300)));
}
