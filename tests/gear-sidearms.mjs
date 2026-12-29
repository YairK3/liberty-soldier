// node tests/gear-sidearms.mjs : gear pack sidearms (js/05g-sidearms.js, js/13-sidearms.js): Candle, Docket, Breach Maul, Throwing Hatchet.
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
const { page, open, close } = await game({ freeze: true, seed: 5150, init: () => localStorage.setItem('liberty.guide.seen', '1') });
const check = (name, r) => { for (const [k, v] of Object.entries(r)) { assert.equal(v, true, name + ': ' + k + ' = ' + JSON.stringify(v)); console.log('  ok  ' + name + ': ' + k); } };
const setup = () => {
  document.getElementById('diffPick')?.remove(); GUIDE.end();
  window.step = n => { for (let i = 0; i < n; i++) simulationStep(); };
  window.look = () => { updateHUD(STEP); draw(STEP); };
  window.fresh = (o = {}) => { // a clean spot, no enemies
    Object.assign(SAVE, { sound: false, difficulty: 1, tutDone: true, diffSet: true, sidearm: 'pistol', melee: 'knife', unlocked: ['flarepistol', 'sawnoff', 'maul', 'hatchet'] }, o);
    G.wantTut = false; window.__faction = 'bugs'; window.__colossus = 'off'; startMission(4); hideScreen(); G.started = true; G.state = 'play'; G.intro = null; input.active = true;
    const p = G.player; Object.assign(p, { dropT: 0, climbT: 0, inv: 1e9, ang: 0 }); G.aliens.length = 0; G.patrols = []; G.maxAliens = 0; G.zoom = SCALE / BASE_SCALE; clearKeys(); aim(p.x + 200, p.y); step(1); G.aliens.length = 0; return p;
  };
  window.aim = (x, y) => { mouse.sx = w2sx(x); mouse.sy = w2sy(y, groundZ(x, y)); };
  window.put = (type, dx, dy, o) => { G.maxAliens = 99; const a = spawnAlien(type, G.player.x + dx, G.player.y + dy, true, true); return Object.assign(a, { emerge: 0, stun: 99, ang: Math.PI }, o); };
  window.press = () => { keys.KeyV = true; meleeAttack(); }; window.letGo = () => { keys.KeyV = false; };
};
const rules = async (pg, tag) => {
  await pg.evaluate(setup);
  check(tag + 'maul', await pg.evaluate(() => {
    const o = {}; let p = fresh({ melee: 'maul' });
    let a = put('brute', 50, 0, { ang: 0 }), hp = a.hp; aim(a.x, a.y); step(1); press(); step(3); letGo(); step(14); // from behind, a tap
    o.tap = a.hp < hp && hp - a.hp < 250 && !SDA.hold && p.meleeT > 0;
    p = fresh({ melee: 'maul' }); a = put('brute', 50, 0); hp = a.hp; aim(a.x, a.y); step(1); // head on: the tap bounces, the charge doesn't
    press(); step(3); letGo(); step(14); o.tapBounces = a.hp === hp;
    p.meleeT = 0; const b = put('skitter', 40, 75), far = put('skitter', 40, 230); far.hp = far.max = 400; b.hp = b.max = 400; const by = b.y, fh = far.hp;
    press(); step(70); o.charged = SDA.hold.t >= SDA_C.charge; if (window.look) look(); letGo(); step(9);
    o.fullPierces = a.hp < hp; o.shock = b.hp < 400 && b.stag > 0; step(8); o.pushed = b.y > by + 5; o.farSafe = far.hp === fh; look();
    const plate = a.front; step(75); p.meleeT = 0; a.x = p.x + 50; a.y = p.y; a.ang = Math.PI; a.vx = a.vy = 0; press(); step(70); letGo(); step(9); o.secondBreaksPlate = !!a.broken || a.hp <= 0;
    p = fresh({ melee: 'maul' }); const s = put('skitter', 38, 0, { front: 2, shield: true }); s.hp = s.max = 900; aim(s.x, s.y); step(1); press(); step(70); letGo(); step(9); o.lightPlateAtOnce = !!s.broken;
    p = fresh({ melee: 'maul' }); press(); step(20); p.dropT = 1; step(2); o.cancels = !SDA.hold; return o;
  }));
  check(tag + 'hatchet', await pg.evaluate(() => {
    const o = {}; let p = fresh({ melee: 'hatchet' }); let a = put('spitter', 34, 0), hp = a.hp; aim(a.x, a.y); step(1);
    press(); letGo(); o.chop = Math.abs(hp - a.hp - 55) < 30 || a.hp <= 0; step(30); G.aliens.length = 0; step(1);
    press(); step(3); letGo(); step(1); o.tapSwings = p.meleeT > 0 && !SDA.hat; step(30);
    aim(p.x + 160, p.y); a = put('brute', 160, 0, { ang: 0 }); hp = a.hp; step(1); press(); step(20); o.aiming = SDA.hold.t >= SDA_C.aim; look(); letGo(); step(1); o.out = SDA.hat.st === 'air' && meleeHand() === 'fists'; look();
    step(25); o.sticks = SDA.hat.st === 'stuck' && a.hp < hp; look(); a.x += 40; step(1); o.rides = Math.hypot(SDA.hat.x - a.x, SDA.hat.y - a.y) < a.r + 6;
    damageAlien(a, 1e5, 1, 0); step(2); o.falls = SDA.hat.st === 'ground'; look(); p.x = SDA.hat.x; p.y = SDA.hat.y; step(2); o.pickUp = !SDA.hat && meleeHand() === 'hatchet';
    p = fresh({ melee: 'hatchet' }); aim(p.x + 200, p.y); step(1); press(); step(20); letGo(); step(40); o.ground = SDA.hat.st === 'ground' && Math.abs(Math.hypot(SDA.hat.x - p.x, SDA.hat.y - p.y) - 200) < 40; p.y += 200; step(480); o.comesBack = !SDA.hat; return o;
  }));
  check(tag + 'takedowns', await pg.evaluate(() => {
    const o = {}; for (const id of ['maul', 'hatchet']) { const p = fresh({ melee: id }); const a = put('spitter', 40, 0, { aggro: false, sus: 0, ang: 0 }); a.hp = a.max = 400; aim(a.x, a.y); step(1); a.aggro = false; a.sus = 0; o[id + 'Prompt'] = takedownTarget() === a; press(); o[id] = a.hp <= 0 && G.takedowns === 1; letGo(); step(20); } return o;
  }));
  check(tag + 'candle', await pg.evaluate(() => {
    const o = {}; let p = fresh({ sidearm: 'flarepistol' }); swapWeapon(2); G.world.hour = 1; const a = put('brute', 150, 0, { ang: 0 }), near = put('skitter', 150, 120), far = put('skitter', 150, 700); aim(a.x, a.y); step(10); const hp = a.hp;
    mouse.down = true; step(2); mouse.down = false; o.reloads = p.reloadT > 0 && G.shots === 1; look(); step(22); const f = SDA.flares[0]; o.sticks = !!f && f.a === a; const h1 = a.hp; o.hit = h1 < hp;
    step(120); o.burns = a.hp < h1 - 20; o.marks = sdaMarked(near) && !sdaMarked(far); o.lights = flareLit(a.x, a.y) > 0.5 && flareLit(a.x, a.y + 600) === 0; look();
    step(300); const h2 = a.hp; step(120); o.burnEnds = a.hp === h2; damageAlien(a, 1e6, 1, 0); step(2); o.falls = f.a === null; look();
    step(600); o.dies = SDA.flares.length === 0; o.unlimited = curWeapon().ammo === 1; aim(p.x + 200, p.y); step(1); mouse.down = true; step(420); mouse.down = false; o.atMostThree = SDA.flares.length === 3; look(); return o;
  }));
  check(tag + 'docket', await pg.evaluate(() => {
    const o = {}; let p = fresh({ sidearm: 'sawnoff' }); swapWeapon(2); const a = put('brute', 46, 0, { ang: 0 }); a.hp = a.max = 5000; aim(a.x, a.y); step(10); const x = p.x; mouse.down = true; step(3); o.oneShot = curWeapon().ammo === 1; step(30); mouse.down = false;
    o.hurts = 5000 - a.hp > 250; o.kick = p.x < x - 4; o.reload = p.reloadT > 1.5; step(150); o.full = curWeapon().ammo === 2; look();
    p = fresh({ sidearm: 'sawnoff' }); swapWeapon(2); const was = carrying; carrying = () => ({ shell: true }); mouse.down = true; step(20); const held = curWeapon().ammo; mouse.down = false; carrying = was; o.needsBothHands = held === 2; return o;
  }));
};
try {
  await rules(page, '');
  check('locks and menus', await page.evaluate(() => {
    const o = {}; fresh({ unlocked: [], sidearm: 'sawnoff', melee: 'maul' });
    o.lockedFallsBack = meleeId() === 'knife' && sidearmId() === 'pistol'; SAVE.melee = 'nonsense'; o.unknownFallsBack = meleeId() === 'knife'; SAVE.melee = 'fists'; o.fistsFree = meleeId() === 'fists' && !UNLOCK_COST.knife && !UNLOCK_COST.fists; SAVE.melee = '__proto__'; o.protoSafe = meleeId() === 'knife';
    o.presetLocked = kitProblem(Object.assign(currentKit('x'), { melee: 'hatchet' })) === 'Locked equipment';
    SAVE.melee = 'knife'; SAVE.samples = { c: 40, r: 4 }; G.state = 'menu'; showStart();
    for (const [tab, id, kind] of [['secondary', 'flarepistol', 'sidearm'], ['secondary', 'sawnoff', 'sidearm'], ['melee', 'maul', 'melee'], ['melee', 'hatchet', 'melee']]) {
      TERM.go('weaponry', tab, null, true); WPY.sel[tab] = id; weaponryRefresh(true); const c = document.querySelector('.wpy-card[data-wid="' + id + '"]'); const c0 = SAVE.samples.c; o[id + 'Card'] = !!c && !!c.querySelector('.wpy-cost') && !!UNLOCK_COST[id];
      $('wpyEquip').click(); if (SAVE[kind] !== id) $('wpyEquip').click(); o[id + 'Bought'] = isUnlocked(id) && SAVE[kind] === id && SAVE.samples.c === c0 - UNLOCK_COST[id].c;
      o[id + 'Stats'] = wpyStats(id).length >= 5 && !!MENU_ART.wpnKit.W[id] && (!WEAPONS[id] || !!WSIL[id]) && !!WPY_BLURB[id] && !!WPY_CLASS[id];
    } return o;
  }));
  const p2 = await open('?view=25d'); await rules(p2, '2.5D ');
} finally { await close(); }
