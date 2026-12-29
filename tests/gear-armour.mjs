// Gear pack "armour": six sets, three boosters (js/05g-armour.js, js/13-armour.js). node tests/gear-armour.mjs
import { game } from './harness.mjs';
import assert from 'node:assert/strict';
const fx = await game({ freeze: true }), { page } = fx; let n = 0;
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); assert.ok(ok, what); n++; };
try {
  const r = await page.evaluate(() => {
    const o = {}, SETS = ['magpie', 'whisper', 'sapper', 'oathlast', 'rampart', 'cinder'], BO = ['opener', 'hardland', 'cornered'];
    // locks and prices
    SAVE.armour = 'magpie'; SAVE.booster = 'opener'; o.locked = armourId() === DEFAULT_ARMOUR && !hasBooster('opener');
    o.costs = SETS.concat(BO).every(id => UNLOCK_COST[id] && UNLOCK_COST[id].c > 0); o.old = UNLOCK_COST.skein.c === 5 && !UNLOCK_COST.oathline && !UNLOCK_COST.vitals;
    o.ids = SETS.concat(BO).every(id => !WEAPONS[id] && !CALLIN_BY_ID[id]) && ['light', 'medium', 'heavy'].every(w => ARMOURS.filter(a => a.wt === w).length === 4);
    o.art = SETS.every(id => AS_BADGE[id] && AS_BODY[id] && WPY_BLURB[id] && ARMOUR_PAS[ARMOUR_BY_ID[id].pas]) && BO.every(id => LO_BOOST[id] && LO_BOOST_ICON[id] && MENU_ART.BOOS[id]);
    SAVE.unlocked.push(...SETS, ...BO); SAVE.booster = 'vitals'; SAVE.armour = 'oathline'; SAVE.difficulty = 2; G.wantTut = false; SAVE.tutDone = true; hideScreen();
    const fresh = (arm, boost) => { SAVE.armour = arm || 'oathline'; SAVE.booster = boost || 'packed'; window.__colossus = 'off'; startMission(3); G.started = true; G.state = 'play'; G.intro = null; G.tut = null; G.hz = null; G.aliens.length = 0; G.patrols = [];
      const p = G.player; p.dropT = p.inv = 0; p.vx = p.vy = 0; p.ang = 0; mouse.down = false; buildAlienGrid(); return p; };
    const foe = (t, dx, aggro) => { const p = G.player, a = spawnAlien(t, p.x + dx, p.y, !!aggro); a.emerge = 0; buildAlienGrid(); return a; };
    const tick = (s) => { for (let t = 0; t < s; t += 1 / 60) gearRun('tick', 1 / 60); };
    let p = fresh('magpie');
    // Scavenger: many kills leave some drops, and walking onto one refills
    for (let i = 0; i < 120; i++) { const a = foe('skitter', 200); damageAlien(a, 999, 1, 0, false, 3); G.aliens.length = 0; }
    o.drops = ARMS.drops.length > 3 && ARMS.drops.length <= ARM.drop.max;
    ARMS.drops.length = 0; p.weapons[0].mags = 1; p.nades = 0; armDrop(p.x, p.y, 'mag'); armDrop(p.x, p.y, 'nade'); tick(1); o.take = p.weapons[0].mags === 2 && p.nades === 1 && !ARMS.drops.length;
    p.nades = maxNades(); armDrop(p.x, p.y, 'nade'); tick(1); o.full = ARMS.drops.length === 1 && p.nades === maxNades(); tick(ARM.drop.life); o.gone = !ARMS.drops.length;
    ARMS.drops.length = 0; G.ally = true; for (let i = 0; i < 60; i++) { damageAlien(foe('skitter', 200), 999, 1, 0, false, 3); G.aliens.length = 0; } G.ally = false; o.ally = !ARMS.drops.length;
    { p.weapons[0].mags = 0; const more = cacheContents(p, G.world); SAVE.armour = 'oathline'; const base = cacheContents(p, G.world); o.cache = more.ammo > base.ammo && more.samples === base.samples + 1 && more.label.includes(more.ammo + ' MAG'); }
    // Ghost
    p = fresh('whisper'); { const a = foe('skitter', 25), s0 = gearMul('sight', p); o.td = tryTakedown(a, p) === true && ARMS.ghost > 2.9 && s0 === 1 && gearMul('sight', p) < 0.2;
      const h = foe('hunter', 300, true); h.spotted = true; h.los = true; h.unseen = 1; tick(0.5); o.blind = h.los === false && h.unseen > 1.45; tick(3); o.ghostEnd = ARMS.ghost <= 0 && gearMul('sight', p) === 1;
      ARMS.ghost = 3; ARMS.shots = G.shots; G.shots++; tick(0.02); o.ghostShot = ARMS.ghost === 0; }
    p = fresh('oathline'); tryTakedown(foe('skitter', 25), p); o.noGhost = ARMS.ghost === 0;
    // Long Arm
    const c = CALLIN_BY_ID.precision || CALLINS.find(q => q.cat === 'strike'); const r0 = throwRange(c); p = fresh('sapper'); o.range = Math.abs(throwRange(c) / r0 - 1.35) < 1e-6 && Math.abs(gearMul('throw', p) - 1.35) < 1e-6;
    p.weapons[1] = makeWeapon('mg'); p.cur = 1; o.heavy = Math.abs(gearMul('speed', p) * 0.85 - 1) < 1e-6; p.cur = 0; o.light = gearMul('speed', p) === 1;
    // Last Stand: once a life
    p = fresh('oathlast'); hurtPlayer(500, false, p.x + 50, p.y); o.oath = !p.dead && p.hp === 25 && p.inv === 3; hurtPlayer(500, false, p.x + 50, p.y); o.grace = p.hp === 25; p.inv = 0; hurtPlayer(500, false, p.x + 50, p.y); o.dies = p.dead; tick(0.05); o.renew = ARMS.oath;
    // Brace
    const hit = (dx, src) => { p.hp = 100; p.inv = 0; G.hitBy = src || null; hurtPlayer(20, false, p.x + dx, p.y); G.hitBy = null; ARMS.hit = false; return 100 - p.hp; };
    p = fresh('rampart'); const h0 = hit(50); tick(0.7); const h1 = hit(50), h2 = hit(-50), h3 = hit(50, 'your own explosion'); o.brace = Math.abs(h1 / h0 - 0.7) < 0.01 && Math.abs(h2 - h0) < 0.01 && Math.abs(h3 - h0) < 0.01 && gearMul('spread', p) === 0.5;
    p.hp = 100; explode(p.x + 30, p.y, 100, 120, true); tick(0.02); o.stand = p.ragT <= 0; p.vx = 150; tick(0.02); o.unbrace = gearMul('spread', p) === 1; p.vx = 0; explode(p.x + 30, p.y, 100, 120, true); o.falls = p.ragT > 0;
    // Reactive
    p = fresh('cinder'); { const a = foe('skitter', 60), b = foe('brute', 90), far = foe('skitter', 260); b.ang = Math.PI; const x0 = b.vx; hit(50); p.hp = 100; hurtPlayer(40, false, p.x + 50, p.y); tick(0.02);
      o.shock = a.hp <= 0 && b.burn > 2 && b.vx > x0 && b.hp > 0 && far.hp === far.max && ARMS.cd > 11; const a2 = foe('skitter', 60); hurtPlayer(40, false, p.x + 50, p.y); tick(0.02); o.cool = a2.hp > 0; tick(12); o.ready = ARMS.cd <= 0; }
    const burn = arm => { p = fresh(arm); p.hp = 100; G.hitBy = 'your own fire'; G.stat.fire = 0.5; hurtPlayer(10, true); G.hitBy = null; return (100 - p.hp) / armourWt().dmg; }; o.fire = Math.abs(burn('cinder') / burn('oathline') - 0.5) < 0.01;
    // boosters
    const call = id => { const k = CALLIN_BY_ID[id]; G.cd[id] = 0; CM.ready = k; const q = screenToWorldInv(p); mouse.sx = q[0]; mouse.sy = q[1]; const u = G.stratUsed; throwBeacon(); return G.stratUsed > u; };
    function screenToWorldInv(p) { G.cam.x = p.x; G.cam.y = p.y; return [VW / 2 + 60 * SCALE, VH / 2]; }
    SAVE.loadout = ['precision', 'resupply'].filter(id => CALLIN_BY_ID[id]); p = fresh('oathline', 'opener'); const L = CALLINS.filter(k => k.cat === 'strike' && !k.falcon && !k.bonus && !k.uses && k.cd > 30).slice(0, 2).map(k => k.id);
    o.call = call(L[0]); o.first = G.cd[L[0]] === ARM.openCd; call(L[1]); o.second = G.cd[L[1]] > 20; const F = CALLINS.find(k => k.falcon); ARMS.fresh = true; const u0 = G.falcon.uses[F.id]; call(F.id); o.falcon = G.falcon.uses[F.id] === u0;
    ARMS.fresh = false; p.hp = 1; p.inv = 0; hurtPlayer(500, false, 0, 0); tick(0.02); o.fresh = ARMS.fresh === true;
    p = fresh('oathline', 'hardland'); { const a = foe('hunter', 120), b = foe('hunter', 400); landImpact(p.x, p.y + 60, true, null); o.land = a.stun > 1 && a.hp < a.max && !(b.stun > 0); SAVE.booster = 'packed'; const d = foe('hunter', 120); landImpact(p.x, p.y + 60, true, null); o.noLand = !(d.stun > 0); }
    p = fresh('oathline', 'cornered'); p.hp = 20; p.stam = 0.1; damageAlien(foe('skitter', 100), 999, 1, 0, false, 3); o.corner = p.hp === 25 && p.stam === 1; p.hp = 33; damageAlien(foe('skitter', 100), 999, 1, 0, false, 3); o.cap = p.hp === 35; p.stam = 0.1; damageAlien(foe('skitter', 100), 999, 1, 0, false, 3); o.above = p.hp === 35 && p.stam === 0.1;
    // frames in every set, with drops lying about and each passive showing
    let err = ''; try { for (const id of SETS) { p = fresh(id); armDrop(p.x + 40, p.y, 'mag'); armDrop(p.x - 40, p.y, 'nade'); ARMS.ghost = id === 'whisper' ? 2 : 0; ARMS.cd = id === 'cinder' ? 5 : 0; for (let i = 0; i < 3; i++) { G.t += 1 / 60; draw(1 / 60); } } } catch (e) { err = e.stack; } o.err = err;
    return o;
  });
  const T = { locked: 'locked gear does nothing', costs: 'everything new has a price', old: 'nothing owned before got a price', ids: 'ids are free, four sets per weight', art: 'emblems, texts, booster cards and glyphs exist',
    drops: 'Scavenger: kills leave drops, capped', take: 'drops give a magazine and a grenade', full: 'a drop he has no room for stays', gone: 'drops fade', ally: 'a sentry\'s kills leave nothing', cache: 'caches hold more and the label says so',
    td: 'Ghost starts on a takedown', blind: 'hunters look past a ghost and lose him sooner', ghostEnd: 'Ghost ends after 3 s', ghostShot: 'shooting ends Ghost', noGhost: 'other sets get no Ghost', range: 'Long Arm: 35% farther', heavy: 'Long Arm: no heavy-weapon slow', light: 'Long Arm: no bonus speed with a rifle',
    oath: 'Last Stand leaves 25 HP', grace: '3 s of grace', dies: 'the second deadly hit kills', renew: 'a new life renews it', brace: 'Brace: frontal damage and spread, not the back, not own blasts', stand: 'braced: no knockdown', unbrace: 'moving ends it', falls: 'unbraced he is knocked down',
    shock: 'Reactive shoves and burns nearby enemies only', cool: 'it needs 12 s', ready: 'and comes back', fire: 'fire does half', call: 'the beacon flies', first: 'Opening Move: 10 s', second: 'only the first', falcon: 'a Falcon keeps its charge', fresh: 'renewed by a new life', land: 'Hard Landing stuns around the pod', noLand: 'only with the booster', corner: 'Cornered heals and refills', cap: 'it stops at 35 HP', above: 'and does nothing above' };
  for (const k in T) check(r[k] === true, T[k]);
  check(r.err === '', 'frames draw in every set ' + r.err);
  // menus: each set can be looked at and bought
  const m = await page.evaluate(() => { SAVE.unlocked = SAVE.unlocked.filter(x => x !== 'magpie'); SAVE.armour = 'oathline'; SAVE.samples = { c: 60, r: 9 }; G.started = false; showStart(); TERM.go('weaponry', 'armour'); const o = { card: document.querySelectorAll('.wpy-card[data-wid]').length };
    wpySelect('magpie'); document.getElementById('wpyEquip').click(); document.getElementById('wpyEquip').click(); o.bought = SAVE.armour === 'magpie' && SAVE.samples.c === 60 - UNLOCK_COST.magpie.c; const s = JSON.parse(JSON.stringify(SAVE)); o.save = sanitizeSave(s).armour === 'magpie'; TERM.go('loadout', 'squad'); o.boost = ['opener', 'hardland', 'cornered'].every(id => document.querySelector('.slo-bcard[data-boost="' + id + '"]')); return o; });
  check(m.card >= 4, 'armour cards show'); check(m.bought, 'a set is bought and worn'); check(m.save, 'the save keeps it'); check(m.boost, 'booster cards show');
  console.log(n + ' checks');
} finally { await fx.close(); }
