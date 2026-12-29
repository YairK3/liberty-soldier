/* ===================== light25: the light of each planet and hour in the 2.5D view =====================
   Pictures only: no rule reads anything here (sight and stealth read DN and WX, which this file never writes).
   L25_LOOK[planet][hour] is a look; l25Sky (from atmSky, 08c) blends the two around the current hour into L25 and gives the light map
   its colours, l25Grade (from atmGrade, 08c) the final grade, and l25Set (from lit25Pass, 08y) the uniforms of the light pass:
     lit    light on open sunlit ground (the light map's fill)          shd   light where the sun does not reach: cast shadows, sides turned away, clouds
     gain   extra on the sunlit side, may pass 1                        az,el where the sun (at night the moon) stands: degrees, 0 = east, 90 = south; height
     dir    how strongly surfaces are shaded by that sun                cast  strength of the long live shadows (0 by day: the art holds the high sun's)
     rim    light along edges that face the sun or moon                 mist, shaft   ground mist and sun shafts (08c)       mute  colour taken out of the ground, so that a strong tint does not turn red soil into one red sheet and units stand out
     toe, sho, lift, sat   the grade as in BIOME_LOOK; sat < 0 = richer colour
   The sun stays on the west side of the sky, so live shadows fall the way of the ones baked into the art (V25.SUN).
   l25Note (from lightDisc, 08-fx) gathers the coloured pools that lava, plants, nests and structures paint on the ground, and l25Scene
   turns the strongest into point lights, so that rocks and units beside them catch the colour. */
const L25_HOURS = [[0, 'night'], [4.7, 'night'], [6.3, 'dawn'], [8.4, 'day'], [16.2, 'day'], [18.5, 'dusk'], [20.6, 'night'], [24, 'night']];
const L25_LOOK = {
  hive: {
    dawn: { lit: [0.96, 0.8, 0.71], shd: [0.32, 0.41, 0.62], gain: [1.24, 1.1, 0.94], az: 196, el: 24, dir: 0.85, cast: 0.85, rim: [0.5, 0.38, 0.26], mist: 0.34, shaft: 0.28, mute: 0.22, toe: [102, 101, 106], sho: [176, 168, 158], lift: [8, 12, 22], sat: 0 },
    day: { lit: [1, 0.96, 0.87], shd: [0.43, 0.5, 0.65], gain: [1.14, 1.08, 0.98], az: 149, el: 54, dir: 0.45, cast: 0, rim: [0.16, 0.13, 0.08], mist: 0.04, shaft: 0.16, mute: 0, toe: [100, 100, 101], sho: [182, 171, 154], lift: [8, 9, 14], sat: -0.06 },
    dusk: { lit: [1, 0.74, 0.47], shd: [0.29, 0.3, 0.58], gain: [1.36, 1.14, 0.84], az: 208, el: 19, dir: 0.95, cast: 0.92, rim: [0.85, 0.48, 0.2], mist: 0.1, shaft: 0.3, mute: 0.42, toe: [98, 97, 102], sho: [180, 168, 150], lift: [9, 7, 24], sat: 0 },
    night: { lit: [0.2, 0.3, 0.37], shd: [0.1, 0.15, 0.24], gain: [1.1, 1.12, 1.1], az: 226, el: 40, dir: 0.75, cast: 0.6, rim: [0.2, 0.42, 0.46], mist: 0.12, shaft: 0.08, mute: 0, toe: [112, 112, 108], sho: [168, 168, 164], lift: [5, 11, 20], sat: -0.12 },
  },
  ash: {
    dawn: { lit: [0.92, 0.8, 0.68], shd: [0.29, 0.34, 0.47], gain: [1.3, 1.17, 0.99], az: 196, el: 22, dir: 0.9, cast: 0.88, rim: [0.5, 0.42, 0.3], mist: 0.34, shaft: 0.26, mute: 0.1, toe: [102, 102, 104], sho: [182, 174, 162], lift: [9, 11, 18], sat: 0 },
    day: { lit: [0.9, 0.87, 0.86], shd: [0.36, 0.39, 0.49], gain: [1.2, 1.13, 1.05], az: 149, el: 54, dir: 0.55, cast: 0, rim: [0.18, 0.15, 0.13], mist: 0.05, shaft: 0.1, mute: 0, toe: [96, 96, 99], sho: [190, 180, 169], lift: [12, 9, 12], sat: -0.1 },
    dusk: { lit: [0.94, 0.62, 0.45], shd: [0.24, 0.24, 0.42], gain: [1.42, 1.1, 0.88], az: 210, el: 18, dir: 0.95, cast: 0.92, rim: [1, 0.42, 0.18], mist: 0.12, shaft: 0.26, mute: 0.4, toe: [103, 100, 104], sho: [186, 170, 158], lift: [14, 7, 18], sat: 0 },
    night: { lit: [0.25, 0.28, 0.38], shd: [0.13, 0.13, 0.2], gain: [1.1, 1.1, 1.12], az: 226, el: 38, dir: 0.75, cast: 0.6, rim: [0.32, 0.36, 0.48], mist: 0.1, shaft: 0.06, mute: 0, toe: [116, 112, 112], sho: [176, 168, 164], lift: [14, 7, 13], sat: -0.14 },
  },
  frost: {
    dawn: { lit: [0.95, 0.72, 0.7], shd: [0.36, 0.48, 0.8], gain: [1.1, 1.02, 0.96], az: 196, el: 20, dir: 0.85, cast: 0.8, rim: [0.5, 0.34, 0.32], mist: 0.22, shaft: 0.2, mute: 0, toe: [104, 102, 100], sho: [164, 160, 160], lift: [8, 9, 20], sat: -0.12 },
    day: { lit: [0.93, 0.915, 0.885], shd: [0.4, 0.55, 0.82], gain: [0.94, 0.945, 0.96], az: 149, el: 54, dir: 0.45, cast: 0, rim: [0.2, 0.22, 0.24], mist: 0.02, shaft: 0.05, mute: 0, toe: [100, 102, 106], sho: [152, 153, 156], lift: [4, 10, 20], sat: -0.1 },
    dusk: { lit: [0.98, 0.63, 0.44], shd: [0.34, 0.35, 0.7], gain: [1.12, 0.98, 0.84], az: 208, el: 17, dir: 0.95, cast: 0.88, rim: [0.8, 0.38, 0.18], mist: 0.1, shaft: 0.2, mute: 0, toe: [102, 100, 100], sho: [166, 156, 154], lift: [10, 6, 24], sat: -0.1 },
    night: { lit: [0.2, 0.3, 0.42], shd: [0.09, 0.145, 0.25], gain: [1.12, 1.14, 1.1], az: 226, el: 36, dir: 0.6, cast: 0.7, rim: [0.28, 0.46, 0.56], mist: 0.1, shaft: 0.05, mute: 0.3, toe: [108, 108, 106], sho: [166, 168, 166], lift: [4, 10, 20], sat: 0 },
  },
};
const L25 = { on: false, lit: [1, 1, 1], shd: [0.5, 0.5, 0.5], gain: [1, 1, 1], rim: [0, 0, 0], sun: [0, 0, 1], toe: [98, 98, 98], sho: [170, 165, 160], lift: [6, 8, 14], amb: [1, 1, 1],
  dir: 0, cast: 0, mist: 0, shaft: 0, sat: 0, mute: 0, C: [], n: 0, map: new Map(), rgb: new Map() };
for (const p in L25_LOOK) for (const h in L25_LOOK[p]) { const o = L25_LOOK[p][h], a = o.az * Math.PI / 180, e = o.el * Math.PI / 180; o.sun = h === 'day' ? V25.SUN : [Math.cos(a) * Math.cos(e), Math.sin(a) * Math.cos(e), Math.sin(e)]; }
function l25Mix3(o, a, b, f) { for (let i = 0; i < 3; i++) o[i] = a[i] + (b[i] - a[i]) * f; }

/* from atmSky, before the weather changes the light: this hour's look, and the sky colours made from it */
function l25Sky(pal, h, lit, shd, S) {
  const K = L25_LOOK[pal.deco]; L25.on = !!K; if (!K) return;
  let i = 0; while (i < L25_HOURS.length - 2 && L25_HOURS[i + 1][0] <= h) i++;
  const h0 = L25_HOURS[i][0], A = K[L25_HOURS[i][1]], B = K[L25_HOURS[i + 1][1]], f = clamp((h - h0) / (L25_HOURS[i + 1][0] - h0), 0, 1);
  for (const k of ['lit', 'shd', 'gain', 'rim', 'toe', 'sho', 'lift']) l25Mix3(L25[k], A[k], B[k], f);
  for (const k of ['dir', 'cast', 'mist', 'shaft', 'sat', 'mute']) L25[k] = lerp(A[k], B[k], f);
  if (A !== B && (A === K.night || B === K.night)) { // the sun goes under before the moon is up: no direction in between, then the other one takes over
    const s = f < 0.5 ? A.sun : B.sun, d = atmSS(0, 0.6, Math.abs(2 * f - 1)); l25Mix3(L25.sun, s, s, 0); L25.dir *= d; L25.cast *= d; for (let c = 0; c < 3; c++) L25.rim[c] *= d; }
  else { l25Mix3(L25.sun, A.sun, B.sun, f); const l = Math.hypot(L25.sun[0], L25.sun[1], L25.sun[2]); for (let c = 0; c < 3; c++) L25.sun[c] /= l; }
  for (let c = 0; c < 3; c++) { lit[c] = L25.lit[c]; shd[c] = L25.shd[c]; S.sun[c] = L25.lit[c] * 255; }
  S.shaft = L25.shaft; S.mist = L25.mist;
}
/* from atmGrade */
function l25Grade() {
  if (!L25.on) return; const s = c => 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')';
  ATM.toe = s(L25.toe); ATM.sho = s(L25.sho); ATM.lift = s(L25.lift); ATM.sat = L25.sat;
}

/* the light pass: does this hour throw live shadows (they take one of the four channels of the half-size shadow buffer) */
function l25Cast() { return L25.on && LIT25.sunBaked && FX.shadows && AQ.level < 5 ? L25.cast * ATM.cloudK : 0; } // under fog or a storm there is no sun to throw one
function l25Set(gl, U, cast) {
  const on = L25.on && LIT25.sunBaked, A = ATM.lit, K = ATM.cloudK;
  gl.uniform4f(U.u('u_lk'), on ? 1 : 0, on ? L25.dir * (0.35 + 0.65 * K) : 0, cast, DN.dark); if (!on) return;
  gl.uniform3f(U.u('u_ls'), L25.sun[0], L25.sun[1], L25.sun[2]); gl.uniform3f(U.u('u_ll'), A[0], A[1], A[2]);
  const r = i => Math.min(1, L25.shd[i] / Math.max(0.02, L25.lit[i])); gl.uniform3f(U.u('u_lh'), r(0), r(1), r(2));
  const g = i => lerp(1, L25.gain[i], K); gl.uniform3f(U.u('u_lg'), g(0), g(1), g(2)); gl.uniform4f(U.u('u_lr'), L25.rim[0] * K, L25.rim[1] * K, L25.rim[2] * K, L25.mute);
}

/* ---------- light from what glows in the scene ---------- */
const L25_CELL = 150, L25_MAX = 9; // world cell in which pools of light are gathered; most point lights made from them
function l25Begin() { L25.n = 0; L25.map.clear(); }
function l25Rgb(s) { let c = L25.rgb.get(s); if (!c) { const p = s.split(','); c = [+p[0], +p[1], +p[2], 0]; c[3] = Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]); if (L25.rgb.size > 300) L25.rgb.clear(); L25.rgb.set(s, c); } return c; }
function l25Note(x, y, r, rgb, a) { // every flat pool of coloured light; pale ones (the lamp, floodlights) stay flat. Returns how much to add to the pool: in the dark, colour spills further
  if (!L25.on || r < 40 || a < 0.03) return 1; const c = l25Rgb(rgb), k0 = 1 + 0.6 * DN.dark; if (c[3] < 70) return 1;
  const k = Math.floor(x / L25_CELL) * 8192 + Math.floor(y / L25_CELL), w = Math.min(a, 1) * r * r; let o = L25.map.get(k);
  if (!o) { if (L25.n > 127) return k0; o = L25.C[L25.n] || (L25.C[L25.n] = {}); L25.n++; o.x = o.y = o.r = o.g = o.b = o.w = 0; L25.map.set(k, o); }
  o.x += x * w; o.y += y * w; o.r += c[0] * w; o.g += c[1] * w; o.b += c[2] * w; o.w += w; return k0;
}
const L25_S = (a, b) => b.w - a.w, L25_T = [];
function l25Scene() { // from g25Light, once the event lights are in: what is left of the budget goes to the strongest pools
  SKY25.amb = L25.on ? ATM.lit : null; // haze and flakes take the hour's light (08g)
  if (!L25.on || !L25.n) return; const room = Math.min(L25_MAX, LIT25.MAXL - 3 - LIT25.n); if (room < 1) return;
  L25_T.length = 0; for (let i = 0; i < L25.n; i++) L25_T.push(L25.C[i]); L25_T.sort(L25_S);
  const cut = L25_T.length > room ? L25_T[room].w : 0, nk = 0.4 + 0.6 * DN.dark; // the last one in fades out as the next comes close, so none pops
  for (let i = 0; i < room && i < L25_T.length; i++) { const o = L25_T[i], w = o.w, s = Math.min(1, (w - cut) / (0.25 * w + 1)) * Math.min(1, w / 5200), x = o.x / w, y = o.y / w; if (s < 0.03) continue;
    L25.pc[0] = o.r / w; L25.pc[1] = o.g / w; L25.pc[2] = o.b / w; lit25Light(x, y + 12, d25G(x, y) + 20, 200 + 60 * s, L25.pc, 0.85 * s * nk, false); }
}
L25.pc = [0, 0, 0];

/* ---------- the soldier's lamp ----------
   One warm cone, painted once: a bright heart, amber toward the rim, gone before its edge, and short of white everywhere. */
function l25Cone() {
  const W = 512, H = 640, c = fxCanvas(W, H), g = c.getContext('2d'), I = g.createImageData(W, H), D = I.data, wide = 0.66;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    const dy = y + 0.5 - H / 2, r = Math.hypot(x + 0.5, dy) / W, a = Math.atan2(Math.abs(dy), x + 0.5) / wide; if (r >= 1 || a >= 1) continue;
    const s = Math.pow(1 - a * a, 2.2), far = (1 - r) * (1 - r) * (1 + 1.1 * r), near = atmSS(0, 0.16, r), v = s * far * (0.45 + 0.55 * near), e = clamp(a * 0.8 + r * 0.45, 0, 1);
    D[i] = 255; D[i + 1] = 226 - 66 * e; D[i + 2] = 178 - 102 * e; D[i + 3] = 255 * Math.min(1, v); }
  g.putImageData(I, 0, 0); return c;
}
function l25Torch(lg, p, a, len, al, narrow) { // in place of g25Torch's cone while a look is on
  if (!L25.on) return false; const T = L25.cone || (L25.cone = l25Cone()); len *= 1.12; const h = len * 1.25 * narrow;
  lg.save(); lg.translate(p.x, p.y); lg.rotate(p.ang); lg.globalAlpha = Math.min(1, a * (G.world.pal.deco === 'frost' ? 0.62 : 0.88) * (al > 1 ? 1.15 : 1)); lg.drawImage(T, 0, -h / 2, len, h); lg.restore(); return true;
}
function l25TorchAir(gg, p, a, len) { // the same lamp's dust, for the glow map (g25TorchAir): amber, thin, never a white wedge
  if (!L25.on) return false; const T = L25.cone || (L25.cone = l25Cone()), h = len * 1.1;
  gg.save(); gg.translate(p.x, p.y); gg.rotate(p.ang); gg.globalAlpha = Math.min(1, a * (G.world.pal.deco === 'frost' ? 0.3 : 0.6)); gg.drawImage(T, 6, -h / 2, len, h); gg.restore(); return true;
}
