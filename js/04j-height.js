/* 2.5D height: the ground heightfield and the rules that use it (shared contract with the terrain art, js/07o-terrain25.js).
   Everything here is off unless the 2.5D switch is on (is25d()); with it off w.h25 is null and every hook returns at once,
   so today's flat game plays exactly as before.

   Data (built by genHeight25 at the end of genWorld, own RNG, so the flat layout never shifts):
     w.h25 = { cell: 8, nx, ny, H: Float32Array (ground height, world units, 0 = normal ground, + up, - trench/crater),
               M: Uint8Array (1 = steep cliff cell), cliffs: [{ pts, h, bb }], ramps: [{ x, y, ang, w, len, h }],
               trenches: [{ pts, w, d }], craters: [{ x, y, r, d }] }
   Readers: h25At(x, y) (bilinear height), h25Cliff(x, y), h25Solid(x, y, r), h25Los(...), h25Crater(x, y, r, d)
   (digs and calls window.h25Changed(x, y, r) when the art defines it). Entity height: e.z = height above local ground. */
const H25 = {
  CELL: 8,
  CLIFF: 20,      // a step bigger than this between neighbouring cells is a cliff: blocks movement and shots
  EYE: 18,        // eye / muzzle height above the ground for sight lines
  FLOW: 32,       // flow-field cell for bugs routing round cliffs
  flow: null,     // { nx, ny, D: Uint16Array, cx, cy, t }
};
function is25d() {
  if (typeof window === 'undefined') return false;
  if (window.D25 && typeof window.D25.on === 'boolean') return window.D25.on; // the camera thread's switch wins
  if (window.__25d != null) return !!window.__25d;
  try { if (/[?&]25d\b/.test(location.search)) return true; if (localStorage.getItem('liberty.25d') === '1') return true; } catch (e) { }
  return false;
}
function h25W() { return G.world && G.world.h25; }

/* ---------- generation ---------- */
function h25Clear(w) { // key points features must keep away from: [x, y, r, soft]; soft ones may sit on top of a plateau, just not on its edge
  const out = [[w.start.x, w.start.y, 60], [w.extract.x, w.extract.y, w.extract.r || 120]];
  for (const t of w.terminals || []) out.push([t.x, t.y, 60]);
  for (const n of w.nests || []) out.push([n.x, n.y, (n.creepR || 160) * 0.8]);
  for (const c of w.caches || []) out.push([c.x, c.y, 24, 1]);
  for (const p of w.props || []) out.push([p.x, p.y, 34, 1]);
  for (const q of w.pois || []) out.push([q.x, q.y, 74, 1]);
  for (const o of w.outposts || []) out.push([o.x, o.y, 160]);
  for (const k of ['gen', 'den', 'post', 'clutch', 'roost', 'heart', 'evac', 'camp', 'colo']) { const o = w[k]; if (o && o.x != null) out.push([o.x, o.y, 120]); }
  for (const c of w.cells || []) if (c && c.x != null) out.push([c.x, c.y, 60]);
  if (w.sabotage) for (const o of w.sabotage.nodes || []) out.push([o.x, o.y, 140]);
  if (w.evac && w.evac.pad) out.push([w.evac.pad.x, w.evac.pad.y, 120]);
  return out;
}
function h25PtInPoly(x, y, pts) {
  let ins = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
function h25SegDist(x, y, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, t = clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1);
  return Math.hypot(x - ax - dx * t, y - ay - dy * t);
}
function h25PolyDist(x, y, pts, closed) {
  let m = 1e9; const n = pts.length;
  for (let i = 0; i < n - (closed ? 0 : 1); i++) { const a = pts[i], b = pts[(i + 1) % n]; m = Math.min(m, h25SegDist(x, y, a[0], a[1], b[0], b[1])); }
  return m;
}
function genHeight25(w, level) {
  w.h25 = null;
  if (!is25d()) return null;
  const rnd = mulberry32((level * 7919) ^ 0x25d25d), C = H25.CELL;
  const nx = Math.ceil(w.W / C) + 1, ny = Math.ceil(w.H / C) + 1;
  const hf = w.h25 = { cell: C, nx, ny, H: new Float32Array(nx * ny), M: new Uint8Array(nx * ny), cliffs: [], ramps: [], trenches: [], craters: [] };
  const keep = h25Clear(w), ash = w.pal && w.pal.deco === 'ash';
  const nearKey = (x, y, pad) => keep.some(k => d2(x, y, k[0], k[1]) < (k[2] + pad) ** 2);
  const hardNear = (x, y, pad) => keep.some(k => !k[3] && d2(x, y, k[0], k[1]) < (k[2] + pad) ** 2);
  const rockNear = (x, y, pad) => w.rocks.some(rk => d2(x, y, rk.x, rk.y) < (rk.r + pad) ** 2);

  // plateaus: a stepped cliff all round, reached by ramps
  const plN = (ash ? 5 : 3) + ((rnd() * 2) | 0);
  for (let t = 0; t < 1500 && hf.cliffs.length < plN; t++) {
    const f = 1 - t / 1500 * 0.5; // smaller and tighter the longer it takes to find room
    const R = (150 + rnd() * 150) * f, cx = R + 120 + rnd() * (w.W - 2 * R - 240), cy = R + 120 + rnd() * (w.H - 2 * R - 240);
    if (hardNear(cx, cy, R + 90 * f)) continue;
    if (hf.cliffs.some(c => d2(cx, cy, c.x, c.y) < (R + c.R + 200 * f) ** 2)) continue;
    const n = 24, a0 = rnd() * TAU, pts = [], rad = [];
    let s = 1; for (let k = 0; k < n; k++) { s = clamp(s + (rnd() - 0.5) * 0.28, 0.72, 1.12); rad.push(s); }
    // boulders and small sites must end up clear of the edge: pull the outline in where one sits on it
    const inWay = []; for (const rk of w.rocks) if (d2(rk.x, rk.y, cx, cy) < (R * 1.2 + rk.r + 30) ** 2) inWay.push([rk.x, rk.y, rk.r + 24]);
    for (const k of keep) if (k[3] && d2(k[0], k[1], cx, cy) < (R * 1.2 + k[2] + 20) ** 2) inWay.push([k[0], k[1], k[2] + 12]);
    const shape = () => { pts.length = 0; for (let k = 0; k < n; k++) { const a = a0 + k / n * TAU, r = R * (rad[k] * 0.7 + rad[(k + 1) % n] * 0.15 + rad[(k + n - 1) % n] * 0.15); pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
    let hit = null;
    for (let it = 0; it < 40; it++) {
      shape(); hit = inWay.find(q => h25PolyDist(q[0], q[1], pts, true) < q[2]); if (!hit) break;
      const ha = Math.atan2(hit[1] - cy, hit[0] - cx), wd = Math.max(0.3, Math.atan2(hit[2], Math.hypot(hit[0] - cx, hit[1] - cy)) + 0.15);
      for (let k = 0; k < n; k++) if (Math.abs(angDiff(a0 + k / n * TAU, ha)) < wd) rad[k] *= 0.93;
    }
    if (hit || rad.some(v => v < 0.42)) continue;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    const h = Math.round(40 + rnd() * 50);
    const cl = { x: cx, y: cy, R, pts, h, bb: [x0, y0, x1, y1] };
    // ramps: 1-2, each from outside ground up onto the top
    const ramps = [];
    for (let k = 0, tries = 0; k < 2 && tries < 40; tries++) {
      const ang = rnd() * TAU, len = Math.max(110, h * 1.6), wd = 92 + rnd() * 26;
      let er = R * 0.3; while (er < R * 1.4 && h25PtInPoly(cx + Math.cos(ang) * er, cy + Math.sin(ang) * er, pts)) er += 4; // edge along this bearing
      const ex = cx + Math.cos(ang) * er, ey = cy + Math.sin(ang) * er;
      const ox = ex + Math.cos(ang) * len * 0.8, oy = ey + Math.sin(ang) * len * 0.8; // outer foot
      if (ramps.some(r => Math.abs(angDiff(r.ang, ang)) < 1.2)) continue;
      if (rockNear(ox, oy, wd * 0.6) || rockNear((ex + ox) / 2, (ey + oy) / 2, wd * 0.6) || rockNear(ex - Math.cos(ang) * 20, ey - Math.sin(ang) * 20, wd * 0.45) || nearKey(ox, oy, 30) || nearKey((ex + ox) / 2, (ey + oy) / 2, wd * 0.5) || nearKey(ex, ey, wd * 0.5)) continue;
      if (ox < 60 || oy < 60 || ox > w.W - 60 || oy > w.H - 60) continue;
      ramps.push({ x: (ex + ox) / 2 - Math.cos(ang) * len * 0.1, y: (ey + oy) / 2 - Math.sin(ang) * len * 0.1, ang: ang + Math.PI, w: wd, len, h, ex, ey, ox, oy }); k++;
    }
    if (!ramps.length) continue;
    hf.cliffs.push(cl); for (const r of ramps) { r.top = cl; hf.ramps.push(r); }
  }
  // trenches: sunken lanes with walkable sides, cover from flat fire
  const trN = (ash ? 5 : 3) + ((rnd() * 2) | 0);
  for (let t = 0; t < 600 && hf.trenches.length < trN; t++) {
    let x = 200 + rnd() * (w.W - 400), y = 200 + rnd() * (w.H - 400), a = rnd() * TAU;
    const d = Math.round(24 + rnd() * 16), wd = Math.round(Math.max(64, d * 1.5 + 20 + rnd() * 16)), pts = [[x, y]];
    const open = (px, py) => px > 120 && py > 120 && px < w.W - 120 && py < w.H - 120 && !nearKey(px, py, wd * 0.6) && !rockNear(px, py, wd * 0.5 + 2)
      && !hf.cliffs.some(c => d2(px, py, c.x, c.y) < (c.R * 1.15 + wd + 20) ** 2) && !hf.ramps.some(r => d2(px, py, r.ox, r.oy) < (wd + 60) ** 2);
    if (!open(x, y)) continue;
    for (let k = 4 + ((rnd() * 4) | 0); k > 0; k--) {
      let ok = false;
      for (let q = 0; q < 8 && !ok; q++) {
        const b = a + (rnd() - 0.5) * (0.7 + q * 0.2), l = 80 + rnd() * 60;
        ok = true; for (let j = 1; j <= 6 && ok; j++) ok = open(x + Math.cos(b) * l * j / 6, y + Math.sin(b) * l * j / 6);
        if (ok) { a = b; x += Math.cos(a) * l; y += Math.sin(a) * l; pts.push([x, y]); }
      }
      if (!ok) break;
    }
    if (pts.length < 4) continue;
    if (hf.trenches.some(tr => tr.pts.some(p => pts.some(q => d2(p[0], p[1], q[0], q[1]) < 200 ** 2)))) continue;
    hf.trenches.push({ pts, w: wd, d });
  }
  h25Stamp(w, hf);
  const G0 = G.world; G.world = w; // the queries below read G.world
  // a plateau nobody can climb is only scenery that swallows bugs: check from the drop zone and level it
  h25FlowBuild(w.start.x, w.start.y);
  const cut = hf.cliffs.filter(c => !h25Reach(c.x, c.y));
  if (cut.length) {
    hf.cliffs = hf.cliffs.filter(c => !cut.includes(c)); hf.ramps = hf.ramps.filter(r => !cut.includes(r.top));
    hf.H.fill(0); h25Stamp(w, hf);
  }
  for (const o of w.samples || []) h25Free(o, 11);
  for (const c of w.caches || []) h25Free(c, 14);
  G.world = G0; H25.flow = null;
  return hf;
}
function h25Reach(x, y) { const fl = H25.flow, F = H25.FLOW; return fl.D[clamp((x / F) | 0, 0, fl.nx - 1) + clamp((y / F) | 0, 0, fl.ny - 1) * fl.nx] < 65535; }
function h25Stamp(w, hf) {
  const { H, nx, ny } = hf, C = hf.cell;
  for (const cl of hf.cliffs) {
    const [x0, y0, x1, y1] = cl.bb;
    for (let gy = Math.max(0, (y0 / C) | 0); gy <= Math.min(ny - 1, Math.ceil(y1 / C)); gy++)
      for (let gx = Math.max(0, (x0 / C) | 0); gx <= Math.min(nx - 1, Math.ceil(x1 / C)); gx++)
        if (h25PtInPoly(gx * C, gy * C, cl.pts)) H[gx + gy * nx] = cl.h;
  }
  for (const r of hf.ramps) { // linear rise from the outer foot (0) to just inside the edge (h)
    const ux = Math.cos(r.ang), uy = Math.sin(r.ang), ix = r.ex + ux * 6, iy = r.ey + uy * 6; // ang points up the ramp (inward)
    const L = Math.hypot(ix - r.ox, iy - r.oy), R0 = L + r.w;
    for (let gy = Math.max(0, ((r.y - R0) / C) | 0); gy <= Math.min(ny - 1, Math.ceil((r.y + R0) / C)); gy++)
      for (let gx = Math.max(0, ((r.x - R0) / C) | 0); gx <= Math.min(nx - 1, Math.ceil((r.x + R0) / C)); gx++) {
        const px = gx * C - r.ox, py = gy * C - r.oy, al = px * ux + py * uy, ac = Math.abs(-px * uy + py * ux);
        if (al < -8 || al > L || ac > r.w / 2) continue;
        const k = gx + gy * nx; H[k] = Math.max(H[k], r.h * clamp(al / L, 0, 1));
      }
  }
  for (const tr of hf.trenches) {
    const half = tr.w / 2, side = Math.max(tr.d * 0.6, half * 0.55);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of tr.pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    tr.bb = [x0 - half, y0 - half, x1 + half, y1 + half];
    for (let gy = Math.max(0, ((y0 - half) / C) | 0); gy <= Math.min(ny - 1, Math.ceil((y1 + half) / C)); gy++)
      for (let gx = Math.max(0, ((x0 - half) / C) | 0); gx <= Math.min(nx - 1, Math.ceil((x1 + half) / C)); gx++) {
        const dd = h25PolyDist(gx * C, gy * C, tr.pts, false); if (dd >= half) continue;
        const f = dd < half - side ? 1 : (half - dd) / side, s = f * f * (3 - 2 * f), k = gx + gy * nx;
        H[k] = Math.min(H[k], -tr.d * s);
      }
  }
  for (const c of w.craters || []) { const d = Math.min(12, c.r * 0.14); if (d > 2) h25Bowl(hf, c.x, c.y, c.r, d, false); }
  h25Mask(hf, 0, 0, nx - 1, ny - 1);
}
/* recompute the cliff mask in a cell rectangle (inclusive) */
function h25Mask(hf, gx0, gy0, gx1, gy1) {
  const { H, M, nx, ny } = hf, T = H25.CLIFF;
  gx0 = Math.max(0, gx0); gy0 = Math.max(0, gy0); gx1 = Math.min(nx - 1, gx1); gy1 = Math.min(ny - 1, gy1);
  for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
    const k = gx + gy * nx, h = H[k];
    M[k] = (gx > 0 && Math.abs(h - H[k - 1]) > T) || (gx < nx - 1 && Math.abs(h - H[k + 1]) > T)
      || (gy > 0 && Math.abs(h - H[k - nx]) > T) || (gy < ny - 1 && Math.abs(h - H[k + nx]) > T) ? 1 : 0;
  }
}
function h25Bowl(hf, x, y, r, d, rim) {
  const C = hf.cell, R = r * (rim ? 1.3 : 1), { H, nx, ny } = hf;
  const gx0 = Math.max(0, ((x - R) / C) | 0), gy0 = Math.max(0, ((y - R) / C) | 0), gx1 = Math.min(nx - 1, Math.ceil((x + R) / C)), gy1 = Math.min(ny - 1, Math.ceil((y + R) / C));
  for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
    const t = Math.hypot(gx * C - x, gy * C - y) / r, k = gx + gy * nx;
    if (t < 1) H[k] = Math.max(-70, H[k] - d * (1 - t * t));
    else if (rim && t < 1.3) H[k] += d * 0.22 * Math.sin((t - 1) / 0.3 * Math.PI);
  }
  return [gx0, gy0, gx1, gy1];
}

/* ---------- queries ---------- */
function h25At(x, y) {
  const hf = h25W(); if (!hf) return 0;
  const C = hf.cell, fx = clamp(x / C, 0, hf.nx - 1.001), fy = clamp(y / C, 0, hf.ny - 1.001), gx = fx | 0, gy = fy | 0, tx = fx - gx, ty = fy - gy, H = hf.H, k = gx + gy * hf.nx;
  return (H[k] * (1 - tx) + H[k + 1] * tx) * (1 - ty) + (H[k + hf.nx] * (1 - tx) + H[k + hf.nx + 1] * tx) * ty;
}
function h25Cliff(x, y) {
  const hf = h25W(); if (!hf) return false;
  const gx = Math.round(x / hf.cell), gy = Math.round(y / hf.cell);
  if (gx < 0 || gy < 0 || gx >= hf.nx || gy >= hf.ny) return false;
  return hf.M[gx + gy * hf.nx] === 1;
}
/* a body of radius r standing at x, y touches a cliff */
function h25Solid(x, y, r) {
  if (!h25W()) return false;
  if (h25Cliff(x, y)) return true;
  const q = (r || 0) * 0.7;
  return q > 1 && (h25Cliff(x + q, y) || h25Cliff(x - q, y) || h25Cliff(x, y + q) || h25Cliff(x, y - q));
}
/* does a straight walk from a to b cross a cliff? */
function h25LineBlocked(x0, y0, x1, y1) {
  if (!h25W()) return false;
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 6);
  for (let i = 1; i < n; i++) if (h25Cliff(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return true;
  return false;
}
/* sight line between two absolute heights: blocked where the ground rises above the line */
function h25Los(x0, y0, z0, x1, y1, z1) {
  const hf = h25W(); if (!hf) return true;
  const d = Math.hypot(x1 - x0, y1 - y0); if (d < 24) return true;
  const n = Math.ceil(d / 8);
  for (let i = 1; i < n; i++) {
    const f = i / n; if (f * d < 10 || (1 - f) * d < 10) continue;
    if (h25At(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f) > z0 + (z1 - z0) * f + 1) return false;
  }
  return true;
}
function h25Eye(x, y, up) { return h25At(x, y) + (up == null ? H25.EYE : up); }
function h25LosPts(x0, y0, x1, y1) { return h25Los(x0, y0, h25Eye(x0, y0), x1, y1, h25Eye(x1, y1)); }
/* how much higher a is than b (positive = a looks down on b) */
function h25Above(ax, ay, bx, by) { return h25W() ? h25At(ax, ay) - h25At(bx, by) : 0; }

/* ---------- digging ---------- */
function h25Crater(x, y, r, d) {
  const hf = h25W(); if (!hf || r < 4 || d <= 0) return;
  const [gx0, gy0, gx1, gy1] = h25Bowl(hf, x, y, r, d, true);
  h25Mask(hf, gx0 - 1, gy0 - 1, gx1 + 1, gy1 + 1);
  hf.craters.push({ x, y, r, d }); if (hf.craters.length > 400) hf.craters.splice(0, 100);
  H25.flow = null; // ground changed: rebuild the bugs' routes
  if (typeof window !== 'undefined' && typeof window.h25Changed === 'function') window.h25Changed(x, y, r * 1.3);
}

/* ---------- movement ---------- */
/* after a body moved from (ox, oy): undo the part of the move that walks into a cliff (slide along it if it can) */
function h25Step(e, ox, oy, r) {
  if (!h25W() || !h25Solid(e.x, e.y, r)) return false;
  if (h25Solid(ox, oy, r)) { h25Free(e, r); return true; } // already embedded (a crater dug under it, a spawn): step out
  const nx = e.x, ny = e.y;
  if (!h25Solid(nx, oy, r)) { e.y = oy; return true; }
  if (!h25Solid(ox, ny, r)) { e.x = ox; return true; }
  e.x = ox; e.y = oy; return true;
}
/* move a body standing in a cliff to the nearest free ground on its own level */
function h25Free(e, r) {
  if (!h25Solid(e.x, e.y, r)) return;
  const h0 = h25At(e.x, e.y);
  let best = null, bs = 1e9;
  for (let d = 6; d <= 60 && !best; d += 6) for (let k = 0; k < 12; k++) {
    const a = k / 12 * TAU, x = e.x + Math.cos(a) * d, y = e.y + Math.sin(a) * d;
    if (h25Solid(x, y, r)) continue;
    const s = d + Math.abs(h25At(x, y) - h0) * 0.5;
    if (s < bs) { bs = s; best = [x, y]; }
  }
  if (best) { e.x = best[0]; e.y = best[1]; }
}

/* ---------- bug routes round cliffs: a flow field towards the player ---------- */
function h25FlowBuild(tx, ty) {
  const hf = h25W(), F = H25.FLOW, w = G.world, nx = Math.ceil(w.W / F), ny = Math.ceil(w.H / F);
  let fl = H25.flow;
  if (!fl || fl.w !== w) {
    fl = H25.flow = { w, nx, ny, D: new Uint16Array(nx * ny), S: new Uint8Array(nx * ny), Q: new Int32Array(nx * ny), cx: -1, cy: -1, t: 0 };
    for (let gy = 0; gy < ny; gy++) for (let gx = 0; gx < nx; gx++) { const x = gx * F + F / 2, y = gy * F + F / 2; fl.S[gx + gy * nx] = h25Solid(x, y, 10) || rockHit(x, y, 9) ? 1 : 0; }
  }
  const cx = clamp((tx / F) | 0, 0, nx - 1), cy = clamp((ty / F) | 0, 0, ny - 1);
  fl.cx = cx; fl.cy = cy; fl.t = G.t;
  const { D, S, Q } = fl; D.fill(65535);
  let h = 0, tl = 0; const s0 = cx + cy * nx; D[s0] = 0; Q[tl++] = s0;
  while (h < tl) {
    const k = Q[h++], gx = k % nx, gy = (k / nx) | 0, d = D[k] + 1, hk = h25At(gx * F + F / 2, gy * F + F / 2);
    const nb = [gx > 0 ? k - 1 : -1, gx < nx - 1 ? k + 1 : -1, gy > 0 ? k - nx : -1, gy < ny - 1 ? k + nx : -1];
    for (const m of nb) {
      if (m < 0 || D[m] <= d || S[m]) continue;
      const mx = (m % nx) * F + F / 2, my = ((m / nx) | 0) * F + F / 2;
      if (Math.abs(h25At(mx, my) - hk) > H25.CLIFF * 2.2) continue; // a whole cliff between two free cells
      D[m] = d; Q[tl++] = m;
    }
  }
}
/* next point for a ground unit chasing (tx, ty) when a cliff is in the way; null = walk straight / use the local search */
function h25FlowNext(a, tx, ty) {
  if (!h25W() || !h25LineBlocked(a.x, a.y, tx, ty)) return null;
  const F = H25.FLOW, fl0 = H25.flow;
  if (!fl0 || G.t - fl0.t > 0.5 || fl0.cx !== clamp((tx / F) | 0, 0, fl0.nx - 1) || fl0.cy !== clamp((ty / F) | 0, 0, fl0.ny - 1)) {
    if (!fl0 || G.t - fl0.t > 0.12) h25FlowBuild(tx, ty);
  }
  const fl = H25.flow, { nx, ny, D } = fl, gx = clamp((a.x / F) | 0, 0, nx - 1), gy = clamp((a.y / F) | 0, 0, ny - 1), k = gx + gy * nx;
  let best = -1, bd = D[k];
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
    if (!ox && !oy) continue;
    const x = gx + ox, y = gy + oy; if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
    const m = x + y * nx;
    if (ox && oy && (fl.S[gx + ox + gy * nx] || fl.S[gx + (gy + oy) * nx])) continue; // no diagonal corner cuts
    if (D[m] < bd) { bd = D[m]; best = m; }
  }
  if (best < 0) return null;
  return { x: (best % nx) * F + F / 2, y: ((best / nx) | 0) * F + F / 2 };
}
