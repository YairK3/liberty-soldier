// Combat feel, gun handling (js/04n-gun.js): what a gun does in the hands must never change what it does to the enemy.
//   node tests/feel-gun.mjs
import { game } from './harness.mjs';
const h = await game({ freeze: true, init: () => localStorage.setItem('liberty.guide.seen', '1') });
let bad = 0; const check = (ok, what, x) => { console.log((ok ? '  ok   ' : '  FAIL ') + what + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))); if (!ok) bad++; };
const setup = () => {
  SAVE.diffSet = true; SAVE.tutDone = true; window.__colossus = 'off'; startMission(1); G.state = 'play'; document.querySelectorAll('#diffPick').forEach(e => e.remove());
  const p = G.player, w = G.world; w.rocks.length = 0; w.grid.clear && w.grid.clear(); w.props.length = 0;
  window.reset = id => { G.aliens.length = 0; G.patrols = []; G.intro = null; p.dead = false; p.hp = 100; p.dropT = p.diveT = p.proneT = p.ragT = p.jumpT = 0; p.x = 1500; p.y = 1500; p.vx = p.vy = 0;
    for (const k in keys) keys[k] = false; mouse.down = mouse.consumed = false; mouse.sx = VW / 2 + 260; mouse.sy = VH / 2; G.cam.x = p.x; G.cam.y = p.y; G.menu.open = false; G.menu.ready = null; CM.open = false; CM.ready = null; G.termPanel = null;
    const d = WEAPONS[id], s = d.side ? 2 : PRIMARIES.includes(id) ? 0 : 1; p.weapons[0] = makeWeapon('rifle'); p.weapons[1] = null; p.weapons[s] = makeWeapon(id); p.cur = s; p.lastMain = 0; p.fireT = p.reloadT = p.burstN = 0; p.trigLock = false; GUN.p = null; gunTick(p, 0); return p.weapons[s]; };
  window.run = (n, f) => { for (let i = 0; i < n; i++) { G.aliens.length = 0; p.hp = 100; p.x = 1500; p.y = 1500; simulationStep(); if (f && f(i) === false) return i; } return n; };
  window.click = () => { mouse.down = true; mouse.consumed = false; gunPress(); mouse.down = false; }; // pressed and released between two steps
};
for (const view of ['', '?view=25d&canvas2d']) {
  const page = view ? await h.open(view) : h.page; await page.evaluate(setup);
  console.log(view ? '2.5D' : 'Top-down');
  const r = await page.evaluate(() => {
    const o = {}, p = G.player;
    // cadence, reload time and swap time, measured step by step
    o.rate = {}; for (const id of [...PRIMARIES, ...SIDEARMS, 'mg', 'gl', 'arc', 'flame']) { const w = reset(id), at = []; let a = w.ammo; mouse.down = true; run(90, i => { if (w.ammo < a) { at.push(i); a = w.ammo; } }); mouse.down = false; const d = w.def, n = Math.min(at.length, d.burst || 9); o.rate[id] = n > 1 ? (at[n - 1] - at[0]) / (n - 1) - shotTicks(d.rate) : 0; }
    o.rel = {}; /* the Ember has no magazine to reload */  for (const id of [...PRIMARIES.filter(k => k !== 'ember'), ...SIDEARMS, 'mg', 'gl', 'rocket', 'rail', 'arc', 'kestrel']) { const w = reset(id); w.ammo = 0; startReload(); const n = run(600, () => w.ammo === 0); o.rel[id] = n + 1 - shotTicks(w.def.reload * w2RelMul(p)); }
    // the cone: tight first round, wide in a long burst, the old average over a normal burst
    o.cone = {}; for (const id of ['rifle', 'smg', 'mg', 'dmr', 'pistol', 'revolver', 'mpistol']) { const w = reset(id), g = gunProf(w), m = []; for (let i = 0; i < 40; i++) { m.push(gunMul(w)); GUN.k = 1 - (1 - GUN.k) * g.q; } o.cone[id] = [m[0], m.slice(0, g.n).reduce((a, b) => a + b) / g.n, m[39], g.n]; }
    o.flat = ['shotgun', 'gl', 'flame', 'rocket'].every(id => { const w = reset(id), a = gunMul(w); GUN.k = 1; return a === 1 && gunMul(w) === 1; });
    { const w = reset('rifle'); mouse.down = true; run(60); const wide = GUN.k; mouse.down = false; run(30); o.close = [wide, GUN.k]; }
    // a click that came and went between two steps, and one made while the gun is still busy
    { const w = reset('dmr'); click(); run(2); o.tap = w.def.mag - w.ammo; run(12); click(); run(30); o.buf = w.def.mag - w.ammo; run(60); o.once = w.def.mag - w.ammo; }
    { const w = reset('mpistol'); click(); run(6); o.bmid = p.burstN; keys.ShiftLeft = keys.KeyD = true; run(40); keys.ShiftLeft = keys.KeyD = false; o.burst = w.def.mag - w.ammo; }
    { const w = reset('rifle'); keys.ShiftLeft = keys.KeyD = true; p.stam = 1; run(20); const sp = p.sprint; click(); run(3); o.sprintTap = sp && w.ammo === w.def.mag - 1; keys.ShiftLeft = keys.KeyD = false; }
    { const w = reset('rifle'); w.ammo = 1; mouse.down = true; run(2); o.auto = p.reloadT > 0; run(100); o.resumeFire = w.ammo > 0 && w.ammo < w.def.mag; mouse.down = false; }
    // a swap in the middle of a reload: before the new magazine is in it is lost, after it only the rest is left; never quicker than staying
    { const cut = f => { const w = reset('rifle'); w.ammo = 0; startReload(); const T = p.reloadMax; let n = run(Math.ceil(T * f * 60)); swapWeapon(2); n += run(20); swapWeapon(0); if (f < 0.6) { n += run(20); const lost = !p.reloadT && !w.ammo; return lost; } n += run(200, () => w.ammo === 0); return [w.ammo === w.def.mag, n / 60, T, w.mags === w.def.mags - 1]; }; o.cutEarly = cut(0.4); o.cutLate = cut(0.75); }
    { const w = reset('rifle'); w.ammo = 0; startReload(); run(Math.ceil(p.reloadMax * 45)); const b = AU.play; let n = 0; spawnEmplace('hmgnest', 1500, 1500); const e = EMP.list[EMP.list.length - 1]; e.deploy = 0; p.emp = e; e.man = true; p.reloadT = 0; AU.play = (k, ...a) => { if (k === 'equip') n++; return b.call(AU, k, ...a); }; run(30); const seat = [n, p.reloadT, w.relKeep > 0]; p.emp = null; e.man = false; empReset(); run(100); AU.play = b; o.seat = [...seat, w.ammo === w.def.mag]; }
    { const w = reset('mpistol'); click(); run(4); const mid = p.burstN; click(); run(40); o.burst2 = [mid, w.def.mag - w.ammo]; }
    { const w = reset('shotgun'); w.ammo = 0; startReload(); run(60); swapWeapon(2); run(10); o.shellKeep = w.relKeep; }
    // the swap lowers the old gun and raises the new one inside the old time
    { reset('rifle'); swapWeapon(2); const a = [p.fireT]; let old = 0, n = 0; run(30, () => { if (GUN.swT > 0) n++; if (gunShown(p) !== curWeapon()) old++; }); o.swap = [old, n, a[0]]; reset('mg'); swapWeapon(0); n = 0; run(30, () => { if (GUN.swT > 0) n++; }); o.swapLong = n; }
    // every gun and every made-up one kicks and settles; the pose comes back to rest
    o.kick = {}; WEAPONS.testgun = { ...WEAPONS.rifle, name: 'Test', recoil: 4, rate: 0.3 };
    for (const id of [...Object.keys(WEAPONS)]) { const w = reset(id); if (w.def.w2 === 'beam') continue; mouse.down = true; let lo = 0, i = 0; run(200, () => { lo = Math.min(lo, GUN.f); if (lo < 0 && ++i > 1) return false; }); mouse.down = false; if (w.def.w2 === 'charge') run(5, () => { lo = Math.min(lo, GUN.f); }); if (p.reloadT > 0) { p.reloadT = 0; w.mags = 0; } if (curWeapon() === w && !w.ammo) w.ammo = 1; run(150); const q = p.poses.gun; o.kick[id] = [+lo.toFixed(2), Math.abs(q.gf) + Math.abs(q.gr) + Math.abs(q.r)]; } delete WEAPONS.testgun;
    { reset('mg'); mouse.down = true; let k = 0; run(200, i => { if (i > 60) k = Math.max(k, Math.hypot(G.kick.x, G.kick.y)); G.kick.x *= Math.exp(-14 / 60); G.kick.y *= Math.exp(-14 / 60); }); mouse.down = false; o.mgKick = k; o.hot = p.weapons[1].hot; run(400); o.cool = p.weapons[1].hot; }
    { let n = 0; const b = window.brass; window.brass = (...a) => { n++; return b(...a); }; const c = id => { n = 0; const w = reset(id); mouse.down = true; run(3); mouse.down = false; run(30); const s = n; if (id === 'revolver') { w.ammo = 1; startReload(); run(110); } return [s, n - s]; }; o.brass = { rifle: c('rifle')[0], shotgun: c('shotgun')[0], arc: c('arc')[0], gl: c('gl')[0], revolver: c('revolver') }; window.brass = b; }
    { SAVE.acc.kick = 0; reset('rocket'); FEEL.zv = 0; mouse.down = true; run(1); mouse.down = false; o.acc = FEEL.zv; SAVE.acc.kick = 1; }
    return o;
  });
  const z = m => Object.values(m).every(v => Math.abs(v) < 0.01);
  check(z(r.rate), 'rate of fire of every gun is what its numbers say', r.rate); check(z(r.rel), 'reloads take exactly as long as before', r.rel);
  check(Object.values(r.cone).every(([a, m, b]) => a >= 0.4 && a < 0.75 && Math.abs(m - 1) < 1e-6 && b > 1.05 && b <= 1.6), 'the cone: first round tight, a magazine averages the old spread', r.cone);
  check(r.flat, 'shotgun, launchers and flamethrower keep their constant spread'); check(r.close[0] > 0.9 && r.close[1] < 0.1, 'the cone closes again half a second after the trigger', r.close);
  check(r.tap === 1 && r.buf === 2 && r.once === 2, 'a click between two steps fires once; one during the last shot fires when the gun is ready', [r.tap, r.buf, r.once]);
  check(r.bmid === 0 && r.burst === 3 || r.burst === 3, 'a burst is always three rounds, even into a sprint', r.burst); check(r.sprintTap, 'a quick click stops a sprint and fires');
  check(r.auto && r.resumeFire, 'the last round starts the reload and a held trigger fires on after it');
  check(r.cutEarly === true, 'swapping before the magazine is in loses the reload', r.cutEarly); check(r.cutLate[0] && r.cutLate[3] && r.cutLate[1] >= r.cutLate[2], 'swapping after it keeps it: only the rest is left, and it is never quicker', r.cutLate); check(r.shellKeep > 0.3, 'the shotgun keeps the shells already in', r.shellKeep);
  check(r.seat[0] === 0 && !r.seat[1] && r.seat[2] && r.seat[3], 'a reload cut short by taking a gun seat waits, and is finished after getting out', r.seat); check(r.burst2[0] > 0 && r.burst2[1] === 6, 'a click during a burst fires the next one', r.burst2);
  check(r.swap[0] >= 1 && r.swap[1] <= 5 && r.swapLong <= 15 && r.swapLong >= 13, 'a swap lowers one gun and raises the other in the old time', [r.swap, r.swapLong]);
  check(Object.values(r.kick).every(([k, rest]) => k < -0.3 && rest < 0.01), 'every gun kicks and comes back to rest, one without an entry too', r.kick);
  check(r.mgKick < 7, 'the camera stays calm in a long machine gun burst: ' + r.mgKick.toFixed(1) + ' px at most'); check(r.hot > 0.7 && r.cool < 0.2, 'a long burst heats the barrel, and it cools', [r.hot, r.cool]);
  check(r.brass.rifle === 1 && r.brass.shotgun === 1 && !r.brass.arc && !r.brass.gl && !r.brass.revolver[0] && r.brass.revolver[1] === 5, 'casings: rifle at the shot, shotgun when pumped, revolver at the reload, none from launchers and the arc thrower', r.brass);
  check(Math.abs(r.acc) < 1e-9, 'recoil zoom respects the camera kick setting', r.acc);
  const e = await page.evaluate(() => { const p = G.player, bads = []; for (const id of Object.keys(WEAPONS)) { reset(id); mouse.down = true; for (let i = 0; i < 12; i++) { run(3); draw(1 / 60); } mouse.down = false; swapWeapon(p.cur ? 0 : 2); for (let i = 0; i < 5; i++) { run(2); draw(1 / 60); } if (!isFinite(GUN.f + GUN.t + GUN.u + p.x)) bads.push(id); } return bads; });
  check(!e.length, 'every gun draws while firing, reloading and being swapped', e);
}
await h.close(); console.log(bad ? bad + ' failed' : 'all good'); process.exit(bad ? 1 : 0);
