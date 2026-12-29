// Throwing (js/04n-throw.js): tap, hold, cancel, drops, bounces, the preview, kicks, beacons. Run: node tests/feel-throw.mjs [-v]
import { game } from './harness.mjs';
let bad = 0; const V = process.argv.includes('-v');
const check = (ok, name, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + name + ((ok && !V) || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) bad++; };
const g = await game({ freeze: true }), { page } = g;
const setup = () => {
  window.__faction = 'bugs'; SAVE.unlocked = [...new Set([...SAVE.unlocked, ...Object.keys(THROWABLES)])]; SAVE.tutDone = true; SAVE.diffSet = true; $('diffPick')?.remove();
  window.LAB = (k = 'frag') => {
    SAVE.nade = k; startMission(2); G.state = 'play'; G.intro = null; G.tut = null; const w = G.world, p = G.player;
    G.aliens.length = 0; G.patrols.length = 0; G.wave = 1e9; for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; }
    w.rocks.length = 0; for (const c of w.grid) c.length = 0; w.outposts = []; w.pois = []; w.props = []; w.hazard = null; G.hz = null; w.roost = w.optional = null;
    if (w.h25) { w.h25.H.fill(0); h25Mask(w.h25, 0, 0, w.h25.nx - 1, w.h25.ny - 1); }
    p.dropT = 0; p.climbT = 0; p.x = 1500; p.y = 1500; p.inv = 0; p.h25x = null; p.nades = 5; G.nades.length = 0; G.beacons.length = 0; clearKeys(); G.cam.x = p.x; G.cam.y = p.y; AIMAT(200, 0); STEPS(2); return p;
  };
  window.AIMAT = (dx, dy) => { const p = G.player; window.__aim = [dx, dy]; mouse.sx = w2sx(p.x + dx); mouse.sy = w2sy(p.y + dy, groundZ(p.x + dx, p.y + dy) + (V25.on ? V25.AIM_Z : 0)); };
  window.STEPS = (n, f) => { for (let i = 0; i < n; i++) { G.cam.x = G.player.x; G.cam.y = G.player.y; if (window.__aim) AIMAT(...window.__aim); simulationStep(); G.aliens = G.aliens.filter(a => a.keep); if (f) f(i); } };
  window.ROCK = (x, y, r) => { const rk = { x, y, r, out: [], top: [] }; G.world.rocks.push(rk); for (const c of G.world.grid) c.push(rk); return rk; };
  window.KEY = on => on ? pressAction('t', 'KeyG') : releaseAction('t');
};
async function suite(page, name) {
  console.log(name); await page.evaluate(setup);
  const T = await page.evaluate(() => { const o = {}, boom = (held) => { const p = LAB(); let n = 0, at = -1; KEY(true); STEPS(held); KEY(false); const q = G.nades[0]; const mid = G.nades.length; STEPS(160, i => { if (at < 0 && !G.nades.length) at = i; }); return { mid, at: held + at + 1, left: p.nades }; };
    { LAB(); throwGrenade(); let at = -1; STEPS(160, i => { if (at < 0 && !G.nades.length) at = i; }); o.direct = at + 1; }
    o.tap0 = boom(0); o.tap5 = boom(5); o.hold = boom(40); return o; });
  check(T.tap0.mid === 1 && T.tap5.mid === 1 && T.tap0.at === T.direct && Math.abs(T.tap5.at - T.direct) <= 1 && T.tap5.left === 4, 'a tap goes off when a throw on the key press would', T);
  check(T.hold.at - 40 === T.direct && T.hold.left === 4, 'after a hold the fuse starts at the release', T.hold);
  const C = await page.evaluate(() => { const o = {}; let p = LAB(); keys.ShiftLeft = keys.KeyD = true; STEPS(40); o.run = Math.hypot(p.vx, p.vy); KEY(true); STEPS(40); o.walk = Math.hypot(p.vx, p.vy); o.sprint = p.sprint; o.pose = p.poses.throw.r; o.seen = THR.n > 5;
    pressAction('m', 'Mouse2'); o.focus = mouse.focus; releaseAction('m'); KEY(false); STEPS(5); o.rmb = !G.nades.length && p.nades === 5; keys.ShiftLeft = keys.KeyD = false; STEPS(60); o.rest = Math.abs(p.poses.throw.r) + Math.abs(p.poses.throw.f);
    p = LAB(); KEY(true); STEPS(30); startDive(); STEPS(2); KEY(false); STEPS(2); o.dive = !G.nades.length && p.nades === 5;
    p = LAB(); KEY(true); STEPS(4); startDive(); STEPS(2); KEY(false); STEPS(2); o.both = G.nades.length === 1 && G.nades[0].tx - p.x > 150; p = LAB(); KEY(true); STEPS(4); pressAction('m', 'Mouse2'); releaseAction('m'); KEY(false); o.both = o.both && G.nades.length === 1;
    p = LAB(); KEY(true); STEPS(30); clearKeys(); STEPS(3); o.pause = !THR.on && !G.nades.length;
    p = LAB(); const a0 = p.weapons[0].ammo; mouse.down = true; STEPS(10); const a1 = p.weapons[0].ammo; KEY(true); STEPS(20); const a2 = p.weapons[0].ammo; STEPS(20); o.quiet = a1 < a0 && p.weapons[0].ammo === a2 && !G.nades.length; KEY(false); STEPS(20); o.again = p.weapons[0].ammo < a2 && G.nades.length === 1; mouse.down = false;
    p = LAB(); KEY(true); STEPS(20); pressAction('l', 'Mouse0'); STEPS(1); o.click = G.nades.length === 1; const a3 = p.weapons[0].ammo; STEPS(20); o.noshot = p.weapons[0].ammo === a3; releaseAction('l'); KEY(false); STEPS(2); o.once = G.nades.length === 1;
    p = LAB(); p.nades = 0; KEY(true); KEY(false); o.none = !G.nades.length && p.nades === 0; return o; });
  check(C.run > 200 && C.walk < 130 && !C.sprint && C.seen && C.pose < -0.3 && C.rest < 0.01, 'winding up slows him, shows the arc and turns the shoulders; then all comes to rest', C);
  check(C.rmb && !C.focus && C.dive && C.pause && C.none, 'right mouse, a dive or losing the keys put it away, nothing is spent', C);
  check(C.both, 'a tap just before a dive or with right mouse is still thrown', C);
  check(C.quiet && C.again && C.click && C.noshot && C.once, 'a held trigger waits and carries on, a click throws once', C);
  const R = await page.evaluate(() => { const o = { worst: 0, off: 0, settle: 0, roll: 0, bounce: 0 }; for (const [x, y] of [[200, 0], [320, 0], [60, 40], [-150, 120], [0, -260], [10, 0]]) { LAB('smokecan'); AIMAT(x, y); STEPS(1); KEY(true); STEPS(20); const e = [THR.x, THR.y]; KEY(false); const n = G.nades[0]; let land = -1, still = -1, lx = 0, ly = 0, up = 0; for (let i = 0; i < 100 && G.nades.length; i++) { const px = n.x, py = n.y; STEPS(1); if (n.landed && land < 0) { land = i; lx = n.x; ly = n.y; } if (land >= 0) up = Math.max(up, n.h); if (land >= 0 && still < 0 && Math.hypot(n.x - px, n.y - py) < 0.2 && n.h < 0.5) still = i; }
      o.worst = Math.max(o.worst, Math.hypot(n.x - e[0], n.y - e[1])); o.roll = Math.max(o.roll, Math.hypot(n.x - lx, n.y - ly)); o.off = Math.max(o.off, Math.hypot(n.x - n.tx, n.y - n.ty)); o.settle = Math.max(o.settle, (still - land) / 60); o.bounce = Math.max(o.bounce, up); } return o; });
  check(R.worst < 1 && R.off < 18 && R.settle < 0.36 && R.bounce > 3, 'it hops, rolls a little and lies where the preview said', R);
  const B = await page.evaluate(() => { const o = {}; let p = LAB('smokecan'); ROCK(1640, 1500, 45); AIMAT(240, 0); STEPS(1); KEY(true); STEPS(20); KEY(false); let n = G.nades[0]; const top = []; STEPS(60, () => top.push(n.h)); o.over = Math.hypot(n.x - n.tx, n.y - n.ty); o.clear = THR.wall < 0;
    p = LAB('smokecan'); ROCK(1640, 1500, 45); AIMAT(150, 0); STEPS(1); KEY(true); STEPS(20); const e = [THR.x, THR.y]; KEY(false); n = G.nades[0]; STEPS(125); o.edge = Math.hypot(n.x - 1640, n.y - 1500) - 45 * 0.9; o.same = Math.hypot(n.x - e[0], n.y - e[1]);
    p = LAB('smokecan'); ROCK(1575, 1500, 62); AIMAT(300, 0); STEPS(1); KEY(true); STEPS(20); o.shown = [THR.wall, Math.round(THR.x)]; const e2 = [THR.x, THR.y]; KEY(false); n = G.nades[0]; STEPS(125); o.same2 = Math.hypot(n.x - e2[0], n.y - e2[1]);
    p = LAB('frag'); const ne = G.world.nests[0], h = ne.holes[0]; ne.dead = false; h.dead = false; h.x = 1700; h.y = 1500; h.hp = 9999; ne.holes.length = 1; o.seal = []; for (const d of [0, 29, 45]) { h.dead = false; ne.dead = false; p.nades = 5; G.nades.length = 0; AIMAT(200, d); STEPS(1); KEY(true); STEPS(15); const seen = !!THR.hole; KEY(false); STEPS(110); o.seal.push([seen, h.dead]); } return o; });
  check(B.over < 18 && B.clear && B.edge > 0 && B.same < 1, 'over a boulder, and off one it was aimed at', B);
  check(B.same2 < 1, 'a throw right against a boulder ends where the preview says', B);
  check(B.seal[0][0] && B.seal[0][1] && B.seal[1][0] && B.seal[1][1] && !B.seal[2][0], 'bug holes take a grenade within 30, and the preview shows it', B.seal);
  const D = await page.evaluate(() => { const o = {}; let p = LAB('frag'); AIMAT(300, 0); keys.KeyA = true; startDive(); STEPS(6); const x = p.x; KEY(true); STEPS(4); KEY(false); STEPS(25); const n = G.nades[0]; keys.KeyA = false; o.drop = n && Math.abs(n.x - x) < 60; STEPS(20); o.away = Math.abs(p.x - n.x);
    p = LAB('contact'); AIMAT(300, 0); startDive(); STEPS(3); KEY(true); STEPS(2); KEY(false); o.contact = G.nades.length === 1 && Math.hypot(G.nades[0].tx - p.x, G.nades[0].ty - p.y) > 200;
    p = LAB(); AIMAT(700, 0); keys.KeyD = keys.ShiftLeft = true; STEPS(40); throwGrenade(); o.far = G.nades[0].tx - p.x; keys.KeyD = keys.ShiftLeft = false; p = LAB(); AIMAT(700, 0); STEPS(2); throwGrenade(); o.still = G.nades[0].tx - p.x;
    p = LAB('frag'); AIMAT(25, 0); STEPS(1); throwGrenade(); STEPS(40); const q = G.nades[0], x0 = q.x; meleeAttack(); STEPS(30); o.kick = q.x - x0; o.lies = q.h; return o; });
  check(D.drop && D.away > 40 && D.contact, 'a tap in a dive drops it there; contact grenades are still thrown', D);
  check(D.far > 340 && D.far < 375 && Math.abs(D.still - 320) < 3, 'a sprint carries a throw a little further', D);
  check(D.kick > 80 && D.kick < 220, 'a melee swing knocks a live grenade away', D);
  const S = await page.evaluate(() => { const o = {}; let p = LAB(); const c = CALLIN_BY_ID.precision || CALLINS.find(c => c.kind === 'precision'); const go = () => { G.cd[c.id] = 0; CM.ready = c; if (!G.active.includes(c)) G.active.push(c); STEPS(20); o.cock = THR.q; throwBeacon(); return G.beacons[0]; };
    { go(); mouse.consumed = false; mouse.down = true; const a = p.weapons[0].ammo; STEPS(14); o.lock = p.weapons[0].ammo === a; STEPS(12); o.lock = o.lock && p.weapons[0].ammo < a; mouse.down = false; p = LAB(); }
    const t0 = () => beaconTarget(c).flight; CM.ready = c; const fl = t0(); let b = go(); o.push = !!b && Math.abs(b.flight - fl) < 0.02; let up = 0, q = 0; for (let i = 0; i < 40 && !b.landed; i++) { STEPS(1); up = Math.max(up, b.h); q = Math.max(q, THR.q); } o.up = up; o.q = q; o.at = Math.hypot(b.x - b.tx, b.y - b.ty); o.h = b.h; o.swing = Math.abs(thrBeaconRot(b));
    p = LAB(); const a = spawnAlien('brute', 1710, 1500, true, true); a.keep = 1; a.emerge = 0; a.hp = a.max = 1e6; a.stun = 99; b = go(); for (let i = 0; i < 60 && !b.landed; i++) STEPS(1); o.stuck = thrStuck(b); const s = thrStuckAt(b); o.on = Math.hypot(s.x - a.x, s.y - a.y) < a.r; o.mid = b.x === a.x || !b.landed || (STEPS(1), Math.hypot(b.x - a.x, b.y - a.y) < 6); return o; });
  check(S.push && S.cock < -0.5 && S.q > 0.5 && S.up > 30 && S.at < 1 && S.h === 0 && S.swing > 0.2, 'a beacon is whipped out, flies as long as before, bites and quivers', S);
  check(S.lock, 'no shot for 0.3 s after a beacon throw', S);
  check(S.stuck && S.on && S.mid, 'it sticks where it hit; the strike still follows the middle of the enemy', S);
  await page.evaluate(() => { LAB(); AIMAT(120, 60); STEPS(1); G.cam.x = G.player.x; KEY(true); STEPS(25); draw(1 / 60); KEY(false); for (let i = 0; i < 6; i++) { STEPS(15); draw(1 / 60); } });
  check(true, 'it draws');
}
try {
  await suite(page, 'Top-down'); await suite(await g.open('?view=25d'), '2.5D');
} finally { await g.close(); }
console.log(bad ? `\n${bad} problem(s).` : '\nAll good.');
process.exit(bad ? 1 : 0);
