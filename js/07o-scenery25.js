/* 2.5D scenery: everything that stands on the relief ground of 07o-terrain25 (docs/aaa/terrain25.md): boulders, basalt columns,
   rock needles, burnt trees, vents, and the hive (burrow mounds, spore stalks, sacs, eggs, hive spires). Only used while
   t25Ready(w); top-down never calls into it. Baked by tools/bake/rocks25.js, nests25.js and props25.js, already seen from the tilted
   camera and lit by V25.SUN, so a sprite is never turned or mirrored.

   A sheet has the lit colour, -n normals, -h height, -g glow and -s ground shadow. Colour and normals go through the depth queue
   (V25Q), shadows into the ground tiles, glow into the glow map. Nothing here changes the rules: a rock keeps its collision circle
   and only its look is picked (t25Skin), scaled so its foot fills that circle. */
/* T25S: written by tools/bake/t25-table.mjs */
const T25S = {
  'egg-dead': { c: [256,288], cols: 2, u: 6, hz: 40, g: 0, s: [180,150, 3, 66, 84], v: [[128, 188, 17, 19], [128, 188, 15, 18]] },
  'egg': { c: [256,288], cols: 4, u: 6, hz: 40, g: 1, s: [180,150, 3, 66, 84], v: [[128, 188, 16, 28], [128, 188, 15, 27], [128, 188, 18, 28], [128, 188, 15, 27]] },
  'hole-dead': { c: [480,416], cols: 3, u: 4, hz: 60, g: 0, s: [320,272, 2, 128, 144], v: [[240, 216, 38, 28], [240, 216, 36, 36], [240, 216, 40, 24]] },
  'hole': { c: [480,512], cols: 3, u: 4, hz: 60, g: 1, s: [320,272, 2, 128, 144], v: [[240, 296, 36, 52], [240, 296, 35, 60], [240, 296, 38, 45], [240, 296, 38, 51], [240, 296, 34, 48], [240, 296, 36, 62]] },
  'maw': { c: [880,800], cols: 3, u: 5, hz: 60, g: 1, s: [416,384, 2, 192, 192], v: [[440, 392, 57, 34], [440, 392, 54, 35], [440, 392, 58, 29]] },
  'p25-bones': { c: [560,456], cols: 4, u: 5, hz: 60, g: 0, s: [420,392, 2.5, 175, 217], v: [[278, 250.2, 50, 39.4], [278, 249, 50, 32.6], [278, 249.8, 50, 33.4], [278, 249.8, 50, 37.5], [278, 249.7, 50, 34.9], [278, 250.8, 50, 35.6], [278, 249.4, 50, 30.1], [278, 249.1, 50, 38.6]] },
  'p25-column': { c: [696,688], cols: 3, u: 4, hz: 170, g: 0, s: [596,532, 2, 219, 312], v: [[344, 429.5, 46, 147.3], [344, 430.1, 66, 112.3], [344, 430.7, 62, 102.4], [344, 429.4, 50, 124.9], [344, 429.8, 34, 138], [344, 429.6, 68, 94.5]] },
  'p25-litter': { c: [168,136], cols: 4, u: 5, hz: 20, g: 0, s: [164,156, 2.5, 70, 84], v: [[78, 77.2, 15.6, 9.5], [78, 78.9, 12, 9.4], [78, 78.7, 16.8, 7.1], [78, 77.8, 14.4, 5.9], [78, 78.1, 9.6, 5.9], [78, 78.4, 13.2, 6.8], [78, 77.2, 15.6, 8], [78, 77.8, 13, 9.8], [78, 77.3, 15.6, 10], [78, 79, 16.9, 11.6], [78, 78.1, 18, 5.2], [78, 78.7, 16.8, 6.9], [78, 78.7, 16.8, 6.8], [78, 77.2, 13.8, 3.6], [78, 77.2, 17.5, 9.7], [78, 77.2, 12.5, 7.9]] },
  'p25-spire': { c: [464,688], cols: 3, u: 4, hz: 240, g: 0, s: [572,464, 2, 155, 308], v: [[240, 507.6, 34, 167.4], [240, 508.7, 42, 138.8], [240, 508.1, 26, 166.7], [240, 508.6, 45, 109.2], [240, 508.1, 38, 195.3], [240, 507.7, 40, 81.9]] },
  'p25-tree': { c: [480,552], cols: 3, u: 4, hz: 170, g: 1, s: [484,412, 2, 153, 257], v: [[238, 427.6, 11.3, 128.8], [238, 427.5, 15, 106], [238, 428.7, 9, 138.9], [238, 427.9, 13.5, 85.5], [238, 428.5, 21, 48.4], [238, 427.4, 16.5, 35.3]] },
  'p25-vent': { c: [320,264], cols: 2, u: 4, hz: 50, g: 1, s: [268,248, 2, 108, 137], v: [[158, 137.9, 32, 40.5], [158, 139, 33.9, 26.9], [158, 137, 34, 18], [158, 137.4, 17, 31.2]] },
  'rocks-l': { c: [1024,1152], cols: 4, u: 400, hz: 2, g: 1, s: [512,416, 128, 186, 226], v: [[512, 692, 1, 1.1], [512, 692, 1, 1.4], [512, 692, 1, 1.2, 0], [512, 692, 1, 1.3], [512, 692, 1, 1.5], [512, 692, 1, 1.1], [512, 692, 1, 0.8], [512, 692, 1, 1.4, 0]] },
  'rocks': { c: [512,576], cols: 4, u: 200, hz: 2, g: 1, s: [256,208, 64, 93, 113], v: [[256, 346, 1, 1.2], [256, 346, 1, 1.7], [256, 346, 1, 1.3], [256, 346, 1, 1.5], [256, 346, 1, 1.4], [256, 346, 1, 1.4], [256, 346, 1, 1.6], [256, 346, 1, 0.9], [256, 346, 1, 1.5, 0], [256, 346, 1, 1.1], [256, 346, 1, 1.3, 0], [256, 346, 1, 1.6], [256, 346, 1, 1.4], [256, 346, 1, 1.7, 0], [256, 346, 1, 1.1], [256, 346, 1, 1.3]] },
  'sac': { c: [320,344], cols: 4, u: 6, hz: 40, g: 1, s: [216,180, 3, 84, 96], v: [[160, 200, 21, 23], [160, 200, 21, 20], [160, 200, 24, 23], [160, 200, 22, 20]] },
  'spire': { c: [720,800], cols: 4, u: 4, hz: 200, g: 1, s: [492,288, 1.5, 132, 192], v: [[360, 584, 52, 172], [360, 584, 47, 149], [360, 584, 61, 143], [360, 584, 53, 150]] },
  'stalk-dead': { c: [400,320], cols: 2, u: 4, hz: 150, g: 0, s: [384,224, 2, 80, 144], v: [[200, 216, 35, 43], [200, 216, 35, 33]] },
  'stalk': { c: [400,560], cols: 4, u: 4, hz: 150, g: 1, s: [384,224, 2, 80, 144], v: [[200, 456, 23, 104], [200, 456, 27, 126], [200, 456, 26, 98], [200, 456, 23, 114]] },
  'tentacle': { c: [480,560], cols: 3, u: 5, hz: 110, g: 1, s: [288,224, 2, 80, 144], v: [[240, 456, 21, 80], [240, 456, 20, 63], [240, 456, 22, 90], [240, 456, 22, 57], [240, 456, 24, 72], [240, 456, 21, 51]] },
};
/* end T25S */
/* sheet = { c: cell w, h; cols; u: px per unit; hz: height at 255; g: has a glow sheet; s: shadow cell w, h, px per unit, centre x, y;
   v: per cell [ax, ay (foot, px), r (foot radius), top (height), 0 = no glow] }. Units are world units, for the boulders radii. */
const T25_ONLY = [[t25Hives, /^([hf][vr]-)?(egg|hole|sac|stalk|spire)(-dead)?$/], [w => !w || !w.maws || w.maws.length, /^([hf][vr]-)?(maw|tentacle)$/], [w => !w || !w.bones || w.bones.length, /-bones$/]]; // sheets for things not every mission has
function t25SceneFiles(kit, w) { const f = []; for (const n of kit.sheets) { if (T25_ONLY.some(([has, re]) => re.test(n) && !has(w))) continue; f.push('t25/' + n, 't25/' + n + '-n', 't25/' + n + '-h', 't25/' + n + '-s'); if (T25S[n].g) f.push('t25/' + n + '-g'); } return f; }
const t25Hmax = (name, S) => S.hz * (S.hz < 10 ? (name.endsWith('-l') ? 58 : 26) : 1); // boulders are baked in radii
const T25_IM = {}; // file names of a sheet
const t25Im = n => T25_IM[n] || (T25_IM[n] = { c: 't25/' + n, n: 't25/' + n + '-n', h: 't25/' + n + '-h', g: 't25/' + n + '-g', s: 't25/' + n + '-s' });
const t25NestSheet = (w, n) => { const K = t25KitOf(w); return K && K.nest && K.nest[n] || n; }; // the hive's own sheets on this planet

/* One standing thing. k = scale against the baked size; R = typical scale of the sheet's heights (boulders are baked in radii). */
function t25Sprite(name, i, x, y, z, k, a, gl, lean) { // lean: its top shifted sideways, per unit of height
  const S = T25S[name], N = t25Im(name), im = pimg(N.c); if (!im) return false;
  const v = S.v[i], cw = S.c[0], ch = S.c[1], sx = (i % S.cols) * cw, sy = ((i / S.cols) | 0) * ch, q = k / S.u, dx = -v[0] * q, dy = -v[1] * q, dw = cw * q, dh = ch * q;
  ctx.save(); v25Up(ctx, x, y, z); if (lean) ctx.transform(1, 0, lean, 1, 0, 0); if (a < 1) ctx.globalAlpha = a;
  ctx.drawImage(im, sx, sy, cw, ch, dx, dy, dw, dh);
  if (gl > 0 && S.g && v[4] !== 0) { const g = pimg(N.g); if (g) { const e = g.width / im.width; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * gl; ctx.drawImage(g, sx * e, sy * e, cw * e, ch * e, dx, dy, dw, dh); ctx.globalCompositeOperation = 'source-over'; } }
  const nh = lit25Ctx(ctx); if (nh) { const at = lit25Atlas(im, pimg(N.n), pimg(N.h), t25Hmax(name, S)); if (at) { const e = at.width / im.width; nh.globalAlpha = a; nh.drawImage(at, sx * e, sy * e, cw * e, ch * e, dx, dy, dw, dh); nh.globalAlpha = 1; } }
  ctx.restore(); return true;
}
function t25GlowSprite(g, name, i, x, y, z, k, a) { // the same cell in the glow map
  const S = T25S[name], v = S.v[i]; if (!S.g || v[4] === 0) return; const im = pimg(t25Im(name).g), c = pimg(t25Im(name).c); if (!im || !c) return;
  const e = im.width / c.width, cw = S.c[0], ch = S.c[1], q = k / S.u;
  g.save(); v25Up(g, x, y, z); g.globalAlpha = a; g.drawImage(im, (i % S.cols) * cw * e, ((i / S.cols) | 0) * ch * e, cw * e, ch * e, -v[0] * q, -v[1] * q, cw * q, ch * q); g.restore();
}
function t25ShadowOf(g, name, i, x, y, k, a) { // into a tile's decals (plain ground coordinates)
  const S = T25S[name], im = pimg(t25Im(name).s); if (!im) return; const [w, h, u, ox, oy] = S.s, q = k / u;
  g.globalAlpha = a; g.drawImage(im, (i % S.cols) * w, ((i / S.cols) | 0) * h, w, h, x - ox * q, y - oy * q, w * q, h * q); g.globalAlpha = 1;
}

/* ---------- rocks ---------- */
function t25Skin(w, rk) { // which look a rock gets: fixed by its seed, its size and what grows near it
  if (rk.t25) return rk.t25;
  const s = rk.seed >>> 0, d = (s >>> 7) % 100, pick = (n, by) => { const V = T25S[n].v, i = (s >>> 3) % V.length, r = V[i][2]; return { n, i, k: (rk.r / r) * by, h: V[i][3] * rk.r / r * by }; };
  const kit = t25KitOf(w); if (kit.skin) return rk.t25 = kit.skin(w, rk, pick);
  const hive = w.nests.some(n => !n.fab && !n.spire && d2(n.x, n.y, rk.x, rk.y) < (n.creepR * 1.35) ** 2);
  let v; if (hive && d < 60 && rk.r >= 24 && rk.r < 62) v = pick('spire', 1.05);
  else if (rk.r >= 38 && d < 34) v = pick('p25-column', 1.06);
  else if (rk.r >= 22 && rk.r < 46 && d >= 34 && d < 58) v = pick('p25-spire', 1.05);
  else if (rk.r <= 30 && d >= 58 && d < 72) v = pick('p25-vent', 1.05);
  else { const L = rk.r >= 44 ? 'rocks-l' : 'rocks', i = s % T25S[L].v.length; v = { n: L, i, k: rk.r, h: T25S[L].v[i][3] * rk.r }; }
  v.glow = v.n === 'p25-vent' ? 0.4 : v.n === 'spire' ? 0.4 : v.n.startsWith('rocks') && rk.crack ? 0.45 : 0;
  return rk.t25 = v;
}
const t25Z = (w, o) => o.t25z !== undefined && o.t25q === (w.h25 ? w.h25.craters.length : 0) ? o.t25z : (o.t25q = w.h25 ? w.h25.craters.length : 0, o.t25z = t25At(w, o.x, o.y)); // a standing thing sinks when the ground under it is dug away
function t25Rock(rk) {
  const w = G.world; if (!t25Ready(w)) return false; if (marks25Rock(rk)) return true; const v = t25Skin(w, rk), z = t25Z(w, rk);
  if (rk.b25 && brk25Rock(rk, v, z)) return true; // cracked (07u-break25)
  return t25Sprite(v.n, v.i, rk.x, rk.y, z, v.k, v25Fade(rk, rk.x, rk.y - z * T25R.K, rk.r, v.h), v.glow * (0.8 + 0.2 * Math.sin(G.t * 1.7 + rk.x)));
}

/* ---------- burnt trees and litter (no collision; places from sceneryDeco's own seeded scatter) ---------- */
function t25Deco(w) {
  if (w.t25d) return w.t25d;
  const trees = [], litter = [], flat = (x, y, r) => { const z = t25At(w, x, y); for (let k = 0; k < 6; k++) if (Math.abs(t25At(w, x + Math.cos(k * 1.05) * r, y + Math.sin(k * 1.05) * r) - z) > 5) return false; return true; };
  const kit = t25KitOf(w); if (kit.deco) return w.t25d = kit.deco(w, flat);
  for (const [k, q] of sceneryDeco(w).items.entries()) { const h = Math.floor(t25Hash(k * 7 + 3, w.level * 31 + 5) * 1000);
    if (h % 100 < 14 && flat(q.x, q.y, 14)) { const V = T25S['p25-tree'].v, i = h % V.length; trees.push({ x: q.x, y: q.y, i, k: 0.85 + (h % 7) * 0.05, r: V[i][2], h: V[i][3] }); }
    else if (flat(q.x, q.y, 10)) litter.push({ x: q.x, y: q.y, i: h % T25S['p25-litter'].v.length, k: 0.55 + (h % 11) * 0.06 }); }
  return w.t25d = { trees, litter };
}
function t25Tree(o) { const w = G.world, z = t25Z(w, o); if (o.brn && brk25Tree(o, z)) return; t25Sprite(o.n || 'p25-tree', o.i, o.x, o.y, z, o.k, v25Fade(o, o.x, o.y - z * T25R.K, o.r + 12, o.h * o.k), 0.3 + 0.1 * Math.sin(G.t * 2.3 + o.x), life25Sway(o)); }
function t25Queue(vis) { // draw(): what the old layers don't know about
  const w = G.world; if (!V25.on || !t25Ready(w)) return;
  for (const o of t25Deco(w).trees) if (vis(o.x, o.y, 90)) v25Put(t25Tree, o);
  for (const b of w.bones) if (vis(b.x, b.y, b.len)) v25Put(t25Bones, b);
  for (const m of w.maws) if (vis(m.x, m.y, m.r * 3)) for (const o of t25MawParts(m).tent) v25Put(t25Tentacle, o);
  const kit = t25KitOf(w); if (kit.queue) kit.queue(w, vis);
  brk25Queue(w, vis); // flying stones, falling trees (07u-break25)
  marks25Queue(); life25Queue(); // 07t-marks25, 07v-life25
}
/* ---------- sinkhole mouths and carcasses (looks only, neither has a collision) ----------
   The mouth lies on the ground and is drawn before everything that stands (t25Live), so nothing vanishes behind its throat; its
   tentacles stand in the depth queue. A tentacle is one sprite bent live: thin slices, each sheared a bit more than the one below. */
function t25MawParts(m) {
  if (m.t25p) return m.t25p; const h = Math.floor(t25Hash(Math.round(m.x), Math.round(m.y)) * 997), T = [];
  for (let k = 0; k < 5; k++) { const a = m.ph + k * 1.257 + ((h >> k) & 3) * 0.12, d = m.r * (1.5 + 0.12 * ((h >> (k + 2)) & 3)), i = (h + k * 5) % 6; // the ones in front stay short enough to see the mouth
    T.push({ x: m.x + Math.cos(a) * d, y: m.y + Math.sin(a) * d, i, k: (Math.sin(a) > 0.35 ? 0.62 : 0.95) + 0.05 * (k % 3), ph: m.ph * 3 + k * 1.9, r: 16, h: T25S[t25NestSheet(G.world, 'tentacle')].v[i][3] }); }
  return m.t25p = { i: h % T25S[t25NestSheet(G.world, 'maw')].v.length, k: m.r / 42, tent: T };
}
function t25Maw(m) { // t25Live: true when the standing mouth is drawn
  const w = G.world, nm = t25NestSheet(w, 'maw'); if (!pimg('t25/' + nm) || !pimg('t25/' + t25NestSheet(w, 'tentacle'))) return false; const P = t25MawParts(m), z = t25Z(w, m), p = 0.5 + 0.5 * Math.sin(G.t * 1.9 + m.ph);
  return t25Sprite(nm, P.i, m.x, m.y, z, P.k * (1 + 0.012 * p), 1, 0.1 + 0.16 * p);
}
const T25_BEND = 9;
function t25Bent(g, im, e, i, q, sw, S, v) { // draw cell i of a sheet (e = its size against the colour sheet) with the top swung sideways by sw
  const cw = S.c[0], ch = S.c[1], sx = (i % S.cols) * cw, sy = ((i / S.cols) | 0) * ch, foot = v[1], top = foot - 30, step = foot / T25_BEND, at = y => { const t = Math.max(0, (top - y) / top); return sw * t * t; };
  g.drawImage(im, sx * e, (sy + foot) * e, cw * e, (ch - foot) * e, -v[0] * q, 0, cw * q, (ch - foot) * q);
  for (let n = 0; n < T25_BEND; n++) { const y0 = n * step, a = at(y0), b = at(y0 + step), c = (b - a) / step; // x shift runs from a at the slice's top to b at its foot
    g.save(); g.transform(1, 0, c, 1, (a + (foot - y0) * c) * q, 0); g.drawImage(im, sx * e, (sy + y0) * e, cw * e, step * e, -v[0] * q, (y0 - foot) * q, cw * q, step * q + 0.25); g.restore(); }
}
const t25Sway = o => 34 * Math.sin(G.t * 1.15 + o.ph) + 13 * Math.sin(G.t * 2.7 + o.ph * 1.7); // px of the sheet
function t25Tentacle(o) {
  const w = G.world, nm = t25NestSheet(w, 'tentacle'), S = T25S[nm], im = pimg('t25/' + nm); if (!im) return; const v = S.v[o.i], z = t25Z(w, o), q = o.k / S.u, sw = t25Sway(o), a = v25Fade(o, o.x, o.y - z * T25R.K, o.r, o.h * o.k);
  ctx.save(); v25Up(ctx, o.x, o.y, z); if (a < 1) ctx.globalAlpha = a; t25Bent(ctx, im, 1, o.i, q, sw, S, v);
  const nh = lit25Ctx(ctx); if (nh) { const at = lit25Atlas(im, pimg('t25/' + nm + '-n'), pimg('t25/' + nm + '-h'), S.hz); if (at) { nh.globalAlpha = a; t25Bent(nh, at, at.width / im.width, o.i, q, sw, S, v); nh.globalAlpha = 1; } }
  ctx.restore();
}
function t25BoneSkin(b) { // eight carcasses, one per direction: the nearest to the angle the map gave it
  if (b.t25) return b.t25; const i = ((Math.round(b.rot / (Math.PI / 4)) % 8) + 8) % 8, k = b.len / 105, V = T25S[t25NestSheet(G.world, 'p25-bones')].v[i]; return b.t25 = { i, k, r: 34 * k, h: V[3] * k };
}
function t25Bones(b) { const w = G.world, s = t25BoneSkin(b), z = t25Z(w, b); t25Sprite(t25NestSheet(w, 'p25-bones'), s.i, b.x, b.y, z, s.k, Math.max(0.72, v25Fade(b, b.x, b.y - z * T25R.K, s.r, s.h)), 0); } // low and open: it never needs to fade far
/* small debris stamped upright into a finished tile (its frame is squashed later, so a sprite is stretched back) */
function t25Litter(w, g, k, x0, y0, SZ) {
  const K = T25R.K;
  g.imageSmoothingQuality = 'high';
  for (const o of t25Deco(w).litter) { if (o.x < x0 - 30 || o.x > x0 + SZ + 30) continue; const z = t25At(w, o.x, o.y), y = o.y - z * K; if (y < y0 - 40 || y > y0 + SZ + 40) continue;
    let hid = false; for (let d = 6; d < 120 && !hid; d += 6) hid = t25At(w, o.x, o.y + d) > z + d / K; if (hid) continue;
    const nm = o.n || 'p25-litter', im = pimg(t25Im(nm).c), S = T25S[nm]; if (!im) continue; const v = S.v[o.i], q = o.k / S.u, cw = S.c[0], ch = S.c[1];
    g.setTransform(k, 0, 0, k / V25.KY, (o.x - x0) * k, (y - y0) * k); g.drawImage(im, (o.i % S.cols) * cw, ((o.i / S.cols) | 0) * ch, cw, ch, -v[0] * q, -v[1] * q, cw * q, ch * q); }
  g.setTransform(1, 0, 0, 1, 0, 0);
}
/* ---------- the hive ---------- */
function t25NestParts(n) { // where its sprites stand and which cell each uses
  if (n.t25p) return n.t25p;
  const w = G.world, h = (o, m) => Math.floor(t25Hash(Math.round(o.x), Math.round(o.y)) * 997) % m, near = (x, y, r) => n.holes.some(o => d2(o.x, o.y, x, y) < r * r);
  const P = { holes: n.holes.map(o => ({ o, x: o.x, y: o.y, i: h(o, 6), d: h(o, 3) })), stalks: n.stalks.map(o => ({ o, x: o.x, y: o.y, i: h(o, 4), r: 20, h: 110 })), sacs: [], eggs: [] };
  for (const q of n.sacs || []) if (!near(q.x, q.y, 48)) P.sacs.push({ x: q.x, y: q.y, i: h(q, 4), k: 0.5 + q.s * 0.03, ph: q.ph });
  for (const e of n.eggs || []) for (let k = 0; k < 3; k++) { const a = e.rot + k * 2.1, x = n.x + e.x + Math.cos(a) * 13, y = n.y + e.y + Math.sin(a) * 13; if (!near(x, y, 44)) P.eggs.push({ x, y, i: h({ x, y }, 4), d: h({ x, y }, 2), k: 0.62 + 0.1 * k, ph: a }); }
  void w; return n.t25p = P;
}
function t25HoleDraw(q) { const w = G.world, h = q.o, z = t25Z(w, q), p = 0.6 + 0.4 * Math.sin(G.t * 2 + h.rot);
  if (h.dead) { t25Sprite(t25NestSheet(w, 'hole-dead'), q.d, q.x, q.y, z, 1, 1, 0); return; }
  t25Sprite(t25NestSheet(w, 'hole'), q.i, q.x, q.y, z, 1, 1, 0.25 + 0.4 * p);
  if (h.flash > 0) { h.flash -= 1 / 60; ctx.save(); v25Up(ctx, q.x, q.y, z + 30); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5; ctx.drawImage(lightSprite('255,240,210'), -46, -40, 92, 80); ctx.restore(); }
  if (h.hp < h.max) bar(q.x, q.y + v25Lift(z + T25S[t25NestSheet(w, 'hole')].v[q.i][3] + 10), 34, h.hp / h.max, '#d59cff');
}
function t25StalkDraw(q, n) { const w = G.world, z = t25Z(w, q), a = v25Fade(q, q.x, q.y - z * T25R.K, q.r, q.h); if (n.dead) t25Sprite(t25NestSheet(w, 'stalk-dead'), q.i % 2, q.x, q.y, z, 1, a, 0); else t25Sprite(t25NestSheet(w, 'stalk'), q.i, q.x, q.y, z, 1, a, 0.3 + 0.25 * Math.sin(G.t * 3 + q.o.ph)); }
function t25SacDraw(q) { const w = G.world, p = Math.sin(G.t * 2.4 + q.ph); t25Sprite(t25NestSheet(w, 'sac'), q.i, q.x, q.y, t25Z(G.world, q), q.k * (1 + p * 0.03), 1, 0.35 + 0.2 * p); }
function t25EggDraw(q, n) { const w = G.world; if (n.dead) t25Sprite(t25NestSheet(w, 'egg-dead'), q.d, q.x, q.y, t25Z(G.world, q), q.k, 1, 0); else t25Sprite(t25NestSheet(w, 'egg'), q.i, q.x, q.y, t25Z(G.world, q), q.k, 1, 0.2 + 0.15 * Math.sin(G.t * 1.8 + q.ph)); }
function t25Nest(n) { // drawNest: true when the 2.5D hive has it
  const w = G.world; if (!t25Ready(w) || !pimg(t25Im(t25NestSheet(w, 'hole')).c)) return false; const P = t25NestParts(n);
  if (n.t25dead !== !!n.dead) { if (n.t25dead !== undefined) gtStaleAll(); n.t25dead = !!n.dead; } // the floor dries out
  for (const q of P.holes) v25Put(t25HoleDraw, q); for (const q of P.stalks) v25Put(t25StalkDraw, q, n);
  if (!n.dead) for (const q of P.sacs) v25Put(t25SacDraw, q); for (const q of P.eggs) v25Put(t25EggDraw, q, n);
  return true;
}
/* ---------- shadows (t25Decals) ---------- */
function t25Shadows(w, g, near) {
  for (const n of w.nests) { if (n.fab || n.spire || !near(n.x, n.y, n.creepR + 90)) continue; const P = t25NestParts(n);
    for (const q of P.holes) t25ShadowOf(g, t25NestSheet(w, 'hole'), q.i, q.x, q.y, 1, 0.85); for (const q of P.stalks) t25ShadowOf(g, t25NestSheet(w, 'stalk'), q.i, q.x, q.y, 1, 0.8);
    for (const q of P.sacs) t25ShadowOf(g, t25NestSheet(w, 'sac'), q.i, q.x, q.y, q.k, 0.8); for (const q of P.eggs) t25ShadowOf(g, t25NestSheet(w, 'egg'), q.i, q.x, q.y, q.k, 0.8); }
  marks25Shadows(w, g, near); // 07t-marks25
  for (const rk of w.rocks) if (near(rk.x, rk.y, rk.r * 6) && !marks25Rock(rk) && !brk25Shade(g, rk)) { const v = t25Skin(w, rk); t25ShadowOf(g, v.n, v.i, rk.x, rk.y, v.k, 0.88); }
  for (const m of w.maws) if (near(m.x, m.y, m.r * 5)) { const P = t25MawParts(m); t25ShadowOf(g, t25NestSheet(w, 'maw'), P.i, m.x, m.y, P.k, 0.8); for (const o of P.tent) t25ShadowOf(g, t25NestSheet(w, 'tentacle'), o.i, o.x, o.y, o.k, 0.6); }
  for (const b of w.bones) if (near(b.x, b.y, b.len * 1.3)) { const s = t25BoneSkin(b); t25ShadowOf(g, t25NestSheet(w, 'p25-bones'), s.i, b.x, b.y, s.k, 0.8); }
  const D = t25Deco(w); for (const o of D.trees) if (near(o.x, o.y, 170)) t25ShadowOf(g, o.n || 'p25-tree', o.i, o.x, o.y, o.k, 0.75);
  for (const o of D.litter) if (near(o.x, o.y, 40)) t25ShadowOf(g, o.n || 'p25-litter', o.i, o.x, o.y, o.k, 0.8);
}
/* ---------- light (renderLighting, in place of the flat rock, nest, crack and pool lights). L(x, y, r, rgb, a) lights the scene; gg = glow map ---------- */
function t25Lights(L0, gg, w, vis) {
  const nk = 0.2 + 0.8 * DN.dark, L = (x, y, r, c, a) => L0(x, y, r, c, a * nk); // by day the light map is near white: a strong warm light would clip to a green cast
  const t = G.t, K = T25R.K, up = (o, z) => o.y - (t25Z(w, o) + z) * K;
  t25Glow(gg); liq25Lights(L, w, vis); gg.save(); gg.globalCompositeOperation = 'lighter';
  const kit = t25KitOf(w), NL = kit.nest && kit.nest.light, RL = kit.rockLight || '255,110,40';
  if (kit.lights) kit.lights(L, gg, w, vis, up);
  else for (const c of w.cracks) if (vis(c.x, c.y, c.r + 60)) { const p = 0.2 + 0.05 * Math.sin(t * 2 + c.ph); for (const l of c.lines) for (let k = 2; k < l.length; k += 2) L((l[k] + l[k - 2]) / 2, (l[k + 1] + l[k - 1]) / 2 - t25At(w, l[k], l[k + 1]) * K, 85, '255,120,45', p); }
  if (!kit.lights) for (const o of w.pools) if (vis(o.x, o.y, o.r * 3)) L(o.x, up(o, 0), o.r * 3.2, '255,120,45', 0.4);
  for (const m of w.maws) if (vis(m.x, m.y, m.r * 3)) { const p = 0.5 + 0.5 * Math.sin(t * 1.9 + m.ph), P = t25MawParts(m); t25GlowSprite(gg, t25NestSheet(w, 'maw'), P.i, m.x, m.y, t25Z(w, m), P.k, 0.28 + 0.25 * p); L(m.x, up(m, 0), m.r * 3, '255,50,60', 0.25 + 0.15 * p); }
  for (const rk of w.rocks) { if (!vis(rk.x, rk.y, rk.r * 1.2) || marks25Rock(rk)) continue; const v = t25Skin(w, rk); if (!v.glow) continue; const f = 0.75 + 0.25 * Math.sin(t * 1.7 + rk.x);
    t25GlowSprite(gg, v.n, v.i, rk.x, rk.y, t25Z(w, rk), v.k, 0.6 * f); L(rk.x, up(rk, 8), rk.r * 2, RL, 0.14 * f); }
  marks25Glow(L, gg); // 07t-marks25
  for (const o of t25Deco(w).trees) if (vis(o.x, o.y, 60)) t25GlowSprite(gg, o.n || 'p25-tree', o.i, o.x, o.y, t25Z(w, o), o.k, 0.5);
  for (const n of w.nests) { if (n.fab || n.spire || n.dead || !vis(n.x, n.y, 340)) continue; const P = t25NestParts(n);
    for (const q of P.holes) if (!q.o.dead) { const p = 0.6 + 0.4 * Math.sin(t * 2 + q.o.rot); t25GlowSprite(gg, t25NestSheet(w, 'hole'), q.i, q.x, q.y, t25Z(w, q), 1, 0.7 * p); L(q.x, up(q, 40), 90, NL || '255,150,50', 0.35 * p); }
    for (const q of P.stalks) { const p = 0.6 + 0.4 * Math.sin(t * 3 + q.o.ph); t25GlowSprite(gg, t25NestSheet(w, 'stalk'), q.i, q.x, q.y, t25Z(w, q), 1, 0.7 * p); L(q.x, up(q, 60), 110, NL || '255,160,60', 0.35 * p); }
    for (const q of P.sacs) t25GlowSprite(gg, t25NestSheet(w, 'sac'), q.i, q.x, q.y, t25Z(w, q), q.k, 0.4 + 0.25 * Math.sin(t * 2.4 + q.ph)); }
  brk25Lights(L, gg, w, vis); // burning trees, embers, lava drops (07u-break25)
  gg.restore();
}
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'scenery25', files: (b, w) => V25.on && T25_KITS[b] ? t25SceneFiles(T25_KITS[b], w) : [] });
