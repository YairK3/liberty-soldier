// Checks every mission module (js/06f-plan.js): same map every time, clean restart, clear and reachable ground, both views draw it.
//   node tests/mission-modules.mjs [level ...]
import { game } from './harness.mjs';
const levels = process.argv.slice(2).map(Number).filter(Boolean);
const g = await game({ freeze: true });
let failed = 0;
try {
  for (const view of ['', '?view=25d']) {
    const page = view ? await g.open(view) : g.page;
    const bad = await page.evaluate(({ levels }) => {
      const bad = [], step = n => { for (let i = 0; i < n; i++) { const dt = 1 / 30; G.t += dt; buildAlienGrid(); updatePlayer(dt); updateAliens(dt); buildAlienGrid(); updateBullets(dt); updateCallins(dt); updateEffects(dt); updateMission(dt); updateHUD(dt); } };
      const finite = (o, path, seen) => { if (typeof o === 'number') { if (Number.isNaN(o)) bad.push(path + ' is NaN'); } else if (o && typeof o === 'object' && !seen.has(o) && seen.size < 3000) { seen.add(o); for (const k in o) finite(o[k], path + '.' + k, seen); } };
      for (const L of levels.length ? levels : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
        SAVE.level = L; const at = 'mission ' + L + ': ';
        const sig = () => { const w = genWorld(L); return JSON.stringify([w.main, w.optional, w.exit, mxKeep(w), w.pois.map(q => [q.k, q.x, q.y])]); };
        if (sig() !== sig()) bad.push(at + 'the map changes between two visits');
        const plan = CAMP_PLAN[L - 1]; if (genWorld(L).main !== plan.main) bad.push(at + 'plays ' + genWorld(L).main + ' instead of ' + plan.main);
        for (let k = 0; k < 2; k++) { startMission(L); G.state = 'play'; G.intro = null; G.player.dropT = 0; step(k ? 150 : 60); }
        const w = G.world; draw(1 / 60);
        for (const q of mxKeep(w)) if (!(q[0] > 0 && q[1] > 0 && q[0] < w.W && q[1] < w.H)) bad.push(at + 'reserved ground outside the map');
        for (const m of MX.all) if (m.on(w)) {
          const pts = []; if (m.points) m.points(w, pts);
          for (const q of pts) { if (!Number.isFinite(q[0] + q[1])) bad.push(at + m.id + ' has a marker at NaN'); G.player.x = q[0] + 90; G.player.y = q[1] + 60; G.cam.x = q[0]; G.cam.y = q[1]; G.cam.z = groundZ(q[0], q[1]); draw(1 / 60); }
          if (typeof w[m.id] === 'object') finite(w[m.id], at + 'w.' + m.id, new Set([w]));
        }
        __g.win(); if (G.phase !== 'exfil') bad.push(at + 'finishing every objective does not open extraction');
        step(30); draw(1 / 60);
      }
      return bad;
    }, { levels });
    for (const b of new Set(bad)) { failed++; console.log('FAIL ' + (view || 'top-down') + ' ' + b); }
  }
} finally { await g.close(); }
console.log(failed ? failed + ' problems' : 'mission modules ok');
process.exit(failed ? 1 : 0);
