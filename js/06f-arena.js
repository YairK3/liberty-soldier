/* ===================== boss arenas: the lair of a campaign front's final giant =====================
   w.arena = { kind: 'worm' | 'foundry', x, y, R, rot, stones, lows, items }. Made by genArena (from genColossus) with its own RNG on boss
   worlds only (w.main 'boss'); every other mission's layout is untouched.
   Place      genArena moves w.den and w.colo to a spot at least ARENA.EDGE from every map edge, as far from the landing zone as that
              allows, with the landing pad outside. What stood there is cut (rocks, pools, props) or moved out (nests, optional sites).
              Generators that run later ask arenaIn(w, x, y, pad): genPoi, genOutposts, genTerrain, and h25Clear (level ground in 2.5D).
   stones     big standing stones (worm: Warden menhirs, foundry: stacked scrap) = cover. They are blocks in w.grid like gates (solid for
              movement, shots, sight and path finding) but not in w.rocks. A boss knocks one down on its second hard hit (arenaFell).
   lows       low solid heaps round the rim.
   items      { k: 'thumper' } Warden thumper: E starts it, for THUMP_ON s it pounds the ground and the worm hunts it instead of the soldier
              (arenaLure swaps the target while it hunts). When the worm is above the ground within REACH the thumper discharges:
              bossStagger (LURED: a worm that came for it can't miss it by rising a little way off). Then it recharges; after two discharges it is burnt out.
              { k: 'tank' } coolant tank: shots and blasts wear it down (arenaBullet, arenaBlast). It bursts into a freezing cloud
              (A.clouds): a boss within REACH is staggered and B.brittle runs (coloArmour: front armour gone), small enemies freeze,
              the soldier is chilled.
              { k: 'rack' } supply rack: E refills magazines, grenades and a stim, then restocks.
   Runtime    arenaStart (coloStart), updateArena (updateColossi), arenaInteract (objInteract). Markers arenaPoints, arenaMini,
              arenaTactical, card line arenaHint. Drawing and ground dressing are in 07t-arena-art.js. */
const ARENA = { R: 660, EDGE: 800, REACH: 200, LURED: 330, THUMP_ON: 12, THUMP_CD: 75, THUMP_SKIP: 20, THUMP_USES: 2, STAG: 5, BRITTLE: 10, TANK_HP: 260, CLOUD_R: 190, CLOUD_T: 6, RACK_CD: 60 };

/* ---------- world ---------- */
function arenaIn(w, x, y, pad) { const A = w.arena; return !!A && d2(x, y, A.x, A.y) < (A.R + (pad || 0)) ** 2; }
function arenaSolid(w, x, y, r, o) { const q = Object.assign({ x, y, r, arena: true, down: false, hits: 0, hitT: 0, i: 0 }, o); indexRock(w, q); return q; }
function arenaUnsolid(w, q) { for (const c of w.grid) { const i = c.indexOf(q); if (i >= 0) c.splice(i, 1); } }
function genArena(w, level) {
  const kind = w.colo.kind; if (kind !== 'worm' && kind !== 'foundry') return;
  const rnd = mulberry32((level * 52361) ^ 0xa2e4a), W = w.W, H = w.H, R = ARENA.R, E = ARENA.EDGE, S = w.start, X = w.extract;
  // the spot: far from the landing zone, clear of the pad, as few nests as possible in the way
  let best = null, bs = -1e9;
  for (let i = 0; i < 500; i++) {
    const x = E + rnd() * (W - 2 * E), y = E + rnd() * (H - 2 * E), ds = Math.hypot(x - S.x, y - S.y), dx = Math.hypot(x - X.x, y - X.y);
    if (ds < 1400 || dx < R + (X.r || 120) + 60) continue;
    let s = ds; for (const n of w.nests) s -= 1.1 * Math.max(0, R + n.creepR + 60 - Math.hypot(x - n.x, y - n.y));
    if (s > bs) { bs = s; best = { x, y }; }
  }
  if (!best) best = { x: clamp(w.den.x, E, W - E), y: clamp(w.den.y, E, H - E) };
  const ax = Math.round(best.x), ay = Math.round(best.y), A = w.arena = { kind, x: ax, y: ay, R, rot: Math.atan2(S.y - ay, S.x - ax), stones: [], lows: [], items: [], downN: 0 };
  w.den.x = w.colo.x = ax; w.den.y = w.colo.y = ay;
  const inA = (o, pad) => arenaIn(w, o.x, o.y, pad || 0);
  // open ground: nothing of the old layout stays inside
  outCutRocks(w, w.rocks.filter(r => inA(r, r.r + 20)));
  w.pools = w.pools.filter(q => !inA(q, q.r + 30)); w.maws = w.maws.filter(q => !inA(q, 90)); w.props = w.props.filter(q => !inA(q, 40));
  w.craters = w.craters.filter(q => !inA(q, q.r)); w.bones = w.bones.filter(q => !inA(q, 60));
  w.cracks = w.cracks.filter(c => !c.lines.some(l => { for (let i = 0; i < l.length; i += 2) if (arenaIn(w, l[i], l[i + 1], 20)) return true; return false; }));
  const dc = w.deco || {}; for (const k of ['embers', 'tufts', 'resin', 'fiss', 'clumps', 'drifts']) if (dc[k]) dc[k] = dc[k].filter(q => !inA(q, k === 'fiss' ? 60 : 0));
  if (dc.ice) dc.ice = dc.ice.filter(q => !inA(q, q.R));
  // nests and optional sites that stood here move out
  const spot = (from, gap, pad) => {
    const keys = [S, X, w.clutch, w.post, w.roost, w.blackbox].concat(w.nests).filter(o => o && o !== from);
    for (let i = 0; i < 900; i++) {
      const x = 330 + rnd() * (W - 660), y = 330 + rnd() * (H - 660), f = 1 - 0.6 * i / 900;
      if (arenaIn(w, x, y, pad) || d2(x, y, S.x, S.y) < 760 * 760 || d2(x, y, X.x, X.y) < (560 * Math.max(f, 0.75)) ** 2) continue;
      if (keys.some(k => d2(x, y, k.x, k.y) < (gap * f) ** 2) || w.maws.some(m => d2(x, y, m.x, m.y) < 260 * 260)) continue;
      return { x, y };
    }
    return null;
  };
  const move = (o, gap, pad, room, sub) => {
    const q = spot(o, gap, pad); if (!q) return; const dx = q.x - o.x, dy = q.y - o.y; o.x = q.x; o.y = q.y;
    for (const L of sub) for (const e of L || []) { e.x += dx; e.y += dy; }
    outCutRocks(w, w.rocks.filter(r => d2(r.x, r.y, o.x, o.y) < (r.r + room) ** 2)); w.pools = w.pools.filter(r => d2(r.x, r.y, o.x, o.y) > (r.r + room) ** 2); w.props = w.props.filter(r => d2(r.x, r.y, o.x, o.y) > (room + 40) ** 2);
  };
  for (const n of w.nests) if (inA(n, n.creepR * 0.75)) move(n, 620, n.creepR + 60, 150, [n.holes, n.stalks, w.samples.filter(s => !s.rare && d2(s.x, s.y, n.x, n.y) < 300 * 300)]);
  if (w.clutch && inA(w.clutch, 150)) move(w.clutch, 420, 200, 80, [w.clutch.eggs]);
  if (w.post && inA(w.post, 110)) move(w.post, 700, 160, 50, []);
  if (w.roost && inA(w.roost, 160)) move(w.roost, 450, 220, 80, []);
  if (w.blackbox && inA(w.blackbox, 60)) move(w.blackbox, 420, 120, 40, []);
  // the ring
  const at = (a, r) => [ax + Math.cos(A.rot + a) * r, ay + Math.sin(A.rot + a) * r], worm = kind === 'worm';
  for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * TAU + (rnd() - 0.5) * 0.16, p = at(a, (worm ? 300 : 268) + (rnd() - 0.5) * 26); A.stones.push(arenaSolid(w, p[0], p[1], 30, { i, v: i % 3, ph: rnd() * TAU })); }
  const n = worm ? 3 : 4;
  for (let i = 0; i < n; i++) { const a = worm ? i / 3 * TAU + Math.PI / 3 : (i + 0.5) / 4 * TAU, p = at(a, 455 + rnd() * 20), k = worm ? 'thumper' : 'tank'; A.items.push(arenaSolid(w, p[0], p[1], worm ? 24 : 22, { k, i, ph: rnd() * TAU })); }
  // supplies between the machines: a rack that restocks and three caches
  { const p = at(worm ? 3.68 : Math.PI, 555); A.items.push(arenaSolid(w, p[0], p[1], 20, { k: 'rack', i: 0, ph: 0 })); }
  for (let i = 0; i < 6; i++) { const a0 = (i + 0.5) / 6 * TAU + 0.26 + (rnd() - 0.5) * 0.2, r0 = 618 + (rnd() - 0.5) * 30, ph = rnd() * TAU; // heaps at the rim, with room for a walker between any two solids
    for (let k = 0; k < 16; k++) { const p = at(a0 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.05, r0); if (A.stones.concat(A.items, A.lows).some(q => d2(p[0], p[1], q.x, q.y) < (q.r + 24 + 112) ** 2)) continue; A.lows.push(arenaSolid(w, p[0], p[1], 24, { i, v: i % 3, ph, low: true })); break; } }
  w.caches = w.caches.filter(c => !inA(c, 60));
  for (let i = 0; i < 3; i++) { const p = at([0.16, TAU * 0.36, TAU * 0.66][i], 560); w.caches.push({ x: p[0], y: p[1], open: false, rot: (rnd() - 0.5) * 0.6 }); }
  { const p = at(-0.2, 560); A.pod = { x: p[0], y: p[1] }; } // a crate with a rocket launcher, by the way in
  if (worm) for (let i = 0; i < 5; i++) { const p = at(i / 5 * TAU + 0.5 + rnd() * 0.5, 180 + rnd() * 400); w.bones.push({ x: p[0], y: p[1], rot: rnd() * TAU, len: 90 + rnd() * 60, bend: (rnd() - 0.5) * 0.6 }); }
}

/* ---------- runtime ---------- */
function arenaStart(w) {
  const A = w.arena; if (!A) return;
  A.clouds = []; A.rings = []; A.lab = []; A.hint = 0; A.t = 0;
  for (const q of A.stones.concat(A.items)) if (q.down) { indexRock(w, q); q.down = false; }
  A.downN = 0;
  for (const q of A.stones) { q.hits = 0; q.hitT = 0; q.fallT = 0; }
  for (const q of A.items) Object.assign(q, { on: 0, cd: 0, uses: 0, dead: false, hp: ARENA.TANK_HP, max: ARENA.TANK_HP, flash: 0, beat: 0, t0: -9, leak: 0 });
  if (!G.tut) G.pods.push({ kind: 'weapon', weap: makeWeapon('rocket'), x: A.pod.x, y: A.pod.y, fall: 0, landed: true, used: false, life: 0 });
  if (typeof arenaArtLoad === 'function') arenaArtLoad(A);
}
function arenaBoss() { for (const B of G.colossi || []) if (!B.dead && G.world.arena && B.kind === G.world.arena.kind) return B; return null; }
/* the target the boss hunts: a pounding thumper instead of the soldier, while it is still tunnelling (from updateColossi) */
const ARENA_PREY = { x: 0, y: 0, vx: 0, vy: 0, r: 10, dead: false, dropT: 0, ragT: 0, jumpT: 0, diveT: 0, hp: 1 };
/* B.lure = the same spot for the worm's own code ({ x, y, t }), B.lureQ = the thumper it is going for. null = hunt the soldier */
function arenaLure(B) {
  const A = G.world.arena; if (!A || !A.clouds || B.kind !== 'worm' || B.state !== 'hunt') return null;
  let best = null, bd = 1e12;
  for (const q of A.items) if (q.k === 'thumper' && q.on > 0) { const d = d2(q.x, q.y, B.x, B.y); if (d < bd) { bd = d; best = q; } }
  B.lureQ = best; if (!best) return null;
  if (!B.lure) B.lure = { x: 0, y: 0, t: 0 }; B.lure.x = ARENA_PREY.x = best.x; B.lure.y = ARENA_PREY.y = best.y; B.lure.t = 0.3; return ARENA_PREY;
}
function arenaNear(B, q, R) { // is any of the boss that stands on the ground this close?
  if (B.kind !== 'worm') return d2(B.x, B.y, q.x, q.y) < (R + 20) ** 2;
  if (!coloSurfaced(B)) return false;
  if (d2(B.ex, B.ey, q.x, q.y) < R * R) return true;
  for (const a of B.parts) if (!a.under && a.h < 90 && d2(a.gx, a.gy, q.x, q.y) < R * R) return true;
  return false;
}
function updateArena(dt) {
  const w = G.world, A = w && w.arena; if (!A || !A.clouds) return;
  const p = G.player, B = arenaBoss(), alive = !p.dead && p.dropT <= 0, hi = fxOn();
  A.t += dt;
  for (let i = A.rings.length - 1; i >= 0; i--) { const r = A.rings[i]; r.t += dt; if (r.t > r.T) A.rings.splice(i, 1); }
  for (const q of A.items) {
    q.flash = Math.max(0, q.flash - dt);
    if (q.cd > 0) { q.cd -= dt; if (q.cd <= 0) { q.cd = 0; if (B && B.awake && q.k === 'thumper') { msg('Thumper charged', '#7fe8ff'); AU.play('ready'); } } }
    if (q.k === 'thumper' && q.on > 0) thumperStep(A, q, B, p, dt, hi);
    if (q.k === 'tank' && !q.dead && q.leak > 0 && Math.random() < dt * (hi ? 14 : 6)) arenaMist(q.x + rand(-10, 10), q.y - 12, 30, 0.5);
  }
  for (let i = A.clouds.length - 1; i >= 0; i--) {
    const c = A.clouds[i]; c.t += dt; if (c.t > c.T) { A.clouds.splice(i, 1); continue; }
    const R = c.R * Math.min(1, 0.35 + c.t * 2.2);
    if (Math.random() < dt * (hi ? 26 : 10) * (1 - c.t / c.T)) { const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * R * 0.85; arenaMist(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 34, 0.42); }
    if (alive && p.jumpT <= 0 && !p.mech && d2(p.x, p.y, c.x, c.y) < R * R) { if (!(p.chillT > 0)) msg('Freezing: you\'re slowed', '#8fe0ff'); p.chillT = Math.max(p.chillT || 0, 2); p.burnT = 0; }
    c.tick = (c.tick || 0) - dt; if (c.tick <= 0) { c.tick = 0.5; stunArea(c.x, c.y, R, 0.8, 0.3, 0); }
  }
  if (!B) return;
  if (B.brittle > 0) { B.brittle = Math.max(0, B.brittle - dt); if (Math.random() < dt * (hi ? 10 : 4)) arenaMist(B.x + rand(-60, 60), B.y + rand(-60, 60), 18, 0.35); }
  // the giant and the ring: the factory walks round what it can't break, the worm and a factory in its last phase bring stones down
  for (const q of A.stones) {
    q.hitT = Math.max(0, q.hitT - dt); if (q.down) continue;
    if (B.kind === 'foundry') {
      if (B.phase >= 3 && B.awake && B.stag <= 0 && d2(B.x, B.y, q.x, q.y) < (66 + q.r) ** 2) arenaFell(A, q, B.x, B.y);
      else arenaPush(B, q);
    } else if (coloSurfaced(B) && q.hitT <= 0) for (const a of B.parts) if (!a.under && a.h < 60 && d2(a.gx, a.gy, q.x, q.y) < (a.r + q.r) ** 2) { q.hitT = 2.5; q.hits++; if (q.hits > 1) arenaFell(A, q, a.gx, a.gy); else { coloDirt(q.x, q.y, 8, 160); AU.play('stonehit', 0, q.x, q.y); q.crack = true; } break; }
  }
  if (B.kind === 'foundry') { for (const q of A.items) if (!q.down) arenaPush(B, q); for (const q of A.lows) arenaPush(B, q); }
  if (B.awake && alive && !A.hint && A.t > 4) { A.hint = 1; storyLine(B.kind === 'worm' ? 'Varga: "Those pillars are Warden thumpers. Start one and it will come to the noise."' : 'Varga: "Those tanks hold coolant. Burst one while it stands beside it."'); }
}
function arenaPush(B, q) { // slides the walking factory round a solid thing
  const dx = B.x - q.x, dy = B.y - q.y, rr = B.d.r + q.r + 6, dd = dx * dx + dy * dy; if (dd >= rr * rr) return;
  const d = Math.sqrt(dd) || 1, side = Math.sign(dx * Math.sin(B.ang) - dy * Math.cos(B.ang)) || 1, k = rr - d;
  B.x += dx / d * k + Math.sin(B.ang) * side * k * 0.6; B.y += dy / d * k - Math.cos(B.ang) * side * k * 0.6;
}
function arenaMist(x, y, s, a) { const q = part(x, y, rand(-26, 26), rand(-26, 26), rand(1.4, 2.4), s * rand(0.6, 1), 'rgba(196,232,246,' + a + ')', 0.95, 26); q.kind = 3; q.ang = Math.random() * TAU; }
function arenaFell(A, q, x, y) { // a stone goes over, away from (x, y)
  const w = G.world; q.down = true; q.fallT = 0.0001; q.fallA = Math.atan2(q.y - y, q.x - x); q.t0 = G.t; A.downN++;
  arenaUnsolid(w, q); coloDirt(q.x, q.y, 16, 220); decal(q.x, q.y, 34, '', 4);
  const p = G.player, d = Math.hypot(p.x - q.x, p.y - q.y); if (d < 700) G.shake = Math.max(G.shake, 7 * (1 - d / 700));
  AU.play('boom', 0, q.x, q.y); AU.play('stonehit', 0, q.x, q.y);
}

/* ---------- thumpers ---------- */
function thumperStep(A, q, B, p, dt, hi) {
  q.on -= dt; q.beat -= dt;
  if (q.beat <= 0) { // the ram comes down
    q.beat = 0.8; q.t0 = G.t; A.rings.push({ x: q.x, y: q.y, t: 0, T: 1.5, r1: 430 });
    AU.play('mechstep', 0, q.x, q.y); const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < 500) G.shake = Math.max(G.shake, 3 * (1 - d / 500));
    for (let i = 0; i < (hi ? 8 : 4); i++) { const a = Math.random() * TAU, s = rand(60, 130), o = part(q.x + Math.cos(a) * 22, q.y + Math.sin(a) * 22, Math.cos(a) * s, Math.sin(a) * s, rand(0.6, 1), rand(8, 13), 'rgba(' + hexRgb(G.world.pal.ground) + ',.35)', 0.92, 20); o.kind = 3; o.ang = a; }
  }
  if (B && B.awake && arenaNear(B, q, B.lureQ === q ? ARENA.LURED : ARENA.REACH) && bossStagger(B, ARENA.STAG, 'Thumper hit')) { thumperBurst(A, q, B); return; }
  if (q.on <= 0) { q.on = 0; q.cd = ARENA.THUMP_SKIP; msg('Thumper wound down', '#9fb6c8'); AU.play('empty'); }
}
function thumperBurst(A, q, B) {
  q.on = 0; q.uses++; q.dead = q.uses >= ARENA.THUMP_USES; q.cd = q.dead ? 0 : ARENA.THUMP_CD;
  A.rings.push({ x: q.x, y: q.y, t: 0, T: 0.9, r1: 330, hot: true });
  const tx = B.kind === 'worm' ? B.ex : B.x, ty = B.kind === 'worm' ? B.ey : B.y;
  for (let i = 0; i < 4; i++) { const pts = [q.x, q.y], x1 = tx + rand(-50, 50), y1 = ty + rand(-50, 50); for (let k = 1; k < 7; k++) pts.push(lerp(q.x, x1, k / 7) + rand(-16, 16), lerp(q.y, y1, k / 7) + rand(-16, 16)); pts.push(x1, y1); G.arcs.push({ pts, t: 0.14 }); }
  addLight(q.x, q.y, 420, '120,230,255', 0.45, 1); burst(q.x, q.y, 18, '#9ff0ff', 240, 0.6, 3); coloDirt(q.x, q.y, 14, 240);
  AU.play('bigboom', 0, q.x, q.y); AU.play('arc', 0, q.x, q.y); G.shake = Math.max(G.shake, 8);
  if (q.dead) msg('That thumper is burnt out', '#9fb6c8');
}

/* ---------- coolant tanks ---------- */
function tankHurt(q, dmg) {
  if (q.dead) return; q.hp -= dmg; q.flash = 0.1; if (q.hp < q.max * 0.6) { if (!q.leak) AU.play('hiss', 0, q.x, q.y); q.leak = 1; }
  if (q.hp <= 0) tankBurst(q);
}
function tankBurst(q) {
  const w = G.world, A = w.arena, B = arenaBoss(); q.dead = true; q.down = true; q.hp = 0; q.t0 = G.t; A.downN++; arenaUnsolid(w, q);
  A.clouds.push({ x: q.x, y: q.y, R: ARENA.CLOUD_R, t: 0, T: ARENA.CLOUD_T }); A.rings.push({ x: q.x, y: q.y, t: 0, T: 0.7, r1: ARENA.CLOUD_R * 1.25, cold: true });
  for (let i = 0; i < (fxOn() ? 34 : 14); i++) { const a = Math.random() * TAU, s = rand(60, 330), o = part(q.x, q.y, Math.cos(a) * s, Math.sin(a) * s, rand(1.2, 2.2), rand(16, 30), 'rgba(206,238,250,.5)', 0.93, 34); o.kind = 3; o.ang = a; }
  burst(q.x, q.y, 16, '#dff6ff', 260, 0.7, 3); addLight(q.x, q.y, 380, '170,225,255', 0.4, 0.9); AU.play('boom', 0, q.x, q.y); AU.play('vent', 0, q.x, q.y); G.shake = Math.max(G.shake, 6);
  stunArea(q.x, q.y, ARENA.CLOUD_R, 3, 2, 0);
  if (B && B.awake && arenaNear(B, q, ARENA.REACH)) { B.brittle = ARENA.BRITTLE; if (!bossStagger(B, ARENA.STAG, 'Frozen')) msg('Its front plate is frozen: hit it now', '#8fe0ff'); }
}
function arenaBullet(b) { // from updateBullets, the soldier's side only: true = the shot ends here
  const A = G.world.arena; if (A.kind !== 'foundry') return false;
  for (const q of A.items) {
    if (q.k !== 'tank' || q.dead || d2(b.x, b.y, q.x, q.y) > q.r * q.r) continue;
    if (!b.blast) { if (b.from === 0) { tankHurt(q, b.dmg * (b.flame ? 0.3 : 1)); G.hitMark.t = 0.18; G.hitMark.kill = q.dead; G.hitMark.kind = 'hit'; } if (!b.flame) sparkHit(b.x, b.y, b.vx, b.vy, 3, 'a'); } // sentries don't waste a tank
    return true;
  }
  return false;
}
function arenaBlast(x, y, r, dmg) { // from explode
  const A = G.world.arena; if (A.kind !== 'foundry' || !A.clouds) return;
  for (const q of A.items) if (q.k === 'tank' && !q.dead) { const d = Math.hypot(q.x - x, q.y - y) - q.r; if (d < r) tankHurt(q, dmg * (1 - 0.5 * clamp(d / r, 0, 1))); }
}

/* ---------- E ---------- */
function arenaInteract(p) {
  const A = G.world.arena; if (!A || !A.clouds) return false;
  for (const q of A.items) {
    if (q.k === 'tank' || d2(p.x, p.y, q.x, q.y) > (q.r + 34) ** 2) continue;
    if (q.k === 'rack') {
      if (q.cd > 0) { msg('Rack restocking: ' + Math.ceil(q.cd) + ' s', '#9fb6c8'); AU.play('err'); return true; }
      for (const wp of p.weapons) if (wp) wp.mags = Math.max(wp.mags, wp.def.maxMags);
      if (p.pack && p.pack.maxAmmo) p.pack.ammo = p.pack.maxAmmo;
      p.nades = Math.max(p.nades, maxNades()); p.stims = Math.min(maxStims(), p.stims + 1); q.cd = ARENA.RACK_CD;
      msg('Ammo and grenades refilled, +1 stim', '#e0c84a'); AU.play('pickup'); burst(q.x, q.y, 10, '#e0c84a', 90, 0.5, 3); return true;
    }
    if (q.dead) { msg('Burnt out', '#9fb6c8'); AU.play('err'); return true; }
    if (q.on > 0) return true;
    if (q.cd > 0) { msg('Thumper charging: ' + Math.ceil(q.cd) + ' s', '#9fb6c8'); AU.play('err'); return true; }
    q.on = ARENA.THUMP_ON; q.beat = 0.4; msg('Thumper on: get clear, it\'s coming', '#7fe8ff'); AU.play('armed', 0, q.x, q.y);
    const B = arenaBoss(); if (B && !B.awake) coloWake(B);
    return true;
  }
  return false;
}

/* ---------- card, markers ---------- */
function arenaReady(q) { return !q.dead && !(q.cd > 0) && !(q.on > 0); }
function arenaHint(B) { // the boss card's line while the fight is on ('' = the usual line)
  const A = G.world.arena; if (!A || !A.clouds || !B || !B.awake) return '';
  const worm = A.kind === 'worm', n = A.items.filter(q => q.k === (worm ? 'thumper' : 'tank') && arenaReady(q)).length;
  if (B.brittle > 0) return 'Front plate frozen · ' + Math.ceil(B.brittle) + ' s';
  if (worm && A.items.some(q => q.on > 0)) return 'Thumper running · get clear';
  return n ? (worm ? 'Thumpers stagger it · ' + n + ' ready' : 'Burst a tank beside it · ' + n + ' left') : '';
}
const ARENA_COL = { thumper: '#7fe8ff', tank: '#a8e4ff', rack: '#e0c84a' };
function arenaPoints(out) { // one edge marker: the nearest machine that is ready, during the fight
  const A = G.world.arena, B = A && A.clouds && arenaBoss(); if (!B || !B.awake || B.stag > 0) return;
  const p = G.player; let best = null, bd = 1300 * 1300;
  for (const q of A.items) { if (q.k === 'rack' || !(q.on > 0 || arenaReady(q))) continue; const d = q.on > 0 ? 0 : d2(p.x, p.y, q.x, q.y); if (d < bd) { bd = d; best = q; } }
  if (best) out.push([best.x, best.y, ARENA_COL[best.k], best.k === 'thumper' ? 'THUMPER' : 'COOLANT TANK', 1, 'out']);
}
function arenaGlyph(c, q, x, y, s) {
  c.globalAlpha = q.dead ? 0.35 : q.cd > 0 ? 0.55 : 1; c.fillStyle = 'rgba(0,0,0,.6)'; c.beginPath(); c.arc(x, y, s * 1.75, 0, TAU); c.fill(); c.fillStyle = c.strokeStyle = ARENA_COL[q.k];
  if (q.k === 'thumper') { c.fillRect(x - s * 0.35, y - s, s * 0.7, s * 1.3); c.fillRect(x - s, y + s * 0.5, s * 2, s * 0.45); }
  else if (q.k === 'tank') { c.fillRect(x - s * 0.6, y - s * 0.6, s * 1.2, s * 1.6); c.fillRect(x - s * 0.25, y - s * 1.05, s * 0.5, s * 0.4); }
  else { c.fillRect(x - s * 0.9, y - s * 0.6, s * 1.8, s * 1.2); }
  c.globalAlpha = 1;
}
function arenaMini(c, k, pulse) {
  const A = G.world.arena; if (!A || !A.clouds) return;
  c.strokeStyle = 'rgba(235,225,200,.28)'; c.lineWidth = 1; c.beginPath(); c.arc(A.x * k, A.y * k, 300 * k, 0, TAU); c.stroke();
  c.fillStyle = 'rgba(225,220,205,.75)'; for (const q of A.stones) if (!q.down) c.fillRect(q.x * k - 1, q.y * k - 1, 2, 2);
  for (const q of A.items) { arenaGlyph(c, q, q.x * k, q.y * k, 2.2); if (q.on > 0) { c.strokeStyle = 'rgba(127,232,255,' + (0.3 + 0.6 * pulse) + ')'; c.beginPath(); c.arc(q.x * k, q.y * k, 5 + pulse * 3, 0, TAU); c.stroke(); } }
}
function arenaTactical(c, ox, oy, k, label) {
  const A = G.world.arena; if (!A || !A.clouds) return;
  c.strokeStyle = 'rgba(235,225,200,.35)'; c.lineWidth = 1.5; c.setLineDash([4, 6]); c.beginPath(); c.arc(ox + A.x * k, oy + A.y * k, A.R * k, 0, TAU); c.stroke(); c.setLineDash([]);
  c.fillStyle = 'rgba(225,220,205,.85)'; for (const q of A.stones) if (!q.down) { c.beginPath(); c.arc(ox + q.x * k, oy + q.y * k, 3, 0, TAU); c.fill(); }
  c.font = '700 12px "Barlow Condensed", sans-serif';
  for (const q of A.items) { const x = ox + q.x * k, y = oy + q.y * k; arenaGlyph(c, q, x, y, 5); label((q.k === 'thumper' ? 'THUMPER' : q.k === 'tank' ? 'COOLANT' : 'SUPPLIES') + (q.dead ? ' ✕' : q.cd > 0 ? ' ' + Math.ceil(q.cd) + ' s' : ''), x, y - 13, ARENA_COL[q.k]); }
}
