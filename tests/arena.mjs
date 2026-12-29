// The boss arenas (06f-arena.js): placement on every boss world of sectors 1-5, the way in, and both machines against their boss,
// in the top-down and the 2.5D view. Fails on any page or console error.
//   node tests/arena.mjs                                  checks
//   node tests/arena.mjs shots <dir> [webgl] [11,12] [top,25d]   1600x900 pictures: asleep, close, in use, after
import { game } from './harness.mjs';
import { mkdir } from 'node:fs/promises';
const shots = process.argv[2] === 'shots', dir = process.argv[3], gl = process.argv.includes('webgl'), arg = re => process.argv.slice(4).find(a => re.test(a));
const LV = (arg(/^\d/) || '11,12').split(',').map(Number), VIEWS = (arg(/^(top|25d)/) || 'top,25d').split(',');
if (shots) await mkdir(dir, { recursive: true });
let bad = 0; const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) bad++; }, cons = [];
const t = await game({ freeze: true, viewport: shots ? { width: 1600, height: 900 } : { width: 1280, height: 720 }, init: () => {
  localStorage.setItem('liberty.guide.seen', '1'); localStorage.setItem('hive_drop_v1', JSON.stringify({ level: 12, best: 12, tutDone: true, diffSet: true })); } });
await t.page.close();

async function mission(view, L) {
  const p = await t.open('?' + [view === '25d' ? 'view=25d' : 'view=top', gl ? 'webgl' : ''].filter(Boolean).join('&'));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) cons.push(view + L + ': ' + m.text()); });
  await p.evaluate(L => {
    Math.random = mulberry32(25); G.wantTut = false; SAVE.gfx = 'high'; SAVE.level = L; startMission(L); showStart(true); deploy(); G.intro = null; G.player.dropT = 0; __g.god();
    window.__steps = n => { for (let i = 0; i < n; i++) { simulationStep(); camFollow(STEP); G.shake = 0; for (const l of LIGHTS) l.life -= STEP; } };
    window.__at = (x, y) => { const p = G.player; p.x = x; p.y = y; p.vx = p.vy = 0; G.cam.x = x; G.cam.y = y; p.hp = 100; };
    window.__calm = () => { for (const a of G.aliens) if (!a.colo) a.hp = 0; G.aliens = G.aliens.filter(a => a.colo); buildAlienGrid(); };
  }, L);
  await p.waitForFunction(() => { draw(1 / 60); const A = G.world.arena, L = arenaFiles(G.world); return ARART.at && L.every(n => pimg(n)); }, null, { timeout: 60000, polling: 300 }).catch(() => check(false, `${view} ${L}: the art loads`));
  return p;
}
const placement = p => p.evaluate(() => { const out = [];
  for (let L = 1; L <= 60; L++) { const w = genWorld(L), boss = campBoss(L); if (!!w.arena !== !!boss) { out.push(L + ': arena ' + !!w.arena); continue; } if (!boss) continue;
    G.world = w; const A = w.arena, d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), no = s => out.push(L + ': ' + s), all = A.stones.concat(A.items, A.lows);
    if (Math.min(A.x, A.y, w.W - A.x, w.H - A.y) < 800) no('edge'); if (d(A, w.start) < 1300) no('start'); if (d(A, w.extract) < A.R + 150) no('pad'); if (w.den.x !== A.x || w.colo.x !== A.x) no('den');
    if (A.stones.length < 5 || A.stones.length > 7) no('stones'); if (w.caches.filter(c => d(c, A) < A.R).length < 3) no('caches');
    for (const r of w.rocks) if (d(r, A) < A.R + r.r) no('rock'); for (const n of w.nests) if (d(n, A) < A.R + 100) no('nest'); for (const q of w.pois.concat(w.outposts)) if (d(q, A) < A.R + 60) no('site ' + q.k); for (const q of w.terr) if (d(q, A) < A.R) no('mud');
    for (const a of all) for (const b of all) if (a !== b && d(a, b) - a.r - b.r < 108) no('gap ' + (d(a, b) - a.r - b.r | 0));
    const reach = footRoutes(w); for (const q of [{ x: A.x, y: A.y, k: 'den' }].concat(A.items, w.nests, w.pois)) { const r = reach(q, 80); if (!(r && r.length)) no('no way to ' + (q.k || 'nest')); }
    if (w.h25) for (let a = 0; a < TAU; a += 0.1) for (let r = 0; r < A.R; r += 30) if (Math.abs(h25At(A.x + Math.cos(a) * r, A.y + Math.sin(a) * r)) > 0.5) { no('not level'); a = 9; break; }
  } return [...new Set(out)]; });

try {
  for (const view of VIEWS) for (const L of LV) {
    const p = await mission(view, L), tag = `${view} ${L}`, snap = async n => { if (shots) { await p.evaluate(() => { for (let i = 0; i < 80; i++) draw(1 / 600); document.querySelectorAll('#msgs > *').forEach(e => e.remove()); }); await p.waitForTimeout(2200); await p.evaluate(() => { for (let i = 0; i < 6; i++) draw(1 / 60); updateHUD(0.1); }); await p.screenshot({ path: `${dir}/${L}-${view}${gl ? '-gl' : ''}-${n}.png` }); } };
    if (L === 11) {
      await p.evaluate(() => { __calm(); const A = G.world.arena, q = A.items[0]; __at(A.x + 60, A.y + 150); G.colossi[0].awake || 0; }); await snap('asleep');
      await p.evaluate(() => { const A = G.world.arena, q = A.items[0]; __at(q.x + 28, q.y + 46); window.__q = q; }); await snap('thumper');
      const r = await p.evaluate(() => { const q = __q, B = G.colossi[0], P = G.player; const used = arenaInteract(P), away = Math.atan2(q.y - G.world.arena.y, q.x - G.world.arena.x);
        const A = G.world.arena; P.x = A.x - Math.cos(away) * 120; P.y = A.y - Math.sin(away) * 120; const u0 = q.uses; let lured = 0, t = 0; __steps(66); window.__used = used;
        return { used, on: q.on, awake: B.awake }; }); check(r.used && r.on > 0 && r.awake, `${tag}: E starts the thumper and wakes the worm`);
      await p.evaluate(() => { __at(__q.x + 40, __q.y + 150); __steps(4); }); await snap('pounding');
      const s = await p.evaluate(() => { const q = __q, B = G.colossi[0]; let lured = 0, runs = 0; for (let i = 0; i < 60 * 90 && !q.uses; i++) { if (B.lureQ && q.on > 0) lured = 1; if (!(q.on > 0) && q.cd <= 0) { G.player.x = q.x + 30; G.player.y = q.y + 40; arenaInteract(G.player); runs++; } const A = G.world.arena; G.player.x = A.x; G.player.y = A.y; G.player.hp = 100; __calm(); __steps(1); }
        return { lured, runs, uses: q.uses, stag: B.stag, why: B.stagWhy, cd: q.cd, t: G.clock }; });
      check(s.lured && s.uses === 1 && s.stag > 4 && s.why === 'Thumper hit' && s.cd > 60, `${tag}: the worm goes for it and is staggered ${JSON.stringify(s)}`);
      await p.evaluate(() => { const B = G.colossi[0]; __at(__q.x + 60, __q.y + 170); __steps(8); }); await snap('staggered');
      const e = await p.evaluate(() => { const q = __q, A = G.world.arena; q.cd = 0; q.uses = 1; q.on = 3; const B = G.colossi[0]; B.stag = 0; B.stagCd = 0; B.phaseT = 0; thumperBurst(A, q, B); G.player.x = q.x + 30; G.player.y = q.y + 40; const u = arenaInteract(G.player); for (const s of A.stones.slice(0, 3)) arenaFell(A, s, A.x, A.y); __steps(16); return { dead: q.dead, on: q.on, u, grid: G.world.grid.some(c => c.includes(A.stones[0])), keep: G.world.grid.some(c => c.includes(A.stones[4])) }; });
      check(e.dead && !(e.on > 0) && !e.grid && e.keep, `${tag}: burnt out after two hits, fallen stones no longer block ${JSON.stringify(e)}`); await snap('falling');
      await p.evaluate(() => { __steps(60); const s = G.world.arena.stones[1]; __at(s.x + 40, s.y + 90); }); await snap('fallen');
    } else {
      await p.evaluate(() => { __calm(); const A = G.world.arena; __at(A.x + 60, A.y + 170); }); await snap('asleep');
      await p.evaluate(() => { const A = G.world.arena, q = A.items[1]; __at(q.x - 40, q.y + 70); window.__q = q; }); await snap('tank');
      const r = await p.evaluate(() => { const A = G.world.arena, q = __q, B = G.colossi[0]; if (!B.awake) coloWake(B); __steps(150); B.phaseT = 0; B.stagCd = 0; B.stag = 0; const a = Math.atan2(A.y - q.y, A.x - q.x); B.x = q.x + Math.cos(a) * 150; B.y = q.y + Math.sin(a) * 150;
        G.player.x = q.x + 60; G.player.y = q.y + 150; let n = 0; while (!q.dead && n < 40) { fireBullet(q.x, q.y + 60, -Math.PI / 2, 900, 30, 0, 1); n++; updateBullets(0.05); updateBullets(0.05); updateBullets(0.05); } return { n, dead: q.dead, stag: B.stag, why: B.stagWhy, brittle: B.brittle }; }).catch(e => ({ err: String(e) }));
      check(r.dead && r.n > 3 && r.stag > 4 && r.brittle > 9, `${tag}: shots burst the tank, the boss is staggered and brittle ${JSON.stringify(r)}`);
      const c = await p.evaluate(() => { const q = __q; __at(q.x + 40, q.y + 60); __steps(20); const chill = G.player.chillT; __at(q.x + 40, q.y + 170); __steps(4); return { chill, b: G.colossi[0].brittle }; });
      check(c.chill > 1 && c.b < 10 && c.b > 8, `${tag}: the cloud chills the soldier, brittle runs down ${JSON.stringify(c)}`); await snap('burst');
      const e = await p.evaluate(() => { const A = G.world.arena, q = A.items[0], B = G.colossi[0]; B.x = A.x; B.y = A.y; B.stag = 0; B.stagCd = 99; B.brittle = 0; explode(q.x + 30, q.y, 70, 400, true); const far = B.brittle; for (const s of A.stones.slice(0, 3)) arenaFell(A, s, A.x, A.y); __steps(16); return { dead: q.dead, far }; });
      check(e.dead && !(e.far > 0), `${tag}: a blast bursts a tank, too far from the boss does nothing ${JSON.stringify(e)}`); await snap('falling');
      await p.evaluate(() => { __steps(60); const s = G.world.arena.stones[1]; __at(s.x + 40, s.y + 90); }); await snap('fallen');
    }
    const k = await p.evaluate(() => { const A = G.world.arena, q = A.items.find(i => i.k === 'rack'), P = G.player; __at(q.x + 20, q.y + 42); P.nades = 0; P.weapons[0].mags = 0; const u = arenaInteract(P); return u && P.nades > 0 && P.weapons[0].mags > 0 && q.cd > 50; }); check(k, `${tag}: the rack refills you`); await snap('rack');
    const f = await p.evaluate(() => { startMission(3); const o = arenaFiles(G.world).length; draw(1 / 60); return o; }); check(f === 0 && !cons.length, `${tag}: no arena art on other missions, no console errors ${cons.join(' | ').slice(0, 300)}`);
    if (!shots && L === LV[0]) { const b = await placement(p); check(!b.length, `${view}: arenas of sectors 1-5 ${b.slice(0, 8).join(', ')}`); }
    await p.close();
  }
} catch (e) { bad++; console.error(e); }
await t.close(); console.log(bad ? bad + ' failed' : 'arena ok'); process.exit(bad ? 1 : 0);
