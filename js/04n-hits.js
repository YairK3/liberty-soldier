/* ===================== combat feel: hit reactions of living enemies (docs/feel.md) =====================
   Every hit that hurts moves the body it lands on. The body hangs on springs over its planted feet (a.hs, made at the first hit):
     x, y   shoved along the shot, back with one small overshoot          r   twisted when the shot passes off-centre (hitAt says where)
     z      pressed down onto the legs                                    q   squashed along the shot
   How far: damage against mass (hitMass: hitbox area, times HITF.hvy for heavies), so a new enemy type needs nothing but its size and
   `hvy` flag. Classes: light bugs snap, heavies rock slowly and shudder under sustained fire (sh), flyers wobble and dip, machines are
   stiff, throw sparks and their servos stutter (the twist jumps between held positions), colossus parts use the same springs.
   A shot that armour stops (hitDeflect) doesn't shove: a fast sideways buzz, no flash. Under HITF.low health a unit limps.
   Order in a frame: damageAlien -> hitReact -> hitJolt (impulses) ; updateAliens -> hitStep (springs, drips), hitPace (walking speed),
   hitBump (shove chain) ; drawing -> bugJolt (07-art) reads the springs through hitPose. Drawing never writes.
   Balance: only STAG (04-entities) staggers. Where a hit moves a body farther or less far than the plain knockback (dmg direction * kb) would,
   the difference goes on an account (h.owe, world units) and hitPace pays it back in walking speed, so nothing gets nearer or farther than it
   used to; the shove chain hands a body's speed on instead of adding any; the limp averages out to normal speed. */
const HITF = { hvy: 1.7, w: 27, zeta: 0.5, low: 0.35, knock: 640, bumps: 8 };
const HITAT = { a: null, x: 0, y: 0 }; // where the bullet that is about to do damage touched which body
const HITS = { bt: -1, bn: 0, fx: 0, ft: 0, rs: 77 };
function hitRnd() { HITS.rs = HITS.rs * 16807 % 2147483647; return HITS.rs / 2147483647; } // own stream: looks never shift the game's dice
function hitAt(a, b) { HITAT.a = a; HITAT.x = b.x; HITAT.y = b.y; }
function hitHeavy(a) { return !!(a.colo || a.d.hvy || a.big || a.type === 'brute' || a.type === 'charger' || a.type === 'titan'); }
function hitMass(a) { return a.r * a.r / 121 * (hitHeavy(a) ? HITF.hvy : 1); } // 1 = a skitter
function hitState(a) {
  if (a.hs) return a.hs;
  const m = hitMass(a), hv = hitHeavy(a), mach = !!a.d.mach || (a.colo && a.colo.kind === 'foundry'), fly = !!a.d.fly;
  return a.hs = { m, hv, mach, fly, w: (fly ? 19 : HITF.w / Math.pow(m, 0.2)) * (mach && !fly ? 1.2 : 1), ze: fly ? 0.3 : mach ? 0.6 : HITF.zeta,
    x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0, z: 0, vz: 0, q: 0, kx: 0, ky: 0, sh: 0, bz: 0, bt: 0, fat: 0, st: 0, rh: 0, rt: 0,
    owe: 0, ct: 0, kn: 0, kt: -9, shv: 0, sx: 0, sy: 0, lk: 0, lp: hitRnd(), tw: hitRnd(), dr: hitRnd() * 0.4, side: hitRnd() < 0.5 ? -1 : 1 };
}
/* a hit that hurt: dmg after armour, along the unit vector (ux, uy). kind as damageAlien returns it */
function hitJolt(a, dmg, ux, uy, kind, soft) {
  const h = hitState(a), e = dmg / (24 * h.m), R = a.r, cap = h.hv ? 0.3 : 0.5;
  const k = Math.min(cap, (h.hv ? 0.32 : 0.48) * (1 - Math.exp(-0.9 * e)) + (h.hv ? 0.014 : 0.04)) * (kind === 'half' ? 0.7 : soft ? 0.5 : 1), A = k * R;
  h.kx = ux; h.ky = uy;
  h.x += ux * A * 0.5; h.y += uy * A * 0.5; h.vx += ux * A * h.w * 1.25; h.vy += uy * A * h.w * 1.25; // half of it at once, so the hit reads on its own frame
  let l = Math.hypot(h.x, h.y) / (cap * R * 0.75); if (l > 1) { h.x /= l; h.y /= l; }
  l = Math.hypot(h.vx, h.vy) / (cap * R * h.w * 1.25); if (l > 1) { h.vx /= l; h.vy /= l; }
  if (HITAT.a === a) { // off-centre: the lever the shot has on the body
    const c = clamp(((HITAT.x - a.x) * uy - (HITAT.y - a.y) * ux) / R, -1, 1), T = c * k * (h.fly ? 2.6 : 1.7), m = h.hv ? 0.16 : 0.5;
    h.r = clamp(h.r + T * 0.4, -m, m); h.vr = clamp(h.vr + T * h.w * 1.25, -m * h.w, m * h.w);
  } else if (h.fly) h.vr += h.side * k * h.w * 1.5;
  h.vz = Math.max(-cap * R * h.w, h.vz - A * h.w * (h.fly ? 1.4 : 0.55)); h.q = Math.min(0.13, h.q + k * 0.32);
  if (h.hv) h.sh = Math.min(1, h.sh + 0.1 + e * 0.8); else h.sh = Math.min(0.5, h.sh + 0.08);
  if (h.mach) h.st = Math.min(0.3, Math.max(h.st, 0.1 + k * 0.5));
  if (kind === 'half') { h.bz = Math.max(h.bz, 0.5); h.bt = 0; }
  // flinch: walking into the shot, the step catches for a moment. Never while it winds up, leaps or charges
  if (!a.colo && !a.d.fly && !a.state && !a.under && G.t >= h.ct && (!h.hv || k > 0.1) && a.vx * ux + a.vy * uy < 0) { hitOwe(h, Math.hypot(a.vx, a.vy) * 0.45); a.vx *= 0.55; a.vy *= 0.55; h.ct = G.t + 0.4; }
}
/* a change of speed fades with the walk's own rate (8/s in updateAliens): that much distance is owed, or came too short */
function hitOwe(h, v) { h.owe = clamp(h.owe + v / 8, -45, 45); }
/* armour stopped it: the plate rings, the body stays where it is */
function hitDeflect(a, kx, ky) {
  const h = hitState(a), l = Math.hypot(kx, ky) || 1; HITAT.a = null;
  h.kx = kx / l; h.ky = ky / l; h.bz = 1; h.bt = 0; h.vx += h.kx * a.r * 0.012 * h.w; h.vy += h.ky * a.r * 0.012 * h.w;
}
/* the white flash: full on the first hit, then fainter while hits keep coming, so automatic fire shimmers instead of strobing */
function hitFlash(a, kind, dmg) { // a rifle round doesn't whiten a brute the way a rocket does
  const h = hitState(a), k = Math.max(0.36, 1 / (1 + h.fat * 0.5)) * (h.hv ? 0.5 + 0.5 * Math.min(1, dmg / (24 * h.m)) : 1) * (kind === 'half' ? 0.6 : 1) * (0.4 + 0.6 * SAVE.acc.flash); h.fat = Math.min(4, h.fat + 1);
  a.flash = Math.max(a.flash || 0, 0.08 * k);
}
/* speed a hit gives the body: vx, vy as handed to damageAlien, kb = share by weight. Bullets push by class (a marksman round more than
   an SMG's), and all pellets of one blast together stay under a limit */
function hitKnock(a, dmg, kx, ky, kb, bullet) {
  const l = Math.hypot(kx, ky); if (!l) return; const h = hitState(a), kb0 = kb;
  if (bullet) kb *= clamp(Math.pow(dmg / 24, 0.35), 0.88, h.hv ? 3.5 : 1.7);
  const plain = l * kb0;
  let v = l * kb; if (G.t - h.kt > 0.1) { h.kt = G.t; h.kn = 0; }
  v = Math.min(v, Math.max(0, HITF.knock - h.kn)); h.kn += v; a.vx += kx / l * v; a.vy += ky / l * v; if (bullet && !a.d.fly) hitOwe(h, v - plain);
  if (h.kn > 90 && !h.hv) { h.shv = 1; h.sx = kx / l; h.sy = ky / l; h.lk = 0.16; }
}
/* thrown backwards by a hit: it keeps facing you instead of turning after its own knockback (facing block of updateAliens) */
function hitPushed(a) { return a.aggro && G.t - a.hs.kt < 0.35 && a.vx * Math.cos(a.ang) + a.vy * Math.sin(a.ang) < 20; }
/* a shoved body runs into its neighbour (separation loop of updateAliens; d = a - b, dd its length squared): it hands on part of its speed */
function hitBump(a, b, dx, dy, dd) {
  const h = a.hs, l = Math.sqrt(dd) || 1, ux = -dx / l, uy = -dy / l; if (ux * h.sx + uy * h.sy < 0.35 || b.hp <= 0 || b.emerge > 0 || b.colo) return;
  if (HITS.bt !== G.t) { HITS.bt = G.t; HITS.bn = 0; } if (HITS.bn >= HITF.bumps) return;
  const v = a.vx * ux + a.vy * uy; if (v < 60) return; HITS.bn++;
  const o = hitState(b), sh = h.shv, give = Math.min(v * 0.5, 120) * sh, mb = o.m / h.m; h.shv = 0;
  a.vx -= ux * give * Math.min(1, mb); a.vy -= uy * give * Math.min(1, mb);
  if (!b.state && !(b.stun > 0)) { const g = give * Math.min(1, 1 / mb); b.vx += ux * g; b.vy += uy * g; }
  const A = b.r * (o.hv ? 0.03 : 0.16) * sh; o.vx += ux * A * o.w * 1.7; o.vy += uy * A * o.w * 1.7; o.vr += (ux * h.sy - uy * h.sx) * sh * 0.25 * o.w;
  if (!o.hv && sh > 0.3) { o.shv = sh * 0.5; o.sx = ux; o.sy = uy; o.lk = 0.14; }
}
function hitLow(a) { const f = a.hp / a.max; return f >= HITF.low ? 0 : 0.35 + 0.65 * clamp((HITF.low - f) / 0.25, 0, 1); } // 0 = fine, 1 = nearly dead
/* once per simulation step for every unit, before anything can skip it */
function hitStep(a, dt) {
  if (HITAT.a === a) HITAT.a = null; // a shield swallowed that shot
  let h = a.hs; const low = a.colo ? 0 : hitLow(a); if (!h) { if (!low) return; h = hitState(a); }
  const w = h.w, c = 2 * h.ze * w; // semi-implicit: stable at 1/60 for every w used here
  if (h.x || h.y || h.vx || h.vy || h.r || h.vr || h.z || h.vz) {
    h.vx += (-w * w * h.x - c * h.vx) * dt; h.vy += (-w * w * h.y - c * h.vy) * dt; h.x += h.vx * dt; h.y += h.vy * dt;
    h.vr += (-w * w * h.r - c * h.vr) * dt; h.r += h.vr * dt; h.vz += (-w * w * h.z - c * h.vz) * dt; h.z += h.vz * dt;
    if (!low && Math.abs(h.vx) + Math.abs(h.vy) + Math.abs(h.vz) < 0.4 && Math.abs(h.x) + Math.abs(h.y) + Math.abs(h.z) < 0.03 && Math.abs(h.r) + Math.abs(h.vr) < 0.02) h.x = h.y = h.vx = h.vy = h.r = h.vr = h.z = h.vz = 0;
  }
  h.q *= Math.exp(-dt * 16); if (h.q < 0.004) h.q = 0;
  if (h.sh > 0) h.sh = Math.max(0, h.sh - dt * 2.2); if (h.bz > 0) { h.bz = Math.max(0, h.bz - dt * 8); h.bt += dt; }
  if (h.fat > 0) h.fat *= Math.exp(-dt * 5); if (h.lk > 0 && (h.lk -= dt) <= 0) h.shv = 0;
  if (h.st > 0) { h.st -= dt; h.rt -= dt; if (h.rt <= 0) { h.rt = 0.05; h.rh = h.r + (hitRnd() - 0.5) * (h.hv ? 0.05 : 0.12); } } // servo stutter: hold, jump, hold
  if (!low) return;
  // wounded: the bad side gives way once per stride, a cramp now and then, and it leaks
  const sp = Math.hypot(a.vx, a.vy); if (!a.under && !(a.stun > 0)) { h.lp += sp * dt / (a.r * (h.hv ? 1.3 : 4)); h.lp -= Math.floor(h.lp); }
  h.tw -= dt; if (h.tw <= 0) { h.tw = 0.5 + hitRnd() * 1.4; h.vr += (hitRnd() - 0.5) * (h.hv ? 0.12 : 0.5) * w * low; h.vz -= a.r * 0.06 * w * low; if (h.mach) h.st = 0.14; }
  h.dr -= dt; if (h.dr <= 0) { h.dr = (h.mach ? 0.16 : 0.3) * (1 + hitRnd()) / (0.5 + low * 0.5); hitLeak(a, h, low, sp); }
}
/* a drip of blood where it walks, or smoke and now and then a spark. A budget for the whole field: about 14 a second */
function hitLeak(a, h, low, sp) {
  const p = G.player; if (a.emerge > 0 || a.under || a.air || d2(a.x, a.y, p.x, p.y) > 760 * 760) return;
  if (G.t < HITS.ft) HITS.ft = G.t; HITS.fx = Math.min(4, HITS.fx + (G.t - HITS.ft) * 14); HITS.ft = G.t; if (HITS.fx < 1) return; HITS.fx--;
  const R = a.r, x = a.x + (hitRnd() - 0.5) * R * 0.7, y = a.y + (hitRnd() - 0.5) * R * 0.7, z = a.d.fly ? Math.max(8, a.h || 0) : R * 0.8;
  if (h.mach) {
    const s = h.hv ? 7 : 4;
    if (g25On()) { const q = fx25Puff(x, y, z + (h.hv ? 26 : 12), hitRnd() * 8 - 4, hitRnd() * 8 - 4, 30, 1 + hitRnd() * 0.6, s, s * 3.2, 46, 44, 44, 0.3 + 0.3 * low); q.drag = 0.6; }
    else { const q = part(x, y, hitRnd() * 12 - 6, -16 - hitRnd() * 12, 0.9 + hitRnd() * 0.5, s, 'rgba(48,46,46,.5)', 0.97, 13); q.kind = 3; }
    if (hitRnd() < 0.16) sparkHit(x, y, hitRnd() - 0.5, hitRnd() - 0.5, 1, 'a');
    return;
  }
  const s = R * (0.1 + 0.12 * low) * (0.7 + 0.6 * hitRnd()) + 1.4;
  if (g25On()) { const q = fx25P(FX25_DROP, x, y, z, a.vx * 0.3, a.vy * 0.3, 10, 1.6, 1.3, 1); q.r = 190; q.g = 120; q.b = 26; q.a = 0.95; q.grav = 620; q.str = 0.02; q.drag = 0.7; q.fout = 0.9; q.splat = s; }
  else if (fx2On()) { const q = fx2(FX2.tex.dirt_02, x, y, 0, 0, 9, s * 0.6, s, 0, 118, 68, 14, 0.8); q.under = true; q.fin = 0.06; q.fout = 0.7; }
  else { const q = part(x, y, a.vx * 0.2, a.vy * 0.2, 0.45, 1.6 + s * 0.25, '#a8620e', 0.86); q.kind = 6; }
}
/* factor on the walking speed spd: pays off what hitOwe wrote down, and the uneven steps of a limp */
function hitPace(a, spd, dt) {
  const h = a.hs; let k = 1; const low = hitLow(a);
  if (h.owe && !a.state && spd > 0) { const q = clamp(h.owe / (spd * dt), -0.4, 0.3); k += q; h.owe -= q * spd * dt; if (Math.abs(h.owe) < 0.05) h.owe = 0; }
  if (low && !a.state && !a.d.fly) k *= 1.03 + 0.3 * low * Math.sin(h.lp * TAU);
  return k;
}
/* the springs as an offset of the drawing: adds to J (bugJolt, 07-art). x, y world; z up; r twist; sx, sy along and across the body;
   f, s = the shove in the body's own frame (share of R): layers that hang on the front lag behind by it */
function hitPose(a, R, J) {
  const h = a.hs; if (!h) return; const t = G.t, ph = (a.leg || 0) * 7, c = Math.cos(a.ang), n = Math.sin(a.ang);
  let x = h.x, y = h.y, r = h.st > 0 ? h.rh : h.r;
  if (h.sh > 0.02) { const m = R * (h.hv ? 0.022 : 0.03) * h.sh; x += Math.sin(t * 83 + ph) * m; y += Math.sin(t * 67 + ph * 2) * m; r += Math.sin(t * 59 + ph) * 0.014 * h.sh; }
  if (h.bz > 0) { const m = Math.max(1.3, R * 0.05) * h.bz * Math.cos(h.bt * 150); x -= h.ky * m; y += h.kx * m; r += 0.03 * h.bz * Math.cos(h.bt * 150); }
  let z = h.z; const low = a.colo ? 0 : hitLow(a);
  if (low && !(a.stun > 0) && !a.air) {
    if (h.fly) { r += Math.sin(t * 7 + ph) * 0.14 * low; z -= (3 + 3 * Math.sin(t * 5.3 + ph)) * low; }
    else { const u = Math.max(0, Math.sin(h.lp * TAU)), g = u * u * low * (h.hv ? 0.7 : 1), S = h.side; x -= n * S * R * 0.11 * g; y += c * S * R * 0.11 * g; r += S * (0.035 * low + 0.1 * g) * (h.hv ? 0.6 : 1); z -= R * (0.04 * low + 0.1 * g); }
  }
  J.x += x; J.y += y; J.z += z; J.r += r;
  if (h.q) { const f = h.kx * c + h.ky * n, q = h.q * (2 * f * f - 1); J.sx *= 1 - q; J.sy *= 1 + q * 0.8; }
  J.f = (h.x * c + h.y * n) / R; J.s = (h.y * c - h.x * n) / R;
}
/* how far the drawn heading is off the real one: 2.5D legs and baked yaws follow the twist (sw25State) */
function hitTurn(a) { const h = a.hs; return h ? (h.st > 0 ? h.rh : h.r) : 0; }
/* where a colossus part's springs have it right now (its 2.5D drawing has poses of its own) */
const HITO = { x: 0, y: 0, z: 0 };
function hitOff(a) { const h = a && a.hs, o = HITO; o.x = h ? h.x : 0; o.y = h ? h.y : 0; o.z = h ? h.z : 0; return o; }
/* extra on the glow map while the flash is on, so hits also read in the dark */
function hitGlow(a) { return a.flash > 0 ? Math.min(1, a.flash / 0.06) * 0.9 * SAVE.acc.flash : 0; }
