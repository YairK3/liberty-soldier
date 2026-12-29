// Group tactics core (js/04n-tactics.js) on its own, without the factions' policies. `node tests/enemies/tactics.mjs [flat|25d]`
import assert from 'node:assert/strict';
import { game } from '../harness.mjs';
const only = process.argv[2], g = await game({ freeze: true });

const lib = () => {
  // the core alone: whatever the faction files registered is switched off
  TACT.P.bugs = {}; TACT.P.tithe = {};
  for (const n of ['swarmOn', 'titheOn']) if (typeof window[n] === 'function') window[n] = () => false;
  const T = window.T = {
    err: [],
    scene(level, diff, types, n, o = {}) { // n enemies in one bunch east of a soldier who aims at them
      SAVE.difficulty = diff; startMission(level); G.state = 'play'; G.intro = null; G.tut = null; G.aliens.length = 0; G.patrols = []; G.world.nestFree = true;
      for (const h of G.world.nests) h.t = 1e9;
      const P = G.player; P.dropT = 0; let x = P.x, y = P.y; if (o.at) [x, y] = o.at(); P.x = x; P.y = y; T.x = x; T.y = y; T.aim = o.aim || 0; TACT.losMax = 0;
      T.put(types, n, o.d || 420); return G.faction;
    },
    put(types, n, d, b = 0) {
      const P = G.player; let i = 0;
      for (let k = 0; k < 400 && i < n; k++) { const u = b + (k % 9 - 4) * 0.09, R = d + (k / 9 | 0) * 34, x = P.x + Math.cos(u) * R, y = P.y + Math.sin(u) * R; if (!tactOpen(x, y, 26)) continue; const a = spawnAlien(types[i % types.length], x, y, true, true); if (a) { a.emerge = 0; a.spotted = true; i++; } }
      return i;
    },
    step(n, f) {
      const P = G.player, d = 1 / 60;
      for (let i = 0; i < n; i++) {
        G.t += d; P.hp = 100; P.dead = false; P.x = T.x; P.y = T.y; P.ang = T.aim; P.inj = null; P.bleed = 0;
        buildAlienGrid(); updateAliens(d); buildAlienGrid(); updateBullets(d); updateEffects(d); updateMission(d); G.spawnT = 99;
        for (const k in TACT.n) if (TACT.n[k] > TACT.cap[k]) T.err.push(k + ' tokens ' + TACT.n[k] + '/' + TACT.cap[k]);
        if (f) f(i);
      }
    },
    sides(R) { const s = new Set(), P = G.player; for (const a of G.aliens) if (d2(a.x, a.y, P.x, P.y) < R * R) s.add(((Math.round(Math.atan2(a.y - P.y, a.x - P.x) / (Math.PI / 2)) % 4) + 4) % 4); return s.size; },
    roles() { const r = {}; for (const a of G.aliens) if (a.tc && a.tc.sq) r[a.tc.role] = (r[a.tc.role] || 0) + 1; return r; },
    inRock() { H25.climb = false; return G.aliens.filter(a => !a.state && !a.air && navBlocked(a.x, a.y, a.r * 0.6, false)).length; },
  };
};

async function view(q) {
  const page = await g.open(q); await page.evaluate(lib);
  const run = async (name, f, arg) => { const t = Date.now(), r = await page.evaluate(f, arg); console.log((q || 'flat') + ' · ' + name + ' ' + JSON.stringify(r) + ' ' + ((Date.now() - t) / 1000).toFixed(1) + 's'); return r; };
  const d25 = !!q;

  // squads, flanking from at least three sides, nobody stuck in a rock or left behind; budgets
  for (const lv of [5, 7]) {
    const r = await run('flank level ' + lv, lv => {
      const fac = T.scene(lv, 2, ['skitter', 'skitter', 'hunter'], 14, {}); let best = 0, fl = 0, rock = 0, at = 0, sq = [], jump = 0;
      const last = new Map();
      T.step(900, i => { const f = G.aliens.filter(a => a.tc && a.tc.role === 'flank').length; fl = Math.max(fl, f); if (i === 60) sq = TACT.squads.map(s => s.n);
        for (const a of G.aliens) { const l = last.get(a); if (l && Math.hypot(a.x - l[0], a.y - l[1]) > 25) jump++; last.set(a, [a.x, a.y]); }
        if (i % 15 === 0) { const s = T.sides(330); if (s > best) { best = s; at = i / 60; } rock = Math.max(rock, T.inRock()); } });
      const far = G.aliens.filter(a => Math.hypot(a.x - G.player.x, a.y - G.player.y) > 420).length;
      return { fac, sq, sides: best, at, fl, rock, far, n: G.aliens.length, jump, los: TACT.losMax, roles: T.roles() };
    }, lv);
    assert(r.sq.length && r.sq.every(n => n <= 12) && r.sq.reduce((a, b) => a + b, 0) === 14, 'everyone is in a squad of up to 12');
    assert(r.sides >= 3, 'flankers come from three sides'); assert(r.fl >= 3, 'flank role given');
    assert.equal(r.rock, 0, 'nobody inside a rock or cliff'); assert(r.far <= 1, 'nobody left behind'); assert.equal(r.jump, 0);
    assert(r.los <= 6, 'sight line budget');
  }

  // cover hides from him, the peek spot doesn't
  const c = await run('cover', () => {
    T.scene(6, 2, ['bailiff'], 10, { d: 340 }); const P = G.player, seen = new Set(); let n = 0, hid = 0, peek = 0, used = 0, shots = 0, busy = 0; const S0 = machBolt; machBolt = (...a) => { shots++; return S0(...a); };
    T.step(900, () => { let b = 0; for (const a of G.aliens) { if (a.state) b++; const v = a.tc && a.tc.cov; if (!v) continue; if (a.tc.role === 'cover' && Math.hypot(a.x - v.x, a.y - v.y) < 26 && !lineOfSight(a.x, a.y, P.x, P.y)) used++;
      const k = (v.x | 0) + ',' + (v.y | 0); if (seen.has(k)) continue; seen.add(k); n++; S25.who = null; if (!lineOfSight(v.x, v.y, P.x, P.y)) hid++; if (lineOfSight(v.px, v.py, P.x, P.y)) peek++; } busy = Math.max(busy, b); });
    machBolt = S0; return { n, hid, peek, used, shots, busy, cap: TACT.cap.fire, los: TACT.losMax, roles: T.roles(), sides: T.sides(500) };
  });
  assert(c.n >= 2, 'cover found'); assert.equal(c.hid, c.n, 'cover blocks his view'); assert.equal(c.peek, c.n, 'a clear shot beside it'); assert(c.used > 60, 'units stand in cover');
  assert(c.shots > 20, 'and still shoot'); assert(c.busy <= c.cap + 1, 'few fire at once'); assert(c.los <= 6);

  // a beaten squad falls back, for a few seconds, and comes back
  const m = await run('retreat', () => {
    T.scene(5, 2, ['skitter', 'spitter'], 9, { d: 300 }); T.step(90); for (const a of G.aliens.slice(0, 6)) a.hp = 0;
    let away = 0, max = 0, until = 0; T.step(660, i => { const L = G.aliens.filter(a => a.tc && (a.tc.role === 'retreat' || a.tc.role === 'regroup')); if (L.length) until = i / 60; max = Math.max(max, L.length); for (const a of L) away = Math.max(away, Math.hypot(a.x - T.x, a.y - T.y)); });
    return { max, away: away | 0, until, n: G.aliens.length, roles: T.roles() };
  });
  assert(m.max >= 1 && m.away > 330, 'they fall back'); assert(m.until < 8, 'and come back soon');

  // the soldier on a height, a cliff in reach
  if (d25) {
    const h = await run('height', () => {
      T.scene(5, 2, ['spitter'], 1, {}); const cl = G.world.h25.cliffs; let got = null, n = 0;
      for (const k of cl) { if (n >= 6) break; let q = null; for (let u = 0; u < 12 && !q; u++) { const x = k.x + Math.cos(u) * (k.r || 200) * 1.5, y = k.y + Math.sin(u) * (k.r || 200) * 1.5; if (tactOpen(x, y, 14) && h25At(x, y) < k.h - S25.HIGH) q = [x, y]; } if (!q) continue;
        n++; G.aliens.length = 0; tactStart(); T.x = G.player.x = q[0]; T.y = G.player.y = q[1]; if (!T.put(['spitter'], 5, 300)) continue; T.step(30); const s = TACT.squads[0]; if (!s) continue; s.highT = 0; for (let i = 0; i < 90 && !s.high; i++) { tactHighFor(s); T.step(1); }
        if (s.high) { S25.who = null; got = { up: h25Above(s.high.x, s.high.y, T.x, T.y) | 0, see: lineOfSight(s.high.x, s.high.y, T.x, T.y), way: h25Home(s.high.x, s.high.y, 0) };
          let on = 0; for (let i = 0; i < 40; i++) { for (const a of s.m) if (a) tactRole(a, 'high', 0, 3); T.step(15); on = Math.max(on, G.aliens.filter(a => h25Above(a.x, a.y, T.x, T.y) >= S25.HIGH).length); } got.on = on; if (on) break; } }
      return { n, got };
    });
    assert(h.got && h.got.up >= 14 && h.got.see && h.got.way, 'high ground with a view and a way up'); assert(h.got.on >= 1, 'somebody gets up there');
  }

  // difficulty, tutorial, overlay
  const e = await run('easy, tutorial, overlay', () => {
    T.scene(6, 0, ['bailiff'], 8, { d: 340 }); T.step(300); const easy = { cov: G.aliens.filter(a => a.tc && a.tc.cov).length, fire: TACT.cap.fire, melee: TACT.cap.melee };
    T.scene(5, 3, ['skitter', 'spitter', 'hunter', 'brute'], 12); T.step(60); window.__tactDebug = true; draw(1 / 60); window.__tactDebug = false; const ext = { fire: TACT.cap.fire, melee: TACT.cap.melee };
    T.scene(5, 2, ['skitter'], 6); G.tut = { i: 0 }; const u = updateMission; let steer = 0; for (let i = 0; i < 60; i++) { buildAlienGrid(); updateAliens(1 / 60); tactTick(1 / 60); for (const a of G.aliens) if (tactSteer(a, 1 / 60, G.player, 1, 0, 100, 1, 0, 50)) steer++; } const tut = { steer, squads: TACT.squads.length, on: TACT.on }; G.tut = null;
    return { easy, ext, tut, err: T.err.slice(0, 3) };
  });
  assert.equal(e.easy.cov, 0); assert(e.easy.fire < e.ext.fire && e.easy.melee < e.ext.melee); assert.deepEqual(e.tut, { steer: 0, squads: 0, on: false }); assert.deepEqual(e.err, [], 'tokens stay under the cap');

  // cost with 60 hunting units (the limit is loose: the machine may be busy)
  const p = await run('cost of 60', () => {
    T.scene(5, 3, ['skitter', 'skitter', 'hunter', 'spitter', 'skitter', 'brute'], 60, { d: 380 }); T.step(60); let ms = 0; const A = tactSteer, B = tactTick, F = h25FillField; let fill = 0, on = 0;
    h25FillField = (...a) => { fill++; return F(...a); };
    tactSteer = (...a) => { const t = performance.now(), r = A(...a); ms += performance.now() - t; return r; }; tactTick = d => { const t = performance.now(); B(d); ms += performance.now() - t; };
    const t0 = performance.now(); T.step(600); const all = performance.now() - t0; tactSteer = () => false; tactTick = () => {}; const t1 = performance.now(); T.step(600); const off = performance.now() - t1; tactSteer = A; tactTick = B; h25FillField = F;
    return { n: G.aliens.length, ms: +(ms / 600).toFixed(3), frame: +(all / 600).toFixed(2), without: +(off / 600).toFixed(2), fill, los: TACT.losMax, rock: T.inRock() };
  });
  assert(p.ms < 1.2, 'cost'); assert.equal(p.rock, 0);
  await page.close();
}
try { if (only !== '25d') await view(''); if (only !== 'flat') await view('?view=25d'); } finally { await g.close(); }
console.log('tactics ok');
