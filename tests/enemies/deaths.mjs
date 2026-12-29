// What hurts and kills the soldier, on flat maps and on maps with heights? The playtest bot plays the same missions both ways (lives don't run out)
// and every hit is booked on the unit and attack behind it. A tuning aid, not a pass/fail test.
//   node tests/enemies/deaths.mjs [level ...] [--seeds=4] [--from=0] [--min=6] [--mode=both|flat|d25] [--diff=1] [--faction=tithe] [--json=file]
//   node tests/enemies/deaths.mjs --merge a.json b.json ...      one table from several runs
// --min = minutes of mission clock per run. Rates are per minute alive. "exp" = seconds a hunting unit of that type had the soldier in sight,
// per minute alive; "up" = height of the shooter over the soldier when it fired; "hit" = share of its shots that landed.
import { game } from '../harness.mjs';
import { readFile, writeFile } from 'node:fs/promises';

const args = process.argv.slice(2), opt = (k, d) => { const a = args.find(q => q.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const plain = args.filter(a => !a.startsWith('--')), RAN = ['spitter', 'spewer', 'bailiff', 'assessor', 'levy', 'lien'];

/* runs in the page after the bot is installed: books hits, shots and exposure into window.DMG */
function book(minutes) {
  const D = window.DMG = { alive: 0, seen: 0, hp: {}, deaths: {}, n: {}, shots: {}, hits: {}, dist: {}, up: {}, exp: {}, near: {}, hunt: {}, hold: {}, upE: {}, kills: {}, far: {}, back: {}, blind: {}, held: {}, hpUp: {}, hpFar: {} };
  const add = (o, k, v = 1) => { o[k] = (o[k] || 0) + v; }, H = (x, y) => G.world.h25 ? h25At(x, y) : 0;
  const owner = (x, y) => { let b = null, m = 90 * 90; for (const a of G.aliens) { const d = d2(a.x, a.y, x, y); if (a.hp > 0 && d < m) { m = d; b = a; } } return b; };
  const shot = (a, o) => { const p = G.player; if (!a) return; o.who = a.type; add(D.shots, a.type); add(D.dist, a.type, Math.hypot(a.x - p.x, a.y - p.y)); add(D.up, a.type, H(a.x, a.y) - H(p.x, p.y));
    o.far = Math.hypot(a.x - p.x, a.y - p.y) > 420; o.up = H(a.x, a.y) - H(p.x, p.y); if (o.far) add(D.far, a.type); if (!lineOfSight(a.x, a.y, p.x, p.y)) add(D.blind, a.type);
    if (G.world.h25) { const c = Math.atan2(a.y - p.y, a.x - p.x); s25From(p.x, p.y, Math.cos(c), Math.sin(c), true); if (s25CanHit(p.x, p.y, a)) add(D.back, a.type); if (a.nav && a.nav.sub === HOLD25) add(D.held, a.type); } else if (lineOfSight(p.x, p.y, a.x, a.y)) add(D.back, a.type); };
  const fb = window.fireBullet; window.fireBullet = function (x, y, a, s, d, from) { const b = fb.apply(this, arguments); if (b) { b.who = null; if (from === 1) shot(owner(x, y), b); } return b; };
  const lb = window.lobBile; window.lobBile = function (x, y) { lb.apply(this, arguments); shot(owner(x, y), G.lobs[G.lobs.length - 1]); };
  const hp = window.hurtPlayer; window.hurtPlayer = function (dmg, quiet, sx, sy, cause) {
    const p = G.player, h0 = p.hp, was = p.dead, src = cause || G.hitBy; let who = null, ob = null, l;
    if (sx != null) {
      for (const b of BULLETS) if (b.on && b.from === 1 && b.x - b.vx === sx && b.y - b.vy === sy) { who = b.who; ob = b; }
      for (const b of G.lobs) if (b.tx === sx && b.ty === sy) { who = b.who; ob = b; }
    }
    hp.apply(this, arguments); l = Math.min(h0, h0 - p.hp); if (!(l > 0)) return;
    const k = who ? who + ' shot' : String(src || 'bite'); if (who) { add(D.hits, who); if (ob.far) add(D.hpFar, who, l); if (Math.abs(ob.up) > 20) add(D.hpUp, who, l); }
    add(D.hp, k, l); add(D.n, k); if (!was && p.dead) add(D.deaths, k);
  };
  const ua = window.updateAliens; window.updateAliens = function (dt) {
    ua.apply(this, arguments); const p = G.player; if (p.dead || p.dropT > 0) return; let see = false; D.alive += dt; G.lives = Math.max(G.lives, 5);
    for (const a of G.aliens) if (a.aggro && a.hp > 0) {
      const d = Math.hypot(a.x - p.x, a.y - p.y); if (d < 900) add(D.hunt, a.type, dt); if (!(a.los || a.mlos)) continue; see = true;
      add(D.exp, a.type, dt); if (d < 520) add(D.near, a.type, dt); add(D.hold, a.type, d * dt); add(D.upE, a.type, (H(a.x, a.y) - H(p.x, p.y)) * dt);
    }
    if (see) D.seen += dt;
  };
  const da = window.damageAlien; window.damageAlien = function (a) { const h = a.hp, r = da.apply(this, arguments); if (h > 0 && a.hp <= 0) add(D.kills, a.type); return r; };
}
async function run(level, seed, d25) {
  const src = await readFile(new URL('../playtest.mjs', import.meta.url), 'utf8'), bot = src.slice(src.indexOf('function installBot()'), src.indexOf('async function play('));
  const g = await game({ freeze: true, seed: seed * 7919 + level * 13 + 5, init: `window.__25d=${d25};${opt('faction') ? `window.__faction='${opt('faction')}';` : ''}localStorage.setItem('hive_drop_v1', JSON.stringify({level:${level},best:${level},wins:${level - 1},difficulty:${+opt('diff', 1)},diffSet:true,tutDone:true}))` });
  try {
    await g.page.evaluate('(() => {' + bot + ';installBot(); })()'); await g.page.evaluate(book);
    await g.page.evaluate(() => { GUIDE.end && GUIDE.end(); deploy(); G.intro = null; });
    let r; const t0 = Date.now(), max = +opt('min', 6) * 60;
    for (let i = 0; i < max / 10; i++) { r = await g.page.evaluate(() => simRun(10)); if (r.state !== 'play') break; }
    const D = await g.page.evaluate(() => DMG); D.level = level; D.seed = seed; D.d25 = d25; D.real = (Date.now() - t0) / 1000;
    const S = o => Object.values(o).reduce((a, b) => a + b, 0);
    console.error(`L${level} s${seed} ${d25 ? 'd25 ' : 'flat'} ${r.stage} ${(D.alive / 60).toFixed(1)} min alive, ${S(D.hp).toFixed(0)} HP lost, ${S(D.deaths)} deaths, ${D.real.toFixed(0)} s`);
    return D;
  } finally { await g.close().catch(e => console.error('page errors: ' + e.message.slice(0, 400))); }
}
function table(all) {
  const F = v => v == null || !isFinite(v) ? '-' : v.toFixed(Math.abs(v) < 10 ? 1 : 0), P = (s, n) => String(s).padStart(n);
  const T = [false, true].map(d => { const L = all.filter(r => r.d25 === d), o = { runs: L.length, alive: 0, seen: 0 }; for (const r of L) for (const k in r) if (typeof r[k] === 'object') { o[k] = o[k] || {}; for (const q in r[k]) o[k][q] = (o[k][q] || 0) + r[k][q]; } else if (k === 'alive' || k === 'seen') o[k] += r[k]; return o; });
  const S = o => Object.values(o || {}).reduce((a, b) => a + b, 0), pair = f => T.map(o => o.runs ? P(F(f(o)), 7) : P('-', 7)).join('');
  const line = (n, f) => console.log(n.padEnd(34) + pair(f)), m = o => o.alive / 60;
  console.log(`${''.padEnd(34)}   flat heights   (${T[0].runs} / ${T[1].runs} runs, ${F(m(T[0]))} / ${F(m(T[1]))} min alive)`);
  line('HP lost per min', o => S(o.hp) / m(o)); line('deaths per 10 min', o => S(o.deaths) / m(o) * 10); line('kills per min', o => S(o.kills) / m(o)); line('% of time in the open (seen)', o => o.seen / o.alive * 100);
  const keys = [...new Set(T.flatMap(o => Object.keys(o.hp || {})))].sort((a, b) => T.reduce((s, o) => s + ((o.hp || {})[b] || 0) - ((o.hp || {})[a] || 0), 0));
  console.log('HP per min (deaths per 10 min), by cause');
  for (const k of keys.slice(0, 14)) console.log('  ' + k.slice(0, 30).padEnd(32) + T.map(o => o.runs ? P(F((o.hp[k] || 0) / m(o)), 7) : P('-', 7)).join('') + '   ' + T.map(o => o.runs ? P('(' + F((o.deaths[k] || 0) / m(o) * 10) + ')', 7) : '').join('') + '   share ' + T.map(o => o.runs ? P(F((o.hp[k] || 0) / S(o.hp) * 100) + '%', 6) : '').join(''));
  for (const t of RAN) {
    if (!T.some(o => (o.exp || {})[t])) continue;
    console.log(t); const q = (o, k) => (o[k] || {})[t] || 0;
    line('  hunting s / min', o => q(o, 'hunt') / m(o)); line('  exp: in sight s / min', o => q(o, 'exp') / m(o)); line('  kills / min', o => q(o, 'kills') / m(o)); line('  distance while in sight', o => q(o, 'hold') / q(o, 'exp')); line('  height over you while in sight', o => q(o, 'upE') / q(o, 'exp'));
    line('  shots / min', o => q(o, 'shots') / m(o)); line('  shots per s in sight', o => q(o, 'shots') / q(o, 'exp')); line('  distance at the shot', o => q(o, 'dist') / q(o, 'shots')); line('  up at the shot', o => q(o, 'up') / q(o, 'shots')); line('  % shots from over 420 away', o => q(o, 'far') / q(o, 'shots') * 100); line('  % shots without a sight line', o => q(o, 'blind') / q(o, 'shots') * 100); line('  % shots he could answer', o => q(o, 'back') / q(o, 'shots') * 100); line('  % shots held back by a cliff', o => q(o, 'held') / q(o, 'shots') * 100);
    line('  HP / min from over 420 away', o => q(o, 'hpFar') / m(o)); line('  HP / min across a ledge', o => q(o, 'hpUp') / m(o)); line('  hit %', o => q(o, 'hits') / q(o, 'shots') * 100);
  }
}
if (args.includes('--merge')) table((await Promise.all(plain.map(f => readFile(f, 'utf8')))).flatMap(t => JSON.parse(t)));
else {
  const mode = opt('mode', 'both'), all = [];
  for (const L of plain.length ? plain.map(Number) : [3, 5, 7]) for (let s = +opt('from', 0); s < +opt('from', 0) + +opt('seeds', 4); s++) for (const d of [false, true]) if (mode === 'both' || (mode === 'd25') === d) all.push(await run(L, s, d));
  if (opt('json')) await writeFile(opt('json'), JSON.stringify(all));
  table(all);
}
