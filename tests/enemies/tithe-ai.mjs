// How the Tithe fights as a group (js/04n-tithe.js). `node tests/enemies/tithe-ai.mjs [flat|25d] [part of a name]`
import assert from 'node:assert/strict';
import { game } from '../harness.mjs';
const only = process.argv[2], pick = process.argv[3], g = await game({ freeze: true });

const lib = () => {
  const LOS = window.lineOfSight, STEER = window.tactSteer, POL = TACT.P.tithe, T = window.T = {
    move: null, // f(P, dt): how the soldier walks; null = stands still
    scene(level, diff, o = {}) {
      window.__faction = 'tithe'; window.__specials = o.sp || 'none'; SAVE.difficulty = diff; startMission(level); G.state = 'play'; G.intro = null; G.tut = null; G.aliens.length = 0; G.patrols = []; G.outShells = []; G.world.nestFree = true; G.world.outposts = []; G.hz = null;
      window.lineOfSight = LOS; window.tactSteer = o.off ? () => false : STEER; TACT.P.tithe = o.off ? { plan() {} } : POL; T.move = null; T.aim = 0; T.steps = 0;
      const P = G.player; P.dropT = 0; P.dead = false; if (o.open) T.clear(P);
    },
    clear(P) { for (const row of G.world.grid) for (let i = row.length; i--;) if (d2(row[i].x, row[i].y, P.x, P.y) < 700 * 700) row.splice(i, 1); G.world.rocks = G.world.rocks.filter(r => d2(r.x, r.y, P.x, P.y) >= 700 * 700); G.world.props = []; },
    put(type, n, d, b = 0) {
      const P = G.player, L = [];
      for (let k = 0; k < 400 && L.length < n; k++) { const u = b + (k % 9 - 4) * 0.09, R = d + (k / 9 | 0) * 34, x = P.x + Math.cos(u) * R, y = P.y + Math.sin(u) * R; if (!tactOpen(x, y, 20)) continue; const a = spawnAlien(type, x, y, true, true); if (a) { a.emerge = 0; a.spotted = true; L.push(a); } }
      return L;
    },
    step(sec, f) {
      const P = G.player, d = 1 / 60;
      for (let i = 0; i < sec * 60; i++) {
        G.t += d; T.steps++; P.hp = 100; P.dead = false; P.inj = null; P.bleed = 0; P.ang = T.aim; P.vx = P.vy = 0; if (T.move) T.move(P, d); const x = P.x, y = P.y;
        buildAlienGrid(); updateAliens(d); buildAlienGrid(); updateBullets(d); updateEffects(d); updateMission(d); G.spawnT = 99; P.x = x; P.y = y;
        if (f && f(i) === true) return i / 60;
      }
      return sec;
    },
    d: a => Math.hypot(a.x - G.player.x, a.y - G.player.y), g: a => Math.atan2(a.y - G.player.y, a.x - G.player.x),
    inRock() { H25.climb = false; return G.aliens.filter(a => !a.state && !a.air && !a.d.fly && navBlocked(a.x, a.y, a.r * 0.6, false)).length; },
  };
};

async function view(q) {
  const page = await g.open(q); await page.evaluate(lib);
  const run = async (name, f, check, arg) => { if (pick && !name.includes(pick)) return; const t = Date.now(), r = await page.evaluate(f, arg); console.log((q || 'flat') + ' · ' + name + ' ' + JSON.stringify(r) + ' ' + ((Date.now() - t) / 1000).toFixed(1) + 's'); check(r); };

  // two teams: one runs while the other shoots; nobody runs into a rock; they don't shoot much less than without tactics
  await run('bounding', () => {
    const R = {};
    for (const off of [true, false]) {
      T.scene(4, 2, { off }); const L = T.put('bailiff', 8, 400), was = new Map(); let shots = 0, both = 0, some = 0, rock = 0, runners = new Set(), many = 0;
      T.step(24, i => { let mv = 0, st = 0; for (const a of L) { const s = was.get(a) || 0; if (a.state === 1 && s !== 1) shots++; was.set(a, a.state); if (a.state) st++; if (a.tc && a.tc.u && a.tc.u.mode === TM.move) { mv++; runners.add(a); if (a.state) many++; } } if (mv) some++; if (mv && st) both++; if (i % 20 === 0) rock = Math.max(rock, T.inRock()); });
      R[off ? 'off' : 'on'] = { shots, both: +(both / 1440).toFixed(2), some: +(some / 1440).toFixed(2), runners: runners.size, many, rock };
    }
    return R;
  }, r => { assert(r.on.runners >= 6, 'both teams get to run'); assert(r.on.both > 0.12, 'one team shoots while the other runs'); assert(r.on.many < 60, 'a runner does not shoot (one that jumped off a ledge may, once)'); assert.equal(r.on.rock, 0); assert(r.on.shots > r.off.shots * 0.75, 'enough shots'); });

  // Shears wait behind the line, go in together from two sides, then come back
  await run('shears', () => {
    T.scene(4, 2, { open: true }); const B = T.put('bailiff', 5, 380), S = T.put('shear', 5, 420); let first = 0, hold = 0, sides = 0, near = 0, back = 0, wave = 0;
    T.step(26, i => { const M = S[0].tc && S[0].tc.sq && S[0].tc.sq.mem; if (!M) return; if (M.wave && !first) { first = i / 60; hold = Math.min(...S.map(T.d)) | 0; } if (M.wave) wave = Math.max(wave, S.filter(a => a.tc.role !== 'hold').length);
      near = Math.max(near, S.filter(a => T.d(a) < 170).length); const b = M.lb, l = S.some(a => T.d(a) < 280 && angDiff(b, T.g(a)) > 0.9), r = S.some(a => T.d(a) < 280 && angDiff(b, T.g(a)) < -0.9); if (l && r) sides = 2; if (first && !M.wave && S.every(a => T.d(a) > 200)) back = back || i / 60; });
    return { first, hold, sides, near, back, wave };
  }, r => { assert(r.first > 0.8, 'they wait first'); assert(r.hold > 230, 'behind the line'); assert(r.wave >= 5, 'all go'); assert.equal(r.sides, 2, 'from both sides'); assert(r.near >= 3); assert(r.back > 0, 'and come back'); });

  // two Assessors stand apart, each sees the other's back
  await run('assessors', () => {
    T.scene(6, 2, { open: true }); const L = T.put('assessor', 2, 380), B = T.put('bailiff', 3, 420); T.step(14); return { apart: +Math.abs(angDiff(T.g(L[0]), T.g(L[1]))).toFixed(2), d: L.map(T.d).map(Math.round) };
  }, r => assert(r.apart > 0.75, 'they split'));

  // out of sight: bursts at his last place, the Levy shells it, not where he really is
  await run('hiding', () => {
    T.scene(6, 2, { open: true }); const B = T.put('bailiff', 6, 340), V = T.put('levy', 1, 400); T.step(3); const P = G.player, x0 = P.x, y0 = P.y; window.lineOfSight = (x, y, u, v) => u !== P.x || v !== P.y; P.x -= 90; P.y += 60; for (const a of G.aliens) { a.losT = 0; a.mlosT = 0; }
    let sup = 0, far = 0, shell = 0, sfar = 0; const was = new Map(); T.step(7, () => { for (const a of B) { if (a.sup && a.state === 1 && was.get(a) !== 1) { sup++; far = Math.max(far, Math.hypot(a.aimX - x0, a.aimY - y0)); } was.set(a, a.state); } const v = V[0]; if (v.state === 1 && was.get(v) !== 1 && !v.los) { shell++; sfar = Math.max(sfar, Math.hypot(v.tx - x0, v.ty - y0)); } was.set(v, v.state); });
    return { sup, far: far | 0, shell, sfar: sfar | 0 };
  }, r => { assert(r.sup >= 2, 'suppressing fire'); assert(r.far < 40, 'at the last place'); assert(r.shell >= 1, 'the Levy shells'); assert(r.sfar < 60); });

  // smoke: they spread out and hold fire
  await run('smoke', () => {
    T.scene(4, 2, { open: true }); const L = [...T.put('bailiff', 6, 360), ...T.put('shear', 3, 420)], P = G.player; T.step(1); for (const g of [-0.5, -0.17, 0.17, 0.5]) G.smokes.push({ x: P.x + Math.cos(g) * 130, y: P.y + Math.sin(g) * 130, r: 90, R: 95, life: 12, max: 12 }); T.step(1.2);
    const w = () => { let m = 1e9; for (const a of L) for (const b of L) if (a !== b) m = Math.min(m, Math.hypot(a.x - b.x, a.y - b.y)); return m | 0; }, w0 = w(); let shots = 0; const was = new Map(L.map(a => [a, a.state])); T.step(4, () => { for (const a of L) { if (a.state === 1 && was.get(a) !== 1) shots++; was.set(a, a.state); } });
    return { modes: L.filter(a => a.tc.u.mode === TM.smoke).length, w0, w1: w(), shots, close: Math.min(...L.filter(a => a.tc.u.mode === TM.smoke).map(T.d)) | 0, all: L.map(a => a.type[0] + (T.d(a) | 0) + ':' + a.tc.u.mode + a.tc.role[0]).join(' ') };
  }, r => { assert(r.modes >= 6, 'they wait'); assert(r.shots <= 1, 'and hold fire'); assert(r.close > 150); });

  // a rush: the Levy walks away from him; a Lien's eyes serve the squad
  await run('levy and lien', () => {
    T.scene(6, 2, { open: true }); const V = T.put('levy', 1, 300)[0], d0 = T.d(V); T.put('bailiff', 2, 420); V.atkT = 3; T.move = (P, dt) => { P.vx = 130; P.x += 130 * dt; }; let off = 0; T.step(1.5, () => { if (!V.state && V.vx > 40) off++; });
    T.scene(6, 2, { open: true }); T.put('bailiff', 4, 380); T.step(1.5); const P = G.player; window.lineOfSight = (x, y, u, v) => u !== P.x || v !== P.y; T.step(2.5); const s = TACT.squads[0], b0 = TACT.t - s.seen; const E = T.put('lien', 1, 220)[0]; E.los = true; let b1 = 9; window.lineOfSight = (x, y, u, v) => u !== P.x || v !== P.y || Math.hypot(x - E.x, y - E.y) < 60; T.step(1.5, () => { b1 = Math.min(b1, TACT.t - s.seen); });
    return { off, b0: +b0.toFixed(1), b1: +b1.toFixed(2) };
  }, r => { assert(r.off > 30, 'the Levy backs off'); assert(r.b0 > 1.5); assert(r.b1 < 0.3, 'the drone spots for them'); });

  // broken squads fall back to a fabricator; the hurt go behind the heavy
  await run('falling back', () => {
    T.scene(4, 2); const P = G.player, n = G.world.nests.find(n => !n.dead), F = window.tactOpen; let best = null;
    for (let k = 0; k < 40 && !best; k++) { const g = k / 40 * TAU, x = n.x + Math.cos(g) * 520, y = n.y + Math.sin(g) * 520; if (tactOpen(x, y, 14)) best = { x, y, g: g + Math.PI }; } P.x = best.x; P.y = best.y;
    const L = T.put('bailiff', 7, 250, best.g); T.step(1); L.slice(0, 5).forEach(a => damageAlien(a, 9999, 1, 0)); T.step(0.9); const w = L.slice(5), ret = w.filter(a => a.tc.role === 'retreat').length, fab = w.filter(a => Math.hypot(a.tc.bx - n.x, a.tc.by - n.y) < 130).length;
    T.scene(6, 2, { open: true }); const H = T.put('assessor', 1, 280)[0], S = T.put('bailiff', 4, 300, 0.7); T.step(1); S[0].hp = S[0].max * 0.2; T.step(2.5); return { ret, fab, hide: S[0].tc.u.mode, behind: Math.round(T.d(S[0]) - T.d(H)) };
  }, r => { assert.equal(r.ret, 2); assert(r.fab >= 1, 'to the fabricator'); assert.equal(r.hide, 3); assert(r.behind > 10, 'behind the Assessor'); });

  // behind a Surety's shield
  await run('shield wall', () => {
    T.scene(8, 2, { open: true, sp: 'surety' }); const Q = T.put('surety', 1, 340)[0], B = T.put('bailiff', 4, 420); T.step(2); let wall = 0, behind = 0; T.step(1.5, () => { wall = Math.max(wall, B.filter(a => a.tc.u.mode === TM.wall).length); behind = Math.max(behind, B.filter(a => T.d(a) > T.d(Q) + 20 && Math.abs(angDiff(T.g(a), T.g(Q))) < 0.45).length); }); return { wall, behind }; // the most at once: they also step out to shoot
  }, r => { assert(r.wall >= 2); assert(r.behind >= 3); });

  // a whole fight with everybody, drawn, with a soldier who walks in circles; nothing in the tutorial
  await run('fight', () => {
    T.scene(6, 3, { sp: 'surety,auditor' }); for (const [t, n] of [['bailiff', 9], ['shear', 6], ['assessor', 2], ['levy', 2], ['lien', 2], ['surety', 1]]) T.put(t, n, 430); let a = 0, rock = 0, over = 0, ms = 0; const x = G.player.x, y = G.player.y;
    T.move = (P, dt) => { a += dt; P.x = x + Math.sin(a * 0.9) * 60; P.y = y + Math.sin(a * 0.6) * 60; };
    window.__tactDebug = true; T.step(20, i => { if (i % 60 === 0) draw(1 / 60); if (i % 30 === 0) rock = Math.max(rock, T.inRock()); for (const k in TACT.n) if (TACT.n[k] > TACT.cap[k]) over++; }); window.__tactDebug = false;
    const n = G.aliens.length, los = TACT.losMax; G.tut = { i: 0 }; tactTick(0.016); const tut = TACT.on; G.tut = null; return { n, rock, over, los, tut };
  }, r => { assert.equal(r.rock, 0); assert.equal(r.over, 0); assert(r.los <= 7); assert.equal(r.tut, false); });
  await page.close();
}
try { if (only !== '25d') await view(''); if (only !== 'flat') await view('?view=25d'); console.log('tithe-ai: ok'); } finally { await g.close(); }
