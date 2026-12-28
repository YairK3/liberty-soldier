/* ===================== painted art: player machines (turrets, walker, rover, emplacements, wall, guard dog, strike jet) =====================
   Baked offline by tools/bake/vehicles.js into assets/painted/v-*.webp (see vehicles-*.json). Every atlas is lit in screen space:
   32 cells per part (cell i = turned i/32 clockwise, 8 columns unless PV says otherwise), pivot = cell centre, `world` game units
   across a cell. Moving parts (barrels, tubes, the walker's cannon, legs and feet, rover wheels and roof gun, emplacement guns)
   are separate atlases placed by offsets in the owner's frame, so recoil, steering, strides and deploys stay live. Each hook
   returns false while its images are loading (or failed), and the procedural drawing runs instead. Ground shadows are baked into
   the cells (except the drone and the jet, which fly). */
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'vehicles', files: () => Object.keys(PV).filter(n => !PV[n][3] || vehTopUse(PV[n][3])).concat(PV_GLOW) });
const PV = { // name: [cell px, world units, columns]
  'v-tbase': [432, 72, 1], 'v-sentry': [288, 48, 8], 'v-sbarrel': [204, 34, 8], 'v-mortar': [300, 50, 8], 'v-mtube': [300, 50, 8], 'v-rsentry': [300, 50, 8], 'v-rtube': [252, 42, 8],
  'v-wtorso': [576, 96, 8], 'v-wtorsod': [384, 96, 8], 'v-wgun': [396, 66, 8], 'v-whip': [312, 52, 8], 'v-wstrut': [312, 52, 8], 'v-wfoot': [240, 40, 8], 'v-wknee': [120, 20, 1],
  'v-rbody': [576, 96, 8], 'v-rbodyw': [384, 96, 8], 'v-rwheel': [156, 26, 16], 'v-rgun': [264, 44, 8], 'v-pilot': [120, 20, 8],
  'v-hmgbase': [520, 104, 8], 'v-atbase': [540, 108, 8], 'v-hmg': [506, 92, 8], 'v-atgun': [610, 122, 8], 'v-wall': [276, 46, 12], 'v-wpost': [132, 22, 1],
  'v-dog': [204, 34, 8], 'v-jet': [450, 100, 8],
  'v-skiff': [368, 92, 8, 'skiff'], 'v-rider': [112, 28, 8, 'skiff'], 'v-hearth': [440, 125.71, 8, 'bulwarkmech'], 'v-rotary': [484, 138.29, 8, 'vo_rotary'], 'v-rgl': [280, 56, 8, 'vo_launcher'], // gear pack: loaded when you bring it (vehTopUse)
};
const PV_GLOW = ['v-sentryg', 'v-mortarg', 'v-rsentryg', 'v-rtubeg', 'v-wtorsog', 'v-pilotg', 'v-dogg', 'v-jetg'];
const PVS = { sil: new Map() };
function pvOk(...names) { if (!paintOn()) return false; let ok = true; for (const n of names) if (!pimg(n)) ok = false; return ok; } // asks for every image, true when all are in
/* draw cell i of an atlas centred at (x, y), size S (world units), on context g */
function pvCell(g, name, i, x, y, S, img) { const P = PV[name], im = img || pimg(name); if (!im) return; const c = P[0];
  g.drawImage(im, (i % P[2]) * c, ((i / P[2]) | 0) * c, c, c, x - S / 2, y - S / 2, S, S); } // the atlases are baked final: no runtime relief pass (it greyed the paint)
/* a part turned to `ang` around (x, y), offset (ox, oy) in its own frame, scaled by s; base = first cell (variants, frames) */
function pvRot(g, name, x, y, ang, ox, oy, s, base, img) {
  const i = pIdx(ang), P = PV[name]; g.save(); g.translate(x, y); g.rotate(ang); if (ox || oy) g.translate(ox, oy); g.rotate(-i / 32 * TAU);
  pvCell(g, name, (base || 0) + i, 0, 0, P[1] * (s || 1), img); g.restore();
}
/* a flat colour silhouette of one cell (hit flash, doom blink, wall hit), cached */
function pvSil(name, i, col) {
  const key = name + '|' + i + '|' + col; let c = PVS.sil.get(key); if (c) return c; const im = pimg(name); if (!im) return null;
  if (PVS.sil.size > 48) PVS.sil.delete(PVS.sil.keys().next().value);
  const P = PV[name], n = P[0]; c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
  g.drawImage(im, (i % P[2]) * n, ((i / P[2]) | 0) * n, n, n, 0, 0, n, n); g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, n, n);
  PVS.sil.set(key, c); return c;
}
function pvFlash(name, x, y, ang, ox, oy, s, col, a, base) { // overlay a silhouette of the same cell (only the body, not its shadow: the silhouette keeps alpha, so the baked shadow tints faintly)
  if (a <= 0.01) return; const i = pIdx(ang), c = pvSil(name, (base || 0) + i, col); if (!c) return;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang); if (ox || oy) ctx.translate(ox, oy); ctx.rotate(-i / 32 * TAU); ctx.globalAlpha *= a; const S = PV[name][1] * (s || 1); ctx.drawImage(c, -S / 2, -S / 2, S, S); ctx.restore();
}
function pvMuzzle(x, y, a, k, len, w) { // additive star-shaped muzzle flash along a
  if (k <= 0.3) return; const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  const fl = len * (0.7 + Math.random() * 0.6); ctx.fillStyle = 'rgba(255,190,90,' + k * 0.85 + ')';
  ctx.beginPath(); ctx.moveTo(0, -w); ctx.lineTo(fl, 0); ctx.lineTo(0, w); ctx.lineTo(fl * 0.25, w * 1.8); ctx.lineTo(fl * 0.15, 0); ctx.lineTo(fl * 0.25, -w * 1.8); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,250,220,' + k + ')'; ctx.beginPath(); ctx.ellipse(fl * 0.15, 0, w * 1.1, w * 0.8, 0, 0, TAU); ctx.fill();
  ctx.restore(); ctx.globalCompositeOperation = go;
}

/* ---------- turrets (from drawTurret; the range ring and bars stay procedural) ---------- */
const PV_TK = 1.2; // turret art units per old unit (matches the bake)
function paintTurret(t) {
  const tp = t.type === 'mortar' ? ['v-mortar', 'v-mtube'] : t.type === 'rsentry' ? ['v-rsentry', 'v-rtube'] : ['v-sentry', 'v-sbarrel'];
  if (!pvOk('v-tbase', tp[0], tp[1])) return false;
  const per = TURRET_PER[t.type] * (hasModule('robotics', 3) ? 0.77 : 1), dur = Math.min(0.07, per * 0.6), kick = clamp((t.fireT - per + dur) / dur, 0, 1), K = PV_TK, a = t.ang, ca = Math.cos(a), sa = Math.sin(a);
  pvCell(ctx, 'v-tbase', 0, t.x, t.y, PV['v-tbase'][1]);
  hazardBand(t.x, t.y + 15, 14, 0);
  if (t.type === 'mortar') {
    pvRot(ctx, 'v-mortar', t.x, t.y, a, 0, 0, 1);
    pvRot(ctx, 'v-mtube', t.x, t.y, a, (11 - kick * 5) * K, 0, 1);
    if (kick > 0.4) { ctx.fillStyle = 'rgba(200,200,190,' + kick * 0.5 + ')'; ctx.beginPath(); ctx.arc(t.x + ca * 30 * K, t.y + sa * 30 * K, 6 + (1 - kick) * 8, 0, TAU); ctx.fill(); }
  } else if (t.type === 'rsentry') {
    pvRot(ctx, 'v-rsentry', t.x, t.y, a, 0, 0, 1);
    for (const yy of [-6, 6]) pvRot(ctx, 'v-rtube', t.x, t.y, a, (14 - kick * 4) * K, yy * K, 1);
    if (kick > 0.3) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,170,80,' + kick * 0.6 + ')'; ctx.beginPath();
      for (const yy of [-6, 6]) { const bx = t.x - ca * 4 * K - sa * yy * K, by = t.y - sa * 4 * K + ca * yy * K; ctx.moveTo(bx, by); ctx.arc(bx, by, 6 * kick, 0, TAU); } ctx.fill(); ctx.globalCompositeOperation = go; }
  } else {
    const bar2 = t.ammo & 1;
    for (const [yy, b] of [[-3.5, 0], [3.5, 1]]) pvRot(ctx, 'v-sbarrel', t.x, t.y, a, (19 - (b === bar2 ? kick * 3.5 : 0)) * K, yy * K, 1);
    pvRot(ctx, 'v-sentry', t.x, t.y, a, 0, 0, 1);
    if (kick > 0.35) { const yy = (bar2 ? 3.5 : -3.5) * K; pvMuzzle(t.x + ca * 30 * K - sa * yy, t.y + sa * 30 * K + ca * yy, a, kick, 9, 2.6); }
  }
  return true;
}

/* ---------- walker (from drawWalker, parked and piloted; the laser sight and bars stay procedural) ---------- */
const PV_WK = 1.25;
function paintWalker(wk) {
  const dark = wk.doom > 0 || wk.spent > 0, own = wk.K && wk.K.paint && pvOk(wk.K.paint), body = own ? wk.K.paint : dark ? 'v-wtorsod' : 'v-wtorso';
  if (!pvOk(body, 'v-wgun', 'v-whip', 'v-wstrut', 'v-wfoot', 'v-wknee')) return false;
  const t = G.t, dep = wk.deploy > 0 ? 1 - wk.deploy : 1, e = 1 - (1 - dep) * (1 - dep), s = 0.72 + 0.28 * e, K = PV_WK * s, flash = wk.hitT > 0 ? wk.hitT / 0.12 : 0;
  if (wk.pilot) { ctx.strokeStyle = 'rgba(255,210,60,.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(wk.x, wk.y + 3, 40, 34, 0, 0, TAU); ctx.stroke(); }
  const la = wk.legA, cl = Math.cos(la), sl = Math.sin(la), W = (lx, ly) => [wk.x + (lx * cl - ly * sl) * K, wk.y + (lx * sl + ly * cl) * K];
  const ph = ((wk.step % 2) + 2) % 2, S = 16 * wk.mv, L0 = 24 * PV_WK * s;
  const legs = [];
  for (const side of [-1, 1]) {
    const sw = side < 0 ? ph < 1 : ph >= 1, f = ph % 1, rest = side * 8 * (1 - wk.mv), off = (sw ? lerp(-S, S, f) : lerp(S, -S, f)) + rest, lift = sw ? Math.sin(f * Math.PI) * wk.mv : 0;
    legs.push({ hip: W(-1, side * 10), knee: W(off * 0.5 - 8 + lift * 2, side * 33), foot: W(off, side * 30 - lift * 3), lift });
  }
  for (const L of legs) { const fs = 1 + L.lift * 0.18; pvRot(ctx, 'v-wfoot', L.foot[0], L.foot[1], la, 2 * PV_WK * s * fs, 0, s * fs); }
  for (const L of legs) for (const [A, B] of [[L.hip, L.knee], [L.knee, L.foot]]) { // struts stretched between the joints
    const dx = B[0] - A[0], dy = B[1] - A[1], len = Math.hypot(dx, dy), th = Math.atan2(dy, dx), i = pIdx(th);
    ctx.save(); ctx.translate((A[0] + B[0]) / 2, (A[1] + B[1]) / 2); ctx.rotate(th); ctx.scale(Math.max(0.3, len / L0), 1); ctx.rotate(-i / 32 * TAU); pvCell(ctx, 'v-wstrut', i, 0, 0, PV['v-wstrut'][1] * s); ctx.restore();
  }
  for (const L of legs) pvCell(ctx, 'v-wknee', 0, L.knee[0], L.knee[1], PV['v-wknee'][1] * s);
  for (const leg of legs) hazardBand(...leg.knee, 10 * s, la);
  pvRot(ctx, 'v-whip', wk.x, wk.y, la, 0, 0, s);
  const ta = wk.torsoA, ct = Math.cos(ta), st = Math.sin(ta);
  pvRot(ctx, body, wk.x, wk.y, ta, own ? -wk.recC * 1.2 : 0, 0, s); if (own && dark) pvFlash(body, wk.x, wk.y, ta, 0, 0, s, '#000', 0.5);
  const top = wk.K && wk.K.top; // other kinds bring their own arms (05g-vehicles)
  if (top) { if (wk.K === HEARTH && !own) pvFlash(body, wk.x, wk.y, ta, 0, 0, s, '#a8441f', 0.3); ctx.save(); ctx.translate(wk.x, wk.y); ctx.rotate(ta); ctx.scale(K, K); top(wk, dark, own); ctx.restore(); }
  else pvRot(ctx, 'v-wgun', wk.x, wk.y, ta, (28 - wk.recC * 5) * PV_WK * s, -19.5 * PV_WK * s, s);
  if (!dark && !top) pvRot(ctx, 'v-wgun', wk.x, wk.y, ta, (28 - wk.recC * 5) * K, 19.5 * K, s);
  if (flash > 0) { pvFlash(body, wk.x, wk.y, ta, 0, 0, s, '#fff', 0.45 * flash); }
  if (wk.doom > 0 && Math.sin(t * 30) > 0) pvFlash(body, wk.x, wk.y, ta, 0, 0, s, '#ff3c1e', 0.35);
  const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
  if (wk.pilot && !dark) { const vx = wk.x + ct * 19 * K, vy = wk.y + st * 19 * K; ctx.globalAlpha = 0.55 + 0.15 * Math.sin(t * 5); ctx.drawImage(lightSprite('120,240,255'), vx - 7, vy - 7, 14, 14); ctx.globalAlpha = 1; }
  if (!dark) { const bx = wk.x - ct * 4 * K + st * 11 * K, by = wk.y - st * 4 * K - ct * 11 * K; if (Math.sin(t * 3) > 0.5) { ctx.drawImage(lightSprite(wk.pilot ? '125,255,90' : '255,210,60'), bx - 3, by - 3, 6, 6); } }
  ctx.globalCompositeOperation = go;
  if (wk.recC > 0.5 && !top) { const mx = wk.x + ct * 50 * K + st * 19.5 * K, my = wk.y + st * 50 * K - ct * 19.5 * K; pvMuzzle(mx, my, ta, wk.recC, 14, 3.4); }
  return true;
}

/* ---------- rover (from drawRover, parked and driven; the laser sight, bars and label stay procedural) ---------- */
const PV_RK = 1.25;
function paintRover(c) {
  const wreck = c.hp < c.maxHp * 0.3, body = wreck ? 'v-rbodyw' : 'v-rbody';
  if (!pvOk(body, 'v-rwheel', 'v-rgun', 'v-pilot')) return false;
  const t = G.t, dep = c.deploy > 0 ? 1 - c.deploy : 1, e = 1 - (1 - dep) * (1 - dep), s = 0.8 + 0.2 * e, K = PV_RK * s, flash = c.hitT > 0 ? c.hitT / 0.12 : 0;
  if (c.driver) { ctx.strokeStyle = 'rgba(255,210,60,.3)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(c.x, c.y + 3, 46, 40, 0, 0, TAU); ctx.stroke(); }
  const a = c.a, ca = Math.cos(a), sa = Math.sin(a), fr = (((c.roll * 0.35 / 2.2) % 1 + 1) % 1 * 4) | 0;
  for (const [wx, wy, steer] of [[17, -14, 1], [17, 14, 1], [-16, -14, 0], [-16, 14, 0]]) {
    const x = c.x + (wx * ca - wy * sa) * K, y = c.y + (wx * sa + wy * ca) * K; pvRot(ctx, 'v-rwheel', x, y, a + (steer ? c.steer : 0), 0, 0, s, fr * 32);
  }
  pvRot(ctx, body, c.x, c.y, a, 0, 0, s);
  if (flash > 0) pvFlash(body, c.x, c.y, a, 0, 0, s, '#fff', 0.45 * flash);
  if (c.driver) pvRot(ctx, 'v-pilot', c.x, c.y, a, -2 * K, -4.5 * K, s);
  const gx = c.x - ca * 9 * K, gy = c.y - sa * 9 * K, ga = c.gunA, cg = Math.cos(ga), sg = Math.sin(ga);
  if (c.K && c.K.topGun) c.K.topGun(c, gx, gy, K, s); else {
  pvRot(ctx, 'v-rgun', gx, gy, ga, (10 - c.rec * 2.5) * K, 0, s);
  if (c.heat > 0.05) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,' + (140 - 100 * c.heat | 0) + ',40,' + (c.heat * 0.75) + ')'; ctx.lineWidth = 2.6 * K; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(gx + cg * (12 - c.rec * 2.5) * K, gy + sg * (12 - c.rec * 2.5) * K); ctx.lineTo(gx + cg * (23 - c.rec * 2.5) * K, gy + sg * (23 - c.rec * 2.5) * K); ctx.stroke(); ctx.globalCompositeOperation = go; }
  if (c.rec > 0.5) pvMuzzle(gx + cg * (25.5 - c.rec * 2.5) * K, gy + sg * (25.5 - c.rec * 2.5) * K, ga, c.rec, 9, 2.2); }
  if (c.driver) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; for (const sd of [-1, 1]) { const x = c.x + (26 * ca - sd * 7.6 * sa) * K, y = c.y + (26 * sa + sd * 7.6 * ca) * K; ctx.drawImage(lightSprite('255,245,210'), x - 5, y - 5, 10, 10); } ctx.globalCompositeOperation = go; }
  return true;
}

/* ---------- emplacements (from drawGunNest / drawWall; labels and bars stay procedural) ---------- */
function paintGunNest(e) {
  const at = e.d.kind === 'cannon', base = at ? 'v-atbase' : 'v-hmgbase', gun = at ? 'v-atgun' : 'v-hmg';
  if (!pvOk(base, gun)) return false;
  const k = 1 - clamp(e.deploy / 1.1, 0, 1), ks = 0.55 + 0.45 * k, V = EMP_VS;
  pvRot(ctx, base, e.x, e.y, e.base, 0, 0, 1);
  const ox = ((at ? 21 : 16) - e.rec * (at ? 6 : 2.5)) * V * ks;
  pvRot(ctx, gun, e.x, e.y, e.gun, ox, 0, ks);
  if (e.hitT > 0) pvFlash(gun, e.x, e.y, e.gun, ox, 0, ks, '#fff', 0.5);
  if (!at && e.heat > 0.05) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; const cg = Math.cos(e.gun), sg = Math.sin(e.gun), r0 = (12 - e.rec * 2.5) * V * ks, r1 = (49 - e.rec * 2.5) * V * ks;
    ctx.strokeStyle = 'rgba(255,' + Math.round(150 - e.heat * 110) + ',60,' + (e.heat * 0.7) + ')'; ctx.lineWidth = 6 * V * ks; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(e.x + cg * r0, e.y + sg * r0); ctx.lineTo(e.x + cg * r1, e.y + sg * r1); ctx.stroke(); ctx.globalCompositeOperation = go; }
  return true;
}
function paintWall(e) {
  if (!pvOk('v-wall', 'v-wpost')) return false;
  const d = e.d, k = 1 - clamp(e.deploy / 0.7, 0, 1), L = d.len, n = 5, pw = L / n, dmg = 1 - e.hp / e.maxHp, ca = Math.cos(e.ang), sa = Math.sin(e.ang), sc = 0.8 + 0.2 * k;
  ctx.save(); ctx.globalAlpha *= Math.min(1, k * 1.6);
  for (let i = 0; i < n; i++) {
    const cx = -L / 2 + pw * (i + 0.5), dy = (i % 2 ? 1 : -1) * 0.6, x = e.x + ca * cx - sa * dy, y = e.y + sa * cx + ca * dy;
    const v = dmg < 0.2 ? 0 : Math.min(2, Math.floor(dmg * 2.6 + ((e.seed * 7 + i * 3) % 5) / 10));
    pvRot(ctx, 'v-wall', x, y, e.ang, 0, 0, sc, v * 32);
    if (e.hitT > 0) pvFlash('v-wall', x, y, e.ang, 0, 0, sc, '#e8e2d8', 0.45, v * 32);
  }
  for (const s of [-1, 1]) { const px = e.x + ca * (L / 2 + 3) * s, py = e.y + sa * (L / 2 + 3) * s; pvCell(ctx, 'v-wpost', 0, px, py, PV['v-wpost'][1] * sc);
    const on = e.hp < e.maxHp * 0.3 ? Math.sin(G.t * 10) > 0 : true, go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
    if (on) ctx.drawImage(lightSprite(e.hp < e.maxHp * 0.3 ? '255,74,50' : '125,255,106'), px - 4.5, py - 4.5, 9, 9); ctx.globalCompositeOperation = go; }
  ctx.restore();
  return true;
}

/* ---------- guard dog drone (from drawPlayer) ---------- */
function paintDog(p, pk) {
  if (!pvOk('v-dog')) return false;
  const dx = p.x + Math.cos(pk.dogA) * 34, dy = p.y + Math.sin(pk.dogA) * 34 - 10, a = pk.target ? Math.atan2(pk.target.y - dy, pk.target.x - dx) : pk.dogA + Math.PI / 2;
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(dx + 5, dy + 17, 11, 7, 0, 0, TAU); ctx.fill();
  pvRot(ctx, 'v-dog', dx, dy, a, 0, 0, 1);
  const K = 1.15, rr = 3.6 * K; ctx.strokeStyle = 'rgba(200,210,220,.35)'; ctx.lineWidth = 0.9; ctx.beginPath(); // spinning rotors in the ducts
  for (const q of [0.8, -0.8, Math.PI - 0.8, -Math.PI + 0.8]) { const x = dx + Math.cos(a + q) * 10 * K, y = dy + Math.sin(a + q) * 10 * K, r = G.t * 47 + q * 3; ctx.moveTo(x + Math.cos(r) * rr, y + Math.sin(r) * rr); ctx.lineTo(x - Math.cos(r) * rr, y - Math.sin(r) * rr); }
  ctx.stroke();
  if (pk.ammo <= 0) { ctx.fillStyle = '#ff5a3c'; ctx.beginPath(); ctx.arc(dx + Math.cos(a) * 5, dy + Math.sin(a) * 5, 1.6, 0, TAU); ctx.fill(); }
  return true;
}

/* ---------- strike jet (from the jets loop in draw()) ---------- */
function paintJet(j, x, y) {
  if (!pvOk('v-jet')) return false;
  const i = pIdx(j.ang), sh = pvSil('v-jet', i, '#000');
  if (sh) { ctx.save(); ctx.translate(x + 60, y + 90); ctx.rotate(j.ang - i / 32 * TAU); ctx.globalAlpha = 0.25; ctx.drawImage(sh, -50, -50, 100, 100); ctx.restore(); }
  pvRot(ctx, 'v-jet', x, y, j.ang, 0, 0, 1);
  const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.save(); ctx.translate(x, y); ctx.rotate(j.ang);
  for (const s of [-4, 4]) { const eg = ctx.createLinearGradient(-41, 0, -70, 0); eg.addColorStop(0, 'rgba(255,240,200,.95)'); eg.addColorStop(0.3, 'rgba(255,150,60,.6)'); eg.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = eg; ctx.beginPath(); ctx.moveTo(-41, s - 2.2); ctx.lineTo(-64 - Math.random() * 8, s); ctx.lineTo(-41, s + 2.2); ctx.closePath(); ctx.fill(); }
  ctx.restore(); ctx.globalCompositeOperation = go;
  return true;
}

/* ---------- glow-map contributions (from renderLighting, after paintGlow) ---------- */
function pvGlow(gg, mask, part, rgb, x, y, ang, ox, oy, s, a) { const c = pimg(part) && pTint(mask, rgb); if (!c) return; gg.globalAlpha = a; pvRot(gg, part, x, y, ang, ox, oy, s, 0, c); }
function paintGlowVehicles(gg, w, vis) {
  if (V25.on && PL25.ready) return; // 2.5D: pl25GlowAll
  if (!paintOn()) return;
  const t = G.t;
  for (const tu of G.turrets) { if (!vis(tu.x, tu.y, 40)) continue; const K = PV_TK;
    if (tu.type === 'mortar') pvGlow(gg, 'v-mortarg', 'v-mortar', '120,255,90', tu.x, tu.y, tu.ang, 0, 0, 1, Math.sin(t * 4) > 0 ? 0.9 : 0.25);
    else if (tu.type === 'rsentry') { pvGlow(gg, 'v-rsentryg', 'v-rsentry', '255,150,60', tu.x, tu.y, tu.ang, 0, 0, 1, Math.sin(t * 4) > 0 ? 0.9 : 0.3); for (const yy of [-6, 6]) pvGlow(gg, 'v-rtubeg', 'v-rtube', '255,150,60', tu.x, tu.y, tu.ang, 14 * K, yy * K, 1, 0.6); }
    else pvGlow(gg, 'v-sentryg', 'v-sentry', '255,70,60', tu.x, tu.y, tu.ang, 0, 0, 1, 0.9); }
  if (G.walkers) for (const wk of G.walkers) { if (wk.doom > 0 || wk.spent > 0 || !vis(wk.x, wk.y, 70)) continue; const s = 0.72 + 0.28 * (1 - Math.pow(Math.max(0, wk.deploy), 2));
    pvGlow(gg, 'v-wtorsog', 'v-wtorso', wk.pilot ? '200,235,255' : '150,170,180', wk.x, wk.y, wk.torsoA, 0, 0, s, wk.pilot ? 0.8 : 0.45); }
  if (G.rovers) for (const c of G.rovers) if (c.driver && !c.dead && vis(c.x, c.y, 60)) pvGlow(gg, 'v-pilotg', 'v-pilot', '90,230,255', c.x, c.y, c.a, -2 * PV_RK, -4.5 * PV_RK, 1, 0.6);
  const p = G.player, pk = p && p.pack;
  if (pk && pk.id === 'dog' && !p.dead && p.dropT <= 0) { const dx = p.x + Math.cos(pk.dogA) * 34, dy = p.y + Math.sin(pk.dogA) * 34 - 10, a = pk.target ? Math.atan2(pk.target.y - dy, pk.target.x - dx) : pk.dogA + Math.PI / 2; pvGlow(gg, 'v-dogg', 'v-dog', '90,230,255', dx, dy, a, 0, 0, 1, 0.8); }
  for (const j of G.jets) { if (fallJetGlow(gg, j, vis)) continue; const f = j.t / j.max, dist = -1400 + f * 2800, x = j.x + Math.cos(j.ang) * dist, y = j.y + Math.sin(j.ang) * dist; if (vis(x, y, 60)) pvGlow(gg, 'v-jetg', 'v-jet', '255,150,60', x, y, j.ang, 0, 0, 1, 0.9); }
  gg.globalAlpha = 1;
}
