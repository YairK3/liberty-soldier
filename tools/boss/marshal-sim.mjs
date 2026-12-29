// The Distrainer (js/04o-marshal.js) against the simulated player of player.js, stepped much faster than real time. A tuning aid.
//   node tools/boss/marshal-sim.mjs [skill=average,novice,good] [load=starter,mg,rockets] [diff=1] [runs=4] [hp=1] [view=2d|25d]
import { boot, ROOT, LOADS } from './boot.mjs';
const arg = Object.fromEntries(process.argv.slice(2).map(a => a.split('='))), list = (v, d) => String(v || d).split(','), RUNS = +(arg.runs || 4);
function fight(o) {
  Math.random = mulberry32(o.seed * 7919 + 13); const L = o.load; SAVE.difficulty = o.diff; SAVE.level = 8; SAVE.best = 12; SAVE.primary = L.primary; SAVE.sidearm = L.sidearm; SAVE.armour = L.armour || 'oathline'; SAVE.nade = 'frag'; SAVE.booster = 'vitals'; SAVE.ship = Object.assign({}, L.ship); SAVE.unlocked = Object.keys(UNLOCK_COST).concat(START_UNLOCKED); SAVE.loadout = L.loadout.slice(); SAVE.gfx = 'low'; SAVE.wpn = {}; G.wantTut = false;
  for (const k of ['play', 'loop', 'tune', 'update', 'muffle']) if (AU[k]) AU[k] = () => {};
  startMission(8); G.state = 'play'; G.intro = null; window.__manual = true; input.active = false; document.querySelectorAll('#screen').forEach(e => e.classList.add('hidden'));
  const w = G.world, p = G.player, B = G.miniBoss; if (o.hp !== 1) { B.hp = B.max = B.ghost = B.max * o.hp; B.shield = B.shMax = B.shMax * o.hp; }
  for (const a of G.aliens) if (!a.colo && d2(a.x, a.y, B.x, B.y) < 1000 * 1000) a.hp = 0; G.aliens = G.aliens.filter(a => a.hp > 0);
  const a0 = Math.atan2(w.start.y - B.y, w.start.x - B.x); let q = null; for (let k = 0; k < 40 && !q; k++) { const a = a0 + (k % 2 ? 1 : -1) * k * 0.08, x = B.x + Math.cos(a) * 520, y = B.y + Math.sin(a) * 520; if (freeSpot(x, y, 20)) q = { x, y }; }
  p.x = q.x; p.y = q.y; p.dropT = 0; p.weapons[0] = makeWeapon(primaryId()); p.weapons[2] = makeWeapon(sidearmId()); p.stims = maxStims(); p.nades = maxNades(); G.cam.x = p.x; G.cam.y = p.y; buildActive();
  const R = { t: 0, ph: [0, 0], deaths: 0, dmg: {}, atk: {}, stag: {}, shieldT: 0, pulls: 0 }, d0 = COMBAT.damage; COMBAT.damage = (pl, src, h, s) => { R.dmg[src] = (R.dmg[src] || 0) + (h || 0) + (s || 0); return d0(pl, src, h, s); };
  const BP = installBossPlayer({ skill: o.skill }); G.colossi = Object.assign([], { includes: () => true }); let dead = false, last = null, st = false, pull = false; G.lives = 99;
  while (R.t < 900 && !B.dead && G.miniBoss === B) {
    BP.step(STEP, B); simulationStep(); camFollow(STEP); G.shake = G.stop = 0; G.lives = 99; G.result = null; G.overT = -1; G.clock = 0; if (G.msgs.length > 20) G.msgs.length = 0; if (!B.awake) { if (R.t === 0) { const d = Math.hypot(p.x - B.x, p.y - B.y); if (d > 400) coloWake(B); } R.t += STEP; continue; }
    R.t += STEP; R.ph[B.phase - 1] += STEP; if (B.shield > 0) R.shieldT += STEP; if (B.atk && B.atk !== last) R.atk[B.atk.id] = (R.atk[B.atk.id] || 0) + 1; last = B.atk; if (B.stag > 0 && !st) R.stag[B.stagWhy] = (R.stag[B.stagWhy] || 0) + 1; st = B.stag > 0; if (B.pull && !pull) R.pulls++; pull = !!B.pull;
    if (p.dead && !dead) R.deaths++; dead = p.dead;
  }
  COMBAT.damage = d0; R.won = B.dead; R.left = B.hp / B.max; return R;
}
const game = await boot(ROOT), page = await game.open({ view: arg.view || '2d', art: false, save: { level: 8 } }), med = v => v.sort((a, b) => a - b)[v.length >> 1], ms = t => Math.floor(t / 60) + ':' + String(Math.round(t % 60)).padStart(2, '0'), sum = (rs, k) => { const o = {}; for (const r of rs) for (const i in r[k]) o[i] = (o[i] || 0) + r[k][i]; return Object.entries(o).sort((a, b) => b[1] - a[1]).map(([i, v]) => i + ' ' + (v / rs.length).toFixed(1)).join(', '); };
for (const diff of list(arg.diff, 1)) for (const skill of list(arg.skill, 'average')) for (const load of list(arg.load, 'starter')) {
  const rs = []; for (let i = 0; i < RUNS; i++) rs.push(await page.evaluate(fight, { seed: i + 1, diff: +diff, skill, load: LOADS[load], hp: +(arg.hp || 1) }));
  console.log(`${['Easy', 'Normal', 'Hard', 'Extreme'][diff]} ${skill} ${load}: ${rs.filter(r => r.won).length}/${RUNS} won, ${ms(med(rs.map(r => r.t)))} (${rs.map(r => ms(r.t)).join(' ')}), phases ${ms(med(rs.map(r => r.ph[0])))} / ${ms(med(rs.map(r => r.ph[1])))}, shield up ${ms(med(rs.map(r => r.shieldT)))}, deaths ${rs.map(r => r.deaths).join(' ')}, dragged ${rs.map(r => r.pulls).join(' ')}\n  attacks ${sum(rs, 'atk')} · down ${sum(rs, 'stag')}\n  hurt by ${sum(rs, 'dmg')}`);
}
for (const e of new Set(game.errors)) console.log('PAGE ERROR ' + e); await game.close(); process.exit(0);
