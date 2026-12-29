/* ===================== combat feel: gun handling and recoil (docs/feel.md) =====================
   Everything a gun does in the soldier's hands, in both views. Nothing here changes damage, rate of fire, reload or swap times.

   How a shot runs: the firing code (updatePlayer, w2Shot, w2FireCharge, lockFire) calls gunKick(p, w) once per shot. That kicks the
   gun back, turns and lifts it, rocks the shoulders, pushes the body and the camera, opens the spread and heats the barrel.
   gunTick(p, dt) (top of updatePlayer, every step on foot or in a seat) lets it all settle on damped springs, plays the beats of a
   reload and of a swap, and writes the soldier's pose slot 'gun'. The drawing code only reads: gunBody, gunRk, gunShown, GUN.rl, GUN.low.

   gunProf(w)   the character of a gun, derived from its numbers (recoil, rate, pellets, blast, ...), so a new gun needs no entry;
                GUN_TUNE overrides single values. Everything scales with d.recoil, so a compensator or grip calms all of it.
   gunOff(p, d) the spread of the next shot. The first shot after a rest is tight, holding the trigger opens the cone. The widest cone
                is solved so that a magazine from rest (its first 15 rounds) averages exactly the old constant spread. Shotgun patterns,
                launchers and the flamethrower keep the constant one. gunSpread(p) = the half angle right now (radians), for the crosshair.
   gunTrig()    the trigger, with a short memory (gunPress, from 12-controls): a click during the last moments of a shot, a swap or a
                reload, or one that came and went between two simulation steps (hitstop), still fires.
   Reload beats sit where the recordings have their clicks (gunBeats). Once the new magazine is in (or a shell), leaving the gun keeps
   that much of the reload: w.relKeep is the share already done, and coming back finishes the rest. Never quicker than staying. */
const GUN = { p: null, world: null, w: null, // the gun in hand last step
  f: 0, fv: 0, t: 0, tv: 0, u: 0, uv: 0,     // springs: back and forth (units, + forward), turn (rad, + to his right), muzzle rise (rad)
  rl: 0, low: 0, swT: 0, swMax: 0, old: null, // 0..1 dipped for a reload; 0..1 lowered in a swap, its clock, the gun being put away
  fw: null, age: 9, run: 0, k: 0, tap: 0,    // the gun that fired last, seconds since, shots in this burst, how open the cone is 0..1, trigger memory
  relW: null, relF: 0, lockT: 0, pumpT: 0, dryT: 0, puffT: 0, mAge: 9, mRun: 0 };
const GUN_SWAP = 0.42;                               // share of a swap spent lowering the old gun
const GUN_SIDE = [0.7, -1, 0.85, -0.6, 1, -0.9, 0.55, -0.75]; // which way each shot of a burst climbs: left and right, never the same twice
/* hand-tuned characters, on top of what the numbers give (at the gun's stock recoil) */
const GUN_TUNE = {
  rifle: { back: 2.8, turn: 0.045 },
  smg: { back: 2, turn: 0.055, cside: 0.5, w: 36 },                          // buzzy, wanders sideways
  mg: { back: 3.1, turn: 0.04, share: 0.5, cside: 0.3 },                     // chugs into the shoulder
  dmr: { back: 5, turn: 0.05, rise: 0.12, w: 17 },                           // one clean crack
  shotgun: { back: 6.5, turn: 0.09, rise: 0.2, w: 15, push: 70, pump: 0.27 },
  rail: { back: 8, turn: 0.05, rise: 0.12, w: 9.5, z: 0.8, share: 0.55 },    // a long heavy shove
  rocket: { back: 5, turn: 0.07, rise: 0.12, w: 10, share: 0.8 },            // a tube on the shoulder: the man moves, not the tube
  gl: { back: 4.8, rise: 0.17, w: 15, z: 0.5 },                              // a hollow thump
  arc: { back: 1.6, turn: 0.07, w: 26, cam: 2 },
  pistol: { back: 2.2, turn: 0.05, rise: 0.12 },
  revolver: { back: 4.4, turn: 0.1, rise: 0.34, w: 13.5, z: 0.55 },          // flips up and comes down
  mpistol: { back: 1.5, turn: 0.05, rise: 0.06, q: 0.72 },
  acannon: { back: 6, rise: 0.08, w: 21, share: 0.5, push: 40, shake: 3 },
  tube: { back: 4, rise: 0.12, w: 9, share: 0.8, push: 120, shake: 6 },
  ccannon: { back: 9, rise: 0.14, w: 9, z: 0.8, share: 0.6, push: 150, shake: 7 },
  kestrel: { back: 5, rise: 0.1, w: 10, share: 0.8, push: 120 },
};
const GUN_PROF = new WeakMap(); // by def: attachments make a new def
function gunProf(w) {
  const d = w.def; let g = GUN_PROF.get(d); if (g) return g;
  const r = d.recoil || 0, base = WEAPONS[w.id] && WEAPONS[w.id].recoil || r, m = base ? r / base : 1, rate = d.rate || 0.1, auto = rate <= 0.2, side = d.side ? 2 : 1;
  const T = GUN_TUNE[w.id] || {}, hard = !!(d.backblast || d.pierce || d.lock), pick = (k, v) => (T[k] == null ? v : T[k] * m);
  g = {
    auto, back: pick('back', clamp(0.8 + 0.7 * r, 0.4, 9)), turn: pick('turn', (0.015 + 0.012 * r) * side), rise: pick('rise', (0.01 + 0.012 * r) * side),
    w: T.w || clamp(9.5 / Math.sqrt(rate), 10, 36), z: T.z || 0.62, share: T.share || (d.heavy ? 0.45 : 0.3), // spring speed (rad/s) and damping; how much of the kick the shoulders take
    push: pick('push', d.flame ? 1 : hard ? 120 : d.pellets ? 11 * r : d.blast ? 8 * r : 4 * r), // speed given to the body (units/s, gone in a tenth of a second)
    cam: pick('cam', r), cside: T.cside || (auto ? 0.36 : 0.16), punch: r >= 5 && rate >= 0.35 ? -0.0014 * r : 0, // camera: px back, share sideways, zoom
    shake: T.shake || (hard ? 5 : d.flame ? 0.5 : d.pellets ? 2.5 : 1.5), pump: T.pump || 0,
    n: 1, q: 1, s0: 1, s1: 1, beats: gunBeats(w.id, d), hot: rate * (auto ? 0.3 : 0.12),
    brass: !d.flame && !d.blast && !d.arc && !d.pierce && !d.w2 && !(d.side && d.mag <= 6), // revolvers drop their cases at the reload, pump guns when pumped
  };
  if (d.spread > 0 && !d.pellets && !d.flame && !d.blast && rate < 0.5) { // cone multiplier of shot i of a burst: s0 + (s1 - s0)(1 - q^i); s1 solved for a mean of 1 over n shots (a magazine, 15 at most)
    g.n = clamp(d.mag, 3, 15); g.q = T.q || 0.65; g.s0 = 0.5; g.s1 = g.s0 + (1 - g.s0) / (1 - (1 - Math.pow(g.q, g.n)) / (g.n * (1 - g.q)));
    const c = 1 - (1 - Math.pow(g.q, g.n)) / (g.n * (1 - g.q)); g.s1 = g.s0 + (1 - g.s0) / c; if (g.s1 > 1.6) { g.s1 = 1.6; g.s0 = (1 - 1.6 * c) / (1 - c); } // slow guns: three aimed rounds are a burst already, so the first is less special
  }
  GUN_PROF.set(d, g); return g;
}
/* the beats of a reload as [share of the reload, kind], kinds: out (old magazine away), shell, in, rack. They follow the sound: the
   recordings are stretched to end as the gun is ready (AU reload in 01a-audio), x = where the click sits in the recording */
function gunBeats(id, d) {
  const T = (WEAPONS[id] || d).reload || 1, rec = (len, lo, hi, list) => { const L = len / clamp(len / T, lo, hi) / T; return list.map(([x, k]) => [clamp(1 - L * (1 - x), 0.03, 0.97), k]); };
  if (id === 'shotgun') return [0, 1, 2, 3].map(i => [(0.12 + i * (T - 0.75) / 4) / T, 'shell']).concat([[(T - 0.3) / T, 'rack']]);
  if (id === 'gl') return [[0.08, 'out'], ...rec(1.21, 0.8, 1.25, [[0.02, 'shell'], [0.18, 'shell'], [0.72, 'rack']])];
  if (id === 'rocket') return rec(1.27, 0.8, 1.25, [[0.3, 'in'], [0.83, 'rack']]);
  if (id === 'rail') return [[0.06, 'rack'], [0.92, 'in']];
  if (id === 'arc' || id === 'flame') return rec(1.3, 0.8, 1.25, [[0.1, 'out'], [0.53, 'in'], [0.93, 'rack']]);
  if (d.side) return rec(1.27, 0.8, 1.3, [[0.45, 'out'], [0.77, 'in'], [0.87, 'rack']]);
  if (id === 'mg' || PRIMARIES.includes(id)) return rec(1.33, id === 'mg' ? 0.78 : 0.85, 1.15, [[0.08, 'out'], [0.67, 'in'], [0.87, 'rack']]);
  return [[0.05, 'out'], [0.55, 'in'], [0.85, 'rack']];
}
const GUN_W2 = { clip: [[0.4, 'in']], bolt: [[0.3, 'rack']], beam: [[0.04, 'out'], [0.9, 'in']] };
function gunBeatsNow(w) { const k = w.def.w2; return !k ? gunProf(w).beats : k === 'clip' ? GUN_W2[w.plan && w.plan[w.stage] === 'bolt' ? 'bolt' : 'clip'] : k === 'beam' ? GUN_W2.beam : []; }

/* ---------- trigger ---------- */
function gunPress() { // the fire button went down (12-controls)
  const p = G.player; if (!p || p.dead) return; const w = curWeapon(), d = w.def;
  GUN.tap = clamp(d.burst ? 0.25 : d.rate * 0.75 || 0, 0.16, 0.4);
  if (p.reloadT > GUN.tap && w.ammo === 0 && d.mag > 1 && !p.mech && !p.car && !p.emp && Math.abs(G.t - GUN.dryT) > 0.4) { GUN.dryT = G.t; AU.play('empty'); gunDry(); }
}
function gunTrig() { return (mouse.down && !mouse.consumed) || GUN.tap > 0; }
function gunWants(p) { return gunTrig() || p.burstN > 0; } // ends a sprint: a quick click and the rest of a burst count too
function gunDry() { GUN.tap = 0; GUN.f -= 0.5; GUN.t += 0.02; } // the hammer falls on nothing

/* ---------- spread ---------- */
function gunMul(w) { const g = gunProf(w); return g.s0 + (g.s1 - g.s0) * GUN.k; }
function gunOff(p, d) { const w = curWeapon(); return (Math.random() - 0.5) * d.spread * (injured('arm') ? INJ.armSpread : 1) * (w.def === d ? gunMul(w) : 1); }
function gunSpread(p) { const w = curWeapon(); return w.def.spread * 0.5 * (injured('arm') ? INJ.armSpread : 1) * gunMul(w); }

/* ---------- one shot ---------- */
function gunKick(p, w) {
  const g = gunProf(w), d = w.def, r = d.recoil || 0, ca = Math.cos(p.ang), sa = Math.sin(p.ang), n = GUN.run, side = GUN_SIDE[n % 8], first = n === 0, hurt = injured('arm');
  GUN.fw = w; GUN.age = 0; GUN.run++; if (!d.burst || p.burstN === d.burst - 1) GUN.tap = 0; // a click during a burst waits for the next one
  // the gun: straight back at once (the settling is the spring's work), climbing left and right in a burst
  GUN.f = Math.max(-g.back * 1.5, GUN.f - g.back); GUN.t += g.turn * side; GUN.u = Math.min(g.rise * 2.2, GUN.u + g.rise * (0.8 + 0.2 * Math.abs(side)));
  p.vx -= ca * g.push; p.vy -= sa * g.push;
  // the camera: the first round is the punch, the rest of a burst a steady lighter beat with a sway
  const c = g.cam * (!g.auto ? 1.1 : first ? 1.25 : 0.8); feelKick(-ca, -sa, c); feelKick(-sa * side, ca * side, c * g.cside);
  feelShake(g.auto && n > 2 ? g.shake * 0.75 : g.shake); if (g.punch) feelPunch(g.punch);
  if (g.s1 !== g.s0) GUN.k = 1 - (1 - GUN.k) * g.q;
  G.bloom = Math.min(hurt ? 20 : 14, Math.max(G.bloom, gunBloom(w)) + r * (hurt ? 1.6 : 0.9) + (hurt ? 1.5 : 0));
  w.hot = Math.min(1, (w.hot || 0) + g.hot);
  if (g.pump) GUN.pumpT = g.pump; else if (g.brass) gunBrass(p, w);
  if (w.ammo === 0 && w.mags > 0 && d.mag >= 6 && !d.flame && !d.arc && !g.pump) GUN.lockT = 0.07; // the slide locks open: a click, then the reload
}
function gunBloom(w) { return 10 * GUN.k * Math.min(1, w.def.spread / 0.06); } // crosshair px the open cone holds: a marksman rifle hardly opens
/* guns on mounts: walker, rover, machine gun nest, cannon. A steady beat, the first round harder */
function gunMount(ang, px, shake, punch) {
  if (GUN.mAge > 0.3) GUN.mRun = 0; const n = GUN.mRun++, k = n ? 0.85 : 1.35, s = GUN_SIDE[n % 8] * 0.35, ca = Math.cos(ang), sa = Math.sin(ang); GUN.mAge = 0;
  feelKick(-ca, -sa, px * k); feelKick(-sa * s, ca * s, px * k); feelShake(shake * (n > 2 ? 0.8 : 1)); if (punch) feelPunch(punch);
}

/* ---------- casings: out of the gun's own port, on his right ---------- */
const GUN_PORT = [14, 7, 37];
function gunBrass(p, w, dump) {
  const d = w.def, m = !dump && V25.on && PL25.ready && PL25.meta[sol25Gun(w)], e = m && m.eject || GUN_PORT, ca = Math.cos(p.ang), sa = Math.sin(p.ang);
  const fwd = dump ? rand(-0.6, 0.6) : d.pellets ? rand(-0.5, -0.1) : d.heavy ? rand(-0.15, 0.55) : d.side ? rand(-0.75, -0.2) : rand(-0.5, 0.3); // the belt gun throws forward, pistols back over the wrist
  const q = brass(p.x + ca * e[0] - sa * e[1], p.y + sa * e[0] + ca * e[1], p.ang + Math.PI / 2 - fwd, d.pellets ? 3.2 : d.w2 ? 3.64 : d.pen > 1 ? 3 : 2.4, d.pellets ? '#b8342a' : null);
  q.vx = q.vx * (dump ? 0.35 : 1) + p.vx * 0.6; q.vy = q.vy * (dump ? 0.35 : 1) + p.vy * 0.6; if (dump) q.vh *= 0.3;
  if (V25.on) { q.h = e[2] * V25.KZ / V25.KY; q.y += v25Lift(groundZ(p.x, p.y) + (p.z || 0)); } // starts at the port's height and lands at his feet
}

/* ---------- reloads ---------- */
function gunBeat(p, w, kind) {
  const g = gunProf(w), hv = w.def.heavy ? 1.4 : w.def.side ? 0.8 : 1, ca = Math.cos(p.ang), sa = Math.sin(p.ang);
  if (kind === 'out') {
    GUN.f -= 0.9 * hv; GUN.t += 0.09; GUN.u -= 0.05;
    if (w.def.side && w.def.mag <= 6) for (let i = w.def.mag - w.ammo; i > 0; i--) gunBrass(p, w, true); // the cylinder empties
    else if (!w.def.w2 && !w.def.blast && !w.def.pierce) { const md = decal(p.x - sa * 7 + rand(-4, 4), p.y + ca * 7 + rand(-4, 4), 3, '#25272b', 6); md.rot = p.ang + rand(-1, 1); } // the old magazine drops, with whatever was left in it
  } else if (kind === 'shell') { GUN.f += 1.1; GUN.u += 0.05; GUN.t -= 0.02; }
  else if (kind === 'in') { GUN.f += 1.2 * hv; GUN.u += 0.09; GUN.t -= 0.05; feelKick(ca, sa, 0.7 * hv); } // slapped home
  else if (w.ammo > 0 && !w.def.w2 && !w.def.pellets && w.def.mag > 1) { GUN.f += 0.7; GUN.u += 0.03; } // a round is still chambered: only a tug to seat it
  else { GUN.f -= 2.4 * hv; GUN.u += 0.04; feelKick(-ca, -sa, 0.9 * hv); } // racked
}
function gunKeep(w, f) { let k = 0; for (const [at, kind] of gunProf(w).beats) if (f >= at && (kind === 'in' || kind === 'shell')) k = at; return k; } // the share a gun keeps when it is put away at f
/* startReload asks first: pick up a reload that was cut short */
function gunResume(p, w) {
  const k = w.relKeep; if (!k) return false;
  p.reloadMax = w.def.reload * w2RelMul(p); p.reloadT = p.reloadMax * (1 - k); GUN.relW = w; GUN.relF = k; AU.play('equip'); if (G.tut) G.tut.reloaded = true; return true;
}
function gunReloadTick(p, w, dt) {
  const R = GUN.relW;
  if (R && (R !== w || p.reloadT <= 0)) { // over: finished, or left (swap, a seat)
    if (!R.def.w2) R.relKeep = R.ammo < R.def.mag && (R !== w || p.reloadT <= 0) ? gunKeep(R, GUN.relF) : 0;
    GUN.relW = null;
  }
  let want = 0;
  if (p.reloadT > 0) {
    const T = p.reloadMax || w.def.reload || 1, f = 1 - p.reloadT / T;
    if (GUN.relW !== w || f < GUN.relF) { GUN.relW = w; GUN.relF = w.relKeep || 0; } // a new one, or the next stage of an autocannon reload
    const B = gunBeatsNow(w); let seated = false;
    for (const [at, kind] of B) { if (f >= at && GUN.relF < at) gunBeat(p, w, kind); if (kind === 'in' && f >= at) seated = true; }
    GUN.relF = f; want = f * T < 0.07 || p.reloadT < 0.1 ? 0 : seated ? 0.5 : 1; // the kick settles, the gun comes down, half up once it is loaded, and is back on line as the reload ends
  } else if (w.relKeep && GUN.swT <= 0 && !p.mech && !p.car && !p.emp) { if (w.ammo >= w.def.mag || w.mags <= 0) w.relKeep = 0; else if (!w.ammo || !mouse.down) startReload(); } // finish what was left; rounds in the gun and a finger on the trigger come first
  GUN.rl += (want - GUN.rl) * (1 - Math.exp(-dt * 20)); if (!want && GUN.rl < 0.01) GUN.rl = 0;
}

/* ---------- every step ---------- */
function gunTick(p, dt) {
  const w = curWeapon(), S = GUN;
  if (S.p !== p || S.world !== G.world) { S.p = p; S.world = G.world; S.w = w; S.f = S.fv = S.t = S.tv = S.u = S.uv = S.rl = S.low = S.swT = S.run = S.k = S.tap = S.lockT = S.pumpT = S.mRun = 0; S.old = S.fw = S.relW = null; S.age = S.mAge = 9; }
  S.age += dt; S.mAge += dt; S.tap = Math.max(0, S.tap - dt);
  if (S.w !== w) { // another gun in hand, however it got there: this one goes down, the new one comes up, inside the time swapWeapon already takes
    S.old = p.weapons.includes(S.w) ? S.w : null; S.w = w; S.swT = S.swMax = p.fireT > 0 ? clamp(p.fireT, 0.08, 0.25) : 0.2; S.run = S.k = S.lockT = S.pumpT = 0;
  }
  gunReloadTick(p, w, dt);
  if (S.swT > 0) { const was = 1 - S.swT / S.swMax; S.swT = Math.max(0, S.swT - dt); const x = 1 - S.swT / S.swMax; if (was < GUN_SWAP && x >= GUN_SWAP) { S.f = S.fv = S.t = S.tv = S.uv = 0; S.u = 0.05; }
    const q = x < GUN_SWAP ? x / GUN_SWAP : (1 - x) / (1 - GUN_SWAP); S.low = q * q * (3 - 2 * q); } else { S.low = 0; S.old = null; }
  const d = w.def, g = gunProf(w);
  if (S.age > (d.gap || d.rate || 0) + 0.06) { S.run = 0; S.k = Math.max(0, S.k - dt / 0.3); } // off the trigger: the cone closes in 0.3 s
  if (S.k > 0) G.bloom = Math.max(G.bloom, gunBloom(w));
  if (S.lockT > 0 && (S.lockT -= dt) <= 0) AU.play('empty');
  if (S.pumpT > 0 && (S.pumpT -= dt) <= 0) { S.f -= 2.6; S.u += 0.05; gunBrass(p, w); } // the pump: back and home, the hull flies
  if (W2.beam && d.w2 === 'beam') { S.f -= 0.12; S.t += (Math.random() - 0.5) * 0.012; } // the beam gun trembles against him
  { // damped springs, two substeps
    const h = dt / 2, A = g.w * g.w, C = 2 * g.z * g.w;
    for (let i = 0; i < 2; i++) { S.fv -= (A * S.f + C * S.fv) * h; S.f += S.fv * h; S.tv -= (A * S.t + C * S.tv) * h; S.t += S.tv * h; S.uv -= (A * S.u + C * S.uv) * h; S.u += S.uv * h; }
    if (Math.abs(S.f) + Math.abs(S.fv) * 0.05 < 0.01) S.f = S.fv = 0; if (Math.abs(S.t) + Math.abs(S.u) + (Math.abs(S.tv) + Math.abs(S.uv)) * 0.05 < 0.0004) S.t = S.tv = S.u = S.uv = 0; // at rest
  }
  // hot barrel: smoke once the shooting stops, a dull glow after a long burst
  for (const o of p.weapons) if (o && o.hot > 0 && (o !== w || S.age > 0.3)) o.hot = Math.max(0, o.hot - dt * 0.17);
  if (w.hot > 0.35 && S.age > 0.12 && S.low === 0 && !d.flame && !p.mech && !p.car && !p.emp && p.ragT <= 0 && Math.random() < dt * 15 * w.hot) gunSmoke(p, w);
  const P = poseSlot(p, 'gun'); P.gf = S.f - 5 * S.low; P.gr = V25.on ? 0 : S.t + S.u * 0.35; P.r = V25.on ? 0 : S.t * g.share * 0.8; // 2.5D has 32 baked headings: small turns are gun25's
}
function gunSmoke(p, w) {
  const a = 0.13 + 0.17 * w.hot;
  if (V25.on && fx25On()) { const m = pl25Muzzle(p), s = fx25Puff(m.x, m.y, m.z, rand(-6, 6), rand(-6, 6), rand(16, 30), 1, 1.6, 9, 190, 190, 190, a); s.drag = 1.2; s.wind = 1; s.fout = 0.2; return; }
  const n = SOL2.man && SOL2.man.guns[sol2Gun(w)], L = n ? n.muzzle[0] * SOL2.k : 30, s = n ? n.muzzle[1] * SOL2.k : 7, ca = Math.cos(p.ang), sa = Math.sin(p.ang);
  const q = part(p.x + ca * L - sa * s, p.y + sa * L + ca * s + v25Lift(groundZ(p.x, p.y) + 36), rand(-10, 10), -rand(10, 30), 0.9, 3, 'rgba(190,190,190,' + a.toFixed(2) + ')', 0.95, 8); q.kind = 3;
}

/* ---------- what the drawing code reads ---------- */
function gunShown(p) { const S = GUN; return p === S.p && S.old && S.swT > 0 && 1 - S.swT / S.swMax < GUN_SWAP ? S.old : curWeapon(); } // the first part of a swap still shows the old gun
function gunRk(p, w) { return GUN.p === p && GUN.fw === w ? clamp(1 - GUN.age / 0.06, 0, 1) : 0; } // 1 on the shot, 0 after 0.06 s: the muzzle flash. Only a shot sets it, not every wait on the trigger
function gunBody(p, w) { return GUN.p === p ? -GUN.f * gunProf(w).share : 0; } // how far the shoulders are pushed back
/* the glowing end of a hot barrel; mx, my = the muzzle, ux, uy = the way the barrel points, in the caller's frame, L = its glowing length */
function gunHot(w, mx, my, ux, uy, L, wd) {
  const k = clamp(((w.hot || 0) - 0.5) / 0.5, 0, 1); if (k <= 0 || w.def.w2) return;
  const g = ctx.createLinearGradient(mx, my, mx - ux * L, my - uy * L), go = ctx.globalCompositeOperation, a = 0.55 * k * k;
  g.addColorStop(0, 'rgba(255,120,50,' + a + ')'); g.addColorStop(0.4, 'rgba(230,60,20,' + a * 0.6 + ')'); g.addColorStop(1, 'rgba(180,30,10,0)');
  ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = g; ctx.lineWidth = wd; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - ux * L, my - uy * L); ctx.stroke(); ctx.globalCompositeOperation = go;
}
/* 2.5D: the gun's cell for heading i (angle a), hands at height bob. The baked headings are 11 degrees apart, so the few degrees of
   recoil turn the drawn cell about his hands instead: the screen angle that a turn t and a rise u make of a barrel pointing along a */
function gun25(p, w, name, i, a, pgf, pgr, bob) {
  const S = GUN, ca = Math.cos(a), sa = Math.sin(a), gi = (i + Math.round(S.rl * 1.6 + S.low * 2) + pgr + 64) % 32, dz = bob - S.rl * 3 - S.low * 8, b = pgf - gunBody(p, w);
  const rot = (V25.KY * S.t - ca * V25.KZ * S.u) / (ca * ca + sa * sa * V25.KY * V25.KY), px = ca * 10 - sa * 5, py = (sa * 10 + ca * 5) * V25.KY - (36 + dz + PL25.z) * V25.KZ, z0 = dz + S.u * 14 * Math.abs(sa); // pointing up or down the screen a rise can't turn: it lifts
  ctx.save(); if (Math.abs(rot) > 0.002) { ctx.translate(px, py); ctx.rotate(clamp(rot, -0.4, 0.4)); ctx.translate(-px, -py); }
  pl25Cell(name, gi, ca * b, sa * b, z0);
  const m = w.hot > 0.5 && PL25.meta[name]; if (m && m.muzzle && S.low === 0) { const h = gi / 32 * TAU, c = Math.cos(h), s = Math.sin(h), M = m.muzzle, y = s * V25.KY; gunHot(w, c * M[0] - s * M[1] + ca * b, (s * M[0] + c * M[1] + sa * b) * V25.KY - (M[2] + z0 + PL25.z) * V25.KZ, c, y, w.def.side ? 7 : 13, 2.4); }
  ctx.restore();
}
