// Swarm group behaviour (js/04n-swarm.js): node tests/enemies/swarm-ai.mjs   (one page per view, steps the game itself, about 30 s)
import assert from 'node:assert/strict';
import { game } from '../harness.mjs';
const g = await game({ freeze: true, init: `window.__faction = 'bugs'; localStorage.setItem('hive_drop_v1', JSON.stringify({ level: 5, best: 5, wins: 4, difficulty: 2, diffSet: true, tutDone: true }));` });
const setup = () => {
  const dt = 1 / 30;
  // a clean arena in the most open spot of the map: `units` = [[type, bearing, distance], ...], the soldier can't die and looks east
  window.arena = (units, opt = {}) => {
    startMission(5); G.state = 'play'; G.intro = null; G.aliens.length = 0; G.patrols = []; G.nades.length = 0; const P = G.player, w = G.world; P.dropT = P.climbT = 0; G.diffIdx = opt.diff == null ? 2 : opt.diff;
    if (!arena.at) { let bs = 1e9; for (let i = 0; i < 700; i++) { const x = 600 + Math.random() * (w.W - 1200), y = 600 + Math.random() * (w.H - 1200); let c = w.nests.some(n => d2(n.x, n.y, x, y) < 600 * 600) || (w.outposts || []).some(q => d2(q.x, q.y, x, y) < 700 * 700) ? 900 : 0; /* nor by a fort: nobody leaps through its walls */ for (let k = 0; k < 16; k++) for (const r of [90, 180, 280, 380]) { const qx = x + Math.cos(k / 16 * TAU) * r, qy = y + Math.sin(k / 16 * TAU) * r; if (!freeSpot(qx, qy, 24) || !lineOfSight(x, y, qx, qy)) c++; } if (c < bs) { bs = c; arena.at = [x, y]; } } }
    P.x = arena.at[0]; P.y = arena.at[1]; P.ang = 0; buildAlienGrid();
    return units.map(([t, b, d]) => { const a = spawnAlien(t, P.x + Math.cos(b) * d, P.y + Math.sin(b) * d, true, true); a.emerge = 0; a.stalk = a.shield = false; a.front = undefined; a.los = true; return a; });
  };
  window.run = (sec, each) => {
    const P = G.player;
    for (let f = 0; f < sec / dt; f++) {
      G.t += dt; P.hp = opt.hp || 100; P.dead = false; P.bleed = P.ragT = 0; for (const k in keys) keys[k] = false; mouse.down = false; mouse.sx = w2sx(P.x + 200); mouse.sy = w2sy(P.y, groundZ(P.x, P.y));
      if (opt.drive) opt.drive(P, f * dt);
      buildAlienGrid(); updatePlayer(dt); updateAliens(dt); buildAlienGrid(); updateBullets(dt); updateEffects(dt); specialsTick(dt); tactTick(dt); G.shake = G.stop = 0; G.cam.x = P.x; G.cam.y = P.y;
      if (each && each(f * dt) === false) return f * dt;
    }
    return sec;
  };
  window.opt = {}; window.bear = a => Math.atan2(a.y - G.player.y, a.x - G.player.x); window.far = a => Math.hypot(a.x - G.player.x, a.y - G.player.y);
  window.spread = L => { const A = L.map(bear).sort((x, y) => x - y); let gap = A[0] + TAU - A[A.length - 1]; for (let i = 1; i < A.length; i++) gap = Math.max(gap, A[i] - A[i - 1]); return TAU - gap; };
};
for (const view of ['', '?view=25d&h25']) {
  const p = view ? await g.open(view) : g.page; await p.evaluate(setup);
  const T = async (name, fn, check) => { const r = await p.evaluate(fn); console.log((view ? '2.5D ' : 'flat ') + name, JSON.stringify(r)); check(r); };
  await T('crescent', () => {
    const L = arena(Array.from({ length: 11 }, (_, i) => ['skitter', (i - 5) * 0.05, 430 + i % 3 * 20])); const s0 = spread(L); let warn = 0, early = 0, at = 0;
    const t = run(9, () => { if (SWM.warn > 0 && !warn) { warn = SWM.warn; at = spread(L); } if (!warn) early = Math.max(early, L.filter(a => a.bite > 0).length); return SWM.surge <= 0; }); run(1.5);
    return { s0, at, warn, early, t, biting: TACT.cap.melee, pressing: L.filter(a => a.tc.tok).length };
  }, r => { assert(r.at > 2.2 && r.at > r.s0 + 1.5, 'the crescent opens before the surge'); assert(r.warn >= 0.3, 'a surge is announced'); assert(r.pressing <= r.biting, 'tokens'); });
  await T('reload surge', () => { const L = arena(Array.from({ length: 8 }, (_, i) => ['skitter', (i - 4) * 0.12, 215])); SWM.surgeCd = 0; run(0.5); const w0 = SWM.warn + SWM.surge; SWM.surgeCd = 0; G.player.weapons[0].ammo = 3; startReload(); run(0.25); return { w0, w: SWM.warn }; }, r => assert(r.w > 0, 'a reload is an opening'));
  await T('hunters', () => {
    const L = arena([['hunter', 0.1, 420], ['hunter', -0.1, 440], ['hunter', 0, 460]]), leaps = [], crouch = new Map(); let maxD = 0, prev = new Map();
    run(14, t => { for (const a of L) { const q = prev.get(a); if (a.state === 1 && q !== 1) { crouch.set(a, t); maxD = Math.max(maxD, far(a)); } if (a.state === 2 && q !== 2) leaps.push([t, bear(a), t - crouch.get(a)]); prev.set(a, a.state); } return leaps.length < 3; });
    return { leaps, maxD };
  }, r => {
    assert.equal(r.leaps.length, 3, 'all three leap'); assert(r.leaps[1][0] - r.leaps[0][0] < 1 && r.leaps[2][0] - r.leaps[0][0] < 4, 'together'); assert(r.leaps.every(l => l[2] >= 0.33), 'after the crouch'); assert(r.maxD < 260, 'from close by, on screen');
    const d = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); assert(Math.max(d(r.leaps[0][1], r.leaps[1][1]), d(r.leaps[1][1], r.leaps[2][1]), d(r.leaps[0][1], r.leaps[2][1])) > 0.9, 'from two sides');
  });
  await T('missed leap', () => { const [a] = arena([['hunter', 3, 300]]); let miss = 0, d = 0, back = 0; opt.drive = P => { if (a.state === 2) { P.jumpT = P.jumpMax = 0.4; P.jvx = P.jvy = 0; } }; run(12, () => { if (a.swM === 'off') { if (!miss) d = far(a); miss += 1 / 30; back = Math.max(back, far(a)); } else if (miss) return false; }); opt = {}; return { miss, d, back }; }, r => assert(r.miss > 1 && r.back > r.d + 60, 'backs off after a miss'));
  await T('grenade', () => { const L = arena(Array.from({ length: 12 }, (_, i) => ['skitter', i * 0.01, 300 + i * 6])); SWM.D.dodge[2] = 1; const P = G.player, x = P.x + 330, y = P.y; run(0.2); G.nades.push({ x, y, sx: x, sy: y, tx: x, ty: y, t: 1, flight: 0.3, fuse: 1.2, k: 'frag' }); const m = () => L.reduce((s, a) => s + Math.hypot(a.x - x, a.y - y), 0) / L.length, d0 = m(); run(1); SWM.D.dodge[2] = 0.6; const d1 = m(); G.nades.length = 0; return { d0, d1 }; }, r => assert(r.d1 > r.d0 + 50, 'they scatter'));
  await T('charge lane', () => { const [c, s] = arena([['charger', 0, 330], ['skitter', 0.02, 230]]); run(0.15); c.state = 1; c.stT = 0.7; c.ang = Math.PI; c.chx = -1; c.chy = 0; s.swGo = false; run(0.65); return { off: Math.abs(s.y - c.y), need: c.r + s.r }; }, r => assert(r.off > r.need, 'the lane is clear'));
  await T('two heavies', () => { const L = arena([['brute', 0.05, 330], ['charger', -0.05, 380]]); let best = 0, both = 0; run(12, () => { best = Math.max(best, Math.abs(angDiff(bear(L[0]), bear(L[1])))); if (L[0].state === 1 && L[1].state === 1) both++; }); return { best, both }; }, r => assert(r.best > 1, 'the second one walks round'));
  await T('rushed spitter', () => { const [a] = arena([['spitter', 0, 230]]); const M = new Set(); let runs = 0, was = ''; opt.drive = P => { if (far(a) > 60) keys.KeyD = true; }; run(5, () => { if (a.swM === 'back' && was !== 'back') runs++; was = a.swM; }); opt = {}; return { runs }; }, r => assert.equal(r.runs, 1, 'falls back once, not for ever'));
  await T('bombardment', () => { const [a] = arena([['spewer', 0, 430], ['skitter', 0.3, 200]]); const los = window.lineOfSight; run(0.5); SWM.campT = 30; a.los = false; a.losT = 99; a.lastX = G.player.x; a.lastY = G.player.y; a.atkT = 0; G.lobs.length = 0; run(0.4); const l = G.lobs[0]; return { n: G.lobs.length, d: l ? Math.hypot(l.tx - G.player.x, l.ty - G.player.y) : -1 }; }, r => assert(r.n >= 1 && r.d < 160, 'shells the place he sits in'));
  await T('beaten pack', () => {
    const L = arena(Array.from({ length: 8 }, (_, i) => ['skitter', i * 0.04, 380])), P = G.player; run(0.6); const F = [0, 1, 2].map(i => { const b = spawnAlien('skitter', P.x + 640, P.y + i * 30 - 30, false, true); b.emerge = 0; b.stalk = false; return b; });
    G.phase = 'obj'; G.world.camp = null; for (const a of L.slice(2)) a.hp = 0; for (const n of G.world.nests) n.dead = true; run(0.3); const home = L.slice(0, 2).filter(a => a.swM === 'home').length; run(6, () => !F.every(b => b.aggro)); return { home, came: F.filter(b => b.aggro).length };
  }, r => { assert(r.home > 0, 'the rest runs for friends'); assert(r.came > 0, 'and comes back with them'); });
  await T('drawing and tutorial', () => { const L = arena([['hunter', 1, 200], ['skitter', 2, 200], ['skitter', 2.3, 200], ['skitter', 2.6, 200], ['skitter', 3, 200]]); run(0.3); SWM.warn = 0.3; SWM.wave = { t: 0, go: 0 }; L[0].swM = 'rush'; draw(1 / 60); G.tut = { i: 0 }; const on = swarmOn(); G.tut = null; startMission(5); const n = SWM.sk.length; return { on, n }; }, r => { assert.equal(r.on, false); assert.equal(r.n, 0); });
}
await g.close(); console.log('swarm-ai ok');
