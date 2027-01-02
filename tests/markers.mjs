// Where to go (09c-markers) and the maps (09c-maps): the one target is the right next step in every mission, it doesn't flip or jump while you walk,
// badges stay off the HUD panels, both maps show the same target, and the [E] prompts come up. node tests/markers.mjs [out-dir for stills] [case,...]
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { game } from './harness.mjs';
const out = process.argv[2]; if (out) await mkdir(out, { recursive: true });
const fx = await game({ freeze: true, seed: 47, viewport: { width: 1280, height: 720 }, init: `localStorage.setItem('hive_drop_v1', JSON.stringify({ level: 8, best: 14, diffSet: true, tutDone: true, difficulty: 1 })); localStorage.setItem('liberty.guide.seen', '1');` });
await fx.page.close();
// [mission of the campaign, name, setup in the page (returns where the target must be), the step it must be]
const STEPS = [
  [1, 'uplinks', () => near(G.world.terminals), 'uplink'],
  [1, 'uplink under way', () => { const L = [...G.world.terminals].sort((a, b) => dist(b) - dist(a)); L[0].unlocked = true; return L[0]; }, 'uplink'],
  [1, 'nests', () => { for (const t of G.world.terminals) t.done = true; return near(G.world.nests); }, 'nest'],
  [1, 'call', () => { __g.win(); return G.world.extract.term; }, 'call'],
  [2, 'shelter', () => G.world.evac.con, 'shelter'],
  [2, 'no target for the optional site', () => { const q = G.world.pois[0]; at(q.x, q.y + 150); return G.world.evac.con; }, 'shelter'],
  [3, 'brood heart', () => G.world.heart, 'heart'],
  [3, 'charge', () => { const H = G.world.heart; at(H.x, H.y + H.r + 200); chargeLand(H.x, H.y + H.r + 60); return G.charge; }, 'charge'],
  [3, 'armed: run', () => { G.charge.armed = true; G.charge.t = 9; return null; }, null],
  [4, 'hauler', () => G.world.convoy, 'hauler'],
  [5, 'the Cantor', () => { G.alphaPing = { x: G.world.den.x, y: G.world.den.y, t: 0 }; return G.alphaPing; }, 'alpha'],
  [5, 'the Cantor in sight', () => { G.alphaSeen = true; return G.alpha; }, 'alpha'],
  [6, 'heist', null, /^heist/],
  [7, 'fuses', () => near(G.world.sabotage.nodes.filter(o => !o.hub)), 'fuse'],
  [7, 'hub', () => { G.world.sabotage.active = true; return G.world.sabotage.hub; }, 'hub'],
  [8, 'core', () => near(G.world.cells), 'core'],
  [8, 'relay', () => { const c = G.world.cells[0]; at(c.x, c.y); settle(5); return G.world.gen; }, 'relay'],
  [8, 'flak first', () => { __g.win(); return near(exFlak()); }, 'flak'],
  [9, 'drill', null, 'rig'],
  [10, 'sky gun', null, /^(sky|gun)/],
  [11, 'the worm', () => G.world.colo, 'colo'],
  [11, 'burning pad', () => { __g.win(); return G.world.extract; }, 'pad'],
  [12, 'the foundry', () => G.world.colo, 'colo'],
];
// [mission: level or main objective, name, setup in the page]: an [E] prompt must come up
const PROMPTS = [
  [1, 'uplink', () => { const t = G.world.terminals[0]; at(t.x + 10, t.y + 40); }],
  [1, 'cache', () => { const c = G.world.caches[0]; at(c.x + 10, c.y + 26); }],
  [1, 'pod', () => { const p = G.player; p.weapons[1] = makeWeapon('mg'); at(p.x, p.y); G.pods.push({ kind: 'weapon', weap: makeWeapon('gl'), x: p.x + 14, y: p.y + 10, fall: 0, landed: true, used: false, life: 0 }); }],
  [1, 'walker', () => { const p = G.player; G.pods.length = 0; spawnWalker(p.x + 40, p.y); at(p.x, p.y); }],
  [1, 'rover', () => { const p = G.player; G.walkers.length = 0; spawnRover(p.x + 40, p.y); at(p.x, p.y); }],
  [1, 'gun', () => { const p = G.player; G.rovers.length = 0; spawnEmplace('hmgnest', p.x + 40, p.y, 0); at(p.x, p.y); }],
  [8, 'mast', () => { const q = poi('mast'); at(q.x + 10, q.y + 50); }],
  [8, 'vault', () => { const q = poi('vault'); G.poiScan = true; at(q.x, q.y + 74); }],
  [8, 'fort', () => { const q = site('fort'); at(q.x, q.y + 34); }],
  [8, 'mortar', () => { const q = site('mortar'); at(q.x, q.y + OUT_DEF.mortar.solid + 26); }],
  [8, 'watch', () => { const q = site('watch'); at(q.con.x, q.con.y + 14); }],
  ['evac', 'shelter', () => { const c = G.world.evac.con; at(c.x, c.y + 26); }],
  ['demo', 'charge', () => { const p = G.player; at(p.x, p.y); chargeLand(p.x + 20, p.y); }],
  ['sabotage', 'fuse', () => { const o = G.world.sabotage.nodes[1]; at(o.x, o.y + 40); }],
];
const only = process.argv[3] && process.argv[3].split(','), bad = [], ONLY = ['wp', 'sample', 'gear'];
for (const view of ['25d', 'top']) {
  const page = await fx.open(view === '25d' ? '?view=25d&canvas2d' : '?view=top&canvas2d');
  await page.evaluate(() => {
    window.poi = k => G.world.pois.find(q => q.k === k); window.site = k => G.world.outposts.find(q => q.k === k);
    window.at = (x, y) => { G.player.x = x; G.player.y = y; };
    window.dist = q => Math.hypot(q.x - G.player.x, q.y - G.player.y); window.near = L => [...L].sort((a, b) => dist(a) - dist(b))[0];
    window.levelFor = m => { for (let L = 2; L < 60; L++) if (mainFor(L) === m) return L; return 0; };
    window.settle = n => { const p = G.player; for (let i = 0; i < n; i++) { G.aliens = G.aliens.filter(a => a.colo || a === G.alpha || a.alpha); p.hp = 100; const x = p.x, y = p.y; simulationStep(); p.x = x; p.y = y; camFollow(1 / 60); } };
    window.shots = async n => { for (let i = 0; i < n; i++) { MRK.at = performance.now() - 40; updateHUD(1 / 60); draw(1 / 60); await new Promise(r => setTimeout(r, 30)); } };
  });
  let cur = null;
  const go = async mission => {
    if (mission === cur) return true; cur = mission;
    return page.evaluate(async m => {
      const L = typeof m === 'number' ? m : levelFor(m); if (!L) return 0; SAVE.level = L; SAVE.best = 60; document.querySelectorAll('dialog').forEach(d => d.close()); startMission(L); G.wantTut = false; deploy();
      for (let i = 0; i < 200 && typeof dropWaiting === 'function' && dropWaiting(G.world, 0.05); i++) await new Promise(r => setTimeout(r, 50));
      G.intro = null; G.player.dropT = 0; settle(20); return L;
    }, mission);
  };
  for (const [mission, name, fn, want] of STEPS) {
    if (only && !only.includes(name)) continue;
    if (!await go(mission)) { bad.push(view + ' ' + name + ': no such mission'); continue; }
    const r = await page.evaluate(async ([src, ONLY]) => {
      const w = G.world, M = mxMain(w); let q; try { q = src ? (0, eval)('(' + src + ')')() : M.bot(w, G.player); } catch (e) { return { err: e.message }; }
      MRK.next = 0; await shots(12); MRK.next = 0; navTick(performance.now()); const t = MRK.prim;
      mapReady(); mapMarks(); MAPS.a = 1; mapPlan(); const path = MAPS.path, end = path && path[path.length - 1]; MAPS.a = 0;
      return { kind: t && t.kind, off: t && q ? Math.round(Math.hypot(t.tx - q.x, t.ty - q.y)) : t ? 9999 : 0, more: MRK.list.filter(o => o !== t && o.live && !ONLY.includes(o.kind)).map(o => o.kind), way: !t || !!end && Math.hypot(end[0] - t.tx, end[1] - t.ty) < 200,
        cover: MRK.list.filter(o => o.mode === 1 && o.a > 0.9 && navCovered(o.px - o.R, o.py - o.R, o.px + o.R, o.py + o.R)).map(o => o.kind) };
    }, [fn && fn.toString(), ONLY]);
    if (out) await writeFile(out + '/' + view + '-' + mission + '-' + name.replace(/\W+/g, '-') + '.jpg', await page.screenshot({ type: 'jpeg', quality: 80 }));
    const ok = !r.err && (want instanceof RegExp ? want.test(r.kind) : r.kind === want) && r.off < 300 && !r.more.length && !r.cover.length && r.way;
    console.log(view, mission, name, ok ? 'ok' : 'WRONG ' + JSON.stringify(r)); if (!ok) bad.push(view + ' ' + mission + ' ' + name + ' ' + JSON.stringify(r));
  }
  for (const [mission, name, fn] of PROMPTS) {
    if (only && !only.includes(name)) continue;
    if (!await go(mission)) { bad.push(view + ' ' + name + ': no such mission'); continue; }
    const r = await page.evaluate(async src => { try { (0, eval)('(' + src + ')')(); } catch (e) { return { err: e.message }; } settle(90); await shots(4); settle(4); await shots(6); return { txt: WL.near.map(q => q.txt), use: WL.near.some(q => q.txt.includes('[')) }; }, fn.toString());
    if (out) await writeFile(out + '/' + view + '-prompt-' + name + '.jpg', await page.screenshot({ type: 'jpeg', quality: 80 }));
    console.log(view, 'prompt', name, r.use ? 'ok' : 'MISSING ' + JSON.stringify(r)); if (!r.use) bad.push(view + ' prompt ' + name);
  }
  if (!only) { // walking a long curve: no badge may jump, the target may not flip
    cur = null; const m = await page.evaluate(() => {
      startMission(1); G.wantTut = false; deploy(); G.intro = null; const p = G.player; p.dropT = 0; const real = performance.now; let T = real.call(performance), pops = 0, seen = 0, worst = 0, flips = 0, prev = null, cost = 0, top = 0; const last = new Map(); performance.now = () => T;
      for (let i = 0; i < 900; i++) {
        T += 1000 / 60; p.hp = 100; const a = i / 180; p.x = 900 + i * 2; p.y = 2200 - i + 120 * Math.sin(a * 3); G.aliens.length = 0; simulationStep(); camFollow(1 / 60);
        const c = real.call(performance); drawMarkers(); const ms = real.call(performance) - c; cost += ms; top = Math.max(top, ms);
        if (MRK.prim !== prev) { flips++; prev = MRK.prim; }
        for (const t of MRK.list) { const x = t.px + t.ox, y = t.py + t.oy, q = last.get(t); if (q && q[2] > 0.1 && t.a > 0.1) { seen++; const d = Math.hypot(x - q[0], y - q[1]); worst = Math.max(worst, d); if (d > 60) pops++; } last.set(t, [x, y, t.a]); }
      }
      performance.now = real; return { seen, pops, worst: Math.round(worst), flips, ms: +(cost / 900).toFixed(3), top: +top.toFixed(1) };
    });
    console.log(view, 'walk', JSON.stringify(m)); if (m.pops > 2 || !m.seen) bad.push(view + ' markers jump ' + JSON.stringify(m)); if (m.flips > 4) bad.push(view + ' target flips ' + m.flips);
  }
  await page.close();
}
await fx.close();
assert.deepEqual(bad, []);
console.log('markers ok');
