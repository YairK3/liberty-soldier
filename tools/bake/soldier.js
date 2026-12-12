/* Soldier baker, part 2 ("ultra"): the trooper, every weapon, backpacks, cape, prone and dead poses.
   Models are unions of analytic height primitives (superellipsoids, capsules, tubes, bevelled boxes) in the soldier's own frame
   (+x = aim, +y = his right, z up, model units; the game draws 1 model unit = PB2.k world units). Each of 32 facing angles is
   rotated THEN lit in screen space (key light top-left), so the light never turns with him.
   Per pixel: top primitive -> height + analytic normal (finite differences inside the winning primitive) + material micro-relief
   (dents, scratches, weave, stipple, chipped paint); then a curvature pass (edge wear on convex edges, grime in cavities), soft
   self-shadow marched toward the light, 3-radius AO, sun + sky + warm bounce, roughness-driven specular, environment reflection,
   rim light, filmic tone map. Rendered at 2x and box-filtered. Cells are cropped to their content and shelf-packed.
   Layers (same packing per atlas): <name>.webp (colour), <name>-trim.webp (set-colour trim shaded on neutral paint, alpha = trim
   coverage; the runtime multiplies it by the armour colour), <name>-glow.webp (emissive RGB on black).
   Usage: node tools/bake/run.mjs soldier part=body|guns|extra [only=a,b] [step=n] [preview=1]
   part=body : sol2-<pose>-<wt> for pose rifle|heavy|shoulder|pistol and weight l|m|h (+ trim + glow), sol2-body.json
   part=guns : gun-<id> (+ glow for emissive guns), sol2-guns.json
   part=extra: cape2 (5 sway frames), pack-<id>, sol2-prone (+trim+glow), sol2-dead (+trim), sol2-extra.json */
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
  /* scratches: random short line segments in a jittered grid (model units); returns 0..1 */
  function scratch(x, y, cs, dens, s, wid = 0.045) {
    const gx = Math.floor(x / cs), gy = Math.floor(y / cs); let best = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const cx = gx + i, cy = gy + j;
      for (let n = 0; n < 2; n++) { if (hash2(cx, cy, s + n * 7) > dens) continue;
        const px = (cx + hash2(cx, cy, s + 1 + n * 7)) * cs, py = (cy + hash2(cx, cy, s + 2 + n * 7)) * cs, a = hash2(cx, cy, s + 3 + n * 7) * Math.PI, l = cs * (0.3 + 0.9 * hash2(cx, cy, s + 4 + n * 7));
        const dx = Math.cos(a), dy = Math.sin(a), t = clamp((x - px) * dx + (y - py) * dy, -l / 2, l / 2), ex = x - px - dx * t, ey = y - py - dy * t, d = Math.sqrt(ex * ex + ey * ey);
        const v = smooth(wid, 0, d) * (1 - Math.abs(t) / (l / 2) * 0.6); if (v > best) best = v; } }
    return best;
  }

  // ---------- materials: albedo (sRGB hex -> linear), rough, metal, micro-relief kind, emissive ----------
  const M = {
    armour: { c: hex('#24272c'), r: 0.4, m: 0.45, k: 'plate' },
    armour2: { c: hex('#2e3238'), r: 0.36, m: 0.45, k: 'plate' },
    dark: { c: hex('#1b1d20'), r: 0.55, m: 0.25, k: 'plate' },
    trim: { c: hex('#e2ac2c'), r: 0.42, m: 0.1, k: 'paint', trim: 1 },
    helmet: { c: hex('#263d52'), r: 0.16, m: 0.55, k: 'gloss' },
    visor: { c: hex('#04161d'), r: 0.04, m: 0.3, e: [0.03, 0.5, 0.68], k: 'none' },
    fabric: { c: hex('#27282a'), r: 0.86, m: 0.02, k: 'cloth' },
    canvas: { c: hex('#33312b'), r: 0.9, m: 0, k: 'cloth' },
    strap: { c: hex('#1e1f1b'), r: 0.8, m: 0, k: 'web' },
    buckle: { c: hex('#5b5f63'), r: 0.3, m: 0.9, k: 'metal' },
    glove: { c: hex('#1c1c1b'), r: 0.62, m: 0.08, k: 'leather' },
    boot: { c: hex('#191a1b'), r: 0.7, m: 0.05, k: 'leather' },
    gun: { c: hex('#24272b'), r: 0.3, m: 0.85, k: 'metal' },
    gunlite: { c: hex('#3c4148'), r: 0.34, m: 0.8, k: 'metal' },
    poly: { c: hex('#17191b'), r: 0.62, m: 0.1, k: 'poly' },
    pack: { c: hex('#272b30'), r: 0.5, m: 0.3, k: 'plate' },
    olive: { c: hex('#4b5537'), r: 0.55, m: 0.2, k: 'plate' },
    olive2: { c: hex('#3c4430'), r: 0.6, m: 0.2, k: 'plate' },
    brass: { c: hex('#b88f3e'), r: 0.25, m: 0.9, k: 'metal' },
    red: { c: hex('#8c2a1f'), r: 0.5, m: 0.05, k: 'poly' },
    copper: { c: hex('#9a5f34'), r: 0.3, m: 0.9, k: 'metal' },
    steel: { c: hex('#6c7177'), r: 0.28, m: 0.95, k: 'metal' },
    lens: { c: hex('#0a2a33'), r: 0.03, m: 0.2, e: [0.04, 0.32, 0.42], k: 'none' },
    redlens: { c: hex('#2a0806'), r: 0.03, m: 0.2, e: [0.5, 0.06, 0.03], k: 'none' },
    led: { c: hex('#1a3a12'), r: 0.3, m: 0, e: [0.25, 1.0, 0.3], k: 'none' },
    cyan: { c: hex('#0b3a48'), r: 0.1, m: 0.2, e: [0.15, 0.75, 1.0], k: 'none' },
    cyanD: { c: hex('#0b2a34'), r: 0.1, m: 0.2, e: [0.05, 0.3, 0.42], k: 'none' },
    orange: { c: hex('#3a1806'), r: 0.2, m: 0.2, e: [1.0, 0.45, 0.1], k: 'none' },
    blue: { c: hex('#0d2c4a'), r: 0.1, m: 0.3, e: [0.2, 0.55, 1.0], k: 'none' },
    green: { c: hex('#1a3a12'), r: 0.3, m: 0, e: [0.2, 0.9, 0.25], k: 'none' },
    medic: { c: hex('#2e6b34'), r: 0.5, m: 0.1, k: 'paint' },
    white: { c: hex('#c9c7bd'), r: 0.5, m: 0.1, k: 'paint' },
    cape: { c: hex('#2d2722'), r: 0.78, m: 0, k: 'cloth' },
    capeEdge: { c: hex('#26211d'), r: 0.85, m: 0, k: 'cloth' },
    capeMark: { c: hex('#a98a3a'), r: 0.8, m: 0, k: 'cloth' },
    wood: { c: hex('#4a3322'), r: 0.6, m: 0, k: 'poly' },
  };
  const BARE = hex('#8e9298'), GRIME = hex('#3a2e22'), DUST = hex('#8a7258');
  const matNames = Object.keys(M), MIDX = Object.fromEntries(matNames.map((n, i) => [n, i]));

  // ---------- primitives: bounds (bx,by,br), h(x,y) -> height or NONE, mat (+ o.mat(u,v,r,x,y) override) ----------
  const NONE = -1e9;
  function ell(cx, cy, cz, a, b, c, rot = 0, mat = 'armour', o = {}) {
    const cr = Math.cos(rot), sr = Math.sin(rot), p = o.p || 2, q = o.q || 0.5;
    return { bx: cx, by: cy, br: Math.max(a, b) * 1.05, mat, o, uv(x, y) { const dx = x - cx, dy = y - cy; return [(dx * cr + dy * sr) / a, (-dx * sr + dy * cr) / b]; },
      h(x, y) { const [u, v] = this.uv(x, y); const r = p === 2 ? u * u + v * v : Math.pow(Math.abs(u), p) + Math.pow(Math.abs(v), p); if (r >= 1) return NONE;
        let z = cz + c * Math.pow(1 - r, q); if (o.det) z += o.det(u, v, r, x, y); return z; } };
  }
  // tapered capsule between two 3D points (rounded ends); o.flat squashes the cross-section; o.cut = flat ends
  function cap(x0, y0, z0, x1, y1, z1, r0, r1, mat = 'fabric', o = {}) {
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1e-6, ll = Math.sqrt(l2);
    return { bx: (x0 + x1) / 2, by: (y0 + y1) / 2, br: ll / 2 + Math.max(r0, r1) + 0.5, mat, o,
      uv(x, y) { const t = ((x - x0) * dx + (y - y0) * dy) / l2, s = (-(x - x0) * dy + (y - y0) * dx) / ll; return [t, s]; },
      h(x, y) { let t = ((x - x0) * dx + (y - y0) * dy) / l2; if (o.cut && (t < 0 || t > 1)) return NONE; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = x0 + dx * t - x, py = y0 + dy * t - y, d2 = px * px + py * py, r = r0 + (r1 - r0) * t;
        if (d2 >= r * r) return NONE; let z = z0 + (z1 - z0) * t + Math.sqrt(r * r - d2) * (o.flat || 1); if (o.det) z += o.det(t, Math.sqrt(d2) / r, x, y); return z; } };
  }
  // bevelled box: half sizes hx, hy around (cx,cy) rotated, flat top at ztop, bevel radius bv
  function box(cx, cy, ztop, hx, hy, bv, rot = 0, mat = 'gun', o = {}) {
    const cr = Math.cos(rot), sr = Math.sin(rot);
    return { bx: cx, by: cy, br: Math.hypot(hx, hy) + 0.5, mat, o, uv(x, y) { const dx = x - cx, dy = y - cy; return [dx * cr + dy * sr, -dx * sr + dy * cr]; },
      h(x, y) { const [u, v] = this.uv(x, y), qx = Math.abs(u) - hx + bv, qy = Math.abs(v) - hy + bv;
        const d = Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - bv; if (d >= 0) return NONE;
        const e = Math.min(-d, bv); let z = ztop - bv + Math.sqrt(Math.max(0, bv * bv - (bv - e) * (bv - e))); if (o.det) z += o.det(u, v, x, y); return z; } };
  }
  // vertical disc (cylinder standing up) with a bevelled rim
  function disc(cx, cy, ztop, r, bv, mat = 'gun', o = {}) {
    return { bx: cx, by: cy, br: r + 0.3, mat, o, uv(x, y) { return [(x - cx) / r, (y - cy) / r]; },
      h(x, y) { const d = Math.hypot(x - cx, y - cy); if (d >= r) return NONE; const e = r - d; let z = ztop - (e < bv ? bv - Math.sqrt(Math.max(0, bv * bv - (bv - e) * (bv - e))) : 0);
        if (o.det) z += o.det((x - cx) / r, (y - cy) / r, d / r, x, y); return z; } };
  }
  const groove = (d, w, depth) => -depth * Math.exp(-(d * d) / (w * w));
  const rivet = (u, v, pts, rr, hgt) => { let z = 0; for (const [a, b] of pts) { const d2 = (u - a) * (u - a) + (v - b) * (v - b); if (d2 < rr * rr) z = Math.max(z, hgt * Math.sqrt(1 - d2 / (rr * rr))); } return z; };

  // ---------- the trooper ----------
  const WT = { // weight classes: torso radii, pauldron size, extras
    l: { tx: 11.4, ty: 14.2, pa: 7.2, pb: 5.0, pz: 30.5, py: 11.6, lame: 0, chest: 0.85, plate: 0 },
    m: { tx: 12.4, ty: 15.4, pa: 8.6, pb: 6.0, pz: 32, py: 12.4, lame: 1, chest: 1, plate: 0 },
    h: { tx: 13.2, ty: 16.6, pa: 10.0, pb: 7.0, pz: 33.5, py: 13.4, lame: 2, chest: 1.12, plate: 1 },
  };
  /* poses: hand positions [x, y, z] for the right (grip) and left (support) hands, elbows, gun line */
  const POSE = {
    rifle: { gy: 7.2, gz: 39.5, rh: [12.5, 8.8, 41.8], lh: [21, 5.0, 42.2], re: [5.2, 16.8, 34.5], le: [8.5, -9.8, 35.5] },
    heavy: { gy: 9.2, gz: 37.5, rh: [9.5, 11.4, 40.2], lh: [22.5, 5.6, 42.6], re: [2.5, 18.5, 33.5], le: [10.5, -8.4, 35.5] },
    shoulder: { gy: 11.8, gz: 47.5, rh: [9.5, 15.2, 42.5], lh: [19.5, 10.8, 43.5], re: [2.5, 19.5, 34.5], le: [9.5, -6.5, 36.5] },
    pistol: { gy: 2.6, gz: 40.5, rh: [19.2, 3.9, 42.2], lh: [18.2, 0.6, 41.8], re: [9.5, 11.5, 36], le: [9.2, -8.2, 36] },
  };
  function armDet(t, d, x, y) { return groove(Math.sin(t * 7 + vn(x * 0.5, y * 0.5, 3) * 2.5), 0.45, 0.14); }
  function armPrims(P, side, S, E, H) { // shoulder S -> elbow E -> hand H (3D), side -1 left / 1 right
    const out = [];
    out.push(cap(S[0], S[1], S[2], E[0], E[1], E[2], 4.0, 3.5, 'fabric', { det: armDet }));
    out.push(cap(E[0], E[1], E[2] + 0.3, H[0] - (H[0] - E[0]) * 0.12, H[1] - (H[1] - E[1]) * 0.12, H[2] - 2.2, 3.4, 2.8, 'fabric', { det: armDet }));
    const vA = 0.28, vB = 0.74, ax = E[0] + (H[0] - E[0]) * vA, ay = E[1] + (H[1] - E[1]) * vA, bx = E[0] + (H[0] - E[0]) * vB, by = E[1] + (H[1] - E[1]) * vB;
    out.push(cap(ax, ay, E[2] + 1.8 + (H[2] - E[2]) * vA * 0.6, bx, by, E[2] + 2.2 + (H[2] - E[2]) * vB * 0.7, 3.25, 2.95, 'armour2', { flat: 0.72, det: (t, d) => groove(t - 0.5, 0.05, 0.45) + groove(d - 0.82, 0.05, 0.25) + rivet(t, d, [[0.12, 0], [0.88, 0]], 0.06, 0.25) })); // vambrace
    out.push(ell(E[0], E[1], E[2] - 0.6, 3.5, 3.1, 3.6, side * 0.6, 'armour', { p: 2.5, q: 0.45, det: (u, v, r) => groove(Math.sqrt(r) - 0.7, 0.04, 0.35) })); // elbow guard
    const ga = Math.atan2(H[1] - E[1], H[0] - E[0]);
    out.push(ell(H[0], H[1], H[2] - 2.0, 3.2, 2.7, 2.7, ga, 'glove', { q: 0.55, det: (u, v) => groove(Math.sin(v * 6.5), 0.35, 0.22) + (u > 0.35 ? 0.15 * Math.sin(v * 9.4) : 0) })); // knuckles
    out.push(ell(H[0] - Math.cos(ga) * 1.8, H[1] - Math.sin(ga) * 1.8, H[2] - 2.6, 2.0, 2.6, 2.4, ga, 'armour', { p: 2.4, q: 0.45 })); // armoured glove cuff
    return out;
  }
  function armsFor(pose, W) {
    const P = POSE[pose], sh = W.py - 0.5;
    return [...armPrims(P, -1, [1.5, -sh, 35.5], P.le, P.lh), ...armPrims(P, 1, [2, sh, 35.5], P.re, P.rh)];
  }
  function chevron(u, v) { const x = u + 0.05, y = v + 0.05; if (Math.abs(x) > 0.32 || Math.abs(y) > 0.3) return false; const a = Math.abs(x) * 1.1 + y; return (a > -0.02 && a < 0.12) || (a > 0.2 && a < 0.3 && y < 0.15); }
  function torsoPrims(wt, o = {}) {
    const W = WT[wt], P = [], zo = o.z || 0;
    // torso: shoulders/back as a broad dome
    P.push(ell(-1, 0, 27 + zo, W.tx, W.ty, 15.5, 0, 'armour', { q: 0.55, det: (u, v) => groove(u + 0.05, 0.035, 0.5) }));
    // back plate in three lames
    P.push(ell(-4.5, 0, 33.5 + zo, W.tx * 0.7, W.ty * 0.73, 10.6, 0, 'armour2', { p: 2.6, q: 0.45, det: (u, v) => groove(u + 0.25, 0.04, 0.8) + groove(u - 0.22, 0.04, 0.8) + groove(Math.abs(v) - 0.9, 0.05, 0.6) + rivet(u, Math.abs(v), [[-0.55, 0.72], [0, 0.78], [0.5, 0.72]], 0.06, 0.3) }));
    // chest plate (front), segmented, with a centre ridge and rivets
    P.push(ell(5.6, 0, 31 + zo, 6.6 * W.chest, 9.6 * W.chest, 11.2, 0, 'armour2', { p: 2.4, q: 0.45,
      det: (u, v) => groove(v, 0.05, 0.4) + 0.25 * smooth(0.08, 0, Math.abs(v)) + groove(u - 0.3, 0.04, 0.35) + rivet(u, Math.abs(v), [[-0.3, 0.7], [0.3, 0.72], [0.65, 0.4]], 0.06, 0.28),
      mat: (u, v, r) => W.plate && r > 0.8 && r < 0.92 ? 'trim' : null }));
    if (W.plate) P.push(ell(7.2, 0, 32.8 + zo, 5.2, 8.0, 10.4, 0, 'armour', { p: 2.8, q: 0.4, det: (u, v) => groove(v, 0.04, 0.5) + rivet(u, Math.abs(v), [[0.4, 0.6], [-0.4, 0.66]], 0.07, 0.3), mat: (u, v, r) => r > 0.84 ? 'trim' : null })); // heavy breastplate
    // collar / gorget
    P.push(ell(1, 0, 38.5 + zo, 9.6, 10.6, 6.8, 0, 'dark', { q: 0.5, det: (u, v, r) => groove(Math.sqrt(r) - 0.8, 0.05, 0.4) }));
    // webbing: shoulder straps to the pack, chest cross strap with a buckle, belt pouches and two grenades
    for (const s of [-1, 1]) P.push(cap(5.5, s * 7.2, 41.4 + zo, -10, s * 6.8, 41.6 + zo, 1.45, 1.45, 'strap', { flat: 0.45, det: (t) => groove(Math.sin(t * 40), 0.3, 0.05) }));
    P.push(cap(6.5, -8.4, 40.2 + zo, 6.8, 8.6, 40.4 + zo, 1.2, 1.2, 'strap', { flat: 0.45 }));
    P.push(box(6.8, 0, 41.2 + zo, 1.3, 1.6, 0.4, 0, 'buckle', { det: (u, v) => groove(Math.max(Math.abs(u) - 0.6, Math.abs(v) - 0.9), 0.15, 0.25) }));
    for (const s of [-1, 1]) { P.push(box(1.5, s * (W.ty - 0.6), 31.5 + zo, 2.6, 1.9, 0.9, 0, 'canvas', { det: (u, v) => groove(u - 1.2, 0.2, 0.3) }));
      P.push(box(-3.8, s * (W.ty - 1.0), 31 + zo, 2.0, 1.7, 0.8, 0, 'canvas', { det: (u, v) => groove(u - 0.9, 0.2, 0.3) })); }
    P.push(ell(4.6, -9.2, 39.6 + zo, 1.6, 1.6, 1.7, 0, 'olive', { det: (u, v) => groove(u, 0.1, 0.2) })); P.push(box(4.6, -9.2, 41.8 + zo, 0.4, 1.3, 0.2, 0, 'steel')); // grenade on the strap
    // pauldrons: big shells with a set-colour rim and chevron, lower lames
    for (const s of [-1, 1]) {
      for (let l = W.lame; l >= 1; l--) P.push(ell(-1.2 - l * 0.6, s * (W.py + 1.6 + l * 1.6), W.pz - 5 - l * 2, W.pa * 0.78, W.pb * 0.6, 12.5, -s * 0.12, 'armour2', { p: 2.6, q: 0.42, det: (u, v, r) => groove(v * s - 0.45, 0.06, 0.45) + rivet(u, v * s, [[-0.5, 0.4], [0.5, 0.4]], 0.08, 0.3), mat: (u, v, r) => l === W.lame && r > 0.86 && v * s > 0.2 ? 'trim' : null }));
      P.push(ell(0.6, s * W.py, W.pz + zo, W.pa, W.pb, 14.2, -s * 0.1, 'armour', { p: 2.6, q: 0.4,
        det: (u, v, r) => (r > 0.72 && r < 0.92 ? 0.5 * Math.sin((r - 0.72) / 0.2 * Math.PI) : 0) + groove(r - 0.7, 0.02, 0.6) + rivet(u, v, [[-0.6, 0.35 * s], [0.62, 0.3 * s], [0, 0.62 * s]], 0.05, 0.25),
        mat: (u, v, r) => r > 0.73 && r < 0.93 ? 'trim' : chevron(u * 1.5, v * s * 1.2) ? 'trim' : null }));
    }
    return P;
  }
  function fieldPack(zo = 0) { // segmented field pack, side pouches, bedroll, radio with an LED and a stub antenna
    const P = [];
    P.push(box(-13.5, 0, 41 + zo, 5.0, 9.2, 2.2, 0, 'pack', { det: (u, v) => groove(v + 3.1, 0.3, 0.9) + groove(v - 3.1, 0.3, 0.9) + groove(u + 2.9, 0.3, 0.5) + rivet(u, Math.abs(v), [[3.6, 7.8], [-3.6, 7.8]], 0.35, 0.3),
      mat: (u, v) => (Math.abs(u + 0.5) < 1.3 && Math.abs(v) < 1.3) ? 'trim' : null }));
    for (const s of [-1, 1]) P.push(box(-13, s * 10.4, 38.2 + zo, 3.3, 2.0, 1.1, 0, 'canvas', { det: (u, v) => groove(u - 1.6, 0.25, 0.4) + groove(Math.sin(v * 3), 0.6, 0.05) }));
    P.push(cap(-18.6, -8.2, 39.5 + zo, -18.6, 8.2, 39.5 + zo, 2.4, 2.4, 'canvas', { det: (t, d) => groove(Math.sin(t * 22), 0.45, 0.25) })); // bedroll
    for (const s of [-1, 1]) P.push(box(-18.6, s * 5.5, 42.1 + zo, 0.6, 0.6, 0.2, 0, 'strap'));
    P.push(box(-11.2, -6.6, 42.6 + zo, 1.5, 1.6, 0.5, 0, 'dark'));
    P.push(box(-11.2, -6.6, 43.0 + zo, 0.45, 0.45, 0.2, 0, 'led'));
    P.push(cap(-12, -7.5, 42.5 + zo, -22, -10.5, 43.2 + zo, 0.45, 0.3, 'poly')); // antenna
    return P;
  }
  function helmetPrims(o = {}) {
    const zo = o.z || 0, cx = o.x ?? 1.8, cy = o.y || 0, rot = o.rot || 0, P = [];
    const crack = o.crack;
    P.push(ell(cx, cy, 42.6 + zo, 8.9, 8.1, 13.2, rot, 'helmet', { p: 2.4, q: 0.47,
      det: (u, v, r) => groove(Math.abs(v) - 0.11, 0.022, 0.35) + groove(visorD(u, v, r), 0.025, 0.6) + groove(visorD(u, v, r) + 0.1, 0.02, 0.3) + groove(u + 0.62, 0.025, 0.3) + (visorZ(u, v, r) ? -0.4 : 0) + rivet(u, Math.abs(v), [[-0.35, 0.6], [0.15, 0.68]], 0.05, 0.2),
      mat: (u, v, r) => visorZ(u, v, r) ? (crack && crackAt(u, v) ? 'dark' : 'visor') : (Math.abs(v) < 0.075 && u < 0.38 && u > -0.85) ? 'trim' : null }));
    for (const s of [-1, 1]) P.push(box(cx - 0.8 * Math.cos(rot) - s * 8.2 * Math.sin(rot), cy - 0.8 * Math.sin(rot) + s * 8.2 * Math.cos(rot), 46 + zo, 2.2, 1.2, 0.6, rot, 'dark', { det: (u, v) => groove(u, 0.2, 0.2) })); // ear modules
    if (!o.noAnt) P.push(cap(cx - 2.5, cy - 8.8, 47 + zo, cx - 11, cy - 11.5, 48 + zo, 0.35, 0.25, 'poly'));
    return P;
  }
  function visorD(u, v, r) { const a = Math.atan2(v, u); return Math.abs(a) < 1.05 ? Math.sqrt(r) - (0.72 + 0.12 * Math.pow(Math.abs(a) / 1.05, 2)) : 1; }
  function visorZ(u, v, r) { const a = Math.atan2(v, u), q = Math.sqrt(r), in0 = 0.73 + 0.12 * Math.pow(Math.abs(a) / 1.05, 2); return Math.abs(a) < 0.98 && q > in0 && q < in0 + 0.12 - 0.05 * Math.abs(a); }
  function crackAt(u, v) { const d1 = Math.abs((v - 0.1) - (u - 0.8) * 2.2), d2 = Math.abs((v + 0.2) + (u - 0.82) * 1.6); return d1 < 0.04 || d2 < 0.035; }
  function bodyPrims(pose, wt) { const W = WT[wt]; return [...torsoPrims(wt), ...fieldPack(), ...helmetPrims(), ...armsFor(pose, W)]; }

  // ---------- guns (soldier frame, built around a pose's hands) ----------
  const rail = (x0, x1, y, z) => box((x0 + x1) / 2, y, z, (x1 - x0) / 2, 0.75, 0.3, 0, 'gun', { det: (u) => groove(Math.sin(u * 2.4), 0.35, 0.35) });
  const vents = (n) => (u) => groove(Math.sin(u * n), 0.35, 0.35);
  const GUNS = {
    rifle: { pose: 'rifle', muzzle: 37, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(5.2, y, z + 0.6, 3.8, 1.7, 1, 0, 'poly', { det: (u, v) => groove(u + 1.5, 0.2, 0.4) + groove(Math.abs(v) - 1.1, 0.12, 0.2) }), // stock
      box(14.5, y, z + 2.0, 7, 2.6, 0.9, 0, 'gun', { det: (u, v) => groove(u - 2.5, 0.2, 0.4) + groove(v + 1.1, 0.15, 0.3) + groove(Math.max(Math.abs(u - 1) - 1.6, Math.abs(v - 1.4) - 0.5), 0.15, 0.4) }),
      box(13.5, y + 3.2, z - 0.3, 1.7, 1.6, 0.6, 0.15, 'poly', { det: (u, v) => groove(Math.sin(v * 3.5), 0.4, 0.12) }), // canted mag
      box(23.5, y, z + 1.4, 3.8, 2.1, 0.7, 0, 'poly', { det: vents(3.2) }), // handguard
      cap(26.5, y, z + 1.1, 35.2, y, z + 1, 1.05, 0.95, 'gun', { cut: 1 }),
      box(35.6, y, z + 1.6, 1.3, 1.4, 0.4, 0, 'gun', { det: (u, v) => groove(Math.abs(v) - 0.6, 0.12, 0.4) }), // brake
      rail(9.5, 19.5, y, z + 2.4), box(14, y, z + 3.6, 2.4, 1.1, 0.6, 0, 'gun'), ell(16.3, y, z + 2.9, 0.75, 0.9, 1.4, 0, 'lens'), box(11.8, y, z + 3.3, 0.4, 0.9, 0.2, 0, 'trim'),
    ]; } },
    shotgun: { pose: 'rifle', muzzle: 35, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(5, y, z + 0.6, 3.8, 1.9, 1, 0, 'poly', { det: (u) => groove(u + 1.6, 0.25, 0.4) }),
      box(12.5, y, z + 1.9, 4.6, 2.3, 0.9, 0, 'gun', { det: (u, v) => groove(v, 0.25, 0.3) }),
      ...[0, 1, 2, 3].map(k => cap(10 + k * 1.6, y + 2.9, z + 0.8, 10 + k * 1.6, y + 3.9, z + 0.8, 0.65, 0.65, 'red')), // shell carrier
      cap(15, y - 1.15, z + 1.4, 34, y - 1.15, z + 1.3, 1.05, 1.0, 'gun', { cut: 1 }),
      cap(15, y + 1.15, z + 1.4, 34, y + 1.15, z + 1.3, 1.05, 1.0, 'gun', { cut: 1 }),
      box(21, y, z + 2.1, 4.0, 2.6, 1.0, 0, 'poly', { det: (u) => groove(Math.sin(u * 3.5), 0.3, 0.45) }), // pump
      box(33.6, y, z + 2.1, 0.6, 2.4, 0.3, 0, 'gun'), box(10, y, z + 2.9, 0.6, 0.5, 0.3, 0, 'trim'),
    ]; } },
    smg: { pose: 'rifle', muzzle: 28.5, prims: (P) => { const y = P.gy, z = P.gz; return [
      cap(2.5, y, z + 1, 8, y, z + 1, 0.7, 0.7, 'gun'), box(2.5, y, z + 1.3, 0.7, 1.7, 0.3, 0, 'gun'), // wire stock
      box(13, y, z + 1.8, 5, 2.0, 0.9, 0, 'gun', { det: (u, v) => groove(u - 1.5, 0.2, 0.4) }),
      box(14.5, y - 4.3, z - 0.2, 1.3, 4.0, 0.5, -0.06, 'poly', { det: (u, v) => groove(Math.sin(v * 2.2), 0.3, 0.2) }), // side magazine (left)
      box(19.8, y, z + 1.3, 2.2, 1.6, 0.6, 0, 'poly'),
      cap(21.5, y, z + 1.2, 28, y, z + 1.2, 1.0, 1.0, 'gunlite', { cut: 1, det: (t) => groove(Math.sin(t * 22), 0.4, 0.2) }), // suppressor
      rail(9.5, 17, y, z + 2.6), box(12.5, y, z + 3.4, 1.2, 0.9, 0.4, 0, 'gun'), ell(13.4, y, z + 3.2, 0.5, 0.6, 1.0, 0, 'redlens'),
    ]; } },
    dmr: { pose: 'rifle', muzzle: 38.5, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(5, y, z + 0.6, 3.9, 1.8, 1, 0, 'poly', { det: (u) => groove(u + 1, 0.2, 0.4) }), box(5.5, y, z + 1.9, 2.0, 1.0, 0.5, 0, 'poly'), // stock + cheek riser
      box(14.5, y, z + 1.6, 6.5, 1.8, 0.8, 0, 'gun'),
      box(14.5, y + 2.4, z - 0.6, 1.2, 1.1, 0.5, 0.1, 'poly'),
      box(24, y, z + 1.1, 4.2, 1.5, 0.6, 0, 'poly', { det: vents(2.5) }),
      cap(28, y, z + 1.0, 37.5, y, z + 0.9, 0.7, 0.6, 'gun', { cut: 1 }), box(38, y, z + 1.3, 0.8, 0.95, 0.3, 0, 'gun'),
      cap(9.5, y, z + 3.4, 20, y, z + 3.4, 1.4, 1.4, 'gun', { det: (t) => groove(t - 0.25, 0.04, 0.5) + groove(t - 0.72, 0.04, 0.5) }), // scope
      ell(9.3, y, z + 3.4, 0.9, 1.6, 1.4, 0, 'gun'), ell(20.3, y, z + 3.4, 0.6, 1.65, 1.5, 0, 'lens'), box(14.5, y + 1.7, z + 3.4, 0.6, 0.5, 0.3, 0, 'gunlite'),
      cap(29, y + 0.9, z - 0.2, 34, y + 1.5, z - 0.4, 0.4, 0.35, 'poly'), cap(29, y - 0.9, z - 0.2, 34, y - 1.5, z - 0.4, 0.4, 0.35, 'poly'), // folded bipod
    ]; } },
    gl: { pose: 'rifle', muzzle: 31, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(5.5, y, z + 0.8, 3.5, 2.0, 1, 0, 'poly'),
      box(11.5, y, z + 2.0, 3.5, 2.3, 0.8, 0, 'gun'),
      disc(16.8, y, z + 3.6, 4.6, 0.8, 'gunlite', { det: (u, v, r) => { let g = groove(r - 0.98, 0.05, 0.3); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.3, d = Math.hypot(u - Math.cos(a) * 0.58, v - Math.sin(a) * 0.58); g += d < 0.22 ? -1.2 * smooth(0.22, 0.15, d) : 0; } return g + groove(r, 0.08, 0.2); },
        mat: (u, v, r) => { for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.3; if (Math.hypot(u - Math.cos(a) * 0.58, v - Math.sin(a) * 0.58) < 0.13) return 'brass'; } return null; } }), // revolving cylinder
      cap(21, y, z + 1.8, 30.5, y, z + 1.8, 1.9, 1.9, 'gun', { cut: 1, det: (t, d) => groove(t - 0.92, 0.03, 0.4) }),
      box(22.5, y, z + 3.9, 1.7, 0.7, 0.3, 0, 'gunlite'), box(23, y - 2.8, z + 0.4, 1.2, 1.4, 0.5, 0, 'poly'), // ladder sight, foregrip
      box(16.8, y - 5.0, z + 1.2, 0.5, 0.7, 0.2, 0, 'trim'),
    ]; } },
    arc: { pose: 'rifle', muzzle: 31, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(5.5, y, z + 0.8, 3.6, 2.0, 1, 0, 'poly'),
      box(11.5, y + 0.6, z + 2.5, 4.2, 3.0, 1.0, 0, 'gunlite', { det: (u, v) => groove(v - 1.2, 0.2, 0.3) + rivet(u, v, [[-3, -2.2], [3, -2.2], [-3, 2.2], [3, 2.2]], 0.35, 0.25) }), // battery block
      box(11.5, y + 0.6, z + 3.2, 2.2, 1.0, 0.3, 0, 'cyanD'),
      cap(15, y, z + 1.4, 27, y, z + 1.4, 1.5, 1.3, 'gun', { cut: 1 }),
      ...[0, 1, 2].map(k => ell(17.5 + k * 3.4, y, z + 1.5, 0.9, 3.2, 3.2, 0, 'copper', { q: 0.55, det: (u, v) => groove(Math.sin(v * 9), 0.4, 0.15), mat: (u, v, r) => r < 0.3 ? 'cyan' : null })), // coils
      cap(26.5, y - 1.5, z + 1.8, 31, y - 2.4, z + 1.6, 0.6, 0.35, 'steel'), cap(26.5, y + 1.5, z + 1.8, 31, y + 2.4, z + 1.6, 0.6, 0.35, 'steel'), ell(30.5, y, z + 1.8, 0.9, 0.9, 1.0, 0, 'cyan'), // prongs
      cap(9, y - 2.2, z + 1.2, 17, y - 1.6, z + 1.8, 0.5, 0.5, 'poly'), // cable
    ]; } },
    rail: { pose: 'rifle', muzzle: 40, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(5, y, z + 0.8, 3.8, 2.0, 1, 0, 'poly'),
      box(14, y, z + 2.5, 6.5, 2.8, 1.0, 0, 'gun', { det: (u, v) => groove(u - 2, 0.2, 0.4) + rivet(u, v, [[-5, -2], [-5, 2]], 0.4, 0.25) }),
      box(14.5, y + 3.6, z + 0.5, 3.4, 1.0, 0.4, 0, 'poly'), // capacitor pack
      box(27, y - 1.5, z + 1.9, 12, 0.85, 0.35, 0, 'gunlite', { cut: 1 }), box(27, y + 1.5, z + 1.9, 12, 0.85, 0.35, 0, 'gunlite'), // twin rails
      box(26, y, z + 1.0, 11, 0.7, 0.25, 0, 'cyan'), // charge channel between the rails
      ...[0, 1, 2].map(k => box(20 + k * 6, y, z + 2.6, 0.7, 2.6, 0.3, 0, 'gun')), // braces
      box(39, y, z + 2.3, 0.8, 2.6, 0.3, 0, 'gun'), box(13, y, z + 3.9, 2.0, 0.9, 0.4, 0, 'gun'), ell(14.8, y, z + 3.6, 0.5, 0.6, 1.0, 0, 'lens'),
    ]; } },
    flame: { pose: 'rifle', muzzle: 31, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(5.5, y, z + 0.8, 3.5, 2.0, 1, 0, 'poly'),
      box(12.5, y, z + 1.8, 4.5, 2.2, 0.8, 0, 'gun'),
      cap(13, y + 3.6, z - 0.4, 22, y + 3.6, z - 0.4, 1.9, 1.9, 'red', { det: (t) => groove(t - 0.12, 0.03, 0.4) + groove(t - 0.88, 0.03, 0.4) }), // fuel canister
      cap(17, y, z + 1.4, 28, y, z + 1.4, 1.2, 1.1, 'gun', { cut: 1, det: (t) => groove(Math.sin(t * 26), 0.4, 0.2) }),
      cap(27.5, y, z + 1.6, 30.5, y, z + 1.5, 1.6, 1.4, 'steel', { cut: 1 }), ell(30.6, y - 1.6, z + 1.8, 0.6, 0.6, 0.6, 0, 'orange'), // nozzle + pilot light
      cap(8.5, y - 1.9, z + 0.8, -6, y - 4, z + 2, 0.55, 0.55, 'poly'), // fuel hose to the back
    ]; } },
    beam: { pose: 'rifle', muzzle: 33, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(5.5, y, z + 0.8, 3.5, 2.0, 1, 0, 'poly'),
      box(13.5, y, z + 2.2, 5.5, 2.5, 0.9, 0, 'gunlite', { det: (u, v) => groove(u - 3, 0.2, 0.3) }),
      ...[0, 1, 2, 3].map(k => box(16 + k * 2.6, y, z + 3.4, 0.6, 2.6, 0.25, 0, 'gun')), // cooling fins
      cap(16, y, z + 1.6, 31, y, z + 1.5, 1.6, 1.3, 'gun', { cut: 1 }),
      ell(31.6, y, z + 1.9, 1.1, 1.6, 1.4, 0, 'orange'), box(12, y + 3.2, z + 0.6, 2.4, 0.9, 0.4, 0, 'red'), // emitter, heat-sink cartridge
    ]; } },
    mg: { pose: 'heavy', muzzle: 39, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(3.5, y, z + 1.0, 3.5, 2.4, 1.2, 0, 'poly'),
      box(12.5, y, z + 2.8, 6.5, 3.0, 1.2, 0, 'gun', { det: (u, v) => groove(u - 2.5, 0.25, 0.5) + groove(v - 1.7, 0.2, 0.3) + rivet(u, v, [[-5, -2.2], [-5, 2.2], [5, -2.2]], 0.35, 0.25) }),
      box(12.5, y + 5.8, z - 0.5, 3.6, 3.0, 1.0, 0, 'olive2', { det: (u, v) => groove(u, 0.2, 0.3) }), // ammo box
      ...Array.from({ length: 6 }, (_, k) => cap(15.2 + k * 0.9, y + 2.4, z + 1.8, 15.2 + k * 0.9, y + 4.2, z + 1.2, 0.42, 0.42, 'brass')), // belt
      cap(18.5, y, z + 2.0, 37, y, z + 1.9, 2.0, 1.85, 'gun', { cut: 1, det: (t, d) => (Math.sin(t * 40) > 0.3 && d < 0.55 && t > 0.12 && t < 0.82 ? -1.1 : 0) }), // vented shroud
      cap(10, y - 1.2, z + 5.2, 16, y - 1.2, z + 5.2, 0.6, 0.6, 'gun'), // carry handle
      box(37.5, y, z + 2.4, 1.1, 2.2, 0.5, 0, 'gun', { det: (u, v) => groove(Math.abs(v) - 1, 0.2, 0.4) }),
      cap(29, y + 1.4, z + 0.3, 33, y + 4.8, z - 0.6, 0.5, 0.45, 'poly'), cap(29, y - 1.4, z + 0.3, 33, y - 4.8, z - 0.6, 0.5, 0.45, 'poly'),
    ]; } },
    acannon: { pose: 'heavy', muzzle: 42, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(3, y, z + 1.0, 3.6, 2.6, 1.2, 0, 'poly'),
      box(13, y, z + 3.0, 7.5, 3.4, 1.3, 0, 'olive', { det: (u, v) => groove(u - 3, 0.25, 0.5) + rivet(u, v, [[-6, -2.6], [-6, 2.6], [6, -2.6], [6, 2.6]], 0.4, 0.3) }),
      box(13, y - 0.4, z + 5.4, 3.4, 1.8, 0.4, 0, 'gun'), ...Array.from({ length: 5 }, (_, k) => cap(10.5 + k * 1.3, y - 1.6, z + 5.8, 10.5 + k * 1.3, y + 0.8, z + 5.8, 0.55, 0.5, 'brass')), // top-loaded clip
      cap(20, y, z + 2.0, 39, y, z + 2.0, 1.8, 1.6, 'gun', { cut: 1, det: (t) => groove(t - 0.1, 0.02, 0.5) }),
      cap(20, y, z + 2.4, 27, y, z + 2.4, 2.4, 2.3, 'olive2', { cut: 1 }), // barrel jacket
      box(40.5, y, z + 2.6, 1.8, 2.6, 0.5, 0, 'gunlite', { det: (u, v) => groove(Math.abs(v) - 1.2, 0.22, 0.6) + groove(u, 0.25, 0.4) }), // muzzle brake
      box(17, y + 4.0, z + 0.4, 2.0, 1.0, 0.4, 0, 'gun'),
    ]; } },
    ccannon: { pose: 'heavy', muzzle: 37, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(3.5, y, z + 1.0, 3.6, 2.6, 1.2, 0, 'poly'),
      box(12.5, y, z + 3.2, 7, 3.6, 1.4, 0, 'gunlite', { det: (u, v) => groove(v, 0.2, 0.4) + rivet(u, v, [[-5.5, -2.8], [-5.5, 2.8]], 0.4, 0.3) }),
      box(12.5, y + 4.6, z + 0.8, 3.0, 1.3, 0.5, 0, 'poly'), box(12.5, y + 4.6, z + 1.3, 1.8, 0.5, 0.2, 0, 'cyanD'), // capacitor
      cap(18, y, z + 2.0, 35.5, y, z + 1.9, 1.7, 1.6, 'gun', { cut: 1 }),
      ...[0, 1, 2].map(k => ell(21 + k * 4.5, y, z + 1.6, 1.1, 4.0, 4.0, 0, 'copper', { q: 0.55, det: (u, v) => groove(Math.sin(v * 11), 0.4, 0.15), mat: (u, v, r) => r < 0.35 ? 'cyan' : null })), // coils
      box(35.6, y, z + 2.6, 1.6, 3.4, 0.5, 0, 'gunlite', { mat: (u, v) => Math.abs(v) < 0.8 ? 'cyanD' : null }),
    ]; } },
    rocket: { pose: 'shoulder', muzzle: 30, over: 1, wide: 1, prims: (P) => { const y = P.gy, z = P.gz; return [
      cap(-13, y, z, 29, y, z, 3.4, 3.4, 'olive', { cut: 1, det: (t, d) => groove(t - 0.04, 0.012, 0.6) + groove(t - 0.6, 0.01, 0.4) + groove(t - 0.97, 0.012, 0.6) }),
      cap(-15, y, z - 0.2, -12.5, y, z - 0.2, 3.9, 3.6, 'gun', { cut: 1 }), cap(28, y, z + 0.1, 30, y, z + 0.1, 3.8, 3.8, 'gun', { cut: 1 }), // venturi, muzzle ring
      box(9, y - 3.6, z + 1.6, 2.4, 1.2, 0.5, 0, 'gun'), ell(10.8, y - 3.6, z + 2.0, 0.5, 0.6, 0.9, 0, 'redlens'), // sight
      box(4, y, z + 3.4, 1.0, 2.2, 0.3, 0, 'olive2'), box(16, y, z + 3.4, 1.0, 2.2, 0.3, 0, 'olive2'), // straps bands
      box(1.5, y + 3.0, z + 1.5, 0.5, 0.7, 0.2, 0, 'trim'),
    ]; } },
    tube: { pose: 'shoulder', muzzle: 28, over: 1, wide: 1, prims: (P) => { const y = P.gy, z = P.gz; return [
      cap(-12, y, z, 27, y, z, 3.6, 3.4, 'olive2', { cut: 1, det: (t, d) => groove(t - 0.02, 0.01, 0.5) + groove(t - 0.98, 0.01, 0.5) }),
      cap(18, y, z + 0.05, 20.5, y, z + 0.05, 3.7, 3.6, 'trim', { cut: 1 }), // yellow band
      box(6, y - 3.5, z + 1.8, 1.6, 1.4, 0.4, 0, 'gun'), box(6, y - 3.5, z + 2.6, 0.4, 1.0, 0.2, 0, 'white'), // flip-up sight
      box(-2, y, z + 3.4, 2.2, 1.6, 0.4, 0, 'white'), // stencil label
      cap(-12.5, y, z, -10.5, y, z, 3.8, 3.8, 'poly', { cut: 1 }), cap(26, y, z, 28, y, z, 3.6, 3.6, 'poly', { cut: 1 }),
    ]; } },
    pistol: { pose: 'pistol', muzzle: 28, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(23, y, z + 2.4, 5.2, 1.3, 0.5, 0, 'gun', { det: (u, v) => (u < -2.2 ? groove(Math.sin(u * 9), 0.4, 0.2) : 0) + groove(Math.abs(v) - 0.5, 0.1, 0.15) }), // slide with serrations
      box(20, y + 0.2, z + 1.2, 1.6, 1.5, 0.5, 0, 'poly'), box(27.6, y, z + 2.6, 0.4, 0.4, 0.15, 0, 'trim'),
    ]; } },
    revolver: { pose: 'pistol', muzzle: 31, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(20, y, z + 1.4, 2.0, 1.5, 0.6, 0, 'wood'),
      disc(22.6, y, z + 2.6, 2.4, 0.5, 'steel', { det: (u, v, r) => { let g = 0; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, d = Math.hypot(u - Math.cos(a) * 0.6, v - Math.sin(a) * 0.6); g += d < 0.2 ? -0.5 : 0; } return g + groove(r - 0.95, 0.05, 0.2); } }),
      cap(24.5, y, z + 1.8, 31, y, z + 1.8, 0.95, 0.85, 'steel', { cut: 1 }), box(28, y, z + 2.4, 3, 0.55, 0.2, 0, 'gun'), box(30.6, y, z + 3.0, 0.35, 0.3, 0.15, 0, 'brass'),
    ]; } },
    mpistol: { pose: 'pistol', muzzle: 29, prims: (P) => { const y = P.gy, z = P.gz; return [
      box(23, y, z + 2.4, 5.4, 1.5, 0.5, 0, 'gun', { det: (u, v) => groove(u + 1, 0.2, 0.3) }),
      box(20, y + 0.3, z + 0.4, 1.5, 3.8, 0.5, 0, 'poly', { det: (u, v) => groove(Math.sin(v * 2), 0.4, 0.1) }), // long magazine (under, sticks out sideways in view)
      box(26.6, y - 1.2, z + 0.9, 1.0, 1.5, 0.4, 0, 'poly'), // front grip
      cap(28, y, z + 2.2, 29.6, y, z + 2.2, 0.8, 0.8, 'gunlite', { cut: 1 }), ell(21.5, y, z + 3.2, 0.5, 0.6, 0.9, 0, 'redlens'),
    ]; } },
  };
  const GUN_IDS = Object.keys(GUNS);

  // ---------- backpacks (replace the look of the field pack; drawn over the body) ----------
  const PACKS = {
    jump: () => [
      box(-14.5, 0, 44, 5.2, 7.5, 1.6, 0, 'pack', { det: (u, v) => groove(u, 0.2, 0.4) + rivet(u, Math.abs(v), [[3.8, 6.2], [-3.8, 6.2]], 0.4, 0.3), mat: (u, v) => Math.abs(u - 2.6) < 0.6 && Math.abs(v) < 4.5 ? 'trim' : null }),
      ...[-1, 1].flatMap(s => [cap(-11, s * 7.2, 43, -21, s * 7.2, 43, 3.2, 3.4, 'gunlite', { cut: 1, det: (t) => groove(t - 0.3, 0.02, 0.4) + groove(t - 0.65, 0.02, 0.4) }),
        cap(-21.5, s * 7.2, 43.2, -24, s * 7.2, 43.4, 2.6, 3.3, 'steel', { cut: 1 }), ell(-24.2, s * 7.2, 43.4, 0.6, 2.4, 0.3, 0, 'dark'),
        box(-15, s * 10.8, 40, 1.4, 0.8, 0.3, 0, 'dark')]),
      box(-9.5, 0, 45, 1.1, 2.0, 0.4, 0, 'dark'), box(-9.5, 0, 45.4, 0.4, 0.8, 0.15, 0, 'orange'),
    ],
    supplypack: () => [
      box(-15, 0, 45, 6.4, 10.5, 2.2, 0, 'olive2', { det: (u, v) => groove(v, 0.25, 0.6) + groove(u - 3.5, 0.25, 0.4) + rivet(u, Math.abs(v), [[5, 9], [-5, 9]], 0.4, 0.3) }),
      ...[-1, 1].map(s => box(-15, s * 5.3, 46.2, 4.8, 4.2, 1.0, 0, 'olive', { det: (u, v) => groove(u - 2.4, 0.2, 0.4), mat: (u, v) => (Math.abs(u) < 0.6 && Math.abs(v) < 2.4) || (Math.abs(v) < 0.6 && Math.abs(u) < 2.4) ? 'white' : null })), // two crates with crosses
      box(-21.6, 0, 44, 1.2, 8, 0.5, 0, 'strap'), box(-9.4, 0, 45.6, 0.7, 6, 0.3, 0, 'strap'),
      box(-9.5, 7.6, 46.3, 0.6, 0.6, 0.2, 0, 'led'),
    ],
    shieldpack: () => [
      box(-14.5, 0, 44, 5.6, 9.2, 2.4, 0, 'pack', { det: (u, v) => groove(Math.abs(v) - 4.6, 0.25, 0.6) + rivet(u, Math.abs(v), [[4, 8], [-4, 8]], 0.4, 0.3) }),
      disc(-14.5, 0, 46.8, 4.4, 1.2, 'gunlite', { det: (u, v, r) => groove(r - 0.72, 0.05, 0.5) + groove(r - 0.4, 0.06, 0.3), mat: (u, v, r) => r < 0.62 ? 'blue' : null }), // emitter dish
      ...[-1, 1].map(s => cap(-18.5, s * 7, 45, -10.5, s * 7, 45, 1.1, 1.1, 'blue', { cut: 1 })), // field rods
      ...[-1, 1].map(s => box(-14.5, s * 7, 46.2, 4.6, 0.5, 0.2, 0, 'gun')),
    ],
    dog: () => [
      box(-14.5, 0, 44, 5.4, 8.6, 2.0, 0, 'pack', { det: (u, v) => groove(u, 0.2, 0.3) }),
      box(-15.5, 0, 46.5, 4.2, 6.2, 1.2, 0, 'gunlite', { det: (u, v) => groove(Math.abs(v) - 3, 0.2, 0.5) + groove(Math.abs(u) - 2.2, 0.2, 0.4) }), // empty drone cradle
      ...[-1, 1].flatMap(s => [cap(-19.5, s * 4.5, 47.5, -21.5, s * 7.5, 48, 0.6, 0.6, 'gun'), cap(-11.5, s * 4.5, 47.5, -9.5, s * 7.5, 48, 0.6, 0.6, 'gun')]), // clamps
      box(-15.5, 0, 47.2, 1.2, 1.2, 0.3, 0, 'blue'), box(-10, -7.2, 45.6, 0.6, 0.6, 0.2, 0, 'led'),
    ],
  };

  // ---------- lying poses (prone and dead), cape cloth ----------
  function legPrims(o) { // o: [{ hip:[x,y], knee:[x,y,z], foot:[x,y], ang }] two legs
    const P = [];
    for (const L of o) {
      const [hx, hy] = L.hip, [kx, ky, kz] = L.knee, [fx, fy] = L.foot;
      P.push(cap(hx, hy, 12, kx, ky, kz, 4.2, 3.6, 'fabric', { det: armDet }));
      P.push(cap(kx, ky, kz, fx, fy, 9, 3.4, 3.0, 'fabric', { det: armDet }));
      P.push(ell(kx, ky, kz + 1.6, 2.9, 2.8, 3.0, 0, 'armour', { p: 2.4, q: 0.45, det: (u, v, r) => groove(Math.sqrt(r) - 0.7, 0.05, 0.3) })); // knee pad
      const fa = Math.atan2(fy - ky, fx - kx);
      P.push(ell(fx + Math.cos(fa) * 2.6, fy + Math.sin(fa) * 2.6, 3, 4.4, 2.8, 6.8, fa + (L.toe || 0), 'boot', { p: 2.3, q: 0.5, det: (u, v) => groove(u + 0.3, 0.06, 0.3) + groove(Math.sin(u * 14), 0.5, 0.06) }));
      P.push(cap(fx - Math.cos(fa) * 1.5, fy - Math.sin(fa) * 1.5, 8.6, fx + Math.cos(fa) * 1, fy + Math.sin(fa) * 1, 8.8, 3.2, 3.2, 'armour2', { flat: 0.7 })); // shin guard top
    }
    return P;
  }
  function pronePrims(wt) { // lying face down, legs behind, arms forward holding the gun at the rifle pose's hands shifted +PRONE_DX
    const zo = -18, P = [], W = WT[wt], dx = PRONE_DX, R = POSE.rifle;
    for (const q of torsoPrims(wt, { z: zo })) P.push(q);
    for (const q of fieldPack(zo)) P.push(q);
    for (const q of helmetPrims({ z: zo, x: 3.5 })) P.push(q);
    P.push(...legPrims([{ hip: [-9, -5], knee: [-23, -7.5, 9], foot: [-36, -8.5], toe: 0.3 }, { hip: [-9, 5], knee: [-23, 8.5, 9], foot: [-35, 11], toe: -0.4 }]));
    P.push(ell(-8, 0, 11, 6.5, 9.5, 5, 0, 'dark', { det: (u, v) => groove(u, 0.08, 0.3) })); // belt / hips
    const rh = [R.rh[0] + dx, R.rh[1], R.rh[2] + zo], lh = [R.lh[0] + dx, R.lh[1], R.lh[2] + zo];
    P.push(...armPrims(R, -1, [1.5, -W.py + 0.5, 35.5 + zo], [10, -12.5, 18], lh), ...armPrims(R, 1, [2, W.py - 0.5, 35.5 + zo], [8, 15.5, 17], rh));
    // cape laid over the back of the legs, rumpled
    P.push(capeFlat(-6, -24, 0.2, 13 + zo + 18 - 2.5, 0));
    return P;
  }
  const PRONE_DX = 4;
  function capeFlat(x0, x1, sk, z0, seed) { // a rumpled cloth sheet from x0 back to x1 (x1 < x0), resting on whatever is below (drawn as a prim)
    const len = x0 - x1;
    return { bx: (x0 + x1) / 2, by: 0, br: len / 2 + 22, mat: 'cape', o: { cape: 1 }, uv(x, y) { return [(x0 - x) / len, y]; },
      h(x, y) { const t = (x0 - x) / len; if (t < 0 || t > 1.12) return NONE; const tt = clamp(t, 0, 1), yy = y - sk * 12 * tt * tt, half = 10.5 + 8 * Math.pow(tt, 0.8);
        if (Math.abs(yy) > half) return NONE; const w = yy / half, hem = 1 - 0.08 * w * w - 0.06 * (vn(w * 6 + seed, 1.5, 7) - 0.5); if (t > hem) return NONE;
        return z0 - tt * 6 + Math.sin(w * 3.3 * Math.PI + tt * 2 + seed) * (0.6 + 1.6 * tt) + Math.sin(tt * 9 + w * 2) * 0.8 - Math.pow(Math.abs(w), 2.5) * 4; } };
  }
  function deadPrims(wt) { // sprawled on his front: one arm flung out, one leg bent, helmet turned, cape twisted, rifle dropped
    const zo = -18, P = [], W = WT[wt];
    for (const q of torsoPrims(wt, { z: zo })) P.push(q);
    for (const q of fieldPack(zo)) P.push(q);
    for (const q of helmetPrims({ z: zo, x: 4.5, y: -1.5, rot: -0.55, crack: 1, noAnt: 1 })) P.push(q);
    P.push(...legPrims([{ hip: [-9, -5], knee: [-21, -12, 9], foot: [-31, -19], toe: 0.6 }, { hip: [-9, 5], knee: [-18, 12, 10], foot: [-31, 10], toe: -0.2 }]));
    P.push(ell(-8, 0, 11, 6.5, 9.5, 5, 0, 'dark'));
    const R = POSE.rifle;
    P.push(...armPrims(R, -1, [1.5, -W.py + 0.5, 17.5], [8, -20, 15], [17, -24, 15]), ...armPrims(R, 1, [2, W.py - 0.5, 17.5], [-2, 19.5, 15], [9, 25, 14]));
    P.push(capeFlat(-6, -30, -0.6, 15.5, 2.2));
    const g = GUNS.rifle.prims({ gy: 0, gz: 1 }).map(q => yScale(q, 0, 1.45)); // a rifle on the ground next to him, rotated: rebuild in a rotated frame
    for (const q of g) P.push(rotPrim(q, 14, 16, -2.3));
    return P;
  }
  function yScale(q, gy, k) { // widen a gun part across its barrel line (guns read too thin from above at true scale)
    return { bx: q.bx, by: gy + (q.by - gy) * k, br: q.br * k, mat: q.mat, o: q.o, uv: q.uv ? (x, y) => q.uv(x, gy + (y - gy) / k) : null, h: (x, y) => q.h(x, gy + (y - gy) / k) };
  }
  function rotPrim(q, tx, ty, a) { // wrap a primitive: rotate by a about the origin, then move by (tx, ty)
    const c = Math.cos(a), s = Math.sin(a), toQ = (x, y) => { const dx = x - tx, dy = y - ty; return [dx * c + dy * s, -dx * s + dy * c]; };
    const [bx, by] = [q.bx * c - q.by * s + tx, q.bx * s + q.by * c + ty];
    return { bx, by, br: q.br, mat: q.mat, o: q.o, uv: q.uv ? (x, y) => { const [u, v] = toQ(x, y); return q.uv(u, v); } : null, h: (x, y) => { const [u, v] = toQ(x, y); return q.h(u, v); } };
  }
  // cape hanging behind the standing soldier, swung by sw (-1 = toward his left .. 1 = right)
  function capeH(x, y, sw) {
    const t = (-x - 3) / 31; if (t < -0.06 || t > 1.12) return null;
    const tt = clamp(t, 0, 1), off = sw * 10 * tt * tt, yy = y - off * (1 + 0.15 * Math.sin(y * 0.2));
    const half = 10.5 + 10.5 * Math.pow(tt, 0.8) + 0.8 * Math.sin(tt * 5 + sw);
    if (Math.abs(yy) > half) return null;
    const w = yy / half;
    const hem = 1 - 0.09 * w * w - 0.05 * (vn(w * 6 + sw * 2 + 3, 1.5, 7) - 0.5) - (vn(w * 13 + 1.7, 4.5, 9) > 0.7 ? 0.07 * smooth(0.7, 0.8, vn(w * 13 + 1.7, 4.5, 9)) : 0);
    if (t > hem) return null;
    const ph = sw * 0.9, fr = Math.sin(w * 3.6 * Math.PI + ph + tt * 0.8) * (0.4 + 3.0 * tt) + Math.sin(w * 7.3 * Math.PI - tt * 2 + ph) * 0.6 * tt + Math.sin(tt * 4 + w) * 0.6 + Math.sin(w * 15 * Math.PI + tt * 5) * 0.18 * tt;
    const z = 40.5 - tt * 22 + fr - Math.pow(Math.abs(w), 2.6) * (3 + 7 * tt);
    const edge = Math.min((1 - Math.abs(w)) * half, (hem - t) * 31);
    return { z, edge, tt, w, yy };
  }
  function capeMark(tt, w) { // our own emblem: three stacked chevrons, stencilled and worn
    const x = (tt - 0.45) * 31, y = w * 16; let on = false;
    for (let k = 0; k < 3; k++) { const o = x - k * 2.6, a = Math.abs(y) * 0.32 - o; if (a > 0 && a < 1.1 && Math.abs(y) < 5.5 - k * 0.6) on = true; }
    return on;
  }

  // ---------- micro relief (model units) ----------
  let SCR = 0; // scratch brightness of the last micro() call (for the albedo)
  function micro(k, x, y, mi) {
    SCR = 0; let a, b;
    switch (k) {
      case 'plate': a = scratch(x, y, 2.4, 0.5, 71 + mi); b = scratch(x, y, 0.9, 0.35, 91, 0.03); SCR = a * 0.45 + b * 0.2; return (fbm(x * 1.1, y * 1.1, 11, 2) - 0.5) * 0.14 - a * 0.06 - b * 0.03;
      case 'paint': return (fbm(x * 1.4, y * 1.4, 13, 2) - 0.5) * 0.08 - (fbm(x * 2.2, y * 2.2, 41, 2) > 0.64 ? 0.06 : 0);
      case 'gloss': a = scratch(x, y, 2.0, 0.35, 77); SCR = a * 0.35; return (fbm(x * 0.8, y * 0.8, 17, 2) - 0.5) * 0.06 - a * 0.04;
      case 'metal': a = scratch(x, y, 1.6, 0.45, 83, 0.035); SCR = a * 0.5; return (fbm(x * 2, y * 2, 19, 2) - 0.5) * 0.05 - a * 0.05;
      case 'cloth': return Math.sin(x * 9.4) * Math.sin(y * 9.4) * 0.03 + (fbm(x * 0.9, y * 0.9, 23, 3) - 0.5) * 0.3;
      case 'web': return Math.sin((x + y) * 12) * 0.025;
      case 'leather': return (fbm(x * 3, y * 3, 29, 2) - 0.5) * 0.1;
      case 'poly': return (hash2(Math.floor(x * 9), Math.floor(y * 9), 5) - 0.5) * 0.03 + (fbm(x * 1.5, y * 1.5, 31, 2) - 0.5) * 0.05;
    }
    return 0;
  }

  // ---------- rendering of one cell ----------
  function scene(job) {
    const k = job.kind;
    if (k === 'body') return { prims: bodyPrims(job.pose, job.wt), occ: [] };
    if (k === 'gun') { const G = GUNS[job.gun], P = POSE[G.pose]; return { prims: G.prims(P).map(q => yScale(q, P.gy, G.wide || (G.pose === 'pistol' ? 1.6 : 1.45))), occ: G.over ? [] : bodyPrims(G.pose, 'm') }; }
    if (k === 'pack') return { prims: PACKS[job.pack](), occ: [...torsoPrims('m'), ...helmetPrims()] };
    if (k === 'prone') return { prims: pronePrims(job.wt), occ: [] };
    if (k === 'dead') return { prims: deadPrims(job.wt), occ: [] };
    if (k === 'cape') return { prims: [], occ: bodyPrims('rifle', 'm').filter(q => q.mat !== 'fabric' && q.mat !== 'glove') };
  }
  function render(job) {
    const { ang, px } = job; // px = model units per render pixel
    const c = Math.cos(ang), s = Math.sin(ang);
    const { prims, occ } = scene(job), isCape = job.kind === 'cape';
    // bounds in screen space (model units, origin = pivot)
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const grow = q => { const sx = q.bx * c - q.by * s, sy = q.bx * s + q.by * c; x0 = Math.min(x0, sx - q.br); x1 = Math.max(x1, sx + q.br); y0 = Math.min(y0, sy - q.br); y1 = Math.max(y1, sy + q.br); };
    if (isCape) { for (const [bx, by] of [[-1, -24], [-1, 24], [-36, -28], [-36, 28]]) grow({ bx, by, br: 3 }); } else prims.forEach(grow);
    const op = px * 2; // output pixel size
    const ox = Math.floor(x0 / op) - 1, oy = Math.floor(y0 / op) - 1, T = Math.ceil(x1 / op) + 1 - ox, U = Math.ceil(y1 / op) + 1 - oy; // output rect
    const Wd = T * 2, Hd = U * 2, N = Wd * Hd, X0 = ox * op, Y0 = oy * op;
    const H = new Float32Array(N), NX = new Float32Array(N), NY = new Float32Array(N), NZ = new Float32Array(N), MI = new Int8Array(N).fill(-1), AL = new Uint8Array(N);
    const MH = new Float32Array(N), HB = new Float32Array(N), ALB = new Float32Array(N * 3), RO = new Float32Array(N), ME = new Float32Array(N), EM = new Float32Array(N * 3), WV = new Float32Array(N); // WV: wear noise
    const toLocal = (sx, sy) => [sx * c + sy * s, -sx * s + sy * c];
    const e = px * 0.5;
    const top = (list, x, y) => { let best = NONE, bp = null; for (const q of list) { const dx = x - q.bx, dy = y - q.by; if (dx * dx + dy * dy > q.br * q.br) continue; const z = q.h(x, y); if (z > best) { best = z; bp = q; } } return [best, bp]; };
    for (let j = 0; j < Hd; j++) for (let i = 0; i < Wd; i++) {
      const kk = j * Wd + i, sx = X0 + (i + 0.5) * px, sy = Y0 + (j + 0.5) * px, [x, y] = toLocal(sx, sy);
      if (!isCape) {
        const [best, bp] = top(prims, x, y);
        let oz = NONE; if (occ.length) oz = top(occ, x, y)[0];
        if (!bp) { if (oz > NONE / 2) H[kk] = oz; continue; }
        if (oz > best + 0.01 && job.kind !== 'gun') { H[kk] = oz; continue; } // (packs: hidden under the occluder)
        let mn = bp.mat; if (bp.o.mat) { const uv = bp.uv ? bp.uv(x, y) : [0, 0]; const r = uv[0] * uv[0] + uv[1] * uv[1]; const mm = bp.o.mat(uv[0], uv[1], r, x, y); if (mm) mn = mm; }
        if (bp.o.cape) { const uv = bp.uv(x, y); if (capeMark(uv[0] * 1.1 - 0.05, uv[1] / 18) && vn(x * 2, y * 2, 5) > 0.3) mn = 'capeMark'; }
        const m = M[mn], mi = MIDX[mn];
        const mh = micro(m.k, x, y, mi), scr = SCR, h0 = best, ha = bp.h(x + e, y), hb = bp.h(x - e, y), hc = bp.h(x, y + e), hd = bp.h(x, y - e);
        let dX = ha > NONE / 2 && hb > NONE / 2 ? (ha - hb) / (2 * e) : ha > NONE / 2 ? (ha - h0) / e : hb > NONE / 2 ? (h0 - hb) / e : 0;
        let dY = hc > NONE / 2 && hd > NONE / 2 ? (hc - hd) / (2 * e) : hc > NONE / 2 ? (hc - h0) / e : hd > NONE / 2 ? (h0 - hd) / e : 0;
        dX = clamp(dX, -12, 12); dY = clamp(dY, -12, 12);
        NX[kk] = dX * c - dY * s; NY[kk] = dX * s + dY * c; MH[kk] = mh; // base slope in screen space; micro relief added below
        H[kk] = h0 + mh; HB[kk] = h0; AL[kk] = 1; MI[kk] = mi;
        const n1 = fbm(x * 0.55, y * 0.55, 11, 3), n2 = fbm(x * 2.6, y * 2.6, 37, 2);
        let v = 0.86 + 0.26 * n1 + (n2 - 0.5) * 0.1;
        v += scr; // bright scratches
        if (m.k === 'cloth') v *= 0.9 + 0.2 * hash2(Math.floor(x * 5), Math.floor(y * 5), 3);
        let al0 = m.c, al1 = m.c[1], al2 = m.c[2];
        if (mn === 'trim' && fbm(x * 2.2, y * 2.2, 41, 2) > 0.64) { al0 = BARE; v *= 0.55; } // chipped paint shows metal
        const A = Array.isArray(al0) ? al0 : m.c;
        for (let ch = 0; ch < 3; ch++) ALB[kk * 3 + ch] = A[ch] * v;
        if (A === BARE) MI[kk] = MIDX.armour; // chips are not trim
        RO[kk] = clamp(m.r + (n1 - 0.5) * 0.18 + (n2 - 0.5) * 0.1, 0.03, 1); ME[kk] = m.m; WV[kk] = fbm(x * 1.8, y * 1.8, 53, 2);
        if (m.e) { let f = 1; if (mn === 'visor') { const uv = bp.uv(x, y), rr = Math.sqrt(uv[0] * uv[0] + uv[1] * uv[1]), a = Math.abs(Math.atan2(uv[1], uv[0])); f = (0.45 + 1.1 * Math.exp(-Math.pow((rr - 0.79 - 0.06 * a * a) / 0.035, 2))) * (1 - 0.5 * smooth(0.5, 1.0, a)); }
          for (let ch = 0; ch < 3; ch++) EM[kk * 3 + ch] = m.e[ch] * f * (job.noGlow ? 0.15 : 1); }
      } else {
        let oz = top(occ, x, y)[0];
        const C = capeH(x, y, job.sw);
        if (C) {
          const a = capeH(x + e, y, job.sw), b = capeH(x - e, y, job.sw), u = capeH(x, y + e, job.sw), d = capeH(x, y - e, job.sw);
          const mz = (q, xx, yy) => q.z + micro('cloth', xx, yy, 0);
          const z0 = mz(C, x, y), dX = a && b ? (mz(a, x + e, y) - mz(b, x - e, y)) / (2 * e) : 0, dY = u && d ? (mz(u, x, y + e) - mz(d, x, y - e)) / (2 * e) : 0;
          const sX = dX * c - dY * s, sY = dX * s + dY * c, nl = Math.hypot(sX, sY, 1);
          NX[kk] = -sX / nl; NY[kk] = -sY / nl; NZ[kk] = 1 / nl; AL[kk] = 1;
          const n1 = fbm(x * 0.45, y * 0.45, 13, 4), wear = smooth(2.2, 0, C.edge), mark = capeMark(C.tt, C.w) && vn(x * 2, y * 2, 5) > 0.32;
          const m = mark ? M.capeMark : wear > 0.5 ? M.capeEdge : M.cape, weave = 0.92 + 0.16 * hash2(Math.floor(x * 5), Math.floor(y * 5), 3);
          const vv = (0.8 + 0.4 * n1) * weave * (1 - 0.3 * wear) * (1 + 0.18 * (fbm(x * 0.2 + 9, y * 0.9, 17, 2) - 0.5)) * (mark ? 0.8 : 1);
          for (let ch = 0; ch < 3; ch++) ALB[kk * 3 + ch] = m.c[ch] * vv;
          RO[kk] = m.r; ME[kk] = 0; H[kk] = z0; MI[kk] = MIDX.cape; WV[kk] = 0.5;
        }
        if (oz > (C ? H[kk] : NONE)) { H[kk] = oz; AL[kk] = 0; }
      }
    }
    if (!isCape) for (let j = 0; j < Hd; j++) for (let i = 0; i < Wd; i++) { const k = j * Wd + i; if (!AL[k]) continue; // normals = base slope + micro relief gradient
      const l = i > 0 && AL[k - 1] ? MH[k - 1] : MH[k], r = i < Wd - 1 && AL[k + 1] ? MH[k + 1] : MH[k], u = j > 0 && AL[k - Wd] ? MH[k - Wd] : MH[k], d = j < Hd - 1 && AL[k + Wd] ? MH[k + Wd] : MH[k];
      const sX = NX[k] + (r - l) / (2 * px), sY = NY[k] + (d - u) / (2 * px), nl = Math.hypot(sX, sY, 1); NX[k] = -sX / nl; NY[k] = -sY / nl; NZ[k] = 1 / nl; }
    // ---- curvature (convex edges wear, cavities collect grime) ----
    const CV = new Float32Array(N), cr = Math.max(1, Math.round(0.32 / px)), cr2 = Math.max(1, Math.round(0.9 / px));
    for (let j = 0; j < Hd; j++) for (let i = 0; i < Wd; i++) { const k = j * Wd + i; if (!AL[k]) continue; let sum = 0, n = 0, sum2 = 0, n2 = 0;
      for (let d = 0; d < 8; d++) { const a = d / 8 * TAU, ii = Math.round(i + Math.cos(a) * cr), jj = Math.round(j + Math.sin(a) * cr), i2 = Math.round(i + Math.cos(a) * cr2), j2 = Math.round(j + Math.sin(a) * cr2);
        if (ii >= 0 && jj >= 0 && ii < Wd && jj < Hd && AL[jj * Wd + ii]) { sum += HB[jj * Wd + ii]; n++; }
        if (i2 >= 0 && j2 >= 0 && i2 < Wd && j2 < Hd && AL[j2 * Wd + i2]) { sum2 += HB[j2 * Wd + i2]; n2++; } }
      CV[k] = (n ? (HB[k] - sum / n) / (cr * px) : 0) * 0.6 + (n2 ? (HB[k] - sum2 / n2) / (cr2 * px) : 0) * 0.4; }
    // ---- AO (horizon samples in 8 directions, 3 radii) ----
    const AO = new Float32Array(N).fill(1), R = [1.0, 2.8, 7].map(r => r / px), DIRS = [];
    for (let a = 0; a < 10; a++) DIRS.push([Math.cos(a / 10 * TAU + 0.2), Math.sin(a / 10 * TAU + 0.2)]);
    const OFF = R.map(r => DIRS.map(([dx, dy]) => [Math.round(dx * r), Math.round(dy * r)])), RW = [0.5, 0.35, 0.3];
    for (let j = 0; j < Hd; j++) for (let i = 0; i < Wd; i++) { const k = j * Wd + i; if (!AL[k]) continue; const h0 = H[k]; let o = 0;
      for (let ri = 0; ri < 3; ri++) { const off = OFF[ri], den = 1 / (R[ri] * px * 1.1); let sA = 0;
        for (let d = 0; d < off.length; d++) { const ii = i + off[d][0], jj = j + off[d][1]; const hh = (ii < 0 || jj < 0 || ii >= Wd || jj >= Hd) ? 0 : H[jj * Wd + ii], dh = hh - h0; if (dh > 0) sA += dh * den < 1 ? dh * den : 1; }
        o += sA / off.length * RW[ri]; }
      AO[k] = clamp(1 - o, 0.12, 1); }
    // ---- soft self-shadow: march toward the light ----
    const SH = new Float32Array(N).fill(1), lxy = Math.hypot(L[0], L[1]), ldx = L[0] / lxy, ldy = L[1] / lxy, rise = L[2] / lxy, step = 0.3, maxT = 28;
    for (let j = 0; j < Hd; j++) for (let i = 0; i < Wd; i++) { const k = j * Wd + i; if (!AL[k]) continue; const h0 = H[k] + 0.12; let sh = 1;
      for (let t = step; t < maxT; t += step * (1 + t * 0.07)) { const ii = Math.round(i + ldx * t / px), jj = Math.round(j + ldy * t / px); if (ii < 0 || jj < 0 || ii >= Wd || jj >= Hd) break;
        const hh = H[jj * Wd + ii], ray = h0 + t * rise; if (hh > ray) { sh = 0; break; } if (hh > 1) sh = Math.min(sh, (ray - hh) / (t * 0.2)); }
      SH[k] = clamp(sh, 0, 1); }
    // ---- shade ----
    const out = new Float32Array(N * 4), outT = new Float32Array(N * 3), glow = new Float32Array(N * 3), isTrim = new Uint8Array(N);
    const sun = [3.1, 2.85, 2.45], sky = [0.42, 0.45, 0.52], bounce = [0.55, 0.3, 0.17], NEUT = [0.62, 0.62, 0.62];
    const shadeOne = (k, al, ro, me, wear) => { const nx = NX[k], ny = NY[k], nz = NZ[k], ao = AO[k], sh = SH[k], res = [0, 0, 0];
      const ndl = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]), wrapD = Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2] + 0.25) / 1.25) * 0.15;
      const ndh = Math.max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]), shin = mix(520, 8, Math.pow(ro, 0.7));
      const spec0 = Math.pow(ndh, shin) * (shin + 8) / 25.1 * ndl * sh;
      const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1, fres = 0.04 + 0.96 * Math.pow(1 - nz, 5);
      const envK = rz > 0 ? smooth(-0.1, 0.9, rz) : 0, envLight = Math.max(0, rx * L[0] + ry * L[1]) * 0.6 * smooth(-0.2, 0.4, rz);
      const skyAmt = 0.55 + 0.45 * nz, gnd = clamp(0.5 - nz * 0.5 + Math.max(0, nx * -L[0] + ny * -L[1]) * 0.4, 0, 1);
      const nxy = Math.hypot(nx, ny) || 1, rim = Math.pow(1 - nz, 3) * 0.32 * (0.2 + 0.8 * Math.max(0, (nx * L[0] + ny * L[1]) / nxy / Math.hypot(L[0], L[1])));
      for (let ch = 0; ch < 3; ch++) {
        const sc = mix(0.04, al[ch] * 1.6 + 0.02, me), dif = al[ch] * (1 - me * 0.6);
        let col = dif * (sun[ch] * (ndl * sh + wrapD) + sky[ch] * skyAmt * ao * 1.2 + bounce[ch] * gnd * ao * 0.7);
        col += sc * sun[ch] * spec0 * (1 - ro * 0.5);
        const env = mix(bounce[ch] * 0.9, sky[ch] * 1.3 + [0.5, 0.45, 0.38][ch] * envLight, envK);
        col += env * mix(sc, 1, fres) * (1 - ro) * ao * (0.4 + 0.6 * sh);
        col += rim * [0.55, 0.62, 0.75][ch] * ao * (1 - ro * 0.6) * (0.4 + 0.6 * me);
        res[ch] = col; }
      return res; };
    for (let k = 0; k < N; k++) { if (!AL[k]) continue;
      const mn = matNames[MI[k]], m = M[mn], cv = CV[k], wn = WV[k];
      let al = [ALB[k * 3], ALB[k * 3 + 1], ALB[k * 3 + 2]], ro = RO[k], me = ME[k];
      // edge wear: convex edges of hard materials show bare metal; cloth/leather just lighten
      const hard = m.k === 'plate' || m.k === 'metal' || m.k === 'gloss' || m.k === 'paint', wear = smooth(0.1, 0.35, cv) * smooth(0.45, 0.7, wn + cv * 0.5);
      if (hard && wear > 0) { const wk = m.k === 'gloss' ? 0.3 : 0.5; al = al.map((v, ch) => mix(v, BARE[ch] * 0.55, wear * wk)); ro = mix(ro, 0.25, wear * wk); me = mix(me, 0.95, wear * wk); }
      else if (wear > 0) al = al.map(v => v * (1 + 0.25 * wear));
      // grime and dust in cavities and low AO
      const grime = clamp(smooth(-0.04, -0.2, cv) * 0.8 + (1 - AO[k]) * 0.5, 0, 0.85) * (0.6 + 0.6 * wn);
      if (!m.e) al = al.map((v, ch) => mix(v, GRIME[ch] * 0.6, grime * 0.6));
      if (!m.e && NZ[k] > 0.85 && (m.k === 'plate' || m.k === 'cloth' || m.k === 'leather')) al = al.map((v, ch) => mix(v, DUST[ch] * 0.35, 0.18 * smooth(0.55, 0.8, wn))); // dusty tops
      const col = shadeOne(k, al, ro, me, wear);
      for (let ch = 0; ch < 3; ch++) out[k * 4 + ch] = col[ch] + EM[k * 3 + ch];
      out[k * 4 + 3] = 1;
      if (m.trim) { isTrim[k] = 1; const t = shadeOne(k, NEUT.map((v, ch) => v * ALB[k * 3 + ch] / m.c[ch] * (1 - grime * 0.5)), ro, me, 0); for (let ch = 0; ch < 3; ch++) outT[k * 3 + ch] = t[ch]; }
      if (m.e) for (let ch = 0; ch < 3; ch++) glow[k * 3 + ch] = EM[k * 3 + ch];
    }
    // ---- tone map (filmic), gamma, downsample 2x2 (premultiplied) ----
    const rgba = new Uint8ClampedArray(T * U * 4), trim = new Uint8ClampedArray(T * U * 4), g8 = new Uint8ClampedArray(T * U * 4); let anyT = 0, anyG = 0;
    const tm = v => { const a = v * (2.51 * v + 0.03), b = v * (2.43 * v + 0.59) + 0.14; return Math.pow(clamp(a / b, 0, 1), 1 / 2.2); };
    for (let j = 0; j < U; j++) for (let i = 0; i < T; i++) { let r = 0, g = 0, b = 0, a = 0, tr = 0, tg = 0, tb = 0, ta = 0, gr = 0, gg = 0, gb = 0;
      for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) { const k = (j * 2 + dj) * Wd + i * 2 + di; if (!AL[k]) continue; a += 1; r += tm(out[k * 4]); g += tm(out[k * 4 + 1]); b += tm(out[k * 4 + 2]);
        if (isTrim[k]) { ta++; tr += tm(outT[k * 3]); tg += tm(outT[k * 3 + 1]); tb += tm(outT[k * 3 + 2]); }
        gr += Math.min(1, glow[k * 3] * 1.3); gg += Math.min(1, glow[k * 3 + 1] * 1.3); gb += Math.min(1, glow[k * 3 + 2] * 1.3); }
      const o = (j * T + i) * 4; if (a) { rgba[o] = r / a * 255; rgba[o + 1] = g / a * 255; rgba[o + 2] = b / a * 255; rgba[o + 3] = a / 4 * 255; }
      if (ta) { trim[o] = tr / ta * 255; trim[o + 1] = tg / ta * 255; trim[o + 2] = tb / ta * 255; trim[o + 3] = ta / 4 * 255; anyT = 1; }
      g8[o] = Math.pow(gr / 4, 1 / 2.2) * 255; g8[o + 1] = Math.pow(gg / 4, 1 / 2.2) * 255; g8[o + 2] = Math.pow(gb / 4, 1 / 2.2) * 255; g8[o + 3] = 255; if (gr + gg + gb > 0.02) anyG = 1; }
    return { rgba, trim: anyT ? trim : null, glow: anyG ? g8 : null, w: T, h: U, ox, oy };
  }
  return { render, GUN_IDS, GUNS, POSE, PACK_IDS: Object.keys(PACKS), PRONE_DX };
}

let __pool = null;
function pool() {
  if (__pool) return __pool;
  const src = 'const C = (' + CORE.toString() + ')(); self.onmessage = e => { const r = C.render(e.data); const tr = [r.rgba.buffer]; if (r.trim) tr.push(r.trim.buffer); if (r.glow) tr.push(r.glow.buffer); self.postMessage(r, tr); };';
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const n = Math.max(2, Math.min(4, navigator.hardwareConcurrency || 4)), ws = [];
  for (let i = 0; i < n; i++) ws.push(new Worker(url));
  __pool = { run(jobs, onDone) { return new Promise(res => { let next = 0, done = 0;
    const feed = w => { if (next >= jobs.length) return; const id = next++; w.onmessage = e => { onDone(id, e.data); done++; if (done === jobs.length) res(); else feed(w); }; w.postMessage(jobs[id]); };
    for (const w of ws) feed(w); }); } };
  return __pool;
}

/* shelf-pack cells (each { w, h }) into an atlas no wider than maxW; returns { W, H, pos: [[x, y]] } */
function shelfPack(cells, maxW = 4096) {
  const area = cells.reduce((s, c) => s + (c.w + 2) * (c.h + 2), 0), W = Math.min(maxW, Math.max(...cells.map(c => c.w + 2), Math.ceil(Math.sqrt(area * 1.12))));
  const order = cells.map((c, i) => i).sort((a, b) => cells[b].h - cells[a].h), pos = new Array(cells.length); let x = 0, y = 0, rowH = 0;
  for (const i of order) { const c = cells[i]; if (x + c.w + 2 > W) { x = 0; y += rowH; rowH = 0; } pos[i] = [x + 1, y + 1]; x += c.w + 2; rowH = Math.max(rowH, c.h + 2); }
  return { W, H: y + rowH, pos };
}

window.bake = async (opts = {}) => {
  const C = (CORE)(), part = opts.part || 'body', ANG = 32, step = +(opts.step || 1), q = +(opts.q || 0.88), outs = [], man = { angles: ANG, angle0: '+x (aim), clockwise on screen', pivot: 'model origin = hitbox centre', atlases: {} };
  const S_BODY = +(opts.s || 8), S_LIE = 6; // output px per model unit
  const only = opts.only ? opts.only.split(',') : null;
  const P = pool(), t0 = performance.now(); const prev = {};
  async function atlas(name, mk, s, keepPrev) { // mk(i) -> job for angle i
    const jobs = []; for (let i = 0; i < ANG; i += step) jobs.push(Object.assign(mk(i), { ang: i / ANG * Math.PI * 2, px: 1 / s / 2 }));
    const res = new Array(jobs.length); await P.run(jobs, (id, r) => { res[id] = r; });
    const pk = shelfPack(res), mkc = () => canvas(pk.W, pk.H);
    const cv = mkc(), g = cv.getContext('2d'), anyT = res.some(r => r.trim), anyG = res.some(r => r.glow);
    const tv = anyT ? mkc() : null, gv = anyG ? mkc() : null; if (gv) { const gg = gv.getContext('2d'); gg.fillStyle = '#000'; gg.fillRect(0, 0, pk.W, pk.H); }
    const cells = new Array(ANG).fill(null);
    res.forEach((r, n) => { const [x, y] = pk.pos[n]; g.putImageData(new ImageData(r.rgba, r.w, r.h), x, y);
      if (tv && r.trim) tv.getContext('2d').putImageData(new ImageData(r.trim, r.w, r.h), x, y);
      if (gv && r.glow) gv.getContext('2d').putImageData(new ImageData(r.glow, r.w, r.h), x, y);
      cells[Math.round(jobs[n].ang / (Math.PI * 2) * ANG)] = [x, y, r.w, r.h, r.ox, r.oy]; });
    outs.push({ file: name + '.webp', url: webp(cv, q) }); if (tv) outs.push({ file: name + '-trim.webp', url: webp(tv, q) }); if (gv) outs.push({ file: name + '-glow.webp', url: webp(gv, 0.85) });
    man.atlases[name] = { s, w: pk.W, h: pk.H, trim: !!tv, glow: !!gv, cells };
    if (keepPrev) prev[name] = { cv, tv, gv, cells, s };
    console.log(name, pk.W + 'x' + pk.H, ((performance.now() - t0) / 1000).toFixed(1) + ' s');
  }
  const want = n => !only || only.some(o => n.includes(o));
  if (part === 'body') {
    for (const pose of ['rifle', 'heavy', 'shoulder', 'pistol']) for (const wt of ['l', 'm', 'h']) { const n = 'sol2-' + pose + '-' + wt; if (want(n)) await atlas(n, () => ({ kind: 'body', pose, wt }), S_BODY, true); }
    man.poses = C.POSE;
  } else if (part === 'guns') {
    for (const id of C.GUN_IDS) { const n = 'gun-' + id; if (want(n)) await atlas(n, () => ({ kind: 'gun', gun: id }), S_BODY, true); }
    man.guns = Object.fromEntries(C.GUN_IDS.map(id => [id, { pose: C.GUNS[id].pose, muzzle: [C.GUNS[id].muzzle, C.POSE[C.GUNS[id].pose].gy], over: C.GUNS[id].over ? 1 : 0 }]));
  } else if (part === 'extra') {
    if (want('cape2')) { // 5 sway frames, one atlas each
      for (const [f, sw] of [[0, -1], [1, -0.5], [2, 0], [3, 0.5], [4, 1]]) await atlas('cape2-' + f, () => ({ kind: 'cape', sw }), S_BODY, true);
    }
    for (const id of C.PACK_IDS) { const n = 'pack-' + id; if (want(n)) await atlas(n, () => ({ kind: 'pack', pack: id }), S_BODY, true); }
    if (want('sol2-prone')) await atlas('sol2-prone', () => ({ kind: 'prone', wt: 'm' }), S_LIE, true);
    if (want('sol2-dead')) await atlas('sol2-dead', () => ({ kind: 'dead', wt: 'm', noGlow: 1 }), S_LIE, true);
    man.proneDx = C.PRONE_DX; man.capeFrames = [-1, -0.5, 0, 0.5, 1];
  }
  outs.push({ file: 'sol2-' + part + (only ? '-p-' + opts.only.replace(/[^a-z0-9]/g, '') : '') + (step > 1 ? '-s' + step : '') + '.json', json: man });
  // preview sheet: a few angles of every atlas at 2x the game size, on ground colour
  if (opts.preview !== '0') {
    const names = Object.keys(prev), cols = 6, sz = 260, pv = canvas(cols * sz, Math.ceil(names.length / 2) * sz + 10), g = pv.getContext('2d');
    g.fillStyle = '#5e3a26'; g.fillRect(0, 0, pv.width, pv.height);
    for (let n = 0; n < 20000; n++) { g.fillStyle = 'rgba(' + (n % 2 ? '40,22,12' : '150,95,60') + ',0.22)'; g.fillRect((n * 397) % pv.width, (n * 733) % pv.height, 2 + n % 3, 2 + n % 2); }
    names.forEach((nm, ni) => { const A = prev[nm]; [28, 4, 12].forEach((ai, m) => { const cl = A.cells[ai]; if (!cl) return; const col = (ni % 2) * 3 + m, row = Math.floor(ni / 2), cx = col * sz + sz / 2, cy = row * sz + sz / 2, k = 4.4 / A.s;
      g.drawImage(A.cv, cl[0], cl[1], cl[2], cl[3], cx + cl[4] * k, cy + cl[5] * k, cl[2] * k, cl[3] * k);
      if (A.tv) { g.globalAlpha = 0.0; g.drawImage(A.tv, cl[0], cl[1], cl[2], cl[3], cx + cl[4] * k, cy + cl[5] * k, cl[2] * k, cl[3] * k); g.globalAlpha = 1; } });
      g.fillStyle = '#fff'; g.font = '12px sans-serif'; g.fillText(nm, (ni % 2) * 3 * sz + 6, Math.floor(ni / 2) * sz + 14); });
    outs.push({ file: '_preview-' + part + '.png', url: pv.toDataURL('image/png') });
  }
  return outs;
};
