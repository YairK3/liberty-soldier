/* ===================== how a boss's danger zones look and land (04i-bosskit BOSS_Z), in both views =====================
   One look for every boss, the danger of 09a-clean: ground about to be hit is a soft red fill of the zone's true shape, stronger as the hit
   comes closer. No outline, no words. What isn't filled is safe.
     disc, lane, cone   filled while it is announced, and as long as it stays deadly (hold)
     wave               a pool where it starts, then a soft band rolling outward: dive (C) or jump through it
   drawBossZones(): screen space after the lighting (from coloMarks). On level ground the shapes are 09a's own glows; over a slope or a step
   (2.5D maps with heights) mkFill follows the ground.
   bossMarksTick(dt): once per step before the zones move (from updateBossZones): warning sounds, and dirt, cracks, sparks and light when one goes off.
     zone options for it: col (embers, cracks and light), fx 'dirt' | 'spark' | 'fire' | 'light' | false (default: by its boss), scar false (no mark left), snd false (silent). */
const MK = { rnd: mulberry32(90210), H: false, cracks: [], col: Object.create(null), t: 0 };
function mkX(x) { return w2sx(x); }
function mkY(x, y) { return w2sy(y, MK.H ? mkZ(x, y) : 0); }
/* the ground's height, softened on a coarse grid, so a shape runs over a cliff edge as a ramp and not as a spike; filled where it is needed, forgotten every 2 s (craters) */
const MKG = 32, MKH = { w: null, nx: 0, ny: 0, z: null, t: 0 };
function mkGridFresh() {
  const w = G.world; if (MKH.w === w && G.t >= MKH.t && G.t < MKH.t + 2) return;
  if (MKH.w !== w) { MKH.w = w; MKH.nx = Math.ceil(w.W / MKG) + 2; MKH.ny = Math.ceil(w.H / MKG) + 2; MKH.z = new Float32Array(MKH.nx * MKH.ny); } MKH.z.fill(NaN); MKH.t = G.t;
}
function mkNode(i, j) { const k = j * MKH.nx + i, v = MKH.z[k]; if (v === v) return v; const x = i * MKG, y = j * MKG, d = MKG * 0.45; return (MKH.z[k] = (groundZ(x, y) * 2 + groundZ(x - d, y) + groundZ(x + d, y) + groundZ(x, y - d) + groundZ(x, y + d)) / 6); }
function mkZ(x, y) {
  const u = x / MKG, v = y / MKG, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= MKH.nx - 1 || j >= MKH.ny - 1) return groundZ(x, y);
  const a = u - i, b = v - j; return (mkNode(i, j) * (1 - a) + mkNode(i + 1, j) * a) * (1 - b) + (mkNode(i, j + 1) * (1 - a) + mkNode(i + 1, j + 1) * a) * b;
}
function mkCol(c, w) { // 'r,g,b' mixed with white by w (cached)
  const k = c + '|' + w; let v = MK.col[k];
  if (!v) v = MK.col[k] = c.split(',').map(n => Math.round(+n + (255 - n) * w)).join(',');
  return v;
}
function mkRandom(fn) { const r = Math.random; Math.random = MK.rnd; try { fn(); } finally { Math.random = r; } } // looks only: never moves the game's own random stream

/* ---------- paths (screen space) ---------- */
function mkRing(x, y, r, a0, a1) { // an arc on the ground; no angles = the whole ring, closed
  const full = a0 == null; if (full) { a0 = 0; a1 = TAU; }
  if (!MK.H) { const sx = mkX(x), sy = mkY(x, y), R = Math.max(0, r) * SCALE; ctx.moveTo(sx + Math.cos(a0) * R, sy + Math.sin(a0) * R * V25.KY); groundArc(ctx, sx, sy, R, a0, a1, a1 < a0); if (full) ctx.closePath(); return; }
  const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) * clamp(r / 22, 3, 14)));
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (i) ctx.lineTo(mkX(px), mkY(px, py)); else ctx.moveTo(mkX(px), mkY(px, py)); }
  if (full) ctx.closePath();
}
function mkTo(x0, y0, x1, y1, move) { // a straight line on the ground
  const n = MK.H ? Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 36)) : 1;
  if (move) ctx.moveTo(mkX(x0), mkY(x0, y0));
  for (let i = 1; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; ctx.lineTo(mkX(x), mkY(x, y)); }
}
function mkShape(z, k) { // the zone's outline at k (0..1) of its size
  if (z.k === 'lane') {
    const c = Math.cos(z.ang), s = Math.sin(z.ang), h = z.w / 2 * k, x1 = z.x + c * z.len, y1 = z.y + s * z.len;
    mkTo(z.x - s * h, z.y + c * h, x1 - s * h, y1 + c * h, true); mkTo(x1 - s * h, y1 + c * h, x1 + s * h, y1 - c * h); mkTo(x1 + s * h, y1 - c * h, z.x + s * h, z.y - c * h); ctx.closePath();
  } else if (z.k === 'cone') {
    const h = z.half * (1 - (1 - k) * 0.7), a0 = z.ang - h, a1 = z.ang + h, r = z.r * k, n = Math.max(6, Math.ceil(z.half * 2 * clamp(r / 22, 3, 14)));
    ctx.moveTo(mkX(z.x), mkY(z.x, z.y)); mkTo(z.x, z.y, z.x + Math.cos(a0) * r, z.y + Math.sin(a0) * r);
    for (let i = 1; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, px = z.x + Math.cos(a) * r, py = z.y + Math.sin(a) * r; ctx.lineTo(mkX(px), mkY(px, py)); }
    mkTo(z.x + Math.cos(a1) * r, z.y + Math.sin(a1) * r, z.x, z.y); ctx.closePath();
  } else mkRing(z.x, z.y, z.r * k);
}

/* ---------- the fills ---------- */
function mkSlope(x, y, r) { // does the ground rise or fall under it?
  if (!MK.H) return false; const z = groundZ(x, y); for (let i = 0; i < 16; i++) { const a = i * TAU / 16, d = i % 2 ? r : r * 0.5; if (Math.abs(groundZ(x + Math.cos(a) * d, y + Math.sin(a) * d) - z) > 6) return true; } return false;
}
function mkFill(z, a) { // one soft shape, a = strength
  const c = z.k === 'lane' ? z.len / 2 : 0, flat = !mkSlope(z.x + Math.cos(z.ang) * c, z.y + Math.sin(z.ang) * c, c || z.r);
  if (flat && z.k === 'disc') return groundGlow(z.x, z.y, z.r, DANGER_RGB, a, true);
  if (flat && z.k === 'lane') return groundLane(z.x, z.y, z.ang, z.len, z.w / 2, DANGER_RGB, a, true);
  ctx.fillStyle = 'rgba(' + DANGER_RGB + ',' + (1 - Math.pow(1 - a, 0.2)).toFixed(3) + ')'; for (let i = 0; i < 5; i++) { ctx.beginPath(); mkShape(z, 1 - i * 0.04); ctx.fill(); } // five thin coats, each a little smaller: no edge
}
function mkWave(z) { // the band that hits, soft to both sides
  const R = z.R, w = z.band * 0.9, a = 0.55 * clamp((z.r1 - R) / 70, 0, 1) * clamp((R - z.r0) / 20 + 0.4, 0, 1); if (a <= 0.01) return;
  if (mkSlope(z.x, z.y, R)) { ctx.fillStyle = 'rgba(' + DANGER_RGB + ',' + (a / 7).toFixed(3) + ')'; for (let i = 1; i <= 7; i++) { ctx.beginPath(); mkRing(z.x, z.y, R + w * i / 7); mkRing(z.x, z.y, Math.max(1, R - w * i / 7)); ctx.fill('evenodd'); } return; }
  const S = SCALE, r1 = (R + w) * S, r0 = Math.max(0, R - w) * S; ctx.save(); ctx.translate(w2sx(z.x), w2sy(z.y, groundZ(z.x, z.y))); ctx.scale(1, V25.KY);
  const g = ctx.createRadialGradient(0, 0, r0, 0, 0, r1); for (const [o, k] of [[0, 0], [0.3, 0.7], [0.5, 1], [0.7, 0.7], [1, 0]]) g.addColorStop(o, 'rgba(' + DANGER_RGB + ',' + (a * k).toFixed(3) + ')'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r1, 0, TAU); ctx.fill(); ctx.restore();
}
const MKEARTH = { pal: null, c: '' };
function mkEarth() { // the planet's own ground, lit
  const pal = G.world.pal; if (MKEARTH.pal !== pal) { MKEARTH.pal = pal; const v = parseInt((pal.deco === 'frost' ? pal.rockTop : pal.rim || '#7c5a3e').slice(1), 16), k = pal.deco === 'frost' ? 1.25 : 1.1; MKEARTH.c = [16, 8, 0].map(s => Math.min(255, Math.round((v >> s & 255) * k))).join(','); } return MKEARTH.c;
}

/* ---------- all of it ---------- */
function mkOn(z, pad) { // on screen?
  const X = mkX(z.x), Y = mkY(z.x, z.y), r = ((z.k === 'lane' ? z.len + z.w : z.k === 'wave' ? Math.max(z.R, z.r0) + z.band * 2 : z.r) + (pad || 40)) * SCALE;
  return X > -r && Y > -r - (V25.on ? 60 : 0) && X < VW + r && Y < VH + r + (MK.H ? 200 : 0);
}
function mkWaveBare(z) { return !BOSS_Z.some(q => q !== z && q.k !== 'wave' && q.own === z.own && q.t < q.tell && bossZoneIn(q, z.x, z.y, 0)); } // its start isn't under another mark of the same attack
function drawBossZones() {
  MK.H = V25.on && !!G.world.h25; if (MK.H) mkGridFresh(); mkDrawCracks();
  for (const z of BOSS_Z) {
    if (!mkOn(z)) continue; const live = z.t >= z.tell, k = clamp(z.t / Math.max(0.01, z.tell), 0, 1);
    if (z.k === 'wave') { if (live) mkWave(z); else if (mkWaveBare(z)) dangerSpot(z.x, z.y, z.r0, k, true); }
    else if (!live) mkFill(z, dangerK(k)); else if (z.hold > 0) mkFill(z, dangerK(1) * clamp((z.tell + z.hold - z.t) / 0.2, 0, 1));
  }
}
/* the Diapason's arc (from coloMarks): the lane between its burst and the spot where it comes down, which are zones of their own */
function drawBossTells(B) {
  if (B.kind !== 'worm' || B.mode !== 'arc' || !(B.state === 'tell' || (B.state === 'arc' && B.s < B.d.gap * 2))) return;
  dangerLane(B.ex + B.ux * 60, B.ey + B.uy * 60, Math.atan2(B.uy, B.ux), B.d.lane - 110, B.d.segR + 13, B.state === 'tell' ? 1 - clamp(B.stT / B.tellMax, 0, 1) : 1, true);
}

/* ---------- going off: sound, dirt, cracks, sparks, light ---------- */
function bossMarksTick(dt) {
  if (G.t < MK.t) MK.cracks.length = 0; // a new mission
  MK.t = G.t;
  for (let i = MK.cracks.length - 1; i >= 0; i--) { const k = MK.cracks[i]; k.t += dt; if (k.t > k.life) MK.cracks.splice(i, 1); }
  for (const z of BOSS_Z) {
    if (z.own && z.own.dead) continue;
    if (!z.said) { z.said = true; if (z.snd !== false && z.tell > 0.3) { const p = G.player; AU.play('bosswarn', z.tell, (z.x + p.x) / 2, (z.y + p.y) / 2); } } // heard from between it and you
    const t = z.t + dt;
    if (!z.done && t >= z.tell) { if (z.k === 'wave' && z.snd !== false) AU.play('bosswave', 0, z.x, z.y); bossZoneFx(z); }
    else if (z.done && z.k === 'wave') { z.dT = (z.dT || 0) - dt; if (z.dT <= 0) { z.dT = 0.07; mkRandom(() => mkWaveDirt(z)); } }
    else if (z.done && z.hold > 0 && mkFx(z) === 'fire') { z.dT = (z.dT || 0) - dt; if (z.dT <= 0) { z.dT = 0.12; mkRandom(() => { const q = mkPick(z); mkEmber(q[0], q[1], z.col); }); } }
  }
}
function mkFx(z) { if (z.fx != null) return z.fx; const k = z.own ? z.own.kind : '', c = z.col.split(','); return +c[2] > +c[0] ? 'light' : z.hold > 0 && k !== 'worm' ? 'fire' : k === 'foundry' || k === 'marshal' ? 'spark' : 'dirt'; }
function mkPick(z) { // a random spot in a zone
  const o = MK.pt || (MK.pt = [0, 0]), u = Math.random(), v = Math.random();
  if (z.k === 'lane') { const d = u * z.len, s = (v - 0.5) * z.w; o[0] = z.x + Math.cos(z.ang) * d - Math.sin(z.ang) * s; o[1] = z.y + Math.sin(z.ang) * d + Math.cos(z.ang) * s; }
  else { const a = z.k === 'cone' ? z.ang + (v * 2 - 1) * z.half : v * TAU, r = Math.sqrt(u) * (z.k === 'wave' ? z.r0 : z.r); o[0] = z.x + Math.cos(a) * r; o[1] = z.y + Math.sin(a) * r; }
  return o;
}
function mkDust(x, y, vx, vy, s, life) { // a puff of the planet's own ground
  if (V25.on && fx25On()) { const q = fx25Dust(x, y, s * 0.7, s * 2.4, life, 0.42); q.vx = vx; q.vy = vy; return; }
  const q = part(x, y, vx, vy, life, s * 0.55, 'rgba(' + mkEarth() + ',.4)', 0.92, s * 0.9); q.kind = 3; q.ang = Math.random() * TAU;
}
function mkChunk(x, y, sp, hot) { const a = Math.random() * TAU, q = part(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.8, 1.4), rand(1.8, 3.4), hot || G.world.pal.pebble || '#3a3028', 0.985); q.kind = 1; q.h = 3; q.vh = rand(150, 380); }
function mkSpark(x, y, a, sp) { const q = part(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.25, 0.6), rand(1.6, 2.6), MK.rnd() < 0.4 ? '#fff0c0' : '#ffc060', 0.92); q.kind = 5; }
function mkEmber(x, y, col) { const q = part(x, y, rand(-20, 20), rand(-60, -20), rand(0.7, 1.4), rand(1, 2), 'rgb(' + mkCol(col, 0.25) + ')', 0.95); q.kind = 7; }
function mkWaveDirt(z) { // thrown up along the ridge as it runs
  const n = fxOn() ? 5 : 2, k = mkFx(z); if (!mkOn(z)) return;
  for (let i = 0; i < n; i++) { const a = Math.random() * TAU, c = Math.cos(a), s = Math.sin(a), x = z.x + c * z.R, y = z.y + s * z.R; if (i % 2) mkDust(x, y, c * z.spd * 0.35, s * z.spd * 0.35, rand(12, 20), rand(0.5, 0.9)); else if (k === 'spark') mkSpark(x, y, a + rand(-0.5, 0.5), rand(200, 380)); else if (k === 'light') mkEmber(x, y, z.col); else mkChunk(x, y, rand(20, 90)); }
}
function bossZoneFx(z) { mkRandom(() => mkGoesOff(z)); }
function mkGoesOff(z) {
  const k = mkFx(z); if (!k || z.k === 'wave' && z.fx === false) return;
  const hi = fxOn(), r = z.k === 'wave' ? Math.max(40, z.r0) : z.k === 'lane' ? z.w : z.r, vis = mkOn(z, 200); if (!vis) return;
  const big = z.k === 'lane' ? z.len * z.w / 9000 : r / 60, m = clamp(big, 0.6, 3) * (hi ? 1 : 0.45), cx = z.k === 'lane' ? z.x + Math.cos(z.ang) * z.len / 2 : z.k === 'cone' ? z.x + Math.cos(z.ang) * r * 0.5 : z.x, cy = z.k === 'lane' ? z.y + Math.sin(z.ang) * z.len / 2 : z.k === 'cone' ? z.y + Math.sin(z.ang) * r * 0.5 : z.y;
  for (let i = 0; i < 7 * m; i++) { const q = mkPick(z), x = q[0], y = q[1], a = z.k === 'lane' ? z.ang + (Math.random() < 0.5 ? 1 : -1) * 1.57 : Math.atan2(y - z.y, x - z.x), v = rand(50, 150); mkDust(x, y, Math.cos(a) * v, Math.sin(a) * v, rand(14, 24), rand(0.7, 1.3)); }
  if (k === 'dirt' || k === 'spark') for (let i = 0; i < 7 * m; i++) { const q = mkPick(z); mkChunk(q[0], q[1], rand(30, 170)); }
  if (k === 'spark') for (let i = 0; i < 12 * m; i++) { const q = mkPick(z); mkSpark(q[0], q[1], Math.random() * TAU, rand(160, 460)); }
  if (k === 'fire' || k === 'light') for (let i = 0; i < 9 * m; i++) { const q = mkPick(z); mkEmber(q[0], q[1], z.col); }
  addLight(cx, cy, Math.min(420, 120 + r * 1.6), mkCol(z.col, 0.2), 0.35, 0.7, false, 0.35);
  if (k !== 'light') mkCrack(z, r);
  if (z.scar !== false && k !== 'light') { if (z.k === 'lane') for (let d = z.w * 0.5, i = 0; d < z.len && i < 7; d += Math.max(z.w * 0.9, z.len / 7), i++) decal(z.x + Math.cos(z.ang) * d, z.y + Math.sin(z.ang) * d, z.w * 0.55, '', 2); else if (z.k !== 'cone') decal(z.x, z.y, r * 0.7, '', k === 'dirt' && r > 40 ? 4 : 2); }
}
function mkCrack(z, r) { // glowing splits in the ground that cool in a second or so; L = closed outlines, wide at the root and thin at the tip
  if (V25.on && z.own && z.own.kind === 'worm' && z.k !== 'wave') return; // the 2.5D worm tears its own (09b-diapason25), under its body and not over it
  const L = [], W0 = clamp(r / 15, 3, 7.5), jag = (x, y, a0, len, st, w, br, home) => {
    const c = [x, y], n = Math.max(3, Math.round(len / st)); let a = a0, k = 1;
    for (let i = 1; i <= n; i++) {
      a = a0 + (a - a0) * 0.35 + k * rand(0.15, 0.7); k = Math.random() < 0.75 ? -k : k; const d = st * rand(0.6, 1.4); x += Math.cos(a) * d; y += Math.sin(a) * d;
      if (home) { const q = home(x, y); x = q[0]; y = q[1]; } c.push(x, y);
      if (br && i < n - 1 && Math.random() < 0.3) jag(x, y, a0 + (Math.random() < 0.5 ? 1 : -1) * rand(0.5, 0.95), Math.min(len * rand(0.16, 0.34), r * 0.5), st * 0.75, w * (1 - i / n) * 0.7, false);
    }
    const o = [], m = c.length / 2, side = (i, s) => { const p = Math.max(0, i - 1) * 2, q = Math.min(m - 1, i + 1) * 2, dx = c[q] - c[p], dy = c[q + 1] - c[p + 1], h = Math.hypot(dx, dy) || 1, v = s * w / 2 * Math.pow(1 - i / (m - 1), 0.8) * rand(0.65, 1.25); o.push(c[i * 2] - dy / h * v, c[i * 2 + 1] + dx / h * v); };
    for (let i = 0; i < m; i++) side(i, 1); for (let i = m - 2; i >= 0; i--) side(i, -1); L.push(o);
  };
  if (z.k === 'lane') { // two splits from the middle, held inside the lane
    const c = Math.cos(z.ang), s = Math.sin(z.ang), H = z.w * 0.32, home = (x, y) => { const f = (x - z.x) * c + (y - z.y) * s, v = clamp(-(x - z.x) * s + (y - z.y) * c, -H, H); return [z.x + c * f - s * v, z.y + s * f + c * v]; }, m = z.len * 0.5;
    for (const v of [0, Math.PI]) jag(z.x + c * m, z.y + s * m, z.ang + v, m * 0.9, 17, W0, true, home);
  } else {
    const co = z.k === 'cone', n = co ? 4 : 7, a0 = co ? z.ang - z.half : Math.random() * TAU, w = co ? z.half * 2 : TAU, R = z.k === 'wave' ? r * 1.6 : r;
    for (let i = 0; i < n; i++) jag(z.x, z.y, a0 + (i + rand(0.25, 0.75)) / n * w, R * rand(0.5, 0.9), clamp(R * 0.075, 7, 16), W0 * rand(0.7, 1), true);
  }
  if (MK.cracks.length > 9) MK.cracks.shift();
  MK.cracks.push({ L, x: z.x, y: z.y, R: (z.k === 'lane' ? z.len : r * 1.7) + 60, t: 0, life: 1.5, col: z.col });
}
function mkDrawCracks() {
  for (const k of MK.cracks) {
    const u = k.t / k.life, hot = Math.max(0, 1 - u * 3.2), cold = Math.min(1, (1 - u) * 2.2), X = mkX(k.x), Y = mkY(k.x, k.y), r = k.R * SCALE; if (X < -r || Y < -r || X > VW + r || Y > VH + r) continue;
    ctx.beginPath(); for (const o of k.L) { ctx.moveTo(mkX(o[0]), mkY(o[0], o[1])); for (let i = 2; i < o.length; i += 2) ctx.lineTo(mkX(o[i]), mkY(o[i], o[i + 1])); ctx.closePath(); }
    ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(' + k.col + ',' + 0.22 * (1 - u) + ')'; ctx.lineWidth = 9 * SCALE; ctx.stroke(); // heat in the ground round it
    ctx.strokeStyle = 'rgba(10,5,4,' + 0.7 * cold + ')'; ctx.lineWidth = 2.4 * SCALE; ctx.stroke(); ctx.fillStyle = 'rgba(14,6,5,' + 0.85 * cold + ')'; ctx.fill();
    ctx.fillStyle = 'rgba(' + mkCol(k.col, 0.05 * Math.round(15 * hot)) + ',' + Math.pow(1 - u, 1.4) + ')'; ctx.fill();
  }
}
