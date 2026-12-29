/* Swarm units: layout of the baked creature atlases, the leg rigs and the gait (AAA pass). Painting is in 07e-paint-bugs.js.
   SWL is written by the baker (node tools/bake/swarm-run.mjs rewrites the block between the markers): per type the front layer `f`
   (head + thorax + weapons), the rear layer `r` (abdomen), `x` (glow rows on top, ground-shadow rows below) and `d` (corpse); each is
   { c: cell px, w: cell span in hitbox radii, x: cell centre along the body axis in radii }. */
const SWL = /*SWL<*/{"angles":32,"types":{"skitter":{"r":{"c":144,"w":2.342,"x":-0.821},"f":{"c":176,"w":2.8761,"x":0.55},"x":{"c":88,"w":5.4206,"x":-0.175,"rows":4},"d":{"c":224,"w":4.7618,"x":-0.1345},"r0":11,"rig":{"legs":"a","hx":[0.46,0.2,-0.06],"hy":0.2,"fx":[1.1,0.2,-0.8],"fy":[1,1.34,1.06],"l1":0.74,"l2":0.9,"A":0.4,"duty":0.55,"wk":1.5,"piv":0.1,"sway":0.075,"br":0.012}},"hunter":{"r":{"c":128,"w":2.3507,"x":-0.969},"f":{"c":128,"w":2.3631,"x":0.933},"x":{"c":88,"w":6.1704,"x":-0.036,"rows":4},"d":{"c":224,"w":5.4649,"x":-0.0006},"r0":9,"rig":{"legs":"a","hx":[0.5,0.22,-0.08],"hy":0.13,"fx":[0.95,0.1,-1.3],"fy":[0.95,1.3,1.15],"l1":0.8,"l2":1,"lm":[0.9,1,1.35],"A":0.5,"duty":0.5,"wk":1.35,"piv":0,"sway":0.09,"br":0.012,"wag":0.05}},"spitter":{"r":{"c":176,"w":2.0595,"x":-0.885},"f":{"c":176,"w":2.0389,"x":0.5506},"x":{"c":136,"w":6.2351,"x":-0.125,"rows":4},"d":{"c":288,"w":4.5605,"x":-0.1256},"r0":15,"rig":{"legs":"a","hx":[0.42,0.14,-0.14],"hy":0.3,"fx":[0.95,0.12,-0.8],"fy":[1.08,1.36,1.12],"l1":0.74,"l2":0.88,"A":0.36,"duty":0.6,"wk":1.9,"piv":-0.05,"sway":0.05,"br":0.03,"brf":2}},"spewer":{"r":{"c":240,"w":2.346,"x":-0.79},"f":{"c":176,"w":1.7353,"x":0.7004},"x":{"c":168,"w":6.434,"x":-0.134,"rows":4},"d":{"c":368,"w":4.872,"x":-0.0414},"r0":20,"rig":{"legs":"b","hx":[0.6,0.3,0],"hy":0.32,"fx":[1.1,0.3,-0.5],"fy":[1.1,1.5,1.35],"l1":0.78,"l2":0.9,"A":0.3,"duty":0.65,"wk":0.85,"piv":0.1,"sway":0.035,"br":0.035,"brf":1.7}},"brute":{"r":{"c":248,"w":2.3438,"x":-0.7},"f":{"c":336,"w":3.1883,"x":0.7514},"x":{"c":168,"w":6.267,"x":0.2,"rows":4},"d":{"c":400,"w":5.0802,"x":0.2297},"r0":26,"rig":{"legs":"b","hx":[0.6,0.12,-0.36],"hy":0.42,"fx":[1.2,0.12,-1],"fy":[1.3,1.58,1.34],"l1":0.82,"l2":0.98,"A":0.38,"duty":0.65,"wk":1.1,"piv":-0.12,"sway":0.03,"br":0.01}},"charger":{"r":{"c":200,"w":1.77,"x":-0.885},"f":{"c":352,"w":3.1406,"x":0.65},"x":{"c":184,"w":6.2948,"x":0.05,"rows":4},"d":{"c":424,"w":5.0094,"x":0.0863},"r0":28,"rig":{"legs":"b","hx":[0.45,0.02,-0.45],"hy":0.38,"fx":[1.1,0.02,-1.15],"fy":[1.22,1.46,1.22],"l1":0.8,"l2":0.98,"A":0.42,"duty":0.6,"wk":1.05,"piv":-0.2,"sway":0.03,"br":0.01}},"titan":{"r":{"c":312,"w":1.9815,"x":-0.735},"f":{"c":432,"w":2.7425,"x":0.802},"x":{"c":296,"w":7.4427,"x":0.175,"rows":4},"d":{"c":520,"w":5.5001,"x":0.1881},"r0":60,"rig":{"legs":"c","hx":[0.6,0.1,-0.42],"hy":0.42,"fx":[1.65,0.15,-1.6],"fy":[1.7,2.15,1.8],"l1":1.25,"l2":1.6,"A":0.5,"duty":0.7,"wk":1,"piv":-0.05,"sway":0.02,"br":0.012,"mouth":1.42}},"flyer":{"r":{"c":136,"w":2.1334,"x":-0.9493},"f":{"c":112,"w":1.8345,"x":0.679},"x":{"c":88,"w":5.6802,"x":-0.214,"rows":4},"d":{"c":216,"w":4.6822,"x":-0.1735},"r0":11,"rig":{"legs":"a","hx":[0.4,0.2,0],"hy":0.16,"fx":[0.8,0.2,-0.5],"fy":[0.8,1,0.85],"l1":0.55,"l2":0.7,"A":0.3,"duty":0.5,"wk":1.2,"piv":0,"sway":0.05,"br":0.015,"wag":0.06}},"burrower":{"r":{"c":184,"w":2.08,"x":-0.794},"f":{"c":256,"w":2.9218,"x":0.605},"x":{"c":136,"w":6.0522,"x":-0.109,"rows":4},"d":{"c":320,"w":4.9719,"x":-0.0549},"r0":17,"rig":{"legs":"b","hx":[0.2,-0.1,-0.4],"hy":0.36,"fx":[0.45,-0.1,-0.75],"fy":[1,1.12,0.98],"l1":0.5,"l2":0.62,"A":0.28,"duty":0.6,"wk":1,"piv":0.1,"sway":0.06,"br":0.02,"wag":0.05}}},"legs":{"a":{"c":96,"w":1.3},"b":{"c":128,"w":1.3},"c":{"c":256,"w":1.3}}}/*>SWL*/;
/* Rigs, in hitbox radii: legs = atlas set, hx/hy hips (front, mid, hind), fx/fy feet at rest, l1/l2 femur and tibia (as seen from above),
   A stride half-length, duty = share of the cycle a foot is planted, wk = leg thickness, piv = waist (the layers hinge here),
   sway = yaw of the body over planted feet, br = breathing. Feet are planted: a foot in stance moves back exactly as fast as the body
   moves forward (swGait advances the cycle by distance covered, not by time). */
const SWT = {}; for (const t in SWL.types) if (SWL.types[t].rig) SWT[t] = SWL.types[t].rig; // rigs come from the baker (tools/bake/swarm-models.js)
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
function swPose(T, R, cyc, swayY, mode, curl) { // curl 0..1: the legs of something dying draw in (04n-kills)
  const P = SWP, LM = T.lm;
  for (let i = 0; i < 6; i++) {
    const k = i >> 1, side = i & 1 ? 1 : -1;
    const lm = LM ? LM[k] : 1, L1 = T.l1 * R * lm, L2 = T.l2 * R * lm, dm = (L1 + L2) * 0.985;
    let c = cyc + ((k === 1) === (side > 0) ? 0 : 0.5); c -= Math.floor(c);
    let off, lift = 0;
    if (c < T.duty) off = 1 - 2 * c / T.duty;
    else { const v = (c - T.duty) / (1 - T.duty); off = -1 + 2 * v * v * (3 - 2 * v); lift = Math.sin(v * Math.PI); }
    const hx = T.hx[k] * R, hy = side * T.hy * R + swayY;
    let fx = (T.fx[k] + off * T.A) * R, fy = side * T.fy[k] * R * (1 - 0.16 * lift);
    if (mode === 1) { fx = (T.hx[k] - 0.45 - k * 0.12) * R; fy = side * (T.hy + 0.34) * R; lift = 0.5; }
    else if (mode === 2) { fx = (T.fx[k] - 0.75 - k * 0.15) * R; fy = side * T.fy[k] * R * 0.62; lift = 1; }
    if (curl > 0) { fx = lerp(fx, hx + (0.1 - k * 0.1) * R, curl * 0.75); fy = lerp(fy, hy + side * 0.3 * R, curl * 0.75); }
    let dx = fx - hx, dy = fy - hy, d = Math.hypot(dx, dy) || 1;
    if (d > dm) { fx = hx + dx / d * dm; fy = hy + dy / d * dm; dx = fx - hx; dy = fy - hy; d = dm; }
    const along = clamp((L1 * L1 + d * d - L2 * L2) / (2 * d), -L1, L1), across = Math.sqrt(Math.max(0, L1 * L1 - along * along)) * (k === 2 ? side : -side);
    const o = i * 6; P[o] = hx; P[o + 1] = hy; P[o + 2] = hx + (dx * along - dy * across) / d; P[o + 3] = hy + (dy * along + dx * across) / d; P[o + 4] = fx; P[o + 5] = fy;
    SWLIFT[i] = lift;
  }
}
