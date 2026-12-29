// The Tithe's bases in the 2.5D view (js/07s-tithe-bases25.js): art asked for only on its missions, every building drawn upright, damaged and
// destroyed, and nothing of it loaded or drawn top-down.   node tests/tithe-bases25.mjs [webgl]
import { game } from './harness.mjs';
import fs from 'node:fs';
const failures = [], check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failures.push(what); };
// every script shares one global scope, so a name used twice quietly replaces the other file's function
const names = f => [...fs.readFileSync(new URL('../js/' + f, import.meta.url), 'utf8').matchAll(/^(?:function|const|let|var) +([\w$]+)/gm)].map(m => m[1]), own = '07s-tithe-bases25.js';
const mine = new Set(names(own)), taken = fs.readdirSync(new URL('../js/', import.meta.url)).filter(f => f.endsWith('.js') && f !== own).flatMap(f => names(f).filter(n => mine.has(n)).map(n => n + ' in ' + f));
check(!taken.length, 'no function name is shared with another file' + (taken.length ? ': ' + taken.join(', ') : ''));
const R = process.argv[2] === 'webgl' ? '?webgl' : '?canvas2d';
async function view(query, on) {
  console.log(query);
  const fx = await game({ freeze: true, seed: 47, viewport: { width: 900, height: 600 }, init: () => localStorage.setItem('liberty.guide.seen', '1') }), page = fx.page;
  await page.goto(fx.url + query); await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
  const r = await page.evaluate(async on => {
    const out = {}, files = w => PAINT_SETS.find(s => s.name === 'tithebases25').files('ash', w).length;
    SAVE.difficulty = 1; SAVE.diffSet = true; G.wantTut = false; SAVE.tutDone = true; document.getElementById('diffPick')?.remove(); GUIDE.end(); hideScreen(); HUD.reset();
    startMission(5); out.swarm = files(G.world); out.off5 = tb25On(); startMission(7); out.seven = files(G.world); out.swarm7 = G.world.faction !== MACH_ID && !!G.world.sabotage;
    startMission(8); out.tithe = files(G.world); const w = G.world, p = G.player; await paintLoadAll(paintBiomeOf(w), null, 60000);
    out.grid = files(Object.assign(Object.create(w), { sabotage: {} })); out.ready = tb25On();
    G.started = true; G.state = 'play'; G.intro = null; G.tut = null; input.active = true; G.aliens.length = 0; p.dropT = p.climbT = p.reinforce = 0; G.zoom = 1; SCALE = BASE_SCALE;
    const cell = pl25Cell; let seen = new Map(); pl25Cell = (n, i, ...a) => { const r = cell(n, i, ...a); if (n.startsWith('tb-') && !PL25.shade) { if (!seen.has(n)) seen.set(n, new Set()); seen.get(n).add(i); } return r; };
    const step = n => { for (let i = 0; i < n; i++) { p.hp = 1e9; G.cam.x = p.x; G.cam.y = p.y; simulationStep(); if (i % 8 === 0) draw(1 / 60); } }, go = o => { p.x = o.x + 90; p.y = o.y + 130; seen = new Map(); G.cam.x = p.x; G.cam.y = p.y; };
    const S = k => w.outposts.find(q => q.k === k), has = (n, i) => seen.has(n) && (i == null || seen.get(n).has(i));
    const n = w.nests[0]; go(n); step(9); out.fab = has('tb-fab') && has('tb-vent'); n.holes[0].open = 1; seen = new Map(); draw(1 / 60); out.open = seen.has('tb-vent') && [...seen.get('tb-vent')].some(i => i >= 32 && i < 48);
    for (const h of n.holes) damageHole(n, h, 99999); out.dead = !!n.dead; step(90); seen = new Map(); draw(1 / 60); out.wreck = has('tb-wreck', 3) && !has('tb-fab');
    const f = S('fort'); go(f); p.y = f.y + 60; p.x = f.x + 20; step(9); const P = f.t25 || []; out.fort = ['tb-wall', 'tb-tower', 'tb-gate', 'tb-yard'].every(k => has(k)); out.towers = P.filter(q => q.n === 'tb-tower').length; out.posts = P.filter(q => q.n === 'tb-gate' && !q.i).length;
    out.cover = f.walls.every(s => { for (let k = 0; k <= 20; k++) { const x = s.x0 + (s.x1 - s.x0) * k / 20, y = s.y0 + (s.y1 - s.y0) * k / 20; if (!P.some(q => Math.max(Math.abs(q.x - x), Math.abs(q.y - y)) < 26)) return false; } return true; }); // no holes in what you bump into
    if (f.yard25) { const y = f.yard25[0]; p.x = y.x + 1; p.y = y.y; simulationStep(); out.solid = Math.hypot(p.x - y.x, p.y - y.y) > 14; }
    for (const [k, live, dead] of [['aa', 'tb-flak', 0], ['mortar', 'tb-tube', 1], ['watch', 'tb-lamp', 2]]) { const q = S(k); w.outposts = w.outposts.filter(o => o === q || o.k !== k); go(q); step(9); const a = has(live); q.hp = q.max * 0.2; step(20); outKill(q); step(80); seen = new Map(); draw(1 / 60); out[k] = [a, has('tb-wreck', dead), has(live)]; }
    startMission(14); out.circuit = !!(G.world.sabotage && G.world.gates.length); await paintLoadAll(paintBiomeOf(G.world), null, 60000); G.state = 'play'; G.intro = null; const g = G.world.gates[0]; p.dropT = 0; Object.assign(G.player, { x: g.x + 60, y: g.y + 90, dropT: 0 });
    const look = () => { seen = new Map(); G.cam.x = g.x; G.cam.y = g.y; draw(1 / 60); return seen.has('tb-fence') ? [...seen.get('tb-fence')].map(i => i >> 5).filter((v, i, a) => a.indexOf(v) === i).join() : ''; };
    out.fence = [look()]; g.hp = g.max * 0.3; out.fence.push(look()); damageGate(g, 999); out.fence.push(look());
    startMission(2); out.evac = !!G.world.evac; await paintLoadAll(paintBiomeOf(G.world), null, 60000); G.state = 'play'; G.intro = null; // the shelter's console, next to ours
    if (out.evac) { const c = G.world.evac.con; Object.assign(G.player, { x: c.x + 60, y: c.y + 60, dropT: 0 }); G.cam.x = c.x; G.cam.y = c.y; draw(1 / 60); }
    pl25Cell = cell; out.asked = Object.keys(PAINT.img).filter(k => k.includes('/tb-')).length; out.left = V25Q.n; out.mem = 0; for (const k in PL25.at) if (k.startsWith('tb-')) for (const l in PL25.at[k].f) { const im = pimg(PL25.at[k].f[l]); if (im) out.mem += im.naturalWidth * im.naturalHeight * 4 / 1e6; }
    return out;
  }, on);
  check(r.evac, 'an evacuation mission draws its console');
  if (on) {
    check(r.swarm === 0 && !r.off5 && r.tithe > 20 && r.grid > r.tithe && r.swarm7 && r.seven > 0 && r.seven < 20, 'the art belongs to Tithe missions, decks and fences only to a Dead Circuit');
    check(r.ready, 'the art is in after loading'); check(r.fab && r.open, 'the fabricator stands, and its hatches open');
    check(r.dead && r.wreck, 'sealing every vent brings it down to its wreck');
    check(r.fort && r.towers === 4 && r.posts === 2 && r.cover, 'a Redoubt has walls wherever it blocks you, four towers and a gate'); check(r.solid, 'the stores in its yard are solid');
    for (const k of ['aa', 'mortar', 'watch']) check(r[k][0] && r[k][1] && !r[k][2], k + ': stands, then leaves its wreck');
    check(r.circuit && r.fence.join('|') === '0|1|2', 'the armour fence: whole, beaten, down (' + r.fence.join('|') + ')'); check(r.left === 0, 'the depth queue is empty after a frame'); check(r.mem < 125, 'decoded art stays small: ' + r.mem.toFixed(0) + ' MB');
  } else check(r.swarm + r.seven + r.tithe + r.grid + r.asked === 0 && !r.ready && !r.fab && !r.fort && r.fence.join('') === '', 'top-down loads and draws none of it');
  check(!fx.errors.length, 'no page errors' + (fx.errors.length ? ': ' + fx.errors.slice(0, 3).join(' | ') : '')); await fx.browser.close();
}
await Promise.all([view(R + '&view=25d', true), view(R + '&view=top', false)]);
if (failures.length) { console.error('\n' + failures.length + ' failed'); process.exit(1); } console.log('\nall good'); process.exit(0);
