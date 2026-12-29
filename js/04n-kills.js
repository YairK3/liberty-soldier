/* ===================== combat feel: kills and deaths (docs/feel.md) =====================
   Looks and timing only: what dies, when, for how much and in which order is decided by damageAlien (04-entities) and never here.
   1. killKind() reads HOW it died from the blow:
        drop   a shot in its stride: the run carries on while the legs fold     spray  automatic fire over several hits: shudders, sags, goes down
        snap   weak spot, ambush, knife: straight down at once                  back   shotgun close up, fists, railgun: off its feet, away from the blow
        burn   stumbles on, curls up    gas  shivers and sinks                  blast  thrown (04k gives the flight where there are heights)
        crush  pods, feet, wheels: pressed flat                                 gib    far more than it could take: comes apart into its own art
        heavy  brutes, chargers, spewers, titans, Assessors, Levies: rocks, leaks, buckles, comes down with a thump (killLand)
        fall   something shot out of the air in the flat view
      Someone who knows better sets KILL.force = 'snap' (or any kind) right before damageAlien; it is used once.
   2. The dying beat: the corpse decal exists at once, as always. While decal.dg is set (0.1-0.3 s, heavies up to 1.4 s) drawCorpse shows the
      living art instead, posed by killPose through a.dk (read by bugJolt and by the draw functions), and the corpse comes up under it.
      A dead alien object is only kept for that long. Drawing never touches the simulation; G.t is the only clock.
   3. Pieces (KILL.P): a gibbed bug's head, abdomen and legs, cut from its living atlases, thrown, then lying about for KILL.pieceT.
   4. The reward: killBeat (hitstop and tick by how many died together), and one cue when the last enemy of a fight is down (killStep).
   Crowds: 32 beats, 84 pieces and 6 gibs per 0.2 s (3 from blasts) at most; whatever is over the limit is simply a corpse. No allocation after start-up. */
const KILL = { force: null, reg: false, G: [], P: [], pi: 0, n: 0, dust: 0, world: null,
  beatT: -9, beatN: 0, chime: 0, gibT: -9, gibN: 0, fight: 0, fightT: -9, corpseT: 0,
  max: 32, pieces: 84, pieceT: 9 };
for (let i = 0; i < KILL.max; i++) KILL.G.push({ a: null, d: null, k: '', t0: 0, T: 0, ang: 0, ux: 0, uy: 0, sv: 1, h: 0, leak: 0, R: 0, x: 0, y: 0 });
for (let i = 0; i < KILL.pieces; i++) KILL.P.push({ on: false, t0: 0, type: '', part: 0, R: 0, x: 0, y: 0, z: 0, az: 0, vx: 0, vy: 0, vz: 0, ang: 0, sp: 0, tp: 0, rest: false, L: 0, T: 1 });
const KILL_T = { drop: 0.2, spray: 0.3, snap: 0.13, back: 0.17, blast: 0.1, burn: 0.55, gas: 0.45, fall: 0.4 };
const KILL_HEAVY = { spewer: 0.6, levy: 0.65, brute: 0.75, charger: 0.75, assessor: 0.8, titan: 1.4 };
/* the pose of a dying unit. x, y, r, sx, sy as in bugJolt (07-art); z, f, s stay 0 (04n-hits owns them). Own fields: dz = the 2.5D body lowered
   onto its feet (units of R), fu = head up, air = legs trail, curl = legs drawn in (top-down), lean = the whole figure tips over (2.5D) */
const KP = { x: 0, y: 0, z: 0, r: 0, sx: 1, sy: 1, f: 0, s: 0, dz: 0, fu: 0, air: 0, curl: 0, lean: 0 };
function killHeavy(a) { return tdHeavy(a) || a.type === 'spewer'; }
/* dmg as it was taken off (a.hp is already below 0 by the rest), kind as damageAlien returns it */
function killKind(a, dmg, kx, ky, quiet, pen, kind) {
  const f = KILL.force; KILL.force = null; if (f) return f;
  const k = Math.hypot(kx, ky), over = -a.hp / a.max, p = G.player;
  if (G.tdQuiet) return 'snap';
  if (killHeavy(a)) return 'heavy';
  if (a.d.fly) return 'fall';
  if (quiet) return a.air ? 'drop' : k ? 'crush' : a.slow > 0 && !(a.burn > 0) ? 'gas' : 'burn';
  if (!k || (Math.abs(k - 900) < 0.5 && pen >= 3)) return over > 1.3 && killGibs(a) && (!k || KILL.gibN % 2 === 0) ? 'gib' : 'blast'; // explode(): knock 900, or none at its very centre. Every second one flies whole
  if (pen == null) return a.burn > 0 || (k > 340 && k < 480) ? 'burn' : 'crush'; // flames push with their own speed (WEAPONS.flame)
  const w = !G.ally && p.weapons && p.weapons[p.cur], near = d2(a.x, a.y, p.x, p.y);
  if (w && w.def.pellets && near < 200 * 200) return near < 85 * 85 && a.r < 16 && Math.random() < 0.4 && killGibs(a) ? 'gib' : 'back';
  if (over > 2.5 && killGibs(a)) return 'gib';
  if (pen >= 4 || k === MELEE.fists.knock) return 'back';
  if (kind === 'crit' || k < 200) return 'snap';
  return dmg < a.max * 0.3 ? 'spray' : 'drop';
}
/* can it come apart now? Only Swarm with separate head and abdomen art, and only a few at a time: a carpet of legs says less than one */
function killGibs(a) {
  if (a.d.mach || a.d.coda || a.air || !(a.r < 19) || !killArt(a.type)) return false;
  if (G.t - KILL.gibT > 0.2 || G.t < KILL.gibT) { KILL.gibT = G.t; KILL.gibN = 0; }
  return ++KILL.gibN <= 6;
}
function killArt(t) { if (P25.on) { const L = SWL25.types[t]; return !!(L && L.r && L.f && L.rig && sw25Ok(t)); } const L = SWL.types[t]; return !!(L && L.r && L.f && swOk(t)); }
/* the body of something that just died, from damageAlien and machDeath: makes the corpse decal and starts the beat. Returns the kind */
function killBody(a, dmg, kx, ky, quiet, pen, kind) {
  const k = killKind(a, dmg, kx, ky, quiet, pen, kind), l = Math.hypot(kx, ky) || 1, ux = kx / l, uy = ky / l;
  KILL.n++;
  if (k === 'gib') { killGib(a, ux, uy, kx || ky ? 1 : 0); return k; }
  const d = decal(a.x, a.y, a.r, '', 3), m = k === 'drop' ? 0.45 : k === 'spray' ? 0.3 : k === 'snap' ? 0.25 : k === 'back' ? 1.15 : 1; // how much of the blow the body takes along
  d.type = a.boss ? cantorSkin(a) : a.type; if (a.vr) d.r = a.vr; d.rot = a.ang; d.big = !!a.big; corpseKick(d, a, kx * m, ky * m);
  if (k === 'crush') { d.flat = true; killPuff(a.x, a.y, a.r, 2, 60); }
  if (k !== 'crush' && k !== 'blast' && k !== 'fall') killStride(a, d, k === 'burn' ? 1.3 : k === 'back' || k === 'snap' ? 0 : 1);
  killGhost(a, d, k, ux, uy);
  if (k === 'heavy' && a.d.mach && !d.dg) blastFx(a.x, a.y, a.big ? 90 : 46); // no beat to wait for: its core goes now
  return k;
}
/* it was running: the body keeps going the way it was headed. a.vx already holds the shove of this very shot, so only the part along its facing counts */
function killStride(a, d, m) {
  const c = Math.cos(a.ang), s = Math.sin(a.ang), v = clamp(a.vx * c + a.vy * s, 0, a.d.speed) * m; if (v < 15) return;
  if (G.world.h25) { const b = B25.live[B25.live.length - 1]; if (b && b.d === d && b.gr) { b.vx += c * v; b.vy += s * v; } }
  else { d.vx += c * v; d.vy += s * v; }
}
function killGhost(a, d, k, ux, uy) {
  if (k === 'crush' || a.emerge > 0 || a.under || a.air) return; // still in the ground, or already tumbling
  if (G.world.h25 && (a.d.fly || (a.z || 0) > 4)) return;       // falls as a body of its own (04k)
  let q = null, busy = 0; for (const o of KILL.G) if (o.a) busy++; else if (!q) q = o;
  if (!q) return;
  q.a = a; q.d = d; q.k = k; q.t0 = G.t; q.T = k === 'heavy' ? (KILL_HEAVY[a.type] || 0.7) * (a.big ? 1.4 : 1) : KILL_T[k] * rand(0.88, 1.15) * (busy > 14 ? 0.7 : 1) * (a.d.mach ? 1.25 : 1);
  q.ang = a.ang; q.ux = ux; q.uy = uy; q.sv = Math.random() < 0.5 ? -1 : 1; q.h = a.h || 0; q.leak = 0.1; q.R = a.r; d.dg = q;
}
/* ---------- the pose ---------- */
/* fills KP and puts the dead unit where its corpse is, q at age t. One easing for the fold, the character comes from what is laid over it */
function killPose(q, t) {
  const a = q.a, d = q.d, e = clamp(t / q.T, 0, 1), P = KP, R = q.R, f = killSlide(d), s = q.sv;
  P.x = P.y = P.r = P.fu = P.air = P.lean = P.curl = 0; let fold = e * e * (3 - 2 * e);
  switch (q.k) {
    case 'drop': P.fu = -0.16 * Math.sin(e * 3); P.r = s * 0.22 * e; break; // nose first
    case 'snap': fold = 1 - (1 - e) ** 3; { const j = Math.sin(Math.min(1, e * 1.6) * Math.PI) * 0.3 * R; P.x = q.ux * j; P.y = q.uy * j; } P.fu = 0.2 * (1 - e); P.r = s * 0.3 * fold; break;
    case 'spray': { const j = Math.sin(t * 95) * 0.09 * R * (1 - e); P.x = -q.uy * j; P.y = q.ux * j; fold = 0.35 * Math.min(1, e * 4) + 0.65 * clamp((e - 0.45) / 0.55, 0, 1) ** 2; P.r = s * 0.12 * Math.sin(t * 60) * (1 - e); break; }
    case 'back': case 'blast': P.air = 1; P.fu = 0.22 * (1 - e); fold = e < 0.6 ? -0.9 * Math.sin(e / 0.6 * Math.PI) : (e - 0.6) / 0.4; P.r = s * 0.5 * e; break;
    case 'burn': { const w = Math.sin(t * 24) * (1 - e * 0.7); P.r = 0.28 * w; P.x = -Math.sin(q.ang) * w * 0.12 * R; P.y = Math.cos(q.ang) * w * 0.12 * R; fold = clamp((e - 0.35) / 0.65, 0, 1) ** 1.5 + 0.12 * Math.abs(w) * (1 - e); break; }
    case 'gas': { const w = Math.sin(t * 70) * 0.05 * R * (1 - e); P.x = w; P.y = -w; P.fu = -0.1 * e; break; }
    case 'heavy': { // rocks back from the blow, stands a moment, buckles at the front, goes over
      const g = clamp((e - 0.42) / 0.58, 0, 1), w = Math.sin(t * 13) * Math.exp(-t * 3.2) * 0.16 * R; P.x = q.ux * w + Math.sin(t * 61) * 0.012 * R * (1 - g); P.y = q.uy * w;
      fold = 0.12 * Math.sin(Math.min(1, e / 0.42) * Math.PI) + (g < 0.55 ? 0.45 * (g / 0.55) ** 2 : 0.45 + 0.55 * ((g - 0.55) / 0.45) ** 2);
      P.fu = 0.14 * (1 - g) * Math.sin(Math.min(1, e / 0.42) * Math.PI) - 0.13 * g; P.r = s * 0.2 * g * g; P.lean = s * g * g * (a.d.mach ? 0.42 : 0.13); break; }
  }
  if (a.d.mach && q.k !== 'heavy') P.lean = s * fold * 0.9; // a machine on two legs goes over like a post
  P.curl = clamp(fold, 0, 1); P.dz = -fold * killHip(a);
  const sq = 1 - 0.1 * P.curl + 0.12 * Math.max(0, -fold); P.sx = sq + 0.02; P.sy = sq - 0.02; // seen from above: closer to the ground is smaller
  a.x = d.x + d.vx * f; a.y = d.y + d.vy * f; a.z = d.z || 0; a.ang = d.rot + d.spin * f + (a.d.mach ? 0.25 : 0.4) * P.curl; // turns into the angle the corpse is drawn at
  a.state = a.stun = a.stag = a.bite = a.lunge = a.fireT = a.calling = a.emerge = 0; a.vx = a.vy = 0; a.flash = Math.max(0, 0.07 - t); a.jolt = 0;
  if (q.k === 'fall') { a.h = q.h * (1 - e * e); a.ang = q.ang + s * t * 9; if (!a.d.mach) P.sx = P.sy = 1 - 0.35 * e * e; } // its wings fold up on the way down: the corpse has none
  if (V25.on) { P.r = 0; P.sx = P.sy = 1; }
  a.dk = P; return e;
}
function killHip(a) { if (a.d.mach) return 0.55; const T = V25.on && P25.on && sw25Rig(a.type); return T ? T.hz[0] * 0.8 : 0.4; }
function killSlide(d) { return d.body ? 0 : (1 - Math.exp(-9 * Math.min(G.t - d.s0, 1))) / 9; } // how far along its shove a corpse in the flat view is
/* ---------- drawing ---------- */
function killIn(q) { return G.t - q.t0 < 0.02 && G.aliens.includes(q.a); } // killed after the aliens moved: the living loop still draws it for this frame
/* from drawCorpse: true = the dying unit was drawn instead of (or over) its corpse */
function killDraw(d) {
  const q = d.dg; if (!q) return killFlat(d); if (q.d !== d || !q.a) { d.dg = null; return false; }
  if (killIn(q)) return true;
  const t = G.t - q.t0; if (t >= q.T || t < 0) return false;
  const fall = q.k === 'fall' ? 0.86 : 0.68, fade = clamp((t / q.T - fall) / (1 - fall), 0, 1), ga = ctx.globalAlpha;
  if (fade > 0) { d.dg = null; drawCorpse(d); d.dg = q; } // the corpse is smaller and lies under it
  killPose(q, t); const a = q.a, P = KP;
  ctx.globalAlpha = ga * (1 - fade * fade);
  if (V25.on) {
    if (P.lean) { ctx.save(); ctx.translate(a.x, a.y + v25Lift(v25Z(a))); ctx.scale(1, 1 / V25.KY); ctx.rotate(P.lean); ctx.scale(1, V25.KY); ctx.translate(-a.x, -a.y - v25Lift(v25Z(a))); }
    const pick = a.d.sp && a.d.mach && a.d.sp.pick25 && a.d.sp.pick25(a); // special machines draw themselves (04n-specials)
    if (pick) pick(a); else if (a.d.mach) { if (!(ti25Has(a.type) && pl25Hook(ti25Unit, a))) killFlatArt(a, P); } else if (!sw25Hook(killLive25, a, v25Z(a))) killFlatArt(a, P);
    if (P.lean) ctx.restore();
  } else killFlatArt(a, P);
  ctx.globalAlpha = ga; a.dk = null; return true;
}
function killLive25(g, a) { return sw25Draw(g, a, KP); }
function killFlatArt(a, P) {
  if (a.d.mach || a.d.fly) { // drawn whole, turned and shrunk about its middle
    ctx.save(); ctx.translate(a.x + P.x, a.y + P.y); ctx.rotate(P.r); ctx.scale(P.sx, P.sx); ctx.translate(-a.x, -a.y);
    if (a.d.sp && a.d.sp.draw && a.d.sp.draw(a)) ; else if (a.d.mach) drawMachine(a); else { drawFlyerShadow(a); drawFlyer(a); } ctx.restore(); return;
  }
  if (a.d.sp && a.d.sp.draw && a.d.sp.draw(a)) return; // reads the pose through bugJolt
  if (!swarmAlien(a, P)) drawAlienProc(a, P);
}
/* a crushed body: the corpse pressed flat and wide for as long as it lies there */
function killFlat(d) {
  if (!d.flat || d.z > 1) return false;
  d.flat = false; ctx.save(); const y = d.y + (V25.on ? v25Lift(v25Z(d)) : 0); ctx.translate(d.x, y);
  if (V25.on) ctx.scale(1.16, 0.74); else { ctx.rotate(d.rot); ctx.scale(1.14, 1.2); ctx.rotate(-d.rot); } ctx.translate(-d.x, -y);
  drawCorpse(d); ctx.restore(); d.flat = true; return true;
}
/* 2.5D: the ground shadows of dying Swarm, before anything that stands (from drawCorpses25; machines do theirs in the queue's shadow pass) */
function killShade25(vis) {
  for (const q of KILL.G) { if (!q.a || q.a.d.mach || q.d.dg !== q || G.t - q.t0 >= q.T || !vis(q.d.x, q.d.y, q.R * 4) || killIn(q)) continue;
    killPose(q, G.t - q.t0); const ga = ctx.globalAlpha; ctx.globalAlpha = ga * (1 - 0.7 * clamp(((G.t - q.t0) / q.T - 0.6) / 0.4, 0, 1)); sw25Hook(killShadeOne, q.a, groundZ(q.a.x, q.a.y)); ctx.globalAlpha = ga; q.a.dk = null; }
}
function killShadeOne(g, a) { return sw25Draw(g, a, KP, true); }
/* 2.5D depth queue: what stands or flies among the soldiers and bugs. In the machines' shadow pass (pl25Shadows) only a machine has something to lay */
function drawKill25(d) {
  const q = d.dg; if (!PL25.shade) { if (!killDraw(d)) drawCorpse(d); return; }
  if (!q || !q.a || !q.a.d.mach || killIn(q) || G.t - q.t0 >= q.T) return;
  const pick = q.a.d.sp && q.a.d.sp.pick25 && q.a.d.sp.pick25(q.a); if (!pick && !ti25Has(q.a.type)) return;
  killPose(q, G.t - q.t0); const ga = ctx.globalAlpha; ctx.globalAlpha = ga * (1 - 0.8 * KP.curl); if (pick) pick(q.a); else pl25Hook(ti25Unit, q.a); ctx.globalAlpha = ga; q.a.dk = null;
}
/* ---------- the step ---------- */
function killStep(dt) { // from updateEffects
  KILL.force = null; // meant for something that lived through it
  if (KILL.world !== G.world) killReset();
  for (const q of KILL.G) {
    if (!q.a) continue; const t = G.t - q.t0;
    if (q.d.dg !== q || !q.d.on) { q.a = q.d = null; continue; } // its decal was reused or cleared
    if (q.k === 'heavy' || q.k === 'burn' || q.a.d.mach) killLeak(q, t, dt);
    if (t >= q.T) { const a = q.a, d = q.d; q.a = q.d = null; d.dg = null; a.dk = null; killLand(a, d, q); }
  }
  killPiecesStep(dt);
  if (KILL.chime > 0 && (KILL.chime -= dt) <= 0) { if (KILL.beatN >= 3) AU.play('killtick', Math.min(10, 4 + KILL.beatN)); KILL.beatN = 0; } // a second, higher tick closes a multi-kill
  if (KILL.fight >= 8 && !(G.aggroN > 0) && G.t - KILL.fightT > 0.05) killLast();
  if (G.t - KILL.fightT > 12) KILL.fight = 0;
  if ((KILL.corpseT -= dt) <= 0) { KILL.corpseT = 0.05; killTread(); }
}
function killReset() { KILL.world = G.world; if (!KILL.reg) { KILL.reg = true; pl25Shadows('drawKill25'); } for (const q of KILL.G) q.a = q.d = null; for (const q of KILL.P) q.on = false; KILL.fight = KILL.beatN = KILL.chime = 0; KILL.force = null; KILL.beatT = KILL.gibT = KILL.fightT = -9; }
/* while it is still on its feet: a heavy leaks from the wound, a machine spits sparks and winds down, a burning bug trails embers */
function killLeak(q, t, dt) {
  q.leak -= dt; if (q.leak > 0) return; const a = q.a, d = q.d, f = killSlide(d), x = d.x + d.vx * f, y = d.y + d.vy * f, R = q.R, an = Math.random() * TAU;
  if (q.k === 'burn') { q.leak = 0.05; const p = part(x + rand(-R, R) * 0.5, y + rand(-R, R) * 0.5, rand(-20, 20), rand(-60, -20), rand(0.3, 0.6), rand(2, 4), Math.random() < 0.5 ? '#ff8a2a' : '#ffd25a', 0.92); if (Math.random() < 0.5) p.kind = 7; return; }
  if (a.d.mach) { q.leak = rand(0.05, 0.13) * (1 + t); sparkHit(x + Math.cos(an) * R * 0.5, y + Math.sin(an) * R * 0.5, Math.cos(an + 3), Math.sin(an + 3), 2, 'a'); return; }
  q.leak = a.r > 40 ? 0.09 : 0.14; ichor(x + Math.cos(an) * R * 0.5, y + Math.sin(an) * R * 0.5, Math.cos(an), Math.sin(an), a.r > 40 ? 4 : 3, '#e09a24', a.r > 40 ? 260 : 150);
}
/* it is down */
function killLand(a, d, q) {
  const f = killSlide(d), x = d.x + d.vx * f, y = d.y + d.vy * f, R = q.R, p = G.player;
  if (q.k !== 'heavy') {
    if (a.d.mach) { sparkHit(x, y, q.ux, q.uy, 3, 'a'); killSmoke(x, y, R, 2); if (q.k === 'fall') { ichor(x, y, q.ux || 1, q.uy, 3, '#151311', 120); AU.play('metalhit', 0, x, y); } }
    else if (KILL.dust < 6) { KILL.dust++; killPuff(x, y, R, 1, 25); if (q.k === 'fall') ichor(x, y, q.ux || 1, q.uy, 4, '#e09a24', 110); }
    return;
  }
  const big = R > 30 ? 1 : 0, near = clamp(1.25 - Math.hypot(p.x - x, p.y - y) / 700, 0, 1);
  killPuff(x, y, R, big ? 16 : 9, big ? 190 : 120); feelShake(big ? 14 : R > 22 ? 7 : 4, x, y);
  if (near > 0.5 && R > 22) feelPunch(big ? 0.02 : 0.012);
  if (a.d.mach) { blastFx(x, y, a.big ? 90 : 46); killSmoke(x, y, R, 5); AU.play('crash', a.big ? 1 : 0.6, x, y); } // the core goes when it hits the ground
  else { ichor(x, y, q.ux || 1, q.uy, 8, '#c8821e', 150); AU.play('ram', big, x, y); if (big) AU.play('rumble', 0, x, y); }
}
/* a ring of the planet's dust kicked up by a body of radius R */
function killPuff(x, y, R, n, v) {
  const o = Math.random() * TAU;
  for (let i = 0; i < n; i++) {
    const an = o + i / n * TAU, c = Math.cos(an), s = Math.sin(an), px = x + c * R * 0.7, py = y + s * R * 0.7, sp = v * rand(0.7, 1.2), S = 0.5 + R / 30;
    if (g25On()) { const q = fx25Dust(px, py, 5 * S, rand(16, 24) * S, rand(0.5, 0.9), n > 2 ? 0.5 : 0.3); q.vx = c * sp; q.vy = s * sp; q.vh = 12; q.drag = 5; }
    else if (fx2On()) { const e = fx25Earth(), q = fx2(fx2Pick(FX2_SMOKE), px, py, c * sp, s * sp, rand(0.5, 0.9), 5 * S, rand(17, 26) * S, 0, e[0], e[1], e[2], n > 2 ? 0.42 : 0.25); q.drag = 5; q.wind = 0.6; q.fin = 0.04; q.fout = 0.2; q.spin = rand(-1, 1); }
    else { const q = part(px, py, c * sp, s * sp, rand(0.5, 0.8), 4 * S, 'rgba(150,130,110,.3)', 0.9, 14 * S); q.kind = 3; q.ang = an; }
  }
}
function killSmoke(x, y, R, n) {
  for (let i = 0; i < n; i++) {
    if (g25On()) ti25Smoke(x, y, 8, R * 0.5, 0.45);
    else if (fx2On()) { const q = fx2(fx2Pick(FX2_SMOKE), x + rand(-4, 4), y + rand(-4, 4), rand(-10, 10), rand(-34, -12), rand(0.9, 1.7), R * 0.5, R * 1.7, 0, 46, 44, 44, 0.42); q.wind = 1; q.fin = 0.1; q.fout = 0.2; q.spin = rand(-0.6, 0.6); }
    else { const q = part(x, y, rand(-10, 10), rand(-30, -10), rand(0.8, 1.4), R * 0.4, 'rgba(50,48,48,.35)', 0.96, R * 0.8); q.kind = 3; }
  }
}
/* ---------- the reward ---------- */
/* one of the soldier's own kills: x, y where. Ticks and hitstop grow with how many went down together, within feelStop's budget */
function killBeat(a, chain, kind) {
  const p = G.player, hv = killHeavy(a);
  if (G.t - KILL.beatT > 0.09 || G.t < KILL.beatT) { KILL.beatT = G.t; KILL.beatN = 0; }
  const n = ++KILL.beatN; if (n === 3) KILL.chime = 0.09;
  if (a.aggro) { KILL.fight++; KILL.fightT = G.t; }
  AU.play('killtick', chain); if (kind === 'crit') AU.play('crit');
  if (d2(a.x, a.y, p.x, p.y) < 450 * 450) feelStop(hv ? 0.06 : Math.min(0.065, 0.02 + 0.009 * (n - 1)));
}
/* nobody left who is after you, at the end of a real fight (8+ of your kills, the last one just now) */
function killLast() {
  if (G.t - KILL.fightT < 0.5) { let more = G.breachEv || (G.machDrops && G.machDrops.length); for (const a of G.aliens) if (a.hp > 0 && a.aggro && !a.colo) more = true;
    if (!more && G.state === 'play' && !G.player.dead) { feelStop(0.11); feelPunch(0.03); AU.play('killtick', 10); } else if (more) return; }
  KILL.fight = 0;
}
function killNest() { feelStop(0.12); feelPunch(0.035); } // from killHole: the last hole of a nest
/* ---------- corpses already on the ground ---------- */
/* flat view: a blast shoves the bodies lying around (2.5D: blastLift, 04k) */
function killShove(x, y, r) {
  for (const d of DECALS) {
    if (!d.on || d.kind !== 3 || d.big || d.s0 === G.t) continue; const f = killSlide(d), dx = d.x + d.vx * f - x, dy = d.y + d.vy * f - y, dd = dx * dx + dy * dy; if (dd > r * r || G.t - d.t0 > 20) continue;
    const l = Math.sqrt(dd) || 1; killNudge(d, dx / l, dy / l, 420 * (1 - l / r) * Math.min(1.3, r / 90) * b25Mass(d.r));
  }
}
function killNudge(d, ux, uy, v) { // starts a new slide from where it lies
  const f = killSlide(d); d.x += d.vx * f; d.y += d.vy * f; d.rot += d.spin * f; d.s0 = G.t; d.vx = ux * v; d.vy = uy * v; d.spin = rand(-1, 1) * v / 110;
}
/* wading through bodies pushes the small ones aside, once each */
function killTread() {
  KILL.dust = Math.max(0, KILL.dust - 1); const p = G.player, w = p && Math.hypot(p.vx, p.vy); if (!p || p.dead || p.dropT > 0 || w < 60 || p.jumpT > 0 || (p.z || 0) > 4) return;
  for (const d of DECALS) {
    if (!d.on || d.kind !== 3 || d.trod || d.dg || d.r > 19 || G.t - d.t0 > 19) continue;
    const f = killSlide(d), dx = d.x + d.vx * f - p.x, dy = d.y + d.vy * f - p.y; if (dx * dx + dy * dy > (d.r * 0.7 + p.r * 0.6) ** 2) continue;
    d.trod = true; const s = dx * -p.vy + dy * p.vx < 0 ? -1 : 1, ux = (p.vx - p.vy * s * 0.6) / w, uy = (p.vy + p.vx * s * 0.6) / w;
    if (G.world.h25) { if (d.body === 2 && !d.lv) { const i = B25.sleep.indexOf(d); if (i >= 0) bodyWakeAt(i, ux * 110, uy * 110, 0); } } else killNudge(d, ux, uy, 90);
    if (!(ALIENS[d.type] && ALIENS[d.type].mach)) ichor(p.x, p.y, ux, uy, 1, '#9a5a10', 70);
    return;
  }
}
/* ---------- pieces ---------- */
/* part 0 abdomen, 1 head, 2 femur, 3 tibia */
function killGib(a, ux, uy, dir) {
  const c = Math.cos(a.ang), s = Math.sin(a.ang), R = a.r, v = rand(150, 230), g0 = G.world.h25 ? h25At(a.x, a.y) : 0;
  for (let i = 0; i < 2; i++) { const o = i ? 0.45 : -0.55, b = a.ang + (i ? 0 : Math.PI) + rand(-0.5, 0.5), m = i ? 1 : 0.75; // head and abdomen part company, both carried along by the blow
    killPiece(a.type, i, R, a.x + c * o * R, a.y + s * o * R, g0 + R * 0.5 + (a.z || 0), (Math.cos(b) * 0.55 + ux * dir) * v * m, (Math.sin(b) * 0.55 + uy * dir) * v * m, rand(150, 260) * m, a.ang + rand(-0.6, 0.6)); }
  const legs = KILL.gibN > 3 ? 3 : 6;
  for (let i = 0; i < legs; i++) { const b = a.ang + (i & 1 ? 1 : -1) * (0.7 + (i >> 1) * 0.8) + rand(-0.3, 0.3), w = rand(90, 240);
    killPiece(a.type, 2 + (Math.random() < 0.5 ? 1 : 0), R, a.x + Math.cos(b) * R * 0.6, a.y + Math.sin(b) * R * 0.6, g0 + R * 0.5 + (a.z || 0), Math.cos(b) * w + ux * dir * 70, Math.sin(b) * w + uy * dir * 70, rand(140, 330), b); }
  ichor(a.x, a.y, -uy, ux, 7, '#e09a24', 230); ichor(a.x, a.y, uy, -ux, 7, '#c8821e', 230);
}
function killPiece(type, part, R, x, y, az, vx, vy, vz, ang) {
  const q = KILL.P[KILL.pi]; KILL.pi = (KILL.pi + 1) % KILL.P.length;
  q.on = true; q.t0 = G.t; q.type = type; q.part = part; q.R = R; q.x = x; q.y = y; q.az = az; q.vx = vx; q.vy = vy; q.vz = vz; q.ang = ang; q.rest = false; q.z = R * 0.5;
  q.T = vz / 450 + 0.06; q.sp = (Math.random() < 0.5 ? -1 : 1) * (part > 1 ? rand(9, 20) : TAU / q.T); q.tp = 0; // the big halves turn over exactly once, so they land the way their light was baked
}
function killPiecesStep(dt) {
  for (const q of KILL.P) {
    if (!q.on) continue; if (G.t - q.t0 > KILL.pieceT) { q.on = false; continue; } if (q.rest) continue;
    const g = G.world.h25 ? h25At(q.x + q.vx * dt, q.y + q.vy * dt) : 0;
    if (g > q.az + 8) { q.vx *= -0.3; q.vy *= -0.3; } else { q.x += q.vx * dt; q.y += q.vy * dt; } // a cliff face
    q.vz -= 900 * dt; q.az += q.vz * dt; q.tp += q.sp * dt; if (q.part > 1) q.ang += q.sp * 0.4 * dt;
    if (q.az <= g) { q.az = g;
      if (q.vz < -110 && q.part > 1) { q.vz *= -0.3; q.vx *= 0.5; q.vy *= 0.5; q.sp *= 0.5; }
      else { q.vz = 0; q.tp = 0; const k = Math.exp(-14 * dt); q.vx *= k; q.vy *= k; if (q.vx * q.vx + q.vy * q.vy < 60) q.rest = true; } }
    q.z = q.az - g;
  }
}
/* the darker, dead version of one atlas cell (rectangle of im), kept for the few that lie about */
const KILL_DK = new Map();
function killDark(key, im, x, y, w, h) {
  let c = KILL_DK.get(key); if (c) return c;
  if (KILL_DK.size > 60) { const k = KILL_DK.keys().next().value; KILL_DK.get(k).width = 0; KILL_DK.delete(k); }
  c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); const g = c.getContext('2d'); g.drawImage(im, x, y, w, h, 0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(26,14,10,.42)'; g.fillRect(0, 0, c.width, c.height); KILL_DK.set(key, c); return c;
}
function killPieces(vis) { // after the corpses (09-render); 2.5D: what is in the air goes through the depth queue
  for (const q of KILL.P) { if (!q.on || !vis(q.x, q.y, q.R * 2)) continue; if (V25.on && q.z > 2) V25Q.add(v25Key(q.y, q.z), drawKillPiece, q); else drawKillPiece(q); }
}
function drawKillPiece(q) {
  const ga = ctx.globalAlpha, al = clamp((KILL.pieceT - (G.t - q.t0)) / 2, 0, 1), R = q.R; ctx.globalAlpha = ga * al;
  if (V25.on) sw25Hook(killPiece25, q, groundZ(q.x, q.y) + q.z);
  else if (swOk(q.type)) {
    const w = R * (q.part > 1 ? 0.5 : 0.8), k = 1 + q.z / 260; if (q.z > 1) { ctx.fillStyle = 'rgba(0,0,0,' + 0.3 / k + ')'; ctx.beginPath(); ctx.ellipse(q.x + q.z * 0.4, q.y + q.z * 0.6, w, w * 0.6, 0, 0, TAU); ctx.fill(); }
    if (q.part < 2) { const im = pimg('sw-' + q.type + (q.part ? '-f' : '-r')), L = q.part ? SWL.types[q.type].f : SWL.types[q.type].r, C = L.c, j = pIdx(q.ang), S = L.w * R * k, c = killDark(q.type + q.part + j, im, (j & 7) * C, (j >> 3) * C, C, C), t = Math.cos(q.tp);
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.tp * 0.5 * (q.sp < 0 ? -1 : 1)); ctx.scale(1, 0.55 + 0.45 * Math.abs(t)); ctx.drawImage(c, -S / 2, -S / 2, S, S); ctx.restore(); }
    else { const T = SWT[q.type], LS = SWL.legs[T.legs], im = pimg('sw-legs-' + T.legs), C = LS.c, seg = q.part - 2, i = pIdx(q.ang), n = seg * 32 + i, S = (seg ? T.l2 : T.l1) * R * LS.w * k;
      ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.ang); ctx.scale(q.rest ? 1 : 0.35 + 0.65 * Math.abs(Math.cos(q.tp)), 1); ctx.rotate(-i / 32 * TAU); ctx.drawImage(im, (n & 7) * C, (n >> 3) * C, C, C, -S / 2, -S / 2, S, S); ctx.restore(); }
  }
  ctx.globalAlpha = ga;
}
function killPiece25(g, q) { // the hook has lifted the frame to the piece's height
  const L = SWL25.types[q.type]; if (!L || !L.rig || !sw25Ok(q.type)) return false; const R = q.R, T = sw25Rig(q.type), c = Math.cos(q.ang), s = Math.sin(q.ang);
  if (q.z > 1) { const w = R * (q.part > 1 ? 0.5 : 0.9), y = p25y(q.y, -q.z); g.drawImage(swDisc('0,0,0'), q.x - w + q.z * SW25SUN[0], y - w * 0.8 + q.z * SW25SUN[1] * P25.sp, w * 2, w * 1.6); }
  if (q.part > 1) { const l = (q.part > 2 ? T.L2[0] : T.L1[0]) * R * 0.5, h = Math.cos(q.tp) * l, v = q.rest ? 0 : Math.sin(q.tp) * l; sw25Leg(g, T.legs, q.part - 2, q.x - c * h, q.y - s * h, 1.5 - v + (q.rest ? 0 : l * 0.4), q.x + c * h, q.y + s * h, 1.5 + v + (q.rest ? 0 : l * 0.4), T.wk[0]); return true; }
  const Y = q.part ? L.f : L.r, im = pimg(q.part ? sw25Names(q.type).f : sw25Names(q.type).r), n = SWL25.angles || 32; let j = Math.round(q.ang / TAU * n) % n; if (j < 0) j += n;
  const o = (q.part ? 0.42 : -0.55) * R, S = Y.w * R, r = SW25R, lo = T.hz[0] * R * 0.8; if (!sw25Rect(Y.nm, j, 8, Y.c, q.x - c * o - S / 2, p25y(q.y - s * o, -lo) - Y.ay * S, S)) return true;
  const cv = killDark('25' + q.type + q.part + j, im, r[0], r[1], r[2], r[3]), mx = r[4] + r[6] / 2, my = r[5] + r[7] / 2;
  g.save(); g.translate(mx, my); g.rotate(q.tp); g.drawImage(cv, -r[6] / 2, -r[7] / 2, r[6], r[7]); g.restore(); return true;
}
