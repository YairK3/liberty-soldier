/* A simulated player for the boss fights: injected into the page by tools/boss/sim.mjs, tests/playtest.mjs and tests/bosses.mjs.
   installBossPlayer({ skill }) returns { step(dt, B), stats, ... }. step() only presses what a person has: keys, the mouse, R, C, G, the
   stim key, E and typed stratagem codes. It knows what is on the screen and nothing else, `react` seconds late:
   - danger: BOSS_Z (every shape), the worm's lane, hole and body, the factory's feet and beam, enemy bolts, bile, rockets, fires and its
     own strikes. It tries eight directions at a walk, a sprint and a dive, plays each forward 1.8 s and takes the cheapest one.
   - aim: the part that this gun hurts most (the game's own coloArmour), with an aim error that wanders.
   Attacks and states it has never heard of still work: it goes by the zones, by B.* fields when they exist, and by the parts. */
function installBossPlayer(o) {
  const SKILL = {
    novice:  { react: 0.6,  miss: 0.25, aim: 0.075, dodge: 0.45, pad: 4,  stimAt: 30, typeT: 0.3,  think: 0.22, flank: 0,   weak: 0.5, run: 0.7 },
    average: { react: 0.36, miss: 0.1,  aim: 0.042, dodge: 0.75, pad: 10, stimAt: 42, typeT: 0.2,  think: 0.14, flank: 0.5, weak: 0.85, run: 0.9 },
    good:    { react: 0.22, miss: 0.03, aim: 0.02,  dodge: 0.93, pad: 15, stimAt: 50, typeT: 0.13, think: 0.09, flank: 1,   weak: 1,   run: 1 },
  };
  const K = Object.assign({}, SKILL[(o && o.skill) || 'average'] || SKILL.average, o && o.tune);
  const zones = () => (typeof BOSS_Z !== 'undefined' ? BOSS_Z : []);
  const S = { seen: new Map(), seenT: 0, planT: 0, mv: { x: 0, y: 0, k: 'walk' }, err: 0, errV: 0, errKick: 0, tgt: null, tgtT: 0, type: null, typeT: 0, stratT: 0, nadeT: 0, diveFor: null, itemT: {}, beamA: null, beamW: 0, holdT: 0, t: 0, fight: 0, dives: 0, strat: {}, useT: 0 };
  const DIRS = []; for (let i = 0; i < 8; i++) DIRS.push([Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
  const T = [0.08, 0.18, 0.3, 0.42, 0.55, 0.7, 0.9, 1.15, 1.4, 1.8];
  const worldMouse = (x, y) => { mouse.sx = w2sx(x); mouse.sy = w2sy(y, groundZ(x, y) + V25.AIM_Z); };

  /* ---- what is dangerous right now: { k, x, y, r | ang, len, half | r0, spd, band, t0, t1, dmg } , t0/t1 in seconds from now ---- */
  function dangers(B) {
    const p = G.player, L = [], ids = [], add = (id, d) => { L.push(d); ids.push(id); };
    for (const z of zones()) {
      const t0 = Math.max(0, z.tell - z.t), t1 = t0 + 0.12 + (z.hold || 0), dmg = z.dmg || 20;
      if (z.got) continue;
      if (z.k === 'disc') add(z, { k: 'disc', x: z.x, y: z.y, r: z.r, t0, t1, dmg });
      else if (z.k === 'lane') add(z, { k: 'lane', x: z.x, y: z.y, ang: z.ang, len: z.len, half: z.w / 2, t0, t1, dmg });
      else if (z.k === 'cone') add(z, { k: 'cone', x: z.x, y: z.y, ang: z.ang, half: z.half, r: z.r, t0, t1, dmg });
      else add(z, { k: 'wave', x: z.x, y: z.y, R: t0 > 0 ? z.r0 : z.R, r1: z.r1, spd: z.spd, band: z.band, t0, t1: t0 + (z.r1 - z.r0) / z.spd, dmg, z });
    }
    if (B && !B.dead) {
      if (B.kind === 'worm') {
        const LN = B.d.lane, id = 'w' + B.n + B.state;
        if (B.state === 'tell') { add(id + 'b', { k: 'disc', x: B.ex, y: B.ey, r: 104, t0: B.stT, t1: B.stT + 0.25, dmg: 55 }); if (B.mode === 'arc') add(id + 'l', { k: 'lane', x: B.ex, y: B.ey, ang: Math.atan2(B.uy, B.ux), len: LN, half: 34, t0: B.stT, t1: B.stT + 3, dmg: 41 }); }
        else if (B.state === 'arc') add(id, { k: 'lane', x: B.ex, y: B.ey, ang: Math.atan2(B.uy, B.ux), len: LN, half: 34, t0: 0, t1: 3, dmg: 41 });
        else if (coloSurfaced(B)) for (const a of B.parts) if (!a.under && a.h < B.d.H * 0.45) add('part' + (a.k || 0), { k: 'disc', x: a.gx, y: a.gy, r: a.r + 6, t0: 0, t1: 1.8, dmg: 41 });
      } else if (B.kind === 'foundry' && B.feet) {
        B.feet.forEach((f, i) => add('foot' + i, { k: 'disc', x: f.t > 0 ? f.tx : f.x, y: f.t > 0 ? f.ty : f.y, r: 34, t0: f.t > 0 ? (1 - f.t) * 0.42 : 0.4, t1: 1.6, dmg: f.t > 0 ? 34 : 14 }));
        if ((B.beamOn || B.beamTell > 0) && B.beamA != null) add('beam' + (B.n || 0), { k: 'beam', x: B.beamX0 != null ? B.beamX0 : B.x, y: B.beamY0 != null ? B.beamY0 : B.y, ang: B.beamA, w: B.beamOn ? S.beamW : 0, w2: B.beamOn ? 0 : (B.beamDir || 0) * 0.65, len: B.beamL || 800, half: 26, t0: B.beamOn ? 0 : (B.beamTell || 0) * 1.0, t1: 2.4, dmg: 45 });
      }
    }
    for (const l of G.lobs) add(l, { k: 'disc', x: l.tx, y: l.ty, r: 62, t0: l.flight - l.t, t1: l.flight - l.t + 0.1, dmg: 28 });
    for (const q of G.machRockets || []) add(q, { k: 'disc', x: q.tx, y: q.ty, r: 60, t0: 0.5, t1: 0.8, dmg: 26 });
    for (const q of G.outShells || []) if (q.t > 0) add(q, { k: 'disc', x: q.tx, y: q.ty, r: 74, t0: Math.max(0, q.flight - q.t), t1: Math.max(0, q.flight - q.t) + 0.1, dmg: 34 }); // mortar pits, ringed on the ground
    if (typeof TERR !== 'undefined') { for (const q of TERR.whirls) add(q, { k: 'disc', x: q.x, y: q.y, r: (q.r || 40) + 14, t0: 0, t1: 1.5, dmg: 20 }); for (const q of TERR.gey) if (q.st) add(q, { k: 'disc', x: q.x, y: q.y, r: 95, t0: q.st === 1 ? q.t : 0, t1: (q.st === 1 ? q.t : 0) + 1.1, dmg: 24 }); }
    for (const q of G.puddles) add(q, { k: 'disc', x: q.x, y: q.y, r: q.r, t0: 0, t1: Math.min(2, q.life), dmg: 12 });
    for (const q of G.fires) if (d2(q.x, q.y, p.x, p.y) < 500 * 500) add(q, { k: 'disc', x: q.x, y: q.y, r: q.r, t0: 0, t1: Math.min(2, q.life), dmg: 18 });
    for (const q of G.gas) add(q, { k: 'disc', x: q.x, y: q.y, r: q.r, t0: 0, t1: 2, dmg: 6 });
    for (const q of G.strikes) if (d2(q.x, q.y, p.x, p.y) < 600 * 600) add(q, { k: 'disc', x: q.x, y: q.y, r: q.r, t0: q.t, t1: q.t + 0.1, dmg: Math.min(90, q.dmg * 0.2) });
    for (const b of G.beacons) { const sh = strikeShape(b.c); if (sh && b.c.cat !== 'defense' && b.c.cat !== 'supply' && !b.c.safe) add(b, { k: 'disc', x: b.tx, y: b.ty, r: sh.r || Math.max(sh.half || 0, (sh.len || 0) * 0.5), t0: b.delay, t1: b.delay + 1.2, dmg: 60 }); }
    for (const b of G.beacons) if (b.c.pod) add(b, { k: 'disc', x: b.tx, y: b.ty, r: 46, t0: b.delay + 0.7, t1: b.delay + 1.3, dmg: 60 });
    for (const q of G.pods) if (!q.landed) add(q, { k: 'disc', x: q.x, y: q.y, r: 46, t0: Math.max(0, q.fall - 0.1), t1: q.fall + 0.1, dmg: 60 }); // its own pods land hard
    for (const n of G.nades) if (n.k !== 'smokecan' && n.k !== 'stunnade') add(n, { k: 'disc', x: n.tx, y: n.ty, r: 116, t0: Math.max(0, n.fuse), t1: Math.max(0, n.fuse) + 0.1, dmg: 50 });
    let nb = 0;
    for (const b of BULLETS) { if (!b.on || b.from !== 1) continue; const dx = p.x - b.x, dy = p.y - b.y; if (dx * dx + dy * dy > 420 * 420 || dx * b.vx + dy * b.vy < 0) continue; add(b, { k: 'shot', x: b.x, y: b.y, vx: b.vx, vy: b.vy, r: 6, t0: 0, t1: b.life, dmg: b.dmg || 10 }); if (++nb >= 14) break; }
    // reaction time, and now and then a warning that is simply missed
    const out = [], now = S.t;
    for (let i = 0; i < L.length; i++) {
      let s = S.seen.get(ids[i]); if (!s) S.seen.set(ids[i], s = { t: now, miss: Math.random() < K.miss, last: now }); s.last = now;
      if (now - s.t >= K.react * (s.miss ? 3 : 1)) out.push(L[i]);
    }
    if (now - S.seenT > 4) { S.seenT = now; for (const [k, s] of S.seen) if (now - s.last > 2) S.seen.delete(k); }
    return out;
  }
  function inside(d, x, y, t, pad) {
    if (d.k === 'shot') { const q = d2(d.x + d.vx * t, d.y + d.vy * t, x, y); if (q < 22 * 22) return true; const u = t - 0.05; return d2(d.x + d.vx * u, d.y + d.vy * u, x, y) < 22 * 22; }
    const dx = x - d.x, dy = y - d.y;
    if (d.k === 'disc') return dx * dx + dy * dy < (d.r + pad) ** 2;
    if (d.k === 'wave') return false; // judged by crossing(), below
    const ang = d.k === 'beam' ? d.ang + d.w * t + (d.w2 || 0) * Math.max(0, t - d.t0) : d.ang, ca = Math.cos(ang), sa = Math.sin(ang), f = dx * ca + dy * sa, s = Math.abs(-dx * sa + dy * ca);
    if (d.k === 'cone') { const l = Math.hypot(dx, dy); return l < d.r + pad && (l < pad || Math.abs(angDiff(ang, Math.atan2(dy, dx))) < d.half + Math.asin(Math.min(1, pad / Math.max(l, pad)))); }
    return f > -pad && f < d.len + pad && s < d.half + pad;
  }
  const waveEta = (d, x, y) => { const l = Math.hypot(x - d.x, y - d.y); return l < d.R - d.band || l > d.r1 + d.band ? -1 : d.t0 + Math.max(0, l - d.R - d.band / 2 - 9) / d.spd; };

  /* ---- where to go ---- */
  function plan(B, D, goal) {
    const p = G.player, w = G.world, pad = p.r * 0.7 + K.pad, cands = [[0, 0, 'walk', 0]];
    for (const [x, y] of DIRS) { cands.push([x, y, 'walk', 165]); if (p.stam > 0.12) cands.push([x, y, 'run', 250]); if (p.stam > 0.3 && K.run > Math.random() * 1.05 && !G.menu.open) cands.push([x, y, 'dive', 264]); }
    const slow = (curWeapon().def.heavy ? 0.85 : 1) * (G.menu.open ? 0.6 : 1) * (typeof injSpeed === 'function' ? injSpeed(p, 1) : 1);
    let best = null, bc = 1e9;
    for (const c of cands) {
      let cost = c[2] === 'run' ? 0.7 + (p.stam < 0.35 ? 2 : 0) : c[2] === 'dive' ? 3.5 : c[3] ? 0 : 0.9, wall = false;
      if (c[0] === S.mv.x && c[1] === S.mv.y && c[2] === S.mv.k) cost -= 0.5;
      const pos = [];
      for (const t of T) {
        const run = c[2] === 'dive' ? c[3] * Math.min(t, 0.45) + Math.max(0, t - 0.8) * 165 * slow : c[3] * slow * t, x = p.x + c[0] * run, y = p.y + c[1] * run;
        const off = Math.max(60 - x, 60 - y, x - w.W + 60, y - w.H + 60, 0); if (off > 0) cost += off * 0.012; // back inside the mission area
        if (!wall && c[3] && !terrainRoom(x, y, p.r - 1)) { wall = true; cost += t < 0.4 ? 9 : 2.5; }
        pos.push(wall && pos.length ? pos[pos.length - 1] : [x, y]);
      }
      for (const d of D) {
        if (d.k === 'wave') { const q = waveEta(d, pos[4][0], pos[4][1]); if (q >= 0 && q < 0.6 && c[2] === 'dive') cost += 4; continue; } // keep the dive for the ring
        for (let i = 0; i < T.length; i++) { const t = T[i]; if (t < d.t0 - 0.06 && !(i === T.length - 1 && d.t0 >= t)) continue; if (t > d.t1 + 0.05) break; if (d.k === 'beam' && c[2] === 'dive' && t < 0.45) continue; if (inside(d, pos[i][0], pos[i][1], t, pad)) { cost += d.dmg * 0.35 * (d.t0 > 1.8 ? 0.3 : 1) * (1 - 0.3 * t / 1.8); break; } }
      }
      const e = pos[pos.length - 1], m = pos[5];
      if (goal.fetch) cost += 0.035 * Math.hypot(e[0] - goal.x, e[1] - goal.y);
      else if (goal.B) {
        const l = Math.hypot(m[0] - goal.x, m[1] - goal.y);
        cost += 0.03 * Math.max(0, goal.min - l) + 0.02 * Math.max(0, l - goal.max);
        if (goal.back != null) cost += K.flank * 1.6 * (1 - Math.cos(angDiff(goal.back, Math.atan2(m[1] - goal.y, m[0] - goal.x))));
        if (goal.bait) cost += 0.02 * Math.max(0, Math.hypot(e[0] - goal.bait.x, e[1] - goal.bait.y) - 50);
        if (goal.los && !lineOfSight(m[0], m[1], goal.los.x, goal.los.y)) cost += 1.2;
      }
      for (const a of S.near) { const l = Math.hypot(m[0] - a.x, m[1] - a.y) - a.r; if (l < 70) cost += (70 - l) * 0.06; }
      if (cost < bc) { bc = cost; best = c; }
    }
    S.mv = { x: best[0], y: best[1], k: best[2] }; S.risk = bc;
    if (best[2] === 'dive') S.wantDive = true;
  }

  /* ---- what to shoot ---- */
  function gunPower(w, d) { // damage a second of continuous fire, reloads included
    if (d.arc) return d.dmg / d.rate; if (d.w2 === 'beam') return d.dmg * 1.6; if (d.w2 === 'charge') return d.dmg / (d.charge + d.cool);
    const shot = (d.dmg || 0) * (d.pellets || 1) + (d.impact || 0) + (d.blast ? d.blast.dmg * 0.8 : 0), mag = d.mag || 1;
    return shot * mag / (mag * d.rate + (d.reload || 1.2));
  }
  function worth(a, w) { // how much of this gun's damage counts on this part, from here
    const p = G.player, d = w.def, m = coloArmour(a, a.x - p.x, a.y - p.y), pen = d.impact ? d.ipen || 5 : d.pen == null ? 3 : d.pen;
    return m[1] * (pen < m[0] ? 0.08 : pen === m[0] ? 0.5 : 1);
  }
  const breakable = (B, a) => (a.role === 'leg' && B.legHp && !B.legBroke[a.k]) || (a.role === 'seg' && B.brk && B.brk[a.k] > 0 && !(B.broke || {})[a.k]);
  const usable = w => w && (w.ammo > 0 || w.mags > 0 || w.def.inf || w.def.w2 === 'charge' || w.def.w2 === 'beam');
  function pickTarget(B) {
    const p = G.player, W = p.weapons, res = { gun: p.cur, part: null, v: 0, foe: null };
    if (B && !B.dead) for (let i = 0; i < 3; i++) {
      const w = W[i]; if (!usable(w) || (w.def.w2 === 'charge' && w.cool > 1.2 && i !== p.cur)) continue;
      for (const a of B.parts) {
        if (a.hp <= 0 || a.under) continue;
        const l = Math.hypot(a.x - p.x, a.y - p.y); if (l > w.def.range * 0.95 || (w.def.blast && l < w.def.blast.r + 26 + a.r)) continue;
        let v = gunPower(w, w.def) * worth(a, w) * Math.min(1, a.r / Math.max(8, l * (K.aim + (w.def.spread || 0) * 0.5) * 1.1)) * (i === p.cur ? 1.15 : 1);
        if (a.role === 'gun') v *= 1.3; // the chin gun is worth silencing
        if (K.flank && breakable(B, a)) v *= w.def.blast || (w.def.pen || 0) >= 4 ? 3 : 1.4; // a part that can be broken off, and is cracking
        if (a === S.tgt) v *= 1.25;
        if (S.sloppy && a.role !== 'gun') v = 1 / l; // a new player shoots what is nearest
        if (v > res.v && lineOfSight(p.x, p.y, a.x, a.y)) { res.v = v; res.part = a; res.gun = i; }
      }
    }
    let fd = 1e9;
    for (const a of S.near) { const l = Math.hypot(a.x - p.x, a.y - p.y); if (l < fd && l < 420 && lineOfSight(p.x, p.y, a.x, a.y)) { fd = l; res.foe = a; res.fd = l; } }
    return res;
  }
  /* the bit of the boss a strike should land on, or null while there is nothing to hit; lead = seconds until it lands */
  function strikeSpot(B, lead) {
    if (!B || B.dead || !B.awake) return null;
    if (B.kind === 'worm') {
      if (B.gape && B.ex != null) return { x: B.ex, y: B.ey };
      const left = B.state === 'rear' ? B.hold + 0.5 : B.state === 'down' ? Math.max(B.stag || 0, B.stT || 0) : B.state === 'maw' || B.state === 'song' ? Math.max(B.hold || 0, B.stT || 0) : 0;
      if (left < lead) return null; const h = B.head; return h.under ? null : { x: h.x, y: h.y };
    }
    return { x: B.x, y: B.y };
  }

  /* ---- stratagems ---- */
  const pod = f => G.pods.find(f);
  const own = c => c.cat === 'strike' || c.cat === 'bonus';
  function wantStrat(B) { // the stratagem to call now, and where: { c, at(): {x, y} | null }
    const p = G.player, sup = p.weapons[1], away = B ? Math.atan2(p.y - B.y, p.x - B.x) : p.ang, dist = B ? Math.hypot(p.x - B.x, p.y - B.y) : 999, near = () => ({ x: p.x + Math.cos(away) * 90, y: p.y + Math.sin(away) * 90 });
    const got = new Set(G.beacons.map(b => b.c.id)), L = G.active.filter(c => c.kind !== 'extract' && c.id !== 'sunder' && callinReady(c) && !got.has(c.id));
    const weapPods = G.pods.some(q => q.kind === 'weapon' || (WEAPONS[q.kind] && !q.landed)), packPods = G.pods.some(q => q.kind === 'pack' || (PACKS[q.kind] && !q.landed));
    const supplyOut = G.pods.some(q => q.kind === 'supply' && !q.used) || got.has('resupply');
    for (const c of L) {
      if (c.cat === 'weapon' && WEAPONS[c.pod] && !weapPods && (!sup || (!sup.def.w2 && sup.ammo + sup.mags <= 0) || (sup.def.w2 === 'clip' && sup.ammo + sup.mags <= 0))) return { c, at: near };
      if (c.cat === 'pack' && !p.pack && !packPods) return { c, at: near };
      if (c.id === 'resupply' && !supplyOut) { const low = p.weapons.some(w => w && w.def.maxMags && !w.def.inf && w.mags <= w.def.maxMags * 0.3); if (low || p.stims <= 1 || p.nades <= 0) return { c, at: near }; }
    }
    if (!B) { // no giant about: a sentry and strikes on the thick of whatever is coming
      if (S.near.length < 5) return null; const foe = S.near.filter(a => d2(a.x, a.y, p.x, p.y) > 190 * 190).sort((a, b) => d2(a.x, a.y, p.x, p.y) - d2(b.x, b.y, p.x, p.y))[0];
      for (const c of L) if (c.cat === 'defense' && c.pod !== 'barrier' && c.kind === 'pod' && !EMP_DEF[c.pod]) return { c, at: near };
      if (foe) for (const c of L) if (own(c) && c.kind !== 'veil' && c.kind !== 'stun') { const sh = strikeShape(c) || { r: 60 }, q = sh.r || Math.max(60, sh.half || 60); if (q > 170) continue; return { c, r: q, at: () => { const f = S.near.filter(a => { const l = Math.hypot(a.x - p.x, a.y - p.y); return l > q + 50 && l < throwRange(c); })[0]; return f ? { x: f.x, y: f.y } : null; } }; }
      return null;
    }
    if (!B.awake || B.dead) return null;
    for (const c of L) if (c.cat === 'defense' && c.pod !== 'barrier' && c.kind === 'pod' && !EMP_DEF[c.pod] && dist < 900) return { c, at: () => ({ x: p.x + Math.cos(away + 0.6) * 130, y: p.y + Math.sin(away + 0.6) * 130 }) };
    for (const c of L) if (own(c) || c.id === 'mines') {
      const sh = strikeShape(c) || { r: 60 }, r = sh.r || Math.max(60, (sh.half || 60)), type = c.code.length * K.typeT + 0.3;
      const ready = strikeSpot(B, type + 0.4) || (B.kind === 'worm' && B.state === 'hunt' && K.typeT < 0.25 ? { x: B.x, y: B.y } : null);
      if (!ready || c.id === 'mines' || c.kind === 'veil' || c.kind === 'stun') continue;
      return { c, r, at: () => { const q = strikeSpot(B, c.delay + 0.3); if (!q) return null; const l = Math.hypot(q.x - p.x, q.y - p.y); return l > throwRange(c) + 40 || l < Math.min(r + 36, 330) ? null : q; } };
    }
    return null;
  }
  function stratStep(B, dt) {
    const p = G.player;
    if (S.type) {
      const q = S.type; S.typeT -= dt; q.t += dt;
      if (CM.ready) {
        const at = q.at(); if (at) { const e = K.aim * 0.8 * Math.hypot(at.x - p.x, at.y - p.y); worldMouse(at.x + (Math.random() - 0.5) * 2 * e, at.y + (Math.random() - 0.5) * 2 * e); if ((q.aimT = (q.aimT || 0) + dt) > 0.18) { const n = G.beacons.length; throwBeacon(); if (G.beacons.length > n) { S.strat[q.c.id] = (S.strat[q.c.id] || 0) + 1; S.type = null; } else if (q.t > 6) { CM.ready = null; S.type = null; } } return true; }
        if (q.t > 9) { CM.ready = null; S.type = null; S.stratT = 1.5; }
        return false;
      }
      if (p.dead || p.dropT > 0 || q.t > 6) { closeMenu(); S.type = null; return false; }
      if (!CM.open) openMenu();
      if (S.typeT <= 0 && CM.open) { S.typeT = K.typeT * (0.7 + Math.random() * 0.6); const ch = q.c.code[CM.input.length]; if (!ch || !q.c.code.startsWith(CM.input)) { closeMenu(); S.type = null; return false; } menuArrow(ch, 'Arrow' + { U: 'Up', D: 'Down', L: 'Left', R: 'Right' }[ch]); if (CM.ready) S.release = true; if (!CM.input && !CM.ready) { closeMenu(); S.type = null; S.stratT = 1; } }
      return false;
    }
    S.stratT -= dt;
    if (S.stratT <= 0 && !(S.risk > 9) && p.ragT <= 0) { S.stratT = 0.4; const q = wantStrat(B); if (q) { S.type = { c: q.c, at: q.at, r: q.r, t: 0 }; S.typeT = K.typeT; } }
    return false;
  }

  /* ---- things on the ground worth walking to ---- */
  function errand(B) {
    const p = G.player, up = B && B.awake && !B.dead, sup = p.weapons[1];
    let best = null, bd = 1e9; const see = (x, y, why, max) => { const l = Math.hypot(x - p.x, y - p.y); if (l < max && l < bd) { bd = l; best = { x, y, fetch: true, why }; } };
    for (const q of G.pods) {
      if (q.used || !q.landed && q.fall > 1.2) continue;
      if (q.kind === 'weapon' && (!sup || (sup.ammo + sup.mags <= 0 && sup.def.w2 !== 'charge'))) see(q.x, q.y, 'gun', 900);
      else if ((WEAPONS[q.kind] && !sup) || (PACKS[q.kind] && !p.pack) || (q.kind === 'pack' && !p.pack)) see(q.x, q.y, 'pod', 900);
      else if (q.kind === 'supply' && !q.fullMsg) see(q.x, q.y, 'supply', 700);
    }
    if (up && K.flank > 0 && G.world.arena && Array.isArray(G.world.arena.items)) for (const it of G.world.arena.items) { // arena machines and supplies: E next to them
      if (it.dead || it.used || it.broken || it.gone || it.on || it.cd > 0 || (S.itemT[it.x + ',' + it.y] || 0) > S.t) continue;
      if (/thump/i.test(it.k) && !(B.stagCd > 0) && !coloSurfaced(B)) see(it.x, it.y, it, 420);
      else if (/rack|ammo|suppl|crate|cache|med|stim/i.test(it.k) && (p.stims < 1 || p.nades < 1 || p.weapons.some(w => w && w.def.maxMags && w.mags <= 1))) see(it.x, it.y, it, 500);
    }
    if (best && bd < 40 && typeof best.why === 'object') { interact(); S.itemT[best.why.x + ',' + best.why.y] = S.t + 12; S.items = (S.items || 0) + 1; }
    return best;
  }
  const seesSolid = (p, q) => { const l = Math.hypot(q.x - p.x, q.y - p.y) || 1, k = Math.max(0, l - (q.r || 20) - 34) / l; return lineOfSight(p.x, p.y, p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k); }; // a machine is solid itself: look at its near side
  function coolant(B) { // a tank the factory is standing next to: shoot it
    if (!B || B.kind !== 'foundry' || !K.flank || B.stagCd > 0 || !G.world.arena || !Array.isArray(G.world.arena.items)) return null;
    const p = G.player; for (const it of G.world.arena.items) if (/cool|tank/i.test(it.k) && !it.dead && !it.used && !it.broken && !it.gone && d2(it.x, it.y, B.x, B.y) < 170 * 170 && d2(it.x, it.y, p.x, p.y) < 560 * 560 && d2(it.x, it.y, p.x, p.y) > 170 * 170 && seesSolid(p, it)) return it;
    return null;
  }

  /* go: { x, y } = a place to be when there is no giant (tests/playtest.mjs) */
  function step(dt, B, go) {
    const p = G.player; S.t += dt; S.dt = dt;
    for (const k in keys) keys[k] = false; mouse.down = false; mouse.consumed = false;
    if (p.dead) { S.type = null; S.mv.k = 'walk'; return; }
    if (B && (B.dead || !G.colossi.includes(B))) B = null;
    if (B && B.kind === 'foundry' && B.beamA != null) { if (S.beamA != null && B.beamOn) S.beamW = lerp(S.beamW, clamp(angDiff(S.beamA, B.beamA) / dt, -3, 3), 0.3); S.beamA = B.beamA; }
    S.near = G.aliens.filter(a => a.hp > 0 && !a.colo && !a.under && a.emerge <= 0 && !a.tut && d2(a.x, a.y, p.x, p.y) < 460 * 460 && !(a.stalk && !stalkerSeen(a)));
    const D = dangers(B);
    if (p.dropT > 0) { // steering the reinforcement pod: away from the boss and the zones
      if (p.reinforce && B) { const a = Math.atan2(p.y - B.y, p.x - B.x), l = Math.hypot(p.x - B.x, p.y - B.y); if (l < 330) press(Math.cos(a), Math.sin(a)); } return; }
    // the wandering hand
    S.errV += (-S.err * 9 - S.errV * 3.2) * dt + (Math.random() - 0.5) * K.aim * 26 * Math.sqrt(dt); S.err += S.errV * dt; S.errKick *= Math.exp(-dt * 7);
    // rings: dive when it is about to arrive
    for (const d of D) if (d.k === 'wave') {
      const eta = waveEta(d, p.x, p.y); if (eta < 0 || eta > 0.16 || d.t0 > 0.16) continue;
      let s = S.seen.get(d.z); if (!s) S.seen.set(d.z, s = { t: S.t, last: S.t }); if (s.dodge == null) s.dodge = Math.random() < K.dodge;
      if (s.dodge && !s.did && p.stam >= 0.25 && p.diveT <= 0 && p.proneT <= 0) { s.did = true; const a = Math.atan2(d.y - p.y, d.x - p.x); if (CM.open) closeMenu(); press(Math.cos(a), Math.sin(a)); startDive(); if (p.diveT > 0) S.dives++; }
    }
    if (p.hp < K.stimAt && p.stims > 0 && p.healT <= 0) { S.useT += dt; if (S.useT > K.react) { useStim(); S.useT = 0; } } else S.useT = 0;
    // a target
    S.tgtT -= dt;
    if (S.tgtT <= 0 || (S.tgt && (S.tgt.hp <= 0 || S.tgt.under))) { S.tgtT = 0.25 + K.react * 0.5; S.sloppy = Math.random() > K.weak; const was = S.tgt; S.pick = pickTarget(B); S.tgt = S.pick.part; if (S.tgt !== was) S.errKick = (Math.random() - 0.5) * K.aim * 6; }
    const P = S.pick || {}, foe = P.foe && P.foe.hp > 0 ? P.foe : null, err = errand(B), tank = coolant(B);
    const useFoe = foe && (!S.tgt || S.tgt.under || P.v < 25 || P.fd < 170 || (P.fd < 300 && foe.aggro && P.v < 120));
    let aim = null, gun = p.cur;
    if (tank) aim = tank;
    else if (useFoe) { aim = foe; const sup = p.weapons[1]; gun = usable(p.weapons[0]) ? (sup && sup.ammo > 0 && sup.def.rate < 0.12 && !sup.def.w2 ? 1 : 0) : 2; }
    else if (S.tgt && !S.tgt.under) { aim = S.tgt; gun = P.gun; }
    const w = curWeapon();
    if (gun !== p.cur && p.weapons[gun] && p.fireT <= 0.3 && !(p.reloadT > 0 && p.reloadT < 0.5) && !(w.def.w2 === 'charge' && w.charge > 0)) swapWeapon(gun);
    if (!w.def.w2 && p.reloadT <= 0 && w.mags > 0 && (w.ammo <= 0 || (!aim && w.ammo < w.def.mag * 0.5))) startReload();
    if (w.def.w2 === 'clip' && p.reloadT <= 0 && w.mags > 0 && (w.ammo <= 0 || (!aim && w.ammo < w.def.mag * 0.5))) startReload();
    // the plan
    S.planT -= dt;
    if (S.planT <= 0) {
      S.planT = K.think;
      const strikeR = S.type && S.type.r ? Math.min(r2(S.type.r) , 340) : 0, rng = w.def.range || 600;
      let goal = { x: p.x, y: p.y };
      if (err && !B && go && (S.detour = (S.detour || 0) + 0.2) > 12) err = null; // on the way home: a few errands, not a life of them
      if (err) goal = err;
      else if (!B && go) goal = { x: go.x, y: go.y, fetch: true };
      else if (B) {
        const c = B.kind === 'worm' && coloSurfaced(B) ? { x: B.head.gx, y: B.head.gy } : B, short = rng < 420;
        goal = { B, x: c.x, y: c.y, min: Math.max(short ? 130 : 210, strikeR), max: Math.max(short ? rng * 0.7 : 380, strikeR + 80), los: S.tgt || null };
        if (B.kind === 'marshal') { goal.back = B.ang + Math.PI; goal.min = Math.max(120, strikeR); } // the core on his back (04o)
        if (B.kind === 'foundry') {
          goal.back = B.ang + Math.PI;
          const A = K.flank && !(B.stag > 0) && !(B.stagCd > 4) && G.world.arena; let bd = 520 * 520;
          if (A && Array.isArray(A.items)) for (const it of A.items) if (/cool|tank/i.test(it.k) && !it.dead) { const d = d2(it.x, it.y, B.x, B.y); if (d < bd) { bd = d; const l = Math.sqrt(d) || 1; goal.bait = { x: it.x + (it.x - B.x) / l * 210, y: it.y + (it.y - B.y) / l * 210 }; } }
          if (goal.bait) goal.back = null;
        }
      }
      S.wantDive = false; plan(B, D, goal);
    }
    if (S.release) S.release = false; else press(S.mv.x, S.mv.y); // the game ignores keys held since the last code arrow until they are let go
    if (S.mv.k === 'run') keys.ShiftLeft = true;
    if (S.wantDive && p.diveT <= 0 && p.proneT <= 0 && p.ragT <= 0) { if (CM.open) closeMenu(); startDive(); S.wantDive = false; if (p.diveT > 0) S.dives++; }
    // hands: stratagems first, then grenades, then the gun
    const busy = stratStep(B, dt);
    if (busy || CM.open || CM.ready) return;
    S.nadeT -= dt;
    if (aim) {
      const k = clamp(K.react * 0.35, 0, 0.2), vx = aim.vx || 0, vy = aim.vy || 0, l0 = Math.hypot(aim.x - p.x, aim.y - p.y), fly = l0 / Math.max(300, w.def.speed || 900);
      const q = S.vel && S.vel.a === aim ? S.vel : (S.vel = { a: aim, x: aim.x, y: aim.y, vx, vy }); q.vx = lerp(q.vx, (aim.x - q.x) / dt, 0.2); q.vy = lerp(q.vy, (aim.y - q.y) / dt, 0.2); q.x = aim.x; q.y = aim.y;
      const lead = Math.min(0.8, fly) - k, tx = aim.x + clamp(q.vx, -500, 500) * lead, ty = aim.y + clamp(q.vy, -500, 500) * lead;
      const a = Math.atan2(ty - p.y, tx - p.x) + S.err + S.errKick, l = Math.hypot(tx - p.x, ty - p.y) + (w.def.blast ? 30 : 0);
      const boss = !!aim.colo, open = B && B.gape && B.ex != null;
      if (S.nadeT <= 0 && p.nades > 0 && ((open && d2(B.ex, B.ey, p.x, p.y) < 330 * 330) || (boss && l0 < 310 && l0 > 135 && worthNade(aim)) || (!boss && l0 < 300 && l0 > 135 && S.near.length > 3))) {
        const gx = open ? B.ex : aim.x, gy = open ? B.ey : aim.y; worldMouse(gx + (Math.random() - 0.5) * 60 * K.aim * 14, gy + (Math.random() - 0.5) * 60 * K.aim * 14); throwGrenade(); S.nadeT = 2.2 + Math.random(); return;
      }
      worldMouse(p.x + Math.cos(a) * l, p.y + Math.sin(a) * l);
      if (S.mv.k !== 'run' || (S.risk || 0) < 4) {
        const d = w.def;
        mouse.down = d.w2 === 'charge' ? !(w.charge >= 1 && w.over > 0.08) : d.w2 === 'beam' ? (w.heat || 0) < 0.93 : d.lock ? !!(ARS.lock.k >= 1) : l0 < (d.range || 600) + 30;
        if (d.burst && p.burstN <= 0 && p.trigLock) mouse.down = false;
      }
    }
  }
  const r2 = r => r + 60;
  function worthNade(a) { const m = coloArmour(a, a.x - G.player.x, a.y - G.player.y); return (m[1] >= 1.3 || (a.colo && a.role === 'leg' && breakable(a.colo, a))) && !(a.gx != null && a.h > 100 && a.role !== 'head'); }
  function press(x, y) { if (x > 0.3) keys.KeyD = true; if (x < -0.3) keys.KeyA = true; if (y > 0.3) keys.KeyS = true; if (y < -0.3) keys.KeyW = true; }
  return { step, S, K, dangers, inside };
}
