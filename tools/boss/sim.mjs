// Boss fight simulator: a simulated player (tools/boss/player.js) fights the real game on its boss mission, stepped far faster than
// real time and without drawing. A tuning aid, not a test (that is tests/bosses.mjs).
//
//   node tools/boss/sim.mjs [boss=worm|foundry|both] [skill=novice|average|good] [load=starter|rockets|strikes|mg|late|all]
//        [diff=0..3 or 1,2] [runs=3] [seed=1] [view=2d|25d] [root=/path/to/another/checkout] [clean=1] [max=1500] [json=file] [hp=1.5]
//
// Prints per fight and as a median: time to kill, time per phase, how long there was a weak spot / anything at all to shoot, damage taken
// by cause and by attack, hit rate of every attack, deaths, the longest gap without an attack, and whether it fits the 25-minute clock.
// The soldier starts 650 units from the lair with the way there cleared; deaths don't end the fight (the lives are counted instead).
// hp=1.5 multiplies the boss's health, to try a number before writing it into the game.
// clean=1 also removes the rest of the mission (nests, patrols), so only the boss and what it brings are left.
import { writeFile } from 'node:fs/promises';
import { boot, ROOT, LOADS } from './boot.mjs';

const arg = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')));
const list = (v, d) => String(v == null ? d : v).split(',');
const bosses = arg.boss === 'both' || !arg.boss ? ['worm', 'foundry'] : [arg.boss], skills = list(arg.skill, 'average'), loads = arg.load === 'all' ? Object.keys(LOADS) : list(arg.load, 'starter'), diffs = list(arg.diff, '1').map(Number);
const RUNS = +(arg.runs || 3), SEED = +(arg.seed || 1), MAX = +(arg.max || 1500);

/* in the page: one fight */
function fightInPage(o) {
  const t00 = performance.now();
  Math.random = mulberry32(o.seed * 7919 + 13);
  const L = o.load; SAVE.difficulty = o.diff; SAVE.level = o.level; SAVE.best = Math.max(SAVE.best, 12); SAVE.primary = L.primary; SAVE.sidearm = L.sidearm; SAVE.armour = L.armour || 'oathline'; SAVE.nade = 'frag'; SAVE.booster = 'vitals'; SAVE.ship = Object.assign({}, L.ship);
  SAVE.unlocked = Object.keys(UNLOCK_COST).concat(START_UNLOCKED); SAVE.loadout = L.loadout.slice(); SAVE.gfx = 'low'; SAVE.wpn = {}; G.wantTut = false;
  for (const k of ['play', 'loop', 'tune', 'update', 'muffle']) if (AU[k]) AU[k] = () => {}; // silent
  startMission(o.level); G.state = 'play'; G.intro = null; window.__manual = true; input.active = false; document.querySelectorAll('#screen').forEach(e => e.classList.add('hidden'));
  const w = G.world, p = G.player, B = G.colossi[0]; if (!B) return { error: 'no boss on level ' + o.level };
  if (o.hp !== 1) B.hp = B.max = B.ghost = B.max * o.hp;
  const kit = typeof BOSS_ATK !== 'undefined';
  if (o.clean) { for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; } G.aliens = G.aliens.filter(a => a.colo); G.patrols.length = 0; }
  else { const keep = a => a.colo || d2(a.x, a.y, B.x, B.y) > 1500 * 1500; const cut = G.aliens.filter(a => !keep(a)); for (const a of cut) a.hp = 0; G.aliens = G.aliens.filter(keep); }
  const a0 = Math.atan2(w.start.y - B.y, w.start.x - B.x); let q = null;
  for (let r = 650; r < 900 && !q; r += 30) for (let k = 0; k < 9 && !q; k++) { const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.35, x = clamp(B.x + Math.cos(a) * r, 80, w.W - 80), y = clamp(B.y + Math.sin(a) * r, 80, w.H - 80); if (freeSpot(x, y, 20)) q = { x, y }; }
  q = q || { x: B.x - 600, y: B.y }; p.x = q.x; p.y = q.y; p.dropT = 0; p.weapons[0] = makeWeapon(primaryId()); p.weapons[2] = makeWeapon(sidearmId()); p.stims = maxStims(); p.nades = maxNades(); G.cam.x = p.x; G.cam.y = p.y; buildActive();
  const R = { hp: B.max, dmg: {}, byAtk: {}, atk: {}, deaths: 0, deathBy: {}, phases: [0, 0, 0], weak: 0, up: 0, stag: 0, staggers: 0, whys: {}, idle: 0, minTTK: 0, t: 0, hits: {}, taken: 0, healed: 0 };
  let cur = null, curN = -1, last = null, gap = 0, wasDead = false, wasStag = false, prevHp = B.hp;
  const running = {}; // the last use of every attack, by id
  const NAMES = [[/chin gun/i, 'gun'], [/foot|hull/i, 'feet'], [/beam|furnace fire/i, 'beam'], [/Escheat mortar/i, 'mortar'], [/stomp|shock wave/i, 'stomp'], [/fire trail/i, 'trail']];
  const own = /Diapason|Escheat|Fermata|Cantor|Marshal/i;
  const blame = src => { // which attack a wound came from: by its name, else the attack that ran last
    if (/^Bile (Spewer splash|pool)$/.test(src)) return last && last.id === 'rear' ? last : null; // the rearing worm's bile (a real Spewer's looks the same)
    if (/^your /.test(src) || !own.test(src)) return null;
    for (const [re, id] of NAMES) if (re.test(src)) return running[id] || (R.atk[id] = R.atk[id] || { n: 0, hit: 0, time: 0 }, running[id] = { id, hit: true });
    return last;
  };
  const _d = COMBAT.damage; COMBAT.damage = (pl, src, hp, sh) => { const v = (hp || 0) + (sh || 0); R.dmg[src] = (R.dmg[src] || 0) + v; R.taken += v; const e = blame(String(src)); if (e) { R.byAtk[e.id] = (R.byAtk[e.id] || 0) + v; if (!e.hit) { e.hit = true; if (R.atk[e.id]) R.atk[e.id].hit++; } } return _d(pl, src, hp, sh); };
  const _h = coloHit; let srcTag = 'shots'; const by = R.hits;
  const wrap = (name, tag) => { const f = window[name]; if (!f) return () => {}; window[name] = function () { const s = srcTag; srcTag = typeof tag === 'function' ? tag.apply(null, arguments) || s : tag; try { return f.apply(this, arguments); } finally { srcTag = s; } }; return () => { window[name] = f; }; };
  const undo = [wrap('explode', () => G.blastSrc && /^your /.test(G.blastSrc) ? G.blastSrc.slice(5) : G.blastSrc || (srcTag === 'shots' ? 'strike' : srcTag)), wrap('updateAreaEffects', 'fire, gas, laser, mines'), wrap('updateBullets', () => 'shots'), wrap('updateCallins', 'strike'), wrap('updateArena', 'arena')];
  window.coloHit = function (a) { const b0 = a.colo.hp, r = _h.apply(this, arguments), d = b0 - a.colo.hp; if (d > 0) by[srcTag] = (by[srcTag] || 0) + d; return r; }; undo.push(() => { window.coloHit = _h; });
  const start = (id, side) => { const e = running[id] = { id, hit: false, t: R.t }; if (!side) cur = last = e; (R.atk[id] = R.atk[id] || { n: 0, hit: 0, time: 0 }).n++; };
  if (kit) { const _s = window.bossStart; window.bossStart = function (b, a) { const r = _s.apply(this, arguments); if (r && b === B) { start(a.id); curN = 'kit'; } return r; }; undo.push(() => { window.bossStart = _s; }); }
  const BP = installBossPlayer({ skill: o.skill, tune: o.tune }); G.clock = 0; G.lives = 99;
  // attacks that don't go through the kit: the worm's states, the factory's gun and belly (these two run beside the others)
  const attackKey = () => B.atk || B.dead || B.kind !== 'worm' ? '' : B.state === 'tell' ? B.mode + '|' + B.n : /^(arc|rear)$/.test(B.state) ? B.state + '|' + B.n : '';
  let key = '';
  while (R.t < o.max && !B.dead && G.state === 'play') {
    BP.step(STEP, B); simulationStep(); camFollow(STEP); G.shake = 0; G.stop = 0; if (G.msgs.length > 20) G.msgs.length = 0; G.lives = 99; G.result = null; G.overT = -1;
    if (!B.awake) { G.clock = 0; continue; }
    const dt = STEP; R.t += dt; const f = B.hp / B.max; R.phases[kit && BOSS_PH[B.kind].length ? Math.min(2, (B.phase || 1) - 1) : f > 0.66 ? 0 : f > 0.33 ? 1 : 2] += dt;
    const k = attackKey(), gun = B.burst > 0, drop = B.kind === 'foundry' && (B.tell > 0 || B.open > 0); if (k !== key) { if (k) start(k.split('|')[0]); key = k; } if (gun && !B._gun) start('gun', true); if (drop && !B._drop) start('drop', true); B._gun = gun; B._drop = drop;
    const act = B.atk || k; if (act) R.atk[last.id].time += dt; if (act || gun || drop) gap = 0; else if (!(B.stag > 0) && !(B.phaseT > 0) && !p.dead && p.dropT <= 0) { gap += dt; R.idle = Math.max(R.idle, gap); } else gap = 0;
    let up = false, weak = false; for (const a of B.parts) if (a.hp > 0 && !a.under) { up = true; if (a.role !== 'gun' && coloArmour(a, a.x - p.x, a.y - p.y)[1] >= 1.25) weak = true; } if (up) R.up += dt; if (weak) R.weak += dt;
    if (B.stag > 0) { R.stag += dt; if (!wasStag) { R.staggers++; R.whys[B.stagWhy || '?'] = (R.whys[B.stagWhy || '?'] || 0) + 1; } } wasStag = B.stag > 0;
    if (p.dead && !wasDead) { R.deaths++; const c = G.lastCause || G.lastHit || '?'; R.deathBy[c] = (R.deathBy[c] || 0) + 1; } wasDead = p.dead;
    if (!Number.isFinite(p.x + p.y + B.x + B.y + B.hp)) { R.error = 'not a number'; break; }
  }
  undo.forEach(f => f()); COMBAT.damage = _d;
  R.dead = B.dead; R.left = B.hp / B.max; R.lives = DIFFS[o.diff].lives; R.gunDead = !!B.gunDead; R.strat = BP.S.strat; R.dives = BP.S.dives; R.items = BP.S.items || 0; R.shots = G.shots; R.acc = G.hits / Math.max(1, G.shots); R.ms = performance.now() - t00; void prevHp; void curN; void cur;
  return R;
}

const med = v => { const s = v.slice().sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
const mmss = t => { t = Math.round(t); return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0'); }; const pct = v => Math.round(v * 100) + '%';
const sum = (rs, f) => { const o = {}; for (const r of rs) for (const [k, v] of Object.entries(f(r))) o[k] = (o[k] || 0) + v; return Object.entries(o).sort((a, b) => b[1] - a[1]); };

const game = await boot(arg.root || ROOT), all = [];
try {
  const page = await game.open({ view: arg.view || '2d', art: arg.view === '25d' });
  for (const boss of bosses) for (const diff of diffs) for (const skill of skills) for (const load of loads) {
    const rs = [];
    for (let i = 0; i < RUNS; i++) { const r = await page.evaluate(fightInPage, { level: boss === 'worm' ? 11 : 12, seed: SEED + i, diff, skill, load: LOADS[load], max: MAX, clean: !!arg.clean, hp: +(arg.hp || 1), tune: arg.tune ? JSON.parse(arg.tune) : null }); if (r.error) console.log('  ERROR ' + r.error); rs.push(r); }
    const g = f => med(rs.map(f)), tk = rs.reduce((s, r) => s + r.taken, 0) || 1, tb = sum(rs, r => r.byAtk), th = sum(rs, r => r.hits), HT = th.reduce((s, e) => s + e[1], 0) || 1;
    const row = { boss, diff: ['Easy', 'Normal', 'Hard', 'Extreme'][diff], skill, load, kills: rs.filter(r => r.dead).length, runs: RUNS, ttk: g(r => r.dead ? r.t : MAX), min: Math.min(...rs.map(r => r.t)), max: Math.max(...rs.map(r => r.t)), phases: [0, 1, 2].map(i => g(r => r.phases[i])), weak: g(r => r.weak / r.t), up: g(r => r.up / r.t), deaths: g(r => r.deaths), staggers: g(r => r.staggers), idle: g(r => r.idle), taken: tk / RUNS, hp: rs[0].hp,
      dmg: sum(rs, r => r.dmg).slice(0, 8).map(([k, v]) => [k, v / tk]), byAtk: tb.map(([k, v]) => [k, v / tk]), atk: sum(rs, r => Object.fromEntries(Object.entries(r.atk).map(([k, v]) => [k, v.n]))).map(([k, n]) => [k, n / RUNS, rs.reduce((s, r) => s + (r.atk[k] ? r.atk[k].hit : 0), 0) / n]), adds: sum(rs, r => r.dmg).filter(([k]) => !/^your |Bleeding|whirl|geyser|Diapason|Escheat/i.test(k)).reduce((s, e) => s + e[1], 0) / tk, dealt: th.slice(0, 8).map(([k, v]) => [k, v / HT]), deathBy: sum(rs, r => r.deathBy), whys: sum(rs, r => r.whys), strat: sum(rs, r => r.strat), acc: g(r => r.acc), ms: g(r => r.ms) };
    all.push(row); if (arg.json) await writeFile(arg.json, JSON.stringify(all, null, 1)); // after every row, so a stopped run keeps what it has
    console.log(`\n${boss} · ${row.diff} · ${skill} · ${load}: ${row.kills}/${RUNS} killed, time ${mmss(row.ttk)} (${mmss(row.min)}-${mmss(row.max)}), phases ${row.phases.map(mmss).join(' / ')}, boss health ${Math.round(row.hp)}`);
    console.log(`  deaths ${row.deaths} of ${rs[0].lives} lives${row.deaths > rs[0].lives ? ' (LOST)' : ''} (${row.deathBy.map(([k, n]) => k + ' ' + n).join(', ') || '-'}); damage taken ${Math.round(row.taken)}; up ${pct(row.up)}, weak spot in reach ${pct(row.weak)}; staggers ${row.staggers} ${JSON.stringify(row.whys)}; longest quiet ${row.idle.toFixed(1)} s; clock ${row.ttk + 420 < 1500 ? 'safe' : 'TIGHT (needs about 7 min for the rest)'}; ${(row.ttk / row.ms * 1000).toFixed(0)}x real time`);
    console.log(`  taken by cause (${pct(row.adds)} from other enemies): ` + row.dmg.map(([k, v]) => k + ' ' + pct(v)).join(', '));
    console.log('  attacks (a fight, hit rate, share of damage): ' + row.atk.map(([k, n, h]) => `${k} ${n.toFixed(1)}x ${pct(h)} ${pct((row.byAtk.find(e => e[0] === k) || [0, 0])[1])}`).join(' · '));
    console.log('  boss health lost to: ' + row.dealt.map(([k, v]) => k + ' ' + pct(v)).join(', ') + `; accuracy ${pct(row.acc)}; called ` + row.strat.map(([k, n]) => k + ' ' + (n / RUNS).toFixed(1)).join(', '));
  }
} finally { for (const e of new Set(game.errors)) console.log('  PAGE ERROR ' + e); await game.close(); }
if (all.length > 1) { console.log('\n| Boss | Difficulty | Player | Loadout | Time (min-max) | Phases | Deaths | Weak | Top cause |\n|---|---|---|---|---|---|---|---|---|'); for (const r of all) console.log(`| ${r.boss} | ${r.diff} | ${r.skill} | ${r.load} | ${r.kills ? mmss(r.ttk) : 'over ' + mmss(MAX)} (${mmss(r.min)}-${mmss(r.max)}) | ${r.phases.map(mmss).join(' ')} | ${r.deaths} | ${pct(r.weak)} | ${r.dmg.length ? r.dmg[0][0] + ' ' + pct(r.dmg[0][1]) : '-'} |`); }
process.exit(game.errors.length ? 1 : 0);
