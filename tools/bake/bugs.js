/* SWARM baker (part 2, ultra): every Swarm bug is a 3D height/material model (banded chitin plates with membranes between them,
   glossy heads with faceted eyes, serrated mandibles, antennae, translucent bile sacs, glowing vents) evaluated per pixel in the
   bug's own frame for each facing angle, then lit in SCREEN space (key light top-left), so the light never turns with the bug.
   Shading: union of part tops -> height field; normals; edge wear on convex ridges and grime in cavities (multi-scale curvature);
   horizon AO and a soft self-shadow marched toward the light (on a coarse grid, upsampled); sky + warm bounce ambient; GGX base +
   wet clear-coat specular; Fresnel sky rim; translucency for membranes and sacs; emission -> separate glow mask.
   Rendered at 2x and box-filtered. Work runs in Web Workers (one cell per job).
   node tools/bake/run.mjs bugs [only=skitter,...|legs|corpses|extra] [w=3] [preview=1]
   Outputs (assets/painted):
     bug-<type>[-n].webp      body atlases, 32 angles (titan: 2 files x 16), legs NOT included (painted per segment at runtime)
     bugglow-<type>.webp      emissive masks, quarter resolution, 8x4
     bugdead-<type>.webp      corpses (charred, cracked, legs curled, ichor pool), 16 angles
     buglegs-<pal>.webp       leg segments: femur (cells 0-31) and tibia (32-63) by angle, 8x8
     bugshield.webp           the Shield Skitter's front plate, 32 angles
     bugwings.webp            Descant wings (fore, hind), unrotated, lit from above
     mound-<biome>.webp       Undertone dirt mound, 16 angles; moundglow.webp crack mask
     bile.webp                bile puddles 0-3, ichor splats 4-7, globs 8-9 (4x3, 256 px)
     bugs.json                layout manifest */
function CORE() {
  const TAU = Math.PI * 2;
  const nrm = v => { const n = Math.hypot(...v); return v.map(x => x / n); };
  const LT = nrm([-0.6, -0.8, 0.9]), HV = nrm([LT[0], LT[1], LT[2] + 1]);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const c3 = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
  function hash2(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vn(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
  const fb = (x, y, s) => vn(x, y, s) * 0.55 + vn(x * 2.07, y * 2.07, s + 7) * 0.3 + vn(x * 4.3, y * 4.3, s + 13) * 0.15;
  const fb5 = (x, y, s) => { let t = 0, a = 1, n = 0; for (let i = 0; i < 5; i++) { t += vn(x, y, s + i * 31) * a; n += a; a *= 0.5; x *= 2.03; y *= 2.03; } return t / n; };
  function voro(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y); let f1 = 9, f2 = 9, id = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const cx = xi + i, cy = yi + j, px = cx + hash2(cx, cy, s), py = cy + hash2(cx, cy, s + 9), d = Math.hypot(px - x, py - y);
      if (d < f1) { f2 = f1; f1 = d; id = hash2(cx, cy, s + 3); } else if (d < f2) f2 = d; }
    return [f1, f2, id]; }
  const setM = (o, c, sp, rg) => { o.r = c[0]; o.g = c[1]; o.b = c[2]; o.sp = sp; o.rg = rg; };
  const emit = (o, c, k) => { o.er = c[0] * k; o.eg = c[1] * k; o.eb = c[2] * k; };

  /* ---------------- palettes ---------------- */
  const PAL = {
    tan: { plate: c3('#985a2a'), plate2: c3('#643616'), lip: c3('#cf9c62'), gap: c3('#1e1008'), side: c3('#83552d'), mem: c3('#7a5440'), leg: [c3('#5e3a1c'), c3('#b88450'), c3('#2a170a')] },
    red: { plate: c3('#8c4222'), plate2: c3('#622c14'), lip: c3('#d8a072'), gap: c3('#1a0904'), side: c3('#6a3218'), mem: c3('#7a3e30'), leg: [c3('#4a200e'), c3('#a45a30'), c3('#1e0a04')] },
    amb: { plate: c3('#a26a2a'), plate2: c3('#6e4216'), lip: c3('#dcac68'), gap: c3('#1e1008'), side: c3('#8c5c28'), mem: c3('#7e5a3a'), leg: [c3('#5e3a1c'), c3('#b88450'), c3('#2a170a')] },
    dark: { plate: c3('#7c4a24'), plate2: c3('#4e2c12'), lip: c3('#c09060'), gap: c3('#170b05'), side: c3('#6a4224'), mem: c3('#6e4436'), leg: [c3('#3e2412'), c3('#946238'), c3('#1a0d05')] },
    helm: { plate: c3('#a07a50'), plate2: c3('#705032'), lip: c3('#d0b482'), gap: c3('#24160a'), side: c3('#a2825a'), mem: c3('#7a5a44'), leg: [c3('#5e3a1c'), c3('#b88450'), c3('#2a170a')] },
    grub: { plate: c3('#a68a62'), plate2: c3('#7c6240'), lip: c3('#dcc89c'), gap: c3('#2a1c10'), side: c3('#8a6c48'), mem: c3('#9a6e58'), leg: [c3('#5a4228'), c3('#b49464'), c3('#2a1c10')] },
  };
  const HEAD = c3('#3e2210'), HEADL = c3('#6a4020'), BONE = c3('#d8c49a'), HORN = c3('#a8865a'), DK = c3('#1c0e06');
  const GREEN = [0.5, 1.0, 0.22], YEL = [0.85, 1.0, 0.2], AMBER = [1.0, 0.72, 0.22];
  const charP = P => { const d = c => [c[0] * 0.3 + 0.015, c[1] * 0.25 + 0.012, c[2] * 0.22 + 0.01]; const o = {}; for (const k in P) o[k] = k === 'leg' ? P.leg.map(d) : d(P[k]); return o; };
  let DEAD = false; // set while building a corpse

  /* ---------------- parts: { x, y, rad, h(bx, by) -> height in R units or -1, m(bx, by, h, o) } ---------------- */
  function band(cx, rx, ry, hz, n, P, op = {}) { // banded armour (n overlapping plates front -> rear) with membranes, pits, striations, spiracles
    const p = op.p || 2.4, base = op.base || 0, seam = op.seam ?? 0.62, keel = op.keel ?? 0.03, seed = op.seed || 1, flare = op.flare ?? 0.07, s = {}, dead = DEAD;
    const kh = dead ? 0.82 : 1;
    return { x: cx, y: 0, rad: Math.max(rx, ry * 1.15) + 0.03, s,
      h(bx, by) {
        const u = (bx - cx) / rx; if (u <= -1 || u >= 1) return -1;
        const prof = Math.pow(1 - Math.pow(Math.abs(u), p), 1 / p);
        const sg = (1 - u) / 2 * n, k = Math.min(n - 1, Math.floor(sg)), t = sg - k;
        const tEnd = 0.9 + 0.05 * (vn(by * 14 + k * 3.1, k, seed) - 0.5); // chipped rear lip
        const pl = sm(0.02, 0.2, t) * (0.78 + 0.22 * t) * (1 - sm(tEnd - 0.08, tEnd, t));
        const ryx = ry * prof * (1 - flare + flare * pl + (op.flareK ? op.flareK(k) : 0)); const v = by / ryx; if (v <= -1 || v >= 1) return -1;
        const av = Math.abs(v), cs = Math.sqrt(1 - v * v);
        let h = base + hz * kh * Math.pow(prof, 0.55) * Math.pow(cs, 0.8) * (0.8 + 0.2 * Math.sqrt(pl));
        h -= hz * 0.05 * Math.exp(-(((av - seam) / 0.04) ** 2)) * sm(0.05, 0.3, pl); // lateral seam: side plates
        h += hz * keel * Math.exp(-((v / 0.08) ** 2)) * sm(0.1, 0.5, pl); // dorsal keel
        h += hz * 0.0015 * Math.sin(t * TAU * 6 + by * 3) * pl; // growth striations
        h += hz * 0.05 * Math.sin(Math.PI * clamp(t / tEnd, 0, 1)) * pl; // each plate is crowned, so it catches its own highlight
        const vr = voro(bx * 26, by * 26, seed + 5), pit = (1 - sm(0.04, 0.11, vr[0])) * (vr[2] > 0.7 ? 1 : 0) * sm(0.12, 0.3, av); h -= hz * 0.007 * pit * pl; // pits
        h += (fb(bx * 11, by * 11, seed) - 0.5) * 0.016 * hz; // uneven chitin
        if (dead && op.crack !== false) { const cr = voro(bx * 5.5 + 3, by * 5.5, seed + 77), e = cr[1] - cr[0]; s.cr = (1 - sm(0.015, 0.06, e)) * (cr[2] > 0.35 ? 1 : 0); h -= hz * 0.06 * s.cr; } else s.cr = 0;
        s.t = t; s.k = k; s.v = v; s.av = av; s.pl = pl; s.u = u; s.pit = pit; return h;
      },
      m(bx, by, h, o) {
        const { t, k, av, pl, pit } = s, n1 = fb(bx * 4, by * 4, seed + 3), hk = hash2(k, seed, 11);
        let c = lerp3(P.plate, P.plate2, clamp(hk * 0.9 + n1 * 0.55 - 0.3, 0, 1));
        c = lerp3(c, P.plate2, (1 - sm(0.15, 0.55, t)) * 0.55); // tucked front of each plate is darker
        c = lerp3(c, P.side, sm(seam - 0.03, seam + 0.08, av) * 0.65);
        c = lerp3(c, P.lip, sm(0.62, 0.82, t) * (1 - sm(0.85, 0.9, t)) * 0.5); // pale worn band before the rear lip
        const scr = 1 - sm(0.003, 0.018, Math.abs(fb(bx * 3 + k * 7, by * 13, seed + 31) - 0.5)); c = lerp3(c, P.lip, scr * 0.3 * sm(0.3, 0.6, pl)); // scratches
        const blot = sm(0.55, 0.75, fb(bx * 2.2, by * 2.2, seed + 50)); c = lerp3(c, P.plate2, blot * 0.35); // mottling
        c = lerp3(c, P.gap, pit * 0.35);
        const sc = 0.9 + 0.2 * fb(bx * 16, by * 16, seed + 9); c = mul3(c, sc);
        const g = 1 - sm(0.02, 0.26, pl); // membrane in the gaps
        let mem = lerp3(P.mem, P.gap, sm(0.55, 1, g) * 0.75); mem = lerp3(mem, c3('#8a8040'), fb(bx * 9, by * 9, seed + 2) * 0.25);
        c = lerp3(c, mem, g);
        c = lerp3(c, P.gap, Math.exp(-(((av - seam) / 0.035) ** 2)) * 0.55 * sm(0.05, 0.3, pl));
        c = lerp3(c, P.gap, sm(0.84, 1, av) * 0.4); // rolls under into shadow
        let sp = mix(op.spec ?? 0.9, 1.25, g), rg = mix(0.22 + 0.12 * fb(bx * 6, by * 6, seed + 61), 0.12, g);
        if (s.cr) { c = lerp3(c, dead ? c3('#c08a20') : c, s.cr); sp = mix(sp, 1.3, s.cr); rg = mix(rg, 0.1, s.cr); }
        setM(o, c, sp, rg); o.wr = g * 0.55; o.wear = (1 - g) * (op.wear ?? 1); o.cav = 1;
        if (op.spir && !dead) { // spiracles: small dark breathing holes with a faint green glow along the side seam
          const d = Math.hypot((t - 0.5) * 2.4, (av - (seam + 0.13)) * 9); if (d < 0.5 && k > 0 && k < n - 1) { const q = 1 - sm(0.15, 0.5, d); o.r = mix(o.r, 0.04, q); o.g = mix(o.g, 0.06, q); o.b = mix(o.b, 0.02, q); o.wear = 0; emit(o, GREEN, (1 - sm(0, 0.3, d)) * 0.55 * op.spir); }
        }
      } };
  }
  function ell(cx, cy, rx, ry, hz, col, op = {}) { // ellipsoid dome; op: base, rot, sp, rg, pw, bump(bx,by,lx,ly,q), mat(bx,by,lx,ly,q,o)
    const base = op.base || 0, ca = Math.cos(op.rot || 0), sa = Math.sin(op.rot || 0), pw = op.pw || 0.5, s = {}, kh = DEAD && !op.keep ? 0.85 : 1, dead = DEAD;
    return { x: cx, y: cy, rad: Math.max(rx, ry) + 0.02, s,
      h(bx, by) { const dx = bx - cx, dy = by - cy, lx = (dx * ca + dy * sa) / rx, ly = (-dx * sa + dy * ca) / ry, q = lx * lx + ly * ly; if (q >= 1) return -1;
        s.lx = lx; s.ly = ly; s.q = q; let h = base + hz * kh * Math.pow(1 - q, pw); if (op.bump) h += op.bump(bx, by, lx, ly, q); return h; },
      m(bx, by, h, o) { setM(o, col, op.sp ?? 0.8, op.rg ?? 0.3); o.wear = op.wear ?? 0.6; o.cav = 1; if (op.mat) op.mat(bx, by, s.lx, s.ly, s.q, o, dead); } };
  }
  function tube(pts, r0, r1, col, op = {}) { // tapered capsule along a polyline (mandibles, horns, legs, antennae)
    const base = op.base || 0, L = []; let tot = 0; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); L.push(l); tot += l; }
    let mx = 0, my = 0; for (const q of pts) { mx += q[0] / pts.length; my += q[1] / pts.length; }
    let rad = 0; for (const q of pts) rad = Math.max(rad, Math.hypot(q[0] - mx, q[1] - my)); const s = {};
    return { x: mx, y: my, rad: rad + Math.max(r0, r1) + 0.02, s,
      h(bx, by) { let best = 9, bt = 0, acc = 0, sd = 0;
        for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], ex = b[0] - a[0], ey = b[1] - a[1], ll = L[i - 1] * L[i - 1];
          const tt = clamp(((bx - a[0]) * ex + (by - a[1]) * ey) / ll, 0, 1), qx = bx - a[0] - ex * tt, qy = by - a[1] - ey * tt, d = Math.hypot(qx, qy);
          if (d < best) { best = d; bt = (acc + tt * L[i - 1]) / tot; sd = (qx * -ey + qy * ex) > 0 ? 1 : -1; } acc += L[i - 1]; }
        let r = mix(r0, r1, Math.pow(bt, op.tp || 1)); if (op.rings) r *= 1 - 0.12 * sm(0.75, 1, Math.abs(Math.sin(bt * op.rings * Math.PI)));
        if (op.serr && sd === op.serr) r *= 1 + 0.35 * Math.max(0, Math.sin(bt * op.serrN * Math.PI)) * sm(0.15, 0.4, bt) * (1 - sm(0.8, 0.95, bt));
        if (best >= r) return -1; s.t = bt; s.d = best / r;
        return base + mix(op.b0 || 0, op.b1 || 0, bt) + Math.sqrt(r * r - best * best) * (op.flat || 1); },
      m(bx, by, h, o) { let c = col; if (op.tip) c = lerp3(col, op.tip, sm(op.tipA ?? 0.4, 1, s.t)); if (op.root) c = lerp3(op.root, c, sm(0, 0.25, s.t));
        if (op.rings) c = mul3(c, 1 - 0.35 * sm(0.8, 1, Math.abs(Math.sin(s.t * op.rings * Math.PI))));
        c = mul3(c, 0.9 + 0.2 * fb(bx * 30, by * 30, 71)); setM(o, c, op.sp ?? 1, op.rg ?? 0.22); o.wear = op.wear ?? 0.8; o.cav = 1; } };
  }
  function cone(cx, cy, r, hz, col, op = {}) {
    const base = op.base || 0;
    return { x: cx, y: cy, rad: r, h(bx, by) { const d = Math.hypot(bx - cx, by - cy) / r; if (d >= 1) return -1; return base + hz * Math.pow(1 - d, 1.25); },
      m(bx, by, h, o) { setM(o, lerp3(col, op.tip || col, sm(base, base + hz, h)), 1, 0.2); o.wear = 1; o.cav = 1; } };
  }
  function sac(cx, cy, rx, ry, hz, op = {}) { // glossy translucent bile sac with veins (burst and dull on corpses)
    const seed = op.seed || 5, kE = DEAD ? 0 : op.glow ?? 1, gc = op.gc || YEL, dead = DEAD;
    const col0 = op.col0 || c3('#181c06'), col1 = op.col1 || c3('#4c5814');
    return ell(cx, cy, rx, ry, hz * (DEAD ? 0.55 : 1), [0, 0, 0], { base: op.base, rot: op.rot, sp: 1.3, rg: 0.08, keep: true,
      bump: (bx, by, lx, ly, q) => 0.012 * hz * (fb(bx * 3, by * 3, seed + 2) - 0.5) - (dead ? 0.05 * hz * sm(0.6, 0.9, fb(bx * 4, by * 4, seed + 8)) : 0),
      mat(bx, by, lx, ly, q, o) {
        const th = Math.sqrt(1 - q), vn1 = Math.abs(fb(bx * 4, by * 4, seed) - 0.5), vein = 1 - sm(0.006, 0.026, vn1), vn2 = 1 - sm(0.004, 0.014, Math.abs(fb(bx * 10 + 3, by * 10, seed + 4) - 0.5));
        let c = lerp3(col0, col1, th); c = lerp3(c, c3('#3a1c08'), Math.max(vein * 0.75, vn2 * 0.4));
        if (dead) c = lerp3(mul3(c, 0.45), c3('#4a3a10'), 0.3);
        setM(o, c, 1.4, 0.07); o.wr = dead ? 0.1 : 0.45; o.wear = 0; o.cav = 0.5;
        const e = kE * (0.04 + 0.2 * th * th) * (1 - vein * 0.85) * (0.75 + 0.5 * fb(bx * 2, by * 2, seed + 11)); emit(o, gc, e);
      } });
  }
  /* head: dark glossy dome with a ridged brow, faceted eyes, glowing maw, mandibles, palps, optional antennae */
  function head(P, cx, rx, ry, hz, op = {}) {
    const base = op.base ?? 0.08, gc = op.gc || GREEN, gk = DEAD ? 0 : op.glow ?? 1, seed = op.seed || 21, col = op.col || HEAD, coll = op.coll || HEADL;
    P.push(ell(cx, 0, rx, ry, hz, col, { base, sp: 1.0, rg: 0.18, wear: 0.7,
      bump: (bx, by, lx, ly, q) => hz * (0.05 * Math.exp(-(((lx + 0.15) / 0.12) ** 2)) * (1 - sm(0.5, 0.9, Math.abs(ly))) - 0.04 * Math.exp(-((ly / 0.08) ** 2)) * sm(-0.2, 0.3, lx) + 0.012 * (fb(bx * 14, by * 14, seed) - 0.5)),
      mat(bx, by, lx, ly, q, o) {
        let c = lerp3(col, coll, fb(bx * 6, by * 6, seed) * 0.9); c = lerp3(c, DK, sm(0.55, 0.95, q) * 0.45);
        const m = sm(0.35, 0.8, lx) * (1 - sm(0.2, 0.6, Math.abs(ly))); // the maw at the front glows
        if (gk) { c = lerp3(c, [0.12, 0.2, 0.04], m * 0.8); emit(o, gc, m * gk * (0.45 + 0.55 * fb(bx * 20, by * 20, seed + 4))); }
        setM(o, c, 1.0, 0.16);
      } }));
    const ey = op.eyeY ?? ry * 0.55, ex = cx + rx * (op.eyeX ?? 0.3), er = op.eyeR ?? ry * 0.26;
    for (const sd of [-1, 1]) {
      P.push(ell(ex, sd * ey, er, er * 0.8, er * 0.9, [0.04, 0.04, 0.03], { base: base + hz * 0.35, sp: 1.6, rg: 0.06, wear: 0,
        bump: (bx, by) => { const v = voro(bx / er * 3.2, by / er * 3.2, 9); return -er * 0.08 * (1 - sm(0, 0.5, v[1] - v[0])); },
        mat: (bx, by, lx, ly, q, o) => { const v = voro(bx / er * 3.2, by / er * 3.2, 9); const f = sm(0, 0.35, v[1] - v[0]);
          let c = lerp3([0.03, 0.03, 0.02], [0.14, 0.22, 0.06], f * (1 - q) * (gk ? 1 : 0.2)); setM(o, c, 1.5, 0.06); o.cav = 0.3; if (gk) emit(o, gc, f * (1 - q) * 0.45 * gk * (op.eyeGlow ?? 1)); } }));
      if (op.mand !== false) { const L = op.mandL ?? rx * 1.3, W = op.mandW ?? ry * 0.9, mx = cx + rx * 0.72, my = ry * 0.36, open = DEAD ? 0.5 : 0;
        P.push(tube([[mx, sd * my], [mx + L * 0.45, sd * (my + W * (0.42 + open))], [mx + L * 0.88, sd * (my + W * (0.1 + open * 0.6))], [mx + L, sd * (-W * 0.12 + open * W * 0.4)]], W * 0.2, W * 0.03, c3('#b89a6e'),
          { base: base + hz * 0.25, b1: -hz * 0.15, root: c3('#5a3a1a'), tip: c3('#2a1608'), tipA: 0.6, serr: -sd, serrN: 7, rg: 0.18, sp: 1.1 }));
        if (op.palps !== false) P.push(tube([[mx - rx * 0.1, sd * my * 1.4], [mx + L * 0.35, sd * (my + W * 0.95)], [mx + L * 0.5, sd * (my + W * 1.05)]], W * 0.09, W * 0.05, c3('#5c3a1e'), { base: base + hz * 0.1, rings: 3, tip: c3('#a88660') })); }
      if (op.ant) { const A = op.ant, ax = cx + rx * 0.5, ay = ry * 0.4, tw = DEAD ? 0.4 : 0;
        P.push(tube([[ax, sd * ay], [ax + A * 0.35, sd * (ay + A * 0.35)], [ax + A * 0.7, sd * (ay + A * (0.62 + tw))], [ax + A, sd * (ay + A * (0.95 + tw))]], 0.035, 0.016, c3('#4a2a12'), { base: base + hz * 0.6, b1: -hz * 0.4, rings: 9, tip: c3('#c8a070'), rg: 0.3 })); }
    }
  }
  function vent(cx, rx, ry, hz, base, k = 1) { // breathing vent / weak spot: fleshy dome with glowing slits
    const dead = DEAD;
    return ell(cx, 0, rx, ry, hz, [0, 0, 0], { base, sp: 1.3, rg: 0.1, keep: true,
      bump: (bx, by, lx, ly) => -0.03 * hz * sm(0.5, 0.9, Math.cos(ly * 10)) * (1 - sm(0.6, 0.95, Math.abs(lx))),
      mat(bx, by, lx, ly, q, o) {
        const sl = sm(0.55, 0.95, Math.cos(ly * 10)) * (1 - sm(0.55, 0.95, Math.abs(lx))), rim = sm(0.5, 0.95, q), vv = 1 - sm(0.005, 0.03, Math.abs(fb(bx * 9, by * 9, 3) - 0.5));
        let c = lerp3([0.24, 0.42, 0.1], [0.08, 0.13, 0.04], rim); c = lerp3(c, [0.78, 1, 0.5], sl * (dead ? 0.2 : 1)); c = lerp3(c, [0.1, 0.16, 0.05], vv * 0.6);
        if (dead) c = lerp3(mul3(c, 0.35), [0.09, 0.08, 0.04], 0.6);
        setM(o, c, 1.3, 0.08); o.wr = dead ? 0.1 : 0.5; o.wear = 0; o.cav = 0.6; if (!dead) emit(o, GREEN, k * ((1 - rim) * 0.4 + sl * 1.0) * (1 - vv * 0.6));
      } });
  }
  function crescent(cx, rx, ry, hz, ix, irx, iry, col, base) { // charger's pale front shield (outer ellipse minus inner), ridged, chipped
    const s = {}, dead = DEAD;
    return { x: cx, y: 0, rad: Math.max(rx, ry) + 0.02, s,
      h(bx, by) { const lx = (bx - cx) / rx, ly = by / ry, q = lx * lx + ly * ly; if (q >= 1) return -1; const qi = 1.4 + 0 * (((bx - ix) / irx) ** 2 + (by / iry) ** 2);
        s.q = q; s.qi = qi; const ridge = Math.sin(Math.sqrt(q) * 11) * 0.007 * hz, chip = (fb(bx * 7, by * 7, 44) - 0.5) * 0.03 * hz;
        return base + hz * (dead ? 0.85 : 1) * Math.pow(1 - q, 0.4) * sm(1, 1.35, qi) + (ridge + chip) * sm(1, 1.3, qi); },
      m(bx, by, h, o) { let c = lerp3(col, c3('#6e5232'), sm(0.6, 1, s.q) * 0.5); c = lerp3(c, c3('#4a321c'), (1 - sm(1, 1.12, s.qi)) * 0.65);
        const n = fb(bx * 7, by * 7, 44); c = mul3(c, 0.82 + 0.3 * n); const scr = 1 - sm(0.004, 0.02, Math.abs(fb(bx * 4, by * 14, 45) - 0.5)); c = lerp3(c, c3('#5a4028'), scr * 0.4);
        if (dead) c = mul3(c, 0.5); setM(o, c, 0.9, 0.3); o.wear = 1; o.cav = 1; } };
  }
  const spike = (x, y, r, hz, base) => tube([[x + r * 0.6, y], [x - r * 1.6, y]], r * 0.75, r * 0.08, HORN, { b0: base, b1: base + hz, tip: BONE, tipA: 0.3 });

  /* ---------------- the bug models (R = 1, +x = head) ---------------- */
  function bodyModel(type) {
    const P = [], pal = k => DEAD ? charP(PAL[k]) : PAL[k];
    if (type === 'skitter') {
      P.push(band(-0.74, 0.9, 0.5, 0.52, 8, pal('tan'), { base: 0.08, seed: 3, spir: 1 }));
      P.push(vent(-1.5, 0.12, 0.2, 0.12, 0.2, 0.8));
      P.push(band(0.2, 0.32, 0.4, 0.48, 2, pal('tan'), { base: 0.1, seed: 4, keel: 0.05 }));
      head(P, 0.66, 0.3, 0.3, 0.36, { seed: 31, ant: 0.75, mandL: 0.48, mandW: 0.5, eyeR: 0.075, eyeY: 0.17, eyeX: 0.35 });
    } else if (type === 'hunter') {
      P.push(band(-0.78, 0.88, 0.47, 0.5, 8, pal('red'), { base: 0.08, seed: 5, keel: 0.06, spir: 1 }));
      P.push(band(0.16, 0.3, 0.36, 0.46, 2, pal('red'), { base: 0.1, seed: 6, keel: 0.06 }));
      for (let k = 0; k < 5; k++) P.push(spike(-1.32 + k * 0.24, 0, 0.09, 0.2, 0.5 - Math.abs(k - 2) * 0.02));
      head(P, 0.62, 0.34, 0.28, 0.36, { seed: 32, ant: 0.85, mandL: 0.56, mandW: 0.44, eyeR: 0.07, eyeY: 0.15, eyeX: 0.36, col: c3('#3a160a'), coll: c3('#682c14') });
    } else if (type === 'spitter') {
      P.push(sac(-0.95, 0, 0.66, 0.62, 0.72, { base: 0.08, seed: 7 }));
      P.push(band(-0.5, 0.62, 0.58, 0.66, 4, pal('amb'), { base: 0.1, seed: 8, spir: 0.8 }));
      for (const s of [-1, 1]) P.push(sac(-0.72, s * 0.5, 0.38, 0.26, 0.5, { base: 0.1, rot: s * 0.35, seed: 9 }));
      P.push(band(0.3, 0.3, 0.42, 0.55, 2, pal('amb'), { base: 0.1, seed: 10, keel: 0.05 }));
      head(P, 0.78, 0.27, 0.3, 0.42, { seed: 33, gc: YEL, mandL: 0.32, mandW: 0.36, eyeR: 0.065, eyeY: 0.17 });
    } else if (type === 'spewer') {
      P.push(sac(-0.98, 0, 0.66, 0.7, 0.85, { base: 0.06, seed: 11 }));
      for (const s of [-1, 1]) P.push(sac(-0.5, s * 0.58, 0.46, 0.3, 0.55, { base: 0.1, rot: s * 0.25, seed: 12 }));
      P.push(band(-0.3, 0.6, 0.62, 0.72, 4, pal('dark'), { base: 0.1, seed: 13, spir: 0.8 }));
      P.push(band(0.4, 0.3, 0.5, 0.62, 2, pal('dark'), { base: 0.1, seed: 14, keel: 0.05 }));
      head(P, 0.88, 0.3, 0.34, 0.46, { seed: 34, gc: YEL, glow: 1.2, mandL: 0.3, mandW: 0.4, eyeR: 0.065, eyeY: 0.2 });
      for (const s of [-1, 1]) P.push(tube([[0.25, s * 0.5], [0.2, s * 0.72], [0.05, s * 0.82]], 0.07, 0.015, HORN, { base: 0.25, tip: BONE }));
    } else if (type === 'brute' || type === 'charger') {
      const ch = type === 'charger', pl = pal(ch ? 'dark' : 'tan'), hm = pal('helm');
      P.push(band(-0.55, 0.98, ch ? 0.82 : 0.9, 0.78, ch ? 7 : 6, pl, { base: 0.08, seed: ch ? 15 : 16, seam: 0.55, flare: 0.1, spir: 0.7 }));
      P.push(vent(-1.2, 0.26, 0.3, 0.18, 0.58, 1));
      P.push(band(0.42, 0.42, ch ? 0.72 : 0.8, 0.78, 2, pl, { base: 0.12, seed: 17, keel: 0.05, seam: 0.5 }));
      if (!ch) {
        for (let k = 0; k < 5; k++) { const x = -1.05 + k * 0.3, w = 0.9 * Math.pow(1 - Math.pow(Math.abs((x + 0.55) / 0.98), 2.4), 1 / 2.4);
          for (const s of [-1, 1]) P.push(tube([[x, s * w * 0.8], [x - 0.08, s * (w + 0.2)]], 0.065, 0.008, HORN, { b0: 0.42, b1: 0.25, tip: BONE })); }
        for (let k = 0; k < 4; k++) P.push(spike(-0.95 + k * 0.3, 0, 0.085, 0.16, 0.8));
        P.push(band(1.0, 0.36, 0.56, 0.64, 2, hm, { base: 0.1, seed: 33, keel: 0.08, seam: 0.5 }));
        head(P, 1.3, 0.13, 0.22, 0.3, { seed: 35, mandL: 0.26, mandW: 0.3, eyeR: 0.05, eyeY: 0.17, eyeX: 0.1, palps: false });
        for (const s of [-1, 1]) P.push(tube([[0.95, s * 0.36], [1.25, s * 0.52], [1.5, s * 0.3]], 0.12, 0.015, HORN, { b0: 0.35, b1: 0.2, tip: BONE }));
      } else {
        P.push(crescent(0.82, 0.5, 0.92, 0.62, 0.5, 0.28, 0.6, hm.plate, 0.22));
        for (const k of [-0.8, 0.8]) P.push(tube([[1.1, k * 0.9], [1.32, k * 0.98]], 0.065, 0.008, HORN, { b0: 0.5, b1: 0.3, tip: BONE }));
        head(P, 1.36, 0.12, 0.22, 0.3, { seed: 36, mandL: 0.2, mandW: 0.26, eyeR: 0.045, eyeY: 0.15, eyeX: 0.1, palps: false });
        for (const s of [-1, 1]) P.push(tube([[1.18, s * 0.62], [1.44, s * 0.4]], 0.075, 0.012, HORN, { b0: 0.5, b1: 0.3, tip: BONE }));
      }
    } else if (type === 'titan') {
      const pl = pal('dark');
      P.push(band(-0.5, 1.05, 0.74, 0.82, 8, pl, { base: 0.08, seed: 18, seam: 0.5, flare: 0.1, spir: 0.8 }));
      for (const s of [-1, 1]) { P.push(sac(-0.35, s * 0.7, 0.46, 0.24, 0.34, { base: 0.36, rot: s * 0.12, seed: 19, gc: AMBER, col0: c3('#3a2006'), col1: c3('#9a5e16') }));
        P.push(sac(-1.05, s * 0.5, 0.3, 0.2, 0.3, { base: 0.36, rot: -s * 0.5, seed: 20, gc: AMBER, col0: c3('#3a2006'), col1: c3('#9a5e16') })); }
      for (let k = 0; k < 6; k++) P.push(spike(-1.25 + k * 0.28, 0, 0.09, 0.2, 0.88));
      P.push(band(0.55, 0.4, 0.62, 0.8, 3, pl, { base: 0.1, seed: 21, keel: 0.05 }));
      P.push(band(1.08, 0.36, 0.52, 0.66, 2, pal('helm'), { base: 0.12, seed: 37, keel: 0.08, seam: 0.5 }));
      head(P, 1.4, 0.13, 0.25, 0.32, { seed: 38, gc: AMBER, glow: 1.2, mandL: 0.24, mandW: 0.3, eyeR: 0.045, eyeY: 0.2, eyeX: 0.05, palps: false });
      for (const s of [-1, 1]) { P.push(tube([[0.9, s * 0.42], [1.2, s * 0.62], [1.5, s * 0.5]], 0.1, 0.015, HORN, { b0: 0.62, b1: 0.3, tip: BONE })); P.push(tube([[0.42, s * 0.6], [0.48, s * 0.9]], 0.08, 0.01, HORN, { b0: 0.55, b1: 0.3, tip: BONE })); }
    } else if (type === 'flyer') { // wings are separate sprites (animated)
      P.push(band(-0.92, 0.82, 0.28, 0.3, 8, pal('red'), { base: 0.18, seed: 22, keel: 0.05 }));
      P.push(tube([[-1.6, 0], [-1.95, 0]], 0.08, 0.01, HORN, { base: 0.2, tip: BONE }));
      P.push(band(0.08, 0.32, 0.34, 0.4, 2, pal('red'), { base: 0.2, seed: 23, keel: 0.06 }));
      for (const s of [-1, 1]) P.push(ell(0.12, s * 0.2, 0.12, 0.09, 0.12, c3('#5a2a14'), { base: 0.42, sp: 1, rg: 0.2 })); // wing roots
      head(P, 0.58, 0.26, 0.3, 0.3, { seed: 39, base: 0.18, mandL: 0.28, mandW: 0.28, eyeR: 0.11, eyeY: 0.17, eyeX: 0.35, eyeGlow: 1.4, glow: 0.7, col: c3('#3a160a'), coll: c3('#682c14') });
    } else if (type === 'burrower') {
      P.push(band(-0.5, 1.0, 0.78, 0.62, 9, pal('grub'), { base: 0.06, seed: 24, spec: 0.55, keel: 0.0, seam: 0.7, spir: 0.6 }));
      P.push(ell(0.62, 0, 0.36, 0.68, 0.55, c3('#b89868'), { base: 0.1, sp: 0.8, rg: 0.35, wear: 1,
        bump: (bx, by, lx, ly, q) => 0.03 * Math.sin(lx * 10) * (1 - q) + 0.01 * (fb(bx * 12, by * 12, 26) - 0.5),
        mat: (bx, by, lx, ly, q, o, dd) => { let c = lerp3(c3('#c4a678'), c3('#5e4026'), sm(0.4, 1, q)); c = mul3(c, 0.85 + 0.3 * fb(bx * 8, by * 8, 25)); if (dd) c = mul3(c, 0.5); setM(o, c, 0.8, 0.35); } }));
      for (const s of [-1, 1]) { P.push(tube([[0.7, s * 0.55], [1.15, s * 0.72], [1.42, s * 0.45], [1.38, s * 0.22]], 0.17, 0.02, c3('#b49464'), { b0: 0.3, b1: 0.12, flat: 0.7, tip: c3('#4a3420'), serr: s, serrN: 5 }));
        P.push(ell(0.78, s * 0.3, 0.05, 0.04, 0.04, [0.05, 0.04, 0.03], { base: 0.55, sp: 1.5, rg: 0.06 })); }
    }
    return P;
  }
  /* corpse extras: legs curled over the belly, ichor pool underneath */
  const HIPS = { skitter: [1.75, 0.3], hunter: [2.15, 0.3], spitter: [1.55, 0.3], spewer: [1.5, 0.3], brute: [1.3, 0.3], charger: [1.28, 0.3], titan: [1.25, 0.3], flyer: [1.1, 0.3], burrower: [1.35, 0.3] };
  const LEGPAL = { skitter: 'tan', hunter: 'red', spitter: 'amb', spewer: 'dark', brute: 'tan', charger: 'dark', titan: 'dark', flyer: 'red', burrower: 'grub' };
  const LEGW = { skitter: 0.13, hunter: 0.13, spitter: 0.11, spewer: 0.1, brute: 0.11, charger: 0.11, titan: 0.08, flyer: 0.1, burrower: 0.12 };
  function corpseModel(type) {
    DEAD = true; const P = bodyModel(type); const lp = charP(PAL[LEGPAL[type]]).leg, sp = HIPS[type][0], w = LEGW[type];
    for (let i = 0; i < 6; i++) { const k = (i >> 1) - 1, sd = i & 1 ? 1 : -1, hx = k * 0.3, hy = sd * 0.26, j = hash2(i, type.length, 5) - 0.5;
      const kx = hx + 0.1 + k * 0.25 + j * 0.1, ky = hy + sd * (0.3 + sp * 0.36), fx = kx + 0.12 - k * 0.1 + j * 0.15, fy = ky - sd * (0.16 + sp * 0.12);
      P.push(tube([[hx, hy], [kx, ky], [fx, fy]], w * 0.85, w * 0.4, lp[1], { base: 0.3, b0: 0.1, b1: 0.35, root: lp[0], tip: lp[2], tipA: 0.5, rings: 4 })); }
    const seed = type.length * 7;
    P.push({ x: -0.2, y: 0, rad: 1.75, h(bx, by) { const r = Math.hypot((bx + 0.2) / 1.25, by / 0.95), n = fb5(bx * 1.6, by * 1.6, seed); if (r > 0.95 + (n - 0.5) * 0.9) return -1; return 0.008 + 0.01 * n; },
      m(bx, by, h, o) { const r = Math.hypot((bx + 0.2) / 1.25, by / 0.95); let c = lerp3(c3('#a8701a'), c3('#3a2408'), sm(0.2, 1.1, r)); c = mul3(c, 0.8 + 0.3 * fb(bx * 6, by * 6, 3));
        setM(o, c, 1.4, 0.06); o.a = 0.85 * (1 - sm(0.85, 1.15, r) * 0.5); o.wr = 0.3; o.wear = 0; o.cav = 0; } });
    DEAD = false; return P;
  }
  /* leg segments, length 1 along +x centred (x -0.5..0.5); seg 0 femur, 1 tibia */
  function legModel(pk, seg) {
    const lp = PAL[pk].leg, P = [];
    if (seg === 0) {
      P.push(tube([[-0.5, 0], [0.42, 0]], 0.09, 0.065, lp[1], { root: lp[0], tip: lp[1], rings: 3, sp: 1.1, rg: 0.22 }));
      P.push(ell(0.42, 0, 0.1, 0.085, 0.085, lp[2], { sp: 1.2, rg: 0.15, wear: 0.9, mat: (bx, by, lx, ly, q, o) => { setM(o, lerp3(lp[2], lp[0], 1 - q), 1.2, 0.15); } })); // knee knob
      for (const t of [-0.15, 0.15]) P.push(tube([[t, -0.06], [t + 0.1, -0.13]], 0.022, 0.004, lp[2], { base: 0.04, tip: BONE }));
    } else {
      P.push(tube([[-0.5, 0], [0.3, 0], [0.47, 0.03]], 0.07, 0.022, lp[1], { root: lp[0], tip: lp[2], tipA: 0.55, rings: 4, sp: 1.1, rg: 0.2 }));
      P.push(tube([[0.44, 0.03], [0.53, -0.02]], 0.02, 0.004, lp[2], { base: 0.01 })); // claw
      for (const t of [-0.3, -0.05, 0.2]) P.push(tube([[t, 0.05], [t + 0.08, 0.1]], 0.016, 0.003, lp[2], { base: 0.03, tip: BONE }));
    }
    return P;
  }
  function shieldModel() { // a curved bony plate in front of the bug, at radius 1.4, ±1 rad
    const s = {};
    return [{ x: 1.2, y: 0, rad: 1.0, s,
      h(bx, by) { const r = Math.hypot(bx, by), a = Math.atan2(by, bx); if (Math.abs(a) > 1.05) return -1; const ea = 1 - sm(0.86, 1.05, Math.abs(a)), dr = (r - 1.4) / 0.2; if (Math.abs(dr) >= ea) return -1;
        s.a = a; s.dr = dr; s.ea = ea; const ridge = Math.cos(a * 9) * 0.02; return 0.35 + 0.35 * Math.sqrt(1 - (dr / ea) ** 2) + ridge * (1 - Math.abs(dr)) + 0.01 * (fb(bx * 20, by * 20, 81) - 0.5); },
      m(bx, by, h, o) { let c = lerp3(c3('#c4ccd4'), c3('#7c8894'), sm(0.3, 1, Math.abs(s.dr / s.ea))); c = lerp3(c, c3('#e8eef2'), sm(0.4, 0.9, Math.cos(s.a * 9)) * 0.25 * (1 - Math.abs(s.dr)));
        const scr = 1 - sm(0.004, 0.02, Math.abs(fb(bx * 5, by * 16, 82) - 0.5)); c = lerp3(c, c3('#4e5660'), scr * 0.35); c = mul3(c, 0.88 + 0.2 * fb(bx * 9, by * 9, 83));
        setM(o, c, 1.1, 0.2); o.wear = 1; o.cav = 1; } }];
  }
  const BIO = { hive: [0.53, 0.305, 0.19], ash: [0.235, 0.215, 0.205], frost: [0.62, 0.66, 0.72] };
  function moundModel(bio) { // heaped dirt over a tunnelling Undertone, longer along +x; cracks glow (mask) when it swells
    const B = BIO[bio], s = {};
    return [{ x: 0, y: 0, rad: 1.6, s,
      h(bx, by) { const q = (bx / 1.3) ** 2 + (by / 0.98) ** 2, n = fb5(bx * 1.5, by * 1.5, 91); if (q > 1.05 + (n - 0.5) * 0.5) return -1;
        const v = voro(bx * 4.2, by * 4.2, 92), clod = 0.06 * sm(0, 0.35, v[1] - v[0]) * (0.6 + 0.4 * v[2]);
        const cr = voro(bx * 2.2 + 1, by * 2.2, 93), crk = 1 - sm(0.02, 0.08, cr[1] - cr[0]); s.crk = crk * (1 - sm(0.45, 0.85, q)); s.q = q; s.v = v;
        return Math.max(0.005, 0.55 * Math.pow(Math.max(0, 1 - q), 0.75)) + clod * (1 - q * 0.6) - 0.08 * s.crk + 0.02 * (n - 0.5); },
      m(bx, by, h, o) { let c = mul3(B, 0.75 + 0.4 * s.v[2]); c = lerp3(c, mul3(B, 0.45), sm(0.6, 1.05, s.q)); c = mul3(c, 0.85 + 0.3 * fb(bx * 14, by * 14, 94));
        if (bio === 'frost') c = lerp3(c, [0.88, 0.92, 0.98], sm(0.55, 0.75, fb(bx * 3, by * 3, 95)) * (1 - s.q) * 0.6);
        c = lerp3(c, [0.08, 0.05, 0.03], s.crk * 0.85); setM(o, c, 0.25, 0.7); o.wear = 0.5; o.cav = 1; o.a = 1 - sm(0.85, 1.1, s.q) * 0.4; if (s.crk > 0.2) emit(o, [1, 0.55, 0.15], s.crk); } }];
  }
  function wingModel(hind) { // a membrane wing, root at (0,0), span along +y to 1, chord toward +x (trailing edge)
    const sd = hind ? 61 : 51;
    return [{ x: 0.15, y: 0.5, rad: 0.75,
      h(bx, by) { const u = by; if (u <= 0 || u >= 1) return -1; const lead = -0.04 - 0.02 * Math.sin(u * Math.PI), trail = (hind ? 0.42 : 0.34) * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.7)), 0.8) * (1 - 0.2 * u) + 0.02;
        if (bx < lead || bx > trail) return -1; return 0.02; },
      m(bx, by, h, o) { const u = by, lead = -0.04 - 0.02 * Math.sin(u * Math.PI), trail = (hind ? 0.42 : 0.34) * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.7)), 0.8) * (1 - 0.2 * u) + 0.02, c = (bx - lead) / (trail - lead);
        const vr = voro(bx * 14, by * 9, sd), cell = 1 - sm(0.02, 0.07, vr[1] - vr[0]);
        let vein = Math.max(1 - sm(0, 0.1, c) , 1 - sm(0.01, 0.035, Math.abs(c - 0.32 - 0.05 * u)), 1 - sm(0.01, 0.03, Math.abs(c - 0.62 + 0.1 * u)) * 0.8, cell * 0.75, 1 - sm(0, 0.06, 1 - c) * 0.9, 1 - sm(0, 0.08, u) );
        const irid = 0.5 + 0.5 * Math.sin(u * 9 + c * 4);
        let col = lerp3(c3('#d0c4a0'), c3('#9ab8c4'), irid * 0.55); col = lerp3(col, c3('#3a1e0c'), vein * 0.9);
        setM(o, col, 1.2, 0.1); o.a = mix(0.16, 0.85, vein) * (1 - sm(0.97, 1, u) * 0.3); o.wr = 0.6; o.wear = 0; o.cav = 0; } }];
  }
  function bileModel(kind, v) { // 0 puddle, 1 splat, 2 glob
    const sd = 200 + v * 13 + kind * 101, s = {};
    if (kind === 2) return [{ x: 0, y: 0, rad: 0.6, s, h(bx, by) { const r = Math.hypot(bx, by) / (0.42 + 0.06 * (fb(Math.atan2(by, bx) * 1.2 + 5, v, sd) - 0.5)); if (r >= 1) return -1; s.r = r; return 0.4 * Math.sqrt(1 - r * r); },
      m(bx, by, h, o) { let c = lerp3(c3('#ffcc50'), c3('#a04a06'), sm(0.2, 1, s.r)); setM(o, c, 1.6, 0.05); o.wr = 0.8; o.wear = 0; o.cav = 0; emit(o, [1, 0.6, 0.15], 0.25 * (1 - s.r)); } }];
    return [{ x: 0, y: 0, rad: 1, s,
      h(bx, by) { const a = Math.atan2(by, bx), r0 = Math.hypot(bx, by), n = fb5(bx * 2.2, by * 2.2, sd);
        let R = kind ? 0.42 + 0.22 * Math.pow(vn(a * 2.5 + 10, 0, sd + 1), 3) * 1.6 : 0.78 + (n - 0.5) * 0.55; // splats: spiky lobes
        let d = r0 / R;
        if (kind) { for (let i = 0; i < 9; i++) { const da = hash2(i, v, sd) * TAU, dd = 0.55 + hash2(i, v, sd + 1) * 0.38, dr = 0.025 + hash2(i, v, sd + 2) * 0.05; const q = Math.hypot(bx - Math.cos(da) * dd, by - Math.sin(da) * dd) / dr; if (q < 1 && q < d) d = q; } }
        if (d >= 1) return -1; s.d = d; const bub = voro(bx * 9, by * 9, sd + 4); s.bub = !kind && bub[2] > 0.93 ? 1 - sm(0.12, 0.3, bub[0]) : 0;
        return (kind ? 0.03 : 0.06) * Math.pow(1 - d * d, 0.5) + 0.03 * s.bub; },
      m(bx, by, h, o) { const d = s.d; let c = kind ? lerp3(c3('#9a6216'), c3('#3a1e04'), sm(0.3, 1, d)) : lerp3(c3('#a8701a'), c3('#3e2004'), sm(0.45, 1, d));
        c = lerp3(c, c3('#d8a040'), (1 - d) * 0.3 * fb(bx * 5, by * 5, sd + 7)); c = mul3(c, 0.85 + 0.25 * fb(bx * 12, by * 12, sd + 8));
        setM(o, c, 1.5, 0.05); o.wr = 0.6; o.wear = 0; o.cav = 0.2; o.a = (kind ? 0.75 : 0.8) * (0.7 + 0.3 * sm(0.3, 0.9, d)) * (1 - sm(0.85, 1, d) * 0.4); } }];
  }

  /* ---------------- renderer ---------------- */
  let BUF = null;
  function bufs(N) { if (BUF && BUF.N === N) return BUF; const n = N * N; BUF = { N, H: new Float32Array(n), A: new Float32Array(n * 3), AL: new Float32Array(n), SP: new Float32Array(n), RG: new Float32Array(n), WR: new Float32Array(n), WE: new Float32Array(n), CV: new Float32Array(n), E: new Float32Array(n * 3), O: new Float32Array(n * 4) }; return BUF; }
  const o = {};
  function render(job) {
    let parts, world = job.world, ang = job.ang, rot = true;
    if (job.kind === 'body') parts = bodyModel(job.type);
    else if (job.kind === 'corpse') parts = corpseModel(job.type);
    else if (job.kind === 'leg') parts = legModel(job.pal, job.seg);
    else if (job.kind === 'shield') parts = shieldModel();
    else if (job.kind === 'mound') parts = moundModel(job.bio);
    else if (job.kind === 'wing') { parts = wingModel(job.hind); rot = false; }
    else if (job.kind === 'bile') { parts = bileModel(job.bk, job.v); rot = false; }
    const cell = job.cell, SS = job.ss || 2, N = cell * SS, ppr = N / world, B = bufs(N), { H, A, AL, SP, RG, WR, WE, CV, E, O } = B;
    H.fill(0); AL.fill(0); E.fill(0);
    const ca = Math.cos(ang), sa = Math.sin(ang), half = N / 2, ox = job.ox || 0, oy = job.oy || 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const sx = (x + 0.5 - half) / ppr + ox, sy = (y + 0.5 - half) / ppr + oy;
      const bx = rot ? sx * ca + sy * sa : sx, by = rot ? -sx * sa + sy * ca : sy; let best = -1, bp = null;
      for (const p of parts) { const dx = bx - p.x, dy = by - p.y; if (dx * dx + dy * dy > p.rad * p.rad) continue; const h = p.h(bx, by); if (h > best) { best = h; bp = p; } }
      if (!bp) continue;
      o.a = 1; o.wr = 0; o.er = o.eg = o.eb = 0; o.wear = 0; o.cav = 1; bp.h(bx, by); bp.m(bx, by, best, o);
      const i = y * N + x; H[i] = best; AL[i] = o.a; A[i * 3] = o.r; A[i * 3 + 1] = o.g; A[i * 3 + 2] = o.b; SP[i] = o.sp; RG[i] = o.rg; WR[i] = o.wr; WE[i] = o.wear; CV[i] = o.cav; E[i * 3] = o.er; E[i * 3 + 1] = o.eg; E[i * 3 + 2] = o.eb;
    }
    /* coarse AO + soft shadow */
    const q = Math.max(1, Math.round(N / 320)), M = Math.ceil(N / q), HC = new Float32Array(M * M), AO = new Float32Array(M * M), SH = new Float32Array(M * M), pc = q / ppr;
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { let s = 0, n = 0; for (let v = 0; v < q; v++) for (let u = 0; u < q; u++) { const X = x * q + u, Y = y * q + v; if (X < N && Y < N) { s += H[Y * N + X]; n++; } } HC[y * M + x] = s / n; }
    const hc = (x, y) => { x = Math.round(x); y = Math.round(y); return (x < 0 || y < 0 || x >= M || y >= M) ? 0 : HC[y * M + x]; };
    const lxy = Math.hypot(LT[0], LT[1]), stx = LT[0] / lxy, sty = LT[1] / lxy, rise = LT[2] / lxy, aoR = [0.03, 0.07, 0.14, 0.28, 0.5];
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
      const h0 = HC[y * M + x]; let occ = 0;
      for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.2, dx = Math.cos(a), dy = Math.sin(a); let mx = 0;
        for (const r of aoR) { const rp = r / pc; const sl = (hc(x + dx * rp, y + dy * rp) - h0) / r; if (sl > mx) mx = sl; }
        occ += mx / Math.sqrt(1 + mx * mx); }
      AO[y * M + x] = clamp(1 - occ / 8 * 1.15, 0.15, 1);
      let sh = 1; for (let k = 1; k <= 30; k++) { const d = 0.012 * Math.pow(k, 1.45); if (d > 1.4) break; const over = hc(x + stx * d / pc, y + sty * d / pc) - (h0 + rise * d); if (over > 0) { sh = Math.min(sh, 1 - clamp(over / (0.015 + d * 0.22), 0, 1)); if (sh <= 0) break; } }
      SH[y * M + x] = sh;
    }
    const bil = (G, x, y) => { x = x / q - 0.5; y = y / q - 0.5; const x0 = clamp(Math.floor(x), 0, M - 1), y0 = clamp(Math.floor(y), 0, M - 1), x1 = Math.min(M - 1, x0 + 1), y1 = Math.min(M - 1, y0 + 1), fx = clamp(x - x0, 0, 1), fy = clamp(y - y0, 0, 1);
      return mix(mix(G[y0 * M + x0], G[y0 * M + x1], fx), mix(G[y1 * M + x0], G[y1 * M + x1], fx), fy); };
    /* shade */
    const px = 1 / ppr, g = (x, y) => (x < 0 || y < 0 || x >= N || y >= N) ? 0 : H[y * N + x];
    const r1 = Math.max(1, Math.round(0.012 * ppr)), r2 = Math.max(2, Math.round(0.045 * ppr));
    const SKY = [0.78, 0.86, 1.0], BNC = [1.0, 0.72, 0.48];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x; if (AL[i] <= 0) { O[i * 4 + 3] = 0; continue; } const h = H[i];
      const dx = (g(x + 1, y) - g(x - 1, y)) / (2 * px), dy = (g(x, y + 1) - g(x, y - 1)) / (2 * px), nl = Math.hypot(dx, dy, 1), nx = -dx / nl, ny = -dy / nl, nz = 1 / nl;
      const c1 = (h - (g(x + r1, y) + g(x - r1, y) + g(x, y + r1) + g(x, y - r1)) / 4) / (r1 * px), c2 = (h - (g(x + r2, y) + g(x - r2, y) + g(x, y + r2) + g(x, y - r2)) / 4) / (r2 * px);
      const wear = sm(0.25, 0.9, c1 + c2 * 0.5) * WE[i] * 0.8, cav = sm(0.06, 0.5, -(c2 + c1 * 0.4)) * CV[i];
      const ao = bil(AO, x, y) * (1 - cav * 0.35), sh = bil(SH, x, y);
      let ar = A[i * 3], ag = A[i * 3 + 1], ab = A[i * 3 + 2];
      ar = mix(ar, Math.min(1, ar * 1.2 + 0.1), wear); ag = mix(ag, Math.min(1, ag * 1.18 + 0.08), wear); ab = mix(ab, Math.min(1, ab * 1.15 + 0.05), wear); // worn pale edges
      ar = mix(ar, ar * 0.45 + 0.03, cav); ag = mix(ag, ag * 0.45 + 0.025, cav); ab = mix(ab, ab * 0.42 + 0.015, cav); // grime in the creases
      const ndl = nx * LT[0] + ny * LT[1] + nz * LT[2], wr = WR[i], diff = Math.max(0, (ndl + wr * 0.6) / (1 + wr * 0.6)) * sh;
      const ndh = Math.max(0, nx * HV[0] + ny * HV[1] + nz * HV[2]), rg = Math.max(0.04, RG[i] * (1 - wear * 0.3)), a2 = rg * rg * rg * rg, dd = ndh * ndh * (a2 - 1) + 1;
      const D = a2 / (Math.PI * dd * dd), sp = SP[i], cc = 0.0016, dc = ndh * ndh * (cc - 1) + 1, Dc = cc / (Math.PI * dc * dc);
      const spec = (job.kind === 'corpse' ? 0.45 : 1) * sp * sh * Math.min(4, D * 0.09 + Dc * 0.0035 * (1 - rg)) * Math.max(0, ndl) * (0.5 + 0.5 * ao);
      const fres = Math.pow(1 - nz, 3), back = Math.max(0, -(nx * LT[0] + ny * LT[1]) / Math.max(1e-4, Math.hypot(nx, ny)));
      const amb = (0.12 + 0.16 * (nz * 0.5 + 0.5)) * ao, bnc = (1 - nz) * 0.12 * ao, key = diff * 1.32;
      const tr = wr * (0.3 + 0.25 * sh) * ao; const rim = fres * (0.18 + 0.25 * back) * sp * ao;
      const al = [ar, ag, ab];
      for (let c = 0; c < 3; c++) O[i * 4 + c] = al[c] * (amb * SKY[c] + key + tr * [1.05, 0.85, 0.5][c] + bnc * BNC[c]) + spec * [1, 0.97, 0.9][c] + rim * SKY[c] + E[i * 3 + c];
      O[i * 4 + 3] = AL[i];
    }
    /* downsample */
    const tone = v => { v = Math.max(0, v); const t = v < 0.78 ? v : 0.78 + (1 - Math.exp(-(v - 0.78) * 2.4)) * 0.22; return Math.min(1, t) * 255; };
    const rgba = new Uint8ClampedArray(cell * cell * 4), kk = 1 / (SS * SS);
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) { let r = 0, gg = 0, b = 0, a = 0;
      for (let v = 0; v < SS; v++) for (let u = 0; u < SS; u++) { const j = (y * SS + v) * N + x * SS + u, al = O[j * 4 + 3]; if (al <= 0) continue; r += tone(O[j * 4]) * al; gg += tone(O[j * 4 + 1]) * al; b += tone(O[j * 4 + 2]) * al; a += al; }
      const qq = (y * cell + x) * 4; if (a > 0) { rgba[qq] = r / a; rgba[qq + 1] = gg / a; rgba[qq + 2] = b / a; } rgba[qq + 3] = a * kk * 255; }
    let glow = null;
    if (job.glow) { const gc = job.glow, f = N / gc; glow = new Uint8ClampedArray(gc * gc * 4); let any = 0;
      for (let y = 0; y < gc; y++) for (let x = 0; x < gc; x++) { let e = 0, n = 0; for (let v = 0; v < f; v++) for (let u = 0; u < f; u++) { const j = (Math.floor(y * f + v)) * N + Math.floor(x * f + u); e += (E[j * 3] * 0.3 + E[j * 3 + 1] * 0.6 + E[j * 3 + 2] * 0.1) * AL[j]; n++; }
        const ev = Math.min(255, e / n * 1.6 * 255), qq = (y * gc + x) * 4; glow[qq] = glow[qq + 1] = glow[qq + 2] = ev; glow[qq + 3] = 255; if (ev > 6) any = 1; }
      if (!any) glow = null; }
    return { rgba, glow };
  }
  return render;
}

(() => {
let __pool = null;
function pool(n) {
  if (__pool) return __pool;
  const src = 'const render = (' + CORE.toString() + ')(); self.onmessage = e => { const r = render(e.data); const t = [r.rgba.buffer]; if (r.glow) t.push(r.glow.buffer); self.postMessage(r, t); };';
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), ws = [];
  for (let i = 0; i < n; i++) ws.push(new Worker(url));
  __pool = { run(jobs) { return new Promise(res => { const out = new Array(jobs.length); let next = 0, done = 0; if (!jobs.length) res(out);
    const feed = w => { if (next >= jobs.length) return; const id = next++; w.onmessage = e => { out[id] = e.data; done++; if (done === jobs.length) res(out); else feed(w); }; w.postMessage(jobs[id]); };
    for (const w of ws) feed(w); }); } };
  return __pool;
}
const TAU = Math.PI * 2;
/* body cells: world = span of the cell in R units (runtime draws world * R * 1.3); per = cells per file (titan splits in two) */
const TYPES = {
  skitter: { cell: 288, world: 3.4 }, hunter: { cell: 240, world: 3.4 }, flyer: { cell: 288, world: 4.0 },
  spitter: { cell: 384, world: 3.4 }, burrower: { cell: 448, world: 3.4, noglow: 1 }, spewer: { cell: 544, world: 3.4 },
  brute: { cell: 704, world: 3.4 }, charger: { cell: 768, world: 3.4 }, titan: { cell: 1536, world: 3.4, per: 16, cols: 4 },
};
const LEGPALS = ['tan', 'red', 'amb', 'dark', 'grub'], LEG = { cell: 192, world: 1.2 }, SHIELD = { cell: 192, world: 3.6 }, MOUND = { cell: 256, world: 3.0 }, BILE = { cell: 256 };
function sheet(cells, cell, cols, rows) { const cv = canvas(cols * cell, rows * cell), g = cv.getContext('2d');
  cells.forEach((r, i) => { if (r) g.putImageData(new ImageData(r, cell, cell), (i % cols) * cell, Math.floor(i / cols) * cell); }); return cv; }
window.bake = async (opts = {}) => {
  const P = pool(+(opts.w || 3)), out = [], man = { note: 'see tools/bake/bugs.js', angles: 32, types: {}, corpse: { angles: 16, cols: 4 }, legs: Object.assign({ pals: LEGPALS, cols: 8 }, LEG), shield: SHIELD, mound: Object.assign({ angles: 16, cols: 4, glowCell: 128 }, MOUND), bile: { cell: 256, cols: 4 } };
  const only = (opts.only || 'skitter,hunter,flyer,spitter,burrower,spewer,brute,charger,titan,legs,corpses,extra').split(','), q = +(opts.q || 0.88), step = +(opts.step || 1), pv = {}, t0 = performance.now();
  const lg = (s) => console.log(s, ((performance.now() - t0) / 1000).toFixed(1) + ' s');
  for (const t of Object.keys(TYPES)) { if (!only.includes(t)) continue; const T = TYPES[t], per = T.per || 32, cols = T.cols || 8, gcell = T.cell / 4;
    const jobs = []; for (let i = 0; i < 32; i += step) jobs.push({ kind: 'body', type: t, ang: i / 32 * TAU, cell: T.cell, world: T.world, glow: T.noglow ? 0 : gcell, idx: i });
    const res = await P.run(jobs), cells = new Array(32), gl = new Array(32); jobs.forEach((j, n) => { cells[j.idx] = res[n].rgba; gl[j.idx] = res[n].glow; });
    const files = 32 / per; for (let f = 0; f < files; f++) { const cv = sheet(cells.slice(f * per, f * per + per), T.cell, cols, per / cols); out.push({ file: 'bug-' + t + (files > 1 ? '-' + f : '') + '.webp', url: webp(cv, q) }); if (!f) pv[t] = cv; }
    const hasGlow = gl.some(Boolean); if (hasGlow) out.push({ file: 'bugglow-' + t + '.webp', url: webp(sheet(gl, gcell, 8, 4), 0.85) });
    man.types[t] = { cell: T.cell, world: T.world, per, cols, files, glow: hasGlow ? gcell : 0 }; lg(t); }
  if (only.includes('corpses')) for (const t of Object.keys(TYPES)) { if (opts.ctypes && !opts.ctypes.split(',').includes(t)) continue; const T = TYPES[t], cell = Math.round(T.cell * 0.75 / 8) * 8;
    const jobs = []; for (let i = 0; i < 16; i++) jobs.push({ kind: 'corpse', type: t, ang: i / 16 * TAU, cell, world: T.world });
    const res = await P.run(jobs), cv = sheet(res.map(r => r.rgba), cell, 4, 4); out.push({ file: 'bugdead-' + t + '.webp', url: webp(cv, q) }); pv['dead-' + t] = cv; man.types[t] = Object.assign(man.types[t] || {}, { dead: cell }); lg('corpse ' + t); }
  if (only.includes('legs')) for (const pk of LEGPALS) { const jobs = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i < 32; i++) jobs.push({ kind: 'leg', pal: pk, seg: s, ang: i / 32 * TAU, cell: LEG.cell, world: LEG.world });
    const res = await P.run(jobs), cv = sheet(res.map(r => r.rgba), LEG.cell, 8, 8); out.push({ file: 'buglegs-' + pk + '.webp', url: webp(cv, q) }); pv['legs-' + pk] = cv; lg('legs ' + pk); }
  if (only.includes('extra')) {
    { const jobs = []; for (let i = 0; i < 32; i++) jobs.push({ kind: 'shield', ang: i / 32 * TAU, cell: SHIELD.cell, world: SHIELD.world });
      const res = await P.run(jobs), cv = sheet(res.map(r => r.rgba), SHIELD.cell, 8, 4); out.push({ file: 'bugshield.webp', url: webp(cv, q) }); pv.shield = cv; }
    for (const bio of ['hive', 'ash', 'frost']) { const jobs = []; for (let i = 0; i < 16; i++) jobs.push({ kind: 'mound', bio, ang: i / 16 * TAU, cell: MOUND.cell, world: MOUND.world, glow: bio === 'hive' ? 128 : 0 });
      const res = await P.run(jobs), cv = sheet(res.map(r => r.rgba), MOUND.cell, 4, 4); out.push({ file: 'mound-' + bio + '.webp', url: webp(cv, q) }); pv['mound-' + bio] = cv;
      if (bio === 'hive') out.push({ file: 'moundglow.webp', url: webp(sheet(res.map(r => r.glow), 128, 4, 4), 0.85) }); }
    { const jobs = [{ kind: 'wing', hind: 0, ang: 0, cell: 256, world: 1.1, ox: 0.18, oy: 0.5 }, { kind: 'wing', hind: 1, ang: 0, cell: 256, world: 1.1, ox: 0.2, oy: 0.5 }];
      const res = await P.run(jobs), cv = sheet(res.map(r => r.rgba), 256, 2, 1); out.push({ file: 'bugwings.webp', url: webp(cv, q) }); pv.wings = cv;
      man.wings = { cell: 256, world: 1.1, root: [0.5 - 0.18 / 1.1, 0.5 - 0.5 / 1.1], note: 'root (0,0) at fraction root of the cell; span +y (0..1 model units), chord +x' }; }
    { const jobs = []; for (let v = 0; v < 4; v++) jobs.push({ kind: 'bile', bk: 0, v, ang: 0, cell: 256, world: 2.0 }); for (let v = 0; v < 4; v++) jobs.push({ kind: 'bile', bk: 1, v, ang: 0, cell: 256, world: 2.0 }); for (let v = 0; v < 2; v++) jobs.push({ kind: 'bile', bk: 2, v, ang: 0, cell: 256, world: 1.0 });
      const res = await P.run(jobs), cv = sheet(res.map(r => r.rgba), 256, 4, 3); out.push({ file: 'bile.webp', url: webp(cv, q) }); pv.bile = cv; }
    lg('extra');
  }
  if (opts.manifest !== '0' && !opts.only) out.push({ file: 'bugs.json', json: man });
  if (opts.preview === '1') { // contact sheet: zoomed cells + game-size rows on a ground colour
    const keys = Object.keys(pv), W = 2000; let Hh = 20; const lay = []; for (const k of keys) { const h = Math.min(360, pv[k].height / (k.startsWith('legs') ? 4 : k === 'wings' || k === 'bile' ? 1 : 2)) + 20; lay.push([k, Hh, h]); Hh += h; }
    const cv = canvas(W, Hh), g = cv.getContext('2d'); g.fillStyle = '#6e4129'; g.fillRect(0, 0, W, Hh);
    for (let i = 0; i < 20000; i++) { g.fillStyle = `rgba(${i % 2 ? '40,20,10' : '160,110,70'},.22)`; g.fillRect((i * 397) % W, (i * 733) % Hh, 2 + i % 3, 2); }
    for (const [k, y0, h] of lay) { const s = pv[k]; g.fillStyle = '#fff'; g.font = '16px sans-serif'; g.fillText(k, 6, y0 + 16);
      const sc = Math.min(1, (h - 20) / s.height * (k.startsWith('legs') ? 4 : k === 'wings' || k === 'bile' ? 1 : 2)); g.drawImage(s, 0, 0, s.width, s.height / (k === 'wings' || k === 'bile' ? 1 : 2), 80, y0 + 18, s.width * sc, s.height / (k === 'wings' || k === 'bile' ? 1 : 2) * sc); }
    out.push({ file: '_preview-bugs.png', url: cv.toDataURL('image/png') });
  }
  return out;
};
})();
