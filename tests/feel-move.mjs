// Soldier movement (js/04n-move.js): response, braking, skids, walls, feet, bodies. Run: node tests/feel-move.mjs [-v]
import { game } from './harness.mjs';
let bad = 0; const V = process.argv.includes('-v');
const check = (ok, name, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + name + ((ok && !V) || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) bad++; };
const g = await game({ freeze: true }), { page } = g;
const lab = () => {
  window.__faction = 'bugs';
  window.LAB = (wt = 'medium') => {
    SAVE.armour = ARMOURS.find(a => a.wt === wt).id; SAVE.unlocked = [...new Set([...(SAVE.unlocked || []), SAVE.armour])];
    startMission(2); G.state = 'play'; G.intro = null; G.tut = null; const w = G.world; G.aliens.length = 0; G.patrols.length = 0; G.wave = 1e9; G.hz = null; w.hazard = null; w.weather = null; envStart();
    for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; }
    w.rocks.length = 0; for (const c of w.grid) c.length = 0; w.outposts = []; w.pois = []; w.props = []; TERR.grid = null;
    if (w.h25) { w.h25.H.fill(0); w.h25.craters.length = 0; h25Mask(w.h25, 0, 0, w.h25.nx - 1, w.h25.ny - 1); if (typeof h25FlowReset === 'function') h25FlowReset(); }
    for (const k in keys) keys[k] = false; mouse.down = false; G.menu.open = false;
    const p = G.player; Object.assign(p, { dropT: 0, x: 1500, y: 1500, hp: 100, climbT: 0, inv: 0, vx: 0, vy: 0, stam: 1 }); mouse.sx = VW / 2 + 200; mouse.sy = VH / 2; G.cam.x = p.x; G.cam.y = p.y; return p;
  };
  window.TICK = n => { for (let i = 0; i < n; i++) { G.t += STEP; buildAlienGrid(); updatePlayer(STEP); G.cam.x = G.player.x; G.cam.y = G.player.y; } };
  window.HOLD = (...k) => { for (const q in keys) keys[q] = false; for (const q of k) keys[q] = true; };
};
const curves = () => { const out = {};
  for (const wt of ['light', 'medium', 'heavy']) {
    let p = LAB(wt); const top = 165 * armourWt().spd, o = out[wt] = { got: armour().wt }; TICK(3);
    const until = (f, max = 90) => { for (let i = 1; i <= max; i++) { TICK(1); if (f()) return i / 60; } return 9; };
    HOLD('KeyD'); TICK(1); o.first = p.vx / top; o.t90 = 1 / 60 + until(() => p.vx >= top * 0.9); TICK(30); o.top = p.vx / top;
    let x = p.x; HOLD(); o.stopT = until(() => Math.hypot(p.vx, p.vy) < 1); TICK(5); o.stopD = (p.x - x) / top * 14; // 1 = the distance of the old lerp
    HOLD('KeyD'); TICK(40); HOLD('KeyA'); o.rev = until(() => p.vx <= -top * 0.9);
    HOLD(); TICK(30); HOLD('KeyD', 'ShiftLeft'); o.sp90 = until(() => p.vx >= top * 1.55 * 0.9); TICK(30); o.sptop = p.vx / top;
    x = p.x; HOLD('KeyA', 'ShiftLeft'); TICK(1); o.skid = !!p.mvSkid && p.mvPlant > 0; let mx = p.x; o.srev = until(() => { mx = Math.max(mx, p.x); return p.vx <= -top * 1.55 * 0.9; }); o.over = mx - x;
    TICK(20); x = p.x; HOLD(); TICK(40); o.spStop = (x - p.x) / (top * 1.55) * 14;
  } return out; };
try {
  await page.evaluate(lab);
  const C = await page.evaluate(curves);
  for (const wt of ['light', 'medium', 'heavy']) { const o = C[wt]; console.log(wt);
    check(o.got === wt && Math.abs(o.top - 1) < 0.01 && Math.abs(o.sptop - 1.55) < 0.02, 'top speeds are unchanged', o);
    check(o.first >= 0.29 && o.t90 <= 0.168 && o.sp90 <= 0.168, 'moves at once and reaches 90% no later than before (0.167 s)', o);
    check(o.stopD < 1.12 && o.stopD > 0.6 && o.stopT <= 0.24 && o.spStop < 1.2, 'stops in about the old distance, and really stops', o);
    check(o.rev <= 0.215 && o.skid && o.srev <= 0.27 && o.over < 16, 'turns round as fast as before; at a sprint he skids first', o);
  }
  check(C.light.t90 < C.heavy.t90 && C.light.stopT < C.heavy.stopT, 'light armour is snappier than heavy');
  console.log('Knocks, dives, walls');
  const K = await page.evaluate(() => { const o = {}; let p = LAB(); TICK(3); let x = p.x; p.vx += 480; TICK(60); o.shove = p.x - x;
    LAB(); p = G.player; HOLD('KeyD'); TICK(20); startDive(); TICK(12); const q = p.poses.move; o.diveLean = Math.hypot(q.f, q.s); let n = 0; while ((p.diveT > 0 || p.proneT > 0) && n++ < 90) TICK(1); TICK(1); o.up = p.vx;
    p = LAB(); const w = G.world, rk = { ...{ x: p.x + 100, y: p.y + 20, r: 50, dress: false } }; w.rocks.push(rk); for (const c of w.grid) c.push(rk);
    HOLD('KeyD'); const v = []; let y0 = p.y, stuck = 0; for (let i = 0; i < 90; i++) { const a = p.x, b = p.y; TICK(1); v.push(Math.hypot(p.x - a, p.y - b) * 60); if (i > 10 && v[i] < 20) stuck++; } o.past = p.x - rk.x; o.stuck = stuck;
    p = LAB(); const W = G.world; for (let i = -8; i <= 8; i++) { const r = { x: p.x + 90, y: p.y + i * 24, r: 30 }; W.rocks.push(r); for (const c of W.grid) c.push(r); } // a wall
    HOLD('KeyD'); TICK(60); o.wallV = Math.hypot(p.mvGx, p.mvGy); const st = p.legPh; TICK(20); o.wallPh = Math.abs(p.legPh - st); HOLD('KeyA'); TICK(1); o.off = p.vx; return o; });
  check(K.shove > 26 && K.shove < 42, 'a brute\'s shove throws him as far as it did', K);
  check(K.up > 60 && K.diveLean < 1.2, 'the lean rests in a dive; up from it he sets off at once', K);
  check(K.past > 40 && K.stuck === 0, 'walks round a rock without catching on it', K);
  check(K.wallV < 25 && K.wallPh < 0.05 && K.off < -50, 'pressed against a wall he stands, and leaves it at once', K);
  const feet = () => { const o = {}; const play = AU.play; let st = []; const at = () => { const p = G.player; return p.x; }; AU.play = (n, a) => { if (n === 'step') st.push([G.t, a, at()]); };
    const p = LAB(); const run = (k, n) => { HOLD(...k); TICK(20); st = []; const s0 = G.world.scars.length; TICK(n); return { n: st.length, vol: st[0] && st[0][1], prints: G.world.scars.length - s0, gap: st.length > 2 ? st.slice(1).map((q, i) => q[0] - st[i][0]) : [] }; };
    o.walk = run(['KeyD'], 120); o.sprint = run(['KeyA', 'ShiftLeft'], 90); o.sneak = run(['KeyD', 'AltLeft'], 90); o.back = run(['KeyA'], 90); HOLD(); TICK(20); o.still = run([], 60); AU.play = play;
    HOLD('KeyD'); TICK(8); const q = p.poses.move; let m = 0; HOLD('KeyD', 'ShiftLeft'); for (let i = 0; i < 40; i++) { TICK(1); m = Math.max(m, q.f); } o.fwd = m; m = 0; HOLD(); for (let i = 0; i < 40; i++) { TICK(1); m = Math.min(m, q.f); } o.brake = m; TICK(60); o.rest = Math.hypot(q.f, q.s) + Math.abs(q.z);
    // small enemies ahead are shouldered aside, a sleeping one and a brute are not
    const push = (t, ag) => { LAB(); const p = G.player, a = spawnAlien(t, p.x + 60, p.y + 5, ag, true); a.emerge = 0; a.aggro = ag; HOLD('KeyD', 'ShiftLeft'); const y = a.y; TICK(45); return Math.abs(a.y - y); };
    o.push = push('skitter', true); o.asleep = push('skitter', false); o.brute = push('brute', true); return o; };
  const feetOk = (F, name) => { const reg = r => Math.max(...r.gap) - Math.min(...r.gap) < 0.05;
    check(F.walk.n >= 5 && F.walk.vol === 1 && F.sprint.n >= 5 && F.sprint.vol === 1.5 && F.sneak.vol < 1 && F.sneak.n <= 6 && F.back.n >= 3 && F.still.n === 0, name + ': a step for every footfall', F);
    check(reg(F.walk) && reg(F.sprint) && F.walk.prints === F.walk.n, name + ': even, each with its print', F);
    check(F.fwd > 1.2 && F.brake < -1.2 && F.rest < 0.02, name + ': leans into a sprint, back when braking, then rests', F);
    check(F.push > 8 && F.asleep === 0 && F.brute === 0, name + ': shoulders small enemies aside only', F); };
  feetOk(await page.evaluate(feet), 'top-down');
  const p25 = await g.open('?view=25d'); await p25.evaluate(lab); const D = await p25.evaluate(() => { LAB(); return !!G.world.h25 && V25.on; });
  check(D, 'the 2.5D view with heights is on'); feetOk(await p25.evaluate(feet), '2.5D');
} finally { await g.close(); }
console.log(bad ? bad + ' failed' : 'movement ok'); process.exit(bad ? 1 : 0);
