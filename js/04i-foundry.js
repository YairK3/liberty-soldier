/* The Escheat (Tithe boss): how it walks and attacks, and its top-down look. Shared code is in 04i-colossi, phases and danger
   zones in 04i-bosskit, the 2.5D body in 09b-escheat25.
   One big attack at a time (BOSS_ATK.foundry through bossPick / bossStep), with FDRY.gap seconds between two:
     stomp    lifts its front (B.rearUp 0..1) and drops it: a disc under the front feet, then a ring to dive through. Twice in phase 3.
              Gone once both front legs are broken.
     beam     "Audit": the furnace mask charges (B.beamTell 1..0, aim line at B.beamA), then sweeps toward B.beamDir (B.beamOn, B.beamL =
              length, B.beamX/Y = where it ends). Rocks, props, walls, gun bodies, shield domes and (2.5D) cliffs stop it; a dive
              ducks under it. There and back again in phase 3.
     mortar   "Final notice", phase 2+: the chimneys lob shells that walk to the soldier. B.salvo = { x0, y0, h0, x, y, t, T, k: chimney }.
   Beside them: the chin gun (its own health) and belly drops; both wait during a stomp or a beam.
   Legs: B.legHp[i] / B.legBroke[i]. Explosives count for more, small arms for nothing. A broken leg staggers it (B.kneel seconds left:
   belly and core open), then drags behind; every one lost makes it slower to walk and turn.
   Phase 3 "Foreclosure": B.hot 0..1, faster, drops fire behind it, and its core shows from the sides too.
   B.brittle > 0 (seconds, set by the arena's coolant tanks) = its front armour counts as 2 (coloArmour). Rocks up to FDRY.crush break under its feet
   (not rk.keep); it walks round bigger ones. B.busy = a stomp or a beam is running. */
const FDRY = {
  legHp: 2000, legMax: 0.6, legTake: 0.03, // a leg's health (x difficulty), the most one hit can take of it, what losing one costs the boss
  speed: [34, 42, 58], turn: [0.35, 0.4, 0.46], legWalk: [1, 0.78, 0.55, 0.42, 0.32], legTurn: [1, 0.85, 0.7, 0.58, 0.5],
  gap: [[3, 3.9], [2.5, 3.2], [2, 2.5]], near: [260, 240, 200],
  mask: 62, reach: 640, beamW: 26, beamT: 2.4, beamSpin: [0.62, 0.7, 0.8], beamLead: 0.75, beamDmg: 8, tick: 0.12,
  front: 58, stompR: 140, stompDmg: 44, waveDmg: 22, waveR: [400, 470, 540],
  shells: [0, 8, 10], shellR: 60, shellDmg: 30, chim: [[-25, -33], [-32, 22], [28, -27]], // chimneys as in the 2.5D tower (E25.CH)
  crush: 58, cover: ['stones', 'lows', 'items'],
};
/* ---------- the walking factory ---------- */
function foundryFootHome(B, i) {
  const sx = i < 2 ? 1 : -1, sy = i % 2 ? 1 : -1, ca = Math.cos(B.ang), sa = Math.sin(B.ang), lx = sx * 58, ly = sy * 74;
  return { x: B.x + ca * lx - sa * ly, y: B.y + sa * lx + ca * ly };
}
function foundryKit(B) { // the fields of the fight, on the first placement
  B.legMax = FDRY.legHp * (G.diff ? G.diff.hp : 1); B.legHp = [B.legMax, B.legMax, B.legMax, B.legMax]; B.legBroke = [false, false, false, false];
  B.salvo = []; B.rearUp = 0; B.beamTell = 0; B.beamOn = false; B.beamA = B.ang; B.beamL = 0; B.beamDir = 1; B.beamX = B.x; B.beamY = B.y;
  B.kneel = 0; B.hot = 0; B.brittle = 0; B.mtN = 0; B.legPend = 0; B.atkGap = 2.6; B.trailT = 0; B.busy = false;
}
const foundryBelly = B => B.open > 0 || B.tell > 0; // unloading: only the mortar can run beside that
const foundryBroke = B => (B.legBroke[0] ? 1 : 0) + (B.legBroke[1] ? 1 : 0) + (B.legBroke[2] ? 1 : 0) + (B.legBroke[3] ? 1 : 0);
BOSS_ON.foundry.stagger = (B, sec) => { B.open = 0; B.tell = 0; B.burst = 0; B.kneel = sec; }; // down on its knees
BOSS_ON.foundry.recover = B => { B.kneel = 0; B.atkGap = Math.max(B.atkGap, 1.4); B.dropT = Math.max(B.dropT, 5); };
BOSS_ON.foundry.phase = (B, n) => {
  B.open = 0; B.tell = 0; B.burst = 0; B.stag = 0; B.kneel = 0; B.atkGap = BOSS_K.roar + 0.8;
  if (n === 2) { B.dropT = BOSS_K.roar + 0.1; B.called = true; } // empties its belly as soon as the roar is over
  if (n === 3) { // Foreclosure: a Collector brings the last squad, off to one side
    const p = G.player, a = Math.atan2(p.y - B.y, p.x - B.x) + (Math.random() < 0.5 ? 1 : -1) * 1.9, w = G.world;
    machDrop(clamp(B.x + Math.cos(a) * 330, 200, w.W - 200), clamp(B.y + Math.sin(a) * 330, 200, w.H - 200), 5);
    B.dropT = 16; AU.play('alarm', 0, B.x, B.y);
  }
};

/* ---------- attacks ---------- */
function foundryDome() { const p = G.player; for (const sh of G.shields) if (d2(p.x, p.y, sh.x, sh.y) < sh.r * sh.r) return true; return false; }
function foundryStompZone(B, tell) {
  const s = B.st, ca = Math.cos(B.ang), sa = Math.sin(B.ang), x = B.x + ca * FDRY.front, y = B.y + sa * FDRY.front, ph = B.phase - 1;
  const wave = bossZone({ k: 'wave', x, y, r0: FDRY.stompR, r1: FDRY.waveR[ph], spd: 360 + ph * 30, band: 34, tell, dmg: FDRY.waveDmg, src: 'the Escheat shock wave', col: '255,150,60', own: B });
  s.z = bossZone({ x, y, r: FDRY.stompR, tell, dmg: FDRY.stompDmg, src: 'an Escheat stomp', own: B, on: z => foundrySlam(B, z), hit: () => { wave.got = true; } });
  s.t = 0; s.T = s.z.tell; s.done = false; s.n--;
  AU.play('heavyservo', 0, B.x, B.y); AU.play('servo', 0, B.x, B.y);
}
function foundrySlam(B, z) {
  B.st.done = true; B.st.t = 0; B.rearUp = 0;
  AU.play('bigboom', 0, z.x, z.y); AU.play('mechstep', 0, z.x, z.y);
  const p = G.player, pd = Math.hypot(p.x - z.x, p.y - z.y); G.shake = Math.max(G.shake, 18 * clamp(1.2 - pd / 900, 0.2, 1));
  for (let i = 0; i < 2; i++) { const f = B.feet[i]; if (B.legBroke[i]) continue; decal(f.x, f.y, 34, '', 4); foundryCrush(B, f.x, f.y, 34); coloDirt(f.x, f.y, 10, 190); }
  const dc = 'rgba(' + hexRgb(G.world.pal.ground) + ',.5)', n = fxOn() ? 22 : 10;
  for (let i = 0; i < n; i++) { const a = i / n * TAU, q = part(z.x + Math.cos(a) * 70, z.y + Math.sin(a) * 70, Math.cos(a) * 260, Math.sin(a) * 260, 0.9, 13, dc, 0.93, 26); q.kind = 3; }
  G.booms.push({ x: z.x, y: z.y, r: FDRY.stompR, t: 0.05, max: 0.4, color: '255,190,130', stun: 1 });
  walkerBlast(z.x, z.y, z.r, 120); roverBlast(z.x, z.y, z.r, 120); empBlast(z.x, z.y, z.r, 160);
}
/* how far the beam gets along an angle from the mask */
function foundryBeamLen(B, x, y, a, L) {
  const ca = Math.cos(a), sa = Math.sin(a), w = G.world; let what = null;
  const disc = (cx, cy, r, k) => { const fx = cx - x, fy = cy - y, t = fx * ca + fy * sa; if (t < 0 || t - r > L) return; const q = fx * fx + fy * fy - t * t; if (q >= r * r) return; const d = Math.max(0, t - Math.sqrt(r * r - q)); if (d < L) { L = d; what = k; } };
  for (const r of w.rocks) disc(r.x, r.y, r.r * 0.9, r);
  for (const q of w.props) disc(q.x, q.y, 28, q);
  if (w.arena) for (const k of FDRY.cover) for (const q of w.arena[k] || []) if (q.r > 0 && !q.down) disc(q.x, q.y, q.r * 0.9, q); // the ring's stones, scrap heaps and tanks (06f-arena)
  for (const s of G.shields) if (d2(x, y, s.x, s.y) > s.r * s.r) disc(s.x, s.y, s.r, s);
  for (const e of EMP.list) {
    if (e.hp <= 0) continue;
    if (e.d.kind !== 'wall') { disc(e.x, e.y, e.d.r, e); continue; }
    const den = ca * e.uy - sa * e.ux; if (Math.abs(den) < 0.02) continue;
    const t = ((e.x1 - x) * e.uy - (e.y1 - y) * e.ux) / den, u = ((e.x1 - x) * sa - (e.y1 - y) * ca) / den;
    if (t > 0 && t - e.d.th < L && u > -6 && u < e.d.len + 6) { L = Math.max(0, t - e.d.th); what = e; }
  }
  if (w.gates && L > 20) for (let d = 20; d < L; d += 20) if (fenceOccludes(x, y, x + ca * d, y + sa * d)) { L = d; what = null; break; }
  if (w.h25) { const l = s25Beam(B, x, y, ca, sa, L); if (l < L) { L = l; what = null; } }
  B.beamHit = what;
  return L;
}
function foundryBeamAt(B) { // where it starts and ends now
  const x = B.x + Math.cos(B.ang) * FDRY.mask, y = B.y + Math.sin(B.ang) * FDRY.mask;
  B.beamL = foundryBeamLen(B, x, y, B.beamA, FDRY.reach); B.beamX0 = x; B.beamY0 = y;
  B.beamX = x + Math.cos(B.beamA) * B.beamL; B.beamY = y + Math.sin(B.beamA) * B.beamL;
}
function foundrySeg2(B, x, y) { // squared distance to the beam
  const ca = Math.cos(B.beamA), sa = Math.sin(B.beamA), t = clamp((x - B.beamX0) * ca + (y - B.beamY0) * sa, 0, B.beamL);
  return d2(x, y, B.beamX0 + ca * t, B.beamY0 + sa * t);
}
function foundryBurn(B) { // one tick of the beam
  const p = G.player, R = FDRY.beamW;
  if (!p.dead && p.dropT <= 0 && p.jumpT <= 0 && p.diveT <= 0 && foundrySeg2(B, p.x, p.y) < (R + p.r) ** 2) { G.stat.fire = 0.5; hurtPlayer(FDRY.beamDmg, true, B.beamX0, B.beamY0, 'the Escheat furnace beam'); G.shake = Math.max(G.shake, 4); }
  G.ally = true; // it doesn't look who stands in the way: its own Bailiffs burn too
  for (let i = 0, n = G.aliens.length; i < n; i++) { const a = G.aliens[i]; if (a.hp <= 0 || a.colo || a.under || a.emerge > 0 || foundrySeg2(B, a.x, a.y) > (R + a.r) ** 2) continue; damageAlien(a, 55, Math.cos(B.beamA) * 200, Math.sin(B.beamA) * 200, true, 4); }
  G.ally = false;
  const h = B.beamHit; if (h && h.d && h.maxHp && EMP.list.includes(h)) empHurt(h, 16 * G.diff.dmg, B.beamX, B.beamY, true);
}
function foundryFire(x, y, r, life, src) { G.fires.push({ x, y, r, life, max: life, src, esc: 1 }); } // esc: its own parts don't burn in it (05-callins)

BOSS_ATK.foundry.push(
  { id: 'stomp', cd: 6,
    w: (B, p, dist) => dist < 230 ? 3 : 1.4,
    can: (B, p, dist) => !foundryBelly(B) && dist < 350 && !(B.legBroke[0] && B.legBroke[1]),
    start(B) { B.busy = true; B.st = { n: B.phase >= 3 ? 2 : 1 }; foundryStompZone(B, 1.2); },
    step(B, dt) {
      const s = B.st; s.t += dt;
      if (!s.done) { const f = s.t / s.T; B.rearUp = f < 0.7 ? foundryEase(f / 0.7) : f < 0.88 ? 1 : 1 - ((f - 0.88) / 0.12) ** 2; if (B.rearUp < 0) B.rearUp = 0; return false; }
      B.rearUp = 0;
      if (s.n > 0) { if (s.t > 0.35) foundryStompZone(B, 0.95); return false; }
      return s.t > 0.5;
    },
    stop(B) { B.busy = false; } },
  { id: 'beam', cd: 9,
    w: (B, p, dist) => (dist > 240 ? 2.2 : 1) * (B.gunDead ? 1.4 : 1),
    can: (B, p, dist) => !foundryBelly(B) && dist < 640 && dist > 90 && Math.abs(angDiff(B.ang, Math.atan2(p.y - B.y, p.x - B.x))) < 1.1,
    start(B, p) {
      B.busy = true; const an = Math.atan2(p.y - B.y, p.x - B.x), off = angDiff(B.ang, an);
      B.beamDir = Math.abs(off) > 0.5 ? (off > 0 ? -1 : 1) : Math.random() < 0.5 ? 1 : -1; // starts on the outer side when the soldier stands wide
      B.bm = { t: 0, T: bossTell(1.25), fire: 0, n: B.phase >= 3 ? 2 : 1, tick: 0, ft: 0 }; B.beamTell = 1; foundryAim(B, p);
      AU.play('spinup', 0, B.x, B.y); AU.play('chargeready', 0, B.x, B.y); AU.play('heavyservo', 0, B.x, B.y);
    },
    step(B, dt, p) {
      const m = B.bm; m.t += dt;
      if (!B.beamOn) { // charging: the aim follows for the first half, then it is fixed
        B.beamTell = clamp(1 - m.t / m.T, 0, 1);
        if (!m.fire && m.t < m.T * 0.5) foundryAim(B, p);
        foundryBeamAt(B); AU.loop('chargehum', 0.9, B.x, B.y); AU.tune('chargehum', 1 - B.beamTell);
        if (m.end) { B.beamTell = 0; return m.t > 0.4; }
        if (m.t >= m.T) { B.beamOn = true; B.beamTell = 0; m.t = 0; m.fire++; m.tick = 0; AU.play('chargefire', 0, B.x, B.y); G.shake = Math.max(G.shake, 7); }
        return false;
      }
      B.beamA += B.beamDir * FDRY.beamSpin[B.phase - 1] * dt; foundryBeamAt(B);
      AU.loop('laser', 1, B.beamX, B.beamY); AU.loop('flame', 0.8, B.x, B.y);
      m.tick -= dt; if (m.tick <= 0) { m.tick += FDRY.tick; foundryBurn(B); }
      m.ft -= dt;
      if (m.ft <= 0) { // what it touches burns for a while
        m.ft = 0.2; foundryFire(B.beamX, B.beamY, 24, 3 + B.phase * 0.5, 'the Escheat furnace fire'); decal(B.beamX, B.beamY, 17, '', 2);
        if (B.beamL > 240) foundryFire(B.beamX0 + Math.cos(B.beamA) * B.beamL * rand(0.4, 0.85), B.beamY0 + Math.sin(B.beamA) * B.beamL * rand(0.4, 0.85), 18, 2.2, 'the Escheat furnace fire');
      }
      const n = fxOn() ? 3 : 1;
      for (let i = 0; i < n; i++) { const a = B.beamA + Math.PI + rand(-1.3, 1.3), s = rand(120, 380), q = part(B.beamX, B.beamY, Math.cos(a) * s, Math.sin(a) * s, rand(0.25, 0.5), rand(1.2, 2), i % 2 ? '#ffe6a0' : '#ff8a3a', 0.9); q.kind = 5; }
      if (Math.random() < dt * 14) { const q = part(B.beamX, B.beamY, rand(-20, 20), -rand(30, 60), rand(1.2, 2), 9, 'rgba(40,34,30,.4)', 0.97, 18); q.kind = 3; }
      if (m.t < FDRY.beamT) return false;
      B.beamOn = false; m.t = 0;
      if (m.fire < m.n) { m.T = bossTell(0.7); B.beamTell = 1; B.beamDir *= -1; AU.play('chargewarn', 0, B.x, B.y); } // and back again
      else { m.end = true; m.T = 1; AU.play('vent', 0, B.x, B.y); }
      return false;
    },
    stop(B) { B.beamOn = false; B.beamTell = 0; B.busy = false; } },
  { id: 'mortar', ph: 2, cd: 10,
    w: (B, p, dist) => !B.mtN ? 30 : (dist > 380 ? 2.6 : 1.4) * (B.gunDead ? 1.4 : 1),
    can: (B, p, dist) => dist < 1400,
    start(B, p, dist) {
      B.mtN++; const u = 1 / (dist || 1), back = Math.min(300, Math.max(0, dist - 130)); // the first one falls short, the rest walk up to him
      B.mt = { n: FDRY.shells[B.phase - 1] + (G.diffIdx >= 3 ? 2 : 0), t: 0.5, k: 0, x: p.x - (p.x - B.x) * u * back, y: p.y - (p.y - B.y) * u * back };
      AU.play('fabpress', 0, B.x, B.y); AU.play('lockon', 0, B.x, B.y);
    },
    step(B, dt, p) {
      const m = B.mt; m.t -= dt;
      if (m.n > 0 && m.t <= 0) { m.t = B.phase >= 3 ? 0.21 : 0.27; m.n--; foundryLob(B, m, p); }
      return m.n <= 0 && !B.salvo.length;
    },
    stop(B) { if (B.dead) B.salvo.length = 0; } });

function foundryAim(B, p) { B.beamA = Math.atan2(p.y - B.y - Math.sin(B.ang) * FDRY.mask, p.x - B.x - Math.cos(B.ang) * FDRY.mask) - B.beamDir * FDRY.beamLead; B.beamA = B.ang + clamp(angDiff(B.ang, B.beamA), -1.75, 1.75); }
const foundryEase = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
function foundryLob(B, m, p) {
  const dx = p.x + p.vx * 0.35 - m.x, dy = p.y + p.vy * 0.35 - m.y, d = Math.hypot(dx, dy) || 1, st = Math.min(d, 78);
  if (m.k) { m.x += dx / d * st; m.y += dy / d * st; }
  const j = d < 60 ? 46 : 16, tx = m.x + rand(-j, j), ty = m.y + rand(-j, j), k = m.k++ % 3, c = FDRY.chim[k], ca = Math.cos(B.ang), sa = Math.sin(B.ang);
  const z = bossZone({ x: tx, y: ty, r: FDRY.shellR, tell: 1.25, dmg: FDRY.shellDmg, src: 'an Escheat mortar shell', own: B, keep: true, on: o => foundryShell(B, o) });
  B.salvo.push({ x0: B.x + ca * c[0] - sa * c[1], y0: B.y + sa * c[0] + ca * c[1], h0: 62, x: tx, y: ty, t: 0, T: z.tell, k, z });
  B.chT = B.chT || [0, 0, 0]; B.chT[k] = 0.25;
  AU.play('mortar', 0, B.x, B.y); addLight(B.x + ca * c[0] - sa * c[1], B.y + sa * c[0] + ca * c[1] - 50, 110, '255,150,70', 0.18, 0.7);
  for (let i = 0; i < (fxOn() ? 4 : 2); i++) { const q = part(B.x + ca * c[0] - sa * c[1], B.y + sa * c[0] + ca * c[1] - 58, rand(-30, 30), -rand(30, 90), rand(0.8, 1.4), 7, 'rgba(60,54,50,.5)', 0.95, 16); q.kind = 3; }
}
function foundryShell(B, z) { // one lands
  if (foundryDome()) z.got = true; // domes stop shells
  blastFx(z.x, z.y, 52); decal(z.x, z.y, 36, '', 4); AU.play('boom', 0, z.x, z.y);
  const p = G.player; G.shake = Math.max(G.shake, 7 * clamp(1.2 - Math.hypot(p.x - z.x, p.y - z.y) / 700, 0.1, 1));
  walkerBlast(z.x, z.y, z.r, 70); roverBlast(z.x, z.y, z.r, 70); empBlast(z.x, z.y, z.r, 90);
  if (B.phase >= 3 && Math.random() < 0.5) foundryFire(z.x, z.y, 28, 4, 'the Escheat furnace fire');
}

/* ---------- legs ---------- */
/* from coloHit: a hit on a leg wears that leg down. Explosions count most, light rounds not at all. Returns what the boss loses on top */
function foundryLegHit(B, i, dmg, pen) {
  if (!B.legHp || B.legBroke[i]) return 0;
  const f = pen < 3 ? 0 : BOSS_BLAST.on ? 1.4 : pen >= 4 ? 1 : 0.5;
  B.legHp[i] -= Math.min(dmg * f * (B.phaseT > 0 ? BOSS_K.soak : 1), B.legMax * FDRY.legMax);
  if (B.legHp[i] > 0) return 0;
  foundryLegBreak(B, i); return B.max * FDRY.legTake;
}
function foundryLegBreak(B, i) {
  B.legHp[i] = 0; B.legBroke[i] = true;
  const L = B.legs[i], f = B.feet[i]; f.t = 0;
  blastFx(L.x, L.y, 60); AU.play('fracture', 0, L.x, L.y); AU.play('mdie', 1, L.x, L.y); G.shake = Math.max(G.shake, 10);
  for (let k = 0; k < (fxOn() ? 16 : 8); k++) { const a = Math.random() * TAU, s = rand(80, 260), q = part(L.x, L.y, Math.cos(a) * s, Math.sin(a) * s, rand(1, 1.8), rand(2.5, 4.5), k % 3 ? '#4a5058' : '#8a949e', 0.95); q.kind = 1; q.h = 20; q.vh = rand(140, 380); }
  if (B.stag > 0) B.stag = B.stagMax = Math.max(B.stag, 4); // already down: it stays down a little longer
  else B.legPend = 1;
  if (!B.awake) coloWake(B);
}

/* ---------- the ground it walks on ---------- */
function foundryCrush(B, x, y, r) { // boulders it treads on break
  const w = G.world, cut = w.rocks.filter(k => k.r <= FDRY.crush && !k.keep && d2(x, y, k.x, k.y) < (k.r * 0.85 + r) ** 2); if (!cut.length) return 0;
  outCutRocks(w, cut);
  for (const k of cut) {
    AU.play('fracture', 0, k.x, k.y); AU.play('crash', 0, k.x, k.y); decal(k.x, k.y, k.r * 0.8, '', 4);
    const n = fxOn() ? 16 : 8, dc = 'rgba(' + hexRgb(w.pal.ground) + ',.5)';
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, s = rand(60, 260), q = part(k.x + rand(-0.5, 0.5) * k.r, k.y + rand(-0.5, 0.5) * k.r, Math.cos(a) * s, Math.sin(a) * s, rand(1.2, 2.2), rand(3, 7), i % 2 ? w.pal.pebble || '#4a4440' : w.pal.rockTop || '#6a6258', 0.96); q.kind = 1; q.h = 8; q.vh = rand(120, 340); }
    for (let i = 0; i < n / 2; i++) { const a = Math.random() * TAU, q = part(k.x, k.y, Math.cos(a) * 110, Math.sin(a) * 110, rand(1, 1.6), k.r * 0.4, dc, 0.93, 22); q.kind = 3; }
    if (typeof GT !== 'undefined' && GT.map) for (const T of [GT.job, ...GT.map.values()]) if (T && (T.tx == null || (Math.abs((T.tx + 0.5) * GT.S - k.x) < GT.S / 2 + k.r * 4 && Math.abs((T.ty + 0.5) * GT.S - k.y) < GT.S / 2 + k.r * 4))) T.stale = true; // its shadow and rubble are baked into the ground
  }
  return cut.length;
}
function foundryClear(B, o) { // where a foot comes down: never on a boulder it can't break
  for (const k of rocksAt(o.x, o.y)) { if (k.r <= FDRY.crush && !k.keep) continue; const rr = k.r + 16, dx = o.x - k.x, dy = o.y - k.y, d = Math.hypot(dx, dy) || 1; if (d < rr) { o.x = k.x + dx / d * rr; o.y = k.y + dy / d * rr; } }
}
function foundrySteer(B, want) { // turns the way it wants to go round big boulders ahead
  let bx = Math.cos(want), by = Math.sin(want);
  const see = k => {
    const dx = B.x - k.x, dy = B.y - k.y, d = Math.hypot(dx, dy) || 1, far = d - k.r - B.d.r; if (far > 110) return;
    const f = clamp(1 - far / 110, 0, 1) * 1.6, s = -dy * bx + dx * by > 0 ? 1 : -1; // away from it, and past it on the nearer side
    if (dx * bx + dy * by > d * 0.3) return; // already behind
    bx += dx / d * f - dy / d * s * f * 0.8; by += dy / d * f + dx / d * s * f * 0.8;
  };
  for (const k of G.world.rocks) if (k.r > FDRY.crush || k.keep) see(k);
  const A = G.world.arena; if (A) for (const l of FDRY.cover) for (const q of A[l] || []) if (q.r > 0 && !q.down && (B.phase < 3 || l !== 'stones')) see(q); // it walks through the stones in its last phase
  return Math.atan2(by, bx);
}
function foundrySolid(B, p) { // solid hull: pushes the soldier (or his rover) out, along the hull when a boulder or wall is in the way
  const o = p.car || p; if (p.dead || p.jumpT > 0) return;
  const rr = B.d.r + (p.car ? 18 : p.r), ex = o.x - B.x, ey = o.y - B.y; if (ex * ex + ey * ey >= rr * rr) return;
  const a0 = Math.atan2(ey, ex), w = G.world, r = p.car ? 18 : p.r; let a = a0;
  for (let i = 0; i < 24; i++) { a = a0 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.26; const x = B.x + Math.cos(a) * (rr + 1), y = B.y + Math.sin(a) * (rr + 1); if (x > r && y > r && x < w.W - r && y < w.H - r && !rockHit(x, y, r + 1) && !EMP.list.some(e => e.hp > 0 && empDist2(e, x, y) < (r + (e.d.th || e.d.r || 0)) ** 2)) break; if (i === 23) a = a0; }
  o.x = B.x + Math.cos(a) * rr; o.y = B.y + Math.sin(a) * rr; if (p.car) { p.x = o.x; p.y = o.y; }
}
function foundryFeet(B, dt, walk) { // diagonal pairs step in turn when a foot falls behind its home spot; a broken one is dragged
  for (let i = 0; i < 4; i++) {
    const f = B.feet[i], h = foundryFootHome(B, i);
    if (B.legBroke[i]) {
      const dx = f.x - h.x, dy = f.y - h.y, d = Math.hypot(dx, dy); f.t = 0; B.lift[i] = 0;
      if (d > 36) { f.x = h.x + dx / d * 36; f.y = h.y + dy / d * 36; f.drag = (f.drag || 0) + d - 36; if (f.drag > 9) { f.drag = 0; decal(f.x, f.y, 9, '', 2); for (let k = 0; k < 3; k++) { const q = part(f.x, f.y, dx / d * rand(40, 150) + rand(-60, 60), dy / d * rand(40, 150) + rand(-60, 60), rand(0.2, 0.45), rand(1.1, 1.8), k ? '#ffb050' : '#fff0b0', 0.9); q.kind = 5; } if (Math.random() < 0.2) AU.play('metalhit', 0, f.x, f.y); } }
      continue;
    }
    if (f.t > 0) {
      f.t = Math.min(1, f.t + dt / (B.phase >= 3 ? 0.32 : 0.42)); const e = f.t * f.t * (3 - 2 * f.t);
      f.x = f.fx + (f.tx - f.fx) * e; f.y = f.fy + (f.ty - f.fy) * e;
      if (f.t >= 1) { f.t = 0; f.x = f.tx; f.y = f.ty; foundryStep(B, f); }
    } else if (walk) {
      const other = B.feet[3 - i];
      if (d2(f.x, f.y, h.x, h.y) > 40 * 40 && !(other && other.t > 0) && !B.feet.some((g, j) => j !== i && j !== 3 - i && g.t > 0)) {
        f.fx = f.x; f.fy = f.y; const o = { x: h.x + Math.cos(B.ang) * 26, y: h.y + Math.sin(B.ang) * 26 }; foundryClear(B, o); f.tx = o.x; f.ty = o.y; f.t = 0.001;
      }
    }
    B.lift[i] = Math.max(f.t > 0 ? Math.sin(f.t * Math.PI) : 0, i < 2 ? B.rearUp * 1.5 : 0);
  }
}
function updateFoundry(B, dt, p, alive) {
  const d = B.d, w = G.world, dx = p.x - B.x, dy = p.y - B.y, dist = Math.hypot(dx, dy) || 1, spd = G.diff ? G.diff.speed || 1 : 1, ph = B.phase - 1;
  for (let i = B.salvo.length - 1; i >= 0; i--) { const s = B.salvo[i]; s.t = s.z.t; if (s.z.done || !BOSS_Z.includes(s.z)) B.salvo.splice(i, 1); }
  if (B.chT) for (let i = 0; i < 3; i++) B.chT[i] = Math.max(0, B.chT[i] - dt);
  if (B.brittle > 0 && B.brittle === B.britL) B.brittle = Math.max(0, B.brittle - dt); // unless the arena counted it down already this step
  B.britL = B.brittle; if (ph >= 2) B.hot = Math.min(1, B.hot + dt / BOSS_K.roar);
  if (B.legPend && !(B.phaseT > 0)) { B.legPend = 0; B.stagCd = 0; bossStagger(B, 6, 'Leg broken'); }
  if (B.stag > 0) { // on its knees: nothing works
    B.kneel = B.stag; B.rearUp = Math.max(0, B.rearUp - dt * 4); foundryFeet(B, dt, false); foundryPlace(B); foundrySolid(B, p);
    if (Math.random() < dt * 9) { const a = Math.random() * TAU, q = part(B.x + Math.cos(a) * 45, B.y + Math.sin(a) * 45 - 14, rand(-40, 40), -rand(40, 90), rand(0.9, 1.5), 7, 'rgba(210,205,200,.35)', 0.95, 18); q.kind = 3; } // steam
    return;
  }
  const roar = B.phaseT > 0;
  if (roar) { const f = B.phaseT / BOSS_K.roar; B.rearUp = 0.5 * Math.sin(Math.PI * clamp(f, 0, 1)); } else if (!B.atk) B.rearUp = Math.max(0, B.rearUp - dt * 4);
  // attacks: one at a time; a stomp or a beam never starts while the belly is open
  const run = B.awake && bossStep(B, dt, p, alive); if (!run) B.busy = false;
  if (!run && B.awake && alive && !roar) {
    if (B.wasAtk) { const g = FDRY.gap[ph]; B.atkGap = rand(g[0], g[1]) * [1.2, 1, 0.92, 0.85][G.diffIdx || 0] * (B.gunDead ? ph >= 2 ? 0.75 : 0.9 : 1); }
    B.atkGap -= dt;
    if (B.atkGap <= 0) { if (bossStart(B, bossPick(B, p, dist), p, dist)) B.burst = 0; else B.atkGap = 0.5; }
  }
  B.wasAtk = !!B.atk;
  const busy = B.busy, br = foundryBroke(B);
  // walking: patrols round its lair until it wakes, then closes in and stands its ground
  let tx, ty, v = (B.awake ? FDRY.speed[ph] : d.speed) * spd * FDRY.legWalk[br];
  if (!B.awake || !alive) { const c = B.lair || B, an = B.wp + B.t * 0.08; tx = c.x + Math.cos(an) * 380; ty = c.y + Math.sin(an) * 380; v *= 0.6; }
  else { tx = p.x; ty = p.y; if (dist < FDRY.near[ph]) v = 0; }
  if (B.open > 0 || busy || roar) v = 0; // stands still while it unloads, stomps, burns or roars
  if (B.atk) v *= 0.5;
  const face = Math.atan2(ty - B.y, tx - B.x), want = v > 0 ? foundrySteer(B, face) : face;
  const turn = busy || roar ? 0 : FDRY.turn[ph] * FDRY.legTurn[br];
  B.ang += clamp(angDiff(B.ang, want), -turn * dt, turn * dt);
  if (v > 0 && Math.abs(angDiff(B.ang, want)) < 0.9) { B.x += Math.cos(B.ang) * v * dt; B.y += Math.sin(B.ang) * v * dt; } else v = 0;
  if (B.boss && w.arena && w.arena.R) { const a = w.arena, R = a.R - 70, ax = B.x - a.x, ay = B.y - a.y, l = Math.hypot(ax, ay); if (l > R) { B.x = a.x + ax / l * R; B.y = a.y + ay / l * R; } } // it doesn't leave its arena
  B.x = clamp(B.x, 160, w.W - 160); B.y = clamp(B.y, 160, w.H - 160);
  foundryFeet(B, dt, true);
  foundrySolid(B, p);
  if (B.hot > 0.5 && v > 0 && (B.trailT -= dt) <= 0) { B.trailT = 0.6; foundryFire(B.x - Math.cos(B.ang) * 84 + rand(-14, 14), B.y - Math.sin(B.ang) * 84 + rand(-14, 14), 28, 5, 'the Escheat fire trail'); }
  if (B.hot > 0 && Math.random() < dt * 14 * B.hot) { const a = Math.random() * TAU, q = part(B.x + Math.cos(a) * 40, B.y + Math.sin(a) * 40 - 24, rand(-20, 20), -rand(40, 90), rand(0.8, 1.6), rand(1.2, 2), Math.random() < 0.5 ? '#ffb050' : '#ff6a2a', 0.96); q.kind = 7; }
  if (!B.awake) { foundryPlace(B); return; }
  // chin gun: turns on its own and fires 5-bolt bursts; silent during a stomp or a beam
  if (!B.gunDead && alive) {
    const gx = B.x + Math.cos(B.ang) * 72, gy = B.y + Math.sin(B.ang) * 72, ga = Math.atan2(p.y - gy, p.x - gx);
    B.gunA += clamp(angDiff(B.gunA, ga), -1.3 * dt, 1.3 * dt);
    if (Math.abs(angDiff(B.gunA, B.ang)) > 1.2) B.gunA = B.ang + Math.sign(angDiff(B.ang, B.gunA)) * 1.2; // traverse limit
    if (busy || roar) { B.burst = 0; B.gunT = Math.max(B.gunT, 0.8); } else B.gunT -= dt;
    if (B.burst > 0) {
      if (B.gunT <= 0) { B.gunT = 0.11; B.burst--; const mx = gx + Math.cos(B.gunA) * 18, my = gy + Math.sin(B.gunA) * 18; const b = fireBullet(mx, my, B.gunA + rand(-0.06, 0.06), 640, 14, 1, 1.4, null, HBOLT_COL); if (b) b.src = 'the Escheat chin gun'; addLight(mx, my, 80, '255,90,50', 0.3, 0.6); AU.play('hbolt', 0, mx, my); if (B.burst <= 0) B.gunT = 2.2 * rand(0.85, 1.2); }
    } else if (B.gunT <= 0 && dist < 720 && Math.abs(angDiff(B.gunA, ga)) < 0.2) { B.gunT = B.gunT2 = 0; if (lineOfSight(gx, gy, p.x, p.y)) { B.burst = 5; AU.play('spinup', 0, gx, gy); } else B.gunT = 0.6; }
  }
  // belly drops: an alarm and a red ring, then the belly opens and a squad drops out
  B.dropT -= dt;
  if (B.tell > 0) { B.tell -= dt; if (B.tell <= 0) { B.open = 3; B.spawned = 0; B.next = 0.5; AU.play('fabpress', 0, B.x, B.y); } }
  else if (B.open > 0) {
    B.open -= dt; B.next -= dt;
    const want2 = 4 + (G.level >= 9 ? 1 : 0) + (G.diffIdx >= 2 ? 1 : 0);
    if (B.next <= 0 && B.spawned < want2) {
      B.next = 0.3; B.spawned++;
      const type = B.spawned === 3 && G.level >= 8 ? 'shear' : 'bailiff';
      const sd = B.spawned % 2 ? 1 : -1, oa = B.ang + sd * Math.PI / 2 + rand(-0.5, 0.5), od = d.r + 14; // drops out under the flanks, clear of the hull
      const a = spawnAlien(type, B.x + Math.cos(oa) * od, B.y + Math.sin(oa) * od, true, true);
      if (a) { a.emerge = 0.55; a.dropIn = true; a.esc = B; }
    }
    if (B.open <= 0) { B.dropT = d.gap * (G.diff ? G.diff.wave : 1) * rand(0.9, 1.15) * (ph >= 2 ? 1.3 : 1); B.atkGap = Math.max(B.atkGap, 1.2); }
  } else if (B.dropT <= 0 && !B.atk && !roar && alive && dist < 1100) {
    let mine = 0; for (const a of G.aliens) if (a.esc === B && a.hp > 0) mine++;
    if (mine < 7 || B.called) { B.tell = 1.3; B.called = false; AU.play('dropalarm', 0, B.x, B.y); } else B.dropT = 4;
  }
  foundryPlace(B);
}
function foundryStep(B, f) { // a foot comes down
  const p = G.player, pd = Math.hypot(p.x - f.x, p.y - f.y);
  AU.play('mstep', 2.2, f.x, f.y); decal(f.x, f.y, 18, '', 4); foundryCrush(B, f.x, f.y, 14);
  if (pd < 700) G.shake = Math.max(G.shake, 4 * (1 - pd / 700));
  coloDirt(f.x, f.y, 4, 90);
  if (B.awake) coloSmash(B, f.x, f.y, 26, B.d.dmg, 'an Escheat foot');
}
function foundryPlace(B) {
  if (!B.legHp) foundryKit(B);
  const ca = Math.cos(B.ang), sa = Math.sin(B.ang);
  B.body.x = B.x; B.body.y = B.y; B.body.ang = B.ang;
  for (let i = 0; i < 4; i++) { const L = B.legs[i], f = B.feet[i], h = foundryFootHome(B, i); L.x = (f.x * 2 + (h.x + B.x) / 2) / 3; L.y = (f.y * 2 + (h.y + B.y) / 2) / 3; L.ang = B.ang; }
  if (B.gun.hp > 0) { B.gun.x = B.x + ca * 72; B.gun.y = B.y + sa * 72; B.gun.ang = B.gunA; }
}

/* ---------- drawing (top-down; the 2.5D factory is 09b-escheat25) ----------
   The hull is a few flat sheets drawn once into canvases (FDS) and stacked with a small lift each, so it stands up off the ground;
   light and shade are laid over them in world space, so they don't turn with the hull. */
const FDS = { K: 4, W: 176, H: 128, S: null }; // sheets: K px per unit, centred on the hull
const FD_HULL = [60, -34, 72, -20, 74, -8, 74, 8, 72, 20, 60, 34, 30, 42, -44, 42, -62, 30, -68, 14, -68, -14, -62, -30, -44, -42, 30, -42];
const FD_DECK = [44, -24, 50, -12, 50, 12, 44, 24, 6, 30, 0, 38, -36, 38, -44, 28, -48, 12, -48, -12, -44, -28, -36, -38, 0, -38, 6, -30];
function fdPoly(g, P, k) { g.beginPath(); for (let i = 0; i < P.length; i += 2) g[i ? 'lineTo' : 'moveTo'](P[i] * (k || 1), P[i + 1] * (k || 1)); g.closePath(); }
function foundrySheets() {
  if (FDS.S) return FDS.S;
  const K = FDS.K, S = {}, r = mulberry32(0xf0d), mk = f => { const c = fxCanvas(FDS.W * K, FDS.H * K), g = c.getContext('2d'); g.setTransform(K, 0, 0, K, FDS.W / 2 * K, FDS.H / 2 * K); g.lineJoin = 'round'; f(g); return c; };
  const grime = (g, n, x0, x1, y0, y1) => { // streaks, chips and rust, only on what is painted already
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0), l = 2 + r() * 9; g.fillStyle = r() < 0.55 ? 'rgba(16,14,12,' + (0.08 + r() * 0.16) + ')' : r() < 0.6 ? 'rgba(130,72,34,' + (0.08 + r() * 0.18) + ')' : 'rgba(220,226,232,' + (0.05 + r() * 0.1) + ')'; g.beginPath(); g.ellipse(x, y, l, 0.5 + r() * 1.6, r() < 0.7 ? 0 : r() * 3, 0, TAU); g.fill(); }
    g.globalCompositeOperation = 'source-over';
  };
  const seam = (g, L, w) => { g.lineWidth = w || 0.9; g.strokeStyle = 'rgba(9,11,14,.75)'; g.beginPath(); for (const s of L) { g.moveTo(s[0], s[1]); for (let i = 2; i < s.length; i += 2) g.lineTo(s[i], s[i + 1]); } g.stroke(); g.save(); g.translate(0.5, 0.7); g.lineWidth = 0.4; g.strokeStyle = 'rgba(210,220,230,.28)'; g.stroke(); g.restore(); };
  const rivets = (g, x0, y0, x1, y1, n) => { for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; g.fillStyle = 'rgba(8,10,12,.7)'; g.beginPath(); g.arc(x + 0.3, y + 0.4, 0.9, 0, TAU); g.fill(); g.fillStyle = '#9aa4ae'; g.beginPath(); g.arc(x, y, 0.6, 0, TAU); g.fill(); } };
  const box = (g, x, y, w, h, c) => { g.fillStyle = 'rgba(6,8,10,.55)'; g.fillRect(x - 0.6, y - 0.4, w + 2.2, h + 2.4); g.fillStyle = c; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(225,232,240,.2)'; g.fillRect(x, y, w, 0.8); g.fillRect(x, y, 0.8, h); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, y + h - 0.9, w, 0.9); };
  S.dark = mk(g => { g.fillStyle = '#12151a'; fdPoly(g, FD_HULL); g.fill(); });
  S.deckDark = mk(g => { g.fillStyle = '#171b20'; fdPoly(g, FD_DECK); g.fill(); });
  S.white = mk(g => { g.fillStyle = '#fff'; fdPoly(g, FD_HULL); g.fill(); });
  S.hull = mk(g => { // the armoured shoulder: slabs round the edge, hazard paint on the flanks, the rear grate
    g.fillStyle = '#59626c'; fdPoly(g, FD_HULL); g.fill(); g.save(); g.clip();
    g.fillStyle = '#47505a'; g.fillRect(-70, -31, 126, 62); g.fillStyle = '#6a747e'; for (const s of [-1, 1]) { g.fillRect(-40, s > 0 ? 34 : -42, 34, 8); g.fillRect(0, s > 0 ? 34 : -42, 26, 8); }
    for (const s of [-1, 1]) { g.save(); g.beginPath(); g.rect(30, s > 0 ? 27 : -40, 27, 13); g.clip(); g.fillStyle = '#c49a1e'; g.fillRect(30, -44, 30, 88); g.fillStyle = '#1a1c1f'; for (let k = -2; k < 9; k++) { g.beginPath(); const x = 26 + k * 6.4; g.moveTo(x, s * 26); g.lineTo(x + 3.2, s * 26); g.lineTo(x + 11, s * 42); g.lineTo(x + 7.8, s * 42); g.fill(); } g.restore(); }
    seam(g, [[-44, -42, -40, -30, 30, -30, 60, -34], [-44, 42, -40, 30, 30, 30, 60, 34], [-6, -42, -6, -30], [-6, 42, -6, 30], [-26, -42, -26, -30], [-26, 42, -26, 30], [30, -42, 30, -26], [30, 42, 30, 26], [58, -32, 58, 32]]);
    rivets(g, -42, -40, 26, -40, 14); rivets(g, -42, 40, 26, 40, 14); rivets(g, 62, -28, 71, -10, 4); rivets(g, 62, 28, 71, 10, 4);
    grime(g, 150, -70, 74, -44, 44); g.restore();
    g.fillStyle = '#0c0e10'; g.beginPath(); g.arc(-58, 0, 15, 0, TAU); g.fill(); g.strokeStyle = '#7c868f'; g.lineWidth = 2.6; g.stroke(); g.strokeStyle = 'rgba(8,10,12,.8)'; g.lineWidth = 0.8; g.stroke(); // the furnace core's mouth
    g.lineWidth = 1.4; g.strokeStyle = '#0b0d10'; fdPoly(g, FD_HULL); g.stroke();
  });
  S.bars = mk(g => { g.strokeStyle = '#20262c'; g.lineWidth = 2.6; g.beginPath(); for (let k = -9; k <= 9; k += 6) { const w = Math.sqrt(196 - k * k); g.moveTo(-58 - w, k); g.lineTo(-58 + w, k); } g.stroke(); g.strokeStyle = '#737d87'; g.lineWidth = 0.8; g.stroke(); }); // grate over the core
  S.deck = mk(g => { // the furnace house on top: plates, ducts, a gantry, the belly shaft's rim, three chimney footings
    g.fillStyle = '#6b757f'; fdPoly(g, FD_DECK); g.fill(); g.save(); g.clip();
    g.fillStyle = '#5b646e'; g.fillRect(-46, -14, 96, 28); g.fillStyle = '#78828c'; g.fillRect(16, -22, 26, 44);
    seam(g, [[-48, -17, 50, -17], [-48, 17, 50, 17], [16, -30, 16, 30], [-8, -38, -8, -17], [-8, 38, -8, 17], [33, -24, 33, 24], [-30, -38, -30, -17], [-30, 38, -30, 17]]);
    for (const s of [-1, 1]) { box(g, -6, s > 0 ? 21 : -29, 16, 8, '#4c555e'); g.strokeStyle = 'rgba(8,10,12,.7)'; g.lineWidth = 0.9; g.beginPath(); for (let x = -4; x < 9; x += 2.4) { g.moveTo(x, s > 0 ? 22 : -28); g.lineTo(x, s > 0 ? 28 : -22); } g.stroke(); } // louvres
    g.strokeStyle = '#2b3138'; g.lineWidth = 5; g.beginPath(); g.moveTo(-22, 22); g.lineTo(-6, 13); g.lineTo(22, 13); g.moveTo(-18, -31); g.lineTo(-12, -13); g.lineTo(14, -13); g.stroke(); g.strokeStyle = '#8d97a1'; g.lineWidth = 2.6; g.stroke(); g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 0.7; g.stroke(); // ducts
    rivets(g, -44, -14, 46, -14, 18); rivets(g, -44, 14, 46, 14, 18); rivets(g, 18, -26, 42, -21, 5); rivets(g, 18, 26, 42, 21, 5);
    grime(g, 130, -50, 50, -40, 40);
    g.fillStyle = 'rgba(12,10,9,.4)'; for (const c of FDRY.chim) { g.beginPath(); g.arc(c[0], c[1], 15, 0, TAU); g.fill(); } // soot
    g.restore(); g.lineWidth = 1.2; g.strokeStyle = '#0d1013'; fdPoly(g, FD_DECK); g.stroke();
    g.fillStyle = '#c49a1e'; g.fillRect(-29, -19, 46, 2); g.fillRect(-29, 17, 46, 2); g.fillStyle = '#0b0d0f'; g.fillRect(-27, -17, 42, 34); g.strokeStyle = '#8a949e'; g.lineWidth = 1.2; g.strokeRect(-27, -17, 42, 34);
  });
  S.door = mk(g => { g.fillStyle = '#525b65'; g.fillRect(-26, 0, 40, 16); g.fillStyle = '#c49a1e'; g.fillRect(-26, 0, 40, 2.6); g.fillStyle = '#17191c'; for (let x = -25; x < 14; x += 5) g.fillRect(x, 0, 2.5, 2.6); seam(g, [[-12, 3, -12, 16], [1, 3, 1, 16], [-26, 9, 14, 9]]); rivets(g, -24, 14, 12, 14, 8); grime(g, 14, -26, 14, 0, 16); }); // one half of the belly hatch
  S.mask = mk(g => { // the furnace mask: a riveted hood with a mouth full of bars
    g.fillStyle = '#39414a'; fdPoly(g, [42, -22, 62, -20, 76, -13, 79, -6, 79, 6, 76, 13, 62, 20, 42, 22, 38, 14, 38, -14]); g.fill(); g.strokeStyle = '#0b0d10'; g.lineWidth = 1.3; g.stroke();
    g.fillStyle = '#7f8993'; fdPoly(g, [44, -18, 60, -16, 66, -9, 52, -6, 44, -8]); g.fill(); fdPoly(g, [44, 18, 60, 16, 66, 9, 52, 6, 44, 8]); g.fill(); g.fillStyle = '#626c76'; g.fillRect(42, -5, 16, 10);
    seam(g, [[44, -8, 52, -6, 66, -9], [44, 8, 52, 6, 66, 9]]); rivets(g, 45, -16, 58, -14.5, 4); rivets(g, 45, 16, 58, 14.5, 4); grime(g, 22, 40, 78, -20, 20);
    g.fillStyle = '#080808'; fdPoly(g, [64, -12, 75, -9, 77, 0, 75, 9, 64, 12, 61, 6, 61, -6]); g.fill();
  });
  S.teeth = mk(g => { g.strokeStyle = '#23282e'; g.lineWidth = 2; g.beginPath(); for (let k = -8; k <= 8; k += 4) { g.moveTo(61, k * 0.9); g.lineTo(78, k); } g.stroke(); g.strokeStyle = '#8a949e'; g.lineWidth = 0.6; g.stroke(); });
  S.hot = mk(g => { // the plates glow along their seams when the furnace runs over
    const L = [[-44, -42, -40, -30, 30, -30, 60, -34], [-44, 42, -40, 30, 30, 30, 60, 34], [-6, -42, -6, -30], [-6, 42, -6, 30], [-26, -42, -26, -30], [-26, 42, -26, 30], [30, -42, 30, -26], [30, 42, 30, 26], [-48, -17, 50, -17], [-48, 17, 50, 17], [16, -30, 16, 30], [-8, -38, -8, -17], [-8, 38, -8, 17], [33, -24, 33, 24]];
    g.save(); fdPoly(g, FD_HULL); g.clip();
    const q = g.createRadialGradient(-20, 0, 6, -20, 0, 78); q.addColorStop(0, 'rgba(255,90,30,.5)'); q.addColorStop(0.6, 'rgba(220,50,20,.26)'); q.addColorStop(1, 'rgba(180,30,10,.08)'); g.fillStyle = q; g.fillRect(-90, -60, 180, 120);
    g.lineCap = 'round'; for (const [w, c] of [[7, 'rgba(255,60,20,.22)'], [3.4, 'rgba(255,120,40,.5)'], [1.2, 'rgba(255,225,160,.95)']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); for (const s of L) { g.moveTo(s[0], s[1]); for (let i = 2; i < s.length; i += 2) g.lineTo(s[i], s[i + 1]); } g.stroke(); }
    g.restore();
  });
  S.char = mk(g => { g.fillStyle = 'rgba(16,13,11,.5)'; fdPoly(g, FD_HULL); g.fill(); g.save(); g.clip(); for (let i = 0; i < 60; i++) { g.fillStyle = r() < 0.6 ? 'rgba(4,4,4,.4)' : 'rgba(120,64,30,.25)'; g.beginPath(); g.ellipse(-70 + r() * 145, -44 + r() * 88, 3 + r() * 14, 2 + r() * 7, r() * 3, 0, TAU); g.fill(); } g.restore(); });
  S.foot = mk(g => { // a clamp foot: three splayed claws round a turntable (drawn pointing along +x, away from the hull)
    for (const t of [-0.95, 0, 0.95]) { g.save(); g.rotate(t); g.fillStyle = 'rgba(8,10,12,.8)'; fdPoly(g, [2, -6.6, 15, -5.6, 22, -1.6, 22, 1.6, 15, 5.6, 2, 6.6]); g.fill(); g.fillStyle = '#5b656f'; fdPoly(g, [2, -5.4, 14.4, -4.6, 20.6, -1.2, 20.6, 1.2, 14.4, 4.6, 2, 5.4]); g.fill(); g.fillStyle = 'rgba(225,233,241,.26)'; fdPoly(g, [2, -5.4, 14.4, -4.6, 20.6, -1.2, 14, -2.2, 2, -2.6]); g.fill(); g.fillStyle = '#23292f'; g.fillRect(11.4, -4.6, 1.5, 9.2); g.restore(); }
    g.save(); g.rotate(Math.PI); g.fillStyle = '#434c55'; fdPoly(g, [2, -5, 13, -3.4, 13, 3.4, 2, 5]); g.fill(); g.restore();
    g.fillStyle = '#0d1013'; g.beginPath(); g.arc(0, 0, 10, 0, TAU); g.fill(); g.fillStyle = '#6a747e'; g.beginPath(); g.arc(0, 0, 8.8, 0, TAU); g.fill(); g.strokeStyle = '#c49a1e'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.stroke(); for (let i = 0; i < 8; i++) { g.fillStyle = '#22282e'; g.beginPath(); g.arc(Math.cos(i * 0.785) * 7, Math.sin(i * 0.785) * 7, 0.8, 0, TAU); g.fill(); } grime(g, 30, -14, 22, -16, 16);
  });
  S.shadow = mk(g => { const q = g.createRadialGradient(0, 0, 14, 0, 0, 62); q.addColorStop(0, 'rgba(3,5,9,.8)'); q.addColorStop(0.55, 'rgba(3,5,9,.55)'); q.addColorStop(1, 'rgba(3,5,9,0)'); g.fillStyle = q; g.fillRect(-88, -64, 176, 128); });
  S.gun = mk(g => { box(g, -11, -12, 22, 24, '#59626c'); g.fillStyle = '#c49a1e'; g.fillRect(-9, -12, 4, 24); for (const s of [-1, 1]) { box(g, 6, s * 6 - 3.5, 12, 7, '#39414a'); g.fillStyle = '#14171a'; g.fillRect(16, s * 6 - 2, 19, 4); g.fillStyle = '#7a848e'; g.fillRect(16, s * 6 - 1.4, 19, 0.9); g.fillStyle = '#2a3036'; g.fillRect(30, s * 6 - 3, 7, 6); } g.fillStyle = '#ff4a3a'; g.beginPath(); g.arc(2, 0, 2.4, 0, TAU); g.fill(); grime(g, 14, -11, 34, -12, 12); });
  return FDS.S = S;
}
const FD_FIRE = [[0, '#fffbe6'], [0.28, '#ffd070'], [0.6, 'rgba(255,110,30,.75)'], [1, 'rgba(255,60,10,0)']];
function fdGlow(x, y, r, a) { // a round furnace glow (additive)
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); for (const s of FD_FIRE) g.addColorStop(s[0], s[1]); ctx.globalAlpha = clamp(a, 0, 1); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
/* where the drawn hull stands: lift off the ground, how far the front is up, the lean toward broken legs */
function foundryPose(B) {
  const k = B.kneel > 0 ? clamp(Math.min(((B.stagMax || 6) - B.stag) * 4, B.stag * 1.6), 0, 1) : 0; let lx = 0, ly = 0;
  if (B.legBroke) for (let i = 0; i < 4; i++) if (B.legBroke[i]) { lx += i < 2 ? 1 : -1; ly += i % 2 ? 1 : -1; }
  return { kneel: k, lift: B.dead ? 8 : 24 - k * 15 - Math.min(2, foundryBroke(B)) * 3, rear: (B.rearUp || 0) * 50, lx: lx * (1.6 + k * 2), ly: ly * (1.6 + k * 2) };
}
function foundryXY(B, P, lx, ly, h) { // a point of the hull (h above its base) on the ground plane, as drawn
  const ca = Math.cos(B.ang), sa = Math.sin(B.ang), x = lx + P.lx, y = ly + P.ly;
  return [B.x + ca * x - sa * y, B.y + sa * x + ca * y - P.lift - h - P.rear * clamp((lx + 60) / 130, 0, 1.1)];
}
function foundryLeg(B, P, i, wreck) {
  const f = B.feet[i], sx = i < 2 ? 1 : -1, sy = i % 2 ? 1 : -1, ca = Math.cos(B.ang), sa = Math.sin(B.ang), bk = wreck || (B.legBroke && B.legBroke[i]), hot = wreck ? 0 : B.hot || 0;
  const [hx, hy] = foundryXY(B, P, sx * 34, sy * 34, 0), up = Math.max(0, B.lift[i] || 0) * 17, sq = P.kneel * 10, fx = f.x + (ca * sx * 0.5 - sa * sy) * sq, fy = f.y + (sa * sx * 0.5 + ca * sy) * sq - up;
  const o = bk ? 12 : 24, kx = (hx + fx) / 2 - sa * sy * o + ca * sx * 9, ky = (hy + fy) / 2 + ca * sy * o + sa * sx * 9 - (bk ? 8 : 26) + (wreck ? 14 : P.kneel * 12);
  const fl = B.legs[i].flash > 0 && !wreck, dead = bk || wreck;
  ctx.save(); ctx.translate(fx, fy); ctx.scale(1, 0.92); ctx.rotate(Math.atan2(fy + up - B.y, fx - B.x)); if (dead) ctx.globalAlpha = 0.95; ctx.drawImage(foundrySheets().foot, -FDS.W / 2, -FDS.H / 2, FDS.W, FDS.H); ctx.globalAlpha = 1; ctx.restore();
  ctx.lineCap = 'round';
  // shin, thigh: dark edge, plate, a lit top edge, the piston beside it
  const bar = (x0, y0, x1, y1, w, c) => { ctx.strokeStyle = '#0d1013'; ctx.lineWidth = w + 2.4; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.strokeStyle = fl ? '#fff' : c; ctx.lineWidth = w; ctx.stroke(); const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l, ny = (x1 - x0) / l, s = nx * -0.6 + ny * -0.8 > 0 ? 1 : -1, q = s * w * 0.28; ctx.strokeStyle = 'rgba(225,233,242,' + (dead ? 0.12 : 0.42) + ')'; ctx.lineWidth = w * 0.2; ctx.beginPath(); ctx.moveTo(x0 + nx * q, y0 + ny * q); ctx.lineTo(x1 + nx * q, y1 + ny * q); ctx.stroke(); ctx.strokeStyle = 'rgba(5,7,9,.35)'; ctx.lineWidth = w * 0.3; ctx.beginPath(); ctx.moveTo(x0 - nx * q, y0 - ny * q); ctx.lineTo(x1 - nx * q, y1 - ny * q); ctx.stroke(); };
  ctx.strokeStyle = '#1b2026'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(hx + ca * sx * 10, hy + sa * sx * 10); ctx.lineTo((kx + fx) / 2, (ky + fy) / 2); ctx.stroke(); ctx.strokeStyle = dead ? '#4a4540' : '#aab4be'; ctx.lineWidth = 2; ctx.stroke();
  bar(kx, ky, fx, fy, 10, dead ? '#34312e' : '#56606a'); bar(hx, hy, kx, ky, 13, dead ? '#3a3734' : '#66707a');
  const mx = (hx + kx) / 2, my = (hy + ky) / 2; if (!dead) { ctx.strokeStyle = '#c49a1e'; ctx.lineWidth = 13; ctx.lineCap = 'butt'; const l = Math.hypot(kx - hx, ky - hy) || 1; ctx.beginPath(); ctx.moveTo(mx - (kx - hx) / l * 2.4, my - (ky - hy) / l * 2.4); ctx.lineTo(mx + (kx - hx) / l * 2.4, my + (ky - hy) / l * 2.4); ctx.stroke(); }
  ctx.fillStyle = '#0d1013'; ctx.beginPath(); ctx.arc(kx, ky, 10, 0, TAU); ctx.fill(); ctx.fillStyle = dead ? '#2e2a27' : '#4c555e'; ctx.beginPath(); ctx.arc(kx, ky, 8.6, 0, TAU); ctx.fill(); ctx.fillStyle = dead ? '#46403a' : '#97a1ab'; ctx.beginPath(); ctx.arc(kx - 1.5, ky - 1.8, 4, 0, TAU); ctx.fill();
  const lh = B.legHp && !dead ? 1 - B.legHp[i] / B.legMax : 0; // the knee glows as the leg wears out; a broken one spits sparks
  if (lh > 0.25) fdGlow(kx, ky, 9 + lh * 9, lh * (0.6 + 0.3 * Math.sin(G.t * 11 + i)));
  if (hot > 0) fdGlow(kx, ky, 15, hot * 0.6);
  if (bk && !wreck) { fdGlow(kx, ky, 13, 0.45 + 0.35 * Math.sin(G.t * 23 + i * 2) * Math.sin(G.t * 7)); if (Math.random() < 0.12) { const a = Math.random() * TAU, q = part(kx, ky, Math.cos(a) * 110, Math.sin(a) * 110, rand(0.2, 0.4), 1.3, '#ffd890', 0.9); q.kind = 5; } }
  ctx.lineCap = 'butt';
}
/* on the ground under it: the hull's soft shadow (further off as the front rises), the legs' and the feet's */
function foundryShadow(B) {
  const S = foundrySheets(), P = foundryPose(B), a = B.dead ? 0.55 : 0.85, up = P.lift + P.rear * 0.5;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(B.x + up * 0.7, B.y + up * 0.55); ctx.rotate(B.ang); ctx.scale(1.5, 1.05); ctx.drawImage(S.shadow, -FDS.W / 2, -FDS.H / 2, FDS.W, FDS.H); ctx.restore();
  ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(3,5,9,.2)';
  for (let i = 0; i < 4; i++) {
    const f = B.feet[i], h = Math.max(0, B.lift[i] || 0) * 14, x = f.x + 5 + h, y = f.y + 5 + h * 0.6; ctx.beginPath(); ctx.moveTo(B.x + up * 0.7 + (f.x - B.x) * 0.4, B.y + up * 0.55 + (f.y - B.y) * 0.4); ctx.lineTo(x, y); ctx.lineWidth = 22; ctx.stroke(); ctx.lineWidth = 13; ctx.stroke();
    ctx.globalAlpha = 0.9 - h * 0.03; ctx.drawImage(S.shadow, x - 38, y - 21, 76, 42); ctx.globalAlpha = 1;
  }
  ctx.lineCap = 'butt';
}
function drawFoundry(B, wreck) {
  if (!B.legHp) foundryKit(B);
  const S = foundrySheets(), P = foundryPose(B), ca = Math.cos(B.ang), sa = Math.sin(B.ang), W = FDS.W, H = FDS.H, t = G.t, fl = B.flash > 0 && !wreck && SAVE.acc.flash > 0, hot = wreck ? 0 : B.hot || 0, rk = P.rear / 130;
  const place = h => { ctx.save(); ctx.translate(B.x, B.y - P.lift - h - P.rear * 60 / 130); ctx.transform(ca, sa - rk, -sa, ca, 0, 0); if (rk > 0) ctx.scale(1 + rk * 0.12, 1 + rk * 0.2); ctx.translate(P.lx, P.ly); }; // the front rises with rearUp
  const sheet = im => ctx.drawImage(im, -W / 2, -H / 2, W, H);
  const shade = (poly, k) => { // light from the top left, whatever way it faces
    const x = -0.6 * ca - 0.8 * sa, y = 0.6 * sa - 0.8 * ca, g = ctx.createLinearGradient(x * 62, y * 62, -x * 62, -y * 62); g.addColorStop(0, 'rgba(235,242,255,' + 0.3 * k + ')'); g.addColorStop(0.45, 'rgba(120,130,140,0)'); g.addColorStop(1, 'rgba(4,6,10,' + 0.55 * k + ')'); ctx.fillStyle = g; fdPoly(ctx, poly); ctx.fill();
  };
  for (const i of sa > 0 ? [2, 3, 0, 1] : [0, 1, 2, 3]) foundryLeg(B, P, i, wreck); // far legs first
  for (let h = -14; h < 0; h += 3.5) { place(h); sheet(S.dark); ctx.restore(); } // the belly's sides
  place(0); sheet(S.hull); shade(FD_HULL, wreck ? 0.5 : 1);
  if (!wreck) { const cp = 0.75 + 0.25 * Math.sin(t * 5), ex = P.kneel; fdGlow(-58, 0, 17 + ex * 12 + hot * 5, cp); fdGlow(-58, 0, 30 + ex * 16, (0.28 + ex * 0.4 + hot * 0.2) * cp); }
  sheet(S.bars); if (wreck) sheet(S.char); if (hot > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = hot * (0.75 + 0.2 * Math.sin(t * 7)); sheet(S.hot); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  ctx.restore();
  // the furnace mask on the front: its mouth is the beam's
  const ch = B.beamTell > 0 ? 1 - B.beamTell : B.beamOn ? 1 : 0;
  place(4); sheet(S.mask); if (B.brittle > 0 && !wreck) { ctx.fillStyle = 'rgba(190,235,255,' + 0.35 * Math.min(1, B.brittle) + ')'; fdPoly(ctx, FD_HULL); ctx.fill(); } // chilled plates
  if (!wreck) { fdGlow(70, 0, 11 + ch * 12, 0.55 + 0.15 * Math.sin(t * 9) + ch * 0.4); if (ch > 0) fdGlow(70, 0, 34 + ch * 22 + Math.sin(t * 40) * 3, ch * 0.7); for (const s of [-1, 1]) fdGlow(55, s * 11.5, 6 + ch * 3, 0.9); }
  else { ctx.fillStyle = '#1a0f0a'; ctx.fillRect(64, -7, 10, 14); }
  sheet(S.teeth); ctx.restore();
  for (let h = 3; h < 13; h += 3) { place(h); sheet(S.deckDark); ctx.restore(); }
  place(13); sheet(S.deck);
  // belly hatch: glows red and splits open while it unloads or kneels
  const op = wreck ? 0.7 : Math.max(P.kneel, B.open > 0 ? Math.min(1, (3 - B.open) * 4, B.open * 3) : 0), tl = B.tell > 0 && !wreck ? 0.5 + 0.5 * Math.sin(t * 20) : 0;
  if (!wreck && (op > 0 || tl > 0)) { ctx.save(); ctx.beginPath(); ctx.rect(-27, -17, 42, 34); ctx.clip(); fdGlow(-6, 0, 34, 0.35 + op * 0.65); ctx.restore(); }
  for (const s of [1, -1]) { ctx.save(); ctx.scale(1, s); ctx.beginPath(); ctx.rect(-27, 0, 42, 17); ctx.clip(); ctx.translate(0, op * 14); sheet(S.door); ctx.restore(); }
  if (tl > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,60,40,' + 0.55 * tl + ')'; ctx.fillRect(-26, -17, 40, 34); ctx.globalCompositeOperation = 'source-over'; }
  shade(FD_DECK, wreck ? 0.5 : 0.85);
  if (wreck) { ctx.save(); fdPoly(ctx, FD_DECK); ctx.clip(); sheet(S.char); ctx.restore(); }
  if (hot > 0) { ctx.save(); fdPoly(ctx, FD_DECK); ctx.clip(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = hot * (0.55 + 0.2 * Math.sin(t * 7)); sheet(S.hot); ctx.restore(); }
  ctx.restore();
  // chimneys: three stacks, the back ones first
  const C = [0, 1, 2].map(k => { const c = FDRY.chim[k], a = foundryXY(B, P, c[0], c[1], 13); return { k, x: a[0], y: a[1] }; }).sort((a, b) => a.y - b.y);
  for (const c of C) {
    const kick = B.chT ? B.chT[c.k] * 4 : 0, H2 = wreck ? 6 : 26 - kick * 8, lit = wreck ? 0 : 0.35 + kick * 0.65 + hot * 0.4;
    ctx.lineCap = 'round'; ctx.strokeStyle = '#0b0d10'; ctx.lineWidth = 23; ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x, c.y - H2); ctx.stroke();
    ctx.strokeStyle = wreck ? '#2b2826' : '#49525b'; ctx.lineWidth = 19; ctx.stroke(); ctx.strokeStyle = wreck ? 'rgba(90,70,56,.4)' : 'rgba(205,215,225,.34)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(c.x - 5, c.y + 1); ctx.lineTo(c.x - 5, c.y - H2); ctx.stroke(); ctx.strokeStyle = 'rgba(4,6,8,.4)'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(c.x + 6, c.y + 1); ctx.lineTo(c.x + 6, c.y - H2); ctx.stroke(); ctx.lineCap = 'butt';
    ctx.fillStyle = '#6d7781'; if (wreck) ctx.fillStyle = '#39342f'; ctx.beginPath(); ctx.ellipse(c.x, c.y - H2, 11.5, 10, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = '#0d1013'; ctx.lineWidth = 1.2; ctx.stroke(); ctx.fillStyle = '#0a0706'; ctx.beginPath(); ctx.ellipse(c.x, c.y - H2, 7.6, 6.4, 0, 0, TAU); ctx.fill();
    if (lit > 0) { fdGlow(c.x, c.y - H2 + 1, 8 + kick * 14, lit); if (kick > 0.1) fdGlow(c.x, c.y - H2 - 14 * kick, 26, kick); }
  }
  if (wreck) { const e = clamp(1 - B.deadT / 25, 0, 1); if (e > 0) for (const q of [[-58, 0, 26], [-6, 0, 30], [52, -8, 16], [-30, 26, 13], [20, -24, 12]]) { const [ex, ey] = foundryXY(B, P, q[0], q[1], 4); fdGlow(ex, ey, q[2], e * (0.55 + 0.25 * Math.sin(t * 6 + q[0]))); } }
  if (fl) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.3 * SAVE.acc.flash; place(6); sheet(S.white); ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  // chin gun (or its stump)
  const [gx, gy] = foundryXY(B, P, 72, 0, -7);
  if (B.gunDead || wreck) {
    ctx.save(); ctx.translate(gx, gy); ctx.rotate(B.ang); ctx.fillStyle = '#0f1114'; ctx.fillRect(-8, -9, 14, 18); ctx.fillStyle = '#34302c'; ctx.fillRect(-6, -7, 9, 14); ctx.restore();
    if (!wreck) { fdGlow(gx, gy, 9, 0.3 + 0.3 * Math.sin(t * 17)); if (Math.random() < 0.2) { const q = part(gx, gy, rand(-10, 10), -rand(20, 40), rand(1, 1.6), rand(5, 8), 'rgba(40,36,34,.5)', 0.97, 10); q.kind = 3; } }
  } else {
    const kk = B.burst > 0 ? B.burst % 2 * 3 : 0; ctx.save(); ctx.translate(gx - Math.cos(B.gunA) * kk, gy - Math.sin(B.gunA) * kk); ctx.rotate(B.gunA); sheet(S.gun);
    if (B.gun.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; sheet(S.gun); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
    if (B.burst > 0) fdGlow(38, B.burst % 2 ? -6 : 6, 13, 0.95); ctx.restore();
  }
  if (!wreck && fxOn() && Math.random() < (hot > 0 ? 0.3 : 0.12)) { const c = C[(Math.random() * 3) | 0], q = part(c.x, c.y - 30, G.wind.x + rand(-6, 6), -rand(20, 40), rand(1.6, 2.6), 7, hot > 0 ? 'rgba(30,24,22,.5)' : 'rgba(58,54,52,.38)', 0.975, 14); q.kind = 3; }
  if (wreck && Math.random() < 0.15 && fxOn()) { const q = part(B.x + rand(-30, 30), B.y - 20 + rand(-20, 20), rand(-10, 10), -rand(25, 50), rand(2, 3.5), rand(8, 12), 'rgba(40,36,34,.5)', 0.97, 14); q.kind = 3; }
}
/* the hull, its beam and its shells (each may be on screen without the others) */
function drawFoundryAir(B, vis) {
  if (B.dead) return;
  if (vis(B.x, B.y, 190)) drawFoundry(B, false);
  if (B.beamOn || B.beamTell > 0) foundryBeamDraw(B);
  for (const s of B.salvo || []) foundryShellDraw(s, vis);
}
function foundryBeamDraw(B) {
  const P = foundryPose(B), [x0, y0] = foundryXY(B, P, 72, 0, 4), x1 = B.beamX, y1 = B.beamY, t = G.t, ln = (w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); };
  if (x1 == null || B.beamX0 == null) return;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  if (!B.beamOn) { // the thin aim line
    const f = 1 - B.beamTell, a = f > 0.5 ? 0.75 + 0.25 * Math.sin(t * 34) : 0.35 + f * 0.6;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ln(5 + f * 5, 'rgba(255,60,20,' + a * 0.22 + ')'); ctx.globalCompositeOperation = 'source-over'; ln(2.6, 'rgba(255,60,24,' + a + ')'); ctx.globalCompositeOperation = 'lighter'; ln(1, 'rgba(255,190,130,' + a + ')'); fdGlow(x1, y1, 14 + f * 8, a);
    ctx.globalCompositeOperation = 'lighter'; // sparks drawn into the mask
    for (let i = 0; i < 7; i++) { const an = i * 2.4 + 1, k = (t * 1.7 + i * 0.37) % 1, r = (1 - k) * 62; ctx.strokeStyle = 'rgba(255,170,80,' + k * f + ')'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x0 + Math.cos(an) * r, y0 + Math.sin(an) * r); ctx.lineTo(x0 + Math.cos(an) * (r + 11), y0 + Math.sin(an) * (r + 11)); ctx.stroke(); }
    ctx.restore(); return;
  }
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, N = Math.max(4, Math.min(26, (L / 26) | 0)), k = 0.9 + 0.1 * Math.sin(t * 53);
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
  ctx.globalCompositeOperation = 'source-over'; ln(46 * k, 'rgba(255,70,10,.16)'); ln(33 * k, 'rgba(255,84,14,.42)'); ln(23 * k, 'rgba(255,122,24,.8)'); ctx.globalCompositeOperation = 'lighter'; // solid first, so it shows on snow and in the lamp's light
  ln(74 * k, 'rgba(255,50,10,.09)'); ln(50 * k, 'rgba(255,80,20,.18)'); ln(32 * k, 'rgba(255,120,30,.42)'); ln(17 * k, 'rgba(255,196,96,.75)'); ln(8 * k, 'rgba(255,252,232,.98)');
  for (const s of [1, -1]) { ctx.beginPath(); for (let i = 0; i <= N; i++) { const f = i / N, o = Math.sin(i * 0.9 - t * 34 * s + s) * 12 * Math.min(1, f * 5) + Math.sin(i * 2.3 + t * 21) * 4; ctx[i ? 'lineTo' : 'moveTo'](x0 + dx * f + nx * o * s, y0 + dy * f + ny * o * s); } ln(2.4, 'rgba(255,190,90,.6)'); } // tongues of fire wound round it
  fdGlow(x0, y0, 40 * k, 1); fdGlow(x1, y1, 58 * k, 0.85); fdGlow(x1, y1, 24, 1);
  ctx.restore();
}
function foundryShellDraw(s, vis) {
  if (!vis(s.x, s.y, 300) && !vis(s.x0, s.y0, 300)) return;
  const at = f => [s.x0 + (s.x - s.x0) * f, s.y0 + (s.y - s.y0) * f, s.h0 * (1 - f) + 4 * 250 * f * (1 - f)], f = clamp(s.t / s.T, 0, 1), a = at(f), h = a[2];
  coloShadow(a[0] + h * 0.12, a[1] + h * 0.06, 8 + h * 0.03, 5.5 + h * 0.02, 0.42 - Math.min(0.24, h * 0.0008));
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; let q = a;
  for (let i = 1; i < 8; i++) { const b = at(Math.max(0, f - i * 0.022)); ctx.strokeStyle = 'rgba(255,' + (190 - i * 18) + ',' + (110 - i * 13) + ',' + (0.6 - i * 0.075) + ')'; ctx.lineWidth = 11 - i * 1.2; ctx.beginPath(); ctx.moveTo(q[0], q[1] - q[2]); ctx.lineTo(b[0], b[1] - b[2]); ctx.stroke(); q = b; }
  ctx.restore();
  const b = at(Math.min(1, f + 0.02)), an = Math.atan2(b[1] - b[2] - a[1] + a[2], b[0] - a[0]), z = 1 + h * 0.0016;
  ctx.save(); ctx.translate(a[0], a[1] - h); ctx.rotate(an); ctx.scale(z, z);
  ctx.fillStyle = '#0c0e11'; ctx.beginPath(); ctx.moveTo(-11, -6); ctx.lineTo(3, -6); ctx.quadraticCurveTo(12, -4, 14, 0); ctx.quadraticCurveTo(12, 4, 3, 6); ctx.lineTo(-11, 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5a646e'; ctx.fillRect(-9, -4.4, 12, 8.8); ctx.fillStyle = 'rgba(230,238,246,.5)'; ctx.fillRect(-9, -3.8, 12, 1.5); ctx.fillStyle = '#c49a1e'; ctx.fillRect(-3, -4.6, 3, 9.2); ctx.fillStyle = '#2a3036'; for (const s2 of [-1, 1]) ctx.fillRect(-14, s2 * 5 - 1.2, 6, 2.4);
  fdGlow(-12, 0, 11, 1); fdGlow(8, 0, 6, 0.6); ctx.restore();
}
/* screen space (from coloMarks), both views: the drop ring and the ground the beam is about to sweep */
function foundryMarks(B) {
  const z = SCALE, x = w2sx(B.x), y = w2sy(B.y, groundZ(B.x, B.y)), pulse = 0.5 + 0.5 * Math.sin(G.t * 18);
  if (B.tell > 0) { const R = 70 * z; ctx.strokeStyle = 'rgba(255,70,50,' + (0.5 + 0.5 * pulse) + ')'; ctx.lineWidth = 3; ctx.setLineDash([10, 6]); ctx.beginPath(); groundArc(ctx, x, y, R * (1.6 - B.tell / 1.3 * 0.6), 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
  if (B.beamTell > 0 && B.beamX0 != null) { // a fading fan with arrows running the way it will turn
    const f = 1 - B.beamTell, an = FDRY.beamSpin[B.phase - 1] * FDRY.beamT, R = FDRY.reach * z, mx = w2sx(B.beamX0), my = w2sy(B.beamY0, groundZ(B.beamX0, B.beamY0)), n = 7;
    ctx.save(); ctx.translate(mx, my); ctx.scale(1, V25.KY); ctx.rotate(B.beamA); ctx.scale(1, B.beamDir);
    for (let i = 0; i < n; i++) { ctx.fillStyle = 'rgba(255,90,30,' + (0.05 + 0.12 * f) * (1 - i / n) + ')'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, an * i / n, an * (i + 1) / n); ctx.closePath(); ctx.fill(); }
    ctx.lineWidth = Math.max(2, 4 * z); ctx.lineCap = 'round';
    for (const r of [0.34, 0.6, 0.86]) for (let i = 0; i < 4; i++) { const k = (i / 4 + G.t * 0.7) % 1, a = k * an, q = r * R, s = 13 * z; ctx.save(); ctx.rotate(a); ctx.translate(q, 0); ctx.strokeStyle = 'rgba(255,190,110,' + (0.25 + 0.55 * f) * Math.sin(k * Math.PI) + ')'; ctx.beginPath(); ctx.moveTo(-s, -s * 0.6); ctx.lineTo(0, s * 0.5); ctx.lineTo(s, -s * 0.6); ctx.stroke(); ctx.restore(); }
    ctx.restore();
  }
}
function foundryLights(B, L, E) {
  const P = foundryPose(B), hot = B.hot || 0, c = foundryXY(B, P, -58, 0, 0), m = foundryXY(B, P, 70, 0, 4), ch = B.beamTell > 0 ? 1 - B.beamTell : B.beamOn ? 1 : 0;
  E(c[0], c[1], 16 + P.kneel * 12, '255,150,60', 0.85); L(c[0], c[1], 110 + P.kneel * 60, '255,120,50', 0.35 + P.kneel * 0.3);
  E(m[0], m[1], 10 + ch * 26, '255,130,50', 0.6 + ch * 0.4); L(m[0], m[1], 120 + ch * 120, '255,90,50', 0.3 + ch * 0.5);
  if (hot > 0) { L(B.x, B.y - 20, 230, '255,80,30', 0.5 * hot); E(B.x, B.y - P.lift, 60, '255,70,20', 0.22 * hot); }
  if (B.open > 0 || B.tell > 0 || P.kneel > 0) L(B.x, B.y - 10, 140, '255,80,50', 0.6);
  if (B.beamOn) for (let i = 1; i <= 6; i++) { const f = i / 6, x = m[0] + (B.beamX - m[0]) * f, y = m[1] + (B.beamY - m[1]) * f; L(x, y, 170, '255,120,50', 0.55); E(x, y, 34, '255,120,40', 0.4); }
  for (const s of B.salvo || []) { const f = clamp(s.t / s.T, 0, 1), h = s.h0 * (1 - f) + 1000 * f * (1 - f); E(s.x0 + (s.x - s.x0) * f, s.y0 + (s.y - s.y0) * f - h, 12, '255,150,70', 0.8); }
}
