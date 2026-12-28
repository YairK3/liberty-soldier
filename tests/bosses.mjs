// The boss fights: every attack of every boss in every phase, in both views, stepped straight through the real game (tools/boss/boot.mjs).
// Attacks come from BOSS_ATK, mini-bosses from G.miniBoss, so a new attack or boss is tested without touching this file.
//   node tests/bosses.mjs [worm|foundry|fermata|mini] [2d|25d]
// Checks: attacks start and end, positions stay finite, warnings are long enough, there is ground a walking soldier can reach that never
// gets hit (rings and beams may be dived through), a stagger interrupts anything and has its cooldown, one hit can't skip a phase, one
// blast (or one tick of fire) wounds once, and a kill at any moment clears parts and zones and completes the mission's objective.
import { boot } from '../tools/boss/boot.mjs';

const only = process.argv.slice(2), want = (list, v) => !only.some(a => list.includes(a)) || only.includes(v);
const failures = [], t0 = Date.now();
const check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? '  ok   ' : '  FAIL ') + what); };

/* ---------- in the page ---------- */
function installBossTest() {
  const PX = 0.35, CELL = 20, N = 73; // seconds before the soldier reacts, and the grid of ground he can reach
  const T = window.BT = { bad: [], pin: null, smash: [] };
  const step0 = window.coloSmash; window.coloSmash = function (B, x, y, r) { T.smash.push([x, y, r]); return step0.apply(this, arguments); };
  for (const k of ['play', 'loop', 'tune', 'update', 'muffle']) if (AU[k]) AU[k] = () => {};
  T.draw = () => { G.zoom = 1; for (const g of ['low', 'high']) { SAVE.gfx = g; draw(1 / 60); } }; // with and without lighting and effects
  const fin = o => Object.keys(o).every(k => typeof o[k] !== 'number' || !Number.isNaN(o[k]));
  T.start = (level, faction) => {
    window.__faction = faction; Math.random = mulberry32(level * 77 + 5); SAVE.difficulty = 1; SAVE.gfx = 'high'; G.wantTut = false;
    startMission(level); G.state = 'play'; G.intro = null; window.__manual = true; input.active = false; document.querySelectorAll('#screen').forEach(e => e.classList.add('hidden'));
    const w = G.world; for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; } G.patrols.length = 0; G.hz = { k: 'heat', t: 99 }; w.outposts = []; G.player.dropT = 0; G.clock = 0;
    T.level = level; return { main: w.main, colo: w.colo && w.colo.kind };
  };
  /* a fresh boss in a phase, awake, with the soldier in front of it */
  T.fresh = (kind, phase, dist = 260) => {
    const w = G.world, p = G.player; G.aliens = []; G.lobs.length = G.fires.length = G.strikes.length = 0; G.result = null; G.overT = -1; G.gas.length = 0; G.miniBoss = null;
    if (w.colo && w.colo.kind === kind) { w.colo.dead = false; coloStart(w); } else { coloStart({ colo: null }); spawnColossus(kind, w.W / 2, w.H / 2); }
    const B = G.colossi[0]; if (w.main !== 'boss') G.colossi = [B];
    T.boss = B; coloWake(B); B.phase = phase; B.hp = B.ghost = B.max * [0.95, 0.6, 0.3][phase - 1]; B.phaseT = 0; if (kind === 'worm') B.stT = 3;
    T.stand(dist, 0); T.step(2, true); return B;
  };
  T.stand = (dist, off) => { // the clearest spot that far off, looking from its front outwards
    const B = T.boss, p = G.player, w = G.world; let q = null;
    for (let i = 0; i < 24 && !q; i++) { const a = B.ang + off + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.13, x = B.x + Math.cos(a) * dist, y = B.y + Math.sin(a) * dist; if (x > 150 && y > 150 && x < w.W - 150 && y < w.H - 150 && terrainRoom(x, y, 14) && lineOfSight(x, y, B.x, B.y)) q = { x, y }; }
    q = q || { x: clamp(B.x + Math.cos(B.ang) * dist, 150, w.W - 150), y: clamp(B.y + Math.sin(B.ang) * dist, 150, w.H - 150) };
    p.x = q.x; p.y = q.y; p.vx = p.vy = 0; T.pin = q;
  };
  /* n steps with an immortal soldier standing still; what: where it was, for messages */
  T.step = (n, noFlood, what) => {
    const p = G.player, B = T.boss;
    for (let i = 0; i < n; i++) {
      const soon = noFlood ? null : BOSS_Z.filter(z => z.t + STEP >= z.tell); T.smash.length = 0;
      for (const z of BOSS_Z) if (!z.__seen) { z.__seen = true; T.zones = (T.zones || 0) + 1; if (T.minTell == null || z.tell < T.minTell) T.minTell = z.tell; }
      simulationStep(); if (T.hook) T.hook(); if (V25.on) camFollow(STEP);
      p.hp = p.maxHp || 100; p.dead = false; p.dropT = 0; p.ragT = 0; p.stam = 1; p.healT = 0; p.bleed = 0; if (p.inj) p.inj.leg = p.inj.arm = false; p.x = T.pin.x; p.y = T.pin.y; G.shake = G.stop = 0; G.clock = 0; G.oob = 0; G.lives = 9; if (G.msgs.length > 20) G.msgs.length = 0;
      for (const a of G.aliens) if (!a.colo && !a.boss) a.hp = 0; // its helpers don't matter here
      if (!Number.isFinite(B.x + B.y + B.hp + B.ang) || !fin(B) || (B.parts || []).some(a => !Number.isFinite(a.x + a.y + (a.h || 0))) || BOSS_Z.some(z => !Number.isFinite(z.x + z.y + z.t + z.R + z.tell)) || (B.feet || []).some(f => !Number.isFinite(f.x + f.y))) { T.bad.push((what || '?') + ': a position is not a number'); return false; }
      if (!noFlood) T.flood(soon);
    }
    return true;
  };
  /* the ground a soldier who walks (165 units a second, no sprint) can have reached unhurt */
  T.floodStart = () => {
    const x0 = T.pin.x - (N >> 1) * CELL, y0 = T.pin.y - (N >> 1) * CELL, on = new Uint8Array(N * N), wall = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (!terrainRoom(x0 + i * CELL, y0 + j * CELL, 9)) wall[j * N + i] = 1;
    on[(N >> 1) * N + (N >> 1)] = 1; T.F = { x0, y0, on, wall, t: -PX, next: CELL / 165, four: true, min: 1, gone: null, n: 1 };
  };
  T.flood = soon => {
    const F = T.F, B = T.boss, p = G.player; if (!F || F.gone != null) return; F.t += STEP;
    if (F.t >= F.next) { // one cell further, straight and diagonal in turn
      F.next += CELL / 165; const o = F.on.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (o[k] || F.wall[k]) continue; if (o[k - 1] || o[k + 1] || o[k - N] || o[k + N] || (F.four && (o[k - N - 1] || o[k - N + 1] || o[k + N - 1] || o[k + N + 1]))) F.on[k] = 1; } F.four = !F.four;
    }
    const D = []; for (const z of new Set(soon.concat(BOSS_Z.filter(z => z.t >= z.tell)))) if (z.k !== 'wave') D.push(z);
    const beam = B.beamOn && B.beamX0 != null ? B : null; if (!D.length && !T.smash.length && !beam) return;
    let n = 0; const bx = beam ? beam.beamX - beam.beamX0 : 0, by = beam ? beam.beamY - beam.beamY0 : 0, bl = bx * bx + by * by || 1;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i; if (!F.on[k]) continue; const x = F.x0 + i * CELL, y = F.y0 + j * CELL; let hit = false;
      for (const z of D) if (bossZoneIn(z, x, y, p.r * 0.7)) { hit = true; break; }
      if (!hit) for (const s of T.smash) if (d2(x, y, s[0], s[1]) < (s[2] + p.r) ** 2) { hit = true; break; }
      if (hit) F.on[k] = 0; else n++; // a beam is judged apart: it is dived under
    }
    F.n = n; if (n < F.min || F.min === 1) F.min = n; if (!n) F.gone = F.t;
    void bl;
  };
  T.dist = (a, B) => { for (const d of [260, 330, 180, 420, 140, 600]) { T.stand(d, 0); if (B.kind === 'worm') B.state = 'hunt'; if (!a.can || a.can(B, G.player, Math.hypot(G.player.x - B.x, G.player.y - B.y))) return d; } return null; };
  T.begin = (B, a) => { if (B.kind === 'worm' && B.state !== 'hunt') { B.state = 'hunt'; B.stT = 9; } bossStart(B, a, G.player, Math.hypot(G.player.x - B.x, G.player.y - B.y)); };
  /* one attack from start to end; shots(frac) is called at a few moments */
  T.attack = (kind, phase, id) => {
    const B = T.fresh(kind, phase), a = BOSS_ATK[kind].find(q => q.id === id), what = kind + ' ' + id + ' phase ' + phase; if (T.dist(a, B) == null) return { err: 'can() never allows it' };
    T.zones = 0; T.minTell = null; T.floodStart(); T.begin(B, a); if (B.atk !== a) return { err: 'did not start' };
    let t = 0, n = 0; const wave = []; while (B.atk === a && t < 30) { if (!T.step(1, false, what)) return { err: 'not a number' }; t += STEP; if (++n % 40 === 20) BT.draw(); for (const z of BOSS_Z) if (z.k === 'wave' && !wave.includes(z)) wave.push(z); }
    if (t >= 30) return { err: 'never ends' };
    // a ring is passed by diving toward it: 264 units a second for 0.45 s
    const thick = wave.filter(z => (z.band + 2 * G.player.r * 0.7) / (z.spd + 264) > 0.4).length;
    const out = { t: +t.toFixed(1), zones: T.zones, minTell: T.minTell, safe: T.F.min * CELL * CELL, gone: T.F.gone, thick, phase: B.phase === phase };
    T.step(60 * 6, true, what); out.left = BOSS_Z.filter(z => z.own === B && z.t > z.tell + z.hold + 4).length; return out;
  };
  /* bring the boss to a moment: a phase, an attack (or null: whatever it does by itself) and seconds since it began */
  T.moment = (kind, m) => {
    const B = T.fresh(kind, m.phase); if (m.id) { const a = BOSS_ATK[kind].find(q => q.id === m.id); T.dist(a, B); T.begin(B, a); }
    if (m.stag) { T.step(6, true); B.stagCd = 0; B.phaseT = 0; bossStagger(B, 4, 'test'); } if (m.roar) { B.phase = 1; bossPhase(B, 2); }
    T.step(Math.round(m.t * 60), true, 'moment'); return B;
  };
  T.kill = (kind, m) => {
    const B = T.moment(kind, m), at = (B.state || '') + '/' + bossAtkId(B) + (B.stag > 0 ? '/down' : '') + (B.phaseT > 0 ? '/roar' : ''); if (m.asleep) { B.awake = false; }
    B.phase = (BOSS_PH[kind] || []).length + 1; B.phaseT = 0; B.hp = 1; const mine = BOSS_Z.filter(z => z.own === B).length, a = B.parts.find(q => q.hp > 0 && !q.under && q.role !== 'gun');
    if (a) for (let i = 0; i < 4 && !B.dead; i++) coloHit(a, 1000, 1, 0, false, 6); else coloDown(B, 1, 0);
    const bad = []; if (!B.dead) bad.push('survived'); if (B.parts.some(q => q.hp > 0)) bad.push('live parts');
    T.step(3, true, 'after the kill'); T.draw();
    if (B.parts.some(q => G.aliens.includes(q))) bad.push('parts still in the alien list'); if (G.coloN) bad.push('coloN ' + G.coloN); if (B.atk) bad.push('still attacking'); if (B.stag > 0) bad.push('still staggered');
    let z = 0; for (let i = 0; i < 180; i++) { z = Math.max(z, BOSS_Z.filter(q => q.own === B).length); T.step(1, true, 'after the kill'); } if (z) bad.push(z + ' danger zones outlive it');
    if (G.world.main === 'boss' && G.world.colo.kind === kind && !(G.world.colo.dead && mainDone())) bad.push('objective not done');
    return { at, mine, bad };
  };
  T.stagger = (kind, m) => {
    const B = T.moment(kind, m), at = (B.state || '') + '/' + bossAtkId(B), bad = [], pt = () => B.parts.find(q => q.hp > 0 && !q.under && q.role !== 'gun'); B.stagCd = 0; B.stag = 0; B.phaseT = 0;
    if (!bossStagger(B, 3, 'test')) return { at, bad: ['did not take'] };
    if (B.atk) bad.push('attack goes on'); if (BOSS_Z.some(z => z.own === B && !z.keep && z.t < z.tell)) bad.push('its warnings stay'); if (bossStagger(B, 3, 'again')) bad.push('staggered twice');
    T.step(30, true, 'stagger'); const h = B.hp, q = pt(); if (!q) bad.push('nothing to hit while it is down'); else { const s = coloArmour(q, 1, 0); if (s[1] < 1.5) bad.push('not a weak spot while down'); coloHit(q, 100, 1, 0, false, 2); if (!(h - B.hp >= 149)) bad.push('a rifle does ' + (h - B.hp).toFixed(0) + ' of 150'); }
    T.step(60 * 3, true, 'stagger'); if (B.stag > 0) bad.push('never gets up'); if (bossStagger(B, 3, 'soon')) bad.push('no cooldown');
    T.hook = null; let acts = 0; for (let i = 0; i < 60 * 14 && !acts; i++) { T.step(1, true, 'stagger'); if (B.atk || B.state === 'tell' || B.burst > 0 || B.tell > 0 || B.vol > 0) acts = 1; } if (!acts) bad.push('never attacks again');
    B.stagCd = 0; B.stag = 0; B.phaseT = 0; if (!bossStagger(B, 3, 'later')) bad.push('cooldown never ends');
    return { at, bad };
  };
  /* one hit, one phase; one blast, one wound */
  T.damage = kind => {
    const out = [], ph = BOSS_PH[kind] || [];
    for (let n = 1; n <= ph.length; n++) {
      const B = T.moment(kind, { phase: n, t: 4 }); B.phase = n; B.phaseT = 0; B.stag = 0; B.hp = (ph[n - 1] + 0.001) * B.max; let a = B.parts.find(q => q.hp > 0 && !q.under && q.role !== 'gun'); for (let i = 0; i < 900 && !a; i++) { T.step(1, true); a = B.parts.find(q => q.hp > 0 && !q.under && q.role !== 'gun'); }
      B.phase = n; B.phaseT = 0; B.hp = (ph[n - 1] + 0.001) * B.max; for (let i = 0; i < 3 && B.phase === n; i++) coloHit(a, 1e7, 1, 0, false, 6);
      out.push(['one huge hit ends phase ' + n + ' and no more', B.phase === n + 1 && Math.abs(B.hp - ph[n - 1] * B.max) < B.max * 0.01 && B.phaseT > 0]);
      const h = B.hp, q = B.parts.find(x => x.hp > 0 && !x.under && x.role !== 'gun'); if (q) { coloHit(q, 100, 1, 0, false, 6); out.push(['the roar soaks damage (' + (h - B.hp).toFixed(0) + ' of 100)', h - B.hp <= 30]); }
    }
    const B = T.fresh(kind, 1); let best = null; // the moment with the most parts close together above the ground
    for (let i = 0; i < 60 * 25; i++) { T.step(1, true); const v = B.parts.filter(q => q.hp > 0 && !q.under && q.role !== 'gun'); for (const q of v) { const n = v.filter(o => d2(o.x, o.y, q.x, q.y) < 80 * 80).length; if (!best || n > best.n) best = { n, q }; } if (best && (best.n >= 4 || (B.kind !== 'worm' && i > 60))) break; if (B.kind === 'worm' && !coloSurfaced(B)) best = null; }
    B.phaseT = 0; B.gape = false; buildAlienGrid(); let h = B.hp; explode(best.q.x, best.q.y, 90, 400, true); let d = h - B.hp;
    out.push([`a blast on ${best.n} parts wounds once (${d.toFixed(0)} from 400)`, d > 0 && d <= 400 * 1.8 + 1]);
    G.fires.length = 0; buildAlienGrid(); h = B.hp; for (let k = 0; k < 3; k++) G.fires.push({ x: best.q.x, y: best.q.y, r: 90, life: 5, max: 5 }); updateAreaEffects(0.1); d = h - B.hp; G.fires.length = 0;
    out.push([`three fires on ${best.n} parts burn once (${d.toFixed(1)} from 7)`, d <= 7 * 1.8 + 0.1]);
    return out;
  };
  /* left to itself it keeps fighting */
  T.alone = (kind, phase, sec) => {
    const B = T.fresh(kind, phase), seen = {}; let gap = 0, worst = 0; T.F = null; T.floodStart();
    for (let i = 0; i < sec * 60; i++) {
      if (i % 180 === 0) { const a = Math.random() * TAU, w = G.world, x = clamp(B.x + Math.cos(a) * 280, 150, w.W - 150), y = clamp(B.y + Math.sin(a) * 280, 150, w.H - 150); if (terrainRoom(x, y, 14)) T.pin = { x, y }; }
      if (!T.step(1, true, kind + ' alone')) return { err: 1 };
      const k = B.atk ? B.atk.id : B.kind === 'worm' ? (WORM_UP[B.state] ? B.state : B.state === 'tell' ? B.mode : '') : B.burst > 0 ? 'gun' : B.tell > 0 || B.open > 0 ? 'open' : B.vol > 0 ? 'volley' : ''; if (k) { seen[k] = 1; gap = 0; } else worst = Math.max(worst, gap += STEP);
    }
    return { seen: Object.keys(seen), worst, z: BOSS_Z.length };
  };
}

/* ---------- run ---------- */
const game = await boot();
async function boss(page, tag, kind, level, faction, brief) {
  const ev = (f, a) => page.evaluate(f, a);
  const info = await ev(([l, f]) => BT.start(l, f), [level, faction]);
  if (kind !== 'fermata') check(info.main === 'boss' && info.colo === kind, `${tag}: mission ${level} is its boss mission`);
  const table = await ev(k => (BOSS_ATK[k] || []).map(a => ({ id: a.id, ph: a.ph || 1 })), kind), phases = await ev(k => (BOSS_PH[k] || []).length + 1, kind);
  const times = {}, bad = [];
  for (let ph = 1; ph <= phases; ph++) for (const a of table) if (a.ph <= ph && (!brief || ph === phases)) {
    const r = await ev(([k, p, i]) => BT.attack(k, p, i), [kind, ph, a.id]), n = `${a.id} (phase ${ph})`; times[a.id] = r.t || 1;
    if (r.err) bad.push(n + ' ' + r.err); else { if (!r.phase) bad.push(n + ' changed the phase'); if (r.gone != null) bad.push(n + ` leaves nowhere safe to walk to after ${r.gone.toFixed(1)} s`); if (r.left) bad.push(n + ' leaves zones behind'); if (r.thick) bad.push(n + ': a ring too thick to dive through'); if (r.minTell != null && r.minTell < 0.45) bad.push(n + ` warns only ${r.minTell.toFixed(2)} s ahead`); }
    if (process.env.V) console.log('       ' + n + ' ' + JSON.stringify(r));
  }
  check(!bad.length, `${tag}: ${table.length} attacks start, end and leave a way out` + (bad.length ? ': ' + bad.join('; ') : ''));
  if (!brief) for (let ph = 1; ph <= phases; ph++) { const r = await ev(([k, p]) => BT.alone(k, p, 30), [kind, ph]); check(!r.err && r.seen.length > 0 && r.worst < 12, `${tag}: left alone in phase ${ph} it fights (${(r.seen || []).join(', ')}; quiet for at most ${(r.worst || 0).toFixed(1)} s)`); }
  // kills and staggers at every kind of moment
  const M = [{ phase: 1, t: 0.1, asleep: true }, { phase: 1, t: 1 }, { phase: phases, t: 0.5, roar: phases > 1 }, { phase: 1, t: 1, stag: true }, { phase: phases, t: 5 }, { phase: phases, t: 7 }, { phase: 1, t: 9 }];
  for (const a of table) for (const f of brief ? [0.5] : [0.12, 0.45, 0.8]) M.push({ phase: phases, id: a.id, t: times[a.id] * f });
  const kb = [], sb = [], ka = new Set();
  for (const m of M) { const r = await ev(([k, q]) => BT.kill(k, q), [kind, m]); ka.add(r.at); if (r.bad.length) kb.push(`${r.at} (${JSON.stringify(m)}): ${r.bad.join(', ')}`); }
  check(!kb.length, `${tag}: killed at ${M.length} moments (${[...ka].join(' ')})` + (kb.length ? ': ' + kb.join('; ') : ''));
  if (kind !== 'fermata') { for (const m of M.filter(q => !q.asleep && !q.stag && !q.roar)) { const r = await ev(([k, q]) => BT.stagger(k, q), [kind, m]); if (r.bad.length) sb.push(`${r.at} (${JSON.stringify(m)}): ${r.bad.join(', ')}`); } check(!sb.length, `${tag}: a stagger stops it, opens it up, and has a cooldown` + (sb.length ? ': ' + sb.join('; ') : '')); }
  for (const [w, ok] of await ev(k => BT.damage(k), kind)) check(ok, `${tag}: ${w}`);
  const b = await ev(() => { const x = [...new Set(BT.bad)]; BT.bad = []; return x; }); check(!b.length, `${tag}: numbers stay finite` + (b.length ? ': ' + b.join('; ') : ''));
}
try {
  for (const view of ['2d', '25d']) if (want(['2d', '25d'], view)) {
    const page = await game.open({ view, art: view === '25d' }); await page.evaluate(installBossTest);
    for (const [kind, level, fac] of [['worm', 11, 'bugs'], ['foundry', 12, 'tithe'], ['fermata', 12, 'coda']]) if (want(['worm', 'foundry', 'fermata', 'mini'], kind)) {
      const s = Date.now(); if (kind === 'fermata' && view === '25d') continue;
      await boss(page, view + ' ' + kind, kind, level, fac, view === '25d'); console.log(`       (${((Date.now() - s) / 1000).toFixed(0)} s)`);
    }
    await page.close();
  }
} catch (e) { check(false, 'the test ran to its end: ' + e.message.slice(0, 600)); }
check(!game.errors.length, 'no page errors' + (game.errors.length ? ': ' + [...new Set(game.errors)].slice(0, 5).join(' | ') : ''));
await game.close();
console.log(failures.length ? `\n${failures.length} FAILED (${((Date.now() - t0) / 1000).toFixed(0)} s)` : `\nAll boss checks passed (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(failures.length ? 1 : 0);
