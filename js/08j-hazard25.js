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
