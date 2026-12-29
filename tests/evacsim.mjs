// Evacuation tuning aid, not a pass/fail test: plays only the escort, many times, with a simulated player, and says who got out and what killed the rest.
//   node tests/evacsim.mjs [level ...] [--diff=0,1,2,3] [--runs=10] [--skill=decent,mediocre] [--d25] [--no-whistle] [--seed=1] [--quiet]
// decent: aims with a small error, protects the group first, holds fire when a civilian is in the way, throws grenades and call-ins
// away from them, places a sentry, whistles; mediocre: slower, less accurate, shoots what is nearest to him, no strikes, whistles late.
// Damage to the soldier is scaled (skill), because the bot never sidesteps.
import { game } from './harness.mjs';
const args = process.argv.slice(2), opt = (k, d) => (args.find(a => a.startsWith('--' + k + '=')) || '').split('=').slice(1).join('=') || d;
const levels = args.filter(a => /^\d+$/.test(a)).map(Number); if (!levels.length) levels.push(2);
const diffs = opt('diff', '1').split(',').map(Number), skills = opt('skill', 'decent').split(','), runs = +opt('runs', 10), seed = +opt('seed', 1);
const d25 = args.includes('--d25'), whistle = !args.includes('--no-whistle'), quiet = args.includes('--quiet');
const g = await game({ freeze: true, init: d25 ? () => { window.__25d = true; } : undefined });
try {
  await g.page.evaluate(() => {
    GUIDE.end(); hideScreen(); SAVE.sound = false; SAVE.graphics = graphicsPreset('Low'); applyGraphics();
    window.updateHUD = () => {}; window.buildMinimapBase = () => {};
    const SK = { decent: { err: 0.045, react: 0.25, hurt: 0.35, guard: true, call: true, keep: 26 }, mediocre: { err: 0.1, react: 0.5, hurt: 0.55, guard: false, call: false, keep: 13 } };
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;
    const scale = { k: 1 }, _hurt = hurtPlayer; hurtPlayer = function (d, ...r) { return _hurt.call(this, d * scale.k, ...r); };
    let D = {}, now = null; const _hc = hurtCol; hurtCol = function (c, dmg, src) { const a = now, was = c.st, r = _hc.apply(this, arguments); if (was === 'run' && c.st === 'dead') { const k = src === 'ff' ? 'ff ' + (G.blastSrc || 'shots') : src === 'bug' && a ? a.type : src; D[k] = (D[k] || 0) + 1; } return r; };
    const _pm = preyMove; preyMove = function (a, dt) { now = a; return _pm.apply(this, arguments); };
    window.runEvac = ({ level, diff, seed, skill, whistle }) => {
      const S = SK[skill]; scale.k = S.hurt; D = {};
      Math.random = mulberry32(seed * 7919 + level * 131 + diff);
      SAVE.level = level; SAVE.difficulty = diff;
      if (level > 12) for (const k of SHIP_MODULES) SAVE.ship[k.id] = 2; // a later sector: a ship with most of its upgrades, and a support gun called in on the way
      startMission(level); if (level > 12) { G.player.weapons[1] = makeWeapon('mg'); G.player.cur = 1; } G.state = 'play'; G.intro = null; G.wantTut = false;
      const w = G.world, E = w.evac, p = G.player; if (!E) return null;
      const ang = Math.atan2(w.start.y - E.y, w.start.x - E.x), at = missionSpot(w, E.x + Math.cos(ang) * 480, E.y + Math.sin(ang) * 480);
      p.dropT = 0; p.x = at.x; p.y = at.y; p.sprint = false; G.t = 0; G.cam.x = p.x; G.cam.y = p.y; if (w.main === 'evac') w.extract.term = w.extract.term;
      const dt = 1 / 30, nav = {}; let t = 0, foe = null, foeT = 0, ex = 0, ey = 0, exT = 0, deaths = 0, was = false, side = 0, sideT = 0, lx = 0, ly = 0, n = 0, wT = 0, holdT = 0, heldT = 0;
      const door = E.path[0], last = E.path[E.path.length - 1];
      const click = (x, y) => { mouse.sx = w2sx(x); mouse.sy = w2sy(y, groundZ(x, y) + V25.AIM_Z); };
      while (t < 700 && !E.done && !E.failed && G.result == null) {
        for (const k in keys) keys[k] = false; mouse.down = false; n++;
        const cols = E.cols.filter(c => c.st === 'run'); let cx = 0, cy = 0; for (const c of cols) { cx += c.x / cols.length; cy += c.y / cols.length; }
        if (!p.dead && p.dropT <= 0) {
          /* what to shoot */
          foeT -= dt;
          if (!foe || foe.hp <= 0 || foeT <= 0) {
            let best = null, bs = 1e9, near = 1e9;
            for (const a of G.aliens) {
              if (a.hp <= 0 || a.emerge > 0 || a.under || (a.stalk && !stalkerSeen(a))) continue;
              const d = Math.hypot(a.x - p.x, a.y - p.y); if (d > 430) continue;
              let s = d * (a.aggro || a.prey || a.siege ? 1 : 2); if (S.guard) { let c1 = 1e9; for (const c of cols) c1 = Math.min(c1, Math.hypot(a.x - c.x, a.y - c.y)); if (c1 < 200) s = Math.min(s, c1 * 0.7 + d * 0.2); if (a.prey) s *= 0.6; }
              if (s < bs && lineOfSight(p.x, p.y, a.x, a.y)) { bs = s; best = a; }
            }
            if (best !== foe) wT = S.react * (0.7 + Math.random() * 0.6); foe = best; foeT = 0.3;
          }
          wT -= dt; exT -= dt; if (exT <= 0) { exT = 0.22; ex = gauss() * S.err; ey = gauss() * S.err; }
          /* where to be */
          let T, tight = false;
          if (!E.unlocked) { T = { x: E.con.x, y: E.con.y + 10 }; tight = true; }
          else if (cols.length) {
            const wp = E.path[Math.min(cols[0].wp, E.path.length - 1)], l = Math.hypot(wp.x - cx, wp.y - cy) || 1; let ux = (wp.x - cx) / l, uy = (wp.y - cy) / l;
            if (S.guard && foe) { const fx = foe.x - cx, fy = foe.y - cy, fl = Math.hypot(fx, fy) || 1; ux = ux * 0.4 + fx / fl; uy = uy * 0.4 + fy / fl; const q = Math.hypot(ux, uy) || 1; ux /= q; uy /= q; }
            T = { x: cx + ux * 70, y: cy + uy * 70 };
          } else if (E.left > 0) { const nx = E.path[1], l = Math.hypot(nx.x - door.x, nx.y - door.y) || 1; T = { x: door.x + (nx.x - door.x) / l * 70, y: door.y + (nx.y - door.y) / l * 70 }; }
          else T = { x: (door.x + last.x) / 2, y: (door.y + last.y) / 2 };
          if (!E.unlocked && Math.hypot(T.x - p.x, T.y - p.y) < 34) { interact(); if (G.termPanel) for (const ch of E.code) termArrow(ch); }
          if (p.hp < 45 && p.stims > 0 && p.healT <= 0) useStim();
          /* the whistle: hold while something is close to the group, run when it is clear */
          if (whistle && typeof evacWhistle === 'function') {
            let hot = 0; for (const a of G.aliens) if (a.hp > 0 && !a.under && !(a.emerge > 0) && cols.length && d2(a.x, a.y, cx, cy) < (S.guard ? 330 : 230) ** 2 && (a.aggro || a.prey || a.rally)) hot++;
            holdT -= dt;
            if (cols.length && holdT <= 0 && d2(p.x, p.y, cx, cy) < 240 ** 2) {
              if (!E.hold && !(E.runT > 0) && hot >= (S.guard ? 3 : 4)) { evacWhistle(); holdT = S.guard ? 1.5 : 2; heldT = 0; } else if (E.hold && (hot <= (S.guard ? 1 : 0) || heldT > 9)) { evacWhistle(); holdT = 0.8; }
            }
          }
          /* guns, grenades, call-ins */
          const wpn = curWeapon(); if (wpn.ammo <= 0 && wpn.mags <= 0 && p.reloadT <= 0) wpn.mags = 3; if (wpn.ammo <= 0 && p.reloadT <= 0) startReload(); if (!foe && wpn.ammo < wpn.def.mag * 0.5 && p.reloadT <= 0) startReload();
          let ax = T.x, ay = T.y;
          if (foe) {
            const d = Math.hypot(foe.x - p.x, foe.y - p.y), lead = d / 1100; ax = foe.x + (foe.vx || 0) * lead; ay = foe.y + (foe.vy || 0) * lead; ax += -(ay - p.y) * ex; ay += (ax - p.x) * ex;
            const ux = (foe.x - p.x) / d, uy = (foe.y - p.y) / d; let block = false; for (const c of cols) { if (c.down) continue; const rx = c.x - p.x, ry = c.y - p.y, al = rx * ux + ry * uy; if (al > 0 && al < d + 60 && Math.abs(ry * ux - rx * uy) < S.keep) block = true; }
            mouse.down = wT <= 0 && !block; if (d > 260 && n % 9 < 3) mouse.down = false; // bursts
            if (n % 15 === 0) {
              let k = 0; for (const a of G.aliens) if (a.hp > 0 && !a.under && d2(a.x, a.y, foe.x, foe.y) < 100 ** 2) k++; let cd = 1e9; for (const c of cols) cd = Math.min(cd, Math.hypot(c.x - foe.x, c.y - foe.y));
              const heavy = foe.d.hvy || foe.type === 'brute' || foe.type === 'charger' || foe.type === 'spewer' || foe.type === 'titan';
              if (p.nades > 0 && d > 170 && d < 420 && cd > 190 && (k >= 4 || heavy)) { click(foe.x, foe.y); throwGrenade(); }
              else if (S.call && !CM.ready && d > 200 && d < 370 && cd > 280 && (k >= 4 || heavy)) for (const id of heavy ? ['precision', 'strafe'] : ['strafe', 'precision']) { const c = CALLIN_BY_ID[id]; if (G.active.includes(c) && callinReady(c)) { openMenu(); for (const ch of c.code) menuArrow(ch); if (CM.ready) { click(foe.x, foe.y); throwBeacon(); CM.ready = null; } break; } }
            }
          }
          if (E.open && n % 30 === 0 && cols.length) { const c = CALLIN_BY_ID.sentry; if (G.active.includes(c) && callinReady(c)) { const m = { x: cx * 0.5 + last.x * 0.5, y: cy * 0.5 + last.y * 0.5 }, l = Math.hypot(last.x - door.x, last.y - door.y) || 1; const q = { x: m.x - (last.y - door.y) / l * 90, y: m.y + (last.x - door.x) / l * 90 }; if (d2(q.x, q.y, p.x, p.y) < 360 ** 2) { openMenu(); for (const ch of c.code) menuArrow(ch); if (CM.ready) { click(q.x, q.y); throwBeacon(); CM.ready = null; } } } }
          click(ax, ay);
          /* feet */
          const d = Math.hypot(T.x - p.x, T.y - p.y), via = w.h25 && typeof h25Path === 'function' ? h25Path(nav, p.x, p.y, p.r, T.x, T.y, dt) : null; let mx = 0, my = 0;
          if (d > (tight ? 6 : 24)) { const q = via && d > 40 ? via : T, l = Math.hypot(q.x - p.x, q.y - p.y) || 1; mx = (q.x - p.x) / l; my = (q.y - p.y) / l; }
          if (foe && !tight) { const fx = foe.x - p.x, fy = foe.y - p.y, l = Math.hypot(fx, fy) || 1; if (l < 80 + foe.r) { mx -= fx / l * 1.2; my -= fy / l * 1.2; } }
          if (S.guard && !tight) { // a decent player backs off from what is on him, circling the group, and sidesteps a charge
            let rx = 0, ry = 0; for (const a of G.aliens) { if (a.hp <= 0 || a.under || a.emerge > 0 || !(a.aggro || a.prey)) continue; const ax = p.x - a.x, ay = p.y - a.y, l = Math.hypot(ax, ay) || 1, big = tdHeavy(a), R = a.r + (big ? 110 : 8) + (p.hp < 45 ? 70 : 0); if (l < R) { const k = (1 - l / R) * (big ? 2.4 : 1.4), sd = big ? 0.9 : 0.35; rx += (ax / l - ay / l * sd) * k; ry += (ay / l + ax / l * sd) * k; } }
            const rl = Math.hypot(rx, ry); if (rl > 0.25) { const pull = cols.length ? clamp((d - 40) / 110, 0.25, 1.6) : 0.2; mx = mx * pull + rx / rl; my = my * pull + ry / rl; if (rl > 1.3 && p.stam > 0.2) keys.ShiftLeft = !foe || p.reloadT > 0 || rl > 2; }
          }
          if (n % 30 === 0) { if ((mx || my) && Math.hypot(p.x - lx, p.y - ly) < 22 && !G.termPanel) { side = Math.random() < 0.5 ? 1 : -1; sideT = 0.8; } lx = p.x; ly = p.y; }
          if (sideT > 0) { sideT -= dt; const ox = mx, oy = my; mx = -oy * side + ox * 0.2; my = ox * side + oy * 0.2; }
          if (mx > 0.3) keys.KeyD = true; if (mx < -0.3) keys.KeyA = true; if (my > 0.3) keys.KeyS = true; if (my < -0.3) keys.KeyW = true;
          if (!foe && (d > 260 || !cols.length && d > 160) && p.stam > 0.3) keys.ShiftLeft = true;
        }
        if (G.stop > 0) G.stop = 0;
        G.t += dt; t += dt; updateZoom(dt); buildAlienGrid(); updatePlayer(dt); updateAliens(dt); buildAlienGrid(); updateBullets(dt); updateCallins(dt); updateEffects(dt); updateMission(dt);
        G.cam.x = p.x; G.cam.y = p.y; G.cam.z = groundZ(p.x, p.y);
        if (p.dead && !was) deaths++; was = p.dead;
        const pan = E.cols.length > 20; if (pan) E.cols = E.cols.filter(c => c.st !== 'gone');
      }
      const how = E.done ? 'won' : E.failed ? 'lost' : G.result ? 'lost (' + G.failWhy + ')' : 'time up';
      return { win: !!E.done, how, saved: E.saved, dead: E.dead, t, deaths, D, group: E.group };
    };
  });
  const set = opt('set', ''); if (set) await g.page.evaluate(s => { Object.assign(EVAC, JSON.parse(s)); }, set); // --set={"PREY":[1,1,2,2]}: try other EVAC numbers
  for (const level of levels) for (const skill of skills) for (const diff of diffs) {
    const out = []; const t0 = Date.now();
    for (let k = 0; k < runs; k += 5) out.push(...await g.page.evaluate(o => { const r = []; for (let i = o.k; i < Math.min(o.runs, o.k + 5); i++) r.push(runEvac({ ...o, seed: o.seed + i })); return r; }, { level, diff, skill, whistle, seed, runs, k }));
    if (!out[0]) { console.log('level', level, 'has no evacuation'); continue; }
    const m = f => (out.reduce((s, r) => s + f(r), 0) / out.length), D = {}, H = {}; for (const r of out) { const h = r.how.replace(/ \(Too.*/, ''); H[h] = (H[h] || 0) + 1; } for (const r of out) for (const k in r.D) D[k] = (D[k] || 0) + r.D[k];
    console.log(`L${level} ${skill.padEnd(8)} diff ${diff}: won ${(100 * m(r => +r.win)).toFixed(0)}%  out ${m(r => r.saved).toFixed(1)}  lost ${m(r => r.dead).toFixed(1)}  ${m(r => r.t).toFixed(0)} s  deaths ${m(r => r.deaths).toFixed(1)}  killed by ${JSON.stringify(D)}  ${JSON.stringify(H)}  (${((Date.now() - t0) / 1000 / out.length).toFixed(1)} s a run)`);
    if (!quiet) console.log('   ' + out.map(r => r.how + ' ' + r.saved + '/' + r.dead + ' ' + r.t.toFixed(0) + 's').join(', '));
  }
} finally { await g.close(); }
