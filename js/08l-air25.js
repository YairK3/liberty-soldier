/* ===================== air25: weather and sky you can see on the ground, for the 2.5D camera =====================
   Looks only; the rules of the weather stay in 08b. Runs with the 2.5D light and effects (g25On in 08h), else every hook returns at once.
   The heavy part has no pass of its own: it fills SKY25.sky (and SKY25.map, the lie of the land), and the half-size air march of
   08g-sky25 draws it along with the fog and storms it already makes:
     mist   lies in trenches, craters and at the foot of cliffs up to a level of its own, lit by the light map (lamp, lava, nests, clouds)
     shaft  sun through the gaps of the cloud field; wx25Clouds lays the shadows of the same field over the light map (from atmSkyLight)
     aur    aurora: what its curtains cast on snow and fog at night
     snake  sand or snow running over the ground in gusts
     front  the wall a storm arrives behind, K.fx = where it stands along the wind
   Drawn here as quads of the sky atlas: spindrift off cliff edges, lightning, meteor showers, dying cinders, the spore bloom.
     wx25Clear (g25Clear) · wx25Update(dt) (g25Update) · wx25Queue (g25Queue: state and lights) · wx25Draw (g25Over) · wx25Glow(E) (g25Glow)
   Own random stream (wx25Rnd): the game's Math.random order never moves. Flashes scale with SAVE.acc.flash. */
const WX25 = { off: false, w: null, map: null, G: null, crest: [], dirty: null, dirtyT: 0, t: 0, rel: 0, camS: 0, front: false, build: 0, ion: 9, ionK: 0, bolts: [], next: 4, shoot: [], shootT: 3, burst: 0, seed: 7, quads: 0, fill: 0, puffN: 0 };
function wx25Rnd(a, b) { const s = WX25.seed = (WX25.seed + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; t = ((t ^ (t >>> 14)) >>> 0) / 4294967296; return a === undefined ? t : a + (b - a) * t; }
const WX25_KIT = { // mist: its colour and how much of it by day; sand: what the wind drags along
  hive: { mist: [0.76, 0.80, 0.70], day: 0.45, sand: [0.74, 0.58, 0.40], run: 0.26 },
  ash: { mist: [0.56, 0.50, 0.48], day: 0.4, k: 0.4, sand: [0.50, 0.45, 0.42], run: 0.36 },
  frost: { mist: [0.78, 0.86, 0.97], day: 0.5, sand: [0.86, 0.91, 0.98], run: 0.5 },
};
const wx25Kit = w => WX25_KIT[w.pal.deco] || WX25_KIT.ash;

/* ---------- the lie of the land: R ground height + 64, G how low it lies between its surroundings, B unused ---------- */
function wx25Blur(src, dst, nx, ny, r) { // two box blurs, clamped at the edges
  const tmp = new Float32Array(nx * ny), n = r * 2 + 1;
  for (let q = 0; q < 2; q++) { const S = q ? dst : src;
    for (let y = 0; y < ny; y++) { let s = 0; const o = y * nx; for (let i = -r; i <= r; i++) s += S[o + clamp(i, 0, nx - 1)]; for (let x = 0; x < nx; x++) { tmp[o + x] = s / n; s += S[o + Math.min(nx - 1, x + r + 1)] - S[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < nx; x++) { let s = 0; for (let i = -r; i <= r; i++) s += tmp[x + clamp(i, 0, ny - 1) * nx]; for (let y = 0; y < ny; y++) { dst[x + y * nx] = s / n; s += tmp[x + Math.min(ny - 1, y + r + 1) * nx] - tmp[x + Math.max(0, y - r) * nx]; } } }
}
function wx25Map(w) {
  WX25.w = w; WX25.crest.length = 0; WX25.dirty = null; s25build(); const hf = w.h25, C = 8, nx = hf ? hf.nx : Math.ceil(w.W / C), ny = hf ? hf.ny : Math.ceil(w.H / C), H = hf ? hf.H : new Float32Array(nx * ny);
  const B = WX25.B = new Float32Array(nx * ny), wet = WX25.wet = new Float32Array(nx * ny); WX25.nx = nx; WX25.ny = ny; wx25Blur(H, B, nx, ny, 11);
  for (const t of w.terr || []) if (t.k === 'water' || t.k === 'mud') { const R = t.R * 1.5; for (let y = Math.max(0, ((t.y - R) / C) | 0); y < Math.min(ny, (t.y + R) / C); y++) for (let x = Math.max(0, ((t.x - R) / C) | 0); x < Math.min(nx, (t.x + R) / C); x++) { const d = Math.hypot(x * C - t.x, y * C - t.y) / R; if (d < 1) wet[x + y * nx] = Math.max(wet[x + y * nx], 0.42 * s25ss(1, 0.35, d)); } }
  const c = WX25.map = document.createElement('canvas'); c.width = nx; c.height = ny; WX25.g = c.getContext('2d', { willReadFrequently: true }); wx25Paint(H, 0, 0, nx, ny);
  SKY25.map = c; SKY25.mw = [nx * C, ny * C];
  if (hf) { const drop = (x, y, i) => Math.max(H[i] - H[i - 3], H[i] - H[i + 3], H[i] - H[i - 3 * nx], H[i] - H[i + 3 * nx]); // the lip of every cliff, where the wind tears off snow and dust
    for (let y = 3; y < ny - 3; y++) for (let x = 3; x < nx - 3; x++) { const i = x + y * nx; if (H[i] < 24 || S25R[(x * 7 + y * 131) & 4095] > 0.3 || drop(x, y, i) < 22) continue; WX25.crest.push(x * C, y * C, H[i]); } }
}
function wx25Paint(H, x0, y0, x1, y1) {
  const { B, wet, nx } = WX25, W = x1 - x0, h = y1 - y0; if (W < 1 || h < 1) return; const d = WX25.g.createImageData(W, h), D = d.data;
  for (let y = y0, p = 0; y < y1; y++) for (let x = x0; x < x1; x++, p += 4) { const i = x + y * nx, low = clamp((B[i] - H[i] - 1.5) / 21, 0, 1), hollow = 0.46 * s25ss(0.62, 0.86, s25gust(x * 8 + 900, y * 8 + 300, 6)) * (H[i] < 12 ? 1 : 0.4); // and shallow hollows in the open
    D[p] = clamp(H[i] + 64, 0, 255); D[p + 1] = 255 * Math.min(1, Math.max(low, wet[i], hollow)); D[p + 3] = 255; }
  WX25.g.putImageData(d, x0, y0);
}
function wx25Dug(dt) { // new craters fill with mist too, a few seconds later and all at once
  const w = WX25.w, n = w.h25 && w.h25.craters ? w.h25.craters.length : 0; if (n !== WX25.dug) { WX25.dug = n; WX25.dirtyT = 2.5; }
  if (WX25.dirtyT > 0 && (WX25.dirtyT -= dt) <= 0) { const C = 8, k = Math.ceil(420 / C), x = Math.round(G.player.x / C), y = Math.round(G.player.y / C); wx25Paint(w.h25.H, clamp(x - k, 0, WX25.nx), clamp(y - k, 0, WX25.ny), clamp(x + k, 0, WX25.nx), clamp(y + k, 0, WX25.ny)); GLX.free(WX25.map); }
}

function wx25Clear() { const X = WX25; X.w = null; X.t = X.rel = X.build = 0; X.front = false; X.bolts.length = X.shoot.length = 0; X.next = 4; X.shootT = 2; X.burst = 0; X.seed = 7; X.ion = 9; X.dug = 0; X.dirtyT = 0; X.camS = NaN; const K = SKY25.sky; K.mist = K.shaft = K.aur = K.snake = K.front = 0; SKY25.map = null; SKY25.lm = null; SKY25.fl2 = 0; }
const wx25Live = () => !WX25.off && g25On() && FX.weather && !G.tut && G.world && G.world.hour != null;
const wx25Wind = () => { const s = SKY25, l = Math.hypot(s.wx, s.wy) || 1; WX25.ux = s.wx / l; WX25.uy = s.wy / l; };

/* ---------- time ---------- */
function wx25Update(dt) {
  if (!wx25Live()) return; const X = WX25, w = G.world, p = G.player, deco = w.pal.deco; if (X.w !== w) { wx25Map(w); X.dug = w.h25 && w.h25.craters ? w.h25.craters.length : 0; } X.t += dt; wx25Dug(dt); wx25Wind();
  const st = isStorm(w.weather);
  // the front: seen coming 2.5 s before the storm counts, over the soldier 2.5 s into it, off the screen soon after
  if (st) { if (!X.front && ((WX.warned && WX.next <= 2.5) || (WX.on > 0 && WX.gust < 0.04))) { X.front = true; X.rel = -640; } if (X.front) { X.rel += 130 * dt; if (X.rel > 900) X.front = false; } } else X.front = false;
  const want = st ? (WX.on > 0 ? 1 : clamp(1 - WX.next / 28, 0, 1)) : TERR.rainK > 0.02 ? 1 : w.weather === 'blizzard' ? 1 : 0; X.build = X.t < 0.1 ? want : X.build + clamp(want - X.build, -dt / 8, dt / 4); // clouds close up before a storm
  // lightning: with every flash of an ion storm, and now and then in the ash clouds at night or in a storm
  if (ATM.bolt.t < X.ion) wx25Bolt(1); X.ion = ATM.bolt.t;
  if (deco === 'ash' && !(G.hz && G.hz.k === 'ion' && G.hz.on > 0) && (DN.dark > 0.3 || (st && WX.gust > 0.4) || X.build > 0.75)) { X.next -= dt; if (X.next <= 0) { X.next = wx25Rnd() < 0.3 ? wx25Rnd(0.5, 1.1) : wx25Rnd(6, 14); wx25Bolt(0); } }
  for (let i = X.bolts.length; i-- > 0;) if ((X.bolts[i].t += dt) > 0.75) X.bolts.splice(i, 1);
  // meteor showers: a clear dark sky, never on their own mark: they burn up high above
  if (DN.dark > 0.35 && !w.weather && TERR.rainK < 0.02 && !(G.hz && G.hz.on > 0 && G.hz.k === 'ion')) { X.shootT -= dt; if (X.shootT <= 0) { if (X.burst > 0) X.burst--; else X.burst = (wx25Rnd() * 4) | 0; X.shootT = X.burst > 0 ? wx25Rnd(0.15, 0.7) : wx25Rnd(5, 11); wx25Shoot(); } }
  for (let i = X.shoot.length; i-- > 0;) { const m = X.shoot[i]; m.t += dt; m.x += m.vx * dt; m.y += m.vy * dt; if (m.t > m.life) X.shoot.splice(i, 1); }
  void p;
}
function wx25Shoot() { // they all come from one point of the sky, so a shower runs in parallel
  const a = 0.42 + (((G.world.hour * 7) | 0) % 5) * 0.09 + wx25Rnd(-0.07, 0.07), v = wx25Rnd(1100, 1500), ca = Math.cos(a), sa = Math.sin(a), o = wx25Rnd(-420, 420), L = 640;
  WX25.shoot.push({ x: G.cam.x - ca * L - sa * o, y: G.cam.y - sa * L + ca * o, z: 330, vx: ca * v, vy: sa * v, t: 0, life: wx25Rnd(0.75, 1.15), k: wx25Rnd(0.55, 1), s: (wx25Rnd() * 99) | 0 });
}
const wx25BoltI = t => t < 0.06 ? 1 : t < 0.12 ? 0.2 : t < 0.2 ? 0.85 : t < 0.27 ? 0.3 : 0.6 * Math.max(0, 1 - (t - 0.27) / 0.45);
function wx25Bolt(ion) { // a forked stroke at the side of the view, never on top of the soldier; its foot is only a place where light falls
  const X = WX25, c = G.cam, side = wx25Rnd() < 0.5 ? -1 : 1, x = c.x + side * wx25Rnd(210, 400), y = c.y + wx25Rnd(-290, -40), z = d25G(x, y), P = [], H = 860, N = 26; let px = x, w = 0;
  for (let i = 0; i <= N; i++) { const f = i / N; w += wx25Rnd(-1, 1) * 15; w *= 0.9; px = x + w + side * f * f * 130; P.push(px + wx25Rnd(-7, 7), z + f * H, i ? 1 : 1); }
  const B = { t: 0, x, y, z, side, ion, P, br: [], k: wx25Rnd(0.75, 1) };
  for (let q = 0; q < 5; q++) { const i = 3 + ((wx25Rnd() * (N - 8)) | 0), dir = wx25Rnd() < 0.5 ? -1 : 1, n = 4 + ((wx25Rnd() * 6) | 0), R = [P[i * 3], P[i * 3 + 1]]; let bx = R[0], bz = R[1]; for (let j = 0; j < n; j++) { bx += dir * wx25Rnd(6, 24); bz -= wx25Rnd(6, 26); R.push(bx, bz); } B.br.push(R); }
  X.bolts.push(B); if (!ion) AU.play('gust', 0.12, x, y);
}

/* ---------- clouds in the light map: from atmSkyLight; true = handled ---------- */
const WX25_SH = [0.38, 0.45, 0.62];
function wx25Clouds(lg) {
  if (WX25.off || !g25On() || !SKY25.c0) return false; const s = SKY25, T = 1900, lit = ATM.lit, X = WX25, day = 1 - DN.dark, bl = X.build; s.cx = ATM.dx * 30 + 260; s.cy = ATM.dy * 30 + 140;
  // a blizzard is overcast: white flakes only show over snow that lies in shade
  const K = Math.max(0.35 * day, Math.min(1, ATM.cloudK + 0.15), G.world.weather === 'blizzard' ? 0.8 : 0); wx25Tint(s, lit, day);
  const go = lg.globalCompositeOperation; lg.save(); worldXf(lg, FX.lk, ATM.sx, ATM.sy); lg.globalCompositeOperation = 'source-over';
  const hw = VW / 2 / SCALE + 60, hh = v25ViewY(VH / 2 / SCALE) + 160, lay = (im, T, ox, oy, a) => { if (a < 0.01) return; lg.globalAlpha = a; for (let y = Math.floor((G.cam.y - hh - oy) / T); y * T + oy < G.cam.y + hh; y++) for (let x = Math.floor((G.cam.x - hw - ox) / T); x * T + ox < G.cam.x + hw; x++) lg.drawImage(im, x * T + ox, y * T + oy, T + 0.5, T + 0.5); };
  lay(s.ct0, T, s.cx, s.cy, (0.6 + 0.4 * day) * K); if (bl > 0.02) lay(s.ct1, T, s.cx, s.cy, 0.62 * bl * K); else lay(s.ct0, T * 0.41, s.cx * 1.7 + 300, s.cy * 1.7, 0.26 * K);
  lg.restore(); lg.globalAlpha = 1; lg.globalCompositeOperation = go; return true;
}
function wx25Tint(s, lit, day) { // the shade: sky light only, cooler than the sun; tinted on the card
  if (!s.ct0) { s.ct0 = GLX.tint(s.c0, 0, 0, 0, 1); s.ct1 = GLX.tint(s.c1, 0, 0, 0, 1); }
  for (const c of [s.ct0, s.ct1]) for (let i = 0; i < 3; i++) c.glTint[i] = 255 * lit[i] * (WX25_SH[i] + (1 - day) * 0.05);
}

/* ---------- once a frame, before the light pass ---------- */
function wx25Queue() {
  const X = WX25, s = SKY25, K = s.sky; K.mist = K.shaft = K.aur = K.snake = K.front = 0; s.fl2 = 0; if (!wx25Live() || X.w !== G.world) return;
  const w = G.world, kit = wx25Kit(w), S = ATM.sky, k = w.weather, deco = w.pal.deco, dens = k ? WX.dens : 0, st = isStorm(k), dark = DN.dark, lo = FX.reducedWeather; wx25Wind();
  sky25Weather('air', 1); // so the air is drawn even without fog, ash or snow about
  const calm = 1 - (st ? WX.gust : k === 'blizzard' ? 0.75 * dens : 0);
  K.mist = (kit.day + 2.2 * S.mist + 0.25 * dark + (k === 'fog' ? 0.5 * dens : 0) + 0.35 * Math.min(1, TERR.rainK || 0)) * calm; if (K.mist > 1.35) K.mist = 1.35; K.mist *= kit.k || 1; for (let i = 0; i < 3; i++) K.mistC[i] = kit.mist[i];
  if (!lo) { const sh = S.shaft * (1 - dark * 0.6); K.shaft = 0.95 * sh * (0.35 + 0.65 * ATM.cloudK) + 0.03 * (1 - dark) * ATM.cloudK; for (let i = 0; i < 3; i++) K.sunC[i] = S.sun[i] / 255 * (i === 2 ? 0.8 : 1); }
  if (deco === 'frost' && k !== 'blizzard' && !lo) K.aur = s25ss(0.6, 0.95, dark) * 0.7 * (0.8 + 0.2 * Math.sin(X.t * 0.23)) * (1 - 0.35 * Math.min(1, G.hz && G.hz.k === 'ion' && G.hz.on > 0 ? 1 : 0));
  K.snake = kit.run * (deco === 'frost' ? 1 : 0.9) + (st ? 0.6 * WX.gust : k === 'blizzard' ? 0.9 * dens : 0); if (TERR.rainK > 0.02) K.snake *= 1 - Math.min(1, TERR.rainK); if (k === 'fog') K.snake *= 0.35; if (deco === 'hive' && !st) K.snake *= 0.6; for (let i = 0; i < 3; i++) K.snakeC[i] = kit.sand[i];
  if (X.front) { K.front = 1; K.fx = G.cam.x * X.ux + G.cam.y * X.uy + X.rel; K.ahead = clamp(WX.dens * s25ss(-200, 500, X.rel), 0.1, 1); }
  // lights
  const ac = SAVE.acc.flash; for (const b of X.bolts) { const I = wx25BoltI(b.t) * b.k; if (I < 0.01) continue; s.fl2 = Math.max(s.fl2, 0.75 * I * s25FlashK() * (b.ion ? 1 : 0.8)); lit25Light(b.x + b.side * 130, b.y - 30, b.z + 330, 1900, b.ion ? WX25_C.ion : WX25_C.volc, 3.1 * I * ac, true); lit25Light(b.x, b.y, b.z + 40, 300, WX25_C.ion, 2 * I * ac, false); }
  for (let i = 0; i < X.shoot.length && i < 3; i++) { const m = X.shoot[i], f = wx25ShootK(m); lit25Light(m.x, m.y, d25G(m.x, m.y) + 210, 560, WX25_C.met, (deco === 'frost' ? 0.5 : 1.3) * f * (0.4 + 0.6 * ac), i === 0); }
}
const WX25_C = { ion: [176, 200, 255], volc: [214, 176, 255], met: [200, 218, 255] };
const wx25ShootK = m => { const u = m.t / m.life; return m.k * Math.min(1, u * 6) * Math.pow(1 - u, 0.6) * (0.85 + 0.15 * Math.sin(m.t * 90)); };

/* ---------- quads over the lit scene ---------- */
function wx25Q(s, x, y, w, h, c, n, r, g, b, a) { WX25.quads++; WX25.fill += w * h; s25q(s, x, y, w, h, c, n, r, g, b, a); }
function wx25Line(s, x0, y0, x1, y1, w, r, g, b, a) { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1; wx25Q(s, (x0 + x1) / 2, (y0 + y1) / 2, w, l + w * 0.25, dy / l, -dx / l, r, g, b, a); } // a strip whose profile runs across it
function wx25Draw() {
  const X = WX25; X.quads = X.fill = 0; if (!wx25Live() || X.w !== G.world || !LIT25.on || !SKY25.at) return;
  const w = G.world, deco = w.pal.deco, C = LIT25.cam, V = X.V || (X.V = {}); V.x0 = C.ox; V.y0 = C.oy; V.x1 = C.ox + LIT25.nh.width / C.k; V.y1 = C.oy + LIT25.nh.height / C.k;
  const g = s25open(); lit25Depth(true); g.globalCompositeOperation = 'source-over';
  wx25Drift(w, V); g.globalCompositeOperation = 'lighter';
  if (deco === 'ash') wx25Cinders(V, w.weather === 'fog' ? 0.6 : 1); if (deco === 'hive') wx25Bloom(V);
  lit25Line(null); wx25Shooters(); wx25Bolts(V);
  lit25Depth(false); s25close(); X.fill *= C.k * C.k / (LIT25.nh.width * LIT25.nh.height);
}
/* snow, ash or dust torn off the edges of cliffs: long soft plumes down the wind */
function wx25Drift(w, V) {
  const X = WX25, s = SKY25, S = s.S, c = X.crest, kit = wx25Kit(w), k = w.weather, blow = (k === 'blizzard' ? WX.dens : isStorm(k) ? WX.gust : 0), pw = (kit.run + 0.7 * blow) * (TERR.rainK > 0.1 ? 0.2 : 1), ux = X.ux, uy = X.uy * V25.KY, ul = Math.hypot(ux, uy) || 1, cc = ux / ul, nn = uy / ul, nl = Math.min(LIT25.n, 6), t = s.t, slim = AQ.level > 0 ? 2 : 1; let n = 0;
  if (pw < 0.05) return;
  for (let i = 0; i < c.length && n < 150; i += 3 * slim) { const x = c[i], y = c[i + 1], z = c[i + 2], Y0 = d25Y(y, z); if (x < V.x0 - 140 || x > V.x1 + 140 || Y0 < V.y0 - 60 || Y0 > V.y1 + 60) continue;
    for (let q = 0; q < 2; q++) { const e = (i / 3 | 0) * 2 + q, T = (1.5 + s25r(e, 301)) / (1 + 0.8 * blow), v = t / T + s25r(e, 302), cy = Math.floor(v), u = v - cy, gu = s25ss(0.42, 0.62, s25gust(x - s.roll * 1.15 * X.ux + 7000, y - s.roll * 1.15 * X.uy + 7000, 4)); if (gu < 0.05) continue;
      const L = (90 + 80 * blow) * u, wob = Math.sin(u * 5 + e) * 5, wx = x + X.ux * L, wy = y + X.uy * L, h = z + 4 + 16 * u * s25r(e + cy, 303) - 26 * u * u, X1 = wx, Y1 = d25Y(wy, Math.max(h, 6)) + wob, sw = 34 + 74 * u, sh = 9 + 25 * u, a = pw * 1.15 * gu * Math.min(1, u * 7) * (1 - u) * (1 - u * 0.3); lit25Line(wy + 10);
      s25litAt(X1, Y1, nl); const l = s25lit; n++; wx25Q(S['soft' + (e & 1)], X1, Y1, sw, sh, cc, nn, 255 * kit.sand[0] * l[0], 255 * kit.sand[1] * l[1], 255 * kit.sand[2] * l[2], Math.min(0.6, a)); } }
  X.puffN = n;
}
/* embers that come down with the ash, lie on the ground, breathe and go out */
function wx25Cinders(V, d) {
  const s = SKY25, S = s.S, t = s.t, sy = V25.KY, hz = V25.KZ, W = Math.max(1000, Math.ceil((V.x1 - V.x0 + 200) / 200) * 200), H = Math.max(750, Math.ceil(((V.y1 - V.y0) / sy + 200) / 200) * 200), cx = (V.x0 + V.x1) / 2, cy = (V.y0 + V.y1) / 2 / sy, N = Math.min(170, Math.round(105 * d * W * H / 750000) * (AQ.level > 0 ? 0.6 : 1)), day = 0.55 + 0.45 * DN.dark;
  for (let i = 0; i < N; i++) { const TF = 2.6 + 1.6 * s25r(i, 311), TG = 1.6 + 2.2 * s25r(i, 312), P = TF + TG, q = t / P + s25r(i, 313), cyc = Math.floor(q), u = (q - cyc) * P, e = i + cyc * 61;
    const x = cx + s25wrap(s25r(e, 314) * W + s25r(e, 315) * 13 - cx, W) - W / 2, y = cy + s25wrap(s25r(e, 316) * H + s25r(e, 317) * 11 - cy, H) - H / 2, Y = y * sy; if (x < V.x0 - 60 || x > V.x1 + 60 || Y < V.y0 - 90 || Y > V.y1 + 60) continue; const gz = d25G(x, y), z = 0.6 + s25r(i, 318) * 0.8; lit25Line(y + 4);
    if (u < TF) { const f = 1 - u / TF, h = 300 * f, sw = Math.sin(u * 2.3 + i) * 16 * f, X = x - X25W(s.wx) * 120 * f + sw, Y1 = d25Y(y - X25W(s.wy) * 120 * f, gz + h), fk = 0.7 + 0.3 * Math.sin(t * 11 + i * 3), a = Math.min(1, u * 2) * fk * day; wx25Q(S.halo, X, Y1, 15 * z, 15 * z, 1, 0, 255, 92, 26, 0.42 * a); wx25Q(S.core, X, Y1, 2.4 * z, 3 * z, 1, 0, 255, 178, 90, a); if (h < 60) wx25Q(S.halo, x + sw, d25Y(y, gz), 30 * z, 30 * z * sy, 1, 0, 255, 80, 24, 0.3 * (1 - h / 60) * a); }
    else { const k = (u - TF) / TG, br = 0.75 + 0.25 * Math.sin(t * 5 + i * 2), a = (1 - k) * (1 - k) * br * day, Y1 = d25Y(y, gz); wx25Q(S.halo, x, Y1, 34 * z, 34 * z * sy, 1, 0, 255, 70 - 30 * k, 18, 0.42 * a); wx25Q(S.core, x, Y1, 2.8 * z, 2.2 * z, 1, 0, 255, 150 - 90 * k, 60 - 50 * k, a); } }
}
const X25W = v => v > 60 ? 1 : v < -60 ? -1 : v / 60;
/* dusk on the hive planet: the ground lets go of its spores. They rise in drifts, and light runs through them in waves */
function wx25Bloom(V) {
  const h = DN.h, k = Math.max(s25ss(16.8, 18.2, h) * s25ss(22.6, 20.4, h), 0.55 * s25ss(4.2, 5.2, h) * s25ss(7.6, 6.6, h), 0.45 * DN.dark) * (TERR.rainK > 0.1 ? 0 : 1) * (isStorm(G.world.weather) ? 1 - WX.gust : 1); WX25.bk = k; if (k < 0.03) return;
  const s = SKY25, S = s.S, t = s.t, sy = V25.KY, W = Math.max(1000, Math.ceil((V.x1 - V.x0 + 200) / 200) * 200), H = Math.max(850, Math.ceil(((V.y1 - V.y0) / sy + 300) / 200) * 200), cx = (V.x0 + V.x1) / 2, cy = (V.y0 + V.y1) / 2 / sy + 40, N = Math.min(560, Math.round(420 * W * H / 850000 * (AQ.level > 0 ? 0.6 : 1)));
  for (let i = 0; i < N; i++) { const P = 6 + 5 * s25r(i, 321), q = t / P + s25r(i, 322), cyc = Math.floor(q), u = q - cyc, e = i + cyc * 43;
    const x = cx + s25wrap(s25r(e, 323) * W + s25r(e, 324) * 13 - cx, W) - W / 2, y = cy + s25wrap(s25r(e, 325) * H + s25r(e, 326) * 11 - cy, H) - H / 2, th = s25ss(0.4, 0.58, s25gust(x + 3000, y + 9000, 2.4)); if (th < 0.05) continue; // they come from patches of ground
    const z = 170 * Math.pow(u, 1.25) * (0.6 + 0.6 * s25r(i, 327)), dr = u * P, X = x + s.wx * dr * 0.9 + Math.sin(u * 6 + i) * 14 * u, y1 = y + s.wy * dr * 0.9 + Math.cos(u * 5 + i * 2) * 10 * u, gz = d25G(x, y), Y = d25Y(y1, gz + z); if (X < V.x0 - 40 || X > V.x1 + 40 || Y < V.y0 - 40 || Y > V.y1 + 60) continue; lit25Line(y1 + 4);
    const wv = Math.pow(0.5 + 0.5 * Math.sin((X * 0.8 + y1 * 0.6) * 0.012 - t * 1.5), 3), a = k * th * Math.min(1, u * 9) * (1 - u) * (0.28 + 1.0 * wv), warm = s25r(i, 328) < 0.3, r = warm ? 255 : 105, g = warm ? 176 : 255, b = warm ? 96 : 196, sz = 0.7 + 0.9 * s25r(i, 329), big = i % 13 === 0;
    wx25Q(S.halo, X, Y, (big ? 74 : 26) * sz, (big ? 74 : 26) * sz, 1, 0, r, g, b, (big ? 0.4 : 0.8) * a); if (!big) wx25Q(S.core, X, Y, 3.6 * sz, 3.6 * sz, 1, 0, 255 - (255 - r) * 0.3, 255 - (255 - g) * 0.3, 255 - (255 - b) * 0.3, a);
    if (z < 46) wx25Q(S.halo, X, d25Y(y1, gz), 44 * sz, 44 * sz * sy, 1, 0, r, g, b, 0.34 * a * (1 - z / 46)); }
}
function wx25Shooters() {
  const S = SKY25.S; for (const m of WX25.shoot) { const f = wx25ShootK(m), x = m.x, y = d25Y(m.y, m.z), v = 0.3 * (0.5 + 0.5 * Math.min(1, m.t * 5)), dx = m.vx * v, dy = m.vy * v * V25.KY, l = Math.hypot(dx, dy) || 1, c = dx / l, n = dy / l;
    const st = (w, L, r, g, b, a) => wx25Q(S.streak, x - c * l * L / 2, y - n * l * L / 2, l * L, w, c, n, r, g, b, a);
    st(30, 1.2, 120, 150, 215, 0.2 * f); st(5, 1, 190, 210, 255, 0.3 * f); wx25Q(S.halo, x, y, 64, 64, 1, 0, 170, 195, 255, 0.3 * f); wx25Q(S.halo, x, y, 12, 12, 1, 0, 245, 248, 255, 0.6 * f); // pale and faint, or it reads as a shot
    for (let i = 0; i < 9; i++) { const u = (m.t * 2.2 + s25r(i + m.s, 331)) % 1, o = (s25r(i + m.s, 332) - 0.5) * 24 * u; wx25Q(S.core, x - c * l * u * 1.2 - n * o, y - n * l * u * 1.2 + c * o + 22 * u * u, 2.2, 2.2, 1, 0, 215, 225, 255, 0.5 * f * (1 - u)); } } // crumbs that fall behind
}
function wx25Bolts(V) {
  const S = SKY25.S, ac = SAVE.acc.flash; if (ac <= 0) return;
  for (const b of WX25.bolts) { const I = wx25BoltI(b.t) * b.k * (0.35 + 0.65 * ac); if (I < 0.02) continue; const P = b.P, c = b.ion ? WX25_C.ion : WX25_C.volc, gy = b.y; lit25Line(b.y);
    for (let i = 0; i + 5 < P.length; i += 3) { const x0 = P[i], y0 = d25Y(gy, P[i + 1]), x1 = P[i + 3], y1 = d25Y(gy, P[i + 4]); if (y0 < V.y0 - 40) break; wx25Line(S.bhalo, x0, y0, x1, y1, 58, c[0] * 0.7, c[1] * 0.6, c[2], 0.3 * I); wx25Line(S.bhalo, x0, y0, x1, y1, 13, c[0], c[1], c[2], 0.85 * I); wx25Line(S.bcore, x0, y0, x1, y1, 3.6, 255, 250, 255, I); }
    for (const R of b.br) for (let j = 0; j + 3 < R.length; j += 2) { const f = 1 - j / R.length, y0 = d25Y(gy, R[j + 1]), y1 = d25Y(gy, R[j + 3]); if (y0 < V.y0 - 40) continue; wx25Line(S.bhalo, R[j], y0, R[j + 2], y1, 12 * f + 3, c[0], c[1], c[2], 0.55 * I * f); wx25Line(S.bcore, R[j], y0, R[j + 2], y1, 2.2 * f + 0.6, 250, 245, 255, 0.9 * I * f); }
    const y = d25Y(b.y, b.z); wx25Q(S.halo, b.x, y, 260, 260 * V25.KY, 1, 0, c[0], c[1] * 0.85, c[2], 0.7 * I); wx25Q(S.halo, b.x, y - 6, 60, 46, 1, 0, 255, 250, 255, I); }
}
function wx25Glow(E) {
  if (!wx25Live() || WX25.w !== G.world) return; for (const m of WX25.shoot) E(m.x, d25Y(m.y, m.z), 60, '170,195,255', 0.22 * wx25ShootK(m));
  const ac = SAVE.acc.flash; if (ac > 0) for (const b of WX25.bolts) { const I = wx25BoltI(b.t) * b.k * ac; if (I < 0.03) continue; for (let i = 0; i < b.P.length; i += 9) E(b.P[i], d25Y(b.y, b.P[i + 1]), 58, b.ion ? '150,180,255' : '190,150,255', 0.45 * I); }
}
