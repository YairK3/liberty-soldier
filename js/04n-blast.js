/* ===================== combat feel: blasts on bodies, and being hurt (docs/feel.md) =====================
   Two halves, both views. The look of explosions (08-fx, 08e, 08f) and the camera's own answer to them are not in here.

   1. BODIES. explode() deals its damage and then calls blaBodies(x, y, r, bz), which pushes everybody who is still standing:
        inside the radius    light units are thrown (launchBug, 04k), heavies are shoved and rock on their feet
        the rim, r .. 1.3 r  light units are knocked off their feet: a slam without damage (once per BLA_K.cd s each)
        out to ~2 r          they flinch and duck for a third of a second; nothing but a pose
      The push travels: whoever stands further out goes a few hundredths of a second later (BLA.q), so a crowd goes over like
      a wave. A thrown body knocks over the light units it hits (blaDomino, capped). Loose things jump too: bodies, dropped
      magazines, casings, chunks, spent tubes (blaLoose).
      With heights (w.h25) the flight is 04k's b25Step. Without them blaFly is a small stand-in: an arc drawn by drawAir25 as a
      lift over a shadow. a.z, a.air and the landing are the same fields in both, so the rest of the game sees one thing.
      Poses (blaJolt, called by bugJolt): a.blT/blK/blX/blY = when, what (1 duck, 2 rock) and which way; a.dnT/a.dn0 = lying and scrambling up.
   2. THE SOLDIER. blaHit(p, dmg, sx, sy, src) from hurtPlayer: what a bite, a bolt, a charge, acid or a blast does to his pose,
      feet and camera. BLA.kind / BLA.by say what it is while hurtPlayer runs. The pose is one damped spring in world directions
      (p.bh), written into the slot 'hurt' every step. blaRag is the ragdoll without heights (ragStep25 is the other one); both
      end in blaUp: a short get-up during which holding a direction rolls him out onto his feet (costs BLA_K.rollStam).
      Light hits never take control away: they move the drawing, the picture and a few units of ground, nothing else. */
const BLA_K = {
  wave: 1900, near: 55,             // speed of the push through a crowd (units/s); closer than this it is instant
  rim: 1.3, duck: 2.1, reach: 170,  // times the radius; and never further than this many units past it
  cd: 1.4, dom: 5,                  // s before the same unit can be slammed again; bodies one blast may bowl over
  flatUp: 0.68, flatGo: 0.62,       // without heights the throw is lower and shorter: there it adds to the control a blast had, instead of replacing it
  roll: 0.26, rollV: 235, rollStam: 0.12, up: 0.2,
};
const BLA = { world: null, q: [], free: [], loose: [], kind: null, by: null, dom: 0, domT: -9, shockT: 0, shockMax: 1, shockK: 0, beat: 0, stimT: 0, vig: null, vw: 0, vh: 0 };
const BLA_Q = 120, BLA_LOOSE = 36;

function blaReset() { // a new world: nothing from the last one may fly into it
  if (BLA.world === G.world) return;
  BLA.world = G.world; BLA.q.length = BLA.loose.length = 0; BLA.shockT = BLA.beat = BLA.stimT = 0; BLA.kind = BLA.by = null; BLA.domT = -9;
}

/* ---------- 1. everybody near a blast ---------- */
function blaBodies(x, y, r, bz) {
  B25.blast = 0; blaReset(); if (r < 50) return; // a Firebrand (55) still knocks them over; flak shells (34) don't
  const h25 = G.world.h25, A = G.aliens, P0 = clamp(r / 100, 0.6, 1.4), R = Math.min(r * BLA_K.duck, r + BLA_K.reach), rim = Math.min(r * BLA_K.rim, r + 80);
  if (G.t - BLA.domT > 0.7 || G.t < BLA.domT) { BLA.domT = G.t; BLA.dom = 0; }
  queryAliens(x, y, R + ALIEN_REACH);
  for (let i = 0; i < nearN; i++) { // nothing in here queries: launches start from BLA.q or right away, and launchBug doesn't look around
    const a = A[NEAR[i]]; if (a.hp <= 0 || a.colo || a.under || a.emerge > 0 || a.tut || a.rangeDummy) continue;
    const dx = a.x - x, dy = a.y - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, f = 1 - d / (r + a.r), hit = d < r + a.r && a.jolt >= 0.089, light = canLaunch(a);
    // jolt was set by this blast: a shield or armour that stopped the damage also stops the throw
    if (hit && light && f >= 0.12) {
      const m = P0 * b25Mass(a.r); blaPush(a, d, 0, ux * 200 * m * (0.5 + f), uy * 200 * m * (0.5 + f), Math.min(420, 330 * m * (0.45 + f * 0.7))); continue;
    }
    if (hit && !light && !a.d.fly) { // heavies rock back on their feet and are shoved off their line
      if (r >= 60 && !a.big && a.type !== 'titan') blaPush(a, d, 2, ux * 190 * P0 * f, uy * 190 * P0 * f, r >= 90 && f > 0.35 && !a.alpha && !a.state && tdHeavy(a) ? 0.35 : 0);
      continue;
    }
    if (d >= R || a.d.fly || a.big || a.type === 'titan') continue;
    if (h25 && s25Cover(x, y, a.x, a.y, s25BugMid(a), bz) < 1) continue; // behind a ledge
    if (light && d < rim + a.r && G.t >= (a.blCd || 0)) { // the rim: off its feet, not hurt
      const k = 1 - Math.max(0, d - r) / (rim + a.r - r), m = P0 * b25Mass(a.r); blaPush(a, d, 1, ux * 125 * m * (0.5 + 0.5 * k), uy * 125 * m * (0.5 + 0.5 * k), 95 + 65 * k * m);
    } else blaPush(a, d, 3, ux, uy, 1 - 0.6 * d / R);
  }
  if (h25) { // the dead and what lies around: bodies made or woken by this blast wait for the push to reach them
    const S = B25.sleep;
    for (let i = S.length - 1; i >= 0; i--) {
      if (i >= S.length) continue; const s = S[i], dd = d2(s.x, s.y, x, y); if (s.body !== 2 || dd > r * r) continue;
      const d = Math.sqrt(dd) || 1, P = P0 * b25Mass(s.r) * (1 - d / r); if (P > 0.12) bodyWakeAt(i, (s.x - x) / d * 260 * P, (s.y - y) / d * 260 * P, 330 * P);
    }
    for (const b of B25.live) if (b.t === 0) b.wait = blaWait(Math.hypot(b.x - x, b.y - y));
  }
  blaLoose(x, y, r, P0);
}
function blaWait(d) { return Math.max(0, d - BLA_K.near) / BLA_K.wave; }
/* k: 0 thrown, 1 rim, 2 heavy, 3 duck */
function blaPush(a, d, k, vx, vy, vz) {
  const w = G.world.h25 ? blaWait(d) : blaWait(d) + 0.01; if (w <= 0) { // flat maps: the step after the blast at the earliest
    blaDo(a, k, vx, vy, vz); return; }
  if (BLA.q.length >= BLA_Q) return;
  const e = BLA.free.pop() || { a: null, t: 0, k: 0, vx: 0, vy: 0, vz: 0 };
  e.a = a; e.t = w; e.k = k; e.vx = vx; e.vy = vy; e.vz = vz; BLA.q.push(e);
}
function blaDo(a, k, vx, vy, vz) {
  if (a.hp <= 0 || a.under || a.emerge > 0) return;
  if (k === 0) launchBug(a, vx, vy, vz);
  else if (k === 1) { if (!a.air) { a.blCd = G.t + BLA_K.cd; launchBug(a, vx, vy, vz, 0.08); } }
  else if (k === 2) {
    const v = Math.hypot(vx, vy) || 1; a.blT = G.t; a.blK = 2; a.blX = vx / v; a.blY = vy / v; a.blF = clamp(v / 150, 0.3, 1);
    if (!a.state) { const m = a.d.mach ? 1.25 : 1; a.vx += vx * m; a.vy += vy * m; } // a charge under way stays on its line
    if (vz > 0 && !(a.stag > 0)) { a.stag = vz; a.atkT = Math.max(a.atkT, vz); }
    if (a.d.mach) blaSkid(a, 3); else blaDust(a.x + a.blX * a.r, a.y + a.blY * a.r, 3, 40);
  } else if (!a.air && !(a.stun > 0)) { a.blT = G.t; a.blK = 1; a.blX = vx; a.blY = vy; a.blF = vz; if (!a.state && !a.bite && !a.lunge) { a.vx *= 0.35; a.vy *= 0.35; } } // a missed step, no more
}
function blaDust(x, y, n, sp) { if (!inViewish(x, y)) return; for (let i = 0; i < n; i++) { const q = part(x, y, rand(-sp, sp), rand(-sp, sp), rand(0.4, 0.7), 5, 'rgba(150,130,110,.35)', 0.92, 11); q.kind = 3; } }
function inViewish(x, y) { return Math.abs(x - G.cam.x) < 900 && Math.abs(y - G.cam.y) < 900; }
function blaSkid(a, n) { if (inViewish(a.x, a.y)) sparkHit(a.x, a.y + a.r * 0.4, -(a.vx || 1), -a.vy, n, 'a'); } // metal over rock

/* flight without heights: a.x, a.y, a.z. Returns b25Step's bits (1 = touched the ground, 2 = ran into a rock). */
function blaFly(a, dt) {
  let hit = 0; a.x += a.vx * dt; a.y += a.vy * dt;
  const bx = a.x, by = a.y; pushOut(a, a.r);
  const nx = a.x - bx, ny = a.y - by, l = Math.hypot(nx, ny);
  if (l > 0.5) { const vn = (a.vx * nx + a.vy * ny) / l; if (vn < 0) { a.vx -= 1.25 * vn * nx / l; a.vy -= 1.25 * vn * ny / l; if (vn < -80) hit = 2; } }
  if (!a.gr) {
    a.az += a.vz * dt - B25.g * dt * dt / 2; a.vz -= B25.g * dt;
    if (a.az <= 0) { a.az = 0; a.imp = -a.vz; hit |= 1; a.vx *= 0.5; a.vy *= 0.5; if (a.imp > 170) a.vz = a.imp * 0.3; else { a.vz = 0; a.gr = true; } }
  } else { const v = Math.hypot(a.vx, a.vy), k = v > 0 ? Math.max(0, v - (a.d.mach ? 330 : 620) * dt) / v : 0; a.vx *= k; a.vy *= k; } // machines skid further
  return hit;
}
/* one step of any thrown unit (airStep in 04k): the flight, bowling others over, the slide, and then down on its back */
function blaAir(a, dt) {
  const h25 = G.world.h25, hit = h25 ? b25Step(a, dt, B25.bug) : blaFly(a, dt);
  a.ang += a.asp * dt; a.z = Math.max(0, h25 ? a.az - h25At(a.x, a.y) : a.az); a.leg += dt * 3;
  a.stun = Math.max(a.stun || 0, 0.3);
  if (hit & 1) {
    const drop = a.top - a.az; a.top = Math.min(a.top, a.az); a.asp *= 0.3; a.fell = Math.max(a.fell || 0, drop, a.imp * 0.15);
    if (a.imp > 100) { blaDust(a.x, a.y, 2, 45); if (a.d.mach) blaSkid(a, 2); }
    if (h25 && drop > B25.fallBug) { damageAlien(a, drop - B25.fallBug, 0, 0, true); if (a.hp <= 0) return; }
  }
  const v2 = a.vx * a.vx + a.vy * a.vy;
  if (!(a.gen > 0) && v2 > 110 * 110 && a.z < 22 && BLA.dom < BLA_K.dom) blaDomino(a);
  if (!a.gr) return;
  a.slid = (a.slid || 0) + dt;
  if (v2 > 45 * 45 && a.slid < 0.3) { if (a.d.mach && Math.random() < dt * 24) blaSkid(a, 1); return; } // still sliding
  a.air = false; a.z = a.vz = 0; a.vx *= 0.3; a.vy *= 0.3; a.stun = a.dnB + Math.min(0.8, (a.fell || 0) / 160); a.fell = 0; a.gen = 0;
  a.dnT = G.t; a.dn0 = a.stun;
  a.h25x = null; pushOut(a, a.r); // off a cliff face or a boulder's foot
}
/* a flying body hits a standing one: it goes over too, but takes nobody with it (gen 1) */
function blaDomino(a) {
  queryAliens(a.x, a.y, a.r + ALIEN_REACH); let b = null;
  for (let i = 0; i < nearN && !b; i++) {
    const q = G.aliens[NEAR[i]]; if (q === a || q.air || q.stun > 0 || G.t < (q.blCd || 0) || !canLaunch(q)) continue;
    const dx = q.x - a.x, dy = q.y - a.y; if (dx * a.vx + dy * a.vy > 0 && dx * dx + dy * dy < (a.r + q.r) ** 2 && !(G.world.h25 && Math.abs(h25Above(q.x, q.y, a.x, a.y)) > 20)) b = q;
  }
  if (!b) return;
  BLA.dom++; b.blCd = G.t + BLA_K.cd; launchBug(b, a.vx * 0.6, a.vy * 0.6, 105, 0.08); b.gen = 1; a.vx *= 0.55; a.vy *= 0.55; a.asp *= -0.6;
}

/* bowled over by a blast: the pose says it, so it gets no stun ring or blue light (a crowd of rings hides the crowd) */
function blaDown(a) { return a.air || (a.dn0 > 0 && G.t - a.dnT < a.dn0); }
/* the poses, added to bugJolt's: J.x/y along the ground, J.r turn, J.sx/sy squash (top-down), J.z height of the body (2.5D) */
function blaJolt(a, J, R) {
  const t = G.t - (a.blT == null ? -9 : a.blT);
  if (a.air) return;
  if (a.blK === 1 && t >= 0 && t < 0.36) { // duck: down at once, slowly up again, leaning away
    const k = (t < 0.05 ? t / 0.05 : (1 - (t - 0.05) / 0.31) ** 1.5) * a.blF; J.x += a.blX * R * 0.24 * k; J.y += a.blY * R * 0.24 * k; J.sx *= 1 - 0.1 * k; J.sy *= 1 - 0.14 * k; J.z -= R * 0.24 * k;
  } else if (a.blK === 2 && t >= 0 && t < 0.8) { // a heavy: thrown back on its hind legs, sways forward, settles
    const w = Math.exp(-4.2 * t) * Math.sin(13 * t) * a.blF; J.x += a.blX * R * 0.34 * w; J.y += a.blY * R * 0.34 * w; J.r += w * 0.14 * (a.blX * Math.sin(a.ang) - a.blY * Math.cos(a.ang)); J.sx *= 1 - 0.07 * Math.abs(w); J.z += R * 0.12 * Math.abs(w);
  }
  if (a.dn0 > 0 && a.stun > 0) { // down after a landing: flat and crooked, then kicking itself upright
    const k = 1 - (G.t - a.dnT) / a.dn0; if (k <= 0 || k > 1) return;
    const lie = Math.min(1, k * 1.8), kick = k < 0.6 ? Math.sin(G.t * 34 + a.leg * 9) * (0.6 - k) * 0.4 : 0;
    J.r += (a.asp < 0 ? -1 : 1) * 0.35 * lie + kick; J.sy *= 1 - 0.2 * lie; J.sx *= 1 - 0.06 * lie; J.z -= R * 0.27 * lie; J.x += Math.cos(a.ang + 1.57) * kick * R * 0.25; J.y += Math.sin(a.ang + 1.57) * kick * R * 0.25;
  }
}
/* a thrown unit in the flat renderer, over its shadow; from above a tumble shows as the body turning edge-on */
function blaDrawAir(a) {
  const k = clamp(1 - a.z / 260, 0.35, 1), c = 0.55 + 0.45 * Math.abs(Math.cos((a.asp || 0) * 1.3 * (G.t - (a.airT || 0)))), up = 1 + a.z / 260;
  if (a.z > 1) { ctx.fillStyle = 'rgba(0,0,0,' + 0.38 * k + ')'; ctx.beginPath(); ctx.ellipse(a.x + a.z * 0.25, a.y + a.z * 0.2, a.r * 1.4 * k, a.r * k, 0, 0, TAU); ctx.fill(); }
  ctx.save(); ctx.translate(a.x, a.y - a.z); ctx.scale(up, up); ctx.rotate(a.ang); ctx.scale(1, a.gr ? 1 : c); ctx.rotate(-a.ang); ctx.translate(-a.x, -a.y); drawAlien(a); ctx.restore();
}

/* ---------- loose things ---------- */
function blaLoose(x, y, r, P0) {
  const R = r * 1.25, flat = !G.world.h25;
  for (let i = 0; i < DECALS.length; i++) {
    const d = DECALS[i]; if (!d.on || !(d.kind === 6 || (flat && d.kind === 3 && !d.body && !d.big && d.type !== 'titan'))) continue;
    const dx = d.x - x, dy = d.y - y, l = Math.hypot(dx, dy) || 1; if (l > R || BLA.loose.length >= BLA_LOOSE) continue;
    if (d.kind === 3) { // where its slide had got to (drawCorpse)
      if (G.t - d.t0 > 18 || G.t - d.t0 < 0.05) continue;
      const f = (1 - Math.exp(-9 * Math.min(G.t - d.t0, 1))) / 9; d.x += d.vx * f; d.y += d.vy * f; d.rot += d.spin * f; d.vx = d.vy = d.spin = 0; d.body = 1; d.pitch = d.roll = 0;
    }
    const f = 1 - l / R, m = d.kind === 6 ? 1.1 : b25Mass(d.r) * P0;
    BLA.loose.push({ d, t0: d.t0, w: blaWait(l), z: 0, vx: dx / l * 170 * m * (0.3 + f), vy: dy / l * 170 * m * (0.3 + f), vz: (120 + 190 * f) * Math.min(1, m), sp: rand(-9, 9) * f });
  }
  for (let i = 0; i < PARTS.length; i++) { // casings and chunks at rest hop once more (this blast's own are already in the air)
    const q = PARTS[i]; if (q.life <= 0 || (q.kind !== 8 && q.kind !== 1) || q.h > 0 || q.vh > 0) continue;
    const dx = q.x - x, dy = q.y - y, l = Math.hypot(dx, dy) || 1; if (l > R) continue;
    const f = 1 - l / R; q.vh = 90 + 220 * f; q.vx += dx / l * 160 * f; q.vy += dy / l * 160 * f; q.sp = rand(-20, 20); q.bounced = false; q.life = Math.max(q.life, 0.7); q.max = Math.max(q.max, q.life);
  }
  for (const b of W2.tubes) { const dx = b.x - x, dy = b.y - y, l = Math.hypot(dx, dy) || 1; if (l > R || b.h > 0) continue; const f = 1 - l / R; b.vh = 130 + 170 * f; b.vx = dx / l * 150 * f; b.vy = dy / l * 150 * f; b.spin = rand(-9, 9); b.bounce = false; }
}
/* once a step, from updateEffects */
function blaStep(dt) {
  blaReset();
  for (let i = BLA.q.length - 1; i >= 0; i--) { const e = BLA.q[i]; if ((e.t -= dt) > 0) continue; BLA.q[i] = BLA.q[BLA.q.length - 1]; BLA.q.pop(); blaDo(e.a, e.k, e.vx, e.vy, e.vz); e.a = null; BLA.free.push(e); }
  for (let i = BLA.loose.length - 1; i >= 0; i--) {
    const o = BLA.loose[i], d = o.d; let end = !d.on || d.t0 !== o.t0; // its decal was recycled
    if (!end) {
      if (o.w > 0) { o.w -= dt; continue; }
      o.vz -= B25.g * dt; o.z += o.vz * dt; d.x += o.vx * dt; d.y += o.vy * dt; d.rot += o.sp * dt; if (d.kind === 3) d.pitch = clamp(d.pitch + o.sp * dt, -1.1, 1.1);
      if (o.z <= 0) { o.z = 0; if (o.vz < -90) { o.vz *= -0.3; o.vx *= 0.45; o.vy *= 0.45; o.sp *= 0.4; } else { d.pitch = 0; d.body = 0; end = true; } }
      d.z = o.z;
    }
    if (end) { BLA.loose[i] = BLA.loose[BLA.loose.length - 1]; BLA.loose.pop(); }
  }
  if (BLA.shockT > 0) BLA.shockT -= dt; if (BLA.beat > 0) BLA.beat -= dt; if (BLA.stimT > 0) BLA.stimT -= dt;
  const p = G.player; if (p.dead) { if (p.bh) blaStill(p); if (!G.world.h25) p.z = 0; BLA.beat = BLA.shockT = 0; }
}

/* ---------- 2. the soldier ---------- */
function blaBody(p) { return p.bh || (p.bh = { x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0, z: 0, vz: 0, shiver: 0, up: 0, roll: 0, rx: 0, ry: 0, shoveT: -9 }); }
function blaStill(p) { const b = p.bh, s = poseSlot(p, 'hurt'); b.x = b.y = b.vx = b.vy = b.r = b.vr = b.z = b.vz = b.shiver = b.up = b.roll = 0; s.f = s.s = s.z = s.r = s.gf = s.gr = 0; s.sx = s.sy = 1; }
/* what each kind of hit does: push of the pose (units/s), twist (rad/s), dip, feet (units/s), camera kick (px), shake [base, per damage] */
const BLA_HIT = {
  bite: { v: 95, tw: 3, dip: 25, go: 50, kick: 5, sh: [2.5, 0.2] },
  bolt: { v: 120, tw: 7, dip: 0, go: 0, kick: 6, sh: [2, 0.2] },     // a sharp punch on one shoulder
  acid: { v: 45, tw: 1, dip: 20, go: 0, kick: 2, sh: [2, 0.12], shiver: 0.55 }, // no push: he shudders
  slam: { v: 330, tw: 9, dip: 90, go: 0, kick: 13, sh: [6, 0.22], stop: 0.055, punch: -0.02 }, // the callers already shove his feet
  blast: { v: 260, tw: 6, dip: 60, go: 0, kick: 0, sh: [4, 0.25] },  // the camera part belongs to the explosion
  jar: { v: 0, tw: 0, dip: 160, go: 0, kick: 0, sh: [4, 0.25] },      // a hard landing
  shield: { v: 45, tw: 2, dip: 0, go: 0, kick: 2, sh: [1, 0.05] },    // soaked by the bubble
};
function blaKind(sx, src) {
  if (BLA.kind) return BLA.kind;
  const a = BLA.by; if (a) return tdHeavy(a) || a.alpha || a.big || a.d.hvy ? 'slam' : 'bite';
  if (/acid|bile/i.test(src)) return 'acid'; if (sx == null) return 'jar';
  return /rocket|mortar|explosion|shell|bomb/i.test(src) ? 'blast' : 'bolt';
}
function blaHit(p, dmg, sx, sy, src, shield) {
  const H = BLA_HIT[shield ? 'shield' : blaKind(sx, src)], b = blaBody(p);
  let ux = 0, uy = 0; if (sx != null) { const dx = p.x - sx, dy = p.y - sy, l = Math.hypot(dx, dy); if (l > 0.01) { ux = dx / l; uy = dy / l; } }
  const k = clamp(0.6 + dmg / 40, 0.7, 1.3);
  b.vx = clamp(b.vx + ux * H.v * k, -420, 420); b.vy = clamp(b.vy + uy * H.v * k, -420, 420); b.vz -= H.dip * k;
  const side = ux * -Math.sin(p.ang) + uy * Math.cos(p.ang); b.vr = clamp(b.vr + (side || 0.3) * H.tw * k, -11, 11); // turned by a blow from the side
  if (H.shiver) b.shiver = H.shiver;
  if (H.go && G.t - b.shoveT > 0.15 && p.diveT <= 0 && p.ragT <= 0) { b.shoveT = G.t; p.vx += ux * H.go; p.vy += uy * H.go; } // a stumble of a few units; a swarm can't carry him off
  if (H.kick) feelKick(ux, uy, H.kick * k);
  feelShake(clamp(H.sh[0] + dmg * H.sh[1], 2, 14));
  if (H.stop) feelStop(H.stop); if (H.punch) feelPunch(H.punch);
}
/* a blast that did not throw him, from explode(): near misses rock him, big close ones ring in his ears */
function blaNear(p, x, y, r) {
  if (p.dead || p.dropT > 0 || p.mech || p.car) return;
  const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 1, q = clamp(1.25 - d / (r * 1.7 + 40), 0, 1); if (!q) return;
  const S = clamp(r / 110, 0.2, 1.5) * q, b = blaBody(p);
  if (p.ragT <= 0) { b.vx = clamp(b.vx + dx / d * 240 * S, -420, 420); b.vy = clamp(b.vy + dy / d * 240 * S, -420, 420); b.vz -= 70 * S; b.vr = clamp(b.vr + (dx * -Math.sin(p.ang) + dy * Math.cos(p.ang)) / d * 5 * S, -11, 11); }
  if (r >= 75 && d < r * 1.3) { // concussion: dull ears and dark edges, gone within a second
    const c = clamp(r / 130, 0.55, 1) * (1 - 0.55 * d / (r * 1.3)), T = 0.45 + 0.75 * c;
    if (T > BLA.shockT) { BLA.shockT = BLA.shockMax = T; BLA.shockK = c; AU.muffle(T); }
  }
}
/* every step of a living soldier on foot (updatePlayer, before the ragdoll): springs, heartbeat, the get-up */
function blaHurt(p, dt) {
  const b = blaBody(p), s = poseSlot(p, 'hurt'), w = 21, z2 = 2 * 0.5 * w, n = 2, h = dt / n; // slightly bouncy, back at rest in ~0.25 s
  for (let i = 0; i < n; i++) {
    b.vx += (-w * w * b.x - z2 * b.vx) * h; b.x += b.vx * h; b.vy += (-w * w * b.y - z2 * b.vy) * h; b.y += b.vy * h;
    b.vz += (-w * w * b.z - z2 * b.vz) * h; b.z += b.vz * h; b.vr += (-w * w * b.r - z2 * b.vr) * h; b.r += b.vr * h;
  }
  const c = Math.cos(p.ang), sn = Math.sin(p.ang); let f = b.x * c + b.y * sn, sd = -b.x * sn + b.y * c, r = b.r, gr = b.r * 0.6;
  if (b.shiver > 0) { b.shiver -= dt; const k = Math.min(1, b.shiver * 3); f += Math.sin(G.t * 57) * 0.7 * k; sd += Math.sin(G.t * 71 + 1) * 0.9 * k; r += Math.sin(G.t * 49) * 0.05 * k; }
  let z = b.z, gf = 0;
  if (p.hp < 35 && p.ragT <= 0) { const k = 1 - p.hp / 35, br = Math.sin(G.t * (4.5 + 2.5 * k)); z += br * 0.5 * (0.4 + k); f -= 0.8 * k; gr += br * 0.03 * (0.4 + k); } // heavy breathing, a little bent
  if (BLA.stimT > 0) { const k = Math.sin(clamp(BLA.stimT / 0.32, 0, 1) * Math.PI); gr += 0.42 * k; gf -= 3.5 * k; f -= 1.2 * k; } // the jab: the gun drops aside for a moment (he can still fire)
  s.f = f; s.s = sd; s.z = Math.max(-5, z); s.r = r; s.gf = gf; s.gr = gr;
  const sq = clamp(b.z * 0.02, -0.1, 0.06); s.sx = s.sy = 1 + sq; // from above a dip is a little smaller
  if (p.hp > 0 && p.hp < 35) { p.heartT = (p.heartT || 0) - dt; if (p.heartT <= 0) { const k = 1 - p.hp / 35; p.heartT = 0.95 - 0.35 * k; BLA.beat = 0.26; AU.play('heart'); } } // the pulse quickens as he fades, the edges beat with it
  if (p.healT > 0 && Math.random() < dt * 14) { const q = part(p.x + rand(-9, 9), p.y + rand(-6, 9), rand(-8, 8), -rand(35, 70), rand(0.4, 0.7), rand(1.4, 2.4), '#7dff8a', 0.95); q.kind = 7; }
  if (b.up > 0) { b.up -= dt; if (p.proneT <= 0 || p.ragT > 0 || p.diveT > 0) b.up = 0; else if (blaDir(b) && p.stam >= BLA_K.rollStam) { b.up = 0; p.proneT = 0; blaRoll(p, b); } }
}
function blaDir(b) { // the direction held right now (unit vector in b.rx, b.ry)
  if (G.termPanel || G.menu.open) return false; const mu = CM.mute || {}, kd = k => keys[k] && !mu[k];
  const x = (kd('KeyD') || kd('ArrowRight') ? 1 : 0) - (kd('KeyA') || kd('ArrowLeft') ? 1 : 0), y = (kd('KeyS') || kd('ArrowDown') ? 1 : 0) - (kd('KeyW') || kd('ArrowUp') ? 1 : 0), l = Math.hypot(x, y);
  if (!l) return false; b.rx = x / l; b.ry = y / l; return true;
}
/* explode() and coloSmash start a ragdoll with p.ragT 0.6 and a velocity; this is the flight on maps without heights: up, a heavy landing, one low bounce, a slide */
function blaRag(p, dt) {
  const b = RAG;
  if (!p.rag25 || p.ragT > 0.5 || b.p !== p) {
    const v = Math.hypot(p.rvx, p.rvy) || 1, s = Math.min(1.2, v / 520) * 265 / v;
    p.rag25 = true; b.p = p; b.vx = p.rvx * s; b.vy = p.rvy * s; b.vz = 200; b.az = p.z || 0; b.gr = false; p.jumpT = 0; p.ragT = 0.3; p.spin = clamp(p.spin, -8, 8);
  }
  p.x += b.vx * dt; p.y += b.vy * dt; const bx = p.x, by = p.y; pushOut(p, p.r, 380);
  const nx = p.x - bx, ny = p.y - by, l = Math.hypot(nx, ny);
  if (l > 0.5) { const vn = (b.vx * nx + b.vy * ny) / l; if (vn < 0) { b.vx -= 1.25 * vn * nx / l; b.vy -= 1.25 * vn * ny / l; if (vn < -90) { p.spin *= -0.5; blaThud(p, -vn); } } } // against a rock
  p.ragAng += p.spin * dt; p.vx = p.vy = 0;
  if (!b.gr) {
    b.vz -= B25.g * dt; b.az += b.vz * dt;
    if (b.az <= 0) { b.az = 0; b.imp = -b.vz; blaThud(p, b.imp); p.spin *= 0.4; b.vx *= 0.45; b.vy *= 0.45; if (b.imp > 150) b.vz = b.imp * 0.3; else { b.vz = 0; b.gr = true; } }
    p.z = b.az; p.ragT = 0.3; return;
  }
  p.z = 0; const v = Math.hypot(b.vx, b.vy), k = v > 0 ? Math.max(0, v - 600 * dt) / v : 0; b.vx *= k; b.vy *= k; blaScrape(p, v, dt);
  p.ragT = Math.min(p.ragT, 0.08) - dt; if (p.ragT <= 0) { p.ragT = 0; p.rag25 = false; blaUp(p); }
}
function blaThud(p, imp) { // his back hits the ground
  if (imp < 60) return; const k = clamp(imp / 240, 0.2, 1.2), b = blaBody(p);
  feelShake(5 * k); feelKick(0, 1, 4 * k); b.vz -= 60 * k; if (imp > 120) AU.play('jumpland');
  for (let i = 0; i < 7 * k; i++) { const q = part(p.x, p.y + 4, rand(-110, 110) * k, rand(-80, 80) * k, rand(0.6, 1), 7, 'rgba(150,130,110,.4)', 0.91, 14); q.kind = 3; }
}
function blaScrape(p, v, dt) { if (v > 40 && Math.random() < dt * 40) { const q = part(p.x + rand(-6, 6), p.y + rand(-4, 8), rand(-20, 20), rand(-20, 20), 0.6, 5, 'rgba(150,130,110,.4)', 0.92, 12); q.kind = 3; } }
/* the fling is over: rolls out if a direction is held, else gets up (the prone pose), and may still roll out while doing so */
function blaUp(p) {
  const b = blaBody(p); p.diveA = p.ragAng; p.spin = 0;
  if (p.dead) return;
  if (blaDir(b) && p.stam >= BLA_K.rollStam) { blaRoll(p, b); return; }
  p.proneT = BLA_K.up; b.up = BLA_K.up;
}
function blaRoll(p, b) { p.stam -= BLA_K.rollStam; b.roll = BLA_K.roll; p.ragT = 0.1; p.ragAng = Math.atan2(b.ry, b.rx); p.diveA = p.ragAng; p.rag25 = false; AU.play('swing'); }
/* the roll itself: true while it runs (first thing in the ragdoll branch of updatePlayer) */
function blaRolling(p, dt) {
  const b = p.bh; if (!b || !(b.roll > 0)) return false;
  if (p.ragT > 0.5) { b.roll = 0; return false; } // flung again
  b.roll -= dt; p.ragT = 0.1; p.z = 0; const v = BLA_K.rollV * (injured('leg') ? INJ.legDive : 1);
  moveOnFoot(p, b.rx * v * dt, b.ry * v * dt, false); p.ragAng = p.diveA; b.vz -= 160 * dt; blaScrape(p, 120, dt);
  poseSlot(p, 'hurt').s = Math.sin((1 - b.roll / BLA_K.roll) * TAU) * 4; poseSlot(p, 'hurt').sy = 0.8 + 0.2 * Math.cos((1 - b.roll / BLA_K.roll) * TAU * 1.5); // over his shoulder
  if (b.roll <= 0) { b.roll = 0; p.ragT = 0; p.vx = b.rx * 165; p.vy = b.ry * 165; } // up and already running
  return true;
}
/* the stim goes in: a jab, a green ring, and the ringing in his ears stops */
function blaStim(p) {
  BLA.stimT = 0.32; BLA.shockT = Math.min(BLA.shockT, 0.1); BLA.beat = 0; const b = blaBody(p); b.vz -= 45; b.shiver = 0; feelPunch(0.02);
  G.booms.push({ x: p.x, y: p.y, r: 38, t: 0, max: 0.4, color: '120,255,140', stun: 1 });
}
/* over the picture (09-render, with the other washes): dark edges after a close blast, a red beat when he is nearly gone */
function blaOverlay() {
  if (BLA.vw !== VW || BLA.vh !== VH || !BLA.vig) {
    const H = Math.hypot(VW, VH) * 0.5; BLA.vw = VW; BLA.vh = VH; BLA.vig = ctx.createRadialGradient(VW / 2, VH / 2, H * 0.42, VW / 2, VH / 2, H);
    BLA.vig.addColorStop(0, 'rgba(10,11,16,0)'); BLA.vig.addColorStop(0.6, 'rgba(10,11,16,.55)'); BLA.vig.addColorStop(1, 'rgba(10,11,16,1)');
  }
  const p = G.player, ga = ctx.globalAlpha;
  if (BLA.shockT > 0) { const k = clamp(BLA.shockT / BLA.shockMax, 0, 1); ctx.globalAlpha = 0.6 * SAVE.acc.flash * BLA.shockK * k * k * (3 - 2 * k); ctx.fillStyle = BLA.vig; ctx.fillRect(0, 0, VW, VH); }
  if (BLA.beat > 0 && !p.dead) { const k = BLA.beat / 0.26; ctx.globalAlpha = (0.14 + 0.2 * (1 - p.hp / 35)) * k * k * SAVE.acc.flash; ctx.fillStyle = hurtVig; ctx.fillRect(0, 0, VW, VH); }
  ctx.globalAlpha = ga;
}
