// The surprise events (js/06g-events*.js): when one may start, every event won, missed, cut short and with the soldier dying in the middle, and no leftovers.
import { game } from './harness.mjs';
const g = await game({ freeze: true }); let bad = [];
try {
  bad = await g.page.evaluate(() => {
    const w0 = () => G.world, bad = [], ok = (c, t) => { if (!c) bad.push(t); }, frame = () => { G.zoom = 1; simulationStep(); G.cam.x = G.player.x; G.cam.y = G.player.y; };
    const run = (n, cb) => { for (let i = 0; i < n * 60; i++) { if (cb && cb(i)) return true; frame(); } return false; };
    const go = L => { SAVE.level = L; startMission(L); G.state = 'play'; G.intro = null; G.hz = null; const p = G.player, w = G.world; p.dropT = p.climbT = 0; p.reinforce = 0; EV.slots = 0;
      for (let i = 0; i < 1500; i++) { const x = rand(700, w.W - 700), y = rand(700, w.H - 700); if (evtOpen(x, y, 60) && !evtTaken(x, y, 440) && !(w0().arena && Math.hypot(x - w0().arena.x, y - w0().arena.y) < 1500) /* a boss that is awake holds events back */) { p.x = x; p.y = y; break; } } G.cam.x = p.x; G.cam.y = p.y; frame(); };
    const quiet = () => { for (const a of G.aliens) if (!a.ev && a !== (EV.live || {}).a) a.hp = 0; }, clean = t => { ok(!evtBusy(), t + ': still live'); ok(!MX.siege.some(q => q.evt), t + ': leaves a siege target'); ok(!jamReason(), t + ': call-ins still down (' + jamReason() + ')'); ok(!(G.termPanel && G.termPanel.t.head === 'SATELLITE CORE'), t + ': leaves its code panel open'); };
    const near = (x, y) => { const p = G.player; p.x = x; p.y = y; p.hp = 100; pushOut(p, p.r); };
    const L = { pilot: 5, sat: 5, cargo: 5, barrage: 5, scent: 5, herd: 5, giant: 5, jammer: 4 };
    const start = id => { for (let k = 0; k < 12; k++) { go(L[id]); quiet(); const e = evtForce(id); if (e) return e; } bad.push(id + ': no place in 12 tries'); return null; };
    // every event won
    const win = {
      pilot(e) { near(e.x + 60, e.y + 50); run(60, () => { near(e.x + 60, e.y + 50); quiet(); return !evtBusy(); }); },
      sat(e) { run(9.5); near(e.x + 60, e.y); run(3, () => e.st === 'open'); near(e.x + 60, e.y); interact(); ok(G.termPanel, 'sat: E opens no code panel'); for (const c of e.code) termArrow(c); run(1, () => !evtBusy()); },
      cargo(e) { run(16, () => e.st === 'land'); near(e.x, e.y); G.player.weapons[1] = null; run(1, () => !evtBusy()); ok(G.player.weapons[1] && G.player.weapons[1].id === e.gun, 'cargo: no weapon'); },
      barrage(e) { run(9); let fed = 0; run(45, i => { if (i % 40 === 0 && fed < 12 && G.strikes[0]) { const s = G.strikes[0], a = spawnAlien('skitter', s.x, s.y, false, true); if (a) { a.emerge = 0; a.hp = 5; fed++; } } G.player.hp = 100; return !evtBusy(); }); },
      scent(e) { run(5); ok(e.st === 'stalk', 'scent: it strikes at once'); damageAlien(e.pack[0], 5, 1, 0, false, 1); frame(); ok(e.st === 'fight' && e.first, 'scent: hitting one does not turn the hunt'); for (const a of e.pack) damageAlien(a, 999, 1, 0, true); run(1, () => !evtBusy()); },
      herd(e) { let k = 0; run(60, () => { G.player.hp = 100; const a = e.out.find(q => q.hp > 0); if (a && k < 12) { k++; damageAlien(a, 999, 1, 0, true); } return !evtBusy(); }); },
      giant(e) { run(2); ok(!e.a.aggro, 'giant: it fights before it is touched'); damageAlien(e.a, 60, 1, 0, false, 1); ok(e.a.hp < e.a.hurt0, 'giant: a rifle cannot hurt it'); for (let i = 0; i < 90 && e.a.hp > 0; i++) damageAlien(e.a, 100, 1, 0, true, 1); run(1, () => !evtBusy()); },
      jammer(e) { run(4); ok(/jammed/i.test(jamReason()), 'jammer: call-ins still work'); G.cd.airstrike = 30; explode(e.x, e.y, 90, 5000, true); run(1, () => !evtBusy()); ok(Object.values(G.cd).every(v => v < 1), 'jammer: call-ins are not ready again'); },
    };
    for (const id in win) {
      let e = start(id); if (!e) continue; const c0 = G.carried.c + G.carried.r, s0 = G.world.samples.length, l0 = G.lives = 2;
      let cd = null; MX.by.events.cards(G.world, (c, t, n, sub) => { cd = t + (sub || ''); return 'x'; }); ok(!cd || cd === cd.toUpperCase() && cd.split(' ').length <= 5, id + ': not an order: ' + cd); const pts = []; MX.by.events.points(G.world, pts); ok(pts.length, id + ': no marker'); draw(1 / 60); win[id](e);
      ok(EV.last && EV.last.id === id && EV.last.how === 'won', id + ': cannot be won (' + JSON.stringify(EV.last) + ')'); if (id !== 'cargo') ok(G.carried.c + G.carried.r > c0 || G.world.samples.length > s0 || G.lives > l0, id + ': no reward'); clean(id + ' won'); draw(1 / 60);
      // ignored: the soldier walks away and nothing hangs
      e = start(id); if (!e) continue; ok(run(230, () => { G.player.hp = 100; G.player.dead = false; return !evtBusy(); }), id + ': never ends when ignored'); clean(id + ' ignored');
      // the soldier dies in the middle, then extraction starts
      e = start(id); if (!e) continue; run(3); G.lives = 3; hurtPlayer(9999, false); ok(G.player.dead, id + ': no death'); run(14); ok(!G.player.dead, id + ': no respawn'); G.extractT = 40; frame(); frame(); clean(id + ' during extraction'); G.extractT = -1;
      // retry while it is live
      e = start(id); if (!e) continue; frame(); startMission(L[id]); clean(id + ' after a retry'); ok(EV.rest.length === 0, id + ': leftovers after a retry');
    }
    // the director: how many, when, and never where it may not
    const seen = new Set(); let runs = 0, none = 0;
    for (let L = 2; L <= 12; L++) for (let k = 0; k < 2; k++) {
      go(L); evtPlan(G.world); if (G.world.limit) continue; ok(EV.slots === 1 || EV.slots === 2, 'mission ' + L + ': ' + EV.slots + ' events'); for (const id of EV.order) ok(evtFits(EV.def[id], G.world), id + ' does not belong in mission ' + L);
      EV.wait = 0.5; const p = G.player; runs++; let s = false; for (let i = 0; i < 40 && !s; i++) { quiet(); G.calls.caller = null; for (let j = 0; j < 10; j++) frame(); s = evtBusy(); if (i % 10 === 9) for (let m = 0; m < 300; m++) { const x = rand(700, G.world.W - 700), y = rand(700, G.world.H - 700); if (evtOpen(x, y, 60) && !evtTaken(x, y, 440) && !(w0().arena && Math.hypot(x - w0().arena.x, y - w0().arena.y) < 1500) /* a boss that is awake holds events back */) { near(x, y); break; } } } if (s) seen.add(EV.live.id); else none++;
    }
    ok(none <= 2, 'no event in ' + none + ' of ' + runs + ' missions'); ok(seen.size >= 5, 'too little variety: ' + [...seen]);
    go(1); EV.slots = 1; EV.wait = 0; run(5); ok(!evtBusy(), 'an event in mission 1 before the first uplink');
    const t = G.world.terminals[0]; t.done = true; EV.wait = 0; run(12, () => { quiet(); return evtBusy(); }); ok(evtBusy(), 'none in mission 1 after the first uplink');
    go(5); const stub = mxAdd({ id: 'evt-test', kind: 'core', busy: () => true }); EV.slots = 1; EV.wait = 0; run(5); ok(!evtBusy(), 'an event during a module\'s defence');
    const e = evtForce('jammer') || evtForce('pilot'); if (e && !e.hot) { const t0 = e.t; run(2); ok(EV.hold && t0 - e.t < 0.6, 'the clock runs during a defence'); } MX.all.splice(MX.all.indexOf(stub), 1); delete MX.by['evt-test'];
    G.extractT = 30; frame(); ok(!evtBusy(), 'an event during extraction'); G.extractT = -1;
    ok(!JSON.stringify(SAVE).includes('evt'), 'something in the save');
    return bad;
  });
} finally { await g.close(); }
for (const b of new Set(bad)) console.log('FAIL ' + b);
console.log(bad.length ? bad.length + ' problems' : 'events ok'); process.exit(bad.length ? 1 : 0);
