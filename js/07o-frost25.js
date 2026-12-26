/* The frost planet for the 2.5D view: its kit for the relief terrain (07o-terrain25) and the standing scenery (07o-scenery25).
   Ground: wind-packed snow, powder, glare ice, stones in snow, cliffs of dark rock with ice falls, layered firn where the ground is cut,
   crevasses and ponds of slush. Scenery: rocks under mounded snow, blocks and needles of old ice, dead trees, carcasses and the Swarm's
   nests half buried in snow. The sheets fr-* are baked by tools/bake/frost25*; docs/aaa/frost25.md explains all of it.
   The falling snow and the blizzard are in 08g-sky25. */
/* T25S: written by tools/bake/t25-table.mjs */
Object.assign(T25S, {
  'fr-bones': { c: [560,456], cols: 4, u: 5, hz: 60, g: 0, s: [420,392, 2.5, 175, 217], v: [[278, 250.2, 50, 39.4], [278, 249, 50, 32.6], [278, 249.8, 50, 33.4], [278, 249.8, 50, 37.5], [278, 249.7, 50, 34.9], [278, 250.8, 50, 35.6], [278, 249.4, 50, 30.1], [278, 249.1, 50, 38.6]] },
  'fr-column': { c: [696,688], cols: 3, u: 4, hz: 170, g: 0, s: [596,532, 2, 219, 312], v: [[344, 429.5, 46, 147.3], [344, 430.1, 66, 112.3], [344, 430.7, 62, 102.4], [344, 429.4, 50, 124.9], [344, 429.8, 34, 138], [344, 429.6, 68, 94.5]] },
  'fr-egg-dead': { c: [256,288], cols: 2, u: 6, hz: 40, g: 0, s: [180,150, 3, 66, 84], v: [[128, 188, 17, 19], [128, 188, 15, 18]] },
  'fr-egg': { c: [256,288], cols: 4, u: 6, hz: 40, g: 1, s: [180,150, 3, 66, 84], v: [[128, 188, 16, 28], [128, 188, 15, 27], [128, 188, 18, 28], [128, 188, 15, 27]] },
  'fr-hole-dead': { c: [480,416], cols: 3, u: 4, hz: 60, g: 0, s: [320,272, 2, 128, 144], v: [[240, 216, 38, 28], [240, 216, 36, 36], [240, 216, 40, 24]] },
  'fr-hole': { c: [480,512], cols: 3, u: 4, hz: 60, g: 1, s: [320,272, 2, 128, 144], v: [[240, 296, 36, 52], [240, 296, 35, 60], [240, 296, 38, 45], [240, 296, 38, 51], [240, 296, 34, 48], [240, 296, 36, 62]] },
  'fr-ice': { c: [464,696], cols: 3, u: 4, hz: 240, g: 0, s: [572,464, 2, 155, 308], v: [[242, 511.6, 34, 167.9], [242, 512.7, 42, 139.1], [242, 512.1, 26, 167.4], [242, 512.6, 45, 111], [242, 512.1, 38, 195.5], [242, 511.7, 40, 82.6]] },
  'fr-litter': { c: [168,144], cols: 4, u: 5, hz: 20, g: 0, s: [164,156, 2.5, 70, 84], v: [[80, 85.2, 15.6, 9.7], [80, 86.9, 12, 9.6], [80, 86.7, 16.8, 7.3], [80, 85.8, 14.4, 6.2], [80, 86.1, 9.6, 6.2], [80, 86.4, 13.2, 7.1], [80, 85.2, 15.6, 8.3], [80, 85.8, 13, 10.6], [80, 85.3, 15.6, 11.5], [80, 87, 16.9, 12.1], [80, 86.1, 18, 5.2], [80, 86.7, 16.8, 6.9], [80, 86.7, 16.8, 6.8], [80, 85.2, 13.8, 4.5], [80, 85.2, 17.5, 10.2], [80, 85.2, 12.5, 8.6]] },
  'fr-maw': { c: [704,640], cols: 3, u: 4, hz: 60, g: 1, s: [416,384, 2, 192, 192], v: [[352, 314, 57, 34], [352, 314, 54, 35], [352, 314, 58, 29]] },
  'fr-rocks-l': { c: [720,808], cols: 3, u: 280, hz: 2, g: 0, s: [512,416, 128, 186, 226], v: [[360, 486, 1, 1.1, 0], [360, 486, 1, 1.2, 0], [360, 486, 1, 1.3, 0], [360, 486, 1, 1.5, 0], [360, 486, 1, 1.1, 0], [360, 486, 1, 1.4, 0]] },
  'fr-rocks': { c: [416,464], cols: 4, u: 160, hz: 2, g: 0, s: [304,248, 76, 110, 134], v: [[208, 278, 1, 1.2, 0], [208, 278, 1, 1.7, 0], [208, 278, 1, 1.3, 0], [208, 278, 1, 1.5, 0], [208, 278, 1, 1.4, 0], [208, 278, 1, 1.6, 0], [208, 278, 1, 1.5, 0], [208, 278, 1, 1.3, 0], [208, 278, 1, 1.4, 0], [208, 278, 1, 1.1, 0], [208, 278, 1, 1.7, 0], [208, 278, 1, 0.9, 0]] },
  'fr-sac': { c: [320,344], cols: 4, u: 6, hz: 40, g: 1, s: [216,180, 3, 84, 96], v: [[160, 200, 21, 23], [160, 200, 21, 20], [160, 200, 24, 23], [160, 200, 22, 20]] },
  'fr-spire': { c: [720,800], cols: 4, u: 4, hz: 200, g: 1, s: [492,288, 1.5, 132, 192], v: [[360, 584, 52, 172], [360, 584, 47, 149], [360, 584, 61, 143], [360, 584, 53, 150]] },
  'fr-stalk-dead': { c: [400,320], cols: 2, u: 4, hz: 150, g: 0, s: [384,224, 2, 80, 144], v: [[200, 216, 35, 43], [200, 216, 35, 33]] },
  'fr-stalk': { c: [400,560], cols: 4, u: 4, hz: 150, g: 1, s: [384,224, 2, 80, 144], v: [[200, 456, 23, 104], [200, 456, 27, 126], [200, 456, 26, 98], [200, 456, 23, 114]] },
  'fr-tentacle': { c: [384,448], cols: 3, u: 4, hz: 110, g: 1, s: [288,224, 2, 80, 144], v: [[192, 366, 21, 80], [192, 366, 20, 63], [192, 366, 22, 90], [192, 366, 22, 57], [192, 366, 24, 72], [192, 366, 21, 51]] },
  'fr-tree': { c: [480,552], cols: 3, u: 4, hz: 170, g: 1, s: [484,412, 2, 153, 257], v: [[238, 427.6, 11.3, 128.8], [238, 427.5, 15, 106], [238, 428.7, 9, 138.9], [238, 427.9, 13.5, 85.5], [238, 428.5, 21, 48.4], [238, 427.4, 16.5, 35.3]] },
});
/* end T25S */
const fr25Wind = [Math.cos(0.25), Math.sin(0.25)]; // the prevailing wind (GK_WIND): ripples and drifts follow it

T25_KITS.frost = {
  mats: ['fr-snow', 'fr-powder', 'fr-ice', 'fr-scree', 'fr-wall', 'fr-cut', 'fr-blue', 'fr-melt'], plateaus: 3, trenches: 3,
  sheets: Object.keys(T25S).filter(n => n.startsWith('fr-')),
  nest: { floor: 't25/fr-floor', hole: 'fr-hole', 'hole-dead': 'fr-hole-dead', stalk: 'fr-stalk', 'stalk-dead': 'fr-stalk-dead', sac: 'fr-sac', egg: 'fr-egg', 'egg-dead': 'fr-egg-dead',
    maw: 'fr-maw', tentacle: 'fr-tentacle', 'p25-bones': 'fr-bones' },
  lit: { sun: [1, 0.95, 0.87], sky: [0.54, 0.69, 0.98], skyK: 0.44, bounce: [0.46, 0.56, 0.74], bounceK: 0.34 }, // snow all round lights the faces from below

  masks(w, m, near) { // r crevasses, g stones round rocks, b deep powder (where the snow slows you)
    for (const cr of w.cracks) { if (!near(cr.x, cr.y, cr.r + 40)) continue; const Q = gkCrackShape(cr);
      for (const [wd, a] of [[26, 0.09], [17, 0.12], [10, 0.14]]) { m.strokeStyle = 'rgba(255,0,0,' + a + ')'; m.lineWidth = wd; m.beginPath(); for (const q of Q) { m.moveTo(q.l[0], q.l[1]); for (let k = 2; k < q.l.length; k += 2) m.lineTo(q.l[k], q.l[k + 1]); } m.stroke(); }
      for (const [sc, a] of [[2.1, 0.22], [1.4, 0.28]]) { m.fillStyle = 'rgba(255,0,0,' + a + ')'; m.beginPath(); for (const q of Q) gkCrackPoly(m, q, sc, 0, 0); m.fill(); } }
    for (const t of w.terr || []) if (t.k === 'snow' && near(t.x, t.y, t.R * 1.9)) for (let i = 0; i < 10; i++) { smoothBlob(m, t.x, t.y, t.R * (1.2 - i * 0.05), t.edge); m.fillStyle = 'rgba(0,0,255,.1)'; m.fill(); }
    for (const k of w.rocks) if (near(k.x, k.y, k.r * 1.8)) { const q = m.createRadialGradient(k.x, k.y, k.r * 0.8, k.x, k.y, k.r * 1.75); q.addColorStop(0, 'rgba(0,255,0,.9)'); q.addColorStop(0.45, 'rgba(0,255,0,.5)'); q.addColorStop(1, 'rgba(0,255,0,0)'); m.fillStyle = q; m.fillRect(k.x - k.r * 1.8, k.y - k.r * 1.8, k.r * 3.6, k.r * 3.6); }
  },
  masks2(w, m, near) { // r bare ice, g slush ponds (they hurt)
    for (const o of w.deco && w.deco.ice || []) if (near(o.x, o.y, o.R * 1.6)) for (let i = 0; i < 10; i++) { smoothBlob(m, o.x, o.y, o.R * (1.25 - i * 0.045), o.edge); m.fillStyle = 'rgba(255,0,0,.1)'; m.fill(); }
    for (const p of w.pools) if (near(p.x, p.y, p.r * 1.7)) for (let i = 0; i < 12; i++) { smoothBlob(m, p.x, p.y, p.r * (1.5 - i * 0.075), p.edge); m.fillStyle = 'rgba(0,255,0,.085)'; m.fill(); }
  },
  field(w, f, box) { // drifts: looks only, a few units high, so the height rules never notice them
    const flat = [...(w.vents || []), ...w.pools].map(o => [o.x, o.y, (o.r || 40) + 70]), clear = (x, y) => flat.every(([a, b, r]) => (x - a) ** 2 + (y - b) ** 2 > r * r), H = f.H;
    const mound = (cx, cy, rx, ry, a, h) => { const c = Math.cos(a), s = Math.sin(a); box(cx - rx, cy - rx, cx + rx, cy + rx, (x, y, k) => { const dx = x - cx, dy = y - cy, u = (dx * c + dy * s) / rx, v = (dy * c - dx * s) / ry, q = u * u + v * v; if (q >= 1) return;
      const crest = v + 0.35 * u * u - 0.1; H[k] += h * (1 - q) * (1 - q) * (crest > 0 ? 1 - Math.min(1, crest) * 0.45 : 1) * (0.8 + 0.4 * t25Noise(x / 23, y / 23)); }); }; // the side away from the wind falls off steeper
    for (const d of w.deco && w.deco.drifts || []) if (clear(d.x, d.y)) mound(d.x, d.y, d.rx * 1.25, d.ry * 1.7, d.a, 4.5);
    for (const r of w.rocks) if (r.r >= 20 && clear(r.x, r.y)) mound(r.x + fr25Wind[0] * r.r * 1.15, r.y + fr25Wind[1] * r.r * 1.15, r.r * 1.7, r.r * 0.8, 0.25, Math.min(5, 1.5 + r.r * 0.07)); // the tail of snow behind a rock
  },
  skin(w, rk, pick) {
    const s = rk.seed >>> 0, d = (s >>> 7) % 100, hive = w.nests.some(n => !n.fab && !n.spire && d2(n.x, n.y, rk.x, rk.y) < (n.creepR * 1.35) ** 2); let v;
    if (hive && d < 60 && rk.r >= 24 && rk.r < 62) v = pick('fr-spire', 1.05); else if (rk.r >= 38 && d < 24) v = pick('fr-column', 1.06); else if (rk.r >= 20 && rk.r < 48 && d >= 34 && d < 60) v = pick('fr-ice', 1.05);
    else { const L = rk.r >= 44 ? 'fr-rocks-l' : 'fr-rocks', i = s % T25S[L].v.length; v = { n: L, i, k: rk.r, h: T25S[L].v[i][3] * rk.r }; }
    v.glow = v.n === 'fr-spire' ? 0.4 : 0; return v;
  },
  deco(w, flat) { // dead trees in the lee of things, broken ice and stones (no collision)
    const trees = [], litter = [];
    for (const [k, q] of sceneryDeco(w).items.entries()) { const h = Math.floor(t25Hash(k * 7 + 3, w.level * 31 + 5) * 1000);
      if (h % 100 < 12 && flat(q.x, q.y, 14)) { const V = T25S['fr-tree'].v, i = h % V.length; trees.push({ x: q.x, y: q.y, n: 'fr-tree', i, k: 0.85 + (h % 7) * 0.05, r: V[i][2], h: V[i][3] }); }
      else if (flat(q.x, q.y, 10)) litter.push({ x: q.x, y: q.y, n: 'fr-litter', i: h % T25S['fr-litter'].v.length, k: 0.5 + (h % 11) * 0.05 }); }
    return { trees, litter };
  },
  lights(L, gg, w, vis, up) { for (const o of w.pools) if (vis(o.x, o.y, o.r * 3)) L(o.x, up(o, 0), o.r * 2.4, '120,205,255', 0.22); }, // the ponds are easy to see at night
  fns: `// a ground sheet seen twice, shifted but never turned (the ripples keep the wind's direction), swapped by broad noise along the relief
Mat frGround(int i, vec2 p, float units) { Mat a = mat(i, p / units, 0.0), b = mat(i, p / (units * 1.19) + vec2(0.37, 0.61), 0.0);
  float t = smoothstep(0.42, 0.58, vn(p / 130.0 + float(i) * 7.0) + (b.h - a.h) * 0.25); return mixm(a, b, t); }
`,
  glsl: `  float sss, up = smoothstep(18.0, 34.0, z);
  // which ground: snow everywhere; loose powder in the lee, in hollows and in deep patches; ice where the wind scours it bare; stones at the feet of rocks and walls
  float lee = foot * smoothstep(0.1, -0.6, dot(normalize(g2 + 1e-5), vec2(0.969, 0.247)));
  float wPow = clamp(mk.b * 1.3 + lee * 0.9 + smoothstep(0.54, 0.68, n1 + (n2 - 0.5) * 0.5) * (1.0 - smoothstep(0.3, 0.7, slope)) + smoothstep(-8.0, -22.0, z) * smoothstep(0.35, 0.15, slope) * 0.7, 0.0, 1.3);
  float pool = smoothstep(0.66, 0.76, mk2.g + (n3 - 0.5) * 0.12 * step(0.02, mk2.g)), wIce = clamp(max(mk2.r * 1.7, mk2.g * 3.6) + smoothstep(0.64, 0.74, fb(p / 230.0 + 91.0) + 0.08 * up + 0.14 * crest) * 0.9 - lee, 0.0, 1.6) * (1.0 - mk.b);
  float wScr = clamp(max(mk.g * (0.35 + n3 * 0.9), foot * (0.25 + n3) - lee * 0.5) + smoothstep(0.64, 0.74, fb(p / 150.0 + 200.0)) * 0.75 + smoothstep(0.35, 0.8, slope) * 0.8, 0.0, 1.15);
  Mat G0 = frGround(0, p, 512.0), G1 = frGround(1, p, 460.0), G2 = frGround(2, p, 480.0), G3 = frGround(3, p, 400.0);
  G2.c = mix(vec3(dot(G2.c, vec3(0.3, 0.59, 0.11))), G2.c, 0.62) * vec3(0.6, 0.66, 0.72); // glare ice is dark and nearly grey; the sky does the rest
  float b0 = 0.5 + G0.h * 0.4, b1 = wPow + G1.h * 0.3 * step(0.01, wPow), b2 = wIce + G2.h * 0.35 * step(0.01, wIce), b3 = wScr * 1.05 + G3.h * 0.5 * step(0.01, wScr), m = max(max(b0, b1), max(b2, b3)) - 0.24;
  b0 = max(b0 - m, 0.0); b1 = max(b1 - m, 0.0); b2 = max(b2 - m, 0.0); b3 = max(b3 - m, 0.0); float bs = 1.0 / (b0 + b1 + b2 + b3); b0 *= bs; b1 *= bs; b2 *= bs; b3 *= bs;
  alb = G0.c * b0 + G1.c * b1 + G2.c * b2 + G3.c * b3; tn = G0.n * b0 + G1.n * b1 + G2.n * b2 + G3.n * b3; rel = mix(G0.h * b0 + G1.h * b1 + G2.h * b2 + G3.h * b3, 0.62, b1 * 0.5); gl = b2 * 1.9;
  alb *= 0.66 + 0.3 * n2; alb = mix(alb, alb * vec3(0.86, 0.95, 1.06), smoothstep(0.45, 0.75, fb(p / 260.0 + 300.0)) * 0.6); // old snow runs blue
  gl += (b0 + b1) * smoothstep(0.985, 1.0, hash(floor(p * 2.6))) * 3.0; sss = (b0 + b1) * 0.5;
  N = normalize(N0 + vec3(tn.xy * mix(1.0, 0.75, b2), 0.0));
  if (steep > 0.01) { // cliffs: bedded rock and ice falls; the low cuts of trenches and craters show firn in layers
    float cut = smoothstep(6.0, -2.0, z); Mat W = wall(4, vec3(p, z), g2, N0, 256.0); if (cut > 0.01) W = mixm(W, wall(5, vec3(p, z), g2, N0, 128.0), cut); vec3 wc = W.c, wn = normalize(W.n); float wh = W.h;
    wc *= 1.05 * (0.76 + 0.5 * vn(vec2(p.x + p.y, z * 0.7) / 70.0)); float ledge = smoothstep(0.3, 0.65, wn.z) * smoothstep(0.3, 0.6, wh); wc = mix(wc, G1.c * 0.85, ledge * 0.75);
    float bl = smoothstep(0.02, 0.1, wc.b - wc.r * 1.25); // where it is ice, not rock
    alb = mix(alb, wc, steep); N = normalize(mix(N, wn, steep)); rel = mix(rel, wh, steep); gl = mix(gl, bl * 1.6, steep); sss *= 1.0 - steep; }
  // crevasses: a wind-packed lip, blue walls that fall away to black. The mask's own slope tilts the light, so one wall is lit and the other not
  float cv = mk.r + (n3 - 0.5) * 0.12 * step(0.02, mk.r) + (vn(p / 5.0) - 0.5) * 0.06 * step(0.02, mk.r);
  if (cv > 0.03) { vec2 gm = vec2(texture(uMask, (p + vec2(2, 0) - uMR.xy) / uMR.zw).r - texture(uMask, (p - vec2(2, 0) - uMR.xy) / uMR.zw).r, texture(uMask, (p + vec2(0, 2) - uMR.xy) / uMR.zw).r - texture(uMask, (p - vec2(0, 2) - uMR.xy) / uMR.zw).r);
    float lip = smoothstep(0.08, 0.34, cv), in1 = smoothstep(0.4, 0.46, cv), deep = smoothstep(0.46, 0.86, cv); Mat C = mat(6, p / 256.0, 0.0);
    alb = mix(alb, G1.c * 0.86, lip * (1.0 - in1)); N = normalize(N + vec3(-gm * 5.0 * lip * (1.0 - in1), 0.0)); vec3 bw = mix(mix(C.c, vec3(0.1, 0.24, 0.32), 0.45), vec3(0.004, 0.014, 0.024), deep);
    alb = mix(alb, bw, in1); N = normalize(mix(N, vec3(normalize(gm + 1e-5) * 1.1 + C.n.xy * 0.5, 0.75), in1)); rel = mix(rel, 0.75 - 0.75 * deep, in1); gl = mix(gl, 0.9 * (1.0 - deep), in1); sss *= 1.0 - in1; }
  if (pool > 0.0) { // ponds of killing cold: a broken white rim, floes of slush, black open water in the middle
    Mat C = mat(7, p / 150.0, 0.0); float deep = smoothstep(0.8, 0.99, mk2.g + (n3 - 0.5) * 0.1), open = smoothstep(-0.12, 0.12, deep * 1.15 - C.h * 0.55 - 0.3), rim = 1.0 - smoothstep(0.7, 0.79, mk2.g + (n3 - 0.5) * 0.12);
    vec3 pc = mix(C.c, vec3(0.008, 0.045, 0.07), open); pc = mix(pc, vec3(0.62, 0.7, 0.76), rim * 0.8);
    alb = mix(alb, pc, pool); N = normalize(mix(N, normalize(N0 + vec3(C.n.xy * 1.1 * (1.0 - open), 0.0)), pool)); gl = mix(gl, mix(1.4, 4.0, open), pool); rel = mix(rel, mix(0.4 + 0.4 * C.h, 0.1, open), pool); em += vec3(0.0, 0.05, 0.065) * open * pool; sss *= 1.0 - pool; }
`,
  post: `  col += alb * SUNC * SUNK * sss * (clamp((dot(N, uSun) + 0.35) / 1.35, 0.0, 1.0) * sh - nd); // light seeps through snow, so its shaded side stays soft
`,
};
