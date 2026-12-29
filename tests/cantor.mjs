// The Cantor (js/04o-cantor.js): its attacks, openings, staggers, phases, song, rewards and art, in both views, and a few simulated fights for length.
//   node tests/cantor.mjs [2d|25d] [noart]
import { boot, LOADS } from '../tools/boss/boot.mjs';
import { cantorPlayer, cantorFight } from '../tools/boss/cantor-sim.mjs';
const only = process.argv.slice(2), failures = [], t0 = Date.now(), check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? '  ok   ' : '  FAIL ') + what); };

function install() { // in the page
  for (const k of ['play', 'loop', 'tune', 'update', 'muffle']) if (AU[k]) AU[k] = () => {};
  const T = window.CT = {};
  T.fresh = (phase = 1, dist = 240, sleep = false) => {
    Math.random = mulberry32(99); SAVE.difficulty = 1; G.wantTut = false; startMission(5); G.state = 'play'; G.intro = null; window.__manual = true; input.active = false; document.querySelectorAll('#screen').forEach(e => e.classList.add('hidden'));
    const w = G.world, p = G.player, a = G.alpha, B = a.boss; for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; } w.outposts = []; G.hz = null; w.hazard = null; if (T.nest) { w.nests[0].dead = false; for (const h of w.nests[0].holes) h.dead = false; } G.patrols = []; G.aliens = [a]; a.patrol = null; p.dropT = 0; p.inv = 0;
    T.a = a; T.B = B; T.p = p; let q = null; for (let i = 0; i < 40 && !q; i++) { const g = i * 0.157, x = a.x + Math.cos(g) * dist, y = a.y + Math.sin(g) * dist; if (terrainRoom(x, y, 16) && lineOfSight(x, y, a.x, a.y)) q = { x, y }; }
    p.x = q.x; p.y = q.y; T.pin = q; if (sleep) { a.ang = Math.atan2(a.y - p.y, a.x - p.x); a.aggro = false; return; } T.wake();
    if (phase > 1) { a.hp = a.max * 0.49; T.step(1); B.phaseT = 0; T.step(3); G.aliens = [a]; } B.phaseT = 0; bossStop(B); BOSS_Z.length = 0; a.state = 0; a.stT = 60; a.open = false; };
  T.wake = () => { const a = T.a, p = T.p; a.aggro = a.spotted = true; a.los = true; a.lastX = p.x; a.lastY = p.y; a.ang = Math.atan2(p.y - a.y, p.x - a.x); T.step(1); };
  T.step = (n, o = {}) => { const { p, a } = T; for (let i = 0; i < n; i++) { simulationStep(); if (V25.on) camFollow(STEP); G.shake = G.stop = 0; G.clock = 0; G.result = null; if (!o.live) { p.hp = 100; p.dead = false; p.dropT = 0; p.ragT = 0; p.bleed = 0; p.x = T.pin.x; p.y = T.pin.y; } if (!Number.isFinite(a.x + a.y + a.hp + a.ang + a.boss.lift)) throw Error('not a number'); if (o.hook && o.hook()) return i; } return n; };
  T.start = id => { const a = T.a; a.state = CANTOR.busy; bossStart(T.B, BOSS_ATK.cantor.find(q => q.id === id), T.p, Math.hypot(T.p.x - a.x, T.p.y - a.y)); };
  T.shot = (dmg, front) => { const a = T.a, s = front ? -1 : 1; return damageAlien(a, dmg, Math.cos(a.ang) * s, Math.sin(a.ang) * s, false, 1); };
  T.draw = () => { for (const g of ['low', 'high']) { SAVE.gfx = g; draw(1 / 60); } };
}
/* every rule of the fight; returns [text, ok] pairs */
function rules() {
  const T = CT, out = [], ok = (w, c) => out.push([w, !!c]);
  T.fresh(1, 240); let { a, B, p } = T;
  ok('it is the mini-boss: name, colour, health, phases, place', G.miniBoss === B && B.name === 'The Cantor' && B.col && B.max === a.max && B.hp === a.hp && B.phase === 1 && B.phases[0] === 0.5 && Math.hypot(B.x - a.x, B.y - a.y) < 5 && B.kind === 'cantor' && !B.dead && B.awake);
  for (const ph of [1, 2]) for (const q of BOSS_ATK.cantor) { // starts, warns, ends open
    T.fresh(ph, 240); ({ a, B, p } = T); T.start(q.id); let min = 9, open = false, zones = new Set(), n = 0; T.step(60 * 14, { hook: () => { for (const z of BOSS_Z) if (!zones.has(z)) { zones.add(z); min = Math.min(min, z.tell); } if (++n % 50 === 25) T.draw(); if (a.open) open = true; return open && !B.atk; } });
    ok(`${q.id} in phase ${ph}: ${zones.size} warnings, shortest ${min.toFixed(2)} s, ends open after ${(n / 60).toFixed(1)} s`, open && zones.size && min >= 0.6 && a.state === CANTOR.open);
    T.step(60 * 5, { hook: () => !a.open }); ok(`  and it gets up again`, !a.open); }
  // charge: walking aside is enough, standing still is not
  for (const move of [0, 1]) { T.fresh(1, 260); ({ a, B, p } = T); T.start('charge'); const g = a.ang + Math.PI / 2; let hurt = 0; T.step(170, { live: true, hook: () => { if (move) { const s = freeSpot(T.pin.x + Math.cos(g) * 40, T.pin.y + Math.sin(g) * 40, 12) ? 1 : -1; T.dir = T.dir || s; T.pin.x += Math.cos(g) * T.dir * 165 / 60; T.pin.y += Math.sin(g) * T.dir * 165 / 60; } p.x = T.pin.x; p.y = T.pin.y; if (p.hp < 100) hurt = 100 - p.hp; p.hp = 100; p.ragT = 0; return a.open; } }); T.dir = 0; ok(move ? 'walking aside clears the charge' : `standing in the lane costs ${hurt.toFixed(0)}`, move ? !hurt : hurt > 15 && hurt < 70); }
  // stamp: the ring is dived through
  for (const dive of [0, 1]) { T.fresh(1, 260); ({ a, B, p } = T); T.start('stamp'); let hurt = 0; T.step(240, { live: true, hook: () => { p.x = T.pin.x; p.y = T.pin.y; const z = BOSS_Z.find(q => q.k === 'wave' && q.t > q.tell); if (dive) p.diveT = z && Math.abs(Math.hypot(p.x - z.x, p.y - z.y) - z.R) < 60 ? 0.4 : 0; if (p.hp < 100) hurt = 100 - p.hp; p.hp = 100; p.ragT = 0; } }); ok(dive ? 'a dive passes the ring' : `the ring costs ${hurt.toFixed(0)}`, dive ? !hurt : hurt > 8); }
  // a rock in its way
  T.fresh(1, 300); ({ a, B, p } = T); T.start('charge'); T.step(100, { hook: () => a.state === CANTOR.dash }); T.step(4); cantorCrash(a); ok('a rock in its charge staggers it, open', B.stag > 3 && a.open && !B.atk && T.shot(10, 1) === 'crit');
  { const h = a.hp; T.shot(10, 1); ok('open: twice the damage, from the front too', Math.abs(h - a.hp - 20) < 0.1); }
  // the weak spots
  T.fresh(1, 200); ({ a, B, p } = T); { const hit = f => { const h = a.hp; T.shot(20, f); return h - a.hp; }, back = hit(0), front = hit(1); a.throat = true; const th = hit(1); a.throat = false; ok(`a rifle: front ${front.toFixed(0)}, back ${back.toFixed(0)}, throat while it sings ${th.toFixed(0)} of 20`, front < 12 && back > 28 && th > 28); }
  // the song
  T.fresh(1, 260); ({ a, B, p } = T); { const q = spawnAlien('skitter', a.x + 90, a.y + 60, true, true); q.emerge = 0; T.start('song'); T.step(20); const h = q.hp; damageAlien(q, 10, 1, 0, true, 6); ok('its song hurries the pack and hardens it', q.song > 0 && h - q.hp < 6 && a.throat && B.need > 0);
    let n = 0; while (B.atk && n++ < 400) { T.shot(17, 1); if (n % 2) T.step(1); } ok(`${n} rifle hits in the throat break it: staggered, the pack freed`, n > 5 && n < 130 && B.stag > 3 && a.open && !(q.song > 0)); }
  T.nest = true; T.fresh(1, 260); ({ a, B, p } = T); T.start('song'); { const n0 = G.aliens.length; T.step(60 * 9, { hook: () => !B.atk }); T.step(30); ok('left alone it calls a pack', G.aliens.length > n0 + 2 && B.stag <= 0); T.nest = false; }
  // stuns, ambush, half health
  T.fresh(1, 260); ({ a, B, p } = T); T.start('stamp'); T.step(20); buildAlienGrid(); stunArea(a.x, a.y, 80, 3, 3, 3); ok('a stun during an attack staggers it', B.stag > 2 && !B.atk); T.step(60 * 6); B.stag = 0; a.open = false; a.stT = 60; T.start('stamp'); T.step(20); stunArea(a.x, a.y, 80, 3, 3, 3); ok('but not twice in a row', !(B.stag > 0));
  T.fresh(1, 200, true); ({ a, B, p } = T); { const td = canTakedown(a), h = a.hp, k = T.shot(20, 0); T.step(2); ok(`unseen: too big for a takedown, but the first shot counts half again and staggers it (${k}, ${(h - a.hp).toFixed(0)} of 20)`, !td && k === 'crit' && h - a.hp > 28 && B.awake && B.stag > 2); }
  T.nest = true; T.fresh(1, 240); ({ a, B, p } = T); { const n = G.aliens.length; a.hp = a.max * 0.52; damageAlien(a, 1e6, 1, 0, false, 6); T.step(1); const f = a.hp / a.max; ok(`one huge hit stops at half (${(f * 100).toFixed(0)}%), phase 2, a pack comes`, Math.abs(f - 0.5) < 0.02 && B.phase === 2 && B.phaseT > 0 && a.roared && G.aliens.length > n); const h = a.hp; T.shot(100, 0); ok('the roar soaks damage', h - a.hp < 30); T.step(110); ok('phase 2: the shell is off its front', armorFrom(a, a.x + Math.cos(a.ang) * 200, a.y + Math.sin(a.ang) * 200) < 3); T.nest = false; }
  // the ping, losing you, the kill
  T.fresh(1, 240); ({ a, B, p } = T); T.start('echo'); T.step(10); a.aggro = false; cantorReset(a, 1); ok('losing you ends its attack', !B.atk && a.state === 0);
  for (const at of ['', 'charge', 'stamp', 'echo', 'song']) for (const ph of [1, 2]) { T.fresh(ph, 240); ({ a, B, p } = T); if (at) { T.start(at); T.step(50); } const w = G.world, n = w.samples.length, k = G.kills; a.hp = 1; B.phase = 2; B.phaseT = 0; damageAlien(a, 60, 1, 0, false, 6); T.step(2); const z = BOSS_Z.length; T.step(60); T.draw(); if (!(w.alphaDead && w.samples.length === n + 3 && G.bonus.nuke === 1 && B.dead && !z && !B.atk && mainDone() && G.miniBoss === B && G.kills === k + 1)) ok(`killed during "${at}" phase ${ph}`, false); }
  ok('killed at ten moments: objective, 3 samples, the nuke, no zones left', true);
  startMission(6); ok('gone on the next mission', !G.miniBoss && !BOSS_Z.length); return out;
}
const game = await boot(), P = await cantorPlayer();
try {
  for (const view of ['2d', '25d']) if (!only.some(v => /d$/.test(v)) || only.includes(view)) {
    const page = await game.open({ view, art: false, save: { level: 5, best: 5 } }); await page.evaluate(install); for (const [w, ok] of await page.evaluate(rules)) check(ok, view + ' ' + w);
    if (view === '2d') { await page.addScriptTag({ content: P }); const r = []; for (const seed of [1, 2, 3, 4, 5, 6]) r.push(await page.evaluate(cantorFight, { level: 5, seed, diff: 1, skill: 'average', load: LOADS[seed % 2 ? 'starter' : 'mg'], max: 600, clean: true, hp: 1 })); const t = r.map(q => q.t).sort((x, y) => x - y), m = (t[2] + t[3]) / 2; check(r.every(q => q.dead) && m > 55 && m < 200, `alone with it an average player on Normal needs ${Math.round(m)} s (${t.map(Math.round).join(' ')}), ${r.reduce((s, q) => s + q.deaths, 0) / 6} deaths a fight`); }
    await page.close();
  }
  if (!only.includes('noart')) for (const view of ['2d', '25d']) if (!only.some(v => /d$/.test(v)) || only.includes(view)) { // its sheets: only on its missions, both skins, the brute until they are in
    const page = await game.open({ view, art: true, save: { level: 5, best: 5 } }); await page.evaluate(install);
    const r = await page.evaluate(async () => {
      const L = () => Object.keys(PAINT.img).filter(k => /cantor/.test(k)), wait = async f => { for (let i = 0; i < 600 && !f(); i++) await new Promise(q => setTimeout(q, 100)); return f(); }; const o = {}; window.__manual = true; const C = CT; startMission(2); if (V25.on) art25Use(G.world); draw(1 / 60); o.none = L().length;
      C.fresh(); o.before = cantorSkin(C.a); C.draw(); if (V25.on) art25Use(G.world); draw(1 / 60); o.in = await wait(() => cantorSkin(C.a) === 'cantor'); C.draw(); C.fresh(2); if (V25.on) art25Use(G.world); draw(1 / 60); o.two = await wait(() => cantorSkin(C.a) === 'cantorb'); C.draw();
      await wait(() => L().every(k => PAINT.img[k].ok || PAINT.img[k].bad)); o.files = L().length; o.bad = L().filter(k => PAINT.img[k].bad).length; o.mb = 0; for (const k of L()) o.mb += PAINT.img[k].width * PAINT.img[k].height * 4 / 1048576; C.a.hp = 1; damageAlien(C.a, 60, 1, 0); C.step(20); C.draw(); startMission(2); if (V25.on) art25Use(G.world); draw(1 / 60); await wait(() => !L().length); o.after = L().length; return o; });
    check(!r.none && r.in && r.two && !r.bad && !r.after, `${view} art: own body in both phases, gone on other missions ${JSON.stringify(r)}`); check(r.mb > 5 && r.mb < 60, `${view} art: ${r.mb.toFixed(1)} MB of textures`); await page.close();
  }
} catch (e) { check(false, 'the test ran to its end: ' + e.message.slice(0, 600)); }
check(!game.errors.length, 'no page errors ' + [...new Set(game.errors)].slice(0, 5).join(' | ')); await game.close();
console.log(failures.length ? `\n${failures.length} FAILED (${((Date.now() - t0) / 1000).toFixed(0)} s)` : `\nAll Cantor checks passed (${((Date.now() - t0) / 1000).toFixed(0)} s)`); process.exit(failures.length ? 1 : 0);
