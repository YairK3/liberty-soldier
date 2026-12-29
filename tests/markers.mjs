// Every [E] prompt and name plate shows up in both views, markers stay off the HUD panels and glide. node tests/markers.mjs [out-dir for stills] [case,...]
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { game } from './harness.mjs';
const out = process.argv[2]; if (out) await mkdir(out, { recursive: true });
const fx = await game({ freeze: true, seed: 47, viewport: { width: 1280, height: 720 }, init: `localStorage.setItem('hive_drop_v1', JSON.stringify({ level: 8, best: 14, diffSet: true, tutDone: true, difficulty: 1 })); localStorage.setItem('liberty.guide.seen', '1');` });
await fx.page.close();
// [mission: level or main objective, name, setup in the page, what must be on screen]
const CASES = [
  [1, 'uplink', () => { const t = G.world.terminals[0]; at(t.x + 10, t.y + 40); }, 'ACTIVATE UPLINK', 1],
  [1, 'cache', () => { const c = G.world.caches[0]; at(c.x + 10, c.y + 26); }, 'OPEN CACHE', 1],
  [1, 'pod', () => { const p = G.player; p.weapons[1] = makeWeapon('mg'); at(p.x, p.y); G.pods.push({ kind: 'weapon', weap: makeWeapon('gl'), x: p.x + 14, y: p.y + 10, fall: 0, landed: true, used: false, life: 0 }); }, 'SWAP', 1],
  [1, 'gear', () => { const p = G.player; p.pack = makePack('jump'); at(p.x, p.y); G.pods.push({ kind: 'pack', pack: makePack('dog'), recovery: true, x: p.x + 14, y: p.y + 10, fall: 0, landed: true, used: false, life: 0 }); }, 'GUARD DOG|DOG', 1],
  [1, 'walker', () => { const p = G.player; spawnWalker(p.x + 40, p.y); at(p.x, p.y); }, 'BOARD', 1],
  [1, 'rover', () => { const p = G.player; spawnRover(p.x + 40, p.y); at(p.x, p.y); }, 'DRIVE', 1],
  [1, 'gun', () => { const p = G.player; spawnEmplace('hmgnest', p.x + 40, p.y, 0); at(p.x, p.y); }, 'MAN IT', 1],
  [8, 'mast', () => { const q = poi('mast'); at(q.x + 10, q.y + 50); }, 'POWER THE MAST', 1],
  [8, 'vault', () => { const q = poi('vault'); G.poiScan = true; at(q.x, q.y + 74); }, 'ENTER THE CODE', 1],
  [8, 'sealed', () => { const q = poi('vault'); G.poiScan = false; at(q.x, q.y + 74); }, 'USE EXPLOSIVES'],
  [9, 'battery', () => { const q = poi('battery'); at(q.x, q.y + 90); }, 'GUN BATTERY 0/3'],
  [8, 'fort', () => { const q = site('fort'); at(q.x, q.y + 34); }, 'OPEN THE CRATE', 1],
  [8, 'mortar', () => { const q = site('mortar'); at(q.x, q.y + OUT_DEF.mortar.solid + 26); }, 'PLANT CHARGE', 1],
  [8, 'watch', () => { const q = site('watch'); at(q.con.x, q.con.y + 14); }, 'HACK THE CONSOLE', 1],
  ['wreck', 'wreck', () => { const q = poi('wreck'); at(q.x, q.y + 60); }, 'SEARCH THE WRECK', 1],
  ['post', 'post', () => { const q = G.world.post; at(q.x, q.y + 24); }, 'PLANT LISTENING POST', 1],
  ['cells', 'relay', () => { const g = G.world.gen; at(g.x, g.y + 90); }, 'WARDEN RELAY 0/3'],
  ['cells', 'core', () => { const c = G.world.cells[0]; at(c.x + 150, c.y); }, 'WARDEN CORE'],
  ['evac', 'shelter', () => { const c = G.world.evac.con; at(c.x, c.y + 26); }, 'OPEN THE SHELTER', 1],
  ['demo', 'heart', () => { const h = G.world.heart; at(h.x, h.y + h.r + 150); }, 'BROOD HEART'],
  ['demo', 'charge', () => { const p = G.player; at(p.x, p.y); chargeLand(p.x + 20, p.y); }, 'ARM THE CHARGE', 1],
  ['erad', 'crate', () => { const k = G.world.camp.crate; at(k.x, k.y + 30); }, 'RESUPPLY|CAMP CRATE'],
  ['sabotage', 'fuse', () => { const o = G.world.sabotage.nodes[1]; at(o.x, o.y + 40); }, 'UNSEEN', 1],
  [1, 'pad', () => { __g.win(); const e = G.world.extract; at(e.term.x + 10, e.term.y + 30); }, 'CALL EXTRACTION'],
];
const only = process.argv[3] && process.argv[3].split(','), bad = [];
for (const view of ['25d', 'top']) {
  const page = await fx.open(view === '25d' ? '?view=25d&canvas2d' : '?canvas2d');
  await page.evaluate(() => {
    window.poi = k => G.world.pois.find(q => q.k === k); window.site = k => G.world.outposts.find(q => q.k === k);
    window.at = (x, y) => { G.player.x = x; G.player.y = y; };
    window.levelFor = m => { for (let L = 2; L < 60; L++) if (m === 'post' || m === 'wreck' ? (m === 'post' ? genWorld(L).post : genWorld(L).pois.some(q => q.k === 'wreck')) : mainFor(L) === m) return L; return 0; };
    window.settle = n => { const p = G.player; for (let i = 0; i < n; i++) { G.aliens.length = 0; p.hp = 100; const x = p.x, y = p.y; simulationStep(); p.x = x; p.y = y; camFollow(1 / 60); } };
    window.shots = async n => { for (let i = 0; i < n; i++) { MRK.at = performance.now() - 40; updateHUD(1 / 60); draw(1 / 60); await new Promise(r => setTimeout(r, 30)); } };
  });
  let cur = null;
  for (const [mission, name, fn, want, use] of CASES) {
    if (only && !only.includes(name)) continue;
    if (mission !== cur) {
      cur = mission;
      const lvl = await page.evaluate(async m => {
        const L = typeof m === 'number' ? m : levelFor(m); if (!L) return 0; SAVE.level = L; SAVE.best = 60; document.querySelectorAll('dialog').forEach(d => d.close()); startMission(L); G.wantTut = false; deploy();
        for (let i = 0; i < 200 && typeof dropWaiting === 'function' && dropWaiting(G.world, 0.05); i++) await new Promise(r => setTimeout(r, 50));
        G.intro = null; G.player.dropT = 0; settle(20); return L;
      }, mission);
      if (!lvl) { bad.push(view + ' ' + name + ': no such mission'); continue; }
    }
    const r = await page.evaluate(async src => {
      try { (0, eval)('(' + src + ')')(); } catch (e) { return { err: e.message }; }
      settle(90); await shots(4); settle(4); await shots(10);
      return { txt: WL.near.map(q => q.txt), panels: MRK.list.filter(t => t.mode === 1 && t.a > 0.9 && t !== MRK.prim && navCovered(t.px - t.R, t.py - t.R, t.px + t.R, t.py + t.R)).map(t => t.kind), prim: MRK.prim && MRK.prim.name };
    }, fn.toString());
    if (out) await writeFile(out + '/' + view + '-' + name + '.jpg', await page.screenshot({ type: 'jpeg', quality: 80 }));
    const hit = !r.err && r.txt.find(t => new RegExp(want).test(t) && (!use || t.includes('[')));
    console.log(view, name, hit ? 'ok' : 'MISSING ' + JSON.stringify(r), r.prim || ''); if (!hit) bad.push(view + ' ' + name);
    if (r.panels && r.panels.length) { bad.push(view + ' ' + name + ': under a panel: ' + r.panels); console.log('  under a panel', r.panels); }
  }
  // walking a long curve: no marker may jump
  const m = await page.evaluate(() => {
    startMission(5); G.wantTut = false; deploy(); G.intro = null; const p = G.player; p.dropT = 0; const real = performance.now; let T = real.call(performance), pops = 0, seen = 0, worst = 0, flips = 0, prev = null, cost = 0; const last = new Map(); performance.now = () => T;
    for (let i = 0; i < 900; i++) {
      T += 1000 / 60; p.hp = 100; const a = i / 180; p.x = 900 + i * 2; p.y = 2200 - i + 120 * Math.sin(a * 3); G.aliens.length = 0; simulationStep(); camFollow(1 / 60);
      const c = real.call(performance); drawMarkers(); cost += real.call(performance) - c;
      if (MRK.prim !== prev) { flips++; prev = MRK.prim; }
      for (const t of MRK.list) { const x = t.px + t.ox, y = t.py + t.oy, q = last.get(t); if (q && q[2] > 0.1 && t.a > 0.1) { seen++; const d = Math.hypot(x - q[0], y - q[1]); worst = Math.max(worst, d); if (d > 60) pops++; } last.set(t, [x, y, t.a]); }
    }
    performance.now = real; return { seen, pops, worst: Math.round(worst), flips, ms: +(cost / 900).toFixed(3) };
  });
  console.log(view, 'walk', JSON.stringify(m)); if (m.pops > 5 || !m.seen) bad.push(view + ' markers jump ' + JSON.stringify(m)); if (m.flips > 8) bad.push(view + ' target flips ' + m.flips);
  const hid = await page.evaluate(() => { HUD.kills = 0; HUD.streak = 5; HUD.streakT = 2; G.kills = 4; streakHud(1 / 60); const a = document.getElementById('streak'), q = a.getBoundingClientRect(), w = document.getElementById('wpn').getBoundingClientRect(); return !q.height || q.bottom > w.top || q.left < 0; });
  if (hid) bad.push(view + ' the kill streak covers the health bar or leaves the screen');
  await page.close();
}
await fx.close();
assert.deepEqual(bad, []);
console.log('markers ok');
