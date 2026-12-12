/* Vehicles baker (part 2): turrets, the Oathkeeper walker, the Dustjack rover, emplacements, the Breakwater wall, the guard dog
   drone and the strike jet. Same method as soldier.js: each machine is built from analytic height primitives (bevelled boxes,
   extruded polygons, discs, ellipsoid caps, capsules, tyres) in its own frame (+x forward, +y its right, z up, model units =
   the old procedural drawing's units), rotated to each of 32 angles and THEN lit in screen space (key light top-left), so the
   light never turns with the sprite. Per pixel: union of primitive tops -> height + material; analytic normals; weathering
   (mottled paint, edge wear to bare steel on convex edges, scratches, chipped trim, rust and grime, dust in cavities); soft
   self-shadow marched toward the light; 3-radius AO; sun + sky + warm bounce + GGX-ish specular + env reflection + rim; filmic
   tone map; a soft cast shadow and contact AO on the ground inside the cell (premultiplied); 2x supersampled.
   Emissive parts also go into a grayscale glow atlas.
   Usage: node tools/bake/run.mjs vehicles set=turrets|walker|rover|emp|misc|all [preview=1] [only=name]
   Every atlas: cells of `cell` px showing `world` game units, pivot = cell centre, cell i = content turned i/32 turn clockwise
   (8 columns unless the manifest says otherwise). See vehicles.json. */
function VCORE() {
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
  // ---------- materials: c albedo (linear), r roughness, m metalness, e emissive (linear), p = painted (wears, chips, rusts) ----------
  const M = {
    olive: { c: hex('#363a2d'), r: 0.5, m: 0.25, p: 1 }, olive2: { c: hex('#404435'), r: 0.5, m: 0.25, p: 1 },
    char: { c: hex('#25272a'), r: 0.52, m: 0.25, p: 1 }, char2: { c: hex('#2e3134'), r: 0.52, m: 0.25, p: 1 },
    gun: { c: hex('#1e2125'), r: 0.3, m: 0.85 }, steel: { c: hex('#80858c'), r: 0.3, m: 0.95 }, dark: { c: hex('#141618'), r: 0.6, m: 0.2 },
    rubber: { c: hex('#151617'), r: 0.85, m: 0 }, yellow: { c: hex('#d49c24'), r: 0.4, m: 0.2, p: 1, trim: 1 }, black: { c: hex('#141414'), r: 0.5, m: 0.2, p: 1 },
    glass: { c: hex('#060c10'), r: 0.16, m: 0.2 }, visor: { c: hex('#06222c'), r: 0.05, m: 0.3, e: [0.05, 0.5, 0.62], g: 1 },
    lensR: { c: hex('#2a0606'), r: 0.05, m: 0.2, e: [0.95, 0.12, 0.08], g: 1 }, lensG: { c: hex('#0c2a0a'), r: 0.05, m: 0.2, e: [0.25, 0.95, 0.2], g: 1 },
    lensO: { c: hex('#2a1606'), r: 0.05, m: 0.2, e: [1.0, 0.45, 0.1], g: 1 }, lensC: { c: hex('#062026'), r: 0.05, m: 0.2, e: [0.12, 0.7, 0.85], g: 1 },
    lamp: { c: hex('#cfc8a8'), r: 0.1, m: 0.1 }, tail: { c: hex('#4a0e0a'), r: 0.1, m: 0.1 },
    brass: { c: hex('#b88c3c'), r: 0.25, m: 0.95 }, sand: { c: hex('#77684b'), r: 0.9, m: 0, cloth: 1 }, sand2: { c: hex('#6a5c42'), r: 0.9, m: 0, cloth: 1 },
    canvas: { c: hex('#3a3a2c'), r: 0.85, m: 0, cloth: 1 }, conc: { c: hex('#41464a'), r: 0.78, m: 0.2, p: 1 }, bore: { c: hex('#050505'), r: 0.9, m: 0 },
    hot: { c: hex('#1a0d06'), r: 0.6, m: 0.4, e: [0.5, 0.16, 0.03], g: 1 }, helmet: { c: hex('#24384e'), r: 0.12, m: 0.6 },
    seat: { c: hex('#2a2620'), r: 0.8, m: 0 }, white: { c: hex('#c8c8c0'), r: 0.5, m: 0.1, p: 1 },
  };
  const NONE = -1e9;
  // ---------- primitives (o: det(u,v,d) extra height, mat(u,v,d) material override, top(u,v) height offset) ----------
  function frame(cx, cy, rot) { const c = Math.cos(rot), s = Math.sin(rot); return (x, y) => { const dx = x - cx, dy = y - cy; return [dx * c + dy * s, -dx * s + dy * c]; }; }
  function ext(cx, cy, rot, br, sdf, ztop, bv, mat, o = {}) { // flat-topped extrusion of a 2D signed-distance shape, bevelled edge
    const loc = frame(cx, cy, rot);
    return { bx: cx, by: cy, br: br + 0.5, mat, o, uv: loc,
      h(x, y) { const [u, v] = loc(x, y), d = sdf(u, v); if (d >= 0) return NONE; const e = Math.min(-d, bv); let z = ztop - bv + Math.sqrt(Math.max(0, bv * bv - (bv - e) * (bv - e)));
        if (o.top) z += o.top(u, v); if (o.det) z += o.det(u, v, d); return z; }, d(x, y) { const [u, v] = loc(x, y); return sdf(u, v); } };
  }
  const sdBox = (hx, hy, rr = 0) => (u, v) => { const qx = Math.abs(u) - hx + rr, qy = Math.abs(v) - hy + rr; return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - rr; };
  const box = (cx, cy, z, hx, hy, bv, rot = 0, mat = 'char', o = {}) => ext(cx, cy, rot, Math.hypot(hx, hy), sdBox(hx, hy, o.rr || 0), z, bv, mat, o);
  const disc = (cx, cy, z, r, bv, mat = 'char', o = {}) => ext(cx, cy, 0, r, (u, v) => Math.hypot(u, v) - r, z, bv, mat, o);
  function sdPoly(P) { return (u, v) => { let d = 1e9, s = 1; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, ay] = P[j], [bx, by] = P[i], ex = bx - ax, ey = by - ay, wx = u - ax, wy = v - ay;
      const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1), dx = wx - ex * t, dy = wy - ey * t; d = Math.min(d, dx * dx + dy * dy);
      if ((ay > v) !== (by > v) && u < (bx - ax) * (v - ay) / (by - ay) + ax) s = -s; } return s * Math.sqrt(d); }; }
  const poly = (P, z, bv, mat, o = {}) => { let cx = 0, cy = 0; for (const p of P) { cx += p[0]; cy += p[1]; } cx /= P.length; cy /= P.length; let br = 0; for (const p of P) br = Math.max(br, Math.hypot(p[0] - cx, p[1] - cy));
    const sd = sdPoly(P);
    return { bx: cx, by: cy, br: br + 0.5, mat, o, uv: (x, y) => [x, y],
      h(x, y) { const d = sd(x, y); if (d >= 0) return NONE; const e = Math.min(-d, bv); let zz = z - bv + Math.sqrt(Math.max(0, bv * bv - (bv - e) * (bv - e))); if (o.top) zz += o.top(x, y); if (o.det) zz += o.det(x, y, d); return zz; } }; };
  function ell(cx, cy, cz, a, b, c, rot = 0, mat = 'olive', o = {}) { // superellipsoid cap
    const loc = frame(cx, cy, rot), p = o.p || 2, q = o.q || 0.5;
    return { bx: cx, by: cy, br: Math.max(a, b) * 1.05, mat, o, uv(x, y) { const [u, v] = loc(x, y); return [u / a, v / b]; },
      h(x, y) { const [u0, v0] = loc(x, y), u = u0 / a, v = v0 / b; const r = p === 2 ? u * u + v * v : Math.pow(Math.abs(u), p) + Math.pow(Math.abs(v), p); if (r >= 1) return NONE;
        let z = cz + c * Math.pow(1 - r, q); if (o.det) z += o.det(u, v, r); return z; } };
  }
  function cap(x0, y0, z0, x1, y1, z1, r0, r1, mat = 'gun', o = {}) { // capsule (top surface): barrels, struts, pipes
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-6, L = Math.sqrt(l2);
    return { bx: (x0 + x1) / 2, by: (y0 + y1) / 2, br: L / 2 + Math.max(r0, r1) + 0.5, mat, o,
      uv(x, y) { const t = ((x - x0) * dx + (y - y0) * dy) / l2, s = ((x - x0) * -dy + (y - y0) * dx) / L; return [t, s / (r0 + (r1 - r0) * clamp(t, 0, 1))]; },
      h(x, y) { let t = ((x - x0) * dx + (y - y0) * dy) / l2; if (o.flatEnd && (t < 0 || t > 1)) return NONE; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = x0 + dx * t - x, py = y0 + dy * t - y, d2 = px * px + py * py, r = r0 + (r1 - r0) * t;
        if (d2 >= r * r) return NONE; let z = z0 + (z1 - z0) * t + Math.sqrt(r * r - d2) * (o.flat || 1); if (o.det) z += o.det(t, Math.sqrt(d2) / r, t * L); return z; } };
  }
  function tyre(cx, cy, rot, R, hw, zc, phase, mat = 'rubber') { // a wheel seen from above: axle along v, the tread rolls with phase
    const loc = frame(cx, cy, rot);
    return { bx: cx, by: cy, br: Math.hypot(R, hw) + 0.5, mat, o: {}, uv: loc,
      h(x, y) { const [u, v] = loc(x, y); if (Math.abs(u) >= R || Math.abs(v) >= hw) return NONE; const side = smooth(hw, hw - 1.6, Math.abs(v)), zr = Math.sqrt(R * R - u * u);
        const th = Math.asin(u / R) * R + phase, lug = Math.abs(((th - Math.abs(v) * 0.55) / 2.2 % 1 + 1) % 1 - 0.5) < 0.2 && Math.abs(v) > 0.6 ? 0.55 : 0, rib = Math.abs(v) < 0.45 ? 0.25 : 0;
        return zc + zr * (0.55 + 0.45 * side) - (1 - side) * 0.6 + lug * side + rib * side; } };
  }
  const groove = (d, w, depth) => -depth * Math.exp(-(d * d) / (w * w));
  const rivet = (u, v, x, y, r = 0.55) => { const d2 = (u - x) * (u - x) + (v - y) * (v - y); return d2 < r * r ? 0.35 * Math.sqrt(1 - d2 / (r * r)) : 0; };
  const rivRow = (u, v, x0, x1, y, n, r) => { let z = 0; for (let i = 0; i < n; i++) z += rivet(u, v, x0 + (x1 - x0) * (n > 1 ? i / (n - 1) : 0.5), y, r); return z; };
  const stripes = (u, v, w, a = 'yellow', b = 'black') => (Math.floor((u + v) / w) & 1) ? b : a;
  const ring = (r, r0, r1) => r > r0 && r < r1;

  // ---------- models: return { P: prims, pv: [pivot x, y] } in model units ----------
  const MODELS = {
    tbase() { const P = [];
      for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.5, c = Math.cos(a), s = Math.sin(a);
        P.push(cap(c * 4, s * 4, 6.5, c * 21, s * 21, 2.2, 2.5, 1.9, 'char2', { det: (t) => groove(Math.sin(t * 22), 0.25, 0.15) + groove(t - 0.55, 0.03, 0.4) }));
        P.push(cap(c * 7, s * 7, 8.5, c * 15, s * 15, 4.5, 1.1, 1.0, 'steel'));
        P.push(disc(c * 22.5, s * 22.5, 3.2, 3.8, 1.0, 'gun', { det: (u, v) => groove(Math.hypot(u, v) - 2.4, 0.18, 0.4) + (Math.hypot(u, v) < 0.8 ? 0.4 : 0) }));
        P.push(box(c * 14, s * 14, 7.2, 2.2, 1.4, 0.6, a, 'yellow', { mat: (u, v) => stripes(u, v, 1.2) })); }
      P.push(disc(0, 0, 10, 13.5, 2.6, 'char', { det: (u, v) => { const r = Math.hypot(u, v), a = Math.atan2(v, u); let z = groove(r - 10.5, 0.25, 0.6) + groove(r - 6.5, 0.2, 0.35); for (let i = 0; i < 10; i++) { const b = i / 10 * TAU; z += rivet(u, v, Math.cos(b) * 12, Math.sin(b) * 12, 0.65); } return z; },
        mat: (u, v) => { const r = Math.hypot(u, v), a = Math.atan2(v, u); return ring(r, 10.9, 11.9) && (Math.floor((a + 3.2) / TAU * 24) & 1) ? 'yellow' : null; } }));
      return { P, pv: [0, 0] }; },
    sentry() { const P = [];
      P.push(box(0, 0, 21, 11, 11, 3.2, 0, 'olive', { rr: 2.5, top: (u, v) => -0.012 * (u * u + v * v),
        det: (u, v) => groove(u + 4, 0.18, 0.5) + groove(v - 3.5, 0.16, 0.35) * (u < -4 ? 1 : 0) + rivRow(u, v, -9, 8, -9.3, 6, 0.5) + rivRow(u, v, -9, 8, 9.3, 6, 0.5),
        mat: (u, v) => u < -8.6 && u > -10.4 ? stripes(u * 0.2, v, 2.4) : null }));
      P.push(poly([[6, -11.5], [13.5, -8.5], [13.5, 8.5], [6, 11.5]], 19.5, 2, 'char2', { det: (u, v) => groove(u - 10, 0.2, 0.4) }));
      P.push(box(10.5, 0, 18, 2.8, 6.8, 0.8, 0, 'gun'));
      P.push(box(-4.5, 6.6, 23.5, 4.6, 2.7, 1.0, 0, 'olive2', { det: (u, v) => groove(u, 0.2, 0.4) + groove(v, 0.15, 0.25) * (Math.abs(u) > 1 ? 1 : 0), mat: (u, v) => Math.abs(u) < 0.6 && Math.abs(v) < 1.6 ? 'steel' : null }));
      P.push(box(3.5, -4.5, 23.5, 3.4, 3.4, 1.0, 0, 'gun', { det: (u, v) => groove(Math.hypot(u, v) - 2.6, 0.15, 0.3) }));
      P.push(disc(4.4, -4.5, 24.4, 2.0, 0.9, 'lensR'));
      P.push(cap(-8, -8, 22.5, -15, -13, 24, 0.45, 0.35, 'dark'), disc(-8, -8, 22.6, 1.3, 0.5, 'gun'));
      return { P, pv: [0, 0] }; },
    sbarrel() { const P = [];
      P.push(cap(9, 0, 16.5, 29, 0, 16.5, 1.55, 1.45, 'gun'));
      P.push(cap(10.5, 0, 16.5, 20.5, 0, 16.5, 2.35, 2.35, 'char', { det: (t, d) => Math.sin(t * 9 * TAU) > 0.35 && d < 0.55 && t > 0.08 && t < 0.92 ? -1.2 : groove(t - 0.04, 0.03, 0.4) }));
      P.push(box(28.5, 0, 17.6, 1.8, 2.1, 0.6, 0, 'gun', { det: (u, v) => groove(v, 0.25, 0.7) }));
      return { P, pv: [19, 0] }; },
    mortar() { const P = [];
      P.push(ell(0, 0, 9, 14.5, 14.5, 8, 0, 'olive', { q: 0.45, det: (u, v, r) => groove(Math.sqrt(r) - 0.72, 0.03, 0.5) + groove(u + 0.25, 0.03, 0.35) * (Math.sqrt(r) < 0.72 ? 1 : 0),
        mat: (u, v, r) => Math.sqrt(r) > 0.82 && Math.sqrt(r) < 0.9 ? stripes(Math.atan2(v, u) * 4, 0, 0.6) : null }));
      P.push(box(5, 0, 15.5, 6, 7.5, 1.4, 0, 'char2', { det: (u, v) => rivet(u, v, -4, -5.5) + rivet(u, v, -4, 5.5) + rivet(u, v, 4, -5.5) + rivet(u, v, 4, 5.5) }));
      P.push(box(-7.5, 0, 16.6, 2.8, 2.8, 0.8, 0, 'gun'), disc(-7.5, 0, 17.2, 2.0, 0.8, 'lensG'));
      P.push(box(-3, -8, 15, 3, 2, 0.8, 0, 'gun'), box(-3, 8, 15, 3, 2, 0.8, 0, 'gun'));
      return { P, pv: [0, 0] }; },
    mtube() { const P = [];
      P.push(cap(1, 0, 15, 22, 0, 22, 5.6, 5.4, 'char', { det: (t) => groove(t - 0.22, 0.025, 0.8) + groove(t - 0.58, 0.025, 0.8) + groove(t - 0.9, 0.02, 0.5) }));
      P.push(ell(22.6, 0, 27.6, 3.0, 4.2, 0.3, 0, 'bore', { q: 0.5, det: (u, v, r) => -2.5 * (1 - r) }));
      P.push(box(14, 0, 22.5, 1.2, 6.2, 0.5, 0, 'yellow', { mat: (u, v) => stripes(0, v, 1.6) }));
      return { P, pv: [11, 0] }; },
    rsentry() { const P = [];
      P.push(box(-1, 0, 18, 11.5, 12.5, 3, 0, 'olive', { rr: 2, top: (u, v) => -0.01 * (u * u + v * v),
        det: (u, v) => groove(u - 2, 0.18, 0.45) + rivRow(u, v, -10, 9, -10.8, 6, 0.5) + rivRow(u, v, -10, 9, 10.8, 6, 0.5),
        mat: (u, v) => u < -9.5 && u > -11.3 ? stripes(0, v, 2.2) : null }));
      P.push(ell(-6, 0, 18.5, 4.2, 4.2, 3, 0, 'gun', { q: 0.5 }), disc(-6, 0, 21.8, 1.8, 0.8, 'lensO'));
      P.push(box(3, 0, 19.5, 3.5, 3, 1, 0, 'gun'));
      return { P, pv: [0, 0] }; },
    rtube() { const P = [];
      P.push(box(14, 0, 22.5, 10.5, 4.3, 1.6, 0, 'char2', { det: (u, v) => groove(u + 6, 0.2, 0.5) + groove(v, 0.15, 0.35) * (u < 5 ? 1 : 0) + rivRow(u, v, -8, 4, -3.4, 4, 0.45),
        mat: (u, v) => u > -8.2 && u < -6.4 ? stripes(0, v, 1.5) : null }));
      for (const s of [-1.9, 1.9]) { P.push(disc(24, s, 23.2, 1.55, 0.5, 'bore', { det: (u, v) => -1.2 * (1 - Math.hypot(u, v) / 1.55) })); P.push(ell(23.4, s, 22.6, 1.3, 1.15, 0.8, 0, 'lensO')); }
      return { P, pv: [14, 0] }; },
    // ---------- walker ----------
    wtorso(variant) { const P = [], dead = variant === 'dark';
      const hull = [[24, -10], [28, 0], [24, 10], [8, 16], [-12, 15], [-19, 8], [-19, -8], [-12, -15], [8, -16]];
      P.push(poly(hull, 30, 4.5, 'olive', { top: (u, v) => -0.008 * (u * u * 0.5 + v * v),
        det: (u, v) => groove(u + 6 + v * 0.06, 0.2, 0.6) + groove(u - 8 + Math.abs(v) * 0.08, 0.18, 0.45) * (Math.abs(v) > 8 ? 1 : 0) + groove(Math.abs(v) - 11.5, 0.18, 0.4) * (u < 6 && u > -16 ? 1 : 0)
          + rivRow(u, v, -15, 4, -13.2, 6, 0.5) + rivRow(u, v, -15, 4, 13.2, 6, 0.5) + rivRow(u, v, -15, -15, -6, 1, 0.5) + rivRow(u, v, -15, -15, 6, 1, 0.5),
        mat: (u, v) => { if (u < -12 && u > -18 && Math.abs(v) < 5) { const o = u + 15; for (let k = 0; k < 3; k++) { const x = -o - 3 + k * 3.2; if (Math.abs(v) * 0.55 - (x + 1.6) < 0.7 && Math.abs(v) * 0.55 - (x + 1.6) > -0.6) return 'yellow'; } }
          if (Math.abs(v) > 12.5 && u > -4 && u < 6) return 'yellow'; return null; } }));
      P.push(poly([[21, -7], [25, 0], [21, 7], [11, 8], [8, 0], [11, -8]], 33, 2, 'glass', { top: (u, v) => -0.02 * v * v, mat: (u, v) => !dead && u > 17.6 && u < 20.2 && Math.abs(v) < 5 ? 'visor' : null, det: (u, v) => groove(u - 14, 0.15, 0.3) }));
      P.push(poly([[22, -8.3], [26.4, 0], [22, 8.3], [11, 9.3], [7, 0], [11, -9.3]], 31.2, 1.2, 'gun'));
      // shoulder block for the cannon (left)
      P.push(box(3, -20.5, 31.5, 10, 7, 2.2, 0, 'char2', { det: (u, v) => groove(u - 3, 0.18, 0.4) + rivet(u, v, -7.5, -4.5) + rivet(u, v, -7.5, 4.5) + rivet(u, v, 7.5, -4.5) + rivet(u, v, 7.5, 4.5) }));
      P.push(box(2, -12.5, 28, 6, 1.8, 0.8, 0, 'gun', { det: (u) => groove(Math.sin(u * 3), 0.35, 0.3) })); // belt feed
      // rocket pod (right)
      P.push(box(5, 20, 32, 15, 9, 2.4, 0, 'char', { det: (u, v) => groove(u + 10.5, 0.2, 0.5) + rivRow(u, v, -12, 12, -7.8, 5, 0.45),
        mat: (u, v) => u > -13.2 && u < -10.8 ? stripes(0, v, 1.6) : null }));
      for (let k = 0; k < 4; k++) { const ty = 14.5 + (k % 2) * 8 - 20, tx = k < 2 ? 2 : 10; P.push(disc(5 + tx - 5, 20 + ty, 32.4, 3.1, 0.7, 'gun', { det: (u, v) => -2.4 * smooth(2.2, 1.0, Math.hypot(u, v)) })); P.push(ell(5 + tx - 5 + 0.4, 20 + ty, 30.2, 1.6, 1.6, 1.1, 0, dead ? 'dark' : 'lensO')); }
      P.push(box(18, 20, 31, 1.5, 8, 0.6, 0, 'gun'));
      // back: exhaust vents, antenna base, a hatch
      for (const s of [-1, 1]) P.push(box(-18.5, s * 4.5, 26, 2.6, 2.6, 0.8, 0, 'gun', { det: (u, v) => groove(Math.sin(v * 4), 0.4, 0.35), mat: (u, v) => !dead && u < -1.2 ? 'hot' : null }));
      P.push(disc(-14, -11, 31.5, 1.6, 0.6, 'gun'), cap(-14, -11, 31.5, -27, -16.5, 29, 0.45, 0.3, 'dark'));
      P.push(box(-4, 2, 30.6, 4, 4.5, 0.9, 0, 'olive2', { det: (u, v) => groove(Math.abs(u) - 3.2, 0.12, 0.3) + groove(Math.abs(v) - 3.7, 0.12, 0.3) + rivet(u, v, 0, 0, 0.9) }));
      P.push(box(-4, -11, 31.4, 1, 1, 0.4, 0, dead ? 'dark' : 'lensG'));
      return { P, pv: [0, 0] }; },
    wgun() { const P = [];
      P.push(cap(12, -19, 29, 46, -19, 29, 2.6, 2.4, 'gun', { det: (t) => groove(t - 0.3, 0.02, 0.4) }));
      P.push(cap(12, -19, 29.5, 26, -19, 29.5, 3.4, 3.4, 'char', { det: (t, d) => Math.sin(t * 6 * TAU) > 0.3 && d < 0.6 && t > 0.1 && t < 0.9 ? -1.3 : 0 }));
      P.push(box(44.5, -19, 31, 3.6, 4.2, 0.8, 0, 'gun', { det: (u, v) => groove(u + 1, 0.3, 1.2) + groove(u - 1.3, 0.3, 1.2) }));
      P.push(box(9, -20, 31, 5, 5.5, 1.4, 0, 'gun', { det: (u, v) => groove(u, 0.2, 0.4) }));
      return { P, pv: [28, -19.5] }; },
    whip() { const P = [];
      P.push(box(-1, 0, 23, 9.5, 13.5, 2.5, 0, 'char', { det: (u, v) => groove(u, 0.18, 0.4) + rivRow(u, v, -7, 7, -11.6, 4, 0.5) + rivRow(u, v, -7, 7, 11.6, 4, 0.5) }));
      for (const s of [-1, 1]) { P.push(disc(-1, s * 11, 25, 4.6, 1.6, 'char2', { det: (u, v) => groove(Math.hypot(u, v) - 3, 0.15, 0.4) + rivet(u, v, 0, 0, 1.2) })); P.push(cap(-6, s * 6, 22, -10, s * 12, 18, 1.4, 1.2, 'steel')); }
      P.push(box(-3, 0, 24.5, 4, 6, 1.0, 0, 'olive2', { mat: (u, v) => Math.abs(v) < 1.5 && Math.abs(u) < 3 ? 'yellow' : null }));
      return { P, pv: [0, 0] }; },
    wstrut() { const P = []; // along +x, 24 long, pivot at its middle; stretched at draw time
      P.push(cap(-12, 0, 14, 12, 0, 12, 3.6, 3.0, 'char2', { det: (t, d) => groove(t - 0.12, 0.02, 0.5) + groove(t - 0.88, 0.02, 0.5) + (d > 0.55 && t > 0.2 && t < 0.8 ? -0.5 : 0) }));
      P.push(cap(-9, 0, 17.2, 9, 0, 15.2, 1.3, 1.2, 'steel'));
      return { P, pv: [0, 0] }; },
    wknee() { return { P: [disc(0, 0, 18, 4.6, 1.8, 'char', { det: (u, v) => groove(Math.hypot(u, v) - 3.2, 0.15, 0.4) + rivet(u, v, 0, 0, 1.4) }), box(0, 0, 18.4, 0.6, 3.8, 0.3, 0.7, 'yellow')], pv: [0, 0] }; },
    wfoot() { const P = [];
      P.push(poly([[-7, -5], [4, -6], [11, -7], [12.5, -4], [7, -1.2], [13.5, 0], [7, 1.2], [12.5, 4], [11, 7], [4, 6], [-7, 5]], 5.5, 1.6, 'char', { det: (u, v) => groove(u - 4, 0.15, 0.4) + rivet(u, v, -4, -3) + rivet(u, v, -4, 3) }));
      P.push(box(-1, 0, 8, 4, 3.4, 1.4, 0, 'char2'));
      for (const s of [-1, 0, 1]) P.push(box(11.5, s * 5.5, 6, 1.6, 1.2, 0.5, s * 0.35, 'steel'));
      return { P, pv: [2, 0] }; },
    // ---------- rover ----------
    rbody(variant) { const P = [], wreck = variant === 'wreck';
      const dent = wreck ? (u, v) => -1.4 * smooth(0.6, 0.9, fbm(u * 0.18 + 3, v * 0.18, 71, 2)) : () => 0;
      const tub = (u, v) => (u > -11 && u < 8 && Math.abs(v) < 9) ? -7 * smooth(0, 1.4, Math.min(u + 11, 8 - u, 9 - Math.abs(v))) : 0;
      P.push(poly([[27, -7], [29, 0], [27, 7], [20, 11], [-20, 11], [-26, 8], [-26, -8], [-20, -11], [20, -11]], 15, 3.2, 'olive', { top: (u, v) => -0.012 * v * v + (u > 10 ? -0.06 * (u - 10) : 0),
        det: (u, v) => tub(u, v) + dent(u, v) + groove(u - 10, 0.16, 0.45) * (Math.abs(v) < 9.5 ? 1 : 0) + groove(u + 13, 0.16, 0.4) * (Math.abs(v) < 9.5 ? 1 : 0)
          + ((u > 12 && u < 20 && Math.abs(v) < 5) ? groove(Math.sin((u - 12) / 3.4 * TAU * 0.999), 0.5, 0.5) : 0) + ((u > -25 && u < -19 && Math.abs(v) < 6) ? groove(Math.sin(v / 2.2 * TAU), 0.5, 0.45) : 0)
          + rivRow(u, v, -18, 18, -10, 8, 0.45) + rivRow(u, v, -18, 18, 10, 8, 0.45),
        mat: (u, v) => { if (u > -11 && u < 8 && Math.abs(v) < 9) return 'seat'; const st = starAt(u - 17, v, 4); if (st) return 'yellow'; if (Math.abs(v) > 9.6 && u > -18 && u < 18) return (u + 18) % 9 < 1.2 ? 'yellow' : null; return null; } }));
      for (const s of [-1, 1]) P.push(box(-2.5, s * 4.5, 13.5, 3.6, 3.6, 1.6, 0, 'canvas', { det: (u, v) => groove(u + 1, 0.25, 0.3) }));
      P.push(box(28.6, 0, 12.5, 2.4, 9.4, 0.8, 0, 'yellow', { mat: (u, v) => stripes(u, v, 1.6) }));
      for (const s of [-1, 1]) { P.push(disc(25.6, s * 7.6, 15.4, 1.9, 0.8, wreck && s > 0 ? 'dark' : 'lamp')); P.push(box(-26.2, s * 6.3, 13, 0.9, 1.6, 0.4, 0, 'tail')); }
      // roll cage
      const cz = 23;
      for (const s of [-1, 1]) { P.push(cap(6, s * 10.4, cz, -10, s * 10.4, cz, 1.25, 1.25, 'gun')); P.push(cap(6, s * 10.4, cz, 7, s * 11, 14, 1.2, 1.2, 'gun')); P.push(cap(-10, s * 10.4, cz, -11, s * 11, 14, 1.2, 1.2, 'gun')); }
      P.push(cap(6, -10.4, cz, 6, 10.4, cz, 1.25, 1.25, 'gun'), cap(-10, -10.4, cz, -10, 10.4, cz, 1.25, 1.25, 'gun'), cap(6, -10.4, cz - 0.3, -10, 10.4, cz - 0.3, 0.9, 0.9, 'gun'));
      P.push(box(3.8, -4.5, 16.5, 1.2, 3.2, 0.5, 0, 'gun')); // dash + wheel
      P.push(disc(4.6, -4.5, 17, 2.8, 0.6, 'rubber', { det: (u, v) => Math.hypot(u, v) < 2.0 ? -1.5 : 0 }));
      // rear deck: spare tyre, exhausts, jerry can, gun ring
      P.push(disc(-21, 7.2, 19, 4, 1.4, 'rubber', { det: (u, v) => { const r = Math.hypot(u, v), a = Math.atan2(v, u); return (r < 2.2 ? -1.2 : 0) + (r > 2.8 && (Math.floor(a / TAU * 18 + 9) & 1) ? 0.4 : 0); }, mat: (u, v) => Math.hypot(u, v) < 1.6 ? 'steel' : null }));
      P.push(box(-21.5, -6, 18, 2.6, 3.4, 0.8, 0, 'olive2', { det: (u, v) => groove(v, 0.2, 0.4) }));
      P.push(cap(-23, -10.6, 12, -28.5, -10.6, 12.5, 1.1, 1.1, 'gun'), ell(-28.6, -10.6, 12.4, 0.9, 0.9, 0.3, 0, wreck ? 'dark' : 'bore'));
      P.push(disc(-9, 0, 17.5, 5.6, 1.5, 'char', { det: (u, v) => groove(Math.hypot(u, v) - 4.3, 0.15, 0.4) }));
      P.push(cap(-19, -9, 18, -30, -11.5, 17, 0.4, 0.3, 'dark'));
      return { P, pv: [0, 0] }; },
    rwheel(v, phase) { return { P: [tyre(0, 0, 0, 7.6, 4.6, 0, phase), disc(0, 0, 5.2, 2.4, 0.8, 'char2', { det: (u, w) => rivet(u, w, 0, 0, 1) })], pv: [0, 0] }; },
    rgun() { const P = [];
      P.push(disc(0, 0, 19, 4.6, 1.2, 'gun'));
      P.push(cap(2, 0, 22, 24, 0, 22, 1.5, 1.35, 'gun', { det: (t) => groove(t - 0.42, 0.02, 0.4) }));
      P.push(cap(5, 0, 22.4, 13, 0, 22.4, 2.1, 2.1, 'char', { det: (t, d) => Math.sin(t * 5 * TAU) > 0.4 && d < 0.5 ? -0.8 : 0 }));
      P.push(box(23.5, 0, 22.8, 1.6, 2.1, 0.5, 0, 'gun', { det: (u, v) => groove(v, 0.25, 0.6) }));
      P.push(box(1, 0, 24, 4.5, 2.6, 1.1, 0, 'char2'));
      P.push(poly([[5, -6.5], [8.4, -5.2], [8.4, 5.2], [5, 6.5], [4, 6.2], [4, -6.2]], 26.5, 1.1, 'olive2', { mat: (u, v) => Math.abs(v) > 4.6 ? 'yellow' : null, det: (u, v) => groove(v + 0.8, 0.12, 0.35) * (Math.abs(v + 0.8) < 2 ? 1 : 0) }));
      P.push(box(-1.5, 4, 22, 2.6, 2.1, 0.7, 0, 'olive', { det: (u, v) => groove(u, 0.15, 0.3) }));
      P.push(box(-3.5, 0, 22.5, 1.4, 3.2, 0.5, 0, 'gun'));
      return { P, pv: [10, 0] }; },
    pilot() { const P = [];
      for (const s of [-1, 1]) P.push(ell(-1.5, s * 4.6, 18, 2.8, 2.2, 3.2, 0, 'char2', { p: 2.5, q: 0.45 }));
      P.push(ell(-1, 0, 17, 3.8, 5.2, 3, 0, 'char', { q: 0.5 }));
      P.push(ell(0.3, 0, 19.5, 3.6, 3.3, 4, 0, 'helmet', { q: 0.5, mat: (u, v, r) => u > 0.35 && Math.sqrt(r) > 0.62 && Math.abs(v) < 0.75 ? 'visor' : null }));
      return { P, pv: [0, 0] }; },
    // ---------- emplacements ----------
    nbase(variant) { const P = [], at = variant === 'at', R = at ? 22 : 20, arc = at ? 0.78 : 1.05, span = arc + 0.35, nb = at ? 9 : 8;
      for (let row = 0; row < 2; row++) for (let i = 0; i < nb - row; i++) { const a = -span + (2 * span) * (i + 0.5 + row * 0.5) / nb, rr = R + 9 + row * 0.5, sz = row ? 0.9 : 1;
        P.push(ell(Math.cos(a) * rr, Math.sin(a) * rr, row ? 7 : 0.5, 7.8 * sz, 4.8 * sz, row ? 4.5 : 6.5, a + Math.PI / 2, (i + row) % 2 ? 'sand' : 'sand2', { q: 0.62, p: 2.4,
          det: (u, v, r) => groove(Math.sin(u * 9 + i), 0.5, 0.12) + groove(Math.abs(u) - 0.8, 0.05, 0.4) + groove(v + 0.1 * Math.sin(u * 7), 0.05, 0.12) })); }
      const legs = at ? [0.7, -0.7, 2.4, -2.4] : [0, 2.2, -2.2], lr = R + (at ? 6 : 2);
      for (const a of legs) { const c = Math.cos(a), s = Math.sin(a); P.push(cap(c * 3, s * 3, 7, c * lr, s * lr, 2.4, 2.2, 1.7, 'char2', { det: (t) => groove(t - 0.6, 0.03, 0.4) }));
        P.push(disc(c * lr, s * lr, 3.2, at ? 3.8 : 3, 1, 'gun', { det: (u, v) => rivet(u, v, 0, 0, 1.2) })); }
      P.push(ext(0, 0, 0.39, 12.5, (u, v) => { let d = -1e9; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; d = Math.max(d, u * Math.cos(a) + v * Math.sin(a) - 11.5); } return d; }, 8, 1.6, 'char', {
        det: (u, v) => { let z = 0; for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; z += rivet(u, v, Math.cos(a) * 9.6, Math.sin(a) * 9.6, 0.7); } return z; } }));
      P.push(disc(0, 0, 10.5, 8, 1.6, 'char2', { det: (u, v) => groove(Math.hypot(u, v) - 6, 0.15, 0.4) }));
      return { P, pv: [0, 0] }; },
    hmg() { const P = [];
      for (const s of [-1, 1]) P.push(box(-15.5, s * 5, 25, 1.8, 2.2, 0.7, 0, 'rubber'));
      P.push(box(-1, 0, 26, 13, 5.6, 1.8, 0, 'char2', { det: (u, v) => groove(u - 5, 0.15, 0.4) + groove(v, 0.12, 0.25) * (u < 5 ? 1 : 0) + rivRow(u, v, -11, 11, -4.6, 5, 0.45) + rivRow(u, v, -11, 11, 4.6, 5, 0.45) }));
      P.push(box(-2.5, 10.5, 23.5, 6.5, 4.5, 1.1, 0, 'olive', { det: (u, v) => groove(u, 0.15, 0.35) + groove(Math.abs(v) - 3.2, 0.12, 0.3), mat: (u, v) => Math.abs(u + 4) < 0.7 ? 'white' : null }));
      P.push(box(-2.5, 5.3, 25, 3.5, 1.4, 0.5, 0, 'brass', { det: (u) => groove(Math.sin(u * 2.4), 0.4, 0.4) }));
      P.push(cap(12, 0, 26, 34, 0, 26, 4.1, 4.0, 'char', { det: (t, d) => (Math.sin(t * 5.5 * TAU) > 0.2 && d < 0.5 ? -1.3 : 0) }));
      P.push(cap(33, 0, 26, 46, 0, 26, 2.1, 2.0, 'gun'));
      P.push(box(47, 0, 27, 2.2, 3.1, 0.7, 0, 'gun', { det: (u, v) => groove(v, 0.4, 1.0) }));
      P.push(box(4, 0, 29, 2.5, 2.0, 0.8, 0, 'gun'), disc(5.5, 0, 29.4, 0.9, 0.4, 'lensC'));
      shield(P, 8, 16);
      return { P, pv: [16, 0] }; },
    atgun(variant) { const P = [], n = 7;
      P.push(box(-7, 0, 27, 11, 8, 2.2, 0, 'char2', { det: (u, v) => groove(u + 3, 0.15, 0.4) + rivRow(u, v, -9, 9, -6.8, 5, 0.5) + rivRow(u, v, -9, 9, 6.8, 5, 0.5) }));
      P.push(box(-19.5, 0, 25, 2.8, 5.2, 1.0, 0, 'gun', { det: (u, v) => groove(v, 0.2, 0.4) }));
      P.push(cap(1, 0, 27, 57, 0, 27, 4.6, 3.9, 'char', { det: (t) => groove(t - 0.06, 0.012, 0.7) + groove(t - 0.6, 0.01, 0.4) }));
      for (const s of [-1, 1]) P.push(cap(4, s * 6.4, 25.5, 34, s * 6.4, 25.5, 1.7, 1.6, 'steel', { det: (t) => groove(t - 0.55, 0.02, 0.4) }));
      P.push(box(60, 0, 28.5, 5.2, 7.2, 1.0, 0, 'gun', { det: (u, v) => groove(u + 1.5, 0.35, 1.5) + groove(u - 1.8, 0.3, 1.5) }));
      for (let i = 0; i < n; i++) { P.push(cap(-16 + i * 3, 9.5, 24, -16 + i * 3, 15.5, 24, 1.15, 1.15, 'brass', { det: (t) => t > 0.85 ? -0.4 : 0 })); }
      P.push(box(-7, 12.5, 22.5, 11, 3.6, 0.8, 0, 'olive'));
      shield(P, 6, 20);
      return { P, pv: [21, 0] }; },
    wall(variant) { const P = [], dmg = +variant || 0, hx = 15.5, hy = 9;
      const crack = (u, v) => { if (!dmg) return 0; let z = 0; const n = dmg * 3; for (let j = 0; j < n; j++) { const ox = (hash2(j, 1, 7) - 0.5) * 22, oy = (hash2(j, 2, 7) - 0.5) * 12, a = hash2(j, 3, 7) * TAU;
          const c = Math.cos(a), s = Math.sin(a), du = u - ox, dv = v - oy, along = du * c + dv * s, across = -du * s + dv * c + Math.sin(along * 0.9 + j) * 0.9; if (Math.abs(along) < 7 + dmg * 2) z += groove(across, 0.22, 1.4) * (1 - Math.abs(along) / (8 + dmg * 2)); } return z; };
      const chip = (u, v) => dmg && fbm(u * 0.3 + 5, v * 0.3, 33, 2) > 0.66 - dmg * 0.04 && (Math.abs(u) > hx - 3.5 || Math.abs(v) > hy - 3);
      P.push(ext(0, 0, 0, Math.hypot(hx, hy), (u, v) => { const d = sdBox(hx, hy, 1)(u, v); return chip(u, v) ? Math.max(d, -0.6 + (fbm(u * 0.5, v * 0.5, 9, 2) - 0.66) * 9) : d; }, 15, 2.6, 'conc', {
        det: (u, v) => groove(v - 1.5, 0.2, 0.6) * (Math.abs(u) < hx - 3 ? 1 : 0) + groove(Math.abs(u) - hx + 2.6, 0.14, 0.5) + rivet(u, v, -hx + 2.8, hy - 3, 0.9) + rivet(u, v, hx - 2.8, hy - 3, 0.9) + rivet(u, v, -hx + 2.8, 4, 0.9) + rivet(u, v, hx - 2.8, 4, 0.9) + crack(u, v)
          - (dmg > 1 ? 2.5 * smooth(0.55, 0.8, fbm(u * 0.15 + 2, v * 0.2, 44, 2)) : 0),
        mat: (u, v) => v < -hy + 4 ? stripes(u, v * 0.6, 3.4) : (Math.abs(u) < 2 && v > 4 && v < 7) ? 'white' : null }));
      return { P, pv: [0, 0], scorch: dmg }; },
    wpost() { return { P: [disc(0, 0, 20, 6.6, 2, 'char2', { det: (u, v) => groove(Math.hypot(u, v) - 4.4, 0.18, 0.5) }), disc(0, 0, 21, 3, 1, 'gun', { det: (u, v) => Math.hypot(u, v) < 2.2 ? -0.6 : 0 })], pv: [0, 0] }; },
    // ---------- guard dog drone, strike jet ----------
    dog() { const P = [];
      for (const a of [0.8, -0.8, Math.PI - 0.8, -Math.PI + 0.8]) { const c = Math.cos(a), s = Math.sin(a); P.push(cap(0, 0, 9, c * 9, s * 9, 9, 1.1, 0.9, 'char2'));
        P.push(disc(c * 10, s * 10, 10, 4.4, 1.0, 'char', { det: (u, v) => { const r = Math.hypot(u, v); return r < 3.4 ? -2.2 + (r < 0.9 ? 2.6 : 0) : 0; }, mat: (u, v) => Math.hypot(u, v) < 3.4 && Math.hypot(u, v) > 0.9 ? 'dark' : null })); }
      P.push(ell(0, 0, 8, 6.4, 5.2, 4.5, 0, 'olive', { q: 0.5, det: (u, v, r) => groove(u + 0.3, 0.04, 0.3) + groove(Math.sqrt(r) - 0.75, 0.03, 0.3), mat: (u, v) => Math.abs(v) < 0.12 && u < 0.2 ? 'yellow' : null }));
      P.push(cap(3, 0, 8.5, 10.5, 0, 8.5, 1.0, 0.85, 'gun'), ell(4.5, 0, 11, 1.8, 1.8, 1.4, 0, 'lensC'));
      return { P, pv: [0, 0] }; },
    jet() { const P = [];
      P.push(poly([[30, 0], [-10, -36], [-20, -36], [-8, -6], [-30, -6], [-30, 6], [-8, 6], [-20, 36], [-10, 36]], 9, 1.6, 'char2', { top: (u, v) => -Math.abs(v) * 0.08,
        det: (u, v) => groove(u + 4 + Math.abs(v) * 0.5, 0.2, 0.4) * (Math.abs(v) > 7 ? 1 : 0) + groove(u + 14 + Math.abs(v) * 0.02, 0.15, 0.3) * (Math.abs(v) > 12 ? 1 : 0) + rivRow(u, Math.abs(v), -12, -3, 20, 4, 0.4),
        mat: (u, v) => { const av = Math.abs(v); if (av > 21 && av < 25 && u > -6 && u < 2) return 'yellow'; if (av > 31 && u < -9 && u > -19) return 'black'; return null; } }));
      P.push(poly([[-30, -6], [-38, -16], [-44, -16], [-40, 0], [-44, 16], [-38, 16], [-30, 6]], 10, 1.4, 'char', { mat: (u, v) => Math.abs(v) > 13 ? 'yellow' : null }));
      P.push(cap(42, 0, 10, -40, 0, 11, 2.0, 5.6, 'char', { det: (t, d) => groove(t - 0.35, 0.01, 0.4) + groove(t - 0.7, 0.01, 0.4) }));
      P.push(ell(16, 0, 14.5, 9.5, 3.6, 2.6, 0, 'glass', { q: 0.5, det: (u) => groove(u + 0.2, 0.05, 0.3) }));
      for (const s of [-1, 1]) { P.push(cap(-10, s * 4.6, 11.5, -40, s * 4, 11, 2.6, 2.4, 'gun')); P.push(disc(-40.5, s * 4, 12, 2.2, 0.6, 'hot')); P.push(ell(-15, s * 35, 9.6, 1.4, 1.4, 0.6, 0, s < 0 ? 'lensR' : 'lensG')); }
      for (const s of [-1, 1]) P.push(cap(4, s * 18, 7, -12, s * 18, 7, 1.6, 1.6, 'gun', { det: (t) => t < 0.1 ? 0.3 : 0 }));
      return { P, pv: [0, 0] }; },
  };
  function shield(P, sx0, sh) { // the gun shield: a curved armour plate with a sight slit and yellow corners
    const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12, y = -sh + 2 * sh * t, x = sx0 + 8 * (1 - Math.pow(2 * t - 1, 2)) * 0.5 * 2 * 0.5; pts.push([x, y]); }
    for (let i = 12; i >= 0; i--) { const t = i / 12, y = -sh + 2 * sh * t, x = sx0 - 4 + 8 * (1 - Math.pow(2 * t - 1, 2)) * 0.5; pts.push([x, y]); }
    P.push(poly(pts, 33, 1.3, 'olive2', { det: (u, v) => groove(v, 0.4, 0) + (Math.abs(v) < 3.2 && Math.abs(v) > 0.4 ? 0 : 0) + rivet(u, v, sx0, -sh + 3, 0.6) + rivet(u, v, sx0, sh - 3, 0.6) + rivet(u, v, sx0 + 1.5, 0, 0.6) - (Math.abs(v + 4) < 1 ? 3 : 0),
      mat: (u, v) => Math.abs(v) > sh - 3.2 ? 'yellow' : Math.abs(v + 4) < 1 ? 'dark' : null }));
  }
  function starAt(u, v, R) { const a = Math.atan2(v, u) + Math.PI / 2, r = Math.hypot(u, v); if (r > R) return false; const k = ((a / (TAU / 5)) % 1 + 1) % 1, e = Math.abs(k - 0.5) * 2; return r < R * (0.4 + 0.6 * Math.pow(e, 2.2)); }

  // ---------- render one cell ----------
  function render(job) {
    const { model, variant, phase, ang, S, world, K } = job, SH_K = job.shadow ?? 1, noGround = SH_K <= 0;
    const N = S * S, mw = world / K, px = mw / S, c = Math.cos(ang), s = Math.sin(ang);
    const Mdl = MODELS[model](variant, phase || 0), prims = Mdl.P, [pvx, pvy] = Mdl.pv;
    const H = new Float32Array(N), NX = new Float32Array(N), NY = new Float32Array(N), NZ = new Float32Array(N), AL = new Uint8Array(N), GL = new Uint8Array(N);
    const ALB = new Float32Array(N * 3), RO = new Float32Array(N), ME = new Float32Array(N), EM = new Float32Array(N * 3), PAINT = new Uint8Array(N), MX = new Float32Array(N), MY = new Float32Array(N);
    const e = px * 0.5;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const k = j * S + i, sx = ((i + 0.5) / S - 0.5) * mw, sy = ((j + 0.5) / S - 0.5) * mw, x = sx * c + sy * s + pvx, y = -sx * s + sy * c + pvy;
      let best = NONE, bp = null;
      for (const q of prims) { const dx = x - q.bx, dy = y - q.by; if (dx * dx + dy * dy > q.br * q.br) continue; const z = q.h(x, y); if (z > best) { best = z; bp = q; } }
      if (!bp) continue;
      const hxp = bp.h(x + e, y), hxm = bp.h(x - e, y), hyp = bp.h(x, y + e), hym = bp.h(x, y - e);
      let dX = hxp > NONE / 2 && hxm > NONE / 2 ? (hxp - hxm) / (2 * e) : hxp > NONE / 2 ? (hxp - best) / e : hxm > NONE / 2 ? (best - hxm) / e : 0;
      let dY = hyp > NONE / 2 && hym > NONE / 2 ? (hyp - hym) / (2 * e) : hyp > NONE / 2 ? (hyp - best) / e : hym > NONE / 2 ? (best - hym) / e : 0;
      dX = clamp(dX, -14, 14); dY = clamp(dY, -14, 14);
      const sX = dX * c - dY * s, sY = dX * s + dY * c, nl = Math.hypot(sX, sY, 1);
      H[k] = best; NX[k] = -sX / nl; NY[k] = -sY / nl; NZ[k] = 1 / nl; AL[k] = 1; MX[k] = x; MY[k] = y;
      let mn = bp.mat; if (bp.o.mat) { const uv = bp.uv ? bp.uv(x, y) : [0, 0]; const mm = bp.o.mat(uv[0], uv[1], uv[0] * uv[0] + uv[1] * uv[1]); if (mm) mn = mm; }
      const m = M[mn];
      // ---- weathering (anchored to the model) ----
      const n1 = fbm(x * 0.45, y * 0.45, 11, 3), n2 = fbm(x * 0.09 + 7, y * 0.09, 5, 3), steep = 1 - NZ[k];
      let col = m.c.slice(), ro = m.r, me = m.m;
      let v = 0.84 + 0.3 * n1 + 0.22 * (n2 - 0.5);
      if (m.cloth) { v *= 0.92 + 0.16 * hash2(Math.floor(x * 5), Math.floor(y * 5), 3); }
      if (m.p) {
        PAINT[k] = 1;
        // scratches: a short random line per 3-unit cell
        const gx = Math.floor(x / 3), gy = Math.floor(y / 3); let scr = 0;
        for (let oy = -1; oy <= 1 && !scr; oy++) for (let ox = -1; ox <= 1; ox++) { const hx = gx + ox, hy = gy + oy; if (hash2(hx, hy, 91) > 0.22) continue; const a = hash2(hx, hy, 92) * Math.PI, ln = 0.4 + hash2(hx, hy, 93) * 1.4, cx0 = (hx + hash2(hx, hy, 94)) * 3, cy0 = (hy + hash2(hx, hy, 95)) * 3;
          const du = x - cx0, dv = y - cy0, al = du * Math.cos(a) + dv * Math.sin(a), ac = -du * Math.sin(a) + dv * Math.cos(a); if (Math.abs(al) < ln && Math.abs(ac) < 0.04 + 0.03 * hash2(hx, hy, 96)) { scr = 1; break; } }
        const wear = smooth(0.18, 0.55, steep) * (fbm(x * 1.4, y * 1.4, 23, 2) > 0.42 ? 1 : 0.25);
        const rust = smooth(0.66, 0.8, fbm(x * 0.3 + 11, y * 0.3, 29, 3)) * (m.trim ? 0.3 : 0.6);
        if (m.trim) { const chipT = fbm(x * 1.1 + 4, y * 1.1, 41, 3); if (chipT > 0.63) { col = hex('#2e2f2a'); ro = 0.5; } else v *= 0.9 + 0.2 * n1; }
        if (rust > 0) { const rc = hex('#4a3322'); for (let ch = 0; ch < 3; ch++) col[ch] = mix(col[ch], rc[ch] * (0.7 + 0.6 * n1), rust); ro = mix(ro, 0.85, rust); me = mix(me, 0.1, rust); }
        const bare = Math.max(wear * 0.8, scr * 0.5);
        if (bare > 0) { const bc = M.steel.c; for (let ch = 0; ch < 3; ch++) col[ch] = mix(col[ch], bc[ch] * 0.9, bare); ro = mix(ro, 0.3, bare); me = mix(me, 0.9, bare); }
        if (job.scorch) { const sc = smooth(0.45, 0.75, fbm(x * 0.12 + 1, y * 0.12, 61, 3)) * Math.min(1, job.scorch * 0.5); v *= 1 - 0.75 * sc; ro = mix(ro, 0.9, sc); }
      }
      if (job.variant === 'wreck' && !m.e) { const sc = smooth(0.48, 0.72, fbm(x * 0.1 + 1, y * 0.1, 63, 3)); v *= 1 - 0.7 * sc; ro = mix(ro, 0.9, sc); }
      if (job.variant === 'dark' && m.e) { col = M.dark.c.slice(); }
      for (let ch = 0; ch < 3; ch++) ALB[k * 3 + ch] = col[ch] * v;
      RO[k] = clamp(ro + (n1 - 0.5) * 0.15, 0.03, 1); ME[k] = me;
      if (m.e && job.variant !== 'dark') { for (let ch = 0; ch < 3; ch++) EM[k * 3 + ch] = m.e[ch]; if (m.g) GL[k] = 1; }
    }
    // ---- AO (8 directions, 3 radii) ----
    const AO = new Float32Array(N).fill(1), R = [0.9, 2.6, 6.5].map(r => r / px), DIRS = [];
    for (let a = 0; a < 8; a++) DIRS.push([Math.cos(a / 8 * TAU + 0.2), Math.sin(a / 8 * TAU + 0.2)]);
    const Hs = (i, j) => (i < 0 || j < 0 || i >= S || j >= S) ? 0 : H[j * S + i];
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i; if (!AL[k]) continue; const h0 = H[k]; let occ = 0;
      for (let ri = 0; ri < 3; ri++) { const r = R[ri]; let sAcc = 0; for (const [dx, dy] of DIRS) { const dh = Hs(Math.round(i + dx * r), Math.round(j + dy * r)) - h0; if (dh > 0) sAcc += Math.min(1, dh / (r * px * 1.1)); } occ += sAcc / 8 * [0.55, 0.4, 0.3][ri]; }
      AO[k] = clamp(1 - occ, 0.12, 1); }
    // ---- soft self-shadow toward the light, and the cast shadow on the ground ----
    const SHD = new Float32Array(N).fill(1), GS = new Float32Array(N), lxy = Math.hypot(L[0], L[1]), ldx = L[0] / lxy, ldy = L[1] / lxy, rise = L[2] / lxy, grise = 1.5, step = 0.35, maxT = 40;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i;
      if (AL[k]) { const h0 = H[k] + 0.12; let sh = 1;
        for (let t = step; t < maxT; t += step * (1 + t * 0.05)) { const ii = Math.round(i + ldx * t / px), jj = Math.round(j + ldy * t / px); if (ii < 0 || jj < 0 || ii >= S || jj >= S) break;
          const hh = H[jj * S + ii], ray = h0 + t * rise; if (hh > ray) { sh = 0; break; } if (hh > 0.5) sh = Math.min(sh, (ray - hh) / (t * 0.2)); }
        SHD[k] = clamp(sh, 0, 1); }
      else if (!noGround) { let g = 0;
        for (let t = step; t < maxT; t += step * (1 + t * 0.06)) { const ii = Math.round(i + ldx * t / px), jj = Math.round(j + ldy * t / px); if (ii < 0 || jj < 0 || ii >= S || jj >= S) break;
          const hh = H[jj * S + ii]; if (hh <= 0) continue; const ray = t * grise; g = Math.max(g, clamp((hh - ray) / (t * 0.45 + 1.2) + 0.25, 0, 1) * (1 - 0.45 * t / maxT)); if (g >= 0.98) break; }
        const eb = Math.min(i, j, S - 1 - i, S - 1 - j) * px; GS[k] = g * smooth(0, 4, eb); } }
    // contact AO on the ground: blurred coverage
    let CA = null;
    if (!noGround) { const r = Math.max(1, Math.round(1.6 / px)), tmp = new Float32Array(N); CA = new Float32Array(N);
      for (let j = 0; j < S; j++) { let acc = 0; for (let i = -r; i < S + r; i++) { if (i + r < S && i + r >= 0) acc += AL[j * S + i + r]; if (i - r - 1 >= 0 && i - r - 1 < S) acc -= AL[j * S + i - r - 1]; if (i >= 0 && i < S) tmp[j * S + i] = acc / (2 * r + 1); } }
      for (let i = 0; i < S; i++) { let acc = 0; for (let j = -r; j < S + r; j++) { if (j + r < S && j + r >= 0) acc += tmp[(j + r) * S + i]; if (j - r - 1 >= 0 && j - r - 1 < S) acc -= tmp[(j - r - 1) * S + i]; if (j >= 0 && j < S) CA[j * S + i] = acc / (2 * r + 1); } } }
    // ---- shade ----
    const out = new Float32Array(N * 3), glow = new Float32Array(N), dust = hex('#5e4a38');
    const sun = [3.0, 2.8, 2.45], sky = [0.42, 0.45, 0.52], bounce = [0.5, 0.28, 0.16];
    for (let k = 0; k < N; k++) { if (!AL[k]) continue;
      const nx = NX[k], ny = NY[k], nz = NZ[k], ro = RO[k], me = ME[k], ao = AO[k], sh = SHD[k];
      // grime and dust collect in cavities and on flat tops
      const cav = 1 - ao, dn = fbm(MX[k] * 0.3 + 2, MY[k] * 0.3, 77, 2), dk = PAINT[k] ? clamp(cav * 1.3 * (0.5 + dn) + smooth(0.6, 0.8, dn) * 0.25 * nz, 0, 0.75) : cav * 0.4;
      const al = [0, 1, 2].map(ch => mix(ALB[k * 3 + ch] * (1 - 0.35 * cav), dust[ch] * 0.8, dk * 0.6));
      const ndl = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]), wrapD = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2] + 0.25) / 1.25) * 0.15;
      const ndh = Math.max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]), shin = mix(380, 10, Math.pow(ro, 0.7));
      const spec0 = Math.pow(ndh, shin) * (shin + 8) / 25.1 * ndl * sh * (1 - dk * 0.6);
      const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1, fres = 0.04 + 0.96 * Math.pow(1 - nz, 5);
      const envK = rz > 0 ? smooth(-0.1, 0.9, rz) : 0, envLight = Math.max(0, rx * L[0] + ry * L[1]) * 0.6 * smooth(-0.2, 0.4, rz);
      const skyAmt = 0.55 + 0.45 * nz, gnd = clamp(0.5 - nz * 0.5 + Math.max(0, nx * -L[0] + ny * -L[1]) * 0.4, 0, 1);
      const nxy = Math.hypot(nx, ny) || 1, rim = Math.pow(1 - nz, 3) * 0.3 * (0.25 + 0.75 * Math.max(0, (nx * L[0] + ny * L[1]) / nxy / lxy));
      for (let ch = 0; ch < 3; ch++) {
        const sc = mix(0.04, al[ch] * 1.6 + 0.02, me), dif = al[ch] * (1 - me * 0.6);
        let col = dif * (sun[ch] * (ndl * sh + wrapD) + sky[ch] * skyAmt * ao * 1.2 + bounce[ch] * gnd * ao * 0.7);
        col += sc * sun[ch] * spec0 * (1 - ro * 0.5);
        const env = mix(bounce[ch] * 0.9, sky[ch] * 1.3 + [0.5, 0.45, 0.38][ch] * envLight, envK);
        col += env * mix(sc, 1, fres) * (1 - ro) * ao * (0.4 + 0.6 * sh) * (PAINT[k] ? 0.55 : 1);
        col += rim * [0.55, 0.62, 0.75][ch] * ao * (1 - ro * 0.6) * (0.4 + 0.6 * me);
        col += EM[k * 3 + ch];
        out[k * 3 + ch] = col;
      }
      if (GL[k]) glow[k] = clamp((EM[k * 3] + EM[k * 3 + 1] + EM[k * 3 + 2]) / 1.3, 0, 1);
    }
    // ---- tone map, premultiplied 2x2 downsample with the ground shadow ----
    const T = S / 2, rgba = new Uint8ClampedArray(T * T * 4), g8 = new Uint8ClampedArray(T * T * 4);
    const tm = v => { const a = v * (2.51 * v + 0.03), b = v * (2.43 * v + 0.59) + 0.14; return Math.pow(clamp(a / b, 0, 1), 1 / 2.2); };
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { let r = 0, g = 0, b = 0, a = 0, gl = 0;
      for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) { const k = (j * 2 + dj) * S + i * 2 + di;
        if (AL[k]) { a += 1; r += tm(out[k * 3]); g += tm(out[k * 3 + 1]); b += tm(out[k * 3 + 2]); gl += glow[k]; }
        else if (!noGround) { const sa = 1 - (1 - 0.6 * SH_K * GS[k]) * (1 - 0.45 * SH_K * CA[k]); a += sa; } }
      const o = (j * T + i) * 4; if (a > 0) { rgba[o] = r / a * 255; rgba[o + 1] = g / a * 255; rgba[o + 2] = b / a * 255; rgba[o + 3] = a / 4 * 255; }
      const gv = gl / 4 * 255; g8[o] = gv; g8[o + 1] = gv; g8[o + 2] = gv; g8[o + 3] = 255; }
    return { rgba, glow: g8, T, hasGlow: glow.some(v => v > 0) };
  }
  return render;
}

let __vpool = null;
function vpool() {
  if (__vpool) return __vpool;
  const src = 'const render = (' + VCORE.toString() + ')(); self.onmessage = e => { const r = render(e.data); self.postMessage(r, [r.rgba.buffer, r.glow.buffer]); };';
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const n = 3, ws = []; for (let i = 0; i < n; i++) ws.push(new Worker(url));
  __vpool = { run(jobs) { return new Promise(res => { const out = new Array(jobs.length); let next = 0, done = 0;
    const feed = w => { if (next >= jobs.length) return; const id = next++; w.onmessage = e => { out[id] = e.data; done++; if (done === jobs.length) res(out); else feed(w); }; w.postMessage(jobs[id]); };
    for (const w of ws) feed(w); }); } };
  return __vpool;
}

/* atlas specs: model, K (game units per model unit), world (game units across a cell), px per unit, angles, variants/phases, glow */
const VSPEC = {
  turrets: [
    { name: 'v-tbase', model: 'tbase', K: 1.2, world: 72, ppu: 6, n: 1 },
    { name: 'v-sentry', model: 'sentry', K: 1.2, world: 48, ppu: 6, glow: 1 },
    { name: 'v-sbarrel', model: 'sbarrel', K: 1.2, world: 34, ppu: 6 },
    { name: 'v-mortar', model: 'mortar', K: 1.2, world: 50, ppu: 6, glow: 1 },
    { name: 'v-mtube', model: 'mtube', K: 1.2, world: 50, ppu: 6 },
    { name: 'v-rsentry', model: 'rsentry', K: 1.2, world: 50, ppu: 6, glow: 1 },
    { name: 'v-rtube', model: 'rtube', K: 1.2, world: 42, ppu: 6, glow: 1 },
  ],
  walker: [
    { name: 'v-wtorso', model: 'wtorso', K: 1.25, world: 96, ppu: 6, glow: 1 },
    { name: 'v-wtorsod', model: 'wtorso', variant: 'dark', K: 1.25, world: 96, ppu: 4 },
    { name: 'v-wgun', model: 'wgun', K: 1.25, world: 66, ppu: 6 },
    { name: 'v-whip', model: 'whip', K: 1.25, world: 52, ppu: 6 },
    { name: 'v-wstrut', model: 'wstrut', K: 1.25, world: 52, ppu: 6 },
    { name: 'v-wfoot', model: 'wfoot', K: 1.25, world: 40, ppu: 6 },
    { name: 'v-wknee', model: 'wknee', K: 1.25, world: 20, ppu: 6, n: 1 },
  ],
  rover: [
    { name: 'v-rbody', model: 'rbody', K: 1.25, world: 96, ppu: 6 },
    { name: 'v-rbodyw', model: 'rbody', variant: 'wreck', K: 1.25, world: 96, ppu: 4 },
    { name: 'v-rwheel', model: 'rwheel', K: 1.25, world: 26, ppu: 6, phases: 4, cols: 16 },
    { name: 'v-rgun', model: 'rgun', K: 1.25, world: 44, ppu: 6 },
    { name: 'v-pilot', model: 'pilot', K: 1.25, world: 20, ppu: 6, glow: 1 },
  ],
  emp: [
    { name: 'v-hmgbase', model: 'nbase', variant: 'hmg', K: 1.3, world: 104, ppu: 5 },
    { name: 'v-atbase', model: 'nbase', variant: 'at', K: 1.3, world: 108, ppu: 5 },
    { name: 'v-hmg', model: 'hmg', K: 1.3, world: 92, ppu: 5.5 },
    { name: 'v-atgun', model: 'atgun', K: 1.3, world: 122, ppu: 5 },
    { name: 'v-wall', model: 'wall', K: 1, world: 46, ppu: 6, variants: ['0', '1', '2'], cols: 12 },
    { name: 'v-wpost', model: 'wpost', K: 1, world: 22, ppu: 6, n: 1 },
  ],
  misc: [
    { name: 'v-dog', model: 'dog', K: 1.15, world: 34, ppu: 6, glow: 1, shadow: 0 },
    { name: 'v-jet', model: 'jet', K: 1, world: 100, ppu: 4.5, glow: 1, shadow: 0 },
  ],
};

window.bake = async (opts = {}) => {
  const sets = opts.set === 'all' || !opts.set ? Object.keys(VSPEC) : opts.set.split(','), only = opts.only ? opts.only.split(',') : null, q = +(opts.q || 0.88), SS = 2, ANG = 32;
  const outs = [], man = {}, P = vpool(), t0 = performance.now(), prev = {};
  for (const set of sets) for (const sp of VSPEC[set]) {
    if (only && !only.includes(sp.name)) continue;
    const cell = Math.round(sp.world * sp.ppu / 2) * 2, n = sp.n || ANG, vars = sp.variants || [sp.variant || ''], ph = sp.phases || 1, jobs = [];
    for (let vi = 0; vi < vars.length; vi++) for (let f = 0; f < ph; f++) for (let i = 0; i < n; i++)
      jobs.push({ model: sp.model, variant: vars[vi], phase: f / ph * 2.2, ang: i / ANG * Math.PI * 2, S: cell * SS, world: sp.world, K: sp.K, shadow: sp.shadow, scorch: sp.variants ? +vars[vi] : 0, idx: (vi * ph + f) * n + i });
    const res = await P.run(jobs), total = jobs.length, cols = sp.cols || Math.min(8, total), rows = Math.ceil(total / cols);
    const cv = canvas(cols * cell, rows * cell), g = cv.getContext('2d'), gcv = sp.glow ? canvas(cols * cell, rows * cell) : null, gg = gcv && gcv.getContext('2d');
    if (gg) { gg.fillStyle = '#000'; gg.fillRect(0, 0, gcv.width, gcv.height); }
    jobs.forEach((j, k) => { const x = (j.idx % cols) * cell, y = Math.floor(j.idx / cols) * cell; g.putImageData(new ImageData(res[k].rgba, cell, cell), x, y); if (gg) gg.putImageData(new ImageData(res[k].glow, cell, cell), x, y); });
    outs.push({ file: sp.name + '.webp', url: webp(cv, q) }); if (gcv) outs.push({ file: sp.name + 'g.webp', url: webp(gcv, 0.8) });
    man[sp.name] = { cell, world: sp.world, cols, n, variants: vars.length, phases: ph, K: sp.K, glow: !!sp.glow };
    prev[sp.name] = { cv, cell, cols, world: sp.world, n, total };
    console.log(sp.name, cell + 'px', total + ' cells', ((performance.now() - t0) / 1000).toFixed(1) + ' s');
  }
  outs.push({ file: 'vehicles-' + (opts.set || 'all') + '.json', json: man });
  if (opts.preview !== '0') { // contact sheet: a few angles at 3x game size on a ground colour, then a ring of all angles at game size
    const names = Object.keys(prev), W = 1800, rowH = 360, pv = canvas(W, rowH * names.length), g = pv.getContext('2d');
    g.fillStyle = '#5a3c2a'; g.fillRect(0, 0, W, pv.height);
    for (let n = 0; n < 14000; n++) { g.fillStyle = 'rgba(' + (n % 2 ? '35,22,14' : '140,95,62') + ',0.22)'; g.fillRect((n * 397) % W, (n * 733) % pv.height, 2 + n % 3, 2 + n % 2); }
    names.forEach((nm, r) => { const p = prev[nm], y = r * rowH + rowH / 2, big = Math.min(330, p.world * 3.2);
      [0, 5, 13, 22].forEach((a, m) => { const i = Math.min(a, p.total - 1); g.drawImage(p.cv, (i % p.cols) * p.cell, Math.floor(i / p.cols) * p.cell, p.cell, p.cell, 20 + m * 345, y - big / 2, big, big); });
      const sm = p.world * 1.8; for (let i = 0; i < Math.min(16, p.total); i++) g.drawImage(p.cv, ((i * 2) % p.cols) * p.cell, Math.floor(((i * 2) % p.total) / p.cols) * p.cell, p.cell, p.cell, 1400 + (i % 4) * 95 - sm / 2 + 45, r * rowH + 45 + Math.floor(i / 4) * 85 - sm / 2 + 40, sm, sm);
      g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(nm, 8, r * rowH + 18); });
    outs.push({ file: '_preview-vehicles-' + (opts.set || 'all') + '.png', url: pv.toDataURL('image/png') });
  }
  return outs;
};
