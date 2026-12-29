/* ===================== the Tithe: a second enemy faction (war machines) =====================
   Lore (02b-story TITHE_INTEL): collection engines the Tollmen built to strip planets. Told to collect, never told to stop.
   Machine missions reuse the alien pipeline: the units are ALIENS entries flagged `mach` (spatial grid, damageAlien, armour, kills,
   stratagems, sentries and the walker all work on them) with their own AI in updateMachine(). Nests become fabricators (n.fab: the
   same nest object, its holes are vents), breaches become Collector drops, and bug spawns are swapped by machSwap() in spawnAlien. */
const MACH_ID = 'tithe';
const FACTIONS = {
  bugs: { name: 'The Brood', short: 'BROOD', col: '#ff9a3a', tip: 'Swarms and armoured heavies. Break contact with smoke. Seal holes to slow the Brood.' },
  tithe: { name: 'The Tithe', short: 'TITHE', col: '#ff5a48', tip: 'Bailiffs stand off and fire in sequence. Cross their aim lines or break sight. Flank armoured Assessors. Destroy vents on fabricators.' },
};
/* which enemy holds a mission: 1-2 always bugs, then a seeded ~35% are machines and, from mission 4, ~32% of the rest are the Coda.
   window.__faction ('bugs' / 'tithe' / 'coda') overrides it. */
/* the campaign (10b-warmap.js) runs two liberation paths per sector: odd mission levels are the Swarm path, even ones the
   Tithe path, CAMP_N planets each, the last one a boss world (a colossus is the main objective). */
const CAMP_N = 6;
function campPath(level) { return ((Math.max(1, level | 0) - 1) % 2); } // 0 = Swarm, 1 = Tithe
function campStep(level) { return (((Math.max(1, level | 0) - 1) % (CAMP_N * 2)) / 2) | 0; } // 0..CAMP_N-1 along its path
function campBoss(level) { return level > 0 && campStep(level) === CAMP_N - 1; }
function factionFor(level) {
  const o = typeof window !== 'undefined' ? window.__faction : null;
  if (o === 'bugs') return 'bugs';
  if (o === MACH_ID || o === 'machines') return MACH_ID;
  if (o === 'coda') return CODA_ON ? 'coda' : 'bugs'; // CODA_ON (04h-coda) is the master switch
  return campPath(level) ? MACH_ID : 'bugs';
}
const isMach = () => G.faction === MACH_ID;
const facInfo = f => FACTIONS[f] || FACTIONS.bugs;
G.faction = 'bugs';
G.machDrops = []; G.machRockets = [];

/* units: armour and pen rules as for bugs (02-data). keep = preferred range. hvy = counts as a heavy (stun time, sticky beacons, knockback). */
Object.assign(ALIENS, {
  bailiff: { name: 'Bailiff', r: 11, hp: 70, speed: 92, dmg: 7, atk: 2.6, color: '#7c858e', dark: '#262b31', keep: 330, armor: 0, mach: 1 },
  shear: { name: 'Shear', r: 10, hp: 48, speed: 185, dmg: 13, atk: 0.9, color: '#6a737c', dark: '#22272c', armor: 0, mach: 1 },
  assessor: { name: 'Assessor', r: 25, hp: 720, speed: 50, dmg: 30, atk: 3.8, color: '#8a949e', dark: '#2a3036', armor: 1, front: 3, rear: 1, mach: 1, hvy: 1 },
  levy: { name: 'Levy', r: 17, hp: 260, speed: 54, dmg: 34, atk: 5.5, color: '#727b84', dark: '#262b31', keep: 470, armor: 1, back: 0, mach: 1, hvy: 1 },
  lien: { name: 'Lien', r: 9, hp: 36, speed: 205, dmg: 6, atk: 1.9, color: '#8a949e', dark: '#2a3036', armor: 0, fly: 1, mach: 1 },
});
const MACH_TYPES = ['bailiff', 'shear', 'assessor', 'levy', 'lien'];
const BOLT_COL = '#ff4a3a', HBOLT_COL = '#ff7a2a';
const isBolt = b => b.color === BOLT_COL || b.color === HBOLT_COL;
Object.assign(BARKS, { killsM: ['Scrap!', 'Account closed!', 'Paid in full!', 'Next invoice!'], fab: ['Fabricator down!', 'Factory\'s closed!', 'No more units from that one!'] });

/* unit mix on machine maps (normalised weights, like alienType) */
function machType() {
  const L = lvlScale(G.level), heavy = G.diff.heavy || 1;
  const w = [['bailiff', 40], ['shear', Math.max(22, 34 - L)], ['assessor', heavy * Math.min(10, 2 + L * 0.8)], ['levy', L >= 3 ? heavy * Math.min(9, 2 + L * 0.7) : 0], ['lien', L >= 3 ? Math.min(10, 3 + (L - 3) * 0.7) : 0]];
  specialMix(w); // newer types (04n-specials)
  let tot = 0; for (const e of w) tot += e[1];
  let r = Math.random() * tot;
  for (const e of w) { r -= e[1]; if (r < 0) return e[0]; }
  return 'bailiff';
}
/* a bug type asked for by shared code (nest guards, breaches, waves, the extraction titan...) becomes its machine counterpart */
function machSwap(type) {
  if (ALIENS[type] && ALIENS[type].mach) return type;
  switch (type) {
    case 'skitter': return Math.random() < 0.5 ? 'shear' : 'bailiff';
    case 'hunter': case 'burrower': return 'shear';
    case 'spitter': return 'bailiff';
    case 'brute': case 'charger': case 'titan': return 'assessor';
    case 'spewer': return 'levy';
    case 'flyer': return 'lien';
  }
  return 'bailiff';
}
/* called by spawnAlien for every machine; `was` is the type the caller asked for */
function machInit(a, was) {
  a.mlosT = 0; a.mlos = false; a.burstN = 0; a.fireT = 0; a.stepT = 0;
  if (was === 'titan' && a.type === 'assessor') { a.big = true; a.r = 34; a.hp = a.max = a.hp * 4; } // Assessor Prime: the machine answer to the Bile Titan
  if (a.d.fly) { a.h = 26; a.orb = Math.random() * TAU; a.orbR = rand(170, 240); }
}

/* ---------- world: fabricators replace nests ---------- */
/* runs at the end of genWorld on machine maps (no RNG, so the seeded layout stays the same): each nest becomes a walled fabricator
   with 2-4 vents on its rim. Vents are the nest's holes, so sealing, objectives, hiveFactor, map markers all keep working. */
const FAB_R = 50, FAB_VENT = 58;
function machWorld(w, level) {
  for (const n of w.nests) {
    n.fab = true; n.r = FAB_R;
    const nv = Math.min(n.holes.length, 2 + (level >= 5 ? 1 : 0) + (level >= 9 ? 1 : 0));
    n.holes.length = nv;
    n.holes.forEach((h, i) => { const a = n.rot + i / nv * TAU; h.x = n.x + Math.cos(a) * FAB_VENT; h.y = n.y + Math.sin(a) * FAB_VENT; h.r = 20; h.ang = a; h.open = 0; });
    n.stalks = []; n.eggs = []; n.spores = [];
  }
}
/* the concrete pad under a fabricator (baked once, drawn by drawGround like nest dirt) */
function bakeFabPad(n, pal) {
  const K = 1.25, R = 150, S = (R + 30) * 2, cv = makeCanvas(S * K, S * K), g = cv.getContext('2d'), rr = mulberry32((n.x * 13 + n.y * 7) | 0), c = S / 2;
  g.scale(K, K);
  const sg = g.createRadialGradient(c, c, R * 0.6, c, c, R + 20); sg.addColorStop(0, 'rgba(18,16,16,.55)'); sg.addColorStop(1, 'rgba(18,16,16,0)'); // scorched apron
  g.fillStyle = sg; g.beginPath(); g.arc(c, c, R + 20, 0, TAU); g.fill();
  const H = 112, ch = 26, oct = [c - H + ch, c - H, c + H - ch, c - H, c + H, c - H + ch, c + H, c + H - ch, c + H - ch, c + H, c - H + ch, c + H, c - H, c + H - ch, c - H, c - H + ch];
  g.beginPath(); polyPath(g, oct, 0, 0);
  const pg = g.createLinearGradient(c - H, c - H, c + H, c + H); pg.addColorStop(0, '#6e6d6a'); pg.addColorStop(1, '#3e3d3b');
  g.fillStyle = pg; g.fill();
  g.save(); g.clip();
  g.strokeStyle = 'rgba(20,18,16,.45)'; g.lineWidth = 1.2; // slab joints
  for (let k = -H; k <= H; k += 37) { g.beginPath(); g.moveTo(c + k, c - H); g.lineTo(c + k, c + H); g.moveTo(c - H, c + k); g.lineTo(c + H, c + k); g.stroke(); }
  for (let i = 0; i < 40; i++) { const x = c + (rr() - 0.5) * H * 2, y = c + (rr() - 0.5) * H * 2, s = 4 + rr() * 22; g.fillStyle = rr() < 0.7 ? 'rgba(14,12,10,.16)' : 'rgba(200,196,186,.06)'; g.beginPath(); g.ellipse(x, y, s, s * (0.5 + rr() * 0.5), rr() * 3, 0, TAU); g.fill(); } // oil and wear
  for (let i = 0; i < 90; i++) { g.fillStyle = rr() < 0.5 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.07)'; g.fillRect(c + (rr() - 0.5) * H * 2, c + (rr() - 0.5) * H * 2, 1.2, 1.2); }
  g.restore();
  { const st = makeCanvas(16, 16), sg2 = st.getContext('2d'); sg2.fillStyle = '#c9a227'; sg2.fillRect(0, 0, 16, 16); sg2.strokeStyle = '#1b1a18'; sg2.lineWidth = 5; sg2.beginPath(); for (let k = -16; k <= 32; k += 16) { sg2.moveTo(k, 16); sg2.lineTo(k + 16, 0); } sg2.stroke(); // hazard stripes round the rim
    g.save(); g.beginPath(); polyPath(g, oct, 0, 0); g.clip(); g.strokeStyle = g.createPattern(st, 'repeat'); g.lineWidth = 14; g.beginPath(); polyPath(g, oct, 0, 0); g.stroke(); g.restore(); }
  g.beginPath(); polyPath(g, oct, 0, 0); g.strokeStyle = 'rgba(10,8,6,.7)'; g.lineWidth = 1.5; g.stroke();
  for (let i = 0; i < 4; i++) { const a = n.rot + 0.4 + i * 1.7, x0 = c + Math.cos(a) * 60, y0 = c + Math.sin(a) * 60; g.strokeStyle = 'rgba(12,10,8,.35)'; g.lineWidth = 7; g.beginPath(); g.moveTo(x0, y0); g.lineTo(c + Math.cos(a) * (R + 10), c + Math.sin(a) * (R + 10)); g.stroke(); } // tread scuffs leading out
  n.creepCv = cv; n.creepS = S;
}
/* bullets spark off the fabricator walls (rockets burst on them, which can reach the vents) */
function bulletFab(b) {
  for (const n of G.world.nests) if (n.fab && d2(b.x, b.y, n.x, n.y) < FAB_R * FAB_R) { if (!b.blast && !b.flame) sparkHit(b.x, b.y, b.vx, b.vy, 3, 'a'); return true; }
  return false;
}
/* a unit rolls out of a vent hatch */
function fabSpawned(n, h, a) { h.open = 0.6; a.x = h.x + Math.cos(h.ang) * 6; a.y = h.y + Math.sin(h.ang) * 6; a.ang = h.ang; AU.play('fabpress', 0, h.x, h.y); }
function fabDown(n) {
  if (tb25FabDown(n)) return; // 2.5D (07s-tithe-bases25)
  for (let i = 0; i < 30; i++) { const a = Math.random() * TAU, sp = rand(80, 260); const q = part(n.x, n.y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1, 1.8), rand(2, 3.6), i % 3 ? '#4a4f55' : '#ff7a3a', 0.97); q.kind = 1; q.h = 4; q.vh = rand(220, 480); }
  blastFx(n.x, n.y, 90); AU.play('bigboom', 0, n.x, n.y);
}

/* ---------- AI ---------- */
/* called from updateAliens for aggressive machines (and every Lien). Writes FLY = { x, y, s } (direction and speed), like the flyer. */
function updateMachine(a, dt, p, dx, dy, dist, pAlive, searching) {
  const t = a.type; let spd = a.d.speed * G.diff.speed, wx = 0, wy = 0;
  a.stT -= dt; a.fireT = Math.max(0, a.fireT - dt);
  a.mlosT -= dt; if (a.mlosT <= 0) { a.mlosT = 0.3; a.mlos = pAlive && dist < 820 && lineOfSight(a.x, a.y, p.x, p.y); }
  const ux = dx / dist, uy = dy / dist, keepAt = keep => { // hold a range and slide sideways
    if (dist > keep + 50) { wx = ux; wy = uy; } else if (dist < keep - 80) { wx = -ux; wy = -uy; } else { wx = -uy * a.side * 0.7; wy = ux * a.side * 0.7; spd *= 0.55; }
    if (Math.random() < dt * 0.3) a.side = -a.side;
  };
  if (t === 'bailiff') { // rifleman: keeps distance, aims (red laser) then fires a 3-bolt burst
    if (a.state === 0) {
      // A patrol forms two staggered ranks, with one shared firing cadence.
      // The window gates the next wind-up only. Smoke still breaks tracking.
      const squad = a.patrol;
      keepAt(a.d.keep + (squad && a.offX > 0 ? 55 : 0));
      if (a.atkT <= 0 && pAlive && a.mlos && dist < 620 && !G.tut && (!squad || !(squad.volleyAt > G.time))) {
        a.state = 1; a.stT = 0.45; a.aimX = p.x; a.aimY = p.y;
        if (squad) squad.volleyAt = G.time + 0.38;
      }
    } else if (a.state === 1) { spd *= 0.15; wx = ux; wy = uy; if (!searching && !a.sup) { a.aimX = p.x; a.aimY = p.y; } if (a.stT <= 0) { a.state = 3; a.burstN = 3; a.stT = 0; } }
    else { // firing
      spd = 0;
      if (a.stT <= 0 && a.burstN > 0) { a.stT = 0.12; a.burstN--; machBolt(a, a.r * 1.5, a.r * 0.3, 560, a.d.dmg, a.sup ? 0.11 : 0.07, BOLT_COL, a.sup ? a.aimX - a.x : searching ? dx : undefined, a.sup ? a.aimY - a.y : searching ? dy : undefined); AU.play('bolt', 0, a.x, a.y); }
      if (a.burstN <= 0 && a.stT <= 0) { a.state = 0; a.sup = false; a.atkT = a.d.atk * rand(0.8, 1.25); }
    }
    if (dist < a.r + p.r + 4 && a.atkT <= 0 && pAlive) { a.atkT = 1.2; bugHit(a.d.dmg, a); } // rifle butt
  } else if (t === 'shear') { // blade runner: weaves in, winds up 0.25 s (blades flare red), lunges
    if (a.state === 0) {
      wx = ux; wy = uy; const s = Math.sin(a.leg * 4) * 0.4 * a.side; wx += -uy * s; wy += ux * s;
      if (dist < 95 && a.stT <= 0 && pAlive && !navWalled(a)) { a.state = 1; a.stT = 0.25; AU.play('servo', 2, a.x, a.y); }
      if (dist < a.r + p.r + 5 && a.atkT <= 0 && pAlive) { a.atkT = a.d.atk; bugHit(a.d.dmg * 0.6, a); }
    } else if (a.state === 1) { spd = 0; a.chx = ux; a.chy = uy; if (a.stT <= 0) { a.state = 4; a.stT = 0.22; a.hitDone = false; AU.play('slash', 0, a.x, a.y); } }
    else {
      wx = a.chx; wy = a.chy; spd = 440;
      if (!a.hitDone && pAlive && dist < a.r + p.r + 10) { a.hitDone = true; bugHit(a.d.dmg, a); }
      if (a.stT <= 0) { a.state = 0; a.stT = 1.2; }
    }
  } else if (t === 'assessor') { // armoured heavy: turns slowly, front plate (armour 3), glowing core on its back; spins up, then a 6-bolt salvo
    const face = Math.abs(angDiff(a.ang, Math.atan2(dy, dx)));
    if (a.state === 0) {
      heavyTurn(a, dx, dy, dt, HEAVY_TURN * 0.6);
      if (dist > 210) { wx = Math.cos(a.ang); wy = Math.sin(a.ang); } else spd = 0;
      if (a.atkT <= 0 && pAlive && a.mlos && face < 0.4 && dist < 640 && !G.tut) { a.state = 1; a.stT = 0.75; AU.play('spinup', 0, a.x, a.y); }
    } else if (a.state === 1) { spd = 0; heavyTurn(a, dx, dy, dt, HEAVY_TURN * 0.5); if (a.stT <= 0) { a.state = 3; a.burstN = 6; a.stT = 0; } }
    else {
      spd = 0; heavyTurn(a, dx, dy, dt, HEAVY_TURN * 0.35);
      if (a.stT <= 0 && a.burstN > 0) { a.stT = 0.1; a.burstN--; const sd = a.burstN % 2 ? 1 : -1; machBolt(a, a.r * 1.2, sd * a.r * 0.95, 520, a.d.dmg * 0.4, 0.09, HBOLT_COL, Math.cos(a.ang), Math.sin(a.ang)); AU.play('hbolt', 0, a.x, a.y); }
      if (a.burstN <= 0 && a.stT <= 0) { a.state = 0; a.atkT = a.d.atk * rand(0.85, 1.15); }
    }
    if (dist < a.r + p.r + 8 && a.atkT2 == null) a.atkT2 = 0;
    a.atkT2 = (a.atkT2 || 0) - dt;
    if (dist < a.r + p.r + 8 && a.atkT2 <= 0 && face < 1.1 && pAlive) { a.atkT2 = 1.4; bugHit(a.d.dmg, a); p.vx += ux * 480; p.vy += uy * 480; } // a stamp at point-blank
    a.stepT -= dt * Math.hypot(a.vx, a.vy) / 40;
    if (a.stepT <= 0) { a.stepT = 1; AU.play('mstep', 1.4, a.x, a.y); if (d2(a.x, a.y, p.x, p.y) < 300 * 300) G.shake = Math.max(G.shake, 1.5); }
  } else if (t === 'levy') { // rocket carrier: keeps far back, marks a spot (red ring, beeps) for 1.1 s, then a rocket arcs in
    if (a.state === 0) {
      keepAt(a.d.keep);
      if (a.atkT <= 0 && pAlive && dist < 760 && !G.tut) { a.state = 1; a.stT = 1.1; a.tx = p.x + p.vx * 0.5; a.ty = p.y + p.vy * 0.5; a.beepT = 0; }
    } else {
      spd = 0;
      if (!searching && a.stT > 0.35) { a.tx += (p.x - a.tx) * Math.min(1, dt * 2); a.ty += (p.y - a.ty) * Math.min(1, dt * 2); } // the mark drifts after you, then locks
      a.beepT -= dt; if (a.beepT <= 0) { a.beepT = 0.25; AU.play('lockon', 0, a.tx, a.ty); }
      if (a.stT <= 0) {
        a.state = 0; a.atkT = a.d.atk * rand(0.85, 1.15); a.fireT = 0.3;
        G.machRockets.push({ sx: a.x, sy: a.y, tx: a.tx, ty: a.ty, t: 0, flight: 0.9, dmg: a.d.dmg, x: a.x, y: a.y, h: 0 });
        AU.play('rlaunch', 0, a.x, a.y);
      }
    }
  } else if (t === 'lien') { // drone: loiters, then circles you and snipes single bolts
    const ox = a.patrol ? a.patrol.wx + (a.offX || 0) : a.wx, oy = a.patrol ? a.patrol.wy + (a.offY || 0) : a.wy;
    a.orb += dt * a.side * (a.aggro ? 0.9 : 0.5);
    const cx = a.aggro && pAlive ? p.x : ox, cy = a.aggro && pAlive ? p.y : oy, R = a.aggro ? a.orbR : 60;
    const txx = cx + Math.cos(a.orb) * R, tyy = cy + Math.sin(a.orb) * R * 0.8, ex = txx - a.x, ey = tyy - a.y, el = Math.hypot(ex, ey) || 1;
    wx = ex / el; wy = ey / el; spd *= Math.min(1, el / 70) * (a.aggro ? 1 : 0.4);
    a.h = 26 + Math.sin(G.t * 3 + a.leg) * 3;
    if (a.aggro && a.atkT <= 0 && pAlive && dist < 460 && !G.tut) { a.atkT = a.d.atk * rand(0.8, 1.2); machBolt(a, a.r, 0, 600, a.d.dmg, 0.05, BOLT_COL); AU.play('bolt', 0, a.x, a.y); }
  }
  FLY.x = wx; FLY.y = wy; FLY.s = spd;
}
/* fire one bolt from a muzzle at (fwd, side) in the unit's frame, aimed at the player with a little spread (or along dir) */
function machBolt(a, fwd, side, speed, dmg, spread, col, dirx, diry) {
  const p = G.player, ca = Math.cos(a.ang), sa = Math.sin(a.ang), mx = a.x + ca * fwd - sa * side, my = a.y + sa * fwd + ca * side;
  const ang = dirx != null ? Math.atan2(diry, dirx) : Math.atan2(p.y + p.vy * 0.12 - my, p.x + p.vx * 0.12 - mx);
  const b = fireBullet(mx, my, ang + rand(-spread, spread), speed, dmg, 1, 1.4, null, col);
  if (b && G.world.h25) s25Foe(b, h25At(a.x, a.y) + (a.d.fly ? a.h || 0 : S25.EYE)); // 2.5D (04l)
  if (b) b.src = (/^[aeiou]/i.test(a.d.name) ? 'an ' : 'a ') + a.d.name + ' bolt';
  ti25Bolt(a, b, side);
  a.fireT = 0.08; addLight(mx, my, 70, '255,80,50', 0.35, 0.6);
}
/* where its aim laser points: at you, or at the place it keeps you pinned behind (a.sup, 04n-tithe) */
function machAim(a) { MAIM.x = a.aimX; MAIM.y = a.aimY; return a.sup ? MAIM : G.player; }
const MAIM = { x: 0, y: 0, z: 0 };
/* facing for aggressive machines (called at the end of the alien loop): the Assessor turns by itself, the rest track you */
function machFace(a, dt, dx, dy) {
  if (a.type === 'assessor') return;
  if (a.type === 'shear' && a.state === 4) { a.ang = Math.atan2(a.chy, a.chx); return; }
  a.ang += angDiff(a.ang, Math.atan2(dy, dx)) * Math.min(1, dt * 8);
}
/* a machine rocket or blast: hurts the player (shield domes stop it, a dive halves it), not other machines */
function machBlast(x, y, r, dmg, src) {
  empBlast(x, y, r, dmg); // walls and emplacements (05c)
  blastFx(x, y, r); decal(x, y, r * 0.8, '', 4);
  const p = G.player, pd = Math.hypot(p.x - x, p.y - y);
  G.shake = Math.max(G.shake, r / 9 * clamp(1.2 - pd / 800, 0.15, 1.2));
  AU.play('boom', 0, x, y);
  if (p.dead || pd >= r + p.r) return;
  for (const sh of G.shields) if (d2(p.x, p.y, sh.x, sh.y) < sh.r * sh.r) return; // inside a dome: safe
  const dealt = dmg * (1 - 0.5 * pd / (r + p.r)) * (p.diveT > 0 || p.proneT > 0 ? 0.5 : 1) * (armourHas('lining') ? 0.5 : 1) * (G.world.h25 ? s25Cover(x, y, p.x, p.y, s25PlayerMid(p)) : 1);
  const hp0 = p.hp; G.hitBy = src || 'a Levy rocket'; hurtPlayer(dealt, false, x, y); G.hitBy = null;
  p.vx += (p.x - x) / (pd || 1) * 280; p.vy += (p.y - y) / (pd || 1) * 280;
  if (!p.dead) injHit(hp0 - p.hp, 'blast', pd < (r + p.r) * 0.45);
}
function machHitFx(a, kx, ky) {
  const kl = Math.hypot(kx, ky) || 1, x = a.x + kx / kl * a.r * 0.4, y = a.y + ky / kl * a.r * 0.4;
  sparkHit(x, y, -kx, -ky, 4, 'a');
  if (Math.random() < 0.4) ichor(x, y, kx, ky, 2, '#1c1a18', 120); // oil
}
function machDeath(a, kx, ky, dmg, quiet, pen, kind) {
  const big = a.d.hvy;
  for (let i = 0; i < (big ? 18 : 8); i++) { const an = Math.random() * TAU, sp = rand(60, 220); const q = part(a.x, a.y, Math.cos(an) * sp, Math.sin(an) * sp, rand(0.8, 1.4), rand(1.4, 2.6), i % 3 ? '#4f565d' : '#9aa4ae', 0.97); q.kind = 1; q.h = 2; q.vh = rand(120, 300); } // scrap
  for (let i = 0; i < (big ? 14 : 7); i++) { const an = Math.random() * TAU, sp = rand(150, 420); const q = part(a.x, a.y, Math.cos(an) * sp, Math.sin(an) * sp, rand(0.2, 0.45), rand(1, 1.6), i % 2 ? '#ffd890' : '#ff6a40', 0.88); q.kind = 5; } // sparks
  ichor(a.x, a.y, kx || 1, ky, big ? 10 : 5, '#151311', 200);
  decal(a.x, a.y, a.r * 1.3, 'rgba(14,12,10,.45)', 1); // oil
  killBody(a, dmg, kx, ky, quiet, pen, kind); // how it goes down, the wreck (stays 20 s) and a heavy's core going up when it lands: 04n-kills
  if (a.big) { G.shake = Math.max(G.shake, 16); msg('Assessor Prime down!', '#ff5a48'); }
  AU.play('mdie', big ? 1 : 0, a.x, a.y);
}

/* ---------- drops: a Collector dropship brings the reinforcements ---------- */
/* replaces startBreach on machine maps: red landing ring and alarm, the dropship sweeps in (2.2 s), units fall one by one, it leaves */
const DROP_ARRIVE = 3, DROP_GAP = 0.5, DROP_LINGER = 3.5, SHIP_HP = 1600, SHIP_R = 54, SHIP_FALL = 1.5;
/* the dropship can be shot down: armoured (hits scale with the weapon's pen), so rockets, the railgun and big blasts bring it down while a rifle only scratches it.
   Down, it spirals out of the sky, crashes in a blast that kills what it carried and anyone under it. */
function machDrop(x, y, n, th0) {
  const th = th0 || G.level >= 3 && !G.tut && Math.random() < 0.6 ? th0 || ['squad', 'heavy', 'artillery', 'blades'][(Math.random() * 4) | 0] : null;
  const mul = th === 'blades' ? 1.3 : th === 'heavy' ? 0.55 : 1, a = Math.random() * TAU;
  G.machDrops.push({ x, y, t: 0, n: Math.max(4, Math.round(n * 0.65 * mul)), spawned: 0, next: 0, th, dx: Math.cos(a), dy: Math.sin(a), end: 0, hp: SHIP_HP * (G.diff && G.diff.hp || 1), maxHp: SHIP_HP * (G.diff && G.diff.hp || 1), flash: 0, down: 0 });
  G.breachName = th ? { squad: 'SQUAD DROP', heavy: 'HEAVY DROP', artillery: 'ARTILLERY DROP', blades: 'SHEAR DROP' }[th] : 'TITHE DROP';
  msg(G.breachName, '#ff5a48'); AU.play('dropalarm'); AU.play('dropship', 0, x, y); G.breachBanner = 2.5;
}
function machDropType(d) {
  const k = d.spawned, L = G.level;
  if (L >= 4 && k >= 2 && d.th !== 'heavy' && Math.random() < 0.1) return 'lien';
  if (d.th && k >= 1) { const s = specialPick(0.12); if (s) return s; } // 04n-specials
  if (d.th === 'squad') return k % 2 ? 'shear' : 'bailiff';
  if (d.th === 'blades') return Math.random() < 0.85 ? 'shear' : 'bailiff';
  if (d.th === 'heavy') return k < (L >= 6 ? 2 : 1) ? 'assessor' : 'bailiff';
  if (d.th === 'artillery') return k === 0 ? 'levy' : k < 4 ? 'bailiff' : 'shear';
  return machType();
}
/* where a drop's ship is: flying in, hovering, leaving. h = height (drawn up and bigger, shadow on the ground) */
function dropShip(d) {
  let f, x, y, h;
  if (d.t < DROP_ARRIVE) { f = 1 - Math.pow(1 - d.t / DROP_ARRIVE, 2); x = d.x - d.dx * (1 - f) * 1500; y = d.y - d.dy * (1 - f) * 1500; h = 90 + (1 - f) * 200; }
  else if (d.down) { const e = d.t - d.downT, f = Math.min(1, e / SHIP_FALL); x = d.fx + d.dx * e * 150; y = d.fy + d.dy * e * 150; h = d.fh * (1 - f * f); return { x, y, h, spin: e * e * 4 }; }
  else if (!d.end || d.t < d.end) { x = d.x; y = d.y; h = 90 + Math.sin(d.t * 3) * 4; }
  else { const e = d.t - d.end; x = d.x + d.dx * e * e * 700; y = d.y + d.dy * e * e * 700; h = 90 + e * 160; }
  return { x, y, h, spin: 0 };
}
const PEN_MUL = pen => pen == null ? 0.05 : pen >= 4 ? 1 : pen >= 3 ? 0.6 : pen >= 2 ? 0.3 : 0.1;
/* where its hull is on the screen (the ship is drawn raised) */
function shipPos(d) { const s = dropShip(d); return { x: s.x, y: V25.on ? s.y + v25Lift(s.h * TI25.SHIP_Z + 26) : s.y - s.h * 0.35, h: s.h }; }
/* damage in raw units, scaled by the weapon's armour penetration; returns true if the hit landed */
function damageShip(d, dmg, pen) {
  if (d.down || d.hp <= 0) return false;
  d.hp -= dmg * PEN_MUL(pen); d.flash = 0.1;
  if (PEN_MUL(pen) < 0.5) { const q = shipPos(d); sparkHit(q.x, q.y, rand(-100, 100), rand(-100, 100), 3, 'c'); AU.play('ping', 0, q.x, q.y); }
  if (d.hp <= 0) shipDown(d);
  return true;
}
function shipDown(d) {
  const q = shipPos(d), s = dropShip(d);
  d.down = 1; d.downT = d.t; d.fx = s.x; d.fy = s.y; d.fh = Math.max(40, s.h); d.n = d.spawned; // the troops still aboard go down with it
  blastFx(q.x, q.y, 60); AU.play('bigboom', 0, q.x, q.y); G.shake = Math.max(G.shake, 8);
  msg('DROPSHIP SHOT DOWN', '#ffd34a'); bark('fab');
}
function shipCrash(d) {
  const s = dropShip(d); // h is 0 now: x, y is the crash site
  G.blastSrc = 'a Tithe dropship crash'; G.boomSnd = 'bigboom';
  explode(s.x, s.y, 120, 420, true, false, 0.8); G.boomSnd = G.blastSrc = null;
  blastFx(s.x, s.y, 140); G.shake = Math.max(G.shake, 14);
  ti25ShipDown(d, s);
  G.fires.push({ src: 'Tithe wreck fire', x: s.x, y: s.y, r: 95, life: 8, max: 8 });
  for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, sp = rand(90, 300); const q = part(s.x, s.y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.2, 2.2), rand(2, 4), i % 3 ? '#4a4f55' : '#ff7a3a', 0.97); q.kind = 1; q.h = 6; q.vh = rand(260, 560); }
  for (let i = 0; i < 8; i++) { const q = part(s.x, s.y, rand(-40, 40), rand(-40, 40), rand(2, 3.5), 18, 'rgba(40,40,40,.5)', 0.96, 24); q.kind = 3; }
  decal(s.x, s.y, 80, '', 4);
}

/* ---------- per frame (from updateMission) ---------- */
function updateMachines(dt) {
  const w = G.world, p = G.player;
  if (!w) return;
  if (V25.on) tb25Tick(dt); // smoke, fires and falling pieces of the 2.5D bases (07s)
  // fabricators: solid walls, hatches, smoke
  for (const n of w.nests) {
    if (!n.fab) continue;
    const rr = FAB_R + p.r, ddx = p.x - n.x, ddy = p.y - n.y, dd = ddx * ddx + ddy * ddy;
    if (!p.dead && p.jumpT <= 0 && dd < rr * rr) { const l = Math.sqrt(dd) || 1; p.x = n.x + ddx / l * rr; p.y = n.y + ddy / l * rr; }
    queryAliens(n.x, n.y, FAB_R + ALIEN_REACH);
    for (let i = 0; i < nearN; i++) { const a = G.aliens[NEAR[i]]; if (a.d.fly) continue; const r2 = FAB_R + Math.min(a.r, ROCK_FEET), ex = a.x - n.x, ey = a.y - n.y, e2 = ex * ex + ey * ey; if (e2 < r2 * r2) { const l = Math.sqrt(e2) || 1; a.x = n.x + ex / l * r2; a.y = n.y + ey / l * r2; } }
    for (const h of n.holes) if (h.open > 0) h.open = Math.max(0, h.open - dt);
    if (!tb25On() && d2(n.x, n.y, G.cam.x, G.cam.y) < 1100 * 1100 && Math.random() < dt * (n.dead ? 3 : 4)) { const sx = n.dead ? n.x + rand(-20, 20) : n.x + (Math.random() < 0.5 ? -22 : 24), sy = n.dead ? n.y + rand(-20, 20) : n.y - 30; const q = part(sx, sy, rand(-10, 10), -rand(25, 50), rand(2, 3.5), rand(6, 10), n.dead ? 'rgba(40,36,34,.55)' : 'rgba(90,88,86,.45)', 0.97, 14); q.kind = 3; q.ang = Math.random() * TAU; }
  }
  // units that dropped from above: dust where they land
  for (const a of G.aliens) if (a.dropIn && !a.landed && a.emerge <= 0) {
    a.landed = true; decal(a.x, a.y, a.r * 1.2, '', 4);
    for (let i = 0; i < 8; i++) { const an = i / 8 * TAU; const q = part(a.x, a.y, Math.cos(an) * 120, Math.sin(an) * 120, 0.6, a.r * 0.6, 'rgba(' + hexRgb(w.pal.ground) + ',.4)', 0.88, 20); q.kind = 3; }
    AU.play('mstep', a.d.hvy ? 1.6 : 0.8, a.x, a.y);
  }
  // Collector drops
  for (let i = G.machDrops.length - 1; i >= 0; i--) {
    const d = G.machDrops[i]; d.t += dt; d.flash = Math.max(0, d.flash - dt);
    if (d.down) { // falling: fire and smoke trail, then the crash
      const q = shipPos(d);
      if (Math.random() < 0.9) { const p2 = part(q.x + rand(-20, 20), q.y + rand(-10, 10), rand(-20, 20), rand(-20, 20), rand(0.7, 1.3), rand(10, 16), Math.random() < 0.5 ? 'rgba(30,30,30,.55)' : 'rgba(255,120,40,.6)', 0.95, 16); p2.kind = 3; }
      if (d.t - d.downT >= SHIP_FALL) { shipCrash(d); G.machDrops.splice(i, 1); }
      continue;
    }
    if (d.hp < d.maxHp * 0.5 && Math.random() < 0.5) { const q = shipPos(d), p2 = part(q.x + rand(-25, 25), q.y + rand(-15, 15), rand(-15, 15), rand(-15, 15), rand(0.6, 1.1), rand(8, 12), 'rgba(40,40,40,.5)', 0.95, 12); p2.kind = 3; } // trailing smoke when hurt
    if (d.t >= DROP_ARRIVE && d.spawned < d.n) {
      d.next -= dt;
      if (d.next <= 0) {
        d.next = DROP_GAP;
        const a = spawnAlien(machDropType(d), d.x + rand(-45, 45), d.y + rand(-45, 45), true, true);
        if (a) { a.emerge = 0.55; a.dropIn = true; pushOut(a, a.r); }
        d.spawned++;
      }
    }
    if (d.spawned >= d.n && !d.end) d.end = d.t + DROP_LINGER;
    if (d.end && d.t > d.end + 2.6) G.machDrops.splice(i, 1);
  }
  // Levy rockets
  for (let i = G.machRockets.length - 1; i >= 0; i--) {
    const r = G.machRockets[i]; r.t += dt;
    let f = Math.min(1, r.t / r.flight); r.x = lerp(r.sx, r.tx, f); r.y = lerp(r.sy, r.ty, f); r.h = Math.sin(f * Math.PI) * 140;
    if (G.world.h25 && s25Rocket(r, f)) f = 1; // 2.5D: flew into a cliff (04l)
    if (Math.random() < 0.8) { const q = part(r.x, r.y - r.h, rand(-12, 12), rand(-12, 12), rand(0.6, 1), rand(4, 6), 'rgba(170,165,160,.4)', 0.94, 10); q.kind = 3; q.ang = Math.random() * TAU; }
    if (f >= 1) {
      G.machRockets.splice(i, 1);
      if (shieldBlocks(r.tx, r.ty) && !shieldBlocks(r.sx, r.sy)) { burst(r.tx, r.ty, 12, '#9fe8ff', 120, 0.4, 3); AU.play('shieldhit', 0, r.tx, r.ty); continue; }
      machBlast(r.tx, r.ty, 58, r.dmg);
    }
  }
}
function machStart() { G.machDrops.length = 0; G.machRockets.length = 0; }

/* ---------- drawing ---------- */
const MP = { hull: '#5f6973', hullL: '#a7b1bb', hullD: '#252b31', plate: '#8e98a2', plateL: '#d2d9e0', ink: 'rgba(8,10,12,.85)', red: '#ff3b2e', glow: true };
const MPW = { hull: '#2a2826', hullL: '#4a4642', hullD: '#141210', plate: '#3a3633', plateL: '#5a5450', ink: 'rgba(6,5,4,.85)', red: '#3a1c16', glow: false }; // a burnt wreck
function mPoly(pts) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); }
function mGrad(R, lx, ly, c0, c1) { const g = ctx.createLinearGradient(lx * R, ly * R, -lx * R, -ly * R); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; }
function mFill(pts, fill) { mPoly(pts); ctx.fillStyle = fill; ctx.fill(); }
function mEye(x, y, rx, ry, P, k) { // a red sensor: dark socket, hot core and an additive glow
  ctx.fillStyle = '#0c0d0f'; bE(ctx, x, y, rx * 1.5, ry * 1.5); ctx.fill();
  ctx.fillStyle = P.red; bE(ctx, x, y, rx, ry); ctx.fill();
  if (!P.glow) return;
  const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(255,90,60,' + (0.35 * (k || 1)) + ')'; bE(ctx, x, y, rx * 3, ry * 3); ctx.fill();
  ctx.fillStyle = 'rgba(255,220,200,.8)'; bE(ctx, x, y, rx * 0.45, ry * 0.45); ctx.fill();
  ctx.globalCompositeOperation = go;
}
function mFoot(x, y, w, h, P) { ctx.fillStyle = P.hullD; ctx.fillRect(x - w / 2, y - h / 2, w, h); ctx.fillStyle = P.hull; ctx.fillRect(x - w / 2 + 1, y - h / 2 + 1, w - 2, h * 0.4);  }

/* bodies in the unit's frame (forward = +x), R = hit radius. a may be a stub for wrecks (no animation). */
function drawBailiffBody(a, R, P, lx, ly) {
  const st = Math.sin(a.ph || 0) * R * 0.45;
  mFoot(st, -R * 0.42, R * 0.6, R * 0.3, P); mFoot(-st, R * 0.42, R * 0.6, R * 0.3, P);
  ctx.fillStyle = P.hullD; ctx.fillRect(-R * 0.95, -R * 0.38, R * 0.42, R * 0.76); // backpack
  if (P.glow) { ctx.fillStyle = P.red; ctx.fillRect(-R * 0.9, -R * 0.1, R * 0.12, R * 0.2); }
  mFill([R * 0.45, -R * 0.55, R * 0.12, -R * 0.78, -R * 0.5, -R * 0.62, -R * 0.66, 0, -R * 0.5, R * 0.62, R * 0.12, R * 0.78, R * 0.45, R * 0.55, R * 0.62, 0], mGrad(R, lx, ly, P.hullL, P.hullD));
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-R * 0.1, -R * 0.6); ctx.lineTo(-R * 0.1, R * 0.6); ctx.stroke(); // chest seam
  for (let s = -1; s <= 1; s += 2) { ctx.fillStyle = mGrad(R * 0.4, lx, ly, P.plateL, P.hull); bE(ctx, -R * 0.05, s * R * 0.68, R * 0.36, R * 0.27); ctx.fill();  } // pauldrons
  // rifle along the right side
  ctx.fillStyle = '#16191c'; ctx.fillRect(-R * 0.1, R * 0.32, R * 1.65, R * 0.2); ctx.fillStyle = '#3a4046'; ctx.fillRect(R * 0.15, R * 0.27, R * 0.6, R * 0.3);
  if (P.glow) { ctx.fillStyle = P.red; ctx.fillRect(R * 1.35, R * 0.35, R * 0.18, R * 0.14); }
  // head: a wedge with one red visor slit
  mFill([R * 0.62, -R * 0.26, R * 0.16, -R * 0.34, R * 0.06, 0, R * 0.16, R * 0.34, R * 0.62, R * 0.26, R * 0.74, 0], mGrad(R * 0.5, lx, ly, P.plateL, P.hull), 0.8);
  mEye(R * 0.6, 0, R * 0.07, R * 0.2, P, a.state === 1 ? 1.6 : 1);
}
function drawShearBody(a, R, P, lx, ly) {
  const ph = a.ph || 0, hot = a.state === 1 || a.state === 4;
  ctx.lineCap = 'round';
  for (let s = -1; s <= 1; s += 2) { // two digitigrade legs, knees out
    const st = Math.sin(ph + (s > 0 ? 0 : Math.PI)) * R * 0.6, fx = st, fy = s * R * 0.55, kx = -R * 0.35 + st * 0.3, ky = s * R * 0.9;
    ctx.strokeStyle = P.ink; ctx.lineWidth = R * 0.32; ctx.beginPath(); ctx.moveTo(-R * 0.2, s * R * 0.2); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.strokeStyle = P.hull; ctx.lineWidth = R * 0.18; ctx.stroke();
  }
  for (let s = -1; s <= 1; s += 2) { // blade arms
    const sw = hot ? 0.25 : Math.sin(ph * 0.5) * 0.1, bx = R * 1.75, by = s * R * (0.75 - sw);
    ctx.strokeStyle = P.hullD; ctx.lineWidth = R * 0.22; ctx.beginPath(); ctx.moveTo(R * 0.1, s * R * 0.45); ctx.lineTo(R * 0.7, s * R * 0.8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(R * 0.6, s * R * 0.7); ctx.quadraticCurveTo(R * 1.3, s * R * 1.15, bx, by); ctx.quadraticCurveTo(R * 1.2, s * R * 0.8, R * 0.7, s * R * 0.55); ctx.closePath();
    ctx.fillStyle = P.glow ? '#cfd6dd' : P.plate; ctx.fill();
    if (hot && P.glow) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,70,40,.9)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(R * 0.7, s * R * 0.72); ctx.quadraticCurveTo(R * 1.3, s * R * 1.15, bx, by); ctx.stroke(); ctx.globalCompositeOperation = go; }
  }
  mFill([R * 0.85, 0, R * 0.25, -R * 0.45, -R * 0.75, -R * 0.32, -R * 0.95, 0, -R * 0.75, R * 0.32, R * 0.25, R * 0.45], mGrad(R, lx, ly, P.hullL, P.hullD));
  ctx.fillStyle = P.hullD; for (let k = 0; k < 3; k++) mPoly([-R * (0.15 + k * 0.25), 0, -R * (0.3 + k * 0.25), -R * 0.12, -R * (0.45 + k * 0.25), 0, -R * (0.3 + k * 0.25), R * 0.12]), ctx.fill(); // spine fins
  mEye(R * 0.62, -R * 0.14, R * 0.08, R * 0.08, P, hot ? 1.8 : 1); mEye(R * 0.62, R * 0.14, R * 0.08, R * 0.08, P, hot ? 1.8 : 1);
}
function drawAssessorBody(a, R, P, lx, ly) {
  const st = Math.sin(a.ph || 0) * R * 0.32, spin = a.state === 1 || a.state === 3;
  mFoot(st, -R * 0.78, R * 0.7, R * 0.42, P); mFoot(-st, R * 0.78, R * 0.7, R * 0.42, P);
  for (let s = -1; s <= 1; s += 2) { // arm cannons
    const kick = a.fireT > 0 && ((a.burstN % 2 ? 1 : -1) === s) ? -R * 0.12 : 0;
    ctx.fillStyle = P.hullD; ctx.fillRect(-R * 0.3 + kick, s * R * 0.95 - R * 0.22, R * 1.0, R * 0.44);
    ctx.fillStyle = '#15181b'; ctx.fillRect(R * 0.6 + kick, s * R * 0.95 - R * 0.17, R * 0.6, R * 0.13); ctx.fillRect(R * 0.6 + kick, s * R * 0.95 + R * 0.04, R * 0.6, R * 0.13);

    if (spin && P.glow) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,120,50,' + (0.5 + 0.4 * Math.sin(G.t * 40)) + ')'; bE(ctx, R * 1.22 + kick, s * R * 0.95, R * 0.14, R * 0.22); ctx.fill(); ctx.globalCompositeOperation = go; }
  }
  // hull
  mFill([R * 0.55, -R * 0.72, -R * 0.62, -R * 0.78, -R * 0.95, -R * 0.45, -R * 0.95, R * 0.45, -R * 0.62, R * 0.78, R * 0.55, R * 0.72], mGrad(R, lx, ly, P.hullL, P.hullD), 1.4);
  // rear reactor core: the weak spot
  ctx.fillStyle = '#121416'; bE(ctx, -R * 0.82, 0, R * 0.26, R * 0.34); ctx.fill();
  if (P.glow) {
    const pu = 0.6 + 0.4 * Math.sin(G.t * 5 + (a.leg || 0)), go = ctx.globalCompositeOperation;
    ctx.fillStyle = '#ff7a2a'; bE(ctx, -R * 0.82, 0, R * 0.18, R * 0.26); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,140,50,' + (0.25 + 0.3 * pu) + ')'; bE(ctx, -R * 0.85, 0, R * 0.42, R * 0.5); ctx.fill(); ctx.globalCompositeOperation = go;
  }
  ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 1; for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(-R * 0.98, k * R * 0.1); ctx.lineTo(-R * 0.66, k * R * 0.1); ctx.stroke(); } // grille
  ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(-R * 0.5, -R * 0.55, R * 0.8, R * 0.08); ctx.fillRect(-R * 0.5, R * 0.47, R * 0.8, R * 0.08); // panel lines
  // the thick front plate
  mFill([R * 0.42, -R * 0.9, R * 0.85, -R * 0.62, R * 1.02, -R * 0.2, R * 1.02, R * 0.2, R * 0.85, R * 0.62, R * 0.42, R * 0.9, R * 0.58, 0], mGrad(R, lx, ly, P.plateL, P.plate), 1.4);
  ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(R * 0.45, -R * 0.86); ctx.lineTo(R * 0.86, -R * 0.6); ctx.lineTo(R * 1.0, -R * 0.2); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,.4)'; for (const [x, y] of [[0.62, -0.6], [0.62, 0.6], [0.9, -0.3], [0.9, 0.3]]) { ctx.beginPath(); ctx.arc(R * x, R * y, R * 0.04, 0, TAU); ctx.fill(); } // rivets
  ctx.fillStyle = '#0c0d0f'; ctx.fillRect(R * 0.78, -R * 0.36, R * 0.12, R * 0.72); // visor slot
  if (P.glow) { ctx.fillStyle = P.red; ctx.fillRect(R * 0.8, -R * 0.32, R * 0.08, R * 0.64); const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,80,50,' + (spin ? 0.6 : 0.3) + ')'; ctx.fillRect(R * 0.72, -R * 0.42, R * 0.24, R * 0.84); ctx.globalCompositeOperation = go; }
}
function drawLevyBody(a, R, P, lx, ly) {
  const tr = ((a.ph || 0) * 3) % 1, aim = a.state === 1;
  for (let s = -1; s <= 1; s += 2) { // treads
    ctx.fillStyle = '#1a1d20'; ctx.fillRect(-R * 0.85, s * R * 0.72 - R * 0.22, R * 1.7, R * 0.44);
    ctx.strokeStyle = 'rgba(120,128,136,.5)'; ctx.lineWidth = 1; for (let k = 0; k < 7; k++) { const x = -R * 0.85 + ((k + tr) / 7) * R * 1.7; ctx.beginPath(); ctx.moveTo(x, s * R * 0.72 - R * 0.2); ctx.lineTo(x, s * R * 0.72 + R * 0.2); ctx.stroke(); }

  }
  mFill([R * 0.75, -R * 0.5, -R * 0.7, -R * 0.55, -R * 0.82, 0, -R * 0.7, R * 0.55, R * 0.75, R * 0.5, R * 0.9, 0], mGrad(R, lx, ly, P.hullL, P.hullD), 1.2);
  // rocket pod: 2 x 3 tubes
  const px = -R * 0.55, pw = R * 0.95, ph = R * 0.8;
  ctx.fillStyle = mGrad(R * 0.6, lx, ly, P.plateL, P.plate); ctx.fillRect(px, -ph / 2, pw, ph);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
    const cx = px + pw * (0.2 + i * 0.3), cy = (j ? 0.2 : -0.2) * ph * 1.1;
    ctx.fillStyle = '#0d0f11'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.11, 0, TAU); ctx.fill();
    if (P.glow && (aim || (i + j) % 2 === 0)) { ctx.fillStyle = aim && Math.sin(G.t * 20) > 0 ? '#ffb090' : P.red; ctx.beginPath(); ctx.arc(cx, cy, R * 0.06, 0, TAU); ctx.fill(); }
  }
  mEye(R * 0.72, 0, R * 0.09, R * 0.12, P, aim ? 2 : 1);
}
function drawLienBody(a, R, P, lx, ly) {
  const spin = G.t * 50 + (a.leg || 0);
  for (let k = 0; k < 4; k++) {
    const an = Math.PI / 4 + k * Math.PI / 2, x = Math.cos(an) * R * 1.05, y = Math.sin(an) * R * 1.05;
    ctx.strokeStyle = P.hullD; ctx.lineWidth = R * 0.22; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(x, y); ctx.stroke();
    ctx.fillStyle = 'rgba(180,190,200,.18)'; ctx.beginPath(); ctx.arc(x, y, R * 0.62, 0, TAU); ctx.fill(); // rotor blur
    if (P.glow) { ctx.strokeStyle = 'rgba(210,220,230,.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + Math.cos(spin + k) * R * 0.6, y + Math.sin(spin + k) * R * 0.6); ctx.lineTo(x - Math.cos(spin + k) * R * 0.6, y - Math.sin(spin + k) * R * 0.6); ctx.stroke(); }
  }
  const hex = []; for (let k = 0; k < 6; k++) { const an = k / 6 * TAU; hex.push(Math.cos(an) * R * 0.62, Math.sin(an) * R * 0.62); }
  mFill(hex, mGrad(R, lx, ly, P.hullL, P.hullD));
  ctx.fillStyle = '#15181b'; ctx.fillRect(R * 0.2, -R * 0.08, R * 0.75, R * 0.16); // gun
  mEye(R * 0.25, 0, R * 0.16, R * 0.16, P);
}
const MACH_BODY = { bailiff: drawBailiffBody, shear: drawShearBody, assessor: drawAssessorBody, levy: drawLevyBody, lien: drawLienBody };
const MACH_VS = { bailiff: 1.45, shear: 1.5, assessor: 1.3, levy: 1.3, lien: 1.4 };
function drawMachine(a) {
  const R = a.r, t = a.type, vs = MACH_VS[t] || 1.4, drop = a.dropIn && a.emerge > 0;
  const s = drop ? 1 : a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1;
  const h = drop ? (a.emerge / 0.55) * 220 : a.d.fly ? (a.h || 0) : 0;
  a.ph = (a.gait != null ? a.gait * 1.4 : a.leg * 10);
  // ground shadow (falls away from the light; farther and softer the higher)
  if (!paintMachShadow(a, s, h)) { ctx.fillStyle = 'rgba(0,0,0,' + (0.32 - Math.min(0.18, h / 900)) + ')'; bE(ctx, a.x + R * 0.25 + h * 0.4, a.y + R * 0.35 + h * 0.6, R * 1.15 * s * vs * (1 - Math.min(0.4, h / 500)), R * 0.85 * s * vs * (1 - Math.min(0.4, h / 500)), a.ang); ctx.fill(); }
  if (drop) { // falling in on a red thruster
    const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createLinearGradient(a.x, a.y - h, a.x, a.y - h - 70); g.addColorStop(0, 'rgba(255,120,60,.8)'); g.addColorStop(1, 'rgba(255,60,40,0)');
    ctx.fillStyle = g; ctx.fillRect(a.x - R * 0.35, a.y - h - 70, R * 0.7, 70); ctx.globalCompositeOperation = go;
  }
  const la = Math.atan2(LIGHT_Y, LIGHT_X) - a.ang, lx = Math.cos(la), ly = Math.sin(la), sc = s * vs * (1 + h / 600), J = bugJolt(a, R); // hit springs (04n-hits): the legs take a third, paintMachBody moves the hull on
  ctx.save(); ctx.translate(a.x + J.x * 0.35, a.y + J.y * 0.35 - h - (a.d.fly ? J.z * 0.6 : 0)); ctx.rotate(a.ang); ctx.scale(sc, sc); ctx.lineJoin = 'round';
  const pm = paintMachBody(a, R, vs, J, sc); // painted art (07g-paint-tithe)
  if (!pm) (MACH_BODY[t] || drawBailiffBody)(a, R, MP, lx, ly);
  const go = ctx.globalCompositeOperation;
  if (a.flash > 0 && !pm) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.7, a.flash * 9) + ')'; bE(ctx, 0, 0, R * 1.05, R * 0.85); ctx.fill(); ctx.globalCompositeOperation = go; }
  if (a.burn > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,120,30,' + (0.22 + 0.12 * Math.sin(G.t * 25 + a.leg * 7)) + ')'; bE(ctx, 0, 0, R * 1.05, R * 0.8); ctx.fill(); ctx.globalCompositeOperation = go; }
  else if (a.slow > 0) { ctx.fillStyle = 'rgba(140,220,80,.2)'; bE(ctx, 0, 0, R, R * 0.75); ctx.fill(); }
  ctx.restore();
  if (a.dk) return; // dying: no bars or signs (04n-kills)
  if (a.calling > 0) { // signalling a drop: a red flare beam and a countdown bar
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,60,40,' + (0.25 + 0.2 * Math.sin(G.t * 20)) + ')'; ctx.fillRect(a.x - 2, a.y - 120, 4, 120); ctx.globalCompositeOperation = go;
    bar(a.x, a.y - a.r - 22, 44, 1 - a.calling / a.callMax, '#ff5a48'); ctx.fillStyle = Math.sin(G.t * 16) > 0 ? '#ff5a48' : '#fff'; ctx.font = '700 16px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', a.x, a.y - a.r - 26);
  }
  if (a.stun > 0) { ctx.strokeStyle = 'rgba(140,220,255,' + (0.5 + 0.4 * Math.sin(G.t * 12)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, a.y - h, a.r + 5, 0, TAU); ctx.stroke(); }
  if (a.big) { bar(a.x, a.y - a.r - 24, 120, a.hp / a.max, '#ff5a48'); ctx.fillStyle = '#ff5a48'; ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('ASSESSOR PRIME', a.x, a.y - a.r - 30); }
  else if (a.d.hvy && a.hp < a.max) bar(a.x, a.y - a.r - 14 - h, 44, a.hp / a.max, '#ff6b4a');
}
const WRECK_STUB = { state: 0, ph: 0.6, leg: 0, fireT: 0, burstN: 0 };
function drawMachWreck(d) {
  const age = G.t - d.t0, t = d.type, vs = MACH_VS[t] || 1.4, R = d.r;
  if (!paintMachWreck(d, age)) {
    ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot + 0.25); ctx.scale(vs * 0.95, vs * 0.95);
    ctx.globalAlpha = Math.min(1, (20 - age) / 3) * 0.95;
    const la = Math.atan2(LIGHT_Y, LIGHT_X) - d.rot; (MACH_BODY[t] || drawBailiffBody)(WRECK_STUB, R, MPW, Math.cos(la), Math.sin(la));
    ctx.restore(); ctx.globalAlpha = 1;
  }
  if (age < 6 && Math.random() < 0.05) { const q = part(d.x + rand(-R, R) * 0.4, d.y + rand(-R, R) * 0.4, rand(-60, 60), rand(-60, 60), 0.25, 1.2, '#ffd890', 0.85); q.kind = 5; } // dying sparks
}
/* fabricator: an armoured octagon on its pad, vent hatches on the rim, a forge glowing in its roof */
function fabOct(x, y, R) { const o = []; for (let k = 0; k < 8; k++) { const an = Math.PI / 8 + k * Math.PI / 4; o.push(x + Math.cos(an) * R, y + Math.sin(an) * R); } return o; }
function drawFab(n) {
  if (tb25Fab(n)) return; // 2.5D (07s-tithe-bases25)
  if (paintFab(n)) return; // painted art (07g-paint-tithe)
  const x = n.x, y = n.y, H = 16, base = fabOct(x, y, FAB_R + 2), top = fabOct(x, y - H, FAB_R - 8), dead = n.dead;
  ctx.fillStyle = 'rgba(0,0,0,.4)'; mPoly(fabOct(x + 16, y + 20, FAB_R + 6)); ctx.fill(); // shadow
  for (let k = 0; k < 8; k++) { // walls, lit by facing
    const j = (k + 1) % 8, an = Math.PI / 8 + (k + 0.5) * Math.PI / 4, f = clamp(0.5 + 0.5 * (Math.cos(an) * LIGHT_X + Math.sin(an) * LIGHT_Y), 0, 1);
    const c = dead ? 30 + f * 24 : 58 + f * 70;
    ctx.beginPath(); ctx.moveTo(base[k * 2], base[k * 2 + 1]); ctx.lineTo(base[j * 2], base[j * 2 + 1]); ctx.lineTo(top[j * 2], top[j * 2 + 1]); ctx.lineTo(top[k * 2], top[k * 2 + 1]); ctx.closePath();
    ctx.fillStyle = 'rgb(' + (c | 0) + ',' + ((c * 1.04) | 0) + ',' + ((c * 1.1) | 0) + ')'; ctx.fill();
  }
  mPoly(top); const tg = ctx.createLinearGradient(x - 40, y - H - 40, x + 40, y - H + 40); tg.addColorStop(0, dead ? '#3a3633' : '#a2acb6'); tg.addColorStop(1, dead ? '#1c1a18' : '#4e5760'); ctx.fillStyle = tg; ctx.fill();
  ctx.fillStyle = 'rgba(215,224,231,.48)'; ctx.fillRect(x - 28, y - H - 28, 56, 1);
  // hazard band on the roof edge
  ctx.save(); mPoly(top); ctx.clip(); ctx.strokeStyle = dead ? 'rgba(80,70,40,.6)' : 'rgba(201,162,39,.85)'; ctx.lineWidth = 5; mPoly(top); ctx.stroke(); ctx.restore();
  // forge in the roof
  const pu = 0.6 + 0.4 * Math.sin(n.pulse || 0), fx = x - 4, fy = y - H - 2;
  ctx.fillStyle = '#121416'; ctx.beginPath(); ctx.arc(fx, fy, 15, 0, TAU); ctx.fill();
  if (!dead) {
    const fg = ctx.createRadialGradient(fx, fy, 1, fx, fy, 13); fg.addColorStop(0, '#ffe0a0'); fg.addColorStop(0.4, '#ff6a2a'); fg.addColorStop(1, '#5a1208'); ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(fx, fy, 12, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 * pu; ctx.drawImage(lightSprite('255,110,40'), fx - 30, fy - 30, 60, 60); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  ctx.strokeStyle = dead ? '#2a2725' : '#30363c'; ctx.lineWidth = 2; for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(fx - 12, fy + k * 6); ctx.lineTo(fx + 12, fy + k * 6); ctx.stroke(); } // grate
  for (const sx of [-22, 24]) { // stacks
    ctx.fillStyle = dead ? '#1e1c1a' : '#3c434a'; ctx.beginPath(); ctx.ellipse(x + sx, y - H - 18, 6, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#0c0d0e'; ctx.beginPath(); ctx.ellipse(x + sx, y - H - 18, 3.5, 3, 0, 0, TAU); ctx.fill();
  }
  if (!dead) { const an = G.t * 1.6 + (n.rot || 0), ex = x + 18, ey = y - H + 16; mEye(ex, ey, 3.4, 3.4, MP, 1.3); ctx.strokeStyle = 'rgba(255,60,40,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(an) * 26, ey + Math.sin(an) * 26); ctx.stroke(); } // sensor sweeping
  for (const h of n.holes) { // vent hatches
    ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.ang);
    if (h.dead) { ctx.fillStyle = '#141210'; ctx.fillRect(-9, -13, 14, 26); ctx.fillStyle = 'rgba(255,120,40,' + (0.2 + 0.15 * Math.sin(G.t * 6 + h.ang)) + ')'; ctx.fillRect(-6, -4, 6, 8); ctx.restore(); continue; }
    ctx.fillStyle = '#2a2f34'; ctx.fillRect(-12, -15, 18, 30);
    const op = h.open > 0 ? Math.min(1, h.open * 4) : 0;
    ctx.fillStyle = '#0a0b0c'; ctx.fillRect(-8, -11, 10, 22);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,70,40,' + (0.45 + 0.35 * op + 0.15 * Math.sin(G.t * 3 + h.ang)) + ')'; ctx.fillRect(-6, -9 - op * 2, 6, 18 + op * 4); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#4a525a'; ctx.fillRect(-8, -11 - op * 10, 10, 5); ctx.fillRect(-8, 6 + op * 10, 10, 5); // hatch doors slide apart
    ctx.fillStyle = '#c9a227'; ctx.fillRect(4, -15, 2, 30);
    ctx.restore();
    if (h.flash > 0) { h.flash -= 1 / 60; ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, TAU); ctx.fill(); }
    if (h.hp < h.max) bar(h.x, h.y - h.r - 12, 34, h.hp / h.max, '#d59cff');
  }
  if (dead) { ctx.fillStyle = 'rgba(10,8,6,.5)'; ctx.beginPath(); ctx.moveTo(x - 30, y - H - 10); ctx.lineTo(x + 5, y - H + 6); ctx.lineTo(x + 26, y - H - 20); ctx.lineTo(x + 10, y - H + 26); ctx.lineTo(x - 20, y - H + 18); ctx.closePath(); ctx.fill(); } // caved-in roof
}
/* ground-level warnings (drawn after the breaches): drop zones and Levy target rings */
function drawMachWorld(vis) {
  if (!G.machDrops.length && !G.machRockets.length && !isMach()) return;
  for (const d of G.machDrops) {
    if (!vis(d.x, d.y, 120) || d.spawned >= d.n) continue;
    const pu = 0.5 + 0.5 * Math.sin(G.t * 10), f = Math.min(1, d.t / DROP_ARRIVE), up = v25Flat(d.x, d.y); if (up) ctx.translate(0, up);
    ctx.strokeStyle = 'rgba(255,60,40,' + (0.45 + 0.35 * pu) + ')'; ctx.lineWidth = 3; ctx.setLineDash([12, 8]); ctx.lineDashOffset = -G.t * 40;
    ctx.beginPath(); ctx.arc(d.x, d.y, 70, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,50,30,' + (0.08 + 0.1 * f) + ')'; ctx.beginPath(); ctx.arc(d.x, d.y, 70 * f, 0, TAU); ctx.fill();
    for (let k = 0; k < 4; k++) { const an = k * Math.PI / 2 + G.t * 0.8, r0 = 84 + pu * 6; ctx.fillStyle = 'rgba(255,70,50,.85)'; ctx.beginPath(); ctx.moveTo(d.x + Math.cos(an) * r0, d.y + Math.sin(an) * r0); ctx.lineTo(d.x + Math.cos(an + 0.12) * (r0 + 14), d.y + Math.sin(an + 0.12) * (r0 + 14)); ctx.lineTo(d.x + Math.cos(an - 0.12) * (r0 + 14), d.y + Math.sin(an - 0.12) * (r0 + 14)); ctx.closePath(); ctx.fill(); }
    if (up) ctx.translate(0, -up);
  }
  const ring = (x, y, f) => { y += v25Flat(x, y); // a Levy target: closes in as the rocket nears
    const r = 58 * (1.4 - 0.4 * f); ctx.strokeStyle = 'rgba(255,60,40,' + (0.5 + 0.4 * Math.sin(G.t * 24)) + ')'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,40,20,' + (0.08 + 0.18 * f) + ')'; ctx.beginPath(); ctx.arc(x, y, 58 * f, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 12, y); ctx.lineTo(x + 12, y); ctx.moveTo(x, y - 12); ctx.lineTo(x, y + 12); ctx.stroke();
  };
  for (const a of G.aliens) if (a.type === 'levy' && a.state === 1 && a.hp > 0 && vis(a.tx, a.ty, 80)) ring(a.tx, a.ty, 0.5 * (1 - a.stT / 1.1));
  for (const r of G.machRockets) if (vis(r.tx, r.ty, 80)) ring(r.tx, r.ty, 0.5 + 0.5 * r.t / r.flight);
}
/* things above the ground: aim lasers, rockets in flight, Collector dropships (drawn after the flyers) */
function drawMachAir(vis) {
  if (V25.on && ti25Air(vis)) return; // 07s-tithe25
  if (!G.machDrops.length && !G.machRockets.length && !isMach()) return;
  const go = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const a of G.aliens) { // red aim lasers before a burst
    if (a.hp <= 0 || a.state !== 1 || (a.type !== 'bailiff' && a.type !== 'assessor') || !vis(a.x, a.y, 600)) continue;
    const p = machAim(a), an = a.type === 'assessor' ? a.ang : Math.atan2(p.y - a.y, p.x - a.x), L = a.type === 'assessor' ? 640 : Math.min(640, Math.hypot(p.x - a.x, p.y - a.y) + 40);
    ctx.strokeStyle = 'rgba(255,50,30,' + (0.35 + 0.3 * Math.sin(G.t * 40)) + ')'; ctx.lineWidth = a.type === 'assessor' ? 3 : 1.4;
    for (const sd of a.type === 'assessor' ? [-1, 1] : [0]) { const ox = -Math.sin(a.ang) * sd * a.r * 0.95 * 1.3, oy = Math.cos(a.ang) * sd * a.r * 0.95 * 1.3; ctx.beginPath(); ctx.moveTo(a.x + ox, a.y + oy); ctx.lineTo(a.x + ox + Math.cos(an) * L, a.y + oy + Math.sin(an) * L); ctx.stroke(); }
  }
  ctx.globalCompositeOperation = go;
  for (const r of G.machRockets) { // rockets: body high in the air, a hot tail
    if (!vis(r.x, r.y, 200)) continue;
    const f = r.t / r.flight, an = Math.atan2(r.ty - r.sy, r.tx - r.sx), tilt = (0.5 - f) * 0.9;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; bE(ctx, r.x + r.h * 0.4, r.y + r.h * 0.6, 6, 3, an); ctx.fill();
    ctx.save(); ctx.translate(r.x, r.y - r.h); ctx.rotate(an - tilt * Math.sign(Math.cos(an)));
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,140,60,.8)'; bE(ctx, -12, 0, 10, 3.5); ctx.fill(); ctx.globalCompositeOperation = go;
    if (!paintRocket()) { ctx.fillStyle = '#3a4046'; ctx.fillRect(-7, -2.5, 14, 5); ctx.fillStyle = '#ff3b2e'; ctx.fillRect(5, -2.5, 3, 5); }
    ctx.restore();
  }
  for (const d of G.machDrops) { // Collector dropship
    const s = dropShip(d); if (!vis(s.x, s.y, 300)) continue;
    const ang = Math.atan2(d.dy, d.dx), k = 1 + s.h / 500;
    if (!paintShip(d, s, ang, k)) {
    ctx.save(); ctx.globalAlpha = 0.35; ctx.translate(s.x + s.h * 0.45, s.y + s.h * 0.7); ctx.rotate(ang + s.spin); ctx.fillStyle = '#000'; collectorShape(1); ctx.fill(); ctx.restore(); // shadow
    ctx.save(); ctx.translate(s.x, s.y - s.h * 0.35); ctx.rotate(ang + s.spin); ctx.scale(k, k);
    const la = Math.atan2(LIGHT_Y, LIGHT_X) - ang, lx = Math.cos(la), ly = Math.sin(la);
    collectorShape(1); ctx.fillStyle = mGrad(70, lx, ly, '#9aa4ae', '#2a3036'); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-40, -6, 70, 12); ctx.fillStyle = '#1a1d20'; ctx.fillRect(-26, -14, 30, 28); // cargo bay (open while dropping)
    if (d.t >= DROP_ARRIVE && d.spawned < d.n) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,70,40,.5)'; ctx.fillRect(-24, -12, 26, 24); ctx.globalCompositeOperation = go; }
    for (const [ex, ey] of [[-46, -34], [-46, 34], [10, -46], [10, 46]]) { // engine pods
      ctx.fillStyle = '#20252a'; bE(ctx, ex, ey, 11, 8); ctx.fill();
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,120,60,' + (0.55 + 0.25 * Math.sin(G.t * 30 + ex)) + ')'; bE(ctx, ex, ey, 6, 5); ctx.fill(); ctx.globalCompositeOperation = go;
    }
    mEye(58, 0, 4, 5, MP, 1.5);
    if (d.flash > 0) { collectorShape(1); ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.7, d.flash * 7) + ')'; ctx.fill(); }
    ctx.restore();
    }
    if (!d.down && d.hp < d.maxHp && d.t > 0.5 && d.t < (d.end || 1e9) + 1.5) { // hull bar
      const bx = s.x, by = s.y - s.h * 0.35 - 62 * k, f = Math.max(0, d.hp / d.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(bx - 32, by, 64, 6); ctx.fillStyle = f > 0.5 ? '#ffd34a' : '#ff5a48'; ctx.fillRect(bx - 31, by + 1, 62 * f, 4);
    }
  }
}
function collectorShape() { // top view: a blunt arrowhead hull with swept stub wings
  mPoly([66, 0, 40, -16, 14, -22, 8, -54, -10, -58, -30, -26, -60, -40, -72, -38, -62, -14, -66, 0, -62, 14, -72, 38, -60, 40, -30, 26, -10, 58, 8, 54, 14, 22, 40, 16]);
}
/* lights and glow (renderLighting): eyes, cores, bolts' sources, drop rings, dropship engines, fabricator forges */
function machLight(a, L, E) {
  if (V25.on && ti25Light(a, L, E)) return;
  const hx = a.x + Math.cos(a.ang) * a.r * 0.8, hy = a.y + Math.sin(a.ang) * a.r * 0.8 - (a.d.fly ? a.h || 0 : 0);
  E(hx, hy, a.type === 'assessor' ? 16 : 9, '255,60,40', a.state === 1 ? 1 : 0.7);
  if (a.type === 'assessor') { const bx = a.x - Math.cos(a.ang) * a.r * 0.85, by = a.y - Math.sin(a.ang) * a.r * 0.85; L(bx, by, 70, '255,130,50', 0.35); E(bx, by, 16, '255,140,50', 0.6 + 0.3 * Math.sin(G.t * 5 + a.leg)); }
  if (a.fireT > 0) L(hx, hy, 90, '255,80,50', 0.5);
  if (a.dropIn && a.emerge > 0) L(a.x, a.y, 80, '255,90,50', 0.4);
  if (a.stun > 0) L(a.x, a.y, 50, '120,200,255', 0.5);
  if (a.burn > 0) L(a.x, a.y, 60, '255,130,40', 0.4);
}
function machLights(L, E, vis) {
  const w = G.world; if (!w) return;
  for (const n of w.nests) {
    if (!n.fab || !vis(n.x, n.y, 200) || tb25FabLights(n, L)) continue;
    if (n.dead) { L(n.x, n.y - 10, 80, '255,90,40', 0.15); continue; }
    const pu = 0.6 + 0.4 * Math.sin(n.pulse || 0);
    L(n.x - 4, n.y - 18, 150, '255,110,40', 0.45 * pu); E(n.x - 4, n.y - 18, 22, '255,140,60', 0.9 * pu);
    for (const h of n.holes) if (!h.dead) { L(h.x, h.y, 60, '255,70,40', 0.3 + 0.3 * (h.open || 0)); E(h.x, h.y, 10, '255,80,50', 0.7); }
  }
  if (V25.on && ti25AirLights(L, E, vis)) return;
  for (const d of G.machDrops) { if (d.spawned < d.n) L(d.x, d.y, 120, '255,50,30', 0.25 + 0.15 * Math.sin(G.t * 10)); const s = dropShip(d); if (vis(s.x, s.y, 200)) { L(s.x, s.y, 160, '255,120,60', 0.35); E(s.x, s.y - s.h * 0.35, 30, '255,130,70', 0.6); } }
  for (const r of G.machRockets) { L(r.x, r.y - r.h, 80, '255,140,60', 0.5); E(r.x, r.y - r.h, 14, '255,180,90', 1); L(r.tx, r.ty, 70, '255,40,20', 0.3); }
}
/* briefing / HUD words */
const nestWord = (w, n) => w && w.faction === MACH_ID ? (n === 1 ? 'Fabricator' : 'Fabricators') : w && w.faction === 'coda' ? (n === 1 ? 'Spire' : 'Spires') : (n === 1 ? 'Nest' : 'Nests');
const nestTag = () => G.world && G.world.faction === MACH_ID ? 'FAB' : G.world && G.world.faction === 'coda' ? 'SPIRE' : 'NEST';
function enemyChip(w) { const f = facInfo(w && w.faction); return '<span class="chip fac" style="--hz:' + f.col + '" data-tip="' + f.tip + ' Sneak and tag a patrol (' + controlLabel('KeyZ') + ') to track its heading.">◆ ENEMY: ' + f.name.toUpperCase() + '</span>'; }
/* a Tithe bolt: a hot red slug with a short streak (09-render bullet pass) */
function drawBolt(b) {
  const big = b.color === HBOLT_COL, go = ctx.globalCompositeOperation, l = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / l, uy = b.vy / l, L = big ? 26 : 20;
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  ctx.strokeStyle = big ? 'rgba(255,120,40,.45)' : 'rgba(255,50,30,.45)'; ctx.lineWidth = big ? 8 : 6; ctx.beginPath(); ctx.moveTo(b.x - ux * L, b.y - uy * L); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.strokeStyle = big ? '#ffc080' : '#ff8a70'; ctx.lineWidth = big ? 3.5 : 2.5; ctx.beginPath(); ctx.moveTo(b.x - ux * L * 0.6, b.y - uy * L * 0.6); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.fillStyle = '#fff0e0'; ctx.beginPath(); ctx.arc(b.x, b.y, big ? 2.6 : 2, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = go; ctx.lineCap = 'butt';
}

/* player shots and blasts against the dropships */
function bulletShip(b) {
  for (const d of G.machDrops) {
    if (d.down) continue;
    const q = shipPos(d); if (d2(b.x, b.y, q.x, q.y) > SHIP_R * SHIP_R) continue;
    if (b.pierce) { if (b.shipHit === d) return false; b.shipHit = d; damageShip(d, b.dmg, b.pen); return false; }
    damageShip(d, b.blast ? (b.impact || 0) : b.dmg, b.blast ? (b.ipen || 5) : b.pen);
    return true;
  }
  return false;
}
function shipBlast(x, y, r, dmg) {
  const pen = r < 60 ? 3 : r < 100 ? 4 : 5;
  for (const d of G.machDrops) {
    if (d.down) continue;
    const q = shipPos(d), dd = Math.sqrt(d2(x, y, q.x, q.y));
    if (dd < r + SHIP_R) damageShip(d, dmg * (1 - 0.5 * dd / (r + SHIP_R)), pen);
  }
}
