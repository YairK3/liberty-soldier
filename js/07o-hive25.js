/* The hive planet in 2.5D (docs/aaa/terrain25.md, "The hive kit"): red earth and cracked clay with sandstone cliffs, mossy hollows with
   ferns, trees and giant fungi, acid pools, still water with reeds, mud, sulphur cracks and lumps of amber. A kit of 07o-terrain25 (hooks are listed there).
   Art: tools/bake/hive25_mats.py, hiverock25.js, hiveflora25.js, hivenest25.js.

   Everything here is looks. The layout comes from the world the game already made (tufts, resin, clumps, water, mud, pools) and
   from sceneryDeco's scatter; groves are places picked by a random row of their own, so no seed shifts. Plants never collide. */
/* T25S: written by tools/bake/t25-table.mjs */
Object.assign(T25S, {
  'hv-bones': { c: [560,456], cols: 4, u: 5, hz: 60, g: 0, s: [420,392, 2.5, 175, 217], v: [[278, 250.2, 50, 39.4], [278, 249, 50, 32.6], [278, 249.8, 50, 33.4], [278, 249.8, 50, 37.5], [278, 249.7, 50, 34.9], [278, 250.8, 50, 35.6], [278, 249.4, 50, 30.1], [278, 249.1, 50, 38.6]] },
  'hv-cover': { c: [296,224], cols: 4, u: 5, hz: 40, g: 0, s: [192,138, 3, 90, 72], v: [[148, 124, 22, 8.9, 0], [148, 124, 22, 8.6, 0], [148, 124, 22, 8.6, 0], [148, 124, 22, 8.7, 0], [148, 124, 22, 3.4, 0], [148, 124, 22, 3.4, 0], [148, 124, 22, 3.3, 0], [148, 124, 22, 8.2, 0], [148, 124, 22, 8.2, 0], [148, 124, 22, 8.4, 0], [148, 124, 22, 9.5, 0], [148, 124, 22, 8.9, 0]] },
  'hv-egg': { c: [256,288], cols: 4, u: 6, hz: 40, g: 1, s: [180,150, 3, 66, 84], v: [[128, 188, 16, 28], [128, 188, 15, 27], [128, 188, 18, 28], [128, 188, 15, 27]] },
  'hv-fungus': { c: [384,400], cols: 4, u: 5, hz: 90, g: 1, s: [288,216, 2, 96, 128], v: [[192, 272, 12, 45.5], [192, 272, 14.3, 58.6], [192, 272, 9.8, 28.6], [192, 272, 12.9, 56.2], [192, 272, 10.6, 37.1], [192, 272, 7.5, 22], [192, 272, 15.2, 60.7], [192, 272, 10.2, 47.1]] },
  'hv-grass': { c: [312,264], cols: 4, u: 6, hz: 40, g: 0, s: [192,144, 3, 72, 84], v: [[156, 190, 11, 21.8, 0], [156, 190, 8.8, 20.8, 0], [156, 190, 12.6, 27.2, 0], [156, 190, 10.4, 20.2, 0], [156, 190, 7.2, 11.1, 0], [156, 190, 13.8, 31.5, 0], [156, 190, 11.6, 21.1, 0], [156, 190, 7.7, 11.3, 0], [156, 190, 9.9, 21.6, 0], [156, 190, 6.1, 15.3, 0], [156, 190, 13.2, 27.1, 0], [156, 190, 9.3, 17.2, 0]] },
  'hv-hole': { c: [480,512], cols: 3, u: 4, hz: 60, g: 1, s: [320,272, 2, 128, 144], v: [[240, 296, 36, 52], [240, 296, 35, 60], [240, 296, 38, 45], [240, 296, 38, 51], [240, 296, 34, 48], [240, 296, 36, 62]] },
  'hv-litter': { c: [224,240], cols: 4, u: 80, hz: 2, g: 0, s: [224,192, 60, 86, 100], v: [[112, 144, 1, 0.4, 0], [112, 144, 1, 0.3, 0], [112, 144, 1, 0.6, 0], [112, 144, 1, 0.6, 0], [112, 144, 1, 0.3, 0], [112, 144, 1, 0.5, 0], [112, 144, 1, 0.6, 0], [112, 144, 1, 0.6, 0], [112, 144, 1, 0.4, 0], [112, 144, 1, 0.5, 0], [112, 144, 1, 0.6, 0], [112, 144, 1, 0.4, 0], [112, 144, 1, 0.3, 0], [112, 144, 1, 0.4, 0], [112, 144, 1, 0.4, 0], [112, 144, 1, 0.5, 0]] },
  'hv-plant': { c: [432,400], cols: 4, u: 5, hz: 90, g: 0, s: [272,208, 2, 96, 120], v: [[216, 272, 13, 29.2, 0], [216, 272, 13, 17.4, 0], [216, 272, 13, 32.7, 0], [216, 272, 13, 18.2, 0], [216, 272, 13, 22.1, 0], [216, 272, 12, 34.8, 0], [216, 272, 12, 41.7, 0], [216, 272, 12, 52.8, 0], [216, 272, 12, 39.4, 0], [216, 272, 13, 46.2, 0], [216, 272, 13, 38.1, 0], [216, 272, 13, 56, 0]] },
  'hv-resin': { c: [320,300], cols: 3, u: 5, hz: 40, g: 1, s: [240,204, 3, 90, 108], v: [[160, 196, 17, 19], [160, 196, 16, 21], [160, 196, 19, 18], [160, 196, 17, 20], [160, 196, 17, 26], [160, 196, 19, 18]] },
  'hv-rocks-l': { c: [1024,1152], cols: 4, u: 400, hz: 2, g: 0, s: [512,416, 128, 186, 226], v: [[512, 692, 1, 1, 0], [512, 692, 1, 1.2, 0], [512, 692, 1, 1, 0], [512, 692, 1, 1.1, 0], [512, 692, 1, 1.3, 0], [512, 692, 1, 0.9, 0], [512, 692, 1, 0.7, 0], [512, 692, 1, 1.2, 0]] },
  'hv-rocks': { c: [512,576], cols: 4, u: 200, hz: 2, g: 0, s: [256,208, 64, 93, 113], v: [[256, 346, 1, 1, 0], [256, 346, 1, 1.4, 0], [256, 346, 1, 1.1, 0], [256, 346, 1, 1.2, 0], [256, 346, 1, 1.1, 0], [256, 346, 1, 1.2, 0], [256, 346, 1, 1.3, 0], [256, 346, 1, 0.8, 0], [256, 346, 1, 1.2, 0], [256, 346, 1, 0.9, 0], [256, 346, 1, 1.1, 0], [256, 346, 1, 1.3, 0], [256, 346, 1, 1.1, 0], [256, 346, 1, 1.4, 0], [256, 346, 1, 0.9, 0], [256, 346, 1, 1, 0]] },
  'hv-sac': { c: [320,344], cols: 4, u: 6, hz: 40, g: 1, s: [216,180, 3, 84, 96], v: [[160, 200, 21, 23], [160, 200, 21, 20], [160, 200, 24, 23], [160, 200, 22, 20]] },
  'hv-spire': { c: [720,800], cols: 4, u: 4, hz: 200, g: 1, s: [492,288, 1.5, 132, 192], v: [[360, 584, 52, 172], [360, 584, 47, 149], [360, 584, 61, 143], [360, 584, 53, 150]] },
  'hv-stalk': { c: [400,560], cols: 4, u: 4, hz: 150, g: 1, s: [384,224, 2, 80, 144], v: [[200, 456, 23, 104], [200, 456, 27, 126], [200, 456, 26, 98], [200, 456, 23, 114]] },
  'hv-tree': { c: [648,592], cols: 4, u: 4, hz: 170, g: 0, s: [390,264, 1.5, 135, 180], v: [[324, 456, 12.8, 133.5, 0], [324, 456, 15, 105.4, 0], [324, 456, 10.5, 154.4, 0], [324, 456, 16.5, 76.1, 0], [324, 456, 12, 116.8, 0], [324, 456, 13.5, 96.7, 0], [324, 456, 11.3, 139, 0], [324, 456, 30, 57, 0]] },
});
/* end T25S */

/* The broad noise of the ground shader (hash, vn, fb of 07o-terrain25) in JS, so plants know what they stand on. fine and middle noise are left out */
const hv25Hash = (x, y) => { let h = Math.imul(x + 32768, 374761393) + Math.imul(y + 32768, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) & 0xffffff) / 16777215; };
function hv25Vn(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), a = hv25Hash(i, j), b = hv25Hash(i + 1, j), c = hv25Hash(i, j + 1), d = hv25Hash(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function hv25Fb(X, Y) { let v = 0; const w1 = hv25Vn(X * 1.3 + 71, Y * 1.3 + 71), w2 = hv25Vn(X * 1.3 + 13, Y * 1.3 + 13); let x = 0.8 * X - 0.6 * Y + (w1 - 0.5) * 0.9, y = 0.6 * X + 0.8 * Y + (w2 - 0.5) * 0.9; const turn = (k, o) => { const a = (0.8 * x - 0.6 * y) * k + o, b = (0.6 * x + 0.8 * y) * k + o; x = a; y = b; };
  v = hv25Vn(x, y) * 0.5; turn(2.03, 17); v += hv25Vn(x, y) * 0.27; turn(2.02, 5); v += hv25Vn(x, y) * 0.15; turn(2.02, 31); return v + hv25Vn(x, y) * 0.08; }
const hv25On = (x, y) => { const b = hv25Fb(x / 800 + 33, y / 800 + 33); return b > 0.57 ? 'slab' : hv25Fb(x / 640 + 171, y / 640 + 171) > 0.585 ? 'green' : b < 0.4 ? 'clay' : 'dust'; }; // same numbers as big and grn in the glsl

/* ---------- where things grow ---------- */
function hv25Grow(w) { // { groves, plants (sway, drawn by hv25Plant), trees, litter }; built once per world
  if (w.hv25) return w.hv25;
  const r = mulberry32(((w.level | 0) * 48271) ^ 0x3a7e11), H = w.hv25 = { groves: [], plants: [], trees: [], litter: [] }, water = (w.terr || []).filter(t => t.k === 'water'), wet = (w.terr || []).filter(t => t.k !== 'snow');
  const keep = [[w.start.x, w.start.y, 110], [w.extract.x, w.extract.y, 200]]; for (const t of w.terminals.concat(w.sabotage ? w.sabotage.nodes : [])) keep.push([t.x, t.y, 120]); for (const g of w.gates || []) keep.push([g.x, g.y, 96]); for (const n of w.nests) keep.push([n.x, n.y, n.creepR * 0.95]);
  for (const o of [...w.pools, ...w.maws]) keep.push([o.x, o.y, o.r * 1.35 + 8]); for (const o of w.caches || []) keep.push([o.x, o.y, 40]); for (const o of w.props || []) keep.push([o.x, o.y, 56]); for (const o of w.pois || []) keep.push([o.x, o.y, 150]); for (const o of w.outposts || []) keep.push([o.x, o.y, 250]);
  for (const q of mxKeep(w)) keep.push([q[0], q[1], q[2] + 20]); // 06f
  for (const k of ['gen', 'den', 'post', 'roost', 'heart', 'tower', 'clutch', 'camp']) if (w[k] && w[k].x) keep.push([w[k].x, w[k].y, 130]); if (w.evac) for (const o of [w.evac, w.evac.pad]) if (o) keep.push([o.x, o.y, 170]);
  const clear = (x, y, m) => x > 30 && y > 30 && x < w.W - 30 && y < w.H - 30 && !keep.some(q => d2(x, y, q[0], q[1]) < (q[2] + m) ** 2) && !w.rocks.some(k => d2(x, y, k.x, k.y) < (k.r * 1.12 + m) ** 2), dry = (x, y) => !wet.some(t => inPatch(t, x, y));
  const level = (x, y, m) => { const z = t25At(w, x, y); for (let k = 0; k < 6; k++) if (Math.abs(t25At(w, x + Math.cos(k * 1.05) * m, y + Math.sin(k * 1.05) * m) - z) > 5) return false; return true; };
  const put = (list, n, i, x, y, k, m) => { if (!clear(x, y, m) || !level(x, y, Math.min(m, 14))) return null; const V = T25S[n].v[i], o = { n, i, x, y, k, r: V[2] * k, h: V[3], ph: r() * TAU, sw: 0 }; list.push(o); return o; }, R = (a, b) => a + (b - a) * r(), one = a => a[(r() * a.length) | 0];
  const grass = (x, y, k) => { if (dry(x, y)) put(H.litter, 'hv-grass', (r() * 12) | 0, x, y, k, 5); };
  const mat = (a, b, x, y, k) => { if (dry(x, y)) put(H.litter, 'hv-cover', a + ((r() * (b - a)) | 0), x, y, k, 12); }; // mats of low plants: 0-3 moss, 4-6 creepers, 7-9 flowers, 10-11 straw
  // groves: moss underfoot, a tree or two, ferns, toadstools; half of them by the water
  for (let t = 0; H.groves.length < 24 && t < 400; t++) { const q = water.length && t % 2 ? one(water) : null, a = r() * TAU, x = q ? q.x + Math.cos(a) * q.R * 1.25 : r() * w.W, y = q ? q.y + Math.sin(a) * q.R * 1.25 : r() * w.H, s = R(110, 210);
    if (!clear(x, y, 10) || H.groves.some(g => d2(g.x, g.y, x, y) < (g.s + s) ** 2 * 0.7)) continue; H.groves.push({ x, y, s }); const kind = r(), at = f => { const b = r() * TAU, d = Math.pow(r(), 0.6) * s * f; return [x + Math.cos(b) * d, y + Math.sin(b) * d]; };
    for (let i = 0, n = 1 + (r() * 2.6 | 0); i < n; i++) { const p = at(0.8); if (dry(...p)) put(H.trees, 'hv-tree', kind < 0.4 ? one([0, 1, 2, 3, 7]) : kind < 0.7 ? one([4, 6, 0, 7]) : one([5, 5, 1, 3]), ...p, R(0.8, 1.12), 26); }
    if (kind > 0.35) for (let i = 0, n = 2 + (r() * 3 | 0), c = (r() * 4) | 0; i < n; i++) { const p = at(0.8); if (dry(...p)) put(H.trees, 'hv-fungus', (c + 4 * (r() * 2 | 0)) % 8, ...p, R(0.55, 1.05), 18); }
    for (let i = 0; i < s / 17; i++) { const p = at(1); if (dry(...p)) put(H.plants, 'hv-plant', r() < 0.62 ? (r() * 5) | 0 : 5 + ((r() * 4) | 0), ...p, R(0.6, 1.05), 12); }
    for (let i = 0; i < s / 2.6; i++) grass(...at(1.15), R(0.45, 0.8));
    for (let i = 0; i < s / 12; i++) mat(0, 4, ...at(1.1), R(0.6, 1)); for (let i = 0; i < 3; i++) mat(4, 7, ...at(1.2), R(0.75, 1)); const fl = 7 + ((r() * 3) | 0), c = at(0.75); for (let i = 0, n = 3 + (r() * 4 | 0); i < n; i++) mat(fl, fl + 1, c[0] + R(-42, 42), c[1] + R(-34, 34), R(0.6, 0.95)); }
  // the grass the map already has marks where groups may stand: thick stands of dry grass in the dust, moss, creepers and flowers in the green, next to nothing on clay and rock
  for (const g of w.deco.tufts) { const on = hv25On(g.x, g.y), h = r(); if (h > { green: 0.85, dust: 0.42, slab: 0.16, clay: 0.14 }[on]) continue; const round = d => { const a = r() * TAU, e = Math.sqrt(r()) * d; return [g.x + Math.cos(a) * e, g.y + Math.sin(a) * e * 0.8]; };
    if (on === 'green') { const f = r(); for (let i = 0; i < 3; i++) mat(0, 4, ...round(46), R(0.6, 1)); if (f < 0.3) mat(4, 7, ...round(40), R(0.8, 1)); else if (f < 0.55) { const k = 7 + ((r() * 3) | 0); for (let i = 0; i < 4; i++) mat(k, k + 1, ...round(50), R(0.6, 0.95)); } for (let i = 0; i < 4; i++) grass(...round(44), R(0.4, 0.75)); if (h < 0.35) { const q = round(20); if (dry(...q)) put(H.plants, 'hv-plant', (r() * 9) | 0, ...q, R(0.55, 0.85), 10); } }
    else if (on === 'dust') { const n = 2 + (r() * 3 | 0); for (let i = 0; i < n; i++) { const q = round(16 + n * 9); mat(10, 12, ...q, R(0.6, 1)); if (dry(...q)) put(H.plants, 'hv-grass', r() < 0.6 ? [3, 6, 8, 1][(r() * 4) | 0] : (r() * 12) | 0, q[0] + R(-6, 6), q[1] + R(-5, 5), R(0.6, 1.15), 7); } for (let i = 0; i < n * 3; i++) grass(...round(30 + n * 10), R(0.35, 0.7)); }
    else { const o = dry(g.x, g.y) && put(H.plants, 'hv-grass', (r() * 12) | 0, g.x, g.y, 0.7 + g.s * 0.03, 7); if (o) for (let i = 0; i < 3; i++) grass(...round(26), R(0.35, 0.6)); } }
  for (const g of w.deco.resin) put(H.trees, 'hv-resin', (r() * 6) | 0, g.x, g.y, g.R / 14, 6);
  for (const c of w.deco.clumps) if (dry(c.x, c.y)) put(H.plants, r() < 0.5 ? 'hv-plant' : 'hv-grass', (r() * 9) | 0, c.x, c.y, R(0.55, 0.85), 10);
  for (const [k, q] of sceneryDeco(w).items.entries()) if (dry(q.x, q.y)) { if (k % 11 === 0) put(H.trees, 'hv-tree', one([0, 1, 2, 3, 7]), q.x, q.y, R(0.75, 1.05), 26); else put(H.litter, 'hv-litter', (r() * 16) | 0, q.x, q.y, R(0.5, 1.05), 6); }
  for (const t of water) for (let i = 0; i < t.R / 6; i++) { const a = r() < 0.7 ? t.s % 6 + R(-0.9, 0.9) + (r() < 0.5 ? 2.6 : 0) : r() * TAU, f = ((a / TAU + 9) % 1) * t.edge.length, j = f | 0, e = t.R * lerp(t.edge[j], t.edge[(j + 1) % t.edge.length], f - j) * R(0.8, 0.98), x = t.x + Math.cos(a) * e, y = t.y + Math.sin(a) * e; put(H.plants, 'hv-plant', 9 + ((r() * 3) | 0), x, y, R(0.55, 0.95), 4); } // reeds stand in two or three beds along the shore
  return H;
}

/* ---------- plants: they lean in the wind and away from whoever walks through ---------- */
function hv25Lean(o) {
  if (life25On()) return life25Lean(o); // travelling gusts, and enemies and vehicles push too (07v-life25)
  const p = G.player, g = WX.gust || 0; let s = (0.035 + 0.05 * g) * Math.sin(G.t * (1.3 + 1.6 * g) + o.ph + o.x * 0.012) + 0.014 * Math.sin(G.t * 3.1 + o.ph * 3) + 0.12 * g * Math.cos(WX.ang || 0), to = 0;
  if (p && !p.dead) { const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy), R = 15 + o.r; if (d < R && !(p.z > 12)) to = (dx < 0 ? -1 : 1) * 0.55 * (1 - d / R); }
  o.sw += (to - o.sw) * 0.14; return -(s + o.sw);
}
function hv25Plant(o) { const w = G.world, z = t25Z(w, o), tall = o.h * o.k > 34; t25Sprite(o.n, o.i, o.x, o.y, z, o.k, tall ? v25Fade(o, o.x, o.y - z * T25R.K, o.r, o.h * o.k) : 1, 0, hv25Lean(o)); }

/* ---------- live surfaces: a slow sheen on water, bubbles in the acid ---------- */
function hv25Live(w, vis) {
  if (!fxOn() || liq25On()) return; const K = T25R.K, t = G.t, day = 1 - DN.dark;
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const q of w.terr || []) { if (q.k !== 'water' || !vis(q.x, q.y, q.R)) continue; const z = t25Z(w, q) * K, sp = lightSprite('150,180,190');
    for (let i = 0; i < 16; i++) { const u = t * (0.02 + 0.012 * (i % 3)) + i * 0.618, f = u % 1, a = i * 2.399 + Math.floor(u) * 1.7 + q.s % 7, d = Math.sqrt((i + 0.5) / 16) * q.R * 0.66, x = q.x + Math.cos(a) * d + (f - 0.5) * 30, y = q.y + Math.sin(a) * d * 0.95 - z, l = 26 + (i % 4) * 9; ctx.globalAlpha = Math.sin(f * Math.PI) * (0.05 + 0.13 * day); ctx.drawImage(sp, x - l, y - 2.2, l * 2, 4.4); } }
  for (const q of w.pools) { if (!vis(q.x, q.y, q.r * 1.3)) continue; const z = t25Z(w, q) * K, sp = lightSprite('255,214,110');
    for (let i = 0; i < 9; i++) { const u = t * (0.45 + 0.13 * (i % 4)) + i * 0.37 + q.x, f = u % 1, n = Math.floor(u) * 9 + i, a = t25Hash(n, i) * TAU, d = Math.sqrt(t25Hash(i, n)) * q.r * 0.68, x = q.x + Math.cos(a) * d, y = q.y + Math.sin(a) * d - z, R = (1.2 + 3.4 * f) * (0.6 + t25Hash(n, 7));
      if (f < 0.86) { ctx.globalAlpha = 0.5 * f; ctx.drawImage(sp, x - R, y - R * 0.9, R * 2, R * 1.8); } else { ctx.globalAlpha = (1 - f) * 4; ctx.strokeStyle = 'rgb(255,226,140)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.ellipse(x, y, R * 1.7, R * 1.4, 0, 0, TAU); ctx.stroke(); } } }
  ctx.restore();
}
/* night: fireflies over the groves (glow map and light come from hv25Lights) */
function hv25Fly(g, i, t) { const a = i * 2.399 + g.x, d = Math.sqrt((i + 0.5) / 9) * g.s * 0.9; return [g.x + Math.cos(a) * d + Math.sin(t * 0.5 + i) * 22, g.y + Math.sin(a) * d + Math.cos(t * 0.37 + i * 2) * 18, 16 + 12 * Math.sin(t * 0.7 + i * 1.3), Math.max(0, Math.sin(t * 1.1 + i * 2.1))]; }
function hv25FlyDraw(o) { const s = lightSprite('190,255,110'), r = 5; ctx.save(); v25Up(ctx, o.x, o.y, o.z); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = o.a; ctx.drawImage(s, -r, -r, r * 2, r * 2); ctx.drawImage(s, -1.4, -1.4, 2.8, 2.8); ctx.restore(); }

T25_KITS.hive = {
  mats: ['hv-soil', 'hv-clay', 'hv-damp', 'hv-gravel', 'hv-wall', 'hv-dirt', 'hv-moss', 'hv-slab'], plateaus: 4, trenches: 3, rockLight: '120,255,60', emK: 0.7,
  sheets: ['hv-cover', 'egg-dead', 'hole-dead', 'stalk-dead', 'maw', 'tentacle', 'hv-bones', 'hv-egg', 'hv-fungus', 'hv-grass', 'hv-hole', 'hv-litter', 'hv-plant', 'hv-resin', 'hv-rocks', 'hv-rocks-l', 'hv-sac', 'hv-spire', 'hv-stalk', 'hv-tree'],
  heat: 't25/hv-dust', // the swell of the dust plains (tools/bake/cold25_mats.py)
  lit: { sun: [1, 0.92, 0.78], sunK: 2.25, sky: [0.52, 0.64, 0.92], skyK: 0.42, bounce: [0.58, 0.40, 0.28], bounceK: 0.26 },
  masks(w, m, near) { // r acid, g stones round rocks (to 0.35) and cracks (open above 0.78), b mud
    for (const p of w.pools) if (near(p.x, p.y, p.r * 1.7)) for (let i = 0; i < 12; i++) { smoothBlob(m, p.x, p.y, p.r * (1.5 - i * 0.075), p.edge); m.fillStyle = 'rgba(255,0,0,.085)'; m.fill(); }
    for (const t of w.terr || []) if (t.k === 'mud' && near(t.x, t.y, t.R * 1.9)) for (let i = 0; i < 10; i++) { smoothBlob(m, t.x, t.y, t.R * (1.2 - i * 0.05), t.edge); m.fillStyle = 'rgba(0,0,255,.1)'; m.fill(); }
    for (const k of w.rocks) if (near(k.x, k.y, k.r * 1.8)) { const q = m.createRadialGradient(k.x, k.y, k.r * 0.8, k.x, k.y, k.r * 1.7); q.addColorStop(0, 'rgba(0,255,0,.35)'); q.addColorStop(0.4, 'rgba(0,255,0,.2)'); q.addColorStop(1, 'rgba(0,255,0,0)'); m.fillStyle = q; m.fillRect(k.x - k.r * 1.8, k.y - k.r * 1.8, k.r * 3.6, k.r * 3.6); }
    for (const cr of w.cracks) { if (!near(cr.x, cr.y, cr.r + 40)) continue; const Q = gkCrackShape(cr);
      for (const [wd, a] of [[40, 0.09], [27, 0.12], [16, 0.14]]) { m.strokeStyle = 'rgba(0,255,0,' + a + ')'; m.lineWidth = wd; m.beginPath(); for (const q of Q) { m.moveTo(q.l[0], q.l[1]); for (let k = 2; k < q.l.length; k += 2) m.lineTo(q.l[k], q.l[k + 1]); } m.stroke(); }
      for (const [sc, a] of [[2.6, 0.3], [2.0, 0.35], [1.4, 0.3]]) { m.fillStyle = 'rgba(0,255,0,' + a + ')'; m.beginPath(); for (const q of Q) gkCrackPoly(m, q, sc, 0, 0); m.fill(); } }
  },
  masks2(w, m, near) { // r water, g moss, b shadows (cold25Shadows)
    for (const t of w.terr || []) if (t.k === 'water' && near(t.x, t.y, t.R * 1.9)) for (let i = 0; i < 14; i++) { smoothBlob(m, t.x, t.y, t.R * (1.3 - i * 0.052), t.edge); m.fillStyle = 'rgba(255,0,0,.072)'; m.fill(); }
    const spot = (x, y, R, a) => { if (!near(x, y, R)) return; const q = m.createRadialGradient(x, y, R * 0.2, x, y, R); q.addColorStop(0, 'rgba(0,255,0,' + a + ')'); q.addColorStop(1, 'rgba(0,255,0,0)'); m.fillStyle = q; m.fillRect(x - R, y - R, R * 2, R * 2); };
    for (const g of hv25Grow(w).groves) spot(g.x, g.y, g.s * 1.35, 0.8); for (const o of w.hv25.plants) if (o.n === 'hv-plant') spot(o.x, o.y, 40, 0.35);
  },
  decals(w, g, near) { // roots creep out of the nests into the soil around them, under the floor that is already drawn
    const im = t25Floor(); if (!im) return; g.save(); g.globalCompositeOperation = 'destination-over';
    for (const n of w.nests) if (!n.fab && !n.spire && near(n.x, n.y, n.creepR * 1.9)) { const S = n.creepR * 3.7; g.save(); g.translate(n.x, n.y); g.rotate(1 + (n.x % 5)); g.globalAlpha = 0.42; g.drawImage(im, -S / 2, -S / 2, S, S); g.restore();
      const q = g.createRadialGradient(n.x, n.y, n.creepR * 0.5, n.x, n.y, n.creepR * 1.85); q.addColorStop(0, 'rgba(70,44,30,.8)'); q.addColorStop(0.6, 'rgba(72,46,30,.5)'); q.addColorStop(1, 'rgba(74,48,30,0)'); g.fillStyle = q; g.fillRect(n.x - S / 2, n.y - S / 2, S, S); }
    g.restore();
  },
  emits: (w, near) => w.cracks.some(c => near(c.x, c.y, c.r + 10)) || w.pools.some(p => near(p.x, p.y, p.r * 1.5)),
  shadows(w, g, near) { for (const o of hv25Grow(w).plants) if (near(o.x, o.y, 60)) t25ShadowOf(g, o.n, o.i, o.x, o.y, o.k, 0.7); cold25Shadows(w, g); },
  skin(w, rk, pick) { const s = rk.seed >>> 0, d = (s >>> 7) % 100, hive = w.nests.some(n => !n.fab && !n.spire && d2(n.x, n.y, rk.x, rk.y) < (n.creepR * 1.3) ** 2);
    if (hive && d < 55 && rk.r >= 24 && rk.r < 62) { const v = pick('hv-spire', 1.05); v.glow = 0.4; return v; }
    const L = rk.r >= 42 ? 'hv-rocks-l' : 'hv-rocks', i = s % T25S[L].v.length; return { n: L, i, k: rk.r, h: T25S[L].v[i][3] * rk.r, glow: 0 }; },
  deco: w => hv25Grow(w),
  queue(w, vis) { for (const o of hv25Grow(w).plants) if (vis(o.x, o.y, 40)) v25Put(hv25Plant, o);
    if (DN.dark > 0.15 && fxOn()) for (const g of w.hv25.groves) if (vis(g.x, g.y, g.s)) { g.f ||= Array.from({ length: 9 }, () => ({ x: 0, y: 0, z: 0, a: 0 })); for (let i = 0; i < 9; i++) { const o = g.f[i], q = hv25Fly(g, i, G.t); if (q[3] < 0.05) continue; o.x = q[0]; o.y = q[1]; o.z = q[2] + t25At(w, o.x, o.y); o.a = q[3] * DN.dark; v25Put(hv25FlyDraw, o); } } },
  live: hv25Live,
  lights(L, gg, w, vis, up) {
    for (const o of w.pools) if (vis(o.x, o.y, o.r * 3)) L(o.x, up(o, 0), o.r * 2.6, '255,180,60', 0.24 + 0.04 * Math.sin(G.t * 1.6 + o.x));
    for (const o of hv25Grow(w).trees) if (o.n === 'hv-fungus' && vis(o.x, o.y, 90)) L(o.x, up(o, 22), 80 * o.k, '150,255,90', 0.2 + 0.04 * Math.sin(G.t * 1.2 + o.ph));
    if (DN.dark > 0.15) for (const g of w.hv25.groves) if (g.f && vis(g.x, g.y, g.s)) for (const o of g.f) if (o.a > 0.1) L(o.x, o.y - o.z * T25R.K, 26, '190,255,110', 0.3 * o.a);
  },
  nest: { hole: 'hv-hole', stalk: 'hv-stalk', sac: 'hv-sac', egg: 'hv-egg', 'p25-bones': 'hv-bones', floorTint: [1.25, 1.22, 0.74], light: '130,255,70' },
  fns: `float crk(vec2 q) { return texture(uMask, (q - uMR.xy) / uMR.zw).g; }
const float SHK = 1.05;
` + COLD25_FNS,
  post: `  col -= alb * SUNC * SUNK * nd * (1.0 - dsh); // the shadow side of the dust dunes
` + COLD25_POST,
  glsl: `  float up = smoothstep(18.0, 34.0, z), low = smoothstep(-8.0, -22.0, z), edge = (n3 - 0.5), fine = vn(p / 7.0) - 0.5;
  float water = mk2.r, moss = mk2.g, flat_ = 1.0 - smoothstep(0.25, 0.6, slope);
  // the lie of the land, 500 to 1500 units across: plains of ochre dust, dried lake beds of red clay, sandstone pavements, green basins; edges broken by the middle noise
  float big = fb(p / 800.0 + 33.0) + edge * 0.07 + fine * 0.02, grn = fb(p / 640.0 + 171.0) + edge * 0.10, bnd = abs(fb(p / 480.0 + 77.0) - 0.48) + edge * 0.05;
  float wClay = smoothstep(0.412, 0.385, big) * flat_ * (1.0 - 0.8 * moss) * (1.0 - low);
  float wSlab = max(smoothstep(0.560, 0.590, big), smoothstep(0.5, 0.9, up * 0.55 + crest * 0.5 + (n2 - 0.5) * 1.2)) * (1.0 - water) * flat_ * 1.05;
  float rag = (vn(p * RT / 21.0 + 5.0) - 0.5) * 0.5 + (vn(p * RT / 8.5) - 0.5) * 0.45; // moss frays out at its edge, or a border that happens to run straight reads as a seam
  float basin = max(smoothstep(0.2, 0.8, moss + ((n2 - 0.5) * 0.75 + edge * 0.5 + rag) * smoothstep(0.02, 0.15, moss)), smoothstep(0.57, 0.62, grn) * smoothstep(0.40, 0.52, n2 + fine * 0.2)) * (1.0 - smoothstep(0.55, 1.1, slope)) * (1.0 - wSlab * 0.6);
  float wDamp = max(smoothstep(0.03, 0.45, water + edge * 0.35 * step(0.01, water)) * 1.5, max(low * 0.8, max(smoothstep(0.54, 0.60, grn), smoothstep(0.02, 0.3, moss + edge * 0.3 * step(0.02, moss))) * 0.72)) * (1.0 - smoothstep(0.5, 0.9, slope));
  float wScr = clamp(max(min(mk.g, 0.4) * 2.4 * (0.45 + n3 * 0.9), foot * (0.5 + n3 * 0.9)) + (1.0 - smoothstep(0.012, 0.045, bnd)) * smoothstep(0.42, 0.56, n2) * 0.85, 0.0, 1.1);
  float wMoss = basin * (1.0 - smoothstep(0.55, 0.75, water)) * 1.15;
  float wDirt = smoothstep(0.32, 0.75, slope) * 1.5;
  vec4 D = texture(uHeat, (p + (vec2(n1, n2) - 0.5) * 160.0) / 1400.0);
  Mat G0 = ground(0, p, 512.0), G1 = ground(1, p, 420.0), G2 = ground(2, p, 512.0), G3 = ground(3, p, 440.0), G5 = ground(5, p, 170.0), G6 = ground(6, p, 512.0), G7 = mat(7, p / 640.0, 0.0);
  if (slope > 0.4) { Mat S5 = wall(5, vec3(p, z), g2, N0, 150.0); S5.c = mix(S5.c, G0.c * 0.85, 0.35); S5.c *= 0.62 + 0.75 * vn(p / 17.0) * vn(vec2(p.x + p.y, z * 2.5) / 9.0) * 1.6; vec2 dn = normalize(-g2 + 1e-5); S5.n = vec3((S5.n - N0 * dot(S5.n, N0)).xy, 1.0); G5 = mixm(G5, S5, smoothstep(0.4, 0.9, slope)); G5.c = mix(G5.c, G3.c * vec3(0.9, 0.72, 0.6), smoothstep(0.55, 0.7, vn(p / 23.0) * 0.5 + G3.h * 0.4) * 0.8); }
  { float l0 = dot(G0.c, vec3(0.3, 0.59, 0.11)), l1 = dot(G1.c, vec3(0.3, 0.59, 0.11)), l7 = dot(G7.c, vec3(0.3, 0.59, 0.11)); G0.c = mix(vec3(l0) * vec3(1.05, 1.0, 0.92), G0.c, 0.74) * vec3(0.60, 0.64, 0.59); G1.c = mix(vec3(l1), G1.c, 0.62) * vec3(0.66, 0.62, 0.54); G1.c = mix(G1.c, G0.c * 0.85, 0.75 * smoothstep(0.47, 0.60, n2 + fine * 0.10 + (0.5 - G1.h) * 0.12)); G7.c = mix(vec3(l7), G7.c, 0.62) * vec3(0.53, 0.54, 0.56); } // calm, a little dusty: whatever moves has to stand out
  G1.c = max(G1.c, vec3(0.085, 0.036, 0.021)); G1.n.xy *= 0.8; // the clay's cracks stay brown: black ones hid small enemies
  G5.c *= vec3(0.80, 0.92, 0.96); { float ml = dot(G6.c, vec3(0.3, 0.6, 0.1)); G6.c = mix(vec3(ml) * vec3(0.80, 1.10, 0.46), G6.c * vec3(0.74, 0.86, 0.90), 0.42) * (0.80 + 0.55 * vn(p / 19.0)); }
  float b0 = 0.5 + G0.h * 0.15, b1 = wClay * 1.1 + G1.h * 0.35 * step(0.01, wClay), b2 = wDamp + G2.h * 0.4 * step(0.01, wDamp), b3 = wScr + G3.h * 0.5 * step(0.01, wScr), b5 = wDirt + G5.h * 0.4 * step(0.01, wDirt), b6 = wMoss + G6.h * 0.5 * step(0.01, wMoss), b7 = wSlab + G7.h * 0.5 * step(0.01, wSlab);
  float m = max(max(max(b0, b1), max(b2, b3)), max(b5, max(b6, b7))) - 0.2; b0 = max(b0 - m, 0.0); b1 = max(b1 - m, 0.0); b2 = max(b2 - m, 0.0); b3 = max(b3 - m, 0.0); b5 = max(b5 - m, 0.0); b6 = max(b6 - m, 0.0); b7 = max(b7 - m, 0.0); float bs = 1.0 / (b0 + b1 + b2 + b3 + b5 + b6 + b7);
  alb = (G0.c * b0 + G1.c * b1 + G2.c * b2 + G3.c * b3 + G5.c * b5 + G6.c * b6 + G7.c * b7) * bs; tn = (G0.n * b0 + G1.n * b1 + G2.n * b2 + G3.n * b3 + G5.n * b5 + G6.n * b6 + G7.n * b7) * bs; rel = (G0.h * 0.3 * b0 + 0.45 * b0 + G1.h * b1 + G2.h * b2 + G3.h * b3 + G5.h * b5 + G6.h * b6 + G7.h * b7) * bs; gl = b2 * bs * 0.35;
  alb *= 0.90 + 0.24 * n2; alb = mix(alb, alb * vec3(1.06, 0.92, 0.80), smoothstep(0.5, 0.62, n1) * 0.5 * b0 * bs); // redder and yellower stretches of dust
  float dw = b0 * bs * (1.0 - steep) * mix(0.8, 1.7, smoothstep(0.40, 0.62, n1)), dsh = mix(1.0, D.b, clamp(dw, 0.0, 0.6));
  N = normalize(N0 + vec3(tn.xy * 0.95 - (D.rg - 0.5) * 2.0 * dw, 0.0));
  if (steep > 0.01) { // sandstone cliffs, stained by what runs down them, moss on the ledges and under the rim
    Mat W = wall(4, vec3(p, z), g2, N0, 256.0); vec3 wc = W.c, wn = W.n; float wh = W.h;
    wc *= 1.08 * (0.72 + 0.6 * vn(vec2(p.x + p.y, z * 0.7) / 70.0)); float run = smoothstep(0.55, 0.8, vn(vec2((p.x - p.y) / 13.0, z / 120.0))); wc *= 1.0 - 0.35 * run;
    float ledge = smoothstep(0.25, 0.65, wn.z) * smoothstep(0.35, 0.7, wh), ms = smoothstep(0.42, 0.62, vn(p / 34.0) * 0.6 + vn(vec2(p.x + p.y, z) / 9.0) * 0.3 + ledge * 0.35); wc = mix(wc, mix(vec3(0.052, 0.070, 0.016), vec3(0.150, 0.150, 0.034), wh) * 1.1, ms * 0.72);
    alb = mix(alb, wc, steep); N = normalize(mix(N, wn, steep)); rel = mix(rel, wh, steep); gl *= 1.0 - steep; }
  alb *= 1.0 + 0.25 * crest * (1.0 - steep) * smoothstep(0.3, 0.7, n3);
  float mud = smoothstep(0.3, 0.62, mk.b + (edge * 0.6 + (fb(vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 34.0) - 0.5) * 1.3) * step(0.02, mk.b)); alb = mix(alb, vec3(0.052, 0.032, 0.020) * (0.7 + 0.8 * rel), mud * 0.82); N = normalize(mix(N, N0, mud * 0.55)); gl = max(gl, mud * 1.5 * smoothstep(0.65, 0.35, rel));
  // still water: the bed shows through at the shore, scum gathers at the edge
  if (water > 0.02) { float wv = water + edge * 0.10 + (vn(p / 7.0) - 0.5) * 0.05, in_ = smoothstep(0.46, 0.50, wv), dep = smoothstep(0.48, 0.95, wv); alb *= 1.0 - 0.45 * smoothstep(0.2, 0.46, wv) * (1.0 - in_); // the wet shore
    vec3 bed = mix(alb * vec3(0.50, 0.55, 0.42), vec3(0.012, 0.024, 0.021), 0.35 + 0.65 * dep); float scum = smoothstep(0.60, 0.70, fb(p / 26.0 + 7.0) + (1.0 - dep) * 0.12) * (0.4 + 0.6 * G6.h); bed = mix(bed, vec3(0.040, 0.056, 0.020) * (0.45 + 1.1 * vn(p / 1.6)), scum * (0.45 + 0.5 * vn(p / 5.0)));
    alb = mix(alb, bed, in_); vec2 rp = vec2(vn(p / vec2(9.0, 5.0)) - vn((p + vec2(1.5, 0.0)) / vec2(9.0, 5.0)), vn(p / vec2(9.0, 5.0) + 9.0) - vn((p + vec2(0.0, 1.5)) / vec2(9.0, 5.0) + 9.0)) * 0.5; N = normalize(mix(N, vec3(rp, 1.0), in_ * (1.0 - scum * 0.6))); rel = mix(rel, 0.75, in_); gl = mix(gl, 2.2 * (1.0 - scum), in_); alb += vec3(0.014, 0.020, 0.024) * in_ * dep * (1.0 - scum); }
  // cracks: a crumbled rim with sulphur and roots, then the far wall going down in beds of earth, lit at the top, a dull amber glow at the bottom
  if (mk.g > 0.30) { float ck = mk.g + fine * 0.10, inC = smoothstep(0.755, 0.80, mk.g), rim = smoothstep(0.38, 0.76, ck) * (1.0 - inC); vec2 gm = vec2(crk(p + vec2(2, 0)) - crk(p - vec2(2, 0)), crk(p + vec2(0, 2)) - crk(p - vec2(0, 2)));
    alb *= 1.0 - 0.35 * rim; alb = mix(alb, vec3(0.44, 0.35, 0.10) * (0.40 + 0.85 * rel), smoothstep(0.42, 0.62, vn(p / 3.4) * 0.5 + vn(p / 29.0 + 5.0) * 0.6 + rim * 0.12) * smoothstep(0.25, 0.8, rim) * 0.8); N = normalize(N - vec3(gm * 1.6 * rim, 0.0));
    if (inC > 0.0) { vec2 ci = crackIn(p, 0.78); float dp = ci.x, bed = vn(vec2(p.x / 34.0, (dp + vn(p / 12.0) * 5.0) / 2.4)); Mat C = mat(5, vec2(p.x, dp * 1.5) / 110.0, 0.0);
      vec3 cw = mix(vec3(0.27, 0.17, 0.10), vec3(0.13, 0.060, 0.036), smoothstep(2.0, 10.0, dp)) * (0.45 + 0.9 * bed) * (0.6 + 0.8 * C.h); cw = mix(cw, vec3(0.42, 0.33, 0.10), smoothstep(3.0, 0.5, dp) * 0.5);
      float root = smoothstep(0.80, 0.90, vn(vec2(p.x / 2.3 + sin(dp * 0.35) * 0.9, dp / 26.0))) * smoothstep(15.0, 6.0, dp); cw = mix(cw, vec3(0.030, 0.018, 0.010), root * 0.85);
      cw *= mix(1.0, 0.015, smoothstep(4.0, 17.0, dp)); alb = mix(alb, cw * (0.30 + 0.80 * ci.y), inC); N = normalize(mix(N, vec3(C.n.x * 0.5, 0.55, 0.8), inC)); rel = mix(rel, 0.8, inC); gl *= 1.0 - inC; dsh = mix(dsh, 1.0, inC);
      em += vec3(0.016, 0.005, 0.0008) * smoothstep(12.0, 24.0, dp) * smoothstep(0.35, 0.7, vn(p / 16.0)) * inC; } }
  // acid: bleached rim, a crust of salts, then the liquid, brightest where it is shallow
  dsh = mix(dsh, 1.0, clamp(max(mud, water) * 1.5, 0.0, 1.0));
  float lv = mk.r + edge * 0.2 * step(0.02, mk.r) + (vn(p / 5.0) - 0.5) * 0.08 * step(0.02, mk.r);
  if (lv > 0.03) { float acid = smoothstep(0.50, 0.55, lv), bank = smoothstep(0.08, 0.5, lv) * (1.0 - acid), salt = bank * smoothstep(0.42, 0.62, vn(p / 4.0) * 0.5 + rel * 0.45 + bank * 0.25); alb = mix(alb * (1.0 - 0.55 * bank), vec3(0.40, 0.35, 0.19) * (0.5 + 0.8 * rel), salt * 0.8);
    float swirl = fb(p / 30.0 + vec2(fb(p / 11.0), fb(p / 11.0 + 5.0)) * 2.6), sh_ = 1.0 - smoothstep(0.55, 0.95, lv), foam = smoothstep(0.60, 0.68, swirl) * 0.6 + (1.0 - smoothstep(0.55, 0.63, lv + (vn(p / 2.6) - 0.5) * 0.12)) * 0.75;
    vec3 ac = mix(vec3(0.050, 0.026, 0.004), vec3(0.30, 0.175, 0.018), smoothstep(0.30, 0.85, sh_ * 0.45 + swirl * 0.75)); ac = mix(ac, vec3(0.34, 0.29, 0.13) * (0.6 + 0.8 * vn(p / 1.3)), foam * 0.75); alb = mix(alb, ac * 0.8, acid); N = normalize(mix(N, normalize(vec3((swirl - 0.5) * 0.25, (n3 - 0.5) * 0.25, 1.0)), acid)); gl = mix(gl, 1.8, acid); rel = mix(rel, 0.75, acid);
    em = ac * vec3(0.55, 0.50, 0.25) * acid * (0.06 + 0.7 * smoothstep(0.45, 0.7, swirl)) * (1.0 - sh_ * 0.8) * (1.0 - foam); }
`,
};
