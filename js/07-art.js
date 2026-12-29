/* ===================== art: ground, craters, cracks, creep, nests, rocks, aliens, sentries, area effects ===================== */
/* Everything static is drawn once into offscreen canvases per planet (buildWorldArt); per-frame code only draws what is on screen. */
const ART = { world: null, groundPat: null, crater: null, hazeWarm: null, hazeDark: null };
const LIGHT_X = -0.6, LIGHT_Y = -0.8; // light comes from the top-left

function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; }
function smoothBlob(g, cx, cy, R, radii) { // closed smooth shape through points at R*radii[i]
  const n = radii.length, px = [], py = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; px.push(cx + Math.cos(a) * R * radii[i]); py.push(cy + Math.sin(a) * R * radii[i]); }
  g.beginPath();
  g.moveTo((px[n - 1] + px[0]) / 2, (py[n - 1] + py[0]) / 2);
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; g.quadraticCurveTo(px[i], py[i], (px[i] + px[j]) / 2, (py[i] + py[j]) / 2); }
  g.closePath();
}
function smoothLine(g, pts, ox, oy, k) { // open smooth curve through flat [x,y,...] points
  k = k || 1;
  g.moveTo(ox + pts[0] * k, oy + pts[1] * k);
  for (let i = 2; i < pts.length - 2; i += 2) g.quadraticCurveTo(ox + pts[i] * k, oy + pts[i + 1] * k, ox + (pts[i] + pts[i + 2]) / 2 * k, oy + (pts[i + 1] + pts[i + 3]) / 2 * k);
  g.lineTo(ox + pts[pts.length - 2] * k, oy + pts[pts.length - 1] * k);
}
function shade(dot, pal) { // facet colour for a rock face, dot in [-1,1]
  const t = clamp(0.5 + dot * 0.5, 0, 1), d = pal.rockDark, l = pal.rockLight;
  return 'rgb(' + Math.round(lerp(d[0], l[0], t)) + ',' + Math.round(lerp(d[1], l[1], t)) + ',' + Math.round(lerp(d[2], l[2], t)) + ')';
}
function hexRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
const rgbS = (c, a) => (a == null ? 'rgb(' : 'rgba(') + Math.round(clamp(c[0], 0, 255)) + ',' + Math.round(clamp(c[1], 0, 255)) + ',' + Math.round(clamp(c[2], 0, 255)) + (a == null ? ')' : ',' + a + ')');
const mixC = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const mulC = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
function fbm(T, cells, oct, seed, gain) { // periodic value-noise fBm in [0,1] on a T×T grid (cells must divide T)
  const out = new Float32Array(T * T), r = mulberry32(seed); let amp = 1, tot = 0;
  for (let o = 0; o < oct && cells <= T; o++, cells *= 2, amp *= gain || 0.5) {
    const Lt = new Float32Array(cells * cells); for (let i = 0; i < Lt.length; i++) Lt[i] = r();
    const s = cells / T;
    for (let y = 0; y < T; y++) {
      const fy = y * s, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), r0 = (y0 % cells) * cells, r1 = ((y0 + 1) % cells) * cells;
      for (let x = 0; x < T; x++) {
        const fx = x * s, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), c0 = x0 % cells, c1 = (x0 + 1) % cells;
        const a = Lt[r0 + c0] + (Lt[r0 + c1] - Lt[r0 + c0]) * sx, b = Lt[r1 + c0] + (Lt[r1 + c1] - Lt[r1 + c0]) * sx;
        out[y * T + x] += (a + (b - a) * sy) * amp;
      }
    }
    tot += amp;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
const SH_OFF = 6000;
function softShadow(g, k, blur, dx, dy, col, path) { // blurred silhouette only (bake time): the shape is drawn far away and its shadow brought back
  g.save(); g.shadowColor = col; g.shadowBlur = Math.max(1, blur * k); g.shadowOffsetX = (SH_OFF + dx) * k; g.shadowOffsetY = dy * k;
  g.translate(-SH_OFF, 0); g.beginPath(); path(); g.fillStyle = '#000'; g.fill(); g.restore();
}
const polyLine = (g, pts, ox, oy) => { g.moveTo(ox + pts[0], oy + pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(ox + pts[i], oy + pts[i + 1]); };
const polyPath = (g, pts, ox, oy, k) => { k = k || 1; for (let i = 0; i < pts.length; i += 2) { const x = ox + pts[i] * k, y = oy + pts[i + 1] * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); };
// per-biome ground accents (moss/ochre, soot/ash, snow/ice) used by the ground texture and rock details
const BIOME_FX = {
  hive: { alt: [92, 80, 44], alt2: [128, 62, 36], fleck: [196, 170, 120], moss: [86, 104, 40] },
  ash: { alt: [96, 88, 82], alt2: [34, 32, 32], fleck: [196, 190, 182], moss: [70, 66, 62] },
  frost: { alt: [176, 190, 206], alt2: [84, 104, 126], fleck: [235, 245, 255], moss: [170, 190, 210] },
};

/* periodic Voronoi edge distance (F2 - F1) on a T×T grid of n×n jittered cells; fills out[] (pixels) */
function voronoiEdge(T, n, seed, out, wx, wy, amp) {
  const r = mulberry32(seed), px = new Float32Array(n * n), py = new Float32Array(n * n), c = T / n;
  for (let i = 0; i < n * n; i++) { px[i] = ((i % n) + 0.12 + r() * 0.76) * c; py[i] = (((i / n) | 0) + 0.12 + r() * 0.76) * c; }
  for (let y = 0; y < T; y++) {
    for (let x0 = 0; x0 < T; x0++) {
      const wi = y * T + x0, x = ((x0 + (wx ? (wx[wi] - 0.5) * amp : 0)) % T + T) % T, yy = ((y + (wy ? (wy[wi] - 0.5) * amp : 0)) % T + T) % T;
      const cx = (x / c) | 0, cy = (yy / c) | 0; let f1 = 1e9, f2 = 1e9;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        let gx = cx + ox, gy = cy + oy, sx = 0, sy = 0;
        if (gx < 0) { gx += n; sx = -T; } else if (gx >= n) { gx -= n; sx = T; }
        if (gy < 0) { gy += n; sy = -T; } else if (gy >= n) { gy -= n; sy = T; }
        const k = gy * n + gx, dx = px[k] + sx - x, dy = py[k] + sy - yy, dd = dx * dx + dy * dy;
        if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd;
      }
      out[wi] = Math.sqrt(f2) - Math.sqrt(f1);
    }
  }
  return out;
}
/* multi-octave dried-mud / frost cracks: a groove where two Voronoi cells meet (big plates and fine crazing), a lit far lip toward
   the bottom-right, strength varied by the broad noise n1 so some patches are cracked and others smooth. Runs once per biome. */
const VCRACK = { hive: [1, 0.85, [40, 20, 8]], ash: [0.8, 0.6, [12, 10, 10]], frost: [0.55, 0.45, [60, 96, 132]] };
function voronoiCracks(d, T, n1, deco, gb) {
  const wx = fbm(T, 16, 3, 931), wy = fbm(T, 16, 3, 947), wx2 = fbm(T, 32, 2, 953), wy2 = fbm(T, 32, 2, 967);
  const cfg = VCRACK[deco] || VCRACK.hive, A = voronoiEdge(T, 8, 911, new Float32Array(T * T), wx, wy, 34), B = voronoiEdge(T, 22, 922, new Float32Array(T * T), wx2, wy2, 14);
  const gr = new Float32Array(T * T);
  for (let i = 0; i < T * T; i++) {
    const patch = clamp((n1[i] - 0.36) * 3.2, 0, 1), wide = 1.2 + wx2[i] * 1.4; // crack width wanders along its length
    gr[i] = Math.max(clamp(1 - A[i] / wide, 0, 1) * cfg[0] * (0.35 + patch * 0.65), clamp(1 - B[i] / 0.95, 0, 1) * cfg[1] * patch * 0.6);
  }
  const dc = cfg[2], lt = mixC(gb, [255, 246, 226], 0.45);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const i = y * T + x, j = i * 4, g0 = gr[i], up = gr[((y + T - 1) % T) * T + ((x + T - 1) % T)], up2 = gr[((y + T - 2) % T) * T + ((x + T - 2) % T)];
    if (g0 > 0.01) { const k = g0 * 0.78; d[j] = d[j] + (dc[0] - d[j]) * k; d[j + 1] = d[j + 1] + (dc[1] - d[j + 1]) * k; d[j + 2] = d[j + 2] + (dc[2] - d[j + 2]) * k; }
    const lip = clamp(Math.max(up, up2 * 0.7) - g0 * 1.4, 0, 1) * 0.42;
    if (lip > 0.01) { d[j] += (lt[0] - d[j]) * lip; d[j + 1] += (lt[1] - d[j + 1]) * lip; d[j + 2] += (lt[2] - d[j + 2]) * lip; }
  }
}

function buildGroundPattern(pal, bf, gb, dk, lt) {
  const T = 512, gc = makeCanvas(T, T), g = gc.getContext('2d'), r = mulberry32(7);
  { // multi-octave base: broad light/dark, a biome accent (moss, soot, fresh snow), fine grain and per-pixel noise
    const n1 = fbm(T, 4, 6, 101), n2 = fbm(T, 8, 4, 202), n3 = fbm(T, 64, 3, 303, 0.6), id = g.createImageData(T, T), d = id.data, rr = mulberry32(404);
    for (let i = 0, j = 0; i < T * T; i++, j += 4) {
      const v = (n1[i] - 0.5) * 2.4, a1 = clamp((n2[i] - 0.56) * 6, 0, 1), a2 = clamp((0.44 - n2[i]) * 6, 0, 1), gr = (n3[i] - 0.5) * 2;
      const l = 1 + v * 0.11 + gr * 0.075 + (rr() - 0.5) * 0.09;
      const c0 = gb[0] + (bf.alt[0] - gb[0]) * a1 * 0.55 + (bf.alt2[0] - gb[0]) * a2 * 0.4, c1 = gb[1] + (bf.alt[1] - gb[1]) * a1 * 0.55 + (bf.alt2[1] - gb[1]) * a2 * 0.4, c2 = gb[2] + (bf.alt[2] - gb[2]) * a1 * 0.55 + (bf.alt2[2] - gb[2]) * a2 * 0.4;
      d[j] = c0 * l; d[j + 1] = c1 * l; d[j + 2] = c2 * l; d[j + 3] = 255;
    }
    voronoiCracks(d, T, n1, pal.deco, gb);
    g.putImageData(id, 0, 0);
  }
  const wrap = (x, y, s, fn) => { for (let ox = -T; ox <= T; ox += T) for (let oy = -T; oy <= T; oy += T) { if (x + ox + s < 0 || x + ox - s > T || y + oy + s < 0 || y + oy - s > T) continue; fn(x + ox, y + oy); } };
  for (let i = 0; i < 700; i++) { // soft blotches
    const x = r() * T, y = r() * T, s = 3 + r() * r() * 30;
    g.fillStyle = r() < 0.5 ? dk + (0.03 + r() * 0.06) + ')' : lt + (0.02 + r() * 0.05) + ')';
    wrap(x, y, s, (px, py) => { g.beginPath(); g.arc(px, py, s, 0, TAU); g.fill(); });
  }
  for (let i = 0; i < 3200; i++) { g.fillStyle = r() < 0.55 ? dk + '.32)' : lt + '.22)'; g.fillRect(r() * T, r() * T, 1 + r() * 1.5, 1 + r() * 1.5); }
  g.lineCap = 'round';
  for (let i = 0; i < 46; i++) { // hairline cracks with depth: dark groove, lit lower lip
    let x = r() * T, y = r() * T, a = r() * TAU; const pts = [x, y];
    for (let k = 2 + ((r() * 4) | 0); k > 0; k--) { a += (r() - 0.5) * 1.2; const l = 6 + r() * 16; x += Math.cos(a) * l; y += Math.sin(a) * l; pts.push(x, y); }
    wrap(pts[0], pts[1], 70, (px, py) => {
      const ox = px - pts[0], oy = py - pts[1];
      g.beginPath(); polyLine(g, pts, ox + 0.8, oy + 0.9); g.strokeStyle = lt + '.18)'; g.lineWidth = 1; g.stroke();
      g.beginPath(); polyLine(g, pts, ox, oy); g.strokeStyle = dk + '.4)'; g.lineWidth = 1.1; g.stroke();
    });
  }
  for (let i = 0; i < 260; i++) { // grit: tiny lit stones
    const x = r() * T, y = r() * T, s = 0.7 + r() * 1.6;
    wrap(x, y, s + 2, (px, py) => { g.fillStyle = dk + '.45)'; g.beginPath(); g.arc(px + 0.6, py + 0.8, s, 0, TAU); g.fill(); g.fillStyle = r() < 0.5 ? lt + '.55)' : rgbS(mixC(gb, bf.fleck, 0.35), 0.6); g.beginPath(); g.arc(px, py, s * 0.8, 0, TAU); g.fill(); });
  }
  if (pal.deco === 'frost') { // wind streaks and ice sparkle
    g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1.2;
    for (let i = 0; i < 90; i++) { const x = r() * T, y = r() * T, l = 14 + r() * 40; wrap(x, y, l, (px, py) => { g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(0.25) * l, py + Math.sin(0.25) * l); g.stroke(); }); }
    for (let i = 0; i < 500; i++) { g.fillStyle = 'rgba(255,255,255,' + (0.5 + r() * 0.5) + ')'; g.fillRect(r() * T, r() * T, 1, 1); }
  } else if (pal.deco === 'ash') { // charcoal flecks and pale ash dust
    for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.6 ? 'rgba(18,16,16,.45)' : 'rgba(200,196,190,.18)'; g.fillRect(r() * T, r() * T, 1 + r(), 1 + r()); }
  } else { // dry fibres
    g.lineWidth = 0.8;
    for (let i = 0; i < 260; i++) { const x = r() * T, y = r() * T, a = r() * TAU, l = 3 + r() * 6; g.strokeStyle = r() < 0.5 ? 'rgba(200,180,110,.3)' : 'rgba(60,40,18,.28)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  }
  return ctx.createPattern(gc, 'repeat');
}

/* ground texture, crater sprite and haze blobs, rebuilt for each biome */
function buildSprites(pal) {
  if (ART.pal === pal) return;
  ART.pal = pal;
  const bf = BIOME_FX[pal.deco] || BIOME_FX.hive;
  const gb = hexRgb(pal.ground), dk = 'rgba(' + Math.round(gb[0] * 0.45) + ',' + Math.round(gb[1] * 0.45) + ',' + Math.round(gb[2] * 0.45) + ',', lt = 'rgba(' + Math.min(255, Math.round(gb[0] * 1.35 + 20)) + ',' + Math.min(255, Math.round(gb[1] * 1.35 + 20)) + ',' + Math.min(255, Math.round(gb[2] * 1.35 + 20)) + ',';
  ART.groundPat = null;
  ART.makeGround = () => buildGroundPattern(pal, bf, gb, dk, lt);
  { // macro layers for the tiles: broad overlay light/dark (period ~3000 units) and a biome tint (period ~2300)
    const M = 256, mc = makeCanvas(M, M), m = mc.getContext('2d'), nm = fbm(M, 4, 5, 505), id = m.createImageData(M, M), d = id.data;
    for (let i = 0, j = 0; i < M * M; i++, j += 4) { const v = clamp(128 + (nm[i] - 0.5) * 300, 0, 255); d[j] = d[j + 1] = d[j + 2] = v; d[j + 3] = 255; }
    m.putImageData(id, 0, 0); ART.macroPat = ctx.createPattern(mc, 'repeat'); ART.macroPat.setTransform(new DOMMatrix([12, 0, 0, 12, 0, 0]));
    const tc = makeCanvas(M, M), tg = tc.getContext('2d'), nt = fbm(M, 8, 4, 606), id2 = tg.createImageData(M, M), d2 = id2.data, tcol = bf.moss;
    for (let i = 0, j = 0; i < M * M; i++, j += 4) { d2[j] = tcol[0]; d2[j + 1] = tcol[1]; d2[j + 2] = tcol[2]; d2[j + 3] = clamp((nt[i] - 0.55) * 900, 0, 95); }
    tg.putImageData(id2, 0, 0); ART.tintPat = ctx.createPattern(tc, 'repeat'); ART.tintPat.setTransform(new DOMMatrix([9, 0, 0, 9, 0, 0]));
  }
  // crater: light jagged rim, dark bowl lit on the far (bottom-right) wall
  ART.craters = [11, 23, 37, 51].map((seed, vi) => { // 4 variants: different rims, bowl depth and wall shading
    const C = 256, cc = makeCanvas(C, C), c = cc.getContext('2d'), cr = mulberry32(seed);
    const rim = [], nr = 22 + vi * 4, jag = 0.08 + vi * 0.025; for (let i = 0; i < nr; i++) rim.push(0.95 - jag / 2 + cr() * jag);
    smoothBlob(c, 128, 128, 118, rim); c.fillStyle = 'rgba(20,16,12,.25)'; c.fill();
    smoothBlob(c, 124, 124, 114, rim); c.fillStyle = pal.rim; c.fill();
    const br = 88 + cr() * 10, ox = (cr() - 0.5) * 10, oy = (cr() - 0.5) * 10;
    const bowl = c.createRadialGradient(112 + ox, 112 + oy, 6, 128, 128, br + 4);
    bowl.addColorStop(0, pal.bowl[0]); bowl.addColorStop(0.5 + vi * 0.06, pal.bowl[1]); bowl.addColorStop(1, pal.bowl[2]);
    smoothBlob(c, 128, 128, br, rim.map(v => v * 0.98)); c.fillStyle = bowl; c.fill();
    c.globalAlpha = 0.3 + vi * 0.05; c.fillStyle = 'rgba(10,8,6,1)'; c.beginPath(); c.arc(116, 116, br - 14, Math.PI * 0.9, Math.PI * 1.75); c.arc(128, 128, br, Math.PI * 1.75, Math.PI * 0.9, true); c.fill(); c.globalAlpha = 1;
    if (vi & 1) { c.strokeStyle = 'rgba(10,8,6,.3)'; c.lineWidth = 1.5; for (let i = 0; i < 6; i++) { const a = cr() * TAU, d0 = br * 0.35; c.beginPath(); c.moveTo(128 + Math.cos(a) * d0, 128 + Math.sin(a) * d0); c.lineTo(128 + Math.cos(a + 0.15) * br * 0.85, 128 + Math.sin(a + 0.15) * br * 0.85); c.stroke(); } } // fracture lines in the bowl
    for (let i = 0; i < 40; i++) { const a = cr() * TAU, d = 100 + cr() * 18; c.fillStyle = cr() < 0.5 ? dk + '.5)' : lt + '.5)'; c.fillRect(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2, 2); }
    return cc;
  });
  ART.crater = ART.craters[0];
  const blob = (rgb) => { const b = makeCanvas(128, 128), bg = b.getContext('2d'), gr = bg.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(' + rgb + ',1)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)'); bg.fillStyle = gr; bg.fillRect(0, 0, 128, 128); return b; };
  ART.hazeWarm = blob(pal.haze); ART.hazeDark = blob('22,20,18'); ART.hazeTint = blob(pal.hazeDark); ART.snow = blob('246,250,255');
  ART.rubble = ['rgb(' + pal.rockDark.join(',') + ')', 'rgb(' + pal.rockLight.map(v => Math.min(255, v * 1.12 + 10)).join(',') + ')', rgbS(mixC(pal.rockDark, pal.rockLight, 0.55))];
  // bug holes: lumpy organic mound (lobes lit from the top-left), contact shadow, a ring of pale inward spines and a deep wet throat.
  // Drawn unrotated so the light stays consistent; 3 variants. ART.mound is the same mound without a throat (spore tower).
  const flesh = pal.creep ? [92, 46, 110] : mixC(hexRgb(pal.dirt), [120, 60, 50], 0.35), dirt = pal.creep ? mixC(hexRgb(pal.dirt), [80, 40, 96], 0.5) : hexRgb(pal.dirt);
  const bakeHole = (seed, throat) => {
    const U = 80, K = 3, c = makeCanvas(U * K, U * K), m = c.getContext('2d'), mr = mulberry32(seed), C = U / 2;
    m.scale(K, K);
    const ao = m.createRadialGradient(C + 3, C + 4, 14, C + 3, C + 4, 38); ao.addColorStop(0, 'rgba(8,4,2,.6)'); ao.addColorStop(0.6, 'rgba(8,4,2,.25)'); ao.addColorStop(1, 'rgba(8,4,2,0)');
    m.fillStyle = ao; m.beginPath(); m.arc(C + 3, C + 4, 38, 0, TAU); m.fill();
    const nl = 11, lobes = [];
    for (let i = 0; i < nl; i++) { const a = (i / nl) * TAU + mr() * 0.3, d = 19 + mr() * 4, s = 8 + mr() * 4; lobes.push([C + Math.cos(a) * d, C + Math.sin(a) * d, s]); }
    lobes.sort((p, q) => (p[0] + p[1]) - (q[0] + q[1])).reverse(); // far (bottom-right) first so the lit ones overlap
    for (const [x, y, s] of lobes) { m.fillStyle = 'rgba(10,6,2,.35)'; m.beginPath(); m.arc(x + 1.5, y + 2, s, 0, TAU); m.fill(); }
    for (const [x, y, s] of lobes) {
      const lg = m.createRadialGradient(x - s * 0.4, y - s * 0.45, s * 0.1, x, y, s);
      lg.addColorStop(0, rgbS(mixC(dirt, [255, 236, 200], 0.38))); lg.addColorStop(0.55, rgbS(dirt)); lg.addColorStop(1, rgbS(mulC(dirt, 0.55)));
      m.fillStyle = lg; m.beginPath(); m.arc(x, y, s, 0, TAU); m.fill();
    }
    for (let i = 0; i < 90; i++) { const a = mr() * TAU, d = 12 + mr() * 18; m.fillStyle = mr() < 0.5 ? 'rgba(20,12,4,.35)' : 'rgba(255,240,210,.25)'; m.fillRect(C + Math.cos(a) * d, C + Math.sin(a) * d, 0.8, 0.8); }
    if (!throat) return c;
    // fleshy inner lip
    const lip = m.createRadialGradient(C, C, 8, C, C, 16); lip.addColorStop(0, rgbS(mulC(flesh, 0.5))); lip.addColorStop(0.7, rgbS(flesh)); lip.addColorStop(1, rgbS(mulC(flesh, 0.7)));
    m.fillStyle = lip; m.beginPath(); m.ellipse(C, C, 16, 14, 0, 0, TAU); m.fill();
    // throat: black at the centre, a lit far wall at the bottom-right
    const th = m.createRadialGradient(C - 2, C - 2, 1, C, C, 12); th.addColorStop(0, '#000'); th.addColorStop(0.6, '#0e0604'); th.addColorStop(1, rgbS(mulC(flesh, 0.35)));
    m.fillStyle = th; m.beginPath(); m.ellipse(C, C, 12, 10.5, 0, 0, TAU); m.fill();
    m.strokeStyle = 'rgba(255,200,170,.25)'; m.lineWidth = 1.2; m.beginPath(); m.ellipse(C, C, 10.5, 9, 0, 0.1, 1.5); m.stroke();
    for (let i = 0; i < 9; i++) { // spines curving inwards, pale chitin with a dark side
      const a = (i / 9) * TAU + mr() * 0.3, r0 = 17 + mr() * 3, r1 = 8 + mr() * 3, bw = 0.22, x0 = C + Math.cos(a - bw) * r0, y0 = C + Math.sin(a - bw) * r0, x1 = C + Math.cos(a + bw) * r0, y1 = C + Math.sin(a + bw) * r0, tx = C + Math.cos(a + 0.25) * r1, ty = C + Math.sin(a + 0.25) * r1;
      m.fillStyle = 'rgba(0,0,0,.4)'; m.beginPath(); m.moveTo(x0 + 1, y0 + 1.3); m.quadraticCurveTo(C + Math.cos(a) * (r0 - 3) + 1, C + Math.sin(a) * (r0 - 3) + 1.3, tx + 1, ty + 1.3); m.lineTo(x1 + 1, y1 + 1.3); m.fill();
      m.fillStyle = '#e8dcc0'; m.beginPath(); m.moveTo(x0, y0); m.quadraticCurveTo(C + Math.cos(a) * (r0 - 3), C + Math.sin(a) * (r0 - 3), tx, ty); m.lineTo(x1, y1); m.fill();
      m.strokeStyle = 'rgba(90,60,40,.6)'; m.lineWidth = 0.6; m.stroke();
    }
    return c;
  };
  ART.holes = [13, 29, 47].map(sd => bakeHole(sd, true)); ART.mound = bakeHole(61, false);
  const bulb = (dead) => { // spore bulb: veined glossy sphere
    const U = 26, K = 3, c = makeCanvas(U * K, U * K), m = c.getContext('2d'), C = U / 2; m.scale(K, K);
    const bg = m.createRadialGradient(C - 3, C - 4, 1, C, C, 11); if (dead) { bg.addColorStop(0, '#7a7a52'); bg.addColorStop(1, '#2e2e1a'); } else { bg.addColorStop(0, '#eaff9a'); bg.addColorStop(0.45, '#8cba2c'); bg.addColorStop(1, '#2e4a10'); }
    m.fillStyle = bg; m.beginPath(); m.arc(C, C, 11, 0, TAU); m.fill();
    m.strokeStyle = dead ? 'rgba(30,30,16,.6)' : 'rgba(40,70,10,.55)'; m.lineWidth = 0.8;
    for (let i = 0; i < 6; i++) { const a = i * 1.05; m.beginPath(); m.moveTo(C + Math.cos(a) * 2, C + Math.sin(a) * 2); m.quadraticCurveTo(C + Math.cos(a + 0.4) * 7, C + Math.sin(a + 0.4) * 7, C + Math.cos(a + 0.2) * 10.5, C + Math.sin(a + 0.2) * 10.5); m.stroke(); }
    m.fillStyle = 'rgba(255,255,240,' + (dead ? 0.2 : 0.65) + ')'; m.beginPath(); m.ellipse(C - 4, C - 5, 3.2, 1.8, -0.6, 0, TAU); m.fill();
    return c;
  };
  ART.bulb = bulb(false); ART.bulbDead = bulb(true);
}

/* per-planet: creep canvases around nests, rock facet colours */
function buildWorldArt(w) {
  const pal = w.pal;
  buildSprites(pal);
  ART.world = w; GT.w = null; RS.list.length = 0; // baked ground tiles and rock sprites are stale
  for (const n of w.nests) {
    if (n.fab) bakeFabPad(n, pal); else if (n.spire) bakeSpirePad(n, pal); else if (!pal.creep) bakeNestDirt(n, pal); else bakeCreep(n, pal);
  }
  for (const rk of w.rocks) { // facet colours from the light direction
    const n = rk.out.length / 2; rk.faces = [];
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, mx = (rk.out[i * 2] + rk.out[j * 2]) / 2, my = (rk.out[i * 2 + 1] + rk.out[j * 2 + 1]) / 2, ml = Math.hypot(mx, my) || 1;
      rk.faces.push(shade((mx / ml) * LIGHT_X + (my / ml) * LIGHT_Y, pal));
    }
    const rr = mulberry32(rk.seed || 1); rk.det = null;
    if (pal.deco === 'hive') { rk.det = []; for (let j = 0, nj = 2 + ((rr() * 2) | 0); j < nj; j++) rk.det.push(-rk.r * 0.05 + j * rk.r * (0.22 + rr() * 0.1), (rr() - 0.5) * 0.35); } // strata: y offset, slope
    else if (pal.deco === 'ash' && rk.crack) { const t = rk.top, m = t.length / 2, i0 = (rr() * m) | 0, i1 = (i0 + ((m / 2) | 0)) % m, pts = []; for (let k = 0; k <= 5; k++) { const f = k / 5, j = (rr() - 0.5) * rk.r * 0.12; pts.push(lerp(t[i0 * 2], t[i1 * 2], f) * 0.85 + j, lerp(t[i0 * 2 + 1], t[i1 * 2 + 1], f) * 0.85 + j); } rk.det = pts; } // glowing fissure across the top
    else if (pal.deco === 'frost') rk.det = [-rk.r * (0.2 + rr() * 0.1), -rk.r * (0.24 + rr() * 0.08), rk.r * (0.42 + rr() * 0.12)]; // snow cap centre + radius
  }
}

function bakeEgg(g, ex, ey, a, s, creep) { // glossy egg with veins and a shadow
  g.fillStyle = 'rgba(0,0,0,.38)'; g.beginPath(); g.ellipse(ex + 2.2, ey + 3, s * 0.8, s, a, 0, TAU); g.fill();
  const eg = g.createRadialGradient(ex - s * 0.3, ey - s * 0.4, 0.5, ex, ey, s * 1.05);
  if (creep) { eg.addColorStop(0, '#ffd2a8'); eg.addColorStop(0.5, '#d07a42'); eg.addColorStop(1, '#6a2a14'); } else { eg.addColorStop(0, '#fffbe0'); eg.addColorStop(0.55, '#e0cc8a'); eg.addColorStop(1, '#8a7240'); }
  g.fillStyle = eg; g.beginPath(); g.ellipse(ex, ey, s * 0.75, s, a, 0, TAU); g.fill();
  g.strokeStyle = creep ? 'rgba(120,30,40,.45)' : 'rgba(150,90,60,.4)'; g.lineWidth = 0.6; g.beginPath();
  for (let k = 0; k < 3; k++) { const b = a + k * 2.1; g.moveTo(ex + Math.cos(b) * s * 0.2, ey + Math.sin(b) * s * 0.2); g.quadraticCurveTo(ex + Math.cos(b + 0.5) * s * 0.5, ey + Math.sin(b + 0.5) * s * 0.6, ex + Math.cos(b + 0.3) * s * 0.7, ey + Math.sin(b + 0.3) * s * 0.85); }
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,.65)'; g.beginPath(); g.ellipse(ex - s * 0.28, ey - s * 0.4, s * 0.22, s * 0.13, -0.7, 0, TAU); g.fill();
}
function nestTendrils(g, c, rr, R, cnt, dark, mid, hi) { // tapered fleshy roots radiating from the nest
  g.lineCap = 'round';
  for (let i = 0; i < cnt; i++) {
    let a = rr() * TAU, x = Math.cos(a) * 16, y = Math.sin(a) * 16, va = (rr() - 0.5) * 0.12; const pts = [x, y], L = R * (0.6 + rr() * 0.4);
    while (Math.hypot(x, y) < L && pts.length < 80) { va = clamp(va + (rr() - 0.5) * 0.08, -0.14, 0.14); a += va; x += Math.cos(a) * 7; y += Math.sin(a) * 7; pts.push(x, y); }
    const w0 = 4 + rr() * 4;
    for (let pass = 0; pass < 3; pass++) for (let k = 0; k < pts.length - 2; k += 2) { // taper: segment widths shrink outwards
      const f = 1 - k / pts.length, wd = w0 * f * (pass === 0 ? 1.6 : pass === 1 ? 1 : 0.3);
      g.beginPath(); g.moveTo(c + pts[k] - (pass === 2 ? wd : 0), c + pts[k + 1] - (pass === 2 ? wd : 0)); g.lineTo(c + pts[k + 2] - (pass === 2 ? wd : 0), c + pts[k + 3] - (pass === 2 ? wd : 0));
      g.strokeStyle = pass === 0 ? dark : pass === 1 ? mid : hi; g.lineWidth = Math.max(0.5, wd); g.stroke();
    }
  }
}
/* glowing green organic webbing over a bug nest (baked): sagging silk strands between the holes, radial guy lines out to the
   dirt, knotted nodes and wet beads. c = canvas centre (the nest), so hole positions are relative to n.x, n.y. */
function bakeNestWeb(g, n, c, rr, R, cold) {
  const H = n.holes.map(h => [h.x - n.x, h.y - n.y]), dark = cold ? 'rgba(20,40,30,.32)' : 'rgba(22,34,8,.32)', mid = cold ? 'rgba(120,220,170,.38)' : 'rgba(140,230,70,.4)', hi = cold ? 'rgba(220,255,240,.5)' : 'rgba(225,255,170,.55)';
  const strand = (x0, y0, x1, y1, sag, w) => {
    const mx = (x0 + x1) / 2 + (y1 - y0) * sag * 0.25, my = (y0 + y1) / 2 - (x1 - x0) * sag * 0.25 + Math.abs(sag) * 10;
    for (let pass = 0; pass < 3; pass++) { g.beginPath(); g.moveTo(c + x0 + (pass === 0 ? 1 : 0), c + y0 + (pass === 0 ? 1.4 : 0)); g.quadraticCurveTo(c + mx + (pass === 0 ? 1 : 0), c + my + (pass === 0 ? 1.4 : 0), c + x1 + (pass === 0 ? 1 : 0), c + y1 + (pass === 0 ? 1.4 : 0));
      g.strokeStyle = pass === 0 ? dark : pass === 1 ? mid : hi; g.lineWidth = pass === 0 ? w * 1.8 : pass === 1 ? w : w * 0.35; g.stroke(); }
  };
  g.lineCap = 'round';
  for (let i = 0; i < H.length; i++) for (let j = i + 1; j < H.length; j++) { // hole to hole: two or three sagging strands each
    const d = Math.hypot(H[i][0] - H[j][0], H[i][1] - H[j][1]); if (d > 150) continue;
    for (let k = 0; k < 2 + ((rr() * 2) | 0); k++) strand(H[i][0] + (rr() - 0.5) * 10, H[i][1] + (rr() - 0.5) * 10, H[j][0] + (rr() - 0.5) * 10, H[j][1] + (rr() - 0.5) * 10, (rr() - 0.5) * 1.6, 0.5 + rr() * 0.7);
  }
  const knots = [];
  for (const [hx, hy] of H) { // a spider-web around each hole: guy lines fanning out, then sagging rings threaded between them
    const sp = []; for (let k = 0; k < 13; k++) sp.push([rr() * TAU, 30 + rr() * (R * 0.42)]); sp.sort((p, q) => p[0] - q[0]);
    for (const [a, l] of sp) { const x1 = hx + Math.cos(a) * l, y1 = hy + Math.sin(a) * l; strand(hx + Math.cos(a) * 12, hy + Math.sin(a) * 12, x1, y1, (rr() - 0.5) * 0.6, 0.35 + rr() * 0.6); knots.push([x1, y1]); }
    for (const f of [0.32, 0.5, 0.72]) for (let k = 0; k < sp.length; k++) {
      const p = sp[k], q = sp[(k + 1) % sp.length], gap = ((q[0] - p[0]) + TAU) % TAU; if (gap > 1.3 || rr() < 0.2) continue;
      const lp = Math.max(18, p[1] * f), lq = Math.max(18, q[1] * f); strand(hx + Math.cos(p[0]) * lp, hy + Math.sin(p[0]) * lp, hx + Math.cos(q[0]) * lq, hy + Math.sin(q[0]) * lq, 0.35, 0.3 + rr() * 0.3);
    }
  }
  for (const [x, y] of knots) if (rr() < 0.6) { // anchor knots: a small glossy bead of resin
    const sz = 0.8 + rr() * 1.4; g.fillStyle = dark; g.beginPath(); g.arc(c + x + 0.6, c + y + 0.9, sz, 0, TAU); g.fill();
    g.fillStyle = mid; g.beginPath(); g.arc(c + x, c + y, sz, 0, TAU); g.fill(); g.fillStyle = hi; g.beginPath(); g.arc(c + x - sz * 0.3, c + y - sz * 0.35, sz * 0.4, 0, TAU); g.fill();
  }
  n.sacs = []; // spore sacs hung in the web (drawn live, pulsing)
  for (let k = 0; k < Math.min(10, 3 + H.length * 1.5); k++) { const h = H[(rr() * H.length) | 0], a = rr() * TAU, d = 22 + rr() * 50; n.sacs.push({ x: n.x + h[0] + Math.cos(a) * d, y: n.y + h[1] + Math.sin(a) * d, s: 4 + rr() * 4, ph: rr() * TAU }); }
}
/* ash worlds: a living purple creep membrane with cells, pustules, dark-lined glowing veins, tendrils and egg clusters */
function bakeCreep(n, pal) {
  const K = 1.25, R = n.creepR, S = (R * 1.1 + 30) * 2, cv2 = makeCanvas(S * K, S * K), g = cv2.getContext('2d'), rr = mulberry32((n.x * 7 + n.y) | 0), c = S / 2;
  g.scale(K, K);
  for (let i = 0; i < 40; i++) { const a = rr() * TAU, d = R * (0.95 + rr() * 0.12), s = 6 + rr() * 14; g.fillStyle = 'rgba(70,30,90,.22)'; g.beginPath(); g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, s, 0, TAU); g.fill(); } // ragged spread
  smoothBlob(g, c, c, R + 10, n.creepEdge); g.fillStyle = 'rgba(60,24,80,.3)'; g.fill();
  smoothBlob(g, c, c, R, n.creepEdge);
  const gr = g.createRadialGradient(c, c, 20, c, c, R);
  gr.addColorStop(0, '#51246a'); gr.addColorStop(0.6, '#341648'); gr.addColorStop(1, '#25102f');
  g.fillStyle = gr; g.fill();
  g.save(); g.clip();
  for (let i = 0; i < 220; i++) { const a = rr() * TAU, d = rr() * R, s = 4 + rr() * 22; g.fillStyle = rr() < 0.5 ? 'rgba(100,46,130,.12)' : 'rgba(10,0,18,.16)'; g.beginPath(); g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, s, 0, TAU); g.fill(); }
  for (let i = 0; i < 520; i++) { // membrane cells: dark core, lit upper-left rim
    const a = rr() * TAU, d = Math.sqrt(rr()) * R, x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, s = 3 + rr() * 6;
    g.fillStyle = 'rgba(16,4,24,.25)'; g.beginPath(); g.arc(x + 0.8, y + 1, s, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(170,110,215,.16)'; g.lineWidth = 1; g.beginPath(); g.arc(x, y, s, Math.PI * 0.9, Math.PI * 1.8); g.stroke();
  }
  nestTendrils(g, c, rr, R * 0.95, 10, 'rgba(14,4,22,.55)', 'rgba(96,44,120,.9)', 'rgba(200,150,235,.45)');
  for (let i = 0; i < 40; i++) { // glossy pustules
    const a = rr() * TAU, d = 30 + rr() * (R - 40), x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, s = 2 + rr() * 4.5;
    g.fillStyle = 'rgba(10,0,16,.4)'; g.beginPath(); g.arc(x + 1, y + 1.4, s, 0, TAU); g.fill();
    const pg = g.createRadialGradient(x - s * 0.35, y - s * 0.4, 0.3, x, y, s); pg.addColorStop(0, '#e4b6ff'); pg.addColorStop(0.5, '#8a4ab0'); pg.addColorStop(1, '#3a1650');
    g.fillStyle = pg; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill();
  }
  g.restore();
  // raised lip: dark inner shadow on the far side, light rim on the near side
  smoothBlob(g, c, c, R, n.creepEdge); g.strokeStyle = pal.creepRim; g.lineWidth = 5; g.stroke();
  smoothBlob(g, c + 1.5, c + 2, R, n.creepEdge); g.strokeStyle = 'rgba(10,0,16,.35)'; g.lineWidth = 2; g.stroke();
  smoothBlob(g, c - 1, c - 1.2, R, n.creepEdge); g.strokeStyle = 'rgba(200,150,240,.35)'; g.lineWidth = 1.4; g.stroke();
  g.lineCap = 'round';
  for (const v of n.veins) { // glowing veins in dark grooves
    g.beginPath(); smoothLine(g, v, c, c); g.strokeStyle = 'rgba(8,0,14,.55)'; g.lineWidth = 6; g.stroke();
    g.beginPath(); smoothLine(g, v, c, c); g.strokeStyle = 'rgba(' + pal.vein + ',.14)'; g.lineWidth = 11; g.stroke();
    g.beginPath(); smoothLine(g, v, c, c); g.strokeStyle = 'rgba(' + pal.vein + ',.75)'; g.lineWidth = 2.4; g.stroke();
    g.beginPath(); smoothLine(g, v, c, c); g.strokeStyle = 'rgba(220,255,250,.6)'; g.lineWidth = 0.8; g.stroke();
    for (let k = 4; k < v.length - 2; k += 4) if (rr() < 0.6) { const a = Math.atan2(v[k + 1], v[k]) + (rr() < 0.5 ? 1 : -1) * (0.5 + rr() * 0.6), l = 12 + rr() * 16; g.beginPath(); g.moveTo(c + v[k], c + v[k + 1]); g.lineTo(c + v[k] + Math.cos(a) * l, c + v[k + 1] + Math.sin(a) * l); g.strokeStyle = 'rgba(' + pal.vein + ',.45)'; g.lineWidth = 1.1; g.stroke(); }
  }
  bakeNestWeb(g, n, c, rr, R, false);
  for (const e of n.eggs) for (let k = 0; k < 3; k++) { const a = e.rot + k * 2.1; bakeEgg(g, c + e.x + Math.cos(a) * 7, c + e.y + Math.sin(a) * 7, a, 8.5, true); }
  n.creepCv = cv2; n.creepS = S;
}
/* hive and frost worlds: the nest sits in churned, stained dirt with fleshy roots, chitin shards, slime and pale egg clusters */
function bakeNestDirt(n, pal) {
  const K = 1.25, R = 160, S = (R + 30) * 2, cv2 = makeCanvas(S * K, S * K), g = cv2.getContext('2d'), rr = mulberry32((n.x * 7 + n.y) | 0), c = S / 2, dirt = hexRgb(pal.dirt), frost = pal.deco === 'frost';
  g.scale(K, K);
  smoothBlob(g, c, c, R, n.creepEdge);
  const gr = g.createRadialGradient(c, c, 10, c, c, R);
  gr.addColorStop(0, rgbS(mulC(dirt, 0.4), 0.98)); gr.addColorStop(0.5, rgbS(mulC(dirt, 0.65), 0.92)); gr.addColorStop(0.82, rgbS(mulC(dirt, 0.75), 0.8)); gr.addColorStop(1, rgbS(dirt, 0));
  g.fillStyle = gr; g.fill();
  for (let i = 0; i < 26; i++) { const a = rr() * TAU, d = R * (0.2 + rr() * 0.6), s = 10 + rr() * 26; g.fillStyle = rr() < 0.6 ? 'rgba(20,10,4,.12)' : 'rgba(110,50,30,.1)'; g.beginPath(); g.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, s, 0, TAU); g.fill(); } // stains
  g.lineCap = 'round';
  for (let i = 0; i < 18; i++) { // radial furrows: groove + lit lip
    let a = rr() * TAU, d = 30; const pts = [Math.cos(a) * d, Math.sin(a) * d];
    while (d < R * 0.85) { d += 12 + rr() * 16; a += (rr() - 0.5) * 0.5; pts.push(Math.cos(a) * d, Math.sin(a) * d); }
    g.beginPath(); polyLine(g, pts, c + 1, c + 1.3); g.strokeStyle = 'rgba(255,230,190,.12)'; g.lineWidth = 1.4; g.stroke();
    g.beginPath(); polyLine(g, pts, c, c); g.strokeStyle = 'rgba(16,8,4,.42)'; g.lineWidth = 1.6; g.stroke();
  }
  nestTendrils(g, c, rr, R * 0.75, 8, 'rgba(14,6,2,.45)', frost ? 'rgba(96,58,62,.9)' : 'rgba(110,56,40,.9)', 'rgba(255,200,170,.3)');
  for (let i = 0; i < 70; i++) { // dirt clods
    const a = rr() * TAU, d = R * (0.12 + rr() * 0.7), x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, s = 1.5 + rr() * 3.5;
    g.fillStyle = 'rgba(10,6,2,.4)'; g.beginPath(); g.arc(x + s * 0.4, y + s * 0.5, s, 0, TAU); g.fill();
    g.fillStyle = rgbS(mulC(dirt, 0.9)); g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill();
    g.fillStyle = rgbS(mixC(dirt, [255, 236, 200], 0.35)); g.beginPath(); g.arc(x - s * 0.3, y - s * 0.35, s * 0.5, 0, TAU); g.fill();
  }
  for (let i = 0; i < 14; i++) { // pale chitin shards
    const a = rr() * TAU, d = R * (0.2 + rr() * 0.55), x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, s = 3 + rr() * 4, ro = rr() * TAU;
    g.save(); g.translate(x, y); g.rotate(ro);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(-s + 1, 1.5); g.quadraticCurveTo(1, -s * 0.6 + 1.5, s + 1, 1.5); g.quadraticCurveTo(1, s * 0.2 + 1.5, -s + 1, 1.5); g.fill();
    g.fillStyle = '#c8a46a'; g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * 0.6, s, 0); g.quadraticCurveTo(0, s * 0.2, -s, 0); g.fill();
    g.strokeStyle = 'rgba(255,240,200,.6)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-s * 0.6, -s * 0.15); g.quadraticCurveTo(0, -s * 0.45, s * 0.6, -s * 0.15); g.stroke();
    g.restore();
  }
  // slime: a wet, glossy sheen around the centre
  for (let i = 0; i < 6; i++) { const a = rr() * TAU, d = 20 + rr() * 50, x = c + Math.cos(a) * d, y = c + Math.sin(a) * d, s = 8 + rr() * 12;
    g.fillStyle = frost ? 'rgba(60,40,50,.45)' : 'rgba(70,36,10,.45)'; g.beginPath(); g.ellipse(x, y, s, s * 0.7, a, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,230,190,.22)'; g.beginPath(); g.ellipse(x - s * 0.3, y - s * 0.3, s * 0.4, s * 0.15, -0.6, 0, TAU); g.fill(); }
  if (frost) for (let i = 0; i < 160; i++) { const a = rr() * TAU, d = R * (0.5 + rr() * 0.45); g.fillStyle = 'rgba(240,248,255,.5)'; g.fillRect(c + Math.cos(a) * d, c + Math.sin(a) * d, 1.4, 1.4); } // frost dusting at the edge
  for (let i = 0; i < 260; i++) { const a = rr() * TAU, d = rr() * R * 0.9; g.fillStyle = rr() < 0.5 ? 'rgba(20,12,6,.25)' : 'rgba(255,240,210,.12)'; g.fillRect(c + Math.cos(a) * d, c + Math.sin(a) * d, 1.6, 1.6); }
  bakeNestWeb(g, n, c, rr, R, frost);
  for (const e of n.eggs) for (let k = 0; k < 4; k++) { const a = e.rot + k * 1.6; bakeEgg(g, c + e.x * 0.6 + Math.cos(a) * 7, c + e.y * 0.6 + Math.sin(a) * 7, a, 7.5, false); }
  n.creepCv = cv2; n.creepS = S;
}

/* ---------- ground layer: texture, haze, craters, cracks, pools, bones, maws, creep ---------- */
/* ---------- baked ground tiles ----------
   The static ground (pattern, haze blobs, pebbles, craters) is drawn once into 256-unit world tiles and reused; only
   animated or changing layers (lava cracks, pools, bones, maws, creep) are drawn live on top. Tiles are baked at
   GT.k pixels per world unit (screen density at default zoom, 1–4), kept in an LRU map and rebuilt when the world
   or the density changes. A few tiles bake per frame; a tile not baked yet shows the bare ground pattern. */
const ROCK_SHADOW = 1.7; // sun shadow length in rock radii (baked into the ground tiles)
const GT = { S: 256, P: 2, k: 0, cap: 4, w: null, map: new Map(), free: [], frame: 0, job: null, stepMs: 2, lx: null, ly: 0, vx: 0, vy: 0 }; // cap: max px per unit (painted ground is 8 px/unit)
/* Software raster (no usable GPU: SwiftShader, llvmpipe, a blocklisted driver): every canvas lives in CPU memory and Chrome defers the
   drawing until a canvas is used, so a tile baked over several frames would still be rasterised all at once when first drawn. There
   each bake step ends with a 1-pixel read, which makes it rasterise inside that step. With a GPU a read would stall the pipeline, so
   it is skipped (the GPU does that work anyway). */
const GT_SOFT = (() => { try { const gl = document.createElement('canvas').getContext('webgl'); if (!gl) return true;
  const e = gl.getExtension('WEBGL_debug_renderer_info'), r = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '', l = gl.getExtension('WEBGL_lose_context'); if (l) l.loseContext();
  return /swiftshader|llvmpipe|softpipe|software/i.test(r); } catch (e) { return false; } })();
function gtStaleAll() { for (const tile of GT.map.values()) tile.stale = tile.full = true; if (GT.job) GT.job.stale = true; } // images changed: re-bake what is cached or in the oven
function gtFree(t) { if (t.x25 && t.x25.gpu) { const J = GT.job; if (J && J.old === t) { t25GDrop(J); GT.job = null; } t25Free(t.x25); } else GT.free.push(t.cv); } // a tile's canvas back into the pool (2.5D on the GPU: its surfaces)
function groundReset(w, k) { for (const t of GT.map.values()) gtFree(t); if (GT.job && GT.job.gpu) t25GDrop(GT.job); GT.map.clear(); GT.job = null; GT.lx = null; GT.w = w; GT.k = k; if (GT.free.length > 8) GT.free.length = 8; }
// The procedural texture includes several full noise passes. Only build it if the painted tile is missing.
function groundPattern(painted) {
  if (painted) return painted.pat;
  if (!ART.groundPat) ART.groundPat = ART.makeGround();
  return ART.groundPat;
}
// Index static scatter once, preserving paint order in every padded square.
function scatterTiles(w) {
  const tiles = new Map(), pad = GT.P + 20;
  function index(items, kind) {
    for (const item of items) {
      for (let y = Math.floor((item.y - pad) / GT.S); y <= Math.floor((item.y + pad) / GT.S); y++) {
        for (let x = Math.floor((item.x - pad) / GT.S); x <= Math.floor((item.x + pad) / GT.S); x++) {
          const key = x * 100003 + y;
          let tile = tiles.get(key);
          if (!tile) tiles.set(key, tile = { pebbles: [], stones: [] });
          tile[kind].push(item);
        }
      }
    }
  }
  index(w.pebbles, 'pebbles');
  if (w.deco && w.deco.stones) index(w.deco.stones, 'stones');
  return tiles;
}
const emptyScatter = { pebbles: [], stones: [] };
/* A tile is baked as a job so drawGround can spread it over frames: bakeTileJob takes a canvas and starts the layered ground
   (gkTileJob, 07k), bakeTileStep runs one masked material layer per call and, once they are all in, everything else in one go
   (bakeTileRest: decor, pebbles, craters, scenery, shadows, scars). bakeGroundTile does it all at once. */
function bakeTileJob(w, tx, ty, cv) {
  const S = GT.S, P = GT.P, k = GT.k, px = Math.ceil((S + P * 2) * k);
  if (V25.on && t25Gpu() && t25Ready(w)) return t25TileJob(w, tx, ty, null, GT.map.get(tx * 100003 + ty)); // no canvas: the tile stays on the GPU
  if (!cv) cv = GT.free.pop();
  if (!cv) { cv = document.createElement('canvas'); cv.getContext('2d', GT_SOFT ? { willReadFrequently: true } : undefined); }
  if (cv.width !== px) { cv.width = px; cv.height = px; }
  if (V25.on && t25Ready(w)) return t25TileJob(w, tx, ty, cv, GT.map.get(tx * 100003 + ty)); // 2.5D ash: relief from the height field (07o-terrain25)
  const g = cv.getContext('2d'), x0 = tx * S - P, y0 = ty * S - P;
  g.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  const PT = paintGround(w); // painted ground (07c), or null while it loads / if it failed
  return { w, tx, ty, k, cv, g, PT, gk: PT && PT.gk ? gkTileJob(g, w, PT, x0, y0, S + P * 2, k) : null, done: false }; // layered materials + macro relief (07k-ground)
}
function bakeTileStep(J) { // true once the tile is finished
  if (J.done) return true;
  if (J.t25) return t25TileStep(J);
  if (J.gk && !J.gk.done) { gkTileStep(J.gk); return false; }
  bakeTileRest(J); J.done = true; return true;
}
function bakeTileRest(J) {
  const { w, tx, ty, k, cv, g, PT } = J, S = GT.S, P = GT.P, x0 = tx * S - P, y0 = ty * S - P, x1 = x0 + S + P * 2, y1 = y0 + S + P * 2;
  const near = (x, y, r) => x + r > x0 && x - r < x1 && y + r > y0 && y - r < y1;
  const GKT = !!J.gk;
  if (!GKT) {
  g.fillStyle = groundPattern(PT); g.fillRect(x0, y0, S + P * 2, S + P * 2); // the pattern is anchored to world space, so tiles line up
  if (ART.macroPat) { // broad light/dark undulation and biome tint patches, so the 512-unit texture never reads as a repeat
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = PT ? 0.3 : 0.55; g.fillStyle = ART.macroPat; g.fillRect(x0, y0, S + P * 2, S + P * 2);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = PT ? 0.4 : 1; g.fillStyle = ART.tintPat; g.fillRect(x0, y0, S + P * 2, S + P * 2); g.globalAlpha = 1;
  }
  for (const h of w.haze) { if (!near(h.x, h.y, h.r)) continue; g.globalAlpha = h.a * (h.warm ? 0.85 : 0.7); g.drawImage(h.warm ? ART.hazeWarm : ART.hazeTint, h.x - h.r, h.y - h.r, h.r * 2, h.r * 2); }
  g.globalAlpha = 1;
  }
  const dc = w.deco, pal = w.pal, gb = hexRgb(pal.ground), gdk = rgbS(mulC(gb, 0.38), 0.5), glt = rgbS(mixC(gb, [255, 250, 235], 0.3), 0.35);
  g.lineCap = 'round'; g.lineJoin = 'round';
  if (dc && !PT) {
    for (const ln of dc.lanes) { // ash: dark basalt flows
      if (!near(ln.x, ln.y, ln.r)) continue;
      const b = ln.blobs;
      g.fillStyle = 'rgba(26,23,23,.1)'; for (let k = 0; k < b.length; k += 3) if (near(b[k], b[k + 1], b[k + 2] * 1.3)) { g.beginPath(); g.arc(b[k], b[k + 1], b[k + 2] * 1.3, 0, TAU); g.fill(); }
      g.fillStyle = 'rgba(28,25,25,.26)'; for (let k = 0; k < b.length; k += 3) if (near(b[k], b[k + 1], b[k + 2])) { g.beginPath(); g.arc(b[k], b[k + 1], b[k + 2], 0, TAU); g.fill(); }
      g.fillStyle = 'rgba(150,140,130,.07)'; for (let k = 0; k < b.length; k += 6) if (near(b[k], b[k + 1], b[k + 2])) { g.beginPath(); g.arc(b[k] - b[k + 2] * 0.2, b[k + 1] - b[k + 2] * 0.25, b[k + 2] * 0.55, 0, TAU); g.fill(); } // ropy sheen
      g.beginPath(); smoothLine(g, ln.pts, 0, 0); g.strokeStyle = 'rgba(16,14,14,.3)'; g.lineWidth = ln.wd * 0.3; g.stroke();
      g.strokeStyle = 'rgba(12,10,10,.45)'; g.lineWidth = 1.4; g.beginPath(); for (let k = 0; k < ln.seams.length; k += 4) { g.moveTo(ln.seams[k], ln.seams[k + 1]); g.lineTo(ln.seams[k + 2], ln.seams[k + 3]); } g.stroke();
      g.strokeStyle = 'rgba(170,160,150,.12)'; g.lineWidth = 1; g.beginPath(); for (let k = 0; k < ln.seams.length; k += 4) { g.moveTo(ln.seams[k] + 1, ln.seams[k + 1] + 1.2); g.lineTo(ln.seams[k + 2] + 1, ln.seams[k + 3] + 1.2); } g.stroke();
    }
    for (const e of dc.embers) { if (!near(e.x, e.y, 3)) continue; g.fillStyle = 'rgba(255,130,40,.85)'; g.fillRect(e.x - 1, e.y - 1, 2.2, 2.2); g.fillStyle = 'rgba(255,90,20,.25)'; g.beginPath(); g.arc(e.x, e.y, 3.5, 0, TAU); g.fill(); }
    for (const ic of dc.ice) { // frost: glossy ice sheets with depth, cracks and a frosted rim
      if (!near(ic.x, ic.y, ic.R * 1.2)) continue;
      smoothBlob(g, ic.x + 2, ic.y + 3, ic.R * 1.04, ic.edge); g.fillStyle = 'rgba(70,100,130,.22)'; g.fill();
      smoothBlob(g, ic.x, ic.y, ic.R, ic.edge);
      const ig = g.createLinearGradient(ic.x - ic.R, ic.y - ic.R, ic.x + ic.R, ic.y + ic.R); ig.addColorStop(0, 'rgba(150,195,230,.55)'); ig.addColorStop(0.5, 'rgba(96,146,192,.5)'); ig.addColorStop(1, 'rgba(60,104,150,.55)');
      g.fillStyle = ig; g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 1.8; g.stroke();
      g.save(); smoothBlob(g, ic.x, ic.y, ic.R, ic.edge); g.clip();
      smoothBlob(g, ic.x - ic.R * 0.12, ic.y - ic.R * 0.15, ic.R * 0.75, ic.edge); g.fillStyle = 'rgba(215,236,255,.22)'; g.fill();
      g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 3; for (let k = -1; k <= 1; k++) { const o = k * ic.R * 0.3; g.beginPath(); g.moveTo(ic.x - ic.R + o, ic.y + ic.R * 0.2 + o); g.lineTo(ic.x + ic.R * 0.2 + o, ic.y - ic.R + o); g.stroke(); } // gloss streaks
      for (const c of ic.cracks) { g.beginPath(); polyLine(g, c, 0.8, 0.8); g.strokeStyle = 'rgba(230,245,255,.5)'; g.lineWidth = 1; g.stroke(); g.beginPath(); polyLine(g, c, 0, 0); g.strokeStyle = 'rgba(40,74,110,.65)'; g.lineWidth = 1.1; g.stroke(); }
      g.restore();
    }
    if (dc.fiss) for (const f of dc.fiss) { // deep fissures: soft dark halo, black groove, lit far wall
      if (!near(f.x, f.y, f.r)) continue;
      const fw = f.w * 0.7;
      g.beginPath(); for (const l of f.lines) polyLine(g, l, 0, 0);
      g.strokeStyle = gdk; g.globalAlpha = 0.12; g.lineWidth = fw * 4; g.stroke(); g.globalAlpha = 1;
      g.beginPath(); for (const l of f.lines) polyLine(g, l, fw * 0.4, fw * 0.5); g.strokeStyle = glt; g.lineWidth = fw; g.stroke();
      g.beginPath(); for (const l of f.lines) polyLine(g, l, 0, 0); g.strokeStyle = rgbS(mulC(gb, 0.4), 0.55); g.lineWidth = fw; g.stroke();
      g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = fw * 0.4; g.stroke();
    }
  }
  if (dc && PT) paintDecoLow(g, PT, w, dc, near); // painted basalt lanes, embers, ice (07d)
  // Colour the diffuse layers before stamping the hot fissures and props.
  if (!GKT) { g.globalCompositeOperation = 'multiply';
  g.fillStyle = pal.deco === 'frost' ? '#6888ac' : pal.deco === 'ash' ? '#b6bdc8' : '#ab998a';
  g.fillRect(x0, y0, S + P * 2, S + P * 2);
  g.globalCompositeOperation = 'source-over'; }
  for (const cr of w.cracks) if (near(cr.x, cr.y, cr.r + 30)) gkCrackBake(g, w, cr); // fissures with depth: stained shoulders, a lit wall, a hot floor (07k-ground)
  for (const p of w.pools) { // acid pool basin: wet dark rim, sunken depth, the bright liquid (ripples are live)
    if (!near(p.x, p.y, p.r * 1.6)) continue;
    if (PT && paintPool(g, PT, p)) continue;
    const pc = pal.pool;
    smoothBlob(g, p.x, p.y, p.r * 1.45, p.edge); g.fillStyle = 'rgba(' + pc[3] + ',.12)'; g.fill();
    smoothBlob(g, p.x, p.y, p.r * 1.15, p.edge); g.fillStyle = 'rgba(16,12,8,.4)'; g.fill();
    smoothBlob(g, p.x, p.y, p.r, p.edge); g.fillStyle = pc[0]; g.fill();
    g.save(); smoothBlob(g, p.x, p.y, p.r, p.edge); g.clip();
    smoothBlob(g, p.x + p.r * 0.05, p.y + p.r * 0.07, p.r * 0.8, p.edge); g.fillStyle = pc[1]; g.fill();
    smoothBlob(g, p.x - p.r * 0.2, p.y - p.r * 0.25, p.r * 1.05, p.edge); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = p.r * 0.3; g.stroke(); // inner shadow under the near lip
    smoothBlob(g, p.x - p.r * 0.15, p.y - p.r * 0.2, p.r * 0.32, p.edge); g.fillStyle = pc[2]; g.fill();
    g.restore();
    smoothBlob(g, p.x, p.y, p.r, p.edge); g.strokeStyle = 'rgba(' + pc[3] + ',.55)'; g.lineWidth = 1.2; g.stroke();
  }
  if (w.terr) bakeTerrain(g, w, near, GKT); // mud, shallow water, deep snow, cryo vents (06e)
  if (w.arena) arenaGround(w, g, near); // the boss arena's floor (07t)
  // pebbles: cast shadow, body, lit cap
  if (!w.scatter) w.scatter = scatterTiles(w);
  const scatter = w.scatter.get(tx * 100003 + ty) || emptyScatter;
  if (PT) { for (const p of scatter.pebbles) if (near(p.x, p.y, 20) && (!GKT || gkPebble(w, p.x, p.y))) paintPebble(g, PT, p.x, p.y, 8 + p.r * 2.6, pHash(p.x, p.y)); for (const q of scatter.stones) if (near(q.x, q.y, 16) && (!GKT || gkPebble(w, q.x, q.y))) paintPebble(g, PT, q.x, q.y, 6 + q.s * 3, pHash(q.x, q.y)); } else {
  g.fillStyle = 'rgba(12,10,8,.35)';
  for (const p of scatter.pebbles) { if (!near(p.x, p.y, p.r + 2)) continue; g.beginPath(); g.ellipse(p.x + p.r * 0.35, p.y + p.r * 0.45, p.r, p.r * 0.7, p.rot, 0, TAU); g.fill(); }
  g.fillStyle = pal.pebble;
  for (const p of scatter.pebbles) { if (!near(p.x, p.y, p.r)) continue; g.beginPath(); g.ellipse(p.x, p.y, p.r, p.r * 0.7, p.rot, 0, TAU); g.fill(); }
  g.fillStyle = 'rgba(' + pal.rockLight.join(',') + ',.6)';
  for (const p of scatter.pebbles) { if (!near(p.x, p.y, p.r)) continue; g.beginPath(); g.ellipse(p.x - p.r * 0.2, p.y - p.r * 0.25, p.r * 0.55, p.r * 0.35, p.rot, 0, TAU); g.fill(); }
  for (const q of scatter.stones) if (near(q.x, q.y, q.s + 2)) bakeChunk(g, q); }
  for (const c of w.craters) {
    if (!near(c.x, c.y, c.r * 1.35)) continue;
    if (PT && paintCrater(g, PT, c.x, c.y, c.r * 1.05, c.v | 0, c.sq, 0)) { if (c.rub) for (const q of c.rub) paintPebble(g, PT, q.x, q.y, 8 + q.s * 3, pHash(q.x, q.y)); continue; }
    const s = c.r / 94 * 128, sq = c.sq || 1; g.drawImage(ART.craters[c.v | 0], c.x - s, c.y - s * sq, s * 2, s * 2 * sq);
    if (c.rub) for (const q of c.rub) bakeChunk(g, q);
  }
  if (dc && !PT) {
    for (const d of dc.drifts) { // frost: wind-blown snow drifts with a blue shadow on the lee side
      if (!near(d.x, d.y, d.rx * 1.2)) continue;
      g.save(); g.translate(d.x, d.y); g.rotate(d.a);
      g.globalAlpha = 0.6; g.drawImage(ART.hazeTint, -d.rx + 4, -d.ry + 8, d.rx * 2, d.ry * 2);
      g.globalAlpha = 0.9; g.drawImage(ART.snow, -d.rx, -d.ry, d.rx * 2, d.ry * 2);
      g.globalAlpha = 0.6; g.drawImage(ART.snow, -d.rx * 0.65, -d.ry * 0.8, d.rx * 1.2, d.ry);
      g.globalAlpha = 0.5; g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(-d.rx * 0.1, -d.ry * 0.35, d.rx * 0.5, d.ry * 0.12, 0, 0, TAU); g.fill(); // sun-lit crest
      g.restore(); g.globalAlpha = 1;
    }
    for (const t of dc.tufts) { // hive: dry alien grass
      if (!near(t.x, t.y, t.s + 2)) continue;
      const rr = mulberry32((t.x * 13 + t.y * 7) | 0);
      g.fillStyle = 'rgba(40,28,10,.35)'; g.beginPath(); g.ellipse(t.x + 2, t.y + 2, t.s * 0.55, t.s * 0.28, 0.3, 0, TAU); g.fill();
      for (let pass = 0; pass < 2; pass++) for (let k = 0; k < t.n; k++) {
        const a = t.a + (k / (t.n - 1) - 0.5) * 1.5 + (rr() - 0.5) * 0.3, l = t.s * (0.6 + rr() * 0.45), bx = t.x + (rr() - 0.5) * 3;
        g.lineWidth = pass ? 1.1 : 2.2;
        g.strokeStyle = pass ? ((t.c + rr() * 0.4) > 0.7 ? 'rgba(222,200,110,.9)' : t.c > 0.35 ? 'rgba(160,146,66,.9)' : 'rgba(126,120,56,.9)') : 'rgba(50,36,14,.45)';
        g.beginPath(); g.moveTo(bx, t.y); g.quadraticCurveTo(bx + Math.cos(a) * l * 0.5, t.y + Math.sin(a) * l * 0.5 - 1, bx + Math.cos(a + 0.25) * l, t.y + Math.sin(a + 0.25) * l); g.stroke();
      }
    }
    for (const rs of dc.resin) { // hive: glossy amber resin blobs
      if (!near(rs.x, rs.y, rs.R * 1.3)) continue;
      smoothBlob(g, rs.x + 2, rs.y + 3, rs.R * 1.05, rs.edge); g.fillStyle = 'rgba(30,16,4,.4)'; g.fill();
      smoothBlob(g, rs.x, rs.y, rs.R, rs.edge); g.fillStyle = '#8a4e0e'; g.fill(); g.strokeStyle = 'rgba(60,30,6,.7)'; g.lineWidth = 1.2; g.stroke();
      smoothBlob(g, rs.x - rs.R * 0.1, rs.y - rs.R * 0.1, rs.R * 0.72, rs.edge);
      const rg = g.createRadialGradient(rs.x - rs.R * 0.3, rs.y - rs.R * 0.3, 1, rs.x, rs.y, rs.R); rg.addColorStop(0, '#f0a830'); rg.addColorStop(1, '#a8600e'); g.fillStyle = rg; g.fill();
      g.fillStyle = 'rgba(255,244,210,.8)'; g.beginPath(); g.ellipse(rs.x - rs.R * 0.32, rs.y - rs.R * 0.35, rs.R * 0.25, rs.R * 0.12, -0.6, 0, TAU); g.fill();
      g.fillStyle = 'rgba(40,20,4,.5)'; g.beginPath(); g.arc(rs.x + rs.R * 0.15, rs.y + rs.R * 0.1, rs.R * 0.12, 0, TAU); g.fill(); // trapped bubble
    }
    if (dc.clumps) for (const c of dc.clumps) if (near(c.x, c.y, c.s * 1.5)) bakeClump(g, c, dc.kind);
  }
  if (dc && PT) paintDecoHigh(g, PT, w, dc, near); // painted drifts, tufts, resin, clumps (07d)
  for (const b of w.bones) if (near(b.x, b.y, b.len)) drawBones(b, g);
  if (typeof bakeScenery === 'function') bakeScenery(g, w, near, k); // AAA scenery hook (07l): set dressing baked into the tile, under every shadow
  // contact shadows / ambient occlusion: everything that stands on the ground darkens it, softly, offset away from the light
  const SHX = -LIGHT_X, SHY = -LIGHT_Y; // long sun shadows fall away from the key light (toward the bottom-right)
  for (const rk of w.rocks) {
    if (typeof sceneryRockGround === 'function' && sceneryRockGround(g, w, rk, near)) continue; // AAA scenery (07l): baked scree skirt, contact AO and cast shadow of the scanned rock
    const sl = rk.r * ROCK_SHADOW;
    if (!near(rk.x + SHX * sl * 0.5, rk.y + SHY * sl * 0.5, rk.r * 1.3 + sl * 0.6)) continue;
    const o = rk.out, n = o.length / 2;
    g.globalAlpha = 0.45; g.drawImage(ART.hazeTint, rk.x - rk.r * 1.5, rk.y - rk.r * 1.3, rk.r * 3.4, rk.r * 3.2); g.globalAlpha = 1;
    // long cast shadow: the outline swept along the light direction, a soft faint far end and a darker core near the foot
    softShadow(g, k, rk.r * 0.5, 0, 0, 'rgba(8,7,8,.5)', () => { for (let s = 0; s <= 1.001; s += 0.125) polyPath(g, o, rk.x + SHX * sl * s, rk.y + SHY * sl * s, 1 - s * 0.22); }); // feathered far end
    softShadow(g, k, rk.r * 0.28, 0, 0, 'rgba(5,4,5,.55)', () => { for (let s = 0; s <= 1.001; s += 0.2) polyPath(g, o, rk.x + SHX * sl * 0.5 * s, rk.y + SHY * sl * 0.5 * s, 1 - s * 0.08); }); // deep core near the foot (~.78 stacked)
    softShadow(g, k, rk.r * 0.45, rk.r * 0.3, rk.r * 0.38, 'rgba(6,5,5,.38)', () => { for (let s = 0; s <= 1; s += 0.34) polyPath(g, o, rk.x + rk.r * 0.32 * s, rk.y + rk.r * 0.4 * s); });
    softShadow(g, k, rk.r * 0.18, 0, 0, 'rgba(4,3,3,.5)', () => polyPath(g, o, rk.x, rk.y, 1.18)); // AO grime ring all round where the rock meets the ground
    softShadow(g, k, Math.max(3, rk.r * 0.08), 1, 1.5, 'rgba(3,5,10,.78)', () => polyPath(g, o, rk.x, rk.y, 1.05));
    if (rk.rub) for (const q of rk.rub) { if (PT) paintPebble(g, PT, q.x, q.y, 8 + q.s * 3.2, pHash(q.x, q.y)); else bakeChunk(g, q); }
  }
  for (const pr of w.props) {
    if (V25.on || !near(pr.x, pr.y, 70)) continue; // 2.5D: props, uplinks and the pad bring their own shadow (07p)
    const c = Math.cos(pr.rot), sn = Math.sin(pr.rot), rot = (fn) => { g.save(); g.translate(pr.x, pr.y); g.rotate(pr.rot); fn(); g.restore(); };
    if (pr.kind === 'bunker') { softShadow(g, k, 10, 7, 9, 'rgba(8,6,4,.6)', () => { g.save(); g.translate(pr.x, pr.y); g.rotate(pr.rot); g.rect(-18, -14, 36, 28); g.restore(); }); softShadow(g, k, 8, 3, 4, 'rgba(8,6,4,.4)', () => { g.ellipse(pr.x, pr.y, 46, 42, pr.rot, 0, TAU); }); }
    else if (pr.kind === 'wreckpod') { rot(() => { g.globalAlpha = 0.7; g.drawImage(ART.hazeDark, -44, -38, 88, 76); g.globalAlpha = 1; }); softShadow(g, k, 6, 4, 6, 'rgba(6,4,2,.6)', () => g.ellipse(pr.x, pr.y, 22, 10, pr.rot + 0.3, 0, TAU)); }
    else if (pr.kind === 'brokensentry') softShadow(g, k, 6, 4, 5, 'rgba(6,4,2,.5)', () => g.arc(pr.x, pr.y, 14, 0, TAU));
    else { softShadow(g, k, 5, 2, 3, 'rgba(6,4,2,.45)', () => g.ellipse(pr.x - 6 * c, pr.y - 6 * sn, 22, 12, pr.rot, 0, TAU)); }
  }
  if (!V25.on) for (const t of w.terminals) if (near(t.x, t.y, 70)) { softShadow(g, k, 9, 6, 8, 'rgba(6,4,2,.6)', () => g.rect(t.x - 38, t.y - 38, 76, 76)); softShadow(g, k, 22, 0, 0, 'rgba(6,4,2,.35)', () => g.rect(t.x - 40, t.y - 40, 80, 80)); }
  if (!V25.on) for (const e of w.pads || [w.extract]) { if (near(e.x, e.y, 140)) softShadow(g, k, 14, 7, 9, 'rgba(6,4,2,.6)', () => { for (let j = 0; j < 6; j++) { const a = j / 6 * TAU; g.lineTo(e.x + Math.cos(a) * 98, e.y + Math.sin(a) * 98); } g.closePath(); });
    if (e.term && near(e.term.x, e.term.y, 30)) softShadow(g, k, 5, 3, 4, 'rgba(6,4,2,.6)', () => g.rect(e.term.x - 11, e.term.y - 9, 22, 18)); }
  for (const t of w.terminals) if (near(t.x, t.y, 80)) softShadow(g, k, 7, 0, 0, 'rgba(4,3,3,.5)', () => g.rect(t.x - 42, t.y - 42, 84, 84)); // AO grime ring under the pads
  for (const e of w.pads || [w.extract]) { if (near(e.x, e.y, 150)) softShadow(g, k, 10, 0, 0, 'rgba(4,3,3,.5)', () => { for (let j = 0; j < 6; j++) { const a = j / 6 * TAU; g.lineTo(e.x + Math.cos(a) * 104, e.y + Math.sin(a) * 104); } g.closePath(); }); }
  for (const pr of w.props) if (near(pr.x, pr.y, 70)) softShadow(g, k, 8, 0, 0, 'rgba(4,3,3,.4)', () => g.arc(pr.x, pr.y, pr.kind === 'bunker' ? 30 : 20, 0, TAU));
  for (const n of w.nests) if (n.holes) for (const h of n.holes) if (near(h.x, h.y, 60)) softShadow(g, k, 10, 0, 0, 'rgba(4,3,3,.55)', () => g.arc(h.x, h.y, h.r * 1.7, 0, TAU)); // grime where the mounds meet the ground
  if (w.scars) for (const s of w.scars) if (near(s.x, s.y, s.r * 1.5)) stampScar(g, s, PT);
  g.globalAlpha = 1;
  return cv;
}
function bakeClump(g, c, kind) { // small biome plants / burns / crystals
  const rr = mulberry32((c.x * 31 + c.y * 17) | 0);
  if (kind === 'ash') { // soot burn with charcoal grit and a pale ash rim
    g.globalAlpha = 0.45; g.drawImage(ART.hazeDark, c.x - c.s * 1.6, c.y - c.s * 1.6, c.s * 3.2, c.s * 3.2); g.globalAlpha = 1;
    for (let k = 0; k < c.n * 3; k++) { const a = rr() * TAU, d = rr() * c.s; g.fillStyle = rr() < 0.7 ? 'rgba(12,10,10,.6)' : 'rgba(210,205,198,.35)'; g.fillRect(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 1 + rr(), 1 + rr()); }
  } else if (kind === 'frost') { // ice crystal cluster: shards with a lit face and a sparkle
    for (let k = 0; k < c.n; k++) {
      const a = c.ph + (k / c.n) * TAU + rr() * 0.4, l = c.s * (0.45 + rr() * 0.6), w = l * 0.22, bx = c.x + Math.cos(a) * 2, by = c.y + Math.sin(a) * 2, tx = bx + Math.cos(a) * l, ty = by + Math.sin(a) * l, nx = -Math.sin(a) * w, ny = Math.cos(a) * w;
      g.fillStyle = 'rgba(40,70,100,.3)'; g.beginPath(); g.moveTo(bx + nx + 2, by + ny + 3); g.lineTo(tx + 2, ty + 3); g.lineTo(bx - nx + 2, by - ny + 3); g.fill();
      g.fillStyle = 'rgba(150,196,232,.85)'; g.beginPath(); g.moveTo(bx + nx, by + ny); g.lineTo(tx, ty); g.lineTo(bx, by); g.fill();
      g.fillStyle = 'rgba(236,248,255,.95)'; g.beginPath(); g.moveTo(bx - nx, by - ny); g.lineTo(tx, ty); g.lineTo(bx, by); g.fill();
    }
    g.fillStyle = '#fff'; g.fillRect(c.x - 0.6, c.y - 2.5, 1.2, 5); g.fillRect(c.x - 2.5, c.y - 0.6, 5, 1.2);
  } else { // lichen rosette: shadowed lobes, olive / rust tones, pale centre
    const cols = c.c < 0.5 ? ['#5e6a26', '#8c9a3a', '#c8d070'] : ['#7a4a1e', '#b0702a', '#e8b860'];
    g.fillStyle = 'rgba(30,20,6,.35)'; g.beginPath(); g.arc(c.x + 1.5, c.y + 2, c.s * 0.9, 0, TAU); g.fill();
    for (let k = 0; k < c.n + 3; k++) { const a = c.ph + k * 2.4, d = c.s * (0.2 + rr() * 0.55), s = c.s * (0.25 + rr() * 0.25); g.fillStyle = cols[0]; g.beginPath(); g.arc(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, s, 0, TAU); g.fill(); g.fillStyle = cols[1]; g.beginPath(); g.arc(c.x + Math.cos(a) * d - s * 0.2, c.y + Math.sin(a) * d - s * 0.25, s * 0.65, 0, TAU); g.fill(); }
    g.fillStyle = cols[2]; for (let k = 0; k < 5; k++) { const a = rr() * TAU, d = rr() * c.s * 0.6; g.fillRect(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, 1.3, 1.3); }
  }
}
function bakeChunk(g, q) { // a small lit stone: soft shadow, dark body, mid face, bright top-left cap
  const p = q.pts, n = p.length / 2, poly = (ox, oy, k) => { g.beginPath(); for (let i = 0; i < n; i++) { const x = q.x + ox + p[i * 2] * k, y = q.y + oy + p[i * 2 + 1] * k; if (i) g.lineTo(x, y); else g.moveTo(x, y); } g.closePath(); };
  poly(q.s * 0.35, q.s * 0.45, 1.15); g.fillStyle = 'rgba(10,8,6,.22)'; g.fill();
  poly(q.s * 0.15, q.s * 0.2, 1.05); g.fillStyle = 'rgba(10,8,6,.35)'; g.fill();
  poly(0, 0, 1); g.fillStyle = ART.rubble[0]; g.fill();
  poly(-q.s * 0.1, -q.s * 0.12, 0.78); g.fillStyle = ART.rubble[2]; g.fill();
  poly(-q.s * 0.22, -q.s * 0.26, 0.45); g.fillStyle = ART.rubble[1]; g.fill();
}
function stampScar(g, s, PT) {
  if (PT === undefined && GT.w) PT = paintGround(GT.w);
  if (PT && s.k === 4 && paintCrater(g, PT, s.x, s.y, s.r * 0.9, pHash(s.x, s.y) % 3, 1, s.rot)) return;
  if (PT && s.k === 2) { const im = pimg('scorch'); if (im) { g.save(); g.translate(s.x, s.y); g.rotate(s.rot || 0); g.globalAlpha = 0.85; g.drawImage(im, -s.r * 1.4, -s.r * 1.4, s.r * 2.8, s.r * 2.8); g.restore(); g.globalAlpha = 1; return; } }
  if (s.k === 2) { g.globalAlpha = 0.85; g.drawImage(ART.hazeDark, s.x - s.r * 1.5, s.y - s.r * 1.5, s.r * 3, s.r * 3); } // soft scorch
  else if (s.k === 4) { if (!FX.craters) return; const img = FX.craters[s.r < 40 ? 0 : s.r < 90 ? 1 : 2]; g.save(); g.translate(s.x, s.y); g.rotate(s.rot); g.globalAlpha = 0.9; g.drawImage(img, -s.r, -s.r, s.r * 2, s.r * 2); g.restore(); }
  else if (s.k === 8) { g.save(); g.translate(s.x, s.y); g.rotate(s.rot); g.fillStyle = s.c; g.beginPath(); g.ellipse(-2, 0, s.r * 0.75, s.r * 0.55, 0, 0, TAU); g.fill(); for (const a of [-0.5, 0, 0.5]) { g.beginPath(); g.ellipse(s.r * 0.55 + Math.cos(a) * s.r * 0.35, Math.sin(a) * s.r * 0.7, s.r * 0.38, s.r * 0.18, a, 0, TAU); g.fill(); } g.restore(); } // walker footprint: pad + three toes
  else if (s.k === 9) { g.save(); g.translate(s.x, s.y); g.rotate(s.rot); g.fillStyle = s.c; g.fillRect(-s.r, -s.r * 0.45, s.r * 2, s.r * 0.9); g.restore(); } // rover tyre mark
  else { g.save(); g.translate(s.x, s.y); g.rotate(s.rot); g.globalAlpha = 1; g.fillStyle = s.c; g.beginPath(); g.ellipse(1.3, 0, 3.6, 1.9, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-3.8, 0, 1.7, 1.6, 0, 0, TAU); g.fill(); g.restore(); } // boot print: sole + heel
  g.globalAlpha = 1;
}
function addScar(s) { // remember it (so re-baked tiles get it) and stamp it into every loaded tile it touches
  const w = G.world; if (V25.on && life25Track(s)) return; // 2.5D: prints lie on the tiles and fill in (07v-life25)
  s.n25 = GT.frame; w.scars.push(s); if (w.scars.length > 4000) w.scars.splice(0, 1000);
  if (GT.w !== w) return;
  const lift = V25.on && t25Ready(w) ? t25At(w, s.x, s.y) * T25R.K : 0; // 2.5D: where that ground shows in a tile
  const S = GT.S, P = GT.P, e = s.r * 1.5 + P;
  for (let ty = Math.floor((s.y - lift - e) / S); ty <= Math.floor((s.y - lift + e) / S); ty++) for (let tx = Math.floor((s.x - e) / S); tx <= Math.floor((s.x + e) / S); tx++) {
    const key = tx * 100003 + ty, J = GT.job; if (J && J.t25 && J.key === key) (J.pend = J.pend || []).push(s); // its picture is already on the way: added when it lands
    const t = GT.map.get(key); if (!t) continue;
    if (t.x25) { (t.pend = t.pend || []).push(s); if (t.x25.gpu) t.mk = t25Union(t.mk, t25MarkBox(s)); continue; } // 2.5D: t25Marks (07o-terrain25) stamps one tile a frame, since each stamped tile goes to the GPU again
    const k = t.k, g = t.cv.getContext('2d'), x0 = tx * S - P, y0 = ty * S - P;
    g.setTransform(k, 0, 0, k, -x0 * k, -(y0 + lift) * k); stampScar(g, s);
  }
}
/* jagged tectonic version of a lava crack: every segment split into short zig-zags (deterministic from the points; no RNG) */
function crackJag(cr) { // a fracture line through the planet's crack: a slow meander plus fine chatter, the same every time (no RNG state)
  if (cr.jag) return cr.jag;
  const hv = (a, b) => { const h = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return h - Math.floor(h); };
  const vn = (t, sd) => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return hv(i, sd) * (1 - u) + hv(i + 1, sd) * u; }; // 1-D value noise
  cr.jag = cr.lines.map((l, li) => { const out = [l[0], l[1]], sd = (l[0] * 0.13 + l[1] * 0.07 + li * 3.1) % 97; let run = 0;
    for (let i = 2; i < l.length; i += 2) { const x0 = l[i - 2], y0 = l[i - 1], x1 = l[i], y1 = l[i + 1], dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1, n = Math.max(2, Math.round(d / 4)), nx = -dy / d, ny = dx / d;
      for (let j = 1; j <= n; j++) { const t = j / n, s = run + d * t, env = Math.sin(Math.PI * t), o = j === n ? 0 : ((vn(s / 26, sd) - 0.5) * 11 + (vn(s / 7, sd + 9) - 0.5) * 3.4 + (hv(s, sd + 5) - 0.5) * 0.9) * env; out.push(x0 + dx * t + nx * o, y0 + dy * t + ny * o); }
      run += d; }
    return out; });
  return cr.jag;
}
function drawGround(w, vis, L, T, R, B) {
  if (ART.world !== w) buildWorldArt(w);
  if (V25.on && t25Gpu() && GLX.lost) return; // nothing can be drawn until the context is back
  const k = clamp(Math.round(BASE_SCALE * DPR / (AQ.auto ? QUALITY : 1) * (typeof VIEW_ZOOM === 'number' ? VIEW_ZOOM : 1) * 4) / 4, GT_SOFT && V25.on && !GLX.on ? 0.75 : 1, GT_SOFT && V25.on && !GLX.on ? 0.75 : GT.cap); // coarse where the 2.5D ground shader runs without a graphics card; the screen's density at the default zoom; auto quality lowering the resolution doesn't re-bake the ground, least of all mid-fight
  if (GT.w !== w) groundReset(w, k);
  const rel = V25.on && t25Ready(w); if (rel) { t25Tick(w); if (T25R.live !== w) { T25R.live = w; groundReset(w, k); } } // 2.5D: digging; tiles baked before the relief art was ready
  // Resolution changes don't invalidate the terrain. Draw each cached tile at its
  // own density and refresh one at a time after the camera's path is covered.
  GT.k = k;
  const S = GT.S, P = GT.P, margin = GT.margin;
  // Where the camera is heading (smoothed per-frame motion): tiles are prefetched along it, about half a second ahead.
  const mx = (L + R) / 2, my = (T + B) / 2;
  if (GT.lx == null || Math.abs(mx - GT.lx) + Math.abs(my - GT.ly) > 300) GT.vx = GT.vy = 0;
  else { GT.vx += (mx - GT.lx - GT.vx) * 0.2; GT.vy += (my - GT.ly - GT.vy) * 0.2; }
  GT.lx = mx; GT.ly = my;
  const ax = clamp(GT.vx * 30, -2 * S, 2 * S), ay = clamp(GT.vy * 30, -2 * S, 2 * S);
  const tx0 = Math.floor((Math.min(L, L + ax) - margin) / S), tx1 = Math.floor((Math.max(R, R + ax) + margin) / S);
  const ty0 = Math.floor((Math.min(T, T + ay) - margin) / S), ty1 = Math.floor((Math.max(B, B + ay) + margin) / S);
  const left = Math.floor((L - 1) / S), right = Math.floor((R + 1) / S);
  const top = Math.floor((T - 1) / S), bottom = Math.floor((B + 1) / S);
  if (rel) edge25Under(w, L, T, R, B); // 2.5D: the land far below the border (07w-edge25); no tiles where there is only air
  // The first view is baked at once (under the drop intro); after that tiles are baked as jobs a step at a time (bakeTileStep),
  // so a tile never costs more than one masked material layer per step. A tile still in the oven shows the bare base material.
  // Behind the briefing (2.5D) nothing is baked at once: leafing through the planets would freeze on every one. The drop starts a fresh world.
  const first = GT.map.size === 0 && !(rel && G.state === 'menu');
  GT.frame++;
  let urgent = null, ud = Infinity, refresh = null, rd = Infinity;
  if (first && rel && G.intro) { // 2.5D: the drop starts high and wide, so the ground it lands on is baked with the first view, under the black
    const p = G.player, wide = Math.max(1, G.zoom / 0.52), hw = (R - L) / 2 * wide, hh = (B - T) / 2 * wide, py = p.y - t25At(w, p.x, p.y) * T25R.K;
    for (let ty = Math.floor((py - hh) / S); ty <= Math.floor((py + hh) / S); ty++) for (let tx = Math.floor((p.x - hw) / S); tx <= Math.floor((p.x + hw) / S); tx++) {
      if ((tx >= left && tx <= right && ty >= top && ty <= bottom) || edge25Void(w, tx, ty)) continue; // the loop below bakes these
      const J0 = bakeTileJob(w, tx, ty); while (!bakeTileStep(J0)); GT.map.set(tx * 100003 + ty, { cv: J0.cv, k, used: GT.frame, tx, ty, x25: J0.x25 });
    }
  }
  for (let ty = top; ty <= bottom; ty++) for (let tx = left; tx <= right; tx++) {
    if (rel && edge25Void(w, tx, ty)) continue;
    const key = tx * 100003 + ty;
    let tile = GT.map.get(key);
    if (!tile && first) { const J0 = bakeTileJob(w, tx, ty); while (!bakeTileStep(J0)); tile = { cv: J0.cv, k, used: GT.frame, tx, ty, x25: J0.x25 }; GT.map.set(key, tile); }
    const d = Math.abs((tx + 0.5) * S - mx) + Math.abs((ty + 0.5) * S - my);
    if (tile) {
      tile.used = GT.frame;
      const density = tile.k;
      if ((density !== k || tile.stale) && d < rd) { refresh = key; rd = d; }
      // Half-unit overlap hides seams.
      ctx.drawImage(tile.cv, (P - 0.5) * density, (P - 0.5) * density, (S + 1) * density, (S + 1) * density,
        tx * S - 0.5, ty * S - 0.5, S + 1, S + 1);
      if (tile.x25) t25TileDraw(tile, tx, ty); // 2.5D: normals, molten light, the pieces that hide units behind cliffs
    } else {
      if (GT.job && GT.job.key === key) GT.job.vis = GT.job.vis || !!GT.job.gpu; else if (d < ud) { urgent = key; ud = d; }
      // A 512-unit repeat contains exactly four tiles. Blit the corresponding
      // quadrant directly while the detailed terrain catches up with the camera.
      const painted = rel ? { source: t25Bare() } : paintGround(w);
      if (painted && S === 256) {
        const im = painted.source, half = (im.naturalWidth || im.width) / 2;
        ctx.drawImage(im, (tx & 1) * half, (ty & 1) * half, half, half,
          tx * S - 0.5, ty * S - 0.5, S + 1, S + 1);
      } else {
        ctx.fillStyle = groundPattern(painted);
        ctx.fillRect(tx * S, ty * S, S, S);
      }
    }
  }
  if (rel && first) { T25R.bare = null; t25Bare(); if (t25Gpu()) t25GWarm(w); } // a bare colour made behind the briefing had no tiles to take it from
  if (rel) t25Marks(w);
  // Keep the prefetch area warm; pick the missing tile nearest to where the camera will be.
  let ahead = null, ad = Infinity;
  const hx = mx + ax, hy = my + ay;
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if ((tx >= left && tx <= right && ty >= top && ty <= bottom) || (rel && edge25Void(w, tx, ty))) continue;
    const key = tx * 100003 + ty, tile = GT.map.get(key);
    if (tile) { tile.used = GT.frame; continue; }
    if (GT.job && GT.job.key === key) continue;
    const d = Math.abs((tx + 0.5) * S - hx) + Math.abs((ty + 0.5) * S - hy);
    if (d < ad) { ahead = key; ad = d; }
  }
  let J = GT.job;
  if (J && (J.w !== w || (!J.vis && (J.tx < tx0 - 1 || J.tx > tx1 + 1 || J.ty < ty0 - 1 || J.ty > ty1 + 1)))) { // left behind: drop it
    if (J.gpu) t25GDrop(J); else if (GT.free.length < 8) GT.free.push(J.cv);
    J = GT.job = null;
  }
  if (!first) {
    // Visible holes get a bigger slice of the frame; prefetch and refreshes only run while the frame has time to spare.
    const t0 = performance.now(), slow = AQ.simpleLegs || QUALITY < 1; let gs = 0;
    for (let n = 0; n < 12; n++) {
      if (!J) {
        const spare = performance.now() < AQ.deadline;
        const dug = V25.on && refresh != null && GT.map.get(refresh).stale; // 2.5D: a fresh crater on screen goes before tiles nobody sees yet
        const key = urgent != null ? urgent : spare ? (ahead != null && !dug ? ahead : refresh) : null;
        if (key == null) break;
        const tx = Math.round(key / 100003), ty = key - tx * 100003, old = GT.map.get(key);
        J = GT.job = bakeTileJob(w, tx, ty);
        J.key = key; J.vis = key === urgent; J.old = old || null;
        if (key === urgent) urgent = null; else if (key === ahead) ahead = null; else refresh = null;
      }
      const ts = performance.now(), fin = bakeTileStep(J);
      if (GT_SOFT && J.g) J.g.getImageData(0, 0, 1, 1);
      GT.stepMs += (performance.now() - ts - GT.stepMs) * 0.2; // what a step costs here, so the next one only starts if it should fit
      if (J.gpu) { // the clock can't see what the GPU still has to do: count steps (half a tile of relief each), one a frame, three where a hole shows
        const hole = J.vis; if (fin) { t25GDone(J); J = GT.job = null; }
        if (!hole || ++gs >= 3) break; continue;
      }
      if (fin) {
        if (J.old) { if (GT.map.get(J.key) === J.old) { if (GT.free.length < 8) GT.free.push(J.old.cv); J.old.cv = J.cv; J.old.k = J.k; J.old.stale = !!J.stale; J.old.x25 = J.x25; J.old.pend = J.pend; } else if (GT.free.length < 8) GT.free.push(J.cv); }
        else GT.map.set(J.key, { cv: J.cv, k: J.k, used: GT.frame, stale: !!J.stale, tx: J.tx, ty: J.ty, x25: J.x25, pend: J.pend });
        J = GT.job = null;
      }
      if (J && J.t25 && !J.vis) break; // 2.5D: re-baking a cratered tile takes one small step a frame
      const used = performance.now() - t0, vis = urgent != null || (J ? J.vis : false);
      if (used + GT.stepMs > (vis ? (slow ? 4 : 7) : slow ? 1.5 : 3) || (!vis && performance.now() > AQ.deadline)) break;
    }
  }
  const nv = (tx1 - tx0 + 1) * (ty1 - ty0 + 1), cap = nv + (k > 2.5 ? Math.max(4, nv >> 2) : Math.max(8, nv >> 1)) + (rel && G.intro ? 40 : 0); // what's in view plus a margin (memory ≈ 1.5 screens)
  if (GT.map.size > cap) { // evict the least recently used tiles
    const arr = [...GT.map.entries()].sort((a, b) => a[1].used - b[1].used);
    for (let i = 0; i < arr.length - cap; i++) { gtFree(arr[i][1]); GT.map.delete(arr[i][0]); }
    if (GT.free.length > 8) GT.free.length = 8;
  }
  if (rel) { t25Live(w, vis); return; } // 2.5D ash: lava, pools and creep are part of the relief tiles
  for (const cr of w.cracks) if (vis(cr.x, cr.y, cr.r)) gkCrackLive(w, cr); // the fissure is baked into the tiles; only its hot pockets breathe live
  // acid pools
  for (const p of w.pools) {
    if (!vis(p.x, p.y, p.r * 1.5)) continue;
    // the basin is baked into the tiles; a slow sheen and rising bubbles are live
    const sh = (G.t * 0.25 + p.x * 0.01) % 2 - 0.5;
    ctx.fillStyle = 'rgba(255,255,230,.1)'; ctx.beginPath(); ctx.ellipse(p.x - p.r * 0.6 + sh * p.r * 0.6, p.y - p.r * 0.3 + sh * p.r * 0.3, p.r * 0.35, p.r * 0.12, -0.6, 0, TAU); ctx.fill();
    for (let k = 0; k < 3; k++) {
      const t = (G.t * 0.7 + k * 0.33 + p.x * 0.001) % 1, a = k * 2.1 + p.y;
      ctx.strokeStyle = 'rgba(230,255,190,' + (1 - t) * 0.8 + ')'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(p.x + Math.cos(a) * p.r * 0.4, p.y + Math.sin(a) * p.r * 0.35, 1.5 + t * 4, 0, TAU); ctx.stroke();
    }
  }
  for (const m of w.maws) if (vis(m.x, m.y, m.r * 3)) drawMaw(m);
  // hive creep (baked), with drifting spores on top
  for (const n of w.nests) {
    if (!vis(n.x, n.y, n.creepS / 2)) continue;
    ctx.globalAlpha = (n.dead && !n.padP ? 0.55 : 1) * (paintGround(w) && !n.padP ? 0.21 : 1);
    ctx.drawImage(n.creepCv, n.x - n.creepS / 2, n.y - n.creepS / 2, n.creepS, n.creepS);
    ctx.globalAlpha = 1;
    if (w.pal.creep) paintCreep(n);
    if (n.dead || !w.pal.creep || n.fab) continue;
    for (const s of n.spores) {
      const x = n.x + s.x + Math.sin(G.t * 0.6 + s.ph) * 8, y = n.y + s.y + Math.cos(G.t * 0.5 + s.ph) * 6, a = G.t * 0.8 + s.ph;
      ctx.strokeStyle = 'rgba(120,255,235,.55)'; ctx.lineWidth = 1.2; ctx.beginPath();
      for (let k = 0; k < 4; k++) { const b = a + k * Math.PI / 2; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(b) * 6, y + Math.sin(b) * 6); }
      ctx.stroke();
      ctx.fillStyle = 'rgba(150,255,240,.9)';
      for (let k = 0; k < 4; k++) { const b = a + k * Math.PI / 2; ctx.beginPath(); ctx.arc(x + Math.cos(b) * 6, y + Math.sin(b) * 6, 1.8, 0, TAU); ctx.fill(); }
      ctx.fillStyle = 'rgba(120,255,235,.25)'; ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.fill();
    }
  }
}

function drawBones(b, g) { // baked into the ground tiles: a bleached spine with ribs and a skull, shaded with a cast shadow
  if (paintBones(b, g)) return;
  g.save(); g.translate(b.x, b.y); g.rotate(b.rot);
  const n = Math.floor(b.len / 8), half = b.len / 2;
  const at = i => { const t = i / n, x = -half + t * b.len; return [x, Math.sin(t * Math.PI) * b.bend * b.len * 0.4]; };
  const lx = 2.2 * Math.cos(-b.rot) - 2.8 * Math.sin(-b.rot), ly = 2.2 * Math.sin(-b.rot) + 2.8 * Math.cos(-b.rot); // shadow offset in local space
  g.lineCap = 'round';
  for (let pass = 0; pass < 3; pass++) {
    const ox = pass === 0 ? lx : pass === 2 ? -0.5 : 0, oy = pass === 0 ? ly : pass === 2 ? -0.6 : 0, col = pass === 0 ? 'rgba(10,8,6,.35)' : pass === 1 ? '#a8a090' : '#ece6d6', sc = pass === 2 ? 0.55 : 1;
    g.fillStyle = col; g.strokeStyle = col;
    for (let i = 2; i < n - 3; i += 2) { // ribs curving back
      const [x, y] = at(i), sz = 18 * Math.sin((i / n) * Math.PI) + 6;
      g.lineWidth = (pass === 2 ? 0.9 : 2) ; g.beginPath();
      g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x - 4 + ox, y - sz * 0.7 + oy, x - 10 + ox, y - sz + oy);
      g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x - 4 + ox, y + sz * 0.7 + oy, x - 10 + ox, y + sz + oy); g.stroke();
    }
    for (let i = 0; i <= n; i++) { const [x, y] = at(i); g.beginPath(); g.arc(x + ox, y + oy, (i > n - 3 ? 2 : 3.2) * sc, 0, TAU); g.fill(); }
    const [hx, hy] = at(n);
    g.beginPath(); g.ellipse(hx + 9 + ox, hy + oy, 11 * sc, 8 * sc, 0, 0, TAU); g.fill();
  }
  const [hx, hy] = at(n);
  g.fillStyle = '#3a3632'; g.beginPath(); g.arc(hx + 12, hy - 3, 2.4, 0, TAU); g.arc(hx + 12, hy + 3, 2.4, 0, TAU); g.fill();
  g.restore();
}

function drawMaw(m) {
  if (paintMaw(m)) return;
  const R = m.r, s = R / 94 * 128 * 1.35;
  ctx.drawImage(ART.crater, m.x - s, m.y - s, s * 2, s * 2);
  if (!ART.maw) { // flesh ring with depth, baked once (unit radius 50, 3 px/unit)
    const U = 120, K = 3, c = makeCanvas(U * K, U * K), g = c.getContext('2d'), C = U / 2; g.scale(K, K);
    const ao = g.createRadialGradient(C + 3, C + 4, 40, C + 3, C + 4, 60); ao.addColorStop(0, 'rgba(10,0,4,.55)'); ao.addColorStop(1, 'rgba(10,0,4,0)'); g.fillStyle = ao; g.beginPath(); g.arc(C + 3, C + 4, 60, 0, TAU); g.fill();
    const fg = g.createRadialGradient(C - 14, C - 16, 4, C, C, 50); fg.addColorStop(0, '#e2506e'); fg.addColorStop(0.55, '#a01c3a'); fg.addColorStop(1, '#4a0818'); g.fillStyle = fg; g.beginPath(); g.arc(C, C, 50, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(40,0,10,.5)'; g.lineWidth = 1.2; for (let k = 0; k < 18; k++) { const a = k / 18 * TAU; g.beginPath(); g.moveTo(C + Math.cos(a) * 30, C + Math.sin(a) * 30); g.quadraticCurveTo(C + Math.cos(a + 0.1) * 42, C + Math.sin(a + 0.1) * 42, C + Math.cos(a) * 49, C + Math.sin(a) * 49); g.stroke(); } // folds
    const ig = g.createRadialGradient(C, C, 10, C, C, 36); ig.addColorStop(0, '#1a0006'); ig.addColorStop(1, '#6a0e24'); g.fillStyle = ig; g.beginPath(); g.arc(C, C, 36, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,200,215,.35)'; g.beginPath(); g.ellipse(C - 22, C - 26, 14, 5, -0.7, 0, TAU); g.fill(); // wet highlight
    ART.maw = c;
  }
  ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) { // tentacles
    const a = m.ph + k * 2.2, wv = Math.sin(G.t * 1.6 + k + m.ph) * 0.5;
    const x0 = m.x + Math.cos(a) * R * 0.8, y0 = m.y + Math.sin(a) * R * 0.8;
    const x1 = m.x + Math.cos(a + wv) * R * 2.2, y1 = m.y + Math.sin(a + wv) * R * 2.2;
    const x2 = m.x + Math.cos(a - wv * 0.6 + 0.4) * R * 3, y2 = m.y + Math.sin(a - wv * 0.6 + 0.4) * R * 3;
    ctx.beginPath(); ctx.moveTo(x0 + 3, y0 + 4); ctx.quadraticCurveTo(x1 + 3, y1 + 4, x2 + 3, y2 + 4); ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 7; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(x1, y1, x2, y2);
    ctx.strokeStyle = '#6a1028'; ctx.lineWidth = 8; ctx.stroke();
    ctx.strokeStyle = '#d0406a'; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,170,195,.6)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
  ctx.drawImage(ART.maw, m.x - R * 1.2, m.y - R * 1.2, R * 2.4, R * 2.4);
  const open = 0.9 + Math.sin(G.t * 2 + m.ph) * 0.1;
  for (let pass = 0; pass < 2; pass++) { // teeth pointing inwards, with a dark side
    ctx.fillStyle = pass ? '#f4ece0' : '#8a7a6a'; ctx.beginPath();
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU + m.ph, a1 = a - 0.16, a2 = a + (pass ? 0.06 : 0.16), ro = R * 0.84, ri = R * 0.5 * open;
      ctx.moveTo(m.x + Math.cos(a1) * ro, m.y + Math.sin(a1) * ro); ctx.lineTo(m.x + Math.cos(a2) * ro, m.y + Math.sin(a2) * ro); ctx.lineTo(m.x + Math.cos(a) * ri, m.y + Math.sin(a) * ri); ctx.closePath();
    }
    ctx.fill();
  }
  ctx.fillStyle = '#0a0002'; ctx.beginPath(); ctx.arc(m.x, m.y, R * 0.3 * open, 0, TAU); ctx.fill();
}

/* ---------- bug nest: holes on raised dirt mounds + spore stalks ---------- */
function sacSprite() { // a translucent green spore sac: dark membrane, glowing core, veins and a wet highlight
  if (ART.sac) return ART.sac;
  const U = 24, K = 3, c = makeCanvas(U * K, U * K), m = c.getContext('2d'), C = U / 2; m.scale(K, K);
  m.fillStyle = 'rgba(8,14,2,.45)'; m.beginPath(); m.ellipse(C + 1.4, C + 2, 9, 8, 0, 0, TAU); m.fill();
  const g = m.createRadialGradient(C - 1.5, C - 2, 0.5, C, C, 9.5); g.addColorStop(0, '#f6ffc8'); g.addColorStop(0.35, '#a6f04a'); g.addColorStop(0.75, '#3c8a16'); g.addColorStop(1, '#173a06');
  m.fillStyle = g; m.beginPath(); m.ellipse(C, C, 9, 8.4, 0, 0, TAU); m.fill();
  m.strokeStyle = 'rgba(24,60,6,.6)'; m.lineWidth = 0.7; for (let i = 0; i < 5; i++) { const a = i * 1.26; m.beginPath(); m.moveTo(C + Math.cos(a) * 8.6, C + Math.sin(a) * 8); m.quadraticCurveTo(C + Math.cos(a + 0.5) * 4, C + Math.sin(a + 0.5) * 4, C, C); m.stroke(); }
  m.fillStyle = 'rgba(255,255,240,.75)'; m.beginPath(); m.ellipse(C - 3.4, C - 3.6, 2.6, 1.4, -0.7, 0, TAU); m.fill();
  return (ART.sac = c);
}
function drawNestSacs(n) { // spore sacs breathe in and out; the glow sits in the glow map (renderLighting) so it blooms
  const sp = sacSprite(), go = ctx.globalCompositeOperation;
  if (!paintSacs(n)) for (const q of n.sacs) { const pu = 0.5 + 0.5 * Math.sin(G.t * 2.4 + q.ph), s = q.s * (0.9 + pu * 0.18); ctx.drawImage(sp, q.x - s * 1.25, q.y - s * 1.25, s * 2.5, s * 2.5); }
  if (fxOn()) return;
  ctx.globalCompositeOperation = 'lighter'; // low graphics has no glow map: a cheap additive halo instead
  for (const q of n.sacs) { const pu = 0.5 + 0.5 * Math.sin(G.t * 2.4 + q.ph), s = q.s * 2.6; ctx.globalAlpha = 0.25 + pu * 0.25; ctx.drawImage(lightSprite('150,255,80'), q.x - s, q.y - s, s * 2, s * 2); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = go;
}
function drawNest(n) {
  if (n.fab) { drawFab(n); return; } // a Tithe fabricator (04f-machines)
  if (n.spire) { drawSpire(n); return; } // a Coda spire (04h-coda)
  if (V25.on && t25Nest(n)) return; // the standing hive (07o-scenery25)
  paintNestWeb(n);
  for (const s of n.stalks) { // veined bulb on a fleshy stalk, breathing
    if (paintStalk(n, s)) continue;
    const pu = 0.6 + 0.4 * Math.sin(G.t * 3 + s.ph), sway = Math.sin(G.t * 1.2 + s.ph) * 2, bx = s.x + sway * 1.5, by = s.y - 16, br = 9 + pu * 1.5;
    ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); ctx.ellipse(s.x + 9, s.y + 6, 13, 6, 0.4, 0, TAU); ctx.fill();
    ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(s.x, s.y + 2); ctx.quadraticCurveTo(s.x + sway, s.y - 8, bx, by + 4);
    ctx.strokeStyle = '#3a2a14'; ctx.lineWidth = 6; ctx.stroke(); ctx.strokeStyle = '#6e5a2c'; ctx.lineWidth = 3.5; ctx.stroke(); ctx.strokeStyle = 'rgba(230,210,150,.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.drawImage(n.dead ? ART.bulbDead : ART.bulb, bx - br * 1.18, by - br * 1.18, br * 2.36, br * 2.36);
    if (!n.dead) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 * pu; ctx.drawImage(lightSprite('170,255,80'), bx - br * 1.6, by - br * 1.6, br * 3.2, br * 3.2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  }
  if (n.sacs && !n.dead) drawNestSacs(n);
  for (const h of n.holes) {
    if (h.dead) { paintHole(h, true); continue; } // a sealed hole is just its scorch crater (decal)
    if (!paintHole(h, false)) { const M = h.r * 3.64, img = ART.holes[((h.rot * 10) | 0) % 3]; ctx.drawImage(img, h.x - M / 2, h.y - M / 2, M, M);
    const gl = 0.6 + 0.4 * Math.sin(G.t * 2 + h.rot), gs = h.r * (1.1 + gl * 0.25);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.33 * gl; ctx.drawImage(lightSprite('134,244,62'), h.x + 1 - gs / 2, h.y + 2 - gs / 2, gs, gs); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; // something glows down in the throat (the painted mouth carries its own)
    }
    if (h.flash > 0) { h.flash -= 1 / 60; ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, TAU); ctx.fill(); }
    if (h.hp < h.max) bar(h.x, h.y - h.r - 10, 34, h.hp / h.max, '#d59cff');
  }
}

/* ---------- angular boulders ----------
   Each visible rock is baked once into its own sprite (RS cache, LRU) at GT.k px/unit: gradient-lit side facets with ground
   bounce at the foot, a textured top with a lit rim, crisp edges, biome detail (strata + lichen, soot + fissure, snow caps).
   Ground shadow, contact AO and rubble are baked into the ground tiles; only the ash fissure glow is drawn live. */
const RS = { list: [], free: [], cap: 56 };
function bakeRock(rk, k) {
  const o = rk.out, t = rk.top, n = o.length / 2, pal = G.world.pal, det = rk.det, R = rk.r, H = Math.ceil(R * 1.2 + 3), px = Math.ceil(H * 2 * k);
  let cv = rk.spr || RS.free.pop() || document.createElement('canvas');
  if (cv.width !== px) { cv.width = px; cv.height = px; }
  const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px); g.setTransform(k, 0, 0, k, H * k, H * k);
  const rr = mulberry32((rk.seed || 7) ^ 0x51ab), dkC = pal.rockDark, ltC = pal.rockLight, top = hexRgb(pal.rockTop || '#a19d94'), gnd = hexRgb(pal.ground), bf = BIOME_FX[pal.deco] || BIOME_FX.hive;
  const sky = pal.deco === 'frost' ? [150, 185, 225] : pal.deco === 'ash' ? [110, 110, 140] : [150, 150, 170];
  g.lineJoin = 'round'; g.lineCap = 'round';
  const quad = i => { const j = (i + 1) % n; g.beginPath(); g.moveTo(o[i * 2], o[i * 2 + 1]); g.lineTo(o[j * 2], o[j * 2 + 1]); g.lineTo(t[j * 2], t[j * 2 + 1]); g.lineTo(t[i * 2], t[i * 2 + 1]); g.closePath(); };
  for (let i = 0; i < n; i++) { // side facets: lit by the key light, cool sky fill on the shadow side, warm ground bounce at the foot
    const j = (i + 1) % n, mx = (o[i * 2] + o[j * 2]) / 2, my = (o[i * 2 + 1] + o[j * 2 + 1]) / 2, ml = Math.hypot(mx, my) || 1;
    const dot = (mx / ml) * LIGHT_X + (my / ml) * LIGHT_Y, f = clamp(0.5 + dot * 0.5, 0, 1);
    let c = mulC(mixC(dkC, ltC, f), 0.72 + 0.42 * f); if (dot < 0) c = mixC(c, sky, -dot * 0.12);
    const tx = (t[i * 2] + t[j * 2]) / 2, ty = (t[i * 2 + 1] + t[j * 2 + 1]) / 2;
    const gr = g.createLinearGradient(mx, my, tx, ty);
    gr.addColorStop(0, rgbS(mixC(mulC(c, 0.55), gnd, 0.18))); gr.addColorStop(0.35, rgbS(mulC(c, 0.85))); gr.addColorStop(1, rgbS(mulC(c, 1.05 + f * 0.16)));
    quad(i); g.fillStyle = gr; g.fill();
    // facet grain and a chip or two
    g.save(); quad(i); g.clip();
    for (let q = 0; q < 6 + R * 0.25; q++) { const u = rr(), v = rr(), x = lerp(lerp(o[i * 2], o[j * 2], u), lerp(t[i * 2], t[j * 2], u), v), y = lerp(lerp(o[i * 2 + 1], o[j * 2 + 1], u), lerp(t[i * 2 + 1], t[j * 2 + 1], u), v); g.fillStyle = rr() < 0.55 ? 'rgba(10,8,6,.22)' : 'rgba(255,248,230,' + (0.06 + f * 0.12) + ')'; g.fillRect(x, y, 0.9 + rr() * 1.4, 0.9 + rr() * 1.4); }
    if (rr() < 0.5 && R > 26) { const u = 0.3 + rr() * 0.4, v = 0.3 + rr() * 0.4, x = lerp(lerp(o[i * 2], o[j * 2], u), lerp(t[i * 2], t[j * 2], u), v), y = lerp(lerp(o[i * 2 + 1], o[j * 2 + 1], u), lerp(t[i * 2 + 1], t[j * 2 + 1], u), v), cs = R * 0.07;
      g.beginPath(); g.moveTo(x - cs, y - cs * 0.4); g.lineTo(x + cs * 0.4, y - cs); g.lineTo(x + cs, y + cs * 0.3); g.closePath(); g.fillStyle = 'rgba(10,8,6,.3)'; g.fill(); g.beginPath(); g.moveTo(x - cs, y - cs * 0.4); g.lineTo(x + cs * 0.4, y - cs); g.strokeStyle = 'rgba(255,245,225,.25)'; g.lineWidth = 0.8; g.stroke(); }
    if (pal.deco === 'frost' && dot > -0.3) { const sg = g.createLinearGradient(tx, ty, mx, my); sg.addColorStop(0, 'rgba(244,250,255,.85)'); sg.addColorStop(0.3, 'rgba(244,250,255,0)'); g.fillStyle = sg; g.fillRect(-R * 1.3, -R * 1.3, R * 2.6, R * 2.6); } // snow caught on the upper edge
    g.restore();
    // ridge between facets: a lit edge where the next face turns to the light
    const ridge = clamp(dot * 0.6 + 0.2, 0, 1);
    if (ridge > 0.05) { g.beginPath(); g.moveTo(o[j * 2], o[j * 2 + 1]); g.lineTo(t[j * 2], t[j * 2 + 1]); g.strokeStyle = 'rgba(255,246,226,' + ridge * 0.28 + ')'; g.lineWidth = 0.9; g.stroke(); }
  }
  if (det && pal.deco === 'hive') { // sandstone strata across the side faces
    g.save(); g.beginPath(); polyPath(g, o, 0, 0); g.clip();
    for (let j = 0; j < det.length; j += 2) { const y = det[j], sl = det[j + 1] * R; g.beginPath(); g.moveTo(-R * 1.2, y - sl); g.lineTo(R * 1.2, y + sl); g.strokeStyle = 'rgba(60,36,14,.45)'; g.lineWidth = 1.8; g.stroke(); g.beginPath(); g.moveTo(-R * 1.2, y - sl + 2); g.lineTo(R * 1.2, y + sl + 2); g.strokeStyle = 'rgba(250,220,170,.22)'; g.lineWidth = 1; g.stroke(); }
    g.restore();
  }
  // top face: gradient (bright toward the light), grain, pits, then edges: lit rim on the light side, dark lip on the far side
  let tcx = 0, tcy = 0; for (let i = 0; i < n; i++) { tcx += t[i * 2] / n; tcy += t[i * 2 + 1] / n; }
  const tg = g.createLinearGradient(tcx - R * 0.4, tcy - R * 0.5, tcx + R * 0.4, tcy + R * 0.5);
  tg.addColorStop(0, rgbS(mixC(top, [255, 250, 238], 0.22))); tg.addColorStop(0.55, rgbS(top)); tg.addColorStop(1, rgbS(mulC(top, 0.8)));
  g.beginPath(); polyPath(g, t, 0, 0); g.fillStyle = tg; g.fill();
  g.save(); g.clip();
  { // multi-plane top: a fan of bevelled facets around an off-centre peak, each lit by its own slope, with specular ridges
    const ax = tcx - R * (0.08 + rr() * 0.1), ay = tcy - R * (0.1 + rr() * 0.1);
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, mx = (t[i * 2] + t[j * 2]) / 2 - ax, my = (t[i * 2 + 1] + t[j * 2 + 1]) / 2 - ay, ml = Math.hypot(mx, my) || 1, dot = (mx / ml) * LIGHT_X + (my / ml) * LIGHT_Y;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(t[i * 2], t[i * 2 + 1]); g.lineTo(t[j * 2], t[j * 2 + 1]); g.closePath();
      g.fillStyle = dot > 0 ? 'rgba(255,250,236,' + (dot * 0.2) + ')' : 'rgba(16,12,8,' + (-dot * 0.26) + ')'; g.fill();
    }
    for (let i = 0; i < n; i++) { // ridge from the peak to each corner: bright when it splits a lit facet from a dark one
      const x = t[i * 2] - ax, y = t[i * 2 + 1] - ay, l = Math.hypot(x, y) || 1, side = (-y / l) * LIGHT_X + (x / l) * LIGHT_Y;
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(t[i * 2], t[i * 2 + 1]);
      g.strokeStyle = side > 0 ? 'rgba(255,252,240,' + (0.12 + side * 0.3) + ')' : 'rgba(18,12,8,' + (0.1 - side * 0.18) + ')'; g.lineWidth = side > 0 ? 1.1 : 0.9; g.stroke();
    }
    g.fillStyle = 'rgba(255,255,248,.35)'; g.beginPath(); g.arc(ax, ay, Math.max(0.8, R * 0.03), 0, TAU); g.fill(); // specular glint on the peak
  }
  for (let q = 0; q < 10 + R * 0.6; q++) { const x = tcx + (rr() - 0.5) * R, y = tcy + (rr() - 0.5) * R; g.fillStyle = rr() < 0.5 ? 'rgba(20,14,8,.18)' : 'rgba(255,252,240,.18)'; g.fillRect(x, y, 0.8 + rr() * 1.6, 0.8 + rr() * 1.6); }
  for (let q = 0; q < 1 + R / 25; q++) { const x = tcx + (rr() - 0.5) * R * 0.6, y = tcy + (rr() - 0.5) * R * 0.6, s = 1.2 + rr() * R * 0.05; g.fillStyle = 'rgba(10,8,6,.3)'; g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,250,236,.3)'; g.beginPath(); g.arc(x + s * 0.35, y + s * 0.4, s * 0.7, 0.2, Math.PI * 0.9); g.fill(); } // weathering pits
  if (pal.deco === 'hive') for (let q = 0; q < 2 + R / 18; q++) { // lichen dabs
    const x = tcx + (rr() - 0.5) * R * 0.7, y = tcy + (rr() - 0.5) * R * 0.7, s = 1 + rr() * R * 0.045, col = rr() < 0.6 ? bf.moss : [196, 120, 40];
    g.fillStyle = rgbS(col, 0.5); g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); g.fillStyle = rgbS(mixC(col, [255, 240, 180], 0.4), 0.6); g.beginPath(); g.arc(x - s * 0.25, y - s * 0.3, s * 0.5, 0, TAU); g.fill();
  } else if (pal.deco === 'ash') { g.fillStyle = 'rgba(205,200,192,.16)'; for (let q = 0; q < R * 0.8; q++) g.fillRect(tcx + (rr() - 0.5) * R, tcy + (rr() - 0.5) * R, 1.2, 1.2); }
  if (det && pal.deco === 'frost') { // soft snow cap with a blue-shadowed far edge and a sun-lit crust
    const sc = g.createRadialGradient(det[0] - det[2] * 0.3, det[1] - det[2] * 0.3, det[2] * 0.1, det[0], det[1], det[2]);
    sc.addColorStop(0, '#ffffff'); sc.addColorStop(0.75, '#eef4fa'); sc.addColorStop(1, '#c4d6ea');
    g.fillStyle = sc; g.beginPath(); g.arc(det[0], det[1], det[2], 0, TAU); g.fill();
    g.strokeStyle = 'rgba(120,160,205,.8)'; g.lineWidth = 1.4; g.beginPath(); g.arc(det[0], det[1], det[2], -0.2, Math.PI * 0.95); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 1; g.beginPath(); g.arc(det[0], det[1], det[2] * 0.92, Math.PI * 1.05, Math.PI * 1.7); g.stroke();
  }
  g.restore();
  for (let i = 0; i < n; i++) { // top rim: bright where the edge faces the light, dark lip where it faces away
    const j = (i + 1) % n, ex = t[j * 2] - t[i * 2], ey = t[j * 2 + 1] - t[i * 2 + 1], el = Math.hypot(ex, ey) || 1, nx = ey / el, ny = -ex / el, d = nx * LIGHT_X + ny * LIGHT_Y;
    g.beginPath(); g.moveTo(t[i * 2], t[i * 2 + 1]); g.lineTo(t[j * 2], t[j * 2 + 1]);
    if (d <= 0) continue;
    g.strokeStyle = 'rgba(255,248,228,' + (0.25 + d * 0.5) + ')';
    g.lineWidth = 1 + d * .6;
    g.stroke();
  }
  if (pal.deco !== 'ash') { // moss (hive) or rime (frost) creeping along the lit top rim and down the lit side edges
    const mc = pal.deco === 'frost' ? [236, 246, 255] : bf.moss;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ex = t[j * 2] - t[i * 2], ey = t[j * 2 + 1] - t[i * 2 + 1], el = Math.hypot(ex, ey) || 1, d = (ey / el) * LIGHT_X + (-ex / el) * LIGHT_Y;
      if (d < 0.15) continue;
      for (let q = 0; q < 3 + el * 0.25; q++) {
        const u = rr(), x = t[i * 2] + ex * u + (ey / el) * rr() * 2.5, y = t[i * 2 + 1] + ey * u - (ex / el) * rr() * 2.5, sz = 0.8 + rr() * R * 0.04;
        g.fillStyle = rgbS(mulC(mc, 0.6), 0.5 * d); g.beginPath(); g.arc(x + 0.5, y + 0.6, sz, 0, TAU); g.fill();
        g.fillStyle = rgbS(mixC(mc, [255, 250, 210], 0.35), 0.75 * d); g.beginPath(); g.arc(x, y, sz * 0.7, 0, TAU); g.fill();
      }
    }
  }
  if (det && pal.deco === 'ash') { // the dark bed of the fissure (glow is live)
    g.beginPath(); polyLine(g, det, 0, 0); g.strokeStyle = 'rgba(16,8,4,.8)'; g.lineWidth = 2.2; g.stroke();
    g.beginPath(); polyLine(g, det, 0.8, 1); g.strokeStyle = 'rgba(255,190,140,.1)'; g.lineWidth = 0.7; g.stroke();
  }
  // outer silhouette: thin dark contour, plus a faint back-rim on the shadow side so the rock separates from dark ground
  g.beginPath(); polyPath(g, o, 0, 0);
  g.save(); g.clip();
  g.beginPath(); polyPath(g, o, -0.9, -1.1); g.strokeStyle = rgbS(mixC(sky, [255, 255, 255], 0.3), 0.18); g.lineWidth = 1.4; g.stroke();
  g.restore();
  rk.spr = cv; rk.sprK = k; rk.sprH = H;
}
function drawRock(rk) {
  if (V25.on && t25Rock(rk)) return; // 07o-scenery25
  if (paintRock(rk)) return;
  const k = GT.k || 2;
  if (!rk.spr || rk.sprK !== k) {
    if (!rk.spr) { RS.list.push(rk); if (RS.list.length > RS.cap) { RS.list.sort((a, b) => a.sprU - b.sprU); const old = RS.list.shift(); RS.free.push(old.spr); old.spr = null; if (RS.free.length > 6) RS.free.length = 6; } }
    bakeRock(rk, k);
  }
  rk.sprU = GT.frame;
  ctx.drawImage(rk.spr, rk.x - rk.sprH, rk.y - rk.sprH, rk.sprH * 2, rk.sprH * 2);
  const det = rk.det;
  if (det && G.world.pal.deco === 'ash') { // a thin glowing fissure
    ctx.save(); ctx.translate(rk.x, rk.y); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); for (let k = 0; k < det.length; k += 2) { if (k) ctx.lineTo(det[k], det[k + 1]); else ctx.moveTo(det[k], det[k + 1]); }
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(255,' + (110 + 30 * Math.sin(G.t * 2 + rk.seed)) + ',40,.8)'; ctx.lineWidth = 0.8; ctx.stroke(); ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
  }
}

/* ---------- the Swarm: lit chitin bugs ----------
   Carapace parts (abdomen, thorax+head) are baked per type into sprites for BUG_NB light angles (BUG_SPR, lazily, rebuilt when the
   pixel scale changes); each frame picks the sprite whose baked light matches the world light (top-left) and rotates it.
   Legs (2-bone IK, tripod gait), mandibles, antennae, glows, hurt flash (baked white silhouettes) and the contact shadow are live. */
const BUG = { body: '#c9822e', edge: '#6e3c12', hi: '#f2c45a', head: '#8e4a1a', bile: '#ffb21e', mand: '#efe2c4' };
const BUG_NB = 24, BUG_LA = Math.atan2(LIGHT_Y, LIGHT_X);
const BUG_SPR = { px: 0, c: {}, sil: {}, corpse: {}, legs: {}, shadow: null }, BUG_LF = 16, LEG_STUB = { gait: 0, leg: 0 };
const CHITIN_JOINT = ['#18181e', '#50453e', '#bdac91'];
const BUG_LEG = new Float32Array(36);
const BUG_COL = { // c chitin, p plates, h head, leg colours
  skitter: { c: [176, 104, 38], p: [212, 142, 56], h: [130, 66, 24], lg: ['#2c1608', '#a8682a', '#e0a860'] },
  hunter: { c: [120, 52, 24], p: [168, 80, 36], h: [96, 38, 16], lg: ['#200c04', '#7e3a18', '#c0703c'] },
  spitter: { c: [130, 76, 30], p: [196, 124, 48], h: [128, 64, 24], lg: ['#2a1608', '#9a6028', '#d8a058'] },
  spewer: { c: [116, 66, 28], p: [184, 118, 52], h: [110, 56, 22], lg: ['#24130a', '#8a5426', '#cc9450'] },
  brute: { c: [150, 74, 32], p: [196, 108, 48], h: [112, 52, 22], s: [238, 196, 112], lg: ['#1e0e06', '#8a4a20', '#d08a48'] },
  charger: { c: [136, 68, 28], p: [182, 98, 42], h: [100, 46, 18], s: [226, 196, 150], lg: ['#1c0c04', '#7e421c', '#c88444'] },
  titan: { c: [124, 70, 34], p: [170, 100, 50], h: [90, 46, 22], s: [224, 186, 120], lg: ['#1a0c06', '#6e3e1c', '#b47a44'] },
  flyer: { c: [104, 60, 36], p: [164, 104, 56], h: [84, 44, 24], s: [236, 200, 140], lg: ['#1a0c06', '#5e3418', '#a8703c'] },
  burrower: { c: [118, 86, 56], p: [158, 120, 80], h: [96, 66, 40], s: [214, 196, 156], lg: ['#1a1008', '#6a4a2a', '#b08a5a'] },
};
for (const t in BUG_COL) { const C = BUG_COL[t], dk = (c, k) => { const m = (c[0] + c[1] + c[2]) / 3; return [(c[0] * 0.8 + m * 0.2) * k | 0, (c[1] * 0.8 + m * 0.2) * k | 0, (c[2] * 0.8 + m * 0.2) * k | 0]; }; // glossy dark chitin: deeper, slightly desaturated base so the rim lights read
  C.c = dk(C.c, 0.56); C.p = dk(C.p, 0.62); C.h = dk(C.h, 0.55); }
const BUG_VS = { skitter: 1.5, hunter: 1.5, spitter: 1.5, spewer: 1.34, brute: 1.22, charger: 1.17, titan: 1.08, flyer: 1.5, burrower: 1.34 }; // drawn bigger than the hitbox
function bmix(c, k) { // k > 0 toward warm white, k < 0 toward black
  if (k >= 0) return 'rgb(' + (c[0] + (255 - c[0]) * k | 0) + ',' + (c[1] + (238 - c[1]) * k | 0) + ',' + (c[2] + (196 - c[2]) * k | 0) + ')';
  k = 1 + k; return 'rgb(' + (c[0] * k | 0) + ',' + (c[1] * k | 0) + ',' + (c[2] * k | 0) + ')';
}
function bE(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }
/* shade the current path as a rounded chitin plate: light (lx, ly) in the part's frame, (cx, cy, rx, ry) its bounds, u = one world unit */
function litPath(g, cx, cy, rx, ry, c, lx, ly, u, gloss) {
  const r = Math.max(rx, ry), gr = g.createRadialGradient(cx + lx * rx * 0.5, cy + ly * ry * 0.5, r * 0.04, cx + lx * rx * 0.15, cy + ly * ry * 0.15, r * 1.2);
  gr.addColorStop(0, bmix(c, 0.5)); gr.addColorStop(0.3, bmix(c, 0.06)); gr.addColorStop(1, bmix(c, -0.7));
  g.fillStyle = gr; g.fill();
  g.save(); g.clip();
  const lg = g.createLinearGradient(cx - lx * rx, cy - ly * ry, cx + lx * rx, cy + ly * ry); // cool bounce rim on the shadow side, warm lip on the lit side
  lg.addColorStop(0, 'rgba(150,185,235,.6)'); lg.addColorStop(0.28, 'rgba(150,185,235,0)'); lg.addColorStop(0.7, 'rgba(255,236,190,0)'); lg.addColorStop(1, 'rgba(255,240,200,.9)');
  g.strokeStyle = lg; g.lineWidth = 2.4 * u; g.stroke();
  if (BUG_SPR.dk) gloss *= 0.35;
  if (gloss) { // glossy specular streak across the light
    const sx = cx + lx * rx * 0.48, sy = cy + ly * ry * 0.48, sr = Math.min(rx, ry) * 0.62 * gloss;
    g.save(); g.translate(sx, sy); g.rotate(Math.atan2(ly, lx) + Math.PI / 2); g.scale(1, 0.4);
    const sg = g.createRadialGradient(0, 0, 0, 0, 0, sr); sg.addColorStop(0, 'rgba(255,252,236,.8)'); sg.addColorStop(0.5, 'rgba(255,248,220,.25)'); sg.addColorStop(1, 'rgba(255,248,220,0)');
    g.fillStyle = sg; g.fillRect(-sr, -sr, sr * 2, sr * 2);
    const hr = sr * 0.32; g.fillStyle = 'rgba(255,255,248,.85)'; g.beginPath(); g.ellipse(0, 0, hr, hr * 0.7, 0, 0, TAU); g.fill(); // sharp specular hot spot
    g.restore();
  }
  g.restore();
}
function bPlate(g, x, y, rx, ry, c, L, u, gloss) { // ambient-occluded plate: a soft dark copy behind it first
  g.fillStyle = 'rgba(3,5,10,.78)'; bE(g, x - rx * 0.18 - L[0] * 1.6 * u, y - L[1] * 1.6 * u, rx * 1.05, ry * 1.04); g.fill();
  bE(g, x, y, rx, ry); litPath(g, x, y, rx, ry, c, L[0], L[1], u, gloss);
  if (rx < ry * 1.3) { // segment banding: each overlapping plate darkens toward its rear edge and has a pale front lip, so a row reads as stripes
    g.save(); bE(g, x, y, rx, ry); g.clip();
    const sg = g.createLinearGradient(x - rx, 0, x + rx, 0); sg.addColorStop(0, 'rgba(26,10,2,.62)'); sg.addColorStop(0.38, 'rgba(26,10,2,0)'); sg.addColorStop(0.82, 'rgba(255,236,190,0)'); sg.addColorStop(1, 'rgba(255,236,190,' + (BUG_SPR.dk ? 0.08 : 0.3) + ')');
    g.fillStyle = sg; g.fillRect(x - rx, y - ry, rx * 2, ry * 2); g.restore();
  }
}
function bVent(g, x, y, rx, ry, rot, u) { // a breathing vent: a dark slit with a glowing green core (the live glow is added in drawAlien / the glow map)
  g.save(); g.translate(x, y); g.rotate(rot || 0);
  g.fillStyle = 'rgba(10,4,0,.7)'; bE(g, 0, 0, rx * 1.25, ry * 1.5); g.fill();
  if (BUG_SPR.dk) { g.fillStyle = '#2a3018'; bE(g, 0, 0, rx, ry); g.fill(); g.restore(); return; }
  const vg = g.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry)); vg.addColorStop(0, '#f4ffc0'); vg.addColorStop(0.4, '#8cf046'); vg.addColorStop(1, '#2a6a10');
  g.fillStyle = vg; bE(g, 0, 0, rx, ry); g.fill();
  g.restore();
}
function bSpike(g, x, y, ang, len, w, c, L, u) { // small lit horn
  const ca = Math.cos(ang), sa = Math.sin(ang);
  g.beginPath(); g.moveTo(x - sa * w, y + ca * w); g.lineTo(x + ca * len, y + sa * len); g.lineTo(x + sa * w, y - ca * w); g.closePath();
  litPath(g, x + ca * len * 0.4, y + sa * len * 0.4, len * 0.6, len * 0.6, c, L[0], L[1], u * 0.6, 0);
}
function bSac(g, x, y, rx, ry, L, u, k) { // translucent glowing bile sac, k = brightness (a burst, dull one on corpses)
  const dk = BUG_SPR.dk; if (dk) { rx *= 0.85; ry *= 0.8; }
  bE(g, x, y, rx, ry);
  const gr = g.createRadialGradient(x - L[0] * rx * 0.1, y - L[1] * ry * 0.1, 0, x, y, Math.max(rx, ry));
  if (dk) { gr.addColorStop(0, '#6a4a14'); gr.addColorStop(1, '#2a1806'); }
  else { gr.addColorStop(0, 'rgba(255,' + (226 * k | 0) + ',' + (110 * k | 0) + ',1)'); gr.addColorStop(0.55, 'rgba(240,150,24,1)'); gr.addColorStop(1, 'rgba(120,58,6,1)'); }
  g.fillStyle = gr; g.fill();
  g.save(); g.clip(); g.strokeStyle = 'rgba(130,60,8,.55)'; g.lineWidth = 1.1 * u; // veins
  for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x + rx, y + i * ry * 0.18); g.bezierCurveTo(x + rx * 0.2, y + i * ry * 0.5, x - rx * 0.4, y + i * ry * 0.2, x - rx * 1.05, y + i * ry * 0.45); g.stroke(); }
  const sx = x + L[0] * rx * 0.45, sy = y + L[1] * ry * 0.45, sr = Math.min(rx, ry) * 0.55; // wet gloss
  g.translate(sx, sy); g.rotate(Math.atan2(L[1], L[0]) + Math.PI / 2); g.scale(1, 0.38);
  const sg = g.createRadialGradient(0, 0, 0, 0, 0, sr); sg.addColorStop(0, 'rgba(255,255,240,.9)'); sg.addColorStop(1, 'rgba(255,250,220,0)');
  g.fillStyle = sg; g.fillRect(-sr, -sr, sr * 2, sr * 2);
  g.restore();
}
function bEyes(g, x, y, dy, r, u) {
  for (let s = -1; s <= 1; s += 2) {
    g.fillStyle = '#140804'; bE(g, x, y + s * dy, r * 1.25, r); g.fill();
    if (BUG_SPR.dk) continue;
    g.fillStyle = '#ffd84a'; bE(g, x + r * 0.15, y + s * dy, r * 0.75, r * 0.6); g.fill();
    g.fillStyle = '#fffbe0'; bE(g, x + r * 0.05, y + s * dy - r * 0.25, r * 0.3, r * 0.22); g.fill();
  }
}
/* per type: bounds of the abdomen (a) and the front part (f) in R units, the waist pivot, and the painters (C colours, L light, u world unit) */
const BUG_ART = {
  skitter: { a: [-1.55, -0.78, 0.05, 0.78], f: [-0.32, -0.52, 1.08, 0.52], piv: -0.1,
    abd(g, C, L, u) { bE(g, -0.6, 0, 0.86, 0.6); litPath(g, -0.6, 0, 0.86, 0.6, C.c, L[0], L[1], u, 0);
      for (let k = 0; k < 3; k++) bPlate(g, -1.08 + k * 0.3, 0, 0.32, 0.42 + k * 0.07, C.p, L, u, 0.9);
      for (let s = -1; s <= 1; s += 2) for (let k = 0; k < 3; k++) bSpike(g, -1.05 + k * 0.3, s * (0.4 + k * 0.06), s * 1.9, 0.16, 0.06, C.p, L, u);
      for (let s = -1; s <= 1; s += 2) bVent(g, -1.3, s * 0.22, 0.1, 0.05, s * 0.5, u); },
    front(g, C, L, u) { bPlate(g, 0.18, 0, 0.42, 0.4, C.p, L, u, 1); bPlate(g, 0.68, 0, 0.32, 0.3, C.h, L, u, 0.8); bEyes(g, 0.84, 0, 0.15, 0.07, u); } },
  hunter: { a: [-1.7, -0.62, 0.05, 0.62], f: [-0.3, -0.45, 1.12, 0.45], piv: -0.1,
    abd(g, C, L, u) { bE(g, -0.65, 0, 0.92, 0.45); litPath(g, -0.65, 0, 0.92, 0.45, C.c, L[0], L[1], u, 0);
      for (let k = 0; k < 4; k++) bPlate(g, -1.25 + k * 0.25, 0, 0.26, 0.3 + k * 0.04, C.p, L, u, 0.9);
      for (let k = 0; k < 4; k++) bSpike(g, -1.15 + k * 0.25, 0, Math.PI, 0.3, 0.07, [230, 170, 110], L, u);
      for (let s = -1; s <= 1; s += 2) bVent(g, -1.42, s * 0.17, 0.09, 0.04, s * 0.4, u); },
    front(g, C, L, u) { bPlate(g, 0.15, 0, 0.4, 0.3, C.p, L, u, 1);
      g.fillStyle = 'rgba(10,4,0,.3)'; bE(g, 0.6, 0, 0.36, 0.3); g.fill();
      g.beginPath(); g.moveTo(0.38, -0.26); g.quadraticCurveTo(0.86, -0.32, 1.05, 0); g.quadraticCurveTo(0.86, 0.32, 0.38, 0.26); g.closePath(); litPath(g, 0.68, 0, 0.36, 0.28, C.h, L[0], L[1], u, 0.8);
      bEyes(g, 0.78, 0, 0.13, 0.065, u); } },
  spitter: { a: [-1.75, -0.98, 0.45, 0.98], f: [-0.16, -0.46, 1.12, 0.46], piv: 0.05,
    abd(g, C, L, u) { bE(g, -0.62, 0, 1.0, 0.84); litPath(g, -0.62, 0, 1.0, 0.84, C.c, L[0], L[1], u, 0.4); bSac(g, -0.66, 0, 0.82, 0.66, L, u, 1);
      for (let s = -1; s <= 1; s += 2) bSpike(g, -0.2, s * 0.62, s * 2.3, 0.32, 0.1, C.p, L, u); },
    front(g, C, L, u) { bPlate(g, 0.3, 0, 0.4, 0.36, C.p, L, u, 1); bPlate(g, 0.72, 0, 0.28, 0.26, C.h, L, u, 0.8);
      g.fillStyle = '#1a0a02'; bE(g, 0.97, 0, 0.09, 0.11); g.fill(); g.fillStyle = '#ffc040'; bE(g, 0.98, 0, 0.045, 0.06); g.fill(); bEyes(g, 0.78, 0, 0.16, 0.06, u); } },
  spewer: { a: [-1.8, -1.02, 0.5, 1.02], f: [-0.16, -0.52, 1.18, 0.52], piv: 0.05,
    abd(g, C, L, u) { bE(g, -0.62, 0, 1.06, 0.9); litPath(g, -0.62, 0, 1.06, 0.9, C.c, L[0], L[1], u, 0.4); bSac(g, -0.66, 0, 0.86, 0.72, L, u, 0.9);
      for (let k = 0; k < 3; k++) bPlate(g, -1.15 + k * 0.45, 0, 0.12, 0.7 - Math.abs(k - 1) * 0.12, C.p, L, u, 0.7); },
    front(g, C, L, u) { bPlate(g, 0.3, 0, 0.42, 0.42, C.p, L, u, 1); bPlate(g, 0.75, 0, 0.3, 0.3, C.h, L, u, 0.8);
      g.fillStyle = '#1a0a02'; bE(g, 1.02, 0, 0.12, 0.15); g.fill(); g.fillStyle = '#ffb21e'; bE(g, 1.03, 0, 0.07, 0.09); g.fill(); bEyes(g, 0.8, 0, 0.18, 0.06, u); } },
  brute: { a: [-1.4, -0.98, 0.78, 0.98], f: [0.3, -0.6, 1.3, 0.6], piv: 0.45,
    abd(g, C, L, u) { bE(g, -0.22, 0, 1.02, 0.84); litPath(g, -0.22, 0, 1.02, 0.84, C.c, L[0], L[1], u, 0);
      g.fillStyle = 'rgba(10,4,0,.35)'; bE(g, -1.0, 0, 0.34, 0.4); g.fill(); bE(g, -1.0, 0, 0.3, 0.36); litPath(g, -1.0, 0, 0.3, 0.36, [110, 210, 60], L[0], L[1], u, 1.2); for (let s = -1; s <= 1; s += 2) bVent(g, -1.0, s * 0.13, 0.13, 0.045, 0, u); // soft weak spot with glowing vents
      for (let k = 0; k < 4; k++) { const x = -0.74 + k * 0.33, ry = 0.66 + (k === 1 || k === 2 ? 0.1 : 0); bPlate(g, x, 0, 0.27, ry, C.p, L, u, 0.9);
        for (let s = -1; s <= 1; s += 2) bSpike(g, x - 0.04, s * (ry - 0.12), s * 2.2, 0.26, 0.07, C.s, L, u);
        bSpike(g, x + 0.05, 0, Math.PI, 0.2, 0.06, C.s, L, u); } },
    front(g, C, L, u) { bPlate(g, 0.82, 0, 0.36, 0.42, C.h, L, u, 1);
      for (let s = -1; s <= 1; s += 2) bSpike(g, 0.85, s * 0.22, s * 2.6, 0.38, 0.09, C.s, L, u);
      bEyes(g, 1.02, 0, 0.15, 0.065, u); } },
  charger: { a: [-1.42, -0.95, 0.78, 0.95], f: [0.3, -0.96, 1.52, 0.96], piv: 0.45,
    abd(g, C, L, u) { bE(g, -0.25, 0, 1.06, 0.82); litPath(g, -0.25, 0, 1.06, 0.82, C.c, L[0], L[1], u, 0);
      g.fillStyle = 'rgba(10,4,0,.35)'; bE(g, -1.02, 0, 0.32, 0.38); g.fill(); bE(g, -1.02, 0, 0.28, 0.34); litPath(g, -1.02, 0, 0.28, 0.34, [110, 210, 60], L[0], L[1], u, 1.2); for (let s = -1; s <= 1; s += 2) bVent(g, -1.02, s * 0.12, 0.12, 0.04, 0, u);
      for (let k = 0; k < 5; k++) { const x = -0.82 + k * 0.28, ry = 0.5 + k * 0.06; bPlate(g, x, 0, 0.24, ry, C.p, L, u, 0.9); bSpike(g, x + 0.04, 0, Math.PI, 0.16, 0.05, C.s, L, u); } },
    front(g, C, L, u) { bPlate(g, 0.8, 0, 0.36, 0.4, C.h, L, u, 0.8);
      g.fillStyle = 'rgba(10,4,0,.4)'; g.beginPath(); g.moveTo(0.48, -0.9); g.quadraticCurveTo(1.4, 0, 0.48, 0.9); g.quadraticCurveTo(0.98, 0, 0.48, -0.9); g.fill();
      g.beginPath(); g.moveTo(0.55, -0.88); g.quadraticCurveTo(1.48, 0, 0.55, 0.88); g.quadraticCurveTo(1.05, 0, 0.55, -0.88); g.closePath(); litPath(g, 0.95, 0, 0.45, 0.85, C.s, L[0], L[1], u, 1.1); // pale front plate
      g.strokeStyle = 'rgba(80,50,30,.5)'; g.lineWidth = 1.2 * u; for (let k = 1; k <= 2; k++) { g.beginPath(); g.moveTo(0.62 + k * 0.08, -0.82 + k * 0.12); g.quadraticCurveTo(1.0 + k * 0.12, 0, 0.62 + k * 0.08, 0.82 - k * 0.12); g.stroke(); }
      bEyes(g, 1.18, 0, 0.12, 0.05, u); } },
  titan: { a: [-1.45, -0.98, 0.8, 0.98], f: [0.35, -0.62, 1.32, 0.62], piv: 0.45,
    abd(g, C, L, u) { bE(g, -0.3, 0, 1.06, 0.86); litPath(g, -0.3, 0, 1.06, 0.86, C.c, L[0], L[1], u, 0);
      for (let k = 0; k < 6; k++) { const x = -1.08 + k * 0.3, ry = 0.5 + Math.sin(k / 5 * Math.PI) * 0.2; bPlate(g, x, 0, 0.24, ry, C.p, L, u, 0.9); bSpike(g, x + 0.04, 0, Math.PI, 0.18, 0.05, C.s, L, u); }
      for (let s = -1; s <= 1; s += 2) bSac(g, -0.4, s * 0.64, 0.34, 0.21, L, u, 0.95); },
    front(g, C, L, u) { bPlate(g, 0.86, 0, 0.4, 0.45, C.h, L, u, 1);
      for (let s = -1; s <= 1; s += 2) { bSpike(g, 0.8, s * 0.3, s * 2.5, 0.4, 0.08, C.s, L, u); bSpike(g, 1.05, s * 0.3, s * 0.9, 0.22, 0.05, C.s, L, u); }
      g.fillStyle = '#1a0702'; bE(g, 1.16, 0, 0.1, 0.2); g.fill(); bEyes(g, 1.0, 0, 0.28, 0.06, u); } },
  flyer: { a: [-2.05, -0.46, 0.1, 0.46], f: [-0.32, -0.5, 1.08, 0.5], piv: -0.05, // Descant: a long ringed tail with a sting, a big-eyed head (wings are live)
    abd(g, C, L, u) { bE(g, -0.95, 0, 0.98, 0.32); litPath(g, -0.95, 0, 0.98, 0.32, C.c, L[0], L[1], u, 0);
      for (let k = 0; k < 5; k++) bPlate(g, -0.3 - k * 0.3, 0, 0.17, 0.34 - k * 0.04, C.p, L, u, 0.9);
      bSpike(g, -1.62, 0, Math.PI, 0.4, 0.09, C.s, L, u); },
    front(g, C, L, u) { bPlate(g, 0.12, 0, 0.4, 0.38, C.p, L, u, 1); bPlate(g, 0.66, 0, 0.27, 0.3, C.h, L, u, 0.8); bEyes(g, 0.78, 0, 0.18, 0.09, u); } },
  burrower: { a: [-1.55, -0.92, 0.45, 0.92], f: [0.05, -0.9, 1.5, 0.9], piv: 0.2, // Undertone: a ribbed digger with a pale spade head
    abd(g, C, L, u) { bE(g, -0.5, 0, 1.0, 0.8); litPath(g, -0.5, 0, 1.0, 0.8, C.c, L[0], L[1], u, 0);
      for (let k = 0; k < 4; k++) bPlate(g, -1.05 + k * 0.32, 0, 0.2, 0.7 - Math.abs(k - 1.5) * 0.1, C.p, L, u, 0.7);
      for (let s = -1; s <= 1; s += 2) bSpike(g, -0.4, s * 0.72, s * 2.0, 0.24, 0.08, C.s, L, u); },
    front(g, C, L, u) { bPlate(g, 0.4, 0, 0.36, 0.42, C.h, L, u, 0.8);
      g.beginPath(); g.moveTo(0.6, -0.86); g.quadraticCurveTo(1.6, -0.5, 1.45, 0); g.quadraticCurveTo(1.6, 0.5, 0.6, 0.86); g.quadraticCurveTo(0.95, 0, 0.6, -0.86); g.closePath(); litPath(g, 1.0, 0, 0.5, 0.8, C.s, L[0], L[1], u, 1.1);
      for (let s = -1; s <= 1; s += 2) bSpike(g, 0.95, s * 0.7, s * 0.6, 0.3, 0.08, C.s, L, u); // digging claws
      bEyes(g, 0.62, 0, 0.2, 0.05, u); } },
};
function bugPx() { return clamp(Math.round(BASE_SCALE * DPR * 4) / 4, 1, 3); }
function bugCheck() {
  // Painted bodies, legs and corpses each have their own fallback. Bake only the parts requested.
  const px = bugPx();
  if (BUG_SPR.px === px) return;
  BUG_SPR.px = px; BUG_SPR.c = {}; BUG_SPR.sil = {}; BUG_SPR.corpse = {}; BUG_SPR.legs = {};
  if (!BUG_SPR.shadow) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(3,5,10,.78)'); gr.addColorStop(0.55, 'rgba(3,5,10,.44)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); BUG_SPR.shadow = c; }
}
function bakeBugPart(type, R, part, la, dark) { // part 'a' or 'f'; la = light angle in the bug's frame
  const A = BUG_ART[type], b = A[part], k = BUG_SPR.px * BUG_VS[type] * R, pad = 2;
  const c = document.createElement('canvas'); c.width = Math.ceil((b[2] - b[0]) * k) + pad * 2; c.height = Math.ceil((b[3] - b[1]) * k) + pad * 2;
  const g = c.getContext('2d'); g.translate(pad - b[0] * k, pad - b[1] * k); g.scale(k, k); g.lineJoin = 'round'; g.lineCap = 'round';
  const C = dark ? BUG_DARK[type] : BUG_COL[type];
  (part === 'a' ? A.abd : A.front)(g, C, [Math.cos(la), Math.sin(la)], 1 / (BUG_VS[type] * R));
  c.ox = b[0] - pad / k; c.oy = b[1] - pad / k; c.w = c.width / k; c.h = c.height / k; // placement in R units
  return c;
}
const BUG_DARK = {}; // corpse palette: charred, desaturated
for (const t in BUG_COL) { const C = BUG_COL[t], d = c => [c[0] * 0.34 + 12 | 0, c[1] * 0.3 + 10 | 0, c[2] * 0.28 + 8 | 0]; BUG_DARK[t] = { c: d(C.c), p: d(C.p), h: d(C.h), s: d(C.s || C.p), lg: ['#140a04', '#3e2612', '#5e4022'] }; }
function bugSprite(type, R, part, bucket) {
  const key = type + part + bucket; let c = BUG_SPR.c[key];
  if (!c) { c = BUG_SPR.c[key] = bakeBugPart(type, R, part, bucket / BUG_NB * TAU, false);
    if (!BUG_SPR.sil[type + part]) { const s = document.createElement('canvas'); s.width = c.width; s.height = c.height; const g = s.getContext('2d'); // white silhouette for hurt flashes
      g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, s.width, s.height); BUG_SPR.sil[type + part] = s; } }
  return c;
}
/* legs: 2-bone IK toward feet that step in a tripod gait (stance pushes back, swing lifts and reaches forward); mode 1 = curled (corpses) */
function bugLegs(g, a, R, w, spread, mode, C) {
  const ph0 = a.gait != null ? a.gait * 1.4 : a.leg * 13, L1 = R * spread * 0.45, L2 = R * spread * 0.56, P = BUG_LEG;
  for (let i = 0; i < 6; i++) {
    const k = (i >> 1) - 1, side = i & 1 ? 1 : -1, ph = ph0 + ((k === 0) !== (side > 0) ? 0 : Math.PI);
    const sw = Math.sin(ph), lift = Math.max(0, Math.cos(ph)), hx = k * R * 0.3, hy = side * R * 0.26;
    let fx, fy;
    if (mode) { // dead: femur sticks out, tibia folds back over the belly
      const o = i * 6, kx = hx + R * (0.08 + k * 0.2), ky = hy + side * R * (0.18 + spread * 0.22);
      P[o] = hx; P[o + 1] = hy; P[o + 2] = kx; P[o + 3] = ky; P[o + 4] = kx + R * (0.12 - k * 0.06); P[o + 5] = ky - side * R * (0.12 + spread * 0.12); continue;
    } else { fx = hx + k * R * spread * 0.4 + sw * R * spread * 0.2; fy = hy + side * R * spread * (0.6 - Math.abs(k) * 0.06 + lift * 0.1); }
    let dx = fx - hx, dy = fy - hy, d = Math.hypot(dx, dy) || 1; const dm = (L1 + L2) * 0.97;
    if (d > dm) { fx = hx + dx / d * dm; fy = hy + dy / d * dm; dx = fx - hx; dy = fy - hy; d = dm; }
    const bend = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)) * (k < 0 ? side : -side) * (mode ? -1.4 : 1), ka = Math.atan2(dy, dx) + bend;
    const o = i * 6; P[o] = hx; P[o + 1] = hy; P[o + 2] = hx + Math.cos(ka) * L1; P[o + 3] = hy + Math.sin(ka) * L1; P[o + 4] = fx; P[o + 5] = fy;
  }
  const passes = 3;
  for (let pass = 0; pass < passes; pass++) {
    g.strokeStyle = CHITIN_JOINT[pass]; const ww = pass === 0 ? w + 0.65 : pass === 1 ? w : w * 0.32;
    for (let seg = 0; seg < 2; seg++) {
      g.lineWidth = seg ? ww * 0.62 : ww; g.beginPath();
      for (let i = 0; i < 6; i++) { const o = i * 6 + seg * 2; g.moveTo(P[o] + (pass === 2 ? -0.3 : 0), P[o + 1] - (pass === 2 ? 0.3 : 0)); g.lineTo(P[o + 2] + (pass === 2 ? -0.3 : 0), P[o + 3] - (pass === 2 ? 0.3 : 0)); }
      g.stroke();
    }
  }
}
function bugLegFrame(type, R, f) { // legs baked per gait frame (BUG_LF per stride), drawn in the bug's frame
  const arr = BUG_SPR.legs[type] || (BUG_SPR.legs[type] = []); let c = arr[f]; if (c) return c;
  const LW = BUG_LEGW[type], e = R * (0.32 + LW[1] * 1.05) + LW[0] + 2, k = BUG_SPR.px * BUG_VS[type], sz = Math.ceil(e * 2 * k);
  c = arr[f] = document.createElement('canvas'); c.width = c.height = sz; c.e = e / R; // size in R units
  const g = c.getContext('2d'); g.translate(sz / 2, sz / 2); g.scale(k, k); g.lineCap = 'round'; g.lineJoin = 'round';
  LEG_STUB.gait = f / BUG_LF * TAU / 1.4; bugLegs(g, LEG_STUB, R, LW[0], LW[1], 0, BUG_COL[type]);
  return c;
}
const BUG_LEGW = { skitter: [1.4, 1.75], hunter: [1.2, 2.15], spitter: [1.7, 1.55], spewer: [2.1, 1.5], brute: [2.9, 1.3], charger: [3, 1.28], titan: [4.6, 1.25], flyer: [1.5, 1.1], burrower: [2.4, 1.35] }; // thin jointed legs (the painted bodies carry the bulk)
function bugJaws(a, R, open, dark) { // animated mandibles (and antennae on the small ones)
  const t = a.type, big = t === 'brute' || t === 'charger' || t === 'titan';
  const hx = R * (t === 'skitter' ? 0.92 : t === 'hunter' ? 0.98 : t === 'spitter' ? 0.92 : t === 'spewer' ? 0.98 : t === 'charger' ? 1.12 : t === 'titan' ? 1.18 : 1.1);
  ctx.fillStyle = dark ? '#5a4a36' : BUG.mand; ctx.strokeStyle = dark ? '#1a0e06' : '#3c1e0a'; ctx.lineWidth = big ? 1.6 : 1.1;
  const m = R * (big ? 0.75 : t === 'hunter' ? 0.62 : 0.5), wd = R * (big ? 0.16 : 0.1); ctx.beginPath();
  for (let s = -1; s <= 1; s += 2) { // both mandibles in one path, each rotated about its base
    const bx = hx, by = s * R * (big ? 0.16 : 0.12), c = Math.cos(s * open), n = Math.sin(s * open), P = (x, y) => [bx + x * c - y * n, by + x * n + y * c];
    let q = P(0, -s * wd * 0.6); ctx.moveTo(q[0], q[1]);
    q = P(m * 0.7, s * wd * 1.6); const q2 = P(m, -s * wd * 0.2); ctx.quadraticCurveTo(q[0], q[1], q2[0], q2[1]);
    q = P(m * 0.55, s * wd * 0.6); const q3 = P(0, s * wd * 0.6); ctx.quadraticCurveTo(q[0], q[1], q3[0], q3[1]); ctx.closePath();
  }
  ctx.fill(); ctx.stroke();
  if (!dark && (t === 'skitter' || t === 'hunter')) { // twitching antennae
    const tw = Math.sin(G.t * 7 + a.leg * 3) * 0.25, hx2 = R * 0.82;
    ctx.strokeStyle = '#3c1e0a'; ctx.lineWidth = 1; ctx.beginPath();
    for (let s = -1; s <= 1; s += 2) { ctx.moveTo(hx2, s * R * 0.16); ctx.quadraticCurveTo(hx2 + R * 0.5, s * R * (0.45 + tw * s), hx2 + R * 0.75, s * R * (0.75 + tw)); }
    ctx.stroke();
  }
}
/* sprite offsets from hitReact / the skitter bite (04-entities): a jolt back along the hit, a wobble while staggered, a
   rear-back and snap forward for the bite. Shared object, read at once. */
const JOLT = { x: 0, y: 0, z: 0, r: 0, sx: 1, sy: 1, f: 0, s: 0 }; // z up; f, s: the shove in the body's own frame, as a share of R (hitPose, 04n-hits)
function bugJolt(a, R) {
  if (a.dk) return a.dk; // dying: posed by killPose (04n-kills)
  const J = JOLT; J.x = J.y = J.z = J.r = J.f = J.s = 0; J.sx = J.sy = 1;
  hitPose(a, R, J);
  if (a.stag > 0) J.r += Math.sin(G.t * 40) * 0.12 * Math.min(1, a.stag / 0.12);
  const c = Math.cos(a.ang), sn = Math.sin(a.ang);
  if (a.bite > 0) { const m = -R * 0.22 * (1 - a.bite / 0.16); J.x += c * m; J.y += sn * m; J.sy *= 1.06; }
  else if (a.lunge > 0) { const m = R * 0.45 * (a.lunge / 0.12); J.x += c * m; J.y += sn * m; J.sx *= 1.1; }
  blaJolt(a, J, R); // ducking, rocking, scrambling up (04n-blast)
  if (a.boss) cantorPose(a, J); // 04o
  return J;
}
function drawAlien(a) {
  if (P25.on && sw25Hook(sw25Alien, a, v25Z(a))) return; // 2.5D view (07q-swarm25)
  if (a.colo) return; // colossus parts are drawn by drawColoAir (04i-colossi)
  if (a.d && a.d.sp && a.d.sp.draw && a.d.sp.draw(a)) return; // special types (04n-specials)
  if (a.d && a.d.mach) { drawMachine(a); return; }
  if (a.d && a.d.coda) { drawCoda(a); return; }
  if (a.type === 'flyer') { drawFlyerShadow(a); drawFlyer(a); return; }
  if (a.under) { drawMound(a); return; }
  const ga0 = ctx.globalAlpha;
  if (a.stalk) { // a Stalker fades almost out of sight until something reveals it
    const want = stalkerSeen(a) ? 1 : 0.09; a.cl = a.cl == null ? want : a.cl + (want - a.cl) * 0.15; ctx.globalAlpha = ga0 * a.cl;
  }
  const jo = bugJolt(a, a.r);
  if (!swarmAlien(a, jo)) drawAlienProc(a, jo); // pre-rendered creature (07e-paint-bugs), else the procedural one below
  drawAlienMarks(a, jo);
  ctx.globalAlpha = ga0;
}
/* procedural fallback body (while the painted atlases load, or with painted art off) */
function drawAlienProc(a, jo) {
  bugCheck();
  const s = a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1; /* emerge can exceed 0.5 for later aliens in a group */
  const R = a.r, t = a.type, A = BUG_ART[t] || BUG_ART.skitter, vs = BUG_VS[t] || 1.35;
  const crouch = t === 'hunter' && a.state === 1, ang = a.ang;
  ctx.save(); ctx.translate(a.x + R * 0.22, a.y + R * 0.32); ctx.rotate(ang); // soft contact shadow, offset away from the light
  ctx.drawImage(BUG_SPR.shadow, -R * 1.55 * s * vs, -R * 1.05 * s * vs, R * 3.1 * s * vs, R * 2.1 * s * vs);
  ctx.restore();
  ctx.save(); ctx.translate(a.x + jo.x, a.y + jo.y); ctx.rotate(ang + jo.r);
  ctx.scale(s * vs * (crouch ? 0.85 : 1) * jo.sx, s * vs * (crouch ? 1.12 : 1) * jo.sy); // hunters crouch before a leap
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  { const ph = (a.gait != null ? a.gait * 1.4 : a.leg * 13) / TAU * BUG_LF, lf = bugLegFrame(t, R, ((Math.round(ph) % BUG_LF) + BUG_LF) % BUG_LF); ctx.drawImage(lf, -lf.e * R, -lf.e * R, lf.e * 2 * R, lf.e * 2 * R); }
  const fl = a.flash > 0 ? Math.min(1, a.flash / 0.06) * 0.9 : 0;
  const ph = a.gait != null ? a.gait * 1.4 : a.leg * 13, sway = Math.sin(ph) * (t === 'titan' || t === 'brute' || t === 'charger' ? 0.035 : 0.07), pv = A.piv * R;
  const go = ctx.globalCompositeOperation;
  ctx.save(); ctx.translate(pv, 0); ctx.rotate(sway); ctx.translate(-pv, 0);
  if (t === 'spitter' || t === 'spewer') { const br = 1 + Math.sin(G.t * 3 + a.leg) * 0.025; ctx.translate(-R * 0.6, 0); ctx.scale(br, br); ctx.translate(R * 0.6, 0); } // breathing sac
  const la = ((Math.round((BUG_LA - ang) / TAU * BUG_NB) % BUG_NB) + BUG_NB) % BUG_NB, sa = bugSprite(t, R, 'a', la);
  ctx.drawImage(sa, sa.ox * R, sa.oy * R, sa.w * R, sa.h * R);
  if (t === 'spitter' || t === 'spewer' || t === 'titan') { // the bile glows and throbs
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,170,40,' + (0.14 + 0.12 * Math.sin(G.t * 5 + a.leg)) + ')';
    if (t === 'titan') { for (let sd = -1; sd <= 1; sd += 2) { bE(ctx, -R * 0.4, sd * R * 0.64, R * 0.3, R * 0.18); ctx.fill(); } }
    else { bE(ctx, -R * 0.66, 0, R * 0.7, R * 0.56); ctx.fill(); }
    ctx.globalCompositeOperation = go;
  }
  if (a.d && a.d.rear) { const pu = 0.6 + 0.4 * Math.sin(G.t * 4 + a.leg); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(130,255,80,' + (0.16 + 0.3 * pu) + ')'; bE(ctx, -R * 1.0, 0, R * 0.26, R * 0.32); ctx.fill(); ctx.globalCompositeOperation = go; } // soft weak spot pulses
  if (fl) { const si = BUG_SPR.sil[t + 'a']; ctx.globalAlpha = fl; ctx.drawImage(si, sa.ox * R, sa.oy * R, sa.w * R, sa.h * R); ctx.globalAlpha = 1; }
  ctx.restore();
  const open = 0.12 + 0.22 * (0.5 + 0.5 * Math.sin(G.t * (a.aggro ? 11 : 4) + a.leg * 5)) + (a.state === 1 ? 0.25 : 0);
  bugJaws(a, R, open, false);
  const sf = bugSprite(t, R, 'f', la);
  ctx.drawImage(sf, sf.ox * R, sf.oy * R, sf.w * R, sf.h * R);
  if (fl) { ctx.globalAlpha = fl; ctx.drawImage(BUG_SPR.sil[t + 'f'], sf.ox * R, sf.oy * R, sf.w * R, sf.h * R); ctx.globalAlpha = 1; }
  if (t === 'titan' && a.state >= 1) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,220,120,.9)'; bE(ctx, R * 1.16, 0, R * (a.state === 1 ? 0.1 + 0.05 * Math.sin(G.t * 30) : 0.16), R * (a.state === 1 ? 0.16 + 0.06 * Math.sin(G.t * 30) : 0.24)); ctx.fill(); ctx.globalCompositeOperation = go; }
  if ((t === 'brute' || t === 'charger') && a.state === 1 && Math.sin(G.t * 40) > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,110,50,.35)'; bE(ctx, 0, 0, R * 1.1, R * 0.85); ctx.fill(); ctx.globalCompositeOperation = go; } // winding up
  if (a.burn > 0 || a.slow > 0) { // on fire: charred with a flicker; gassed: sickly green
    if (a.burn > 0) { ctx.fillStyle = 'rgba(40,15,5,.35)'; bE(ctx, -R * 0.2, 0, R * 0.95, R * 0.7); ctx.fill(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,120,30,' + (0.25 + 0.15 * Math.sin(G.t * 25 + a.leg * 7)) + ')'; bE(ctx, -R * 0.2, 0, R * 1.05, R * 0.8); ctx.fill(); }
    else { ctx.fillStyle = 'rgba(140,220,80,.25)'; bE(ctx, -R * 0.2, 0, R * 1.0, R * 0.75); ctx.fill(); }
    ctx.globalCompositeOperation = go;
  }
  ctx.restore();
}
/* bars, labels, shield plate, stun ring and the Titan's bile beam: shared by the painted and the procedural bug */
function drawAlienMarks(a, jo) {
  const R = a.r, t = a.type;
  if (a.calling > 0) { bar(a.x, a.y - a.r - 22, 44, 1 - a.calling / a.callMax, '#ff9a3a'); ctx.fillStyle = Math.sin(G.t * 16) > 0 ? '#ff9a3a' : '#fff'; ctx.font = '700 16px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', a.x, a.y - a.r - 26); }
  if (a.shield && !paintShield(a, jo)) { // Shield Skitter: a plate across its front (shots from the front bounce; flank it or use a blast)
    ctx.save(); ctx.translate(a.x + jo.x, a.y + jo.y); ctx.rotate(a.ang); ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(110,150,190,.55)'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(0, 0, R * 1.4, -1, 1); ctx.stroke();
    ctx.strokeStyle = '#d6dee8'; ctx.lineWidth = 4; ctx.stroke(); ctx.restore();
  }
  if (a.stun > 0 && !blaDown(a)) { ctx.strokeStyle = 'rgba(140,220,255,' + (0.5 + 0.4 * Math.sin(G.t * 12)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, a.y, a.r + 5, 0, TAU); ctx.stroke(); }
  if ((t === 'brute' || t === 'charger' || t === 'spewer') && a.hp < a.max && !a.boss) bar(a.x, a.y - a.r - 14, 44, a.hp / a.max, '#ff6b4a');
  if (t === 'titan') {
    bar(a.x, a.y - a.r - 24, 140, a.hp / a.max, '#ffb21e');
    ctx.fillStyle = '#ffb21e'; ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('BILE TITAN', a.x, a.y - a.r - 30);
    if (a.state === 2) { // bile beam
      const ca = Math.cos(a.beamA), sa2 = Math.sin(a.beamA), x0 = a.x + ca * a.r, y0 = a.y + sa2 * a.r, bl = a.beamL == null ? 380 : a.beamL, x1 = x0 + ca * bl, y1 = y0 + sa2 * bl;
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,160,30,.3)'; ctx.lineWidth = 30 + Math.sin(G.t * 40) * 4; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,210,90,.8)'; ctx.lineWidth = 11; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,220,.9)'; ctx.lineWidth = 3; ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }
  }
}
/* Descant: the body is drawn at (x, y) (that is where you shoot it); its shadow falls on the ground away from the light, farther and
   softer the higher it flies (a.h). Drawn after the soldier (09-render) so it sits above the ground layer. */
function drawFlyerShadow(a) {
  if (P25.on && sw25Hook(sw25FlyerShadow, a, groundZ(a.x, a.y))) return;
  bugCheck();
  const h = a.h || 0, R = a.r, k = 1 - Math.min(0.5, h / 160), s = a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1;
  ctx.save(); ctx.globalAlpha *= 1 - Math.min(0.35, h / 200);
  ctx.translate(a.x + R * 0.2 + h * 0.9, a.y + R * 0.3 + h * 1.3); ctx.rotate(a.ang); ctx.scale(k * s * BUG_VS.flyer, k * s * BUG_VS.flyer);
  ctx.drawImage(BUG_SPR.shadow, -R * 1.6, -R * 1.8, R * 3.2, R * 3.6); // soft wingspan blur
  const fl = a.state === 2 ? 0.45 : 0.3 + 0.7 * Math.abs(Math.cos(G.t * 30 + a.leg * 7));
  ctx.fillStyle = 'rgba(8,4,2,.62)'; bE(ctx, -R * 0.6, 0, R * 1.3, R * 0.32); ctx.fill(); bE(ctx, R * 0.55, 0, R * 0.42, R * 0.36); ctx.fill(); // body silhouette
  ctx.fillStyle = 'rgba(8,4,2,.36)'; for (let sd = -1; sd <= 1; sd += 2) { flyerWing(R, sd, 1.75, 0.55, a.state === 2 ? 1.1 : 0.35, fl); ctx.fill(); }
  ctx.restore();
}
function flyerWing(R, side, len, wid, sw, flap) { // one membrane wing in the bug's frame, rooted at the thorax
  const rx = R * 0.12, ry = side * R * 0.18, ex = rx - R * sw, ey = ry + side * R * len * flap;
  ctx.beginPath(); ctx.moveTo(rx, ry);
  ctx.quadraticCurveTo(rx + R * 0.35, ry + side * R * len * flap * 0.55, ex, ey);
  ctx.quadraticCurveTo(rx - R * wid, ry + side * R * len * flap * 0.5, rx - R * 0.15, ry);
  ctx.closePath();
}
function drawFlyer(a) {
  if (P25.on && sw25Hook(sw25Flyer, a, v25Z(a))) return;
  if (paintFlyer(a)) return;
  bugCheck();
  const ga0 = ctx.globalAlpha, t = 'flyer', R = a.r, h = a.h || 0, vs = BUG_VS[t], dive = a.state === 2;
  const s = (a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1) * (1 + h / 260); // a little bigger the higher (closer) it is
  const jo = bugJolt(a, R);
  ctx.save(); ctx.translate(a.x + jo.x, a.y + jo.y - jo.z * 0.6); ctx.rotate(a.ang + jo.r); ctx.scale(s * vs * jo.sx, s * vs * jo.sy); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const lf = bugLegFrame(t, R, 0); ctx.drawImage(lf, -lf.e * R * 0.7, -lf.e * R * 0.7, lf.e * 1.4 * R, lf.e * 1.4 * R); // legs tucked in flight
  const ph = G.t * (dive ? 14 : a.state === 1 ? 40 : 30) + a.leg * 7, fl = dive ? 0.45 : 0.3 + 0.7 * Math.abs(Math.cos(ph)); // diving: wings swept back
  for (let ghost = 1; ghost >= 0; ghost--) { // a faint motion ghost of the last wingbeat, then the wings
    const f2 = ghost ? 0.3 + 0.7 * Math.abs(Math.cos(ph - 0.6)) : fl;
    for (let pair = 0; pair < 2; pair++) for (let side = -1; side <= 1; side += 2) {
      flyerWing(R, side, pair ? 1.35 : 1.75, pair ? 0.7 : 0.55, (dive ? 1.1 : 0.35) + pair * 0.45, f2);
      ctx.fillStyle = ghost ? 'rgba(230,214,180,.12)' : 'rgba(232,216,178,' + (pair ? 0.3 : 0.38) + ')'; ctx.fill();
      if (!ghost) { ctx.strokeStyle = 'rgba(70,36,14,.75)'; ctx.lineWidth = 0.9; ctx.stroke();
        ctx.strokeStyle = 'rgba(90,50,20,.45)'; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(R * 0.1, side * R * 0.2); ctx.lineTo(R * 0.1 - R * ((dive ? 1.1 : 0.35) + pair * 0.45) * 0.8, side * R * 0.2 + side * R * (pair ? 1.35 : 1.75) * f2 * 0.8); ctx.stroke(); } // a vein
    }
  }
  let la = (BUG_LA - a.ang) / TAU * BUG_NB; la = ((Math.round(la) % BUG_NB) + BUG_NB) % BUG_NB;
  const sa = bugSprite(t, R, 'a', la), sf = bugSprite(t, R, 'f', la), flash = a.flash > 0 ? Math.min(1, a.flash / 0.06) * 0.9 : 0;
  const curl = dive ? 0 : Math.sin(G.t * 6 + a.leg) * 0.08; // the tail sways
  ctx.save(); ctx.rotate(curl); ctx.drawImage(sa, sa.ox * R, sa.oy * R, sa.w * R, sa.h * R);
  if (flash) { ctx.globalAlpha = ga0 * flash; ctx.drawImage(BUG_SPR.sil[t + 'a'], sa.ox * R, sa.oy * R, sa.w * R, sa.h * R); ctx.globalAlpha = ga0; }
  ctx.restore();
  bugJaws(a, R, a.state === 1 ? 0.6 : 0.15 + 0.1 * Math.sin(G.t * 9 + a.leg), false);
  ctx.drawImage(sf, sf.ox * R, sf.oy * R, sf.w * R, sf.h * R);
  if (flash) { ctx.globalAlpha = ga0 * flash; ctx.drawImage(BUG_SPR.sil[t + 'f'], sf.ox * R, sf.oy * R, sf.w * R, sf.h * R); ctx.globalAlpha = ga0; }
  if (a.state === 1 && Math.sin(G.t * 40) > 0) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,110,50,.35)'; bE(ctx, -R * 0.4, 0, R * 1.3, R * 0.6); ctx.fill(); ctx.globalCompositeOperation = go; } // screeching
  if (a.burn > 0) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,120,30,' + (0.25 + 0.15 * Math.sin(G.t * 25 + a.leg * 7)) + ')'; bE(ctx, -R * 0.5, 0, R * 1.2, R * 0.6); ctx.fill(); ctx.globalCompositeOperation = go; }
  ctx.restore();
  if (a.stun > 0 && !blaDown(a)) { ctx.strokeStyle = 'rgba(140,220,255,' + (0.5 + 0.4 * Math.sin(G.t * 12)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, a.y, a.r + 5, 0, TAU); ctx.stroke(); }
  ctx.globalAlpha = ga0;
}
/* Undertone underground: a dirt mound that ripples along; swelling (about to burst) it grows, cracks and glows */
function drawMound(a) {
  if (P25.on && sw25Hook(sw25Mound, a, groundZ(a.x, a.y))) return;
  if (paintMound(a)) return;
  const R = a.r, sw = a.state === 1 ? 1 - clamp(a.stT / 0.7, 0, 1) : 0, still = !a.aggro, pal = G.world ? G.world.pal : null;
  const rx = R * (1.25 + sw * 0.5), ry = R * (0.95 + sw * 0.4), bob = Math.sin(G.t * 14 + a.leg) * (still ? 0.3 : 1.2);
  ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(a.ang);
  ctx.fillStyle = 'rgba(0,0,0,' + (still ? 0.12 : 0.28) + ')'; bE(ctx, R * 0.25, R * 0.25, rx * 1.1, ry * 1.05); ctx.fill();
  const g = ctx.createRadialGradient(-rx * 0.3, -ry * 0.35, 0, 0, 0, rx);
  const dirt = pal ? pal.dirt : '#6e5232', top = pal ? pal.rim : '#a88a5c';
  g.addColorStop(0, top); g.addColorStop(0.55, dirt); g.addColorStop(1, 'rgba(30,20,10,.9)');
  ctx.globalAlpha *= still ? 0.55 : 1;
  ctx.fillStyle = g; bE(ctx, bob, 0, rx, ry); ctx.fill();
  ctx.strokeStyle = 'rgba(30,18,8,.6)'; ctx.lineWidth = 1.4; ctx.beginPath(); // clods and cracks
  for (let k = 0; k < 5; k++) { const an = k * 1.3 + a.leg, l = rx * (0.4 + 0.15 * (k % 2)); ctx.moveTo(Math.cos(an) * rx * 0.15, Math.sin(an) * ry * 0.15); ctx.lineTo(Math.cos(an) * l, Math.sin(an) * l * ry / rx); }
  ctx.stroke();
  if (!still) { ctx.fillStyle = 'rgba(30,20,10,.45)'; for (let k = 1; k <= 3; k++) { bE(ctx, -rx - k * R * 0.55, Math.sin(G.t * 9 + k) * 2, R * (0.42 - k * 0.09), R * (0.32 - k * 0.07)); ctx.fill(); } } // the furrow behind it
  if (sw > 0) { ctx.strokeStyle = 'rgba(255,150,50,' + (0.4 + 0.5 * sw) + ')'; ctx.lineWidth = 2; ctx.beginPath(); for (let k = 0; k < 6; k++) { const an = k * 1.05 + 0.3; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(an) * rx * 0.85, Math.sin(an) * ry * 0.85); } ctx.stroke(); }
  ctx.restore();
}
/* screen-space warnings (from drawTelegraphs, above the lighting): a Descant's dive spot as a growing dark shadow with a red ring,
   an Undertone's burst ring while its mound swells */
function drawFlyerMarks() {
  const z = SCALE;
  for (const a of G.aliens) {
    if (a.hp <= 0) continue;
    let x, y, f, R;
    if (a.type === 'flyer' && (a.state === 1 || a.state === 2)) { x = a.tx; y = a.ty; f = a.state === 1 ? 1 - clamp(a.stT / 0.6, 0, 1) * 0.6 : 1; R = 26; }
    else if (a.type === 'burrower' && a.state === 1) { x = a.x; y = a.y; f = 1 - clamp(a.stT / 0.7, 0, 1); R = 50; }
    else continue;
    const sx = w2sx(x), sy = w2sy(y, groundZ(x, y));
    if (sx < -100 || sy < -100 || sx > VW + 100 || sy > VH + 100) continue;
    const pulse = 0.5 + 0.5 * Math.sin(G.t * 26), r = R * z * (0.45 + 0.55 * f);
    ctx.fillStyle = 'rgba(10,4,2,' + (0.12 + 0.18 * f) + ')'; ctx.beginPath(); ctx.ellipse(sx, sy, r, r * 0.7, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,80,40,' + (0.6 + 0.4 * pulse) + ')'; ctx.lineWidth = 3; ctx.setLineDash([7, 5]);
    ctx.beginPath(); ctx.ellipse(sx, sy, R * z, R * z * 0.7, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  }
}
/* corpse decal: the bug flipped on its back with its legs curled, charred; baked once per type; fades after 20 s */
const CORPSE_STUB = { type: 'skitter', leg: 0, state: 0 };
function bugCorpse(type, R) {
  let c = BUG_SPR.corpse[type]; if (c) return c;
  const A = BUG_ART[type], vs = BUG_VS[type], k = BUG_SPR.px * vs, e = R * 2.2, sz = Math.ceil(e * 2 * k);
  c = BUG_SPR.corpse[type] = document.createElement('canvas'); c.width = c.height = sz; c.e = e / R;
  const g = c.getContext('2d'); g.translate(sz / 2, sz / 2); g.scale(k, k); g.lineCap = 'round'; g.lineJoin = 'round';
  const L = [LIGHT_X, -LIGHT_Y], u = 1 / (vs * R), C = BUG_DARK[type], LW = BUG_LEGW[type];
  g.fillStyle = 'rgba(0,0,0,.35)'; bE(g, R * 0.1, 0, R * 1.3, R * 0.9); g.fill();
  BUG_SPR.dk = true; g.save(); g.scale(R, R); A.abd(g, C, L, u); A.front(g, C, L, u); g.restore(); BUG_SPR.dk = false;
  g.fillStyle = 'rgba(90,60,10,.45)'; bE(g, -R * 0.4, R * 0.1, R * 0.45, R * 0.3); g.fill(); // burst belly
  CORPSE_STUB.type = type; bugLegs(g, CORPSE_STUB, R, LW[0] * 0.9, LW[1], 1, C);
  return c;
}
/* a corpse slides along its killing blow (corpseKick in 04-entities) and settles: pure in age, so nothing to update */
function drawCorpse(d) {
  if (killDraw(d)) return; // still going down (04n-kills)
  if (P25.on && sw25Hook(sw25Corpse, d, v25Z(d))) return; // 2.5D view (07q-swarm25)
  if (V25.on && ti25WreckHook(d)) return; // Tithe wrecks (07s-tithe25)
  if (d.body) { drawBody25(d); return; } // thrown bodies on maps with heights (04k)
  if (!d.vx && !d.vy) { drawCorpse0(d); return; }
  const f = killSlide(d), r0 = d.rot;
  d.rot = r0 + d.spin * f; ctx.save(); ctx.translate(d.vx * f, d.vy * f);
  drawCorpse0(d);
  ctx.restore(); d.rot = r0;
}
function drawCorpse0(d) {
  const age = G.t - d.t0;
  if (age > 20) { d.on = false; return; }
  { const S = ALIENS[d.type] && ALIENS[d.type].sp; if (S && S.corpse && S.corpse(d)) return; }
  if (ALIENS[d.type] && ALIENS[d.type].mach) { drawMachWreck(d); return; }
  if (ALIENS[d.type] && ALIENS[d.type].coda) { drawCodaHusk(d); return; }
  if (paintCorpse(d, age) || !BUG_ART[d.type]) return;
  bugCheck();
  const c = bugCorpse(d.type, d.r), vs = BUG_VS[d.type], sink = 1 - Math.min(1, age / 20) * 0.12; // slowly settles
  ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot + 0.4); ctx.scale(vs * sink, -vs * sink);
  ctx.globalAlpha = Math.min(1, (20 - age) / 3) * 0.92;
  ctx.drawImage(c, -c.e * d.r, -c.e * d.r, c.e * 2 * d.r, c.e * 2 * d.r);
  ctx.restore(); ctx.globalAlpha = 1;
}

/* ---------- sentries ---------- */
const TURRET_PER = { sentry: 0.085, mortar: 2.2, rsentry: 1.6 }; // fire periods, only used for the recoil look
function metalFill(x0, y0, x1, y1, c0, c1, c2) { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, c0); g.addColorStop(0.5, c1); g.addColorStop(1, c2); return g; }
function drawTurret(t) {
  if (V25.on && pl25Hook(pl25Turret, t)) return; // 2.5D (07p-machines25)
  const p = G.player, D = TURRET_DEF[t.type], showRing = t.ringT > 0 || (!p.dead && d2(p.x, p.y, t.x, t.y) < 60 * 60);
  if (showRing) { // range: shown for a few seconds after landing, and while you stand next to it
    const a = t.ringT > 0 ? Math.min(1, t.ringT) : 0.7;
    ctx.setLineDash([8, 10]); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(120,255,110,' + 0.35 * a + ')';
    ctx.beginPath(); ctx.arc(t.x, t.y, D.range, 0, TAU); ctx.stroke();
    if (D.minR) { ctx.strokeStyle = 'rgba(255,120,80,' + 0.3 * a + ')'; ctx.beginPath(); ctx.arc(t.x, t.y, D.minR, 0, TAU); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  if (!paintTurret(t)) { // painted art (07j) or the procedural turret
  bugCheck(); ctx.drawImage(BUG_SPR.shadow, t.x - 22, t.y - 18, 52, 44); // soft contact shadow
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) { // tripod legs with a lit edge and foot pads
    ctx.strokeStyle = pass ? '#6a7078' : '#1e2024'; ctx.lineWidth = pass ? 1.4 : 4; ctx.beginPath();
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.5; ctx.moveTo(t.x, t.y); ctx.lineTo(t.x + Math.cos(a) * 22, t.y + Math.sin(a) * 22); }
    ctx.stroke();
  }
  ctx.fillStyle = '#2a2d31'; for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.5; ctx.beginPath(); ctx.arc(t.x + Math.cos(a) * 22, t.y + Math.sin(a) * 22, 3, 0, TAU); ctx.fill(); }
  { const g = ctx.createRadialGradient(t.x + LIGHT_X * 6, t.y + LIGHT_Y * 6, 1, t.x, t.y, 14); g.addColorStop(0, '#9aa0a8'); g.addColorStop(0.6, '#4a4f56'); g.addColorStop(1, '#202226'); // turntable
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(t.x, t.y, 13, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(190,212,228,.21)'; ctx.lineWidth = 1.2; ctx.stroke(); }
  const per = TURRET_PER[t.type] * (hasModule('robotics', 3) ? 0.77 : 1), dur = Math.min(0.07, per * 0.6), kick = clamp((t.fireT - per + dur) / dur, 0, 1);
  const la = Math.atan2(LIGHT_Y, LIGHT_X) - t.ang, lx = Math.cos(la), ly = Math.sin(la); // light in the turret's frame
  const M = (x0, y0, w, h) => metalFill(x0 + w / 2 - lx * w / 2, y0 + h / 2 - ly * h / 2, x0 + w / 2 + lx * w / 2, y0 + h / 2 + ly * h / 2, '#2a2d32', '#5c6168', '#a8aeb6');
  ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.ang);
  ctx.strokeStyle = 'rgba(190,212,228,.21)'; ctx.lineWidth = 1;
  if (t.type === 'mortar') {
    const rc = kick * 5;
    ctx.fillStyle = M(-14, -14, 28, 28); ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = M(2 - rc, -6, 20, 12); ctx.fillRect(2 - rc, -6, 20, 12); ctx.strokeRect(2 - rc, -6, 20, 12);
    ctx.fillStyle = '#3a3e44'; ctx.fillRect(5 - rc, -6.5, 2, 13); ctx.fillRect(14 - rc, -6.5, 2, 13); // bands
    ctx.fillStyle = '#0c0d0f'; ctx.beginPath(); ctx.arc(22 - rc, 0, 5, 0, TAU); ctx.fill(); ctx.strokeStyle = '#6a7078'; ctx.lineWidth = 1.2; ctx.stroke();
    if (kick > 0.4) { ctx.fillStyle = 'rgba(200,200,190,' + kick * 0.5 + ')'; ctx.beginPath(); ctx.arc(26, 0, 6 + (1 - kick) * 8, 0, TAU); ctx.fill(); }
    ctx.fillStyle = (Math.sin(G.t * 4) > 0) ? '#7dff5a' : '#2a6a1a'; ctx.beginPath(); ctx.arc(-7, 0, 3, 0, TAU); ctx.fill();
  } else if (t.type === 'rsentry') {
    const rc = kick * 4;
    ctx.fillStyle = M(-12, -12, 22, 24); ctx.fillRect(-12, -12, 22, 24); ctx.strokeRect(-12, -12, 22, 24);
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(-12, -12, 22, 3);
    for (const yy of [-10, 2]) { ctx.fillStyle = M(4 - rc, yy, 20, 8); ctx.fillRect(4 - rc, yy, 20, 8); ctx.fillStyle = '#aab4bf'; ctx.fillRect(4 - rc, yy, 20, 0.8); ctx.fillStyle = '#1a1c20'; ctx.fillRect(8 - rc, yy + 0.5, 1.5, 7); } // twin launch tubes
    ctx.fillStyle = '#ff8a3a'; ctx.fillRect(22 - rc, -9, 3, 6); ctx.fillRect(22 - rc, 3, 3, 6);
    if (kick > 0.3) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,170,80,' + kick * 0.6 + ')'; ctx.beginPath(); ctx.arc(-14, -6, 5 * kick, 0, TAU); ctx.arc(-14, 6, 5 * kick, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = go; } // backblast
    ctx.fillStyle = (Math.sin(G.t * 4) > 0) ? '#ffb070' : '#7a3a10'; ctx.beginPath(); ctx.arc(-6, 0, 3, 0, TAU); ctx.fill();
  } else {
    const bar2 = t.ammo & 1, rc = kick * 3.5; // barrels fire in turn
    for (const [yy, b] of [[-5, 0], [2, 1]]) { const r = b === bar2 ? rc : 0; ctx.fillStyle = '#1a1c20'; ctx.fillRect(10 - r, yy, 18, 3); ctx.fillStyle = 'rgba(170,180,190,.45)'; ctx.fillRect(11 - r, yy, 16, 0.8); ctx.fillStyle = '#0a0b0d'; ctx.fillRect(25 - r, yy - 0.5, 3, 4); }
    ctx.fillStyle = M(-11, -11, 22, 22); ctx.fillRect(-11, -11, 22, 22); ctx.strokeRect(-11, -11, 22, 22);
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(-11, -11, 22, 3);
    ctx.fillStyle = '#2c2f34'; ctx.fillRect(-9, 4, 9, 5); // ammo box
    ctx.fillStyle = 'rgba(255,60,50,.35)'; ctx.beginPath(); ctx.arc(4, -4, 6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff3a32'; ctx.beginPath(); ctx.arc(4, -4, 2.5, 0, TAU); ctx.fill(); ctx.fillStyle = '#ffd0c8'; ctx.beginPath(); ctx.arc(3.4, -4.6, 0.9, 0, TAU); ctx.fill();
    if (kick > 0.35) { const yy = bar2 ? 3.5 : -3.5, fl = 6 + Math.random() * 6, go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; // muzzle flash
      ctx.fillStyle = 'rgba(255,190,90,' + kick * 0.85 + ')'; ctx.beginPath(); ctx.moveTo(28, yy - 2.5); ctx.lineTo(28 + fl, yy); ctx.lineTo(28, yy + 2.5); ctx.lineTo(30, yy + 4); ctx.lineTo(29, yy); ctx.lineTo(30, yy - 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,250,220,' + kick + ')'; ctx.beginPath(); ctx.arc(29.5, yy, 1.8, 0, TAU); ctx.fill(); ctx.globalCompositeOperation = go; }
  }
  ctx.restore();
  }
  const low = (t.life < 5 || t.ammo <= Math.ceil(t.maxAmmo * 0.1)) && Math.sin(G.t * 14) > 0; // ammo bar (colour) over time bar (grey); blinks near the end
  bar(t.x, t.y - 31, 34, t.ammo / t.maxAmmo, low ? '#ff5a3c' : t.type === 'mortar' ? '#7dff5a' : t.type === 'rsentry' ? '#ff9a3a' : '#4fc3ff');
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(t.x - 18, t.y - 25, 36, 3); ctx.fillStyle = low ? '#ff9a7a' : '#aab4c0'; ctx.fillRect(t.x - 17, t.y - 24.5, 34 * clamp(t.life / t.maxLife, 0, 1), 2);
}

/* ---------- stratagem area effects ---------- */
function drawAreaUnder(vis) { // drawn under the aliens
  ctx.globalCompositeOperation = 'lighter';
  if (!g25On()) for (const f of G.fires) { // 2.5D: standing flames (08h)
    if (!vis(f.x, f.y, f.r * 1.5)) continue;
    const fade = Math.min(1, f.life / 1.5), up = v25Flat(f.x, f.y); if (up) ctx.translate(0, up);
    ctx.globalAlpha = 0.2 * fade; ctx.drawImage(lightSprite('255,110,30'), f.x - f.r * 1.3, f.y - f.r * 1.3, f.r * 2.6, f.r * 2.6);
    for (let k = 0; k < 7; k++) { // flame tongues stretched upwards
      const a = k * 0.9 + f.x * 0.01, rr = f.r * 0.62 * (((k * 37) % 10) / 10), tx = f.x + Math.cos(a) * rr, ty = f.y + Math.sin(a) * rr * 0.8;
      const fl = 0.6 + 0.4 * Math.sin(G.t * 14 + k * 1.7 + f.y), h = f.r * 0.6 * fl;
      ctx.globalAlpha = 0.32 * fade * fl; ctx.drawImage(softSprite('#ff8a2a'), tx - h * 0.35, ty - h, h * 0.7, h * 1.3);
      ctx.globalAlpha = 0.25 * fade * fl; ctx.drawImage(softSprite('#ffe08a'), tx - h * 0.15, ty - h * 0.6, h * 0.3, h * 0.7);
    }
    for (let k = 0; k < 2; k++) { const wob = Math.sin(G.t * 7 + k * 2 + f.x) * 4; ctx.globalAlpha = 0.07 * fade; ctx.drawImage(softSprite('#ffb060'), f.x - f.r * 0.6 + wob, f.y - f.r * (1 + k * 0.4), f.r * 1.2, f.r * 0.9); } // heat shimmer
    if (up) ctx.translate(0, -up);
  }
  ctx.globalCompositeOperation = 'source-over';
  if (!air25On()) for (const g of G.gas) { // toxic cloud: drifting green puffs (2.5D: 07p-air25)
    if (!vis(g.x, g.y, g.r * 1.5)) continue;
    const fade = Math.min(1, g.life / 1.5, (g.max - g.life) / 0.4);
    for (let k = 0; k < 9; k++) {
      const a = k * 0.7 + G.t * 0.25 * (k % 2 ? 1 : -1), rr = g.r * (0.25 + 0.55 * ((k * 41) % 10) / 10), x = g.x + Math.cos(a) * rr, y = g.y + v25Flat(g.x, g.y) + Math.sin(a) * rr * 0.85, s = g.r * (0.7 + 0.2 * Math.sin(G.t * 1.3 + k));
      ctx.globalAlpha = 0.28 * fade; ctx.drawImage(softSprite('#8fdc5a'), x - s, y - s, s * 2, s * 2);
    }
  }
  ctx.globalAlpha = 1;
  for (const m of G.mines) {
    if (!vis(m.x, m.y, 10) || (V25.on && pl25Hook(pl25Mine, m))) continue;
    if (!paintMine(m)) {
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(m.x + 1.5, m.y + 2, 7, 0, TAU); ctx.fill();
    ctx.fillStyle = '#3e4246'; ctx.beginPath(); ctx.arc(m.x, m.y, 6.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#6e7276'; ctx.beginPath(); ctx.arc(m.x - 1, m.y - 1, 3.5, 0, TAU); ctx.fill(); }
    const on = m.arm > 0 ? Math.sin(m.blink * 20) > 0 : Math.sin(m.blink * 4) > 0.3;
    ctx.fillStyle = m.arm > 0 ? '#ffd23c' : on ? '#ff3a32' : '#5a1410'; ctx.beginPath(); ctx.arc(m.x, m.y, 1.8, 0, TAU); ctx.fill();
  }
  paintEmitters(vis); // shield dome emitters (07i)
}
function drawBile(vis) {
  for (const pu of G.puddles) {
    if (!vis(pu.x, pu.y, pu.r) || (P25.on && sw25Hook(sw25Puddle, pu, groundZ(pu.x, pu.y))) || paintPuddle(pu)) continue;
    const f = Math.min(1, pu.life / 1), r = pu.r, sd = (pu.x * 7 + pu.y * 3) % 6.28;
    ctx.fillStyle = 'rgba(90,50,4,' + 0.5 * f + ')'; ctx.beginPath(); ctx.ellipse(pu.x + 2, pu.y + 2, r * 1.04, r * 0.84, sd, 0, TAU); ctx.fill(); // wet dark edge
    ctx.fillStyle = 'rgba(214,128,12,' + 0.55 * f + ')'; ctx.beginPath(); ctx.ellipse(pu.x, pu.y, r, r * 0.8, sd, 0, TAU);
    for (let k = 0; k < 3; k++) { const a = sd + k * 2.1; ctx.moveTo(pu.x + Math.cos(a) * r * 1.15, pu.y + Math.sin(a) * r * 0.95); ctx.arc(pu.x + Math.cos(a) * r * 0.95, pu.y + Math.sin(a) * r * 0.78, r * 0.2, 0, TAU); } // splash lobes
    ctx.fill();
    ctx.fillStyle = 'rgba(255,196,60,' + 0.55 * f + ')'; ctx.beginPath(); ctx.ellipse(pu.x - r * 0.12, pu.y - r * 0.12, r * 0.62, r * 0.46, sd, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,248,210,' + 0.55 * f + ')'; ctx.beginPath(); ctx.ellipse(pu.x + LIGHT_X * r * 0.35, pu.y + LIGHT_Y * r * 0.3, r * 0.22, r * 0.08, -0.6, 0, TAU); ctx.fill(); // gloss
    const bt = (G.t * 1.3 + sd) % 1; // a bubble swells and pops
    ctx.strokeStyle = 'rgba(255,230,140,' + 0.6 * f * (1 - bt) + ')'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(pu.x + Math.cos(sd * 3) * r * 0.4, pu.y + Math.sin(sd * 3) * r * 0.3, 1.5 + bt * 3, 0, TAU); ctx.stroke();
  }
  for (const l of G.lobs) { // ground marker where the glob will land
    const f = l.t / l.flight, ty = l.ty + v25Flat(l.tx, l.ty);
    ctx.fillStyle = 'rgba(255,140,20,' + 0.12 * f + ')'; ctx.beginPath(); ctx.arc(l.tx, ty, 60 * (1.3 - 0.3 * f), 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,160,30,' + (0.4 + 0.5 * f) + ')'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.arc(l.tx, ty, 60 * (1.3 - 0.3 * f), 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  }
}
function drawLobs(vis) {
  for (const l of G.lobs) {
    const f = l.t / l.flight, x = lerp(l.sx, l.tx, f), y = lerp(l.sy, l.ty, f), h = Math.sin(f * Math.PI) * 140;
    const f0 = Math.max(0, f - 0.05), x0 = lerp(l.sx, l.tx, f0), y0 = lerp(l.sy, l.ty, f0) - Math.sin(f0 * Math.PI) * 140; // where it was a moment ago: the trail
    if (!vis(x, y, 180) || (P25.on && sw25Hook(sw25Glob, l, groundZ(x, y)))) continue;
    const sh = 1 - h / 260;
    ctx.fillStyle = 'rgba(0,0,0,' + 0.35 * sh + ')'; ctx.beginPath(); ctx.ellipse(x, y, 8 * sh, 4.5 * sh, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,160,30,.45)'; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x, y - h); ctx.stroke();
    if (paintGlob(x, y - h, l)) continue;
    const g = ctx.createRadialGradient(x - 2.5, y - h - 2.5, 0.5, x, y - h, 8); g.addColorStop(0, '#fff3c0'); g.addColorStop(0.35, '#ffb21e'); g.addColorStop(1, '#a85a08');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y - h, 7.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffb21e'; ctx.beginPath(); ctx.arc(x + Math.sin(G.t * 20) * 3, y - h + 7, 2, 0, TAU); ctx.fill(); // drip
  }
}
/* the orbital laser: an additive beam built from multi-stop gradients across its width (red haze, orange body, white-hot core),
   a flickering scorch pool where it touches down and a ring of heat shimmer */
function drawOrbitalLaser(L) {
  const v25 = is25d(), go = ctx.globalCompositeOperation, ang = v25 ? -Math.PI / 2 : Math.atan2(-900, 260), len = v25 ? Math.max(200, L.y - strikeTop() + 60) : Math.hypot(260, 900) /* 2.5D: straight down the view axis */, fl = 1 + Math.sin(G.t * 47) * 0.08 + Math.sin(G.t * 29) * 0.05;
  ctx.fillStyle = 'rgba(30,6,2,.4)'; ctx.beginPath(); ctx.arc(L.x, L.y, 34, 0, TAU); ctx.fill(); // scorched ground under it
  ctx.globalCompositeOperation = 'lighter';
  ctx.save(); ctx.translate(L.x, L.y); ctx.rotate(ang);
  for (const [w, a] of [[46 * fl, 0.35], [16 * fl, 0.9]]) {
    const gr = ctx.createLinearGradient(0, -w, 0, w);
    gr.addColorStop(0, 'rgba(255,40,20,0)'); gr.addColorStop(0.3, 'rgba(255,60,30,' + a * 0.35 + ')'); gr.addColorStop(0.44, 'rgba(255,150,80,' + a * 0.8 + ')'); gr.addColorStop(0.5, 'rgba(255,250,240,' + a + ')');
    gr.addColorStop(0.56, 'rgba(255,150,80,' + a * 0.8 + ')'); gr.addColorStop(0.7, 'rgba(255,60,30,' + a * 0.35 + ')'); gr.addColorStop(1, 'rgba(255,40,20,0)');
    ctx.fillStyle = gr; ctx.fillRect(-6, -w, len, w * 2);
  }
  ctx.restore();
  const pr = 70 * fl, pg = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, pr); // impact pool
  pg.addColorStop(0, 'rgba(255,255,245,1)'); pg.addColorStop(0.18, 'rgba(255,220,170,.9)'); pg.addColorStop(0.4, 'rgba(255,110,50,.55)'); pg.addColorStop(0.7, 'rgba(220,40,20,.18)'); pg.addColorStop(1, 'rgba(200,30,10,0)');
  ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(L.x, L.y, pr, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,160,90,' + (0.25 + 0.15 * Math.sin(G.t * 20)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(L.x, L.y, 52 + ((G.t * 60) % 24), 0, TAU); ctx.stroke(); // heat shimmer ring
  ctx.globalCompositeOperation = go;
}
function drawAreaOver(vis) { // drawn over the aliens
  if (!air25On()) for (const s of G.shields) { // 2.5D: a standing dome (07p-air25)
    if (!vis(s.x, s.y, s.r)) continue;
    const blink = s.life < 3 && Math.sin(G.t * 20) > 0 ? 0.4 : 1, up = v25Flat(s.x, s.y); if (up) ctx.translate(0, up);
    ctx.fillStyle = 'rgba(120,210,255,' + 0.1 * blink + ')'; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(160,230,255,' + 0.7 * blink + ')'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = 'rgba(160,230,255,' + 0.25 * blink + ')'; ctx.lineWidth = 1; ctx.setLineDash([12, 10]); ctx.lineDashOffset = G.t * 20;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 0.8, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,255,255,' + 0.12 * blink + ')'; ctx.beginPath(); ctx.ellipse(s.x - s.r * 0.35, s.y - s.r * 0.4, s.r * 0.35, s.r * 0.15, -0.6, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(200,245,255,' + 0.8 * blink + ')'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 5, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(s.life / s.max, 0, 1)); ctx.stroke(); // time left
    if (up) ctx.translate(0, -up);
  }
  if (g25On()) return; // 2.5D: 08g-sky25 draws the beams
  for (const L of G.lasers) { const up = v25Flat(L.x, L.y); if (up) ctx.translate(0, up); drawOrbitalLaser(L); if (up) ctx.translate(0, -up); }
  for (const b of G.beams) {
    const f = b.t / b.max;
    ctx.fillStyle = 'rgba(200,240,255,' + (1 - f) * 0.8 + ')'; ctx.fillRect(b.x - b.w * (1 - f) / 2, b.y + v25Flat(b.x, b.y) - 900, b.w * (1 - f), 900);
  }
}

/* ---------- objectives as places ----------
   Static metal and concrete is baked once into sprites (buildObjArt, 3 px/unit): uplink pad, dish, extraction pad (lights on/off),
   battle props. Live code adds only screens, blinking lamps, the turning dish, the flag cloth and small specular glints. */
function hazardStrip(x, y, w, h, vertical, g) { // yellow/black diagonal stripes
  g = g || ctx;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#16171a'; g.fillRect(x, y, w, h); g.fillStyle = '#e8b82a';
  const L = vertical ? h : w;
  for (let i = -2; i < L / 6 + 2; i++) { g.beginPath(); if (vertical) { g.moveTo(x, y + i * 12); g.lineTo(x + w, y + i * 12 - w); g.lineTo(x + w, y + i * 12 - w + 6); g.lineTo(x, y + i * 12 + 6); } else { g.moveTo(x + i * 12, y + h); g.lineTo(x + i * 12 + h, y); g.lineTo(x + i * 12 + h + 6, y); g.lineTo(x + i * 12 + 6, y + h); } g.fill(); }
  const sh = g.createLinearGradient(x, y, x + w, y + h); sh.addColorStop(0, 'rgba(255,255,255,.12)'); sh.addColorStop(1, 'rgba(0,0,0,.25)'); g.fillStyle = sh; g.fillRect(x, y, w, h); // worn paint
  g.restore();
}
function metalBox(g, x, y, w, h, base, r) { // bevelled metal block: vertical gradient, lit top/left edge, dark bottom/right
  const c = hexRgb(base), gr = g.createLinearGradient(x, y, x + w * 0.4, y + h);
  gr.addColorStop(0, rgbS(mixC(c, [255, 255, 255], 0.25))); gr.addColorStop(0.5, base); gr.addColorStop(1, rgbS(mulC(c, 0.6)));
  g.fillStyle = gr; g.beginPath(); if (r) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill();
  g.strokeStyle = 'rgba(190,212,228,.21)'; g.lineWidth = 0.8; g.stroke();
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x + 0.6, y + h - 0.6); g.lineTo(x + 0.6, y + 0.6); g.lineTo(x + w - 0.6, y + 0.6); g.stroke();
}
function concrete(g, path, x0, y0, x1, y1, base, seed) { // textured slab: gradient, stains, specks
  const c = hexRgb(base), rr = mulberry32(seed), gr = g.createLinearGradient(x0, y0, x1, y1);
  gr.addColorStop(0, rgbS(mixC(c, [255, 250, 240], 0.18))); gr.addColorStop(1, rgbS(mulC(c, 0.72)));
  path(); g.fillStyle = gr; g.fill();
  g.save(); path(); g.clip();
  for (let i = 0; i < 14; i++) { const x = lerp(x0, x1, rr()), y = lerp(y0, y1, rr()), s = 3 + rr() * 14; g.fillStyle = rr() < 0.7 ? 'rgba(20,16,10,.1)' : 'rgba(255,250,240,.07)'; g.beginPath(); g.ellipse(x, y, s, s * (0.5 + rr() * 0.5), rr() * 3, 0, TAU); g.fill(); }
  for (let i = 0; i < (x1 - x0) * (y1 - y0) * 0.15; i++) { g.fillStyle = rr() < 0.5 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.12)'; g.fillRect(lerp(x0, x1, rr()), lerp(y0, y1, rr()), 0.6, 0.6); }
  g.restore();
}
function buildObjArt() {
  if (ART.term) return;
  const mk = (U, K, fn) => { const c = makeCanvas(U * K, U * K), g = c.getContext('2d'); g.scale(K, K); g.translate(U / 2, U / 2); g.lineJoin = 'round'; g.lineCap = 'round'; fn(g); return c; };
  ART.term = mk(100, 3, g => { const P = 38;
    concrete(g, () => { g.beginPath(); g.rect(-P, -P, P * 2, P * 2); }, -P, -P, P, P, '#62656a', 3);
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, -P); g.lineTo(0, P); g.moveTo(-P, 0); g.lineTo(P, 0); g.stroke(); // slab seams
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(0.8, -P); g.lineTo(0.8, P); g.moveTo(-P, 0.8); g.lineTo(P, 0.8); g.stroke();
    g.strokeStyle = 'rgba(20,20,20,.3)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(20, 30); g.lineTo(26, 24); g.lineTo(31, 26); g.moveTo(-30, 14); g.lineTo(-24, 20); g.stroke(); // hairline cracks
    hazardStrip(-P, -P, P * 2, 6, false, g); hazardStrip(-P, -P, 6, P * 2, true, g);
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-P, P); g.lineTo(-P, -P); g.lineTo(P, -P); g.stroke(); // bevel
    g.strokeStyle = 'rgba(190,212,228,.21)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(P, -P); g.lineTo(P, P); g.lineTo(-P, P); g.stroke();
    for (const [bx, by] of [[-P + 10, P - 4], [P - 4, P - 4], [P - 4, -P + 10]]) { g.fillStyle = '#3a3c40'; g.beginPath(); g.arc(bx, by, 1.6, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(bx - 0.4, by - 0.4, 0.6, 0, TAU); g.fill(); }
    for (const [ax, ay, cx, cy, bx, by] of [[-10, 16, 10, 34, 26, 22], [12, -8, 30, 4, 27, 18]]) { // cables with a sheen
      g.beginPath(); g.moveTo(ax + 0.8, ay + 1.2); g.quadraticCurveTo(cx + 0.8, cy + 1.2, bx + 0.8, by + 1.2); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2.6; g.stroke();
      g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo(cx, cy, bx, by); g.strokeStyle = '#17181b'; g.lineWidth = 2.2; g.stroke(); g.strokeStyle = 'rgba(170,180,190,.35)'; g.lineWidth = 0.6; g.stroke();
    }
    g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(21, 18, 15, 13);
    metalBox(g, 20, 16, 14, 12, '#4a5848', 1); // generator
    g.fillStyle = '#1e241c'; for (let k = 0; k < 4; k++) g.fillRect(22, 19 + k * 2.2, 10, 1);
    g.fillStyle = '#d8b030'; g.fillRect(31, 26, 2, 1.4);
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(-21, 10, 23, 16);
    metalBox(g, -22, 8, 22, 16, '#363b42', 1.5); // console
    g.fillStyle = '#0c0f12'; g.fillRect(-19.5, 10.5, 17, 9); // screen recess (lit live)
    for (let k = 0; k < 5; k++) { g.fillStyle = k === 2 ? '#c84030' : '#20242a'; g.fillRect(-19 + k * 3.4, 21, 2.4, 1.6); }
    g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.arc(14, -7, 8, 0, TAU); g.fill(); // dish mount
    const mg = g.createRadialGradient(10, -14, 1, 12, -10, 8); mg.addColorStop(0, '#9aa0a8'); mg.addColorStop(1, '#3a3e44'); g.fillStyle = mg; g.beginPath(); g.arc(12, -10, 7, 0, TAU); g.fill(); g.strokeStyle = 'rgba(190,212,228,.21)'; g.lineWidth = 0.8; g.stroke();
    g.fillStyle = '#2a2d32'; g.beginPath(); g.arc(P - 5, -P + 10, 3.4, 0, TAU); g.arc(-P + 10, P - 5, 3.4, 0, TAU); g.fill(); // lamp housings
  });
  ART.dish = mk(40, 3, g => {
    const dg = g.createRadialGradient(-6, -6, 1, 0, 0, 16); dg.addColorStop(0, '#f4f6f8'); dg.addColorStop(0.6, '#b8bcc2'); dg.addColorStop(1, '#6a6e74');
    g.fillStyle = dg; g.beginPath(); g.ellipse(0, 0, 15, 12, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(190,212,228,.21)'; g.lineWidth = 1.1; g.stroke();
    const ig = g.createRadialGradient(4, 4, 1, 1, 1, 11); ig.addColorStop(0, '#e2e6ea'); ig.addColorStop(1, '#7e848c'); g.fillStyle = ig; g.beginPath(); g.ellipse(1, 1, 10.5, 8.4, 0, 0, TAU); g.fill(); // bowl lit on the far side
    g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 0.6; for (let k = 1; k <= 2; k++) { g.beginPath(); g.ellipse(1, 1, 10.5 * k / 3, 8.4 * k / 3, 0, 0, TAU); g.stroke(); }
    g.strokeStyle = '#2e3136'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 0); g.lineTo(9, -6); g.stroke(); g.fillStyle = '#2e3136'; g.beginPath(); g.arc(9, -6, 2.2, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(-7, -6, 4, 1.6, -0.6, 0, TAU); g.fill();
  });
  const pad = on => mk(212, 2.5, g => { const R = 96, hex = (r) => { g.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); };
    concrete(g, () => hex(R), -R, -R, R, R, '#5c5f63', 9);
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, b = (k + 1) / 6 * TAU; g.fillStyle = 'rgba(' + (k % 2 ? '0,0,0,.06' : '255,255,255,.04') + ')'; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.lineTo(Math.cos(b) * R, Math.sin(b) * R); g.fill(); // panel tones
      g.strokeStyle = 'rgba(0,0,0,.3)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * R, Math.sin(a) * R); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.1)'; g.beginPath(); g.moveTo(0.8, 0.8); g.lineTo(Math.cos(a) * R + 0.8, Math.sin(a) * R + 0.8); g.stroke(); }
    const sc = g.createRadialGradient(0, 0, 10, 0, 0, 70); sc.addColorStop(0, 'rgba(14,12,10,.45)'); sc.addColorStop(1, 'rgba(14,12,10,0)'); g.fillStyle = sc; g.beginPath(); g.arc(0, 0, 70, 0, TAU); g.fill(); // engine scorch from landings
    hex(R * 0.62); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; g.stroke();
    const yl = 'rgba(232,184,42,' + (on ? 0.95 : 0.5) + ')';
    g.strokeStyle = yl; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, 40, 0, TAU); g.stroke();
    g.fillStyle = yl; g.font = 'bold 40px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.fillText('H', 0, 14);
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 42.5, 0, TAU); g.stroke();
    hex(R); g.strokeStyle = '#e8b82a'; g.lineWidth = 8; g.setLineDash([10, 10]); g.stroke(); g.setLineDash([]);
    hex(R + 4.5); g.strokeStyle = 'rgba(190,212,228,.21)'; g.lineWidth = 1.2; g.stroke(); hex(R - 4.5); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 1; g.stroke();
    g.save(); g.translate(-0.8, -0.8); hex(R + 4); g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 0.8; g.stroke(); g.restore();
    for (let k = 0; k < 6; k += 1.5) { const a = (k | 0) / 6 * TAU, fx = Math.cos(a) * (R - 8), fy = Math.sin(a) * (R - 8); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(fx - 4, fy - 3, 9, 9); metalBox(g, fx - 5, fy - 5, 10, 10, '#30343a', 1.5); g.fillStyle = '#111'; g.beginPath(); g.arc(fx, fy, 3.2, 0, TAU); g.fill(); }
  });
  ART.padOff = pad(false); ART.padOn = pad(true);
  ART.props = {
    wreckpod: mk(100, 3, g => {
      g.fillStyle = 'rgba(30,22,16,.5)'; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(-10 + k * 3, 6 - k, 6, 3, 0.3, 0, TAU); g.fill(); }
      g.save(); g.rotate(0.3);
      const hg = g.createLinearGradient(0, -9, 0, 9); hg.addColorStop(0, '#5e646c'); hg.addColorStop(0.35, '#2e3238'); hg.addColorStop(1, '#141619');
      g.fillStyle = hg; g.beginPath(); g.ellipse(0, 0, 21, 9, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(190,212,228,.21)'; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = '#8a6c20'; g.fillRect(-6, -8.5, 3.5, 17); g.fillStyle = 'rgba(20,14,8,.5)'; g.fillRect(-6, 2, 3.5, 6.5); // scorched stripe
      g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-14, -6); g.lineTo(-14, 6); g.moveTo(8, -8); g.lineTo(8, 8); g.stroke();
      g.strokeStyle = 'rgba(220,226,232,.55)'; g.lineWidth = 0.9; g.beginPath(); g.ellipse(0, -1, 18, 6.5, 0, Math.PI * 1.1, Math.PI * 1.75); g.stroke(); // hull sheen
      g.fillStyle = '#0a0a0b'; g.beginPath(); g.ellipse(-19, 0, 3, 6, 0, 0, TAU); g.fill(); // open hatch end
      g.fillStyle = 'rgba(255,120,40,.35)'; g.beginPath(); g.ellipse(-19, 0, 1.6, 3.5, 0, 0, TAU); g.fill();
      g.restore();
      for (const [px, py, a] of [[16, -3, -0.6], [-22, -12, 2.2], [6, 14, 1.2]]) { g.save(); g.translate(px, py); g.rotate(a); const pg = g.createLinearGradient(0, -3, 0, 3); pg.addColorStop(0, '#6a7078'); pg.addColorStop(1, '#22262b'); g.fillStyle = pg; g.beginPath(); g.moveTo(0, -3); g.lineTo(12, -6); g.lineTo(9, 3); g.closePath(); g.fill(); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.6; g.stroke(); g.restore(); } // torn petals
    }),
    brokensentry: mk(100, 3, g => {
      for (const [x, y] of [[18, 6], [-8, 16], [-18, -8]]) { g.beginPath(); g.moveTo(-1, 1); g.lineTo(x, y); g.strokeStyle = '#141518'; g.lineWidth = 3.4; g.stroke(); g.strokeStyle = '#4a4e55'; g.lineWidth = 2; g.stroke(); g.strokeStyle = 'rgba(220,226,232,.4)'; g.lineWidth = 0.6; g.stroke(); g.fillStyle = '#26282c'; g.beginPath(); g.arc(x, y, 2, 0, TAU); g.fill(); }
      g.fillStyle = 'rgba(20,14,10,.5)'; g.beginPath(); g.arc(6, 4, 9, 0, TAU); g.fill();
      g.save(); g.rotate(0.9);
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(-9, -7, 20, 18);
      metalBox(g, -10, -9, 20, 18, '#555a61', 2);
      g.fillStyle = '#e8b82a'; g.fillRect(-10, -2, 20, 2.4);
      g.fillStyle = '#151619'; g.fillRect(8, -4, 15, 3.2); g.fillStyle = 'rgba(200,206,212,.4)'; g.fillRect(8, -4, 15, 0.8);
      g.fillStyle = '#0c0d0f'; g.beginPath(); g.arc(-3, 3, 3, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,140,60,.4)'; g.lineWidth = 0.6; g.stroke(); // blown-out optic
      g.restore();
    }),
    bunker: mk(100, 3, g => {
      for (let k = 0; k < 11; k++) { // sandbags: shadow, shaded sack, tie seam
        const a = -2.3 + k * 0.46, bx = Math.cos(a) * 38, by = Math.sin(a) * 34, ro = a + Math.PI / 2;
        g.save(); g.translate(bx, by); g.rotate(ro);
        g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(1.2, 1.6, 9.4, 5.8, 0, 0, TAU); g.fill();
        g.restore(); }
      for (let k = 0; k < 11; k++) {
        const a = -2.3 + k * 0.46, bx = Math.cos(a) * 38, by = Math.sin(a) * 34, ro = a + Math.PI / 2;
        const sg = g.createRadialGradient(bx - 3, by - 3, 0.5, bx, by, 10); sg.addColorStop(0, k % 2 ? '#b8a478' : '#c4b084'); sg.addColorStop(1, '#6a5a3a');
        g.save(); g.translate(bx, by); g.rotate(ro); g.beginPath(); g.ellipse(0, 0, 9, 5.5, 0, 0, TAU); g.restore();
        g.fillStyle = sg; g.fill(); g.strokeStyle = 'rgba(50,38,18,.7)'; g.lineWidth = 0.8; g.stroke();
        g.save(); g.translate(bx, by); g.rotate(ro); g.strokeStyle = 'rgba(60,46,24,.5)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-5, -4); g.quadraticCurveTo(-6, 0, -5, 4); g.moveTo(5, -4); g.quadraticCurveTo(6, 0, 5, 4); g.stroke(); g.restore();
      }
      concrete(g, () => { g.beginPath(); g.rect(-18, -14, 36, 28); }, -18, -14, 18, 14, '#74777b', 21);
      g.strokeStyle = 'rgba(190,212,228,.21)'; g.lineWidth = 1.2; g.strokeRect(-18, -14, 36, 28);
      g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-17.5, 13.5); g.lineTo(-17.5, -13.5); g.lineTo(17.5, -13.5); g.stroke();
      g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-14, -10, 28, 20); g.fillStyle = '#5e6165'; g.fillRect(-15, -11, 28, 20); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-15, 9); g.lineTo(-15, -11); g.lineTo(13, -11); g.stroke(); // roof slab
      g.fillStyle = '#0e0f11'; g.fillRect(-12, -4, 24, 4); g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(-12, 0, 24, 0.7);
      g.fillStyle = 'rgba(20,16,12,.35)'; g.beginPath(); g.ellipse(9, 7, 6, 3, 0.4, 0, TAU); g.fill(); // blast mark
    }),
    flag: mk(100, 3, g => { // a fallen soldier
      g.fillStyle = 'rgba(110,20,10,.5)'; g.beginPath(); g.ellipse(-2, 7, 13, 6, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(-10, 4, 15, 10, 0.2, 0, TAU); g.fill();
      const cg = g.createLinearGradient(-20, -8, -4, 10); cg.addColorStop(0, '#2c3446'); cg.addColorStop(1, '#10141c'); g.fillStyle = cg; g.beginPath(); g.ellipse(-12, 2, 14, 9, 0.2, 0, TAU); g.fill(); // cape
      const ag = g.createRadialGradient(-3, -4, 1, 0, 0, 11); ag.addColorStop(0, '#e2dcc6'); ag.addColorStop(1, '#8a846e'); g.fillStyle = ag; g.beginPath(); g.ellipse(0, 0, 9, 11, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(190,212,228,.21)'; g.lineWidth = 0.8; g.stroke();
      g.fillStyle = '#e8b82a'; g.fillRect(-2, -10, 2.4, 20);
      const hg = g.createRadialGradient(8, -4, 0.5, 10, -2, 6); hg.addColorStop(0, '#ece6d2'); hg.addColorStop(1, '#8e8872'); g.fillStyle = hg; g.beginPath(); g.arc(10, -2, 6, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#1a2a36'; g.beginPath(); g.ellipse(13, -2, 2, 3.4, 0, 0, TAU); g.fill(); // dark visor
    }),
  };
}
function glint(x, y, s, a) { // a small additive specular twinkle on metal
  if (a <= 0.02) return;
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; ctx.drawImage(lightSprite('255,250,235'), x - s, y - s, s * 2, s * 2);
  ctx.fillStyle = '#fff'; ctx.fillRect(x - s * 0.9, y - 0.35, s * 1.8, 0.7); ctx.fillRect(x - 0.35, y - s * 0.9, 0.7, s * 1.8);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
/* uplink: concrete pad with hazard edges, a dish that turns while uploading, console, blinking lights, cables to a generator */
function drawTerminal(t) {
  if (V25.on && pl25Hook(pl25Terminal, t)) return; // 2.5D (07p-mission25)
  if (paintTerminal(t)) return;
  buildObjArt();
  const x = t.x, y = t.y, P = 38;
  ctx.drawImage(ART.term, x - 50, y - 50, 100, 100);
  const scr = t.done ? '#50dc8c' : t.unlocked ? '#4fc3ff' : (Math.sin(G.t * 4) > 0 ? '#ffd23c' : '#7a6a20');
  ctx.fillStyle = scr; ctx.fillRect(x - 19, y + 11, 16, 8);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; for (let k = 0; k < 4; k++) ctx.fillRect(x - 19, y + 11.5 + k * 2, 16, 0.6); // scanlines
  ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x - 19, y + 11, 16, 1.2);
  // dish: turns to face the sky while the upload runs, locks when done
  const da = t.done ? 0.6 : t.unlocked ? G.t * 0.8 : 0.2;
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(x + 16, y - 5, 15, 12, da, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(x + 12, y - 10); ctx.rotate(da); ctx.drawImage(ART.dish, -20, -20, 40, 40); ctx.restore();
  glint(x + 12 - 7, y - 10 - 6, 3.5, 0.5 + 0.5 * Math.sin(G.t * 1.7 + x));
  // blinking lights
  const on = t.done || Math.sin(G.t * 5) > 0;
  ctx.fillStyle = t.done ? '#5aff9a' : on ? '#ff3a2a' : '#5a1410';
  ctx.beginPath(); ctx.arc(x + P - 5, y - P + 10, 2.4, 0, TAU); ctx.arc(x - P + 10, y + P - 5, 2.4, 0, TAU); ctx.fill();
  if (on) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(x + P - 5.7, y - P + 9.3, 0.8, 0, TAU); ctx.arc(x - P + 9.3, y + P - 5.7, 0.8, 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.font = 'bold 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(t.label, x - 10, y + 37);
  ctx.fillStyle = '#e8ecf1'; ctx.fillText(t.label, x - 11, y + 36);
  if (t.done) drawBeam(x + 12, y - 10, '120,255,170', 0.35); // data beam
  else if (t.inside && !t.unlocked && !G.termPanel) { wLabel(usePrompt() + ' ACTIVATE UPLINK', x, y - P - 12, '#ffd23c'); }
}
/* extraction: hexagonal landing pad with hazard edges, 4 floodlights and a terminal at the edge */
function drawExtractPad(e, on) {
  if (V25.on && pl25Hook(pl25Pad, e, on)) return;
  if (paintExtractPad(e, on)) return;
  buildObjArt();
  const R = 96;
  ctx.drawImage(on ? ART.padOn : ART.padOff, e.x - 106, e.y - 106, 212, 212);
  for (let k = 0; k < 6; k += 1.5) { const a = (k | 0) / 6 * TAU, fx = e.x + Math.cos(a) * (R - 8), fy = e.y + Math.sin(a) * (R - 8);
    ctx.fillStyle = on ? '#fff6d0' : '#5a5a4e'; ctx.beginPath(); ctx.arc(fx, fy, 2.6, 0, TAU); ctx.fill();
    if (!on) glint(fx - 1, fy - 1, 2.5, 0.35 + 0.35 * Math.sin(G.t * 1.3 + k * 2)); }
  const tm = e.term; // terminal
  ctx.fillStyle = '#2b2f35'; ctx.fillRect(tm.x - 11, tm.y - 9, 22, 18);
  ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(tm.x - 11, tm.y - 9, 22, 0.8); ctx.fillRect(tm.x - 11, tm.y - 9, 0.8, 18);
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(tm.x - 11, tm.y + 8, 22, 1);
  ctx.fillStyle = '#0c0f12'; ctx.fillRect(tm.x - 9, tm.y - 7, 18, 10);
  ctx.fillStyle = on ? (Math.sin(G.t * 4) > 0 ? '#ffd23c' : '#9a7a20') : '#3a3a30'; ctx.fillRect(tm.x - 8, tm.y - 6, 16, 8);
  ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(tm.x - 8, tm.y - 6, 16, 1);
  if (on && G.extractT < 0 && !G.shuttle && !G.arcade) { wLabel('CALL EXTRACTION HERE', tm.x, tm.y - 16, '#ffd23c'); }
}
/* the Heron dropship: shadow sweeps in, then the ship with engine glows; the ramp drops when it has landed */
function drawHeron(s) {
  if (V25.on && pl25Hook(pl25AirDone, 'ship-heron')) return; // queued by pl25Air
  if (is25d() && fallHeron(s)) return; // 09b-falls
  if (paintHeron(s)) return;
  const x = s.x, y = s.y, h = s.h, lift = h * 0.35, sc = 1 + h / 1500;
  ctx.globalAlpha = clamp(0.5 - h / 1600, 0.12, 0.5); ctx.fillStyle = '#000';
  ctx.beginPath(); ctx.ellipse(x + h * 0.3, y + h * 0.4 + 6, 85 * sc, 40 * sc, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
  ctx.save(); ctx.translate(x, y - lift); ctx.scale(sc, sc);
  if (s.ramp > 0) { ctx.fillStyle = '#6a7078'; ctx.fillRect(-62 - 34 * s.ramp, -13, 34 * s.ramp, 26); ctx.fillStyle = '#f2c230'; for (let k = 0; k < 3; k++) ctx.fillRect(-62 - 34 * s.ramp + 4 + k * 10, -2, 5, 4); }
  ctx.fillStyle = '#2e3339'; ctx.beginPath(); ctx.moveTo(-30, -26); ctx.lineTo(10, -60); ctx.lineTo(24, -60); ctx.lineTo(18, -24); ctx.closePath(); ctx.moveTo(-30, 26); ctx.lineTo(10, 60); ctx.lineTo(24, 60); ctx.lineTo(18, 24); ctx.closePath(); ctx.fill(); // wings
  ctx.fillStyle = '#3e444c'; ctx.beginPath(); ctx.moveTo(78, 0); ctx.lineTo(50, -24); ctx.lineTo(-64, -22); ctx.lineTo(-70, 0); ctx.lineTo(-64, 22); ctx.lineTo(50, 24); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(190,212,228,.21)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#4c535c'; ctx.fillRect(-50, -10, 90, 7); ctx.fillStyle = '#f2c230'; ctx.fillRect(-20, -22, 5, 44);
  ctx.fillStyle = '#1c2a36'; ctx.beginPath(); ctx.moveTo(72, 0); ctx.lineTo(52, -14); ctx.lineTo(40, -12); ctx.lineTo(40, 12); ctx.lineTo(52, 14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(160,230,255,.5)'; ctx.fillRect(48, -9, 10, 3);
  for (let sd = -1; sd <= 1; sd += 2) { ctx.fillStyle = '#23272c'; ctx.fillRect(12, sd * 48 - 7, 26, 14); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(lightSprite('255,160,70'), -4, sd * 48 - 16, 32, 32); ctx.globalCompositeOperation = 'source-over'; }
  ctx.restore();
}
/* props from earlier battles */
function drawProp(pr) {
  if (V25.on && pl25Hook(pl25Prop, pr)) return; // 2.5D (07p-mission25)
  buildObjArt();
  ctx.save(); ctx.translate(pr.x, pr.y); ctx.rotate(pr.rot);
  if (!paintProp(pr)) ctx.drawImage(ART.props[pr.kind] || ART.props.flag, -50, -50, 100, 100);
  if (pr.kind === 'flag') {
    ctx.rotate(-pr.rot); ppFlagShift(pr);
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.moveTo(21, 1); ctx.lineTo(48, 4); ctx.lineTo(48, 7); ctx.lineTo(21, 3); ctx.fill(); // pole + flag shadow
    ctx.strokeStyle = '#1e2024'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(20, -40); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,206,212,.5)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.moveTo(19.4, -1); ctx.lineTo(19.4, -39); ctx.stroke();
    const wv = Math.sin(G.t * 4 + pr.x) * 3, wv2 = Math.sin(G.t * 4 + pr.x + 1.2) * 3;
    const fg = ctx.createLinearGradient(20, 0, 40, 0); fg.addColorStop(0, '#f2c230'); fg.addColorStop(0.5, wv > 0 ? '#ffd860' : '#c89a1c'); fg.addColorStop(1, '#e0b028');
    ctx.fillStyle = fg; ctx.beginPath(); ctx.moveTo(20, -40); ctx.quadraticCurveTo(30, -42 + wv, 40, -38 + wv2); ctx.lineTo(40, -26 + wv2); ctx.quadraticCurveTo(30, -30 + wv, 20, -28); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1a1f2b'; ctx.beginPath(); ctx.moveTo(26, -36); ctx.lineTo(32, -33 + wv * 0.5); ctx.lineTo(26, -30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8ccd2'; ctx.beginPath(); ctx.arc(20, -41, 1.6, 0, TAU); ctx.fill();
  } else if (pr.kind === 'wreckpod') { ctx.rotate(-pr.rot); glint(-4, -6, 3, 0.5 + 0.5 * Math.sin(G.t * 1.1 + pr.y)); }
  ctx.restore();
}
// Keep the clockwise dash phase of strokeRect but skip the unseen perimeter.
function strokeBoundary(w, L, T, R, B, inset) {
  const width = w.W - inset * 2, height = w.H - inset * 2;
  const x = w.W - inset, y = w.H - inset;
  let skipped = 0;
  ctx.beginPath();
  if (L > inset && R < x && (T < 0) !== (B > w.H)) {
    if (T < 0) { ctx.moveTo(L, inset); ctx.lineTo(R, inset); skipped = L - inset; }
    else { ctx.moveTo(R, y); ctx.lineTo(L, y); skipped = width + height + x - R; }
  } else if (T > inset && B < y && (L < 0) !== (R > w.W)) {
    if (R > w.W) { ctx.moveTo(x, T); ctx.lineTo(x, B); skipped = width + T - inset; }
    else { ctx.moveTo(inset, B); ctx.lineTo(inset, T); skipped = width * 2 + height + y - B; }
  } else { // corners need the original joins
    ctx.lineDashOffset = -G.t * 14;
    ctx.strokeRect(inset, inset, width, height);
    return;
  }
  ctx.lineDashOffset = skipped - G.t * 14;
  ctx.stroke();
}
/* outside the mission area: darkened ground fading into fog */
function drawOutside(w, L, T, R, B) {
  if (V25.on && edge25Line(w, L, T, R, B)) return; // 2.5D: the border's own look (07w-edge25)
  // The fog sprites extend 260 units from centres 90 units outside the map.
  if (L >= 170 && T >= 170 && R <= w.W - 170 && B <= w.H - 170) return;
  const F = 160, D = 240, IN = 0.35, OUT = 0.72; // darkening ramps up to the edge, keeps ramping past it, then holds: no hard step at the boundary
  const band = (x0, y0, x1, y1, a0, a1, rx, ry, rw, rh) => { if (rw <= 0 || rh <= 0) return; const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(8,8,10,' + a0 + ')'); g.addColorStop(1, 'rgba(8,8,10,' + a1 + ')'); ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh); };
  const x0 = Math.max(0, L), x1 = Math.min(w.W, R);
  ctx.fillStyle = 'rgba(8,8,10,' + OUT + ')';
  if (L < -D) ctx.fillRect(L, T, -D - L, B - T);
  if (R > w.W + D) ctx.fillRect(w.W + D, T, R - w.W - D, B - T);
  if (T < -D) ctx.fillRect(x0, T, x1 - x0, -D - T);
  if (B > w.H + D) ctx.fillRect(x0, w.H + D, x1 - x0, B - w.H - D);
  if (L < 0) band(0, 0, -D, 0, IN, OUT, -D, T, D, B - T);
  if (R > w.W) band(w.W, 0, w.W + D, 0, IN, OUT, w.W, T, D, B - T);
  if (T < 0) band(0, 0, 0, -D, IN, OUT, x0, -D, x1 - x0, D);
  if (B > w.H) band(0, w.H, 0, w.H + D, IN, OUT, x0, w.H, x1 - x0, D);
  if (L < F) band(F, 0, 0, 0, 0, IN, 0, T, F, B - T);
  if (R > w.W - F) band(w.W - F, 0, w.W, 0, 0, IN, w.W - F, T, F, B - T);
  if (T < F) band(0, F, 0, 0, 0, IN, x0, 0, x1 - x0, F);
  if (B > w.H - F) band(0, w.H - F, 0, w.H, 0, IN, x0, w.H - F, x1 - x0, F);
  if (L < 0 || T < 0 || R > w.W || B > w.H) { // the mission-area boundary itself: a faint marching hazard line
    ctx.save(); ctx.lineWidth = 3; ctx.setLineDash([26, 18]);
    ctx.strokeStyle = 'rgba(0,0,0,.35)'; strokeBoundary(w, L, T, R, B, 2);
    ctx.strokeStyle = 'rgba(255,196,70,' + (0.26 + 0.08 * Math.sin(G.t * 2.4)).toFixed(3) + ')'; strokeBoundary(w, L, T, R, B, 0);
    ctx.restore();
  }
  ctx.globalAlpha = 0.09;
  for (let k = 0; k < 14; k++) { // fog banks hugging the edge
    const s = 260, t = (k / 14) * (w.W + w.H) * 2 + G.t * 12;
    let x, y; const per = (w.W + w.H) * 2, u = ((t % per) + per) % per;
    if (u < w.W) { x = u; y = -90; } else if (u < w.W + w.H) { x = w.W + 90; y = u - w.W; } else if (u < w.W * 2 + w.H) { x = w.W * 2 + w.H - u; y = w.H + 90; } else { x = -90; y = per - u; }
    if (x + s < L || x - s > R || y + s < T || y - s > B) continue;
    ctx.drawImage(FX.cloud, x - s, y - s, s * 2, s * 2);
  }
  ctx.globalAlpha = 1;
}

/* ---------- Phase 4 props: spore tower, samples, black box, breaches ---------- */
function drawTower(t) {
  if (V25.on && brood25Hook(brood25Tower, t)) return; // 2.5D (07r-brood25)
  const pu = 0.6 + 0.4 * Math.sin(G.t * 3 + t.ph);
  const p = G.player;
  if (!t.dead && d2(p.x, p.y, t.x, t.y) < 800 * 800) { ctx.strokeStyle = 'rgba(255,90,40,.25)'; ctx.lineWidth = 2; ctx.setLineDash([14, 12]); ctx.beginPath(); ctx.arc(t.x, t.y, 500, 0, TAU); ctx.stroke(); ctx.setLineDash([]); } // jamming range
  if (paintTower(t)) return;
  ctx.drawImage(ART.mound, t.x - 50, t.y - 50, 100, 100);
  if (t.dead) { ctx.fillStyle = 'rgba(20,10,4,.7)'; ctx.beginPath(); ctx.arc(t.x, t.y, 22, 0, TAU); ctx.fill(); return; }
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(t.x + 18, t.y + 16, 30, 16, 0.5, 0, TAU); ctx.fill();
  for (let k = 0; k < 6; k++) { // stalk segments rising towards the viewer
    const r = 24 - k * 3, x = t.x + k * 2, y = t.y - k * 7;
    ctx.fillStyle = k % 2 ? '#7a4a24' : '#9a5e2c'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(30,14,4,.6)'; ctx.lineWidth = 2; ctx.stroke();
  }
  ctx.fillStyle = t.flash > 0 ? '#fff' : 'rgba(255,140,40,' + (0.7 + 0.3 * pu) + ')'; ctx.beginPath(); ctx.arc(t.x + 12, t.y - 44, 9 + pu * 2, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,230,160,.8)'; ctx.beginPath(); ctx.arc(t.x + 10, t.y - 46, 3.5, 0, TAU); ctx.fill();
  if (t.flash > 0) t.flash -= 1 / 60;
  if (t.hp < t.max) bar(t.x, t.y - 66, 70, t.hp / t.max, '#ff9a3a');
  wLabel('SPORE TOWER', t.x, t.y - 74, '#ff9a3a');
}
function drawSamples(w, vis) {
  for (const sm of w.samples) {
    if (sm.taken || !vis(sm.x, sm.y, 20)) continue;
    if ((V25.on && pl25Hook(pl25Sample, sm)) || paintSample(sm)) continue;
    const pu = 0.7 + 0.3 * Math.sin(G.t * 4 + sm.x), col = sm.rare ? '#ff9a3a' : '#7dff8a';
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(sm.x + 2, sm.y + 3, 6, 3.5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2a2d33'; ctx.fillRect(sm.x - 4, sm.y - 6, 8, 10);
    ctx.fillStyle = col; ctx.globalAlpha = pu; ctx.fillRect(sm.x - 2.5, sm.y - 4.5, 5, 7); ctx.globalAlpha = 1;
  }
  for (const sd of G.sampleDrops) {
    if (V25.on && pl25Hook(pl25SampleDrop, sd)) continue;
    paintSampleDrop(sd);
    const pu = 0.5 + 0.5 * Math.sin(G.t * 6);
    ctx.strokeStyle = 'rgba(125,255,138,' + (0.4 + 0.5 * pu) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sd.x, sd.y, 18 + pu * 4, 0, TAU); ctx.stroke();
    wLabel('SAMPLES', sd.x, sd.y - 26, '#7dff8a');
  }
  const p = G.player;
  for (const c of w.caches) { // supply caches: olive crate with a yellow stripe; E opens it
    if (!vis(c.x, c.y, 30) || (V25.on && pl25Hook(pl25Cache, c))) continue;
    if (!ART.crate) ART.crate = [0, 1].map(op => { const K = 3, cv = makeCanvas(40 * K, 40 * K), g = cv.getContext('2d'); g.scale(K, K); g.translate(20, 20);
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(-12, -6, 28, 18);
      metalBox(g, -14, -9, 28, 18, op ? '#3a3f2e' : '#5c6440', 1);
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 0.6; for (let k = -1; k <= 1; k += 2) { g.beginPath(); g.moveTo(k * 7, -9); g.lineTo(k * 7, 9); g.stroke(); } // ribs
      g.fillStyle = op ? '#1a1c16' : '#d8c048'; g.fillRect(-14, -2, 28, 3); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(-14, -2, 28, 0.7);
      if (op) { metalBox(g, -14, -17, 28, 6, '#4a5034', 1); g.fillStyle = '#0a0b08'; g.fillRect(-12, -7, 24, 4); }
      for (const [bx, by] of [[-12, -7], [12, -7], [-12, 7], [12, 7]]) { g.fillStyle = '#2a2e20'; g.fillRect(bx - 1.2, by - 1.2, 2.4, 2.4); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(bx - 1.2, by - 1.2, 2.4, 0.6); }
      return cv; });
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    if (!paintCrate(c)) ctx.drawImage(ART.crate[c.open ? 1 : 0], -20, -20, 40, 40);
    if (!c.open) { ctx.fillStyle = Math.sin(G.t * 4 + c.x) > 0 ? '#9dff6a' : '#2e4a1e'; ctx.fillRect(7, -7, 4, 3); }
    ctx.restore();
    if (!c.open) glint(c.x - 10, c.y - 8, 2.4, 0.4 + 0.4 * Math.sin(G.t * 1.5 + c.y));
    // The cache preview is drawn in screen space after the lighting pass.
  }
  const bb = w.blackbox;
  if (bb && !bb.delivered && !bb.carried && vis(bb.x, bb.y, 20) && !(V25.on && pl25Hook(pl25Blackbox, bb))) {
    if (!paintObj('blackbox', bb.x, bb.y, 28, 22)) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(bb.x - 8, bb.y - 4, 20, 14);
    ctx.fillStyle = '#16181b'; ctx.fillRect(bb.x - 10, bb.y - 7, 20, 14); ctx.fillStyle = '#f2c230'; ctx.fillRect(bb.x - 10, bb.y - 1, 20, 2); }
    ctx.fillStyle = Math.sin(G.t * 5) > 0 ? '#ff3a2a' : '#5a1410'; ctx.beginPath(); ctx.arc(bb.x + 6, bb.y - 4, 1.8, 0, TAU); ctx.fill();
    wLabel('BLACK BOX', bb.x, bb.y - 14, '#ffd23c');
  }
}
function drawBreaches(vis) {
  for (const b of G.breachEv) {
    if (!vis(b.x, b.y, 130)) continue;
    const f = Math.min(1, b.t / 1.5), R = 70 * f, rr = mulberry32((b.x * 13 + b.y) | 0), up = v25Flat(b.x, b.y); if (up) ctx.translate(0, up);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6 * f; ctx.drawImage(lightSprite('255,120,30'), b.x - R * 1.8, b.y - R * 1.8, R * 3.6, R * 3.6); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffb04a'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
    for (let k = 0; k < 9; k++) { let a = rr() * TAU, x = b.x, y = b.y; ctx.moveTo(x, y); for (let j = 0; j < 4; j++) { a += (rr() - 0.5) * 0.8; const l = R * (0.2 + rr() * 0.25); x += Math.cos(a) * l; y += Math.sin(a) * l; ctx.lineTo(x, y); } }
    ctx.stroke();
    if (b.t > 1.5) { ctx.fillStyle = '#140804'; ctx.beginPath(); ctx.ellipse(b.x, b.y, 24, 18, 0, 0, TAU); ctx.fill(); }
    if (up) ctx.translate(0, -up);
  }
}

/* a special Swarm type without procedural art of its own borrows the spitter's until its painted sheets are in (04n-specials) */
for (const id in SPECIALS) if (SPECIALS[id].fac === 'bugs') for (const T of [BUG_COL, BUG_DARK, BUG_VS, BUG_ART, BUG_LEGW]) if (!T[id]) T[id] = T.spitter;
