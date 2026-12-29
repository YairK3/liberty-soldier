/* Moving liquids for the 2.5D view (docs/aaa/liquid25.md): lava, acid, water, ponds and mud. WebGL renderer with the relief ground only;
   without it the still pictures in the ground tiles are what you see, so every liquid keeps the outline and the meaning the tiles give it.

   One mesh per world holds every liquid patch and never moves (liq25Build; again when a crater lowers the ground): pools and patches of water and
   mud are fans along their own outline, cracks are ribbons along their line. One draw call paints what is on screen with the planet's shader
   (liq25Draw, from t25Live, on top of the finished tiles), one more adds the light lava and acid give off to the glow map (liq25Glow).
   v_dat = kind, level, and two values that differ: pools: way from the centre in units; cracks: run along the line, place across (-1..1).
   `level` is what the kit's masks() paint at that spot; with the same noise added (hash, vn, fb of the ground shader) it gives the same shore as the tile.
   What rises from the liquid (bubbles' sparks, smoke, steam, fumes, the column a blast throws up) are ordinary fx25 particles: updateLiq25, liq25Blast.
   Looks only: what hurts is decided in 04-entities (pools) and 06e-terrain, by the same shapes as before.
   Cost: 2 draw calls, 2 textures of 1.7 MB, no allocation per frame; the pixels are those of the patches in view (about a tenth of the screen). */
const LQ25 = { off: false, w: null, M: null, z: -1, B: [], R: [], P: null, tick: 0, noise: null, wave: null, vis: [], ub: new Float32Array(24), ur: new Float32Array(48), uf: new Float32Array(6), rs: 0 };
const LQ_LAVA = 0, LQ_CRACK = 1, LQ_MUD = 2, LQ_WATER = 3, LQ_ACID = 4, LQ_POND = 5;
const liq25On = () => V25.on && !LQ25.off && !!ctx.gl && fxOn() && !!G.world && GT.w === G.world && !!LQ25_BODY[G.world.pal.deco] && t25Ready(G.world);

/* ---------- two small repeating textures ---------- */
function liq25Cell(N, n, seed) { // periodic: distance to the border between cells (F2 - F1), n cells a side
  const r = mulberry32(seed), px = [], py = [], out = new Float32Array(N * N); for (let i = 0; i < n * n; i++) { px.push(0.1 + 0.8 * r()); py.push(0.1 + 0.8 * r()); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x * n / N, v = y * n / N, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9;
    for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = (i + p + n) % n + ((j + q + n) % n) * n, d = Math.hypot(i + p + px[k] - u, j + q + py[k] - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    out[x + y * N] = b - a; }
  return out;
}
function liq25Fbm(N, n, seed, oct) { // periodic value noise, stretched to 0..1
  const out = new Float32Array(N * N); let w = 1;
  for (let o = 0; o < oct; o++, w *= 0.5) { const c = n << o, r = mulberry32(seed + o * 101), g = new Float32Array(c * c).map(() => r());
    for (let y = 0; y < N; y++) { const v = y * c / N, j = Math.floor(v), fv = v - j, b = fv * fv * (3 - 2 * fv), j0 = j * c, j1 = (j + 1) % c * c; for (let x = 0; x < N; x++) { const u = x * c / N, i = Math.floor(u), fu = u - i, a = fu * fu * (3 - 2 * fu), i1 = (i + 1) % c;
      out[x + y * N] += w * ((g[j0 + i] * (1 - a) + g[j0 + i1] * a) * (1 - b) + (g[j1 + i] * (1 - a) + g[j1 + i1] * a) * b); } } }
  let lo = 9, hi = -9; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo); return out;
}
function liq25Tex(N, f) { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), I = g.createImageData(N, N), D = I.data; for (let i = 0; i < N * N; i++) { const o = i * 4; f(i, D, o); D[o + 3] = 255; } g.putImageData(I, 0, 0); return c; }
function liq25Noise() { // R broad noise, G distance to the edge of a plate, B fine noise
  if (LQ25.noise) return LQ25.noise; const N = 512, a = liq25Fbm(N, 4, 11, 5), b = liq25Cell(N, 8, 5), c = liq25Fbm(N, 24, 77, 4);
  return LQ25.noise = liq25Tex(N, (i, D, o) => { D[o] = a[i] * 255; D[o + 1] = Math.min(1, b[i] * 1.15) * 255; D[o + 2] = c[i] * 255; });
}
function liq25Wave() { // RG slope of small waves, B the net of light they throw on the bed
  if (LQ25.wave) return LQ25.wave; const N = 256, h = liq25Fbm(N, 6, 31, 3), b = liq25Cell(N, 7, 9), at = (x, y) => h[(x & 255) + (y & 255) * N];
  return LQ25.wave = liq25Tex(N, (i, D, o) => { const x = i % N, y = (i / N) | 0; D[o] = clamp(0.5 + (at(x + 1, y) - at(x - 1, y)) * 6, 0, 1) * 255; D[o + 1] = clamp(0.5 + (at(x, y + 1) - at(x, y - 1)) * 6, 0, 1) * 255; D[o + 2] = Math.pow(clamp(1 - b[i] * 2.2, 0, 1), 2) * 255; });
}

/* ---------- the shader ---------- */
const LQ25_FS = `#version 300 es
precision highp float;
uniform sampler2D u_n, u_w; uniform float u_t, u_glow, u_day, u_rain; uniform vec3 u_sun, u_sky; uniform vec2 u_nb; uniform vec4 u_b[6], u_r[12]; uniform vec3 u_ft[2];
in vec2 v_uv; in vec4 v_dat; out vec4 o;
NOISE
vec3 N(vec2 p) { return texture(u_n, p).rgb; }
vec3 hot(float t) { return t < 0.35 ? mix(vec3(0.05, 0.012, 0.008), vec3(0.50, 0.05, 0.01), t / 0.35) : t < 0.7 ? mix(vec3(0.50, 0.05, 0.01), vec3(1.0, 0.36, 0.04), (t - 0.35) / 0.35) : mix(vec3(1.0, 0.36, 0.04), vec3(1.0, 0.88, 0.50), (t - 0.7) / 0.3); }
/* rings on the surface: u_r = x, y, age 0..1, radius it grows to. Returns the slope they add */
vec2 rings(vec2 p) { vec2 s = vec2(0); int n = int(u_nb.y); for (int i = 0; i < n; i++) { vec4 r = u_r[i]; vec2 d = p - r.xy; float l = length(d), R = 3.0 + r.w * (1.0 - (1.0 - r.z) * (1.0 - r.z)), w = 2.0 + r.w * 0.09, q = (l - R) / w; if (abs(q) < 3.0) s += d / max(l, 0.5) * sin(q * 2.6) * exp(-q * q * 0.7) * (1.0 - r.z); } return s; }
vec2 rainRings(vec2 p) { vec2 s = vec2(0); for (int k = 0; k < 2; k++) { vec2 q = p / 13.0 + float(k) * 7.3, i = floor(q); float h = hash(i + float(k) * 31.0), a = u_t * 1.15 + h * 9.0, f = fract(a), m = floor(a); vec2 c = 0.28 + 0.44 * vec2(hash(i + m * 3.0), hash(i.yx + m * 5.0 + 17.0)), d = (q - i - c) * 13.0; float l = length(d), u = (l - 5.5 * f) / 0.75; s += d / max(l, 0.4) * sin(u * 2.4) * exp(-u * u) * (1.0 - f); } return s * u_rain; }
void main() {
  vec2 p = v_uv; float kd = floor(v_dat.x + 0.5), lvl = v_dat.y, t = u_t, e = fb(p / 46.0 + 9.0) - 0.5, a = 0.0; vec3 col = vec3(0), gl = vec3(0);
BODY
  if (kd == 2.0 || kd == 3.0) for (int i = 0; i < 2; i++) { vec2 q = abs(p - u_ft[i].xy); float k = smoothstep(u_ft[i].z, u_ft[i].z + 5.0, max(q.x, q.y)); col *= k; a *= k; } // a fort's floor lies on top of mud and water
  if (u_glow > 0.5) { o = vec4(clamp(gl, 0.0, 1.0), 0.0); return; }
  o = vec4(clamp(col, 0.0, 1.0), a); // premultiplied
}`;
const LQ25_MUD = k => `  if (kd == ${LQ_MUD}.0) { // wet mud: the sky lies in its hollows and the shine wanders as it settles
    float m = smoothstep(0.34, 0.62, lvl + e * ${k}); if (m <= 0.0 || u_glow > 0.5) discard; vec3 q = N(p / 150.0 + 0.2), f = N(p / 47.0); float pud = smoothstep(0.46, 0.55, q.r * 0.75 + f.b * 0.3) * m;
    vec2 n = (texture(u_w, p / 95.0 + t * vec2(0.006, 0.004)).rg + texture(u_w, p / 41.0 - t * vec2(0.005, 0.007)).rg - 1.0) * (0.35 + 0.5 * (1.0 - pud)) + rings(p) * pud * 0.6 + rainRings(p) * pud;
    vec3 nn = normalize(vec3(n + (f.b - 0.5) * 0.5 * (1.0 - pud), 1.0)), hv = normalize(u_sun + vec3(0.0, 0.574, 0.819)); float sp = pow(max(dot(nn, hv), 0.0), 26.0) * m * (0.35 + 0.65 * pud) * u_day, sk = pud * (0.30 + 0.9 * clamp(n.y + 0.2, 0.0, 1.0));
    a = pud * 0.58; col = vec3(0.050, 0.036, 0.024) * a + u_sky * sk * 0.52 + vec3(1.0, 0.93, 0.80) * sp * 1.1; }
`;
const LQ25_BODY = {
  ash: LQ25_MUD('0.9') + `  if (kd < 1.5) {
    float crack = kd, lv = lvl + e * 0.2 + (vn(p / 5.0) - 0.5) * 0.08, cover = smoothstep(0.43, 0.50, lv), dep = smoothstep(0.50, 0.92, lv); if (cover <= 0.0) discard;
    vec3 a1, a2, b1; float ps = 0.0; // plates carried by the flow; a pool turns slowly round itself, seen through two copies that take turns so nothing smears
    if (crack < 0.5) { vec2 c = v_dat.zw, v = vec2(-c.y, c.x) * 0.075 + vec2(2.6, 1.4) + c * 0.03; float f1 = fract(t * 0.07), f2 = fract(t * 0.07 + 0.5), k = abs(2.0 * f1 - 1.0); vec2 q1 = p - v * (f1 - 0.5) * 14.3, q2 = p - v * (f2 - 0.5) * 14.3 + 71.0; a1 = mix(N(q1 / 118.0), N(q2 / 118.0), k); a2 = mix(N(q1 / 47.0 + 0.4), N(q2 / 47.0 + 0.4), k); b1 = mix(N((q1 + vec2(-0.7, 0.5)) / 47.0 + 0.4), N((q2 + vec2(-0.7, 0.5)) / 47.0 + 0.4), k); }
    else { vec2 q = vec2(v_dat.z - t * 6.5, v_dat.w * 9.0) + p * 0.15; a1 = N(q / 104.0); a2 = N(q / 41.0 + 0.4); b1 = N((q + vec2(-0.6, 0.4)) / 41.0 + 0.4); float w = fract((v_dat.z - t * 46.0) / 250.0) - 0.5; ps = exp(-w * w * 60.0); }
    float slow = N(p / 260.0 + t * vec2(0.006, -0.004)).r, open = smoothstep(0.58, 0.86, dep * 0.42 + slow * 0.55 + ps * 0.16), wd = 0.05 + 0.17 * dep + 0.24 * open; // where the skin is thin the plates draw apart and split
    float m = max(1.0 - smoothstep(wd * 0.45, wd, a1.g), (1.0 - smoothstep(0.0, wd * 0.8, a2.g)) * (0.45 + 0.5 * open)), tt = m * (0.60 + 0.26 * open) + open * 0.16 * a1.r + ps * (0.05 + 0.30 * m) + (1.0 - smoothstep(0.50, 0.60, lv)) * 0.28;
    for (int i = 0; i < int(u_nb.x); i++) { vec4 b = u_b[i]; vec2 d = p - b.xy; float l = length(d) / b.w; if (l < 1.3) { float R = 0.35 + 0.65 * b.z; tt = mix(tt, 0.42 + 0.5 * b.z * (1.0 - l * 0.5) + 0.35 * smoothstep(0.24, 0.0, abs(l - R)), smoothstep(R + 0.12, R - 0.05, l)); } }
    tt = clamp(tt, 0.0, 1.0); float lit = 0.62 + (a2.b - b1.b) * 5.0; vec3 crust = vec3(0.105, 0.080, 0.074) * clamp(lit, 0.2, 1.7) * (0.6 + 0.7 * a1.b) * (0.55 + 0.6 * smoothstep(0.1, 0.5, a1.g)) + vec3(0.10, 0.018, 0.004) * dep * (1.0 - m);
    float h = smoothstep(0.10, 0.36, tt); a = cover; col = mix(crust, hot(tt) * 1.08, h) * a; gl = hot(tt) * h * a * (0.40 + 0.35 * ps + 0.25 * tt); }
`,
  hive: LQ25_MUD('0.6') + `  if (kd == ${LQ_WATER}.0) {
    float lv = lvl + e * 0.10 + (vn(p / 7.0) - 0.5) * 0.05, in_ = smoothstep(0.455, 0.49, lv), dep = smoothstep(0.48, 0.92, lv); if (in_ <= 0.0 || u_glow > 0.5) discard;
    vec2 w1 = texture(u_w, p / 150.0 + t * vec2(0.013, 0.007)).rg, w2 = texture(u_w, p / 57.0 + vec2(0.3, 0.1) - t * vec2(0.012, 0.021)).rg, n = (w1 - 0.5) * 0.85 + (w2 - 0.5) * 0.65; n *= 0.45 + 0.55 * dep; n += rings(p) * 0.75 + rainRings(p) * 0.8;
    vec3 nn = normalize(vec3(n, 1.0)), hv = normalize(u_sun + vec3(0.0, 0.574, 0.819)); float hd = max(dot(nn, hv), 0.0), sp = smoothstep(0.985, 0.999, hd) * 1.3 + pow(hd, 34.0) * 0.30, sky = 0.13 + 0.95 * clamp(n.y * 0.9 + n.x * 0.35, 0.0, 1.0);
    float cs = texture(u_w, p / 84.0 + n * 0.10 + t * 0.012).b * texture(u_w, p / 63.0 - n * 0.08 - t * 0.010 + 0.4).b; // light on the bed
    a = in_ * mix(0.10, 0.82, dep); vec3 body = mix(vec3(0.085, 0.215, 0.185), vec3(0.020, 0.085, 0.095), smoothstep(0.1, 0.85, dep));
    float br = N(p / 34.0 + t * vec2(0.004, 0.003)).b, lap = fract(t * 0.13 + e * 1.3), sh = lv - (0.485 + 0.010 * sin(t * 1.1 + e * 26.0)), f1 = (1.0 - smoothstep(0.004, 0.034, abs(sh))) * smoothstep(0.30, 0.55, br), f2 = (1.0 - smoothstep(0.0, 0.018, abs(lv - mix(0.66, 0.50, lap)))) * sin(lap * 3.1416) * smoothstep(0.42, 0.62, br);
    float foam = clamp(f1 * 0.72 + f2 * 0.55, 0.0, 0.9) * in_; col = body * a + (u_sky * sky * (0.30 + 0.35 * dep) + vec3(1.0, 0.95, 0.82) * sp * u_day + vec3(0.62, 0.72, 0.46) * cs * (1.0 - dep) * 0.55 * u_day) * in_;
    col = mix(col, vec3(0.86, 0.89, 0.83), foam); a = max(a, foam); }
  else if (kd == ${LQ_ACID}.0) {
    float lv = lvl + e * 0.2 + (vn(p / 5.0) - 0.5) * 0.08, cover = smoothstep(0.49, 0.535, lv), dep = smoothstep(0.52, 0.95, lv); if (cover <= 0.0) discard;
    vec2 q = p / 92.0, g = vec2(N(q + t * vec2(0.021, 0.013)).r, N(q * 1.3 + 0.5 - t * vec2(0.017, 0.024)).r) - 0.5; vec3 s1 = N(q * 0.9 + g * 0.55 + t * vec2(0.0, 0.012)), s2 = N(q * 2.1 - g * 0.5 - t * 0.016); float sw = smoothstep(0.25, 0.80, s1.r * 0.62 + s2.b * 0.42 + g.x * 0.5);
    col = mix(vec3(0.26, 0.135, 0.010), vec3(0.80, 0.50, 0.045), sw); col = mix(col, vec3(1.0, 0.83, 0.24), smoothstep(0.72, 0.98, sw)); col *= 0.80 + 0.30 * (1.0 - dep);
    float froth = 0.0; for (int k = 0; k < 2; k++) { float z = k == 0 ? 8.5 : 5.0; vec2 c = p / z + float(k) * 4.7 + g * 0.6, i = floor(c); float h = hash(i + float(k) * 13.0), f = fract(t * (0.35 + 0.4 * h) + h * 7.0); if (h > 0.45) { vec2 d = c - i - 0.5 - (vec2(hash(i + 3.0), hash(i + 8.0)) - 0.5) * 0.4; float R = 0.30 * sqrt(f), l = length(d); if (f < 0.9) { float r = smoothstep(0.10, 0.0, abs(l - R)) * step(0.05, R); froth = max(froth, r * 0.6 + smoothstep(0.10, 0.02, length(d + vec2(R * 0.4, R * 0.35))) * 0.9 * step(0.16, R)); } else froth = max(froth, smoothstep(0.08, 0.0, abs(l - 0.3 - (f - 0.9) * 2.0)) * (1.0 - f) * 7.0); } } // bubbles rise, swell and pop
    float edge = (1.0 - smoothstep(0.54, 0.60, lv + (N(p / 24.0 + t * 0.01).b - 0.5) * 0.10)); froth = max(froth, edge * 0.75);
    col = mix(col, vec3(1.0, 0.92, 0.55), clamp(froth, 0.0, 0.85)); vec2 n = texture(u_w, p / 60.0 + g * 0.2 + t * 0.01).rg - 0.5 + rings(p); col += vec3(1.0, 0.95, 0.7) * pow(max(dot(normalize(vec3(n * 1.1, 1.0)), normalize(u_sun + vec3(0.0, 0.574, 0.819))), 0.0), 40.0) * 0.45 * u_day;
    for (int i = 0; i < int(u_nb.x); i++) { vec4 b = u_b[i]; vec2 d = p - b.xy; float l = length(d) / b.w, R = 0.3 + 0.7 * b.z; if (l < R + 0.1) { float dm = sqrt(max(0.0, 1.0 - l * l / (R * R))); col = mix(col, vec3(0.92, 0.66, 0.10) * (0.55 + 0.6 * dm) + smoothstep(0.35, 0.0, length(d / b.w + vec2(R * 0.35))) * 0.8, 0.85) + smoothstep(0.14, 0.0, abs(l - R)) * 0.35; } }
    a = cover * mix(0.80, 1.0, dep); col *= a; gl = vec3(0.95, 0.60, 0.08) * (0.10 + 0.34 * sw * sw + 0.25 * froth) * cover; }
`,
  frost: `  { float lv = lvl + e * 0.12, cover = smoothstep(0.69, 0.76, lv), dep = smoothstep(0.76, 1.02, lv); if (cover <= 0.0) discard;
    float sw = sin(t * 0.55 + p.x * 0.045 + p.y * 0.03) * 0.5 + sin(t * 0.38 - p.x * 0.028 + p.y * 0.055 + 1.7) * 0.5; vec2 n = (texture(u_w, p / 170.0 + t * vec2(0.007, 0.005)).rg - 0.5) * 0.7 + (texture(u_w, p / 64.0 - t * vec2(0.008, 0.005)).rg - 0.5) * 0.45 + rings(p) * 0.8;
    vec3 nn = normalize(vec3(n + vec2(0.05, 0.12) * sw, 1.0)); float sky = 0.10 + 0.8 * clamp(n.y + 0.12 + 0.10 * sw, 0.0, 1.0), sp = smoothstep(0.980, 0.998, dot(nn, normalize(u_sun + vec3(0.0, 0.574, 0.819))));
    vec3 wa = mix(vec3(0.045, 0.200, 0.250), vec3(0.006, 0.040, 0.066), dep) + u_sky * sky * 0.42 + vec3(1.0, 0.96, 0.88) * sp * 0.8 * u_day;
    vec2 c = v_dat.zw, v = vec2(-c.y, c.x) * 0.018 + vec2(0.5, 0.2); float f1 = fract(t * 0.03), f2 = fract(t * 0.03 + 0.5), k = smoothstep(0.35, 0.65, abs(2.0 * f1 - 1.0)); vec2 bob = vec2(sin(t * 0.5), cos(t * 0.41)) * 1.1, q1 = p + bob - v * (f1 - 0.5) * 33.0, q2 = p + bob - v * (f2 - 0.5) * 33.0 + 53.0; // floes: rock on the swell and wander round
    vec3 i1 = mix(N(q1 / 165.0), N(q2 / 165.0), k), i2 = mix(N(q1 / 60.0), N(q2 / 60.0), k); float have = smoothstep(0.50, 0.44, dep * 0.62 - 0.03 + (i1.r - 0.5) * 0.5), ed = 0.09 + 0.25 * dep, ice = smoothstep(ed, ed + 0.05, i1.g) * have; float wet = smoothstep(ed - 0.09, ed, i1.g) * have * (1.0 - ice);
    vec3 fl = mix(vec3(0.52, 0.68, 0.76), vec3(0.90, 0.95, 0.98), smoothstep(ed, ed + 0.22, i1.g)) * (0.80 + 0.30 * i2.b) * (0.96 + 0.05 * sw); wa = mix(wa, vec3(0.10, 0.42, 0.50), wet * 0.65);
    a = cover; col = mix(wa, fl, ice) * a; gl = vec3(0.02, 0.10, 0.13) * (1.0 - ice) * dep * cover; }
`,
};
const LQ25_SRC = {};
function liq25Src(d) { // the ground shader's own noise in front, so the shores agree with the tiles
  if (LQ25_SRC[d]) return LQ25_SRC[d]; const A = T25_FS_A, i = A.indexOf('float hash('), j = A.indexOf('struct Mat'); return LQ25_SRC[d] = LQ25_FS.replace('NOISE', A.slice(i, j)).replace('BODY', LQ25_BODY[d]);
}

/* ---------- the mesh ---------- */
function liq25Outline(o, R) { // the closed curve smoothBlob draws, as points relative to the centre at radius 1
  const E = o.edge, n = E.length, out = [], P = i => { const a = (i % n) / n * TAU; return [Math.cos(a) * R * E[i % n], Math.sin(a) * R * E[i % n]]; };
  for (let i = 0; i < n; i++) { const a = P((i + n - 1) % n), b = P(i), c = P(i + 1), x0 = (a[0] + b[0]) / 2, y0 = (a[1] + b[1]) / 2, x2 = (b[0] + c[0]) / 2, y2 = (b[1] + c[1]) / 2; for (let k = 0; k < 6; k++) { const t = k / 6, u = 1 - t; out.push([u * u * x0 + 2 * u * t * b[0] + t * t * x2, u * u * y0 + 2 * u * t * b[1] + t * t * y2]); } }
  return out;
}
function liq25Hidden(w, x, y, z) { // does higher ground nearer to the camera cover this spot
  const K = T25R.K, y0 = y - z * K; for (let q = y + 6; q < y + 72; q += 6) if (q - t25At(w, x, q) * K < y0 - 3) return true; return false;
}
function liq25Build(w) {
  const V = [], I = [], S = LQ25.P = [], deco = w.pal.deco, K = T25R.K; let nv = 0; const vert = (x, y, z, a, b, c, d) => { V.push(x, y - z * K, x, y, a, b, c, d); return nv++; };
  const blob = (o, R, kind, f0, step, amp, n) => { // the masks draw n shrinking copies of the outline, each adds amp: level = linear in the radius
    const C = liq25Outline(o, R), z = t25At(w, o.x, o.y), rings = [[f0 - (n - 1) * step, n * amp], [f0 - (n - 1) * step * 0.55, (1 + (n - 1) * 0.55) * amp], [f0 - (n - 1) * step * 0.12, (1 + (n - 1) * 0.12) * amp]], c0 = vert(o.x, o.y, z, kind, n * amp, 0, 0); let prev = null; const m = C.length;
    for (const [f, l] of rings) { const row = C.map(([x, y]) => vert(o.x + x * f, o.y + y * f, z, kind, l, x * f, y * f)); for (let i = 0; i < m; i++) { const j = (i + 1) % m; if (prev) I.push(prev[i], row[i], row[j], prev[i], row[j], prev[j]); else I.push(c0, row[i], row[j]); } prev = row; }
    S.push({ x: o.x, y: o.y, z, r: R, k: kind, o, t: Math.random() * 3 }); };
  for (const t of w.terr || []) if (t.k === 'mud') blob(t, t.R, LQ_MUD, 1.2, 0.05, 0.1, 10); else if (t.k === 'water' && deco === 'hive') blob(t, t.R, LQ_WATER, 1.3, 0.052, 0.072, 14);
  for (const p of w.pools) blob(p, p.r, deco === 'ash' ? LQ_LAVA : deco === 'hive' ? LQ_ACID : LQ_POND, 1.5, 0.075, 0.085, 12);
  if (deco === 'ash') w.cracks.forEach((cr, ci) => { let off = ci * 77; for (const q of gkCrackShape(cr)) { let s = off, pa = -1; off += 31;
    for (let j = 0; j < q.n; j++) { const x = q.l[j * 2], y = q.l[j * 2 + 1]; if (j) s += Math.hypot(x - q.l[j * 2 - 2], y - q.l[j * 2 - 1]); const z = t25At(w, x, y), hd = liq25Hidden(w, x, y, z), hw = q.hw[j] * 2.1 + 0.5, l = hd ? 0 : 0.36 + 0.5 * Math.min(1, q.hw[j] / 1.6), v = [];
      for (const [u, lk] of [[-1, 0.42], [-0.62, 1], [0.62, 1], [1, 0.42]]) { const X = x + q.nx[j] * hw * u, Y = y + q.ny[j] * hw * u; v.push(vert(X, Y, hd ? z : t25At(w, X, Y), LQ_CRACK, l * lk, s, u)); }
      if (pa >= 0) for (let k = 0; k < 3; k++) I.push(pa + k, v[k], v[k + 1], pa + k, v[k + 1], pa + k + 1); pa = v[0]; } }
    S.push({ x: cr.x, y: cr.y, z: 0, r: cr.r, k: LQ_CRACK, o: cr, t: Math.random() * 2, off: ci * 77 }); });
  const M = LQ25.M || (LQ25.M = { v: null, i: null, n: 0, ver: 0 }); M.v = new Float32Array(V); M.i = new Uint16Array(I); M.n = nv < 65535 ? I.length : 0; M.ver++; LQ25.uf.fill(-1e6); let f = 0; for (const q of w.outposts || []) if (q.k === 'fort' && f < 2) LQ25.uf.set([q.x, q.y, q.R + 4], f++ * 3); LQ25.w = w; LQ25.z = w.h25 ? w.h25.craters.length : 0;
}
function liq25Ready(w) { if (LQ25.w !== w) { LQ25.B.length = LQ25.R.length = 0; liq25Build(w); } else if (w.h25 && w.h25.craters.length !== LQ25.z && G.t - (LQ25.rt || 0) > 0.3) { LQ25.rt = G.t; liq25Build(w); } } // dug ground: the liquid lies lower

/* ---------- drawing ---------- */
function liq25Mesh(g, glow) {
  const w = G.world, U = LQ25, day = 1 - DN.dark; let n = 0; for (const b of U.B) { if (n >= 6) break; const o = n++ * 4; U.ub[o] = b.x; U.ub[o + 1] = b.y; U.ub[o + 2] = Math.min(1, b.t / b.life); U.ub[o + 3] = b.r; }
  let m = 0; const ring = (x, y, a, r) => { if (m >= 12) return; const o = m++ * 4; U.ur[o] = x; U.ur[o + 1] = y; U.ur[o + 2] = a; U.ur[o + 3] = r; };
  for (const q of U.R) ring(q.x, q.y, q.t / q.life, q.r); for (let i = TERR.ripples.length; i-- > 0 && m < 12;) { const q = TERR.ripples[i]; if (inView(q.x, q.y, 30)) ring(q.x, q.y, q.t / q.max, 24); }
  const wet = Math.max(TERR.rainK || 0, G.hz && G.hz.k === 'acidrain' && G.hz.on > 0 ? 1 : 0);
  return GLX.mesh(g, U.M, liq25Src(w.pal.deco), [['u_n', liq25Noise(), 'rep'], ['u_w', liq25Wave(), 'rep']], (gl, P) => { gl.uniform1f(P.u('u_t'), G.t % 5000); gl.uniform1f(P.u('u_glow'), glow ? 1 : 0); gl.uniform1f(P.u('u_day'), day); gl.uniform1f(P.u('u_rain'), wet); gl.uniform3f(P.u('u_sun'), V25.SUN[0], V25.SUN[1], V25.SUN[2]); gl.uniform3f(P.u('u_sky'), 0.62, 0.72, 0.80); gl.uniform2f(P.u('u_nb'), n, m); gl.uniform4fv(P.u('u_b'), U.ub); gl.uniform4fv(P.u('u_r'), U.ur); gl.uniform3fv(P.u('u_ft'), U.uf); }, glow);
}
function liq25Seen(w) { let any = false; for (const s of LQ25.P) { s.on = inView(s.x, s.y - s.z * T25R.K, s.r * 1.4); if (s.on) any = true; } return any; }
function liq25Draw(w) { if (!liq25On()) return; liq25Ready(w); if (LQ25.any = liq25Seen(w)) liq25Mesh(ctx, false); }
function liq25Glow(g) { if (liq25On() && LQ25.w === G.world && LQ25.any) liq25Mesh(g, true); }
const liq25EmK = () => liq25On() && G.world.pal.deco !== 'frost' ? 0.4 : 1; // the tiles' own still glow steps back for the moving one
function liq25Lights(L, w, vis) { // the pulses in the cracks carry their light along
  if (!liq25On() || LQ25.w !== w) return; for (const s of LQ25.P) { if (!s.on) continue;
    if (s.k === LQ_CRACK) { const q = gkCrackShape(s.o)[0], len = q.len || (q.len = liq25Len(q)), u = ((G.t * 46 - s.off) % 250 + 375) % 250; for (let d = u; d < len; d += 250) { const j = Math.min(q.n - 1, (d / len * q.n) | 0), x = q.l[j * 2], y = q.l[j * 2 + 1]; L(x, y - t25At(w, x, y) * T25R.K, 120, '255,130,45', 0.45); } }
    else if (s.k === LQ_LAVA) L(s.x, s.y - s.z * T25R.K, s.r * 4.4, '255,110,40', 0.18 + 0.07 * Math.sin(G.t * 1.9 + s.x) + 0.05 * Math.sin(G.t * 4.7 + s.y)); }
}
function liq25Len(q) { let s = 0; for (let j = 1; j < q.n; j++) s += Math.hypot(q.l[j * 2] - q.l[j * 2 - 2], q.l[j * 2 + 1] - q.l[j * 2 - 1]); return s; }

/* ---------- what lives on it ---------- */
function liq25Ring(x, y, r, life) { const R = LQ25.R; if (R.length > 7) R.shift(); R.push({ x, y, r, t: 0, life }); }
function updateLiq25(dt) {
  if (!liq25On() || !LQ25.P || LQ25.w !== G.world) return; const w = G.world, U = LQ25, fx = fx25On() && !!FX25.A;
  for (let i = U.R.length; i-- > 0;) if ((U.R[i].t += dt) >= U.R[i].life) U.R.splice(i, 1);
  for (let i = U.B.length; i-- > 0;) { const b = U.B[i]; if ((b.t += dt) < b.life) continue; U.B.splice(i, 1); liq25Pop(b, fx); }
  for (const s of U.P) { if (!s.on || (s.t -= dt) > 0) continue; const a = Math.random() * TAU, d = Math.sqrt(Math.random()), x = s.x + Math.cos(a) * d * s.r * 0.5, y = s.y + Math.sin(a) * d * s.r * 0.5;
    if (s.k === LQ_LAVA || s.k === LQ_ACID) { s.t = s.k === LQ_LAVA ? rand(0.5, 1.5) : rand(0.35, 1); if (U.B.length < 6) U.B.push({ x, y, t: 0, life: rand(0.5, 1), r: rand(4, 9), k: s.k }); if (!fx) continue;
      if (s.k === LQ_LAVA) { const q = fx25Puff(x, y, 4, rand(-4, 4), rand(-4, 4), rand(14, 24), rand(2.6, 4), 8, rand(26, 42), 34, 28, 27, 0.26); q.wind = 1; q.fin = 0.3; q.fout = 0.3; if (Math.random() < 0.6) fx25Ember(x, y, 3, s.r * 0.4, 34, rand(0.8, 1.7)); }
      else { const q = fx25Puff(x, y, 3, rand(-4, 4), rand(-4, 4), rand(10, 20), rand(2.2, 3.4), 7, rand(24, 38), 205, 178, 82, 0.20); q.wind = 1; q.fin = 0.3; q.fout = 0.3; q.fill = 0.4; } }
    else if (s.k === LQ_POND) { s.t = rand(0.35, 0.8); if (Math.random() < 0.3) liq25Ring(x, y, rand(10, 18), 1.8); if (fx) { const q = fx25Puff(x, y, 2, rand(-5, 5), rand(-4, 4), rand(8, 16), rand(2.5, 4), 9, rand(30, 48), 196, 218, 232, 0.17); q.wind = 0.8; q.fin = 0.35; q.fout = 0.35; q.fill = 0.6; } }
    else if (s.k === LQ_CRACK) { s.t = rand(0.12, 0.35); if (!fx) continue; const Q = gkCrackShape(s.o), q = Q[(Math.random() * Q.length) | 0], j = (Math.random() * q.n) | 0, X = q.l[j * 2], Y = q.l[j * 2 + 1]; if (q.hw[j] < 2 || !inView(X, Y, 0)) continue; if (Math.random() < 0.7) fx25Ember(X, Y, 2, 3, 30, rand(0.7, 1.5)); if (Math.random() < 0.35) { const m = fx25Puff(X, Y, 3, rand(-3, 3), rand(-3, 3), rand(12, 20), rand(2, 3.2), 5, rand(16, 28), 36, 30, 28, 0.22); m.wind = 1; m.fin = 0.3; m.fout = 0.3; } }
    else if (s.k === LQ_WATER) { s.t = rand(1.2, 3.5); liq25Ring(x, y, rand(9, 16), 1.6); } // something under the surface
    else s.t = 9; }
  if ((U.tick -= dt) <= 0) { U.tick = 0.22; let n = 0; for (const a of G.aliens) if (!a.d.fly && !a.under && Math.abs(a.vx || 0) + Math.abs(a.vy || 0) > 25 && inView(a.x, a.y, 0)) { const t = terrAt(a.x, a.y); if (t && t.k === 'water') { ripple(a.x, a.y, 4); if (++n > 3) break; } } } // what wades through leaves rings too
}
function liq25Pop(b, fx) {
  if (b.k === LQ_ACID) { liq25Ring(b.x, b.y, 14, 0.8); if (fx) for (let i = 0; i < 4; i++) liq25Drop(b.x, b.y, rand(18, 46), rand(50, 110), 1.1, 240, 186, 60); return; }
  liq25Ring(b.x, b.y, 12, 0.6); if (!fx) return; for (let i = 0; i < 7; i++) { const a = Math.random() * TAU, v = rand(12, 55), q = fx25P(FX25_STREAK, b.x, b.y, 3, Math.cos(a) * v, Math.sin(a) * v, rand(70, 170), rand(0.4, 0.8), 1.5, 0.6); q.g = 170; q.b = 70; q.grav = 330; q.str = 0.05; q.fout = 0.4; } fx25Light(b.x, b.y, 8, 90, 255, 140, 50, 0.55, 0.16);
}
function liq25Drop(x, y, v, up, s, r, g, b) { const a = Math.random() * TAU, q = fx25P(FX25_DROP, x + Math.cos(a) * 3, y + Math.sin(a) * 3, 2, Math.cos(a) * v, Math.sin(a) * v, up, 2, s, s * 0.8); q.r = r; q.g = g; q.b = b; q.a = 0.9; q.grav = 420; q.str = 0.035; q.fout = 0.9; return q; }
function liq25At(w, x, y) { // the liquid at a spot, or null
  for (const p of w.pools) if (d2(x, y, p.x, p.y) < (p.r + 8) ** 2) return w.pal.deco === 'ash' ? LQ_LAVA : w.pal.deco === 'hive' ? LQ_ACID : LQ_POND;
  const t = terrAt(x, y); if (t && t.k !== 'snow') return t.k === 'water' ? LQ_WATER : LQ_MUD;
  if (w.pal.deco === 'ash') for (const c of w.cracks) if (Math.abs(x - c.x) < c.r && Math.abs(y - c.y) < c.r) for (const q of gkCrackShape(c)) for (let j = 0; j < q.n; j += 2) if (q.hw[j] > 1.6 && d2(x, y, q.l[j * 2], q.l[j * 2 + 1]) < 196) return LQ_CRACK;
  return null;
}
const LQ25_COL = [[255, 120, 30], [255, 120, 30], [84, 58, 38], [196, 216, 210], [232, 178, 58], [186, 214, 224]];
function liq25Blast(x, y, r) { // explode(): a blast in liquid throws up a column of it
  if (!liq25On() || !fx25On()) return; const k = liq25At(G.world, x, y); if (k == null) return; fx25Ready();
  const C = LQ25_COL[k], lava = k < 2, S = Math.min(1.7, r / 80), wet = k >= 3; if (k !== LQ_CRACK) { liq25Ring(x, y, r * 1.5, 1.5); if (r > 40) liq25Ring(x, y, r * 0.8, 1.1); }
  if (k === LQ_MUD) for (let i = 0; i < 12; i++) { const a = i * 2.4, v = rand(8, 44) * S, q = fx25P(FX25_DIRT, x + Math.cos(a) * 9 * S, y + Math.sin(a) * 9 * S, 2, Math.cos(a) * v, Math.sin(a) * v, (170 + 28 * i) * S, rand(0.9, 1.4), rand(8, 13) * S, rand(15, 24) * S); q.r = C[0]; q.g = C[1]; q.b = C[2]; q.a = 0.9; q.grav = 560; q.str = 0.15; q.len = 34 * S; q.fout = 0.5; q.delay = rand(0, 0.07); }
  else for (let i = 0, n = Math.round(46 * S); i < n; i++) { // a crown of long jets round the blast, higher than its fire, and a thick stem in front
    const stem = i % 3 === 0, a = i * 2.4, R = (stem ? 0.12 : 0.42) * r, v = stem ? rand(5, 26) : rand(50, 120) * S, sz = stem ? rand(7, 12) * S : rand(3.5, 7) * S, q = fx25P(FX25_DROP, x + Math.cos(a) * R, y + Math.sin(a) * R + r * 0.34, 2, Math.cos(a) * v, Math.sin(a) * v, (stem ? rand(330, 620) : rand(260, 430)) * S, 2, sz, sz * 0.6), l = rand(0.82, 1.12);
    q.r = C[0] * l; q.g = C[1] * l; q.b = C[2] * l; q.a = stem ? 0.62 : 0.8; q.grav = 700; q.str = 0.17; q.fout = 0.7; q.delay = rand(0, 0.09); q.fill = 0.4; }
  for (let i = 0, n = Math.round(34 * S); i < n; i++) { if (lava) { const a = Math.random() * TAU, v = rand(30, 190) * S, q = fx25P(FX25_ROCK, x, y, 4, Math.cos(a) * v, Math.sin(a) * v, rand(160, 460) * S, rand(1.4, 2.4), 0, 0); q.s0 = q.s1 = rand(1.6, 4); q.grav = 640; q.spin = rand(-9, 9); q.hot = 1; q.r = 60; q.g = 40; q.b = 34; q.fout = 0.8; q.trail = i % 6 ? 0 : 6; } else liq25Drop(x, y, rand(20, 170) * S, rand(130, 430) * S, rand(1.1, 2.6), C[0], C[1], C[2]); }
  if (wet) for (let i = 0; i < 9; i++) { const a = i * 0.7, q = fx25Puff(x + Math.cos(a) * r * 0.45, y + Math.sin(a) * r * 0.45 + r * 0.3, 6, Math.cos(a) * 60 * S, Math.sin(a) * 60 * S, rand(20, 90) * S, rand(1, 1.8), 10 * S, rand(34, 52) * S, C[0], C[1], C[2], 0.5); q.drag = 2.4; q.wind = 0.8; q.fin = 0.05; q.fout = 0.15; q.fill = 0.5; }
  if (lava) fx25Light(x, y, 20, 330 * S, 255, 130, 40, 1.2, 0.7, true);
}
