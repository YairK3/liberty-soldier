// Hit reactions of living enemies (js/04n-hits.js): springs, armour, limps, knockback safety, balance against the plain old knockback, cost.
// Run: node tests/feel-hits.mjs [-v]
import { game } from './harness.mjs';
let bad = 0; const V = process.argv.includes('-v');
const check = (ok, name, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + name + ((ok && !V) || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) bad++; };
const g = await game({ freeze: true }), { page } = g;
const lab = () => {
  window.QLAB = (flat = true, fac = 'bugs', level = 5) => { // an open field, one soldier
    Math.random = mulberry32(11); window.__faction = fac; window.__colossus = 'off'; startMission(level); G.state = 'play'; G.intro = null; const w = G.world;
    G.aliens.length = 0; G.patrols.length = 0; G.hz = null; w.hazard = null; w.roost = null; w.outposts = []; w.pois = []; for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; }
    if (flat) { w.rocks.length = 0; for (const c of w.grid) c.length = 0; w.terr = []; w.hills = null; TERR.grid = null; if (w.h25) { w.h25.H.fill(0); h25Mask(w.h25, 0, 0, w.h25.nx - 1, w.h25.ny - 1); } }
    G.maxAliens = 200; const p = G.player; Object.assign(p, { dropT: 0, x: w.W / 2, y: w.H / 2, vx: 0, vy: 0, hp: 1e9 }); return p;
  };
  window.QBUG = (t, x, y) => { const a = spawnAlien(t, x, y, true, true); a.emerge = 0; a.dropIn = false; a.shield = null; a.front = undefined; a.stalk = false; a.hp = a.max = 1e7; return a; };
  window.QTICK = n => { for (let i = 0; i < n; i++) { G.t += 1 / 60; G.player.hp = 1e9; buildAlienGrid(); updateAliens(1 / 60); buildAlienGrid(); updateBullets(1 / 60); updateEffects(1 / 60); } };
  window.QSHOT = (a, id, off = 0, ang) => { const d = WEAPONS[id], p = G.player, an = ang ?? Math.atan2(a.y - p.y, a.x - p.x);
    for (let i = 0; i < (d.pellets || 1); i++) { const o = off * a.r, b = fireBullet(a.x - Math.cos(an) * (a.r + 6) - Math.sin(an) * o, a.y - Math.sin(an) * (a.r + 6) + Math.cos(an) * o, an, d.speed, d.dmg, 0, 1, null, d.color); b.pen = d.pen; if (G.world.h25) b.az = h25At(a.x, a.y) + 14; } };
};
try {
  await page.evaluate(lab);
  for (const view of ['top-down', '2.5D']) {
    console.log(view); await page.evaluate(v => { window.__25d = v; }, view === '2.5D');
    const M = await page.evaluate(() => {
      const out = {};
      for (const [t, id, fac] of [['skitter', 'rifle', 'bugs'], ['brute', 'dmr', 'bugs'], ['flyer', 'rifle', 'bugs'], ['bailiff', 'rifle', 'tithe'], ['assessor', 'dmr', 'tithe']]) {
        const p = QLAB(true, fac), a = QBUG(t, p.x + 500, p.y); QTICK(2); a.ang = Math.PI; damageAlien(a, 24, 900, 0, false, 9); HITAT.a = null; const J0 = { ...bugJolt(a, a.r) }, fl = a.flash; // one clean hit, straight on
        let end = 0, peak = Math.abs(J0.x); const s = a.hs; for (let i = 1; i <= 90; i++) { hitStep(a, 1 / 60); a.flash = 0; const m = Math.hypot(s.x, s.y) / a.r; peak = Math.max(peak, m * a.r); if (m > 0.02 || Math.abs(s.r) > 0.02) end = i; }
        hitAt(a, { x: a.x, y: a.y + a.r * 0.8 }); hitJolt(a, 24, 1, 0, 'hit'); const r1 = s.r + s.vr * 0.01; s.r = s.vr = 0; hitAt(a, { x: a.x, y: a.y - a.r * 0.8 }); hitJolt(a, 24, 1, 0, 'hit'); const r2 = s.r + s.vr * 0.01; HITAT.a = null;
        let mx = 0, mr = 0; for (let i = 0; i < 240; i++) { if (i % 3 === 0) { hitAt(a, { x: a.x, y: a.y + a.r * 0.8 }); hitJolt(a, 60, 1, 0, 'hit'); } hitStep(a, 1 / 60); mx = Math.max(mx, Math.hypot(s.x, s.y) / a.r); mr = Math.max(mr, Math.abs(s.r)); }
        out[t] = { now: +(J0.x / a.r).toFixed(3), peak: +(peak / a.r).toFixed(3), end, tw: [+r1.toFixed(3), +r2.toFixed(3)], mx: +mx.toFixed(2), mr: +mr.toFixed(2), fl: +fl.toFixed(3) };
      } return out; });
    const L = Object.values(M);
    check(L.every(m => m.now > 0.008) && M.skitter.now > 0.08, 'a hit moves the body along the shot on its own frame', M);
    check(M.brute.peak < M.skitter.peak * 0.5 && M.assessor.peak < M.bailiff.peak * 0.7, 'heavies give less than light units', V ? undefined : M);
    check(L.every(m => m.end < 45), 'and it is settled within 0.75 s', V ? undefined : M);
    check(L.every(m => m.tw[0] * m.tw[1] < 0), 'off-centre shots twist it, each side its own way', V ? undefined : M);
    check(L.every(m => m.mx < 0.8 && m.mr < 0.9), 'sustained heavy fire stays bounded', V ? undefined : M);
    const D = await page.evaluate(() => { const p = QLAB(), a = QBUG('charger', p.x + 400, p.y); QTICK(1); a.ang = Math.PI; a.flash = 0; const hp = a.hp, k = damageAlien(a, 20, 900, 0, false, 0), h = a.hs; return { k, lost: hp - a.hp, x: Math.abs(h.x) / a.r, bz: h.bz, fl: a.flash, v: a.vx }; });
    check(D.k === 'bounce' && !D.lost && D.bz === 1 && D.x < 0.01 && !D.fl, 'a shot that armour stops buzzes the plate: no shove, no flash', D);
    // balance: the same fight with the old knockback line and without flinch, limp and shove chain
    const B = await page.evaluate(() => {
      const keep = [hitKnock, hitPace, hitPushed, hitBump, hitJolt], fight = (t, fac, id, every, low) => {
        const p = QLAB(true, fac), a = QBUG(t, p.x + 620, p.y); if (low) { a.max = 1e7; a.hp = 1.5e6; } let near = null, stag = 0, x0 = a.x;
        for (let i = 0; i < 60 * 8; i++) { if (every && i % every === 0) QSHOT(a, id, i % 2 ? 0.3 : -0.3); a.atkT = 9; QTICK(1); if (a.stag > 0) stag++; const d = Math.hypot(a.x - p.x, a.y - p.y); if (near === null && d < 200) near = i / 60; if (near !== null) break; }
        return { t: near ?? 8, gone: Math.round(x0 - a.x), stag }; };
      const out = {};
      for (const [t, fac, id, every, low] of [['skitter', 'bugs', 'rifle', 7], ['skitter', 'bugs', 'smg', 5], ['skitter', 'bugs', 'dmr', 24], ['skitter', 'bugs', 'shotgun', 50], ['spewer', 'bugs', 'rifle', 7], ['brute', 'bugs', 'dmr', 24], ['brute', 'bugs', 'mg', 5], ['shear', 'tithe', 'rifle', 7], ['shear', 'tithe', 'dmr', 24], ['skitter', 'bugs', '', 0, 1], ['brute', 'bugs', '', 0, 1]]) {
        const now = fight(t, fac, id, every, low); hitKnock = (a, d, kx, ky, kb) => { hitState(a); a.vx += kx * kb; a.vy += ky * kb; }; hitPace = () => 1; hitPushed = () => false; hitBump = () => {}; const j = hitJolt; hitJolt = (a, d, x, y, k, s) => { const vx = a.vx, vy = a.vy; j(a, d, x, y, k, s); a.vx = vx; a.vy = vy; };
        const old = fight(t, fac, id, every, low); [hitKnock, hitPace, hitPushed, hitBump, hitJolt] = keep; out[t + ' ' + (id || 'limping')] = { now, old };
      } return out; });
    for (const [n, { now, old }] of Object.entries(B)) check(Math.abs(now.gone / now.t - old.gone / old.t) < 12 && now.stag / now.t <= old.stag / old.t * 1.1 + 1, n + ': closes in as fast as before, staggers no longer', { now, old });
    // crowds shot about on real maps: nobody ends in a rock, a cliff or off the map
    const S = await page.evaluate(() => { const res = [], keep = [hitKnock, hitBump];
      for (const [level, plain] of [[5], [3], [8], [5, 1], [8, 1]]) { [hitKnock, hitBump] = keep; if (plain) { hitKnock = (a, d, kx, ky, kb) => { a.vx += kx * kb; a.vy += ky * kb; }; hitBump = () => {}; } const p = QLAB(false, 'bugs', level), w = G.world, rk = w.rocks.slice().sort((a, b) => b.r - a.r)[3]; p.x = rk.x + rk.r + 260; p.y = rk.y; const A = [], c = w.h25 && w.h25.cliffs[0], kinds = ['skitter', 'spitter', 'hunter', 'brute', 'skitter'];
        for (let i = 0; i < 60; i++) { const o = i % 2 && c ? { x: c.x, y: c.y, r: c.R } : rk, an = i * 2.4, q = { x: o.x + Math.cos(an) * (o.r + 60 + i * 2), y: o.y + Math.sin(an) * (o.r + 60 + i * 2) }; const s = w.h25 ? h25Spot(q.x, q.y, 28) : q; if (rockHit(s.x, s.y, 26)) continue; A.push(QBUG(kinds[i % 5], s.x, s.y)); }
        QTICK(30); let rock = 0, cliff = 0, off = 0, jump = 0, bumps = 0, stay = 0, who = ''; const b0 = hitBump; hitBump = (a, b, x, y, d) => { const v = b.vx; b0(a, b, x, y, d); if (b.vx !== v) bumps++; };
        for (let f = 0; f < 300; f++) { for (let i = f % 6; i < A.length; i += 6) { const a = A[i], o = i % 2 && c ? c : rk; damageAlien(a, 40, (o.x - a.x) * 9, (o.y - a.y) * 9, false, 9); } // always shoved into the obstacle
          for (const a of A) { a.px = a.x; a.py = a.y; } QTICK(1);
          for (const a of A) { if (a.state) continue; const d = Math.hypot(a.x - a.px, a.y - a.py); jump = Math.max(jump, d); if (rocksAt(a.x, a.y).some(q => Math.hypot(a.x - q.x, a.y - q.y) < q.r * 0.95 + a.r * 0.4)) rock++; if (w.h25 && !h25Over(a) && h25Cliff(a.x, a.y)) { cliff++; a.inC = (a.inC || 0) + 1; stay = Math.max(stay, a.inC); if (stay === a.inC) who = a.type; } else a.inC = 0; if (a.x < 0 || a.y < 0 || a.x > w.W || a.y > w.H || !Number.isFinite(a.x + a.y)) off++; } }
        hitBump = b0; res.push({ level, plain, stay, who, n: A.length, rock, cliff, off, jump: Math.round(jump), bumps }); }
      [hitKnock, hitBump] = keep; return res; });
    check(S.every(s => s.plain || s.n > 30 && !s.off && s.rock < 4 && s.stay < 12 && s.cliff < 20 && s.bumps > 0), 'shoved crowds stay out of rocks and cliffs', S);
    const C = await page.evaluate(() => { const p = QLAB(); const A = []; for (let i = 0; i < 80; i++) { const a = QBUG(['skitter', 'hunter', 'brute', 'spitter'][i % 4], p.x + 500 + (i % 10) * 45, p.y + ((i / 10 | 0) - 4) * 45); a.hp = a.max * (i % 2 ? 0.1 : 1); hitState(a); A.push(a); }
      const J = JOLT; let best = 1e9; for (let r = 0; r < 12; r++) { const t0 = performance.now(); for (let k = 0; k < 50; k++) { G.t += 1 / 60; HITS.fx = 0; HITS.ft = G.t; for (const a of A) { hitJolt(a, 20, 1, 0, 'hit'); hitStep(a, 1 / 60); hitPace(a, 100, 1 / 60); hitPose(a, a.r, J); hitPose(a, a.r, J); } } best = Math.min(best, (performance.now() - t0) / 50); }
      return +best.toFixed(3); });
    check(C < 0.3, '80 enemies, all being hit every step: well under 0.3 ms', C);
  }
  const Y = await page.evaluate(() => { window.__25d = true; const p = QLAB(), a = QBUG('skitter', p.x + 300, p.y); let far = 0; a.ang = Math.PI - 0.1; G.t += 1; sw25State(a, SWT.skitter, a.r); a.ang = -Math.PI + 0.1;
    for (let i = 0; i < 30; i++) { G.t += 1 / 60; const S = sw25State(a, SWT.skitter, a.r); far = Math.max(far, Math.abs(angDiff(S.yaw, Math.PI))); } return +far.toFixed(2); });
  check(Y < 0.15, '2.5D: a bug whose heading crosses 180 degrees turns the short way', Y);
  const T = await page.evaluate(() => { window.__25d = false; const p = QLAB(), a = QBUG('skitter', p.x + 300, p.y); damageAlien(a, 24, 900, 0, false, 9); const f1 = a.flash; for (let i = 0; i < 6; i++) damageAlien(a, 24, 900, 0, false, 9); a.flash = 0; damageAlien(a, 24, 900, 0, false, 9); const f8 = a.flash; SAVE.acc.flash = 0; const b = QBUG('skitter', p.x + 300, p.y + 90); damageAlien(b, 24, 900, 0, false, 9); const f0 = b.flash; SAVE.acc.flash = 1; return { f1, f8, f0 }; });
  check(T.f8 < T.f1 * 0.6 && T.f0 < T.f1 * 0.6, 'automatic fire shimmers instead of strobing, and the flash setting dims it', T);
} finally { await g.close(); }
if (bad) { console.error(bad + ' failed'); process.exit(1); } console.log('all good');
