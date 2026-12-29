/* Auditor: the Tithe's marksman. Rules, perches, the aim beam, the shot, sounds (registry: 04n-specials.js; art: 07t-auditor25.js;
   docs/aaa/enemy-auditor.md).
   It walks to a perch (high ground, else a spot beside a rock, 480-720 from you with a clear line), deploys, sweeps a red beam onto you, follows
   with a lag, locks the direction for the last 0.35 s and fires along that line. Crossing the beam, breaking its sight, smoke, a dive or a jump
   at the lock all beat it. One or two shots, then another perch. Rushed, it backs off with a weak sidearm.
   While it hunts a.state is never 0, so the shared "walk to where he was last seen" and the group tactics leave it alone; stuns and blasts set 0,
   which drops the aim. */
const AU_ST = { WALK: 2, DEPLOY: 3, WATCH: 4, AIM: 5, LOCK: 6, RECOIL: 7, FOLD: 8, RUSH: 9 };
const AUD = {
  R0: 480, R1: 720, BEST: 580,   // distance of a perch from the soldier
  SEE: 900, REACH: 1000,         // how far it can aim, how far the slug flies
  DEPLOY: 0.6, AIM: 1.25, LOCK: 0.35, RECOIL: 0.7, FOLD: 0.45,
  NEAR: 220, FAR: 340,           // rushed below NEAR, looks for a perch again beyond FAR
  LAG: 6.5,                      // how fast the beam catches up (1 / s): about 0.15 s behind
  FLINCH: 30,                    // damage while aiming that breaks the aim
  Z: 51,                         // height of the muzzle when deployed
  next: 0, told: false, n: 0, b: { x: 0, y: 0, vx: 0, vy: 0, dmg: 0, from: 1, pen: 4 },
  tr: [0, 1, 2, 3].map(() => ({ t: 1, x0: 0, y0: 0, z0: 0, x1: 0, y1: 0, z1: 0 })), ti: 0, // tracers: t = seconds since the shot
};
const auAiming = a => a.state === AU_ST.AIM || a.state === AU_ST.LOCK;
const auDeployed = a => a.state >= AU_ST.DEPLOY && a.state <= AU_ST.RECOIL;

/* ---------- perches ---------- */
/* the best place to shoot at (px, py) from, or null. Cheap checks first, then a sight line for the best few. */
function auPerch(a, px, py) {
  const w = G.world, C = [], hp = h25At(px, py), dodge = Math.hypot(a.x - px, a.y - py);
  const add = (x, y, bonus) => {
    if (x < 60 || y < 60 || x > w.W - 60 || y > w.H - 60) return;
    const d = Math.hypot(x - px, y - py); if (d < AUD.R0 || d > AUD.R1) return;
    if (a.auX != null && d2(x, y, a.auX, a.auY) < 170 * 170) return; // never the same one twice in a row
    if (!freeSpot(x, y, a.r + 4) || navBlocked(x, y, a.r + 4, true)) return;
    const wx = x - a.x, wy = y - a.y, walk = Math.hypot(wx, wy), t = clamp(((px - a.x) * wx + (py - a.y) * wy) / (walk * walk || 1), 0, 1), pass = Math.hypot(a.x + wx * t - px, a.y + wy * t - py);
    let s = bonus - Math.abs(d - AUD.BEST) * 0.35 - walk * 0.45 - (pass < Math.min(300, dodge - 20) ? 260 : 0);
    if (w.h25) { const up = h25At(x, y) - hp; s += clamp(up, -30, 70) * 4; if (h25Clr(x, y) < h25Need(a.r) + 3) return; }
    for (const b of G.aliens) if (b !== a && b.d.sp === a.d.sp && b.hp > 0 && b.auX != null && d2(x, y, b.auX, b.auY) < 220 * 220) s -= 400;
    C.push([s, x, y]);
  };
  if (w.h25) for (const c of w.h25.cliffs) { // the rim of a plateau on the side that looks at him, and its middle
    const f = Math.atan2(py - c.y, px - c.x); if (Math.hypot(px - c.x, py - c.y) > AUD.R1 + c.R) continue;
    for (let k = -2; k <= 2; k++) for (const q of [0.35, 0.65]) add(c.x + Math.cos(f + k * 0.6) * c.R * q, c.y + Math.sin(f + k * 0.6) * c.R * q, 60);
  }
  for (const r of w.rocks) { // beside a boulder, a little behind its shoulder
    if (r.r < 24 || r.gate) continue; const dx = r.x - px, dy = r.y - py, d = Math.hypot(dx, dy); if (d < AUD.R0 - 40 || d > AUD.R1) continue;
    const o = r.r * 0.95 + a.r + 12, u = dx / d, v = dy / d; for (const s of [-1, 1]) add(r.x - v * o * s + u * 6, r.y + u * o * s + v * 6, 70);
  }
  const a0 = Math.atan2(a.y - py, a.x - px); for (let k = -4; k <= 4; k++) add(px + Math.cos(a0 + k * 0.35) * AUD.BEST, py + Math.sin(a0 + k * 0.35) * AUD.BEST, 0); // open ground, if nothing else
  C.sort((p, q) => q[0] - p[0]);
  for (let i = 0, n = 0; i < C.length && n < 9; i++, n++) {
    const x = C[i][1], y = C[i][2]; if (w.h25 && !h25Home(x, y, h25Cls(a.r))) continue;
    if (lineOfSight(x, y, px, py)) return { x, y };
  }
  return null;
}
function auGo(a) { // choose a perch round the place he was last seen and set off
  const p = G.player, px = a.lastX == null ? p.x : a.lastX, py = a.lastY == null ? p.y : a.lastY, q = auPerch(a, px, py);
  a.state = AU_ST.WALK; a.auWalk = 0; a.auShots = 0; a.auPick = rand(1.2, 1.8); a.auMove = false; a.auWant = Math.random() < 0.5 ? 1 : 2; if (a.nav) a.nav.path.length = 0;
  if (q) { a.auX = q.x; a.auY = q.y; a.auNo = 0; } else { a.auX = null; a.auNo = (a.auNo || 0) + 1; }
}

/* ---------- the line of the shot ---------- */
/* how far a slug from this Auditor gets along a.aimA: rocks, gates, walls, shield domes, emplacements, fabricators and the ground stop it.
   hit = true deals the damage on the way (the real shot). Leaves the end point in AUD.ex, ey, ez. */
function auRay(a, hit) {
  const w = G.world, b = AUD.b, ux = Math.cos(a.aimA), uy = Math.sin(a.aimA), z0 = h25At(a.x, a.y) + AUD.Z, k = a.aimS || 0, p = G.player;
  const home = shieldBlocks(a.x, a.y); let L = AUD.REACH, end = 0; b.vx = ux * 3000; b.vy = uy * 3000; b.dmg = hit ? a.d.dmg : 0; b.src = null;
  for (let s = 18; s < L; s += 8) {
    const x = b.x = a.x + ux * s, y = b.y = a.y + uy * s;
    if (x < 0 || y < 0 || x > w.W || y > w.H) { L = s; break; }
    if (w.h25 && h25At(x, y) > z0 + k * s) { L = s; end = 1; break; }
    if (rockHit(x, y, 0)) { if (hit && w.gates) bulletGate(b); L = s; end = 1; break; }
    if (auProp(x, y) || bulletFabAt(x, y)) { L = s; end = 1; break; }
    if (EMP.list.length && (hit ? empBullet(b) : auEmp(x, y))) { L = s; end = 1; break; }
    if (!home && G.shields.length && shieldBlocks(x, y)) { L = s; end = 2; break; }
    if (!p.dead && p.dropT <= 0 && d2(x, y, p.x, p.y) < (p.r + 4) ** 2 && (!w.h25 || Math.abs(z0 + k * s - s25PlayerMid(p)) < 26)) {
      if (hit && !(p.diveT > 0.2 || p.jumpT > 0)) { auHitPlayer(a, ux, uy); L = s; end = 3; break; }
      if (!hit) { L = s; end = 3; break; }
    }
  }
  AUD.L = L; AUD.end = end; AUD.ex = a.x + ux * L; AUD.ey = a.y + uy * L; AUD.ez = w.h25 ? Math.max(z0 + k * L, h25At(AUD.ex, AUD.ey) + 2) : 14;
  return L;
}
function auProp(x, y) { const P = G.world.props; for (let k = 0; k < P.length; k++) if (d2(x, y, P[k].x, P[k].y) < 26 * 26) return true; return false; }
function bulletFabAt(x, y) { for (const n of G.world.nests) if (n.fab && d2(x, y, n.x, n.y) < FAB_R * FAB_R) return true; return false; }
function auEmp(x, y) { for (const e of EMP.list) { if (e.hp <= 0) continue; const R = e.d.kind === 'wall' ? e.d.th + 3 : e.d.r; if (Math.abs(x - e.x) < 100 && Math.abs(y - e.y) < 100 && empDist2(e, x, y) < R * R) return true; } return false; }
function auHitPlayer(a, ux, uy) {
  const p = G.player, hp0 = p.hp; hurtPlayer(a.d.dmg, false, a.x, a.y, 'an Auditor shot');
  if (!p.dead) { injHit(hp0 - p.hp, 'front'); if (!p.mech && !p.car && !p.emp) { p.vx += ux * 220; p.vy += uy * 220; } }
}
function auFire(a) {
  const ux = Math.cos(a.aimA), uy = Math.sin(a.aimA), z = AUD.Z, mx = a.x + ux * 70 - uy * 7, my = a.y + uy * 70 + ux * 7;
  auRay(a, true); const L = AUD.L, ex = AUD.ex, ey = AUD.ey, ez = AUD.ez, end = AUD.end;
  G.ally = true; for (const b of G.aliens) { // its own side pays a little too
    if (b === a || b.hp <= 0 || b.under || b.colo || b.d.fly || b.emerge > 0) continue; const dx = b.x - a.x, dy = b.y - a.y, t = dx * ux + dy * uy;
    if (t > 20 && t < L && Math.abs(dx * uy - dy * ux) < b.r + 3 && !(G.world.h25 && Math.abs(h25At(b.x, b.y) + 20 - h25At(a.x, a.y) - z - (a.aimS || 0) * t) > 34)) damageAlien(b, 15, ux * 200, uy * 200, false, 2);
  } G.ally = false;
  const T = AUD.tr[AUD.ti = (AUD.ti + 1) % AUD.tr.length]; T.t = 0; T.x0 = mx; T.y0 = my; T.z0 = h25At(a.x, a.y) + z; T.x1 = ex; T.y1 = ey; T.z1 = ez;
  a.fireT = 0.12; AU.play('rail', 0, a.x, a.y); AU.play('atgun', 0, a.x, a.y); addLight(mx, my, 170, '255,120,80', 0.12, 1, true);
  if (V25.on && g25On()) fx25Muzzle(mx, my, z, a.aimA, true, '#ff7a50', 'b'); else muzzleFx(mx, my, a.aimA, true, '#ff7a50', 'b');
  for (let i = 0; i < 9; i++) auDust(a.x + rand(-16, 16), a.y + rand(-16, 16), a.aimA + Math.PI + rand(-1, 1), rand(30, 90)); // the ground jumps round its feet
  if (end === 2) { burst(ex, ey, 12, '#9fe8ff', 140, 0.35, 3); AU.play('shieldhit', 0, ex, ey); }
  else if (end !== 3) { sparkHit(ex - ux * 4, ey - uy * 4, ux * 600, uy * 600, 12, 'b'); AU.play('stonehit', 0, ex, ey); decal(ex, ey, 12, 'rgba(18,14,12,.5)', 1); for (let i = 0; i < 12; i++) auDust(ex, ey, a.aimA + Math.PI + rand(-1.2, 1.2), rand(60, 190)); addLight(ex, ey, 90, '255,150,90', 0.12, 0.8); }
  const p = G.player, near = Math.abs((p.x - a.x) * uy - (p.y - a.y) * ux), al = (p.x - a.x) * ux + (p.y - a.y) * uy; if (near < 90 && al > 0 && al < L + 60) G.shake = Math.max(G.shake, 5); // it went past your ear
}
function auDust(x, y, an, sp) { const q = part(x, y, Math.cos(an) * sp, Math.sin(an) * sp, rand(0.5, 1.1), rand(4, 8), 'rgba(' + hexRgb(G.world.pal.ground) + ',.38)', 0.9, 16); q.kind = 3; q.ang = Math.random() * TAU; }

/* ---------- its voice: a whine that climbs while the beam is on you (01a has no loop for it, so it is made here on the game's audio context) ---------- */
function auWhine(a) {
  const c = AU.ctx; if (!c || !SAVE.sound || c.state !== 'running') return; auHush(a);
  const p = G.player, d = Math.hypot(a.x - p.x, a.y - p.y), v = 0.085 * (SAVE.vol == null ? 1 : SAVE.vol) * (SAVE.sfxVol == null ? 1 : SAVE.sfxVol) * clamp(1.25 - d / 1300, 0.35, 1), t = c.currentTime, T = AUD.AIM + AUD.LOCK;
  const g = c.createGain(), f = c.createBiquadFilter(), pan = c.createStereoPanner(); f.type = 'lowpass'; f.Q.value = 4; f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(3600, t + T);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + T * 0.8); g.gain.setValueAtTime(v * 1.3, t + AUD.AIM); g.gain.setTargetAtTime(0, t + T, 0.012); pan.pan.value = clamp((a.x - p.x) / 500, -0.9, 0.9);
  const O = []; for (const [k, ty] of [[1, 'sawtooth'], [1.507, 'triangle']]) { const o = c.createOscillator(); o.type = ty; o.frequency.setValueAtTime(190 * k, t); o.frequency.exponentialRampToValueAtTime(1180 * k, t + AUD.AIM); o.frequency.setValueAtTime(1760 * k, t + AUD.AIM); o.connect(f); o.start(t); o.stop(t + T + 0.1); O.push(o); }
  f.connect(g); g.connect(pan); pan.connect(c.destination); a.auSnd = { g, O };
}
function auHush(a) { const s = a.auSnd; if (!s) return; a.auSnd = null; try { const t = AU.ctx.currentTime; s.g.gain.cancelScheduledValues(t); s.g.gain.setTargetAtTime(0, t, 0.02); for (const o of s.O) o.stop(t + 0.12); } catch (e) { /* already over */ } }

/* ---------- AI ---------- */
function auWalkTo(a, x, y, dt, spd) { // its own route: the shared one only leads to the soldier
  const q = navWaypoint(a, x, y, dt, spd), gx = q ? q.x : x, gy = q ? q.y : y, dx = gx - a.x, dy = gy - a.y, d = Math.hypot(dx, dy);
  if (d < 2) { FLY.s = 0; return; } FLY.x = dx / d; FLY.y = dy / d; FLY.s = spd;
}
function auCalm(a, t) { auHush(a); a.state = AU_ST.WATCH; a.stT = 0; a.atkT = Math.max(a.atkT, t); }
special('auditor', { name: 'Auditor', r: 12, hp: 95, speed: 104, dmg: 42, atk: 1.5, color: '#8a949e', dark: '#262b31', keep: 620, armor: 0, mach: 1 }, {
  fac: 'tithe', ready: true, max: 4, weight: () => 6,
  init(a) { a.aimA = a.ang; a.aimS = 0; a.beamL = 0; a.beamT = 0; a.auNo = 0; a.auX = null; a.auDep = 0; },
  start() { AUD.next = 0; AUD.told = false; AUD.n = 0; for (const T of AUD.tr) T.t = 9; },
  tick(dt) {
    AUD.n = 0; for (const T of AUD.tr) T.t += dt;
    for (const a of G.aliens) if (a.d.sp === this) {
      if (a.auSnd && (a.hp <= 0 || !auAiming(a))) auHush(a); if (a.hp <= 0) continue;
      if (!a.aggro && a.state) { a.state = 0; a.auX = null; } // lost interest
      if (auAiming(a)) AUD.n++;
      const up = auDeployed(a) ? 1 : 0; a.auDep = clamp((a.auDep || 0) + (up ? dt / AUD.DEPLOY : -dt / AUD.FOLD), 0, 1); // how far the stance is unfolded (art)
      if (a.aggro && !a.state && !G.tut && !(a.stun > 0) && !a.air && !(a.calling > 0) && !(a.emerge > 0) && !G.player.dead && !(G.t < a.auRest)) auGo(a); // before the shared search sends it walking at you
    }
  },
  step(a, dt, p, dx, dy, dist, pAlive) {
    const S = AU_ST, spd = a.d.speed * G.diff.speed; FLY.x = FLY.y = 0; FLY.s = 0; a.stT -= dt; a.fireT = Math.max(0, a.fireT - dt);
    if (G.tut) return; if (!a.state) { if (pAlive) auGo(a); return; }
    const rx = p.x - a.x, ry = p.y - a.y, D = Math.hypot(rx, ry) || 1; // the real soldier: dx, dy lead to where he was last seen
    a.mlosT -= dt; if (a.mlosT <= 0) { a.mlosT = auAiming(a) ? 0.1 : 0.25; a.mlos = pAlive && D < AUD.SEE * clamp(envSight(p.x, p.y) + 0.25, 0.7, 1) && lineOfSight(a.x, a.y, p.x, p.y); }
    a.losT = 0.5; a.los = a.mlos;
    if (auAiming(a) && (a.beamT -= dt) <= 0) { a.beamT = 0.05; a.beamL = auRay(a, false); a.beamZ = AUD.ez; }
    if (a.mlos) { a.lastX = p.x; a.lastY = p.y; a.unseen = 0; a.auBlind = 0; } else a.auBlind = (a.auBlind || 0) + dt; // its lens sees farther than the shared check
    if (a.auBlind > 14) { a.state = 0; a.auX = null; a.auRest = G.t + 8; a.auBlind = 0; return; } // nothing for a long time: search on foot like the rest
    if (D < AUD.NEAR && a.mlos && a.state !== S.RUSH && a.state !== S.LOCK && a.state !== S.RECOIL) { if (auAiming(a)) auHush(a); a.state = S.RUSH; a.auWalk = 0; a.auJinkT = 0; a.auGun = 0.5; }
    if (a.state === S.WALK) {
      a.auWalk += dt; a.auPick -= dt;
      if (a.auX == null) { // no perch: drift to a fair distance and look again
        const s = D > AUD.R1 ? 1 : D < AUD.R0 ? -1 : 0; if (s) { FLY.x = rx / D * s; FLY.y = ry / D * s; } else { FLY.x = -ry / D * a.side; FLY.y = rx / D * a.side; } FLY.s = spd * 0.7;
        if (a.auPick <= 0) { if (a.mlos && a.auNo >= 2 && D > 300) auDeploy(a); else auGo(a); } return;
      }
      const e = d2(a.x, a.y, a.auX, a.auY), pd = Math.hypot(a.auX - (a.lastX || p.x), a.auY - (a.lastY || p.y));
      if (e < 14 * 14) { auDeploy(a); return; }
      if (a.auWalk > 11 && a.mlos && D > 300) { auDeploy(a); return; } // the way is blocked: here will do
      if (a.auPick <= 0) { a.auPick = 1.5; if (pd < 360 || pd > 860 || a.auWalk > 14) { auGo(a); return; } }
      auWalkTo(a, a.auX, a.auY, dt, spd);
    } else if (a.state === S.DEPLOY) { if (a.stT <= 0) { a.state = S.WATCH; a.atkT = Math.max(a.atkT, 0.15); a.stT = 0; } }
    else if (a.state === S.WATCH) {
      if (a.auMove || a.auBlind > 3.2) { a.state = S.FOLD; a.stT = AUD.FOLD; AU.play('servo', 2, a.x, a.y); return; }
      if (a.mlos && a.atkT <= 0 && !(a.stag > 0) && AUD.n < (G.diffIdx >= 2 ? 2 : 1) && G.t >= AUD.next) {
        a.state = S.AIM; a.stT = AUD.AIM; a.auHurt = 0; a.beamT = 0; AUD.n++; AUD.next = G.t + 0.7; a.aimA = Math.atan2(ry, rx) + (Math.random() < 0.5 ? -1 : 1) * rand(0.38, 0.55); // the beam comes in from one side
        auWhine(a); AU.play('spinup', 0, a.x, a.y); a.auTick = 0.3;
        if (!AUD.told) { AUD.told = true; msg('Auditor taking aim: cross its beam or break its sight', '#ff5a48'); }
      }
    } else if (a.state === S.AIM) {
      if (!pAlive || a.auBlind > 0.45) { auCalm(a, 0.9); return; }
      if (a.stag > 0 || a.auHurt >= AUD.FLINCH) { auCalm(a, 1.1); a.auShots++; AU.play('servo', 2, a.x, a.y); return; } // knocked off its aim
      const f = 1 - clamp(a.stT / AUD.AIM, 0, 1), to = a.mlos ? Math.atan2(ry, rx) : Math.atan2(a.lastY - a.y, a.lastX - a.x); a.aimA += angDiff(a.aimA, to) * Math.min(1, dt * AUD.LAG * (0.35 + 0.65 * f)); auSlope(a, D);
      a.auTick -= dt; if (a.auTick <= 0) { a.auTick = 0.34 - 0.18 * f; AU.play('lockon', 0, p.x + (a.x - p.x) * 0.3, p.y + (a.y - p.y) * 0.3); }
      if (a.stT <= 0) { a.state = S.LOCK; a.stT = AUD.LOCK; a.auTick = 0; }
    } else if (a.state === S.LOCK) { // direction and height stay: get off the line
      a.auTick -= dt; if (a.auTick <= 0) { a.auTick = 0.115; AU.play('chargetick', 1, p.x + (a.x - p.x) * 0.25, p.y + (a.y - p.y) * 0.25); }
      if (a.stag > 0 || a.auHurt >= AUD.FLINCH) { auCalm(a, 1.1); a.auShots++; return; }
      if (a.stT <= 0) { auHush(a); auFire(a); a.state = S.RECOIL; a.stT = AUD.RECOIL; a.atkT = a.d.atk * rand(0.9, 1.2); AUD.next = G.t + 0.9; a.auShots++; }
    } else if (a.state === S.RECOIL) { if (a.stT <= 0) { a.state = S.WATCH; if (a.auShots >= a.auWant) a.auMove = true; } }
    else if (a.state === S.FOLD) { if (a.stT <= 0) auGo(a); }
    else { // rushed: back away (sliding to one side), pistol out
      a.auWalk += dt; a.auJinkT -= dt; if (a.auJinkT <= 0) { a.auJinkT = rand(0.8, 1.4); const an = Math.atan2(-ry, -rx); a.auX = null; let bx = a.x, by = a.y, bs = -1e9; // the freest way out
        for (let k = -3; k <= 3; k++) { const q = an + k * 0.5, x = a.x + Math.cos(q) * 150, y = a.y + Math.sin(q) * 150; if (!freeSpot(x, y, a.r + 2) || !navClear(a, x, y, 150, false)) continue; const s = -Math.abs(k) * 20 + Math.random() * 25; if (s > bs) { bs = s; bx = x; by = y; } } a.auRX = bx; a.auRY = by; }
      if (d2(a.x, a.y, a.auRX, a.auRY) > 100) auWalkTo(a, a.auRX, a.auRY, dt, spd * 1.12);
      a.auGun -= dt; if (a.auGun <= 0 && a.mlos && D < 420) { a.auGun = 0.95; machBolt(a, a.r * 1.2, -a.r * 0.6, 470, 5, 0.11, BOLT_COL); AU.play('bolt', 0, a.x, a.y); }
      if (D > AUD.FAR || a.auWalk > 7 && D > AUD.NEAR * 0.8 || a.auBlind > 1.5) auGo(a);
    }
  },
  face(a, dt, dx, dy) {
    const p = G.player; let to, k = 7;
    if (auAiming(a)) { a.ang = a.aimA; return; } if (a.state === AU_ST.RECOIL) return;
    if (a.state === AU_ST.WALK || a.state === AU_ST.FOLD) { const v = a.vx * a.vx + a.vy * a.vy; if (v < 100) return; to = Math.atan2(a.vy, a.vx); } else to = a.lastX == null ? Math.atan2(dy, dx) : Math.atan2((a.mlos ? p.y : a.lastY) - a.y, (a.mlos ? p.x : a.lastX) - a.x);
    a.ang += angDiff(a.ang, to) * Math.min(1, dt * k);
  },
  hurt(a, dmg, kx, ky, quiet, pen) { // the lens: open from the front while it aims
    const lens = auAiming(a) && !quiet && pen != null && Math.abs(angDiff(a.ang, Math.atan2(-ky, -kx))) < 0.55; a.open = lens;
    if (auAiming(a) && !quiet) a.auHurt += dmg * (lens ? 2 : 1); return dmg;
  },
  marked: a => auAiming(a) || a.state === AU_ST.RECOIL, // the beam and the edge wedge say it: no SPOTTER plate over the lens
  die(a) { auHush(a); if (auDeployed(a)) AU.play('fracture', 0, a.x, a.y); },
  ground() {},
  lights(L, E, vis) { auLights(L, E, vis); }, marks() { auMarks(); },
  draw(a) { return auDraw(a); }, corpse(d) { return auCorpse(d); }, pick25(a) { return au25Pick(a); },
});
function auDeploy(a) { a.state = AU_ST.DEPLOY; a.stT = AUD.DEPLOY; a.auX = a.x; a.auY = a.y; a.vx *= 0.3; a.vy *= 0.3; a.auBlind = 0; AU.play('servo', 5, a.x, a.y); }
function auSlope(a, D) { if (G.world.h25) a.aimS = (s25PlayerMid(G.player) - h25At(a.x, a.y) - AUD.Z) / Math.max(40, D); }
