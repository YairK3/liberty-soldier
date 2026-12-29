/* ===================== group tactics, shared by both factions (docs/enemies.md) =====================
   Hunting ground units near each other form squads (4-10). A few times a second each squad is "planned": the faction's policy gives every
   member a role, the core does the walking, the slots round the soldier, cover, high ground, retreats and the attack tokens.
   In the tutorial, and for units a policy doesn't take, nothing here runs.

   Hook: tactSteer(a, ...) runs each frame for every hunting ground unit that isn't busy (state 0), after its own AI chose a direction.
   Returning true replaces the direction with TAC.x, TAC.y (unit vector or 0, 0), the speed with TAC.s and the place it walks to with
   TAC.gx, TAC.gy (the route finder goes there). false = its own AI.

   --- a faction file (04n-swarm.js, 04n-tithe.js) ---
   tactPolicy('bugs' | 'tithe', P), all optional:
     join(a)            does this unit take part? Default: ground units except titans, Primes (a.big), the Cantor and special types whose
                        registry entry has no `tact`. (S.tact = 'melee' | 'fire' | 'heavy' makes a special type join as that kind.)
     kind(a)            'melee' | 'fire' | 'heavy' to override TACT_KIND; null = default
     plan(sq, D)        every ~0.4 s per squad: call tactRole() on members. D = the difficulty row (TACT_DIFF). Default: tactPlan(sq, D)
     steer(a, c, sq, p, dist, spd)   every frame before the core's role: true = you set TAC (use the helpers), false = its own AI, undefined = the core role
     tick(dt)           every frame, before the planning
     tick(dt)           every frame, before the planning
     tokens             { melee: [..4], fire: [..4], heavy: [..4] } per difficulty, instead of the core's numbers
     ring               distance at which melee units without a token circle (default 120)

   Squad sq: m[0..n-1] members (order may change), n, peak (most it had), x, y centre, b bearing of the squad seen from the soldier, dist,
     seen (TACT.t when a member last saw him), px, py (where), born, id, patrol, mem (free scratch object for the policy, emptied for a new squad).
   Unit a.tc = c: sq, role, roleT (role ends at this TACT.t), side (-1, 0, 1), ang (its slot: world angle round the soldier), arr (it is there), tok (attack token),
     cov (cover spot or null: x, y hidden; px, py beside it with a clear shot), hx, hy (high spot, NaN = none), spd (speed factor, set it freely), linkT (the squad keeps it from searching on its own until then), kind, u (free for the policy).

   Roles: tactRole(a, role, side, secs) (same role again = only extends it):
     press     go for him: its own AI with a token, else closes in on its own side and circles until one is free
     flank     walks an arc round him (never through his aim cone if there is another way) to a slot on `side` (0 = any), waits a moment for the
               others, then becomes press. Gives up after 8 s or when stuck.
     ring      holds a slot at c.R (default: P.ring for melee, d.keep for ranged) and drifts round him
     support   ranged: its own AI (keeps its range), but from its own side
     cover     ranged: hides at c.cov, steps out when its shot is ready, goes back; acts as support until a spot is found
     high      goes to c.hx, c.hy (tactHighFor(sq) finds it) and shoots from there; support until found
     hold      stands still, facing him     regroup   walks to the squad's centre (or friends)
     retreat   only through tactRetreat(a): falls back for at most 3.5 s, then regroup, then normal again; 14 s before it may do so again

   Helpers (reads): tactKind(a), tactSoldierHigh(sq) (he looks down on them), tactFacing(ang) (0 = he aims there .. PI = his back),
     tactShaken(sq) (lost 60% of 5 or more), tactHurt(a) (light unit under 35% health), tactOpen(x, y, r) (free, reachable ground),
     tactSee(a) (it has a clear view now), tactLoad(k) (how many units stand in sector k of TACT_N round him)
   Helpers (steering, for P.steer; all set TAC and return true): tactGo(a, x, y, s), tactArc(a, ang, R, s) (walk round him to that angle),
     tactHold(a), tactAway(a, s)
   Asks (cheap, answered over the next frames): tactCover(a), tactHighFor(sq) -> sq.high = { x, y } | null
   Orders: tactRetreat(a) -> true if it may, tactStrike(sq) = flankers and ring go now (press, for 4 s)
   Tokens are handed out by the core: units without one can't start an attack (their atkT / stT are held just above 0) but still walk and turn.
   Debug: window.__tactDebug = true draws roles, slots, cover, high spots and tokens in both views. */
const TAC = { x: 0, y: 0, s: 0, gx: 0, gy: 0 };
const TACT_N = 16; // sectors round the soldier
const TACT_KIND = { skitter: 'melee', hunter: 'melee', shear: 'melee', spitter: 'fire', spewer: 'fire', bailiff: 'fire', levy: 'fire', assessor: 'fire', brute: 'heavy', charger: 'heavy' };
/* per difficulty (G.diffIdx): how many may attack at once, share of light units sent round, ranged units that use cover, squads that fall back, seconds flankers wait for each other */
const TACT_DIFF = [
  { i: 0, melee: 3, fire: 2, heavy: 1, flank: 0.2, cover: 0, high: 0, retreat: 0, wait: 0 },
  { i: 1, melee: 5, fire: 3, heavy: 1, flank: 0.4, cover: 0.35, high: 1, retreat: 1, wait: 1 },
  { i: 2, melee: 7, fire: 4, heavy: 2, flank: 0.55, cover: 0.6, high: 1, retreat: 1, wait: 1.6 },
  { i: 3, melee: 10, fire: 6, heavy: 3, flank: 0.65, cover: 0.7, high: 1, retreat: 1, wait: 2 },
];
const TACT_LOS = 6;        // sight lines a frame for cover and high ground together
const TACT_FAR = 760;      // farther than this units just come
const TACT = {
  t: 0, on: false, squads: [], pool: [], P: { bugs: {}, tithe: {} }, planT: 0, planI: 0, id: 0,
  occ: new Float32Array(TACT_N), open: new Uint8Array(TACT_N), openT: 0, n: { melee: 0, fire: 0, heavy: 0 }, cap: { melee: 0, fire: 0, heavy: 0 },
  dt: 1 / 60, jobs: [], jobN: 0, los: 0, losMax: 0, back: 0, ms: 0, tokT: 0,
};
function tactPolicy(fac, P) { TACT.P[fac] = P; return P; }
function tactP() { return TACT.P[G.faction === MACH_ID ? 'tithe' : 'bugs'] || TACT.P.bugs; }
function tactD() { return TACT_DIFF[clamp(G.diffIdx == null ? 1 : G.diffIdx, 0, 3)]; }

/* ---------- squads ---------- */
function tactStart() {
  for (const s of TACT.squads) { tactEmpty(s); TACT.pool.push(s); }
  TACT.squads.length = 0; TACT.jobN = 0; TACT.t = 0; TACT.planT = TACT.openT = TACT.tokT = 0; TACT.back = 0;
  TACT.n.melee = TACT.n.fire = TACT.n.heavy = 0; TACT.on = false;
}
function tactEmpty(s) { for (let i = 0; i < s.n; i++) { if (s.m[i].tc && s.m[i].tc.sq === s) s.m[i].tc.sq = null; s.m[i] = null; } s.n = 0; s.patrol = null; s.high = null; }
function tactSquad(a) {
  const s = TACT.pool.pop() || { m: new Array(12).fill(null), highP: { x: 0, y: 0 } };
  s.n = 0; s.peak = 0; s.x = a.x; s.y = a.y; s.b = 0; s.dist = 0; s.seen = -9; s.px = a.lastX || a.x; s.py = a.lastY || a.y; s.born = TACT.t; s.id = ++TACT.id;
  s.patrol = a.patrol || null; s.high = null; s.highT = 0; s.goT = -9; s.firstT = 0; s.planAt = 0; s.mem = {};
  TACT.squads.push(s); return s;
}
function tactUnit(a) {
  return a.tc = { sq: null, role: 'press', roleT: 0, linkT: 0, side: 0, ang: NaN, arr: false, arrT: 0, tok: false, tokT: 0, shotT: 0, ask: 0, askT: -9, cov: null, covS: { x: 0, y: 0, px: 0, py: 0, t: 0 }, covT: 0, covPX: 0, covPY: 0, covR: 0, covA: 0, out: false, outT: 0, tokW: 0, lastF: -9, turned: false,
    hx: NaN, hy: NaN, spd: 1, R: 0, kind: tactKindOf(a), gx: a.x, gy: a.y, gT: 0, ok: false, dir: 0, chkT: 0, chkA: 0, chkX: 0, chkY: 0, failT: 0, backT: 0, bx: 0, by: 0, job: false, u: null };
}
function tactKindOf(a) { const P = tactP(); return (P.kind && P.kind(a)) || (a.d.sp && typeof a.d.sp.tact === 'string' && a.d.sp.tact) || TACT_KIND[a.type] || 'melee'; }
function tactKind(a) { return a.tc ? a.tc.kind : tactKindOf(a); }
function tactJoins(a) {
  if (!a.aggro || a.hp <= 0 || a.colo || a.d.fly || a.d.under || a.d.coda || a.alpha || a.big || a.type === 'titan' || a.siege || a.lure || a.prey || a.tut || a.emerge > 0) return false;
  const P = tactP(); return P.join ? !!P.join(a) : !a.d.sp || !!a.d.sp.tact;
}
function tactAdd(s, a) { const c = a.tc || tactUnit(a); s.m[s.n++] = a; c.sq = s; if (s.n > s.peak) s.peak = s.n; }
function tactRegroup() { // every 0.4 s: drop the dead and the strays, take in new hunters, join small squads
  const L = TACT.squads, A = G.aliens, p = G.player;
  for (let i = L.length - 1; i >= 0; i--) {
    const s = L[i]; let n = 0, x = 0, y = 0;
    for (let k = 0; k < s.n; k++) {
      const a = s.m[k];
      if (!tactJoins(a) || (s.n > 1 && d2(a.x, a.y, s.x, s.y) > 900 * 900)) { a.tc.sq = null; a.tc.tok = false; continue; }
      s.m[n++] = a; x += a.x; y += a.y;
    }
    for (let k = n; k < s.n; k++) s.m[k] = null;
    s.n = n; if (!n) { tactEmpty(s); TACT.pool.push(s); L[i] = L[L.length - 1]; L.pop(); continue; }
    s.x = x / n; s.y = y / n; s.b = Math.atan2(s.y - p.y, s.x - p.x); s.dist = Math.hypot(s.x - p.x, s.y - p.y);
  }
  for (let i = 0; i < A.length; i++) {
    const a = A[i]; if (a.tc && a.tc.sq || !tactJoins(a)) continue;
    let best = null, bd = 300 * 300;
    for (const s of L) {
      if (s.n >= 12) continue;
      if (a.patrol && s.patrol === a.patrol) { best = s; break; }
      if (s.n >= 10) continue;
      const d = d2(a.x, a.y, s.x, s.y); if (d < bd) { bd = d; best = s; }
    }
    tactAdd(best || tactSquad(a), a);
  }
  for (let i = L.length - 1; i > 0; i--) { // one small squad joins another
    const s = L[i]; if (s.n > 3) continue;
    for (let j = 0; j < i; j++) {
      const q = L[j]; if (q.n + s.n > 9 || d2(s.x, s.y, q.x, q.y) > 380 * 380) continue;
      const sn = Math.max(s.seen, q.seen); for (let k = 0; k < s.n; k++) { const a = s.m[k]; s.m[k] = null; tactAdd(q, a); }
      q.seen = sn; s.n = 0; tactEmpty(s); TACT.pool.push(s); L[i] = L[L.length - 1]; L.pop(); break;
    }
  }
}

/* ---------- the clock ---------- */
function tactTick(dt) {
  TACT.on = false; const p = G.player; if (G.tut || !G.world || !p) return;
  TACT.on = true; TACT.t += dt; TACT.dt = dt; TACT.los = TACT_LOS;
  const t = TACT.t, L = TACT.squads, pol = tactP(); if (pol.tick) pol.tick(dt);
  if (t >= TACT.planT) { TACT.planT = t + 0.4; tactRegroup(); }
  if (!L.length) { while (TACT.jobN) tactJobEnd(TACT.jobs[TACT.jobN - 1], TACT.jobN - 1); return; }
  if (t >= TACT.openT) { TACT.openT = t + 0.25; tactSectors(p); }
  if (t >= TACT.tokT) { TACT.tokT = t + 0.1; tactTokens(p); }
  // what one member sees the whole squad knows; one squad is planned per frame at most
  let done = false;
  for (let i = 0; i < L.length; i++) {
    const s = L[i]; let see = false;
    for (let k = 0; k < s.n; k++) if (s.m[k].los) { see = true; break; }
    if (see && !p.dead) { s.seen = t; s.px = p.x; s.py = p.y; }
    if (!done && t >= s.planAt) {
      done = true; s.planAt = t + 0.4;
      if (t - s.seen < 3) for (let k = 0; k < s.n; k++) { const a = s.m[k]; if (!a.los) { a.lastX = s.px; a.lastY = s.py; if (a.unseen > 2) a.unseen = 2; } }
      const P = tactP(), D = tactD(); if (P.plan) P.plan(s, D); else tactPlan(s, D);
    }
  }
  tactJobs(p);
  TACT.losMax = Math.max(TACT.losMax, TACT_LOS - TACT.los);
}
/* is the squad still on him? (then a member that can't see him keeps its role instead of walking to where it saw him last) */
function tactLink(a) { const c = a.tc; return !!(TACT.on && c && c.sq && (TACT.t - c.sq.seen < 3 || c.linkT > TACT.t)); }

/* does the squad send it to a place other than the soldier? (route finder, 04m: a unit that can shoot doesn't stop on its way then) */
function tactTo(a, x, y) { return !!(TACT.on && a.tc && a.tc.sq) && d2(x, y, G.player.x, G.player.y) > 60 * 60; }

/* ---------- sectors: who stands where round the soldier ---------- */
function tactSectors(p) {
  const occ = TACT.occ; occ.fill(0);
  for (const s of TACT.squads) for (let k = 0; k < s.n; k++) {
    const a = s.m[k], c = a.tc; if (d2(a.x, a.y, p.x, p.y) > TACT_FAR * TACT_FAR) continue;
    const g = (c.role === 'flank' || c.role === 'ring' || c.role === 'press') && c.ang === c.ang ? c.ang : Math.atan2(a.y - p.y, a.x - p.x);
    occ[tactSec(g)] += a.r > 16 ? 2 : 1;
  }
  for (let k = 0; k < TACT_N; k++) { const g = k / TACT_N * TAU, x = Math.cos(g), y = Math.sin(g), at = r => tactOpen(p.x + x * r, p.y + y * r, 14) && !fortBetween(p.x, p.y, p.x + x * r, p.y + y * r); TACT.open[k] = at(120) || at(190) ? 1 : 0; }
}
function tactSec(g) { return ((Math.round(g / TAU * TACT_N) % TACT_N) + TACT_N) % TACT_N; }
function tactLoad(k) { return TACT.occ[((k % TACT_N) + TACT_N) % TACT_N]; }
function tactFacing(g) { return Math.abs(angDiff(G.player.ang, g)); }
/* free ground a unit of radius r can stand on and walk to */
function tactOpen(x, y, r) {
  const w = G.world; if (x < r + 20 || y < r + 20 || x > w.W - r - 20 || y > w.H - r - 20) return false;
  H25.climb = false;
  if (navBlocked(x, y, r + 2, false)) return false;
  return !w.h25 || h25Home(x, y, h25Cls(r));
}
/* a free side of the soldier for this unit */
function tactAngle(a, c, role, side) {
  const p = G.player, b = Math.atan2(a.y - p.y, a.x - p.x), sb = c.sq ? c.sq.b : b, own = c.ang === c.ang ? tactSec(c.ang) : -1; let best = b, bs = 1e9;
  for (let k = 0; k < TACT_N; k++) {
    const g = k / TACT_N * TAU, tr = Math.abs(angDiff(b, g)), fs = angDiff(sb, g);
    let s = (TACT.occ[k] - (k === own ? 1 : 0)) * 1.1 + (tactLoad(k - 1) + tactLoad(k + 1)) * 0.35 + (TACT.open[k] ? 0 : 9);
    if (role === 'flank') { s += tr * 0.35 + (Math.abs(fs) < 1.1 ? 4 : 0) + (side && fs * side < 0 ? 3 : 0) + (tactFacing(g) < 0.6 ? 2 : 0) - tactFacing(g) * 0.3; }
    else s += tr * (role === 'ring' ? 0.9 : 1.6);
    if (s < bs) { bs = s; best = g; }
  }
  if (own >= 0) TACT.occ[own] = Math.max(0, TACT.occ[own] - 1); TACT.occ[tactSec(best)]++;
  c.ang = best; return best;
}

/* ---------- roles ---------- */
function tactRole(a, role, side, secs) {
  const c = a.tc; if (!c || (c.role === 'retreat' && c.roleT > TACT.t) || (c.role === 'regroup' && c.roleT > TACT.t && c.backT > TACT.t)) return false; // falling back: let it
  if (role === 'flank' && c.failT > TACT.t) role = 'press';
  if (c.role === role && (side || 0) === c.side) { c.roleT = Math.max(c.roleT, TACT.t + (secs || (role === 'flank' ? 0 : 1.2))); return true; }
  c.role = role; c.side = side || 0; c.roleT = TACT.t + (secs || (role === 'flank' ? 8 : 1.2)); c.arr = c.out = false; c.gT = 0; c.dir = 0; c.R = 0; c.chkT = 0;
  if (role === 'flank' || role === 'ring' || role === 'support') tactAngle(a, c, role, c.side);
  if (role === 'high') { const h = c.sq && c.sq.high; c.hx = h ? h.x : NaN; c.hy = h ? h.y : NaN; }
  return true;
}
/* the plan used when a faction has none of its own (and a base to call: it leaves flankers and retreats alone) */
function tactPlan(s, D) {
  const t = TACT.t; let light = 0, round = 0, cov = 0, fire = 0;
  if (D.retreat && tactShaken(s) && !s.mem.broke) { s.mem.broke = true; for (let i = 0; i < s.n; i++) if (tactKind(s.m[i]) !== 'heavy') tactRetreat(s.m[i]); }
  for (let i = 0; i < s.n; i++) { const c = s.m[i].tc; if (c.kind === 'melee') { light++; if (c.role === 'flank') round++; } else if (c.kind === 'fire') { fire++; if (c.role === 'cover') cov++; } }
  if (s.mem.broke && s.n >= 6 && !tactShaken(s)) { s.mem.broke = false; s.peak = s.n; } // friends joined: it counts anew
  const want = s.n >= 3 && s.dist < 620 ? Math.round(light * D.flank) : 0, wantC = Math.round(fire * D.cover);
  if (D.high && fire && tactSoldierHigh(s)) tactHighFor(s);
  for (let i = 0; i < s.n; i++) {
    const a = s.m[i], c = a.tc;
    if (c.role === 'retreat' || c.role === 'regroup') continue;
    if (D.retreat && tactHurt(a) && s.n > 1 && tactRetreat(a)) continue;
    if (c.kind === 'melee') {
      if (c.role === 'flank') continue;
      if (round < want && t - c.lastF > 6 && c.failT < t) { c.lastF = t; round++; tactRole(a, 'flank', round & 1 ? 1 : -1); } else tactRole(a, 'press');
    } else if (c.kind === 'fire') {
      if (s.high && c.role !== 'cover' && i % 2 === 0 && c.failT < t) tactRole(a, 'high', 0, 3);
      else if (c.role === 'cover') tactRole(a, 'cover');
      else if (cov < wantC) { cov++; tactRole(a, 'cover'); } else tactRole(a, 'support');
    } else tactRole(a, 'press');
  }
}
function tactShaken(s) { return s.peak >= 5 && s.n <= s.peak * 0.4; }
function tactHurt(a) { return !tdHeavy(a) && a.hp < a.max * 0.35; }
/* a.los of a hunting unit only reaches 420 (awareness, 04i); machines look farther (mlos), and lobbed shots need no view */
function tactSee(a) { return !!(a.los || (a.mlos && a.aggro)); }
function tactLobs(a) { return a.type === 'spewer' || a.type === 'levy'; }
function tactReach(a) { return clamp((a.d.keep || 0) + 40, 400, 520); } // cover farther out than this is no use: he'd be shot at from off the screen
function tactSoldierHigh(s) { return !!G.world.h25 && h25Above(G.player.x, G.player.y, s.x, s.y) >= S25.HIGH; }
function tactStrike(s) { s.goT = TACT.t; }
/* falling back: to the nearest friends away from the soldier, else straight away from him */
function tactRetreat(a) {
  const c = a.tc, p = G.player, t = TACT.t; if (!c || !c.sq || c.role === 'retreat' || c.backT > t || TACT.back >= 5 || a.state) return false;
  let bx = 0, by = 0, bs = 1e9; const d0 = Math.hypot(a.x - p.x, a.y - p.y) || 1;
  for (const s of TACT.squads) { if (s === c.sq || s.n < 3) continue; const d = Math.hypot(s.x - a.x, s.y - a.y); if (d > 700 || s.dist < d0) continue; if (d < bs) { bs = d; bx = s.x; by = s.y; } }
  if (bs > 1e8) {
    const g0 = Math.atan2(a.y - p.y, a.x - p.x); let ok = false;
    for (let k = 0; k < 7 && !ok; k++) { const g = g0 + (k + 1 >> 1) * (k & 1 ? 1 : -1) * 0.45, R = Math.min(560, d0 + 260); bx = p.x + Math.cos(g) * R; by = p.y + Math.sin(g) * R; ok = tactOpen(bx, by, a.r); }
    if (!ok) return false;
  }
  c.role = 'retreat'; c.roleT = t + 3.5; c.backT = t + 14; c.bx = bx; c.by = by; c.tok = false; c.out = false; TACT.back++; return true;
}

/* ---------- attack tokens ---------- */
function tactTokens(p) {
  const P = tactP(), D = tactD(), N = TACT.n, C = TACT.cap, K = P.tokens, t = TACT.t; N.melee = N.fire = N.heavy = 0;
  let near = 0, back = 0;
  for (const s of TACT.squads) for (let k = 0; k < s.n; k++) { const c = s.m[k].tc; if (c.role === 'retreat') back++; if (d2(s.m[k].x, s.m[k].y, p.x, p.y) < 500 * 500) near++; }
  TACT.back = back;
  const more = (p.mech || p.car ? 2 : 1), crowd = Math.floor(near / 14); // big hordes press harder; a vehicle takes more
  for (const k in C) C[k] = Math.round((K && K[k] ? K[k][D.i] : D[k]) * more) + (k === 'melee' ? crowd : 0);
  for (const s of TACT.squads) for (let k = 0; k < s.n; k++) {
    const a = s.m[k], c = a.tc; if (!c.tok) continue;
    const far = d2(a.x, a.y, p.x, p.y) > 300 * 300;
    if (a.stun > 0 || (!a.state && (c.kind === 'fire' ? (c.shotT ? t > c.shotT + 0.45 : t > c.tokT + 2) : c.kind === 'melee' ? far || t > c.tokT + 5 : t > c.tokT + 5))) { c.tok = false; c.tokW = t + (c.kind === 'fire' ? 0.2 : 0.8); }
    else if (N[c.kind] >= C[c.kind] && !a.state && !(a.bite > 0)) c.tok = false; // the cap went down (he left his vehicle, the crowd thinned)
    else N[c.kind]++;
  }
  for (let q = 0; q < 6 && N.melee < C.melee; q++) { // the nearest ones first
    let best = null, bd = 260 * 260;
    for (const s of TACT.squads) for (let k = 0; k < s.n; k++) {
      const a = s.m[k], c = a.tc; if (c.tok || c.kind !== 'melee' || a.stun > 0 || c.tokW > t || c.role === 'retreat' || c.role === 'regroup' || c.role === 'hold') continue;
      if (c.role === 'flank' && !c.arr) continue;
      const d = d2(a.x, a.y, p.x, p.y); if (d < bd) { bd = d; best = a; }
    }
    if (!best) break; best.tc.tok = true; best.tc.tokT = t; N.melee++;
  }
  for (let q = 0; q < 6; q++) { // ranged and heavy ones: whoever has been ready the longest, so nobody is left out
    let best = null, bt = 1e9;
    for (const s of TACT.squads) for (let k = 0; k < s.n; k++) {
      const a = s.m[k], c = a.tc; if (c.tok || c.kind === 'melee' || t - c.askT > 0.15 || a.stun > 0 || N[c.kind] >= C[c.kind] || c.role === 'retreat' || c.role === 'hold') continue;
      if (c.ask < bt) { bt = c.ask; best = a; }
    }
    if (!best) break; const c = best.tc; c.tok = true; c.tokT = t; c.shotT = 0; N[c.kind]++;
  }
}
/* ranged and heavy units ask when they are ready; held = the attack may not start yet */
function tactGate(a, c, dist) {
  const t = TACT.t;
  if (c.kind === 'melee') { if (!c.tok && dist > a.r + G.player.r + 30) { if (a.stT < 0.1) a.stT = 0.1; } else if (!c.tok) { if (a.atkT < 0.1) a.atkT = 0.1; if (a.stT < 0.1) a.stT = 0.1; } return; }
  const heavy = c.kind === 'heavy', v = heavy ? a.stT : a.atkT;
  const see = heavy || tactSee(a) || tactLobs(a);
  if (c.tok) { if (v > 0.4 && !c.shotT) c.shotT = t; if (!see && v < 0.05) a.atkT = 0.05; return; } // on its way out of cover: no shot into the rock
  if (v > 0.12) return;
  if (c.tokW < t && (see || (c.role === 'cover' && c.cov && d2(a.x, a.y, c.cov.x, c.cov.y) < 40 * 40))) { if (t - c.askT > 0.15) c.ask = t; c.askT = t; } // stands in line; tactTokens serves whoever waits longest
  if (heavy) a.stT = 0.12; else a.atkT = 0.12;
}

/* ---------- steering ---------- */
function tactGo(a, x, y, s) {
  const dx = x - a.x, dy = y - a.y, l = Math.hypot(dx, dy); TAC.gx = x; TAC.gy = y; TAC.s = s;
  if (l < 7) { TAC.x = TAC.y = 0; return true; }
  const k = l < 24 ? l / 24 : 1; TAC.x = dx / l; TAC.y = dy / l; TAC.s = s * k; return true;
}
function tactHold(a) { TAC.x = TAC.y = 0; TAC.s = 0; TAC.gx = a.x; TAC.gy = a.y; return true; }
function tactAway(a, s) { const p = G.player, d = Math.hypot(a.x - p.x, a.y - p.y) || 1; return tactGo(a, a.x + (a.x - p.x) / d * 140, a.y + (a.y - p.y) / d * 140, s); }
/* one step of a walk round the soldier to angle g at distance R; the next point is chosen a few times a second and checked for rocks and cliffs */
function tactArc(a, g, R, s) {
  const c = a.tc, p = G.player, t = TACT.t;
  if (t >= c.gT) {
    c.gT = t + 0.18 + a.side * 0.03;
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy), b = Math.atan2(dy, dx), df = angDiff(b, g);
    if (!c.dir) { // the short way, unless that crosses his aim and the long way isn't much longer
      c.dir = df < 0 ? -1 : 1;
      const f = angDiff(b, p.ang) * c.dir, l = Math.abs(df);
      if (f > 0 && f < l && l > 1.9 && d < 520) c.dir = -c.dir;
    }
    let left = df * c.dir; if (left < -0.5) left += TAU; if (Math.abs(left) < 0.3) { left = 0; }
    const st = Math.min(Math.max(left, 0), clamp(130 / Math.max(d, 90), 0.28, 0.7)), inAim = Math.abs(angDiff(p.ang, b + c.dir * st)) < 0.5 && !p.dead,
      wide = left > 0.5 ? clamp(d + (inAim ? 70 : 0), R + 40, 520) : R; // swings wider while it crosses his aim
    c.ok = false;
    for (let k = 0; k < 5 && !c.ok; k++) {
      const q = b + c.dir * st * (k === 4 ? 1.6 : 1) + (left ? 0 : df), r = Math.max(60, wide + (k === 1 ? 70 : k === 2 ? -60 : k === 3 ? 140 : 0));
      c.gx = p.x + Math.cos(q) * r; c.gy = p.y + Math.sin(q) * r;
      c.ok = tactOpen(c.gx, c.gy, a.r) && (!G.world.h25 || h25Walk(a.x, a.y, c.gx, c.gy, h25Need(a.r)));
    }
    if (!c.ok && left && c.role === 'flank') { c.gx = p.x + Math.cos(g) * R; c.gy = p.y + Math.sin(g) * R; c.ok = tactOpen(c.gx, c.gy, a.r); } // no way along the arc: the route finder leads it to the slot
  }
  return c.ok ? tactGo(a, c.gx, c.gy, s) : false;
}
function tactStuck(a, c) { // no headway in 1.2 s
  const t = TACT.t; if (t < c.chkT) return false;
  const was = c.chkT > 0 && d2(a.x, a.y, c.chkX, c.chkY) < 22 * 22; c.chkT = t + 1.2; c.chkX = a.x; c.chkY = a.y; return was;
}
function tactRing(a) { const P = tactP(); return (P.ring || 120) + a.r; }
function tactSteer(a, dt, p, dx, dy, dist, wx, wy, spd) {
  const c = a.tc; if (!TACT.on || !c || !c.sq) return false;
  const s = c.sq, t = TACT.t, P = tactP(); if (!a.los) { dx = p.x - a.x; dy = p.y - a.y; dist = Math.hypot(dx, dy) || 1; }
  tactGate(a, c, dist);
  const sp = a.d.speed * G.diff.speed * c.spd;
  if (c.role === 'retreat') {
    if (t > c.roleT || d2(a.x, a.y, c.bx, c.by) < 60 * 60 || tactStuck(a, c)) { c.role = 'regroup'; c.roleT = t + 1.4; }
    return tactGo(a, c.bx, c.by, sp * 1.05);
  }
  if (c.kind !== 'fire' && fortBetween(a.x, a.y, p.x, p.y)) return false; // a fort's walls between them: first round to his side, then its place there
  if (P.steer) { const r = P.steer(a, c, s, p, dist, spd); if (r !== undefined) return r; }
  if (dist > TACT_FAR) return false;
  if (t > c.roleT && c.role !== 'press') { if (c.role === 'flank') c.failT = t + 4; c.role = 'press'; c.arr = false; c.gT = 0; c.dir = 0; }
  switch (c.role) {
    case 'press': return tactPress(a, c, p, dist, sp);
    case 'flank': {
      if (!c.arr) {
        const left = Math.abs(angDiff(Math.atan2(a.y - p.y, a.x - p.x), c.ang));
        if (left < 0.4 && dist < 320) { c.arr = true; c.arrT = t; if (t - s.firstT > 5) s.firstT = t; }
        else if (tactStuck(a, c)) { if (c.dir && !c.turned) { c.dir = -c.dir; c.turned = true; c.gT = 0; } else { c.failT = t + 4; c.turned = false; c.role = 'press'; return false; } }
        else return tactArc(a, c.ang, clamp(tactRing(a) + 70, 150, 260), sp * 1.12);
      }
      // there: wait for the others, then all together
      if (t - s.goT < 4 || dist < 130 || t - s.firstT > tactD().wait || tactArrived(s)) { s.goT = t - s.goT < 4 ? s.goT : t; c.role = 'press'; c.roleT = t + 3; c.turned = false; return false; }
      return tactArc(a, c.ang, clamp(dist, 150, 260), sp * 0.6) || tactHold(a);
    }
    case 'ring': {
      if (t - s.goT < 4 && c.kind === 'melee') { c.role = 'press'; return false; }
      return tactCircle(a, c, p, dist, sp, c.R || (c.kind === 'melee' ? tactRing(a) : a.d.keep || 260));
    }
    case 'support': {
      if (c.kind === 'melee') return tactPress(a, c, p, dist, sp);
      const left = Math.abs(angDiff(Math.atan2(a.y - p.y, a.x - p.x), c.ang)), keep = a.d.keep || 280;
      if (dist > keep + 160 || left < 0.45 || tactStuck(a, c)) { if (left >= 0.45) c.ang = Math.atan2(a.y - p.y, a.x - p.x); return false; }
      return tactArc(a, c.ang, keep, sp * 0.9);
    }
    case 'cover': return tactUseCover(a, c, p, dist, sp);
    case 'high': {
      if (s.high && c.failT < t) { c.hx = s.high.x; c.hy = s.high.y; }
      if (c.hx !== c.hx || c.failT > t) return false;
      const d = d2(a.x, a.y, c.hx, c.hy); // several share the spot: close to it with a clear view is good enough
      if (d > 30 * 30 && !(d < 95 * 95 && tactSee(a) && G.world.h25 && h25Above(a.x, a.y, p.x, p.y) >= S25.HIGH)) { if (!tactStuck(a, c)) return tactGo(a, c.hx, c.hy, sp * 1.1); c.failT = t + 5; return false; }
      return tactHold(a);
    }
    case 'hold': return tactHold(a);
    case 'regroup': {
      if (d2(a.x, a.y, s.x, s.y) < 90 * 90 || s.n < 2 || s.dist < 160) return dist < 260 ? tactAway(a, sp * 0.7) : tactHold(a);
      return tactGo(a, s.x, s.y, sp);
    }
  }
  return false;
}
function tactArrived(s) { let n = 0, r = 0; for (let i = 0; i < s.n; i++) { const c = s.m[i].tc; if (c.role === 'flank') { n++; if (c.arr) r++; } } return r >= n * 0.7; }
function tactPress(a, c, p, dist, sp) {
  if (c.tok || c.kind !== 'melee') return false;
  const R = tactRing(a);
  if (dist > R + 200) return false;
  if (c.ang !== c.ang || tactOff(a, p, c)) tactAngle(a, c, 'press', 0);
  return tactCircle(a, c, p, dist, sp, R);
}
function tactOff(a, p, c) { return Math.abs(angDiff(Math.atan2(a.y - p.y, a.x - p.x), c.ang)) > 1.2; }
/* hold a slot at distance R and drift round him with it, breathing in and out a little so a waiting pack never looks frozen */
function tactCircle(a, c, p, dist, sp, R) {
  c.ang += a.side * TACT_DRIFT * (0.6 + 0.4 * Math.sin(a.leg * 1.3)) * TACT.dt;
  const r = R + Math.sin(a.leg * 1.7 + a.side) * 14, close = Math.abs(dist - r) < 40 && Math.abs(angDiff(Math.atan2(a.y - p.y, a.x - p.x), c.ang)) < 0.35;
  if (!TACT.open[tactSec(c.ang)]) a.side = -a.side, c.ang += a.side * 0.4;
  c.dir = 0; return tactArc(a, c.ang, r, close ? sp * 0.45 : sp) || (dist < R - 20 ? tactHold(a) : false);
}
const TACT_DRIFT = 0.35; // radians a second

/* ---------- cover ---------- */
function tactUseCover(a, c, p, dist, sp) {
  const v = c.cov, t = TACT.t;
  if (!v || t > c.covT) tactCover(a); // none yet, or time to check it again
  if (!v) { if (c.ang !== c.ang) tactAngle(a, c, 'support', 0); return false; }
  if (dist < 120) return false; // he is on top of it: fight
  if (d2(v.x, v.y, p.x, p.y) > (tactReach(a) + 25) ** 2) { c.cov = null; c.covT = t + 0.8; return false; } // he has moved off: after him
  if (t - Math.max(c.tokT, c.covA) > 6) { c.cov = null; c.covT = t + 4; return false; } // no attack in 6 s: this is no good, go and find him
  const ready = a.atkT <= 0.35 && !(c.tokW > t) && (c.tok || TACT.n[c.kind] < TACT.cap[c.kind]); // no use standing in the open without a turn to shoot
  if (c.out) { if (a.atkT > 0.6 || t > c.outT) { c.out = false; } }
  else if (ready && d2(a.x, a.y, v.x, v.y) < 40 * 40) { c.out = true; c.outT = t + 2.6; }
  if (tactStuck(a, c) && !c.out && d2(a.x, a.y, v.x, v.y) > 40 * 40) { c.cov = null; c.covT = t + 1.5; return false; }
  if (c.out && tactSee(a) && d2(a.x, a.y, v.px, v.py) < 30 * 30) return tactHold(a);
  return c.out ? tactGo(a, v.px, v.py, sp) : tactGo(a, v.x, v.y, sp);
}
/* jobs: one sight line at a time, TACT_LOS a frame for everybody. A job tests its candidates in order and stops at the first good one. */
function tactJob() { const J = TACT.jobs; return J[TACT.jobN++] || (J[TACT.jobN - 1] = { a: null, sq: null, high: false, n: 0, i: 0, ph: 0, x: new Float32Array(8), y: new Float32Array(8), s: new Float32Array(8), ox: new Float32Array(8), oy: new Float32Array(8) /* ox: 1 = the spot it has, oy: size of what it hides behind */ }); }
function tactCand(j, x, y, s, ox, oy) { // keep the best 6, sorted
  let k = Math.min(j.n, 5); if (j.n >= 6 && s >= j.s[5]) return;
  while (k > 0 && j.s[k - 1] > s) { j.x[k] = j.x[k - 1]; j.y[k] = j.y[k - 1]; j.s[k] = j.s[k - 1]; j.ox[k] = j.ox[k - 1]; j.oy[k] = j.oy[k - 1]; k--; }
  j.x[k] = x; j.y[k] = y; j.s[k] = s; j.ox[k] = ox; j.oy[k] = oy; if (j.n < 6) j.n++;
}
function tactTaken(a, x, y) { const s = a.tc.sq; for (const q of TACT.squads) if (q === s || d2(q.x, q.y, x, y) < 500 * 500) for (let i = 0; i < q.n; i++) { const b = q.m[i]; if (b !== a && b.tc.cov && d2(b.tc.cov.x, b.tc.cov.y, x, y) < 34 * 34) return true; } return false; }
function tactCover(a) {
  const c = a.tc; if (!c || c.job || TACT.jobN >= 12) return;
  c.job = true; const j = tactJob(), p = G.player, w = G.world, R = 260, keep = a.d.keep || 300; j.a = a; j.sq = c.sq; j.high = false; j.n = j.i = j.ph = 0; const far = tactReach(a);
  if (c.cov) tactCand(j, c.cov.x, c.cov.y, -500, 1, c.covR); // still good?
  const add = (hx, hy, rr) => { // behind a round thing at hx, hy
    const dx = hx - p.x, dy = hy - p.y, d = Math.hypot(dx, dy) || 1; if (d < 130 || d > far) return;
    const ux = dx / d, uy = dy / d, o = rr + a.r + 7, x = hx + ux * o, y = hy + uy * o;
    if (!tactOpen(x, y, a.r) || tactTaken(a, x, y) || (w.h25 && !h25Walk(a.x, a.y, x, y, h25Need(a.r)))) return; // (only places it can walk to directly: a route per unit would cost too much)
    tactCand(j, x, y, Math.hypot(x - a.x, y - a.y) + Math.abs(d - keep) * 0.6, 0, rr);
  };
  const g0 = clamp((a.x - R) / ROCK_CELL | 0, 0, w.gw - 1), g1 = clamp((a.x + R) / ROCK_CELL | 0, 0, w.gw - 1), h0 = clamp((a.y - R) / ROCK_CELL | 0, 0, w.gh - 1), h1 = clamp((a.y + R) / ROCK_CELL | 0, 0, w.gh - 1);
  for (let gy = h0; gy <= h1; gy++) for (let gx = g0; gx <= g1; gx++) for (const rk of w.grid[gx + gy * w.gw]) if (rk.r > a.r + 8 && d2(rk.x, rk.y, a.x, a.y) < R * R) add(rk.x, rk.y, rk.r * 0.95);
  for (const q of w.props) if (d2(q.x, q.y, a.x, a.y) < R * R) add(q.x, q.y, 26);
  if (w.h25) for (let k = 0; k < 24; k++) { // ledges, trenches, crater rims: ground lower than a point nearer to him
    const g = k / 12 * TAU, l = k < 12 ? 90 : 190, x = a.x + Math.cos(g) * l, y = a.y + Math.sin(g) * l, dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1;
    if (d < 140 || d > far) continue; let up = 0; const h = h25At(x, y); for (let q = 24; q <= 72; q += 24) up = Math.max(up, h25At(x + dx / d * q, y + dy / d * q) - h);
    if (up < 14 || !tactOpen(x, y, a.r) || tactTaken(a, x, y) || !h25Walk(a.x, a.y, x, y, h25Need(a.r))) continue;
    tactCand(j, x, y, l + Math.abs(d - keep) * 0.6, 0, 40);
  }
}
function tactHighFor(s) {
  if (!G.world.h25 || TACT.t < s.highT || TACT.jobN >= 12 || !s.n) return s.high;
  s.highT = TACT.t + 3; const j = tactJob(), p = G.player; j.a = s.m[0]; j.sq = s; j.high = true; j.n = j.i = j.ph = 0;
  const hp = h25At(p.x, p.y);
  for (const cl of G.world.h25.cliffs) {
    if (cl.h < hp + S25.HIGH || d2(cl.x, cl.y, s.x, s.y) > 800 * 800) continue;
    for (let k = 0; k < cl.pts.length; k += 2) {
      const q = cl.pts[k], l = Math.hypot(q[0] - cl.x, q[1] - cl.y) || 1, f = Math.max(0.2, 1 - 34 / l), x = lerp(cl.x, q[0], f), y = lerp(cl.y, q[1], f), d = Math.hypot(x - p.x, y - p.y);
      if (d < 170 || d > 400 || h25At(x, y) < hp + S25.HIGH || !tactOpen(x, y, 14)) continue;
      tactCand(j, x, y, Math.hypot(x - s.x, y - s.y) + Math.abs(d - 340) * 0.5, 0, 0);
    }
  }
  return s.high;
}
/* a sight line from a spot to the soldier, with nobody's eyes in particular */
function tactClear(x, y) { TACT.los--; S25.who = null; return lineOfSight(x, y, G.player.x, G.player.y); }
function tactJobEnd(j, i) { // the job object goes back behind the queue
  if (!j.high && j.a && j.a.tc) j.a.tc.job = false;
  j.a = j.sq = null; const J = TACT.jobs, n = --TACT.jobN; for (let k = i; k < n; k++) J[k] = J[k + 1]; J[n] = j;
}
function tactJobs(p) {
  const J = TACT.jobs;
  while (TACT.jobN && TACT.los > 0) {
    const j = J[0], a = j.a, c = a.tc; let end = false;
    if (a.hp <= 0 || !c || !j.sq.n) end = true;
    else if (j.i >= j.n) { end = true; if (j.high) j.sq.high = null; else { c.cov = null; c.covT = TACT.t + 1.6; } } // nothing here
    else if (j.high) { if (tactClear(j.x[j.i], j.y[j.i])) { const h = j.sq.high = j.sq.highP; h.x = j.x[j.i]; h.y = j.y[j.i]; end = true; } else j.i++; }
    else {
      const x = j.x[j.i], y = j.y[j.i];
      if (j.ph === 0) { if (tactClear(x, y)) j.i++; else if (j.ox[j.i] && d2(p.x, p.y, c.covPX, c.covPY) < 70 * 70) end = true; else j.ph = 1; } // the old spot still hides it and he hasn't moved
      else { // the place to shoot from: a step to the side (nearer side first), then a longer one
        const d = Math.hypot(p.x - x, p.y - y) || 1, ux = (p.x - x) / d, uy = (p.y - y) / d, rr = j.oy[j.i], k = j.ph - 1, sd = (k & 1 ? -1 : 1) * a.side, o = rr + a.r + (k < 2 ? 8 : 30), f = k < 2 ? 10 : 34;
        const px = x - uy * sd * o + ux * f, py = y + ux * sd * o + uy * f;
        if (tactOpen(px, py, a.r) && tactClear(px, py)) { const v = c.covS; v.x = x; v.y = y; v.px = px; v.py = py; if (!c.cov) c.covA = TACT.t; c.cov = v; c.covPX = p.x; c.covPY = p.y; c.covR = rr; end = true; }
        else if (++j.ph > 4) { j.ph = 0; j.i++; }
      }
    }
    if (end) { if (!j.high && c && c.cov) c.covT = TACT.t + 0.7; tactJobEnd(j, 0); }
  }
}

/* ---------- debug overlay (window.__tactDebug, screen space, both views) ---------- */
const TACT_COL = { press: '#ff5a48', flank: '#ffd23c', ring: '#ff9a3a', support: '#5ab4ff', cover: '#59d98a', high: '#c08cff', hold: '#cfd6de', regroup: '#9fd8ff', retreat: '#ffffff' };
function tactDraw() {
  const X = (x, y) => w2sx(x), Y = (x, y) => w2sy(y, groundZ(x, y)), line = (x0, y0, x1, y1) => { ctx.beginPath(); ctx.moveTo(X(x0, y0), Y(x0, y0)); ctx.lineTo(X(x1, y1), Y(x1, y1)); ctx.stroke(); }, dot = (x, y, r) => { ctx.beginPath(); groundArc(ctx, X(x, y), Y(x, y), r, 0, TAU); ctx.stroke(); };
  const p = G.player; ctx.save(); ctx.lineWidth = 1.5; ctx.font = '700 11px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center';
  for (let k = 0; k < TACT_N; k++) { const g = k / TACT_N * TAU; ctx.strokeStyle = TACT.open[k] ? 'rgba(255,255,255,.5)' : 'rgba(255,0,0,.8)'; dot(p.x + Math.cos(g) * 150, p.y + Math.sin(g) * 150, 2 + TACT.occ[k] * 2); }
  for (const s of TACT.squads) {
    ctx.strokeStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < s.n; i++) line(s.x, s.y, s.m[i].x, s.m[i].y);
    ctx.fillStyle = '#fff'; ctx.fillText('#' + s.id + ' ' + s.n + '/' + s.peak, X(s.x, s.y), Y(s.x, s.y));
    if (s.high) { ctx.strokeStyle = TACT_COL.high; dot(s.high.x, s.high.y, 12); }
    for (let i = 0; i < s.n; i++) {
      const a = s.m[i], c = a.tc, col = TACT_COL[c.role] || '#fff'; ctx.strokeStyle = ctx.fillStyle = col; dot(a.x, a.y, (a.r + 5) * SCALE);
      if (c.tok) { ctx.lineWidth = 4; dot(a.x, a.y, (a.r + 9) * SCALE); ctx.lineWidth = 1.5; }
      ctx.fillText(c.role + (c.arr ? '!' : ''), X(a.x, a.y), Y(a.x, a.y) - (a.r + 12) * SCALE);
      if (c.role === 'flank' || c.role === 'ring') { line(a.x, a.y, c.gx, c.gy); dot(p.x + Math.cos(c.ang) * 190, p.y + Math.sin(c.ang) * 190, 5); }
      if (c.role === 'cover' && c.cov) { ctx.fillRect(X(c.cov.x, c.cov.y) - 4, Y(c.cov.x, c.cov.y) - 4, 8, 8); line(c.cov.x, c.cov.y, c.cov.px, c.cov.py); dot(c.cov.px, c.cov.py, 4); }
    }
  }
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText('tokens melee ' + TACT.n.melee + '/' + TACT.cap.melee + '  fire ' + TACT.n.fire + '/' + TACT.cap.fire + '  heavy ' + TACT.n.heavy + '/' + TACT.cap.heavy + '  jobs ' + TACT.jobN + '  sight lines max ' + TACT.losMax, 20, VH - 40);
  ctx.restore();
}
