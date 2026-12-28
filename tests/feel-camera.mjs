// Camera, shake, hitstop and slow beats (js/09c-camfeel.js, 04n-feel.js), driven through the real frame() with made-up clocks: the same motion at
// 60 and 120 Hz, no trailing, bounded kick and shake, hitstop that eases out and a budget for automatic fire.   node tests/feel-camera.mjs [trace.json]
import { writeFileSync } from 'node:fs';
import { game } from './harness.mjs';
const fx = await game({ freeze: true, seed: 5, init: () => localStorage.setItem('liberty.guide.seen', '1') });
const ok = (c, what) => { console.log((c ? '  ok   ' : '  FAIL ') + what); if (!c) process.exitCode = 1; };
const HELP = () => {
  window.realDraw = draw; window.off = [0, 0]; window.cam = window.rel = 0; // as drawn
  window.go = () => {
    window.__colossus = 'off'; SAVE.diffSet = true; startMission(1); G.wantTut = false; deploy(); document.querySelectorAll('#diffPick').forEach(e => e.remove());
    G.intro = null; const p = G.player; p.dropT = 0; p.inv = 0; for (const a of G.aliens) a.hp = 0; G.patrols = []; G.world.rocks.length = 0; G.world.nests.length = 0; for (const c of G.world.grid) c.length = 0;
    mouse.sx = VW / 2; mouse.sy = VH / 2; mouse.down = false; draw = dt => { const o = camOffset(dt); off = [o[0], o[1]]; cam = G.cam.x; rel = G.player.x - cam; };
    stepDebt = 0; CAM.slowT = 0; CAM.slowAt = -99; CAM.t = 5; G.stop = G.shake = G.kick.x = G.kick.y = 0; FEEL.stopSum = 0; clock = 1000; lastT = clock; run(1, 60); };
  window.clock = 1000;
  window.run = (sec, hz, each, jit) => { const n = Math.round(sec * hz), t0 = clock; for (let i = 1; i <= n; i++) { clock = t0 + i * 1000 / hz; G.player.stam = 1; if (!G.player.dead && G.player.hp > 40) G.player.hp = 100; frame(clock + (jit ? (i % 3 - 1) * jit : 0)); if (each) each((clock - t0) / 1000); } };
};
const trace = {};
try {
  for (const view of ['', '?view=25d']) {
    const page = view ? await fx.open(view) : fx.page; console.log(view || 'top-down'); await page.evaluate(HELP);
    const T = await page.evaluate(() => {
      const out = {};
      for (const hz of [60, 120]) {
        const o = out[hz] = {}; go(); const p = G.player, d = 1 / hz;
        const x0 = p.x; o.walk = []; keys.KeyD = true; keys.ShiftLeft = true;
        run(1.2, hz, t => o.walk.push([t, cam - x0, rel])); keys.KeyD = keys.ShiftLeft = false; run(1, hz, t => o.walk.push([1.2 + t, cam - x0, rel]));
        o.kick = []; feelKick(1, 0, 10); run(0.4, hz, t => o.kick.push([t - d, off[0]]));
        CAM.t = 50; CAM.sh = CAM.peak = 0; o.boom = []; feelShake(24); run(0.9, hz, t => o.boom.push([t, off[0], off[1]]));
        CAM.t = 60; o.gun = []; for (let i = 0; i < 8; i++) { feelShake(2); run(0.1, hz, t => o.gun.push([i * 0.1 + t, off[0], off[1]])); }
        o.stop = []; const g0 = G.t; let last = G.t + stepDebt; run(0.2, hz); last = G.t + stepDebt; feelStop(0.1); run(0.2, hz, t => { const g = G.t + stepDebt; o.stop.push([t, (g - last) * hz]); last = g; });
        CAM.slowAt = -99; o.slow = []; last = G.t + stepDebt; o.slowOk = feelSlow(0.8, 0.35); o.slow2 = feelSlow(0.8, 0.35); run(1, hz, t => { const g = G.t + stepDebt; o.slow.push([t, (g - last) * hz]); last = g; });
      }
      return out;
    });
    trace[view || 'top'] = T;
    const at = (a, t, i = 1) => a.reduce((b, q) => Math.abs(q[0] - t) < Math.abs(b[0] - t) ? q : b)[i];
    const diff = (k, i = 1) => Math.max(...T[60][k].map(q => Math.abs(q[i] - at(T[120][k], q[0], i))));
    ok(diff('walk') < 3 && diff('kick') < 0.4 && diff('boom') < 1.2, '60 and 120 Hz move alike (follow ' + diff('walk').toFixed(2) + ' units, kick ' + diff('kick').toFixed(2) + ' px, shake ' + diff('boom').toFixed(2) + ' px)');
    const w = T[60].walk, lag = Math.max(...w.filter(q => q[0] < 1.2).map(q => q[2]));
    ok(lag < 16 && at(w, 1.15, 2) < -15, 'a sprint: at most ' + lag.toFixed(1) + ' units behind at the start, then the view runs ' + (-at(w, 1.15, 2)).toFixed(1) + ' ahead');
    ok(Math.abs(at(w, 2.2, 2)) < 3, 'and settles on him after he stops (' + at(w, 2.2, 2).toFixed(2) + ')');
    const j = T[120].walk.filter(q => q[0] > 0.8 && q[0] < 1.2).map(q => q[2]), jit = Math.max(...j.slice(2).map((v, i) => Math.abs(v - 2 * j[i + 1] + j[i])));
    ok(jit < 0.12, 'at 120 Hz the soldier does not tremble against the ground (' + jit.toFixed(3) + ')');
    const k = T[60].kick.map(q => q[1]), pk = Math.max(...k), mn = Math.min(...k);
    ok(k[0] > 4 && pk > 8 && pk < 10.5 && k.indexOf(pk) <= 3 && mn < -0.4 && mn > -1.6 && Math.abs(k[k.length - 1]) < 0.15, 'a kick of 10: ' + k[0].toFixed(1) + ' at once, peak ' + pk.toFixed(1) + ' in frame ' + (k.indexOf(pk) + 1) + ', swings past by ' + (-mn).toFixed(1));
    const amp = a => Math.max(...a.map(q => Math.hypot(q[1], q[2]))), turns = a => a.slice(2).filter((q, i) => (q[1] - a[i + 1][1]) * (a[i + 1][1] - a[i][1]) < 0).length / a[a.length - 1][0];
    ok(amp(T[60].boom) > 5 && amp(T[60].boom) < 20 && amp(T[60].gun) < 2 && turns(T[60].gun) > turns(T[60].boom) * 1.3, 'a blast rolls (' + amp(T[60].boom).toFixed(1) + ' px, ' + turns(T[60].boom).toFixed(0) + ' turns/s), a gun cracks (' + amp(T[60].gun).toFixed(1) + ' px, ' + turns(T[60].gun).toFixed(0) + ')');
    const s = T[60].stop.map(q => q[1]), lost = h => T[h].stop.reduce((n, q) => n + (1 - q[1]) / h, 0);
    ok(s[0] < 0.1 && s[2] < 0.1 && s[5] > s[4] && s[4] > s[3] && Math.abs(s[9] - 1) < 0.02 && Math.abs(lost(60) - lost(120)) < 0.002, 'hitstop holds, then eases out (' + s.slice(0, 9).map(v => v.toFixed(2)).join(' ') + '), ' + (lost(60) * 1000).toFixed(0) + ' ms lost at 60 Hz, ' + (lost(120) * 1000).toFixed(0) + ' at 120');
    const sl = T[60].slow.map(q => q[1]); ok(T[60].slowOk && !T[60].slow2 && Math.min(...sl) < 0.37 && Math.abs(sl[55] - 1) < 0.02, 'a slow beat goes down to ' + Math.min(...sl).toFixed(2) + ' and back; a second one right after it is refused');
    const r = await page.evaluate(() => {
      const o = {}; go(); let p = G.player;
      let g = G.t; for (let i = 0; i < 40; i++) { feelStop(0.03); run(0.1, 60); } o.auto = (G.t - g) / 4; // every shot of 4 s of automatic fire asks for a stop
      run(2, 60); let m = 0; for (let i = 0; i < 30; i++) { blastFx(p.x + 90 + i, p.y, 120); feelShake(32); } run(0.3, 60, () => { m = Math.max(m, Math.hypot(...off)); }); o.crowd = m; run(1.5, 60); o.still = Math.hypot(...off);
      o.steps = new Set(); run(2, 59.94, () => { o.steps.add(Math.round((G.t - g) * 60)); g = G.t; }, 0.3); o.steps = [...o.steps].slice(1); // a 60 Hz screen with a wobbly clock
      go(); o.fight = []; for (let i = 0; i < 80; i++) { feelShake(14); feelKick(-1, 0, 2.5); let q = 0; run(0.1, 60, () => { q = Math.max(q, Math.hypot(...off)); }); o.fight.push(q); } // 8 s of blasts and gunfire without a pause
      go(); keys.KeyD = true; run(1.2, 60); { const r0 = rel; m = 0; feelStop(0.12); run(0.4, 60, () => { m = Math.max(m, Math.abs(rel - r0)); }); o.lurch = m; } // a big hitstop in mid-run
      go(); keys.KeyD = true; mouse.sx = VW * 0.5 + 40; mouse.sy = VH * 0.2; o.aim = 0; o.zj = 0; const zs = []; let z0 = 0, z1 = 0, n = 0; const d2r = draw;
      draw = dt => { d2r(dt); const c = screenToWorld(mouse.sx, mouse.sy), P = G.player; if (++n > 20) { o.aim = Math.max(o.aim, Math.abs(angDiff(P.ang, Math.atan2(c.y - P.y, c.x - P.x)))); o.zj = Math.max(o.zj, Math.abs(SCALE - 2 * z1 + z0) / SCALE); } z0 = z1; z1 = SCALE; zs.push(SCALE); };
      G.zoom = 0.8; run(0.6, 120); keys.ShiftLeft = true; run(0.6, 120); feelStop(0.06); run(0.4, 120); keys.KeyD = keys.ShiftLeft = false; run(0.4, 120); draw = d2r; o.zr = Math.max(...zs) / Math.min(...zs); mouse.sx = VW / 2; mouse.sy = VH / 2; run(1, 60); p = G.player;
      for (const k of ['shake', 'kick', 'stop']) SAVE.acc[k] = 0; SAVE.acc.stop = false; G.stop = 0.1; feelShake(30); feelKick(1, 0, 10); m = 0; g = G.t; run(0.2, 60, () => { m = Math.max(m, Math.hypot(...off)); }); o.acc = [m, G.t - g, feelSlow(1, 0.3)]; Object.assign(SAVE.acc, { shake: 1, kick: 1, stop: true });
      CAM.slowAt = -99; run(1, 60); p.hp = 100; run(0.05, 60); p.inv = 0; p.hp = 12; run(0.05, 60); o.sliver = CAM.slowT > 0; run(0.8, 60);
      G.lives = 3; p.inv = 0; G.lastHit = null; killPlayer(); run(0.1, 60); o.death = CAM.slowT > 0; run(2, 60); o.push = 1 + CAM.dead; o.near = Math.hypot(G.cam.x - p.deadX, G.cam.y - p.deadY);
      run(0.6, 60); draw = realDraw; Object.assign(p, { dead: false, hp: 20 }); camMark(); p.x += 2; const x1 = p.x, t1 = G.t; camAhead(0.5); o.mid = p.x - x1; realDraw(1 / 60); camBack(); o.back = p.x === x1 && G.t === t1;
      for (let i = 0; i < 6; i++) { clock += 1000 / 60; frame(clock); } return o; // real frames, at low health
    });
    ok(r.auto > 0.85, 'automatic fire that begs for hitstop runs at ' + (r.auto * 100).toFixed(0) + '% speed'); ok(r.crowd < 34 && r.still < 0.05, '30 blasts at once: at most ' + r.crowd.toFixed(1) + ' px, still again after');
    ok(r.fight[1] > 6 && Math.max(...r.fight.slice(-20)) < r.fight[1] * 0.75, 'shake that never stops wears off (' + [1, 20, 40, 79].map(i => r.fight[i].toFixed(1)).join(' ') + ' px)');
    ok(r.lurch < 1.2, 'a hitstop in mid-run holds the picture still (' + r.lurch.toFixed(2) + ' units)');
    ok(r.aim < 0.03 && r.zr > 1.05 && r.zj < 0.002, 'at 120 Hz he points at the cursor as drawn (off by at most ' + (r.aim * 57.3).toFixed(2) + ' degrees) and the zoom glides over ' + r.zr.toFixed(2) + 'x (' + (r.zj * 1000).toFixed(2) + ' per mille)');
    ok(r.steps.length === 1 && r.steps[0] === 1, 'one simulation step per frame on a 60 Hz screen, even with a wobbly clock (' + r.steps + ')');
    ok(r.acc[0] === 0 && r.acc[1] > 0.19 && !r.acc[2], 'shake, kick and hitstop switched off: a still picture at full speed');
    ok(r.sliver && r.death, 'slow beats: surviving by a sliver, and dying'); ok(r.push > 1.03 && r.near < 6, 'the camera settles on the body and pushes in (' + r.push.toFixed(3) + ', ' + r.near.toFixed(1) + ')'); ok(Math.abs(r.mid - 1) < 1e-9 && r.back, 'drawing ahead puts everyone back');
  }
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(trace));
  ok(!fx.errors.length, 'no page errors');
} finally { await fx.close(); }
