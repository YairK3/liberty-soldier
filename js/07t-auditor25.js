/* Auditor: drawing for both views (rules: 04o-auditor.js; bake: tools/bake/p25/auditor.js; docs/aaa/enemy-auditor.md).
   2.5D sheets au-* are the p25 set `auditor` (loaded by 07p-player25 on missions with this type); the top-down ones aut-* are the same models
   seen from straight above, layouts in p25/auditor-top.json, loaded here. In both views the three legs are live: planted feet, two baked
   segments a leg put between the joints (auSeg), so it can walk, spread its stance and stand on uneven ground without baked frames. */
const AU25 = {
  L1: 29, L2: 47, HUB: 5, HZ: 44,          // femur, tibia, hip ring radius and the height it is modelled at
  H: [49, 33], R: [20, 37],                // hip height and foot distance: walking, deployed
  AZ: [Math.PI / 3, Math.PI, -Math.PI / 3], // two legs forward, one back to take the recoil
  STEP: 0.15, top: null, wait: null, k: 1.12, // top-down bodies are drawn a little larger, like the other Tithe units there
  K: { x: 0, y: 0, z: 0 }, P: [0, 0], M: { x: 0, y: 0, z: 0 }, C: [0, 0, 0, 0],
};
TI25_U.auditor = { r0: 12, legs: 'au-tibia', body: 'au-aim', dead: 'au-dead', tum: 'au-tum', top: 92, mid: 50, lie: 10, up: 18 };
if (!V25.on) {
  AU25.wait = fetch(PAINT.base + 'p25/auditor-top.json?v=' + (window.__VER || 1)).then(r => r.ok ? r.json() : null).then(m => { AU25.top = m; }).catch(() => {});
  (window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'auditor', files: () => AU25.top && G.world && G.faction === MACH_ID && specialOn(G.world, 'auditor') ? auTopFiles() : [] });
}
function auTopFiles() { const f = []; for (const n in AU25.top) for (const l of AU25.top[n].layers) f.push('p25/' + n + (l === 'c' ? '' : '-' + l)); return f; }

/* ---------- the legs ---------- */
function auLegs(a) { // planted feet that step after the body; world units, updated once per frame from drawing (looks only)
  let L = a.auL; const d = a.auDep || 0, R = lerp(AU25.R[0], AU25.R[1], d), fall = a.emerge > 0 || a.air;
  if (!L) L = a.auL = { a: a.ang, t: G.t, x: a.x, y: a.y, vx: 0, vy: 0, hz: AU25.H[0], F: AU25.AZ.map(() => ({ x: 0, y: 0, x0: 0, y0: 0, s: 1, up: 0 })), on: false };
  const dt = clamp(G.t - L.t, 0, 0.05), jx = a.x - L.x, jy = a.y - L.y; if (dt <= 0 && L.on) return L;
  L.t = G.t; L.x = a.x; L.y = a.y; L.hz += (lerp(AU25.H[0], AU25.H[1], d) - L.hz) * Math.min(1, dt * 12);
  const reset = !L.on || fall || jx * jx + jy * jy > 3600, q = dt > 0 ? Math.min(1, dt * 14) : 0; L.vx += ((dt ? jx / dt : 0) - L.vx) * q; L.vy += ((dt ? jy / dt : 0) - L.vy) * q;
  const sp = Math.hypot(L.vx, L.vy), mv = sp > 12; L.a += angDiff(L.a, mv ? Math.atan2(L.vy, L.vx) : auAiming(a) || d < 0.1 ? L.a : a.ang) * Math.min(1, dt * (mv ? 5 : 7));
  let busy = 0, far = -1, fd = mv ? 11 : 5; for (const f of L.F) if (f.s < 1) busy++;
  for (let i = 0; i < 3; i++) {
    const f = L.F[i], an = L.a + AU25.AZ[i], lead = mv && !(d > 0.5) ? 0.2 : 0, tx = a.x + Math.cos(an) * R + L.vx * lead, ty = a.y + Math.sin(an) * R + L.vy * lead;
    if (reset) { f.x = f.x0 = a.x + Math.cos(an) * R; f.y = f.y0 = a.y + Math.sin(an) * R; f.s = 1; f.up = fall ? 14 : 0; continue; }
    if (f.s < 1) { f.s = Math.min(1, f.s + dt / AU25.STEP); const e = f.s * f.s * (3 - 2 * f.s); f.x = lerp(f.x0, tx, e); f.y = lerp(f.y0, ty, e); f.up = Math.sin(Math.PI * f.s) * 11;
      if (f.s >= 1) { f.up = 0; if (G.state === 'play') auStomp(a, f, d); } continue; }
    const g = Math.hypot(tx - f.x, ty - f.y); if (g > fd) { fd = g; far = i; }
  }
  if (far >= 0 && (busy < 1 || busy < 2 && fd > 34)) { const f = L.F[far]; f.s = 0; f.x0 = f.x; f.y0 = f.y; } // one foot at a time, two when it hurries
  L.on = true; return L;
}
function auStomp(a, f, d) {
  if (d2(a.x, a.y, G.cam.x, G.cam.y) > 640 * 640) return; const n = d > 0.3 ? 3 : 1; for (let i = 0; i < n; i++) auDust(f.x, f.y, Math.random() * TAU, rand(12, 40)); if (d > 0.3) AU.play('mstep', 0.7, f.x, f.y); else AU.play('mstep', 0.35, f.x, f.y);
}
/* knee between hip (radius HUB on the leg's side) and foot, bent outward and up; heights relative to the ground under the unit */
function auKnee(hx, hy, hz, fx, fy, fz) {
  const dx = fx - hx, dy = fy - hy, h = Math.hypot(dx, dy) || 1, dz = fz - hz, d = Math.min(Math.hypot(h, dz), AU25.L1 + AU25.L2 - 0.5), b = Math.acos(clamp((AU25.L1 ** 2 + d * d - AU25.L2 ** 2) / (2 * AU25.L1 * d), -1, 1)), t = Math.atan2(dz, h) + b, K = AU25.K;
  K.x = hx + dx / h * Math.cos(t) * AU25.L1; K.y = hy + dy / h * Math.cos(t) * AU25.L1; K.z = hz + Math.sin(t) * AU25.L1; return K;
}
/* one baked segment from (x0, y0, z0) to (x1, y1, z1), relative to the unit's ground point. The nearest baked direction is turned and stretched
   on screen so that both ends land on their joints. */
function auSeg(name, x0, y0, z0, x1, y1, z1, k) {
  const top = !V25.on, A = top ? AU25.top[name] : PL25.at[name], m = A.meta, KY = V25.KY, KZ = V25.KZ, dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.hypot(dx, dy, dz) || 1;
  const pt = Math.asin(clamp(dz / l, -1, 1)) * 180 / Math.PI; let j = 0; for (let i = 1; i < m.pitches.length; i++) if (Math.abs(m.pitches[i] - pt) < Math.abs(m.pitches[j] - pt)) j = i;
  const yi = pl25Yaw(Math.atan2(dy, dx), m.yaws), ya = yi / m.yaws * TAU, pr = m.pitches[j] * Math.PI / 180, bx = Math.cos(pr) * Math.cos(ya) * m.len, by = Math.cos(pr) * Math.sin(ya) * m.len * KY - Math.sin(pr) * m.len * KZ;
  const wx = dx, wy = dy * KY - dz * KZ, wl = Math.hypot(wx, wy), bl = Math.hypot(bx, by), rot = wl > 3 && bl > 3 ? angDiff(Math.atan2(by, bx), Math.atan2(wy, wx)) : 0, st = bl > 6 ? clamp(wl / bl, 0.7, 1.35) : l / m.len;
  const c = A.cells[j * m.yaws + yi], im = pimg('p25/' + name); if (!im) return; const s = (k || 1) / A.ppu, P = PL25;
  ctx.save(); ctx.translate(x0, y0 * KY - (z0 + (top ? 0 : P.z)) * KZ); ctx.rotate(rot); ctx.scale(st, st);
  const X = -c[4] * s, Y = m.up * KZ * s * A.ppu - c[5] * s, W = c[2] * s, H = c[3] * s; ctx.drawImage(im, c[0], c[1], c[2], c[3], X, Y, W, H);
  const fl = top ? AU25.fl : P.fl; if (fl > 0) { const go = ctx.globalCompositeOperation, ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * fl; ctx.drawImage(im, c[0], c[1], c[2], c[3], X, Y, W, H); ctx.globalCompositeOperation = go; ctx.globalAlpha = ga; }
  if (!top && LIT25.on && A.f.n) { const nh = lit25Atlas(im, pimg(A.f.n), pimg(A.f.h), A.zmax); if (nh) { const q = nh.width / im.naturalWidth, r = nh.height / im.naturalHeight, h0 = P.gz + P.z + z0 - m.up; lit25Shape(ctx, nh, c[0] * q, c[1] * r, c[2] * q, c[3] * r, X, Y, W, H, h0, h0); } }
  ctx.restore();
}
/* legs in front of (near) or behind the body; shade = lay their shadows instead */
function auDrawLegs(a, L, lift, near, shade, k) {
  const pre = V25.on ? 'au-' : 'aut-', g0 = groundZ(a.x, a.y), hz = L.hz * k;
  for (let i = 0; i < 3; i++) {
    const f = L.F[i], fx = f.x - a.x, fy = f.y - a.y; if (!shade && (V25.on ? fy > 2 : near) !== near) continue;
    const h = Math.hypot(fx, fy) || 1, hx = fx / h * AU25.HUB * k, hy = fy / h * AU25.HUB * k, fz = clamp(groundZ(f.x, f.y) - g0, -26, 26) + f.up, K = auKnee(hx / k, hy / k, hz / k, fx / k, fy / k, fz / k), kx = K.x * k, ky = K.y * k, kz = K.z * k;
    if (shade) { if (V25.on) { sw25LegShadow(ctx, hx, hy, hz + lift, kx, ky, kz + lift, 0.5); sw25LegShadow(ctx, kx, ky, kz + lift, fx, fy, Math.max(0, fz) + lift, 0.3); }
      else { ctx.strokeStyle = 'rgba(6,5,8,.3)'; ctx.lineCap = 'round'; ctx.lineWidth = 4 * k; const q = z => (z + lift) * 0.4; ctx.beginPath(); ctx.moveTo(hx + q(hz), hy + q(hz)); ctx.lineTo(kx + q(kz), ky + q(kz)); ctx.lineTo(fx, fy); ctx.stroke(); ctx.lineCap = 'butt'; } continue; }
    auSeg(pre + 'tibia', kx, ky, kz, fx, fy, fz, k); auSeg(pre + 'femur', hx, hy, hz, kx, ky, kz, k);
  }
}
/* seconds since its last shot, as kick 0..1 */
function auKick(a) { if (a.state !== AU_ST.RECOIL) return 0; const t = AUD.RECOIL - a.stT; return t < 0.04 ? t / 0.04 : Math.exp(-(t - 0.04) * 6.5); }
function auPose(a) { const d = a.auDep || 0; return d < 0.18 ? 'travel' : d < 0.82 ? 'half' : a.state === AU_ST.RECOIL && a.stT > AUD.RECOIL - 0.3 ? 'recoil' : 'aim'; }

/* ---------- 2.5D ---------- */
/* the rifle has to lie on the beam: the nearest baked direction, turned about the grip by what is left */
function auGun(a, x, y, z, k) {
  const n = PL25.meta['au-rifle'].yaws, i = pl25Yaw(a.ang, n), an = i / n * TAU, c = Math.cos(an), s = Math.sin(an), KY = V25.KY, gx = x + (7 * c - 7.2 * s) * k, gy = (y + (7 * s + 7.2 * c) * k) * KY - (z + PL25.z + 60 * k) * V25.KZ;
  if (PL25.shade) { pl25Cell('au-rifle', i, x, y, z, null, k); return; }
  ctx.save(); ctx.translate(gx, gy); ctx.rotate(angDiff(Math.atan2(s * KY, c), Math.atan2(Math.sin(a.ang) * KY, Math.cos(a.ang)))); ctx.translate(-gx, -gy); pl25Cell('au-rifle', i, x, y, z, null, k); ctx.restore();
}
const AU25_ALL = ['au-travel', 'au-half', 'au-aim', 'au-recoil', 'au-rifle', 'au-femur', 'au-tibia'];
function au25Pick() { return ti25On() ? drawAu25 : null; }
function drawAu25(a) { if (!pl25Hook(au25Unit, a)) (a.air ? drawAir25 : drawAlien)(a); }
function au25Unit(a) {
  if (!pl25Ok(...AU25_ALL)) return false;
  const P = PL25, k = a.r / 12, L = auLegs(a), z = ti25Lift(a), rise = !a.dropIn && a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1, J = bugJolt(a, a.r), pose = auPose(a), kick = auKick(a), ps = P.meta['au-' + pose];
  if (ti25Fall(a) > 1 && !P.shade) ti25Jet(a.x, a.y + mc25Up(a.x, a.y, z), a.r);
  pl25Begin(a.x, a.y, z); P.a *= rise; ctx.globalAlpha *= rise; P.fl = Math.min(0.75, (a.flash || 0) * 8);
  if (P.shade) auDrawLegs(a, L, z, false, true, k); else auDrawLegs(a, L, z, false, false, k);
  const i = pl25Yaw(a.ang + J.r * 0.5, ps.yaws), an = i / ps.yaws * TAU, ca = Math.cos(an), sa = Math.sin(an), sway = Math.sin(G.t * 1.7 + a.leg) * 0.5, bx = J.x - ca * kick * 4 * k, by = J.y - sa * kick * 4 * k, dz = (L.hz - AU25.HZ) * k + sway - kick * 2;
  P.a = rise; ctx.globalAlpha /= rise; P.ga = auAiming(a) ? 1 : 0.7;
  pl25Cell('au-' + pose, i, bx, by, dz, null, k);
  const aim = pose === 'aim' || pose === 'recoil'; if (aim) auGun(a, bx - ca * kick * 10 * k, by - sa * kick * 10 * k, dz, k);
  if (!P.shade) {
    ctx.globalAlpha *= rise; auDrawLegs(a, L, z, true, false, k); ctx.globalAlpha /= rise; P.fl = 0;
    if (pose !== 'half') { const nod = pose === 'travel' ? 1 : 0; pl25Lamp(an, [(15 - nod) * k, 0, (73 - nod * 2) * k + dz], '255,60,36', (auAiming(a) ? 15 : 8) * k, auAiming(a) ? 0.85 : 0.5); }
    if (aim && auAiming(a)) { const f = a.state === AU_ST.LOCK ? 1 : 1 - clamp(a.stT / AUD.AIM, 0, 1); for (let j = 0; j < 4; j++) if (f > j / 4) pl25Lamp(an, [(21 + j * 14) * k, 7.2 * k, 62 * k + dz], '255,110,60', (5 + 4 * f) * k, 0.35 + 0.4 * f); } // the coils charge one after another
    if (a.burn > 0 || a.slow > 0) { const w = 34 * k, y = -(z + 50 * k) * V25.KZ, go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a.burn > 0 ? 0.5 + 0.2 * Math.sin(G.t * 25 + a.leg * 7) : 0.28; ctx.drawImage(lightSprite(a.burn > 0 ? '255,120,30' : '120,220,70'), -w, y - w, w * 2, w * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = go; }
  }
  pl25End(); if (!P.shade) ti25Marks(a, z, 92 * k);
}

/* ---------- top-down ---------- */
function auTopOk(...N) { const T = AU25.top; if (!T || !paintOn()) return false; let ok = true; for (const n of N) if (!T[n] || !pimg('p25/' + n)) ok = false; return ok; }
function auTop(name, i, x, y, k, fl) { const A = AU25.top[name], c = A.cells[i], im = pimg('p25/' + name), s = k / A.ppu; ctx.drawImage(im, c[0], c[1], c[2], c[3], x - c[4] * s, y - c[5] * s, c[2] * s, c[3] * s);
  if (fl > 0) { const go = ctx.globalCompositeOperation, ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * fl; ctx.drawImage(im, c[0], c[1], c[2], c[3], x - c[4] * s, y - c[5] * s, c[2] * s, c[3] * s); ctx.globalAlpha = ga; ctx.globalCompositeOperation = go; } }
function auTopShade(name, i, x, y, k, al) { const A = AU25.top[name], im = A.scells && A.scells.length && pimg('p25/' + name + '-s'); if (!im) return; const c = A.scells[i], s = k / A.sppu, ga = ctx.globalAlpha; if (c[2] < 3) return; ctx.globalAlpha = ga * al; ctx.drawImage(im, c[0], c[1], c[2], c[3], x - c[4] * s, y - c[5] * s, c[2] * s, c[3] * s); ctx.globalAlpha = ga; }
function auDraw(a) {
  if (V25.on || !auTopOk('aut-travel', 'aut-half', 'aut-aim', 'aut-recoil', 'aut-rifle', 'aut-femur', 'aut-tibia')) return false;
  const k0 = a.r / 12 * AU25.k, h = a.dropIn && a.emerge > 0 ? a.emerge / 0.55 * 220 : 0, rise = !a.dropIn && a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1, k = k0 * rise * (1 + h / 600), L = auLegs(a), J = bugJolt(a, a.r), pose = auPose(a), kick = auKick(a), n = AU25.top['aut-' + pose].meta.yaws;
  const i = pl25Yaw(a.ang, n), an = i / n * TAU, bx = J.x - Math.cos(an) * kick * 4 * k, by = J.y - Math.sin(an) * kick * 4 * k, fl = AU25.fl = Math.min(0.7, (a.flash || 0) * 8), aim = pose === 'aim' || pose === 'recoil';
  if (h > 1) ti25Jet(a.x, a.y - h, a.r);
  ctx.save(); ctx.translate(a.x, a.y - h); ctx.save(); ctx.translate(h * 0.4, h * 1.6); auDrawLegs(a, L, 0, false, true, k0); auTopShade('aut-' + pose, i, bx, by, k, 0.9); if (aim) auTopShade('aut-rifle', pl25Yaw(a.ang, AU25.top['aut-rifle'].meta.yaws), bx, by, k, 0.9); ctx.restore();
  auDrawLegs(a, L, 0, false, false, k); auDrawLegs(a, L, 0, true, false, k); auTop('aut-' + pose, i, bx, by, k, fl); if (aim) { const r = AU25.top['aut-rifle'].meta.yaws, j = pl25Yaw(a.ang, r), q = j / r * TAU, X = bx - Math.cos(an) * kick * 10 * k, Y = by - Math.sin(an) * kick * 10 * k, gx = X + (7 * Math.cos(q) - 7.2 * Math.sin(q)) * k, gy = Y + (7 * Math.sin(q) + 7.2 * Math.cos(q)) * k; ctx.save(); ctx.translate(gx, gy); ctx.rotate(angDiff(q, a.ang)); ctx.translate(-gx, -gy); auTop('aut-rifle', j, X, Y, k, fl); ctx.restore(); }
  const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
  if (a.burn > 0 || a.slow > 0) { ctx.globalAlpha = a.burn > 0 ? 0.5 + 0.2 * Math.sin(G.t * 25 + a.leg * 7) : 0.28; ctx.drawImage(lightSprite(a.burn > 0 ? '255,120,30' : '120,220,70'), -26, -26, 52, 52); ctx.globalAlpha = 1; }
  { const s = (auAiming(a) ? 12 : 6) * k; ctx.globalAlpha = auAiming(a) ? 0.9 : 0.55; ctx.drawImage(lightSprite('255,60,36'), bx + Math.cos(an) * 15 * k - s, by + Math.sin(an) * 15 * k - s, s * 2, s * 2); ctx.globalAlpha = 1; }
  ctx.globalCompositeOperation = go; ctx.restore();
  ti25Marks(a, 0, 26); return true;
}
function auCorpse(d) {
  if (V25.on || !auTopOk('aut-dead')) return false; const age = G.t - d.t0, k = d.r / 12 * AU25.k, i = pl25Yaw(d.rot + 0.25, AU25.top['aut-dead'].meta.yaws);
  ctx.save(); ctx.globalAlpha = clamp((20 - age) / 3, 0, 1); auTopShade('aut-dead', i, d.x, d.y, k, 0.8); auTop('aut-dead', i, d.x, d.y, k, 0); ctx.restore();
  if (age < 6 && Math.random() < 0.05) { const q = part(d.x + rand(-8, 8), d.y + rand(-8, 8), rand(-60, 60), rand(-60, 60), 0.25, 1.2, '#ffd890', 0.85); q.kind = 5; } return true;
}

/* ---------- lens, beam, tracer: lights, then in screen space over fog, night and storm ---------- */
function auMuzzle(a) { // world x, y and absolute height of the muzzle as drawn
  const o = AU25.M, k = a.r / 12 * (V25.on ? 1 : AU25.k), c = Math.cos(a.ang), s = Math.sin(a.ang); o.x = a.x + (73 * c - 7.2 * s) * k; o.y = a.y + (73 * s + 7.2 * c) * k; o.z = V25.on ? groundZ(a.x, a.y) + (61.6 + (a.auL ? a.auL.hz : AU25.H[1]) - AU25.HZ) * k : 0; return o;
}
function auLights(L, E, vis) {
  for (const a of G.aliens) {
    if (a.type !== 'auditor' || a.hp <= 0) continue; const on = auAiming(a), c = Math.cos(a.ang) * 15, s = Math.sin(a.ang) * 15, z = v25Lift(groundZ(a.x, a.y) + (a.auL ? a.auL.hz : 40) + 28);
    if (vis(a.x, a.y, 120)) { E(a.x + c, a.y + s + z, on ? 16 : 9, '255,60,36', on ? 1 : 0.6); if (on) L(a.x + c * 2, a.y + s * 2, 80, '255,60,40', 0.4); if (a.fireT > 0) { const m = auMuzzle(a); L(m.x, m.y, 170, '255,130,80', 1); } }
    if (on && a.beamL) { const x = a.x + Math.cos(a.aimA) * a.beamL, y = a.y + Math.sin(a.aimA) * a.beamL; if (vis(x, y, 60)) { L(x, y, a.state === AU_ST.LOCK ? 70 : 40, '255,50,34', 0.5); } }
  }
  for (const T of AUD.tr) if (T.t < 0.16) for (let i = 0; i <= 8; i++) { const f = i / 8, x = lerp(T.x0, T.x1, f), y = lerp(T.y0, T.y1, f); if (vis(x, y, 120)) L(x, y, 110, '255,130,80', 0.7 * (1 - T.t / 0.16)); }
}
function auLine(x0, y0, x1, y1, w, c) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
function auGlint(x, y, r, al) { // a four-pointed star on the lens
  const s = lightSprite('255,90,60'); ctx.globalAlpha = al * 0.8; ctx.drawImage(s, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = al; ctx.drawImage(s, x - r * 2.6, y - r * 0.12, r * 5.2, r * 0.24); ctx.drawImage(s, x - r * 0.12, y - r * 1.7, r * 0.24, r * 3.4); const c = lightSprite('255,235,220'), q = r * 0.42; ctx.drawImage(c, x - q, y - q, q * 2, q * 2); ctx.globalAlpha = 1;
}
function auMarks() {
  const Z = SCALE; let any = false; for (const T of AUD.tr) if (T.t < 0.5) any = true; if (!any) { for (const a of G.aliens) if (a.type === 'auditor') { any = true; break; } if (!any) return; }
  ctx.save(); const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const T of AUD.tr) { // the slug's trace: white for a blink, then a fading ember line
    if (T.t > 0.5) continue; const x0 = w2sx(T.x0), y0 = w2sy(T.y0, V25.on ? T.z0 : 0), x1 = w2sx(T.x1), y1 = w2sy(T.y1, V25.on ? auEndZ(T.x1, T.y1, T.z1) : 0), f = 1 - T.t / 0.5, h = Math.max(0, 1 - T.t / 0.1);
    auLine(x0, y0, x1, y1, (5 + 16 * h) * Z, 'rgba(255,70,40,' + 0.22 * f * f + ')'); auLine(x0, y0, x1, y1, (1.4 + 4.6 * h) * Z, 'rgba(255,150,110,' + 0.6 * f * f + ')'); if (h > 0) auLine(x0, y0, x1, y1, 3 * h * Z, 'rgba(255,246,236,' + h + ')');
  }
  for (const a of G.aliens) {
    if (a.type !== 'auditor' || a.hp <= 0 || a.emerge > 0) continue; const on = auAiming(a), lock = a.state === AU_ST.LOCK, k = a.r / 12, hz = a.auL ? a.auL.hz : AU25.H[0];
    const lx = w2sx(a.x + Math.cos(a.ang) * 15 * k), ly = w2sy(a.y + Math.sin(a.ang) * 15 * k, V25.on ? v25Z(a) + (hz + 29) * k : 0), seen = lx > 12 && ly > 12 && lx < VW - 12 && ly < VH - 12, f = lock ? 1 : on ? 1 - clamp(a.stT / AUD.AIM, 0, 1) : 0;
    if (on && a.beamL) {
      const m = auMuzzle(a), x0 = w2sx(m.x), y0 = w2sy(m.y, m.z), ex = a.x + Math.cos(a.aimA) * a.beamL, ey = a.y + Math.sin(a.aimA) * a.beamL, x1 = w2sx(ex), y1 = w2sy(ey, V25.on ? auEndZ(ex, ey, a.beamZ) : 0), fl = lock ? 0.8 + 0.2 * Math.sin(G.t * 90) : 0.5 + 0.12 * Math.sin(G.t * 31), al = lock ? 1 : 0.35 + 0.4 * f;
      auLine(x0, y0, x1, y1, (lock ? 11 : 5) * Z, 'rgba(255,40,26,' + 0.13 * al + ')'); auLine(x0, y0, x1, y1, (lock ? 3.4 : 1.5) * Z, 'rgba(255,58,38,' + al * fl + ')'); if (lock) auLine(x0, y0, x1, y1, 1.2 * Z, 'rgba(255,214,196,' + fl + ')');
      const r = (lock ? 15 : 8) * Z, s = lightSprite('255,60,40'); ctx.globalAlpha = al; ctx.drawImage(s, x1 - r, y1 - r, r * 2, r * 2); ctx.globalAlpha = 1;
    }
    if (seen) { if (auDeployed(a) && a.state !== AU_ST.DEPLOY) { const fc = Math.max(0, Math.cos(a.ang - Math.atan2(G.player.y - a.y, G.player.x - a.x))); auGlint(lx, ly, (on ? 9 + 8 * f + (lock ? 5 : 0) : 6) * Z * (0.9 + 0.1 * Math.sin(G.t * 23)), (on ? 0.95 : 0.4) * fc); } }
    else if (on) auEdge(a, lx, ly, f, lock, go);
  }
  ctx.globalCompositeOperation = go; ctx.restore();
}
function auEndZ(x, y, z) { return G.world.h25 ? z : groundZ(x, y) + z; } // flat maps: z is above the ground
/* it aims from off the screen: a red wedge at the edge where it stands, filling as the shot gets near */
function auEdge(a, lx, ly, f, lock, go) {
  const cx = VW / 2, cy = VH / 2, dx = lx - cx, dy = ly - cy, mx = VW / 2 - 34, my = VH / 2 - 60, t = Math.min(mx / Math.max(1, Math.abs(dx)), my / Math.max(1, Math.abs(dy))), x = cx + dx * t, y = cy + dy * t, an = Math.atan2(dy, dx), pu = 0.5 + 0.5 * Math.sin(G.t * (lock ? 60 : 12 + 14 * f)), s = 15 + 13 * f;
  auGlint(x, y, 26 + 30 * f + 10 * pu, 0.35 + 0.5 * f); ctx.globalCompositeOperation = go; ctx.save(); ctx.translate(x, y); ctx.save(); ctx.rotate(an);
  ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * 0.7, -s * 1.25); ctx.lineTo(-s * 0.25, 0); ctx.lineTo(-s * 0.7, s * 1.25); ctx.closePath(); ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(8,4,4,.75)'; ctx.stroke(); ctx.fillStyle = lock && pu > 0.5 ? '#fff0ea' : 'rgba(255,58,38,' + (0.7 + 0.3 * pu) + ')'; ctx.fill(); ctx.restore();
  const lbl = 'AUDITOR ' + Math.round(Math.hypot(a.x - G.player.x, a.y - G.player.y) / 10) + 'm', ty = y > cy + my * 0.6 ? -s - 14 : s + 22, tx = clamp(0, 52 - x, VW - 52 - x);
  ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(8,4,4,.8)'; ctx.strokeText(lbl, tx, ty); ctx.fillStyle = '#ff8a76'; ctx.fillText(lbl, tx, ty);
  ctx.restore(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
}
pl25Shadows('drawAu25');
