// How does the Swarm come at the soldier? Drops the same packs on him in a quiet arena, steps the game itself and measures it.
//   node tools/swarm-ai/measure.mjs [out.png] [--runs=6] [--diff=1] [--d25] [--level=5] [--off] [--root=dir] [--pack=mixed|skitters|hunters|heavies|spitters] [--man=stand|kite]
// Prints, per pack and way of playing: sectors = how many of the 8 directions round him hold an enemy within 320 (mean while any is),
// gap = widest open angle, behind = share of damage from outside his 120 degree view, per s = HP lost per second, leap pairs = share of
// hunter leaps with another one inside a second from 50+ degrees away, time = seconds until the pack is dead (60 at most).
// The picture shows one run per row: paths round the soldier, and the angle of every unit over time (x) coloured by type; red = he is hit.
import { game } from '../../tests/harness.mjs';
import { writeFile } from 'node:fs/promises';
const args = process.argv.slice(2), opt = (k, d) => (args.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1] || d, has = k => args.includes('--' + k);
const PACKS = {
  mixed: { skitter: 8, hunter: 3, spitter: 3, brute: 1, charger: 1, spewer: 1 }, skitters: { skitter: 14 }, hunters: { hunter: 4 },
  heavies: { brute: 1, charger: 2, skitter: 6 }, spitters: { spitter: 4, spewer: 1, skitter: 4 },
};
const out = args.find(a => a.endsWith('.png')), packs = opt('pack') ? [opt('pack')] : Object.keys(PACKS), men = opt('man') ? [opt('man')] : ['stand', 'kite'];
const g = await game({ freeze: true, root: opt('root'), init: `localStorage.setItem('hive_drop_v1', JSON.stringify({ level: 5, best: 5, wins: 4, difficulty: ${+opt('diff', 1)}, diffSet: true, tutDone: true })); ${has('d25') ? 'window.__25d = true;' : ''}` });
const p = g.page;
if (has('off')) await p.evaluate(() => { window.tactSteer = () => false; window.tactTick = () => {}; SPECIALS.swarm.tick = () => {}; }); // every bug on its own, to compare with
await p.evaluate(() => {
  window.arena = (pack, man, seed, level) => {
    let s = seed * 7919 + 13; Math.random = () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; };
    window.__faction = 'bugs'; startMission(level); G.state = 'play'; G.intro = null; G.aliens.length = 0; G.patrols && (G.patrols.length = 0);
    const P = G.player, w = G.world; P.dropT = 0; P.climbT = 0;
    // an open spot: the soldier in the middle, the pack 460 away
    let bx = w.start.x, by = w.start.y, bs = 1e9; for (let i = 0; i < 400; i++) { const x = rand(700, w.W - 700), y = rand(700, w.H - 700); let c = w.nests.some(n => d2(n.x, n.y, x, y) < 700 * 700) ? 50 : 0; for (let k = 0; k < 24; k++) for (const r of [120, 260, 400]) if (!freeSpot(x + Math.cos(k / 24 * TAU) * r, y + Math.sin(k / 24 * TAU) * r, 20) || (w.h25 && h25Clr(x + Math.cos(k / 24 * TAU) * r, y + Math.sin(k / 24 * TAU) * r) < 20)) c++; if (c < bs) { bs = c; bx = x; by = y; } }
    if (window.tactStart) tactStart(); specialsStart(); P.x = bx; P.y = by; P.vx = P.vy = 0; G.cam.x = bx; G.cam.y = by; const a0 = Math.random() * TAU;
    buildAlienGrid();
    for (const t in pack) for (let i = 0; i < pack[t]; i++) { const A = a0 + rand(-0.35, 0.35), R = rand(420, 540); const a = spawnAlien(t, bx + Math.cos(A) * R, by + Math.sin(A) * R, true, true); if (a) { a.emerge = 0; a.id = t; a.spotted = false; } }
    P.ang = a0; const units = G.aliens.slice(), tr = units.map(a => ({ t: a.type, p: [] })), hits = [], leaps = [], R = { sec: 0, gap: 0, n: 0, dmg: 0, back: 0 };
    const hurt = window.hurtPlayer; window.hurtPlayer = function (d, q, sx, sy) { const h = P.hp; const r = hurt.apply(this, arguments), l = Math.max(0, h - P.hp); if (l > 0) { R.dmg += l; const b = sx != null && Math.abs(angDiff(P.ang, Math.atan2(sy - P.y, sx - P.x))) > Math.PI / 3; if (b) R.back += l; hits.push([T, sx == null ? 0 : angDiff(a0, Math.atan2(sy - P.y, sx - P.x)), b ? 1 : 0]); P.hp = 100; P.dead = false; P.bleed = 0; P.ragT = 0; } return r; };
    let T = 0; const st = new Map(), dt = 1 / 30;
    for (let f = 0; f < 1800 && G.aliens.some(a => a.hp > 0); f++) {
      T = f * dt; G.t += dt; G.time = (G.time || 0) + dt; for (const k in keys) keys[k] = false;
      let foe = null, fd = 1e9; for (const a of G.aliens) { if (a.hp <= 0 || a.under) continue; const d = Math.hypot(a.x - P.x, a.y - P.y) * (Math.abs(angDiff(P.ang, Math.atan2(a.y - P.y, a.x - P.x))) > 1.4 ? 1.8 : 1); if (d < fd && d < 420 && lineOfSight(P.x, P.y, a.x, a.y)) { fd = d; foe = a; } }
      const tx = foe ? foe.x : P.x + Math.cos(a0) * 200, ty = foe ? foe.y : P.y + Math.sin(a0) * 200;
      mouse.sx = w2sx(tx); mouse.sy = w2sy(ty, groundZ(tx, ty) + V25.AIM_Z); mouse.down = !!foe; const wp = curWeapon(); if (wp.mags < 2) wp.mags = 4;
      if (wp.ammo <= 0 && P.reloadT <= 0) startReload();
      if (man === 'kite' && foe) { const ex = P.x - foe.x, ey = P.y - foe.y, el = Math.hypot(ex, ey), cx = bx - P.x, cy = by - P.y, mx = ex / el + cx / 260 - ey / el * 0.6, my = ey / el + cy / 260 + ex / el * 0.6; if (mx > 0.3) keys.KeyD = true; if (mx < -0.3) keys.KeyA = true; if (my > 0.3) keys.KeyS = true; if (my < -0.3) keys.KeyW = true; }
      buildAlienGrid(); updatePlayer(dt); updateAliens(dt); buildAlienGrid(); updateBullets(dt); updateCallins(dt); updateEffects(dt); tactTick(dt); specialsTick(dt); G.shake = 0; G.stop = 0;
      G.cam.x = P.x; G.cam.y = P.y; G.cam.z = groundZ(P.x, P.y);
      for (let i = 0; i < units.length; i++) { const a = units[i]; if (a.hp <= 0) continue; if (a.type === 'hunter' && a.state === 2 && st.get(a) !== 2) leaps.push([T, Math.atan2(a.y - P.y, a.x - P.x)]); st.set(a, a.state); if (f % 5 === 0) tr[i].p.push([T, a.x - P.x, a.y - P.y, angDiff(a0, Math.atan2(a.y - P.y, a.x - P.x)), a.state]); }
      if (f % 5 === 0) { const A = []; for (const a of G.aliens) if (a.hp > 0 && Math.hypot(a.x - P.x, a.y - P.y) < 320) A.push(Math.atan2(a.y - P.y, a.x - P.x)); if (A.length > 2) { A.sort((x, y) => x - y); let gp = A[0] + TAU - A[A.length - 1]; for (let i = 1; i < A.length; i++) gp = Math.max(gp, A[i] - A[i - 1]); R.n++; R.gap += gp; R.sec += new Set(A.map(x => Math.floor((x + Math.PI) / TAU * 8) % 8)).size; } }
    }
    window.hurtPlayer = hurt;
    R.pairs = leaps.filter((l, i) => leaps.some((m, j) => j !== i && Math.abs(l[0] - m[0]) < 1 && Math.abs(angDiff(l[1], m[1])) > 0.87)).length; R.leaps = leaps.length; R.T = T; R.tr = tr; R.hits = hits; R.left = G.aliens.length; return R;
  };
  window.plot = rows => {
    const c = document.createElement('canvas'), H = 230; c.width = 1000; c.height = rows.length * H; const x = c.getContext('2d'), col = { skitter: '#e8a030', hunter: '#ff5a48', spitter: '#7fd84a', brute: '#c79bff', charger: '#5fb4ff', spewer: '#37c8a0' };
    x.fillStyle = '#12161c'; x.fillRect(0, 0, c.width, c.height); x.font = '13px sans-serif';
    rows.forEach((r, k) => { const y0 = k * H; x.save(); x.translate(115, y0 + 122); x.strokeStyle = '#33404d'; for (const q of [130, 320, 520]) { x.beginPath(); x.arc(0, 0, q * 0.19, 0, 7); x.stroke(); } for (const t of r.R.tr) { x.strokeStyle = col[t.t]; x.globalAlpha = 0.6; x.beginPath(); for (const q of t.p) x.lineTo(q[1] * 0.19, q[2] * 0.19); x.stroke(); } x.restore();
      const X = t => 250 + t * 12, Y = a => y0 + 122 - a / Math.PI * 95; x.globalAlpha = 1; x.strokeStyle = '#33404d'; for (const a of [-Math.PI, 0, Math.PI]) { x.beginPath(); x.moveTo(250, Y(a)); x.lineTo(990, Y(a)); x.stroke(); }
      for (const t of r.R.tr) for (const q of t.p) { x.fillStyle = col[t.t]; x.globalAlpha = Math.hypot(q[1], q[2]) < 320 ? 0.9 : 0.25; x.fillRect(X(q[0]), Y(q[3]), 2, q[4] ? 5 : 2); } x.globalAlpha = 1;
      for (const h of r.R.hits) { x.fillStyle = '#ff2020'; x.fillRect(X(h[0]) - 1, y0 + 18, 2, h[2] ? 10 : 5); } x.fillStyle = '#dfe6ee'; x.fillText(r.name + '   ' + r.line, 8, y0 + 13); });
    return c.toDataURL('image/png').split(',')[1];
  };
});
const rows = [];
for (const k of packs) for (const m of men) {
  const S = await p.evaluate(([pack, man, runs, level]) => { const L = []; for (let i = 0; i < runs; i++) L.push(arena(pack, man, i + 1, level)); const s = f => L.reduce((a, r) => a + f(r), 0), n = s(r => r.n) || 1; return { sec: s(r => r.sec) / n, gap: s(r => r.gap) / n * 57.3, back: s(r => r.back) / (s(r => r.dmg) || 1), ps: s(r => r.dmg) / s(r => r.T), dmg: s(r => r.dmg) / runs, leaps: s(r => r.leaps), pairs: s(r => r.pairs), T: s(r => r.T) / runs, left: s(r => r.left), R: L[0] }; }, [PACKS[k], m, +opt('runs', 6), +opt('level', 5)]);
  const line = `sectors ${S.sec.toFixed(1)}  gap ${S.gap.toFixed(0)}  behind ${(S.back * 100).toFixed(0)}%  per s ${S.ps.toFixed(1)}  damage ${S.dmg.toFixed(0)}  leap pairs ${S.leaps ? (S.pairs / S.leaps * 100).toFixed(0) + '% of ' + S.leaps : '-'}  time ${S.T.toFixed(0)}  left ${S.left}`;
  console.log((k + ' / ' + m).padEnd(18), line); rows.push({ name: k + ' / ' + m, line, R: S.R });
}
if (out) await writeFile(out, Buffer.from(await p.evaluate(r => plot(r), rows), 'base64'));
await g.close();
