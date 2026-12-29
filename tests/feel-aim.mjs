// Combat feel: steady aim, line of fire, crosshair, hit marks, damage arrows, pad slow-down (js/04n-aim.js). Run: node tests/feel-aim.mjs [-v]
import { game } from './harness.mjs';
let bad = 0; const V = process.argv.includes('-v');
const check = (ok, name, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + name + ((ok && !V) || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) bad++; };
const g = await game({ freeze: true });
const lab = () => {
  window.LAB = (gun = 'rifle') => {
    window.__faction = 'bugs'; startMission(2); G.state = 'play'; G.intro = null; const w = G.world, p = G.player;
    G.aliens.length = 0; G.patrols.length = 0; w.rocks.length = 0; for (const c of w.grid) c.length = 0; for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; }
    w.outposts = []; w.pois = []; w.props = []; G.hz = null; w.hazard = null; w.roost = null; w.weather = null; WX.px = WX.py = 0; if (w.h25) { w.h25.H.fill(0); h25Mask(w.h25, 0, 0, w.h25.nx - 1, w.h25.ny - 1); }
    clearKeys(); p.dropT = 0; p.inv = 0; p.hp = 100; p.x = 1500; p.y = 1500; p.inj = null; p.cur = 0; p.weapons[0] = makeWeapon(gun); G.wave = 1e9; G.cam.x = p.x; G.cam.y = p.y; G.cam.z = 0; G.bloom = 0; return p;
  };
  window.TICK = n => { for (let i = 0; i < n; i++) { simulationStep(); camFollow(1 / 60); } };
  window.AIMAT = (x, y) => { mouse.sx = w2sx(x); mouse.sy = w2sy(y, groundZ(x, y) + V25.AIM_Z); };
  window.MOB = (type, dx, dy) => { const p = G.player, a = spawnAlien(type, p.x + dx, p.y + dy, true, true); a.emerge = 0; a.stun = 99; a.ang = Math.atan2(-dy, -dx); return a; };
  window.STONE = (dx, dy, r) => { const p = G.player, k = { x: p.x + dx, y: p.y + dy, r, out: [], top: [] }; for (const c of G.world.grid) c.push(k); };
};
try {
  for (const [name, page] of [['top-down', g.page], ['2.5D', await g.open('?view=25d')]]) {
    console.log(name); await page.evaluate(lab);
    const F = await page.evaluate(() => {
      const p = LAB('smg'), o = {}; const walk = () => { p.x = 1500; p.y = 1500; p.vx = p.vy = 0; keys.KeyD = true; TICK(40); const v = p.vx; keys.KeyD = false; TICK(30); return v; };
      mouse.sx = VW / 2 + 400; mouse.sy = VH / 2; TICK(90); o.lead0 = G.cam.x - p.x; o.ang0 = p.ang; o.v0 = walk(); o.cone0 = aimCone(curWeapon().def); TICK(60);
      mouse.focus = true; o.k = []; let dev = 0; for (let i = 0; i < 60; i++) { TICK(1); if (i < 14) o.k.push(+AIM.k.toFixed(2)); dev = Math.max(dev, Math.abs(angDiff(o.ang0, p.ang))); } TICK(60);
      o.dev = dev; o.lead1 = G.cam.x - p.x; o.cone1 = aimCone(curWeapon().def); o.v1 = walk(); G.bloom = 14; TICK(20); o.bloom = G.bloom;
      keys.ShiftLeft = keys.KeyD = true; TICK(20); o.sprintK = AIM.k; o.sprint = p.sprint; keys.ShiftLeft = keys.KeyD = false; TICK(20); o.back = AIM.k; mouse.focus = false; TICK(12); o.off = AIM.k; return o;
    });
    check(F.lead1 > F.lead0 * 1.8 && F.dev < 0.06, 'steady aim looks further ahead without turning the aim', F);
    check(F.v1 < F.v0 * 0.7 && F.v1 > F.v0 * 0.5 && Math.abs(F.cone1 / F.cone0 - 0.6) < 0.01, 'slower walk, narrower cone', F);
    check(F.k.every((v, i) => !i || v >= F.k[i - 1]) && F.k[2] < 0.3 && F.k[12] === 1 && F.off === 0 && F.sprintK === 0 && F.sprint && F.back === 1, 'eases in and out, a sprint lowers the gun and it comes back', F);
    const S = await page.evaluate(() => { // the cone drawn is the cone fired
      const p = LAB('smg'); AIMAT(p.x + 300, p.y); TICK(2); const real = fireBullet; let m = 0, n = 0; window.fireBullet = (x, y, a, ...r) => { if (r[2] === 0) { n++; m = Math.max(m, Math.abs(angDiff(p.ang, a)) / (aimCone(curWeapon().def) / 2)); } return real(x, y, a, ...r); };
      mouse.down = true; for (let i = 0; i < 160; i++) { p.weapons[0].ammo = 30; TICK(1); AIMAT(p.x + 300, p.y); } window.fireBullet = real; return { m, n }; }); // m: share of the cone at the moment of each shot
    check(S.m <= 1 + 1e-9 && S.m > 0.8 && S.n > 20, 'shots fill the drawn cone and never leave it', S);
    const L = await page.evaluate(() => {
      const p = LAB('rocket'), o = {}, see = () => { TICK(1); return { block: AIM.block, out: AIM.out, danger: AIM.danger, len: Math.round(AIM.len), foe: AIM.foe && AIM.foe.type, hard: AIM.hard }; };
      AIMAT(p.x + 300, p.y); o.free = see(); AIMAT(p.x + 1100, p.y); o.far = see();
      STONE(200, 0, 40); AIMAT(p.x + 400, p.y); o.rock = see(); const t = aimLaser(); o.laser = Math.round(t.x - p.x);
      p.x -= 60; p.x += 160; G.cam.x = p.x; AIMAT(p.x + 300, p.y); o.near = see();
      { const q = LAB('rifle'); G.world.tower = { x: q.x + 200, y: q.y, r: 40, hp: 900, dead: false }; AIMAT(q.x + 200, q.y); o.at = see(); AIMAT(q.x + 400, q.y); o.past = see(); G.world.tower = null; }
      LAB('rifle'); MOB('charger', 200, 0); AIMAT(p.x + 200, p.y); const q = G.player; AIMAT(q.x + 200, q.y); o.plate = see(); LAB('rifle'); MOB('skitter', 200, 0); AIMAT(G.player.x + 200, G.player.y); o.soft = see(); return o; });
    check(!L.free.block && !L.free.out && !L.free.danger && L.far.out, 'free line, and out of range', L);
    check(L.rock.block && Math.abs(L.rock.len - 164) < 12 && Math.abs(L.laser - L.rock.len) < 3, 'a rock blocks the line and ends the laser', L);
    check(!L.at.block && L.at.len === 160 && L.past.block, 'a building stops the laser, and blocks only what is behind it', { at: L.at, past: L.past });
    check(L.near.danger, 'a rocket that would burst at your feet warns', L);
    check(L.plate.foe === 'charger' && L.plate.hard && L.soft.foe === 'skitter' && !L.soft.hard, 'an enemy on the line, and armour the gun cannot pierce', L);
    const H = await page.evaluate(() => { const o = {}, n = k => AIM_MARK[k].t > 0 ? AIM_MARK[k].n : 0, all = () => ({ hit: n('hit'), kill: n('kill'), bounce: n('bounce'), half: n('half'), crit: n('crit') });
      const shoot = (gun, type, d, hp) => { const p = LAB(gun), a = MOB(type, d, 0); if (hp) a.hp = hp; AIMAT(p.x + d, p.y); TICK(1); mouse.down = true; TICK(1); mouse.down = false; let k = null; for (let i = 0; i < 40 && !k; i++) { TICK(1); const q = all(); if (Object.values(q).some(Boolean)) k = q; } return k; };
      o.hit = shoot('dmr', 'skitter', 200, 500); o.kill = shoot('dmr', 'skitter', 200, 5); o.bounce = shoot('rifle', 'charger', 200); o.pellets = shoot('shotgun', 'skitter', 60, 900); o.rocket = shoot('rocket', 'skitter', 200);
      const b = shoot('rocket', 'brute', 200, 800); o.heavy = { b, tg: AIM.tg && AIM.tg.type, t: AIM.tgT > 0 }; TICK(80); o.gone = { ...all(), t: AIM.tgT > 0 }; return o; });
    check(H.hit.hit === 1 && !H.hit.kill && H.kill.kill === 1 && H.bounce.bounce === 1 && !H.bounce.hit, 'hit, kill and ricochet marks', H);
    check(H.pellets.hit + H.pellets.crit >= 4, 'pellets that land together make one strong mark', H);
    check(H.rocket.kill === 1 && H.heavy.tg === 'brute' && H.heavy.t && !H.gone.hit && !H.gone.t, 'blasts mark too, heavies show their health, all of it fades', H);
    const D = await page.evaluate(() => { const p = LAB(); TICK(1); const o = {}, live = () => HITDIR.filter(h => h.t > 0).map(h => ({ a: +h.ang.toFixed(2), amt: Math.round(h.amt) }));
      aimHurt(p.x + 100, p.y, 10); aimHurt(p.x + 100, p.y + 20, 10); o.same = live(); aimHurt(p.x - 100, p.y, 5); o.two = live(); p.y += 100; TICK(1); o.moved = live(); for (let i = 0; i < 9; i++) aimHurt(p.x + Math.cos(i) * 90, p.y + Math.sin(i) * 90, 4); o.n = live().length; draw(1 / 60); TICK(90); o.end = live().length; return o; });
    check(D.same.length === 1 && D.same[0].amt === 20 && D.two.length === 2 && D.moved[0].a < -0.5 && D.n <= 4 && D.end === 0, 'damage from one side adds up in one arrow that keeps pointing at its source', D);
    const P = await page.evaluate(() => { const p = LAB(), o = {}; o.dead = aimPad(0.1, 0.1); MOB('skitter', 250, 0); const c = a => { aimPad(Math.cos(a), Math.sin(a)); return Math.atan2(AIM_PAD.y, AIM_PAD.x); };
      let up = true, step = 0, last = c(-0.5); for (let a = -0.495; a <= 0.5; a += 0.005) { const v = c(a); if (v < last - 1e-9) up = false; step = Math.max(step, v - last); last = v; } o.up = up; o.step = step; o.slope = (c(0.01) - c(-0.01)) / 0.02; o.edge = Math.abs(c(0.4) - 0.4);
      MOB('skitter', 250, 40); let jump = 0; last = c(-0.5); for (let a = -0.499; a <= 0.6; a += 0.001) { const v = c(a); jump = Math.max(jump, Math.abs(v - last)); last = v; } o.jump = jump; SAVE.controls.assist = false; o.offs = c(0.03) - 0.03; SAVE.controls.assist = true; return o; });
    check(!P.dead && P.up && P.slope < 0.7 && P.slope > 0.3 && P.edge < 1e-9 && P.jump < 0.004 && Math.abs(P.offs) < 1e-9, 'the stick turns slower over an enemy, with no jumps between two', P);
    const W = await page.evaluate(() => { const o = {}; for (const id of ['rifle', 'smg', 'dmr', 'shotgun', 'mg', 'rocket', 'gl', 'flame', 'arc', 'rail', 'ccannon', 'tube', 'acannon', 'beam', 'kestrel']) { const p = LAB(id); AIMAT(p.x + 200, p.y + 40); TICK(2); aimHit(MOB('brute', 90, 0), 'crit'); drawCrosshair(); drawHitMarkers(1 / 60); o[id] = aimShape(curWeapon().def); } LAB(); return o; });
    check(W.rifle === 'cross' && W.shotgun === 'ring' && W.dmr === 'dot' && W.gl === 'blast', 'every gun draws its crosshair', W);
    const Z = await page.evaluate(() => { const p = LAB('mg'); AIMAT(p.x + 200, p.y); TICK(60); AIMAT(p.x, p.y + 200); TICK(1); const lag = poseSlot(p, 'aim').r, a = p.ang; let n = 0; while (Math.abs(poseSlot(p, 'aim').r) > 0.03 && n < 60) { TICK(1); n++; } return { lag, a, n }; });
    check(Math.abs(Z.a - Math.PI / 2) < 0.05 && Math.abs(Z.lag) > 0.2 && Z.n < 20, 'the aim turns at once, only the drawn heavy gun trails for a moment', Z);
  }
} finally { await g.close(); }
console.log(bad ? bad + ' failed' : 'feel-aim: all good'); process.exit(bad ? 1 : 0);
