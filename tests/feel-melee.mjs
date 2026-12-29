// Melee and takedown feel (js/04n-melee.js). Run: node tests/feel-melee.mjs [-v]
import { game } from './harness.mjs';
let bad = 0; const V = process.argv.includes('-v');
const check = (ok, name, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + name + ((ok && !V) || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) bad++; };
const g = await game({ freeze: true }), { page } = g;
const lab = () => {
  window.LAB = (d25, melee = 'knife') => {
    window.__25d = d25; window.__faction = 'bugs'; window.__colossus = 'off'; SAVE.melee = melee; startMission(1); G.state = 'play'; G.intro = null; const w = G.world;
    G.aliens.length = 0; G.patrols.length = 0; for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; }
    w.rocks.length = 0; for (const c of w.grid) c.length = 0; w.outposts = []; w.pois = []; w.props = []; w.hazard = null; G.hz = null; w.roost = null; w.optional = null; w.terr = []; TERR.here = null; WX.px = WX.py = 0;
    if (w.h25) { w.h25.H.fill(0); w.h25.craters.length = 0; for (let y = 0; y < w.h25.ny; y++) for (let x = 0; x < w.h25.nx; x++) if (y * 8 <= 700) w.h25.H[x + y * w.h25.nx] = 80; h25Mask(w.h25, 0, 0, w.h25.nx - 1, w.h25.ny - 1); }
    clearKeys(); mouse.down = false; G.menu.open = false; G.menu.ready = null; for (const b of BULLETS) b.on = false; G.stop = 0; G.shake = 0; G.kick.x = G.kick.y = 0; FEEL.stopT = -9; FEEL.stopSum = 0;
    const p = G.player; Object.assign(p, { dropT: 0, climbT: 0, x: 1200, y: 900, vx: 0, vy: 0, inv: 0, hp: 100, h25x: null, stam: 1, diveT: 0, proneT: 0, ragT: 0, jumpT: 0, reloadT: 0, meleeT: 0, z: 0, ang: 0 }); AIMAT(1500, 900); G.wave = 1e9; TICK(12); return p;
  };
  window.AIMAT = (x, y) => { window.__aim = [x, y]; }; screenToWorld = () => ({ x: __aim[0], y: __aim[1] });
  window.MOB = (t, dx, dy = 0, hold = true, aggro = true) => { const a = spawnAlien(t, G.player.x + dx, G.player.y + dy, aggro, true); a.emerge = 0; a.dropIn = 0; if (hold) a.stun = 99; a.ang = aggro ? Math.PI : 0; return a; };
  window.TICK = (n, f) => { for (let i = 0; i < n; i++) { G.t += 1 / 60; G.time += 1 / 60; buildAlienGrid(); updatePlayer(1 / 60); updateAliens(1 / 60); buildAlienGrid(); updateBullets(1 / 60); updateEffects(1 / 60); if (f && f(i)) break; } };
  window.HIT = () => { buildAlienGrid(); meleeAttack(); };
};
try {
  await page.evaluate(lab);
  for (const d25 of [false, true]) {
    console.log(d25 ? '2.5D heights' : 'Top-down');
    const M = await page.evaluate(d25 => { const o = {};
      for (const id of ['knife', 'fists']) { const p = LAB(d25, id), a = MOB('spitter', 45); a.hp = a.max = 1e6; const D = [], T = []; const reach = a.x - p.x;
        let hp = a.hp, n = 0; const hurt = i => { if (a.hp < hp) { D.push(hp - a.hp); T.push(i); hp = a.hp; } };
        HIT(); hurt(0); o[id + 'Now'] = D.length === 1;
        TICK(400, i => { p.x = 1200; p.y = 900; p.vx = p.vy = 0; a.x = 1200 + reach; a.y = 900; meleeAttack(); hurt(i + 1); }); // mashing
        const per = 3, whole = Math.floor((D.length - 1) / per) * per, sum = D.slice(0, whole).reduce((s, v) => s + v, 0); o[id] = { D: D.slice(0, 4).map(v => v / D[0]), dps: sum / (T[whole] / 60) / (D[0] / MELEE[id].cd), T: T.slice(0, 5) }; }
      return o; }, d25);
    check(M.knifeNow && M.fistsNow, 'a press in reach hurts in the same step');
    for (const id of ['knife', 'fists']) check(M[id].D[1] === 1 && M[id].D[2] > 1.3 && M[id].D[3] === 1 && Math.abs(M[id].dps - 1) < 0.07, id + ': plain, plain, heavy at the same damage per second', M[id]);
    const L = await page.evaluate(d25 => { const o = {};
      let p = LAB(d25), a = MOB('skitter', 0), R = MELEE.knife.range + p.r + a.r; a.x = p.x + R + 24; let h = a.hp, n = 0; HIT(); o.early = a.hp < h; TICK(12, i => { n = i + 1; return a.hp < h; }); o.n = n; o.hit = a.hp < h; o.moved = p.x - 1200; o.stam = p.stam;
      p = LAB(d25); a = MOB('skitter', R + 24); keys.KeyA = true; TICK(10); a.x = p.x + R + 20; h = a.hp; const x = p.x; HIT(); TICK(8); o.back = a.hp === h && p.x < x; keys.KeyA = false;
      p = LAB(d25); a = MOB('skitter', R + 80); h = a.hp; HIT(); TICK(10); o.far = a.hp === h && Math.abs(p.x - 1200) < 6;
      p = LAB(d25); a = MOB('skitter', R + 24); h = a.hp; p.stam = 0.02; HIT(); TICK(10); o.tired = Math.abs(p.x - 1200) < 6;
      if (d25) { p = LAB(d25); p.y = 720; p.h25x = null; AIMAT(1200, 300); TICK(20); p.vx = p.vy = 0; const y = p.y; a = MOB('skitter', 0, 0); a.x = p.x; a.y = y - R - 20; h = a.hp; HIT(); TICK(10); o.cliff = a.hp === h && Math.abs(p.y - y) < 8; }
      return o; }, d25);
    check(!L.early && L.hit && L.n <= 7 && L.moved > 12 && L.moved < 40 && L.stam < 0.96, 'a step out of reach: lunges and lands within 7 steps, for stamina', L);
    check(L.back && L.far && L.tired && L.cliff !== false, 'no lunge while backing off, too far, out of breath or up a cliff', L);
    const B = await page.evaluate(d25 => { const o = {}; let p = LAB(d25), a = MOB('spitter', 45); a.hp = 1e6; HIT(); const h = a.hp; TICK(14); const m0 = p.meleeT; a.x = p.x + 45; a.vx = 0; meleeAttack(); o.wait = a.hp === h && m0 > 0; TICK(Math.ceil(m0 * 60) + 1); o.buf = a.hp < h;
      p = LAB(d25); a = MOB('spitter', 45); a.hp = 1e6; HIT(); p.vx = p.vy = 0; const h2 = a.hp; TICK(2); meleeAttack(); TICK(45); o.stale = a.hp === h2; // pressed far too early: forgotten
      p = LAB(d25); const w = curWeapon(); w.ammo = 3; startReload(); TICK(10); const r = p.reloadT; HIT(); TICK(6); o.held = Math.abs(p.reloadT - r) < 0.03; TICK(20); o.on = p.reloadT > 0 && p.reloadT < r - 0.05; TICK(300); o.full = w.ammo > 3;
      p = LAB(d25); const w2 = curWeapon(), am = w2.ammo; HIT(); mouse.down = true; TICK(5); o.noShot = w2.ammo === am; TICK(20); mouse.down = false; o.shot = w2.ammo < am; return o; }, d25);
    check(B.wait && B.buf && B.stale, 'a press just before he is ready is kept, one far too early is not', B);
    check(B.held && B.on && B.full && B.noShot && B.shot, 'a swing holds the reload and the gun, then both carry on', B);
    const H = await page.evaluate(d25 => { const o = {};
      const push = (id, t) => { const p = LAB(d25, id), a = MOB(t, 45); a.hp = 500; a.stun = 0; a.atkT = 9; HIT(); const v = [a.vx, a.vy]; for (let i = 0; i < 20; i++) TICK(1); return { v: Math.hypot(...v), side: Math.abs(v[1]) / (Math.hypot(...v) || 1), stun: a.stun, px: p.x - 1200 }; };
      o.k = push('knife', 'skitter'); o.f = push('fists', 'skitter'); o.b = push('knife', 'brute');
      const stop = id => { const p = LAB(d25, id), a = MOB('brute', 50); a.hp = 1e6; HIT(); o['early' + id] = G.stop > 0; let s = 0; TICK(5, () => { s = Math.max(s, G.stop); }); return s; }; o.sk = stop('knife'); o.sf = stop('fists');
      SAVE.acc.stop = false; o.off = stop('knife'); SAVE.acc.stop = true;
      const p = LAB(d25), a = MOB('spitter', 45); a.hp = MELEE.knife.dmg * 1.6; a.stun = 1; HIT(); o.fin = a.hp <= 0; o.finCd = p.meleeT; const b = LAB(d25), c = MOB('spitter', 45); c.hp = MELEE.knife.dmg * 1.6; c.stun = 0; HIT(); o.noFin = c.hp > 0; return o; }, d25);
    check(H.f.stun > 0.3 && !(H.k.stun > 0) && H.f.v > H.k.v * 1.5 && H.k.side > H.f.side + 0.15, 'knife cuts sideways, fists drive straight back and daze', H);
    check(H.b.px < -8 && H.b.px > -30 && Math.abs(H.k.px) < 3, 'hitting a heavy pushes the soldier back a step', H.b);
    check(H.sk > 0 && H.sf > H.sk && !H.earlyknife && H.off === 0, 'short freeze when the blade lands, longer for fists, none when switched off', H);
    check(H.fin && H.noFin && H.finCd > 0.8, 'a reeling light enemy dies in one blow, for the time of two', H);
    const D = await page.evaluate(d25 => { const o = {};
      let p = LAB(d25), a = MOB('spitter', 42, 0, false, false); a.sus = 0; a.wanderT = 30; const n0 = G.takedowns, corpse = () => DECALS.some(d => d.on && d.kind === 3 && d.type === 'spitter'); for (const d of DECALS) d.on = false;
      HIT(); o.dead = a.hp <= 0 && G.takedowns === n0 + 1 && p.meleeT > 0.3; o.held = melVictim() === a && !corpse(); TICK(8); p.vx = 0; o.still = melVictim() === a; TICK(20); o.laid = !melVictim() && corpse();
      p = LAB(d25); a = MOB('spitter', 42, 0, false, false); a.sus = 0; for (const d of DECALS) d.on = false; HIT(); TICK(4); const hp = p.hp; hurtPlayer(10, false, p.x + 30, p.y); o.hurt = p.hp < hp; TICK(2); o.free = !melVictim() && p.meleeT === 0 && corpse(); // no safety in the animation
      p = LAB(d25); p.hp = 100; const s = MOB('skitter', 30); s.stun = 0; HIT(); const h1 = p.hp; hurtPlayer(5, false, p.x + 30, p.y); o.vuln = p.hp < h1; return o; }, d25);
    check(D.dead && D.held && D.still && D.laid, 'takedown: dead at once, held, then laid down as a corpse', D);
    check(D.hurt && D.free && D.vuln, 'no invulnerability: damage breaks a takedown off and frees the hands', D);
  }
  // the crowd shove costs stamina and leaves heavies alone; the tutorial target counts
  const C = await page.evaluate(() => { const o = {}; let p = LAB(false); const A = []; for (let i = 0; i < 6; i++) A.push(MOB('skitter', Math.cos(i - 2.5) * 38, Math.sin(i - 2.5) * 38, false)); const b = MOB('brute', 0, 60, false); for (const a of A) { a.hp = 999; a.atkT = 9; } b.atkT = 9; const s = p.stam; HIT(); o.stam = s - p.stam; o.out = A.filter(a => Math.hypot(a.vx, a.vy) > 100).length; o.b = Math.hypot(b.vx || 0, b.vy || 0);
    p = LAB(false); const a = MOB('skitter', 42); a.tut = true; G.tut = { melee: 0 }; HIT(); o.tut = G.tut.melee; G.tut = null; return o; });
  check(C.stam > 0.03 && C.out >= 4 && C.b < 100 && C.tut === 1, 'swarmed: a swing shoves the light ones for stamina; tutorial counts the hit', C);
  // drawing mid-swing and mid-takedown on the 2D canvas, without touching the state
  const W = await page.evaluate(() => { const o = []; for (const id of ['knife', 'fists']) for (const td of [false, true]) { const p = LAB(false, id), a = MOB('spitter', 42, 0, td ? false : true, !td); a.sus = 0; a.hp = 40; G.cam.x = p.x; G.cam.y = p.y; HIT(); TICK(4); const n = MEL.k, t = MEL.t; draw(1 / 60); draw(1 / 60); o.push(n > 5 && MEL.t === t && MEL.k === n && !p.dead); } return o; });
  check(W.every(Boolean), 'swing, trail and held body draw without errors or side effects', W);
} finally { await g.close(); }
console.log(bad ? bad + ' failed' : 'All melee feel checks passed'); process.exit(bad ? 1 : 0);
