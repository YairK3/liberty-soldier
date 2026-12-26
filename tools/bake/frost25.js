/* Standing scenery of the frost planet for the 2.5D view: the shapes of rocks25.js, props25.js and nests25.js in snow and ice.
   Run: node tools/bake/scenery.mjs frost25 kit=rocks|props|nests [only=...] [shape=n | k=n | cells=n (previews only)] [ss=2] prev=/tmp/t25/fr out=assets/painted/t25
        node tools/bake/t25-table.mjs         (writes the layouts into js/07o-frost25.js)
   scenery.mjs loads the kit's own baker first; this file then swaps its materials, picks fewer and smaller cells (one mission's standing
   scenery has to stay under 200 MB decoded) and names the sheets fr-*. Sheets: docs/aaa/frost25.md; layers as in docs/aaa/terrain25.md,
   but normals and heights are half the colour's size and lossless, the glow a quarter. */
'use strict';
const FR = { snow: [0.36, 0.394, 0.458], cls: 's', rec: null };
const FR_SNOW = 'vec3(0.36, 0.394, 0.458)';

/* ---------- files ---------- */
const frSave = saveCanvas, frFile = saveFile, frName = n => n[0] === '_' ? n : 'fr-' + n.replace(/^p25-/, '').replace(/^spire/, FR.kit === 'props' ? 'ice' : 'spire');
const frShrink = (c, f) => { const o = canvas(Math.round(c.width * f), Math.round(c.height * f)), g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height); return o; };
saveCanvas = async (name, c, q) => {
  if (name[0] === '_') return frSave(name, c, q); const n = frName(name), s = n.slice(-7, -5);
  if (FR.kit === 'rocks' && s === '-g') return;
  if (n.startsWith('fr-floor')) return frSave(n, frShrink(c, s === '-n' || s === '-g' ? 0.5 : 0.75), s === '-n' ? 1 : q);
  if (s === '-n') return frSave(n, FR.kit === 'rocks' ? frShrink(c, 0.5) : c, 1); if (s === '-h') return frSave(n, c, 1); if (s === '-g') return frSave(n, frShrink(c, 0.5), q);
  return frSave(n, c, q); };
saveFile = (name, d) => name.endsWith('.json') && name[0] !== '_' ? frFile(frName(name), d) : frFile(name, d);

/* ---------- rocks: dark split rock under mounded snow, and blocks of old ice ---------- */
if (typeof R25 !== 'undefined') {
  R25.s = { name: 'rocks', cell: [416, 464], unit: 160, ay: 278, cols: 4, sh: { cell: [304, 248], unit: 76, ox: 110, oy: 134 } };
  R25.l = { name: 'rocks-l', cell: [720, 808], unit: 280, ay: 486, cols: 3, sh: { cell: [512, 416], unit: 128, ox: 186, oy: 226 } };
  RECIPE.s = [[0], [1], [2], [3], [4], [6], [8, 1], [10], [12], [14], [13, 1], [7, 1]].map(([i, ice]) => ({ ...RECIPE.s[i], hot: 0, ice }));
  RECIPE.l = [[0], [2], [3], [4, 1], [5], [7]].map(([i, ice]) => ({ ...RECIPE.l[i], hot: 0, ice }));
  const br0 = buildRock, sh0 = shade25, up0 = upload;
  buildRock = async (cls, idx) => { FR.cls = cls; FR.rec = RECIPE[cls][idx]; return br0(cls, idx); };
  shade25 = (G, top, o) => sh0(G, top, { ...o, sky: [0.58, 0.7, 0.92], bounce: [0.44, 0.52, 0.66], kb: 0.5, ka: 0.66 }); // snow all round throws cold light back up
  /* snow lies on the scan itself: what faces up is smoothed over and raised into a soft pillow with a rounded lip */
  upload = pc => { const { P, g } = pc, w = g.weld, nw = g.nw, I = g.idx, big = FR.cls === 'l' ? 0.6 : 1, Q = new Float32Array(nw * 3), c = new Uint16Array(nw), mN = meshNormals(pc);
    let N = new Float32Array(nw * 3); for (let i = 0; i < w.length; i++) for (let k = 0; k < 3; k++) { N[w[i] * 3 + k] = mN[i * 3 + k]; Q[w[i] * 3 + k] = P[i * 3 + k]; }
    const spread = (A, n, wt) => { for (let it = 0; it < n; it++) { const S = new Float32Array(nw * 3); c.fill(0); for (let t = 0; t < I.length; t += 3) { const v = [w[I[t]], w[I[t + 1]], w[I[t + 2]]]; for (let a = 0; a < 3; a++) { const p = v[a], q = v[(a + 1) % 3]; for (let k = 0; k < 3; k++) { S[p * 3 + k] += A[q * 3 + k]; S[q * 3 + k] += A[p * 3 + k]; } c[p]++; c[q]++; } }
      for (let i = 0; i < nw; i++) { const f = c[i] ? (wt ? wt[i] : 0.7) : 0; for (let k = 0; k < 3; k++) A[i * 3 + k] += (S[i * 3 + k] / Math.max(1, c[i]) - A[i * 3 + k]) * f; } } return A; };
    N = spread(N, 12); const s = new Float32Array(nw); for (let i = 0; i < nw; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1, x = Q[i * 3], y = Q[i * 3 + 1], z = Q[i * 3 + 2]; s[i] = smooth(0.42, 0.78, N[i * 3 + 1] / l + 0.22 * (fb3(x * 2.3 + 7, z * 2.3, y * 2.3, 3, 3) - 0.5) + 0.1 * N[i * 3] / l) * smooth(0.02, 0.15, y) * (FR.rec.ice ? 0.6 : 1); }
    spread(Q, 10, s.map(v => v * 0.75)); for (let i = 0; i < nw; i++) { const a = s[i] * big * (0.06 + 0.07 * vn2(Q[i * 3] * 3, Q[i * 3 + 2] * 3, 5)); Q[i * 3 + 1] += a; Q[i * 3] += N[i * 3] * a * 0.5; Q[i * 3 + 2] += N[i * 3 + 2] * a * 0.5; }
    for (let i = 0; i < w.length; i++) for (let k = 0; k < 3; k++) P[i * 3 + k] = Q[w[i] * 3 + k]; return up0(pc); };
  gradeAsh25 = (G, B, large) => {
    const { w, h, alb, nrm, wx, wy, wz, rgh, id } = G, n = w * h, seed = B.seed, si = seed | 0, sc = large ? 1.7 : 1, ice = !!B.rec.ice, ml = new Float32Array(256), cnt = new Float32Array(256); G.emi = new Float32Array(n * 3); G.refl = new Float32Array(n); G.sss = new Float32Array(n);
    for (let i = 0; i < n; i++) if (id[i]) { ml[id[i]] += lum(alb, i * 3); cnt[id[i]]++; } for (let k = 0; k < 256; k++) ml[k] = cnt[k] ? ml[k] / cnt[k] : 1;
    const cv = curv25(G, large ? [3, 7, 16] : [2, 5, 10]), E = new Float32Array(n), fE = fissures25(G, seed, ice ? sc * 1.5 : sc);
    for (let i = 0; i < n; i++) { if (!id[i] || id[i] === 250) continue; const j = i * 3, u = wx[i] * sc, v = wy[i] * sc, z = wz[i] * sc, up = nrm[j + 2], scr = id[i] >= 100, d = clamp(Math.max(1e-4, lum(alb, j)) / ml[id[i]], 0.25, 2.6);
      const n1 = fb3(u * 1.9 + seed, v * 1.9, z * 1.9, 4, si), n2 = fb3(u * 9 + 5, v * 9 - seed, z * 9, 3, si + 7), n3 = fb3(u * 26, v * 26, z * 26, 2, si + 9), wear = clamp(cv[i] * 1.5, 0, 1), crease = clamp(-cv[i] * 1.6, 0, 1), e = fE[i], C = [0, 0, 0]; let r;
      if (ice && !scr) { // old ice: deep blue inside, milky where it is bruised, white along healed cracks and broken edges
        const deep = smooth(0.3, 0.75, n1 * 0.7 + 0.3 * vn2((z + u * 0.3) * 5, seed, 11)), ck = (1 - smooth(0.0, 0.05, e)) * smooth(0.4, 0.6, fb3(u * 1.4 + 4, v * 1.4, z * 1.4 + seed, 3, si + 13)), veil = (1 - smooth(0.02, 0.4, e)) * 0.4, milk = clamp(veil + ck * 0.9 + wear * 0.7 + smooth(0.62, 0.8, n2) * 0.3, 0, 1), A = [0.055, 0.15, 0.205], D = [0.15, 0.27, 0.335], W = [0.4, 0.47, 0.52];
        for (let c = 0; c < 3; c++) C[c] = (A[c] + (D[c] - A[c]) * deep) * (1 - milk) + W[c] * milk; r = 0.17 + 0.16 * n2 + 0.45 * milk; G.refl[i] = 1 - 0.7 * milk; G.sss[i] = 0.8; E[i] -= ck * 0.012 / sc; const f = 0.05 * (1 - milk) * (0.5 + 0.5 * deep); G.emi[j] = f * 0.2; G.emi[j + 1] = f * 0.75; G.emi[j + 2] = f; }
      else { const g = Math.pow(d, 1.05) * (0.7 + n2 * 0.6), t = smooth(0.38, 0.62, n1), band = 0.85 + 0.3 * vn2((z * 1.4 + u * 0.22 + n1 * 0.6) * 7, seed, 11), k = g * band * (1 + wear * 0.8) * (1 - crease * 0.5); C[0] = (0.05 + 0.028 * t) * k; C[1] = (0.056 + 0.029 * t) * k; C[2] = (0.067 + 0.027 * t) * k; r = clamp(rgh[i] * 0.85, 0.42, 1);
        const gz = smooth(0.56, 0.7, fb3(u * 1.7 - 3, v * 1.7, z * 0.8 + seed, 4, si + 21)) * smooth(0.8, 0.45, up) * 0.8; C[0] = C[0] * (1 - gz * 0.5) + 0.05 * gz; C[1] = C[1] * (1 - gz * 0.4) + 0.075 * gz; C[2] = C[2] * (1 - gz * 0.4) + 0.095 * gz; r = r * (1 - gz) + 0.2 * gz; G.refl[i] = gz * 0.8; // clear glaze run down the faces
        const ck = (1 - smooth(0.01, 0.09, e)) * 0.75 * (scr ? 0 : 1); for (let c = 0; c < 3; c++) C[c] *= 1 - ck; E[i] -= ck * 0.03 / sc;
        const rime = smooth(-0.1, 0.8, -nrm[j] * 0.9 - nrm[j + 1] * 0.15 + (n2 - 0.5) * 1.1 + wear * 0.3) * smooth(0.4, 0.62, n1 * 0.5 + n3 * 0.5) * 0.5; C[0] += (0.27 - C[0]) * rime; C[1] += (0.3 - C[1]) * rime; C[2] += (0.345 - C[2]) * rime; r += (0.9 - r) * rime; } // rime on the side the wind hits
      // snow: on whatever faces up, in the cracks of ledges, banked against the foot
      const sn = clamp(Math.max(smooth(0.5, 0.68, up + (n2 - 0.5) * 0.34 + (n1 - 0.5) * 0.3 + crease * 0.16) * (scr ? 0.85 : ice ? 0.9 : 1), smooth(0.16, 0.02, wz[i] + (n1 - 0.5) * 0.2) * 0.9), 0, 1), sv = 0.93 + n3 * 0.12; for (let c = 0; c < 3; c++) C[c] = C[c] * (1 - sn) + FR.snow[c] * sv * sn; r = r * (1 - sn) + 0.8 * sn; E[i] *= 1 - sn; G.refl[i] *= 1 - sn; G.sss[i] = G.sss[i] * (1 - sn) + 0.45 * sn; for (let c = 0; c < 3; c++) G.emi[j + c] *= 1 - sn;
      const pit = Math.abs(fb3(u * 9, v * 9, z * 9 + seed, 4, si + 61) - 0.5) * 2; E[i] += ((1 - sn) * (ice ? 0.35 : 1) * (0.018 * Math.min(0.35, pit) + 0.03 * fb3(u * 4.5, v * 4.5, z * 5, 3, si + 71)) + sn * (0.006 * n1 + 0.0012 * n3)) / sc;
      for (let c = 0; c < 3; c++) alb[j + c] = C[c]; rgh[i] = r; }
    bump25(G, boxBlur(E, 1, 1), 1.6); };
  apron25 = (G, B, large) => { const { w, h, wx, wy, id } = G, n = w * h; G.fade = new Float32Array(n).fill(1); const E = new Float32Array(n);
    for (let i = 0; i < n; i++) { if (id[i]) continue; const x = wx[i], y = wy[i], n1 = fb2(x * 3 + B.seed, y * 3, 3, 5), n2 = fb2(x * 22, y * 22, 3, 9), a = Math.atan2(y, x), reach = ((large ? 0.13 : 0.18) + 0.16 * n1) * (1 + 0.5 * Math.cos(a - 0.25)), t = 1 - (Math.hypot(x, y) - ringAt(B.rs, x, y) + 0.03) / reach; if (t <= 0) continue; // longer in the lee
      const j = i * 3, k = 0.94 + n2 * 0.1; id[i] = 250; for (let c = 0; c < 3; c++) G.alb[j + c] = FR.snow[c] * k * 0.88; G.rgh[i] = 1; G.ao[i] = 1; G.fade[i] = 0.92 * smooth(0, 0.8, t + (n2 - 0.5) * 0.4); E[i] = 0.05 * smooth(0, 1, t) + n2 * 0.006; }
    return E; };
}

/* ---------- shaders: the same shapes, other materials (a patch that no longer fits stops the bake) ---------- */
const frCut = (s, a, b) => { if (!s.includes(a)) throw new Error('frost25: shader text not found: ' + a.slice(0, 60)); return s.split(a).join(b); };
function frProps(s) {
  s = frCut(s, 'float mapD(vec3 p, vec3 n) {', 'float mapR(vec3 p, vec3 n) {');
  s = frCut(s, 'vec3 coarseN(', `float mapD(vec3 p, vec3 n) { float d = mapR(p, n); if (d > 4.0) return d; if (gK == 1 || gK == 2) { int k = gK, i = gI; float l = gL, h = 1.6 + 1.6 * vn(p * 0.09 + 5.0), c = mapR(p - vec3(0.0, 0.0, h), n) + h * 0.45; gK = k; gI = i; gL = l; return min(d, c); } if (d > 2.0) return d; float R = gK == 9 ? 0.5 : gK == 4 ? min(1.0, D(bCone + gI * 2).w * 0.3) : gK == 5 || gK == 8 || gI >= 500 ? 0.2 : 1.0; return d - R * 1.5 * smoothstep(0.5, 0.85, n.z + (vn(p * 0.2) - 0.5) * 0.5) * (0.5 + 0.8 * vn(p * 0.11 + 5.0)); }
vec3 coarseN(`);
  s = frCut(s, 'vec3 ashC = vec3(0.2, 0.192, 0.184) * (0.72 + 0.56 * n3);', `vec3 ashC = ${FR_SNOW} * (0.94 + 0.12 * n3);`);
  s = frCut(s, 'c = mix(vec3(0.066, 0.067, 0.073), vec3(0.104, 0.099, 0.096), n1) * v', 'c = mix(vec3(0.058, 0.065, 0.078), vec3(0.092, 0.099, 0.112), n1) * v');
  // glass becomes ice: blue inside, white bruises, healed cracks
  s = frCut(s, 'c = mix(vec3(0.046, 0.048, 0.056), vec3(0.07, 0.07, 0.078), smoothstep(0.4, 0.65, bd)); r = 0.13 + 0.07 * n3;', `c = mix(vec3(0.045, 0.14, 0.2), vec3(0.14, 0.275, 0.345), smoothstep(0.35, 0.68, bd)); r = 0.15 + 0.08 * n3; { vec3 ck = cel(p * 0.085 + uSeed * 2.0); float ln = smoothstep(0.045, 0.0, ck.y - ck.x) * smoothstep(0.42, 0.58, fb(p * 0.05 + 21.0)), vl = smoothstep(0.35, 0.0, ck.y - ck.x) * 0.35; c = mix(c, vec3(0.4, 0.48, 0.53), clamp(ln + vl * ck.z, 0.0, 1.0)); r = mix(r, 0.45, ln); em = vec3(0.008, 0.034, 0.05) * (1.0 - ln) * (0.4 + 0.8 * smoothstep(0.2, 0.9, 1.0 - abs(dot(N, uW)))); }`);
  s = frCut(s, 'vec3 rc = vec3(0.115, 0.107, 0.103) * pow(s.r * 2.0, 0.9);', `vec3 rc = ${FR_SNOW} * 0.85;`);
  s = frCut(s, 'c = mix(c, vec3(0.2, 0.2, 0.215), smoothstep(0.45, 1.0, edge) * 0.55);', 'c = mix(c, vec3(0.38, 0.45, 0.5), smoothstep(0.45, 1.0, edge) * 0.6);');
  s = frCut(s, 'c = vec3(0.052, 0.049, 0.05) * pow(s.r * 2.0, 0.8)', 'c = vec3(0.066, 0.06, 0.06) * pow(s.r * 2.0, 0.8)');
  s = frCut(s, 'c = mix(vec3(0.09, 0.08, 0.08), vec3(0.17, 0.09, 0.062), smoothstep(0.4, 0.62, n1 * 0.5 + el * 0.5))', 'c = mix(vec3(0.066, 0.072, 0.084), vec3(0.1, 0.106, 0.116), smoothstep(0.4, 0.62, n1 * 0.5 + el * 0.5))');
  s = frCut(s, 'c = mix(c, vec3(0.105, 0.098, 0.096), lowD * 0.45 * (K == 9 ? 0.4 : 1.0));', `c = mix(c, ashC, lowD * 0.75 * (K == 9 ? 0.6 : 1.0)); r = mix(r, 0.9, lowD * 0.75); em *= 1.0 - lowD; { float rime = smoothstep(0.1, 0.9, -N.x + (n2 - 0.5) * 1.2) * smoothstep(0.4, 0.62, n3) * 0.5; if (K != 5 && K != 8) { c = mix(c, ashC * 0.8, rime); r = mix(r, 0.9, rime); } }`);
  return frCut(s, 'ash = clamp(ash, 0.0, 1.0) * smoothstep(0.15, 0.5, n3 + 0.25 * upg + 0.1); c = mix(c, ashC, ash * 0.85); r = mix(r, 0.95, ash);', 'ash = max(clamp(ash, 0.0, 1.0) * 0.6, smoothstep(0.46, 0.7, upg + (n2 - 0.5) * 0.45 + (up - upg) * 0.4)); c = mix(c, ashC, ash); r = mix(r, 0.85, ash); em *= 1.0 - ash;');
}
function frNests(s) { // snow on the backs and shoulders of the hive, thawed where it is warm
  return frCut(s, 'float du = smoothstep(3.0, 0.2, P.z)*step(0.0, P.z)*0.55*(0.5 + mo2); alb = mix(alb, vec3(0.085, 0.08, 0.08), du); rgh = mix(rgh, 0.85, du);',
    `float warm = uH[3].x > 0.0 ? smoothstep(3.5, 0.5, burrow(P).y)*(uTop.y > 0.0 ? 0.2 : 1.0) : 0.0;
  float du = max(smoothstep(4.0, 0.2, P.z + 3.0*(mo2 - 0.5))*step(0.0, P.z)*0.8, smoothstep(0.52, 0.8, n0.z*0.5 + 0.25 + (mo2 - 0.5)*0.5 + (mo - 0.5)*1.5 - (sac && uTop.y <= 0.0 ? 0.3 : 0.0))*smoothstep(-0.05, 0.35, n0.z)*0.95)*(1.0 - warm); float rm = smoothstep(0.2, 0.9, -n.x + (mo2 - 0.5)*1.3)*0.3*(1.0 - warm)*(sac ? 0.3 : 1.0);
  alb = mix(alb, ${FR_SNOW}*0.8, rm); alb = mix(alb, ${FR_SNOW}*(0.94 + 0.12*mo2), du); rgh = mix(rgh, 0.85, max(du, rm)); m.sss = mix(m.sss, 0.3, du); n = normalize(mix(n, n0, du*0.8));`)
    .replace('vec3 bnc = vec3(0.5, 0.4, 0.32)', 'vec3 bnc = vec3(0.44, 0.5, 0.62)');
}
{ const P = WebGL2RenderingContext.prototype, src = P.shaderSource; P.shaderSource = function (o, s) { return src.call(this, o, s.includes('float column(vec3 p, int i)') ? frProps(s) : s.includes('float sinew(vec3 P, int i)') ? frNests(s) : s); }; }

if (typeof SHEETS !== 'undefined' && typeof makeColumn !== 'undefined') { // props: no embers, no rust, fewer columns
  const keep = (f, list) => async k => { const S = await f(list ? list[k] : k); S.mat = [1, 0, 0, S.mat[3] || 0]; return S; };
  Object.assign(SHEETS.column, { n: 4, cols: 2, make: keep(makeColumn, [0, 1, 3, 5]) }); SHEETS.spire.make = keep(makeSpire); SHEETS.tree.make = keep(makeTree); SHEETS.litter.make = keep(makeLitter); Object.assign(SHEETS.bones, { make: keep(makeBones), unit: 4 }); delete SHEETS.vent;
  const ch0 = p25Char; p25Char = (G, S) => { ch0(G, S); for (let i = 0; i < G.w * G.h; i++) if (G.id[i]) { const s = smooth(0.35, 0.75, G.nrm[i * 3 + 2] + (fb2(G.wx[i] * 0.4, G.wy[i] * 0.4, 3, 7) - 0.5) * 0.7); for (let c = 0; c < 3; c++) G.alb[i * 3 + c] += (FR.snow[c] - G.alb[i * 3 + c]) * s; } return G; };
}
if (typeof N25 !== 'undefined') { Object.assign(N25.maw, { px: 4, w: 704, h: 640, ax: 352, ay: 314 }); Object.assign(N25.tentacle, { px: 4, w: 384, h: 448, ax: 192, ay: 366 }); }

{ const b0 = window.bake; window.bake = o => { FR.kit = o.kit; return b0(o); }; }
