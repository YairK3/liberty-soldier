// Tuning aid for the surprise events (js/06g-events*.js): forces each event several times with a simple bot and prints how it went.
//   node tests/events-trial.mjs [level=5] [diff=1] [runs=6] [ids=pilot,herd] [view=25d] [tough=0.6] [ignore=1]
import { game } from './harness.mjs';
const A = Object.fromEntries(process.argv.slice(2).map(a => a.split('='))), g = await game({ freeze: true });
try {
  const page = A.view ? await g.open('?view=' + A.view) : g.page;
  const r = await page.evaluate(({ L, diff, runs, ids, tough, ignore }) => {
    const hurt = window.hurtPlayer; let taken = 0; window.hurtPlayer = function (d, ...r) { const h = G.player.hp, v = hurt.call(this, d * tough, ...r); taken += Math.max(0, h - G.player.hp); return v; };
    const step = dt => { G.t += dt; updateZoom(dt); buildAlienGrid(); updatePlayer(dt); updateAliens(dt); buildAlienGrid(); updateBullets(dt); updateCallins(dt); updateEffects(dt); updateMission(dt); G.cam.x = G.player.x; G.cam.y = G.player.y; G.cam.z = groundZ(G.player.x, G.player.y); viewLeft = G.cam.x - VW / 2 / SCALE; viewRight = G.cam.x + VW / 2 / SCALE; viewTop = G.cam.y - VH / 2 / SCALE / V25.KY; viewBottom = G.cam.y + VH / 2 / SCALE / V25.KY; };
    const nav = {}; let side = 0, lx = 0, ly = 0, n = 0;
    const bot = (e, dt) => {
      const p = G.player; for (const k in keys) keys[k] = false; mouse.down = false; if (p.dead || p.dropT > 0) return;
      const T = (!ignore && e.d.bot && e.d.bot(e)) || { x: p.x, y: p.y }, d = Math.hypot(T.x - p.x, T.y - p.y);
      if (T.use && evtNear(e, 86) && !G.termPanel) interact(); if (G.termPanel && ++n % 8 === 0) termArrow(G.termPanel.t.code[G.termPanel.input.length]);
      if (T.take && d < 40) interact(); if (p.hp < 45 && p.stims > 0 && p.healT <= 0) useStim();
      let foe = null, fd = 1e18; for (const a of G.aliens) { if (a.hp <= 0 || a.under || (a.stalk && !stalkerSeen(a) && T.why !== 'scent')) continue; const q = d2(a.x, a.y, p.x, p.y) * (a === T.hunt ? 0.3 : a.aggro ? 1 : a.siege ? 1.2 : T.hunt ? 1.5 : 3); if (q < fd && q < 430 * 430 && lineOfSight(p.x, p.y, a.x, a.y)) { fd = q; foe = a; } }
      if (T.smash && d < 380 && (!foe || fd > 200 * 200) && lineOfSight(p.x, p.y, T.x, T.y)) foe = { x: T.x, y: T.y, vx: 0, vy: 0, r: 14 };
      const w = curWeapon(); if (w.ammo <= 0 && w.mags <= 0) w.mags = w.def.maxMags || 3; if (w.ammo <= 0 && p.reloadT <= 0) startReload();
      const ax = foe ? foe.x + foe.vx * 0.12 : T.x + 1, ay = foe ? foe.y + foe.vy * 0.12 : T.y; mouse.sx = w2sx(ax); mouse.sy = w2sy(ay, groundZ(ax, ay) + V25.AIM_Z); mouse.down = !!foe;
      let mx = 0, my = 0; const via = G.world.h25 ? h25Path(nav, p.x, p.y, p.r, T.x, T.y, dt) : navWaypoint(p, T.x, T.y, dt, 200) || T, V = via || T, l = Math.hypot(V.x - p.x, V.y - p.y) || 1; if (d > (T.hunt || T.smash ? 260 : 30)) { mx = (V.x - p.x) / l; my = (V.y - p.y) / l; }
      if (foe) { const x = foe.x - p.x, y = foe.y - p.y, q = Math.hypot(x, y) || 1; if (q < 95 + foe.r) { mx -= x / q * 1.3; my -= y / q * 1.3; } }
      if (++n % 40 === 0) { side = (mx || my) && Math.hypot(p.x - lx, p.y - ly) < 25 ? (Math.random() < 0.5 ? 1 : -1) * 25 : 0; lx = p.x; ly = p.y; } if (side) { const o = mx; mx = -my * Math.sign(side); my = o * Math.sign(side); side -= Math.sign(side); }
      if (mx > 0.3) keys.KeyD = true; if (mx < -0.3) keys.KeyA = true; if (my > 0.3) keys.KeyS = true; if (my < -0.3) keys.KeyW = true; if (!foe && d > 300 && p.stam > 0.3) keys.ShiftLeft = true;
    };
    const out = []; SAVE.difficulty = diff;
    for (const id of ids) { if (!EV.def[id]) continue; const S = { id, runs: 0, won: 0, lost: 0, late: 0, off: 0, none: 0, t: 0, deaths: 0, hp: 0, kills: 0, pay: 0, dist: 0 };
      for (let k = 0; k < runs; k++) {
        SAVE.level = L; startMission(L); G.state = 'play'; G.intro = null; const p = G.player; p.dropT = 0; p.reinforce = false; EV.slots = 0;
        if (EV.def[id].fac && !EV.def[id].fac.includes(G.world.faction)) { S.none = 'faction'; break; }
        for (let i = 0; i < 400; i++) { const x = rand(500, G.world.W - 500), y = rand(500, G.world.H - 500); if (evtOpen(x, y, 40) && !evtTaken(x, y, 420)) { p.x = x; p.y = y; break; } }
        for (let i = 0; i < 30; i++) step(1 / 30);
        const d0 = G.deaths, h0 = taken, k0 = G.kills, s0 = G.carried.c + 3 * G.carried.r, sm = G.world.samples.length; G.lives = 3; const e = evtForce(id); if (!e) { S.none++; continue; }
        let t = 0; S.runs++; S.dist += Math.hypot(e.x - p.x, e.y - p.y); while (EV.live === e && t < 200) { bot(e, 1 / 30); step(1 / 30); t += 1 / 30; if (G.result != null) break; }
        S[EV.last ? EV.last.how : 'off']++; S.t += t; S.deaths += G.deaths - d0; S.hp += taken - h0; S.kills += G.kills - k0; S.pay += G.carried.c + 3 * G.carried.r - s0 + G.world.samples.slice(sm).reduce((q, x) => q + (x.rare ? 3 : 1), 0); EV.last = null;
      }
      const m = v => +(v / Math.max(1, S.runs)).toFixed(1); out.push([id, 'runs ' + S.runs, 'none ' + S.none, 'won ' + S.won, 'lost ' + S.lost, 'late ' + S.late, 'off ' + S.off, 't ' + m(S.t), 'dist ' + m(S.dist), 'deaths ' + m(S.deaths), 'hp ' + m(S.hp), 'kills ' + m(S.kills), 'pay ' + m(S.pay)].join('  '));
    }
    return out;
  }, { L: +(A.level || 5), diff: +(A.diff || 1), runs: +(A.runs || 6), tough: +(A.tough || 0.6), ignore: !!A.ignore, ids: (A.ids || 'pilot,sat,cargo,barrage,scent,herd,giant,jammer').split(',') });
  console.log(r.join('\n'));
} finally { await g.close(); }
