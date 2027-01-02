/* ===================== boss kit: phases, attacks, staggers and danger zones shared by every boss =====================
   A boss is a colossus (04i-colossi, B in G.colossi) or a mini-boss (04o-*, a plain unit with a.boss = its own small state object).
   Phases    BOSS_PH[kind] = health fractions at which the next phase starts. One hit can't carry a boss past a threshold: health
             stops there, bossPhase(B, n) runs (B.phase = n, B.phaseT = the roar, during which it soaks 90%), then BOSS_ON[kind].phase.
   Attacks   BOSS_ATK[kind] = [{ id, ph (first phase), w (weight or fn(B, p, dist)), cd (seconds), can(B, p, dist), start(B, p, dist),
             step(B, dt, p, alive) → true when it is over, stop(B) (cut short) }]. bossPick chooses (never the same one twice in a row when
             there is another), bossStart begins it: B.atk = the entry, B.atkT = seconds since it began. The boss's own update calls bossStep.
   Stagger   bossStagger(B, sec, why): stops the attack and leaves it open for sec seconds (B.stag counts down; why is only noted in B.stagWhy for tests and tools). While it lasts every hit
             counts as a weak spot. BOSS_ON[kind].stagger(B, sec) sets the pose. Not again within STAG_CD seconds. Arena machines, broken
             parts and the player's best plays all go through here. Returns false when it didn't take.
   Zones     bossZone({...}) = one telegraphed danger area: it is shown for `tell` seconds and then goes off. Drawn by 09c-boss-marks.
             k 'disc' (x, y, r) | 'lane' (x, y, ang, len, w) | 'cone' (x, y, ang, half, r) | 'wave' (x, y, r0, r1, spd, band: a ring that
             runs outward after the tell; a dive or a jump passes through it) . dmg, src (death cause), fling, col, own (its boss: the zone
             goes when the boss dies or is staggered, unless keep), on(z) when it goes off, hit(z) when it catches the soldier,
             follow(z) each step while it is telegraphed, hold (seconds a disc, lane or cone stays dangerous after it goes off).
   One blast, one wound: explode() raises BOSS_BLAST.on; while it runs, only the best-placed part of a boss counts (bossBlast).
   Difficulty: bossTell(t) stretches or shortens a warning. */
const BOSS_PH = { worm: [0.66, 0.33], foundry: [0.66, 0.33], fermata: [] };
const BOSS_ATK = { worm: [], foundry: [], fermata: [] };
const BOSS_ON = { worm: {}, foundry: {}, fermata: {} };
const BOSS_K = { roar: 1.6, soak: 0.1, stagCd: 14, stagMul: 1.5 };
const BOSS_BLAST = { on: false, id: 0, tick: false };
const BOSS_Z = []; // live danger zones
function bossTell(t) { return t * (G.diffIdx === 0 ? 1.25 : G.diffIdx === 3 ? 0.85 : 1); }
function bossKitReset() { BOSS_Z.length = 0; BOSS_BLAST.on = false; }

/* ---------- damage, phases, stagger ---------- */
function bossBlast(B, dealt) { // the part of a hit that counts when several parts are caught in one explosion, or stand in fire, gas or a laser (BOSS_BLAST.tick: one wound a frame)
  if (BOSS_BLAST.tick && !BOSS_BLAST.on) { if (B.tickAt !== G.t) { B.tickAt = G.t; B.tickBest = 0; } const q = Math.max(0, dealt - B.tickBest); B.tickBest += q; return q; }
  if (!BOSS_BLAST.on) return dealt;
  if (B.blId !== BOSS_BLAST.id) { B.blId = BOSS_BLAST.id; B.blBest = 0; }
  const d = Math.max(0, dealt - B.blBest); B.blBest = Math.max(B.blBest, dealt); return d;
}
function bossHurt(B, dealt) { // takes health, stopping at the next phase; true when it is dead
  if (B.phaseT > 0) dealt *= BOSS_K.soak;
  const next = (BOSS_PH[B.kind] || [])[(B.phase || 1) - 1], floor = next ? next * B.max : 0;
  B.hp = Math.max(floor, B.hp - dealt);
  if (next && B.hp <= floor + 0.001) { bossPhase(B, (B.phase || 1) + 1); return false; }
  return B.hp <= 0;
}
function bossPhase(B, n) {
  B.phase = n; B.phaseT = BOSS_K.roar;
  bossStop(B); B.last = null;
  const on = BOSS_ON[B.kind] || {}; if (on.phase) on.phase(B, n);
  bossShowPhase(B); // 09c-boss-show: camera, slow motion, sound
}
function bossStagger(B, sec, why) {
  if (B.dead || !B.awake || B.stag > 0 || B.phaseT > 0 || (B.stagCd || 0) > 0) return false;
  bossStop(B); B.stag = B.stagMax = sec; B.stagCd = sec + BOSS_K.stagCd; B.stagWhy = why || '';
  const on = BOSS_ON[B.kind] || {}; if (on.stagger) on.stagger(B, sec);
  bossShowStagger(B, sec);
  return true;
}
function bossTick(B, dt) { // from updateColossi, before the boss's own update
  B.phaseT = Math.max(0, (B.phaseT || 0) - dt); B.stagCd = Math.max(0, (B.stagCd || 0) - dt);
  if (B.stag > 0) { B.stag -= dt; if (B.stag <= 0) { B.stag = 0; const on = BOSS_ON[B.kind] || {}; if (on.recover) on.recover(B); } }
  if (B.atkCd) for (const k in B.atkCd) B.atkCd[k] = Math.max(0, B.atkCd[k] - dt);
}

/* ---------- attacks ---------- */
function bossPick(B, p, dist) {
  const cd = B.atkCd || (B.atkCd = {}), L = (BOSS_ATK[B.kind] || []).filter(a => (B.phase || 1) >= (a.ph || 1) && !(cd[a.id] > 0) && (!a.can || a.can(B, p, dist)));
  const M = L.length > 1 ? L.filter(a => a.id !== B.last) : L, W = M.map(a => Math.max(0, typeof a.w === 'function' ? a.w(B, p, dist) : a.w == null ? 1 : a.w));
  let s = W.reduce((x, y) => x + y, 0) * Math.random();
  for (let i = 0; i < M.length; i++) { s -= W[i]; if (s <= 0 && W[i] > 0) return M[i]; }
  return null;
}
function bossStart(B, a, p, dist) {
  if (!a) return false;
  B.atk = a; B.atkT = 0; B.last = a.id; (B.atkCd || (B.atkCd = {}))[a.id] = a.cd || 0; B.n = (B.n || 0) + 1;
  if (a.start) a.start(B, p, dist);
  return true;
}
function bossStep(B, dt, p, alive) { // true while an attack is running
  const a = B.atk; if (!a) return false;
  B.atkT += dt;
  if (a.step(B, dt, p, alive) && B.atk === a) B.atk = null;
  return !!B.atk;
}
function bossStop(B) { // cut the attack short; its unspent zones go with it
  const a = B.atk; B.atk = null; if (a && a.stop) a.stop(B);
  for (let i = BOSS_Z.length - 1; i >= 0; i--) if (BOSS_Z[i].own === B && !BOSS_Z[i].keep && BOSS_Z[i].t < BOSS_Z[i].tell) BOSS_Z.splice(i, 1);
}
function bossAtkId(B) { return B.atk ? B.atk.id : ''; }

/* ---------- danger zones ---------- */
function bossZone(o) {
  const z = Object.assign({ k: 'disc', x: 0, y: 0, r: 100, ang: 0, len: 0, w: 60, half: 0.4, r0: 40, r1: 520, spd: 420, band: 34, tell: 1, hold: 0, dmg: 30, src: 'a giant', fling: true, col: '255,80,40', own: null, keep: false, t: 0, done: false, got: false, R: 0 }, o);
  if (o.tell != null && !o.exact) z.tell = bossTell(o.tell);
  z.R = z.r0; BOSS_Z.push(z); return z;
}
function bossZoneIn(z, x, y, pad) { // is a point (with radius pad) in the zone's dangerous ground?
  const dx = x - z.x, dy = y - z.y, d = Math.hypot(dx, dy);
  if (z.k === 'disc') return d < z.r + pad;
  if (z.k === 'wave') return Math.abs(d - z.R) < z.band / 2 + pad;
  const ca = Math.cos(z.ang), sa = Math.sin(z.ang), f = dx * ca + dy * sa, s = Math.abs(-dx * sa + dy * ca);
  if (z.k === 'lane') return f > -pad && f < z.len + pad && s < z.w / 2 + pad;
  return d < z.r + pad && (d < pad || Math.abs(angDiff(z.ang, Math.atan2(dy, dx))) < z.half + Math.asin(Math.min(1, pad / Math.max(d, pad))));
}
function bossZoneHit(z) {
  const p = G.player; if (z.got || p.dead || p.dropT > 0 || p.jumpT > 0 || (z.k === 'wave' && p.diveT > 0) || !bossZoneIn(z, p.x, p.y, p.r * 0.7)) return;
  z.got = true; const B = z.own, d = Math.hypot(p.x - z.x, p.y - z.y) || 1;
  bossHurtPlayer(z.dmg, z.src, z.k === 'lane' ? p.x - Math.cos(z.ang) * 40 : z.x, z.k === 'lane' ? p.y - Math.sin(z.ang) * 40 : z.y, z.fling, B);
  if (z.hit) z.hit(z, d);
}
/* damage from a boss to the soldier, flung away from (x, y); shares coloSmash's short grace time so two parts can't hit at once */
function bossHurtPlayer(dmg, src, x, y, fling, B) {
  const p = G.player; if (p.dead || p.dropT > 0 || (B && B.hitP > 0)) return false;
  if (B) B.hitP = 0.6;
  const hp0 = p.hp; G.hitBy = src; hurtPlayer(dmg, false, x, y); G.hitBy = null;
  const d = Math.hypot(p.x - x, p.y - y) || 1, ux = (p.x - x) / d, uy = (p.y - y) / d;
  if (fling && !p.dead) {
    if (!p.mech && !p.car) { p.ragT = 0.6; p.diveT = 0; p.proneT = 0; p.ragAng = p.ang; p.rvx = ux * 480; p.rvy = uy * 480; p.spin = (Math.random() < 0.5 ? -1 : 1) * rand(10, 18); p.ragLand = 1; }
    else { p.vx += ux * 400; p.vy += uy * 400; }
  }
  if (!p.dead && typeof injHit === 'function') injHit(hp0 - p.hp, 'blast', true);
  return true;
}
function updateBossZones(dt) {
  if (G.phase === 'obj' && G.world.main === 'boss' && mainDone()) checkObjectives(); // the giant is down: extraction opens (nothing else checks it when no nest dies after the boss)
  bossMarksTick(dt); // 09c-boss-marks: warning sounds, and what a zone does to the ground when it goes off
  for (let i = BOSS_Z.length - 1; i >= 0; i--) {
    const z = BOSS_Z[i]; z.t += dt;
    if (z.own && z.own.dead) { BOSS_Z.splice(i, 1); continue; }
    if (z.t < z.tell) { if (z.follow) z.follow(z, dt); continue; }
    if (!z.done) { z.done = true; if (z.on) z.on(z); if (z.k !== 'wave') bossZoneHit(z); }
    if (z.k === 'wave') { z.R += z.spd * dt; bossZoneHit(z); if (z.R >= z.r1) BOSS_Z.splice(i, 1); continue; }
    if (z.hold > 0 && z.t < z.tell + z.hold) { bossZoneHit(z); continue; }
    BOSS_Z.splice(i, 1);
  }
}
