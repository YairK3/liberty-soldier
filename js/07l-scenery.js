/* Scenery: rocks, outcrops, nests and set dressing for the AAA pass (loaded after the painted-art files, before 08-fx).
   Art comes from tools/bake/rocks.js, nests.js and dressing.js (scanned Poly Haven models rendered top-down, see docs/aaa/scenery.md).
   Everything is optional like the rest of the painted art: while an image is loading the older drawing shows.

   Rocks are two layers:
     body  rocks-<b>.webp (16 shapes, r < SCN.rock.big) / rocks-<b>-l.webp (8 outcrops): drawn live by sceneryRock (from paintRock),
           after the units, so a boulder covers whoever stands behind its top-left edge.
     base  rocks-<b>-base.webp / -lbase.webp: scree skirt, satellite stones, snow banks, contact AO and the long cast shadow.
           Stamped into the ground tiles by sceneryRockGround (from bakeGroundTile), so it lies under units and costs nothing.
   A rock's shape is picked by rk.seed; odd picks are mirrored across the top-left / bottom-right diagonal, which keeps the
   baked sun direction (almost) and doubles the number of silhouettes. */
const SCN = {
  rock: { frac: 0.44, big: 60, ext: 3.4, off: 0.3, s: { cell: 512, cols: 4, n: 16 }, l: { cell: 1024, cols: 4, n: 8 } }, // mirrors tools/bake/rocks.js (assets/painted/rocks.json)
  nest: { cell: 512, cols: 3, frac: 0.225, ext: 2.3 }, // mirrors tools/bake/nests.js (assets/painted/nests.json)
  deco: { cell: 512, cols: 4, n: 16, world: [56, 56, 60, 72, 104, 104, 56, 60, 60, 60, 64, 64, 60, 64, 72, 72] }, // mirrors tools/bake/dressing.js (assets/painted/dressing.json)
  names: {}, wait: false,
};
function scnNames(b) {
  return SCN.names[b] || (SCN.names[b] = { s: 'rocks-' + b, l: 'rocks-' + b + '-l', sb: 'rocks-' + b + '-base', lb: 'rocks-' + b + '-lbase', deco: 'deco-' + b, decoGlow: 'decoglow-' + b,
    floor: 'nestfloor-' + b, nest: 'nest-' + b, web: 'nestweb-' + b });
}
function sceneryFiles(b) { // everything this file draws for one biome (the loader waits for these too)
  const N = scnNames(b), f = [N.l, N.sb, N.lb, N.deco];
  if (b === 'ash') f.push('rocksglow-ash-l');
  return f;
}
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'scenery', files: sceneryFiles });
{ // paintPreload (07c) asks for a fixed list; add ours, so paintLoadAll waits for them and a biome switch requests them
  const pre = paintPreload;
  paintPreload = function (b) { pre(b); for (const o of ['hive', 'ash', 'frost']) if (o !== b && PAINT.img['deco-' + o]) { PAINT.img['deco-' + o].retired = true; delete PAINT.img['deco-' + o]; } // 07c retires the other biome sheets; ours too
    if (!V25.on) for (const n of sceneryFiles(b)) pimg(n); };
}
/* a half-size copy for the usual zoom (the atlases are sized for 2x screens); kept in im.scenery, which paintPreload closes on a biome switch */
function scnHalf(im) {
  if (im.scenery || im.scnAsk || typeof createImageBitmap !== 'function') return;
  im.scnAsk = true;
  const w = im.naturalWidth >> 1, h = im.naturalHeight >> 1;
  createImageBitmap(im, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }).then(bm => { if (im.retired || bm.width !== w) bm.close(); else { im.scenery = bm; bm.__pn = im.__pn ? im.__pn + '~s' : ''; } }, () => {});
}
function scnTilesStale() { if (GT.map) gtStaleAll(); }

/* ---------- rocks ---------- */
function scnRockVar(rk) { // which cell a rock uses (cached on the rock; rk.seed comes from genDeco)
  let v = rk.scn; if (v) return v;
  const R = SCN.rock, L = rk.r >= R.big ? R.l : R.s, s = rk.seed >>> 0, i = s % L.n;
  return rk.scn = { L, big: L === R.l, i, flip: ((s / L.n) | 0) & 1, sx: (i % L.cols) * L.cell, sy: ((i / L.cols) | 0) * L.cell };
}
function scnCell(g, im, v, x, y, S, k) { // one atlas cell, centred on (x, y), S world units wide; k = source scale (1, or 0.5 for half-size sheets)
  const C = v.L.cell * k;
  if (v.flip) { g.save(); g.translate(x, y); g.transform(0, 1, 1, 0, 0, 0); g.drawImage(im, v.sx * k, v.sy * k, C, C, -S / 2, -S / 2, S, S); g.restore(); }
  else g.drawImage(im, v.sx * k, v.sy * k, C, C, x - S / 2, y - S / 2, S, S);
}
function sceneryRock(rk) { // the live rock body; false while its atlas is loading
  const b = paintBiomeOf(G.world), N = scnNames(b), v = scnRockVar(rk), im = pimg(v.big ? N.l : N.s); if (!im) return false;
  if (SCN.wait && pimg(N.sb) && pimg(N.lb) && pimg(N.deco)) { SCN.wait = false; scnTilesStale(); } // the bases arrived after some tiles were baked
  const S = rk.r / SCN.rock.frac, px = S * SCALE * DPR;
  if (px < v.L.cell * 0.62) { if (im.scenery) scnCell(ctx, im.scenery, v, rk.x, rk.y, S, 0.5); else { scnHalf(im); scnCell(ctx, im, v, rk.x, rk.y, S, 1); } }
  else scnCell(ctx, im, v, rk.x, rk.y, S, 1);
  if (b === 'ash' && rk.crack) { // molten fissures: only the rocks genDeco flagged (the rest have cold, dark cracks)
    const gm = pimg(v.big ? 'rocksglow-ash-l' : 'rocksglow-ash');
    if (gm) { const a = ctx.globalAlpha, op = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * (0.8 + 0.2 * Math.sin(G.t * 1.7 + rk.x));
      scnCell(ctx, gm, v, rk.x, rk.y, S, 0.5); ctx.globalAlpha = a; ctx.globalCompositeOperation = op; }
  }
  return true;
}
function sceneryRockGround(g, w, rk, near) { // into a ground tile: scree, contact shadow, cast shadow. False = not ready, bake the old soft shadow
  if (!paintOn()) return false;
  const R = SCN.rock, N = scnNames(paintBiomeOf(w)), v = scnRockVar(rk), im = pimg(v.big ? N.lb : N.sb);
  if (!im) { SCN.wait = true; return false; }
  const S = rk.r * R.ext, o = rk.r * R.off;
  if (!near(rk.x + o, rk.y + o, S / 2)) return true;
  const C = v.L.cell;
  g.save(); g.translate(rk.x, rk.y); if (v.flip) g.transform(0, 1, 1, 0, 0, 0);
  g.drawImage(im, v.sx, v.sy, C, C, o - S / 2, o - S / 2, S, S); g.restore();
  return true;
}
/* ---------- set dressing ----------
   Low ground clutter (dead wood, bark, stone scatters, ice chunks) from its own seeded RNG, never genWorld's. It is stamped into
   the ground tiles (bakeScenery, from bakeGroundTile), so it lies under every unit and pickup, costs nothing per frame and has no
   collision. Pieces gather in loose clusters, half of them in the lee of a boulder, and keep clear of everything a player has to read. */
function sceneryDeco(w) {
  if (w.scn) return w.scn;
  const r = mulberry32(((w.level | 0) * 92821) ^ 0x5ce7e41), items = [], D = SCN.deco, keep = [];
  const add = (o, pad) => { if (o && typeof o.x === 'number') keep.push(o.x, o.y, pad + (o.r || o.R || 0)); };
  add(w.start, 130); add(w.extract, 230); if (w.extract && w.extract.term) add(w.extract.term, 80);
  for (const t of w.terminals.concat(w.sabotage ? w.sabotage.nodes : [])) add(t, 170); for (const n of w.nests) keep.push(n.x, n.y, (n.creepR || 260) + 30);
  for (const k of ['pools', 'maws']) for (const o of w[k] || []) add(o, 26);
  for (const k of ['caches', 'samples', 'cells']) for (const o of w[k] || []) add(o, 60);
  for (const o of w.props || []) add(o, 90); for (const o of w.pois || []) add(o, 210); for (const o of w.outposts || []) add(o, 330);
  for (const k of ['gen', 'den', 'post', 'roost', 'heart', 'tower', 'blackbox', 'clutch', 'camp', 'colo']) add(w[k], 170);
  for (const q of mxKeep(w)) keep.push(q[0], q[1], q[2] + 40); // 06f
  if (w.evac) { add(w.evac, 220); add(w.evac.pad, 200); add(w.evac.con, 100); }
  for (const o of w.terr || []) if (o.k === 'water') keep.push(o.x, o.y, o.R + 10);
  const free = (x, y, pad) => { if (x < 60 || y < 60 || x > w.W - 60 || y > w.H - 60) return false;
    for (let i = 0; i < keep.length; i += 3) { const d = keep[i + 2] + pad, dx = x - keep[i], dy = y - keep[i + 1]; if (dx * dx + dy * dy < d * d) return false; }
    for (const rk of w.rocks) { const d = rk.r + pad * 0.6 + 4, dx = x - rk.x, dy = y - rk.y; if (dx * dx + dy * dy < d * d) return false; } return true; };
  const put = (x, y, wood) => { const i = wood ? (r() * 8) | 0 : r() < 0.25 ? (r() * 16) | 0 : 8 + ((r() * 6) | 0), s = 0.8 + r() * 0.35; if (free(x, y, D.world[i] * s * 0.36)) items.push({ x, y, i, s, flip: r() < 0.5 }); };
  const nC = Math.round(w.W * w.H / 100000);
  for (let c = 0; c < nC; c++) { let cx, cy;
    if (r() < 0.5 && w.rocks.length) { const rk = w.rocks[(r() * w.rocks.length) | 0], a = r() * TAU, d = rk.r + 30 + r() * 50; cx = rk.x + Math.cos(a) * d; cy = rk.y + Math.sin(a) * d; } else { cx = r() * w.W; cy = r() * w.H; }
    const wood = r() < 0.45, n = 2 + ((r() * 4) | 0);
    for (let k = 0; k < n; k++) { const a = r() * TAU, d = k ? 25 + r() * 70 : 0; put(cx + Math.cos(a) * d, cy + Math.sin(a) * d, wood && r() < 0.7); } }
  for (let k = 0; k < nC; k++) put(r() * w.W, r() * w.H, false); // lone scatters between the clusters
  return w.scn = { items };
}
function bakeScenery(g, w, near, k) { // from bakeGroundTile, after the painted ground decor and before the rock shadows
  if (!paintOn() || !w.W) return;
  const N = scnNames(paintBiomeOf(w)), im = pimg(N.deco); if (!im) { SCN.wait = true; return; }
  const D = SCN.deco, C = D.cell;
  for (const q of sceneryDeco(w).items) { const S = D.world[q.i] * q.s; if (near(q.x, q.y, S * 0.75)) scnBlit(g, im, (q.i % D.cols) * C, ((q.i / D.cols) | 0) * C, C, q.x, q.y, S, q.flip); }
}
/* ---------- nests ---------- */
function scnBlit(g, im, sx, sy, C, x, y, S, flip) { // one cell centred on (x, y); flip mirrors across the top-left / bottom-right diagonal (keeps the sun)
  if (flip) { g.save(); g.translate(x, y); g.transform(0, 1, 1, 0, 0, 0); g.drawImage(im, sx, sy, C, C, -S / 2, -S / 2, S, S); g.restore(); }
  else g.drawImage(im, sx, sy, C, C, x - S / 2, y - S / 2, S, S);
}
function sceneryHole(h, dead) { // a burrow mouth (live) or its collapsed, charred remains; the throat glow pulses on top
  const N = scnNames(paintBiomeOf(G.world)), im = pimg(N.nest); if (!im) return false;
  const L = SCN.nest, v = ((h.rot * 10) | 0) % 3, flip = ((h.rot * 100) | 0) & 1, S = h.r / L.frac;
  scnBlit(ctx, im, v * L.cell, dead ? L.cell : 0, L.cell, h.x, h.y, S, flip);
  if (!dead) { const gm = pimg('nestglow'); if (gm) { const a = ctx.globalAlpha, op = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * (0.5 + 0.3 * Math.sin(G.t * 2 + h.rot));
    scnBlit(ctx, gm, v * L.cell / 2, 0, L.cell / 2, h.x, h.y, S, flip); ctx.globalAlpha = a; ctx.globalCompositeOperation = op; } }
  return true;
}
function sceneryNestFloor(n) { // tendrils, crust and pustules round the holes; a dead nest dries out and fades
  const N = scnNames(paintBiomeOf(G.world)), im = pimg(N.web); if (!im) return;
  const S = (n.creepR || 260) * SCN.nest.ext, flip = ((n.x * 7 + n.y * 3) | 0) & 1, a = ctx.globalAlpha; let src = im;
  if (S * SCALE * DPR < im.naturalWidth * 0.62) { if (im.scenery) src = im.scenery; else scnHalf(im); }
  ctx.globalAlpha = a * (n.dead ? 0.6 : 1);
  scnBlit(ctx, src, 0, 0, src.width, n.x, n.y, S, flip);
  ctx.globalAlpha = a;
}
/* ---------- glow map (one hook in renderLighting, after the other painted glows) ---------- */
function sceneryGlow(gg, w, vis) {
  if (!paintOn()) return;
  const b = paintBiomeOf(w), t = G.t;
  gg.globalCompositeOperation = 'lighter';
  if (b === 'ash') { const gs = pimg('rocksglow-ash'), gl = pimg('rocksglow-ash-l');
    for (const rk of w.rocks) { if (!rk.crack || !vis(rk.x, rk.y, rk.r * 1.2)) continue; const v = scnRockVar(rk), gm = v.big ? gl : gs; if (!gm) continue;
      gg.globalAlpha = 0.75 + 0.25 * Math.sin(t * 1.7 + rk.x); scnCell(gg, gm, v, rk.x, rk.y, rk.r / SCN.rock.frac, 0.5); } }
  const hg = pimg('nestglow'), fg = pimg('nestwebglow'), L = SCN.nest;
  for (const n of w.nests) { if (n.fab || n.spire || !vis(n.x, n.y, 340)) continue;
    if (fg && !n.dead) { gg.globalAlpha = 0.55 + 0.2 * Math.sin(t * 1.3 + n.x); const S = (n.creepR || 260) * L.ext; scnBlit(gg, fg, 0, 0, fg.naturalWidth, n.x, n.y, S, ((n.x * 7 + n.y * 3) | 0) & 1); }
    if (hg) for (const h of n.holes) if (!h.dead) { gg.globalAlpha = 0.7 + 0.3 * Math.sin(t * 2 + h.rot); scnBlit(gg, hg, (((h.rot * 10) | 0) % 3) * L.cell / 2, 0, L.cell / 2, h.x, h.y, h.r / L.frac, ((h.rot * 100) | 0) & 1); } }
  gg.globalAlpha = 1;
}
