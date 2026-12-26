/* 2.5D hazards: fire whirls and cryo geysers as standing columns of the fx25 particles (08f), with real height, light and shadow.
   The rules stay in 06e-terrain; this only looks. haz25Update from g25Update, haz25Lights from g25Light. While g25On(), 06e draws neither
   its flat whirls and jets nor their flat lights and particles; the geyser's warning ring stays, it lies on the ground.

   A whirl is carried by "orbs": particles whose place is an angle and a height round a moving middle (fx25Update reads q.orb), so the whole
   column leans and follows when it wanders. */
const HAZ25 = { H: 210, w: new WeakMap(), g: new WeakMap() };
const haz25R = f => 7 + 22 * f * f + 5 * f; // half width of the column at height f (0..1): a narrow foot, a wide mouth
function haz25Orb(q, o) { // where an orb is now: called by fx25Update in place of the straight-line move
  const f = Math.min(1.25, q.h / HAZ25.H), R = haz25R(f) * q.cr; q.ca += q.cp * o.dt / (0.55 + f);
  q.x = o.x - o.vx * f * f * 0.5 + Math.sin(o.t * 1.7 + f * 3) * 12 * f + Math.cos(q.ca) * R; q.y = o.y - o.vy * f * f * 0.5 + Math.cos(o.t * 1.3 + f * 3) * 9 * f + Math.sin(q.ca) * R; q.gz = o.z;
}
function haz25Near(o, m) { return d2(o.x, o.y, G.cam.x, G.cam.y) < m * m; }
function haz25Update(dt) {
  if (!TERR.whirls.length && !TERR.gey.length) return; fx25Ready(); const slim = AQ.level > 0 ? 0.6 : 1;
  for (const wh of TERR.whirls) {
    let o = HAZ25.w.get(wh); if (!o) HAZ25.w.set(wh, o = { n: 0, e: 0, d: 0, t: Math.random() * 9 });
    o.x = wh.x; o.y = wh.y; o.vx = wh.vx; o.vy = wh.vy; o.z = d25G(wh.x, wh.y); o.dt = dt; o.t += dt; if (!haz25Near(wh, 1100)) continue;
    for (o.n += dt * 95 * slim; o.n > 1; o.n--) { // fire that climbs and turns, soot at the mouth
      const core = Math.random() < 0.3, up = rand(150, 215), L = rand(1.1, 1.5), q = fx25Puff(wh.x, wh.y, rand(0, 14), 0, 0, up, L, rand(10, 13), rand(20, 29), 40, 32, 28, 0.95);
      q.orb = o; q.ca = Math.random() * TAU; q.cp = rand(6.5, 9.5); q.cr = core ? rand(0, 0.35) : rand(0.75, 1.1); q.heat = 1; q.cool = L * (core ? rand(1.3, 1.7) : rand(0.95, 1.4)); q.spin = rand(2, 4); q.fin = 0.08; q.fout = 0.55; q.sh = 0.5; haz25Orb(q, o); }
    for (o.d += dt * 9 * slim; o.d > 1; o.d--) { const a = Math.random() * TAU, q = fx25Dust(wh.x + Math.cos(a) * 22, wh.y + Math.sin(a) * 22, 9, 30, rand(0.7, 1.1), 0.34); q.vx = -Math.sin(a) * 90 + wh.vx; q.vy = Math.cos(a) * 90 + wh.vy; q.vh = 12; } // dust dragged round the foot
    for (o.e += dt * 20 * slim; o.e > 1; o.e--) { const h = rand(20, HAZ25.H), a = Math.random() * TAU, R = haz25R(h / HAZ25.H), q = fx25Ember(wh.x, wh.y, h, R, 60, rand(0.7, 1.8)), v = rand(80, 190); q.vx = -Math.sin(a) * v; q.vy = Math.cos(a) * v; } // embers flung off it
  }
  const am = fx25Amb(), wb = clamp(0.62 / ((am[0] + am[1] + am[2]) / 3 + 0.01), 1, 2.6), wt = i => wb * clamp(((am[0] + am[1] + am[2]) / 3 + 0.01) / (am[i] + 0.01), 0.6, 1.9), wr = wt(0), wg = wt(1), wl = wt(2); // steam scatters what light there is: it stays pale at night, not blue
  for (const g of TERR.gey) { if (!haz25Near(g, 1000)) continue;
    let o = HAZ25.g.get(g); if (!o) HAZ25.g.set(g, o = { n: 0, st: 0 });
    const mist = (h, vh, L, s0, s1, a, sp) => { const b = Math.random() * TAU, q = fx25Puff(g.x + Math.cos(b) * 6, g.y + Math.sin(b) * 5, h, Math.cos(b) * sp, Math.sin(b) * sp, vh, L, s0, s1, 206 * wr, 222 * wg, 232 * wl, a); q.drag = 1.1; q.wind = 0.8; q.fin = 0.12; q.fout = 0.25; q.sh = 0.25; q.fill = 0.7; return q; };
    if (g.st === 2 && o.st !== 2) { // it goes off: a ring of frost along the ground and slabs of ice thrown up
      for (let i = 0; i < 30; i++) { const a = i / 30 * TAU + rand(-0.12, 0.12), v = rand(130, 330), q = fx25Puff(g.x + Math.cos(a) * 14, g.y + Math.sin(a) * 14, 3, Math.cos(a) * v, Math.sin(a) * v, rand(4, 22), rand(1.1, 1.8), 10, rand(30, 42), 210 * wr, 226 * wg, 236 * wl, 0.36); q.fill = 0.6; q.drag = 3.1; q.fout = 0.15; q.spin = rand(-1, 1); }
      for (let i = 0; i < 12; i++) { const a = Math.random() * TAU, v = rand(30, 120), q = fx25P(FX25_ROCK, g.x, g.y, 6, Math.cos(a) * v, Math.sin(a) * v, rand(220, 420), rand(1.6, 2.6), 0, 0); q.s0 = q.s1 = rand(1.6, 4); q.grav = 760; q.spin = rand(-9, 9); q.fout = 0.8; q.r = 130 * wb; q.g = 190 * wb; q.b = 235 * wb; } }
    o.st = g.st;
    const rate = g.st === 2 ? 150 : g.st === 1 ? 16 : 2.2;
    for (o.n += dt * rate * slim; o.n > 1; o.n--) {
      if (g.st === 0) mist(2, rand(12, 24), rand(1.6, 2.6), 5, rand(14, 22), 0.2, 4);
      else if (g.st === 1) mist(2, rand(40, 90) * (1.4 - g.t / 1.6 * 0.6), rand(0.8, 1.3), 5, rand(14, 24), 0.34, 14);
      else { const k = clamp(g.t / 1.1, 0, 1); // the jet: spears of water with a sheath of cloud that hangs and drifts off
        const z = Math.random();
        if (z < 0.5) { const a = Math.random() * TAU, v = rand(2, 14), q = fx25Puff(g.x + Math.cos(a) * 4, g.y + Math.sin(a) * 3, 6, Math.cos(a) * v, Math.sin(a) * v, rand(600, 860) * (0.45 + 0.55 * k), rand(0.7, 1.1), 8, rand(20, 30), 236 * wr, 244 * wg, 250 * wl, 0.95); q.drag = 1.1; q.grav = 460; q.fill = 0.95; q.fout = 0.35; q.spin = rand(-2, 2); }
        else if (z < 0.72) { const a = Math.random() * TAU, v = rand(20, 95), q = fx25P(FX25_STREAK, g.x, g.y, 8, Math.cos(a) * v, Math.sin(a) * v, rand(380, 600) * (0.5 + 0.5 * k), rand(0.7, 1.2), rand(0.8, 1.4), 0.5); q.r = 150; q.g = 205; q.b = 245; q.a = 0.55; q.grav = 900; q.str = 0.05; q.fout = 0.4; }
        else { const q = mist(rand(6, 40), rand(210, 360) * (0.45 + 0.55 * k), rand(1.4, 2.4), 9, rand(30, 48), 0.55, 26); q.drag = 1.7; q.sh = 0.5; } } }
  }
}
function haz25Lights() {
  for (const wh of TERR.whirls) { if (!haz25Near(wh, 1400)) continue; const f = 0.86 + 0.1 * Math.sin(G.t * 17 + wh.ph) + 0.06 * Math.sin(G.t * 31 + wh.ph * 2), z = d25G(wh.x, wh.y); lit25Light(wh.x, wh.y, z + 55, 400, '255,128,48', 1.25 * f, true); lit25Light(wh.x, wh.y, z + 150, 280, '255,96,34', 0.6 * f, false); }
  for (const g of TERR.gey) if (g.st && haz25Near(g, 1000)) lit25Light(g.x, g.y, d25G(g.x, g.y) + (g.st === 2 ? 70 : 16), g.st === 2 ? 260 : 120, '150,215,255', g.st === 2 ? 0.42 * clamp(g.t / 0.4, 0, 1) : 0.35 + 0.2 * Math.sin(G.t * 10), g.st === 2);
}
/* the vent itself, baked into the ground tiles (t25Decals, 07o-terrain25): a frost fan, a cracked collar of ice and a hole whose far wall catches the light */
function haz25Ground(w, g, near) {
  if (w.vents) for (const v of w.vents) {
    if (!near(v.x, v.y, 90)) continue; const rr = mulberry32(v.s), N = 24, L = V25.SUN, sn = Math.hypot(L[0], L[1]) || 1, lx = L[0] / sn, ly = L[1] / sn; g.save(); g.translate(v.x, v.y); g.lineCap = g.lineJoin = 'round';
    const f = g.createRadialGradient(0, 0, 12, 0, 0, 84); f.addColorStop(0, 'rgba(232,246,255,.85)'); f.addColorStop(0.5, 'rgba(214,234,248,.42)'); f.addColorStop(1, 'rgba(214,234,248,0)'); g.fillStyle = f; g.fillRect(-84, -84, 168, 168);
    for (let i = 0; i < 22; i++) { const dark = i % 3 === 0, n = 4 + (rr() * 3 | 0), st = 4 + rr() * 5; let a = rr() * TAU, q = 21 + rr() * 6, x = Math.cos(a) * q, y = Math.sin(a) * q; for (let j = 0; j < n; j++) { const b = a + (rr() - 0.5) * (dark ? 1.5 : 0.4), u = x + Math.cos(b) * st, t = y + Math.sin(b) * st; g.strokeStyle = dark ? 'rgba(66,104,134,.55)' : 'rgba(244,251,255,.45)'; g.lineWidth = (dark ? 1.3 : 2.4) * (1 - j / n); g.beginPath(); g.moveTo(x, y); g.lineTo(u, t); g.stroke(); x = u; y = t; } } // rime blown outward, and cracks
    for (let i = 0; i < N; i++) { // slabs of the collar, each with a shadow, a dark edge and a lit one
      const a = i / N * TAU + (rr() - 0.5) * 0.5, big = rr() < 0.4 ? 1.5 : 0.8, r = 21 + rr() * 6 + big, h = (3 + rr() * 4) * big, wd = (3.4 + rr() * 3) * big, x = Math.cos(a) * r, y = Math.sin(a) * r, tw = (rr() - 0.5) * 1.6, q = [0, 1, 2, 3, 4, 5].map(k => { const t = tw + (k + rr() * 0.6) / 6 * TAU; return [Math.cos(t) * h * (0.75 + rr() * 0.5), Math.sin(t) * wd * (0.75 + rr() * 0.5)]; });
      const pth = (ox, oy, k) => { g.beginPath(); for (const [u, t] of q) { const c = Math.cos(a), s = Math.sin(a); g.lineTo(x + ox + (u * c - t * s) * k, y + oy + (u * s + t * c) * k); } g.closePath(); };
      g.fillStyle = 'rgba(8,18,30,.42)'; pth(-lx * 5, -ly * 5, 1.05); g.fill();
      const d = g.createLinearGradient(x + lx * h, y + ly * h, x - lx * h, y - ly * h); d.addColorStop(0, 'rgb(244,249,253)'); d.addColorStop(0.5, 'rgb(196,214,226)'); d.addColorStop(1, 'rgb(104,132,154)'); g.fillStyle = d; pth(0, 0, 1); g.fill(); g.strokeStyle = 'rgba(248,253,255,.7)'; g.lineWidth = 0.7; pth(lx * 0.6, ly * 0.6, 0.92); g.stroke(); }
    g.beginPath(); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU, r = 16.5 + rr() * 3.6; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fillStyle = 'rgb(66,108,138)'; g.fill(); g.clip();
    const h = g.createRadialGradient(0, 7, 3, 0, 6, 21); h.addColorStop(0, 'rgb(4,9,16)'); h.addColorStop(0.62, 'rgb(9,20,32)'); h.addColorStop(1, 'rgba(24,56,80,0)'); g.fillStyle = h; g.fillRect(-24, -24, 48, 48); // the camera looks north, so the far wall shows and the near one does not
    g.strokeStyle = 'rgba(150,204,234,.35)'; g.lineWidth = 0.9; for (let i = 0; i < 9; i++) { const u = -14 + i * 3.5 + rr() * 2; g.beginPath(); g.moveTo(u, -20); g.lineTo(u * 0.8, -7 + rr() * 5); g.stroke(); }
    g.restore();
  }
}
