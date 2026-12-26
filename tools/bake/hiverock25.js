/* Hive planet (2.5D): sandstone boulders with moss, and the small stones and roots that lie about. Shapes, camera and files: rocks25.js.
   Run: node tools/bake/scenery.mjs hiverock25 [only=hs|hl|hp] [shape=n[,n]] ss=2 prev=/tmp/t25/hive out=<repo>/assets/painted/t25
     hv-rocks.*    16 small and medium rocks;  hv-rocks-l.*  8 outcrops;  hv-litter.*  16 handfuls of stones
   The same scans as on ash, but weathered instead of shattered: hardly any fracture planes, lower, rounder. */
R25.hs = { ...R25.s, name: 'hv-rocks', grade: gradeSand25 }; R25.hl = { ...R25.l, name: 'hv-rocks-l', grade: gradeSand25 };
R25.hp = { ...R25.s, name: 'hv-litter', cell: [224, 240], unit: 80, ay: 144, sh: { cell: [224, 192], unit: 60, ox: 86, oy: 100 }, grade: gradeSand25 };
R25.APRON = [0.118, 0.066, 0.041];
const soften = (list, dh) => list.map((r, i) => ({ ...r, hot: 0, h: r.h * dh, chips: Math.max(2, r.chips - 1), p: r.p.map(p => ({ ...p, ch: (p.ch ?? 6) > 5 ? 2 : (i + 1) % 3 ? 0 : 1, cut: 0.08, tilt: p.tilt && p.tilt.map(t => t * 0.8) })) }));
RECIPE.hs = soften(RECIPE.s, 0.82); RECIPE.hl = soften(RECIPE.l, 0.86);
Object.assign(RECIPE.hs, { 0: { h: 1.0, hot: 0, p: [{ q: 'n3', yaw: 0.5, s: [1, 1.2, 0.95], sink: 0.25, ch: 1 }], chips: 3 }, 9: { h: 0.9, hot: 0, p: [{ q: 'n6', yaw: 1.1, s: [1, 1.1, 0.95], sink: 0.24, ch: 0 }, { q: 'k1', yaw: 0.6, s: [0.4, 0.4, 0.35], at: [0.55, 0.5], ch: 0 }], chips: 3 }, 12: { h: 1.15, hot: 0, p: [{ q: 'n5', yaw: 0.2, s: [0.98, 1.3, 0.9], sink: 0.24, ch: 0 }], chips: 4 } });
RECIPE.hp = [...Array(16).keys()].map(i => { const r = rng(9100 + i * 13), n = 2 + (r() * 4 | 0), Q = ['n3', 'k1', 'k3', 's0', 's4', 'b0', 'b5', 'a0', 'm3', 'nb1', 'n6', 'n2'], p = [];
  for (let k = 0; k < n; k++) { const a = k * 2.4 + r() * 2, d = k ? 0.35 + r() * 0.5 : r() * 0.25, s = (k ? 0.14 + r() * 0.2 : 0.26 + r() * 0.24); p.push({ q: Q[(r() * Q.length) | 0], up: ['x', 'y', 'z'][(r() * 3) | 0], yaw: r() * 6.3, s: [s, s * (1 + r() * 0.7), s * (0.7 + r() * 0.4)], at: [Math.cos(a) * d, Math.sin(a) * d], sink: 0.28, ch: 1, cut: 0.1 }); }
  return { h: 0.3 + r() * 0.35, hot: 0, p, chips: 0, free: 1 }; });

function gradeSand25(G, B, large) { // layered pale sandstone, iron stains, moss on top and lichen on the flanks, earth splashed on the foot
  const { w, h, alb, nrm, wx, wy, wz, rgh, id } = G, n = w * h, seed = B.seed, si = seed | 0, sc = large ? 1.7 : 1, ml = new Float32Array(256), cnt = new Float32Array(256), H = B.rec.h;
  for (let i = 0; i < n; i++) if (id[i]) { ml[id[i]] += lum(alb, i * 3); cnt[id[i]]++; } for (let k = 0; k < 256; k++) ml[k] = cnt[k] ? ml[k] / cnt[k] : 1;
  const cv = curv25(G, large ? [3, 7, 16] : [2, 5, 10]), E = new Float32Array(n), fE = fissures25(G, seed + 3, sc * 0.8); G.emi = new Float32Array(n * 3); G.refl = new Float32Array(n);
  const wet = hash2(si, 5, 9), mossy = 0.35 + 0.65 * hash2(si, 8, 3);
  for (let i = 0; i < n; i++) { if (!id[i] || id[i] === 250) continue;
    const j = i * 3, u = wx[i] * sc, v = wy[i] * sc, z = wz[i] * sc, up = nrm[j + 2], scr = id[i] >= 100, Y = Math.max(1e-4, lum(alb, j)), d = clamp(Y / ml[id[i]], 0.3, 2.2), cr = Math.pow(alb[j] / Y, 0.3), cg = Math.pow(alb[j + 1] / Y, 0.3), cb = Math.pow(alb[j + 2] / Y, 0.3);
    const n1 = fb3(u * 1.9 + seed, v * 1.9, z * 1.9, 4, si), n2 = fb3(u * 9 + 5, v * 9 - seed, z * 9, 3, si + 7), wear = clamp(cv[i] * 1.5, 0, 1), crease = clamp(-cv[i] * 1.6, 0, 1), g = Math.pow(d, 0.9) * (0.76 + n2 * 0.48);
    const lay = (z + u * 0.16 - v * 0.08 + (n1 - 0.5) * 0.35) * 7.5, bed = vn2(lay, seed, 11), fine = vn2(lay * 3.7, seed + 4, 12), seam = smooth(0.34, 0.2, vn2(lay * 1.0 + 40, seed, 13)); // beds
    let r = mix(0.255, 0.40, bed) * g * cr, gg = mix(0.172, 0.295, bed) * g * cg, b = mix(0.104, 0.175, bed) * g * cb; const q = 0.88 + 0.24 * fine; r *= q; gg *= q; b *= q;
    const iron = smooth(0.52, 0.72, fb3(u * 2.2 - 7, v * 2.2, z * 1.1 + seed, 4, si + 19)) * 0.7 * (1 - wear * 0.6); r = mix(r, 0.27 * g, iron); gg = mix(gg, 0.118 * g, iron); b = mix(b, 0.052 * g, iron);
    const ww = wear * (0.4 + n2 * 0.6); r *= 1 + ww * 0.35; gg *= 1 + ww * 0.36; b *= 1 + ww * 0.4; const ck = (1 - crease * 0.5) * (1 - seam * 0.35 * smooth(0.95, 0.5, up)); r *= ck; gg *= ck; b *= ck; rgh[i] = clamp(rgh[i], 0.6, 1);
    E[i] += (0.05 * (bed - 0.5) + 0.02 * (fine - 0.5) - 0.045 * seam) * smooth(1, 0.7, up) / sc; { const pit = Math.abs(fb3(u * 9, v * 9, z * 9 + seed, 4, si + 61) - 0.5) * 2; E[i] += 0.016 * Math.min(0.35, pit) / sc; const pq = 1 - 0.25 * smooth(0.1, 0, pit); r *= pq; gg *= pq; b *= pq; }
    if (!scr) { const e = fE[i], gate = smooth(0.5, 0.68, fb3(u * 1.1 + 4 + seed, v * 1.1 - 2, z * 1.1, 3, si + 13)), wd = 0.004 + 0.022 * gate, ck2 = (1 - smooth(wd * 0.4, wd, e)) * gate; r *= 1 - ck2 * 0.75; gg *= 1 - ck2 * 0.75; b *= 1 - ck2 * 0.75; E[i] -= ck2 * 0.03 / sc; }
    const li = smooth(0.60, 0.66, fb3(u * 5 + 31, v * 5, z * 5, 4, si + 91)) * smooth(0.45, 0.6, n1) * 0.7; r = mix(r, 0.36 * (0.7 + n2 * 0.6), li); gg = mix(gg, 0.36 * (0.7 + n2 * 0.6), li); b = mix(b, 0.20 * (0.7 + n2 * 0.6), li); // lichen
    const ms = smooth(0.42, 0.86, up + (n2 - 0.5) * 0.4 + crease * 0.35 - wear * 0.1) * smooth(0.64 - 0.24 * mossy, 0.74 - 0.24 * mossy, n1 * 0.75 + n2 * 0.25 + crease * 0.12) * (scr ? 0.6 : 0.96), mv = 0.45 + 0.9 * fb3(u * 26, v * 26, z * 26, 2, 401), yl = smooth(0.4, 0.7, fb3(u * 3.1, v * 3.1, z * 3.1 + 9, 3, 77)); // moss
    r = mix(r, mix(0.085, 0.175, yl) * mv, ms); gg = mix(gg, mix(0.092, 0.150, yl) * mv, ms); b = mix(b, mix(0.020, 0.024, yl) * mv, ms); rgh[i] = mix(rgh[i], 1, ms); E[i] = E[i] * (1 - ms * 0.8) + ms * (0.012 + 0.03 * mv) * 0.55 / sc;
    const foot = smooth(0.24, 0.0, wz[i] + (n1 - 0.5) * 0.22) * (scr ? 0.4 : 0.8), fk = 0.55 + g * 0.35; r = mix(r, 0.105 * fk, foot); gg = mix(gg, 0.062 * fk, foot); b = mix(b, 0.038 * fk, foot);
    const dk = 1 - 0.3 * wet * smooth(0.6, 0.1, wz[i] / H) * (1 - foot); alb[j] = r * dk; alb[j + 1] = gg * dk; alb[j + 2] = b * dk; }
  bump25(G, boxBlur(E, 1, 1), 1.6);
}
{ const run = window.bake; window.bake = o => run({ ...o, only: o.only || 'hs,hl,hp' }); }
