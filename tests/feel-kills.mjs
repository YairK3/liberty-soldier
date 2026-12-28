// Combat feel, kills and deaths (js/04n-kills.js): how a death looks follows from the blow, every corpse gets a dying beat,
// crowds stay within the limits, and none of it touches the rules. node tests/feel-kills.mjs
import assert from 'node:assert/strict';
import { game } from './harness.mjs';

for (const view of ['', '?view=25d']) {
  const fx = await game({ freeze: true, viewport: { width: 480, height: 300 }, init: () => localStorage.setItem('liberty.guide.seen', '1') });
  const page = view ? await fx.open(view) : fx.page, name = view || 'top-down';
  const out = await page.evaluate(async () => {
    window.__faction = 'bugs'; window.__colossus = 'off'; SAVE.tutDone = SAVE.diffSet = true; SAVE.acc.stop = true; G.wantTut = false;
    const begin = f => {
      window.__faction = f; hideScreen(); startMission(f === 'tithe' ? 4 : 5); G.started = true; G.state = 'play'; G.intro = null; G.tut = null; G.hz = null; input.active = true;
      const p = G.player; p.dropT = p.climbT = p.reinforce = 0; G.aliens.length = 0; G.patrols = []; G.wave = 1e9;
    };
    const step = n => { for (let i = 0; i < n; i++) { G.stop = 0; G.player.hp = 100; G.player.inv = 9; simulationStep(); } };
    const calm = () => { G.aliens.length = 0; for (const d of DECALS) { d.on = false; d.dg = null; } step(1); G.aliens.length = 0; KILL.gibT = -9; KILL.fight = 0; };
    const put = (type, dx = 150, dy = 0) => { const p = G.player, a = spawnAlien(type, p.x + dx, p.y + dy, true, true); a.emerge = 0; a.dropIn = false; a.x = p.x + dx; a.y = p.y + dy; a.vx = a.vy = 0; return a; };
    const ghost = a => KILL.G.find(q => q.a === a);
    const draws = () => { AQ.deadline = performance.now() + 1e7; draw(1 / 60); };
    const T0 = performance.now(), tm = [], mark = n => tm.push(n + ' ' + Math.round(performance.now() - T0)); const o = { tm }; begin('bugs'); o.h25 = !!G.world.h25; const p = G.player;
    await paintLoadAll(paintBiomeOf(G.world), null, 60000);

    mark('load');
    // the blow decides
    const how = {}, die = (key, type, hp, hit, dx) => { calm(); const a = put(type, dx); a.hp = hp; const rnd = Math.random; Math.random = () => 0.9; hit(a); Math.random = rnd; const q = ghost(a); how[key] = q ? q.k : DECALS.some(d => d.on && d.kind === 3 && d.flat) ? 'crush' : 'none'; how[key + 'Dead'] = a.hp <= 0; };
    p.weapons[p.cur] = makeWeapon('rifle');
    die('rifle', 'skitter', 5, a => damageAlien(a, a.max * 0.5, 950, 0, false, 1));
    die('auto', 'spitter', 2, a => damageAlien(a, 4, 950, 0, false, 1));
    die('knife', 'skitter', 5, a => damageAlien(a, 30, 120, 0, false, 1));
    die('rail', 'skitter', 30, a => damageAlien(a, 40, 960, 0, false, 4));
    die('burn', 'skitter', 0.1, a => { a.burn = 1; damageAlien(a, 1, 0, 0, true); });
    die('gas', 'skitter', 0.1, a => { a.slow = 1; damageAlien(a, 1, 0, 0, true); });
    die('pod', 'skitter', 5, a => damageAlien(a, 200, 150, 0, false));
    die('blast', 'skitter', 5, a => { buildAlienGrid(); explode(a.x - 60, a.y, 90, 20, false); });
    die('brute', 'brute', 5, a => damageAlien(a, 400, 950, 0, false, 5));
    p.weapons[p.cur] = makeWeapon('shotgun'); die('shotgun', 'skitter', 5, a => damageAlien(a, 20, 900, 0, false, 1), 130);
    p.weapons[p.cur] = makeWeapon('rifle');
    calm(); KILL.force = 'burn'; { const a = put('skitter'); a.hp = 1; damageAlien(a, 20, 950, 0, false, 2); how.forced = ghost(a).k; }
    calm(); KILL.force = 'burn'; step(1); { const a = put('skitter'); a.hp = 1; damageAlien(a, 20, 950, 0, false, 2); how.stale = ghost(a).k; }
    o.how = how;

    mark('how');
    // it goes down where its corpse lies, drawing changes nothing, and the dead unit is let go
    calm(); { const a = put('skitter'); a.hp = 1; damageAlien(a, 20, 950, 0, false, 2); const q = ghost(a), d = q.d; step(3);
      const keep = [G.t, d.x, d.y, d.vx, d.rot, d.r, G.kills, G.aliens.length].join(); draws(); o.pure = keep === [G.t, d.x, d.y, d.vx, d.rot, d.r, G.kills, G.aliens.length].join();
      const f = killSlide(d); o.gap = Math.hypot(a.x - d.x - d.vx * f, a.y - d.y - d.vy * f); o.dkLeft = !!a.dk; o.inBeat = d.dg === q; step(40); o.let = !q.a && !d.dg && d.on; }

    mark('beat');
    // a heavy takes its time, and the thump comes when it lands
    calm(); { const a = put('brute'); a.hp = 1; damageAlien(a, 400, 950, 0, false, 5); const q = ghost(a), T = q.T; let n = 0; G.shake = 0; let quiet = 0, thump = 0; while (q.a && n < 200) { quiet = Math.max(quiet, thump); thump = 0; G.shake = 0; step(1); thump = G.shake; n++; } o.heavy = { T, sec: n / 60, before: quiet, thump }; }

    mark('heavy');
    // pieces: only the rules' own kills count, only so many fall apart at once
    calm(); { const k0 = G.kills; for (let i = 0; i < 20; i++) put('skitter', 60 + (i % 5) * 6, (i >> 2) * 6 - 12); G.stop = 0; FEEL.stopT = -9; FEEL.stopSum = 0; buildAlienGrid(); explode(p.x + 72, p.y, 100, 4000, true);
      o.crowd = { kills: G.kills - k0, gibs: KILL.gibN, pieces: KILL.P.filter(q => q.on).length, stop: G.stop, sum: FEEL.stopSum, busy: KILL.G.filter(q => q.a).length, corpses: DECALS.filter(d => d.on && d.kind === 3).length };
      draws(); step(150); draws(); o.rest = KILL.P.filter(q => q.on && !q.rest).length; step(60 * 9); o.gone = KILL.P.filter(q => q.on).length; }

    mark('pieces');
    // more deaths than beats: the rest are plain corpses
    calm(); for (let i = 0; i < 50; i++) { const a = put('skitter', 100 + i, 0); a.hp = 1; damageAlien(a, 20, 950, 0, false, 1); }
    o.flood = { busy: KILL.G.filter(q => q.a).length, corpses: DECALS.filter(d => d.on && d.kind === 3).length }; draws();

    // the same hits do the same with the effects on or off: slow motion setting
    calm(); SAVE.acc.stop = false; G.stop = 0; { const a = put('skitter'); a.hp = 1; damageAlien(a, 20, 950, 0, false, 2); o.accStop = G.stop; } SAVE.acc.stop = true;

    // bodies on the ground: a blast and the soldier's boots move them (flat maps; with heights 04k does)
    calm(); if (!G.world.h25) { const a = put('skitter', 80); a.hp = 1; damageAlien(a, 20, 10, 0, false, 2); const d = ghost(a).d; step(90); const at = () => { const f = killSlide(d); return d.x + d.vx * f; }; const x0 = at(); explode(d.x - 40, d.y, 90, 10, true); step(60); o.shoved = at() - x0;
      const x1 = at(); G.aliens.length = 0; p.x = x1 - 4; p.y = d.y + d.vy * killSlide(d); p.vx = 200; p.vy = 0; KILL.corpseT = 0; killTread(); step(1); o.trod = d.trod; }

    mark('flood');
    // machines: a wreck and a beat, the core of a heavy goes up when it lands
    begin('tithe'); await paintLoadAll(paintBiomeOf(G.world), null, 60000); calm(); const m = {};
    for (const t of ['bailiff', 'shear', 'levy', 'assessor', 'lien']) { calm(); const a = put(t); a.hp = 1; if (t === 'lien') a.h = 40; damageAlien(a, 900, 950, 0, false, 5); const q = ghost(a), b0 = G.booms.length; m[t] = { k: q ? q.k : null, wreck: DECALS.some(d => d.on && d.kind === 3 && d.type === t) }; step(4); draws(); const fresh = G.booms.length; step(80); draws(); m[t].left = !!(q && q.a); }
    o.mach = m; mark('mach'); return o;
  });
  console.log(out.tm.join(', '));
  const h = out.how;
  assert.equal(out.h25, !!view, name + ': heights only in 2.5D');
  assert.deepEqual({ rifle: h.rifle, auto: h.auto, knife: h.knife, rail: h.rail, burn: h.burn, gas: h.gas, pod: h.pod, blast: h.blast, brute: h.brute, shotgun: h.shotgun },
    { rifle: 'drop', auto: 'spray', knife: 'snap', rail: 'back', burn: 'burn', gas: 'gas', pod: 'crush', blast: 'blast', brute: 'heavy', shotgun: 'back' }, name + ': the blow decides how it dies');
  assert.ok(Object.keys(h).filter(k => k.endsWith('Dead')).every(k => h[k]), name + ': all of them died');
  assert.equal(h.forced, 'burn'); assert.notEqual(h.stale, 'burn', name + ': a kind asked for something that lived is forgotten');
  assert.ok(out.pure, name + ': drawing the beat changes no state'); assert.ok(out.gap < 1, name + ': it goes down where the corpse lies, off by ' + out.gap);
  assert.ok(out.inBeat && !out.dkLeft && out.let, name + ': the beat ends and lets the dead unit go');
  assert.ok(out.heavy.sec > 0.5 && out.heavy.thump > out.heavy.before && out.heavy.thump > 1, name + ': the heavy thumps when it lands ' + JSON.stringify(out.heavy));
  const c = out.crowd;
  assert.equal(c.kills, 20, name + ': every kill counted once'); assert.ok(c.gibs >= 1 && c.pieces > 0 && c.pieces <= 48, name + ': a few come apart ' + JSON.stringify(c));
  assert.ok(c.stop > 0.02 && c.stop <= 0.07 && c.sum <= 0.141, name + ': multi-kill hitstop within the budget ' + JSON.stringify(c)); assert.ok(c.busy <= 32 && c.corpses + 6 >= 20);
  assert.equal(out.rest, 0, name + ': pieces come to rest'); assert.equal(out.gone, 0, name + ': and disappear');
  assert.equal(out.flood.busy, 32); assert.equal(out.flood.corpses, 50, name + ': no corpse is lost in a flood');
  assert.equal(out.accStop, 0, name + ': hitstop setting respected');
  if (!view) { assert.ok(out.shoved > 3, 'a blast shoves corpses, ' + out.shoved); assert.ok(out.trod, 'boots push small corpses'); }
  for (const t in out.mach) { const m = out.mach[t]; assert.ok(m.wreck && !m.left, name + ' ' + t + ' ' + JSON.stringify(m)); if (!(view && t === 'lien')) assert.ok(m.k, t + ' has a beat'); }
  await fx.close(); console.log('ok kills', name, JSON.stringify(out.heavy), JSON.stringify(c));
}
