// The Cantor against the simulated player of tools/boss/player.js: a tuning aid (tests/cantor.mjs is the test).
//   node tools/boss/cantor-sim.mjs [skill=average] [load=starter,late] [diff=1] [runs=4] [level=5] [hp=1] [view=2d] [clean=1]
// Prints time to kill from its first attack on you, per phase, deaths, staggers and what hit how often.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { boot, HERE, LOADS } from './boot.mjs';
const arg = Object.fromEntries(process.argv.slice(2).map(a => a.split('='))), list = (v, d) => String(v || d).split(',');
const rep = (s, a, b) => { if (!s.includes(a)) throw new Error('player.js changed: ' + a); return s.replace(a, b); };
export async function cantorPlayer() { // the boss player knows colossi; tell it about a mini-boss
  let s = await readFile(join(HERE, 'player.js'), 'utf8');
  s = rep(s, '!G.colossi.includes(B)', '!(G.colossi.includes(B) || B === G.miniBoss)'); s = rep(s, 'a.hp > 0 && !a.colo && !a.under && a.emerge', 'a.hp > 0 && !a.colo && !a.boss && !a.under && a.emerge');
  s = rep(s, "if (B.kind === 'foundry') {\n          goal.back", "if (B.kind === 'cantor') goal.back = B.chant > 0 ? B.ang : B.ang + Math.PI;\n        if (B.kind === 'foundry') {\n          goal.back"); s = rep(s, 'boss = !!aim.colo', 'boss = !!(aim.colo || aim.boss)');
  return s + `;(() => { const f = coloArmour; window.coloArmour = function (a, kx, ky) { if (!a.boss) return f.apply(this, arguments); const o = Math.abs(angDiff(a.ang, Math.atan2(-ky, -kx)));
    return a.open ? [0, 2] : a.throat && o < Math.PI / 3 ? [0, 1.5] : o > Math.PI * 0.75 ? [0, 1.5] : o < Math.PI / 3 ? [a.front != null ? a.front : 3, 1] : [1, 1]; }; })();`;
}
export function cantorFight(o) { // in the page
  Math.random = mulberry32(o.seed * 7919 + 13); const L = o.load;
  SAVE.difficulty = o.diff; SAVE.best = 12; SAVE.primary = L.primary; SAVE.sidearm = L.sidearm; SAVE.armour = L.armour || 'oathline'; SAVE.nade = 'frag'; SAVE.booster = 'vitals'; SAVE.ship = Object.assign({}, L.ship); SAVE.unlocked = Object.keys(UNLOCK_COST).concat(START_UNLOCKED); SAVE.loadout = L.loadout.slice(); SAVE.gfx = 'low'; SAVE.wpn = {}; G.wantTut = false;
  for (const k of ['play', 'loop', 'tune', 'update', 'muffle']) if (AU[k]) AU[k] = () => {};
  startMission(o.level); G.state = 'play'; G.intro = null; window.__manual = true; input.active = false; document.querySelectorAll('#screen').forEach(e => e.classList.add('hidden'));
  const w = G.world, p = G.player, a = G.alpha, B = G.miniBoss; if (!B) return { error: 'no Cantor on level ' + o.level }; B.parts = [a]; if (o.hp !== 1) a.hp = a.max = B.hp = B.max = B.max * o.hp;
  if (o.clean) { for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; } w.outposts = []; G.aliens = G.aliens.filter(q => q === a || a.patrol.members.includes(q)); G.patrols = [a.patrol]; }
  let q = null; for (let r = 420; r < 800 && !q; r += 30) for (let k = 0; k < 24 && !q; k++) { const g = k * 0.262, x = a.x + Math.cos(g) * r, y = a.y + Math.sin(g) * r; if (x > 80 && y > 80 && x < w.W - 80 && y < w.H - 80 && freeSpot(x, y, 20)) q = { x, y }; }
  p.x = q.x; p.y = q.y; p.dropT = 0; p.weapons[0] = makeWeapon(primaryId()); p.weapons[2] = makeWeapon(sidearmId()); p.stims = maxStims(); p.nades = maxNades(); G.cam.x = p.x; G.cam.y = p.y; buildActive();
  const R = { hp: B.max, t: 0, ph: [0, 0], deaths: 0, by: {}, dmg: {}, atk: {}, whys: {}, open: 0, src: {} }, BP = installBossPlayer({ skill: o.skill });
  const s0 = window.bossStart; window.bossStart = function (b, k) { if (k) R.atk[k.id] = (R.atk[k.id] || 0) + 1; return s0.apply(this, arguments); };
  const d0 = COMBAT.damage; COMBAT.damage = (pl, src, hp, sh) => { R.dmg[src] = (R.dmg[src] || 0) + (hp || 0); return d0(pl, src, hp, sh); };
  const h0 = B.hurt; B.hurt = (q, d, k, u) => { const v = h0(q, d, k, u), n = d > 700 ? 'over 700' : d > 250 ? '250-700' : d > 60 ? '60-250' : 'under 60'; R.src[n] = (R.src[n] || 0) + v; return v; }; let was = false, st = false; a.aggro = true; a.lastX = p.x; a.lastY = p.y;
  while (R.t < o.max && !B.dead && G.state === 'play') {
    const d = Math.hypot(p.x - a.x, p.y - a.y); if (!p.dead && p.dropT <= 0 && (d > 620 || !a.aggro)) { a.aggro = true; a.lastX = p.x; a.lastY = p.y; } // no lost contact: only the fight is measured
    BP.step(STEP, B); simulationStep(); camFollow(STEP); G.shake = G.stop = 0; if (G.msgs.length > 20) G.msgs.length = 0; G.lives = 99; G.result = null; G.overT = -1;
    R.t += STEP; R.ph[B.phase - 1] += STEP; if (a.open) R.open += STEP; if (B.stag > 0 && !st) R.whys[B.stagWhy] = (R.whys[B.stagWhy] || 0) + 1; st = B.stag > 0;
    if (p.dead && !was) { R.deaths++; const c = G.lastCause || '?'; R.by[c] = (R.by[c] || 0) + 1; } was = p.dead;
  }
  window.bossStart = s0; COMBAT.damage = d0; R.dead = B.dead; R.left = B.hp / B.max; return R;
}
if (process.argv[1].endsWith('cantor-sim.mjs')) {
  const g = await boot(), RUNS = +(arg.runs || 4), page = await g.open({ view: arg.view || '2d', art: false, save: { level: 5 } }); await page.addScriptTag({ content: await cantorPlayer() });
  const mm = t => Math.floor(t / 60) + ':' + String(Math.round(t % 60)).padStart(2, '0'), med = v => v.slice().sort((x, y) => x - y)[v.length >> 1], sum = (r, f) => { const o = {}; for (const q of r) for (const k in f(q)) o[k] = (o[k] || 0) + f(q)[k]; return Object.entries(o).sort((x, y) => y[1] - x[1]); };
  for (const diff of list(arg.diff, 1)) for (const skill of list(arg.skill, 'average')) for (const load of list(arg.load, 'starter')) {
    const r = []; for (let i = 0; i < RUNS; i++) r.push(await page.evaluate(cantorFight, { level: +(arg.level || 5), seed: 1 + i, diff: +diff, skill, load: LOADS[load], max: 600, clean: arg.clean !== '0', hp: +(arg.hp || 1) }));
    if (r[0].error) { console.log(r[0].error); break; }
    console.log(`diff ${diff} ${skill} ${load}: ${r.filter(q => q.dead).length}/${RUNS} killed, median ${mm(med(r.map(q => q.t)))} (${r.map(q => mm(q.t)).join(' ')}), phases ${mm(med(r.map(q => q.ph[0])))}/${mm(med(r.map(q => q.ph[1])))}, health ${Math.round(r[0].hp)}, deaths ${(r.reduce((s, q) => s + q.deaths, 0) / RUNS).toFixed(1)}, open ${Math.round(100 * r.reduce((s, q) => s + q.open / q.t, 0) / RUNS)}%`);
    const T = sum(r, q => q.dmg).reduce((s, e) => s + e[1], 0) || 1; console.log('   attacks ' + sum(r, q => q.atk).map(([k, n]) => k + ' ' + (n / RUNS).toFixed(1)).join(', ') + ' · staggers ' + sum(r, q => q.whys).map(([k, n]) => k + ' ' + (n / RUNS).toFixed(1)).join(', ') + '\n   its wounds by size ' + sum(r, q => q.src).map(([k, n]) => k + ': ' + Math.round(n / RUNS)).join(', ') + '\n   hurt by ' + sum(r, q => q.dmg).slice(0, 9).map(([k, n]) => k + ' ' + Math.round(100 * n / T) + '%').join(', '));
  }
  for (const e of new Set(g.errors)) console.log('PAGE ERROR ' + e); await g.close();
}
