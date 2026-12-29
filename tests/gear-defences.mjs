// Gear pack "defences": Brazier Sentry, Tripline Fence, Effigy Beacon. node tests/gear-defences.mjs
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
const fx = await game({ freeze: true, init: () => localStorage.setItem('liberty.guide.seen', '1') }), { page } = fx;
const ok = (n, v, x) => { assert.ok(v, n + ' ' + JSON.stringify(x ?? '')); console.log('ok  ' + n); };
const install = () => {
  window.LAB = (level = 1, faction = 'bugs') => {
    window.__faction = faction; window.__colossus = 'off'; SAVE.difficulty = 1; SAVE.tutDone = true; SAVE.diffSet = true; G.wantTut = false; hideScreen(); HUD.reset(); startMission(level); G.started = true; G.state = 'play'; G.intro = null; G.tut = null;
    const p = G.player; Object.assign(p, { dropT: 0, climbT: 0, reinforce: 0, dead: false, hp: 100, inv: 0 }); G.world.rocks.length = 0; for (const k of G.world.grid.values ? G.world.grid.values() : []) if (k.length) k.length = 0;
    G.world.nests.length = 0; G.world.props.length = 0; G.aliens.length = 0; G.patrols = []; G.maxAliens = 200; G.hz = null; p.x = 1500; p.y = 1500; return p; };
  window.TICK = (n, f) => { for (let i = 0; i < n; i++) { const d = 1 / 60; G.t += d; G.time += d; buildAlienGrid(); updateAliens(d); buildAlienGrid(); updateBullets(d); updateCallins(d); updateEffects(d); if (f) f(i); } };
  window.FOE_ = (t, x, y) => { const a = spawnAlien(t, x, y, true, true); a.emerge = 0; a.dropIn = 0; return a; };
};
try {
  await page.evaluate(install);
  const m = await page.evaluate(() => { const ids = ['brazier', 'tripfence', 'effigy'], C = ids.map(i => CALLIN_BY_ID[i]);
    return { codes: C.map(c => CALLINS.filter(o => o !== c && (o.code.startsWith(c.code) || c.code.startsWith(o.code))).map(o => o.id)), cost: ids.map(i => UNLOCK_COST[i]), locked: ids.map(i => isUnlocked(i)), icons: ids.map(i => !!ICON[i] && !!MENU_ART.ICONS[i] && getStratagemIcon(i, { size: 48 }).includes('<')),
      squad: ids.map(i => loSections().some(s => JSON.stringify(s).includes('"' + i + '"'))), ship: ids.map(i => SM_DEPTS.filter(d => d.strat.includes(i)).length), text: C.map(c => /^[\x20-\x7e]+$/.test(c.name + c.desc)) }; });
  ok('codes are free', m.codes.every(c => !c.length), m.codes); ok('cost samples, within the price range', m.cost.every(c => c && c.c >= 4 && c.c <= 14 && c.r >= 0 && c.r <= 8), m.cost); ok('locked in a new save', m.locked.every(v => !v), m.locked);
  ok('icons, Loadout and Ship entries', m.icons.every(Boolean) && m.squad.every(Boolean) && m.ship.every(n => n === 1) && m.text.every(Boolean), m);

  const b = await page.evaluate(() => { const o = {}, p = LAB(); p.x = 1300; const t = defBrazierAt(1500, 1500, 0), near = FOE_('skitter', 1620, 1500), far = FOE_('spitter', 1500, 1950); near.d = { ...near.d, spd: 0 }; far.d = { ...far.d, spd: 0 }; near.hp = near.maxHp = 5000; let burn = 0; const hp = far.hp;
    TICK(150, () => { near.x = 1620; near.y = 1500; far.x = 1500; far.y = 1950; burn = Math.max(burn, near.burn || 0); }); o.hurt = 5000 - near.hp; o.burn = burn; o.far = hp - far.hp; o.used = t.maxAmmo - t.ammo; o.fires = G.fires.length;
    G.fires.length = 0; p.x = 1590; p.y = 1500; p.hp = 100; TICK(30, () => { near.x = 1640; near.y = 1500; G.fires.length = 0; }); o.self = 100 - p.hp; const h = p.hp; p.x = 1450; TICK(30, () => { near.x = 1640; near.y = 1500; G.fires.length = 0; }); o.behind = h - p.hp;
    p.x = 1000; t.ammo = 1; TICK(20, () => { near.x = 1640; near.y = 1500; }); o.gone = DEF.braz.length; const u = defBrazierAt(1500, 1500, 0); u.life = 0.1; TICK(10); o.gone2 = DEF.braz.length; return o; });
  ok('brazier burns what is near, not what is far', b.hurt > 150 && b.burn > 1 && b.far === 0 && b.used > 10 && b.fires > 0, b); ok('its fire hurts the soldier in front, not behind', b.self > 5 && b.behind <= 0.01, b); ok('it ends with its fuel or its life', b.gone === 0 && b.gone2 === 0, b);

  const f = await page.evaluate(() => { const o = {}, p = LAB(); p.x = 1300; p.y = 1500; const F = defFenceAt(1500, 1500, 0); o.posts = F.posts.length; o.spans = F.spans.length; o.across = Math.abs(F.posts[0].x - F.posts[3].x) < 1; TICK(45);
    const s = FOE_('skitter', 1500, 1500), free = FOE_('skitter', 1800, 1500); s.hp = s.maxHp = 4000; TICK(20, () => { s.x = 1500; s.y = 1500; }); o.cut = 4000 - s.hp; o.slow = s.slow || 0; o.e = F.spans[1].e; o.max = F.spans[1].max; o.other = F.spans[0].e;
    TICK(700, () => { s.x = 1500; s.y = 1500; if (s.hp < 500) s.hp = 4000; F.life = 50; p.hp = 100; }); o.spent = F.spans[1].on; s.hp = 0; free.hp = 0; TICK(2);
    const br = FOE_('brute', 1500, 1500 + 62); br.hp = br.maxHp = 3000; const e0 = F.spans[2].on; TICK(2); o.torn = e0 && !F.spans[2].on; o.big = 3000 - br.hp; o.stun = br.stun || br.stunT || 0;
    const h = p.hp; G.aliens.length = 0; p.x = 1500; p.y = 1500 - 62; TICK(30); o.me = h - p.hp; o.left = F.spans[0].on; F.life = 0.01; TICK(3); o.gone = DEF.fences.length;
    const k = G.kills; const G2 = defFenceAt(1500, 1500, 0); TICK(45); const fl = FOE_(G.faction === 'bugs' ? 'flyer' : 'lien', 1500, 1500); const fh = fl.hp; TICK(5); o.fly = fh - fl.hp; return o; });
  ok('fence stands across the throw', f.posts === 4 && f.spans === 3 && f.across, f); ok('strands cut, slow and lose energy', f.cut > 60 && f.slow > 0 && f.e < f.max && f.other === f.max && !f.spent, f); ok('a heavy tears a strand and pays', f.torn && f.big > 300, f); ok('the soldier passes, flyers too', f.me <= 0 && f.fly === 0 && f.left && f.gone === 0, f);

  for (const fac of ['bugs', 'tithe']) {
    const e = await page.evaluate(fac => { const o = {}, p = LAB(fac === 'bugs' ? 3 : 4, fac); p.x = 1100; p.y = 1500; const q = defEffigyAt(1500, 1500, 0), T = fac === 'bugs' ? ['skitter', 'hunter', 'spitter', 'brute'] : ['shear', 'bailiff', 'shear', 'assessor'];
      const A = T.map((t, i) => FOE_(t, 1500 + 160 * Math.cos(i * 1.6), 1500 + 160 * Math.sin(i * 1.6))); TICK(40); o.lured = A.filter(a => a.glure === q).length; let min = 1e9; q.hp = 1e6; TICK(240, () => { p.hp = 100; }); o.bit = 1e6 - q.hp; o.near = A.filter(a => Math.hypot(a.x - q.x, a.y - q.y) < 60).length; o.walk = Math.hypot(q.x - 1500, q.y - 1500);
      const h = A.map(a => a.hp); q.hp = 0; p.x = 1100; TICK(1); o.boom = A.filter((a, i) => a.hp < h[i]).length; o.gone = DEF.effs.length; return o; }, fac);
    ok('effigy draws ' + fac + ', is hit and blows up', e.lured >= 3 && e.bit > 0 && e.near >= 2 && e.boom >= 2 && e.gone === 0, e);
  }
  const g = await page.evaluate(() => { const o = {}, p = LAB(); p.x = 1100; p.y = 1500; defEffigyAt(1500, 1500, 0); TICK(40); interact(); o.e = DEF.effs.length; defEffigyAt(1500, 1500, 0); const a = FOE_('skitter', 1500, 1540); a.hp = a.maxHp = 9000; const q = DEF.effs[0]; q.hp = 1e6; q.life = 0.05; a.d = { ...a.d }; TICK(5); o.fade = DEF.effs.length; o.a = 9000 - a.hp; defEffigyAt(1500, 1500, 0); defBrazierAt(1500, 1600, 0); defFenceAt(1700, 1500, 0); LAB(); o.reset = DEF.effs.length + DEF.braz.length + DEF.fences.length; return o; });
  ok('E sets it off, time runs out without a blast, a new mission clears all', g.e === 0 && g.fade === 0 && g.a === 0 && g.reset === 0, g);
  const d = await page.evaluate(() => { const p = LAB(); p.x = 1400; const o = {}; for (const [id, k] of [['brazier', 'braz'], ['tripfence', 'fences'], ['effigy', 'effs']]) { landGear(id); o[id] = DEF[k].length; } function landGear(id) { gearLandTest(id); } function gearLandTest(id) { const c = CALLIN_BY_ID[id]; c.land({ x: p.x + 100, y: p.y, ang: 0, kind: c.pod }); } G.t = 5; draw(1 / 60); draw(1 / 60); return o; });
  ok('pods set them up and they draw', d.brazier === 1 && d.tripfence === 1 && d.effigy === 1, d);
} finally { await fx.close(); }
console.log('defences: all good');
