/* ===================== main objective 'skygun' (mission 10, Sky Hammer) =====================
   A Tithe warship hangs over the map. Its shadow and a searchlight cross the ground; caught in the light (SKY.SEE s) it opens fire, always with
   seconds of warning, and camo nets, big rocks, domes, bunkers and smoke hide the soldier. He takes an old anti-ship gun back (three jobs in any
   order: E at the gun once its guards are gone, three breakers in one go at the reactor, a fix on the ship at the dish), then three times:
   carry a shell from the magazine to the gun, the ship comes over to kill it, man the gun, hold the sight on the marked lift engine, fire.
   Every hit changes the ship: 1 it leaves burning, sends drops and rakes lines of shells; 2 it sinks lower and burns the ground with a cutter
   beam; 3 it comes down along a marked path, ploughs in and stays as a wreck with samples round it.

   w.skygun = D (06f-plan: gen writes positions, start resets everything below them)
     D.x, D.y the gun; D.pw reactor + D.pw.br breakers; D.tg dish; D.mag magazine + D.shells; D.nets; D.cr = the crash: { x, y, x1, y1 } touch-down
     and resting place; D.s = +1 / -1, the way the ship points (it never turns, so one picture per map is enough)
     D.st     prep -> war -> fall -> done;  D.hits 0..3;  D.taken, D.pw.on, D.tg.on
     D.sh     the ship { x, y, z, mode: patrol | pass | away | fall | wreck }
     D.lt     searchlight(s) { x, y, c = how long he has been in it }; D.atk = the attack running now
     D.T      siege target of the gun. At 0 it is only knocked out (D.brk): E beside it repairs it, nothing else is lost.
   Drawing: gun, dish, Collectors are painted sheets, scaled; the ship, reactor, breakers, nets and wreck are baked once from shaded solids with
   the dk* helpers of 06h-drill (one projection for both views: height goes up the screen by DK.LZ). */
const SKY = {
  R: 60, SEE: 0.9, LR: 108, PASS: 30, AWAY: 25, LOCK: 1.7, AIM: 50, FIX: 18, HOLD: 180, HP: 2600, FALL: 7.5, SLIDE: 2.4, GK: 1.75, // GK: how much the painted battery is scaled up
  Z: [330, 285, 225], TRIP: [20, 17, 15, 13], REST: [15, 12, 9.5, 8],
  ENG: [[172, 122, 46], [-18, 122, 46], [-206, 122, 46]], // the lift engines he shoots at, in the ship's own frame (x along the hull)
};
const sgDi = () => clamp(G.diffIdx | 0, 0, 3), sgNear = (o, p, r) => d2(o.x, o.y, p.x, p.y) < r * r;
const sgLift = z => V25.on ? v25Lift(z) : -z * DK.LZ; // world-y offset of something z above sea level
const sgUp = (o, z) => V25.on ? v25Lift(groundZ(o.x, o.y) + z) : -z * DK.LZ;

/* ---------- world ---------- */
function sgGen(w, level, c) {
  const mid = Math.hypot(w.start.x - w.extract.x, w.start.y - w.extract.y), nest = (x, y) => { let m = 1e9; for (const n of w.nests) m = Math.min(m, Math.hypot(n.x - x, n.y - y)); return m; };
  const val = s => Math.min(700, nest(s.x, s.y)) + Math.min(900, Math.hypot(s.x - w.start.x, s.y - w.start.y)) * 0.6 + Math.min(600, Math.hypot(s.x - w.extract.x, s.y - w.extract.y)) * 0.5 + 0.25 * Math.min(s.x, w.W - s.x, s.y, w.H - s.y, 1100);
  const S = c.slots.slice().sort((a, b) => val(b) - val(a)), g = S[0], D = w.skygun = { x: g.x, y: g.y, s: 1 }, used = [[g.x, g.y, 190]];
  const free = (x, y, pad, gap) => c.clear(x, y, pad) && !used.some(q => d2(x, y, q[0], q[1]) < (q[2] + pad + gap) ** 2) && nest(x, y) > 330 + pad && d2(x, y, w.start.x, w.start.y) > 330 ** 2 && d2(x, y, w.extract.x, w.extract.y) > 380 ** 2;
  // where she comes down: a long strip, 520-1100 from the gun, that the gunner can watch; whatever rocks lie in it are ground to dust
  let best = null, bs = -1e9;
  for (let i = 0; i < 2600; i++) {
    const s = c.rnd() < 0.5 ? 1 : -1, a = c.rnd() * TAU, d = 560 + c.rnd() * (i < 1300 ? 480 : 1100), x1 = g.x + Math.cos(a) * d, y1 = g.y + Math.sin(a) * d, x = x1 - s * 420;
    if (Math.min(x, x1) < 420 || Math.max(x, x1) > w.W - 420 || y1 < 330 || y1 > w.H - 330) continue;
    let m = 1e9; const far = (q, r) => { const cx = clamp(q.x, Math.min(x, x1) - 260, Math.max(x, x1) + 260), k = Math.hypot(q.x - cx, (q.y - y1) * 1.15) - r; if (k < m) m = k; };
    far(g, 400); far(w.start, 480); far(w.extract, 520); for (const n of w.nests) far(n, 360); for (const q of w.pools) far(q, q.r + 150); for (const q of w.maws) far(q, q.r + 170); for (const q of w.props) far(q, 190);
    const v = Math.min(m, 60) - Math.max(0, d - 900) * 0.05; if (v > bs) { bs = v; best = { s, x, y: y1, x1, y1 }; if (m > 60 && d < 900) break; }
  }
  D.s = best.s; D.cr = { x: best.x, y: best.y, x1: best.x1, y1: best.y1 };
  const lo = Math.min(best.x, best.x1) - 330, hi = Math.max(best.x, best.x1) + 330, cut = w.rocks.filter(r => r.x > lo - r.r && r.x < hi + r.r && Math.abs(r.y - best.y) < 175 + r.r); if (cut.length) outCutRocks(w, cut);
  for (let x = lo + 120; x < hi; x += 190) used.push([x, best.y, 180]);
  const place = (x0, y0, r0, r1, pad, gap, los) => { for (let i = 0; i < 1500; i++) { const a = c.rnd() * TAU, d = r0 + c.rnd() * (r1 - r0) * (0.4 + i / 1000), x = x0 + Math.cos(a) * d, y = y0 + Math.sin(a) * d; if (free(x, y, pad, i < 900 ? gap : gap * 0.3) && (!los || i > 1000 || segClear(w, x0, y0, x, y, 14))) { used.push([x, y, pad]); return { x, y }; } } return null; };
  const spare = (r, pad) => { for (let i = 0; i < 4000; i++) { const x = 300 + c.rnd() * (w.W - 600), y = 300 + c.rnd() * (w.H - 600); if (free(x, y, pad * (i < 2500 ? 1 : 0.6), 30)) { used.push([x, y, pad]); return { x, y }; } } return { x: clamp(g.x + r, 300, w.W - 300), y: g.y }; };
  // the two stations: on different sides of the gun
  const P = place(g.x, g.y, 640, 1000, 90, 60) || spare(700, 80); let T = null;
  for (let i = 0; i < 14 && !T; i++) { const q = place(g.x, g.y, 640, 1000, 74, 60); if (q && Math.hypot(q.x - P.x, q.y - P.y) > 900 - i * 45) T = q; else if (q) used.pop(); }
  D.tg = T || spare(-700, 70); D.pw = P; D.pw.br = [];
  const base = c.rnd() * TAU;
  for (let k = 0; k < 3; k++) { let b = null; for (let i = 0; i < 300 && !b; i++) { const a = base + k * TAU / 3 + (c.rnd() - 0.5) * (0.4 + i * 0.01), d = 150 + c.rnd() * 70, x = P.x + Math.cos(a) * d, y = P.y + Math.sin(a) * d; if (c.clear(x, y, 26) && Math.hypot(x - w.start.x, y - w.start.y) > 290 && Math.hypot(x - w.extract.x, y - w.extract.y) > 310 && segClear(w, P.x, P.y, x, y, 12)) b = { x, y }; } D.pw.br.push(b || { x: P.x + Math.cos(base + k * TAU / 3) * 84, y: P.y + Math.sin(base + k * TAU / 3) * 84 }); }
  D.mag = place(g.x, g.y, 235, 300, 44, 0, true) || { x: g.x, y: g.y + 200 };
  D.nets = []; const net = (o, a, b) => { const q = place(o.x, o.y, a, b, 40, 4); if (q) D.nets.push(q); };
  net(D.tg, 95, 150); net(D.tg, 95, 150); net(P, 80, 210); net(P, 80, 240); net(g, 330, 420); net({ x: (g.x + P.x) / 2, y: (g.y + P.y) / 2 }, 0, 160); net({ x: (g.x + D.tg.x) / 2, y: (g.y + D.tg.y) / 2 }, 0, 160); net({ x: (g.x + w.start.x) / 2, y: (g.y + w.start.y) / 2 }, 0, 200);
}
function sgKeep(w) {
  const D = w.skygun, C = D.cr, o = [[D.x, D.y, 175], [D.pw.x, D.pw.y, 90], [D.tg.x, D.tg.y, 74], [D.mag.x, D.mag.y, 60]];
  for (const q of D.pw.br) o.push([q.x, q.y, 24]); for (const q of D.nets) o.push([q.x, q.y, 44]);
  for (let x = Math.min(C.x, C.x1) - 210; x <= Math.max(C.x, C.x1) + 211; x += 170) o.push([x, C.y, 170]);
  return o;
}
function sgSolid(w) {
  const D = w.skygun, o = [[D.x, D.y, SKY.R], [D.pw.x, D.pw.y, 44], [D.tg.x, D.tg.y, 40], [D.mag.x, D.mag.y, 26]]; for (const q of D.pw.br) o.push([q.x, q.y, 11]);
  if (D.sh && D.sh.mode === 'wreck') for (let k = -2; k <= 2; k++) o.push([D.cr.x1 + k * 104, D.cr.y1, k === 2 * D.s ? 62 : 84]);
  return o;
}

/* ---------- mission start ---------- */
function sgStart(w) {
  const D = w.skygun; sgIcons();
  if (w.pois) w.pois = w.pois.filter(q => q.k !== 'battery'); // one gun that wants shells is enough on a map
  Object.assign(D, { st: 'prep', hits: 0, taken: false, brk: false, flash: 0, kick: 0, aim: -Math.PI / 2, man: false, lock: 0, loaded: false, job: null, atk: null, shot: null, t: 0, rest: 14, grace: 10, seen: false, told: {}, pullT: 0, fallT: 0, sky: [], gunK: 0, botAim: false, down: false, prev: false, lootT: 0 });
  Object.assign(D.pw, { on: false, left: 0 }); for (const b of D.pw.br) b.up = false;
  Object.assign(D.tg, { on: false, run: false, prog: 0, unlocked: false, done: false, id: 'T', letter: 'T', label: 'T' });
  D.shells = [0, 1, 2].map(k => ({ x: D.mag.x + (k - 1) * 30, y: D.mag.y + 42, k, carried: false, used: false, cool: 0 }));
  const a = Math.atan2(w.start.y - D.y, w.start.x - D.x) + Math.PI;
  D.sh = { x: clamp(D.x + Math.cos(a) * 500, 0, w.W), y: D.y + Math.sin(a) * 400, z: SKY.Z[0], mode: 'patrol', t: 0, vx: 0, vy: 0, fa: 1, roll: 0 };
  D.lt = [{ x: D.x + 160, y: D.y, c: 0, tx: D.x, ty: D.y, wait: 0, ph: 0 }];
  D.T = { x: D.x, y: D.y, r: SKY.R + 4, hp: SKY.HP, max: SKY.HP, dead: true, hurt(dmg) {
    if (D.T.dead || D.st !== 'war') return; const p = G.player, away = p.dead || p.dropT > 0;
    D.T.hp -= dmg * (away ? 0.3 : 1); D.flash = 0.12; if (Math.random() < 0.3) AU.play('metalhit', 0, D.x, D.y);
    if (D.T.hp <= 0) { if (away) D.T.hp = 1; else sgBreak(D); }
  } };
  MX.siege.push(D.T);
  if (!G.tut) { // the crew that holds the gun; no patrol starts on top of it, one fight at a time
    G.patrols = G.patrols.filter(pt => { if (!pt.members.some(m => sgNear(m, D, 900))) return true; for (const m of pt.members) { const i = G.aliens.indexOf(m); if (i >= 0) G.aliens.splice(i, 1); } return false; });
    const L = lvlScale(G.level), n = Math.round((4.4 + L * 0.16) * Math.min(1.1, G.diff.group)), kinds = ['bailiff', 'shear', 'shear', 'bailiff', G.diffIdx > 1 ? 'bailiff' : 'shear', 'bailiff', 'shear', 'bailiff', 'shear', 'bailiff', 'shear'];
    for (let i = 0; i < n; i++) { const b = i / n * TAU, q = missionSpot(w, D.x + Math.cos(b) * (105 + (i % 3) * 34), D.y + Math.sin(b) * (105 + (i % 3) * 34), 20), e = spawnAlien(kinds[i % kinds.length], q.x, q.y, false, true); if (e) { e.ang = b; e.skyCrew = true; } }
  }
}
const sgSay = (D, k, t) => { if (!D.told[k]) { D.told[k] = true; storyLine(t); } };
const sgReady = D => D.taken && D.pw.on && D.tg.on;
const sgHeld = D => { let n = 0; for (const a of G.aliens) if (a.skyCrew && a.hp > 0 && sgNear(a, D, 260)) n++; return n; };
const sgSpot = (D, k, out) => { const e = SKY.ENG[k], S = D.sh; out = out || {}; out.x = S.x + e[0] * D.s; out.y = S.y + e[1]; out.z = S.z + e[2]; return out; };
const sgHid = p => { // nothing up there can see him
  const D = G.world.skygun; for (const n of D.nets) if (sgNear(n, p, 46)) return true;
  for (const s of G.smokes || []) if (d2(p.x, p.y, s.x, s.y) < (s.r || 90) ** 2) return true;
  return D.man || rainShelter(p);
};

/* ---------- E ---------- */
const SG_JOB = { take: [2.6, 'STARTING THE GUN'], fix: [3.6, 'REPAIRING THE GUN'], br: [0.7, 'THROWING THE BREAKER'], loot: [1, ''] };
function sgUse(D, p) {
  if (p.dead || p.dropT > 0 || p.mech || p.car || p.emp || G.termPanel || G.result != null || D.job) return null;
  const at = sgNear(D, p, SKY.R + 48);
  if (D.man) return { k: 'leave', o: D, label: 'LEAVE THE GUN' };
  if (D.st === 'prep') {
    if (at && !D.taken) return sgHeld(D) > 0 ? null : { k: 'take', o: D, label: 'START THE GUN UP' };
    if (!D.tg.on && !D.tg.run && sgNear(D.tg, p, 82)) return { k: 'dish', o: D.tg, label: 'TRACK THE SHIP' };
    if (!D.pw.on) for (const b of D.pw.br) if (!b.up && sgNear(b, p, 42)) return { k: 'br', o: b, label: 'THROW THE BREAKER' };
  }
  if (D.st === 'war' && at) {
    if (D.brk) return { k: 'fix', o: D, label: 'REPAIR THE GUN' };
    if (D.loaded && !D.shot) return { k: 'man', o: D, label: 'MAN THE GUN' };
    if (D.T.hp < D.T.max * 0.75 && !carrying()) return { k: 'fix', o: D, label: 'PATCH THE GUN UP' };
  }
  if (sgReady(D) && !D.loaded && !D.shot && !carrying()) for (const c of D.shells) if (!c.used && !c.carried && sgNear(c, p, 34)) return { k: 'shell', o: c, label: 'TAKE A SHELL' };
  return null;
}
function sgInteract(w, p) {
  const D = w.skygun, u = sgUse(D, p); if (!u) return false;
  if (u.k === 'leave') { D.man = false; AU.play('empmount', 0, D.x, D.y); }
  else if (u.k === 'man') { D.man = true; D.lock = 0; D.prev = true; AU.play('empmount', 0, D.x, D.y); AU.play('heavyservo', 0, D.x, D.y); if (!D.told.aim) { D.told.aim = 1; msg('Keep the cursor on the marked engine until the sight locks, then fire', '#7fe0ff'); } }
  else if (u.k === 'shell') { u.o.carried = true; AU.play('pickup'); msg('Shell: carry it to the gun', '#ffb24a'); }
  else if (u.k === 'dish') {
    D.tg.run = D.tg.unlocked = true; D.tg.prog = Math.max(D.tg.prog, 0); AU.play('beep'); AU.play('spinup', 0, D.tg.x, D.tg.y); D.lt[0].tx = D.tg.x; D.lt[0].ty = D.tg.y;
    msg('Tracking her. She has noticed: stay inside the ring', '#ffd23c'); if (!D.told.dishDrop) { D.told.dishDrop = 1; sgDrop(D.tg, 330, 4); }
  } else { D.job = { k: u.k, o: u.o, t: 0, T: SG_JOB[u.k][0] }; AU.play('empmount', 0, u.o.x, u.o.y); }
  return true;
}
function sgJob(D, dt, p, alive) {
  const J = D.job; if (!J) return;
  if (!alive || p.mech || p.car || !sgNear(J.o, p, J.o === D ? SKY.R + 66 : 60)) { D.job = null; if (alive) msg('Too far away: work stopped', '#ff9a6a'); return; }
  const b = J.t; J.t += dt; if ((b * 3 | 0) !== (J.t * 3 | 0)) { AU.play('acclip', 0, J.o.x, J.o.y); sparkHit(J.o.x + rand(-9, 9), J.o.y + (J.o === D ? SKY.R - 6 : 8) + sgUp(J.o, 14), rand(-1, 1), 1, 3, 'a'); }
  if (J.t < J.T) return; D.job = null;
  if (J.k === 'take') { D.taken = true; AU.play('mechboot', 0, D.x, D.y); AU.play('ready'); G.shake = Math.max(G.shake, 4); msg('The gun is ours', '#7dff8a'); replenish(p, 1); sgSay(D, 'take', 'Varga: "That gun was built to kill things that size. It wants power, and it wants eyes."'); sgCheck(D); }
  else if (J.k === 'fix') { D.brk = false; D.T.dead = false; D.T.hp = Math.min(D.T.max, Math.max(D.T.hp + D.T.max * 0.4, D.T.max * 0.6)); msg('Gun repaired', '#7dff8a'); AU.play('done'); }
  else if (J.k === 'br') {
    const P = D.pw; J.o.up = true; AU.play('lock', 0, J.o.x, J.o.y); sparkHit(J.o.x, J.o.y + sgUp(J.o, 30), 0, -1, 6, 'a'); const n = P.br.filter(q => q.up).length;
    if (n === 1) { P.left = SKY.TRIP[sgDi()]; msg('One of three. Throw the others before it trips', '#ffd23c'); if (!D.told.pwDrop) { D.told.pwDrop = 1; sgDrop(P, 330, 4); } }
    if (n === 3) { P.on = true; P.left = 0; AU.play('spinup', 0, P.x, P.y); AU.play('sting'); G.shake = Math.max(G.shake, 6); addLight(P.x, P.y, 420, '120,220,255', 0.7, 1); msg('Reactor running: the gun has power', '#7dff8a'); sgPay(D, p); sgCheck(D); }
  }
}
function sgPay(D, p) { grantBonus('napalm2', 1); if (!p.dead) { replenish(p, 0.6); p.stims = Math.min(maxStims(), p.stims + 1); } }
function sgCheck(D) {
  if (D.st !== 'prep' || !sgReady(D)) return;
  D.st = 'war'; D.T.dead = false; G.lives++; sgSentry(D); AU.play('siren'); msg('Sky gun and its sentries online. Load it: shells are at the magazine', '#7fe0ff');
  storyLine('Oath Actual: "Three shells, three lift engines. She will come for the gun the moment it is loaded. Let her."');
}
function sgDrop(o, r, n) { // a Collector lands troops r away from something, on the far side from him, with its usual ring and siren
  const p = G.player, a = Math.atan2(o.y - p.y, o.x - p.x) + rand(-0.9, 0.9), q = missionSpot(G.world, o.x + Math.cos(a) * r, o.y + Math.sin(a) * r, 40);
  machDrop(q.x, q.y, Math.max(4, n * 1.55 * G.diff.group)); G.machDrops[G.machDrops.length - 1].sky = true;
}
const sgFew = n => { let k = 0; for (const a of G.aliens) if (a.hp > 0 && (a.aggro || a.siege) && sgNear(a, G.world.skygun, 800)) k++; return k > 14 ? 2.6 : k > 7 ? n * 0.6 : n; }; // still busy with the last ones
function sgSentry(D) { // the gun's own close defence comes back with the power
  G.turrets = G.turrets.filter(q => !q.sky); for (const s of [-1, 1]) { const q = missionSpot(G.world, D.x + s * 118, D.y + 44, 14); G.turrets.push({ type: 'sentry', x: q.x, y: q.y, ang: s > 0 ? 0 : Math.PI, ammo: 380, maxAmmo: 380, life: 150, maxLife: 150, fireT: 1, target: null, retarget: 0, losT: 0, ringT: 3, warned: false, sky: true }); }
}
function sgBreak(D) {
  D.brk = true; D.T.dead = true; D.T.hp = 0; D.man = false; D.lock = 0; D.job = null; fx2Kind('b'); blastFx(D.x, D.y, 90); AU.play('bigboom', 0, D.x, D.y); AU.play('alarm'); G.shake = Math.max(G.shake, 12);
  msg('Gun knocked out: get to it and repair it', '#ff6b5a'); if (D.sh.mode === 'pass') sgAway(D, 14); // she thinks the job is done
}

/* ---------- the searchlight ---------- */
function sgLight(w, D, dt, p, alive) {
  const M = D.sh.mode, off = M === 'fall' || M === 'wreck' || M === 'away'; D.grace = alive ? Math.max(0, D.grace - dt) : 9; D.rest = Math.max(0, D.rest - dt);
  const hid = !alive || sgHid(p);
  D.lt.forEach((l, i) => {
    l.on = !off && !(M === 'pass' && i); if (!l.on) { l.c = 0; return; }
    const lock = D.atk && D.atk.i === i, look = l.c > 0.05 && !hid; let sp = 82 + D.hits * 10;
    if (lock || look) { l.tx = p.x; l.ty = p.y; sp = lock ? 150 : 105; if (hid) { l.tx = l.x; l.ty = l.y; } }
    else if (M === 'pass') { l.tx = D.x + Math.sin(D.t * 0.7) * 260; l.ty = D.y + Math.cos(D.t * 0.9) * 170; sp = 190; }
    else if (D.tg.run && !i) { l.tx = D.tg.x + Math.sin(D.t * 0.5) * 95; l.ty = D.tg.y + Math.cos(D.t * 0.37) * 95; sp = 120; }
    else if ((l.wait -= dt) <= 0 && sgNear(l, { x: l.tx, y: l.ty }, 20) || l.wait < -22) { // next place to look: the jobs, or somewhere near him
      l.wait = rand(0.4, 1.6); const r = Math.random(), o = r < 0.5 && alive ? p : r < 0.7 ? D : r < 0.85 ? D.pw : D.tg, a = Math.random() * TAU, d = o === p ? rand(120, 420) : rand(60, 260);
      l.tx = clamp(o.x + Math.cos(a) * d, 60, w.W - 60); l.ty = clamp(o.y + Math.sin(a) * d, 60, w.H - 60);
    }
    const dx = l.tx - l.x, dy = l.ty - l.y, k = Math.hypot(dx, dy) || 1, far = k > 900 ? 3 : 1, v = Math.min(k, sp * far * dt); l.x += dx / k * v; l.y += dy / k * v;
    const inside = alive && !hid && sgNear(l, p, SKY.LR - 8), can = !D.atk && D.rest <= 0 && D.grace <= 0 && M === 'patrol' || M === 'pass' && !D.atk && D.rest <= 0 && D.grace <= 0;
    const c0 = l.c; l.c = inside && can ? l.c + dt / SKY.SEE : Math.max(0, l.c - dt * 1.3);
    if (c0 <= 0.05 && l.c > 0.05) AU.play('lockon', 0, p.x, p.y);
    if (l.c >= 1) { l.c = 0; sgAttack(D, i, p); }
    l.inside = inside;
  });
}
function sgAttack(D, i, p) {
  const k = D.hits === 0 ? 'shells' : D.hits === 1 ? 'line' : 'beam', a = p.spd > 30 ? p.mvA : Math.random() * TAU, A = D.atk = { k, i, t: 0, n: 0 };
  AU.play('siren'); G.shake = Math.max(G.shake, 3);
  if (k === 'shells') { A.N = 6 + sgDi(); A.end = 1 + A.N * 0.5 + 1.2; }
  else if (k === 'line') { A.a = a; A.x = p.x; A.y = p.y; A.L = 660; A.warn = 2.1; A.N = 13; A.end = A.warn + A.N * 0.11 + 0.8; }
  else { const b = a + rand(-0.5, 0.5); A.a = b; A.L = 620; A.x = p.x - Math.cos(b) * 250; A.y = p.y - Math.sin(b) * 250; A.warn = 1.9; A.v = 190; A.end = A.warn + A.L / A.v; }
  msg({ shells: 'SPOTTED! Shells coming: keep moving or get under cover', line: 'SPOTTED! Get off the marked line', beam: 'SPOTTED! Cutter beam: get off the marked line' }[k], '#ff5a3c');
  sgSay(D, 'spot', 'Varga: "She only shoots what she can see. Nets, rocks, smoke. Use them!"');
}
const SG_SRC = "the warship's guns";
function sgStrike(x, y, r, dmg, t) { G.strikes.push({ x, y, r, dmg, t, warn: true, src: SG_SRC, sentry: true, ffMul: 1 }); }
function sgAtk(D, dt, p, alive) {
  const A = D.atk; if (!A) return; A.t += dt; const w = G.world;
  if (A.k === 'shells') {
    while (A.n < A.N && A.t > 0.5 + A.n * 0.5) { // led a little, scattered a little: standing still is hit, running is not
      A.n++; if (!alive || sgHid(p) && !D.man) { const a = Math.random() * TAU; sgStrike(D.lt[A.i].x + Math.cos(a) * 90, D.lt[A.i].y + Math.sin(a) * 90, 60, 105, 1.35); continue; }
      const L = Math.min(1, p.spd / 160) * 95, a = Math.random() * TAU, d = Math.random() * 55; sgStrike(p.x + Math.cos(p.mvA) * L + Math.cos(a) * d, p.y + Math.sin(p.mvA) * L + Math.sin(a) * d, 60, 105, 1.35);
    }
  } else if (A.k === 'line') { while (A.n < A.N && A.t > A.warn - 0.35 + A.n * 0.11) { const o = (A.n / (A.N - 1) - 0.5) * A.L; sgStrike(A.x + Math.cos(A.a) * o, A.y + Math.sin(A.a) * o, 54, 120, 0.35); A.n++; } }
  else if (A.t > A.warn && A.t < A.end) {
    const o = (A.t - A.warn) * A.v, x = A.bx = A.x + Math.cos(A.a) * o, y = A.by = A.y + Math.sin(A.a) * o; AU.loop('laser', 0.9, x, y); G.shake = Math.max(G.shake, sgNear({ x, y }, p, 500) ? 3 : 0);
    if (alive && !p.mech && d2(x, y, p.x, p.y) < (30 + p.r) ** 2) hurtPlayer(62 * dt * G.diff.dmg, true, x, y, "the warship's cutter beam");
    A.hit = (A.hit || 0) - dt; if (A.hit <= 0) { A.hit = 0.12; queryAliens(x, y, 60); const l = []; for (let i = 0; i < nearN; i++) { const a = G.aliens[NEAR[i]]; if (a.hp > 0 && d2(x, y, a.x, a.y) < (34 + a.r) ** 2) l.push(a); } G.ally = true; for (const a of l) damageAlien(a, 45, 0, 0, true); G.ally = false; }
    A.fire = (A.fire || 0) + dt; if (A.fire > 0.42) { A.fire = 0; G.fires.push({ x, y, r: 26, life: 4, max: 4, src: "the warship's cutter beam" }); decal(x, y, 24, '', 2); }
    if (Math.random() < dt * 40) sparkHit(x, y, rand(-1, 1), -1, 2, 'a');
  }
  if (A.t >= A.end) { D.atk = null; D.rest = SKY.REST[sgDi()] * (D.tg.run ? 0.6 : D.taken ? 1 : 1.6); }
}

/* ---------- the ship ---------- */
function sgShip(w, D, dt, p) {
  const S = D.sh; S.t += dt; const z = SKY.Z[Math.min(2, D.hits)]; let tx, ty, v = 90, ease = 0.8;
  if (S.mode === 'fall' || S.mode === 'wreck') return;
  if (S.mode === 'patrol') { const l = D.lt[0]; tx = l.x - D.s * 190; ty = l.y - 70; v = 105; if (D.loaded && !D.shot && !D.brk) { S.mode = 'pass'; S.t = 0; S.over = 0; AU.play('dropalarm'); msg('She is coming for the gun: man it', '#ff5a3c'); if (!D.hits) sgSay(D, 'pass', 'Varga: "Look at the size of her. Good. Hard to miss."'); } }
  else if (S.mode === 'pass') {
    const f = S.over / SKY.PASS; tx = D.x + D.s * (-300 + 560 * f); ty = D.y - 95 + Math.sin(S.t * 0.6) * (14 + D.hits * 16); v = S.over > 0 ? 70 : 420; ease = 1.5;
    if (S.over > 0 || Math.hypot(tx - S.x, ty - S.y) < 160) {
      S.over += dt; D.gunK -= dt;
      if (D.gunK <= 0 && !D.brk) { D.gunK = 3.1; const a = Math.random() * TAU, r = rand(70, 130), x = D.x + Math.cos(a) * r, y = D.y + Math.sin(a) * r; if (D.man || !sgNear(p, { x, y }, 90)) { sgStrike(x, y, 46, 60, 1.2); D.later = 1.2; } }
      if (S.over > SKY.PASS) { sgAway(D, 9); msg('She has pulled off. She will be back while the gun is loaded', '#ffd23c'); }
    }
  } else { tx = D.x + D.s * 1700; ty = D.y - 420; v = 210; if (S.t > S.away) { S.mode = 'patrol'; S.t = 0; const l = D.lt[0]; for (const q of D.lt) { q.x = S.x; q.y = S.y; q.tx = q.x; q.ty = q.y; } l.wait = 0; D.rest = Math.max(D.rest, 4); } }
  if (D.later > 0 && (D.later -= dt) <= 0) D.T.hurt(210 * (0.7 + sgDi() * 0.2)); // her shells on the gun: about nine of them kill it
  const dx = tx - S.x, dy = ty - S.y, d = Math.hypot(dx, dy) || 1, sp = Math.min(v, d * ease), k = 1 - Math.exp(-dt * 1.6); S.vx += (dx / d * sp - S.vx) * k; S.vy += (dy / d * sp - S.vy) * k;
  S.x += S.vx * dt; S.y += S.vy * dt; S.z += (z + Math.sin(D.t * 0.8) * 5 - S.z) * Math.min(1, dt * 0.7); S.roll = Math.sin(D.t * 0.55) * 0.012 + D.hits * 0.018 * D.s + (S.jolt = Math.max(0, (S.jolt || 0) - dt)) * Math.sin(D.t * 21) * 0.035;
  const near = clamp(1.4 - Math.hypot(S.x - p.x, S.y - p.y) / 900, 0, 1); if (near > 0.05 && !p.car && !(w.drill)) AU.loop('engine', 0.42 * near, S.x, S.y);
  sgSmoke(D, dt);
}
function sgAway(D, t) { D.sh.mode = 'away'; D.sh.t = 0; D.sh.away = t; D.atk = null; D.lock = 0; }
function sgSmoke(D, dt) {
  if (!inView(D.sh.x, D.sh.y + sgLift(D.sh.z), 500)) return;
  for (let k = 0; k < D.hits; k++) if (Math.random() < dt * (fxOn() ? 20 : 9)) { const e = sgSpot(D, k), y = e.y + sgLift(e.z), q = part(e.x + rand(-14, 14), y + rand(-8, 8), -D.s * rand(20, 60), -rand(14, 44), rand(1.4, 2.6), rand(10, 18), 'rgba(24,22,24,.5)', 0.985, 24); q.kind = 3; if (Math.random() < 0.4) { const f = part(e.x + rand(-10, 10), y + rand(-6, 6), -D.s * rand(10, 40), -rand(20, 60), rand(0.3, 0.6), rand(9, 15), '#ff8a3a', 0.96, -10); f.kind = 2; } }
}

/* ---------- aiming and firing ---------- */
function sgAim(D, dt, p, alive) {
  const S = D.sh, over = S.mode === 'pass', q = sgSpot(D, Math.min(2, D.hits)); let want = D.taken ? (D.st === 'war' && (over || D.man) ? Math.atan2(q.y + sgLift(q.z) / (V25.on ? 1 : 1) * 0.35 - D.y, q.x - D.x) : -Math.PI / 2 + Math.sin(D.t * 0.2) * 0.25) : 2.2;
  if (D.brk) want = D.aim; D.aim += clamp(angDiff(D.aim, want), -dt * 1.1, dt * 1.1);
  if (!D.man) { D.lock = Math.max(0, D.lock - dt); D.prev = mouse.down; return; }
  if (!alive || p.ragT > 0 || p.diveT > 0 || D.st !== 'war') { D.man = false; return; }
  const sx = D.x - Math.cos(D.aim) * (SKY.R + 14), sy = D.y - Math.sin(D.aim) * (SKY.R + 14) * 0.9; p.x += (sx - p.x) * Math.min(1, dt * 14); p.y += (sy - p.y) * Math.min(1, dt * 14); p.ang = D.aim; p.fireT = Math.max(p.fireT, 0.25); p.sprint = false;
  const [ex, ey] = sgScr(q.x, q.y, q.z), on = over && Math.hypot(S.x - D.x, S.y - D.y) < 760 && Math.abs(angDiff(D.aim, want)) < 0.3 && (D.botAim || Math.hypot(mouse.sx - ex, mouse.sy - ey) < SKY.AIM * SCALE); D.on = on;
  const b = D.lock; D.lock = clamp(D.lock + (on ? dt / SKY.LOCK : -dt * 0.7), 0, 1);
  if (b < 1 && D.lock >= 1) { AU.play('ready'); } else if (on && (b * 5 | 0) !== (D.lock * 5 | 0)) AU.play('tick');
  const click = mouse.down && !D.prev || D.botAim; D.prev = mouse.down;
  if (D.lock >= 1 && click) sgFire(D, p); else if (click && !D.botAim) AU.play('empty');
  D.botAim = false;
}
const sgScr = (x, y, z) => [w2sx(x), V25.on ? w2sy(y, z) : w2sy(y, 0) - z * DK.LZ * SCALE];
function sgFire(D, p) {
  D.loaded = false; D.lock = 0; D.kick = 1; const m = sgMuzzle(D); D.shot = { x: m.x, y: m.y, z: m.z, t: 0, T: 0.85, k: D.hits };
  AU.play('nuke', 0, D.x, D.y); AU.play('atgun', 0, D.x, D.y); G.shake = Math.max(G.shake, 20); G.flash = Math.max(G.flash || 0, 0.22); addLight(m.x, m.y + sgLift(m.z), 900, '255,210,150', 0.35, 1.4); D.boomT = 0.35;
  const y = m.y + sgLift(m.z); for (let i = 0; i < 34; i++) { const a = D.aim + rand(-0.4, 0.4), v = rand(60, 420), q = part(m.x, y, Math.cos(a) * v, Math.sin(a) * v * 0.7 - v * 0.4, rand(0.7, 1.8), rand(8, 18), 'rgba(190,180,166,.42)', 0.93, 34); q.kind = 3; }
  for (let i = 0; i < 30; i++) { const a = i / 30 * TAU, q = part(D.x + Math.cos(a) * 70, D.y + Math.sin(a) * 70, Math.cos(a) * 230, Math.sin(a) * 230, rand(0.6, 1.1), rand(9, 16), 'rgba(150,136,116,.4)', 0.94, 30); q.kind = 3; } // dust blown off the ground
  fx2Kind('b'); blastFx(m.x, y, 46); for (const a of G.aliens) if (a.hp > 0 && sgNear(a, D, 170) && !a.big) a.stun = Math.max(a.stun || 0, 1.2);
}
const sgMuzzle = D => { const l = 61.9 * SKY.GK, z = (V25.on ? groundZ(D.x, D.y) : 0) + 80.7 * SKY.GK; return { x: D.x + Math.cos(D.aim) * l, y: D.y + Math.sin(D.aim) * l, z }; };
function sgHit(D) {
  const S = D.sh, e = sgSpot(D, D.hits), y = e.y + sgLift(e.z); D.shot = null; D.hits++; D.atk = null; D.man = false; S.jolt = 1.4;
  fx2Kind('b'); blastFx(e.x, y, 130); for (const [t, r] of [[0.12, 70], [0.3, 90], [0.55, 60], [0.9, 80]]) D.sky.push({ t, dx: rand(-70, 70), dy: rand(-20, 24), r, k: D.hits - 1 });
  AU.play('bigboom', 0, S.x, S.y); AU.play('fracture'); G.stop = Math.max(G.stop || 0, 0.12); G.shake = Math.max(G.shake, 16); G.flash = Math.max(G.flash || 0, 0.35); addLight(e.x, y, 1100, '255,190,120', 0.8, 1.3);
  for (let i = 0; i < 26; i++) { const q = part(e.x, y, rand(-190, 190), rand(-120, 160), rand(1.2, 2.2), rand(4, 9), i % 4 ? '#3a3a38' : '#ff9a4a', 0.985); q.kind = 1; q.h = 20; q.vh = rand(60, 320); }
  G.cheer = 0; const p = G.player, L = lvlScale(G.level);
  if (D.hits === 1) { grantBonus('napalm2', 1); G.lives++; sgAway(D, SKY.AWAY); msg('HIT! One engine gone. She is dropping troops on the gun', '#7dff8a'); sgDrop(D, 380, sgFew(5 + L * 0.2)); storyLine('Oath Actual: "Confirmed hit. She is changing guns. Expect whole lines of fire now."'); }
  else if (D.hits === 2) { grantBonus('napalm2', 1); G.lives++; sgAway(D, SKY.AWAY); msg('HIT! She is losing height. More troops on the way', '#7dff8a'); sgDrop(D, 380, sgFew(5 + L * 0.2)); sgSentry(D); D.drop2 = 8; storyLine('Varga: "One left! She has lit the cutter. Do not stand on anything that glows."'); }
  else sgFall(D);
}

/* ---------- the end ---------- */
function sgFall(D) {
  const S = D.sh; D.st = 'fall'; D.fallT = 0; D.T.dead = true; S.mode = 'fall'; S.x0 = S.x; S.y0 = S.y; S.z0 = S.z; S.vx0 = S.vx; D.lt.forEach(l => { l.on = false; l.c = 0; }); D.stage = 0;
  msg('THIRD ENGINE GONE. She is coming down: get off the red path!', '#ff5a3c'); AU.play('siren'); AU.play('dropalarm'); storyLine('Varga: "TIMBER!"');
}
function sgFallStep(w, D, dt, p, alive) {
  const S = D.sh, C = D.cr, b = D.fallT; D.fallT += dt; const t = D.fallT, gz = groundZ(C.x, C.y), s = D.s;
  const at = q => b < q && t >= q;
  if (t < SKY.FALL) { // Hermite: from where she is, arriving along her own heading, falling faster and faster
    const f = t / SKY.FALL, f2 = f * f, f3 = f2 * f, h1 = 2 * f3 - 3 * f2 + 1, h2 = f3 - 2 * f2 + f, h3 = -2 * f3 + 3 * f2, h4 = f3 - f2, v = 330 * SKY.FALL;
    S.x = h1 * S.x0 + h2 * S.vx0 * SKY.FALL + h3 * C.x + h4 * v * s; S.y = h1 * S.y0 + h3 * C.y; S.z = lerp(S.z0, gz, f * f * (0.35 + 0.65 * f)); S.roll = s * (0.036 + f * f * 0.16) + Math.sin(t * 13) * 0.012 * (1 - f);
    if (Math.random() < dt * 7) { const k = rand(-1, 1); D.sky.push({ t: 0, dx: k * 220, dy: rand(-30, 60), r: rand(40, 90), k: -1 }); }
    G.shake = Math.max(G.shake, 1 + f * f * 9 * clamp(1.5 - Math.hypot(S.x - p.x, S.y - p.y) / 900, 0.15, 1)); AU.loop('engine', 0.8, S.x, S.y); AU.tune('engine', 1 - f * 0.9);
    if (at(SKY.FALL - 1.6)) AU.play('whistle', 0, C.x, C.y);
  } else {
    const f = clamp((t - SKY.FALL) / SKY.SLIDE, 0, 1), e = 1 - (1 - f) ** 2.2; S.x = lerp(C.x, C.x1, e); S.y = C.y; S.z = gz; S.roll = s * 0.196 * (1 - f) + Math.sin(t * 31) * 0.01 * (1 - f);
    if (at(SKY.FALL)) { G.shake = Math.max(G.shake, 34); G.stop = Math.max(G.stop || 0, 0.16); G.flash = Math.max(G.flash || 0, 0.6); AU.play('nuke', 0, S.x, S.y); AU.play('crash', 1, S.x, S.y); AU.muffle(1.4); addLight(S.x, S.y, 1500, '255,170,90', 1.2, 1.5); sgCrush(w, D, S.x, true); D.plough = 0; }
    D.plough = (D.plough || 0) - Math.abs(C.x1 - C.x) * dt; // earth thrown up in front of the bow, blasts under the keel
    if (f < 1) { G.shake = Math.max(G.shake, 20 * (1 - f) + 5); for (let i = 0; i < (fxOn() ? 4 : 2); i++) { const q = part(S.x + s * rand(120, 330), S.y + rand(-90, 120), s * rand(40, 260), rand(-190, 190), rand(0.9, 1.8), rand(2.5, 5.5), G.world.pal.pebble || '#5a4a3a', 0.985); q.kind = 1; q.h = 4; q.vh = rand(160, 460); const d = part(S.x + s * rand(-200, 320), S.y + rand(-60, 130), rand(-60, 60), -rand(20, 80), rand(1.6, 3), rand(18, 34), 'rgba(96,84,70,.5)', 0.975, 40); d.kind = 3; }
      if ((b * 5 | 0) !== (t * 5 | 0)) { const x = S.x + rand(-260, 260), y = S.y + rand(-50, 110); fx2Kind('c'); blastFx(x, y, rand(60, 110)); AU.play('bigboom', 0, x, y); sgCrush(w, D, S.x); decal(x, y, 60, '', 4); } }
    else if (S.mode !== 'wreck') sgDown(w, D);
  }
}
function sgCrush(w, D, x, all) { // whatever stands under the hull
  const p = G.player, y = D.cr.y, inb = (o, m) => Math.abs(o.x - x) < 330 + m && Math.abs(o.y - y) < 105 + m;
  const l = G.aliens.filter(a => a.hp > 0 && inb(a, a.r)); G.ally = true; for (const a of l) damageAlien(a, 5000, D.s * 300, 0, false); G.ally = false;
  if (!p.dead && p.dropT <= 0 && G.result == null && inb(p, 0)) { G.lastHit = 'the falling warship'; hurtPlayer(999, false, x, y, 'the falling warship'); if (!p.dead) killPlayer(); }
}
function sgDown(w, D) {
  const S = D.sh, C = D.cr, p = G.player; S.mode = 'wreck'; S.x = C.x1; S.y = C.y1; S.roll = 0; D.st = 'done'; D.doneT = 0;
  sgCrush(w, D, S.x); fx2Kind('b'); blastFx(S.x - D.s * 60, S.y, 200); G.booms.push({ x: S.x, y: S.y, r: 460, t: 0, max: 1.3 }); AU.play('nuke', 0, S.x, S.y); G.shake = Math.max(G.shake, 26); addLight(S.x, S.y, 1800, '255,190,120', 1.2, 1.5);
  if (!p.dead && inbox(p, S)) { p.y = S.y + 118; } // never left inside the hull
  for (const [k, dy, rare] of [[-2.2, 118, 0], [-1.1, 134, 1], [0, 122, 0], [1.1, 138, 1], [2.1, 116, 0], [-0.5, 156, 0]]) { const q = missionSpot(w, S.x + k * 120, S.y + dy, 12); w.samples.push({ x: q.x, y: q.y, rare: !!rare, taken: false }); }
  for (let k = 0; k < 4; k++) G.fires.push({ x: S.x + rand(-260, 260), y: S.y + rand(-96, -60), r: 30, life: 14, max: 14 });
  for (const a of G.aliens) { a.siege = null; if (a.hp > 0 && !a.big && !a.colo) a.stun = Math.max(a.stun || 0, 2.5); }
  if (G.phase === 'obj') grantBonus('nuke', 1); msg('WARSHIP DOWN! Samples round the wreck', '#ffb21e'); AU.play('sting');
  storyLine('Oath Actual: "Sky is clear. That ship had a budget line of its own. Had."'); checkObjectives();
}
const inbox = (p, S) => Math.abs(p.x - S.x) < 300 && Math.abs(p.y - S.y) < 90;

/* ---------- every frame ---------- */
function sgUpdate(w, dt, alive) {
  const D = w.skygun, p = G.player; if (G.tut || !D.T) return;
  D.t += dt; D.flash = Math.max(0, D.flash - dt); D.kick = Math.max(0, D.kick - dt * 1.6); D.boomT = Math.max(0, (D.boomT || 0) - dt);
  { const vx = (p.x - (D.px == null ? p.x : D.px)) / Math.max(dt, 1e-3), vy = (p.y - (D.py == null ? p.y : D.py)) / Math.max(dt, 1e-3), v = Math.hypot(vx, vy); p.spd = v > 900 ? 0 : v; if (v > 30 && v < 900) p.mvA = Math.atan2(vy, vx); if (p.mvA == null) p.mvA = 0; D.px = p.x; D.py = p.y; }
  for (let i = D.sky.length - 1; i >= 0; i--) { const q = D.sky[i]; if ((q.t -= dt) > 0) continue; D.sky.splice(i, 1); const e = q.k >= 0 ? sgSpot(D, q.k) : { x: D.sh.x, y: D.sh.y + 30, z: D.sh.z + 50 }; if (inView(e.x, e.y + sgLift(e.z), 300)) { blastFx(e.x + q.dx, e.y + q.dy + sgLift(e.z), q.r); AU.play('boom', 0, e.x, e.y); } }
  if (D.st === 'fall') { sgFallStep(w, D, dt, p, alive); return; }
  if (D.st === 'done') { D.doneT += dt; const S = D.sh; if (D.doneT < 90 && Math.random() < dt * 7 && inView(S.x, S.y, 420)) { const k = (Math.random() * 3) | 0, q = part(S.x + [-190, 20, 200][k] + rand(-20, 20), S.y + sgUp(S, 60), rand(-6, 12), -rand(26, 46), rand(2, 3.2), rand(12, 20), 'rgba(26,24,26,.5)', 0.985, 24); q.kind = 3; } return; }
  sgJob(D, dt, p, alive); sgLight(w, D, dt, p, alive); sgAtk(D, dt, p, alive); sgShip(w, D, dt, p); sgAim(D, dt, p, alive);
  if (D.shot) { D.shot.t += dt; if (D.shot.t >= D.shot.T) sgHit(D); }
  if (!D.seen && D.t > 3) { D.seen = true; msg('Warship overhead: stay out of its searchlight', '#ffb21e'); storyLine('Oath Actual: "That is the Final Notice, a Tithe warship. The old sky gun can reach her. Nothing we carry can."'); }
  if (!D.told.gunSee && alive && sgNear(D, p, 620)) { D.told.gunSee = 1; if (!D.taken) msg('Sky gun ahead: clear its crew, then start it up', '#7fe0ff'); }
  if (D.st === 'prep') {
    const P = D.pw; if (!P.on && P.left > 0) { const b = P.left; P.left -= dt; if (Math.ceil(b) !== Math.ceil(P.left) && P.left < 6) AU.play('tick'); if (P.left <= 0) { for (const q of P.br) q.up = false; AU.play('shielddown', 0, P.x, P.y); msg('The breakers tripped: start again', '#ff9a6a'); } }
    const T = D.tg; if (T.run) {
      const inn = alive && sgNear(T, p, SKY.HOLD), b = T.prog; if (inn) T.prog += dt / SKY.FIX; else if (!alive) T.prog = Math.max(0, T.prog - dt / 60); T.held = inn;
      if ((b * 6 | 0) !== (T.prog * 6 | 0)) AU.play('beep', 0, T.x, T.y);
      if (T.prog >= 1) { T.run = false; T.on = T.done = true; AU.play('sting'); msg('Fix on the warship: the gun can see her', '#7dff8a'); sgPay(D, p); sgCheck(D); }
    }
  } else {
    if (D.drop2 > 0 && (D.drop2 -= dt) <= 0) sgDrop(D, 400, sgFew(4.5));
    if ((D.pullT -= dt) <= 0) { D.pullT = 1; if (!D.brk) siegePull(D.T, 640, 4 + D.hits); }
    for (const c of D.shells) { c.cool = Math.max(0, c.cool - dt); if (!c.carried) continue; c.x = p.x; c.y = p.y;
      if (alive && !D.loaded && !D.brk && sgNear(D, p, SKY.R + 40)) { c.carried = false; c.used = true; D.loaded = true; AU.play('tubedrop', 0, D.x, D.y); AU.play('sinkin', 0, D.x, D.y); msg('Loaded', '#7dff8a'); G.shake = Math.max(G.shake, 3); } }
  }
}

/* ---------- text: cards, maps, briefing ---------- */
function sgIcons() { if (typeof OBJ_ICON !== 'undefined' && !OBJ_ICON.skygun) OBJ_ICON.skygun = '<path d="M27 5l7 4-13 23-7-4zM9 34h26l5 9H4zM30 15l8-3 6 3-8 4z"/><path class="h" d="M14 28l7 4-2 4h-8z"/>'; }
function sgNow(D) {
  const L = [];
  if (D.st === 'prep') { if (!D.taken) return sgNear(D, G.player, 420) ? (sgHeld(D) ? 'Clear the crew off the gun' : 'Start the gun up · E') : 'Take the gun back'; if (!D.pw.on) L.push('power'); if (!D.tg.on) L.push('a fix on the ship'); return 'The gun needs ' + L.join(' and '); }
  if (D.st === 'fall') return 'Get off the red path';
  if (D.brk) return 'Knocked out · repair it, E'; if (D.shot) return 'Shell away…';
  if (D.man) return D.lock >= 1 ? 'Locked · FIRE' : D.sh.mode === 'pass' ? 'Hold the sight on the marked engine' : 'She is on her way';
  if (D.loaded) return 'Loaded · man the gun, E'; if (carrying() && D.shells.includes(carrying())) return 'Carry the shell to the gun';
  return 'Fetch a shell from the magazine';
}
function sgCards(w, card, pips) {
  const D = w.skygun; if (D.st === 'done') return card('o ok', 'SKY HAMMER', '✔');
  let h = card('o', 'SKY HAMMER', D.st === 'prep' ? sgDone3(D) + '/3' : pips ? pips(D.hits, 3) : D.hits + '/3', sgNow(D));
  if (D.st === 'prep') {
    const P = D.pw, T = D.tg; if (P.left > 0) h += card('o sub act', 'BREAKERS', P.br.filter(q => q.up).length + '/3', 'They trip in ' + Math.ceil(P.left) + ' s', P.left / SKY.TRIP[sgDi()]);
    if (T.run) h += card('o sub' + (T.held ? '' : ' act'), 'TRACKING', Math.floor(T.prog * 100) + '%', T.held ? 'Stay in the ring' : 'Paused · get back in the ring', T.prog);
  } else if (D.st === 'war') h += card('o sub' + (D.brk || D.T.hp < D.T.max * 0.35 ? ' act' : ''), 'GUN ARMOUR', D.brk ? 'DOWN' : Math.ceil(D.T.hp / D.T.max * 100) + '%', D.brk ? 'E beside it' : D.sh.mode === 'pass' ? 'She is firing at it' : '', D.T.hp / D.T.max);
  return h;
}
const sgDone3 = D => D.taken + D.pw.on + D.tg.on;
function sgPoints(w, out) {
  const D = w.skygun, p = G.player; if (D.st === 'done' || !D.T) return;
  if (D.st === 'fall') { out.push([D.cr.x1, D.cr.y1, '#ff4a2a', 'IMPACT ' + Math.max(0, Math.ceil(SKY.FALL - D.fallT)), 1, 'sky']); return; }
  const c = carrying(), mine = D.shells.includes(c);
  out.push([D.x, D.y, D.brk ? '#ff4a2a' : '#7fe0ff', D.brk ? 'GUN DOWN' : mine ? 'LOAD THE GUN' : D.loaded ? 'MAN THE GUN' : 'SKY GUN', D.st === 'war' || !D.taken ? 3 : 2, 'sky']);
  if (D.st === 'prep') { if (!D.pw.on) out.push([D.pw.x, D.pw.y, '#ffd23c', 'REACTOR', 2, 'sky']); if (!D.tg.on) out.push([D.tg.x, D.tg.y, '#ffd23c', 'TRACKING DISH', 2, 'sky']); }
  else if (!D.loaded && !D.shot && !mine && !D.brk) { let b = null, bd = 1e18; for (const q of D.shells) if (!q.used) { const d = d2(q.x, q.y, p.x, p.y); if (d < bd) { bd = d; b = q; } } if (b) out.push([b.x, b.y, '#ffb24a', 'SHELL', 3, 'sky']); }
  for (const l of D.lt) if (l.on && sgNear(l, p, 700) && !inView(l.x, l.y, 0)) out.push([l.x, l.y, '#fff2c0', 'SEARCHLIGHT', 1, 'sky']);
}
function sgMini(w, c, k, pulse, ox = 0, oy = 0) {
  const D = w.skygun; if (!D.T) return; c.save(); const S = D.sh;
  if (D.st !== 'done') for (const l of D.lt) if (l.on) { c.fillStyle = D.atk ? 'rgba(255,80,50,.5)' : 'rgba(255,240,190,.42)'; c.beginPath(); c.arc(ox + l.x * k, oy + l.y * k, Math.max(3, SKY.LR * k), 0, TAU); c.fill(); }
  if (D.st === 'fall') { c.strokeStyle = 'rgba(255,70,40,' + (0.5 + 0.5 * pulse) + ')'; c.lineWidth = Math.max(4, 200 * k); c.globalAlpha = 0.6; c.beginPath(); c.moveTo(ox + (D.cr.x - D.s * 320) * k, oy + D.cr.y * k); c.lineTo(ox + (D.cr.x1 + D.s * 330) * k, oy + D.cr.y * k); c.stroke(); c.globalAlpha = 1; }
  c.fillStyle = S.mode === 'wreck' ? '#6a6660' : 'rgba(255,90,60,.9)'; const x = ox + S.x * k, y = oy + S.y * k, l = Math.max(7, 310 * k), h = Math.max(2.2, 90 * k), s = D.s; c.beginPath(); c.moveTo(x + s * l, y); c.lineTo(x + s * l * 0.4, y - h); c.lineTo(x - s * l, y - h * 0.8); c.lineTo(x - s * l, y + h * 0.8); c.lineTo(x + s * l * 0.4, y + h); c.fill();
  c.restore();
}

/* ===================== drawing ===================== */
const SGA = { art: null, key: '', L: 660 };
const SG_OL = [104, 110, 88], SG_DK = [60, 64, 60], SG_YL = [206, 160, 44], SG_RD = [150, 48, 36], SG_GN = [84, 90, 96];
function sgCanvas(w, h, ax, ay, K, fn) { const k = DK.K; DK.K = K; const c = dkCanvas(w, h, ax, ay, fn); DK.K = k; return c; }
/* a solid with the top outline pts (seen from above, clockwise on screen) between z0 and z1: the faces that look south, then the top */
function sgPrism(g, pts, z0, z1, col, o = {}) {
  const n = pts.length, F = [];
  for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; if (ny > 0.01) F.push([a, b, nx, ny, (a[1] + b[1]) / 2]); }
  F.sort((p, q) => p[4] - q[4]);
  for (const [a, b, nx, ny] of F) {
    const q = [dkP(a[0], a[1], z1), dkP(b[0], b[1], z1), dkP(b[0], b[1], z0), dkP(a[0], a[1], z0)], y = Math.min(q[0][1], q[1][1]), gr = g.createLinearGradient(0, y, 0, Math.max(q[2][1], q[3][1]));
    gr.addColorStop(0, dkShade(col, [nx, ny, 0], 1.15)); gr.addColorStop(0.75, dkShade(col, [nx, ny, 0], 0.72)); gr.addColorStop(1, dkShade(col, [nx, ny, 0], 0.45)); g.fillStyle = gr; dkQuad(g, q); g.fill();
    if (o.panel) { const L = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), m = Math.round(L / o.panel); for (let i = 1; i < m; i++) { const f = i / m, X = lerp(q[0][0], q[1][0], f), Y = lerp(q[0][1], q[1][1], f), Y2 = lerp(q[3][1], q[2][1], f); g.strokeStyle = 'rgba(0,0,0,.32)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(X, Y); g.lineTo(X, Y2); g.stroke(); g.strokeStyle = 'rgba(255,250,230,.1)'; g.beginPath(); g.moveTo(X + 0.9, Y); g.lineTo(X + 0.9, Y2); g.stroke(); } }
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(...q[3]); g.lineTo(...q[2]); g.stroke();
  }
  const T = pts.map(p => dkP(p[0], p[1], z1)), y0 = Math.min(...T.map(p => p[1])), y1 = Math.max(...T.map(p => p[1])), x0 = Math.min(...T.map(p => p[0])), x1 = Math.max(...T.map(p => p[0])), gt = g.createLinearGradient(x0, y0, x0 + (x1 - x0) * 0.6, y1);
  gt.addColorStop(0, dkShade(col, [0, 0, 1], 1.16)); gt.addColorStop(1, dkShade(col, [0, 0, 1], 0.82)); g.fillStyle = gt; dkQuad(g, T); g.fill();
  if (o.grid) { g.save(); dkQuad(g, T); g.clip(); for (const [d, a] of [[0, 'rgba(0,0,0,.3)'], [0.9, 'rgba(255,250,230,.1)']]) { g.strokeStyle = a; g.lineWidth = 0.9; g.beginPath(); for (let x = x0 + o.grid; x < x1; x += o.grid) { const j = ((x * 7) % 13 - 6) * 1.3; g.moveTo(x + d + j, y0); g.lineTo(x + d + j, y1); } for (let y = y0 + o.grid * 0.6; y < y1; y += o.grid * 0.6) { g.moveTo(x0, y + d); g.lineTo(x1, y + d); } g.stroke(); } if (o.top) o.top(g); g.restore(); }
  g.strokeStyle = 'rgba(255,248,226,.42)'; g.lineWidth = 1.1; for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], ny = -(b[0] - a[0]); g.globalAlpha = ny > 0 ? 1 : 0.45; g.beginPath(); g.moveTo(...T[i]); g.lineTo(...T[(i + 1) % n]); g.stroke(); } g.globalAlpha = 1;
}
const sgStripe = (g, x0, x1, y, z, h) => { const a = dkP(x0, y, z), hh = h * DK.LZ; g.save(); g.beginPath(); g.rect(a[0], a[1], x1 - x0, hh); g.clip(); g.fillStyle = '#1a1b1b'; g.fillRect(a[0], a[1], x1 - x0, hh); g.fillStyle = '#c99c2c'; for (let x = x0 - hh; x < x1; x += 13) { g.beginPath(); g.moveTo(x, a[1] + hh); g.lineTo(x + hh, a[1]); g.lineTo(x + hh + 6.5, a[1]); g.lineTo(x + 6.5, a[1] + hh); g.fill(); } g.restore(); };
/* one lift engine: a drum with a yellow lip, dark well and fan blades; dead = burst open */
function sgFan(g, x, y, r, z0, z1, dead) {
  dkCyl(g, x, y, r, z0, z1, dead ? [46, 44, 42] : SG_GN, { bands: [z0 + (z1 - z0) * 0.3, z0 + (z1 - z0) * 0.62], hole: 1 }); const t = dkP(x, y, z1)[1], k = DK.KY;
  g.lineWidth = r * 0.17; g.strokeStyle = dead ? '#3a3028' : '#8e6c1c'; g.beginPath(); g.ellipse(x, t, r * 0.94, r * 0.94 * k, 0, 0, TAU); g.stroke(); if (!dead) { g.lineWidth = r * 0.08; g.strokeStyle = '#f0c850'; g.beginPath(); g.ellipse(x, t - r * 0.03, r * 0.95, r * 0.95 * k, 0, Math.PI * 0.8, Math.PI * 1.75); g.stroke(); }
  for (let i = 0; i < 7; i++) { if (dead && i % 3 === 1) continue; const a = i / 7 * TAU + 0.3; g.fillStyle = i % 2 ? '#2f3234' : '#3c4042'; g.beginPath(); g.moveTo(x, t); g.lineTo(x + Math.cos(a) * r * 0.82, t + Math.sin(a) * r * 0.82 * k); g.lineTo(x + Math.cos(a + 0.36) * r * 0.82, t + Math.sin(a + 0.36) * r * 0.82 * k); g.fill(); }
  g.fillStyle = '#16181a'; g.beginPath(); g.ellipse(x, t, r * 0.2, r * 0.2 * k, 0, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.ellipse(x - r * 0.05, t - r * 0.05, r * 0.09, r * 0.07, 0, 0, TAU); g.fill();
}
/* the warship. s = which way the bow points, dead = the wreck */
function sgHull(g, s, dead) {
  const X = l => (s > 0 ? l : l.map(p => [-p[0], p[1]]).reverse()), P = (pts, z0, z1, c, o) => sgPrism(g, X(pts), z0, z1, dead ? c.map(v => v * 0.62) : c, o), B = (x0, y0, z0, x1, y1, z1, c, o) => dkBox(g, Math.min(x0 * s, x1 * s), y0, z0, Math.max(x0 * s, x1 * s), y1, z1, dead ? c.map(v => v * 0.6) : c, o), rnd = mulberry32(777);
  const sym = l => l.concat(l.slice().reverse().map(p => [p[0], -p[1]])).reverse(); // half outline (south side, bow to stern) -> the whole one, clockwise
  for (const e of SKY.ENG) { P([[e[0] - 16, -100], [e[0] + 16, -100], [e[0] + 16, -60], [e[0] - 16, -60]], 30, 44, SG_DK); sgFan(g, e[0] * s, -e[1], 40, 6, 62, dead); }
  P(sym([[258, 22], [170, 62], [-250, 66], [-286, 40]]), -26, 24, SG_DK, { panel: 26 }); // keel
  const w0 = dkP(0, 66, 4)[1]; if (!dead) for (let x = -236; x < 160; x += 14) if (rnd() < 0.62) { g.fillStyle = rnd() < 0.2 ? '#ff7a4a' : '#ffd890'; g.globalAlpha = 0.55 + rnd() * 0.45; g.fillRect(x * s, w0, 6, 3); } g.globalAlpha = 1;
  P(sym([[322, 12], [262, 56], [150, 90], [-262, 90], [-304, 60]]), 24, 66, SG_OL, { panel: 34, grid: 44, top: g => { // deck paint and dirt
    const q = (x, y) => dkP(x * s, y, 66); g.fillStyle = 'rgba(28,30,30,.8)'; dkQuad(g, [q(-96, -58), q(126, -58), q(126, 58), q(-96, 58)]); g.fill(); g.strokeStyle = '#b98f2c'; g.lineWidth = 3; g.stroke(); g.lineWidth = 1.6; g.setLineDash([9, 7]); for (const x of [-42, 70]) { const c = q(x, 0); g.beginPath(); g.ellipse(c[0], c[1], 44, 44 * DK.KY, 0, 0, TAU); g.stroke(); } g.setLineDash([]);
    for (const y of [-74, 74]) { g.fillStyle = 'rgba(160,46,32,.75)'; dkQuad(g, [q(40, y - 6), q(140, y - 6), q(140, y + 6), q(40, y + 6)]); g.fill(); } } });
  sgStripe(g, s > 0 ? 154 : -262, s > 0 ? 262 : -154, 74, 40, 0); // nothing on the bevel: the bow stays clean
  sgStripe(g, s > 0 ? -262 : -150, s > 0 ? 150 : 262, 90.2, 33, 9);
  if (!dead) for (let x = -250; x < 146; x += 11) if (rnd() < 0.5) { const q = dkP(x * s, 90.2, 56); g.fillStyle = '#ffdc9a'; g.globalAlpha = 0.5 + rnd() * 0.5; g.fillRect(q[0], q[1], 5, 2.6); } g.globalAlpha = 1;
  { const q = dkP(-34 * s, 90.4, 56); g.fillStyle = 'rgba(232,224,196,' + (dead ? 0.45 : 0.9) + ')'; g.font = '800 ' + (34 * DK.LZ) + 'px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.fillText('FINAL', s > 0 ? -112 : -77, q[1] + 22 * DK.LZ); g.fillText('NOTICE', s > 0 ? 77 : 112, q[1] + 22 * DK.LZ); }
  P(sym([[268, 9], [236, 34], [168, 48], [150, 30]]), 66, 84, SG_GN, { grid: 26 }); // bow armour
  for (const y of [-26, 26]) { B(172, y - 9, 84, 208, y + 9, 100, SG_DK); dkBeams(g, [[206 * s, y - 4, 93, 262 * s, y - 4, 96, 5, [70, 74, 76]], [206 * s, y + 4, 93, 262 * s, y + 4, 96, 5, [70, 74, 76]]]); } // bow guns
  P(sym([[-112, 34], [-126, 56], [-272, 56], [-286, 40]]), 66, 104, SG_OL, { panel: 22, grid: 30 }); // castle
  P(sym([[-150, 22], [-164, 38], [-250, 38], [-262, 24]]), 104, 142, SG_GN, { panel: 18, grid: 24 });
  { const q0 = dkP(-160 * s, 38.3, 134), q1 = dkP(-252 * s, 38.3, 134), x = Math.min(q0[0], q1[0]); g.fillStyle = dead ? '#0c0d0e' : '#ff9a4a'; g.fillRect(x + 4, q0[1], 84, 8 * DK.LZ); g.fillStyle = 'rgba(20,14,10,.75)'; for (let i = 1; i < 9; i++) g.fillRect(x + 4 + i * 9.3, q0[1], 1.6, 8 * DK.LZ); }
  B(-236, -16, 142, -196, 14, 162, SG_DK, { vent: [-228 * s - (s < 0 ? 24 : 0), 158, 24, 5] }); dkCyl(g, -178 * s, 0, 12, 142, 154, SG_GN, {});
  dkBeams(g, [[-216 * s, -4, 162, -216 * s, -4, dead ? 176 : 232, 3.4, [120, 122, 118]], [-216 * s, -4, 200, -190 * s, -4, 200, 2, [120, 122, 118]], [-240 * s, 8, 142, -248 * s, 8, dead ? 150 : 196, 2.2, [120, 122, 118]]]);
  for (const [x, y] of [[-286, -34], [-286, 0], [-286, 34]]) dkDrum(g, Math.min(x * s, x * s - 26 * s), Math.max(x * s, x * s - 26 * s), y, 44, 15, SG_GN, { bands: [x * s - 13 * s] });
  for (const e of SKY.ENG) { P([[e[0] - 18, 62], [e[0] + 18, 62], [e[0] + 18, 104], [e[0] - 18, 104]], 30, 46, SG_RD); sgFan(g, e[0] * s, e[1], 44, -6, 62, dead); }
  g.save(); g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 26; i++) { const x = (rnd() * 600 - 300), y = dkP(0, rnd() * 180 - 90, rnd() * 100)[1], r = 12 + rnd() * 46, d = g.createRadialGradient(x, y, 0, x, y, r); d.addColorStop(0, 'rgba(12,10,8,' + (dead ? 0.55 : 0.22) + ')'); d.addColorStop(1, 'rgba(12,10,8,0)'); g.fillStyle = d; g.fillRect(x - r, y - r, r * 2, r * 2); } g.restore();
}
function sgBake(w) {
  const D = w.skygun, key = D.s + '|' + w.pal.deco; if (SGA.art && SGA.key === key) return SGA.art; SGA.key = key;
  const A = SGA.art = {}, top = 262 * DK.LZ + 170 * DK.KY, H = top + 170 * DK.KY + 40 * DK.LZ, rnd = mulberry32(4242), W = SGA.L + 40, s = D.s;
  const hull = dead => sgCanvas(W, H, W / 2, top, 2, g => { sgHull(g, s, dead); dkGrime(g, { w: W, h: H, ax: W / 2, ay: top }, rnd, 2600); });
  A.ship = hull(false);
  { // the wreck: the hull broken in two, sunk into the earth it threw up
    const d = hull(true), q = d.dk, gz = dkP(0, 0, 14)[1], G2 = w.pal.ground || '#5a5046'; A.wreck = sgCanvas(W, H, W / 2, top, 2, g => {
      const part2 = (x0, x1, rot, dx, dy) => { g.save(); g.translate(dx, dy); g.rotate(rot); g.beginPath(); g.moveTo(x0, -q.ay); g.lineTo(x1, -q.ay); for (let i = 0; i <= 12; i++) g.lineTo(x1 + (Math.abs(x1) < 200 ? (i % 2 ? 9 : -7) : 0), -q.ay + (q.h * i) / 12); for (let i = 12; i >= 0; i--) g.lineTo(x0 + (Math.abs(x0) < 200 ? (i % 2 ? 9 : -7) : 0), -q.ay + (q.h * i) / 12); g.clip(); g.drawImage(d, -q.ax, -q.ay, q.w, q.h); g.restore(); };
      const cut = -76 * s; g.fillStyle = '#0d0b0a'; g.beginPath(); g.ellipse(cut, gz - 14, 34, 62 * DK.KY + 26 * DK.LZ, 0, 0, TAU); g.fill();
      for (let i = 0; i < 26; i++) { g.strokeStyle = i % 3 ? '#2c2a28' : '#5a4a3a'; g.lineWidth = 1.5 + rnd() * 2.5; g.beginPath(); const x = cut + rnd() * 60 - 30, y = gz - 60 + rnd() * 80; g.moveTo(x, y); g.lineTo(x + rnd() * 50 - 25, y + rnd() * 24 - 12); g.stroke(); }
      part2(-W / 2, cut - 13, 0.075, 0, 12); part2(cut + 13, W / 2, -0.085, 0, 10);
      const gl = g.createRadialGradient(cut, gz - 10, 0, cut, gz - 10, 60); gl.addColorStop(0, 'rgba(255,130,50,.8)'); gl.addColorStop(1, 'rgba(255,60,20,0)'); g.globalCompositeOperation = 'source-atop'; g.fillStyle = gl; g.fillRect(cut - 60, gz - 70, 120, 120); g.globalCompositeOperation = 'source-over';
      // earth banked up against the near side
      const c = hexRgb(G2); for (let i = 0; i < 760; i++) { const x = (rnd() * 2 - 1) * 326, e = Math.sqrt(Math.max(0, 1 - (x / 334) ** 2)), hp = i / 760, y = dkP(0, (112 + hp * 58) * e, 0)[1] - rnd() * 16, r = 2 + rnd() * rnd() * 17, v = 0.7 + rnd() * 0.6; g.fillStyle = 'rgb(' + c.map(q => q * v * 0.8 | 0) + ')'; g.beginPath(); g.ellipse(x, y, r, r * 0.62, rnd() * 3, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,236,205,.16)'; g.beginPath(); g.ellipse(x - r * 0.2, y - r * 0.2, r * 0.6, r * 0.3, 0, 0, TAU); g.fill(); }
    });
  }
  const X = l => (s > 0 ? l : l.map(p => [-p[0], p[1]])), blob = (blur, fn) => { const c = sgCanvas(860, 420, 430, 210, 0.5, () => {}), g = c.getContext('2d'); g.setTransform(0.5, 0, 0, 0.5, 215, 105); g.filter = 'blur(' + blur + 'px)'; g.fillStyle = '#000'; fn(g); return c; };
  A.sh = blob(5, g => { g.beginPath(); for (const p of X([[322, 0], [262, 56], [150, 92], [-262, 92], [-310, 50], [-310, -50], [-262, -92], [150, -92], [262, -56]])) g.lineTo(p[0], p[1]); g.fill(); for (const e of SKY.ENG) for (const y of [-1, 1]) { g.beginPath(); g.arc(e[0] * s, e[1] * y, 46, 0, TAU); g.fill(); } });
  A.reactor = dkCanvas(150, 190, 75, 130, g => {
    dkBox(g, -56, -42, 0, 56, 42, 8, [64, 68, 70], { panel: 14 }); dkHazard(g, -56, 56, 42.05, 2, 7.5);
    for (const [x, y] of [[-42, -26], [42, -26]]) dkCyl(g, x, y, 11, 8, 66, SG_GN, { bands: [22, 36, 50] });
    dkCyl(g, 0, -4, 28, 8, 30, [82, 88, 92], { bands: [16, 23] }); dkCyl(g, 0, -4, 21, 30, 76, [58, 96, 104], { bands: [38, 46, 54, 62, 70] }); dkCyl(g, 0, -4, 25, 76, 86, SG_GN, {}); dkCyl(g, 0, -4, 9, 86, 104, [60, 64, 66], { hole: 1 });
    dkBeams(g, [[-42, -26, 58, -20, -10, 70, 4.4, [96, 100, 104]], [42, -26, 58, 20, -10, 70, 4.4, [96, 100, 104]], [-30, 14, 12, -48, 30, 12, 4, [120, 74, 40]], [30, 14, 12, 48, 30, 12, 4, [120, 74, 40]]]);
    dkBox(g, -20, 24, 8, 20, 38, 32, [118, 72, 38], { vent: [-15, 28, 13, 5] }); { const q = dkP(2, 38.1, 27); g.fillStyle = '#0c1a20'; g.fillRect(q[0], q[1], 14, 13 * DK.LZ); }
    dkGrime(g, { w: 150, h: 190, ax: 75, ay: 130 }, rnd, 620);
  });
  A.br = dkCanvas(44, 70, 22, 54, g => { dkBox(g, -12, -8, 0, 12, 8, 4, [70, 72, 72]); dkBox(g, -9.5, -6, 4, 9.5, 6, 37, SG_YL.map(v => v * 0.9), {}); { const q = dkP(-7, 6.1, 33); g.fillStyle = '#1b1d1e'; g.fillRect(q[0], q[1], 14, 21 * DK.LZ); } dkHazard(g, -9.5, 9.5, 6.1, 5, 10); dkBeams(g, [[7, -3, 37, 7, -3, 47, 1.5, [110, 112, 112]]]); dkGrime(g, { w: 44, h: 70, ax: 22, ay: 54 }, rnd, 90); });
  A.net = dkCanvas(150, 130, 75, 92, g => { // camouflage net on four poles
    for (const [x, y] of [[-44, -30], [44, -30], [-46, 32], [46, 32]]) dkBeams(g, [[x, y, 0, x * 0.97, y * 0.97, 44, 2.6, [104, 84, 58]]]);
    const e = [], hs = [[-52, -36, 40], [0, -30, 50], [52, -36, 40], [58, 0, 36], [54, 40, 38], [0, 36, 46], [-54, 40, 38], [-58, 0, 36]].map(p => dkP(...p)); g.save(); g.beginPath(); hs.forEach((p, i) => { const n = hs[(i + 1) % 8]; if (!i) g.moveTo(...p); g.quadraticCurveTo((p[0] + n[0]) / 2 * 0.95, (p[1] + n[1]) / 2 * 0.95, n[0], n[1]); }); g.closePath();
    const gr = g.createLinearGradient(-50, -40, 40, 40); gr.addColorStop(0, '#6d7450'); gr.addColorStop(1, '#3a412c'); g.fillStyle = gr; g.fill(); g.clip(); const y0 = Math.min(...hs.map(p => p[1])), y1 = Math.max(...hs.map(p => p[1]));
    for (let i = 0; i < 420; i++) { const x = rnd() * 124 - 62, y = y0 + rnd() * (y1 - y0), r = 2 + rnd() * 5, k = rnd(); g.fillStyle = k < 0.3 ? 'rgba(34,40,24,.75)' : k < 0.6 ? 'rgba(128,122,78,.6)' : k < 0.85 ? 'rgba(86,100,56,.75)' : 'rgba(168,150,100,.45)'; g.beginPath(); g.ellipse(x, y, r, r * 0.55, rnd() * 3, 0, TAU); g.fill(); }
    g.strokeStyle = 'rgba(20,22,14,.3)'; g.lineWidth = 0.5; for (let x = -130; x < 130; x += 6) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x + 40, y1); g.moveTo(x + 40, y0); g.lineTo(x, y1); g.stroke(); } g.restore();
    g.strokeStyle = 'rgba(222,220,176,.5)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(...hs[7]); g.lineTo(...hs[0]); g.lineTo(...hs[1]); g.lineTo(...hs[2]); g.stroke(); for (let i = 0; i < 26; i++) { const a = hs[4], b = hs[6], f = rnd(), x = lerp(a[0], b[0], f), y = lerp(a[1], b[1], f) + (0.25 - (f - 0.5) ** 2) * -8; g.strokeStyle = 'rgba(70,80,48,.9)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y - 1); g.lineTo(x + rnd() * 4 - 2, y + 4 + rnd() * 8); g.stroke(); }
  });
  { const E = 128, c = document.createElement('canvas'); c.width = c.height = E * 2; const g = c.getContext('2d'), gr = g.createRadialGradient(E, E, 0, E, E, E); gr.addColorStop(0, 'rgba(255,250,226,.62)'); gr.addColorStop(0.6, 'rgba(255,244,206,.44)'); gr.addColorStop(0.9, 'rgba(255,240,190,.34)'); gr.addColorStop(0.97, 'rgba(255,248,220,.6)'); gr.addColorStop(1, 'rgba(255,240,190,0)'); g.fillStyle = gr; g.fillRect(0, 0, E * 2, E * 2); A.pool = c; }
  return A;
}
/* ---------- on the ground ---------- */
function sgDraw(w, vis) {
  const D = w.skygun; if (!D.T) return; const A = sgBake(w), S = D.sh, t = G.t, gz = o => v25Lift(groundZ(o.x, o.y)), flat = (c, x, y, a, k = 1) => { const q = c.dk; ctx.globalAlpha = a; ctx.drawImage(c, x - q.ax * k, y - q.ay * k + v25Lift(groundZ(x, y)), q.w * k, q.h * k); ctx.globalAlpha = 1; };
  if (D.st === 'fall' && D.fallT < SKY.FALL + SKY.SLIDE) { // the red path
    const C = D.cr, s = D.s, x0 = Math.min(C.x - s * 330, C.x1 + s * 335), x1 = Math.max(C.x - s * 330, C.x1 + s * 335), y = C.y + gz(C), pu = 0.5 + 0.5 * Math.sin(t * (6 + D.fallT)), H = 112;
    if (vis(C.x1, C.y, 700)) { ctx.save(); ctx.fillStyle = 'rgba(255,40,20,' + (0.13 + 0.1 * pu) + ')'; ctx.fillRect(x0, y - H, x1 - x0, H * 2); ctx.strokeStyle = 'rgba(255,80,50,' + (0.6 + 0.35 * pu) + ')'; ctx.lineWidth = 4; ctx.setLineDash([26, 14]); ctx.lineDashOffset = -s * t * 120; ctx.strokeRect(x0, y - H, x1 - x0, H * 2); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,90,50,' + (0.25 + 0.3 * pu) + ')'; const n = Math.floor((x1 - x0) / 90); for (let i = 0; i < n; i++) { const X = x0 + 45 + i * 90, f = s * 22; ctx.beginPath(); ctx.moveTo(X - f, y - 60); ctx.lineTo(X, y - 60); ctx.lineTo(X + f, y); ctx.lineTo(X, y + 60); ctx.lineTo(X - f, y + 60); ctx.lineTo(X, y); ctx.fill(); } ctx.restore(); }
  }
  if (S.mode === 'wreck' || D.st === 'fall' && D.fallT > SKY.FALL) { // the furrow it ploughed
    const C = D.cr, s = D.s, X = S.x; if (vis((C.x + X) / 2, C.y, 760)) { const y = C.y + gz(C), a = C.x - s * 240, b = X + s * 300, g = ctx.createLinearGradient(0, y - 120, 0, y + 130); const cl = hexRgb(w.pal.ground), C2 = (v, al) => 'rgba(' + cl.map(q => q * v | 0) + ',' + al + ')'; g.addColorStop(0, C2(1.2, 0)); g.addColorStop(0.14, C2(1.15, 0.85)); g.addColorStop(0.24, C2(0.55, 0.85)); g.addColorStop(0.5, C2(0.4, 0.8)); g.addColorStop(0.76, C2(0.6, 0.85)); g.addColorStop(0.88, C2(1.3, 0.85)); g.addColorStop(1, C2(1.2, 0)); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(a - s * 90, y); ctx.quadraticCurveTo(a, y - 112, a + s * 90, y - 118); ctx.lineTo(b, y - 122); ctx.quadraticCurveTo(b + s * 70, y, b, y + 130); ctx.lineTo(a + s * 90, y + 122); ctx.quadraticCurveTo(a, y + 112, a - s * 90, y); ctx.fill(); }
    if (S.mode === 'wreck' && vis(S.x, S.y, 520)) { flat(A.sh, S.x + 16, S.y + (V25.on ? -10 : 14), 0.6); v25Put(sgDrawWreck, { x: S.x, y: S.y + 60, S }); }
  } else if (vis(S.x, S.y, 560)) { const z = Math.max(0, S.z - groundZ(S.x, S.y)), n = typeof DN !== 'undefined' ? DN.dark : 0, k = V25.on ? 1 : 0.6; flat(A.sh, S.x + z * 0.5 * k * (V25.on ? 1 : 0.7), S.y - z * 0.16 * (V25.on ? 1 : -1.4), (0.5 - 0.22 * n) * clamp(1.15 - z / 700, 0.4, 1)); } // her shadow
  for (const l of D.lt) if (l.on && vis(l.x, l.y, 170)) { const r = SKY.LR, y = l.y + gz(l), lock = D.atk && D.atk.i === D.lt.indexOf(l); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(A.pool, l.x - r, y - r, r * 2, r * 2); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.lineWidth = 3; ctx.strokeStyle = lock ? 'rgba(255,60,36,.95)' : l.c > 0.02 ? 'rgba(255,170,50,.9)' : 'rgba(255,246,214,.6)'; ctx.setLineDash([16, 10]); ctx.lineDashOffset = t * 22; ctx.beginPath(); ctx.arc(l.x, y, r - 3, 0, TAU); ctx.stroke(); if (l.c > 0.02 && !lock) { ctx.setLineDash([]); ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,90,40,.95)'; ctx.beginPath(); ctx.arc(l.x, y, r - 8, -Math.PI / 2, -Math.PI / 2 + TAU * l.c); ctx.stroke(); } ctx.restore(); }
  const K = D.atk; if (K && K.k !== 'shells' && K.t < K.end) { // the marked line
    const f = clamp(K.t / K.warn, 0, 1), c = Math.cos(K.a), s = Math.sin(K.a), a0 = K.k === 'line' ? -K.L / 2 : 0, wd = K.k === 'line' ? 54 : 32, y = K.y + gz(K); ctx.save(); ctx.translate(K.x, y); ctx.rotate(K.a); ctx.fillStyle = 'rgba(255,50,25,' + (0.14 + 0.1 * Math.sin(t * 14)) + ')'; ctx.fillRect(a0, -wd, K.L, wd * 2); ctx.fillStyle = 'rgba(255,110,50,.3)'; ctx.fillRect(a0, -wd, K.L * f, wd * 2); ctx.strokeStyle = 'rgba(255,90,55,.95)'; ctx.lineWidth = 3; ctx.setLineDash([18, 10]); ctx.lineDashOffset = -t * 60; ctx.strokeRect(a0, -wd, K.L, wd * 2); ctx.restore(); }
  if (D.tg.run && vis(D.tg.x, D.tg.y, 220)) { const T = D.tg, y = T.y + gz(T); ctx.save(); ctx.strokeStyle = T.held ? 'rgba(127,224,255,.75)' : 'rgba(255,150,70,.85)'; ctx.lineWidth = 3; ctx.setLineDash([12, 9]); ctx.lineDashOffset = -t * 22; ctx.beginPath(); ctx.arc(T.x, y, SKY.HOLD, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(127,224,255,.9)'; ctx.beginPath(); ctx.arc(T.x, y, 60, -Math.PI / 2, -Math.PI / 2 + TAU * T.prog); ctx.stroke(); ctx.restore(); }
  if (vis(D.pw.x, D.pw.y, 320)) { for (const b of D.pw.br) { sgCable(D.pw, b, b.up || D.pw.on); v25Put(sgDrawBreaker, b); } { const q = D.pw, y = q.y + gz(q); ctx.globalAlpha = 0.7; ctx.drawImage(ART.hazeDark, q.x - 100, y - 90, 200, 180); ctx.globalAlpha = 1; sgCast(q, 60, 80, 0.4); } v25Put(sgDrawReactor, D.pw); }
  if (vis(D.tg.x, D.tg.y, 200)) { if (V25.on) { ctx.save(); drawTerminal(D.tg); ctx.restore(); if (PL25.ready && P25.on) V25Q.add(v25Key(D.tg.y), drawTerminal, D.tg); } else drawTerminal(D.tg); }
  for (const n of D.nets) if (vis(n.x, n.y, 110)) { sgCast(n, 52, 40, 0.34); v25Put(sgDrawNet, n, 1); }
  if (vis(D.mag.x, D.mag.y, 160)) { v25Put(sgDrawMag, D.mag); for (const c of D.shells) if (!c.used && !c.carried) v25Put(sgDrawShell, c); } else for (const c of D.shells) if (c.dropped && !c.used && !c.carried && vis(c.x, c.y, 60)) v25Put(sgDrawShell, c);
  if (vis(D.x, D.y, 340)) sgDrawGun(D);
}
function sgCast(o, r, h, a) { // a soft shadow lying away from the sun
  const k = V25.on ? 0.6 : 0.5, y = o.y + v25Lift(groundZ(o.x, o.y)); ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(o.x + h * k * 0.5, y + h * k * (V25.on ? -0.18 : 0.4), r + h * k * 0.5, r * 0.8, V25.on ? -0.3 : 0.6, 0, TAU); ctx.fill(); ctx.restore();
}
function sgCable(a, b, on) { const y0 = a.y + v25Lift(groundZ(a.x, a.y)), y1 = b.y + v25Lift(groundZ(b.x, b.y)), mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.16, my = (y0 + y1) / 2 - (b.x - a.x) * 0.16; ctx.save(); ctx.lineCap = 'round'; for (const [w, c, d] of [[7, 'rgba(0,0,0,.4)', 2], [5, '#22262a', 0], [1.6, on ? 'rgba(110,220,255,.9)' : 'rgba(150,156,160,.4)', -1]]) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(a.x, y0 + d); ctx.quadraticCurveTo(mx, my + d, b.x, y1 + d); ctx.stroke(); } ctx.restore(); }
function sgLamp(x, y, z, rgb, r, a) { const q = dkP(x, y, z); dkLamp(q[0], q[1], r, rgb, a); }
const sgBehind = (o, r, h) => { const p = G.player, dy = o.y - p.y, want = !p.dead && dy > 6 && dy < 30 + h * DK.LZ / DK.KY && Math.abs(p.x - o.x) < r ? 0.42 : 1; return o.fa = (o.fa == null ? 1 : o.fa) + (want - (o.fa == null ? 1 : o.fa)) * 0.14; };
function sgDrawReactor(q) { const A = SGA.art, t = G.t; dkUp(q); ctx.globalAlpha = sgBehind(q, 60, 104); dkPut(A.reactor); if (q.on) { const k = 0.7 + 0.3 * Math.sin(t * 5); for (const z of [42, 50, 58, 66]) sgLamp(0, 17, z, '90,220,255', 20, 0.42 * k); sgLamp(0, -4, 104, '120,230,255', 30, 0.8 * k); } else sgLamp(9, 38, 22, '255,120,60', 11, 0.5 + 0.4 * Math.sin(t * 4)); ctx.restore(); }
function sgDrawBreaker(b) { const P = G.world.skygun.pw, A = SGA.art, up = b.up || P.on; dkUp(b); dkPut(A.br); const q = dkP(0, 6.2, 22), d = up ? -1 : 1; ctx.fillStyle = '#c8402c'; ctx.fillRect(q[0] - 1.6, q[1] - (up ? 6 : 0), 3.2, 6); ctx.fillStyle = '#f0a48c'; ctx.fillRect(q[0] - 2.6, q[1] + d * 5 - 1, 5.2, 2.2); sgLamp(7, -3, 48, up ? '110,255,160' : '255,150,50', 14, up ? 1 : 0.5 + 0.5 * Math.sin(G.t * 6)); ctx.restore(); }
function sgDrawNet(n, b) { const p = G.player, inn = sgNear(n, p, 58) && !p.dead; n.fa = (n.fa == null ? 1 : n.fa) + ((inn || p.y < n.y && p.y > n.y - 80 && Math.abs(p.x - n.x) < 60 ? 0.34 : 1) - (n.fa == null ? 1 : n.fa)) * 0.15; dkUp(n); ctx.globalAlpha = n.fa; dkPut(SGA.art.net); ctx.restore(); }
function sgDrawMag(m) {
  if (V25.on && PL25.ready && pl25Ok('prop-bunker', 'prop-crates')) { pl25Hook(sgMag25, m); if (!PL25.shade) return; return; } if (PL25.shade) return; if (paintProp && !V25.on) { ctx.save(); ctx.translate(m.x, m.y); ctx.scale(1.3, 1.3); ctx.translate(-m.x, -m.y); drawProp({ kind: 'bunker', x: m.x, y: m.y, rot: Math.PI / 2, r: 30 }); ctx.restore(); }
}
function sgMag25(m) { pl25Begin(m.x, m.y); pl25Fade(m, m.x, m.y, 40, 60); pl25Cell('prop-bunker', pl25Yaw(Math.PI / 2, 8), 0, 0, 0, null, 1.25); pl25Cell('prop-crates', 2, 58, 6, 0, null, 1.1); pl25End(); }
function sgDrawShell(c) {
  const pu = 0.5 + 0.5 * Math.sin(G.t * 4 + c.k), want = sgReady(G.world.skygun) && !carrying();
  if (!PL25.shade && want) { const y = c.y + v25Lift(groundZ(c.x, c.y)); ctx.strokeStyle = 'rgba(255,178,74,' + (0.35 + 0.4 * pu) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c.x, y, 17 + pu * 2, 0, TAU); ctx.stroke(); }
  if (V25.on && PL25.ready && pl25Ok('prop-shell')) { pl25Hook(q => { pl25Begin(q.x, q.y); pl25Cell('prop-shell', 4, 0, 0, 0, null, 1.7); pl25End(); }, c); return; }
  const im = pob('shell'); if (im && !PL25.shade) pobAng(ctx, im, POBJ.shell, Math.PI / 2, c.x, c.y, 52);
}
/* the gun: the painted field battery at nearly twice its size */
function sgDrawGun(D) {
  const k = SKY.GK, kb = D.kick * D.kick * 22, ca = Math.cos(D.aim), sa = Math.sin(D.aim), y = D.y + v25Lift(groundZ(D.x, D.y));
  ctx.globalAlpha = 0.85; ctx.drawImage(ART.hazeDark, D.x - 175, y - 160, 350, 320); ctx.globalAlpha = 1;
  if (V25.on && PL25.ready && P25.on && pl25Ok('prop-batbase', 'prop-batgun')) {
    pl25Begin(D.x, D.y); { const P = PL25, s = P.shade; P.shade = true; pl25Cell('prop-batbase', 0, 0, 0, 0, null, k); pl25Cell('prop-batgun', pl25Yaw(D.aim, 32), -ca * kb, -sa * kb, 0, null, k); P.shade = s; } pl25End();
    v25Put(sgGun25, { x: D.x, y: D.y - 70, D, b: 1 }); v25Put(sgGun25, { x: D.x, y: D.y + 8, D });
  } else { // top-down
    const base = pob('batbase'), gun = pob('batgun'); if (!base || !gun) { ctx.fillStyle = '#3c4236'; ctx.beginPath(); ctx.arc(D.x, y, SKY.R, 0, TAU); ctx.fill(); return; }
    ctx.save(); ctx.globalAlpha = 0.4; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(D.x + 12, y + 16, 112, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; pobImg(ctx, base, D.x, y, 130 * k, 130 * k); pobAng(ctx, gun, POBJ.batgun, D.aim, D.x - ca * kb, y - sa * kb, POBJ.batgun[2] * k); ctx.restore(); sgGunLamps(D, y);
  }
}
function sgGun25(o) { // twice in the queue: the pit with its sandbags lies behind whoever stands at it, the barrel in front of the pit
  const D = o.D, k = SKY.GK, kb = D.kick * D.kick * 22, ca = Math.cos(D.aim), sa = Math.sin(D.aim); if (PL25.shade) return;
  pl25Begin(D.x, D.y); PL25.fl = Math.min(0.5, D.flash * 4);
  if (o.b) pl25Cell('prop-batbase', 0, 0, 0, 0, null, k);
  else { PL25.a = D.man ? 1 : sgBehind(D, 60, 120); pl25Cell('prop-batgun', pl25Yaw(D.aim, 32), -ca * kb, -sa * kb, 0, null, k); PL25.a = 1; if (D.loaded) pl25Lamp(D.aim, [-23.3 * k, 0, 21.1 * k], '255,150,60', 26, 0.7 + 0.3 * Math.sin(G.t * 6)); pl25Lamp(D.aim, [-19.3 * k, 5.4 * k, 35.4 * k], D.brk ? '255,60,36' : sgReady(D) ? '110,255,160' : '255,178,74', 13, D.brk ? 0.5 + 0.5 * Math.sin(G.t * 12) : 0.9); }
  pl25End();
}
function sgGunLamps(D, y) { const k = SKY.GK, x = D.x - Math.cos(D.aim) * 14 * k; dkLamp(x, y - Math.sin(D.aim) * 14 * k, D.loaded ? 26 : 13, D.brk ? '255,60,36' : D.loaded ? '255,150,60' : sgReady(D) ? '110,255,160' : '255,178,74', 0.8); if (D.flash > 0) dkLamp(D.x, y, 90, '255,120,70', Math.min(0.6, D.flash * 4)); }
/* ---------- in the air ---------- */
function sgCollector(x, y, z, k) { // a Collector parked on the deck, in the ship's own frame
  const S = G.world.skygun.sh, s = G.world.skygun.s, a = s > 0 ? 0 : Math.PI;
  if (V25.on && PL25.ready && PL25.at['ti-ship'] && pl25Ok('ti-ship')) { const A = PL25.at['ti-ship'], c = A.cells[a ? 8 : 0], im = pimg(A.f.c), q = dkP(x, y, z), j = k / A.ppu; ctx.drawImage(im, c[0], c[1], c[2], c[3], q[0] - c[4] * j, q[1] - c[5] * j, c[2] * j, c[3] * j); return; }
  if (V25.on) return; const im = pimg('tithe-ship'); if (im) { const T = PTI.ship, i = a ? 16 : 0, q = dkP(x, y, z); ctx.drawImage(im, (i % 8) * T.cell, ((i / 8) | 0) * T.cell, T.cell, T.cell, q[0] - T.world * k / 2, q[1] - T.world * k / 2, T.world * k, T.world * k); }
}
function sgDrawShip(D) {
  const A = SGA.art, S = D.sh, s = D.s, t = G.t, p = G.player; ctx.save(); if (V25.on) v25Up(ctx, S.x, S.y, S.z); else ctx.translate(S.x, S.y - S.z * DK.LZ); ctx.rotate(S.roll);
  const u = [(p.x - S.x), V25.on ? (p.y - S.y) * V25.KY - (groundZ(p.x, p.y) - S.z) * V25.KZ : p.y - S.y + S.z * DK.LZ], over = !p.dead && Math.abs(u[0]) < 345 && u[1] > -150 && u[1] < 150; S.fa += ((over ? D.man || D.st === 'fall' ? 0.8 : 0.3 : 1) - S.fa) * 0.08; ctx.globalAlpha = S.fa; const fa = S.fa;
  for (let k = 0; k < 6; k++) { const e = SKY.ENG[k % 3], dead = k > 2 && k % 3 < D.hits, y = k > 2 ? e[1] : -e[1]; if (dead) continue; const q = dkP(e[0] * s, y, k > 2 ? -8 : 4); ctx.globalAlpha = fa; dkLamp(q[0], q[1] + 8, 62, '255,120,60', 0.6 + 0.12 * Math.sin(t * 31 + k)); } // thrust under the engines
  dkPut(A.ship); ctx.globalAlpha = fa;
  for (const y of [-34, 0, 34]) { const q = dkP(-316 * s, y, 44); dkLamp(q[0] - s * 10, q[1], 46, '255,130,60', 0.7 + 0.2 * Math.sin(t * 27 + y)); }
  if (D.hits < 1) sgCollector(-42 * s, 0, 66, 0.62); if (D.hits < 2) sgCollector(70 * s, 0, 66, 0.62);
  for (let k = 0; k < 3; k++) { const e = SKY.ENG[k], q = dkP(e[0] * s, e[1], 62); // fans turning, or burnt out
    if (k >= D.hits) { const a0 = t * 9 + k; ctx.globalAlpha = fa * 0.5; ctx.strokeStyle = '#8a9094'; ctx.lineWidth = 3; ctx.beginPath(); for (let i = 0; i < 3; i++) { const a = a0 + i / 3 * TAU; ctx.moveTo(q[0], q[1]); ctx.lineTo(q[0] + Math.cos(a) * 34, q[1] + Math.sin(a) * 34 * DK.KY); } ctx.stroke(); ctx.globalAlpha = fa; const tgt = k === D.hits && D.st === 'war'; dkLamp(q[0], q[1], tgt ? 60 : 30, tgt ? '255,70,40' : '255,150,80', tgt ? 0.6 + 0.35 * Math.sin(t * 8) : 0.35); }
    else { const g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], 66); g.addColorStop(0, 'rgba(14,10,8,.95)'); g.addColorStop(0.6, 'rgba(18,14,12,.75)'); g.addColorStop(1, 'rgba(18,14,12,0)'); ctx.fillStyle = g; ctx.fillRect(q[0] - 66, q[1] - 60, 132, 120); dkLamp(q[0], q[1], 60, '255,110,40', 0.7 + 0.3 * Math.sin(t * 17 + k * 2)); dkLamp(q[0], q[1], 26, '255,220,150', 0.6); } }
  if (Math.sin(t * 3) > 0.3) { sgLamp(-216 * s, -4, 234, '255,60,40', 22, 1); sgLamp(318 * s, 0, 60, '255,60,40', 18, 1); }
  { const q = dkP(196 * s, 60, 4); dkLamp(q[0], q[1], 34, D.atk ? '255,90,50' : '255,246,214', D.lt[0].on ? 1 : 0.2); } // the searchlight's housing
  ctx.restore();
}
function sgDrawWreck(o) { const A = SGA.art, S = o.S, t = G.t; if (PL25.shade) return; ctx.save(); v25Up(ctx, S.x, S.y, groundZ(S.x, S.y)); const p = G.player; S.fa += ((!p.dead && p.y < S.y && p.y > S.y - 190 && Math.abs(p.x - S.x) < 330 ? 0.45 : 1) - S.fa) * 0.1; ctx.globalAlpha = S.fa; dkPut(A.wreck); for (const [x, y, z, r] of [[-76, 20, 30, 70], [-206, 110, 40, 44], [172, 110, 40, 40]]) { const q = dkP(x * G.world.skygun.s, y, z); dkLamp(q[0], q[1], r, '255,110,40', 0.45 + 0.2 * Math.sin(t * 7 + x)); } ctx.restore(); }
function sgLampAt(D) { const S = D.sh; return { x: S.x + 196 * D.s, y: S.y + 60 + sgLift(S.z + 4) }; }
function sgAir(w, vis) {
  const D = w.skygun; if (!D.T) return;
  const c = D.shells.find(q => q.carried); if (c) { const p = G.player, a = p.ang; if (V25.on && pl25Ok('prop-shell')) { pl25Begin(p.x, p.y); pl25Cell('prop-shell', pl25Yaw(a + 1.57, 16), Math.cos(a) * 4, Math.sin(a) * 4, 26, null, 1.35); pl25End(); } else { const im = pob('shell'); if (im) pobAng(ctx, im, POBJ.shell, a + 1.57, p.x + Math.cos(a) * 8, p.y + Math.sin(a) * 8, 44); } }
}
function sgSky(w, vis) {
  const D = w.skygun; if (!D.T || D.st === 'done') return; const S = D.sh, t = G.t;
  if (S.mode !== 'fall') for (const l of D.lt) if (l.on && (vis(l.x, l.y, 200) || vis(S.x, S.y + sgLift(S.z), 460))) { // the beam from her belly to the ground
    const a = sgLampAt(D), y = l.y + v25Lift(groundZ(l.x, l.y)), r = SKY.LR, dx = l.x - a.x, dy = y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, lock = D.atk && D.atk.i === D.lt.indexOf(l), rgb = lock ? '255,120,80' : '255,244,206', g = ctx.createLinearGradient(a.x, a.y, l.x, y); g.addColorStop(0, 'rgba(' + rgb + ',.36)'); g.addColorStop(0.5, 'rgba(' + rgb + ',.13)'); g.addColorStop(1, 'rgba(' + rgb + ',.05)');
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 + 0.5 * S.fa; ctx.fillStyle = g; for (const k of [1, 0.6]) { ctx.beginPath(); ctx.moveTo(a.x + nx * 7, a.y + ny * 7); ctx.lineTo(l.x + nx * r * k, y + ny * r * k); ctx.lineTo(l.x - nx * r * k, y - ny * r * k); ctx.lineTo(a.x - nx * 7, a.y - ny * 7); ctx.fill(); } ctx.restore();
  }
  const K = D.atk; if (K && K.k === 'beam' && K.t > K.warn && K.bx) { const a = sgLampAt(D), y = K.by + v25Lift(groundZ(K.bx, K.by)); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; for (const [wd, col] of [[44, 'rgba(255,50,20,.16)'], [22, 'rgba(255,90,40,.4)'], [10, 'rgba(255,190,120,.85)'], [4, '#fff6e0']]) { ctx.strokeStyle = col; ctx.lineWidth = wd * (1 + 0.12 * Math.sin(t * 50)); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(K.bx, y); ctx.stroke(); } ctx.drawImage(lightSprite('255,150,80'), K.bx - 80, y - 66, 160, 132); ctx.restore(); }
  if (vis(S.x, S.y + sgLift(S.z), 460)) sgDrawShip(D);
  if (D.shot) { const q = D.shot, e = sgSpot(D, q.k), at = f => { const x = lerp(q.x, e.x, f), y = lerp(q.y + sgLift(q.z), e.y + sgLift(e.z), f) - Math.sin(f * Math.PI) * 40; return [x, y]; }, f = q.t / q.T, a = at(f), b = at(Math.max(0, f - 0.4)), g = ctx.createLinearGradient(b[0], b[1], a[0], a[1]); g.addColorStop(0, 'rgba(255,120,40,0)'); g.addColorStop(1, 'rgba(255,226,170,.95)'); ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.strokeStyle = g; for (const wd of [16, 6]) { ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(...b); ctx.lineTo(...a); ctx.stroke(); } ctx.drawImage(lightSprite('255,220,160'), a[0] - 46, a[1] - 46, 92, 92); ctx.restore(); }
  if (D.boomT > 0) { const m = sgMuzzle(D), f = D.boomT / 0.35; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = f; for (const [r, c] of [[210, '255,150,70'], [110, '255,220,160'], [54, '255,255,240']]) ctx.drawImage(lightSprite(c), m.x - r, m.y + sgLift(m.z) - r, r * 2, r * 2); ctx.restore(); }
}
function sgLights(w, L, E) {
  const D = w.skygun; if (!D.T) return; const S = D.sh, t = G.t;
  for (const l of D.lt) if (l.on && inView(l.x, l.y, 220)) { const lock = D.atk && D.atk.i === D.lt.indexOf(l); L(l.x, l.y, SKY.LR * 1.7, lock ? '255,150,110' : '255,246,220', 0.95); L(l.x, l.y, SKY.LR * 1.1, '255,250,230', 0.6); }
  if (S.mode !== 'wreck' && inView(S.x, S.y + sgLift(S.z), 460)) { const y = S.y + sgLift(S.z); for (const x of [-230, -115, 0, 115, 230]) { L(S.x + x, y - 14, 200, '240,234,226', 0.85); } for (let k = 0; k < 3; k++) { const e = sgSpot(D, k), v = e.y + sgLift(e.z); L(e.x, v, 130, '255,150,90', k < D.hits ? 0.9 : 0.4); E(e.x, v, k < D.hits ? 46 : 24, '255,120,50', k < D.hits ? 0.8 : 0.4); } if (sgLit(D)) { const a = sgLampAt(D); E(a.x, a.y, 30, '255,246,214', 1); } }
  if (D.st === 'fall' && D.fallT < SKY.FALL) L(D.cr.x1, D.cr.y1, 420, '255,60,30', 0.35 + 0.2 * Math.sin(t * 9));
  if (S.mode === 'wreck' && inView(S.x, S.y, 460)) { const k = 0.6 + 0.2 * Math.sin(t * 6); L(S.x - 76 * D.s, S.y - 10, 330, '255,120,50', k); L(S.x + 190 * D.s, S.y + 40, 230, '255,130,70', 0.5); L(S.x - 210 * D.s, S.y + 40, 230, '255,130,70', 0.5); E(S.x - 76 * D.s, S.y + sgUp(S, 24), 50, '255,110,40', k); }
  if (inView(D.x, D.y, 260)) { L(D.x, D.y, 260, D.brk ? '255,90,60' : sgReady(D) ? '190,225,255' : '255,214,160', D.brk ? 0.45 : 0.5); L(D.x, D.y - 60, 150, '255,230,200', 0.25); }
  if (inView(D.pw.x, D.pw.y, 300)) { L(D.pw.x, D.pw.y, D.pw.on ? 300 : 170, D.pw.on ? '110,220,255' : '255,170,100', D.pw.on ? 0.65 : 0.45); if (D.pw.on) E(D.pw.x, D.pw.y + sgUp(D.pw, 60), 40, '110,220,255', 0.7); for (const b of D.pw.br) { const c = b.up || D.pw.on ? '110,255,160' : '255,170,80'; L(b.x, b.y, 90, c, 0.5); E(b.x + 7, b.y + sgUp(b, 48), 9, c, 0.9); } }
  if (inView(D.tg.x, D.tg.y, 200)) L(D.tg.x, D.tg.y, 200, D.tg.on ? '120,255,170' : D.tg.run ? '110,200,255' : '255,214,120', 0.55);
  if (inView(D.mag.x, D.mag.y, 140)) L(D.mag.x, D.mag.y + 30, 130, '255,200,130', 0.5);
  const K = D.atk; if (K && K.bx && K.t > K.warn) { L(K.bx, K.by, 260, '255,120,60', 1); E(K.bx, K.by, 40, '255,150,80', 1); }
  if (D.shot) { const f = D.shot.t / D.shot.T, e = sgSpot(D, D.shot.k); E(lerp(D.shot.x, e.x, f), lerp(D.shot.y + sgLift(D.shot.z), e.y + sgLift(e.z), f), 34, '255,220,160', 1); }
}
const sgLit = D => D.lt[0].on;
/* ---------- screen space ---------- */
function sgMarks(w) {
  const D = w.skygun, p = G.player, t = G.t; if (!D.T || D.st === 'done') return; const at = (o, h) => sgScr(o.x, o.y, (V25.on ? groundZ(o.x, o.y) : 0) + h), S = D.sh; ctx.save();
  const u = sgUse(D, p), J = D.job, hot = D.lt.reduce((m, l) => Math.max(m, l.c), 0), ins = D.lt.some(l => l.on && l.inside);
  if (D.st === 'fall') { const s = Math.max(0, SKY.FALL - D.fallT), C = D.cr; if (s > 0) { const a = sgScr((C.x + C.x1) / 2, C.y, V25.on ? groundZ(C.x, C.y) : 0), inn = Math.abs(p.y - C.y) < 125 && p.x > Math.min(C.x, C.x1) - 350 && p.x < Math.max(C.x, C.x1) + 350; dkText('IMPACT ' + s.toFixed(1), a[0], a[1], 30, '#ff6a4a'); if (inn && !p.dead) { const q = at(p, 78); dkText('GET OFF THE PATH', q[0], q[1], 24, Math.sin(t * 14) > 0 ? '#ff5a3c' : '#ffe0c0'); } } }
  else if (!p.dead && p.dropT <= 0 && !D.man) {
    if (hot > 0.04) { const [x, y] = at(p, 80); dkText('IN THE LIGHT', x, y - 6, 19, Math.sin(t * 18) > 0 ? '#ff6a3c' : '#fff0c8'); dkBar(x, y, 74, hot, '#ff5a3c'); }
    else if (sgHid(p) && D.lt.some(l => l.on && sgNear(l, p, 420))) { const [x, y] = at(p, 74); dkText('UNDER COVER', x, y, 14, '#8affb0'); }
  }
  if (J) { const [x, y] = at(p, 66); dkText(SG_JOB[J.k][1], x, y - 5, 15, '#ffd23c'); dkBar(x, y, 84, J.t / J.T, '#ffd23c'); }
  else if (u && !D.man) { const [x, y] = u.o === D ? at(p, 66) : at(u.o, u.o === D.tg ? 132 : u.k === 'br' ? 62 : 40); if (hot <= 0.04) dkText(usePrompt() + ' ' + u.label, x, y - 4, 18, '#ffd23c'); }
  if (!u && !J && D.st === 'prep' && !D.taken && sgNear(D, p, 300)) { const n = sgHeld(D), [x, y] = at(D, 170); if (n) dkText('GUN CREW ' + n, x, y, 17, '#ff9a6a'); }
  if (D.pw.left > 0) { const [x, y] = at(D.pw, 124); dkText('TRIPS IN ' + Math.ceil(D.pw.left), x, y - 6, 18, D.pw.left < 6 ? '#ff6a3c' : '#ffd23c'); dkBar(x, y, 90, D.pw.left / SKY.TRIP[sgDi()], '#ffd23c'); }
  if (D.st === 'war' && !D.man && (D.brk || D.T.hp < D.T.max * 0.98) && sgNear(D, p, 620)) { const [x, y] = at(D, 176); dkText(D.brk ? 'KNOCKED OUT' : 'SKY GUN', x, y - 5, 15, D.brk ? '#ff6a3c' : '#9adcf0'); dkBar(x, y, 110, D.T.hp / D.T.max, D.T.hp < D.T.max * 0.35 ? '#ff5a3c' : '#7fe0ff'); }
  if (D.man && !D.shot) { // the gun sight
    const q = sgSpot(D, Math.min(2, D.hits)), [x, y] = sgScr(q.x, q.y, q.z), R = SKY.AIM * SCALE, up = S.mode === 'pass', k = D.lock, col = k >= 1 ? '#ff5a3c' : D.on ? '#7fe0ff' : '#ffd23c', X = clamp(x, 70, VW - 70), Y = clamp(y, 100, VH - 150);
    if (up) {
      ctx.strokeStyle = 'rgba(6,10,14,.6)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(X, Y, R, 0, TAU); ctx.stroke(); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, R, 0, TAU); ctx.stroke(); ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(X, Y, R, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke();
      ctx.lineWidth = 2.5; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + t * 0.5, r = R + 10 + (1 - k) * 26; ctx.beginPath(); ctx.arc(X, Y, r, a - 0.3, a + 0.3); ctx.stroke(); }
      dkText(k >= 1 ? 'LOCKED · FIRE' : D.on ? 'HOLD IT THERE' : 'AIM HERE', X, Y - R - 22, k >= 1 ? 26 : 18, k >= 1 && Math.sin(t * 20) > 0 ? '#ffffff' : col);
      if (!D.on && k < 1) { ctx.setLineDash([6, 7]); ctx.strokeStyle = 'rgba(255,210,60,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(mouse.sx, mouse.sy); ctx.lineTo(X, Y); ctx.stroke(); ctx.setLineDash([]); }
    }
    const [px, py] = at(p, 60); dkText(up ? usePrompt() + ' LEAVE THE GUN' : 'SHE IS ON HER WAY', px, py + 118, 13, '#b8c8d4', 700);
  }
  ctx.restore();
}
/* framing (both views): the smallest zoom allowed, 2.5D also says what to keep in the picture */
function sgShot(w) {
  const D = w.skygun, p = G.player, S = D.sh; if (!D.T || p.dead) return 1; const see = (x, y, z, r) => { if (V25.on) dirSee(x, y, z, r); };
  if (D.man && S.mode === 'pass') { const q = sgSpot(D, Math.min(2, D.hits)); see(clamp(q.x, p.x - 520, p.x + 520), Math.max(q.y, p.y - 260), q.z + 60, 110); return 0.62; }
  if (D.man) return 0.7;
  if (D.st === 'fall' && Math.hypot(D.cr.x1 - p.x, D.cr.y1 - p.y) < 1500) { const f = D.fallT / SKY.FALL; if (f > 0.25) see(clamp(S.x, p.x - 900, p.x + 900), clamp(S.y, p.y - 600, p.y + 600), Math.min(S.z, 260) + 90, 220); return 0.52; }
  if (D.st === 'done' && D.doneT < 3.5 && Math.hypot(S.x - p.x, S.y - p.y) < 1300) { see(S.x, S.y, 120, 260); return 0.55; }
  return 1;
}

/* ---------- the test bot: what a sensible player would do next ---------- */
function sgBot(w, p) {
  const D = w.skygun, ring = (o, r, why, use) => { const l = Math.hypot(p.x - o.x, p.y - o.y) || 1; return { x: o.x + (p.x - o.x) / l * r, y: o.y + (p.y - o.y) / l * r, why, tight: true, use }; }, busy = !!D.job;
  if (D.atk && !D.man && D.atk.k !== 'shells') { const K = D.atk, c = Math.cos(K.a), s = Math.sin(K.a), o = -(p.x - K.x) * s + (p.y - K.y) * c, k = (o < 0 ? -1 : 1); if (Math.abs(o) < 90 && K.t < K.end) return { x: p.x - s * k * 160, y: p.y + c * k * 160, why: 'dodge', run: true }; }
  if (D.st === 'fall') { const C = D.cr; return Math.abs(p.y - C.y) < 200 ? { x: p.x, y: C.y + (p.y < C.y ? -300 : 300), why: 'clear', run: true } : { x: p.x + 1, y: p.y, why: 'watch' }; }
  if (D.man) { D.botAim = true; return { x: p.x, y: p.y, why: 'aim', tight: true }; }
  if (D.st === 'prep') {
    if (!D.taken) return sgHeld(D) ? { x: D.x, y: D.y, why: 'clear', keep: 270 } : ring(D, SKY.R + 20, 'take', !busy); if (!D.pw.on) { const b = D.pw.br.filter(q => !q.up).sort((a, c) => d2(a.x, a.y, p.x, p.y) - d2(c.x, c.y, p.x, p.y))[0]; if (b) return ring(b, 24, 'power', !busy); }
    return D.tg.run ? { x: D.tg.x + 70, y: D.tg.y + 60, why: 'track', keep: 90 } : ring(D.tg, 60, 'track', true);
  }
  if (D.brk && (busy || !nearestAlien(p.x, p.y, 0, 150))) return ring(D, SKY.R + 20, 'repair', !busy); if (D.brk || D.loaded && !(D.sh.mode === 'pass' && D.sh.over > 0)) return { x: D.x, y: D.y, why: 'guard', keep: 170 };
  if (D.loaded) return ring(D, SKY.R + 20, 'man', true); if (D.shot || D.shells.every(c => c.used)) return { x: D.x, y: D.y, why: 'guard', keep: 150 };
  if (D.shells.includes(carrying())) return ring(D, SKY.R + 20, 'carry', false);
  const c = D.shells.filter(q => !q.used).sort((a, b) => d2(a.x, a.y, p.x, p.y) - d2(b.x, b.y, p.x, p.y))[0]; return Object.assign(ring(c, 20, 'shell', true));
}

if (typeof pl25Shadows === 'function') pl25Shadows('sgDrawMag', 'sgDrawShell');
mxAdd({
  id: 'skygun', kind: 'main', fac: ['tithe'], room: () => 6, gen: sgGen, keep: sgKeep, solid: sgSolid, start: sgStart, update: sgUpdate, interact: sgInteract,
  carried: w => (w.skygun.shells || []).find(c => c.carried) || null,
  done: w => w.skygun.st === 'done', done3: w => w.skygun.st === 'prep' ? 0 : w.skygun.hits,
  win: w => { const D = w.skygun; D.st = 'done'; D.hits = 3; D.doneT = 99; D.T.dead = true; D.man = false; D.atk = D.job = D.shot = null; D.taken = D.pw.on = D.tg.on = D.tg.done = true; D.sh.mode = 'wreck'; D.sh.x = D.cr.x1; D.sh.y = D.cr.y1; D.lt.forEach(l => { l.on = false; }); for (const c of D.shells) { c.used = true; c.carried = false; } },
  busy: w => { const D = w.skygun; return D.st === 'war' || D.st === 'fall' || D.tg.run || D.pw.left > 0; },
  cards: sgCards, points: sgPoints, draw: sgDraw, air: sgAir, sky: sgSky, marks: sgMarks, lights: sgLights, shot: sgShot, bot: sgBot,
  short: w => w.skygun.st === 'prep' ? 'GUN ' + sgDone3(w.skygun) + '/3' : w.skygun.st === 'done' ? 'SHIP ✓' : 'HITS ' + w.skygun.hits + '/3', stat: w => ['Hits', w.skygun.hits + '/3'],
  brief: (w, objRow) => { sgIcons(); return objRow('o', 'skygun', 'Down the warship', 'Take the sky gun · Give it power and a fix · Put three shells into the warship'); },
  icon: (cls, text) => /SKY HAMMER|GUN ARMOUR|BREAKERS|TRACKING/.test(text) ? 'skygun' : null,
  mini: (w, c, k, pulse) => sgMini(w, c, k, pulse), tactical: (w, c, ox, oy, k, label, pulse) => sgMini(w, c, k, pulse, ox, oy),
  sheets: (w, L) => L.push('prop-batbase', 'prop-batgun', 'prop-shell', 'prop-bunker', 'prop-crates', 'obj-uplink', 'obj-dish'),
});
