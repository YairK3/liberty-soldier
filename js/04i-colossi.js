/* ===================== colossi: one giant per faction (the final boss of each campaign path, see campBoss in 04f) =====================
   Brood: the Diapason, a tunnelling worm. It hunts you underground as a moving mound, then either bursts up and arcs across a
   telegraphed lane (the low ends of the arc smash and fling whatever they cross) or rears up out of a hole and spits bile.
   Weak points: its open mouth and the joints that glow in a wave down its body; plates shrug off small arms.
   Tithe: the Escheat, a walking factory on four legs. Drops Bailiff squads from its belly (the belly is soft while open),
   a chin gun that can be shot off, a hot core at the back; its front plate stops all but the heaviest rounds.
   Coda: the Fermata, a hovering conductor. It holds the shields of every Coda near it full and fires orb fans; its shell opens
   for a few seconds after each fan.
   Each colossus is one boss object (G.colossi) plus "parts": plain entries in G.aliens flagged a.colo (head, segments, body,
   legs, gun), so bullets, blasts, stratagems, sentries, the walker, the rover and the arc thrower all find them through the
   usual grid. damageAlien hands every hit on a part to coloHit (armour per part, damage goes to the boss). Parts never die on
   their own; coloDown removes them all at once.
   Hooks: damageAlien (coloHit), updateAliens (parts skip the AI), spawnAlien (parts don't count against the bug cap),
   drawAlien (parts aren't drawn there), genObjectives (genColossus), objStart (coloStart), updateObjectives (updateColossi),
   objPoints (coloPoints), objLights (coloLights), 09-render draw (drawColoGround, drawColoAir) and drawTelegraphs (coloMarks:
   lanes, rings and the boss health bar), 10-hud (coloCard, coloBrief, ocIcon), 11-main musicMood (boss music via a.big).
   Debug/tests: spawnColossus(kind, x, y); window.__colossus = 'worm' | 'foundry' | 'fermata' | 'off' forces or blocks it. */
const COLO = {
  worm: { name: 'Diapason', fac: 'bugs', col: '#ff8a3a', hp: 7000, segs: 11, gap: 30, segR: 23, headR: 30, H: 140, lane: 820, arcSpd: 380, dig: 230, tell: 1.5, dmg: 55,
    tip: 'Optional. A huge burrowing worm. Watch the ground: move out of the red lane. Shoot its mouth and the glowing joints with heavy weapons and explosives.' },
  foundry: { name: 'Escheat', fac: 'tithe', col: '#ff5a48', hp: 8500, r: 54, speed: 34, turn: 0.35, gunHp: 1600, gap: 17, dmg: 34,
    tip: 'Optional. A walking factory that drops Bailiff squads. Shoot off its chin gun, hit the belly while it is open or the core at the back. Explosives at the legs.' },
  fermata: { name: 'Fermata', fac: 'coda', col: '#d68cff', hp: 6000, r: 46, H: 70, speed: 60, dmg: 14, shieldR: 520,
    tip: 'Optional. A hovering conductor that keeps nearby Coda shields full. Its shell opens after each volley: hit it then.' },
};
const COLO_KIND = { bugs: 'worm', tithe: 'foundry', coda: 'fermata' };
const BOSS_HP = 2.25; // hp multiplier when a colossus is a campaign path's final boss
const COLO_LAIR = 760; // waking range from the lair / the colossus
G.colossi = []; G.coloN = 0;
if (typeof ORDER_TYPES !== 'undefined' && !ORDER_TYPES.some(o => o.k === 'colossus')) ORDER_TYPES.push({ k: 'colossus', text: n => 'Kill ' + n + ' giants', goal: 2, min: 6 }); // Major Order

/* part templates (not in ALIENS, so no bestiary, mix or swap code sees them). hvy: counts as a heavy everywhere (rover, beacons). */
const COLO_PD = {
  head: { name: 'Diapason', r: 30, hp: 1, speed: 0, dmg: 0, atk: 1, color: '#7a4a2a', dark: '#2a160a', armor: 3, hvy: 1, colo: 1 },
  seg: { name: 'Diapason', r: 23, hp: 1, speed: 0, dmg: 0, atk: 1, color: '#6a4026', dark: '#2a160a', armor: 4, hvy: 1, colo: 1 },
  body: { name: 'Escheat', r: 54, hp: 1, speed: 0, dmg: 0, atk: 1, color: '#7c858e', dark: '#262b31', armor: 3, front: 4, rear: 1, hvy: 1, colo: 1 },
  leg: { name: 'Escheat', r: 19, hp: 1, speed: 0, dmg: 0, atk: 1, color: '#6a737c', dark: '#22272c', armor: 3, hvy: 1, colo: 1 },
  gun: { name: 'Escheat chin gun', r: 16, hp: 1, speed: 0, dmg: 0, atk: 1, color: '#8a949e', dark: '#2a3036', armor: 2, hvy: 1, colo: 1 },
  shell: { name: 'Fermata', r: 46, hp: 1, speed: 0, dmg: 0, atk: 1, color: '#c9b8ff', dark: '#3a2a5a', armor: 4, hvy: 1, colo: 1 },
};

/* ---------- world: where it waits (own RNG, so the seeded layout never shifts) ---------- */
function genColossus(w, level, clear) {
  const o = typeof window !== 'undefined' ? window.__colossus : null;
  if (o === 'off') return;
  const kind = COLO_KIND[w.faction || 'bugs'];
  if (!kind || (o && o !== kind && COLO[o] && COLO[o].fac !== (w.faction || 'bugs'))) return;
  const rnd = mulberry32((level * 31337) ^ 0xc0105);
  rnd(); const ex = rnd() < 0.6;
  if (w.main === 'boss' && w.den) { w.colo = { kind, x: w.den.x, y: w.den.y, dead: false, ex: false, boss: true }; genArena(w, level); return; } // the path's final world: the giant is the main objective
  if (!o) return; // the giants only appear on a campaign path's boss world now (or when a test forces one)
  const keys = [w.start, w.extract, w.tower, w.gen, w.den, w.clutch, w.post, w.roost, w.evac, w.evac && w.evac.pad, w.heart].concat(w.terminals, w.cells || [], w.sabotage ? w.sabotage.nodes : [], w.nests).filter(Boolean);
  for (let i = 0; i < 400; i++) {
    const x = 400 + rnd() * (w.W - 800), y = 400 + rnd() * (w.H - 800);
    if (d2(x, y, w.start.x, w.start.y) < 1300 * 1300 || d2(x, y, w.extract.x, w.extract.y) < 800 * 800) continue;
    if (keys.some(k => d2(x, y, k.x, k.y) < 420 * 420) || (clear && !clear(x, y, 40))) continue;
    w.colo = { kind, x, y, dead: false, ex };
    return;
  }
}
function coloStart(w) {
  G.colossi = []; G.coloN = 0; bossKitReset(); arenaStart(w);
  if (!w.colo || w.colo.dead || G.tut) return;
  const B = spawnColossus(w.colo.kind, w.colo.x, w.colo.y);
  if (B) B.lair = w.colo;
  if (B && w.colo.boss) { B.hp = B.max = B.ghost = B.max * BOSS_HP; B.boss = true; } // a final boss: tougher than the optional giant
}

/* ---------- spawning ---------- */
function coloPart(B, role, r) {
  const a = { type: 'colo_' + role, d: COLO_PD[role], x: B.x, y: B.y, vx: 0, vy: 0, r, hp: 1e9, max: 1e9, atkT: 0, aggro: false, ang: 0, wanderT: 0, wx: B.x, wy: B.y,
    state: 0, stT: 0, chx: 0, chy: 0, flash: 0, emerge: 0, leg: 0, side: 1, colo: B, role, h: 0, gx: B.x, gy: B.y };
  G.aliens.push(a); B.parts.push(a); G.coloN++;
  return a;
}
function spawnColossus(kind, x, y) {
  const d = COLO[kind]; if (!d || !G.world) return null;
  const hp = d.hp * (G.diff ? G.diff.hp : 1) * (1 + (lvlScale(G.level || 1) - 1) * 0.05);
  const B = { kind, d, x, y, ang: Math.random() * TAU, hp, max: hp, ghost: hp, awake: false, dead: false, phase: 1, phaseT: 0, stag: 0, stagCd: 0, atk: null, atkT: 0, last: null, parts: [], state: 'idle', stT: 2, t: 0, flash: 0, hitP: 0, n: 0, deadT: 0, lair: null, mine: [] };
  if (kind === 'worm') {
    B.head = coloPart(B, 'head', d.headR); B.head.big = true;
    for (let i = 0; i < d.segs; i++) coloPart(B, 'seg', d.segR - Math.max(0, i - d.segs + 4) * 2.5).k = i + 1;
    for (const a of B.parts) a.under = true;
    B.s = 0; B.ux = 1; B.uy = 0; B.ex = x; B.ey = y; B.trail = [];
    if (typeof d25Preload === 'function') d25Preload(); // 2.5D art (09b-diapason25), only with the 2.5D view on
  } else if (kind === 'foundry') {
    B.body = coloPart(B, 'body', d.r); B.body.big = true;
    B.legs = []; B.feet = []; B.lift = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) { const L = coloPart(B, 'leg', 19); L.k = i; B.legs.push(L); const f = foundryFootHome(B, i); B.feet.push({ x: f.x, y: f.y, fx: f.x, fy: f.y, tx: f.x, ty: f.y, t: 0 }); }
    B.gun = coloPart(B, 'gun', 16); B.gunHp = d.gunHp * (G.diff ? G.diff.hp : 1); B.gunA = B.ang; B.gunT = 2; B.burst = 0;
    B.dropT = 8; B.tell = 0; B.open = 0; B.spawned = 0; B.walkT = 0; B.wp = 0;
    if (typeof e25Preload === 'function') e25Preload(); // 2.5D art (09b-escheat25), only with the 2.5D view on
  } else {
    B.shell = coloPart(B, 'shell', d.r); B.shell.big = true;
    B.volT = 4; B.vol = 0; B.open = 0; B.bob = 0; B.wp = 0;
  }
  coloPlace(B, 0);
  G.colossi.push(B);
  return B;
}
function coloPlace(B) { // put the parts where the boss is (on spawn; the updates keep them there)
  if (B.kind === 'worm') { B.trail = [{ x: B.x, y: B.y }]; wormPlace(B); }
  else if (B.kind === 'foundry') foundryPlace(B);
  else { B.h = B.d.H; B.shell.x = B.x; B.shell.y = B.y - B.h * 0.5; }
}
function coloMove(B, x, y) {
  const dx = x - B.x, dy = y - B.y; B.x = x; B.y = y;
  if (B.kind === 'foundry') for (const f of B.feet) { f.x += dx; f.y += dy; f.fx += dx; f.fy += dy; f.tx += dx; f.ty += dy; }
  coloPlace(B);
}
function coloWake(B, why) {
  if (B.awake || B.dead) return;
  B.awake = true; B.seenT = 0; bossShowWake(B);
  if (B.kind === 'worm') { B.state = 'hunt'; B.stT = 1.2; }
  const d = B.d;
  msg(why || (B.kind === 'worm' ? 'The ground is moving. The Diapason is awake!' : B.kind === 'foundry' ? 'The Escheat has seen you!' : 'The Fermata is conducting. Bring it down!'), d.col);
  AU.play(B.kind === 'foundry' ? 'dropalarm' : B.kind === 'worm' ? 'rumble' : 'riftopen', 0, B.x, B.y); AU.play('roar', 0, B.x, B.y);
  storyLine(B.kind === 'worm' ? 'Varga: "That is not a tremor. That is one animal. Heavy weapons, now."' : B.kind === 'foundry' ? 'Oath Actual: "A walking factory. Kill the gun, then go for the core."' : 'Oath Actual: "The big one is holding their shields up. Silence it."');
}

/* ---------- damage (from damageAlien) ---------- */
function coloArmour(a, kx, ky) {
  const B = a.colo, r = a.role;
  if (B.stag > 0 && r !== 'gun') return [1, BOSS_K.stagMul, 'crit']; // staggered (04i-bosskit)
  if (r === 'head') return B.state === 'rear' ? [2, 1.8, 'crit'] : [3, 1.5, 'crit']; // the mouth: wide open while it rears
  if (r === 'seg') return coloGlow(B, a.k) > 0.55 ? [2, 1.3, 'crit'] : [4, 0.5, 'hit']; // a glowing joint, or plate (plates soak half, so one blast across many segments isn't a multi-kill)
  if (r === 'leg') return [3, 0.3, 'hit'];
  if (r === 'gun') return [2, 1, 'hit'];
  if (r === 'body') {
    if (B.open > 0) return [1, 1.5, 'crit']; // belly open while it drops troops
    if (B.brittle > 0) return [1, 1.2, 'crit']; // frozen by a coolant tank (06f)
    const off = Math.abs(angDiff(B.ang, Math.atan2(-ky, -kx)));
    if (off > Math.PI * 0.75) return [2, 1.3, 'crit']; // the hot core at the back: needs a gun that pierces light armour
    return off < Math.PI / 3 ? [4, 1, 'hit'] : [3, 1, 'hit'];
  }
  if (r === 'shell') return B.open > 0 ? [0, 1.8, 'crit'] : [4, 1, 'hit'];
  return [3, 1, 'hit'];
}
function coloGlow(B, k) { return 0.5 + 0.5 * Math.sin(B.t * 3.2 - k * 0.9); } // a wave of light runs down the joints
function coloHit(a, dmg, kx, ky, quiet, pen) {
  const B = a.colo;
  if (!B || B.dead || a.under || a.hp <= 0) return 'bounce';
  const am = coloArmour(a, kx, ky), arm = am[0];
  let kind = am[2], f = am[1];
  if (B.stag > 0) f = Math.max(f, BOSS_K.stagMul); // staggered: open everywhere
  if (pen == null) pen = 3; // fire, lasers, pod crush: treated as a medium-heavy hit
  dmg = Math.min(dmg, 2500); // a pod lands on a part: big, not a one-shot
  if (pen < arm) { f *= 0.08; kind = 'bounce'; } // small arms barely scratch it
  else if (pen === arm) { f *= 0.5; if (kind !== 'crit') kind = 'half'; }
  const dealt = dmg * f;
  a.flash = 0.08; B.flash = 0.08;
  if (!B.awake) coloWake(B);
  if (!quiet) {
    const kl = Math.hypot(kx, ky) || 1, hx = a.x - kx / kl * a.r * 0.7, hy = a.y - ky / kl * a.r * 0.7;
    if (kind === 'bounce') { for (let i = 0; i < 3; i++) { const ra = Math.atan2(-ky, -kx) + rand(-1, 1); part(hx, hy, Math.cos(ra) * rand(150, 300), Math.sin(ra) * rand(150, 300), 0.22, 1.8, '#fff2b0', 0.85); } AU.play('ping', 0, a.x, a.y); }
    else if (B.kind === 'worm') { ichor(hx, hy, kx, ky, kind === 'crit' ? 6 : 3, Math.random() < 0.5 ? '#d8901e' : '#a8620e', 200); AU.play(kind === 'crit' ? 'crit' : 'hit', 0, a.x, a.y); }
    else { for (let i = 0; i < 3; i++) { const ra = Math.atan2(-ky, -kx) + rand(-0.8, 0.8); const q = part(hx, hy, Math.cos(ra) * rand(120, 260), Math.sin(ra) * rand(120, 260), 0.3, 2, B.kind === 'fermata' ? '#e8c8ff' : '#ffc870', 0.86); q.kind = 5; } AU.play(kind === 'crit' ? 'crit' : 'hit', 0, a.x, a.y); }
  }
  if (a.role === 'gun') { // the chin gun has its own armour and health
    B.gunHp -= dealt;
    if (B.gunHp <= 0) {
      a.hp = 0; G.coloN = Math.max(0, G.coloN - 1); B.gunDead = true;
      blastFx(a.x, a.y, 50); burst(a.x, a.y, 16, '#8a949e', 200, 0.8, 3);
      msg('Chin gun down!', B.d.col); AU.play('mdie', 0, a.x, a.y); G.shake = Math.max(G.shake, 6);
    }
    return kind;
  }
  if (bossHurt(B, bossBlast(B, dealt))) coloDown(B, kx, ky); // 04i-bosskit: phases, and one wound per blast
  return kind;
}

/* ---------- death ---------- */
function coloDown(B, kx, ky) {
  if (B.dead) return;
  B.dead = true; B.hp = 0; B.deadT = 0; B.stag = 0; bossStop(B); bossShowDown(B);
  for (const a of B.parts) if (a.hp > 0) { a.hp = 0; }
  G.coloN = 0; for (const o of G.colossi) if (!o.dead) for (const a of o.parts) if (a.hp > 0) G.coloN++;
  if (B.lair) B.lair.dead = true;
  G.kills++; orderTick('colossus', 1);
  const x = B.kind === 'worm' ? B.head.x : B.x, y = B.kind === 'worm' ? B.head.y : B.y;
  if (SAVE.acc.stop) G.stop = Math.max(G.stop || 0, 0.32); // a long beat of hitstop
  G.shake = Math.max(G.shake, 24); G.flash = Math.max(G.flash || 0, 0.3); AU.muffle(1.2);
  blastFx(x, y, 120); AU.play('bigboom', 0, x, y); AU.play('heavy', 0, x, y);
  B.fx = []; // a chain of blasts down the body over the next 1.4 s (visual only)
  for (const a of B.parts) B.fx.push({ x: a.x, y: a.y, t: rand(0.1, 1.4) });
  const w = G.world; // samples spill out where it fell
  w.samples.push({ x: x + 22, y, rare: true, taken: false }, { x: x - 22, y: y + 10, rare: false, taken: false }, { x, y: y - 24, rare: false, taken: false }, { x: x + 6, y: y + 28, rare: false, taken: false });
  msg(B.d.name + ' down! It dropped samples', '#7dff8a'); AU.play('sting');
  storyLine(B.kind === 'worm' ? 'Varga: "It stopped singing. Grab what spilled out of it."' : B.kind === 'foundry' ? 'Oath Actual: "Factory is scrap. Good work."' : 'Varga: "The conductor is down. Hear that? Nothing."');
  if (B.kind === 'worm') for (const a of B.parts) { a.dh = a.h; } // the surfaced body slumps to the ground
}

/* ---------- per frame (from updateObjectives) ---------- */
function updateColossi(dt) {
  updateBossZones(dt); updateBossShow(dt); updateArena(dt); // 04i-bosskit, 09c, 06f
  const L = G.colossi; if (!L || !L.length) return;
  const p = G.player, alive = !p.dead && p.dropT <= 0;
  let n = 0;
  for (let i = L.length - 1; i >= 0; i--) {
    const B = L[i];
    if (B.kind === 'worm' && typeof is25d === 'function' && is25d()) d25Tick(B, dt); // 09b-diapason25: dirt and the slam in 2.5D (cosmetic)
    if (B.kind === 'foundry' && typeof is25d === 'function' && is25d()) e25Tick(B, dt); // 09b-escheat25: smoke, dust and weight (cosmetic)
    if (B.dead) { coloDeadTick(B, dt); continue; }
    if (B.parts[0].hp > 0 && G.aliens.indexOf(B.parts[0]) < 0) { L.splice(i, 1); continue; } // a test cleared the aliens
    B.t += dt; B.flash = Math.max(0, B.flash - dt); B.hitP = Math.max(0, B.hitP - dt);
    B.ghost = B.ghost > B.hp ? Math.max(B.hp, B.ghost - B.max * 0.25 * dt) : B.hp;
    if (!B.awake && !G.tut) {
      const dd = d2(p.x, p.y, B.x, B.y);
      if (alive && dd < COLO_LAIR * COLO_LAIR) coloWake(B);
      else if (B.lair && B.lair.ex && G.extractT >= 0 && G.extractT < 45) { // it comes for the pad: start it just out of sight
        const d = Math.sqrt(dd); if (d > 1300) coloMove(B, p.x + (B.x - p.x) / d * 1100, p.y + (B.y - p.y) / d * 1100);
        coloWake(B, B.d.name + ' is coming for the pad!');
      }
    }
    bossTick(B, dt);
    if (B.kind === 'worm') updateWorm(B, dt, arenaLure(B) || p, alive); // a running thumper draws it (06f)
    else if (B.kind === 'foundry') updateFoundry(B, dt, p, alive);
    else updateFermata(B, dt, p, alive);
    for (const a of B.parts) if (a.hp > 0) n++;
  }
  G.coloN = n;
}
function coloDeadTick(B, dt) {
  B.deadT += dt;
  if (B.fx) for (let i = B.fx.length - 1; i >= 0; i--) { const f = B.fx[i]; f.t -= dt; if (f.t <= 0) { blastFx(f.x + rand(-10, 10), f.y + rand(-10, 10), rand(40, 70)); if (Math.random() < 0.5) AU.play('boom', 0, f.x, f.y); B.fx.splice(i, 1); } }
  if (B.kind === 'worm') for (const a of B.parts) if (a.dh > 0) { a.dh = Math.max(0, a.dh - dt * 160); a.y = a.gy - a.dh; if (a.dh === 0) { decal(a.gx, a.gy, a.r * 1.4, 'rgba(230,160,30,.4)', 1); G.shake = Math.max(G.shake, 3); a.dh = -1; } }
  if (B.kind === 'fermata' && B.h > 0) { B.h = Math.max(0, B.h - dt * 90); if (B.h === 0 && !B.crashed) { B.crashed = true; blastFx(B.x, B.y, 80); decal(B.x, B.y, 60, '', 4); G.shake = Math.max(G.shake, 12); } }
}

/* something big hits the ground at (x, y): the soldier is hurt and flung, other factions' small units crushed and heavies hurt, parked machines dented */
function coloSmash(B, x, y, r, dmg, src, fling) {
  const p = G.player;
  if (!p.dead && p.dropT <= 0 && p.jumpT <= 0 && B.hitP <= 0 && d2(x, y, p.x, p.y) < (r + p.r) ** 2) {
    B.hitP = 0.9;
    const hp0 = p.hp; G.hitBy = src; hurtPlayer(dmg, false, x, y); G.hitBy = null;
    const d = Math.hypot(p.x - x, p.y - y) || 1, ux = d > 1 ? (p.x - x) / d : Math.cos(B.ang + 1.57), uy = d > 1 ? (p.y - y) / d : Math.sin(B.ang + 1.57);
    if (!p.dead && !p.mech && !p.car && fling !== false) { p.ragT = 0.6; p.diveT = 0; p.proneT = 0; p.ragAng = p.ang; p.rvx = ux * 560; p.rvy = uy * 560; p.spin = (Math.random() < 0.5 ? -1 : 1) * rand(10, 18); p.ragLand = 1; }
    else { p.vx += ux * 400; p.vy += uy * 400; }
    if (!p.dead && typeof injHit === 'function') injHit(hp0 - p.hp, 'blast', true);
  }
  G.ally = true; // the colossus's own victims are not your kills
  queryAliens(x, y, r + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]]; if (a.hp <= 0 || a.colo || a.under || a.emerge > 0 || d2(x, y, a.x, a.y) > (r + a.r) ** 2) continue;
    if ((a.d.mach ? 'tithe' : a.d.coda ? 'coda' : 'bugs') === B.d.fac) continue; // it never treads on its own side
    const d = Math.hypot(a.x - x, a.y - y) || 1;
    if (a.r <= 16 && !a.d.hvy) damageAlien(a, 500, (a.x - x) / d * 900, (a.y - y) / d * 900, true);
    else damageAlien(a, dmg * 3, (a.x - x) / d * 600, (a.y - y) / d * 600, true, 4);
  }
  G.ally = false;
  walkerBlast(x, y, r, dmg * 1.5); roverBlast(x, y, r, dmg * 1.5); empBlast(x, y, r, dmg * 1.5);
}
function coloDirt(x, y, n, sp) {
  const w = G.world, dc = 'rgba(' + hexRgb(w.pal.ground) + ',.42)', hi = fxOn();
  n = Math.ceil(n * (hi ? 1 : 0.5));
  for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = rand(0.3, 1) * sp; const q = part(x + rand(-10, 10), y + rand(-10, 10), Math.cos(a) * s, Math.sin(a) * s, rand(1, 1.6), rand(2, 3.6), i % 3 ? w.pal.pebble || '#3a3028' : '#5a4632', 0.985); q.kind = 1; q.h = 3; q.vh = rand(200, 460); }
  for (let i = 0; i < n / 2; i++) { const a = Math.random() * TAU, s = rand(60, 160); const q = part(x, y, Math.cos(a) * s, Math.sin(a) * s, rand(1, 1.8), rand(10, 16), dc, 0.92, 26); q.kind = 3; q.ang = Math.random() * TAU; }
}

/* ---------- the Fermata (Coda conductor) ---------- */
function updateFermata(B, dt, p, alive) {
  const d = B.d, w = G.world, dx = p.x - B.x, dy = p.y - B.y, dist = Math.hypot(dx, dy) || 1;
  B.bob += dt; B.h = d.H + Math.sin(B.bob * 1.6) * 6;
  let tx, ty, v = d.speed;
  if (!B.awake || !alive) { const c = B.lair || B, an = B.t * 0.15; tx = c.x + Math.cos(an) * 260; ty = c.y + Math.sin(an) * 260; v *= 0.5; }
  else { const an = Math.atan2(-dy, -dx) + 0.4 * Math.sin(B.t * 0.3); tx = p.x + Math.cos(an) * 360; ty = p.y + Math.sin(an) * 360; } // hangs 360 off and circles
  const mx = tx - B.x, my = ty - B.y, ml = Math.hypot(mx, my) || 1;
  if (ml > 10) { B.x += mx / ml * Math.min(v, ml) * dt * (B.open > 0 ? 0.3 : 1); B.y += my / ml * Math.min(v, ml) * dt * (B.open > 0 ? 0.3 : 1); }
  B.x = clamp(B.x, 80, w.W - 80); B.y = clamp(B.y, 80, w.H - 80);
  B.ang += angDiff(B.ang, Math.atan2(dy, dx)) * Math.min(1, dt * 2);
  // keeps every Coda near it at full shield
  B.shT = (B.shT || 0) - dt;
  if (B.shT <= 0) { B.shT = 0.5; B.links = []; queryAliens(B.x, B.y, d.shieldR); for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp > 0 && a.d.coda && a.shMax > 0 && d2(a.x, a.y, B.x, B.y) < d.shieldR * d.shieldR) { a.shp = Math.min(a.shMax, a.shp + a.shMax * 0.25); a.shT = 0; B.links.push(a); } } }
  if (B.awake && alive) {
    if (B.open > 0) { B.open -= dt; if (B.open <= 0) B.volT = rand(3.5, 5); }
    else if (B.vol > 0) { B.volT -= dt; if (B.volT <= 0) { B.volT = 0.35; B.vol--; const ba = Math.atan2(dy, dx); for (let k = -2; k <= 2; k++) { const b = fireBullet(B.x + Math.cos(ba) * 30, B.y - B.h * 0.5 + Math.sin(ba) * 30, ba + k * 0.22, 260, d.dmg, 1, 3, null, ORB_COL); if (b) b.src = 'a Fermata orb'; } AU.play('orb', 0, B.x, B.y); if (B.vol <= 0) { B.open = 3.2; AU.play('cpop', 0, B.x, B.y); } } }
    else { B.volT -= dt; if (B.volT <= 0 && dist < 800) { B.vol = 3; B.volT = 0.8; AU.play('orbcharge', 0, B.x, B.y); } }
  }
  B.shell.x = B.x; B.shell.y = B.y - B.h * 0.5; B.shell.ang = B.ang;
}

/* ---------- markers, card, briefing ---------- */
function coloEngaged() { // the colossus whose health bar shows: awake, alive and within 1600
  const p = G.player; let best = null, bd = 1600 * 1600;
  for (const B of G.colossi || []) { if (B.dead || !B.awake) continue; const dd = d2(p.x, p.y, B.x, B.y); if (dd < bd) { bd = dd; best = B; } }
  return best;
}
function coloSurfaced(B) { return B.kind !== 'worm' || !!WORM_UP[B.state]; }
function coloPoints(out) {
  const w = G.world;
  for (const B of G.colossi || []) {
    if (B.dead) continue;
    if (B.awake && coloSurfaced(B)) { const a = B.kind === 'worm' ? B.head : B; out.push([a.x, a.kind === 'worm' ? a.gy : a.y, B.d.col, B.d.name.toUpperCase(), 2, 'colo']); }
    else if (!B.awake && B.lair) out.push([B.lair.x, B.lair.y, B.d.col, B.d.name.toUpperCase(), 1, 'colo']);
  }
  if (w.colo && !w.colo.dead && !(G.colossi || []).length && !G.tut && G.state !== 'play') out.push([w.colo.x, w.colo.y, COLO[w.colo.kind].col, COLO[w.colo.kind].name.toUpperCase(), 1, 'colo']);
}
const COLO_ICON = {
  worm: '<path d="M3 41a5 5 0 1 0 10 0a5 5 0 1 0-10 0z"/><path d="M9 33a6 6 0 1 0 12 0a6 6 0 1 0-12 0z"/><path d="M17 26a7 7 0 1 0 14 0a7 7 0 1 0-14 0z"/><path d="M26 17a10 10 0 1 0 20 0a10 10 0 1 0-20 0z"/><path class="h" d="M33 14a3 3 0 1 0 6 0a3 3 0 1 0-6 0z"/><path d="M38 3l3 6-4 1zM46 9l-6 3 0-4z"/>',
  foundry: '<path d="M14 14h20l6 8v10l-6 6H14l-6-6V22z"/><path d="M14 18L4 8l2-2 10 10zM34 18L44 8l-2-2-10 10zM14 34L4 44l2 2 10-10zM34 34l10 10-2 2-10-10z"/><path class="h" d="M21 4h6v10h-6zM19 24h10v6H19z"/>',
  fermata: '<path d="M24 6c11 0 20 8 20 16H4c0-8 9-16 20-16z"/><path d="M8 26h32l-6 6H14z"/><path class="h" d="M21 14h6v4h-6z"/><path d="M12 36l3 8 3-8zM30 36l3 8 3-8z"/>',
};
function coloIcons() { if (typeof OBJ_ICON !== 'undefined' && !OBJ_ICON.worm) Object.assign(OBJ_ICON, COLO_ICON); }
function coloIconKey() { coloIcons(); const c = G.world && G.world.colo; return c ? c.kind : 'worm'; }
function coloCard(card) {
  const c = G.world.colo; if (!c || c.boss) return ''; // a boss shows as the main objective (bossCard)
  const B = (G.colossi || [])[0], d = COLO[c.kind];
  return card('o opt colo' + (c.dead ? ' ok' : B && B.awake ? ' act' : ''), d.name.toUpperCase(), c.dead ? '✔' : '', c.dead ? '' : B && B.awake ? 'Heavy weapons' : 'Optional giant', B && !c.dead && B.hp < B.max ? B.hp / B.max : null);
}
function coloBrief(objRow) {
  const c = G.world.colo; if (!c || c.boss) return '';
  coloIcons();
  return objRow('o opt', c.kind, COLO[c.kind].name, COLO[c.kind].tip, 'Optional');
}

/* ---------- a campaign path's final boss (main objective 'boss', 06b) ---------- */
const BOSS_TIP = {
  worm: 'Final boss. The Diapason tunnels under you: leave the red lane, then hit its mouth and the glowing joints with heavy weapons.',
  foundry: 'Final boss. The Escheat walks and drops Bailiff squads: shoot off its chin gun, hit the open belly or the core at the back.',
  fermata: 'Final boss. The Fermata keeps Coda shields full: hit its shell while it is open.',
};
function bossName(w) { return w.colo ? COLO[w.colo.kind].name : 'Colossus'; }
function bossCard(card) {
  const w = G.world, c = w.colo; if (!c) return '';
  const B = (G.colossi || [])[0], name = 'KILL THE ' + bossName(w).toUpperCase();
  if (c.dead) return card('o ok colo', name, '✔');
  return card('o colo' + (B && B.awake ? ' act' : ''), name, '', arenaHint(B) || B && B.awake ? arenaHint(B) || 'Final boss · heavy weapons' : 'Final boss · its lair is marked', B && B.hp < B.max ? B.hp / B.max : null);
}
function bossBrief(objRow) {
  const c = G.world.colo; if (!c) return '';
  coloIcons();
  return objRow('o', c.kind, 'Final boss · ' + COLO[c.kind].name, BOSS_TIP[c.kind] || COLO[c.kind].tip);
}

/* ---------- drawing ---------- */
function coloShadow(x, y, rx, ry, a) { ctx.fillStyle = 'rgba(0,0,0,' + a + ')'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill(); }
/* ground layer (before the bugs): mounds and lanes under the dirt, worm holes, shadows, wrecks */
function drawColoGround(vis) {
  for (const B of G.colossi || []) {
    if (B.kind === 'worm') {
      if (typeof is25d === 'function' && is25d() && d25Ground(B, vis)) continue; // 09b-diapason25: the 2.5D worm
      if (B.dead) continue;
      if (!coloSurfaced(B) && vis(B.x, B.y, 120)) drawWormMound(B);
      if (coloSurfaced(B)) { // holes where it went in and comes out, and the shadows of the body
        const L = B.d.lane;
        for (const s of [0, L]) { const hx = B.ex + B.ux * s, hy = B.ey + B.uy * s; if (!vis(hx, hy, 60)) continue; ctx.fillStyle = 'rgba(20,12,6,.75)'; ctx.beginPath(); ctx.ellipse(hx, hy, 34, 26, B.ang, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(120,90,60,.6)'; ctx.lineWidth = 4; ctx.stroke(); }
        for (const a of B.parts) if (!a.under) coloShadow(a.gx + a.h * 0.15, a.gy + a.h * 0.08, a.r * (1.1 - a.h / B.d.H * 0.35), a.r * (0.7 - a.h / B.d.H * 0.25), 0.35 - a.h / B.d.H * 0.15);
      }
    } else if (B.kind === 'foundry') {
      if (typeof is25d === 'function' && is25d() && e25Ground(B, vis)) continue; // 09b-escheat25: the 2.5D foundry
      if (!vis(B.x, B.y, 160)) continue;
      coloShadow(B.x + 16, B.y + 22, 92, 70, B.dead ? 0.25 : 0.38);
      if (B.dead) drawFoundry(B, true);
    } else if (B.kind === 'fermata') {
      if (!vis(B.x, B.y, 120)) continue;
      coloShadow(B.x, B.y, 50 + (B.h || 0) * 0.1, 30, 0.3);
      if (B.dead && B.crashed) drawFermata(B);
    }
  }
}
/* above the soldier: the surfaced worm, the walking factory, the conductor */
function drawColoAir(vis) {
  for (const B of G.colossi || []) {
    if (B.kind === 'worm') { if (typeof is25d === 'function' && is25d() && d25Air(B, vis)) continue; if ((coloSurfaced(B) || (B.dead && B.deadT < 30)) && B.parts.some(a => vis(a.gx || a.x, a.gy || a.y, 120))) drawWorm(B); }
    else if (B.kind === 'foundry') { if (typeof is25d === 'function' && is25d() && e25Air(B, vis)) continue; if (!B.dead && vis(B.x, B.y, 170)) drawFoundry(B, false); }
    else if (!B.dead || !B.crashed) { if (vis(B.x, B.y, 140)) drawFermata(B); }
  }
}
function drawFermata(B) {
  const h = B.h || 0, x = B.x, y = B.y - h, fl = B.flash > 0 && !B.dead, op = B.open > 0 ? Math.min(1, (3.2 - B.open) * 4, B.open * 3) : 0;
  if (!B.dead && B.links) { ctx.strokeStyle = 'rgba(214,140,255,' + (0.25 + 0.15 * Math.sin(G.t * 6)) + ')'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); ctx.lineDashOffset = -G.t * 30; ctx.beginPath(); for (const a of B.links) if (a.hp > 0) { ctx.moveTo(x, y + 10); ctx.lineTo(a.x, a.y); } ctx.stroke(); ctx.setLineDash([]); }
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#2a1e40'; for (let k = 0; k < 3; k++) { const an = B.t * 0.6 + k * TAU / 3; ctx.beginPath(); ctx.ellipse(Math.cos(an) * 40, Math.sin(an) * 18 + 16, 6, 14, an, 0, TAU); ctx.fill(); } // trailing vanes
  const g = ctx.createRadialGradient(-12, -16, 4, 0, 0, 52); g.addColorStop(0, fl ? '#fff' : '#efe2ff'); g.addColorStop(0.5, fl ? '#ddd' : '#9a86c8'); g.addColorStop(1, '#2a1e40');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 50, 30, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(20,10,30,.8)'; ctx.lineWidth = 2; ctx.stroke();
  const cg = ctx.createRadialGradient(0, 0, 1, 0, 0, 16 + op * 10); cg.addColorStop(0, '#fff'); cg.addColorStop(0.4, 'rgba(230,150,255,' + (0.6 + op * 0.4) + ')'); cg.addColorStop(1, 'rgba(200,100,255,0)');
  ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, 16 + op * 10, 0, TAU); ctx.fill();
  ctx.fillStyle = '#c9b8ff'; ctx.beginPath(); ctx.ellipse(-op * 22, 0, 22 - op * 6, 26, 0, Math.PI * 0.5, Math.PI * 1.5); ctx.fill(); ctx.beginPath(); ctx.ellipse(op * 22, 0, 22 - op * 6, 26, 0, -Math.PI * 0.5, Math.PI * 0.5); ctx.fill(); // shell halves part to bare the core
  ctx.restore();
}
/* lights (from objLights) */
function coloLights(L, E) {
  for (const B of G.colossi || []) {
    if (B.dead) continue;
    if (B.kind === 'worm' && typeof is25d === 'function' && is25d() && d25Lights(B, L, E)) continue; // 09b-diapason25
    if (B.kind === 'foundry' && typeof is25d === 'function' && is25d() && e25Lights(B, L, E)) continue; // 09b-escheat25
    if (B.kind === 'worm' && coloSurfaced(B)) { const h = B.head; if (!h.under) { L(h.x, h.y, 160, '255,150,60', 0.4); E(h.x + Math.cos(B.ang) * 14, h.y + Math.sin(B.ang) * 14, 20, '255,180,80', 0.9); } for (const a of B.parts) if (!a.under && a.role === 'seg') { const gl = coloGlow(B, a.k); if (gl > 0.5) E(a.x, a.y, 16, '255,140,50', (gl - 0.5) * 1.4); } }
    else if (B.kind === 'foundry') { const ca = Math.cos(B.ang), sa = Math.sin(B.ang); E(B.x - ca * 62, B.y - sa * 62 - 22, 14, '255,150,60', 0.8); L(B.x + ca * 60, B.y + sa * 60, 120, '255,80,60', 0.25); if (B.open > 0 || B.tell > 0) L(B.x, B.y, 140, '255,80,50', 0.6); }
    else if (B.kind === 'fermata') { L(B.x, B.y - (B.h || 0), 180, '214,140,255', 0.45); E(B.x, B.y - (B.h || 0), 18, '230,170,255', B.open > 0 ? 1 : 0.6); }
  }
}
/* screen space, after the lighting (from drawTelegraphs): the worm's lane and burst ring, the factory's drop ring, the boss bar */
function coloMarks() {
  if (BOSS_Z.length) drawBossZones(); // 09c-boss-marks
  const L = G.colossi; if (!L || !L.length) { bossBar(); return; } // a mini-boss has a bar too (09c-boss-show)
  const z = SCALE, sx = x => w2sx(x), sy = (x, y) => w2sy(y, groundZ(x, y)), pulse = 0.5 + 0.5 * Math.sin(G.t * 18);
  for (const B of L) {
    if (B.dead) continue;
    if (B.kind === 'worm' && (B.state === 'tell' || ((B.state === 'arc' || B.state === 'rear') && B.s < B.d.gap * 2))) {
      const f = B.state === 'tell' ? 1 - clamp(B.stT / B.tellMax, 0, 1) : 1, ex = sx(B.ex), ey = sy(B.ex, B.ey);
      if (B.mode === 'arc') { // the lane it will run along, with chevrons
        const len = B.d.lane * z, w = (B.d.segR * 2 + 26) * z;
        ctx.save(); ctx.translate(ex, ey); ctx.scale(1, V25.KY); ctx.rotate(B.ang);
        ctx.fillStyle = 'rgba(255,80,40,' + (0.08 + 0.1 * f + 0.06 * pulse) + ')'; ctx.fillRect(0, -w / 2, len, w);
        ctx.strokeStyle = 'rgba(255,110,60,.75)'; ctx.lineWidth = 2; ctx.setLineDash([12, 8]); ctx.strokeRect(0, -w / 2, len, w); ctx.setLineDash([]);
        const cs = w * 0.25, sp = cs * 3, off = (G.t * 300 * z) % sp; ctx.strokeStyle = 'rgba(255,150,90,' + (0.3 + 0.3 * pulse) + ')'; ctx.lineWidth = Math.max(2, cs * 0.3); ctx.beginPath();
        for (let d = 110 * z + off; d < len; d += sp) { ctx.moveTo(d - cs * 0.6, -cs); ctx.lineTo(d, 0); ctx.lineTo(d - cs * 0.6, cs); } ctx.stroke();
        ctx.restore();
        const dx2 = sx(B.ex + B.ux * B.d.lane), dy2 = sy(B.ex + B.ux * B.d.lane, B.ey + B.uy * B.d.lane); ctx.strokeStyle = 'rgba(255,110,60,.6)'; ctx.lineWidth = 2; ctx.beginPath(); groundArc(ctx, dx2, dy2, 40 * z, 0, TAU); ctx.stroke();
      }
      const R = 100 * z; // burst ring: fills in as it comes up
      ctx.fillStyle = 'rgba(255,60,30,' + (0.12 + 0.18 * f) + ')'; ctx.beginPath(); groundArc(ctx, ex, ey, R * f, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,80,40,' + (0.6 + 0.4 * pulse) + ')'; ctx.lineWidth = 3; ctx.beginPath(); groundArc(ctx, ex, ey, R, 0, TAU); ctx.stroke();
    }
    if (B.kind === 'foundry' && B.tell > 0) { const R = 70 * z, x = sx(B.x), y = sy(B.x, B.y); ctx.strokeStyle = 'rgba(255,70,50,' + (0.5 + 0.5 * pulse) + ')'; ctx.lineWidth = 3; ctx.setLineDash([10, 6]); ctx.beginPath(); groundArc(ctx, x, y, R * (1.6 - B.tell / 1.3 * 0.6), 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
  }
  bossBar();
}
