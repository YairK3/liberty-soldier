'use strict';
/* Gear pack: defences (rules and drawing). See docs/gear-kit.md.
   brazier    Brazier Sentry   short-range flame turret with a wide cone: ignores armour, sets enemies and the ground alight, and burns you too
   tripfence  Tripline Fence   four posts across the throw joined by laser strands: small enemies are cut and slowed, a heavy tears a strand down but takes a big hit
   effigy     Effigy Beacon    a crawler that projects the soldier walking up and down: enemies go for it; it blows up when it is worn down or when you press E
   State DEF, cleared on 'reset', run on 'tick'. Drawn from 'ground' through v25Put; atlases def-brazier (on tur-base), def-post, def-puck (tools/bake/p25/g-defences.js). */
GEAR.sets.push('g-defences');
gearCallins([
  { id: 'brazier', name: 'Brazier Sentry', code: 'DRULL', cd: 90, delay: 1.2, kind: 'pod', pod: 'brazier', icon: 'brazier', cat: 'defense', tint: '#7dd65a', shape: () => ({ r: DEF_BZ.range }), land: pod => defBrazierAt(pod.x, pod.y, pod.ang),
    desc: 'A flame turret with a short, wide reach. Burns through armour, and burns you too. Keep clear of its fire.' },
  { id: 'tripfence', name: 'Tripline Fence', code: 'DRLDD', cd: 80, delay: 1, kind: 'pod', pod: 'tripfence', icon: 'tripfence', cat: 'defense', tint: '#7dd65a', shape: () => ({ len: DEF_FN.gap * 3, half: 9 }), land: pod => defFenceAt(pod.x, pod.y, pod.ang),
    desc: 'Laser strands across your throw. Small enemies are cut and slowed; a heavy tears a strand down but pays for it. You pass safely.' },
  { id: 'effigy', name: 'Effigy Beacon', code: 'DULLD', cd: 85, delay: 1, kind: 'pod', pod: 'effigy', icon: 'effigy', cat: 'defense', tint: '#7dd65a', shape: () => ({ r: DEF_EF.blast }), land: pod => defEffigyAt(pod.x, pod.y, pod.ang),
    desc: 'A hologram of you that enemies attack for 20 s. It blows up when it breaks, or when you press E. Keep clear of the blast.' },
], { brazier: { c: 26, r: 1 }, tripfence: { c: 22, r: 0 }, effigy: { c: 34, r: 2 } });

const DEF_BZ = { range: 200, half: 0.45, rate: 0.045, dmg: 9, speed: 420, turn: 5, burn: 2.5, selfDps: 24 };
const DEF_FN = { gap: 62, life: 70, energy: 1000, cut: 55, dps: 120, heavy: 700, z: [11, 21, 31] }; // energy = damage one strand can deal
const DEF_EF = { life: 20, hp: 650, lure: 430, max: 16, walk: 60, speed: 42, blast: 130, dmg: 450, reach: 650 };
TURRET_DEF.brazier = { ammo: 420, life: 55, range: 190, minR: 0, pen: 9 }; // the turret rules (targets, robotics bonuses, menu family) read this; pen 9: fire minds no armour
const DEF = { braz: [], fences: [], effs: [], holo: new Map() };

/* ---------- Brazier Sentry ---------- */
function defBrazierAt(x, y, ang) {
  const D = TURRET_DEF.brazier, am = Math.round(D.ammo * (hasModule('robotics', 2) ? 1.5 : 1) * (hasModule('robotics', 3) ? 1.3 : 1)), lf = D.life * (hasModule('robotics') ? 1.5 : 1);
  const t = { type: 'brazier', x, y, ang: ang || 0, ammo: am, maxAmmo: am, life: lf, maxLife: lf, fireT: 1, target: null, tScore: 0, retarget: 0, losT: 0, ringT: 3, warned: false, on: 0, patchT: 0.5, hot: 0 };
  t.g = { ang: 0, jet: { x, y, z: 40, ang: 0 }, hit: (b, a) => { if (a.hp > 0 && !a.colo) a.burn = Math.max(a.burn || 0, DEF_BZ.burn); } }; // carried by its flames; ang steers how they are drawn (07p-air25)
  DEF.braz.push(t); AU.play('deploy', 0, x, y); return t;
}
/* is (x, y) in the flames a brazier throws along ang? pad widens it by a body */
function defInCone(t, x, y, pad) {
  const d = Math.hypot(x - t.x, y - t.y); if (d > DEF_BZ.range * 0.92 + pad || d < 1) return false;
  return Math.abs(angDiff(t.ang, Math.atan2(y - t.y, x - t.x))) < DEF_BZ.half * 0.85 + Math.atan(pad / d);
}
function defBrazierStep(t, dt) {
  const D = TURRET_DEF.brazier, p = G.player;
  t.life -= dt; t.fireT -= dt; t.retarget -= dt; t.losT -= dt; t.ringT -= dt; t.on -= dt;
  if (t.life <= 0 || t.ammo <= 0) { explode(t.x, t.y, 40, 60, false, true); msg('Brazier ' + (t.ammo <= 0 ? 'out of fuel' : 'offline'), '#9fb6c8'); return false; }
  if (!t.warned && (t.life < 5 || t.ammo <= Math.ceil(t.maxAmmo * 0.1))) { t.warned = true; AU.play('beep', 1, t.x, t.y); }
  if (t.target && (t.target.hp <= 0 || t.target.under || d2(t.x, t.y, t.target.x, t.target.y) > (D.range + t.target.r + 10) ** 2)) t.target = null;
  if (t.target && t.losT <= 0) { t.losT = 0.25; if (!lineOfSight(t.x, t.y, t.target.x, t.target.y)) t.target = null; }
  if (t.retarget <= 0) {
    t.retarget = t.target ? 0.5 : 0.2; const q = pickTurretTarget(t);
    if (q && (!t.target || q.a === t.target || q.s < t.tScore - 60)) { t.target = q.a; t.tScore = q.s; } else if (!q) t.target = null;
  }
  t.hot = Math.max(0, t.hot - dt * 0.6);
  if (!t.target) { t.ang += dt * 0.6; return true; }
  const diff = angDiff(t.ang, Math.atan2(t.target.y - t.y, t.target.x - t.x)); t.ang += clamp(diff, -dt * DEF_BZ.turn, dt * DEF_BZ.turn);
  if (Math.abs(diff) > 0.3) return true;
  t.on = 0.12; t.hot = Math.min(1, t.hot + dt * 1.6); t.g.ang = t.g.jet.ang = t.ang; { const m = PL25.ready && PL25.meta['def-brazier'], q = m ? m.muzzle[0] : [26, 0, 40]; t.g.jet.x = t.x + Math.cos(t.ang) * q[0]; t.g.jet.y = t.y + Math.sin(t.ang) * q[0]; t.g.jet.z = q[2]; }
  AU.loop('flame', 0.8, t.x, t.y);
  const rate = DEF_BZ.rate * (hasModule('robotics', 3) ? 0.77 : 1), ca = Math.cos(t.ang), sa = Math.sin(t.ang);
  while (t.fireT <= 0 && t.ammo > 0) {
    t.fireT += rate; if (t.fireT < -0.2) t.fireT = 0; t.ammo--;
    const b = fireBullet(t.x + ca * 27, t.y + sa * 27, t.ang + rand(-1, 1) * DEF_BZ.half, DEF_BZ.speed * rand(0.8, 1.08), DEF_BZ.dmg, 2, (DEF_BZ.range - 27) / DEF_BZ.speed, null, '#ff9a3a');
    if (b) { b.flame = true; b.pen = null; b.g = t.g; }
  }
  if (Math.random() < dt * 14) addLight(t.x + ca * 70, t.y + sa * 70, 170, '255,140,60', 0.09, 0.9);
  if ((t.patchT -= dt) <= 0) { // the ground catches; an old patch is fed before a new one is lit
    t.patchT = 0.55; const a = t.ang + rand(-0.8, 0.8) * DEF_BZ.half, d = rand(80, 165), x = t.x + Math.cos(a) * d, y = t.y + Math.sin(a) * d, old = G.fires.find(f => f.braz && d2(f.x, f.y, x, y) < 38 * 38);
    if (old) old.life = Math.max(old.life, 4); else if (!rockHit(x, y, 0) && lineOfSight(t.x, t.y, x, y)) G.fires.push({ x, y, r: 30, life: 4, max: 4, braz: 1, src: 'your own Brazier' });
  }
  if (!p.dead && p.dropT <= 0 && !(p.jumpT > 0) && defInCone(t, p.x, p.y, p.r) && lineOfSight(t.x, t.y, p.x, p.y)) { G.stat.fire = 0.5; G.hitBy = 'your own Brazier'; hurtPlayer(DEF_BZ.selfDps * dt, true, t.x, t.y); G.hitBy = null; }
  return true;
}

/* ---------- Tripline Fence ---------- */
function defFenceAt(x, y, ang) {
  const p = G.player, a = (Number.isFinite(ang) ? ang : Math.atan2(y - p.y, x - p.x)) + Math.PI / 2, ux = Math.cos(a), uy = Math.sin(a);
  const F = { x, y, ang: a, life: DEF_FN.life * (hasModule('robotics') ? 1.5 : 1), deploy: 0.6, posts: [], spans: [], warned: false }; F.maxLife = F.life;
  for (let i = 0; i < 4; i++) { // a post that would stand in a rock or a cliff shifts along the line, or stays in the pod
    const o = (i - 1.5) * DEF_FN.gap; let q = null;
    for (const s of [0, -14, 14, -26, 26]) { const qx = x + ux * (o + s), qy = y + uy * (o + s); if (freeSpot(qx, qy, 9)) { q = { F, x: qx, y: qy, i, off: o + s }; break; } }
    F.posts.push(q);
  }
  for (let i = 0; i < 3; i++) {
    const A = F.posts[i], B = F.posts[i + 1]; if (!A || !B || !defClear(A, B)) continue;
    F.spans.push({ F, a: A, b: B, e: DEF_FN.energy, max: DEF_FN.energy, hit: 0, snap: 0, on: true });
  }
  F.posts = F.posts.filter(Boolean); DEF.fences.push(F); AU.play('wallup', 0, x, y);
  if (!F.spans.length) { msg('Fence has no room', '#ff9a3a'); F.life = 0.7; }
  return F;
}
function defClear(A, B) { for (let k = 1; k < 6; k++) if (rockHit(lerp(A.x, B.x, k / 6), lerp(A.y, B.y, k / 6), 0)) return false; return true; }
const DEF_HIT = [];
function defFenceStep(F, dt) {
  if (F.deploy > 0) { F.deploy -= dt; if (F.deploy <= 0) AU.play('ready', 0, F.x, F.y); return true; }
  F.life -= dt; let live = 0;
  if (!F.warned && F.life < 5) { F.warned = true; AU.play('beep', 1, F.x, F.y); }
  for (const s of F.spans) {
    s.hit = Math.max(0, s.hit - dt); s.snap = Math.max(0, s.snap - dt); if (!s.on) continue; live++;
    const mx = (s.a.x + s.b.x) / 2, my = (s.a.y + s.b.y) / 2, L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) || 1, ux = (s.b.x - s.a.x) / L, uy = (s.b.y - s.a.y) / L;
    DEF_HIT.length = 0; queryAliens(mx, my, L / 2 + ALIEN_REACH);
    for (let n = 0; n < nearN; n++) { const a = G.aliens[NEAR[n]]; if (a.hp <= 0 || a.emerge > 0 || a.under || a.d.fly || a.air) continue;
      const u = clamp((a.x - s.a.x) * ux + (a.y - s.a.y) * uy, 0, L), qx = s.a.x + ux * u, qy = s.a.y + uy * u; if (d2(a.x, a.y, qx, qy) < (a.r + 3) ** 2) DEF_HIT.push(a, qx, qy); }
    G.ally = true; // the fence's kills are not yours
    for (let k = 0; k < DEF_HIT.length && s.on; k += 3) {
      const a = DEF_HIT[k], qx = DEF_HIT[k + 1], qy = DEF_HIT[k + 2]; if (a.hp <= 0) continue; const z = groundZ(qx, qy);
      if (a.colo || arsBig(a)) { // a heavy: the strand gives all it has left, then it is gone
        s.on = false; s.snap = 0.35; const f = 0.4 + 0.6 * s.e / s.max; s.e = 0;
        arsHeavyHit(a, DEF_FN.heavy * f, a.vx * 0.2, a.vy * 0.2);
        if (a.hp > 0 && !a.colo) stunArea(a.x, a.y, 0, 1.4, 1.4, 0.9);
        defSparks(qx, qy, 16); addLight(qx, qy, 260, '120,255,140', 0.25, 1.2); G.shake = Math.max(G.shake, 3); AU.play('arczap', 0, qx, qy); msg('Tripline torn', '#ff9a3a'); continue;
      }
      const hp0 = a.hp + (a.shp || 0);
      if (!(G.t - (a.defCut || -9) < 0.45)) { damageAlien(a, DEF_FN.cut, (qx - a.x) * 4, (qy - a.y) * 4, false); defSparks(qx, qy, 5); AU.play('ping', 0, qx, qy); addLight(qx, qy, 110, '120,255,140', 0.1, 0.8); }
      a.defCut = G.t; if (a.hp > 0) damageAlien(a, DEF_FN.dps * dt, 0, 0, true);
      a.slow = Math.max(a.slow || 0, 0.3); a.aggro = a.aggro || !G.tut; s.hit = 0.12;
      s.e -= Math.max(0, hp0 - Math.max(0, a.hp) - (a.shp || 0));
      if (s.e <= 0) { s.on = false; s.e = 0; s.snap = 0.35; defSparks(mx, my, 8); AU.play('empty', 0, mx, my); }
    }
    G.ally = false;
  }
  if (F.life <= 0 || (!live && !F.spans.some(s => s.snap > 0))) { for (const q of F.posts) defSparks(q.x, q.y, 4); AU.play('equip', 0, F.x, F.y); msg(live ? 'Fence offline' : 'Fence spent', '#9fb6c8'); return false; }
  return true;
}
function defSparks(x, y, n) { const up = V25.on ? v25Lift(groundZ(x, y) + 18) : -10; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = part(x, y + up, Math.cos(a) * rand(60, 190), Math.sin(a) * rand(60, 190), rand(0.15, 0.35), 1.8, Math.random() < 0.6 ? '#b8ffb0' : '#ffffff', 0.86); q.kind = 5; } }

/* ---------- Effigy Beacon ---------- */
function defEffigyAt(x, y, ang) {
  const p = G.player, a = (Number.isFinite(ang) ? ang : Math.atan2(y - p.y, x - p.x)) + Math.PI / 2;
  const q = { x, y, r: 14, ax: x, ay: y, ang: a, dir: 1, face: a, wait: 0.8, ph: 0, life: DEF_EF.life, maxLife: DEF_EF.life, hp: DEF_EF.hp, max: DEF_EF.hp, lureT: 0, hitT: 0, beepT: 0, moving: false, up: 0, gone: false, seed: Math.random() * 100 };
  q.bite = b => { q.hp -= (b.d.dmg || 10) * G.diff.dmg; q.hitT = 0.14; defHoloSparks(q, 4); AU.play('cshield', 0, q.x, q.y); };
  DEF.effs.push(q); AU.play('riftopen', 0, x, y); return q;
}
function defHoloSparks(q, n) { const up = V25.on ? v25Lift(groundZ(q.x, q.y) + 30) : 0; for (let i = 0; i < n; i++) { const a = Math.random() * TAU, k = part(q.x + rand(-8, 8), q.y + up + rand(-14, 14), Math.cos(a) * rand(30, 110), Math.sin(a) * rand(30, 110), rand(0.2, 0.4), 2, '#8fd0ff', 0.88); k.kind = 5; } }
function defEffigyStep(q, dt) {
  q.life -= dt; q.hitT = Math.max(0, q.hitT - dt); q.up = Math.min(1, q.up + dt * 2.5);
  if (q.hp <= 0) { defBoom(q); return false; }
  if (q.life <= 0) { q.gone = true; defHoloSparks(q, 18); AU.play('blink', 0, q.x, q.y); msg('Effigy faded', '#9fb6c8'); return false; }
  if ((q.lureT -= dt) <= 0) { // every half second it calls everyone around, whatever they are; bosses don't fall for it
    q.lureT = 0.5; gearLureArea(q, DEF_EF.lure, DEF_EF.max);
    for (const a of G.aliens) if (a.glure === q && a.defQ !== q) { a.defQ = q; if (a.d.under) { a.glure = null; continue; } a.state = 0; a.bite = 0; a.open = false; a.chg = 0; a.burstN = 0; a.stT = Math.max(a.stT || 0, 0.6); } // drops the charge or the aim it was in
  }
  if ((q.beepT -= dt) <= 0) { const low = Math.min(q.hp / q.max, q.life / 5); q.beepT = low < 0.35 ? 0.35 : 1.6; AU.play('beep', low < 0.35 ? 1 : 0, q.x, q.y); }
  q.moving = false; // the walk: up and down a short line, a look round at each end
  if (q.wait > 0) { q.wait -= dt; if (q.wait > 0.45) q.face += Math.sin(G.t * 2 + q.seed) * dt * 0.8; else q.face += angDiff(q.face, q.dir > 0 ? q.ang : q.ang + Math.PI) * Math.min(1, dt * 9); return true; }
  const c = Math.cos(q.ang) * q.dir, s = Math.sin(q.ang) * q.dir, nx = q.x + c * DEF_EF.speed * dt, ny = q.y + s * DEF_EF.speed * dt;
  if ((nx - q.ax) * c + (ny - q.ay) * s > DEF_EF.walk || !freeSpot(nx + c * 6, ny + s * 6, 12)) { q.dir = -q.dir; q.wait = 1.2; return true; }
  q.x = nx; q.y = ny; q.moving = true; q.ph += DEF_EF.speed * dt / 62; q.face += angDiff(q.face, Math.atan2(s, c)) * Math.min(1, dt * 9);
  return true;
}
function defBoom(q) {
  q.gone = true; G.blastSrc = 'your own Effigy'; fx2Kind('a'); explode(q.x, q.y, DEF_EF.blast, DEF_EF.dmg, true); G.blastSrc = null;
  addLight(q.x, q.y, 420, '110,190,255', 0.35, 1.3); G.booms.push({ x: q.x, y: q.y, r: DEF_EF.blast * 1.2, t: 0, max: 0.45, color: '120,200,255' }); defHoloSparks(q, 20);
}
/* the effigy E would set off now: the nearest one within reach */
function defArmed() {
  const p = G.player; let best = null, bd = DEF_EF.reach ** 2; if (!p || p.dead || p.dropT > 0) return null;
  for (const q of DEF.effs) { const d = d2(p.x, p.y, q.x, q.y); if (q.up >= 1 && !q.gone && d < bd) { bd = d; best = q; } } return best;
}

/* ---------- hooks ---------- */
gearOn('reset', () => { DEF.braz.length = DEF.fences.length = DEF.effs.length = 0; DEF.holo.clear(); defMarks(); });
gearOn('tick', dt => {
  for (let i = DEF.braz.length - 1; i >= 0; i--) if (!defBrazierStep(DEF.braz[i], dt)) DEF.braz.splice(i, 1);
  for (let i = DEF.fences.length - 1; i >= 0; i--) if (!defFenceStep(DEF.fences[i], dt)) DEF.fences.splice(i, 1);
  for (let i = DEF.effs.length - 1; i >= 0; i--) { const q = DEF.effs[i]; if (!defEffigyStep(q, dt)) { const k = DEF.effs.indexOf(q); if (k >= 0) DEF.effs.splice(k, 1); } }
});
gearOn('interactLast', () => { const q = defArmed(); if (!q) return false; DEF.effs.splice(DEF.effs.indexOf(q), 1); defBoom(q); return true; });
gearOn('blocked', (x, y, r) => DEF.braz.some(t => d2(t.x, t.y, x, y) < (r + 19) ** 2) || DEF.fences.some(F => F.posts.some(q => d2(q.x, q.y, x, y) < (r + 8) ** 2)));
function defMarks() { // minimap and tactical map, wrapped once like the emplacements' marks (05c)
  if (DEF.marks) return; DEF.marks = true; pl25Shadows('drawDefBrazier', 'drawDefPost', 'drawDefEffigy'); const mini = objMini, tac = objTactical;
  const all = (c, ox, oy, k, s) => {
    c.fillStyle = '#7dff6a'; for (const t of DEF.braz) c.fillRect(ox + t.x * k - s, oy + t.y * k - s, s * 2, s * 2);
    c.lineWidth = s * 0.7; for (const F of DEF.fences) for (const q of F.spans) { c.strokeStyle = q.on ? '#7dff6a' : 'rgba(125,255,106,.3)'; c.beginPath(); c.moveTo(ox + q.a.x * k, oy + q.a.y * k); c.lineTo(ox + q.b.x * k, oy + q.b.y * k); c.stroke(); }
    c.fillStyle = '#6fc0ff'; for (const q of DEF.effs) { c.beginPath(); c.arc(ox + q.x * k, oy + q.y * k, s * 1.2, 0, TAU); c.fill(); }
  };
  objMini = function (c, k, pulse) { mini(c, k, pulse); all(c, 0, 0, k, 2); };
  objTactical = function (c, ox, oy, k, label, pulse) { tac(c, ox, oy, k, label, pulse); all(c, ox, oy, k, 3); };
}
gearOn('lights', (L, E, vis) => {
  for (const t of DEF.braz) if (vis(t.x, t.y, 260)) {
    const ca = Math.cos(t.ang), sa = Math.sin(t.ang), up = V25.on ? v25Lift(26) : 0; L(t.x, t.y, 80, '255,120,50', 0.3 + 0.25 * t.hot); E(t.x + ca * 30, t.y + sa * 30 + up, 9 + 6 * t.hot, '255,140,50', 0.45 + 0.4 * t.hot);
    if (t.on > 0) { L(t.x + ca * 80, t.y + sa * 80, 210, '255,140,55', 0.75 + 0.15 * Math.sin(G.t * 31)); }
  }
  for (const F of DEF.fences) if (vis(F.x, F.y, 260)) for (const s of F.spans) { const k = defGlowK(s); if (k <= 0) continue;
    for (let i = 0; i <= 3; i++) { const x = lerp(s.a.x, s.b.x, i / 3), y = lerp(s.a.y, s.b.y, i / 3), up = V25.on ? v25Lift(21) : -12; L(x, y, 55, '110,255,130', 0.3 * k); E(x, y + up, 20, '110,255,130', 0.16 * k + (s.hit > 0 ? 0.2 : 0)); } }
  for (const q of DEF.effs) if (vis(q.x, q.y, 200)) { const k = q.up * defFlick(q); L(q.x, q.y, 150, '90,170,255', 0.65 * k); E(q.x, q.y + (V25.on ? v25Lift(30) : 0), 34, '80,150,255', 0.14 * k); }
});
gearOn('ground', vis => {
  for (const t of DEF.braz) if (vis(t.x, t.y, 60)) v25Put(drawDefBrazier, t);
  for (const F of DEF.fences) { if (!vis(F.x, F.y, 180)) continue;
    for (const q of F.posts) v25Put(drawDefPost, q);
    for (const s of F.spans) if (defGlowK(s) > 0) { if (V25.on) for (let i = 0; i < 4; i++) V25Q.add(v25Key(lerp(s.a.y, s.b.y, (i + 0.5) / 4), 0), drawDefStrand, s, i); else for (let i = 0; i < 4; i++) drawDefStrand(s, i); } }
  for (const q of DEF.effs) if (vis(q.x, q.y, 80)) v25Put(drawDefEffigy, q);
});
gearOn('screen', p => { // what E would do, over the effigy
  const q = defArmed(); if (!q || p.mech || p.car || p.emp) return;
  const x = w2sx(q.x), y = w2sy(q.y, v25Z(q)) + (V25.on ? -84 * SCALE * V25.KZ : -46 * SCALE), near = d2(p.x, p.y, q.x, q.y) < (DEF_EF.blast + p.r) ** 2, txt = usePrompt() + (near ? ' TOO CLOSE' : ' DETONATE');
  ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.fillStyle = near ? '#ff7a4a' : '#a8dcff'; ctx.strokeText(txt, x, y); ctx.fillText(txt, x, y);
});
GEAR.sheets.push(() => { const L = []; for (const id of SAVE.loadout || []) { if (id === 'brazier') L.push('tur-base', 'def-brazier'); if (id === 'tripfence') L.push('def-post'); if (id === 'effigy') L.push('def-puck'); } return L; });

/* ---------- drawing ---------- */
function defGlowK(s) { // how bright a strand is: it dims as its energy goes, flickers near the end, flares when cut
  if (s.F.deploy > 0) return 0; if (!s.on) return s.snap > 0 ? s.snap / 0.35 * (Math.sin(G.t * 70) > 0 ? 1.2 : 0.2) : 0;
  const f = s.e / s.max, low = f < 0.25 || s.F.life < 5; return (0.28 + 0.72 * f) * (low && Math.sin(G.t * 23 + s.a.i) > 0.55 ? 0.35 : 1);
}
function defFlick(q) { const w = Math.sin(G.t * 9 + q.seed) * Math.sin(G.t * 23.7 + q.seed * 3), low = Math.min(1, q.hp / q.max * 2, q.life / 3); return clamp(0.84 + 0.12 * w - (Math.sin(G.t * 41 + q.seed) > 0.5 + low * 0.45 ? 0.4 : 0), 0.2, 1); }
function defBars(t, y) {
  const low = (t.life < 5 || t.ammo <= Math.ceil(t.maxAmmo * 0.1)) && Math.sin(G.t * 14) > 0; bar(t.x, y - 6, 34, t.ammo / t.maxAmmo, low ? '#ff5a3c' : '#ff8a2a');
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(t.x - 18, y, 36, 3); ctx.fillStyle = low ? '#ff9a7a' : '#aab4c0'; ctx.fillRect(t.x - 17, y + 0.5, 34 * clamp(t.life / t.maxLife, 0, 1), 2);
}
function defRing(t) { // reach, for a few seconds after landing and while you stand near; the cone it is burning now, red when you are in it
  const p = G.player, dd = p.dead ? 1e9 : d2(p.x, p.y, t.x, t.y), y = t.y + mc25Up(t.x, t.y, 0);
  if (t.ringT > 0 || dd < 60 * 60) { ctx.setLineDash([8, 10]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,150,70,' + 0.45 * (t.ringT > 0 ? Math.min(1, t.ringT) : 0.7) + ')'; ctx.beginPath(); ctx.arc(t.x, y, DEF_BZ.range, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
  if (dd < (DEF_BZ.range + 40) ** 2 && t.target) { const inn = defInCone(t, p.x, p.y, p.r); ctx.fillStyle = 'rgba(255,80,40,' + (inn ? 0.16 + 0.08 * Math.sin(G.t * 14) : 0.06) + ')'; ctx.beginPath(); ctx.moveTo(t.x, y); ctx.arc(t.x, y, DEF_BZ.range * 0.95, t.ang - DEF_BZ.half, t.ang + DEF_BZ.half); ctx.closePath(); ctx.fill();
    if (inn) { ctx.strokeStyle = 'rgba(255,90,50,.7)'; ctx.lineWidth = 2; ctx.stroke(); } }
}
function pl25DefBrazier(t) {
  if (!pl25Ok('tur-base', 'def-brazier')) return false;
  const P = PL25, M = P.meta['def-brazier'], i = pl25Yaw(t.ang, 32), a = i / 32 * TAU, sh = t.on > 0 ? 0.7 + Math.sin(G.t * 47) * 0.35 : 0; if (!P.shade) defRing(t);
  pl25Begin(t.x, t.y, 0); pl25Fade(t, t.x, t.y, 20, 48); pl25Cell('tur-base', 0, 0, 0, 0); P.ga = 0.6 + 0.4 * t.hot; pl25Cell('def-brazier', i, -Math.cos(a) * sh, -Math.sin(a) * sh, 0);
  if (!P.shade) { const f = 0.75 + 0.25 * Math.sin(G.t * 19 + t.x); pl25Lamp(a, M.pilot, '255,150,60', 7 + 2 * f, 0.8 * f); if (t.hot > 0.05) pl25Lamp(a, M.muzzle[0], '255,120,40', 16, 0.75 * t.hot); if (t.on > 0) pl25Lamp(a, M.muzzle[0], '255,210,130', 11 + 4 * f, 0.9); }
  pl25End(); if (!P.shade) defBars(t, t.y + mc25Up(t.x, t.y, 74));
}
function drawDefBrazier(t) {
  if (V25.on && pl25Hook(pl25DefBrazier, t)) return;
  defRing(t); const sh = t.on > 0 ? Math.sin(G.t * 47) * 0.6 : 0, f = 0.75 + 0.25 * Math.sin(G.t * 19 + t.x);
  if (!(paintOn() && pimg('v-tbase') && (pvCell(ctx, 'v-tbase', 0, t.x, t.y, PV['v-tbase'][1]), true))) { ctx.strokeStyle = '#22262b'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.beginPath(); for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.5; ctx.moveTo(t.x, t.y); ctx.lineTo(t.x + Math.cos(a) * 22, t.y + Math.sin(a) * 22); } ctx.stroke(); }
  ctx.save(); ctx.translate(t.x + 5, t.y + 6); ctx.rotate(t.ang); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(1, 0, 25, 14, 0, 0, TAU); ctx.fill(); ctx.restore();
  ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.ang); ctx.translate(-1 - sh, 0); ctx.scale(1.12, 1.12);
  const G1 = (x0, y0, x1, y1, a, b, c) => metalFill(x0, y0, x1, y1, a, b, c), la = -2.36 - t.ang, ly = Math.sin(la) > 0 ? 1 : -1; // lit from the top left, whichever way it turns
  for (const s of [-1, 1]) { ctx.fillStyle = G1(0, s * 6 - ly * -5.4, 0, s * 6 + ly * -5.4, '#4a1a0e', '#a5452a', '#e08a68'); ctx.beginPath(); ctx.roundRect(-23, s * 6 - 5.2, 15, 10.4, 4.6); ctx.fill(); ctx.fillStyle = '#d9a92c'; ctx.fillRect(-17.5, s * 6 - 5.2, 2.6, 10.4); ctx.fillStyle = '#2a1a14'; ctx.fillRect(-16.7, s * 6 - 5.2, 0.9, 10.4); ctx.fillStyle = '#c49a4a'; ctx.beginPath(); ctx.arc(-21, s * 6, 1.9, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#2f353b'; ctx.fillRect(-20.5, -11.5, 2, 23); ctx.fillRect(-11.5, -11.5, 2, 23); // cage bands
  ctx.strokeStyle = '#191b1e'; ctx.lineWidth = 1.8; ctx.beginPath(); for (const s of [-1, 1]) { ctx.moveTo(-9, s * 7); ctx.quadraticCurveTo(-3, s * 10, 1, s * 4); } ctx.stroke();
  ctx.fillStyle = G1(0, ly * 7, 0, -ly * 7, '#8d9468', '#5d6443', '#33381f'); ctx.beginPath(); ctx.roundRect(-9, -7, 20, 14, 2.4); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(2.4, -7, 0.9, 14); ctx.strokeStyle = '#c23a26'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(-3.4, 0, 3, 0, TAU); ctx.moveTo(-6.4, 0); ctx.lineTo(-0.4, 0); ctx.stroke(); // valve wheel
  ctx.fillStyle = G1(0, ly * 9, 0, -ly * 9, '#6d6258', '#3a332d', '#17130f'); ctx.beginPath(); ctx.moveTo(11, -4.4); ctx.lineTo(26, -8.4); ctx.lineTo(26, 8.4); ctx.lineTo(11, 4.4); ctx.closePath(); ctx.fill(); // nozzle
  ctx.fillStyle = 'rgba(150,100,60,.6)'; ctx.fillRect(15, -5.4, 1.2, 10.8); ctx.fillRect(19.5, -6.6, 1.2, 13.2);
  ctx.fillStyle = '#0d0a08'; ctx.beginPath(); ctx.ellipse(26, 0, 1.8, 7.6, 0, 0, TAU); ctx.fill();
  for (const s of [-1, 1]) { ctx.fillStyle = G1(0, ly * 3 + s * 11, 0, -ly * 3 + s * 11, '#9aa078', '#69704e', '#3a3f28'); ctx.beginPath(); ctx.moveTo(9, s * 7.6); ctx.lineTo(21, s * 11.4); ctx.lineTo(20, s * 13.6); ctx.lineTo(9.6, s * 10); ctx.closePath(); ctx.fill(); }
  const go = ctx.globalCompositeOperation, ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * (0.35 + 0.6 * t.hot); ctx.drawImage(lightSprite('255,120,40'), 14, -12, 24, 24); ctx.globalAlpha = ga * 0.85 * f; ctx.drawImage(lightSprite('255,170,80'), 22, 3 - 5, 10, 10); ctx.globalAlpha = ga; ctx.globalCompositeOperation = go;
  ctx.restore(); defBars(t, t.y - 28);
}
function pl25DefPost(q) {
  if (!pl25Ok('def-post')) return false; const F = q.F, P = PL25, a = ((F.ang % Math.PI) + Math.PI) % Math.PI, i = Math.round(a / Math.PI * 16) % 16, up = F.deploy > 0 ? 1 - F.deploy / 0.6 : 1, on = F.deploy <= 0 && F.spans.some(s => s.on && (s.a === q || s.b === q));
  pl25Begin(q.x, q.y, 0); pl25Fade(q, q.x, q.y, 9, 40); P.ga = on ? 0.9 : 0.08; pl25Cell('def-post', i, 0, 0, 0, null, 0.45 + 0.55 * up); if (on) pl25Lamp(0, P.meta['def-post'].lamp, F.life < 5 && Math.sin(G.t * 14) > 0 ? '255,80,50' : '125,255,106', 6, 0.7); pl25End();
}
function drawDefPost(q) {
  if (V25.on && pl25Hook(pl25DefPost, q)) return;
  const F = q.F, up = F.deploy > 0 ? 1 - F.deploy / 0.6 : 1, h = 20 * up, on = F.deploy <= 0 && F.spans.some(s => s.on && (s.a === q || s.b === q)), x = q.x, y = q.y;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x + 8, y + 5, 14, 5.5, 0.45, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#1b1f23'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); for (const [a, b] of [[-8, -4], [8, -4], [-7, 5], [7, 5]]) { ctx.moveTo(x, y - 2); ctx.lineTo(x + a, y + b); } ctx.stroke(); ctx.strokeStyle = '#59616a'; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.fillStyle = metalFill(x - 3.4, y, x + 3.4, y, '#8b9168', '#5b6242', '#2c3020'); ctx.fillRect(x - 3.4, y - h, 6.8, h); ctx.fillStyle = '#d9a92c'; ctx.fillRect(x - 3.4, y - h * 0.62, 6.8, 2.4); ctx.fillStyle = '#17140c'; ctx.fillRect(x - 1.6, y - h * 0.62, 1.7, 2.4); ctx.fillRect(x + 1.7, y - h * 0.62, 1.7, 2.4);
  ctx.fillStyle = '#2d3339'; for (const z of DEF_FN.z) ctx.fillRect(x - 4.6, y - z * 0.56 * up - 1.4, 9.2, 2.8);
  ctx.fillStyle = '#39414a'; ctx.beginPath(); ctx.ellipse(x, y - h, 4.2, 2.4, 0, 0, TAU); ctx.fill(); ctx.fillStyle = on ? (F.life < 5 && Math.sin(G.t * 14) > 0 ? '#ff6a4a' : '#9dff8a') : '#31402c'; ctx.beginPath(); ctx.arc(x, y - h - 0.8, 1.7, 0, TAU); ctx.fill();
}
/* a quarter of a strand: three beams between the posts, over the ground they cross */
function drawDefStrand(s, i) {
  if (PL25.shade) return; const k = defGlowK(s), v = V25.on, go = ctx.globalCompositeOperation, x0 = lerp(s.a.x, s.b.x, i / 4), y0 = lerp(s.a.y, s.b.y, i / 4), x1 = lerp(s.a.x, s.b.x, (i + 1) / 4), y1 = lerp(s.a.y, s.b.y, (i + 1) / 4);
  const ga = v ? groundZ(s.a.x, s.a.y) : 0, gb = v ? groundZ(s.b.x, s.b.y) : 0, up = (x, y, f, z) => v ? v25Lift(Math.max(lerp(ga, gb, f), groundZ(x, y) - z * 0.5) + z) : -z * 0.56, j = s.hit > 0 || !s.on ? 1.4 : 0;
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'butt';
  for (let p = 0; p < 2; p++) { ctx.strokeStyle = p ? 'rgba(225,255,222,' + 0.95 * Math.min(1, k + j * 0.2) + ')' : 'rgba(70,255,100,' + 0.36 * Math.min(1.4, k + j * 0.3) + ')'; ctx.lineWidth = p ? 0.55 + 0.6 * k : 3.4 + 1.6 * k; ctx.beginPath();
    for (const z of DEF_FN.z) { ctx.moveTo(x0, y0 + up(x0, y0, i / 4, z) + (i ? rand(-j, j) : 0)); ctx.lineTo(x1, y1 + up(x1, y1, (i + 1) / 4, z) + (i < 3 ? rand(-j, j) : 0)); } ctx.stroke(); }
  ctx.globalCompositeOperation = go;
}
/* one atlas cell as light: the soldier's own sheets in shades of blue with scan lines, kept as small canvases */
function defHoloCell(im, c, key) {
  const M = DEF.holo; let cv = M.get(key); if (cv) return cv; if (M.size > 90) M.clear();
  const w = Math.max(1, Math.ceil(c[2])), h = Math.max(1, Math.ceil(c[3])); cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'), src = () => g.drawImage(im, c[0], c[1], c[2], c[3], 0, 0, w, h);
  src(); g.globalCompositeOperation = 'color'; g.fillStyle = '#1f8dff'; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = '#8fc4ff'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.fillStyle = '#04182e'; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-in'; src(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.42)'; for (let y = (c[1] | 0) % 5; y < h; y += 5) g.fillRect(0, y, w, 1.6);
  M.set(key, cv); return cv;
}
function defHolo25(q, name, i, dz) { // like pl25Cell, in light: no normals, no shadow
  const A = PL25.at[name], c = A && A.cells[i], im = c && pimg(A.f.c); if (!im || c[2] < 3) return; const cv = defHoloCell(im, c, name + '|' + i), s = 1 / A.ppu;
  ctx.drawImage(cv, -c[4] * s, -(dz + PL25.z) * V25.KZ - c[5] * s, c[2] * s, c[3] * s);
}
function pl25DefEffigy(q) {
  if (!pl25Ok('def-puck')) return false; const P = PL25, w = G.player.weapons[0], wt = sol25Wt(), gun = sol25Gun(w), mg = P.meta[gun] || {}, body = sol25Name('sol-', mg.pose || 'rifle', wt), legs = sol25Name('sol-legs-', q.moving ? 'walk' : 'stand', wt);
  const pa = ((q.ang % Math.PI) + Math.PI) % Math.PI, i = pl25Yaw(q.face, 32), sa = Math.sin(i / 32 * TAU);
  pl25Begin(q.x, q.y, 0); P.ga = 0.95 * defFlick(q); pl25Cell('def-puck', Math.round(pa / Math.PI * 16) % 16, 0, 0, 0);
  if (!P.shade) {
    const k = q.up * defFlick(q), go = ctx.globalCompositeOperation, ga = ctx.globalAlpha, KZ = V25.KZ, g = ctx.createLinearGradient(0, -8 * KZ, 0, -62 * KZ); // the cone of light he stands in
    g.addColorStop(0, 'rgba(80,160,255,' + 0.16 * k + ')'); g.addColorStop(1, 'rgba(110,190,255,0)'); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-5, -8 * KZ); ctx.lineTo(5, -8 * KZ); ctx.lineTo(19, -62 * KZ); ctx.lineTo(-19, -62 * KZ); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = go;
    if (pl25Ok(body, gun, legs)) {
      const F = q.moving ? Math.floor(q.ph * 8) % 8 : 0, li = F * 16 + pl25Yaw(q.face, 16), dz = 8 + Math.sin(G.t * 2.6 + q.seed) * 0.8, gl = Math.sin(G.t * 13 + q.seed) * Math.sin(G.t * 3.1 + q.seed) > 0.82 || q.hitT > 0 ? rand(-3, 3) : 0; // now and then the picture slips sideways
      const all = () => { const hang = () => { if (pl25Ok('kit-cape1')) defHolo25(q, 'kit-cape1', i, dz); if (pl25Ok('kit-pack-field')) defHolo25(q, 'kit-pack-field', i, dz); }; if (sa > 0.05) hang(); defHolo25(q, legs, li, dz); defHolo25(q, body, i, dz); defHolo25(q, gun, i, dz); if (sa <= 0.05) hang(); };
      ctx.save(); ctx.translate(gl, 0); ctx.globalAlpha = ga * 0.88 * k; all(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * (0.14 + (q.hitT > 0 ? 0.35 : 0)) * k; all(); ctx.restore();
    }
    pl25Lamp(0, P.meta['def-puck'].lens, '90,170,255', 11, 0.6 * k);
  }
  pl25End(); if (!P.shade) defEffBar(q, q.y + mc25Up(q.x, q.y, 78));
}
function defEffBar(q, y) { bar(q.x, y, 32, q.hp / q.max, q.hp < q.max * 0.35 ? '#ff5a3c' : '#6fc0ff'); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(q.x - 17, y + 6, 34, 3); ctx.fillStyle = '#aab4c0'; ctx.fillRect(q.x - 16, y + 6.5, 32 * clamp(q.life / q.maxLife, 0, 1), 2); }
function defHolo2(name, i) { const A = sol2A(name), im = A && pimg(name), c = im && A.cells[i]; if (!c) return; const s = A.s, cv = defHoloCell(im, c, name + '|' + i); ctx.drawImage(cv, c[4] / s, c[5] / s, c[2] / s, c[3] / s); }
function drawDefEffigy(q) {
  if (V25.on && pl25Hook(pl25DefEffigy, q)) return;
  const k = q.up * defFlick(q), go = ctx.globalCompositeOperation;
  ctx.save(); ctx.translate(q.x, q.y); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(4, 5, 17, 14, 0, 0, TAU); ctx.fill(); ctx.save(); ctx.rotate(q.ang); // the crawler
  for (const s of [-1, 1]) { ctx.fillStyle = '#1d2023'; ctx.fillRect(-13, s * 11 - 3, 26, 6); ctx.fillStyle = '#5f6648'; ctx.fillRect(-11, s * 11 - 2.2, 22, 3); }
  ctx.fillStyle = '#3b4146'; ctx.beginPath(); ctx.roundRect(-12, -9, 24, 18, 3); ctx.fill(); for (const s of [-1, 1]) { ctx.fillStyle = '#a53422'; ctx.fillRect(s * 9.6 - 1.8, -6, 3.6, 12); ctx.fillStyle = '#d9a92c'; ctx.fillRect(s * 9.6 - 1.8, -1.2, 3.6, 2.4); }
  ctx.restore(); ctx.strokeStyle = '#b87333'; ctx.lineWidth = 1.4; ctx.fillStyle = '#1b5f96'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.75 * k; ctx.drawImage(lightSprite('90,175,255'), -26, -26, 52, 52); ctx.globalCompositeOperation = go;
  const w = G.player.weapons[0], gid = sol2Gun(w), wt = SOL2_WT[armour().wt] || 'm', body = 'sol2-' + sol2Pose(gid) + '-' + wt, i = pIdx(q.face), gl = q.hitT > 0 || Math.sin(G.t * 13 + q.seed) * Math.sin(G.t * 3.1 + q.seed) > 0.82 ? rand(-2.5, 2.5) : 0;
  ctx.translate(gl, 0); ctx.rotate(q.face - i / 32 * TAU + Math.sin(q.ph * TAU) * 0.05);
  if (paintOn() && sol2A(body) && pimg(body)) { ctx.scale(SOL2.k, SOL2.k); for (let n = 0; n < 2; n++) { ctx.globalAlpha = (n ? 0.45 + (q.hitT > 0 ? 0.4 : 0) : 0.8) * k; ctx.globalCompositeOperation = n ? 'lighter' : go; defHolo2('cape2-' + (q.moving ? 2 : 0), i); defHolo2(body, i); defHolo2('gun-' + gid, i); } }
  else { ctx.rotate(i / 32 * TAU); ctx.globalAlpha = 0.7 * k; ctx.fillStyle = '#3f9dff'; ctx.beginPath(); ctx.ellipse(-3, 0, 11, 15, 0, 0, TAU); ctx.fill(); ctx.fillStyle = '#bfe4ff'; ctx.beginPath(); ctx.arc(2, 0, 7, 0, TAU); ctx.fill(); ctx.fillRect(4, 6, 24, 3); }
  ctx.restore(); ctx.globalAlpha = 1; ctx.globalCompositeOperation = go; defEffBar(q, q.y - 36);
}
