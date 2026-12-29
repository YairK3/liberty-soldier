/* ===================== combat feel: the shared layer =====================
   Everything that makes a hit, a shot or a step felt goes through here, in both views (docs/feel.md says who uses what).
     feelStop(sec)              hitstop: the game holds its breath, then eases back. Longest wins; a budget keeps automatic fire from turning into slow motion
     feelSlow(sec, rate)        a rare slow beat (09c-camfeel): sec real seconds at about rate of normal speed. At most one every 8 s, true when it plays
     feelKick(ux, uy, px)       shoves the picture px screen pixels along a world direction (springs back)
     feelShake(amt, x, y)       shake, fading with distance from the soldier when a world point is given
     feelPunch(k)               zoom pop: +0.03 = 3% in, negative = out (springs back)
     feelPose(p)                the soldier's drawn offset: the sum of the pose slots below, one per system, so none overwrites another
   The accessibility sliders (SAVE.acc: shake, kick, stop) scale all of it here, so callers never check them. */
const FEEL = { stopT: -9, stopSum: 0, z: 0, zv: 0 };
const FEEL_STOP = { max: 0.14, back: 0.1 }; // seconds of hitstop in store, and how much of it comes back per second: a long burst or a massacre is slowed by a few percent, a single hit gets all of its beat
function feelStop(sec) {
  if (!SAVE.acc.stop || !(sec > 0)) return;
  const dt = G.t - FEEL.stopT; FEEL.stopSum = dt < 0 ? 0 : Math.max(0, FEEL.stopSum - dt * FEEL_STOP.back); FEEL.stopT = G.t;
  const left = sec > FEEL_STOP.max ? sec : FEEL_STOP.max - FEEL.stopSum, s = Math.min(sec, left), add = s - Math.max(0, G.stop || 0);
  if (add <= 0 || s < Math.min(sec, 0.012)) return; // what is left is too short to be felt
  FEEL.stopSum = Math.min(FEEL_STOP.max, FEEL.stopSum + add); G.stop = s;
}
function feelKick(ux, uy, px) { G.kick.x = clamp(G.kick.x + ux * px, -16, 16); G.kick.y = clamp(G.kick.y + uy * px * V25.KY, -16, 16); }
function feelShake(amt, x, y) {
  const p = G.player; if (x != null && p) amt *= clamp(1.2 - Math.hypot(p.x - x, p.y - y) / 800, 0, 1);
  G.shake = Math.max(G.shake, amt);
}
function feelPunch(k) { FEEL.zv = clamp(FEEL.zv + k * SAVE.acc.kick * 40, -4, 4); }
function feelZoom(dt) { // from updateZoom, once per drawn frame, on real time: the factor on SCALE
  const w = 15, e = Math.exp(-w * dt), q = FEEL.zv + w * FEEL.z; // critically damped, closed form
  FEEL.z = (FEEL.z + q * dt) * e; FEEL.zv = (FEEL.zv - w * q * dt) * e;
  return clamp(1 + FEEL.z, 0.9, 1.12) * camStep(dt); // 09c: the push in on death
}
/* pose slots. f = forward along the aim, s = to his right, z = up (world units); r = turn of the upper body (rad); gf, gr = the
   gun alone: forward and turn; sx, sy = squash along and across the aim (top-down only, 1 = none). Owners write their own slot in
   the simulation step and bring it back to rest themselves. */
const POSE_KEYS = ['f', 's', 'z', 'r', 'gf', 'gr'];
const POSE = { f: 0, s: 0, z: 0, r: 0, gf: 0, gr: 0, sx: 1, sy: 1 };
function poseSlot(p, name) { const all = p.poses || (p.poses = {}); return all[name] || (all[name] = { f: 0, s: 0, z: 0, r: 0, gf: 0, gr: 0, sx: 1, sy: 1 }); }
function feelPose(p) {
  const o = POSE; for (const k of POSE_KEYS) o[k] = 0; o.sx = o.sy = 1;
  if (p.poses) for (const n in p.poses) { const q = p.poses[n]; for (const k of POSE_KEYS) o[k] += q[k]; o.sx *= q.sx; o.sy *= q.sy; }
  return o; // shared object: read it at once
}
