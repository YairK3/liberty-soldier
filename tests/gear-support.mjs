// The support gear pack: TL-3 Tether, RD-7 Skipjack, CS-2 Hoarfrost (js/05g-support.js). Run: node tests/gear-support.mjs [-v]
import { game } from './harness.mjs';
let bad = 0; const V = process.argv.includes('-v');
const check = (ok, name, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + name + ((ok && !V) || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) bad++; };
const lab = v25 => {
  window.__25d = v25; window.__faction = 'bugs'; window.__colossus = 'off';
  window.LAB = (id, level = 2, fac = 'bugs') => { // open ground, the weapon in hand, aiming right
    window.__faction = fac; SAVE.loadout = ['harpoon', 'disc', 'cryo']; startMission(level); G.state = 'play'; G.started = true; G.intro = null; G.tut = null; const w = G.world, hf = w.h25;
    G.aliens.length = 0; G.patrols.length = 0; for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; }
    w.rocks.length = 0; for (const c of w.grid) c.length = 0; w.outposts = []; w.pois = []; w.props = []; w.caches = []; w.hazard = null; G.hz = null; w.roost = null; w.optional = null; w.gates = null; w.terr = []; if (TERR.grid) TERR.grid = null;
    if (hf) { hf.H.fill(0); hf.craters.length = 0; h25Mask(hf, 0, 0, hf.nx - 1, hf.ny - 1); if (typeof h25FlowReset === 'function') h25FlowReset(); }
    const p = G.player; Object.assign(p, { dropT: 0, climbT: 0, x: 900, y: 1100, inv: 0, hp: 100, vx: 0, vy: 0, h25x: null, dead: false }); G.wave = 1e9; p.weapons[1] = makeWeapon(id); p.cur = 1; p.fireT = 0; p.reloadT = 0; G.fires.length = 0; input.active = true;
    for (const k in keys) keys[k] = false; mouse.down = false; mouse.consumed = false; POINT(1300, 1100); return p; };
  window.POINT = (x, y) => { window.AIMP = [x, y]; const p = G.player; G.cam.x = p.x; G.cam.y = p.y; if (V25.on) { mouse.sx = w2sx(x); mouse.sy = w2sy(y, V25.AIM_Z); } else { mouse.sx = VW / 2 + (x - G.cam.x) * SCALE; mouse.sy = VH / 2 + (y - G.cam.y) * SCALE; } };
  window.ROCK = (x, y, r) => { const k = { x, y, r, out: [], top: [] }; G.world.rocks.push(k); for (const c of G.world.grid) c.push(k); return k; };
  window.FOE = (t, x, y) => { const a = spawnAlien(t, x, y, true, true); a.emerge = 0; a.dropIn = 0; a.warp = 0; a.atkT = 99; a.x = x; a.y = y; return a; };
  window.TICK = (n, f) => { for (let i = 0; i < n; i++) { const dt = 1 / 60; G.t += dt; POINT(...AIMP); buildAlienGrid(); updatePlayer(dt); updateAliens(dt); buildAlienGrid(); updateBullets(dt); updateCallins(dt); updateEffects(dt); if (f && f(i) === false) return i; } return n; };
};
const g = await game({ freeze: true }), { page } = g;
async function run(v25) {
  await page.evaluate(lab, v25);
  const T = v25 ? '2.5D: ' : '';
  /* ---------- Tether ---------- */
  const H = await page.evaluate(() => { const o = {}; let p, a;
    p = LAB('harpoon'); a = FOE('spitter', 1200, 1100); a.d.speed; mouse.down = true; TICK(2); mouse.down = false; let mn = 1e9; TICK(120, () => { mn = Math.min(mn, Math.hypot(a.x - p.x, a.y - p.y)); return !SPK.rope || SPK.rope.st !== 'back'; }); o.small = { mn: Math.round(mn), stun: a.stun > 0.8, hp: a.hp > 0, st: SPK.rope && SPK.rope.st };
    TICK(200); o.after = { rope: !!SPK.rope, ammo: p.weapons[1].ammo, mags: p.weapons[1].mags };
    p = LAB('harpoon'); a = FOE('charger', 1250, 1100); a.stT = 0; const c0 = a.x; mouse.down = true; TICK(2); mouse.down = false; let ch = 0, t = 0; TICK(420, () => { if (SPK.rope && SPK.rope.st === 'heavy') { t++; if (a.state === 2) ch++; } p.hp = 100; }); o.heavy = { t: t / 60, ch, moved: Math.round(c0 - a.x), hp: a.hp, gone: !SPK.rope };
    p = LAB('harpoon'); a = FOE('charger', 1250, 1100); let f0 = a.x; TICK(100); o.freeWalk = Math.round(f0 - a.x); // the same charger without a cable
    p = LAB('harpoon'); ROCK(1250, 1100, 40); mouse.down = true; const x0 = p.x; TICK(150, () => { p.hp = 100; }); mouse.down = false; o.grapple = { dx: Math.round(p.x - x0), inRock: Math.hypot(p.x - 1250, p.y - 1100) < 40 + p.r - 4 }; TICK(90); o.grapple.mags = p.weapons[1].mags + p.weapons[1].ammo; o.grapple.rope = !!SPK.rope;
    p = LAB('harpoon'); mouse.down = true; TICK(2); mouse.down = false; TICK(160); o.miss = p.weapons[1].mags + p.weapons[1].ammo; // nothing hit: it comes back
    p = LAB('harpoon'); a = FOE('brute', 1300, 1100); mouse.down = true; TICK(2); mouse.down = false; TICK(40); const on = SPK.rope && SPK.rope.st; ROCK((p.x + a.x) / 2, 1100, 40); TICK(40); o.wall = { on, st: SPK.rope ? SPK.rope.st : null };
    p = LAB('harpoon'); a = FOE('titan', 1300, 1100); a.stT = 9; mouse.down = true; TICK(2); mouse.down = false; let tt = 0; TICK(260, () => { p.hp = 100; if (SPK.rope && SPK.rope.st === 'heavy') tt++; }); o.titan = tt / 60;
    p = LAB('harpoon'); FOE('brute', 1300, 1100); mouse.down = true; TICK(30); swapWeapon(0); TICK(60); o.swap = !!SPK.rope;
    p = LAB('harpoon'); FOE('brute', 1300, 1100); mouse.down = true; TICK(30); p.dead = true; p.respawnT = 9; p.deadX = p.x; p.deadY = p.y; TICK(5); o.dead = !!SPK.rope; return o; });
  check(H.small.mn < 46 && H.small.stun && H.small.hp, T + 'Tether: a small enemy is winched to your feet and lies stunned', H.small);
  check(!H.after.rope && H.after.ammo === 1 && H.after.mags === 9, T + 'Tether: the next harpoon loads by itself, one is spent', H.after);
  check(H.heavy.t > 5.7 && H.heavy.t < 6.4 && H.heavy.ch === 0 && H.heavy.gone, T + 'Tether: a charger is held for 6 s and cannot charge', H.heavy);
  check(H.grapple.dx > 260 && !H.grapple.inRock && H.grapple.mags === 11 && !H.grapple.rope, T + 'Tether: holding fire pulls you to a rock, not into it, and the harpoon comes back', H.grapple);
  check(H.miss === 11, T + 'Tether: a miss is wound back in', H.miss);
  check(H.wall.on === 'heavy' && H.wall.st !== 'heavy', T + 'Tether: a rock in the way takes the cable off', H.wall);
  check(H.titan > 2.6 && H.titan < 3.4, T + 'Tether: a titan is only held for 3 s', H.titan);
  check(!H.swap && !H.dead, T + 'Tether: swapping weapons or dying drops the cable', H);
  /* ---------- Skipjack ---------- */
  const D = await page.evaluate(() => { const o = {}; let p, a, b;
    const shoot = () => { mouse.down = true; TICK(1); mouse.down = false; return SPK.out[SPK.out.length - 1]; };
    p = LAB('disc'); ROCK(1300, 1100, 40); a = FOE('skitter', 1150, 1100); const a2 = FOE('skitter', 1200, 1104); a.stun = a2.stun = 9; b = shoot(); const am = p.weapons[1].ammo; let n = 0, inR = 0; const t = TICK(400, i => { if (b.on) { n = Math.max(n, b.g.n); if (Math.hypot(b.x - 1300, b.y - 1100) < 30) inR++; } if (i % 6 === 0) (o.log = o.log || []).push([Math.round(b.x), Math.round(b.y), Math.round(b.vx), b.g.n, b.on, +p.ang.toFixed(2)]); p.hp = 100; return SPK.out.length > 0; }); o.cut = { dead: a.hp <= 0 && a2.hp <= 0, n, inR, am, back: p.weapons[1].ammo, t };
    p = LAB('disc'); ROCK(1300, 1100, 40); b = shoot(); TICK(400, i => { if (i > 20) POINT(p.x - 400, p.y); return SPK.out.length > 0; }); o.cutYou = { hp: Math.round(p.hp), ammo: p.weapons[1].ammo }; POINT(1300, 1100); TICK(60); o.cutYou.later = p.weapons[1].ammo; o.cutYou.cause = G.lastHit;
    p = LAB('disc'); b = shoot(); let mx = 0; TICK(500, () => { if (b.on) mx = Math.max(mx, b.x); return SPK.out.length > 0; }); o.open = { mx: Math.round(mx), ammo: p.weapons[1].ammo }; // no rocks at all: it still comes home
    p = LAB('disc'); a = FOE('brute', 1200, 1100); a.stun = 99; const h0 = a.hp; b = shoot(); let vx = 0; TICK(60, () => { if (b.on && b.g.n === 1 && !vx) vx = b.vx; }); o.brute = { dmg: Math.round(h0 - a.hp), vx: Math.round(vx) };
    p = LAB('disc'); for (let i = 0; i < 10; i++) ROCK(900 + Math.cos(i / 10 * TAU) * 260, 1100 + Math.sin(i / 10 * TAU) * 260, 95); p.ang = 0.2; POINT(p.x + 380, p.y + 77); b = shoot(); let m2 = 0, dmg = 0; TICK(400, () => { p.hp = 100; if (b.on) { m2 = Math.max(m2, b.g.n); dmg = Math.max(dmg, b.dmg); } return SPK.out.length > 0; }); o.ring = { n: m2, dmg: Math.round(dmg), left: SPK.out.length, out: Math.hypot(b.x - 900, b.y - 1100) < 262 };
    p = LAB('disc'); p.x = 60; b = shoot(); b.vx = -620; b.vy = 0; b.x = 30; TICK(4); o.edge = b.x > 0 && b.g.n >= 1; return o; });
  check(D.cut.dead && D.cut.n >= 1 && !D.cut.inR && D.cut.back === D.cut.am + 1, T + 'Skipjack: cuts through small enemies, bounces off a rock, facing it catches it', [D.cut, D.log]);
  check(D.cutYou.hp < 100 && D.cutYou.hp > 70 && D.cutYou.later === 6, T + 'Skipjack: with your back turned it cuts you, and lies at your feet', D.cutYou);
  check(D.open.ammo === 6 && D.open.mx < 2100, T + 'Skipjack: comes home over open ground', D.open);
  check(D.brute.dmg >= 40 && D.brute.vx < 0, T + 'Skipjack: a heavy turns it round', D.brute);
  check(D.ring.n >= 3 && D.ring.n <= 8 && D.ring.dmg > 140 && !D.ring.left && D.ring.out, T + 'Skipjack: bounces inside a ring of rocks, harder each time, never through', D.ring);
  check(D.edge, T + 'Skipjack: bounces off the edge of the map');
  /* ---------- Hoarfrost ---------- */
  const C = await page.evaluate(() => { const o = { froze: {} }; let p, a;
    const kinds = { bugs: ['skitter', 'hunter', 'spitter', 'flyer', 'burrower'], tithe: ['bailiff', 'shear', 'lien'] };
    for (const f in kinds) for (const k of kinds[f]) { p = LAB('cryo', 2, f); a = FOE(k, 1050, 1100); a.under = false; if (k === 'burrower') { a.state = 2; a.stT = 9; } if (k === 'hunter') { a.state = 2; a.stT = 0.3; a.chx = -1; a.chy = 0; } a.hp = 5000; mouse.down = true; let t = 0, mv = 0; TICK(150, i => { POINT(a.x, a.y); p.hp = 100; if (a.supIce > 0 && !t) { t = i; o.x = a.x; } }); const x = a.x, y = a.y; mouse.down = false; TICK(60); mv = Math.hypot(a.x - x, a.y - y); const ice = a.supIce > 0; TICK(240, () => { p.hp = 100; }); o.froze[k] = { t, mv: Math.round(mv), ice, thaw: !(a.supIce > 0), ok: isFinite(a.x) && a.hp > 0, st: a.state }; }
    o.heavy = {}; for (const [f, k] of [['bugs', 'brute'], ['bugs', 'charger'], ['bugs', 'spewer'], ['bugs', 'titan'], ['tithe', 'assessor'], ['tithe', 'levy']]) { p = LAB('cryo', 4, f); a = FOE(k, 1080, 1100); a.stT = 9; const h0 = a.hp; mouse.down = true; TICK(120, () => { p.hp = 100; POINT(a.x, a.y); }); mouse.down = false; o.heavy[k] = { ice: a.supIce > 0, br: a.supBrit > 0, sp: +gearMul('foeSpeed', a).toFixed(2), dmg: Math.round(h0 - a.hp) }; }
    p = LAB('cryo', 4); a = FOE('brute', 1080, 1100); a.alpha = true; mouse.down = true; TICK(90, () => { p.hp = 100; POINT(a.x, a.y); }); o.boss = { f: a.supF || 0, ice: a.supIce > 0 };
    const front = br => { p = LAB('cryo'); a = FOE('brute', 1100, 1100); a.ang = Math.PI; a.supBrit = br; const h = a.hp; const k = damageAlien(a, 100, 100, 0, false, 2); return [k, Math.round(h - a.hp)]; }; o.front = [front(0), front(2)];
    const smash = (dmg, pen, melee) => { p = LAB('cryo'); a = FOE('spitter', 940, 1100); const b = FOE('spitter', 1000, 1100); b.hp = a.hp = 200; supChill(a, 20); const f = a.supIce > 0; if (melee) { SAVE.melee = 'fists'; p.meleeT = 0; TICK(1); meleeAttack(); } else damageAlien(a, dmg, 10, 0, false, pen); TICK(1); return { f, hp: Math.round(a.hp), b: Math.round(b.hp), ice: a.supIce > 0 }; };
    o.rail = smash(80, 3); o.rifle = smash(20, 1); o.fist = smash(0, 0, true); SAVE.melee = 'knife';
    p = LAB('cryo'); a = FOE('spitter', 1040, 1100); a.hp = 200; supChill(a, 20); explode(1040, 1100, 60, 100, true); TICK(1); o.blast = Math.round(a.hp);
    p = LAB('cryo'); G.fires.push({ x: 1060, y: 1100, r: 50, life: 8, max: 8 }); mouse.down = true; TICK(90); o.fire = G.fires.length; o.ice = SPK.ice.length; mouse.down = false;
    p = LAB('cryo'); a = FOE('skitter', 1050, 1100); a.hp = 5000; a.burn = 5; mouse.down = true; TICK(8); o.burn = a.burn; mouse.down = false; supChill(a, 20); a.burn = 3; TICK(2); o.thaw = !(a.supIce > 0);
    p = LAB('cryo'); a = FOE('charger', 1150, 1100); SPK.ice.push({ x: 1090, y: 1100, r: 46, t: 9, a: 0 }); a.state = 2; a.stT = 1.4; a.chx = -1; a.chy = 0; TICK(40, () => !(a.stun > 1)); o.slip = a.stun > 0.8 && a.state === 0;
    p = LAB('cryo'); ROCK(1010, 1100, 40); a = FOE('spitter', 1100, 1100); a.stun = 99; mouse.down = true; TICK(60); mouse.down = false; o.behind = a.supF || 0;
    p = LAB('cryo'); mouse.down = true; TICK(60 * 7 + 40); o.empty = { ammo: p.weapons[1].ammo, rel: p.reloadT > 0 }; TICK(170); o.empty.mags = p.weapons[1].mags; mouse.down = false; return o; });
  check(Object.values(C.froze).every(k => k.t > 10 && k.t < 100 && k.ice && k.mv < 12 && k.thaw && k.ok), T + 'Hoarfrost: small enemies, flyers, burrowers, leaping hunters and machines freeze, stay put, thaw', C.froze);
  check(Object.values(C.heavy).every(k => !k.ice && k.br && k.sp < 0.85), T + 'Hoarfrost: heavies only slow down and get brittle armour', C.heavy);
  check(!C.boss.f && !C.boss.ice, T + 'Hoarfrost: the Cantor is immune', C.boss);
  check(C.front[0][0] === 'bounce' && C.front[1][0] === 'half' && C.front[1][1] >= 50, T + 'Hoarfrost: brittle armour counts one lower', C.front);
  check(C.rail.f && C.rail.hp <= 0 && C.rail.b < 170 && C.rifle.ice && C.rifle.hp >= 170 && C.fist.hp < 100 && !C.fist.ice && C.blast <= 0, T + 'Hoarfrost: a heavy blow, a punch or a blast shatters; a light round does not', [C.rail, C.rifle, C.fist, C.blast]);
  check(!C.fire && C.ice > 0 && !C.burn && C.thaw, T + 'Hoarfrost: puts out fires, leaves ice; fire thaws', [C.fire, C.ice, C.burn, C.thaw]);
  check(C.slip, T + 'Hoarfrost: a charger slips on ice');
  check(!C.behind, T + 'Hoarfrost: not through rocks', C.behind);
  check(C.empty.mags === 2, T + 'Hoarfrost: an empty tank is swapped', C.empty);
}
try {
  await run(false);
  const M = await page.evaluate(() => { const ids = ['harpoon', 'disc', 'cryo'], codes = CALLINS.filter(c => c.code).map(c => [c.id, c.code]); return {
    clash: codes.filter(([i, c]) => codes.some(([j, d]) => i !== j && d.startsWith(c))), cost: ids.every(i => UNLOCK_COST[i] && UNLOCK_COST[i].c >= 5), locked: (SAVE.unlocked = SAVE.unlocked.filter(i => !ids.includes(i)), ids.every(i => !isUnlocked(i))),
    buy: (SAVE.unlocked.push('harpoon'), isUnlocked('harpoon') && cleanLoadout(['harpoon']).includes('harpoon')), start: START_UNLOCKED.some(i => ids.includes(i)),
    ui: ids.map(i => [i, !!ICON[i], !!WSIL[i], !!(MENU_ART.ICONS && MENU_ART.ICONS[i]), MENU_ART.weaponIds().includes(i), getStratagemIcon(i).length > 200, weaponStats(WEAPONS[i]).every(r => r[0] && r[1] && isFinite(r[2])), SM_DEPTS.some(d => d.strat.includes(i)), loTraits(CALLIN_BY_ID[i]).length > 1]) }; });
  check(!M.clash.length, 'codes: none is the start of another', M.clash);
  check(M.cost && M.locked && M.buy && !M.start, 'all three cost samples and stay locked until bought', M);
  check(M.ui.every(r => r.every(Boolean)), 'icon, silhouette, render, stats, ship department, traits', M.ui);
  const S = await page.evaluate(async () => { const ids = ['harpoon', 'disc', 'cryo'], o = {}; for (const id of ids) { const cv = document.createElement('canvas'); cv.width = 480; cv.height = 240; document.body.append(cv); const h = startPreview(cv, { kind: 'stratagem', id }); await new Promise(r => setTimeout(r, 500)); const d = cv.getContext('2d').getImageData(0, 0, 480, 240).data; const s = new Set(); for (let i = 0; i < d.length; i += 404) s.add(d[i] >> 4 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4) << 8); o[id] = [h && h.live !== false, s.size]; h && h.stop && h.stop(); cv.remove(); } return o; });
  check(Object.values(S).every(v => v[0] && v[1] > 12), 'the preview scenes draw', S);
  await page.goto(g.url + '?view=25d'); await page.waitForFunction(() => !document.getElementById('loading') && typeof V25 !== 'undefined', null, { timeout: 120000 }); await page.evaluate(() => { hideScreen(); });
  await run(true);
} catch (e) { console.error(e); bad++; }
if (g.errors.length) { console.log('PAGE ERRORS', g.errors.slice(0, 6)); bad++; }
await g.browser.close(); console.log(bad ? bad + ' FAILED' : 'gear-support: all good'); process.exit(bad ? 1 : 0);
