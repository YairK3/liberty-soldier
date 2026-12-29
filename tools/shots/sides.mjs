// node tools/shots/sides.mjs <out-dir> [kind[:state],...|all] [view=25d] [w=1280] [zoom=1] [hour=13]
// Stills of the side objectives of js/06h-sides.js. States: idle, on, done.
import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { game } from '../../tests/harness.mjs';
const args = process.argv.slice(2), plain = args.filter(a => !a.includes('=')), out = resolve(plain[0] || '/tmp/sides'), opt = k => (args.find(a => a.startsWith(k + '=')) || '=').split('=')[1];
const W = +opt('w') || 1280, view = opt('view'), LV = { depot: 2, hoard: 3, bounty: 4, triangle: 5, captives: 6, choir: 9 }; await mkdir(out, { recursive: true });
const g = await game({ freeze: true, viewport: { width: W, height: Math.round(W * 9 / 16) }, init: () => { localStorage.setItem('liberty.guide.seen', '1'); } });
const page = await g.open('?webgl' + (view ? '&view=' + view : ''));
const list = (!plain[1] || plain[1] === 'all' ? ['depot:idle', 'depot:on', 'depot:done', 'hoard:on', 'hoard:done', 'bounty:on', 'triangle:on', 'triangle:done', 'captives:on', 'choir:on'] : plain[1].split(',')).map(s => s.split(':'));
for (const [kind, state = 'on'] of list) {
  const info = await page.evaluate(async ([kind, state, z, lv, hour]) => {
    Math.random = mulberry32(47); SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0; SAVE.difficulty = 1; SAVE.tutDone = SAVE.diffSet = true; G.wantTut = false; document.getElementById('diffPick')?.remove(); GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden');
    CAMP_PLAN[lv - 1].opt = kind; SAVE.level = lv; startMission(lv); G.started = true; buildActive(); G.state = 'play'; G.intro = null; G.tut = null; input.active = true; EV.slots = 0;
    const p = G.player, w = G.world, q = w[kind]; p.dropT = p.climbT = p.reinforce = 0; w.hour = hour; w.tod = todAt(hour); w.weather = null; G.hz = null; envStart(); await paintLoadAll(paintBiomeOf(w), null, 90000); GT.w = null;
    let cam = q.x ? q : p, look = q; const at = (x, y) => { p.x = x; p.y = y; p.h25x = null; pushOut(p, p.r, 4); G.cam.x = p.x; G.cam.y = p.y; G.cam.z = groundZ(p.x, p.y); }, step = (s, cb) => { for (let i = 0; i < s * 60; i++) { p.hp = 100; if (cb) cb(); const t = look; mouse.sx = w2sx(t.x || p.x + 100); mouse.sy = w2sy(t.y || p.y, groundZ(p.x, p.y)); simulationStep(); } };
    if (kind === 'depot') { const d = q.drum; at(d.x + 16, d.y); step(0.1); if (state === 'idle') { cam = { x: (d.x + q.x) / 2, y: (d.y + q.y) / 2 }; step(0.2); } else { for (const a of G.aliens) if (d2(a.x, a.y, q.x, q.y) < 160 ** 2) a.hp = 0; interact(); let n = 0; while (!d.set && n++ < 400) { const a = Math.atan2(q.y - p.y, q.x - p.x) + Math.sin(n / 14) * 0.5; at(p.x + Math.cos(a) * 9, p.y + Math.sin(a) * 9); simulationStep(); } const t = q.trail[0]; at(t.x, t.y); cam = { x: (t.x + q.x * 2) / 3, y: (t.y + q.y * 2) / 3 }; step(0.3);
      for (let i = 0; i < 7; i++) { const a = spawnAlien(i % 2 ? 'shear' : 'bailiff', q.x + 190 + i * 14, q.y - 60 + i * 22, false, true); if (a) a.emerge = 0; } depotLight(q, t.x, t.y); if (state === 'on') step(1.4); else { let n = 0; while (q.blown < 6 && n++ < 900) step(1 / 60); step(0.12); if (state === 'after') step(6); cam = q; } } }
    if (kind === 'hoard') { at(q.x + 70, q.y + 60); step(0.3); if (state === 'idle') ; else { for (const l of q.loot.slice(0, 3)) { at(l.x, l.y); step(0.35); } if (state === 'done') { at(q.x + 160, q.y + 20); step(1.4); if (state === 'done') step(4); } } }
    if (kind === 'bounty') { q.t = 0.1; let n = 0; while (!q.a && n++ < 600) step(1 / 60); if (state === 'done') { q.a.hp *= 0.5; step(0.1); } else { const a = q.a; a.x = p.x + 130; a.y = p.y - 40; a.hp *= 0.8; look = a; step(0.05); } cam = p; }
    if (kind === 'triangle') { const m = k => q.m.find(o => o.n === k); at(q.x + 40, q.y + 60); q.seen = true; step(0.2); if (state === 'on') { for (const k of [1, 2]) { at(m(k).x + 30, m(k).y + 20); interact(); step(2.1); } at(m(3).x + 30, m(3).y + 20); interact(); step(1); } if (state === 'done') { for (const k of [1, 2, 3]) { at(m(k).x + 30, m(k).y + 20); interact(); step(2.1); } at(q.x + 330, q.y + 20); for (let i = 0; i < 6; i++) { const a = spawnAlien('skitter', q.x - 60 + i * 25, q.y - 30 + (i % 3) * 40, true, true); if (a) a.emerge = 0; } let n = 0; q.zapT = 0.5; while (q.zapT < 0.8 && n++ < 90) step(1 / 60); } }
    if (kind === 'captives') { const h = capAt(q, q.s, 230); at(h.x, h.y); step(state === 'ship' ? 22 : 2.5); cam = capAt(q, q.s - 20, 60); if (state === 'ship') cam = { x: q.sx - 60 * Math.cos(q.ang), y: q.sy - 60 * Math.sin(q.ang) }; }
    if (kind === 'choir') { step(0.1, () => { const a = q.g + 1.9; at(q.x + Math.cos(a) * 150, q.y + Math.sin(a) * 150); }); q.rec = 0.4; step(0.4, () => { const a = q.g + 1.1; at(q.x + Math.cos(a) * 150, q.y + Math.sin(a) * 150); }); }
    G.shake = 0; G.kick.x = G.kick.y = 0; G.stop = 0; const S = 1.2 * z; for (let i = 0; i < 14; i++) { G.zoom = S; SCALE = BASE_SCALE * S; G.cam.x = cam.x; G.cam.y = cam.y - 20; G.cam.z = groundZ(cam.x, cam.y); AQ.deadline = performance.now() + 1e7; draw(state === 'done' && kind === 'depot' ? 0 : 1 / 60); }
    updateHUD(0.1); for (const id of ['bark', 'center', 'tut']) { const e = document.getElementById(id); if (e) e.style.visibility = 'hidden'; } return [lv, w.pal.deco, q.st];
  }, [kind, state, +opt('zoom') || 1, LV[kind], +opt('hour') || 13]);
  await page.screenshot({ path: join(out, kind + '-' + state + (view ? '-25' : '') + '.jpg'), type: 'jpeg', quality: 86, timeout: 120000 }); console.log(kind, state, info.join(' '));
}
await g.close();
