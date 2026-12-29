// The pacing director (js/06g-pacing.js): every profile sends its own kind of attack, out of view and with a warning; quiet when it has to be;
// extra nests pay; nothing leaks into the next mission.   node tests/enemy-pacing.mjs            about 40 s
// node tests/enemy-pacing.mjs curves [minutes]   plays a walking, shooting soldier through every profile and prints how many hunt him, second by second
import { game } from './harness.mjs';
const CURVES = process.argv[2] === 'curves', MIN = +(process.argv[3] || 8), ONLY = process.argv[4];
const g = await game({ freeze: true }); let bad = [];
const install = () => {
  const LV = { calm: 5, hunted: 5, swarm: 5, ambush: 5, hunt: 5, stealth: 5, siege: 5, war: 5, boss: 5 };
  window.PT = {
    frame() { G.zoom = 1; simulationStep(); G.cam.x = G.player.x; G.cam.y = G.player.y; },
    // a mission with this pace, no nests, no idle enemies, no surprises, the soldier in open country
    go(pace, L = LV[pace] || 5) {
      CAMP_PLAN[L - 1].pace = pace; SAVE.level = L; startMission(L); G.state = 'play'; G.intro = null; G.hz = null; EV.slots = 0;
      const p = G.player, w = G.world; p.dropT = p.climbT = 0; p.reinforce = 0; for (const a of G.aliens) if (!a.alpha) a.hp = 0; for (const a of G.aliens) if (a.alpha) { a.frozen = true; }
      w.outposts.length = 0; if (w.roost) w.roost.dead = true; for (const q of w.pois) q.done = true;
      for (let i = 0; i < 3000; i++) { const x = rand(900, w.W - 900), y = rand(900, w.H - 900); if (evtOpen(x, y, 60) && w.nests.every(n => d2(x, y, n.x, n.y) > 1000 ** 2) && d2(x, y, w.start.x, w.start.y) > 700 ** 2 && (!w.den || d2(x, y, w.den.x, w.den.y) > 1100 ** 2)) { p.x = x; p.y = y; break; } }
      G.cam.x = p.x; G.cam.y = p.y; this.frame(); return w;
    },
    known() { G.detected = true; PACE.trace = 1; PACE.sneak = 9; },
    // first new enemies of the director: where they stood when they came
    watch() { const seen = new Set(G.aliens); return () => { const out = []; for (const a of G.aliens) if (!seen.has(a)) { seen.add(a); out.push(a); } return out; }; },
  };
};
try {
  await g.page.evaluate(install);
  if (CURVES) {
    for (const id of ONLY ? [ONLY] : ['calm', 'hunted', 'swarm', 'ambush', 'hunt', 'stealth', 'siege', 'war', 'boss']) {
      const r = await g.page.evaluate(([id, MIN]) => {
        const w = PT.go(id), p = G.player; let goal = null, stop = 0; const curve = [], dmg = []; let sum = 0, why = {}, came = 0, hot = 0; const fresh = PT.watch(), types = {}, at = [];
        for (const n of w.nests) { n.spawnT = 1e9; }
        for (let i = 0; i < MIN * 3600 && G.result == null; i++) {
          if (id === 'stealth' && i % 7200 === 3600) { const a = spawnAlien('skitter', p.x + 420, p.y, true, true); if (a) { a.spotted = true; G.detected = true; a.hp = a.max = 2500; } fresh(); } // every two minutes somebody sees him
          if (i === 600) PT.known();
          if (!goal || d2(p.x, p.y, goal.x, goal.y) < 60 * 60 || i % 1500 === 0) { for (let k = 0; k < 200; k++) { const x = rand(700, w.W - 700), y = rand(700, w.H - 700); if (evtOpen(x, y, 50) && w.nests.every(n => d2(x, y, n.x, n.y) > 950 ** 2) && d2(x, y, p.x, p.y) > 600 ** 2) { goal = { x, y }; break; } } stop = 3; }
          let foe = null, fd = 420 * 420, n = 0; for (const a of G.aliens) if (a.hp > 0 && !a.alpha && a.aggro) { n++; const d = d2(a.x, a.y, p.x, p.y); if (d < fd) { fd = d; foe = a; } }
          stop -= 1 / 60; if (goal && stop < 0 && !foe) { const l = Math.hypot(goal.x - p.x, goal.y - p.y) || 1; p.x += (goal.x - p.x) / l * 2.6; p.y += (goal.y - p.y) / l * 2.6; pushOut(p, p.r); PACE.trace = Math.min(1, PACE.trace + 0.0002); }
          if (foe && i % 9 === 0 && lineOfSight(p.x, p.y, foe.x, foe.y)) damageAlien(foe, 19, 1, 0, false, 2);
          const h0 = p.hp; p.dead = false; PT.frame(); if (p.hp < h0) sum += h0 - p.hp; p.hp = 100; p.weapons[0] && (p.weapons[0].ammo = 1);
          for (const a of fresh()) { types[a.type] = (types[a.type] || 0) + 1; came++; if (!at.length || i / 60 - at[at.length - 1] > 14) at.push(Math.round(i / 60)); }
          if (i % 60 === 0) { const S = PACE, y = S.st !== 'rest' || S.t > 1.6 ? S.st : S.busy ? 'busy' : paceHidden() ? 'hidden' : S.heat > 0.5 ? 'heat' : 'nospot'; why[y] = (why[y] || 0) + 1; } if (i % 60 === 0) curve.push(n);
        }
        let lull = 0, l = 0; for (const v of curve) { l = v ? 0 : l + 1; lull = Math.max(lull, l); }
        const bars = []; for (let i = 0; i < curve.length; i += 10) bars.push(Math.max(...curve.slice(i, i + 10)));
        return { id, came, peaks: PACE.n, top: Math.max(...curve), dmg: Math.round(sum), quiet: Math.round(100 * curve.filter(v => !v).length / curve.length), lull, types: JSON.stringify(types) + ' ' + JSON.stringify(why), at: at.join(' '), bars: bars.map(v => v > 9 ? '#' : v || '.').join('') };
      }, [id, MIN]);
      console.log(`${r.id.padEnd(8)} came ${String(r.came).padStart(3)} in ${r.peaks} peaks, most at once ${r.top}, quiet ${r.quiet}%, longest lull ${r.lull} s, damage ${r.dmg}\n  ${r.bars}\n  at ${r.at}  ${r.types}`);
    }
  } else bad = await g.page.evaluate(() => {
    const bad = [], ok = (c, t) => { if (!c) bad.push(t); }, F = () => { PT.frame(); G.player.hp = 100; }, sec = (n, f) => { for (let i = 0; i < n * 60; i++) { if (f && f(i)) return true; F(); } return false; };
    const plan0 = CAMP_PLAN.map(q => q.pace);
    // every profile: a warning first, then enemies, never in view, from the side that was announced
    const seenN = {};
    for (const id in PACES) {
      PT.go(id); PT.known(); paceNow(); const p = G.player, P = PACES[id];
      if (id === 'stealth') { const a = spawnAlien('skitter', p.x + 480, p.y, true, true); a.hp = a.max = 9e4; a.spotted = true; }
      const fresh0 = PT.watch(); let told = -1, first = -1, inv = 0, n = 0, dirs = [], off = 0;
      sec(60, i => {
        if (id === 'stealth') { STL.hunt = STL.hunt || 1; }
        if (told < 0 && PACE.tells.length) { told = i / 60; dirs = PACE.tells.map(q => q.a); draw(1 / 60); }
        for (const a of fresh0()) { if (a.colo) continue; if (first < 0) first = i / 60; n++; if (inView(a.x, a.y, -10) && !a.dropIn && Math.abs(a.x - p.x) < 600 && G.breachEv.length === 0 && G.machDrops.length === 0) inv++; const b = Math.atan2(a.y - p.y, a.x - p.x); if (dirs.length && Math.min(...dirs.map(q => Math.abs(angDiff(q, b)))) > 1.5) off++; }
        return PACE.st === 'fade' && !G.breachEv.length && n > 0;
      });
      seenN[id] = n; ok(told >= 0, id + ': no warning'); ok(n > 1, id + ': nobody came'); ok(first - told >= P.tell - 0.5, id + ': warned only ' + (first - told).toFixed(1) + ' s ahead'); ok(!inv, id + ': ' + inv + ' appeared in view'); ok(off <= n * 0.25, id + ': ' + off + ' of ' + n + ' from another side');
      ok(G.maxAliens * 1.3 > G.aliens.length, id + ': too many');
      // the rest: once they are dead nothing comes for most of the shortest rest
      for (const a of G.aliens) if (!a.alpha) a.hp = 0; G.breachEv.length = G.machDrops.length = 0; PACE.lie.length = 0; ok(sec(45, () => PACE.st === 'rest'), id + ': no rest after the fight (' + PACE.st + ')');
      const t = PACE.t; ok(t > P.rest[0] * 0.5, id + ': rest of ' + t.toFixed(0) + ' s'); fresh0(); let more = 0; sec(Math.min(12, t - 2), () => { more += fresh0().length; }); ok(!more, id + ': ' + more + ' came during the rest');
    }
    ok(seenN.swarm > seenN.hunted * 1.8, 'a swarm is no bigger than a trail pack: ' + JSON.stringify(seenN));
    const none = (t, s, prep) => { PT.go('hunted'); PT.known(); paceNow(); const fresh = PT.watch(); prep(0); let n = 0; sec(s, i => { prep(i + 1); n += fresh().length; }); ok(!n, t + ': ' + n + ' were sent'); };
    none('sneaking', 12, () => { G.player.sneak = true; keys.AltLeft = true; PACE.sneak = 0; }); keys.AltLeft = false; G.player.sneak = false;
    none('unseen and still', 12, i => { if (!i) { G.detected = false; PACE.trace = 0; } });
    none('hold', 10, i => { if (!i) paceHold(11); });
    none('a surprise event', 8, () => { EV.live = EV.live || { id: 'pilot', d: { step() {} }, t: 99, hot: true, own: [] }; }); EV.live = null;
    none('a module\'s own defence', 8, i => { if (!i) mxAdd({ id: 'ptBusy', kind: 'core', busy: () => window.ptBusy }); window.ptBusy = true; }); window.ptBusy = false;
    none('extraction', 8, () => { G.phase = 'exfil'; }); G.phase = 'obj';
    // the soldier dies in the middle of a warning
    PT.go('hunted'); PT.known(); paceNow(); sec(8, () => PACE.st === 'tell'); ok(PACE.st === 'tell', 'no tell before the death'); { const f = PT.watch(); G.player.hp = 1; hurtPlayer(500); let n = 0; for (let i = 0; i < 600; i++) { PT.frame(); n += f().length; } ok(!n, 'they come although he just died'); ok(PACE.st === 'rest' && PACE.hold > 0, 'no breather after a death'); }
    // stealth: the alarm is silenced in time
    PT.go('stealth'); PT.known(); paceNow(); { const p = G.player, a = spawnAlien('skitter', p.x + 480, p.y, true, true); a.hp = a.max = 9e4; a.spotted = true; sec(10, () => PACE.st === 'tell'); ok(PACE.st === 'tell', 'stealth: being hunted raises no alarm'); sec(3); a.hp = 0; const f = PT.watch(); let n = 0; sec(12, () => { n += f().length; }); ok(!n, 'stealth: silenced, but a party still comes'); }
    PT.go('stealth'); PT.known(); paceNow(); { const f = PT.watch(); let n = 0; sec(15, () => { n += f().length; }); ok(!n, 'stealth: somebody comes although nobody hunts him'); }
    // an ambush does nothing to somebody who stays away, and all of it wakes at once
    PT.go('ambush'); PT.known(); paceNow(); sec(12, () => PACE.lie.length); ok(PACE.lie.length > 1, 'ambush: no pack'); { const L = PACE.lie.slice(); ok(L.every(a => !a.aggro), 'ambush: they do not wait'); L[0].aggro = true; F(); F(); ok(L.every(a => a.hp <= 0 || a.aggro), 'ambush: not all of them wake'); }
    // nests: characters, extra ones pay, the rest gets longer
    { SAVE.level = 3; startMission(3); G.state = 'play'; G.intro = null; const w = G.world; w.nestNeed = 1; ok(w.nests.every(n => NEST_KIN[n.kin]), 'a nest without a character'); ok(new Set(w.nests.map(n => n.kin)).size >= Math.min(3, w.nests.length), 'all nests alike');
      G.player.dropT = 0; const c0 = G.carried.c; const seal = n => { for (const h of n.holes) h.dead = true; n.dead = true; }; seal(w.nests[0]); F(); ok(G.carried.c === c0 && PACE.ease === 0, 'a nest that was needed pays'); if (w.nests[1]) { seal(w.nests[1]); F(); ok(G.carried.c === c0 + 2 && PACE.ease > 0, 'an extra nest pays nothing'); } }
    // retry and other modes start clean
    startMission(3); ok(PACE.st === 'rest' && !PACE.n && !PACE.ease && !PACE.out.length && !PACE.lie.length && !PACE.tells.length && PACE.w === G.world, 'something is left over after a retry');
    for (let L = 3, k = 0; L < 60 && k < 1; L++) { const w = genWorld(L); if (w.main !== 'blitz' && w.main !== 'erad') continue; k++; startMission(L); ok(!paceState().on && paceTrickle(G.world.nests[0]) === 1 && paceGuardType(G.world.nests[0]) === null && paceCall() === 1, w.main + ': the director is on'); }
    CAMP_PLAN.forEach((q, i) => { q.pace = plan0[i]; });
    return bad;
  });
} finally { await g.close(); }
if (!CURVES) { if (bad.length) { console.error('FAIL\n  ' + bad.join('\n  ')); process.exit(1); } console.log('pacing: ok'); }
