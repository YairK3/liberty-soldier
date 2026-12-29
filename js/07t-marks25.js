/* 2.5D landmarks: the few very big things (200 to 500 units) that make a place on the map recognisable from a distance. Shared core for all
   planets; the kinds are registered by 07t-ashmarks25, 07t-frostmarks25 and 07t-hivemarks25. Looks only: no rule, no collision and no
   Math.random call of the game changes, and nothing here runs while V25.on is false.

   REGISTER (once, when the planet's file loads; sheet layouts first go into T25S, see BAKING):
     marks25Add('ash', { gap: 850, kinds: [ kind, ... ] })        'ash' | 'frost' | 'hive' (= pal.deco); gap = least distance between any two landmarks
   A kind:
     id      its name, unique per planet
     cls     where it stands:
       'rock'  takes over an existing rock. The collision circle stays exactly as it is; the sprite is scaled so its foot (v[2] of the cell) fills it.
               size: [least, greatest rk.r] it accepts (most maps have about 45 rocks over 45 and 22 over 55; the biggest are about 100), by: extra scale (default 1.05)
       'edge'  just outside the map's border, where nobody walks. out: [least, greatest gap between the border and its foot] (default [0, 40]),
               deep: half the depth of its foot at scale 1 (default v[2]),
               sides: letters of 'news' (default 'new'; it points up the screen, so on the south side only use something low)
       'over'  no collision at all, stands on open level ground: things you walk under or between. foot: [[x, y, r], ...] = spots that must be level and
               free of rocks (default one of radius v[2]). Keep whatever touches the ground low rubble, or thin
       'span'  an arch from one existing rock to another. spans: [{ i: cell, dx, dy, foot }]: the cell is baked with its anchor on the ground half way between
               its feet at (-dx/2, -dy/2) and (dx/2, dy/2), foot = radius of a leg. The core finds a pair of rocks that fits (scale k 0.82 to 1.2) and the legs
               come out of those two rocks, which keep their own look and circle. size: [least, greatest rk.r] of the rocks (default [30, 90])
     n       its sheet in T25S; cells: [indices] to choose from (default all). Not needed with parts
     parts   [{ n, i, x, y }]: made of several sprites, each at an offset (units at scale 1) with its own depth key, so you can walk between them
     k       scale for 'edge' and 'over': a number or [least, greatest] (default 1)
     max     most per map (default 3);  same: least distance between two of this kind (default 1500: never two in one view)
     flat    how uneven the ground under it may be (default 6 units)
     foot25  'span' only: (rk, w) => a skin { n, i, k, h, glow } for the two rocks
     glow    strength of its -g sheet, a number or (o) => number (default 0.5 if the sheet has one)
     lights  [{ x, y, z, r, c: 'r,g,b', a, sh }]: real lights at an offset (units at scale 1); a is for full night (a third of it by day). Three at most. Or (o) => such a list
     shadow  alpha of its ground shadow (default 0.88)
     live    (o, dt): particles and the like, once a frame while it is near the view (dt = 0 when paused); Math.random is its own stream in there. Use fx25Puff, fx25Ember... only if (g25On())
     draw    (o, q, z, a): anything drawn right after sprite q, in the world frame, at its depth (z = ground height, a = its alpha)
     ground  (o, g): flat things into the ground tile under it, plain ground coordinates, before the shadows
     glowMap (o, gg): extra into the glow map
     pick    (w, o) => false to refuse a place (o.x, o.y, o.k, o.rk)

   A placed landmark o = { K: kind, x, y, k, r, h, ph (0..6.28, its own phase), sd (its own random integer), cls, rk | [rks], side, q: [{ n, i, x, y, k, r, h }] }.
   w.marks25 = all of them, made by genMarks25 at the end of genWorld with its own random stream. w.marks25 is the same every time for a level.
   Rocks in use have rk.mark25 = 1 (nothing else may break or replace them); those a sprite stands in for also have rk.mk25 = o.
   A rock whose sheet isn't loaded shows its normal look.

   FADING is by the picture itself: a landmark goes to 0.3 only when an opaque part of it covers the soldier or an enemy within 420 of him.
   So a hole in an arch stays a hole. LOADING: only the sheets w.marks25 uses (PAINT_SETS entry marks25, so 08i-art25 loads and drops them).

   BAKING: assets/painted/t25/<name>(.webp, -n, -h, -s, -g).webp + .json as in docs/aaa/terrain25.md, units = world units at k = 1, zScale = its height
   (512 at most). Name them lm-as-*, lm-fr-*, lm-hv-*: tools/bake/t25-table.mjs then writes the layouts into 07t-ashmarks25, 07t-frostmarks25,
   07t-hivemarks25, between the same two T25S marks as in 07o-frost25.js.
   3 px per unit is enough at this size; -n and -h may be half size, -g a quarter.
   Test: node tests/marks25.mjs. Stills: node tools/shots/marks25.mjs <out> levels=5 [kinds=id,id] [hour=1]. In the console: marks25List(). */
const MARKS25 = {}, MK25 = { FADE: 0.3, NEAR: 420, mask: new Map(), t: -1, rnd: mulberry32(0x4d25) };
function marks25Add(deco, M) { const o = MARKS25[deco] || (MARKS25[deco] = { gap: 850, kinds: [] }); if (M.gap) o.gap = M.gap; for (const K of M.kinds) o.kinds.push(K); }
/* add to a hook of a planet's kit (masks, emits, decals...) without editing the kit: fn gets the same arguments; for emits the results are or-ed */
function marks25Wrap(deco, hook, fn) { const kit = T25_KITS[deco]; if (!kit) return; const f = kit[hook]; kit[hook] = f ? function (...a) { const r = f.apply(this, a); return fn(...a) || r; } : fn; }

/* ---------- placement ---------- */
const mk25Cell = (K, rnd) => { const L = K.cells || T25S[K.n].v.map((_, i) => i); return L[(rnd() * L.length) | 0]; };
function mk25Part(n, i, x, y, k) { const S = T25S[n], v = S.v[i], q = k / S.u; return { n, i, x, y, k, r: v[2] * k, h: v[3] * k, l: v[0] * q, rt: (S.c[0] - v[0]) * q, up: v[1] * q, dn: (S.c[1] - v[1]) * q, fa: 1, hold: 0 }; }
function genMarks25(w, level) { // end of genWorld
  const M = MARKS25[w.pal && w.pal.deco]; if (!V25.on || !M || w.marks25) return; const rnd = mulberry32((level * 7907) ^ 0x3a4b25), L = w.marks25 = [], keep = h25Clear(w), hf = w.h25;
  for (const q of keep) if ([w.maws, w.pools, w.vents, w.props, w.caches].some(l => (l || []).some(o => o.x === q[0] && o.y === q[1]))) q[3] = 1; // no objective: only not on top of it
  for (const s of w.samples || []) keep.push([s.x, s.y, 20, 1]); for (const g of w.gates || []) keep.push([g.x, g.y, 130]); if (w.marshal) keep.push([w.marshal.x, w.marshal.y, 90], [w.marshal.box.x, w.marshal.box.y, 50]); for (const d of w.dress25 || []) keep.push([d.x, d.y, 50, 1]); for (const p of w.patrols || []) if (p.x != null) keep.push([p.x, p.y, 40, 1]);
  const H = (x, y) => hf ? hf.H[clamp(Math.round(x / hf.cell), 0, hf.nx - 1) + clamp(Math.round(y / hf.cell), 0, hf.ny - 1) * hf.nx] : 0;
  const level25 = (x, y, r, t) => { if (!hf) return true; const z = H(x, y); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, f = i & 1 ? 1 : 0.55; if (Math.abs(H(x + Math.cos(a) * r * f, y + Math.sin(a) * r * f) - z) > t) return false; } return true; };
  // nothing that matters may stand under it or right behind it, where its picture would cover it (hw = half width, up = how far up the ground it reaches)
  const open = (x, y, hw, up, r) => { for (const q of keep) { const c = q[3] ? q[2] : q[2] * 0.55; if (Math.abs(q[0] - x) < hw + c && y - q[1] > -r - c && y - q[1] < up + c) return false; if (!q[3] && d2(q[0], q[1], x, y) < ((r ? q[2] : 0) + 170) ** 2) return false; } return true; };
  const reach = Q => { let a = 0, u = 0; for (const q of Q) { a = Math.max(a, Math.min(q.l, q.rt, q.r * 1.6)); u = Math.max(u, q.h * V25.KZ / V25.KY); } return [a, u * 0.75]; };
  const cands = [], add = (K, o) => { o.K = K; o.cls = K.cls; o.sd = (rnd() * 1e9) | 0; o.ph = rnd() * TAU; if (!o.q) o.q = K.parts ? K.parts.map(p => mk25Part(p.n, p.i, o.x + p.x * o.k, o.y + p.y * o.k, o.k)) : [mk25Part(K.n, o.i != null ? o.i : mk25Cell(K, rnd), o.x, o.y, o.k)];
    o.r = Math.max(...o.q.map(q => q.r)); o.h = Math.max(...o.q.map(q => q.h)); const [hw, up] = reach(o.q); if (!open(o.x, o.y, hw, up, o.cls === 'over' ? 60 : 0) || (K.pick && K.pick(w, o) === false)) return; o.key = rnd(); cands.push(o); };
  const scale = K => Array.isArray(K.k) ? K.k[0] + rnd() * (K.k[1] - K.k[0]) : K.k || 1;
  for (const K of M.kinds) { const names = K.parts ? K.parts.map(p => p.n) : [K.n]; if (names.some(n => !T25S[n])) continue; const flat = K.flat == null ? 6 : K.flat;
    if (K.cls === 'rock') { const [a, b] = K.size || [50, 110]; for (const rk of w.rocks) { if (rk.r < a || rk.r > b || rk.mark25 || rk.x < 90 || rk.y < 90 || rk.x > w.W - 90 || rk.y > w.H - 90 || !level25(rk.x, rk.y, rk.r * 1.15, flat)) continue;
      const n = K.parts ? K.parts[0].n : K.n, i = K.parts ? K.parts[0].i : mk25Cell(K, rnd); add(K, { x: rk.x, y: rk.y, k: rk.r / T25S[n].v[i][2] * (K.by || 1.05), i, rk }); } }
    else if (K.cls === 'edge') { const out = K.out || [0, 40]; for (const s of K.sides || 'new') for (let t = 0; t < 12; t++) { let d = out[0] + rnd() * (out[1] - out[0]); const len = s === 'n' || s === 's' ? w.W : w.H, u = 260 + rnd() * (len - 520), k = scale(K), n = K.parts ? K.parts[0].n : K.n, r = T25S[n].v[(K.cells || [0])[0]][2] * k; d += (s === 'n' || s === 's' ? (K.deep || r / k) * k : r); const x = s === 'w' ? -d : s === 'e' ? w.W + d : u, y = s === 'n' ? -d : s === 's' ? w.H + d : u;
      const cx = clamp(x, 0, w.W), cy = clamp(y, 0, w.H); let ok = true; for (let j = -4; j <= 4; j++) { const f = j / 4 * r; if (Math.abs(H(cx + (s === 'n' || s === 's' ? f : 0), cy + (s === 'n' || s === 's' ? 0 : f))) > flat) ok = false; } if (ok) add(K, { x, y, k, side: s }); } }
    else if (K.cls === 'over') { for (let t = 0; t < 160; t++) { const k = scale(K), x = 240 + rnd() * (w.W - 480), y = 240 + rnd() * (w.H - 480), F = K.foot || (K.parts ? K.parts.map(p => [p.x, p.y, T25S[p.n].v[p.i][2]]) : [[0, 0, T25S[K.n].v[(K.cells || [0])[0]][2]]]), z = H(x, y); let ok = true;
      for (const [fx, fy, fr] of F) { const X = x + fx * k, Y = y + fy * k, R = fr * k; if (Math.abs(H(X, Y) - z) > flat || !level25(X, Y, R, flat) || w.rocks.some(o => d2(o.x, o.y, X, Y) < (o.r + R + 14) ** 2) || keep.some(q => d2(q[0], q[1], X, Y) < (q[2] + R + 20) ** 2)) { ok = false; break; } }
      if (ok) add(K, { x, y, k }); } }
    else if (K.cls === 'span') { const [a, b] = K.size || [30, 90]; for (const A of w.rocks) if (A.r >= a && A.r <= b) for (const B of w.rocks) if (B !== A && B.r >= a && B.r <= b && !A.mark25 && !B.mark25) for (const s of K.spans) {
      const vx = B.x - A.x, vy = B.y - A.y, D = Math.hypot(s.dx, s.dy), k = (vx * s.dx + vy * s.dy) / (D * D); if (k < 0.82 || k > 1.2) continue; const e = Math.hypot(vx - s.dx * k, vy - s.dy * k) / 2, room = Math.min(A.r, B.r) * 0.95 - (s.foot || 20) * k; if (e > Math.max(4, room)) continue;
      if (Math.abs(H(A.x, A.y) - H(B.x, B.y)) > flat || !level25((A.x + B.x) / 2, (A.y + B.y) / 2, D * 0.3, flat * 2)) continue; add(K, { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, k, i: s.i, rks: [A, B], fit: e }); } } }
  cands.sort((p, q) => p.key - q.key);
  const n = {}, ok = o => { const K = o.K; if ((n[K.id] || 0) >= (K.max || 3)) return false; if (o.rk && o.rk.mark25 || o.rks && o.rks.some(r => r.mark25)) return false; for (const m of L) { const q = d2(m.x, m.y, o.x, o.y); if (q < M.gap * M.gap || (m.K === K && q < (K.same || 1500) ** 2)) return false; } return true; };
  const put = o => { n[o.K.id] = (n[o.K.id] || 0) + 1; L.push(o); if (o.rk) { o.rk.mark25 = 1; o.rk.mk25 = o; } if (o.rks) for (const r of o.rks) { r.mark25 = 1; if (o.K.foot25) r.t25 = o.K.foot25(r, w); } };
  // the first one is what you see soon after the drop; then a round for every kind, so they mix
  let first = null, fd = 1e9; for (const o of cands) if (o.cls !== 'edge') { const d = Math.abs(Math.hypot(o.x - w.start.x, o.y - w.start.y) - 480); if (d < fd) { fd = d; first = o; } } if (first) put(first);
  for (let go = true, k = 0; go && k < 20; k++) { go = false; for (const K of M.kinds) { const o = cands.find(o => o.K === K && ok(o)); if (o) { put(o); go = true; } } }
}
function marks25List() { return (G.world.marks25 || []).map(o => o.K.id + ' ' + o.cls + ' ' + Math.round(o.x) + ',' + Math.round(o.y) + ' k ' + o.k.toFixed(2)); }
function marks25Files(w) { const s = new Set(), f = []; for (const o of w && w.marks25 || []) for (const q of o.q) s.add(q.n); for (const n of s) { f.push('t25/' + n, 't25/' + n + '-n', 't25/' + n + '-h', 't25/' + n + '-s'); if (T25S[n].g) f.push('t25/' + n + '-g'); } return f; }
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'marks25', files: (b, w) => V25.on ? marks25Files(w) : [] });

/* ---------- drawing ---------- */
const mk25Has = o => { for (const q of o.q) if (!pimg(t25Im(q.n).c)) return false; return true; };
const marks25Rock = rk => !!rk.mk25 && mk25Has(rk.mk25); // t25Rock, t25Shadows, t25Lights: this rock's picture is a landmark
function mk25Mask(n, i) { // where the picture is opaque: one byte per 12 px of the sheet, a little fattened
  const key = n + ':' + i; let m = MK25.mask.get(key); if (m) return m; const S = T25S[n], im = pimg(t25Im(n).c); if (!im) return null;
  const W = Math.ceil(S.c[0] / 12), Hh = Math.ceil(S.c[1] / 12), c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'medium'; g.drawImage(im, (i % S.cols) * S.c[0], ((i / S.cols) | 0) * S.c[1], S.c[0], S.c[1], 0, 0, W, Hh);
  const d = g.getImageData(0, 0, W, Hh).data, a = new Uint8Array(W * Hh); for (let k = 0; k < W * Hh; k++) if (d[k * 4 + 3] > 110) a[k] = 1; m = { W, H: Hh, a }; MK25.mask.set(key, m); return m;
}
function mk25Hit(q, m, x, y, z, qz) { // does q's picture cover the point (x, y, z)?
  const S = T25S[q.n], v = S.v[q.i], u = S.u / q.k / 12, X = ((x - q.x) * u + v[0] / 12) | 0, Y = (((y - q.y) * V25.KY - (z - qz) * V25.KZ) * u + v[1] / 12) | 0; return X >= 0 && Y >= 0 && X < m.W && Y < m.H && m.a[Y * m.W + X] === 1;
}
function mk25Covers(q, qz) { // the soldier, or an enemy close enough to matter, is behind an opaque part
  const p = G.player, m = mk25Mask(q.n, q.i); if (!m || !p || p.dead) return false; const up = q.up / V25.KY + 60, key = q.y;
  if (p.y < key && p.y > key - up) { const z = groundZ(p.x, p.y); if (mk25Hit(q, m, p.x, p.y, z + 6, qz) || mk25Hit(q, m, p.x, p.y, z + 24, qz) || mk25Hit(q, m, p.x - 12, p.y, z + 15, qz) || mk25Hit(q, m, p.x + 12, p.y, z + 15, qz)) return true; }
  for (const a of G.aliens) if (a.y < key && a.y > key - up && a.x > q.x - q.l && a.x < q.x + q.rt && d2(a.x, a.y, p.x, p.y) < MK25.NEAR * MK25.NEAR && mk25Hit(q, m, a.x, a.y, groundZ(a.x, a.y) + a.r * 0.6, qz)) return true;
  return false;
}
const mk25Glow = o => { const g = o.K.glow; return typeof g === 'function' ? g(o) : g == null ? 0.5 : g; };
function marks25Draw(q, o) { const z = t25Z(G.world, q), g = mk25Glow(o); t25Sprite(q.n, q.i, q.x, q.y, z, q.k, q.fa, g); if (o.K.draw) o.K.draw(o, q, z, q.fa); }
function mk25Seen(q, z, m) { // by its projected box: feet far below the screen count too
  const hw = VW / 2 / SCALE + m, hh = VH / 2 / SCALE + m, y = q.y * V25.KY - z * V25.KZ - camPY(), x = q.x - G.cam.x; return x + q.rt > -hw && x - q.l < hw && y + q.dn > -hh && y - q.up < hh;
}
function marks25Queue() { // from t25Queue
  const w = G.world, L = w.marks25; if (!L || !L.length) return; const dt = MK25.t < 0 || G.t < MK25.t ? 0 : Math.min(0.1, G.t - MK25.t); MK25.t = G.t;
  for (const o of L) { let any = false; if (!mk25Has(o)) continue;
    for (const q of o.q) { const z = t25Z(w, q); if (!mk25Seen(q, z, 20)) { if (!any && mk25Seen(q, z, 320)) any = true; continue; } any = true;
      if (mk25Covers(q, z)) q.hold = 0.35; else q.hold -= dt; q.fa += ((q.hold > 0 ? MK25.FADE : 1) - q.fa) * Math.min(1, (dt || 0.016) / 0.16); if (q.fa > 0.995) q.fa = 1;
      V25Q.add(v25Key(q.y), marks25Draw, q, o); }
    if (any && o.K.live) { const mr = Math.random; Math.random = MK25.rnd; try { o.K.live(o, dt); } finally { Math.random = mr; } } } // its particles never shift the game's random numbers
}
/* true when (x, y) lies on a landmark's foot, give or take r: for scatter that must not grow through it */
function marks25On(w, x, y, r) { for (const o of w.marks25 || []) if (o.cls !== 'span') for (const q of o.q) if (d2(q.x, q.y, x, y) < (q.r + r) ** 2) return true; return false; }
/* ---------- ground tiles: shadows (t25Shadows) ---------- */
function marks25Shadows(w, g, near) {
  if (w.marks25 && !w.mk25trim) { w.mk25trim = 1; const D = t25Deco(w); D.trees = D.trees.filter(t => !marks25On(w, t.x, t.y, 8)); D.litter = D.litter.filter(t => !marks25On(w, t.x, t.y, -4)); }
  for (const o of w.marks25 || []) { if (!mk25Has(o)) continue; if (o.K.ground && near(o.x, o.y, o.q[0].l + 260)) { g.save(); o.K.ground(o, g); g.restore(); }
    for (const q of o.q) { const s = T25S[q.n].s, R = Math.max(s[0], s[1]) / s[2] * q.k; if (near(q.x, q.y, R)) t25ShadowOf(g, q.n, q.i, q.x, q.y, q.k, o.K.shadow == null ? 0.88 : o.K.shadow); } }
}
/* ---------- light ---------- */
const mk25Lights = o => typeof o.K.lights === 'function' ? o.K.lights(o) : o.K.lights;
function marks25Glow(L, gg) { // t25Lights: the glow map; the light map only where the 2.5D light pass isn't there to do it
  const w = G.world; for (const o of w.marks25 || []) { if (!mk25Has(o)) continue; const s = mk25Glow(o);
    for (const q of o.q) if (T25S[q.n].g && mk25Seen(q, t25Z(w, q), 40)) t25GlowSprite(gg, q.n, q.i, q.x, q.y, t25Z(w, q), q.k, Math.min(1, s * 1.2) * q.fa);
    if (o.K.glowMap && mk25Seen(o.q[0], t25Z(w, o.q[0]), 40)) o.K.glowMap(o, gg);
    if (!LIT25.on && o.K.lights && mk25Seen(o.q[0], t25Z(w, o.q[0]), 200)) for (const l of mk25Lights(o)) L(o.x + l.x * o.k, o.y + l.y * o.k + v25Lift(t25Z(w, o.q[0]) + l.z * o.k), l.r * o.k, l.c, l.a * 0.5); }
}
function marks25Lit() { // g25Light: real lights with a height
  const w = G.world, nk = 0.33 + 0.67 * DN.dark; for (const o of w.marks25 || []) if (o.K.lights && mk25Has(o) && mk25Seen(o.q[0], t25Z(w, o.q[0]), 260)) { const z = t25Z(w, o.q[0]); for (const l of mk25Lights(o)) lit25Light(o.x + l.x * o.k, o.y + l.y * o.k, z + l.z * o.k, l.r * o.k, l.c, l.a * nk, !!l.sh); }
}
