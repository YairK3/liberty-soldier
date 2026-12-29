/* ===================== the Distrainer: a Tithe bailiff captain that guards a strongbox on mission 8 (optional mini-boss) =====================
   World     genMarshal(w, level) (end of genWorld, own RNG, moves nothing else) → w.marshal = { x, y, box: { x, y, open }, found, dead }.
             window.__marshal = 'off' blocks it, true puts one on any Tithe map (tests).
   Runtime   marshalStart (coloStart) makes the state object B = G.miniBoss (contract in 09c-boss-show: name, col, hp, max, ghost, phase, phases,
             x, y, kind, dead) and one part a in G.aliens with a.colo = B, so every weapon and stratagem goes through coloHit (04i-colossi).
             updateMarshal (updateColossi) runs it with the boss kit (04i-bosskit): phases, attacks, staggers, marked ground.
   Shield    B.shield = its health. While it is up and he isn't down, everything from the front (MARSHAL.arc) hits the shield (marshalBlock).
             Broken: a long stagger. Phase 2 (half health): he throws what is left of it along a marked lane and gets faster.
   Attacks   harpoon (lane that ends at cover; a dive as it fires goes under it; caught → B.pull drags the soldier in and a slam follows; a claw
             caught in the rock you hid behind staggers him), slam (disc ahead, then he is stuck), bash (shield charge along a lane, into a rock →
             stagger), whirl (phase 2: claws on their cables all round), toss (the shield, once).
   Weak spot the core on his back. He turns slowly and not at all while he recovers from an attack.
   Drawing   sheets md-* (tilted, through PL25) and mdt-* (from above) of assets/painted/p25/marshal.json, baked by tools/bake/p25/marshal.js, both
             through mdCell; mdPlain until they are in. Layout constants come from the sheets' meta. Hooks: coloStart, updateColossi,
             coloArmour, coloHit, coloWake, coloDown, coloPoints, coloLights, drawColoGround, drawColoAir (04i-colossi), genWorld (03), 10-hud. */
const MARSHAL = {
  name: 'The Distrainer', col: '#ff6a3a', rgb: '255,96,48', level: 8, r: 31, k: 1.45, hp: 30000, shield: 5000, arc: 1.05, wake: 430, leash: 1050,
  speed: [80, 122], run: 210, turn: [1.5, 2.3], reach: 620, wait: [1.35, 0.75],
  dmg: { hook: 12, slam: 36, bash: 28, whirl: 26, toss: 32 },
  show: { sub: 'Bailiff Captain', ph: ['Seizure', 'Contempt'], down: 'Repossessed', line: { 2: 'Varga: "He dropped the shield. He is faster now, and he has a second hook."' } },
};
const MARSHAL_PD = { name: MARSHAL.name, fac: 'tithe', col: MARSHAL.col, r: MARSHAL.r, hp: 1, speed: 0, dmg: 0, atk: 1, color: '#46525f', dark: '#1c2228', armor: 1, hvy: 1, mach: 1, colo: 1 };
COLO_PD.marshal = MARSHAL_PD;
const MSRC = { hook: "the Distrainer's harpoon", slam: "the Distrainer's fist", bash: "the Distrainer's shield", whirl: "the Distrainer's hooks", toss: "the Distrainer's shield" };

/* ---------- world ---------- */
function genMarshal(w, level) {
  const o = typeof window !== 'undefined' ? window.__marshal : null;
  if (o === 'off' || (!o && level !== MARSHAL.level) || w.faction !== MACH_ID || w.main === 'boss') return;
  const rnd = mulberry32((level * 48611) ^ 0xd157), keys = [w.gen, w.den, w.clutch, w.post, w.roost, w.tower, w.blackbox, w.evac, w.evac && w.evac.pad, w.heart, w.camp].concat(w.terminals, w.cells || [], w.sabotage ? w.sabotage.nodes : [], w.nests, w.pois || [], w.outposts || [], w.caches || []).filter(Boolean).concat(mxKeep(w).map(q => ({ x: q[0], y: q[1] }))), hf = w.h25;
  const near = (x, y, r) => { let n = 0; for (const q of w.rocks) if (d2(x, y, q.x, q.y) < (q.r + r) ** 2) n++; for (const q of w.props) if (d2(x, y, q.x, q.y) < (24 + r) ** 2) n++; return n; };
  const flat = (x, y, r) => { if (!hf) return true; const at = (px, py) => clamp(px / hf.cell | 0, 0, hf.nx - 1) + clamp(py / hf.cell | 0, 0, hf.ny - 1) * hf.nx, z = hf.H[at(x, y)]; for (let q = 0; q <= r; q += 24) for (let k = 0; k < 16; k++) if (Math.abs(hf.H[at(x + Math.cos(k * TAU / 16) * q, y + Math.sin(k * TAU / 16) * q)] - z) > 9) return false; return true; }; // 2.5D: level ground to fight on
  for (let i = 0; i < 2400; i++) {
    const x = 420 + rnd() * (w.W - 840), y = 420 + rnd() * (w.H - 840), f = i < 800 ? 1 : i < 1600 ? 0.8 : 0.62;
    if (d2(x, y, w.start.x, w.start.y) < (1250 * f) ** 2 || d2(x, y, w.extract.x, w.extract.y) < (950 * f) ** 2) continue;
    if (i < 1600 && d2(x, y, w.start.x, w.start.y) > 2000 * 2000) continue; // not in the far corner, if there is a choice
    if (keys.some(k => d2(x, y, k.x, k.y) < (520 * f) ** 2) || near(x, y, 120 * f) || (w.pools || []).some(q => d2(x, y, q.x, q.y) < (170 * f) ** 2) || (w.maws || []).some(q => d2(x, y, q.x, q.y) < (330 * f) ** 2)) continue;
    const c = near(x, y, 400); if (c < 3 || !flat(x, y, 190 * f)) continue; // rocks to hide behind, close by
    const a = Math.atan2(y - w.start.y, x - w.start.x), bx = x + Math.cos(a) * 96, by = y + Math.sin(a) * 96; if (near(bx, by, 26)) continue; // the box behind him, as seen from where you drop
    w.marshal = { x, y, ang: a + Math.PI, box: { x: bx, y: by, open: false }, found: false, dead: false }; return;
  }
}

/* ---------- runtime state ---------- */
function marshalOf() { const m = G.miniBoss; return m && m.kind === 'marshal' && m.w === G.world ? m : null; }
function marshalStart(w) { // from coloStart: a new mission
  if (G.miniBoss && G.miniBoss.kind === 'marshal') G.miniBoss = null;
  const q = w.marshal; if (!q || G.tut) return; q.dead = q.found = q.box.open = false; marshalIcons(); mdLoad(); if (V25.on && !MD.reg) { MD.reg = true; pl25Shadows('drawMarshal', 'drawMarshalBox', 'drawMarshalLie', 'drawMarshalToss'); }
  spawnMarshal(q.x, q.y, q.ang);
}
function spawnMarshal(x, y, ang) {
  const df = G.diff ? G.diff.hp : 1, hp = MARSHAL.hp * df, B = { kind: 'marshal', type: 'marshal', w: G.world, d: Object.assign({}, MARSHAL_PD, { hp }), name: MARSHAL.name, col: MARSHAL.col, show: MARSHAL.show, phases: BOSS_PH.marshal, x, y, r: MARSHAL.r, ang: ang == null ? Math.random() * TAU : ang, hp, max: hp, ghost: hp,
    shield: MARSHAL.shield * df, shMax: MARSHAL.shield * df, shT: 0, awake: false, dead: false, aggro: true, phase: 1, phaseT: 0, stag: 0, stagCd: 0, stagWhy: '', atk: null, atkT: 0, last: null, parts: [], t: 0, flash: 0, hitP: 0, n: 0, deadT: 0, top: 180,
    home: { x, y }, wait: 1, still: 0, lostT: 0, jam: 0, gait: 0, legA: 0, mv: 0, pose: 'rest', poseL: 'rest', kneel: 0, lean: 0, claws: [null, null], pull: null, toss: null, lie: null, spin: 0, nav: null };
  B.legA = B.ang; const a = coloPart(B, 'marshal', MARSHAL.r); a.big = true; B.a = a; G.coloN = Math.max(0, G.coloN); G.miniBoss = B; return B;
}
function marshalSync(B) { const a = B.a; a.x = a.gx = B.x; a.y = a.gy = B.y; a.ang = B.ang; a.aggro = B.awake; a.state = 0; }
function marshalWake(B) {
  B.awake = true; B.w.marshal && (B.w.marshal.found = true); B.wait = 1.5; bossShowWake(B);
  msg('The Distrainer has seen you. Get behind him!', B.col); AU.play('dropalarm', 0, B.x, B.y); AU.play('horn', 0, B.x, B.y);
  storyLine('Oath Actual: "A bailiff captain. That shield eats bullets. Hit the core on his back."');
}
function marshalSleep(B) { // you left: he goes back to his box
  B.awake = false; B.lostT = 0; bossStop(B); msg('The Distrainer went back to his box', B.col);
}

/* ---------- damage ---------- */
function marshalShieldUp(B) { return B.shield > 0 && !(B.stag > 0) && !B.dead; }
function marshalFront(B, kx, ky) { return Math.abs(angDiff(B.ang, Math.atan2(-ky, -kx))); } // 0 = hit from straight ahead
function marshalArmour(a, kx, ky) { // [armour, damage ×, kind], from coloArmour
  const B = a.colo, off = marshalFront(B, kx, ky);
  if (off > Math.PI * 0.68) return [0, 1.8, 'crit']; // the core on his back
  if (marshalShieldUp(B) && off < MARSHAL.arc) return [2, 0.25, 'hit']; // (only a guide for aiming: marshalBlock takes the hit)
  return [1, 0.7, 'hit'];
}
function marshalBlock(B, a, dmg, kx, ky, quiet, pen) { // the shield takes a hit from the front; false = it doesn't
  if (!marshalShieldUp(B) || (!kx && !ky) || marshalFront(B, kx, ky) > MARSHAL.arc) return false;
  if (!B.awake) coloWake(B);
  const w = pen == null ? 0.5 : pen <= 1 ? 0.4 : pen === 2 ? 0.7 : 1, one = bossBlast(B, Math.min(dmg, 1200) * w); B.shT = 0.12; a.flash = 0;
  if (!quiet) {
    const s = Math.atan2(-ky, -kx), hx = B.x + Math.cos(s) * 42, hy = B.y + Math.sin(s) * 42; for (let i = 0; i < 3; i++) { const ra = s + rand(-1, 1), q = part(hx, hy, Math.cos(ra) * rand(140, 280), Math.sin(ra) * rand(140, 280), 0.24, 1.8, '#ffe0a0', 0.86); q.kind = 5; }
    COMBAT.event(a, 'bounce'); AU.play('shieldhit', 1, B.x, B.y);
  }
  if (B.phaseT > 0) return true;
  B.shield -= one;
  if (B.shield <= 0) { // it breaks: the long opening
    B.shield = 0; blastFx(B.x + Math.cos(B.ang) * 30, B.y + Math.sin(B.ang) * 30, 60); AU.play('shieldbreak', 1, B.x, B.y); G.shake = Math.max(G.shake, 9); for (let i = 0; i < 18; i++) mdChip(B.x + Math.cos(B.ang) * 30, B.y + Math.sin(B.ang) * 30, B.ang);
    B.lie = { x: B.x + Math.cos(B.ang) * 74, y: B.y + Math.sin(B.ang) * 74, a: B.ang, t: G.t }; B.stagCd = 0; bossStagger(B, 6, 'Shield broken');
  }
  return true;
}
function mdChip(x, y, a) { const b = a + rand(-1.4, 1.4), s = rand(80, 300), q = part(x, y, Math.cos(b) * s, Math.sin(b) * s, rand(0.8, 1.4), rand(1.8, 3.4), Math.random() < 0.3 ? '#b98a3a' : '#59636d', 0.985); q.kind = 1; q.h = 24; q.vh = rand(60, 260); }
function marshalDown(B) { // from coloDown
  B.dead = true; B.hp = 0; B.deadT = 0; B.stag = 0; B.pull = null; B.claws[0] = B.claws[1] = null; B.toss = null; bossStop(B); bossShowDown(B); B.a.hp = 0; B.w.marshal && (B.w.marshal.dead = true);
  G.kills++; if (SAVE.acc.stop) G.stop = Math.max(G.stop || 0, 0.22); G.shake = Math.max(G.shake, 14); AU.play('heavy', 0, B.x, B.y); AU.play('mdie', 0, B.x, B.y);
  B.fx = [0.35, 0.75, 1.1]; msg('The Distrainer is down! His strongbox is open', '#7dff8a'); AU.play('sting'); storyLine('Oath Actual: "Captain down. Whatever he was holding, it is ours now."');
}

/* ---------- attacks ---------- */
const MPH = (B, v) => v[B.phase >= 2 ? 1 : 0];
function marshalTurn(B, tx, ty, rate, dt) { const d = angDiff(B.ang, Math.atan2(ty - B.y, tx - B.x)), m = rate * dt; B.ang += clamp(d, -m, m); return Math.abs(d); }
function marshalRay(x, y, a, max, o) { // how far something flies from here before cover stops it; o.rock = stopped by a rock or a cliff
  const c = Math.cos(a), s = Math.sin(a), hf = G.world.h25, far = hf ? s25Ray(x, y, c, s, max) : max, P = G.world.props; if (o) o.rock = false;
  for (let d = 30; d < max; d += 9) {
    const px = x + c * d, py = y + s * d; if (d >= far || rockHit(px, py, 0)) { if (o) o.rock = true; return d; }
    for (const q of P) if (d2(px, py, q.x, q.y) < 28 * 28) return d;
    for (const e of EMP.list) if (e.hp > 0 && empDist2(e, px, py) < 14 * 14) return d;
    for (const q of G.shields) if (d2(px, py, q.x, q.y) < q.r * q.r && d2(x, y, q.x, q.y) > q.r * q.r) return d;
  }
  return max;
}
const MRAY = { rock: false };
function marshalHook(B, p, side, tell) { // one shot of the harpoon: the lane follows you, then holds still
  const S = B.shot = { side, st: 'tell', t: 0, hit: false, caught: false };
  B[side > 0 ? 'pose' : 'poseL'] = side > 0 ? 'raise' : 'rest';
  S.z = bossZone({ k: 'lane', x: B.x, y: B.y, ang: B.ang, len: 200, w: 46, tell, dmg: MARSHAL.dmg.hook, src: MSRC.hook, fling: false, col: MARSHAL.rgb, own: B, scar: false, fx: 'light',
    follow(z, dt) { if (z.t < z.tell * 0.62) { marshalTurn(B, p.x, p.y, z.t < 0.1 ? 30 : 3.4, dt); z.ang = B.ang; } z.x = B.x; z.y = B.y; z.len = marshalRay(B.x, B.y, z.ang, MARSHAL.reach, MRAY); z.rock = MRAY.rock; },
    on(z) {
      z.len = marshalRay(B.x, B.y, z.ang, MARSHAL.reach, MRAY); z.rock = MRAY.rock; S.st = 'out'; S.t = 0; S.len = z.len; S.a = z.ang; B[side > 0 ? 'pose' : 'poseL'] = 'thrust'; B.claws[side > 0 ? 0 : 1] = { a: z.ang, d: 30, to: z.len };
      AU.play('harpoon', 0, B.x, B.y); G.shake = Math.max(G.shake, 3); if (p.diveT > 0) z.got = true; // under the cable
      const D = Math.hypot(p.x - B.x, p.y - B.y); if (z.rock && !p.dead && D > z.len - 16 && Math.abs(angDiff(z.ang, Math.atan2(p.y - B.y, p.x - B.x))) < 0.4) S.caught = true; // you were behind that rock
    },
    hit() { S.hit = true; S.len = Math.max(40, Math.hypot(p.x - B.x, p.y - B.y)); const c = B.claws[side > 0 ? 0 : 1]; if (c) c.to = S.len; if (!p.dead && !p.mech && !p.car) { if (p.emp) leaveEmplace(p, true); p.sprint = false; B.pull = { t: 0, side }; AU.play('crit', 0, p.x, p.y); if (!B.told) { B.told = true; msg('Hooked! Dive away when he lifts his fist', B.col); } } } });
}
function marshalSlam(B, tell, quick) {
  const c = Math.cos(B.ang), s = Math.sin(B.ang); B.pose = 'raise'; B.claws[0] = null;
  bossZone({ k: 'disc', x: B.x + c * 64, y: B.y + s * 64, r: 112, tell, dmg: MARSHAL.dmg.slam, src: MSRC.slam, col: MARSHAL.rgb, own: B, exact: !!quick, on(z) { B.pose = 'thrust'; B.kneel = 1; G.shake = Math.max(G.shake, 10); AU.play('boom', 0, z.x, z.y); marshalDent(z.x, z.y, z.r, 90); } });
  if (B.phase >= 2) bossZone({ k: 'wave', x: B.x + c * 64, y: B.y + s * 64, r0: 60, r1: 400, spd: 360, band: 30, tell: tell + 0.05, exact: !!quick, dmg: 20, src: MSRC.slam, col: MARSHAL.rgb, own: B });
}
function marshalDent(x, y, r, dmg) { walkerBlast(x, y, r, dmg); roverBlast(x, y, r, dmg); empBlast(x, y, r, dmg * 2); }
function marshalRest(B) { B.pose = B.poseL = 'rest'; B.kneel = 0; B.lean = 0; B.shot = null; B.claws[0] = B.claws[1] = null; B.pull = null; B.spin = 0; }
BOSS_PH.marshal = [0.5];
BOSS_ON.marshal = {
  phase(B) { marshalRest(B); B.mustToss = B.shield > 0; B.wait = 0.2; if (!B.mustToss) B.shield = 0; },
  stagger(B, sec) { marshalRest(B); B.kneel = 1; void sec; AU.play('crashstun', 0, B.x, B.y); },
  recover(B) { B.kneel = 0; B.wait = 0.5; },
};
BOSS_ATK.marshal = [
  { id: 'harpoon', cd: 4, w: (B, p, d) => d > 260 ? 3 : 1.6, can: (B, p, d) => !B.mustToss && d > 170 && d < MARSHAL.reach - 40 && lineOfSight(B.x, B.y, p.x, p.y),
    start(B, p) { B.shots = 1; marshalHook(B, p, 1, B.phase >= 2 ? 0.9 : 1.15); },
    step(B, dt, p, alive) {
      const S = B.shot; if (!S) return true; S.t += dt;
      if (S.st === 'tell') return false;
      const c = B.claws[S.side > 0 ? 0 : 1];
      if (S.st === 'out') {
        if (c) c.d = Math.min(c.to, c.d + 3400 * dt);
        if (B.pull) { // reeling the soldier in
          const q = B.pull, dx = B.x - p.x, dy = B.y - p.y, D = Math.hypot(dx, dy) || 1; q.t += dt; if (c) { c.to = c.d = D; c.a = Math.atan2(-dy, -dx); }
          const v = Math.min(480, 160 + q.t * 900) * dt, nx = p.x + dx / D * v, ny = p.y + dy / D * v;
          if (!alive || p.jumpT > 0 || p.mech || p.car || q.t > 1.6 || !terrainRoom(nx, ny, p.r - 3)) { B.pull = null; S.st = 'reel'; S.t = 0; S.need = 0.8; if (alive) AU.play('clank', 0, p.x, p.y); return false; }
          if (D < 92) { B.pull = null; if (c) B.claws[S.side > 0 ? 0 : 1] = null; B.ang = Math.atan2(p.y - B.y, p.x - B.x); marshalSlam(B, bossTell(0.95), true); S.st = 'slam'; S.t = 0; S.need = bossTell(0.95) + (B.phase >= 2 ? 0.9 : 1.4); return false; }
          p.x = nx; p.y = ny; p.vx = p.vy = 0; p.diveT = 0; return false;
        }
        if (S.t < 0.24) return false;
        if (S.caught && bossStagger(B, 3.2, 'Claw caught in the rock')) return true;
        S.st = 'reel'; S.t = 0; S.need = S.caught ? 1.9 : B.phase >= 2 ? 0.5 : 1.25; return false;
      }
      if (S.st === 'reel') {
        if (c) { c.d = Math.max(24, S.len * (1 - S.t / S.need)); if (S.t > S.need * 0.9) B.claws[S.side > 0 ? 0 : 1] = null; }
        if (S.t < S.need) return false;
        marshalRest(B); if (B.phase >= 2 && B.shots === 1 && alive && !S.hit) { B.shots = 2; marshalHook(B, p, -1, 0.75); return false; } // the second hook
        return true;
      }
      if (S.t < S.need) return false; marshalRest(B); return true;
    }, stop: marshalRest },
  { id: 'slam', cd: 1.6, w: 2.4, can: (B, p, d) => !B.mustToss && (d < 165 || B.jam > 1),
    start(B) { B.sT = bossTell(B.phase >= 2 ? 0.8 : 0.95); marshalSlam(B, B.sT, true); },
    step(B) { if (B.atkT < B.sT + (B.phase >= 2 ? 0.85 : 1.5)) return false; marshalRest(B); return true; }, stop: marshalRest },
  { id: 'bash', cd: 7, w: 2, can: (B, p, d) => B.phase === 1 && B.shield > 0 && d > 130 && d < 380 && lineOfSight(B.x, B.y, p.x, p.y),
    start(B, p) {
      B.lean = -0.6; B.run = null; AU.play('spinup', 0, B.x, B.y);
      B.bz = bossZone({ k: 'lane', x: B.x, y: B.y, ang: B.ang, len: 340, w: 86, tell: 1.05, hold: 0.5, dmg: MARSHAL.dmg.bash, src: MSRC.bash, col: MARSHAL.rgb, own: B, fx: 'dirt',
        follow(z, dt) { if (z.t < z.tell * 0.6) { marshalTurn(B, p.x, p.y, z.t < 0.1 ? 30 : 3, dt); z.ang = B.ang; } z.len = marshalRay(z.x, z.y, z.ang, 370, MRAY); z.rock = MRAY.rock; },
        on(z) { B.run = { x: z.x, y: z.y, a: z.ang, len: Math.max(0, z.len - 26), d: 0, rock: z.rock }; B.lean = 1; AU.play('heavy', 0, z.x, z.y); } });
    },
    step(B, dt) {
      const q = B.run; if (!q) return B.atkT > 6; // still marked
      if (!q.end) {
        const v = 700 * dt, nx = B.x + Math.cos(q.a) * v, ny = B.y + Math.sin(q.a) * v; q.d += v; B.mv = 1; B.gait += v;
        if (q.d < q.len && !navBlocked(nx, ny, B.r - 4, false)) { B.x = nx; B.y = ny; coloDirt(B.x, B.y, 2, 90); return false; }
        q.end = B.atkT; B.bz.hold = Math.min(B.bz.hold, B.bz.t - B.bz.tell); marshalDent(B.x, B.y, 70, 80); const wall = q.d < q.len || q.rock;
        if (wall) { G.shake = Math.max(G.shake, 9); blastFx(B.x + Math.cos(q.a) * 30, B.y + Math.sin(q.a) * 30, 36); if (bossStagger(B, 3.2, 'Ran into the rock')) return true; }
      }
      B.lean = Math.max(0, B.lean - dt * 2); if (B.atkT < q.end + 1.3) return false; marshalRest(B); return true;
    }, stop(B) { B.run = null; marshalRest(B); } },
  { id: 'whirl', ph: 2, cd: 9, w: (B, p, d) => d < 210 ? 2.6 : 1, can: (B, p, d) => !B.mustToss && d < 270,
    start(B) {
      B.pose = 'raise'; B.poseL = 'rest'; B.wT = bossTell(1.15); AU.play('spinup', 0, B.x, B.y);
      bossZone({ k: 'disc', x: B.x, y: B.y, r: 205, tell: 1.15, hold: 1, dmg: MARSHAL.dmg.whirl, src: MSRC.whirl, col: MARSHAL.rgb, own: B, fx: 'light', scar: false, on() { AU.play('harpoon', 0, B.x, B.y); marshalDent(B.x, B.y, 200, 60); } });
    },
    step(B, dt) {
      const t = B.atkT - B.wT;
      if (t < 0) { B.spin = 0; return false; }
      if (t < 1) { B.pose = B.poseL = 'thrust'; B.spin += dt * 11; const R = 200 * Math.min(1, t * 6, (1 - t) * 6 + 0.15); for (let i = 0; i < 2; i++) B.claws[i] = { a: B.ang + B.spin + i * Math.PI, d: R, to: R, free: true }; return false; }
      B.claws[0] = B.claws[1] = null; B.spin = 0; B.pose = 'thrust'; B.kneel = 1; if (t < 2.3) return false; marshalRest(B); return true; // dizzy: the core is open
    }, stop: marshalRest },
  { id: 'toss', ph: 2, cd: 0, w: 99, can: B => !!B.mustToss,
    start(B, p) {
      B.lean = -0.6; B.tz = bossZone({ k: 'lane', x: B.x, y: B.y, ang: B.ang, len: 560, w: 74, tell: 1.2, hold: 0.25, dmg: MARSHAL.dmg.toss, src: MSRC.toss, col: MARSHAL.rgb, own: B, scar: false,
        follow(z, dt) { if (z.t < z.tell * 0.6) { marshalTurn(B, p.x, p.y, z.t < 0.1 ? 30 : 3, dt); z.ang = B.ang; } z.len = marshalRay(B.x, B.y, z.ang, 560, MRAY); },
        on(z) { B.mustToss = false; B.shield = 0; B.lean = 1; B.toss = { x: B.x, y: B.y, a: z.ang, d: 30, len: Math.max(60, z.len - 16), t: 0 }; AU.play('gust', 0, B.x, B.y); AU.play('servo', 3, B.x, B.y); } });
    },
    step(B) { if (B.mustToss) return B.atkT > 6; if (!B.toEnd) B.toEnd = B.atkT; B.lean = Math.max(0, 1 - (B.atkT - B.toEnd) * 3); if (B.atkT < B.toEnd + 0.7) return false; marshalRest(B); return true; }, stop: marshalRest },
];

/* ---------- per step (from updateColossi, after the zones) ---------- */
function updateMarshal(dt) {
  const w = G.world, B = marshalOf(), q = w.marshal; if (!B) return;
  const p = G.player, alive = !p.dead && p.dropT <= 0, D = Math.hypot(p.x - B.x, p.y - B.y) || 1;
  if (B.toss) { const s = B.toss; s.t += dt; s.d = Math.min(s.len, s.d + 1500 * dt); if (s.d >= s.len) { B.lie = { x: s.x + Math.cos(s.a) * s.d, y: s.y + Math.sin(s.a) * s.d, a: s.a + 2, t: G.t }; B.toss = null; G.shake = Math.max(G.shake, 5); AU.play('tubedrop', 0, B.lie.x, B.lie.y); coloDirt(B.lie.x, B.lie.y, 10, 150); } }
  if (q && q.dead && !q.box.open && alive && d2(p.x, p.y, q.box.x, q.box.y) < 80 * 80) marshalLoot(q);
  if (q) solidRing(q.box.x, q.box.y, 21);
  if (B.dead) { B.deadT += dt; if (B.fx) for (let i = B.fx.length - 1; i >= 0; i--) if (B.deadT > B.fx[i]) { blastFx(B.x + rand(-14, 14), B.y + rand(-14, 14), 34); AU.play('boom', 0, B.x, B.y); B.fx.splice(i, 1); } if (B.deadT > 1.45 && !B.fell) { B.fell = true; blastFx(B.x, B.y, 95); AU.play('bigboom', 0, B.x, B.y); G.shake = Math.max(G.shake, 14); decal(B.x, B.y, 60, '', 4); for (let i = 0; i < 24; i++) mdChip(B.x, B.y, Math.random() * TAU); } return; }
  if (G.aliens.indexOf(B.a) < 0) { G.miniBoss = null; return; } // a test cleared the aliens
  B.t += dt; B.flash = Math.max(0, B.flash - dt); B.shT = Math.max(0, B.shT - dt); B.hitP = Math.max(0, B.hitP - dt); B.ghost = B.ghost > B.hp ? Math.max(B.hp, B.ghost - B.max * 0.25 * dt) : B.hp;
  if (q && !q.found && alive && (D < 640 || G.poiScan) && !G.tut) { q.found = true; msg('Tithe strongbox found. Its guard has a shield', B.col); }
  if (!B.awake && alive && D < MARSHAL.wake && lineOfSight(p.x, p.y, B.x, B.y)) coloWake(B);
  bossTick(B, dt); const x0 = B.x, y0 = B.y; B.still = Math.max(0, B.still - dt);
  if (B.awake) {
    const lost = !alive || d2(p.x, p.y, B.home.x, B.home.y) > MARSHAL.leash ** 2; B.lostT = lost ? B.lostT + dt : 0; if (B.lostT > 7) marshalSleep(B);
  }
  if (B.stag > 0) { /* down */ }
  else if (B.phaseT > 0) marshalTurn(B, p.x, p.y, 2, dt);
  else if (B.atk) { bossStep(B, dt, p, alive); if (!B.atk) B.wait = MPH(B, MARSHAL.wait) * rand(0.8, 1.2); }
  else if (B.awake && alive) {
    const off = marshalTurn(B, p.x, p.y, MPH(B, MARSHAL.turn), dt); B.wait -= dt;
    if (B.wait <= 0 && off < 0.5) { const a = bossPick(B, p, D); if (a) bossStart(B, a, p, D); else B.wait = 0.25; }
    if (!B.atk && D > 105) marshalWalk(B, p.x, p.y, D > 460 ? MARSHAL.run : MPH(B, MARSHAL.speed), dt); else B.jam = 0;
  } else if (!B.awake) { // on guard, or walking back
    const dh = Math.hypot(B.x - B.home.x, B.y - B.home.y);
    if (dh > 24) { marshalTurn(B, B.home.x, B.home.y, 2, dt); marshalWalk(B, B.home.x, B.home.y, 110, dt); } else if (q) B.ang += angDiff(B.ang, q.ang + Math.sin(B.t * 0.4) * 0.7) * Math.min(1, dt * 1.5);
  }
  if (!B.run || B.run.end) { const r = B.r + p.r - 6; if (alive && !p.jumpT && !p.mech && !p.car && !B.pull && D < r) { p.x = B.x + (p.x - B.x) / D * r; p.y = B.y + (p.y - B.y) / D * r; } }
  const v = Math.hypot(B.x - x0, B.y - y0) / dt; B.mv += ((v > 12 ? 1 : 0) - B.mv) * Math.min(1, dt * 12);
  if (v > 12) { const d = Math.atan2(B.y - y0, B.x - x0); B.legA += angDiff(B.legA, d) * Math.min(1, dt * 7); const g0 = B.gait; B.gait += v * dt; const st = 42 * MARSHAL.k; if ((g0 / st | 0) !== (B.gait / st | 0)) { AU.play('mstep', 1.5, B.x, B.y); if (D < 420) G.shake = Math.max(G.shake, 1.6); } }
  else if (Math.abs(angDiff(B.legA, B.ang)) > 0.6 || B.atk) B.legA += angDiff(B.legA, B.ang) * Math.min(1, dt * 6);
  marshalSync(B);
}
function marshalWalk(B, tx, ty, spd, dt) {
  const q = navWaypoint(B, tx, ty, dt, spd), gx = q ? q.x : tx, gy = q ? q.y : ty, dx = gx - B.x, dy = gy - B.y, d = Math.hypot(dx, dy) || 1, s = Math.min(d, spd * G.diff.speed * dt), ox = B.x, oy = B.y;
  B.x += dx / d * s; B.y += dy / d * s; pushOut(B, B.r); if (navBlocked(B.x, B.y, B.r - 6, false) && !navBlocked(ox, oy, B.r - 6, false)) { B.x = ox; B.y = oy; }
  B.jam = Math.hypot(B.x - ox, B.y - oy) < s * 0.3 ? B.jam + dt : 0;
}
function marshalLoot(q) { // his strongbox, once he is down
  const b = q.box, w = G.world; b.open = true; b.t = G.t; AU.play('doors', 0, b.x, b.y); AU.play('sting');
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU + 0.3, r = 46 + (i % 2) * 14; w.samples.push({ x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r, rare: i % 2 === 0 && i < 6, taken: false }); }
  for (let i = 0; i < 14; i++) { const q2 = part(b.x, b.y, rand(-120, 120), rand(-120, 120), rand(0.4, 0.9), 2, '#ffd98a', 0.9); q2.kind = 5; }
  grantBonus('nuke', 1);
}

/* ---------- card, briefing, markers, lights ---------- */
const MARSHAL_ICON = '<path d="M6 8h16v28l-8 7-8-7z"/><path class="h" d="M9 15h10v4H9zM12 24h4v8h-4z"/><path d="M30 6h9v5h-9zM28 11h13v3H28zM30 16h9v8h-9zM27 26h15l3 17h-8l-2-9-2 9h-8z"/>';
function marshalIcons() { if (typeof OBJ_ICON !== 'undefined' && !OBJ_ICON.marshal) OBJ_ICON.marshal = MARSHAL_ICON; }
function marshalCard(card) { // while he fights, and until the box is open
  const B = marshalOf(), q = G.world.marshal; if (!B || !q) return '';
  if (q.dead) return q.box.open ? '' : card('o opt marshal act', 'STRONGBOX', '', 'Walk up to it');
  if (!B.awake) return '';
  return card('o opt marshal act', 'THE DISTRAINER', Math.ceil(B.hp / B.max * 100) + '%', B.stag > 0 ? 'He is down. Hit him!' : B.shield > 0 ? 'Shield ' + Math.ceil(B.shield / B.shMax * 100) + '% · hit his back' : 'Hit the core on his back', B.hp / B.max);
}
function marshalBrief(objRow) {
  if (!G.world.marshal) return ''; marshalIcons();
  return objRow('o opt', 'marshal', 'The Distrainer', 'A bailiff captain guards a strongbox: samples and a Tactical Nuke. His shield stops shots from the front. Dive under the harpoon or hide behind a rock, then shoot the core on his back.', 'Optional');
}
function marshalPoints(out) {
  const B = marshalOf(), q = G.world.marshal; if (!q || !q.found || !B) return;
  if (!q.dead) out.push([B.x, B.y, MARSHAL.col, 'DISTRAINER', B.awake ? 2 : 1, 'marshal']); else if (!q.box.open) out.push([q.box.x, q.box.y, '#ffd34a', 'STRONGBOX', 1, 'box']);
}
function marshalLights(L, E) {
  const B = marshalOf(), q = G.world.marshal; if (!B) return;
  if (q && !q.box.open) L(q.box.x, q.box.y, 80, q.dead ? '255,205,110' : '255,90,50', 0.35);
  if (B.dead) { if (B.fell && B.deadT < 24) L(B.x, B.y, 120, '255,120,50', 0.45 * (1 - B.deadT / 24) * (0.85 + 0.15 * Math.sin(G.t * 17))); return; }
  const c = Math.cos(B.ang), s = Math.sin(B.ang), pu = B.stag > 0 ? 0.8 + 0.25 * Math.sin(G.t * 12) : 0.28; L(B.x - c * 52, B.y - s * 52, 120, '255,140,60', pu); if (!V25.on) E(B.x - c * 33, B.y - s * 33 - 26, 12, '255,150,60', pu); // 2.5D: the sheets' own glow layer
  for (const k of B.claws) if (k) { L(B.x + Math.cos(k.a) * k.d, B.y + Math.sin(k.a) * k.d, 70, '255,90,50', 0.4); }
}

/* ---------- drawing: one set of parts for both views ---------- */
const MD = { at: null, wait: false, KY: Math.sin(76 / 180 * Math.PI), KZ: Math.cos(76 / 180 * Math.PI), sh: false, fl: 0, reg: false, P: { x: 0, y: 0 } };
GEAR.sets.push('marshal'); GEAR.sheets.push(w => w && w.marshal ? ['md-'] : []); // 2.5D: PL25 loads the layouts and, on this mission only, the sheets
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'marshal', files: (b, w) => { w = w || G.world; return !V25.on && w && w.marshal && MD.at ? mdFiles() : []; } });
function mdFiles() { const L = []; for (const n in MD.at) if (n.startsWith('mdt-')) { L.push('p25/' + n); if (MD.at[n].layers.includes('s')) L.push('p25/' + n + '-s'); } return L; }
function mdLoad() { // the top-down sheets: layouts, then the images, when a map has him
  if (V25.on || MD.wait) { if (MD.at && !V25.on) for (const n of mdFiles()) pimg(n); return; } MD.wait = true;
  fetch(PAINT.base + 'p25/marshal.json?v=' + (window.__VER || 1)).then(r => r.ok ? r.json() : null).then(m => { if (!m) return; MD.at = m; if (G.world && G.world.marshal) for (const n of mdFiles()) pimg(n); }).catch(() => { MD.wait = false; });
}
function mdReady() { if (V25.on) return P25.on && PL25.ready && paintOn() && pl25Ok('md-body', 'md-legs', 'md-armr', 'md-arml', 'md-shield'); if (!MD.at || !paintOn()) return false; for (const n of ['body', 'legs', 'armr', 'arml', 'shield']) if (!pimg('p25/mdt-' + n)) return false; return true; }
function mdMeta(n) { return (V25.on ? PL25.meta['md-' + n] : MD.at['mdt-' + n].meta) || {}; }
function mdYaw(a, n) { const i = Math.round(a / TAU * n) % n; return i < 0 ? i + n : i; }
/* cell i of a part, its origin dx, dy (world axes) and z above the ground from where he stands */
function mdCell(n, i, dx, dy, z, k) {
  if (V25.on) { pl25Cell('md-' + n, i, dx, dy, z, null, k); return; }
  const A = MD.at['mdt-' + n], im = A && pimg('p25/mdt-' + n); if (!im) return;
  if (MD.sh) { const c = A.scells && A.scells[i], s = pimg('p25/mdt-' + n + '-s'); if (!c || !s || c[2] < 3) return; const f = k / A.sppu; ctx.drawImage(s, c[0], c[1], c[2], c[3], dx + z * 0.5 - c[4] * f, dy + z * 0.5 - c[5] * f, c[2] * f, c[3] * f); return; }
  const c = A.cells[i], f = k / A.ppu; if (c[2] < 3) return; const x = dx - c[4] * f, y = dy * MD.KY - z * MD.KZ - c[5] * f;
  ctx.drawImage(im, c[0], c[1], c[2], c[3], x, y, c[2] * f, c[3] * f);
  if (MD.fl > 0) { const go = ctx.globalCompositeOperation, ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * MD.fl; ctx.drawImage(im, c[0], c[1], c[2], c[3], x, y, c[2] * f, c[3] * f); ctx.globalCompositeOperation = go; ctx.globalAlpha = ga; }
}
function mdAt(x, y, z) { const q = MD.P; q.x = x; q.y = V25.on ? y * V25.KY - z * V25.KZ : y * MD.KY - z * MD.KZ; return q; } // a point (world axes) in the drawing frame
function mdBegin(x, y) { if (V25.on) pl25Begin(x, y, 0); else { ctx.save(); ctx.translate(x, y); } }
function mdEnd() { if (V25.on) pl25End(); else ctx.restore(); }
function mdLamp(x, y, z, rgb, r, al) { const q = mdAt(x, y, z), go = ctx.globalCompositeOperation, ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * al; ctx.drawImage(lightSprite(rgb), q.x - r, q.y - r, r * 2, r * 2); ctx.globalAlpha = ga; ctx.globalCompositeOperation = go; }
function mdShade() { return V25.on ? PL25.shade : MD.sh; }

function mdBody(B) {
  if (!mdReady()) { if (!mdShade()) mdPlain(B); return true; }
  const k = MARSHAL.k, c = Math.cos(B.ang), s = Math.sin(B.ang), LM = mdMeta('legs'), shade = mdShade();
  if (B.fell) { // the wreck
    mdBegin(B.x, B.y); if (V25.on) { PL25.ga = clamp(1 - B.deadT / 25, 0, 1); } mdCell('dead', mdYaw(B.ang, 16), 0, 0, 0, k); mdEnd();
    if (!shade && G.state === 'play' && B.deadT < 40 && Math.random() < 0.12) { const m = mdMeta('dead').smoke || [20, 0, 18]; if (V25.on) ti25Smoke(B.x + c * m[0], B.y + s * m[0], m[2], 9, 0.45); else { const q = part(B.x + rand(-8, 8), B.y + rand(-8, 8), rand(4, 18), rand(-24, -10), rand(1.2, 2), 9, 'rgba(40,38,38,.4)', 0.96, 16); q.kind = 3; } }
    return true;
  }
  const down = B.kneel > 0 || B.dead, i = mdYaw(B.ang, 32), li = mdYaw(B.legA, 16), f = down ? LM.kneel : B.mv < 0.35 ? LM.stand : (Math.floor(B.gait / k / LM.step * 3) % 6 + 6) % 6;
  B.bob = (B.bob || 0) + (LM.bob[f] - (B.bob || 0)) * 0.35; const z = B.bob * k, jit = B.dead ? Math.sin(G.t * 60) * 1.6 : B.phaseT > 0 ? Math.sin(G.t * 47) * 1 : 0, ln = (B.lean || 0) * 9 * k, bx = c * ln + jit, by = s * ln; // lunge and recoil
  const armp = B.pose === 'raise' ? 2 : B.pose === 'thrust' ? 1 : 0, shd = B.shield > 0, front = s > 0.02, hot = B.stag > 0 || B.dead;
  mdBegin(B.x, B.y); const fl = Math.min(0.55, B.flash * 7); MD.fl = fl; if (V25.on) { pl25Fade(B, B.x, B.y, B.r, 120 * k); PL25.fl = fl; PL25.ga = hot ? 1 : 0.85; }
  mdCell('legs', f * LM.yaws + li, 0, 0, 0, k);
  const sh = () => { if (!shd) return; const g = V25.on ? PL25.fl : 0; if (B.shT > 0) { MD.fl = B.shT * 4; if (V25.on) PL25.fl = B.shT * 4; } mdCell('shield', i, bx, by, z, k); MD.fl = fl; if (V25.on) PL25.fl = g; };
  if (!front) sh();
  mdCell('body', i, bx, by, z, k); mdCell('armr', armp * 32 + i, bx, by, z, k); if (!shd) mdCell('arml', (B.poseL === 'thrust' ? 32 : 0) + i, bx, by, z, k);
  if (front) sh();
  if (!shade) {
    const m = mdMeta('body'), at = v => [(v[0] * c - v[1] * s) * k + bx, (v[0] * s + v[1] * c) * k + by, v[2] * k + z], C = at(m.core), e = at(m.eye), pu = 0.5 + 0.5 * Math.sin(G.t * (hot ? 14 : 4));
    if (s < 0.35 || !V25.on) mdLamp(C[0], C[1], C[2], '255,140,50', (hot ? 26 : 14) * k, (hot ? 0.5 : 0.22) + (hot ? 0.4 : 0.2) * pu); // the weak spot breathes
    if (s > -0.2) mdLamp(e[0], e[1], e[2], '255,50,30', (B.awake ? 9 : 6) * k, B.dead ? 0.2 : 0.4 + 0.25 * pu);
  }
  mdEnd(); MD.fl = 0;
  if (!shade) for (let j = 0; j < 2; j++) if (B.claws[j]) mdClaw(B, B.claws[j], j, z, bx, by, c, s);
  return true;
}
function mdClaw(B, q, j, z, bx, by, c, s) { // a claw at the end of its cable
  const k = MARSHAL.k, M = mdMeta(j ? 'arml' : 'armr'), h = M.hand[M.poses.indexOf('thrust')], hx = (h[0] * c - h[1] * s) * k + bx, hy = (h[0] * s + h[1] * c) * k + by, hz = h[2] * k + z;
  const ex = Math.cos(q.a) * q.d, ey = Math.sin(q.a) * q.d, near = B.pull ? 30 : 22, f = clamp(q.d / 200, 0, 1), ez = q.free ? 34 : lerp(hz, near, f), a = q.free ? q.a + 0.5 : q.a, gz = V25.on ? (groundZ(B.x + ex, B.y + ey) - groundZ(B.x, B.y)) * f : 0;
  mdBegin(B.x, B.y); const A = mdAt(hx, hy, hz), x0 = A.x, y0 = A.y, E1 = mdAt(ex, ey, ez + gz), x1 = E1.x, y1 = E1.y, sag = B.pull || q.free ? 0 : 6 + 10 * f, mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + sag;
  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.28)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x0 + 10, mdAt(hx, hy, 0).y + 6); ctx.lineTo(mdAt(ex, ey, gz).x + 8, mdAt(ex, ey, gz).y + 6); ctx.stroke(); // its shadow
  for (const [wd, col] of [[4.2, '#14171a'], [2.4, '#8d98a2'], [0.9, '#e6ecf0']]) { ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke(); }
  ctx.lineCap = 'butt'; if (V25.on) { PL25.fl = 0; PL25.a = 1; } mdCell('claw', mdYaw(a, 16), ex, ey, ez + gz - 10 * 1.25, 1.25); mdLamp(ex, ey, ez + gz, '255,70,40', 16, 0.5); mdEnd();
}
function mdPlain(B) { // until the sheets are in
  const c = MARSHAL.k; ctx.save(); if (V25.on) { v25Up(ctx, B.x, B.y, groundZ(B.x, B.y)); ctx.scale(1, V25.KY); } else ctx.translate(B.x, B.y); ctx.rotate(B.ang); ctx.scale(c, c); if (B.dead) ctx.globalAlpha *= 0.7;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(-16, -22, 46, 60); ctx.fillStyle = '#2c343c'; ctx.fillRect(-14, -20, 28, 40); ctx.fillStyle = '#46525f'; ctx.fillRect(-10, -30, 20, 60); ctx.fillStyle = '#b98a3a'; ctx.fillRect(-10, -31, 20, 4); ctx.fillRect(-10, 27, 20, 4);
  ctx.fillStyle = '#ff9a3a'; ctx.beginPath(); ctx.arc(-16, 0, 7, 0, TAU); ctx.fill(); ctx.fillStyle = '#39434d'; ctx.beginPath(); ctx.arc(2, 0, 9, 0, TAU); ctx.fill(); ctx.fillStyle = '#ff4030'; ctx.fillRect(8, -1, 4, 5); ctx.fillStyle = '#6a747e'; ctx.fillRect(4, 22, 26, 9);
  if (B.shield > 0) { ctx.fillStyle = B.shT > 0 ? '#fff' : '#5b6671'; ctx.fillRect(24, -26, 6, 42); ctx.fillStyle = '#b98a3a'; ctx.fillRect(24, -27, 6, 3); ctx.fillRect(24, 14, 6, 3); }
  ctx.restore();
  for (const q of B.claws) if (q) { const g0 = V25.on ? v25Lift(groundZ(B.x, B.y)) : 0; ctx.strokeStyle = '#8d98a2'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(B.x, B.y + g0); ctx.lineTo(B.x + Math.cos(q.a) * q.d, B.y + Math.sin(q.a) * q.d + g0); ctx.stroke(); }
}
function mdBox(b) {
  const q = G.world.marshal, ok = V25.on ? P25.on && PL25.ready && paintOn() && pl25Ok('md-box') : MD.at && paintOn() && pimg('p25/mdt-box'), shade = mdShade();
  if (!ok) { if (!shade) { ctx.save(); v25Up(ctx, b.x, b.y, groundZ(b.x, b.y)); ctx.fillStyle = '#39434d'; ctx.fillRect(-22, -14, 44, 26); ctx.fillStyle = b.open ? '#ffb45a' : '#8c2417'; ctx.fillRect(-22, -4, 44, 6); ctx.restore(); } return true; }
  mdBegin(b.x, b.y); MD.fl = 0; mdCell('box', b.open ? 1 : 0, 0, 0, 0, 1); if (!shade && q.dead) mdLamp(0, 0, 18, '255,200,100', b.open ? 30 : 38, b.open ? 0.35 : 0.4 + 0.25 * Math.sin(G.t * 5)); mdEnd(); return true;
}
function mdLay(a, x, y, z) { const i = mdYaw(a, 16), b = i / 16 * TAU, k = MARSHAL.k, m = mdMeta('lie').at; mdCell('lie', i, x - (m[0] * Math.cos(b) - m[1] * Math.sin(b)) * k, y - (m[0] * Math.sin(b) + m[1] * Math.cos(b)) * k, z, k); } // turns about its own middle
function mdLie(q) { if (V25.on ? !(P25.on && PL25.ready && pl25Ok('md-lie')) : !MD.at || !pimg('p25/mdt-lie')) return true; mdBegin(q.x, q.y); MD.fl = 0; mdLay(q.a, 0, 0, 0); mdEnd(); return true; }
function mdToss(s) { if (V25.on ? !(P25.on && PL25.ready && pl25Ok('md-lie')) : !MD.at || !pimg('p25/mdt-lie')) return true; mdBegin(s.x, s.y); MD.fl = 0; mdLay(s.a + s.t * 22, Math.cos(s.a) * s.d, Math.sin(s.a) * s.d, 48 * (1 - s.d / s.len * 0.8)); mdEnd(); return true; }
function drawMarshal(B) { if (V25.on) { ctx.save(); mdBody(B); ctx.restore(); PL25.fl = 0; } else mdTwice(mdBody, B); }
function drawMarshalBox(b) { if (V25.on) { ctx.save(); mdBox(b); ctx.restore(); } else mdTwice(mdBox, b); }
function drawMarshalLie(q) { if (V25.on) { ctx.save(); mdLie(q); ctx.restore(); } else mdTwice(mdLie, q); }
function drawMarshalToss(s) { if (V25.on) { ctx.save(); mdToss(s); ctx.restore(); } else mdTwice(mdToss, s); }
function mdTwice(fn, e) { MD.sh = true; fn(e); MD.sh = false; fn(e); } // from above: the shadow, then the thing
function drawMarshalGround(vis) { // from drawColoGround; queued by depth in 2.5D
  const B = marshalOf(); if (!B) return; const q = G.world.marshal, s = B.toss;
  if (B.lie && vis(B.lie.x, B.lie.y, 80)) v25Put(drawMarshalLie, B.lie); if (q && vis(q.box.x, q.box.y, 80)) v25Put(drawMarshalBox, q.box);
  if (vis(B.x, B.y, B.claws[0] || B.claws[1] ? 700 : 230)) v25Put(drawMarshal, B); if (s && vis(s.x, s.y, 700)) { if (V25.on) V25Q.add(v25Key(s.y + Math.sin(s.a) * s.d, 40), drawMarshalToss, s); else drawMarshalToss(s); }
}
