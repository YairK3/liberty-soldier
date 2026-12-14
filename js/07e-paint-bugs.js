/* ===================== painted Swarm, part 2 (assets/painted/bug*, baked by tools/bake/bugs.js) =====================
   Bodies (32 angles, legs not included), painted leg segments drawn along the 2-joint IK of 07-art bugLegs, Descant wings,
   Undertone mounds, corpses (16 angles), bile puddles and globs, the Shield Skitter's plate and the bug glow masks.
   Every hook returns false while its image is loading (or failed) so the procedural art in 07-art draws instead.
   Layout = assets/painted/bugs.json. All of it is lit from the top-left in screen space: atlases are picked by world angle and only
   the remainder of the rotation is applied. */
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'bugs', files: biome => {
  const f = ['buglegs-tan', 'buglegs-red', 'buglegs-amb', 'buglegs-dark', 'buglegs-grub', 'bugwings', 'bugshield', 'bile', 'moundglow', 'mound-' + biome];
  for (const t in PBT) { if (PBT[t].split) f.push('bug-' + t + '-0', 'bug-' + t + '-1'); else f.push('bug-' + t); if (PBT[t].g) f.push('bugglow-' + t); f.push('bugdead-' + t); }
  return f; } });
const PBT = { // c = body cell px, d = corpse cell, w = cell span in R units, g = has a glow mask (sheet 8x4, cell c/4), split = 2 files of 4x4
  skitter: { c: 288, d: 216, w: 3.4, g: 1 }, hunter: { c: 240, d: 184, w: 3.4, g: 1 }, flyer: { c: 288, d: 216, w: 4, g: 1 },
  spitter: { c: 384, d: 288, w: 3.4, g: 1 }, burrower: { c: 448, d: 336, w: 3.4, g: 0 }, spewer: { c: 544, d: 408, w: 3.4, g: 1 },
  brute: { c: 704, d: 528, w: 3.4, g: 1 }, charger: { c: 768, d: 576, w: 3.4, g: 1 }, titan: { c: 1536, d: 1152, w: 3.4, g: 1, split: 1 },
};
const PBL = { skitter: 'tan', hunter: 'red', spitter: 'amb', spewer: 'dark', brute: 'tan', charger: 'dark', titan: 'dark', flyer: 'red', burrower: 'grub' }; // leg palette per type
const PLK = { brute: 1.35, charger: 1.35, titan: 1.5, spewer: 1.2, burrower: 1.2 }; // painted legs drawn thicker on the heavies (and that much longer past the joints)
const PBX = { leg: 192, legW: 1.2, wing: 256, wingW: 1.1, wingRoot: [0.3364, 0.0455], shield: 192, shieldW: 3.6, mound: 256, moundW: 3, moundG: 128, bile: 256 };
const PBC = { im: null, sx: 0, sy: 0, c: 0, key: '' }; // scratch result of pBugCell
function pBugImg(t, i) { return PBT[t].split ? pimg('bug-' + t + '-' + (i < 16 ? 0 : 1)) : pimg('bug-' + t); }
function pBugOk(t) { const B = PBT[t]; return !!(B && paintOn() && pBugImg(t, 0) && (!B.split || pBugImg(t, 16))); }
function pBugCell(t, i, size) { // fills PBC with the body cell for angle index i, or returns false
  const B = PBT[t]; if (!B) return false; const im = pBugImg(t, i); if (!im) return false;
  const cols = B.split ? 4 : 8, j = B.split ? i % 16 : i;
  const mip = im.mip, cell = mip && mip.width / cols;
  const useMip = cell >= size * SCALE * DPR * 1.16;
  PBC.im = useMip ? mip : im;
  PBC.c = useMip ? cell : B.c;
  PBC.sx = (j % cols) * PBC.c;
  PBC.sy = ((j / cols) | 0) * PBC.c;
  PBC.key = t + ':' + i + ':' + PBC.c;
  return true;
}
function pSilCell(key, im, sx, sy, c) { // white silhouette of one atlas cell, for the hurt flash (cached)
  // A Titan flash alone uses 9 MiB. Keep recent full-resolution masks within 36 MiB of RGBA.
  const cache = PAINT.sil;
  let s = cache.get(key);
  if (s) {
    cache.delete(key);
    cache.set(key, s);
    return s;
  }
  while (cache.size && PAINT.silPixels + c * c > 9 * 1024 * 1024) {
    const oldest = cache.keys().next().value;
    const old = cache.get(oldest);
    PAINT.silPixels -= old.width * old.height;
    cache.delete(oldest);
    old.width = 0;
  }
  s = document.createElement('canvas'); s.width = s.height = c; const g = s.getContext('2d');
  g.drawImage(im, sx, sy, c, c, 0, 0, c, c); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c, c);
  cache.set(key, s);
  PAINT.silPixels += c * c;
  return s;
}
/* ---------- legs: femur/tibia sprites along the same IK as bugLegs (07-art), in the bug's rotated + scaled frame ---------- */
const PLEG = new Float32Array(36);
function paintLegs(a, t, R, tuck) {
  if (!tuck && (AQ.simpleLegs || d2(a.x, a.y, G.player.x, G.player.y) > (AQ.crowd ? 108 * 108 : 350 * 350) || R * SCALE * DPR < 10)) return false; // Use the cached gait frames in drawAlien.
  if (!paintOn() || !PBL[t]) return false; const im = pimg('buglegs-' + PBL[t]); if (!im) return false;
  const LW = BUG_LEGW[t], spread = LW[1] * (tuck ? 0.62 : 1), ph0 = tuck ? 0.6 : a.gait != null ? a.gait * 1.4 : a.leg * 13, L1 = R * spread * 0.45, L2 = R * spread * 0.56, P = PLEG;
  const swing = Math.sin(ph0), rise = Math.cos(ph0);
  for (let i = 0; i < 6; i++) {
    const k = (i >> 1) - 1, side = i & 1 ? 1 : -1;
    const phase = (k === 0) !== (side > 0) ? 1 : -1;
    const sw = swing * phase, lift = Math.max(0, rise * phase);
    const hx = k * R * 0.3, hy = side * R * 0.26;
    let fx = hx + k * R * spread * 0.4 + sw * R * spread * 0.2, fy = hy + side * R * spread * (0.6 - Math.abs(k) * 0.06 + lift * 0.1);
    if (tuck) fx -= R * 0.25 * (k + 1.4);
    let dx = fx - hx, dy = fy - hy, d = Math.hypot(dx, dy) || 1; const dm = (L1 + L2) * 0.97;
    if (d > dm) { fx = hx + dx / d * dm; fy = hy + dy / d * dm; dx = fx - hx; dy = fy - hy; d = dm; }
    // Project the knee onto the hip-to-foot axis and offset along its perpendicular.
    const along = clamp((L1 * L1 + d * d - L2 * L2) / (2 * d), -L1, L1);
    const across = Math.sqrt(Math.max(0, L1 * L1 - along * along)) * (k < 0 ? side : -side);
    const o = i * 6;
    P[o] = hx; P[o + 1] = hy;
    P[o + 2] = hx + (dx * along - dy * across) / d;
    P[o + 3] = hy + (dy * along + dx * across) / d;
    P[o + 4] = fx; P[o + 5] = fy;
  }
  const base = ctx.getTransform();
  const ang = a.ang, lk = PBX.legW * (PLK[t] || 1);
  const scale = Math.max(Math.hypot(base.a, base.b), Math.hypot(base.c, base.d));
  const useMip = im.mip && L2 * lk * scale * 1.15 <= PBX.leg / 2;
  const sheet = useMip ? im.mip : im, C = useMip ? PBX.leg / 2 : PBX.leg;
  for (let seg = 1; seg >= 0; seg--) for (let i = 0; i < 6; i++) { // tibias first, so the femur's knee sits on top
    const o = i * 6 + seg * 2, x0 = P[o], y0 = P[o + 1], x1 = P[o + 2], y1 = P[o + 3], sa = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0) || 1;
    const ci = pIdx(ang + sa), r = sa - ci / 32 * TAU, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, S = L * lk, n = seg * 32 + ci;
    const cos = Math.cos(r), sin = Math.sin(r);
    ctx.setTransform(
      base.a * cos + base.c * sin, base.b * cos + base.d * sin,
      base.c * cos - base.a * sin, base.d * cos - base.b * sin,
      base.e + base.a * mx + base.c * my, base.f + base.b * mx + base.d * my
    );
    drawRelief(ctx, 'brood', sheet, (n % 8) * C, ((n / 8) | 0) * C, C, C, -S / 2, -S / 2, S, S);
  }
  ctx.setTransform(base);
  return true;
}
/* ---------- body (drawAlien's rotated + scaled body frame; called from paintBug in 07c) ---------- */
function paintBugBody(a, t, R, vs, fl) {
  if (!PBT[t]) return false;
  const i = pIdx(a.ang), S = PBT[t].w * R * PB.bugK;
  if (!pBugCell(t, i, S)) return false;
  ctx.save(); ctx.rotate(-i / 32 * TAU); ctx.scale(1 / vs, 1 / vs);
  drawRelief(ctx, 'brood', PBC.im, PBC.sx, PBC.sy, PBC.c, PBC.c, -S / 2, -S / 2, S, S);
  if (fl) { const s = pSilCell(PBC.key, PBC.im, PBC.sx, PBC.sy, PBC.c); ctx.globalAlpha *= fl; ctx.drawImage(s, -S / 2, -S / 2, S, S); }
  ctx.restore();
  if (!fl && (!AQ.simpleLegs || d2(a.x, a.y, G.player.x, G.player.y) < 220 * 220)) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(112,245,43,.83)';
    ctx.beginPath();
    for (const side of [-1, 1]) for (let j = 0; j < 3; j++) {
      const x = R * (-0.91 + j * .26), y = side * R * (.31 + j * .045);
      ctx.moveTo(x, y);
      ctx.ellipse(x, y, R * .065, R * .15, side * .45, 0, TAU);
    }
    ctx.fill();
    ctx.restore();
  }
  return true;
}
/* ---------- Shield Skitter plate (world frame) ---------- */
function paintShield(a, jo) {
  if (!paintOn()) return false; const im = pimg('bugshield'); if (!im) return false;
  const i = pIdx(a.ang), C = PBX.shield, S = PBX.shieldW * a.r;
  ctx.save(); ctx.translate(a.x + jo.x, a.y + jo.y); ctx.rotate(a.ang - i / 32 * TAU); ctx.drawImage(im, (i % 8) * C, ((i / 8) | 0) * C, C, C, -S / 2, -S / 2, S, S); ctx.restore(); return true;
}
/* ---------- Descant (flyer): painted body, tucked painted legs, two pairs of flapping membrane wings ---------- */
function pWing(im, cell, R, side, len, sw, flap, alpha) {
  const C = PBX.wing, W = PBX.wingW, k = R * len, rot = side * Math.atan2(sw, len);
  ctx.save(); ctx.translate(R * 0.12, side * R * 0.18); ctx.rotate(rot); ctx.scale(-k, side * k * Math.max(0.15, flap)); ctx.globalAlpha = alpha;
  ctx.drawImage(im, cell * C, 0, C, C, -PBX.wingRoot[0] * W, -PBX.wingRoot[1] * W, W, W); ctx.restore();
}
function paintFlyer(a) {
  if (!paintOn()) return false; const wi = pimg('bugwings'), i = pIdx(a.ang); if (!wi || !pBugCell('flyer', i, PBT.flyer.w * a.r * PB.bugK * (1 + (a.h || 0) / 260))) return false;
  const ga0 = ctx.globalAlpha, R = a.r, h = a.h || 0, vs = BUG_VS.flyer, dive = a.state === 2;
  const s = (a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1) * (1 + h / 260);
  ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.ang); ctx.scale(s * vs, s * vs);
  paintLegs(a, 'flyer', R, true);
  const ph = G.t * (dive ? 14 : a.state === 1 ? 40 : 30) + a.leg * 7, fl = dive ? 0.45 : 0.3 + 0.7 * Math.abs(Math.cos(ph)), f2 = 0.3 + 0.7 * Math.abs(Math.cos(ph - 0.6)), sw = dive ? 1.1 : 0.35;
  for (let side = -1; side <= 1; side += 2) { pWing(wi, 1, R, side, 1.35, sw + 0.45, f2, ga0 * 0.25); pWing(wi, 0, R, side, 1.75, sw, f2, ga0 * 0.25); } // last wingbeat ghost
  for (let side = -1; side <= 1; side += 2) { pWing(wi, 1, R, side, 1.35, sw + 0.45, fl, ga0 * 0.85); pWing(wi, 0, R, side, 1.75, sw, fl, ga0 * 0.95); }
  const curl = dive ? 0 : Math.sin(G.t * 6 + a.leg) * 0.04, S = PBT.flyer.w * R * PB.bugK, fla = a.flash > 0 ? Math.min(1, a.flash / 0.06) * 0.9 : 0;
  ctx.save(); ctx.rotate(curl - i / 32 * TAU); ctx.scale(1 / vs, 1 / vs); ctx.globalAlpha = ga0;
  ctx.drawImage(PBC.im, PBC.sx, PBC.sy, PBC.c, PBC.c, -S / 2, -S / 2, S, S);
  if (fla) { ctx.globalAlpha = ga0 * fla; ctx.drawImage(pSilCell(PBC.key, PBC.im, PBC.sx, PBC.sy, PBC.c), -S / 2, -S / 2, S, S); ctx.globalAlpha = ga0; }
  ctx.restore();
  const go = ctx.globalCompositeOperation;
  if (a.state === 1 && Math.sin(G.t * 40) > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,110,50,.3)'; bE(ctx, -R * 0.4, 0, R * 1.3, R * 0.6); ctx.fill(); ctx.globalCompositeOperation = go; } // screeching
  if (a.burn > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,120,30,' + (0.25 + 0.15 * Math.sin(G.t * 25 + a.leg * 7)) + ')'; bE(ctx, -R * 0.5, 0, R * 1.2, R * 0.6); ctx.fill(); ctx.globalCompositeOperation = go; }
  ctx.restore();
  if (a.stun > 0) { ctx.strokeStyle = 'rgba(140,220,255,' + (0.5 + 0.4 * Math.sin(G.t * 12)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, a.y, a.r + 5, 0, TAU); ctx.stroke(); }
  ctx.globalAlpha = ga0; return true;
}
/* ---------- Undertone mound ---------- */
function paintMound(a) {
  if (!paintOn()) return false; const b = paintBiomeOf(G.world), im = pimg('mound-' + b); if (!im) return false;
  const R = a.r, sw = a.state === 1 ? 1 - clamp(a.stT / 0.7, 0, 1) : 0, still = !a.aggro, bob = Math.sin(G.t * 14 + a.leg) * (still ? 0.3 : 1.2);
  const i = ((Math.round(a.ang / TAU * 16) % 16) + 16) % 16, C = PBX.mound, S = PBX.moundW * R * (1 + sw * 0.45), ga0 = ctx.globalAlpha;
  ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.ang);
  if (!still) { ctx.fillStyle = 'rgba(30,20,10,.4)'; for (let k = 1; k <= 3; k++) { bE(ctx, -R * 1.3 - k * R * 0.55, Math.sin(G.t * 9 + k) * 2, R * (0.42 - k * 0.09), R * (0.32 - k * 0.07)); ctx.fill(); } } // the furrow behind it
  ctx.translate(bob, 0); ctx.rotate(-i / 16 * TAU); ctx.globalAlpha = ga0 * (still ? 0.6 : 1);
  ctx.drawImage(im, (i % 4) * C, ((i / 4) | 0) * C, C, C, -S / 2, -S / 2, S, S);
  if (sw > 0) { const g = pTint('moundglow', '255,150,50'); if (g) { const go = ctx.globalCompositeOperation, M = PBX.moundG; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga0 * (0.4 + 0.6 * sw); ctx.drawImage(g, (i % 4) * M, ((i / 4) | 0) * M, M, M, -S / 2, -S / 2, S, S); ctx.globalCompositeOperation = go; } }
  ctx.restore(); ctx.globalAlpha = ga0; return true;
}
/* ---------- corpses: charred body on its side with curled legs and an ichor pool (16 angles) ---------- */
function paintCorpse(d, age) {
  const B = PBT[d.type]; if (!B || !paintOn()) return false; const im = pimg('bugdead-' + d.type); if (!im) return false;
  const ang = d.rot + 0.4, i = ((Math.round(ang / TAU * 16) % 16) + 16) % 16, C = B.d, S = B.w * d.r * PB.bugK * (1 - Math.min(1, age / 20) * 0.08), ga0 = ctx.globalAlpha;
  ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(ang - i / 16 * TAU); ctx.globalAlpha = ga0 * Math.min(1, (20 - age) / 3);
  ctx.drawImage(im, (i % 4) * C, ((i / 4) | 0) * C, C, C, -S / 2, -S / 2, S, S); ctx.restore(); ctx.globalAlpha = ga0; return true;
}
/* ---------- bile: puddles (cells 0-3) and globs in flight (8-9) ---------- */
function paintPuddle(pu) {
  if (!paintOn()) return false; const im = pimg('bile'); if (!im) return false;
  const f = Math.min(1, pu.life / 1), sd = (pu.x * 7 + pu.y * 3) % 6.28, v = ((pu.x * 13 + pu.y * 7) | 0) & 3, C = PBX.bile, S = pu.r * 2.6, ga0 = ctx.globalAlpha;
  ctx.save(); ctx.translate(pu.x, pu.y); ctx.rotate(sd); ctx.globalAlpha = ga0 * f * 0.95; ctx.drawImage(im, v * C, 0, C, C, -S / 2, -S / 2, S, S); ctx.restore();
  const bt = (G.t * 1.3 + sd) % 1; ctx.globalAlpha = ga0; // a bubble swells and pops
  ctx.strokeStyle = 'rgba(255,230,140,' + 0.5 * f * (1 - bt) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(pu.x + Math.cos(sd * 3) * pu.r * 0.4, pu.y + Math.sin(sd * 3) * pu.r * 0.3, 1.5 + bt * 3, 0, TAU); ctx.stroke();
  return true;
}
function paintGlob(x, y, l) {
  if (!paintOn()) return false; const im = pimg('bile'); if (!im) return false;
  const C = PBX.bile, v = (l.sx | 0) & 1, S = 19, w = 1 + 0.12 * Math.sin(G.t * 22 + l.sx);
  ctx.save(); ctx.translate(x, y); ctx.rotate(G.t * 3 + l.sx); ctx.drawImage(im, v * C, 2 * C, C, C, -S / 2 * w, -S / 2 / w, S * w, S / w); ctx.restore(); return true;
}
/* ---------- glow-map contributions (renderLighting, right after paintGlow; gg is in world units) ---------- */
function paintGlowBugs(gg, w, vis) {
  if (!paintOn()) return;
  gg.globalAlpha = 1;
  for (const a of G.aliens) { const B = PBT[a.type]; if (!B || !B.g || a.dead || (a.d && (a.d.mach || a.d.coda)) || !vis(a.x, a.y, a.r * 2)) continue;
    if (a.under) { if (a.state !== 1) continue; const c = pTint('moundglow', '255,150,50'); if (!c || !pimg('mound-' + paintBiomeOf(w))) continue;
      const sw = 1 - clamp(a.stT / 0.7, 0, 1), i = ((Math.round(a.ang / TAU * 16) % 16) + 16) % 16, S = PBX.moundW * a.r * (1 + sw * 0.45), M = PBX.moundG;
      gg.save(); gg.translate(a.x, a.y); gg.rotate(a.ang - i / 16 * TAU); gg.globalAlpha = sw; gg.drawImage(c, (i % 4) * M, ((i / 4) | 0) * M, M, M, -S / 2, -S / 2, S, S); gg.restore(); continue; }
    if (a.type === 'flyer' ? !pimg('bugwings') || !pBugOk('flyer') : !pBugOk(a.type)) continue;
    const c = pTint('bugglow-' + a.type, a.type === 'flyer' ? '255,170,70' : PB.bugGlow[a.type]); if (!c) continue;
    const i = pIdx(a.ang), gc = B.c / 4, S = B.w * a.r * PB.bugK * (a.type === 'flyer' ? 1 + (a.h || 0) / 260 : 1);
    gg.save(); gg.translate(a.x, a.y); gg.rotate(a.ang - i / 32 * TAU); gg.globalAlpha = a.stalk ? 0.12 : 0.5 + 0.15 * Math.sin(G.t * 4 + a.leg); gg.drawImage(c, (i % 8) * gc, ((i / 8) | 0) * gc, gc, gc, -S / 2, -S / 2, S, S); gg.restore(); }
  gg.globalAlpha = 1;
}
