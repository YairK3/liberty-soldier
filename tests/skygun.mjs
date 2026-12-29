// Sky Hammer (js/06h-skygun.js): placement on every map, the whole flow, being caught, hiding, the gun knocked out and repaired,
// death in the middle, a clean retry, and nothing left over in the next mission.   node tests/skygun.mjs
import { game } from './harness.mjs';
const g = await game({ freeze: true }); let failed = 0;
try {
  for (const view of ['', '?view=25d']) {
    const page = view ? await g.open(view) : g.page;
    const bad = await page.evaluate(full => {
      const bad = [], ok = (c, t) => { if (!c) bad.push(t); }, real = CAMP_PLAN[9].main, pm = planMain;
      CAMP_PLAN[9].main = 'skygun'; planMain = L => L === 10 || L > 12 ? 'skygun' : pm(L);
      if (full) for (const L of [10, 14, 16, 18, 20, 22, 26, 28, 30, 32, 34, 38, 40]) { // where things stand (24 and 36 are boss worlds)
        const w = genWorld(L), D = w.skygun, C = D && D.cr, at = 'level ' + L + ': '; if (!D) { bad.push(at + 'no gun'); continue; }
        const sp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), all = [['gun', D, 60], ['reactor', D.pw, 44], ['dish', D.tg, 40], ['magazine', D.mag, 26], ...D.pw.br.map((b, i) => ['breaker ' + i, b, 11])];
        for (const [n, o, r] of all) {
          ok(o.x > 150 && o.y > 150 && o.x < w.W - 150 && o.y < w.H - 150, at + n + ' off the map'); ok(sp(o, w.start) > 260 && sp(o, w.extract) > 280, at + n + ' on a landing spot');
          for (const k of w.rocks) ok(sp(o, k) > r + k.r + 4, at + n + ' in a rock'); for (const k of [...w.pools, ...w.maws]) ok(sp(o, k) > r + k.r, at + n + ' in a pool');
          for (const k of w.nests) ok(sp(o, k) > 240, at + n + ' on a nest'); for (const k of w.outposts || []) ok(sp(o, k) > 150, at + n + ' in an outpost');
          for (const [m, q, s] of all) ok(o === q || sp(o, q) > r + s + 14, at + n + ' against ' + m);
        }
        ok(sp(D, D.pw) > 450 && sp(D, D.tg) > 450 && sp(D.pw, D.tg) > 280, at + 'stations too close ' + [sp(D, D.pw), sp(D, D.tg), sp(D.pw, D.tg)].map(v => v | 0)); ok(D.nets.length >= 4, at + 'only ' + D.nets.length + ' nets');
        const lane = o => Math.abs(o.y - C.y) < 125 && o.x > Math.min(C.x, C.x1) - 330 && o.x < Math.max(C.x, C.x1) + 330;
        for (const [n, o] of all.concat([['start', w.start], ['extraction', w.extract]], w.nests.map(n => ['nest', n]), (w.outposts || []).map(n => ['outpost', n]), (w.pois || []).map(n => ['site ' + n.k, n]))) ok(!lane(o), at + n + ' under the crash');
        ok(Math.min(C.x, C.x1) > 300 && Math.max(C.x, C.x1) < w.W - 300 && C.y > 150 && C.y < w.H - 150, at + 'crash off the map'); ok(!w.rocks.some(lane), at + 'rocks under the wreck');
      }
      const p0 = () => G.player, step = (n, f) => { for (let i = 0; i < n; i++) { if (f) f(); simulationStep(); } }, go = o => { const p = p0(); p.x = o.x; p.y = o.y; p.dropT = 0; p.climbT = 0; };
      const start = () => { SAVE.level = 10; SAVE.difficulty = 1; startMission(10); G.state = 'play'; G.intro = null; G.tut = null; G.hz = null; for (const a of G.aliens) a.hp = a.skyCrew ? a.hp : 0; go(G.world.start); };
      const calm = () => { for (const a of G.aliens) a.hp = 0; G.machDrops.length = 0; p0().hp = 100; G.strikes.length = 0; }, D = () => G.world.skygun, use = (o, r) => { go({ x: o.x, y: o.y + r }); return interact(); };
      const ready = () => { calm(); step(1); D().taken = D().pw.on = true; D().tg.on = D().tg.done = true; sgCheck(D()); };
      const shot = () => { const d = D(); use(d.shells.find(c => !c.used), 20); ok(carrying(), 'a shell can be picked up'); go({ x: d.x, y: d.y + 85 }); step(3, calm); ok(d.loaded && !carrying(), 'the gun loads'); let n = 0; while (!(d.sh.mode === 'pass' && d.sh.over > 0) && n++ < 3600) step(1, calm); ok(n < 3600, 'the ship comes for the loaded gun'); use(d, 80); ok(d.man, 'the gun can be manned'); const h = d.hits; n = 0; while (d.hits === h && n++ < 900) { d.botAim = true; step(1, calm); } ok(d.hits === h + 1, 'a locked shot hits'); };
      // the whole thing
      start(); ok(D().st === 'prep' && G.aliens.some(a => a.skyCrew), 'starts with a crew on the gun'); ok(!sgUse(D(), Object.assign(p0(), { x: D().x, y: D().y + 85 })), 'no start while the crew lives');
      step(2, calm); use(D(), 85); step(200, calm); ok(D().taken, 'the gun is taken');
      use(D().pw.br[0], 22); step(60, calm); ok(D().pw.left > 0, 'the breakers count down'); step(SKY.TRIP[1] * 60 + 30, calm); ok(!D().pw.on && !D().pw.br[0].up, 'they trip');
      for (const b of D().pw.br) { use(b, 22); step(55, calm); } ok(D().pw.on, 'three breakers start the reactor');
      use(D().tg, 60); ok(D().tg.run, 'the dish starts'); go({ x: D().tg.x + 400, y: D().tg.y }); step(60, calm); const pr = D().tg.prog; step(60, calm); ok(D().tg.prog === pr, 'tracking waits while he is away'); go({ x: D().tg.x, y: D().tg.y + 70 }); step(SKY.FIX * 60 + 30, calm);
      ok(D().st === 'war', 'three jobs make the gun ready'); ok(!mxMain(G.world).done(G.world), 'not done yet');
      shot(); ok(D().sh.mode === 'away' && G.phase === 'obj', 'she pulls off'); shot(); shot(); ok(D().st === 'fall', 'the third hit brings her down');
      go({ x: D().cr.x1, y: D().cr.y1 + 420 }); step((SKY.FALL + SKY.SLIDE) * 60 + 30, calm); ok(D().st === 'done' && mainDone() && D().sh.mode === 'wreck' && !p0().dead, 'she is down and he is clear'); ok(G.bonus.nuke >= 1, 'a nuke for it'); step(60); G.cam.x = D().cr.x1; G.cam.y = D().cr.y1; draw(1 / 60);
      // under the hull
      start(); ready(); D().hits = 3; sgFall(D()); step((SKY.FALL + 0.4) * 60, () => { calm(); if (!p0().dead) go({ x: D().cr.x, y: D().cr.y }); }); ok(p0().dead, 'the falling ship kills whoever stands on the path'); step(400); ok(D().st === 'done', 'and still lands');
      // the light: seen in the open, not under a net, dead men are not hunted
      start(); D().grace = D().rest = 0; const lit = () => { calm(); D().rest = D().grace = 0; D().lt[0].x = p0().x; D().lt[0].y = p0().y; };
      const open = missionSpot(G.world, D().x + 220, D().y + 330, 20); go(open); if (!rainShelter(p0())) { step(70, lit); ok(D().atk && D().atk.k === 'shells', 'caught in the light'); }
      start(); go(D().nets[0]); step(150, lit); ok(!D().atk && D().lt[0].c === 0, 'a net hides him');
      for (const h of [0, 1, 2]) { start(); ready(); D().hits = h; go(open); sgAttack(D(), 0, p0()); let hurt = 0; step(60, () => { if (p0().hp < 100) hurt++; p0().hp = 100; for (const a of G.aliens) a.hp = 0; }); ok(!hurt, 'attack ' + h + ' gives a second of warning'); step(900, () => { p0().hp = 100; for (const a of G.aliens) a.hp = 0; }); ok(!D().atk, 'attack ' + h + ' ends'); }
      // the gun knocked out is a setback
      start(); ready(); D().T.hurt(1e5); ok(D().brk && G.result == null, 'knocked out, not lost'); use(D(), 85); step(260, calm); ok(!D().brk && D().T.hp > 0, 'repaired');
      // death with a shell in his hands and on the gun
      use(D().shells[0], 20); killPlayer(); ok(!D().shells[0].carried && !D().shells[0].used, 'the shell is dropped, not lost'); step(900); ok(!p0().dead, 'he is back'); D().loaded = true; D().man = true; killPlayer(); step(3); ok(!D().man && D().loaded, 'dead men leave the gun, the shell stays in it');
      // retry and the next mission
      const old = D().T; start(); const d = D(); ok(d.hits === 0 && !d.taken && !d.pw.on && !d.tg.on && !d.loaded && !d.atk && d.shells.every(c => !c.used) && d.sh.mode === 'patrol' && !MX.siege.includes(old) && MX.siege.includes(d.T), 'a retry starts clean');
      SAVE.level = 1; startMission(1); G.state = 'play'; ok(!G.world.skygun && !MX.siege.includes(d.T) && !G.turrets.length && !carrying(), 'nothing leaks into the next mission'); step(60); draw(1 / 60);
      CAMP_PLAN[9].main = real; planMain = pm; return bad;
    }, !view);
    for (const b of new Set(bad)) { failed++; console.log('FAIL ' + (view || 'top-down') + ' ' + b); }
  }
} finally { await g.close(); }
console.log(failed ? failed + ' problems' : 'sky hammer ok'); process.exit(failed ? 1 : 0);
