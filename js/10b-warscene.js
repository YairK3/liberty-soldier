/* ===================== the war map's picture =====================
   Drawn on #warMap by bindWar (10b-warmap) about 30 times a second, less on low graphics, only on a change with reduced motion.
   - Globes: every planet has a small surface (warSurface: colour, relief, clouds and two glow masks from its biome's
     colours) that is wrapped round a sphere through a lookup table (warBall). Each picture turns one globe a little; the
     rest are sprites. The glow masks show on the night side: lava or resin, then the occupier (nests or Tithe grids) or,
     once liberated, our own lights.
   - Everything that stands still (space, territory, names, rings, badges) is one cached layer, WARSCN.still.
   - Coming back after a win plays WARFX: the planet turns over to our side, the supply line lights up to the next world
     and its lock opens; both fronts done shows the finished sector until you move on.
   All in the canvas's own px (warView); q = device px per canvas px. */
const WARSCN = { surf: new Map(), lut: new Map(), ball: new Map(), still: null, key: '', turn: 0, neb: null, nebS: 0 };
const WARFX = { pending: null, run: null };
const WARFX_T = { flip: 0.7, lane: 1.5, open: 2.6, end: 4 }; // seconds after the map opens

/* where things are: x(pl), y(pl), r(pl); the two fronts spread out when the canvas is tall */
function warView(cw, ch) {
  const sx = cw / WAR_W, sy = Math.min((ch - 40) / WAR_H, sx * 1.4), oy = (ch - WAR_H * sy) / 2, R = clamp(27 * Math.min(sx * 1.05, sy), 11, 44);
  return { cw, ch, sx, sy, oy, R, x: pl => pl.x * sx, y: pl => oy + pl.y * sy, r: pl => (pl.boss ? R * 1.55 : R), fy: path => oy + WAR_PATHS[path].y * sy };
}

/* ---------- globes ---------- */
const WAR_TW = 256, WAR_TH = 128;
const WAR_LOOK = { // surface colours low → high, the glow colour, cloud colour and cover
  frost: { ramp: [[18, 44, 74], [62, 112, 150], [150, 190, 214], [238, 247, 252]], glow: [110, 220, 255], cloud: [236, 246, 255], cover: 0.56 },
  ash: { ramp: [[17, 16, 20], [40, 36, 38], [74, 66, 62], [124, 112, 104]], glow: [255, 92, 18], cloud: [96, 84, 80], cover: 0.6 },
  hive: { ramp: [[44, 30, 20], [96, 64, 34], [138, 106, 52], [176, 158, 88]], glow: [240, 178, 40], cloud: [226, 206, 150], cover: 0.6 },
};
function warSurface(level) {
  let S = WARSCN.surf.get(level); if (S) return S;
  const inf = warInfo(level), L = WAR_LOOK[inf.pal.deco] || WAR_LOOK.ash, seed = level * 7919 + 13, W = WAR_TW, N = W * WAR_TH;
  const h = fbm(W, 4, 6, seed, 0.55), rg = fbm(W, 8, 4, seed + 1, 0.5), cl = fbm(W, 4, 5, seed + 2, 0.58), sp = fbm(W, 16, 3, seed + 3, 0.6);
  const rgb = new Uint8Array(N * 3), glow = new Uint8Array(N), occ = new Uint8Array(N), our = new Uint8Array(N), tithe = warFaction(level) !== 'bugs', lum = inf.pal.deco === 'ash' ? 0.03 : 0.016;
  for (let y = 0, i = 0; y < WAR_TH; y++) for (let x = 0; x < W; x++, i++) {
    const v = clamp((h[i] - 0.3) * 2.3, 0, 0.999) * 3, a = v | 0, t = v - a, A = L.ramp[a], B = L.ramp[a + 1];
    const x1 = y * W + ((x + 2) % W), up = Math.min(WAR_TH - 1, y + 2) * W + x, rel = clamp((h[x1] - h[i]) * 5 + (h[up] - h[i]) * 5, -0.35, 0.45); // relief lit from the top left
    const crack = 1 - Math.min(1, Math.abs(rg[i] - 0.5) / lum), polar = clamp((Math.abs(y - 63.5) - 46) / 12, 0, 1) * (inf.pal.deco === 'frost' ? 0.9 : 0.25);
    const c = clamp((cl[i] - L.cover + 0.06) * 6, 0, 0.72);
    for (let k = 0; k < 3; k++) {
      let q = (A[k] + (B[k] - A[k]) * t) * (1 + rel * 1.5); q *= 1 - crack * 0.45; q += (245 - q) * polar * 0.8; rgb[i * 3 + k] = clamp(q + (L.cloud[k] - q) * c, 0, 255);
    }
    glow[i] = crack * (1 - c) * 255 * (inf.pal.deco === 'frost' ? 0.25 : clamp((sp[i] - 0.34) * 4, 0, 1));
    const lat = Math.abs(y - 63.5) < 52, hot = clamp((sp[i] - 0.6) * 9, 0, 1);
    occ[i] = !lat ? 0 : tithe ? ((x % 16 === 0 || y % 16 === 0) && cl[(i + 777) % N] > 0.48 ? 200 : 0) + (hot > 0.6 && x % 4 < 2 && y % 4 < 2 ? 55 : 0) : hot * 255;
    our[i] = lat && hot > 0.15 && (x * 7 + y * 13) % 5 < 2 ? 255 : 0;
  }
  S = { rgb, glow, occ, our, gc: L.glow, tithe };
  WARSCN.surf.set(level, S); if (WARSCN.surf.size > 26) WARSCN.surf.delete(WARSCN.surf.keys().next().value);
  return S;
}
/* sphere lookup for a ball D px wide: which surface row and column each pixel shows, and how it is lit */
function warLut(D) {
  let T = WARSCN.lut.get(D); if (T) return T;
  const n = D * D, u = new Int16Array(n).fill(-1), row = new Uint8Array(n), lit = new Float32Array(n), al = new Uint8Array(n), R = D / 2, tilt = 0.3, ct = Math.cos(tilt), st = Math.sin(tilt);
  for (let j = 0, i = 0; j < D; j++) for (let k = 0; k < D; k++, i++) {
    const X = (k + 0.5 - R) / (R - 0.5), Y = (j + 0.5 - R) / (R - 0.5), rr = X * X + Y * Y, d = Math.sqrt(rr) * (R - 0.5); if (d > R) continue;
    const Z = Math.sqrt(Math.max(0, 1 - rr)), x = X * ct + Y * st, y = Y * ct - X * st; // the axis leans to the right
    u[i] = Math.round((Math.atan2(x, Z) / TAU + 0.5) * WAR_TW) % WAR_TW; row[i] = clamp((Math.asin(clamp(y, -1, 1)) / Math.PI + 0.5) * WAR_TH, 0, WAR_TH - 1);
    const n1 = X * -0.62 + Y * -0.5 + Z * 0.6; lit[i] = clamp(n1 * 1.25 + 0.14, 0.05, 1.1) * (0.72 + 0.28 * Z); al[i] = clamp((R - d) * 255, 0, 255);
  }
  T = { u, row, lit, al }; WARSCN.lut.set(D, T); if (WARSCN.lut.size > 8) WARSCN.lut.delete(WARSCN.lut.keys().next().value);
  return T;
}
/* mode: 'foe' (occupied), 'ours' (liberated) or 'far' (locked: dim, no colour of its own) */
function warBall(id, level, D, rot, mode) {
  let B = WARSCN.ball.get(id);
  if (!B || B.D !== D) { const c = document.createElement('canvas'); c.width = c.height = D; const g = c.getContext('2d'); B = { D, c, g, im: g.createImageData(D, D), key: '' }; WARSCN.ball.set(id, B); }
  const off = ((Math.round(rot) % WAR_TW) + WAR_TW) % WAR_TW, key = level + '|' + off + '|' + mode; if (B.key === key) return B.c;
  B.key = key;
  const S = warSurface(level), T = warLut(D), o = B.im.data, C = mode === 'ours' ? [120, 214, 255] : S.tithe ? [255, 84, 66] : [255, 150, 50], M = mode === 'ours' ? S.our : S.occ;
  for (let i = 0, n = D * D; i < n; i++) {
    const a = T.al[i], p = i * 4; if (!a || T.u[i] < 0) { o[p + 3] = 0; continue; }
    const s = T.row[i] * WAR_TW + ((T.u[i] + off) % WAR_TW), l = T.lit[i], nt = 1 - l * 0.6, g = S.glow[s] / 255 * nt, m = M[s] / 255 * nt * (mode === 'far' ? 0.45 : 0.95);
    let r = S.rgb[s * 3] * l, gg = S.rgb[s * 3 + 1] * l, b = S.rgb[s * 3 + 2] * l;
    r += S.gc[0] * g; gg += S.gc[1] * g; b += S.gc[2] * g;
    if (mode === 'far') { const y = (r * 0.4 + gg * 0.4 + b * 0.2) * 0.5; r = y + r * 0.22; gg = y + gg * 0.22; b = y * 1.12 + b * 0.22; }
    o[p] = Math.min(255, r + C[0] * m); o[p + 1] = Math.min(255, gg + C[1] * m); o[p + 2] = Math.min(255, b + C[2] * m); o[p + 3] = a;
  }
  B.g.putImageData(B.im, 0, 0); return B.c;
}
/* the turning globe on the selected-planet card */
function warCardGlobe(cv, pl, ours, t, calm) {
  if (!pl) return;
  const q = Math.min(2.5, (window.devicePixelRatio || 1) * uiK()), D = Math.round(cv.clientWidth * q); if (!D) return;
  if (cv.width !== D) cv.width = cv.height = D;
  const g = cv.getContext('2d'), d = Math.round(D * 0.84), m = (D - d) / 2, st = cv.dataset.st, inf = warInfo(pl.level), hz = st === 'liberated' ? '79,195,255' : pl.boss ? '255,74,58' : inf.pal.haze;
  g.clearRect(0, 0, D, D);
  const gl = g.createRadialGradient(D / 2, D / 2, d * 0.47, D / 2, D / 2, D * 0.5); gl.addColorStop(0, 'rgba(' + hz + ',.55)'); gl.addColorStop(1, 'rgba(' + hz + ',0)'); g.fillStyle = gl; g.fillRect(0, 0, D, D);
  g.drawImage(warBall('card', pl.level, d, calm ? pl.i * 40 : t * 7 + pl.i * 40, ours ? 'ours' : st === 'locked' ? 'far' : 'foe'), m, m);
}

/* ---------- which war to show: the real one, or its state before the win while the animation runs ---------- */
function warFxLive(w) { const f = WARFX.pending || WARFX.run; return f && (f.freed ? f.s === w.s - 1 : f.s === w.s && w.p[f.i] >= 100) ? f : null; }
/* the sector the table shows: the one you just freed stays up until you dismiss it */
function warShown() {
  const w = warState(), f = warFxLive(w);
  if (!f) { WARFX.pending = WARFX.run = null; return { w, P: warPlanets(w.s), freed: false }; }
  if (f.freed) return { w: { v: 2, s: f.s, p: warPlanets(f.s).map(() => 100), n: 0 }, P: warPlanets(f.s), freed: true };
  return { w, P: warPlanets(w.s), freed: false };
}
function warSceneView(w, P) {
  if (WARFX.pending) { WARFX.run = Object.assign({ t0: 0, stage: 0 }, WARFX.pending); WARFX.pending = null; }
  const f = warFxLive(warState()); return { p: w.p, s: w.s, fx: f && f.s === w.s ? f : null };
}
/* the look of a planet right now: 'liberated' | 'contested' | 'locked' */
function warLook(V, w, P, i, stage) {
  const f = V.fx;
  if (f && stage < 3) { if (i === f.i && stage < 1) return 'contested'; if (f.opened.includes(i) && stage < 2) return 'locked'; }
  return warStateOf(w, P, i);
}

/* ---------- drawing ---------- */
function warLanePath(g, v, A, B) {
  const ax = v.x(A), ay = v.y(A), bx = v.x(B), by = v.y(B);
  g.moveTo(ax, ay);
  if (A.path !== B.path) g.bezierCurveTo(ax - 52 * v.sx, lerp(ay, by, 0.3), bx - 52 * v.sx, lerp(ay, by, 0.7), bx, by);
  else g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + (A.path ? 1 : -1) * 13 * v.sy * (A.k % 2 ? 1 : -1), bx, by);
}
function warLaneAt(v, A, B, f) { // point and heading on a lane
  const ax = v.x(A), ay = v.y(A), bx = v.x(B), by = v.y(B), u = 1 - f;
  if (A.path !== B.path) { const cx = ax - 52 * v.sx, dx = bx - 52 * v.sx, cy = lerp(ay, by, 0.3), dy = lerp(ay, by, 0.7);
    return [u * u * u * ax + 3 * u * u * f * cx + 3 * u * f * f * dx + f * f * f * bx, u * u * u * ay + 3 * u * u * f * cy + 3 * u * f * f * dy + f * f * f * by,
      Math.atan2(u * u * (cy - ay) + 2 * u * f * (dy - cy) + f * f * (by - dy), u * u * (cx - ax) + 2 * u * f * (dx - cx) + f * f * (bx - dx))]; }
  const mx = (ax + bx) / 2, my = (ay + by) / 2 + (A.path ? 1 : -1) * 13 * v.sy * (A.k % 2 ? 1 : -1);
  return [u * u * ax + 2 * u * f * mx + f * f * bx, u * u * ay + 2 * u * f * my + f * f * by, Math.atan2(u * (my - ay) + f * (by - my), u * (mx - ax) + f * (bx - mx))];
}
/* space: a low-res cloud tinted by who holds it (their colours to the right, ours behind the front) */
function warNebula(s) {
  if (WARSCN.neb && WARSCN.nebS === s) return WARSCN.neb;
  const c = document.createElement('canvas'), W = 128; c.width = W; c.height = 64; const g = c.getContext('2d'), im = g.createImageData(W, 64), a = fbm(W, 4, 5, s * 53 + 5, 0.58), b = fbm(W, 4, 4, s * 53 + 9, 0.6);
  for (let y = 0, i = 0; y < 64; y++) for (let x = 0; x < W; x++, i++) {
    const n = clamp((a[i] - 0.38) * 2.4, 0, 1), m = clamp((b[i] - 0.4) * 2.4, 0, 1), foe = clamp((x / W - 0.3) * 1.5, 0, 1), up = clamp(1.25 - y / 32, 0, 1), dn = clamp(y / 32 - 0.75, 0, 1), us = clamp(0.75 - x / W, 0, 1);
    im.data.set([6 + n * foe * (up * 92 + dn * 96) + us * m * 10, 9 + n * foe * (up * 44 + dn * 16) + us * m * 34, 17 + n * foe * (up * 6 + dn * 22) + us * m * 62 + m * 8, 255], i * 4);
  }
  g.putImageData(im, 0, 0); WARSCN.neb = c; WARSCN.nebS = s; return c;
}
/* the still layer: space, both fronts' territory, resting lanes, rings, badges and names */
function warStill(q, v, V, w, P, looks, stage) {
  const key = [q, v.cw, v.ch, w.s, looks.join(), stage, SAVE.level, JSON.stringify(SAVE.medals || {}), document.fonts && document.fonts.status].join('|');
  if (WARSCN.key === key && WARSCN.still) return WARSCN.still;
  const c = WARSCN.still || (WARSCN.still = document.createElement('canvas')); c.width = Math.round(v.cw * q); c.height = Math.round(v.ch * q); WARSCN.key = key;
  const g = c.getContext('2d'), { cw, ch, sx } = v, font = '"Barlow Condensed", sans-serif', fs = Math.round(clamp(v.R * 0.62, 12.5, 21)), small = Math.max(12, fs - 2);
  g.setTransform(q, 0, 0, q, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(warNebula(w.s), 0, 0, cw, ch);
  const r = mulberry32(w.s * 31 + 7);
  for (let i = 0; i < 260; i++) { const z = r(); g.globalAlpha = 0.12 + z * z * 0.7; g.fillStyle = r() < 0.2 ? '#ffd9b0' : '#dfe8ff'; const e = 0.5 + z * z * z * 1.5; g.fillRect(r() * cw, r() * ch, e, e); }
  g.globalAlpha = 1;
  for (let path = 0; path < 2; path++) { // territory
    const F = WAR_PATHS[path], row = P.filter(pl => pl.path === path), y = v.fy(path), h = v.R * 3.1, x0 = 150 * sx, x1 = cw - 18 * sx, won = row.filter(pl => looks[pl.i] === 'liberated').length;
    const fx = won >= CAMP_N ? x1 : won ? (v.x(row[won - 1]) + v.x(row[won])) / 2 : Math.max(x0, v.x(row[0]) - v.R * 2.2); // the front line
    const ours = g.createLinearGradient(x0, 0, fx, 0); ours.addColorStop(0, 'rgba(79,195,255,0)'); ours.addColorStop(1, 'rgba(79,195,255,.13)');
    if (won) { g.fillStyle = ours; g.fillRect(x0, y - h / 2, fx - x0, h); }
    if (won < CAMP_N) {
      const foe = g.createLinearGradient(fx, 0, x1, 0); foe.addColorStop(0, warRgba(F.col, 0.2)); foe.addColorStop(0.25, warRgba(F.col, 0.07)); foe.addColorStop(1, warRgba(F.col, 0.17)); g.fillStyle = foe; g.fillRect(fx, y - h / 2, x1 - fx, h);
      g.save(); g.beginPath(); g.rect(fx, y - h / 2, x1 - fx, h); g.clip(); g.strokeStyle = warRgba(F.col, 0.1); g.lineWidth = 1; g.beginPath(); // their mark on it: cells for the Swarm, a ledger grid for the Tithe
      if (path) for (let x = fx - h; x < x1; x += 14) { g.moveTo(x, y + h / 2); g.lineTo(x + h, y - h / 2); }
      else for (let i = 0; i < 90; i++) { const x = fx + r() * (x1 - fx), yy = y + (r() - 0.5) * h, e = 3 + r() * r() * 20; g.moveTo(x + e, yy); g.ellipse(x, yy, e, e * 0.72, 0, 0, TAU); }
      g.stroke(); g.restore();
      const px = fx, st = h / 9; g.strokeStyle = warRgba(F.col, 0.9); g.lineWidth = 2; g.shadowColor = F.col; g.shadowBlur = 8 * q; g.beginPath(); // the line itself
      for (let k = 0; k <= 9; k++) { const X = px + (k % 2 ? 5 : -5), Y = y - h / 2 + k * st; if (k) g.lineTo(X, Y); else g.moveTo(X, Y); } g.stroke(); g.shadowBlur = 0;
    }
    g.strokeStyle = warRgba(F.col, 0.3); g.lineWidth = 1; g.setLineDash([3, 6]); g.beginPath(); g.moveTo(fx, y - h / 2); g.lineTo(x1, y - h / 2); g.moveTo(fx, y + h / 2); g.lineTo(x1, y + h / 2); g.stroke();
    g.strokeStyle = 'rgba(79,195,255,.3)'; g.beginPath(); g.moveTo(x0, y - h / 2); g.lineTo(fx, y - h / 2); g.moveTo(x0, y + h / 2); g.lineTo(fx, y + h / 2); if (won) g.stroke(); g.setLineDash([]);
    g.textAlign = 'left'; warFactionIcon(g, 26 * sx, y - fs * 0.35, fs * 0.58, F.f);
    g.font = '700 ' + (fs + 2) + 'px ' + font; g.fillStyle = won >= CAMP_N ? '#7fd4ff' : F.col; g.fillText(F.front.toUpperCase(), 42 * sx, y);
    g.font = '600 ' + small + 'px ' + font; g.fillStyle = '#b9c4d6'; g.fillText(won >= CAMP_N ? 'FRONT LIBERATED' : won + '/' + CAMP_N + ' LIBERATED', 42 * sx, y + small + 3);
  }
  for (const [a, b] of P.lanes) { // resting lanes: ours solid, theirs a faint trail (the moving part is drawn live)
    const la = looks[a] === 'liberated', lb = looks[b] === 'liberated';
    g.beginPath(); warLanePath(g, v, P[a], P[b]);
    if (la && lb) { g.strokeStyle = 'rgba(79,195,255,.16)'; g.lineWidth = 8; g.stroke(); g.strokeStyle = 'rgba(79,195,255,.75)'; g.lineWidth = 2.2; g.stroke(); }
    else if (la && looks[b] === 'contested') { g.strokeStyle = 'rgba(255,210,60,.14)'; g.lineWidth = 7; g.stroke(); }
    else { g.setLineDash([2, 6]); g.strokeStyle = warRgba(WAR_PATHS[P[b].path].col, 0.5); g.lineWidth = 1.5; g.stroke(); g.setLineDash([]); }
  }
  g.textAlign = 'center'; g.lineJoin = 'round';
  for (const pl of P) {
    const x = v.x(pl), y = v.y(pl), R = v.r(pl), st = looks[pl.i], inf = warInfo(pl.level), boss = pl.boss && st !== 'liberated', col = st === 'liberated' ? '79,195,255' : boss ? '255,64,44' : st === 'contested' ? '255,210,60' : '150,162,182';
    const hr = R * (boss ? 2.5 : st === 'locked' ? 1.35 : 2.1), gl = g.createRadialGradient(x, y, R * 0.8, x, y, hr); gl.addColorStop(0, 'rgba(' + col + ',' + (boss ? 0.42 : st === 'locked' ? 0.12 : 0.3) + ')'); gl.addColorStop(1, 'rgba(' + col + ',0)'); g.fillStyle = gl; g.fillRect(x - hr, y - hr, hr * 2, hr * 2);
    g.strokeStyle = 'rgba(' + col + ',' + (st === 'locked' && !boss ? 0.45 : 0.95) + ')'; g.lineWidth = st === 'locked' && !boss ? 1.3 : 2.2; if (st === 'locked') g.setLineDash([3, 4]); g.beginPath(); g.arc(x, y, R + 5, 0, TAU); g.stroke(); g.setLineDash([]);
    if (boss) { g.lineWidth = 2; for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, e = k % 6 ? 5 : 11; g.beginPath(); g.moveTo(x + Math.cos(a) * (R + 9), y + Math.sin(a) * (R + 9)); g.lineTo(x + Math.cos(a) * (R + 9 + e), y + Math.sin(a) * (R + 9 + e)); g.stroke(); } }
    const up = pl.path === 0, gap = boss ? 22 : pl.level === SAVE.level ? 23 : 13, /* clear of the turning reticle */ ny = up ? y - R - gap - small - 1 : y + R + gap + fs * 0.8, name = inf.name.toUpperCase();
    g.font = '700 ' + (pl.boss ? fs + 2 : fs) + 'px ' + font; g.strokeStyle = 'rgba(4,7,12,.85)'; g.lineWidth = 4; g.fillStyle = st === 'locked' && !boss ? '#a3adbf' : '#f4f7fb'; g.strokeText(name, x, ny); g.fillText(name, x, ny);
    g.font = '700 ' + small + 'px ' + font; const sub = boss ? 'BOSS · ' + (inf.boss || 'COLOSSUS').toUpperCase() : st === 'locked' ? 'LOCKED' : st === 'liberated' ? 'LIBERATED' : 'MISSION ' + pl.level;
    g.fillStyle = boss ? '#ff8a72' : st === 'locked' ? '#8d98ad' : st === 'liberated' ? '#7fd4ff' : '#ffd23c'; g.strokeText(sub, x, ny + small + 1); g.fillText(sub, x, ny + small + 1);
  }
  { const P0 = P[0], dx = 66 * sx, dy = (v.y(P0) + v.fy(1)) / 2, s = v.R * 1.25; // the destroyer and its drop lane
    g.strokeStyle = 'rgba(120,205,255,.4)'; g.lineWidth = 1.4; g.setLineDash([3, 5]); g.beginPath(); g.moveTo(dx + s * 0.6, dy - s * 0.5); g.quadraticCurveTo(v.x(P0) - v.R * 2, dy - s, v.x(P0) - v.R * 0.8, v.y(P0) + v.R + 6); g.stroke(); g.setLineDash([]);
    warShip(g, dx, dy, s); g.font = '600 ' + small + 'px ' + font; g.fillStyle = '#a9bdd8'; g.fillText('DESTROYER', dx, dy + s * 0.5 + small + 4); }
  return c;
}
const WAR_MEDAL = { gold: ['#ffe08a', '#c88a10'], silver: ['#f2f6fb', '#8995a5'], bronze: ['#eab07c', '#8a4e22'] };
function warBadge(g, x, y, r, st, medal) { // bottom right of a globe: won or locked; bottom left: the best medal
  if (st !== 'contested') {
    g.fillStyle = st === 'liberated' ? '#1d8fce' : '#2a3140'; g.strokeStyle = '#05080f'; g.lineWidth = 2; g.beginPath(); g.arc(x + r * 0.76, y + r * 0.76, Math.max(8, r * 0.36), 0, TAU); g.fill(); g.stroke();
    if (st === 'liberated') warCheck(g, x + r * 0.76, y + r * 0.76, Math.max(5, r * 0.2)); else warLock(g, x + r * 0.76, y + r * 0.72, Math.max(4.4, r * 0.18));
  }
  const m = WAR_MEDAL[medal]; if (!m) return;
  const mx = x - r * 0.76, my = y + r * 0.76, q = Math.max(7, r * 0.32); g.fillStyle = m[1]; g.strokeStyle = '#05080f'; g.lineWidth = 2; g.beginPath(); g.arc(mx, my, q, 0, TAU); g.stroke(); g.fill();
  g.fillStyle = m[0]; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k / 10 * TAU, e = q * (k % 2 ? 0.36 : 0.8); g.lineTo(mx + Math.cos(a) * e, my + Math.sin(a) * e); } g.fill();
}
function drawWarScene(g, q, v, V, w, P, now, hi, focus, calm) {
  const f = V.fx; let T = 99, stage = 3;
  if (f) { // the liberation animation (skipped with reduced motion)
    if (!f.t0) f.t0 = now; T = calm ? 99 : now - f.t0; stage = T < WARFX_T.flip ? 0 : T < WARFX_T.open ? 1 : T < WARFX_T.end ? 2 : 3;
    if (stage > f.stage) { f.stage = stage; if (stage === 1) AU.play('done'); else if (stage === 2 && f.opened.length) AU.play('lock'); }
    if (stage === 3 && !f.freed) WARFX.run = V.fx = null;
  }
  const looks = P.map(pl => warLook(V, w, P, pl.i, stage)), t = calm ? 0 : now;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(warStill(q, v, V, w, P, looks, stage), 0, 0);
  g.setTransform(q, 0, 0, q, 0, 0);
  // supply lines: ours run up to the front, theirs come down from the boss world
  for (const [a, b] of P.lanes) {
    const A = P[a], B = P[b], la = looks[a] === 'liberated', lb = looks[b] === 'liberated', next = la && looks[b] === 'contested', len = Math.hypot(v.x(A) - v.x(B), v.y(A) - v.y(B)), seed = a * 0.37 + b * 0.61;
    if (la && (lb || next)) {
      let reach = 1; if (f && a === f.i && f.opened.includes(b) && T < WARFX_T.open) reach = 0;
      if (reach) { g.setLineDash(next ? [9, 8] : [3, 15]); g.lineDashOffset = -t * (next ? 22 : 34); g.strokeStyle = next ? '#ffd23c' : '#d8f2ff'; g.lineWidth = next ? 2.6 : 2.2; g.beginPath(); warLanePath(g, v, A, B); g.stroke(); g.setLineDash([]); }
      if (reach && !calm) for (let k = 0; k < 2; k++) { const u = (t * 26 / len + seed + k * 0.5) % 1, [x, y, d] = warLaneAt(v, A, B, u), al = Math.min(1, u * 6, (1 - u) * 6); warArrow(g, x, y, d, 5.5, next ? '#fff1b8' : '#eaf8ff', al); }
    } else if (!calm && A.path === B.path) { const u = 1 - (t * 13 / len + seed) % 1, [x, y, d] = warLaneAt(v, A, B, u); warArrow(g, x, y, d + Math.PI, 4.5, WAR_PATHS[B.path].col, 0.8 * Math.min(1, u * 6, (1 - u) * 6)); }
    if (f && a === f.i && f.opened.includes(b) && T >= WARFX_T.lane && T < WARFX_T.open) { // lighting up
      const u = (T - WARFX_T.lane) / (WARFX_T.open - WARFX_T.lane); g.strokeStyle = '#ffe58a'; g.lineWidth = 3.5; g.lineCap = 'round'; g.shadowColor = '#ffd23c'; g.shadowBlur = 12 * q; g.beginPath();
      for (let k = 0; k <= 24; k++) { const [x, y] = warLaneAt(v, A, B, u * k / 24); if (k) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); g.shadowBlur = 0; g.lineCap = 'butt';
    }
  }
  // globes: one turns per picture (all of them until each has a sprite)
  const list = P.filter(pl => looks[pl.i] !== 'locked'); WARSCN.turn = (WARSCN.turn + 1) % Math.max(1, list.length); const mover = list[WARSCN.turn];
  for (const pl of P) {
    const x = v.x(pl), y = v.y(pl), R = v.r(pl), st = looks[pl.i], D = Math.round(R * 2 * q), id = 'm' + pl.i, B0 = WARSCN.ball.get(id), mode = st === 'liberated' ? 'ours' : st === 'locked' ? 'far' : 'foe';
    let rot = pl.i * 47; if (st !== 'locked' && !calm) rot = pl === mover || !B0 || B0.rot == null || !B0.key.endsWith(mode) ? pl.i * 47 + t * 3.2 : B0.rot;
    const im = warBall(id, pl.level, D, rot, mode); WARSCN.ball.get(id).rot = rot;
    let sq = 1; if (f && pl.i === f.i && T < WARFX_T.flip + 0.45) sq = Math.abs(Math.cos(clamp((T - WARFX_T.flip + 0.45) / 0.9, 0, 1) * Math.PI)); // turns over
    g.drawImage(im, x - R * sq, y - R, R * 2 * sq, R * 2);
    if (pl.boss && st !== 'liberated') { // the skull burns, and rings go out from it
      const b = 0.75 + 0.25 * Math.sin(t * 2.2 + pl.i), u = (t * 0.45 + pl.path * 0.5) % 1; g.fillStyle = 'rgba(20,2,2,.42)'; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
      if (!calm) { g.strokeStyle = 'rgba(255,74,58,' + (1 - u) * (st === 'locked' ? 0.45 : 0.9) + ')'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, R * (1.2 + u * 0.75), 0, TAU); g.stroke(); }
      g.save(); g.shadowColor = '#ff3a22'; g.shadowBlur = 14 * q * b; warSkull(g, x, y + R * 0.1, R * 0.52, st === 'locked' ? '#e9b9ad' : '#fff0ea'); g.restore();
    }
    if (st === 'contested' && !pl.boss) for (let k = 0; k < 6; k++) { // what still holds it, in orbit
      const a = t * (0.5 + k * 0.06) + k * 1.05 + pl.i, e = R * (1.42 + 0.1 * (k % 3)), X = x + Math.cos(a) * e, Y = y + Math.sin(a) * e * 0.42; if (Math.sin(a) < 0 && Math.abs(X - x) < R) continue;
      g.fillStyle = WAR_PATHS[pl.path].col; if (pl.path) g.fillRect(X - 1.8, Y - 1.8, 3.6, 3.6); else { g.beginPath(); g.arc(X, Y, 1.9, 0, TAU); g.fill(); }
    }
    if (!(pl.boss && st === 'locked')) warBadge(g, x, y, R, st, SAVE.medals && SAVE.medals[pl.level]);
    if (pl.level === SAVE.level && w.s === (SAVE.sector || 1)) { // drop reticle on the planet you deploy to
      const e = R + (pl.boss ? 25 : 14) + Math.sin(t * 3) * 1.5; g.save(); g.translate(x, y); g.rotate(t * 0.5); g.strokeStyle = '#ffd23c'; g.lineWidth = 2.6;
      for (let k = 0; k < 4; k++) { g.rotate(TAU / 4); g.beginPath(); g.arc(0, 0, e, -0.34, 0.34); g.moveTo(e + 1, 0); g.lineTo(e + 7, 0); g.stroke(); }
      g.restore();
    }
    if (pl.i === hi && (focus || pl.level !== SAVE.level)) { const e = R + (pl.boss ? 25 : 14); g.strokeStyle = '#fff'; g.lineWidth = 1.8; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.moveTo(x + a * e, y + b * (e - 9)); g.lineTo(x + a * e, y + b * e); g.lineTo(x + a * (e - 9), y + b * e); g.stroke(); } }
    if (f && !f.freed) { // shock rings of the animation
      const s0 = pl.i === f.i ? WARFX_T.flip : f.opened.includes(pl.i) ? WARFX_T.open : 99, u = (T - s0) / 1.1;
      if (u > 0 && u < 1) { const c = pl.i === f.i ? '110,214,255' : '255,214,80'; g.strokeStyle = 'rgba(' + c + ',' + (1 - u) + ')'; for (const m of [1, 0.6]) { g.lineWidth = 5 * (1 - u) * m; g.beginPath(); g.arc(x, y, R * (1 + u * 2.6 * m), 0, TAU); g.stroke(); } g.fillStyle = 'rgba(' + c + ',' + 0.55 * (1 - u) * (1 - u) + ')'; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill(); }
    }
  }
}
function warArrow(g, x, y, a, r, col, al) { g.save(); g.translate(x, y); g.rotate(a); g.globalAlpha = Math.max(0, al); g.fillStyle = col; g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.8, r * 0.62); g.lineTo(-r * 0.35, 0); g.lineTo(-r * 0.8, -r * 0.62); g.closePath(); g.fill(); g.restore(); }
