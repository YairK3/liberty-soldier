// The strikes gear pack (js/05g-strikes.js): Undertow, Deepkey, Lookout, Sweepline. Rules only, no pictures.
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
const warns = [], fx = await game({ freeze: true, seed: 77, init: () => { localStorage.setItem('liberty.guide.seen', '1'); const w = console.warn; window.__warn = []; console.warn = (...a) => { window.__warn.push(a.join(' ')); w(...a); }; } });
const page = fx.page, IDS = ['singular', 'burrower', 'gunship', 'mirror'];
await page.evaluate(() => {
  window.__colossus = 'off'; SAVE.diffSet = true; SAVE.ship = {}; SAVE.xp = 0;
  window.setup = (level = 3) => { startMission(level); G.wantTut = false; deploy(); G.aliens.length = 0; G.patrols = []; G.hz = null; G.intro = null; G.player.dropT = 0; G.started = true; const w = G.world; w.weather = null; w.outposts = []; const p = G.player; p.hp = 100; return p; };
  window.put = (t, x, y) => { const a = spawnAlien(t, x, y, false); a.emerge = 0; a.shield = 0; return a; };
  window.call = (id, x, y, ang = 0) => triggerCallin({ c: CALLIN_BY_ID[id], x, y, ang });
  window.run = (s, each) => { for (let i = 0; i < s * 60; i++) { if (each) each(i); buildAlienGrid(); updateCallins(1 / 60); updateEffects(1 / 60); G.t += 1 / 60; } };
  window.open = () => { const w = G.world, x = w.W / 2, y = w.H / 2; w.rocks.length = 0; for (const c of w.grid) c.length = 0; w.nests = []; w.maws = []; w.pools = []; w.pois = []; return [x, y]; }; // bare ground in the middle of the map
});
const run = (name, f) => page.evaluate(f).then(r => { console.log('ok', name, JSON.stringify(r)); return r; }, e => { console.error(name); throw e; });

let r = await run('data', () => ({ rows: ['singular', 'burrower', 'gunship', 'mirror'].map(id => { const c = CALLIN_BY_ID[id]; return { id, listed: CALLINS.includes(c), code: c.code, cat: c.cat, cost: UNLOCK_COST[id], locked: !SAVE.unlocked.includes(id), icon: !!ICON[id], art: !!MENU_ART.ICONS[id], scene: MENU_ART.sceneKit.SCENE_OF[id], trait: LO_TRAIT[id].length, dept: SM_DEPTS.filter(d => d.strat.includes(id)).length, sec: loSection(c).k, stats: loStats(c), sm: smStratStats(c).length, desc: c.desc.length }; }),
  clash: CALLINS.flatMap(a => CALLINS.filter(b => a !== b && b.code.startsWith(a.code)).map(b => a.id + '/' + b.id)), warn: window.__warn }));
assert.deepEqual(r.clash, []); assert.ok(!r.warn.some(w => /code/i.test(w)), r.warn.join());
for (const c of r.rows) { assert.ok(c.listed && c.icon && c.art && c.scene && c.trait > 1 && c.dept === 1 && c.cat === 'strike' && c.cost.c > 0 && c.locked && c.desc > 20, JSON.stringify(c)); assert.ok(c.stats.callin > 0 && c.stats.cd > 0); assert.equal(c.sec, ['burrower', 'gunship'].includes(c.id) ? 'falcon' : 'orbital'); }

r = await run('locks and cost', () => { const id = 'singular'; SAVE.samples = { c: 5, r: 0 }; const poor = loTryBuy(id), open0 = isUnlocked(id); SAVE.samples = { c: 20, r: 5 }; loTryBuy(id); const o = { poor, open0, open1: isUnlocked(id), left: { ...SAVE.samples } }; return o; });
assert.ok(!r.open0 && r.open1); assert.deepEqual(r.left, { c: 6, r: 2 });
await page.evaluate(() => { SAVE.unlocked.push('burrower', 'gunship', 'mirror'); });

r = await run('Undertow', () => {
  const p = setup(), [x, y] = open(); p.x = x - 300; p.y = y; const near = [], H = put('brute', x + 200, y), T = put('titan', x, y + 200), F = put('skitter', x - 330, y + 250);
  for (let i = 0; i < 8; i++) near.push(put('skitter', x + Math.cos(i) * 190, y + Math.sin(i) * 190)); T.hp = T.max = 9000; const t0 = [T.x, T.y];
  call('singular', x, y); const zone = G.zones[0].life; run(3.5); const o = { zone, small: Math.max(...near.map(a => Math.hypot(a.x - x, a.y - y))), heavy: 200 - Math.hypot(H.x - x, H.y - y), titan: Math.hypot(T.x - t0[0], T.y - t0[1]), me: Math.hypot(p.x - x, p.y - y), alive: near.filter(a => a.hp > 0).length };
  run(0.7); o.dead = near.filter(a => a.hp <= 0).length; o.brute = H.hp <= 0; o.titanHp = T.hp; o.far = F.hp === F.max; o.hp = p.hp;
  setup(); const [u, v] = open(); G.player.x = u + 80; G.player.y = v; G.player.hp = 100; call('singular', u, v); run(2); o.dragged = 80 - Math.hypot(G.player.x - u, G.player.y - v); run(2.3); o.self = G.player.dead || G.player.hp < 40; o.cause = G.lastCause; return o; });
assert.ok(r.small < 60 && r.alive === 8 && r.dead === 8 && r.heavy > 30 && r.heavy < 199 && r.titan < 2 && r.titanHp === 9000 && r.far && r.hp === 100, JSON.stringify(r)); assert.ok(r.dragged > 20 && r.self, JSON.stringify(r));

r = await run('Deepkey', () => {
  const o = {}; for (const f of ['bugs', 'tithe']) { window.__faction = f; const p = setup(3), n = G.world.nests.find(n => n.holes.length > 1), w0 = G.world.nests.filter(q => q !== n).map(q => q.holes.filter(h => h.dead).length).join(); p.x = n.x - 500; p.y = n.y; const h = n.holes[0]; call('burrower', h.x, h.y); run(0.9); const early = n.dead; run(3); o[f] = { early, dead: !!n.dead, holes: n.holes.every(h => h.dead), others: w0 === G.world.nests.filter(q => q !== n).map(q => q.holes.filter(h => h.dead).length).join() }; }
  delete window.__faction; const p = setup(3), [x, y] = open(); p.x = x - 400; p.y = y; const T = put('titan', x, y), S = put('skitter', x + 130, y); T.hp = T.max = 9000; call('burrower', x, y); run(3, () => { T.x = x; T.y = y; S.x = x + 130; S.y = y; }); o.titan = 9000 - T.hp; o.outside = S.hp === S.max; o.left = GS.keys.length + GS.seal.length; return o; });
for (const f of ['bugs', 'tithe']) assert.deepEqual(r[f], { early: false, dead: true, holes: true, others: true }, f); assert.ok(r.titan > 2000 && r.titan < 3500 && r.outside && !r.left, JSON.stringify(r));

r = await run('one hit per colossus', () => { setup(3); const [x, y] = open(400); __g.spawnColossus('worm', x, y); const B = G.colossi[0], P = G.aliens.filter(a => a.colo === B); P.forEach((a, i) => { a.under = 0; a.x = x + i; a.y = y; }); B.awake = true; const h0 = B.hp; const real = coloHit, n = []; window.coloHit = function (a, d) { n.push(d); return real.apply(this, arguments); }; buildAlienGrid(); gsBlast(x, y, 80, 1000, 'your test', 5); window.coloHit = real; const o = { parts: P.length, hits: n.length, back: P.every(a => a.hp > 0), lost: h0 - B.hp }; G.colossi.length = 0; return o; });
assert.ok(r.parts > 3 && r.hits === 1 && r.back, JSON.stringify(r));

r = await run('Lookout', () => {
  const p = setup(3), [x, y] = open(400); p.x = x; p.y = y; const close = put('skitter', x + 60, y), big = put('brute', x + 260, y), small = []; for (let i = 0; i < 5; i++) small.push(put('skitter', x - 200 - i * 12, y + 80)); let first = null; const all = [close, big, ...small], pin = all.map(a => [a.x, a.y]);
  call('gunship', x, y); const o = { shots: 0, dist: [] }; run(18, () => { all.forEach((a, i) => { a.x = pin[i][0]; a.y = pin[i][1]; }); p.hp = Math.min(p.hp, 100); const q = GS.ships[0]; if (q) { o.shots = q.shots; const P = gsShipAt(q, q.t); if (q.t > 2 && q.t < 15) o.dist.push(Math.hypot(P.x - x, P.y - y)); } if (!first && GS.shells[0]) first = GS.shells[0].a; });
  o.first = first === big; o.close = close.hp === close.max; o.killed = all.filter(a => a.hp <= 0).length; o.hp = p.hp; o.gone = !GS.ships.length; o.min = Math.min(...o.dist); o.max = Math.max(...o.dist); delete o.dist; return o; });
assert.ok(r.first && r.close && r.killed === 6 && r.hp === 100 && r.gone && r.max - r.min < 5, JSON.stringify(r));

r = await run('Sweepline', () => {
  const p = setup(3), [x, y] = open(400); p.x = x; p.y = y; G.cam.x = x; G.cam.y = y; const a = put('skitter', x + 200, y), b = put('skitter', x - 200, y); mouse.sx = VW / 2 + 200 * SCALE; mouse.sy = VH / 2; mouse.down = true; mouse.consumed = false;
  call('mirror', x + 90, y); let mx = 0, px = x + 90; const o = { x0: gsCursor().x - x }; run(2, () => { a.x = x + 200; a.y = y; b.x = x - 200; b.y = y; const q = GS.beams[0]; mx = Math.max(mx, Math.abs(q.x - px) * 60); px = q.x; }); o.speed = mx; o.at = GS.beams[0].x - x; o.hit = a.hp <= 0; o.spare = b.hp === b.max; o.locked = mouse.consumed; o.fires = G.fires.length > 0;
  mouse.sx = VW / 2; run(1.5); o.self = p.dead || p.hp < 60; p.hp = 100; run(5); o.gone = GS.beams.length === 0; mouse.down = false; mouse.consumed = false; return o; });
assert.ok(r.hit && r.spare && r.locked && r.fires && r.self && r.gone && r.speed < 230 && Math.abs(r.at - r.x0) < 15, JSON.stringify(r));

r = await run('modules, flak, reset', () => {
  setup(3); const c = CALLIN_BY_ID, o = { uses: falconMax(c.burrower), rearm: falconRearm(c.gunship), cd: callinCd(c.singular), k: tgtMul() }; SAVE.ship = { hangar: 3, cannons: 3, targeting: 3 }; o.uses2 = falconMax(c.burrower); o.rearm2 = falconRearm(c.gunship); o.cd2 = callinCd(c.singular); const [x, y] = open(); call('singular', x, y); o.k2 = GS.wells[0].k; o.dmg = gsDmg(); SAVE.ship = {};
  G.world.outposts = [{ k: 'aa', fac: 'bugs', x, y, ang: 0, r: 40, hp: 100, dead: false, name: 'x' }]; const n = GS.ships.length; o.blocked = !!outAirBlock({ c: c.gunship, x, y, ang: 0 }); G.world.outposts = []; startMission(3); o.left = GS.wells.length + GS.ships.length + GS.beams.length + GS.keys.length; return o; });
assert.ok(r.uses === 1 && r.uses2 === 3 && r.rearm2 < r.rearm && r.cd2 < r.cd && r.k2 > r.k && r.dmg === 1.25 && r.blocked && r.left === 0, JSON.stringify(r));

r = await run('draws in every state', async () => { setup(3); const p = G.player, x = p.x, y = p.y; for (const id of ['singular', 'burrower', 'gunship', 'mirror']) { call(id, x + 150, y); for (let i = 0; i < 6; i++) { run(0.6); p.hp = 100; p.dead = false; draw(1 / 60); } } return GS.ships.length; });
await fx.close(); console.log('gear-strikes: all good');
