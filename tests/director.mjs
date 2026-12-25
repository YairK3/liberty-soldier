// Director camera (js/09b-director.js): nothing with the switch off; in 2.5D it swoops down with the pod, leans into big blasts, frames the
// Diapason at full height with the soldier still in the picture, and keeps aiming exact.   node tests/director.mjs
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
const fx = await game({ freeze: true, seed: 47, init: () => localStorage.setItem('liberty.guide.seen', '1') });
const ok = (c, what) => { console.log((c ? '  ok   ' : '  FAIL ') + what); if (!c) process.exitCode = 1; };
const HELP = () => {
  window.go = drop => {
    SAVE.diffSet = true; SAVE.level = SAVE.best = 11; startMission(11); G.wantTut = false; deploy(); document.querySelectorAll('#diffPick').forEach(e => e.remove());
    if (!drop) { G.intro = null; G.player.dropT = 0; }
    for (const a of G.aliens) if (!a.colo) a.hp = 0; G.patrols = []; mouse.sx = VW / 2; mouse.sy = VH / 2;
  };
  window.step = (n, each) => { for (let i = 0; i < n; i++) { G.player.hp = 100; G.player.dead = false; simulationStep(); camFollow(1 / 60); if (each) each(); } };
  window.feet = () => ({ x: w2sx(G.player.x), y: w2sy(G.player.y, groundZ(G.player.x, G.player.y)) });
};
try {
  await fx.page.evaluate(HELP);
  const off = await fx.page.evaluate(() => { go(true); step(200); explode(G.player.x + 160, G.player.y, 180, 0, true); step(10); return [V25.on, DIR.zoom, DIR.punch, DIR.ox, DIR.ov, G.cam.z || 0, DIR.w]; });
  ok(JSON.stringify(off) === '[false,1,1,0,0,0,null]', 'switch off: the director never runs');
  await fx.page.close();
  const page = await fx.open('?view=25d'); await page.evaluate(HELP);
  const drop = await page.evaluate(() => {
    go(true); const out = { z: [], h: [], min: 1e9, max: -1e9 }, p = G.player;
    step(20); out.z.push(SCALE / BASE_SCALE); out.h.push(G.cam.z);
    while (p.dropT > 0) step(1, () => { const f = feet(); out.max = Math.max(out.max, f.y / VH); });
    let pk = 0; step(20, () => { pk = Math.max(pk, DIR.punch); }); out.punch = pk; step(260); out.z.push(SCALE / BASE_SCALE); out.h.push(G.cam.z - groundZ(p.x, p.y)); return out;
  });
  ok(drop.z[0] < 0.6 && drop.h[0] > 300, 'the mission opens high above the landing zone (zoom ' + drop.z[0].toFixed(2) + ', height ' + drop.h[0].toFixed(0) + ')');
  ok(drop.max < 0.95, 'the landing spot stays in the picture (' + drop.max.toFixed(2) + ')');
  ok(drop.punch > 1.03, 'touchdown punches in (' + drop.punch.toFixed(3) + ')');
  ok(Math.abs(drop.z[1] - 1) < 0.02 && Math.abs(drop.h[1]) < 6, 'and it settles to the normal camera (' + drop.z[1].toFixed(3) + ', ' + drop.h[1].toFixed(1) + ')');
  const blast = await page.evaluate(() => {
    const p = G.player, run = (dx, r, kick) => { SAVE.acc.kick = kick; step(120); explode(p.x + dx, p.y, r, 0, true); let ox = 0, pk = 0; step(30, () => { if (Math.abs(DIR.ox) > Math.abs(ox)) ox = DIR.ox; pk = Math.max(pk, Math.abs(DIR.punch - 1)); }); return [ox, pk]; };
    const o = { far: run(420, 180, 1), left: run(-420, 180, 1), small: run(200, 40, 1), none: run(420, 180, 0) }; SAVE.acc.kick = 1; return o;
  });
  ok(blast.far[0] > 8 && blast.left[0] < -8 && blast.far[1] > 0.02, 'leans toward a big blast (' + blast.far[0].toFixed(1) + ' / ' + blast.left[0].toFixed(1) + ')');
  ok(Math.abs(blast.small[0]) < 0.5, 'ignores small ones'); ok(blast.none.every(v => Math.abs(v) < 0.01), 'camera kick at 0: no lean, no pop');
  const boss = await page.evaluate(() => {
    const p = G.player, res = {}; G.colossi = [];
    for (const mode of ['rear', 'arc']) for (const [dx, dy] of [[260, -120], [-260, 160], [0, 260]]) {
      G.aliens.length = 0; G.colossi = []; step(200);
      const B = __g.spawnColossus('worm', p.x + dx, p.y + dy); B.n = mode === 'rear' ? 2 : 0; B.stT = 0.2; const r = { min: 9, feetIn: true, top: -9 };
      const x0 = p.x, y0 = p.y; let seen = false;
      for (let i = 0; i < 1500; i++) { p.x = x0; p.y = y0; p.vx = p.vy = 0; p.ragT = 0; step(1); const f = feet();
        if (f.x < VW * 0.06 || f.x > VW * 0.94 || f.y < VH * 0.06 || f.y > VH * 0.94) r.feetIn = false, r.out = r.out || [i, B.state, f.x / VW, f.y / VH, SCALE / BASE_SCALE, DIR.why, DIR.ox, DIR.ov, G.kick.x, p.x - x0].map(v => typeof v === 'number' ? +v.toFixed(2) : v).join(' ');
        r.min = Math.min(r.min, SCALE / BASE_SCALE);
        if (B.state === mode) { seen = true; if (d25Frame(B, DIR.fr) && DIR.fr.top > 1900 && mode === 'rear') r.top = Math.max(r.top, w2sy(DIR.fr.y, groundZ(DIR.fr.x, DIR.fr.y) + DIR.fr.top) / VH); } else if (seen) break; }
      r.seen = seen; res[mode + dx + ',' + dy] = r;
    }
    return res;
  });
  for (const [k, r] of Object.entries(boss)) ok(r.seen && r.feetIn && r.min < 0.95 && (!k.startsWith('rear') || r.top > 0), 'boss ' + k + (r.out ? ' [left the picture: ' + r.out + ']' : '') + ': pulls back to ' + r.min.toFixed(2) + ', soldier in the picture' + (r.top === -9 ? '' : ', head at ' + (r.top * 100).toFixed(0) + '% of the screen'));
  const aim = await page.evaluate(() => { let e = 0; for (const [x, y] of [[300, 200], [900, 600]]) { const w = screenToWorld(x, y); e = Math.max(e, Math.hypot(w2sx(w.x) - x, w2sy(w.y, groundZ(w.x, w.y) + V25.AIM_Z) - y)); } return e; });
  ok(aim < 0.5, 'aiming matches what is on screen');
} finally { await fx.close(); }
