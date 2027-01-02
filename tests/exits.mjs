// The endings of a mission (js/06g-exits.js): each one played to the ramp, with a death half way, a retry, no leaks,
// after the destroyer has left, with Express Pickup, in arcade mode and on the training range.
//   node tests/exits.mjs
import { game } from './harness.mjs';
const g = await game({ freeze: true });
let bad = [];
try {
  bad = await g.page.evaluate(() => {
    const bad = [], ok = (c, t) => { if (!c) bad.push(t); }, p = () => G.player;
    SAVE.diffSet = true; document.getElementById('diffPick')?.remove(); SAVE.difficulty = 1;
    const plan0 = CAMP_PLAN.map(q => q.exit), hurt0 = hurtPlayer;
    let immune = true; window.hurtPlayer = function (d, ...r) { return immune ? undefined : hurt0.call(this, d, ...r); };
    const calm = () => { for (const a of G.aliens) if (!a.colo) a.hp = 0; };
    // the objective row is the only text there is: at every moment of every ending it has to say what to do, and what it says has to be true
    const SEQ = {}, rows = () => { const o = []; exCards((c, t, n, sub) => { o.push([t, n || '', sub || '']); return 'x'; }); return o; };
    const row = () => {
      if (!G.world.exit || G.phase !== 'exfil' || G.result || p().dead) return; const o = rows(), id = EX.id, s = G.shuttle, t = o.length ? o[0][0] : '', d = Math.hypot(p().x - G.world.extract.x, p().y - G.world.extract.y), q = SEQ[id] = SEQ[id] || [];
      const say = t || '(nothing: ' + (s ? s.state : 'no Heron') + ')'; if (q[q.length - 1] !== say) q.push(say);
      ok(o.length === 1, id + ': ' + o.length + ' rows with the Heron ' + (s ? s.state : 'away')); if (!o.length) return;
      ok(t === t.toUpperCase() && t.split(' ').length <= 5 && !o[0][2], id + ': not an order: ' + t);
      const want = s && s.state === 'wait' ? (EX.phase === 'fix' ? 'PATCH THE ENGINES' : 'BOARD THE HERON') : id === 'flak' && exFlak().length ? 'DESTROY THE FLAK' : id === 'waveoff' && EX.phase === 'run' && d > 260 ? 'RUN TO THE NEW PAD' : id === 'burn' && EX.phase === 'run' ? 'RUN TO THE PAD' : G.extractT < 0 ? 'CALL THE HERON' : d > 260 ? 'GET TO THE PAD' : id === 'laststand' && t === 'MAN THE GUNS' && !EX.plan[0].sent ? t : 'HOLD THE PAD';
      ok(t === want, id + ': the row says ' + t + ', not ' + want); if (/PAD$|GUNS$/.test(t) && G.extractT >= 0 && !(id === 'burn' && EX.phase === 'run')) ok(/\d/.test(o[0][1]), id + ': no time on ' + t);
      if (id === 'burn' && EX.phase === 'run' && EX.warn > 0) ok(alertStrip().n === Math.ceil(EX.warn), 'burn: no seconds at the top');
    };
    const step = (sec, f, kill = true) => { for (let i = 0; i < sec * 20; i++) { const dt = 1 / 20; G.t += dt; if (f && f() === true) return true; if (kill && i % 10 === 0) calm(); buildAlienGrid(); updatePlayer(dt); updateAliens(dt); buildAlienGrid(); updateBullets(dt); updateCallins(dt); updateEffects(dt); updateMission(dt); if (G.result) return true; row(); } return false; };
    const at = (x, y) => { p().x = x; p().y = y; G.cam.x = x; G.cam.y = y; G.cam.z = groundZ(x, y); };
    const go = (L, id) => { CAMP_PLAN[L - 1].exit = id; SAVE.level = L; startMission(L); G.state = 'play'; G.intro = null; p().dropT = 0; __g.win(); return G.world; };
    const ramp = () => { const e = G.world.extract; at(e.x - 79, e.y); };
    const land = max => step(max, () => { const s = G.shuttle; updateHUD(1 / 20); return !!(s && s.state === 'wait'); });
    const board = id => { ramp(); step(0.9, ramp); ok(!G.result, id + ': boards in under a second'); step(0.4, ramp); ok(G.result === 'win', id + ': no win after a second on the ramp'); };
    const die = () => { p().hp = 0; killPlayer(); ok(p().dead, 'the test soldier did not die'); step(12, () => !p().dead && p().dropT <= 0); ok(!p().dead, 'no respawn'); };

    // plain: 60 s, 45 with the booster, two announced waves after the first
    { const w = go(1, 'heron'); at(w.extract.x, w.extract.y + 60); startExtraction(); ok(G.extractT === 60 && G.extractMax === 60, 'heron: not 60 s'); ok(EX.tell.length > 0, 'heron: no arrow for the first wave');
      step(20); ok(EX.plan[0].told && !EX.plan[0].sent, 'heron: wave 2 not announced ahead'); die(); ok(land(60), 'heron: never lands'); ok(EX.plan.every(q => q.sent), 'heron: a wave is missing'); board('heron'); }
    { SAVE.booster = 'pilot'; SAVE.unlocked = (SAVE.unlocked || []).concat('pilot'); const w = go(1, 'heron'); at(w.extract.x, w.extract.y + 60); startExtraction(); ok(G.extractT === 45, 'pilot: ' + G.extractT + ' s'); SAVE.booster = 'vitals'; }
    // wave-off: second pad, the old one stays drawn, the crate, a death on the run
    { const w = go(6, 'waveoff'), A = w.extract, B = w.exB; at(A.x, A.y + 60); startExtraction(); ok(step(60, () => EX.phase === 'run'), 'waveoff: never breaks off'); ok(w.extract === B && w.pads.includes(A), 'waveoff: pad not moved'); ok(G.pods.some(q => q.kind === 'supply'), 'waveoff: no crate on the way'); die(); at(B.x, B.y + 60); ok(land(60), 'waveoff: never lands at pad 2'); ok(Math.hypot(G.shuttle.x - B.x, G.shuttle.y - B.y) < 5, 'waveoff: lands elsewhere'); board('waveoff'); }
    // flak: nothing lands while a site stands; charges work after the destroyer has gone
    { const w = go(4, 'flak'); ok(exFlak().length === w.exFlak.length && exFlak().length >= 1, 'flak: no sites'); at(w.extract.x, w.extract.y + 60); startExtraction(); step(70, () => at(w.extract.x, w.extract.y + 60)); ok(G.extractT === 60 && !(G.shuttle && G.shuttle.state !== 'pass'), 'flak: lands under fire'); G.departed = true;
      for (const q of exFlak()) { at(q.x + OUT_DEF.aa.solid + 20, q.y); ok(outInteract(p()), 'flak: no charge'); at(q.x + 400, q.y); step(7, () => q.dead); ok(q.dead, 'flak: charge does not destroy it'); }
      ok(land(40), 'flak: never lands'); board('flak'); }
    { const w = go(4, 'flak'); for (const q of exFlak()) { q.hp = 1; outBlast && explode(q.x, q.y, 90, 900, true); } step(1); at(w.extract.x, w.extract.y + 60); if (!exFlak().length) { startExtraction(); ok(G.extractT <= 30, 'flak: no fast pickup for clearing it first'); } else bad.push('flak: explosives do nothing'); }
    // last stand: kit on the ground before the first wave
    { const w = go(5, 'laststand'); at(w.extract.x, w.extract.y + 40); startExtraction(); ok(G.extractT === 150, 'laststand: ' + G.extractT); step(9); ok(EMP.list.filter(q => q.kind === 'hmgnest' || q.k === 'hmgnest').length >= 1, 'laststand: no guns'); ok(!EX.plan[0].sent, 'laststand: no time to dig in'); die(); ok(land(170), 'laststand: never lands'); ok(EX.plan.every(q => q.sent), 'laststand: a wave is missing'); board('laststand'); }
    { const w = go(5, 'laststand'); G.departed = true; at(w.extract.x, w.extract.y + 40); const n = G.pods.length; startExtraction(); ok(G.pods.length === n, 'laststand: drops from a destroyer that has left'); ok(land(170), 'laststand: departed: never lands'); }
    // fire line: warned, catches only those behind it, waits for a pod, pods land ahead of it, stops at the pad
    for (const L of [3, 9]) { const w = go(L, 'burn'), e = w.extract, s = w.start; at(s.x, s.y); step(0.2); ok(EX.warn > 4 && EX.F - exDepth(p().x, p().y) > 400, 'burn: no warning'); step(5.2, () => { const l = exDist(p(), e); if (l > 900) at(p().x + (e.x - p().x) / l * 9, p().y + (e.y - p().y) / l * 9); });
      immune = false; p().hp = 100; const F0 = EX.F; at(e.x + EX.u.x * (EX.F - 200), e.y + EX.u.y * (EX.F - 200)); step(0.2); ok(p().hp > 90 || !(p().dead), 'burn: burns ahead of the line');
      let q = { x: e.x + EX.u.x * (EX.F + 120), y: e.y + EX.u.y * (EX.F + 120) }; if (q.x > 60 && q.y > 60 && q.x < w.W - 60 && q.y < w.H - 60) { at(q.x, q.y); step(0.5); ok(p().hp < 100, 'burn: harmless'); }
      p().hp = 0; if (!p().dead) killPlayer(); const F1 = EX.F; step(2); ok(Math.abs(EX.F - F1) < 20, 'burn: moves while you are dead'); step(12, () => !p().dead && p().dropT <= 0); ok(exDepth(p().x, p().y) < EX.F - 60, 'burn: pod lands in the fire'); immune = true;
      const k = step(60, () => { const l = exDist(p(), e); if (l > 60) at(p().x + (e.x - p().x) / l * 9, p().y + (e.y - p().y) / l * 9); return !!(G.shuttle && G.shuttle.state === 'wait'); }); ok(k, 'burn: Heron never comes'); ok(EX.F >= EXB.end - 1, 'burn: the pad burns'); step(5, ramp); ok(G.result === 'win', 'burn: no win'); }
    // damaged Heron: ramp shut until both engines are patched; a lost hull undoes work, never the mission
    { const w = go(2, 'wounded'), e = w.extract; at(e.x, e.y + 60); startExtraction(); ok(land(30), 'wounded: never lands'); step(2, ramp); ok(!G.result, 'wounded: boards a wreck');
      for (const f of EX.patch) { if (f === EX.patch[1]) die(); step(12, () => { at(f.x, f.y); keys.KeyE = true; return f.f >= 1; }); keys.KeyE = false; ok(f.f >= 1, 'wounded: no patch'); if (f === EX.patch[0]) { EX.siege.hp = 0; step(0.1); ok(f.f < 1 && f.f >= 0.4, 'wounded: hull loss costs ' + f.f); step(12, () => { at(f.x, f.y); keys.KeyE = true; return f.f >= 1; }); keys.KeyE = false; } }
      step(0.1); ok(!MX.siege.includes(EX.siege), 'wounded: siege target left behind'); board('wounded'); }
    // nothing leaks into the next mission; arcade and the range keep the plain pad
    { const w = go(2, 'heron'); ok(EX.id === 'heron' && !EX.u && !EX.ok && !EX.patch.length && !EX.tell.length && !MX.siege.some(t => t === EX.siege) && !w.exB && !w.pads && !(w.outposts || []).some(q => q.exit), 'state leaks into the next mission'); }
    { CAMP_PLAN[5].exit = 'waveoff'; G.arcade = { prep: 0, duo: false, final: null }; startMission(6); G.arcade = null; ok(EX.id === 'heron' && !G.world.exB, 'arcade: not the plain pad'); }
    // every map has room: a second pad within reach, flak that covers the first
    for (let L = 1; L <= 12; L++) { CAMP_PLAN[L - 1].exit = 'waveoff'; let w = genWorld(L); const d = w.exB ? exDist(w.exB, w.extract) : 0; ok(d > 1000 && d < 2600, 'level ' + L + ': second pad at ' + (d | 0)); if (w.exB) ok(!w.rocks.some(r => exDist(r, w.exB) < r.r + 118), 'level ' + L + ': rock on the second pad');
      CAMP_PLAN[L - 1].exit = 'flak'; w = genWorld(L); ok(w.exFlak.length === 2 || (w.arena && w.exFlak.length === 1) /* a boss arena leaves less room */, 'level ' + L + ': ' + w.exFlak.length + ' flak sites'); }
    CAMP_PLAN.forEach((q, i) => { q.exit = plan0[i]; });
    window.__rows = SEQ; return bad;
  });
  for (const [id, q] of Object.entries(await g.page.evaluate(() => __rows))) console.log(id.padEnd(10), q.join(' > '));
} finally { await g.close(); }
for (const b of new Set(bad)) console.log('FAIL ' + b);
console.log(bad.length ? bad.length + ' problems' : 'exits ok');
process.exit(bad.length ? 1 : 0);
