/* 2.5D shots, cover, high ground, digging (needs 04j-height.js; everything off while G.world.h25 is null: every hook tests that first).

   Bullets: b.az = absolute height, b.vz = climb per second (for the renderer), set by s25Launch (end of fireBullet, 04-entities).
   A shot leaves at muzzle height and runs in a straight line to what it is aimed at: b.za (height wanted there), b.zd (distance left),
   b.zg (ground there). Once there a friendly shot flies on level over that ground, so rounds that miss still reach whatever stands behind.
   b.g0 = the ground the shot belongs to now, b.hg = the ground the shooter stood on (high ground bonus), b.lift = how much rim it may still clear.
   Friendly shots never stop on ground of their own level (nobody trips over the lip of his own plateau); enemy shots stop on anything. */
const S25 = {
  EYE: 18, PRONE: 6,       // muzzle and eye height, standing and lying down
  FLAT: 14,                // targets within this of the shot's own ground are always hit: flat play stays flat
  TOL: 16,                 // extra room above and below a bug
  PTOL: 8,                 // the same for the soldier
  OWN: 8,                  // ground up to this above the shot's own level doesn't stop friendly shots
  LIFT: 14,                // friendly shots clear a rim this much too high (you hold the gun over the edge)
  CURSOR: 90,              // an enemy this close to the cursor is what you are aiming at
  HIGH: 25, HIDMG: 1.15,   // high ground: this much above the target, +15% bullet damage
  SEEN: 1.25, VIEW: 0.9,   // ...enemies below see you from farther, the camera pulls back
  REACH: 22,               // melee works within this height
  COVER: 0.25,             // blast damage through terrain
  SLOPE: 13,               // digging never leaves a steeper step between two cells (H25.CLIFF is 20)
  RIM: 6, DEEP: 48,        // highest rim, deepest hole below the original ground
  z: null,                 // height of the next explosion (null = just above the ground)
  who: null,               // the enemy whose eyes the next sight line starts from
};
for (const b of BULLETS) { b.az = b.vz = b.za = b.zd = b.zg = b.g0 = b.hg = b.lift = 0; }

/* ---------- heights of things ---------- */
function s25Low(p) { return p.proneT > 0 || p.diveT > 0 || p.ragT > 0; }
function s25PlayerEye(p) { return h25At(p.x, p.y) + (p.z || 0) + (p.mech ? 34 : p.car ? 22 : s25Low(p) ? S25.PRONE : S25.EYE); }
function s25PlayerMid(p) { return h25At(p.x, p.y) + (p.z || 0) + (p.mech ? 26 : s25Low(p) ? 5 : 14); }
function s25BugMid(a) { return h25At(a.x, a.y) + (a.z || 0) + (a.d.fly ? a.h || 0 : clamp(a.r * 0.9, 8, 18)); }

/* ---------- aiming ---------- */
const SHOT25 = { z0: 0, za: 0, D: 1, g0: 0, zg: 0, foe: false, z: 0 }; // the shot being worked out; .z = height where s25Walk stopped
/* follow the shot in SHOT25 from x, y along ux, uy: how far it gets before the ground stops it (L = all the way) */
function s25Walk(x, y, ux, uy, L) {
  const R = SHOT25; let z = R.z0, left = R.D, g0 = R.g0, lift = S25.LIFT;
  const k = (R.za - R.z0) / Math.max(1, R.D);
  for (let s = 8; s < L; s += 8) {
    if (R.foe) z += k * 8;
    else if (left > 0) { z += (R.za - z) * Math.min(1, 8 / left); left -= 8; if (left <= 0) g0 = R.zg; }
    const g = h25At(x + ux * s, y + uy * s);
    if (g <= z - 1) continue;
    if (R.foe) { R.z = z; return s; }
    const up = g + 3 - z;
    if (g <= g0 + S25.OWN) z = g + 3;
    else if (up <= lift) { lift -= up; z = g + 3; }
    else { R.z = z; return s; }
  }
  R.z = z; return L;
}
/* can the shot (SHOT25.z0, g0) get from x, y to this enemy? Leaves it aimed there. */
function s25CanHit(x, y, a) {
  const dx = a.x - x, dy = a.y - y, D = Math.hypot(dx, dy) || 1;
  SHOT25.za = s25BugMid(a); SHOT25.D = D; SHOT25.zg = h25At(a.x, a.y);
  return s25Walk(x, y, dx / D, dy / D, D - a.r * 0.5) >= D - a.r * 0.5;
}
/* aim a friendly shot: the nearest enemy it can reach along its line, else one near the cursor (cx, cy), else the ground at the cursor.
   Without a cursor (turrets, dog, gunner) it flies level when nothing is on the line. */
function s25AimAt(x, y, ux, uy, L, cx, cy) {
  const R = SHOT25, A = G.aliens, cur = cx != null, cd = cur ? Math.hypot(cx - x, cy - y) : L;
  let best = null, bt = L + 60, near = null, nd = 1e9;
  for (let i = 0; i < A.length; i++) {
    const a = A[i]; if (a.hp <= 0 || a.emerge > 0 || a.under) continue;
    const dx = a.x - x, dy = a.y - y, t = dx * ux + dy * uy;
    if (t < -a.r - 20 || t > L + a.r) continue;
    if (t < bt && Math.abs(dx * uy - dy * ux) < a.r + 6 + 0.05 * Math.max(0, t) && s25CanHit(x, y, a)) { best = a; bt = t; }
    else if (cur) { const q = Math.hypot(a.x - cx, a.y - cy) - a.r; if (q < S25.CURSOR && q < nd && s25CanHit(x, y, a)) { near = a; nd = q; } }
  }
  if (near && (!best || bt > cd + 60)) { best = near; bt = (near.x - x) * ux + (near.y - y) * uy; }
  if (best) {
    R.za = s25BugMid(best); R.zg = h25At(best.x, best.y); R.D = Math.max(1, bt - best.r * 0.5);
    if (bt < best.r + 12) { R.z0 = R.za; R.g0 = R.zg; } // pressed against the muzzle
  } else {
    R.D = cur ? Math.max(24, Math.min(cd, L)) : L; R.zg = cur ? h25At(cx, cy) : R.g0;
    R.za = Math.abs(R.zg - R.g0) <= S25.FLAT ? R.zg + S25.EYE : R.zg + 12;
  }
  return best;
}
/* where a friendly shot starts: muzzle height over the ground its owner stands on (the muzzle itself may hang over an edge) */
function s25From(x, y, ux, uy, mine) {
  const p = G.player, R = SHOT25; R.foe = false;
  if (p && !p.dead && (mine || d2(x, y, p.x, p.y) < 36 * 36)) { // the soldier, his vehicle or gun; the dog and the wing hover beside him
    const s = p.emp && mine ? p.emp : p;
    R.g0 = h25At(s.x, s.y); R.z0 = p.emp && mine ? R.g0 + 20 : R.g0 + (p.z || 0) + (p.mech ? 34 : p.car ? 22 : S25.EYE);
  } else { R.g0 = h25At(x - ux * 22, y - uy * 22); R.z0 = R.g0 + S25.EYE; }
}
/* every new bullet (fireBullet): give it a height and a slope */
function s25Launch(b, ang, speed, from) {
  const ux = Math.cos(ang), uy = Math.sin(ang), L = speed * b.life, p = G.player, R = SHOT25;
  if (from === 1) { s25Foe(b, h25At(b.x - ux * 16, b.y - uy * 16) + S25.EYE); return; }
  s25From(b.x, b.y, ux, uy, from === 0);
  b.hg = R.g0;
  if (from === 0 && p) { const t = aimPoint(L); s25AimAt(b.x, b.y, ux, uy, L, t.x, t.y); } else s25AimAt(b.x, b.y, ux, uy, L);
  s25Set(b, speed);
}
function s25Set(b, speed) {
  const R = SHOT25;
  b.az = R.z0; b.za = R.za; b.zd = R.D; b.zg = R.zg; b.g0 = R.g0; b.lift = S25.LIFT;
  b.vz = (b.za - b.az) / Math.max(1, b.zd) * speed;
}
/* an enemy shot from height z0: at the soldier's real height, and straight on from there */
function s25Foe(b, z0) {
  const p = G.player, sp = Math.hypot(b.vx, b.vy) || 1, D = Math.max(1, Math.hypot(p.x - b.x, p.y - b.y));
  b.az = z0; b.g0 = b.hg = z0 - S25.EYE; b.lift = 0; b.zd = 0;
  b.vz = p.dead || p.dropT > 0 ? 0 : (s25PlayerMid(p) - z0) / D * sp;
}
/* a shot from something in the air (door gunner): z above the ground below it */
function s25High(b, up) {
  if (!b) return;
  const R = SHOT25, sp = Math.hypot(b.vx, b.vy) || 1; R.foe = false;
  R.g0 = h25At(b.x, b.y) + up; R.z0 = R.g0;
  s25AimAt(b.x, b.y, b.vx / sp, b.vy / sp, sp * b.life); s25Set(b, sp);
}
/* homing (steerMissiles): keep the climb on the target */
function s25Home(b, a) { b.za = s25BugMid(a); b.zg = h25At(a.x, a.y); b.zd = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y) - a.r * 0.5); b.vz = (b.za - b.az) / b.zd * Math.hypot(b.vx, b.vy); }
/* one sub-step of flight, after b.x/b.y moved; true = the ground stopped it (put back to just in front) */
function s25Step(b, dt) {
  if (b.from === 1) b.az += b.vz * dt;
  else if (b.zd > 0) {
    const ds = Math.hypot(b.vx, b.vy) * dt;
    b.az += (b.za - b.az) * Math.min(1, ds / b.zd); b.zd -= ds;
    if (b.zd <= 0) { b.vz = 0; b.g0 = b.zg; }
  }
  const g = h25At(b.x, b.y);
  if (g <= b.az - 1) return false;
  if (b.from !== 1) {
    const up = g + 3 - b.az;
    if (g <= b.g0 + S25.OWN) { b.az = g + 3; return false; }
    if (up <= b.lift) { b.lift -= up; b.az = g + 3; return false; }
  } else if (g <= b.az + 1) return false;
  b.x -= b.vx * dt; b.y -= b.vy * dt;
  return true;
}
/* is the bullet at the height of the bug it is over? */
function s25Hits(b, a) {
  if (a.colo) return true; // giants reach any height
  const g = h25At(a.x, a.y);
  if (Math.abs(g - b.g0) <= S25.FLAT) return true;
  const f = g + (a.z || 0) + (a.d.fly ? (a.h || 0) - 10 : 0);
  return b.az > f - S25.TOL && b.az < f + (a.d.fly ? 20 : a.r * 1.8) + S25.TOL;
}
function s25HitsPlayer(b, p) {
  const g = h25At(p.x, p.y), z = p.z || 0;
  if (z < 10 && Math.abs(g - b.g0) <= S25.FLAT) return true;
  return b.az > g + z - S25.PTOL && b.az < g + z + (p.mech ? 56 : s25Low(p) ? 10 : 26) + S25.PTOL;
}
/* bullet damage multiplier: shooting down from high ground */
function s25Dmg(b, a) { return G.world.h25 && b.from === 0 && b.hg - h25At(a.x, a.y) >= S25.HIGH ? S25.HIDMG : 1; }

/* ---------- beams ---------- */
/* the soldier's hitscan weapons (w2RayEnd): how far the line from x, y gets; leaves the aim in SHOT25 for s25RayHits */
function s25Ray(x, y, ca, sa, range) {
  s25From(x, y, ca, sa, true);
  const t = aimPoint(range); s25AimAt(x, y, ca, sa, range, t.x, t.y);
  return s25Walk(x, y, ca, sa, range);
}
/* does that line pass this bug at its height? t = how far along it is */
function s25RayHits(a, t) {
  if (a.colo) return true;
  const R = SHOT25, g = h25At(a.x, a.y);
  if (Math.abs(g - (t < R.D - a.r ? R.g0 : R.zg)) <= S25.FLAT) return true;
  const z = R.z0 + (R.za - R.z0) * clamp(t / R.D, 0, 1), f = g + (a.z || 0) + (a.d.fly ? (a.h || 0) - 10 : 0);
  return z > f - S25.TOL && z < f + (a.d.fly ? 20 : a.r * 1.8) + S25.TOL;
}
/* an enemy's beam from its mouth (x, y) towards the soldier's height: its length, at most L */
function s25Beam(a, x, y, ca, sa, L) {
  const R = SHOT25, p = G.player;
  R.foe = true; R.z0 = h25At(a.x, a.y) + 40; R.za = s25PlayerMid(p); R.D = Math.max(1, Math.hypot(p.x - x, p.y - y));
  return s25Walk(x, y, ca, sa, L);
}

/* ---------- sight ---------- */
/* the terrain part of lineOfSight: points that are the soldier (or his muzzle), or the enemy in S25.who, use their real eye height */
function s25Eye(x, y) {
  const p = G.player, a = S25.who;
  if (p) {
    if (x === p.x && y === p.y) return s25PlayerEye(p);
    if (d2(x, y, p.x, p.y) < 441 && Math.abs(x - p.x - Math.cos(p.ang) * 20) < 0.01 && Math.abs(y - p.y - Math.sin(p.ang) * 20) < 0.01) return s25PlayerEye(p);
  }
  if (a && x === a.x && y === a.y) return h25At(x, y) + (a.z || 0) + (a.d.fly ? Math.max(S25.EYE, a.h || 0) : S25.EYE + Math.max(0, a.r - 20) * 0.6);
  return h25At(x, y) + S25.EYE;
}
function s25Los(x0, y0, x1, y1) { return h25Los(x0, y0, s25Eye(x0, y0), x1, y1, s25Eye(x1, y1)); }
/* sight range multiplier for one enemy (updateAwareness): you stand out on high ground. Also marks whose eyes are looking. */
function s25Seen(a, p) { S25.who = a; return h25At(p.x, p.y) - h25At(a.x, a.y) >= S25.HIGH ? S25.SEEN : 1; }
/* the soldier stands on high ground (camera, finding sites) */
function s25OnHigh() { const p = G.player; return !!(G.world && G.world.h25 && p && !p.dead && h25At(p.x, p.y) >= S25.HIGH); }

/* ---------- melee ---------- */
/* are the soldier and this enemy close enough in height to touch? A walkable slope between them is fine, a cliff isn't. */
function s25Reach(a) {
  if (a.colo || a.d.fly) return true;
  const p = G.player, za = a.z || 0, zp = gpkTall(a) ? za : p.z || 0, r = S25.REACH + Math.max(0, a.r - 20) * 0.6;
  if (Math.abs(h25At(a.x, a.y) + za - h25At(p.x, p.y) - zp) <= r) return true;
  return Math.abs(za - zp) <= S25.REACH && !h25LineBlocked(a.x, a.y, p.x, p.y);
}

/* ---------- blast cover ---------- */
/* how much of a blast at x, y (height bz, else just above the ground) reaches a target whose middle is at height z */
function s25Cover(x, y, tx, ty, z, bz) { const g = h25At(x, y); return h25Los(x, y, bz == null ? g + 12 : Math.max(bz, g + 4), tx, ty, z) ? 1 : S25.COVER; }
/* a Levy rocket's arc over the terrain, r.h = height above local ground; true = it met a cliff and goes off there */
function s25Rocket(r, f) {
  if (r.gz == null) { r.gz = h25At(r.sx, r.sy) + 20; r.tz = h25At(r.tx, r.ty); }
  const z = lerp(r.gz, r.tz, f) + r.h, g = h25At(r.x, r.y);
  r.h = Math.max(0, z - g);
  if (g <= z || f >= 1) return false;
  r.tx = r.x; r.ty = r.y; return true;
}

/* ---------- digging ---------- */
/* places no crater may touch: [x, y, r], built once per world */
function s25Keep(w) {
  if (S25.keepW === w) return S25.keep;
  const out = [[w.extract.x, w.extract.y, (w.extract.r || 120) + 20]], add = (o, r) => { if (o && o.x != null) out.push([o.x, o.y, r]); };
  for (const t of w.terminals || []) add(t, 80);
  for (const k of ['gen', 'tower', 'roost', 'heart', 'camp', 'post', 'clutch', 'evac']) add(w[k], Math.max(90, (w[k] && w[k].r || 0) + 30));
  if (w.evac) { add(w.evac.pad, 100); add(w.evac.con, 50); }
  for (const n of w.nests) if (n.fab || n.spire) add(n, 90);
  for (const q of w.pois || []) add(q, (POI_DEF[q.k] && POI_DEF[q.k].solid || 40) + 16);
  for (const o of w.outposts || []) add(o, o.k === 'fort' ? (o.R || 130) * 1.42 + 10 : 60);
  if (w.arena) for (const L of ['stones', 'lows', 'items']) for (const q of w.arena[L]) add(q, q.r + 12); // 06f
  if (w.sabotage) for (const o of w.sabotage.nodes || []) add(o, 100);
  for (const q of mxKeep(w)) out.push([q[0], q[1], q[2]]); // 06f
  for (const g of w.gates || []) for (const q of g.blocks || []) add(q, (q.r || 20) + 8);
  S25.keepW = w; return S25.keep = out;
}
function h25CanDig(x, y, r) {
  const w = G.world; if (!w || !w.h25) return false;
  for (const k of s25Keep(w)) if (d2(x, y, k[0], k[1]) < (k[2] + r) ** 2) return false;
  for (const n of w.nests) if (!n.dead && d2(x, y, n.x, n.y) < (r + 240) ** 2) for (const h of n.holes) if (!h.dead && d2(x, y, h.x, h.y) < (h.r + 6 + r) ** 2) return false; // living bug holes
  return true;
}
/* the hole a blast of radius r leaves. k = the blast's kind (fx2Kind): 'b' shells and bombs dig for real, the rest only scrape. */
function s25Dig(x, y, r, k, bz) {
  if (r < 45 || (bz != null && bz > h25At(x, y) + 30)) return; // too small, or it burst in the air
  let R, d;
  if (k === 'b') { if (r >= 300) { R = 165; d = 42; } else { d = clamp(8 + (r - 50) * 0.5, 7, 34); R = Math.max(r * 0.72, d * 2.2); } }
  else { R = Math.min(48, r * 0.42); d = clamp(r * 0.05, 3, 6); }
  if (!h25CanDig(x, y, R)) { R *= 0.6; d *= 0.6; if (R < 18 || !h25CanDig(x, y, R)) return; }
  h25Crater(x, y, R, d);
}
/* carve the bowl (called by h25Crater, 04j): depth counts from the original ground, so digging in one place converges at 1.3 d;
   afterwards no step between cells is steeper than SLOPE unless it was before, so a crater can always be climbed out of. Returns the cell rectangle (S25.rect), or null when there is nothing left to dig. */
function s25Bowl(hf, x, y, r, d) {
  const C = hf.cell, { H, nx, ny } = hf, H0 = hf.H0 || (hf.H0 = H.slice());
  const cap = Math.min(S25.DEEP, d * 1.3), kc = clamp(Math.round(x / C), 0, nx - 1) + clamp(Math.round(y / C), 0, ny - 1) * nx;
  d *= clamp(1 - (H0[kc] - H[kc]) / cap, 0, 1); if (d < 0.8) return null;
  const Q = r * 1.3, r2 = r * r, q2 = Q * Q;
  const gx0 = Math.max(0, ((x - Q) / C) | 0), gy0 = Math.max(0, ((y - Q) / C) | 0), gx1 = Math.min(nx - 1, Math.ceil((x + Q) / C)), gy1 = Math.min(ny - 1, Math.ceil((y + Q) / C));
  for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0, k = gx0 + gy * nx; gx <= gx1; gx++, k++) {
    const ex = gx * C - x, ey = gy * C - y, t2 = ex * ex + ey * ey; if (t2 >= q2) continue;
    const h = H[k], o = H0[k];
    if (t2 < r2) H[k] = Math.max(h - d * (1 - t2 / r2), Math.min(h, o - cap), Math.min(h, -70));
    else if (h >= o - 2 && h < o + S25.RIM) H[k] = Math.min(o + S25.RIM, h + d * 0.22 * Math.sin((Math.sqrt(t2) / r - 1) / 0.3 * Math.PI));
  }
  const S = S25.SLOPE, lim = (k, m) => { const h = H[m] - Math.max(S, H0[m] - H0[k]); if (H[k] < h) H[k] = h; };
  for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0, k = gx0 + gy * nx; gx <= gx1; gx++, k++) { if (gx > 0) lim(k, k - 1); if (gy > 0) lim(k, k - nx); }
  for (let gy = gy1; gy >= gy0; gy--) for (let gx = gx1, k = gx1 + gy * nx; gx >= gx0; gx--, k--) { if (gx < nx - 1) lim(k, k + 1); if (gy < ny - 1) lim(k, k + nx); }
  S25.rect[0] = gx0; S25.rect[1] = gy0; S25.rect[2] = gx1; S25.rect[3] = gy1;
  return S25.rect;
}
S25.rect = [0, 0, 0, 0]; S25.keepW = null; S25.keep = null;
