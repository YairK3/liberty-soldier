/* ===================== the convoy's looks (06h-convoy) =====================
   Everything is built from convex prisms (cvBake): a profile pushed along x, y or z, turned to any heading, lit by the view's sun and painted
   once into a canvas per heading. One projection serves both views, as in 06h-drill (its DK.KY, DK.LZ): height goes up the screen.
   The hauler and its cart keep the last few headings only (CVA.max); lamps, fire, tracks and beams are drawn live on top. */
const CVA = { c: new Map(), max: 26, K: 3 };
const cvLift = (o, z) => dkLift(o, z);
const CV_OCH = [178, 126, 42], CV_ST = [70, 76, 82], CV_DK = [42, 45, 49], CV_HU = [92, 100, 98], CV_CON = [118, 116, 110];
const cvBx = (x0, y0, z0, x1, y1, z1, col, o) => ({ ax: 'z', p: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], a: z0, b: z1, col, ...o });
const cvPoly = (n, r, x = 0, y = 0, t = 0) => Array.from({ length: n }, (_, i) => [x + Math.cos(t + i / n * TAU) * r, y + Math.sin(t + i / n * TAU) * r]);
const cvPr = (ax, p, a, b, col, o) => ({ ax, p, a, b, col, ...o });
/* parts -> faces turned to heading `ang`: [points, normal] */
function cvFaces(q, ca, sa) {
  const P = (u, c, v, t) => { let x, y, z; const k = t ? q.tp || 1 : 1, m = q.mid || (q.mid = [q.p.reduce((s, e) => s + e[0], 0) / q.p.length, q.p.reduce((s, e) => s + e[1], 0) / q.p.length]); u = m[0] + (u - m[0]) * k; v = m[1] + (v - m[1]) * k; if (q.ax === 'z') { x = u; y = v; z = c; } else if (q.ax === 'y') { x = u; y = c; z = v; } else { x = c; y = u; z = v; } if (q.yaw) { const c1 = Math.cos(q.yaw), s1 = Math.sin(q.yaw), dx = x - q.o[0], dy = y - q.o[1]; x = q.o[0] + dx * c1 - dy * s1; y = q.o[1] + dx * s1 + dy * c1; } return [x * ca - y * sa, x * sa + y * ca, z]; };
  const A = q.p.map(e => P(e[0], q.a, e[1], 0)), B = q.p.map(e => P(e[0], q.b, e[1], 1)), n = A.length, c = [0, 0, 0], F = []; for (const e of A.concat(B)) for (let i = 0; i < 3; i++) c[i] += e[i] / n / 2;
  const add = pts => { const [a, b] = pts, d = pts[pts.length - 1], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...N) || 1, s = N[0] * (a[0] - c[0]) + N[1] * (a[1] - c[1]) + N[2] * (a[2] - c[2]) < 0 ? -1 / l : 1 / l; N = N.map(e => e * s); F.push([pts, N]); };
  add(A); add(B); for (let i = 0; i < n; i++) { const j = (i + 1) % n; add([A[i], A[j], B[j], B[i]]); }
  return { F, c, P };
}
const cvSee = n => n[1] * DK.LZ + n[2] * DK.KY > 0.015;
function cvPaintPart(g, q, ca, sa) {
  const { F, P } = cvFaces(q, ca, sa); let zlo = 1e9, zhi = -1e9; for (const e of F) for (const v of e[0]) { zlo = Math.min(zlo, v[2]); zhi = Math.max(zhi, v[2]); }
  const path = pts => { g.beginPath(); pts.forEach((v, i) => { const s = dkP(...v); i ? g.lineTo(s[0], s[1]) : g.moveTo(s[0], s[1]); }); g.closePath(); };
  F.filter(e => cvSee(e[1])).sort((a, b) => a[1][2] - b[1][2]).forEach(([pts, n]) => {
    let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9; for (const v of pts) { const s = dkP(...v); y0 = Math.min(y0, s[1]); y1 = Math.max(y1, s[1]); x0 = Math.min(x0, s[0]); x1 = Math.max(x1, s[0]); }
    const flat = n[2] > 0.8, lo = pts.reduce((s, v) => Math.min(s, v[2]), 1e9), dirt = lo < 9 ? 0.55 : 0.74, gr = flat ? g.createLinearGradient(x0, y0, x1, y1) : g.createLinearGradient(0, y0, 0, y1);
    gr.addColorStop(0, dkShade(q.col, n, 1.13)); gr.addColorStop(1, dkShade(q.col, n, flat ? 0.88 : dirt)); path(pts); g.fillStyle = gr; g.fill();
    g.lineWidth = 0.5; g.strokeStyle = q.sm && !flat ? 'rgba(0,0,0,.06)' : 'rgba(0,0,0,.42)'; g.stroke();
    if (!q.sm || flat) { g.strokeStyle = 'rgba(255,248,230,' + (flat ? 0.36 : 0.1) + ')'; g.lineWidth = 0.45; g.beginPath(); pts.forEach((v, i) => { const w = pts[(i + 1) % pts.length], a = dkP(...v), b = dkP(...w); if (a[1] + b[1] < y0 + y1 + 0.1 || a[0] + b[0] < x0 + x1) { g.moveTo(a[0] + 0.3, a[1] + 0.35); g.lineTo(b[0] + 0.3, b[1] + 0.35); } }); g.stroke(); }
  });
  for (const d of q.dec || []) { // flat marks on a face: { q: points in part space, col }
    const pts = d.q.map(v => { const x = v[0], y = v[1]; return [x * ca - y * sa, x * sa + y * ca, v[2]]; }), n = d.n, N = [n[0] * ca - n[1] * sa, n[0] * sa + n[1] * ca, n[2]]; if (!cvSee(N)) continue;
    path(pts); g.fillStyle = d.raw || dkShade(d.col, N, 1); g.fill(); if (d.line) { g.strokeStyle = d.line; g.lineWidth = 0.4; g.stroke(); }
  }
}
function cvBake(key, ang, parts, o = {}) { // -> { im, sh, ... } for this heading (64 of them round the circle)
  const N = o.n || 64, i = ((Math.round(ang / TAU * N) % N) + N) % N, id = key + ':' + i + ':' + G.world.pal.deco; let e = CVA.c.get(id);
  if (e) { CVA.c.delete(id); CVA.c.set(id, e); return e; }
  const a = i / N * TAU, ca = Math.cos(a), sa = Math.sin(a), L = typeof parts === 'function' ? parts() : parts, R = o.r || 100, H = o.h || 60, K = o.K || CVA.K, S = DK.SUN, kx = -S[0] / S[2] * (V25.on ? 1 : 0.8), ky = -S[1] / S[2] * (V25.on ? 1 : 0.8), D = DK.K; DK.K = K;
  const ay = R * DK.KY + H * DK.LZ, im = dkCanvas(R * 2, ay + R * DK.KY + 6, R, ay, g => {
    const q = L.map(e => { const c = cvFaces(e, ca, sa).c; return [(e.l || 0) * 1e4 + c[1] * DK.LZ * 1.0 + c[2] * DK.KY, e]; }).sort((x, y) => x[0] - y[0]); for (const [, e] of q) e.beam ? 0 : cvPaintPart(g, e, ca, sa);
    if (o.beams) dkBeams(g, o.beams, (x, y, z) => dkP(x * ca - y * sa, x * sa + y * ca, z));
    dkGrime(g, { w: R * 2, h: ay + R, ax: R, ay }, mulberry32(77 + i), o.grime || 260);
    if (G.world.pal.deco === 'frost' && o.snow) { const rnd = mulberry32(5); g.save(); g.globalCompositeOperation = 'source-atop'; for (const s of o.snow) for (let j = 0; j < 9; j++) { const x = s[0] + rnd() * (s[2] - s[0]), y = s[1] + rnd() * (s[3] - s[1]), v = dkP(x * ca - y * sa, x * sa + y * ca, s[4]); g.fillStyle = 'rgba(220,232,244,' + (0.3 + rnd() * 0.4) + ')'; g.beginPath(); g.ellipse(v[0], v[1], 2 + rnd() * 4, (1 + rnd() * 2.4) * DK.KY, 0, 0, TAU); g.fill(); } g.restore(); }
  });
  const M = R + H * 1.2, sh = dkCanvas(M * 2, M * 2, M, M, g => { // hull of every part thrown along the sun
    g.fillStyle = g.strokeStyle = '#000'; for (const e of L) { const v = cvFaces(e, ca, sa).F.slice(0, 2).flatMap(f => f[0]).map(p => [p[0] + p[2] * kx, p[1] + p[2] * ky]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = l => { const r = []; for (const p of l) { while (r.length > 1 && (r[r.length - 1][0] - r[r.length - 2][0]) * (p[1] - r[r.length - 2][1]) - (r[r.length - 1][1] - r[r.length - 2][1]) * (p[0] - r[r.length - 2][0]) <= 0) r.pop(); r.push(p); } r.pop(); return r; }; dkQuad(g, half(v).concat(half(v.reverse()))); g.fill(); }
    for (const b of o.beams || []) { g.lineWidth = b[6] * 0.8; const f = (x, y, z) => [x * ca - y * sa + z * kx, x * sa + y * ca + z * ky], p = f(b[0], b[1], b[2]), q = f(b[3], b[4], b[5]); g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); }
  });
  DK.K = D; e = { im, sh, ca, sa }; CVA.c.set(id, e); if (CVA.c.size > CVA.max) CVA.c.delete(CVA.c.keys().next().value);
  return e;
}
/* ---------- models ---------- */
const cvDot = (y, n, x, z, r, col) => ({ q: cvPoly(12, r, x, z).map(v => [v[0], y, v[1]]), n: [0, n, 0], col });
const cvHaz = (x, y0, y1, z0, z1, n) => { const r = []; for (let y = y0; y < y1 - 3; y += 9) r.push({ q: [[x, y, z0], [x, y + 4.5, z0], [x, Math.min(y1, y + 8), z1], [x, y + 3.5, z1]], n: [n, 0, 0], col: [214, 164, 38] }); return r; };
function cvHaulerParts(broken) {
  const L = [cvBx(-76, -20, 7, 72, 20, 20, CV_DK, { l: 0 })], trk = (x0, x1) => { for (const s of [-1, 1]) {
    const y0 = s > 0 ? 20 : -35, y1 = y0 + 15, out = s > 0 ? y1 + 0.05 : y0 - 0.05, dec = []; for (let x = x0 + 9; x < x1 - 4; x += 11) dec.push(cvDot(out, s, x, 7, 4.6, [96, 100, 102]), cvDot(out, s, x, 7, 1.8, [40, 42, 44]));
    L.push(cvPr('y', [[x0 + 5, 0], [x1 - 5, 0], [x1, 5], [x1 - 1, 13], [x1 - 6, 17], [x0 + 6, 17], [x0 + 1, 13], [x0, 5]], y0, y1, [48, 49, 51], { dec }));
    L.push(cvBx(x0 + 2, y0 - (s < 0 ? 1.5 : 0), 18, x1 - 1, y1 + (s > 0 ? 1.5 : 0), 21, CV_OCH, { l: 1 })); // mudguard
  } }; trk(-74, -10); trk(14, 72);
  L.push(cvPr('y', [[76, 1], [81, 3], [84, 17], [78, 17]], -38, 38, [104, 104, 104], { l: 1, dec: cvHaz(82.6, -37, 37, 5, 13, 1) })); // blade
  const cab = cvPr('y', [[40, 20], [72, 20], [74, 31], [65, 48], [40, 48]], -18, 18, CV_OCH, { l: 1 }); cab.dec = [
    { q: [[73.6, -15, 32.4], [73.6, 15, 32.4], [66, 15, 46.4], [66, -15, 46.4]], n: [0.88, 0, 0.47], raw: 'rgb(26,44,54)', line: 'rgba(220,240,250,.4)' }, { q: [[73.2, -14, 33.2], [73.2, -4, 33.2], [68, -9, 42.6], [68, -14, 42.6]], n: [0.88, 0, 0.47], raw: 'rgba(170,214,232,.35)' },
    ...[-1, 1].flatMap(s => [{ q: [[69, s * 18.1, 32], [47, s * 18.1, 32], [47, s * 18.1, 45], [63.6, s * 18.1, 45]], n: [0, s, 0], raw: 'rgb(24,38,46)', line: 'rgba(220,240,250,.3)' }, { q: [[45, s * 18.1, 21], [44.2, s * 18.1, 21], [44.2, s * 18.1, 47], [45, s * 18.1, 47]], n: [0, s, 0], raw: 'rgba(0,0,0,.4)' }, { q: [[74.2, s * 13 - 3.5, 24], [74.2, s * 13 + 3.5, 24], [74.2, s * 13 + 3.5, 28.6], [74.2, s * 13 - 3.5, 28.6]], n: [1, 0, 0], raw: '#fff2cc' }]) ]; L.push(cab);
  L.push(cvBx(43, -14, 48, 62, 14, 50.5, CV_DK, { l: 2 }));
  const eng = cvBx(22, -19, 20, 39, 19, 40, CV_HU, { l: 1 }); eng.dec = [-1, 1].flatMap(s => [0, 1, 2, 3, 4].map(i => ({ q: [[24, s * 19.1, 24 + i * 3], [37, s * 19.1, 24 + i * 3], [37, s * 19.1, 25.4 + i * 3], [24, s * 19.1, 25.4 + i * 3]], n: [0, s, 0], raw: 'rgba(6,8,10,.75)' }))); L.push(eng);
  for (const s of [-1, 1]) L.push(cvPr('z', cvPoly(8, 2.8, 30, s * 13), 40, 56, [66, 60, 56], { l: 2, sm: 1 }));
  // the reactor, lying in its cradle
  L.push(cvPr('x', cvPoly(18, 15.5, 0, 38), -54, 14, [134, 142, 148], { l: 1, sm: 1 })); L.push(cvPr('x', cvPoly(18, 17, 0, 38), 11, 15.5, CV_DK, { l: 1, sm: 1 }), cvPr('x', cvPoly(18, 17, 0, 38), -56, -51.5, CV_DK, { l: 1, sm: 1 }));
  for (const x of [-40, -22, -4]) L.push(cvPr('x', cvPoly(18, 16.4, 0, 38), x - 2.2, x + 2.2, [54, 170, 196], { l: 1, sm: 1 }));
  for (const x of [-50, -13, 9]) for (const s of [-1, 1]) L.push(cvPr('x', [[s * 23, 20], [s * 12, 20], [s * 15, 32], [s * 20, 32]], x - 2.5, x + 2.5, CV_OCH, { l: 1 }));
  const box = cvBx(-75, -19, 20, -60, 19, 33, CV_HU, { l: 1 }); box.dec = cvHaz(-75.1, -18, 18, 22, 28, -1); L.push(box, cvBx(-73, -16, 33, -63, -2, 36, CV_ST, { l: 2 }), cvPr('z', cvPoly(6, 1.3, -67, 12), 33, 62, CV_ST, { l: 2, sm: 1 }), cvBx(-82, -4, 8, -75, 4, 13, CV_DK, { l: 0 }));
  if (broken) L.push();
  return L;
}
const cvCartParts = () => [cvBx(36, -3, 4, 72, 3, 8, CV_DK, { l: 0 }), cvPr('z', cvPoly(8, 47, 0, 0, 0.39), 3, 8, CV_ST, { l: 0 }), ...[-1, 1].flatMap(s => [-17, 13].map(x => cvPr('y', cvPoly(14, 11, x, 11), s > 0 ? 44 : -54, s > 0 ? 54 : -44, [44, 45, 47], { l: s, dec: [cvDot(s * 54.1, s, x, 11, 6, [150, 112, 44]), cvDot(s * 54.1, s, x, 11, 2, [40, 42, 44])] }))), ...[-1, 1].map(s => cvBx(-30, s > 0 ? 42 : -55, 22, 26, s > 0 ? 55 : -42, 24.5, CV_OCH, { l: s + 1 })), cvBx(-46, -20, 6, -41, 20, 13, CV_OCH, { l: 1, dec: cvHaz(-46.1, -19, 19, 7, 12, -1) })];
function cvBlockParts(mach) {
  const L = [], r = mulberry32(41), C = mach ? [CV_CON, [98, 92, 84], [84, 70, 54]] : [[92, 60, 42], [74, 52, 44], [120, 84, 46]];
  for (let i = 0; i < 11; i++) { const y = -56 + i * 11.2, x = (r() - 0.5) * 20, s = 10 + r() * 8, h = 13 + r() * 13; L.push({ ...(mach ? cvBx(x - s, y - 8, 0, x + s, y + 7, h, C[i % 3]) : cvPr('z', cvPoly(7, 11 + r() * 5, x, y), 0, h + 10, C[i % 3], { tp: 0.45 })), yaw: (r() - 0.5) * 1.3, o: [x, y], l: 0 }); }
  for (let i = 0; i < 5; i++) { const y = -40 + i * 20, x = (r() - 0.5) * 8, s = 8 + r() * 5; L.push({ ...(mach ? cvBx(x - s, y - 7, 20, x + s, y + 7, 33 + r() * 8, C[(i + 1) % 3]) : cvPr('z', cvPoly(6, 11, x, y), 18, 44, C[(i + 1) % 3], { tp: 0.3 })), yaw: (r() - 0.5) * 1.6, o: [x, y], l: 1 }); }
  return L;
}
const cvBlockBeams = mach => { const r = mulberry32(12), B = []; for (let i = 0; i < 7; i++) { const y = -52 + i * 17, a = (r() - 0.5) * 2, z = 36 + r() * 18, c = mach ? (i % 3 ? [112, 104, 96] : [150, 84, 46]) : [126, 92, 50]; B.push([-14 + r() * 8, y, 4, 12 + r() * 8, y + a * 14, z, mach ? 2.6 : 3.4, c]); if (i % 3 === 0) B.push([12, y, 3, -14, y + a * 10, z * 0.9, 2.6, c]); } return B; };
const CV_GOLD = [176, 134, 58], CV_TI = [54, 50, 54];
const cvPylonParts = () => [cvPr('z', cvPoly(8, 16, 0, 0, 0.39), 0, 8, CV_TI, { l: 0 }), cvPr('z', cvPoly(8, 11, 0, 0, 0.39), 8, 66, CV_TI, { l: 1, tp: 0.7 }), ...[18, 34, 50].map(z => cvPr('z', cvPoly(8, 11.6 - z * 0.05, 0, 0, 0.39), z, z + 4, CV_GOLD, { l: 2 + z / 100 })), cvPr('z', cvPoly(8, 11, 0, 0, 0.39), 66, 72, CV_GOLD, { l: 3, tp: 0.6 })];
const cvConParts = () => [cvBx(-10, -12, 0, 10, 12, 4, CV_TI, { l: 0 }), cvPr('y', [[-6, 4], [7, 4], [9, 20], [-1, 29], [-6, 29]], -9, 9, CV_TI, { l: 1, dec: [{ q: [[8.6, -7, 20.8], [8.6, 7, 20.8], [0, 7, 28.6], [0, -7, 28.6]], n: [0.66, 0, 0.75], raw: '#3a1a14', line: 'rgba(230,180,90,.8)' }] }), cvPr('z', cvPoly(6, 1.4, -4, -7), 29, 46, CV_GOLD, { l: 2, sm: 1 })];
const cvWreckParts = () => [cvBx(-34, -13, 4, 14, 13, 12, [78, 60, 48], { l: 0 }), cvPr('y', [[14, 4], [34, 4], [35, 14], [28, 26], [14, 26]], -13, 13, [112, 76, 48], { l: 1, dec: [{ q: [[34.5, -10, 15], [34.5, 10, 15], [28.6, 10, 25], [28.6, -10, 25]], n: [0.85, 0, 0.5], raw: '#0c0d0e' }, { q: [[30, 13.1, 14], [18, 13.1, 14], [18, 13.1, 24], [27, 13.1, 24]], n: [0, 1, 0], raw: '#0c0d0e' }] }), ...[-26, 24].flatMap(x => [-1, 1].map(s => cvPr('y', cvPoly(12, 7.5, x, 7), s > 0 ? 12 : -17, s > 0 ? 17 : -12, [38, 38, 40], { l: s, dec: [cvDot(s * 17.1, s, x, 7, 3.4, [104, 80, 60])] }))), cvBx(-32, -12, 12, 12, -10, 20, [96, 70, 52], { l: 1 }), cvBx(-28, -8, 12, -14, 4, 22, [92, 88, 74], { l: 1, yaw: 0.3, o: [-21, -2] })];
const cvWheelParts = () => [cvPr('z', cvPoly(16, 11), 0, 6, [196, 150, 52], { l: 0 }), cvPr('z', cvPoly(12, 6), 6, 9, [92, 96, 100], { l: 1 })];
const cvMineParts = () => [cvPr('z', cvPoly(12, 9), 0, 4, [70, 62, 48], { l: 0 }), cvPr('z', cvPoly(10, 5), 4, 6.5, [150, 52, 36], { l: 1 })];
const cvTowerParts = () => [cvPr('z', cvPoly(12, 40), 0, 12, CV_CON, { l: 0 }), cvPr('z', cvPoly(12, 31), 12, 22, [96, 96, 94], { l: 1 }), cvPr('z', cvPoly(16, 21), 22, 92, [196, 194, 184], { l: 2, tp: 0.8, sm: 1 }), cvPr('z', cvPoly(16, 17.4), 92, 118, [172, 62, 44], { l: 3, tp: 0.92, sm: 1 }), cvPr('z', cvPoly(16, 15.6), 118, 150, [196, 194, 184], { l: 4, tp: 0.88, sm: 1 }), cvPr('z', cvPoly(12, 21), 150, 155, CV_DK, { l: 5 }), cvPr('z', cvPoly(10, 11), 155, 173, [86, 112, 124], { l: 6 }), cvPr('z', cvPoly(12, 15), 173, 177, CV_DK, { l: 7 }), cvPr('z', cvPoly(12, 14), 177, 192, [172, 62, 44], { l: 8, tp: 0.12, sm: 1 })];
const cvBayParts = s => () => [cvBx(-58, -8, 0, 58, 8, 15, CV_CON, { l: 0, dec: Array.from({ length: 12 }, (_, i) => [1, -1].map(v => ({ q: [[-56 + i * 9.6, v * 8.1, 9], [-51.4 + i * 9.6, v * 8.1, 9], [-48 + i * 9.6, v * 8.1, 14], [-52.6 + i * 9.6, v * 8.1, 14]], n: [0, v, 0], col: [206, 158, 40] }))).flat() }), ...[-48, 0, 48].map(x => cvPr('z', cvPoly(8, 5, x, 0), 15, 46, CV_ST, { l: 1, tp: 0.7 })), ...[-48, 0, 48].map(x => cvBx(x - 5, -s * 13 - 4, 44, x + 5, -s * 13 + 14 * (s > 0 ? 1 : -1) * 0 + 6, 49, CV_OCH, { l: 2 }))];

/* ---------- putting them down ---------- */
function cvStand(e, o) { ctx.save(); v25Up(ctx, o.x, o.y, groundZ(o.x, o.y)); dkPut(e.im); return e; } // the caller restores
function cvShadow(e, o, a = 0.34) { ctx.save(); ctx.translate(o.x, o.y + v25Lift(groundZ(o.x, o.y))); ctx.globalAlpha = a; dkPut(e.sh); ctx.restore(); }
const cvPt = (e, x, y, z) => dkP(x * e.ca - y * e.sa, x * e.sa + y * e.ca, z);
const cvHaulerArt = C => cvBake('hauler', C.ang, cvHaulerParts, { r: 96, h: 66, snow: [[-74, -19, -60, 19, 33], [42, -14, 62, 14, 50], [-74, 20, -10, 35, 21], [-74, -35, -10, -20, 21]], beams: [[-52, 21, 21, 12, 21, 21, 1.6, [150, 156, 160]], [-52, -21, 21, 12, -21, 21, 1.6, [150, 156, 160]], [15, 8, 46, 24, 8, 34, 3, [120, 126, 130]], [15, -8, 46, 24, -8, 34, 3, [120, 126, 130]]], grime: 700 });
const cvCartArt = e => cvBake('cart', e.cang, cvCartParts, { r: 78, h: 28 });
const cvBlockArt = (q, m) => cvBake('block' + m, q.ang, () => cvBlockParts(m), { r: 76, h: 60, beams: cvBlockBeams(m), grime: 420, K: 4 });
const cvTowerArt = () => cvBake('tower', 0, cvTowerParts, { r: 60, h: 196, K: 4, grime: 900, snow: [[-34, -34, 34, 34, 12]] });
const cvBayArt = (D, s) => cvBake('bay' + s, D.ang, cvBayParts(s), { r: 70, h: 52, snow: [[-56, -8, 56, 8, 15]] });

function cvDraw(w, vis) {
  const C = w.convoy, D = C.dock, mach = G.faction === MACH_ID; dkBake(w.pal); // sets the sun and the scale up
  cvRoad(C, vis);
  if (vis(D.x, D.y, 420)) {
    const T = cvTowerArt(); if (vis(D.T.x, D.T.y, 260)) { cvShadow(T, D.T); v25Put(cvDrawTower, D.T); }
    for (const s of [-1, 1]) { const b = D['b' + s] || (D['b' + s] = Object.assign(cvSide(D, 0, s * 78), { s })); cvShadow(cvBayArt(D, s), b); v25Put(cvDrawBay, b); }
  }
  for (const q of C.stops) {
    if (q.k === 'block' && !q.done && C.T) { const b = cvBlockAt(C, q); if (vis(b.x, b.y, 120)) { b.q = q; cvShadow(cvBlockArt(b, mach), b); v25Put(cvDrawBlock, b); } }
    if (q.k === 'gate' && vis(q.x, q.y, 260)) { q.py.forEach((c, i) => { c.i = i; c.q = q; cvShadow(cvBake('pyl', 0, cvPylonParts, { r: 26, h: 76, K: 4 }), c); v25Put(cvDrawPylon, c); }); q.con.q = q; v25Put(cvDrawCon, q.con); }
    if (q.stash && vis(q.stash.x, q.stash.y, 90)) { const s = q.tr || (q.tr = { x: q.stash.x + 26, y: q.stash.y - 30, ang: 0.5 }); cvShadow(cvBake('truck', s.ang, cvWreckParts, { r: 48, h: 30, K: 4 }), s); v25Put(cvDrawTruck, s); if (!q.here && !q.done || q.part && !q.part.carried) v25Put(cvDrawWheel, q.part || q.stash); }
    if (q.mines && !q.sprung && vis(q.x, q.y, 90)) for (const m of q.mines) { m.off = q.sweep; cvShadow(cvBake('mine', 0, cvMineParts, { r: 12, h: 8, K: 4 }), m, 0.4); v25Put(cvDrawMine, m); }
  }
  if (C.st === 'roll' || C.st === 'idle' || C.st === 'dock' || C.st === 'done') if (vis(C.x, C.y, 160)) { cvShadow(cvHaulerArt(C), C, 0.4); v25Put(cvDrawHauler, C); }
  const e = C.cart; if (e && e.hp > 0 && vis(e.x, e.y, 90)) { cvShadow(cvCartArt(e), e, 0.36); cvStand(cvCartArt(e), e); ctx.restore(); }
  if (C.pulse) cvRing(D.T, C.pulse.r, 1 - C.pulse.r / CONVOY.DOCKR);
}
function cvRoad(C, vis) { // two worn ruts, darker where the hauler has been; short pieces, only what is on screen
  ctx.save(); ctx.lineCap = 'butt'; const a = {}, b = {}, step = 64;
  for (let s = 0; s < C.L; s += step) {
    cvAt(C, s, a); if (!vis(a.x, a.y, 120)) continue; cvAt(C, Math.min(C.L, s + step), b); const la = v25Lift(groundZ(a.x, a.y)), lb = v25Lift(groundZ(b.x, b.y)), been = s + step < C.s - 60;
    for (const v of [-27, 27]) for (const [wd, col] of been ? [[17, 'rgba(16,14,13,.24)'], [11, 'rgba(12,10,9,.26)']] : [[16, 'rgba(24,20,17,.17)'], [8, 'rgba(18,15,13,.12)']]) { ctx.strokeStyle = col; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(a.x - Math.sin(a.ang) * v, a.y + Math.cos(a.ang) * v + la); ctx.lineTo(b.x - Math.sin(b.ang) * v, b.y + Math.cos(b.ang) * v + lb); ctx.stroke(); }
  }
  for (const q of C.stops) if (q.k === 'leak' && q.here) { // the fuel trail
    ctx.lineCap = 'round'; const end = q.done ? q.cut || q.fire : C.s - CONVOY.CART; for (let s = Math.max(q.fire, 0); s < end; s += 24) { cvAt(C, s, a); cvAt(C, Math.min(end, s + 24), b); if (!vis(a.x, a.y, 60)) continue; const la = v25Lift(groundZ(a.x, a.y)), gap = q.cut != null && Math.abs(s - q.cut) < 26; if (gap) continue; ctx.strokeStyle = 'rgba(14,10,8,.6)'; ctx.lineWidth = 15; ctx.beginPath(); ctx.moveTo(a.x, a.y + la); ctx.lineTo(b.x, b.y + la); ctx.stroke(); ctx.strokeStyle = 'rgba(150,110,170,.22)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(a.x - 1, a.y - 2 + la); ctx.lineTo(b.x - 1, b.y - 2 + la); ctx.stroke(); }
  }
  ctx.restore();
  for (let s = 190; s < C.L - 60; s += 170) { const i = s / 170 & 1 ? 1 : -1, P = (C.lamps || (C.lamps = {}))[s] || (C.lamps[s] = Object.assign(cvSide(cvAt(C, s, {}), 0, i * 62), { s })); if (vis(P.x, P.y, 60)) v25Put(cvDrawLamp, P); }
}
function cvDrawLamp(P) { // road stakes: amber ahead, green once the hauler is past
  ctx.save(); v25Up(ctx, P.x, P.y, groundZ(P.x, P.y)); const C = G.world.convoy, h = dkP(0, 0, 26)[1], past = P.s < C.s; ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); ctx.ellipse(4, 1.4, 7, 2.4, 0.3, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2c2f33'; ctx.fillRect(-1.6, h, 3.2, -h); ctx.fillStyle = 'rgba(220,226,232,.5)'; ctx.fillRect(-1.6, h, 0.9, -h); ctx.fillStyle = '#c79a28'; ctx.fillRect(-1.6, h * 0.62, 3.2, 3); ctx.fillStyle = '#3a3e42'; ctx.fillRect(-3, h - 3, 6, 4);
  const on = C.st === 'idle' ? 0.4 : 0.6 + 0.4 * Math.sin(G.t * 3 - P.s / 60), c = C.st === 'done' ? '150,226,255' : past ? '110,255,150' : '255,178,60'; ctx.fillStyle = 'rgb(' + c + ')'; ctx.fillRect(-2, h - 2.2, 4, 2.4); dkLamp(0, h - 1, 13, c, on * 0.9); ctx.restore();
}
function cvDrawHauler(C) {
  const e = cvHaulerArt(C), t = G.t, go = C.v > 1, burn = C.burn > 0; ctx.save(); v25Up(ctx, C.x, C.y, groundZ(C.x, C.y)); if (C.st === 'roll' && !burn) ctx.translate(0, Math.sin(t * 34) * 0.25 + (go ? Math.sin(C.roll * 0.3) * 0.5 : 0));
  if (V25.on && !G.player.dead) { const p = G.player, dy = C.y - p.y; C.fa = lerp(C.fa || 1, dy > 26 && dy < 90 && Math.abs(p.x - C.x) < 60 + 30 * Math.abs(e.ca) ? 0.62 : 1, 0.1); ctx.globalAlpha = C.fa; }
  dkPut(e.im); ctx.globalAlpha = 1;
  // tread links running along the sides that show
  for (const s of [-1, 1]) if (s * e.ca > 0.05) for (const [x0, x1] of [[-72, -12], [16, 70]]) { const a = cvPt(e, x0, s * 35, 1), b = cvPt(e, x1, s * 35, 1); ctx.strokeStyle = 'rgba(150,154,156,.6)'; ctx.lineWidth = 2.2; ctx.setLineDash([2, 3]); ctx.lineDashOffset = (e.ca > 0 ? 1 : 1) * (C.roll % 5); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.setLineDash([]); }
  const g = C.st === 'done' ? 0.5 : 0.55 + 0.25 * Math.sin(t * 2.4) + (C.st === 'dock' ? C.dockT * 0.12 : 0); if (!burn) for (const x of [-40, -22, -4]) { const p = cvPt(e, x, 0, 50); dkLamp(p[0], p[1] + 6 * DK.LZ, 21, '70,214,255', g); }
  if (e.ca * 0 + e.sa * DK.LZ > -0.5 || true) for (const s of [-1, 1]) { const p = cvPt(e, 75, s * 13, 26); if (e.sa > -0.35) dkLamp(p[0], p[1], C.st === 'idle' ? 9 : 17, '255,238,196', C.st === 'idle' ? 0.35 : 0.9); }
  const m = cvPt(e, -67, 12, 63), bad = burn || C.why && C.st === 'roll', on = Math.sin(t * (bad ? 10 : 4)) > 0; ctx.fillStyle = on ? '#ffe0b0' : '#5a3010'; ctx.beginPath(); ctx.arc(m[0], m[1], 2, 0, TAU); ctx.fill(); if (on && C.st !== 'idle') dkLamp(m[0], m[1], bad ? 24 : 15, bad ? '255,60,36' : '255,170,60', 1);
  const br = C.stops.find(q => q.k === 'part' && q.here && !q.done); if (br && Math.sin(t * 6) > -0.3) { const p = cvPt(e, 44, e.ca >= 0 ? 36 : -36, 6); dkLamp(p[0], p[1], 20, '255,120,40', 0.7); }
  if (burn) for (let i = 0; i < 16; i++) { const f = (t * 1.6 + i * 0.37) % 1, p = cvPt(e, -62 + i * 8, Math.sin(i * 5) * 15, 26 + f * 34); dkLamp(p[0], p[1], 27 * (1 - f * 0.6), f < 0.35 ? '255,220,130' : '255,110,36', 0.85 * (1 - f)); }
  if (C.flash > 0) dkLamp(0, -20, 70, '255,130,70', Math.min(0.5, C.flash * 3)); ctx.restore();
}
function cvDrawBlock(b) { cvStand(cvBlockArt(b, G.faction === MACH_ID), b); if (b.q.armed) { const p = dkP(0, 0, 26); dkLamp(p[0], p[1], 34, '255,60,30', Math.sin(G.t * 24) > 0 ? 1 : 0.3); } if (b.q.hp < 420) dkLamp(0, -10, 40, '255,120,40', 0.35); ctx.restore(); }
function cvDrawPylon(c) {
  const q = c.q, dead = q.pyhp && q.pyhp[c.i] <= 0; cvStand(cvBake('pyl', 0, cvPylonParts, { r: 26, h: 76, K: 4 }), c); if (dead) { dkLamp(0, -14, 26, '255,110,40', 0.5 + 0.2 * Math.sin(G.t * 9)); }
  const p = dkP(0, 0, 74), col = q.done ? '110,255,150' : '255,70,44'; dkLamp(p[0], p[1], 18, col, 0.9); if (q.pyhp && q.pyhp[c.i] > 0 && q.pyhp[c.i] < 320) dkLamp(0, dkP(0, 0, 30)[1], 24, '255,150,60', 0.5 * Math.random()); ctx.restore();
}
function cvDrawCon(c) { cvShadow(cvBake('con', 0.9, cvConParts, { r: 20, h: 48, K: 4 }), c); const e = cvStand(cvBake('con', 0.9, cvConParts, { r: 20, h: 48, K: 4 }), c), p = cvPt(e, 4, 0, 25), t = cvPt(e, -4, -7, 47); dkLamp(p[0], p[1], 15, c.q.done ? '110,255,150' : '255,150,60', 0.8); if (Math.sin(G.t * 5) > 0) dkLamp(t[0], t[1], 11, c.q.done ? '110,255,150' : '255,70,44', 1); ctx.restore(); }
function cvDrawTruck(s) { cvStand(cvBake('truck', s.ang, cvWreckParts, { r: 48, h: 30, K: 4 }), s); ctx.restore(); }
function cvDrawWheel(o) { const e = cvBake('wheel', 0, cvWheelParts, { r: 16, h: 12, K: 4 }); cvShadow(e, o, 0.4); cvStand(e, o); if (o.carried === false) dkLamp(0, -6, 34, '255,210,80', 0.45 + 0.3 * Math.sin(G.t * 5)); ctx.restore(); }
function cvDrawMine(m) { cvStand(cvBake('mine', 0, cvMineParts, { r: 12, h: 8, K: 4 }), m); if (!m.off && Math.sin(G.t * 6 + m.x) > 0.2) dkLamp(0, dkP(0, 0, 6)[1], 12, '255,60,36', 1); ctx.restore(); }
function cvDrawBay(b) { const C = G.world.convoy, D = C.dock, e = cvStand(cvBayArt(D, b.s), b), on = C.st === 'dock' ? C.dockT : C.st === 'done' ? 99 : 0; [-48, 0, 48].forEach((x, i) => { const p = cvPt(e, x, -b.s * 13, 45), k = (i * 2 + (b.s > 0 ? 1 : 0)) * 0.6 + 0.7, lit = on >= k; dkLamp(p[0], p[1], lit ? 24 : 9, lit ? '150,230,255' : '255,150,60', lit ? 1 : 0.4 + 0.3 * Math.sin(G.t * 2 + i)); }); ctx.restore(); }
function cvDrawTower(T) {
  const C = G.world.convoy, p = G.player, dy = T.y - p.y, fa = T.fa = lerp(T.fa || 1, !p.dead && dy > 14 && dy < 190 * DK.LZ / DK.KY && Math.abs(p.x - T.x) < 40 ? 0.42 : 1, 0.1); ctx.save(); v25Up(ctx, T.x, T.y, groundZ(T.x, T.y)); ctx.globalAlpha = fa; dkPut(cvTowerArt().im); ctx.globalAlpha = 1;
  const l = dkP(0, 0, 164), on = C.st === 'done' ? 1 : C.st === 'dock' ? clamp((C.dockT - 3.8) / 1.4, 0, 1) * (0.6 + 0.4 * Math.random()) : 0; for (let i = 0; i < 6; i++) { const w = dkP(0, 20, 34 + i * 17), lit = C.st === 'done' || C.st === 'dock' && C.dockT > 0.7 + i * 0.6; ctx.fillStyle = lit ? '#d8f6ff' : '#15191c'; ctx.fillRect(-2.4, w[1] - 3, 4.8, 6 * DK.LZ + 2); if (lit) dkLamp(0, w[1], 13, '150,230,255', 0.8); }
  if (on) { ctx.fillStyle = 'rgba(236,252,255,' + on + ')'; ctx.fillRect(-9, l[1] - 7 * DK.LZ, 18, 14 * DK.LZ); dkLamp(l[0], l[1], 46 + 6 * Math.sin(G.t * 9), '190,240,255', on); } else dkLamp(l[0], l[1], 14, '255,90,50', 0.4 + 0.4 * Math.sin(G.t * 2.2)); ctx.restore();
}
function cvRing(T, r, k) { ctx.save(); ctx.translate(T.x, T.y + v25Lift(groundZ(T.x, T.y))); ctx.globalCompositeOperation = 'lighter'; for (const [w, a, c] of [[110, 0.07, '60,150,220'], [74, 0.08, '80,180,240'], [44, 0.11, '110,205,255'], [20, 0.18, '150,226,255'], [5, 0.75, '235,252,255']]) { ctx.strokeStyle = 'rgba(' + c + ',' + a * clamp(k * 1.6, 0, 1) + ')'; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(0, 0, Math.max(1, r - w / 3), 0, TAU); ctx.stroke(); } ctx.restore(); }

/* over the units: the gate's beams, the wheel on his back, the light going up and sweeping round */
function cvAir(w, vis) {
  const C = w.convoy, p = G.player, t = G.t; if (!C.T) return;
  for (const q of C.stops) {
    if (q.k === 'gate' && q.open < 1 && vis(q.x, q.y, 200)) { const [a, b] = q.py, k = 1 - q.open; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; for (const z of [14, 28, 42, 56]) { const ya = a.y + cvLift(a, z), yb = b.y + cvLift(b, z), j = Math.sin(t * 30 + z) * 0.8; for (const [wd, c] of [[8, 'rgba(255,50,24,.2)'], [3.4, 'rgba(255,96,50,.6)'], [1.2, 'rgba(255,226,200,.95)']]) { ctx.globalAlpha = k * (q.open ? Math.random() : 1); ctx.strokeStyle = c; ctx.lineWidth = wd; ctx.beginPath(); ctx.moveTo(a.x, ya); ctx.lineTo((a.x + b.x) / 2, (ya + yb) / 2 + j); ctx.lineTo(b.x, yb); ctx.stroke(); } } ctx.restore(); }
    if (q.part && q.part.carried && !p.dead) { const e = cvBake('wheel', 0, cvWheelParts, { r: 16, h: 12, K: 4 }); ctx.save(); v25Up(ctx, p.x - Math.cos(p.ang) * 7, p.y - Math.sin(p.ang) * 7, groundZ(p.x, p.y) + (V25.on ? 30 : 0)); ctx.scale(0.8, 0.8); dkPut(e.im); ctx.restore(); }
  }
  const T = C.dock.T; if (C.st !== 'done' || !vis(T.x, T.y, 1400)) return; const y = T.y + cvLift(T, 164), P = C.pulse, k = P ? 1 - P.r / CONVOY.DOCKR : 0; ctx.save(); ctx.globalCompositeOperation = 'lighter';
  if (k > 0) for (const [r, c, a] of [[70, '90,190,255', 0.5], [30, '170,232,255', 0.8], [11, '245,254,255', 1]]) { const g = ctx.createLinearGradient(T.x - r, 0, T.x + r, 0); g.addColorStop(0, 'rgba(' + c + ',0)'); g.addColorStop(0.5, 'rgba(' + c + ',' + a * Math.min(1, k * 1.8) + ')'); g.addColorStop(1, 'rgba(' + c + ',0)'); ctx.fillStyle = g; ctx.fillRect(T.x - r, y - 1500, r * 2, 1500); }
  for (const o of [0, Math.PI]) { const a = t * 0.55 + o, L = 620, h = 0.09, sx = Math.cos(a), g = ctx.createRadialGradient(T.x, y, 6, T.x, y, L); g.addColorStop(0, 'rgba(190,238,255,.42)'); g.addColorStop(0.35, 'rgba(150,220,255,.13)'); g.addColorStop(1, 'rgba(120,200,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(T.x, y); ctx.lineTo(T.x + Math.cos(a - h) * L, y + Math.sin(a - h) * L); ctx.lineTo(T.x + Math.cos(a + h) * L, y + Math.sin(a + h) * L); ctx.closePath(); ctx.fill(); }
  ctx.restore();
}
function cvSmoke(C, dt) {
  const hi = fxOn() ? 1 : 0.5, z = cvSide(C, 30, 0), put = (x, y, h, r, col, up) => { const q = part(x + rand(-3, 3), y + cvLift({ x, y }, h), G.wind.x * 0.4 + rand(-6, 6), -rand(up, up * 1.7), rand(1.2, 2.2), r, col, 0.98, 14); q.kind = 3; };
  if (Math.random() < dt * (C.v > 1 ? 10 : 3) * hi) put(z.x, z.y, 56, rand(4, 7), 'rgba(34,33,36,.4)', 20);
  if (C.v > 3 && Math.random() < dt * 14 * hi) { const s = cvSide(C, rand(-72, -40), Math.random() < 0.5 ? 30 : -30); put(s.x, s.y, 2, rand(6, 10), 'rgba(120,112,100,.2)', 5); }
  if (C.burn > 0 && Math.random() < dt * 34 * hi) { const v = rand(-66, 40), o = cvSide(C, v, rand(-16, 16)), q = part(o.x, o.y + cvLift(o, 34), rand(-8, 8), -rand(30, 62), rand(0.45, 0.8), rand(8, 14), '#ff8a3a', 0.97, 8); q.kind = 2; }
  if (C.burn > 0 && Math.random() < dt * 20 * hi) put(C.x + Math.cos(C.ang) * rand(-60, 60), C.y + Math.sin(C.ang) * rand(-60, 60), 56, rand(7, 12), 'rgba(26,24,26,.42)', 40); else if (C.hp < C.max * 0.5 && Math.random() < dt * 9 * hi) put(C.x + rand(-40, 40), C.y, 40, rand(6, 11), 'rgba(40,38,40,.5)', 24);
}
function cvLights(w, L, E) {
  const C = w.convoy, t = G.t; if (!C.T) return; const ca = Math.cos(C.ang), sa = Math.sin(C.ang), at = (x, z) => [C.x + ca * x, C.y + sa * x + cvLift(C, z)];
  if (inView(C.x, C.y, 500)) {
    if (C.burn > 0) { L(C.x, C.y, 330, '255,120,50', 0.7 + 0.2 * Math.random()); E(C.x, C.y + cvLift(C, 40), 60, '255,110,40', 0.6); } else { L(C.x - ca * 22, C.y - sa * 22, 170, '80,206,255', 0.34 + 0.08 * Math.sin(t * 2.4)); const g = at(-22, 46); E(g[0], g[1], 22, '80,214,255', 0.42); }
    if (C.st !== 'idle') { L(C.x + ca * 190, C.y + sa * 190, 190, '255,232,190', 0.42); L(C.x + ca * 120, C.y + sa * 120, 130, '255,232,190', 0.4); L(C.x, C.y, 180, '255,206,150', 0.22); } else L(C.x, C.y, 210, '190,205,230', 0.35);
  }
  if (C.cart && C.cart.hp > 0 && inView(C.cart.x, C.cart.y, 160)) L(C.cart.x, C.cart.y, 110, '255,206,150', 0.25);
  if (C.lamps) for (const s in C.lamps) { const P = C.lamps[s]; if (inView(P.x, P.y, 90)) { const c = C.st === 'done' ? '150,226,255' : P.s < C.s ? '110,255,150' : '255,178,60'; L(P.x, P.y, 70, c, 0.3); E(P.x, P.y + cvLift(P, 26), 4, c, 0.5); } }
  for (const q of C.stops) if (inView(q.x, q.y, 420)) {
    if (q.k === 'gate') { const c = q.done ? '110,255,150' : '255,80,46'; for (const y of q.py) { L(y.x, y.y, 110, c, 0.4); E(y.x, y.y + cvLift(y, 74), 7, c, 0.8); } if (!q.done) { L(q.x, q.y, 190, '255,70,40', 0.45); for (const f of [0.2, 0.4, 0.6, 0.8]) E(lerp(q.py[0].x, q.py[1].x, f), lerp(q.py[0].y, q.py[1].y, f) + cvLift(q, 34), 17, '255,80,40', 0.32); } L(q.con.x, q.con.y, 80, q.done ? '110,255,150' : '255,160,70', 0.45); }
    if (q.k === 'block' && !q.done) L(cvBlockAt(C, q).x, cvBlockAt(C, q).y, 150, '255,200,140', 0.25);
    if (q.k === 'ambush' && !q.sprung && !q.sweep) for (const m of q.mines) L(m.x, m.y, 40, '255,60,40', 0.35);
  }
  const q = C.stops.find(o => o.part); if (q) L(q.part.x, q.part.y, 100, '255,214,100', 0.5);
  const T = C.dock.T; if (inView(T.x, T.y, 1000)) {
    const on = C.st === 'done' ? 1 : C.st === 'dock' ? C.dockT / 6 : 0, P = C.pulse, y = T.y + cvLift(T, 164);
    L(T.x, T.y, 240 + on * 420, on ? '170,230,255' : '200,205,220', 0.32 + on * 0.4); E(T.x, y, on ? 34 : 7, on ? '190,240,255' : '255,90,50', on ? 0.9 * on : 0.4);
    if (P) { const k = 1 - P.r / CONVOY.DOCKR; L(T.x, T.y, P.r + 260, '160,228,255', k); E(T.x, y - 200, 130, '150,226,255', k * 0.8); }
    if (C.st === 'done') for (const o of [0, Math.PI]) { const a = t * 0.55 + o; for (const r of [170, 330, 500]) L(T.x + Math.cos(a) * r, T.y + Math.sin(a) * r, 80 + r * 0.24, '170,230,255', 0.4); }
  }
}
/* labels in screen space: name and state, the one key that helps here, what is coming */
function cvMarks(w) {
  const C = w.convoy, p = G.player, t = G.t; if (!C.T) return; const at = (o, h) => [w2sx(o.x), V25.on ? w2sy(o.y, groundZ(o.x, o.y) + h) : w2sy(o.y, 0) - h * DK.LZ * SCALE]; ctx.save();
  if (C.st === 'done') { ctx.restore(); return; }
  const u = cvUse(C, p), J = C.job;
  if (cvNear(C, p, 620)) {
    const [x, y0] = at(C, V25.on ? 96 : 110), y = clamp(y0, 130, VH - 120), hot = C.burn > 0, txt = C.st === 'idle' ? 'HAULER' : C.st === 'dock' ? 'DOCKED' : hot ? 'ON FIRE ' + Math.ceil(C.burn) : { far: 'WAITING FOR YOU', block: 'ROADBLOCK', part: (cvNext(C) || C).fit > 0 ? 'FITTING THE WHEEL ' + Math.ceil(cvNext(C).fit) : 'TRACK BROKEN', ambush: 'UNDER ATTACK', gate: 'TOLL GATE', leak: 'FUEL LEAK' }[C.why] || (C.hp < C.max * 0.35 ? 'NEEDS REPAIR' : 'HAULER');
    dkText(txt, x, y, hot ? 23 : 18, hot || C.why ? (Math.sin(t * 8) > 0 ? '#ff7a4a' : '#ffd0b0') : '#ffe2a0'); if (C.st === 'roll') dkBar(x, y + 7, 92, hot ? C.burn / C.burnMax : C.hp / C.max, hot || C.hp < C.max * 0.35 ? '#ff4a2a' : '#ffb21e');
  }
  for (const q of C.stops) {
    if (q.done || C.st !== 'roll') continue;
    if (q.k === 'block' && (q.seen || q.here)) { const b = cvBlockAt(C, q); if (cvNear(b, p, 520)) { const [x, y] = at(b, 58); if (q.armed) dkText(Math.max(0, q.armed).toFixed(1), x, y, 26, '#ff5a3c', 900); else if (!(u && u.q === q)) dkText('BLOW IT UP', x, y, 16, '#ffb070'); if (q.armed) { const [gx, gy] = at(b, 0); ctx.strokeStyle = 'rgba(255,90,50,.8)'; ctx.lineWidth = 2.5; ctx.beginPath(); groundArc(ctx, gx, gy, 105 * SCALE, 0, TAU); ctx.stroke(); } } }
    if (q.k === 'ambush' && q.foes && !q.sprung && cvNear(q, p, 620)) { const [x, y] = at(q, 26); dkText('MINES · ' + q.left + ' ENEMIES IN WAIT', x, y, 15, '#ffb070'); }
    if (q.k === 'gate' && q.seen && cvNear(q.con, p, 620) && !(u && u.q === q)) { const [x, y] = at(q.con, 60); dkText('GATE CONSOLE', x, y, 15, '#ffb070'); }
    if (q.k === 'leak' && q.here && q.cut == null) { const [x, y] = at(cvAt(C, q.fire, CV_A), 40); if (cvNear(CV_A, p, 700)) dkText('FIRE', x, y, 18, Math.sin(t * 9) > 0 ? '#ff6a3a' : '#ffd0a0'); }
    if (q.part && !q.part.carried && cvNear(q.part, p, 520)) { const [x, y] = at(q.part, 34); dkText('SPARE WHEEL', x, y, 16, '#ffd23c'); }
  }
  if (J) { const [x, y] = at(p, 66), f = J.k === 'fix' ? C.hp / C.max : J.t / J.T; dkText(CV_JOB[J.k][1], x, y - 5, 15, '#ffd23c'); dkBar(x, y, 88, f, '#ffd23c'); }
  else if (u) { const [x, y] = at(p, 66); dkText(usePrompt() + ' ' + u.label, x, y - 4, 18, '#ffd23c'); }
  else if (C.cart && C.cart.near && C.st === 'roll') { const [x, y] = at(C.cart, 62); dkText(usePrompt() + ' MAN THE GUN', x, y, 16, '#ffd23c'); }
  if (C.st === 'roll' && C.why === 'far' && !p.dead && p.dropT <= 0) { const [x, y] = at(p, 86); if (Math.sin(t * 5) > -0.4) dkText('TOO FAR FROM THE HAULER', x, y, 15, '#ffb070'); }
  ctx.restore();
}
