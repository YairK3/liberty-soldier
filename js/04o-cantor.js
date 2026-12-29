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
const CANTOR = { busy: 5, dash: 6, open: 8, r: 34, vr: 41, hp: 75, walk: 1.2, turn: 1.4,
  dashSpd: 450, dashT: 0.82, dashDmg: 36, stampR: 150, stampDmg: 34, ringDmg: 24, echoR: 80, echoDmg: 26, songR: 560, songT: 6, songBreak: 0.055, songSoak: 0.4, songSpd: 1.3, hitCap: 0.05, tear: 1.6 };
const CANTOR_COL = '255,170,64';
BOSS_PH.cantor = [0.5]; BOSS_ON.cantor = {}; BOSS_ATK.cantor = [];

/* ---------- life ---------- */
function cantorStart(w) { // from objStart: every mission
  G.miniBoss = null; cantorArt(w.main === 'alpha');
}
function cantorMake(a) { // from spawnAlphaPack
  a.r = CANTOR.r; a.vr = CANTOR.vr; a.hp = a.max = a.max * CANTOR.hp * (1 + Math.max(0, lvlScale(G.level) - 5) * 0.06);
  a.boss = G.miniBoss = { kind: 'cantor', parts: [a], name: 'The Cantor', col: '#ffb048', d: { name: 'The Cantor', col: '#ffb048', r: CANTOR.r }, a, hp: a.hp, max: a.max, ghost: a.max, phase: 1, phases: [0.5],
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
  B.z = bossZone({ k: 'lane', x: a.x, y: a.y, ang: Math.atan2(p.y - a.y, p.x - a.x), len, w: (a.r + p.r) * 2, tell, hold: CANTOR.dashT, got: true, fling: false, dmg: CANTOR.dashDmg, src: 'the Cantor\'s charge', own: B, col: CANTOR_COL, fx: false, scar: false,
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
const CANTOR_ART = /*CART<*/{"top":{"cantor":{"r":{"c":208,"w":2.2762,"x":-0.695},"f":{"c":296,"w":3.2668,"x":0.3032},"x":{"c":176,"w":7.7588,"x":0.177,"rows":4},"r0":34,"rig":{"legs":"b","hx":[0.6,0.12,-0.36],"hy":0.42,"fx":[1.2,0.12,-1],"fy":[1.42,1.66,1.42],"l1":0.86,"l2":1.04,"A":0.36,"duty":0.68,"wk":1.12,"piv":-0.12,"sway":0.03,"br":0.014,"t25":{"hx":[0.6,0.08,-0.46],"hy":[0.76,0.84,0.76],"hz":0.68,"kz":1.3,"fy":[1.4,1.62,1.4],"l1":0.92,"l2":1.32,"wk":1.12,"lift":0.3}}},"cantorb":{"r":{"c":208,"w":2.2762,"x":-0.695},"f":{"c":296,"w":3.2668,"x":0.3032},"x":{"c":176,"w":7.7588,"x":0.177,"rows":4},"d":{"c":400,"w":5.8946,"x":0.1919},"r0":34,"rig":{"legs":"b","hx":[0.6,0.12,-0.36],"hy":0.42,"fx":[1.2,0.12,-1],"fy":[1.42,1.66,1.42],"l1":0.86,"l2":1.04,"A":0.36,"duty":0.68,"wk":1.12,"piv":-0.12,"sway":0.03,"br":0.014,"t25":{"hx":[0.6,0.08,-0.46],"hy":[0.76,0.84,0.76],"hz":0.68,"kz":1.3,"fy":[1.4,1.62,1.4],"l1":0.92,"l2":1.32,"wk":1.12,"lift":0.3}}}},"t25":{"cantor":{"r":{"c":416,"w":4.6373,"ay":0.6538},"f":{"c":416,"w":4.6373,"ay":0.6538},"g":{"c":208,"w":4.6373,"ay":0.6538},"nh":{"c":208,"w":4.6373,"ay":0.6538},"s":{"c":232,"w":10.4269,"ay":0.5},"r0":34,"rig":{"legs":"b","hx":[0.6,0.12,-0.36],"hy":0.42,"fx":[1.2,0.12,-1],"fy":[1.42,1.66,1.42],"l1":0.86,"l2":1.04,"A":0.36,"duty":0.68,"wk":1.12,"piv":-0.12,"sway":0.03,"br":0.014,"t25":{"hx":[0.6,0.08,-0.46],"hy":[0.76,0.84,0.76],"hz":0.68,"kz":1.3,"fy":[1.4,1.62,1.4],"l1":0.92,"l2":1.32,"wk":1.12,"lift":0.3}},"zmax":2.4862},"cantorb":{"r":{"c":416,"w":4.6373,"ay":0.6538},"f":{"c":416,"w":4.6373,"ay":0.6538},"g":{"c":208,"w":4.6373,"ay":0.6538},"nh":{"c":208,"w":4.6373,"ay":0.6538},"s":{"c":232,"w":10.4269,"ay":0.5},"d":{"c":320,"w":4.7319,"ay":0.6194},"dn":{"c":160,"w":4.7319,"ay":0.6194},"r0":34,"rig":{"legs":"b","hx":[0.6,0.12,-0.36],"hy":0.42,"fx":[1.2,0.12,-1],"fy":[1.42,1.66,1.42],"l1":0.86,"l2":1.04,"A":0.36,"duty":0.68,"wk":1.12,"piv":-0.12,"sway":0.03,"br":0.014,"t25":{"hx":[0.6,0.08,-0.46],"hy":[0.76,0.84,0.76],"hz":0.68,"kz":1.3,"fy":[1.4,1.62,1.4],"l1":0.92,"l2":1.32,"wk":1.12,"lift":0.3}},"zmax":2.4862}},"pk":{"sw25-cantor-r":{"c":416,"r":[340,171,151,164,70,148,752,0,154,166,72,142,0,171,168,164,71,138,0,0,182,169,70,126,368,0,190,167,73,119,1342,171,191,160,82,116,919,337,186,150,96,115,982,499,196,142,101,112,1180,499,198,139,109,110,188,499,196,143,119,111,1107,337,186,150,134,115,0,337,191,160,143,116,560,0,190,167,153,119,184,0,182,169,164,126,170,171,168,164,177,138,908,0,154,166,190,142,493,171,151,164,195,148,1030,171,154,162,190,156,193,337,168,160,177,162,1064,0,182,164,164,169,646,171,190,163,153,177,533,337,191,159,143,185,1295,337,186,150,134,193,386,499,196,143,119,201,782,499,198,142,109,204,584,499,196,143,101,201,0,499,186,148,96,195,726,337,191,158,82,186,838,171,190,162,73,178,1248,0,182,164,70,169,363,337,168,160,71,162,1186,171,154,162,72,156]},"sw25-cantor-f":{"c":416,"r":[1761,287,254,245,125,82,256,551,254,244,126,86,241,287,251,248,126,84,747,287,249,248,119,84,1674,0,239,262,115,87,1194,0,238,270,108,90,706,0,242,279,101,88,230,0,236,284,99,87,0,0,228,285,94,86,468,0,236,284,81,87,950,0,242,279,73,88,1434,0,238,270,70,90,0,287,239,262,62,87,998,287,249,248,48,84,494,287,251,248,39,84,512,551,254,244,36,86,0,551,254,245,37,82,1249,287,254,246,36,79,768,551,249,240,39,80,1270,551,244,239,48,79,1762,551,236,239,62,77,238,798,238,234,70,79,718,798,242,224,73,84,1206,798,236,214,81,86,1682,798,228,200,94,89,1444,798,236,214,99,86,962,798,242,224,101,84,478,798,238,234,108,79,0,798,236,239,118,77,1516,551,244,239,124,79,1019,551,249,240,128,80,1505,287,254,246,126,79]},"sw25-cantor-g":{"c":104,"r":[0,289,76,36,16,36,219,242,74,43,17,34,272,190,71,45,18,34,0,190,66,50,21,33,114,131,61,54,24,31,279,67,52,58,29,30,224,0,54,62,28,28,112,0,54,63,26,27,0,0,54,65,25,27,56,0,54,65,24,27,280,0,54,62,22,28,224,67,53,58,23,30,177,131,61,53,19,32,68,190,66,50,17,33,0,242,71,45,15,34,295,242,74,43,13,34,78,289,75,36,13,36,155,289,74,31,13,38,73,242,71,45,15,29,136,190,66,47,17,31,240,131,61,51,19,30,0,131,55,57,21,27,0,67,54,62,22,24,56,67,54,62,24,25,168,0,54,63,25,25,112,67,54,62,26,25,168,67,54,62,28,24,57,131,55,57,28,27,303,131,61,51,24,30,204,190,66,47,21,31,146,242,71,44,18,29,231,289,74,31,17,38]},"sw25-cantor-nh":{"c":208,"r":[924,280,156,124,34,40,158,410,155,124,35,42,306,280,154,126,35,41,618,280,151,126,34,41,270,145,142,132,36,43,614,0,133,136,41,45,360,0,125,141,47,43,0,0,119,143,49,43,242,0,116,143,46,43,121,0,119,143,40,43,487,0,125,141,36,43,749,0,133,136,34,45,414,145,142,132,30,43,771,280,151,126,23,41,462,280,154,126,19,41,315,410,155,124,18,42,0,410,156,124,18,40,472,410,155,124,18,39,786,410,154,123,19,39,0,280,151,128,23,39,884,0,142,133,30,38,0,145,133,133,34,39,679,145,125,130,36,42,933,145,119,130,40,42,1054,145,116,129,46,44,558,145,119,131,49,42,806,145,125,130,47,42,135,145,133,133,41,39,1028,0,142,133,36,38,153,280,151,128,34,39,942,410,154,123,35,39,629,410,155,124,35,39]},"sw25-cantor-s":{"c":139,"r":[380,149,60,43,49,42,63,149,60,44,49,42,125,149,60,44,48,43,443,101,61,44,49,43,428,51,61,46,49,43,182,51,61,47,50,44,179,0,59,48,51,44,0,0,58,49,52,43,60,0,58,49,52,43,120,0,57,49,52,43,421,0,57,48,52,44,308,51,58,47,51,44,63,101,60,46,49,43,0,149,61,44,47,43,315,101,62,44,46,43,250,101,63,44,45,42,249,149,64,43,45,42,315,149,63,43,45,42,379,101,62,44,46,41,187,101,61,45,47,41,125,101,60,46,49,41,368,51,58,47,51,41,0,51,57,48,52,40,59,51,57,48,52,40,301,0,58,48,52,40,361,0,58,48,52,40,240,0,59,48,51,40,245,51,61,47,50,41,118,51,62,47,49,41,0,101,61,46,49,41,187,149,60,44,48,41,442,149,60,43,49,42]},"sw25-cantorb-r":{"c":416,"r":[340,171,151,164,70,148,752,0,154,166,72,142,0,171,168,164,71,138,0,0,182,169,70,126,368,0,190,167,73,119,1342,171,191,160,82,116,919,337,186,150,96,115,982,499,196,142,101,112,1180,499,198,139,109,110,188,499,196,143,119,111,1107,337,186,150,134,115,0,337,191,160,143,116,560,0,190,167,153,119,184,0,182,169,164,126,170,171,168,164,177,138,908,0,154,166,190,142,493,171,151,164,195,148,1030,171,154,162,190,156,193,337,168,160,177,162,1064,0,182,164,164,169,646,171,190,163,153,177,533,337,191,158,143,186,1295,337,186,149,134,194,386,499,196,143,119,201,782,499,198,142,109,204,584,499,196,143,101,201,0,499,186,148,96,195,726,337,191,158,82,186,838,171,190,162,73,178,1248,0,182,164,70,169,363,337,168,160,71,162,1186,171,154,162,72,156]},"sw25-cantorb-f":{"c":416,"r":[2012,287,254,235,125,90,0,287,254,244,126,86,2108,0,251,248,126,84,2361,0,249,248,119,84,1626,0,239,262,115,87,1158,0,232,270,114,90,694,0,230,279,113,88,230,0,230,284,105,87,0,0,228,285,94,86,462,0,230,284,81,87,926,0,230,279,73,88,1392,0,232,268,70,92,1867,0,239,252,62,97,2268,287,249,235,48,97,768,287,251,241,39,91,256,287,254,244,36,86,512,287,254,243,37,82,1505,287,254,238,36,79,1761,287,249,236,39,80,251,533,244,234,48,84,987,533,236,226,62,90,1689,533,232,218,70,95,1457,533,230,220,73,88,1923,533,230,214,81,86,2387,533,228,200,94,89,2155,533,230,214,105,86,1225,533,230,224,113,84,497,533,232,234,114,79,1267,287,236,239,118,77,1021,287,244,239,124,79,0,533,249,234,128,82,731,533,254,230,126,87]},"sw25-cantorb-g":{"c":104,"r":[222,179,76,36,16,36,418,127,74,43,17,34,272,127,71,45,18,34,0,127,66,50,21,33,221,67,61,53,24,32,0,67,52,58,29,30,260,0,54,62,28,28,154,0,54,63,26,27,0,0,52,65,25,27,54,0,47,65,27,27,480,0,46,62,25,28,54,67,52,58,23,30,284,67,61,53,19,32,68,127,66,49,17,34,76,179,71,43,15,36,0,179,74,43,13,34,300,179,75,36,13,36,453,179,74,31,13,38,149,179,71,40,15,34,204,127,66,46,17,32,347,67,61,51,19,30,108,67,55,57,21,27,316,0,54,62,22,24,372,0,54,62,24,25,210,0,48,63,31,25,103,0,49,64,30,23,428,0,50,62,29,24,165,67,54,57,28,27,410,67,61,51,24,30,136,127,66,47,21,31,345,127,71,44,18,29,377,179,74,32,17,38]},"sw25-cantorb-nh":{"c":208,"r":[469,539,156,119,34,44,288,411,155,124,35,42,559,280,154,126,35,41,715,280,151,126,34,41,279,145,142,132,36,43,612,0,133,136,41,45,358,0,125,141,47,43,0,0,118,143,50,43,240,0,116,143,46,43,120,0,118,143,40,43,485,0,125,141,36,43,747,0,133,136,34,45,271,280,142,127,30,48,627,539,151,119,23,48,0,539,154,122,19,45,445,411,155,124,18,42,602,411,156,123,18,40,312,539,155,120,18,39,760,411,154,123,19,39,0,411,151,126,23,41,415,280,142,127,30,44,153,411,133,125,34,47,790,145,125,129,36,43,670,145,118,130,40,42,0,280,116,129,46,44,423,145,118,131,50,42,543,145,125,130,47,42,144,145,133,133,41,39,0,145,142,133,36,38,118,280,151,128,34,39,156,539,154,122,35,40,780,539,155,116,35,43]},"sw25-cantorb-s":{"c":139,"r":[123,339,60,42,49,43,185,339,60,42,49,44,0,248,60,44,48,43,188,200,61,44,49,43,178,151,61,46,49,43,117,101,61,47,50,44,174,0,59,48,51,44,0,0,57,49,52,43,117,0,55,49,52,43,59,0,56,49,52,43,180,51,57,48,52,44,180,101,58,47,51,44,62,248,60,44,49,45,195,294,61,43,47,44,124,200,62,44,46,43,59,200,63,44,45,42,0,294,64,43,45,42,66,294,63,43,45,42,131,294,62,43,46,42,0,339,60,43,47,43,186,248,57,44,49,43,120,151,56,47,51,41,59,101,56,48,52,40,0,101,57,48,52,40,0,51,58,48,52,40,60,51,58,48,52,40,120,51,58,48,51,40,0,151,58,47,50,41,60,151,58,47,49,41,0,200,57,46,49,41,124,248,60,44,48,41,62,339,59,43,49,42]},"sw25-cantorb-d":{"c":320,"r":[1306,246,281,205,36,70,766,246,280,219,37,65,577,0,273,230,47,70,0,0,320,244,0,73,322,0,253,240,67,80,852,0,320,228,0,89,280,472,320,199,0,101,899,472,320,187,0,97,1221,472,312,185,8,91,602,472,295,193,15,86,1048,246,256,207,36,85,0,246,247,224,57,77,1174,0,245,228,67,73,249,246,250,223,63,77,501,246,263,222,47,70,0,472,278,205,36,68]},"sw25-cantorb-dn":{"c":160,"r":[0,207,118,88,28,34,196,110,116,94,27,32,181,0,100,100,32,35,0,0,91,108,40,36,93,0,86,108,41,39,283,0,92,100,34,44,238,207,100,84,28,51,460,207,116,78,17,48,340,207,118,79,14,45,120,207,116,85,17,43,314,110,100,92,28,42,465,0,91,99,29,39,377,0,86,100,33,38,102,110,92,95,34,39,0,110,100,95,32,35,416,110,116,89,27,34]}}}/*>CART*/;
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
  L(a.x, a.y, B.chant > 0 ? 260 : 150, '255,150,60', (B.chant > 0 ? 0.2 : B.phase > 1 ? 0.05 : 0.07) * (1 + s * 2));
  if (B.chant > 0) E(a.x + c * z * 1.2, a.y + n * z * 1.2, 30, '255,170,60', 0.3 + s);
}
function cantorGlow(a) { const B = a.boss; return B.chant > 0 || a.open || B.phaseT > 0 ? 0.85 : B.phase > 1 ? 0.5 : 0.6; } // its glow mask, how bright
/* the danger marks leave a hole where a mini-boss stands, so you see it wind up (from coloMarks; true: restore the context after) */
function miniMask() {
  const B = G.miniBoss, a = B && B.a; if (!a || B.dead || !(a.hp > 0) || !BOSS_Z.some(z => z.own === B)) return false;
  const r = (a.vr || a.r) * SCALE, [x, y] = stealthScr(a.x, a.y); if (x < -r * 2 || y < -r * 2 || x > VW + r * 2 || y > VH + r * 2) return false;
  ctx.save(); ctx.beginPath(); ctx.rect(-4, -4, VW + 8, VH + 8); if (V25.on) ctx.ellipse(x, y - r * 0.62, r * 1.5, r * 1.35, 0, 0, TAU); else ctx.arc(x, y, r * 1.6, 0, TAU); ctx.clip('evenodd'); return true;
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
