/* Soldier baker: a 3D trooper built from analytic height primitives (ellipsoids, capsules, bevelled boxes) in the soldier's own
   frame, rotated to each of 32 facing angles and THEN lit in screen space (key light top-left), so the light never turns with him.
   Per pixel: union of primitive tops -> height, analytic normal (finite differences inside the winning primitive, so part
   boundaries stay crisp), material; then soft self-shadow marched through the height field, multi-radius AO, sun + sky + warm
   ground bounce, satin/gloss specular, an environment reflection for the glossy helmet, rim light, filmic tone map.
   Rendered at 2x and box-filtered down. Work is spread over Web Workers (one cell per job).
   Outputs: soldier-<gun>.webp (8x4 atlas, 224 px cells, 72 world units per cell, pivot = cell centre, angle i = i/32 turn clockwise),
   soldierglow.webp (visor emissive mask, shared), cape.webp (8x12: 3 sway frames x 32 angles), soldier.json. */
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

  // ---------- materials (albedo in linear, rough 0..1, metal 0..1, emis linear) ----------
  const M = {
    armour: { c: hex('#2a2e33'), r: 0.34, m: 0.45 },
    armour2: { c: hex('#33373c'), r: 0.34, m: 0.45 },
    dark: { c: hex('#1d1f22'), r: 0.55, m: 0.25 },
    gold: { c: hex('#e8b234'), r: 0.28, m: 0.8 },
    helmet: { c: hex('#24384e'), r: 0.12, m: 0.6 },
    visor: { c: hex('#06222c'), r: 0.04, m: 0.3, e: [0.04, 0.42, 0.56] },
    fabric: { c: hex('#222321'), r: 0.82, m: 0.05 },
    glove: { c: hex('#1b1c1d'), r: 0.65, m: 0.1 },
    gun: { c: hex('#202327'), r: 0.28, m: 0.85 },
    poly: { c: hex('#141618'), r: 0.6, m: 0.15 },
    pack: { c: hex('#23262a'), r: 0.5, m: 0.3 },
    strap: { c: hex('#1a1b1a'), r: 0.8, m: 0 },
    lens: { c: hex('#0a2a33'), r: 0.03, m: 0.2, e: [0.05, 0.35, 0.45] },
    green: { c: hex('#1a3a12'), r: 0.3, m: 0, e: [0.2, 0.9, 0.25] },
    cape: { c: hex('#302821'), r: 0.7, m: 0 },
    capeEdge: { c: hex('#2a241f'), r: 0.85, m: 0 },
    wood: { c: hex('#4a3322'), r: 0.6, m: 0 },
  };

  // ---------- primitives: each has bounds (bx,by,br) and h(x,y) -> height or -1e9, plus mat(x,y,P) -> material ----------
  const NONE = -1e9;
  // superellipsoid cap: planar exponent p, profile exponent q (0.5 = round dome; lower = flatter top)
  function ell(cx, cy, cz, a, b, c, rot = 0, mat = 'armour', o = {}) {
    const cr = Math.cos(rot), sr = Math.sin(rot), p = o.p || 2, q = o.q || 0.5;
    const P = { bx: cx, by: cy, br: Math.max(a, b) * 1.05, cz, mat, o, uv(x, y) { const dx = x - cx, dy = y - cy; return [(dx * cr + dy * sr) / a, (-dx * sr + dy * cr) / b]; },
      h(x, y) { const [u, v] = this.uv(x, y); const r = p === 2 ? u * u + v * v : Math.pow(Math.abs(u), p) + Math.pow(Math.abs(v), p); if (r >= 1) return NONE;
        let z = cz + c * Math.pow(1 - r, q); if (o.det) z += o.det(u, v, r, x, y); return z; } };
    return P;
  }
  // tapered capsule between two 3D points (top surface only)
  function cap(x0, y0, z0, x1, y1, z1, r0, r1, mat = 'fabric', o = {}) {
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-6;
    return { bx: (x0 + x1) / 2, by: (y0 + y1) / 2, br: Math.sqrt(l2) / 2 + Math.max(r0, r1) + 0.5, mat, o,
      h(x, y) { let t = ((x - x0) * dx + (y - y0) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = x0 + dx * t - x, py = y0 + dy * t - y, d2 = px * px + py * py, r = r0 + (r1 - r0) * t;
        if (d2 >= r * r) return NONE; let z = z0 + (z1 - z0) * t + Math.sqrt(r * r - d2) * (o.flat || 1); if (o.det) z += o.det(t, Math.sqrt(d2) / r, x, y); return z; },
      t(x, y) { let t = ((x - x0) * dx + (y - y0) * dy) / l2; return t < 0 ? 0 : t > 1 ? 1 : t; } };
  }
  // bevelled box: half sizes hx, hy around (cx,cy) rotated, flat top at ztop, bevel radius bv
  function box(cx, cy, ztop, hx, hy, bv, rot = 0, mat = 'gun', o = {}) {
    const cr = Math.cos(rot), sr = Math.sin(rot);
    return { bx: cx, by: cy, br: Math.hypot(hx, hy) + 0.5, mat, o, uv(x, y) { const dx = x - cx, dy = y - cy; return [dx * cr + dy * sr, -dx * sr + dy * cr]; },
      h(x, y) { const [u, v] = this.uv(x, y), qx = Math.abs(u) - hx + bv, qy = Math.abs(v) - hy + bv;
        const d = Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - bv; if (d >= 0) return NONE;
        const e = Math.min(-d, bv); let z = ztop - bv + Math.sqrt(Math.max(0, bv * bv - (bv - e) * (bv - e))); if (o.det) z += o.det(u, v, x, y); return z; } };
  }
  const groove = (d, w, depth) => -depth * Math.exp(-(d * d) / (w * w));

  // ---------- the trooper (world units; +x = aim, +y = his right, z up) ----------
  const GY = 7.2; // gun line
  function bodyPrims(gun) {
    const P = [];
    // torso: shoulders/back as a broad dome, plus segmented plates
    P.push(ell(-1, 0, 27, 12.5, 15.5, 15.5, 0, 'armour', { q: 0.55, det: (u, v) => groove(u + 0.05, 0.035, 0.5) }));
    // back plate, three segments across the back
    P.push(ell(-4.5, 0, 33.5, 8.6, 11.2, 10.6, 0, 'armour2', { p: 2.6, q: 0.45, det: (u, v) => groove(u + 0.25, 0.05, 0.8) + groove(u - 0.22, 0.05, 0.8) + groove(Math.abs(v) - 0.92, 0.05, 0.6),
      mat: (u, v) => Math.abs(u + 0.25) < 0.03 || Math.abs(u - 0.22) < 0.03 ? 'dark' : null }));
    // chest plate (front), with a gold centre ridge
    P.push(ell(5.5, 0, 31, 6.5, 9.5, 11.2, 0, 'armour2', { p: 2.4, q: 0.45, det: (u, v) => groove(v, 0.06, 0.4) }));
    // webbing straps over the shoulders to the pack
    for (const s of [-1, 1]) P.push(cap(4, s * 7.5, 41.6, -10, s * 7, 41.8, 1.4, 1.4, 'strap', { flat: 0.5 }));
    // collar / gorget
    P.push(ell(1, 0, 38.5, 9.6, 10.6, 6.8, 0, 'dark', { q: 0.5 }));
    // backpack: segmented, bevelled, with side pouches and a gold ID tab
    P.push(box(-13.5, 0, 41, 5.0, 9.2, 2.2, 0, 'pack', { det: (u, v) => groove(v + 3.1, 0.35, 0.9) + groove(v - 3.1, 0.35, 0.9) + groove(u + 2.9, 0.3, 0.5),
      mat: (u, v) => (Math.abs(u + 0.5) < 1.3 && Math.abs(v) < 1.3) ? 'gold' : null }));
    for (const s of [-1, 1]) P.push(box(-13, s * 10.2, 38.2, 3.2, 2.0, 1.1, 0, 'strap'));
    P.push(box(-12, -6.5, 42.4, 0.6, 0.6, 0.4, 0, 'green'));
    P.push(cap(-15.5, -6.5, 42, -21, -9.5, 43, 0.45, 0.3, 'poly')); // stub antenna
    // pauldrons: big rounded shells with a gold rim and a gold chevron
    for (const s of [-1, 1]) {
      P.push(ell(-1.2, s * 15.6, 26.5, 6.6, 3.4, 13.3, -s * 0.12, 'armour2', { p: 2.6, q: 0.42, det: (u, v, r) => groove(v * s - 0.45, 0.06, 0.45) })); // lower lames
      P.push(ell(0.6, s * 12.3, 32, 8.4, 5.9, 14.2, -s * 0.1, 'armour', { p: 2.6, q: 0.4,
        det: (u, v, r) => (r > 0.74 && r < 0.92 ? 0.55 * Math.sin((r - 0.74) / 0.18 * Math.PI) : 0) + groove(r - 0.72, 0.022, 0.7),
        mat: (u, v, r) => r > 0.75 && r < 0.93 ? 'gold' : chevron(u * 1.5, v * s * 1.2) ? 'gold' : null }));
    }
    // helmet: glossy blue steel dome, gold crest stripe, cyan visor wrapping the front
    P.push(ell(1.8, 0, 42.5, 10.4, 9.3, 13.5, 0, 'helmet', { q: 0.5,
      det: (u, v, r) => groove(Math.abs(v) - 0.09, 0.025, 0.35) + (visorZ(u, v, r) ? -0.45 : 0) + groove(visorD(u, v, r), 0.03, 0.7) + groove(u + 0.62, 0.03, 0.4),
      mat: (u, v, r) => visorZ(u, v, r) ? 'visor' : (Math.abs(v) < 0.06 && u < 0.4 && u > -0.8) ? 'gold' : null }));
    // arms: upper arm under the pauldron, elbow, forearm to the gun; gloves
    const g = GUNS[gun];
    const lh = [g.fore, GY - 2.2, 42.2], rh = [g.grip, GY + 1.6, 41.8];
    // left arm crosses in front of the chest to the foregrip
    const le = [8.5, -9.8];
    P.push(cap(1.5, -12.5, 35.5, le[0], le[1], 35.5, 3.9, 3.4, 'fabric', { det: armDet }));
    P.push(cap(le[0], le[1], 35.8, lh[0] - 1.6, lh[1] - 0.9, 39.6, 3.3, 2.7, 'fabric', { det: armDet }));
    P.push(cap(le[0] + (lh[0] - le[0]) * 0.3, le[1] + (lh[1] - le[1]) * 0.3, 37.2, le[0] + (lh[0] - le[0]) * 0.72, le[1] + (lh[1] - le[1]) * 0.72, 38.9, 3.15, 2.85, 'armour2', { flat: 0.75, det: (t) => groove(t - 0.5, 0.05, 0.5) })); // vambrace
    P.push(ell(le[0], le[1], 35.2, 3.3, 3.0, 3.4, 0.6, 'armour', { p: 2.5, q: 0.45 })); // elbow guard
    P.push(ell(lh[0], lh[1] + 0.2, 40.3, 3.1, 2.8, 2.6, -0.5, 'glove', { q: 0.55, det: (u, v) => groove(Math.sin(v * 7), 0.3, 0.25) }));
    // right arm: elbow out, hand on the grip
    const re = [5.2, 16.8];
    P.push(cap(2, 13, 35.5, re[0], re[1], 34.5, 3.9, 3.4, 'fabric', { det: armDet }));
    P.push(cap(re[0], re[1], 35, rh[0] - 1.2, rh[1] + 1.3, 39.2, 3.3, 2.8, 'fabric', { det: armDet }));
    P.push(cap(re[0] + (rh[0] - re[0]) * 0.3, re[1] + (rh[1] - re[1]) * 0.3, 36.3, re[0] + (rh[0] - re[0]) * 0.75, re[1] + (rh[1] - re[1]) * 0.75, 38.4, 3.15, 2.9, 'armour2', { flat: 0.75, det: (t) => groove(t - 0.5, 0.05, 0.5) }));
    P.push(ell(re[0], re[1], 34.2, 3.3, 3.0, 3.4, -0.6, 'armour', { p: 2.5, q: 0.45 }));
    P.push(ell(rh[0], rh[1] + 0.2, 39.7, 3.1, 2.8, 2.6, 0.4, 'glove', { q: 0.55, det: (u, v) => groove(Math.sin(u * 7), 0.3, 0.25) }));
    for (const q of g.prims()) P.push(q);
    return P;
  }
  function armDet(t, d, x, y) { return groove(Math.sin(t * 6 + vn(x * 0.4, y * 0.4, 3) * 2), 0.45, 0.12); }
  // visor: a crescent band across the front of the helmet
  function visorD(u, v, r) { const a = Math.atan2(v, u); return Math.abs(a) < 1.25 ? Math.sqrt(r) - (0.62 + 0.18 * Math.pow(Math.abs(a) / 1.25, 2)) : 1; }
  function visorZ(u, v, r) { const a = Math.atan2(v, u); return Math.abs(a) < 1.2 && Math.sqrt(r) > 0.63 + 0.18 * Math.pow(Math.abs(a) / 1.25, 2) && Math.sqrt(r) < 0.97; }
  function chevron(u, v) { // small chevron emblem on the pauldron
    const x = u + 0.05, y = v + 0.05; if (Math.abs(x) > 0.32 || Math.abs(y) > 0.3) return false;
    const a = Math.abs(x) * 1.1 + y; return (a > -0.02 && a < 0.12) || (a > 0.2 && a < 0.3 && y < 0.15);
  }
  // ---------- guns ----------
  const zG = 39.5;
  const rail = (x0, x1, y, z) => box((x0 + x1) / 2, y, z, (x1 - x0) / 2, 0.75, 0.3, 0, 'gun', { det: (u) => groove(Math.sin(u * 2.4), 0.35, 0.35) });
  const GUNS = {
    rifle: { fore: 21, grip: 12.5, prims: () => [
      box(5.5, GY, zG + 0.5, 3.5, 1.6, 1, 0, 'poly'), // stock
      box(15, GY, zG + 2.0, 7, 2.6, 0.9, 0, 'gun', { det: (u, v) => groove(u - 2.5, 0.2, 0.4) + groove(v + 1.1, 0.15, 0.3) }),
      box(13.5, GY + 3.2, zG - 0.3, 1.7, 1.6, 0.6, 0.15, 'poly'), // magazine (canted)
      box(23.5, GY, zG + 1.4, 3.6, 2.0, 0.7, 0, 'poly', { det: (u) => groove(Math.sin(u * 3.2), 0.3, 0.3) }), // handguard
      cap(26, GY, zG + 1.1, 34.5, GY, zG + 1, 1.05, 0.95, 'gun'),
      box(34.2, GY, zG + 1.6, 1.0, 1.35, 0.4, 0, 'gun'), // muzzle brake
      rail(10, 19, GY, zG + 2.4), box(14, GY, zG + 3.4, 2.4, 1.0, 0.6, 0, 'gun'), ell(16.2, GY, zG + 2.6, 0.7, 0.85, 1.4, 0, 'lens'),
    ] },
    shotgun: { fore: 21.5, grip: 11.5, prims: () => [
      box(5, GY, zG + 0.6, 3.6, 1.8, 1, 0, 'wood'),
      box(12.5, GY, zG + 1.8, 4.5, 2.2, 0.9, 0, 'gun', { det: (u, v) => groove(v, 0.25, 0.3) }),
      cap(15, GY - 1.15, zG + 1.4, 33.5, GY - 1.15, zG + 1.3, 1.05, 1.0, 'gun'),
      cap(15, GY + 1.15, zG + 1.4, 33.5, GY + 1.15, zG + 1.3, 1.05, 1.0, 'gun'),
      box(21.5, GY, zG + 2.0, 3.8, 2.5, 1.0, 0, 'wood', { det: (u) => groove(Math.sin(u * 3.5), 0.3, 0.45) }), // pump
      box(33.3, GY, zG + 2.1, 0.5, 2.3, 0.3, 0, 'gun'), box(10, GY, zG + 2.9, 0.6, 0.5, 0.3, 0, 'gold'),
    ] },
    smg: { fore: 17.5, grip: 11.5, prims: () => [
      cap(3, GY, zG + 1, 8, GY, zG + 1, 0.7, 0.7, 'gun'), box(3, GY, zG + 1.3, 0.6, 1.6, 0.3, 0, 'gun'), // wire stock
      box(13, GY, zG + 1.8, 5, 2.0, 0.9, 0, 'gun', { det: (u, v) => groove(u - 1.5, 0.2, 0.4) }),
      box(14.5, GY + 4.3, zG - 0.2, 1.3, 4.2, 0.5, 0.06, 'poly', { det: (u, v) => groove(Math.sin(v * 2.2), 0.3, 0.2) }), // long side magazine
      box(19.8, GY, zG + 1.3, 2.2, 1.6, 0.6, 0, 'poly'),
      cap(21.5, GY, zG + 1.2, 27, GY, zG + 1.2, 0.95, 0.95, 'gun', { det: (t) => groove(Math.sin(t * 20), 0.4, 0.25) }), // suppressor
      rail(9.5, 17, GY, zG + 2.6), box(12.5, GY, zG + 3.4, 1.2, 0.9, 0.4, 0, 'gun'),
    ] },
    dmr: { fore: 22.5, grip: 12, prims: () => [
      box(5, GY, zG + 0.6, 3.8, 1.7, 1, 0, 'poly', { det: (u) => groove(u + 1, 0.2, 0.4) }),
      box(14.5, GY, zG + 1.6, 6.5, 1.7, 0.8, 0, 'gun'),
      box(14.5, GY + 2.3, zG - 0.6, 1.2, 1.1, 0.5, 0.1, 'poly'),
      box(23.5, GY, zG + 1.1, 4, 1.4, 0.6, 0, 'poly', { det: (u) => groove(Math.sin(u * 2.5), 0.3, 0.3) }),
      cap(27, GY, zG + 1.0, 36, GY, zG + 0.9, 0.65, 0.55, 'gun'),
      cap(9.5, GY, zG + 3.3, 19.5, GY, zG + 3.3, 1.35, 1.35, 'gun', { det: (t) => groove(t - 0.25, 0.04, 0.5) + groove(t - 0.72, 0.04, 0.5) }), // scope tube
      ell(9.4, GY, zG + 3.3, 0.9, 1.55, 1.4, 0, 'gun'), ell(19.8, GY, zG + 3.3, 0.6, 1.6, 1.5, 0, 'lens'),
      box(14.5, GY, zG + 4.9, 0.6, 0.6, 0.3, 0, 'gun'),
    ] },
    heavy: { fore: 22, grip: 11.5, prims: () => [
      box(4.5, GY, zG + 1.0, 3.5, 2.3, 1.2, 0, 'poly'),
      box(13.5, GY, zG + 2.6, 6.5, 2.9, 1.2, 0, 'gun', { det: (u, v) => groove(u - 2.5, 0.25, 0.5) + groove(v - 1.7, 0.2, 0.3) }),
      ell(12.5, GY + 5.6, zG - 1.5, 3.8, 3.8, 3.6, 0, 'gun', { q: 0.4, det: (u, v, r) => groove(Math.sqrt(r) - 0.62, 0.05, 0.5) }), // drum mag
      cap(19, GY, zG + 1.9, 35, GY, zG + 1.8, 1.9, 1.8, 'gun', { det: (t, d) => (Math.sin(t * 34) > 0.3 && d < 0.55 && t > 0.15 && t < 0.85 ? -1.1 : 0) }), // vented shroud
      cap(24, GY, zG + 3.6, 34.5, GY, zG + 3.4, 0.5, 0.5, 'gun'),
      cap(11, GY - 1, zG + 4.9, 16, GY - 1, zG + 4.9, 0.55, 0.55, 'gun'), // carry handle
      box(35, GY, zG + 2.3, 1.0, 2.1, 0.5, 0, 'gun'),
      cap(28, GY + 1.4, zG + 0.4, 32, GY + 4.5, zG - 0.6, 0.45, 0.4, 'poly'), cap(28, GY - 1.4, zG + 0.4, 32, GY - 4.5, zG - 0.6, 0.45, 0.4, 'poly'), // bipod folded out
    ] },
  };

  // ---------- cape (only for the cape atlas): cloth flowing behind, swung by `sw` (-1 left .. 1 right) ----------
  function capeH(x, y, sw) {
    const t = (-x - 3) / 31; if (t < -0.06 || t > 1.12) return null;
    const tt = clamp(t, 0, 1), off = sw * 10 * tt * tt, yy = y - off * (1 + 0.15 * Math.sin(y * 0.2));
    const half = 10.5 + 10.5 * Math.pow(tt, 0.8) + 0.8 * Math.sin(tt * 5 + sw);
    if (Math.abs(yy) > half) return null;
    const w = yy / half;
    // ragged hem: rounded overall, notched by noise
    const hem = 1 - 0.09 * w * w - 0.05 * (vn(w * 6 + sw * 2 + 3, 1.5, 7) - 0.5) - (vn(w * 13 + 1.7, 4.5, 9) > 0.7 ? 0.07 * smooth(0.7, 0.8, vn(w * 13 + 1.7, 4.5, 9)) : 0);
    if (t > hem) return null;
    // folds radiate from the neck (in normalised width), deeper toward the hem; a slow billow; edges drape down
    const ph = sw * 0.9, fr = Math.sin(w * 3.6 * Math.PI + ph + tt * 0.8) * (0.4 + 3.0 * tt) + Math.sin(w * 7.3 * Math.PI - tt * 2 + ph) * 0.6 * tt + Math.sin(tt * 4 + w) * 0.6;
    const z = 40.5 - tt * 22 + fr - Math.pow(Math.abs(w), 2.6) * (3 + 7 * tt);
    const edge = Math.min((1 - Math.abs(w)) * half, (hem - t) * 31);
    return { z, edge, tt, yy };
  }

  // ---------- rendering of one cell ----------
  function render(job) {
    const { kind, gun, ang, sw, S, world } = job; // S = supersampled cell size
    const N = S * S, px = world / S, c = Math.cos(ang), s = Math.sin(ang);
    const H = new Float32Array(N), NX = new Float32Array(N), NY = new Float32Array(N), NZ = new Float32Array(N), MI = new Int16Array(N).fill(-1), AL = new Uint8Array(N);
    const ALB = new Float32Array(N * 3), RO = new Float32Array(N), ME = new Float32Array(N), EM = new Float32Array(N * 3), OCC = new Uint8Array(N); // OCC: height only (casts shadow, not drawn)
    const prims = kind === 'soldier' ? bodyPrims(gun) : [];
    const occl = kind === 'cape' ? bodyPrims('rifle').filter(q => q.mat !== 'fabric' && q.mat !== 'glove') : [];
    const matNames = Object.keys(M);
    const toLocal = (sx, sy) => [sx * c + sy * s, -sx * s + sy * c];
    const e = px * 0.5;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const k = j * S + i, sx = (i + 0.5) * px - world / 2, sy = (j + 0.5) * px - world / 2, [x, y] = toLocal(sx, sy);
      let best = NONE, bp = null;
      if (kind === 'soldier') {
        for (const q of prims) { const dx = x - q.bx, dy = y - q.by; if (dx * dx + dy * dy > q.br * q.br) continue; const z = q.h(x, y); if (z > best) { best = z; bp = q; } }
        if (!bp) continue;
        const gx = (bp.h(x + e, y) - bp.h(x - e, y)), gy = (bp.h(x, y + e) - bp.h(x, y - e));
        let dX = (Number.isFinite(gx) && Math.abs(gx) < 1e6 ? gx : 0) / (2 * e), dY = (Number.isFinite(gy) && Math.abs(gy) < 1e6 ? gy : 0) / (2 * e);
        // one-sided at the silhouette: if a neighbour falls outside, use the inner side
        if (gx < -1e6 || gx > 1e6) { const a = bp.h(x + e, y), b = bp.h(x - e, y); dX = (a > NONE / 2 ? (a - best) : (best - b)) / e; }
        if (gy < -1e6 || gy > 1e6) { const a = bp.h(x, y + e), b = bp.h(x, y - e); dY = (a > NONE / 2 ? (a - best) : (best - b)) / e; }
        dX = clamp(dX, -12, 12); dY = clamp(dY, -12, 12);
        const sX = dX * c - dY * s, sY = dX * s + dY * c, nl = Math.hypot(sX, sY, 1);
        H[k] = best; NX[k] = -sX / nl; NY[k] = -sY / nl; NZ[k] = 1 / nl; AL[k] = 1;
        // material
        let mn = bp.mat; if (bp.o.mat) { const uv = bp.uv ? bp.uv(x, y) : [0, 0]; const r = uv[0] * uv[0] + uv[1] * uv[1]; const mm = bp.o.mat(uv[0], uv[1], r); if (mm) mn = mm; }
        const m = M[mn]; MI[k] = matNames.indexOf(mn);
        // micro variation anchored to the model: mottling, scuffs, edge wear
        const n1 = fbm(x * 0.55, y * 0.55, 11, 3), sc = hash2(Math.floor(x * 3.1), Math.floor(y * 0.9), 5) > 0.985 ? 1 : 0;
        const steep = 1 - NZ[k];
        let v = 0.86 + 0.28 * n1 + sc * 0.25;
        if (mn === 'armour' || mn === 'armour2' || mn === 'pack' || mn === 'helmet') v += smooth(0.35, 0.75, steep) * 0.35 * (fbm(x * 1.7, y * 1.7, 23, 2) > 0.5 ? 1 : 0.3); // worn edges
        if (mn === 'gold') v = 0.85 + 0.3 * n1 - (fbm(x * 2.2, y * 2.2, 41, 2) > 0.66 ? 0.35 : 0); // chipped paint
        for (let ch = 0; ch < 3; ch++) ALB[k * 3 + ch] = m.c[ch] * v;
        RO[k] = clamp(m.r + (n1 - 0.5) * 0.15 + sc * 0.2, 0.03, 1); ME[k] = m.m;
        if (m.e) { const f = mn === 'visor' ? (() => { const uv = bp.uv(x, y), rr = Math.sqrt(uv[0] * uv[0] + uv[1] * uv[1]), a = Math.abs(Math.atan2(uv[1], uv[0])); return (0.25 + 1.1 * Math.exp(-Math.pow((rr - 0.84 - 0.08 * a * a / 1.5) / 0.05, 2))) * (1 - 0.35 * smooth(0.7, 1.2, a)); })() : 1; for (let ch = 0; ch < 3; ch++) EM[k * 3 + ch] = m.e[ch] * f; }
      } else {
        // cape plus invisible occluders (the body casts shadow and AO onto the cloth)
        let oz = NONE; for (const q of occl) { const dx = x - q.bx, dy = y - q.by; if (dx * dx + dy * dy > q.br * q.br) continue; const z = q.h(x, y); if (z > oz) oz = z; }
        const C = capeH(x, y, sw);
        if (C) {
          const a = capeH(x + e, y, sw), b = capeH(x - e, y, sw), u = capeH(x, y + e, sw), d = capeH(x, y - e, sw);
          const dX = a && b ? (a.z - b.z) / (2 * e) : a ? (a.z - C.z) / e : b ? (C.z - b.z) / e : 0, dY = u && d ? (u.z - d.z) / (2 * e) : u ? (u.z - C.z) / e : d ? (C.z - d.z) / e : 0;
          const sX = dX * c - dY * s, sY = dX * s + dY * c, nl = Math.hypot(sX, sY, 1);
          NX[k] = -sX / nl; NY[k] = -sY / nl; NZ[k] = 1 / nl; AL[k] = 1;
          const n1 = fbm(x * 0.45, y * 0.45, 13, 4), wear = smooth(2.2, 0, C.edge);
          const m = wear > 0.5 ? M.capeEdge : M.cape, weave = 0.94 + 0.12 * hash2(Math.floor(x * 4), Math.floor(y * 4), 3);
          const v = (0.8 + 0.4 * n1) * weave * (1 - 0.25 * wear) * (1 + 0.15 * (fbm(x * 0.2 + 9, y * 0.9, 17, 2) - 0.5));
          for (let ch = 0; ch < 3; ch++) ALB[k * 3 + ch] = m.c[ch] * v;
          RO[k] = m.r; ME[k] = 0; H[k] = C.z;
        }
        if (oz > (C ? C.z : NONE)) { H[k] = oz; OCC[k] = 1; AL[k] = 0; }
      }
    }
    // ---- AO (horizon samples in 8 directions, 3 radii) ----
    const AO = new Float32Array(N).fill(1), R = [1.2, 3.2, 7.5].map(r => r / px), DIRS = [];
    for (let a = 0; a < 8; a++) DIRS.push([Math.cos(a / 8 * TAU + 0.2), Math.sin(a / 8 * TAU + 0.2)]);
    const Hs = (i, j) => (i < 0 || j < 0 || i >= S || j >= S) ? 0 : H[j * S + i];
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i; if (!AL[k]) continue; const h0 = H[k]; let occ = 0;
      for (let ri = 0; ri < 3; ri++) { const r = R[ri]; let sAcc = 0; for (const [dx, dy] of DIRS) { const dh = Hs(Math.round(i + dx * r), Math.round(j + dy * r)) - h0; if (dh > 0) sAcc += Math.min(1, dh / (r * px * 1.1)); } occ += sAcc / 8 * [0.5, 0.35, 0.3][ri]; }
      AO[k] = clamp(1 - occ, 0.15, 1); }
    // ---- soft self-shadow: march toward the light ----
    const SH = new Float32Array(N).fill(1), lxy = Math.hypot(L[0], L[1]), ldx = L[0] / lxy, ldy = L[1] / lxy, rise = L[2] / lxy, step = 0.45, maxT = 26;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i; if (!AL[k]) continue; const h0 = H[k] + 0.15; let sh = 1;
      for (let t = step; t < maxT; t += step * (1 + t * 0.06)) { const ii = Math.round(i + ldx * t / px), jj = Math.round(j + ldy * t / px); if (ii < 0 || jj < 0 || ii >= S || jj >= S) break;
        const hh = H[jj * S + ii], ray = h0 + t * rise; if (hh > ray) { sh = 0; break; } if (hh > 1) sh = Math.min(sh, (ray - hh) / (t * 0.22) ); }
      SH[k] = clamp(sh, 0, 1); }
    // ---- shade ----
    const out = new Float32Array(N * 4), glow = new Float32Array(N);
    const sun = [3.1, 2.85, 2.45], sky = [0.42, 0.45, 0.52], bounce = [0.55, 0.27, 0.14];
    for (let k = 0; k < N; k++) { if (!AL[k]) continue;
      const nx = NX[k], ny = NY[k], nz = NZ[k], al = [ALB[k * 3], ALB[k * 3 + 1], ALB[k * 3 + 2]], ro = RO[k], me = ME[k], ao = AO[k], sh = SH[k];
      const ndl = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]), wrapD = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2] + 0.25) / 1.25) * 0.15;
      const ndh = Math.max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]), shin = mix(420, 10, Math.pow(ro, 0.7));
      const spec0 = Math.pow(ndh, shin) * (shin + 8) / 25.1 * ndl * sh;
      // environment: reflect the view vector (0,0,1)
      const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1, fres = 0.04 + 0.96 * Math.pow(1 - nz, 5);
      const envK = rz > 0 ? smooth(-0.1, 0.9, rz) : 0, envLight = Math.max(0, rx * L[0] + ry * L[1]) * 0.6 * smooth(-0.2, 0.4, rz);
      const skyAmt = 0.55 + 0.45 * nz, gnd = clamp(0.5 - nz * 0.5 + Math.max(0, nx * -L[0] + ny * -L[1]) * 0.4, 0, 1);
      const nxy = Math.hypot(nx, ny) || 1, rim = Math.pow(1 - nz, 3) * 0.35 * (0.25 + 0.75 * Math.max(0, (nx * L[0] + ny * L[1]) / nxy / Math.hypot(L[0], L[1])));
      for (let ch = 0; ch < 3; ch++) {
        const sc = mix(0.04, al[ch] * 1.6 + 0.02, me), dif = al[ch] * (1 - me * 0.6);
        let col = dif * (sun[ch] * (ndl * sh + wrapD) + sky[ch] * skyAmt * ao * 1.2 + bounce[ch] * gnd * ao * 0.7);
        col += sc * sun[ch] * spec0 * (1 - ro * 0.5);
        const env = mix(bounce[ch] * 0.9, sky[ch] * 1.3 + [0.5, 0.45, 0.38][ch] * envLight, envK);
        col += env * mix(sc, 1, fres) * (1 - ro) * ao * (0.4 + 0.6 * sh);
        col += rim * [0.55, 0.62, 0.75][ch] * ao * (1 - ro * 0.6) * (0.4 + 0.6 * me);
        col += EM[k * 3 + ch];
        out[k * 4 + ch] = col;
      }
      out[k * 4 + 3] = 1;
      if (EM[k * 3] + EM[k * 3 + 1] > 0.5 && MI[k] === matNames.indexOf('visor')) glow[k] = clamp((EM[k * 3 + 1] + EM[k * 3 + 2]) / 2.4, 0, 1);
    }
    // ---- tone map (filmic), gamma, downsample 2x2 (premultiplied) ----
    const T = S / 2, rgba = new Uint8ClampedArray(T * T * 4), g8 = new Uint8ClampedArray(T * T * 4), exp = kind === 'cape' ? 1.0 : 1.0;
    const tm = v => { v *= exp; const a = v * (2.51 * v + 0.03), b = v * (2.43 * v + 0.59) + 0.14; return Math.pow(clamp(a / b, 0, 1), 1 / 2.2); };
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { let r = 0, g = 0, b = 0, a = 0, gl = 0;
      for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) { const k = (j * 2 + dj) * S + i * 2 + di; if (!AL[k]) continue; a += 1; r += tm(out[k * 4]); g += tm(out[k * 4 + 1]); b += tm(out[k * 4 + 2]); gl += glow[k]; }
      const o = (j * T + i) * 4; if (a) { rgba[o] = r / a * 255; rgba[o + 1] = g / a * 255; rgba[o + 2] = b / a * 255; rgba[o + 3] = a / 4 * 255; }
      const gv = gl / 4 * 255; g8[o] = gv; g8[o + 1] = gv; g8[o + 2] = gv; g8[o + 3] = 255; }
    return { rgba, glow: g8, T };
  }
  return render;
}

let __pool = null;
function pool() {
  if (__pool) return __pool;
  const src = 'const render = (' + CORE.toString() + ')(); self.onmessage = e => { const r = render(e.data); self.postMessage(r, [r.rgba.buffer, r.glow.buffer]); };';
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const n = Math.max(2, Math.min(8, navigator.hardwareConcurrency || 4)), ws = [];
  for (let i = 0; i < n; i++) ws.push(new Worker(url));
  __pool = { run(jobs) { return new Promise(res => { const out = new Array(jobs.length); let next = 0, done = 0;
    const feed = w => { if (next >= jobs.length) return; const id = next++; w.onmessage = e => { out[id] = e.data; done++; if (done === jobs.length) res(out); else feed(w); }; w.postMessage(jobs[id]); };
    for (const w of ws) feed(w); }); } };
  return __pool;
}

window.bake = async (opts = {}) => {
  const CELL = 224, SS = 2, WORLD = 72, ANG = 32, COLS = 8, ROWS = 4;
  const guns = (opts.guns || 'rifle,shotgun,smg,dmr,heavy').split(','), step = +(opts.step || 1), q = +(opts.q || 0.9), outs = [], files = [];
  const atlas = (cells, rows) => { const cv = canvas(COLS * CELL, rows * CELL), g = cv.getContext('2d');
    cells.forEach((r, i) => { if (!r) return; g.putImageData(new ImageData(r, CELL, CELL), (i % COLS) * CELL, Math.floor(i / COLS) * CELL); }); return cv; };
  const P = pool(), t0 = performance.now();
  let glowCells = null; const previews = {};
  for (const gun of guns) {
    const jobs = []; for (let i = 0; i < ANG; i += step) jobs.push({ kind: 'soldier', gun, ang: i / ANG * Math.PI * 2, S: CELL * SS, world: WORLD, idx: i });
    const res = await P.run(jobs), cells = new Array(ANG), gcells = new Array(ANG);
    jobs.forEach((j, n) => { cells[j.idx] = res[n].rgba; gcells[j.idx] = res[n].glow; });
    const cv = atlas(cells, ROWS); outs.push({ file: 'soldier-' + gun + '.webp', url: webp(cv, q) }); previews[gun] = cv;
    if (!glowCells) { glowCells = gcells; outs.push({ file: 'soldierglow.webp', url: webp(atlas(gcells, ROWS), 0.8) }); }
    console.log(gun, ((performance.now() - t0) / 1000).toFixed(1) + ' s');
  }
  let capeCv = null;
  if (opts.cape !== '0') {
    const jobs = []; [0, -1, 1].forEach((sw, f) => { for (let i = 0; i < ANG; i += step) jobs.push({ kind: 'cape', sw, ang: i / ANG * Math.PI * 2, S: CELL * SS, world: WORLD, idx: f * ANG + i }); });
    const res = await P.run(jobs), cells = new Array(ANG * 3); jobs.forEach((j, n) => { cells[j.idx] = res[n].rgba; });
    capeCv = atlas(cells, 12); outs.push({ file: 'cape.webp', url: webp(capeCv, q) });
    console.log('cape', ((performance.now() - t0) / 1000).toFixed(1) + ' s');
  }
  outs.push({ file: 'soldier.json', json: { angles: ANG, cols: COLS, rows: ROWS, cell: CELL, world: WORLD, pivot: 'cell centre = hitbox centre', angle0: '+x (aim right), clockwise on screen',
    guns: ['rifle', 'shotgun', 'smg', 'dmr', 'heavy'], files: Object.fromEntries(['rifle', 'shotgun', 'smg', 'dmr', 'heavy'].map(g => [g, 'soldier-' + g + '.webp'])),
    glow: 'soldierglow.webp', cape: { file: 'cape.webp', cols: 8, rows: 12, frames: 3, frameRows: 'frame f in rows 4f..4f+3; 0 straight, 1 swung left (-y, toward his left), 2 swung right', drawUnder: true },
    muzzle: { rifle: 35, shotgun: 34, smg: 27.5, dmr: 36.5, heavy: 36, y: 7.2, units: 'world units in the soldier frame (+x aim, +y his right)' } } });
  // preview sheet: game-size composites on ground colour plus a zoomed view
  if (opts.preview !== '0') {
    const pv = canvas(1600, 1500), g = pv.getContext('2d'); g.fillStyle = '#6e4129'; g.fillRect(0, 0, 1600, 1500);
    for (let n = 0; n < 9000; n++) { g.fillStyle = 'rgba(' + (n % 2 ? '40,22,12' : '150,95,60') + ',0.25)'; g.fillRect((n * 397) % 1600, (n * 733) % 1500, 2 + n % 3, 2 + n % 2); }
    const drawS = (src, i, x, y, sz, row0 = 0) => g.drawImage(src, (i % COLS) * CELL, (Math.floor(i / COLS) + row0) * CELL, CELL, CELL, x - sz / 2, y - sz / 2, sz, sz);
    const gl = guns.map(k => previews[k]), A = opts.zoom ? opts.zoom.split('-').map(Number) : [4, 0, 28, 20];
    A.forEach((a, n) => { if (capeCv) drawS(capeCv, a, 200 + n * 400, 200, 400, (n % 3) * 4); drawS(gl[0], a, 200 + n * 400, 200, 400); });
    for (let i = 0; i < ANG; i += 2) { const k = i / 2, x = 100 + (k % 8) * 200, y = 500 + Math.floor(k / 8) * 200; if (capeCv) drawS(capeCv, i, x, y, 200, (k % 3) * 4); drawS(gl[0], i, x, y, 200); }
    gl.forEach((cv, n) => [26, 6].forEach((a, m) => { const x = 100 + n * 320 + m * 160, y = 950 + m * 0; if (capeCv) drawS(capeCv, a, x, y, 200); drawS(cv, a, x, y, 200); }));
    gl.forEach((cv, n) => { const x = 160 + n * 320, y = 1250; drawS(cv, 28, x, y, 330); });
    outs.push({ file: '_preview-soldier.png', url: pv.toDataURL('image/png') });
  }
  return outs;
};
