/* ===================== side objectives (mission modules of kind 'opt', 06f) =====================
   One per mission, picked by CAMP_PLAN[n].opt. State lives in w.<id>; every one ends in st 'won' or 'lost' and losing never fails the
   mission. A win pays samples, sets G.optDone and changes the rest of the mission:
   depot     Fuel depot        both    carry a leaking drum to the tanks (it draws a line of fuel), walk back, light the line. The enemy
                                       runs to save the fuel and goes up with it. After it: smaller waves for the rest of the mission.
   hoard     Sinkhole hoard    Swarm   loot on a crust that breaks under your weight. Out in time and the hole takes the nearest nest along.
   bounty    The bounty        both    a named killer hunts YOU, breaks off when hurt and comes back twice. Dead: nobody calls for help any more.
   triangle  Lightning masts   both    tune masts 1, 2, 3 in order before the current dies. After it: a killing field, faster call-ins.
   captives  The chain gang    Tithe   prisoners on their way to a ship: kill the guards on the road. Each one is a reinforcement, and they
                                       leave guns at the pad.
   choir     The singer        Swarm   record a song from close by without being seen by a singer that keeps turning its head. Played at the
                                       pad it stops everything three times.
   Drawing: 06h-sides-art.js. Test: tests/sides.mjs. */
const SD = {
  DEPOT_R: 330, HEAT: 4.5, FIRE: 170, HOARD_R: 118, TRI_R: 285, TRI_T: 42, TUNE: 2, MARCH: 27, RUSH: 46, LOAD: 5, HEAR: 235, GAZE: 350, HALF: 0.4, SONG: 20,
  col: { depot: '#ff9a4a', hoard: '#ffd76a', bounty: '#ff5a48', triangle: '#8fdcff', captives: '#ffc27a', choir: '#c890ff' },
  name: { depot: 'FUEL DEPOT', hoard: 'SINKHOLE HOARD', bounty: 'THE BOUNTY', triangle: 'LIGHTNING MASTS', captives: 'CHAIN GANG', choir: 'THE SINGER' }
};
const sdNear = (o, r) => { const p = G.player; return !p.dead && p.dropT <= 0 && d2(p.x, p.y, o.x, o.y) < r * r; };
const sdLive = q => q.st !== 'won' && q.st !== 'lost';
function sdWin(w, id, c, r, text, line) {
  w[id].st = 'won'; G.optDone = true; if (c || r) evtPay(c, r); msg(text, '#7dff8a'); AU.play('sting'); storyLine(line);
}
function sdLose(w, id, text) { w[id].st = 'lost'; msg(text, '#ffb27a'); AU.play('done'); }
function sdGuards(list, x, y, r) { // units that stand there from the start of the mission, unaware
  const out = [];
  list.forEach((t, i) => { const an = i / list.length * TAU + 0.7, q = missionSpot(G.world, x + Math.cos(an) * r, y + Math.sin(an) * r, 18), a = spawnAlien(t, q.x, q.y, false, true); if (a) { a.emerge = 0; a.ang = an; a.stalk = false; out.push(a); } });
  return out;
}
const sdMany = n => Math.max(2, Math.round((n + lvlScale(G.level) * 0.35) * G.diff.group));
function sdDirt(x, y, n, R) { // earth thrown up
  const c = G.world.pal.pebble; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = part(x + Math.cos(a) * R * Math.random(), y + Math.sin(a) * R * Math.random(), Math.cos(a) * rand(20, 120), Math.sin(a) * rand(20, 120), rand(0.8, 1.5), rand(2, 4.5), c, 0.96); q.kind = 1; q.h = 2; q.vh = rand(120, 330); }
  for (let i = 0; i < n / 5; i++) { const q = part(x + rand(-R, R), y + rand(-R, R), rand(-30, 30), rand(-30, 10), rand(1.4, 2.6), rand(12, 20), 'rgba(120,96,70,.4)', 0.96, 18); q.kind = 3; }
}

const sdOff = (w, x, y, pad) => mxKeep(w).every(q => d2(x, y, q[0], q[1]) > (q[2] + pad) ** 2); // clear of the main objective's ground

/* ---------- fuel depot ---------- */
const DEPOT_TANKS = [[-60, -30], [2, -38], [62, -24], [-30, 28], [34, 34]];
function depotGen(w, level, c) {
  const q = c.spot(900, 130), a = c.rnd() * TAU; let o = null; for (let k = 0; k < 8 && !(o && sdOff(w, o.x, o.y, 60)); k++) o = c.around(q.x, q.y, 340, 430, 40);
  w.depot = { x: q.x, y: q.y, ang: a, tanks: DEPOT_TANKS.map(t => ({ x: q.x + t[0], y: q.y + t[1], r: 25 })), drum0: { x: o.x, y: o.y } };
}
function depotStart(w) {
  const D = w.depot; Object.assign(D, { st: 'idle', trail: [], lit: false, lo: 0, hi: 0, heat: -1, boomT: 0, blown: 0, got: 0, fire: 0, seen: false });
  D.drum = { x: D.drum0.x, y: D.drum0.y, carried: false, set: false, cool: 0, dropped: false, mxName: 'Leaking drum' };
  for (const t of D.tanks) t.gone = false;
  D.crew = sdGuards(isMach() ? ['bailiff', 'bailiff', 'shear', 'bailiff', 'shear'] : ['skitter', 'spitter', 'skitter', 'hunter', 'skitter'], D.x, D.y, 135);
}
function depotLight(D, x, y) { // light the line at the point nearest to x, y
  if (D.lit || D.heat >= 0 || !D.drum.set) return; let k = 0, bd = 1e12; D.trail.forEach((q, i) => { const d = d2(q.x, q.y, x, y); if (d < bd) { bd = d; k = i; } });
  D.lit = true; D.lo = D.hi = k; D.fire = 0; AU.play('flameon', 0, x, y); msg('The line is burning. Get away from the tanks!', '#ff9a4a'); depotAlarm(D);
}
function depotAlarm(D) { // they run to save the fuel
  let n = 0; for (const a of G.aliens) if (a.hp > 0 && !a.aggro && !a.asleep && !a.d.fly && !a.under && !a.alpha && !a.colo && !a.siege && n < 18 && d2(a.x, a.y, D.x, D.y) < 1100 * 1100) { const an = Math.random() * TAU; a.rally = { x: D.x + Math.cos(an) * 105, y: D.y + Math.sin(an) * 105 }; n++; }
  if (n > 2) msg(n + ' of them run to save the fuel', '#ffd23c'); AU.play('alarm', 0, D.x, D.y);
}
function depotUpdate(w, dt, alive) {
  const D = w.depot, o = D.drum, p = G.player; if (G.tut) return;
  if (!sdLive(D)) return;
  if (!D.seen && alive && sdNear(D, 620)) { D.seen = true; msg('Their fuel. A drum is leaking nearby: draw a line with it', SD.col.depot); }
  if (o.carried) {
    o.x = p.x; o.y = p.y; const l = D.trail[D.trail.length - 1];
    if ((!l || d2(l.x, l.y, p.x, p.y) > 20 * 20) && D.trail.length < 320) D.trail.push({ x: p.x, y: p.y, s: Math.random() });
    if (sdNear(D, 128)) {
      o.carried = false; o.set = true; o.cool = 1; let t = D.tanks[0]; for (const q of D.tanks) if (d2(q.x, q.y, p.x, p.y) < d2(t.x, t.y, p.x, p.y)) t = q;
      D.trail.push({ x: (p.x + t.x) / 2, y: (p.y + t.y) / 2, s: 0.5 }, { x: t.x, y: t.y, s: 0.5 }); D.st = 'set'; AU.play('empmount', 0, o.x, o.y); msg('Drum in place. Follow the line back, then shoot it', SD.col.depot);
    }
  }
  if (D.lit && D.heat < 0 && !D.blown) {
    D.fire += dt * SD.FIRE / 20;
    while (D.fire >= 1) { D.fire--; for (const i of [--D.lo, ++D.hi]) if (D.trail[i] && i % 2 === 0) G.fires.push({ src: 'burning fuel', x: D.trail[i].x, y: D.trail[i].y, r: 24, life: 5, max: 5 }); }
    if (D.hi >= D.trail.length - 1) { D.heat = SD.HEAT; AU.play('alarm', 0, D.x, D.y); }
  }
  if (D.heat >= 0 && !D.blown) { D.heat -= dt; if (Math.random() < dt * 14) { const t = D.tanks[(Math.random() * 5) | 0]; const q = part(t.x + rand(-14, 14), t.y + v25Lift(groundZ(t.x, t.y) + 60), rand(-12, 12), -rand(40, 90), rand(0.6, 1.2), rand(5, 9), 'rgba(40,34,30,.6)', 0.97, 14); q.kind = 3; } if (D.heat <= 0) { D.blown = 1; D.boomT = 0; } }
  if (D.blown) {
    D.boomT -= dt; if (D.boomT > 0) return;
    if (D.blown <= 5) { const t = D.tanks[D.blown - 1]; t.gone = true; D.blown++; D.boomT = 0.26; depotBoom(t.x, t.y, 150, 700); return; }
    depotBoom(D.x, D.y, SD.DEPOT_R, 1300); G.shake = Math.max(G.shake, 14);
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU, r = 60 + Math.random() * 130; G.fires.push({ src: 'burning fuel', x: D.x + Math.cos(a) * r, y: D.y + Math.sin(a) * r, r: 62, life: 14, max: 14 }); }
    G.diff.extractWave *= 0.6; G.diff.group *= 0.8;
    sdWin(w, 'depot', 3, 0, 'Depot gone' + (D.got ? ', ' + D.got + ' of them with it' : '') + ' (+3 samples). Their waves will be smaller', 'Varga: "I saw that from orbit. They will be running on fumes from here on."');
  }
}
function depotBoom(x, y, r, dmg) { const pr = G.blastSrc; G.blastSrc = 'your fuel depot'; fx2Kind(r > 200 ? 'c' : 'a'); explode(x, y, r, dmg, true, false, 0.7); G.blastSrc = pr; }
function depotBullet(w, b) {
  const D = w.depot; if (!sdLive(D) || D.blown) return false;
  if (D.drum.set && !D.lit && D.heat < 0 && d2(b.x, b.y, D.x, D.y) < 900 * 900) for (const q of D.trail) if (d2(b.x, b.y, q.x, q.y) < 17 * 17) { depotLight(D, q.x, q.y); return true; }
  for (const t of D.tanks) if (d2(b.x, b.y, t.x, t.y) < t.r * t.r) { if (!b.blast && !b.flame) sparkHit(b.x, b.y, b.vx, b.vy, 3, 'a'); if (D.drum.set) depotLight(D, t.x, t.y); return true; }
  return false;
}
function depotBlast(w, x, y, r, dmg) {
  const D = w.depot; if (!sdLive(D) || D.blown || D.heat >= 0) return;
  if (r >= 95 && dmg >= 250 && d2(x, y, D.x, D.y) < (r + 70) ** 2) { D.heat = 2.4; msg('The tanks are on fire. Run!', '#ff6a4a'); AU.play('alarm', 0, D.x, D.y); depotAlarm(D); return; } // a heavy strike does it too
  if (D.drum.set && !D.lit) for (const q of D.trail) if (d2(x, y, q.x, q.y) < r * r) { depotLight(D, x, y); return; }
}
function depotUse(w, p) {
  const D = w.depot, o = D.drum; if (!sdLive(D) || o.set || o.carried || carrying() || p.mech || p.car || !sdNear(o, 46)) return false;
  o.carried = true; if (D.st === 'idle') D.st = 'carry'; AU.play('pickup'); msg('It leaks. Carry it to the tanks', SD.col.depot); return true;
}
mxAdd({
  id: 'depot', kind: 'opt', room: () => 5, gen: depotGen, start: depotStart, update: depotUpdate, interact: depotUse, bullet: depotBullet, blast: depotBlast,
  foeBullet: (w, b) => w.depot.tanks.some(t => !t.gone && d2(b.x, b.y, t.x, t.y) < t.r * t.r),
  keep: w => [[w.depot.x, w.depot.y, 165], [w.depot.drum0.x, w.depot.drum0.y, 45]], solid: w => w.depot.tanks.filter(t => !t.gone).map(t => [t.x, t.y, t.r]),
  carried: w => (w.depot.drum && w.depot.drum.carried ? w.depot.drum : null), busy: w => w.depot.lit && sdLive(w.depot), kill(w, a) { const D = w.depot; if (D.blown && D.st !== 'won' && d2(a.x, a.y, D.x, D.y) < 420 * 420) D.got++; },
  cards(w, card) { const D = w.depot, o = D.drum; return sdCard(card, w, 'depot', D.heat >= 0 ? 'RUN · ' + Math.ceil(D.heat) : '', D.heat >= 0 ? 'It is about to blow' : D.lit ? 'Get clear of the tanks' : o.set ? 'Shoot the fuel line from far away' : o.carried ? 'Carry the drum to the tanks' : D.trail.length ? 'Pick the drum up again' : 'Find the leaking drum', D.lit); },
  points(w, out) { const D = w.depot, o = D.drum; if (!sdLive(D)) return; if (o.carried || o.set) out.push([D.x, D.y, SD.col.depot, 'DEPOT', 2, 'opt']); else out.push([o.x, o.y, SD.col.depot, 'DRUM', 2, 'opt']); },
  ...sdUi('depot', 'Fuel depot', 'Draw a line of fuel to the tanks and light it. Fewer enemies afterwards'), draw: (w, vis) => depotDraw(w, vis), air: (w, vis) => depotAir(w, vis), marks: w => depotMarks(w), lights: (w, L, E) => depotLights(w, L, E), sheets: (w, L) => L.push('prop-barrels', 'prop-bags', 'camp-crate')
});

/* ---------- sinkhole hoard ---------- */
const HOARD_LOOT = ['c', 'kit', 'c', 'nap', 'c', 'r'];
function hoardGen(w, level, c) {
  const q = c.spot(800, 150), a0 = c.rnd() * TAU; w.hoard = { x: q.x, y: q.y, ph: a0, loot: HOARD_LOOT.map((k, i) => { const a = a0 + i * 2.51, r = k === 'r' ? 0 : 56 + c.rnd() * 26; return { k, x: q.x + Math.cos(a) * r, y: q.y + Math.sin(a) * r }; }) };
}
function hoardStart(w) { const H = w.hoard; Object.assign(H, { st: 'idle', s: 100, took: 0, bag: [], out: 0, seen: false, t: 0, fall: 0, nest: null, nestT: 0, warn: 0 }); for (const q of H.loot) q.taken = false; }
function hoardUpdate(w, dt, alive) {
  const H = w.hoard, p = G.player; if (G.tut) return; H.t += dt;
  if (!sdLive(H)) { H.fall = Math.min(1, H.fall + dt * 1.6); hoardNest(w, H, dt); return; }
  if (!H.seen && alive && sdNear(H, 480)) { H.seen = true; msg('A hoard, on ground that will not hold long', SD.col.hoard); }
  const R = SD.HOARD_R, inside = alive && !p.jumpT && !p.mech && !p.car && sdNear(H, R);
  if (alive && (p.mech || p.car) && sdNear(H, R)) H.s -= dt * 60; // far too heavy
  if (inside) for (const q of H.loot) if (!q.taken && d2(q.x, q.y, p.x, p.y) < 21 * 21) {
    if (!H.took) { msg('The ground is giving way. Take what you dare!', '#ff9a3a'); spawnGroup(H.x, H.y, 3 + lvlScale(G.level) * 0.4, 12); }
    q.taken = true; H.took++; H.s -= 9; H.warn = 0.4; AU.play('pickup'); G.shake = Math.max(G.shake, 3); AU.play('rumble', 0, H.x, H.y); sdDirt(q.x, q.y, 6, 12);
    if (q.k === 'kit') { p.stims = maxStims(); p.nades = maxNades(); msg('Stims and grenades filled', '#9dff9a'); }
    else if (q.k === 'nap') grantBonus('napalm2', 1); else { G.carried[q.k]++; H.bag.push(q.k); }
  }
  if (H.took) {
    let n = 0; queryAliens(H.x, H.y, R); for (let i = 0; i < nearN; i++) { const a = G.aliens[NEAR[i]]; if (a.hp > 0 && !a.d.fly && !a.under && d2(a.x, a.y, H.x, H.y) < R * R) n++; }
    H.s -= dt * ((inside ? 9 + H.took * 1.4 : 0) + Math.min(6, n) * 1.6);
    const cr = Math.floor(H.s / 14); if (cr !== H.cr) { H.cr = cr; H.warn = 0.4; AU.play('fracture', 0, H.x, H.y); G.shake = Math.max(G.shake, inside ? 4 : 1); }
    if (inside || sdNear(H, R + 26)) H.out = 0; else if (H.took >= 3) H.out += dt;
  }
  H.warn = Math.max(0, H.warn - dt);
  if (H.s <= 0 || H.out > 0.9) hoardFall(w, H, inside);
}
function hoardFall(w, H, inside) {
  const p = G.player, R = SD.HOARD_R; H.s = 0; G.shake = Math.max(G.shake, 12); AU.play('bigboom', 0, H.x, H.y); AU.play('rumble', 0, H.x, H.y); sdDirt(H.x, H.y, 60, R); let got = 0;
  for (const a of G.aliens) if (a.hp > 0 && !a.d.fly && !a.colo && !a.big && a.type !== 'titan' && !a.alpha && a !== (w.bounty && w.bounty.a) && d2(a.x, a.y, H.x, H.y) < R * R) { damageAlien(a, a.hp + 1, 0, 0, true); got++; }
  for (const q of w.samples) if (!q.taken && d2(q.x, q.y, H.x, H.y) < R * R) q.taken = true;
  let lost = 0;
  if (inside) { // he goes down with it and climbs out poorer
    for (; lost < 2 && H.bag.length > 1; lost++) { const k = H.bag.pop(); G.carried[k] = Math.max(0, G.carried[k] - 1); }
    const a = Math.atan2(p.y - H.y, p.x - H.x), q = missionSpot(w, H.x + Math.cos(a) * (R + 34), H.y + Math.sin(a) * (R + 34), 16), dm = Math.min(38, p.hp - 8);
    p.x = q.x; p.y = q.y; p.h25x = null; if (dm > 0) hurtPlayer(dm, true, H.x, H.y, 'the sinkhole'); if (!p.dead) { p.ragT = 0.5; p.diveT = p.proneT = 0; p.ragAng = p.ang; p.rvx = Math.cos(a) * 160; p.rvy = Math.sin(a) * 160; p.spin = 9; }
  }
  if (H.took < 3) return sdLose(w, 'hoard', 'The hoard went down the hole');
  H.nest = w.nests.filter(n => !n.dead).sort((a, b) => d2(a.x, a.y, H.x, H.y) - d2(b.x, b.y, H.x, H.y))[0] || null; H.nestT = 2.2;
  sdWin(w, 'hoard', 0, 0, lost ? 'You fell in: ' + lost + ' samples gone, the rest is yours' : 'Out in time with ' + H.took + ' of ' + H.loot.length + (got ? '. ' + got + ' of them fell in' : ''), H.nest ? 'Varga: "It is not stopping. The tunnel is caving in all the way to the nearest nest."' : 'Varga: "I felt that in my chair."');
}
function hoardNest(w, H, dt) { // the collapse runs down the tunnel and closes the nearest nest, hole by hole
  if (!H.nest) return; H.nestT -= dt; if (H.nestT > 0) return; const h = H.nest.holes.find(q => !q.dead);
  if (!h || G.result != null) { H.nest = null; return; } H.nestT = 0.55; sdDirt(h.x, h.y, 14, 20); killHole(H.nest, h);
}
mxAdd({
  id: 'hoard', kind: 'opt', fac: ['bugs'], gen: hoardGen, start: hoardStart, update: hoardUpdate,
  keep: w => [[w.hoard.x, w.hoard.y, 160]], solid: w => (w.hoard.st === 'won' || w.hoard.st === 'lost' ? [[w.hoard.x, w.hoard.y, SD.HOARD_R - 12]] : []),
  busy: w => w.hoard.took > 0 && sdLive(w.hoard),
  cards(w, card) { const H = w.hoard; return sdCard(card, w, 'hoard', H.took ? H.took + '/' + H.loot.length : '', H.took ? (H.took < 3 ? 'Take at least 3' : H.s < 35 ? 'Get out now' : 'Leave whenever you like') : 'Walk in and take what you dare', H.took && H.s < 35, H.took ? Math.max(0, H.s) / 100 : null); },
  points(w, out) { const H = w.hoard; if (sdLive(H)) out.push([H.x, H.y, SD.col.hoard, 'HOARD', 2, 'opt']); else if (H.nest) out.push([H.nest.x, H.nest.y, SD.col.hoard, 'CAVING IN', 2, 'opt']); },
  ...sdUi('hoard', 'Sinkhole hoard', 'Loot on breaking ground: stay as long as you dare. The collapse takes a nest with it'), draw: (w, vis) => hoardDraw(w, vis), marks: w => hoardMarks(w), lights: (w, L, E) => hoardLights(w, L, E)
});

/* ---------- the bounty ---------- */
const BOUNTY_WHO = { bugs: ['Old Needle', 'The Widowmaker', 'Mother of Knives'], tithe: ['Number Nine', 'The Undertaker', 'Final Notice'], coda: ['The Soloist', 'Last Verse', 'Glass Saint'] };
function bountyGen(w, level, c) { const L = BOUNTY_WHO[w.faction] || BOUNTY_WHO.bugs; w.bounty = { who: L[(c.rnd() * L.length) | 0], heavy: level > 6 && c.rnd() < 0.6 }; }
function bountyStart(w) { Object.assign(w.bounty, { st: 'wait', t: 75, a: null, round: 0, hp: 1, x: 0, y: 0, warned: false, dead: false, ph: 0 }); }
function bountyArrive(w, B) {
  const p = G.player, m = isMach(), type = m ? (B.heavy ? 'assessor' : 'shear') : B.heavy ? 'charger' : 'hunter';
  const got = evtWave(p.x, p.y, 1 + (B.round ? B.round + (G.diffIdx > 1 ? 1 : 0) : 0), { types: [type, 'skitter', 'hunter'], aggro: true, far: 540 }), a = got[0]; if (!a) { B.t = 1.5; return; }
  const k = a.r * (B.heavy ? 1.2 : 1.8) / a.r; a.shield = a.stalk = false; a.front = undefined; a.r *= k; a.max = (B.heavy ? 1900 : 850) * (1 + lvlScale(G.level) * 0.07) * G.diff.hp; a.hp = a.max * B.hp; a.bounty = true;
  a.d = Object.assign({}, a.d, { name: B.who, r: a.r, dmg: a.d.dmg * 1.25, speed: a.d.speed * (B.heavy ? 1.15 : 1.08) }); B.a = a; B.st = 'here'; B.x = a.x; B.y = a.y; B.warned = false;
  msg(B.round ? B.who + ' is back' + (got.length > 1 ? ', and not alone' : '') : B.who + ' has found you', SD.col.bounty); AU.play(m ? 'lockon' : 'roar', 0, p.x + (a.x - p.x) * 0.4, p.y + (a.y - p.y) * 0.4);
}
function bountySlip(B, t, text) { // gone in a cloud of smoke
  const a = B.a; for (let i = 0; i < 3; i++) G.smokes.push({ x: a.x + rand(-34, 34), y: a.y + rand(-34, 34), r: 0, R: 90, life: 5, max: 5 });
  AU.play('gust', 0, a.x, a.y); B.hp = a.hp / a.max; a.hp = 0; B.a = null; B.st = 'wait'; B.t = t; B.round++; msg(text, '#ffd23c');
}
function bountyUpdate(w, dt, alive) {
  const B = w.bounty, p = G.player; if (G.tut || !sdLive(B)) return; B.ph += dt;
  if (B.st === 'wait') {
    if (!alive || G.shuttle || G.departed) return;
    if (G.extractT >= 0) B.t = Math.min(B.t, 9); // it does not let you leave
    else if (evtDefence(w) || carrying() || G.phase !== 'obj' && B.round === 0 && B.t > 12) return;
    B.t -= dt; if (!B.warned && B.t < 9) { B.warned = true; msg(B.round ? 'Something is coming back for you' : 'Somebody is following your trail', SD.col.bounty); AU.play('pingmark'); if (!B.round) storyLine('Varga: "That one has a file of its own: ' + B.who + '. There is a bounty on it. It thinks there is one on you."'); }
    if (B.t <= 0) bountyArrive(w, B); return;
  }
  const a = B.a; if (!a || a.hp <= 0 && !B.dead) { if (!B.dead) { B.st = 'wait'; B.t = 15; B.a = null; } return; }
  B.x = a.x; B.y = a.y; a.siege = a.prey = a.lure = a.rally = null; a.aggro = a.spotted = true; a.unseen = 0;
  if (alive) { a.lastX = p.x; a.lastY = p.y; }
  if (!alive) { if (p.dead && !B.fed) { B.fed = true; a.hp = Math.min(a.max, a.hp + a.max * 0.15); bountySlip(B, 24, B.who + ' takes your tags and slips away'); } return; } B.fed = false;
  if (B.round < 2 && a.hp < a.max * (B.round ? 0.3 : 0.64) && !a.stun) bountySlip(B, B.round ? 17 : 20, B.who + ' breaks off. It will be back');
}
function bountyKill(w, a) {
  const B = w.bounty; if (a !== B.a || !sdLive(B)) return; B.dead = true; evtSpill(a.x, a.y, 2, 1); G.calls.ready = Infinity; if (G.calls.caller) { G.calls.caller.calling = 0; G.calls.caller = null; }
  for (const q of G.aliens) if (q.hp > 0 && q !== a && !q.colo && !q.alpha && !q.big && d2(q.x, q.y, a.x, a.y) < 900 * 900) q.stun = Math.max(q.stun || 0, 3);
  feelSlow(0.5, 0.4); sdWin(w, 'bounty', 0, 0, B.who + ' is dead: take its tags. Nobody will call for help again', 'Varga: "They all heard that one go quiet. I do not think anybody down there wants to be next."');
}
mxAdd({
  id: 'bounty', kind: 'opt', gen: bountyGen, start: bountyStart, update: bountyUpdate, kill: bountyKill, busy: w => w.bounty.st === 'here',
  cards(w, card) { const B = w.bounty, f = B.st === 'here' && B.a ? B.a.hp / B.a.max : B.hp; return sdCard(card, w, 'bounty', B.st === 'here' ? Math.ceil(f * 100) + '%' : '', B.st === 'here' ? B.who + ' is on you' : B.round ? 'Wounded. It will come back' : B.warned ? 'Something follows you' : B.who + ' is hunting you', B.st === 'here' || B.warned, B.round || B.st === 'here' ? f : null); },
  points(w, out) { const B = w.bounty; if (B.st === 'here') out.push([B.x, B.y, SD.col.bounty, B.who.toUpperCase(), 3, 'opt']); },
  ...sdUi('bounty', 'The bounty', 'A named killer hunts you. Kill it and nobody calls for help any more'), draw: (w, vis) => bountyDraw(w, vis), marks: w => bountyMarks(w), lights: (w, L, E) => { const B = w.bounty; if (B.st === 'here') { L(B.x, B.y, 150, '255,80,60', 0.4); } },
  sheets: () => {}
});

/* ---------- lightning masts ---------- */
function triGen(w, level, c) {
  let q = null, m = null;
  for (let k = 0; k < 14 && !m; k++) { q = c.spot(850, 60); const a0 = c.rnd() * TAU, R = SD.TRI_R - Math.min(70, k * 8);
    for (let i = 0; i < 40 && !m; i++) { const a = a0 + i * 0.16, P = [0, 1, 2].map(j => ({ x: q.x + Math.cos(a + j * TAU / 3) * R, y: q.y + Math.sin(a + j * TAU / 3) * R })); if (P.every(o => c.clear(o.x, o.y, k < 9 ? 44 : 26) && sdOff(w, o.x, o.y, 50) && !w.nests.some(n => d2(n.x, n.y, o.x, o.y) < 330 * 330) && d2(w.extract.x, w.extract.y, o.x, o.y) > 340 * 340)) m = P; } }
  if (!m) m = [0, 1, 2].map(() => c.around(q.x, q.y, 170, 300, 30));
  const f = c.rnd() < 0.5 ? 1 : -1, s = (c.rnd() * 3) | 0; m.forEach((o, i) => { o.n = ((s + f * i + 3) % 3) + 1; }); w.triangle = { x: q.x, y: q.y, m };
}
function triStart(w) { const T = w.triangle; Object.assign(T, { st: 'idle', k: 0, t: 0, cur: null, zapT: 0, seen: false, beam: 0, bad: 0, tries: 0 }); for (const o of T.m) { o.on = false; o.prog = 0; o.flash = 0; } }
function triReset(T, text) { for (const o of T.m) { o.on = false; o.prog = 0; o.flash = 0.5; } T.k = 0; T.cur = null; T.st = 'idle'; T.tries++; msg(text, '#ff9a3a'); AU.play('overheat'); }
function triIn(T, x, y) { const s = (a, b) => (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x), [a, b, c] = T.m, p = s(a, b), q = s(b, c), r = s(c, a); return (p >= 0 && q >= 0 && r >= 0) || (p <= 0 && q <= 0 && r <= 0); }
function triUpdate(w, dt, alive) {
  const T = w.triangle; if (G.tut) return; T.bad = Math.max(0, T.bad - dt); for (const o of T.m) o.flash = Math.max(0, o.flash - dt);
  if (T.st === 'won') return triWork(w, T, dt);
  if (!T.seen && alive && T.m.some(o => sdNear(o, 420))) { T.seen = true; msg('Three masts. Count the lamps and tune them 1, 2, 3', SD.col.triangle); }
  const o = T.cur;
  if (o) { if (alive && sdNear(o, 95)) { o.prog += dt / SD.TUNE; if (o.prog >= 1) triOn(w, T, o); } else { T.cur = null; } }
  if (T.st === 'run') { T.t -= dt; if (T.t <= 0) triReset(T, 'The current died. Start again at mast 1'); }
}
function triOn(w, T, o) {
  o.on = true; o.prog = 1; T.cur = null; T.k++; AU.play('upload'); AU.play('zap', 0, o.x, o.y); addLight(o.x, o.y, 260, '150,220,255', 0.4, 1);
  if (T.k === 1) { T.st = 'run'; T.t = G.diffIdx > 1 ? SD.TRI_T - 8 : SD.TRI_T; msg('The line is live for ' + Math.round(T.t) + ' s. On to mast 2!', SD.col.triangle); }
  else if (T.k === 2) msg('Last one: mast 3', SD.col.triangle);
  const nx = T.m.find(q => q.n === T.k + 1);
  if (nx) { const n = sdMany(1.6 + T.k); if (T.tries < 3) { const p = G.player; for (const a of evtWave(nx.x, nx.y, n, { far: 420 })) a.rally = { x: nx.x + rand(-40, 40), y: nx.y + rand(-40, 40) }; } return; }
  T.zapT = 0.4; T.beam = 1; G.shake = Math.max(G.shake, 5); AU.play('arczap', 0, T.x, T.y);
  sdWin(w, 'triangle', 2, 1, 'Masts linked (+2 samples, +1 rare). Call-ins now recharge twice as fast', 'Varga: "I have a clean line to you. Lure them between those masts, I want to see what happens."');
}
function triWork(w, T, dt) {
  for (const id in G.cd) if (id !== 'extract' && G.cd[id] > 0.05) G.cd[id] = Math.max(0.01, G.cd[id] - dt);
  T.beam = Math.max(0.35, T.beam - dt * 0.5); T.zapT -= dt; if (T.zapT > 0 || G.result != null) return; T.zapT = 1.1; const hit = [];
  for (const a of G.aliens) if (hit.length < 4 && a.hp > 0 && !a.under && !a.asleep && !(a.emerge > 0) && d2(a.x, a.y, T.x, T.y) < 330 * 330 && triIn(T, a.x, a.y)) hit.push(a);
  if (!hit.length) return; T.beam = 1; G.ally = true;
  for (const a of hit) { const o = T.m.reduce((q, m) => (d2(m.x, m.y, a.x, a.y) < d2(q.x, q.y, a.x, a.y) ? m : q)); G.arcs.push({ pts: [o.x, V25.on ? siteUp(o.x, o.y, 105) : o.y - 6, a.x, V25.on ? siteUp(a.x, a.y, 14) : a.y], t: 0.16 }); addLight(a.x, a.y, 120, '150,220,255', 0.14, 0.8); damageAlien(a, a.colo || a.big || a.alpha ? 60 : 110, 0, 0, false); if (a.hp > 0 && !tdHeavy(a)) a.stun = Math.max(a.stun || 0, 0.7); }
  G.ally = false; AU.play('arczap', 0, T.x, T.y);
}
function triUse(w, p) {
  const T = w.triangle; if (T.st === 'won' || p.mech || p.car) return false; const o = T.m.find(q => !q.on && sdNear(q, 58)); if (!o) return false; if (T.cur === o) return true;
  if (o.n === T.k + 1) { T.cur = o; AU.play('beep', 0); return true; }
  triReset(T, 'Wrong mast! They heard that'); T.bad = 1; AU.play('alarm', 0, o.x, o.y); G.arcs.push({ pts: [o.x, V25.on ? siteUp(o.x, o.y, 105) : o.y, p.x, V25.on ? siteUp(p.x, p.y, 25) : p.y], t: 0.2 }); if (p.hp > 24) hurtPlayer(12, false, o.x, o.y, 'a lightning mast'); spawnGroup(o.x, o.y, 3 + lvlScale(G.level) * 0.4, 12); return true;
}
mxAdd({
  id: 'triangle', kind: 'opt', gen: triGen, start: triStart, update: triUpdate, interact: triUse, busy: w => w.triangle.st === 'run',
  keep: w => w.triangle.m.map(o => [o.x, o.y, 55]), solid: w => w.triangle.m.map(o => [o.x, o.y, 17]),
  cards(w, card) { const T = w.triangle, on = T.st === 'run'; return sdCard(card, w, 'triangle', on ? fmtTime(Math.max(0, T.t) + 0.99) : '', T.cur ? 'Tuning, stay close' : on ? 'Now mast ' + (T.k + 1) : 'Tune mast 1, then 2, then 3', on && T.t < 12, T.cur ? T.cur.prog : on ? T.k / 3 : null); },
  points(w, out) { const T = w.triangle; if (T.st === 'won') return; if (!T.seen) out.push([T.x, T.y, SD.col.triangle, 'MASTS', 2, 'opt']); else for (const o of T.m) if (!o.on) out.push([o.x, o.y, SD.col.triangle, 'MAST ' + o.n, o.n === T.k + 1 ? 2 : 1, 'opt']); },
  ...sdUi('triangle', 'Lightning masts', 'Tune three masts in order, fast. Call-ins recharge twice as fast afterwards'), draw: (w, vis) => triDraw(w, vis), air: (w, vis) => triAir(w, vis), lights: (w, L, E) => triLights(w, L, E), sheets: (w, L) => L.push('prop-mast', 'prop-dish')
});

/* ---------- the chain gang ---------- */
function capGen(w, level, c) {
  let best = null;
  for (let k = 0; k < 40 && !best; k++) { const q = c.spot(850, 60), L = k < 22 ? 900 : k < 32 ? 700 : 480;
    for (let i = 0; i < 24 && !best; i++) { const a = c.rnd() * TAU, x = Math.cos(a), y = Math.sin(a); let ok = true;
      for (let s = 0; s <= L && ok; s += 45) { const X = q.x + x * s, Y = q.y + y * s; ok = c.clear(X, Y, 26) && sdOff(w, X, Y, 60) && d2(X, Y, w.extract.x, w.extract.y) > 480 * 480 && d2(X, Y, w.start.x, w.start.y) > 420 * 420 && !w.nests.some(n => d2(X, Y, n.x, n.y) < 400 * 400); }
      if (ok && sdOff(w, q.x + x * (L + 70), q.y + y * (L + 70), 90) && c.clear(q.x + x * (L + 60), q.y + y * (L + 60), 60)) best = { x: q.x, y: q.y, ang: a, L }; } }
  if (!best) { const q = c.around(w.W / 2, w.H / 2, 200, 700, 60); best = { x: q.x, y: q.y, ang: 0, L: 480, poor: true }; }
  w.captives = best; best.sx = best.x + Math.cos(best.ang) * (best.L + 70); best.sy = best.y + Math.sin(best.ang) * (best.L + 70);
}
const capAt = (K, s, o) => ({ x: K.x + Math.cos(K.ang) * s - Math.sin(K.ang) * (o || 0), y: K.y + Math.sin(K.ang) * s + Math.cos(K.ang) * (o || 0) });
function capStart(w) {
  const K = w.captives, L = lvlScale(G.level); Object.assign(K, { st: 'hold', s: 90, t: 0, left: 4, saved: 0, gone: 0, loud: false, ship: null, guns: false, seen: false, loadT: 0 });
  K.men = [0, 1, 2, 3].map(i => { const q = capAt(K, K.s - i * 26, i % 2 ? 5 : -5); return { x: q.x, y: q.y, vx: 0, vy: 0, r: 8, ang: K.ang, side: 1, hp: 50, max: 50, st: 'run', anim: i, scare: 0, calm: 0, flash: 0, deadT: 0, suit: COL_SUIT[i % COL_SUIT.length], hood: false, free: 0, out: false }; });
  K.pt = { members: [], wx: 0, wy: 0 }; const T = ['bailiff', 'shear', 'bailiff', 'shear']; if (G.diffIdx > 1) T.push('bailiff'); if (L > 7) T.push('bailiff');
  T.forEach((t, i) => { const q = capAt(K, K.s - 40 + (i - 1.5) * 34, i % 2 ? 48 : -48), a = spawnAlien(t, q.x, q.y, false, true); if (a) { a.emerge = 0; a.patrol = K.pt; a.offX = q.x - capAt(K, K.s).x; a.offY = q.y - capAt(K, K.s).y; a.ang = K.ang; a.chain = true; K.pt.members.push(a); } });
  K.n = K.pt.members.length; const h = capAt(K, K.s); K.pt.wx = h.x; K.pt.wy = h.y;
}
const capGuards = K => K.pt.members.reduce((n, a) => n + (a.hp > 0 ? 1 : 0), 0);
function capUpdate(w, dt, alive) {
  const K = w.captives, p = G.player; if (G.tut) return;
  capShip(K, dt); for (const c of K.men) if (c.free) capRun(w, c, dt);
  if (K.st === 'won') { if (!K.guns && (G.extractT >= 0 || G.shuttle)) capGuns(w, K); return; } if (K.st === 'lost') return;
  const h = capAt(K, K.s), n = capGuards(K), near = alive && d2(p.x, p.y, h.x, h.y) < 760 * 760;
  if (K.st === 'hold') { if (!near) return; K.st = 'march'; K.t = 0; msg('Prisoners! They are being walked to a ship. Kill the guards', SD.col.captives); AU.play('alarm', 0, h.x, h.y); }
  K.t += dt;
  if (!K.loud && K.pt.members.some(a => a.aggro || a.hp <= 0)) { K.loud = true; msg('They drive the prisoners on. Be quick!', '#ff9a3a'); }
  let v = 0;
  if (n && K.s < K.L) { v = K.loud ? SD.RUSH : SD.MARCH; K.s = Math.min(K.L, K.s + v * dt); K.pt.wx = h.x; K.pt.wy = h.y; }
  if (K.s > K.L - 300 && !K.ship) { K.ship = { x: K.sx, y: K.sy, t: 0, n: 1, spawned: 1, end: 0, dx: Math.cos(K.ang), dy: Math.sin(K.ang), hp: 1, maxHp: 1, flash: 0, down: 0 }; AU.play('dropship', 0, K.sx, K.sy); msg('Their ship is coming in', '#ff9a3a'); }
  K.men.forEach((c, i) => {
    if (c.free || c.out) return; const q = capAt(K, K.s - i * 26, i % 2 ? 5 : -5), vx = (q.x - c.x) / Math.max(dt, 1e-3), vy = (q.y - c.y) / Math.max(dt, 1e-3); c.vx = clamp(vx, -80, 80); c.vy = clamp(vy, -80, 80); c.x = q.x; c.y = q.y; c.anim += Math.hypot(c.vx, c.vy) * dt * 0.09; c.ang = K.ang; c.scare = !v && !n ? 0 : K.loud && !v ? 1 : 0;
  });
  if (n && K.s >= K.L) { K.loadT += dt; if (K.loadT >= SD.LOAD) { K.loadT = 0; const c = K.men.find(c => !c.out && !c.free); if (c) { c.out = true; K.gone++; AU.play('yelp', 0, c.x, c.y); } if (K.gone >= 4) { K.ship.end = K.ship.t; return sdLose(w, 'captives', 'The ship took them all'); } } }
  if (!n) { if (K.ship && !K.ship.end) K.ship.end = K.ship.t + 1; if (!K.told) { K.told = true; msg('Guards down. Cut the chain', SD.col.captives); } }
}
function capUse(w, p) {
  const K = w.captives; if (K.st !== 'march' || capGuards(K) || !K.men.some(c => !c.out && sdNear(c, 60))) return false; const away = Math.atan2(K.y - p.y, K.x - p.x);
  for (const c of K.men) if (!c.out) { c.free = 0.01; c.fa = away + rand(-0.6, 0.6); K.saved++; }
  G.lives += Math.min(3, K.saved); AU.play('rescue'); const n = Math.min(3, K.saved), r = K.gone ? 0 : 1;
  sdWin(w, 'captives', 2, r, K.saved + ' freed (+2 samples' + (r ? ', +1 rare' : '') + '). They ask for a rifle: +' + n + ' reinforcement' + (n > 1 ? 's' : ''), 'Varga: "They want to stay and fight. I told them to bring something heavy to your pad."'); return true;
}
function capRun(w, c, dt) { if (c.out) return; c.free += dt; const v = c.free < 0.7 ? 0 : 150; c.vx = Math.cos(c.fa) * v; c.vy = Math.sin(c.fa) * v; c.x += c.vx * dt; c.y += c.vy * dt; pushOut(c, c.r); c.anim += v * dt * 0.09; if (v) c.ang = c.fa; if (c.free > 5 && !inView(c.x, c.y, 60) || c.free > 14) c.out = true; }
function capShip(K, dt) { if (K.ship) { K.ship.t += dt; if (K.ship.end && K.ship.t > K.ship.end + 3) K.ship = null; } }
function capGuns(w, K) {
  K.guns = true; const e = w.extract; msg('The freed prisoners left two sentries at the pad', '#7dff8a'); AU.play('empmount', 0, e.x, e.y);
  for (const s of [-1, 1]) { const q = missionSpot(w, e.x + s * 150, e.y + 60, 14); G.turrets.push({ type: 'sentry', x: q.x, y: q.y, ang: s > 0 ? 0 : Math.PI, ammo: 420, maxAmmo: 420, life: 200, maxLife: 200, fireT: 1, target: null, retarget: 0, losT: 0, ringT: 3, warned: false }); }
}
mxAdd({
  id: 'captives', kind: 'opt', fac: ['tithe'], room: () => 4, gen: capGen, start: capStart, update: capUpdate, interact: capUse, busy: w => w.captives.st === 'march',
  keep(w) { const K = w.captives, out = [[K.sx, K.sy, 75]]; for (let s = 0; s <= K.L; s += 75) { const q = capAt(K, s); out.push([q.x, q.y, 62]); } return out; },
  cards(w, card) { const K = w.captives, n = K.pt ? capGuards(K) : 0, eta = Math.max(0, (K.L - K.s) / (K.loud ? SD.RUSH : SD.MARCH)); return sdCard(card, w, 'captives', K.st === 'march' ? (n ? (eta > 0 ? 'SHIP ' + fmtTime(eta + 0.99) : 4 - K.gone + ' LEFT') : '') : '', K.st !== 'march' ? 'Prisoners under guard' : n ? n + ' guard' + (n > 1 ? 's' : '') + ' left' : 'Free them · E', K.st === 'march' && n && eta < 12, K.st === 'march' && n ? 1 - K.s / K.L : null); },
  points(w, out) { const K = w.captives; if (sdLive(K)) { const h = capAt(K, K.s || 0); out.push([h.x, h.y, SD.col.captives, 'PRISONERS', 2, 'opt']); } },
  ...sdUi('captives', 'Chain gang', 'Prisoners are walked to a ship. Free them on the way: each is a reinforcement'), draw: (w, vis) => capDraw(w, vis), sky: (w, vis) => capSky(w, vis), marks: w => capMarks(w), lights: (w, L, E) => capLights(w, L, E), sheets: (w, L) => L.push('obj-colonist', 'ti-ship', 'tur-base', 'tur-sentry', 'tb-lamp')
});

/* ---------- the singer ---------- */
function choirGen(w, level, c) { const a = c.spot(850, 75), P = [a]; for (let k = 0; k < 2; k++) { let q = null; for (let i = 0; i < 12; i++) { const o = c.around(a.x, a.y, 430, 640, 55); if (o && P.every(z => d2(z.x, z.y, o.x, o.y) > 340 * 340)) { q = o; break; } q = q || o; } P.push(q); } w.choir = { x: a.x, y: a.y, p: P }; }
function choirStart(w) { const C = w.choir; Object.assign(C, { st: 'sing', i: 0, rec: 0, see: 0, g: 1, dir: 1, turnT: 5, hold: 0, moveT: 0, seen: false, a: null, hear: false, kids: [], lull: [], played: 0, wave: 0, noteT: 0 }); choirPlace(w, C); C.kids = []; for (let i = 0; i < 5; i++) { const an = i / 5 * TAU + 0.4, q = missionSpot(w, C.x + Math.cos(an) * 74, C.y + Math.sin(an) * 74, 10), a = spawnAlien('skitter', q.x, q.y, false, true); if (a) { a.emerge = 0; a.asleep = { noise: 0 }; a.ang = Math.atan2(C.y - q.y, C.x - q.x); a.stalk = false; C.kids.push(a); } } }
function choirPlace(w, C) {
  const q = C.p[C.i]; C.x = q.x; C.y = q.y; C.see = 0; C.g = Math.random() * TAU; const p = G.player; if (p && Math.abs(angDiff(C.g, Math.atan2(p.y - q.y, p.x - q.x))) < 1) C.g += Math.PI;
  const a = C.a = spawnAlien('spewer', q.x, q.y, false, true); if (a) { a.emerge = 0; a.asleep = { noise: 0 }; a.r *= 1.35; a.hp = a.max = a.hp * 3; a.singer = true; a.ang = C.g; } C.hp = a ? a.hp : 0; C.st = 'sing';
}
function choirWake(C, hunt) { for (const a of C.kids) if (a.hp > 0) { a.asleep = null; if (hunt) Object.assign(a, { aggro: true, spotted: true, alertT: 0.8, lastX: G.player.x, lastY: G.player.y }); } C.kids = []; }
function choirSink(C) { if (C.a && C.a.hp > 0) { C.a.hp = 0; sdDirt(C.x, C.y, 26, 30); AU.play('rumble', 0, C.x, C.y); } C.a = null; }
function choirScream(w, C, why) {
  AU.play('roar', 0, C.x, C.y); G.shake = Math.max(G.shake, 7); C.wave = 0.01; C.wx = C.x; C.wy = C.y; choirWake(C, true); choirSink(C); C.see = 0; C.i++;
  if (C.i >= C.p.length) return sdLose(w, 'choir', 'The singer has gone deep. No song today');
  spawnGroup(C.x, C.y, 2 + lvlScale(G.level) * 0.4, 12); C.st = 'move'; C.moveT = 7; msg(why + ' It moves on. The recording is safe', '#ff9a3a');
}
function choirCone(C, x, y) { const d = Math.hypot(x - C.x, y - C.y); return d < SD.GAZE && Math.abs(angDiff(C.g, Math.atan2(y - C.y, x - C.x))) < SD.HALF && lineOfSight(C.x, C.y, x, y); }
function choirUpdate(w, dt, alive) {
  const C = w.choir, p = G.player; if (G.tut) return; if (C.wave) { C.wave += dt; if (C.wave > 1.6) C.wave = 0; }
  if (C.st === 'won') return choirLull(w, C); if (C.st === 'lost') return;
  if (C.st === 'move') { C.moveT -= dt; if (C.moveT <= 0) { choirPlace(w, C); sdDirt(C.x, C.y, 20, 28); msg('It sings again', SD.col.choir); } return; }
  const a = C.a; if (!a) { C.st = 'move'; C.moveT = 3; return; }
  if (a.hp <= 0) { C.a = null; choirWake(C, true); return sdLose(w, 'choir', 'You killed the singer. The song is gone'); }
  if (a.hp < C.hp - 0.5) return choirScream(w, C, 'You hurt it!'); C.hp = a.hp; a.x = C.x; a.y = C.y;
  if (a.asleep) { if (a.asleep.noise) return choirScream(w, C, 'It heard the shot!'); } if (C.kids.some(k => k.hp <= 0 || k.aggro)) return choirScream(w, C, 'It smelled blood!');
  if (!C.seen && alive && sdNear(C, 520)) { C.seen = true; msg('Record its song: stay in the ring, out of its sight. Hold Alt to sneak', SD.col.choir); }
  // the head: turns one way for a while, stops, then turns the other way, a little faster each verse
  if (C.hold > 0) { C.hold -= dt; if (C.hold <= 0) { C.dir = -C.dir; C.turnT = rand(4, 7); } } else { C.turnT -= dt; C.g += C.dir * dt * (0.5 + Math.min(1, C.rec) * 0.22 + (G.diffIdx > 1 ? 0.08 : 0)); if (C.turnT <= 0) { C.hold = 1.1; AU.play('chitter', 4, C.x, C.y); } }
  a.ang = C.g;
  C.noteT -= dt; if (C.noteT <= 0 && alive && sdNear(C, 700)) { C.noteT = 2.2; AU.play('codacall', 0, C.x, C.y); }
  const see = alive && choirCone(C, p.x, p.y), loud = alive && sdNear(C, SD.HEAR) && (p.sprint || p.car || p.mech);
  C.see = clamp(C.see + dt * (see ? (sneakOn(p) || p.proneT > 0 ? 1 / 0.95 : 1 / 0.6) : loud ? 0.6 : -0.8), 0, 1); C.inCone = see;
  if (C.see >= 1) return choirScream(w, C, see ? 'It saw you!' : 'It heard you!');
  C.hear = alive && sdNear(C, SD.HEAR); if (C.hear) { C.rec += dt / SD.SONG; if (C.rec >= 1) { choirWake(C, false); choirSink(C);
    sdWin(w, 'choir', 2, 1, 'Song recorded (+2 samples, +1 rare). We play it at the pad', 'Varga: "They stand still for it, all of them. I will put it on the speakers when the Heron comes in."'); } }
}
function choirLull(w, C) { // three times during the last stand everything stops and listens
  if (G.extractT < 0 || C.played >= 3 || G.extractT > (G.extractMax || 60) * [0.72, 0.42, 0.15][C.played]) return; C.played++; const e = w.extract; C.wave = 0.01; C.wx = e.x; C.wy = e.y; AU.play('codacall', 0, e.x, e.y); AU.play('sting');
  stunArea(e.x, e.y, 950, 5, 4, 1.5); msg('The song plays: they stand still!', SD.col.choir);
}
mxAdd({
  id: 'choir', kind: 'opt', room: () => 6, fac: ['bugs'], gen: choirGen, start: choirStart, update: choirUpdate, busy: w => w.choir.st === 'sing' && w.choir.hear,
  keep: w => w.choir.p.map(q => [q.x, q.y, 100]),
  cards(w, card) { const C = w.choir, r = Math.floor(Math.min(1, C.rec || 0) * 100); return sdCard(card, w, 'choir', C.rec ? r + '%' : '', C.st === 'move' ? 'It is moving' : C.hear ? (C.see > 0.35 ? 'It is looking at you!' : 'Recording, stay out of its sight') : C.rec ? 'Get back in the ring' : 'Get close without being seen', C.see > 0.35, C.rec || null); },
  points(w, out) { const C = w.choir; if (C.st === 'sing') out.push([C.x, C.y, SD.col.choir, 'SINGER', 2, 'opt']); },
  ...sdUi('choir', 'The singer', 'Record its song from close by, unseen. Played at the pad it stops them all'), draw: (w, vis) => choirDraw(w, vis), air: (w, vis) => choirAir(w, vis), marks: w => choirMarks(w), lights: (w, L, E) => { const C = w.choir; if (C.st === 'sing') L(C.x, C.y, 200, '217,168,255', 0.4); }
});

/* ---------- shared HUD, briefing and maps ---------- */
function sdCard(card, w, id, cnt, sub, hot, f) { const q = w[id], ok = q.st === 'won', no = q.st === 'lost'; return card('y opt side' + (ok ? ' ok' : hot ? ' act' : ''), SD.name[id], ok ? '✔' : no ? '✖' : cnt, ok || no ? '' : sub, ok || no ? null : f); }
function sdUi(id, title, tip) { // the hooks that look the same for all six
  const short = title; return {
    label: title.toLowerCase(), brief: (w, objRow) => { sdIcons(); return objRow('y opt', 'side_' + id, short, tip, 'Optional'); }, icon: (cls, text) => (text === SD.name[id] ? (sdIcons(), 'side_' + id) : null),
    mini(w, c, k, pulse) { const q = w[id]; c.save(); c.strokeStyle = c.fillStyle = SD.col[id];
      if (id === 'captives' && sdLive(q)) { const a = capAt(q, q.s || 0); c.globalAlpha = 0.7; c.lineWidth = 1; c.setLineDash([2, 2]); c.beginPath(); c.moveTo(a.x * k, a.y * k); c.lineTo(q.sx * k, q.sy * k); c.stroke(); c.setLineDash([]); c.strokeRect(q.sx * k - 2.5, q.sy * k - 2.5, 5, 5); }
      if (id === 'triangle' && (q.seen || q.st === 'won')) { c.globalAlpha = q.st === 'won' ? 0.8 : 0.4; c.lineWidth = 1; c.beginPath(); for (const o of q.m) c.lineTo(o.x * k, o.y * k); c.closePath(); c.stroke(); if (q.st === 'won') { c.globalAlpha = 0.18; c.fill(); } }
      if (id === 'depot' && q.trail && q.trail.length && sdLive(q)) { c.globalAlpha = 0.8; c.lineWidth = 1; c.beginPath(); for (const o of q.trail) c.lineTo(o.x * k, o.y * k); c.stroke(); }
      c.restore(); },
    tactical(w, c, ox, oy, k) { c.save(); c.translate(ox, oy); this.mini(w, c, k, 1); c.restore(); }
  };
}
/* the name of a map's side objective, for screens that only want the words */
function optName(w) { const m = MX.by[w.optional]; return m && m.kind === 'opt' ? m.label || m.id : ({ post: 'listening post', tower: 'spore tower', eggs: 'brood farm', blackbox: 'black box' })[w.optional] || 'side'; }
function sdIcons() {
  if (typeof OBJ_ICON === 'undefined' || OBJ_ICON.side_depot) return;
  Object.assign(OBJ_ICON, {
    side_depot: '<path d="M5 20a8 4 0 0 1 16 0v22H5zM27 20a8 4 0 0 1 16 0v22H27z"/><path class="h" d="M24 3c5 6 7 9 7 13a7 7 0 0 1-14 0c0-3 2-4 3-7 2 1 4-2 4-6z"/>',
    side_hoard: '<path d="M4 26h11l-4 5 6 4-3 9h20l-3-9 6-4-4-5h11v5l-6 13H10L4 31z"/><path class="h" d="M24 4l9 10-9 13-9-13z"/>',
    side_bounty: '<path d="M9 4h30v40H9z"/><path class="h" d="M24 11a9 9 0 0 1 9 9c0 4-2 6-4 7v5H19v-5c-2-1-4-3-4-7a9 9 0 0 1 9-9zM15 36h18v3H15z"/>',
    side_triangle: '<path d="M24 6l20 36H4zM24 16L13 36h22z" fill-rule="evenodd"/><path class="h" d="M26 18l-7 11h4l-2 8 8-12h-4z"/>',
    side_captives: '<path d="M10 14a6 6 0 1 1 0 .1zM4 42c0-14 4-18 9-18s9 4 9 18zM26 14a6 6 0 1 1 0 .1zM27 42c0-14 3-18 8-18s9 4 9 18z"/><path class="h" d="M14 32a4 3 0 0 1 8 0h4a4 3 0 0 1 8 0h-3a1 1 0 0 0-2 0h-1v2h-8v-2h-1a1 1 0 0 0-2 0z"/>',
    side_choir: '<path d="M6 30c0-14 8-22 16-22 5 0 8 3 8 8 0 7-6 6-6 14 0 7-4 12-9 12S6 38 6 30z"/><path class="h" d="M32 12a16 16 0 0 1 0 24l-3-3a12 12 0 0 0 0-18zM38 6a24 24 0 0 1 0 36l-3-3a20 20 0 0 0 0-30z"/>'
  });
}
for (const id in SD.name) for (const h of ['keep', 'solid']) { const f = MX.by[id][h]; if (f) MX.by[id][h] = w => (w[id] ? f(w) : []); } // genObjectives asks before the thing has been placed
