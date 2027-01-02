// The battlefield stays clean (js/09a-clean.js): no words and no rings or dashed lines over the soldier, enemies and objects, in either view.
//   node tests/clean.mjs [view=25d|top] [only=1,guns,erad]  (a level, a main objective, or kit, guns, calls; more than the default list may be named)   SHOTS=dir saves a still per mission
// It plays nothing: on each mission the soldier is put beside every interesting thing, a few steps run, he presses E, and draw() is called with the canvas
// methods wrapped. Each text, each stroked circle over 14 world units and each dashed line is traced to the function that drew it.
// Blind spots: what only the GPU renderer draws (air25*, fx25*) and circles baked into sprites. A new mark needs a line in the lists below, with its reason.
import { mkdir } from 'node:fs/promises';
import { game } from './harness.mjs';
const arg = k => (process.argv.find(a => a.startsWith(k + '=')) || '').slice(k.length + 1), SHOTS = process.env.SHOTS; if (SHOTS) await mkdir(SHOTS, { recursive: true });
/* text: functions that may write (they or what they call) */
const TEXT = {
  drawWorldLabels: 'the keycap of wPrompt', drawMarkers: 'edge markers', drawCrosshair: 'the crosshair', drawStealthMeter: 'the stealth meter', drawTacticalMap: 'the map under Tab',
  drawBossShow: 'boss title card and bar', bossBar: 'the boss bar', recap: 'the death recap', drawIntro: 'the mission title', drawRange: 'the training range, not a mission', atlas: 'the relief atlas: a canvas of its own',
};
/* stroked circles and dashed lines: functions that may draw them; [reason, largest radius] */
const LINES = {
  drawCrosshair: 'the crosshair', drawMarkers: 'edge markers', drawTacticalMap: 'the map under Tab', drawBossShow: 'boss bar', bossBar: 'the boss bar', drawStealthMeter: 'the stealth meter', drawBooms: 'the shock wave of a blast',
  drawRange: 'the training range, not a mission', drawAreaOver: 'the rim of a shield dome (top-down)',
  drawPlayer: ['the lit rim of his torso while the painted soldier loads (top-down)', 20], capDraw: 'the chain between the prisoners', gsWellBall: ['the edge of the Singularity itself', 30],
};
const MISSIONS = { '25d': ['1', 'kit', 'guns', 'calls', '2', '4', '6', '8', '9', '11', 'erad'], top: ['1', 'kit', 'guns', 'calls', '6', '9', 'erad'] }, KIT = ['kit', 'guns', 'calls']; // kit, guns, calls: mission 1 with everything the player can bring;
const fx = await game({ freeze: true, seed: 47, missing: /pack-pavise/ /* never baked top-down */, viewport: { width: 800, height: 500 }, init: () => {
  localStorage.setItem('hive_drop_v1', JSON.stringify({ level: 8, best: 14, diffSet: true, tutDone: true, difficulty: 1 })); localStorage.setItem('liberty.guide.seen', '1');
  const R = window.REC = { on: false, seen: {}, at: '' }, P = CanvasRenderingContext2D.prototype;
  const note = (kind, what, c, r) => { // who called: file, line and the named functions above it
    const L = (new Error().stack || '').split('\n').slice(3).map(s => /at (?:async )?(?:(.+?) )?\(?https?:\/\/[^/]+\/js\/([^:?]+)[^:]*:(\d+)/.exec(s)).filter(Boolean), names = L.map(m => (m[1] || '').replace(/^.*\.| \[as .*$/g, '')).filter(n => n && n !== '<anonymous>');
    if (!L.length) return; const k = kind + '|' + L[0][2] + '|' + (names[0] || '?') + '|' + (kind === 'text' ? what.replace(/\d+/g, '#') : ''), q = R.seen[k] || (R.seen[k] = { kind, file: L[0][2], line: L[0][3], fn: names[0] || '?', names, what, n: 0, r: 0, at: R.at, col: String(c.strokeStyle) }); q.n++; q.r = Math.max(q.r, r || 0);
  };
  const wrap = (m, f) => { const o = P[m]; P[m] = function (...a) { if (R.on && this === R.ctx) f(this, a); return o.apply(this, a); }; };
  let rings = [], pts = [];
  const unit = c => { const t = c.getTransform(); return Math.max(Math.hypot(t.a, t.b), Math.hypot(t.c, t.d)) / (SCALE * DPR); };
  wrap('beginPath', () => { rings = []; pts = []; });
  wrap('arc', (c, a) => { if (Math.abs(a[4] - a[3]) > 5.5) rings.push(a[2] * unit(c)); });
  wrap('ellipse', (c, a) => { if (Math.abs(a[6] - a[5]) > 5.5) rings.push(Math.max(a[2], a[3]) * unit(c)); });
  for (const m of ['moveTo', 'lineTo']) wrap(m, (c, a) => { if (pts.length < 400) pts.push(a[0], a[1]); });
  const poly = c => { // a circle made of short lines
    const n = pts.length / 2; if (n < 14) return 0; let a = 1e9, b = -1e9, t = 1e9, d = -1e9; for (let i = 0; i < n; i++) { const x = pts[i * 2], y = pts[i * 2 + 1]; a = Math.min(a, x); b = Math.max(b, x); t = Math.min(t, y); d = Math.max(d, y); }
    const u = (b - a) / 2, v = (d - t) / 2; if (u < 1 || v < 1) return 0; for (let i = 0; i < n; i++) { const q = Math.hypot((pts[i * 2] - a - u) / u, (pts[i * 2 + 1] - t - v) / v); if (q < 0.93 || q > 1.07) return 0; } return Math.max(u, v) * unit(c);
  };
  const dark = c => { const s = String(c.strokeStyle), m = /^#(..)(..)(..)$/.exec(s), v = m ? m.slice(1).map(h => parseInt(h, 16)) : (s.match(/[\d.]+/g) || [255, 255, 255]).slice(0, 3).map(Number); return Math.max(...v) < 75; }; // the dark edge of a drawn part is art, not a mark
  const line = c => { if (c.globalAlpha < 0.01 || dark(c)) return; const r = Math.max(0, ...rings, poly(c)); if (r > 14) note('ring', 'r ' + Math.round(r), c, r); if (c.getLineDash().length) note('dash', 'dashed', c); };
  wrap('stroke', (c, a) => { if (!a.length) line(c); }); wrap('strokeRect', c => { if (c.getLineDash().length) note('dash', 'dashed', c); });
  for (const m of ['fillText', 'strokeText']) wrap(m, (c, a) => { if (String(a[0]).trim() && c.globalAlpha > 0.01) note('text', String(a[0]), c); });
} });
await fx.page.close();
const t0 = Date.now(), bad = [], rest = [], errs = new Map(); let looks = 0;
for (const view of arg('view') ? [arg('view')] : ['25d', 'top']) {
  const page = await fx.open('?canvas2d&view=' + view);
  await page.evaluate(() => {
    window.calm = () => { G.hz = null; G.player.hp = 100; G.player.dead = false; G.result = null; G.flash = 0; G.termPanel = null; };
    window.look = at => { REC.at = at; G.cam.x = G.player.x; G.cam.y = G.player.y - 20; G.shake = 0; REC.ctx = ctx; REC.on = true; try { draw(1 / 60); } finally { REC.on = false; } window.LOOKS = (window.LOOKS || 0) + 1; };
    window.step = (n, x, y) => { const p = G.player; for (let i = 0; i < n; i++) { p.hp = 100; p.inv = 0; simulationStep(); if (x != null) { p.x = x; p.y = y; p.vx = p.vy = 0; } p.hp = 100; } };
    window.out = () => { const p = G.player; for (let i = 0; i < 3 && (p.mech || p.car || p.emp); i++) { interact(); step(2); } };
    window.levelFor = m => { for (let L = 2; L < 80; L++) if (mainFor(L) === m) return L; return 0; };
    window.begin = async m => { const L = +m || levelFor(m); if (!L) return 0; window.LOOKS = 0; SAVE.level = L; SAVE.best = 60; document.querySelectorAll('dialog').forEach(d => d.close()); startMission(L); G.wantTut = false; deploy();
      for (let i = 0; i < 400 && dropWaiting(G.world, 0.05); i++) await new Promise(r => setTimeout(r, 50)); G.intro = null; G.player.dropT = G.player.climbT = 0; G.player.reinforce = 0; step(10); return L; };
    /* everything on this map worth standing beside: objectives, devices, sites, nests, loot */
    window.places = () => { const w = G.world, L = [], add = (x, y, n) => { if (x > 0 && y > 0 && x < w.W && y < w.H && !L.some(q => Math.hypot(q.x - x, q.y - y) < 55)) L.push({ x, y, n }); };
      for (const q of objPoints()) add(q[0], q[1], q[5] || q[3]);
      const skip = /^(rocks|craters|haze|pebbles|cracks|pools|bones|maws|deco|scars|terr|grid|props|start|h25|edge|marks25|samples)$/, many = { nests: 2, caches: 1, outposts: 4, pois: 4, vents: 1 };
      for (const k in w) { if (skip.test(k)) continue; const v = w[k], A = Array.isArray(v) ? v.slice(0, many[k] || 4) : [v]; for (const q of A) if (q && typeof q === 'object') { if (typeof q.x === 'number' && typeof q.y === 'number') add(q.x, q.y, k + (q.k ? ' ' + q.k : '')); for (const j of ['con', 'pad', 'term', 'crate']) if (q[j] && typeof q[j].x === 'number') add(q[j].x, q[j].y, k + '.' + j); } }
      return L.slice(0, 26); };
    window.visit = q => { const w = G.world; calm(); let x = q.x, y = q.y + 30; for (const b of G.aliens) if (Math.hypot(b.x - x, b.y - y) < 700 && !b.colo) b.aggro = true; step(14, x, y); look(q.n); calm(); interact(); step(20, x, y); look(q.n + ' + E'); G.termPanel = null; out(); };
  });
  for (const m of arg('only') ? arg('only').split(',') : MISSIONS[view]) {
    const t1 = Date.now(), L = await page.evaluate(m => begin(m), KIT.includes(m) ? '1' : m); if (!L) { bad.push(view + ': no mission for ' + m); continue; }
    const run = async (name, fn, a) => { try { await page.evaluate(fn, a); } catch (e) { const t = String(e.message).split('\n').slice(0, 4).join(' ').replace(/https?:\/\/[^/]+\/|\?v=[^:]*/g, ''), q = errs.get(t) || { at: view + ' ' + m + ' ' + name, n: 0 }; q.n++; errs.set(t, q); } };
    if (!KIT.includes(m)) for (const q of await page.evaluate(() => places())) await run(q.n, q => visit(q), q);
    if (m === 'kit') await run('kit', () => { const p = G.player, w = G.world; p.x = w.start.x; p.y = w.start.y; for (const [id, x, y] of [['walker', 70, 0], ['rover', -80, 0], ['hmgnest', 0, -90], ['barrier', 120, 90], ['stormrod', -120, 90], ['sentry', 60, 120], ['mortar', -60, 130], ['shield', 0, 60], ['mines', 150, -90]]) { const c = CALLIN_BY_ID[id]; if (c) triggerCallin({ c, x: p.x + x, y: p.y + y, ang: 0, sx: p.x, sy: p.y, tx: p.x + x, ty: p.y + y, t: 0, h: 0 }); }
        p.weapons[1] = makeWeapon('mg'); p.pack = makePack('jump'); G.pods.push({ kind: 'weapon', weap: makeWeapon('gl'), x: p.x + 16, y: p.y + 12, fall: 0, landed: true, used: false, life: 0 }, { kind: 'pack', pack: makePack('dog'), x: p.x - 18, y: p.y + 14, fall: 0, landed: true, used: false, life: 0 });
        for (let i = 0; i < 7; i++) { step(30, w.start.x, w.start.y); look('kit'); } for (const v of [...G.walkers, ...G.rovers, ...EMP.list]) { p.x = v.x; p.y = v.y + 34; step(4); interact(); step(20); look('in a machine'); out(); } });
    if (m === 'guns') await run('guns', () => { const p = G.player, w = G.world; p.x = w.start.x; p.y = w.start.y; mouse.sx = VW / 2 + 170; mouse.sy = VH / 2 + 60; for (const id in WEAPONS) { p.weapons[0] = makeWeapon(id); p.cur = 0; p.reloadT = 0; G.aliens.length = 0; spawnAlien('brute', p.x + 190, p.y + 60, false, true); mouse.down = true; step(45, w.start.x, w.start.y); look('gun ' + id); mouse.down = false; step(8, w.start.x, w.start.y); look('gun ' + id); }
        p.weapons[0] = makeWeapon('rifle'); for (const id in PACKS) { p.pack = makePack(id); step(3); look('pack ' + id); usePack(); step(8); look('pack ' + id); } for (const id in THROWABLES) { SAVE.nade = id; p.nades = 3; keys.KeyG = true; thrPress(); step(30); look('throw ' + id); thrRelease(); keys.KeyG = false; step(20); look('throw ' + id); step(50); look('throw ' + id); } });
    if (m === 'calls') for (const id of await page.evaluate(() => CALLINS.filter(c => c.kind !== 'extract').map(c => c.id))) await run('call-in ' + id, id => { const p = G.player, w = G.world, c = CALLIN_BY_ID[id]; calm(); G.pods.length = G.turrets.length = 0; p.x = w.start.x; p.y = w.start.y; G.aliens.length = 0; spawnAlien('charger', p.x + 200, p.y + 40, false, true); G.cd[id] = 0; G.bonus[id] = 2; CM.ready = c; step(3, p.x, p.y); look('aim ' + id); throwBeacon(); CM.ready = null; for (const n of [40, 40, 70]) { step(n, w.start.x, w.start.y); look('call-in ' + id); } }, id);
    if (m === '1' || m === '2') await run('enemies', ids => { const p = G.player, w = G.world, x = w.start.x, y = w.start.y; for (const id of ids) { if (!ALIENS[id] || id === 'titan' && isMach()) continue; calm(); G.aliens.length = 0; for (let i = 0; i < 2; i++) { const a = spawnAlien(id, x + 120 + i * 70, y - 60 + i * 110, true, true); if (a) a.emerge = 0; } for (let i = 0; i < 5; i++) { step(28, x, y); look('enemy ' + id); } for (const a of G.aliens) damageAlien(a, 1e6, 1, 0); step(6, x, y); look('enemy ' + id); } },
      m === '1' ? await page.evaluate(() => Object.keys(ALIENS).filter(k => !ALIENS[k].mach && !ALIENS[k].coda && ALIENS[k].hp < 1e6)) : await page.evaluate(() => Object.keys(ALIENS).filter(k => ALIENS[k].mach && ALIENS[k].hp < 1e6)));
    if (/^[4-9]$/.test(m)) for (const id of await page.evaluate(() => Object.keys(EV.def).filter(k => evtFits(EV.def[k], G.world)))) await run('event ' + id, id => { const p = G.player; calm(); p.x = G.world.start.x; p.y = G.world.start.y; step(2); const e = evtForce(id); if (!e) return; for (const n of [20, 200, 320]) { if (!EV.live) break; step(n, e.x + 50, e.y + 40); look('event ' + id); } evtEnd('off'); }, id);
    if (m === '11' || m === '12') await run('boss', () => { const B = G.colossi && G.colossi[0]; if (!B) return; const p = G.player; for (let i = 0; i < 16; i++) { step(75, B.x != null ? B.x + 260 : p.x, B.y != null ? B.y + 200 : p.y); look('boss ' + (B.state || '')); } });
    if (m === '1' || m === '2') await run('extraction', () => { const p = G.player; calm(); G.aliens.length = 0; __g.win(); step(5); const e = G.world.extract; visit({ x: e.term.x, y: e.term.y, n: 'pad' }); startExtraction(); step(20, e.x, e.y + 40); look('extraction'); G.extractT = 6; for (let i = 0; i < 7; i++) { step(60, e.x, e.y + 90); look('extraction'); } });
    looks += await page.evaluate(() => LOOKS); if (SHOTS) await page.screenshot({ path: SHOTS + '/' + view + '-' + m + '.jpg', type: 'jpeg', quality: 80 });
    console.log(view, 'mission', m, '(level ' + L + ')', ((Date.now() - t1) / 1000).toFixed(0) + ' s');
  }
  for (const q of Object.values(await page.evaluate(() => REC.seen))) { const W = q.kind === 'text' ? TEXT : LINES, ok = q.names.find(n => W[n] && !(W[n][1] > 1 && q.r > W[n][1])), s = view.padEnd(3) + ' ' + q.kind + '  js/' + q.file + ':' + q.line + '  ' + q.names.slice(0, 3).join(' < ') + '  "' + q.what + '" ' + (q.kind === 'text' ? '' : q.col + ' ') + 'x' + q.n + '  at: ' + q.at; (ok ? rest : bad).push(s + (ok ? '  (' + [].concat(W[ok])[0] + ')' : '')); }
  await page.close();
}
try { await fx.close(); } catch (e) { bad.push(String(e.message).slice(0, 600)); }
for (const [t, q] of errs) bad.push('error x' + q.n + ' first at ' + q.at + ': ' + t);
if (arg('all')) for (const s of rest.sort()) console.log('ok   ' + s);
for (const s of bad.sort()) console.log('FAIL ' + s);
console.log(bad.length ? bad.length + ' problems' : 'clean ok', '(' + looks + ' pictures, ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)'); process.exit(bad.length ? 1 : 0);
