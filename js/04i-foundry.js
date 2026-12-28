/* The Escheat (Tithe boss): how it walks and attacks, and its top-down look. Shared code is in 04i-colossi, phases and danger
   zones in 04i-bosskit, the 2.5D body in 09b-escheat25. */
/* ---------- the Escheat (walking factory) ---------- */
function foundryFootHome(B, i) {
  const sx = i < 2 ? 1 : -1, sy = i % 2 ? 1 : -1, ca = Math.cos(B.ang), sa = Math.sin(B.ang), lx = sx * 58, ly = sy * 74;
  return { x: B.x + ca * lx - sa * ly, y: B.y + sa * lx + ca * ly };
}
BOSS_ON.foundry.stagger = (B, sec) => { B.open = 0; B.tell = 0; B.burst = 0; B.kneel = sec; }; // down on its knees
BOSS_ON.foundry.recover = B => { B.kneel = 0; };
function updateFoundry(B, dt, p, alive) {
  if (B.stag > 0) { foundryPlace(B); return; } // on its knees: nothing works
  const d = B.d, w = G.world, dx = p.x - B.x, dy = p.y - B.y, dist = Math.hypot(dx, dy) || 1, spd = G.diff ? G.diff.speed || 1 : 1;
  // walking: patrols round its lair until it wakes, then closes in and stands its ground at ~260
  let tx, ty, v = d.speed * spd;
  if (!B.awake || !alive) { const c = B.lair || B, an = B.wp + B.t * 0.08; tx = c.x + Math.cos(an) * 380; ty = c.y + Math.sin(an) * 380; v *= 0.6; }
  else { tx = p.x; ty = p.y; if (dist < 260) v = 0; }
  if (B.open > 0) v = 0; // stands still while it unloads
  const want = Math.atan2(ty - B.y, tx - B.x);
  B.ang += clamp(angDiff(B.ang, want), -d.turn * dt, d.turn * dt);
  const facing = Math.abs(angDiff(B.ang, want)) < 0.9;
  if (v > 0 && facing) { B.x += Math.cos(B.ang) * v * dt; B.y += Math.sin(B.ang) * v * dt; }
  B.x = clamp(B.x, 120, w.W - 120); B.y = clamp(B.y, 120, w.H - 120);
  // legs: diagonal pairs step in turn when the foot falls behind its home spot
  for (let i = 0; i < 4; i++) {
    const f = B.feet[i], h = foundryFootHome(B, i);
    if (f.t > 0) {
      f.t = Math.min(1, f.t + dt / 0.42); const e = f.t * f.t * (3 - 2 * f.t);
      f.x = f.fx + (f.tx - f.fx) * e; f.y = f.fy + (f.ty - f.fy) * e;
      if (f.t >= 1) { f.t = 0; f.x = f.tx; f.y = f.ty; foundryStep(B, f); }
    } else {
      const other = B.feet[3 - i];
      if (d2(f.x, f.y, h.x, h.y) > 40 * 40 && !(other && other.t > 0) && !B.feet.some((g, j) => j !== i && j !== 3 - i && g.t > 0)) {
        f.fx = f.x; f.fy = f.y; f.tx = h.x + Math.cos(B.ang) * 26; f.ty = h.y + Math.sin(B.ang) * 26; f.t = 0.001;
      }
    }
    B.lift[i] = f.t > 0 ? Math.sin(f.t * Math.PI) : 0;
  }
  // solid hull: pushes the soldier (or his rover) out
  const o = p.car || p;
  if (!p.dead && p.jumpT <= 0) { const rr = d.r + (p.car ? 18 : p.r), ex = o.x - B.x, ey = o.y - B.y, e2 = ex * ex + ey * ey; if (e2 < rr * rr) { const l = Math.sqrt(e2) || 1; o.x = B.x + ex / l * rr; o.y = B.y + ey / l * rr; if (p.car) { p.x = o.x; p.y = o.y; } } }
  if (!B.awake) { foundryPlace(B); return; }
  // chin gun: turns on its own and fires 5-bolt bursts
  if (!B.gunDead && alive) {
    const gx = B.x + Math.cos(B.ang) * 72, gy = B.y + Math.sin(B.ang) * 72, ga = Math.atan2(p.y - gy, p.x - gx);
    B.gunA += clamp(angDiff(B.gunA, ga), -1.3 * dt, 1.3 * dt);
    if (Math.abs(angDiff(B.gunA, B.ang)) > 1.2) B.gunA = B.ang + Math.sign(angDiff(B.ang, B.gunA)) * 1.2; // traverse limit
    B.gunT -= dt;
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
    if (B.open <= 0) B.dropT = d.gap * (G.diff ? G.diff.wave : 1) * rand(0.9, 1.15);
  } else if (B.dropT <= 0 && alive && dist < 1100) {
    let mine = 0; for (const a of G.aliens) if (a.esc === B && a.hp > 0) mine++;
    if (mine < 9) { B.tell = 1.3; AU.play('dropalarm', 0, B.x, B.y); } else B.dropT = 4;
  }
  foundryPlace(B);
}
function foundryStep(B, f) { // a foot comes down
  const p = G.player, pd = Math.hypot(p.x - f.x, p.y - f.y);
  AU.play('mstep', 2.2, f.x, f.y); decal(f.x, f.y, 18, '', 4);
  if (pd < 700) G.shake = Math.max(G.shake, 4 * (1 - pd / 700));
  coloDirt(f.x, f.y, 4, 90);
  if (B.awake) coloSmash(B, f.x, f.y, 26, B.d.dmg, 'an Escheat foot');
}
function foundryPlace(B) {
  const ca = Math.cos(B.ang), sa = Math.sin(B.ang);
  B.body.x = B.x; B.body.y = B.y; B.body.ang = B.ang;
  for (let i = 0; i < 4; i++) { const L = B.legs[i], f = B.feet[i], h = foundryFootHome(B, i); L.x = (f.x * 2 + (h.x + B.x) / 2) / 3; L.y = (f.y * 2 + (h.y + B.y) / 2) / 3; L.ang = B.ang; }
  if (B.gun.hp > 0) { B.gun.x = B.x + ca * 72; B.gun.y = B.y + sa * 72; B.gun.ang = B.gunA; }
}

/* ---------- drawing (top-down; the 2.5D factory is 09b-escheat25) ---------- */
function drawFoundry(B, wreck) {
  const ca = Math.cos(B.ang), sa = Math.sin(B.ang), lift = 22, fl = B.flash > 0 && !wreck;
  // legs: hip on the hull, knee bent outward, foot on the ground (raised feet lift off)
  for (let i = 0; i < 4; i++) {
    const f = B.feet[i], sx = i < 2 ? 1 : -1, sy = i % 2 ? 1 : -1, hx = B.x + ca * sx * 30 - sa * sy * 34, hy = B.y + sa * sx * 30 + ca * sy * 34 - lift;
    const up = (B.lift[i] || 0) * 16, fx = f.x, fy = f.y - up, kx = (hx + fx) / 2 - sa * sy * 22 + ca * sx * 8, ky = (hy + fy) / 2 + ca * sy * 22 + sa * sx * 8 - 26;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1c2026'; ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
    ctx.strokeStyle = wreck ? '#3a3e44' : B.legs[i].flash > 0 ? '#fff' : '#5c646d'; ctx.lineWidth = 10; ctx.stroke();
    ctx.fillStyle = '#2a3036'; ctx.beginPath(); ctx.arc(kx, ky, 8, 0, TAU); ctx.fill(); ctx.fillStyle = '#8a949e'; ctx.beginPath(); ctx.arc(kx, ky, 4, 0, TAU); ctx.fill();
    ctx.fillStyle = '#20252b'; ctx.beginPath(); ctx.ellipse(fx, fy, 13, 9, B.ang, 0, TAU); ctx.fill();
  }
  ctx.lineCap = 'butt';
  ctx.save(); ctx.translate(B.x, B.y - lift); ctx.rotate(B.ang);
  // hull: a long armoured octagon with hazard bands, vents, the rear core and the belly hatch
  const H = [62, -30, 70, -12, 70, 12, 62, 30, -50, 40, -66, 22, -66, -22, -50, -40];
  ctx.beginPath(); ctx.moveTo(H[0], H[1]); for (let i = 2; i < H.length; i += 2) ctx.lineTo(H[i], H[i + 1]); ctx.closePath();
  const g = ctx.createLinearGradient(-60, -40, 60, 40); g.addColorStop(0, fl ? '#fff' : wreck ? '#3e4247' : '#8a939c'); g.addColorStop(1, fl ? '#ccc' : wreck ? '#22252a' : '#3a4048');
  ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#14171b'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = wreck ? '#2c2f33' : '#4a5058'; ctx.fillRect(-40, -30, 70, 60); ctx.strokeStyle = 'rgba(10,12,14,.6)'; ctx.lineWidth = 1.5; ctx.strokeRect(-40, -30, 70, 60);
  ctx.strokeStyle = 'rgba(10,12,14,.5)'; ctx.beginPath(); for (let k = -30; k <= 30; k += 12) { ctx.moveTo(-40, k); ctx.lineTo(30, k); } ctx.stroke(); // plate seams
  if (!wreck) { ctx.fillStyle = '#c9a227'; for (const s of [-1, 1]) { for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(40 + k * 7, s * 30); ctx.lineTo(44 + k * 7, s * 30); ctx.lineTo(40 + k * 7, s * 38); ctx.lineTo(36 + k * 7, s * 38); ctx.fill(); } } }
  // belly hatch: glows red and splits open while it unloads
  const op = B.open > 0 ? Math.min(1, (3 - B.open) * 4, B.open * 3) : 0, tl = B.tell > 0 ? 0.5 + 0.5 * Math.sin(G.t * 20) : 0;
  ctx.fillStyle = '#1a1d21'; ctx.fillRect(-26, -16, 40, 32);
  if (op > 0 || tl > 0) { const bg = ctx.createRadialGradient(-6, 0, 2, -6, 0, 26); bg.addColorStop(0, 'rgba(255,220,180,' + (0.5 + op * 0.5) + ')'); bg.addColorStop(0.5, 'rgba(255,80,50,' + (0.4 + op * 0.4 + tl * 0.3) + ')'); bg.addColorStop(1, 'rgba(255,60,40,0)'); ctx.fillStyle = bg; ctx.fillRect(-26, -16, 40, 32); }
  ctx.fillStyle = '#4a5058'; ctx.fillRect(-26, -16, 40, 16 * (1 - op)); ctx.fillRect(-26, 16 - 16 * (1 - op), 40, 16 * (1 - op)); // hatch doors
  // rear core behind grilles
  if (!wreck) { const cp = 0.7 + 0.3 * Math.sin(G.t * 5); const cg = ctx.createRadialGradient(-62, 0, 1, -62, 0, 18); cg.addColorStop(0, '#fff2c0'); cg.addColorStop(0.5, 'rgba(255,150,50,' + cp + ')'); cg.addColorStop(1, 'rgba(255,90,30,0)'); ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(-62, 0, 18, 0, TAU); ctx.fill(); }
  ctx.strokeStyle = '#14171b'; ctx.lineWidth = 2; ctx.beginPath(); for (let k = -12; k <= 12; k += 6) { ctx.moveTo(-70, k); ctx.lineTo(-56, k); } ctx.stroke();
  // sensor eyes
  ctx.fillStyle = wreck ? '#331410' : '#ff4a3a'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(56, s * 16, 3.5, 0, TAU); ctx.fill(); }
  ctx.restore();
  // chin gun (or its stump)
  const gx = B.x + ca * 72, gy = B.y + sa * 72 - lift + 6;
  ctx.save(); ctx.translate(gx, gy); ctx.rotate(B.gunDead || wreck ? B.ang : B.gunA);
  if (B.gunDead || wreck) { ctx.fillStyle = '#22262b'; ctx.fillRect(-9, -9, 14, 18); if (!wreck && Math.random() < 0.3) { const q = part(gx, gy, rand(-10, 10), -rand(20, 40), rand(1, 1.6), rand(5, 8), 'rgba(40,36,34,.5)', 0.97, 10); q.kind = 3; } }
  else {
    ctx.fillStyle = B.gun.flash > 0 ? '#fff' : '#5c646d'; ctx.fillRect(-10, -11, 20, 22); ctx.strokeStyle = '#14171b'; ctx.lineWidth = 2; ctx.strokeRect(-10, -11, 20, 22);
    ctx.fillStyle = '#20252b'; ctx.fillRect(8, -7, 22, 4); ctx.fillRect(8, 3, 22, 4);
    if (B.burst > 0) { ctx.fillStyle = 'rgba(255,140,80,.9)'; ctx.beginPath(); ctx.arc(32, B.burst % 2 ? -5 : 5, 5, 0, TAU); ctx.fill(); }
  }
  ctx.restore();
  if (wreck && Math.random() < 0.15 && fxOn()) { const q = part(B.x + rand(-30, 30), B.y - 20 + rand(-20, 20), rand(-10, 10), -rand(25, 50), rand(2, 3.5), rand(8, 12), 'rgba(40,36,34,.5)', 0.97, 14); q.kind = 3; }
}
