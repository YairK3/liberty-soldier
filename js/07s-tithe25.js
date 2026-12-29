/* 2.5D Tithe units (docs/aaa/tithe25.md): Bailiff, Shear, Assessor and Prime, Levy, Lien, their wrecks and thrown bodies, the Collector
   dropship and the Levy rockets. Atlases ti-* of assets/painted/p25/tithe.json, baked by tools/bake/p25/tithe.js, drawn with the pl25
   functions (07p-player25.js). Only on Tithe missions in the 2.5D view; every entry point returns false until the art is in.
   Entry points: ti25Pick (09-render, what draws a unit), ti25WreckHook (drawCorpse), ti25Queue / ti25Air (09-render, drawMachAir),
   ti25Light / ti25AirLights (machLight, machLights), ti25Bolt (machBolt), ti25ShipDown (shipCrash).
   Fabricators, forts and guns are the bases' (07s-tithe-bases25.js). */
const TI25 = { SHIP_Z: 1.35, wrecks: [], wreckW: null, WRECK_T: 45, MZ: { x: 0, y: 0, z: 0 } };
const TI25_U = {
  bailiff: { r0: 11, legs: 'ti-bailiff-legs', body: 'ti-bailiff', dead: 'ti-bailiff-dead', tum: 'ti-bailiff-tum', top: 62, mid: 32, lie: 8, up: 20 },
  shear: { r0: 10, legs: 'ti-shear-legs', body: 'ti-shear', dead: 'ti-shear-dead', tum: 'ti-shear-tum', top: 56, mid: 28, lie: 8, up: 18 },
  assessor: { r0: 25, legs: 'ti-assessor-legs', body: 'ti-assessor', dead: 'ti-assessor-dead', top: 104, mid: 58 },
  levy: { r0: 17, body: 'ti-levy', pod: 'ti-levy-pod', dead: 'ti-levy-dead', top: 52, mid: 24 },
  lien: { r0: 9, body: 'ti-lien', dead: 'ti-lien-dead', tum: 'ti-lien-dead', top: 24, mid: 10, lie: 10, up: 0 },
};
function ti25On() { return V25.on && PL25.ready && P25.on && G.faction === MACH_ID && paintOn(); }
function ti25Has(t) { const U = TI25_U[t]; return !!U && ti25On() && pl25Ok(U.body) && (!U.legs || pl25Ok(U.legs)) && (!U.pod || pl25Ok(U.pod)); }
/* the draw function for a unit, or null for the old art (09-render puts it into the depth queue) */
function ti25Pick(a) { return a.d.mach && !a.colo && ti25Has(a.type) ? drawTi25Unit : null; }
const ti25Fall = a => a.dropIn && a.emerge > 0 ? 0.98 * dropShipZ() * (1 - Math.pow(1 - a.emerge / 0.55, 2)) : 0; // out of the Collector's bay, faster and faster
function dropShipZ() { return 90 * TI25.SHIP_Z; }
/* how high a unit's feet (or the drone's belly) are above the ground under it */
function ti25Lift(a) { return ti25Fall(a) + (a.z || 0) + (a.d.fly ? Math.max(0, (a.h || 0) - 10) : 0); }

/* ---------- walking: the legs follow the ground covered, the body aims on its own ---------- */
function ti25Gait(a, U) {
  const L = a.ti25 || (a.ti25 = { a: a.ang, dist: (a.leg || 0) * 40, t: G.t, x: a.x, y: a.y, mv: 0, dir: 1 }), dt = clamp(G.t - L.t, 0, 0.05), k = a.r / U.r0; L.t = G.t;
  const dx = a.x - L.x, dy = a.y - L.y, d = Math.hypot(dx, dy); L.x = a.x; L.y = a.y; if (dt <= 0) return L;
  const air = a.air || a.emerge > 0, sp = air || d > 60 ? 0 : d / dt; L.mv += ((sp > 9 ? 1 : 0) - L.mv) * Math.min(1, dt * 14);
  let tgt = a.ang; if (sp > 9) { tgt = Math.atan2(dy, dx); L.dir = Math.abs(angDiff(a.ang, tgt)) > 1.75 ? -1 : 1; if (L.dir < 0) tgt += Math.PI; }
  else if (Math.abs(angDiff(L.a, a.ang)) < 0.6) tgt = L.a; // planted until the body has turned too far
  L.a += angDiff(L.a, tgt) * Math.min(1, dt * (a.d.hvy ? 5 : 11)); L.dist += d * L.dir / k; // in model units
  return L;
}
function ti25Unit(a) {
  const U = TI25_U[a.type], P = PL25, M = P.meta, k0 = a.r / U.r0, t = a.type, st = a.state, L = ti25Gait(a, U), z = ti25Lift(a);
  const rise = !a.dropIn && a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1, k = k0 * (0.6 + 0.4 * rise), J = bugJolt(a, a.r), jx = J.x, jy = J.y, jz = J.z, jr = J.r;
  const i = pl25Yaw(a.ang + jr * 0.6, 32), an = i / 32 * TAU, ca = Math.cos(an), sa = Math.sin(an);
  if (ti25Fall(a) > 1 && !P.shade) ti25Jet(a.x, a.y + mc25Up(a.x, a.y, z), a.r);
  pl25Begin(a.x, a.y, z); if (a.d.hvy) pl25Fade(L, a.x, a.y, a.r, U.top * k); P.a *= rise;
  P.fl = Math.min(0.75, (a.flash || 0) * 8); const hot = st === 1 || a.fireT > 0;
  const kick = a.fireT > 0 ? Math.min(1, a.fireT / 0.08) * 1.7 * k0 : 0; let bx = jx - ca * kick, by = jy - sa * kick, bob = 0;
  if (U.legs) {
    const m = M[U.legs], f = L.mv < 0.3 ? m.stand : ((Math.round(L.dist / m.step * 4) % 8) + 8) % 8; bob = (m.bob[f] || 0) * k;
    pl25Cell(U.legs, f * m.yaws + pl25Yaw(L.a, m.yaws), jx * 0.35, jy * 0.35, 0, null, k);
  }
  if (t === 'shear' && st === 1) bob -= 2.5 * k; else if (t === 'shear' && st === 4) { bob -= 1.5 * k; bx += ca * 4 * k; by += sa * 4 * k; }
  if (a.dk) bob += a.dk.dz * a.r; // dying: sinks into its legs (04n-kills)
  P.z = z + bob + jz; const lean = jr && !P.shade; if (lean) { const y = jy * V25.KY - P.z * V25.KZ; ctx.save(); ctx.translate(jx, y); ctx.rotate(jr * 0.5); ctx.translate(-jx, -y); } // the hull rolls on its hips under a hit (04n-hits)
  P.ga = hot ? 1 : 0.8;
  if (t === 'levy') {
    const m = M['ti-levy'], fr = ((Math.floor(L.dist / m.link * m.frames) % m.frames) + m.frames) % m.frames; bx += ca * kick; by += sa * kick;
    pl25Cell('ti-levy', fr * 32 + pl25Yaw(L.a, 32), jx, jy, 0, null, k); pl25Cell('ti-levy-pod', (st === 1 || a.fireT > 0 ? 32 : 0) + i, bx, by, 0, null, k);
  } else {
    const pose = t === 'bailiff' ? (st === 1 || st === 3 || L.mv < 0.3 && a.aggro ? 0 : 1) : t === 'shear' ? (st === 1 ? 1 : st === 4 ? 2 : 0) : 0;
    pl25Cell(U.body, pose * 32 + i, bx, by, 0, null, k);
  }
  if (lean) ctx.restore();
  if (!P.shade) {
    const m = M[U.body]; P.fl = 0;
    if (t === 'lien') for (const r of m.rotors) { const q = pl25At(an, [r[0], r[1], m.rotorZ], k), R = m.rotorR * k; ctx.fillStyle = 'rgba(190,200,210,.16)'; ctx.beginPath(); ctx.ellipse(q.x, q.y, R, R * V25.KY, 0, 0, TAU); ctx.fill(); // spinning blades
      const b = G.t * 47 + r[0]; ctx.strokeStyle = 'rgba(20,24,28,.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(q.x - Math.cos(b) * R, q.y - Math.sin(b) * R * V25.KY); ctx.lineTo(q.x + Math.cos(b) * R, q.y + Math.sin(b) * R * V25.KY); ctx.stroke(); }
    if (m.eye && st === 1) pl25Lamp(an, [m.eye[0] * k, m.eye[1] * k, m.eye[2] * k], '255,50,30', 9 * k, 0.6 + 0.3 * Math.sin(G.t * 30)); // about to shoot
    if (m.core) pl25Lamp(an, [m.core[0] * k, 0, m.core[2] * k], '255,130,50', 13 * k, (sa < 0.2 ? 0.45 : 0.15) + 0.15 * Math.sin(G.t * 5 + a.leg)); // the weak spot on its back
    if (a.fireT > 0 && m.muzzle && !g25On()) mc25Flash(an, [m.muzzle[0] * k, (t === 'assessor' ? (a.burstN % 2 ? 1 : -1) : 1) * m.muzzle[1] * k, m.muzzle[2] * k], 1, 13 * k, 2.6 * k);
    if (t === 'shear' && st === 4) ti25Slash(an, clamp(a.stT / 0.22, 0, 1), k);
    if (a.burn > 0 || a.slow > 0) { const w = a.r * 2.1, y = -(z + U.mid * k) * V25.KZ, go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a.burn > 0 ? 0.5 + 0.2 * Math.sin(G.t * 25 + a.leg * 7) : 0.28; ctx.drawImage(lightSprite(a.burn > 0 ? '255,120,30' : '120,220,70'), -w, y - w, w * 2, w * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = go; }
  }
  pl25End(); if (P.shade || a.dk) return; ti25Marks(a, z, U.top * k0);
}
function ti25Slash(an, f, k) { // the cut: a hot arc at blade height
  const q = pl25At(an, [6, 0, 26], k), go = ctx.globalCompositeOperation, r = 30 * k, a0 = an - 1.2 + (1 - f) * 0.6; ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const [w, c] of [[7, 'rgba(255,70,30,' + 0.35 * f + ')'], [2.2, 'rgba(255,220,180,' + 0.8 * f + ')']]) { ctx.lineWidth = w * k; ctx.strokeStyle = c; ctx.beginPath(); for (let i = 0; i <= 10; i++) { const b = a0 + i / 10 * 2.1, x = q.x + Math.cos(b) * r, y = q.y + Math.sin(b) * r * V25.KY; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); } ctx.stroke(); }
  ctx.globalCompositeOperation = go; ctx.lineCap = 'butt';
}
function ti25Jet(x, y, R) { // the braking thruster of a unit falling out of the ship
  const go = ctx.globalCompositeOperation, g = ctx.createLinearGradient(x, y - 20, x, y - 105); g.addColorStop(0, 'rgba(255,120,60,.75)'); g.addColorStop(1, 'rgba(255,60,40,0)');
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(x - R * 0.35, y - 105, R * 0.7, 85); ctx.globalCompositeOperation = go;
}
function ti25Marks(a, z, top) { // bars and signs over the head, the stun ring at its feet
  const x = a.x, y = a.y + mc25Up(a.x, a.y, z + top) - 6;
  if (a.calling > 0) {
    const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,60,40,' + (0.25 + 0.2 * Math.sin(G.t * 20)) + ')'; ctx.fillRect(x - 2, y - 110, 4, 110); ctx.globalCompositeOperation = go;
    bar(x, y - 12, 44, 1 - a.calling / a.callMax, '#ff5a48'); ctx.fillStyle = Math.sin(G.t * 16) > 0 ? '#ff5a48' : '#fff'; ctx.font = '700 16px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', x, y - 16);
  }
  if (a.stun > 0 && !blaDown(a)) { ctx.strokeStyle = 'rgba(140,220,255,' + (0.5 + 0.4 * Math.sin(G.t * 12)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, a.y + mc25Up(a.x, a.y, a.d.fly ? z : a.z || 0), a.r + 5, 0, TAU); ctx.stroke(); }
  if (a.big) { bar(x, y - 10, 120, a.hp / a.max, '#ff5a48'); ctx.fillStyle = '#ff5a48'; ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText('ASSESSOR PRIME', x, y - 16); ctx.fillText('ASSESSOR PRIME', x, y - 16); }
  else if (a.d.hvy && a.hp < a.max) bar(x, y, 44, a.hp / a.max, '#ff6b4a');
}
function drawTi25Unit(a) { if (!pl25Hook(ti25Unit, a)) (a.air ? drawAir25 : drawAlien)(a); }

/* ---------- wrecks: lying, in a pile, or tumbling through the air ---------- */
function ti25Wreck(d) {
  const U = TI25_U[d.type], P = PL25, age = G.t - d.t0; if (!U || age > 20 || !pl25Ok(U.dead)) return false;
  const f = !d.body && (d.vx || d.vy) ? (1 - Math.exp(-9 * Math.min(age, 1))) / 9 : 0, x = d.x + f * (d.vx || 0), y = d.y + f * (d.vy || 0), rot = d.rot + f * (d.spin || 0) + 0.25, k = d.r / U.r0, z = d.z || 0, fly = d.body === 1 && z > 1;
  pl25Begin(x, y, z); P.a = clamp((20 - age) / 3, 0, 1); P.ga = 0.9 * clamp(1 - age / 14, 0, 1);
  if (fly && U.tum && pl25Ok(U.tum)) {
    const m = P.meta[U.tum], n = m.flips, fl = (sw25Flip(d, n) + (U.up ? 1 : 0)) % n, s = Math.abs(Math.cos(fl / n * TAU)); // a man-shaped body is tallest upright
    P.z = z + (U.lie + U.up * s - (U.up || fl ? m.up : 0)) * k; if (!U.up && !fl) P.z = z; pl25Cell(U.tum, fl * m.yaws + pl25Yaw(rot, m.yaws), 0, 0, 0, null, k);
  } else pl25Cell(U.dead, pl25Yaw(rot, 16), 0, 0, 0, null, k);
  pl25End(); if (P.shade || G.state !== 'play') return;
  const S = P.meta[U.dead].smoke || [0, 0, 10];
  if (age < 9 && Math.random() < 0.09) ti25Smoke(x, y, z + S[2] * k, (d.type === 'assessor' ? 9 : 5) * (1 - age / 12), 0.42);
  if (age < 6 && Math.random() < 0.05 && g25On()) g25Spark(x, y, rand(-60, 60), rand(-60, 60), 3, 'a');
}
function ti25Smoke(x, y, h, s, a) { if (g25On()) { const q = fx25Puff(x + rand(-3, 3), y + rand(-3, 3), h, rand(-6, 6), rand(-6, 6), rand(24, 42), rand(1.3, 2.2), s, s * 3.4, 44, 42, 42, a); q.drag = 0.6; } }
function ti25WreckHook(d) { // from drawCorpse; a flat wreck has no turn in the queue's shadow pass, so it lays its own first
  if (!ti25On() || !TI25_U[d.type]) return false;
  if (!PL25.shade && !(d.z > 1 || d.lv > 0)) { PL25.shade = true; pl25Hook(ti25Wreck, d); PL25.shade = false; }
  return pl25Hook(ti25Wreck, d);
}
function drawTi25Wreck(d) { if (PL25.shade ? TI25_U[d.type] && ti25On() : !ti25WreckHook(d)) { if (PL25.shade) pl25Hook(ti25Wreck, d); else drawCorpse(d); } }

/* ---------- the Collector: high over everything, down in flames, a wreck that stays a while ---------- */
function ti25Ship(d) {
  const P = PL25, s = dropShip(d), m = P.meta['ti-ship'], z = s.h * TI25.SHIP_Z, i = pl25Yaw(Math.atan2(d.dy, d.dx) + s.spin, 16), a = i / 16 * TAU, run = d.t < DROP_ARRIVE || d.end;
  pl25Begin(s.x, s.y, z); P.fl = Math.min(0.6, d.flash * 6); P.ga = 1; P.a = clamp(d.t * 3, 0, 1);
  if (!P.shade && d.t >= DROP_ARRIVE && d.spawned < d.n) { const go = ctx.globalCompositeOperation, y0 = -z * V25.KZ, w = 34, g = ctx.createLinearGradient(0, y0, 0, 0); g.addColorStop(0, 'rgba(255,80,45,.34)'); g.addColorStop(1, 'rgba(255,60,40,0)'); // the bay's red light on the drop zone
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-w * 0.6, y0); ctx.lineTo(w * 0.6, y0); ctx.lineTo(w * 1.7, 0); ctx.lineTo(-w * 1.7, 0); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = go; }
  pl25Cell('ti-ship', i, 0, 0, 0);
  if (!P.shade) {
    P.fl = 0; const fk = 0.75 + 0.25 * Math.sin(G.t * 41 + d.x);
    for (const e of m.engines) pl25Lamp(a, e, '255,120,60', 26, 0.8 * fk); if (run) for (const e of m.jets) pl25Lamp(a, e, '255,150,80', 22, fk);
    if (Math.sin(G.t * 9) > 0) for (const e of m.lamps) pl25Lamp(a, e, '255,60,40', 10, 0.9);
  }
  pl25End(); if (P.shade) return;
  if (d.down && G.state === 'play') { ti25Smoke(s.x + rand(-26, 26), s.y + rand(-20, 20), z + 40, 13, 0.5); return; }
  if (d.hp < d.maxHp && d.t > 0.5 && d.t < (d.end || 1e9) + 1.5) { const f = Math.max(0, d.hp / d.maxHp), y = s.y + mc25Up(s.x, s.y, z + 74) - 40; ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(s.x - 32, y, 64, 6); ctx.fillStyle = f > 0.5 ? '#ffd34a' : '#ff5a48'; ctx.fillRect(s.x - 31, y + 1, 62 * f, 4); }
}
function drawTi25Ship(d) { pl25Hook(ti25Ship, d); }
function ti25ShipDown(d, s) { if (V25.on) TI25.wrecks.push({ x: s.x, y: s.y, a: Math.atan2(d.dy, d.dx) + s.spin, t0: G.t, w: G.world }); if (TI25.wrecks.length > 4) TI25.wrecks.shift(); }
function ti25ShipWreck(q) {
  const P = PL25, m = P.meta['ti-ship-dead'], age = G.t - q.t0, i = pl25Yaw(q.a, 16);
  pl25Begin(q.x, q.y, 0); pl25Fade(q, q.x, q.y, 60, 60); P.a *= clamp((TI25.WRECK_T - age) / 4, 0, 1); P.ga = clamp(1.1 - age / 30, 0, 1); pl25Cell('ti-ship-dead', i, 0, 0, 0); pl25End();
  if (!P.shade && G.state === 'play' && age < 30 && Math.random() < 0.16) { const c = Math.cos(q.a), n = Math.sin(q.a), S = m.smoke; ti25Smoke(q.x + S[0] * c - S[1] * n, q.y + S[0] * n + S[1] * c, S[2], 12, 0.5); }
}
function drawTi25ShipWreck(q) { pl25Hook(ti25ShipWreck, q); }

/* ---------- Levy rockets: pitched along their arc ---------- */
function ti25RocketZ(r) { return r.h + 34 * (1 - Math.min(1, r.t / r.flight)); } // out of the raised tubes, down to the mark
function ti25Rocket(r) {
  const m = PL25.meta['ti-rocket'], f = Math.min(1, r.t / r.flight), dx = r.tx - r.sx, dy = r.ty - r.sy, D = Math.hypot(dx, dy) || 1, an = Math.atan2(dy, dx);
  const pt = clamp(Math.atan2(140 * Math.PI * Math.cos(f * Math.PI) - 34, D) / Math.PI * 180, -75, 75), j = Math.round((pt + 75) / 25), z = ti25RocketZ(r), rad = m.pitches[j] / 180 * Math.PI, ya = pl25Yaw(an, 32) / 32 * TAU;
  if (PL25.shade) { ctx.fillStyle = 'rgba(0,0,0,.28)'; const x = r.x + z * PL25.sx, y = r.y + z * PL25.sy + mc25Up(r.x, r.y, 0); ctx.beginPath(); ctx.ellipse(x, y, 11, 5, an, 0, TAU); ctx.fill(); return; }
  pl25Begin(r.x, r.y, z - m.up); pl25Cell('ti-rocket', j * 32 + pl25Yaw(an, 32), 0, 0, 0); const b = m.tail; // tail flame
  pl25Lamp(ya, [b * Math.cos(rad), 0, m.up + b * Math.sin(rad)], '255,150,70', 17, 1); pl25Lamp(ya, [b * 1.8 * Math.cos(rad), 0, m.up + b * 1.8 * Math.sin(rad)], '255,90,40', 13, 0.8); pl25End();
}
function drawTi25Rocket(r) { pl25Hook(ti25Rocket, r); }

/* what flies or lies big, into the depth queue (09-render, before v25Flush): something z up covers what stands up to z * KY / KZ-ish in front of it */
function ti25Queue(vis) {
  if (!ti25On()) return; const ok = pl25Ok('ti-ship');
  if (ok) for (const d of G.machDrops) { const s = dropShip(d); if (vis(s.x, s.y - s.h, 260)) V25Q.add(v25Key(s.y + s.h * TI25.SHIP_Z * 0.9, 0), drawTi25Ship, d); }
  if (pl25Ok('ti-rocket')) for (const r of G.machRockets) if (vis(r.x, r.y - r.h * 0.7, 120)) V25Q.add(v25Key(r.y + r.h * 0.9, 0), drawTi25Rocket, r);
  if (TI25.wrecks.length && pl25Ok('ti-ship-dead')) { TI25.wrecks = TI25.wrecks.filter(q => q.w === G.world && G.t >= q.t0 && G.t - q.t0 < TI25.WRECK_T); for (const q of TI25.wrecks) if (vis(q.x, q.y, 160)) V25Q.add(v25Key(q.y + 10, 0), drawTi25ShipWreck, q); }
}
/* aim lasers from the real muzzles to the soldier's chest (instead of drawMachAir, which only handles the flat art) */
function ti25Air(vis) {
  if (!ti25On() || !pl25Ok('ti-ship', 'ti-rocket', 'ti-bailiff')) return false;
  const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const a of G.aliens) {
    if (a.hp <= 0 || a.state !== 1 || (a.type !== 'bailiff' && a.type !== 'assessor') || !vis(a.x, a.y, 600)) continue; const p = machAim(a), as = a.type === 'assessor';
    for (const sd of as ? [-1, 1] : [1]) { const m = ti25Muzzle(a, sd), D = Math.hypot(p.x - m.x, p.y - m.y), an = as ? a.ang : Math.atan2(p.y - m.y, p.x - m.x), L = as ? 640 : Math.min(640, D + 40), tx = m.x + Math.cos(an) * L, ty = m.y + Math.sin(an) * L;
      const z0 = groundZ(a.x, a.y) + m.z, zp = groundZ(p.x, p.y) + 30 + (p.z || 0), z1 = z0 + (zp - z0) * Math.min(1.1, L / Math.max(40, D)), al = 0.35 + 0.3 * Math.sin(G.t * 40);
      const x0 = m.x, y0 = m.y + v25Lift(z0), y1 = ty + v25Lift(z1), g = ctx.createLinearGradient(x0, y0, tx, y1); g.addColorStop(0, 'rgba(255,50,30,' + al + ')'); g.addColorStop(0.8, 'rgba(255,50,30,' + al * 0.8 + ')'); g.addColorStop(1, 'rgba(255,50,30,0)');
      ctx.strokeStyle = g; ctx.lineWidth = as ? 2.6 : 1.4; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(tx, y1); ctx.stroke(); }
  }
  ctx.globalCompositeOperation = go; ctx.lineCap = 'butt'; return true;
}

/* ---------- attacks: where a gun's muzzle is, and lights ---------- */
function ti25Muzzle(a, side) { // world x, y and height above the ground under the unit
  const U = TI25_U[a.type], o = TI25.MZ, m = PL25.meta[U && U.body], q = m && m.muzzle || [a.r * 1.5, 0, 30], k = U ? a.r / U.r0 : 1, c = Math.cos(a.ang), s = Math.sin(a.ang), y = q[1] * (side < 0 ? -1 : 1);
  o.x = a.x + (q[0] * c - y * s) * k; o.y = a.y + (q[0] * s + y * c) * k; o.z = q[2] * k + ti25Lift(a); return o;
}
/* a bolt leaves at the drawn muzzle (b.mz = how far above its real path it starts, gone after 170 units: pl25ShotAbs) with a flash */
function ti25Bolt(a, b, side) {
  if (!V25.on || !b || !PL25.ready) return; const m = ti25Muzzle(a, side), big = a.type === 'assessor'; b.mz = m.z - (G.world.h25 && b.az !== undefined ? b.az - groundZ(a.x, a.y) : V25.AIM_Z);
  if (g25On()) fx25Muzzle(m.x, m.y, m.z, a.ang, big, big ? '#ff9040' : '#ff5a3c', 'a');
}
function ti25Light(a, L, E) { // light thrown on the ground; the glow itself is in the atlases' g layer
  if (!ti25Has(a.type)) return false;
  if (a.type === 'assessor') L(a.x - Math.cos(a.ang) * a.r * 0.85, a.y - Math.sin(a.ang) * a.r * 0.85, 70, '255,130,50', 0.35);
  if (a.fireT > 0) { const m = ti25Muzzle(a, a.burstN % 2 ? 1 : -1); L(m.x, m.y, 90, '255,80,50', 0.5); }
  if (a.dropIn && a.emerge > 0) L(a.x, a.y, 80, '255,90,50', 0.4); if (a.stun > 0 && !blaDown(a)) L(a.x, a.y, 50, '120,200,255', 0.5); if (a.burn > 0) L(a.x, a.y, 60, '255,130,40', 0.4);
  return true;
}
function ti25AirLights(L, E, vis) {
  if (!ti25On() || !pl25Ok('ti-ship', 'ti-rocket')) return false;
  for (const d of G.machDrops) { if (d.spawned < d.n) L(d.x, d.y, 130, '255,50,30', 0.3 + 0.15 * Math.sin(G.t * 10)); const s = dropShip(d); if (vis(s.x, s.y, 200)) L(s.x, s.y, 170, '255,120,60', 0.3); }
  for (const r of G.machRockets) { L(r.x, r.y, 90, '255,140,60', 0.4); E(r.x, r.y + mc25Up(r.x, r.y, ti25RocketZ(r)), 14, '255,180,90', 1); L(r.tx, r.ty, 70, '255,40,20', 0.3); }
  for (const q of TI25.wrecks) if (q.w === G.world && G.t - q.t0 < 25) L(q.x, q.y, 130, '255,120,50', 0.4 * (1 - (G.t - q.t0) / 25) * (0.85 + 0.15 * Math.sin(G.t * 17)));
  return true;
}
pl25Shadows('drawTi25Unit', 'drawTi25Wreck', 'drawTi25Ship', 'drawTi25ShipWreck', 'drawTi25Rocket');
