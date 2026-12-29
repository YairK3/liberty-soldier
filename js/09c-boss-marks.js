/* ===================== how a boss's danger zones look and land (04i-bosskit BOSS_Z), in both views =====================
   One language for every boss:
     what you see                      means
     a filled shape with corner marks  this ground is about to be hit. The bright edge inside it closes on the outline: when they meet, it hits
     slanted hatching (disc)           something lands here, get out of the ring
     running chevrons (lane)           something runs along here that way, step out sideways
     ripples (cone), a sweeping ray    a burst from the point (z.sweep = 1 or -1: a beam that turns that way)
     a thick bright ridge (wave)       a shock ring rolling outward: dive (C) or jump through it
     teeth pointing inward, flicker    still deadly (hold). The thick part of its outline runs out as it cools
     a red ring at your feet, arrows   you are standing in it, and the shortest way out
     a wedge at the screen edge        it comes from off the screen
   Shape and motion carry the meaning; colour (z.col) only says who does it. Every outline has a dark, a coloured and a white line, so it
   reads on snow, ash, lava and at night.
   drawBossZones(): screen space after the lighting (from coloMarks). Points go through mkX/mkY; on 2.5D maps with heights outlines follow the ground.
   mkDisc / mkLane / mkCone / mkCall can be used by a boss for a warning that isn't a zone (coloMarks does for the Diapason's burst and arc).
   bossMarksTick(dt): once per step before the zones move (from updateBossZones): warning sounds, and dirt, cracks, sparks and light when one goes off.
     zone options for it: fx 'dirt' | 'spark' | 'fire' | 'light' | false (default: by its boss), scar false (no mark left), snd false (silent), hint false. */
const MK = { rnd: mulberry32(90210), hatch: null, H: false, cracks: [], ci: 0, seen: 0, seenT: -99, col: Object.create(null), t: 0 };
function mkX(x) { return w2sx(x); }
function mkY(x, y) { return w2sy(y, MK.H ? MK.near ? groundZ(x, y) : mkZ(x, y) : 0); }
/* the ground's height, softened on a coarse grid, so an outline runs over a cliff edge as a ramp and not as a spike; filled where it is needed, forgotten every 2 s (craters) */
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
function mkHatch() { // slanted stripes, one white tile
  if (MK.hatch) return MK.hatch;
  const c = document.createElement('canvas'), n = 32; c.width = c.height = n; const g = c.getContext('2d'); g.fillStyle = '#fff';
  for (const o of [-n, 0, n]) { g.beginPath(); g.moveTo(o, n); g.lineTo(o + n, 0); g.lineTo(o + n + 11, 0); g.lineTo(o + 11, n); g.closePath(); g.fill(); }
  return (MK.hatch = { cv: c, by: Object.create(null) });
}
function mkHatchCol(col) { // the stripes in a boss's colour
  const H = mkHatch(); if (H.by[col]) return H.by[col];
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.drawImage(H.cv, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgb(' + col + ')'; g.fillRect(0, 0, 32, 32);
  return (H.by[col] = ctx.createPattern(c, 'repeat'));
}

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
function mkShape(z, k) { // the zone's outline, grown to k (0..1) from its centre, centreline or point
  if (z.k === 'lane') {
    const c = Math.cos(z.ang), s = Math.sin(z.ang), h = z.w / 2 * k, x1 = z.x + c * z.len, y1 = z.y + s * z.len;
    mkTo(z.x - s * h, z.y + c * h, x1 - s * h, y1 + c * h, true); mkTo(x1 - s * h, y1 + c * h, x1 + s * h, y1 - c * h); mkTo(x1 + s * h, y1 - c * h, z.x + s * h, z.y - c * h); ctx.closePath();
  } else if (z.k === 'cone') {
    const a0 = z.ang - z.half, a1 = z.ang + z.half, r = z.r * k, n = Math.max(6, Math.ceil(z.half * 2 * clamp(r / 22, 3, 14)));
    ctx.moveTo(mkX(z.x), mkY(z.x, z.y)); mkTo(z.x, z.y, z.x + Math.cos(a0) * r, z.y + Math.sin(a0) * r);
    for (let i = 1; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, px = z.x + Math.cos(a) * r, py = z.y + Math.sin(a) * r; ctx.lineTo(mkX(px), mkY(px, py)); }
    mkTo(z.x + Math.cos(a1) * r, z.y + Math.sin(a1) * r, z.x, z.y); ctx.closePath();
  } else mkRing(z.x, z.y, z.r * k);
}
function mkEdge(path, col, a, w) { // dark, colour, white: reads on any ground
  ctx.beginPath(); path(); ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(8,4,6,' + 0.6 * a + ')'; ctx.lineWidth = w + 3.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(' + col + ',' + a + ')'; ctx.lineWidth = w; ctx.stroke();
  ctx.strokeStyle = 'rgba(' + mkCol(col, 0.8) + ',' + 0.85 * a + ')'; ctx.lineWidth = Math.max(0.8, w * 0.3); ctx.stroke();
}
function mkMarks(z, rot) { // the heavy corner marks
  if (z.k === 'disc') { for (let i = 0; i < 4; i++) { const a = rot + i * TAU / 4; mkRing(z.x, z.y, z.r, a - 0.24, a + 0.24); } return; }
  if (z.k === 'cone') { const l = Math.min(z.half * 0.35, 40 / z.r), q = Math.min(46, z.r * 0.18); for (const s of [-1, 1]) { const a = z.ang + s * z.half, c = Math.cos(a), n = Math.sin(a); mkTo(z.x + c * (z.r - q), z.y + n * (z.r - q), z.x + c * z.r, z.y + n * z.r, true); mkRing(z.x, z.y, z.r, a, a - s * l); } return; }
  const c = Math.cos(z.ang), s = Math.sin(z.ang), h = z.w / 2, q = Math.min(h * 0.7, 34);
  for (const e of [0, 1]) for (const v of [-1, 1]) { const f = e * z.len, d = e ? -q : q, x = z.x + c * f - s * h * v, y = z.y + s * f + c * h * v; mkTo(x + c * d, y + s * d, x, y, true); mkTo(x, y, x + s * v * q, y - c * v * q); }
}

/* ---------- warnings ---------- */
function mkBase(z, f, a) { // darkened ground, the closing edge, the outline
  const S = SCALE, hot = clamp((z.tell * (1 - f) < 0.25 ? 1 - z.tell * (1 - f) / 0.25 : 0), 0, 1) * a, c = z.col;
  ctx.beginPath(); mkShape(z, 1); ctx.fillStyle = 'rgba(16,5,4,' + 0.32 * a + ')'; ctx.fill();
  if (z.k === 'disc') { // hatching, anchored to the ground; drawn with the outline as its path
    ctx.save(); ctx.translate(mkX(z.x), mkY(z.x, z.y)); ctx.scale(S * 0.95, S * 0.95 * V25.KY); ctx.globalAlpha = (0.24 + 0.2 * f) * a; ctx.fillStyle = mkHatchCol(c); ctx.fill(); ctx.restore();
  }
  const k = Math.max(0.02, f);
  ctx.beginPath(); mkShape(z, k); ctx.fillStyle = 'rgba(' + c + ',' + (0.2 + 0.16 * f) * a + ')'; ctx.fill();
  if (f < 0.97) { ctx.strokeStyle = 'rgba(' + mkCol(c, 0.45) + ',' + 0.8 * a + ')'; ctx.lineWidth = Math.max(1.5, 2.2 * S); ctx.stroke(); }
  if (hot > 0) { ctx.beginPath(); mkShape(z, 1); ctx.fillStyle = 'rgba(' + mkCol(c, 0.75) + ',' + 0.55 * hot * SAVE.acc.flash + ')'; ctx.fill(); }
  mkEdge(() => mkShape(z, 1), c, 0.92 * a, Math.max(1.6, 2.2 * S) * (1 + 0.6 * hot));
  mkEdge(() => mkMarks(z, G.t * 0.5), mkCol(c, 0.15 + 0.6 * hot), a, Math.max(3, 5 * S));
}
function mkDisc(x, y, r, f, col, a, tell) { MKZ.k = 'disc'; MKZ.x = x; MKZ.y = y; MKZ.r = r; MKZ.col = col; MKZ.tell = tell || 1.5; mkBase(MKZ, f, a == null ? 1 : a); }
function mkLane(x, y, ang, len, w, f, col, a, tell) { MKZ.k = 'lane'; MKZ.x = x; MKZ.y = y; MKZ.ang = ang; MKZ.len = len; MKZ.w = w; MKZ.col = col; MKZ.tell = tell || 1.5; mkLaneZ(MKZ, f, a == null ? 1 : a); }
const MKZ = { k: 'disc', x: 0, y: 0, r: 0, ang: 0, len: 0, w: 0, half: 0, col: '255,80,40', tell: 1.5, t: 0 };
function mkLaneZ(z, f, a) {
  mkBase(z, f, a);
  const c = Math.cos(z.ang), s = Math.sin(z.ang), h = z.w * 0.36, sp = Math.max(44, z.w * 0.8), th = sp * 0.3, off = (G.t * (150 + 190 * f)) % sp; // solid chevrons running the way it will go
  ctx.beginPath();
  const P = (d, v, m) => { const x = z.x + c * d - s * v, y = z.y + s * d + c * v; if (m) ctx.moveTo(mkX(x), mkY(x, y)); else ctx.lineTo(mkX(x), mkY(x, y)); };
  for (let d = off + h * 0.7; d + th < z.len - 4; d += sp) { const b = d - h * 0.7; P(b, -h, 1); P(d, 0); P(b, h); P(b + th, h); P(d + th, 0); P(b + th, -h); ctx.closePath(); }
  ctx.fillStyle = 'rgba(' + mkCol(z.col, 0.35) + ',' + (0.34 + 0.24 * f) * a + ')'; ctx.fill();
}
function mkConeZ(z, f, a) {
  mkBase(z, f, a);
  if (z.sweep) { // a beam that turns: a ray crosses the cone the way it will go, with arrows on the rim
    const u = (G.t * 1.1) % 1, sg = z.sweep > 0 ? 1 : -1, an = z.ang - sg * z.half + sg * u * z.half * 2, k = Math.sin(u * Math.PI);
    ctx.beginPath(); mkTo(z.x, z.y, z.x + Math.cos(an) * z.r, z.y + Math.sin(an) * z.r, true); ctx.strokeStyle = 'rgba(' + mkCol(z.col, 0.6) + ',' + 0.8 * k * a + ')'; ctx.lineWidth = Math.max(2, 4 * SCALE); ctx.stroke();
    ctx.beginPath(); mkShape2(z, an, an - sg * Math.min(0.35, z.half * 0.6 * u * 2)); ctx.fillStyle = 'rgba(' + mkCol(z.col, 0.3) + ',' + 0.28 * k * a + ')'; ctx.fill();
    ctx.beginPath(); const n = Math.max(2, Math.floor(z.half * 2 * z.r / 90)); // arrows along the far rim
    for (let i = 0; i < n; i++) { const b = z.ang - z.half + (i + 0.5) / n * z.half * 2, r = z.r - 20, da = sg * 11 / r; for (const q of [[r - 11, -da], [r, da], [r + 11, -da]]) { const x = z.x + Math.cos(b + q[1]) * q[0], y = z.y + Math.sin(b + q[1]) * q[0]; if (q[0] === r - 11) ctx.moveTo(mkX(x), mkY(x, y)); else ctx.lineTo(mkX(x), mkY(x, y)); } }
    ctx.strokeStyle = 'rgba(' + mkCol(z.col, 0.7) + ',' + 0.9 * a + ')'; ctx.lineWidth = Math.max(2, 3.5 * SCALE); ctx.stroke(); return;
  }
  const n = Math.max(2, Math.round(z.r / 90)), o = (G.t * (1.1 + f)) % 1; // ripples from the point outward
  ctx.beginPath(); for (let i = 0; i < n; i++) { const r = (i + o) / n * z.r; if (r > 24) mkRing(z.x, z.y, r, z.ang - z.half * 0.8, z.ang + z.half * 0.8); }
  ctx.strokeStyle = 'rgba(' + mkCol(z.col, 0.4) + ',' + (0.4 + 0.25 * f) * a + ')'; ctx.lineWidth = Math.max(2.5, 7 * SCALE); ctx.stroke();
}
function mkShape2(z, a0, a1) { ctx.moveTo(mkX(z.x), mkY(z.x, z.y)); const n = 5; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, x = z.x + Math.cos(a) * z.r, y = z.y + Math.sin(a) * z.r; ctx.lineTo(mkX(x), mkY(x, y)); } ctx.closePath(); }
/* not a danger: something of the boss's is about to arrive here (a factory's drop). Dashed, arrows point in */
function mkCall(x, y, r, f, col) {
  const R = r * (1.55 - 0.55 * f); ctx.setLineDash([10, 7]); ctx.lineDashOffset = -G.t * 24; mkEdge(() => mkRing(x, y, R), col, 0.85, Math.max(1.8, 2.4 * SCALE)); ctx.setLineDash([]);
  ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + G.t * 0.4, q = R + 20 - 8 * ((G.t * 1.6) % 1), da = 9 / q; const P = (d, b, m) => { const px = x + Math.cos(a + b) * d, py = y + Math.sin(a + b) * d; if (m) ctx.moveTo(mkX(px), mkY(px, py)); else ctx.lineTo(mkX(px), mkY(px, py)); }; P(q + 12, -da, 1); P(q, 0); P(q + 12, da); ctx.closePath(); }
  ctx.fillStyle = 'rgba(' + mkCol(col, 0.4) + ',.9)'; ctx.fill();
}

/* ---------- ground that stays deadly ---------- */
function mkHold(z) {
  const left = clamp(1 - (z.t - z.tell) / z.hold, 0, 1), a = Math.min(1, left * 5), c = z.col, S = SCALE, fl = 0.85 + 0.1 * Math.sin(G.t * 21 + z.x) + 0.05 * Math.sin(G.t * 47);
  ctx.beginPath(); mkShape(z, 1); ctx.fillStyle = 'rgba(16,5,4,' + 0.24 * a + ')'; ctx.fill(); ctx.fillStyle = 'rgba(' + c + ',' + 0.3 * fl * a + ')'; ctx.fill();
  ctx.beginPath(); mkTeeth(z, 1); ctx.fillStyle = 'rgba(' + mkCol(c, 0.1) + ',' + 0.7 * fl * a + ')'; ctx.fill();
  ctx.beginPath(); mkTeeth(z, 0.55); ctx.fillStyle = 'rgba(' + mkCol(c, 0.65) + ',' + 0.8 * fl * a + ')'; ctx.fill();
  mkEdge(() => mkShape(z, 1), c, 0.7 * a, Math.max(1.4, 1.8 * S));
  mkEdge(() => { // what is left of it
    if (z.k === 'disc') mkRing(z.x, z.y, z.r, -Math.PI / 2, -Math.PI / 2 + TAU * left);
    else if (z.k === 'cone') mkRing(z.x, z.y, z.r, z.ang - z.half * left, z.ang + z.half * left);
    else { const co = Math.cos(z.ang), s = Math.sin(z.ang), m = z.len / 2, q = m * left; for (const v of [-1, 1]) { const x = z.x + co * m - s * z.w / 2 * v, y = z.y + s * m + co * z.w / 2 * v; mkTo(x - co * q, y - s * q, x + co * q, y + s * q, true); } }
  }, mkCol(c, 0.25), a, Math.max(3, 4.5 * S));
}
function mkTeeth(z, k) { // flames licking in from the outline (k: how much of them, the bright heart is smaller)
  const V = V25.on, lift = V ? V25.KZ * 0.8 : 0; // in 2.5D they stand up
  const fl = (x, y, tx, ty, nx, ny, i, lim) => {
    const u = Math.sin(i * 2.4 + G.t * (5 + (i % 3 + 3) % 3)), h = Math.min(lim, (15 + 13 * Math.abs(u)) * k), w = 8 * k, b = Math.sin(i * 5.1 + G.t * 7) * 6 * k;
    const ax = x - tx * w, ay = y - ty * w, bx = x + tx * w, by = y + ty * w, cx = x + nx * h + tx * b, cy = y + ny * h + ty * b, mx = nx * h * 0.3, my = ny * h * 0.3, X = mkX(cx), Y = mkY(cx, cy) - h * lift * SCALE;
    ctx.moveTo(mkX(ax), mkY(ax, ay)); ctx.quadraticCurveTo(mkX(ax + mx + tx * w * 0.5), mkY(ax + mx, ay + my + ty * w * 0.5), X, Y); ctx.quadraticCurveTo(mkX(bx + mx - tx * w * 0.1), mkY(bx + mx, by + my - ty * w * 0.1), mkX(bx), mkY(bx, by)); ctx.closePath();
  };
  if (z.k === 'lane') { const c = Math.cos(z.ang), s = Math.sin(z.ang), n = Math.max(2, Math.floor(z.len / 21)); for (let i = 0; i < n; i++) for (const v of [-1, 1]) { const d = (i + 0.5) / n * z.len; fl(z.x + c * d - s * z.w / 2 * v, z.y + s * d + c * z.w / 2 * v, c, s, s * v, -c * v, i * 2 + v, z.w * 0.45); } return; }
  const a0 = z.k === 'cone' ? z.ang - z.half : 0, w = z.k === 'cone' ? z.half * 2 : TAU, n = Math.max(3, Math.floor(w * z.r / 21));
  for (let i = 0; i < n; i++) { const a = a0 + (i + 0.5) / n * w, c = Math.cos(a), s = Math.sin(a); fl(z.x + c * z.r, z.y + s * z.r, -s, c, -c, -s, i, z.r * 0.4); }
  if (z.k === 'cone') for (const v of [-1, 1]) { const a = z.ang + v * z.half, c = Math.cos(a), s = Math.sin(a), m = Math.floor(z.r / 24); for (let i = 1; i < m; i++) { const d = i / m * z.r; fl(z.x + c * d, z.y + s * d, c, s, s * v, -c * v, i + v * 40, d * z.half * 0.6); } }
}

/* ---------- waves ---------- */
function mkWaveTell(z, f) {
  const c = z.col, S = SCALE, r = Math.max(26, z.r0); MKZ.k = 'disc'; MKZ.x = z.x; MKZ.y = z.y; MKZ.r = r; MKZ.col = c; MKZ.tell = z.tell; mkBase(MKZ, f, 1);
  ctx.beginPath(); // arrows all round pointing out: it will run that way, everywhere
  const o = (G.t * 1.7) % 1, n = 12; for (let i = 0; i < n; i++) { const a = i * TAU / n, q = r + 16 + o * 26, da = 13 / q; const P = (d, b, m) => { const px = z.x + Math.cos(a + b) * d, py = z.y + Math.sin(a + b) * d; if (m) ctx.moveTo(mkX(px), mkY(px, py)); else ctx.lineTo(mkX(px), mkY(px, py)); }; P(q, -da, 1); P(q + 12, 0); P(q, da); }
  ctx.lineWidth = Math.max(2.5, 5 * S); ctx.strokeStyle = 'rgba(8,4,6,' + 0.5 * (1 - o) + ')'; ctx.stroke(); ctx.lineWidth = Math.max(2, 3.4 * S); ctx.strokeStyle = 'rgba(' + mkCol(c, 0.55) + ',' + (1 - o) + ')'; ctx.stroke();
}
const MKW = { n: 0, c: new Float32Array(200), s: new Float32Array(200), h: new Float32Array(200) };
function mkWave(z) { // a ridge of thrown ground with a burning crest; in 2.5D it stands up as a wall of light
  const S = SCALE, c = z.col, R = z.R, a = clamp((z.r1 - R) / 70, 0, 1) * clamp((R - z.r0) / 20 + 0.4, 0, 1), W = MKW, n = W.n = clamp(Math.round(R * TAU / 15), 36, 180) & ~1, b = z.band, pal = G.world.pal;
  const nz = i => { const t = G.t, u = i / n * TAU; return 0.5 + 0.28 * Math.sin(u * 17 + t * 9) * Math.sin(u * 7 - t * 4) + 0.22 * Math.sin(u * 41 + t * 13 + z.x); };
  for (let i = 0; i < n; i++) { const u = i / n * TAU; W.c[i] = Math.cos(u); W.s[i] = Math.sin(u); W.h[i] = nz(i); }
  const strip = (r0, w0, r1, w1) => { // a ribbon between two wobbling rings
    for (const q of [0, 1]) { for (let j = 0; j <= n; j++) { const i = q ? (n - j) % n : j % n, r = q ? r1 + w1 * W.h[i] : r0 + w0 * W.h[i], x = z.x + W.c[i] * r, y = z.y + W.s[i] * r; if (j) ctx.lineTo(mkX(x), mkY(x, y)); else ctx.moveTo(mkX(x), mkY(x, y)); } ctx.closePath(); }
  };
  const hi = fxOn();
  for (let i = 0; i < (hi ? 2 : 0); i++) { ctx.beginPath(); mkRing(z.x, z.y, Math.max(4, R - b * (0.7 + i * 0.75))); ctx.strokeStyle = 'rgba(16,8,6,' + (0.13 - i * 0.03) * a + ')'; ctx.lineWidth = b * (0.9 + i * 0.7) * S; ctx.stroke(); } // churned ground behind it
  const off = (d, col, w) => { ctx.save(); ctx.translate(d * S, d * S * V25.KY); ctx.beginPath(); mkRing(z.x, z.y, R); ctx.strokeStyle = col; ctx.lineWidth = w * S; ctx.stroke(); ctx.restore(); };
  if (hi) off(6, 'rgba(6,3,4,' + 0.45 * a + ')', b * 1.05); // the ridge's shadow: it stands up from the ground
  ctx.beginPath(); mkRing(z.x, z.y, R); ctx.strokeStyle = 'rgba(12,5,4,' + 0.6 * a + ')'; ctx.lineWidth = b * S; ctx.stroke(); // the exact band that hits
  mkSpurts(z, R + b * 0.16, 1); ctx.fillStyle = 'rgba(' + c + ',' + 0.8 * a + ')'; ctx.fill(); // dirt and fire thrown ahead of it
  if (hi) { mkSpurts(z, R + b * 0.16, 0.55); ctx.fillStyle = 'rgba(' + mkCol(c, 0.6) + ',' + 0.85 * a + ')'; ctx.fill(); }
  ctx.beginPath(); strip(R - b * 0.5, 8, R + b * 0.2, b * 0.26); ctx.fillStyle = mkEarth(pal, a); ctx.fill('evenodd'); // the ridge
  if (hi) {
  ctx.save(); ctx.translate(-2.5 * S, -2.5 * S * V25.KY); ctx.beginPath(); mkRing(z.x, z.y, R - b * 0.24); ctx.strokeStyle = 'rgba(255,238,214,' + 0.3 * a + ')'; ctx.lineWidth = b * 0.2 * S; ctx.stroke(); ctx.restore(); // the sun on its back
  ctx.beginPath(); mkRing(z.x, z.y, R - b * 0.42); ctx.strokeStyle = 'rgba(10,5,4,' + 0.3 * a + ')'; ctx.lineWidth = b * 0.14 * S; ctx.stroke();
  }
  ctx.beginPath(); strip(R - b * 0.1, 4, R + b * 0.2, b * 0.3); ctx.fillStyle = 'rgba(' + c + ',' + 0.92 * a + ')'; ctx.fill('evenodd'); // its burning front
  ctx.beginPath(); strip(R - b * 0.02, 3, R + b * 0.08, b * 0.18); ctx.fillStyle = 'rgba(' + mkCol(c, 0.85) + ',' + 0.95 * a + ')'; ctx.fill('evenodd');
  if (V25.on && hi) mkWall(z, R + b * 0.1, a);
}
function mkSpurts(z, r, k) { // blades leaning back and forth along the ridge, no two the same length
  const n = clamp(Math.round(r * TAU / 12), 40, fxOn() ? 220 : 110), t = G.t, w = 5 * k / Math.max(r, 1); ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const v = Math.sin(i * 12.9898) * 43758.5453, u = v - Math.floor(v), a = (i + u * 0.7) / n * TAU, x = z.x + Math.cos(a) * r, y = z.y + Math.sin(a) * r, X = mkX(x), Y = mkY(x, y); if (X < -60 || X > VW + 60 || Y < -90 || Y > VH + 90) continue;
    const h = (7 + 26 * u * u * (0.55 + 0.45 * Math.sin(t * 13 + i * 1.7))) * k, b = Math.sin(t * 6 + i * 2.3) * 0.3 * h / Math.max(r, 40), q = r + h;
    const x0 = z.x + Math.cos(a - w) * r, y0 = z.y + Math.sin(a - w) * r, x1 = z.x + Math.cos(a + w) * r, y1 = z.y + Math.sin(a + w) * r, x2 = z.x + Math.cos(a + b) * q, y2 = z.y + Math.sin(a + b) * q;
    ctx.moveTo(mkX(x0), mkY(x0, y0)); ctx.lineTo(mkX(x2), mkY(x2, y2)); ctx.lineTo(mkX(x1), mkY(x1, y1)); ctx.closePath();
  }
}
function mkEarth(pal, a) { // ridge colour: the planet's own ground, lit
  if (MK.pal !== pal) { MK.pal = pal; const v = parseInt((pal.deco === 'frost' ? pal.rockTop : pal.rim || '#7c5a3e').slice(1), 16), k = pal.deco === 'frost' ? 1.25 : 1.1; MK.earth = [16, 8, 0].map(s => Math.min(255, Math.round((v >> s & 255) * k))).join(','); }
  return 'rgba(' + MK.earth + ',' + 0.95 * a + ')';
}
function mkWall(z, r, a) { // 2.5D: a curtain of light on the crest, in three fading storeys
  const W = MKW, n = W.n, up = V25.KZ * SCALE * 92;
  ctx.globalCompositeOperation = 'lighter';
  for (let l = 0; l < 3; l++) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) { const k = (i + 1) % n, h0 = 0.45 + 0.75 * W.h[i], h1 = 0.45 + 0.75 * W.h[k], x0 = z.x + W.c[i] * r, y0 = z.y + W.s[i] * r, x1 = z.x + W.c[k] * r, y1 = z.y + W.s[k] * r, X0 = mkX(x0), X1 = mkX(x1);
      if ((X0 < -40 && X1 < -40) || (X0 > VW + 40 && X1 > VW + 40)) continue;
      const Y0 = mkY(x0, y0), Y1 = mkY(x1, y1), lo = 0, hi = (l + 1) / 3; ctx.moveTo(X0, Y0 - lo); ctx.lineTo(X1, Y1 - lo); ctx.lineTo(X1, Y1 - up * h1 * hi); ctx.lineTo(X0, Y0 - up * h0 * hi); ctx.closePath(); }
    ctx.fillStyle = 'rgba(' + mkCol(z.col, 0.12 * (2 - l)) + ',' + [0.24, 0.17, 0.12][l] * a + ')'; ctx.fill();
  }
  ctx.beginPath(); for (let i = 0; i < n; i += 3) { const x = z.x + W.c[i] * r, y = z.y + W.s[i] * r, X = mkX(x), Y = mkY(x, y), h = up * (0.3 + 1.05 * W.h[i]); ctx.moveTo(X, Y); ctx.lineTo(X, Y - h); } // streaks running up it
  ctx.strokeStyle = 'rgba(' + mkCol(z.col, 0.6) + ',' + 0.4 * a + ')'; ctx.lineWidth = Math.max(1, 1.8 * SCALE); ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
}

/* ---------- the soldier ---------- */
function mkWayOut(z, p) { // the shortest way out of a zone, as an angle
  const dx = p.x - z.x, dy = p.y - z.y;
  if (z.k === 'disc') return Math.hypot(dx, dy) > 6 ? Math.atan2(dy, dx) : Math.hypot(p.vx, p.vy) > 20 ? Math.atan2(p.vy, p.vx) : -Math.PI / 2;
  const s = -dx * Math.sin(z.ang) + dy * Math.cos(z.ang) >= 0 ? 1 : -1; return z.ang + s * Math.PI / 2;
}
function mkFeet(z) {
  const p = G.player, left = z.t < z.tell ? z.tell - z.t : 0, f = clamp(1 - left / Math.min(z.tell, 1.2), 0, 1); if (f <= 0) return;
  const x = p.x, y = p.y, S = SCALE, w = 0.5 + 0.5 * Math.sin(G.t * (10 + 14 * f));
  mkEdge(() => mkRing(x, y, 25 - 3 * f), '255,40,40', (0.4 + 0.5 * f) * (0.75 + 0.25 * w), Math.max(1.8, (2 + 1.6 * f) * S));
  const a = mkWayOut(z, p), c = Math.cos(a), s = Math.sin(a), o = (G.t * 2.4) % 1;
  for (let i = 0; i < 2; i++) { const d = 38 + (i + o) * 13, h = 9, al = (i ? 1 - o : 1) * (0.5 + 0.5 * f); ctx.beginPath(); for (const q of [[d - 7, -h], [d, 0], [d - 7, h]]) { const px = x + c * q[0] - s * q[1], py = y + s * q[0] + c * q[1]; if (q[1] === -h) ctx.moveTo(mkX(px), mkY(px, py)); else ctx.lineTo(mkX(px), mkY(px, py)); }
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(8,4,6,' + 0.6 * al + ')'; ctx.lineWidth = Math.max(4, 6 * S); ctx.stroke(); ctx.strokeStyle = 'rgba(255,255,255,' + al + ')'; ctx.lineWidth = Math.max(2, 3 * S); ctx.stroke(); ctx.lineCap = 'butt'; }
}
function mkSide(z, f) { // a zone that will reach him from off the screen: a wedge on that edge
  const p = G.player, X = mkX(z.x), Y = mkY(z.x, z.y), m = 34, top = 78; if (X > 0 && X < VW && Y > 0 && Y < VH) return;
  const cx = mkX(p.x), cy = mkY(p.x, p.y), dx = X - cx, dy = Y - cy, k = Math.min(dx ? ((dx > 0 ? VW - m : m) - cx) / dx : 9, dy ? ((dy > 0 ? VH - 60 : top) - cy) / dy : 9), ex = cx + dx * k, ey = cy + dy * k, w = 0.6 + 0.4 * Math.sin(G.t * (8 + 10 * f));
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(Math.atan2(dy, dx) + Math.PI);
  for (let i = 0; i < 3; i++) { const d = i * 13 + ((G.t * 26) % 13), al = (1 - d / 42) * w; ctx.beginPath(); ctx.moveTo(d - 8, -20 + i * 3); ctx.lineTo(d + 4, 0); ctx.lineTo(d - 8, 20 - i * 3); ctx.lineJoin = 'miter'; ctx.strokeStyle = 'rgba(8,4,6,' + 0.7 * al + ')'; ctx.lineWidth = 8; ctx.stroke(); ctx.strokeStyle = 'rgba(' + mkCol(z.col, 0.25) + ',' + al + ')'; ctx.lineWidth = 4.5; ctx.stroke(); }
  ctx.restore();
}
function mkDiveHint(z) { // the first two times: when to dive
  const p = G.player, d = Math.hypot(p.x - z.x, p.y - z.y) - z.R; if (z.hint === false || p.mech || p.car || d < 0 || d / z.spd > 0.75) return;
  if (MK.seenK == null) { try { MK.seenK = +localStorage.getItem('liberty.hint.dive') || 0; } catch (e) { MK.seenK = 0; } }
  if (G.t - MK.seenT > 5 || G.t < MK.seenT) { if (MK.seenK >= 2) return; MK.seenK++; try { localStorage.setItem('liberty.hint.dive', MK.seenK); } catch (e) { /* private mode */ } } // waves that follow each other are one lesson
  MK.seenT = G.t;
  const x = mkX(p.x), y = mkY(p.x, p.y) - (V25.on ? 74 : 46) * SCALE, now = d / z.spd < 0.3, s = 'DIVE  [' + controlLabel('KeyC') + ']';
  ctx.textAlign = 'center'; ctx.font = '700 ' + (now ? 24 : 20) + 'px "Barlow Condensed", sans-serif'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(8,4,6,.85)'; ctx.strokeText(s, x, y); ctx.fillStyle = now ? '#fff' : '#ffd23c'; ctx.fillText(s, x, y); ctx.textAlign = 'left';
}

/* ---------- all of it ---------- */
function mkOn(z, pad) { // on screen?
  const X = mkX(z.x), Y = mkY(z.x, z.y), r = ((z.k === 'lane' ? z.len + z.w : z.k === 'wave' ? Math.max(z.R, z.r0) + z.band * 2 : z.r) + (pad || 40)) * SCALE;
  return X > -r && Y > -r - (V25.on ? 60 : 0) && X < VW + r && Y < VH + r + (MK.H ? 200 : 0);
}
function drawBossZones() {
  const w = G.world, p = G.player, up = !p.dead && p.dropT <= 0; MK.H = V25.on && !!w.h25; if (MK.H) mkGridFresh(); mkDrawCracks(); let worst = null, wl = 1e9;
  for (const z of BOSS_Z) {
    if (z.hide) continue; const live = z.t >= z.tell, f = clamp(z.t / Math.max(0.01, z.tell), 0, 1);
    if (mkOn(z)) { if (z.k === 'wave') { if (live) mkWave(z); else mkWaveTell(z, f); } else if (live) { if (z.hold > 0) mkHold(z); } else if (z.k === 'lane') mkLaneZ(z, f, 1); else if (z.k === 'cone') mkConeZ(z, f, 1); else mkBase(z, f, 1); }
    if (!up) continue;
    if (z.k === 'wave') { const d = Math.hypot(p.x - z.x, p.y - z.y); if (d < z.r1 && d > z.R) mkSide(z, live ? clamp(1 - (d - z.R) / z.spd, 0, 1) : 0); if (live) mkDiveHint(z); continue; }
    if (bossZoneIn(z, p.x, p.y, 40)) { mkSide(z, f); if (bossZoneIn(z, p.x, p.y, p.r * 0.7)) { const l = Math.max(0, z.tell - z.t); if (l < wl && !(live && !z.hold)) { wl = l; worst = z; } } }
  }
  if (worst) { MK.near = true; mkFeet(worst); MK.near = false; }
}
/* the Diapason's burst and arc, the Escheat's drop (from coloMarks), as long as no zone of the boss covers them */
function drawBossTells(B) {
  MK.H = V25.on && !!G.world.h25; if (MK.H) mkGridFresh();
  if (B.kind === 'worm' && (B.state === 'tell' || ((B.state === 'arc' || B.state === 'rear') && B.s < B.d.gap * 2))) {
    const f = B.state === 'tell' ? 1 - clamp(B.stT / B.tellMax, 0, 1) : 1, T = B.tellMax || 1.5, own = k => BOSS_Z.some(z => z.own === B && z.k === k && z.t < z.tell + 0.3), a = B.state === 'tell' ? 1 : 0.55, c = '255,96,44';
    if (B.mode === 'arc' && !own('lane')) mkLane(B.ex, B.ey, Math.atan2(B.uy, B.ux), B.d.lane, B.d.segR * 2 + 26, f, c, a, T);
    if ((B.mode === 'arc' || B.mode === 'rear') && !own('disc')) mkDisc(B.ex, B.ey, 100, f, c, a, T);
  }
  if (B.kind === 'foundry' && B.tell > 0) mkCall(B.x, B.y, 92, 1 - clamp(B.tell / 1.3, 0, 1), '255,176,60');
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
  const q = part(x, y, vx, vy, life, s * 0.55, mkEarthDust(), 0.92, s * 0.9); q.kind = 3; q.ang = Math.random() * TAU;
}
function mkEarthDust() { mkEarth(G.world.pal, 1); return 'rgba(' + MK.earth + ',.4)'; }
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
