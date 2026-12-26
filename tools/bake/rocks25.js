/* 2.5D ash rock baker. Run: node tools/bake/scenery.mjs rocks25 [only=s|l] [shape=n[,n]] [ss=2] prev=/tmp/t25/rocks out=assets/painted/t25
   Needs the Poly Haven models (scenery-fetch.mjs). Output format: docs/aaa/terrain25.md.
     rocks.*     16 small/medium rocks, 4x4 (collision radius 20-60 world units)
     rocks-l.*   8 outcrops, 4x2 (radius 60-110)
   How a rock is made: every shape is a hand-written recipe (RECIPE) of scanned boulders. Each piece is stood on the axis we
   want, sized, chiselled (vertices outside a set of random planes are pushed back onto them: flat fracture faces with sharp
   arrises, scan relief kept), then the group is warped radially so its foot follows the collision circle (radius 1 = rk.r) and
   scaled to its target height. The result is a real mesh, so the tilted view, the straight-down shadow field and the normals
   agree. The ash material works in world space (3D noise), so nothing smears down the front faces.
   Extra options: mode=cat (contact sheet of the source scans), shape=n (one cell with a big preview, no sheet written). */
const R25 = {
  s: { name: 'rocks', cell: [512, 576], unit: 200, ay: 346, cols: 4, sh: { cell: [512, 416], unit: 128, ox: 186, oy: 226 } },
  l: { name: 'rocks-l', cell: [1024, 1152], unit: 400, ay: 692, cols: 4, sh: { cell: [1024, 832], unit: 256, ox: 372, oy: 452 }, large: 1 },
  Z: 2, // zScale of the height maps
};

/* ---------- geometry on the CPU ---------- */
const GEO = {};
async function loadGeo(id) { // positions / uvs / indices of every part, in the same order as loadModel's parts (which own the textures)
  if (GEO[id]) return GEO[id];
  const M = await loadModel(id), base = '/src/' + id + '/', g = await (await fetch(base + 'model.gltf')).json(), bins = await Promise.all(g.buffers.map(b => fetch(base + b.uri).then(r => r.arrayBuffer())));
  const acc = i => { const a = g.accessors[i], bv = g.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], b = T.BYTES_PER_ELEMENT * n, off = (bv.byteOffset || 0) + (a.byteOffset || 0);
    if (bv.byteStride && bv.byteStride !== b) throw new Error('interleaved ' + id); return new T(bins[bv.buffer].slice(off, off + a.count * b)); };
  const out = [], walk = ni => { const n = g.nodes[ni]; if (n.mesh != null) { const pr = g.meshes[n.mesh].primitives[0], part = M.parts[out.length], pos = acc(pr.attributes.POSITION), nv = pos.length / 3, weld = new Uint32Array(nv), map = new Map(), k = 20000 / part.size; let nw = 0;
      for (let i = 0; i < nv; i++) { const key = (Math.round((pos[i * 3] - part.lo[0]) * k) * 20001 + Math.round((pos[i * 3 + 1] - part.lo[1]) * k)) * 20001 + Math.round((pos[i * 3 + 2] - part.lo[2]) * k); let w = map.get(key); if (w === undefined) map.set(key, w = nw++); weld[i] = w; }
      out.push({ pos, uv: acc(pr.attributes.TEXCOORD_0), idx: Uint32Array.from(acc(pr.indices)), weld, nw, mat: part.prims[0].mat, c: part.c }); }
    for (const c of n.children || []) walk(c); };
  for (const ni of g.scenes[g.scene || 0].nodes) walk(ni);
  return GEO[id] = out;
}
/* one piece: { q: [model, part], up: axis turned upward ('y', 'x', 'z', '-y'...), yaw, tilt: [toward x, toward z], s: [half width, height, half depth], at: [x, z], sink: share of the height below ground, ch: planes, cut: how deep they bite } */
async function piece(p, r) {
  const g = (await loadGeo(p.q[0]))[p.q[1]], n = g.pos.length / 3, P = new Float32Array(n * 3), up = p.up || 'y', neg = up[0] === '-';
  let R = { y: M4.id(), x: M4.rotZ(Math.PI / 2), z: M4.rotX(-Math.PI / 2) }[up.slice(-1)]; if (neg) R = M4.mul(M4.rotX(Math.PI), R);
  R = M4.mul(M4.rotY(p.yaw || 0), R);
  const box = () => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n * 3; i++) { const c = i % 3; if (P[i] < lo[c]) lo[c] = P[i]; if (P[i] > hi[c]) hi[c] = P[i]; } return [lo, hi]; };
  for (let i = 0; i < n; i++) P.set(M4.pt(R, g.pos[i * 3] - g.c[0], g.pos[i * 3 + 1] - g.c[1], g.pos[i * 3 + 2] - g.c[2]), i * 3);
  let [lo, hi] = box(); // to a unit box, chisel there, then to size
  for (let i = 0; i < n * 3; i++) { const c = i % 3; P[i] = ((P[i] - lo[c]) / (hi[c] - lo[c]) - 0.5) * 2; }
  for (let k = 0; k < (p.ch ?? 6); k++) { // fracture planes: spread round the sides, some leaning up, the odd one across the top
    const a = (k + r() * 0.8) / (p.ch ?? 6) * TAU * 1.0, e = k % 4 === 3 ? 0.9 + r() * 0.45 : (r() - 0.25) * 0.6, d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)]; let sup = -9;
    for (let i = 0; i < n; i++) { const t = P[i * 3] * d[0] + P[i * 3 + 1] * d[1] + P[i * 3 + 2] * d[2]; if (t > sup) sup = t; }
    const lim = sup * (1 - (p.cut ?? 0.16) * (0.5 + r())), keep = 0.1;
    for (let i = 0; i < n; i++) { const t = P[i * 3] * d[0] + P[i * 3 + 1] * d[1] + P[i * 3 + 2] * d[2] - lim; if (t > 0) { const m = t * (1 - keep); P[i * 3] -= d[0] * m; P[i * 3 + 1] -= d[1] * m; P[i * 3 + 2] -= d[2] * m; } }
  }
  if (!p.lift) unCut(P, n);
  [lo, hi] = box(); const s = p.s, H = s[1], tl = p.tilt || [0, 0], T = M4.mul(M4.rotZ(-tl[0]), M4.rotX(tl[1])), y0 = -(p.sink ?? 0.12) * H + (p.lift || 0);
  for (let i = 0; i < n; i++) { let x = ((P[i * 3] - lo[0]) / (hi[0] - lo[0]) * 2 - 1) * s[0], y = (P[i * 3 + 1] - lo[1]) / (hi[1] - lo[1]) * H, z = ((P[i * 3 + 2] - lo[2]) / (hi[2] - lo[2]) * 2 - 1) * s[2];
    if (p.taper) { const t = 1 - p.taper * Math.max(0, y / H); x *= t; z *= t; }
    const q = M4.pt(T, x, y, z); P[i * 3] = q[0] + (p.at ? p.at[0] : 0); P[i * 3 + 1] = q[1] + y0; P[i * 3 + 2] = q[2] + (p.at ? p.at[1] : 0); }
  return { P, g };
}
/* scans are rounded underneath: swell whatever tucks in below the middle, so the block stands on a full foot instead of a point */
function unCut(P, n) { const A = 32, LV = 8, ring = new Float32Array(A * (LV + 1)), bin = i => Math.floor((Math.atan2(P[i * 3 + 2], P[i * 3]) / TAU + 0.5) * A) & (A - 1), lv = y => clamp((y + 1) / 1.55 * LV, 0, LV); // unit box, y -1..1; levels cover it up to 0.55
  for (let i = 0; i < n; i++) { const y = P[i * 3 + 1]; if (y > 0.65) continue; const k = Math.round(lv(y)) * A + bin(i); ring[k] = Math.max(ring[k], Math.hypot(P[i * 3], P[i * 3 + 2])); }
  const f = new Float32Array(A * (LV + 1)).fill(1); for (let a = 0; a < A; a++) { let m = 0; for (let l = LV; l >= 0; l--) { const r = ring[l * A + a]; m = Math.max(m, r); f[l * A + a] = r > 0.05 ? clamp((0.93 + 0.09 * (1 - l / LV)) * m / r, 1, 1.9) : 1.9; } }
  for (let l = 0; l <= LV; l++) { const q = f.slice(l * A, l * A + A); for (let a = 0; a < A; a++) f[l * A + a] = (q[(a + A - 2) % A] + 2 * q[(a + A - 1) % A] + 3 * q[a] + 2 * q[(a + 1) % A] + q[(a + 2) % A]) / 9; }
  for (let i = 0; i < n; i++) { const y = P[i * 3 + 1]; if (y > 0.55) continue; const t = lv(y), l = Math.min(LV - 1, t | 0), u = t - l, b = ((Math.atan2(P[i * 3 + 2], P[i * 3]) / TAU + 0.5) * A - 0.5 + A) % A, a0 = b | 0, w = b - a0, a1 = (a0 + 1) % A, at = q => f[q * A + a0 % A] * (1 - w) + f[q * A + a1] * w, k = at(l) * (1 - u) + at(l + 1) * u; P[i * 3] *= k; P[i * 3 + 2] *= k; } }
function meshNormals(pc) { // area-weighted, welded across uv seams
  const { P, g } = pc, W = new Float32Array(g.nw * 3), N = new Float32Array(P.length), I = g.idx, w = g.weld;
  for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const v of [I[t], I[t + 1], I[t + 2]]) { const j = w[v] * 3; W[j] += nx; W[j + 1] += ny; W[j + 2] += nz; } }
  for (let i = 0; i < w.length; i++) { const j = w[i] * 3, m = Math.hypot(W[j], W[j + 1], W[j + 2]) || 1; N[i * 3] = W[j] / m; N[i * 3 + 1] = W[j + 1] / m; N[i * 3 + 2] = W[j + 2] / m; }
  return N;
}
function upload(pc) { const gl = SL.gl, vao = gl.createVertexArray(), bufs = []; gl.bindVertexArray(vao); // a t25/scenery "part" in world space (draw it with M = identity)
  [[pc.P, 3], [meshNormals(pc), 3], [pc.g.uv, 2]].forEach(([d, k], i) => { const b = gl.createBuffer(); bufs.push(b); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, k, gl.FLOAT, false, 0, 0); });
  const ib = gl.createBuffer(); bufs.push(ib); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, pc.g.idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
  return { prims: [{ vao, n: pc.g.idx.length, mat: pc.g.mat }], free() { gl.deleteVertexArray(vao); bufs.forEach(b => gl.deleteBuffer(b)); } }; }
const SRC25 = { // short names for the scans
  bo: ['boulder_01', 0], n2: ['namaqualand_boulder_02', 0], n3: ['namaqualand_boulder_03', 0], n4: ['namaqualand_boulder_04', 0], n5: ['namaqualand_boulder_05', 0], n6: ['namaqualand_boulder_06', 0], nb0: ['namaqualand_boulders_01', 0], nb1: ['namaqualand_boulders_01', 1],
  r7: ['rock_07', 0], r9: ['rock_09', 0], st: ['stone_01', 0], a0: ['rock_moss_set_01', 0], a1: ['rock_moss_set_01', 1], a2: ['rock_moss_set_01', 2], a3: ['rock_moss_set_01', 3], a4: ['rock_moss_set_01', 4], a5: ['rock_moss_set_01', 5],
  b0: ['rock_moss_set_02', 0], b1: ['rock_moss_set_02', 1], b2: ['rock_moss_set_02', 2], b3: ['rock_moss_set_02', 3], b4: ['rock_moss_set_02', 4], b5: ['rock_moss_set_02', 5], b6: ['rock_moss_set_02', 6],
  m2: ['moon_rock_02', 0], m3: ['moon_rock_03', 0], m4: ['moon_rock_04', 0], m5: ['moon_rock_05', 0], m6: ['moon_rock_06', 0], m7: ['moon_rock_07', 0], k0: ['namaqualand_rocks_01', 0], k1: ['namaqualand_rocks_01', 1], k2: ['namaqualand_rocks_01', 2], k3: ['namaqualand_rocks_01', 3], s0: ['namaqualand_stones_01', 0], s4: ['namaqualand_stones_01', 4],
};
async function catalogue(o) { // every scan upright, on its x and on its z axis, chiselled below: to choose from
  const ks = Object.keys(SRC25), S = 150, cols = 12, c = canvas(cols * S * 1.0, Math.ceil(ks.length * 3 / cols) * S), g = c.getContext('2d'); g.fillStyle = '#555'; g.fillRect(0, 0, c.width, c.height); g.font = '12px sans-serif';
  let k = 0; for (const key of ks) for (const up of ['y', 'x', 'z']) { const G0 = (await loadModel(SRC25[key][0])).parts[SRC25[key][1]], e = [0, 1, 2].map(i => G0.hi[i] - G0.lo[i]), d = { y: [e[0], e[1], e[2]], x: [e[1], e[0], e[2]], z: [e[0], e[2], e[1]] }[up], f = 1 / Math.max(...d);
    const pc = await piece({ q: SRC25[key], up, s: [d[0] * f, d[1] * 2 * f, d[2] * f], ch: +(o.ch || 0), sink: 0.03 }, rng(5)), part = upload(pc), draws = [{ part, id: 1, M: M4.id() }], G = gbuffer25(S * 2, { cx: 0, cy: -0.45, half: 1.35, zr: 8 }, draws), top = topHeight(128, { cx: 0, cy: 0, half: 1.5, zmax: 4 }, draws);
    shade25(G, top, {}); const q = resolveG(G, 2), cc = canvas(S, S); putCell(cc.getContext('2d'), q, 0, 0); const x = (k % cols) * S, y = (k / cols | 0) * S; g.drawImage(cc, x, y); g.fillStyle = '#fff'; g.fillText(key + ' ' + up, x + 4, y + 12); part.free(); k++; }
  await saveCanvas('_cat' + (o.ch || 0) + '.png', c);
}

/* ---------- the shapes ----------
   s: [half width, height, half depth]; heights are before the group is scaled to `h` (top of the rock in radii).
   chips: loose blocks leaning on the foot; hot: how much of the fissure network glows; fs: another fissure pattern. */
const RECIPE = {
  s: [
    { h: 1.2, hot: 0.9, p: [{ q: 'n3', yaw: 0.5, s: [1, 1.5, 1], sink: 0.25, ch: 5 }], chips: 3 },                                                                   // big faceted block
    { h: 1.7, hot: 0.5, p: [{ q: 'a2', up: 'x', yaw: 0.4, s: [0.55, 1.9, 0.5], at: [-0.12, -0.15], tilt: [0.06, 0], ch: 5, cut: 0.1 }, { q: 'a4', up: 'x', yaw: 2, s: [0.4, 1.25, 0.4], at: [0.45, 0.05], tilt: [0.2, 0.05], ch: 4 }, { q: 'm6', up: 'x', yaw: 1, s: [0.42, 0.85, 0.4], at: [-0.5, 0.3], tilt: [-0.2, 0.1] }, { q: 'b0', s: [0.8, 0.5, 0.75], sink: 0.25 }], chips: 3 }, // jagged spire
    { h: 1.3, hot: 1, p: [{ q: 'n4', up: 'x', yaw: 0.2, s: [0.46, 1.65, 0.85], at: [-0.48, 0], tilt: [-0.07, 0], sink: 0.24, ch: 6 }, { q: 'n4', up: 'x', yaw: 3.3, s: [0.42, 1.25, 0.8], at: [0.5, 0.06], tilt: [0.17, 0.02], ch: 6 }, { q: 'b0', s: [0.5, 0.42, 0.7], sink: 0.2 }], chips: 4 }, // split boulder
    { h: 1.5, hot: 0.3, p: [{ q: 'b5', up: 'x', yaw: 0, s: [0.62, 1.8, 0.6], at: [-0.12, -0.05], tilt: [0.32, 0.06], ch: 5 }, { q: 'a4', yaw: 1.2, s: [0.55, 0.7, 0.5], at: [0.42, 0.25] }, { q: 'm3', s: [0.5, 0.55, 0.45], at: [-0.45, 0.35] }, { q: 'b0', s: [0.8, 0.35, 0.8], sink: 0.2 }], chips: 3 }, // leaning tooth
    { h: 1.35, hot: 0.6, p: [{ q: 'n4', yaw: 2.6, s: [0.95, 1.05, 0.9], sink: 0.2, ch: 4 }, { q: 'k1', yaw: 0.5, s: [0.62, 0.62, 0.52], at: [0.1, -0.08], lift: 0.72, sink: 0, tilt: [0.14, 0.05], ch: 7 }], chips: 4 }, // capstone on a boulder
    { h: 1.45, hot: 0.8, p: [{ q: 'bo', up: 'z', yaw: 0.3, s: [0.85, 1.7, 0.75], sink: 0.2, ch: 0 }], chips: 4 },                                                     // torn crag
    { h: 1.6, hot: 0.4, p: [{ q: 'm6', up: 'x', yaw: 0.2, s: [0.5, 1.8, 0.45], at: [0.1, -0.2], ch: 6 }, { q: 'a5', up: 'x', yaw: 0.9, s: [0.42, 1.3, 0.4], at: [-0.45, 0.02], tilt: [-0.12, 0] }, { q: 'm5', yaw: 2, s: [0.5, 1, 0.45], at: [0.45, 0.25], tilt: [0.1, 0.1] }, { q: 'b4', s: [0.82, 0.45, 0.82], sink: 0.2 }], chips: 3 }, // three teeth
    { h: 0.95, hot: 1, p: [{ q: 'a2', up: 'z', yaw: 0.25, s: [0.98, 1.15, 0.85], sink: 0.2, ch: 4 }], chips: 5 },                                                      // table block
    { h: 1.5, hot: 0, p: [{ q: 'm4', up: 'z', yaw: 0.1, s: [0.3, 1.75, 0.85], at: [-0.05, 0], tilt: [0.2, 0], ch: 5, cut: 0.1 }, { q: 'm4', up: 'x', yaw: 1.7, s: [0.26, 1.3, 0.75], at: [-0.5, 0.08], tilt: [0.24, 0], ch: 5 }, { q: 'm7', up: 'x', yaw: 1.6, s: [0.3, 1.1, 0.7], at: [0.45, 0.1], tilt: [0.22, 0], ch: 5 }, { q: 'b6', s: [0.75, 0.35, 0.7], sink: 0.3 }], chips: 3 }, // upended slabs
    { h: 1.15, hot: 0.7, p: [{ q: 'b3', up: 'x', yaw: 0.3, s: [0.95, 1.45, 0.9], sink: 0.22, ch: 3, cut: 0.07 }], chips: 4 },
    { h: 1.3, hot: 0, fs: 9, p: [{ q: 'm5', up: 'x', yaw: 0.15, s: [0.95, 1.5, 0.75], sink: 0.2, tilt: [-0.1, 0], ch: 5 }, { q: 'n5', yaw: 0.4, s: [0.6, 0.55, 0.4], at: [-0.2, 0.5] }], chips: 3 },
    { h: 1.55, hot: 0.8, p: [{ q: 'n3', up: 'x', yaw: 0.3, s: [0.36, 1.75, 0.36], at: [0.02, -0.32], ch: 6 }, { q: 'k1', up: 'x', yaw: 1, s: [0.34, 1.35, 0.34], at: [-0.52, -0.12], ch: 6 }, { q: 'r7', up: 'x', yaw: 0.4, s: [0.34, 1.15, 0.34], at: [0.55, -0.1], ch: 5 }, { q: 'n6', up: 'x', yaw: 2, s: [0.34, 0.85, 0.32], at: [-0.22, 0.38], ch: 5 }, { q: 'n6', up: 'z', yaw: 1, s: [0.33, 0.6, 0.33], at: [0.38, 0.42], ch: 5 }, { q: 'b0', s: [0.8, 0.4, 0.8], sink: 0.3 }], chips: 3 }, // broken columns
    { h: 1.4, hot: 0.5, p: [{ q: 'a3', up: 'x', yaw: 0.1, s: [0.95, 1.7, 0.85], sink: 0.24, ch: 5 }], chips: 4 },
    { h: 1.7, hot: 0, p: [{ q: 'n5', up: 'x', yaw: 0.6, s: [0.5, 2, 0.5], at: [0.15, -0.1], tilt: [-0.1, 0], ch: 5, cut: 0.1 }, { q: 'nb1', up: 'x', yaw: 0.2, s: [0.36, 1.45, 0.36], at: [-0.38, 0.05], tilt: [-0.16, 0.04], ch: 4 }, { q: 'k3', yaw: 1, s: [0.65, 0.65, 0.55], at: [0.3, 0.3] }, { q: 'b4', s: [0.75, 0.4, 0.75], sink: 0.2 }], chips: 3 }, // needle
    { h: 1.05, hot: 0.6, p: [{ q: 'b4', yaw: 0.2, s: [1, 0.66, 0.98], sink: 0.2, ch: 4 }, { q: 's0', yaw: 1, s: [0.8, 0.45, 0.7], at: [0.06, -0.06], lift: 0.4, sink: 0, tilt: [0.08, 0], ch: 6 }, { q: 'b6', yaw: 2.4, s: [0.55, 0.42, 0.5], at: [-0.12, -0.12], lift: 0.76, sink: 0, tilt: [0.13, 0.04], ch: 6 }], chips: 4 }, // stacked slabs
    { h: 1.25, hot: 0.9, fs: 5, p: [{ q: 'm5', yaw: 0, s: [0.9, 1.5, 0.8], at: [0.05, -0.08], sink: 0.2, ch: 5 }, { q: 'b6', yaw: 0.8, s: [0.5, 0.6, 0.45], at: [-0.4, 0.35] }, { q: 'b0', yaw: 1, s: [0.85, 0.4, 0.85], sink: 0.2 }], chips: 4 },
  ],
  l: [
    { h: 1.15, hot: 0.8, p: [{ q: 'n4', up: 'z', yaw: 0.2, s: [0.6, 1.35, 0.55], at: [-0.25, -0.2] }, { q: 'a2', up: 'x', yaw: 0.5, s: [0.42, 1.15, 0.5], at: [0.42, -0.25], tilt: [0.1, 0] }, { q: 'n3', yaw: 2.4, s: [0.5, 0.85, 0.5], at: [0.3, 0.3] }, { q: 'b5', yaw: 1, s: [0.45, 0.6, 0.4], at: [-0.45, 0.4] }, { q: 'b0', s: [0.8, 0.4, 0.75], sink: 0.2 }], chips: 9 }, // crag
    { h: 1.45, hot: 0.5, p: [{ q: 'n3', up: 'x', yaw: 0.3, s: [0.3, 1.7, 0.3], at: [-0.12, -0.4] }, { q: 'r7', up: 'x', yaw: 1, s: [0.27, 1.4, 0.28], at: [0.32, -0.42] }, { q: 'k1', up: 'x', yaw: 0.3, s: [0.27, 1.25, 0.27], at: [-0.56, -0.2] }, { q: 'n6', up: 'z', yaw: 0.4, s: [0.28, 1.12, 0.28], at: [0.08, -0.02] }, { q: 'n6', up: 'x', yaw: 1.4, s: [0.27, 0.9, 0.27], at: [0.6, 0.0] }, { q: 's4', up: 'x', yaw: 0.2, s: [0.28, 0.75, 0.28], at: [-0.4, 0.28] }, { q: 'k3', up: 'x', yaw: 2, s: [0.27, 0.6, 0.27], at: [0.14, 0.45] }, { q: 'n6', up: 'z', yaw: 2.2, s: [0.25, 0.42, 0.25], at: [0.55, 0.5] }, { q: 'b0', s: [0.85, 0.32, 0.85], sink: 0.2 }], chips: 8 }, // column cluster
    { h: 1.2, hot: 0, p: [{ q: 'a1', up: 'z', yaw: 0.1, s: [0.35, 1.5, 0.75], at: [-0.3, -0.05], tilt: [0.35, 0], ch: 6 }, { q: 'b6', up: 'x', yaw: 1.5, s: [0.3, 1.2, 0.8], at: [0.15, 0], tilt: [0.38, 0], ch: 6 }, { q: 'm4', up: 'z', yaw: 0.1, s: [0.26, 1.0, 0.65], at: [0.58, 0.05], tilt: [0.34, 0], ch: 5 }, { q: 'a0', yaw: 0.5, s: [0.45, 0.6, 0.5], at: [-0.6, 0.15] }, { q: 'b4', s: [0.85, 0.35, 0.85], sink: 0.2 }], chips: 9 }, // tilted strata
    { h: 1.25, hot: 1, p: [{ q: 'n4', up: 'x', yaw: 0.1, s: [0.45, 1.7, 0.75], at: [-0.5, -0.05], tilt: [-0.05, 0], sink: 0.24, ch: 7 }, { q: 'm2', up: 'x', yaw: 0.6, s: [0.4, 1.25, 0.7], at: [0.52, -0.1], tilt: [0.13, 0], ch: 8 }, { q: 'n3', yaw: 1, s: [0.3, 0.6, 0.3], at: [0.45, 0.55] }, { q: 'b5', yaw: 2, s: [0.3, 0.45, 0.3], at: [-0.35, 0.65] }, { q: 'b0', s: [0.7, 0.28, 0.75], sink: 0.2 }], chips: 9 }, // cleft outcrop
    { h: 1.5, hot: 0.5, fs: 4, p: [{ q: 'b2', up: 'x', yaw: 0.3, s: [0.38, 1.7, 0.36], at: [0.1, -0.35], ch: 4, cut: 0.1 }, { q: 'a2', up: 'x', yaw: 2.2, s: [0.36, 1.3, 0.36], at: [-0.42, -0.22], tilt: [-0.12, 0] }, { q: 'a0', up: 'x', yaw: 1, s: [0.33, 1.05, 0.33], at: [0.55, -0.05], tilt: [0.14, 0] }, { q: 'm6', up: 'x', yaw: 0, s: [0.33, 0.85, 0.32], at: [-0.1, 0.25], tilt: [0, 0.1] }, { q: 'a5', yaw: 0.6, s: [0.4, 0.6, 0.36], at: [0.45, 0.45] }, { q: 'k3', yaw: 2, s: [0.35, 0.5, 0.35], at: [-0.55, 0.4] }, { q: 'b4', s: [0.8, 0.35, 0.8], sink: 0.2 }], chips: 8 }, // crown of teeth
    { h: 1.1, hot: 0.4, p: [{ q: 'n3', yaw: 0.55, s: [0.85, 1.2, 0.8], at: [-0.1, -0.1], sink: 0.22, ch: 6 }, { q: 'k1', yaw: 0.9, s: [0.44, 0.36, 0.4], at: [-0.15, -0.15], lift: 0.8, sink: 0, tilt: [0.1, 0.05] }, { q: 'k3', yaw: 0.3, s: [0.45, 0.6, 0.45], at: [0.5, 0.4] }, { q: 'a4', yaw: 2, s: [0.4, 0.45, 0.35], at: [-0.5, 0.55] }], chips: 10 }, // monolith with a perched block
    { h: 0.85, hot: 0.9, p: [{ q: 'a2', up: 'z', yaw: 0.1, s: [0.6, 0.85, 0.5], at: [-0.35, -0.1] }, { q: 'b3', up: 'x', yaw: 1.4, s: [0.45, 1.0, 0.55], at: [0.42, -0.2] }, { q: 's4', yaw: 0.5, s: [0.45, 0.6, 0.45], at: [0.2, 0.4] }, { q: 'm3', yaw: 1.4, s: [0.42, 0.5, 0.36], at: [-0.5, 0.45] }, { q: 'b0', s: [0.8, 0.35, 0.8], sink: 0.2 }], chips: 10 }, // low broken block
    { h: 1.35, hot: 0, p: [{ q: 'a3', up: 'x', yaw: 0.2, s: [0.55, 1.6, 0.5], at: [-0.35, -0.2], ch: 5 }, { q: 'bo', up: 'z', yaw: 0.1, s: [0.45, 1.2, 0.45], at: [0.45, -0.12], ch: 0 }, { q: 'n4', yaw: 1.2, s: [0.45, 0.65, 0.42], at: [0.05, 0.42] }, { q: 'b5', yaw: 0.3, s: [0.36, 0.45, 0.32], at: [-0.6, 0.45] }, { q: 'b0', s: [0.85, 0.4, 0.8], sink: 0.2 }], chips: 9 }, // twin peaks
  ],
};
const CHIP = ['n3', 'k1', 'k3', 's0', 's4', 'b0', 'b5', 'a0', 'm3', 'm5', 'nb1', 'n6'];
const SCREE25 = [['namaqualand_stones_01', 0], ['namaqualand_stones_01', 1], ['namaqualand_stones_01', 2], ['namaqualand_stones_01', 4], ['namaqualand_rocks_01', 0], ['namaqualand_rocks_01', 1], ['namaqualand_rocks_01', 3], ['rock_09', 0], ['moon_rock_03', 0], ['moon_rock_05', 0]];
const ringOf = (pcs, keep) => { const o = new Float32Array(64); for (const p of pcs) for (let i = 0; i < p.P.length; i += 3) { const y = p.P[i + 1]; if (y < 0 || !keep(y)) continue; const r = Math.hypot(p.P[i], p.P[i + 2]), b = Math.floor((Math.atan2(p.P[i + 2], p.P[i]) / TAU + 0.5) * 64) & 63; if (r > o[b]) o[b] = r; } return o; };
const ringSmooth = (a, sig) => { const n = a.length, o = new Float32Array(n), R = Math.ceil(sig * 3); for (let i = 0; i < n; i++) { let s = 0, w = 0; for (let k = -R; k <= R; k++) { const g = Math.exp(-k * k / (2 * sig * sig)); s += a[(i + k + n * 4) % n] * g; w += g; } o[i] = s / w; } return o; };
const ringAt = (a, x, z) => { const t = (Math.atan2(z, x) / TAU + 0.5) * 64 - 0.5, i = Math.floor(t), f = t - i; return a[(i + 64) % 64] * (1 - f) + a[(i + 65) % 64] * f; };

async function buildRock(cls, idx) {
  const rec = RECIPE[cls][idx], large = !!R25[cls].large, seed = 3100 + idx * 37 + (large ? 700 : 0), r = rng(seed), pcs = [];
  for (const p of rec.p) pcs.push(await piece({ ...p, q: SRC25[p.q] }, r));
  let top = 0; for (const p of pcs) for (let i = 1; i < p.P.length; i += 3) top = Math.max(top, p.P[i]);
  for (let k = 0, a = r() * TAU; k < rec.chips; k++) { a += TAU / rec.chips * (0.7 + r() * 0.6); const s = (large ? 0.13 : 0.18) + r() * (large ? 0.13 : 0.14), d = 0.92 - s * 0.35, q = CHIP[(r() * CHIP.length) | 0]; // loose blocks leaning on the foot
    pcs.push(await piece({ q: SRC25[q], up: ['x', 'y', 'z'][(r() * 3) | 0], yaw: r() * TAU, s: [s, s * (0.9 + r() * 0.9) * top / rec.h, s * (0.7 + r() * 0.4)], at: [Math.cos(a) * d, Math.sin(a) * d], tilt: [-Math.cos(a) * 0.35 * r(), -Math.sin(a) * 0.35 * r()], sink: 0.25, ch: 5 }, r)); }
  // to height, then onto the circle: the foot is corrected fully, the crown keeps its own outline as long as it stays inside
  const ky = rec.h / top; for (const p of pcs) for (let i = 1; i < p.P.length; i += 3) p.P[i] *= ky;
  const wob = b => 1 + 0.045 * Math.sin(b / 64 * TAU * 2 + seed) + 0.03 * Math.sin(b / 64 * TAU * 3 + seed * 1.7);
  for (let it = 0; it < 2; it++) { const foot = ringSmooth(ringOf(pcs, y => y < rec.h * 0.28), 1.8), all = ringSmooth(ringOf(pcs, () => true), 1.8), fF = new Float32Array(64), fA = new Float32Array(64);
    for (let b = 0; b < 64; b++) { fF[b] = foot[b] < 0.6 ? 1 : 1 + (clamp(0.97 * wob(b) / foot[b], 0.75, 1.45) - 1) * 0.62; fA[b] = all[b] < 0.6 ? 1 : 1 + (clamp(1.0 * wob(b) / all[b], 0.75, 1.2) - 1) * 0.7; }
    const sF = ringSmooth(fF, 2.6), sA = ringSmooth(fA, 2.6);
    for (const p of pcs) for (let i = 0; i < p.P.length; i += 3) { const x = p.P[i], z = p.P[i + 2], t = smooth(0.12, 0.62, p.P[i + 1] / rec.h), f = ringAt(sF, x, z) * (1 - t) + ringAt(sA, x, z) * t; p.P[i] = x * f; p.P[i + 2] = z * f; } }
  const ring = ringOf(pcs, y => y < rec.h * 0.3), rs = ringSmooth(ring, 1); let mean = 0, lo = 9, hi = 0; for (const v of rs) { mean += v / 64; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const parts = pcs.map(upload), draws = parts.map((part, k) => ({ part, id: k + 1, M: M4.id() }));
  // scree: clustered round the foot, half buried
  const scree = [], nCl = 3, cl = []; for (let k = 0; k < nCl; k++) cl.push(r() * TAU);
  const stone = async (a, d, s) => { const q = SCREE25[(r() * SCREE25.length) | 0], p = (await loadModel(q[0])).parts[q[1]], k = s / p.size; scree.push({ part: p, id: 100 + (scree.length % 100), M: M4.chain(M4.trans(Math.cos(a) * d, s * (0.04 + r() * 0.12), Math.sin(a) * d), M4.scale(k), M4.rotY(r() * TAU), M4.rotX(r() * TAU), M4.rotZ(r() * TAU), M4.trans(-p.c[0], -p.c[1], -p.c[2])) }); };
  const edge = a => ringAt(rs, Math.cos(a), Math.sin(a)), q = large ? 0.55 : 1;
  for (let k = 0; k < (large ? 26 : 12); k++) { const a = cl[k % nCl] + (r() - 0.5) * 1.5, s = (0.1 + r() * 0.12) * q; await stone(a, edge(a) + s * (r() * 0.5 - 0.1), s); }
  for (let k = 0; k < (large ? 130 : 56); k++) { const a = r() < 0.65 ? cl[(r() * nCl) | 0] + (r() - 0.5) * 1.5 : r() * TAU, s = (0.035 + r() * r() * 0.07) * q; await stone(a, edge(a) - 0.02 + r() * r() * 0.2, s); }
  for (let k = 0; k < (large ? 260 : 110); k++) { const a = r() < 0.6 ? cl[(r() * nCl) | 0] + (r() - 0.5) * 1.8 : r() * TAU, s = (0.016 + r() * 0.02) * q; await stone(a, edge(a) - 0.02 + r() * r() * 0.26, s); }
  return { rec, seed, draws, scree, rs, fit: { foot: +mean.toFixed(3), lo: +lo.toFixed(2), hi: +hi.toFixed(2) }, free: () => parts.forEach(p => p.free()) };
}

/* ---------- material: ash basalt, in world space ---------- */
function vn3(x, y, z, s) { const zi = Math.floor(z), f = fade(z - zi); return vn2(x, y, s + zi * 57) * (1 - f) + vn2(x, y, s + (zi + 1) * 57) * f; }
function fb3(x, y, z, oct, s) { let a = 1, t = 0, n = 0; for (let i = 0; i < oct; i++) { t += a * vn3(x, y, z, s + i * 31); n += a; a *= 0.5; x = x * 2 + 17.3; y = y * 2 + 9.1; z = z * 2 + 5.7; } return t / n; }
function vor3(x, y, z, s) { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let f1 = 9, f2 = 9, id = 0;
  for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = xi + i, b = yi + j, q = s + (zi + k) * 57, dx = a + hash2(a, b, q) - x, dy = b + hash2(a, b, q + 9) - y, dz = zi + k + hash2(a, b, q + 23) - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < f1) { f2 = f1; f1 = d; id = hash2(a, b, q + 77); } else if (d < f2) f2 = d; }
  return [f1, f2, id]; }
/* surface-gradient bump: E (scene units, + = out) given per pixel, on arbitrary slopes */
function bump25(G, E, k) { const { w, h, nrm, wx, wy, wz, id } = G, N = Float32Array.from(nrm), px = w / (G.view.half * 2), lim = 6 / px;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!id[i] || !id[i - 1] || !id[i + 1] || !id[i - w] || !id[i + w]) continue; const j = i * 3, nx = N[j], ny = N[j + 1], nz = N[j + 2];
    const ax = wx[i + 1] - wx[i - 1], ay = wy[i + 1] - wy[i - 1], az = wz[i + 1] - wz[i - 1], bx = wx[i + w] - wx[i - w], by = wy[i + w] - wy[i - w], bz = wz[i + w] - wz[i - w]; if (ax * ax + ay * ay + az * az > lim * lim || bx * bx + by * by + bz * bz > lim * lim) continue; // across a silhouette
    const c1x = by * nz - bz * ny, c1y = bz * nx - bx * nz, c1z = bx * ny - by * nx, c2x = ny * az - nz * ay, c2y = nz * ax - nx * az, c2z = nx * ay - ny * ax, det = ax * c1x + ay * c1y + az * c1z; if (Math.abs(det) < 1e-9) continue;
    const dE = (E[i + 1] - E[i - 1]) * k / det, dF = (E[i + w] - E[i - w]) * k / det; let mx = nx - c1x * dE - c2x * dF, my = ny - c1y * dE - c2y * dF, mz = nz - c1z * dE - c2z * dF; const m = Math.hypot(mx, my, mz) || 1; nrm[j] = mx / m; nrm[j + 1] = my / m; nrm[j + 2] = mz / m; } }
/* convexity of the surface seen on screen: + on worn arrises, - in creases (several radii) */
function curv25(G, radii) { const { w, h, nrm, wx, wy, wz, id } = G, o = new Float32Array(w * h), px = w / (G.view.half * 2);
  for (const R of radii) { const lim = (R * 5 / px) ** 2; for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) { const i = y * w + x; if (!id[i]) continue; let s = 0;
    for (const q of [R, R * w]) { const a = i - q, b = i + q; if (!id[a] || !id[b]) continue; const dx = wx[b] - wx[a], dy = wy[b] - wy[a], dz = wz[b] - wz[a], d2 = dx * dx + dy * dy + dz * dz; if (d2 > lim || d2 < 1e-9) continue; s += ((nrm[b * 3] - nrm[a * 3]) * dx + (nrm[b * 3 + 1] - nrm[a * 3 + 1]) * dy + (nrm[b * 3 + 2] - nrm[a * 3 + 2]) * dz) / Math.sqrt(d2); }
    o[i] += s / radii.length; } }
  return o; }
/* distance to the nearest wall of a warped 3D cell network (taller than wide), evened out where the surface runs along a wall */
function fissures25(G, seed, sc) { const { w, h, wx, wy, wz, id } = G, n = w * h, si = seed | 0, e = new Float32Array(n).fill(1), o = new Float32Array(n).fill(1);
  for (let i = 0; i < n; i++) if (id[i] && id[i] < 100) { const u = wx[i] * sc, v = wy[i] * sc, z = wz[i] * sc, wa = fb3(u * 2.6, v * 2.6, z * 2.6, 3, 5) - 0.5, wb = fb3(u * 2.6 + 9, v * 2.6, z * 2.6, 3, 6) - 0.5, fv = vor3(u * 1.35 + wa * 0.9 + seed * 0.37, v * 1.35 + wb * 0.9, z * 0.95 + wa * 0.5, si + 41); e[i] = fv[1] - fv[0]; }
  for (let i = w * 2; i < n - w * 2; i++) { if (!id[i] || id[i] >= 100) continue; let g = 0; for (const q of [2, w * 2]) { const a = i - q, b = i + q; if (!(id[a] && id[b]) || id[a] >= 100 || id[b] >= 100) continue; for (const q2 of [a, b]) { const d = Math.hypot(wx[q2] - wx[i], wy[q2] - wy[i], wz[q2] - wz[i]) * sc; if (d > 1e-6) g = Math.max(g, Math.abs(e[q2] - e[i]) / d); } } o[i] = e[i] * clamp(1.4 / Math.max(0.05, g), 1, 3.5); }
  return o; }
function gradeAsh25(G, B, large) {
  const { w, h, alb, nrm, wx, wy, wz, rgh, id } = G, n = w * h, seed = B.seed, si = seed | 0, sc = large ? 1.7 : 1, H = B.rec.h, hot0 = B.rec.hot, ml = new Float32Array(256), cnt = new Float32Array(256);
  for (let i = 0; i < n; i++) if (id[i]) { ml[id[i]] += lum(alb, i * 3); cnt[id[i]]++; } for (let k = 0; k < 256; k++) ml[k] = cnt[k] ? ml[k] / cnt[k] : 1;
  const cv = curv25(G, large ? [3, 7, 16] : [2, 5, 10]), E = new Float32Array(n); G.emi = new Float32Array(n * 3); G.refl = new Float32Array(n);
  const fE = fissures25(G, seed + (B.rec.fs || 0), sc);
  for (let i = 0; i < n; i++) { if (!id[i] || id[i] === 250) continue;
    const j = i * 3, u = wx[i] * sc, v = wy[i] * sc, z = wz[i] * sc, up = nrm[j + 2], scr = id[i] >= 100, Y = Math.max(1e-4, lum(alb, j)), d = clamp(Y / ml[id[i]], 0.25, 2.6), cr = Math.pow(alb[j] / Y, 0.14), cg = Math.pow(alb[j + 1] / Y, 0.14), cb = Math.pow(alb[j + 2] / Y, 0.14);
    const n1 = fb3(u * 1.9 + seed, v * 1.9, z * 1.9, 4, si), n2 = fb3(u * 9 + 5, v * 9 - seed, z * 9, 3, si + 7), wear = clamp(cv[i] * 1.5, 0, 1), crease = clamp(-cv[i] * 1.6, 0, 1);
    const g = Math.pow(d, 1.1) * (0.72 + n2 * 0.56), t = smooth(0.38, 0.62, n1), band = 0.9 + 0.2 * vn2((z + u * 0.25 + n1 * 0.7) * 7, seed, 11);
    let r = (0.036 * (1 - t) + 0.064 * t) * g * band * cr, gg = (0.0365 * (1 - t) + 0.055 * t) * g * band * cg, b = (0.043 * (1 - t) + 0.051 * t) * g * band * cb;
    const rust = smooth(0.56, 0.72, fb3(u * 2.7 - 7, v * 2.7, z * 1.6 + seed, 4, si + 19)) * 0.42 * (1 - wear); r = r * (1 - rust) + 0.105 * g * rust; gg = gg * (1 - rust) + 0.055 * g * rust; b = b * (1 - rust) + 0.037 * g * rust;
    rgh[i] = clamp(rgh[i] * 0.85, 0.42, 1);
    if (!scr) { const vo = vor3(u * 1.7 + n1 * 0.5, v * 1.7, z * 1.5 - n1 * 0.5, si + 3), obs = vo[2] > 0.72 ? smooth(0.03, 0.12, vo[1] - vo[0]) * smooth(0.85, 0.45, up) * smooth(0.1, 0.25, wz[i]) * (1 - wear * 0.6) : 0; // glassy obsidian faces
      r *= 1 - obs * 0.5; gg *= 1 - obs * 0.48; b *= 1 - obs * 0.36; rgh[i] = rgh[i] * (1 - obs) + (0.2 + n2 * 0.18) * obs; G.refl[i] = obs; }
    const ww = wear * (0.55 + n2 * 0.7); r = r * (1 + ww * 0.7) + 0.045 * ww; gg = gg * (1 + ww * 0.7) + 0.048 * ww; b = b * (1 + ww * 0.7) + 0.047 * ww; const ck = 1 - crease * 0.45; r *= ck; gg *= ck; b *= ck;
    // pale ash settled on ledges and in the creases of whatever faces up
    const ash = smooth(0.62, 0.9, up + (n2 - 0.5) * 0.34 + crease * 0.22) * smooth(0.5, 0.68, n1 * 0.72 + n2 * 0.3 + crease * 0.15) * (scr ? 0.45 : 0.82) * (1 - wear * 0.35), av = 0.8 + n2 * 0.4;
    r = r * (1 - ash) + 0.205 * av * ash; gg = gg * (1 - ash) + 0.196 * av * ash; b = b * (1 - ash) + 0.19 * av * ash; rgh[i] = rgh[i] * (1 - ash) + 0.95 * ash; G.refl[i] *= 1 - ash; const p1 = u * 0.62 + v * 0.55 + z * 0.56 + n1 * 0.12, p2 = -u * 0.71 + v * 0.7 + z * 0.1, p3 = -u * 0.33 - v * 0.46 + z * 0.82 + n1 * 0.1, pit = Math.abs(fb3(p1 * 9, p2 * 9, p3 * 9 + seed, 4, si + 61) - 0.5) * 2, nk = fb3(p1 * 4.5, p2 * 4.5, p3 * 5, 3, si + 71); E[i] += (ash * 0.004 * n2 + (1 - ash * 0.8) * (0.018 * Math.min(0.35, pit) + 0.03 * nk)) / sc; { const q = 1 - (1 - ash) * 0.3 * smooth(0.1, 0.0, pit); r *= q; gg *= q; b *= q; }
    const foot = smooth(0.2, 0.0, wz[i] + (n1 - 0.5) * 0.18) * (scr ? 0.45 : 0.75); r = r * (1 - foot) + 0.056 * foot * (0.6 + g * 0.4); gg = gg * (1 - foot) + 0.053 * foot * (0.6 + g * 0.4); b = b * (1 - foot) + 0.051 * foot * (0.6 + g * 0.4); G.refl[i] *= 1 - foot; rgh[i] = Math.max(rgh[i], foot);
    if (!scr) { // fissures: opening where the gate says so
      const e = fE[i];
      const gate = smooth(0.49, 0.66, fb3(u * 1.1 + 4 + seed, v * 1.1 - 2, z * 1.1, 3, si + 13)), wd = (0.007 + 0.04 * gate) * (0.5 + fb3(u * 5, v * 5, z * 5, 2, 77)), crack = 1 - smooth(wd * 0.4, wd, e), dark = (1 - smooth(wd * 0.8, wd * 3.4, e)) * (0.3 + 0.6 * gate);
      r *= 1 - dark; gg *= 1 - dark; b *= 1 - dark; E[i] -= crack * 0.03 * (0.3 + gate) / sc; if (crack > 0.3) { rgh[i] = 0.95; G.refl[i] = 0; }
      if (hot0) { const low = 0.55 + 0.45 * smooth(H * 0.95, H * 0.2, wz[i]), hot = hot0 * low * smooth(0.25, 0.8, gate) * smooth(0.02, 0.1, wz[i]), heat = (1 - smooth(0, wd * 0.85, e)) * hot, core = (1 - smooth(0, wd * 0.32, e)) * hot, fl = 0.55 + 0.6 * fb3(u * 4 + 11, v * 4, z * 4, 2, 91);
        G.emi[j] = (heat + core * 0.8) * fl; G.emi[j + 1] = (heat * 0.17 + core * 0.46) * fl; G.emi[j + 2] = (heat * 0.012 + core * 0.1) * fl; } }
    alb[j] = r; alb[j + 1] = gg; alb[j + 2] = b;
  }
  const Es = boxBlur(E, 1, 1); bump25(G, Es, 1.6);
  if (hot0) { // heat spilling onto the stone beside a fissure
    for (let c = 0; c < 3; c++) { const m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = G.emi[i * 3 + c]; const s1 = boxBlur(m, w * 0.006, 2), s2 = boxBlur(m, w * 0.02, 2); for (let i = 0; i < n; i++) if (id[i] && id[i] !== 250) G.emi[i * 3 + c] += (s1[i] * 1.5 + s2[i] * 0.7) * Math.min(1, alb[i * 3 + c] * 7); } }
}
/* the ash apron: flat ground round the foot, feathered out, so the rock grows out of the ground instead of standing on it */
function apron25(G, B, large) { const { w, h, wx, wy, id } = G, n = w * h; G.fade = new Float32Array(n).fill(1); const E = new Float32Array(n); if (B.rec.free) return E; // loose stones lie on the ground as it is
  for (let i = 0; i < n; i++) { if (id[i]) continue; const x = wx[i], y = wy[i], a = Math.atan2(y, x), n1 = fb2(x * 3 + B.seed, y * 3, 3, 5), n2 = fb2(x * 22, y * 22, 3, 9), reach = (large ? 0.12 : 0.16) + 0.16 * n1, t = 1 - (Math.hypot(x, y) - ringAt(B.rs, x, y) + 0.03) / reach; if (t <= 0) continue;
    const j = i * 3, k = 0.7 + n2 * 0.6; id[i] = 250; const ac = R25.APRON || [0.05, 0.0475, 0.046]; G.alb[j] = ac[0] * k; G.alb[j + 1] = ac[1] * k; G.alb[j + 2] = ac[2] * k; G.rgh[i] = 1; G.ao[i] = 1; G.fade[i] = 0.9 * smooth(0, 0.85, t + (n2 - 0.5) * 0.5); E[i] = n2 * 0.03; }
  return E; }

/* ---------- one cell ---------- */
const cropR = (q, x0, y0, W, H) => { const o = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) { const s = ((y + y0) * q.w + x0) * 4; o.set(q.rgba.subarray(s, s + W * 4), y * W * 4); } return { rgba: o, w: W, h: H }; };
const feather = q => { const m = q.w / 64; for (let y = 0; y < q.h; y++) for (let x = 0; x < q.w; x++) { const e = Math.min(x, y, q.w - 1 - x, q.h - 1 - y); if (e < m) q.rgba[(y * q.w + x) * 4 + 3] *= e / m; } return q; }; // a stray pebble at the rim of a cell must not end in a straight cut
async function bakeRock25(cls, idx, o) {
  const L = R25[cls], [cw, ch] = L.cell, S = Math.max(cw, ch), ss = o.ss, large = !!R25[cls].large, B = await buildRock(cls, idx), all = B.draws.concat(B.scree);
  const view = { cx: 0, cy: (S / 2 - L.ay) / L.unit, half: S / 2 / L.unit, zr: 8 }, G = gbuffer25(S * ss, view, all), top = topHeight(o.top || (large ? 1536 : 1024), { cx: 0, cy: 0, half: 1.5, zmax: 4 }, all);
  const ea = apron25(G, B, large); (L.grade || gradeAsh25)(G, B, large); bump25(G, ea, 1);
  const emi = G.emi; G.emi = null; shade25(G, top, { kd: 1.85, ka: 0.62, kb: 0.34, bounce: [0.42, 0.34, 0.3], spec: 1.7, shSoft: 0.06, aoR: large ? [0.012, 0.03, 0.08, 0.2, 0.5] : [0.02, 0.05, 0.12, 0.28, 0.6] }); G.emi = emi;
  const n = G.w * G.h, toC = [0, T25.C, T25.S]; for (let i = 0; i < n; i++) { const f = G.refl[i]; if (!f) continue; const j = i * 3, nx = G.nrm[j], ny = G.nrm[j + 1], nz = G.nrm[j + 2], nd = Math.max(0, ny * toC[1] + nz * toC[2]), rz = 2 * nd * nz - toC[2], rx = 2 * nd * nx, fr = 0.09 + 0.5 * Math.pow(1 - nd, 4), sky = smooth(-0.1, 0.7, rz - rx * 0.35) * 1.1 * G.occ[i]; // sky mirrored in the glassy faces
    G.rgb[j] += f * fr * sky * 0.62; G.rgb[j + 1] += f * fr * sky * 0.7; G.rgb[j + 2] += f * fr * sky * 0.86; }
  for (let i = 0; i < n; i++) if (G.id[i] === 250) for (let c = 0; c < 3; c++) G.rgb[i * 3 + c] += G.alb[i * 3 + c] * 0.16; // light bounced in under the overhangs
  const x0 = (S - cw) / 2, y0 = (S - ch) / 2, solid = i => G.id[i] !== 250, m = maps25(G, ss, R25.Z, solid), mh = maps25(G, ss * 2, R25.Z, solid).hgt;
  const res = { fit: B.fit, h: B.rec.h, hot: B.rec.hot > 0, body: feather(cropR(resolveG(G, ss, { fadeMap: G.fade }), x0, y0, cw, ch)), nrm: cropR(m.nrm, x0, y0, cw, ch), hgt: cropR(mh, x0 / 2, y0 / 2, cw / 2, ch / 2), glow: cropR(emiResolve(G, ss, 1.1), x0 / 2, y0 / 2, cw / 2, ch / 2), shadow: groundShadow(L.sh, topHeight(1024, { cx: 0.2, cy: -0.1, half: 2.2, zmax: 4 }, all)) };
  B.free(); return res;
}
/* what the rock does to the flat ground: cast shadow (softer the further it falls) and contact occlusion, straight down */
function groundShadow(sh, top) { const [W, H] = sh.cell, L = SUN25, lxy = Math.hypot(L[0], L[1]), rise = L[2] / lxy, dx = L[0] / lxy, dy = L[1] / lxy, a = new Float32Array(W * H), hm = top.H.reduce((p, q) => Math.max(p, q), 0), st = 1 / top.ppu, dirs = [...Array(16).keys()].map(k => [Math.cos((k + 0.4) / 16 * TAU), Math.sin((k + 0.4) / 16 * TAU)]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const gx = (x + 0.5 - sh.ox) / sh.unit, gy = (y + 0.5 - sh.oy) / sh.unit; let worst = 0;
    for (let t = st * 1.5; t * rise < hm; t += Math.max(st, t * 0.02)) { const d = (topAt(top, gx + dx * t, gy + dy * t) - rise * t) / (0.09 * t + 1.5 * st) + 0.25; if (d > worst) { worst = d; if (d >= 1) break; } }
    let s = 0; for (const [cx, cy] of dirs) { let hor = 0; for (const r of [0.03, 0.08, 0.18, 0.4, 0.8]) hor = Math.max(hor, (topAt(top, gx + cx * r, gy + cy * r) - 0.01) / r); s += hor / Math.sqrt(1 + hor * hor) / 16; }
    const under = topAt(top, gx, gy) > 0.05 ? 1 : 0, ed = clamp(Math.min(x, y, W - 1 - x, H - 1 - y) / (W * 0.03), 0, 1); a[y * W + x] = (1 - (1 - 0.66 * Math.min(1, worst)) * (1 - 0.6 * Math.pow(under ? 1 : s, 1.2))) * ed; }
  const b = boxBlur(a, W, H, Math.max(1, W / 512), 2), o = new Uint8ClampedArray(W * H * 4); for (let i = 0; i < W * H; i++) o[i * 4 + 3] = 255 * b[i];
  return { rgba: o, w: W, h: H }; }

/* ---------- sheets and previews ---------- */
const asCv = q => { const c = canvas(q.w, q.h); putCell(c.getContext('2d'), q, 0, 0); return c; };
function groundCard(g, w, h, unit) { const N = 256, c = canvas(N, N), q = c.getContext('2d'), im = q.createImageData(N, N); for (let i = 0; i < N * N; i++) { const x = i % N, y = i / N | 0, v = 44 + 34 * fb2(x / 24, y / 20, 4, 3) + 12 * (hash2(x, y, 5) - 0.5); im.data[i * 4] = v; im.data[i * 4 + 1] = v * 0.97; im.data[i * 4 + 2] = v * 0.95; im.data[i * 4 + 3] = 255; } q.putImageData(im, 0, 0); g.fillStyle = g.createPattern(c, 'repeat'); g.fillRect(0, 0, w, h); }
function compose(g, L, r, X, Y, k, noGlow) { // as the runtime does it: squashed shadow, sprite on its anchor, glow added
  g.drawImage(asCv(r.shadow), X - L.sh.ox / L.sh.unit * L.unit * k, Y - L.sh.oy / L.sh.unit * L.unit * k * T25.S, L.sh.cell[0] / L.sh.unit * L.unit * k, L.sh.cell[1] / L.sh.unit * L.unit * k * T25.S);
  const x = X - L.cell[0] / 2 * k, y = Y - L.ay * k; g.drawImage(asCv(r.body), x, y, L.cell[0] * k, L.cell[1] * k);
  if (!noGlow) { g.globalCompositeOperation = 'lighter'; g.drawImage(asCv(r.glow), x, y, L.cell[0] * k, L.cell[1] * k); g.globalCompositeOperation = 'source-over'; } }
window.bake = async o => {
  if (o.mode === 'cat') return catalogue(o); o.ss = +(o.ss || 2); o.top = +o.top || 0;
  for (const cls of o.only ? o.only.split(',') : ['s', 'l']) {
    const L = R25[cls], N = RECIPE[cls].length, list = o.shape != null ? String(o.shape).split(',').map(Number) : [...Array(N).keys()], cells = {};
    for (const k of list) { const t = performance.now(); cells[k] = await bakeRock25(cls, k, o); console.log(cls, k, JSON.stringify(cells[k].fit), (performance.now() - t) / 1000 | 0, 's'); }
    const k = L.large ? 0.5 : 1, cw = L.cell[0] * 1.2 * k, ch = L.cell[1] * k, cols = Math.min(4, list.length), pv = canvas(cols * cw, Math.ceil(list.length / cols) * ch), g = pv.getContext('2d'); groundCard(g, pv.width, pv.height);
    list.forEach((id, i) => compose(g, L, cells[id], (i % cols + 0.44) * cw, ((i / cols | 0) + L.ay / L.cell[1]) * ch, k)); await saveCanvas('_' + L.name + (o.shape != null ? '-' + o.shape : '') + '.png', pv);
    if (o.shape != null) continue;
    const at = f => list.map(i => cells[i][f]), [w, h] = L.cell;
    await saveCanvas(L.name + '.webp', sheet25(at('body'), L.cols, w, h), 0.9); await saveCanvas(L.name + '-n.webp', sheet25(at('nrm'), L.cols, w, h), 0.86); await saveCanvas(L.name + '-h.webp', sheet25(at('hgt'), L.cols, w / 2, h / 2), 0.9);
    await saveCanvas(L.name + '-g.webp', sheet25(at('glow'), L.cols, w / 2, h / 2), 0.86); await saveCanvas(L.name + '-s.webp', sheet25(at('shadow'), L.cols, L.sh.cell[0], L.sh.cell[1]), 0.86);
    await saveFile(L.name + '.json', { cell: L.cell, cols: L.cols, rows: N / L.cols, unit: L.unit, zScale: R25.Z, cells: list.map(i => ({ ax: w / 2, ay: L.ay, r: 1, top: cells[i].h, glow: cells[i].hot })), shadow: L.sh });
  }
};
