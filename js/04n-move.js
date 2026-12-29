/* ===================== combat feel: movement (docs/feel.md) =====================
   The soldier on foot. updatePlayer (04-entities) works out the input and the top speed; moveWalk does the rest, once per
   simulation step: velocity, the step itself, feet, dust, lean, small bodies in the way.
   Velocity. The part along the input and the part across it are handled apart:
     start      the first step sets off at `kick` of the top speed at once, then closes in at rate `acc` (`run` while sprinting)
     brake      rate `brk` plus a constant pull `fr`: about the same distance as before, but it ends in a clean stop, no creep
     reversal   at a sprint a foot is planted and he skids for about 0.1 s (`skid`), then pushes off hard (`push`)
   MOVE_WT holds these per armour weight: light is snappy, heavy is slow to stop and to get going (never slower than the old single
   lerp of rate 14 to 90% of top speed). Knocks (a blast, a brute's shove, a launcher's backblast: any change of more than
   MOVE.shove between two steps) keep the old lerp for a moment, so they throw him as far as they always did.
   Feet. The leg cycles (legState in 07f, sol25Legs in 07p-soldier25) are advanced here, in the step, from moveVel(p) = the ground
   really covered (pushing against a wall he stands, he doesn't run on the spot). When a boot of the drawn cycle comes down,
   moveFootfall plays the sound and leaves the print, the dust, the splash. p.mvPlant > 0 holds the legs in a wide stance.
   Lean. Pose slot 'move': he leans the way he accelerates and back when he brakes, on a slightly loose spring. The drawn legs stay
   put under it (moveLegs gives the counter shift in 2.5D; top-down they are drawn before the pose). */
const MOVE = { shove: 60, skidAt: 185, skidFr: 1900, stopT: 0.12, lean: 3.2, w: 21, z: 0.55, dustW: null, dustV: false, dustC: [0, 0, 0], dust: '' };
const MOVE_WT = {
  light: { kick: 0.5, acc: 17, run: 14, brk: 11, fr: 250, push: 0.65, lean: 0.9 },
  medium: { kick: 0.4, acc: 14.5, run: 12, brk: 10, fr: 240, push: 0.6, lean: 1 },
  heavy: { kick: 0.3, acc: 14, run: 13, brk: 9, fr: 190, push: 0.5, lean: 1.2 },
};
const MOVE_V = { x: 0, y: 0 }, MOVE_L = { x: 0, y: 0 };
function moveVel(p) { // the velocity the legs follow (shared object: read it at once)
  const on = p.mvT === G.t; MOVE_V.x = on ? p.mvGx : p.vx; MOVE_V.y = on ? p.mvGy : p.vy; return MOVE_V;
}
function moveLegs(p) { // 2.5D: how far the lean carries the upper body off the feet, in world units
  const q = p.poses && p.poses.move, c = Math.cos(p.ang), s = Math.sin(p.ang); MOVE_L.x = q ? c * q.f - s * q.s : 0; MOVE_L.y = q ? s * q.f + c * q.s : 0; return MOVE_L;
}
function moveWalk(p, mx, my, sp, dt) {
  const T = MOVE_WT[armour().wt] || MOVE_WT.medium, m = Math.hypot(mx, my), on = m > 0.01, u = m * sp, ux = on ? mx / m : 0, uy = on ? my / m : 0, fresh = !(G.t - p.mvT < 0.03 && G.t >= p.mvT);
  if (fresh) { p.mvShv = p.mvSkid = p.mvPlant = 0; p.mvRun = false; p.mvBlk = 1; p.mvLx = p.mvLy = p.mvLu = p.mvLv = 0; p.mvRk = 0; p.mvGx = p.vx; p.mvGy = p.vy; } // back on his feet after a dive, a jump, a seat
  else if (Math.hypot(p.vx - p.mvPx, p.vy - p.mvPy) > MOVE.shove) { p.mvShv = 0.25; p.mvSkid = 0; }
  const v0 = Math.hypot(p.vx, p.vy), along = v0 > 1 ? (p.vx * ux + p.vy * uy) / v0 : 1;
  if (p.mvShv > 0) { p.mvShv -= dt; const k = 1 - Math.exp(-dt * 14); p.vx = lerp(p.vx, ux * u, k); p.vy = lerp(p.vy, uy * u, k); }
  else {
    if (p.mvBlk < 0.5 && on && along < 0.2) { p.vx = p.mvGx; p.vy = p.mvGy; } // he was pressed against something: no speed to lose first
    if (!p.mvSkid && on && p.sprint && v0 > MOVE.skidAt && along < -0.5) { p.mvSkid = 1; p.mvPlant = 0.16; moveSkidFx(p, 1); }
    if (p.mvSkid && (!on || along > 0.3)) p.mvSkid = 0; // changed his mind
    if (p.mvSkid) {
      moveBrake(p, 8, MOVE.skidFr, dt); if (Math.random() < 0.5) moveDust(p.x + rand(-4, 4), p.y + rand(-3, 5), p.vx * 0.35, p.vy * 0.35, 1);
      if (p.vx * p.vx + p.vy * p.vy < 400) { p.mvSkid = 0; p.vx = ux * u * T.push; p.vy = uy * u * T.push; moveDust(p.x - ux * 6, p.y - uy * 6, -ux * 70, -uy * 70, 1.1); }
    } else if (!on) {
      if (p.mvRun && v0 > MOVE.skidAt) { p.mvPlant = MOVE.stopT; moveSkidFx(p, 0.6); } // a sprint ends on a dug-in heel
      moveBrake(p, T.brk, T.fr, dt);
    } else {
      let a = p.vx * ux + p.vy * uy, sx = p.vx - ux * a, sy = p.vy - uy * a; const s = Math.hypot(sx, sy);
      if (s > 0) { const k = Math.max(0, s * Math.exp(-dt * 15) - 120 * dt) / s; sx *= k; sy *= k; } // what is left of the old direction
      a = lerp(a, u, 1 - Math.exp(-dt * (a > u ? 14 : p.sprint ? T.run : T.acc))); if (a >= 0 && a < u * T.kick) a = u * T.kick;
      p.vx = ux * a + sx; p.vy = uy * a + sy;
    }
  }
  if (p.sprint && !p.mvRun && !p.mvSkid && G.t - (p.mvRunT || -9) > 0.6) { p.mvRunT = G.t; for (let i = 0; i < 2; i++) moveDust(p.x - ux * 8 + rand(-4, 4), p.y - uy * 8 + rand(-3, 3), -ux * 60, -uy * 60, 0.9); } // digs in to set off
  p.mvRun = p.sprint;
  // the step
  const x0 = p.x, y0 = p.y, ix = (p.vx + WX.px) * dt, iy = (p.vy + WX.py) * dt, il = Math.hypot(ix, iy);
  moveOnFoot(p, ix, iy, m > 0.1);
  const gx = p.x - x0, gy = p.y - y0, f = il > 0.05 ? Math.hypot(gx - ix, gy - iy) / il : 0, gk = 1 - Math.exp(-dt * 24);
  p.mvBlk = il > 0.05 ? (gx * ix + gy * iy) / (il * il) : 1;
  if (f < 0.12 && p.mvBlkT !== 1) { p.mvGx = p.vx; p.mvGy = p.vy; } // free ground: the legs follow him exactly
  else { const wx = f < 0.12 ? p.vx : gx / dt, wy = f < 0.12 ? p.vy : gy / dt; p.mvGx = lerp(p.mvGx, wx, gk); p.mvGy = lerp(p.mvGy, wy, gk); p.mvBlkT = f < 0.12 && Math.hypot(p.mvGx - wx, p.mvGy - wy) < 8 ? 0 : 1; } // held up: smoothed, so a rough rock face doesn't make them stutter
  p.mvPx = p.vx; p.mvPy = p.vy; p.mvT = G.t;
  const g = Math.hypot(p.mvGx, p.mvGy); p.walk += g * dt * 0.06;
  if (p.mvPlant > 0) p.mvPlant -= dt;
  moveFeet(p, g);
  if (v0 > 40) moveBodies(p, dt);
  movePose(p, ux * u, uy * u, T, dt);
}
function moveBrake(p, r, fr, dt) { // dv = -(r v + fr) dt, in closed form
  const v = Math.hypot(p.vx, p.vy); if (v < 0.01) { p.vx = p.vy = 0; return; }
  const k = Math.max(0, (v + fr / r) * Math.exp(-r * dt) - fr / r) / v; p.vx *= k; p.vy *= k;
}
/* ---------- feet ---------- */
function movePlantPh(ph, c, dt) { // planted: the cycle runs on to the nearest frame with a foot out in front (c, c + 0.5) and stays there
  const e = c + Math.round((ph - c) * 2) / 2 - ph, s = dt * 7; ph += Math.abs(e) < s ? e : Math.sign(e) * s; return ph - Math.floor(ph);
}
function moveHit(a, b, c) { // did the cycle pass c going from a to b (either way, less than half a cycle)?
  let d = b - a; d -= Math.round(d); let e = c - a; if (d > 0) { e -= Math.floor(e); return e > 0 && e <= d; } e = -e; e -= Math.floor(e); return d < 0 && e > 0 && e <= -d;
}
const MOVE_DUTY = { walk: 0.56, run: 0.36, sprint: 0.28, stand: 0.5 }; // share of the 2.5D cycles a foot is down (GAIT in tools/bake/p25/soldier.js)
function moveFeet(p, g) {
  let a, b, c = 0.25, A = p.sprint ? 17 : 13, w = 4.5, h; // contacts: top-down cycles at 0.25 (left) and 0.75, 2.5D ones at 0 and 0.5
  if (V25.on) {
    const L0 = p.l25, st = L0 && L0.g === 'stand' && g > 14; if (st) L0.ph = Math.cos(p.ang) * p.mvGx + Math.sin(p.ang) * p.mvGy < g * -0.32 ? 0.5 : 0.35; // sets off with a foot about to land
    a = L0 ? L0.ph : 0; const L = sol25Legs(p); b = L.ph; h = L.a; w = 3.3; A = L.g === 'sprint' ? 14 : L.g === 'run' ? 12 : 8.5; let d = b - a; d -= Math.round(d); c = d < 0 ? MOVE_DUTY[L.g] : 0; if (d < 0) A = -A;
  } else { a = p.legPh || 0; legState(p, p.ang); b = p.legPh; h = p.legA; let d = b - a; d -= Math.round(d); if (d < 0) A = -A; }
  if (g < 34 || p.z > 4 || p.mvPlant > 0) return;
  const l = moveHit(a, b, c), r = !l && moveHit(a, b, c + 0.5); if (!l && !r) return;
  const sd = (l ? -1 : 1) * w; moveFootfall(p, p.x + Math.cos(h) * A - Math.sin(h) * sd, p.y + Math.sin(h) * A + Math.cos(h) * sd, h, g);
}
function moveFootfall(p, x, y, h, g) {
  const run = p.sprint && g > 150, k = TERR.here && TERR.here.k; p.mvStepT = G.t;
  if (!p.sneak || !(G.t - p.mvSndT < 0.25)) { p.mvSndT = G.t; AU.play('step', run ? 1.5 : p.sneak ? 0.45 : 1); } // sneaking in 2.5D takes six short steps a second: every other one is heard
  footprint(p, x, y, h);
  if (k) moveSplash(k, x, y, run);
  else if (run) { const i = 1 / g; moveDust(x, y, -p.mvGx * i * 34 + rand(-10, 10), -p.mvGy * i * 34 + rand(-10, 10), 0.75); }
  else if (!p.sneak && G.world.pal.deco === 'frost') moveDust(x, y, rand(-10, 10), rand(-10, 4), 0.4); // powder snow
  if (run) feelKick(0, 1, 0.55); // the camera takes the step with him, half a pixel
}
function moveSkidFx(p, k) {
  const v = Math.hypot(p.vx, p.vy) || 1, ux = p.vx / v, uy = p.vy / v, wet = TERR.here && TERR.here.k, a = Math.atan2(uy, ux);
  AU.play('step', 1.7 * (0.6 + 0.4 * k)); feelKick(ux, uy, 2.2 * k); p.mvStepT = G.t;
  if (wet) { for (let i = 0; i < 3; i++) moveSplash(wet, p.x + ux * 12 + rand(-6, 6), p.y + uy * 12 + rand(-6, 6), true); }
  else for (let i = 0; i < 2 + 3 * k; i++) { const s = (i % 2 ? 1 : -1) * rand(0.2, 0.7), c = rand(70, 120), o = V25.on ? 12 : 19; moveDust(p.x + ux * o - uy * s * 14, p.y + uy * o + ux * s * 14, (ux - uy * s) * c, (uy + ux * s) * c, V25.on ? 1.1 : 0.75); } // thrown ahead and to both sides: he slides after it and it mustn't cover him
  footprint(p, p.x + ux * 13, p.y + uy * 13, a, 7);
}
function moveDustCol() { // the ground's dust, bright enough to show against that ground
  const w = G.world; if (MOVE.dustW === w && MOVE.dustV === V25.on) return MOVE.dustC;
  const c = fx25Earth(), m = Math.max(c[0], c[1], c[2], 1), k = Math.max(1, (V25.on ? 176 : 132) / m), C = MOVE.dustC; MOVE.dustW = w; MOVE.dustV = V25.on;
  for (let i = 0; i < 3; i++) C[i] = Math.round(c[i] * k); MOVE.dust = 'rgba(' + C + ',.36)'; return C;
}
function moveDust(x, y, vx, vy, k) { // one puff in the colour of the ground, k = size and strength
  const c = moveDustCol();
  if (g25On()) { const q = fx25Puff(x, y, 2, vx, vy, 10 * k, rand(0.45, 0.7), 3.5 * k, 13 * k, c[0], c[1], c[2], 0.36 * k); q.drag = 3; q.wind = 0.7; q.fin = 0.04; q.fout = 0.2; q.sh = 0.15; q.fill = 0.5; return; } // fill: light goes through it, or it looks like soot on pale sand
  const q = part(x, y, vx, vy, rand(0.5, 0.75) * (0.5 + 0.5 * k), 4.5 * k, MOVE.dust, 0.92, 15 * k); q.kind = 3; q.ang = Math.random() * TAU;
}
function moveSplash(k, x, y, run) { // water, mud, deep snow under the boot (06e-terrain)
  const n = run ? 4 : 2;
  if (k === 'water') { ripple(x, y, run ? 6 : 4); for (let i = 0; i < n; i++) part(x + rand(-4, 4), y, rand(-45, 45), rand(-70, -25), 0.35, 2, 'rgba(200,225,215,.7)', 0.9); }
  else if (k === 'mud') for (let i = 0; i < n; i++) part(x + rand(-4, 4), y, rand(-45, 45), rand(-50, 0), 0.4, 2.2, 'rgba(50,34,18,.85)', 0.88);
  else for (let i = 0; i < (run ? 2 : 1); i++) { const q = part(x + rand(-4, 4), y, rand(-28, 28), rand(-30, -8), 0.7, run ? 5 : 4, 'rgba(235,242,255,.6)', 0.92, run ? 9 : 6); q.kind = 3; }
}
/* ---------- small enemies in his way are shouldered aside (they still bite: their reach is longer than this gap) ---------- */
function moveBodies(p, dt) {
  const sp = Math.hypot(p.mvGx, p.mvGy); if (sp < 40) return;
  queryAliens(p.x, p.y, p.r + 18); const hx = p.mvGx / sp, hy = p.mvGy / sp, N = nearN;
  for (let n = 0; n < N; n++) {
    const a = G.aliens[NEAR[n]];
    if (a.hp <= 0 || !a.aggro || a.r > 16 || a.d.hvy || a.d.fly || a.under || a.emerge > 0 || a.air || a.colo || a.tut || a.dropIn > 0 || a.warp > 0 || a.state === 2 || (G.world.h25 && Math.abs(h25Above(a.x, a.y, p.x, p.y)) > 20)) continue;
    const dx = a.x - p.x, dy = a.y - p.y, d = Math.hypot(dx, dy), gap = (a.r + p.r) * 0.82; if (d >= gap || dx * hx + dy * hy < -4) continue; // only what is ahead of him or beside him
    let sx = -hy, sy = hx; if (dx * sx + dy * sy < 0) { sx = -sx; sy = -sy; } // out to the side it is already on, and a little ahead
    const nx = sx * 0.8 + hx * 0.6, ny = sy * 0.8 + hy * 0.6, s = Math.min(gap - d, sp * 0.9 * dt); a.x += nx * s; a.y += ny * s; pushOut(a, a.r);
    if (sp > 190 && G.t - (a.mvBump || -9) > 0.6) { a.mvBump = G.t; a.jx = nx; a.jy = ny; a.jolt = 0.08; p.mvLu -= hx * 22; p.mvLv -= hy * 22; } // a shoulder barge at a sprint: both feel it, nobody is hurt
  }
}
/* ---------- the lean ---------- */
function movePose(p, tx, ty, T, dt) {
  const q = poseSlot(p, 'move'), v = Math.hypot(p.mvGx, p.mvGy), run = p.sprint && v > 120 ? 1 : 0; p.mvRk += (run - p.mvRk) * (1 - Math.exp(-dt * 9));
  let ex = (tx - p.vx) / 165, ey = (ty - p.vy) / 165; const e = Math.hypot(ex, ey), c = e > 1.15 ? 1.15 / e : 1; ex *= c; ey *= c;
  if (p.mvShv > 0 || p.mvBlk < 0.5) ex = ey = 0;
  if (p.mvRk > 0.02 && v > 1) { ex += p.mvGx / v * 0.55 * p.mvRk; ey += p.mvGy / v * 0.55 * p.mvRk; } // a sprinter's forward lean
  const L = MOVE.lean * T.lean, W = MOVE.w; // slightly underdamped: he settles
  p.mvLu += ((ex * L - p.mvLx) * W * W - 2 * MOVE.z * W * p.mvLu) * dt; p.mvLv += ((ey * L - p.mvLy) * W * W - 2 * MOVE.z * W * p.mvLv) * dt; p.mvLx += p.mvLu * dt; p.mvLy += p.mvLv * dt;
  const ca = Math.cos(p.ang), sa = Math.sin(p.ang), pl = p.mvPlant > 0 ? 1 : 0;
  q.f = clamp(p.mvLx * ca + p.mvLy * sa, -5, 5); q.s = clamp(p.mvLy * ca - p.mvLx * sa, -5, 5);
  q.z += (-1.8 * pl - q.z) * (1 - Math.exp(-dt * 26)); // knees give when a foot is planted
  const d = clamp(q.f * 0.012, -0.05, 0.05); q.sx = 1 + 0.05 * p.mvRk + d; q.sy = 1 - 0.035 * p.mvRk - d * 0.5;
}
function moveRest(p, dt) { // top of updatePlayer: diving, flung or flying, the lean goes back to rest
  const q = p.poses && p.poses.move; if (!q || G.t - p.mvT < 0.03) return;
  const k = Math.exp(-dt * 18); q.f *= k; q.s *= k; q.z *= k; q.sx = 1 + (q.sx - 1) * k; q.sy = 1 + (q.sy - 1) * k;
}
