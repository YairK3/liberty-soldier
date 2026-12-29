// The Refrain (js/04o-refrain.js): node tests/enemies/refrain.mjs [flat|25d]. Under a minute: song, mending, interruption, death, retreat, alone, tutorial, drawing.
import assert from 'node:assert/strict';
import { game } from '../harness.mjs';
const only = process.argv[2];
for (const view of ['flat', '25d']) {
  if (only && only !== view) continue;
  const g = await game({ freeze: true, init: `window.__specials='refrain'` }), p = await g.open(view === '25d' ? '?view=25d' : '');
  const r = await p.evaluate(async () => {
    const out = {}, DT = 1 / 60; Math.random = mulberry32(7); SAVE.difficulty = 1; startMission(5); G.state = 'play'; G.intro = null; G.world.weather = null; G.hz = null; const P = G.player; P.dropT = 0;
    const step = (n, f) => { for (let i = 0; i < n; i++) { G.t += DT; G.time += DT; buildAlienGrid(); updatePlayer(DT); updateAliens(DT); buildAlienGrid(); updateBullets(DT); updateEffects(DT); specialsTick(DT); P.hp = 100; P.dead = false; if (f && f(i) === true) return i; } return -1; };
    // an open spot, so rocks don't decide the test
    const open = () => { let b = null, bn = 1e9; for (let i = 0; i < 400; i++) { const x = rand(700, G.world.W - 700), y = rand(700, G.world.H - 700); let n = 0; for (const k of G.world.rocks) if (d2(k.x, k.y, x, y) < 480 * 480) n++; for (const k of G.world.nests) if (d2(k.x, k.y, x, y) < 700 * 700) n += 5; if (n < bn && !navBlocked(x, y, 30, false)) { bn = n; b = { x, y }; } } return b; };
    const S0 = open(), clear = () => { G.aliens.length = 0; G.patrols = []; P.x = S0.x; P.y = S0.y; P.vx = P.vy = 0; P.hp = 100; P.dead = false; G.strikes.length = 0; RFR.pops.length = 0; };
    const put = (t, dx, dy) => { const a = spawnAlien(t, P.x + dx, P.y + dy, true, true); a.emerge = 0; a.shield = a.stalk = false; a.front = undefined; a.max = a.hp = a.d.hp; return a; };
    const hold = b => { b.stun = 0; b.atkT = 9; b.d === ALIENS.brute && (b.stT = 9); };
    // 1. it leads: keeps its distance, then sings; the bugs near it mend, the brute less, the titan not at all
    clear(); let a = put('refrain', 380, 0), sk = [put('skitter', 300, 40), put('spitter', 330, -60)], br = put('brute', 290, 0), ti = put('titan', 340, 120); a.sgT = 0.1;
    for (const b of [...sk, br, ti]) b.hp = b.max * 0.5; const h0 = [sk[1].hp / sk[1].max, br.hp / br.max, ti.hp];
    out.wind = step(240, () => a.state === RFS.wind); const t0 = G.t; let near = 1e9;
    out.sing = step(120, () => { hold(br); return a.state === RFS.sing; }); out.windTime = G.t - t0; out.linked = 0; let grow = 0, draws = 0;
    step(170, i => { out.linked = Math.max(out.linked, G.aliens.filter(b => b.rfM > 0).length); near = Math.min(near, Math.hypot(a.x - P.x, a.y - P.y)); grow = Math.max(grow, a.fan); if (i % 60 === 0) { G.cam.x = a.x; G.cam.y = a.y; draw(DT); draws++; } });
    out.mend = [sk[1].hp / sk[1].max - h0[0], br.hp / br.max - h0[1], ti.hp - h0[2]]; out.titanLed = !!ti.rfS; out.fan = grow; out.state = a.state; out.near = near;
    // 2. no stacking: two singers mend no faster than one
    clear(); a = put('refrain', 380, 30); let a2 = put('refrain', 380, -30), v = put('spitter', 340, 0); v.hp = 1; v.max = 1000; for (const q of [a, a2]) { q.state = RFS.sing; q.stT = 3; q.beatT = 0; }
    step(60, () => { v.atkT = 9; }); out.twoRate = (v.hp - 1) / v.max;
    // 3. a hit cuts the song and stuns it; the mending stops
    clear(); a = put('refrain', 380, 0); v = put('brute', 330, 0); v.stT = 99; v.hp = 100; a.state = RFS.sing; a.stT = 3; a.beatT = 0; step(20); out.ledBefore = v.rfM > 0; damageAlien(a, 20, 1, 0, false, 1); out.cut = [a.state === RFS.lead, a.stun > 0.5, v.rfM]; const h1 = v.hp; step(30); out.mendAfter = v.hp - h1; out.pop = RFR.pops.length;
    // 4. its death makes them falter
    clear(); a = put('refrain', 380, 0); const pack = [put('skitter', 330, 0), put('skitter', 340, 60), put('spitter', 330, -60)]; a.state = RFS.sing; a.stT = 3; a.beatT = 0; step(10); damageAlien(a, a.hp + 5, 1, 0, false, 1); out.falter = pack.map(b => [b.rfF > 0, b.stag > 0, b.rfS === null]); out.corpse = DECALS.some(d => d.on && d.kind === 3 && d.type === 'refrain');
    G.cam.x = P.x + 330; G.cam.y = P.y; step(5); draw(DT); G.t += 0.4; draw(DT);
    // 5. pressed: it backs off, then cowers, and only hits after a wind-up
    clear(); a = put('refrain', 150, 0); put('spitter', 420, 0).atkT = 99; const seen = new Set(); let d0 = 150, d1 = 0; step(150, () => { seen.add(a.state); d1 = Math.max(d1, Math.hypot(a.x - P.x, a.y - P.y)); }); out.back = seen.has(RFS.back) && d1 > d0 + 60;
    clear(); a = put('refrain', 40, 0); put('spitter', 420, 0).atkT = 99; a.bkT = 5; a.atkT = 0; let hp = 100, t1 = -1, hitAt = -1; for (let i = 0; i < 150 && hitAt < 0; i++) { P.hp = 100; const s = a.state; G.t += DT; buildAlienGrid(); updateAliens(DT); specialsTick(DT); if (a.state === RFS.lash && s !== RFS.lash) t1 = i; if (P.hp < 100) { hitAt = i; hp = P.hp; } draws || draw(DT); }
    out.lash = [(hitAt - t1) * DT, 100 - hp]; draw(DT);
    // 6. alone: hides for a while, then comes, always in bounded time
    clear(); a = put('refrain', 420, 0); const st = new Set(); out.comes = step(60 * 40, () => { st.add(a.state); return a.hp > 0 && a.state === RFS.lash; }) / 60; out.alone = [st.has(RFS.hide), st.has(RFS.last)];
    // 7. stun, burning, gas, smoke and losing you don't break it
    clear(); a = put('refrain', 300, 0); put('skitter', 260, 0); a.state = RFS.wind; a.stT = 0.5; a.stun = 1; step(3); out.stunCuts = a.state !== RFS.wind; a.burn = 1; a.slow = 1; step(90, i => { if (i % 30 === 0) draw(DT); }); out.alive = a.hp > 0;
    // 8. the tutorial: nothing happens
    clear(); a = put('refrain', 300, 0); put('skitter', 260, 0); a.sgT = 0; G.tut = { i: 0, frozen: [] }; const tu = G.tut; for (let i = 0; i < 60; i++) { G.t += DT; buildAlienGrid(); updateAliens(DT); specialsTick(DT); } out.tut = a.state; G.tut = null;
    // art: ready and really used
    out.art = !!REFRAIN25; if (REFRAIN25) { for (let i = 0; i < 200; i++) { const need = V25.on ? PAINT_SETS.find(s => s.name === 'refrain25').files('ash', G.world) : REFRAIN_TOP; if (need.length && need.every(n => pimg(n))) { out.loaded = need.length; break; } await new Promise(r => setTimeout(r, 50)); }
      clear(); a = put('refrain', 100, 0); G.cam.x = P.x; G.cam.y = P.y; let n = 0; if (V25.on) { pimg('sw25-legs-a'); await new Promise(r => setTimeout(r, 300)); const f = SWL25.types.refrain.body; SWL25.types.refrain.body = (...q) => { n++; return f(...q); }; } else { const f = window.swarmAlien; window.swarmAlien = (...q) => { const ok = f(...q); if (ok) n++; return ok; }; }
      for (const [s, fan] of [[1, 0], [3, 0.5], [4, 1], [8, 0]]) { a.state = s; a.fan = fan; a.stT = 0.3; a.beatT = 0.4; G.t += DT; draw(DT); } a.lashT = 0.2; G.t += DT; draw(DT); out.drawn = n; }
    // it only appears where the roster has it
    window.__specials = 'sforza'; out.elsewhere = V25.on ? PAINT_SETS.find(s => s.name === 'refrain25') ? PAINT_SETS.find(s => s.name === 'refrain25').files('ash', { level: 5, faction: 'bugs' }).length : 0 : 0;
    return out;
  });
  console.log(view, JSON.stringify(r));
  assert.ok(r.wind >= 0 && r.sing >= 0, 'it never sang'); assert.ok(r.windTime > 0.6 && r.windTime < 0.85, 'wind-up ' + r.windTime); assert.ok(r.linked >= 3 && !r.titanLed, 'links');
  assert.ok(r.mend[0] > 0.2 && r.mend[1] > 0.04 && r.mend[1] < 0.12, 'mending ' + r.mend); assert.ok(r.fan > 0.95);
  assert.ok(r.twoRate > 0.08 && r.twoRate < 0.13, 'two songs add up: ' + r.twoRate); assert.ok(r.ledBefore); assert.ok(r.cut[0] && r.cut[1] && !(r.cut[2] > 0), 'cut'); assert.ok(r.mendAfter < 0.01); assert.equal(r.pop, 1);
  assert.ok(r.falter.every(f => f.every(Boolean)), 'falter ' + JSON.stringify(r.falter)); assert.ok(r.corpse); assert.ok(r.back, 'retreat'); assert.ok(r.lash[0] >= 0.4 && r.lash[1] > 0, 'lash ' + r.lash);
  assert.ok(r.alone[0] || r.alone[1], 'alone'); assert.ok(r.comes >= 0 && r.comes < 35, 'comes ' + r.comes); assert.ok(r.stunCuts && r.alive); assert.equal(r.tut, 0);
  assert.ok(r.art && r.loaded, 'art'); assert.ok(r.drawn >= 5, 'drawn ' + r.drawn); assert.equal(r.elsewhere, 0);
  await g.close();
}
console.log('refrain: all good');
