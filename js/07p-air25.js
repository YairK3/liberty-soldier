/* ===================== 2.5D player side: domes, clouds, flames, whirls, geysers, beams and bolts with height (docs/25d.md, 07p-player25.js) =====================
   Only with the 2.5D light and effects (g25On in 08h: tilted view, GPU renderer, effects on); without them every old drawing stays as it was.
   The old draw functions ask air25On() and skip their flat version. Called from 08h-game25:
     air25Update(dt)  before fx25Update: clouds, the flamethrower's jet, whirls and geysers are puffs of the FX25 pool. A cloud owns its
                      puffs (air25Own) and places them every step, so they sort, light and go to the half-size buffer like all smoke.
     air25Queue()     once a frame before the light pass: their lights
     air25Back()      after the light pass, before the smoke: the far side of the domes
     air25Over()      after the smoke: near side of the domes, beams, bolts, arcs, the charge ring
     air25Glow(E)     bloom; air25Clear() on a new mission
   The dome is one baked picture (the camera never turns): its far and its near shell, cut into upright strips. Each strip carries the ground
   line of the dome's rim there, so whoever stands nearer the camera than the rim hides it, pixel by pixel. */
const AIR25 = { id: 0, own: new Map(), jets: [], tn: null, at: null, ef: { k: 0 } }; // own: cloud, whirl -> { q: puffs, tag: their lives }
const AIR25_W = 832, AIR25_M = 1.04, AIR25_NS = 20; // px width of a baked dome, its margin in radii, strips
function air25On() { return V25.on && g25On() && !!FX25.A; }

/* ---------- the baked dome ---------- */
function air25Geo(f) { // directions of a geodesic grid: their cells are hexagons (and a few pentagons)
  const g = (1 + Math.sqrt(5)) / 2, V = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]];
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]], M = new Map();
  for (const t of F) for (let i = 0; i <= f; i++) for (let j = 0; j <= f - i; j++) { const p = [0, 1, 2].map(k => (V[t[0]][k] * (f - i - j) + V[t[1]][k] * i + V[t[2]][k] * j)), l = Math.hypot(...p), q = p.map(v => v / l); M.set(q.map(v => Math.round(v * 1e4)).join(), q); }
  return [...M.values()];
}
function air25Bake() {
  if (AIR25.at) return; const W = AIR25_W, K = W / 2 / AIR25_M, KY = V25.KY, KZ = V25.KZ, H = Math.ceil((AIR25_M + KY + 0.04) * K), cv = document.createElement('canvas'); cv.width = W * 2; cv.height = H;
  const g = cv.getContext('2d'), P = air25Geo(5), ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, ct = Math.cos(0.3), st = Math.sin(0.3);
  for (const p of P) { const x = p[0] * ct - p[1] * st, y = p[0] * st + p[1] * ct; p[0] = x; p[1] = y; p.r = fx25Rng((x * 9e4 + y * 7e3 + p[2] * 500) | 0)(); }
  const N = W * H, D1 = new Float32Array(N), D2 = new Float32Array(N), I1 = new Int16Array(N), I2 = new Int16Array(N), R = 0.3;
  for (let side = 0; side < 2; side++) { const sg = side ? 1 : -1; D1.fill(-2); D2.fill(-2); // 0 the far shell, 1 the near one
    for (let n = 0; n < P.length; n++) { const p = P[n], pu = p[0], pv = -p[1] * KY + p[2] * KZ, pw = p[1] * KZ + p[2] * KY; if (pw * sg < -R) continue; // each cell only visits the pixels round it
      const x0 = Math.max(0, ((pu - R + AIR25_M) * K) | 0), x1 = Math.min(W - 1, ((pu + R + AIR25_M) * K) | 0), y0 = Math.max(0, ((AIR25_M - pv - R) * K) | 0), y1 = Math.min(H - 1, ((AIR25_M - pv + R) * K) | 0);
      for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const u = (i + 0.5) / K - AIR25_M, v = AIR25_M - (j + 0.5) / K, r2 = u * u + v * v, w = sg * Math.sqrt(Math.max(0, 1 - r2)), d = u * pu + v * pv + w * pw, o = j * W + i; if (d > D1[o]) { D2[o] = D1[o]; I2[o] = I1[o]; D1[o] = d; I1[o] = n; } else if (d > D2[o]) { D2[o] = d; I2[o] = n; } } }
    const im = g.createImageData(W, H), X = im.data;
    for (let j = 0, o = 0; j < H; j++) for (let i = 0; i < W; i++, o++) { const u = (i + 0.5) / K - AIR25_M, v = AIR25_M - (j + 0.5) / K, r = Math.hypot(u, v); if (r > 1.004) continue;
      const w = sg * Math.sqrt(Math.max(0, 1 - r * r)), z = v * KZ + w * KY; if (z < -0.004) continue;
      const a = P[I1[o]], b = P[I2[o]], e = (D1[o] - D2[o]) / Math.max(0.05, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])), aw = Math.abs(w);
      const F = Math.pow(1 - aw, 2.7), ln = ss(0.0105, 0.0035, e), gl = Math.exp(-e / 0.028), foot = Math.exp(-Math.max(0, z) / 0.045), edge = ss(1.004, 0.993, r) * ss(-0.004, 0.004, z), y = -v * KY + w * KZ;
      const hi = side ? Math.pow(Math.max(0, u * -0.42 + v * 0.62 + w * 0.66), 38) : 0, hi2 = side ? Math.pow(Math.max(0, u * -0.42 + v * 0.62 + w * 0.66), 7) : 0; // the sun on the glass, from the upper left
      const al = side ? 0.018 + 0.62 * F + ln * (0.13 + 0.42 * F + 0.3 * foot + 0.3 * hi2) + gl * (0.035 + 0.12 * F) + a.r * a.r * 0.05 + 0.34 * foot + hi * 0.3 + hi2 * 0.05 : 0.02 + 0.42 * F + ln * (0.09 + 0.28 * F + 0.22 * foot) + gl * 0.025 + 0.3 * foot;
      const wh = clamp(ln * 0.45 + F * 0.42 + foot * 0.35 + hi * 0.9, 0, 1), q = o * 4; X[q] = 92 + 150 * wh; X[q + 1] = 188 + 64 * wh; X[q + 2] = 255; X[q + 3] = clamp(al * edge, 0, 1) * 255; }
    g.putImageData(im, side * W, 0); }
  AIR25.at = cv; AIR25.h = H; AIR25.tn = GLX.tint(cv, 255, 255, 255, 1); GLX.warm(cv);
}
/* one shell of a dome of radius r standing at x, y on ground height gz */
function air25Shell(side, x, y, gz, r, a) {
  const W = AIR25_W, H = AIR25.h, n = AIR25_NS, sw = W / n, u = 2 * AIR25_M / n, hh = H / W * AIR25_M, cy = d25Y(y, gz) - (AIR25_M - hh) * r, t = G.t;
  for (let i = 0; i < n; i++) { const c = -AIR25_M + (i + 0.5) * u, rim = Math.sqrt(Math.max(0, 1 - c * c)) * r; lit25Line(side ? y + rim + 2 : y - rim);
    fx25Q(AIR25.tn, side * W + i * sw, 0, sw, H, x + c * r, cy, u * r / 2, hh * r, 0, 1, 255, 255, 255, a * (0.9 + 0.1 * Math.sin(t * 1.7 + c * 3.4))); }
}

/* ---------- lines in the air and rings on the ground, from the sky atlas (SKY25): one batch with everything else there ---------- */
function air25Line(id, x0, y0, z0, x1, y1, z1, hw, r, g, b, a, near) { // z absolute; near = how much nearer the camera than its ground line it counts
  const s = SKY25.S[id], Y0 = d25Y(y0, z0), Y1 = d25Y(y1, z1), dx = x1 - x0, dy = Y1 - Y0, L = Math.hypot(dx, dy); if (L < 0.01) return; const rot = Math.atan2(dy, dx) - Math.PI / 2;
  const n = Math.min(24, Math.ceil(Math.abs(y1 - y0) / 26) || 1); // pieces, each hidden by what stands in front of it
  for (let i = 0; i < n; i++) { const f = (i + 0.5) / n; lit25Line(lerp(y0, y1, f) + (near || 6)); fx25Q(SKY25.tn, s[0], s[1], s[2], s[3], x0 + dx * f, Y0 + dy * f, hw, L / n / 2, rot, 1, r, g, b, a); }
}
function air25Dot(id, x, y, z, w, h, r, g, b, a, near) { const s = SKY25.S[id]; lit25Line(y + (near || 6)); fx25Q(SKY25.tn, s[0], s[1], s[2], s[3], x, d25Y(y, z), w, h, 0, 1, r, g, b, a); }
function air25Ring(x, y, z, r, a0, a1, hw, cr, cg, cb, a) { // part of a level circle at height z
  const n = Math.ceil(clamp(Math.abs(a1 - a0) * Math.sqrt(r) * 0.75, 2, 60)), da = (a1 - a0) / n, s = SKY25.S.bcore, L = Math.abs(da) * r / 2 + 0.15;
  for (let i = 0; i < n; i++) { const t = a0 + (i + 0.5) * da, X = x + Math.cos(t) * r, Y = y + Math.sin(t) * r; lit25Line(Y); fx25Q(SKY25.tn, s[0], s[1], s[2], s[3], X, d25Y(Y, z), hw, L, t, V25.KY, cr, cg, cb, a); }
}

/* ---------- puffs with an owner ---------- */
function air25Own(o, n, make) { // n particles that live as long as o does; a restarted mission or a pool that ran over drops them
  let e = AIR25.own.get(o); if (!e) AIR25.own.set(o, e = { q: [], tag: [], sd: Math.random() * 100 }); e.seen = true;
  while (e.q.length < n) { const q = make(e.q.length), id = 1e6 + (++AIR25.id % 1e6); e.q.push(q); e.tag.push(id); if (q !== FX25.spare) { q.life = id; q.fout = 1; q.cool = 1e9; q.ng = false; } }
  return e;
}
function air25Has(e, i) { const q = e.q[i]; return q.on && q.life === e.tag[i]; }
function air25Drop(e) { for (let i = 0; i < e.q.length; i++) if (air25Has(e, i)) e.q[i].on = false; }
function air25Clear() { AIR25.own.clear(); AIR25.jets.length = 0; if (typeof GLX !== 'undefined' && GLX.on && V25.on && lit25Enabled()) air25Bake(); }
/* the soldier stays findable: a puff between him and the camera thins out where it covers him */
function air25Thin(q, s) {
  const p = G.player; if (p.dead || q.y + s * 0.55 < p.y) return 1; const d = Math.hypot(q.x - p.x, d25Y(q.y, q.gz + Math.max(q.h, s * 0.34)) - d25Y(p.y, q.gz + 22)); return 0.05 + 0.95 * s25ss(s * 0.5, s * 1.1 + 18, d);
}
function air25Torch(x, y) { // how much brighter a puff gets in the soldier's lamp at night (the cone itself is only in the flat light map)
  const t = ATM.torch, p = G.player; if (!(t > 0.05) || p.dead) return 1; const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy) || 1, c = (dx * Math.cos(p.ang) + dy * Math.sin(p.ang)) / d;
  return 1 + 2.3 * t * s25ss(0.8, 0.97, c) * s25ss(430, 120, d);
}
function air25Smoke(s, many) { // a smoke grenade or one part of the Veil: a bank that boils up in the middle and rolls down its sides
  const n = many > 3 ? 14 : 24, e = air25Own(s, n, () => fx25Puff(s.x, s.y, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1)), fade = Math.min(1, s.life / 2) * Math.min(1, (s.max - s.life) / 0.3), r = Math.max(4, s.r), gz = d25G(s.x, s.y), t = G.t;
  for (let i = 0; i < n; i++) { if (!air25Has(e, i)) continue; const q = e.q[i], k = (i * 0.618 + e.sd) % 1, th = i * 2.4 + e.sd + t * 0.07 * (i & 1 ? 1 : -1), ph = i * 1.7 + t * (0.32 + 0.2 * k), f = Math.sqrt((i + 0.5) / n);
    const d = r * (f * 0.72 + 0.07 * Math.cos(ph)), sz = r * (0.34 + 0.1 * k) * (many > 3 ? 1.2 : 1), c = (206 + 36 * k) * air25Torch(s.x + Math.cos(th) * r * f * 0.72, s.y + Math.sin(th) * r * f * 0.72); q.x = s.x + Math.cos(th) * d; q.y = s.y + Math.sin(th) * d; q.gz = gz; q.h = Math.max(0, r * (0.46 * (1 - f * f) * (0.35 + 0.65 * k) + 0.09 * Math.sin(ph)) + sz * 0.2); q.s0 = q.s1 = sz; q.r = c; q.g = c + 3; q.b = c + 7; q.sh = 0.45; q.spin = 0.12 * q.flip; q.a = 0.66 * fade * air25Thin(q, sz); }
}
function air25Gas(g, many) { // heavy green gas: wells up in the middle, creeps outward along the ground and thins at the rim
  const n = many > 5 ? 10 : many > 2 ? 16 : 28, e = air25Own(g, n, () => fx25Puff(g.x, g.y, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1)), fade = clamp(Math.min(g.life / 1.5, (g.max - g.life) / 0.4), 0, 1), op = 1 - Math.exp(-(g.max - g.life) * 3.2), r = g.r * (0.35 + 0.65 * op), gz = d25G(g.x, g.y), t = G.t;
  for (let i = 0; i < n; i++) { if (!air25Has(e, i)) continue; const q = e.q[i], k = (i * 0.618 + e.sd) % 1, u = (i / n + t * 0.05 + e.sd) % 1, th = i * 2.4 + e.sd + t * 0.12 * (i % 3 - 1), d = r * 0.86 * Math.pow(u, 0.64), sz = r * (0.24 + 0.1 * k + 0.08 * u) * (n < 28 ? 1.25 : 1);
    q.x = g.x + Math.cos(th) * d; q.y = g.y + Math.sin(th) * d; q.gz = gz; q.h = r * 0.3 * (1 - u) * (0.3 + 0.7 * k) + 3 * Math.sin(t * 1.1 + i); q.s0 = q.s1 = sz; { const l = air25Torch(q.x, q.y); q.r = (116 + 46 * k) * l; q.g = (188 + 26 * k) * l; q.b = (40 + 26 * k) * l; } q.sh = 0.25; q.spin = 0.2 * q.flip; q.a = 0.48 * fade * Math.min(1, u * 16, (1 - u) * 4.5) * (0.12 + 0.88 * air25Thin(q, sz)); }
}
const AIR25_WH = 250; // height of a fire whirl
function air25Whirl(w, dt) {
  const N = 42, F = 5, S = 16, D = 6, near = fx25Seen(w.x, w.y, 260); if (!near) return; const ph = w.ph, gz = d25G(w.x, w.y), H = AIR25_WH;
  const e = air25Own(w, N + F + S + D, i => i < N || i >= N + F + S ? fx25Puff(w.x, w.y, 0, 0, 0, 0, 1, 1, 1, 62, 52, 48, 1) : i < N + F ? Object.assign(fx25P(FX25_FLAME, w.x, w.y, 0, 0, 0, 0, 1, 20, 20), { fin: 0.01, ca: Math.random() * FX25_FLM, cr: 24, v: i & 1 }) : Object.assign(fx25P(FX25_STREAK, w.x, w.y, 9, 0, 0, 0, 1, 1.5, 1.5), { g: 190, b: 92, str: 0.075 }));
  const cx = f => w.x + Math.sin(ph * 2.3 + f * 4) * (3 + f * f * 20), cy = f => w.y + Math.cos(ph * 1.9 + f * 3.4) * (2 + f * f * 13), rad = f => 6 + 9 * (1 - f) ** 4 + 34 * Math.pow(f, 1.6);
  for (let i = 0; i < e.q.length; i++) { if (!air25Has(e, i)) continue; const q = e.q[i], k = (i * 0.618 + e.sd) % 1; q.gz = gz;
    if (i < N) { const f = (i / N + ph * 0.42) % 1, a = -ph * (8.5 - 3.5 * f) + i * 2.4, r = rad(f), sz = (12 + 15 * f) * (0.85 + 0.3 * k); q.x = cx(f) + Math.cos(a) * r; q.y = cy(f) + Math.sin(a) * r; q.h = 4 + H * f; q.s0 = q.s1 = sz; q.rot = -a * 0.5; q.heat = clamp(1.04 - f * 0.86 + 0.1 * Math.sin(ph * 11 + i), 0.03, 1); q.a = Math.min(1, f * 14) * Math.min(1, (1 - f) * 2.2) * 0.9; q.sh = 0.2; }
    else if (i < N + F) { const a = i * 2.4 - ph * 3, r = i === N ? 0 : 13; q.t = 1; q.x = w.x + Math.cos(a) * r; q.y = w.y + Math.sin(a) * r; q.s0 = q.s1 = (i === N ? 30 : 19) * (0.9 + 0.2 * Math.sin(ph * 13 + i * 2)); }
    else if (i < N + F + S) { const f = 0.04 + 0.92 * ((k + ph * (0.5 + 0.3 * k)) % 1), om = 8, a = -ph * om + i * 1.9, r = rad(f) + 7; q.x = cx(f) + Math.cos(a) * r; q.y = cy(f) + Math.sin(a) * r; q.h = 8 + H * f; q.vx = Math.sin(a) * r * om; q.vy = -Math.cos(a) * r * om; q.vh = 90; q.a = Math.sin(f * Math.PI) * 0.95; }
    else { const E = fx25Earth(), a = i * TAU / D - ph * 2.6, u = (k + ph * 0.6) % 1, r = 44 - 24 * u; q.x = w.x + Math.cos(a) * r; q.y = w.y + Math.sin(a) * r; q.h = 2 + 12 * u; q.s0 = q.s1 = 11 + 5 * u; q.r = E[0] * 0.8; q.g = E[1] * 0.72; q.b = E[2] * 0.66; q.a = 0.5 * Math.sin(u * Math.PI); } }
  if (Math.random() < dt * 26) { const f = Math.random(), q = fx25Ember(cx(f), cy(f), 10 + H * f, 14, 70, rand(0.7, 1.6)), a = Math.random() * TAU; q.vx = Math.cos(a) * 85; q.vy = Math.sin(a) * 85; }
}
function fx25Seen(x, y, m) { const C = LIT25.cam, n = LIT25.nh; if (!n) return true; const Y = y * V25.KY; return x > C.ox - m && x < C.ox + n.width / C.k + m && Y > C.oy - m && Y < C.oy + n.height / C.k + m * 1.4; }
function air25Geyser(g, dt) {
  const was = g.a25 || 0; g.a25 = g.st; if (!g.st || !fx25Seen(g.x, g.y, 200)) return;
  if (g.st === 1) { if (Math.random() < dt * 22) { const q = fx25Puff(g.x + rand(-9, 9), g.y + rand(-6, 6), 0, rand(-14, 14), rand(-14, 14), rand(30, 70), rand(0.7, 1.2), 3, rand(13, 20), 214, 232, 246, 0.42); q.drag = 1; q.wind = 1; q.fin = 0.08; q.fout = 0.2; } return; }
  if (was !== 2) { // it breaks through: a skirt of ice dust rolls out to the edge of the ring, chunks fly
    for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + rand(-0.1, 0.1), v = rand(230, 330), q = fx25Puff(g.x + Math.cos(a) * 12, g.y + Math.sin(a) * 12, 3, Math.cos(a) * v, Math.sin(a) * v, rand(4, 24), rand(1, 1.7), 9, rand(26, 40), 226, 242, 255, 0.66); q.drag = 3; q.wind = 0.6; q.fin = 0.05; q.fout = 0.2; q.sh = 0.2; }
    for (let i = 0; i < 12; i++) { const a = Math.random() * TAU, v = rand(40, 130), q = fx25P(FX25_ROCK, g.x, g.y, 6, Math.cos(a) * v, Math.sin(a) * v, rand(210, 400), rand(1.4, 2.2), 0, 0); q.s0 = q.s1 = rand(1.6, 4); q.hot = 0; q.grav = 760; q.spin = rand(-10, 10); q.r = 176; q.g = 214; q.b = 238; q.fout = 0.8; } }
  const f = clamp(g.t / 1.1, 0, 1), up = 0.45 + 0.55 * Math.min(1, f * 1.8), n = dt * 60; // it dies down over its last half
  for (let i = 0, m = n * 3.2 + Math.random(); i < m - 1; i++) { const a = Math.random() * TAU, v = rand(4, 34), q = fx25Puff(g.x + Math.cos(a) * 4, g.y + Math.sin(a) * 4, 2, Math.cos(a) * v, Math.sin(a) * v, rand(360, 600) * up, rand(0.8, 1.35), rand(6, 10), rand(24, 38), 240, 250, 255, 0.72); q.drag = 1.1; q.grav = 330; q.wind = 1.2; q.fout = 0.25; q.sh = 0.15; q.spin = rand(-1.5, 1.5); }
  for (let i = 0, m = n * 4.5 + Math.random(); i < m - 1; i++) { const a = Math.random() * TAU, v = rand(20, 105), q = fx25P(FX25_DROP, g.x, g.y, 4, Math.cos(a) * v, Math.sin(a) * v, rand(300, 580) * up, 2, rand(0.8, 1.7), 0.8); q.r = 206; q.g = 238; q.b = 255; q.a = 0.95; q.grav = 640; q.str = 0.034; q.drag = 0.2; q.fout = 0.95; } // falling water
}
/* the flamethrower: each shot carries a burning puff; when it stops the puff goes its own way and turns to smoke */
function air25Flames() {
  const J = AIR25.jets;
  for (const b of BULLETS) if (b.on && b.flame && b.from !== 1 && !(b.a25 && b.life <= b.a25.life)) { const gz = d25G(b.x, b.y), mate = b.a25 = { b, life: b.life, x: b.x, y: b.y, c: Math.cos(G.player.ang), s: Math.sin(G.player.ang) }; for (let n = 0; n < 2; n++) { const q = fx25Puff(b.x, b.y, 30, 0, 0, 0, 1, 3, 3, 40, 35, 33, 0.95), id = 1e6 + (++AIR25.id % 1e6); if (q === FX25.spare) continue; q.life = id; q.fout = 1; q.cool = 1e9; q.gz = gz; q.sd = Math.random(); J.push({ b, q, id, n, m: mate }); } }
  for (let i = J.length; i-- > 0;) { const j = J[i], b = j.b, q = j.q, live = b.on && b.a25 === j.m && b.life <= j.m.life && b.flame, ok = q.on && q.life === j.id;
    if (live && ok) { const u = clamp(1 - b.life / b.max - (j.n ? 0.026 : 0), 0, 1), sz = 5 + 22 * Math.pow(u, 0.66) * (0.8 + 0.4 * q.sd), o = j.n * 0.019, side = (j.n - 0.5) * 9 * u; q.x = b.x - b.vx * o - b.vy * side * 0.0023; q.y = b.y - b.vy * o + b.vx * side * 0.0023; { const M = j.m, e = ((b.y - M.y) * M.c - (b.x - M.x) * M.s) * (1 - Math.min(1, u * 1.35)) * 0.8; q.x += e * M.s; q.y -= e * M.c; } // tight at the nozzle, then it opens to the real spread
      q.gz = d25G(b.x, b.y); q.h = Math.max(3, pl25ShotAbs(b) - q.gz + 16 * u * u + (q.sd - 0.5) * 20 * u); q.s0 = q.s1 = sz; q.rot += 0.1 * q.flip; q.heat = clamp(1.02 - 0.6 * u * u, 0.05, 1); q.a = 0.95 * Math.min(1, 0.45 + u * 5); continue; }
    J.splice(i, 1); if (!ok) continue;
    q.t = 0; q.life = rand(0.3, 0.6); q.fout = 0; q.heat *= 0.85; q.cool = q.life * 0.75; q.s1 = q.s0 * 1.5; q.vx = b.vx * 0.12; q.vy = b.vy * 0.12; q.vh = rand(14, 44); q.drag = 2; q.rise = 40; q.wind = 1; if (q.s0 < 6) q.on = false; }
  for (const j of J) j.m.life = j.b.life;
}

/* ---------- where beams and arcs start and end ---------- */
function air25Seen25(b) { if (b.z0 === undefined) { const m = pl25Muzzle(G.player), own = Math.hypot(m.x - b.x0, m.y - b.y0) < 70; b.z0 = d25G(own ? m.x : b.x0, own ? m.y : b.y0) + (own ? m.z : V25.AIM_Z); b.X = own ? m.x : b.x0; b.Y = own ? m.y : b.y0; b.z1 = d25G(b.x1, b.y1) + 14; return true; } return false; }
function air25Arc(ar) { // heights of an arc's points: the muzzle or the pylon's ball first, then the middle of each body
  const P = ar.pts, Z = ar.z25 = []; let i = 0; const T = ARS.towers && ARS.towers.find(t => Math.abs(t.x - P[0]) < 1 && t.zapT > 0 && Math.hypot(t.x - P[0], t.y - P[1]) < 110);
  if (T) { P[1] = T.y; Z.push(d25G(T.x, T.y) + STORM25_Z); i = 2; } else { const m = pl25Muzzle(G.player); if (Math.hypot(m.x - P[0], m.y - P[1]) < 50) { P[0] = m.x; P[1] = m.y; Z.push(d25G(m.x, m.y) + m.z); i = 2; } }
  for (; i < P.length; i += 2) { let h = 16; for (const a of G.aliens) if (Math.abs(a.x - P[i]) < 3 && Math.abs(a.y - P[i + 1]) < 3) { h = (a.h || a.z || 0) + a.r * 0.85; break; } Z.push(d25G(P[i], P[i + 1]) + h); }
}
function air25Charge() { const p = G.player; if (!p || p.dead || p.dropT > 0 || p.mech || p.car) return null; const w = curWeapon(); return w && w.def.w2 === 'charge' && (w.charge > 0 || w.cool > 0) ? w : null; }

/* ---------- called from 08h-game25 ---------- */
function air25Update(dt) {
  if (!V25.on || !FX25.A) return; air25Flames();
  for (const e of AIR25.own.values()) e.seen = false;
  let n = 0; for (const s of G.smokes) if (fx25Seen(s.x, s.y, s.R + 60)) n++; for (const s of G.smokes) if (fx25Seen(s.x, s.y, s.R + 60)) air25Smoke(s, n);
  n = 0; for (const g of G.gas) if (fx25Seen(g.x, g.y, g.r + 40)) n++; for (const g of G.gas) if (fx25Seen(g.x, g.y, g.r + 40)) air25Gas(g, n);
  for (const w of TERR.whirls) air25Whirl(w, dt); for (const g of TERR.gey) air25Geyser(g, dt);
  for (const [o, e] of AIR25.own) if (!e.seen) { air25Drop(e); AIR25.own.delete(o); }
  const bm = W2.beam; // the heat beam eats into what it hits
  if (bm) { const z = d25G(bm.x1, bm.y1) + 14; if (Math.random() < dt * 55) { const a = Math.atan2(bm.y0 - bm.y1, bm.x0 - bm.x1) + rand(-1.2, 1.2), v = rand(90, 330), q = fx25P(FX25_STREAK, bm.x1, bm.y1, z - d25G(bm.x1, bm.y1), Math.cos(a) * v, Math.sin(a) * v, rand(30, 220), rand(0.2, 0.5), 1.1, 0.4); q.g = 190; q.b = 100; q.grav = 520; q.drag = 2; q.str = 0.05; q.fout = 0.3; }
    if (Math.random() < dt * 16) { const q = fx25Puff(bm.x1, bm.y1, 14, rand(-12, 12), rand(-12, 12), rand(26, 55), rand(0.6, 1.1), 3, rand(10, 17), 62, 56, 54, 0.5); q.heat = 0.5 + 0.5 * bm.ramp; q.cool = 0.25; q.wind = 1; q.drag = 1; q.fout = 0.2; } }
  for (const b of W2.bolts) if (air25Seen25(b)) { const L = Math.hypot(b.x1 - b.X, b.y1 - b.Y), ux = (b.x1 - b.X) / L, uy = (b.y1 - b.Y) / L; // fired just now
    fx25Impact(b.x1, b.y1, 14, ux * 600, uy * 600, 9, 'a'); for (let d = 14; d < Math.min(L, 620); d += 24) { const q = fx25Puff(b.X + ux * d, b.Y + uy * d, lerp(b.z0, b.z1, d / L) - d25G(b.X + ux * d, b.Y + uy * d), rand(-8, 8), rand(-8, 8), rand(0, 12), rand(0.5, 1), 3, rand(8, 13), 128, 178, 214, 0.3); q.wind = 1; q.fout = 0.1; } }
  for (const m of ARS.missiles) { const b = m.b; if (!b.on || b.blast !== m.blast) continue; const v = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / v, uy = b.vy / v, z = pl25ShotAbs(b) - d25G(b.x, b.y); // a Kestrel's smoke trail
    let k = Math.min(8, Math.floor((m.d25 = (m.d25 || 0) + v * dt) / 11)); m.d25 -= k * 11; while (k-- > 0) { const o = 14 + m.d25 + k * 11, q = fx25Puff(b.x - ux * o, b.y - uy * o, z, -ux * 30 + rand(-9, 9), -uy * 30 + rand(-9, 9), rand(-4, 10), rand(0.9, 1.6), 4.5, rand(13, 20), 232, 228, 222, 0.6); q.heat = 0.9; q.cool = 0.09; q.drag = 2; q.wind = 1; q.fout = 0.1; q.sh = 0.15; } }
}
function air25Queue() { // lights with a height, besides what the flat light map already has
  if (!FX25.A) return; const t = G.t, fl = 0.86 + 0.14 * Math.sin(t * 41) * Math.sin(t * 23);
  for (const s of G.shields) lit25Light(s.x, s.y, d25G(s.x, s.y) + s.r * 0.55, s.r * 1.7, '110,200,255', 0.32 * (s.life < 3 && Math.sin(t * 20) > 0 ? 0.4 : 1), false);
  for (const g of G.gas) if (fx25Seen(g.x, g.y, g.r)) lit25Light(g.x, g.y, d25G(g.x, g.y) + 26, g.r * 1.35, '150,235,70', (0.4 + 0.5 * DN.dark) * Math.min(1, g.life / 1.5), false);
  for (const w of TERR.whirls) if (fx25Seen(w.x, w.y, 300)) { const z = d25G(w.x, w.y); lit25Light(w.x, w.y, z + 40, 330, '255,136,52', 1.9 * fl, true); lit25Light(w.x, w.y, z + 135, 250, '255,104,36', 0.7 * fl, false); }
  for (const g of TERR.gey) if (g.st === 2) lit25Light(g.x, g.y, d25G(g.x, g.y) + 70, 260, '190,228,255', 1.3, false);
  let a = null, c = null; for (const j of AIR25.jets) { const u = 1 - j.b.life / j.b.max; if (!a || Math.abs(u - 0.25) < Math.abs(1 - a.b.life / a.b.max - 0.25)) a = j; if (!c || Math.abs(u - 0.7) < Math.abs(1 - c.b.life / c.b.max - 0.7)) c = j; } // the jet: near the nozzle and out where it billows
  if (a) lit25Light(a.q.x, a.q.y, a.q.gz + a.q.h, 170, '255,164,80', 1.1 * fl, false); if (c && c !== a) lit25Light(c.q.x, c.q.y, c.q.gz + c.q.h + 10, 260, '255,128,46', 1.8 * fl, true);
  const bm = W2.beam; if (bm) { const m = pl25Muzzle(G.player), z0 = d25G(m.x, m.y) + m.z, z1 = d25G(bm.x1, bm.y1) + 14; for (let k = 0; k < 2; k++) lit25Light(lerp(m.x, bm.x1, k * 0.5), lerp(m.y, bm.y1, k * 0.5), lerp(z0, z1, k * 0.5), 95, '255,100,50', 0.55 * fl, false); lit25Light(bm.x1, bm.y1 + 3, z1 + 6, 120 + 90 * bm.ramp, '255,140,70', (1 + bm.ramp) * fl, true); }
  for (const b of W2.bolts) { air25Seen25(b); const f = b.life / b.max, L = Math.hypot(b.x1 - b.X, b.y1 - b.Y); for (const d of [30, 170, 330, L]) if (d <= L) lit25Light(lerp(b.X, b.x1, d / L), lerp(b.Y, b.y1, d / L), lerp(b.z0, b.z1, d / L), 190, '130,215,255', 1.7 * f * f, d === 30); }
  const w = air25Charge(); if (w && w.charge > 0) { const m = pl25Muzzle(G.player); lit25Light(m.x, m.y, d25G(m.x, m.y) + m.z, 60 + 110 * w.charge, w.over > 0 ? '255,130,70' : '130,220,255', 1.3 * w.charge, true); }
  for (const ar of G.arcs) { if (!ar.z25) air25Arc(ar); for (let i = 0; i < ar.z25.length; i++) lit25Light(ar.pts[i * 2], ar.pts[i * 2 + 1], ar.z25[i] + 8, 125, '140,215,255', 1.1 * Math.min(1, ar.t / 0.14) * (0.6 + 0.4 * Math.random()), i === 1); }
  for (const m of ARS.missiles) if (m.b.on && m.b.blast === m.blast) lit25Light(m.b.x, m.b.y, pl25ShotAbs(m.b), 130, '255,170,90', 1.1 * fl, false);
}
function air25Dome(s) { // size and strength: it snaps up when the emitter starts, blinks before it dies
  const e = AIR25.ef, u = clamp((s.max - s.life) / 0.32, 0, 1); e.r = s.r * (1 - 0.45 * Math.pow(1 - u, 3)); e.a = (0.35 + 0.65 * u) * (s.life < 3 && Math.sin(G.t * 20) > 0 ? 0.4 : 1); e.pop = 1 - u; e.gz = d25G(s.x, s.y); return e;
}
function air25Back() {
  if (!FX25.A || !G.shields.length) return; air25Bake(); s25build(); fx25Start(); lit25Depth(true); ctx.globalCompositeOperation = 'source-over';
  for (const s of G.shields) { if (!fx25Seen(s.x, s.y, s.r * 1.2)) continue; const e = air25Dome(s); air25Shell(0, s.x, s.y, e.gz, e.r, e.a); }
  lit25Depth(false); fx25End();
}
function air25Over() {
  const w = air25Charge(), bm = W2.beam; if (!FX25.A || !(G.shields.length || w || bm || W2.bolts.length || G.arcs.length || ARS.missiles.length || AIR25.jets.length)) return;
  s25build(); fx25Start(); lit25Depth(true); const t = G.t, p = G.player, rnd = Math.random;
  for (const s of G.shields) { if (!fx25Seen(s.x, s.y, s.r * 1.2)) continue; const e = air25Dome(s), r = e.r, a = e.a, x = s.x, y = s.y, z = e.gz; ctx.globalCompositeOperation = 'source-over'; air25Shell(1, x, y, z, r, a);
    ctx.globalCompositeOperation = 'lighter'; const u = (t * 0.38) % 1.4; if (u < 1) { const k = u * 1.45; air25Ring(x, y, z + Math.sin(k) * r, Math.cos(k) * r, 0, TAU, 1.5, 110, 205, 255, 0.2 * a * Math.sin(u * Math.PI)); } // a pulse runs up from the rim
    if (e.pop > 0) air25Ring(x, y, z, r, 0, TAU, 5, 170, 230, 255, 0.8 * e.pop);
    ctx.globalCompositeOperation = 'source-over'; air25Ring(x, y, z, s.r + 6, 0, TAU, 1.8, 20, 44, 58, 0.36 * a); air25Ring(x, y, z, s.r + 6, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(s.life / s.max, 0, 1), 2.6, 132, 226, 255, 0.95 * a); ctx.globalCompositeOperation = 'lighter'; // time left
    for (const b of G.aliens) { const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy), g = d - s.r - b.r; if (g > 5 || g < -b.r || b.hp <= 0 || b.under || b.d.fly) continue; const q = s.r / (d || 1), h = b.r * 0.8, k = Math.sqrt(1 - (h / s.r) ** 2); air25Dot('halo', x + dx * q * k, y + dy * q * k, z + h, 26, 24, 120, 215, 255, (0.4 + 0.25 * Math.sin(t * 23 + b.x)) * a, dy > 0 ? 40 : 6); } } // where something leans on it
  ctx.globalCompositeOperation = 'lighter';
  if (AIR25.jets.length) { let b = null; for (const j of AIR25.jets) if (!b || j.b.max - j.b.life < b.max - b.life) b = j.b; // the pressurised jet at the nozzle, before the fire billows
    if (b.max - b.life < 0.09 && !p.dead) { const m = pl25Muzzle(p), z = d25G(m.x, m.y) + m.z, L = 74 + 10 * rnd(), x1 = m.x + Math.cos(p.ang) * L, y1 = m.y + Math.sin(p.ang) * L, z1 = z - 13, X = m.x, Y = d25Y(m.y, z), dx = x1 - X, dy = d25Y(y1, z1) - Y, l = Math.hypot(dx, dy), A = FX25.A, f = (t * 34 | 0) % FX25_FLM;
      lit25Line(m.y + 14); for (let i = 0; i < 2; i++) fx25Q(A.fl, ((f + i * 7) % FX25_FLM) * FX25_FW, i * FX25_FH, FX25_FW, FX25_FH, X + dx * (i ? 0.33 : 0.48), Y + dy * (i ? 0.33 : 0.48), i ? 6 : 10, l * (i ? 0.36 : 0.52), Math.atan2(dy, dx) + Math.PI / 2, 1, 255, i ? 240 : 205, i ? 200 : 140, 0.9); air25Dot('halo', m.x, m.y, z, 15, 15, 255, 176, 90, 0.7, 14); } }
  for (const b of W2.bolts) { air25Seen25(b); const f = b.life / b.max, L = Math.hypot(b.x1 - b.X, b.y1 - b.Y), nx = -(b.y1 - b.Y) / L, ny = (b.x1 - b.X) / L, W = f * f;
    air25Line('bhalo', b.X, b.Y, b.z0, b.x1, b.y1, b.z1, 8 + 26 * W, 70, 170, 255, 0.6 * f); air25Line('bhalo', b.X, b.Y, b.z0, b.x1, b.y1, b.z1, 4 + 9 * W, 130, 225, 255, 0.95 * f); air25Line('bcore', b.X, b.Y, b.z0, b.x1, b.y1, b.z1, 0.7 + 3 * W, 240, 252, 255, Math.min(1, f * 1.6));
    const st = 13, R = 5 + 12 * (1 - f), M = Math.min(L, 760); let px = b.X, py = b.Y, pz = b.z0; for (let s = st, i = 1; s < M; s += st, i++) { const a = i * 0.82 - t * 16, k = Math.min(1, s / 60) * R, h = s / L, x = b.X + (b.x1 - b.X) * h + nx * Math.cos(a) * k, y = b.Y + (b.y1 - b.Y) * h + ny * Math.cos(a) * k, z = lerp(b.z0, b.z1, h) + Math.sin(a) * k; air25Line('bhalo', px, py, pz, x, y, z, 2.6, 130, 215, 255, 0.9 * f); px = x; py = y; pz = z; } // a coil of ionised air opens round it
    air25Dot('halo', b.X, b.Y, b.z0, 46 * f, 40 * f, 150, 225, 255, f, 14); air25Dot('halo', b.x1, b.y1, b.z1, 60 * f, 52 * f, 150, 225, 255, f, 20); }
  if (bm && !p.dead) { const m = pl25Muzzle(p), X = m.x, Y = m.y, z0 = d25G(X, Y) + m.z, z1 = d25G(bm.x1, bm.y1) + 14, L = Math.hypot(bm.x1 - X, bm.y1 - Y) || 1, k = bm.ramp, fl = 0.86 + 0.14 * rnd();
    air25Line('bhalo', X, Y, z0, bm.x1, bm.y1, z1, 10 + 6 * k, 255, 62, 24, 0.55 * fl); air25Line('bhalo', X, Y, z0, bm.x1, bm.y1, z1, 4 + 2.5 * k, 255, 130 + 50 * k, 50 + 70 * k, fl); air25Line('bcore', X, Y, z0, bm.x1, bm.y1, z1, 0.9 + 1 * k, 255, 226 + 24 * k, 170 + 70 * k, 1);
    for (let d = (t * 900) % 70; d < L; d += 70) { const a = d / L, b = Math.min(1, (d + 26) / L); air25Line('bhalo', lerp(X, bm.x1, a), lerp(Y, bm.y1, a), lerp(z0, z1, a), lerp(X, bm.x1, b), lerp(Y, bm.y1, b), lerp(z0, z1, b), 6 + 2 * k, 255, 170, 90, 0.5); } // pulses running down it
    air25Dot('halo', X, Y, z0, 11, 10, 255, 150, 80, 0.8 * fl, 14); air25Dot('halo', bm.x1, bm.y1, z1, 24 + 18 * k, 21 + 16 * k, 255, 116, 48, 0.85 * fl, 18); air25Dot('core', bm.x1, bm.y1, z1, 3.4 + 3 * k, 3 + 2.6 * k, 255, 240, 214, fl, 18); }
  if (w) { const gz = d25G(p.x, p.y), ov = w.over > 0, c0 = ov ? 255 : 140, c1 = ov ? 90 + 80 * rnd() : 230, c2 = ov ? 70 : 255; // the ring lies round his feet
    if (w.charge > 0) { ctx.globalCompositeOperation = 'source-over'; air25Ring(p.x, p.y, gz, 27, 0, TAU, 2.4, 20, 44, 58, 0.45); air25Ring(p.x, p.y, gz, 27, -Math.PI / 2, -Math.PI / 2 + TAU * w.charge, 2.4, ov ? 255 : 96, c1 * 0.94, c2, 1); ctx.globalCompositeOperation = 'lighter'; air25Ring(p.x, p.y, gz, 27, -Math.PI / 2, -Math.PI / 2 + TAU * w.charge, 5, c0, c1, c2, 0.16);
      const m = pl25Muzzle(p), z = gz + m.z, k = w.charge, r = 2 + 5 * k + (ov ? rnd() * 2.5 : 0); air25Dot('halo', m.x, m.y, z, r * 4.4, r * 4.4, c0 * 0.8, c1, c2, 0.9, 16); air25Dot('core', m.x, m.y, z, r, r, 240, 252, 255, 1, 16);
      for (let i = 0; i < 6; i++) { const u = (t * 2.6 + i / 6) % 1, a = i * 2.4 + Math.floor(t * 2.6 + i / 6) * 1.7, R = (1 - u) * (12 + 12 * k), x = m.x + Math.cos(a) * R, y = m.y + Math.sin(a * 1.7) * R * 0.6, q = z + Math.sin(a) * R; air25Line('bhalo', x, y, q, lerp(x, m.x, 0.35), lerp(y, m.y, 0.35), lerp(q, z, 0.35), 1.7, c0, c1, c2, k * Math.sin(u * Math.PI), 16); } } // sparks drawn into the orb
    else air25Ring(p.x, p.y, gz, 27, -Math.PI / 2, -Math.PI / 2 + TAU * (w.cool / (w.coolMax || w.def.cool)), 1.6, 255, 140, 70, 0.6); }
  for (const ar of G.arcs) { if (!ar.z25) air25Arc(ar); const P = ar.pts, Z = ar.z25, f = Math.min(1, ar.t / 0.14);
    for (let i = 1; i < Z.length; i++) { const x0 = P[i * 2 - 2], y0 = P[i * 2 - 1], z0 = Z[i - 1], x1 = P[i * 2], y1 = P[i * 2 + 1], z1 = Z[i], L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L, n = clamp(Math.round(L / 17), 4, 12);
      for (let s = 0; s < 2; s++) { const J = s ? 15 : 10; let px = x0, py = y0, pz = z0; for (let k = 1; k <= n; k++) { const h = k / n, b = k === n ? 0 : Math.min(1, 4 * h * (1 - h) + 0.35), o = (rnd() - 0.5) * 2 * J * b, v = (rnd() - 0.5) * 1.7 * J * b, x = lerp(x0, x1, h) + nx * o, y = lerp(y0, y1, h) + ny * o, z = lerp(z0, z1, h) + v;
          air25Line('bhalo', px, py, pz, x, y, z, s ? 3 : 8, 80, 170, 255, (s ? 0.6 : 0.62) * f, 14); air25Line('bcore', px, py, pz, x, y, z, s ? 0.5 : 1.25, 225, 246, 255, (s ? 0.65 : 1) * f, 14);
          if (!s && k < n && rnd() < 0.3) { const a = rnd() * TAU, l = 10 + rnd() * 16; air25Line('bhalo', x, y, z, x + Math.cos(a) * l, y + Math.sin(a) * l, z + (rnd() - 0.6) * l, 1.8, 150, 215, 255, 0.8 * f, 14); } px = x; py = y; pz = z; } }
      air25Dot('halo', x1, y1, z1, 26, 23, 120, 205, 255, 0.85 * f, 24); air25Dot('halo', x1, y1, z1, 9, 8, 235, 250, 255, f, 24); }
    air25Dot('halo', P[0], P[1], Z[0], 18, 16, 130, 210, 255, 0.8 * f, 14); }
  for (const m of ARS.missiles) { const b = m.b; if (!b.on || b.blast !== m.blast) continue; const v = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / v, uy = b.vy / v, z = pl25ShotAbs(b), l = 26 + 10 * rnd(), x = b.x - ux * 5, y = b.y - uy * 5;
    air25Line('fhalo', x - ux * l, y - uy * l, z, x, y, z, 6, 255, 130, 44, 0.95, 10); air25Line('fcore', x - ux * l * 0.6, y - uy * l * 0.6, z, x, y, z, 2.1, 255, 232, 190, 1, 10); air25Dot('halo', x, y, z, 17, 15, 255, 160, 74, 0.75, 10);
    if (m.tgt && m.tgt.hp > 0) air25Dot('halo', b.x + ux * 5, b.y + uy * 5, z, 6, 6, 255, 80, 54, 0.5 + 0.5 * Math.sin(t * 30), 12); } // the seeker blinks
  lit25Depth(false); fx25End();
}
function air25Glow(E) {
  if (!FX25.A) return; const t = G.t;
  for (const s of G.shields) { if (!fx25Seen(s.x, s.y, s.r * 1.3)) continue; const a = s.life < 3 && Math.sin(t * 20) > 0 ? 0.4 : 1, z = d25G(s.x, s.y); for (let i = 0; i < 14; i++) { const k = i / 14 * TAU, c = Math.cos(k), n = Math.sin(k); E(s.x + c * s.r, d25Y(s.y, z) + n * s.r * (n > 0 ? V25.KY : 1), 20, '120,205,255', 0.16 * a); } }
  for (const g of G.gas) E(g.x, d25Y(g.y, d25G(g.x, g.y) + 20), g.r * 0.8, '140,230,70', 0.07 * Math.min(1, g.life / 1.5));
  for (const b of W2.bolts) { if (b.z0 === undefined) continue; const f = b.life / b.max, L = Math.hypot(b.x1 - b.X, b.y1 - b.Y), n = Math.min(14, Math.ceil(L / 34)); for (let i = 0; i <= n; i++) { const h = Math.min(1, i * 34 / L); E(lerp(b.X, b.x1, h), d25Y(lerp(b.Y, b.y1, h), lerp(b.z0, b.z1, h)), 26, '130,215,255', 0.5 * f); } }
  const bm = W2.beam; if (bm) { const m = pl25Muzzle(G.player), z0 = d25G(m.x, m.y) + m.z, z1 = d25G(bm.x1, bm.y1) + 14, L = Math.hypot(bm.x1 - m.x, bm.y1 - m.y) || 1, n = Math.min(12, Math.ceil(L / 26)); for (let i = 0; i <= n; i++) { const h = i / n; E(lerp(m.x, bm.x1, h), d25Y(lerp(m.y, bm.y1, h), lerp(z0, z1, h)), 14, '255,110,50', 0.36); } E(bm.x1, d25Y(bm.y1, z1), 26 + 16 * bm.ramp, '255,150,80', 0.7); }
  const w = air25Charge(); if (w && w.charge > 0) { const m = pl25Muzzle(G.player); E(m.x, d25Y(m.y, d25G(m.x, m.y) + m.z), 10 + 16 * w.charge, w.over > 0 ? '255,130,70' : '150,230,255', 0.8 * w.charge); }
  for (const ar of G.arcs) if (ar.z25) for (let i = 0; i < ar.z25.length; i++) E(ar.pts[i * 2], d25Y(ar.pts[i * 2 + 1], ar.z25[i]), 26, '130,205,255', 0.6 * Math.min(1, ar.t / 0.14));
}
