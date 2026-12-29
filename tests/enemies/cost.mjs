// What updateAliens costs with a crowd hunting the soldier, on a flat map and on one with heights. A tuning aid, not a pass/fail test.
//   node tests/enemies/cost.mjs [--n=60,120] [--level=5] [--level2=6] [--sec=20] [--reps=3] [--profile]
// Everything is seeded: the last column is a fingerprint of where all units ended up, so a change that should only be faster can be checked against it.
import { game } from '../harness.mjs';
const args = process.argv.slice(2), opt = (k, d) => { const a = args.find(q => q.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const N = opt('n', '60,120').split(',').map(Number), LV = [+opt('level', 5), +opt('level2', 6)], sec = +opt('sec', 20), reps = +opt('reps', 3);
const g = await game({ freeze: true }), { page } = g;
try {
  await page.evaluate(() => { GUIDE.end && GUIDE.end(); });
  const one = arg => page.evaluate(({ n, level, d25, sec }) => {
    window.__25d = d25; G.wantTut = false; deploy(); startMission(level); G.state = 'play'; G.intro = null; G.tut = null; G.hz = null;
    { let s = 1234 + n; Math.random = () => { let t = s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    const p = G.player, w = G.world, dt = 1 / 60, hf = w.h25; G.aliens.length = 0; G.patrols = []; G.breachEv = []; G.maxAliens = n * 2;
    // the soldier paces round a plateau (or the middle of the flat map) while the crowd comes from all sides
    const c = hf ? hf.cliffs[0] : { x: w.W / 2, y: w.H / 2, R: 200 }, R = c.R * 1.2 + 60;
    p.dropT = 0; p.dead = false; p.inv = 1e9;
    const mix = ['skitter', 'spitter', 'hunter', 'skitter', 'brute', 'spitter', 'charger', 'skitter', 'spewer', 'hunter'], put = t => { const a = t * 0.12, q = hf ? h25Spot(c.x + Math.cos(a) * R, c.y + Math.sin(a) * R, 12) : missionSpot(w, c.x + Math.cos(a) * R, c.y + Math.sin(a) * R, 14); p.x = q.x; p.y = q.y; p.vx = p.vy = 60; };
    put(0);
    for (let i = 0; i < n; i++) { const a = i * 2.4, r = 300 + (i * 37) % 420, q = missionSpot(w, clamp(p.x + Math.cos(a) * r, 60, w.W - 60), clamp(p.y + Math.sin(a) * r, 60, w.H - 60), 24), u = spawnAlien(mix[i % 10], q.x, q.y, true, true); if (u) u.emerge = 0; }
    const T = [], big = { t: 0 };
    for (let i = 0; i < sec * 60; i++) {
      G.t += dt; G.time += dt; put(i * dt); buildAlienGrid(); const t0 = performance.now(); updateAliens(dt); const t = performance.now() - t0; if (i > 30) T.push(t);
      buildAlienGrid(); for (const b of BULLETS) b.on = false; G.lobs.length = 0; G.machRockets.length = 0; for (const a of G.aliens) { a.hp = a.max; a.emerge = 0; }
    }
    let h = 0; for (const a of G.aliens) h = (Math.imul(h, 31) + Math.round(a.x * 100) * 7 + Math.round(a.y * 100)) | 0;
    const los = G.aliens.filter(a => a.los || a.mlos).length, units = G.aliens.length; T.sort((a, b) => a - b); return { mean: T.reduce((a, b) => a + b, 0) / T.length, p95: T[(T.length * 0.95) | 0], max: T[T.length - 1], units, los, fac: G.faction, hash: (h >>> 0).toString(16) };
  }, arg);
  await one({ n: 60, level: LV[0], d25: true, sec: 5 }); // warm up
  let cdp; if (args.includes('--profile')) { cdp = await page.context().newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); }
  console.log('map      faction  units  mean ms  p95    max    fingerprint');
  for (const level of LV) for (const d25 of [false, true]) for (const n of N) {
    if (cdp) await cdp.send('Profiler.start');
    let b = null; for (let i = 0; i < reps; i++) { const r = await one({ n, level, d25, sec }); if (!b || r.mean < b.mean) b = r; }
    console.log(`${d25 ? 'heights' : 'flat   '}  ${b.fac.padEnd(7)}  ${String(b.units).padEnd(5)}  ${b.mean.toFixed(3)}    ${b.p95.toFixed(2)}   ${b.max.toFixed(2)}   ${b.hash} (${b.los} see)`);
    if (cdp) {
      const { profile } = await cdp.send('Profiler.stop'), self = {}; const dts = profile.timeDeltas, ids = {}; for (const q of profile.nodes) ids[q.id] = q;
      profile.samples.forEach((s, i) => { const f = ids[s].callFrame, k = f.functionName + ':' + f.url.split('/').pop() + ':' + f.lineNumber; self[k] = (self[k] || 0) + dts[i]; });
      const tot = Object.values(self).reduce((a, b) => a + b, 0); console.log(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => '    ' + (v / tot * 100).toFixed(1).padStart(5) + '%  ' + k).join('\n'));
    }
  }
} finally { await g.close(); }
