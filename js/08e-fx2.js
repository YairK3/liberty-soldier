/* FX2: textured particle effects for the GPU renderer (explosions, muzzle flashes). Canvas 2D keeps the 08-fx effects.
   Textures are white-on-alpha masks in assets/fx/ (Kenney Particle Pack, CC0, see assets/credits/fx.md), tinted as they are drawn.
   While variants are being compared, window.__fxv = { blast: 'a'|'b'|'c', muzzle: 'a'|'b'|'c' } picks one (tools/shots/clip.mjs fx=). */
const FX2_TEX = ['smoke_01', 'smoke_02', 'smoke_04', 'smoke_05', 'smoke_07', 'smoke_08', 'fire_01', 'fire_02', 'flame_01', 'flame_02', 'flame_03', 'flame_04', 'flame_05', 'flame_06',
  'muzzle_01', 'muzzle_02', 'muzzle_03', 'muzzle_04', 'muzzle_05', 'scorch_01', 'scorch_02', 'scorch_03', 'trace_01', 'trace_02', 'circle_05', 'circle_02', 'dirt_01', 'dirt_02', 'dirt_03',
  'spark_01', 'spark_02', 'spark_04', 'light_01', 'flare_01', 'star_04', 'star_08'];
const FX2 = { P: [], i: 0, tex: {}, loaded: 0, em: [], N: 6000 };
const FX2_SMOKE = ['smoke_01', 'smoke_02', 'smoke_04', 'smoke_05', 'smoke_07', 'smoke_08'], FX2_FIRE = ['fire_01', 'fire_02', 'smoke_04', 'smoke_07'], FX2_MUZ = ['muzzle_01', 'muzzle_02', 'muzzle_03', 'muzzle_04', 'muzzle_05'];
const FX2_RAMP = [[0, 255, 250, 225], [0.1, 255, 226, 130], [0.28, 255, 160, 52], [0.5, 236, 92, 22], [0.75, 130, 34, 8], [1, 40, 10, 4]]; // fire by age: white-hot to dull red
for (const n of FX2_TEX) { const im = new Image(); im.onload = () => { FX2.loaded++; }; im.src = 'assets/fx/' + n + '.webp'; FX2.tex[n] = im; }
function fx2On() { return typeof GLX !== 'undefined' && GLX.on && fxOn() && FX2.loaded === FX2_TEX.length; }
function fx2V(k, d) { const v = window.__fxv; return (v && v[k]) || d; }
function fx2Pick(a) { return FX2.tex[a[(Math.random() * a.length) | 0]]; }

/* mode 0: lit by the light map (smoke, dust, chunks). 1: additive. 2: fire (additive, coloured by age along FX2_RAMP) */
function fx2(tex, x, y, vx, vy, life, s0, s1, mode, r, g, b, a) {
  if (!FX2.P.length) for (let i = 0; i < FX2.N; i++) FX2.P.push({ on: false, tn: null });
  const q = FX2.P[FX2.i]; FX2.i = (FX2.i + 1) % FX2.N;
  q.on = true; q.tex = tex; q.x = x; q.y = y; q.vx = vx; q.vy = vy; q.life = life; q.t = 0; q.s0 = s0; q.s1 = s1; q.mode = mode | 0;
  q.r = r == null ? 255 : r; q.g = g == null ? 255 : g; q.b = b == null ? 255 : b; q.a = a == null ? 1 : a;
  q.rot = Math.random() * TAU; q.spin = 0; q.drag = 0; q.rise = 0; q.wind = 0; q.fin = 0; q.fout = 0.5; q.heat = 0; q.cool = 2;
  q.h = 0; q.vh = 0; q.grav = 0; q.str = 0; q.delay = 0; q.len = 0; q.trail = 0; q.tt = 0; q.hot = 0; q.flick = 0; q.under = false;
  if (!q.tn) q.tn = GLX.tint(tex, 255, 255, 255, 1);
  return q;
}
function fx2Update(dt) {
  const P = FX2.P, wx = G.wind.x, wy = G.wind.y;
  for (let i = 0; i < P.length; i++) {
    const q = P[i]; if (!q.on) continue;
    if (q.delay > 0) { q.delay -= dt; continue; }
    q.t += dt; if (q.t >= q.life) { q.on = false; continue; }
    if (q.drag) { const d = Math.exp(-q.drag * dt); q.vx *= d; q.vy *= d; }
    q.vy -= q.rise * dt; q.x += (q.vx + wx * q.wind) * dt; q.y += (q.vy + wy * q.wind) * dt; q.rot += q.spin * dt;
    if (q.heat > 0) q.heat = Math.max(0, q.heat - q.cool * dt);
    if (q.grav) {
      q.vh -= q.grav * dt; q.h += q.vh * dt;
      if (q.h < 0) { q.h = 0; if (q.vh < -90) { q.vh *= -0.32; q.vx *= 0.5; q.vy *= 0.5; q.spin *= 0.5; } else { q.vh = 0; q.grav = 0; q.vx = q.vy = 0; q.spin = 0; q.trail = 0; } }
      if (q.trail && (q.tt -= dt) <= 0) { // burning chunk: a thread of fire and smoke behind it
        q.tt = 0.028; const k = 1 - q.t / q.life;
        const f = fx2(fx2Pick(FX2_FIRE), q.x, q.y - q.h, rand(-8, 8), rand(-8, 8), 0.22, q.trail * 0.5, q.trail * 1.1, 2); f.hot = 0.15; f.a = 0.8 * k;
        if (Math.random() < 0.6) { const s = fx2(fx2Pick(FX2_SMOKE), q.x, q.y - q.h, rand(-6, 6), rand(-6, 6), rand(0.7, 1.3), q.trail * 0.6, q.trail * 2.2, 0, 30, 26, 24, 0.3 * k); s.wind = 1; s.fin = 0.08; s.spin = rand(-1, 1); }
      }
    }
  }
  for (let i = FX2.em.length - 1; i >= 0; i--) { // lingering ground fires
    const e = FX2.em[i]; e.t += dt; if (e.t >= e.life) { FX2.em.splice(i, 1); continue; }
    const k = 1 - e.t / e.life;
    if ((e.n -= dt) <= 0) { e.n = 0.05;
      const f = fx2(fx2Pick(FX2_FIRE), e.x + rand(-e.r, e.r) * 0.5, e.y + rand(-e.r, e.r) * 0.5, rand(-10, 10), -rand(20, 50), rand(0.3, 0.55), e.r * 0.5 * k + 3, e.r * (0.9 * k + 0.2), 2); f.hot = 0.12; f.spin = rand(-2, 2); f.a = 0.85;
      if (Math.random() < 0.35) { const s = fx2(fx2Pick(FX2_SMOKE), e.x + rand(-e.r, e.r) * 0.4, e.y - e.r * 0.4, rand(-8, 8), -rand(25, 50), rand(1.4, 2.4), e.r * 0.5, e.r * 1.8, 0, 26, 23, 22, 0.42); s.wind = 1.2; s.fin = 0.2; s.heat = 0.7; s.cool = 1.6; s.spin = rand(-0.6, 0.6); }
      if (Math.random() < 0.25) addLight(e.x, e.y, e.r * 6 * (0.8 + Math.random() * 0.4), '255,140,60', 0.12, 0.5 * k);
    }
  }
}
function fx2Clear() { for (const q of FX2.P) q.on = false; FX2.em.length = 0; }
/* emis false: the lit particles, in the world pass. emis true (after the light map): additive ones, and the fire glow on the underside of fresh smoke */
function fx2Draw(vis, emis) {
  const P = FX2.P; if (!P.length) return;
  const base = ctx.getTransform(), t = G.t;
  ctx.globalCompositeOperation = emis ? 'lighter' : 'source-over';
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < P.length; i++) { // ground marks first
    const q = P[i]; if (!q.on || q.delay > 0 || q.under !== (pass === 0)) continue;
    const m = q.mode; if (!emis && m) continue; if (emis && !m && q.heat < 0.03) continue;
    const k = q.t / q.life, e = 1 - (1 - k) * (1 - k), s = q.s0 + (q.s1 - q.s0) * e;
    if (!vis(q.x, q.y, s * 2 + 40)) continue;
    let a = q.a * (q.fin ? Math.min(1, q.t / q.fin) : 1) * (k > q.fout ? (1 - k) / (1 - q.fout) : 1), r = q.r, g = q.g, b = q.b;
    if (m === 2) { const u = Math.min(0.999, k * (1 - q.hot) + q.hot); let j = 1; while (FX2_RAMP[j][0] < u) j++; const A = FX2_RAMP[j - 1], B = FX2_RAMP[j], f = (u - A[0]) / (B[0] - A[0]); r = A[1] + (B[1] - A[1]) * f; g = A[2] + (B[2] - A[2]) * f; b = A[3] + (B[3] - A[3]) * f; }
    else if (emis && !m) { a *= q.heat * q.heat * 0.4; r = 255; g = 70 + 60 * q.heat; b = 24; }
    if (q.flick) a *= 0.6 + 0.4 * Math.sin(t * q.flick + i);
    if (a < 0.012) continue;
    const tn = q.tn, c = tn.glTint; tn.glSrc = q.tex; c[0] = r; c[1] = g; c[2] = b; c[3] = 1;
    ctx.globalAlpha = Math.min(1, a);
    if (q.str || q.len) { const sp = Math.hypot(q.vx, q.vy), L = q.len || Math.max(s, sp * q.str); ctx.translate(q.x, q.y - q.h); ctx.rotate(Math.atan2(q.vy, q.vx) + Math.PI / 2); ctx.drawImage(tn, -s, -L * 0.5, s * 2, L); }
    else { ctx.translate(q.x, q.y - q.h); ctx.rotate(q.rot); ctx.drawImage(tn, -s, -s, s * 2, s * 2); }
    ctx.setTransform(base);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}

/* fire and flashes into the glow map, so they bloom. Strength by the bloom variant: a none (as before), b strong, c heavy */
function fx2Glow(E) {
  const bv = fx2V('bloom', 'a'), K = bv === 'c' ? 0.85 : bv === 'b' ? 0.5 : 0; if (!K) return;
  const P = FX2.P;
  for (let i = 0; i < P.length; i++) {
    const q = P[i]; if (!q.on || q.delay > 0 || q.mode === 0 || q.under || q.str || q.s1 < 6) continue;
    const k = q.t / q.life, s = q.s0 + (q.s1 - q.s0) * (1 - (1 - k) * (1 - k)), a = q.a * (k > q.fout ? (1 - k) / (1 - q.fout) : 1) * K;
    if (a < 0.03) continue;
    E(q.x, q.y - q.h, (q.len ? Math.max(s, q.len * 0.6) : s) * 1.5, q.mode === 2 ? (k < 0.3 ? '255,220,150' : k < 0.6 ? '255,140,50' : '200,60,20') : '255,220,170', q.mode === 2 ? a * (1 - k) : a * 0.7);
  }
}

/* explosion. Variants: a = rolling fireball and black smoke, b = flash and shockwave with a wall of dust, c = firestorm (burning debris, ground fires, embers) */
function fx2Blast(x, y, r) {
  const v = fx2V('blast', 'a'), T = FX2.tex, big = r >= 70, ld = clamp(1.4 - G.booms.length * 0.1, 0.45, 1), K = SAVE.controls.blast;
  const ring = (n, fn) => { n = Math.ceil(n * ld); for (let i = 0; i < n; i++) fn(i / n * TAU + rand(-0.25, 0.25), i); };
  // cooling ground and scorch glow
  { const q = fx2(T['scorch_0' + (1 + (Math.random() * 3 | 0))], x, y, 0, 0, v === 'c' ? 4 : 2.6, r * 1.15, r * 1.15, 1, 255, 96, 24, 0.55); q.fout = 0.05; q.under = true; }
  // flash
  { const fs = v === 'b' ? 2.3 : 1.6, q = fx2(T.light_01, x, y, 0, 0, v === 'b' ? 0.13 : 0.1, r * fs, r * fs * 1.3, 1, 255, 246, 225, K * SAVE.acc.flash); q.fout = 0;
    const s = fx2(T.star_08, x, y, 0, 0, 0.09, r * 1.9, r * 2.6, 1, 255, 235, 200, 0.8 * K * SAVE.acc.flash); s.fout = 0; s.rot = rand(-0.3, 0.3);
    const fl = fx2(T.flare_01, x, y, 0, 0, 0.16, r * 3.2, r * 4, 1, 255, 220, 170, 0.55 * K * SAVE.acc.flash); fl.fout = 0; fl.rot = 0; }
  // shock ring
  { const q = fx2(T.circle_05, x, y, 0, 0, v === 'b' ? 0.36 : 0.26, r * 0.4, r * (v === 'b' ? 3.6 : 2.5), 1, 255, 240, 220, v === 'b' ? 0.75 : 0.42); q.fout = 0; q.rot = 0;
    if (v === 'b') { const q2 = fx2(T.circle_02, x, y, 0, 0, 0.5, r * 0.3, r * 2.8, 1, 255, 200, 150, 0.35); q2.fout = 0; q2.delay = 0.04; } }
  // fireball
  ring(v === 'c' ? 16 : v === 'b' ? 7 : 12, (a) => { const d = Math.random() * r * 0.35, sp = r * rand(1.2, 2.6);
    const q = fx2(fx2Pick(FX2_FIRE), x + Math.cos(a) * d, y + Math.sin(a) * d, Math.cos(a) * sp, Math.sin(a) * sp - rand(10, 40), (v === 'c' ? rand(0.6, 1.1) : v === 'b' ? rand(0.28, 0.45) : rand(0.45, 0.85)) * (big ? 1.2 : 1), r * rand(0.22, 0.34), r * rand(0.6, 0.9), 2);
    q.drag = 5; q.spin = rand(-1.6, 1.6); q.hot = rand(0, 0.12); q.fout = 0.55; q.a = 0.9 * K; });
  { const q = fx2(fx2Pick(FX2_FIRE), x, y, 0, -20, big ? 0.7 : 0.5, r * 0.5, r * 1.05, 2); q.fout = 0.4; q.a = K; q.spin = rand(-0.6, 0.6); }
  // smoke column
  const sc = v === 'b' ? [78, 68, 60] : [26, 23, 22];
  ring(v === 'c' ? 14 : v === 'b' ? 8 : 11, (a) => { const d = Math.random() * r * 0.4, sp = r * rand(0.4, 1.3);
    const q = fx2(fx2Pick(FX2_SMOKE), x + Math.cos(a) * d, y + Math.sin(a) * d, Math.cos(a) * sp, Math.sin(a) * sp, (big ? rand(3, 5.2) : rand(1.8, 3.2)) * (v === 'c' ? 1.25 : 1), r * rand(0.28, 0.4), r * rand(0.85, 1.25), 0, sc[0], sc[1], sc[2], v === 'b' ? 0.5 : 0.72);
    q.drag = 2.6; q.rise = 5; q.wind = 1.3; q.delay = rand(0.05, 0.3); q.fin = 0.2; q.fout = 0.35; q.heat = 1; q.cool = v === 'c' ? 1.3 : 2.2; q.spin = rand(-0.5, 0.5); });
  // dust rolling out along the ground
  if (r >= 40 && G.world) { const c = String(hexRgb(G.world.pal.ground)).split(',').map(n => Math.min(255, +n * 1.25 + 18));
    ring(v === 'b' ? 30 : 16, (a, i) => { const sp = r * rand(3, 4.4) * (v === 'b' ? 1.3 : 1);
      const q = fx2(fx2Pick(FX2_SMOKE), x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.9, 1.7) * (v === 'b' ? 1.4 : 1), r * 0.14, r * rand(0.45, 0.7), 0, c[0], c[1], c[2], v === 'b' ? 0.5 : 0.32);
      q.drag = 3.6; q.wind = 0.6; q.fin = 0.06; q.fout = 0.25; q.spin = rand(-1, 1); }); }
  // sparks
  ring((v === 'b' ? 46 : 28) + r / 6, (a, i) => { const sp = rand(260, 900) * Math.min(1.8, r / 70);
    const q = fx2(T.trace_01, x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.3, 0.85), rand(1.6, 2.6), 0.6, 1, 255, i % 3 ? 205 : 240, i % 3 ? 130 : 200, 1); q.drag = 3.2; q.str = 0.055; q.fout = 0.3; });
  // chunks thrown up; burning ones leave trails
  ring(v === 'b' ? 18 : 12, (a, i) => { const sp = rand(70, 260) * Math.min(1.6, r / 70), burn = v === 'c' ? i % 4 !== 3 : v === 'a' ? i % 3 === 0 : false;
    const q = fx2(T['dirt_0' + (1 + i % 3)], x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.6, 2.6), rand(3, 6), rand(3, 6), 0, 34, 30, 27, 1); q.h = 2; q.vh = rand(180, 420) * Math.min(1.5, r / 70); q.grav = 900; q.spin = rand(-9, 9); q.fout = 0.8;
    if (burn) { q.trail = rand(7, 12) * Math.min(1.4, r / 80); q.r = 255; q.g = 140; q.b = 50; } });
  // embers
  ring(v === 'c' ? 40 : 14, () => { const a = Math.random() * TAU, sp = rand(30, 190) * Math.min(1.6, r / 70);
    const q = fx2(T.light_01, x + rand(-r, r) * 0.4, y + rand(-r, r) * 0.4, Math.cos(a) * sp, Math.sin(a) * sp, rand(1.4, v === 'c' ? 4.2 : 2.6), rand(1.6, 2.8), 1, 1, 255, rand(120, 190), 50, 1); q.drag = 1.4; q.rise = 22; q.wind = 2; q.flick = rand(14, 26); q.delay = rand(0, 0.25); });
  if (v === 'c') for (let i = 0, n = big ? 5 : 3; i < n; i++) { const a = Math.random() * TAU, d = rand(0.2, 0.95) * r; FX2.em.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, r: rand(8, 15) * Math.min(1.5, r / 80), t: 0, life: rand(2.4, 4.4), n: rand(0, 0.2) }); }
  // light: a white flash, the fireball, then the ground cooling
  addLight(x, y, r * (v === 'b' ? 6.5 : 5), '255,244,220', 0.11, 1.25 * K, true);
  addLight(x, y, r * 3.8, '255,176,96', v === 'c' ? 0.9 : big ? 0.7 : 0.5, 1 * K, true);
  addLight(x, y, r * 2.2, '255,96,36', v === 'c' ? 3.2 : 2, 0.5);
}

/* muzzle flash. Variants: a = star flash, b = long tongue with side jets and sparks, c = short burst with heavy smoke */
function fx2Muzzle(x, y, ang, big, col) {
  const v = fx2V('muzzle', 'a'), T = FX2.tex, ca = Math.cos(ang), sa = Math.sin(ang), S = big ? 1.5 : 1;
  const flash = (tex, len, wd, off, a, life, r, g, b) => { const q = fx2(tex, x + ca * off, y + sa * off, ca, sa, life || 0.06, wd, wd, 1, r || 255, g || 176, b || 84, a); q.fout = 0.3; q.len = len; return q; };
  const core = (s) => { const c = fx2(T.light_01, x + ca * 5, y + sa * 5, 0, 0, 0.05, s, s * 1.2, 1, 255, 244, 214, 0.9); c.fout = 0; };
  const wisp = (n, life, s1, a, heat) => { for (let i = 0; i < n; i++) { const d = ang + rand(-0.4, 0.4), sp = rand(40, 90); const s = fx2(fx2Pick(FX2_SMOKE), x + ca * 12, y + sa * 12, Math.cos(d) * sp, Math.sin(d) * sp, life * rand(0.8, 1.2), 4, s1 * rand(0.8, 1.2), 0, 172, 170, 166, a); s.drag = 2.6; s.wind = 1; s.fin = 0.06; s.fout = 0.3; s.heat = heat; s.cool = 5; s.spin = rand(-1, 1); } };
  if (v === 'a') { // star: a forward prong and four short side prongs
    flash(fx2Pick(FX2_MUZ), 62 * S, 13 * S, 27 * S, 1);
    for (const o of [0.85, -0.85, 1.9, -1.9]) { const q = fx2(T.trace_02, x + Math.cos(ang + o) * 9 * S, y + Math.sin(ang + o) * 9 * S, Math.cos(ang + o), Math.sin(ang + o), 0.05, 4 * S, 4 * S, 1, 255, 170, 80, 0.95); q.len = (Math.abs(o) < 1 ? 30 : 18) * S; q.fout = 0.2; }
    core(9 * S); if (Math.random() < 0.5) wisp(1, 0.7, 16, 0.18, 0.5);
    addLight(x, y, 250 * S, '255,206,140', 0.07, 1.15, fx2V('shadow', 'a') === 'c', 0.25);
  } else if (v === 'b') { // tongue: a long jet of flame, side jets from the brake, sparks down the barrel line
    flash(T['flame_0' + (1 + (Math.random() * 4 | 0))], 120 * S, 15 * S, 52 * S, 1, 0.07, 255, 160, 70);
    flash(fx2Pick(FX2_MUZ), 50 * S, 9 * S, 22 * S, 1, 0.05, 255, 230, 170);
    for (const sd of [-1, 1]) { const q = fx2(fx2Pick(FX2_MUZ), x + ca * 3 - sa * sd * 10 * S, y + sa * 3 + ca * sd * 10 * S, -sa * sd, ca * sd, 0.05, 5 * S, 5 * S, 1, 255, 180, 90, 0.9); q.len = 24 * S; q.fout = 0.2; }
    for (let i = 0, n = big ? 6 : 3; i < n; i++) { const a = ang + rand(-0.22, 0.22), sp = rand(420, 900); const q = fx2(T.trace_01, x + ca * 10, y + sa * 10, Math.cos(a) * sp, Math.sin(a) * sp, rand(0.12, 0.3), 1.3, 0.5, 1, 255, 210, 130, 1); q.drag = 4; q.str = 0.05; q.fout = 0.2; }
    core(7 * S); wisp(1, 1, 20, 0.2, 0.8);
    addLight(x + ca * 40, y + sa * 40, 300 * S, '255,186,110', 0.08, 1.25, false, 0.2);
  } else { // burst: a short fat fireball and a cloud of gun smoke that builds up while you fire
    const q = fx2(fx2Pick(FX2_FIRE), x + ca * 14 * S, y + sa * 14 * S, ca * 120, sa * 120, 0.09, 12 * S, 26 * S, 2); q.hot = 0.05; q.fout = 0.2; q.drag = 8;
    flash(fx2Pick(FX2_MUZ), 34 * S, 18 * S, 14 * S, 0.9, 0.045);
    core(12 * S); wisp(2, 1.9, 30, 0.3, 0.9);
    addLight(x, y, 340 * S, '255,220,160', 0.06, 1.4, false, 0.3);
  }
}
