// 2.5D bullets, beams, cover, high ground, melee height and digging (js/04l-shots25.js). Run: node tests/shots25.mjs [-v]
import { game } from './harness.mjs';
let bad = 0; const V = process.argv.includes('-v');
const check = (ok, name, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + name + ((ok && !V) || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) bad++; };
const g = await game({ freeze: true }), { page } = g;
/* a bare map: plateau 60 high at x 900-1300, trench 34 deep along y at x 450, no rocks, no bugs */
const lab = () => {
  window.LAB = on => {
    window.__25d = on !== false; window.__faction = 'bugs';
    startMission(2); G.state = 'play'; G.intro = null; const w = G.world, hf = w.h25;
    G.aliens.length = 0; G.patrols.length = 0; for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; }
    w.rocks.length = 0; for (const c of w.grid) c.length = 0; w.outposts = []; w.pois = []; w.props = []; w.hazard = null; G.hz = null; w.roost = null; w.optional = null; w.tower = null; w.clutch = null;
    w.terminals = []; w.extract.x = 2600; w.extract.y = 2600; S25.keepW = null; DN.dark = 0; WX.px = WX.py = 0;
    if (hf) {
      hf.H.fill(0); hf.craters.length = 0; hf.H0 = null;
      for (let gy = 0; gy < hf.ny; gy++) for (let gx = 0; gx < hf.nx; gx++) { const x = gx * 8, y = gy * 8;
        if (x >= 900 && x <= 1300 && y >= 600 && y <= 1200) hf.H[gx + gy * hf.nx] = 60;
        const t = Math.abs(x - 450); if (t < 40 && y > 500 && y < 1300) hf.H[gx + gy * hf.nx] = -34 * Math.min(1, (40 - t) / 24); }
      h25Mask(hf, 0, 0, hf.nx - 1, hf.ny - 1); h25FlowReset();
    }
    for (const b of BULLETS) b.on = false;
    const p = G.player; p.dropT = 0; p.inv = 0; p.hp = 100; PUT(700, 900); return p;
  };
  window.PUT = (x, y) => { const p = G.player; p.x = x; p.y = y; p.h25x = null; p.vx = p.vy = 0; G.cam.x = x; G.cam.y = y; };
  window.LOOK = (x, y) => { const p = G.player; p.ang = Math.atan2(y - p.y, x - p.x); mouse.sx = mouse.x = (x - G.cam.x) * SCALE + VW / 2; mouse.sy = mouse.y = (y - G.cam.y) * SCALE + VH / 2; };
  window.MOB = (type, x, y) => { const a = spawnAlien(type, x, y, true, true); a.x = x; a.y = y; a.emerge = 0; a.hp = a.maxHp = 1000; a.ang = 0; return a; };
  window.FLY25 = n => { for (let i = 0; i < n; i++) { G.t += 1 / 60; buildAlienGrid(); updateBullets(1 / 60); } };
  /* one rifle-like round from the soldier at (tx, ty): damage done to a, where it ended */
  window.SHOT = (a, tx, ty, blast) => {
    LOOK(tx, ty); const p = G.player, hp = a ? a.hp : 0; buildAlienGrid();
    const b = fireBullet(p.x + Math.cos(p.ang) * 20, p.y + Math.sin(p.ang) * 20, p.ang, 1000, 20, 0, 0.7, blast || null); b.pen = 3; const z0 = b.az; let n = 0;
    while (b.on && n++ < 60) FLY25(1);
    return { dmg: a ? +(hp - a.hp).toFixed(1) : 0, x: Math.round(b.x), z0: Math.round(z0), z: Math.round(b.az) };
  };
  /* a spitter round from (x, y) at the soldier: HP lost */
  window.SPIT = (x, y) => { const p = G.player; p.hp = 100; p.inv = 0; const b = fireBullet(x, y, Math.atan2(p.y - y, p.x - x), 380, 10, 1, 1.6); let n = 0; while (b.on && n++ < 120) FLY25(1); return +(100 - p.hp).toFixed(1); };
};
try {
  await page.evaluate(lab);
  console.log('The soldier\'s shots');
  const S = await page.evaluate(() => { LAB(); const o = {};
    let a = MOB('skitter', 800, 900); o.flat = SHOT(a, 800, 900); o.flatPast = SHOT(a, 1000, 900); G.aliens.length = 0;
    a = MOB('skitter', 1150, 900); PUT(700, 900); o.cliff = SHOT(a, 1150, 900); G.aliens.length = 0; // far back on the plateau: hidden by the edge
    a = MOB('skitter', 930, 900); PUT(560, 900); o.up = SHOT(a, 930, 900); G.aliens.length = 0;
    a = MOB('skitter', 780, 900); PUT(930, 900); o.down = SHOT(a, 780, 900); o.downCursorOff = SHOT(a, 760, 925); a.x = 860; o.downSteep = SHOT(a, 860, 900); PUT(1000, 900); a.x = 780; o.downFromBack = SHOT(a, 780, 900); G.aliens.length = 0;
    a = MOB('skitter', 1200, 900); PUT(1000, 900); o.onTop = SHOT(a, 1200, 900); G.aliens.length = 0;
    a = MOB('skitter', 600, 900); const b2 = MOB('skitter', 640, 900); PUT(930, 900); o.behind = [SHOT(b2, 600, 900).dmg]; b2.hp = 0; G.aliens.length = 0;
    PUT(700, 900); a = MOB('flyer', 800, 900); a.h = 64; o.flyer = SHOT(a, 800, 900); G.aliens.length = 0;
    PUT(700, 900); o.through = SHOT(null, 1500, 900); // nothing there: stops at the cliff face
    PUT(600, 900); a = MOB('skitter', 250, 900); o.overTrench = SHOT(a, 250, 900); G.aliens.length = 0;
    a = MOB('skitter', 450, 900); PUT(750, 900); o.inTrenchFar = SHOT(a, 450, 900); PUT(505, 900); o.inTrenchNear = SHOT(a, 450, 900); G.aliens.length = 0;
    return o; });
  check(S.flat.dmg === 20 && S.flatPast.dmg === 20 && S.onTop.dmg === 20 && S.flyer.dmg === 20 && S.overTrench.dmg === 20, 'level ground: every shot lands, past the cursor, at flyers and across a trench', S);
  check(S.cliff.dmg === 0 && S.cliff.x > 860 && S.cliff.x < 910 && S.through.x < 910, 'a cliff stops a shot', S);
  check(S.up.dmg === 20, 'from the ground at a bug near a plateau edge', S.up);
  check(S.down.dmg > 0 && S.downCursorOff.dmg >= 0 && S.downSteep.dmg > 0 && S.downFromBack.dmg > 0, 'from a plateau at bugs below, also close under it and from a few steps back', S);
  check(S.down.dmg === 23 && S.up.dmg === 20 && S.behind[0] === 23, 'high ground: +15% bullet damage', [S.down, S.up, S.behind]);
  check(S.inTrenchFar.dmg > 0 && S.inTrenchNear.dmg > 0, 'your shots reach a bug down in a trench', [S.inTrenchFar, S.inTrenchNear]);

  console.log('Other guns');
  const O = await page.evaluate(() => { LAB(); const o = {};
    const run = (setup, n = 60) => { G.aliens.length = 0; G.turrets.length = 0; for (const b of BULLETS) b.on = false; const a = setup(), hp = a.hp; for (let i = 0; i < n; i++) { G.t += 1 / 60; buildAlienGrid(); updateTurrets(1 / 60); updateBullets(1 / 60); } return Math.round(hp - a.hp); };
    const tur = (x, type = 'sentry') => { const D = TURRET_DEF[type]; G.turrets.push({ x, y: 1000, type, ammo: 100, maxAmmo: 100, life: 60, maxLife: 60, ang: 0, fireT: 0, retarget: 0, losT: 0, ringT: 0, target: null }); };
    PUT(300, 300);
    o.sentryFlat = run(() => { tur(600); return MOB('brute', 800, 1000); }); o.sentryDown = run(() => { tur(930); const a = MOB('brute', 780, 1000); a.ang = Math.PI; return a; }); o.sentryUp = run(() => { tur(600); return MOB('brute', 940, 1000); }); o.sentryBlocked = run(() => { tur(800); return MOB('brute', 1100, 1000); }); o.rocketDown = run(() => { tur(930, 'rsentry'); return MOB('brute', 740, 1000); }, 90);
    const w = (id, x, bx) => { PUT(x, 1000); G.aliens.length = 0; const a = MOB('brute', bx, 1000), hp = a.hp; a.ang = Math.PI; if (bx < x) a.ang = Math.PI; LOOK(bx, 1000); const p = G.player, W = makeWeapon(id); p.weapons[1] = W; p.cur = 1; for (let i = 0; i < 20; i++) { G.t += 1 / 60; buildAlienGrid(); if (id === 'arc') { if (!i) fireArc(p, W.def, p.x + Math.cos(p.ang) * 20, p.y + Math.sin(p.ang) * 20); } else if (id === 'hbeam') w2Beam(p, W, W.def, 1 / 60); else if (!i) w2FireCharge(p, W, W.def); updateBullets(1 / 60); } return Math.round(hp - a.hp); };
    const beam = Object.keys(WEAPONS).find(k => WEAPONS[k].w2 === 'beam'), ch = Object.keys(WEAPONS).find(k => WEAPONS[k].w2 === 'charge');
    window.w2id = [beam, ch];
    const beamW = (x, bx) => { PUT(x, 1000); G.aliens.length = 0; const a = MOB('skitter', bx, 1000), hp = a.hp, W = makeWeapon(beam), p = G.player; LOOK(bx, 1000); for (let i = 0; i < 20; i++) { buildAlienGrid(); w2Beam(p, W, W.def, 1 / 60); } return Math.round(hp - a.hp); };
    o.beam = [beamW(700, 800), beamW(930, 780), beamW(700, 1150)]; o.charge = [w(ch, 600, 800), w(ch, 930, 760), w(ch, 700, 1200)]; o.arc = [w('arc', 700, 800), w('arc', 930, 800), w('arc', 800, 990)];
    // Stormrod: the near bug is behind the cliff, the far one in the open
    G.aliens.length = 0; const hid = MOB('skitter', 990, 1000), open = MOB('skitter', 740, 1000); buildAlienGrid(); PUT(300, 300); towerZap({ kind: 'stormrod', x: 860, y: 1000 }); o.zap = [hid.hp < 1000, open.hp < 1000];
    // explosive shots burst at the crosshair, down on low ground too
    G.aliens.length = 0; PUT(930, 1000); LOOK(700, 1000); const p = G.player, bl = fireBullet(910, 1000, p.ang, 600, 0, 0, 1, { r: 60, dmg: 200 }); armAt(bl, 910, 1000, 80, 600); let n = 0; while (bl.on && n++ < 90) FLY25(1); o.arm = [Math.round(bl.x), Math.round(bl.az)];
    PUT(700, 1000); LOOK(1200, 1000); const b3 = fireBullet(720, 1000, p.ang, 600, 0, 0, 1, { r: 60, dmg: 200 }); armAt(b3, 720, 1000, 80, 600); n = 0; while (b3.on && n++ < 90) FLY25(1); o.armCliff = Math.round(b3.x);
    return o; });
  check(O.sentryFlat > 0 && O.sentryDown > 0 && O.sentryUp > 0 && O.rocketDown > 0 && O.sentryBlocked === 0, 'sentries hit on the flat, up and down, and hold fire at a bug behind the edge', O);
  check(O.beam[0] > 0 && O.beam[1] > 0 && O.beam[2] === 0 && O.charge[0] > 0 && O.charge[1] > 0 && O.charge[2] === 0 && O.arc[0] > 0 && O.arc[1] > 0 && O.arc[2] === 0, 'heat beam, charge cannon and arc thrower: flat and downhill yes, through a cliff no', O);
  check(!O.zap[0] && O.zap[1], 'the Stormrod skips what the cliff hides', O.zap);
  check(Math.abs(O.arm[0] - 700) < 25 && O.arm[1] < 25 && O.armCliff > 850 && O.armCliff < 910, 'rockets burst at the crosshair below, or on the cliff in the way', [O.arm, O.armCliff]);

  const U = await page.evaluate(() => { LAB(); const o = {}, p = G.player;
    const fire = (dx, fn) => { G.aliens.length = 0; for (const b of BULLETS) b.on = false; const a = MOB('brute', p.x + dx, 1000); a.ang = dx < 0 ? Math.PI : 0; const hp = a.hp; LOOK(a.x, 1000); mouse.down = true; mouse.consumed = false; for (let i = 0; i < 40; i++) { fn(); a.stun = 9; FLY25(1); } mouse.down = false; return Math.round(hp - a.hp); };
    PUT(930, 1000); p.reloadT = 0;
    const wk = spawnWalker(930, 1000) || G.walkers[G.walkers.length - 1]; wk.torsoA = Math.PI; wk.x = 930; wk.y = 1000; p.mech = wk; o.walker = fire(-190, () => walkerGuns(p, wk, 1 / 60)); p.mech = null;
    const c = spawnRover(930, 1000) || G.rovers[G.rovers.length - 1]; c.x = 930; c.y = 1000; c.gunA = Math.PI; p.car = c; o.rover = fire(-190, () => roverGun(p, c, 1 / 60)); p.car = null;
    const e = spawnEmplace('hmgnest', 930, 1000) || EMP.list[EMP.list.length - 1]; e.x = 930; e.y = 1000; e.gun = Math.PI; e.deploy = 0; PUT(963, 1000); p.emp = e; o.hmg = fire(-223, () => empFire(p, e, 1 / 60, true)); p.emp = null;
    PUT(930, 1000); p.pack = makePack('dog'); p.pack.dogA = Math.PI; o.dog = fire(-190, () => { p.pack.dogA = 2.6; updatePack(p, 1 / 60); }); p.pack = null;
    PUT(300, 300); { const a = MOB('brute', 700, 1000); G.aliens.length = 0; G.aliens.push(a); buildAlienGrid(); const b = fireBullet(500, 1000, 0, 1300, 32, 2, .6); s25High(b, 90); let n = 0; while (b.on && n++ < 60) FLY25(1); o.gunner = 1000 - a.hp; }
    return o; });
  check(Object.values(U).every(v => v > 0), 'walker, rover gun, HMG nest and guard dog hit downhill from a plateau; so does the door gunner from the air', U);

  console.log('Enemy fire and cover');
  const C = await page.evaluate(() => { LAB(); const o = {}, p = G.player;
    PUT(700, 900); o.flat = SPIT(400 + 100, 900); PUT(450, 900); o.trenchFar = SPIT(750, 900); o.trenchClose = SPIT(497, 900);
    PUT(1000, 900); o.up = SPIT(700, 900); PUT(930, 900); o.edge = SPIT(560, 900); PUT(780, 900); o.fromTop = SPIT(930, 900); PUT(860, 900); o.underEdge = SPIT(1050, 900);
    // a crater in the open
    h25Crater(700, 1500, 61, 25.5); PUT(700, 1500); o.crater = SPIT(1000, 1500); o.craterLos = lineOfSight(1000, 1500, 700, 1500); o.craterClose = SPIT(740, 1500); o.craterOut = SHOT(MOB('skitter', 900, 1500), 900, 1500).dmg; G.aliens.length = 0;
    PUT(748, 1500); o.rimStand = SPIT(1050, 1500); p.proneT = 1; o.rimProne = SPIT(1050, 1500); o.rimProneLos = lineOfSight(1050, 1500, 748, 1500); PUT(700, 1900); o.flatProne = SPIT(1000, 1900); p.proneT = 0; o.flatStand = SPIT(1000, 1900);
    // blasts
    const boom = (x, y) => { p.hp = 1e4; p.ragT = 0; const d0 = p.hp, q = S25.SKIP; explode(x, y, 100, 100, true, true); const r = d0 - p.hp; p.hp = 100; p.ragT = 0; p.vx = p.vy = 0; if (p.rag25) p.rag25 = false; p.z = 0; return +r.toFixed(1); };
    PUT(700, 700); o.bFlat = boom(700 + 90, 700); PUT(450, 700); o.bTrench = boom(540, 700); PUT(450, 700); o.bIn = boom(450, 790);
    G.aliens.length = 0; const a = MOB('brute', 450, 1000), h0 = a.hp; buildAlienGrid(); explode(540, 1000, 100, 100, true, true); const c = MOB('brute', 700, 1100), h1 = c.hp; buildAlienGrid(); explode(790, 1100, 100, 100, true, true); o.bug = [Math.round(h0 - a.hp), Math.round(h1 - c.hp)];
    // Titan beam
    const T = (x, px) => { G.aliens.length = 0; PUT(px, 1000); const t = spawnAlien('titan', x, 1000, true, true); t.emerge = 0; return Math.round(s25Beam(t, x + (px > x ? t.r : -t.r), 1000, Math.sign(px - x), 0, 380)); };
    o.beam = [T(600, 800), T(700, 1010)];
    // Levy rockets
    const R = (sx, tx) => { G.machRockets.length = 0; G.machRockets.push({ sx, sy: 1000, tx, ty: 1000, t: 0, flight: .9, dmg: 10, x: sx, y: 1000, h: 0 }); const r = G.machRockets[0]; let lo = 1e9; for (let i = 0; i < 70 && G.machRockets.length; i++) { updateMachines(1 / 60); lo = Math.min(lo, r.h); } return [Math.round(r.tx), Math.round(lo)]; };
    PUT(300, 300); o.levy = [R(500, 1100), R(870, 1150)];
    return o; });
  check(C.flat > 0 && C.flatStand > 0 && C.flatProne > 0 && C.edge > 0 && C.fromTop > 0, 'spitters hit in the open, at a plateau edge and from above', C);
  check(C.trenchFar === 0 && C.trenchClose > 0, 'a trench covers from a distant spitter, not from one at the lip', C);
  check(C.up === 0 && C.underEdge === 0, 'no hits through a plateau edge, either way', C);
  check(C.crater === 0 && !C.craterLos && C.craterClose > 0 && C.craterOut > 0, 'a bomb crater is cover, and you can shoot out of it', C);
  check(C.rimStand > 0 && C.rimProne === 0 && !C.rimProneLos, 'lying down behind the rim hides you where standing does not', C);
  check(C.bTrench < C.bFlat * 0.35 && C.bIn > C.bFlat * 0.8 && C.bug[0] < C.bug[1] * 0.35, 'blasts: a quarter of the damage behind terrain, all of it in the same trench', C);
  check(C.beam[0] > 160 && C.beam[1] < 150, 'the Titan beam stops at a cliff', C.beam);
  check(C.levy[0][0] === 1100 && C.levy[0][1] >= 0 && C.levy[1][0] <= 1150, 'Levy rockets arc over the terrain', C.levy);

  console.log('Melee and sight');
  const M = await page.evaluate(() => { LAB(); const o = {}, p = G.player;
    const swing = (x, bx) => { PUT(x, 900); G.aliens.length = 0; const a = MOB('skitter', bx, 900); LOOK(bx, 900); p.meleeT = 0; buildAlienGrid(); meleeAttack(); return 1000 - a.hp; };
    const bite = (x, bx, z) => { PUT(x, 900); p.z = z || 0; p.hp = 100; G.aliens.length = 0; bugHit(10, MOB('skitter', bx, 900)); p.z = 0; return 100 - p.hp; };
    o.flat = [swing(700, 730), bite(700, 730)]; o.cliff = [swing(912, 882), bite(912, 882), swing(882, 912), bite(882, 912)]; o.trench = [swing(450, 482), bite(450, 482)]; o.air = bite(700, 730, 50);
    PUT(912, 900); G.aliens.length = 0; const un = MOB('skitter', 882, 900); un.aggro = false; LOOK(882, 900); buildAlienGrid(); o.td = takedownTarget() === null; un.x = 940; LOOK(940, 900); o.td2 = takedownTarget() === un;
    G.aliens.length = 0; const s = MOB('skitter', 640, 900); s.aggro = false; o.seen = [s25Seen(s, p)]; PUT(700, 900); o.seen.push(s25Seen(s, p));
    return o; });
  check(M.flat.every(v => v > 0) && M.cliff.every(v => v === 0) && M.trench.every(v => v > 0) && M.air === 0, 'melee reaches down a slope but not up or down a cliff, nor into the air', M);
  check(M.td && M.td2 && M.seen[0] > 1 && M.seen[1] === 1, 'no takedowns across a cliff; on high ground you are seen from farther', M);

  console.log('Digging');
  const D = await page.evaluate(() => { LAB(); const o = {}, h = h25At;
    G.player.inv = 1e9; const dig = (x, y, r, k, n = 1) => { for (let i = 0; i < n; i++) { fx2Kind(k); explode(x, y, r, 1, false, true); } return +h(x, y).toFixed(1); };
    o.frag = dig(300, 1700, 110, 'a'); o.frag20 = dig(300, 1700, 110, 'a', 20); o.shell = dig(700, 1700, 85, 'b'); o.shell20 = dig(700, 1700, 85, 'b', 20); o.heavy = dig(1100, 1700, 150, 'b'); o.nuke = dig(1600, 1700, 330, 'b'); o.nukeR = +h(1700, 1700).toFixed(1);
    o.pad = dig(G.world.extract.x + 60, G.world.extract.y, 85, 'b'); const n = G.world.nests[0]; const o0 = n.holes[0]; o0.dead = n.dead = false; o0.hp = 1e9; const hh = h(o0.x, o0.y); fx2Kind('b'); explode(o0.x + 20, o0.y, 85, 1, false, true); o.hole = h(o0.x, o0.y) - hh; o0.dead = n.dead = true;
    // out of any hole: no new cliff cells, whatever is dug where
    const hf = G.world.h25, M0 = hf.M.slice(); for (let i = 0; i < 400; i++) { const e = i % 2; dig(e ? 880 + Math.random() * 60 : 350 + Math.random() * 1000, 550 + Math.random() * 700, [85, 150, 75, 110][i % 4], i % 4 === 3 ? 'a' : 'b'); }
    let nw = 0, mn = 0, st = 0; const H = hf.H, H0 = hf.H0; for (let i = 0; i < H.length; i++) { if (hf.M[i] && !M0[i]) nw++; mn = Math.min(mn, H[i] - H0[i]); if (i % hf.nx < hf.nx - 1 && Math.abs(H0[i] - H0[i + 1]) < 13) st = Math.max(st, Math.abs(H[i] - H[i + 1])); }
    o.newCliffs = nw; o.deepest = +mn.toFixed(1); o.steepest = +st.toFixed(1);
    // cost of the ground change alone, and inside a whole barrage
    LAB(); const T = performance.now(); for (let i = 0; i < 500; i++) s25Dig(300 + Math.random() * 2000, 1500 + Math.random() * 800, 85, 'b'); o.msDig = +((performance.now() - T) / 500).toFixed(3); const T2 = performance.now(); s25Dig(1400, 400, 330, 'b'); o.msNuke = +(performance.now() - T2).toFixed(2);
    return o; });
  check(D.frag <= -3 && D.frag >= -7 && D.frag20 > -9, 'a grenade scrapes the ground', D);
  check(D.shell < -20 && D.shell > -30 && D.shell20 > -36 && D.heavy < -28 && D.nuke < -36 && D.nukeR < -15 && D.nuke >= -48, 'shells and bombs leave real craters, the nuke a big one, and digging in one place converges', D);
  check(D.pad === 0 && D.hole === 0, 'nothing is dug at the extraction pad or a living bug hole', D);
  check(D.newCliffs === 0 && D.deepest >= -49, '400 blasts over plateau edges and trenches make no new cliffs and stay within the depth limit', D);
  check(D.msDig < 1 && D.msNuke < 12, 'a crater costs well under a millisecond', [D.msDig, D.msNuke]);

  const K = await page.evaluate(() => { LAB(); const p = G.player; PUT(700, 900); p.hp = 1e9; for (let i = 0; i < 100; i++) MOB(['skitter', 'spitter', 'hunter'][i % 3], 400 + Math.random() * 600, 600 + Math.random() * 600);
    LOOK(860, 900); buildAlienGrid(); let T = performance.now(); for (let i = 0; i < 3000; i++) { const b = fireBullet(p.x, p.y, p.ang + (Math.random() - .5), 1000, 1, 0, .7); b.on = false; } const fire = (performance.now() - T) / 3000;
    const vol = () => { for (let i = 0; i < 300; i++) { const b = fireBullet(300 + Math.random() * 1200, 400 + Math.random() * 1000, Math.random() * 6.3, 900, 0, i % 3, 5); if (b) b.pierce = false; } let t = performance.now(), n = 0; for (let k = 0; k < 20; k++) updateBullets(1 / 60); t = (performance.now() - t) / 20; for (const b of BULLETS) b.on = false; return +t.toFixed(3); };
    vol(); const on = vol(), hf = G.world.h25; G.world.h25 = null; vol(); const off = vol(); G.world.h25 = hf; return { fireMs: +fire.toFixed(4), on, off }; });
  check(K.fireMs < 0.15 && K.on < 6, 'aiming a shot and flying 300 bullets stay cheap', K); console.log('       ' + JSON.stringify({ digMs: D.msDig, nukeMs: D.msNuke, ...K }));

  console.log('Switch off');
  const F = await page.evaluate(() => { const p = LAB(false), o = { h: G.world.h25 }; const a = MOB('skitter', 1000, 900); PUT(700, 900); o.shot = SHOT(a, 1000, 900); G.aliens.length = 0; o.spit = SPIT(1000, 900); const c = SHOTS.n; fx2Kind('b'); explode(400, 400, 85, 1, false, true); o.at = h25At(400, 400); o.hi = s25OnHigh(); return o; });
  check(F.h === null && F.shot.dmg === 20 && F.shot.z === 0 && F.spit > 0 && F.at === 0 && !F.hi, 'flat game: no heights, no digging, shots as before', F);
} finally { await g.close(); }
console.log(bad ? `\n${bad} problem(s).` : '\nAll good.');
process.exit(bad ? 1 : 0);
