/* The Diapason (Swarm boss): how it hunts and attacks, and its top-down look. Shared code is in 04i-colossi, phases and danger
   zones in 04i-bosskit, the 2.5D body in 09b-diapason25. */
/* ---------- the Diapason (worm) ---------- */
/* states: idle (asleep under its lair), hunt (a mound coming for you), tell (the mound swells, the lane shows), arc (bursts up and
   arcs across the lane), rear (rises out of a hole, mouth open, spits bile), recover (back under, moving off) */
const WORM_UP = { arc: 1, rear: 1, maw: 1, song: 1, slam: 1, down: 1 }; // the states in which it is above the ground (see wormPlace)
BOSS_ON.worm.phase = B => { if (coloSurfaced(B)) { B.state = 'recover'; B.stT = 1.5; B.trail.length = 0; } };
BOSS_ON.worm.stagger = (B, sec) => { // thrown out of the ground: it lies along the lane, open from end to end
  if (!coloSurfaced(B)) { B.ex = B.x; B.ey = B.y; B.ux = Math.cos(B.ang); B.uy = Math.sin(B.ang); }
  B.state = 'down'; B.fall = 1; B.s = B.d.lane * 0.36; B.stT = sec;
};
BOSS_ON.worm.recover = B => { B.state = 'recover'; B.stT = 2; B.x = B.ex; B.y = B.ey; B.trail.length = 0; };
function updateWorm(B, dt, p, alive) {
  if (B.state === 'down') { wormPlace(B); return; }
  const d = B.d, spd = G.diff ? G.diff.speed || 1 : 1;
  B.stT -= dt;
  const dx = p.x - B.x, dy = p.y - B.y, dist = Math.hypot(dx, dy) || 1;
  if (B.state === 'idle' || B.state === 'hunt' || B.state === 'recover') {
    let tx, ty, v;
    if (B.state === 'idle' || !alive) { const c = B.lair || B, an = B.t * 0.35; tx = c.x + Math.cos(an) * 140; ty = c.y + Math.sin(an) * 140; v = 60; }
    else if (B.state === 'recover') { tx = B.x - dx / dist * 200; ty = B.y - dy / dist * 200; v = d.dig * 0.6; }
    else { tx = p.x; ty = p.y; v = d.dig * spd; }
    const mx = tx - B.x, my = ty - B.y, ml = Math.hypot(mx, my) || 1;
    if (ml > 8) { B.ang += angDiff(B.ang, Math.atan2(my, mx)) * Math.min(1, dt * 2.5); B.x += Math.cos(B.ang) * v * dt; B.y += Math.sin(B.ang) * v * dt; }
    B.x = clamp(B.x, 60, G.world.W - 60); B.y = clamp(B.y, 60, G.world.H - 60);
    const lt = B.trail[0]; if (!lt || d2(lt.x, lt.y, B.x, B.y) > 34 * 34) { B.trail.unshift({ x: B.x, y: B.y }); if (B.trail.length > 6) B.trail.pop(); }
    if (B.awake && alive && dist < 1000) { G.shake = Math.max(G.shake, 2.5 * (1 - dist / 1000)); B.rumT = (B.rumT || 0) - dt; if (B.rumT <= 0) { B.rumT = 1.4; AU.play('rumble', 0, B.x, B.y); } }
    if (B.awake && Math.random() < dt * 8) coloDirt(B.x + rand(-20, 20), B.y + rand(-20, 20), 1, 60);
    if (B.state === 'recover' && B.stT <= 0) { B.state = 'hunt'; B.stT = rand(0.6, 1.4); }
    if (B.state === 'hunt' && alive && B.stT <= 0 && dist < 420 && !G.tut) wormStartAttack(B, p, dist);
    wormPlace(B);
    return;
  }
  if (B.state === 'tell') { // the mound slides to the burst point and swells
    B.x += (B.ex - B.x) * Math.min(1, dt * 6); B.y += (B.ey - B.y) * Math.min(1, dt * 6);
    if (Math.random() < dt * 30) coloDirt(B.ex + rand(-40, 40), B.ey + rand(-40, 40), 1, 120);
    G.shake = Math.max(G.shake, 3 + 4 * (1 - B.stT / B.tellMax) * clamp(1.2 - Math.hypot(p.x - B.ex, p.y - B.ey) / 700, 0, 1));
    if (B.stT <= 0) { // burst out
      B.state = B.mode; B.s = 0; B.hold = 3.6; B.spit = 0.9; B.dove = false;
      decal(B.ex, B.ey, 70, '', 4); coloDirt(B.ex, B.ey, 26, 300);
      coloSmash(B, B.ex, B.ey, 100, d.dmg, 'the Diapason');
      G.shake = Math.max(G.shake, 14); AU.play('bigboom', 0, B.ex, B.ey); AU.play('roar', 0, B.ex, B.ey); addLight(B.ex, B.ey, 300, '255,160,90', 0.3, 0.8);
    }
    wormPlace(B);
    return;
  }
  const L = d.lane, n = d.segs;
  if (B.state === 'arc') {
    B.s += d.arcSpd * spd * dt;
    if (!B.dove && B.s >= L) { B.dove = true; const ddx = B.ex + B.ux * L, ddy = B.ey + B.uy * L; decal(ddx, ddy, 60, '', 4); coloDirt(ddx, ddy, 18, 240); AU.play('boom', 0, ddx, ddy); }
    if (B.s - n * d.gap >= L) { B.state = 'recover'; B.stT = rand(2, 3); B.x = B.ex + B.ux * L; B.y = B.ey + B.uy * L; B.n++; B.trail.length = 0; }
  } else if (B.state === 'rear') {
    const top = L * 0.36;
    if (B.hold > 0) {
      B.s = Math.min(top, B.s + 520 * dt);
      if (B.s >= top) {
        B.hold -= dt; B.spit -= dt;
        if (B.spit <= 0 && alive) { B.spit = 1.15; const h = B.head; lobBile(h.x, h.y + 30, p.x + p.vx * 0.5, p.y + p.vy * 0.5); AU.play('screech', 0, h.x, h.y); }
      }
    } else {
      B.s -= 340 * dt;
      if (B.s <= 0) { B.state = 'recover'; B.stT = rand(1.5, 2.5); B.x = B.ex; B.y = B.ey; B.n++; B.trail.length = 0; }
    }
  }
  wormPlace(B);
  // the low parts of the body smash whatever they cross; dirt sprays where it goes in and out
  for (const a of B.parts) {
    if (a.under) continue;
    if (a.h < d.H * 0.45) coloSmash(B, a.gx, a.gy, a.r * 0.9, d.dmg * 0.75, 'the Diapason');
  }
  if (Math.random() < dt * 14) { const s0 = Math.random() < 0.5 ? 0 : L; if (B.parts.some(a => !a.under && Math.abs(a.s - s0) < d.gap * 1.5)) coloDirt(B.ex + B.ux * s0, B.ey + B.uy * s0, 2, 160); }
}
function wormStartAttack(B, p, dist) {
  const d = B.d, ux = (p.x - B.x) / dist, uy = (p.y - B.y) / dist;
  B.mode = B.n % 3 === 2 ? 'rear' : 'arc';
  if (B.mode === 'arc') { B.ex = p.x + p.vx * 0.35 - ux * 50; B.ey = p.y + p.vy * 0.35 - uy * 50; } // bursts up under you, then runs on along the lane
  else { B.ex = p.x - ux * 250; B.ey = p.y - uy * 250; } // rises a little way off, facing you
  B.ex = clamp(B.ex, 80, G.world.W - 80); B.ey = clamp(B.ey, 80, G.world.H - 80);
  B.ux = ux; B.uy = uy; B.ang = Math.atan2(uy, ux);
  B.state = 'tell'; B.tellMax = B.stT = d.tell * (G.diffIdx === 0 ? 1.25 : G.diffIdx === 3 ? 0.85 : 1);
  AU.play('rumble', 0, B.ex, B.ey);
}
/* parts follow the head along the lane; s < 0 or s > lane = under the ground */
const WORM_LIE = 860; // length of the body when it lies on the ground
function wormPlace(B) {
  const d = B.d, L = d.lane, surf = !!WORM_UP[B.state], lay = B.state === 'slam' || B.state === 'down' ? B.fall || 0 : 0;
  for (const a of B.parts) {
    const k = a.role === 'head' ? 0 : a.k;
    if (!surf) { const tr = B.trail[Math.min(B.trail.length - 1, k >> 1)] || B; a.x = a.gx = tr.x; a.y = a.gy = tr.y; a.h = 0; a.under = true; a.s = -1; continue; }
    const s = B.s - k * d.gap; a.s = s;
    if (B.state === 'maw') { a.gx = B.ex; a.gy = B.ey; a.ang = B.ang; a.under = s <= 0; a.h = Math.max(0, s); a.x = a.gx; a.y = a.gy - a.h; continue; } // straight up out of its hole
    if (lay > 0) { // falling (B.fall 0..1) or lying along the lane: the whole body is out, WORM_LIE long
      const f = (1 - k / (d.segs + 0.5)) * WORM_LIE, s1 = clamp(s, 0, L), h0 = s > 0 ? d.H * Math.sin(Math.PI * s1 / L) : 0;
      a.gx = B.ex + B.ux * lerp(s1, f, lay); a.gy = B.ey + B.uy * lerp(s1, f, lay); a.ang = B.ang; a.under = lay < 0.5 && s <= 0; a.h = lerp(h0, a.r * 0.5, lay); a.x = a.gx; a.y = a.gy - a.h; continue;
    }
    const sc = clamp(s, 0, L), gx = B.ex + B.ux * sc, gy = B.ey + B.uy * sc;
    a.gx = gx; a.gy = gy; a.ang = B.ang;
    if (s <= 0 || s >= L) { a.under = true; a.h = 0; a.x = gx; a.y = gy; continue; }
    a.under = false;
    a.h = d.H * Math.sin(Math.PI * s / L) * (B.state === 'rear' ? 1 + 0.06 * Math.sin(B.t * 3) : 1);
    a.x = gx; a.y = gy - a.h;
  }
}

/* ---------- drawing (top-down; the 2.5D worm is 09b-diapason25) ---------- */
function drawWormMound(B) {
  const pal = G.world.pal, dirt = pal.dirt || '#6e5232', rim = pal.rim || '#a88a5c', still = !B.awake;
  const sw = B.state === 'tell' ? 1 - clamp(B.stT / B.tellMax, 0, 1) : 0, R = 46 * (1 + sw * 0.45);
  ctx.save(); ctx.globalAlpha = still ? 0.45 : 1;
  for (let i = B.trail.length - 1; i >= 1; i--) { const t = B.trail[i], k = 1 - i / 7; ctx.fillStyle = 'rgba(30,20,10,' + (0.35 * k) + ')'; ctx.beginPath(); ctx.ellipse(t.x, t.y, 30 * k + 8, 22 * k + 6, B.ang, 0, TAU); ctx.fill(); }
  const bob = Math.sin(G.t * 12) * (still ? 0.5 : 2);
  coloShadow(B.x + 8, B.y + 8, R * 1.15, R * 0.85, 0.3);
  const g = ctx.createRadialGradient(B.x - R * 0.3, B.y - R * 0.35, 0, B.x, B.y, R);
  g.addColorStop(0, rim); g.addColorStop(0.55, dirt); g.addColorStop(1, 'rgba(30,20,10,.9)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(B.x + bob, B.y, R * 1.25, R * 0.95, B.ang, 0, TAU); ctx.fill();
  ctx.strokeStyle = sw > 0 ? 'rgba(255,140,50,' + (0.4 + 0.5 * sw) + ')' : 'rgba(30,18,8,.6)'; ctx.lineWidth = sw > 0 ? 3 : 1.6; ctx.beginPath();
  for (let k = 0; k < 7; k++) { const an = k * 0.9 + B.t * 0.2, l = R * (0.6 + 0.3 * (k % 2)); ctx.moveTo(B.x, B.y); ctx.lineTo(B.x + Math.cos(an) * l * 1.2, B.y + Math.sin(an) * l * 0.9); }
  ctx.stroke();
  ctx.restore();
}
function drawWorm(B) {
  const d = B.d, dead = B.dead, segs = [];
  for (const a of B.parts) if (dead ? a.s > 0 && a.s < d.lane : !a.under) segs.push(a);
  segs.sort((p, q) => (q.role === 'head' ? -1 : q.k) - (p.role === 'head' ? -1 : p.k)); // tail first, head on top
  const fa = dead ? Math.max(0.35, 1 - B.deadT / 3) : 1;
  for (const a of segs) {
    const x = a.x, y = a.y, R = a.r * (a.role === 'head' ? 1.05 : 1.08), fl = a.flash > 0 && !dead;
    if (a.role === 'head') { drawWormHead(B, a, R, fl, dead); continue; }
    const gl = dead ? 0 : coloGlow(B, a.k);
    ctx.save(); ctx.translate(x, y); ctx.rotate(B.ang);
    ctx.globalAlpha = fa;
    ctx.fillStyle = 'rgba(255,' + (120 + gl * 80 | 0) + ',40,' + (0.35 + gl * 0.6) + ')'; ctx.beginPath(); ctx.ellipse(-R * 0.55, 0, R * 0.5, R * 0.95, 0, 0, TAU); ctx.fill(); // the joint behind the plate
    const g = ctx.createRadialGradient(-R * 0.2, -R * 0.4, R * 0.1, 0, 0, R);
    g.addColorStop(0, fl ? '#fff' : '#9a6a44'); g.addColorStop(0.6, fl ? '#e8d0b0' : '#5e3a22'); g.addColorStop(1, '#22120a');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, R * 0.8, R, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(15,8,4,.8)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(200,160,110,.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, 0, R * 0.55, R * 0.75, 0, -2.2, -0.9); ctx.stroke(); // plate sheen
    ctx.fillStyle = '#2a160a'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(R * 0.1, s * R * 0.8); ctx.lineTo(-R * 0.2, s * R * 1.25); ctx.lineTo(-R * 0.35, s * R * 0.8); ctx.fill(); } // spines
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
function drawWormHead(B, a, R, fl, dead) {
  const open = B.state === 'rear' ? 1 : 0.55 + 0.25 * Math.sin(B.t * 8);
  ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(B.ang); if (dead) ctx.globalAlpha = Math.max(0.35, 1 - B.deadT / 3);
  ctx.fillStyle = '#2a160a'; // four mandibles spread round the maw
  for (let k = 0; k < 4; k++) { const an = (k - 1.5) * 0.55 * (0.7 + open * 0.6); ctx.save(); ctx.rotate(an); ctx.beginPath(); ctx.moveTo(R * 0.5, -R * 0.22); ctx.quadraticCurveTo(R * 1.5, -R * 0.35, R * 1.75, 0); ctx.quadraticCurveTo(R * 1.3, R * 0.08, R * 0.5, R * 0.22); ctx.fill(); ctx.restore(); }
  const g = ctx.createRadialGradient(-R * 0.3, -R * 0.4, R * 0.1, 0, 0, R * 1.1);
  g.addColorStop(0, fl ? '#fff' : '#a87048'); g.addColorStop(0.6, fl ? '#e8d0b0' : '#5a3620'); g.addColorStop(1, '#1e1008');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, R * 1.0, R * 1.1, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(15,8,4,.85)'; ctx.lineWidth = 2.5; ctx.stroke();
  if (!dead) { // the glowing maw: the weak point
    const mg = ctx.createRadialGradient(R * 0.45, 0, 0, R * 0.45, 0, R * 0.65 * (0.7 + open * 0.5));
    mg.addColorStop(0, '#fff2c0'); mg.addColorStop(0.4, '#ffb040'); mg.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(R * 0.45, 0, R * 0.65 * (0.7 + open * 0.5), 0, TAU); ctx.fill();
    ctx.fillStyle = '#1a0a04'; for (let k = 0; k < 8; k++) { const an = k / 8 * TAU; ctx.beginPath(); ctx.moveTo(R * 0.45 + Math.cos(an) * R * 0.42 * (0.7 + open * 0.5), Math.sin(an) * R * 0.42 * (0.7 + open * 0.5)); ctx.lineTo(R * 0.45 + Math.cos(an + 0.2) * R * 0.2, Math.sin(an + 0.2) * R * 0.2); ctx.lineTo(R * 0.45 + Math.cos(an - 0.2) * R * 0.2, Math.sin(an - 0.2) * R * 0.2); ctx.fill(); } // teeth ring
  }
  ctx.fillStyle = 'rgba(210,170,120,.4)'; ctx.beginPath(); ctx.ellipse(-R * 0.35, -R * 0.5, R * 0.35, R * 0.18, -0.4, 0, TAU); ctx.fill();
  ctx.restore();
}
