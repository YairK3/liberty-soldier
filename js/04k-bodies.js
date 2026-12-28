/* 2.5D flying bodies, grenade arcs (needs 04j-height.js; everything off while G.world.h25 is null)
   One small integrator, b25Step(b, dt, o), moves anything that flies: b = { x, y, az (absolute height), vx, vy, vz, gr (on the
   ground), imp (speed of the last floor hit) }, o = bounce options (B25.nade / .body / .bug / .rag). Users:
     grenades   n.az, n.vx/vy/vz; n.h = n.z = height above the ground. nadeArc(from, to) is the pure aim helper.
     bile lobs  l.x, l.y, l.az, l.z along the flight; l.arc = height of the arc.
     corpses    kind-3 decals: d.x, d.y, d.z (above ground, includes the pile under it), d.rot, d.pitch, d.roll (tilt, rad),
                d.lv = place in a pile (0 = on the ground), d.body = 1 moving, 2 asleep. At most B25.max move at once.
     live bugs  a.air: a.z, a.vz, a.az; updateAliens skips them (airStep); they land stunned and take fall damage.
     soldier    p.z, p.vz in a ragdoll (ragStep25) or a jump (jumpStep25). */
const B25 = {
  g: 900, max: 48, pile: 3,        // gravity, bodies moving at once, highest place in a pile (0-3 = four high)
  hand: 14,                        // grenades leave the hand this high
  blast: 0,                        // radius of the blast being dealt right now (explode), 0 = none
  live: [], sleep: [], free: [], sid: 0,
  // e: bounce off the floor, keep: speed kept along it, wall: bounce off cliffs and rocks, fric: braking on the ground, roll: pull downhill, pad: body radius against rocks, mg: how far past the map edge
  nade: { e: 0.3, keep: 0.1, wall: 0.4, fric: 150, roll: 0.4, pad: 2, mg: 0 },
  body: { e: 0.28, keep: 0.5, wall: 0.35, fric: 620, roll: 0.75, pad: 4, mg: 0 },
  bug: { e: 0.15, keep: 0.4, wall: 0.25, fric: 700, roll: 0.5, pad: 6, mg: 0 },
  rag: { e: 0.2, keep: 0.45, wall: 0.25, fric: 700, roll: 0.5, pad: 8, mg: 380 },
  fallBug: 25, fallMan: 70,        // drops shorter than this don't hurt (bugs: below where they were thrown from; the soldier: from the top of his flight)
};
/* slope at a point: B25.gx, B25.gy */
function b25Grad(x, y) { B25.gx = (h25At(x + 5, y) - h25At(x - 5, y)) / 10; B25.gy = (h25At(x, y + 5) - h25At(x, y - 5)) / 10; return Math.hypot(B25.gx, B25.gy); }
function b25Rock(x, y, pad) {
  const L = rocksAt(x, y);
  for (let i = 0; i < L.length; i++) { const rk = L[i], rr = rk.r * 0.9 + pad; if (d2(x, y, rk.x, rk.y) < rr * rr) return rk; }
  return null;
}
function b25RockTop(rk) { return h25At(rk.x, rk.y) + Math.min(60, rk.r * 0.8); }
function b25Floor(x, y) { const rk = b25Rock(x, y, 5), h = h25At(x, y); return rk ? Math.max(h, b25RockTop(rk)) : h; } // ground or the top of a boulder
/* one frame of flight or sliding; returns 1 = touched the floor, 2 = hit a wall (or 3), 0 = neither. sup = height of what lies under it (a pile) */
function b25Step(b, dt, o, sup) {
  const n = clamp(Math.ceil(Math.hypot(b.vx, b.vy) * dt / 5), 1, 24), h = dt / n, w = G.world; let ret = 0;
  for (let i = 0; i < n; i++) {
    const ox = b.x, oy = b.y;
    let nx = ox + b.vx * h, ny = oy + b.vy * h;
    const cx = clamp(nx, 20 - o.mg, w.W - 20 + o.mg), cy = clamp(ny, 20 - o.mg, w.H - 20 + o.mg);
    if (cx !== nx) { nx = cx; b.vx = 0; } if (cy !== ny) { ny = cy; b.vy = 0; }
    const rk = b25Rock(nx, ny, o.pad);
    if (rk && b.az < b25RockTop(rk) - 1) { // the side of a boulder
      const rx = ox - rk.x, ry = oy - rk.y, l = Math.hypot(rx, ry) || 1, vn = (b.vx * rx + b.vy * ry) / l;
      if (vn < 0) { b.vx -= (1 + o.wall) * vn * rx / l; b.vy -= (1 + o.wall) * vn * ry / l; ret |= 2; }
      const rr = rk.r * 0.9 + o.pad + 0.5; if (l < rr) { nx = rk.x + rx / l * rr; ny = rk.y + ry / l * rr; } else { nx = ox; ny = oy; }
    }
    let fl = h25At(nx, ny) + (sup || 0); const top = rk && b.az >= b25RockTop(rk) - 1 ? b25RockTop(rk) : -1e9, onRock = top > fl; if (onRock) fl = top;
    if (!b.gr) {
      const nz = b.az + b.vz * h - B25.g * h * h / 2; b.vz -= B25.g * h;
      if (nz > fl) { b.x = nx; b.y = ny; b.az = nz; continue; }
      const s = onRock ? 0 : b25Grad(nx, ny);
      if (s > 1.6 && fl - nz > 2 && b.vx * B25.gx + b.vy * B25.gy > 0) { // flew into a cliff face: bounce back off it, keep falling
        const ux = -B25.gx / s, uy = -B25.gy / s, vn = b.vx * ux + b.vy * uy;
        b.vx -= (1 + o.wall) * vn * ux; b.vy -= (1 + o.wall) * vn * uy; b.vx *= 0.8; b.vy *= 0.8;
        b.az = Math.max(nz, h25At(ox, oy) + (sup || 0)); ret |= 2; continue;
      }
      b.x = nx; b.y = ny; b.az = fl; b.imp = -b.vz; ret |= 1;
      if (onRock) { const l = Math.hypot(nx - rk.x, ny - rk.y) || 1; b.vx = b.vx * o.keep + (nx - rk.x) / l * 70; b.vy = b.vy * o.keep + (ny - rk.y) / l * 70; b.vz = Math.max(60, b.imp * o.e); continue; } // a boulder is round: tumbles off
      if (s > 1.6) { b.vx = b.vx * o.keep - B25.gx / s * 90; b.vy = b.vy * o.keep - B25.gy / s * 90; b.vz = Math.max(30, b.imp * o.e); continue; } // landed on a cliff face: down it goes
      b.vx *= o.keep; b.vy *= o.keep;
      if (b.imp * o.e > 45) b.vz = b.imp * o.e; else { b.vz = 0; b.gr = true; }
    } else { // sliding or rolling on the ground
      const s = b25Grad(nx, ny), v0 = Math.hypot(b.vx, b.vy);
      if (s > 1.6 && b.vx * B25.gx + b.vy * B25.gy > 0 && fl > b.az + 2) { const ux = -B25.gx / s, uy = -B25.gy / s, vn = b.vx * ux + b.vy * uy; b.vx -= (1 + o.wall) * vn * ux; b.vy -= (1 + o.wall) * vn * uy; ret |= 2; continue; }
      b.x = nx; b.y = ny;
      if (fl < b.az - 3 - v0 * h * 1.2) { b.gr = false; b.vz = 0; continue; } // over an edge, or the ground under it was dug away
      b.az = fl;
      b.vx -= B25.gx * B25.g * o.roll * h; b.vy -= B25.gy * B25.g * o.roll * h;
      const v = Math.hypot(b.vx, b.vy), k = v > 0 ? Math.max(0, v - o.fric * h) / v : 0; b.vx *= k; b.vy *= k;
    }
  }
  return ret;
}

/* ---------- grenades ---------- */
/* launch velocity and path of a throw from { x, y, z? (above the ground there, default hand height) } to { x, y }: the lowest arc that
   clears cliff edges and boulders on the way. { vx, vy, vz, T (s), apex (absolute), clear (false = something is in the way), z0, z1, pts: [{ x, y, z }] } */
function nadeArc(from, to) {
  const z0 = h25At(from.x, from.y) + (from.z == null ? B25.hand : from.z), z1 = b25Floor(to.x, to.y), g = B25.g;
  const dx = to.x - from.x, dy = to.y - from.y, d = Math.hypot(dx, dy), n = Math.max(6, Math.ceil(d / 4)), hi = Math.max(z0, z1);
  let up = 14 + d * 0.13, T, vz, clear = false;
  for (;;) {
    vz = Math.sqrt(2 * g * (hi + up - z0)); T = vz / g + Math.sqrt(2 * (hi + up - z1) / g); clear = true;
    for (let i = 1; i < n && clear; i++) {
      const f = i / n; if (f * d < 6 || (1 - f) * d < 8) continue;
      const t = f * T; if (b25Floor(from.x + dx * f, from.y + dy * f) + 5 > z0 + vz * t - g * t * t / 2) clear = false;
    }
    if (clear || up > 200) break;
    up += 15;
  }
  if (!clear) { up = 14 + d * 0.13; vz = Math.sqrt(2 * g * (hi + up - z0)); T = vz / g + Math.sqrt(2 * (hi + up - z1) / g); } // can't be cleared: a normal throw that bounces back
  const pts = []; for (let i = 0; i <= n; i++) { const f = i / n, t = f * T; pts.push({ x: from.x + dx * f, y: from.y + dy * f, z: z0 + vz * t - g * t * t / 2 }); }
  return { vx: dx / T, vy: dy / T, vz, T, apex: hi + up, clear, z0, z1, pts };
}
function nadeThrow(n) { // from throwGrenade
  const A = nadeArc({ x: n.x, y: n.y, z: B25.hand + (G.player.z || 0) }, { x: n.tx, y: n.ty });
  n.az = A.z0; n.vx = A.vx; n.vy = A.vy; n.vz = A.vz; n.gr = false; n.flight = A.T; n.h = n.z = A.z0 - h25At(n.x, n.y);
  if (n.k !== 'contact') n.fuse = Math.max(n.fuse, A.T + 0.35); // a high lob isn't cut short in the air
}
function nadeStep(n, dt) { // flight, bounces and rolling, from updateEffects
  if (n.hole) return;
  const v0 = Math.hypot(n.vx, n.vy), hit = b25Step(n, dt, G.world.h25 ? B25.nade : THR.flat), first = !n.landed; // top-down uses this from the first touch on (04n-throw)
  n.h = n.z = Math.max(0, n.az - h25At(n.x, n.y));
  if (hit && n.k === 'contact') { n.fuse = 0; n.landed = true; return; }
  if (hit && v0 > 60 && !n.sim && ((hit & 2) || first)) AU.play((hit & 2) ? 'stonehit' : 'metalhit', 0, n.x, n.y);
  if ((hit & 1) && n.h < 3) { // on the ground: drops into an open hole if one is close enough
    n.landed = true;
    nadeSeal(n);
  }
}
function nadeSeal(n) { // drops into an open hole within 30 (stun and smoke bounce off)
  const o = THROWABLES[n.k || 'frag'].seal && holeNear(n.x, n.y, 30);
  if (o) { n.landed = true; n.x = o.h.x; n.y = o.h.y; n.az = h25At(n.x, n.y); n.h = n.z = n.vx = n.vy = n.vz = 0; n.gr = true; n.hole = o; n.fuse = Math.min(n.fuse, 0.3); }
  return !!o;
}
/* does a contact grenade in flight reach this bug's height? */
function nadeTouch(n, a) { return n.az == null || Math.abs(n.h - (a.d.fly ? a.h || 0 : (a.z || 0) + a.r * 0.6)) < a.r + 8; }

/* ---------- bile lobs ---------- */
function lobAim(l) {
  l.z0 = h25At(l.sx, l.sy) + 12; l.z1 = h25At(l.tx, l.ty); l.arc = 140;
  for (let clear = false; !clear && l.arc < 320; ) {
    clear = true;
    for (let f = 0.08; f < 0.95 && clear; f += 0.06) if (b25LobZ(l, f) < h25At(lerp(l.sx, l.tx, f), lerp(l.sy, l.ty, f)) + 4) clear = false;
    if (!clear) l.arc += 30;
  }
  lobStep(l);
}
function b25LobZ(l, f) { return lerp(l.z0, l.z1, f) + 4 * l.arc * f * (1 - f); }
function lobStep(l) { const f = Math.min(1, l.t / l.flight); l.x = lerp(l.sx, l.tx, f); l.y = lerp(l.sy, l.ty, f); l.az = b25LobZ(l, f); l.z = Math.max(0, l.az - h25At(l.x, l.y)); }

/* ---------- corpses ---------- */
function b25Mass(r) { return Math.pow(11 / Math.max(9, r), 1.15); } // how far a push throws a body: skitter 1, spitter 0.7, brute 0.37
function b25Thick(r) { return Math.min(26, 3 + r * 0.45); } // height of a dead body someone else can lie on
function corpse25(d, a, kx, ky) { // from corpseKick: a = the unit that just died
  if (B25.blast && !kx && !ky) { const t = Math.random() * TAU; kx = Math.cos(t); ky = Math.sin(t); } // right on top of the blast
  const k = Math.hypot(kx, ky), m = b25Mass(a.r), big = a.type === 'titan' || a.big, g0 = h25At(d.x, d.y), lift = a.d && a.d.fly ? a.h || 0 : a.z || 0;
  d.sid = ++B25.sid; d.lv = 0; d.pitch = d.roll = 0; d.z = lift; d.az = g0 + lift;
  let vx = a.air ? a.vx : 0, vy = a.air ? a.vy : 0, vz = a.air ? a.vz : 0;
  if (!big && k > 0) {
    if (B25.blast) { // thrown by the blast: up and away
      const P = clamp(B25.blast / 100, 0.6, 1.5) * m * rand(0.8, 1.2);
      vx += kx / k * 310 * P; vy += ky / k * 310 * P; vz += Math.min(500, 380 * P);
    } else { // shot: shoved along the blow, a small hop if it was a hard one
      const v = Math.min(k * 0.4, 380) * m; vx += kx / k * v * 0.45; vy += ky / k * v * 0.45; if (v > 140) vz += 50 + v * 0.22;
    }
  }
  const b = big ? null : bodyNew();
  if (!b) { d.z = 0; d.az = g0; d.body = 2; B25.sleep.push(d); return; } // titans lie where they fall
  b.d = d; b.sid = d.sid; b.t = 0; b.r = a.r; bodyFling(b, d, vx, vy, vz);
}
function bodyFling(b, d, vx, vy, vz) {
  d.body = 1; b.x = d.x; b.y = d.y; b.az = d.az; b.vx = vx; b.vy = vy; b.vz = vz; b.gr = vz <= 0 && d.az <= h25At(d.x, d.y) + 1; b.imp = 0;
  const q = Math.min(1, Math.hypot(vx, vy, vz) / 400), s = Math.random() < 0.5 ? -1 : 1;
  b.sp = s * rand(3, 8) * q; b.pr = -rand(5, 11) * q; b.rr = rand(-7, 7) * q; if (vz <= 0) b.pr = b.rr = 0;
}
/* a free simulation slot; when all are busy the oldest body already on the ground is put to rest */
function bodyNew() {
  let b = B25.free.pop();
  if (!b) {
    if (B25.live.length >= B25.max) {
      let i = B25.live.findIndex(o => o.gr); if (i < 0) return null;
      b = B25.live[i]; B25.live.splice(i, 1); if (bodyOwns(b)) bodyRest(b);
    } else b = { d: null, sid: 0, t: 0, r: 0, x: 0, y: 0, az: 0, vx: 0, vy: 0, vz: 0, gr: false, imp: 0, sp: 0, pr: 0, rr: 0 };
  }
  B25.live.push(b); return b;
}
function bodyOwns(b) { return b.d.on && b.d.sid === b.sid && b.d.body === 1 && G.t - b.d.t0 < 20; } // its decal wasn't recycled
function bodyRest(b) {
  const d = b.d; d.body = 2; d.x = b.x; d.y = b.y; bodySupport(b, b.x, b.y);
  d.az = h25At(b.x, b.y) + SUP.z; d.z = SUP.z; d.lv = SUP.lv; d.pitch = SUP.lv ? clamp(b25Lean(d.pitch), -0.35, 0.35) : 0; d.roll = SUP.lv ? clamp(b25Lean(d.roll), -0.35, 0.35) : 0;
  B25.sleep.push(d);
}
function b25Lean(a) { return Math.atan2(Math.sin(a), Math.cos(a)); }
/* what lies under a body at x, y: SUP.z = height of the pile above the ground, lv = its place in it, ux/uy = which way it leans off */
const SUP = { z: 0, lv: 0, ux: 0, uy: 0 };
function bodySupport(b, x, y) {
  SUP.z = 0; SUP.lv = 0; SUP.ux = SUP.uy = 0;
  const S = B25.sleep, g = h25At(x, y);
  for (let i = 0; i < S.length; i++) {
    const s = S[i], sr = s.r, rr = (b.r + sr) * 0.62, dx = x - s.x; if (dx > rr || dx < -rr) continue;
    const dy = y - s.y, dd = dx * dx + dy * dy; if (dd >= rr * rr || s.body !== 2) continue;
    const top = s.az + b25Thick(sr); if (top - g > SUP.z && top < b.az + 14) { SUP.z = top - g; } else if (top >= b.az + 14) continue;
    SUP.lv = Math.max(SUP.lv, s.lv + 1);
    const l = Math.sqrt(dd) || 0.01, q = l / rr; SUP.ux += dx / l * q; SUP.uy += dy / l * q;
  }
}
/* every frame, from updateEffects: moving bodies only; sleepers are just looked at for expiry every half second */
function updateBodies25(dt) {
  const L = B25.live;
  if (G.t >= (B25.pruneT || 0) || B25.pruneT > G.t + 1) { B25.pruneT = G.t + 0.5; bodyPrune(); }
  for (let i = L.length - 1; i >= 0; i--) {
    const b = L[i], d = b.d; if (!d) continue; // slot taken this frame
    if (!bodyOwns(b)) { bodyDrop(i); continue; }
    b.t += dt;
    let sup = 0; SUP.lv = 0;
    if (b.az - h25At(b.x, b.y) < 110) { bodySupport(b, b.x, b.y); sup = SUP.z; }
    const lv = SUP.lv, lean = Math.hypot(SUP.ux, SUP.uy), slip = lv > 0 && (lv > B25.pile || lean > 0.55);
    if (b.gr && sup > 0 && h25At(b.x, b.y) + sup > b.az) sup = Math.min(sup, Math.max(0, b.az - h25At(b.x, b.y)) + 90 * dt); // eased up onto what it lies on
    if (b.gr && slip) { // too high or too far off centre: slides off the pile
      const a = lean > 0.05 ? Math.atan2(SUP.uy, SUP.ux) : b.sid * 2.4; b.vx += Math.cos(a) * 1100 * dt; b.vy += Math.sin(a) * 1100 * dt;
    }
    const hit = b25Step(b, dt, B25.body, sup);
    d.rot += b.sp * dt; d.pitch += b.pr * dt; d.roll += b.rr * dt;
    if (hit & 1) {
      b.sp *= 0.5; b.pr *= 0.4; b.rr *= 0.4;
      if (b.imp > 160 && fxOn()) for (let q = 0; q < 3; q++) { const p = part(b.x + rand(-6, 6), b.y + rand(-6, 6), rand(-50, 50), rand(-50, 50), 0.6, 6, 'rgba(150,130,110,.35)', 0.92, 12); p.kind = 3; }
    }
    if (hit & 2) { b.sp = -b.sp * 0.6; b.rr = -b.rr; }
    if (b.gr) { const k = Math.exp(-dt * 12); b.sp *= k; b.pr = b.rr = 0; d.pitch = b25Lean(d.pitch) * k; d.roll = b25Lean(d.roll) * k; } // flops flat
    d.x = b.x; d.y = b.y; d.az = b.az; d.z = Math.max(0, b.az - h25At(b.x, b.y)); d.lv = lv;
    if (b.gr && (!slip || b.t > 6) && b.vx * b.vx + b.vy * b.vy < 60 && Math.abs(d.z - SUP.z) < 1.5 && Math.abs(d.pitch) + Math.abs(d.roll) < 0.05 || b.t > 9) { bodyRest(b); bodyDrop(i); }
  }
}
function bodyDrop(i) { const L = B25.live, b = L[i]; b.d = null; b.sid = 0; L[i] = L[L.length - 1]; L.pop(); if (B25.free.length < B25.max) B25.free.push(b); }
function bodyPrune() { // forget faded bodies; whatever lay on them drops
  const S = B25.sleep; let n = 0, gone = 0;
  for (let i = 0; i < S.length; i++) { const d = S[i]; if (d.on && d.body === 2 && d.kind === 3 && G.t - d.t0 < 20 && G.t >= d.t0) S[n++] = d; else gone++; }
  S.length = n;
  if (gone) for (let i = S.length - 1; i >= 0; i--) { const d = S[i]; if (d.lv > 0) bodyWakeAt(i, 0, 0, 0); }
}
function bodyWakeAt(i, vx, vy, vz) { // sleeper i starts moving again
  const d = B25.sleep[i]; if (d.type === 'titan' || d.big) { d.az = h25At(d.x, d.y); return false; } // too heavy: just settles
  const b = bodyNew(); if (!b) { d.az = h25At(d.x, d.y); d.z = 0; d.lv = 0; return false; }
  const j = B25.sleep[i] === d ? i : B25.sleep.indexOf(d); B25.sleep.splice(j, 1);
  b.d = d; b.sid = d.sid; b.t = 0; b.r = d.r; bodyFling(b, d, vx, vy, vz); return true;
}
/* the ground changed (h25Crater): everything lying there drops into the new shape */
function bodiesWake(x, y, r) {
  const S = B25.sleep;
  for (let i = S.length - 1; i >= 0; i--) { if (i >= S.length) continue; const d = S[i]; if (d.body === 2 && d2(d.x, d.y, x, y) < (r + d.r) ** 2) bodyWakeAt(i, 0, 0, 0); }
}
/* drawn by drawCorpse in the flat renderer: lifted by d.z over its own shadow, squashed as it tumbles */
function drawBody25(d) {
  if (d.z > 1) { const k = clamp(1 - d.z / 260, 0.35, 1); ctx.fillStyle = 'rgba(0,0,0,' + 0.35 * k + ')'; ctx.beginPath(); ctx.ellipse(d.x, d.y, d.r * 1.3 * k, d.r * 0.95 * k, 0, 0, TAU); ctx.fill(); }
  if (d.z <= 0 && !d.pitch && !d.roll) { drawCorpse0(d); return; }
  const k = 1 + d.z / 500, cp = 0.45 + 0.55 * Math.abs(Math.cos(d.pitch)), cr = 0.45 + 0.55 * Math.abs(Math.cos(d.roll));
  ctx.save(); ctx.translate(d.x, d.y - d.z); ctx.rotate(d.rot); ctx.scale(k * cp, k * cr); ctx.rotate(-d.rot); ctx.translate(-d.x, -d.y);
  drawCorpse0(d); ctx.restore();
}

/* ---------- live bugs thrown by a blast ---------- */
function canLaunch(a) { return a.hp > 0 && !a.colo && !a.d.fly && !a.d.under && !(a.emerge > 0) && a.r < 19 && !tdHeavy(a) && !a.tut && !a.rangeDummy; }
/* after explode() has dealt its damage: throw what lived through it, and the bodies lying around */
function blastLift(x, y, r) {
  B25.blast = 0; if (r < 50) return; // a Firebrand (55) still knocks them over
  const A = G.aliens; queryAliens(x, y, r + ALIEN_REACH);
  const P0 = clamp(r / 100, 0.6, 1.4);
  for (let i = 0; i < nearN; i++) {
    const a = A[NEAR[i]]; if (a.hp <= 0 || !(a.jolt >= 0.089)) continue; // jolt was set by this blast: a shield or armour that stopped it also stops the throw
    const dx = a.x - x, dy = a.y - y, d = Math.hypot(dx, dy) || 1, f = 1 - d / (r + a.r); if (f < 0.12) continue;
    if (canLaunch(a)) launchBug(a, dx / d * 200 * P0 * b25Mass(a.r) * (0.5 + f), dy / d * 200 * P0 * b25Mass(a.r) * (0.5 + f), Math.min(420, 330 * P0 * b25Mass(a.r) * (0.45 + f * 0.7)));
    else if (tdHeavy(a) && r >= 90 && f > 0.35 && !a.colo && !a.alpha && !a.big && a.type !== 'titan' && !a.state && !(a.stag > 0) && !a.under && !(a.emerge > 0)) { a.stag = 0.35; a.atkT = Math.max(a.atkT, 0.35); } // heavies only rock back on their feet
  }
  const S = B25.sleep;
  for (let i = S.length - 1; i >= 0; i--) {
    if (i >= S.length) continue; const s = S[i], dd = d2(s.x, s.y, x, y); if (s.body !== 2 || dd > r * r) continue;
    const d = Math.sqrt(dd) || 1, P = P0 * b25Mass(s.r) * (1 - d / r); if (P > 0.12) bodyWakeAt(i, (s.x - x) / d * 260 * P, (s.y - y) / d * 260 * P, 330 * P);
  }
}
function launchBug(a, vx, vy, vz) {
  const g = h25At(a.x, a.y); a.az = g + (a.z || 0); a.air = true; a.gr = false; a.vx = vx; a.vy = vy; a.vz = vz; a.top = a.az; a.imp = 0;
  a.asp = (Math.random() < 0.5 ? -1 : 1) * rand(5, 11); a.state = 0; a.bite = 0; a.lunge = 0; a.stag = 0; a.lz0 = null; a.stT = Math.max(a.stT, 0.8);
  a.stun = Math.max(a.stun || 0, 0.3); // counts as stunned for everyone who asks (calls stop, no attacks)
}
function airStep(a, dt) { // from updateAliens, instead of thinking and walking
  const hit = b25Step(a, dt, B25.bug); a.ang += a.asp * dt; a.z = Math.max(0, a.az - h25At(a.x, a.y)); a.leg += dt * 3;
  a.stun = Math.max(a.stun || 0, 0.3);
  if (hit & 1) {
    const drop = a.top - a.az; a.top = Math.min(a.top, a.az); a.asp *= 0.3; a.fell = Math.max(a.fell || 0, drop, a.imp * 0.15);
    if (drop > B25.fallBug) { damageAlien(a, drop - B25.fallBug, 0, 0, true); if (a.hp <= 0) return; }
  }
  if (!a.gr) return;
  a.air = false; a.z = a.vz = 0; a.vx *= 0.3; a.vy *= 0.3; a.stun = 0.6 + Math.min(0.8, (a.fell || 0) / 160); a.fell = 0;
  a.h25x = null; pushOut(a, a.r); // off a cliff face or a boulder's foot
}
function drawAir25(a) { // flat renderer: a flying bug over its shadow (the 2.5D art lifts by a.z itself)
  if (window.P25 && P25.on) { drawAlien(a); return; }
  const k = clamp(1 - a.z / 260, 0.35, 1); ctx.fillStyle = 'rgba(0,0,0,' + 0.35 * k + ')'; ctx.beginPath(); ctx.ellipse(a.x, a.y, a.r * 1.4 * k, a.r * k, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(0, -a.z); drawAlien(a); ctx.restore();
}

/* ---------- the soldier: ragdoll and jump pack ---------- */
const RAG = { x: 0, y: 0, az: 0, vx: 0, vy: 0, vz: 0, gr: false, imp: 0, peak: 0, p: null };
function ragStep25(p, dt) { // explode() and coloSmash set p.ragT 0.6 and rvx/rvy: from there on it's a real flight
  const b = RAG;
  if (!p.rag25 || p.ragT > 0.5 || b.p !== p) {
    const v = Math.hypot(p.rvx, p.rvy) || 1, s = Math.min(1.2, v / 520) * 235 / v;
    p.rag25 = true; p.over25 = false; b.p = p; b.x = p.x; b.y = p.y; b.az = h25At(p.x, p.y) + (p.z || 0); b.vx = p.rvx * s; b.vy = p.rvy * s; b.vz = 245; b.gr = false; b.peak = b.az; p.jumpT = 0; p.jz = null; p.ragT = 0.3;
  }
  const hit = b25Step(b, dt, B25.rag);
  p.ragAng += p.spin * dt; p.vx = p.vy = 0; p.x = b.x; p.y = b.y; p.z = Math.max(0, b.az - h25At(b.x, b.y)); p.vz = b.vz; b.peak = Math.max(b.peak, b.az);
  if (hit & 1) {
    const drop = b.peak - b.az; b.peak = b.az; p.spin *= 0.4;
    if (drop > B25.fallMan) { hurtPlayer(Math.min(45, (drop - B25.fallMan) * 0.5), false, null, null, 'a long fall'); if (p.dead) return; }
  }
  if (!b.gr) { p.ragT = 0.3; return; }
  p.ragT = Math.min(p.ragT, 0.12) - dt;
  if (p.ragT <= 0) {
    p.ragT = 0; ground25(p);
    for (let i = 0; i < 8; i++) { const q = part(p.x, p.y, rand(-90, 90), rand(-90, 90), 1, 8, 'rgba(150,130,110,.4)', 0.92, 14); q.kind = 3; }
  }
}
function ground25(p) { p.z = p.vz = 0; p.rag25 = p.over25 = false; p.jz = null; p.h25x = null; pushOut(p, p.r, 380); } // back on his feet (or dead) on free ground
/* jump pack: along the jump the height follows an arc between the two ground levels, and the jets climb any ledge up to JUMP_UP above
   the take-off; against a cliff face he rises first and then goes over. Returns true while still flying. */
const JUMP_UP = 135;
function jumpStep25(p, dt) {
  if (p.jz == null) { // take-off: where does it come down?
    p.jz = h25At(p.x, p.y) + (p.z || 0); p.jz0 = p.jz; p.jhold = 0; p.jfall = false;
    p.jz1 = h25At(p.x + p.jvx * p.jumpT, p.y + p.jvy * p.jumpT);
  }
  if (p.jfall) { const g = h25At(p.x, p.y); p.jz = Math.max(g, p.jz - 420 * dt); p.z = p.jz - g; if (p.z > 0) return true; p.jumpT = 0; ground25(p); return false; } // out of push: drops the rest
  const f = clamp(1 - p.jumpT / p.jumpMax, 0, 1), v = Math.hypot(p.jvx, p.jvy) || 1, ux = p.jvx / v, uy = p.jvy / v;
  let ahead = -1e9; for (let s = 0; s <= 48; s += 8) ahead = Math.max(ahead, h25At(p.x + ux * s, p.y + uy * s));
  if (ahead - p.jz0 > JUMP_UP) ahead = -1e9; // too high for the jets
  const want = lerp(p.jz0, p.jz1, f) + 160 * f * (1 - f);
  if (p.jumpT > 0 && ahead + 8 > p.jz) p.jz = Math.min(ahead + 8, p.jz + 460 * dt); else p.jz += clamp(want - p.jz, -420 * dt, 420 * dt);
  const nx = p.x + p.jvx * dt, ny = p.y + p.jvy * dt;
  if (p.jumpT > 0) {
    if (h25At(nx, ny) > p.jz) { p.jhold += dt; if (p.jhold > 0.5) p.jumpT -= dt; } // still below the lip: hangs at the face
    else { p.x = nx; p.y = ny; p.jumpT -= dt; }
  }
  const g = h25At(p.x, p.y); if (p.jz < g) p.jz = g;
  p.vx = p.jvx * 0.2; p.vy = p.jvy * 0.2; p.z = p.jz - g;
  if (p.jumpT > 0) return true;
  if (p.z > 2) { p.jfall = true; p.jumpT = 1e-4; return true; }
  p.jumpT = 0; ground25(p); return false;
}
/* how high the flat renderer lifts the soldier, in units of its jump arc (34) */
function lift25(p) { return Math.min(2, (p.z || 0) / 34); }
