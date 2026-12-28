/* ===================== extractions =====================
   How a mission ends. w.exit (from the plan line, planFor().exit) names one of these; every one ends with the Heron on a pad and
   one second on its ramp (updateHeron, 06-mission).
     heron      call it, hold 60 s, three waves, each announced with its bearing 6 s ahead
     waveoff    the pad gets too hot: the Heron breaks off and names a second pad (w.exB); run for it with the horde behind you
     flak       two flak sites cover the pad (w.exFlak, ordinary 'aa' outposts): it only lands once both are gone
     laststand  2:30 out: guns, walls and supplies come down first, then three big waves
     burn       the destroyer burns the zone behind you: a wall of fire that keeps pace with you, up to the edge of the pad
     wounded    lands early with two engines hit: hold E at both while enemies go for the hull
   State: EX (reset by exStart on every mission start). G.extractT = seconds to touchdown (>= 0 from the call until it has landed;
   an exit that waits for you to do something first keeps it frozen), G.shuttle as in updateHeron plus these states / flags:
     s.state 'off'   breaking off (climbs away, then G.shuttle = null)
     s.state 'pass'  a pass over the flak
     s.shut          landed, ramp up: no boarding yet (wounded)
     s.hurt          0..2 burning engines
   Waves: EX.plan = [{ t, push, mul, dirs }]: sent when G.extractT falls to t. exTell shows the arrows on the ground and the maps.
   Hooks in shared files: startExtraction (05), exTick from updateMission and updateHeron (06), exCards / exBanner / exBrief (10-hud),
   exSafe (12-combat landing), w.pads (ground shadows in 07-art, 07o-terrain25). Death: nothing here is lost while you are in the pod. */
const EX = { id: 'heron', plan: [], tell: [], patch: [] };
const EX_LEAD = 6, EX_YEL = '#ffd23c', EX_RED = '#ff6b4a';
const EXITS = {};
const exAlive = () => { const p = G.player; return !p.dead && p.dropT <= 0; };
const exPilot = () => hasBooster('pilot') ? 0.75 : 1;
const exDirName = a => ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'][(Math.round(a * 8 / TAU) + 16) % 8];
const exDist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const exAirY = h => V25.on ? h * OUT_HK : h * 0.35; // what a height looks like as world y in either view (Heron, flak puffs)

function exStart(w) {
  for (const k in EX) delete EX[k]; // nothing from the last mission
  Object.assign(EX, { id: G.arcade ? 'heron' : w.exit || 'heron', began: false, called: false, phase: '', t: 0, plan: [], tell: [], patch: [], old: null, F: 0, u: null, warn: 0, siege: null, shellT: 0, fireT: 0, beepT: 0, broke: 0, passT: 0, halted: false, said: 0 });
  if (G.arcade || G.range) { w.exB = null; w.exFlak = []; w.pads = null; } // one plain pad there
  if (EX.id === 'waveoff' && !w.exB || EX.id === 'flak' && !(w.exFlak || []).length || !EXITS[EX.id]) EX.id = 'heron';
  if (EX.id === 'flak') for (const s of w.exFlak) { // ordinary flak sites from here on: art, damage, charges and map marks are 06e's
    const q = { k: 'aa', fac: outFac(w), x: s.x, y: s.y, ang: s.ang, exit: true };
    Object.assign(q, { found: true, done: false, dead: false, flash: 0, hp: OUT_DEF.aa.hp, max: OUT_DEF.aa.hp, charge: null, ph: s.ang, rot: s.ang, fireT: 0, tgt: null });
    w.outposts.push(q);
  }
}
const exFlak = () => (G.world.outposts || []).filter(q => q.exit && !q.dead);
function exMsg(t, col = EX_YEL, snd) { msg(t, col); if (snd) AU.play(snd); }

/* ---------- waves ---------- */
/* a bearing off the pad with open ground to come in on, away from the ones in `avoid`; ok(x, y) can rule ground out */
function exDir(pad, avoid = [], ok) {
  let best = 0, bs = -1e9; const a0 = Math.random() * TAU;
  for (let i = 0; i < 16; i++) {
    const a = wrapAng(a0 + i / 16 * TAU); let s = Math.random() * 1.5;
    for (const r of [560, 700, 900]) for (const d of [-0.35, 0, 0.35]) { const x = pad.x + Math.cos(a + d) * r, y = pad.y + Math.sin(a + d) * r; if (freeSpot(x, y, 60) && (!ok || ok(x, y))) s += lineOfSight(x, y, pad.x, pad.y) ? 1 : 0.6; }
    for (const q of avoid) { const g = Math.abs(angDiff(q, a)); if (g < 1.1) s -= (1.1 - g) * 6; }
    if (s > bs) { bs = s; best = a; }
  }
  return best;
}
function exPlan(T, list) { // [[t, push, mul, number of bearings], ...]
  G.extractT = G.extractMax = T;
  EX.plan = list.filter(q => q[0] <= T).map(q => ({ t: q[0], push: q[1], mul: q[2] || 1, n: q[3] || 1, dirs: null }));
}
function exAim(W) { // pick the bearings of a wave and start its arrows
  const past = EX.lastDirs || []; W.dirs = [];
  for (let i = 0; i < W.n; i++) W.dirs.push(exDir(G.world.extract, past.concat(W.dirs), EX.ok));
  EX.lastDirs = W.dirs; W.told = true;
}
function exWave(push, dirs, mul = 1, o = {}) {
  const n = extractionWave(push, Object.assign({ dirs, mul, ok: EX.ok }, o));
  for (const a of dirs || []) EX.tell.push({ a, t: 5, sent: true, pad: o.pad || G.world.extract, push });
  return n;
}
/* the entry lane for unit k of a wave: squads of five, shared out over the announced bearings, two lanes each */
function exLane(lanes, dirs, k) {
  const g = Math.floor(k / 5), a = dirs[g % dirs.length], own = lanes.filter(q => dirs.every(b => Math.abs(angDiff(a, q.angle)) <= Math.abs(angDiff(b, q.angle)) + 1e-6)), pool = own.length ? own : lanes;
  return pool[Math.floor(g / dirs.length) % Math.min(2, pool.length)];
}
/* the countdown shared by every exit: waves, the approach at T-10, the last seconds, touchdown */
function exHold(dt) {
  if (G.extractT < 0) return;
  const before = G.extractT, w = G.world; G.extractT -= dt;
  for (const W of EX.plan) {
    if (W.sent) continue;
    if (!W.told && G.extractT <= W.t + EX_LEAD) { exAim(W); AU.play('beep', 1); if (G.extractT > W.t) for (const a of W.dirs) EX.tell.push({ a, t: G.extractT - W.t, W, pad: w.extract, push: W.push }); }
    if (before > W.t && G.extractT <= W.t) { W.sent = true; exWave(W.push, W.dirs, W.mul); if (W.push === 3) { msg((W.n > 1 ? 'Heavy push from the ' + W.dirs.map(exDirName).join(' and ') : 'Heavy push from the ' + exDirName(W.dirs[0])), EX_RED); AU.play('alarm'); } }
  }
  if (G.extractT <= 10 && !G.shuttle) exLaunch();
  if (G.extractT <= 5 && Math.ceil(before) !== Math.ceil(G.extractT) && G.extractT > 0) AU.play('beep', 3);
  if (G.extractT <= 0) {
    G.extractT = -1; const s = G.shuttle; s.state = 'wait'; G.shake = Math.max(G.shake, 5);
    if (EXITS[EX.id].landed) EXITS[EX.id].landed(s); else msg('Heron landed. Board the ramp!', EX_YEL);
  }
}
function exLaunch() {
  const e = G.world.extract;
  G.shuttle = { t: 0, state: 'approach', board: 0, ramp: 0, x: e.x - 1500, y: e.y - 500, h: 600 };
  if (EX.id === 'wounded') G.shuttle.hurt = 2;
  msg('Heron on approach', EX_YEL); AU.play('heron', 0, e.x, e.y);
}
const exNextWave = () => EX.plan.find(W => !W.sent);

/* ---------- called from the shared files ---------- */
/* the pad terminal (startExtraction, 05-callins) */
function exCall() {
  const X = EXITS[EX.id], first = !EX.called; EX.called = true; EX.lastDirs = null; EX.tell.length = 0;
  G.stratUsed++; bark('extract');
  X.call();
  if (first && !X.late) exTitan(); // laststand: with the second wave, so there is time to dig in
}
function exTitan() { // the extraction heavy walks in on the signal
  const e = G.world.extract, titan = e.titan;
  if (!titan || !(titan.hp > 0) || titan.told) return;
  titan.told = true; titan.rally = { x: e.x, y: e.y };
  if (G.faction === MACH_ID) { msg('ASSESSOR PRIME DETECTED', '#ff5a48'); AU.play('dropalarm'); } else if (G.faction === CODA_ID) { msg('GREAT REQUIEM DETECTED', CODA_COL); AU.play('riftopen'); } else { msg('BILE TITAN DETECTED', '#ffb21e'); AU.play('alarm'); }
}
/* every frame from updateMission, before updateHeron */
function exTick(dt) {
  for (let i = EX.tell.length - 1; i >= 0; i--) if ((EX.tell[i].t -= dt) <= 0) EX.tell.splice(i, 1);
  if (G.phase !== 'exfil' || G.arcade && G.arcade.prep > 0) return;
  const X = EXITS[EX.id];
  if (!EX.began) { EX.began = true; if (X.begin && !G.result) X.begin(); }
  EX.t += dt;
  if (X.tick && !G.result) X.tick(dt, exAlive()); else exHold(dt);
}
/* extra flight states of the Heron (updateHeron); true = handled */
function exHeron(s, dt) {
  if (s.hurt && s.state !== 'leave') { // smoke and sparks from the engines that still burn
    const l = V25.on ? v25Lift(s.h + 47) : -s.h * 0.35;
    if (Math.random() < dt * 14 * s.hurt) for (const f of exBurning(s)) { const q = part(s.x + f.dx + rand(-8, 8), s.y + f.dy * 0.75 + l + rand(-5, 5), rand(-20, 10) - (s.state === 'approach' ? 60 : 0), -rand(25, 60), rand(1.4, 2.6), rand(7, 12), 'rgba(34,30,28,.5)', 0.97, 20); q.kind = 3; }
    if (Math.random() < dt * 9) for (const f of exBurning(s)) part(s.x + f.dx + rand(-7, 7), s.y + f.dy * 0.75 + l, rand(-40, 40), -rand(20, 80), rand(0.25, 0.5), rand(3, 6), Math.random() < 0.5 ? '#ff8a2a' : '#ffd25a', 0.92);
  }
  if (s.state === 'off') { // gaining height along its nose
    s.t2 = (s.t2 || 0) + dt; s.h += (60 + s.t2 * 190) * dt; s.x += (40 + s.t2 * 230) * dt; s.y -= 30 * dt; s.ramp = Math.max(0, s.ramp - dt * 2);
    if (s.t2 > 3.4) G.shuttle = null;
    return true;
  }
  if (s.state === 'pass') { // across the pad, nose first, through the flak
    s.x += 520 * dt; s.y += 26 * dt;
    for (const q of exFlak()) if (Math.abs(s.x - q.x) < 700) { q.fireT = Math.max(q.fireT, 0.5); q.tgt = { x: s.x, y: s.y }; }
    if (exFlak().length && Math.random() < dt * 7) exPuff(s);
    if (s.x > s.x1) G.shuttle = null;
    return true;
  }
  return false;
}
function exPuff(s, near = 1) { G.outFlak.push({ x: s.x + rand(-130, 150) * near, y: s.y + rand(-60, 60) * near, h: exAirY(s.h) + rand(-40, 40), t: 0, max: 0.8, big: false }); addLight(s.x, s.y - exAirY(s.h), 160, '255,190,110', 0.12, 1); }
/* where a reinforcement pod may come down: never behind the fire line (12-combat landing) */
function exSafe(x, y) {
  if (EX.id !== 'burn' || !EX.u || G.phase !== 'exfil' || G.range) return null;
  const s = exDepth(x, y), lim = Math.max(0, EX.F - 420);
  return s > lim ? { x: x - EX.u.x * (s - lim), y: y - EX.u.y * (s - lim) } : null;
}

/* ---------- HUD ---------- */
function exWaveLine() {
  const W = exNextWave(), n = EX.plan.length, i = W ? EX.plan.indexOf(W) + 1 : n;
  if (W && W.told) return 'Wave ' + (EX.first + i) + ' from the ' + W.dirs.map(exDirName).join(' + ') + ' · ' + Math.max(1, Math.ceil(G.extractT - W.t)) + ' s';
  return W ? 'Next wave in ' + Math.max(1, Math.ceil(G.extractT - W.t)) + ' s' : 'Last wave · hold on';
}
function exCards(card) {
  const X = EXITS[EX.id], s = G.shuttle, T = G.extractT, pilot = G.extractMax || 60;
  if (s && s.state === 'off') return card('y act', 'NEW PAD', '', 'It breaks off');
  const own = X.card && X.card(card, s, T); if (own) return own;
  if (s && s.state === 'wait') return card('y act', 'BOARD THE HERON', '', 'Stay in the ramp box · 1 s', s.board || 0);
  if (T >= 0) return card('y act', 'HOLD THE PAD', fmtTime(T + 0.99), exWaveLine(), 1 - T / pilot);
  return card('y', 'EXTRACT', '', 'Pad terminal · <span class="code">' + arrowsHtml(CALLIN_BY_ID.extract.code) + '</span> · ' + (X.hint ? X.hint() : '3 waves'));
}
function exBanner() { const X = EXITS[EX.id]; return X.banner ? X.banner() : 'HERON INBOUND ' + fmtTime(G.extractT + 0.99); }
function exBrief(objRow) { const X = EXITS[G.world.exit] || EXITS.heron; return objRow('y', 'extract', X.name, X.tip); }

/* ---------- the plain one ---------- */
EXITS.heron = {
  name: 'Extract', tip: 'Call the Heron at the pad and hold for 60 s. Arrows show where each wave comes from',
  call() {
    const T = 60 - (hasBooster('pilot') ? 15 : 0);
    exPlan(T, [[35, 2, 1, 1], [10, 3, 1, 2]]); EX.first = 1;
    exWave(1, [exDir(G.world.extract)]); EX.lastDirs = [EX.tell[0].a];
    msg('Heron inbound. Hold the pad!', EX_YEL); AU.play('alarm');
  }
};

/* ---------- wave-off: a second pad ---------- */
EXITS.waveoff = {
  name: 'Extract: two pads', tip: 'The first pad may get too hot to land on. Be ready to run for the second one',
  hint: () => '2 waves',
  gen(w, level, c) {
    const A = w.extract, far = q => exDist(q, w.start) > 500 && w.nests.every(n => exDist(q, n) > (n.creepR || 250) + 190) && w.terminals.concat(w.pois || [], [w.gen, w.den, w.camp, w.evac, w.evac && w.evac.pad, w.heart, w.tower, w.clutch, w.post, w.roost], mxKeep(w).map(k => ({ x: k[0], y: k[1] }))).every(k => !k || exDist(q, k) > 330);
    let q = null;
    for (let k = 0; k < 2600 && !q; k++) {
      const x = 420 + c.rnd() * (w.W - 840), y = 420 + c.rnd() * (w.H - 840), d = Math.hypot(x - A.x, y - A.y), relax = k > 1300 ? 0.8 : 1;
      if (d < 1300 * relax || d > 2000 / relax || !far({ x, y }) || !c.clear(x, y, k < 1300 ? 175 : k < 2000 ? 150 : 128)) continue;
      q = { x, y };
    }
    if (!q) return;
    w.exB = { x: q.x, y: q.y, r: 120, term: { x: q.x + 112, y: q.y + 14 } }; w.pads = [A, w.exB];
  },
  keep: w => w.exB ? [[w.exB.x, w.exB.y, 190]] : [],
  call() {
    exPlan(Math.round(38 * exPilot()), [[20, 2, 1, 1]]); EX.first = 1; EX.phase = 'first';
    exWave(1, [exDir(G.world.extract)]); EX.lastDirs = [EX.tell[0].a];
    msg('Heron inbound. Hold the pad!', EX_YEL); AU.play('alarm');
  },
  tick(dt) {
    const w = G.world, s = G.shuttle;
    if (EX.phase === 'first') {
      if (G.extractT < 0) return;
      if (s && G.extractT < 7.5 && Math.random() < dt * 9) exPuff(s, 0.8);
      if (s && G.extractT < 7.5 && !EX.said) { EX.said = 1; msg('Heron: taking fire on the way in!', EX_RED); AU.play('siren'); }
      if (s && G.extractT <= 4.2) return exWaveOff(s);
    }
    exHold(dt);
  },
  card(card, s, T) {
    if (EX.phase !== 'run' || s && s.state === 'wait') return '';
    const d = exDist(G.player, G.world.extract);
    return d > 260 ? card('y act', 'RUN TO THE NEW PAD', Math.round(d / 10) + ' m', 'Heron there in ' + fmtTime(T + 0.99) + ' · it will wait', 1 - T / G.extractMax) : card('y act', 'HOLD THE NEW PAD', fmtTime(T + 0.99), exWaveLine(), 1 - T / G.extractMax);
  },
  banner: () => EX.phase === 'run' ? (exDist(G.player, G.world.extract) > 260 ? 'NEW PAD ' + exDirName(Math.atan2(G.world.extract.y - G.player.y, G.world.extract.x - G.player.x)) + ' · RUN' : 'HERON INBOUND ' + fmtTime(G.extractT + 0.99)) : 'HERON INBOUND ' + fmtTime(G.extractT + 0.99)
};
function exWaveOff(s) {
  const w = G.world, A = w.extract, B = w.exB, back = Math.atan2(A.y - B.y, A.x - B.x), D = exDist(A, B);
  s.state = 'off'; s.t2 = 0; EX.phase = 'run'; EX.old = A; EX.tell.length = 0;
  for (let i = 0; i < 5; i++) exPuff(s, 0.5);
  B.titan = A.titan; A.titan = null; w.extract = B; // every system that reads w.extract now means the second pad; A stays in w.pads
  exPlan(Math.round(D / 165 * 1.35 + 12), [[9, 3, 0.8, 2]]); EX.first = 2; EX.lastDirs = null;
  // the horde: from the far side of the old pad, already on your trail
  exWave(2, [back, back + 0.9, back - 0.9], 1.3, { pad: A, hunt: true });
  if (B.titan && B.titan.hp > 0) B.titan.rally = { x: B.x, y: B.y };
  msg('Too hot! Breaking off. New pad ' + Math.round(D / 10) + ' m ' + exDirName(back + Math.PI), EX_RED); AU.play('alarm'); G.shake = Math.max(G.shake, 6);
  storyLine('Heron: "I can\'t set down in that. Second pad, follow the light. Move!"');
  if (!G.departed) { const k = 0.45, q = h25OrFree(lerp(A.x, B.x, k), lerp(A.y, B.y, k)); G.pods.push({ kind: 'supply', x: q.x, y: q.y, ang: 0, fall: 2.2, landed: false, used: false, life: 0 }); EX.crate = q; }
}
function h25OrFree(x, y) { return missionSpot(G.world, x, y, 30); }

/* ---------- flak over the pad ---------- */
EXITS.flak = {
  name: 'Extract under flak', tip: 'Flak covers the pad. Blow it up (grenades, strikes or a charge with E), before or after you call',
  hint: () => { const n = exFlak().length; return n ? n + ' flak site' + (n > 1 ? 's' : '') + ' first' : 'Flak gone · fast pickup'; },
  gen(w, level, c) {
    const e = w.extract, out = [];
    for (let k = 0; k < 1600 && out.length < 2; k++) {
      const a = c.rnd() * TAU, d = (k < 900 ? 520 : 440) + c.rnd() * 260, x = e.x + Math.cos(a) * d, y = e.y + Math.sin(a) * d;
      if (!c.clear(x, y, k < 700 ? 90 : 66) || w.nests.some(n => exDist(n, { x, y }) < 420) || out.some(q => exDist(q, { x, y }) < (k < 900 ? 620 : 420))) continue;
      if (w.terminals.concat(w.pois || [], [w.evac && w.evac.pad, w.gen, w.post, w.camp]).some(q => q && exDist(q, { x, y }) < 260)) continue;
      out.push({ x, y, ang: c.rnd() * TAU });
    }
    w.exFlak = out;
  },
  keep: w => (w.exFlak || []).map(q => [q.x, q.y, 84]),
  begin() { const n = exFlak().length; if (n) storyLine('Heron: "Flak round the pad. I land when it\'s gone, not before."'); },
  call() {
    EX.first = 1;
    if (!exFlak().length) { EX.phase = 'in'; exPlan(Math.round(30 * exPilot()), [[10, 3, 1, 2]]); exWave(1, [exDir(G.world.extract)]); msg('Heron: skies are clear. Coming straight in!', '#7dff8a'); AU.play('sting'); return; }
    EX.phase = 'flak'; EX.passT = 3; EX.waveT = 34; EX.nWave = 1; G.extractT = G.extractMax = 60; EX.plan = [];
    exWave(1, [exDir(G.world.extract)], 0.8);
    for (const q of exFlak()) exGuard(q);
    msg('Heron holding off. Destroy the flak!', EX_RED); AU.play('alarm');
  },
  tick(dt, alive) {
    if (EX.phase !== 'flak') return exHold(dt);
    G.extractT = 60; const n = exFlak().length, e = G.world.extract;
    if (!G.shuttle && (EX.passT -= dt) <= 0 && n) { EX.passT = 9; G.shuttle = { t: 0, state: 'pass', board: 0, ramp: 0, x: e.x - 1500, y: e.y - 60, x1: e.x + 1500, h: 430 }; AU.play('heron', 0, e.x, e.y); }
    if (alive && (EX.waveT -= dt) <= 0 && EX.nWave < 4) { EX.waveT = 36; const d = exDir(e, EX.lastDirs || []); EX.lastDirs = [d]; exWave(2, [d], 0.55); EX.nWave++; msg('More of them from the ' + exDirName(d), EX_RED); }
    if (n) { if (n !== EX.said) { if (EX.said) { msg('One flak site left', EX_YEL); } EX.said = n; } return; }
    EX.phase = 'in'; if (G.shuttle && G.shuttle.state === 'pass') G.shuttle = null;
    exPlan(Math.max(12, Math.round(18 * exPilot())), [[8, 3, 1, 2]]); EX.first = EX.nWave;
    msg('Flak down. Get to the pad!', '#7dff8a'); AU.play('sting'); storyLine('Heron: "That\'s my window. Coming in."');
  },
  card(card, s, T) {
    if (EX.phase !== 'flak') return '';
    const n = exFlak().length;
    return card('o act', 'DESTROY THE FLAK', (G.world.exFlak.length - n) + '/' + G.world.exFlak.length, 'Explosives, or a charge [E] · then it lands', 0) ;
  },
  banner: () => EX.phase === 'flak' ? '' : 'HERON INBOUND ' + fmtTime(G.extractT + 0.99)
};
function exGuard(q) { // a few defenders walk up to each flak site from out of sight
  const a = exDir(q), n = 2 + Math.round(G.diff.group * 1.5);
  extractionWave(2, { pad: q, dirs: [a], count: n });
}

/* ---------- last stand ---------- */
EXITS.laststand = {
  name: 'Extract: last stand', tip: 'The Heron is 2:30 out. Guns, walls and supplies drop first, then three big waves',
  hint: () => 'guns and supplies first', late: true,
  call() {
    const k = exPilot(), e = G.world.extract, T = Math.round(150 * k); EX.first = 0;
    exPlan(T, [[Math.round(108 * k), 1, 1.5, 1], [Math.round(66 * k), 2, 1.35, 2], [Math.round(22 * k), 3, 1.35, 3]]);
    for (const W of EX.plan) { exAim(W); W.told = false; W.keep = W.dirs; } // known now, so the guns can face them
    const d1 = EX.plan[0].dirs[0], d2a = EX.plan[1].dirs[0], d2b = EX.plan[1].dirs[1];
    if (!G.departed) {
      const put = (kind, a, r, i, ang = a) => { const q = missionSpot(G.world, e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, 26); G.pods.push({ kind, x: q.x, y: q.y, ang, fall: 1.6 + i * 0.7, landed: false, used: false, life: 0 }); };
      put('hmgnest', d1, 165, 0); put('barrier', d1, 250, 1); put('hmgnest', d2a, 165, 2); put('sentry', d2b, 160, 3); put('barrier', d2a, 250, 4); put('supply', d1 + Math.PI, 150, 5); put('supply', d1 + Math.PI + 0.5, 165, 6);
      for (const c of CALLINS) if (!c.falcon && G.cd[c.id]) G.cd[c.id] = 0; falconReset();
      msg('Supplies dropping. Man the guns [E]', '#7dff8a'); storyLine('Heron: "Two and a half minutes out. Dig in and make them pay."');
    } else msg('No drops left. Hold the pad!', EX_RED);
    AU.play('alarm');
  },
  tick(dt) { exHold(dt); if (EX.plan[1] && EX.plan[1].sent) exTitan(); },
  card(card, s, T) {
    if (s || T < 0 || EX.plan[0].sent) return '';
    return card('y act', 'DIG IN', fmtTime(T - EX.plan[0].t + 0.99), 'First wave from the ' + exDirName(EX.plan[0].keep[0]) + ' · man the guns [E]', 1 - (T - EX.plan[0].t) / (G.extractMax - EX.plan[0].t));
  }
};

/* ---------- the fire line ---------- */
const EXB = { end: 235, v0: 70, v1: 290, gap: 330, k: 0.6, warn: 5, back: 600 };
const exDepth = (x, y) => { const e = G.world.extract; return (x - e.x) * EX.u.x + (y - e.y) * EX.u.y; }; // distance from the pad on the side you come from
EXITS.burn = {
  name: 'Extract ahead of the fire', tip: 'Once the job is done the destroyer burns the zone behind you. Keep ahead of the red line on the map; the Heron comes by itself',
  hint: () => 'the Heron is on its way',
  begin() {
    if (G.departed) { EX.id = 'heron'; return; }
    const w = G.world, e = w.extract, p = G.player, far = exDist(p, e) > 450, tx = far ? p.x : w.W / 2, ty = far ? p.y : w.H / 2, l = Math.hypot(tx - e.x, ty - e.y) || 1;
    EX.u = { x: (tx - e.x) / l, y: (ty - e.y) / l }; EX.F = Math.max(1050, exDist(p, e) + EXB.back); EX.stand = Math.round(clamp(24 + (1600 - exDist(p, e)) / 60, 24, 40)); // a short run means a longer stand
    EX.warn = EXB.warn; EX.phase = 'run'; EX.called = true;
    EX.ok = (x, y) => exDepth(x, y) < Math.max(EXB.end - 20, EX.F - 330);
    G.extractT = G.extractMax = Math.round(20 * exPilot()); EX.plan = [];
    msg('Fire mission behind you in ' + EXB.warn + ' s. Run for the pad!', EX_RED); AU.play('siren');
    storyLine('Oath Actual: "We\'re burning the whole zone. Heron is already moving. So should you."');
  },
  call() {},
  tick(dt, alive) {
    if (EX.warn > 0) { const b = EX.warn; EX.warn -= dt; if (alive) EX.F = clamp(exDepth(G.player.x, G.player.y) + EXB.back, 1050, EX.F); // the marked line follows you until the first shell
      if (Math.ceil(b) !== Math.ceil(EX.warn) && EX.warn < 4) AU.play('beep', 1); if (EX.warn <= 0) { AU.play('bigboom'); G.shake = Math.max(G.shake, 10); G.flash = Math.max(G.flash || 0, 0.15); msg('Fire line moving!', EX_RED);
      const q = G.player, e = G.world.extract, d = exDist(q, e); if (alive && d > 1000) { const a = Math.atan2(e.y - q.y, e.x - q.x); exWave(2, [a], 0.6, { pad: missionSpot(G.world, q.x + Math.cos(a) * 520, q.y + Math.sin(a) * 520, 30), hunt: true }); } // and something in the way
      } return; }
    const p = G.player, gap = EX.F - exDepth(p.x, p.y);
    if (!EX.halted) {
      const v = !alive ? 0 : clamp(110 + (gap - EXB.gap) * EXB.k, EXB.v0, EXB.v1) * (G.diffIdx > 1 ? 1.1 : 1); // it stays right behind you, slows when it is close, and waits for a pod
      EX.F = Math.max(EXB.end, EX.F - (EX.phase === 'in' ? Math.min(v, Math.max(20, (EX.F - EXB.end) / Math.max(1, G.extractT - 6))) : v) * dt); // during the stand it closes in and stops as the Heron comes down
      if (EX.F <= EXB.end) { EX.halted = true; msg('Fire line holds', EX_YEL); }
    }
    exBurn(dt, alive, gap, p);
    if (EX.phase === 'run') {
      if (EX.F > 1000 && exDist(p, G.world.extract) > 480) return;
      const T = Math.round(EX.stand * exPilot()); EX.phase = 'in'; exTitan(); exPlan(T, [[T - 6, 2, 0.8, 1], [9, 3, 0.8, 1]]); EX.first = 0;
    }
    exHold(dt);
  },
  card(card, s, T) {
    if (s && s.state === 'wait') return '';
    const gap = EX.u ? Math.max(0, EX.F - exDepth(G.player.x, G.player.y)) : 0, d = Math.round(exDist(G.player, G.world.extract) / 10);
    if (EX.warn > 0) return card('o act', 'FIRE MISSION', Math.ceil(EX.warn) + ' s', 'Run for the pad · ' + d + ' m', 1 - EX.warn / EXB.warn);
    if (EX.phase === 'run') return card('o act', 'OUTRUN THE FIRE', Math.round(gap / 10) + ' m', 'Pad ' + d + ' m · red line on the map', clamp(gap / 600, 0, 1));
    return card('y act', 'HOLD THE PAD', fmtTime(T + 0.99), EX.halted ? exWaveLine() : 'Fire behind you · ' + Math.round(gap / 10) + ' m', 1 - T / G.extractMax);
  },
  banner: () => EX.warn > 0 ? 'FIRE MISSION IN ' + Math.ceil(EX.warn) : EX.phase === 'run' ? '' : 'HERON INBOUND ' + fmtTime(G.extractT + 0.99)
};
function exBurn(dt, alive, gap, p) {
  const e = G.world.extract, u = EX.u, tx = -u.y, ty = u.x, side = (p.x - e.x) * tx + (p.y - e.y) * ty, live = Math.abs(gap) < 1150, W = G.world.W, H = G.world.H;
  const at = (o, d) => ({ x: e.x + u.x * (EX.F + d) + tx * o, y: e.y + u.y * (EX.F + d) + ty * o }), inside = q => q.x > 0 && q.y > 0 && q.x < W && q.y < H;
  if (live) AU.loop('fire', clamp(1.1 - gap / 900, 0.15, 1), e.x + u.x * EX.F + tx * side, e.y + u.y * EX.F + ty * side);
  if (live && fxOn() && (EX.fireT -= dt) <= 0) { // smoke rolling off the front
    EX.fireT = 0.12; const q = at(side + rand(-700, 700), rand(20, 90)); if (inside(q)) { const m = part(q.x, q.y + (V25.on ? v25Lift(groundZ(q.x, q.y) + 60) : -20), rand(-15, 15), -rand(35, 70), rand(1.6, 2.6), rand(14, 24), 'rgba(26,22,20,.45)', 0.98, 26); if (m) m.kind = 3; }
  }
  if (live && !EX.halted && (EX.shellT -= dt) <= 0) { // shells walking in behind it
    EX.shellT = rand(0.35, 0.6); const q = at(side + rand(-560, 560), rand(120, 230));
    if (inside(q)) { G.beams.push({ x: q.x, y: q.y, t: 0, max: 0.25, w: 12 }); G.blastSrc = 'the fire line'; G.ally = true; fx2Kind('c'); explode(q.x, q.y, 72, 160, true); G.ally = false; G.blastSrc = null; }
  }
  if ((EX.scanT = (EX.scanT || 0) - dt) <= 0) { // nothing lives behind the line
    EX.scanT = 0.25; G.ally = true;
    for (const a of G.aliens) if (a.hp > 0 && !a.colo && !a.tut && !(a.emerge > 0) && exDepth(a.x, a.y) > EX.F + 60) { a.burn = Math.max(a.burn || 0, 2); damageAlien(a, 90, 0, 0, true); }
    G.ally = false;
  }
  if (alive && gap < -25) { G.hitBy = 'the fire line'; G.stat.fire = 0.5; hurtPlayer((30 + Math.min(60, -gap * 0.3)) * dt / Math.max(0.6, G.diff.dmg), true); G.hitBy = null; }
}

/* ---------- a damaged Heron ---------- */
const EX_FIX = 8; // seconds of holding E per engine
EXITS.wounded = {
  name: 'Extract: damaged Heron', tip: 'It lands early with two engines hit. Hold E at each engine while enemies go for the hull',
  hint: () => 'it comes in damaged',
  call() {
    const e = G.world.extract; EX.first = 1; EX.patch = [{ x: e.x - 32, y: e.y - 88, dx: -32, dy: -62, f: 0, name: 'NORTH ENGINE' }, { x: e.x - 32, y: e.y + 88, dx: -32, dy: 62, f: 0, name: 'SOUTH ENGINE' }];
    exPlan(16, []); exWave(1, [exDir(e)], 0.8); EX.lastDirs = [EX.tell[0].a]; EX.phase = 'in';
    msg('Heron hit! It lands in 16 s, engines burning', EX_RED); AU.play('alarm'); storyLine('Heron: "Two engines on fire. I can get down. Getting up again is your job."');
  },
  landed(s) {
    s.shut = true; EX.phase = 'fix'; EX.waveT = 5; EX.nWave = 1; const e = G.world.extract;
    burst(e.x, e.y, 26, '#ffb060', 220, 0.8, 4); AU.play('crash', 0, e.x, e.y); G.shake = Math.max(G.shake, 12);
    msg('Hold ' + usePrompt() + ' at both engines to patch them', EX_YEL);
    EX.siege = { x: e.x, y: e.y, r: 52, hp: 620 * (G.diffIdx > 1 ? 0.9 : 1), dead: false, flash: 0, hurt(d) { this.hp -= d; this.flash = 0.15; } }; EX.siege.max = EX.siege.hp; MX.siege.push(EX.siege);
  },
  tick(dt, alive) {
    if (EX.phase !== 'fix') return exHold(dt);
    const p = G.player, s = G.shuttle, e = G.world.extract, T = EX.siege, left = EX.patch.filter(f => f.f < 1);
    T.flash = Math.max(0, T.flash - dt); s.hurt = left.length;
    EX.hold = null;
    for (const f of left) {
      if (!alive || p.mech || p.car || p.emp || p.ragT > 0 || p.diveT > 0 || p.jumpT > 0 || d2(p.x, p.y, f.x, f.y) > 36 * 36) continue;
      EX.near = f; if (!keys.KeyE) continue;
      EX.hold = f; const b = f.f; f.f = Math.min(1, f.f + dt / EX_FIX); p.fireT = Math.max(p.fireT, 0.06); // hands full: no shooting
      if ((b * 16 | 0) !== (f.f * 16 | 0)) { AU.play('reloadmid', 0, f.x, f.y); sparkHit(f.x, f.y + (V25.on ? v25Lift(30) : 14 * Math.sign(-f.dy)), rand(-60, 60), rand(-60, 60), 5, 'a'); }
      if (f.f >= 1) { AU.play('sting'); msg(left.length > 1 ? 'Engine patched. One more!' : 'Engines up. Board the ramp!', '#7dff8a'); }
    }
    if (!EX.patch.some(f => f.f < 1)) { s.shut = false; s.hurt = 0; EX.phase = 'go'; T.dead = true; const i = MX.siege.indexOf(T); if (i >= 0) MX.siege.splice(i, 1); storyLine('Heron: "That\'ll hold. Get in, get in!"'); return; }
    if (!alive) return; // nobody chips at it while you are in the pod
    if ((EX.scanT = (EX.scanT || 0) - dt) <= 0) { EX.scanT = 0.5; siegePull(T, 620, 5 + G.diffIdx * 2); }
    if ((EX.waveT -= dt) <= EX_LEAD && !EX.next && EX.nWave < 4) { EX.next = [exDir(e, EX.lastDirs)]; EX.lastDirs = EX.next; EX.tell.push({ a: EX.next[0], t: Math.max(0.1, EX.waveT), pad: e, push: 2 }); }
    if (EX.waveT <= 0 && EX.next) { EX.nWave++; exWave(EX.nWave > 3 ? 3 : 2, EX.next, 0.6); EX.next = null; EX.waveT = 17; }
    if (T.hp <= 0) { // they undo work, never the mission
      T.hp = T.max; const f = EX.patch.slice().sort((a, b) => b.f - a.f)[0];
      if (EX.broke < 2 && f.f > 0.02) { EX.broke++; f.f = Math.max(0, f.f - 0.5); msg('They tore a patch open. Keep them off the hull!', EX_RED); AU.play('alarm'); burst(f.x, f.y, 16, '#ffb060', 180, 0.6, 3); }
    }
  },
  card(card, s, T) {
    if (EX.phase !== 'fix') return '';
    const f = EX.patch.reduce((q, r) => q + r.f, 0), n = EX.patch.filter(q => q.f >= 1).length, h = EX.siege.hp / EX.siege.max;
    return card('y act', 'PATCH THE ENGINES', n + '/2', EX.hold ? 'Keep holding' : 'Hold ' + usePrompt() + ' at a burning engine', f / 2) + card(h < 0.4 ? 'o act' : 'o', 'HERON HULL', Math.ceil(h * 100) + '%', '', h);
  },
  points(w, out) { if (EX.phase === 'fix') for (const f of EX.patch) if (f.f < 1) out.push([f.x, f.y, EX_YEL, 'ENGINE', 2, 'exfix']); },
  interact(w, p) { return EX.phase === 'fix' && EX.patch.some(f => f.f < 1 && d2(p.x, p.y, f.x, f.y) < 36 * 36); }
};
const exBurning = s => EX.patch.length ? EX.patch.filter(f => f.f < 1) : [];

for (const id in EXITS) { const X = EXITS[id]; mxAdd({ id, kind: 'exit', on: w => w.exit === id, gen: X.gen && ((w, level, c) => { if (w.exit === id) X.gen(w, level, c); }), keep: X.keep }); }

/* ---------- drawing, maps, bot: one module that follows EX (an exit may turn into the plain one half way) ---------- */
mxAdd({
  id: 'exits', kind: 'core', start: exStart,
  points(w, out) { const X = EXITS[EX.id]; if (G.phase === 'exfil' && X.points) X.points(w, out); },
  interact(w, p) { const X = EXITS[EX.id]; return G.phase === 'exfil' && !!X.interact && X.interact(w, p); },
  icon(cls, text) { return /FLAK/.test(text) ? 'oaa' : /FIRE MISSION|OUTRUN/.test(text) ? 'hazard' : /ENGINE|HULL|DIG IN|HERON/.test(text) ? 'extract' : null; },
  draw(w, vis) {
    for (const q of w.pads || []) if (q !== w.extract && vis(q.x, q.y, 160)) drawExtractPad(q, false);
    if (EX.id === 'burn' && EX.u && !(EX.warn > 0)) exDrawBurn();
    if (EX.phase === 'fix') exDrawFix();
  },
  air(w, vis) {
    if (EX.id === 'burn' && EX.u && !(EX.warn > 0)) exDrawFlames(w, vis);
    const e = w.extract, d = exDist(G.player, e);
    if (G.phase === 'exfil' && (EX.id === 'waveoff' && EX.phase === 'run' || EX.id === 'burn') && !G.result && d > 200) drawBeam(e.x, e.y, '255,210,90', 0.45);
  },
  marks: exMarks,
  lights(w, L, E) {
    if (EX.id === 'burn' && EX.u && !(EX.warn > 0)) { // the glow of the front on the ground ahead of it
      const e = w.extract, u = EX.u, p = G.player, side = (p.x - e.x) * -u.y + (p.y - e.y) * u.x;
      if (Math.abs(EX.F - exDepth(p.x, p.y)) < 1100) for (let k = -3; k <= 3; k++) { const o = Math.round(side / 210) * 210 + k * 210, x = e.x + u.x * (EX.F - 20) - u.y * o, y = e.y + u.y * (EX.F - 20) + u.x * o; L(x, y, 300, '255,120,40', 0.5 + 0.12 * Math.sin(G.t * 9 + k * 2)); }
    }
    if (EX.phase === 'fix') for (const f of EX.patch) if (f.f < 1) { L(f.x, f.y, 190, '255,140,60', 0.55 + 0.2 * Math.sin(G.t * 17 + f.y)); E(f.x, f.y - f.dy * 0.4 + (V25.on ? v25Lift(47) : 0), 26, '255,150,60', 0.6); }
  },
  mini(w, c, k) { exMap(w, c, 0, 0, k, 1); },
  tactical(w, c, ox, oy, k, label) {
    exMap(w, c, ox, oy, k, 2);
    if (w.exB && w.extract !== w.exB) label('BACKUP PAD', ox + w.exB.x * k, oy + w.exB.y * k - 14, 'rgba(255,210,60,.7)');
    if (EX.id === 'burn' && EX.u) { const e = w.extract; label('FIRE LINE', ox + (e.x + EX.u.x * EX.F) * k, oy + (e.y + EX.u.y * EX.F) * k, '#ff7a4a'); }
  },
  bot: exBot
});
/* maps: the spare pad, wave arrows, burnt ground */
function exMap(w, c, ox, oy, k, big) {
  if (w.exB && w.extract !== w.exB) { c.strokeStyle = 'rgba(255,210,60,.4)'; c.lineWidth = big; c.setLineDash([3, 3]); c.beginPath(); c.arc(ox + w.exB.x * k, oy + w.exB.y * k, 5 * big, 0, TAU); c.stroke(); c.setLineDash([]); }
  if (EX.id === 'burn' && EX.u) {
    const e = w.extract, u = EX.u, far = 6000; c.save(); c.beginPath(); c.rect(ox, oy, w.W * k, w.H * k); c.clip();
    c.translate(ox + e.x * k, oy + e.y * k); c.rotate(Math.atan2(u.y, u.x));
    c.fillStyle = 'rgba(255,70,20,' + (EX.warn > 0 ? 0.12 + 0.1 * Math.sin(G.t * 10) : 0.3) + ')'; c.fillRect(EX.F * k, -far * k, far * k, far * 2 * k);
    c.strokeStyle = 'rgba(255,120,60,.35)'; c.lineWidth = 1; c.beginPath(); for (let i = 1; i < 14; i++) { c.moveTo((EX.F + i * 170) * k, -far * k); c.lineTo((EX.F + i * 170) * k, far * k); } c.stroke();
    c.strokeStyle = '#ff5a2a'; c.lineWidth = 2 * big; c.beginPath(); c.moveTo(EX.F * k, -far * k); c.lineTo(EX.F * k, far * k); c.stroke(); c.restore();
  }
  for (const q of EX.tell) { // where the wave comes in
    const r = 420 * k, x = ox + (q.pad.x + Math.cos(q.a) * 520) * k, y = oy + (q.pad.y + Math.sin(q.a) * 520) * k; if (!q.sent && Math.sin(G.t * 12) < -0.3) continue;
    c.save(); c.translate(x, y); c.rotate(q.a + Math.PI); c.fillStyle = q.push === 3 ? '#ff4a2a' : '#ff9a3a'; c.beginPath(); c.moveTo(Math.max(7, r * 0.5), 0); c.lineTo(-3 * big, -4.5 * big); c.lineTo(-3 * big, 4.5 * big); c.closePath(); c.fill(); c.restore();
  }
}
/* burnt ground: charred behind the line, embers and a hot rim along it (drawn flat, so it lies on the ground in both views) */
function exDrawBurn() {
  const e = G.world.extract, u = EX.u, p = G.player, F = EX.F; if (F - exDepth(G.cam.x, G.cam.y) > 1100) return;
  const side = (G.cam.x - e.x) * -u.y + (G.cam.y - e.y) * u.x, x1 = Math.max(F + 60, exDepth(p.x, p.y) + 1100);
  ctx.save(); ctx.translate(e.x, e.y); ctx.rotate(Math.atan2(u.y, u.x)); ctx.translate(0, side);
  let g = ctx.createLinearGradient(F - 40, 0, F + 260, 0); g.addColorStop(0, 'rgba(12,8,6,0)'); g.addColorStop(0.35, 'rgba(14,9,6,.62)'); g.addColorStop(1, 'rgba(8,6,5,.85)');
  ctx.fillStyle = g; ctx.fillRect(F - 40, -1100, x1 - F + 40, 2200);
  ctx.globalCompositeOperation = 'lighter';
  g = ctx.createLinearGradient(F - 90, 0, F + 210, 0); g.addColorStop(0, 'rgba(255,90,20,0)'); g.addColorStop(0.35, 'rgba(255,110,30,' + (0.3 + 0.06 * Math.sin(G.t * 7)) + ')'); g.addColorStop(1, 'rgba(200,40,10,0)');
  ctx.fillStyle = g; ctx.fillRect(F - 90, -1100, 300, 2200);
  const s0 = Math.floor(side / 46); // embers in the char: fixed in the world, a slow pulse each
  for (let i = -20; i < 20; i++) for (let j = 0; j < 4; j++) {
    const n = (s0 + i) * 7.13 + j * 3.7, a = Math.abs(Math.sin(n * 12.9898) * 43758.5) % 1, b = Math.abs(Math.sin(n * 78.233) * 12543.1) % 1, dx = Math.floor((F + 30) / 180) * 180 + j * 180 + a * 180; if (dx < F + 25) continue;
    const al = clamp(1 - (dx - F) / 760, 0, 1) * (0.35 + 0.25 * Math.sin(G.t * (1 + b) + n)), r = 9 + b * 16; ctx.globalAlpha = al; ctx.drawImage(lightSprite('255,110,40'), dx - r, (s0 + i) * 46 - side + b * 40 - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.restore();
}
/* the front itself: a wall of flame. Every tongue is a loop of its own age, so nothing is stored */
function exDrawFlames(w, vis) {
  const e = w.extract, u = EX.u, F = EX.F; if (Math.abs(F - exDepth(G.cam.x, G.cam.y)) > 1100 || !FX.fireMask) return;
  const side = (G.cam.x - e.x) * -u.y + (G.cam.y - e.y) * u.x, s0 = Math.round(side / 14), op = ctx.globalCompositeOperation, al = ctx.globalAlpha;
  for (let pass = 0; pass < 2; pass++) { // smoky orange bodies, then hot additive cores
    ctx.globalCompositeOperation = pass ? 'lighter' : 'source-over';
    for (let i = -70; i <= 70; i++) {
      const n = s0 + i, h1 = Math.abs(Math.sin(n * 12.9898) * 43758.5) % 1, h2 = Math.abs(Math.sin(n * 78.233) * 12543.1) % 1;
      const o = n * 14 + h1 * 10, dd = F + 10 + h2 * 60 + 9 * Math.sin(G.t * 2.1 + n), x = e.x + u.x * dd - u.y * o, y = e.y + u.y * dd + u.x * o;
      if (x < 0 || y < 0 || x > w.W || y > w.H || !vis(x, y, 120)) continue;
      const tall = 44 + 74 * h2 * h1 + 14 * Math.sin(G.t * 3.3 + n * 1.7), gy = y + (V25.on ? v25Lift(groundZ(x, y)) : 0), k = V25.on ? OUT_HK * 0.75 : 0.7;
      for (let j = 0; j < (pass ? 2 : 3); j++) {
        const f = (G.t * (0.9 + h1 * 0.5) + h2 + j / (pass ? 2 : 3)) % 1, r = (pass ? 11 : 19) * (1.1 - f * 0.85) * (0.7 + h1 * 0.6), rh = r * (1.5 + f * 1.3), lx = Math.sin(G.t * 4 + n + f * 5) * 9 * f;
        ctx.globalAlpha = al * (pass ? 0.38 * (1 - f) : f < 0.12 ? f / 0.12 : Math.min(1, (1 - f) * 1.8));
        ctx.drawImage(fireSprite(pass ? 1 + Math.min(2, (f * 3) | 0) : 2 + Math.min(4, (f * 5) | 0), (n % 3 + 3) % 3), x + lx - r, gy - f * tall * k - rh, r * 2, rh * 2);
      }
    }
  }
  ctx.globalCompositeOperation = op; ctx.globalAlpha = al;
}
/* the two patch spots: a ring on the ground that fills, and the hull bar */
function exDrawFix() {
  const p = G.player;
  for (const f of EX.patch) {
    const y = f.y + (V25.on ? v25Lift(groundZ(f.x, f.y)) : 0), near = d2(p.x, p.y, f.x, f.y) < 36 * 36, done = f.f >= 1, pu = 0.5 + 0.5 * Math.sin(G.t * 5);
    const g = ctx.createRadialGradient(f.x, y, 6, f.x, y, 34); g.addColorStop(0, done ? 'rgba(90,255,150,.04)' : 'rgba(255,210,60,.05)'); g.addColorStop(1, done ? 'rgba(90,255,150,.18)' : 'rgba(255,190,60,' + (0.16 + 0.14 * pu) + ')');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, y, 34, 0, TAU); ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,12,14,.65)'; ctx.beginPath(); ctx.arc(f.x, y, 34, 0, TAU); ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = done ? '#7dff8a' : near ? '#fff0b0' : 'rgba(255,210,60,.55)'; ctx.beginPath(); ctx.arc(f.x, y, 34, 0, TAU); ctx.stroke();
    if (!done && f.f > 0) { ctx.lineWidth = 6; ctx.strokeStyle = '#7dff8a'; ctx.beginPath(); ctx.arc(f.x, y, 34, -Math.PI / 2, -Math.PI / 2 + f.f * TAU); ctx.stroke(); }
  }
}
/* screen space: arrows on the ground where a wave comes in, labels, the edge of the fire */
function exMarks(w) {
  if (G.phase !== 'exfil' || G.result) return;
  const z = SCALE, sx = x => w2sx(x), sy = (x, y) => w2sy(y, groundZ(x, y));
  for (const q of EX.tell) {
    if (!inView(q.pad.x, q.pad.y, 420)) continue;
    const ca = Math.cos(q.a), sa = Math.sin(q.a), heavy = q.push === 3, rgb = heavy ? '255,74,42' : '255,160,60', fade = Math.min(1, q.t / (q.sent ? 1.5 : 0.3));
    for (let i = 0; i < 4; i++) { // chevrons running in toward the pad
      const f = (G.t * 1.1 + i / 4) % 1, r = 250 - f * 105, al = Math.sin(f * Math.PI) * fade, h = heavy ? 34 : 26, d = 20;
      const pt = (rr, o) => { const x = q.pad.x + ca * rr - sa * o, y = q.pad.y + sa * rr + ca * o; return [sx(x), sy(x, y)]; };
      const a = pt(r + d, -h), b = pt(r, 0), c = pt(r + d, h);
      ctx.lineJoin = 'miter'; ctx.lineCap = 'butt'; for (const [col, lw] of [['rgba(12,10,8,' + 0.7 * al + ')', 11], ['rgba(' + rgb + ',' + al + ')', 6]]) { ctx.strokeStyle = col; ctx.lineWidth = lw * Math.max(0.8, z); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
    }
    const lx = q.pad.x + ca * 285, ly = q.pad.y + sa * 285, X = sx(lx), Y = sy(lx, ly);
    if (X > 60 && Y > 90 && X < VW - 60 && Y < VH - 60) { ctx.globalAlpha = fade; deckLabel((heavy ? 'HEAVY PUSH' : 'WAVE') + (q.sent ? ' INCOMING' : ' · ' + Math.max(1, Math.ceil(q.t)) + ' s'), X, Y, 'rgb(' + rgb + ')'); ctx.globalAlpha = 1; }
  }
  if (EX.phase === 'fix') for (const f of EX.patch) {
    if (!inView(f.x, f.y, 60)) continue; const near = d2(G.player.x, G.player.y, f.x, f.y) < 36 * 36, dn = f.dy > 0;
    deckLabel(f.f >= 1 ? 'PATCHED' : near ? (EX.hold === f ? 'PATCHING ' + Math.round(f.f * 100) + '%' : 'HOLD ' + usePrompt()) : f.name + (f.f > 0 ? ' ' + Math.round(f.f * 100) + '%' : ''), sx(f.x), sy(f.x, f.y) + (dn ? 34 * z + 18 : -34 * z * V25.KY - 10), f.f >= 1 ? '#7dff8a' : EX_YEL);
  }
  if (EX.id === 'burn' && EX.u && !(EX.warn > 0) && !G.player.dead) { const gap = EX.F - exDepth(G.player.x, G.player.y); if (gap < 170 && !EX.halted || gap < 0) { const p = G.player; if (Math.sin(G.t * 14) > -0.4) deckLabel(gap < 0 ? 'YOU ARE IN THE FIRE · RUN' : 'FIRE ' + Math.round(gap / 10) + ' m BEHIND YOU', sx(p.x), sy(p.x, p.y) - 58 * z, '#ff7a4a'); } }
}

/* ---------- tests/playtest.mjs ---------- */
function exBot(w, p) {
  if (G.phase !== 'exfil') return null;
  const e = w.extract, s = G.shuttle;
  if (EX.phase === 'fix') { const f = EX.patch.find(q => q.f < 1); if (f) { const close = G.aliens.some(a => a.hp > 0 && a.aggro && d2(a.x, a.y, p.x, p.y) < 130 * 130); return { x: f.x, y: f.y, why: 'patch', tight: true, hold: !close || p.hp > 60 }; } }
  if (EX.id === 'flak' && exFlak().length) {
    const q = exFlak().sort((a, b) => exDist(a, p) - exDist(b, p))[0], a = Math.atan2(p.y - q.y, p.x - q.x);
    if (q.charge) return { x: q.x + Math.cos(a) * 230, y: q.y + Math.sin(a) * 230, why: 'clear', run: true };
    return { x: q.x + Math.cos(a) * 62, y: q.y + Math.sin(a) * 62, why: 'flak', use: true, tight: true };
  }
  if ((EX.id === 'burn') && !(s && s.state === 'wait')) return { x: e.x - 79, y: e.y, why: 'run', run: exDist(p, e) > 300 };
  if (EX.phase === 'run' && EX.id === 'waveoff' && !(s && s.state === 'wait')) return { x: e.x - 60, y: e.y, why: 'run', run: exDist(p, e) > 300 };
  if (EX.id === 'laststand' && G.extractT >= 0 && !p.emp && p.hp > 50) return null;
  return null;
}
