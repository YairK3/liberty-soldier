// Gear pack `primaries`: the Tally's darts, the Quietus' bolts, the Ember's heat, and what they share (attachments, locks, menus).
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
const fx = await game({ freeze: true, init: () => localStorage.setItem('liberty.guide.seen', '1') }), page = fx.page;
try {
  await page.evaluate(() => {
    SAVE.diffSet = SAVE.tutDone = true; SAVE.difficulty = 1; document.getElementById('diffPick')?.remove(); G.wantTut = false; window.__faction = 'bugs'; window.__colossus = 'off';
    for (const id of ['needle', 'boltgun', 'ember']) SAVE.unlocked.push(id);
    window.begin = id => {
      SAVE.primary = id; ATT_CACHE.clear(); startMission(5); G.started = true; G.state = 'play'; G.intro = null; G.tut = null; hideScreen(); input.active = true; G.aliens.length = 0; G.patrols = []; G.hz = null;
      const w = G.world, p = G.player; w.rocks.length = 0; w.grid && (Array.isArray(w.grid) ? w.grid.forEach(c => { if (c) c.length = 0; }) : 0); w.nests.forEach(n => { n.dead = true; });
      Object.assign(p, { dropT: 0, inv: 0, hp: 100, ang: 0 }); mouse.down = false; mouse.consumed = false; for (const k in keys) keys[k] = false; return p;
    };
    window.run = (s, f) => { for (let t = 0; t < s; t += 1 / 60) { const p = G.player; G.t += 1 / 60; G.cam.x = p.x; G.cam.y = p.y; mouse.sx = VW / 2 + 300; mouse.sy = VH / 2; f && f(); buildAlienGrid(); updatePlayer(1 / 60); updateAliens(0); buildAlienGrid(); updateBullets(1 / 60); updateCallins(1 / 60); updateHUD(1 / 60); } };
    window.foe = (t, dx, dy = 0) => { const p = G.player, a = spawnAlien(t, p.x + dx, p.y + dy, true, true); a.emerge = 0; a.vx = a.vy = 0; a.ang = Math.PI; return a; };
  });
  const r = await page.evaluate(() => {
    const o = {}; let p, a, b;
    // ---- Tally
    p = begin('needle'); o.id = curWeapon().id;
    a = foe('titan', 150); a.hp = a.max = 1e5; mouse.down = true; run(0.5); mouse.down = false; run(0.3); o.stuck = a.gpD.length; o.hpDarts = 1e5 - a.hp;
    const h0 = a.hp; G.attB = false; o.key = gearAny('key', 'KeyR'); run(0.4); o.popped = !a.gpD; o.popDmg = h0 - a.hp;
    o.keyNone = !!gearAny('key', 'KeyR'); o.curve = [gprBoom(1), gprBoom(4), gprBoom(8)];
    mouse.down = true; run(1.6); mouse.down = false; run(0.4); o.auto = a.gpD ? a.gpD.length : 0; o.autoHp = h0 - a.hp;
    p = begin('needle'); const front = foe('brute', 200); front.gpD = [Math.PI - front.ang]; front.gpEnd = G.t + 9; const back = foe('brute', 200, 400); for (const [e, v] of [[front, 0], [back, Math.PI]]) { e.hp = e.max = 1e4; e.gpD = Array(6).fill(v); e.gpEnd = G.t + 9; GPR.tag.push(e); }
    GPR.pop = true; run(0.4); o.front = 1e4 - front.hp; o.back = 1e4 - back.hp;
    p = begin('needle'); a = foe('skitter', 30); a.hp = 1e4; a.gpD = Array(5).fill(0); a.gpEnd = G.t + 9; GPR.tag.push(a); b = foe('skitter', 50); b.hp = 1e4; GPR.pop = true; run(0.3); o.self = 100 - p.hp; o.splash = 1e4 - b.hp; o.cause = G.lastHit;
    a = foe('skitter', 300); a.gpD = [0]; a.gpEnd = G.t + 0.2; GPR.tag.push(a); run(0.4); o.fell = a.gpD === null;
    const k0 = SAVE.wpn.needle ? SAVE.wpn.needle.k : 0; a = foe('skitter', 200); a.gpD = Array(6).fill(0); a.gpEnd = G.t + 9; GPR.tag.push(a); GPR.pop = true; run(0.3); o.xp = (SAVE.wpn.needle ? SAVE.wpn.needle.k : 0) - k0; o.killed = a.hp <= 0;
    // ---- Quietus
    p = begin('boltgun'); let w = curWeapon(); o.bolts0 = w.ammo + w.mags; let loud = 0, flash = 0; const rn = recordNoise, fr = flashRange; recordNoise = (r, s) => { loud = Math.max(loud, r); rn(r, s); }; flashRange = (d, n) => { const f = fr(d, n); flash = Math.max(flash, f); return f; };
    mouse.down = true; run(0.05); mouse.down = false; o.noise = loud; o.flash = flash; recordNoise = rn; flashRange = fr;
    run(1.0); o.ground = GPR.bolts.length; o.spent = w.ammo + w.mags; const q = GPR.bolts[0]; if (q) { p.x = q.x; p.y = q.y; } run(0.5); o.taken = GPR.bolts.length; o.back0 = w.ammo + w.mags;
    run(1.5); a = foe('hunter', 150); a.hp = a.max = 1000; mouse.down = true; run(0.3); mouse.down = false; o.pin = a.stun; o.inside = a.gpB && a.gpB.length; damageAlien(a, 1e4, 1, 0, false, 5); o.dropped = GPR.bolts.length;
    run(1.5); a = foe('brute', 150); a.stun = 0; mouse.down = true; run(0.3); mouse.down = false; o.pinBig = a.stun || 0; o.bounced = GPR.bolts.length;
    p = begin('boltgun'); w = curWeapon(); w.ammo = 0; w.mags = 0; mouse.down = true; run(0.1); mouse.down = false; o.emptySwap = curWeapon().id;
    GPR.bolts.length = 0; gprStick(p.x, p.y, 0); run(0.5); o.pickOther = p.weapons[0].mags; p.weapons[0].mags = p.weapons[0].def.maxMags; gprStick(p.x, p.y, 0); run(0.5); o.full = GPR.bolts.length;
    // ---- Ember
    p = begin('ember'); w = curWeapon(); a = foe('titan', 200); a.hp = 1e6; mouse.down = true; run(1.2); o.heat = w.heat; o.ammo = w.ammo; o.dLo = gprHeatDmg(w.def, 0); o.dHi = gprHeatDmg(w.def, 1);
    run(3); mouse.down = false; o.over = w.over > 0; const sh = G.shots; run(0.5, () => { mouse.down = true; }); mouse.down = false; o.locked = G.shots === sh; startReload(); o.noVentLocked = p.reloadT <= 0; run(4); o.cold = w.heat; o.free = !(w.over > 0);
    w.heat = 0.5; w.calm = 0; startReload(); o.vent = p.reloadT; run(0.4); swapWeapon(2); run(0.02); o.partial = w.heat; run(4); o.holster = w.heat; swapWeapon(0); run(0.3);
    w.heat = 0.9; w.calm = 0; a = foe('skitter', 60); a.hp = a.max = 1000; b = foe('skitter', -60); b.hp = 1000; startReload(); run(0.3); o.burn = a.burn || 0; o.burnBack = b.burn || 0; run(2); o.vented = w.heat; o.mags = w.mags;
    w.heat = 0.5; w.calm = 0; startReload(); keys.KeyD = true; startDive(); keys.KeyD = false; run(3); o.dive = w.heat; o.diveReload = p.reloadT;
    // ---- shared
    o.fits = ['brake', 'hush', 'hider', 'quick', 'drum', 'scope', 'reflex', 'grip', 'lantern'].filter(x => attFits('boltgun', x)); o.emberFits = ['quick', 'drum', 'hush', 'brake'].filter(x => attFits('ember', x)); o.rifleFits = Object.keys(ATTACH).every(x => attFits('rifle', x));
    const sc = attApply(WEAPONS.boltgun, ['scope']); o.scope = [sc.mag, sc.mags, sc.reload > WEAPONS.boltgun.reload]; const rf = attApply(WEAPONS.rifle, ['quick']); o.rifleQuick = rf.mag;
    SAVE.unlocked = SAVE.unlocked.filter(x => x !== 'ember'); SAVE.primary = 'ember'; o.lockedId = primaryId(); SAVE.unlocked.push('ember'); o.openId = primaryId(); o.cost = ['needle', 'boltgun', 'ember'].map(x => UNLOCK_COST[x]); o.free0 = [UNLOCK_COST.rifle, UNLOCK_COST.shotgun];
    o.groups = WPY_GROUPS.primary.flatMap(g => g[2]).sort().join() === PRIMARIES.slice().sort().join(); o.text = ['needle', 'boltgun', 'ember'].every(x => WPY_CLASS[x] && WPY_BLURB[x] && KIT_ROLE[x] && PRIMARY_DESC[x] && WSIL[x] && wpyTraits(x).length && wpyStats(x).length);
    for (const id of ['needle', 'boltgun', 'ember']) { begin(id); foe('hunter', 120); mouse.down = true; run(0.5); draw(1 / 60); mouse.down = false; if (id === 'needle') GPR.pop = true; else startReload(); run(0.2); draw(1 / 60); }
    return o;
  });
  console.log(JSON.stringify(r));
  const near = (a, b, e) => Math.abs(a - b) <= e;
  assert.equal(r.id, 'needle'); assert.ok(r.stuck >= 4 && r.stuck < 8, 'darts stick, even on a titan plate'); assert.ok(r.key && r.popped && r.popDmg > 20, 'R sets them off'); assert.ok(!r.keyNone, 'without darts R is a reload');
  assert.ok(r.curve[1] > 4 * r.curve[0] && r.curve[2] > 2 * r.curve[1], 'more than linear'); assert.ok(r.auto < 8 && r.autoHp > r.popDmg + 40, 'eight go off alone');
  assert.ok(r.back > r.front * 2, 'darts in the back count as a hit from behind'); assert.ok(r.self > 5 && r.self < 60 && r.splash > 5, 'splash hurts neighbours and the soldier'); assert.ok(r.fell, 'darts fall out'); assert.ok(r.killed && r.xp === 1, 'pops earn weapon XP');
  assert.equal(r.bolts0, 14); assert.ok(r.noise === 60 && r.flash === 0, 'silent, no flash'); assert.equal(r.ground, 1); assert.equal(r.spent, 13); assert.equal(r.taken, 0); assert.equal(r.back0, 14);
  assert.ok(r.pin > 1.1 && r.inside === 1, 'pins a hunter'); assert.equal(r.dropped, 1, 'the bolt drops with the body'); assert.equal(r.pinBig, 0); assert.equal(r.bounced, 2, 'a bolt that bounces lies at its feet');
  assert.notEqual(r.emptySwap, 'boltgun'); assert.equal(r.pickOther, 1, 'picked up with another gun in hand'); assert.equal(r.full, 1, 'a full quiver leaves it');
  assert.ok(r.heat > 0.25 && r.heat < 0.6 && r.ammo === 28); assert.ok(r.dHi > r.dLo * 2); assert.ok(r.over && r.locked && r.noVentLocked && r.cold === 0 && r.free, 'overheats, locks, comes back');
  assert.ok(r.vent > 0.8 && r.vent < 1.7 && r.partial > 0.1 && r.partial < 0.45 && r.holster === 0, 'vent, cut short by a swap, cools in the holster'); assert.ok(r.burn > 1 && r.burnBack === 0 && r.vented === 0 && r.mags === 1, 'a hot vent burns what is in front'); assert.ok(r.dive === 0 && r.diveReload === 0);
  assert.deepEqual(r.fits, ['scope', 'reflex', 'grip', 'lantern']); assert.deepEqual(r.emberFits, ['brake']); assert.ok(r.rifleFits); assert.deepEqual(r.scope, [1, 13, true]); assert.equal(r.rifleQuick, 21);
  assert.equal(r.lockedId, 'rifle'); assert.equal(r.openId, 'ember'); assert.ok(r.cost.every(c => c.c > 0)); assert.ok(r.free0.every(c => !c)); assert.ok(r.groups && r.text);
  console.log('gear-primaries ok');
} finally { await fx.close(); }
