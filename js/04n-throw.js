/* ===================== combat feel: throwing (docs/feel.md) =====================
   Grenades: tap = a quick throw; the time the key was down is credited to the flight, so it lands and goes off exactly when a throw on
   the key press would have. Hold = wind up: the arc, landing spot and blast ring show while you walk slower and the gun is down; let go
   (or click) to throw; right mouse or a dive cancels and the grenade stays with you. A tap in mid-dive drops it where you are (contact
   grenades are still thrown). The fuse runs from the release, there is no cooking.
   Input: 11-main KeyG → thrPress / thrRelease (all bindings and the pad come through there), 12-controls right mouse → thrCancel.
   Steps: thrUpdate (updatePlayer) runs the wind-up and the pose; thrStep (updateEffects) flies one grenade. The preview is the real
   flight run ahead on a scratch grenade, so it shows bounces, rolls, blocked throws and bug holes it will drop into.
   Flight: 2.5D has real arcs over the terrain (04k). Top-down flies n.flight seconds along a drawn arc (raised over boulders), and from
   the first touch on both views share nadeStep: n.az is set from then on.
   Beacons: same whip of the arm; thrBeaconH = height along the flight, thrPlant = it drives into the ground and quivers, or sticks to a
   big enemy where it hit (drawn there; the strike still lands on the middle of it).
   Extra: a melee swing at a live grenade by your feet knocks it away the way you face. */
const THR = {
  tap: 0.16,                    // held shorter than this = a quick throw
  range: 320, run: 0.2, runMax: 50, // reach, and what running toward the target adds to it (s of speed, at most this)
  walk: 98,                     // speed cap while winding up (settles at about 115 units/s)
  w: 18, z: 0.8, whip: 72, back: 55, // the arm: a spring, the kick it gets on release, and more of it the further it is wound back
  flat: { e: 0.33, keep: 0.12, wall: 0.4, fric: 400, roll: 0, pad: 2, mg: 0 }, // bounces in the top-down view (b25Step)
  on: false, t: 0, air: false, eat: false, md: false, // the wind-up: key down, for how long, pressed in a dive, holding fire back, mouse last step
  q: 0, v: 0, show: 0, sw: 0,   // arm: -1 = wound back, 0 = rest, 1 = thrown through; its speed; seconds the empty hand still shows; last melee swing
  kickT: -1, lock: 0,
  // the preview: points (x, y, height above 0), how many, where it first touches, where it ends
  P: new Float32Array(3 * 200), n: 0, touch: 0, wall: -1, x: 0, y: 0, hole: null, r: 0, sim: {}
};
const THR_HURTS = { frag: 1, contact: 1, firebrand: 1 };
function thrTouch(k) { return k === 'contact' || !!THROWABLES[k].touch; } // goes off on the first thing it meets
function thrRadius(k) { return (WPY_NADE[k] || WPY_NADE.frag).r * (hasModule('armory', 3) ? 1.3 : 1); }

/* ---------- input ---------- */
function thrPress() {
  const p = G.player; if (p.dead || p.dropT > 0) return;
  if (p.nades <= 0) { AU.play('empty'); return; }
  THR.on = true; THR.t = 0; THR.air = p.diveT > 0; THR.eat = false; THR.md = mouse.down;
}
function thrRelease() {
  if (!THR.on) return; const p = G.player, held = THR.t, quick = held < THR.tap, air = THR.air; thrEnd();
  if (p.dead || p.dropT > 0 || p.mech || p.car || p.emp) return;
  if (quick && air && p.diveT > 0 && !thrTouch(nadeId()) && !THROWABLES[nadeId()].throw) { if (p.nades > 0) { p.nades--; thrGo(p, p.x + p.dvx * 0.06, p.y + p.dvy * 0.06, 0); } return; } // let go of in a dive
  const n = G.nades.length; throwGrenade();
  if (quick && G.nades.length > n) G.nades[n].skip = held;
}
function thrCancel() { // right mouse, dive: true = there was a wind-up to cancel
  if (!thrAiming()) return false; AU.play('equip'); thrEnd(); return true; // too early to be a wind-up: the tap still counts
}
function thrEnd() { THR.on = false; THR.n = 0; if (THR.eat && !CM.ready) mouse.consumed = false; THR.eat = false; }
function thrAiming() { return THR.on && THR.t >= THR.tap; } // also ends a sprint (updatePlayer)

/* ---------- each step, before anything else the soldier does ---------- */
function thrUpdate(p, dt) {
  if (p.swing > THR.sw + 0.01) THR.kickT = G.t; THR.sw = p.swing;
  if (THR.on) {
    THR.t += dt;
    if (!keys.KeyG || p.mech || p.car || p.emp || p.nades <= 0) thrEnd(); // keys were cleared (pause, blur, death) or he took a seat
    else if (thrAiming() && p.ragT > 0 || p.diveT > 0 && !THR.air) { if (thrAiming()) thrCancel(); else thrRelease(); } // tapped just before the dive: thrown at once
    else {
      if (p.diveT <= 0) THR.air = false;
      if (THR.t >= THR.tap) {
        if (THR.t - dt < THR.tap) AU.play('minearm'); // the pin
        const sp = Math.hypot(p.vx, p.vy); if (sp > THR.walk) { p.vx *= THR.walk / sp; p.vy *= THR.walk / sp; }
        if (mouse.down && !mouse.consumed) { mouse.consumed = true; THR.eat = true; if (!THR.md) { thrRelease(); mouse.consumed = true; } } // a click throws; a trigger already held waits
        THR.md = mouse.down;
        if (THR.on && !THROWABLES[nadeId()].throw) thrPreview(p); // knives fly straight (05g-throwables)
      }
    }
  }
  if (THR.lock > 0) { THR.lock -= dt; p.fireT = Math.max(p.fireT, dt + 0.001); } // just enough to hold fire: a longer fireT looks like a shot (muzzle flash, recoil)
  THR.show = Math.max(0, THR.show - dt);
  const to = THR.on ? -1 : CM.ready ? -0.6 : 0;
  THR.v += ((to - THR.q) * THR.w * THR.w - 2 * THR.z * THR.w * THR.v) * dt; THR.q = clamp(THR.q + THR.v * dt, -1.3, 1.3);
  if (!to && Math.abs(THR.q) < 0.004 && Math.abs(THR.v) < 0.05) THR.q = THR.v = 0;
  const o = poseSlot(p, 'throw'), q = p.diveT > 0 || p.proneT > 0 || p.ragT > 0 ? 0 : THR.q, b = Math.max(0, -q);
  o.r = 0.4 * q; o.f = 3 * q; o.gr = -o.r + 0.3 * b; o.gf = -2.5 * b; // the shoulders turn, the gun stays on target or dips aside
}
function thrWhip(p) { // the arm comes through
  THR.v = THR.whip + THR.back * Math.max(0, -THR.q); THR.show = 0.24; feelKick(Math.cos(p.ang), Math.sin(p.ang), 1.5);
}
/* the throwing (off) hand in the soldier's frame: forward, to his right, height */
const THR_H = { f: 0, s: 0, z: 0 };
function thrHand() { const q = THR.q, a = Math.max(0, q), b = Math.max(0, -q), H = THR_H; H.f = 9 + 15 * a - 17 * b; H.s = -10 + 5 * a - 5 * b; H.z = 33 - 3 * a + 9 * b; return H; }

/* ---------- the throw ---------- */
function thrTarget(p) { // the cursor, or as far toward it as he can throw: running that way adds a little
  return aimPoint(THR.range * gearMul('throw', p) + clamp((p.vx * Math.cos(p.ang) + p.vy * Math.sin(p.ang)) * THR.run, 0, THR.runMax));
}
function thrInit(n, x, y, tx, ty, k) {
  const d = Math.hypot(tx - x, ty - y);
  n.x = n.sx = x; n.y = n.sy = y; n.tx = tx; n.ty = ty; n.t = 0; n.flight = 0.25 + d / 700; n.fuse = THROWABLES[k].fuse || (thrTouch(k) ? 9 : k === 'frag' ? 1.6 : 1.1); n.k = k;
  n.h = 0; n.landed = false; n.hole = null; n.az = undefined; n.gr = false; n.arc = undefined; n.low = false;
  if (G.world.h25) nadeThrow(n); // a real arc over the terrain (04k)
  else thrArc(n, d);
  return n;
}
function thrGo(p, tx, ty) {
  const n = thrInit({}, p.x, p.y, tx, ty, nadeId());
  n.skip = 0; n.spin = n.sx; n.dx = n.dy = n.dz = 0; n.ht = 0.13; n.px = undefined; n.bt = 0; n.blink = 0;
  thrRun(p, n.k, tx, ty); n.rx = THR.x; n.ry = THR.y; THR.n = 0; // where it will lie: for the warning ring
  G.nades.push(n); thrWhip(p); AU.play('nade'); return n;
}
/* top-down: the drawn arc, just high enough over the boulders on the way */
function thrArc(n, d) {
  n.z1 = b25Floor(n.tx, n.ty); n.arc = 12 + d * 0.13;
  for (;; n.arc += 14) {
    n.low = false; for (let s = 6; s < d - 6 && !n.low; s += 5) { const f = s / d; if (b25Floor(lerp(n.sx, n.tx, f), lerp(n.sy, n.ty, f)) + 4 > thrArcH(n, f) && f < 0.97) n.low = true; }
    if (!n.low || n.arc > 170) break;
  }
  if (n.low) n.arc = 12 + d * 0.13; // no way over it: a normal throw that bounces back
}
function thrArcH(n, f) { return lerp(B25.hand, n.z1 || 0, f) + 4 * (n.arc || 40) * f * (1 - f); }
function thrFly(n, dt) { // one step of flight or rolling (n.t has already moved on)
  if (n.az != null) { nadeStep(n, dt); return; }
  const f = Math.min(1, n.t / n.flight), ox = n.x, oy = n.y; n.x = lerp(n.sx, n.tx, f); n.y = lerp(n.sy, n.ty, f); n.h = thrArcH(n, f);
  let rk = null; if (f < 1) { rk = n.low && n.t > 0.03 && b25Rock(n.x, n.y, 2); if (!rk || n.h > b25RockTop(rk)) return; n.x = ox; n.y = oy; } // the side of a boulder
  const T = n.flight; n.vx = (n.tx - n.sx) / T; n.vy = (n.ty - n.sy) / T; n.vz = ((n.z1 || 0) - B25.hand + 4 * (n.arc || 40) * (1 - 2 * f)) / T; n.gr = false; n.az = n.h; // from here on nadeStep
  if (rk || n.z1 > 0) { nadeStep(n, dt); return; }
  if (thrTouch(n.k)) { n.landed = true; n.fuse = 0; return; }
  if (nadeSeal(n)) return;
  if (!n.sim) AU.play('metalhit', 0, n.x, n.y);
  n.landed = true; n.az = n.h = 0; n.vx *= THR.flat.keep; n.vy *= THR.flat.keep; n.vz = Math.min(130, -n.vz * THR.flat.e); if (n.vz < 45) { n.vz = 0; n.gr = true; }
}
/* one grenade, one step (updateEffects). true = it goes off now */
function thrStep(n, dt) {
  let left = n.skip || 0; n.skip = 0;
  if (thrStep1(n, dt)) return true;
  for (; left > 0.001; left -= dt) if (thrStep1(n, Math.min(dt, left))) return true; // a quick throw catches up with the key press
  if (n.ht > 0) { // drawn leaving the hand, on its real path 0.13 s later
    if (n.px === undefined) { const p = G.player, c = Math.cos(p.ang), s = Math.sin(p.ang); n.px = p.x + c * 14 + s * 7 - n.x; n.py = p.y + s * 14 - c * 7 - n.y; n.pz = (V25.on ? 36 : B25.hand) + (p.z || 0) - (n.h || 0); }
    n.ht -= dt; const e = Math.max(0, n.ht / 0.13), k = e * e; n.dx = n.px * k; n.dy = n.py * k; n.dz = n.pz * k;
  }
  if (n.landed && !n.hole && G.t - THR.kickT < 0.02) thrKick(n);
  if (n.hole && !n.sunk) { n.sunk = 1; AU.play('tubedrop', 0, n.x, n.y); for (let i = 0; i < 6; i++) part(n.x, n.y, rand(-50, 50), rand(-50, 50), 0.4, 4, 'rgba(150,130,110,.5)', 0.9, 8).kind = 3; }
  if (!thrTouch(n.k) && n.fuse < 1 && !n.hole) { n.bt = (n.bt || 0) - dt; n.blink = Math.max(0, (n.blink || 0) - dt); if (n.bt <= 0) { n.bt = clamp(n.fuse * 0.28, 0.06, 0.25); n.blink = Math.min(0.07, n.bt * 0.6); AU.play('tick', 0, n.x, n.y); } } // beeps and blinks faster and faster
  return false;
}
function thrStep1(n, dt) {
  n.t += dt; thrFly(n, dt);
  const q = 0.35; if (n.lx === undefined) { n.lx = n.x; n.ly = n.y; n.lh = n.h || 0; } n.lx = lerp(n.lx, n.x, q); n.ly = lerp(n.ly, n.y, q); n.lh = lerp(n.lh, n.h || 0, q); // the tail of the streak
  n.spin = (n.spin || 0) + (n.gr ? Math.hypot(n.vx, n.vy) / 5 : 13) * dt;
  if (thrTouch(n.k) && !n.landed && n.t > 0.08) { queryAliens(n.x, n.y, 12 + ALIEN_REACH); for (let q = 0; q < nearN; q++) { const a = G.aliens[NEAR[q]]; if (a.hp > 0 && a.emerge <= 0 && d2(a.x, a.y, n.x, n.y) < (a.r + 6) ** 2 && nadeTouch(n, a)) { n.fuse = 0; n.hitA = a; break; } } } // goes off on the first bug it touches
  n.fuse -= dt; if (THROWABLES[n.k].step) THROWABLES[n.k].step(n, dt); /* gear packs (02c) */ return n.fuse <= 0;
}
function thrLit(n) { return n.blink > 0; }
function thrKick(n) {
  const p = G.player, dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy); if (d > 40 || Math.abs((n.h || 0) - (p.z || 0)) > 25) return;
  if (d > 12 && (dx * Math.cos(p.ang) + dy * Math.sin(p.ang)) / d < 0.3) return;
  n.vx = Math.cos(p.ang) * 330; n.vy = Math.sin(p.ang) * 330; n.vz = 190; n.az = h25At(n.x, n.y) + 2; n.gr = false; n.fuse = Math.max(n.fuse, 0.3); AU.play('metalhit', 0, n.x, n.y); feelShake(1.5);
  n.rx = clamp(n.x + n.vx * 0.42, 20, G.world.W - 20); n.ry = clamp(n.y + n.vy * 0.42, 20, G.world.H - 20);
}

/* ---------- the preview ---------- */
function thrRun(p, k, tx, ty) { // runs a throw from here to there until it lies still
  const n = thrInit(THR.sim, p.x, p.y, tx, ty, k), P = THR.P, cap = P.length / 3; n.sim = true; THR.wall = -1; THR.touch = 0;
  let i = 0; for (; i < cap; i++) {
    const vx = n.vx, vy = n.vy; n.t += STEP; thrFly(n, STEP); P[i * 3] = n.x; P[i * 3 + 1] = n.y; P[i * 3 + 2] = (n.h || 0) + groundZ(n.x, n.y);
    if (!THR.touch && n.landed) THR.touch = i;
    if (THR.wall < 0 && !n.landed && n.az != null && (vx === undefined ? n.low : vx * n.vx + vy * n.vy < 0)) THR.wall = i; // thrown back by a boulder or a cliff
    n.fuse -= STEP; if (n.fuse <= 0 || n.hole || n.gr && n.vx * n.vx + n.vy * n.vy < 16) { i++; break; }
  }
  n.vx = n.vy = undefined; THR.n = i; if (!THR.touch) THR.touch = i - 1; THR.x = n.x; THR.y = n.y; THR.hole = n.hole;
}
function thrPreview(p) { const t = thrTarget(p), k = nadeId(); thrRun(p, k, t.x, t.y); THR.r = thrRadius(k); }
/* ring, landing spot and the dotted arc; from drawPlayerMarks, over everything on the ground */
function thrDrawAim(p) {
  if (!thrAiming() || !THR.n || p.dead) return;
  const P = THR.P, ga = ctx.globalAlpha, al = ga * clamp((THR.t - THR.tap) / 0.08, 0, 1), k = nadeId(), hole = THR.hole, x = THR.x, y = THR.y + v25Lift(groundZ(THR.x, THR.y));
  const own = THR_HURTS[k] && !hole && d2(THR.x, THR.y, p.x, p.y) < THR.r * THR.r, rgb = hole ? '125,255,138' : own ? '255,80,50' : '255,214,110', u = 1 / SCALE;
  ctx.globalAlpha = al; ctx.lineCap = 'round';
  if (!hole) { ctx.beginPath(); ctx.arc(x, y, THR.r, 0, TAU); ctx.fillStyle = 'rgba(' + rgb + ',.07)'; ctx.fill(); ctx.setLineDash([10, 8]); ctx.strokeStyle = 'rgba(' + rgb + ',.6)'; ctx.lineWidth = 2 * u; ctx.stroke(); ctx.setLineDash([]); }
  const s = 9 + Math.sin(G.t * 9) * 1.2; ctx.strokeStyle = 'rgba(8,12,18,.55)'; ctx.lineWidth = 4.5 * u;
  for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.arc(x, y, hole ? 17 : s, 0, TAU); ctx.stroke(); ctx.strokeStyle = 'rgb(' + rgb + ')'; ctx.lineWidth = 2 * u; } // where it comes to rest
  const ds = 17 * Math.max(1, 1.2 * u); let next = (G.t * 60) % ds + 16, run = 0, lx = P[0], ly = V25.on ? P[1] + v25Lift(P[2]) : P[1] - P[2]; // dots crawling along the real path, evenly spaced on screen
  for (let i = 1; i <= THR.touch; i++) {
    const X = P[i * 3], Y = V25.on ? P[i * 3 + 1] + v25Lift(P[i * 3 + 2]) : P[i * 3 + 1] - P[i * 3 + 2], l = Math.hypot(X - lx, Y - ly);
    while (l > 0 && run + l >= next) { const f = (next - run) / l, x1 = lerp(lx, X, f), y1 = lerp(ly, Y, f), r = 2.1 * u; next += ds;
      ctx.fillStyle = 'rgba(8,12,18,.5)'; ctx.beginPath(); ctx.arc(x1, y1, r * 1.7, 0, TAU); ctx.fill(); ctx.fillStyle = THR.wall >= 0 && i > THR.wall ? 'rgb(255,140,70)' : 'rgb(255,240,200)'; ctx.beginPath(); ctx.arc(x1, y1, r, 0, TAU); ctx.fill(); }
    run += l; lx = X; ly = Y;
  }
  if (THR.wall >= 0) { const i = THR.wall * 3, X = P[i], Y = V25.on ? P[i + 1] + v25Lift(P[i + 2]) : P[i + 1] - P[i + 2], c = 6 * u; ctx.strokeStyle = 'rgb(255,120,60)'; ctx.lineWidth = 2.5 * u; ctx.beginPath(); ctx.moveTo(X - c, Y - c); ctx.lineTo(X + c, Y + c); ctx.moveTo(X + c, Y - c); ctx.lineTo(X - c, Y + c); ctx.stroke(); } // it hits something here
  ctx.globalAlpha = ga; ctx.lineCap = 'butt';
}

/* ---------- drawing grenades ---------- */
function thrDrawGround() { // the warning: you stand inside the blast of one of your own
  const p = G.player; if (p.dead) return;
  for (const n of G.nades) {
    if (!THR_HURTS[n.k] || n.hole || thrTouch(n.k)) continue; const x = n.landed ? n.x : n.rx === undefined ? n.tx : n.rx, y = n.landed ? n.y : n.ry === undefined ? n.ty : n.ry, r = thrRadius(n.k), d = Math.hypot(p.x - x, p.y - y);
    const k = clamp((r + 12 - d) / 24, 0, 1) * Math.min(1, n.t / 0.15); if (k <= 0) continue;
    const Y = y + v25Lift(groundZ(x, y)), f = clamp(n.fuse / 1.6, 0, 1), hot = thrLit(n) ? 1 : 0.6;
    ctx.fillStyle = 'rgba(255,60,40,' + 0.08 * k + ')'; ctx.strokeStyle = 'rgba(255,80,50,' + 0.8 * hot * k + ')'; ctx.lineWidth = 2.2 / SCALE;
    ctx.beginPath(); ctx.arc(x, Y, r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,150,90,' + 0.5 * k + ')'; ctx.lineWidth = 1.5 / SCALE; ctx.beginPath(); ctx.arc(x, Y, Math.max(2, r * f), 0, TAU); ctx.stroke(); // closes in as the fuse runs out
  }
}
/* a short streak behind it in the air */
function thrTrail(n, x0, y0, x1, y1) {
  if (n.landed) return; const g = ctx.createLinearGradient(x0, y0, x1, y1), c = hexRgb(THROWABLES[n.k || 'frag'].col); g.addColorStop(0, 'rgba(235,235,215,0)'); g.addColorStop(1, 'rgba(235,235,215,.45)');
  ctx.strokeStyle = g; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
}
function thrDrawNade(n) { // top-down (2.5D: drawNade25 in 07p-pods25): climbs toward the camera over its shadow
  const h = n.h || 0, x = n.x + (n.dx || 0), y = n.y + (n.dy || 0), k = 1.05 + h / 130, Y = y - h, ga = ctx.globalAlpha;
  if (h > 0.5) { ctx.fillStyle = 'rgba(0,0,0,' + 0.4 * clamp(1 - h / 190, 0.35, 1) + ')'; ctx.beginPath(); ctx.ellipse(x + h * 0.25, y + h * 0.2, 4 + h / 45, 3.2 + h / 55, 0, 0, TAU); ctx.fill(); }
  if (n.lx !== undefined) thrTrail(n, n.lx, n.ly - n.lh, x, Y);
  ctx.save(); ctx.translate(x, Y); ctx.rotate(n.spin || 0); ctx.scale(k, k);
  if (!paintNade(n)) { ctx.fillStyle = THROWABLES[n.k || 'frag'].col; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(230,230,210,.5)'; ctx.fillRect(-1.5, -6, 3, 2.5); }
  ctx.restore();
  if (thrLit(n)) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(lightSprite('255,190,80'), x - 15, Y - 15, 30, 30); ctx.globalCompositeOperation = go; ctx.fillStyle = '#fff2b0'; ctx.beginPath(); ctx.arc(x, Y, 2.6, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = ga;
}
function thrHandShown() { return !G.player.dead && (THR.on && THR.t > 0.03 || !!CM.ready || THR.show > 0); }
/* the throwing arm in drawPlayer's own frame (top-down) */
function thrDrawHand(p) {
  if (!thrHandShown() || p.ragT > 0) return; const H = thrHand(), lie = p.diveT > 0 || p.proneT > 0, ga = ctx.globalAlpha, x = H.f * 0.95, y = H.s * 1.05;
  if (!THR.on && !CM.ready) ctx.globalAlpha = ga * Math.min(1, THR.show / 0.1);
  if (!lie) { ctx.lineCap = 'round'; ctx.strokeStyle = '#14171b'; ctx.lineWidth = 5.4; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(x, y); ctx.stroke(); ctx.strokeStyle = '#6d6a5c'; ctx.lineWidth = 3.8; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = '#23262b'; ctx.beginPath(); ctx.arc(x, y, 2.7, 0, TAU); ctx.fill(); }
  if (THR.on) { ctx.save(); ctx.translate(x + 1.5, y - 1); if (!paintNade(THR_HELD, 0.8)) { ctx.fillStyle = THROWABLES[nadeId()].col; ctx.beginPath(); ctx.arc(0, 0, 3.8, 0, TAU); ctx.fill(); } ctx.restore(); }
  else if (CM.ready) { ctx.fillStyle = 'rgb(' + catRgb(CM.ready) + ')'; ctx.beginPath(); ctx.arc(x + 1.5, y - 1, 3.6, 0, TAU); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 1.5, y - 1, 1.5, 0, TAU); ctx.fill(); }
  ctx.globalAlpha = ga;
}
const THR_HELD = { get k() { return nadeId(); } };
/* the same in 2.5D, inside pl25Begin of the soldier: a = his facing, dx, dy, bob = how the body moved (07p-soldier25) */
function thrHand25(p, a, dx, dy, bob) {
  if (!thrHandShown()) return; const H = thrHand(), c = Math.cos(a), s = Math.sin(a), x = dx + c * H.f - s * H.s, y = dy + s * H.f + c * H.s, z = H.z + bob, ga = PL25.a;
  if (!THR.on && !CM.ready) PL25.a = ga * Math.min(1, THR.show / 0.1);
  const x0 = dx + c * 1 + s * 10, Y0 = (dy + s * 1 - c * 10) * V25.KY - (38 + bob + PL25.z) * V25.KZ, Y = y * V25.KY - (z + PL25.z) * V25.KZ, g0 = ctx.globalAlpha; ctx.globalAlpha = g0 * PL25.a; ctx.lineCap = 'round';
  ctx.strokeStyle = '#15181c'; ctx.lineWidth = 5.6; ctx.beginPath(); ctx.moveTo(x0, Y0); ctx.lineTo(x, Y); ctx.stroke(); ctx.strokeStyle = '#5b5a50'; ctx.lineWidth = 3.8; ctx.beginPath(); ctx.moveTo(x0, Y0 - 0.5); ctx.lineTo(x, Y - 0.5); ctx.stroke();
  ctx.fillStyle = '#1f2226'; ctx.beginPath(); ctx.arc(x, Y, 2.8, 0, TAU); ctx.fill(); ctx.globalAlpha = g0; ctx.lineCap = 'butt';
  if (THR.on) { if (pl25Ok('kit-nades')) pl25Cell('kit-nades', Math.max(0, POD25_NADES.indexOf(nadeId())) * 8, x, y, z, null, 1.1); }
  else if (CM.ready && pl25Ok('kit-beacon')) pl25Cell('kit-beacon', 0, x, y, z, 'rgb(' + catRgb(CM.ready) + ')', 0.7);
  PL25.a = ga;
}

/* ---------- stratagem beacons ---------- */
function thrBeacon(p, b) { // from throwBeacon: leaves the hand
  const c = Math.cos(b.ang), s = Math.sin(b.ang); b.sx = p.x + c * 14 + s * 7; b.sy = p.y + s * 14 - c * 7; b.z0 = p.z || 0; b.lean = (b.tx < b.sx ? -1 : 1) * 0.16; b.h = thrBeaconH(b, 0); thrWhip(p);
}
function thrBeaconH(b, f) { // height above the ground at that point; 2.5D: over the terrain between the two ends
  const d = Math.hypot(b.tx - b.sx, b.ty - b.sy), a = 4 * (22 + d * 0.09) * f * (1 - f), z = (V25.on ? 34 : 16) + (b.z0 || 0); if (!G.world.h25) return z * (1 - f) + a;
  return Math.max(0, lerp(h25At(b.sx, b.sy) + z, h25At(b.tx, b.ty), f) + a - h25At(lerp(b.sx, b.tx, f), lerp(b.sy, b.ty, f)));
}
function thrPlant(b) { // the spike bites: a thump and a ring of dust
  AU.play('beaconland', 0, b.x, b.y); feelShake(1.2, b.x, b.y);
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + b.ang, v = 45 + i % 3 * 16; part(b.x + Math.cos(a) * 3, b.y + Math.sin(a) * 3, Math.cos(a) * v, Math.sin(a) * v, 0.45, 5, 'rgba(150,130,110,.4)', 0.88, 12).kind = 3; }
}
function thrStick(b, a) { // where on its body it hit, in the enemy's own frame: on the side it was thrown from, clear of the light column in the middle
  const dx = b.x - a.x - Math.cos(b.ang) * a.r * 0.8, dy = b.y - a.y - Math.sin(b.ang) * a.r * 0.8, d = Math.hypot(dx, dy) || 1, k = clamp(d, a.r * 0.6, a.r * 0.75), t = Math.atan2(dy, dx) - a.ang; b.kx = Math.cos(t) * k; b.ky = Math.sin(t) * k; b.lean *= 3;
}
function thrStuck(b) { return !!(b.stick && b.stick.hp > 0); }
const THR_PT = { x: 0, y: 0 };
function thrStuckAt(b) { const a = b.stick, c = Math.cos(a.ang), s = Math.sin(a.ang), o = THR_PT; o.x = a.x + (b.kx || 0) * c - (b.ky || 0) * s; o.y = a.y + (b.kx || 0) * s + (b.ky || 0) * c; return o; }
function thrBeaconRot(b) { // tumbles in the air, quivers when it bites, then stands a little askew
  if (!b.landed) return b.t * 17 * (b.lean < 0 ? -1 : 1); const t = b.t - b.flight; return b.lean + (t < 0.7 ? 0.5 * Math.exp(-7 * t) * Math.cos(36 * t) : 0);
}
function thrBeaconPath(b, t) { // the dotted line of the throw preview (drawPlayerMarks), along the real flight; b = scratch
  const p = G.player, c = Math.cos(t.ang), s = Math.sin(t.ang); b.sx = p.x + c * 14 + s * 7; b.sy = p.y + s * 14 - c * 7; b.tx = t.x; b.ty = t.y; b.z0 = p.z || 0;
  ctx.beginPath(); for (let i = 0; i <= 20; i++) { const f = i / 20, x = lerp(b.sx, b.tx, f), y = lerp(b.sy, b.ty, f), h = thrBeaconH(b, f), Y = V25.on ? y + v25Lift(groundZ(x, y) + h) : y - h; if (i) ctx.lineTo(x, Y); else ctx.moveTo(x, Y); }
}
const THR_B = {};
function thrHigh(n) { return (n.h || 0) > 10; }
function thrDrawOver() { // top-down, over bugs and the soldier: grenades up in the air, and beacons on the back of what they stuck to
  for (const n of G.nades) if (thrHigh(n) && !n.hole && !THROWABLES[n.k || 'frag'].draw) thrDrawNade(n);
  for (const b of G.beacons) if (thrStuck(b)) { const o = thrStuckAt(b); drawBeaconBody(b, o.x, o.y, b.stick.r * 0.2, catRgb(b.c)); }
}
