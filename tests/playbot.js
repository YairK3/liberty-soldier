/* The playing half of tests/playtest.mjs, loaded into the page as a classic script (it reads the game's globals).
   smartBot(B, H) returns bot(dt): it decides what a player would press this step, through the same functions the keys call.
     route   whole-map walking distances to the goal (20-unit cells, round rocks, cliffs, buildings, fences, fort walls)
     hot     is this spot about to be hit? every telegraph the game draws, own strikes included; step or dive out of it
     cast    stratagems: opens the menu, types the arrows one every 0.13 s, aims, throws the beacon
     kit     weapon that pierces the target, support pods, resupply, caches, real grenades into holes and crowds
     boss    the Diapason (stand off its lane, shoot the mouth and the lit joints) and the Escheat (circle to the core)
   H = { toScreen, typeCode, target } from playtest.mjs. One cheat is left here: a hole it stands on is sealed when it has no grenade. */
window.smartBot = function (B, H) {
  const CELL = 20, R = { w: null, t: -1, goal: null };
  const note = m => B.log.push([+(G.clock || 0).toFixed(1), '  (' + m + ')']);
  B.anoms = {}; B.casts = {}; B.dives = 0; B.nades = 0;
  const anom = (k, m) => { if (!B.anoms[k]) { B.anoms[k] = 0; note('ANOMALY ' + k + ': ' + m); } B.anoms[k]++; };

  /* ---------- the way there ---------- */
  function gridBuild() {
    const w = G.world, nx = Math.ceil(w.W / CELL), ny = Math.ceil(w.H / CELL), free = new Uint8Array(nx * ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) free[j * nx + i] = missionClear(w, (i + .5) * CELL, (j + .5) * CELL, 13) ? 1 : 0;
    const block = (x, y, r) => { for (let j = Math.max(0, (y - r) / CELL | 0); j <= Math.min(ny - 1, (y + r) / CELL | 0); j++) for (let i = Math.max(0, (x - r) / CELL | 0); i <= Math.min(nx - 1, (x + r) / CELL | 0); i++) if (d2((i + .5) * CELL, (j + .5) * CELL, x, y) < r * r) free[j * nx + i] = 0; };
    for (const m of w.maws) block(m.x, m.y, m.r + 22);
    for (const o of w.outposts || []) for (const s of o.walls || []) { const l = Math.hypot(s.x1 - s.x0, s.y1 - s.y0), n = Math.ceil(l / 10); for (let i = 0; i <= n; i++) block(s.x0 + (s.x1 - s.x0) * i / n, s.y0 + (s.y1 - s.y0) * i / n, 24); }
    Object.assign(R, { w, nx, ny, free, t: B.t, goal: null });
  }
  function flow(tx, ty) { // steps to the goal from every cell
    const { nx, ny, free } = R, D = R.D && R.D.length === free.length ? R.D.fill(0) : (R.D = new Uint16Array(free.length)), Q = R.Q && R.Q.length === free.length ? R.Q : (R.Q = new Int32Array(free.length));
    let tail = 0, best = -1;
    for (let r = 0; r <= 8 && best < 0; r++) { // the free cell nearest to the goal (a console stands against its building)
      let bd = 1e18; const ci = tx / CELL | 0, cj = ty / CELL | 0;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) if (i >= 0 && j >= 0 && i < nx && j < ny && free[j * nx + i]) { const d = d2((i + .5) * CELL, (j + .5) * CELL, tx, ty); if (d < bd) { bd = d; best = j * nx + i; } }
    }
    R.goal = { x: tx, y: ty }; R.ft = B.t;
    if (best < 0) return;
    Q[tail++] = best; D[best] = 1;
    for (let h = 0; h < tail; h++) { const c = Q[h], i = c % nx; for (const [dx, o] of [[-1, -1], [1, 1], [0, -nx], [0, nx]]) { const n = c + o; if (n < 0 || n >= free.length || i + dx < 0 || i + dx >= nx || D[n] || !free[n]) continue; D[n] = D[c] + 1; Q[tail++] = n; } }
  }
  function open(x0, y0, x1, y1) { const l = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(l / 8); for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (!R.free[(y / CELL | 0) * R.nx + (x / CELL | 0)]) return false; } return true; }
  function route(tx, ty) { // the farthest point of the way that can be walked to in a straight line; null = no way
    const p = G.player;
    if (R.w !== G.world || B.t - R.t > 12) gridBuild();
    if (!R.goal || d2(R.goal.x, R.goal.y, tx, ty) > 30 * 30 || B.t - R.ft > 6) flow(tx, ty);
    const { nx, ny, D } = R, at = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny ? D[j * nx + i] : 0;
    let i = clamp(p.x / CELL | 0, 0, nx - 1), j = clamp(p.y / CELL | 0, 0, ny - 1), off = false;
    if (!at(i, j)) { // squeezed against something: step to the nearest cell with a way
      let bd = 1e18, bi = -1, bj = 0; for (let b = j - 5; b <= j + 5; b++) for (let a = i - 5; a <= i + 5; a++) if (at(a, b)) { const d = d2((a + .5) * CELL, (b + .5) * CELL, p.x, p.y); if (d < bd) { bd = d; bi = a; bj = b; } }
      if (bi < 0) return null; i = bi; j = bj; off = true;
    }
    if (at(i, j) <= 2) return { x: tx, y: ty };
    let out = { x: (i + .5) * CELL, y: (j + .5) * CELL };
    if (off) return out;
    for (let k = 0; k < 26 && at(i, j) > 1; k++) {
      const v = at(i, j); let bi = i, bj = j, bv = v;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const n = at(i + a, j + b); if (n && n < bv && (!a || !b || (at(i + a, j) && at(i, j + b)))) { bv = n; bi = i + a; bj = j + b; } }
      if (bv === v) break;
      i = bi; j = bj; const q = { x: (i + .5) * CELL, y: (j + .5) * CELL };
      if (k > 0 && !open(p.x, p.y, q.x, q.y)) break;
      out = q;
    }
    return out;
  }

  /* ---------- what is about to hit where ---------- */
  function hot(x, y, pad = 0) {
    const p = G.player; let h = 0;
    const lane = (ax, ay, ux, uy, len, half, v) => { const u = (x - ax) * ux + (y - ay) * uy; if (u > -half && u < len && Math.abs(-(x - ax) * uy + (y - ay) * ux) < half + pad) h = Math.max(h, v); };
    const ring = (ax, ay, r, v) => { if (d2(x, y, ax, ay) < (r + pad) ** 2) h = Math.max(h, v); };
    for (const b of G.beacons) { const s = strikeShape(b.c); if (s && b.c.kind !== 'pod' && inShape(s, b.landed ? b.x : b.tx, b.landed ? b.y : b.ty, b.ang, x, y, 30 + pad)) h = Math.max(h, b.c.kind === 'nuke' ? 3 : 2); }
    for (const z of G.zones) { const s = strikeShape(z.c); if (s && z.c.kind !== 'pod' && inShape(s, z.x, z.y, z.ang, x, y, 25 + pad)) h = Math.max(h, 2); }
    for (const s of G.strikes) if (s.t < 2.5) ring(s.x, s.y, s.r + 18, 2);
    for (const l of G.lobs) ring(l.tx, l.ty, 62, 1);
    for (const s of G.outShells || []) ring(s.tx, s.ty, 80, 1);
    for (const r of G.machRockets) ring(r.tx, r.ty, 82, 2);
    for (const q of G.puddles) ring(q.x, q.y, q.r + 14, 1);
    for (const f of G.fires) ring(f.x, f.y, f.r + 14, 1);
    for (const g of G.gas) ring(g.x, g.y, g.r + 14, 1);
    for (const n of G.nades) ring(n.tx, n.ty, 105, 1);
    if (G.world.camp || G.shields.length) h = Math.min(h, 3);
    for (const a of G.aliens) {
      if (a.hp <= 0 || a.colo || !a.aggro) continue;
      if (a.alpha) { if (a.marks) for (const m of a.marks) ring(m.x, m.y, 92, 2); if (a.state === 5 || a.state === 6) lane(a.x, a.y, a.chx, a.chy, 360, a.r + 26, 2); continue; }
      if (d2(a.x, a.y, p.x, p.y) > 520 * 520) continue;
      if ((a.type === 'charger' || a.type === 'brute') && (a.state === 1 || a.state === 2)) lane(a.x, a.y, a.chx, a.chy, 480, a.r + p.r + 12, 2);
      else if (a.type === 'titan' && a.state >= 1 && d2(a.x, a.y, x, y) < 430 * 430 && Math.abs(angDiff(a.beamA, Math.atan2(y - a.y, x - a.x))) < 0.45) h = Math.max(h, 2);
      else if (a.type === 'flyer' && a.state === 1 && a.tx != null) ring(a.tx, a.ty, 50, 1);
    }
    for (const B0 of G.colossi) {
      if (B0.dead || !B0.awake) continue;
      if (B0.kind === 'worm') {
        if (B0.state === 'tell' || B0.state === 'arc' || B0.state === 'rear') { ring(B0.ex, B0.ey, B0.state === 'tell' ? 130 : 60, B0.state === 'tell' ? 2 : 1); if (B0.mode === 'arc') lane(B0.ex, B0.ey, B0.ux, B0.uy, B0.d.lane + 40, 62, B0.state === 'tell' ? 1 : 2); else lane(B0.ex, B0.ey, B0.ux, B0.uy, 170, 50, 1); }
      } else if (B0.kind === 'foundry') { ring(B0.x, B0.y, 125, 1); for (const f of B0.feet) ring(f.t > 0 ? f.tx : f.x, f.t > 0 ? f.ty : f.y, 48, f.t > 0 ? 2 : 1); }
    }
    return h;
  }
  const walk = (x, y) => x > 30 && y > 30 && x < G.world.W - 30 && y < G.world.H - 30 && missionClear(G.world, x, y, 13);
  function dodge(p, tx, ty) { // the nearest cool spot, the way there clear; ties go towards the goal
    let best = null, bs = 1e18;
    for (let k = 0; k < 16; k++) for (const d of [50, 90, 140, 200, 280, 380, 480]) {
      const a = k * TAU / 16, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      if (!walk(x, y) || !walk(p.x + Math.cos(a) * d / 2, p.y + Math.sin(a) * d / 2)) break;
      if (hot(x, y, 8)) continue;
      const s = d + Math.hypot(tx - x, ty - y) * 0.08; if (s < bs) { bs = s; best = { x, y, d }; } break;
    }
    return best;
  }

  /* ---------- stratagems ---------- */
  const STRIKE = { strafe: { min: 3, d: 120 }, precision: { min: 3, d: 125 }, cluster: { min: 5, d: 240 }, napalm: { min: 5, d: 160 }, heavy: { min: 7, d: 215 }, barrage: { min: 8, d: 320 }, laser: { min: 7, d: 140 }, gas: { min: 5, d: 190 }, stun: { min: 7, d: 60 },
    napalm2: { min: 6, d: 290 }, nuke: { min: 14, d: 430 }, creep: { min: 7, d: 200 }, lance: { min: 5, d: 100 }, battery: { min: 6, d: 260 }, salvo: { min: 6, d: 260 } };
  const big = a => a.d.hvy || a.alpha || a.big || a.type === 'brute' || a.type === 'charger' || a.type === 'titan' || a.type === 'spewer';
  const flak = (x, y) => (G.world.outposts || []).some(q => q.k === 'aa' && !q.dead && d2(x, y, q.x, q.y) < AA_R * AA_R);
  const mateNear = (x, y, r) => !!(G.world.evac && G.world.evac.cols.some(c => c.st === 'run' && d2(c.x, c.y, x, y) < r * r));
  function crowd(minD, maxD, r, lead) { // best place for a blast: { x, y, v }
    const p = G.player, L = []; let best = null;
    for (const a of G.aliens) { if (a.hp <= 0 || a.colo || a.under || a.tut || a.d.fly || !(a.aggro || G.world.nests.some(n => !n.dead && d2(n.x, n.y, a.x, a.y) < 200 * 200))) continue; const d = Math.sqrt(d2(a.x, a.y, p.x, p.y)); if (d < maxD + 250) L.push([a.x + (a.vx || 0) * lead, a.y + (a.vy || 0) * lead, a.alpha ? 6 : big(a) ? 3.2 : 1, a]); }
    for (const c of L) { const d = Math.hypot(c[0] - p.x, c[1] - p.y); if (d < minD || d > maxD) continue; let v = 0; for (const o of L) if (d2(o[0], o[1], c[0], c[1]) < r * r) v += o[2]; if (!best || v > best.v) best = { x: c[0], y: c[1], v, a: c[3] }; }
    return best;
  }
  function podSpot(p, id, d0 = 75) { for (const d of [d0, d0 + 45, d0 + 90]) for (let k = 0; k < 12; k++) { const a = p.ang + Math.PI + k * TAU / 12 * (k % 2 ? 1 : -1), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; if (walk(x, y) && !hot(x, y, 20) && !podObstruction(CALLIN_BY_ID[id], x, y, a)) return { x, y }; } return null; }
  const need = p => { const g = p.weapons[0], s = p.weapons[1]; return (g.mags <= 2 ? 2 : 0) + (s && s.mags + (s.def.mag > 1 ? 0 : s.ammo) <= 1 ? 1 : 0) + (p.stims === 0 ? 2 : 0) + (p.nades === 0 ? 1 : 0); };
  const HOLD = ['upload', 'spin', 'hub', 'camp', 'hold', 'door', 'guard', 'escort', 'boss'];
  function pick(T) { // which stratagem, and where (a function, so the throw follows the target)
    const p = G.player, w = G.world, boss = G.colossi.find(b => b.awake && !b.dead);
    for (const c of G.active) {
      if (c.kind === 'extract' || c.id === 'sunder' || !callinReady(c) || (B.noCast[c.id] || 0) > B.t) continue;
      if (c.kind === 'pod') {
        if (WEAPONS[c.pod]) { const s = p.weapons[1]; if ((!s || s.ammo + s.mags <= 0) && !B.fetch) return { c, at: () => podSpot(p, c.id), pod: true }; continue; }
        if (c.pod === 'supply') { if (need(p) >= 2) return { c, at: () => podSpot(p, c.id), pod: true }; continue; }
        if (PACKS[c.pod]) { if (!p.pack) return { c, at: () => podSpot(p, c.id), pod: true }; continue; }
        if (c.pod === 'walker' || c.pod === 'rover' || c.pod === 'barrier') continue;
        if ((G.aggroN || 0) >= (HOLD.includes(T.why) ? 3 : 6) || (boss && T.why === 'boss')) return { c, at: () => podSpot(p, c.id, c.pod === 'mortar' ? 110 : 90) };
        continue;
      }
      const S = STRIKE[c.id] || STRIKE[c.kind]; if (!S) continue;
      const range = throwRange(c), sh = strikeShape(c) || { r: 80 }, rr = sh.r ? Math.min(sh.r, 180) : 110, lead = c.delay + 0.5;
      const ok = q => q && !((c.falcon || c.id === 'napalm2') && flak(q.x, q.y)) && !mateNear(q.x, q.y, (sh.r || 160) + 70) ? q : null;
      if (boss && c.id !== 'stun' && c.id !== 'gas') { const at = () => ok(bossSpot(boss, S.d, range, lead)); if (at()) return { c, at }; }
      if (c.kind === 'nuke' && (p.stam < 0.5 || HOLD.includes(T.why))) continue;
      const hole = c.id === 'precision' || c.id === 'heavy' || c.id === 'battery' || c.id === 'barrage' || c.id === 'cluster' || c.kind === 'nuke';
      if (hole && T.why === 'nest') { const d = Math.hypot(T.x - p.x, T.y - p.y); if (d > S.d + 15 && d < range && !G.beacons.length && !G.strikes.length && ok(T)) return { c, at: () => T.h.dead ? null : T }; }
      const at = () => ok(crowd(S.d, range, rr, lead)), q = at();
      if (q && q.v >= S.min * (S.min > 4 && T.why === 'hub' ? 0.7 : 1)) return { c, at };
      if (q && q.a && big(q.a) && (c.id === 'precision' || c.id === 'lance') && q.a.aggro) return { c, at };
    }
    return null;
  }
  function bossSpot(b, minD, range, lead) {
    const p = G.player, fit = (x, y) => { const d = Math.hypot(x - p.x, y - p.y); return d > minD && d < range ? { x, y, v: 99 } : null; };
    if (b.kind === 'foundry') return fit(b.x - Math.cos(b.ang) * 70, b.y - Math.sin(b.ang) * 70); // behind it, by the core
    if (b.kind === 'worm') {
      if (b.state === 'rear' && b.hold > lead - 0.4) return fit(b.head.x, b.head.y);
      if (b.state === 'arc' && b.s < 380) { const s = clamp(b.s + b.d.arcSpd * lead - 130, 60, b.d.lane - 60), h = b.d.H * Math.sin(Math.PI * s / b.d.lane); return fit(b.ex + b.ux * s, b.ey + b.uy * s - h); }
      return null;
    }
    return b.open > 0 ? fit(b.x, b.y) : null;
  }
  B.noCast = {}; B.fetch = null;
  function castStep(dt, T, danger) { // returns true while the hands are on the arrows
    const p = G.player; let C = B.cast;
    if (!C) {
      if (danger > 1 || p.diveT > 0 || p.proneT > 0 || p.ragT > 0 || carrying() || p.emp || G.termPanel || jammed() || (B.castT = (B.castT || 0) - dt) > 0) return false;
      B.castT = 0.3; const q = pick(T); if (!q) return false;
      C = B.cast = Object.assign(q, { t: 0.2, i: 0 }); openMenu();
      if (!CM.open) { B.cast = null; return false; }
    }
    if ((danger > 1 && !CM.ready) || G.termPanel) { closeMenu(); B.cast = null; return false; }
    C.t -= dt;
    if (!CM.ready) {
      if (!CM.open) { B.cast = null; return false; }
      if (C.t > 0) return true;
      if (C.i >= C.c.code.length) { closeMenu(); B.noCast[C.c.id] = B.t + 4; B.cast = null; return false; }
      const ch = C.c.code[C.i++]; C.t = 0.13; menuArrow(ch, { U: 'ArrowUp', D: 'ArrowDown', L: 'ArrowLeft', R: 'ArrowRight' }[ch]); return true;
    }
    if (CM.ready !== C.c) { anom('wrong stratagem', C.c.id + ' typed, ' + CM.ready.id + ' ready'); cancelReady(); B.cast = null; mouse.consumed = false; return false; }
    const q = C.at(); C.wait = (C.wait || 0) + dt;
    if (q) {
      const s = H.toScreen(q.x, q.y); mouse.sx = s.x; mouse.sy = s.y; throwBeacon(); mouse.consumed = false;
      if (!CM.ready) { B.casts[C.c.id] = (B.casts[C.c.id] || 0) + 1; const b = G.beacons[G.beacons.length - 1]; if (C.pod && b) B.fetch = { x: b.tx, y: b.ty, t: 25 }; B.cast = null; B.castT = 0.6; return true; }
    }
    if (C.wait > 1.2) { cancelReady(); mouse.consumed = false; B.noCast[C.c.id] = B.t + 3; B.cast = null; }
    return true;
  }

  /* ---------- weapons ---------- */
  const shots = w => w ? w.ammo + (w.def.inf ? 99 : w.mags * w.def.mag) : 0;
  function choose(p, arm, many) { // the weapon in hand that goes through this armour
    let best = p.cur, bs = -1e9;
    for (let i = 0; i < 3; i++) {
      const w = p.weapons[i]; if (!w || shots(w) <= 0) continue;
      const d = w.def, pen = d.pen == null ? 9 : d.impact ? 5 : d.pen;
      let s = pen > arm ? 4 : pen === arm ? 2 : 0;
      if (i === 1) s += d.mag > 20 ? (many ? 1.5 : arm ? 0.6 : -0.5) : (arm >= 1 || many ? 0.5 : -3); else if (i === 2) s -= 1.6;
      if (i === p.cur) s += 0.4; if (w.ammo <= 0) s -= 0.7;
      if (s > bs) { bs = s; best = i; }
    }
    return best;
  }
  function prey(p) { // { x, y, a, arm } the thing to shoot
    let foe = null, fs = 1e18, n = 0;
    const reach = Math.min(620, curWeapon().def.range || 420);
    for (const a of G.aliens) {
      if (a.hp <= 0 || a.emerge > 0 || a.under || a.tut || (a.stalk && !stalkerSeen(a))) continue;
      if (a.colo && (!a.colo.awake || a.colo.dead)) continue;
      const dd = d2(a.x, a.y, p.x, p.y); if (dd > reach * reach || (!a.aggro && !a.colo && dd > 330 * 330)) continue;
      const arm = a.colo ? coloArmour(a, a.x - p.x, a.y - p.y)[0] : armorFrom(a, p.x, p.y);
      let s = dd;
      if (a.colo) { const f = coloArmour(a, a.x - p.x, a.y - p.y); s = f[2] === 'crit' ? dd * 0.5 + 9000 : 2e6 + dd * (4 - f[1]); if (a.role === 'gun') s = 5e5 + dd; }
      else { s *= (a.aggro ? 1 : 2.5) * (a.alpha ? 0.3 : 1) * (arm > 2 ? 2.2 : 1); if (a.aggro && dd < 700 * 700) n++; }
      if (s < fs && lineOfSight(p.x, p.y, a.x, a.y) && (!a.colo || !G.world.h25 || true)) { fs = s; foe = { a, arm }; }
    }
    B.many = n >= 6; return foe;
  }

  /* ---------- one step ---------- */
  function errand(p, T) { // a short detour for a pod or a cache
    if (T.run || carrying() || T.why === 'board' || T.why === 'arm') return null;
    if (B.fetch) { const f = B.fetch; if (f.t <= 0 || !(G.pods.some(q => !q.used && d2(q.x, q.y, f.x, f.y) < 60 * 60) || G.beacons.length)) B.fetch = null; else return { x: f.x, y: f.y, why: 'pod', tight: G.pods.some(q => q.landed && d2(q.x, q.y, f.x, f.y) < 60 * 60), keep: 90 }; }
    const at = d2(T.x, T.y, p.x, p.y), hold = HOLD.includes(T.why) && T.why !== 'boss';
    const near = (L, r) => { let b = null, bd = r * r; for (const o of L) { const d = d2(o.x, o.y, p.x, p.y); if (d < bd) { bd = d; b = o; } } return b; };
    const s = p.weapons[1], n = need(p);
    let q = near(G.pods.filter(o => o.landed && !o.used && ((o.kind === 'supply' && n > 0) || (o.kind === 'weapon' && shots(s) <= 0 && shots(o.weap) > 0) || (o.kind === 'pack' && !p.pack))), hold ? 260 : 700);
    if (q) return { x: q.x, y: q.y, why: 'pod', tight: true };
    if (n >= 1 && !hold) { q = near(G.world.caches.filter(c => !c.open && B.badCache !== c), n >= 2 ? 650 : 320); if (q) return { x: q.x, y: q.y, why: 'cache', tight: true, c: q }; }
    return null;
  }
  const far = new Map();
  function watch(dt, T, p) { // things that should never happen
    if (![p.x, p.y, p.hp, G.cam.x].every(Number.isFinite)) anom('NaN', JSON.stringify([p.x, p.y, p.hp, G.cam.x]));
    if (G.oob) { B.oob = (B.oob || 0) + dt; if (B.oob > 4) anom('out of bounds', T.why + ' at ' + (p.x | 0) + ',' + (p.y | 0)); } else B.oob = 0;
    for (const b of G.colossi) if (!b.dead) { if (b.x < 0 || b.y < 0 || b.x > G.world.W || b.y > G.world.H) anom('boss off the map', b.kind + ' ' + (b.x | 0) + ',' + (b.y | 0)); const k = b.kind + b.state; b._st = b._sk === k ? (b._st || 0) + dt : 0; b._sk = k; if (b.awake && b.kind === 'worm' && b._st > 60) { anom('worm stuck in a state', b.state + ' at ' + (b.x | 0) + ',' + (b.y | 0) + ', soldier ' + (p.x | 0) + ',' + (p.y | 0)); b._st = 0; } }
    if (B.stallK !== T.why + (T.x / 300 | 0) + (T.y / 300 | 0)) { B.stallK = T.why + (T.x / 300 | 0) + (T.y / 300 | 0); B.stallT = 0; }
    if ((B.stallT += dt) > (HOLD.includes(T.why) ? 420 : 150)) { anom('no progress', T.why + ' at ' + (T.x | 0) + ',' + (T.y | 0) + ', soldier ' + (p.x | 0) + ',' + (p.y | 0) + ', aggro ' + (G.aggroN | 0)); B.stallT = 0; }
    if ((B.farT = (B.farT || 0) + dt) > 1) { B.farT = 0; for (const a of G.aliens) if (a.hp > 0 && !a.colo && (a.x < -60 || a.y < -60 || a.x > G.world.W + 60 || a.y > G.world.H + 60 || !Number.isFinite(a.x + a.y))) { const n = (far.get(a) || 0) + 1; far.set(a, n); if (n === 8) anom('enemy off the map', a.type + ' ' + a.x + ',' + a.y); } }
  }
  function bossMove(b, p) { // where to stand against a colossus
    if (b.kind === 'worm') {
      const up = b.state === 'rear' || b.state === 'arc' || b.state === 'tell';
      if (!up) { const c = { x: G.world.W / 2, y: G.world.H / 2 }, a = Math.atan2(p.y - b.y, p.x - b.x) + 0.5; return { x: clamp(lerp(p.x + Math.cos(a) * 160, c.x, 0.04), 200, G.world.W - 200), y: clamp(lerp(p.y + Math.sin(a) * 160, c.y, 0.04), 200, G.world.H - 200) }; }
      const u = b.state === 'rear' ? 90 : clamp((p.x - b.ex) * b.ux + (p.y - b.ey) * b.uy, 120, b.d.lane - 120), v = -(p.x - b.ex) * b.uy + (p.y - b.ey) * b.ux, s = v < 0 ? -1 : 1, d = 250;
      const at = k => ({ x: b.ex + b.ux * u - b.uy * d * k, y: b.ey + b.uy * u + b.ux * d * k }), inn = o => o.x > 60 && o.y > 60 && o.x < G.world.W - 60 && o.y < G.world.H - 60, q = at(s);
      return inn(q) ? q : inn(at(-s)) ? at(-s) : { x: clamp(q.x, 60, G.world.W - 60), y: clamp(q.y, 60, G.world.H - 60) };
    }
    const a = Math.atan2(p.y - b.y, p.x - b.x), rear = b.ang + Math.PI, off = angDiff(a, rear), rr = 215; // round the hull to the core at its back
    const edge = (x, y) => x > 45 && y > 45 && x < G.world.W - 45 && y < G.world.H - 45;
    let s = Math.sign(off) || 1; B.way = B.way || 0;
    if (Math.abs(off) > 2.4 && B.way) s = B.way; else B.way = s;
    const at = k => ({ x: b.x + Math.cos(k) * rr, y: b.y + Math.sin(k) * rr }), q = at(Math.abs(off) < 0.5 ? rear : a + s * 0.5);
    if (!edge(q.x, q.y)) { if (Math.abs(off) < 1) return { x: clamp(q.x, 45, G.world.W - 45), y: clamp(q.y, 45, G.world.H - 45) }; B.way = -s; return at(a - s * 0.5); }
    return q;
  }
  return function bot(dt) {
    const p = G.player, w = G.world;
    for (const k in keys) keys[k] = false;
    mouse.down = false; mouse.rdown = false;
    if (p.dead || p.dropT > 0) { B.cast = null; if (CM.ready) cancelReady(); closeMenu(); mouse.consumed = false; return; }
    if (B.fetch) B.fetch.t -= dt;
    const main = H.target(), T = errand(p, main) || main; if (main.use || main.hold) main.tight = true;
    B.stage = T.why; B.stageT[T.why] = (B.stageT[T.why] || 0) + dt;
    watch(dt, main, p);
    let d = Math.hypot(T.x - p.x, T.y - p.y);
    const heat = p.ragT > 0 || p.diveT > 0 ? 0 : hot(p.x, p.y);
    if (p.hp < 45 && p.stims > 0 && p.healT <= 0) useStim();

    // hands: E, codes, grenades
    if (!B.cast) H.act(T, d, dt);
    if (T.why === 'cache' && d < 34) { interact(); if (!T.c.open) B.badCache = T.c; }
    if (T.why === 'camp' && w.camp.crate && w.camp.crateT <= 0 && need(p) && !p.emp) { if (d2(p.x, p.y, w.camp.crate.x, w.camp.crate.y) < 38 * 38) interact(); else { T.x = w.camp.crate.x; T.y = w.camp.crate.y; T.tight = true; d = Math.hypot(T.x - p.x, T.y - p.y); } }
    B.nadeT = (B.nadeT || 0) - dt;
    if (B.nadeT <= 0 && p.nades > 0 && !B.cast && !p.emp && !T.run && p.diveT <= 0 && p.ragT <= 0) {
      const q = T.why === 'nest' && (d < 40 || (d > 125 && d < 270 && lineOfSight(p.x, p.y, T.x, T.y))) ? T : crowd(135, 290, 85, 0.9); // nothing seen from afar: drop it in from the edge and run
      if (q && !mateNear(q.x, q.y, 170) && (q === T || q.v >= 4 || (q.a && q.a.d.armor >= 2 && big(q.a) && p.nades > 1))) { const s = H.toScreen(q.x, q.y); mouse.sx = s.x; mouse.sy = s.y; throwGrenade(); B.nades++; B.nadeT = q === T ? 2.2 : 3; }
    }
    if (T.why === 'nest' && d < 70 && !p.nades) { killHole(T.n, T.h); B.seals++; }

    // aim and fire
    const busy = castStep(dt, main, heat), foe = prey(p);
    let ax = T.x, ay = T.y;
    if (foe && !busy) {
      const a = foe.a, held = carrying();
      B.swapT = (B.swapT || 0) - dt;
      if (!held && !p.emp && B.swapT <= 0 && p.reloadT <= 0) { const i = choose(p, foe.arm, B.many); if (i !== p.cur) { swapWeapon(i); B.swapT = 1.2; } }
      const g = curWeapon(), lead = clamp(Math.sqrt(d2(a.x, a.y, p.x, p.y)) / (g.def.speed || 900), 0, 0.6);
      ax = a.x + (a.vx || 0) * lead; ay = a.y + (a.vy || 0) * lead;
      if (g.def.blast && d2(a.x, a.y, p.x, p.y) < (g.def.blast.r + 45) ** 2) { if (B.swapT <= 0) { swapWeapon(shots(p.weapons[0]) ? 0 : 2); B.swapT = 1.2; } }
      else mouse.down = (!held || g.def.oneHand) && !(g.def.burst && B.n % 4 === 0) && !mateNear(a.x, a.y, 40);
      B.fight += dt;
    } else if (!foe && !busy && !p.emp && !carrying()) { const g = curWeapon(); if (p.cur === 2 && shots(p.weapons[0]) > 0) swapWeapon(0); else if (g.ammo < g.def.mag * 0.6 && g.mags > 0 && p.reloadT <= 0) startReload(); }
    { const g = curWeapon(); if (g.ammo <= 0 && g.mags > 0 && p.reloadT <= 0 && !p.emp) startReload(); }
    if (!CM.ready) { const s = H.toScreen(ax, ay); mouse.sx = s.x; mouse.sy = s.y; }

    // the field camp's heavy gun: man it while enough of them stand in its arc, leave it when they come from behind
    if (T.why === 'camp') {
      const e = p.emp || EMP.list.find(o => o.camp && o.d.kind === 'gun' && o.hp > 0);
      if (e) {
        let inA = 0, back = 0; for (const a of G.aliens) if (a.hp > 0 && a.aggro && !a.under) { const q = d2(a.x, a.y, e.x, e.y); if (q > 640 * 640) continue; if (Math.abs(angDiff(e.base, Math.atan2(a.y - e.y, a.x - e.x))) < (e.d.arc || 1) - 0.1) inA++; else if (q < 170 * 170) back++; }
        B.manT = (B.manT || 0) - dt;
        if (p.emp) { if (B.manT <= 0 && (back > 1 || !inA || p.hp < 40)) { interact(); B.manT = 4; } }
        else if (B.manT <= 0 && inA >= 3 && !back && p.hp > 55 && !busy && !B.cast) { if (d2(p.x, p.y, e.x, e.y) < (e.d.r + 24) ** 2) { interact(); B.manT = 3; } else { T.x = e.x - Math.cos(e.base) * 34; T.y = e.y - Math.sin(e.base) * 34; T.tight = true; d = Math.hypot(T.x - p.x, T.y - p.y); } }
      }
    }
    if (p.emp) return;

    // legs
    let gx = T.x, gy = T.y, stop = T.tight ? 6 : Math.max(T.keep || 0, 45);
    const boss = T.why === 'boss' && G.colossi.find(b => b.awake && !b.dead);
    if (boss) { const q = bossMove(boss, p); gx = q.x; gy = q.y; stop = 20; }
    d = Math.hypot(gx - p.x, gy - p.y);
    let mx = 0, my = 0, go = false;
    if (d > stop) {
      const via = d < 34 ? { x: gx, y: gy } : route(gx, gy);
      if (via) { const l = Math.hypot(via.x - p.x, via.y - p.y) || 1; mx = (via.x - p.x) / l; my = (via.y - p.y) / l; go = true; }
      else { if (T === main && !boss && p.jumpT <= 0) { B.noWay = (B.noWay || 0) + dt; if (B.noWay > 3) anom('no way there', T.why + ' at ' + (gx | 0) + ',' + (gy | 0) + ' from ' + (p.x | 0) + ',' + (p.y | 0)); } mx = (gx - p.x) / d; my = (gy - p.y) / d; }
      if (via) B.noWay = 0;
    } else if (T.keep && !T.tight && d < T.keep * 0.7) { mx = -(T.x - p.x) / d; my = -(T.y - p.y) / d; }
    if (foe && !T.run && !foe.a.colo) { // keep small fry at arm's length, strafe the rest
      const a = foe.a, fx = a.x - p.x, fy = a.y - p.y, fl = Math.hypot(fx, fy) || 1, near = (big(a) ? 170 : 95) + a.r;
      if (a.aggro && fl < near && !(T.tight && d < 60) && !carrying()) { mx -= fx / fl * 1.2; my -= fy / fl * 1.2; }
      else if (!go && a.aggro && !T.tight && fl < 520) { const s = Math.sin(B.t * 1.3) > 0 ? 1 : -1; mx += -fy / fl * s * 0.7; my += fx / fl * s * 0.7; }
    }
    if (heat) { // get out of it, whatever else was planned
      const q = dodge(p, gx, gy);
      if (q) { mx = (q.x - p.x) / q.d; my = (q.y - p.y) / q.d; go = false; if (heat > 1 && q.d < 200 && p.stam > 0.35 && p.diveT <= 0 && p.proneT <= 0) B.wantDive = true; else if (heat > 1) B.sprint = true; }
    } else if (mx || my) { // don't walk into it either
      const l = Math.hypot(mx, my); if (hot(p.x + mx / l * 46, p.y + my / l * 46)) { let ok = false; for (const t of [0.8, -0.8, 1.6, -1.6]) { const c = Math.cos(t), s = Math.sin(t), nx = (mx * c - my * s) / l, ny = (mx * s + my * c) / l; if (!hot(p.x + nx * 46, p.y + ny * 46) && walk(p.x + nx * 30, p.y + ny * 30)) { mx = nx; my = ny; ok = true; break; } } if (!ok && !T.run) mx = my = 0; }
    }
    { const l = Math.hypot(mx, my); if (l > 1) { mx /= l; my /= l; } }
    B.n++;
    if (B.n % 30 === 0) { const mv = Math.hypot(p.x - B.lastX, p.y - B.lastY); if (Math.hypot(mx, my) > 0.4 && mv < 12 && !G.termPanel && !CM.open) { B.side = Math.random() < 0.5 ? 1 : -1; B.sideT = 0.6; B.sides = (B.sides || 0) + 1; if (window.__why) note('bot stuck at ' + (p.x | 0) + ',' + (p.y | 0) + ' going ' + (gx | 0) + ',' + (gy | 0) + ' ' + T.why); } B.lastX = p.x; B.lastY = p.y; }
    if (B.sideT > 0) { B.sideT -= dt; const ox = mx, oy = my; mx = -oy * B.side + ox * 0.2; my = ox * B.side + oy * 0.2; }
    if (mx > 0.35) keys.KeyD = true; if (mx < -0.35) keys.KeyA = true; if (my > 0.35) keys.KeyS = true; if (my < -0.35) keys.KeyW = true;
    if (B.wantDive) { B.wantDive = false; if (!CM.open) { const t = p.diveT; startDive(); if (p.diveT > t) B.dives++; } }
    const quiet = T.quiet && d < 330; // metal decks: walk, don't run
    if ((T.run || B.sprint || (!foe && d > 300) || (go && d > 700 && p.hp < 40)) && p.stam > 0.3 && !carrying() && !quiet) { keys.ShiftLeft = true; mouse.down = false; }
    if (T.quiet && d < 200 && !foe) keys.AltLeft = true;
    B.sprint = false;
  };
};
