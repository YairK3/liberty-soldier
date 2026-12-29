// Stills of the extractions (js/06g-exits.js) and the drill: node tools/shots/exits.mjs <out-dir> [ids=burn,flak,laststand,wounded,drill] [view=25d] [w=1280]
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { game } from '../../tests/harness.mjs';
const out = resolve(process.argv[2] || '/tmp/exits'), A = Object.fromEntries(process.argv.slice(3).map(a => a.split('='))), W = +(A.w || 1280); await mkdir(out, { recursive: true });
const LV = { burn: 3, flak: 4, laststand: 9, wounded: 10, waveoff: 7, drill: 9 }, SEC = { burn: 24, flak: 3, laststand: 40, wounded: 63, waveoff: 34, drill: 30 };
const g = await game({ freeze: true, viewport: { width: W, height: Math.round(W * 9 / 16) }, init: () => { localStorage.setItem('liberty.guide.seen', '1'); } });
const page = await g.open('?webgl' + (A.view ? '&view=' + A.view : ''));
for (const id of (A.ids || 'burn,flak,laststand,wounded,drill').split(',')) {
  const info = await page.evaluate(async ([id, L, sec]) => {
    Math.random = mulberry32(47); SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0; SAVE.difficulty = 1; SAVE.tutDone = SAVE.diffSet = true; G.wantTut = false; document.getElementById('diffPick')?.remove(); GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset();
    if (id !== 'drill') CAMP_PLAN[L - 1].exit = id; SAVE.level = L; startMission(L); G.started = true; buildActive(); G.state = 'play'; G.intro = null; G.tut = null; input.active = true; EV.slots = 0;
    const p = G.player, w = G.world, D = w.drill; p.dropT = p.climbT = p.reinforce = 0; await paintLoadAll(paintBiomeOf(w), null, 90000); GT.w = null;
    let look = w.extract; const at = (x, y) => { p.x = x; p.y = y; p.h25x = null; pushOut(p, p.r, 4); };
    const step = (s, cb) => { for (let i = 0; i < s * 60; i++) { p.hp = 100; if (cb && cb() === true) return; const f = nearestAlien(p.x, p.y, 420); mouse.sx = w2sx(f ? f.x : look.x); mouse.sy = w2sy(f ? f.y : look.y, groundZ(p.x, p.y)); mouse.down = !!f; simulationStep(); G.cam.x = p.x; G.cam.y = p.y; G.cam.z = groundZ(p.x, p.y); } };
    if (id === 'drill') { look = D; at(D.x + 60, D.y + 70); step(0.3); interact(); step(sec, () => { at(D.x + 95, D.y + 85); }); }
    else {
      __g.win(); at(w.extract.x + 40, w.extract.y + 80); step(0.3); startExtraction();
      if (id === 'flak') { look = exFlak()[0]; const a = Math.atan2(w.extract.y - look.y, w.extract.x - look.x); at(look.x + Math.cos(a) * 170, look.y + Math.sin(a) * 170); step(sec); }
      else step(sec, () => { if (id === 'burn') { const e = w.extract, l = Math.hypot(e.x - p.x, e.y - p.y); look = { x: p.x + EX.u.x * 200, y: p.y + EX.u.y * 200 }; if (exDepth(p.x, p.y) < EX.F + 150 && l > 60) at(p.x + (e.x - p.x) / l * 5, p.y + (e.y - p.y) / l * 5); if (EX.u && G.extractT < 12) return true; } if (id === 'wounded' && G.shuttle && G.shuttle.state === 'wait' && (EX._s = (EX._s || 0) + 1) > 300) return true; });
    }
    updateHUD(1 / 60); draw(1 / 60); return [id, EX.phase || '', Math.round(G.extractT), G.aliens.length, D ? Math.round(D.m) : ''];
  }, [id, LV[id], SEC[id]]);
  console.log(info.join(' ')); await page.screenshot({ path: join(out, id + '.jpg'), type: 'jpeg', quality: 90 });
}
await g.close();
