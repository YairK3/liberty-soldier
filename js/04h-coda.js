/* ===================== the Coda: a third enemy faction (glass-shelled psions) =====================
   Lore (02b-story CODA_INTEL): the Chorus was a distress call, and the Coda are what answered it. Glass-shelled minds from deeper
   space that sing in light; they came to end the song, and everyone listening to it.
   Same pipeline as the Tithe (04f-machines): units are ALIENS entries flagged `coda` (grid, damageAlien, armour, kills, stratagems,
   sentries, the walker all work) with their own AI in updateCoda(). Nests become spires (n.spire: the nest's holes are its prongs),
   breaches become warp rifts, bug spawns are swapped by codaSwap() in spawnAlien. Vigils and Requiems carry a regenerating shield
   (a.shp) that damageAlien drains first (codaShieldHit): small arms do half to it, explosives, arc, lasers and heavy rounds 1.5x. */
const CODA_ID = 'coda';
/* switch: false keeps the Coda out of every mission, war map, briefing and Daily Op (factionFor never picks them, and
   window.__faction = 'coda' is ignored). Their code stays loaded; set it to true to bring them back. Tests flip it too. */
let CODA_ON = false;
FACTIONS.coda = { name: 'The Coda', short: 'CODA', col: '#c08cff', tip: 'Glass-shelled psions. Murmur swarms, Lyres (slow orbs: sidestep), shielded Vigils, blinking Flickers, Requiem tripods (heart opens after the beam). Shields shrug off small arms: use explosives, arc or lasers. Spires replace nests.' };
const isCoda = () => G.faction === CODA_ID;
G.codaRifts = [];
const CODA_COL = '#c08cff', ORB_COL = '#e98cff';
const isOrb = b => b.color === ORB_COL;

/* units. ward = shield points (regenerates CODA_SH.delay s after the last hit). hvy = counts as a heavy. ord = the bug kill Major Order it counts for. */
Object.assign(ALIENS, {
  murmur: { name: 'Murmur', r: 9, hp: 42, speed: 158, dmg: 9, atk: 0.85, color: '#9a90bf', dark: '#241e38', armor: 0, coda: 1 },
  lyre: { name: 'Lyre', r: 11, hp: 85, speed: 84, dmg: 18, atk: 3.1, color: '#a99dd0', dark: '#282140', keep: 380, armor: 0, coda: 1, ord: 'spitter' },
  vigil: { name: 'Vigil', r: 15, hp: 150, speed: 80, dmg: 20, atk: 1.6, color: '#958bbd', dark: '#231d3a', armor: 1, ward: 220, coda: 1, ord: 'brute' },
  flicker: { name: 'Flicker', r: 10, hp: 60, speed: 125, dmg: 15, atk: 1.1, color: '#b8aee0', dark: '#2a2344', armor: 0, coda: 1, ord: 'hunter' },
  requiem: { name: 'Requiem', r: 28, hp: 950, speed: 44, dmg: 32, atk: 6, color: '#8d84b0', dark: '#211b34', armor: 3, ward: 420, coda: 1, hvy: 1, ord: 'charger' },
});
{ // every unit type gets the same fields in the same order, so a.d.fly and the like stay fast with a dozen types on the map
  const blank = {}; for (const t in ALIENS) for (const k in ALIENS[t]) blank[k] = undefined;
  for (const t in ALIENS) ALIENS[t] = Object.assign({}, blank, ALIENS[t]);
}
const CODA_TYPES = ['murmur', 'lyre', 'vigil', 'flicker', 'requiem'];
const CODA_SH = { delay: 3.5, regen: 0.35, small: 0.5, strong: 1.5, dot: 0.4 };
Object.assign(BARKS, { killsC: ['Shattered!', 'Glass on the floor!', 'Song\'s over!', 'Curtain call!'], spire: ['Spire down!', 'That one went quiet!', 'Spire shattered!'] });

/* unit mix on Coda maps (normalised weights, like alienType) */
function codaType() {
  const L = G.level;
  const w = [['murmur', Math.max(30, 48 - L)], ['lyre', Math.min(22, 12 + L)], ['vigil', Math.min(14, 4 + L)], ['flicker', Math.min(12, 3 + L * 0.9)], ['requiem', L >= 5 ? Math.min(5, 1 + (L - 5) * 0.5) : 0]];
  let tot = 0; for (const e of w) tot += e[1];
  let r = Math.random() * tot;
  for (const e of w) { r -= e[1]; if (r < 0) return e[0]; }
  return 'murmur';
}
/* a bug type asked for by shared code becomes its Coda counterpart */
function codaSwap(type) {
  if (ALIENS[type] && ALIENS[type].coda) return type;
  switch (type) {
    case 'skitter': return 'murmur';
    case 'hunter': case 'burrower': case 'flyer': return 'flicker';
    case 'spitter': case 'spewer': return 'lyre';
    case 'brute': case 'charger': return 'vigil';
    case 'titan': return 'requiem';
  }
  return 'murmur';
}
/* called by spawnAlien for every Coda unit; `was` is the type the caller asked for */
function codaInit(a, was) {
  a.mlosT = 0; a.mlos = false; a.fireT = 0; a.stepT = 0; a.chg = 0;
  if (was === 'titan' && a.type === 'requiem') { a.big = true; a.r = 38; a.hp = a.max = a.hp * 3; } // Great Requiem: the answer to the Bile Titan
  if (a.d.ward) { a.shp = a.shMax = a.d.ward * G.diff.hp * (a.big ? 2 : 1); a.shT = 0; a.shHit = 0; }
}
/* the shield takes the hit first (damageAlien). Overflow is lost: break it, then hurt the body. */
function codaShieldHit(a, dmg, kx, ky, quiet, pen) {
  const strong = pen == null || pen >= 3;
  a.shp -= dmg * (quiet ? CODA_SH.dot : strong ? CODA_SH.strong : CODA_SH.small); a.shT = CODA_SH.delay; a.aggro = true;
  if (!quiet) {
    a.shHit = 0.18; const kl = Math.hypot(kx, ky) || 1, R = a.r * 1.45, x = a.x - kx / kl * R, y = a.y - ky / kl * R;
    for (let i = 0; i < 3; i++) { const q = part(x, y, rand(-90, 90), rand(-90, 90), 0.25, 1.6, '#e2c8ff', 0.85); q.kind = 5; }
    AU.play('cshield', 0, a.x, a.y);
  }
  if (a.shp <= 0) { a.shp = 0; a.shDown = 0.4; codaShatter(a.x, a.y, a.r * 1.45, 18); AU.play('cpop', 0, a.x, a.y); }
  return strong ? 'hit' : 'half';
}
function codaShatter(x, y, R, n) { // a ring of glass and light flying apart
  for (let i = 0; i < n; i++) { const an = i / n * TAU + rand(-0.2, 0.2), sp = rand(120, 260); const q = part(x + Math.cos(an) * R, y + Math.sin(an) * R, Math.cos(an) * sp, Math.sin(an) * sp, rand(0.3, 0.6), rand(1.4, 2.4), i % 2 ? '#d8b8ff' : '#f4ecff', 0.9); q.kind = 5; }
}

/* ---------- world: spires replace nests ---------- */
/* runs at the end of genWorld on Coda maps (no RNG, so the seeded layout stays the same): each nest becomes a crystal spire with 3-4
   prongs round it. Prongs are the nest's holes: explosives shatter them, and a spire with no prongs left falls. */
const SPIRE_R = 30, SPIRE_PRONG = 76;
function codaWorld(w, level) {
  for (const n of w.nests) {
    n.spire = true; n.r = SPIRE_R;
    const nv = Math.min(n.holes.length, 3 + (level >= 7 ? 1 : 0));
    n.holes.length = nv;
    n.holes.forEach((h, i) => { const a = n.rot + i / nv * TAU; h.x = n.x + Math.cos(a) * SPIRE_PRONG; h.y = n.y + Math.sin(a) * SPIRE_PRONG; h.r = 18; h.ang = a; h.open = 0; });
    n.stalks = []; n.eggs = []; n.spores = [];
  }
}
/* the glassy ground under a spire (baked once, drawn by drawGround like nest dirt) */
function bakeSpirePad(n, pal) {
  const K = 1.25, R = 170, S = (R + 30) * 2, cv = makeCanvas(S * K, S * K), g = cv.getContext('2d'), rr = mulberry32((n.x * 11 + n.y * 5) | 0), c = S / 2;
  g.scale(K, K);
  const sg = g.createRadialGradient(c, c, 10, c, c, R); sg.addColorStop(0, 'rgba(30,18,52,.75)'); sg.addColorStop(0.55, 'rgba(40,24,70,.45)'); sg.addColorStop(1, 'rgba(40,24,70,0)');
  g.fillStyle = sg; g.beginPath(); g.arc(c, c, R, 0, TAU); g.fill();
  for (let i = 0; i < 26; i++) { // fused glass sheets
    const a = rr() * TAU, d = 20 + rr() * (R - 60), x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, s = 6 + rr() * 16, k = 3 + ((rr() * 3) | 0);
    g.beginPath(); for (let j = 0; j < k; j++) { const b = j / k * TAU + rr() * 0.6; g.lineTo(x + Math.cos(b) * s, y + Math.sin(b) * s * 0.7); } g.closePath();
    g.fillStyle = rr() < 0.5 ? 'rgba(150,120,210,.22)' : 'rgba(20,12,36,.35)'; g.fill(); g.strokeStyle = 'rgba(220,200,255,.18)'; g.lineWidth = 0.8; g.stroke();
  }
  g.lineCap = 'round';
  for (let i = 0; i < 9; i++) { // resonance lines running out from the spire
    let a = n.rot + i / 9 * TAU + rr() * 0.3, d = 34; g.beginPath(); g.moveTo(c + Math.cos(a) * d, c + Math.sin(a) * d);
    while (d < R - 20) { d += 14 + rr() * 16; a += (rr() - 0.5) * 0.35; g.lineTo(c + Math.cos(a) * d, c + Math.sin(a) * d); }
    g.strokeStyle = 'rgba(190,140,255,.28)'; g.lineWidth = 2.2; g.stroke(); g.strokeStyle = 'rgba(240,225,255,.22)'; g.lineWidth = 0.8; g.stroke();
  }
  g.strokeStyle = 'rgba(200,160,255,.22)'; g.lineWidth = 1.2; g.setLineDash([6, 8]); g.beginPath(); g.arc(c, c, SPIRE_PRONG, 0, TAU); g.stroke(); g.setLineDash([]); // the prong circle
  for (let i = 0; i < 70; i++) { g.fillStyle = rr() < 0.5 ? 'rgba(235,220,255,.2)' : 'rgba(0,0,0,.2)'; g.fillRect(c + (rr() - 0.5) * R * 1.6, c + (rr() - 0.5) * R * 1.6, 1.2, 1.2); }
  n.creepCv = cv; n.creepS = S;
}
/* bullets glance off the spire's crystal (rockets burst on it, which can reach the prongs) */
function bulletSpire(b) {
  for (const n of G.world.nests) if (n.spire && !n.dead && d2(b.x, b.y, n.x, n.y) < SPIRE_R * SPIRE_R) { if (!b.blast && !b.flame) { const q = part(b.x, b.y, -b.vx * 0.1, -b.vy * 0.1, 0.3, 1.8, '#e2c8ff', 0.85); q.kind = 5; } return true; }
  return false;
}
/* a unit steps out of a prong's light */
function spireSpawned(n, h, a) { h.open = 0.6; a.x = h.x + Math.cos(h.ang) * 16; a.y = h.y + Math.sin(h.ang) * 16; a.ang = h.ang; a.warp = true; AU.play('chime', 1, h.x, h.y); }
function spireDown(n) {
  codaShatter(n.x, n.y, 20, 40);
  for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, sp = rand(80, 280); const q = part(n.x, n.y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1, 1.8), rand(2, 3.6), i % 3 ? '#3a2e58' : '#cdb4ff', 0.97); q.kind = 1; q.h = 6; q.vh = rand(240, 520); }
  blastFx(n.x, n.y, 90); AU.play('cpop', 1, n.x, n.y); AU.play('bigboom', 0, n.x, n.y);
}

/* ---------- AI ---------- */
/* called from updateAliens for aggressive Coda units. Writes FLY = { x, y, s } (direction and speed), like the flyer. */
function updateCoda(a, dt, p, dx, dy, dist, pAlive) {
  const t = a.type; let spd = a.d.speed * G.diff.speed, wx = 0, wy = 0;
  a.stT -= dt; a.fireT = Math.max(0, a.fireT - dt);
  a.mlosT -= dt; if (a.mlosT <= 0) { a.mlosT = 0.3; a.mlos = pAlive && dist < 820 && lineOfSight(a.x, a.y, p.x, p.y); }
  const ux = dx / dist, uy = dy / dist;
  if (t === 'murmur') { // swarm: glides straight in with a weave, claws at contact
    wx = ux; wy = uy; const s = Math.sin(a.leg * 3.4) * 0.45 * a.side; wx += -uy * s; wy += ux * s;
    if (dist < a.r + p.r + 6 && a.atkT <= 0 && pAlive) { a.atkT = a.d.atk; bugHit(a.d.dmg, a); }
  } else if (t === 'lyre') { // keeps its distance, gathers an orb at its fork for 0.8 s, then lobs it slowly where you stood
    if (a.state === 0) {
      const keep = a.d.keep;
      if (dist > keep + 50) { wx = ux; wy = uy; } else if (dist < keep - 90) { wx = -ux; wy = -uy; } else { wx = -uy * a.side * 0.6; wy = ux * a.side * 0.6; spd *= 0.5; }
      if (Math.random() < dt * 0.3) a.side = -a.side;
      if (a.atkT <= 0 && pAlive && a.mlos && dist < 640 && !G.tut) { a.state = 1; a.stT = 0.8; a.chg = 0; AU.play('orbcharge', 0, a.x, a.y); }
    } else {
      spd = 0; a.chg = 1 - a.stT / 0.8;
      if (a.stT <= 0) {
        a.state = 0; a.chg = 0; a.atkT = a.d.atk * rand(0.85, 1.2);
        const mx = a.x + Math.cos(a.ang) * a.r * 1.9, my = a.y + Math.sin(a.ang) * a.r * 1.9, b = fireBullet(mx, my, Math.atan2(p.y - my, p.x - mx), 240, a.d.dmg, 1, 3.2, null, ORB_COL);
        if (b) b.src = 'a Lyre orb';
        a.fireT = 0.15; addLight(mx, my, 90, '230,140,255', 0.35, 0.7); AU.play('orb', 0, a.x, a.y);
      }
    }
    if (dist < a.r + p.r + 4 && a.atkT <= 0 && pAlive) { a.atkT = 1.2; bugHit(a.d.dmg * 0.5, a); }
  } else if (t === 'vigil') { // shielded halberdier: marches in, raises the blade (0.45 s), sweeps a wide arc in front
    if (a.state === 0) {
      wx = ux; wy = uy; if (dist < 46) spd = 0;
      if (dist < 82 && a.atkT <= 0 && pAlive) { a.state = 1; a.stT = 0.45; AU.play('servo', 1, a.x, a.y); }
    } else if (a.state === 1) { spd = 0; if (a.stT <= 0) { a.state = 2; a.stT = 0.25; a.hitDone = false; AU.play('slash', 0, a.x, a.y); } }
    else {
      spd = 0;
      if (!a.hitDone && pAlive && dist < a.r + p.r + 40 && Math.abs(angDiff(a.ang, Math.atan2(dy, dx))) < 1.2) { a.hitDone = true; bugHit(a.d.dmg, a); p.vx += ux * 260; p.vy += uy * 260; }
      if (a.stT <= 0) { a.state = 0; a.atkT = a.d.atk * rand(0.85, 1.15); }
    }
  } else if (t === 'flicker') { // blinker: a shimmer marks where it will appear (0.5 s), usually behind you; then it is there and slashes
    if (a.state === 0) {
      wx = ux; wy = uy; const s = Math.sin(a.leg * 5) * 0.5 * a.side; wx += -uy * s; wy += ux * s;
      if (dist < a.r + p.r + 6 && a.atkT <= 0 && pAlive) { a.atkT = a.d.atk; bugHit(a.d.dmg * 0.6, a); }
      if (a.stT <= 0 && pAlive && dist < 720 && dist > 70 && !G.tut) {
        let tx, ty, ok = false;
        for (let k = 0; k < 8 && !ok; k++) {
          if (dist > 360) { const hop = 220, an = Math.atan2(dy, dx) + rand(-0.5, 0.5); tx = a.x + Math.cos(an) * hop; ty = a.y + Math.sin(an) * hop; }
          else { const an = p.ang + Math.PI + rand(-1.3, 1.3), r = rand(48, 70); tx = p.x + Math.cos(an) * r; ty = p.y + Math.sin(an) * r; } // in your blind spot
          ok = tx > 30 && ty > 30 && tx < G.world.W - 30 && ty < G.world.H - 30 && !rockHit(tx, ty, a.r + 4);
        }
        if (ok) { a.state = 1; a.stT = 0.5; a.tx = tx; a.ty = ty; AU.play('orbcharge', 1, tx, ty); } else a.stT = 0.5;
      }
    } else if (a.state === 1) {
      spd = 0;
      if (a.stT <= 0) {
        codaBlinkFx(a.x, a.y); a.x = a.tx; a.y = a.ty; a.vx = a.vy = 0; codaBlinkFx(a.x, a.y); AU.play('blink', 0, a.x, a.y);
        a.state = 2; a.stT = 0.3; a.hitDone = false; a.ang = Math.atan2(p.y - a.y, p.x - a.x);
      }
    } else {
      wx = ux; wy = uy; spd = 260;
      if (!a.hitDone && pAlive && dist < a.r + p.r + 14) { a.hitDone = true; bugHit(a.d.dmg, a); }
      if (a.stT <= 0) { a.state = 0; a.stT = rand(2.2, 3.2); }
    }
  } else if (t === 'requiem') { // tripod: strides in, focuses (1.2 s, a thin aim line), sweeps a beam for 2.2 s, then vents 3 s with its heart open
    const range = a.big ? 520 : 420;
    if (a.state === 0) {
      heavyTurn(a, dx, dy, dt, HEAVY_TURN * 0.7);
      if (dist > 280) { wx = Math.cos(a.ang); wy = Math.sin(a.ang); } else spd = 0;
      if (a.atkT <= 0 && pAlive && a.mlos && dist < range && !G.tut) { a.state = 1; a.stT = 1.2; a.beamA = Math.atan2(dy, dx); AU.play('orbcharge', 2, a.x, a.y); }
    } else if (a.state === 1 || a.state === 2) {
      spd = 0;
      const rate = a.state === 1 ? 1.6 : 0.5; a.beamA += clamp(angDiff(a.beamA, Math.atan2(dy, dx)), -dt * rate, dt * rate); a.ang = a.beamA;
      if (a.state === 1) { if (a.stT <= 0) { a.state = 2; a.stT = 2.2; } }
      else {
        const ca = Math.cos(a.beamA), sa = Math.sin(a.beamA), mx0 = a.x + ca * a.r * 0.9, my0 = a.y + sa * a.r * 0.9;
        let bl = range; // the beam stops at a shield dome and at rocks
        for (const sh of G.shields) { const fx = sh.x - mx0, fy = sh.y - my0, tc = fx * ca + fy * sa, dq = fx * fx + fy * fy - tc * tc; if (tc > 0 && dq < sh.r * sh.r && d2(mx0, my0, sh.x, sh.y) > sh.r * sh.r) bl = Math.min(bl, Math.max(0, tc - Math.sqrt(sh.r * sh.r - dq))); }
        for (let s = 20; s < bl; s += 20) if (rockHit(mx0 + ca * s, my0 + sa * s, 0)) { bl = s; break; }
        if (G.world.h25) bl = s25Beam(a, mx0, my0, ca, sa, bl);
        a.beamL = bl;
        const t2 = clamp((p.x - mx0) * ca + (p.y - my0) * sa, 0, bl), qx = mx0 + ca * t2, qy = my0 + sa * t2;
        if (pAlive && d2(p.x, p.y, qx, qy) < (16 + p.r) ** 2) { G.hitBy = 'a Requiem beam'; hurtPlayer(a.d.dmg * 1.6 * dt, true, a.x, a.y); G.hitBy = null; }
        if (Math.random() < 0.7) { const q = part(mx0 + ca * bl, my0 + sa * bl, rand(-80, 80), rand(-80, 80), 0.35, rand(1.5, 2.5), '#f0d8ff', 0.88); q.kind = 5; }
        AU.loop('laser', 0.9, a.x, a.y);
        if (a.stT <= 0) { a.state = 3; a.stT = 3; AU.play('cshup', 1, a.x, a.y); }
      }
    } else { // venting: the heart is open (damageAlien: no armour, double damage)
      spd = 0;
      if (Math.random() < dt * 14) { const q = part(a.x + rand(-6, 6), a.y + rand(-6, 6), rand(-20, 20), -rand(30, 60), rand(0.8, 1.3), rand(5, 8), 'rgba(200,150,255,.35)', 0.96, 10); q.kind = 3; }
      if (a.stT <= 0) { a.state = 0; a.atkT = a.d.atk * rand(0.6, 0.9); }
    }
    a.open = a.state === 3;
    a.atkT2 = (a.atkT2 || 0) - dt;
    if (dist < a.r + p.r + 10 && a.atkT2 <= 0 && pAlive) { a.atkT2 = 1.5; bugHit(a.d.dmg, a); p.vx += ux * 460; p.vy += uy * 460; } // a foot comes down
    a.stepT -= dt * Math.hypot(a.vx, a.vy) / 36;
    if (a.stepT <= 0) { a.stepT = 1; AU.play('cstep', a.big ? 1.5 : 1, a.x, a.y); if (d2(a.x, a.y, p.x, p.y) < 320 * 320) G.shake = Math.max(G.shake, 1.5); }
  }
  FLY.x = wx; FLY.y = wy; FLY.s = spd;
}
/* facing for aggressive Coda units (end of the alien loop): the Requiem turns by itself */
function codaFace(a, dt, dx, dy) {
  if (a.type === 'requiem') return;
  a.ang += angDiff(a.ang, Math.atan2(dy, dx)) * Math.min(1, dt * (a.type === 'vigil' && a.state >= 1 ? 2 : 8));
}
function codaBlinkFx(x, y) {
  for (let i = 0; i < 10; i++) { const an = Math.random() * TAU, sp = rand(60, 200); const q = part(x, y, Math.cos(an) * sp, Math.sin(an) * sp, rand(0.2, 0.4), rand(1.2, 2), '#e8d0ff', 0.86); q.kind = 5; }
  addLight(x, y, 110, '210,150,255', 0.3, 0.8);
}
function codaHitFx(a, kx, ky) {
  const kl = Math.hypot(kx, ky) || 1, x = a.x + kx / kl * a.r * 0.4, y = a.y + ky / kl * a.r * 0.4;
  for (let i = 0; i < 3; i++) { const q = part(x, y, -kx / kl * rand(60, 160) + rand(-50, 50), -ky / kl * rand(60, 160) + rand(-50, 50), 0.3, 1.5, i ? '#cbb6f0' : '#ffffff', 0.86); q.kind = 5; }
  if (Math.random() < 0.5) ichor(x, y, kx, ky, 2, '#7a4ac8', 120); // their blood is light-thin violet
}
function codaDeath(a, kx, ky) {
  const big = a.d.hvy;
  for (let i = 0; i < (big ? 20 : 9); i++) { const an = Math.random() * TAU, sp = rand(60, 230); const q = part(a.x, a.y, Math.cos(an) * sp, Math.sin(an) * sp, rand(0.8, 1.4), rand(1.3, 2.4), i % 3 ? '#4a3e6a' : '#d8c8ff', 0.97); q.kind = 1; q.h = 2; q.vh = rand(120, 300); } // shell shards
  codaShatter(a.x, a.y, a.r * 0.6, big ? 18 : 8);
  ichor(a.x, a.y, kx || 1, ky, big ? 10 : 5, '#8a50e0', 200);
  decal(a.x, a.y, a.r * 1.3, 'rgba(150,90,230,.3)', 1);
  const cd = decal(a.x, a.y, a.r, '', 3); cd.type = a.type; cd.rot = a.ang; corpseKick(cd, a, kx, ky); // husk, stays 20 s
  if (big) blastFx(a.x, a.y, a.big ? 90 : 50);
  if (a.big) { G.shake = Math.max(G.shake, 16); msg('Great Requiem down!', CODA_COL); }
  AU.play('cdie', big ? 1 : 0, a.x, a.y);
}

/* ---------- rifts: warp-in portals bring the reinforcements ---------- */
/* replaces startBreach on Coda maps: a violet ring tears open (1.6 s), units step through one by one, it closes */
const RIFT_OPEN = 1.6;
function codaRift(x, y, n, th0) {
  const th = th0 || G.level >= 4 && !G.tut && Math.random() < 0.6 ? th0 || ['choir', 'wardens', 'blink', 'heavy'][(Math.random() * 4) | 0] : null;
  const mul = th === 'choir' ? 1.4 : th === 'heavy' ? 0.5 : th === 'wardens' ? 0.6 : 1;
  G.codaRifts.push({ x, y, t: 0, n: Math.max(4, Math.round(n * 0.65 * mul)), spawned: 0, next: 0, th, end: 0 });
  G.breachName = th ? { choir: 'CHOIR RIFT', wardens: 'VIGIL RIFT', blink: 'FLICKER RIFT', heavy: 'REQUIEM RIFT' }[th] : 'CODA RIFT';
  msg(G.breachName, CODA_COL); AU.play('riftopen', 0, x, y); G.breachBanner = 2.5;
}
function riftType(d) {
  const k = d.spawned, L = G.level;
  if (d.th === 'choir') return Math.random() < 0.85 ? 'murmur' : 'flicker';
  if (d.th === 'wardens') return k % 2 ? 'lyre' : 'vigil';
  if (d.th === 'blink') return Math.random() < 0.75 ? 'flicker' : 'murmur';
  if (d.th === 'heavy') return k < (L >= 8 ? 2 : 1) ? 'requiem' : 'murmur';
  return codaType();
}
/* how open a rift is, 0..1 (opening, open, closing) */
function riftOpen(d) { return d.end && d.t > d.end ? Math.max(0, 1 - (d.t - d.end) / 0.8) : Math.min(1, d.t / RIFT_OPEN); }

/* ---------- per frame (from updateMission) ---------- */
function updateCodas(dt) {
  const w = G.world, p = G.player;
  if (!w) return;
  if (G.faction === CODA_ID) for (const n of w.nests) { // spires: solid crystal, prong glow
    if (!n.spire) continue;
    for (const h of n.holes) if (h.open > 0) h.open = Math.max(0, h.open - dt);
    if (n.dead) continue;
    const rr = SPIRE_R + p.r, ddx = p.x - n.x, ddy = p.y - n.y, dd = ddx * ddx + ddy * ddy;
    if (!p.dead && p.jumpT <= 0 && dd < rr * rr) { const l = Math.sqrt(dd) || 1; p.x = n.x + ddx / l * rr; p.y = n.y + ddy / l * rr; }
    queryAliens(n.x, n.y, SPIRE_R + ALIEN_REACH);
    for (let i = 0; i < nearN; i++) { const a = G.aliens[NEAR[i]]; if (!a) continue; const r2 = SPIRE_R + Math.min(a.r, ROCK_FEET), ex = a.x - n.x, ey = a.y - n.y, e2 = ex * ex + ey * ey; if (e2 < r2 * r2) { const l = Math.sqrt(e2) || 1; a.x = n.x + ex / l * r2; a.y = n.y + ey / l * r2; } }
  }
  // shields: regenerate after a quiet spell
  for (const a of G.aliens) {
    if (!a.shMax || a.hp <= 0) continue;
    a.shHit = Math.max(0, a.shHit - dt); if (a.shDown > 0) a.shDown -= dt;
    if (a.shT > 0) { a.shT -= dt; continue; }
    if (a.shp < a.shMax) { const was = a.shp; a.shp = Math.min(a.shMax, a.shp + a.shMax * CODA_SH.regen * dt); if (was <= 0) AU.play('cshup', 0, a.x, a.y); }
  }
  // warp rifts
  for (let i = G.codaRifts.length - 1; i >= 0; i--) {
    const d = G.codaRifts[i]; d.t += dt;
    if (d.t >= RIFT_OPEN && d.spawned < d.n) {
      d.next -= dt;
      if (d.next <= 0) {
        d.next = 0.2;
        const an = Math.random() * TAU, a = spawnAlien(riftType(d), d.x + Math.cos(an) * rand(0, 30), d.y + Math.sin(an) * rand(0, 30), true, true);
        if (a) { a.emerge = 0.4; a.warp = true; pushOut(a, a.r); codaBlinkFx(a.x, a.y); }
        d.spawned++;
      }
    }
    if (d.spawned >= d.n && !d.end) d.end = d.t + 0.6;
    if (d.end && d.t > d.end + 0.8) G.codaRifts.splice(i, 1);
    else if (Math.random() < dt * 20) { const an = Math.random() * TAU, r = 70 * riftOpen(d); const q = part(d.x + Math.cos(an) * r, d.y + Math.sin(an) * r * 0.6, -Math.cos(an) * 60, -Math.sin(an) * 40, 0.5, 1.6, '#d6b8ff', 0.92); q.kind = 5; }
  }
}
function codaStart() { G.codaRifts.length = 0; }

/* ---------- drawing ---------- */
const CP = { shell: '#9b90c8', shellL: '#efe8ff', shellD: '#2c2448', body: '#3a2f5c', ink: 'rgba(14,8,26,.85)', core: '#8ff0ff', glow: true };
const CPW = { shell: '#3e3850', shellL: '#5e5874', shellD: '#1a1624', body: '#221d30', ink: 'rgba(8,6,12,.8)', core: '#3a3450', glow: false }; // a dead husk
function cGrad(R, lx, ly, c0, c1) { const g = ctx.createLinearGradient(lx * R, ly * R, -lx * R, -ly * R); g.addColorStop(0, c0); g.addColorStop(1, c1); return g; }
function cPoly(pts, fill, lw, P) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = P.ink; ctx.lineWidth = lw || 1; ctx.stroke(); }
function cCore(x, y, r, P, k) { // a glowing psionic core: dark socket, pale cyan light, additive halo
  ctx.fillStyle = '#120c20'; bE(ctx, x, y, r * 1.4, r * 1.4); ctx.fill();
  ctx.fillStyle = P.core; bE(ctx, x, y, r, r); ctx.fill();
  if (!P.glow) return;
  const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(150,240,255,' + (0.3 * (k || 1)) + ')'; bE(ctx, x, y, r * 3, r * 3); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)'; bE(ctx, x, y, r * 0.45, r * 0.45); ctx.fill();
  ctx.globalCompositeOperation = go;
}
function cLegs(R, n, len, ph, P, spread) { // thin jointed glass legs round the body
  ctx.lineCap = 'round';
  for (let k = 0; k < n; k++) {
    const s = k < n / 2 ? -1 : 1, i = k % (n / 2), base = (i - (n / 2 - 1) / 2) * spread, sw = Math.sin(ph + k * 1.7) * 0.28;
    const ax = Math.cos(base + sw) * R * 0.3, ay = s * R * 0.35, kx = Math.cos(base + sw) * R * len * 0.55, ky = s * R * len * 0.75, fx = Math.cos(base + sw) * R * len, fy = s * R * len * 0.55;
    ctx.strokeStyle = P.ink; ctx.lineWidth = R * 0.2; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.strokeStyle = P.shell; ctx.lineWidth = R * 0.1; ctx.stroke();
  }
}
/* bodies in the unit's frame (forward = +x), R = hit radius */
function drawMurmurBody(a, R, P, lx, ly) {
  cLegs(R, 4, 1.25, a.ph || 0, P, 1.1);
  cPoly([R * 1.0, 0, R * 0.35, -R * 0.62, -R * 0.55, -R * 0.55, -R * 0.95, 0, -R * 0.55, R * 0.55, R * 0.35, R * 0.62], cGrad(R, lx, ly, P.shellL, P.shellD), 0.9, P); // teardrop shell
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(R * 0.85, 0); ctx.lineTo(-R * 0.6, 0); ctx.moveTo(R * 0.2, -R * 0.5); ctx.lineTo(-R * 0.2, 0); ctx.lineTo(R * 0.2, R * 0.5); ctx.stroke(); // facet lines
  cCore(R * 0.45, 0, R * 0.16, P);
}
function drawLyreBody(a, R, P, lx, ly) {
  const st = Math.sin(a.ph || 0) * R * 0.4;
  ctx.fillStyle = P.shellD; bE(ctx, st, -R * 0.4, R * 0.28, R * 0.16); ctx.fill(); bE(ctx, -st, R * 0.4, R * 0.28, R * 0.16); ctx.fill(); // feet
  cPoly([R * 0.55, -R * 0.4, -R * 0.2, -R * 0.62, -R * 0.75, -R * 0.3, -R * 0.75, R * 0.3, -R * 0.2, R * 0.62, R * 0.55, R * 0.4, R * 0.7, 0], cGrad(R, lx, ly, P.shellL, P.shell), 0.9, P);
  ctx.fillStyle = P.body; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(-R * (0.2 + k * 0.22), -R * 0.1); ctx.lineTo(-R * (0.6 + k * 0.22), -R * (0.95 - k * 0.1)); ctx.lineTo(-R * (0.35 + k * 0.22), 0); ctx.lineTo(-R * (0.6 + k * 0.22), R * (0.95 - k * 0.1)); ctx.lineTo(-R * (0.2 + k * 0.22), R * 0.1); ctx.closePath(); ctx.fill(); } // swept crest
  // the tuning fork staff held forward
  ctx.strokeStyle = '#1a1230'; ctx.lineWidth = R * 0.16; ctx.beginPath(); ctx.moveTo(R * 0.1, R * 0.45); ctx.lineTo(R * 1.2, R * 0.12); ctx.stroke();
  ctx.strokeStyle = P.shellL; ctx.lineWidth = R * 0.1; ctx.beginPath(); ctx.moveTo(R * 1.2, R * 0.12); ctx.lineTo(R * 1.75, -R * 0.2); ctx.moveTo(R * 1.2, R * 0.12); ctx.lineTo(R * 1.8, R * 0.32); ctx.stroke();
  cCore(R * 0.3, 0, R * 0.14, P, a.state === 1 ? 2 : 1);
  if (a.chg > 0 && P.glow) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; const r = R * (0.15 + 0.5 * a.chg); ctx.fillStyle = 'rgba(233,140,255,' + (0.4 + 0.4 * a.chg) + ')'; bE(ctx, R * 1.9, R * 0.06, r * 1.8, r * 1.8); ctx.fill(); ctx.fillStyle = '#fff'; bE(ctx, R * 1.9, R * 0.06, r * 0.6, r * 0.6); ctx.fill(); ctx.globalCompositeOperation = go; }
}
function drawVigilBody(a, R, P, lx, ly) {
  const st = Math.sin(a.ph || 0) * R * 0.3, raise = a.state === 1 ? 1 : 0, sw = a.state === 2 ? clamp(1 - a.stT / 0.25, 0, 1) : 0;
  ctx.fillStyle = P.shellD; bE(ctx, st, -R * 0.5, R * 0.3, R * 0.18); ctx.fill(); bE(ctx, -st, R * 0.5, R * 0.3, R * 0.18); ctx.fill();
  // halberd: raised back over the right shoulder, then swept across the front
  const ha = raise ? 1.9 : a.state === 2 ? 1.6 - sw * 3.2 : 0.5;
  ctx.save(); ctx.translate(R * 0.1, R * 0.55); ctx.rotate(-ha + 0.5);
  ctx.strokeStyle = '#1a1230'; ctx.lineWidth = R * 0.12; ctx.beginPath(); ctx.moveTo(-R * 0.3, 0); ctx.lineTo(R * 1.5, 0); ctx.stroke();
  cPoly([R * 1.3, -R * 0.1, R * 1.95, -R * 0.42, R * 2.1, 0, R * 1.95, R * 0.12, R * 1.3, R * 0.1], P.glow ? (raise || sw ? '#f6e8ff' : '#cfc2f0') : P.shell, 0.8, P);
  if ((raise || sw) && P.glow) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(230,150,255,.85)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(R * 1.35, -R * 0.12); ctx.lineTo(R * 1.95, -R * 0.42); ctx.lineTo(R * 2.1, 0); ctx.stroke(); ctx.globalCompositeOperation = go; }
  ctx.restore();
  // broad hex-plated shell
  cPoly([R * 0.7, -R * 0.45, R * 0.2, -R * 0.85, -R * 0.55, -R * 0.75, -R * 0.85, 0, -R * 0.55, R * 0.75, R * 0.2, R * 0.85, R * 0.7, R * 0.45, R * 0.82, 0], cGrad(R, lx, ly, P.shellL, P.shellD), 1.2, P);
  for (const [x, y] of [[0.1, -0.45], [0.1, 0.45], [-0.4, 0], [0.45, 0]]) { const hx = []; for (let k = 0; k < 6; k++) { const an = k / 6 * TAU; hx.push(R * x + Math.cos(an) * R * 0.2, R * y + Math.sin(an) * R * 0.2); } cPoly(hx, 'rgba(255,255,255,.12)', 0.6, P); }
  cPoly([R * 0.95, 0, R * 0.62, -R * 0.24, R * 0.4, 0, R * 0.62, R * 0.24], cGrad(R * 0.4, lx, ly, P.shellL, P.shell), 0.8, P); // head crest
  cCore(R * 0.62, 0, R * 0.1, P, raise ? 2 : 1);
}
function drawFlickerBody(a, R, P, lx, ly) {
  const hot = a.state === 2, ph = a.ph || 0;
  for (let s = -1; s <= 1; s += 2) { // long blade arms swept back, forward when it strikes
    const f = hot ? 1 : 0.3 + Math.sin(ph * 0.6 + s) * 0.08;
    ctx.beginPath(); ctx.moveTo(R * 0.2, s * R * 0.35); ctx.quadraticCurveTo(R * (0.6 + f), s * R * (1.1 - f * 0.3), R * (0.4 + f * 1.4), s * R * (0.5 - f * 0.35)); ctx.quadraticCurveTo(R * (0.5 + f * 0.6), s * R * 0.75, R * 0.05, s * R * 0.25); ctx.closePath();
    ctx.fillStyle = P.glow ? (hot ? '#fbefff' : '#d6c8f4') : P.shell; ctx.fill(); ctx.strokeStyle = P.ink; ctx.lineWidth = 0.8; ctx.stroke();
  }
  cPoly([R * 0.9, 0, R * 0.1, -R * 0.4, -R * 1.1, -R * 0.14, -R * 1.25, 0, -R * 1.1, R * 0.14, R * 0.1, R * 0.4], cGrad(R, lx, ly, P.shellL, P.shellD), 0.9, P); // needle body
  ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(R * 0.8, 0); ctx.lineTo(-R * 1.1, 0); ctx.stroke();
  cCore(R * 0.35, 0, R * 0.13, P, a.state === 1 ? 2.2 : 1);
}
function drawRequiemBody(a, R, P, lx, ly) {
  const ph = a.ph || 0, open = a.state === 3, charging = a.state === 1 || a.state === 2;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let k = 0; k < 3; k++) { // three long legs; each lifts in turn while it walks
    const an = Math.PI / 3 + k * TAU / 3, lift = Math.max(0, Math.sin(ph * 0.8 + k * TAU / 3)) * 0.25, L1 = R * 1.05, L2 = R * (1.9 - lift * 0.5);
    const kx = Math.cos(an) * L1, ky = Math.sin(an) * L1, fx = Math.cos(an + 0.25) * L2, fy = Math.sin(an + 0.25) * L2;
    ctx.strokeStyle = P.ink; ctx.lineWidth = R * 0.24; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.strokeStyle = P.shellD; ctx.lineWidth = R * 0.15; ctx.stroke(); ctx.strokeStyle = P.shell; ctx.lineWidth = R * 0.05; ctx.stroke();
    ctx.fillStyle = P.shellL; bE(ctx, kx, ky, R * 0.12, R * 0.12); ctx.fill(); ctx.strokeStyle = P.ink; ctx.lineWidth = 0.8; ctx.stroke(); // knee crystal
    ctx.fillStyle = P.shellD; bE(ctx, fx, fy, R * 0.16 * (1 - lift), R * 0.16 * (1 - lift)); ctx.fill();
  }
  // hull: a faceted disc with three lobes
  const hull = []; for (let k = 0; k < 9; k++) { const an = k / 9 * TAU, rr = k % 3 === 0 ? R * 0.95 : R * 0.78; hull.push(Math.cos(an) * rr, Math.sin(an) * rr); }
  cPoly(hull, cGrad(R, lx, ly, P.shellL, P.shellD), 1.5, P);
  ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1; ctx.beginPath(); for (let k = 0; k < 9; k += 3) { ctx.moveTo(0, 0); ctx.lineTo(hull[k * 2], hull[k * 2 + 1]); } ctx.stroke();
  // the emitter at the front
  ctx.fillStyle = '#140e24'; ctx.fillRect(R * 0.6, -R * 0.14, R * 0.55, R * 0.28); ctx.strokeStyle = P.ink; ctx.lineWidth = 1; ctx.strokeRect(R * 0.6, -R * 0.14, R * 0.55, R * 0.28);
  if (charging && P.glow) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(233,140,255,' + (0.5 + 0.4 * Math.sin(G.t * 30)) + ')'; bE(ctx, R * 1.15, 0, R * 0.22, R * 0.22); ctx.fill(); ctx.globalCompositeOperation = go; }
  // the heart: closed petals; open and blazing while it vents (the weak point)
  const pr = R * 0.42, op = open ? 1 : 0;
  ctx.fillStyle = '#120a22'; bE(ctx, 0, 0, pr, pr); ctx.fill();
  if (P.glow) {
    const go = ctx.globalCompositeOperation, pu = 0.6 + 0.4 * Math.sin(G.t * (open ? 12 : 4) + (a.leg || 0));
    ctx.fillStyle = open ? '#fff2ff' : '#b07cff'; bE(ctx, 0, 0, pr * (open ? 0.75 : 0.32), pr * (open ? 0.75 : 0.32)); ctx.fill();
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(220,140,255,' + ((open ? 0.55 : 0.2) * pu) + ')'; bE(ctx, 0, 0, pr * (open ? 1.9 : 1.1), pr * (open ? 1.9 : 1.1)); ctx.fill(); ctx.globalCompositeOperation = go;
  }
  for (let k = 0; k < 5; k++) { // petals slide back when it opens
    const an = k / 5 * TAU + 0.3, d = pr * (0.15 + op * 0.75);
    ctx.save(); ctx.rotate(an); ctx.translate(d, 0);
    cPoly([pr * 0.75, 0, 0, -pr * 0.42, -pr * 0.25, 0, 0, pr * 0.42], cGrad(pr, lx, ly, P.shellL, P.shell), 0.8, P);
    ctx.restore();
  }
}
const CODA_BODY = { murmur: drawMurmurBody, lyre: drawLyreBody, vigil: drawVigilBody, flicker: drawFlickerBody, requiem: drawRequiemBody };
const CODA_VS = { murmur: 1.45, lyre: 1.45, vigil: 1.35, flicker: 1.5, requiem: 1.25 };
/* the hexagonal energy shield: brighter when struck, flickers when low */
function drawWard(a) {
  if (!(a.shp > 0) && !(a.shDown > 0)) return;
  const R = a.r * 1.5, f = a.shp / a.shMax, go = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  if (a.shDown > 0 && !(a.shp > 0)) { ctx.strokeStyle = 'rgba(230,200,255,' + a.shDown * 2 + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(a.x, a.y, R * (1.4 - a.shDown), 0, TAU); ctx.stroke(); ctx.globalCompositeOperation = go; return; }
  const fl = f < 0.3 && Math.sin(G.t * 40) > 0 ? 0.4 : 1, k = (0.35 + 0.65 * f) * fl + a.shHit * 3;
  const g = ctx.createRadialGradient(a.x, a.y, R * 0.55, a.x, a.y, R); g.addColorStop(0, 'rgba(170,110,255,0)'); g.addColorStop(0.85, 'rgba(180,120,255,' + 0.18 * k + ')'); g.addColorStop(1, 'rgba(225,190,255,' + 0.45 * k + ')');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(a.x, a.y, R, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(220,180,255,' + 0.5 * k + ')'; ctx.lineWidth = 1.2; ctx.beginPath(); // hex lattice on the rim
  const n = a.big ? 16 : a.d.hvy ? 12 : 9, rot = G.t * 0.4;
  for (let i = 0; i <= n; i++) { const an = rot + i / n * TAU, rr = R * (i % 2 ? 0.92 : 1); if (i) ctx.lineTo(a.x + Math.cos(an) * rr, a.y + Math.sin(an) * rr); else ctx.moveTo(a.x + Math.cos(an) * rr, a.y + Math.sin(an) * rr); }
  ctx.stroke();
  ctx.globalCompositeOperation = go;
}
function drawCoda(a) {
  const R = a.r, t = a.type, vs = CODA_VS[t] || 1.4, warp = a.emerge > 0 ? clamp(1 - a.emerge / 0.45, 0, 1) : 1;
  a.ph = a.gait != null ? a.gait * 1.4 : a.leg * 10;
  ctx.fillStyle = 'rgba(0,0,0,' + 0.3 * warp + ')'; bE(ctx, a.x + R * 0.25, a.y + R * 0.35, R * 1.1 * vs * (t === 'requiem' ? 1.5 : 1), R * 0.8 * vs * (t === 'requiem' ? 1.5 : 1), a.ang); ctx.fill();
  const la = Math.atan2(LIGHT_Y, LIGHT_X) - a.ang, lx = Math.cos(la), ly = Math.sin(la);
  ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.ang); ctx.scale(vs, vs); ctx.lineJoin = 'round';
  ctx.globalAlpha = warp < 1 ? warp * (0.55 + 0.45 * Math.random()) : t === 'flicker' && a.state === 1 ? 0.35 + 0.4 * Math.random() : 1;
  (CODA_BODY[t] || drawMurmurBody)(a, R, CP, lx, ly);
  ctx.globalAlpha = 1;
  const go = ctx.globalCompositeOperation;
  if (a.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.7, a.flash * 9) + ')'; bE(ctx, 0, 0, R * 1.05, R * 0.85); ctx.fill(); ctx.globalCompositeOperation = go; }
  if (a.burn > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,120,30,' + (0.22 + 0.12 * Math.sin(G.t * 25 + a.leg * 7)) + ')'; bE(ctx, 0, 0, R * 1.05, R * 0.8); ctx.fill(); ctx.globalCompositeOperation = go; }
  else if (a.slow > 0) { ctx.fillStyle = 'rgba(140,220,80,.2)'; bE(ctx, 0, 0, R, R * 0.75); ctx.fill(); }
  ctx.restore();
  if (warp < 1) { // stepping out of the light
    ctx.globalCompositeOperation = 'lighter'; const g = ctx.createLinearGradient(a.x, a.y, a.x, a.y - 110); g.addColorStop(0, 'rgba(220,170,255,' + 0.7 * (1 - warp) + ')'); g.addColorStop(1, 'rgba(180,120,255,0)');
    ctx.fillStyle = g; ctx.fillRect(a.x - R * 0.6, a.y - 110, R * 1.2, 110); ctx.globalCompositeOperation = go;
  }
  if (a.shMax) drawWard(a);
  if (a.calling > 0) { // opening a rift: a violet beam and a countdown bar
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(200,130,255,' + (0.25 + 0.2 * Math.sin(G.t * 20)) + ')'; ctx.fillRect(a.x - 2, a.y - 120, 4, 120); ctx.globalCompositeOperation = go;
    bar(a.x, a.y - a.r - 22, 44, 1 - a.calling / a.callMax, CODA_COL); ctx.fillStyle = Math.sin(G.t * 16) > 0 ? CODA_COL : '#fff'; ctx.font = '700 16px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', a.x, a.y - a.r - 26);
  }
  if (a.stun > 0) { ctx.strokeStyle = 'rgba(140,220,255,' + (0.5 + 0.4 * Math.sin(G.t * 12)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, a.y, a.r + 5, 0, TAU); ctx.stroke(); }
  if (a.big) { bar(a.x, a.y - a.r * 1.6 - 18, 120, a.hp / a.max, CODA_COL); if (a.shp > 0) bar(a.x, a.y - a.r * 1.6 - 11, 120, a.shp / a.shMax, '#e2c8ff'); ctx.fillStyle = CODA_COL; ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('GREAT REQUIEM', a.x, a.y - a.r * 1.6 - 24); }
  else if (a.d.hvy && (a.hp < a.max || a.shp < a.shMax)) { bar(a.x, a.y - a.r * 1.6 - 10, 44, a.hp / a.max, '#b68cff'); if (a.shp > 0) bar(a.x, a.y - a.r * 1.6 - 4, 44, a.shp / a.shMax, '#e2c8ff'); }
}
const HUSK_STUB = { state: 0, ph: 0.6, leg: 0, fireT: 0, chg: 0, stT: 0 };
function drawCodaHusk(d) {
  const age = G.t - d.t0, t = d.type, vs = CODA_VS[t] || 1.4, R = d.r;
  ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot + 0.3); ctx.scale(vs * 0.95, vs * 0.95);
  ctx.globalAlpha = Math.min(1, (20 - age) / 3) * 0.9;
  const la = Math.atan2(LIGHT_Y, LIGHT_X) - d.rot; (CODA_BODY[t] || drawMurmurBody)(HUSK_STUB, R, CPW, Math.cos(la), Math.sin(la));
  ctx.restore(); ctx.globalAlpha = 1;
}
/* spire: a tall crystal obelisk drawn with height, prongs round it linked by light */
function drawSpire(n) {
  const x = n.x, y = n.y, dead = n.dead, H = dead ? 26 : 92, pu = 0.6 + 0.4 * Math.sin(n.pulse || 0), go = ctx.globalCompositeOperation;
  for (const h of n.holes) { // prongs: small crystal pylons; a dead one is a stump
    const hx = h.x, hy = h.y, hh = h.dead ? 8 : 34;
    ctx.fillStyle = 'rgba(0,0,0,.3)'; bE(ctx, hx + 10, hy + 6, 14, 7, 0.4); ctx.fill();
    if (!h.dead && !dead) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(200,140,255,' + (0.18 + 0.15 * pu + (h.open || 0)) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(hx, hy - hh * 0.8); ctx.lineTo(x, y - H * 0.55); ctx.stroke(); ctx.globalCompositeOperation = go; }
    cSpike(hx, hy, 9, hh, h.dead, h.flash > 0);
    if (h.flash > 0) h.flash -= 1 / 60;
    if (!h.dead && h.hp < h.max) bar(hx, hy - hh - 10, 34, h.hp / h.max, '#d59cff');
  }
  ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.moveTo(x - 22, y + 4); ctx.lineTo(x + 22, y + 4); ctx.lineTo(x + 22 + H * 0.5, y + H * 0.55); ctx.closePath(); ctx.fill(); // long shadow away from the light
  cSpike(x - 14, y + 4, 12, H * 0.45, dead); cSpike(x + 15, y + 2, 11, H * 0.55, dead); // side shards
  cSpike(x, y + 8, 22, H, dead);
  if (!dead) { // the singing light at the tip
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6 * pu; ctx.drawImage(lightSprite('210,150,255'), x - 40, y + 8 - H - 40, 80, 80); ctx.globalAlpha = 1; ctx.globalCompositeOperation = go;
    ctx.fillStyle = '#fff'; bE(ctx, x, y + 8 - H * 0.92, 3, 3); ctx.fill();
  }
}
function cSpike(x, y, w, h, dead, hit) { // a crystal with two lit faces, standing up from (x, y)
  const top = y - h, mid = y - h * 0.82;
  ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x - w * 0.8, mid); ctx.lineTo(x, top); ctx.lineTo(x, y + w * 0.3); ctx.closePath();
  ctx.fillStyle = hit ? '#fff' : dead ? '#2a2438' : '#d9c8ff'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x + w, y); ctx.lineTo(x + w * 0.8, mid); ctx.lineTo(x, top); ctx.lineTo(x, y + w * 0.3); ctx.closePath();
  ctx.fillStyle = hit ? '#eee' : dead ? '#16121f' : '#6a52a8'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - w, y); ctx.lineTo(x - w * 0.8, mid); ctx.lineTo(x, top); ctx.lineTo(x + w * 0.8, mid); ctx.lineTo(x + w, y); ctx.lineTo(x, y + w * 0.3); ctx.closePath();
  ctx.strokeStyle = 'rgba(14,8,26,.85)'; ctx.lineWidth = 1.2; ctx.stroke();
  if (!dead) { ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - w * 0.55, y - h * 0.15); ctx.lineTo(x - w * 0.35, mid); ctx.stroke(); }
}
/* ground layer (drawn after the breaches): rifts, flicker blink marks */
function drawCodaWorld(vis) {
  if (!G.codaRifts.length && G.faction !== CODA_ID) return;
  const go = ctx.globalCompositeOperation;
  for (const d of G.codaRifts) {
    if (!vis(d.x, d.y, 140)) continue;
    const o = riftOpen(d), R = 64 * o, sp = G.t * 2.2;
    ctx.fillStyle = 'rgba(14,6,30,' + 0.85 * o + ')'; bE(ctx, d.x, d.y, R, R * 0.62); ctx.fill(); // the void
    ctx.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 3; k++) { ctx.strokeStyle = 'rgba(' + (k ? '190,130,255' : '240,220,255') + ',' + (0.75 - k * 0.2) * o + ')'; ctx.lineWidth = 4 - k; ctx.beginPath(); ctx.ellipse(d.x, d.y, R * (1 + k * 0.12), R * 0.62 * (1 + k * 0.12), 0, sp * (k % 2 ? -1 : 1), sp * (k % 2 ? -1 : 1) + TAU * 0.8); ctx.stroke(); }
    for (let k = 0; k < 6; k++) { const an = k / 6 * TAU + sp * 0.6, r0 = R * 0.25, r1 = R * 0.95; ctx.strokeStyle = 'rgba(210,160,255,' + 0.35 * o + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(d.x + Math.cos(an) * r0, d.y + Math.sin(an) * r0 * 0.62); ctx.quadraticCurveTo(d.x + Math.cos(an + 0.6) * R * 0.7, d.y + Math.sin(an + 0.6) * R * 0.45, d.x + Math.cos(an + 1) * r1, d.y + Math.sin(an + 1) * r1 * 0.62); ctx.stroke(); }
    ctx.globalCompositeOperation = go;
    if (d.t < RIFT_OPEN) { ctx.strokeStyle = 'rgba(200,140,255,.7)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -G.t * 40; ctx.beginPath(); ctx.arc(d.x, d.y, 80, 0, TAU); ctx.stroke(); ctx.setLineDash([]); } // incoming
  }
  for (const a of G.aliens) if (a.type === 'flicker' && a.state === 1 && a.hp > 0 && vis(a.tx, a.ty, 40)) { // where a Flicker will appear
    const f = 1 - a.stT / 0.5; ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(230,190,255,' + (0.4 + 0.5 * f) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.tx, a.ty, 22 - f * 10, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(200,140,255,' + 0.3 * f + ')'; ctx.beginPath(); ctx.arc(a.tx, a.ty, 12 * f, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = go;
  }
}
/* above the ground: Requiem aim lines and beams (drawn after the flyers) */
function drawCodaAir(vis) {
  if (G.faction !== CODA_ID) return;
  const go = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const a of G.aliens) {
    if (a.type !== 'requiem' || a.hp <= 0 || (a.state !== 1 && a.state !== 2) || !vis(a.x, a.y, 600)) continue;
    const ca = Math.cos(a.beamA), sa = Math.sin(a.beamA), x0 = a.x + ca * a.r * 1.1, y0 = a.y + sa * a.r * 1.1;
    if (a.state === 1) { const L = a.big ? 520 : 420; ctx.strokeStyle = 'rgba(230,140,255,' + (0.3 + 0.3 * Math.sin(G.t * 40)) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + ca * L, y0 + sa * L); ctx.stroke(); continue; }
    const L = a.beamL || 0, jit = Math.random() * 4;
    ctx.strokeStyle = 'rgba(190,100,255,.35)'; ctx.lineWidth = 26 + jit; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + ca * L, y0 + sa * L); ctx.stroke();
    ctx.strokeStyle = 'rgba(235,170,255,.7)'; ctx.lineWidth = 10; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,250,255,.95)'; ctx.lineWidth = 3.5; ctx.stroke();
    ctx.fillStyle = 'rgba(240,200,255,.6)'; ctx.beginPath(); ctx.arc(x0 + ca * L, y0 + sa * L, 14 + jit * 2, 0, TAU); ctx.fill();
  }
  ctx.globalCompositeOperation = go; ctx.lineCap = 'butt';
}
/* a Lyre orb: big, slow and bright so you can see it coming (09-render bullet pass) */
function drawOrb(b) {
  const go = ctx.globalCompositeOperation, l = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / l, uy = b.vy / l, pu = 1 + 0.15 * Math.sin(G.t * 30);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(200,110,255,.35)'; ctx.lineWidth = 10; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(b.x - ux * 34, b.y - uy * 34); ctx.lineTo(b.x, b.y); ctx.stroke();
  ctx.globalAlpha = 0.85; ctx.drawImage(lightSprite('233,140,255'), b.x - 22 * pu, b.y - 22 * pu, 44 * pu, 44 * pu); ctx.globalAlpha = 1;
  ctx.fillStyle = '#f2c8ff'; ctx.beginPath(); ctx.arc(b.x, b.y, 7 * pu, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(b.x, b.y, 3.5, 0, TAU); ctx.fill();
  ctx.globalCompositeOperation = go; ctx.lineCap = 'butt';
}
/* minimap: open rifts pulse violet */
function codaMini(m, k, pulse) {
  for (const d of G.codaRifts) { m.strokeStyle = 'rgba(200,140,255,' + (0.5 + 0.5 * pulse) + ')'; m.lineWidth = 1.5; m.beginPath(); m.arc(d.x * k, d.y * k, 3 + pulse * 3, 0, TAU); m.stroke(); }
}
/* lights and glow (renderLighting): cores, hearts, beams, orbs, rifts, spires */
function codaLight(a, L, E) {
  if (a.emerge > 0) { L(a.x, a.y, 90, '200,140,255', 0.5); return; }
  const hx = a.x + Math.cos(a.ang) * a.r * 0.4, hy = a.y + Math.sin(a.ang) * a.r * 0.4;
  E(hx, hy, a.type === 'requiem' ? 14 : 8, '150,240,255', 0.7);
  if (a.type === 'requiem') { L(a.x, a.y, a.open ? 140 : 80, '210,140,255', a.open ? 0.6 : 0.25); E(a.x, a.y, a.open ? 30 : 14, '230,170,255', a.open ? 1 : 0.5); if (a.state === 2) { const ca = Math.cos(a.beamA), sa = Math.sin(a.beamA), Lb = a.beamL || 0; for (let s = 0; s <= Lb; s += 70) L(a.x + ca * s, a.y + sa * s, 90, '210,130,255', 0.5); } }
  if (a.chg > 0) E(a.x + Math.cos(a.ang) * a.r * 2.7, a.y + Math.sin(a.ang) * a.r * 2.7, 10 + 18 * a.chg, '233,140,255', 0.9);
  if (a.shp > 0 && a.shHit > 0) L(a.x, a.y, a.r * 3, '200,150,255', 0.4);
  if (a.stun > 0) L(a.x, a.y, 50, '120,200,255', 0.5);
  if (a.burn > 0) L(a.x, a.y, 60, '255,130,40', 0.4);
}
function codaLights(L, E, vis) {
  const w = G.world; if (!w) return;
  for (const n of w.nests) {
    if (!n.spire || !vis(n.x, n.y, 220)) continue;
    if (n.dead) { L(n.x, n.y, 70, '160,110,230', 0.12); continue; }
    const pu = 0.6 + 0.4 * Math.sin(n.pulse || 0);
    L(n.x, n.y - 30, 220, '190,130,255', 0.5 * pu); E(n.x, n.y + 8 - 92, 26, '230,190,255', 0.9 * pu);
    for (const h of n.holes) if (!h.dead) { L(h.x, h.y, 70, '190,130,255', 0.3 + 0.3 * (h.open || 0)); E(h.x, h.y - 30, 10, '220,170,255', 0.7); }
  }
  for (const d of G.codaRifts) { const o = riftOpen(d); L(d.x, d.y, 200 * o, '190,120,255', 0.7 * o); E(d.x, d.y, 50 * o, '220,170,255', 0.8 * o); }
  for (const b of BULLETS) if (b.on && b.from === 1 && isOrb(b) && vis(b.x, b.y, 60)) { L(b.x, b.y, 90, '230,140,255', 0.6); E(b.x, b.y, 20, '240,170,255', 1); }
}
/* the briefing intel line on Coda missions (CODA_INTEL in 02b-story) */
function codaIntel(level) { return storyPick(CODA_INTEL, level - 1); }
