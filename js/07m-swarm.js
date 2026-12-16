/* Swarm units: layout of the baked creature atlases, the leg rigs and the gait (AAA pass). Painting is in 07e-paint-bugs.js.
   SWL is written by the baker (node tools/bake/swarm-run.mjs rewrites the block between the markers): per type the front layer `f`
   (head + thorax + weapons), the rear layer `r` (abdomen), `x` (glow rows on top, ground-shadow rows below) and `d` (corpse); each is
   { c: cell px, w: cell span in hitbox radii, x: cell centre along the body axis in radii }. */
const SWL = /*SWL<*/{"angles":32,"types":{"skitter":{"r":{"c":144,"w":2.342,"x":-0.821},"f":{"c":176,"w":2.8761,"x":0.55},"x":{"c":88,"w":5.4206,"x":-0.175,"rows":4},"r0":11}},"legs":{"a":{"c":96,"w":1.3},"b":{"c":128,"w":1.3}}}/*>SWL*/;
/* Rigs, in hitbox radii: legs = atlas set, hx/hy hips (front, mid, hind), fx/fy feet at rest, l1/l2 femur and tibia (as seen from above),
   A stride half-length, duty = share of the cycle a foot is planted, wk = leg thickness, piv = waist (the layers hinge here),
   sway = yaw of the body over planted feet, br = breathing. Feet are planted: a foot in stance moves back exactly as fast as the body
   moves forward (swGait advances the cycle by distance covered, not by time). */
const SWT = {
  skitter: { legs: 'a', hx: [0.46, 0.2, -0.06], hy: 0.2, fx: [1.12, 0.22, -0.78], fy: [1.02, 1.36, 1.08], l1: 0.74, l2: 0.92, A: 0.4, duty: 0.55, wk: 1, piv: 0.1, sway: 0.075, br: 0.012 },
};
const SWP = new Float32Array(36), SWLIFT = new Float32Array(6);
/* advance the walk cycle by how far the bug really moved since it was last drawn (a.gc = cycle 0..1, a.gm = 0 idle .. 1 walking) */
function swGait(a, T, R) {
  if (a.gt === G.t) return; a.gt = G.t;
  let dx = a.x - a.gx, dy = a.y - a.gy;
  if (!(dx * dx + dy * dy < R * R * 9)) { a.gx = a.x; a.gy = a.y; a.ga = a.ang; if (a.gc == null) { a.gc = ((a.leg || 0) * 0.618 + a.x * 0.013) % 1; a.gm = 0; } return; }
  const c = Math.cos(a.ang), sn = Math.sin(a.ang); let da = a.ang - a.ga; da = Math.atan2(Math.sin(da), Math.cos(da));
  const fw = dx * c + dy * sn, ds = (Math.hypot(dx, dy) * (fw < -0.02 * R ? -1 : 1) + Math.abs(da) * R * 0.6) / R;
  a.gc += ds / (2 * T.A / T.duty); a.gc -= Math.floor(a.gc);
  a.gm += ((Math.abs(ds) > 0.004 ? 1 : 0) - a.gm) * 0.18;
  a.gx = a.x; a.gy = a.y; a.ga = a.ang;
}
/* six legs, two bones each, into SWP (hip, knee, foot per leg) in the bug's own frame; mode 1 = tucked (flying), 2 = trailing (a leap) */
function swPose(T, R, cyc, swayY, mode) {
  const P = SWP, L1 = T.l1 * R, L2 = T.l2 * R, dm = (L1 + L2) * 0.985;
  for (let i = 0; i < 6; i++) {
    const k = i >> 1, side = i & 1 ? 1 : -1;
    let c = cyc + ((k === 1) === (side > 0) ? 0 : 0.5); c -= Math.floor(c);
    let off, lift = 0;
    if (c < T.duty) off = 1 - 2 * c / T.duty;
    else { const v = (c - T.duty) / (1 - T.duty); off = -1 + 2 * v * v * (3 - 2 * v); lift = Math.sin(v * Math.PI); }
    const hx = T.hx[k] * R, hy = side * T.hy * R + swayY;
    let fx = (T.fx[k] + off * T.A) * R, fy = side * T.fy[k] * R * (1 - 0.16 * lift);
    if (mode === 1) { fx = (T.hx[k] - 0.45 - k * 0.12) * R; fy = side * (T.hy + 0.34) * R; lift = 0.5; }
    else if (mode === 2) { fx = (T.fx[k] - 0.75 - k * 0.15) * R; fy = side * T.fy[k] * R * 0.62; lift = 1; }
    let dx = fx - hx, dy = fy - hy, d = Math.hypot(dx, dy) || 1;
    if (d > dm) { fx = hx + dx / d * dm; fy = hy + dy / d * dm; dx = fx - hx; dy = fy - hy; d = dm; }
    const along = clamp((L1 * L1 + d * d - L2 * L2) / (2 * d), -L1, L1), across = Math.sqrt(Math.max(0, L1 * L1 - along * along)) * (k === 2 ? side : -side);
    const o = i * 6; P[o] = hx; P[o + 1] = hy; P[o + 2] = hx + (dx * along - dy * across) / d; P[o + 3] = hy + (dy * along + dx * across) / d; P[o + 4] = fx; P[o + 5] = fy;
    SWLIFT[i] = lift;
  }
}
