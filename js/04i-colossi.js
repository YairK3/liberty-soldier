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
const FOUNDRY_EDGE = 420; // the Escheat walks no closer to the edge of the map than this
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
  if (w.main === 'boss' && w.den) { // the factory keeps off the edge, so there is room to get behind it
    const m = kind === 'foundry' ? FOUNDRY_EDGE + 140 : 0;
    w.colo = { kind, x: clamp(w.den.x, m, w.W - m), y: clamp(w.den.y, m, w.H - m), dead: false, ex: false, boss: true }; return; } // the path's final world: the giant is the main objective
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
  G.colossi = []; G.coloN = 0;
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
  const B = { kind, d, x, y, ang: Math.random() * TAU, hp, max: hp, ghost: hp, awake: false, dead: false, parts: [], state: 'idle', stT: 2, t: 0, flash: 0, hitP: 0, n: 0, deadT: 0, lair: null, mine: [] };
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
  B.awake = true; B.seenT = 0;
  if (B.kind === 'worm') { B.state = 'hunt'; B.stT = 1.2; }
  const d = B.d;
  msg(why || (B.kind === 'worm' ? 'The ground is moving. The Diapason is awake!' : B.kind === 'foundry' ? 'The Escheat has seen you!' : 'The Fermata is conducting. Bring it down!'), d.col);
  AU.play(B.kind === 'foundry' ? 'dropalarm' : B.kind === 'worm' ? 'rumble' : 'riftopen', 0, B.x, B.y); AU.play('roar', 0, B.x, B.y);
  storyLine(B.kind === 'worm' ? 'Varga: "That is not a tremor. That is one animal. Heavy weapons, now."' : B.kind === 'foundry' ? 'Oath Actual: "A walking factory. Kill the gun, then go for the core."' : 'Oath Actual: "The big one is holding their shields up. Silence it."');
}

/* ---------- damage (from damageAlien) ---------- */
function coloArmour(a, kx, ky) {
  const B = a.colo, r = a.role;
  if (r === 'head') return B.state === 'rear' ? [2, 1.8, 'crit'] : [3, 1.5, 'crit']; // the mouth: wide open while it rears
  if (r === 'seg') return coloGlow(B, a.k) > 0.55 ? [2, 1.3, 'crit'] : [4, 0.5, 'hit']; // a glowing joint, or plate (plates soak half, so one blast across many segments isn't a multi-kill)
  if (r === 'leg') return [3, 0.3, 'hit'];
  if (r === 'gun') return [2, 1, 'hit'];
  if (r === 'body') {
    if (B.open > 0) return [1, 1.5, 'crit']; // belly open while it drops troops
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
  if (pen == null) pen = 3; // fire, lasers, pod crush: treated as a medium-heavy hit
  dmg = Math.min(dmg, 2500); // a pod lands on a part: big, not a one-shot
  if (pen < arm) { f *= 0.08; kind = 'bounce'; } // small arms barely scratch it
  else if (pen === arm) { f *= 0.5; if (kind !== 'crit') kind = 'half'; }
  const dealt = dmg * f;
  if (kind === 'bounce') { if (!quiet) { a.flash = Math.max(a.flash, 0.02); hitDeflect(a, kx, ky); } } else if (!quiet) { hitFlash(a, kind, dealt); B.flash = Math.max(B.flash, a.flash); { const l = Math.hypot(kx, ky); if (l) hitJolt(a, dealt, kx / l, ky / l, kind); } } HITAT.a = null; // the part gives on its springs (04n-hits); fire and gas tick every frame and would hold the bar white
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
  B.hp -= dealt;
  if (B.hp <= 0) coloDown(B, kx, ky);
  return kind;
}

/* ---------- death ---------- */
function coloDown(B, kx, ky) {
  if (B.dead) return;
  B.dead = true; B.hp = 0; B.deadT = 0;
  for (const a of B.parts) if (a.hp > 0) { a.hp = 0; }
  G.coloN = 0; for (const o of G.colossi) if (!o.dead) for (const a of o.parts) if (a.hp > 0) G.coloN++;
  if (B.lair) B.lair.dead = true;
  G.kills++; orderTick('colossus', 1);
  const x = B.kind === 'worm' ? B.head.x : B.x, y = B.kind === 'worm' ? B.head.y : B.y;
  feelStop(0.32); feelSlow(1.3, 0.35, true); // a long beat of hitstop, then a slow one
  G.shake = Math.max(G.shake, 24); G.flash = Math.max(G.flash || 0, 0.3); AU.muffle(1.2);
  blastFx(x, y, 120); AU.play('bigboom', 0, x, y); AU.play('heavy', 0, x, y);
  B.fx = []; // a chain of blasts down the body over the next 1.4 s (visual only)
  for (const a of B.parts) B.fx.push({ x: a.x, y: a.y, t: rand(0.1, 1.4) });
  const w = G.world; // samples spill out where it fell
  w.samples.push({ x: x + 22, y, rare: true, taken: false }, { x: x - 22, y: y + 10, rare: false, taken: false }, { x, y: y - 24, rare: false, taken: false }, { x: x + 6, y: y + 28, rare: false, taken: false });
  msg(B.d.name + ' down! It dropped samples', '#7dff8a'); AU.play('sting');
  storyLine(B.kind === 'worm' ? 'Varga: "It stopped singing. Grab what spilled out of it."' : B.kind === 'foundry' ? 'Oath Actual: "Factory is scrap. Good work."' : 'Varga: "The conductor is down. Hear that? Nothing."');
  if (B.kind === 'worm') for (const a of B.parts) { a.dh = a.h; } // the surfaced body slumps to the ground
  checkObjectives(); // a boss world: extraction opens
}

/* ---------- per frame (from updateObjectives) ---------- */
function updateColossi(dt) {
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
    if (B.kind === 'worm') updateWorm(B, dt, p, alive);
    else if (B.kind === 'foundry') updateFoundry(B, dt, p, alive);
    else updateFermata(B, dt, p, alive);
    if (B.awake && alive && d2(p.x, p.y, B.x, B.y) < 750 * 750) { STL.hunt++; STL.see++; } // the detection meter (04i-stealth) doesn't see the parts
    for (const a of B.parts) if (a.hp > 0) { n++; a.aggro = B.awake; } // awake: turrets fire at it wherever you stand, and no backstabs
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

/* ---------- the Diapason (worm) ---------- */
/* states: idle (asleep under its lair), hunt (a mound coming for you), tell (the mound swells, the lane shows), arc (bursts up and
   arcs across the lane), rear (rises out of a hole, mouth open, spits bile), recover (back under, moving off) */
function updateWorm(B, dt, p, alive) {
  const d = B.d, spd = G.diff ? G.diff.speed || 1 : 1;
  B.stT -= dt;
  const dx = p.x - B.x, dy = p.y - B.y, dist = Math.hypot(dx, dy) || 1;
  if (B.state === 'idle' || B.state === 'hunt' || B.state === 'recover') {
    let tx, ty, v;
    if (B.state === 'idle' || !alive) { const c = B.lair || B, an = B.t * 0.35; tx = c.x + Math.cos(an) * 140; ty = c.y + Math.sin(an) * 140; v = 60; }
    else if (B.state === 'recover') { tx = B.x - dx / dist * 200; ty = B.y - dy / dist * 200; v = d.dig * 0.6; }
    else { tx = p.x; ty = p.y; v = d.dig * spd; }
    const mx = tx - B.x, my = ty - B.y, ml = Math.hypot(mx, my) || 1;
    if (ml > 8) { B.ang += angDiff(B.ang, Math.atan2(my, mx)) * Math.min(1, dt * 2.5); B.x += Math.cos(B.ang) * v * dt; B.y += Math.sin(B.ang) * v * dt; }
    B.x = clamp(B.x, 60, G.world.W - 60); B.y = clamp(B.y, 60, G.world.H - 60);
    const lt = B.trail[0]; if (!lt || d2(lt.x, lt.y, B.x, B.y) > 34 * 34) { B.trail.unshift({ x: B.x, y: B.y }); if (B.trail.length > 6) B.trail.pop(); }
    if (B.awake && alive && dist < 1000) { G.shake = Math.max(G.shake, 2.5 * (1 - dist / 1000)); B.rumT = (B.rumT || 0) - dt; if (B.rumT <= 0) { B.rumT = 1.4; AU.play('rumble', 0, B.x, B.y); } }
    if (B.awake && Math.random() < dt * 8) coloDirt(B.x + rand(-20, 20), B.y + rand(-20, 20), 1, 60);
    if (B.state === 'recover' && B.stT <= 0) { B.state = 'hunt'; B.stT = rand(0.6, 1.4); }
    if (B.state === 'hunt' && alive && B.stT <= 0 && dist < 420 && !G.tut) wormStartAttack(B, p, dist);
    wormPlace(B);
    return;
  }
  if (B.state === 'tell') { // the mound slides to the burst point and swells
    B.x += (B.ex - B.x) * Math.min(1, dt * 6); B.y += (B.ey - B.y) * Math.min(1, dt * 6);
    if (Math.random() < dt * 30) coloDirt(B.ex + rand(-40, 40), B.ey + rand(-40, 40), 1, 120);
    G.shake = Math.max(G.shake, 3 + 4 * (1 - B.stT / B.tellMax) * clamp(1.2 - Math.hypot(p.x - B.ex, p.y - B.ey) / 700, 0, 1));
    if (B.stT <= 0) { // burst out
      B.state = B.mode; B.s = 0; B.hold = 3.6; B.spit = 0.9; B.dove = false;
      decal(B.ex, B.ey, 70, '', 4); coloDirt(B.ex, B.ey, 26, 300);
      coloSmash(B, B.ex, B.ey, 100, d.dmg, 'the Diapason');
      G.shake = Math.max(G.shake, 14); AU.play('bigboom', 0, B.ex, B.ey); AU.play('roar', 0, B.ex, B.ey); addLight(B.ex, B.ey, 300, '255,160,90', 0.3, 0.8);
    }
    wormPlace(B);
    return;
  }
  const L = d.lane, n = d.segs;
  if (B.state === 'arc') {
    B.s += d.arcSpd * spd * dt;
    if (!B.dove && B.s >= L) { B.dove = true; const ddx = B.ex + B.ux * L, ddy = B.ey + B.uy * L; decal(ddx, ddy, 60, '', 4); coloDirt(ddx, ddy, 18, 240); AU.play('boom', 0, ddx, ddy); }
    if (B.s - n * d.gap >= L) { B.state = 'recover'; B.stT = rand(2, 3); B.x = B.ex + B.ux * L; B.y = B.ey + B.uy * L; B.n++; B.trail.length = 0; }
  } else if (B.state === 'rear') {
    const top = L * 0.36;
    if (B.hold > 0) {
      B.s = Math.min(top, B.s + 520 * dt);
      if (B.s >= top) {
        B.hold -= dt; B.spit -= dt;
        if (B.spit <= 0 && alive) { B.spit = 1.15; const h = B.head; lobBile(h.x, h.y + 30, p.x + p.vx * 0.5, p.y + p.vy * 0.5); AU.play('screech', 0, h.x, h.y); }
      }
    } else {
      B.s -= 340 * dt;
      if (B.s <= 0) { B.state = 'recover'; B.stT = rand(1.5, 2.5); B.x = B.ex; B.y = B.ey; B.n++; B.trail.length = 0; }
    }
  }
  wormPlace(B);
  // the low parts of the body smash whatever they cross; dirt sprays where it goes in and out
  for (const a of B.parts) {
    if (a.under) continue;
    if (a.h < d.H * 0.45) coloSmash(B, a.gx, a.gy, a.r * 0.9, d.dmg * 0.75, 'the Diapason');
  }
  if (Math.random() < dt * 14) { const s0 = Math.random() < 0.5 ? 0 : L; if (B.parts.some(a => !a.under && Math.abs(a.s - s0) < d.gap * 1.5)) coloDirt(B.ex + B.ux * s0, B.ey + B.uy * s0, 2, 160); }
}
function wormStartAttack(B, p, dist) {
  const d = B.d, ux = (p.x - B.x) / dist, uy = (p.y - B.y) / dist;
  B.mode = B.n % 3 === 2 ? 'rear' : 'arc';
  if (B.mode === 'arc') { B.ex = p.x + p.vx * 0.35 - ux * 50; B.ey = p.y + p.vy * 0.35 - uy * 50; } // bursts up under you, then runs on along the lane
  else { B.ex = p.x - ux * 250; B.ey = p.y - uy * 250; } // rises a little way off, facing you
  B.ex = clamp(B.ex, 80, G.world.W - 80); B.ey = clamp(B.ey, 80, G.world.H - 80);
  let an = Math.atan2(uy, ux); // near the edge the lane turns, by as little as it takes, so it never dives outside the map
  if (B.mode === 'arc') for (let k = 0, a0 = an; k < 32; k++) { an = a0 + (k & 1 ? 1 : -1) * ((k + 1) >> 1) * 0.2; const x = B.ex + Math.cos(an) * d.lane, y = B.ey + Math.sin(an) * d.lane; if (x > 60 && y > 60 && x < G.world.W - 60 && y < G.world.H - 60) break; }
  B.ux = Math.cos(an); B.uy = Math.sin(an); B.ang = an;
  B.state = 'tell'; B.tellMax = B.stT = d.tell * (G.diffIdx === 0 ? 1.25 : G.diffIdx === 3 ? 0.85 : 1);
  AU.play('rumble', 0, B.ex, B.ey);
}
/* parts follow the head along the lane; s < 0 or s > lane = under the ground */
function wormPlace(B) {
  const d = B.d, L = d.lane, surf = B.state === 'arc' || B.state === 'rear';
  for (const a of B.parts) {
    const k = a.role === 'head' ? 0 : a.k;
    if (!surf) { const tr = B.trail[Math.min(B.trail.length - 1, k >> 1)] || B; a.x = a.gx = tr.x; a.y = a.gy = tr.y; a.h = 0; a.under = true; a.s = -1; continue; }
    const s = B.s - k * d.gap; a.s = s;
    const sc = clamp(s, 0, L), gx = B.ex + B.ux * sc, gy = B.ey + B.uy * sc;
    a.gx = gx; a.gy = gy; a.ang = B.ang;
    if (s <= 0 || s >= L) { a.under = true; a.h = 0; a.x = gx; a.y = gy; continue; }
    a.under = false;
    a.h = d.H * Math.sin(Math.PI * s / L) * (B.state === 'rear' ? 1 + 0.06 * Math.sin(B.t * 3) : 1);
    a.x = gx; a.y = gy - a.h;
  }
}

/* ---------- the Escheat (walking factory) ---------- */
function foundryFootHome(B, i) {
  const sx = i < 2 ? 1 : -1, sy = i % 2 ? 1 : -1, ca = Math.cos(B.ang), sa = Math.sin(B.ang), lx = sx * 58, ly = sy * 74;
  return { x: B.x + ca * lx - sa * ly, y: B.y + sa * lx + ca * ly };
}
function updateFoundry(B, dt, p, alive) {
  const d = B.d, w = G.world, dx = p.x - B.x, dy = p.y - B.y, dist = Math.hypot(dx, dy) || 1, spd = G.diff ? G.diff.speed || 1 : 1;
  // walking: patrols round its lair until it wakes, then closes in and stands its ground at ~260
  let tx, ty, v = d.speed * spd;
  if (!B.awake || !alive) { const c = B.lair || B, an = B.wp + B.t * 0.08; tx = c.x + Math.cos(an) * 380; ty = c.y + Math.sin(an) * 380; v *= 0.6; }
  else { tx = p.x; ty = p.y; if (dist < 260) v = 0; }
  if (B.open > 0) v = 0; // stands still while it unloads
  const want = Math.atan2(ty - B.y, tx - B.x);
  B.ang += clamp(angDiff(B.ang, want), -d.turn * dt, d.turn * dt);
  const facing = Math.abs(angDiff(B.ang, want)) < 0.9;
  if (v > 0 && facing) { // never outward past FOUNDRY_EDGE: the soldier has to be able to circle it without leaving the mission area
    const e = FOUNDRY_EDGE, x0 = B.x, y0 = B.y;
    B.x = clamp(x0 + Math.cos(B.ang) * v * dt, Math.min(e, x0), Math.max(w.W - e, x0)); B.y = clamp(y0 + Math.sin(B.ang) * v * dt, Math.min(e, y0), Math.max(w.H - e, y0));
  }
  // legs: diagonal pairs step in turn when the foot falls behind its home spot
  for (let i = 0; i < 4; i++) {
    const f = B.feet[i], h = foundryFootHome(B, i);
    if (f.t > 0) {
      f.t = Math.min(1, f.t + dt / 0.42); const e = f.t * f.t * (3 - 2 * f.t);
      f.x = f.fx + (f.tx - f.fx) * e; f.y = f.fy + (f.ty - f.fy) * e;
      if (f.t >= 1) { f.t = 0; f.x = f.tx; f.y = f.ty; foundryStep(B, f); }
    } else {
      const other = B.feet[3 - i];
      if (d2(f.x, f.y, h.x, h.y) > 40 * 40 && !(other && other.t > 0) && !B.feet.some((g, j) => j !== i && j !== 3 - i && g.t > 0)) {
        f.fx = f.x; f.fy = f.y; f.tx = h.x + Math.cos(B.ang) * 26; f.ty = h.y + Math.sin(B.ang) * 26; f.t = 0.001;
      }
    }
    B.lift[i] = f.t > 0 ? Math.sin(f.t * Math.PI) : 0;
  }
  // solid hull: pushes the soldier (or his rover or walker) out
  const o = p.car || p.mech || p;
  if (!p.dead && p.jumpT <= 0) { const rr = d.r + (p.car ? 18 : p.r), ex = o.x - B.x, ey = o.y - B.y, e2 = ex * ex + ey * ey; if (e2 < rr * rr) { const l = Math.sqrt(e2) || 1; o.x = B.x + ex / l * rr; o.y = B.y + ey / l * rr; if (o !== p) { p.x = o.x; p.y = o.y; } } }
  if (!B.awake) { foundryPlace(B); return; }
  // chin gun: turns on its own and fires 5-bolt bursts
  if (!B.gunDead && alive) {
    const gx = B.x + Math.cos(B.ang) * 72, gy = B.y + Math.sin(B.ang) * 72, ga = Math.atan2(p.y - gy, p.x - gx);
    B.gunA += clamp(angDiff(B.gunA, ga), -1.3 * dt, 1.3 * dt);
    if (Math.abs(angDiff(B.gunA, B.ang)) > 1.2) B.gunA = B.ang + Math.sign(angDiff(B.ang, B.gunA)) * 1.2; // traverse limit
    B.gunT -= dt;
    if (B.burst > 0) {
      if (B.gunT <= 0) { B.gunT = 0.11; B.burst--; const mx = gx + Math.cos(B.gunA) * 18, my = gy + Math.sin(B.gunA) * 18; const b = fireBullet(mx, my, B.gunA + rand(-0.06, 0.06), 640, 14, 1, 1.4, null, HBOLT_COL); if (b) b.src = 'the Escheat chin gun'; addLight(mx, my, 80, '255,90,50', 0.3, 0.6); AU.play('hbolt', 0, mx, my); if (B.burst <= 0) B.gunT = 2.2 * rand(0.85, 1.2); }
    } else if (B.gunT <= 0 && dist < 720 && Math.abs(angDiff(B.gunA, ga)) < 0.2) { B.gunT = B.gunT2 = 0; if (lineOfSight(gx, gy, p.x, p.y)) { B.burst = 5; AU.play('spinup', 0, gx, gy); } else B.gunT = 0.6; }
  }
  // belly drops: an alarm and a red ring, then the belly opens and a squad drops out
  B.dropT -= dt;
  if (B.tell > 0) { B.tell -= dt; if (B.tell <= 0) { B.open = 3; B.spawned = 0; B.next = 0.5; AU.play('fabpress', 0, B.x, B.y); } }
  else if (B.open > 0) {
    B.open -= dt; B.next -= dt;
    const want2 = 4 + (G.level >= 9 ? 1 : 0) + (G.diffIdx >= 2 ? 1 : 0);
    if (B.next <= 0 && B.spawned < want2) {
      B.next = 0.3; B.spawned++;
      const type = B.spawned === 3 && G.level >= 8 ? 'shear' : 'bailiff';
      const sd = B.spawned % 2 ? 1 : -1, oa = B.ang + sd * Math.PI / 2 + rand(-0.5, 0.5), od = d.r + 14; // drops out under the flanks, clear of the hull
      const a = spawnAlien(type, B.x + Math.cos(oa) * od, B.y + Math.sin(oa) * od, true, true);
      if (a) { a.emerge = 0.55; a.dropIn = true; a.esc = B; }
    }
    if (B.open <= 0) B.dropT = d.gap * (G.diff ? G.diff.wave : 1) * rand(0.9, 1.15);
  } else if (B.dropT <= 0 && alive && dist < 1100) {
    let mine = 0; for (const a of G.aliens) if (a.esc === B && a.hp > 0) mine++;
    if (mine < 9) { B.tell = 1.3; AU.play('dropalarm', 0, B.x, B.y); } else B.dropT = 4;
  }
  foundryPlace(B);
}
function foundryStep(B, f) { // a foot comes down
  const p = G.player, pd = Math.hypot(p.x - f.x, p.y - f.y);
  AU.play('mstep', 2.2, f.x, f.y); decal(f.x, f.y, 18, '', 4);
  if (pd < 700) G.shake = Math.max(G.shake, 4 * (1 - pd / 700));
  coloDirt(f.x, f.y, 4, 90);
  if (B.awake) coloSmash(B, f.x, f.y, 26, B.d.dmg, 'an Escheat foot');
}
function foundryPlace(B) {
  const ca = Math.cos(B.ang), sa = Math.sin(B.ang);
  B.body.x = B.x; B.body.y = B.y; B.body.ang = B.ang;
  for (let i = 0; i < 4; i++) { const L = B.legs[i], f = B.feet[i], h = foundryFootHome(B, i); L.x = (f.x * 2 + (h.x + B.x) / 2) / 3; L.y = (f.y * 2 + (h.y + B.y) / 2) / 3; L.ang = B.ang; }
  if (B.gun.hp > 0) { B.gun.x = B.x + ca * 72; B.gun.y = B.y + sa * 72; B.gun.ang = B.gunA; }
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
function coloSurfaced(B) { return B.kind !== 'worm' || B.state === 'arc' || B.state === 'rear'; }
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
  return card('o colo' + (B && B.awake ? ' act' : ''), name, '', B && B.awake ? 'Final boss · heavy weapons' : 'Final boss · its lair is marked', B && B.hp < B.max ? B.hp / B.max : null);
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
function drawWormMound(B) {
  const pal = G.world.pal, dirt = pal.dirt || '#6e5232', rim = pal.rim || '#a88a5c', still = !B.awake;
  const sw = B.state === 'tell' ? 1 - clamp(B.stT / B.tellMax, 0, 1) : 0, R = 46 * (1 + sw * 0.45);
  ctx.save(); ctx.globalAlpha = still ? 0.45 : 1;
  for (let i = B.trail.length - 1; i >= 1; i--) { const t = B.trail[i], k = 1 - i / 7; ctx.fillStyle = 'rgba(30,20,10,' + (0.35 * k) + ')'; ctx.beginPath(); ctx.ellipse(t.x, t.y, 30 * k + 8, 22 * k + 6, B.ang, 0, TAU); ctx.fill(); }
  const bob = Math.sin(G.t * 12) * (still ? 0.5 : 2);
  coloShadow(B.x + 8, B.y + 8, R * 1.15, R * 0.85, 0.3);
  const g = ctx.createRadialGradient(B.x - R * 0.3, B.y - R * 0.35, 0, B.x, B.y, R);
  g.addColorStop(0, rim); g.addColorStop(0.55, dirt); g.addColorStop(1, 'rgba(30,20,10,.9)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(B.x + bob, B.y, R * 1.25, R * 0.95, B.ang, 0, TAU); ctx.fill();
  ctx.strokeStyle = sw > 0 ? 'rgba(255,140,50,' + (0.4 + 0.5 * sw) + ')' : 'rgba(30,18,8,.6)'; ctx.lineWidth = sw > 0 ? 3 : 1.6; ctx.beginPath();
  for (let k = 0; k < 7; k++) { const an = k * 0.9 + B.t * 0.2, l = R * (0.6 + 0.3 * (k % 2)); ctx.moveTo(B.x, B.y); ctx.lineTo(B.x + Math.cos(an) * l * 1.2, B.y + Math.sin(an) * l * 0.9); }
  ctx.stroke();
  ctx.restore();
}
/* above the soldier: the surfaced worm, the walking factory, the conductor */
function drawColoAir(vis) {
  for (const B of G.colossi || []) {
    if (B.kind === 'worm') { if (typeof is25d === 'function' && is25d() && d25Air(B, vis)) continue; if ((coloSurfaced(B) || (B.dead && B.deadT < 30)) && B.parts.some(a => vis(a.gx || a.x, a.gy || a.y, 120))) drawWorm(B); }
    else if (B.kind === 'foundry') { if (typeof is25d === 'function' && is25d() && e25Air(B, vis)) continue; if (!B.dead && vis(B.x, B.y, 170)) drawFoundry(B, false); }
    else if (!B.dead || !B.crashed) { if (vis(B.x, B.y, 140)) drawFermata(B); }
  }
}
function drawWorm(B) {
  const d = B.d, dead = B.dead, segs = [];
  for (const a of B.parts) if (dead ? a.s > 0 && a.s < d.lane : !a.under) segs.push(a);
  segs.sort((p, q) => (q.role === 'head' ? -1 : q.k) - (p.role === 'head' ? -1 : p.k)); // tail first, head on top
  const fa = dead ? Math.max(0.35, 1 - B.deadT / 3) : 1;
  for (const a of segs) {
    const J = bugJolt(a, a.r), x = a.x + J.x, y = a.y + J.y, R = a.r * (a.role === 'head' ? 1.05 : 1.08), fl = a.flash > 0 && !dead;
    if (a.role === 'head') { drawWormHead(B, a, R, fl, dead); continue; }
    const gl = dead ? 0 : coloGlow(B, a.k);
    ctx.save(); ctx.translate(x, y); ctx.rotate(B.ang);
    ctx.globalAlpha = fa;
    ctx.fillStyle = 'rgba(255,' + (120 + gl * 80 | 0) + ',40,' + (0.35 + gl * 0.6) + ')'; ctx.beginPath(); ctx.ellipse(-R * 0.55, 0, R * 0.5, R * 0.95, 0, 0, TAU); ctx.fill(); // the joint behind the plate
    const g = ctx.createRadialGradient(-R * 0.2, -R * 0.4, R * 0.1, 0, 0, R);
    g.addColorStop(0, fl ? '#fff' : '#9a6a44'); g.addColorStop(0.6, fl ? '#e8d0b0' : '#5e3a22'); g.addColorStop(1, '#22120a');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, R * 0.8, R, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(15,8,4,.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(200,160,110,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, R * 0.55, R * 0.75, 0, -2.2, -0.9); ctx.stroke(); // plate sheen
    ctx.fillStyle = '#2a160a'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(R * 0.1, s * R * 0.8); ctx.lineTo(-R * 0.2, s * R * 1.25); ctx.lineTo(-R * 0.35, s * R * 0.8); ctx.fill(); } // spines
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function drawWormHead(B, a, R, fl, dead) {
  const open = B.state === 'rear' ? 1 : 0.55 + 0.25 * Math.sin(B.t * 8);
  { const J = bugJolt(a, a.r); ctx.save(); ctx.translate(a.x + J.x, a.y + J.y); ctx.rotate(B.ang + J.r); } if (dead) ctx.globalAlpha = Math.max(0.35, 1 - B.deadT / 3);
  ctx.fillStyle = '#2a160a'; // four mandibles spread round the maw
  for (let k = 0; k < 4; k++) { const an = (k - 1.5) * 0.55 * (0.7 + open * 0.6); ctx.save(); ctx.rotate(an); ctx.beginPath(); ctx.moveTo(R * 0.5, -R * 0.22); ctx.quadraticCurveTo(R * 1.5, -R * 0.35, R * 1.75, 0); ctx.quadraticCurveTo(R * 1.3, R * 0.08, R * 0.5, R * 0.22); ctx.fill(); ctx.restore(); }
  const g = ctx.createRadialGradient(-R * 0.3, -R * 0.4, R * 0.1, 0, 0, R * 1.1);
  g.addColorStop(0, fl ? '#fff' : '#a87048'); g.addColorStop(0.6, fl ? '#e8d0b0' : '#5a3620'); g.addColorStop(1, '#1e1008');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, R * 1.0, R * 1.1, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(15,8,4,.85)'; ctx.lineWidth = 2.5; ctx.stroke();
  if (!dead) { // the glowing maw: the weak point
    const mg = ctx.createRadialGradient(R * 0.45, 0, 0, R * 0.45, 0, R * 0.65 * (0.7 + open * 0.5));
    mg.addColorStop(0, '#fff2c0'); mg.addColorStop(0.4, '#ffb040'); mg.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(R * 0.45, 0, R * 0.65 * (0.7 + open * 0.5), 0, TAU); ctx.fill();
    ctx.fillStyle = '#1a0a04'; for (let k = 0; k < 8; k++) { const an = k / 8 * TAU; ctx.beginPath(); ctx.moveTo(R * 0.45 + Math.cos(an) * R * 0.42 * (0.7 + open * 0.5), Math.sin(an) * R * 0.42 * (0.7 + open * 0.5)); ctx.lineTo(R * 0.45 + Math.cos(an + 0.2) * R * 0.2, Math.sin(an + 0.2) * R * 0.2); ctx.lineTo(R * 0.45 + Math.cos(an - 0.2) * R * 0.2, Math.sin(an - 0.2) * R * 0.2); ctx.fill(); } // teeth ring
  }
  ctx.fillStyle = 'rgba(210,170,120,.4)'; ctx.beginPath(); ctx.ellipse(-R * 0.35, -R * 0.5, R * 0.35, R * 0.18, -0.4, 0, TAU); ctx.fill();
  ctx.restore();
}
function drawFoundry(B, wreck) {
  const ca = Math.cos(B.ang), sa = Math.sin(B.ang), lift = 22, fl = B.flash > 0 && !wreck;
  // legs: hip on the hull, knee bent outward, foot on the ground (raised feet lift off)
  for (let i = 0; i < 4; i++) {
    const f = B.feet[i], sx = i < 2 ? 1 : -1, sy = i % 2 ? 1 : -1, hx = B.x + ca * sx * 30 - sa * sy * 34, hy = B.y + sa * sx * 30 + ca * sy * 34 - lift;
    const up = (B.lift[i] || 0) * 16, fx = f.x, fy = f.y - up, kx = (hx + fx) / 2 - sa * sy * 22 + ca * sx * 8, ky = (hy + fy) / 2 + ca * sy * 22 + sa * sx * 8 - 26;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1c2026'; ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.strokeStyle = wreck ? '#3a3e44' : B.legs[i].flash > 0 ? '#fff' : '#5c646d'; ctx.lineWidth = 10; ctx.stroke();
    ctx.fillStyle = '#2a3036'; ctx.beginPath(); ctx.arc(kx, ky, 8, 0, TAU); ctx.fill(); ctx.fillStyle = '#8a949e'; ctx.beginPath(); ctx.arc(kx, ky, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#20252b'; ctx.beginPath(); ctx.ellipse(fx, fy, 13, 9, B.ang, 0, TAU); ctx.fill();
  }
  ctx.lineCap = 'butt';
  ctx.save(); ctx.translate(B.x, B.y - lift); ctx.rotate(B.ang);
  // hull: a long armoured octagon with hazard bands, vents, the rear core and the belly hatch
  const H = [62, -30, 70, -12, 70, 12, 62, 30, -50, 40, -66, 22, -66, -22, -50, -40];
  ctx.beginPath(); ctx.moveTo(H[0], H[1]); for (let i = 2; i < H.length; i += 2) ctx.lineTo(H[i], H[i + 1]); ctx.closePath();
  const g = ctx.createLinearGradient(-60, -40, 60, 40); g.addColorStop(0, fl ? '#fff' : wreck ? '#3e4247' : '#8a939c'); g.addColorStop(1, fl ? '#ccc' : wreck ? '#22252a' : '#3a4048');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#14171b'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = wreck ? '#2c2f33' : '#4a5058'; ctx.fillRect(-40, -30, 70, 60); ctx.strokeStyle = 'rgba(10,12,14,.6)'; ctx.lineWidth = 1.5; ctx.strokeRect(-40, -30, 70, 60);
  ctx.strokeStyle = 'rgba(10,12,14,.5)'; ctx.beginPath(); for (let k = -30; k <= 30; k += 12) { ctx.moveTo(-40, k); ctx.lineTo(30, k); } ctx.stroke(); // plate seams
  if (!wreck) { ctx.fillStyle = '#c9a227'; for (const s of [-1, 1]) { for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(40 + k * 7, s * 30); ctx.lineTo(44 + k * 7, s * 30); ctx.lineTo(40 + k * 7, s * 38); ctx.lineTo(36 + k * 7, s * 38); ctx.fill(); } } }
  // belly hatch: glows red and splits open while it unloads
  const op = B.open > 0 ? Math.min(1, (3 - B.open) * 4, B.open * 3) : 0, tl = B.tell > 0 ? 0.5 + 0.5 * Math.sin(G.t * 20) : 0;
  ctx.fillStyle = '#1a1d21'; ctx.fillRect(-26, -16, 40, 32);
  if (op > 0 || tl > 0) { const bg = ctx.createRadialGradient(-6, 0, 2, -6, 0, 26); bg.addColorStop(0, 'rgba(255,220,180,' + (0.5 + op * 0.5) + ')'); bg.addColorStop(0.5, 'rgba(255,80,50,' + (0.4 + op * 0.4 + tl * 0.3) + ')'); bg.addColorStop(1, 'rgba(255,60,40,0)'); ctx.fillStyle = bg; ctx.fillRect(-26, -16, 40, 32); }
  ctx.fillStyle = '#4a5058'; ctx.fillRect(-26, -16, 40, 16 * (1 - op)); ctx.fillRect(-26, 16 - 16 * (1 - op), 40, 16 * (1 - op)); // hatch doors
  // rear core behind grilles
  if (!wreck) { const cp = 0.7 + 0.3 * Math.sin(G.t * 5); const cg = ctx.createRadialGradient(-62, 0, 1, -62, 0, 18); cg.addColorStop(0, '#fff2c0'); cg.addColorStop(0.5, 'rgba(255,150,50,' + cp + ')'); cg.addColorStop(1, 'rgba(255,90,30,0)'); ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(-62, 0, 18, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = '#14171b'; ctx.lineWidth = 2; ctx.beginPath(); for (let k = -12; k <= 12; k += 6) { ctx.moveTo(-70, k); ctx.lineTo(-56, k); } ctx.stroke();
  // sensor eyes
  ctx.fillStyle = wreck ? '#331410' : '#ff4a3a'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(56, s * 16, 3.5, 0, TAU); ctx.fill(); }
  ctx.restore();
  // chin gun (or its stump)
  const gx = B.x + ca * 72, gy = B.y + sa * 72 - lift + 6;
  ctx.save(); ctx.translate(gx, gy); ctx.rotate(B.gunDead || wreck ? B.ang : B.gunA);
  if (B.gunDead || wreck) { ctx.fillStyle = '#22262b'; ctx.fillRect(-9, -9, 14, 18); if (!wreck && Math.random() < 0.3) { const q = part(gx, gy, rand(-10, 10), -rand(20, 40), rand(1, 1.6), rand(5, 8), 'rgba(40,36,34,.5)', 0.97, 10); q.kind = 3; } }
  else {
    ctx.fillStyle = B.gun.flash > 0 ? '#fff' : '#5c646d'; ctx.fillRect(-10, -11, 20, 22); ctx.strokeStyle = '#14171b'; ctx.lineWidth = 2; ctx.strokeRect(-10, -11, 20, 22);
    ctx.fillStyle = '#20252b'; ctx.fillRect(8, -7, 22, 4); ctx.fillRect(8, 3, 22, 4);
    if (B.burst > 0) { ctx.fillStyle = 'rgba(255,140,80,.9)'; ctx.beginPath(); ctx.arc(32, B.burst % 2 ? -5 : 5, 5, 0, TAU); ctx.fill(); }
  }
  ctx.restore();
  if (wreck && Math.random() < 0.15 && fxOn()) { const q = part(B.x + rand(-30, 30), B.y - 20 + rand(-20, 20), rand(-10, 10), -rand(25, 50), rand(2, 3.5), rand(8, 12), 'rgba(40,36,34,.5)', 0.97, 14); q.kind = 3; }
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
  const L = G.colossi; if (!L || !L.length) return;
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
  // boss health bar under the compass
  const B = coloEngaged(); if (!B) return;
  const W = Math.min(440, VW * 0.42), x0 = Math.round(VW / 2 - W / 2), y0 = VH < 560 ? 66 : 92, f = clamp(B.hp / B.max, 0, 1), gf = clamp(B.ghost / B.max, 0, 1);
  ctx.fillStyle = 'rgba(10,12,16,.62)'; ctx.fillRect(x0 - 8, y0 - 17, W + 16, 33);
  ctx.textAlign = 'center'; ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.fillStyle = B.d.col; ctx.fillText(B.d.name.toUpperCase() + (B.kind === 'foundry' && !B.gunDead ? '  ·  CHIN GUN ' + Math.ceil(clamp(B.gunHp / (B.d.gunHp * (G.diff ? G.diff.hp : 1)), 0, 1) * 100) + '%' : ''), VW / 2, y0 - 4);
  ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(x0 - 1, y0 + 1, W + 2, 10);
  ctx.fillStyle = 'rgba(255,240,220,.75)'; ctx.fillRect(x0, y0 + 2, W * gf, 8); // the chunk just lost
  ctx.fillStyle = B.flash > 0 ? '#fff' : B.d.col; ctx.fillRect(x0, y0 + 2, W * f, 8);
  ctx.fillStyle = 'rgba(0,0,0,.45)'; for (let k = 1; k < 10; k++) ctx.fillRect(x0 + W * k / 10, y0 + 2, 1, 8);
  ctx.textAlign = 'left';
}
