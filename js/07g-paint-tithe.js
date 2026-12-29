/* ===================== painted art for the Tithe (machine faction): units, wrecks, fabricators, Collector dropship =====================
   Baked offline by tools/bake/tithe.js (layouts also written to assets/painted/tithe-*.json). Every hook returns false while its
   image is loading (or failed), and the procedural art in 04f-machines.js draws instead. Atlases are lit in screen space: the
   nearest of 32 (16 for legs, wrecks and vents) angles is picked and only the remainder of the rotation is applied. */
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'tithe', files: () => {
  const f = [];
  for (const u of ['bailiff', 'shear', 'assessor', 'levy', 'lien']) { f.push('tithe-' + u, 'tithe-' + u + '-glow', 'tithe-' + u + '-shadow', 'tithe-' + u + '-wreck', 'tithe-' + u + '-wreckglow'); if (u !== 'lien') f.push('tithe-' + u + '-legs'); }
  f.push('tithe-prime', 'tithe-prime-glow', 'tithe-prime-shadow', 'tithe-ship', 'tithe-ship-glow', 'tithe-ship-shadow', 'tithe-fab', 'tithe-fab-glow', 'tithe-fab-dead', 'tithe-fab-dead-glow', 'tithe-vent', 'tithe-vent-glow', 'tithe-rocket', 'tithe-fabpad');
  return V25.on ? f.filter(n => /^tithe-(fab|vent)/.test(n)) : f; // 2.5D: units, ships and rockets come from p25/ti-* (07s-tithe25)
} });
/* layout per atlas: body cell px / world units (at the unit's base radius r0), 8 columns, 32 angles (shear: 2 frames, rest + hot);
   legs: 16 angles per row, one row per gait frame; shadow 32 angles; wreck 16 angles. */
const PTI = {
  bailiff: { r0: 11, cell: 384, world: 58, legs: { cell: 192, world: 30, frames: 8 }, shadow: { cell: 128, world: 100 }, wreck: { cell: 320, world: 58 } },
  shear: { r0: 10, cell: 384, world: 58, hot: 1, legs: { cell: 192, world: 32, frames: 8 }, shadow: { cell: 128, world: 100 }, wreck: { cell: 320, world: 58 } },
  assessor: { r0: 25, cell: 704, world: 110, legs: { cell: 320, world: 84, frames: 6 }, shadow: { cell: 160, world: 160 }, wreck: { cell: 576, world: 110 } },
  prime: { r0: 34, cell: 896, world: 150, legsOf: 'assessor', shadow: { cell: 192, world: 220 }, wreckOf: 'assessor' },
  levy: { r0: 17, cell: 384, world: 60, legs: { cell: 256, world: 48, frames: 4, sp: 3 }, shadow: { cell: 128, world: 100 }, wreck: { cell: 320, world: 60 } },
  lien: { r0: 9, cell: 288, world: 44, shadow: { cell: 96, world: 50 }, wreck: { cell: 256, world: 44 } },
  ship: { cell: 960, world: 152, shadow: { cell: 160, world: 160 } }, fab: { cell: 1152, world: 160 }, vent: { cell: 256, world: 40 }, pad: 360,
  glow: '255,80,45', core: '255,140,60',
};
const pIdx16 = a => { let i = Math.round(a / TAU * 16) % 16; return i < 0 ? i + 16 : i; };
const pKey = a => a.big && a.type === 'assessor' ? 'prime' : a.type;
/* ground shadow (world space, before the body): baked cast shadow of the whole model, pushed away and softened by height */
function paintMachShadow(a, s, h) {
  if (!paintOn()) return false;
  const k = pKey(a), T = PTI[k]; if (!T) return false; const im = pimg('tithe-' + k + '-shadow'); if (!im || !pimg('tithe-' + k)) return false;
  const Sd = T.shadow, i = pIdx(a.ang), S = Sd.world * (a.r / T.r0) * s * (1 + h / 400);
  const ga = ctx.globalAlpha, al = (a.d.fly ? 0.63 : 0.96) * Math.max(0.25, 1 - h / 320);
  if (ucBegin(ctx)) { ctx.globalAlpha = ga * al; const ok = ucDraw(im, i, (i % 8) * Sd.cell, ((i / 8) | 0) * Sd.cell, Sd.cell, S, S, a.ang - i / 32 * TAU, a.x + h * 0.4, a.y + h * 0.6, false, 3); ctx.globalAlpha = ga; if (ok) return true; }
  ctx.save(); ctx.globalAlpha = ga * al;
  ctx.translate(a.x + h * 0.4, a.y + h * 0.6); ctx.rotate(a.ang - i / 32 * TAU);
  pCell(ctx, im, Sd.cell, 8, i, 0, 0, S); ctx.restore(); return true;
}
/* body (inside drawMachine's frame: translated, rotated by a.ang, scaled by s·vs·(1+h/600)); returns true when painted */
function paintMachBody(a, R, vs, J, sc) {
  if (!paintOn()) return false;
  const k = pKey(a), T = PTI[k]; if (!T) return false; const im = pimg('tithe-' + k); if (!im) return false;
  const m = a.r / T.r0 / vs, t = a.type;
  // legs / treads under the body
  const LT = T.legs || (T.legsOf && PTI[T.legsOf].legs), lk = T.legs ? k : T.legsOf, lim = LT && pimg('tithe-' + lk + '-legs');
  const uc = ucBegin(ctx); // drawMachine's frame is a similarity, so the unit sprite cache can take every cell (07n)
  if (lim) {
    const li = pIdx16(a.ang), ph = ((a.ph || 0) * (LT.sp || 1)) % TAU, f = Math.floor((ph < 0 ? ph + TAU : ph) / TAU * LT.frames) % LT.frames, LS = LT.world * a.r / PTI[lk].r0 / vs;
    if (!uc || !ucDraw(lim, f * 16 + li, li * LT.cell, f * LT.cell, LT.cell, LS, LS, -li / 16 * TAU, 0, 0, false, 1.5)) {
      ctx.save(); ctx.rotate(-li / 16 * TAU);
      ctx.drawImage(lim, li * LT.cell, f * LT.cell, LT.cell, LT.cell, -LS / 2, -LS / 2, LS, LS); ctx.restore(); }
  }
  const hot = T.hot && (a.state === 1 || a.state === 4) ? 32 : 0, i = pIdx(a.ang), S = T.world * m, kick = t === 'assessor' && a.fireT > 0 ? -R * 0.04 : 0;
  // weight: the hull lurches onto each footfall (walkers) or shivers on its tracks; drawing only, the hitbox does not move
  const mv = 1, sw = Math.sin(a.ph || 0), heavyK = t === 'assessor' ? 1 : t === 'bailiff' ? 0.7 : t === 'shear' ? 0.5 : 0;
  const lurch = heavyK * mv * Math.abs(sw), roll = heavyK * mv * sw * 0.035 + J.r, bob = 1 + 0.018 * lurch;
  const bc = hot + i, bsx = i % 8 * T.cell, bsy = Math.floor((hot + i) / 8) * T.cell, br = roll - i / 32 * TAU, hx = J.f * R / sc * 0.65, hy = J.s * R / sc * 0.65, bx = Math.cos(br) * kick * bob + hx, by = Math.sin(br) * kick * bob + hy;
  if (uc && ucDraw(im, bc, bsx, bsy, T.cell, S * bob, S * bob, br, bx, by, false)) {
    if (a.flash > 0) { const ga = ctx.globalAlpha; ctx.globalAlpha = ga * Math.min(0.8, a.flash * 9); ucDraw(im, bc, bsx, bsy, T.cell, S * bob, S * bob, br, bx, by, true); ctx.globalAlpha = ga; }
  } else {
  ctx.save(); ctx.translate(hx, hy); if (roll) ctx.rotate(roll); ctx.rotate(-i / 32 * TAU); if (lurch) ctx.scale(bob, bob);
  ctx.drawImage(im, i % 8 * T.cell, Math.floor((hot + i) / 8) * T.cell, T.cell, T.cell, kick - S / 2, -S / 2, S, S); // baked final: no runtime relief pass
  if (a.flash > 0) { const n = hot + i; ctx.globalAlpha *= Math.min(0.8, a.flash * 9); pSilPut(ctx, 'tithe-' + k + ':' + n, im, (n % 8) * T.cell, (n >> 3) * T.cell, T.cell, T.cell, -S / 2 + kick, -S / 2, S, S); }
  ctx.restore(); }
  // live accents in the procedural frame (R units)
  const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.save(); ctx.translate(hx, hy); ctx.rotate(J.r);
  if (t === 'assessor' && (a.state === 1 || a.state === 3)) { ctx.fillStyle = 'rgba(255,120,50,' + (0.45 + 0.35 * Math.sin(G.t * 40)) + ')'; for (const sd of [-1, 1]) { bE(ctx, R * 1.24, sd * R * 0.95, R * 0.13, R * 0.2); ctx.fill(); } }
  if (t === 'lien') { const sp = G.t * 50 + (a.leg || 0); ctx.strokeStyle = 'rgba(200,210,220,.22)'; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let q = 0; q < 4; q++) { const an = Math.PI / 4 + q * Math.PI / 2, x = Math.cos(an) * R * 1.05, y = Math.sin(an) * R * 1.05, c = Math.cos(sp + q) * R * 0.6, s = Math.sin(sp + q) * R * 0.6; ctx.moveTo(x + c, y + s); ctx.lineTo(x - c, y - s); }
    ctx.stroke(); }
  if (t === 'levy' && a.state === 1 && Math.sin(G.t * 20) > 0) { ctx.fillStyle = 'rgba(255,150,110,.5)'; for (let q = 0; q < 3; q++) for (let j = 0; j < 2; j++) { ctx.beginPath(); ctx.arc(-R * 0.55 + R * 0.95 * (0.2 + q * 0.3), (j ? 0.2 : -0.2) * R * 0.88, R * 0.08, 0, TAU); ctx.fill(); } }
  ctx.restore(); ctx.globalCompositeOperation = go;
  return true;
}
/* a wreck (world space). Fades like the procedural one. */
function paintMachWreck(d, age) {
  if (!paintOn()) return false;
  const k = d.big && d.type === 'assessor' ? 'prime' : d.type, T0 = PTI[k]; if (!T0) return false;
  const wk = T0.wreck ? k : T0.wreckOf, T = PTI[wk], im = pimg('tithe-' + wk + '-wreck'); if (!im) return false;
  const ra = d.rot + 0.25, i = pIdx16(ra), S = T.wreck.world * 0.95 * (d.r / T.r0);
  if (ucBegin(ctx)) { const ga = ctx.globalAlpha; ctx.globalAlpha = Math.min(1, (20 - age) / 3) * 0.97; const C = T.wreck.cell, ok = ucDraw(im, i, (i % 8) * C, ((i / 8) | 0) * C, C, S, S, ra - i / 16 * TAU, d.x, d.y, false); ctx.globalAlpha = 1; if (ok) return true; ctx.globalAlpha = ga; }
  ctx.save(); ctx.globalAlpha = Math.min(1, (20 - age) / 3) * 0.97; ctx.translate(d.x, d.y); ctx.rotate(ra - i / 16 * TAU);
  pCell(ctx, im, T.wreck.cell, 8, i, 0, 0, S); ctx.restore(); ctx.globalAlpha = 1; return true;
}
/* fabricator building + vent hatches (world space); the concrete pad replaces n.creepCv once its image is in */
function paintFab(n) {
  if (!paintOn()) return false;
  const dead = n.dead, im = pimg(dead ? 'tithe-fab-dead' : 'tithe-fab'), vim = pimg('tithe-vent'); if (!im || !vim) return false;
  if (!n.padP) { const pad = pimg('tithe-fabpad'); if (pad) { n.padP = 1; n.creepCv = pad; n.creepS = PTI.pad; } }
  const F = PTI.fab, V = PTI.vent;
  for (const h of n.holes) { // vents first: the building's shadow falls over their inner edge
    const st = h.dead ? 3 : h.open > 0 ? (h.open * 4 > 0.75 ? 2 : h.open * 4 > 0.25 ? 1 : 0) : 0, vi = pIdx16(h.ang);
    ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.ang - vi / 16 * TAU); ctx.drawImage(vim, vi * V.cell, st * V.cell, V.cell, V.cell, -V.world / 2, -V.world / 2, V.world, V.world); ctx.restore();
    if (h.flash > 0) { h.flash -= 1 / 60; ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, TAU); ctx.fill(); }
  }
  drawRelief(ctx, 'steel', im, 0, 0, im.width, im.height, n.x - F.world / 2, n.y - F.world / 2, F.world, F.world);
  if (!dead) { // sensor sweep and forge shimmer
    ctx.save();
    ctx.translate(n.x, n.y);
    for (const side of [-1,1]) {
      hazardBand(side * 42, 34, 18, side * 0.27);
      if (fxOn() && FX.blastReady) for (let j = 0; j < 4; j++) {
        const age = (G.t * .45 + j / 4) % 1;
        ctx.globalAlpha = .46 * (1-age);
        ctx.drawImage(smokeSprite('#1f242b', j % 3), side * 23 - 14 + age * 14, -47 - age * 45, 26 + age * 18, 30 + age * 22);
      }
    }
    ctx.fillStyle = '#211a19';
    ctx.fillRect(-14, -10, 28, 19);
    ctx.fillStyle = '#ff5722';
    for (let i = -11; i <= 11; i += 4) ctx.fillRect(i, -8, 2, 15);
    ctx.restore();
    const an = G.t * 1.6 + (n.rot || 0), ex = n.x + 25, ey = n.y + 12, go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,60,40,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(ex + Math.cos(an) * 26, ey + Math.sin(an) * 26); ctx.stroke();
    ctx.globalAlpha = 0.12 + 0.1 * Math.sin(n.pulse || 0); ctx.drawImage(lightSprite('255,110,40'), n.x - 4 - 24, n.y - 2 - 24, 48, 48); ctx.globalAlpha = 1; ctx.globalCompositeOperation = go;
  }
  for (const h of n.holes) if (!h.dead && h.hp < h.max) bar(h.x, h.y - h.r - 12, 34, h.hp / h.max, '#d59cff');
  return true;
}
/* Collector dropship: shadow on the ground and the hull at height (s = dropShip(d)) */
function paintShip(d, s, ang, k) {
  if (!paintOn()) return false;
  const im = pimg('tithe-ship'); if (!im) return false; const T = PTI.ship, sh = pimg('tithe-ship-shadow'), ra = ang + s.spin, i = pIdx(ra);
  if (sh) { ctx.save(); ctx.globalAlpha = 0.45; ctx.translate(s.x + s.h * 0.45, s.y + s.h * 0.7); ctx.rotate(ra - i / 32 * TAU); pCell(ctx, sh, T.shadow.cell, 8, i, 0, 0, T.shadow.world); ctx.restore(); }
  ctx.save(); ctx.translate(s.x, s.y - s.h * 0.35); ctx.rotate(ra); ctx.scale(k, k);
  const go = ctx.globalCompositeOperation;
  ctx.save(); ctx.rotate(-i / 32 * TAU); pCell(ctx, im, T.cell, 8, i, 0, 0, T.world);
  if (d.flash > 0) { const sl = pSil('tithe-ship', T.cell, i); if (sl) { ctx.globalAlpha = Math.min(0.7, d.flash * 7); ctx.drawImage(sl, -T.world / 2, -T.world / 2, T.world, T.world); } }
  ctx.restore();
  ctx.globalCompositeOperation = 'lighter';
  if (d.t >= DROP_ARRIVE && d.spawned < d.n) { ctx.fillStyle = 'rgba(255,70,40,.4)'; ctx.fillRect(-24, -12, 26, 24); } // open cargo bay
  for (const [ex, ey] of [[-46, -34], [-46, 34], [10, -46], [10, 46]]) { ctx.fillStyle = 'rgba(255,120,60,' + (0.35 + 0.2 * Math.sin(G.t * 30 + ex)) + ')'; bE(ctx, ex, ey, 5.5, 4.5); ctx.fill(); }
  ctx.globalCompositeOperation = go; ctx.restore(); return true;
}
/* Levy rocket in flight (inside drawMachAir's rotated frame) */
function paintRocket() { if (!paintOn()) return false; const im = pimg('tithe-rocket'); if (!im) return false; ctx.drawImage(im, -12, -12, 24, 24); return true; }
/* glow masks into the glow map (renderLighting, after paintGlow) */
function paintGlowTithe(gg, w, vis) {
  if (!paintOn() || !w || w.faction !== MACH_ID) return;
  const u25 = V25.on && ti25Has('bailiff'); // 2.5D: units, wrecks and ships glow from their own atlases (07s-tithe25)
  if (!u25) for (const a of G.aliens) {
    if (!a.d || !a.d.mach || a.hp <= 0 || !vis(a.x, a.y, a.r * 3)) continue;
    const k = pKey(a), T = PTI[k]; if (!T || !pimg('tithe-' + k)) continue; const c = pTint('tithe-' + k + '-glow', PTI.glow); if (!c) continue;
    const i = pIdx(a.ang), hot = T.hot && (a.state === 1 || a.state === 4) ? 32 : 0, h = a.dropIn && a.emerge > 0 ? (a.emerge / 0.55) * 220 : a.d.fly ? (a.h || 0) : 0;
    const S = T.world * (a.r / T.r0) * (1 + h / 600);
    gg.save(); gg.translate(a.x, a.y - h); gg.rotate(a.ang - i / 32 * TAU); gg.globalAlpha = a.state === 1 ? 0.85 : 0.5; pCell(gg, c, T.cell / 2, 8, hot + i, 0, 0, S); gg.restore();
  }
  gg.globalAlpha = 1;
  for (const n of w.nests) {
    if (!n.fab || !vis(n.x, n.y, 200) || tb25On()) continue; // 2.5D: 07s-tithe-bases25
    const c = pimg(n.dead ? 'tithe-fab-dead' : 'tithe-fab') && pTint(n.dead ? 'tithe-fab-dead-glow' : 'tithe-fab-glow', PTI.core); if (!c) continue;
    gg.globalAlpha = n.dead ? 0.5 + 0.2 * Math.sin(G.t * 3 + n.x) : 0.7 + 0.3 * Math.sin(n.pulse || 0); gg.drawImage(c, n.x - 80, n.y - 80, 160, 160);
    const vc = pTint('tithe-vent-glow', PTI.glow); if (vc && pimg('tithe-vent')) for (const h of n.holes) { const st = h.dead ? 3 : h.open > 0 ? (h.open * 4 > 0.75 ? 2 : h.open * 4 > 0.25 ? 1 : 0) : 0, vi = pIdx16(h.ang);
      gg.save(); gg.translate(h.x, h.y); gg.rotate(h.ang - vi / 16 * TAU); gg.globalAlpha = 0.7; gg.drawImage(vc, vi * 128, st * 128, 128, 128, -20, -20, 40, 40); gg.restore(); }
  }
  gg.globalAlpha = 1; if (u25) return;
  for (const d of DECALS) { // glowing embers in fresh wrecks (slid like drawCorpse)
    if (!d.on || d.kind !== 3 || !ALIENS[d.type] || !ALIENS[d.type].mach || G.t - d.t0 > 12 || d.dg || !vis(d.x, d.y, 60)) continue;
    const f = killSlide(d);
    const k = d.big && d.type === 'assessor' ? 'prime' : d.type, T0 = PTI[k]; if (!T0) continue; const wk = T0.wreck ? k : T0.wreckOf, T = PTI[wk];
    const c = pimg('tithe-' + wk + '-wreck') && pTint('tithe-' + wk + '-wreckglow', PTI.core); if (!c) continue;
    const ra = d.rot + d.spin * f + 0.25, i = pIdx16(ra), S = T.wreck.world * 0.95 * (d.r / T.r0);
    gg.save(); gg.translate(d.x + d.vx * f, d.y + d.vy * f); gg.rotate(ra - i / 16 * TAU); gg.globalAlpha = Math.max(0, 1 - (G.t - d.t0) / 12) * 0.8; pCell(gg, c, T.wreck.cell / 2, 8, i, 0, 0, S); gg.restore();
  }
  gg.globalAlpha = 1;
  for (const d of G.machDrops) { const s = dropShip(d); if (!vis(s.x, s.y, 200)) continue; const c = pimg('tithe-ship') && pTint('tithe-ship-glow', '255,120,60'); if (!c) continue;
    const ra = Math.atan2(d.dy, d.dx) + s.spin, i = pIdx(ra), k = 1 + s.h / 500; gg.save(); gg.translate(s.x, s.y - s.h * 0.35); gg.rotate(ra - i / 32 * TAU); gg.globalAlpha = 0.8; pCell(gg, c, PTI.ship.cell / 2, 8, i, 0, 0, PTI.ship.world * k); gg.restore(); }
  gg.globalAlpha = 1;
}
