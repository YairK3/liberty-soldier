/* The Tithe (machine faction) baker: Bailiff, Shear, Assessor (+ Prime), Levy, Lien, their wrecks, the Collector dropship,
   fabricators (building live/dead, vent hatches, concrete pad) and the Levy rocket.
   Every model is a set of analytic height primitives (ellipsoid caps, capsules, bevelled boxes, bevelled polygon slabs, discs)
   in the unit's own frame (+x forward, +y its right, z up, in drawn world units), rotated to each atlas angle and THEN lit in
   screen space (key light top-left), so the light never turns with the sprite. Per pixel: union of primitive tops -> height,
   normal from finite differences inside the winning primitive, material with weathering (chipped paint, bare-steel edges,
   rust streaks, scratches, tarnished brass with verdigris, grime in cavities), multi-radius AO, soft self-shadow marched
   toward the light, sun + sky + bounce, GGX-ish specular, environment reflection, filmic tone map. Rendered at 2x and
   box-filtered down. Emissive parts also go into a grayscale glow mask (half resolution). Ground shadows are separate,
   low-res atlases (cast shadow marched over the ground plane + a soft contact blob), so the game can offset them for height.
   Usage: node tools/bake/run.mjs tithe parts=bailiff,shear,assessor,prime,levy,lien,wrecks,ship,fab,vent,pad,rocket [preview=1]
   Layout constants live in tithe.json (written with every run, merged by key at runtime in js/07g-paint-tithe.js). */
function CORE() {
  const TAU = Math.PI * 2;
  const L = (() => { const l = [-0.6, -0.8, 0.9], n = Math.hypot(...l); return l.map(v => v / n); })();
  const HV = (() => { const h = [L[0], L[1], L[2] + 1], n = Math.hypot(...h); return h.map(v => v / n); })();
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vn(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  const fbm = (x, y, s, o = 3) => { let t = 0, a = 1, n = 0; for (let i = 0; i < o; i++) { t += vn(x, y, s + i * 31) * a; n += a; a *= 0.5; x *= 2.03; y *= 2.03; } return t / n; };
  const lin = c => c.map(v => Math.pow(v, 2.2));
  const hex = h => lin([parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255]);

  // ---------- materials: albedo (linear), rough, metal, emissive (linear), weathering class ----------
  const M = {
    gun: { c: hex('#50575d'), r: 0.42, m: 0.5, w: 'paint' },     // gunmetal-painted armour
    gun2: { c: hex('#3e454c'), r: 0.45, m: 0.55, w: 'paint' },   // darker gunmetal
    hull: { c: hex('#4c4f49'), r: 0.5, m: 0.4, w: 'paint' },     // olive-grey hull paint (dropship, fab)
    oxide: { c: hex('#7d3a29'), r: 0.62, m: 0.2, w: 'paint' },   // red-oxide primer / Tithe livery
    brass: { c: hex('#b38a40'), r: 0.3, m: 0.9, w: 'brass' },    // oxidised brass (ledger plates, bands)
    steel: { c: hex('#8a9096'), r: 0.28, m: 0.92, w: 'steel' },
    heat: { c: hex('#6a5548'), r: 0.34, m: 0.85, w: 'steel' },    // heat-stained exhaust steel
    blade: { c: hex('#a7aeb4'), r: 0.16, m: 0.95, w: 'steel' },
    dark: { c: hex('#1b1d20'), r: 0.55, m: 0.45, w: 'grime' },  // joints, hoses, recesses
    black: { c: hex('#0d0e10'), r: 0.7, m: 0.2, w: 'grime' },
    rubber: { c: hex('#1a1a1b'), r: 0.88, m: 0.02, w: 'grime' },
    concrete: { c: hex('#77746d'), r: 0.85, m: 0, w: 'concrete' },
    yellow: { c: hex('#c39a2a'), r: 0.6, m: 0.1, w: 'paint' },   // hazard paint
    bone: { c: hex('#b8ae92'), r: 0.6, m: 0.1, w: 'paint' },      // stencil paint
    eye: { c: hex('#2a0604'), r: 0.05, m: 0.2, e: [2.1, 0.13, 0.06], w: 'glass' },
    eyeDim: { c: hex('#2a0604'), r: 0.05, m: 0.2, e: [0.9, 0.08, 0.04], w: 'glass' },
    amber: { c: hex('#3a1a04'), r: 0.1, m: 0.2, e: [2.6, 1.0, 0.18], w: 'glass' },
    core: { c: hex('#4a1a04'), r: 0.15, m: 0.1, e: [3.0, 1.15, 0.22], w: 'glass' },
    hot: { c: hex('#3a0a04'), r: 0.2, m: 0.5, e: [2.6, 0.35, 0.1], w: 'glass' },
    molten: { c: hex('#5a1a04'), r: 0.3, m: 0.1, e: [1.5, 0.36, 0.06], w: 'glass' },
    lens: { c: hex('#101418'), r: 0.04, m: 0.4, w: 'glass' },
  };
  const MN = Object.keys(M);
  const NONE = -1e9;

  // ---------- primitives: { bx, by, br, mat, o, h(x,y) -> z | NONE, uv?(x,y) } ----------
  function ell(cx, cy, cz, a, b, c, rot = 0, mat = 'gun', o = {}) {
    const cr = Math.cos(rot), sr = Math.sin(rot), p = o.p || 2, q = o.q || 0.5;
    return { bx: cx, by: cy, br: Math.max(a, b) * 1.05, mat, o, uv(x, y) { const dx = x - cx, dy = y - cy; return [(dx * cr + dy * sr) / a, (-dx * sr + dy * cr) / b]; },
      mm(x, y) { const [u, v] = this.uv(x, y); return o.mat(u, v, u * u + v * v, x, y); },
      h(x, y) { const [u, v] = this.uv(x, y); const r = p === 2 ? u * u + v * v : Math.pow(Math.abs(u), p) + Math.pow(Math.abs(v), p); if (r >= 1) return NONE;
        let z = cz + c * Math.pow(1 - r, q); if (o.det) z += o.det(u, v, r, x, y); return z; } };
  }
  function cap(x0, y0, z0, x1, y1, z1, r0, r1, mat = 'dark', o = {}) {
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-6;
    return { bx: (x0 + x1) / 2, by: (y0 + y1) / 2, br: Math.sqrt(l2) / 2 + Math.max(r0, r1) + 0.5, mat, o,
      uv(x, y) { let t = ((x - x0) * dx + (y - y0) * dy) / l2; return [t, ((x - x0) * -dy + (y - y0) * dx) / Math.sqrt(l2)]; },
      mm(x, y) { const [t, d] = this.uv(x, y); return o.mat(t, d, x, y); },
      h(x, y) { let t = ((x - x0) * dx + (y - y0) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = x0 + dx * t - x, py = y0 + dy * t - y, d2 = px * px + py * py, r = r0 + (r1 - r0) * t;
        if (d2 >= r * r) return NONE; let z = z0 + (z1 - z0) * t + Math.sqrt(r * r - d2) * (o.flat || 1); if (o.det) z += o.det(t, Math.sqrt(d2) / r, x, y); return z; } };
  }
  function box(cx, cy, ztop, hx, hy, bv, rot = 0, mat = 'gun', o = {}) {
    const cr = Math.cos(rot), sr = Math.sin(rot);
    return { bx: cx, by: cy, br: Math.hypot(hx, hy) + 0.5, mat, o, uv(x, y) { const dx = x - cx, dy = y - cy; return [dx * cr + dy * sr, -dx * sr + dy * cr]; },
      mm(x, y) { const [u, v] = this.uv(x, y); return o.mat(u, v, x, y); },
      h(x, y) { const [u, v] = this.uv(x, y), qx = Math.abs(u) - hx + bv, qy = Math.abs(v) - hy + bv;
        const d = Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - bv; if (d >= 0) return NONE;
        const e = Math.min(-d, bv); let z = ztop - bv + Math.sqrt(Math.max(0, bv * bv - (bv - e) * (bv - e)));
        if (o.crown) z += o.crown * smooth(0, o.crownW || Math.min(hx, hy), -d);
        if (o.tilt) z += o.tilt[0] * u + o.tilt[1] * v;
        if (o.det) z += o.det(u, v, x, y, -d); return z; } };
  }
  function sdPoly(px, py, P) {
    const n = P.length / 2; let d = (px - P[0]) ** 2 + (py - P[1]) ** 2, s = 1;
    for (let i = 0, j = n - 1; i < n; j = i, i++) {
      const ex = P[j * 2] - P[i * 2], ey = P[j * 2 + 1] - P[i * 2 + 1], wx = px - P[i * 2], wy = py - P[i * 2 + 1];
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), bx = wx - ex * t, by = wy - ey * t, dd = bx * bx + by * by; if (dd < d) d = dd;
      const c1 = py >= P[i * 2 + 1], c2 = py < P[j * 2 + 1], c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return s * Math.sqrt(d);
  }
  // bevelled polygon slab: top at ztop, bevel bv, optional crown (pillowed interior), tilt [ax, ay] (z += ax*x + ay*y)
  function poly(P, ztop, bv, mat = 'gun', o = {}) {
    let cx = 0, cy = 0; const n = P.length / 2; for (let i = 0; i < n; i++) { cx += P[i * 2]; cy += P[i * 2 + 1]; } cx /= n; cy /= n;
    let br = 0; for (let i = 0; i < n; i++) br = Math.max(br, Math.hypot(P[i * 2] - cx, P[i * 2 + 1] - cy));
    const q = { bx: cx, by: cy, br: br + 0.5, mat, o, P, uv(x, y) { return [x, y]; }, sd(x, y) { return sdPoly(x, y, P); }, mm(x, y) { return o.mat(x, y, -sdPoly(x, y, P)); },
      h(x, y) { const d = sdPoly(x, y, P); if (d >= 0) return NONE; const e = Math.min(-d, bv);
        let z = ztop - bv + Math.sqrt(Math.max(0, bv * bv - (bv - e) * (bv - e)));
        if (o.crown) z += o.crown * smooth(0, o.crownW || 3, -d);
        if (o.tilt) z += o.tilt[0] * (x - cx) + o.tilt[1] * (y - cy);
        if (o.det) z += o.det(x, y, -d); return z; } };
    return q;
  }
  function cyl(cx, cy, ztop, r, bv, mat = 'gun', o = {}) {
    return { bx: cx, by: cy, br: r + 0.5, mat, o, uv(x, y) { return [x - cx, y - cy]; }, mm(x, y) { return o.mat(x - cx, y - cy, r - Math.hypot(x - cx, y - cy), x, y); },
      h(x, y) { const d = Math.hypot(x - cx, y - cy) - r; if (d >= 0 || (o.ring && -d > o.ring)) return NONE; const e = Math.min(-d, bv);
        let z = ztop - bv + Math.sqrt(Math.max(0, bv * bv - (bv - e) * (bv - e))); if (o.crown) z += o.crown * smooth(0, o.crownW || r, -d);
        if (o.det) z += o.det(x - cx, y - cy, -d, x, y); return z; } };
  }
  const groove = (d, w, depth) => -depth * Math.exp(-(d * d) / (w * w));
  const xf = (pts, ox, oy, rot = 0, sx = 1, sy = 1) => { const c = Math.cos(rot), s = Math.sin(rot), o = []; for (let i = 0; i < pts.length; i += 2) { const x = pts[i] * sx, y = pts[i + 1] * sy; o.push(ox + x * c - y * s, oy + x * s + y * c); } return o; };
  const scl = (pts, k) => pts.map(v => v * k);
  const mirrorY = pts => { const o = []; for (let i = 0; i < pts.length; i += 2) o.push(pts[i], -pts[i + 1]); return o; };
  // rivet bumps along a polygon's edges, inset; returns a det(x, y) adding domes
  function rivets(P, inset, spacing, r, h = 0.6) {
    const pts = [], n = P.length / 2;
    let cx = 0, cy = 0; for (let i = 0; i < n; i++) { cx += P[i * 2]; cy += P[i * 2 + 1]; } cx /= n; cy /= n;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, x0 = P[i * 2], y0 = P[i * 2 + 1], x1 = P[j * 2], y1 = P[j * 2 + 1], l = Math.hypot(x1 - x0, y1 - y0), k = Math.max(1, Math.floor(l / spacing));
      let nx = -(y1 - y0) / l, ny = (x1 - x0) / l; if ((cx - x0) * nx + (cy - y0) * ny < 0) { nx = -nx; ny = -ny; }
      for (let m = 0; m < k; m++) { const t = (m + 0.5) / k; pts.push(x0 + (x1 - x0) * t + nx * inset, y0 + (y1 - y0) * t + ny * inset); } }
    return (x, y) => { let z = 0; for (let i = 0; i < pts.length; i += 2) { const dx = x - pts[i], dy = y - pts[i + 1], d2 = dx * dx + dy * dy; if (d2 < r * r) z = Math.max(z, h * r * Math.sqrt(1 - d2 / (r * r))); } return z; };
  }
  const rivetPts = (list, r, h = 0.6) => (x, y) => { let z = 0; for (let i = 0; i < list.length; i += 2) { const dx = x - list[i], dy = y - list[i + 1], d2 = dx * dx + dy * dy; if (d2 < r * r) z = Math.max(z, h * r * Math.sqrt(1 - d2 / (r * r))); } return z; };
  // stamped ledger engraving in a local rect (lu along the long axis): border groove + rows of glyph marks
  function ledger(lu, lv, hx, hy, seed, rowH = 1.15, depth = 0.22) {
    const m = Math.min(hx, hy) * 0.16 + 0.35, ex = hx - Math.abs(lu), ey = hy - Math.abs(lv);
    let z = groove(Math.min(ex, ey) - m * 0.55, 0.16, depth * 1.2);
    if (ex < m || ey < m) return z;
    const rows = Math.max(1, Math.floor((2 * (hy - m)) / rowH)), r0 = -(rows * rowH) / 2, rr = (lv - r0) / rowH, row = Math.floor(rr), fy = rr - row;
    if (row < 0 || row >= rows || fy < 0.18 || fy > 0.82) return z;
    const gw = rowH * 0.72, cu = (lu + hx) / gw, col = Math.floor(cu), fx = cu - col;
    if (hash2(col >> 2, row, seed + 5) < 0.18 && (col & 3) === 0) return z; // word gaps
    if (fx < 0.14 || fx > 0.86) return z;
    const bx = Math.floor(fx * 3), by = Math.floor((fy - 0.18) / 0.64 * 3), bit = hash2(col * 9 + bx, row * 7 + by, seed) < 0.55;
    return bit ? z - depth : z;
  }
  const ring = (d, r, w, depth) => groove(d - r, w, depth);

  // ======================= the units (drawn world units; U = drawn radius = hit r × MACH_VS) =======================
  const U = { bailiff: 11 * 1.45, shear: 10 * 1.5, assessor: 25 * 1.3, prime: 34 * 1.3, levy: 17 * 1.3, lien: 9 * 1.4 };

  /* Bailiff: a gaunt rifleman. Strongbox on its back, stamped brass ledger plate between the shoulders, single red optic slit. */
  function bailiff(o) {
    const k = U.bailiff, P = [], w = o.wreck;
    const chest = scl([0.45, -0.55, 0.12, -0.76, -0.5, -0.62, -0.66, 0, -0.5, 0.62, 0.12, 0.76, 0.45, 0.55, 0.62, 0], k);
    const rv = rivets(chest, 0.9, 3.2, 0.42);
    P.push(box(-0.15 * k, 0, 0.62 * k, 0.3 * k, 0.45 * k, 0.1 * k, 0, 'dark')); // pelvis
    P.push(poly(chest, 1.05 * k, 0.14 * k, 'gun', { crown: 0.1 * k, crownW: 0.3 * k, det: (x, y) => groove(x + 0.1 * k, 0.12, 0.45) + groove(Math.abs(y) - 0.42 * k, 0.12, 0.3) + rv(x, y) }));
    P.push(box(-0.3 * k, 0, 1.13 * k, 0.15 * k, 0.34 * k, 0.04 * k, 0, 'brass', { det: (u, v) => ledger(v, u, 0.34 * k, 0.15 * k, 11, 0.9) }));
    // strongbox: red-oxide with brass bands, an amber tally lamp
    P.push(box(-0.8 * k, 0, 1.15 * k, 0.21 * k, 0.39 * k, 0.06 * k, 0, 'oxide', { crown: 0.03 * k, det: (u, v) => groove(Math.abs(v) - 0.2 * k, 0.15, 0.25) + rivetPts([-0.13 * k, -0.33 * k, -0.13 * k, 0.33 * k, 0.13 * k, -0.33 * k, 0.13 * k, 0.33 * k], 0.45)(u, v),
      mat: (u, v) => Math.abs(Math.abs(v) - 0.2 * k) < 0.09 * k ? 'brass' : null }));
    P.push(ell(-0.92 * k, -0.25 * k, 1.12 * k, 0.07 * k, 0.07 * k, 0.07 * k, 0, 'amber'));
    for (const s of [-1, 1]) { // pauldrons: sloped angular plates with brass trim
      if (w && s > 0) continue; // a wreck lost one
      const pl = xf([0.32, 0.5, 0.18, 1.0, -0.3, 0.98, -0.38, 0.52], 0, 0, 0, k, k * s);
      const rp = rivets(pl, 0.85, 2.6, 0.4);
      P.push(poly(pl, 1.28 * k, 0.08 * k, 'gun2', { tilt: [0, -0.28 * s], crown: 0.06 * k, det: (x, y) => rp(x, y) + groove(Math.abs(y) - 0.74 * k, 0.14, 0.3),
        mat: (x, y, dd) => dd < 0.045 * k ? 'brass' : null }));
    }
    // head: wedge helm with one red slit; sensor fins
    const hx0 = w ? -0.25 * k : 0, hy0 = w ? 0.95 * k : 0, ha = w ? 2.2 : 0;
    const head = xf(scl([0.62, -0.26, 0.16, -0.34, 0.0, 0, 0.16, 0.34, 0.62, 0.26, 0.76, 0], k), hx0, hy0, ha);
    P.push(poly(head, (w ? 0.55 : 1.4) * k, 0.07 * k, 'gun', { crown: 0.12 * k, crownW: 0.16 * k, det: (x, y) => groove(Math.abs((x - hx0) * Math.sin(-ha) + (y - hy0) * Math.cos(-ha)), 0.12, 0.25) }));
    { const [ex, ey] = xf([0.66 * k, 0], hx0, hy0, ha); P.push(box(ex, ey, (w ? 0.62 : 1.55) * k, 0.03 * k, 0.13 * k, 0.02 * k, ha, w ? 'black' : 'eye')); }
    for (const s of [-1, 1]) { const [a, b, c, d] = xf([0.12 * k, s * 0.3 * k, -0.28 * k, s * 0.38 * k], hx0, hy0, ha); P.push(cap(a, b, (w ? 0.6 : 1.4) * k, c, d, (w ? 0.6 : 1.4) * k, 0.045 * k, 0.025 * k, 'gun2')); }
    // arms and rifle
    const gy = 0.42 * k, gz = w ? 0.55 * k : 1.12 * k, gx = w ? 0.25 * k : 0, gr = w ? 0.5 : 0;
    const G2 = (x, y) => xf([x, y], gx, w ? 0.3 * k : 0, gr);
    if (!w) {
      P.push(cap(0.05 * k, 0.55 * k, 1.0 * k, 0.38 * k, 0.72 * k, 0.92 * k, 0.14 * k, 0.12 * k, 'dark'));
      P.push(cap(0.38 * k, 0.72 * k, 0.94 * k, 0.48 * k, 0.48 * k, 1.04 * k, 0.12 * k, 0.1 * k, 'gun2', { flat: 0.8 }));
      P.push(cap(0.05 * k, -0.55 * k, 1.0 * k, 0.55 * k, -0.35 * k, 0.95 * k, 0.14 * k, 0.12 * k, 'dark'));
      P.push(cap(0.55 * k, -0.35 * k, 0.97 * k, 1.0 * k, 0.32 * k, 1.06 * k, 0.12 * k, 0.1 * k, 'gun2', { flat: 0.8 }));
      P.push(ell(0.98 * k, 0.36 * k, 1.04 * k, 0.11 * k, 0.1 * k, 0.1 * k, 0, 'dark'));
    }
    { const [a, b] = G2(-0.08 * k, gy); P.push(box(a, b, gz - 0.02 * k, 0.17 * k, 0.085 * k, 0.04 * k, gr, 'dark')); }
    { const [a, b] = G2(0.42 * k, gy); P.push(box(a, b, gz, 0.32 * k, 0.115 * k, 0.04 * k, gr, 'gun2', { det: (u, v) => groove(u - 0.1 * k, 0.12, 0.3) + groove(v, 0.1, 0.12), mat: (u, v) => u > 0.12 * k && u < 0.24 * k && v < -0.02 * k ? 'brass' : null })); }
    { const [a, b] = G2(0.4 * k, gy + 0.15 * k); P.push(box(a, b, gz - 0.12 * k, 0.07 * k, 0.09 * k, 0.025 * k, gr + 0.12, 'brass')); }
    { const [a, b] = G2(0.95 * k, gy); P.push(box(a, b, gz - 0.02 * k, 0.24 * k, 0.09 * k, 0.03 * k, gr, 'dark', { det: (u) => groove(Math.sin(u * 3.2), 0.35, 0.25) })); }
    { const [a, b] = G2(1.0 * k, gy), [c, d] = G2(1.6 * k, gy); P.push(cap(a, b, gz - 0.03 * k, c, d, gz - 0.03 * k, 0.055 * k, 0.05 * k, 'steel')); }
    { const [a, b] = G2(1.6 * k, gy); P.push(box(a, b, gz + 0.01 * k, 0.065 * k, 0.085 * k, 0.025 * k, gr, 'gun2')); }
    if (!w) P.push(ell(1.36 * k, gy - 0.08 * k, gz + 0.04 * k, 0.03 * k, 0.03 * k, 0.03 * k, 0, 'eye'));
    // mechanism: exhaust stubs with a hot throat, shoulder pistons, a feed hose from the strongbox to the rifle, radiator fins
    for (const s of [-1, 1]) {
      P.push(cyl(-0.52 * k, s * 0.5 * k, 1.24 * k, 0.085 * k, 0.02 * k, 'heat', { det: (u, v, dd) => dd > 0.03 * k ? -0.07 * k : 0, mat: (u, v, dd) => dd > 0.03 * k ? (w ? 'black' : 'molten') : null }));
      if (!(w && s > 0)) P.push(cap(-0.05 * k, s * 0.5 * k, 1.18 * k, 0.02 * k, s * 0.74 * k, 1.3 * k, 0.035 * k, 0.035 * k, 'steel'));
    }
    if (!w) P.push(cap(-0.7 * k, 0.3 * k, 1.05 * k, -0.1 * k, 0.5 * k, 1.02 * k, 0.04 * k, 0.04 * k, 'rubber', { det: (t) => groove(Math.sin(t * 30), 0.5, 0.01 * k) }));
    for (let i = 0; i < 4; i++) P.push(box((-0.47 - i * 0.06) * k, 0, 1.17 * k, 0.018 * k, 0.26 * k, 0.012 * k, 0, 'steel'));
    return P;
  }
  function bailiffLegs(o) {
    const k = U.bailiff, P = [], ph = o.ph || 0, st = Math.sin(ph) * 0.45 * k;
    for (const s of [-1, 1]) {
      const fx = (s < 0 ? st : -st) + (o.wreck ? (s < 0 ? 0.35 : -0.5) * k : 0), fy = s * (o.wreck ? 0.62 : 0.42) * k, lift = o.wreck ? 0 : Math.max(0, (s < 0 ? 1 : -1) * Math.cos(ph)) * 0.12 * k;
      const hip = [-0.12 * k, s * 0.3 * k, 0.72 * k], knee = [(hip[0] + fx) / 2 + 0.12 * k, s * 0.42 * k, 0.55 * k + lift];
      P.push(cap(hip[0], hip[1], hip[2], knee[0], knee[1], knee[2], 0.15 * k, 0.12 * k, 'dark'));
      P.push(ell(knee[0], knee[1], knee[2] - 0.06 * k, 0.12 * k, 0.11 * k, 0.1 * k, 0, 'gun2'));
      P.push(cap(knee[0], knee[1], knee[2], fx - 0.04 * k, fy, 0.3 * k + lift, 0.11 * k, 0.09 * k, 'gun', { flat: 0.8 }));
      P.push(cap(knee[0] - 0.06 * k, knee[1] + s * 0.1 * k, knee[2] + 0.04 * k, fx - 0.1 * k, fy + s * 0.08 * k, 0.36 * k + lift, 0.032 * k, 0.032 * k, 'steel')); // shin piston
      P.push(box(fx + 0.06 * k, fy, 0.26 * k + lift, 0.3 * k, 0.15 * k, 0.06 * k, 0, 'gun2', { crown: 0.03 * k, det: (u, v) => groove(v, 0.1, 0.25) + groove(u - 0.16 * k, 0.12, 0.3), mat: (u) => u > 0.22 * k ? 'steel' : null }));
    }
    return P;
  }

  /* Shear: low blade runner. Sleek hull with spine fins, twin red eyes, two scythe arms (edges glow red when it winds up). */
  function bladePts(s, hot, k) {
    const sw = hot ? 0.25 : 0, bx = 1.75, by = s * (0.75 - sw), out = [], q = (a, c, b, t) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * c + t * t * b;
    for (let i = 0; i <= 14; i++) { const t = i / 14; out.push(q(0.6, 1.3, bx, t) * k, q(s * 0.7, s * (1.15 - sw * 0.6), by, t) * k); }
    for (let i = 1; i < 14; i++) { const t = 1 - i / 14; out.push(q(0.7, 1.2, bx, t) * k, q(s * 0.55, s * (0.8 - sw * 0.6), by, t) * k); }
    return out;
  }
  function shear(o) {
    const k = U.shear, P = [], w = o.wreck, hot = o.hot;
    const hull = scl([0.85, 0, 0.25, -0.45, -0.75, -0.32, -0.95, 0, -0.75, 0.32, 0.25, 0.45], k), rv = rivets(hull, 0.8, 3, 0.36);
    P.push(poly(hull, 0.78 * k, 0.12 * k, 'gun', { crown: 0.14 * k, crownW: 0.35 * k, det: (x, y) => groove(Math.abs(y) - 0.16 * k, 0.12, 0.35) + groove(x + 0.2 * k, 0.12, 0.3) + rv(x, y),
      mat: (x, y) => Math.abs(y) < 0.13 * k && x > -0.15 * k && x < 0.35 * k ? 'oxide' : null }));
    for (let i = 0; i < 3; i++) { const cx = -(0.15 + i * 0.25) * k; P.push(poly([cx, 0, cx - 0.15 * k, -0.11 * k, cx - 0.32 * k, 0, cx - 0.15 * k, 0.11 * k], (0.98 - i * 0.05) * k, 0.03 * k, 'gun2', { crown: 0.08 * k, crownW: 0.08 * k, mat: (x, y, dd) => dd < 0.025 * k ? 'steel' : null })); }
    P.push(ell(0.58 * k, 0, 0.55 * k, 0.3 * k, 0.3 * k, 0.32 * k, 0, 'gun2', { q: 0.45, det: (u, v) => groove(u - 0.2, 0.05, 0.15) }));
    for (const s of [-1, 1]) P.push(ell(0.7 * k, s * 0.14 * k, 0.8 * k, 0.055 * k, 0.055 * k, 0.05 * k, 0, w ? 'black' : 'eye'));
    for (const s of [-1, 1]) {
      if (w && s > 0) { // a torn-off blade lying beside the wreck
        const B = xf(bladePts(1, false, k), 0.3 * k, 0.45 * k, 0.5); P.push(poly(B, 0.22 * k, 0.03 * k, 'blade', { crown: 0.05 * k, crownW: 0.06 * k })); continue; }
      P.push(cap(0.1 * k, s * 0.45 * k, 0.72 * k, 0.7 * k, s * (hot ? 0.72 : 0.8) * k, 0.7 * k, 0.11 * k, 0.09 * k, 'dark'));
      P.push(ell(0.1 * k, s * 0.45 * k, 0.7 * k, 0.16 * k, 0.14 * k, 0.12 * k, 0, 'gun2'));
      P.push(cap(-0.05 * k, s * 0.3 * k, 0.8 * k, 0.55 * k, s * (hot ? 0.62 : 0.68) * k, 0.78 * k, 0.035 * k, 0.03 * k, 'steel')); // blade-arm piston
      for (let i = 0; i < 2; i++) P.push(box((-0.5 - i * 0.16) * k, s * 0.2 * k, 0.9 * k, 0.055 * k, 0.028 * k, 0.01 * k, 0, 'heat', { mat: (u, v) => Math.abs(u) < 0.04 * k && Math.abs(v) < 0.014 * k ? (w ? 'black' : 'molten') : null })); // heat vents
      const B = bladePts(s, hot, k);
      P.push(poly(B, 0.84 * k, 0.03 * k, 'blade', { crown: 0.06 * k, crownW: 0.07 * k, det: (x, y, dd) => groove(dd - 0.05 * k, 0.08, 0.2),
        mat: (x, y, dd) => (hot && dd < 0.05 * k && x > 0.75 * k) ? 'hot' : (dd > 0.09 * k && x < 1.0 * k) ? 'gun2' : null }));
    }
    return P;
  }
  function shearLegs(o) {
    const k = U.shear, P = [], ph = o.ph || 0;
    for (const s of [-1, 1]) {
      const st = Math.sin(ph + (s > 0 ? 0 : Math.PI)) * 0.6 * k, fx = o.wreck ? (s > 0 ? -0.6 : 0.4) * k : st, fy = s * (o.wreck ? 0.8 : 0.55) * k;
      const lift = o.wreck ? 0 : Math.max(0, Math.cos(ph + (s > 0 ? 0 : Math.PI))) * 0.1 * k;
      const kx = -0.35 * k + st * 0.3, ky = s * 0.9 * k;
      P.push(cap(-0.2 * k, s * 0.2 * k, 0.62 * k, kx, ky, 0.48 * k + lift, 0.13 * k, 0.1 * k, 'gun2', { flat: 0.85 }));
      P.push(ell(kx, ky, 0.44 * k + lift, 0.1 * k, 0.1 * k, 0.09 * k, 0, 'steel'));
      P.push(cap(kx, ky, 0.46 * k + lift, fx, fy, 0.14 * k + lift, 0.08 * k, 0.06 * k, 'dark'));
      for (const t of [-0.35, 0, 0.35]) P.push(cap(fx, fy, 0.12 * k + lift, fx + Math.cos(t) * 0.24 * k, fy + Math.sin(t) * 0.24 * k * s + 0.0, 0.05 * k, 0.045 * k, 0.02 * k, 'steel'));
    }
    return P;
  }

  /* Assessor: heavy walker. Thick riveted front plate with a red visor slot, twin-barrel arm cannons, a glowing amber reactor
     core behind a grille at the back (the weak spot), brass ledger plates on the deck. Prime: red-oxide livery, more brass. */
  function assessor(o, prime) {
    const k = prime ? U.prime : U.assessor, P = [], w = o.wreck;
    const hullM = prime ? 'oxide' : 'gun', plateM = prime ? 'gun2' : 'gun';
    const hull = scl([0.55, -0.72, -0.62, -0.78, -0.95, -0.45, -0.95, 0.45, -0.62, 0.78, 0.55, 0.72], k), rv = rivets(hull, 0.06 * k, 0.12 * k, 0.025 * k);
    P.push(poly(hull, 0.95 * k, 0.07 * k, hullM, { crown: 0.08 * k, crownW: 0.25 * k, det: (x, y) => groove(Math.abs(y) - 0.5 * k, 0.03 * k, 0.4) + groove(x + 0.1 * k, 0.03 * k, 0.35) + rv(x, y) }));
    P.push(box(-0.28 * k, 0, 1.03 * k, 0.3 * k, 0.4 * k, 0.04 * k, 0, 'gun2', { det: (u, v) => Math.abs(v) < 0.3 * k && Math.abs(u) < 0.2 * k ? groove(Math.sin(u / (0.04 * k) * Math.PI), 0.35, 0.03 * k) : 0 })); // vent deck
    for (const s of [-1, 1]) P.push(box(-0.22 * k, s * 0.58 * k, 1.0 * k, 0.24 * k, 0.1 * k, 0.02 * k, 0, 'brass', { det: (u, v) => ledger(u, v, 0.24 * k, 0.1 * k, 21 + s, 0.035 * k, 0.012 * k) }));
    for (const s of [-1, 1]) P.push(cyl(-0.58 * k, s * 0.3 * k, 1.12 * k, 0.085 * k, 0.02 * k, 'heat', { det: (u, v, dd) => dd > 0.025 * k ? -0.08 * k : 0, mat: (u, v, dd) => dd > 0.025 * k ? (w ? 'black' : 'molten') : null })); // exhausts, hot inside
    // rear reactor core behind a grille
    P.push(ell(-0.83 * k, 0, 0.55 * k, 0.24 * k, 0.36 * k, 0.4 * k, 0, 'dark', { q: 0.45 }));
    P.push(ell(-0.84 * k, 0, 0.6 * k, 0.18 * k, 0.27 * k, 0.38 * k, 0, w ? 'black' : 'core', { q: 0.5 }));
    for (let g = -2; g <= 2; g++) P.push(cap(-1.0 * k, g * 0.1 * k, 0.88 * k, -0.68 * k, g * 0.1 * k, 0.9 * k, 0.022 * k, 0.022 * k, 'steel'));
    // the front plate
    const fp = scl([0.42, -0.9, 0.85, -0.62, 1.02, -0.2, 1.02, 0.2, 0.85, 0.62, 0.42, 0.9, 0.58, 0], k);
    const rf = rivetPts(scl([0.62, -0.6, 0.62, 0.6, 0.9, -0.3, 0.9, 0.3, 0.52, -0.78, 0.52, 0.78, 0.76, -0.66, 0.76, 0.66], k), 0.04 * k, 0.6);
    P.push(poly(fp, 1.12 * k, 0.06 * k, plateM, { crown: 0.1 * k, crownW: 0.2 * k, det: (x, y, dd) => rf(x, y) + (prime ? ring(Math.hypot(x - 0.66 * k, y), 0.13 * k, 0.012 * k, 0.025 * k) + ring(Math.hypot(x - 0.66 * k, y), 0.09 * k, 0.01 * k, 0.02 * k) : 0),
      mat: (x, y, dd) => dd < (prime ? 0.07 : 0.045) * k ? 'brass' : (prime && Math.hypot(x - 0.66 * k, y) < 0.13 * k && Math.hypot(x - 0.66 * k, y) > 0.09 * k) ? 'brass' : null }));
    P.push(box(0.84 * k, 0, 1.25 * k, 0.055 * k, 0.27 * k, 0.02 * k, 0, 'black'));
    P.push(box(0.84 * k, 0, 1.262 * k, 0.026 * k, 0.21 * k, 0.012 * k, 0, w ? 'black' : 'eye'));
    // arm cannons
    for (const s of [-1, 1]) {
      if (w && s < 0) { P.push(box(0.1 * k, -1.05 * k, 0.3 * k, 0.5 * k, 0.22 * k, 0.05 * k, 0.6, 'gun2')); continue; } // fallen off
      P.push(ell(-0.12 * k, s * 0.8 * k, 0.75 * k, 0.2 * k, 0.18 * k, 0.2 * k, 0, 'dark'));
      P.push(box(0.2 * k, s * 0.95 * k, 0.92 * k, 0.5 * k, 0.22 * k, 0.05 * k, 0, 'gun2', { crown: 0.03 * k, det: (u, v) => groove(u + 0.2 * k, 0.02 * k, 0.25) + groove(u - 0.25 * k, 0.02 * k, 0.25) + rivetPts([-0.4 * k, -0.15 * k, -0.4 * k, 0.15 * k, 0.4 * k, -0.15 * k, 0.4 * k, 0.15 * k], 0.03 * k)(u, v),
        mat: (u, v) => prime && Math.abs(u + 0.02 * k) < 0.12 * k ? 'brass' : null }));
      for (const b of [-0.1, 0.1]) P.push(cap(0.55 * k, (s * 0.95 + b) * k, 0.88 * k, 1.22 * k, (s * 0.95 + b) * k, 0.88 * k, 0.07 * k, 0.065 * k, 'steel', { det: (t) => t > 0.9 ? 0.01 * k : 0 }));
      P.push(box(1.0 * k, s * 0.95 * k, 0.96 * k, 0.05 * k, 0.2 * k, 0.02 * k, 0, 'gun2'));
      for (const b of [-0.1, 0.1]) P.push(cyl(1.22 * k, (s * 0.95 + b) * k, 0.92 * k, 0.04 * k, 0.01 * k, 'black'));
    }
    // top hatch, tally lamp, ammunition belts and sloped shoulder shields over the cannon breeches
    P.push(cyl(0.2 * k, 0, 1.08 * k, 0.14 * k, 0.03 * k, 'gun2', { det: (u, v, dd) => groove(dd - 0.04 * k, 0.012 * k, 0.02 * k) + rivetPts([0.09 * k, 0, -0.09 * k, 0, 0, 0.09 * k, 0, -0.09 * k], 0.02 * k)(u, v) }));
    if (!w) P.push(ell(0.3 * k, 0.32 * k, 1.06 * k, 0.03 * k, 0.03 * k, 0.03 * k, 0, 'amber'));
    for (const s of [-1, 1]) {
      if (w && s < 0) continue;
      P.push(cap(-0.25 * k, s * 0.5 * k, 1.0 * k, 0.0 * k, s * 0.78 * k, 0.97 * k, 0.06 * k, 0.06 * k, 'brass', { flat: 0.6, det: (t) => groove(Math.sin(t * 38), 0.5, 0.012 * k) }));
      const sp = xf([0.5, 0.7, 0.28, 1.22, -0.32, 1.2, -0.42, 0.72], 0, 0, 0, k, k * s);
      P.push(poly(sp, 1.12 * k, 0.04 * k, 'gun2', { tilt: [0, -0.22 * s], crown: 0.03 * k, crownW: 0.08 * k, det: (x, y) => groove(x - 0.05 * k, 0.015 * k, 0.02 * k), mat: (x, y, dd) => dd < 0.035 * k ? 'yellow' : null }));
    }
    if (prime) { // crest ridge and antennae
      P.push(poly(scl([0.3, 0, 0.05, -0.09, -0.5, -0.07, -0.6, 0, -0.5, 0.07, 0.05, 0.09], k), 1.2 * k, 0.03 * k, 'brass', { crown: 0.05 * k, crownW: 0.06 * k, det: (x, y) => ledger(x, y, 0.5 * k, 0.07 * k, 77, 0.04 * k, 0.01 * k) }));
      for (const s of [-1, 1]) P.push(cap(-0.55 * k, s * 0.55 * k, 1.05 * k, -1.05 * k, s * 0.7 * k, 1.12 * k, 0.025 * k, 0.012 * k, 'steel'));
    }
    return P;
  }
  function assessorLegs(o, prime) {
    const k = prime ? U.prime : U.assessor, P = [], ph = o.ph || 0, st = Math.sin(ph) * 0.32 * k;
    for (const s of [-1, 1]) {
      const fx = (o.wreck ? (s > 0 ? 0.2 : -0.3) * k : (s < 0 ? st : -st)), fy = s * 0.78 * k, lift = o.wreck ? 0 : Math.max(0, (s < 0 ? 1 : -1) * Math.cos(ph)) * 0.08 * k;
      P.push(cap(-0.1 * k, s * 0.55 * k, 0.72 * k, fx, fy, 0.35 * k + lift, 0.13 * k, 0.11 * k, 'dark'));
      P.push(cap(-0.05 * k, s * 0.6 * k, 0.78 * k, fx + 0.08 * k, fy, 0.42 * k + lift, 0.05 * k, 0.05 * k, 'steel'));
      P.push(box(fx, fy, 0.3 * k + lift, 0.36 * k, 0.21 * k, 0.05 * k, 0, 'gun2', { crown: 0.03 * k, det: (u, v) => groove(u - 0.18 * k, 0.02 * k, 0.25) + groove(v, 0.015 * k, 0.15) + rivetPts([-0.28 * k, -0.14 * k, -0.28 * k, 0.14 * k], 0.03 * k)(u, v),
        mat: (u) => u > 0.24 * k ? 'steel' : null }));
      for (const t of [-0.12, 0.12]) P.push(cap(fx + 0.3 * k, fy + t * k, 0.18 * k + lift, fx + 0.48 * k, fy + t * 1.2 * k, 0.1 * k, 0.05 * k, 0.03 * k, 'steel'));
    }
    return P;
  }

  /* Levy: tracked rocket carrier: 2 x 3 vertical launch tubes in a red-oxide pod, sensor cab at the front. */
  function levy(o) {
    const k = U.levy, P = [], w = o.wreck;
    const hull = scl([0.75, -0.5, -0.7, -0.55, -0.82, 0, -0.7, 0.55, 0.75, 0.5, 0.9, 0], k), rv = rivets(hull, 0.06 * k, 0.15 * k, 0.03 * k);
    P.push(poly(hull, 0.72 * k, 0.06 * k, 'gun', { crown: 0.05 * k, crownW: 0.2 * k, det: (x, y) => rv(x, y) + groove(x - 0.45 * k, 0.025 * k, 0.3) }));
    for (const s of [-1, 1]) for (const ex of [-0.72, 0.72]) P.push(box(ex * k, s * 0.72 * k, 0.6 * k, 0.16 * k, 0.26 * k, 0.04 * k, 0, 'gun2', { tilt: [ex > 0 ? -0.15 : 0.15, 0], det: (u, v) => groove(v, 0.02 * k, 0.15) })); // fenders
    const px = -0.075 * k, pw = 0.475 * k, ph2 = 0.4 * k, tubes = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) tubes.push(-0.55 * k + 0.95 * k * (0.2 + i * 0.3), (j ? 0.22 : -0.22) * 0.8 * k * 1.1);
    const pz = w ? 0.85 * k : 1.08 * k;
    P.push(box(px, 0, pz, pw, ph2, 0.05 * k, 0, 'oxide', { crown: 0.02 * k, det: (u, v, x, y) => { let z = 0; for (let t = 0; t < tubes.length; t += 2) { const d = Math.hypot(x - tubes[t], y - tubes[t + 1]); if (d < 0.13 * k) z = -0.06 * k; else z += groove(d - 0.15 * k, 0.012 * k, 0.015 * k); } return z + groove(Math.abs(u) - 0.42 * k, 0.015 * k, 0.15); },
      mat: (u, v, x, y) => { for (let t = 0; t < tubes.length; t += 2) { const d = Math.hypot(x - tubes[t], y - tubes[t + 1]); if (d < 0.13 * k) return d < 0.07 * k && !w ? 'oxide' : 'black'; if (d < 0.165 * k) return 'steel'; } return Math.abs(v) > 0.33 * k ? (Math.floor((u / k + 2) * 9) % 2 ? 'yellow' : 'black') : null; } }));
    if (!w) for (let t = 0; t < tubes.length; t += 2) P.push(ell(tubes[t], tubes[t + 1], pz - 0.08 * k, 0.07 * k, 0.07 * k, 0.07 * k, 0, 'oxide', { det: (u, v, r) => r < 0.15 ? 0.002 * k : 0, mat: (u, v, r) => r < 0.12 ? 'brass' : null }));
    P.push(box(0.62 * k, 0, 0.88 * k, 0.16 * k, 0.3 * k, 0.04 * k, 0, 'gun2', { crown: 0.02 * k }));
    P.push(ell(0.77 * k, 0, 0.9 * k, 0.05 * k, 0.075 * k, 0.05 * k, 0, w ? 'black' : 'eye'));
    P.push(box(-0.7 * k, 0, 0.8 * k, 0.1 * k, 0.32 * k, 0.03 * k, 0, 'gun2', { det: (u, v) => groove(Math.sin(v / (0.045 * k) * Math.PI), 0.4, 0.012 * k) })); // engine deck grille
    for (const s of [-1, 1]) { P.push(cyl(-0.72 * k, s * 0.2 * k, 0.88 * k, 0.065 * k, 0.015 * k, 'heat', { det: (u, v, dd) => dd > 0.022 * k ? -0.06 * k : 0, mat: (u, v, dd) => dd > 0.022 * k ? (w ? 'black' : 'molten') : null })); // exhaust stacks
      P.push(box(0.05 * k, s * 0.74 * k, 0.6 * k, 0.24 * k, 0.11 * k, 0.03 * k, 0, 'hull', { det: (u, v) => groove(u, 0.012 * k, 0.015 * k) + groove(Math.abs(u) - 0.16 * k, 0.012 * k, 0.012 * k) })); } // stowage bins over the tracks
    P.push(cap(0.5 * k, -0.22 * k, 0.95 * k, 0.3 * k, -0.4 * k, 1.05 * k, 0.015 * k, 0.01 * k, 'steel')); // whip antenna
    return P;
  }
  function levyTreads(o) {
    const k = U.levy, P = [], f = o.frame || 0, pitch = 1.7 * k / 7;
    for (const s of [-1, 1]) P.push(box(0, s * 0.72 * k, 0.42 * k, 0.88 * k, 0.22 * k, 0.12 * k, 0, 'rubber', { det: (u, v) => { const ph = ((u / pitch + f / 4) % 1 + 1) % 1; return groove(ph - 0.5, 0.12, 0.05 * k) + groove(Math.abs(v) - 0.1 * k, 0.015 * k, 0.02 * k); },
      mat: (u, v) => { const ph = ((u / pitch + f / 4) % 1 + 1) % 1; return Math.abs(ph - 0.5) < 0.1 && Math.abs(v) < 0.16 * k ? 'steel' : null; } }));
    return P;
  }

  /* Lien: quad drone with a hex hull, brass tally tab, big red lens; rotor blur is drawn live. */
  function lien(o) {
    const k = U.lien, P = [], w = o.wreck;
    for (let i = 0; i < 4; i++) { if (w && i === 1) continue; const an = Math.PI / 4 + i * Math.PI / 2, x = Math.cos(an) * 1.05 * k, y = Math.sin(an) * 1.05 * k;
      P.push(cap(0, 0, 0.42 * k, x, y, 0.48 * k, 0.11 * k, 0.09 * k, 'dark'));
      P.push(cyl(x, y, 0.62 * k, 0.17 * k, 0.04 * k, 'gun2', { det: (u, v, dd) => groove(dd - 0.05 * k, 0.015 * k, 0.03 * k), mat: (u, v, dd) => dd > 0.1 * k ? 'brass' : null }));
      P.push(cyl(x, y, 0.5 * k, 0.6 * k, 0.03 * k, 'dark', { ring: 0.06 * k })); } // rotor guard rings (thin)
    const hexP = []; for (let i = 0; i < 6; i++) { const an = i / 6 * TAU; hexP.push(Math.cos(an) * 0.62 * k, Math.sin(an) * 0.62 * k); }
    const rv = rivets(hexP, 0.06 * k, 0.15 * k, 0.03 * k);
    P.push(poly(hexP, 0.62 * k, 0.07 * k, 'gun', { crown: 0.1 * k, crownW: 0.25 * k, det: (x, y) => rv(x, y) + groove(Math.hypot(x, y) - 0.4 * k, 0.02 * k, 0.4) }));
    P.push(box(-0.3 * k, 0, 0.78 * k, 0.12 * k, 0.2 * k, 0.02 * k, 0, 'brass', { det: (u, v) => ledger(v, u, 0.2 * k, 0.12 * k, 41, 0.07 * k, 0.015 * k) }));
    P.push(box(0.55 * k, 0, 0.6 * k, 0.32 * k, 0.07 * k, 0.03 * k, 0, 'dark'));
    P.push(cap(0.6 * k, 0, 0.6 * k, 0.98 * k, 0, 0.6 * k, 0.04 * k, 0.04 * k, 'steel'));
    P.push(ell(0.25 * k, 0, 0.72 * k, 0.17 * k, 0.17 * k, 0.12 * k, 0, 'lens'));
    P.push(ell(0.28 * k, 0, 0.79 * k, 0.085 * k, 0.085 * k, 0.07 * k, 0, w ? 'black' : 'eye'));
    return P;
  }

  /* Collector dropship (top view, world units at hover scale 1): blunt arrowhead hull, swept stub wings, 4 engine pods, cargo bay. */
  const SHIP = [66, 0, 40, -16, 14, -22, 8, -54, -10, -58, -30, -26, -60, -40, -72, -38, -62, -14, -66, 0, -62, 14, -72, 38, -60, 40, -30, 26, -10, 58, 8, 54, 14, 22, 40, 16];
  function ship(o) {
    const P = [], rv = rivets(SHIP, 2.2, 5, 0.55);
    P.push(poly(SHIP, 12, 2.4, 'hull', { crown: 3, crownW: 10, det: (x, y) => rv(x, y) + groove(Math.abs(y) - 22, 0.35, 0.5) + groove(x + 30, 0.3, 0.45) + groove(x - 14, 0.3, 0.45) + groove(Math.abs(y) - 40, 0.3, 0.35),
      mat: (x, y, dd) => (Math.abs(y) > 30 && Math.abs(y) < 36 && x > -32 && x < 8) ? 'oxide' : (dd < 1.1) ? 'steel' : null }));
    const spine = [62, 0, 38, -12, -6, -15, -58, -10, -62, 0, -58, 10, -6, 15, 38, 12];
    const rs = rivets(spine, 1.6, 4.5, 0.45);
    P.push(poly(spine, 20, 2.2, 'gun', { crown: 2.5, crownW: 7, det: (x, y) => rs(x, y) + groove(Math.abs(y) - 5, 0.3, 0.4) + groove(x - 30, 0.3, 0.4) + groove(x + 40, 0.3, 0.4),
      mat: (x, y) => (x > 18 && x < 28 && Math.abs(y) < 4) ? 'oxide' : null }));
    for (const s of [-1, 1]) {
      P.push(box(-4, s * 38, 13.4, 9, 5, 0.6, s * -0.25, 'brass', { det: (u, v) => ledger(u, v, 9, 5, 90 + s, 1.25, 0.25) }));
      P.push(box(-50, s * 30, 13.2, 7, 3.5, 0.5, s * 0.5, 'yellow', { mat: (u) => (Math.floor((u + 20) / 2.2) % 2) ? 'black' : null }));
    }
    P.push(box(-11, 0, 21.5, 15, 9, 0.8, 0, 'gun2', { det: (u, v) => groove(v, 0.35, 0.6) + groove(Math.abs(u) - 13, 0.3, 0.4), mat: (u, v) => Math.abs(v) < 0.45 ? 'black' : null })); // bay doors
    for (const [ex, ey] of [[-46, -34], [-46, 34], [10, -46], [10, 46]]) {
      P.push(ell(ex, ey, 10, 12, 9, 9, 0, 'gun2', { q: 0.45 }));
      P.push(cyl(ex, ey, 18.5, 7.5, 1, 'steel', { det: (u, v, dd) => dd > 1.4 ? -3 : 0, mat: (u, v, dd) => dd > 1.4 ? (dd > 3.2 ? 'molten' : 'black') : null }));
      for (let b = 0; b < 6; b++) { const an = b / 6 * TAU; P.push(cap(ex, ey, 16.5, ex + Math.cos(an) * 5.5, ey + Math.sin(an) * 5.5, 16.5, 0.45, 0.45, 'dark')); }
    }
    P.push(ell(57, 0, 13, 5, 5.5, 5, 0, 'black'));
    P.push(ell(58, 0, 14, 3.4, 4.2, 4.6, 0, 'eye'));
    for (const s of [-1, 1]) P.push(cap(30, s * 10, 21, 50, s * 6, 16, 0.6, 0.4, 'steel'));
    return P;
  }

  /* Fabricator: armoured octagon with buttresses, a forge pit with a glowing grate in the roof, two stacks, ledger plates. */
  function octP(r, x = 0, y = 0) { const o = []; for (let k = 0; k < 8; k++) { const an = Math.PI / 8 + k * Math.PI / 4; o.push(x + Math.cos(an) * r, y + Math.sin(an) * r); } return o; }
  function fab(o) {
    const P = [], dead = o.dead, R = 52;
    const outer = octP(R), rv = rivets(octP(R - 3), 0, 6, 0.8);
    const cave = (x, y) => dead ? Math.max(0, 1 - Math.hypot(x + 6, y - 4) / 26 - 0.15 * (fbm(x * 0.15, y * 0.15, 9) - 0.5)) : 0;
    P.push(poly(outer, 26, 4, 'hull', { det: (x, y, dd) => groove(dd - 9, 0.8, 1.2) + rv(x, y) - cave(x, y) * 18 + (dead ? (fbm(x * 0.3, y * 0.3, 4) - 0.5) * 2 : 0),
      mat: (x, y, dd) => { if (dead && cave(x, y) > 0.05) return cave(x, y) > 0.5 ? 'black' : 'dark'; if (dd > 3 && dd < 8.5) return ((Math.floor((x + y + 400) / 6) % 2) ? 'yellow' : 'black'); return null; } }));
    for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4 + Math.PI / 8, x = Math.cos(an) * (R - 1), y = Math.sin(an) * (R - 1); // buttresses at the corners
      P.push(box(x, y, 29, 6, 7, 1.5, an, 'gun2', { crown: 0.8, det: (u, v) => rivetPts([0, -4.5, 0, 4.5, -3, 0], 0.9)(u, v), mat: (u) => u > 3.5 ? 'steel' : null })); }
    // roof plating with brass ledger plates
    for (const [x, y, a] of [[-20, -28, 0.4], [26, 18, -0.3], [-30, 18, 2.0]]) P.push(box(x, y, 26.6, 9, 4.2, 0.5, a, 'brass', { det: (u, v) => ledger(u, v, 9, 4.2, (x * 7) | 0, 1.1, 0.22) - cave(x, y) * 10 }));
    // forge pit with grate
    P.push(cyl(-4, -2, 30, 18, 2.5, 'gun2', { det: (u, v, dd) => (dd > 4 ? -2.6 : 0) + rivetPts(octP(15.5, 0, 0), 0.8)(u, v), mat: (u, v, dd) => dd > 4 ? (dead ? 'black' : 'molten') : null }));
    for (let g = -2; g <= 2; g++) P.push(box(-4, -2 + g * 5.2, 29, 14.5, 0.9, 0.4, 0, 'dark'));
    P.push(box(-4, -2, 29.3, 0.9, 14, 0.4, 0, 'dark'));
    // stacks
    for (const [sx, sy] of [[-24, -18], [24, -20]]) {
      if (dead && sx > 0) { P.push(cap(sx, sy, 28, sx + 28, sy + 20, 6, 5.5, 5.5, 'gun2')); continue; } // toppled
      P.push(cyl(sx, sy, 44, 6.5, 1.2, 'gun2', { det: (u, v, dd) => dd > 1.6 ? -12 : 0, mat: (u, v, dd) => dd > 1.6 ? 'black' : dd < 0.8 ? 'steel' : null }));
      P.push(cyl(sx, sy, 37, 7.6, 0.8, 'brass'));
    }
    // sensor turret
    P.push(cyl(22, 12, 33, 6, 1.5, 'gun2', { crown: 1 }));
    P.push(ell(25, 12, 33, 2.4, 2.4, 2, 0, dead ? 'black' : 'eye'));
    // conveyor housing on the near side
    P.push(box(0, 34, 29, 16, 6, 1, 0, 'gun', { det: (u) => groove(Math.sin(u * 0.9), 0.3, 0.5) - cave(0, 34) * 10 }));
    return P;
  }
  function vent(o) { // local frame as the old hatch: x -12..6, y -15..15; open 0..1, dead
    const P = [], op = o.open || 0;
    P.push(box(-3, 0, 6, 9.5, 15.5, 1.6, 0, 'gun2', { det: (u, v) => rivetPts([-7.5, -13, -7.5, 13, 6, -13, 6, 13], 0.75)(u, v), mat: (u) => u > 6.4 ? 'yellow' : null }));
    if (o.dead) { P.push(box(-3, 0, 6.2, 6, 12, 0.6, 0, 'black', { det: (u, v) => -4 + (fbm(u * 0.5, v * 0.5, 3) - 0.5) * 3, mat: (u, v) => fbm(u * 0.6, v * 0.6, 7) > 0.62 ? 'hot' : null })); return P; }
    P.push(box(-3, 0, 4, 5, 11, 0.4, 0, op > 0.05 ? 'hot' : 'black', { det: () => -1 }));
    const dy = 5.5 + op * 7;
    for (const s of [-1, 1]) P.push(box(-3, s * dy, 6.6, 5, 5.5, 0.6, 0, 'gun', { det: (u, v) => groove(Math.sin(u * 1.6), 0.3, 0.25), mat: (u, v) => Math.abs(v + s * 5) < 0.8 ? 'steel' : null }));
    return P;
  }
  function rocket() { return [cap(-7, 0, 3, 5, 0, 3, 2.4, 2.4, 'gun2', { det: (t) => groove(t - 0.25, 0.03, 0.4) }), ell(6.5, 0, 2.5, 2.6, 2.4, 2.4, 0, 'oxide'), box(-6.5, 0, 4.5, 1.2, 4.2, 0.3, 0, 'dark'), box(-6.5, 0, 4.5, 1.2, 4.2, 0.3, Math.PI / 2, 'dark')]; }

  const UNITS = {
    bailiff: { body: bailiff, legs: bailiffLegs },
    shear: { body: shear, legs: shearLegs },
    assessor: { body: o => assessor(o, false), legs: o => assessorLegs(o, false) },
    prime: { body: o => assessor(o, true), legs: o => assessorLegs(o, true) },
    levy: { body: levy, legs: levyTreads },
    lien: { body: lien },
    ship: { body: ship }, fab: { body: fab }, vent: { body: vent }, rocket: { body: rocket },
  };
  function scene(job) {
    const u = UNITS[job.unit], o = { ph: job.ph || 0, frame: job.frame || 0, hot: job.hot, wreck: job.wreck, dead: job.dead, open: job.open };
    const body = u.body(o), legs = u.legs ? u.legs(o) : [];
    if (job.layer === 'legs') return { draw: legs, occ: body };
    if (job.layer === 'all' || job.wreck) return { draw: body.concat(legs), occ: [] };
    return { draw: body, occ: legs };
  }

  // ---------- rendering one cell ----------
  function render(job) {
    const { S, world, ang } = job, N = S * S, px = world / S, c = Math.cos(ang), s = Math.sin(ang);
    const sc = scene(job), prims = sc.draw.concat(sc.occ), nDraw = sc.draw.length;
    const H = new Float32Array(N), NX = new Float32Array(N), NY = new Float32Array(N), NZ = new Float32Array(N), MI = new Int16Array(N).fill(-1), AL = new Uint8Array(N);
    const ALB = new Float32Array(N * 3), RO = new Float32Array(N), ME = new Float32Array(N), EM = new Float32Array(N * 3), WC = new Uint8Array(N), LX = new Float32Array(N), LY = new Float32Array(N);
    const e = px * 0.5, WCL = { paint: 1, brass: 2, steel: 3, grime: 4, glass: 5, concrete: 6 };
    // spatial culling: per prim bounding circle in screen space
    const bnd = prims.map(q => [q.bx * c - q.by * s, q.bx * s + q.by * c, q.br]);
    for (let j = 0; j < S; j++) {
      const sy = (j + 0.5) * px - world / 2, act = [];
      for (let n = 0; n < prims.length; n++) if (Math.abs(sy - bnd[n][1]) < bnd[n][2]) act.push(n);
      if (!act.length) continue;
      for (let i = 0; i < S; i++) {
        const k = j * S + i, sx = (i + 0.5) * px - world / 2, x = sx * c + sy * s, y = -sx * s + sy * c;
        let best = NONE, bi = -1;
        for (const n of act) { const q = prims[n]; const dx = x - q.bx, dy = y - q.by; if (dx * dx + dy * dy > q.br * q.br) continue; const z = q.h(x, y); if (z > best) { best = z; bi = n; } }
        if (bi < 0) continue;
        H[k] = best; LX[k] = x; LY[k] = y;
        if (bi >= nDraw) continue; // occluder: height only
        const bp = prims[bi];
        const a1 = bp.h(x + e, y), b1 = bp.h(x - e, y), a2 = bp.h(x, y + e), b2 = bp.h(x, y - e);
        let dX = a1 > NONE / 2 && b1 > NONE / 2 ? (a1 - b1) / (2 * e) : a1 > NONE / 2 ? (a1 - best) / e : b1 > NONE / 2 ? (best - b1) / e : 0;
        let dY = a2 > NONE / 2 && b2 > NONE / 2 ? (a2 - b2) / (2 * e) : a2 > NONE / 2 ? (a2 - best) / e : b2 > NONE / 2 ? (best - b2) / e : 0;
        dX = clamp(dX, -12, 12); dY = clamp(dY, -12, 12);
        const sX = dX * c - dY * s, sY = dX * s + dY * c, nl = Math.hypot(sX, sY, 1);
        NX[k] = -sX / nl; NY[k] = -sY / nl; NZ[k] = 1 / nl; AL[k] = 1;
        let mn = bp.mat;
        if (bp.o.mat) { const mm = bp.mm(x, y); if (mm) mn = mm; }
        const m = M[mn]; MI[k] = MN.indexOf(mn); WC[k] = WCL[m.w] || 0;
        // ---- weathering anchored to the model ----
        const n1 = fbm(x * 0.45 + 3, y * 0.45, 11, 3), steep = 1 - NZ[k], sd = job.seed || 1;
        let v = 0.84 + 0.3 * n1, col = [m.c[0], m.c[1], m.c[2]], ro = m.r, me = m.m;
        if (m.w === 'paint') {
          const chipN = fbm(x * 1.3 + sd, y * 1.3, 23, 3), edge = smooth(0.28, 0.7, steep);
          const chip = edge * smooth(0.5, 0.64, chipN) + smooth(0.82, 0.9, fbm(x * 0.9, y * 0.9, 29 + sd, 3)) * 0.8; // worn edges and flaked patches
          if (chip > 0.35) { col = M.steel.c.slice(); v = 0.75 + 0.35 * n1; ro = 0.32; me = 0.9; }
          const rust = smooth(0.66, 0.82, fbm(x * 0.12 + sd, y * 0.7, 37, 3)) * smooth(0.4, 0.7, fbm(x * 0.5, y * 2.2, 41, 3));
          if (rust > 0) { col = [mix(col[0], 0.19, rust * 0.85), mix(col[1], 0.06, rust * 0.85), mix(col[2], 0.025, rust * 0.85)]; ro = mix(ro, 0.85, rust); me = mix(me, 0.1, rust); }
          const scr = hash2(Math.floor(x * 2.2 + y * 0.7), Math.floor(y * 0.35 - x * 0.2), 5 + sd) > 0.988 ? 1 : 0; if (scr) { v *= 1.35; ro *= 0.6; }
        } else if (m.w === 'brass') {
          const tar = fbm(x * 0.7, y * 0.7, 51, 3), verd = smooth(0.55, 0.72, fbm(x * 1.1 + 7, y * 1.1, 53, 3));
          col = [mix(col[0], col[0] * 0.55, tar), mix(col[1], col[1] * 0.6, tar), mix(col[2], col[2] * 0.7, tar)];
          if (verd > 0) { col = [mix(col[0], 0.07, verd), mix(col[1], 0.18, verd), mix(col[2], 0.13, verd)]; ro = mix(ro, 0.8, verd); me = mix(me, 0.1, verd); }
          if (steep > 0.3) { v *= 1.2; ro *= 0.7; } // polished edges
        } else if (m.w === 'steel') { v = 0.8 + 0.4 * fbm(x * 3, y * 0.6, 61, 2); ro = clamp(m.r + (n1 - 0.5) * 0.25, 0.08, 1); }
        else if (m.w === 'grime') v = 0.85 + 0.3 * n1;
        if (job.wreck || job.dead) { // charred and sooted
          const ch = smooth(0.25, 0.75, fbm(x * 0.35 + 5, y * 0.35, 71, 3));
          const k2 = mix(0.55, 0.16, ch); col = [col[0] * k2 * 0.95, col[1] * k2 * 0.9, col[2] * k2 * 0.85]; ro = mix(ro, 0.9, ch); me *= 1 - ch * 0.7;
          const emb = smooth(0.74, 0.86, fbm(x * 0.9 + 9, y * 0.9, 73, 3)) * ch * (job.dead ? 0.7 : 1);
          if (emb > 0 && m.w !== 'glass') { EM[k * 3] = 1.6 * emb; EM[k * 3 + 1] = 0.42 * emb; EM[k * 3 + 2] = 0.08 * emb; }
        }
        for (let ch = 0; ch < 3; ch++) ALB[k * 3 + ch] = col[ch] * v;
        RO[k] = clamp(ro + (n1 - 0.5) * 0.12, 0.03, 1); ME[k] = me;
        if (m.e && !(job.wreck || job.dead)) { const f = 0.75 + 0.5 * Math.min(1, NZ[k] * NZ[k]); for (let ch = 0; ch < 3; ch++) EM[k * 3 + ch] = m.e[ch] * f; }
        if (m.e && job.dead && mn === 'hot') { for (let ch = 0; ch < 3; ch++) EM[k * 3 + ch] = m.e[ch] * 0.6; }
      }
    }
    // ---- AO: horizon samples, 3 radii ----
    const AO = new Float32Array(N).fill(1), aoU = job.aoU || 1, R = [0.6, 1.6, 4].map(r => r * aoU / px), DIRS = [];
    for (let a = 0; a < 8; a++) DIRS.push([Math.cos(a / 8 * TAU + 0.2), Math.sin(a / 8 * TAU + 0.2)]);
    const Hs = (i, j) => (i < 0 || j < 0 || i >= S || j >= S) ? 0 : H[j * S + i];
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i; if (!AL[k]) continue; const h0 = H[k]; let occ = 0;
      for (let ri = 0; ri < 3; ri++) { const r = R[ri]; let sAcc = 0; for (const [dx, dy] of DIRS) { const dh = Hs(Math.round(i + dx * r), Math.round(j + dy * r)) - h0; if (dh > 0) sAcc += Math.min(1, dh / (r * px * 1.1)); } occ += sAcc / 8 * [0.55, 0.38, 0.3][ri]; }
      AO[k] = clamp(1 - occ, 0.12, 1); }
    // ---- soft self-shadow: march toward the light ----
    const SH = new Float32Array(N).fill(1), lxy = Math.hypot(L[0], L[1]), ldx = L[0] / lxy, ldy = L[1] / lxy, rise = L[2] / lxy, step = 0.6 * px, maxT = world * 0.6;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i; if (!AL[k]) continue; const h0 = H[k] + 0.1 * aoU; let sh = 1;
      for (let t = step; t < maxT; t += step * (1 + t / (world * 0.05))) { const ii = Math.round(i + ldx * t / px), jj = Math.round(j + ldy * t / px); if (ii < 0 || jj < 0 || ii >= S || jj >= S) break;
        const hh = H[jj * S + ii], ray = h0 + t * rise; if (hh > ray) { sh = 0; break; } if (hh > 0.5) sh = Math.min(sh, (ray - hh) / (t * 0.2 + 0.3 * aoU)); }
      SH[k] = clamp(sh, 0, 1); }
    // ---- shade ----
    const out = new Float32Array(N * 4), glow = new Float32Array(N);
    const sun = [3.1, 2.85, 2.45], sky = [0.42, 0.45, 0.52], bounce = [0.5, 0.3, 0.18];
    for (let k = 0; k < N; k++) { if (!AL[k]) continue;
      const nx = NX[k], ny = NY[k], nz = NZ[k], ro = RO[k], me = ME[k], ao = AO[k], sh = SH[k];
      // grime and dust settle in cavities
      const gr = (1 - ao) * (WC[k] === 5 ? 0 : 1), dust = smooth(0.62, 0.8, fbm(LX[k] * 0.6, LY[k] * 0.6, 81, 2)) * 0.35 * (WC[k] === 5 ? 0 : 1);
      const al = [0, 1, 2].map(ch => { let a = ALB[k * 3 + ch] * (1 - gr * 0.55); a = mix(a, [0.16, 0.12, 0.085][ch], clamp(gr * 0.7 + dust * nz, 0, 0.8)); return a; });
      const rough = clamp(ro + gr * 0.3 + dust * 0.4, 0.03, 1), metal = me * (1 - dust * 0.6);
      const ndl = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]), wrapD = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2] + 0.25) / 1.25) * 0.15;
      const ndh = Math.max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]), shin = mix(520, 8, Math.pow(rough, 0.7));
      const spec0 = Math.pow(ndh, shin) * (shin + 8) / 25.1 * ndl * sh;
      const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1, fres = 0.04 + 0.96 * Math.pow(1 - nz, 5);
      const envK = rz > 0 ? smooth(-0.1, 0.9, rz) : 0, envLight = Math.max(0, rx * L[0] + ry * L[1]) * 0.6 * smooth(-0.2, 0.4, rz);
      const skyAmt = 0.55 + 0.45 * nz, gnd = clamp(0.5 - nz * 0.5 + Math.max(0, nx * -L[0] + ny * -L[1]) * 0.4, 0, 1);
      const nxy = Math.hypot(nx, ny) || 1, rim = Math.pow(1 - nz, 3) * 0.46 * (0.25 + 0.75 * Math.max(0, (nx * L[0] + ny * L[1]) / nxy / Math.hypot(L[0], L[1])));
      for (let ch = 0; ch < 3; ch++) {
        const sc0 = mix(0.04, al[ch] * 1.6 + 0.02, metal), dif = al[ch] * (1 - metal * 0.6);
        let col = dif * (sun[ch] * (ndl * sh + wrapD) + sky[ch] * skyAmt * ao * 1.2 + bounce[ch] * gnd * ao * 0.7);
        col += sc0 * sun[ch] * spec0 * (1 - rough * 0.5);
        const env = mix(bounce[ch] * 0.9, sky[ch] * 1.3 + [0.5, 0.45, 0.38][ch] * envLight, envK);
        col += env * mix(sc0, 1, fres) * (1 - rough) * ao * (0.4 + 0.6 * sh);
        col += rim * [0.55, 0.6, 0.68][ch] * ao * (1 - rough * 0.6) * (0.4 + 0.6 * metal);
        col += EM[k * 3 + ch];
        out[k * 4 + ch] = col * (job.expo || 1);
      }
      const em = Math.max(EM[k * 3], EM[k * 3 + 1], EM[k * 3 + 2]); if (em > 0.05) glow[k] = clamp(em / 2.2, 0, 1);
    }
    // ---- tone map, downsample 2x (colour) and 4x (glow) ----
    const T = S / 2, rgba = new Uint8ClampedArray(T * T * 4), Tg = S / 4, g8 = new Uint8ClampedArray(Tg * Tg * 4);
    const tm = v => { const a = v * (2.51 * v + 0.03), b = v * (2.43 * v + 0.59) + 0.14; return Math.pow(clamp(a / b, 0, 1), 1 / 2.2); };
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { let r = 0, g = 0, b = 0, a = 0;
      for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) { const k = (j * 2 + dj) * S + i * 2 + di; if (!AL[k]) continue; a += 1; r += tm(out[k * 4]); g += tm(out[k * 4 + 1]); b += tm(out[k * 4 + 2]); }
      const o = (j * T + i) * 4; if (a) { rgba[o] = r / a * 255; rgba[o + 1] = g / a * 255; rgba[o + 2] = b / a * 255; rgba[o + 3] = a / 4 * 255; } }
    for (let j = 0; j < Tg; j++) for (let i = 0; i < Tg; i++) { let gl = 0; for (let dj = 0; dj < 4; dj++) for (let di = 0; di < 4; di++) gl += glow[(j * 4 + dj) * S + i * 4 + di];
      const gv = Math.min(255, gl / 16 * 255 * 1.6), o = (j * Tg + i) * 4; g8[o] = gv; g8[o + 1] = gv; g8[o + 2] = gv; g8[o + 3] = 255; }
    return { rgba, glow: g8, T, Tg };
  }
  /* ground shadow of the whole model (body + legs/treads) at low res: cast shadow marched toward the light over z = 0, plus a soft
     contact blob. Returns an alpha mask (white RGB, alpha = darkness) of S x S over `world` units. */
  function shadow(job) {
    const { S, world, ang } = job, N = S * S, px = world / S, c = Math.cos(ang), s = Math.sin(ang);
    const sc = scene(Object.assign({}, job, { layer: 'all' })), prims = sc.draw, H = new Float32Array(N), C = new Float32Array(N), zk = job.zk || 0.8;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i, sx = (i + 0.5) * px - world / 2, sy = (j + 0.5) * px - world / 2, x = sx * c + sy * s, y = -sx * s + sy * c;
      let best = 0; for (const q of prims) { const dx = x - q.bx, dy = y - q.by; if (dx * dx + dy * dy > q.br * q.br) continue; const z = q.h(x, y); if (z > best) best = z; }
      H[k] = best * zk; C[k] = best > 0.05 ? 1 : 0; }
    const lxy = Math.hypot(L[0], L[1]), ldx = L[0] / lxy, ldy = L[1] / lxy, rise = L[2] / lxy, out = new Uint8ClampedArray(N * 4);
    // blur coverage for the contact blob (separable box x2)
    const blur = (A, r) => { const B = new Float32Array(N); for (let j = 0; j < S; j++) { let acc = 0; for (let i = -r; i <= r; i++) acc += A[j * S + clamp(i, 0, S - 1)]; for (let i = 0; i < S; i++) { B[j * S + i] = acc / (2 * r + 1); acc += A[j * S + clamp(i + r + 1, 0, S - 1)] - A[j * S + clamp(i - r, 0, S - 1)]; } }
      const D = new Float32Array(N); for (let i = 0; i < S; i++) { let acc = 0; for (let j = -r; j <= r; j++) acc += B[clamp(j, 0, S - 1) * S + i]; for (let j = 0; j < S; j++) { D[j * S + i] = acc / (2 * r + 1); acc += B[clamp(j + r + 1, 0, S - 1) * S + i] - B[clamp(j - r, 0, S - 1) * S + i]; } } return D; };
    const rb = Math.max(1, Math.round((job.blobR || 3) / px)), CB = blur(blur(C, rb), rb);
    const SHD = new Float32Array(N);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i; let sh = 0;
      for (let t = px; t < world * 0.6; t += px * 0.8) { const ii = Math.round(i + ldx * t / px), jj = Math.round(j + ldy * t / px); if (ii < 0 || jj < 0 || ii >= S || jj >= S) break;
        const hh = H[jj * S + ii], ray = t * rise; if (hh > ray) { sh = Math.max(sh, clamp((hh - ray) / (t * 0.18 + px), 0, 1)); if (sh >= 1) break; } }
      SHD[k] = sh; }
    const SB = blur(SHD, Math.max(1, Math.round(0.9 / px)));
    for (let k = 0; k < N; k++) { const a = clamp(Math.max(SB[k] * 0.92, CB[k] * 0.75), 0, 1); out[k * 4] = out[k * 4 + 1] = out[k * 4 + 2] = 0; out[k * 4 + 3] = a * 255; }
    return { rgba: out, T: S };
  }
  return (job) => job.layer === 'shadow' ? shadow(job) : render(job);
}

let __pool = null;
function pool() {
  if (__pool) return __pool;
  const src = 'const render = (' + CORE.toString() + ')(); self.onmessage = e => { const r = render(e.data); const tr = [r.rgba.buffer]; if (r.glow) tr.push(r.glow.buffer); self.postMessage(r, tr); };';
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const n = Math.max(2, Math.min(4, navigator.hardwareConcurrency || 4)), ws = [];
  for (let i = 0; i < n; i++) ws.push(new Worker(url));
  __pool = { run(jobs) { return new Promise(res => { if (!jobs.length) return res([]); const out = new Array(jobs.length); let next = 0, done = 0;
    const feed = w => { if (next >= jobs.length) return; const id = next++; w.onmessage = e => { out[id] = e.data; done++; if (done === jobs.length) res(out); else feed(w); }; w.postMessage(jobs[id]); };
    for (const w of ws) feed(w); }); } };
  return __pool;
}

/* ---------- atlas layouts (cell px, world units per cell); keep in sync with js/07g-paint-tithe.js via tithe.json ---------- */
const TL = {
  bailiff: { cell: 384, world: 58, legs: { cell: 192, world: 30, frames: 8, ang: 16 }, shadow: { cell: 128, world: 100 }, wreck: { cell: 320, world: 58, ang: 16 } },
  shear: { cell: 384, world: 58, hot: true, legs: { cell: 192, world: 32, frames: 8, ang: 16 }, shadow: { cell: 128, world: 100 }, wreck: { cell: 320, world: 58, ang: 16 } },
  assessor: { cell: 704, world: 110, legs: { cell: 320, world: 84, frames: 6, ang: 16 }, shadow: { cell: 160, world: 160 }, wreck: { cell: 576, world: 110, ang: 16 } },
  prime: { cell: 896, world: 150, legs: 'assessor', shadow: { cell: 192, world: 220 }, wreck: 'assessor' },
  levy: { cell: 384, world: 60, legs: { cell: 256, world: 48, frames: 4, ang: 16 }, shadow: { cell: 128, world: 100 }, wreck: { cell: 320, world: 60, ang: 16 } },
  lien: { cell: 288, world: 44, shadow: { cell: 96, world: 50, zk: 0.15 }, wreck: { cell: 256, world: 44, ang: 16 } },
  ship: { cell: 960, world: 152, ang: 32, shadow: { cell: 160, world: 160, zk: 0.05, ang: 32 } },
};
window.bake = async (opts = {}) => {
  const parts = (opts.parts || 'bailiff').split(','), q = +(opts.q || 0.88), SS = 2, outs = [], P = pool(), t0 = performance.now(), manifest = { angles: 32, cols: 8, units: {}, objects: {} };
  const atlas = (cells, cell, cols) => { const rows = Math.ceil(cells.length / cols), cv = canvas(cols * cell, rows * cell), g = cv.getContext('2d');
    cells.forEach((r, i) => { if (r) g.putImageData(new ImageData(r, cell, cell), (i % cols) * cell, Math.floor(i / cols) * cell); }); return cv; };
  const log = s => console.log(s, ((performance.now() - t0) / 1000).toFixed(1) + ' s');
  const PV = {};
  async function angles(unit, extra, n, cell, world, layer, more = {}) { // n angles -> {cells, glows}
    const jobs = []; for (let i = 0; i < n; i++) jobs.push(Object.assign({ unit, layer, ang: i / n * Math.PI * 2, S: layer === 'shadow' ? cell : cell * SS, world, aoU: more.aoU || 1 }, extra));
    const res = await P.run(jobs); return { cells: res.map(r => r.rgba), glows: res.map(r => r.glow), gcell: res[0].Tg };
  }
  for (const u of parts) {
    if (TL[u] && u !== 'ship') {
      const T = TL[u], aoU = T.world / 58, man = manifest.units[u] = { cell: T.cell, world: T.world, glowCell: T.cell / 2 };
      // body (shear: two frames, rest + wind-up)
      const fr = T.hot ? [false, true] : [false], bodyCells = [], glowCells = [];
      for (const hot of fr) { const r = await angles(u, { hot, ph: 0 }, 32, T.cell, T.world, 'body', { aoU }); bodyCells.push(...r.cells); glowCells.push(...r.glows); }
      const bcv = atlas(bodyCells, T.cell, 8); outs.push({ file: 'tithe-' + u + '.webp', url: webp(bcv, q) }); PV[u] = { cv: bcv, cell: T.cell };
      outs.push({ file: 'tithe-' + u + '-glow.webp', url: webp(atlas(glowCells, T.cell / 2, 8), 0.82) }); man.frames = fr.length;
      log(u + ' body');
      if (T.legs && typeof T.legs === 'object') { const Lg = T.legs, cells = [];
        for (let f = 0; f < Lg.frames; f++) { const r = await angles(u, { ph: f / Lg.frames * Math.PI * 2, frame: f }, Lg.ang, Lg.cell, Lg.world, 'legs', { aoU }); cells.push(...r.cells); }
        const lcv = atlas(cells, Lg.cell, Lg.ang); outs.push({ file: 'tithe-' + u + '-legs.webp', url: webp(lcv, q) }); man.legs = Lg; PV[u].legs = { cv: lcv, ...Lg };
        log(u + ' legs'); } else if (T.legs) man.legs = T.legs;
      { const Sd = T.shadow, r = await angles(u, { ph: 0, zk: Sd.zk || 0.8, blobR: T.world * 0.05 }, 32, Sd.cell, Sd.world, 'shadow'); outs.push({ file: 'tithe-' + u + '-shadow.webp', url: webp(atlas(r.cells, Sd.cell, 8), 0.8) }); man.shadow = Sd; PV[u].sh = { cv: atlas(r.cells, Sd.cell, 8), ...Sd }; log(u + ' shadow'); }
      if (T.wreck && typeof T.wreck === 'object') { const Wk = T.wreck, r = await angles(u, { wreck: 1, ph: 0.6, seed: 3 }, Wk.ang, Wk.cell * 1, Wk.world, 'all', { aoU });
        const wcv = atlas(r.cells, Wk.cell, 8); outs.push({ file: 'tithe-' + u + '-wreck.webp', url: webp(wcv, q) }); outs.push({ file: 'tithe-' + u + '-wreckglow.webp', url: webp(atlas(r.glows, Wk.cell / 2, 8), 0.8) });
        man.wreck = Wk; PV[u].wr = { cv: wcv, ...Wk }; log(u + ' wreck'); } else if (T.wreck) man.wreck = T.wreck;
    }
    if (u === 'ship') { const T = TL.ship; const r = await angles('ship', {}, 32, T.cell, T.world, 'body', { aoU: 2.2 });
      const cv = atlas(r.cells, T.cell, 8); outs.push({ file: 'tithe-ship.webp', url: webp(cv, q) }); outs.push({ file: 'tithe-ship-glow.webp', url: webp(atlas(r.glows, T.cell / 2, 8), 0.8) });
      const sd = await angles('ship', { zk: 0.05, blobR: 6 }, 32, T.shadow.cell, T.shadow.world, 'shadow'); outs.push({ file: 'tithe-ship-shadow.webp', url: webp(atlas(sd.cells, T.shadow.cell, 8), 0.8) });
      manifest.objects.ship = { cell: T.cell, world: T.world, glowCell: T.cell / 2, shadow: T.shadow }; PV.ship = { cv, cell: T.cell }; log('ship'); }
    if (u === 'fab') { const cell = 1152, world = 160; for (const dead of [0, 1]) { const r = await angles('fab', { dead, seed: 5 }, 1, cell, world, 'body', { aoU: 2.4 });
        const cv = canvas(cell, cell), g = cv.getContext('2d'); g.putImageData(new ImageData(r.cells[0], cell, cell), 0, 0);
        const sd = await angles('fab', { dead, zk: 0.7, blobR: 5 }, 1, 384, world, 'shadow'); const sc = canvas(384, 384); sc.getContext('2d').putImageData(new ImageData(sd.cells[0], 384, 384), 0, 0);
        const all = canvas(cell, cell), ga = all.getContext('2d'); ga.globalAlpha = 0.8; ga.drawImage(sc, 0, 0, cell, cell); ga.globalAlpha = 1; ga.drawImage(cv, 0, 0);
        outs.push({ file: 'tithe-fab' + (dead ? '-dead' : '') + '.webp', url: webp(all, q) });
        const gc = canvas(cell / 2, cell / 2); gc.getContext('2d').putImageData(new ImageData(r.glows[0], cell / 2, cell / 2), 0, 0); outs.push({ file: 'tithe-fab' + (dead ? '-dead' : '') + '-glow.webp', url: webp(gc, 0.8) });
        PV['fab' + dead] = { cv: all, cell }; }
      manifest.objects.fab = { cell, world }; log('fab'); }
    if (u === 'vent') { const cell = 256, world = 40, cells = [], glows = [];
      for (const [open, dead] of [[0, 0], [0.5, 0], [1, 0], [0, 1]]) { const r = await angles('vent', { open, dead, seed: 7 }, 16, cell, world, 'body', { aoU: 0.8 }); cells.push(...r.cells); glows.push(...r.glows); }
      const cv = atlas(cells, cell, 16); outs.push({ file: 'tithe-vent.webp', url: webp(cv, q) }); outs.push({ file: 'tithe-vent-glow.webp', url: webp(atlas(glows, cell / 2, 16), 0.8) });
      manifest.objects.vent = { cell, world, ang: 16, frames: ['closed', 'half', 'open', 'dead'] }; PV.vent = { cv, cell }; log('vent'); }
    if (u === 'rocket') { const cell = 128, world = 24, r = await angles('rocket', {}, 1, cell, world, 'body', { aoU: 0.3 });
      const cv = canvas(cell, cell); cv.getContext('2d').putImageData(new ImageData(r.cells[0], cell, cell), 0, 0); outs.push({ file: 'tithe-rocket.webp', url: webp(cv, 0.9) }); manifest.objects.rocket = { cell, world }; }
    if (u === 'pad') { outs.push(...await bakePad(q)); manifest.objects.pad = { world: 360 }; log('pad'); }
  }
  outs.push({ file: 'tithe-' + parts.join('-') + '.json', json: manifest });
  if (opts.preview !== '0') { // contact sheet on a ground colour: angles in a row, legs under bodies, shadow under all; game size and 3x
    const pv = canvas(2000, 1400), g = pv.getContext('2d'); g.fillStyle = '#6a4330'; g.fillRect(0, 0, 2000, 1400);
    for (let n = 0; n < 20000; n++) { g.fillStyle = 'rgba(' + (n % 2 ? '40,24,14' : '150,100,70') + ',0.22)'; g.fillRect((n * 397) % 2000, (n * 733) % 1400, 2 + n % 3, 2 + n % 2); }
    let y = 10;
    for (const k in PV) { const p = PV[k]; if (!p.cv) continue; const sz = Math.min(380, 2000 / 6), isU = !!TL[k] && k !== 'ship';
      const draw = (x, yy, i, S) => { if (isU) { const T = TL[k]; if (p.sh) { const sw = S * p.sh.world / T.world; g.drawImage(p.sh.cv, (i % 8) * p.sh.cell, Math.floor(i / 8) * p.sh.cell, p.sh.cell, p.sh.cell, x - sw / 2, yy - sw / 2, sw, sw); }
          if (p.legs) { const L2 = p.legs, li = Math.round(i / 32 * L2.ang) % L2.ang, sw = S * L2.world / T.world; g.drawImage(L2.cv, li * L2.cell, 0, L2.cell, L2.cell, x - sw / 2, yy - sw / 2, sw, sw); } }
        g.drawImage(p.cv, (i % 8) * p.cell, Math.floor(i / 8) * p.cell, p.cell, p.cell, x - S / 2, yy - S / 2, S, S); };
      if (k.startsWith('fab')) { g.drawImage(p.cv, k === 'fab0' ? 20 : 620, y, 560, 560); if (k === 'fab1') y += 570; continue; }
      if (k === 'vent') { for (let f = 0; f < 4; f++) g.drawImage(p.cv, (f * 16 + 2) % 16 * p.cell, Math.floor((f * 16 + 2) / 16) * p.cell, p.cell, p.cell, 20 + f * 220, y, 200, 200); y += 210; continue; }
      [0, 4, 12, 20, 28].forEach((i, n) => draw(200 + n * 390, y + sz / 2, i, sz)); y += sz + 4;
      for (let i = 0; i < 32; i += 2) draw(60 + (i / 2) * 120, y + 60, i, 110); y += 124;
      if (p.wr) { for (let i = 0; i < 16; i += 2) g.drawImage(p.wr.cv, (i % 8) * p.wr.cell, Math.floor(i / 8) * p.wr.cell, p.wr.cell, p.wr.cell, 40 + (i / 2) * 230, y, 220, 220); y += 226; }
      if (y > 1300) break; }
    outs.push({ file: '_preview-tithe-' + parts.join('-') + '.png', url: pv.toDataURL('image/png') });
  }
  return outs;
};

/* the concrete fabricator pad (not rotated): bevelled octagon slab, slab joints, oil, scuffs, cracks, hazard rim, anchor bolts,
   scorched apron. 2048 px for 360 world units, rendered row by row in this page (no workers needed: one image). */
async function bakePad(q) {
  const S = 2048, W = 360, px = W / S, c = S / 2, H = new Float32Array(S * S), A = new Float32Array(S * S * 3), AL = new Float32Array(S * S), R = new Float32Array(S * S);
  const Hh = 112, ch = 26, oct = [-Hh + ch, -Hh, Hh - ch, -Hh, Hh, -Hh + ch, Hh, Hh - ch, Hh - ch, Hh, -Hh + ch, Hh, -Hh, Hh - ch, -Hh, -Hh + ch];
  const sd = (x, y) => { const n = oct.length / 2; let d = (x - oct[0]) ** 2 + (y - oct[1]) ** 2, s = 1; for (let i = 0, j = n - 1; i < n; j = i, i++) { const ex = oct[j * 2] - oct[i * 2], ey = oct[j * 2 + 1] - oct[i * 2 + 1], wx = x - oct[i * 2], wy = y - oct[i * 2 + 1];
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), bx = wx - ex * t, by = wy - ey * t; d = Math.min(d, bx * bx + by * by); const c1 = y >= oct[i * 2 + 1], c2 = y < oct[j * 2 + 1], c3 = ex * wy > ey * wx; if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s; } return s * Math.sqrt(d); };
  const lin = v => Math.pow(v, 2.2), nz = (x, y, s, o = 4) => fbm(((x / W) + 2) % 1, ((y / W) + 2) % 1, 8, o, s);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i, x = (i + 0.5) * px - W / 2, y = (j + 0.5) * px - W / 2, d = sd(x, y);
    if (d > 0) continue;
    AL[k] = smooth(0, -0.6, d);
    let h = 1.6 * smooth(0, -2.2, d);
    const jx = ((x + Hh) % 37 + 37) % 37, jy = ((y + Hh) % 37 + 37) % 37, joint = Math.min(Math.min(jx, 37 - jx), Math.min(jy, 37 - jy));
    h -= 0.3 * Math.exp(-(joint * joint) / 0.08);
    const n1 = nz(x, y, 3), n2 = nz(x * 3, y * 3, 7, 3), crack = Math.abs(nz(x * 1.5 + 50, y * 1.5, 11, 4) - 0.5); h -= crack < 0.008 ? 0.4 * (1 - crack / 0.008) * smooth(0.45, 0.6, nz(x, y, 13, 2)) : 0;
    h += (n2 - 0.5) * 0.25;
    let col = [0.47, 0.46, 0.43].map(v => v * (0.82 + 0.3 * n1));
    const oil = smooth(0.62, 0.72, nz(x * 0.8 + 9, y * 0.8, 17, 4)); col = col.map((v, ch) => mix(v, [0.06, 0.055, 0.05][ch], oil * 0.8)); R[k] = mix(0.85, 0.35, oil);
    const scuff = smooth(0.55, 0.85, nz(x * 0.3 + y * 0.9, y * 0.12, 19, 3)) * 0.25; col = col.map(v => v * (1 - scuff));
    const ed = -d; if (ed > 2 && ed < 15) { const st = Math.floor((x + y + 1000) / 9) % 2; const wear = smooth(0.5, 0.7, nz(x * 2, y * 2, 23, 3)); const yc = st ? [0.62, 0.47, 0.08] : [0.06, 0.055, 0.05]; col = col.map((v, ch) => mix(yc[ch] * (0.85 + 0.25 * n1), v, wear * 0.7)); R[k] = 0.6; }
    if (joint < 0.5) col = col.map(v => v * (0.72 + 0.2 * n2));
    for (const [bx, by] of [[-Hh + 12, -Hh + 30], [Hh - 12, -Hh + 30], [-Hh + 12, Hh - 30], [Hh - 12, Hh - 30], [-Hh + 30, -Hh + 12], [Hh - 30, -Hh + 12], [-Hh + 30, Hh - 12], [Hh - 30, Hh - 12]]) { const dd = Math.hypot(x - bx, y - by); if (dd < 2.2) { h += 0.8 * Math.sqrt(1 - (dd / 2.2) ** 2); col = [0.2, 0.2, 0.21]; R[k] = 0.35; } }
    H[k] = h * 2.2; for (let ch2 = 0; ch2 < 3; ch2++) A[k * 3 + ch2] = lin(Math.min(1, col[ch2]) ) ** (1 / 2.2) * 0.95; }
  const rgba = shadeHeight(H, A, S, S, { wrap: false, strength: 1.0, ao: 0.7, aoR: 4, spec: 0.08, shine: 18, rough: R, alpha: AL, amb: 0.42 });
  const cv = toCanvas(rgba, S, S), out = canvas(S, S), g = out.getContext('2d');
  const sg = g.createRadialGradient(c, c, S * 0.3, c, c, S * 0.5); sg.addColorStop(0, 'rgba(14,12,11,.55)'); sg.addColorStop(1, 'rgba(14,12,11,0)'); g.fillStyle = sg; g.fillRect(0, 0, S, S); // scorched apron
  g.drawImage(cv, 0, 0);
  return [{ file: 'tithe-fabpad.webp', url: webp(out, q) }];
}
