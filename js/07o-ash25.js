/* The lie of the land on the ash planets (2, 5, 8, 11) in the 2.5D view: what covers the ground over 500 to 1500 units, and the few units of
   height that go with it. The ash kit (end of 07o-terrain25) calls ash25Region and ash25Field and paints the same shapes in its shader.
   Looks only: nothing here changes a rule, and the ground stays level round everything you use, near lava and in front of objectives.

     flow    black glassy lava that once ran down from the cracks and pools: tongues 3 to 6 units thick, folded like rope
     dunes   pale ash blown into dunes with a sharp crest; the wind comes from the west, so the steep side faces east, away from the sun
     paves   basalt that cooled into six-sided slabs, some of them sunk or gone
     cinder  dark red scoria
     (rest)  volcanic grit and broken slabs, as before

   ash25Region(w) -> { cell, off (where column 0 lies: the map's surroundings count too), dir (the way the old lava ran), nx, ny, layers }: layer 0 = flow, dunes, paves, cinder (0..255, at most one near full);
     layer 1 = nearness of lava (160 units), free (0 = must stay level), where sulphur settles, spare. Own random numbers, cached in w.ash25.
   Every formula marked (=GLSL) is written a second time in the kit's shader: change both. */
const ASH25 = { CELL: 12, OFF: 420, WIND: [Math.cos(0.25), Math.sin(0.25)], DUNE: 96, DUNE_H: 6.5, FLOW_H: 2.6, STEP_H: 1.7 }; // the wind is frost's and GK_WIND's
function ash25Region(w) {
  if (w.ash25) return w.ash25;
  const C = ASH25.CELL, O = -ASH25.OFF, nx = Math.ceil((w.W - 2 * O) / C) + 1, ny = Math.ceil((w.H - 2 * O) / C) + 1, A = new Uint8Array(nx * ny * 4), B = new Uint8Array(nx * ny * 4), rnd = mulberry32((w.level * 6131) ^ 0xa5425);
  const run = rnd() * TAU, ca = Math.cos(run), sa = Math.sin(run), ox = 100 + rnd() * 900, oy = 100 + rnd() * 900; // the way the old lava ran on this planet
  // nearness of lava: every crack as its line, every pool as a disc
  const heat = new Float32Array(nx * ny).fill(1e9), R = 260;
  const seg = (ax, ay, bx, by, r) => { const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - R - O) / C)), x1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + R - O) / C)), y0 = Math.max(0, Math.floor((Math.min(ay, by) - R - O) / C)), y1 = Math.min(ny - 1, Math.ceil((Math.max(ay, by) + R - O) / C));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = x + y * nx, d = t25Seg(x * C + O, y * C + O, ax, ay, bx, by) - r; if (d < heat[k]) heat[k] = d; } };
  for (const cr of w.cracks) for (const q of gkCrackShape(cr)) for (let i = 0, st = 6; i < q.l.length - 2; i += st) { const j = Math.min(q.l.length - 2, i + st); seg(q.l[i], q.l[i + 1], q.l[j], q.l[j + 1], 4); }
  for (const p of w.pools) seg(p.x, p.y, p.x + 1, p.y, p.r);
  // level ground: everything the height rules keep clear, and the places where things stand
  const keep = h25Clear(w).map(([x, y, r]) => [x, y, r + 6]);
  const free = new Float32Array(nx * ny).fill(1); for (const [x, y, r] of keep) { const E = r + 80; for (let gy = Math.max(0, Math.floor((y - E - O) / C)); gy <= Math.min(ny - 1, Math.ceil((y + E - O) / C)); gy++) for (let gx = Math.max(0, Math.floor((x - E - O) / C)); gx <= Math.min(nx - 1, Math.ceil((x + E - O) / C)); gx++) { const k = gx + gy * nx; free[k] = Math.min(free[k], t25Sm(r, E, Math.hypot(gx * C + O - x, gy * C + O - y))); } }
  const u8 = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let gy = 0; gy < ny; gy++) for (let gx = 0; gx < nx; gx++) { const x = gx * C + O, y = gy * C + O, k = gx + gy * nx, u = x * ca + y * sa, v = y * ca - x * sa, hot = Math.max(0, 1 - Math.max(0, heat[k]) / 160);
    // each kind has a field of its own; the highest one takes the ground
    const bend = (t25GVn(x / 640 + ox, y / 640) - 0.5) * 360, s = [0.425 + (t25GFb(u / 1300 + ox, (v + bend) / 450 + oy) - 0.5) * 1.35 + 0.30 * Math.pow(hot, 0.7),
      0.49 + (t25GFb(x / 1080 + oy, y / 880 + ox) - 0.5) * 1.35 - 0.5 * hot, 0.375 + (t25GFb(x / 760 + ox + 300, y / 760 + oy) - 0.5) * 1.35, 0.385 + (t25GFb(x / 860 + oy + 300, y / 860 + ox) - 0.5) * 1.35 + 0.06 * hot], base = 0.475;
    for (let i = 0; i < 4; i++) { let o = base; for (let j = 0; j < 4; j++) if (j !== i && s[j] > o) o = s[j]; A[k * 4 + i] = u8(t25Sm(-0.11, 0.11, s[i] - o)); }
    B[k * 4] = u8(hot); B[k * 4 + 1] = u8(free[k] * t25Sm(4, 90, Math.min(x, y, w.W - x, w.H - y)) * t25Sm(10, 60, heat[k])); B[k * 4 + 2] = u8(t25Sm(0.52, 0.66, t25GFb(x / 90 + ox, y / 90 + 40)) * t25Sm(18, 40, heat[k]) * t25Sm(200, 90, heat[k])); }
  return w.ash25 = { cell: C, off: O, dir: [ca, sa], nx, ny, layers: [A, B] };
}
const ash25At = (M, x, y, l, c) => { const fx = Math.max(0, Math.min(M.nx - 1.001, (x - M.off) / M.cell)), fy = Math.max(0, Math.min(M.ny - 1.001, (y - M.off) / M.cell)), gx = fx | 0, gy = fy | 0, u = fx - gx, v = fy - gy, k = (gx + gy * M.nx) * 4 + c, D = M.layers[l], n = M.nx * 4; return ((D[k] * (1 - u) + D[k + 4] * u) * (1 - v) + (D[k + n] * (1 - u) + D[k + n + 4] * u) * v) / 255; };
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
Object.assign(T25_KITS.ash, {
  region: w => ash25Region(w), field: (w, f) => ash25Field(w, f),
  fns: `// (=JS ash25Flow, ash25Step, ash25Dune)
float ashFlow(float r, vec2 p) { return r + (vn(p / 38.0 + 3.0) - 0.5) * 0.34 + (vn(p / 15.0 + 50.0) - 0.5) * 0.14; }
float ashStep(vec2 p) { return vn(p / 118.0 + 20.0) + (vn(p / 27.0 + 80.0) - 0.5) * 0.24; }
float ashDune(vec2 p) { float s = dot(p, vec2(0.9689124, 0.2474040)) / 96.0 + (vn(p / 210.0 + 7.0) - 0.5) * 2.6 + (vn(p / 61.0 + 9.0) - 0.5) * 0.34, f = fract(s); return f < 0.76 ? pow(f / 0.76, 1.35) : 1.0 - smoothstep(0.76, 1.0, f); }
// the skin of a tongue of lava, dragged into folds that bow the way it ran. q: from the middle of the tongue, along and across its run
float ashRope(vec2 q, float wl, float w) { float u = q.x + q.y * q.y * 0.011 + w; float s = 0.5 + 0.5 * sin(u * 6.2831853 / wl); return s * (1.6 - 0.6 * s); }
`,
  glsl: `  float up = smoothstep(18.0, 34.0, z), flat_ = 1.0 - smoothstep(0.25, 0.6, slope);
  float fv = rg.r > 0.15 ? ashFlow(rg.r, p) : 0.0, flow = smoothstep(0.46, 0.52, fv) * (1.0 - steep);
  float dune = smoothstep(0.30, 0.78, rg.g + (n2 - 0.5) * 0.6 + (n3 - 0.5) * 0.5) * flat_, dn = dune > 0.0 ? ashDune(p) : 0.0;
  float wAsh = max(dune, smoothstep(0.60, 0.74, n1 + (n2 - 0.5) * 0.5 + 0.05 * up) * flat_ * 0.8 * (1.0 - rg.a)) + smoothstep(-8.0, -22.0, z) * smoothstep(0.35, 0.15, slope) * 0.55;
  float wSlab = max(smoothstep(0.53, 0.64, fb(p / 210.0 + 91.0) + 0.1 * up + 0.12 * crest) * 0.95 * (1.0 - rg.a), smoothstep(0.1, 0.5, rg.b + (n3 - 0.5) * 0.5)) * (1.0 - dune * 0.8);
  float wScr = clamp(max(max(mk.g, foot * (0.55 + n3 * 0.9)), rg.a * (0.30 + 0.9 * n2)) + smoothstep(0.62, 0.74, fb(p / 150.0 + 200.0)) * 0.7 * (1.0 - dune), 0.0, 1.1);
  float wDirt = smoothstep(0.32, 0.75, slope) * 1.5 * step(fv, 0.4);
  Mat Z = Mat(vec3(0), vec3(0, 0, 1), 0.0), G0 = ground(0, p, 512.0), G1 = Z, G2 = Z, G3 = Z, G5 = Z;
  if (wAsh > 0.01) G1 = ground(1, p, 512.0); if (wSlab > 0.01 || rg.b > 0.1 || flow > 0.0) G2 = ground(2, p, 512.0); if (wScr > 0.01) G3 = ground(3, p, 380.0); if (wDirt > 0.01) G5 = ground(5, p, 150.0);
  float b0 = 0.5 + G0.h * 0.6, b1 = wAsh * 1.25 + G1.h * 0.2 * step(0.01, wAsh), b2 = wSlab + G2.h * 0.4 * step(0.01, wSlab), b3 = wScr * 1.05 + G3.h * 0.6 * step(0.01, wScr), b5 = wDirt + G5.h * 0.4 * step(0.01, wDirt);
  float m = max(max(max(b0, b1), max(b2, b3)), b5) - 0.24; b0 = max(b0 - m, 0.0); b1 = max(b1 - m, 0.0); b2 = max(b2 - m, 0.0); b3 = max(b3 - m, 0.0); b5 = max(b5 - m, 0.0); float bs = 1.0 / (b0 + b1 + b2 + b3 + b5); b0 *= bs; b1 *= bs; b2 *= bs; b3 *= bs; b5 *= bs;
  G1.c *= mix(vec3(0.44, 0.45, 0.47), vec3(0.56, 0.545, 0.53) * (0.72 + 0.5 * dn), dune); // the dunes are pale, palest at the crest
  alb = G0.c * b0 + G1.c * b1 + G2.c * b2 + G3.c * b3 + G5.c * b5; tn = G0.n * b0 + G1.n * b1 + G2.n * b2 + G3.n * b3 + G5.n * b5; rel = G0.h * b0 + G1.h * b1 + G2.h * b2 + G3.h * b3 + G5.h * b5; gl = b2 * 0.5;
  mh = G0.h * b0 * 2.0 + G1.h * b1 * 0.9 + G2.h * b2 * 2.6 + G3.h * b3 * 3.4 + G5.h * b5 * 2.2 + 0.4;
  alb *= mix(0.62 + 0.62 * n2, 1.0, b1 * dune); alb = mix(alb, alb * vec3(1.16, 0.96, 0.84), smoothstep(0.5, 0.75, fb(p / 260.0 + 300.0)) * 0.6 * (1.0 - dune)); // rusty stretches
  float red = smoothstep(0.25, 0.8, rg.a + (n3 - 0.5) * 0.6 + (n2 - 0.5) * 0.5) * (1.0 - b1 * 0.85) * (1.0 - 0.7 * smoothstep(0.1, 0.5, mk.b)); alb = mix(alb, vec3(dot(alb, vec3(0.4, 0.5, 0.1))) * mix(vec3(1.02, 0.42, 0.30), vec3(0.86, 0.60, 0.52), smoothstep(0.35, 0.65, n2 + (n3 - 0.5) * 0.4)), red * 0.85); // cinder: iron burnt a deep red
  N = normalize(N0 + vec3(tn.xy * 1.05, 0.0));
  // heads of basalt columns: whole ones in or out, sunk under grit by turns, so the pavement comes and goes
  if (rg.b > 0.08 && steep < 0.5) { vec2 q = p + (vec2(vn(p / 55.0), vn(p / 55.0 + 60.0)) - 0.5) * 34.0 + (vec2(vn(p / 6.0), vn(p / 6.0 + 60.0)) - 0.5) * 1.6; Cell c = cellv(q / 23.0, 0.55); float r2 = fract(c.id * 37.7), in_ = step(0.44, reg(c.c * 23.0, 0.0).b + (c.id - 0.5) * 0.7) * step(0.12, r2) * (1.0 - steep) * (1.0 - smoothstep(0.0, 0.2, mk.r));
    if (in_ > 0.0) { float e = c.e * 23.0 - 0.25 - 0.5 * vn(p / 9.0 + 70.0), hg = 0.8 + 3.0 * fract(c.id * 11.3), top = smoothstep(0.0, 0.7, e), dust = smoothstep(0.56, 0.74, vn(p / 64.0 + 19.0) * 0.8 + n3 * 0.45 + (G0.h - G2.h) * 0.45 - hg * 0.05 + 0.28 * smoothstep(1.8, 0.0, e)); vec2 tl = (vec2(fract(c.id * 71.0), fract(c.id * 113.0)) - 0.5) * 0.26;
      vec3 bc = G2.c * mix(0.80, 1.22, fract(c.id * 5.7)) * mix(vec3(0.94, 0.97, 1.06), vec3(1.08, 0.98, 0.90), fract(c.id * 23.0)); bc *= 1.0 + 0.45 * smoothstep(1.6, 0.6, e); // worn pale edges
      float keep = in_ * (1.0 - dust); vec3 fill = G0.c * 0.62; // joints packed with grit
      alb = mix(alb, mix(fill, bc, top), keep); mh = mix(mh, mix(0.3 + G0.h, hg + 0.8 + G2.h * 1.2, top), keep); rel = mix(rel, mix(0.25, 0.5 + G2.h * 0.5, top), keep); gl = mix(gl, 0.6 * top, keep);
      N = normalize(mix(N, normalize(N0 + vec3(G2.n.xy * 0.9 * top + tl * top + c.g * 1.1 * smoothstep(1.4, 0.2, e) * top, 0.0)), keep)); } }
  // old lava: long tongues over tongues, black glass dragged into folds, ash blown into the seams
  if (flow > 0.0) { vec2 bd = vec2(vn(p / 160.0 + 5.0), vn(p / 160.0 + 65.0)) - 0.5, rd = normalize(uRD + vec2(-uRD.y, uRD.x) * bd.x * 1.6), rs = vec2(-rd.y, rd.x), wp = (vec2(vn(p / 34.0 + 5.0), vn(p / 34.0 + 65.0)) - 0.5) * 34.0 + (vec2(vn(p / 8.0 + 5.0), vn(p / 8.0 + 65.0)) - 0.5) * 5.0, lp = p + wp, sp2 = vec2(dot(lp, uRD), dot(lp, vec2(-uRD.y, uRD.x)));
    Cell c = cellv(sp2 / vec2(104.0, 44.0), 0.8); vec2 cq = (sp2 / vec2(104.0, 44.0) - c.c) * vec2(104.0, 44.0); float e = c.e * 52.0, r2 = fract(c.id * 29.0), wl = 5.0 + 4.0 * fract(c.id * 17.0);
    vec2 cw = uRD * c.c.x * 104.0 + vec2(-uRD.y, uRD.x) * c.c.y * 44.0; float an = (vn(cw / 160.0 + 5.0) - 0.5) * 1.6 + (fract(c.id * 7.3) - 0.5) * 1.1; // one direction a tongue: with a direction that turned from pixel to pixel the folds would crowd together
    vec2 d = vec2(uRD.x * cos(an) - uRD.y * sin(an), uRD.x * sin(an) + uRD.y * cos(an)), dq = vec2(-d.y, d.x), q = vec2(dot(p - cw, d), dot(p - cw, dq)); q.y = clamp(q.y, -40.0, 40.0);
    float S = smoothstep(0.36, 0.60, r2) * smoothstep(1.0, 9.0, e) * smoothstep(0.40, 0.66, vn(p / 38.0 + 33.0) + 0.08) * mix(0.35, 1.0, smoothstep(1.1, 0.5, px1)), dm = 1.0 - pow(1.0 - clamp(e / 12.0, 0.0, 1.0), 2.0), w0 = (vn(p / 17.0 + c.id * 40.0) - 0.5) * 10.0 + (vn(p / 5.0) - 0.5) * 1.6;
    float h0 = ashRope(q, wl, w0), hu = ashRope(q + vec2(0.4, 0), wl, w0), hw = ashRope(q + vec2(0, 0.4), wl, w0), am = wl * 0.22 * S * (0.6 + 0.8 * vn(p / 9.0));
    vec2 ge = normalize(rd * c.g.x * 0.42 + rs * c.g.y + 1e-4); Mat K = matL(6, p / 190.0, 190.0); // its skin up close: fine cracks and bubbles
    vec3 fn = vec3(-(d * (hu - h0) + dq * (hw - h0)) / 0.4 * am * 0.9 + ge * 0.8 * (1.0 - clamp(e / 9.0, 0.0, 1.0)) + G2.n.xy * mix(0.85, 0.35, S) + (vec2(vn(p / 1.3), vn(p / 1.3 + 30.0)) - 0.5) * 0.5, 0.0);
    float st = ashStep(p), rim = 1.0 - smoothstep(0.50, 0.68, fv), ds = smoothstep(0.62, 0.90, (1.0 - dm) * 0.55 + (1.0 - h0) * 0.20 * S + (n3 - 0.5) * 0.9 + n2 * 0.55 + rim * 0.35 + (G0.h - 0.5) * 0.5); // ash lies in the seams and drifts over the edge
    vec3 fc = mix(vec3(0.012, 0.012, 0.0145), vec3(0.036, 0.034, 0.036), clamp(fract(c.id * 7.0) * 0.5 + (G2.h - 0.3) * 0.6 + h0 * S * 0.25, 0.0, 1.0)) * (0.8 + 0.4 * n2); fc = mix(fc, vec3(0.050, 0.028, 0.021), smoothstep(0.62, 0.84, vn(p / 47.0 + 11.0) + (n3 - 0.5) * 0.4) * 0.65); fc *= 1.0 - 0.55 * smoothstep(2.2, 0.3, e); fc = mix(fc, G0.c * 0.85, ds * 0.85);
    alb = mix(alb * (1.0 - 0.5 * smoothstep(0.38, 0.47, fv)), fc, flow); N = normalize(mix(N, normalize(N0 + fn * (1.0 - 0.5 * ds)), flow)); mh = mix(mh, 1.0 + 3.0 * dm + am * h0 * 1.25 + G2.h * 0.6, flow); rel = mix(rel, 0.30 + 0.45 * dm + 0.25 * h0 * S, flow); float gv = (1.0 - ds) * (0.25 + 0.75 * smoothstep(0.3, 0.7, vn(p / 21.0 + 77.0) * 0.7 + fract(c.id * 3.0) * 0.4)); gl = mix(gl, 0.55 * gv, flow); glass = mix(glass, 0.42 * gv, flow); }
  // cliff faces: the wall sheet from the side, by the way the face looks
  if (steep > 0.01) {
    Mat W = wall(4, vec3(p, z), g2, N0, 256.0); vec3 wc = W.c, wn = W.n; float wh = W.h, tw = p.x + p.y, bed = z + (vn(p / 80.0) - 0.5) * 12.0 + (vn(vec2(tw, z) / 6.0) - 0.5) * 2.0 + (wh - 0.5) * 3.0; bed += 6.0 * sin(bed * 0.19 + 1.0); // thick beds and thin ones
    wc *= 1.1 * (0.66 + 0.7 * vn(vec2(tw, z * 0.7) / 70.0)); wc = mix(wc, wc * vec3(1.35, 0.95, 0.72), smoothstep(0.5, 0.8, vn(vec2((p.x - p.y) / 24.0, z / 90.0))) * 0.6); // rust runs down it
    float l0 = floor(bed / 15.0), l1 = fract(bed / 15.0), lt = hash(vec2(l0, 5.0)); wc *= mix(0.62, 1.22, lt); wc = mix(wc, vec3(dot(wc, vec3(0.4, 0.5, 0.1))) * vec3(1.35, 0.72, 0.52), step(0.72, hash(vec2(l0, 9.0))) * 0.55); // flow on flow: grey beds, and soil the next one baked red
    float brk = smoothstep(0.25, 0.6, vn(vec2(tw / 17.0, l0 * 7.0))), under = smoothstep(0.78, 1.0, l1) * brk; wc *= 1.0 - 0.6 * under; wn = normalize(wn + vec3(0.0, 0.0, 0.55 * smoothstep(0.16, 0.0, l1) * brk - 0.6 * under)); // each bed juts out over the one below, where it hasn't broken away
    float ledge = smoothstep(0.35, 0.75, wn.z) * smoothstep(0.35, 0.7, wh); wc = mix(wc, vec3(0.20, 0.193, 0.188), ledge * 0.45); // ash settled on the ledges
    wc *= 1.0 - 0.6 * foot; alb = mix(alb, wc, steep); N = normalize(mix(N, wn, steep)); rel = mix(rel, wh, steep); gl *= 1.0 - steep; glass *= 1.0 - steep; }
  alb *= 1.0 - 0.42 * foot * (1.0 - steep); alb *= 1.0 + 0.45 * crest * (1.0 - steep) * smoothstep(0.3, 0.7, n3) * (1.0 - flow); // grime at the foot of a wall, wind-scoured pale rims
  float sul = rg2.b * smoothstep(0.62, 0.95, (1.0 - rel) * 0.75 + vn(p / 5.0) * 0.45 + (n3 - 0.5) * 0.8) * (1.0 - steep); alb = mix(alb, mix(vec3(0.25, 0.20, 0.09), vec3(0.36, 0.34, 0.25), vn(p / 9.0 + 4.0)), sul * 0.6); glass *= 1.0 - sul; gl *= 1.0 - sul; // sulphur, breathed out through the seams beside the lava
  float mud = smoothstep(0.3, 0.62, mk.b + (n3 - 0.5) * 0.9 * step(0.02, mk.b)); alb *= 1.0 - 0.52 * mud; N = normalize(mix(N, N0, mud * 0.6)); gl = max(gl, mud * 1.4 * smoothstep(0.65, 0.35, rel)); glass = max(glass, mud * 0.35 * smoothstep(0.6, 0.35, rel)); mh = mix(mh, rel, mud * 0.7);
  float burnt = smoothstep(0.45, 0.95, rg2.r + (n3 - 0.5) * 0.45); alb = mix(alb, alb * vec3(0.36, 0.29, 0.27), burnt * (1.0 - 0.6 * flow) * (1.0 - steep)); // baked black beside the lava
  { float lie = 1.0 - smoothstep(0.22, 0.7, slope); gl *= lie; glass *= lie; } // only what lies flat has kept its shine
  // lava: charred banks, a skin of plates, open melt in the middle
  float lv = mk.r + (n3 - 0.5) * 0.2 * step(0.02, mk.r) + (vn(p / 5.0) - 0.5) * 0.08 * step(0.02, mk.r), lava = smoothstep(0.44, 0.52, lv), bank = smoothstep(0.1, 0.44, lv);
  if (lv > 0.03) { alb *= 1.0 - 0.68 * bank * (1.0 - lava);
    Mat C = mat(6, p / 256.0, 0.0); vec3 M = texture(uAlb, vec3(p / 256.0 + 0.13, 7.0)).rgb; float heat = texture(uHeat, p / 256.0).r, open = smoothstep(0.7, 0.9, lv + (C.h - 0.5) * -0.25 + (n2 - 0.5) * 0.3);
    alb = mix(alb, C.c * 0.9, lava); N = normalize(mix(N, normalize(N0 + vec3(C.n.xy, 0.0)), lava));
    heat = clamp(heat * (0.5 + 0.9 * smoothstep(0.45, 0.8, lv)), 0.0, 1.0); vec3 hc = pow(vec3(heat), vec3(1.0, 1.9, 4.0)) * vec3(1.9, 0.62, 0.16);
    em = mix(hc, M * vec3(3.2, 2.2, 1.3), open) * lava; alb = mix(alb, vec3(0.02), open * lava);
    em += vec3(0.5, 0.11, 0.015) * bank * bank * (1.0 - lava) * alb * 2.4; mh = mix(mh, C.h * 2.0, lava); glass = mix(glass, 0.35, lava) * (1.0 - open * lava); }
`,
});
