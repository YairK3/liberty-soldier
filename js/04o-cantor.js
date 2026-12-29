/* ===================== the Cantor: the mini-boss of the 'alpha' missions (06b-objectives spawns it as G.alpha) =====================
   A brute by type (grid, armour, stratagems, pings and stealth all treat it as one) with a.alpha = true and a.boss = B, its state object.
   B is also G.miniBoss: { name, col, hp, max, ghost, phase, phases, x, y, kind 'cantor', dead } for the bar, the music and the show, and it runs
   on the boss kit (04i-bosskit): BOSS_ATK.cantor, bossStagger, bossZone warnings.
   Attacks    charge  "Crescendo"  a marked lane, then a rush. Ends winded with everything open; into a rock or cliff it is staggered
              stamp   "Downbeat"   rears up, comes down: a disc under it and a ring to dive through (phase 2: three beats)
              echo    "Refrain"    three marks on the beat where you are walking (phase 2: pairs)
              song    "Choir call" stands and sings: bugs within CANTOR.songR hurry and shrug off shots, its throat lies open. Enough
                                   damage while it sings breaks the song and staggers it; left alone it calls a pack and sends a ring out
   Openings   the green gland at its back (always), the throat (while it sings), the whole body ×2 (a.open) after an attack or a stagger
   Staggers   a rock in its charge, a broken song, a stun during an attack, the first shot while it hasn't noticed you
   Phase 2    at half health: the shell bursts (front armour gone), a pack comes, everything is faster
   a.state    0 walks (can path) · CANTOR.busy an attack · CANTOR.dash the rush · CANTOR.open winded or down
   Art        'cantor' (whole) and 'cantorb' (shell broken) are two skins for the Swarm renderers (07e, 07q): cantorSkin(a). Baked by
              tools/bake/cantor.sh, layouts in CANTOR_ART; drawn at a.vr, a little larger than the hitbox a.r. */
const CANTOR = { busy: 5, dash: 6, open: 8, r: 34, vr: 41, hp: 13.5, walk: 1.2, turn: 1.4,
  dashSpd: 450, dashT: 0.82, dashDmg: 36, stampR: 150, stampDmg: 34, ringDmg: 24, echoR: 80, echoDmg: 26, songR: 560, songT: 6, songBreak: 0.055, songSoak: 0.4, songSpd: 1.3, hitCap: 0.14, tear: 1.6 };
const CANTOR_COL = '255,170,64';
BOSS_PH.cantor = [0.5]; BOSS_ON.cantor = {}; BOSS_ATK.cantor = [];

/* ---------- life ---------- */
function cantorStart(w) { // from objStart: every mission
  G.miniBoss = null; cantorArt(w.main === 'alpha');
}
function cantorMake(a) { // from spawnAlphaPack
  a.r = CANTOR.r; a.vr = CANTOR.vr; a.hp = a.max = a.max * CANTOR.hp * (1 + Math.max(0, lvlScale(G.level) - 5) * 0.06);
  a.boss = G.miniBoss = { kind: 'cantor', name: 'The Cantor', col: '#ffb048', d: { name: 'The Cantor', col: '#ffb048', r: CANTOR.r }, a, hp: a.hp, max: a.max, ghost: a.max, phase: 1, phases: [0.5],
    x: a.x, y: a.y, ang: a.ang, dead: false, deadT: 0, awake: false, stag: 0, stagCd: 0, phaseT: 0, t: 0, flash: 0, hitP: 0, lift: 0, liftTo: 0, wind: 0, chant: 0, need: 0, broke: 0, openT: 0, openMax: 1, n: 0, hurt: cantorHurt };
  return a.boss;
}
/* every wound goes through here, after armour and before it is taken off (damageAlien). Returns what counts. */
function cantorHurt(a, dmg, kind, quiet) {
  const B = a.boss; if (B.dead) return dmg;
  dmg = Math.min(dmg, Math.max(400, B.max * CANTOR.hitCap)); if (B.phaseT > 0) dmg *= BOSS_K.soak;
  if (!a.aggro && !quiet && kind === 'crit') B.ambush = true; // unseen: the first shot staggers it (cantorTick)
  const floor = B.max * BOSS_PH.cantor[0]; if (B.phase === 1 && a.hp > floor && a.hp - dmg < floor) dmg = Math.max(0, a.hp - floor); // one hit can't skip the change
  if (B.chant > 0 && B.need > 0) B.broke += dmg;
  B.flash = 0.08; return dmg;
}
function cantorTick(dt) { // from updateObjectives, every step of its mission, whatever it is doing
  const a = G.alpha, B = a && a.boss; if (!B) return;
  if (B.dead) { B.deadT += dt; return; }
  B.t += dt; B.x = a.x; B.y = a.y; B.ang = a.ang; B.hp = Math.max(0, a.hp); B.ghost = B.ghost > B.hp ? Math.max(B.hp, B.ghost - B.max * 0.25 * dt) : B.hp;
  B.flash = Math.max(0, B.flash - dt); B.hitP = Math.max(0, B.hitP - dt); B.wind = Math.max(0, B.wind - dt); B.lift += (B.liftTo - B.lift) * (1 - Math.exp(-dt * (B.liftTo < B.lift ? 26 : 7)));
  if (a.hp <= 0) { cantorDead(a, B); return; }
  if (!B.awake && a.aggro) { B.awake = true; bossShowWake(B); AU.play('cantorsing', 0, a.x, a.y); }
  bossTick(B, dt);
  if (B.ambush) { B.ambush = false; B.awake = true; bossStagger(B, 3, 'Caught off guard'); }
  if (B.phase === 1 && a.hp <= B.max * BOSS_PH.cantor[0] + 0.01) bossPhase(B, 2);
  if (B.chant > 0 && B.need > 0 && B.broke >= B.need) cantorSongBroken(a, B);
}
function cantorDead(a, B) {
  B.dead = true; B.hp = B.ghost = 0; bossStop(B); B.stag = 0; B.chant = 0; a.open = a.throat = false;
  for (const q of G.aliens) if (q.hp > 0) { const near = d2(q.x, q.y, a.x, a.y) < CANTOR.songR ** 2; if (q.song > 0 || near) q.song = 0; if (near && !tdHeavy(q) && !q.d.fly && !q.under) q.stun = Math.max(q.stun || 0, 2.5); } // the choir loses the beat
  AU.play('bossdeath', 0, a.x, a.y); bossShowDown(B);
}
/* back to walking; the attack in progress is dropped (contact lost, stunned) */
function cantorReset(a, wait) {
  const B = a.boss; a.state = 0; a.open = a.throat = false; a.stT = wait; if (!B) return;
  bossStop(B); B.chant = 0; B.liftTo = 0; if (B.stag > 0) cantorOpen(a, B.stag);
}
function cantorOpen(a, sec) { // winded: every hit counts double
  const B = a.boss; a.state = CANTOR.open; a.open = true; a.throat = false; a.stT = a.wind = sec; a.vx = a.vy = 0; B.openT = B.openMax = sec; B.liftTo = -0.25; B.chant = 0;
}
function cantorStunned(a, sec) { // from stunArea: a stun in the middle of an attack brings it down
  const B = a.boss; if (B && B.atk && bossStagger(B, Math.max(3, sec), 'Stunned')) return;
  if (!(B && B.stag > 0)) cantorReset(a, 1);
}
function cantorCrash(a) { // its rush ran into a rock, a cliff or a wall
  const B = a.boss; AU.play('crashstun', 0, a.x, a.y); G.shake = Math.max(G.shake, 10);
  mkRandom(() => { for (let i = 0; i < 12; i++) mkChunk(a.x + a.chx * a.r, a.y + a.chy * a.r, rand(60, 200)); mkDust(a.x + a.chx * a.r, a.y + a.chy * a.r, 0, 0, 30, 1.1); });
  if (!bossStagger(B, 4, 'Ran into a rock')) { bossStop(B); cantorOpen(a, 2.4); }
}
BOSS_ON.cantor.stagger = (B, sec) => { cantorOpen(B.a, sec); AU.play('bossstagger', 0, B.x, B.y); };
BOSS_ON.cantor.recover = B => { const a = B.a; a.state = 0; a.open = false; a.stT = 0.7; B.liftTo = 0; };
BOSS_ON.cantor.phase = B => {
  const a = B.a, L = lvlScale(G.level); B.stag = 0; a.roared = true; a.front = 0; a.stun = 0; a.open = a.throat = false; a.state = CANTOR.busy; a.stT = BOSS_K.roar; B.chant = 0; B.lift = 0; B.liftTo = 0.7; B.atkCd = {}; B.songs = 0; B.tear = CANTOR.tear;
  AU.play('platecrack', 0, a.x, a.y); AU.play('bossphase', 2, a.x, a.y); addLight(a.x, a.y, 340, '255,150,50', 0.5, 0.9);
  mkRandom(() => { for (let i = 0; i < (fxOn() ? 26 : 10); i++) mkChunk(a.x + rand(-20, 20), a.y + rand(-20, 20), rand(80, 260), i % 3 ? '#2b2228' : '#a67a34'); ichor(a.x, a.y, 1, 0, 14, '#e09a24', 260); }); // the shell bursts off its chest
  spawnGroup(a.x, a.y, (4 + L) * hiveFactor());
};

/* ---------- thinking (from updateAliens while it hunts you; writes FLY) ---------- */
function cantorStep(a, dt, p, dx, dy, dist, alive) {
  const B = a.boss; a.stT -= dt; FLY.x = FLY.y = FLY.s = 0;
  if (!B) return;
  if (B.phaseT > 0) { a.state = CANTOR.busy; a.stT = 0; heavyTurn(a, dx, dy, dt, 0.8); return; }
  if (B.stag > 0) { a.state = CANTOR.open; a.open = true; B.openT = B.stag; B.openMax = B.stagMax; return; }
  if (B.atk) { if (!bossStep(B, dt, p, alive) && a.state !== CANTOR.open) { a.state = 0; a.stT = 0.5; } return; }
  if (a.state === CANTOR.open) { B.openT = a.stT; if (a.stT <= 0) { a.state = 0; a.open = false; a.stT = B.phase > 1 ? 0.55 : 1; B.liftTo = 0; } return; }
  a.state = 0; B.liftTo = 0; const turn = HEAVY_TURN * CANTOR.turn * (B.phase > 1 ? 1.2 : 1); heavyTurn(a, dx, dy, dt, turn);
  const off = Math.abs(angDiff(a.ang, Math.atan2(dy, dx)));
  FLY.x = Math.cos(a.ang); FLY.y = Math.sin(a.ang); FLY.s = dist < a.r + p.r + 8 && off < 1 ? 0 : a.d.speed * CANTOR.walk * G.diff.speed * (B.phase > 1 ? 1.35 : 1);
  if (alive && dist < a.r + p.r + 10 && a.atkT <= 0 && off < 1.1) { a.atkT = 1.5; a.lunge = 0.12; bugHit(a.d.dmg * 0.7, a); } // tusks
  if (!alive || a.stT > 0 || dist > 640 || !a.los || G.tut) return;
  const q = bossPick(B, p, dist); if (q) { a.state = CANTOR.busy; a.vx = a.vy = 0; FLY.s = 0; bossStart(B, q, p, dist); }
}
function cantorFacing(B, p, w) { return Math.abs(angDiff(B.a.ang, Math.atan2(p.y - B.a.y, p.x - B.a.x))) < w; }

/* ---------- attacks ---------- */
function cantorDashStart(B, p, tell) {
  const a = B.a, len = CANTOR.dashSpd * CANTOR.dashT + a.r; a.state = CANTOR.busy; a.hitDone = false; B.dash = 0; B.liftTo = 0.15; B.wind = 9;
  B.z = bossZone({ k: 'lane', x: a.x, y: a.y, ang: Math.atan2(p.y - a.y, p.x - a.x), len, w: (a.r + p.r) * 2, tell, got: true, fling: false, dmg: CANTOR.dashDmg, src: 'the Cantor\'s charge', own: B, col: CANTOR_COL, fx: false, scar: false,
    follow: z => { const q = G.player; if (z.t < z.tell * 0.4 && !q.dead) z.ang += clamp(angDiff(z.ang, Math.atan2(q.y - z.y, q.x - z.x)), -0.02, 0.02); a.ang = z.ang; } }); // it turns with you at first, then it is committed
  a.chx = Math.cos(B.z.ang); a.chy = Math.sin(B.z.ang); a.ang = B.z.ang; AU.play('roar', 0, a.x, a.y);
}
BOSS_ATK.cantor.push({ id: 'charge', cd: 4.5, w: (B, p, d) => d > 150 ? 3 : 1.2,
  can: (B, p, d) => d > 90 && d < 400 && cantorFacing(B, p, 0.6) && !(G.world.h25 && h25Round(B.a)),
  start(B, p) { B.runs = B.phase > 1 ? 2 : 1; cantorDashStart(B, p, 1.05); },
  step(B, dt, p, alive) {
    const a = B.a;
    if (a.state === CANTOR.busy) { const z = B.z; a.chx = Math.cos(z.ang); a.chy = Math.sin(z.ang); if (!z.done && z.t < z.tell) return false; a.state = CANTOR.dash; B.dash = CANTOR.dashT; B.wind = CANTOR.dashT; B.liftTo = 0; }
    B.dash -= dt; FLY.x = a.chx; FLY.y = a.chy; FLY.s = CANTOR.dashSpd; a.ang = Math.atan2(a.chy, a.chx);
    if (!a.hitDone && alive && p.diveT <= 0.2 && !(p.jumpT > 0) && Math.hypot(p.x - a.x, p.y - a.y) < a.r + p.r + 5) { a.hitDone = true; bossHurtPlayer(CANTOR.dashDmg, 'the Cantor\'s charge', a.x, a.y, true, B); }
    B.dT = (B.dT || 0) - dt; if (B.dT <= 0) { B.dT = 0.05; mkRandom(() => mkDust(a.x - a.chx * a.r + rand(-14, 14), a.y - a.chy * a.r + rand(-14, 14), -a.chx * 60, -a.chy * 60, rand(12, 20), 0.8)); }
    if (B.dash > 0) return false;
    if (--B.runs > 0 && alive) { a.vx = a.vy = 0; cantorDashStart(B, p, 0.75); return false; }
    cantorOpen(a, B.phase > 1 ? 1.9 : 2.3); return true;
  }, stop(B) { B.wind = 0; } });
function cantorBeat(B, tell, disc) { // one stamp: the ground under it and a ring
  const a = B.a; B.liftTo = 1; B.up = tell;
  if (disc) bossZone({ k: 'disc', x: a.x, y: a.y, r: CANTOR.stampR, tell, dmg: CANTOR.stampDmg, src: 'the Cantor\'s stamp', own: B, col: CANTOR_COL });
  bossZone({ k: 'wave', x: a.x, y: a.y, r0: disc ? CANTOR.stampR : 60, r1: B.phase > 1 ? 620 : 520, spd: 370, band: 32, tell, dmg: CANTOR.ringDmg, src: 'the Cantor\'s stamp', own: B, col: CANTOR_COL,
    on: () => { B.liftTo = 0; B.lift = 0.25; G.shake = Math.max(G.shake, 9); AU.play('bodyslam', 0, a.x, a.y); } });
}
BOSS_ATK.cantor.push({ id: 'stamp', cd: 6, w: (B, p, d) => d < 190 ? 4 : 1, can: (B, p, d) => d < 330,
  start(B) { B.beats = B.phase > 1 ? 3 : 1; B.next = 0; B.beat = 0; },
  step(B, dt) {
    const a = B.a; B.next -= dt;
    if (B.next <= 0 && B.beat < B.beats) { const tell = B.beat ? 0.95 : 1.1; cantorBeat(B, tell, B.beat === 0); B.beat++; B.next = bossTell(tell) + 0.12; AU.play('cantorsing', B.beat - 1, a.x, a.y); return false; }
    if (B.next > 0) return false;
    cantorOpen(a, B.phase > 1 ? 1.5 : 1.8); return true;
  } });
BOSS_ATK.cantor.push({ id: 'echo', cd: 7, w: (B, p, d) => d > 230 ? 2.6 : 0.8, can: (B, p, d) => d > 130 && B.n > 0,
  start(B) { B.beats = B.phase > 1 ? 4 : 3; B.beat = 0; B.next = 0; B.liftTo = 0.45; },
  step(B, dt, p, alive) {
    const a = B.a; B.next -= dt; if (alive) heavyTurn(a, p.x - a.x, p.y - a.y, dt, 0.9);
    if (B.next <= 0 && B.beat < B.beats && alive) {
      const k = 0.5, s = B.beat % 2 ? 1 : -1, ang = Math.atan2(p.y - a.y, p.x - a.x) + Math.PI / 2, o = { k: 'disc', r: CANTOR.echoR, tell: 1, dmg: CANTOR.echoDmg, src: 'the Cantor\'s refrain', own: B, keep: true, col: CANTOR_COL, fx: 'dirt', scar: B.beat === 0 };
      bossZone(Object.assign({}, o, { x: p.x + p.vx * k * (B.beat ? 1 : 0), y: p.y + p.vy * k * (B.beat ? 1 : 0) }));
      if (B.phase > 1) bossZone(Object.assign({}, o, { x: p.x + Math.cos(ang) * s * 175, y: p.y + Math.sin(ang) * s * 175, snd: false }));
      AU.play('cantorsing', B.beat % 3, a.x, a.y); B.beat++; B.next = B.beat < B.beats ? 0.55 : bossTell(1);
    }
    if (B.next > 0) return false;
    cantorOpen(a, 1.2); return true;
  } });
BOSS_ATK.cantor.push({ id: 'song', cd: 24, w: 3.5, can: (B, p, d) => (B.phase > 1 ? B.n > 0 : B.n >= 2) && d < 600 && cantorFacing(B, p, 1),
  start(B) {
    const a = B.a; B.chantT = CANTOR.songT * (B.phase > 1 ? 0.85 : 1) * (G.diffIdx === 0 ? 1.2 : 1); B.chant = 0.001; B.broke = 0; B.need = B.max * CANTOR.songBreak; B.beat = 0; B.next = 0; B.liftTo = 0.5; a.throat = true;
    msg('The Cantor is singing · shoot its throat', '#ffb048'); if (!B.songs) spawnGroup(a.x, a.y, 3 * G.diff.group); B.songs = (B.songs || 0) + 1;
  },
  step(B, dt, p) {
    const a = B.a; B.next -= dt; B.chant = Math.min(1, B.chant + dt / B.chantT); heavyTurn(a, p.x - a.x, p.y - a.y, dt, 0.35);
    if (B.next <= 0) { B.next = 1.2; AU.play('cantorsing', B.beat % 3, a.x, a.y); B.beat++; B.wave = 0; cantorDrive(a, p, 1.7); }
    if (B.chant < 1) return false;
    cantorDrive(a, p, 8); spawnGroup(a.x, a.y, (3 + lvlScale(G.level) * 0.6) * G.diff.group); msg('Its song is answered', '#ff6a3a'); // nobody stopped it
    B.need = 0; bossZone({ k: 'wave', x: a.x, y: a.y, r0: 60, r1: 620, spd: 400, band: 34, tell: 0.7, keep: true, dmg: CANTOR.ringDmg, src: 'the Cantor\'s song', own: B, col: CANTOR_COL, on: () => { G.shake = Math.max(G.shake, 8); AU.play('screech', 0, a.x, a.y); } });
    cantorOpen(a, 1.6); return true;
  }, stop(B) { B.chant = 0; B.need = 0; B.a.throat = false; } });
function cantorDrive(a, p, sec) { // the bugs in earshot: faster, harder to hurt, and they know where you are
  for (const q of G.aliens) if (q !== a && q.hp > 0 && !q.under && !q.tut && !(q.emerge > 0) && d2(q.x, q.y, a.x, a.y) < CANTOR.songR ** 2) {
    q.song = Math.max(q.song || 0, sec); if (!q.aggro && !p.dead) { q.aggro = true; q.lastX = p.x; q.lastY = p.y; }
  }
}
function cantorSongBroken(a, B) {
  for (const q of G.aliens) if (q.song > 0) q.song = 0;
  AU.play('platecrack', 0, a.x, a.y); addLight(a.x, a.y, 260, '255,190,90', 0.3, 0.8); mkRandom(() => ichor(a.x + Math.cos(a.ang) * a.r, a.y + Math.sin(a.ang) * a.r, Math.cos(a.ang), Math.sin(a.ang), 12, '#ffae3a', 240));
  if (!bossStagger(B, 4.5, 'Song broken')) { bossStop(B); cantorOpen(a, 2.8); msg('Song broken', '#7dff8a'); }
}

/* ---------- looks ---------- */
const CANTOR_ART = /*CART<*/{}/*>CART*/;
const CANTOR_NAMES = { top: ['cantor-f', 'cantor-r', 'cantor-x', 'cantorb-f', 'cantorb-r', 'cantorb-x', 'cantorb-d'], t25: ['cantor-f', 'cantor-r', 'cantor-g', 'cantor-s', 'cantor-nh', 'cantorb-f', 'cantorb-r', 'cantorb-g', 'cantorb-s', 'cantorb-nh', 'cantorb-d', 'cantorb-dn'], in: false };
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'cantor25', files: (b, w) => V25.on && w && w.main === 'alpha' && CANTOR_ART.t25 ? CANTOR_NAMES.t25.filter(n => !/n[h]?$/.test(n) || typeof lit25Shape === 'function').map(n => 'sw25-' + n) : [] });
function cantorArt(on) { // layouts into the Swarm's tables; top-down sheets are asked for (or let go) here, the 2.5D ones by their paint set
  const C = CANTOR_ART; if (!C.top) return;
  if (!CANTOR_NAMES.in) { CANTOR_NAMES.in = true;
    for (const t in C.top) { SWL.types[t] = C.top[t]; SWT[t] = C.top[t].rig; }
    for (const t in C.t25) { const T = SWL25.types[t] = C.t25[t]; for (const l in T) if (T[l].c) T[l].nm = 'sw25-' + t + '-' + l; } Object.assign(SW25PK, C.pk); }
  if (!paintOn()) return;
  for (const n of CANTOR_NAMES.top) if (on && !V25.on) pimg('sw-' + n); else if (PAINT.img['sw-' + n]) art25Drop('sw-' + n);
}
/* which creature sheets to draw a with: its own once they are loaded, else the brute's */
function cantorSkin(a) {
  const B = a.boss; if (!B || B.kind !== 'cantor' || !CANTOR_NAMES.in) return a.type;
  const s = B.phase > 1 ? 'cantorb' : 'cantor'; return (P25.on ? sw25Ok(s) : swOk(s)) ? s : a.type;
}
function cantorPose(a, J) { // from bugJolt: rearing up brings it nearer to a camera above; tremble while it winds up; sagging when it is down
  const B = a.boss; if (B.kind !== 'cantor') return; const k = 1 + 0.13 * B.lift, c = Math.cos(a.ang), s = Math.sin(a.ang), m = -a.r * 0.12 * B.lift; J.sx *= k; J.sy *= k; J.x += c * m; J.y += s * m;
  if (B.wind > 0 || B.chant > 0 || B.phaseT > 0) { const q = Math.sin(G.t * 47) * 0.8; J.x -= s * q; J.y += c * q; }
  if (a.state === CANTOR.open && B.stag > 0) J.r += Math.sin(G.t * 3) * 0.05;
}
function cantorLift(a) { return a.boss.kind === 'cantor' ? a.boss.lift * 0.34 : 0; } // 2.5D: body height, in hitbox radii
function cantorLights(L, E) { // from objLights
  const a = G.alpha, B = a && a.boss; if (!B || a.hp <= 0) return; const s = Math.sin(G.t * 5) * 0.08, c = Math.cos(a.ang), n = Math.sin(a.ang), z = a.r;
  L(a.x, a.y, B.chant > 0 ? 260 : B.phase > 1 ? 170 : 120, '255,150,60', (B.chant > 0 ? 0.6 : B.phase > 1 ? 0.45 : 0.3) + s);
  if (B.chant > 0) E(a.x + c * z * 1.2, a.y + n * z * 1.2, 46, '255,170,60', 0.7 + s); else if (B.phase > 1) E(a.x, a.y - (V25.on ? z * 0.8 : 0), 34, '255,140,40', 0.45 + s);
  if (a.open) E(a.x, a.y, 60, '120,255,190', 0.25 + s);
}
function cantorSpot(a, f, h) { return [w2sx(a.x + Math.cos(a.ang) * a.r * f), w2sy(a.y + Math.sin(a.ang) * a.r * f, groundZ(a.x, a.y) + (V25.on ? a.r * h : 0))]; }
/* over the picture, under the HUD (from drawTelegraphs): the song and who follows it, where to shoot, how long it stays open */
function drawCantor() {
  const a = G.alpha, B = a && a.boss, z = SCALE; if (!B || a.hp <= 0) return;
  const [x, y] = stealthScr(a.x, a.y), on = x > -700 * z && x < VW + 700 * z && y > -700 * z && y < VH + 700 * z; if (!on) return;
  ctx.save(); ctx.lineCap = 'round';
  if (B.chant > 0) { // rings of sound over the ground out to where it is heard
    for (let i = 0; i < 4; i++) { const f = (B.t * 0.42 + i / 4) % 1, r = (0.12 + f * 0.88) * CANTOR.songR * z, k = Math.sin(f * Math.PI); ctx.beginPath(); groundArc(ctx, x, y, r, 0, TAU); ctx.strokeStyle = 'rgba(' + CANTOR_COL + ',' + 0.1 * k + ')'; ctx.lineWidth = 12 * z; ctx.stroke(); ctx.strokeStyle = 'rgba(255,214,140,' + 0.4 * k + ')'; ctx.lineWidth = 1.6 * z; ctx.stroke(); }
    ctx.beginPath(); groundArc(ctx, x, y, CANTOR.songR * z, 0, TAU); ctx.strokeStyle = 'rgba(' + CANTOR_COL + ',.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  }
  let n = 0; for (const q of G.aliens) if (q.song > 0 && q.hp > 0 && n < 24) { n++; // its choir: a thread of song and a bright shell
    const [qx, qy] = stealthScr(q.x, q.y); if (qx < -40 || qy < -40 || qx > VW + 40 || qy > VH + 40) continue; const h = V25.on ? q.r * 0.5 * z : 0, r = (q.r + 6) * z, t = B.t * 3 + n;
    if (B.chant > 0) { const m = 26 * z * Math.sin(t * 0.7), dx = qx - x, dy = qy - y, l = Math.hypot(dx, dy) || 1; ctx.beginPath(); ctx.moveTo(x, y - (V25.on ? a.r * z : 0)); ctx.quadraticCurveTo((x + qx) / 2 - dy / l * m, (y + qy) / 2 + dx / l * m, qx, qy - h); ctx.strokeStyle = 'rgba(' + CANTOR_COL + ',' + (0.2 + 0.1 * Math.sin(t)) + ')'; ctx.lineWidth = 2 * z; ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,205,120,' + (0.6 + 0.25 * Math.sin(t * 2)) + ')'; ctx.lineWidth = 1.8 * z; for (let i = 0; i < 3; i++) { const b = t * 0.5 + i * TAU / 3; ctx.beginPath(); ctx.arc(qx, qy - h, r, b, b + 1.25); ctx.stroke(); } }
  if (!G.player.dead) {
    if (B.chant > 0) { const [tx, ty] = cantorSpot(a, 1.2, 0.35), r = a.r * 0.62 * z; cantorTarget(tx, ty, r, '#ffd070', B.need ? B.broke / B.need : 0); fieldLabel('THROAT · BREAK THE SONG', tx, ty + r + 18, '#ffd070'); ctx.fillStyle = '#191b20'; ctx.fillRect(tx - 60, ty + r + 31, 120, 4); ctx.fillStyle = '#ff7a3a'; ctx.fillRect(tx - 60, ty + r + 31, 120 * B.chant, 4); } // brackets fill = how nearly it breaks; bar = how far the song is
    else if (a.open) { const f = clamp(B.openT / B.openMax, 0, 1), r = a.vr * 1.35 * z, cy = y - (V25.on ? a.r * 0.6 * z : 0); ctx.strokeStyle = 'rgba(10,20,16,.55)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(x, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke(); ctx.strokeStyle = '#91ffcf'; ctx.lineWidth = 3; ctx.stroke(); fieldLabel('OPEN  ×2', x, cy - r - 16, '#91ffcf'); }
    else if (a.aggro && B.phaseT <= 0) { const [gx, gy] = cantorSpot(a, -1.15, 0.45); if (cantorBehind(a)) cantorTarget(gx, gy, a.r * 0.4 * z, '#8dff7a', 0); }
  }
  ctx.restore();
}
function cantorBehind(a) { const p = G.player; return Math.abs(angDiff(a.ang, Math.atan2(p.y - a.y, p.x - a.x))) > Math.PI * 0.75; } // you are where the gland can be hit
function cantorTarget(x, y, r, col, f) { // four corner brackets and, inside, how far along it is
  const q = r * (1 + 0.06 * Math.sin(G.t * 9)), l = q * 0.45;
  for (const w of [5, 2.2]) { ctx.strokeStyle = w > 3 ? 'rgba(8,6,4,.6)' : col; ctx.lineWidth = w; ctx.beginPath(); for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(x + sx * q, y + sy * (q - l)); ctx.lineTo(x + sx * q, y + sy * q); ctx.lineTo(x + sx * (q - l), y + sy * q); } ctx.stroke(); }
  if (f > 0) { ctx.beginPath(); ctx.arc(x, y, q * 0.72, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, f)); ctx.strokeStyle = '#fff2c8'; ctx.lineWidth = 4; ctx.stroke(); }
}
