/* ===================== pacing: how enemies arrive over a mission =====================
   A director in the style of Left 4 Dead. It watches how hard the soldier is pressed (who hunts him, what he just lost) and runs one loop:
     rest    nothing new comes; the clock runs only while things are quiet, so a fight he picked himself counts as the peak
     tell    he hears and sees that something comes, and from where (a warning on the ground round him, a sound)
     peak    it comes, in one or more waves; no further wave while he is already hard pressed
     fade    nothing more until he has dealt with it, then a real rest: longer if it hurt, shorter if it was easy
   Each `pace` value of CAMP_PLAN is one profile in PACES. They differ in size, mix, direction, number of waves and length of the rest.

   Rules: nothing appears in view (evtWave, paceDropSpot). PACE.trace says how plain his trail is: being seen, shooting loud,
   running and driving lay one, walking slowly does, sneaking wipes it out. Under 0.5, or while he sneaks unseen, nobody is sent; and while no enemy has
   seen him yet, whoever is sent only comes to look (no drops then). Quiet during an objective's own defence (evtDefence, module hook busy(w)), a surprise event, a hold, death,
   and from the moment extraction opens. Off (old rules, nests and callers unchanged) in Blitz, Eradication, elite missions, the arcade,
   the training range and the tutorial.

     paceState()     { on, pace, st, heat 0..1, t seconds left of this rest, n peaks so far, busy, hidden }
     paceHold(sec)   send nothing for this long (what is already on its way still comes)
     paceNow()       tests, console: end this rest now
     paceTrickle(n), paceGuardType(n), paceCall()   used by the nests and by a caller's breach (06-mission, 04-entities)

   It also gives every nest a character (NEST_KIN: who guards it and how fast it sends more) and pays for nests beyond the number needed. */
const PACE = { on: false, w: null, id: 'calm', P: null, st: 'rest', t: 0, heat: 0, hurt: 0, hp: 100, n: 0, wave: 0, gap: 0, hold: 0, tick: 0, sneak: 9, trace: 0, shots: 0, busy: false, hx: 0, hy: 0, hT: 0, lx: 0, ly: 0, ang: 0,
  tells: [], out: [], lie: [], skill: 1, ease: 0, cost: 0, sealed: 0, side: 0, said: false, late: 0 };

/* n + lv * level = how many (times G.diff.group), rest = seconds, waves = per peak, gap between them, tell = seconds of warning, nest = how fast nests send guards, call = size of the breach a caller brings.
   from: 'behind' 'ahead' 'any' 'giant' 'side'. how: 'walk' | 'lie' (waits for him) | 'drop' (breach or Collector) | 'search' (goes where he was last seen) */
const PACES = {
  calm:    { n: 2.6, lv: 0.1, rest: [80, 105], first: 60, waves: 1, tell: 4, nest: 0.9, call: 0.9, from: 'ahead', how: 'walk', mix: ['skitter', 'skitter', 'skitter', 'spitter'], label: 'SMALL PACK',
    say: 'Varga: "Small pack ahead. Take your time and pick them off."' },
  hunted:  { n: 3.4, lv: 0.15, rest: [26, 40], first: 35, waves: 1, tell: 3, nest: 0.7, call: 0.75, from: 'behind', how: 'walk', mix: ['hunter', 'hunter', 'skitter'], label: 'ON YOUR TRAIL',
    say: 'Varga: "They have your scent. Keep looking behind you."' },
  swarm:   { n: 16, lv: 0.35, rest: [100, 130], first: 55, waves: 2, gap: 9, tell: 9, nest: 0.65, call: 0.7, from: 'any', how: 'drop', th: ['swarm', 'blades', 'choir'], mix: ['skitter'], label: 'SWARM', loud: true,
    say: 'Varga: "Hear that? The whole colony is moving. Find a good spot, now!"' },
  ambush:  { n: 5.4, lv: 0.2, rest: [62, 92], first: 45, waves: 1, tell: 3.5, nest: 0.75, call: 0.8, from: 'ahead', how: 'lie', mix: ['hunter', 'spitter', 'skitter', 'hunter', 'skitter', 'spitter'], label: 'SOMETHING LIES AHEAD', soft: true,
    say: 'Varga: "Too quiet. If I wanted to jump you, I\'d do it up ahead."' },
  hunt:    { n: 4, lv: 0.15, rest: [50, 70], first: 45, waves: 1, tell: 4, nest: 0.75, call: 0.75, from: 'giant', how: 'walk', mix: ['skitter', 'hunter', 'skitter', 'spitter', 'hunter'], label: 'FROM THE CANTOR',
    say: 'Varga: "These come straight from the big one. Follow their tracks back."' },
  stealth: { n: 4, lv: 0.15, rest: [40, 55], first: 5, waves: 1, tell: 9, nest: 0.7, call: 0.75, from: 'any', how: 'search', mix: ['spitter', 'hunter', 'skitter', 'spitter'], label: 'SEARCH PARTY',
    say: 'Varga: "Somebody raised the alarm. Shut them up, or get out of there."' },
  siege:   { n: 3.2, lv: 0.12, rest: [44, 60], first: 45, waves: 2, gap: 12, tell: 4, nest: 0.7, call: 0.7, from: 'side', how: 'walk', mix: ['skitter', 'spitter', 'skitter', 'hunter'], heavy: 3, label: 'PUSH',
    say: 'Varga: "They push one side at a time. When it goes quiet, watch the other one."' },
  war:     { n: 4.4, lv: 0.1, rest: [58, 80], first: 40, waves: 1, tell: 4, nest: 0.7, call: 0.7, from: 'any', how: 'drop', drops: 2, th: ['pack', 'squad', 'wardens'], mix: ['hunter', 'spitter'], label: 'LANDING', loud: true,
    say: 'Varga: "Multiple landings round you! Pick one side and break through it."' },
  boss:    { n: 2.2, lv: 0.08, rest: [70, 95], first: 40, waves: 1, tell: 4, nest: 0.7, call: 0.7, from: 'giant', how: 'walk', mix: ['brute', 'skitter', 'skitter', 'hunter'], label: 'ESCORT',
    say: 'Varga: "Its escort knows you\'re here. It will be bigger. Much bigger."' },
};

/* ---------- nests with a character ---------- */
/* add = extra guards at the start, rate = how fast it sends more, mix = who comes out ([type, share], the rest are skitters) */
const NEST_KIN = {
  pit:   { bugs: 'Skitter pit', tithe: 'Assembly press', note: 'many small ones', add: ['skitter', 'skitter', 'skitter'], rate: 1.25, mix: [['spitter', 0.06]] },
  den:   { bugs: 'Hunter den', tithe: 'Shear press', note: 'fast ones', add: ['hunter', 'hunter'], rate: 0.8, mix: [['hunter', 0.5]] },
  bed:   { bugs: 'Spitter bed', tithe: 'Rifle press', note: 'they shoot', add: ['spitter', 'spitter'], rate: 0.75, mix: [['spitter', 0.55]] },
  court: { bugs: 'Brood court', tithe: 'Heavy press', note: 'a heavy on guard', add: ['brute'], rate: 0.6, mix: [['brute', 0.05], ['spitter', 0.15]], min: 3 },
};
function paceNests(w, level) {
  const rnd = mulberry32((level * 7919) ^ 0x5ac3), list = w.nests.slice().sort((a, b) => d2(a.x, a.y, w.start.x, w.start.y) - d2(b.x, b.y, w.start.x, w.start.y));
  const bag = []; const fill = () => { const k = Object.keys(NEST_KIN).filter(q => level >= (NEST_KIN[q].min || 1)); while (k.length) bag.push(k.splice((rnd() * k.length) | 0, 1)[0]); };
  list.forEach((n, i) => {
    if (!bag.length) fill();
    n.kin = i ? bag.shift() : 'pit'; n.kinSeen = false; if (!i && bag.includes('pit')) bag.splice(bag.indexOf('pit'), 1); // the first one he meets is the plain one
    if (G.aliens.length > G.maxAliens * 0.66) return;
    const add = NEST_KIN[n.kin].add, few = Math.max(1, Math.round(add.length * Math.min(1, G.diff.group)));
    for (let k = 0; k < few; k++) { const a = spawnAlien(add[k], n.x + rand(-100, 100), n.y + rand(-100, 100), false); if (a) { a.guard = n; a.emerge = 0; pushOut(a, a.r); } }
  });
}
function paceNestName(n) { const k = NEST_KIN[n.kin]; return n.fab ? k.tithe : k.bugs; }
/* how fast nest n sends guards: slower while the director gives him a rest, slower with every extra nest sealed */
function paceTrickle(n) { return !PACE.on || !n.kin ? 1 : PACE.P.nest * NEST_KIN[n.kin].rate * (PACE.st === 'rest' && PACE.heat < 0.35 ? 0.6 : 1) / (1 + PACE.ease * 0.5); }
function paceGuardType(n) {
  if (!PACE.on || !n.kin) return null;
  let r = Math.random(); for (const [t, k] of NEST_KIN[n.kin].mix) if ((r -= k) < 0) return t;
  return 'skitter';
}
/* a caller got through: its breach is this round's peak */
function paceCall() {
  if (!PACE.on) return 1;
  PACE.st = 'fade'; PACE.t = 6; PACE.late = 0; PACE.n++; PACE.tells.length = 0; return PACE.P.call / (1 + PACE.ease * 0.3);
}

/* ---------- outside interface ---------- */
function paceState() { return { on: PACE.on, pace: PACE.id, st: PACE.st, heat: PACE.heat, t: Math.max(0, PACE.t), n: PACE.n, busy: PACE.busy, hidden: PACE.on && paceHidden() }; }
function paceHold(sec) { PACE.hold = Math.max(PACE.hold, sec || 0); if (PACE.st === 'tell') { PACE.st = 'rest'; PACE.t = 4; PACE.tells.length = 0; } }
function paceNow() { PACE.t = 0; PACE.hold = 0; }

/* ---------- the loop ---------- */
function paceStart(w) {
  const plan = planFor(G.level) || {}, id = PACES[plan.pace] ? plan.pace : 'calm', P = PACES[id], p = G.player;
  Object.assign(PACE, { w, id, P, st: 'rest', t: P.first, heat: 0, hurt: 0, hp: 100, n: 0, wave: 0, gap: 0, hold: 0, tick: 0, sneak: 9, trace: 0, shots: 0, busy: false, hx: 0, hy: 0, hT: 0, lx: p.x, ly: p.y, ang: 0, skill: 1, ease: 0, cost: 0, sealed: 0, side: Math.random() * TAU, said: false, late: 0, chase: 0, noteT: 0,
    on: !(window.__nopace || w.limit || G.range || G.arcade || G.elite || G.daily || G.tut || w.main === 'blitz' || w.main === 'erad') });
  PACE.tells.length = PACE.out.length = PACE.lie.length = 0;
  for (const n of w.nests) n.kin = null;
  if (PACE.on) paceNests(w, G.level);
}
/* nobody knows where he is */
function paceHidden() { return STL.hunt === 0 && (PACE.sneak < 4 || PACE.trace < 0.5) || PACE.P.how === 'drop' && !G.detected; }
function paceSense(dt, p, alive) {
  const S = PACE, lost = alive ? Math.max(0, S.hp - p.hp) : 0; S.hp = alive ? p.hp : 100;
  S.hurt = Math.max(0, S.hurt + lost - S.hurt * dt / 12); if (S.st !== 'rest') S.cost += lost;
  S.sneak = p.sneak || p.proneT > 0 ? 0 : S.sneak + dt; const v = Math.hypot(p.vx, p.vy), gun = p.weapons[p.cur], loud = G.shots > S.shots && !gunSuppressed(gun && gun.def); S.shots = G.shots;
  S.trace = clamp(STL.see > 0 ? 1 : S.trace + (loud ? 0.12 : 0) + dt * (S.sneak <= 0 ? -0.05 : p.car || p.mech ? 0.05 : p.sprint && v > 60 ? 0.025 : v > 40 ? 0.011 : 0), 0, 1);
  S.hT += dt; if (S.hT > 1) { // which way he is going: smoothed over some seconds
    S.hT = 0; const dx = p.x - S.lx, dy = p.y - S.ly; S.lx = p.x; S.ly = p.y; if (Math.hypot(dx, dy) < 500) { S.hx = S.hx * 0.8 + dx; S.hy = S.hy * 0.8 + dy; }
  }
  if ((S.tick -= dt) > 0) return;
  S.tick = 0.3; S.chase = STL.hunt > 0 ? S.chase + 0.3 : 0; let f = 0;
  for (const a of G.aliens) if (a.hp > 0 && (a.aggro || a.siege) && d2(a.x, a.y, p.x, p.y) < 900 * 900) f += a.d.hvy || a.r > 20 ? 3 : 1;
  S.heat = Math.min(1, f / 14 + S.hurt / 70);
  S.busy = evtDefence(S.w) || evtBusy() || G.breachEv.length > 0 || G.machDrops.length > 0 || !!G.calls.caller;
  paceTidy();
}
function paceUpdate(w, dt, alive) {
  const S = PACE, P = S.P, p = G.player; if (!S.on || S.w !== w || G.intro || G.tut) return;
  for (let i = S.tells.length - 1; i >= 0; i--) if ((S.tells[i].t -= dt) <= 0) S.tells.splice(i, 1);
  paceSense(dt, p, alive);
  paceLie(dt); paceRewards(w, p, alive);
  if (G.phase !== 'obj' || G.extractT >= 0 || G.shuttle || G.departed || G.result != null) { S.st = 'rest'; S.t = 99; S.tells.length = 0; return; }
  S.hold = Math.max(0, S.hold - dt);
  if (!alive) { S.hold = Math.max(S.hold, 22); if (S.st !== 'rest') paceRest(1.3); S.tells.length = 0; return; } // back from the pod: time to look round first
  if (S.st === 'rest') {
    S.t -= S.busy ? 0 : S.heat > 0.35 ? -dt * 0.25 : dt; if (S.t > P.rest[1] * 1.6) S.t = P.rest[1] * 1.6; // a fight of his own pushes the next one back
    if (S.t > 0 || S.hold > 0 || S.busy || S.heat > 0.5) return;
    if (paceHidden() || d2(p.x, p.y, w.start.x, w.start.y) < 300 * 300 || w.terminals.some(t => t.inside) || P.how === 'search' && S.chase < 2.5 || S.id === 'calm' && G.level <= 1 && !doneCount()) { S.t = P.how === 'search' ? 0.3 : 1.5; return; } // look again soon
    if (!pacePlan()) { S.t = 6; return; }
    S.st = 'tell'; S.t = P.tell; S.wave = 0; S.cost = 0; paceWarn();
  } else if (S.st === 'tell') {
    S.t -= dt;
    if (S.busy) { S.st = 'rest'; S.t = 10; S.tells.length = 0; return; } // something bigger started
    if (P.how === 'search' && !G.aliens.some(a => a.hp > 0 && a.aggro && !a.colo && d2(a.x, a.y, p.x, p.y) < 1100 * 1100)) { if (S.t < P.tell - 1.5) msg('Alarm silenced: no search party', '#7dff8a'); S.tells.length = 0; paceRest(0.6); return; }
    if (S.t <= 0) { S.st = 'peak'; S.gap = 0; }
  } else if (S.st === 'peak') {
    S.gap -= dt; if (S.gap > 0) return;
    if (S.wave > 0 && (S.heat > 0.85 || S.busy && P.how !== 'drop')) { S.wave = P.waves; }
    if (S.wave < P.waves) { if (!paceSend(S.wave)) S.wave = P.waves; S.wave++; S.gap = P.gap || 0; if (S.wave < P.waves) return; }
    S.st = 'fade'; S.t = 6; S.late = 0; S.n++;
  } else { // fade
    S.t -= dt; S.late += dt;
    if (S.t <= 0 && (STL.hunt <= 1 && !S.lie.length && S.heat < 0.3 || S.late > 55)) paceRest(1);
  }
}
/* the rest after a peak: how it went decides how long, and how big the next one is */
function paceRest(k) {
  const S = PACE, bad = S.cost > 55 || G.player.dead, easy = S.cost < 12;
  S.skill = clamp(S.skill + (bad ? -0.15 : easy ? 0.06 : 0), 0.7, 1.15);
  S.st = 'rest'; S.t = rand(...S.P.rest) * k * (bad ? 1.35 : easy ? 0.9 : 1) * (0.6 + 0.32 * G.diff.wave) * (1 + S.ease); S.tells.length = 0;
}

/* ---------- where from ---------- */
const paceView = () => Math.max(VW / 2 / SCALE, v25ViewY(VH / 2 / SCALE)) + 24; // half the longer side of the screen, in world units
function paceDir(k) {
  const S = PACE, P = S.P, p = G.player, w = S.w, go = Math.hypot(S.hx, S.hy) > 60 ? Math.atan2(S.hy, S.hx) : p.ang;
  if (P.from === 'behind') return go + Math.PI + rand(-0.5, 0.5);
  if (P.from === 'ahead') return go + rand(-0.3, 0.3);
  if (P.from === 'giant') { const b = (G.colossi || [])[0], g = G.alpha && G.alpha.hp > 0 ? G.alpha : b || w.den; if (g && d2(g.x, g.y, p.x, p.y) > 500 * 500) return Math.atan2(g.y - p.y, g.x - p.x) + rand(-0.15, 0.15); }
  if (P.from === 'side') { if (!k) S.side = wrapAng(S.side + Math.PI + rand(-0.6, 0.6)); return S.side; }
  return Math.random() * TAU;
}
/* a place for a breach or a drop: out of view, open, reachable, near the wanted bearing */
function paceDropSpot(ang, arc) {
  const p = G.player, w = PACE.w, r0 = paceView() + 90;
  for (let k = 0; k < 70; k++) {
    const a = ang + rand(-1, 1) * arc * (0.4 + k / 70), r = rand(r0, r0 + 260) * (k > 45 ? 1.25 : 1), x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r;
    if (x < 150 || y < 150 || x > w.W - 150 || y > w.H - 150 || inView(x, y, 90) || !freeSpot(x, y, 50) || w.h25 && !h25Home(x, y, h25Cls(20))) continue;
    if (d2(x, y, w.start.x, w.start.y) < 260 * 260) continue;
    return { x, y, a: Math.atan2(y - p.y, x - p.x) };
  }
  return null;
}
function pacePlan() { // where this peak comes from, decided before the warning so that the warning is true
  const S = PACE, P = S.P; S.dirs = []; S.spots = [];
  if (P.how === 'drop') {
    const n = P.drops ? P.drops + (G.diffIdx > 1 ? 1 : 0) : 1, a0 = paceDir(0);
    for (let i = 0; i < n; i++) { const q = paceDropSpot(a0 + i / n * TAU, Math.PI / n); if (q) { S.spots.push(q); S.dirs.push(q.a); } }
    return S.spots.length > 0;
  }
  S.dirs.push(paceDir(0)); return true;
}
function paceWarn() {
  const S = PACE, P = S.P, col = P.soft ? '#ffd23c' : P.loud ? '#ff5a3c' : '#ff9a3a';
  for (const a of S.dirs) S.tells.push({ a, t: P.tell + 2.5, at: P.loud || P.how === 'search' ? P.tell : 0, label: P.label, col, loud: !!P.loud });
  AU.play(P.loud ? 'alarm' : P.soft ? 'pingmark' : 'beep', 1);
  if (P.loud) { G.shake = Math.max(G.shake, 5); AU.play('rumble', 0, G.player.x, G.player.y); msg((S.id === 'swarm' ? 'The ground is humming: a swarm from the ' : 'Landings from the ') + S.dirs.map(paceSide).join(' and the '), col); }
  else if (P.how === 'search') msg('Alarm raised: silence them or a search party comes', col);
  if (!S.said) { S.said = true; storyLine(P.say); }
}
const paceSide = a => ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'][(Math.round(a * 8 / TAU) + 16) % 8];

/* ---------- what comes ---------- */
function paceSend(k) {
  const S = PACE, P = S.P, p = G.player, n = Math.max(2, Math.round((P.n + lvlScale(G.level) * P.lv) * G.diff.group * S.skill / (1 + S.ease * 0.4)));
  if (P.how === 'drop') {
    if (k) { S.out.push(...evtWave(p.x, p.y, Math.round(n * 0.45), { types: P.mix, dir: S.dirs[0], arc: 0.5, aggro: true, far: Math.max(560, paceView() + 60) })); return true; } // the swarm's tail, on foot
    let sent = 0;
    for (const q of S.spots) { let s = q; if (inView(q.x, q.y, 60)) s = paceDropSpot(q.a, 0.7); if (!s) continue; startBreach(s.x, s.y, P.drops ? n / 0.65 : n, G.faction === MACH_ID ? P.th[1] : G.faction === CODA_ID ? P.th[2] : P.th[0]); sent++; }
    return sent > 0;
  }
  const mix = P.mix.slice(); if (P.heavy && k === P.waves - 1 && S.n % P.heavy === P.heavy - 1 && G.level >= 3) mix[0] = 'brute';
  if (P.how === 'search') { // they go where he was last seen, eyes open, and find him or don't
    const a0 = STL.detector || {}, x = a0.lastX || p.x, y = a0.lastY || p.y, L = evtWave(x, y, n, { types: mix, dir: S.dirs[0], arc: 0.8, far: Math.max(620, paceView() + 80) }); S.out.push(...L); if (L.length) msg('Search party: they check where you were seen', '#ff9a3a'); return L.length > 0;
  }
  const dir = S.dirs[0];
  if (P.how === 'lie') {
    const L = evtWave(p.x, p.y, n, { types: mix, dir, arc: 0.3, far: Math.max(640, paceView() + 120) }); if (!L.length) return false;
    for (const a of L) { a.rally = null; a.wx = a.x; a.wy = a.y; a.ang = Math.atan2(p.y - a.y, p.x - a.x); a.lieT = 28; S.lie.push(a); } S.out.push(...L); return true;
  }
  const L = evtWave(p.x, p.y, n, { types: mix, dir, arc: 0.4, aggro: G.detected, far: Math.max(580, paceView() + 60) }); S.out.push(...L);
  if (!G.detected) for (const a of L) a.rally = { x: p.x, y: p.y }; // each its own copy: they come to look, not to kill
  if (k && L.length) S.tells.push({ a: dir, t: 2.5, at: 0, label: P.label, col: '#ff9a3a' });
  return L.length > 0;
}
/* the ambush: they lie still until one of them notices him; then all of them are on him. He takes another way: they come looking; he sneaks off: they give up. */
function paceLie(dt) {
  const L = PACE.lie; if (!L.length) return; const p = G.player;
  let hot = false, live = false, gone = true;
  for (const a of L) { if (a.hp <= 0) { hot = hot || !a.aggroOff && a.aggro; continue; } live = true; a.wx = a.x; a.wy = a.y; a.wanderT = 1; a.lieT -= dt; if (a.aggro) hot = true; if (a.lieT > 0) gone = false; }
  if (hot && live) {
    let n = 0; for (const a of L) if (a.hp > 0) { if (!a.aggro) { a.aggro = a.spotted = true; a.lastX = p.x; a.lastY = p.y; a.alertT = 0.8; a.unseen = 0; } n++; }
    if (n > 1) { msg('Ambush!', '#ff5a3c'); AU.play('alarm'); } L.length = 0;
  } else if (!live) L.length = 0;
  else if (gone) { if (!paceHidden()) for (const a of L) if (a.hp > 0) a.rally = { x: p.x, y: p.y }; L.length = 0; } // he took another way: they get up and come looking
}
/* leftovers: somebody the director sent who lost him and stands about far out of sight goes away again (no kill, no corpse) */
function paceTidy() {
  const O = PACE.out, p = G.player;
  for (let i = O.length - 1; i >= 0; i--) {
    const a = O[i]; if (a.hp <= 0 || a.siege || a.prey) { O.splice(i, 1); continue; }
    const far = d2(a.x, a.y, p.x, p.y) > (a.aggro ? 1700 : 1150) ** 2; a.farT = far ? (a.farT || 0) + 0.3 : 0;
    if (a.farT > 20 && !inView(a.x, a.y, 120)) { a.hp = 0; a.gone = true; O.splice(i, 1); }
  }
}
/* nests beyond the number needed: a few samples, and the enemy has less to send */
function paceRewards(w, p, alive) {
  const dead = w.nests.length - nestsLeft(), need = nestNeed(w);
  if (dead > PACE.sealed) {
    PACE.sealed = dead;
    if (dead > need && G.result == null) { const last = dead === w.nests.length; PACE.ease += 0.3; evtPay(2, last ? 1 : 0); msg('Extra ' + nestWord(w, 1).toLowerCase() + ' down: +2 samples' + (last ? ', +1 rare' : '') + '. Fewer attacks from now on', '#7dff8a'); AU.play('sting'); }
  }
  PACE.noteT = Math.max(0, (PACE.noteT || 0) - (PACE.tick === 0.3 ? 0.3 : 0));
  if (alive && PACE.tick === 0.3 && G.phase === 'obj') for (const n of w.nests) if (n.kin && !n.kinSeen && !n.dead && d2(n.x, n.y, p.x, p.y) < 700 * 700) { n.kinSeen = true; if (PACE.noteT <= 0) { PACE.noteT = 30; msg(paceNestName(n) + ' ahead: ' + NEST_KIN[n.kin].note, '#ffb27a'); } }
}

/* ---------- the warning: chevrons on the ground round the soldier, running in from where they come ---------- */
function paceMarks() {
  const p = G.player; if (!PACE.on || !PACE.tells.length || p.dead || G.result != null) return;
  const X = (x, y) => w2sx(x), Y = (x, y) => w2sy(y, groundZ(x, y)), z = Math.max(0.8, SCALE), R = Math.min(250, Math.min(VW, VH) * 0.36 / SCALE);
  for (const q of PACE.tells) {
    const ca = Math.cos(q.a), sa = Math.sin(q.a), rgb = hexRgb(q.col), fade = Math.min(1, q.t / 1.2), pt = (r, o) => { const x = p.x + ca * r - sa * o, y = p.y + sa * r + ca * o; return [X(x, y), Y(x, y)]; };
    ctx.save(); ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
    for (let i = 0; i < 3; i++) {
      const f = (G.t * (q.loud ? 1.5 : 0.9) + i / 3) % 1, r = R - f * 70, al = Math.sin(f * Math.PI) * fade * (q.loud ? 1 : 0.85), h = q.loud ? 30 : 20, a = pt(r + h * 0.6, -h), b = pt(r, 0), c = pt(r + h * 0.6, h);
      for (const [col, lw] of [['rgba(12,10,8,' + 0.65 * al + ')', q.loud ? 9 : 7], ['rgba(' + rgb + ',' + al + ')', q.loud ? 5 : 3.5]]) { ctx.strokeStyle = col; ctx.lineWidth = lw * z; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
    }
    const l = pt(R + 38, 0), left = q.at ? q.t - 2.5 : 0;
    ctx.globalAlpha = fade; deckLabel(q.label + (left > 0.2 ? ' · ' + Math.ceil(left) + ' s' : ''), clamp(l[0], 80, VW - 80), clamp(l[1], 100, VH - 90), q.col); ctx.restore();
  }
}
mxAdd({ id: 'pacing', kind: 'core', room: w => Math.min(11, Math.round(w.nests.length * 2.2)), start: paceStart, update: paceUpdate, marks: paceMarks,
  mini(w, c, k, pulse) { // the bearing on the minimap too
    if (PACE.w !== w || !PACE.tells.length) return; const p = G.player;
    for (const q of PACE.tells) { c.save(); c.translate(p.x * k, p.y * k); c.rotate(q.a); c.fillStyle = q.col; c.globalAlpha = 0.6 + 0.4 * Math.sin(G.t * 9); c.beginPath(); c.moveTo(20, 0); c.lineTo(28, -5); c.lineTo(28, 5); c.closePath(); c.fill(); c.restore(); }
  } });
