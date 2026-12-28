/* The lie of the land on the ash planets (2, 5, 8, 11) in the 2.5D view: what covers the ground over 500 to 1500 units, and the few units of
   height that go with it. The ash kit (end of 07o-terrain25) calls ash25Region and ash25Field and paints the same shapes in its shader.
   Looks only: nothing here changes a rule, and the ground stays level round everything you use, near lava and in front of objectives.

     flow    black glassy lava that once ran down from the cracks and pools: tongues 3 to 6 units thick, folded like rope
     dunes   pale ash blown into dunes with a sharp crest; the wind comes from the west, so the steep side faces east, away from the sun
     paves   basalt that cooled into six-sided slabs, some of them sunk or gone
     cinder  dark red scoria
     (rest)  volcanic grit and broken slabs, as before

   ash25Region(w) -> { cell, nx, ny, layers }: layer 0 = flow, dunes, paves, cinder (0..255, at most one near full);
     layer 1 = nearness of lava (160 units), free (0 = must stay level), where sulphur settles, spare. Own random numbers, cached in w.ash25.
   Every formula marked (=GLSL) is written a second time in the kit's shader: change both. */
const ASH25 = { CELL: 12, WIND: [Math.cos(0.25), Math.sin(0.25)], DUNE: 96, DUNE_H: 6.5, FLOW_H: 2.6, STEP_H: 1.7 }; // the wind is frost's and GK_WIND's
function ash25Region(w) {
  if (w.ash25) return w.ash25;
  const C = ASH25.CELL, nx = Math.ceil(w.W / C) + 1, ny = Math.ceil(w.H / C) + 1, A = new Uint8Array(nx * ny * 4), B = new Uint8Array(nx * ny * 4), rnd = mulberry32((w.level * 6131) ^ 0xa5425);
  const run = rnd() * TAU, ca = Math.cos(run), sa = Math.sin(run), ox = 100 + rnd() * 900, oy = 100 + rnd() * 900; // the way the old lava ran on this planet
  // nearness of lava: every crack as its line, every pool as a disc
  const heat = new Float32Array(nx * ny).fill(1e9), R = 260;
  const seg = (ax, ay, bx, by, r) => { const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - R) / C)), x1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + R) / C)), y0 = Math.max(0, Math.floor((Math.min(ay, by) - R) / C)), y1 = Math.min(ny - 1, Math.ceil((Math.max(ay, by) + R) / C));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = x + y * nx, d = t25Seg(x * C, y * C, ax, ay, bx, by) - r; if (d < heat[k]) heat[k] = d; } };
  for (const cr of w.cracks) for (const q of gkCrackShape(cr)) for (let i = 0, st = 6; i < q.l.length - 2; i += st) { const j = Math.min(q.l.length - 2, i + st); seg(q.l[i], q.l[i + 1], q.l[j], q.l[j + 1], 4); }
  for (const p of w.pools) seg(p.x, p.y, p.x + 1, p.y, p.r);
  // level ground: everything the height rules keep clear, and the places where things stand
  const keep = h25Clear(w).map(([x, y, r]) => [x, y, r + 6]);
  const free = new Float32Array(nx * ny).fill(1); for (const [x, y, r] of keep) { const E = r + 80; for (let gy = Math.max(0, Math.floor((y - E) / C)); gy <= Math.min(ny - 1, Math.ceil((y + E) / C)); gy++) for (let gx = Math.max(0, Math.floor((x - E) / C)); gx <= Math.min(nx - 1, Math.ceil((x + E) / C)); gx++) { const k = gx + gy * nx; free[k] = Math.min(free[k], t25Sm(r, E, Math.hypot(gx * C - x, gy * C - y))); } }
  const u8 = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let gy = 0; gy < ny; gy++) for (let gx = 0; gx < nx; gx++) { const x = gx * C, y = gy * C, k = gx + gy * nx, u = x * ca + y * sa, v = y * ca - x * sa, hot = Math.max(0, 1 - Math.max(0, heat[k]) / 160);
    // each kind has a field of its own; the highest one takes the ground
    const bend = (t25GVn(x / 380 + ox, y / 380) - 0.5) * 220, s = [0.415 + (t25GFb(u / 620 + ox, (v + bend) / 215 + oy) - 0.5) * 1.35 + 0.34 * Math.pow(hot, 0.7),
      0.475 + (t25GFb(x / 520 + oy, y / 430 + ox) - 0.5) * 1.3 - 0.5 * hot, 0.40 + (t25GFb(x / 360 + ox + 300, y / 360 + oy) - 0.5) * 1.35, 0.40 + (t25GFb(x / 420 + oy + 300, y / 420 + ox) - 0.5) * 1.35 + 0.08 * hot], base = 0.47;
    for (let i = 0; i < 4; i++) { let o = base; for (let j = 0; j < 4; j++) if (j !== i && s[j] > o) o = s[j]; A[k * 4 + i] = u8(t25Sm(-0.10, 0.10, s[i] - o)); }
    B[k * 4] = u8(hot); B[k * 4 + 1] = u8(free[k] * t25Sm(10, 60, heat[k])); B[k * 4 + 2] = u8(t25Sm(0.52, 0.66, t25GFb(x / 90 + ox, y / 90 + 40)) * t25Sm(18, 40, heat[k]) * t25Sm(200, 90, heat[k])); }
  return w.ash25 = { cell: C, nx, ny, layers: [A, B] };
}
const ash25At = (M, x, y, l, c) => { const fx = Math.max(0, Math.min(M.nx - 1.001, x / M.cell)), fy = Math.max(0, Math.min(M.ny - 1.001, y / M.cell)), gx = fx | 0, gy = fy | 0, u = fx - gx, v = fy - gy, k = (gx + gy * M.nx) * 4 + c, D = M.layers[l], n = M.nx * 4; return ((D[k] * (1 - u) + D[k + 4] * u) * (1 - v) + (D[k + n] * (1 - u) + D[k + n + 4] * u) * v) / 255; };
/* (=GLSL ashFlow, ashStep, ashDune) */
const ash25Flow = (R, x, y) => R + (t25GVn(x / 38 + 3, y / 38 + 3) - 0.5) * 0.34 + (t25GVn(x / 15 + 50, y / 15 + 50) - 0.5) * 0.14;
const ash25Step = (x, y) => t25GVn(x / 118 + 20, y / 118 + 20) + (t25GVn(x / 27 + 80, y / 27 + 80) - 0.5) * 0.24;
function ash25Dune(x, y) { const s = (x * ASH25.WIND[0] + y * ASH25.WIND[1]) / ASH25.DUNE + (t25GVn(x / 210 + 7, y / 210 + 7) - 0.5) * 2.6 + (t25GVn(x / 61 + 9, y / 61 + 9) - 0.5) * 0.34, f = s - Math.floor(s); return f < 0.76 ? Math.pow(f / 0.76, 1.35) : 1 - t25Sm(0.76, 1, f); }
/* the height that goes with it, on a grid of 4 units, laid over the 2-unit field */
function ash25Field(w, f) {
  const M = ash25Region(w), F = T25R.F, q = 2, nx = Math.ceil(f.nx / q) + 1, ny = Math.ceil(f.ny / q) + 1, D = new Float32Array(nx * ny);
  for (let gy = 0; gy < ny; gy++) for (let gx = 0; gx < nx; gx++) { const x = gx * q * F, y = gy * q * F, fr = ash25At(M, x, y, 1, 1); if (fr < 0.01) continue; let h = 0; const a = ash25At(M, x, y, 0, 0), b = ash25At(M, x, y, 0, 1);
    if (a > 0.18) { const l = t25Sm(0.42, 0.56, ash25Flow(a, x, y)); if (l > 0) { const s = ash25Step(x, y); h += l * (ASH25.FLOW_H + ASH25.STEP_H * (t25Sm(0.4, 0.47, s) + t25Sm(0.6, 0.67, s))); } }
    if (b > 0.05) h += b * ASH25.DUNE_H * (0.35 + 0.65 * t25GVn(x / 170 + 30, y / 170)) * (ash25Dune(x, y) - 0.35);
    D[gx + gy * nx] = h * fr; }
  const { H } = f; for (let y = 0; y < f.ny; y++) { const gy = y / q | 0, v = (y % q) / q, r0 = gy * nx, r1 = r0 + nx; for (let x = 0; x < f.nx; x++) { const gx = x / q | 0, u = (x % q) / q, a = D[r0 + gx], b = D[r0 + gx + 1], c = D[r1 + gx], d = D[r1 + gx + 1]; if (a || b || c || d) H[x + y * f.nx] += (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v; } }
}
