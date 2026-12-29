/* ===================== Swarm group behaviour (docs/enemies.md) =====================
   Animal cunning on top of each bug's own AI in updateAliens (it still bites, spits, leaps and charges) and of the core in 04n-tactics.js
   (squads, walking round the soldier, cover, high ground, attack tokens). The pack thinks as one across squads:
     swarmTick(dt)    every frame; every SWM.EVERY s swarmThink looks at all hunting bugs and hands out places and turns
     swarmSteer(...)  policy hook of tactSteer: true = go where TAC says, false = the bug's own AI, undefined = its role in the core
   Skitters   fan out into a crescent round you, wait at its edge until the horns are closed (or you reload or get hurt), then surge.
              Only those with a token press you, the rest circle. Some jump clear of a grenade.
   Hunters    circle wide to your sides and back, wait for each other, then run in and leap within a second; a missed leap = back off.
   Spitters   stay behind the front, change place after a few shots, fall back once when you rush them.
   Heavies    one comes at you, another walks round; small bugs clear the lane of a charge.
   Spewers    shell the place you have been sitting in.
   Retreat    a beaten pack (or a badly hurt spitter or hunter) runs to the nearest nest or friends and comes back with them. */
const SWM = {
  EVERY: 0.1, RANGE: 950,
  RING: 175,                // skitters: where the crescent waits
  STALK: 300, HOLD: 205,    // hunters: circling distance, where they wait for the last one before the leap (a leap starts below 190)
  FLANK: 270,               // second heavy: distance of its walk round you
  // by difficulty (Easy .. Extreme). bite: skitters pressing at once (more in a surge), pack: hunters in one rush, dodge: share that sees a grenade coming,
  // surge: speed in a surge, camp: seconds in one place before the bombardment, home: friends that come back with a beaten pack,
  // wait: seconds the crescent waits at most, stalk: seconds hunters stalk at most, late: how long the first ones wait for the last, quick: speed while they surround you
  D: { bite: [3, 5, 8, 12], pack: [2, 3, 4, 5], dodge: [0.25, 0.4, 0.6, 0.75], surge: [1, 1.06, 1.15, 1.22], camp: [9, 7, 5, 4], home: [0, 3, 5, 7],
    wait: [2.2, 1.8, 1, 0.6], stalk: [4.4, 3.8, 2.4, 1.6], late: [2.4, 2.2, 1.3, 0.8], quick: [1, 1, 1.12, 1.22] },
  t: 0, dt: 0.016, now: 0, di: 1, front: 0, seenX: 0, seenY: 0,
  surge: 0, warn: 0, surgeCd: 0, was: 0, hp: 100, reload: false, nMarks: 0,
  sk: [], hu: [], he: [], ra: [], lanes: [], nades: 0, n: 0, lost: 0, huN: 0, peak: 0, peakT: 0, homeCd: 0, wave: null,
  campX: 0, campY: 0, campT: 0,
};
const swD = k => SWM.D[k][SWM.di];
const swSmall = a => a.type === 'skitter' || a.type === 'hunter' || a.type === 'spitter';
const swByDist = (a, b) => a.swD - b.swD, swByOff = (a, b) => a.swO - b.swO;
function swarmOn() { return !G.tut && G.faction === 'bugs'; }
function swHold(a) { const c = a.tc; if (c) { c.role = 'hold'; c.roleT = 1e9; c.tok = false; } } // out of the queue for tokens (its walking comes from swarmSteer)
function swPress(a) { const c = a.tc; if (c && c.role === 'hold') { c.role = 'press'; c.roleT = 0; } }
function swarmStart() {
  SWM.t = SWM.now = SWM.surge = SWM.warn = SWM.peak = SWM.homeCd = SWM.campT = SWM.was = 0; SWM.surgeCd = 2; SWM.reload = false; SWM.hp = 100; SWM.n = SWM.lost = SWM.huN = 0;
  SWM.sk.length = SWM.hu.length = SWM.he.length = SWM.ra.length = SWM.lanes.length = 0; SWM.wave = null; SWM.world = G.world;
}

/* ---------- the pack's mind ---------- */
function swarmTick(dt) {
  if (SWM.world !== G.world) swarmStart();
  if (!swarmOn()) return;
  const p = G.player; SWM.now += dt; SWM.dt = dt; SWM.di = clamp(G.diffIdx == null ? 1 : G.diffIdx, 0, 3);
  SWM.surge = Math.max(0, SWM.surge - dt); SWM.surgeCd -= dt; SWM.homeCd -= dt;
  if (SWM.warn > 0 && (SWM.warn -= dt) <= 0) { SWM.surge = 1.8; for (const a of SWM.sk) { a.swGo = true; swPress(a); } } // the warning is over: in they come
  if ((SWM.t -= dt) > 0 || p.dead || p.dropT > 0) return;
  SWM.t = SWM.EVERY; swarmThink(p);
}
function swarmThink(p) {
  const { sk, hu, he, ra, lanes } = SWM; sk.length = hu.length = he.length = ra.length = lanes.length = 0;
  let sx = 0, sy = 0, light = 0, lead = 0;
  for (const a of G.aliens) {
    if (a.hp <= 0 || !a.aggro || a.emerge > 0 || a.tut || a.colo || a.d.fly || a.d.under || a.d.sp || a.alpha || a.siege || a.lure || a.prey || a.air || (!a.tc && a.type !== 'titan')) continue;
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy) || 1; if (d > SWM.RANGE) continue;
    a.swD = d; a.swA = Math.atan2(dy, dx);
    if (a.los) { SWM.seenX = p.x; SWM.seenY = p.y; }
    if (d > 60) { const k = 1 / Math.max(120, d); sx += dx / d * k; sy += dy / d * k; } // the near ones say more about where the front is
    if (a.type === 'brute' || a.type === 'charger') { he.push(a); lead++; if (a.state === 1 || a.state === 2) lanes.push(a); }
    else if (a.type === 'titan' || a.type === 'spewer') { lead++; if (a.type === 'spewer') ra.push(a); }
    else if (a.swM === 'home') { swarmHome(a, p); light++; }
    else { light++; if (a.type === 'skitter') sk.push(a); else if (a.type === 'hunter') hu.push(a); else if (a.type === 'spitter') ra.push(a); }
  }
  if (sx || sy) SWM.front += angDiff(SWM.front, Math.atan2(sy, sx)) * 0.12;
  SWM.nades = 0; for (const n of G.nades) if (n.k !== 'smokecan') SWM.nades++;
  // how long you've been sitting here
  if (d2(p.x, p.y, SWM.campX, SWM.campY) > 85 * 85) { SWM.campX = p.x; SWM.campY = p.y; SWM.campT = 0; } else SWM.campT += SWM.EVERY;
  swarmSkitters(p); swarmHunters(p); swarmHeavies(p); swarmRanged(p); swarmBeaten(p, light, lead);
}
/* places along the crescent: bugs sorted by where they already are, spread over an arc round the front, so nobody has to cross */
function swarmSkitters(p) {
  const L = SWM.sk, n = L.length; let ready = 0, near = 0, wait = 0;
  for (const a of L) a.swO = angDiff(SWM.front, a.swA);
  L.sort(swByOff);
  const half = n < 3 ? 0 : Math.min(2.5, 0.35 + n * 0.21);
  for (let i = 0; i < n; i++) {
    const a = L[i]; a.swS = n < 3 ? a.swA : SWM.front + (n > 1 ? (i / (n - 1) * 2 - 1) * half : 0);
    a.swWing = n > 3 && (i < 2 || i > n - 3);
    if (a.swD < 430) near++; if (a.swD < SWM.RING + 45) { wait++; if (a.swGo || Math.abs(angDiff(a.swA, a.swS)) < 0.5) ready++; }
    if (a.swGo && a.swD > 340) a.swGo = false; // lost touch: back into the crescent
  }
  SWM.was = wait > 0 ? SWM.was + SWM.EVERY : 0;
  // an opening: you started a reload, or you just got badly hurt
  const re = p.reloadT > 0.4 && !p.mech && !p.car, open = (re && !SWM.reload) || (p.hp < 40 && SWM.hp >= 40); SWM.reload = re; SWM.hp = p.hp;
  const full = wait >= 3 && ready >= wait * 0.75 && wait >= near * 0.7;
  if (n < SWM.n && SWM.surge <= 0) SWM.lost += SWM.n - n; SWM.n = n;
  const shot = SWM.lost >= Math.max(2, n * 0.2); if (shot || SWM.surge > 0) SWM.lost = 0; // you shoot into the crescent: no more waiting
  if (n >= 4 && (wait >= 3 || (shot && near >= 3 && SWM.di > 1)) && SWM.surge <= 0 && SWM.warn <= 0) {
    if ((open || shot) && SWM.surgeCd <= 0) swarmSurge(p, 0.35);
    else if ((full || SWM.was > swD('wait')) && L.some(swWaits)) swarmSurge(p, 0.45);
  } else if (n < 4) for (const a of L) a.swGo = true; // too few for a crescent
  for (const a of L) if (a.swGo) swPress(a); else swHold(a); // tokens only for those who press
  const b = swD('bite') * (SWM.surge > 0 ? 1.4 : 1); SWARM_P.tokens.melee[SWM.di] = Math.round(b);
}
function swWaits(a) { return !a.swGo; }
function swarmSurge(p, warn) {
  SWM.warn = warn; SWM.surgeCd = 7 - SWM.di; SWM.was = 0;
  let k = 0; for (const a of SWM.sk) if (k < 3 && a.swD < 320 && !a.swGo) { k++; AU.play('chitter', 14, a.x, a.y); }
  AU.play('growl', 0, p.x + Math.cos(SWM.front) * 200, p.y + Math.sin(SWM.front) * 200);
}
/* places to your sides and behind you, away from where you aim; on height maps a ledge above you is the best place of all */
const SW_SLOT = [2, -2, Math.PI, 1.35, -1.35];
function swarmHunters(p) {
  const L = SWM.hu, now = SWM.now, W = SWM.wave;
  L.sort(swByDist);
  if (W) { // a rush: waits at HOLD until all are there, then everyone leaps, one after the other
    let n = 0, up = 0; for (const a of L) if (a.swM === 'rush') { n++; if (a.swD < SWM.HOLD + 25) up++; }
    if (!n) SWM.wave = null;
    else if (!W.go && (up === n || now > W.t + swD('late'))) { W.go = now; let i = 0; for (const a of L) if (a.swM === 'rush') a.swT = now + 0.27 * i++; }
    else if (W.go && now > W.go + 3) { for (const a of L) if (a.swM === 'rush') { a.swM = 'off'; a.swT = now + 1.5; } SWM.wave = null; }
  }
  let n = 0, there = 0, shot = L.length < SWM.huN; SWM.huN = L.length;
  for (const a of L) {
    if (a.swSt === 2 && a.state !== 2) { // the leap is over: a miss = away and round again
      if (a.hitDone && p.hp < a.swHp) { a.swM = 'bite'; a.swT = now + 1.4; } else { a.swM = 'off'; a.swT = now + rand(1.6, 2.4); }
    }
    if (a.state !== 2) a.swHp = p.hp; // a leap he dived or jumped clear of is a miss too
    a.swSt = a.state;
    if ((a.swM === 'off' || a.swM === 'bite') && now > a.swT) a.swM = null;
    if (!a.swM) { a.swM = 'stalk'; a.swT = now; a.swS = null; }
    if (a.swM === 'bite') swPress(a); else if (a.swM !== 'rush' || !W || !W.go) swHold(a);
    if (a.swM !== 'stalk') continue;
    n++; if (a.hp < a.swHp0) shot = true; a.swHp0 = a.hp;
    if (a.swS == null || now > (a.swN || 0)) swarmSlot(a, p, n - 1);
    if (a.swGX != null && (Math.abs(angDiff(a.swA, a.swS)) < 0.45 && a.swD < SWM.STALK + 70 || (a.swHigh && d2(a.x, a.y, a.swGX, a.swGY) < 30 * 30))) there++;
  }
  if (!SWM.wave && n) { // go when the pack is in place, or tired of waiting
    const want = Math.min(n, swD('pack')); let old = 0; for (const a of L) if (a.swM === 'stalk') old = Math.max(old, now - a.swT);
    if (there >= want || shot && SWM.di || old > swD('stalk')) { // found out: no more stalking, they all come at once
      let k = 0; for (const a of L) if (a.swM === 'stalk' && k < want && a.swD < 460) { a.swM = 'rush'; a.swL = false; a.swT = now + 0.1 + 0.2 * k; if (k++ < 2) AU.play('growl', 0, a.x, a.y); }
      if (k) SWM.wave = { t: now, go: shot && SWM.di ? now : 0 };
    }
  }
}
function swarmSlot(a, p, i) {
  a.swN = SWM.now + rand(0.9, 1.4); a.swHigh = false;
  const base = p.ang + SW_SLOT[i % 5]; a.swS = base;
  if (i < 2 && angDiff(p.ang, a.swA) * SW_SLOT[i] < 0 && SWM.hu.length < 3) a.swS = p.ang - SW_SLOT[i]; // its own side first
  if (!G.world.h25) return;
  let best = 24; for (let k = 0; k < 10; k++) { // a ledge to pounce from
    const A = a.swA + (k & 1 ? 1 : -1) * k * 0.3, x = p.x + Math.cos(A) * 158, y = p.y + Math.sin(A) * 158, up = h25Above(x, y, p.x, p.y);
    if (up > best && h25Clr(x, y) >= 8 && h25Clr(x, y) < 60 && freeSpot(x, y, 12) && Math.abs(angDiff(p.ang, A)) > 0.6) { best = up; a.swHigh = true; a.swS = A; }
  }
}
/* one heavy keeps you busy from the front, the others walk round to your side */
function swarmHeavies(p) {
  const L = SWM.he, now = SWM.now; L.sort(swByDist);
  let pin = 0;
  for (const a of L) {
    if (a.swM === 'round') { if (now > a.swT || Math.abs(angDiff(a.swA, a.swS)) < 0.4) { a.swM = 'in'; a.swT = now + 9; } continue; }
    if (a.swM === 'in' && now < a.swT) continue;
    if (!pin++ || a.state || L.length < 2) { a.swM = null; continue; }
    if (a.swD < 520 && a.los) { const s = angDiff(p.ang, a.swA) >= 0 ? 1 : -1; a.swM = 'round'; a.swT = now + 7; a.swS = L[0].swA + s * rand(1.7, 2.3); }
  }
}
/* spitters change place after a few shots; spewers shell a soldier who won't move */
function swarmRanged(p) {
  const now = SWM.now;
  for (const a of SWM.ra) {
    if (a.type === 'spitter') {
      if (a.atkT > (a.swAt || 0) + 0.5 && a.los) a.swN = (a.swN || 0) + 1; a.swAt = a.atkT; // it has just spat
      if (a.swN >= 3 && a.swM !== 'move') { a.swN = 0; swarmPerch(a, p); }
      if (a.swM === 'move' && (now > a.swT || d2(a.x, a.y, a.swGX, a.swGY) < 26 * 26)) a.swM = null;
      if (a.swD < 170 && a.swM !== 'back' && now > (a.swBk || 0) && p.vx * Math.cos(a.swA) + p.vy * Math.sin(a.swA) > 60) { a.swM = 'back'; a.swT = now + 1.5; a.swBk = now + 7; }
      if (a.swM === 'back' && now > a.swT) a.swM = null;
    } else if (SWM.campT > swD('camp') && a.tc.sq && TACT.t - a.tc.sq.seen < 3 && !a.los && a.atkT <= 0 && a.swD < 620 && !a.state && !(a.stun > 0) && !p.mech && !p.car) {
      a.atkT = a.d.atk * 1.4; lobBile(a.x, a.y, SWM.campX + rand(-45, 45), SWM.campY + rand(-45, 45)); // blind: over the cover you hide behind, never spot on
    }
  }
}
/* the next firing place: a clear shot, off to one side, high up or beside a rock if there is one */
function swarmPerch(a, p) {
  let bs = -1e9, bx = 0, by = 0;
  for (let k = 0; k < 6; k++) {
    const A = a.swA + (k & 1 ? 1 : -1) * rand(0.3, 1), R = rand(235, 330), x = p.x + Math.cos(A) * R, y = p.y + Math.sin(A) * R;
    if (x < 40 || y < 40 || x > G.world.W - 40 || y > G.world.H - 40 || !freeSpot(x, y, a.r + 4) || (G.world.h25 && h25Clr(x, y) < h25Need(a.r))) continue;
    let s = Math.random() * 0.5 + (freeSpot(x, y, 48) ? 0 : 0.8) - Math.abs(angDiff(A, SWM.front)) * 0.3 + (G.world.h25 ? clamp(h25Above(x, y, p.x, p.y) / 40, -0.5, 1.2) : 0);
    if (s > bs && lineOfSight(x, y, p.x, p.y)) { bs = s; bx = x; by = y; }
  }
  if (bs > -1e8) { a.swM = 'move'; a.swT = SWM.now + 3.5; a.swGX = bx; a.swGY = by; a.side = -a.side; }
}

/* roles in the core, per squad: spitters use cover and high ground, everything else is decided above */
function swarmPlan(sq, D) {
  let fire = 0, cov = 0; for (let i = 0; i < sq.n; i++) if (sq.m[i].type === 'spitter') { fire++; if (sq.m[i].tc.role === 'cover') cov++; }
  if (fire && D.high) tactHighFor(sq);
  const want = Math.round(fire * D.cover);
  for (let i = 0; i < sq.n; i++) {
    const a = sq.m[i], c = a.tc; if (c.role === 'hold') continue;
    if (a.type !== 'spitter') { tactRole(a, 'press'); continue; }
    if (sq.high && c.role !== 'cover' && i % 2 === 0) tactRole(a, 'high', 0, 3);
    else if (c.role === 'cover') tactRole(a, 'cover');
    else if (cov < want) { cov++; tactRole(a, 'cover'); } else tactRole(a, 'support');
  }
}

/* ---------- beaten ---------- */
function swarmBeaten(p, light, lead) {
  if (light > SWM.peak || SWM.now > SWM.peakT + 25) { SWM.peak = light; SWM.peakT = SWM.now; }
  if (G.phase !== 'obj' || (G.world.camp && !G.world.camp.done) || SWM.homeCd > 0) return; // never drains the last stand or a kill quota
  if (SWM.peak >= 7 && light > 0 && light <= 2 && !lead) { // the rest of a broken pack
    let k = 0; for (const L of [SWM.sk, SWM.hu, SWM.ra]) for (const a of L) if (a.swD > 90 && swarmRun(a, p)) k++;
    SWM.peak = 0; if (k) SWM.homeCd = 40;
  }
  for (const L of [SWM.hu, SWM.ra]) for (const a of L) if (a.type !== 'spewer' && a.hp < a.max * 0.35 && !a.swRan && !a.state && a.swD > 130 && swarmRun(a, p)) { SWM.homeCd = 8; return; }
}
/* where to: the nearest living nest or idle friends, away from the soldier */
function swarmRun(a, p) {
  a.swRan = true; let best = null, bd = 900;
  for (const n of G.world.nests) if (!n.dead) { const d = Math.hypot(n.x - a.x, n.y - a.y) + (d2(n.x, n.y, p.x, p.y) < 350 * 350 ? 900 : 0); if (d < bd) { bd = d; best = n; } }
  for (const b of G.aliens) if (b.hp > 0 && !b.aggro && !b.tut && swSmall(b) && !b.d.sp) { const d = Math.hypot(b.x - a.x, b.y - a.y) + (d2(b.x, b.y, p.x, p.y) < 350 * 350 ? 900 : 0); if (d < bd) { bd = d; best = b; } }
  if (!best || (best.x - a.x) * (p.x - a.x) + (best.y - a.y) * (p.y - a.y) > 0.7 * Math.hypot(best.x - a.x, best.y - a.y) * a.swD) return false; // not past you
  a.swM = 'home'; swHold(a); a.swT = SWM.now + 9; a.swGX = best.x; a.swGY = best.y; AU.play('chitter', 6, a.x, a.y); return true;
}
function swarmHome(a, p) {
  if (!a.los) { a.lastX = a.swGX; a.lastY = a.swGY; }
  const there = d2(a.x, a.y, a.swGX, a.swGY) < 130 * 130; if (!there && SWM.now < a.swT) return;
  a.swM = null; swPress(a); a.lastX = SWM.seenX; a.lastY = SWM.seenY; a.unseen = 0;
  if (!there) return;
  let n = swD('home'); // friends who believe it come along
  for (const b of G.aliens) if (n > 0 && b.hp > 0 && !b.aggro && !b.tut && !b.guard && swSmall(b) && !b.d.sp && d2(a.x, a.y, b.x, b.y) < 220 * 220) { n--; b.aggro = b.spotted = true; b.alertT = 0.8; b.lastX = SWM.seenX; b.lastY = SWM.seenY; b.unseen = 0; }
}

/* ---------- one bug ---------- */
function swarmSteer(a, c, sq, p, dist, spd) {
  if (a.swD == null || !swarmOn() || dist > SWM.RANGE) return undefined;
  const t = a.type;
  if (swSmall(a) && (SWM.nades && swarmDodge(a, spd) || SWM.lanes.length && swarmLane(a, spd))) return true;
  if (a.swM === 'home') return tactGo(a, a.swGX, a.swGY, spd * 1.1);
  if (t === 'skitter') {
    if (a.swGo || a.swS == null) { c.spd = SWM.surge > 0 ? swD('surge') : 1; return undefined; } // the core: with a token its own AI, else circling close by
    if (dist < 95) { a.swGo = true; swPress(a); return false; } // you walked into it
    const off = Math.abs(angDiff(Math.atan2(a.y - p.y, a.x - p.x), a.swS));
    if (off < 0.14 && Math.abs(dist - SWM.RING) < 28) { const s = Math.sin(a.leg * 3) * a.side, l = 30 / dist; return tactGo(a, a.x - (a.y - p.y) * l * s, a.y + (a.x - p.x) * l * s, spd * 0.35); } // in place: shuffles on the spot
    return dist > 520 ? false : tactArc(a, a.swS, clamp(dist - (off > 0.6 ? 50 : 110), SWM.RING, 480), spd * (a.swWing ? 1.18 : 1) * swD('quick'));
  }
  if (t === 'hunter') {
    if (a.swM === 'bite' || !a.swM) return undefined;
    if (a.swM === 'rush') {
      const W = SWM.wave;
      if (W && W.go && SWM.now >= a.swT) { swPress(a); c.tok = true; c.tokT = TACT.t; if (dist < 190 && !a.swL) { a.swL = true; a.stT = 0; } return false; } // its own AI crouches, growls and leaps
      return dist < SWM.HOLD ? tactArc(a, a.swS, SWM.HOLD, spd * 0.7) : tactGo(a, p.x, p.y, spd * swD('quick'));
    }
    if (a.swM === 'off') return tactArc(a, a.swS == null ? c.ang : a.swS, SWM.STALK, spd * 1.1) || tactAway(a, spd);
    if (a.swS == null || dist > 560) return false;
    if (a.swHigh) return tactGo(a, p.x + Math.cos(a.swS) * 158, p.y + Math.sin(a.swS) * 158, spd);
    return tactArc(a, a.swS, dist > SWM.STALK + 60 ? dist - 60 : SWM.STALK, spd * (tactFacing(a.swA) < 0.45 ? 1.25 : 1) * swD('quick')); // quick through your aim
  }
  if (t === 'spitter') {
    if (a.swM === 'move') return tactGo(a, a.swGX, a.swGY, spd);
    if (a.swM === 'back') return tactAway(a, spd * 1.3);
    if (dist < a.d.keep - 70 && SWM.now < (a.swBk || 0)) return tactGo(a, a.x - (a.y - p.y) / dist * a.side * 60, a.y + (a.x - p.x) / dist * a.side * 60, spd * 0.6); // has run once: stands its ground
    return undefined;
  }
  if (a.swM === 'round') { // a second heavy on its way to your side: shows you its own flank meanwhile
    if (!tactArc(a, a.swS, Math.max(SWM.FLANK, dist - 40), spd * 1.3)) return undefined;
    a.stT = Math.max(a.stT, 0.35); heavyTurn(a, TAC.x, TAC.y, SWM.dt, HEAVY_TURN * 2.6);
    return true;
  }
  return undefined;
}
/* a grenade about to go off close by: the quick ones run (each bug makes up its mind once per throw) */
function swarmDodge(a, spd) {
  for (const n of G.nades) {
    if (n.k === 'smokecan') continue;
    const x = n.t < n.flight ? n.tx : n.x, y = n.t < n.flight ? n.ty : n.y; if (d2(a.x, a.y, x, y) > 135 * 135 || (n.t < n.flight * 0.6 && n.flight > 0)) continue;
    if (a.swNade !== n) { a.swNade = n; a.swQuick = Math.random() < swD('dodge'); }
    if (!a.swQuick) continue;
    const ex = a.x - x, ey = a.y - y, l = Math.hypot(ex, ey) || 1; return tactGo(a, a.x + ex / l * 120, a.y + ey / l * 120, spd * 1.25);
  }
  return false;
}
/* out of the way of a charging heavy, to the nearer side */
function swarmLane(a, spd) {
  for (const h of SWM.lanes) {
    if (h.state !== 1 && h.state !== 2) continue;
    const ex = a.x - h.x, ey = a.y - h.y, f = ex * h.chx + ey * h.chy, s = ex * -h.chy + ey * h.chx, w = h.r + a.r + 14;
    if (f < 0 || f > 460 || Math.abs(s) > w) continue;
    const k = s >= 0 ? 1 : -1; return tactGo(a, a.x - h.chy * k * 80, a.y + h.chx * k * 80, spd * 1.2);
  }
  return false;
}
/* ---------- what you see: jaws snapping over the skitters that are about to surge, eyes of the hunters that are coming ---------- */
SPECIALS.swarm = { id: 'swarm', n: 0, fac: 'none', ready: false, start: swarmStart, tick: swarmTick, marks: swarmMarks }; // no unit: only borrows the clock and the drawing hook of 04n-specials
const SWARM_P = tactPolicy('bugs', { tokens: { melee: SWM.D.bite.slice(), fire: [2, 3, 5, 7], heavy: [1, 1, 2, 3] }, ring: 100, plan: swarmPlan, steer: swarmSteer });
function swarmMarks() {
  if (!swarmOn()) return;
  const W = SWM.warn;
  if (W <= 0 && !SWM.wave) return;
  ctx.save(); ctx.lineCap = 'round';
  if (W > 0) {
    const k = clamp(1 - W / 0.45, 0, 1), s = 5 * SCALE;
    ctx.beginPath();
    for (const a of SWM.sk) if (a.hp > 0 && a.swD < 360) { const x = w2sx(a.x), y = w2sy(a.y, v25Z(a)) - (a.r * 1.9 + 8) * SCALE, o = s * (1.1 - 0.8 * k); ctx.moveTo(x - o - s * 0.5, y - s); ctx.lineTo(x - o * 0.3, y + s * 0.4); ctx.moveTo(x + o + s * 0.5, y - s); ctx.lineTo(x + o * 0.3, y + s * 0.4); }
    ctx.strokeStyle = 'rgba(10,15,20,.75)'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = 'rgba(255,190,70,.95)'; ctx.lineWidth = 2.2; ctx.stroke();
  }
  if (SWM.wave) for (const a of SWM.hu) if (a.hp > 0 && a.swM === 'rush' && a.state === 0 && !(a.stalk && !stalkerSeen(a))) { // two red eyes over a hunter that is on its way
    const x = w2sx(a.x), y = w2sy(a.y, v25Z(a)) - (a.r * 2 + 7) * SCALE, s = SCALE; if (x < -20 || y < -20 || x > VW + 20 || y > VH + 20) continue;
    for (const c of ['rgba(10,15,20,.75)', '#ff5a3c']) { ctx.fillStyle = c; const g = c[0] === '#' ? 0 : 1.4 * s; ctx.beginPath(); for (const k of [-1, 1]) { ctx.moveTo(x + k * (1.2 * s - g * 0.5), y + 1.6 * s + g); ctx.lineTo(x + k * (6 * s + g), y - 2.4 * s - g); ctx.lineTo(x + k * (5 * s + g), y + 1.4 * s + g); ctx.closePath(); } ctx.fill(); }
  }
  ctx.restore();
}
