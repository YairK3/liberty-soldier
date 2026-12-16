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
  names: {}, wait: false,
};
function scnNames(b) {
  return SCN.names[b] || (SCN.names[b] = { s: 'rocks-' + b, l: 'rocks-' + b + '-l', sb: 'rocks-' + b + '-base', lb: 'rocks-' + b + '-lbase', deco: 'deco-' + b, decoGlow: 'decoglow-' + b,
    floor: 'nestfloor-' + b, nest: 'nest-' + b, web: 'nestweb-' + b });
}
function sceneryFiles(b) { // everything this file draws for one biome (the loader waits for these too)
  const N = scnNames(b), f = [N.l, N.sb, N.lb];
  if (b === 'ash') f.push('rocksglow-ash-l');
  return f;
}
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'scenery', files: sceneryFiles });
{ // paintPreload (07c) asks for a fixed list; add ours, so paintLoadAll waits for them and a biome switch requests them
  const pre = paintPreload;
  paintPreload = function (b) { pre(b); for (const n of sceneryFiles(b)) pimg(n); };
}
/* a half-size copy for the usual zoom (the atlases are sized for 2x screens); kept in im.scenery, which paintPreload closes on a biome switch */
function scnHalf(im) {
  if (im.scenery || im.scnAsk || typeof createImageBitmap !== 'function') return;
  im.scnAsk = true;
  const w = im.naturalWidth >> 1, h = im.naturalHeight >> 1;
  createImageBitmap(im, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }).then(bm => { if (im.retired || bm.width !== w) bm.close(); else im.scenery = bm; }, () => {});
}
function scnTilesStale() { if (GT.map) for (const tile of GT.map.values()) tile.stale = true; }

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
  if (SCN.wait && pimg(N.sb) && pimg(N.lb)) { SCN.wait = false; scnTilesStale(); } // the bases arrived after some tiles were baked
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
/* ---------- glow map (one hook in renderLighting, after the other painted glows) ---------- */
function sceneryGlow(gg, w, vis) {
  if (!paintOn()) return;
  const b = paintBiomeOf(w), t = G.t;
  gg.globalCompositeOperation = 'lighter';
  if (b === 'ash') { const gs = pimg('rocksglow-ash'), gl = pimg('rocksglow-ash-l');
    for (const rk of w.rocks) { if (!rk.crack || !vis(rk.x, rk.y, rk.r * 1.2)) continue; const v = scnRockVar(rk), gm = v.big ? gl : gs; if (!gm) continue;
      gg.globalAlpha = 0.75 + 0.25 * Math.sin(t * 1.7 + rk.x); scnCell(gg, gm, v, rk.x, rk.y, rk.r / SCN.rock.frac, 0.5); } }
  gg.globalAlpha = 1;
}
