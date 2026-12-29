/* 2.5D: a firefight wrecks the place (docs/aaa/break25.md). Rocks crack and break, trees snap, burn and stay lying, plants are flattened
   or burnt away, and every planet scars in its own way. Only while V25.on; top-down never calls into it.

   The one rule it changes: a broken rock no longer blocks (brk25Remove takes it out of the rock list, the rock grid and the flow field).
   Blasts are queued by brk25Blast (from explode) and handled in brk25Tick, so nothing is removed while somebody walks the grid.
   Looks run on their own random stream (B.rnd). Everything that comes to rest ends up in the ground tiles: stones as litter of
   07o-scenery25, fallen trees and stumps in B.done, burns and thrown earth as scars, so the live pools stay small.

   State of a world: w.brk25 (brk25W). A new mission has a new world, so everything stands again. */
const BRK25 = {
  N: 240,                 // flying stones and shards
  FALLS: 70,              // trees and plants on their way down
  BURN: 10, SMOKE: 26,    // burning trees, smouldering patches
  LITTER: 900, DONE: 900, // what is remembered for the tiles
  G: 900,                 // gravity
  BIG: 60,                // rocks above this only crack and shed pieces
  warm: null, todo: [], wn: 0, making: new Map(),
  P: [], sheets: [], cracked: [], info: new Map(), cut: new Map(), char: new Map(), sil: new Map(), marks: new Map(),
  kit: { // the planet's own sheets: boulders for big stones, litter for small ones (its cells by kind)
    ash: { rock: 'rocks', lit: 'p25-litter', stones: [0, 1, 2, 3, 4, 5, 6], wood: [10, 11, 12], hot: true },
    frost: { rock: 'fr-rocks', lit: 'fr-litter', stones: [0, 1, 2, 3, 4, 5, 6], wood: [10, 11, 12], ice: [7, 8, 9] },
    hive: { rock: 'hv-rocks', lit: 'hv-litter', stones: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
  },
};
function brk25W(w) {
  if (w.brk25) return w.brk25;
  t25Deco(w); // the plants were placed round the rocks: before the first one goes
  for (const p of BRK25.P) p.on = false; BRK25.cracked.length = 0;
  return w.brk25 = { rnd: mulberry32((w.level * 7919) ^ 0x25b4ea), q: [], gone: [], falls: [], done: [], burn: [], smo: [], fires: new Map(), st: new Map(), batch: [], added: 0, grid: null, t: 0, ct: 0, map: false, mt: 0 };
}
const brk25Kit = w => BRK25.kit[w.pal.deco] || BRK25.kit.ash;
const brk25R = (B, a, b) => a + (b - a) * B.rnd();
const brk25Near = (x, y, m) => Math.abs(x - G.cam.x) < VW / SCALE / 2 + m && Math.abs(y - G.cam.y) < VH / SCALE / 2 / V25.KY + m;

/* ---------- hooks ---------- */
function brk25Blast(x, y, r, dmg, kind, bz) { // explode(): a blast at x, y (bz = its height, null on the ground)
  const w = G.world; if (!V25.on || !t25World(w) || r < 30 || dmg < 50) return;
  if (bz != null && bz > h25At(x, y) + 70) return; // burst high in the air
  brk25W(w).q.push({ x, y, r, dmg, kind });
}
function brk25Tick(dt) { // updateEffects
  const w = G.world; if (!w || !t25World(w)) return; if (t25Ready(w)) brk25Warm(w); if (!w.brk25 && !G.fires.length && !brk25Crushers()) return;
  const B = brk25W(w), mr = Math.random; Math.random = B.rnd; // the shared effect helpers draw from this stream while we use them
  try {
    B.t += dt;
    for (const b of B.q) brk25Do(w, B, b); B.q.length = 0;
    if ((B.ct -= dt) <= 0) { B.ct = 0.1; brk25Crush(w, B); brk25Fires(w, B); }
    brk25Pieces(w, B, dt); brk25Falls(w, B, dt); brk25Burning(w, B, dt); brk25Smoulder(w, B, dt);
    if (B.map && B.t > B.mt) { B.map = false; B.mt = B.t + 1; if (typeof miniBase !== 'undefined' && miniBase) buildMinimapBase(); }
  } finally { Math.random = mr; }
}

/* ---------- a blast ---------- */
function brk25Do(w, B, b) {
  const { x, y, r } = b, big = r >= 90, strong = r >= 45 && b.dmg >= 70, fire = b.kind === 'c';
  if (r >= 45 && b.dmg >= 100) { // rocks: grenades, rockets, shells, charges; not flak or a turret blowing up
    const pow = r >= 250 ? 9 : big ? 2 : 1; let hit = null;
    for (const rk of w.rocks) { const d = Math.hypot(rk.x - x, rk.y - y) - rk.r; if (d < r * 0.62) (hit = hit || []).push(rk); }
    if (hit) for (const rk of hit) brk25Hit(w, B, rk, pow, x, y);
  }
  if (!strong) return;
  const D = t25Deco(w), hot = fire || b.kind === 'a';
  for (let i = D.trees.length; i-- > 0;) { const o = D.trees[i], d = Math.hypot(o.x - x, o.y - y); if (d > r * 0.95) continue;
    if (fire && d > r * 0.45 && brk25Woody(o)) brk25Ignite(w, B, o); else brk25Fell(w, B, o, (o.x - x) / (d || 1), (o.y - y) / (d || 1), 1.6 + 3 * (1 - d / r), hot && d < r * 0.5); }
  const H = w.hv25; if (H) { // ferns and reeds: gone in the middle, flattened round it
    for (let i = H.plants.length; i-- > 0;) { const o = H.plants[i], d = Math.hypot(o.x - x, o.y - y); if (d > r * 1.15) continue;
      if (d < r * 0.6 || fire) { brk25Drop(H.plants, i); brk25Leaves(B, o, x, y, r); } else brk25Flatten(w, B, i, (o.x - x) / d, (o.y - y) / d, 5); } }
  const n0 = D.litter.length; let k = 0; for (const o of D.litter) if (o.b25 || Math.hypot(o.x - x, o.y - y) > r * 0.62) D.litter[k++] = o; D.litter.length = k; // grass and stones where the crater is
  for (let i = B.done.length; i-- > 0;) if (Math.hypot(B.done[i].x - x, B.done[i].y - y) < r * 0.45) B.done.splice(i, 1);
  const frost = w.pal.deco === 'frost';
  if (frost) brk25Scar(B, 'earth', x, y, Math.min(230, r * (big ? 1.25 : 1.1)));
  else if (w.pal.deco === 'hive') { brk25Scar(B, 'char', x, y, Math.min(230, r * 1.1)); brk25Smo(B, x, y, r * 0.8, big ? 22 : 13); }
  if (fire && frost) brk25Scar(B, 'melt', x, y, r * 1.2);
  if (brk25Kit(w).hot) brk25Lava(w, B, x, y, r);
  if (k < n0) brk25Stale(w, x - r, y - r, x + r, y + r);
}

/* ---------- rocks ---------- */
function brk25Hit(w, B, rk, pow, bx, by) {
  if (rk.mark25) return; // a landmark
  const v = t25Skin(w, rk), q = rk.b25 || (rk.b25 = { hp: rk.r < 28 ? 1 : rk.r < 46 ? 2 : 3, st: 0, cv: null, n: v.n, i: v.i, k: v.k, h: v.h, seed: rk.seed >>> 0, tall: v.h > rk.r * 1.9 });
  if (rk.r <= BRK25.BIG) { q.hp -= pow; if (q.hp <= 0) { brk25Break(w, B, rk, bx, by); return; } }
  const st = q.st; q.st = Math.min(2, st + (pow > 1 || rk.r <= 46 ? 2 : 1)); q.cv = null;
  const d = Math.hypot(rk.x - bx, rk.y - by) || 1, dx = (rk.x - bx) / d, dy = (rk.y - by) / d, sh = brk25Shards(q), lost = sh && sh.list.filter(s => s.lost > st && s.lost <= q.st) || [], bt = brk25Batch(B, rk);
  if (lost.length) brk25Throw(w, B, rk, q, sh, lost, -dx * 0.6, -dy * 0.6, bt);
  brk25Spray(w, B, rk, 4 + ((rk.r / 9) | 0), -dx, -dy, bt, 0.8);
  if (q.tall) { q.h = v.h * 0.5; rk.t25 = { ...v, h: q.h, glow: 0 }; } // the top is off
  brk25Puff(w, B, rk.x - dx * rk.r * 0.7, rk.y - dy * rk.r * 0.7, rk.r * 0.6, 4);
  AU.play('stonehit', 0, rk.x, rk.y);
}
function brk25Remove(w, rk) { // out of everything that knows where rocks are
  const i = w.rocks.indexOf(rk); if (i >= 0) w.rocks.splice(i, 1);
  for (const cell of w.grid) for (let j = cell.length - 1; j >= 0; j--) if (cell[j] === rk) cell.splice(j, 1);
  if (w.h25) { h25FlowDug(rk.x, rk.y, rk.r + 40); bodiesWake(rk.x, rk.y, rk.r + 20); }
  for (const a of G.aliens) if (d2(a.x, a.y, rk.x, rk.y) < 520 ** 2) { a.losT = a.mlosT = 0; a.nav = null; }
}
function brk25Break(w, B, rk, bx, by) {
  const q = rk.b25, d = Math.hypot(rk.x - bx, rk.y - by) || 1, dx = (rk.x - bx) / d, dy = (rk.y - by) / d, bt = brk25Batch(B, rk);
  brk25Remove(w, rk); B.gone.push({ x: rk.x, y: rk.y, r: rk.r }); B.map = true;
  const sh = brk25Near(rk.x, rk.y, 260) && brk25Shards(q); if (sh) brk25Throw(w, B, rk, q, sh, sh.list.filter(s => !(s.lost <= q.st)), dx, dy, bt);
  brk25Spray(w, B, rk, 5 + ((rk.r / 5) | 0), dx, dy, bt, 1.2);
  const z = h25At(rk.x, rk.y), ice = q.n === 'fr-ice'; // the heap that is left where it stood, low enough to see over
  for (let i = 0, n = 8 + ((rk.r / 5) | 0); i < n; i++) { const a = i * 2.4 + B.rnd(), e = Math.sqrt((i + 0.4) / n) * rk.r * 0.85, s = clamp(rk.r * brk25R(B, 0.13, 0.27), 3, 12) * (1.1 - 0.4 * i / n);
    brk25Settle(w, B, { ...brk25Stone(w, B, s, ice), x: rk.x + Math.cos(a) * e, y: rk.y + Math.sin(a) * e, bt }); }
  void z; brk25Puff(w, B, rk.x, rk.y, rk.r, 9 + ((rk.r / 8) | 0));
  AU.play('meteorhit', 0, rk.x, rk.y); if (brk25Near(rk.x, rk.y, 0)) G.shake = Math.max(G.shake, Math.min(5, rk.r / 12));
}
function brk25Batch(B, rk) { const S = T25S[rk.t25.n].s, q = rk.t25.k / S[2]; const b = { t: 0, n: 0, x0: rk.x - S[3] * q, y0: rk.y - S[4] * q, x1: rk.x + (S[0] - S[3]) * q, y1: rk.y + (S[1] - S[4]) * q, it: [] }; B.batch.push(b); return b; }
function brk25Puff(w, B, x, y, R, n) { // a burst in the colour of the ground
  if (!fx25On() || !brk25Near(x, y, 200)) return; const c = fx25Earth(), z = Math.min(26, R * 0.5);
  for (let i = 0; i < n; i++) { const a = i * 2.4 + B.rnd(), v = brk25R(B, 20, 95), s = R * brk25R(B, 0.3, 0.55), f = brk25R(B, 0.72, 1), p = fx25Puff(x + Math.cos(a) * R * 0.4, y + Math.sin(a) * R * 0.4, z * B.rnd(), Math.cos(a) * v, Math.sin(a) * v, brk25R(B, 14, 70), brk25R(B, 1, 2.1), s, s * brk25R(B, 1.7, 2.6), c[0] * f, c[1] * f, c[2] * f, 0.62); p.drag = 2.6; p.wind = 0.8; p.fin = 0.03; p.fout = 0.25; }
}

/* the sprite cut up: pieces of a Voronoi pattern with jagged edges, the same for both sides of a crack */
function brk25Info(n, i) { // where the picture is inside its cell, from a small copy of the whole sheet (read back once)
  let a = BRK25.info.get(n); if (!a) { a = brk25Sheet(n); if (!a) return null; BRK25.info.set(n, a); } return a[i];
}
function brk25Sheet(n) {
  const im = pimg(t25Im(n).c); if (!im) return null; const S = T25S[n], M = 40, R = Math.ceil(S.v.length / S.cols), W = M * S.cols, c = document.createElement('canvas'); c.width = W; c.height = M * R; const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'medium'; g.drawImage(im, 0, 0, S.c[0] * S.cols, S.c[1] * R, 0, 0, W, M * R); const D = g.getImageData(0, 0, W, M * R).data;
  return S.v.map((_, i) => { const ox = (i % S.cols) * M, oy = ((i / S.cols) | 0) * M, on = []; let x0 = M, y0 = M, x1 = 0, y1 = 0, cr = 0, cg = 0, cb = 0;
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const p = (ox + x + (oy + y) * W) * 4; if (D[p + 3] < 130) continue; on.push([(x + 0.5) / M * S.c[0], (y + 0.5) / M * S.c[1]]); cr += D[p]; cg += D[p + 1]; cb += D[p + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const m = on.length; return m ? { on, x0: x0 / M * S.c[0], y0: y0 / M * S.c[1], x1: (x1 + 1) / M * S.c[0], y1: (y1 + 1) / M * S.c[1], col: [cr / m, cg / m, cb / m] } : null; });
}
function brk25Warm(w) { // the first seconds of a mission: what the first blast needs, a bit a frame
  if (BRK25.warm !== w) { BRK25.warm = w; BRK25.todo = [...new Set([...w.rocks.map(r => t25Skin(w, r).n), ...t25Deco(w).trees.map(o => o.n || 'p25-tree')])]; const k = w.pal.deco; if (k !== 'ash') for (const m of k === 'frost' ? ['earth', 'melt'] : ['char', 'spore']) for (let v = 0; v < 3; v++) BRK25.todo.push([m, v]); BRK25.todo.reverse(); }
  const L = BRK25.todo; if (!L.length || (BRK25.wn = (BRK25.wn + 1) % 8)) return; const o = L[L.length - 1];
  if (Array.isArray(o)) { if (brk25PatchStep(o[0], o[1], 24)) L.pop(); } else { L.pop(); if (!BRK25.info.has(o)) brk25Info(o, 0); }
}
function brk25Shards(q) {
  const key = q.n + q.i + ':' + q.seed; let c = BRK25.cut.get(key); if (c) return c; const I = brk25Info(q.n, q.i); if (!I) return null;
  const r = mulberry32(q.seed ^ 0x51ab), w = I.x1 - I.x0, h = I.y1 - I.y0, sz = Math.max(w, h), N = q.tall ? 9 : 8, P = [];
  for (let k = 0; k < N; k++) { let best = null, bd = -1; for (let t = 0; t < 14; t++) { const o = I.on[(r() * I.on.length) | 0]; let d = 1e9; for (const p of P) d = Math.min(d, (p[0] - o[0]) ** 2 + ((p[1] - o[1]) * (q.tall ? 0.7 : 1.15)) ** 2); if (d > bd) { bd = d; best = o; } } P.push(best); }
  const jag = (x, y, a) => { const i = Math.round(x / 3), j = Math.round(y / 3); return [x + (t25Hash(i, j) - 0.5) * a, y + (t25Hash(j + 977, i) - 0.5) * a]; }, list = [];
  for (const p of P) { let poly = [[I.x0 - 8, I.y0 - 8], [I.x1 + 8, I.y0 - 8], [I.x1 + 8, I.y1 + 8], [I.x0 - 8, I.y1 + 8]];
    for (const o of P) { if (o === p) continue; const nx = o[0] - p[0], ny = o[1] - p[1], m = (o[0] * o[0] + o[1] * o[1] - p[0] * p[0] - p[1] * p[1]) / 2, out = []; // the half nearer to p
      for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length], da = a[0] * nx + a[1] * ny - m, db = b[0] * nx + b[1] * ny - m; if (da <= 0) out.push(a); if ((da < 0) !== (db < 0) && da !== db) { const t = da / (da - db); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }
      poly = out; }
    if (poly.length < 3) continue; const pts = []; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let k = 0; k < poly.length; k++) { const a = poly[k], b = poly[(k + 1) % poly.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / (sz * 0.075))); for (let t = 0; t < n; t++) { const f = t / n, e = jag(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, sz * 0.045); pts.push(e); } }
    for (const e of pts) { e[0] = clamp(e[0], I.x0 - 8, I.x1 + 8); e[1] = clamp(e[1], I.y0 - 8, I.y1 + 8); x0 = Math.min(x0, e[0]); x1 = Math.max(x1, e[0]); y0 = Math.min(y0, e[1]); y1 = Math.max(y1, e[1]); }
    list.push({ pts, cx: p[0], cy: p[1], x0, y0, x1, y1, a: r(), b: r(), lost: 9 }); }
  list.sort((a, b) => a.cy - b.cy); // what goes first: from the top
  if (q.tall) { const cut = I.y0 + h * 0.52; for (const s of list) if (s.cy < cut) s.lost = 1; const low = list.filter(s => s.lost === 9); if (low.length > 3) low[0].lost = 2; }
  else { list[0].lost = 1; const side = list.slice(1, 5).sort((a, b) => Math.abs(b.cx - (I.x0 + I.x1) / 2) - Math.abs(a.cx - (I.x0 + I.x1) / 2)); side[0].lost = 2; }
  c = { list, I }; BRK25.cut.set(key, c); if (BRK25.cut.size > 60) BRK25.cut.delete(BRK25.cut.keys().next().value); return c;
}
const brk25Path = (g, s, f, ox, oy) => { g.beginPath(); for (const e of s.pts) g.lineTo(s.cx + (e[0] - s.cx) * f + ox, s.cy + (e[1] - s.cy) * f + oy); g.closePath(); };
function brk25Crack(q) { // the cracked picture: the pieces it still has, a little apart, over a dark inside
  const sh = brk25Shards(q), im = pimg(t25Im(q.n).c); if (!sh || !im) return null;
  const S = T25S[q.n], cw = S.c[0], ch = S.c[1], e = Math.min(1, 576 / ch), W = Math.ceil(cw * e), H = Math.ceil(ch * e), sx = (q.i % S.cols) * cw, sy = ((q.i / S.cols) | 0) * ch;
  let c = null; const L = BRK25.cracked; if (L.length >= 9) { L.sort((a, b) => a.used - b.used); const o = L.shift(); c = o.cv; o.cv = null; }
  if (!c) c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), sz = Math.max(sh.I.x1 - sh.I.x0, sh.I.y1 - sh.I.y0), keep = sh.list.filter(s => s.lost > q.st), gap = q.st > 1 ? 0.965 : 0.978;
  g.scale(e, e); g.imageSmoothingQuality = 'high'; const pic = () => g.drawImage(im, sx, sy, cw, ch, 0, 0, cw, ch);
  g.save(); g.beginPath(); for (const s of keep) { s.pts.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); } g.clip(); pic(); g.restore();
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(9,7,6,.86)'; g.fillRect(0, 0, cw, ch); g.lineJoin = 'round';
  for (const s of keep) { const t = q.st > 1 ? 0.011 : 0.006, ox = (s.a - 0.5) * sz * t, oy = (s.b - 0.3) * sz * t;
    g.save(); brk25Path(g, s, gap, ox, oy); g.clip(); g.translate(ox, oy); pic(); g.translate(-ox, -oy);
    g.lineWidth = sz * 0.013; g.strokeStyle = 'rgba(0,0,0,.42)'; brk25Path(g, s, gap, ox - sz * 0.003, oy - sz * 0.003); g.stroke(); // shade along the crack, a thin lit edge on the sun's side
    g.lineWidth = sz * 0.007; g.strokeStyle = 'rgba(255,244,226,.34)'; brk25Path(g, s, gap, ox + sz * 0.004, oy + sz * 0.005); g.stroke(); g.restore(); }
  g.globalCompositeOperation = 'source-over'; q.cv = c; q.used = GT.frame; L.push(q); return c;
}
function brk25Rock(rk, v, z) { // t25Rock: true when the damaged look is drawn
  const q = rk.b25; if (!q.st) return false; const c = q.cv || brk25Crack(q); if (!c) return false; q.used = GT.frame;
  const S = T25S[q.n], N = t25Im(q.n), im = pimg(N.c), V = S.v[q.i], u = q.k / S.u, a = v25Fade(rk, rk.x, rk.y - z * T25R.K, rk.r, q.h), dx = -V[0] * u, dy = -V[1] * u, dw = S.c[0] * u, dh = S.c[1] * u;
  ctx.save(); v25Up(ctx, rk.x, rk.y, z); if (a < 1) ctx.globalAlpha = a; ctx.drawImage(c, 0, 0, c.width, c.height, dx, dy, dw, dh);
  const nh = lit25Ctx(ctx); if (nh) { const at = lit25Atlas(im, pimg(N.n), pimg(N.h), S.hz * (S.hz < 10 ? (q.n.endsWith('-l') ? 58 : 26) : 1)); if (at) { const e = at.width / im.width, cut = q.tall ? 0.42 : 0, y0 = S.c[1] * cut; nh.globalAlpha = a; nh.drawImage(at, (q.i % S.cols) * S.c[0] * e, (((q.i / S.cols) | 0) * S.c[1] + y0) * e, S.c[0] * e, (S.c[1] - y0) * e, dx, dy + y0 * u, dw, dh - y0 * u); nh.globalAlpha = 1; } }
  ctx.restore(); return true;
}
function brk25Shade(g, rk) { // t25Shadows: a rock without its top throws a boulder's shadow
  const q = rk.b25; if (!q || !q.tall || !q.st) return false; t25ShadowOf(g, brk25Kit(G.world).rock, 7, rk.x, rk.y, rk.r, 0.88); return true;
}
function brk25Masks(w, m, near) { // t25Decals: the gravel round a rock stays when it is gone
  const B = w.brk25; if (!B) return;
  for (const o of B.gone) if (near(o.x, o.y, o.r * 1.6)) { const q = m.createRadialGradient(o.x, o.y, 0, o.x, o.y, o.r * 1.5); q.addColorStop(0, 'rgba(0,255,0,.9)'); q.addColorStop(0.5, 'rgba(0,255,0,.6)'); q.addColorStop(1, 'rgba(0,255,0,0)'); m.fillStyle = q; m.fillRect(o.x - o.r * 1.6, o.y - o.r * 1.6, o.r * 3.2, o.r * 3.2); }
}

/* ---------- stones and shards in the air ---------- */
function brk25New(B) {
  const P = BRK25.P; if (!P.length) for (let i = 0; i < BRK25.N; i++) P.push({ on: false }); let old = null;
  for (const p of P) { if (!p.on) { old = p; break; } if (p.st === 2 && (!old || p.t > old.t)) old = p; } // else the one that has waited longest for its tile
  if (!old) return null; const p = old; p.on = true; p.st = 0; p.t = 0; p.x = p.y = p.z = p.vx = p.vy = p.vz = p.a = p.va = 0; p.cv = null; p.sl = null; p.ice = p.hot = false; p.bt = null; p.s = 4; p.o = null; p.nb = 0; p.ph = B.rnd() * 9; return p;
}
function brk25Stone(w, B, s, ice, wood) { // a stone of radius s from the planet's sheets
  const K = brk25Kit(w), L = T25S[K.lit], one = a => a[(B.rnd() * a.length) | 0];
  if (s >= 6.5 && !ice && !wood) { const i = (B.rnd() * T25S[K.rock].v.length) | 0; return { n: K.rock, i, k: s, s }; }
  const i = one(ice && K.ice || wood && K.wood || K.stones), r = L.v[i][2]; return { n: K.lit, i, k: r === 1 ? s : s / r * 1.25, s };
}
function brk25Throw(w, B, rk, q, sh, list, dx, dy, bt) { // pieces of its own picture, cut into one shared canvas
  const im = pimg(t25Im(q.n).c); if (!im || !list.length) return; const T = 170, L = BRK25.sheets; let A = L.length < 4 ? null : L.sort((a, b) => a.t - b.t)[0];
  if (!A) { const cv = document.createElement('canvas'); cv.width = cv.height = T * 3; L.push(A = { cv, t: 0 }); } else for (const p of BRK25.P) if (p.on && p.cv === A.cv) brk25Stoned(w, B, p);
  A.t = B.t + 1e4 * w.level; const g = A.cv.getContext('2d'), S = T25S[q.n], u = q.k / S.u, V = S.v[q.i], sx = (q.i % S.cols) * S.c[0], sy = ((q.i / S.cols) | 0) * S.c[1], z = h25At(rk.x, rk.y), mx = (sh.I.x0 + sh.I.x1) / 2;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, T * 3, T * 3); g.imageSmoothingQuality = 'high'; g.lineJoin = 'round';
  list.slice(0, 9).forEach((s, j) => { const W = s.x1 - s.x0, H = s.y1 - s.y0, e = Math.min(1, (T - 6) / W, (T - 6) / H), ox = (j % 3) * T + 3, oy = ((j / 3) | 0) * T + 3;
    g.setTransform(e, 0, 0, e, ox - s.x0 * e, oy - s.y0 * e); g.save(); brk25Path(g, s, 0.98, 0, 0); g.clip(); g.drawImage(im, sx + s.x0, sy + s.y0, W, H, s.x0, s.y0, W, H);
    g.globalCompositeOperation = 'source-atop'; g.lineWidth = 9 / e * 0.5; g.strokeStyle = 'rgba(0,0,0,.4)'; g.stroke(); g.restore();
    const p = brk25New(B); if (!p) return; const px = (s.cx - mx) * u, up = Math.max(4, (V[1] - s.cy) * u / V25.KZ * 0.9), a = B.rnd() * TAU, out = px / (rk.r || 1), v = brk25R(B, 50, 130);
    p.cv = A.cv; p.sx = ox; p.sy = oy; p.sw = W * e; p.sh = H * e; p.w = W * u; p.h = H * u; p.s = clamp(Math.sqrt(W * H) * u * 0.27, 3, 11); p.x = rk.x + px; p.y = rk.y + Math.sin(a) * rk.r * 0.3; p.z = z + up; p.z0 = up;
    p.vx = dx * v + out * 90 + Math.cos(a) * 30; p.vy = dy * v + Math.sin(a) * 60; p.vz = brk25R(B, 90, 270) * (0.6 + 0.5 * Math.min(1, up / 60)); p.va = brk25R(B, -5, 5); p.ice = q.n === 'fr-ice'; p.bt = bt; bt.n++; });
}
function brk25Spray(w, B, rk, n, dx, dy, bt, f) { // small stones thrown up with it
  if (!brk25Near(rk.x, rk.y, 260)) return; const ice = rk.t25.n === 'fr-ice', z = h25At(rk.x, rk.y);
  for (let i = 0; i < n; i++) { const p = brk25New(B); if (!p) return; const a = B.rnd() * TAU, v = brk25R(B, 40, 190) * f, e = rk.r * brk25R(B, 0.2, 0.8);
    Object.assign(p, brk25Stone(w, B, brk25R(B, 1.8, clamp(rk.r * 0.13, 3, 6.4)), ice)); p.x = rk.x + Math.cos(a) * e; p.y = rk.y + Math.sin(a) * e; p.z = z + brk25R(B, 5, rk.r * 0.8); p.vx = Math.cos(a) * v + dx * 60 * f; p.vy = Math.sin(a) * v + dy * 60 * f; p.vz = brk25R(B, 120, 360) * f; p.va = brk25R(B, -11, 11); p.ice = ice; p.bt = bt; bt.n++; }
}
function brk25Stoned(w, B, p) { p.cv = null; const o = brk25Stone(w, B, p.s, p.ice); p.n = o.n; p.i = o.i; p.k = o.k; } // a shard becomes a stone of its size where it lands (under its dust)
function brk25Pieces(w, B, dt) {
  for (const p of BRK25.P) { if (!p.on) continue; p.t += dt;
    if (p.st === 2) { const t = GT.map.get(p.key); if (!t || t.x25 !== p.tcv || p.t > 9) p.on = false; continue; } // its tile has it now
    const fl = h25At(p.x, p.y);
    if (p.st === 0) { p.vz -= BRK25.G * dt; const ox = p.x, oy = p.y; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.va * dt; const f2 = h25At(p.x, p.y);
      if (f2 > p.z + 14) { p.x = ox; p.y = oy; p.vx *= -0.35; p.vy *= -0.35; } // against a cliff
      else if (p.z <= f2 && p.vz < 0) { p.z = f2; if (p.hot) { p.st = 1; p.vx = p.vy = p.vz = 0; p.t = 0; continue; }
        if (p.cv) brk25Stoned(w, B, p); if (!p.nb++ && p.s > 4 && fx25On() && brk25Near(p.x, p.y, 60)) { const d = fx25Dust(p.x, p.y, p.s * 1.6, p.s * 4.5, 0.8, 0.45); d.vh = 12; }
        if (p.vz < -110) { p.vz *= p.ice ? -0.2 : -0.32; const k = p.ice ? 0.85 : 0.6; p.vx *= k; p.vy *= k; p.va *= 0.6; } else { p.vz = 0; p.st = 1; } }
      continue; }
    if (p.hot) { if (p.t > 6) { p.hot = false; brk25Rest(w, B, p); } continue; } // a drop of lava cools where it fell, into a stone
    const k = Math.exp(-(p.ice ? 1.7 : 7) * dt); p.vx *= k; p.vy *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z = h25At(p.x, p.y); // sliding, and rolling onto its foot
    p.a = Math.atan2(Math.sin(p.a), Math.cos(p.a)) * Math.exp(-9 * dt); void fl;
    if (p.vx * p.vx + p.vy * p.vy < 25 && Math.abs(p.a) < 0.05) brk25Rest(w, B, p); }
  for (let i = B.batch.length; i-- > 0;) { const b = B.batch[i]; b.t += dt; if (b.n > 0 && b.t < 2.6) continue; // everything lies: one new picture of the tiles round it
    for (const o of b.it) { b.x0 = Math.min(b.x0, o.x - 14); b.x1 = Math.max(b.x1, o.x + 14); b.y0 = Math.min(b.y0, o.y - 14); b.y1 = Math.max(b.y1, o.y + 14); }
    B.batch.splice(i, 1); brk25Stale(w, b.x0, b.y0, b.x1, b.y1); }
}
function brk25Litter(w, B, o) { if (B.added >= BRK25.LITTER) return; B.added++; o.b25 = true; t25Deco(w).litter.push(o); }
function brk25Rest(w, B, p) { // done moving: litter now
  p.a = 0; p.st = 2; p.t = 0; const o = { x: p.x, y: p.y, n: p.n, i: p.i, k: p.k }; brk25Litter(w, B, o); brk25Tile(w, p);
  if (p.bt) { p.bt.n--; if (B.batch.includes(p.bt)) { p.bt.it.push(o); return; } } brk25Stale(w, p.x - 12, p.y - 12, p.x + 12, p.y + 12);
}
function brk25Tile(w, p) { const S = GT.S; p.key = Math.floor(p.x / S) * 100003 + Math.floor((p.y - t25At(w, p.x, p.y) * T25R.K) / S); const t = GT.map.get(p.key); p.tcv = t && t.x25; }
function brk25Settle(w, B, o) { // a stone that is simply there (under the dust), shown live until its tile is baked
  const p = brk25New(B), it = { x: o.x, y: o.y, n: o.n, i: o.i, k: o.k }; brk25Litter(w, B, it); o.bt.it.push(it); if (!p) return; Object.assign(p, o); p.z = h25At(o.x, o.y); p.st = 2; p.bt = null; brk25Tile(w, p);
}
function brk25Stale(w, x0, y0, x1, y1) { // these tiles need a new picture
  if (!t25Ready(w) || GT.w !== w) return; const S = GT.S, z = t25At(w, (x0 + x1) / 2, (y0 + y1) / 2) * T25R.K;
  for (const t of GT.map.values()) if (t.x25 && (t.tx + 1) * S > x0 && t.tx * S < x1 && (t.ty + 1) * S > y0 - z - 10 && t.ty * S < y1 - z + 10) { t.stale = true; if (t.x25.gpu) { t.dig = t25Union(t.dig, [x0, y0, x1, y1]); if (t.x25.mk) t.x25.mk.old = true; } } // on the GPU: only this rectangle, with new masks
  if (GT.job && GT.job.t25) { GT.job.stale = true; if (GT.job.mk) GT.job.mk.old = true; }
}

/* ---------- trees, toadstools, plants ---------- */
const brk25Woody = o => !/fungus|resin/.test(o.n || 'p25-tree'), brk25High = o => brk25Woody(o) && o.h > 60;
function brk25Drop(L, i) { const o = L[i]; o.gone25 = true; L[i] = L[L.length - 1]; L.pop(); }
function brk25Fell(w, B, o, dx, dy, om, char) { // a tree breaks off near its foot and goes over along (dx, dy)
  const T = t25Deco(w).trees, i = T.indexOf(o); if (i < 0) return; brk25Drop(T, i); const n = o.n || 'p25-tree', z = h25At(o.x, o.y), S = T25S[n], V = S.v[o.i], q = o.k / S.u; o.brn = null;
  if (!brk25Woody(o)) { brk25Burst(w, B, o, n, z); return; }
  if (!brk25High(o)) { if (char) brk25Add(w, B, { kind: 1, n, i: o.i, q, x: o.x, y: o.y, z, y0: 0, y1: S.c[1], ch: 1 }); else brk25Wood(w, B, o, z, 4); brk25StaleTree(w, o, n); return; } // an old stump or a log
  const cut = Math.round(V[1] - brk25R(B, 7, 13) / q * V25.KZ);
  brk25Add(w, B, { kind: 1, n, i: o.i, q, x: o.x, y: o.y, z, y0: cut, y1: S.c[1], ch: char ? 1 : 0 }); // the stump
  brk25Fall(w, B, { n, i: o.i, q, x: o.x, y: o.y, z, len: o.h * o.k, y0: 0, y1: cut + 2, dx, dy, om, ch: char ? 1 : 0, tree: true });
  brk25Wood(w, B, o, z, 3); brk25StaleTree(w, o, n);
  if (brk25Near(o.x, o.y, 100)) AU.play('stonehit', 0, o.x, o.y);
}
function brk25StaleTree(w, o, n) { const s = T25S[n].s, q = o.k / s[2]; brk25Stale(w, o.x - s[3] * q, o.y - s[4] * q, o.x + (s[0] - s[3]) * q, o.y + (s[1] - s[4]) * q); }
function brk25Wood(w, B, o, z, n) { // splinters
  if (!brk25Kit(w).wood || !brk25Near(o.x, o.y, 150)) return;
  for (let i = 0; i < n; i++) { const p = brk25New(B); if (!p) return; const a = B.rnd() * TAU, v = brk25R(B, 30, 120); Object.assign(p, brk25Stone(w, B, brk25R(B, 3, 6), false, true)); p.x = o.x; p.y = o.y; p.z = z + 10; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v; p.vz = brk25R(B, 90, 240); p.va = brk25R(B, -9, 9); }
}
function brk25Burst(w, B, o, n, z) { // a toadstool or a lump of resin goes to pieces in its own colour
  const S = T25S[n], V = S.v[o.i], I = brk25Info(n, o.i), c = I ? I.col : [170, 150, 90], res = /resin/.test(n), q = o.k / S.u, lift = 1.5, H = o.h * o.k, near = fx25On() && brk25Near(o.x, o.y, 100);
  if (near) { if (!res) for (let i = 0; i < 9; i++) { const a = i * 2.4, v = brk25R(B, 10, 55), s = brk25R(B, 7, 13) * o.k, p = fx25Puff(o.x, o.y, H * brk25R(B, 0.5, 1), Math.cos(a) * v, Math.sin(a) * v, brk25R(B, 5, 40), brk25R(B, 1.6, 3.4), s, s * 2.6, Math.min(255, c[0] * lift + 30), Math.min(255, c[1] * lift + 30), Math.min(255, c[2] * lift + 20), 0.5); p.drag = 2; p.wind = 1; p.fin = 0.05; p.fout = 0.2; }
    for (let i = 0; i < 12; i++) { const a = B.rnd() * TAU, v = brk25R(B, 30, 130), p = fx25P(FX25_DROP, o.x, o.y, H * brk25R(B, 0.3, 0.9), Math.cos(a) * v, Math.sin(a) * v, brk25R(B, 40, 200), 2, brk25R(B, 1.4, 3), 1.2); p.r = c[0] * 1.1; p.g = c[1] * 1.1; p.b = c[2]; p.grav = 700; if (i < 4) p.splat = brk25R(B, 4, 8); } }
  if (!res && !o.burnt25) brk25Scar(B, 'spore', o.x, o.y, H * 0.75 + 14); void V; void q;
  brk25StaleTree(w, o, n);
}
function brk25Fall(w, B, f) { if (B.falls.length >= BRK25.FALLS) { f.th = 1.5; brk25Lay(w, B, f); return; } f.th = 0.03; f.nb = 0; const zt = h25At(f.x + f.dx * f.len, f.y + f.dy * f.len); f.end = clamp(Math.PI / 2 - Math.atan2(zt - f.z, f.len) - 0.05, 0.7, 2); B.falls.push(f); }
function brk25Falls(w, B, dt) {
  for (let i = B.falls.length; i-- > 0;) { const f = B.falls[i]; f.om += (f.tree ? 3.4 : 9) * Math.sin(Math.max(0.12, f.th)) * dt; f.th += f.om * dt;
    if (f.th < f.end) continue; f.th = f.end;
    if (f.tree && f.nb++ < 1 && f.om > 1.2) { f.om *= -0.16; if (fx25On() && brk25Near(f.x, f.y, 200)) for (let k = 0; k < 7; k++) { const e = f.len * (0.3 + 0.1 * k), d = fx25Dust(f.x + f.dx * e + brk25R(B, -8, 8), f.y + f.dy * e + brk25R(B, -8, 8), 9, brk25R(B, 24, 40), brk25R(B, 0.8, 1.6), 0.5); d.vh = 14; } if (brk25Near(f.x, f.y, 0)) AU.play('jumpland', 0, f.x, f.y); continue; }
    B.falls.splice(i, 1); brk25Lay(w, B, f); }
}
function brk25Lay(w, B, f) { brk25Add(w, B, { kind: f.tree ? 2 : 3, n: f.n, i: f.i, q: f.q, x: f.x, y: f.y, z: f.z, y0: f.y0, y1: f.y1, ch: f.ch, dx: f.dx, dy: f.dy, th: f.th, len: f.len }); }
function brk25Tip(g, f) { // the frame of a sprite that leans by th along (dx, dy): its up axis goes over, its width turns with it
  const c = Math.cos(f.th), s = Math.sin(f.th), Y = V25.KY, Z = V25.KZ, x = f.dx, y = f.dy;
  g.transform(1 - x * x + x * x * c, (-x * y + x * y * c) * Y + x * s * Z, -s * x / Z, -(s * y * Y - c * Z) / Z, 0, 0);
}
function brk25Pic(g, o, a) { // one cut sprite in an upright frame at its foot
  const S = T25S[o.n], V = S.v[o.i], cw = S.c[0], ch = S.c[1], sx = (o.i % S.cols) * cw, sy = ((o.i / S.cols) | 0) * ch, q = o.q, dx = -V[0] * q; if (o.y1 <= o.y0) return;
  const im = pimg(t25Im(o.n).c), ch1 = o.ch || 0; if (!im) return;
  const cut = o.y0 > 0 || o.y1 < ch, y = o.y0 > 0 ? o.y0 : o.y1; // splintered where it broke, the same teeth on both halves
  if (cut) { g.save(); g.beginPath(); const far = o.y0 > 0 ? ch + 9 : -9, N = 30, b = 7 / q; g.moveTo(-V[0] * q, (far - V[1]) * q); for (let i = 0; i <= N; i++) { const x = V[0] + (i - N / 2) / N * cw * 0.5, t = (t25Hash(i + o.i * 31, 5) - 0.5) * (i & 1 ? 2 : 0.7) * b * 0.8; if (!i) g.lineTo(-V[0] * q, (y - V[1]) * q); g.lineTo((x - V[0]) * q, (y + t - V[1]) * q); } g.lineTo((cw - V[0]) * q, (y - V[1]) * q); g.lineTo((cw - V[0]) * q, (far - V[1]) * q); g.closePath(); g.clip(); const m = Math.ceil(b); o = { ...o, y0: Math.max(0, o.y0 - (o.y0 > 0 ? m : 0)), y1: Math.min(ch, o.y1 + (o.y1 < ch ? m : 0)) }; }
  const hh = o.y1 - o.y0, dy1 = (o.y0 - V[1]) * q; if (a < 1) g.globalAlpha = a;
  if (ch1 < 1) g.drawImage(im, sx, sy + o.y0, cw, hh, dx, dy1, cw * q, hh * q);
  if (ch1 > 0) { const c = brk25Charred(o.n, o.i); if (c) { const e = c.width / cw; g.globalAlpha = a * ch1; g.drawImage(c, 0, o.y0 * e, cw * e, hh * e, dx, dy1, cw * q, hh * q); } }
  g.globalAlpha = 1; if (cut) g.restore();
}
function brk25Small(n, i, W) { const S = T25S[n], im = pimg(t25Im(n).c); if (!im) return null; const c = document.createElement('canvas'); c.width = W; c.height = Math.round(W * S.c[1] / S.c[0]); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, (i % S.cols) * S.c[0], ((i / S.cols) | 0) * S.c[1], S.c[0], S.c[1], 0, 0, c.width, c.height); return c; }
function brk25Charred(n, i) { // burnt black, most leaves gone
  const key = n + i; let c = BRK25.char.get(key); if (c !== undefined) return c; c = brk25Small(n, i, 320); if (!c) return null;
  const g = c.getContext('2d'), I = g.getImageData(0, 0, c.width, c.height), D = I.data, W = c.width;
  for (let p = 0; p < D.length; p += 4) { if (!D[p + 3]) continue; const r = D[p], gr = D[p + 1], b = D[p + 2], L = (r * 0.3 + gr * 0.55 + b * 0.15) * 0.3, x = (p / 4) % W, y = (p / 4 / W) | 0, leaf = gr > r * 1.04 && gr > b * 1.12;
    if (leaf && t25Noise(x / 7, y / 7) + 0.4 * t25Noise(x / 2.5, y / 2.5) < 0.98) { D[p + 3] = 0; continue; } D[p] = L * 1.08 + 5; D[p + 1] = L * 0.98 + 4; D[p + 2] = L * 0.92 + 4; }
  g.putImageData(I, 0, 0); if (BRK25.char.size > 9) BRK25.char.delete(BRK25.char.keys().next().value); BRK25.char.set(key, c); return c;
}
function brk25Sil(n, i) { // its soft dark shape, the shadow it lies in
  const key = n + i; let c = BRK25.sil.get(key); if (c) return c; c = brk25Small(n, i, 96); if (!c) return null; const g = c.getContext('2d'); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#060504'; g.fillRect(0, 0, 999, 999); BRK25.sil.set(key, c); return c;
}
function brk25FallDraw(f) { ctx.save(); v25Up(ctx, f.x, f.y, f.z); brk25Tip(ctx, f); brk25Pic(ctx, f, 1); ctx.restore(); }
function brk25DoneDraw(g, o) { // g: upright frame at the thing's foot
  if (o.kind > 1) { const c = brk25Sil(o.n, o.i); if (c) { const S = T25S[o.n], V = S.v[o.i], e = c.width / S.c[0]; g.save(); g.translate(3.5, 2.5); brk25Tip(g, o); g.globalAlpha = 0.5; g.drawImage(c, 0, o.y0 * e, c.width, (o.y1 - o.y0) * e, -V[0] * o.q, (o.y0 - V[1]) * o.q, S.c[0] * o.q, (o.y1 - o.y0) * o.q); g.restore(); } g.save(); brk25Tip(g, o); brk25Pic(g, o, 1); g.restore(); }
  else brk25Pic(g, o, 1);
}
function brk25Live(o) { ctx.save(); v25Up(ctx, o.x, o.y, o.z); brk25DoneDraw(ctx, o); ctx.restore(); }
function brk25Box(o) { const K = T25R.K, zy = o.y - o.z * K, S = T25S[o.n], R = o.kind > 1 ? o.len * 1.5 + 14 : Math.max(S.c[0] * o.q * 0.5, 10); return [o.x - R, zy - (o.kind > 1 ? R : (S.v[o.i][1] - o.y0) * o.q + 4), o.x + R, zy + (o.kind > 1 ? R : 20)]; }
function brk25Add(w, B, o) { // it stays: stamped into the tiles that show it, one tile a frame, and drawn live until then
  o.z = t25At(w, o.x, o.y); o.left = 0; B.done.push(o); if (B.done.length > BRK25.DONE) B.done.shift();
  if (GT.w !== w || !t25Ready(w)) return; const [x0, y0, x1, y1] = brk25Box(o), S = GT.S, P = GT.P;
  for (let ty = Math.floor((y0 - P) / S); ty <= Math.floor((y1 + P) / S); ty++) for (let tx = Math.floor((x0 - P) / S); tx <= Math.floor((x1 + P) / S); tx++) { const key = tx * 100003 + ty, t = GT.map.get(key); if (!t || !t.x25) continue;
    let q = B.st.get(key); if (!q || q.t !== t || q.cv !== t.x25) { if (q) for (const e of q.it) e.left--; B.st.set(key, q = { t, cv: t.x25, it: [], at: GT.frame }); } q.it.push(o); o.left++; }
}
function brk25Stamps(w, B) { // once a frame (brk25Queue)
  let n = 0; for (const [key, q] of B.st) { const t = GT.map.get(key), end = () => { for (const e of q.it) e.left--; B.st.delete(key); };
    if (t !== q.t || t.x25 !== q.cv) { end(); continue; } if (t.stale && GT.frame - q.at < 400) continue; if (n++) continue; // a new picture of that tile will have it
    const g = t.cv.getContext('2d'), k = t.k, x0 = t.tx * GT.S - GT.P, y0 = t.ty * GT.S - GT.P; for (const o of q.it) brk25Stamp(g, o, k, x0, y0); g.setTransform(1, 0, 0, 1, 0, 0); end(); }
}
function brk25Stamp(g, o, k, x0, y0) { g.setTransform(k, 0, 0, k / V25.KY, (o.x - x0) * k, (o.y - o.z * T25R.K - y0) * k); brk25DoneDraw(g, o); }
function brk25Ground(w, g, k, x0, y0, SZ) { // end of a tile's bake
  const B = w.brk25; if (!B || !B.done.length) return; g.imageSmoothingQuality = 'high';
  for (const o of B.done) { o.z = t25At(w, o.x, o.y); const b = brk25Box(o); if (b[2] > x0 && b[0] < x0 + SZ && b[3] > y0 && b[1] < y0 + SZ) brk25Stamp(g, o, k, x0, y0); } g.setTransform(1, 0, 0, 1, 0, 0);
}
function brk25Flatten(w, B, i, dx, dy, om) { // a fern or a tuft goes flat and stays flat
  const L = w.hv25.plants, o = L[i], S = T25S[o.n]; brk25Drop(L, i); const l = Math.hypot(dx, dy) || 1;
  brk25Fall(w, B, { n: o.n, i: o.i, q: o.k / S.u, x: o.x, y: o.y, z: h25At(o.x, o.y), len: o.h * o.k * 0.8, y0: 0, y1: S.c[1], dx: dx / l, dy: dy / l, om, ch: 0, tree: false });
}
function brk25Leaves(B, o, x, y, r) { if (!fx25On() || !brk25Near(o.x, o.y, 60) || B.rnd() < 0.4) return; for (let i = 0; i < 2; i++) { const a = Math.atan2(o.y - y, o.x - x) + brk25R(B, -0.6, 0.6), v = brk25R(B, 60, 190), p = fx25P(FX25_DROP, o.x, o.y, 8, Math.cos(a) * v, Math.sin(a) * v, brk25R(B, 60, 200), brk25R(B, 0.9, 1.8), brk25R(B, 1.2, 2.4), 1); p.r = 74; p.g = 88; p.b = 40; p.grav = 260; p.drag = 1.6; p.wind = 1; } }

/* fire */
function brk25Ignite(w, B, o) { if (o.brn || B.burn.length >= BRK25.BURN) return; o.brn = { t: 0, T: brk25R(B, 5, 8), e: 0 }; B.burn.push(o); }
function brk25Burning(w, B, dt) {
  for (let i = B.burn.length; i-- > 0;) { const o = B.burn[i], q = o.brn; if (!q || o.gone25) { B.burn.splice(i, 1); continue; } q.t += dt; const H = o.h * o.k, up = Math.min(1, q.t / 1.8);
    if (fx25On() && brk25Near(o.x, o.y, 120) && (q.e -= dt) <= 0) { q.e = 0.09; const f = B.rnd(), h = H * f * 0.85 * up, a = B.rnd() * TAU, s = (13 + H * 0.09) * brk25R(B, 0.6, 1.1) * (1 - f * 0.35), e = H * 0.13 * f, p = fx25P(FX25_FLAME, o.x + Math.cos(a) * e, o.y + 2, h, 0, 0, 12, brk25R(B, 0.6, 1.1), s, s * 0.5); p.fin = 0.15; p.fout = 0.5; p.ca = B.rnd() * FX25_FLM; p.v &= 1; p.cr = brk25R(B, 16, 23);
      if (B.rnd() < 0.5) fx25Ember(o.x, o.y, h, 10, 40, brk25R(B, 0.8, 1.7)); if (B.rnd() < 0.35) { const m = fx25Puff(o.x, o.y, H * up, brk25R(B, -6, 6), 0, brk25R(B, 30, 55), brk25R(B, 1.4, 2.4), 9, 30, 40, 37, 35, 0.42); m.wind = 1.2; m.fin = 0.2; m.fout = 0.3; } }
    if (q.t >= q.T) { B.burn.splice(i, 1); const a = B.rnd() < 0.5 ? brk25R(B, -0.6, 0.6) : Math.PI + brk25R(B, -0.6, 0.6); brk25Scar(B, w.pal.deco === 'frost' ? 'melt' : 'char', o.x, o.y, 34); brk25Fell(w, B, o, Math.cos(a), Math.sin(a), 0.4, true); brk25Smo(B, o.x, o.y, 14, 14); } }
}
function brk25Tree(o, z) { // t25Tree: a tree on fire
  const q = o.brn, n = o.n || 'p25-tree', S = T25S[n]; const f = { n, i: o.i, q: o.k / S.u, y0: 0, y1: S.c[1], ch: clamp((q.t - 0.5) / (q.T * 0.6), 0, 1) }, a = v25Fade(o, o.x, o.y - z * T25R.K, o.r + 12, o.h * o.k); ctx.save(); v25Up(ctx, o.x, o.y, z); brk25Pic(ctx, f, a); ctx.restore(); return true;
}
function brk25Fires(w, B) { // burning ground, and the flamethrower
  const D = t25Deco(w), H = w.hv25, frost = w.pal.deco === 'frost';
  for (const f of G.fires) { let q = B.fires.get(f); if (!q) { B.fires.set(f, q = { n: 0 }); brk25Scar(B, frost ? 'melt' : 'char', f.x, f.y, f.r * 1.3, true); }
    if (++q.n % 5 !== 1) continue; let ch = 0; const R = f.r * Math.min(1, 0.45 + q.n * 0.012), R2 = R * R;
    for (const o of D.trees) if (!o.brn && d2(o.x, o.y, f.x, f.y) < R2) { if (brk25Woody(o)) brk25Ignite(w, B, o); else { o.burnt25 = true; brk25Fell(w, B, o, 1, 0, 1); break; } }
    if (H) for (let i = H.plants.length; i-- > 0;) { const o = H.plants[i]; if (d2(o.x, o.y, f.x, f.y) < R2) { brk25Drop(H.plants, i); ch++; if (fx25On()) for (let k = 0; k < 3; k++) fx25Ember(o.x, o.y, 5, 6, 30, brk25R(B, 0.6, 1.3)); } }
    let k = 0; for (const o of D.litter) if (o.n !== 'hv-grass' || d2(o.x, o.y, f.x, f.y) > R2) D.litter[k++] = o; if (k < D.litter.length || ch) { D.litter.length = k; if (q.n % 20 === 1 || q.n > 40) brk25Stale(w, f.x - R, f.y - R, f.x + R, f.y + R); } }
  if (B.fires.size) for (const f of B.fires.keys()) if (!G.fires.includes(f)) { B.fires.delete(f); if (!frost) brk25Smo(B, f.x, f.y, f.r * 0.8, 16); }
  for (const b of BULLETS) if (b.on && b.flame && b.from === 0) { const o = brk25At(w, B, b.x, b.y, 12); if (o) { if (o.h * o.k < 60 && w.hv25) { const i = w.hv25.plants.indexOf(o); if (i >= 0) { brk25Drop(w.hv25.plants, i); if (fx25On()) fx25Ember(o.x, o.y, 5, 6, 30, 1); continue; } } if (brk25Woody(o)) brk25Ignite(w, B, o); else brk25Fell(w, B, o, 1, 0, 1); } }
}

/* heavies, walkers and rovers go through whatever grows */
function brk25Grid(w, B) { // plants and trees by 128-unit cell; what is gone stays in it, marked
  if (B.grid) return B.grid; const M = B.grid = new Map(), put = o => { const k = ((o.x / 128) | 0) + ((o.y / 128) | 0) * 4096; let c = M.get(k); if (!c) M.set(k, c = []); c.push(o); }; for (const o of t25Deco(w).trees) put(o); if (w.hv25) for (const o of w.hv25.plants) put(o); return M;
}
function brk25At(w, B, x, y, r) { const M = brk25Grid(w, B); for (let cy = ((y - r) / 128) | 0; cy <= (((y + r) / 128) | 0); cy++) for (let cx = ((x - r) / 128) | 0; cx <= (((x + r) / 128) | 0); cx++) { const c = M.get(cx + cy * 4096); if (c) for (const o of c) if (!o.gone25 && d2(o.x, o.y, x, y) < r * r) return o; } return null; }
const brk25Heavy = a => (a.d.hvy || a.type === 'brute' || a.type === 'charger' || a.type === 'titan') && !a.colo && !a.d.fly && !a.under;
function brk25Crushers() { return G.aliens.some(brk25Heavy) || (G.walkers && G.walkers.length) || (G.rovers && G.rovers.length); }
function brk25Crush(w, B) {
  const run = (u, r) => { const ox = u.b25x, oy = u.b25y; u.b25x = u.x; u.b25y = u.y; if (ox === undefined) return; const dx = u.x - ox, dy = u.y - oy, l = Math.hypot(dx, dy); if (l < 1.5 || l > 400 || !brk25Near(u.x, u.y, 500)) return;
    for (let n = 0; n < 6; n++) { const o = brk25At(w, B, u.x, u.y, r); if (!o) return; const sx = (o.x - u.x) / r * 0.5, sy = (o.y - u.y) / r * 0.5, i = w.hv25 ? w.hv25.plants.indexOf(o) : -1;
      if (i >= 0) brk25Flatten(w, B, i, dx / l + sx, dy / l + sy, 4); else { const d = Math.hypot(dx / l + sx, dy / l + sy) || 1; brk25Fell(w, B, o, (dx / l + sx) / d, (dy / l + sy) / d, 1.3, false); } } };
  for (const a of G.aliens) if (brk25Heavy(a)) run(a, a.r * 0.85 + 3); for (const a of G.walkers || []) run(a, 22); for (const a of G.rovers || []) run(a, 20);
}

/* ---------- scars ---------- */
function brk25Scar(B, k, x, y, r, hot) { // hot: burnt by a fire, not just a blast
  addScar({ k: 25, b25: k, hot, x, y, r, rot: B.rnd() * TAU, v: (B.rnd() * 3) | 0 }); }
function brk25Mark(g, s) { // t25Scar
  const c = brk25Patch(s.b25, s.v), R = s.r * 1.3; g.save(); g.translate(s.x, s.y); g.rotate(s.rot); g.globalAlpha = s.b25 === 'earth' ? 0.9 : s.b25 === 'melt' ? 0.88 : s.b25 === 'spore' ? 0.5 : s.hot ? 0.95 : 0.7; g.drawImage(c, -R, -R, R * 2, R * 2); g.restore(); g.globalAlpha = 1;
}
function brk25Patch(k, v) { // earth: dark soil thrown out in rays; melt: snow gone, wet ground; char: burnt moss
  const c = BRK25.marks.get(k + v); if (c) return c; while (!brk25PatchStep(k, v, 256)); return BRK25.marks.get(k + v);
}
function brk25PatchStep(k, v, rows) { // so many rows more; true when it is done
  const key = k + v, N = 256; if (BRK25.marks.has(key)) return true; let J = BRK25.making.get(key); if (!J) BRK25.making.set(key, J = { I: new ImageData(N, N), y: 0 });
  const I = J.I, D = I.data, yy = Math.min(N, J.y + rows), o = v * 37 + (k === 'melt' ? 200 : k === 'char' ? 400 : k === 'spore' ? 600 : 0), sm = t25Sm;
  for (let y = J.y; y < yy; y++) for (let x = 0; x < N; x++) { const p = (x + y * N) * 4, u = (x + 0.5) / N * 2 - 1, w = (y + 0.5) / N * 2 - 1, d = Math.hypot(u, w), a = Math.atan2(w, u), fine = t25Noise(x / 3 + o, y / 3), mid = t25Noise(x / 11 + o, y / 11 + 9), big = t25Noise(x / 34 + o, y / 34 + 5); let al, r, gr, b;
    if (k === 'earth') { const ca = Math.cos(a), sa = Math.sin(a), ray = t25Noise(ca * 7 + o, sa * 7 + 20) * 0.65 + t25Noise(ca * 19 + o, sa * 19 + 50) * 0.35, len = 0.42 + ray * 0.62, body = 1 - sm(len * 0.62, len, d + (mid - 0.5) * 0.12), clod = sm(0.58, 0.7, fine * 0.6 + mid * 0.5) * (1 - sm(len * 0.9, len * 1.25, d)); al = Math.max(body * (0.4 + 0.6 * sm(0.4, 0.75, fine * 0.7 + mid * 0.5)), clod * 0.85) * (1 - sm(0.9, 1, d)); const q = 0.62 + fine * 0.55 + (mid - 0.5) * 0.5; r = 86 * q; gr = 68 * q; b = 54 * q; }
    else if (k === 'melt') { const e = 0.66 + (big - 0.5) * 0.7 + (mid - 0.5) * 0.25; al = (1 - sm(e - 0.05, e + 0.09, d)) * (0.9 - 0.25 * sm(0.55, 0.8, mid)); const q = 0.7 + fine * 0.45, wet = sm(0.45, 0.7, big); r = 44 * q * (1 - wet * 0.35); gr = 43 * q * (1 - wet * 0.25); b = 42 * q; al *= 1 - sm(0.9, 1, d); }
    else if (k === 'spore') { const ca = Math.cos(a), sa = Math.sin(a), len = 0.45 + 0.6 * t25Noise(ca * 6 + o, sa * 6 + 20); al = (sm(0.5, 0.75, fine * 0.7 + mid * 0.45) * 0.75 + 0.28) * (1 - sm(len * 0.35, len, d)) * (1 - sm(0.9, 1, d)); const q = 0.85 + fine * 0.3; r = 196 * q; gr = 172 * q; b = 112 * q; }
    else { // burnt to the roots in patches, singed brown round them, pale ash in between
      const e = 0.62 + (big - 0.5) * 0.7 + (mid - 0.5) * 0.45, burnt = 1 - sm(e - 0.3, e, d + (fine - 0.5) * 0.18), singe = 1 - sm(e, e + 0.2, d + (fine - 0.5) * 0.3), ash = sm(0.56, 0.8, mid + (fine - 0.5) * 0.5) * burnt; al = Math.max(burnt * (0.62 + 0.34 * sm(0.3, 0.6, fine * 0.6 + mid * 0.5)), singe * 0.55) * (1 - sm(0.88, 1, d));
      r = 84 + (24 - 84) * burnt + ash * 92; gr = 56 + (19 - 56) * burnt + ash * 88; b = 26 + (15 - 26) * burnt + ash * 82; }
    D[p] = r; D[p + 1] = gr; D[p + 2] = b; D[p + 3] = Math.max(0, Math.min(1, al)) * 255; }
  J.y = yy; if (yy < N) return false; const c = document.createElement('canvas'); c.width = c.height = N; c.getContext('2d').putImageData(I, 0, 0); BRK25.making.delete(key); BRK25.marks.set(key, c); return true;
}
function brk25Smo(B, x, y, r, T) { if (B.smo.length >= BRK25.SMOKE) B.smo.shift(); const s = { x, y, r, t: 0, T, e: B.rnd() * 0.3, p: [] }; for (let i = 0; i < 9; i++) { const a = B.rnd() * TAU, d = Math.sqrt(B.rnd()) * r; s.p.push([x + Math.cos(a) * d, y + Math.sin(a) * d, brk25R(B, 1.5, 4), B.rnd() * 9]); } B.smo.push(s); }
function brk25Smoulder(w, B, dt) {
  for (let i = B.smo.length; i-- > 0;) { const s = B.smo[i]; s.t += dt; if (s.t > s.T) { B.smo.splice(i, 1); continue; } if ((s.e -= dt) > 0 || !fx25On() || !brk25Near(s.x, s.y, 60)) continue; const f = 1 - s.t / s.T; s.e = 0.3 + 0.5 * (1 - f); const p = s.p[(B.rnd() * 9) | 0];
    if (B.rnd() < 0.7) fx25Ember(p[0], p[1], 2, 3, 22, brk25R(B, 0.9, 1.8)); if (B.rnd() < 0.55) { const m = fx25Puff(p[0], p[1], 2, 0, 0, brk25R(B, 12, 22), brk25R(B, 2, 3.4), 4, brk25R(B, 15, 24), 92, 88, 82, 0.2 * (0.4 + f)); m.wind = 1; m.fin = 0.25; m.fout = 0.3; } }
}
function brk25Lava(w, B, x, y, r) { // a blast by a lava crack throws glowing drops
  let near = 1e9, px = 0, py = 0; for (const c of w.cracks) { if (d2(c.x, c.y, x, y) > (c.r + r + 60) ** 2) continue; for (const l of c.lines) for (let k = 0; k < l.length; k += 2) { const d = d2(l[k], l[k + 1], x, y); if (d < near) { near = d; px = l[k]; py = l[k + 1]; } } }
  for (const o of w.pools) { const d = Math.max(0, Math.hypot(o.x - x, o.y - y) - o.r * 0.7) ** 2; if (d < near) { near = d; px = o.x; py = o.y; } }
  if (near > (r * 0.7 + 12) ** 2 || !brk25Near(x, y, 200)) return; const z = h25At(px, py);
  for (let i = 0, n = Math.min(22, 9 + r / 8); i < n; i++) { const p = brk25New(B); if (!p) return; const a = B.rnd() * TAU, v = brk25R(B, 30, 210); Object.assign(p, brk25Stone(w, B, brk25R(B, 2, 4.6), false)); p.hot = true; p.x = px + Math.cos(a) * 8; p.y = py + Math.sin(a) * 8; p.z = z + 4; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v; p.vz = brk25R(B, 170, 420); }
  if (fx25On()) fx25Light(px, py, 20, r * 1.6, 1, 0.5, 0.18, 1.2, 0.5, false);
}

/* ---------- drawing ---------- */
function brk25Piece(p) {
  if (p.cv) { ctx.save(); v25Up(ctx, p.x, p.y, p.z); ctx.rotate(p.a); ctx.drawImage(p.cv, p.sx, p.sy, p.sw, p.sh, -p.w / 2, -p.h / 2, p.w, p.h); ctx.restore(); }
  else if (p.hot) { const s = lightSprite('255,150,50'), c = p.st ? Math.max(0, 1 - p.t / 6) : 1, r = p.s; ctx.save(); v25Up(ctx, p.x, p.y, p.z);
    if (p.st) { brk25Cell(p, 0.35 + 0.65 * (1 - c)); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = c * c; ctx.drawImage(s, -r * 1.9, -r * 1.3, r * 3.8, r * 2.3); ctx.drawImage(s, -r * 0.8, -r * 0.6, r * 1.6, r); }
    else { ctx.rotate(Math.atan2(-p.vz * V25.KZ + p.vy * V25.KY, p.vx)); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(s, -r * 3.4, -r * 1.2, r * 4.8, r * 2.4); ctx.drawImage(s, -r, -r * 0.6, r * 2, r * 1.2); }
    ctx.restore(); }
  else { ctx.save(); v25Up(ctx, p.x, p.y, p.z); brk25Cell(p, 1);
    if (p.ice && p.st < 2) { const f = Math.sin(p.t * 23 + p.ph); if (f > 0.75) { ctx.globalCompositeOperation = 'lighter'; const r = p.s * 1.7 * (f - 0.5); ctx.drawImage(lightSprite('215,240,255'), -r, -p.s * 0.6 - r, r * 2, r * 2); } } ctx.restore(); }
}
function brk25Cell(p, a) { // a sheet cell turned about its middle, inside an upright frame
  const S = T25S[p.n], im = pimg(t25Im(p.n).c); if (!im) return; const V = S.v[p.i], q = p.k / S.u, cw = S.c[0], ch = S.c[1], m = p.s * 0.5; ctx.save(); if (p.a) { ctx.translate(0, -m); ctx.rotate(p.a); ctx.translate(0, m); } if (a < 1) ctx.globalAlpha = a; ctx.drawImage(im, (p.i % S.cols) * cw, ((p.i / S.cols) | 0) * ch, cw, ch, -V[0] * q, -V[1] * q, cw * q, ch * q); ctx.restore();
}
function brk25Queue(w, vis) { // t25Queue
  const B = w.brk25; if (!B) return; brk25Stamps(w, B); const sh = lightSprite('0,0,0');
  for (const p of BRK25.P) if (p.on && vis(p.x, p.y, 40)) { if (p.st === 0 && !p.hot) { const r = p.s * 1.3; ctx.globalAlpha = 0.4; ctx.drawImage(sh, p.x - r, p.y + v25Lift(h25At(p.x, p.y)) - r * 0.7, r * 2, r * 1.4); ctx.globalAlpha = 1; } V25Q.add(p.y + (p.st ? 0 : 6), brk25Piece, p); }
  for (const f of B.falls) if (vis(f.x, f.y, f.len + 30)) V25Q.add(f.y + Math.max(0, f.dy) * f.len * 0.3 * Math.sin(f.th), brk25FallDraw, f);
  for (const o of B.done) if (o.left > 0 && vis(o.x, o.y, 160)) V25Q.add(o.kind > 1 ? o.y - 30 : o.y, brk25Live, o);
}
function brk25Lights(L, gg, w, vis) { // t25Lights: gg = glow map, additive
  const B = w.brk25; if (!B) return; const K = T25R.K, s = lightSprite('255,120,40'), t = G.t;
  for (const o of B.burn) if (vis(o.x, o.y, 160)) L(o.x, o.y - o.t25z * K, 190, '255,140,60', 0.55 + 0.1 * Math.sin(t * 13 + o.x));
  for (const m of B.smo) if (vis(m.x, m.y, m.r)) { const f = 1 - m.t / m.T; for (const p of m.p) { const a = f * (0.3 + 0.3 * Math.sin(t * 2.2 + p[3])), r = p[2] * 1.6; if (a <= 0.02) continue; gg.globalAlpha = a; gg.drawImage(s, p[0] - r, p[1] + v25Lift(t25At(w, p[0], p[1])) - r * 0.7, r * 2, r * 1.4); } }
  for (const p of BRK25.P) if (p.on && p.hot && vis(p.x, p.y, 40)) { const c = p.st ? Math.max(0, 1 - p.t / 5) : 1, r = p.s * 2.2; gg.globalAlpha = c * 0.8; gg.drawImage(s, p.x - r, p.y + v25Lift(p.z) - r, r * 2, r * 2); }
  gg.globalAlpha = 1;
}
