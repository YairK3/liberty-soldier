/* ===================== the camera: following, kick, shake, time =====================
   One place for how the picture moves, in both views (docs/feel.md). Callers use the feel* helpers of 04n-feel; this file turns what they
   leave in G.kick, G.shake and G.stop into motion. Everything here runs on real time (CAM.real), so the camera stays alive while the game
   holds its breath, and is stepped in closed form or read off a clock, so 60 and 120 Hz give the same curve.
     camDt(raw)          frame time with the display's jitter taken out, so a 60 Hz screen gets exactly one simulation step per frame
     camTime(dt)         real time -> game time: hitstop (G.stop) and slow beats (feelSlow), both easing back to full speed
     camFollow(dt)       moves G.cam: the soldier, a little ahead of where he is going, and toward the cursor. The director (09b) adds its framing in 2.5D
     camOffset(dt)       once per draw(): the shake and kick offset in CSS pixels
     camAhead(k) / camBack()   around draw(): bodies (and the clock that animates them) are drawn where they will be k steps on, so motion is smooth above 60 Hz and in slow motion, without input lag
     camStep(dt)         with the zoom, once per drawn frame (from feelZoom): last-sliver escapes, the push-in on death
     camHeart()          near death the edges of the picture close in with each heartbeat
     camFxOwn()          true while time is slowed: particles are then stepped here, per frame and a little faster than the game, instead of in updateEffects
   G.kick is the drawn offset itself: add to it (or feelKick), set it to 0 to stop. G.shake is the shake's strength (0..32): raise it with
   Math.max (or feelShake). Small, short shakes read as a crack (fast, tight), big ones as a rumble (slow, wide). Nothing adds up without limit. */
const CAM_K = {
  kw: 24, kz: 0.6, kx0: 0.5, kv0: 32, kMax: 20,   // kick spring: half of a shove shows at once, all of it 2 frames later, then back with a 10% overshoot
  foot: 11, soft: 7, dead: 2.6, pod: 6,           // how tightly the soldier is followed: on foot, thrown or diving, dead, in the pod
  lead: 0.12, leadMax: 34, carMax: 90, leadW: 4.5, // seconds of his own speed the view looks ahead, its limits, how lazily it swings over
  curW: 9,                                        // how fast the view swings to the cursor; how far is aimLead (04n-aim)
  tireAt: 2, tireK: 0.3, tireW: 0.4,              // a long firefight: above 2 px of shake on average over the last 2.5 s, the shake backs off, down to less than half
  hold: 0.5, r0: 0.06, stretch: 1.2,              // hitstop: frozen for the first half, then easing out over a slightly longer time (same total as a hard cut)
  gap: 8                                          // real seconds between two slow beats
};
const CAM = {
  real: -1, t: 0, kx: 0, ky: 0, kvx: 0, kvy: 0, ax: 0, ay: 0, sh: 0, peak: 0, tire: 0, out: [0, 0],
  stop: 0, len: 0, slowT: 0, slowLen: 0, slowR: 1, slowAt: -99, rate: 1,
  w: null, cx: NaN, cy: NaN, cz: 0, px: 0, py: 0, pz: 0, a: { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }, l: { x: { x: 0, v: 0 }, y: { x: 0, v: 0 } }, c: { x: { x: 0, v: 0 }, y: { x: 0, v: 0 } },
  hp: 100, dead: 0, deadV: 0, rumT: -1
};

/* ---------- time ---------- */
function camDt(raw) { // frame times wobble around the display's rate; whole multiples of 1/120 s are taken as exact. Otherwise 60 Hz screens now and then get no step in one frame and two in the next
  const n = Math.round(raw * 120); return Math.min(0.05, n > 0 && Math.abs(raw - n / 120) < 0.0007 ? n / 120 : raw);
}
function camStopInt(x) { const h = CAM_K.hold, r = CAM_K.r0; if (x <= h) return r * x; const t = (x - h) / (1 - h); return r * x + (1 - r) * (1 - h) * (t * t * t - t * t * t * t / 2); } // game time passed by share x of a hitstop
function camTime(dt) {
  const real = dt; CAM.real = dt;
  if (!(G.stop > 0)) { G.stop = CAM.stop = 0; }
  else if (dt > 0) {
    if (G.stop > CAM.stop + 1e-6) CAM.len = G.stop; // a new or longer one starts its own curve
    const L = CAM.len * CAM_K.stretch, x0 = 1 - G.stop / CAM.len, x1 = Math.min(1, x0 + dt / L);
    if (SAVE.acc.stop) dt = L * (camStopInt(x1) - camStopInt(x0)) + Math.max(0, dt - (x1 - x0) * L);
    G.stop = CAM.stop = x1 >= 1 - 1e-9 ? 0 : (1 - x1) * CAM.len;
  }
  if (CAM.slowT > 0 && real > 0) {
    const u = clamp(1 - (CAM.slowT - Math.min(CAM.slowT, real) / 2) / CAM.slowLen, 0, 1), s = u < 0.1 ? u / 0.1 : u < 0.55 ? 1 : (1 - u) / 0.45, e = s * s * (3 - 2 * s); // the middle of this frame on the curve
    dt *= 1 - (1 - CAM.slowR) * e; CAM.slowT = Math.max(0, CAM.slowT - real);
  }
  CAM.rate = real > 0 ? dt / real : 1;
  if (camFxOwn() && G.state === 'play' && real > 0) { const f = Math.max(dt, real * 0.3); if (FX2.P.length) fx2Update(f); g25Update(f); } // sparks and smoke drift on through a freeze
  return dt;
}
function camFxOwn() { return CAM.real >= 0 && CAM.rate < 0.97; }
/* a rare cinematic beat: `sec` real seconds, most of them at `rate` of normal speed. At most one every CAM_K.gap seconds (force: death and bosses). True when it plays */
function feelSlow(sec, rate, force) {
  if (!SAVE.acc.stop || G.state !== 'play' || G.arcade || !(sec > 0) || (!force && CAM.t - CAM.slowAt < CAM_K.gap)) return false;
  CAM.slowAt = CAM.t; CAM.slowT = CAM.slowLen = sec; CAM.slowR = clamp(rate || 0.4, 0.15, 1); return true;
}

/* ---------- drawing between simulation steps ---------- */
const AHEAD = { n: 0, o: [], x: [], y: [], t: 0, dt: 0 };
function camMark() { // start of a simulation step: where everyone was
  const p = G.player; p.ox1 = p.x; p.oy1 = p.y;
  for (const a of G.aliens) { a.ox1 = a.x; a.oy1 = a.y; }
}
function camAheadOne(e, x0, y0, k) {
  const dx = e.x - x0, dy = e.y - y0, d = dx * dx + dy * dy; if (!(d > 0.0004) || d > 900) return; // still, new, or moved by hand
  const x = e.x + dx * k, y = e.y + dy * k; if (G.world.h25 && Math.abs(groundZ(x, y) - groundZ(e.x, e.y)) > 10) return; // not over a cliff's edge
  const n = AHEAD.n++; AHEAD.o[n] = e; AHEAD.x[n] = e.x; AHEAD.y[n] = e.y; e.x = x; e.y = y;
}
function camAhead(k) {
  camBack(); if (!(k > 0.02) || G.state !== 'play') return; // camBack: in case the last draw() threw
  const p = G.player, c = G.cam; k = Math.min(1, k);
  AHEAD.t = G.t; AHEAD.dt = k * STEP; G.t += AHEAD.dt; for (const B of G.colossi || []) if (B.dead) B.deadT += AHEAD.dt; // gaits, corpses and a falling giant are drawn from these clocks
  if (!p.dead) { const m = p.mech || p.car; camAheadOne(p, p.ox1, p.oy1, k); if (m && AHEAD.n) { AHEAD.o[1] = m; AHEAD.x[1] = m.x; AHEAD.y[1] = m.y; AHEAD.n = 2; m.x += p.x - AHEAD.x[0]; m.y += p.y - AHEAD.y[0]; } }
  for (const a of G.aliens) if (!a.colo && a.ox1 !== undefined && Math.abs(a.x - c.x) < 1300 && Math.abs(a.y - c.y) < 1100) camAheadOne(a, a.ox1, a.oy1, k);
  const s = STEP; for (const b of BULLETS) if (b.on && b.from !== 0 && Math.abs(b.vx) + Math.abs(b.vy) < 900) camAheadOne(b, b.x - b.vx * s, b.y - b.vy * s, k); // slow bolts and orbs; your own rounds are streaks
}
function camBack() {
  for (let i = AHEAD.n - 1; i >= 0; i--) { const e = AHEAD.o[i]; e.x = AHEAD.x[i]; e.y = AHEAD.y[i]; AHEAD.o[i] = null; } AHEAD.n = 0;
  if (AHEAD.dt) { G.t = AHEAD.t; for (const B of G.colossi || []) if (B.dead) B.deadT -= AHEAD.dt; AHEAD.dt = 0; }
}

/* ---------- following ----------
   The soldier's own motion is matched exactly (no trailing behind a sprint); only changes of speed ease in. That part runs on game time, so a
   hitstop in mid-sprint holds the whole picture instead of letting the view coast past him. On top: the look-ahead, the cursor
   and, in 2.5D, the director's offset, each on its own spring. */
function camEase(s, to, w, dt) { const x = s.x - to, e = Math.exp(-w * dt), q = s.v + w * x; s.x = to + (x + q * dt) * e; s.v = (s.v - w * q * dt) * e; } // critically damped, closed form
function camAxis(a, k, vk, t0, t1, w, dt, cut) { // a[k] follows a target that went from t0 to t1 in dt
  const vt = cut ? 0 : (t1 - t0) / dt, y = a[k] - (cut ? t1 : t0), u = a[vk] - vt, e = Math.exp(-w * dt), q = u + w * y;
  a[k] = t1 + (y + q * dt) * e; a[vk] = vt + (u - w * q * dt) * e; return vt;
}
function camFollowSoldier(dt) { // camFollow (09c-boss-show) wraps it
  const p = G.player, c = G.cam; if (!p || !(dt > 0)) return;
  const S = CAM, K = CAM_K, a = S.a, down = p.dead && p.deadX != null, x = down ? p.deadX : p.x, y = down ? p.deadY : p.y, z = groundZ(x, y);
  const zs = BASE_SCALE * (G.zoom || 1), ox = V25.on ? DIR.ox : 0, ov = V25.on ? DIR.ov : 0; // zs without the zoom pops, or every hit would tug at the cursor's lead
  if (S.w !== G.world || c.x !== S.cx || c.y !== S.cy || (c.z || 0) !== S.cz) { // new mission, or something else placed the camera: go on from there
    if (S.w !== G.world) { S.w = G.world; S.slowT = 0; for (const q of [S.l.x, S.l.y, S.c.x, S.c.y]) q.x = q.v = 0; S.dead = S.deadV = 0; }
    a.x = c.x - S.l.x.x - S.c.x.x - ox; a.y = c.y - S.l.y.x - S.c.y.x; a.z = (c.z || 0) + (V25.on ? ov / V25.KZ : 0); a.vx = a.vy = a.vz = 0; S.px = x; S.py = y; S.pz = z;
  }
  const cut = Math.hypot(x - S.px, y - S.py) > 60 + 900 * dt; // moved to another place (reinforcement, teleport): glide there
  const gt = down || cut || !(S.real >= 0) ? dt : dt * Math.max(0.01, S.rate);
  const w = down ? K.dead : p.dropT > 0 ? K.pod : p.diveT > 0 || p.ragT > 0 || p.jumpT > 0 ? K.soft : K.foot;
  const vx = camAxis(a, 'x', 'vx', S.px, x, w, gt, cut), vy = camAxis(a, 'y', 'vy', S.py, y, w, gt, cut); camAxis(a, 'z', 'vz', S.pz, z, 6, dt, true);
  S.px = x; S.py = y; S.pz = z;
  const v = Math.hypot(vx, vy), g = down || !v ? 0 : Math.min(K.lead, (p.car ? K.carMax : K.leadMax) / v);
  camEase(S.l.x, vx * g, K.leadW, dt); camEase(S.l.y, vy * g, K.leadW, dt);
  const cur = down ? 0 : aimLead() / zs; camEase(S.c.x, (mouse.sx - VW / 2) * cur, K.curW, dt); camEase(S.c.y, (mouse.sy - VH / 2) * cur / V25.KY, K.curW, dt); // on the 2.5D ground a step up the screen is a longer one
  if (V25.on) dirFollow(a, S.l.x.x + S.c.x.x, S.l.y.x + S.c.y.x); // 09b
  else { c.x = a.x + S.l.x.x + S.c.x.x; c.y = a.y + S.l.y.x + S.c.y.x; }
  S.cx = c.x; S.cy = c.y; S.cz = c.z || 0;
}

/* ---------- kick and shake ---------- */
function camHash(i) { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }
function camNoise(t, s) { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f), a = camHash(i + s * 57), b = camHash(i + 1 + s * 57); return (a + (b - a) * u) * 2 - 1; } // smooth, never repeats, the same at any frame rate
function camOffset(dt) {
  const S = CAM, K = CAM_K, k = G.kick, real = S.real >= 0 ? S.real : dt; S.t += real;
  let dx = k.x - S.kx, dy = k.y - S.ky;
  if (!k.x && !k.y) { S.kvx = S.kvy = 0; dx = dy = 0; } // switched off by hand
  else if (dx || dy) { // shoved since the last frame
    k.x = S.kx + dx * K.kx0; k.y = S.ky + dy * K.kx0; S.kvx += dx * K.kv0; S.kvy += dy * K.kv0;
    const m = Math.hypot(dx, dy), f = clamp(m / 8, 0, 1); if (f > Math.hypot(S.ax, S.ay)) { S.ax = dx / m * f; S.ay = dy / m * f; } // the shake runs mostly along the shove
  }
  const hx = k.x, hy = k.y; // drawn: before stepping, so a shove shows in the frame it happens
  if (real > 0 && (k.x || k.y)) {
    const z = K.kz * K.kw, wd = K.kw * Math.sqrt(1 - K.kz * K.kz), e = Math.exp(-z * real), cs = Math.cos(wd * real), sn = Math.sin(wd * real) / wd;
    const nx = e * (k.x * cs + (S.kvx + z * k.x) * sn), ny = e * (k.y * cs + (S.kvy + z * k.y) * sn), w2 = K.kw * K.kw;
    S.kvx = e * (S.kvx * cs - (w2 * k.x + z * S.kvx) * sn); S.kvy = e * (S.kvy * cs - (w2 * k.y + z * S.kvy) * sn);
    k.x = nx; k.y = ny; if (Math.abs(nx) + Math.abs(ny) < 0.01 && Math.abs(S.kvx) + Math.abs(S.kvy) < 0.5) k.x = k.y = S.kvx = S.kvy = 0;
  }
  S.kx = k.x; S.ky = k.y;
  const sh = G.shake, rise = sh - S.sh; if (sh <= 0) S.peak = 0; else if (sh > S.peak) S.peak = sh; S.sh = sh;
  if (rise > 1.2 && sh >= 3) camRumble(sh);
  const o = S.out, kl = Math.hypot(hx, hy), ks = SAVE.acc.kick / Math.sqrt(1 + kl * kl / (K.kMax * K.kMax)); o[0] = hx * ks; o[1] = hy * ks;
  if (sh > 0 && SAVE.acc.shake > 0) {
    let amp = sh * 0.62 * Math.min(1, 0.4 + sh / 20); amp = 15 * (1 - Math.exp(-amp / 15)) * SAVE.acc.shake; // however much goes off at once, never more than 15 px
    S.tire += (amp - S.tire) * (1 - Math.exp(-K.tireW * real)); amp /= 1 + Math.max(0, S.tire - K.tireAt) * K.tireK;
    const lo = clamp((S.peak - 3) / 11, 0, 1), hi = 1 - 0.7 * lo, t = S.t; // a gun cracks, a bomb rolls
    let nx = hi * camNoise(t * 30, 1) + lo * camNoise(t * 11, 2), ny = hi * camNoise(t * 30, 3) + lo * camNoise(t * 11, 4);
    const m = Math.hypot(S.ax, S.ay); if (m > 0.02) { const ux = S.ax / m, uy = S.ay / m, al = (nx * ux + ny * uy) * 0.7 * m, sd = (ny * ux - nx * uy) * -0.5 * m; nx += (ux * al - uy * sd) * 0.6; ny += (uy * al + ux * sd) * 0.6; }
    o[0] += nx * amp; o[1] += ny * amp;
  } else S.tire *= Math.exp(-K.tireW * real);
  { const d = Math.exp(-5 * real); S.ax *= d; S.ay *= d; }
  return o; // shared array: read it at once
}
function camRumble(sh) { // the controller's motors, when one is in use: a buzz for guns and hits, the heavy motor for blasts
  if (!BIND.pad || CAM.t - CAM.rumT < 0.07 || !SAVE.acc.shake) return; CAM.rumT = CAM.t;
  try {
    const pad = Array.from(navigator.getGamepads()).find(Boolean), m = pad && pad.vibrationActuator; if (!m || !m.playEffect) return;
    const q = m.playEffect('dual-rumble', { duration: Math.round(40 + Math.min(24, sh) * 14), strongMagnitude: clamp((sh - 5) / 18, 0, 1) * SAVE.acc.shake, weakMagnitude: clamp(sh / 16, 0.1, 0.8) * SAVE.acc.shake }); if (q && q.catch) q.catch(() => {});
  } catch (e) { /* gamepad access blocked in an embedded page */ }
}

/* ---------- near death ---------- */
function camStep(dt) { // returns the factor on the zoom
  const p = G.player, S = CAM; if (!p || G.state !== 'play') return 1;
  if (!p.dead && p.hp > 0 && p.hp < 18 && S.hp >= 30 && !(p.dropT > 0)) feelSlow(0.55, 0.45); // a hit that should have killed him, and didn't
  if (p.dead && S.hp > 0 && p.dropT <= 0) feelSlow(0.9, 0.35, true);
  S.hp = p.dead ? 0 : p.hp;
  const to = p.dead ? 0.04 : 0, w = p.dead ? 2.4 : 6, x = S.dead - to, e = Math.exp(-w * dt), q = S.deadV + w * x; // a slow push in on the body
  S.dead = to + (x + q * dt) * e; S.deadV = (S.deadV - w * q * dt) * e;
  return 1 + S.dead * SAVE.acc.kick;
}
function camHeart() { // in draw(), after the grade
  const p = G.player; if (!p || p.dead || p.hp >= 35 || p.hp <= 0 || G.state !== 'play') return;
  const t = 0.9 - clamp(p.heartT || 0, 0, 0.9), b = (c, w) => Math.exp(-((t - c) / w) * ((t - c) / w)); // p.heartT runs from 0.9 down after each beat of the sound
  const k = (0.25 + 0.75 * Math.min(1, b(0.07, 0.07) + 0.7 * b(0.3, 0.09)) * SAVE.acc.flash) * (0.35 + 0.65 * (1 - p.hp / 35));
  ctx.globalAlpha = 0.6 * k; ctx.fillStyle = vignette; ctx.fillRect(0, 0, VW, VH); ctx.globalAlpha = 1;
}
