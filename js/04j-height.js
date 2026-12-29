/* 2.5D height: the ground heightfield and the rules that use it (shared contract with the terrain art, js/07o-terrain25.js).
   Everything here is off unless h25Want() says yes (the 2.5D view, docs/25d.md); with it off w.h25 is null and every hook returns at once,
   so today's flat game plays exactly as before.

   Data (built by genHeight25 at the end of genWorld, own RNG, so the flat layout never shifts):
     w.h25 = { cell: 8, nx, ny, H: Float32Array (ground height, world units, 0 = normal ground, + up, - trench/crater),
               M: Uint8Array (1 = steep cliff cell), C: Uint8Array (distance to the nearest cliff cell in quarter units, up to 63), cliffs: [{ pts, h, bb }], ramps: [{ x, y, ang, w, len, h }],
               trenches: [{ pts, w, d }], craters: [{ x, y, r, d }] }
   Readers: h25At(x, y) (bilinear height), h25Cliff(x, y), h25Solid(x, y, r), h25Los(...), h25Crater(x, y, r, d)
   (digs and calls window.h25Changed(x, y, r) when the art defines it). Entity height: e.z = height above local ground. */
const H25 = {
  CELL: 8,
  CLIFF: 20,      // a step bigger than this between neighbouring cells is a cliff: blocks movement and shots
  EYE: 18,        // eye / muzzle height above the ground for sight lines
  FLOW: 24,       // flow-field cell for units routing round cliffs (js/04m-movers25.js)
  flow: null,     // the last field built by h25FlowBuild: { nx, ny, D: Uint16Array (65535 = no way), x, y }
  climb: false,   // set while 04b-navigation plans for a unit that ignores cliffs
};
/* Heights are built when: window.__25d says so (tests, debugging), ?h25 is in the address, or the 2.5D view is on (js/01b-view25d.js) for an
   ash planet and the terrain art is loaded (it defines window.h25Changed): never cliffs that nobody can see. */
const H25_ASK = (() => { try { return new URLSearchParams(location.search).has('h25'); } catch (e) { return false; } })();
const h25Kit = w => typeof T25_KITS !== 'undefined' && w.pal && T25_KITS[w.pal.deco] || null; // the planet's 2.5D ground (07o)
function h25Want(w) {
  if (window.__25d != null) return !!window.__25d;
  return H25_ASK || (V25.on && !!h25Kit(w) && typeof window.h25Changed === 'function');
}
function h25W() { return G.world && G.world.h25; }

/* ---------- generation ---------- */
function h25Clear(w) { // key points features must keep away from: [x, y, r, soft]; soft ones may sit on top of a plateau, just not on its edge
  const out = [[w.start.x, w.start.y, 60], [w.extract.x, w.extract.y, w.extract.r || 120]];
  if (w.arena) out.push([w.arena.x, w.arena.y, w.arena.R]); // 06f: level ground for the boss
  for (const t of w.terminals || []) out.push([t.x, t.y, 60]);
  for (const n of w.nests || []) out.push([n.x, n.y, (n.creepR || 160) * 0.8]);
  for (const c of w.caches || []) out.push([c.x, c.y, 24, 1]);
  for (const m of w.maws || []) out.push([m.x, m.y, 150]); // sinkholes: never on a ramp or up on top
  for (const q of w.pools || []) out.push([q.x, q.y, (q.r || 60) + 20]); // acid pools stay on level ground
  for (const q of w.vents || []) out.push([q.x, q.y, 80]); // geysers too
  for (const p of w.props || []) out.push([p.x, p.y, 34, 1]);
  for (const q of w.pois || []) out.push([q.x, q.y, 74, 1]);
  for (const o of w.outposts || []) out.push([o.x, o.y, Math.max(160, (o.R || 0) * 1.42 + 30)]);
  if (w.blackbox) out.push([w.blackbox.x, w.blackbox.y, 24, 1]);
  for (const k of ['gen', 'den', 'post', 'clutch', 'roost', 'heart', 'evac', 'camp', 'colo']) { const o = w[k]; if (o && o.x != null) out.push([o.x, o.y, 120]); }
  for (const q of mxKeep(w)) out.push([q[0], q[1], q[2]]); // 06f
  for (const c of w.cells || []) if (c && c.x != null) out.push([c.x, c.y, 60]);
  if (w.sabotage) for (const o of w.sabotage.nodes || []) out.push([o.x, o.y, 140]);
  if (w.evac && w.evac.pad) {
    out.push([w.evac.pad.x, w.evac.pad.y, 120]);
    const P = w.evac.path || []; // the colonists' road stays level
    for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k <= 8; k++) out.push([lerp(P[i].x, P[i + 1].x, k / 8), lerp(P[i].y, P[i + 1].y, k / 8), 56]);
  }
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
  if (!h25Want(w)) return null;
  const rnd = mulberry32((level * 7919) ^ 0x25d25d), C = H25.CELL;
  const nx = Math.ceil(w.W / C) + 1, ny = Math.ceil(w.H / C) + 1;
  const hf = w.h25 = { cell: C, nx, ny, H: new Float32Array(nx * ny), M: new Uint8Array(nx * ny), C: new Uint8Array(nx * ny).fill(255), cliffs: [], ramps: [], trenches: [], craters: [] };
  const keep = h25Clear(w), ash = w.pal && w.pal.deco === 'ash', kit = V25.on && h25Kit(w);
  const nearKey = (x, y, pad) => keep.some(k => d2(x, y, k[0], k[1]) < (k[2] + pad) ** 2);
  const hardNear = (x, y, pad) => keep.some(k => !k[3] && d2(x, y, k[0], k[1]) < (k[2] + pad) ** 2);
  const rockNear = (x, y, pad) => w.rocks.some(rk => d2(x, y, rk.x, rk.y) < (rk.r + pad) ** 2);

  // plateaus: a stepped cliff all round, reached by ramps
  const plN = (kit ? kit.plateaus || 3 : ash ? 5 : 3) + ((rnd() * 2) | 0);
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
      if (ramps.some(r => Math.abs(angDiff(r.ang, ang + Math.PI)) < 1.2)) continue;
      if (rockNear(ox, oy, wd * 0.6) || rockNear((ex + ox) / 2, (ey + oy) / 2, wd * 0.6) || rockNear(ex - Math.cos(ang) * 20, ey - Math.sin(ang) * 20, wd * 0.45) || nearKey(ox, oy, 30) || nearKey((ex + ox) / 2, (ey + oy) / 2, wd * 0.5) || nearKey(ex, ey, wd * 0.5)) continue;
      if (ox < 60 || oy < 60 || ox > w.W - 60 || oy > w.H - 60) continue;
      ramps.push({ x: (ex + ox) / 2 - Math.cos(ang) * len * 0.1, y: (ey + oy) / 2 - Math.sin(ang) * len * 0.1, ang: ang + Math.PI, w: wd, len, h, ex, ey, ox, oy }); k++;
    }
    if (!ramps.length) continue;
    hf.cliffs.push(cl); for (const r of ramps) { r.top = cl; hf.ramps.push(r); }
  }
  // trenches: sunken lanes with walkable sides, cover from flat fire
  const trN = (kit ? kit.trenches || 3 : ash ? 5 : 3) + ((rnd() * 2) | 0);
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
  h25FlowBuild(w.start.x, w.start.y, 1); // for the big bodies too
  const cut = hf.cliffs.filter(c => !h25Reach(c.x, c.y));
  if (cut.length) {
    hf.cliffs = hf.cliffs.filter(c => !cut.includes(c)); hf.ramps = hf.ramps.filter(r => !cut.includes(r.top));
    hf.H.fill(0); h25Stamp(w, hf); h25FlowReset();
  }
  for (const o of w.samples || []) h25Free(o, 11);
  h25FlowBuild(w.start.x, w.start.y);
  const fl = H25.flow, onWay = (x, y) => fl.D[((x / H25.FLOW) | 0) + ((y / H25.FLOW) | 0) * fl.nx] < 65535;
  for (const c of w.caches || []) { // a cache wedged between a cliff and a rock slides out to the nearest spot you can walk to
    h25Free(c, 14); if (onWay(c.x, c.y)) continue;
    for (let i = 1, x = c.x, y = c.y; i < 160; i++) {
      const a = i * 2.4, d = 6 + i * 1.6, cx = clamp(x + Math.cos(a) * d, 60, w.W - 60), cy = clamp(y + Math.sin(a) * d, 60, w.H - 60);
      if (onWay(cx, cy) && !h25Solid(cx, cy, 24) && !w.rocks.some(r => d2(cx, cy, r.x, r.y) < (r.r + 24) ** 2)) { c.x = cx; c.y = cy; break; }
    }
  }
  for (const q of w.pois || []) for (const o of q.shells || []) h25Free(o, 14);
  if (w.blackbox) h25Free(w.blackbox, 14);
  G.world = G0; H25.flow = null;
  return hf;
}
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
/* distance to the nearest cliff cell, up to CLR_R cells away, for a cell rectangle (its margin included) */
const CLR_R = 8, CLR_D = new Uint8Array((CLR_R * 2 + 1) ** 2);
for (let y = -CLR_R; y <= CLR_R; y++) for (let x = -CLR_R; x <= CLR_R; x++) CLR_D[x + CLR_R + (y + CLR_R) * (CLR_R * 2 + 1)] = Math.min(255, Math.round(Math.hypot(x, y) * H25.CELL * 4));
function h25Clearance(hf, gx0, gy0, gx1, gy1) {
  const { M, C, nx, ny } = hf, P = CLR_R, W = P * 2 + 1;
  gx0 = Math.max(0, gx0 - P); gy0 = Math.max(0, gy0 - P); gx1 = Math.min(nx - 1, gx1 + P); gy1 = Math.min(ny - 1, gy1 + P);
  for (let gy = gy0; gy <= gy1; gy++) C.fill(255, gx0 + gy * nx, gx1 + 1 + gy * nx);
  for (let my = Math.max(0, gy0 - P); my <= Math.min(ny - 1, gy1 + P); my++) for (let mx = Math.max(0, gx0 - P); mx <= Math.min(nx - 1, gx1 + P); mx++) {
    if (!M[mx + my * nx]) continue;
    const x0 = Math.max(gx0, mx - P), x1 = Math.min(gx1, mx + P);
    for (let y = Math.max(gy0, my - P); y <= Math.min(gy1, my + P); y++) for (let x = x0, q = x0 - mx + P + (y - my + P) * W, k = x0 + y * nx; x <= x1; x++, q++, k++) if (CLR_D[q] < C[k]) C[k] = CLR_D[q];
  }
}
/* recompute the cliff mask in a cell rectangle (inclusive); true if any cliff cell appeared or went */
function h25Mask(hf, gx0, gy0, gx1, gy1) {
  const { H, M, nx, ny } = hf, T = H25.CLIFF;
  let ch = false;
  gx0 = Math.max(0, gx0); gy0 = Math.max(0, gy0); gx1 = Math.min(nx - 1, gx1); gy1 = Math.min(ny - 1, gy1);
  for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
    const k = gx + gy * nx, h = H[k], m0 = M[k];
    M[k] = (gx > 0 && Math.abs(h - H[k - 1]) > T) || (gx < nx - 1 && Math.abs(h - H[k + 1]) > T)
      || (gy > 0 && Math.abs(h - H[k - nx]) > T) || (gy < ny - 1 && Math.abs(h - H[k + nx]) > T) ? 1 : 0;
    if (M[k] !== m0) ch = true;
  }
  if (ch) h25Clearance(hf, gx0, gy0, gx1, gy1);
  return ch;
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
/* distance to the nearest cliff (0 in one, 63 = none near) */
function h25Clr(x, y) {
  const hf = h25W(); if (!hf) return 63;
  const G8 = hf.cell, fx = clamp(x / G8, 0, hf.nx - 1.001), fy = clamp(y / G8, 0, hf.ny - 1.001), gx = fx | 0, gy = fy | 0, tx = fx - gx, ty = fy - gy, C = hf.C, k = gx + gy * hf.nx;
  return ((C[k] * (1 - tx) + C[k + 1] * tx) * (1 - ty) + (C[k + hf.nx] * (1 - tx) + C[k + hf.nx + 1] * tx) * ty) / 4;
}
/* how far a body of radius r keeps from a cliff: it may lean over a little, and the biggest walkers still fit up a ramp */
function h25Need(r) { return r > 36 ? r * 0.7 : clamp((r || 0) * 0.7, 4, 20); }
/* a body of radius r standing at x, y touches a cliff */
function h25Solid(x, y, r) { return !!h25W() && h25Clr(x, y) < h25Need(r); }
/* does a straight walk from a to b cross a cliff? */
function h25LineBlocked(x0, y0, x1, y1) {
  if (!h25W()) return false;
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.ceil(d / 6));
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
  const rc = s25Bowl(hf, x, y, r, d); if (!rc) return; // 04l-shots25: capped, and never too steep to climb out of
  const [gx0, gy0, gx1, gy1] = rc;
  if (h25Mask(hf, gx0 - 1, gy0 - 1, gx1 + 1, gy1 + 1)) h25FlowDug(x, y, r * 1.3); // new cliffs: units route round them
  hf.craters.push({ x, y, r, d }); if (hf.craters.length > 400) hf.craters.splice(0, 100);
  bodiesWake(x, y, r * 1.3); // bodies lying there drop into it (04k)
  if (H25D.hf === hf) h25Shade(hf, gx0 - 1, gy0 - 1, gx1 + 1, gy1 + 1);
  if (typeof window !== 'undefined' && typeof window.h25Changed === 'function') window.h25Changed(x, y, r * 1.3);
}

/* ---------- movement ---------- */
/* after a body moved from (ox, oy): keep it off the cliffs. It slides along the face, whatever way the face runs. */
function h25Step(e, ox, oy, r) {
  if (!h25W()) return false;
  const need = h25Need(r), d = Math.hypot(e.x - ox, e.y - oy), n = Math.max(1, Math.ceil(d / 5));
  if (n < 3 && h25Clr(e.x, e.y) >= need) return false;
  if (h25Clr(ox, oy) < need - 3) { // already embedded (a crater dug under it, a spawn): step out
    if (h25Clr(e.x, e.y) < need) h25Free(e, r);
    return true;
  }
  const dx = (e.x - ox) / n, dy = (e.y - oy) / n;
  let x = ox, y = oy, hit = false;
  for (let i = 0; i < n; i++) { // fast bodies go in short steps, so nothing jumps a thin wall
    let nx = x + dx, ny = y + dy, c = h25Clr(nx, ny);
    if (c < need) {
      hit = true;
      for (let k = 0; k < 3 && c < need; k++) { // push straight out from the face
        const gx = h25Clr(nx + 4, ny) - h25Clr(nx - 4, ny), gy = h25Clr(nx, ny + 4) - h25Clr(nx, ny - 4), gl = Math.hypot(gx, gy);
        if (gl < 0.05) break;
        nx += gx / gl * (need - c + 0.1); ny += gy / gl * (need - c + 0.1); c = h25Clr(nx, ny);
      }
      if (c < need - 2 || (h25LineBlocked(x, y, nx, ny) && h25Clr((x + nx) / 2, (y + ny) / 2) < need - 2)) break; // a corner: stay put. (The cliff mask alone is too coarse: a small body at its legal distance can stand in a cell that rounds to cliff.)
    }
    x = nx; y = ny;
  }
  if (hit) { e.x = x; e.y = y; }
  return hit;
}
/* move a body standing in a cliff to the nearest free ground on its own level (low = the height it fell from: look below that) */
function h25Free(e, r, low) {
  const need = h25Need(r);
  if (!h25W() || h25Clr(e.x, e.y) >= need) return;
  const h0 = h25At(e.x, e.y);
  let bx = 0, by = 0, bs = 1e9;
  for (let d = 6; d <= 120 && bs >= 200; d += 6) for (let k = 0; k < 16; k++) {
    const a = k / 16 * TAU, x = e.x + Math.cos(a) * d, y = e.y + Math.sin(a) * d, w = G.world;
    if (x < r || y < r || x > w.W - r || y > w.H - r || h25Clr(x, y) < need || rockHit(x, y, r * 0.8)) continue;
    const h = h25At(x, y), s = d + (low != null ? (h > low - 10 ? 200 : 0) : Math.abs(h - h0) * 0.5);
    if (s < bs) { bs = s; bx = x; by = y; }
  }
  if (bs < 1e9) { e.x = bx; e.y = by; }
}
function hAt(x, y) { return h25At(x, y); } // the name the camera contract uses (docs/25d.md)

/* ---------- stand-in look ---------- */
/* until the terrain art draws height: hill shading over the flat ground (called at the end of drawGround). One texel per cell. */
const H25D = { cv: null, hf: null };
function h25Shade(hf, gx0, gy0, gx1, gy1) {
  const { H, M, nx, ny } = hf, g = H25D.cv.getContext('2d');
  gx0 = Math.max(0, gx0); gy0 = Math.max(0, gy0); gx1 = Math.min(nx - 1, gx1); gy1 = Math.min(ny - 1, gy1); if (gx1 < gx0 || gy1 < gy0) return; // a blast outside the map (the out-of-bounds strike)
  const w = gx1 - gx0 + 1, im = g.createImageData(w, gy1 - gy0 + 1);
  for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
    const k = gx + gy * nx, dx = H[gx < nx - 1 ? k + 1 : k] - H[gx ? k - 1 : k], dy = H[gy < ny - 1 ? k + nx : k] - H[gy ? k - nx : k];
    const v = clamp((-dx * 0.6 - dy * 0.8) * -4 + H[k] * 0.9, -170, 150), o = ((gx - gx0) + (gy - gy0) * w) * 4; // lit from the top left
    im.data[o] = im.data[o + 1] = im.data[o + 2] = v > 0 ? 255 : 0; im.data[o + 3] = M[k] ? (v > 0 ? 60 : 215) : Math.abs(v) * (v > 0 ? 0.45 : 0.95);
  }
  g.putImageData(im, gx0, gy0);
}
function drawH25(L, T, R, B) {
  const hf = h25W(); if (!hf || typeof window.h25Changed === 'function') return;
  if (H25D.hf !== hf) { H25D.hf = hf; H25D.cv = document.createElement('canvas'); H25D.cv.width = hf.nx; H25D.cv.height = hf.ny; h25Shade(hf, 0, 0, hf.nx, hf.ny); }
  const C = hf.cell, x0 = clamp(Math.floor(L / C), 0, hf.nx - 2), y0 = clamp(Math.floor(T / C), 0, hf.ny - 2), x1 = clamp(Math.ceil(R / C) + 1, x0 + 1, hf.nx), y1 = clamp(Math.ceil(B / C) + 1, y0 + 1, hf.ny);
  ctx.drawImage(H25D.cv, x0, y0, x1 - x0, y1 - y0, (x0 - 0.5) * C, (y0 - 0.5) * C, (x1 - x0) * C, (y1 - y0) * C);
}
