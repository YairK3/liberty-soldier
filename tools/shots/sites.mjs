// node tools/shots/sites.mjs <out-dir> [kind,...|all] [view=25d] [w=1280] [state=idle|on|done] [zoom=1]
// Stills of the sites of js/06h-sites.js: each kind on the first campaign mission that has it.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { game } from '../../tests/harness.mjs';
const args = process.argv.slice(2), plain = args.filter(a => !a.includes('=')), out = resolve(plain[0] || '/tmp/sites'), opt = k => (args.find(a => a.startsWith(k + '=')) || '=').split('=')[1];
const W = +opt('w') || 1280, view = opt('view'); await mkdir(out, { recursive: true });
const g = await game({ freeze: true, viewport: { width: W, height: Math.round(W * 9 / 16) }, init: () => { localStorage.setItem('liberty.guide.seen', '1'); } });
const page = await g.open('?webgl' + (view ? '&view=' + view : ''));
const kinds = !plain[1] || plain[1] === 'all' ? await page.evaluate(() => SITE_KINDS) : plain[1].split(',');
for (const kind of kinds) {
  const info = await page.evaluate(async ([kind, state, z]) => {
    Math.random = mulberry32(47); const lv = SITE_PLAN.findIndex(q => q.sites.some(s => s[0] === kind)) + 1;
    SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0; SAVE.difficulty = 1; SAVE.tutDone = SAVE.diffSet = true; G.wantTut = false; document.getElementById('diffPick')?.remove(); GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset();
    SAVE.level = lv; startMission(lv); G.started = true; buildActive(); G.state = 'play'; G.intro = null; G.tut = null; input.active = true;
    const p = G.player, w = G.world, s = w.sites.find(s => s.k === kind); p.dropT = p.climbT = 0; p.reinforce = 0; w.hour = 13; w.tod = todAt(13); w.weather = null; G.hz = null; envStart();
    await paintLoadAll(paintBiomeOf(w), null, 90000); GT.w = null; for (const a of G.aliens) if (!a.asleep && !(s.foes || []).includes(a)) a.hp = 0;
    const at = q => { p.x = q.x; p.y = q.y; p.h25x = null; pushOut(p, p.r, 4); G.cam.x = p.x; G.cam.y = p.y; G.cam.z = groundZ(p.x, p.y); };
    const step = n => { for (let i = 0; i < n; i++) { p.hp = 100; mouse.sx = w2sx(s.x); mouse.sy = w2sy(s.y, groundZ(s.x, s.y)); simulationStep(); } }, I = q => { at(q); step(3); interact(); };
    at(kind === 'sleepers' ? siteRel(s, 150, 40) : siteRel(s, 46, 30)); if (kind === 'sleepers') { keys.AltLeft = true; } step(20);
    if (kind === 'armoury' && state !== 'idle') { at(s.cell); step(5); at(siteRel(s, 70, 0)); step(80); at(siteRel(s, 128, 40)); step(5); }
    if (state !== 'idle') { if (kind === 'outpost' || kind === 'relay') { I(siteRel(s, 40, 20)); step(state === 'done' ? 60 * 9 : 100); } if (kind === 'hold') { I(s.bay); at(siteRel(s, 80, 20)); step(100); } if (kind === 'chest') { I(siteRel(s, 45, 10)); step(130); } if (kind === 'survivor') I(s.c), step(60); if (kind === 'shrine') { I(s.stones[1]); step(30); }
      if (kind === 'relay' && state === 'done') { spawnGroup(p.x, p.y, 6); siteDecoy({ x: s.x + 190, y: s.y + 60 }); step(200); } }
    G.shake = 0; G.kick.x = G.kick.y = 0; G.stop = 0; const S = 1.2 * z;
    for (let i = 0; i < 16; i++) { G.zoom = S; SCALE = BASE_SCALE * S; G.cam.x = s.x; G.cam.y = s.y - 20; G.cam.z = groundZ(s.x, s.y); AQ.deadline = performance.now() + 1e7; draw(0.05); }
    updateHUD(0.1); for (const id of ['bark', 'center', 'tut']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; }
    return [lv, w.pal.name || w.pal.deco, s.done, s.found];
  }, [kind, opt('state') || 'idle', +opt('zoom') || 1]);
  await page.screenshot({ path: join(out, kind + (view ? '-25' : '') + '.jpg'), type: 'jpeg', quality: 85, timeout: 120000 }); console.log(kind, info.join(' '));
}
await g.close();
