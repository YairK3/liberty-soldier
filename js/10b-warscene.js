/* ===================== the war map's picture =====================
   Drawn on #warMap by 10f-mission about 30 times a second, less on low graphics, only on a change with reduced motion.
   - Globes: every planet has a small surface (warSurface: colour, relief, clouds and two glow masks from its biome's
     colours) that is wrapped round a sphere through a lookup table (warBall). Each picture turns one globe a little; the
     rest are sprites. The glow masks show on the night side: lava or resin, then the occupier (nests or Tithe grids) or,
     once liberated, our own lights.
   - Marks: a check = liberated, a padlock and a dim globe = locked, a skull = boss world, a white ring = open, the amber
     ring = where you drop. Only the hovered planet carries its name (the picked one's is on the panel).
   - Space, the front signs and resting lanes stand still in one cached layer, WARSCN.still.
   - Coming back after a win plays WARFX: the planet turns over to our side, the supply line lights up to the next world
     and its lock opens; both fronts done shows the finished sector until you move on.
   All in the canvas's own px (warView); q = device px per canvas px. */
const WARSCN = { surf: new Map(), lut: new Map(), ball: new Map(), still: null, key: '', turn: 0, neb: null, nebS: 0 };
const WARFX = { pending: null, run: null };
const WARFX_T = { flip: 0.7, lane: 1.5, open: 2.6, end: 4 }; // seconds after the map opens

/* where things are: x(pl), y(pl), r(pl). side = px on the right kept clear for the planet panel */
function warView(cw, ch, side) {
  const sign = clamp(cw * 0.06, 52, 92), R = clamp(Math.min((cw - side - sign) * 0.046, ch * 0.078), 15, 62), B = R * 1.45, x0 = 28 + sign + R, x1 = Math.max(x0 + 200, cw - side - B * 1.45);
  const P0 = warPlanets(1), ax = 200, bx = P0[CAMP_N - 1].x, sy = ch / 400 * 1.5, fy = path => ch * (path ? 0.7 : 0.29);
  return { cw, ch, R, sign, x: pl => x0 + (pl.x - ax) / (bx - ax) * (x1 - x0), y: pl => fy(pl.path) + (pl.y - WAR_PATHS[pl.path].y) * sy, r: pl => (pl.boss ? B : R), fy };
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
  const rnd = mulberry32(seed + 4), rgb = new Uint8Array(N * 3), glow = new Uint8Array(N), occ = new Uint8Array(N), our = new Uint8Array(N), tithe = warFaction(level) !== 'bugs', lum = inf.pal.deco === 'ash' ? 0.03 : 0.016;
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
    our[i] = lat && hot > 0.1 && rnd() < 0.16 + hot * 0.2 ? 70 + rnd() * 185 : 0; // towns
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
    const s = T.row[i] * WAR_TW + ((T.u[i] + off) % WAR_TW), l = T.lit[i], nt = 1 - l * 0.6, g = S.glow[s] / 255 * nt, m = M[s] / 255 * (mode === 'ours' ? clamp(1.25 - l * 2, 0, 1) : nt * (mode === 'far' ? 0.45 : 0.95));
    let r = S.rgb[s * 3] * l, gg = S.rgb[s * 3 + 1] * l, b = S.rgb[s * 3 + 2] * l;
    r += S.gc[0] * g; gg += S.gc[1] * g; b += S.gc[2] * g;
    if (mode === 'far') { const y = (r * 0.4 + gg * 0.4 + b * 0.2) * 0.5; r = y + r * 0.22; gg = y + gg * 0.22; b = y * 1.12 + b * 0.22; }
    o[p] = Math.min(255, r + C[0] * m); o[p + 1] = Math.min(255, gg + C[1] * m); o[p + 2] = Math.min(255, b + C[2] * m); o[p + 3] = a;
  }
  B.g.putImageData(B.im, 0, 0); return B.c;
}
/* the turning globe on the planet panel */
function warCardGlobe(cv, pl, ours, t, calm) {
  const q = Math.min(2.5, (window.devicePixelRatio || 1) * uiK()), D = Math.round(cv.clientWidth * q); if (!pl || !D) return;
  if (cv.width !== D) cv.width = cv.height = D;
  const g = cv.getContext('2d'); g.clearRect(0, 0, D, D); g.drawImage(warBall('card', pl.level, D, calm ? pl.i * 40 : t * 7 + pl.i * 40, ours ? 'ours' : 'foe'), 0, 0);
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
/* a lane's control points: along a front it sags a little, between the fronts it bows out to the left */
function warLaneCtl(v, A, B) {
  const ax = v.x(A), ay = v.y(A), bx = v.x(B), by = v.y(B), bow = v.R * 0.9, sag = (A.path ? 1 : -1) * v.ch * 0.03 * (A.k % 2 ? 1 : -1);
  return A.path !== B.path ? [ax, ay, ax - bow, lerp(ay, by, 0.3), bx - bow, lerp(ay, by, 0.7), bx, by] : [ax, ay, lerp(ax, bx, 0.33), lerp(ay, by, 0.33) + sag, lerp(ax, bx, 0.67), lerp(ay, by, 0.67) + sag, bx, by];
}
function warLanePath(g, v, A, B) { const c = warLaneCtl(v, A, B); g.moveTo(c[0], c[1]); g.bezierCurveTo(c[2], c[3], c[4], c[5], c[6], c[7]); }
function warLaneAt(v, A, B, f) { // a point on a lane
  const c = warLaneCtl(v, A, B), u = 1 - f, a = u * u * u, b = 3 * u * u * f, d = 3 * u * f * f, e = f * f * f;
  return [a * c[0] + b * c[2] + d * c[4] + e * c[6], a * c[1] + b * c[3] + d * c[5] + e * c[7]];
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
/* the still layer: space, each front's sign, resting lanes and the planets' glow */
function warStill(q, v, w, P, looks) {
  const key = [q, v.cw, v.ch, v.R, v.x(P[5]), w.s, looks.join()].join('|');
  if (WARSCN.key === key && WARSCN.still) return WARSCN.still;
  const c = WARSCN.still || (WARSCN.still = document.createElement('canvas')); c.width = Math.round(v.cw * q); c.height = Math.round(v.ch * q); WARSCN.key = key;
  const g = c.getContext('2d'), { cw, ch } = v;
  g.setTransform(q, 0, 0, q, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(warNebula(w.s), 0, 0, cw, ch);
  const r = mulberry32(w.s * 31 + 7);
  for (let i = 0; i < 260; i++) { const z = r(); g.globalAlpha = 0.1 + z * z * 0.55; g.fillStyle = r() < 0.2 ? '#ffd9b0' : '#dfe8ff'; const e = 0.5 + z * z * z * 1.5; g.fillRect(r() * cw, r() * ch, e, e); }
  g.globalAlpha = 1;
  for (let path = 0; path < 2; path++) { // who holds the front
    const e = v.sign * 0.25; warFactionIcon(g, 28 + e, v.fy(path), e, WAR_PATHS[path].f);
  }
  for (const [a, b] of P.lanes) { // ours solid, theirs a faint trail; the way to an open world is drawn live
    const la = looks[a] === 'liberated';
    if (la && looks[b] === 'contested') continue;
    g.beginPath(); warLanePath(g, v, P[a], P[b]);
    if (la && looks[b] === 'liberated') { g.strokeStyle = 'rgba(79,195,255,.14)'; g.lineWidth = 9; g.stroke(); g.strokeStyle = 'rgba(79,195,255,.7)'; g.lineWidth = 2.5; g.stroke(); }
    else { g.setLineDash([2, 8]); g.strokeStyle = 'rgba(163,174,203,.4)'; g.lineWidth = 2; g.stroke(); g.setLineDash([]); }
  }
  for (const pl of P) {
    const st = looks[pl.i], boss = pl.boss && st !== 'liberated'; if (st === 'locked' && !boss) continue;
    const x = v.x(pl), y = v.y(pl), R = v.r(pl), hr = R * (boss ? 2.2 : 1.9), col = st === 'liberated' ? '79,195,255' : boss ? '255,64,44' : '255,255,255', gl = g.createRadialGradient(x, y, R * 0.8, x, y, hr);
    gl.addColorStop(0, 'rgba(' + col + ',' + (boss ? (st === 'locked' ? 0.26 : 0.5) : st === 'liberated' ? 0.26 : 0.16) + ')'); gl.addColorStop(1, 'rgba(' + col + ',0)'); g.fillStyle = gl; g.fillRect(x - hr, y - hr, hr * 2, hr * 2);
  }
  return c;
}
function warBadge(g, x, y, r, st) { // bottom right of a globe: won or locked
  const e = Math.max(10, r * 0.34), X = x + r * 0.74, Y = y + r * 0.74; g.fillStyle = st === 'liberated' ? '#1d8fce' : '#2a3140'; g.strokeStyle = '#05080f'; g.lineWidth = 3; g.beginPath(); g.arc(X, Y, e, 0, TAU); g.stroke(); g.fill();
  if (st === 'liberated') warCheck(g, X, Y, e * 0.56); else warLock(g, X, Y - e * 0.08, e * 0.5);
}
function warName(g, v, pl, col) { // under the planet
  const fs = Math.round(clamp(v.R * 0.46, 16, 25)), x = v.x(pl), y = v.y(pl) + v.r(pl) + 17 + fs, name = warInfo(pl.level).name.toUpperCase();
  g.font = '700 ' + fs + 'px Rajdhani, "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(4,7,12,.9)'; g.lineWidth = 5; g.strokeText(name, x, y); g.fillStyle = col; g.fillText(name, x, y);
}
/* hov = the planet under the pointer (-1 none), sel = the picked one (-1 none), focus = the map has keyboard focus */
function drawWarScene(g, q, v, V, w, P, now, hov, sel, focus, calm) {
  const f = V.fx; let T = 99, stage = 3;
  if (f) { // the liberation animation (skipped with reduced motion)
    if (!f.t0) f.t0 = now; T = calm ? 99 : now - f.t0; stage = T < WARFX_T.flip ? 0 : T < WARFX_T.open ? 1 : T < WARFX_T.end ? 2 : 3;
    if (stage > f.stage) { f.stage = stage; if (stage === 1) AU.play('done'); else if (stage === 2 && f.opened.length) AU.play('lock'); }
    if (stage === 3 && !f.freed) WARFX.run = V.fx = null;
  }
  const looks = P.map(pl => warLook(V, w, P, pl.i, stage)), t = calm ? 0 : now;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.drawImage(warStill(q, v, w, P, looks), 0, 0);
  g.setTransform(q, 0, 0, q, 0, 0);
  for (const [a, b] of P.lanes) { // the way to an open world flows
    const A = P[a], B = P[b]; if (looks[a] !== 'liberated') continue;
    const lit = f && a === f.i && f.opened.includes(b) && T < WARFX_T.open;
    if (looks[b] === 'contested' && !lit) { g.setLineDash([10, 9]); g.lineDashOffset = -t * 16; g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2.5; g.beginPath(); warLanePath(g, v, A, B); g.stroke(); g.setLineDash([]); }
    if (lit && T >= WARFX_T.lane) { // lighting up
      const u = (T - WARFX_T.lane) / (WARFX_T.open - WARFX_T.lane); g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.lineCap = 'round'; g.shadowColor = '#9fdcff'; g.shadowBlur = 12 * q; g.beginPath();
      for (let k = 0; k <= 24; k++) { const [x, y] = warLaneAt(v, A, B, u * k / 24); if (k) g.lineTo(x, y); else g.moveTo(x, y); } g.stroke(); g.shadowBlur = 0; g.lineCap = 'butt';
    }
  }
  // globes: one turns per picture (all of them until each has a sprite)
  const list = P.filter(pl => looks[pl.i] !== 'locked'); WARSCN.turn = (WARSCN.turn + 1) % Math.max(1, list.length); const mover = list[WARSCN.turn];
  for (const pl of P) {
    const x = v.x(pl), y = v.y(pl), R = v.r(pl), st = looks[pl.i], D = Math.round(R * 2 * q), id = 'm' + pl.i, B0 = WARSCN.ball.get(id), mode = st === 'liberated' ? 'ours' : st === 'locked' ? 'far' : 'foe', locked = st === 'locked';
    let rot = pl.i * 47; if (!locked && !calm) rot = pl === mover || !B0 || B0.rot == null || !B0.key.endsWith(mode) ? pl.i * 47 + t * 3.2 : B0.rot;
    const im = warBall(id, pl.level, D, rot, mode); WARSCN.ball.get(id).rot = rot;
    let sq = 1; if (f && pl.i === f.i && T < WARFX_T.flip + 0.45) sq = Math.abs(Math.cos(clamp((T - WARFX_T.flip + 0.45) / 0.9, 0, 1) * Math.PI)); // turns over
    g.drawImage(im, x - R * sq, y - R, R * 2 * sq, R * 2);
    if (locked) { g.fillStyle = pl.boss ? 'rgba(16,3,4,.5)' : 'rgba(6,9,15,.55)'; g.beginPath(); g.arc(x, y, R + 0.5, 0, TAU); g.fill(); }
    if (pl.boss && st !== 'liberated') {
      if (!locked) { g.fillStyle = 'rgba(20,2,2,.42)'; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill(); }
      g.save(); g.shadowColor = '#ff3a22'; g.shadowBlur = locked ? 0 : (12 + 3 * Math.sin(t * 2.2)) * q; warSkull(g, x, y + R * 0.12, R * 0.56, locked ? '#b98a82' : '#fff0ea'); g.restore();
    }
    const on = pl.i === sel && !locked, ring = (r, col, wd) => { g.strokeStyle = col; g.lineWidth = wd; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); };
    if (on) { // where you drop
      g.save(); g.shadowColor = '#f5b82e'; g.shadowBlur = 16 * q; ring(R + 8, '#f5b82e', 4.5); g.restore();
      if (focus) ring(R + 14.5, '#fff', 2);
    } else if (pl.i === hov && !locked) ring(R + 7, '#fff', 3.5);
    else if (st === 'contested') ring(R + 6, pl.boss ? '#ff5a48' : 'rgba(255,255,255,.8)', 2.5);
    if (st === 'liberated' || pl.boss && locked) warBadge(g, x, y, R, st); else if (locked) warLock(g, x, y - R * 0.05, R * 0.27);
    if (pl.i === hov && !on) warName(g, v, pl, locked ? '#a3aecb' : '#fff');
    if (f && !f.freed) { // shock rings of the animation
      const s0 = pl.i === f.i ? WARFX_T.flip : f.opened.includes(pl.i) ? WARFX_T.open : 99, u = (T - s0) / 1.1;
      if (u > 0 && u < 1) { const c = pl.i === f.i ? '110,214,255' : '255,255,255'; for (const m of [1, 0.6]) ring(R * (1 + u * 2.6 * m), 'rgba(' + c + ',' + (1 - u) + ')', 5 * (1 - u) * m); g.fillStyle = 'rgba(' + c + ',' + 0.55 * (1 - u) * (1 - u) + ')'; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill(); }
    }
  }
}
