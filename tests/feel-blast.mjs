// Blasts on bodies and being hurt (js/04n-blast.js): who is thrown, who rocks, who only ducks, and what a hit may do to the soldier.
//   node tests/feel-blast.mjs
import { game } from './harness.mjs';
const fx = await game({ freeze: true }), page = fx.page; let bad = 0;
const check = (ok, name, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok || info === undefined ? '' : '  ' + JSON.stringify(info))); if (!ok) bad++; };
await page.evaluate(() => {
  document.getElementById('diffPick')?.remove(); GUIDE.end();
  window.LAB = (d25, fac = 'bugs') => { window.__25d = d25; window.__faction = fac; window.__colossus = 'off'; startMission(2); G.state = 'play'; G.intro = null; G.tut = null; const w = G.world; w.rocks.length = 0; for (const c of w.grid) c.length = 0;
    G.patrols.length = 0; G.aliens.length = 0; w.nests.length = 0; G.hz = null; if (w.h25) { w.h25.H.fill(0); h25Mask(w.h25, 0, 0, w.h25.nx - 1, w.h25.ny - 1); }
    const p = G.player; Object.assign(p, { x: 700, y: 900, vx: 0, vy: 0, dropT: 0, climbT: 0, inv: 0, hp: 100, stam: 1, ang: 0 }); for (const k in keys) keys[k] = false; mouse.sx = VW - 5; mouse.sy = VH / 2; };
  window.UNIT = (t, x, y, hp = 1e5) => { const a = spawnAlien(t, x, y, true, true); a.emerge = 0; a.x = x; a.y = y; a.hp = a.max = hp; a.dropIn = 0; return a; };
  window.STEP1 = () => { G.t += 1 / 60; buildAlienGrid(); updatePlayer(1 / 60); updateAliens(1 / 60); buildAlienGrid(); updateBullets(1 / 60); updateEffects(1 / 60); };
});
for (const d25 of [false, true]) {
  console.log(d25 ? 'With heights' : 'Top-down');
  const R = await page.evaluate(d25 => {
    LAB(d25); G.player.x = 300; const far = r => 1500 + r, near = UNIT('skitter', far(50), 1200), mid = UNIT('skitter', far(95), 1230), spit = UNIT('spitter', far(-50), 1200), rim = UNIT('skitter', 1500, 1200 + 132), duck = UNIT('skitter', 1500, 1200 - 185), out = UNIT('skitter', 1500, 1200 - 420), heavy = UNIT('brute', 1500 - 20, 1200 + 75);
    const U = { near, mid, spit, rim, duck, heavy, out }; for (const k in U) U[k].o = { x: U[k].x, y: U[k].y, z: 0, air: 0 };
    buildAlienGrid(); explode(1500, 1200, 110, 100, true); for (const k in U) U[k].o.lost = 1e5 - U[k].hp; const hp = {}; for (const k in U) hp[k] = U[k].hp; const r = {};
    for (let i = 0; i < 90; i++) { STEP1(); for (const k in U) { const a = U[k], o = a.o; if (a.air) { o.air++; o.first = o.first || i + 1; } o.z = Math.max(o.z, a.z || 0); if (i === 45) o.d = Math.hypot(a.x - o.x, a.y - o.y); if (a.blK === 1 && a.blT) o.duck = 1; if (a.blK === 2) o.rock = 1; } }
    for (const k in U) r[k] = { ...U[k].o, extra: hp[k] - U[k].hp, stun: U[k].stun, dead: U[k].hp <= 0 }; return r; }, d25);
  check(R.near.air && R.near.z > 20 && R.near.z > R.mid.z && R.near.z > R.spit.z, 'light units fly, higher the closer and the lighter they are', R);
  check(R.near.first <= R.mid.first, 'the push travels outwards');
  check(R.heavy.air === 0 && R.heavy.rock && R.heavy.d > 2 && !R.heavy.dead, 'a brute keeps its feet: it rocks and is shoved', R.heavy);
  check(R.rim.lost === 0 && R.rim.air && R.rim.z < R.near.z, 'just outside the radius they are knocked over, unhurt', R.rim);
  check(R.duck.air === 0 && R.duck.duck && R.duck.lost === 0 && !R.out.air && !R.out.duck, 'farther out they duck, and beyond that nothing', [R.duck, R.out]);
  check(Object.values(R).every(u => u.extra === 0), 'being thrown does no extra damage on flat ground', R);
  check(Object.values(R).every(u => !(u.stun > 0)), 'and all are back on their feet within 1.5 s', R);

  const C = await page.evaluate(d25 => { LAB(d25); G.maxAliens = 300; G.player.x = 300; const L = []; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) L.push(UNIT('skitter', 1500 + i * 26, 1200 + j * 26)); buildAlienGrid();
    const far = L.filter(a => Math.hypot(a.x - 1500, a.y - 1200) > 80 * 1.3 + 12), hits = new Set(); explode(1500, 1200, 80, 50, true); for (let i = 0; i < 40; i++) { STEP1(); for (const a of far) if (a.air) hits.add(a); }
    return { hits: hits.size, bad: L.some(a => !isFinite(a.x + a.y + (a.z || 0))), dom: BLA_K.dom, left: BLA.q.length }; }, d25);
  check(C.hits <= C.dom && !C.bad && C.left === 0, 'thrown bodies bowl others over, a few per blast', C);

  const S = await page.evaluate(d25 => { const r = {}, p = () => G.player;
    const fling = hold => { LAB(d25); explode(p().x - 40, p().y, 110, 60, true); if (hold) keys.KeyD = true; const hp = p().hp, x0 = p().x; let z = 0, up = 0, low = 0, n = 0, ground = 0, bounce = 0, st = 1; for (; n < 200 && (p().ragT > 0 || p().proneT > 0); n++) { STEP1(); const q = p().z || 0; if (q > z) z = q; if (ground && q > ground) bounce = Math.max(bounce, q); if (n > 5 && q < 0.5) ground = 0.5; st = Math.min(st, p().stam); }
      const x1 = p().x; keys.KeyD = false; return { z, t: n / 60, x: x1 - x0, bounce, extra: hp - p().hp, stam: st, dead: p().dead }; };
    r.fall = fling(false); r.roll = fling(true);
    LAB(d25); const near = () => { explode(p().x - 160, p().y, 110, 60, true); let m = 0; keys.KeyW = true; const y0 = p().y; for (let i = 0; i < 30; i++) { STEP1(); const s = poseSlot(p(), 'hurt'); m = Math.max(m, Math.hypot(s.f, s.s)); } keys.KeyW = false; return { m, rag: p().ragT > 0 || p().proneT > 0, hp: p().hp, dy: y0 - p().y }; }; r.near = near();
    LAB(d25); keys.KeyW = true; for (let i = 0; i < 30; i++) STEP1(); r.walk = 900 - p().y; keys.KeyW = false;
    const hit = kind => { LAB(d25); BLA.kind = kind; hurtPlayer(12, false, p().x - 30, p().y, 'x'); BLA.kind = null; const k = Math.hypot(G.kick.x, G.kick.y); let m = 0, end = 0; for (let i = 0; i < 60; i++) { STEP1(); const s = poseSlot(p(), 'hurt'); m = Math.max(m, s.f); end = Math.hypot(s.f, s.s, s.z); } return { m, k, end, moved: p().x - 700, free: p().ragT <= 0 && p().proneT <= 0 }; };
    for (const k of ['bite', 'bolt', 'slam', 'acid']) r[k] = hit(k);
    LAB(d25); let most = 0; const x0 = p().x; for (let i = 0; i < 60; i++) { p().hp = 100; for (let j = 0; j < 4; j++) { BLA.kind = 'bite'; hurtPlayer(1, false, p().x - 20, p().y, 'x'); BLA.kind = null; } STEP1(); } r.swarm = p().x - x0; return r; }, d25);
  check(S.fall.z > 15 && S.fall.bounce > 0.5 && S.fall.x > 60 && S.fall.extra === 0 && S.fall.t < 1.3, 'a close blast flings him: flight, a bounce, a slide, up again', S.fall);
  check(S.roll.x > S.fall.x + 20 && S.roll.t <= S.fall.t + 0.15 && S.roll.stam < 1, 'holding a direction rolls him out, for some stamina', S);
  check(S.near.m > 1.5 && !S.near.rag && S.near.hp === 100 && S.near.dy > S.walk * 0.9, 'a near miss rocks him and he keeps walking', [S.near, S.walk]);
  check(S.slam.m > S.bolt.m && S.bolt.m > S.acid.m && S.slam.k > S.bite.k && S.bite.k > S.acid.k, 'a charge, a bolt, a bite and acid push differently', S);
  check(['bite', 'bolt', 'slam', 'acid'].every(k => S[k].free && S[k].end < 0.1 && Math.abs(S[k].moved) < 25), 'none of them takes control, and the pose comes back to rest', S);
  check(S.swarm < 90, 'four biters at once cannot carry him off', S.swarm);
}
console.log('Hurt and healed');
const A = await page.evaluate(() => { LAB(false); const p = G.player, n = () => { let c = 0; const f = ctx.fillRect; ctx.fillRect = function () { if (ctx.globalAlpha > 0.02) c++; }; blaOverlay(); ctx.fillRect = f; return c; }, r = {};
  SAVE.acc.flash = 1; explode(p.x - 125, p.y, 110, 60, true); r.shock = BLA.shockT; r.on = n(); SAVE.acc.flash = 0; r.off = n(); SAVE.acc.flash = 1;
  for (let i = 0; i < 90; i++) STEP1(); r.after = n(); p.hp = 10; for (let i = 0; i < 3; i++) STEP1(); r.beat = n(); p.stims = 2; p.healT = 0; useStim(); r.stim = BLA.stimT > 0; const h = p.hp; for (let i = 0; i < 70; i++) STEP1(); r.heal = p.hp - h; r.rest = Math.abs(poseSlot(p, 'hurt').gr); return r; });
check(A.shock > 0 && A.shock < 1.3 && A.on === 1 && A.off === 0 && A.after === 0, 'the concussion is short and follows the flash slider', A);
check(A.beat === 1 && A.stim && A.heal > 80 && A.rest < 0.05, 'nearly dead the edges beat; a stim heals and the gun comes back', A);
await fx.close(); console.log(bad ? '\n' + bad + ' failed' : '\nAll good.'); process.exit(bad ? 1 : 0);
