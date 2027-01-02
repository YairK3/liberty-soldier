// Black Ledger (js/06h-heist.js): placement over many levels, the quiet way, the alarm, the run, death in the middle, the way out, retry, no leaks.
//   node tests/heist.mjs
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
const g = await game({ freeze: true });
try {
  for (const view of ['', '?view=25d']) {
    const page = view ? await g.open(view) : g.page, at = view || 'top-down';
    const bad = await page.evaluate(tilt => {
      const bad = [], ok = (v, m) => { if (!v) bad.push(m); }, old = CAMP_PLAN[5]; CAMP_PLAN[5] = { ...old, main: 'heist' };
      const step = (sec, fn) => { for (let i = 0; i < sec * 30; i++) { const dt = 1 / 30; if (fn) fn(); G.t += dt; buildAlienGrid(); updatePlayer(dt); updateAliens(dt); buildAlienGrid(); updateBullets(dt); updateCallins(dt); updateEffects(dt); updateMission(dt); updateHUD(dt); } };
      const cards = () => hsCards(G.world, (c, t, n, sub) => '[' + t + '|' + n + '|' + sub + ']');
      const go = (o, lone = true) => { const p = G.player; p.x = o.x; p.y = o.y; p.vx = p.vy = 0; if (lone) for (const a of G.aliens) a.hp = 0; p.hp = 100; };
      const fresh = () => { startMission(6); G.state = 'play'; G.intro = null; G.hz = null; G.world.weather = null; WX.px = WX.py = 0; const p = G.player; p.dropT = 0; p.climbT = 0; return [G.world, G.world.heist, p]; };
      // --- placement
      const keep = window.mainFor, keepF = window.__faction; window.__faction = 'tithe';
      for (const L of tilt ? [6, 20] : [6, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40]) {
        window.mainFor = l => l === L ? 'heist' : keep(l); const w = genWorld(L); window.mainFor = keep; G.world = w; const H = w.heist, n = 'level ' + L + ': ';
        ok(H && H.routes.length === 3 && H.routes.every(r => r.length >= 3), n + 'three routes'); if (!H) continue;
        ok(Math.hypot(H.x - w.extract.x, H.y - w.extract.y) > 950 && Math.hypot(H.x - w.start.x, H.y - w.start.y) > 700, n + 'compound too close to a landing zone');
        const R = footRoutes(w), can = (o, r) => R(o, r).length > 0;
        ok(can(H.pad, 40) && can(H.con, 60) && can(H.lz, 40) && can(w.extract, 90) && H.pots.every(q => can(q, 70)) && H.routes.flat().every(q => can(q, 40)), n + 'something is out of reach');
        const inside = () => footRoutes(w)(H.pad, 40).length > 0; hsSet(H.frontG, false); ok(!inside(), n + 'the walls leak'); hsSet(H.hatchG, true); ok(inside(), n + 'hatch leads nowhere'); hsSet(H.hatchG, false); damageGate(H.weak, 999); ok(inside(), n + 'broken wall leads nowhere');
      }
      window.__faction = keepF;
      // --- the quiet way
      let [w, H, p] = fresh();
      ok(w.main === 'heist' && nestNeed(w) === 0, 'mission 6 is the heist and needs no nest'); ok(H.need === (G.diffIdx ? 3 : 2) && H.bear.every(b => b.a && b.a.hp > 0), 'bearers walk'); ok(H.guards.length >= 4, 'guards stand');
      const pos0 = H.bear.map(b => [b.a.x, b.a.y]); step(14, () => { p.hp = 100; }); ok(H.bear.some((b, i) => Math.hypot(b.a.x - pos0[i][0], b.a.y - pos0[i][1]) > 60), 'bearers move along their routes');
      const b0 = H.bear[0]; p.x = b0.a.x - Math.cos(b0.a.ang) * 20; p.y = b0.a.y - Math.sin(b0.a.ang) * 20; b0.a.sus = 0; b0.a.aggro = false; buildAlienGrid(); ok(tryTakedown(b0.a, p) && b0.plate.out, 'a silent takedown drops the plate'); go(b0.plate); step(0.1); ok(H.got === 1, 'plate picked up');
      go(H.pad); ok(hsInteract(w, p) && !H.job && H.st === 'plates', 'the vault wants all plates');
      for (const b of H.bear.slice(1)) { b.a = null; step(0.1); ok(b.plate.out, 'a bearer gone some other way still leaves the plate'); go(b.plate); step(0.1); } ok(H.got === 3, 'three plates');
      // hatch by code, then the locks
      go(H.con); p.x += HS_N[H.hatch][0] * 22; p.y += HS_N[H.hatch][1] * 22; interact(); ok(G.termPanel && G.termPanel.t === H, 'hatch panel'); for (const c of H.code) termArrow(c); step(0.2); ok(H.hatchG.broken, 'code opens the hatch');
      ok(!lineOfSight(H.x + H.R + 60, H.y + 120, H.x + H.R - 60, H.y + 120) || H.crack === 1, 'walls hide you');
      go(H.pad); interact(); ok(H.job && H.job.k === 'turn', 'locks start turning'); step(12); ok(H.turned > 11, 'they turn'); p.x += 200; step(0.2); ok(!H.job, 'walking off stops them'); go(H.pad); interact(); ok(H.job && H.job.t > 11, 'and they keep their place');
      step(19); ok(H.st === 'grab' && H.vault.open && H.ghost, 'vault open, no alarm: bonus'); ok(/TAKE THE LEDGER/.test(cards()), 'row says take it');
      step(0.5); ok(H.st === 'grab', 'nothing is lifted until he says so'); go(H.L); interact(); step(0.1); ok(H.st === 'run' && carrying() === H.L && !H.frontG.broken && p.cur === 2, 'lifting the ledger: lockdown, gate down, sidearm'); ok(MX.by.heist.busy(w), 'busy during the run');
      // smoke with full hands does not drop it
      go(H.pots[0]); interact(); ok(H.pots[0].used && G.smokes.length && H.L.carried, 'smoke while carrying');
      // death: it lies where he fell, no squads meanwhile
      const sent = H.sent; p.inv = 0; p.hp = 1; hurtPlayer(500); step(0.2, () => { }); ok(p.dead && !H.L.carried && H.L.dropped, 'dead: ledger on the ground'); const spot = [H.L.x, H.L.y]; step(2); ok(H.sent <= sent + 1, 'no new squads while dead'); { const o = []; hsPoints(w, o); ok(o.some(q => q[3] === 'LEDGER'), 'ledger marked'); }
      for (let i = 0; i < 40 && (p.dead || p.dropT > 0); i++) step(0.5, () => { G.aliens.length = 0; }); ok(!p.dead && spot[0] === H.L.x && spot[1] === H.L.y, 'it waits for him'); go(H.L); step(0.1); ok(H.L.carried, 'picked up again');
      // the rover takes it along
      step(4, () => { p.hp = 100; G.aliens.length = 0; }); ok(H.rover && roverAlive(H.rover), 'the rover came down'); if (H.rover) { step(1.5, () => { G.aliens.length = 0; }); go({ x: H.rover.x + 34, y: H.rover.y }); interact(); ok(p.car === H.rover && H.L.car === H.rover, 'ledger rides along'); exitRover(p, false); step(0.1); ok(!p.car && H.L.carried, 'and gets out with him'); interact(); step(0.1); }
      if (H.L.car) exitRover(p, false); step(1.5, () => { G.aliens.length = 0; }); if (!H.L.carried) { go(H.L); step(0.1); } go(w.extract); step(0.2); ok(H.st === 'done' && mainDone() && G.phase === 'exfil' && !carrying(), 'delivered at the pad: extraction opens');
      // --- the loud way
      [w, H, p] = fresh(); ok(H.st === 'plates' && !H.got && H.frontG.broken && !H.hatchG.broken && !H.weak.broken && !H.sq.length && !H.job && !H.L.out && H.pots.every(q => !q.used), 'a retry starts clean');
      const far = () => { p.x = H.x; p.y = H.y + 40; p.hp = 100; }; G.aliens = G.aliens.filter(a => H.guards.includes(a)); const wit = H.guards[0]; far(); wit.x = p.x + 60; wit.y = p.y; wit.aggro = wit.spotted = true; step(0.3, far); ok(H.al.s === 2 && /KILL THE GUARDS/.test(cards()), 'seen: a countdown, not an alarm');
      for (const a of H.guards) if (a.aggro) a.hp = 0; for (const a of H.guards) if (a.hp > 0) { a.x = 100; a.y = 100; a.aggro = a.spotted = false; a.sus = 0; } step(2.5, far); ok(H.al.s < 2 && !H.al.ever, 'the witnesses dropped in time: no alarm');
      const w2 = H.guards.find(a => a.hp > 0); step(10, () => { far(); if (w2.hp > 0) { w2.aggro = w2.spotted = true; w2.stun = 1; w2.x = p.x + 80; w2.y = p.y; w2.hp = 50; } }); ok(H.al.s === 3 && H.al.ever && H.al.n >= 1, 'left alone they raise it and a squad is called');
      for (const a of G.aliens) a.hp = 0; H.guards.length = 0; H.aware = 0; H.al.n = 3; step(HEIST.COOL + 3, () => { p.x = w.start.x; p.y = w.start.y; p.hp = 100; for (const a of G.aliens) a.hp = 0; }); ok(H.al.s < 2, 'out of sight it is called off');
      // the gate behind you
      go(hsAt(H, H.gap, 60, 36)); for (const q of G.aliens) q.hp = 0; const a = spawnAlien('bailiff', H.x, H.y + 60, true, true); a.emerge = 0; interact(); ok(!H.frontG.broken, 'the winch drops the gate'); p.x = hsAt(H, H.gap, 0, 200).x; p.y = hsAt(H, H.gap, 0, 200).y; step(6, () => { p.hp = 100; for (const q of G.aliens) if (q !== a) q.hp = 0; }); ok(a.hp <= 0 || hsIn(H, a), 'and keeps them in');
      go(hsAt(H, H.gap, 60, 36)); interact(); step(5); ok(H.frontG.broken, 'cranked up again');
      explode(H.weak.x + HS_N[H.crack][0] * 30, H.weak.y + HS_N[H.crack][1] * 30, 90, 400, true); ok(H.weak.broken, 'a blast opens the patched wall');
      // no softlock: inside with everything shut
      [w, H, p] = fresh(); H.got = 3; H.st = 'grab'; H.vault.open = true; H.L.out = true; go(H.L); interact(); step(0.1); ok(H.st === 'run', 'grabbed with no second way out'); go({ x: H.hatchG.x - HS_N[H.hatch][0] * 34, y: H.hatchG.y - HS_N[H.hatch][1] * 34 }); interact(); ok(H.hatchG.broken && H.L.carried, 'the lever inside works with full hands');
      ok(squadNames(), 'squad size'); function squadNames() { H.sq.length = 0; hsSquad(H, p, 1, 4); return H.sq[0].n >= 3 && H.sq[0].n <= 10; }
      draw(1 / 60);
      // --- nothing leaks into the next mission
      CAMP_PLAN[5] = old; startMission(1); G.state = 'play'; G.intro = null; G.player.dropT = 0; step(1); draw(1 / 60); ok(!G.world.heist && !G.world.gates && !carrying(), 'mission 1 is clean');
      return bad;
    }, !!view);
    assert.deepEqual(bad, [], at);
  }
  console.log('heist ok');
} finally { await g.close(); }
