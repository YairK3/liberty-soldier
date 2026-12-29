/* ===================== main objective 'convoy' (mission 4, The Long Haul) =====================
   A crawling hauler carries a reactor along a fixed road to a dead lighthouse. E at its flank starts it; it rolls only while the soldier is
   within CONVOY.NEAR. Four stops lie on the road and every one can be dealt with before the hauler gets there (then it doesn't stop at all):
     block   a barricade: any blast, or E to set a charge
     part    a track breaks: fetch the spare wheel from a wreck beside the road (the only one that can't be done early)
     ambush  enemies lie in wait beside a mined stretch: thin them out first and the mines are swept, or it goes off under the hauler
     gate    (Tithe) a toll gate: arrow code at its console, or blow up one of the two pylons
     leak    (Swarm) a burning fuel trail creeps up from behind: cut a firebreak across it
   Then the last stretch, chased, into the dock: the lighthouse lights up and its pulse burns everything around it.

   w.convoy = C (06f-plan: gen writes path, stops and dock; start resets everything else)
     C.path   points every 16 units { x, y }; C.L its length; C.s how far along the hauler's middle is; C.x, y, ang from it
     C.st     idle -> roll -> dock (docking, C.dockT) -> done;  C.why = why it stands still, C.v = speed right now
     C.hp     one hull shared by two siege targets (front and rear half, C.T); C.burn > 0 = seconds left to put the fire out
     C.stops  { k, s (front of the hauler stops here), x, y, done, ... }
     C.cart   the gun cart on the tow bar: a normal emplacement (05c) that is moved along every frame, so manning, heat and drawing come free
   Fairness: with the hull at 0 the hauler burns for CONVOY.BURN seconds instead of being lost; the clock and all damage wait while the
   soldier is dead or in his pod, and damage is a third while he is out of reach. Drawing: 06h-convoy-art.js. */
const CONVOY = { NEAR: 560, V: 11, FIT: 16, HP: 3200, BURN: [75, 60, 48, 40], S0: 150, NOSE: 86, CART: 142, DOCKR: 760, NAME: { block: 'ROADBLOCK', part: 'BROKEN TRACK', ambush: 'AMBUSH?', gate: 'TOLL GATE', leak: 'FUEL FIRE' } };

/* ---------- the road ---------- */
/* cheapest way over a 40-unit grid from every uplink slot; a rock only costs, and the few in the way are cleared out of the road */
function cvRoute(w, slots, relax) {
  const S = 40, n = Math.floor(w.W / S), m = Math.floor(w.H / S), N = n * m, cost = new Float32Array(N), hard = [], nest = [230, 150, 90][relax], out = [];
  for (const q of w.pools.concat(w.maws)) hard.push([q.x, q.y, q.r + 74]);
  for (const q of w.nests) hard.push([q.x, q.y, (q.creepR || 220) + nest]);
  for (const q of w.props) hard.push([q.x, q.y, 120]);
  for (const q of [w.tower, w.blackbox, w.roost]) if (q) hard.push([q.x, q.y, 190]);
  hard.push([w.start.x, w.start.y, 190], [w.extract.x, w.extract.y, 300]);
  const hit = (x, y) => { for (const q of hard) if (d2(x, y, q[0], q[1]) < q[2] * q[2]) return true; return x < 270 || y < 270 || x > w.W - 270 || y > w.H - 270; };
  for (let i = 0; i < N; i++) { const x = (i % n + 0.5) * S, y = ((i / n | 0) + 0.5) * S; let c = hit(x, y) ? 0 : 1; if (c) for (const r of w.rocks) if (d2(x, y, r.x, r.y) < (r.r + 58) ** 2) c += r.r / 7; cost[i] = c; }
  const lo = CONVOY.S0 + 2260, hi = CONVOY.S0 + (relax ? 2780 : 2640); let best = null; // rounding the corners off takes about a tenth
  for (const s of slots) {
    const D = new Float64Array(N).fill(1e9), P = new Int32Array(N).fill(-1), Len = new Float32Array(N), Q = [], at = (s.x / S | 0) + (s.y / S | 0) * n;
    const push = (i, d) => { let k = Q.length; Q.push([d, i]); while (k) { const u = (k - 1) >> 1; if (Q[u][0] <= Q[k][0]) break; const t = Q[u]; Q[u] = Q[k]; Q[k] = t; k = u; } };
    const pop = () => { const r = Q[0], e = Q.pop(); if (Q.length) { Q[0] = e; let k = 0; for (;;) { let c = 2 * k + 1; if (c >= Q.length) break; if (c + 1 < Q.length && Q[c + 1][0] < Q[c][0]) c++; if (Q[k][0] <= Q[c][0]) break; const t = Q[c]; Q[c] = Q[k]; Q[k] = t; k = c; } } return r; };
    if (!cost[at]) continue; D[at] = 0; push(at, 0);
    while (Q.length) {
      const [d, i] = pop(); if (d > D[i]) continue; const x = i % n, y = i / n | 0;
      for (let k = 0; k < 8; k++) { const dx = [1, 1, 0, -1, -1, -1, 0, 1][k], dy = [0, 1, 1, 1, 0, -1, -1, -1][k], j = i + dx + dy * n; if (x + dx < 0 || x + dx >= n || y + dy < 0 || y + dy >= m || !cost[j]) continue; const l = Math.hypot(dx, dy), e = d + l * cost[j]; if (e < D[j]) { D[j] = e; P[j] = i; Len[j] = Len[i] + l * S; push(j, e); } }
    }
    for (let i = 0; i < N; i++) {
      if (D[i] >= 1e9 || Len[i] < lo || Len[i] > hi) continue; const x = (i % n + 0.5) * S, y = ((i / n | 0) + 0.5) * S;
      if (x < 480 || y < 480 || x > w.W - 480 || y > w.H - 480 || w.nests.some(q => d2(x, y, q.x, q.y) < 620 * 620 * (relax ? 0.6 : 1))) continue;
      const e = Math.hypot(x - w.extract.x, y - w.extract.y); if (e < 480) continue;
      const v = Math.abs(e - 750) + 0.45 * Math.hypot(s.x - w.start.x, s.y - w.start.y) + (D[i] - Len[i] / S) * 8; if (!best || v < best.v) best = { v, i, P, n, s };
    }
  }
  if (!best) return null;
  for (let i = best.i; i >= 0; i = best.P[i]) out.push([(i % best.n + 0.5) * S, ((i / best.n | 0) + 0.5) * S]);
  out.reverse(); out[0] = [best.s.x, best.s.y];
  let pts = out.filter((q, i) => i % 4 === 0 || i === out.length - 1); // round it off, unless that cuts a corner over something hard
  for (let k = 0; k < 3; k++) { const r = [pts[0]]; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1]; r.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } r.push(pts[pts.length - 1]); pts = r; }
  const path = []; let left = 0; // every 16 units
  for (let i = 0; i + 1 < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[i + 1], l = Math.hypot(bx - ax, by - ay); let t = left; for (; t < l; t += 16) path.push({ x: ax + (bx - ax) * t / l, y: ay + (by - ay) * t / l }); left = t - l; }
  return path;
}
function cvAt(C, s, o = {}) { // point and direction `s` along the road; past either end it goes straight on
  const P = C.path, n = P.length - 1, f = s / 16, i = clamp(Math.floor(f), 0, n - 1), a = P[i], b = P[i + 1], t = f - i;
  o.x = a.x + (b.x - a.x) * t; o.y = a.y + (b.y - a.y) * t; o.ang = Math.atan2(b.y - a.y, b.x - a.x); return o;
}
function cvPose(C, s, half, o) { const a = cvAt(C, s + half, CV_A), b = cvAt(C, s - half, CV_B); o.x = (a.x + b.x) / 2; o.y = (a.y + b.y) / 2; o.ang = Math.atan2(a.y - b.y, a.x - b.x); return o; }
const CV_A = {}, CV_B = {};
const cvSide = (q, along, side) => ({ x: q.x + Math.cos(q.ang) * along - Math.sin(q.ang) * side, y: q.y + Math.sin(q.ang) * along + Math.cos(q.ang) * side });

function cvGen(w, level, c) {
  const path = cvRoute(w, c.slots, 0) || cvRoute(w, c.slots, 1) || cvRoute(w, c.slots, 2) || (() => { const s = c.slots[0], dx = s.x < w.W / 2 ? 1 : -1, r = []; for (let i = 0; i < 120; i++) r.push({ x: s.x + dx * i * 16, y: s.y }); return r; })();
  const C = w.convoy = { x: 0, y: 0, path, L: (path.length - 1) * 16, stops: [], dock: null }, mach = w.faction === 'tithe', free = (x, y, r) => x > 200 && y > 200 && x < w.W - 200 && y < w.H - 200 && ![...w.pools, ...w.maws].some(q => d2(x, y, q.x, q.y) < (q.r + r) ** 2);
  const end = cvPose(C, C.L, 60, {}); let T = null;
  for (const [a, b] of [[150, 0], [140, 90], [140, -90], [40, 160], [40, -160]]) { T = cvSide(end, a, b); if (free(T.x, T.y, 70)) break; }
  C.dock = { x: end.x, y: end.y, ang: end.ang, T };
  const kinds = ['block', 'part', 'ambush', mach ? 'gate' : 'leak'], at = [0.17, 0.4, 0.62, 0.83], cut = [];
  kinds.forEach((k, i) => {
    const s = CONVOY.S0 + (C.L - CONVOY.S0) * at[i] + (c.rnd() - 0.5) * 60, q = cvPose(C, k === 'gate' ? s + CONVOY.NOSE + 22 : s, 30, {}), o = { k, s, x: q.x, y: q.y, ang: q.ang };
    const beside = (lo, hi, pad) => { for (let j = 0; j < 160; j++) { const sd = c.rnd() < 0.5 ? -1 : 1, z = cvSide(q, (c.rnd() - 0.5) * 220, sd * (lo + c.rnd() * (hi - lo))); if (free(z.x, z.y, pad) && !w.nests.some(n => d2(n.x, n.y, z.x, z.y) < 380 * 380) && segClear(w, q.x, q.y, z.x, z.y, 14) && !path.some(v => d2(v.x, v.y, z.x, z.y) < (lo * 0.8) ** 2)) return z; } return cvSide(q, 0, lo); };
    if (k === 'part') o.stash = beside(270, 380, 50);
    if (k === 'gate') { o.py = [cvSide(q, 0, -62), cvSide(q, 0, 62)]; o.con = beside(150, 230, 40); }
    if (k === 'ambush') { o.nests = [1, -1].map(v => cvSide(q, 40 * v, v * 215)); o.mines = [-34, -12, 12, 34].map((v, j) => cvSide(q, j % 2 ? 16 : -16, v)); }
    C.stops.push(o);
  });
  for (const r of w.rocks) if (path.some(q => d2(q.x, q.y, r.x, r.y) < (r.r + 56) ** 2) || [[C.dock, 120], [T, 80]].concat(C.stops.flatMap(o => [[o, 100]].concat(o.stash ? [[o.stash, 50]] : [], o.con ? [[o.con, 46]] : []))).some(([q, z]) => d2(q.x, q.y, r.x, r.y) < (r.r + z) ** 2)) cut.push(r);
  outCutRocks(w, cut); C.cut = cut.length;
  cvPose(C, CONVOY.S0, 50, C);
}
function cvKeep(w) {
  const C = w.convoy; if (C.kp) return C.kp; const o = [];
  for (let s = 0; s <= C.L; s += 80) { const q = cvAt(C, s, {}); o.push([q.x, q.y, 78]); }
  o.push([C.dock.x, C.dock.y, 130], [C.dock.T.x, C.dock.T.y, 90]); for (const q of C.stops) { if (q.stash) o.push([q.stash.x, q.stash.y, 56]); if (q.con) o.push([q.con.x, q.con.y, 50]); }
  return C.kp = o;
}

/* ---------- mission start ---------- */
function cvStart(w) {
  cvIcons(); const C = w.convoy;
  Object.assign(C, { st: 'idle', s: CONVOY.S0, v: 0, why: '', hp: cvHull(), max: cvHull(), burn: 0, burns: 0, burnMax: 0, job: null, flash: 0, t: 0, seen: false, away: false, waveT: 0, idx: 0, calls: 0, dockT: 0, roll: 0, soundT: 0, pullT: 0, stuck: 0, cart: null, cartT: 0, rush: 0, pulse: null, trailT: 0, passed: 0, scanT: 0, farT: 0 });
  cvPose(C, C.s, 50, C);
  for (const q of C.stops) Object.assign(q, { done: false, seen: false, here: false, t: 0, hp: 420, left: 0, armed: 0, unlocked: false, foes: null, sprung: false, sweep: false, part: null, fit: 0, code: mxCode(q.k === 'gate' ? 5 : 4), head: 'OPEN THE TOLL GATE', label: '', open: 0, fire: 0, cut: null, pyhp: [320, 320], phase: 0 });
  C.T = [1, -1].map(v => { const T = { x: 0, y: 0, r: 34, max: C.max, dead: true, v, get hp() { return C.hp; }, hurt: d => cvHurt(C, d) }; MX.siege.push(T); return T; });
  cvPlace(C);
}
function cvPlace(C) {
  cvPose(C, C.s, 50, C); const ca = Math.cos(C.ang), sa = Math.sin(C.ang);
  for (const T of C.T) { T.x = C.x + ca * T.v * 42; T.y = C.y + sa * T.v * 42; T.dead = C.st !== 'roll' || C.burn > 0; }
  const e = C.cart; if (e && e.hp > 0) {
    const q = cvPose(C, C.s - CONVOY.CART, 14, CV_C), p = G.player, dx = q.x - e.x, dy = q.y - e.y; e.x = q.x; e.y = q.y; e.base = q.ang; e.life = e.maxLife; e.cang = q.ang;
    if (p.emp === e) { p.x += dx; p.y += dy; const a = p.x - e.x, b = p.y - e.y, l = Math.hypot(a, b); if (l > e.d.seat + 14) { p.x = e.x + a / l * e.d.seat; p.y = e.y + b / l * e.d.seat; } }
  }
}
const CV_C = {};
function cvHurt(C, dmg) {
  if (C.st !== 'roll' || C.burn > 0) return;
  C.hp -= dmg * (C.away ? 0.33 : 1); C.flash = 0.12; if (Math.random() < 0.3) AU.play('metalhit', 0, C.x, C.y);
  if (C.hp < C.max * 0.35 && !C.low) { C.low = true; msg('Hauler badly damaged: repair it at its side', '#ff8a4a'); AU.play('alarm'); } else if (C.hp > C.max * 0.5) C.low = false;
  if (C.hp > 0) return;
  if (C.away) { C.hp = 1; return; }
  C.hp = 0; C.burnMax = C.burn = Math.max(20, CONVOY.BURN[clamp(G.diffIdx | 0, 0, 3)] - 14 * C.burns); C.burns++; C.job = null;
  msg('Hauler on fire: put it out at its side!', '#ff5a3c'); AU.play('siren'); AU.play('boom', 0, C.x, C.y); G.shake = Math.max(G.shake, 9); addLight(C.x, C.y, 420, '255,140,60', 0.5, 1);
  storyLine(C.burns === 1 ? 'Varga: "Fire on the deck! If that reaches the reactor there is no convoy. Extinguisher is on the flank!"' : 'Oath Actual: "She is burning again, and faster. Get to her."');
}
const cvHull = () => Math.round(CONVOY.HP * (1 + 0.05 * Math.min(14, Math.max(0, G.level - 4))));
const cvLvl = () => Math.min(7, lvlScale(G.level)); // later sectors already bring tougher bugs, so the waves stop growing
const cvNear = (o, p, r) => d2(o.x, o.y, p.x, p.y) < r * r;
const cvNext = C => C.stops.find(q => !q.done);
const cvFace = C => C.s + CONVOY.NOSE; // where its blade is on the road
function cvFlank(C, x, y) { // distance from the hauler's body, and whether that is its side
  const dx = x - C.x, dy = y - C.y, a = dx * Math.cos(C.ang) + dy * Math.sin(C.ang), b = -dx * Math.sin(C.ang) + dy * Math.cos(C.ang);
  return Math.hypot(Math.max(0, Math.abs(a) - 80), Math.max(0, Math.abs(b) - 34));
}

/* ---------- what E does here: { k, o, label } or null; the prompt, the key and the test bot all read this ---------- */
const CV_JOB = { charge: [2.4, 'SETTING THE CHARGE'], out: [4, 'PUTTING THE FIRE OUT'], fix: [0, 'REPAIRING'], cut: [1.8, 'CUTTING A FIREBREAK'] };
function cvUse(C, p) {
  if (p.dead || p.dropT > 0 || p.mech || p.car || p.emp || G.termPanel || G.result != null || C.job) return null;
  const at = cvFlank(C, p.x, p.y) < 44;
  if (C.st === 'idle') return at ? { k: 'start', o: C, label: 'START THE CONVOY' } : null;
  if (C.st !== 'roll') return null;
  if (C.burn > 0) return at ? { k: 'out', o: C, label: 'PUT THE FIRE OUT' } : null;
  for (const q of C.stops) {
    if (q.done) continue;
    if (q.k === 'block' && !q.armed && cvNear(cvBlockAt(C, q), p, 92)) return { k: 'charge', o: cvBlockAt(C, q), q, label: 'SET A CHARGE' };
    if (q.k === 'gate' && !q.unlocked && cvNear(q.con, p, 46)) return { k: 'code', o: q.con, q, label: 'ENTER THE CODE' };
    if (q.k === 'leak' && q.here) { const f = cvTrail(C, q, p); if (f) return { k: 'cut', o: f, q, label: 'CUT A FIREBREAK' }; }
  }
  if (at && C.hp < C.max * 0.97 && !(C.cart && cvNear(C.cart, p, 56))) return { k: 'fix', o: C, label: 'REPAIR THE HAULER' };
  return null;
}
function cvBlockAt(C, q) { return q.at || (q.at = cvAt(C, q.s + CONVOY.NOSE + 42, {})); }
function cvInteract(w, p) {
  const C = w.convoy, u = cvUse(C, p); if (!u) return false;
  if (u.k === 'start') cvBegin(C);
  else if (u.k === 'code') { u.q.x0 = u.q.x; return mxPanel(u.q); }
  else { C.job = { k: u.k, o: u.o, q: u.q, t: 0, T: CV_JOB[u.k][0] }; AU.play('empmount', 0, p.x, p.y); }
  return true;
}
function cvDoJob(C, dt, p, alive) {
  const J = C.job; if (!J) return;
  const ok = alive && !p.mech && !p.car && !p.emp && (J.o === C ? cvFlank(C, p.x, p.y) < 62 : cvNear(J.o, p, J.k === 'charge' ? 108 : 60)) && !(J.q && J.q.done);
  if (!ok) { C.job = null; if (alive && J.k !== 'fix') msg('Too far away: work stopped', '#ff9a6a'); return; }
  const b = J.t; J.t += dt; if ((b * 3 | 0) !== (J.t * 3 | 0)) { AU.play(J.k === 'out' ? 'gas' : 'acclip', 0, p.x, p.y); if (J.k !== 'out') sparkHit(p.x + Math.cos(p.ang) * 16, p.y + Math.sin(p.ang) * 16, rand(-1, 1), 1, 3, 'a'); }
  if (J.k === 'out') { const a = Math.atan2(C.y - p.y, C.x - p.x); if (Math.random() < dt * 40) { const q = part(p.x + Math.cos(a) * 14, p.y + Math.sin(a) * 14 + cvLift(p, 24), Math.cos(a + rand(-0.3, 0.3)) * 150, Math.sin(a + rand(-0.3, 0.3)) * 150, 0.6, 7, 'rgba(236,242,246,.5)', 0.94, 26); q.kind = 3; } }
  if (J.k === 'fix') { C.hp = Math.min(C.max, C.hp + C.max * 0.06 * dt); if (C.hp >= C.max) { C.job = null; msg('Hauler repaired', '#7dff8a'); AU.play('done'); } return; }
  if (J.t < J.T) return;
  C.job = null;
  if (J.k === 'charge') { J.q.armed = 3.5; msg('Charge set: get back!', '#ff5a3c'); AU.play('armed', 0, J.o.x, J.o.y); }
  else if (J.k === 'cut') { J.q.cut = J.o.s; msg('Firebreak cut: it burns out there', '#7dff8a'); AU.play('ram', 1, p.x, p.y); }
  else { C.burn = 0; C.hp = C.max * 0.45; C.low = false; msg('Fire out: she still rolls', '#7dff8a'); AU.play('mechboot', 0, C.x, C.y); for (let i = 0; i < 16; i++) { const q = part(C.x + rand(-60, 60), C.y + rand(-24, 24) + cvLift(C, 30), rand(-20, 20), -rand(20, 40), rand(1, 2), rand(8, 14), 'rgba(224,232,238,.4)', 0.97, 20); q.kind = 3; } }
}
function cvBegin(C) {
  C.st = 'roll'; C.waveT = 22; C.t = 0; cvCart(C); cvPlace(C);
  msg('Convoy rolling: stay close, or scout the road ahead', '#ffd23c'); AU.play('mechboot', 0, C.x, C.y); AU.play('siren'); G.shake = Math.max(G.shake, 5);
  storyLine('Varga: "Forty tonnes of reactor for a lighthouse that has been dark nine years. Slow is fine. Stopped is not."');
}
function cvCart(C) { // the gun cart, new or replaced
  const q = cvPose(C, C.s - CONVOY.CART, 14, {}), e = spawnEmplace('hmgnest', q.x, q.y, q.ang + Math.PI); e.convoy = true; e.cang = q.ang; C.cart = e; C.cartT = 0;
}

/* ---------- enemies ---------- */
function cvFoes(C, r) { let n = 0; for (const a of G.aliens) if (a.hp > 0 && (a.aggro || a.siege || a.rally) && !a.colo && d2(a.x, a.y, C.x, C.y) < r * r) n++; return n; }
/* a drop or breach beside the road, warned by its own marks; cvPull sends most of it at the hauler */
function cvWave(C, n, back) {
  const p = G.player, near = cvFoes(C, 900), sc = (C.away ? 0.5 : 1) * (near > 16 ? 0 : near > 9 ? 0.6 : 1); if (!sc) return false;
  for (let i = 0; i < 30; i++) {
    const a = back ? C.ang + Math.PI + rand(-0.8, 0.8) : C.ang + rand(-2.2, 2.2), d = rand(360, 480), x = C.x + Math.cos(a) * d, y = C.y + Math.sin(a) * d;
    if (!freeSpot(x, y, 40) || d2(x, y, p.x, p.y) < 240 * 240 || d2(x, y, G.world.start.x, G.world.start.y) < 200 * 200) continue;
    startBreach(x, y, Math.max(3, n * G.diff.group * sc * (G.diffIdx > 1 ? 1.3 : 1))); C.calls++; return true;
  }
  return false;
}
function cvPull(C, dt) {
  C.pullT -= dt; if (C.pullT > 0) return; C.pullT = 0.8; if (C.burn > 0 || C.st !== 'roll') return;
  const n = 3 + Math.round(cvLvl() * 0.3) + (G.diffIdx > 1 ? 2 : 0); for (const T of C.T) siegePull(T, 560, n);
}

/* ---------- the stops ---------- */
function cvPass(C, q, text) { // a stop dealt with: supplies off the deck, and the cart comes back if it was lost
  if (q.done) return; q.done = true; C.passed++; C.why = '';
  msg(text, '#7dff8a'); AU.play('done');
  const p = G.player; if (!p.dead) { replenish(p, 0.6); p.nades = Math.max(p.nades, Math.min(maxNades(), p.nades + 2)); p.stims = Math.max(p.stims, Math.min(maxStims(), p.stims + 1)); }
  if (C.passed === 2) grantBonus('napalm2', 2);
  if (C.cart && C.cart.hp <= 0) cvCart(C);
  if (q.here) { C.hp = Math.min(C.max, C.hp + C.max * 0.12); storyLine({ block: 'Varga: "Road\'s open. I packed ammo in the side locker, help yourself."', part: 'Varga: "Track\'s back on. Ugly, but it turns."', ambush: 'Varga: "Is that all they brought?"', gate: 'Varga: "Toll\'s waived. Rolling."', leak: 'Varga: "Leak is plugged. Nobody light anything."' }[q.k]); }
}
function cvTrail(C, q, p) { // nearest point of the fuel trail to p between the fire and the cart, if he can reach it
  let b = null, bd = 50 * 50; const c = q.c || (q.c = {}); if (q.cut != null) return null;
  for (let s = q.fire + 24; s < C.s - CONVOY.CART - 16; s += 14) { cvAt(C, s, c); const d = d2(c.x, c.y, p.x, p.y); if (d < bd) { bd = d; b = { x: c.x, y: c.y, s }; } }
  return b;
}
function cvStops(C, dt, p, alive, w) {
  for (const q of C.stops) {
    q.open = q.done ? Math.min(1, q.open + dt * 0.7) : q.open;
    if (q.k === 'ambush') cvAmbush(C, q, dt, p, alive);
    if (q.done) { if (q.k === 'leak' && q.fire < q.cut) cvFire(C, q, dt); continue; }
    const at = q.k === 'block' ? cvBlockAt(C, q) : q, ahead = q.s - C.s;
    if (!q.seen && ahead < 640) { q.seen = true; cvWarn(q); }
    if (q.k === 'block') {
      if (q.armed > 0) { const b = q.armed; q.armed -= dt; if ((b * 2 | 0) !== (q.armed * 2 | 0)) AU.play('chargetick', q.armed < 1 ? 1 : 0, at.x, at.y); if (q.armed <= 0) { q.hp = 0; G.blastSrc = 'your own charge'; explode(at.x, at.y, 105, 300, true); G.blastSrc = null; } }
      if (q.hp <= 0) { blastFx(at.x, at.y, 80); decal(at.x, at.y, 60, '', 4); for (let i = 0; i < 22; i++) { const z = part(at.x + rand(-40, 40), at.y + rand(-20, 20), rand(-120, 120), rand(-120, 120), rand(0.8, 1.5), rand(3, 7), '#5a5650', 0.985); z.kind = 1; z.h = 6; z.vh = rand(160, 380); } cvPass(C, q, 'Road cleared'); }
    }
    if (q.k === 'gate') {
      if (G.termPanel && G.termPanel.t === q && (!alive || !cvNear(q.con, p, 80))) G.termPanel = null;
      if (q.unlocked || q.pyhp.some(h => h <= 0)) { AU.play('shielddown', 0, q.x, q.y); cvPass(C, q, q.unlocked ? 'Toll gate open' : 'Toll gate destroyed'); if (G.termPanel && G.termPanel.t === q) G.termPanel = null; }
      else if (!q.foes && (cvNear(q, p, 900) || ahead < 700)) cvGuards(q, q.con, 3 + Math.round(G.diff.group), 70);
    }
    const front = C.s >= q.s - 1; // the hauler is here
    if (!front || q.done) continue;
    if (!q.here) {
      q.here = true; q.t = 0;
      if (q.k === 'part') { q.part = { x: q.stash.x, y: q.stash.y, carried: false, cool: 0, dropped: false }; msg('Track broken: fetch the spare wheel from the wreck', '#ffb21e'); AU.play('crash', 1, C.x, C.y); AU.play('alarm'); G.shake = Math.max(G.shake, 7); cvTrackFx(C); storyLine('Varga: "Threw a track! There is a dead truck off the road, take its drive wheel."'); }
      else if (q.k === 'leak') { q.fire = Math.max(0, C.s - CONVOY.CART - 420); msg('Fuel leak: fire on the road behind! Cut the trail', '#ff7a3a'); AU.play('alarm'); AU.play('napalm', 0, cvAt(C, q.fire, CV_A).x, CV_A.y); storyLine('Varga: "We are leaking, and something lit it. Scrape a gap in the trail before it finds us!"'); }
      else if (q.k === 'block') msg('Roadblock: blow it up, or set a charge', '#ffb21e');
      else if (q.k === 'gate') { msg('Toll gate shut: enter the code, or blow up a pylon', '#ffb21e'); AU.play('dropalarm'); }
      if (q.k !== 'ambush') C.waveT = Math.min(C.waveT, q.k === 'part' ? 9 : 5);
    }
    q.t += dt;
    if (q.k === 'part') cvPart(C, q, dt, p, alive);
    if (q.k === 'leak') cvFire(C, q, dt);
  }
}
function cvWarn(q) {
  if (q.k === 'block') { msg('Roadblock ahead', '#ffd23c'); storyLine('Varga: "Somebody piled half a town on the road. Run ahead and blow it, and we never touch the brakes."'); }
  if (q.k === 'ambush') { msg('Something waits beside the road: scout ahead', '#ffb21e'); storyLine('Oath Actual: "Quiet ahead, and mines on the road. Clear out whoever laid them before the hauler gets there."'); }
  if (q.k === 'gate') { msg('Toll gate ahead', '#ffd23c'); storyLine('Varga: "The Tithe put a toll on a public road. The console is off to the side. So are the guards."'); }
}
function cvGuards(q, c, n, r) { // enemies that lie in wait: idle until they see the soldier (or the ambush goes off)
  const T = G.faction === MACH_ID ? ['bailiff', 'shear', 'bailiff', 'shear'] : ['skitter', 'hunter', 'skitter', 'spitter']; q.foes = q.foes || [];
  for (let i = 0; i < n; i++) { const a = i / n * TAU, s = missionSpot(G.world, c.x + Math.cos(a) * r, c.y + Math.sin(a) * r * 0.8, 18), b = spawnAlien(T[i % 4], s.x, s.y, false, true); if (b) { b.emerge = 0; b.hx = b.x; b.hy = b.y; b.cv = true; q.foes.push(b); } }
}
function cvAmbush(C, q, dt, p, alive) {
  if (!q.foes) { if (q.done || !(d2(q.x, q.y, p.x, p.y) < 1050 * 1050 || q.s - C.s < 800) || C.st !== 'roll') return; const n = Math.max(3, Math.round((3.4 + cvLvl() * 0.3) * G.diff.group)); for (const c of q.nests) cvGuards(q, c, n, 54); q.n0 = q.foes.length; return; }
  for (const a of q.foes) if (a.hp > 0 && !a.aggro && !a.rally && d2(a.x, a.y, a.hx, a.hy) > 60 * 60) { a.wx = a.hx; a.wy = a.hy; a.wanderT = 2; }
  q.left = 0; for (const a of q.foes) if (a.hp > 0) q.left++;
  if (q.done) return;
  if (!q.sprung) {
    if (q.left <= Math.max(1, q.n0 * 0.34)) { q.sweep = true; cvPass(C, q, 'Ambush broken up: mines swept (+2 samples)'); G.carried.c += 2; return; }
    if (C.s < q.s - 60 || C.why) return;
    q.sprung = q.here = true; q.t = 0; C.hp = Math.max(C.max * 0.12, C.hp - C.max * [0.12, 0.17, 0.22, 0.26][G.diffIdx | 0]); C.flash = 0.4; // never the last blow
    for (const m of q.mines) { blastFx(m.x, m.y, 60); decal(m.x, m.y, 34, '', 4); if (alive && d2(m.x, m.y, p.x, p.y) < 70 * 70) hurtPlayer(22 * G.diff.dmg, false, m.x, m.y); }
    AU.play('bigboom', 0, q.x, q.y); AU.play('alarm'); G.shake = Math.max(G.shake, 14); msg('AMBUSH! Clear them off the hauler', '#ff5a3c'); storyLine('Varga: "Mines! They are on both sides, get them off her!"');
    for (const a of q.foes) if (a.hp > 0) { a.aggro = true; a.sus = 1; } siegeSend(C.T[0], q.foes.filter((a, i) => i % 3)); cvWave(C, 5, true); C.waveT = 24;
    return;
  }
  q.t += dt; const need = q.left; if (need <= 1 && cvFoes(C, 420) <= 2 || q.t > 45) cvPass(C, q, 'Ambush beaten');
}
function cvPart(C, q, dt, p, alive) {
  if (q.fit > 0) { const b = q.fit; if (!C.away && C.burn <= 0) q.fit -= dt; if ((b / 1.6 | 0) !== (q.fit / 1.6 | 0)) { AU.play('acclip', 0, C.x, C.y); const z = cvSide(C, 44, 36); sparkHit(z.x, z.y, rand(-1, 1), 1, 4, 'a'); } if (q.fit <= 0) { AU.play('spinup', 0, C.x, C.y); cvPass(C, q, 'Track repaired'); } return; }
  const o = q.part; if (o.cool) o.cool = Math.max(0, o.cool - dt);
  if (o.carried) { o.x = p.x; o.y = p.y; if (cvFlank(C, p.x, p.y) < 40 && alive) { o.carried = false; q.part = null; q.fit = CONVOY.FIT; AU.play('ram', 1, C.x, C.y); msg('The crew fits the wheel: hold them off', '#ffd23c'); cvWave(C, 4 + cvLvl() * 0.3, false); C.waveT = 30; } return; }
  if (alive && !p.mech && !p.car && !p.emp && !carrying() && p.diveT <= 0 && p.ragT <= 0 && !o.cool && cvNear(o, p, 30)) { o.carried = true; msg('Drive wheel picked up: bring it to the hauler (E to drop)', '#ffd23c'); AU.play('pickup'); }
}
function cvTrackFx(C) { for (let i = 0; i < 14; i++) { const z = part(C.x + Math.cos(C.ang) * 40, C.y + Math.sin(C.ang) * 40 + 20, rand(-90, 90), rand(-40, 90), 1.2, rand(3, 6), '#4a4c50', 0.98); z.kind = 1; z.h = 6; z.vh = rand(80, 220); } }
function cvFire(C, q, dt) { // the front creeps along the trail; what it passes burns for a while
  const b = q.fire; q.fire += dt * (C.away && !q.done ? 6 : 13.5); const c = cvAt(C, q.fire, CV_A);
  if ((b / 22 | 0) !== (q.fire / 22 | 0)) { G.fires.push({ x: c.x + rand(-5, 5), y: c.y + rand(-5, 5), r: 26, life: 7, max: 7, src: 'burning fuel' }); if (Math.random() < 0.3) AU.play('flameon', 0, c.x, c.y); }
  if (q.done) return;
  if (q.cut != null && q.fire >= q.cut) return cvPass(C, q, 'Fire stopped: leak plugged');
  if (q.fire >= C.s - CONVOY.CART + 20) { // it got there: a hard knock, not the end
    q.cut = q.fire; blastFx(C.x - Math.cos(C.ang) * 70, C.y - Math.sin(C.ang) * 70, 80); AU.play('bigboom', 0, C.x, C.y); G.shake = Math.max(G.shake, 12); C.hp = Math.max(C.max * 0.08, C.hp - C.max * 0.3); C.flash = 0.4;
    cvPass(C, q, 'The fire reached the hauler: heavy damage'); }
}
function cvBlast(w, x, y, r, dmg) {
  const C = w.convoy; if (C.st !== 'roll') return;
  for (const q of C.stops) { if (q.done) continue;
    if (q.k === 'block' && cvNear(cvBlockAt(C, q), { x, y }, r + 40)) { q.hp -= Math.max(150, dmg); G.shake = Math.max(G.shake, 4); if (q.hp > 0) msg('Roadblock cracked: once more', '#ffd23c'); }
    if (q.k === 'gate') q.py.forEach((c, i) => { if (cvNear(c, { x, y }, r + 14) && q.pyhp[i] > 0) { q.pyhp[i] -= Math.max(120, dmg); if (q.pyhp[i] > 0) msg('Pylon damaged: once more', '#ffd23c'); else blastFx(c.x, c.y, 60); } });
    if (q.k === 'leak' && q.here && q.cut == null) { const f = cvTrail(C, q, { x, y }); if (f) { q.cut = f.s; msg('The blast tore the trail open: it burns out there', '#7dff8a'); } }
  }
}

/* ---------- every frame ---------- */
function cvUpdate(w, dt, alive) {
  const C = w.convoy, p = G.player; if (G.tut || !C.T) return;
  C.t += dt; C.flash = Math.max(0, C.flash - dt);
  if (!C.seen && alive && cvNear(C, p, 760)) { C.seen = true; if (C.st === 'idle') msg('Hauler ahead: start the convoy when you are ready', '#ffd23c'); }
  if (C.st === 'idle') return;
  if (C.st === 'dock' || C.st === 'done') { cvDocking(C, dt, p, w); return; }
  C.away = !alive || !cvNear(C, p, CONVOY.NEAR + 60);
  cvDoJob(C, dt, p, alive); cvStops(C, dt, p, alive, w); cvPull(C, dt);
  if (C.burn > 0) {
    if (alive) C.burn -= dt * (C.job && C.job.k === 'out' ? 0.3 : 1);
    if (C.burn <= 0 && G.result == null) { C.burn = 0.01; G.result = 'lose'; G.failWhy = 'The hauler burned out on the road'; G.overT = 3.5; msg('Hauler lost. Mission failed', '#ff6b5a'); AU.play('lose'); fx2Kind('b'); explode(C.x, C.y, 150, 200, true); }
  }
  const q = cvNext(C), left = C.L - C.s;
  C.why = C.burn > 0 ? 'burn' : C.away ? 'far' : q && C.s >= q.s - 1 ? q.k : C.stops.some(z => z.k === 'ambush' && z.sprung && !z.done) ? 'ambush' : C.stops.some(z => z.k === 'gate' && z.done && z.open < 1 && Math.abs(z.s - C.s) < 60) ? 'gate' : '';
  if (C.why === 'far' && alive) { C.farT -= dt; if (C.farT <= 0) { C.farT = 25; msg('The hauler waits: you are too far away', '#ffb21e'); } } else C.farT = Math.min(C.farT, 2);
  const want = C.why ? 0 : CONVOY.V * (left < 360 ? 1.7 : 1) * (C.hp < C.max * 0.25 ? 0.75 : 1); C.v += (want - C.v) * Math.min(1, dt * (want ? 0.9 : 3)); if (!want && C.v < 0.3) C.v = 0;
  if (C.v) { const lim = q ? q.s : C.L, d = Math.min(C.v * dt, Math.max(0, lim - C.s)); C.s += d; C.roll += d; cvPlace(C); cvCrush(C, dt); C.trailT -= d; if (C.trailT <= 0) { C.trailT = 13; if (typeof addScar === 'function' && fxOn()) for (const v of [-27, 27]) { const z = cvSide(C, -72, v); decal(z.x, z.y, 8, '', 2); } } } else cvPlace(C);
  // its voice
  const dist = Math.hypot(p.x - C.x, p.y - C.y); if (C.burn <= 0 && !p.car) { AU.loop('engine', 0.3 + 0.25 * (C.v / CONVOY.V), C.x, C.y); AU.tune('engine', 0.08 + 0.2 * (C.v / CONVOY.V)); } if (C.v > 2) G.shake = Math.max(G.shake, 0.9 * clamp(1.2 - dist / 320, 0, 1));
  C.soundT -= dt; if (C.soundT <= 0 && C.v > 2) { C.soundT = rand(2.5, 4.5); AU.play('heavyservo', 0, C.x, C.y); }
  cvSmoke(C, dt);
  // trouble: a wave every so often on the road, quicker while it stands still
  if (!C.away && C.burn <= 0) C.waveT -= dt;
  if (C.waveT <= 0) { const n = 3.4 + cvLvl() * 0.35, ok = cvWave(C, C.why ? n * 0.85 : n, C.why && C.why !== 'ambush' ? false : Math.random() < 0.4); C.waveT = ok ? (C.why ? 27 : 33) * G.diff.wave + rand(0, 6) : 6; }
  if (left < 420 && !C.rush) { C.rush = 1; msg('Lighthouse in sight: last stretch!', '#ffd23c'); AU.play('siren'); storyLine('Varga: "There she is. And there they are. Everything they have left is behind us!"'); cvWave(C, 6 + cvLvl() * 0.4, true); C.waveT = 14; }
  if (left < 200 && C.rush === 1) { C.rush = 2; cvWave(C, 6 + cvLvl() * 0.4, true); C.waveT = 60; }
  if (C.cart && C.cart.hp <= 0 && !C.cartT) { C.cartT = 1; msg('Gun cart lost: the crew fits a new one at the next stop', '#ff9a6a'); }
  if (left <= 0.5 && !q) { C.st = 'dock'; C.dockT = 0; C.job = null; C.burn = 0; cvPlace(C); if (p.emp === C.cart && p.emp) leaveEmplace(p, true); AU.play('tubedrop', 0, C.x, C.y); AU.play('mechboot', 0, C.x, C.y); G.shake = Math.max(G.shake, 9); msg('Docked! Hold on while the lighthouse starts up', '#ffd23c'); storyLine('Oath Actual: "Reactor seated. Nine years dark. Come on."'); }
}
function cvCrush(C, dt) { // anything small in front of the blade goes under it
  C.scanT -= dt; if (C.scanT > 0 || C.v < 6) return; C.scanT = 0.2; const f = cvSide(C, 78, 0), hit = []; queryAliens(f.x, f.y, 50);
  for (let i = 0; i < nearN; i++) { const a = G.aliens[NEAR[i]]; if (a.hp > 0 && a.r < 16 && !a.d.fly && !a.under && d2(a.x, a.y, f.x, f.y) < 44 * 44) hit.push(a); }
  for (const a of hit) { damageAlien(a, 60, Math.cos(C.ang) * 120, Math.sin(C.ang) * 120, false); AU.play('ram', 0, a.x, a.y); }
}
/* the arrival: lamps come on one by one, a held breath, then the light goes up and the pulse runs out over the ground */
function cvDocking(C, dt, p, w) {
  const b = C.dockT; C.dockT += dt; const t = C.dockT, T = C.dock.T, L = 5.2;
  if (C.st === 'dock') {
    for (let i = 0; i < 6; i++) if (b < 0.7 + i * 0.6 && t >= 0.7 + i * 0.6) { AU.play('upload', 0, T.x, T.y); AU.play('tick'); G.shake = Math.max(G.shake, 2 + i); }
    if (b < 4.4 && t >= 4.4) { AU.muffle(1.4); AU.play('chargeready', 0, T.x, T.y); }
    if (t >= L) {
      C.st = 'done'; C.dockT = 100; C.pulse = { r: 20, hit: new Set() }; G.stop = Math.max(G.stop || 0, 0.16); G.flash = Math.max(G.flash || 0, 0.55); G.shake = Math.max(G.shake, 24);
      AU.play('nuke', 0, T.x, T.y); AU.play('sting'); addLight(T.x, T.y, 1700, '190,236,255', 1.4, 1.4);
      msg('Lighthouse online! Its light burns everything near it', '#8fe6ff'); storyLine('Oath Actual: "I can see it from orbit. Every ship out here can. Well hauled, soldier."');
      for (const [x, y, r] of [[60, 40, true], [-50, 60, false], [30, -60, false]]) { const s = missionSpot(w, C.dock.x + x, C.dock.y + y + 40, 12); w.samples.push({ x: s.x, y: s.y, rare: r, taken: false }); }
      G.radarT = Math.max(G.radarT || 0, 40); if (G.phase === 'obj') grantBonus('nuke', 1); checkObjectives();
    }
    return;
  }
  const P = C.pulse; if (!P) return; P.r += dt * 620; if (P.r > CONVOY.DOCKR) { C.pulse = null; return; }
  const hit = []; for (const a of G.aliens) if (a.hp > 0 && !P.hit.has(a) && !a.tut && d2(a.x, a.y, T.x, T.y) < P.r * P.r) { P.hit.add(a); hit.push(a); }
  for (const a of hit) { a.siege = null; if (a.colo || a.alpha) { a.stun = Math.max(a.stun || 0, 3); continue; } const l = Math.hypot(a.x - T.x, a.y - T.y) || 1; damageAlien(a, 4000, (a.x - T.x) / l * 500, (a.y - T.y) / l * 500, false); }
}
function cvWin(w) { const C = w.convoy; if (G.termPanel && C.stops.includes(G.termPanel.t)) G.termPanel = null; C.s = C.L; for (const q of C.stops) { q.done = true; q.open = 1; q.part = null; } C.st = 'done'; C.dockT = 100; C.burn = 0; C.v = 0; C.job = null; C.why = ''; cvPlace(C); }

/* ---------- solids ---------- */
function cvSolid(w) {
  const C = w.convoy, ca = Math.cos(C.ang), sa = Math.sin(C.ang), o = []; for (const v of [-46, 0, 46]) o.push([C.x + ca * v, C.y + sa * v, 34]);
  const D = C.dock; o.push([D.T.x, D.T.y, 40]); for (const v of [-46, 0, 46]) for (const s of [-78, 78]) { const q = cvSide(D, v, s); o.push([q.x, q.y, 11]); }
  for (const q of C.stops) {
    if (q.k === 'gate') { for (const c of q.py) o.push([c.x, c.y, 14]); o.push([q.con.x, q.con.y, 13]); if (!q.done) for (const v of [-40, -20, 0, 20, 40]) { o.push([q.x + (q.py[1].x - q.x) * v / 62, q.y + (q.py[1].y - q.y) * v / 62, 11]); } }
    if (q.k === 'block' && !q.done && C.T) { const b = cvBlockAt(C, q); for (const v of [-36, 0, 36]) { const c = cvSide(b, 0, v); o.push([c.x, c.y, 21]); } }
    if (q.stash) o.push([q.stash.x + 26, q.stash.y - 30, 24]);
  }
  return o;
}

/* ---------- text ---------- */
function cvIcons() {
  if (typeof OBJ_ICON !== 'undefined' && !OBJ_ICON.convoy) OBJ_ICON.convoy = '<path d="M4 16h24v14H4zM30 14h9l6 9v7H30z"/><path class="h" d="M7 19h4v8H7zM14 19h4v8h-4zM21 19h4v8h-4zM33 17h5l4 6h-9z"/><path d="M3 33h18a4 4 0 0 1 0 8H7a4 4 0 0 1-4-8zM27 33h18a4 4 0 0 1-4 8H31a4 4 0 0 1-4-8z"/>';
}
function cvNow(C) { // the one thing to do now
  const p = G.player, q = cvNext(C);
  if (C.st === 'idle') return 'Start it at its side · E';
  if (C.st === 'dock') return 'Lighthouse starting up · ' + Math.max(0, Math.ceil(5.2 - C.dockT)) + ' s';
  if (C.burn > 0) return 'ON FIRE · E at its side';
  if (C.why === 'far') return p.dead || p.dropT > 0 ? 'Waiting for you to land' : 'Waiting for you · come back';
  if (C.why === 'block') return q.armed ? 'Charge set · stand back' : 'Stopped · blow the roadblock';
  if (C.why === 'part') return q.fit > 0 ? 'Crew fitting the wheel · ' + Math.ceil(q.fit) + ' s · hold them off' : q.part && q.part.carried ? 'Stopped · bring the wheel here' : 'Stopped · fetch the spare wheel';
  if (C.why === 'ambush') return 'Stopped · clear the attackers';
  if (C.why === 'gate') return q && q.k === 'gate' && !q.done ? 'Stopped · code at the console, or blow up a pylon' : 'Gate opening';
  if (C.why === 'leak') return q.cut != null ? 'Firebreak cut' : 'Stopped · cut the fuel trail · ' + Math.max(0, Math.ceil((C.s - CONVOY.CART + 20 - q.fire) / 13.5)) + ' s';
  return C.L - C.s < 420 ? 'Rolling · last stretch' : 'Rolling';
}
function cvCards(w, card) {
  const C = w.convoy; if (C.st === 'done') return card('o ok', 'THE LONG HAUL', '✔');
  const S0 = CONVOY.S0, left = Math.max(0, C.L - C.s) / 10, bad = C.why && C.st === 'roll';
  let h = card('o' + (bad ? ' act' : ''), 'THE LONG HAUL', Math.ceil(left) + ' m', cvNow(C), (C.s - S0) / (C.L - S0));
  if (C.st !== 'roll') return h;
  h += card('o sub' + (C.burn > 0 || C.hp < C.max * 0.35 ? ' act' : ''), 'HAULER HULL', C.burn > 0 ? Math.ceil(C.burn) + ' s' : Math.ceil(C.hp / C.max * 100) + '%', C.burn > 0 ? 'Burning: E at its side' : C.hp < C.max * 0.6 ? 'E at its side repairs it' : null, C.burn > 0 ? C.burn / C.burnMax : C.hp / C.max);
  const q = cvNext(C);
  if (q && q.k !== 'part' && q.k !== 'leak' && !q.here && q.s - C.s < 640) h += card('o sub', 'NEXT STOP', Math.max(0, Math.ceil((q.s - C.s) / 10)) + ' m', q.k === 'ambush' ? (q.foes ? q.left + ' lying in wait' : 'Scout ahead') : q.k === 'gate' ? 'Toll gate: open it early' : 'Roadblock: blow it early');
  return h;
}
function cvPoints(w, out) {
  const C = w.convoy; if (C.st === 'done') return; const q = cvNext(C);
  out.push([C.x, C.y, C.burn > 0 ? '#ff4a2a' : '#ffb21e', C.burn > 0 ? 'ON FIRE ' + Math.ceil(C.burn) : 'HAULER', C.burn > 0 ? 3 : 2, 'convoy']);
  if (C.st !== 'roll' || !q) { if (C.st === 'roll') out.push([C.dock.T.x, C.dock.T.y, '#8fe6ff', 'LIGHTHOUSE', 2, 'convoydock']); return; }
  if (q.k === 'part') { if (q.part && !q.part.carried) out.push([q.part.x, q.part.y, '#ffd23c', 'SPARE WHEEL', 3, 'convoystop']); return; }
  if (q.k === 'leak') { if (q.here && q.cut == null) { const c = cvAt(C, q.fire, CV_A); out.push([c.x, c.y, '#ff6a2a', 'FIRE', 3, 'convoystop']); } return; }
  if (q.s - C.s < 700) { const c = q.k === 'gate' ? q.con : q.k === 'block' ? cvBlockAt(C, q) : q; out.push([c.x, c.y, '#ff8a3a', q.k === 'ambush' && q.foes ? 'AMBUSH' : CONVOY.NAME[q.k], 3, 'convoystop']); }
}
function cvMini(w, c, k, pulse, ox = 0, oy = 0, label) {
  const C = w.convoy; c.save(); c.lineCap = c.lineJoin = 'round'; const line = (a, b) => { c.beginPath(); for (let s = a; s <= b; s += 32) { const q = cvAt(C, s, CV_A); s === a ? c.moveTo(ox + q.x * k, oy + q.y * k) : c.lineTo(ox + q.x * k, oy + q.y * k); } c.stroke(); };
  c.lineWidth = label ? 5 : 3; c.strokeStyle = 'rgba(8,10,14,.6)'; line(CONVOY.S0, C.L); c.lineWidth = label ? 2.4 : 1.4;
  if (C.st !== 'done') { c.strokeStyle = '#ffb21e'; c.setLineDash(label ? [7, 6] : [3, 3]); line(C.s, C.L); c.setLineDash([]); } c.strokeStyle = 'rgba(150,165,176,.8)'; line(CONVOY.S0, Math.max(C.s, CONVOY.S0));
  const next = cvNext(C), z = label ? 6 : 2.6;
  for (const q of C.stops) { if (q.k === 'part' || q.k === 'leak') { if (!q.here || q.done) continue; } const x = ox + q.x * k, y = oy + q.y * k, on = q === next; c.fillStyle = q.done ? '#6a7a84' : on ? (pulse > 0.5 ? '#ff6a2a' : '#ffb21e') : '#d8894a'; c.beginPath(); c.moveTo(x, y - z); c.lineTo(x + z, y); c.lineTo(x, y + z); c.lineTo(x - z, y); c.fill(); if (label && !q.done && !(on && C.st === 'roll' && q.s - C.s < 700)) label(CONVOY.NAME[q.k], x, y - 12, '#ffb070'); }
  const T = C.dock.T; c.strokeStyle = C.st === 'done' ? '#c8f4ff' : '#8fe6ff'; c.lineWidth = label ? 2 : 1.3; c.beginPath(); c.arc(ox + T.x * k, oy + T.y * k, label ? 7 : 3.4, 0, TAU); c.stroke(); if (label) label('LIGHTHOUSE', ox + T.x * k, oy + T.y * k - 13, '#8fe6ff');
  if (C.st !== 'done') { c.translate(ox + C.x * k, oy + C.y * k); c.rotate(C.ang); c.fillStyle = C.burn > 0 && pulse > 0.5 ? '#ff4a2a' : '#ffd23c'; const m = label ? 1.8 : 1; c.fillRect(-4.5 * m, -2.2 * m, 9 * m, 4.4 * m); c.beginPath(); c.moveTo(4.5 * m, -3 * m); c.lineTo(7.5 * m, 0); c.lineTo(4.5 * m, 3 * m); c.fill(); }
  c.restore();
}

/* ---------- the test bot: what a sensible player would do next ---------- */
function cvBot(w, p) {
  const C = w.convoy, side = () => { const b = -(p.x - C.x) * Math.sin(C.ang) + (p.y - C.y) * Math.cos(C.ang) >= 0 ? 1 : -1, a = clamp((p.x - C.x) * Math.cos(C.ang) + (p.y - C.y) * Math.sin(C.ang), -50, 60); return cvSide(C, a, b * 58); };
  const flank = (why, use) => { const q = side(); return { x: q.x, y: q.y, why, tight: true, use }; }, q = cvNext(C);
  if (C.st === 'idle') return flank('convoy', true);
  if (C.st === 'dock') return { x: C.x, y: C.y, why: 'dock', keep: 130 };
  if (C.burn > 0) return flank('extinguish', !C.job);
  if (C.job) return C.job.k === 'fix' && nearestAlien(p.x, p.y, 0, 220) ? { x: C.x, y: C.y, why: 'guard', keep: 110 } : { x: p.x, y: p.y, why: C.job.k, tight: true };
  if (q && q.k === 'part' && q.part) { if (q.part.carried) return flank('wheel', false); return { x: q.part.x, y: q.part.y, why: 'fetch', tight: true }; }
  if (q && q.k === 'leak' && q.here && q.cut == null) { const s = Math.min(q.fire + 130, C.s - CONVOY.CART - 40), c = cvAt(C, s, {}); return { x: c.x, y: c.y, why: 'firebreak', tight: true, use: true }; }
  if (q && q.seen && q.s - C.s < 380 && !C.away) {
    if (q.k === 'block') { const b = cvBlockAt(C, q), a = Math.atan2(p.y - b.y, p.x - b.x), z = q.armed ? 210 : 66; return { x: b.x + Math.cos(a) * z, y: b.y + Math.sin(a) * z, why: 'roadblock', tight: true, use: !q.armed }; }
    if (q.k === 'gate') { const a = Math.atan2(p.y - q.con.y, p.x - q.con.x); return { x: q.con.x + Math.cos(a) * 30, y: q.con.y + Math.sin(a) * 30, why: 'gate', tight: true, use: true }; }
    if (q.k === 'ambush' && q.foes && !q.sprung) { const a = q.foes.find(a => a.hp > 0); if (a) return { x: a.x, y: a.y, why: 'scout', keep: 250 }; }
  }
  if (C.hp < C.max * 0.6 && !nearestAlien(p.x, p.y, 0, 220)) return flank('repair', true);
  return { x: C.x, y: C.y, why: C.why ? 'defend' : 'escort', keep: 110 };
}

mxAdd({
  id: 'convoy', kind: 'main', fac: ['tithe', 'bugs'], gen: cvGen, start: cvStart, update: cvUpdate, interact: cvInteract, blast: cvBlast, keep: cvKeep, solid: cvSolid,
  carried: w => { const q = w.convoy.stops.find(o => o.part && o.part.carried); return q ? q.part : null; },
  busy: w => { const C = w.convoy; return C.st === 'dock' || C.st === 'roll' && (C.rush > 0 || C.burn > 0 || C.stops.some(q => q.here && !q.done)); },
  done: w => w.convoy.st === 'done', done3: w => Math.min(2, (w.convoy.passed || 0) / 2 | 0), win: cvWin,
  cards: cvCards, points: cvPoints, draw: (w, vis) => cvDraw(w, vis), air: (w, vis) => cvAir(w, vis), marks: w => cvMarks(w), lights: (w, L, E) => cvLights(w, L, E), bot: cvBot,
  short: w => 'HAULER ' + (w.convoy.st === 'done' ? '✓' : Math.round(Math.max(0, w.convoy.L - w.convoy.s) / 10) + ' M'), stat: w => ['Road left', Math.round(Math.max(0, w.convoy.L - w.convoy.s) / 10) + ' m'],
  brief: (w, objRow) => { cvIcons(); return objRow('o', 'convoy', 'Escort the hauler', 'Start the hauler and stay near it · Clear the road ahead of it · Bring its reactor to the lighthouse'); },
  icon: (cls, text) => /LONG HAUL|HAULER HULL|NEXT STOP/.test(text) ? 'convoy' : null,
  mini: (w, c, k, pulse) => cvMini(w, c, k, pulse), tactical: (w, c, ox, oy, k, label, pulse) => cvMini(w, c, k, pulse, ox, oy, typeof label === 'function' ? label : null),
});
