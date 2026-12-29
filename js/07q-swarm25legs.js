/* 2.5D Swarm legs: one painted segment between two world points, seen by the tilted camera (docs/aaa/swarm25.md, "Legs").
   The atlas cell is picked by the segment's direction relative to the camera: psi = its angle on the screen, th = its angle toward
   the camera. Cells lie along their own x axis but are lit by the world's sun for their real direction, so turning a cell by the
   segment's screen angle leaves the light within half a psi step (5.6 degrees) of right. The ends land exactly on the two points.
   Only used while P25.on; SWL25.legs comes from the baker. */
const SW25L = { set: {}, last: null, sh: null };
function sw25LegSet(k) { // unpack a set's layout once: src rects per segment, row and psi; directions that were not baked point at the nearest one that was
  const G = SWL25.legs, D = G && G[k]; if (!D) return null;
  const NP = G.np, NT = G.th.length, o = { lay: D, d: [D.s[0].d, D.s[1].d], np: NP, nt: NT, name: 'sw25-legs-' + k, nameN: 'sw25-legs-' + k + '-n', cos: G.th.map(t => Math.cos(t * Math.PI / 180)), h: [D.s[0].h, D.s[1].h], w: [D.s[0].w, D.s[1].w], x: new Int16Array(2 * NT * NP).fill(-1), y: new Int16Array(2 * NT * NP), r: new Int8Array(2 * NT * NP) };
  let x = 0, y = 0;
  for (let s = 0; s < 2; s++) { const q = D.s[s]; if (x) { x = 0; y += D.s[s - 1].h; } // the baker's packing order
    for (let r = 0; r < NT; r++) for (let i = 0; i < NP; i++) { if (!(q.m[r] >>> i & 1)) continue; if (x + q.w[r] > D.W) { x = 0; y += q.h; } const n = (s * NT + r) * NP + i; o.x[n] = x; o.y[n] = y; o.r[n] = r; x += q.w[r]; }
    const base = s * NT * NP, have = Uint8Array.from(o.x.subarray(base, base + NT * NP), v => v < 0 ? 0 : 1), dir = (r, i) => { const t = G.th[r] * Math.PI / 180, p = i / NP * Math.PI * 2; return [Math.cos(t) * Math.cos(p), Math.cos(t) * Math.sin(p), Math.sin(t)]; };
    for (let n = 0; n < NT * NP; n++) { if (have[n]) continue; const a = dir(n / NP | 0, n % NP); let bd = -2, bn = 0;
      for (let m = 0; m < NT * NP; m++) if (have[m]) { const b = dir(m / NP | 0, m % NP), c = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; if (c > bd) { bd = c; bn = m; } }
      o.x[base + n] = o.x[base + bn]; o.y[base + n] = o.y[base + bn]; o.r[base + n] = o.r[base + bn]; } }
  return o;
}
/* one segment from (x0,y0,z0) = P[p..p+2] to (x1,y1,z1) = P[p+3..p+5] (an array, so the numbers aren't boxed), world units, into g (the drawing frame of p25y). set 'a' | 'b' | 'c'; seg 0 femur (hip to knee),
   1 tibia (knee to foot). thick multiplies the baked thickness, which goes with the segment's length (pass the rig's wk). */
function sw25Leg(g, set, seg, P, p, thick) {
  const x0 = P[p], y0 = P[p + 1], z0 = P[p + 2], x1 = P[p + 3], y1 = P[p + 4], z1 = P[p + 5];
  let S = SW25L.set[set]; if (!S || S.lay !== SWL25.legs[set]) { if (!SWL25.legs || !SWL25.legs[set]) return false; S = SW25L.set[set] = sw25LegSet(set); }
  const im = pimg(S.name); if (!im) return false;
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, L = Math.sqrt(dx * dx + dy * dy + dz * dz); if (L < 1e-3) return true;
  const vy = dy * P25.sp - dz * P25.cp, v = Math.sqrt(dx * dx + vy * vy), up = (dy * P25.cp + dz * P25.sp) / L, NP = S.np, NT = S.nt;
  let i = Math.round(Math.atan2(vy, dx) / (Math.PI * 2) * NP); if (i < 0) i += NP; if (i >= NP) i -= NP;
  let r = Math.floor((Math.asin(up > 1 ? 1 : up < -1 ? -1 : up) / Math.PI + 0.5) * NT); if (r < 0) r = 0; else if (r >= NT) r = NT - 1;
  const n = (seg * NT + r) * NP + i, rc = S.r[n], w = S.w[seg][rc], h = S.h[seg], c = S.cos[rc];
  // along: the cell's own ends (+-cos th / 2) land on the two points; nearly end-on there is nothing to stretch
  const sa = c < 0.2 ? L : Math.min(v / c, L * 1.6), W = w / S.d[seg] * sa, H = h / S.d[seg] * L * (thick || 1);
  const co = v > 1e-4 ? dx / v : 1, sn = v > 1e-4 ? vy / v : 0, mx = (x0 + x1) / 2, my = (y0 + y1) / 2 * P25.sp - (z0 + z1) / 2 * P25.cp;
  if (g.gl) { // the same as below in one go per sprite (GLX.sprite, 08z)
    const Q = GLX.Q; Q[0] = S.x[n]; Q[1] = S.y[n]; Q[2] = w; Q[3] = h; Q[4] = mx; Q[5] = my; Q[6] = W; Q[7] = H; Q[8] = co; Q[9] = sn; GLX.sprite(g, g, im, false);
    if (SW25NH.on) { const N = pimg(S.nameN); if (N) { const zm = (z0 + z1) / 2 + SW25NH.z, dq = dz / 2 * Math.min(1.6, W / Math.max(v, 1e-3)), q = N.naturalWidth / S.lay.W, c = LIT25.nh.getContext(); Q[0] *= q; Q[1] *= q; Q[2] *= q; Q[3] *= q; Q[10] = (zm - dq) / LIT25.HMAX; Q[11] = (zm + dq) / LIT25.HMAX;
      c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; GLX.sprite(c, g, N, true); } }
    return true;
  }
  g.transform(co, sn, -sn, co, mx, my);
  g.drawImage(im, S.x[n], S.y[n], w, h, -W / 2, -H / 2, W, H);
  if (SW25NH.on) { const N = pimg(S.nameN); if (N) { const zm = (z0 + z1) / 2 + SW25NH.z, dq = dz / 2 * Math.min(1.6, W / Math.max(v, 1e-3)); const q = N.naturalWidth / S.lay.W; lit25Shape(g, N, S.x[n] * q, S.y[n] * q, w * q, h * q, -W / 2, -H / 2, W, H, zm - dq, zm + dq); } } // its shape: the height runs from one end to the other
  g.transform(co, -sn, sn, co, -(co * mx + sn * my), sn * mx - co * my);
  return true;
}
/* its shadow on the ground: a soft strip between the two points' shadows (same sun as the baked body shadow). Strips fade out over
   the joint, so two that meet there add up to one. Fainter where the segment is high above the ground. */
const SW25SX = SW25SUN[0], SW25SY = SW25SUN[1];
function sw25LegShadow(g, P, p, thick) {
  const x0 = P[p], y0 = P[p + 1], z0 = P[p + 2], x1 = P[p + 3], y1 = P[p + 4], z1 = P[p + 5];
  let c = SW25L.sh; if (!c) { c = SW25L.sh = document.createElement('canvas'); c.width = 64; c.height = 16; const q = c.getContext('2d'), I = q.createImageData(64, 16);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 64; x++) { const u = Math.min(1, Math.min(x + 0.5, 63.5 - x) / 16), t = Math.max(0, 1 - Math.abs(y - 7.5) / 7.5), n = (y * 64 + x) * 4; I.data[n] = 5; I.data[n + 1] = 4; I.data[n + 2] = 8; I.data[n + 3] = 255 * u * t * t * (3 - 2 * t); }
    q.putImageData(I, 0, 0); }
  const L = Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0) + (z1 - z0) * (z1 - z0)), ax = x0 + z0 * SW25SX, ay = (y0 + z0 * SW25SY) * P25.sp, bx = x1 + z1 * SW25SX, by = (y1 + z1 * SW25SY) * P25.sp;
  const dx = bx - ax, dy = by - ay, v = Math.sqrt(dx * dx + dy * dy), H = L * 0.27 * (thick || 1), co = v > 1e-4 ? dx / v : 1, sn = v > 1e-4 ? dy / v : 0, mx = (ax + bx) / 2, my = (ay + by) / 2, W = v * 64 / 48 + H * 0.2, ga = g.globalAlpha;
  if (g.gl) { const Q = GLX.Q; Q[0] = Q[1] = 0; Q[2] = 64; Q[3] = 16; Q[4] = mx; Q[5] = my; Q[6] = W; Q[7] = H; Q[8] = co; Q[9] = sn; g.globalAlpha = ga * 0.55; GLX.sprite(g, g, c, false); g.globalAlpha = ga; return; }
  g.globalAlpha = ga * 0.55; g.transform(co, sn, -sn, co, mx, my); g.drawImage(c, -W / 2, -H / 2, W, H); g.transform(co, -sn, sn, co, -(co * mx + sn * my), sn * mx - co * my); g.globalAlpha = ga;
}
