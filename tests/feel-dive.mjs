// Dive, slide, prone, roll-out, perfect dodge and jump pack feel (js/04n-dive.js). Run: node tests/feel-dive.mjs [-v]
import { game } from './harness.mjs';
let bad = 0; const V = process.argv.includes('-v');
const check = (ok, name, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + name + ((ok && !V) || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) bad++; };
const g = await game({ freeze: true }), { page } = g;
const lab = () => {
  window.LAB = d25 => {
    window.__25d = d25; window.__faction = 'bugs'; startMission(2); G.state = 'play'; G.intro = null; const w = G.world;
    G.aliens.length = 0; G.patrols.length = 0; for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; }
    w.rocks.length = 0; for (const c of w.grid) c.length = 0; w.outposts = []; w.pois = []; w.props = []; w.hazard = null; G.hz = null; w.roost = null; w.optional = null; w.terr = []; TERR.here = null; WX.px = WX.py = 0;
    if (w.h25) { w.h25.H.fill(0); w.h25.craters.length = 0; for (let y = 0; y < w.h25.ny; y++) for (let x = 0; x < w.h25.nx; x++) if (x * 8 <= 900) w.h25.H[x + y * w.h25.nx] = 80; h25Mask(w.h25, 0, 0, w.h25.nx - 1, w.h25.ny - 1); }
    clearKeys(); mouse.down = false; G.menu.open = false; G.menu.ready = null; for (const b of BULLETS) b.on = false; G.lobs.length = 0; G.stop = 0; FEEL.stopT = -9; FEEL.stopSum = 0;
    const p = G.player; Object.assign(p, { dropT: 0, climbT: 0, x: 1200, y: 900, vx: 0, vy: 0, inv: 0, hp: 100, h25x: null, stam: 1, diveT: 0, proneT: 0, ragT: 0, jumpT: 0, rollT: 0, diveBuf: 0, useBuf: 0, reloadT: 0, z: 0 }); AIM(1500, 900); G.wave = 1e9; return p;
  };
  window.AIM = (x, y) => { window.__aim = [x, y]; };
  const s2w = screenToWorld; screenToWorld = () => ({ x: __aim[0], y: __aim[1] }); // the cursor, given in the world
  window.TICK = (n, f) => { for (let i = 0; i < n; i++) { G.t += 1 / 60; G.time += 1 / 60; buildAlienGrid(); updatePlayer(1 / 60); updateAliens(1 / 60); buildAlienGrid(); updateBullets(1 / 60); updateEffects(1 / 60); if (f && f(i)) break; } };
  window.DIVE_ = () => { keys.KeyC = true; startDive(); keys.KeyC = false; };
};
try {
  await page.evaluate(lab);
  for (const d25 of [false, true]) {
    console.log(d25 ? '2.5D heights' : 'Top-down');
    const M = await page.evaluate(d25 => { const p = LAB(d25), o = {};
      const run = (vx, k) => { const q = LAB(d25); q.vx = vx; if (k) keys[k] = true; DIVE_(); if (k) keys[k] = false; const X = []; TICK(60, () => { X.push(q.x - 1200); return !(q.diveT > 0 || q.proneT > 0); }); return { len: q.x - 1200, T: X.length / 60, first: X[5], half: X[16], stam: q.stam }; };
      o.stand = run(0); o.walk = run(165, 'KeyD'); o.sprint = run(256, 'KeyD'); o.h = !!G.world.h25; return o; }, d25);
    check(M.h === d25 && Math.abs(M.walk.len - 118.8) < 1.5 && M.stand.len < M.walk.len && M.sprint.len > M.walk.len && M.sprint.len < 132, 'same length as before walking, a little less standing, a little more sprinting', M);
    check(Math.abs(M.walk.T - 0.8) < 0.04 && M.walk.first > 28 && M.walk.half > 80 && M.walk.stam < 0.8, 'fast burst first, on his feet after 0.8 s, costs stamina', M.walk);
    const F = await page.evaluate(d25 => { const p = LAB(d25), o = {}, w = curWeapon(); w.ammo = 20; mouse.down = true; keys.KeyA = true; DIVE_(); keys.KeyA = false; // away from the aim
      let t = 0, air = 0, first = 0, off = 0; TICK(50, i => { t = i; const n = 20 - w.ammo; if (p.diveE < 0.28) air = n; if (n && !first) first = p.diveE; if (first && n) off = Math.max(off, Math.abs(angDiff(p.diveA, p.ang))); return !(p.proneT > 0 || p.diveT > 0); }); o.air = air; o.first = first; o.shots = 20 - w.ammo; o.off = off; mouse.down = false;
      const q = LAB(d25), w2 = curWeapon(); w2.ammo = 3; w2.mags = 2; startReload(); const r0 = q.reloadT; DIVE_(); TICK(30); o.rel = r0 - q.reloadT; return o; }, d25);
    check(F.air === 0 && F.first < 0.4 && F.shots >= 3 && F.off <= 0.96, 'held fire goes on once he is down, the gun and body lined up with the aim', F);
    check(Math.abs(F.rel - 0.5) < 0.02, 'reloads run on at normal speed', F.rel);
    const H = await page.evaluate(d25 => { const o = {}; let p = LAB(d25); keys.KeyC = true; startDive(); TICK(120); o.held = p.proneT > 0; const x = p.x; TICK(20); o.still = Math.abs(p.x - x) < 0.01; o.reg = p.stam; keys.KeyD = true; let n = 0; TICK(60, i => { n = i; return p.proneT <= 0; }); o.up = n / 60; keys.KeyD = false; keys.KeyC = false;
      p = LAB(d25); keys.KeyC = true; startDive(); TICK(90); keys.KeyC = false; TICK(60, i => { n = i; return p.proneT <= 0; }); o.rel = n / 60;
      p = LAB(d25); keys.KeyD = true; DIVE_(); TICK(24); keys.KeyD = false; TICK(1); keys.KeyS = true; TICK(1); o.roll = p.rollT > 0; const y = p.y, s = p.stam; TICK(60, i => { n = i; return p.proneT <= 0; }); o.ry = p.y - y; o.rT = p.diveE; o.vy = p.vy; keys.KeyS = false;
      p = LAB(d25); keys.KeyD = true; DIVE_(); TICK(47, () => { o.noroll = (o.noroll || 0) + (p.rollT > 0); }); keys.KeyD = false; return o; }, d25);
    check(H.held && H.still && H.reg > 0.8 && H.up < 0.25 && H.rel < 0.25, 'dive key held: stays down; a move key or letting go gets him up fast', H);
    check(H.roll && H.ry > 40 && H.ry < 75 && H.rT < 0.8 && H.vy > 150 && !H.noroll, 'a direction pressed while sliding rolls out running; one held since the dive does not', H);
    const B = await page.evaluate(d25 => { const o = {}; let p = LAB(d25), n = 0; DIVE_(); TICK(25); DIVE_(); TICK(30, i => { n = p.diveE; return p.stam < 0.55; }); o.chain = p.diveT > 0; o.st = p.stam;
      p = LAB(d25); p.ragT = d25 ? 0.6 : 0.2; p.rvx = 200; p.spin = 5; if (!d25) { DIVE_(); TICK(16); } else { TICK(5); TICK(200, () => { if (!(p.ragT > 0)) return true; if (RAG.gr) DIVE_(); }); TICK(3); } o.rag = p.diveT > 0;
      p = LAB(d25); p.jumpT = p.jumpMax = 0.55; p.jvx = 300; p.jvy = 0; p.jz = null; TICK(20); DIVE_(); TICK(20); o.jump = p.diveT > 0;
      p = LAB(d25); p.stam = 0.1; DIVE_(); TICK(30); o.tired = p.diveT > 0; return o; }, d25);
    check(B.chain && B.rag && B.jump && !B.tired, 'an early press is kept through a dive, a ragdoll and a jump; no stamina, no dive', B);
    const D = await page.evaluate(d25 => { const o = {}; const go = (f, stay) => { const p = LAB(d25); f(p); keys.KeyS = true; if (!stay) DIVE_(); else { diveThreat(p); } keys.KeyS = false; const armed = p.dodgeT > 0, s0 = p.stam; let st = 0, d0 = p.dodges || 0; TICK(40, () => { st = Math.max(st, G.stop || 0); G.stop = 0; }); return { armed, got: (p.dodges || 0) - d0, st, hp: p.hp }; };
      const bolt = d => p => fireBullet(p.x - d, p.y, 0, 500, 10, 1, 1.6, null, '#c8ff3a');
      o.bolt = go(bolt(130)); o.early = go(bolt(420)); o.wide = go(p => fireBullet(p.x - 130, p.y - 60, 0, 500, 10, 1, 1.6, null, '#c8ff3a')); o.none = go(() => {});
      o.bite = go(p => { const a = spawnAlien('skitter', p.x - 24, p.y, true, true); a.emerge = 0; a.aggro = true; a.bite = 0.12; a.atkT = 2; });
      o.charge = go(p => { const a = spawnAlien('charger', p.x - 130, p.y, true, true); a.emerge = 0; a.aggro = true; a.state = 2; a.stT = 1; a.chx = 1; a.chy = 0; a.ang = 0; a.hitDone = false; });
      o.lob = go(p => { G.lobs.push({ sx: p.x - 300, sy: p.y, tx: p.x, ty: p.y, t: 0.85, flight: 1.1 }); });
      o.hit = go(bolt(130), true); return o; }, d25);
    check(D.bolt.got === 1 && D.bite.got === 1 && D.charge.got === 1 && D.bolt.st > 0.05, 'perfect dodge: bolt, bite, charge, with a slow beat', D);
    check(!D.early.armed && !D.wide.armed && !D.none.armed && D.hit.armed && !D.hit.got && D.hit.hp < 100, 'not for shots far off or wide, nor when he is hit', D);
    check(D.lob.armed && (D.lob.got === 1) === (D.lob.hp === 100), 'a glob counts only if he got clear', D.lob);
    const P = await page.evaluate(d25 => { const p = LAB(d25); keys.KeyD = true; DIVE_(); TICK(30); explode(p.x + 20, p.y, 110, 200, true); keys.KeyD = false; const rag = p.ragT > 0; TICK(150); const q = p.poses.dive; const J = LAB(d25); TICK(1); J.pack = makePack("jump"); usePack(); let sq = 1; TICK(3, () => { sq = Math.min(sq, J.poses.dive.sx); }); const x0 = J.x; TICK(80); const r = J.poses.dive;
      return { rag, q: { ...q }, sq, r: { ...r }, land: J.jumpT <= 0 && J.x > 1200 + 100 }; }, d25);
    const rest = q => Math.abs(q.sx - 1) < 0.02 && Math.abs(q.sy - 1) < 0.02 && Math.abs(q.z) < 0.1 && Math.abs(q.gr) < 0.01;
    check(P.rag && rest(P.q) && P.sq < 0.95 && P.land && rest(P.r), 'poses come back to rest after a blast in mid-dive and after a jump', P);
    if (d25) {
      const L = await page.evaluate(() => { const p = LAB(true); p.x = 880; p.h25x = null; TICK(2); keys.KeyD = true; DIVE_(); keys.KeyD = false; let top = 0, shot = 0; mouse.down = true; const w = curWeapon(), a0 = w.ammo; let fall = 0; TICK(120, () => { top = Math.max(top, p.z); if (p.z > 2 && w.ammo < a0) shot = 1; if (p.z > 0) fall++; return !(p.diveT > 0 || p.proneT > 0); }); mouse.down = false; return { x: p.x, z: p.z, g: h25At(p.x, p.y), top, shot, T: p.diveE, stuck: h25Solid(p.x, p.y, 10) }; });
      check(L.x > 950 && L.z === 0 && L.g < 5 && L.top > 30 && !L.shot && L.T < 1.2 && !L.stuck, 'dives off an 80 high ledge, lands below, no shots in the air', L);
    }
  }
  const E = await page.evaluate(() => { const p = LAB(false); let n = 0; const f = interact; interact = () => { n++; }; DIVE_(); TICK(35); input.onDown('KeyE'); const at0 = n; TICK(25); interact = f; return { at0, n }; });
  check(E.at0 === 0 && E.n === 1, 'E pressed while getting up is used once he stands', E);
} finally { await g.close(); }
console.log(bad ? bad + ' failed' : 'feel-dive: all ok'); process.exit(bad ? 1 : 0);
