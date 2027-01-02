// Gear pack "packs": Mantle Cloak, Hornet Rack, Heron Wing. Fixed-step play, no rendering except a few frames per view.
import { game } from './harness.mjs';
import assert from 'node:assert/strict';
const { page, close } = await game({ freeze: true, seed: 2212 });
const setup = () => {
  window.must = (c, n) => { if (!c) throw Error(n + ' failed'); };
  window.near = (a, b, e, n) => { if (!(Math.abs(a - b) <= e)) throw Error(n + ': ' + a + ' is not ' + b); };
  window.fresh = (id, level = 2) => { // an empty map with the pack on
    window.__faction = 'bugs'; window.__colossus = 'off'; startMission(level); G.started = true; G.state = 'play'; G.intro = null; G.tut = null; G.hz = null; G.world.weather = null; envStart(); input.active = true;
    for (const k in keys) keys[k] = false; mouse.down = false; G.aliens.length = 0; G.patrols = []; G.maxAliens = 0; updateMission = () => { G.time += 1 / 60; };
    const p = G.player; Object.assign(p, { dropT: 0, climbT: 0, inv: 0, hp: 100 }); p.pack = makePack(id); G.world.rocks.length = 0; G.world.grid.forEach(c => { c.length = 0; }); return p;
  };
  window.run = (s, each) => { for (let i = 0; i < Math.round(s * 60); i++) { simulationStep(); if (each) each(i); } };
  window.foe = (type, x, y, aggro = true) => { G.maxAliens = 99; spawnAlien(type, x, y, aggro); const a = G.aliens[G.aliens.length - 1]; a.emerge = 0; G.maxAliens = 0; buildAlienGrid(); return a; };
  window.aim = (x, y) => { mouse.sx = w2sx(x); mouse.sy = w2sy(y, V25.on ? groundZ(x, y) : 0); };
};
try {
  await page.evaluate(() => { if ($('guide')?.open) $('guideSkip').click(); replaceSave({ level: 2, best: 5, wins: 3, difficulty: 1, samples: { c: 200, r: 20 }, tutDone: true, loadout: DEFAULT_LOADOUT.slice() }); });
  await page.evaluate(setup);
  // locks, prices, codes, resupply
  await page.evaluate(() => {
    const want = { cloakpack: ['DUDLR', 10, 2], rackpack: ['DULUD', 9, 1], hoverpack: ['DUUDR', 8, 1] };
    for (const id in want) { const c = CALLIN_BY_ID[id], [code, n, r] = want[id];
      must(c && c.code === code && c.cat === 'pack' && PACKS[c.pod], id + ' entry'); must(UNLOCK_COST[id].c === n && UNLOCK_COST[id].r === r && !isUnlocked(id), id + ' is locked and priced');
      must(!CALLINS.some(o => o !== c && (o.code.startsWith(code) || code.startsWith(o.code))), id + ' code is its own'); must(ICON[id] && MENU_ART.ICONS[id], id + ' icons');
      G.state = 'menu'; showStart(); setBriefTab('loadout'); must(loBuy(id) && isUnlocked(id), id + ' can be bought'); }
    near(SAVE.samples.c, 200 - 27, 0, 'samples paid'); must(replaceSave(JSON.parse(JSON.stringify(SAVE))) !== false && isUnlocked('rackpack'), 'the save keeps them');
    SAVE.ship = { engineering: 2 }; must(makePack('rackpack').charges === 5 && gpkCloakMax() === 8 && gpkFuelMax() === 4, 'engineering bonus'); SAVE.ship = {};
  });
  // Mantle Cloak
  await page.evaluate(() => {
    const p = fresh('cloakpack'), k = p.pack, a = foe('hunter', p.x + 330, p.y), x0 = p.x, y0 = p.y; run(0.3); must(a.aggro && a.los !== false, 'the hunter sees him'); const see = sightRange();
    usePack(); must(k.on, 'cloak on'); p.x -= 160; p.y += 200; run(0.2); must(a.los === false && Math.hypot(a.lastX - x0, a.lastY - y0) < 90, 'it searches where he vanished'); near(gearMul('sight', p), 0.14, 0.001, 'sight');
    a.hp = a.max = 1e6; run(2.4); must(p.hp === 100, 'nothing touched him'); const left = k.left; near(left, 6 - 2.6, 0.15, 'time burns');
    keys.KeyW = keys.ShiftLeft = true; run(0.5); keys.KeyW = keys.ShiftLeft = false; must(left - k.left > 0.75, 'sprinting burns more'); run(3); must(!k.on && k.left < 1 && see > 0, 'runs out');
    G.aliens.length = 0; usePack(); must(!k.on, 'not while nearly empty'); run(21); near(k.left, 6, 0.01, 'full again');
    G.aliens.length = 0; const b = foe('brute', p.x + 260, p.y); b.d = Object.assign({}, b.d); b.hp = b.max = 1e6; usePack(); aim(b.x, b.y); run(0.1); const h0 = b.hp;
    damageAlien(b, 50, 0, 0, false, 9); const plain = h0 - b.hp; mouse.down = true; run(0.05); mouse.down = false; must(!k.on && k.ambT > G.time, 'a shot ends it');
    BULLETS.forEach(q => { q.life = 0; }); k.ambT = G.time + 1; const h1 = b.hp; damageAlien(b, 50, 0, 0, false, 9); near((h1 - b.hp) / plain, 1.5, 0.02, 'the first hit is an ambush'); run(0.1); const h2 = b.hp; damageAlien(b, 50, 0, 0, false, 9); near((h2 - b.hp) / plain, 1, 0.02, 'only the first');
  });
  // Hornet Rack
  await page.evaluate(() => {
    const p = fresh('rackpack'), k = p.pack; run(0.1); aim(p.x + 300, p.y); usePack(); must(k.charges === 4, 'no target, no missile');
    const small = foe('skitter', p.x + 300, p.y + 40), big = foe('brute', p.x + 320, p.y - 40), other = foe('skitter', p.x + 290, p.y + 60); for (const a of [small, big, other]) { a.stun = 9; }
    big.hp = big.max = 5000; const T = gpkRackPick(p, []); must(T[0] === big && T.length === 2, 'the brute first'); const hb = big.hp, s2 = T[1];
    usePack(); usePack(); must(k.charges === 3, 'one volley at a time'); run(1.6); must(hb - big.hp > 250, 'the brute was hit: ' + (hb - big.hp)); must(s2.hp <= 0 || !G.aliens.includes(s2), 'the small one died'); must(p.hp === 100, 'he is unhurt at 300');
    for (let i = 0; i < 3; i++) { run(1.2); usePack(); } run(1.4); must(k.charges === 0, 'eight missiles'); usePack(); must(k.charges === 0, 'then empty');
    G.pods.push({ x: p.x, y: p.y, kind: 'supply', life: 30, landed: true, t: 0 }); run(0.3); must(k.charges === 4, 'a Resupply fills it');
  });
  // Heron Wing, flat maps
  await page.evaluate(() => {
    const p = fresh('hoverpack'), k = p.pack; run(0.1); const rock = { x: p.x + 70, y: p.y, r: 30, s: 1, out: [], top: [] }; G.world.rocks.push(rock); const ra = rocksAt; rocksAt = (x, y) => Math.hypot(x - rock.x, y - rock.y) < 300 ? [rock] : [];
    try {
      const a = foe('skitter', p.x - 20, p.y), h0 = p.hp; keys.KeyX = true; usePack(); must(k.on, 'takes off'); run(0.5); must(p.jumpT > 0 && k.z > 40, 'up at height'); a.x = p.x; a.y = p.y;
      keys.KeyD = true; const x0 = p.x, f0 = k.fuel, s0 = G.shots; aim(p.x + 400, p.y); mouse.down = true; run(0.5); mouse.down = false; must(p.x > x0 + 50, 'over the low rock'); must(G.shots > s0, 'he can shoot'); near(f0 - k.fuel, 0.5, 0.03, 'burns fuel'); must(p.hp === h0, 'a skitter cannot reach him');
      bugHit(20, foe('brute', p.x + 10, p.y)); must(p.hp < h0, 'a brute can'); G.aliens.length = 0; p.hp = 100; const mid = Math.hypot(p.x - rock.x, p.y - rock.y); keys.KeyD = false; p.x = rock.x + 4; p.y = rock.y; keys.KeyX = false; run(1.2);
      must(!k.on && p.jumpT <= 0 && Math.hypot(p.x - rock.x, p.y - rock.y) >= rock.r * 0.8 + p.r - 1, 'lands beside the rock, not in it (' + mid + ')');
      rock.r = 60; p.x = rock.x - 110; p.y = rock.y; keys.KeyX = keys.KeyD = true; usePack(); run(1.2); must(p.x < rock.x - 50, 'a tall rock stops him'); keys.KeyD = false; run(2.6); must(!k.on && k.fuel < 1, 'out of fuel, down again'); run(0.5); must(!k.on, 'holding X does not restart it');
      keys.KeyX = false; run(8.5); near(k.fuel, 3, 0.01, 'refuels on the ground'); keys.KeyX = true; usePack(); run(0.4); input.onDown('KeyC'); must(!k.on && p.diveT > 0, 'C dives out of the air'); keys.KeyX = false; run(1.5);
      { const q = makePack('jump'); G.pods.push({ x: p.x, y: p.y, kind: 'pack', pack: q, landed: true, fall: 0, life: 0 }); k.fuel = 3; keys.KeyX = true; usePack(); run(0.4); interact(); run(0.3); must(p.pack === k && isFinite(p.x) && isFinite(p.y), 'E over a landed pack while hovering leaves him flying');
        keys.KeyX = false; run(1.5); interact(); run(0.2); must(p.pack === q && isFinite(p.x), 'on the ground E swaps'); G.pods.length = 0; p.pack = k; k.fuel = 3; run(0.2); }
      keys.KeyX = true; usePack(); run(0.4); killPlayer(); must(p.dead, 'dies in the air'); run(0.3); must(G.pods.some(q => q.kind === 'pack' && q.pack === k), 'the pack drops'); keys.KeyX = false; draw(1 / 60);
    } finally { rocksAt = ra; }
  });
  for (const id of ['cloakpack', 'rackpack', 'hoverpack']) await page.evaluate(id => { const p = fresh(id); keys.KeyX = true; foe('brute', p.x + 160, p.y); aim(p.x + 160, p.y); usePack(); run(0.3); updateHUD(1 / 60); draw(1 / 60); G.pods.push({ x: p.x + 60, y: p.y, kind: 'pack', pack: makePack(id), life: 60, landed: true }); draw(1 / 60); keys.KeyX = false; must($('wPack').querySelector('svg') && $('wPack').querySelector('b, s u'), 'HUD tile'); }, id);
  // the tilted view: real heights
  await page.goto(page.url().split('?')[0] + '?view=25d'); await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 }); await page.evaluate(setup);
  const seen = await page.evaluate(() => {
    if ($('guide')?.open) $('guideSkip').click();
    const p = fresh('hoverpack', 5), k = p.pack, w = G.world; must(w.h25, 'the map has heights'); run(0.1); let lip = null;
    for (let i = 0; i < 60000 && !lip; i++) { const x = 300 + (i * 37) % (w.W - 600), y = 300 + (i * 91) % (w.H - 600), h = h25At(x, y), n = h25At(x + 50, y); if (h < 6 && n - h > 40 && n - h < 92 && h25At(x + 90, y) - h > 40 && h25At(x - 50, y) < 8 && h25At(x + 90, y) - h < 92) lip = { x, y, h: n }; }
    must(lip, 'found a cliff'); p.x = lip.x; p.y = lip.y; p.z = 0; keys.KeyX = true; usePack(); run(0.35); must(p.z > 20, 'up'); keys.KeyD = true; run(0.9); keys.KeyD = false; const up = h25At(p.x, p.y); must(up > 35, 'over the lip: ' + up); must(p.z >= 0, 'above it'); keys.KeyX = false; run(1.2);
    must(!k.on && Math.abs(p.z) < 0.01 && h25At(p.x, p.y) > 30, 'stands on the plateau'); run(8); keys.KeyX = keys.KeyA = true; usePack(); run(1.4); keys.KeyX = keys.KeyA = false; run(2); must(!k.on && p.z < 1 && h25At(p.x, p.y) < 20, 'and floats down again');
    draw(1 / 60); return { lip };
  });
  assert.ok(seen.lip);
  for (const id of ['cloakpack', 'rackpack', 'hoverpack']) await page.evaluate(id => { const p = fresh(id, 5); keys.KeyX = true; foe('brute', p.x + 160, p.y); aim(p.x + 160, p.y); usePack(); run(0.3); draw(1 / 60); draw(1 / 60); keys.KeyX = false; }, id);
  console.log('gear packs: ok');
} finally { await close(); }
