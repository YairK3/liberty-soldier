/* ===================== texpack: painted sheets as BC7 on the graphics card, a quarter of the memory =====================
   TexPack(gl) returns an encoder for that WebGL2 context, or null where the card has no BC7 (EXT_texture_compression_bptc; every
   desktop GPU and every Mac has it, and ANGLE offers it on Metal). It works on the GPU only: a shader turns each 4x4 block of an RGBA8 texture into
   one 128-bit BC7 block in an RGBA32UI target, which goes through a pixel buffer into the compressed texture. Nothing is read
   back, so nothing waits. The caller deletes the RGBA8 texture afterwards. Users: GLX (js/08z-gl.js, a slice of a sheet per
   frame) and the ground materials (js/07o-terrain25.js, texture arrays).

   Per block the shader fits mode 6 (one line through RGBA, 16 steps). Blocks that this doesn't meet closely (two materials, an
   outline, colour that doesn't follow the alpha) also try two lines with one of the 64 splits of the block (mode 1, 3 or 7) and
   colour and alpha apart (mode 5), and the closest one is kept. */
const TEXPACK_VS = '#version 300 es\nvoid main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }';
const TEXPACK_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D u_src; uniform int u_lod; uniform ivec2 u_org; uniform bool u_srgb; // u_org: the block at the target's corner
out uvec4 o;
const float W4[16] = float[16](0., 4., 9., 13., 17., 21., 26., 30., 34., 38., 43., 47., 51., 55., 60., 64.);
const float W3[8] = float[8](0., 9., 18., 27., 37., 46., 55., 64.);
const float W2[4] = float[4](0., 21., 43., 64.);
const uint PART[64] = uint[64](52428u, 34952u, 61166u, 60616u, 51328u, 65260u, 65224u, 60544u, 51200u, 65516u, 65152u, 59392u, 65512u, 65280u, 65520u, 61440u, 63248u, 142u, 28928u, 2254u, 140u, 29456u, 12544u, 36046u, 2188u, 12560u, 26214u, 13932u, 6120u, 4080u, 29070u, 14748u, 43690u, 61680u, 23130u, 13260u, 15420u, 21930u, 38550u, 42330u, 29646u, 5064u, 12876u, 15324u, 27030u, 49980u, 39270u, 1632u, 626u, 1252u, 20032u, 10016u, 51510u, 37740u, 14790u, 25500u, 37686u, 40134u, 33150u, 59160u, 52464u, 4044u, 30532u, 60962u);
const int ANCH[64] = int[64](15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 2, 8, 2, 2, 8, 8, 15, 2, 8, 2, 2, 8, 8, 2, 2, 15, 15, 6, 8, 2, 8, 15, 15, 2, 8, 2, 2, 2, 15, 15, 6, 6, 2, 6, 8, 15, 15, 2, 2, 15, 15, 15, 15, 15, 2, 2, 15);
vec4 P[16];
uvec4 B; int bp;
void put(uint v, int n) { int w = bp >> 5, s = bp & 31; B[w] |= v << s; if (s + n > 32) B[w + 1] |= v >> (32 - s); bp += n; }
float sq(vec4 d) { return dot(d, d); }
bool in1(uint m, int i) { return ((m >> i) & 1u) != 0u; }

// the direction in which the texels of a set spread most, from their covariance (rows a b c d)
vec4 mainAxis(vec4 a, vec4 b, vec4 c, vec4 d, int n) {
  vec4 v = a; float m = a.x; if (b.y > m) { m = b.y; v = b; } if (c.z > m) { m = c.z; v = c; } if (d.w > m) { m = d.w; v = d; }
  if (m < 1e-4) return vec4(0.0);
  for (int k = 0; k < n; k++) { v /= max(max(abs(v.x), abs(v.y)), max(abs(v.z), abs(v.w))) + 1e-9; v = vec4(dot(a, v), dot(b, v), dot(c, v), dot(d, v)); }
  return v / (length(v) + 1e-9);
}
void fitLine(uint mask, vec4 ch, out vec4 e0, out vec4 e1) { // ch: the channels that count
  vec4 mu = vec4(0.0); float n = 0.0;
  for (int i = 0; i < 16; i++) if (in1(mask, i)) { mu += P[i]; n += 1.0; }
  mu = mu * ch / n;
  vec4 a = vec4(0.0), b = a, c = a, d = a;
  for (int i = 0; i < 16; i++) if (in1(mask, i)) { vec4 q = P[i] * ch - mu; a += q * q.x; b += q * q.y; c += q * q.z; d += q * q.w; }
  vec4 v = mainAxis(a, b, c, d, 6); float lo = 1e9, hi = -1e9;
  for (int i = 0; i < 16; i++) if (in1(mask, i)) { float t = dot(P[i] * ch - mu, v); lo = min(lo, t); hi = max(hi, t); }
  e0 = clamp(mu + v * lo, 0.0, 255.0); e1 = clamp(mu + v * hi, 0.0, 255.0);
}
float weight(int k, int n) { return n == 16 ? W4[k] : n == 8 ? W3[k] : W2[k]; }
int I[16], J[16]; // steps chosen by the last try; J: alpha steps in mode 5
float place(uint mask, vec4 ch, vec4 e0, vec4 e1, int n, bool al) { // the nearest step for every texel; returns the squared error
  vec4 d = (e1 - e0) * ch; float k = dot(d, d), err = 0.0; k = k > 0.0 ? float(n - 1) / k : 0.0;
  for (int i = 0; i < 16; i++) if (in1(mask, i)) {
    int s = clamp(int(floor(dot(P[i] - e0, d) * k + 0.5)), 0, n - 1);
    vec4 q = (floor((e0 * (64.0 - weight(s, n)) + e1 * weight(s, n) + 32.0) / 64.0) - P[i]) * ch; err += dot(q, q);
    if (al) J[i] = s; else I[i] = s; }
  return err;
}
void refit(uint mask, int n, bool al, inout vec4 e0, inout vec4 e1) { // the best end colours for the steps chosen (least squares)
  float aa = 0.0, ab = 0.0, bb = 0.0; vec4 x = vec4(0.0), y = x;
  for (int i = 0; i < 16; i++) if (in1(mask, i)) { float w = weight(al ? J[i] : I[i], n) / 64.0, u = 1.0 - w; aa += u * u; ab += u * w; bb += w * w; x += P[i] * u; y += P[i] * w; }
  float det = aa * bb - ab * ab; if (abs(det) < 1e-3) return;
  e0 = clamp((x * bb - y * ab) / det, 0.0, 255.0); e1 = clamp((y * aa - x * ab) / det, 0.0, 255.0);
}
// end colours as each mode can hold them: q = the stored bits (p included as the lowest bit), returned as the 8-bit colour they mean
vec4 grid(vec4 e, int bits, float p) { // bits: stored bits a channel with p; p < 0: no p bit
  float top = float((1 << bits) - 1); vec4 v = e * top / 255.0;
  v = p < 0.0 ? floor(v + 0.5) : floor((v - p) * 0.5 + 0.5) * 2.0 + p;
  return clamp(v, max(p, 0.0), p < 0.0 ? top : top - 1.0 + p);
}
vec4 full(vec4 v, int bits) { return bits == 8 ? v : floor(v * float(1 << (8 - bits)) + floor(v / float(1 << (2 * bits - 8)))); }

float best; uvec4 bestB;
void offer(float e) { if (e < best) { best = e; bestB = B; } }

void mode6() {
  vec4 a, b, qa = vec4(0.0), qb = qa; float err = 1e9; int K[16]; fitLine(0xFFFFu, vec4(1.0), a, b);
  for (int r = 0; r < 3; r++) {
    for (int c = 0; c < 4; c++) { vec4 x = grid(a, 8, float(c & 1)), y = grid(b, 8, float(c >> 1)); float e = place(0xFFFFu, vec4(1.0), x, y, 16, false); if (e < err) { err = e; qa = x; qb = y; K = I; } }
    if (r < 2) { I = K; refit(0xFFFFu, 16, false, a, b); } }
  if (err >= best) return;
  if (K[0] > 7) { vec4 t = qa; qa = qb; qb = t; for (int i = 0; i < 16; i++) K[i] = 15 - K[i]; }
  uvec4 u = uvec4(qa), v = uvec4(qb); B = uvec4(0u); bp = 0; put(64u, 7);
  for (int c = 0; c < 4; c++) { put(u[c] >> 1, 7); put(v[c] >> 1, 7); } put(u.x & 1u, 1); put(v.x & 1u, 1);
  put(uint(K[0]), 3); for (int i = 1; i < 16; i++) put(uint(K[i]), 4);
  offer(err);
}
void mode5() { // alpha on its own line, or red, green or blue in its place (rot)
  for (int rot = 0; rot < 4; rot++) {
    if (rot > 0) for (int i = 0; i < 16; i++) { vec4 q = P[i]; float t = q.a; q.a = q[rot - 1]; q[rot - 1] = t; P[i] = q; }
    vec4 a, b, C = vec4(1., 1., 1., 0.), A = vec4(0., 0., 0., 1.); fitLine(0xFFFFu, C, a, b);
    vec4 qa = vec4(0.0), qb = qa; float err = 1e9, ea = 1e9; int K[16], L[16];
    for (int r = 0; r < 3; r++) { vec4 x = grid(a, 7, -1.0), y = grid(b, 7, -1.0); float e = place(0xFFFFu, C, full(x, 7), full(y, 7), 4, false); if (e < err) { err = e; qa = x; qb = y; K = I; } if (r < 2) refit(0xFFFFu, 4, false, a, b); }
    float lo = 255.0, hi = 0.0; for (int i = 0; i < 16; i++) { lo = min(lo, P[i].a); hi = max(hi, P[i].a); }
    a = vec4(lo); b = vec4(hi);
    for (int r = 0; r < 3; r++) { vec4 x = floor(a + 0.5), y = floor(b + 0.5); float e = place(0xFFFFu, A, x, y, 4, true); if (e < ea) { ea = e; qa.a = x.a; qb.a = y.a; L = J; } if (r < 2) refit(0xFFFFu, 4, true, a, b); }
    if (rot > 0) for (int i = 0; i < 16; i++) { vec4 q = P[i]; float t = q.a; q.a = q[rot - 1]; q[rot - 1] = t; P[i] = q; }
    if (err + ea >= best) continue;
    if (K[0] > 1) { vec3 t = qa.rgb; qa.rgb = qb.rgb; qb.rgb = t; for (int i = 0; i < 16; i++) K[i] = 3 - K[i]; }
    if (L[0] > 1) { float t = qa.a; qa.a = qb.a; qb.a = t; for (int i = 0; i < 16; i++) L[i] = 3 - L[i]; }
    uvec4 u = uvec4(qa), v = uvec4(qb); B = uvec4(0u); bp = 0; put(32u, 6); put(uint(rot), 2);
    for (int c = 0; c < 3; c++) { put(u[c], 7); put(v[c], 7); } put(u.a, 8); put(v.a, 8);
    put(uint(K[0]), 1); for (int i = 1; i < 16; i++) put(uint(K[i]), 2);
    put(uint(L[0]), 1); for (int i = 1; i < 16; i++) put(uint(L[i]), 2);
    offer(err + ea);
  }
}
/* two lines: mode 1 (6 bits a channel and a shared p, 8 steps, opaque), 3 (7 bits and p, 4 steps, opaque) or 7 (5 bits and p, 4 steps, alpha) */
void split(int mode, int part) {
  uint m1 = PART[part]; int n = mode == 1 ? 8 : 4, bits = mode == 1 ? 7 : mode == 3 ? 8 : 6, an = ANCH[part]; float tot = 0.0; vec4 Q[4]; int K[16];
  for (int s = 0; s < 2; s++) {
    uint m = s == 0 ? (~m1 & 0xFFFFu) : m1; vec4 a, b, qa = vec4(0.0), qb = qa; float err = 1e9; int T[16]; fitLine(m, vec4(1.0), a, b);
    for (int r = 0; r < 3; r++) {
      for (int c = 0; c < 4; c++) { if (mode == 1 && (c == 1 || c == 2)) continue; vec4 x = grid(a, bits, float(c & 1)), y = grid(b, bits, float(c >> 1)), fx = full(x, bits), fy = full(y, bits); if (mode != 7) fx.a = fy.a = 255.0;
        float e = place(m, vec4(1.0), fx, fy, n, false); if (e < err) { err = e; qa = x; qb = y; T = I; } }
      if (r < 2) { I = T; refit(m, n, false, a, b); } }
    tot += err; if (tot >= best) return;
    if (T[s == 0 ? 0 : an] >= n / 2) { vec4 t = qa; qa = qb; qb = t; for (int i = 0; i < 16; i++) T[i] = n - 1 - T[i]; }
    for (int i = 0; i < 16; i++) if (in1(m, i)) K[i] = T[i];
    Q[s * 2] = qa; Q[s * 2 + 1] = qb;
  }
  B = uvec4(0u); bp = 0; put(1u << mode, mode + 1); put(uint(part), 6);
  for (int c = 0; c < (mode == 7 ? 4 : 3); c++) for (int e = 0; e < 4; e++) put(uint(Q[e][c]) >> 1, bits - 1);
  if (mode == 1) { put(uint(Q[0].x) & 1u, 1); put(uint(Q[2].x) & 1u, 1); } else for (int e = 0; e < 4; e++) put(uint(Q[e].x) & 1u, 1);
  int ib = mode == 1 ? 3 : 2; for (int i = 0; i < 16; i++) put(uint(K[i]), i == 0 || i == an ? ib - 1 : ib);
  offer(tot);
}
void splits(bool opaque) { // which of the 64 splits leaves least off its two lines; the best three are tried
  vec4 S = vec4(0.0), a = S, b = S, c = S, d = S, mu = S;
  for (int i = 0; i < 16; i++) mu += P[i]; mu /= 16.0;
  vec4 D[16]; for (int i = 0; i < 16; i++) { vec4 q = P[i] - mu; D[i] = q; S += q; a += q * q.x; b += q * q.y; c += q * q.z; d += q * q.w; }
  vec3 e3 = vec3(1e9); ivec3 p3 = ivec3(-1);
  for (int p = 0; p < 64; p++) {
    uint m = PART[p]; vec4 s = vec4(0.0), a1 = s, b1 = s, c1 = s, d1 = s; float n = 0.0;
    for (int i = 0; i < 16; i++) if (in1(m, i)) { vec4 q = D[i]; n += 1.0; s += q; a1 += q * q.x; b1 += q * q.y; c1 += q * q.z; d1 += q * q.w; }
    vec4 r = S - s; float k = 1.0 / n, l = 1.0 / (16.0 - n);
    vec4 a0 = a - a1 - r * r.x * l, b0 = b - b1 - r * r.y * l, c0 = c - c1 - r * r.z * l, d0 = d - d1 - r * r.w * l;
    a1 -= s * s.x * k; b1 -= s * s.y * k; c1 -= s * s.z * k; d1 -= s * s.w * k;
    vec4 v = mainAxis(a0, b0, c0, d0, 3), w = mainAxis(a1, b1, c1, d1, 3);
    float e = a0.x + b0.y + c0.z + d0.w + a1.x + b1.y + c1.z + d1.w - dot(v, vec4(dot(a0, v), dot(b0, v), dot(c0, v), dot(d0, v))) - dot(w, vec4(dot(a1, w), dot(b1, w), dot(c1, w), dot(d1, w)));
    if (e < e3.x) { e3 = vec3(e, e3.xy); p3 = ivec3(p, p3.xy); } else if (e < e3.y) { e3 = vec3(e3.x, e, e3.y); p3 = ivec3(p3.x, p, p3.y); } else if (e < e3.z) { e3.z = e; p3.z = p; }
  }
  for (int k = 0; k < 3; k++) if (p3[k] >= 0) { if (opaque) { split(1, p3[k]); split(3, p3[k]); } else split(7, p3[k]); }
}
vec3 toS(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  ivec2 at = (ivec2(gl_FragCoord.xy) + u_org) * 4, top = textureSize(u_src, u_lod) - 1; vec4 lo = vec4(255.0), hi = vec4(0.0);
  for (int i = 0; i < 16; i++) { vec4 t = texelFetch(u_src, min(at + ivec2(i & 3, i >> 2), top), u_lod); if (u_srgb) t.rgb = toS(t.rgb); t = floor(t * 255.0 + 0.5); P[i] = t; lo = min(lo, t); hi = max(hi, t); }
  if (hi == vec4(0.0)) { o = uvec4(64u, 0u, 0u, 0u); return; } // clear: most of a sheet
  best = 1e9; bestB = uvec4(0u); mode6();
  if (best > 24.0) { bool opaque = lo.a == 255.0; if (!opaque || best > 200.0) mode5(); splits(opaque); }
  o = bestB;
}`;
const TEXPACK_T = 256; // blocks a side of the encoder's target: 1024 px
function TexPack(gl) {
  const ext = gl.getExtension('EXT_texture_compression_bptc'); if (!ext) return null;
  let p; const U = {};
  try {
    const mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); return h; };
    p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, TEXPACK_VS)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, TEXPACK_FS)); gl.linkProgram(p);
  } catch (e) { return null; }
  const par = gl.getExtension('KHR_parallel_shader_compile'); let ok = 0, tex = null, fbo = null, pbo = null, sync = null;
  const E = {
    size: (w, h) => { let n = 0; for (let l = 0, m = E.levels(w, h); l < m; l++) n += Math.ceil(Math.max(1, w >> l) / 4) * Math.ceil(Math.max(1, h >> l) / 4) * 16; return n; }, // bytes with all mips
    levels: (w, h) => 1 + Math.floor(Math.log2(Math.max(w, h))),
    ready() { // false while the shader still compiles in the background; null if it can't be used here
      if (ok) return ok > 0 || null;
      if (gl.isContextLost()) return false;
      if (par && !gl.getProgramParameter(p, par.COMPLETION_STATUS_KHR)) return false;
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { ok = -1; if (!gl.isContextLost()) console.warn('texpack off:', gl.getProgramInfoLog(p)); return null; }
      for (const n of ['u_src', 'u_lod', 'u_org', 'u_srgb']) U[n] = gl.getUniformLocation(p, n);
      gl.activeTexture(gl.TEXTURE0); tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32UI, TEXPACK_T, TEXPACK_T);
      fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const fine = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, null);
      pbo = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.bufferData(gl.PIXEL_PACK_BUFFER, TEXPACK_T * TEXPACK_T * 16, gl.STREAM_COPY); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      ok = fine ? 1 : -1; return fine || null;
    },
    /* Whether the card still works on what was marked last. A caller that waits for this never piles up work: that would show as a freeze. Asking doesn't wait. */
    busy() { if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED && !gl.isContextLost()) return true; if (sync) gl.deleteSync(sync); sync = null; return false; },
    mark() { if (sync) gl.deleteSync(sync); sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); },
    /* The empty compressed texture for a w x h image with all its mips (both multiples of 4). layers: a texture array. Left bound on unit 0. */
    alloc(w, h, layers, srgb) {
      const T = layers ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D, t = gl.createTexture(), f = srgb ? ext.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT : ext.COMPRESSED_RGBA_BPTC_UNORM_EXT;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(T, t); if (layers) gl.texStorage3D(T, E.levels(w, h), f, w, h, layers); else gl.texStorage2D(T, E.levels(w, h), f, w, h); return t;
    },
    /* Encode part of src (an RGBA8 or SRGB8_ALPHA8 texture with its mips) into dst: at.l = mip level, at.x, at.y = next block; at moves on by one
       target's worth and at most max blocks. Returns how many blocks that was, 0 when everything is done. layer, srgb: as given to alloc.
       Changes these GL bindings: program, VAO, framebuffer, viewport, unit 0 (with its sampler); blending and the stencil test go off. */
    step(src, dst, w, h, at, max, layer, srgb) {
      if (at.l >= E.levels(w, h)) return 0;
      const lw = Math.max(1, w >> at.l), lh = Math.max(1, h >> at.l), bw = Math.ceil(lw / 4), bh = Math.ceil(lh / 4), x = at.x | 0, y = at.y | 0, nx = Math.min(TEXPACK_T, bw - x), ny = x ? at.ny : Math.min(TEXPACK_T, bh - y, Math.max(1, Math.floor(max / Math.min(TEXPACK_T, bw))));
      gl.disable(gl.BLEND); gl.disable(gl.STENCIL_TEST); gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(null); gl.useProgram(p);
      gl.activeTexture(gl.TEXTURE0); gl.bindSampler(0, null); gl.bindTexture(gl.TEXTURE_2D, src);
      gl.uniform1i(U.u_src, 0); gl.uniform1i(U.u_lod, at.l); gl.uniform2i(U.u_org, x, y); gl.uniform1i(U.u_srgb, srgb ? 1 : 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, nx, ny); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo); gl.readPixels(0, 0, nx, ny, gl.RGBA_INTEGER, gl.UNSIGNED_INT, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      const T = layer == null ? gl.TEXTURE_2D : gl.TEXTURE_2D_ARRAY, f = srgb ? ext.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT : ext.COMPRESSED_RGBA_BPTC_UNORM_EXT, pw = Math.min(nx * 4, lw - x * 4), ph = Math.min(ny * 4, lh - y * 4), bytes = nx * ny * 16;
      gl.bindTexture(T, dst); gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, pbo);
      if (layer == null) gl.compressedTexSubImage2D(T, at.l, x * 4, y * 4, pw, ph, f, bytes, 0); else gl.compressedTexSubImage3D(T, at.l, x * 4, y * 4, layer, pw, ph, 1, f, bytes, 0);
      gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null); gl.bindTexture(T, null);
      // across, then down in rows as high as this one
      if (x + nx < bw) { at.x = x + nx; at.ny = ny; } else { at.x = 0; at.y = y + ny; if (at.y >= bh) { at.y = 0; at.l++; } }
      return nx * ny;
    },
    drop() { gl.deleteProgram(p); if (tex) gl.deleteTexture(tex); if (fbo) gl.deleteFramebuffer(fbo); if (pbo) gl.deleteBuffer(pbo); if (sync) gl.deleteSync(sync); sync = null; ok = -1; },
  };
  return E;
}
