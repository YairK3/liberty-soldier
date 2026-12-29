/* ===================== painted Swarm (AAA pass; assets/painted/sw-*, baked by tools/bake/swarm-run.mjs) =====================
   Each creature is two pre-rendered layers hinged at the waist (rear = abdomen, front = head + thorax + weapons), a baked ground
   shadow and a glow mask, all as 32-angle atlases lit from the top-left in SCREEN space (a cell is picked by the layer's world angle
   and only the remainder of the rotation is applied). Legs are painted femur / tibia sprites laid along the rig in 07m-swarm.js
   (planted feet, tripod gait). Every hook returns false while an image is loading or missing, so the procedural art in 07-art
   draws instead. Layout = SWL (07m-swarm.js, written by the baker; also assets/painted/swarm.json). */
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'bugs', files: biome => swFiles(biome) });
function swFiles(biome) {
  const f = ['bile', 'moundglow', 'mound-' + biome, 'bugwings', 'bugshield'];
  for (const k in SWL.legs) f.push('sw-legs-' + k);
  for (const t in SWL.types) { if (t.startsWith('cantor')) continue; /* only on its missions (04o) */ const L = SWL.types[t]; f.push('sw-' + t + '-f', 'sw-' + t + '-x'); if (L.r) f.push('sw-' + t + '-r'); if (L.d) f.push('sw-' + t + '-d'); if (L.alt) f.push('sw-' + t + '-a'); }
  return f;
}
const PBX = { wing: 256, wingW: 1.1, wingRoot: [0.3364, 0.0455], shield: 192, shieldW: 3.6, mound: 256, moundW: 3, moundG: 128, bile: 256 };
const SWNM = {}; // names per type: asked for every bug, every frame
function swOk(t) { const L = SWL.types[t]; if (!(L && SWT[t] && paintOn())) return false; const n = SWNM[t] || (SWNM[t] = ['sw-' + t + '-f', 'sw-' + t + '-x', L.r ? 'sw-' + t + '-r' : null, 'sw-legs-' + SWT[t].legs]); return !!(pimg(n[0]) && pimg(n[1]) && (!n[2] || pimg(n[2])) && pimg(n[3])); }
function pBugOk(t) { return (P25.on && (t === 'flyer' ? pimg('sw25-flyer25') : sw25Ok(t))) || swOk(t); } // 08-fx: painted bugs carry their own glow
function pSilCell(key, im, sx, sy, c, h) { // white silhouette of one atlas cell, for the hurt flash (cached, bounded)
  if (!h) h = c; const cache = PAINT.sil;
  let s = cache.get(key);
  if (s) { cache.delete(key); cache.set(key, s); return s; }
  while (cache.size && PAINT.silPixels + c * h > 6 * 1024 * 1024) {
    const oldest = cache.keys().next().value, old = cache.get(oldest);
    PAINT.silPixels -= old.width * old.height; cache.delete(oldest); old.width = 0;
  }
  s = document.createElement('canvas'); s.width = Math.ceil(c); s.height = Math.ceil(h); const g = s.getContext('2d');
  g.drawImage(im, sx, sy, c, h, 0, 0, c, h); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c, h);
  cache.set(key, s); PAINT.silPixels += c * h;
  return s;
}
/* draw that silhouette. On the GPU renderer it is the atlas itself drawn as an outline (GLX.flat): no canvas to build and upload in the middle of a fight.
   Tilted view only: its edge pixels are filtered a hair differently, and top-down keeps its exact picture */
function pSilPut(g, key, im, sx, sy, c, h, dx, dy, dw, dh) {
  if (g.gl && V25.on) g.drawImage(im.__flat || (im.__flat = GLX.flat(im, 255, 255, 255)), sx, sy, c, h, dx, dy, dw, dh); else g.drawImage(pSilCell(key, im, sx, sy, c, h), dx, dy, dw, dh);
}
/* ---------- legs ---------- */
/* draws the pose in SWP into g (the bug's own frame: +x = facing). `ang` is the bug's world angle (it picks the lit cells). */
function swLegsDraw(g, T, R, ang, im, LS, air) {
  const P = SWP, C = LS.c, wk = T.wk || 1;
  if (!air) swLegShadow(g, T, R, ang);
  for (let seg = 1; seg >= 0; seg--) for (let i = 0; i < 6; i++) { // tibias first, so the knee of the femur sits on top
    const o = i * 6 + seg * 2, x0 = P[o], y0 = P[o + 1], x1 = P[o + 2], y1 = P[o + 3], sa = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0) || 1;
    const ci = pIdx(ang + sa), r = sa - ci / 32 * TAU, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, S = L * LS.w, Sw = S * wk, n = seg * 32 + ci, cr = Math.cos(r), sr = Math.sin(r);
    g.transform(cr, sr, -sr, cr, mx, my);
    ucCrop(im, C); ucCell(g, im, n, (n & 7) * C, (n >> 3) * C, C, -S / 2, -Sw / 2, S, Sw);
    g.transform(cr, -sr, sr, cr, -(cr * mx + sr * my), sr * mx - cr * my);
  }
}
/* thin cast shadows of the legs in the pose in SWP: the knee stands higher, so its shadow falls further */
function swLegShadow(g, T, R, ang) {
  const P = SWP, wk = T.wk || 1, c = Math.cos(ang), s = Math.sin(ang), ox = (0.09 * c + 0.13 * s) * R, oy = (-0.09 * s + 0.13 * c) * R;
  g.strokeStyle = 'rgba(5,4,8,.36)'; g.lineWidth = Math.max(0.8, R * 0.085 * wk); g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
  for (let i = 0; i < 6; i++) { const o = i * 6, lf = 1 + SWLIFT[i] * 0.8; g.moveTo(P[o] + ox * 0.6, P[o + 1] + oy * 0.6); g.lineTo(P[o + 2] + ox * 1.9, P[o + 3] + oy * 1.9); g.lineTo(P[o + 4] + ox * 0.35 * lf, P[o + 5] + oy * 0.35 * lf); }
  g.stroke();
}
/* far or crowded bugs: the same legs, pre-drawn per gait frame and facing octant */
const SWLF = { map: new Map(), pixels: 0, tick: -1, built: 0, NF: 8, NQ: 8 };
function swLegFrame(t, T, cyc, ang) {
  const F = SWLF, fi = Math.round(cyc * F.NF) % F.NF, q = ((Math.round(ang / TAU * F.NQ) % F.NQ) + F.NQ) % F.NQ, key = t + (fi * F.NQ + q);
  let c = F.map.get(key); if (c) return c;
  if (F.tick !== G.t) { F.tick = G.t; F.built = 0; }
  if (F.built >= 3) return null; F.built++;
  const im = pimg('sw-legs-' + T.legs), R = (ALIENS[t] || ALIENS.brute).r, k = Math.min(2.4, Math.max(1.2, SCALE * DPR)), ext = (Math.max(T.fx[0] + T.A, -T.fx[2] + T.A, T.fy[1]) + 0.35) * R, sz = Math.ceil(ext * 2 * k);
  if (F.pixels + sz * sz > 14e6) { for (const old of F.map.values()) old.width = 0; F.map.clear(); F.pixels = 0; }
  c = document.createElement('canvas'); c.width = c.height = sz; c.e = ext / R; const g = c.getContext('2d'); g.translate(sz / 2, sz / 2); g.scale(k, k);
  swPose(T, R, fi / F.NF, 0, 0); swLegsDraw(g, T, R, q / F.NQ * TAU, im, SWL.legs[T.legs]);
  F.map.set(key, c); F.pixels += sz * sz; return c;
}
/* ---------- body layers ---------- */
/* one layer cell at the current origin; the context is already rotated by the layer's world angle `wang` */
function swCell(im, L, R, wang, key, fl, add) {
  const j = pIdx(wang), C = L.c, S = L.w * R, sx = (j & 7) * C, sy = (j >> 3) * C;
  ctx.rotate(-j / 32 * TAU);
  ucCrop(im, C); ucCell(ctx, im, j, sx, sy, C, -S / 2, -S / 2, S, S);
  if (add > 0) { const go = ctx.globalCompositeOperation, ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * add; ucCell(ctx, im, j, sx, sy, C, -S / 2, -S / 2, S, S); ctx.globalCompositeOperation = go; ctx.globalAlpha = ga; }
  if (fl > 0) { const ga = ctx.globalAlpha; ctx.globalAlpha = ga * fl; pSilPut(ctx, key + j, im, sx, sy, C, C, -S / 2, -S / 2, S, S); ctx.globalAlpha = ga; }
  ctx.rotate(j / 32 * TAU);
}
function swShadow(a, t, L, R, s, alpha) { // baked ground shadow of the whole body (rows below the glow rows of the x atlas)
  const im = pimg('sw-' + t + '-x'), X = L.x, i = pIdx(a.ang), C = X.c, S = X.w * R * s, th = i / 32 * TAU, rem = a.ang - th, ga = ctx.globalAlpha;
  ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(rem); ctx.translate(Math.cos(th) * X.x * R * s, Math.sin(th) * X.x * R * s); ctx.globalAlpha = ga * alpha;
  ucCrop(im, C, 3); ucCell(ctx, im, X.rows * 8 + i, (i & 7) * C, (X.rows + (i >> 3)) * C, C, -S / 2, -S / 2, S, S, 3); ctx.restore(); ctx.globalAlpha = ga;
}
const SWG = {}; // soft tinted discs for status overlays (burning, gassed, winding up)
function swDisc(rgb) { let c = SWG[rgb]; if (c) return c; c = SWG[rgb] = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(' + rgb + ',.9)'); gr.addColorStop(0.45, 'rgba(' + rgb + ',.35)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return c; }
/* the whole painted bug (ground types). jo = bugJolt(a, R). Returns false when its art is not ready. */
function swarmAlien(a, jo) {
  const t = a.boss ? cantorSkin(a) : a.type; if (!swOk(t)) return false;
  const Ly = SWL.types[t], T = SWT[t], R = a.vr || a.r, ang = a.ang, ga0 = ctx.globalAlpha;
  const s = a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1;
  const crouch = t === 'hunter' && a.state === 1, leap = t === 'hunter' && a.state === 2, wind = (a.state === 1 && (t === 'brute' || t === 'charger')) || !!(a.boss && a.boss.wind > 0);
  swGait(a, T, R);
  if (s === 1 && !crouch && Math.abs(jo.sx - jo.sy) < 0.02 && ucBegin(ctx)) return swarmFast(a, jo, t, Ly, T, R, ga0, leap, wind);
  const cyc = a.gc || 0, gm = a.gm || 0, tw = TAU * cyc, leg = a.leg || 0;
  swShadow(a, t, Ly, R, s, leap ? 0.6 : 1);
  { const lx = jo.f * R * 0.6, ly = jo.s * R * 0.6, c = Math.cos(ang), n = Math.sin(ang); ctx.save(); ctx.translate(a.x + jo.x - c * lx + n * ly, a.y + jo.y - n * lx - c * ly); } ctx.rotate(ang + jo.r); ctx.scale(s * (crouch ? 0.9 : 1) * jo.sx, s * (crouch ? 1.1 : 1) * jo.sy);
  // legs under the body
  const far = AQ.simpleLegs || R * SCALE * DPR < 9 || d2(a.x, a.y, G.player.x, G.player.y) > (AQ.crowd ? 150 * 150 : 420 * 420);
  const swayY = Math.cos(tw * 2) * 0.025 * R * gm, yaw = Math.sin(tw) * T.sway * gm;
  const limg = pimg('sw-legs-' + T.legs); let lf = null;
  if (far && !leap && !a.dk && t !== 'titan' && (lf = swLegFrame(t, T, cyc, ang))) ctx.drawImage(lf, -lf.e * R, -lf.e * R, lf.e * 2 * R, lf.e * 2 * R);
  else { swPose(T, R, cyc, swayY, leap || (a.dk && a.dk.air) ? 2 : 0, a.dk ? a.dk.curl : 0); swLegsDraw(ctx, T, R, ang, limg, SWL.legs[T.legs]); }
  // body: rear then front, hinged at the waist, swaying over the planted feet
  const fl = a.flash > 0 ? Math.min(1, a.flash / 0.06) * 0.85 : 0, pv = T.piv * R;
  const br = Math.sin(G.t * (T.brf || 2.3) + leg * 5) * T.br, twitch = Math.sin(G.t * 1.3 + leg * 9) > 0.94 ? Math.sin(G.t * 41) * 0.05 : 0;
  const add = wind ? 0.35 + 0.3 * Math.sin(G.t * 40) : a.burn > 0 ? 0.3 + 0.2 * Math.sin(G.t * 25 + leg * 7) : 0;
  const bob = 1 + Math.abs(Math.sin(tw)) * 0.012 * gm;
  ctx.translate(jo.f * R * 0.6, swayY + jo.s * R * 0.6); // the feet hold on, the body gives (04n-hits)
  if (Ly.r) { const ra = -yaw * 1.5 + Math.sin(G.t * 1.9 + leg * 3) * (T.wag || 0.02) + (wind ? Math.sin(G.t * 30) * 0.03 : 0);
    ctx.save(); ctx.translate(pv, 0); ctx.rotate(ra); ctx.scale(1 + br, 1 + br * 1.4); ctx.translate(Ly.r.x * R - pv, 0);
    swCell(pimg('sw-' + t + '-r'), Ly.r, R, ang + jo.r + ra, t + 'r', fl, add); ctx.restore(); }
  { const fa = yaw * 0.7 + twitch + (a.bite > 0 ? Math.sin(G.t * 60) * 0.03 : 0);
    const lg = (a.lunge > 0 ? 0.3 * R : a.bite > 0 ? -0.14 * R * (1 - a.bite / 0.16) : wind ? -0.08 * R : 0) + jo.f * R * 0.35; // rear back, then snap; the head is thrown farther than the body
    ctx.save(); ctx.translate(pv + lg, 0); ctx.rotate(fa); ctx.scale(bob, bob); ctx.translate(Ly.f.x * R - pv, 0);
    swCell(pimg('sw-' + t + '-f'), Ly.f, R, ang + jo.r + fa, t + 'f', fl, add); ctx.restore(); }
  // status
  const go = ctx.globalCompositeOperation;
  if (a.burn > 0 || a.slow > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga0 * (a.burn > 0 ? 0.5 + 0.2 * Math.sin(G.t * 25 + leg * 7) : 0.3);
    const d = swDisc(a.burn > 0 ? '255,120,30' : '120,220,70'), e = R * 1.9; ctx.drawImage(d, -e - R * 0.2, -e * 0.8, e * 2, e * 1.6); ctx.globalAlpha = ga0; ctx.globalCompositeOperation = go; }
  if (t === 'titan' && a.state >= 1) { ctx.globalCompositeOperation = 'lighter'; const e = R * (a.state === 1 ? 0.3 + 0.08 * Math.sin(G.t * 30) : 0.46), mx = (T.mouth || 1.1) * R; ctx.drawImage(swDisc('255,210,110'), mx - e, -e, e * 2, e * 2); ctx.globalCompositeOperation = go; }
  ctx.restore(); ctx.globalAlpha = ga0;
  return true;
}
/* The same bug through the unit sprite cache (07n UC): every atlas cell is drawn pre-rotated at device size and a whole pixel,
   with the same pose, sway, breathing, bite, hurt flash and glow passes as above. Used whenever the camera transform is a plain
   scale (always in play) and the bug isn't squashed (emerging, crouching, jolted unevenly); any piece UC can't take (a huge titan
   shadow, the per-frame build budget) is drawn the old way in place. */
function swBugXf(ox, oy, th, kx, ky) { swUnXf(); ctx.translate(ox, oy); ctx.rotate(th); ctx.scale(kx, ky); }
function swUnXf() { ctx.setTransform(UC.ma, UC.mb, -UC.mb, UC.ma, UC.e, UC.f2); }
/* one body layer: L = layer spec, wang = its world angle, (wx, wy) = its centre in the world, sc = its scale */
function swLayer(im, L, R, wang, key, fl, add, wx, wy, sc, ga0) {
  const j = pIdx(wang), C = L.c, S = L.w * R * sc, sx = (j & 7) * C, sy = (j >> 3) * C, rot = wang - j / 32 * TAU;
  if (ucDraw(im, j, sx, sy, C, S, S, rot, wx, wy, false)) {
    if (add > 0) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga0 * add; ucDraw(im, j, sx, sy, C, S, S, rot, wx, wy, false); ctx.globalCompositeOperation = go; ctx.globalAlpha = ga0; }
    if (fl > 0) { ctx.globalAlpha = ga0 * fl; if (!ucDraw(im, j, sx, sy, C, S, S, rot, wx, wy, true)) { swBugXf(wx, wy, rot, sc, sc); pSilPut(ctx, key + j, im, sx, sy, C, C, -L.w * R / 2, -L.w * R / 2, L.w * R, L.w * R); swUnXf(); } ctx.globalAlpha = ga0; }
    return;
  }
  swBugXf(wx, wy, wang, sc, sc); swCell(im, L, R, wang, key, fl, add); swUnXf();
}
function swarmFast(a, jo, t, Ly, T, R, ga0, leap, wind) {
  // the drawn facing only follows a change once its tip would move about a pixel: AI steering jitters by less than that every
  // frame, which would otherwise ask for a new rotation step of every sprite each frame
  let ang = a.ang; const hy = Math.min(0.06, 0.8 / (R * UC.a));
  if (a.ucA != null && Math.abs(Math.atan2(Math.sin(ang - a.ucA), Math.cos(ang - a.ucA))) < hy) ang = a.ucA; else a.ucA = ang;
  const cyc = a.gc || 0, gm = a.gm || 0, tw = TAU * cyc, leg = a.leg || 0;
  const k = (jo.sx + jo.sy) / 2, th = ang + jo.r, ct = Math.cos(th), st = Math.sin(th); let Ox = a.x + jo.x, Oy = a.y + jo.y;
  const Lx = (Math.cos(ang) * jo.f - Math.sin(ang) * jo.s) * R * 0.6, Lz = (Math.sin(ang) * jo.f + Math.cos(ang) * jo.s) * R * 0.6; Ox -= Lx; Oy -= Lz; // the legs take part of a shove, the body all of it (04n-hits)
  // baked ground shadow (world frame, not jolted)
  { const X = Ly.x, im = pimg('sw-' + t + '-x'), i = pIdx(ang), C = X.c, S = X.w * R, al = leap ? 0.6 : 1;
    ctx.globalAlpha = ga0 * al;
    if (!ucDraw(im, X.rows * 8 + i, (i & 7) * C, (X.rows + (i >> 3)) * C, C, S, S, ang - i / 32 * TAU, a.x + Math.cos(ang) * X.x * R, a.y + Math.sin(ang) * X.x * R, false, 4)) { ctx.globalAlpha = ga0; swShadow(a, t, Ly, R, 1, al); }
    ctx.globalAlpha = ga0; }
  // legs
  const far = AQ.simpleLegs || R * SCALE * DPR < 9 || d2(a.x, a.y, G.player.x, G.player.y) > (AQ.crowd ? 150 * 150 : 420 * 420);
  const swayY = Math.cos(tw * 2) * 0.025 * R * gm, yaw = Math.sin(tw) * T.sway * gm;
  let lf = null;
  if (far && !leap && t !== 'titan' && (lf = swLegFrame(t, T, cyc, ang))) {
    const E = lf.e * 2 * R * k;
    if (!ucDraw(lf, 0, 0, 0, lf.width, E, E, th, Ox, Oy, false)) { swBugXf(Ox, Oy, th, k, k); ctx.drawImage(lf, -lf.e * R, -lf.e * R, lf.e * 2 * R, lf.e * 2 * R); swUnXf(); }
  } else {
    swPose(T, R, cyc, swayY, leap ? 2 : 0);
    const LS = SWL.legs[T.legs], im = pimg('sw-legs-' + T.legs), C = LS.c, wk = T.wk || 1, P = SWP;
    swBugXf(Ox, Oy, th, k, k); swLegShadow(ctx, T, R, ang); swUnXf();
    for (let seg = 1; seg >= 0; seg--) for (let i = 0; i < 6; i++) { // tibias first, so the knee of the femur sits on top
      const o = i * 6 + seg * 2, x0 = P[o], y0 = P[o + 1], x1 = P[o + 2], y1 = P[o + 3], sa = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0) || 1;
      const ci = pIdx(ang + sa), n = seg * 32 + ci, S = L * LS.w, mx = (x0 + x1) / 2 * k, my = (y0 + y1) / 2 * k;
      if (ucDraw(im, n, (n & 7) * C, (n >> 3) * C, C, S * k, S * wk * k, th + sa - ci / 32 * TAU, Ox + ct * mx - st * my, Oy + st * mx + ct * my, false, 1.5)) continue;
      const r = sa - ci / 32 * TAU; swBugXf(Ox, Oy, th, k, k); ctx.translate((x0 + x1) / 2, (y0 + y1) / 2); ctx.rotate(r);
      ucCell(ctx, im, n, (n & 7) * C, (n >> 3) * C, C, -S / 2, -S * wk / 2, S, S * wk); swUnXf();
    }
  }
  // body: rear then front, hinged at the waist, swaying over the planted feet
  Ox += Lx; Oy += Lz;
  const fl = a.flash > 0 ? Math.min(1, a.flash / 0.06) * 0.85 : 0, pv = T.piv * R;
  const br = Math.sin(G.t * (T.brf || 2.3) + leg * 5) * T.br, twitch = Math.sin(G.t * 1.3 + leg * 9) > 0.94 ? Math.sin(G.t * 41) * 0.05 : 0;
  const add = wind ? 0.35 + 0.3 * Math.sin(G.t * 40) : a.burn > 0 ? 0.3 + 0.2 * Math.sin(G.t * 25 + leg * 7) : 0;
  const bob = 1 + Math.abs(Math.sin(tw)) * 0.012 * gm;
  if (Ly.r) { const ra = -yaw * 1.5 + Math.sin(G.t * 1.9 + leg * 3) * (T.wag || 0.02) + (wind ? Math.sin(G.t * 30) * 0.03 : 0), d = (1 + br) * (Ly.r.x * R - pv);
    const bx = (pv + Math.cos(ra) * d) * k, by = (swayY + Math.sin(ra) * d) * k;
    swLayer(pimg('sw-' + t + '-r'), Ly.r, R, th + ra, t + 'r', fl, add, Ox + ct * bx - st * by, Oy + st * bx + ct * by, T.br < 0.02 ? k : k * (1 + 1.2 * br), ga0); }
  { const fa = yaw * 0.7 + twitch + (a.bite > 0 ? Math.sin(G.t * 60) * 0.03 : 0);
    const lg = (a.lunge > 0 ? 0.3 * R : a.bite > 0 ? -0.14 * R * (1 - a.bite / 0.16) : wind ? -0.08 * R : 0) + jo.f * R * 0.35, d = bob * (Ly.f.x * R - pv);
    const bx = (pv + lg + Math.cos(fa) * d) * k, by = (swayY + Math.sin(fa) * d) * k;
    swLayer(pimg('sw-' + t + '-f'), Ly.f, R, th + fa, t + 'f', fl, add, Ox + ct * bx - st * by, Oy + st * bx + ct * by, k, ga0); }
  // status
  if (a.burn > 0 || a.slow > 0 || (t === 'titan' && a.state >= 1)) {
    const go = ctx.globalCompositeOperation; swBugXf(Ox, Oy, th, jo.sx, jo.sy);
    if (a.burn > 0 || a.slow > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga0 * (a.burn > 0 ? 0.5 + 0.2 * Math.sin(G.t * 25 + leg * 7) : 0.3);
      const dd = swDisc(a.burn > 0 ? '255,120,30' : '120,220,70'), e = R * 1.9; ctx.drawImage(dd, -e - R * 0.2, -e * 0.8, e * 2, e * 1.6); ctx.globalAlpha = ga0; ctx.globalCompositeOperation = go; }
    if (t === 'titan' && a.state >= 1) { ctx.globalCompositeOperation = 'lighter'; const e = R * (a.state === 1 ? 0.3 + 0.08 * Math.sin(G.t * 30) : 0.46), mx = (T.mouth || 1.1) * R; ctx.drawImage(swDisc('255,210,110'), mx - e, -e, e * 2, e * 2); ctx.globalCompositeOperation = go; }
    swUnXf();
  }
  ctx.globalAlpha = ga0;
  return true;
}
/* ---------- Shield Skitter plate (world frame) ---------- */
function paintShield(a, jo) {
  if (!paintOn()) return false; const im = pimg('bugshield'); if (!im) return false;
  const i = pIdx(a.ang), C = PBX.shield, S = PBX.shieldW * a.r;
  ctx.save(); ctx.translate(a.x + jo.x, a.y + jo.y); ctx.rotate(a.ang - i / 32 * TAU); ctx.drawImage(im, (i % 8) * C, ((i / 8) | 0) * C, C, C, -S / 2, -S / 2, S, S); ctx.restore(); return true;
}
/* ---------- Descant (flyer) ---------- */
/* painted layers, tucked painted legs, two pairs of flapping membrane wings; a little bigger the higher (closer) it flies */
function pWing(im, cell, R, side, len, sw, flap, alpha) {
  const C = PBX.wing, W = PBX.wingW, k = R * len, rot = side * Math.atan2(sw, len);
  ctx.save(); ctx.translate(R * 0.16, side * R * 0.24); ctx.rotate(rot); ctx.scale(-k, side * k * Math.max(0.15, flap)); ctx.globalAlpha = alpha;
  ctx.drawImage(im, cell * C, 0, C, C, -PBX.wingRoot[0] * W, -PBX.wingRoot[1] * W, W, W); ctx.restore();
}
function paintFlyer(a) {
  const t = 'flyer', wi = pimg('bugwings'); if (!swOk(t) || !wi) return false;
  const Ly = SWL.types[t], T = SWT[t], ga0 = ctx.globalAlpha, R = a.r, h = a.h || 0, dive = a.state === 2, leg = a.leg || 0;
  const s = (a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1) * (1 + h / 260);
  const jo = bugJolt(a, R); // hits knock it about in the air
  ctx.save(); ctx.translate(a.x + jo.x, a.y + jo.y - jo.z * 0.6); ctx.rotate(a.ang + jo.r); ctx.scale(s * jo.sx * (1 + jo.z / R * 0.12), s * jo.sy * (1 + jo.z / R * 0.12));
  swPose(T, R, 0, 0, 1); swLegsDraw(ctx, T, R, a.ang, pimg('sw-legs-' + T.legs), SWL.legs[T.legs], true);
  const ph = G.t * (dive ? 14 : a.state === 1 ? 40 : 30) + leg * 7, fl = dive ? 0.45 : 0.3 + 0.7 * Math.abs(Math.cos(ph)), f2 = 0.3 + 0.7 * Math.abs(Math.cos(ph - 0.6)), sw = dive ? 1.1 : 0.35, WR = R * 1.3;
  for (let side = -1; side <= 1; side += 2) { pWing(wi, 1, WR, side, 1.35, sw + 0.45, f2, ga0 * 0.25); pWing(wi, 0, WR, side, 1.75, sw, f2, ga0 * 0.25); } // last wingbeat ghost
  for (let side = -1; side <= 1; side += 2) { pWing(wi, 1, WR, side, 1.35, sw + 0.45, fl, ga0 * 0.85); pWing(wi, 0, WR, side, 1.75, sw, fl, ga0 * 0.95); }
  ctx.globalAlpha = ga0;
  const curl = dive ? 0 : Math.sin(G.t * 6 + leg) * 0.07, fla = a.flash > 0 ? Math.min(1, a.flash / 0.06) * 0.85 : 0, pv = T.piv * R, add = a.state === 1 ? 0.3 + 0.3 * Math.sin(G.t * 40) : a.burn > 0 ? 0.35 : 0;
  ctx.save(); ctx.translate(pv, 0); ctx.rotate(curl); ctx.translate(Ly.r.x * R - pv, 0); swCell(pimg('sw-' + t + '-r'), Ly.r, R, a.ang + curl, t + 'r', fla, add); ctx.restore();
  ctx.save(); ctx.translate(Ly.f.x * R, 0); swCell(pimg('sw-' + t + '-f'), Ly.f, R, a.ang, t + 'f', fla, add); ctx.restore();
  ctx.restore();
  if (a.stun > 0 && !blaDown(a)) { ctx.strokeStyle = 'rgba(140,220,255,' + (0.5 + 0.4 * Math.sin(G.t * 12)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, a.y, a.r + 5, 0, TAU); ctx.stroke(); }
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
/* ---------- corpses (16 angles) ---------- */
function paintCorpse(d, age) {
  const L = SWL.types[d.type]; if (!L || !L.d || !paintOn()) return false; const im = pimg('sw-' + d.type + '-d'); if (!im) return false;
  const D = L.d, ang = d.rot + 0.4, i = ((Math.round(ang / TAU * 16) % 16) + 16) % 16, C = D.c, S = D.w * d.r * (1 - Math.min(1, age / 20) * 0.05), ga0 = ctx.globalAlpha;
  const th = i / 16 * TAU;
  if (ucBegin(ctx)) { // a corpse never turns: one cached sprite each
    ctx.globalAlpha = ga0 * Math.min(1, (20 - age) / 3);
    const ok = ucDraw(im, i, (i & 3) * C, (i >> 2) * C, C, S, S, ang - th, d.x + Math.cos(ang) * D.x * d.r, d.y + Math.sin(ang) * D.x * d.r, false);
    ctx.globalAlpha = ga0; if (ok) return true;
  }
  ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(ang - th); ctx.translate(Math.cos(th) * D.x * d.r, Math.sin(th) * D.x * d.r); ctx.globalAlpha = ga0 * Math.min(1, (20 - age) / 3);
  ucCell(ctx, im, i, (i & 3) * C, (i >> 2) * C, C, -S / 2, -S / 2, S, S); ctx.restore(); ctx.globalAlpha = ga0; return true;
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
  gg.globalAlpha = 1; const go = gg.globalCompositeOperation; gg.globalCompositeOperation = 'lighter';
  for (const a of G.aliens) { if (a.dead || a.colo || (a.d && (a.d.mach || a.d.coda)) || a.emerge > 0.3 || !vis(a.x, a.y, a.r * 3)) continue;
    if (a.under) { if (a.state !== 1) continue; const c = pTint('moundglow', '255,150,50'); if (!c || !pimg('mound-' + paintBiomeOf(w))) continue;
      const sw = 1 - clamp(a.stT / 0.7, 0, 1), i = ((Math.round(a.ang / TAU * 16) % 16) + 16) % 16, S = PBX.moundW * a.r * (1 + sw * 0.45), M = PBX.moundG;
      gg.save(); gg.translate(a.x, a.y); gg.rotate(a.ang - i / 16 * TAU); gg.globalAlpha = sw; gg.drawImage(c, (i % 4) * M, ((i / 4) | 0) * M, M, M, -S / 2, -S / 2, S, S); gg.restore(); continue; }
    const t = a.boss ? cantorSkin(a) : a.type; if (!swOk(t)) continue;
    const X = SWL.types[t].x, im = pimg('sw-' + t + '-x'), i = pIdx(a.ang), C = X.c, k = t === 'flyer' ? 1 + (a.h || 0) / 260 : a.vr ? a.vr / a.r : 1, S = X.w * a.r * k, th = i / 32 * TAU;
    let al = a.stalk && !stalkerSeen(a) ? 0.15 : 0.78 + 0.22 * Math.sin(G.t * 4 + (a.leg || 0)); if (t === 'titan' && a.state >= 1) al = 1; al = Math.min(1.6, al + hitGlow(a)); if (a.boss) al *= cantorGlow(a);
    gg.save(); gg.translate(a.x, a.y); gg.rotate(a.ang - th); gg.translate(Math.cos(th) * X.x * a.r * k, Math.sin(th) * X.x * a.r * k); gg.globalAlpha = Math.min(1, al);
    gg.drawImage(im, (i & 7) * C, (i >> 3) * C, C, C, -S / 2, -S / 2, S, S);
    if (a.d && a.d.rear && !a.boss) { gg.globalAlpha = 0.5 + 0.5 * Math.sin(G.t * 6 + (a.leg || 0)); gg.drawImage(im, (i & 7) * C, (i >> 3) * C, C, C, -S / 2, -S / 2, S, S); } // the weak spot throbs
    gg.restore(); }
  gg.globalAlpha = 1; gg.globalCompositeOperation = go;
}
