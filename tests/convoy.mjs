// The Long Haul (js/06h-convoy.js): the road on many maps, the whole trip, losing it, dying on the way, a clean retry.
//   node tests/convoy.mjs [routes]     routes: only print the road of every level
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
const only = process.argv[2] === 'routes', g = await game({ freeze: true });
try {
  for (const view of only ? [''] : ['', '?view=25d']) {
    const page = view ? await g.open(view) : g.page;
    page.on('console', m => m.type() === 'warning' && console.log(m.text()));
    const R = await page.evaluate(({ view }) => {
      const bad = [], list = [], from = G.level;
      for (const L of view ? [4, 15, 16, 21, 30] : [4, ...Array.from({ length: 28 }, (_, i) => i + 13)]) {
        if (campBoss(L)) continue; const t0 = performance.now(), pm = planMain; planMain = q => q === L ? 'convoy' : 'uplink'; const w = genWorld(L); planMain = pm; const ms = performance.now() - t0; // later sectors: force it
        if (campBoss(L)) continue; if (w.main !== 'convoy') { bad.push('level ' + L + ' plays ' + w.main); continue; }
        const C = w.convoy, d = C.L - CONVOY.S0, near = { rock: 1e9, nest: 1e9, bend: 0 }; G.world = w;
        if (d < 1750 || d > 2600) bad.push('level ' + L + ': road of ' + Math.round(d));
        const post = mxKeep; let hit = '';
        for (let s = CONVOY.S0 - 60; s <= C.L + 40; s += 16) {
          const q = cvAt(C, s, {}), a = cvAt(C, s + 48, {}).ang, b = cvAt(C, s - 48, {}).ang; near.bend = Math.max(near.bend, Math.abs(angDiff(a, b)));
          for (const r of w.rocks) near.rock = Math.min(near.rock, Math.hypot(r.x - q.x, r.y - q.y) - r.r); for (const n of w.nests) near.nest = Math.min(near.nest, Math.hypot(n.x - q.x, n.y - q.y));
          for (const m of w.pools.concat(w.maws)) if (d2(m.x, m.y, q.x, q.y) < (m.r + 40) ** 2) hit = 'pool'; if (q.x < 200 || q.y < 200 || q.x > w.W - 200 || q.y > w.H - 200) hit = 'edge';
          for (const o of w.pois || []) if (d2(o.x, o.y, q.x, q.y) < (POI_DEF[o.k].solid + 40) ** 2) hit = 'site ' + o.k; for (const o of w.outposts || []) if (d2(o.x, o.y, q.x, q.y) < 130 * 130) hit = 'installation ' + o.k;
          for (const o of w.props) if (d2(o.x, o.y, q.x, q.y) < 90 * 90) hit = 'prop'; if (d2(q.x, q.y, w.extract.x, w.extract.y) < 200 * 200) hit = 'pad';
          for (const m of MX.all) if (m.id !== 'convoy' && m.keep && m.on(w)) for (const k of m.keep(w)) if (k[2] > 60 && d2(k[0], k[1], q.x, q.y) < 110 * 110) hit = 'module ' + m.id;
          if (w.h25) for (const v of [-32, 0, 32]) { const e = cvSide(q, 0, v); if (h25Cliff(e.x, e.y)) hit = 'cliff'; }
        }
        if (hit) bad.push('level ' + L + ': road runs into a ' + hit); if (near.rock < 38) bad.push('level ' + L + ': rock ' + Math.round(near.rock) + ' from the road'); if (near.bend > 1.55) bad.push('level ' + L + ': bend of ' + near.bend.toFixed(2));
        for (const q of C.stops) for (const z of [q.stash, q.con].filter(Boolean)) if (!segClear(w, q.x, q.y, z.x, z.y, 12)) bad.push('level ' + L + ': no straight walk to the ' + q.k);
        list.push([L, w.faction, Math.round(d), 'cut ' + C.cut, 'rock ' + Math.round(near.rock), 'nest ' + Math.round(near.nest), 'bend ' + near.bend.toFixed(2), 'dock-pad ' + Math.round(Math.hypot(C.dock.x - w.extract.x, C.dock.y - w.extract.y)), 'lz ' + Math.round(Math.hypot(C.path[0].x - w.start.x, C.path[0].y - w.start.y)), Math.round(ms) + 'ms'].join('  '));
      }
      return { bad, list };
    }, { view });
    if (only) console.log(R.list.join('\n')); assert.deepEqual(R.bad, [], 'roads ' + view);
    if (only) break;
    const out = await page.evaluate(() => {
      const ok = {}, step = (sec, f) => { for (let i = 0; i < sec * 30; i++) { const dt = 1 / 30; G.t += dt; for (const a of G.aliens) if (!a.cv && !f) a.hp = 0; buildAlienGrid(); updatePlayer(dt); updateAliens(dt); buildAlienGrid(); updateBullets(dt); updateCallins(dt); updateEffects(dt); updateMission(dt); updateHUD(dt); if (f && f() === false) return i / 30; } return sec; };
      const go = () => { SAVE.level = 4; startMission(4); G.state = 'play'; G.intro = null; G.player.dropT = 0; G.player.inv = 1e9; return G.world.convoy; };
      const p = () => G.player, put = q => { p().x = q.x; p().y = q.y; p().hp = 100; p().dead = false; }, press = () => { const s = interact(); if (G.termPanel) for (const ch of G.termPanel.t.code) termArrow(ch); return s; };
      let C = go(); const flank = () => put(cvSide(C, 0, 60)); const clean = JSON.stringify([C.st, C.hp, C.s, C.stops.map(q => [q.done, q.seen, q.hp, !!q.foes])]);
      flank(); press(); ok.starts = C.st === 'roll' && !!C.cart; const s0 = C.s; for (let k = 0; k < 6; k++) { flank(); step(0.5); } ok.rolls = C.s > s0 + 15; const z = C.s; put({ x: C.x + (C.x > 1800 ? -900 : 900), y: C.y }); step(2); ok.waits = C.s < z + 12 && C.why === 'far';
      // the four stops, each its own way
      const B = C.stops[0]; C.s = B.s - 300; cvPlace(C); flank(); step(0.2); explode(cvBlockAt(C, B).x, cvBlockAt(C, B).y, 60, 200, true); explode(cvBlockAt(C, B).x, cvBlockAt(C, B).y, 60, 220, true); explode(B.at.x, B.at.y, 60, 220, true); step(0.1); ok.blockEarly = B.done && !B.here;
      const P = C.stops[1]; C.s = P.s - 1; cvPlace(C); flank(); step(0.5); ok.breaks = P.here && !!P.part; C.waveT = 99; put(P.part); step(0.1); ok.carries = !!carrying(); flank(); step(0.2); ok.holds = P.fit > 14 && !P.done; step(17, () => { flank(); }); ok.fixed = P.done && !carrying();
      const A = C.stops[2]; C.s = A.s - 500; cvPlace(C); flank(); step(0.5); ok.lurk = A.foes && A.foes.length >= 4 && !A.foes.some(a => a.aggro); for (const a of A.foes) a.hp = 0; step(0.2); ok.scouted = A.done && !A.sprung;
      const T = C.stops[3]; C.s = T.s - 200; cvPlace(C); put(cvSide(Object.assign({}, T.con, { ang: 0 }), 34, 0)); step(0.1); for (const a of T.foes || []) a.hp = 0; press(); step(0.2); ok.gate = T.done && T.unlocked;
      ok.reward = !!(G.bonus && G.bonus.napalm2); C.s = C.L - 3; cvPlace(C); flank(); C.waveT = 99; const sec = step(12, () => { flank(); return C.st !== 'done'; }); ok.docks = C.st === 'done' && sec > 4; for (let k = 0; k < 4; k++) spawnAlien('bailiff', C.dock.T.x + 300, C.dock.T.y + 60 * k, true, true); C.pulse = { r: 20, hit: new Set() }; const n0 = G.kills; step(1.4, () => true); ok.pulse = G.kills >= n0 + 4; ok.done = mainDone();
      // retry, ambush walked into, death on the way, the fire, the loss
      C = go(); ok.clean = MX.siege.filter(T => T.v).length === 2 && !EMP.list.length && !G.termPanel && JSON.stringify([C.st, C.hp, C.s, C.stops.map(q => [q.done, q.seen, q.hp, !!q.foes])]) === clean;
      flank(); press(); for (const q of C.stops.slice(0, 2)) q.done = true; C.waveT = 99; const A2 = C.stops[2]; C.s = A2.s - 400; cvPlace(C); flank(); step(0.3); C.s = A2.s - 61; for (let i = 0; i < 20 && !A2.sprung; i++) { flank(); step(0.2); } ok.sprung = A2.sprung && C.hp < C.max && C.hp > C.max * 0.6; for (const a of G.aliens) a.hp = 0; step(1); ok.beaten = A2.done;
      C.hp = 5; cvHurt(C, 50); ok.burns = C.burn > 30 && G.result == null; const b0 = C.burn; p().inv = 0; p().dead = true; G.lives = 3; p().respawnT = 3; step(1.5); ok.deathWaits = C.burn === b0 && G.result == null; p().dead = false; p().dropT = 0; p().hp = 100; p().inv = 1e9; flank(); step(0.1); press(); step(5, () => { flank(); }); ok.putOut = C.burn === 0 && C.hp > C.max * 0.4;
      C.hp = 1; cvHurt(C, 50); ok.shorter = C.burn < b0; put({ x: C.x + 200, y: C.y }); step(C.burn + 1, () => { p().hp = 100; return G.result == null; }); ok.lost = G.result === 'lose' && /hauler/i.test(G.failWhy || '');
      startMission(1); G.state = 'play'; ok.noLeak = !G.world.convoy && !MX.siege.some(T => T.v) && !EMP.list.length; return ok;
    });
    for (const k in out) assert.ok(out[k], (view || 'top-down') + ': ' + k);
    console.log((view || 'top-down') + ' ok: ' + Object.keys(out).length + ' checks, ' + R.list.length + ' roads');
  }
} finally { await g.close(); }
