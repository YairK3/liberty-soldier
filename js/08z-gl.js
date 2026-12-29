/* ===================== gl: the game's Canvas 2D drawing calls, run on the GPU (WebGL2) =====================
   The game draws with the Canvas 2D API (ctx.drawImage, paths, gradients, text ...). GLX gives it the same API on top of WebGL2:
   GLX.attach(canvas) returns a context for the game canvas and GLX.surface(w, h) an offscreen buffer with its own context
   (the light map, the glow map, bloom levels ...). Everything they draw goes into one vertex batch:

   - images, canvases and other surfaces are textures (uploaded on first use, again when a canvas is redrawn), up to 8 per batch;
   - paths are flattened in device space; convex fills are triangle fans, anything else is stencil-then-cover (exact non-zero
     winding); strokes are tessellated with real joins, caps and dashes; edges are smoothed by 4x multisampling;
   - gradients are rows of a ramp texture, patterns are repeating textures, text is drawn once into a small canvas and cached;
   - 'lighter' on an opaque target shares the normal blend state (premultiplied colour with zero alpha), so glow sprites and
     solid shapes stay in one batch; the other Porter-Duff modes are blend functions; the separable and HSL modes
     (overlay, soft-light, saturation ...) read a copy of the target in the shader.

   Bake-time art still uses real 2D canvases. A few patches on the 2D prototypes (installed by GLX.init) let the two worlds
   meet: gradients and patterns made by any 2D context remember their stops, and a canvas counts its own draws so its texture
   is uploaded again only when it changed.

   Conventions: colours are premultiplied everywhere. Uploaded images have v = 0 at the top; buffers we render into are the GL
   way up (v = 0 at the bottom, rec.flip) so the game canvas can be resolved straight to the screen. */
const GLX = (() => {
  const X = { on: false, gl: null, main: null, frame: 0, texBytes: 0, texBudget: 1536 * 1048576, stats: { draws: 0, verts: 0, stencil: 0, uploads: 0, adv: 0, text: 0, parks: 0, passes: 0 }, last: null };
  let gl = null, MAIN = null, mainCv = null, lost = false, ANISO = null;

  /* ---------- batch ---------- */
  const MAXV = 65532, MAXI = 196608, STRIDE = 8;
  const newSet = () => { const b = new ArrayBuffer(MAXV * STRIDE * 4); return { f: new Float32Array(b), u: new Uint32Array(b), i: new Uint16Array(MAXI) }; };
  let CUR = newSet(), VF = CUR.f, VU = CUR.u, IB = CUR.i;
  let nv = 0, ni = 0;
  const NBUF = 6; let bufs = [], bufI = 0;
  const NS = 12; // textures a batch can name (units 12-14 hold the gradient ramps, the gradient geometry and the backdrop copy)
  const slotTex = new Array(NS), slotSmp = new Array(NS); let nslot = 0;
  let bTarget = null, bBlend = -1, bClip = null, bAdv = 0, curProg = null, curFbo = undefined, blendOn = true;
  /* One open batch per surface. Drawing to another surface does not draw the open batch: it is set aside on its surface
     (parked, no GL calls) and taken up again when drawing returns there, so code that alternates between the light map and
     the glow map costs two draw calls, not two per light. A render-target switch is the most expensive thing a tile-based
     GPU (every Apple chip) can be asked to do. Parked batches are drawn when their surface is sampled (texOf), when a
     texture they name is about to change (settle), and at the end of the frame. */
  let depOn = false; // X.depth is on: images carry their ground line
  const PARK = [], SPARE = [], LATE = [], DPOOL = []; let tDirty = false, advCopy = null, lastDrawn = null;
  // the paint of the primitive being emitted: colour, info word, and uv as an affine function of the device position
  let pCol = 0, pInfo = 0, pUA = 0, pUB = 0, pUC = 0, pVA = 0, pVB = 0, pVC = 0;

  const B = { 'source-over': 0, lighter: 1, multiply: 2, screen: 3, 'destination-out': 4, 'destination-in': 5, 'source-in': 6, 'source-atop': 7,
    'destination-over': 8, copy: 9, 'source-out': 10, 'destination-atop': 11, xor: 12,
    overlay: 20, 'soft-light': 21, 'hard-light': 22, 'color-burn': 23, 'color-dodge': 24, darken: 25, lighten: 26, difference: 27, exclusion: 28,
    saturation: 29, color: 30, hue: 31, luminosity: 32 };
  const BNAME = []; for (const k in B) BNAME[B[k]] = k;

  const VS = `#version 300 es
in vec2 a_pos; in vec2 a_uv; in vec4 a_col; in uvec4 a_info; in vec4 a_bnd;
uniform vec2 u_res;
out vec2 v_uv; out vec4 v_col; flat out ivec4 v_info; flat out vec4 v_bnd;
void main() { v_uv = a_uv; v_col = a_col; v_info = ivec4(a_info); v_bnd = a_bnd; gl_Position = vec4(a_pos.x * u_res.x - 1.0, 1.0 - a_pos.y * u_res.y, 0.0, 1.0); }`;
  const FS_SRC = `#version 300 es
precision highp float;
uniform sampler2D u_t0, u_t1, u_t2, u_t3, u_t4, u_t5, u_t6, u_t7, u_t8, u_t9, u_t10, u_t11, u_ramp;
uniform highp sampler2D u_par; uniform sampler2D u_dep; uniform vec4 u_dk; uniform float u_ds;
in vec2 v_uv; in vec4 v_col; flat in ivec4 v_info; flat in vec4 v_bnd;
out vec4 o;
vec4 samp(int u, vec2 uv, vec2 dx, vec2 dy) {
  if (u == 0) return textureGrad(u_t0, uv, dx, dy); if (u == 1) return textureGrad(u_t1, uv, dx, dy);
  if (u == 2) return textureGrad(u_t2, uv, dx, dy); if (u == 3) return textureGrad(u_t3, uv, dx, dy);
  if (u == 4) return textureGrad(u_t4, uv, dx, dy); if (u == 5) return textureGrad(u_t5, uv, dx, dy);
  if (u == 6) return textureGrad(u_t6, uv, dx, dy); if (u == 7) return textureGrad(u_t7, uv, dx, dy);
  if (u == 8) return textureGrad(u_t8, uv, dx, dy); if (u == 9) return textureGrad(u_t9, uv, dx, dy);
  if (u == 10) return textureGrad(u_t10, uv, dx, dy); return textureGrad(u_t11, uv, dx, dy);
}
vec4 ramp(float t, int row) { return texture(u_ramp, vec2(clamp(t, 0.0, 1.0) * (255.0 / 256.0) + 0.5 / 256.0, (float(row) + 0.5) / 1024.0)); }
vec4 source() {
  int mode = v_info.x, unit = v_info.y & 15, row = v_info.z + v_info.w * 256;
  vec4 c = v_col;
  if (mode == 1) { vec2 dx = dFdx(v_uv) * 0.75, dy = dFdy(v_uv) * 0.75; vec4 s = samp(unit, clamp(v_uv, v_bnd.xy, v_bnd.zw), dx, dy); c *= (v_info.y & 32) != 0 ? vec4(s.a) : s; // 32: X.flat, only the outline
    if (row > 0 && u_dk.x > 0.0) { // X.depth: hidden where the scene's surface stands nearer the camera than this sprite's ground line
      vec2 fc = gl_FragCoord.xy * u_ds; vec4 s = texelFetch(u_dep, ivec2(fc), 0);
      if (s.a > 0.5) c *= 1.0 - smoothstep(u_dk.z, u_dk.w, u_dk.y - fc.y + s.b / s.a * u_dk.x - (float(row) - 8192.0)); } }
  else if (mode == 4) { c *= samp(unit, v_uv, dFdx(v_uv), dFdy(v_uv)); }
  else if (mode == 5) { vec4 s = samp(unit, clamp(v_uv, v_bnd.xy, v_bnd.zw), dFdx(v_uv) * 0.75, dFdy(v_uv) * 0.75); // X.shape: a shape sprite (normal in rg, height in b) with a height added
    c = vec4(s.rg, max(0.0, s.b + s.a * (v_col.b - v_col.g)), s.a) * v_col.a; }
  else if (mode == 2) { c *= ramp(v_uv.x, row); }
  else if (mode == 3) {
    vec4 A = texelFetch(u_par, ivec2(0, row), 0), Bq = texelFetch(u_par, ivec2(1, row), 0);
    vec2 cd = Bq.xy - A.xy, pd = v_uv - A.xy; float dr = Bq.z - A.z;
    float a = dot(cd, cd) - dr * dr, b = dot(pd, cd) + A.z * dr, cc = dot(pd, pd) - A.z * A.z, t = 0.0; bool ok = true;
    if (abs(a) < 1e-6) { if (abs(b) < 1e-9) ok = false; else t = cc / (2.0 * b); }
    else { float disc = b * b - a * cc; if (disc < 0.0) ok = false; else { float sq = sqrt(disc), t1 = (b + sq) / a, t2 = (b - sq) / a; t = max(t1, t2); if (A.z + t * dr < 0.0) t = min(t1, t2); } }
    if (ok && A.z + t * dr < 0.0) ok = false;
    c = ok ? c * ramp(t, row) : vec4(0.0);
  }
  return c;
}`;
  const FS = FS_SRC + `
void main() { vec4 c = source(); if ((v_info.y & 16) != 0) c.a = 0.0; o = c; }`;
  // separable and non-separable blend modes (W3C compositing): reads the backdrop from a copy of the target
  const FS_ADV = FS_SRC + `
uniform sampler2D u_dst; uniform int u_mode;
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
vec3 clipc(vec3 c) { float l = lum(c), n = min(min(c.r, c.g), c.b), x = max(max(c.r, c.g), c.b); if (n < 0.0) c = l + (c - l) * l / (l - n); if (x > 1.0) c = l + (c - l) * (1.0 - l) / (x - l); return c; }
vec3 setlum(vec3 c, float l) { return clipc(c + (l - lum(c))); }
float sat(vec3 c) { return max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b); }
vec3 setsat(vec3 c, float s) { float n = min(min(c.r, c.g), c.b), x = max(max(c.r, c.g), c.b); return x > n ? (c - n) * s / (x - n) : vec3(0.0); }
float softl(float b, float s) { if (s <= 0.5) return b - (1.0 - 2.0 * s) * b * (1.0 - b); float d = b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b); return b + (2.0 * s - 1.0) * (d - b); }
float hardl(float b, float s) { return s <= 0.5 ? 2.0 * b * s : 1.0 - 2.0 * (1.0 - b) * (1.0 - s); }
float burn(float b, float s) { return b >= 1.0 ? 1.0 : s <= 0.0 ? 0.0 : 1.0 - min(1.0, (1.0 - b) / s); }
float dodge(float b, float s) { return b <= 0.0 ? 0.0 : s >= 1.0 ? 1.0 : min(1.0, b / (1.0 - s)); }
void main() {
  vec4 s = source(), d = texelFetch(u_dst, ivec2(gl_FragCoord.xy), 0);
  vec3 cs = s.a > 0.0 ? s.rgb / s.a : vec3(0.0), cb = d.a > 0.0 ? d.rgb / d.a : vec3(0.0), r;
  if (u_mode == 20) r = vec3(hardl(cs.r, cb.r), hardl(cs.g, cb.g), hardl(cs.b, cb.b));
  else if (u_mode == 21) r = vec3(softl(cb.r, cs.r), softl(cb.g, cs.g), softl(cb.b, cs.b));
  else if (u_mode == 22) r = vec3(hardl(cb.r, cs.r), hardl(cb.g, cs.g), hardl(cb.b, cs.b));
  else if (u_mode == 23) r = vec3(burn(cb.r, cs.r), burn(cb.g, cs.g), burn(cb.b, cs.b));
  else if (u_mode == 24) r = vec3(dodge(cb.r, cs.r), dodge(cb.g, cs.g), dodge(cb.b, cs.b));
  else if (u_mode == 25) r = min(cb, cs);
  else if (u_mode == 26) r = max(cb, cs);
  else if (u_mode == 27) r = abs(cb - cs);
  else if (u_mode == 28) r = cb + cs - 2.0 * cb * cs;
  else if (u_mode == 29) r = setlum(setsat(cb, sat(cs)), lum(cb));
  else if (u_mode == 30) r = setlum(cs, lum(cb));
  else if (u_mode == 31) r = setlum(setsat(cs, sat(cb)), lum(cb));
  else if (u_mode == 33) r = cb * cs;
  else r = setlum(cb, lum(cs));
  // Co = cs·αs·(1 − αb) + cb·αb·(1 − αs) + αs·αb·B
  o = vec4(s.rgb * (1.0 - d.a) + d.rgb * (1.0 - s.a) + s.a * d.a * r, s.a + d.a * (1.0 - s.a));
}`;

  // the whole final grade in one pass (X.grade): soft-light toe, overlay shoulder, saturation, screen lift, low-health drain, grain
  const FS_POST = `#version 300 es
precision highp float;
uniform sampler2D u_dst, u_t0; uniform vec3 u_toe, u_sho, u_lift; uniform vec4 u_k, u_gr; uniform float u_h;
out vec4 o;
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
float softl(float b, float s) { if (s <= 0.5) return b - (1.0 - 2.0 * s) * b * (1.0 - b); float d = b <= 0.25 ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b); return b + (2.0 * s - 1.0) * (d - b); }
float over(float b, float s) { return b <= 0.5 ? 2.0 * b * s : 1.0 - 2.0 * (1.0 - b) * (1.0 - s); }
void main() {
  vec3 c = texelFetch(u_dst, ivec2(gl_FragCoord.xy), 0).rgb;
  if (u_k.x > 0.5) {
    c = vec3(softl(c.r, u_toe.r), softl(c.g, u_toe.g), softl(c.b, u_toe.b));
    c = vec3(over(c.r, u_sho.r), over(c.g, u_sho.g), over(c.b, u_sho.b));
    c = mix(c, vec3(lum(c)), u_k.y);
  }
  c = c + u_lift - c * u_lift;
  c = mix(c, vec3(lum(c)), u_k.z);
  if (u_k.w > 0.0) { vec3 g = texture(u_t0, (vec2(gl_FragCoord.x, u_h - gl_FragCoord.y) - u_gr.xy) * u_gr.zw).rgb; c = mix(c, vec3(over(c.r, g.r), over(c.g, g.g), over(c.b, g.b)), u_k.w); }
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

  const FS_COPY = `#version 300 es
precision highp float; uniform sampler2D u_dst; out vec4 o; void main() { o = texelFetch(u_dst, ivec2(gl_FragCoord.xy), 0); }`;
  let PROG_POST = null, PROG_COPY = null;
  let PROG = null, PROG_ADV = null, SMP = null, rampTex = null, parTex = null, lostHandlers = [];
  const RAMP_H = 1024, RAMP = new Uint8Array(256 * 4 * RAMP_H), PAR = new Float32Array(8 * RAMP_H);
  let rampN = 0, rampLo = RAMP_H, rampHi = -1, epoch = 1;

  function compile(vs, fs) {
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error('GLX shader: ' + gl.getShaderInfoLog(sh)); return sh; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    ['a_pos', 'a_uv', 'a_col', 'a_info', 'a_bnd'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('GLX link: ' + gl.getProgramInfoLog(p));
    gl.useProgram(p);
    for (let i = 0; i < NS; i++) gl.uniform1i(gl.getUniformLocation(p, 'u_t' + i), i);
    gl.uniform1i(gl.getUniformLocation(p, 'u_ramp'), 12); gl.uniform1i(gl.getUniformLocation(p, 'u_par'), 13);
    const d = gl.getUniformLocation(p, 'u_dst'); if (d) gl.uniform1i(d, 14); const dst = !!d || gl.isContextLost();
    const dp = gl.getUniformLocation(p, 'u_dep'); if (dp) gl.uniform1i(dp, 15);
    return { p, dst, res: gl.getUniformLocation(p, 'u_res'), mode: gl.getUniformLocation(p, 'u_mode'), dk: gl.getUniformLocation(p, 'u_dk'), ds: gl.getUniformLocation(p, 'u_ds'), w: 0, h: 0 };
  }
  function newBuf() {
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    for (let k = 0; k < 5; k++) gl.enableVertexAttribArray(k);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 32, 8);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, 32, 16); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, 32, 20);
    gl.vertexAttribPointer(4, 4, gl.UNSIGNED_SHORT, true, 32, 24);
    return { vao, vb, ib };
  }
  function initGL() {
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); blendOn = true;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    ANISO = gl.getExtension('EXT_texture_filter_anisotropic');
    PROG = compile(VS, FS); PROG_ADV = compile(VS, FS_ADV); PROG_POST = compile(VS, FS_POST); PROG_COPY = compile(VS, FS_COPY); for (const k of ['u_toe', 'u_sho', 'u_lift', 'u_k', 'u_gr', 'u_h']) PROG_POST[k] = gl.getUniformLocation(PROG_POST.p, k); curProg = null;
    DPOOL.length = 0; for (const t of LATE) { t.dq.length = 0; t.clr = false; }
    bufs = []; bufI = 0; for (let i = 0; i < NBUF; i++) bufs.push(newBuf());
    const smp = (wrap, min, mag, an) => { const s = gl.createSampler(); gl.samplerParameteri(s, gl.TEXTURE_WRAP_S, wrap); gl.samplerParameteri(s, gl.TEXTURE_WRAP_T, wrap); gl.samplerParameteri(s, gl.TEXTURE_MIN_FILTER, min); gl.samplerParameteri(s, gl.TEXTURE_MAG_FILTER, mag);
      if (an && ANISO) gl.samplerParameterf(s, ANISO.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, gl.getParameter(ANISO.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); return s; };
    SMP = { lin: smp(gl.CLAMP_TO_EDGE, gl.LINEAR, gl.LINEAR), mip: smp(gl.CLAMP_TO_EDGE, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, 1),
      rep: smp(gl.REPEAT, gl.LINEAR, gl.LINEAR), repMip: smp(gl.REPEAT, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, 1), near: smp(gl.CLAMP_TO_EDGE, gl.NEAREST, gl.NEAREST) };
    rampTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D, rampTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, RAMP_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    parTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, parTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 2, RAMP_H, 0, gl.RGBA, gl.FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.activeTexture(gl.TEXTURE0);
    nv = ni = nslot = 0; bTarget = null; bBlend = -1; bClip = null; bAdv = 0; curFbo = undefined; epoch++; rampN = 0; rampLo = RAMP_H; rampHi = -1;
    for (const P of PARK) dropPark(P); tDirty = false; advCopy = null;
  }

  /* ---------- render targets ---------- */
  const SURFS = new Set();
  class Surface {
    constructor(w, h, o) { o = o || {}; this._w = Math.max(1, Math.ceil(w)); this._h = Math.max(1, Math.ceil(h)); this.msaa = o.msaa ? 4 : 0; this.opaque = !!o.opaque; this.glow = !!o.glow; // glow: 'lighter' adds colour without covering, so the buffer can be laid over a scene later
      this.isMain = !!o.main;
      this.dq = []; this.clr = false; this.late = !!o.late; if (this.late) LATE.push(this); // late: see softFlush
      this.ss = false; this.tex2 = this.fbo2 = this.keep = this.sb1 = null; // ss: see single
      this.flip = true; this.mips = !!o.mips; this.mipD = false; this.bu = 1; this.bytes = 0; this.tex = null; this.fbo = null; this.ms = null; this.rb = null; this.sb = null; this.msDirty = false; this.clipObj = null; this.hasStencil = false; this.wantStencil = !!o.stencil; this.ctx = null; this.lw = this._w; this.lh = this._h; this.alive = true; this.pk = false; this.pkB = null; this.pkNv = 0; this.pkNi = 0; this.pkNs = 0; this.pkTex = new Array(NS); this.pkSmp = new Array(NS); this.pkBlend = 0; this.pkClip = null; this.rd = false;
      SURFS.add(this); this._alloc(); }
    get width() { return this._w; } set width(v) { v = Math.max(1, Math.ceil(v)); if (v !== this._w) { this._w = v; this._realloc(); } else this._clear(); }
    get height() { return this._h; } set height(v) { v = Math.max(1, Math.ceil(v)); if (v !== this._h) { this._h = v; this._realloc(); } else this._clear(); }
    get w() { return this._w; } get h() { return this._h; }
    getContext() { return this.ctx || (this.ctx = new Ctx(this)); }
    _realloc() { settleAny(this); if (bTarget === this) { nv = ni = nslot = 0; bTarget = null; } if (this.pk) dropPark(this); this._free(); this._alloc(); if (this.ctx) this.ctx._reset(); }
    _free() { if (!gl) return; X.texBytes -= this.bytes; this.bytes = 0; if (this.ss) leaveSingle(this); this.dq.length = 0; this.clr = false; gl.deleteTexture(this.tex2); gl.deleteFramebuffer(this.fbo2); if (this.sb1) gl.deleteRenderbuffer(this.sb1); this.tex2 = this.fbo2 = this.sb1 = null; gl.deleteTexture(this.tex); gl.deleteFramebuffer(this.fbo); if (this.ms) gl.deleteFramebuffer(this.ms); if (this.rb) gl.deleteRenderbuffer(this.rb); if (this.sb) gl.deleteRenderbuffer(this.sb); this.tex = this.fbo = this.ms = this.rb = this.sb = this.sbOn = null; this.hasStencil = false; }
    _alloc() {
      if (!gl || lost) return;
      const w = this._w, h = this._h;
      this.tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
      gl.texStorage2D(gl.TEXTURE_2D, this.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, gl.RGBA8, w, h); if (this.mips) X.texBytes += this.bytes = 1.34 * w * h * 4; // buffers kept as pictures count as textures
      this.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
      if (this.msaa) {
        const n = Math.min(this.msaa, gl.getParameter(gl.MAX_SAMPLES));
        this.ms = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms);
        this.rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.rb); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.RGBA8, w, h);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.rb);
      }
      curFbo = undefined; this.clipObj = null; this.hasStencil = false;
      if (this.wantStencil) stencilFor(this);
      this._clear();
    }
    _clear() { if (!gl || lost) return; settleAny(this); if (bTarget === this) { nv = ni = nslot = 0; } if (this.pk) dropPark(this); dropLate(this); bindFbo(this); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, this.opaque ? 1 : 0); gl.clear(gl.COLOR_BUFFER_BIT); this.msDirty = !!this.msaa; this.mipD = this.mips; }
    destroy() { if (gl && !lost) settleAny(this); if (bTarget === this) { nv = ni = nslot = 0; bTarget = null; } if (this.pk) dropPark(this); this._free(); SURFS.delete(this); if (this.late) LATE.splice(LATE.indexOf(this), 1); this.alive = false; }
  }
  function stencilFor(t) { // 8 bits are all the paths and clips need (packed depth + stencil is 5 to 8 times the memory); it only holds something while a path or a clip is being drawn
    if (t.hasStencil) return; bindFbo(t);
    if (!t.sb) {
      const mk = f => { t.sb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, t.sb); if (t.msaa) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(t.msaa, gl.getParameter(gl.MAX_SAMPLES)), f, t._w, t._h); else gl.renderbufferStorage(gl.RENDERBUFFER, f, t._w, t._h); };
      if (stFmt === null) { mk(gl.STENCIL_INDEX8); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.STENCIL_ATTACHMENT, gl.RENDERBUFFER, t.sb); stFmt = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE || gl.isContextLost();
        if (!stFmt) { gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.STENCIL_ATTACHMENT, gl.RENDERBUFFER, null); gl.deleteRenderbuffer(t.sb); mk(gl.DEPTH24_STENCIL8); } }
      else mk(stFmt ? gl.STENCIL_INDEX8 : gl.DEPTH24_STENCIL8);
      t.sbOn = null;
    }
    const f = t.ms || t.fbo; if (t.sbOn !== f) { gl.framebufferRenderbuffer(gl.FRAMEBUFFER, stFmt ? gl.STENCIL_ATTACHMENT : gl.DEPTH_STENCIL_ATTACHMENT, gl.RENDERBUFFER, t.sb); t.sbOn = f; }
    gl.stencilMask(0xFF); gl.clearStencil(0); gl.disable(gl.SCISSOR_TEST); gl.clear(gl.STENCIL_BUFFER_BIT); t.hasStencil = true; t.clipObj = null;
  }
  let stFmt = null;
  /* Contents a tile-based GPU would read back or write out for nothing are named: fresh(t) before a draw that covers all of t (nothing to
     load; never right after t was resolved: on software ANGLE the resolved texture then came out black in some scenes), dropStencil(t) when a pass on t ends with no clip in use (nothing to store). */
  function fresh(t) { bindFbo(t); gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, t.opaque ? 1 : 0); let m = gl.COLOR_BUFFER_BIT; if (t.sb && t.sbOn === (t.ms || t.fbo)) { m |= gl.STENCIL_BUFFER_BIT; gl.stencilMask(0xFF); gl.clearStencil(0); t.hasStencil = true; t.clipObj = null; } gl.clear(m); }
  const ST_ATT = [0];
  function dropStencil(t) { if (!t.hasStencil || t.clipObj || curFbo !== (t.ms || t.fbo)) return; ST_ATT[0] = stFmt ? gl.STENCIL_ATTACHMENT : gl.DEPTH_STENCIL_ATTACHMENT; gl.invalidateFramebuffer(gl.FRAMEBUFFER, ST_ATT); t.hasStencil = false; }
  /* After the 2.5D light pass the game buffer holds one colour a pixel and only soft sprites and whole-screen passes follow until the final
     grade, so that stretch is drawn into plain textures (tex, tex2 in turn: a pass reads one and writes the other) and the 4x
     multisampled buffer, four times the traffic, is left alone: single -> ... -> leaveSingle (X.grade writes the multisampled buffer
     whole). A path drawn in between needs smooth edges: toMulti moves the picture over first. */
  function flip2(t) { // the picture is now what reading gives; drawing goes to the other texture. Returns the one to read
    if (!t.tex2) { t.tex2 = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t.tex2); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, t._w, t._h);
      t.fbo2 = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo2); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex2, 0); curFbo = undefined; }
    const x = t.tex, f = t.fbo; t.tex = t.tex2; t.fbo = t.fbo2; t.tex2 = x; t.fbo2 = f; t.hasStencil = false; t.clipObj = null; return x;
  }
  function single(t) { resolve(t); t.keep = { ms: t.ms, rb: t.rb, sb: t.sb, msaa: t.msaa, on: t.sbOn }; t.ms = t.rb = null; t.sb = t.sb1; t.sbOn = null; t.msaa = 0; t.ss = true; t.hasStencil = false; t.clipObj = null; }
  function leaveSingle(t) { const k = t.keep; t.sb1 = t.sb; t.ms = k.ms; t.rb = k.rb; t.sb = k.sb; t.sbOn = k.on; t.msaa = k.msaa; t.keep = null; t.ss = false; t.hasStencil = false; t.clipObj = null; t.msDirty = true; }
  function toMulti(t) { if (bTarget !== t) switchTo(t); flush(); const x = t.tex; leaveSingle(t); fresh(t); cover(PROG_COPY, t, x); tDirty = true; }
  function cover(P, t, dst) { // one draw over all of t with program P, no blending; dst: the texture u_dst reads
    useProg(P, t); gl.disable(gl.BLEND); blendOn = false; bBlend = -1; gl.disable(gl.STENCIL_TEST);
    if (dst) { gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, dst); gl.bindSampler(14, SMP.near); }
    fullQuad(t);
  }
  function fullQuad(t) {
    const w = t._w, h = t._h; let q = 0;
    for (let i = 0; i < 4; i++) { VF[q] = i === 1 || i === 2 ? w : 0; VF[q + 1] = i >= 2 ? h : 0; VF[q + 2] = 0; VF[q + 3] = 0; VU[q + 4] = 0; VU[q + 5] = 0; VU[q + 6] = 0; VU[q + 7] = 0; q += 8; }
    IB[0] = 0; IB[1] = 1; IB[2] = 2; IB[3] = 0; IB[4] = 2; IB[5] = 3;
    const b = bufs[bufI]; bufI = (bufI + 1) % NBUF;
    gl.bindVertexArray(b.vao); gl.bindBuffer(gl.ARRAY_BUFFER, b.vb);
    gl.bufferData(gl.ARRAY_BUFFER, VF, gl.STREAM_DRAW, 0, 4 * STRIDE); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, IB, gl.STREAM_DRAW, 0, 6);
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
    X.stats.draws++; counted(t); t.msDirty = !!t.msaa; t.mipD = t.mips; nv = ni = 0; nslot = 0;
  }
  function counted(t) { if (lastDrawn !== t) { lastDrawn = t; X.stats.passes++; } }
  function bindFbo(t) { const f = t.ms || t.fbo; if (curFbo !== f) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); curFbo = f; } gl.viewport(0, 0, t._w, t._h); }
  function resolve(t) { // multisampled buffer -> its texture
    if (!t.msaa || !t.msDirty) return;
    if (bTarget === t) flush(); dropStencil(t);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, t.fbo); gl.disable(gl.SCISSOR_TEST);
    gl.blitFramebuffer(0, 0, t._w, t._h, 0, 0, t._w, t._h, gl.COLOR_BUFFER_BIT, gl.NEAREST); curFbo = undefined; t.msDirty = false;
    if (bTarget) bindFbo(bTarget);
  }
  const SCRATCH = new Map();
  function copyOf(t) { // a texture holding what the target shows now (to read the backdrop, or to draw a buffer into itself)
    if (bTarget === t) flush();
    if (t.msaa) { resolve(t); return t; }
    const key = t._w + 'x' + t._h; let s = SCRATCH.get(key);
    if (!s || !s.alive) { s = new Surface(t._w, t._h); SCRATCH.set(key, s); if (SCRATCH.size > 12) { const k0 = SCRATCH.keys().next().value; SCRATCH.get(k0).destroy(); SCRATCH.delete(k0); } }
    settleAny(s);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, t.fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, s.fbo); gl.disable(gl.SCISSOR_TEST);
    gl.blitFramebuffer(0, 0, t._w, t._h, 0, 0, t._w, t._h, gl.COLOR_BUFFER_BIT, gl.NEAREST); curFbo = undefined;
    if (bTarget) bindFbo(bTarget);
    return s;
  }

  /* ---------- textures from images and canvases ---------- */
  const TEX = new WeakMap(), TEXLIST = new Set();
  const REG = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(rec => dropRec(rec)) : null;
  function dropRec(rec) { dropJob(rec); if (rec.tex && gl && rec.ep === ctxEpoch) gl.deleteTexture(rec.tex); if (rec.tex) X.texBytes -= rec.bytes; rec.tex = null; TEXLIST.delete(rec); }
  let ctxEpoch = 1; // bumps when the GL context is rebuilt: every texture is gone
  function isCanvas(s) { return s instanceof HTMLCanvasElement || (typeof OffscreenCanvas === 'function' && s instanceof OffscreenCanvas); }
  function texOf(src, px) { // px: the same picture already decoded (an ImageBitmap)
    if (src instanceof Surface) { if (src === bTarget) flush(); else if (src.pk) detour(drawPark, src); else if (src.dq.length || src.clr) detour(drawLate, src); if (src.msaa) resolve(src); if (src.mipD) { src.mipD = false; src.bu |= 1; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.tex); gl.generateMipmap(gl.TEXTURE_2D); } return src; }
    if (src === mainCv) return texOf(MAIN);
    let rec = TEX.get(src);
    if (rec && rec.tex && rec.ep === ctxEpoch) { // known: reading an element's size is slow, so images are checked once a frame and canvases only for a new drawing or size
      if (rec.cv ? rec.v === (src.__glv | 0) && rec.w === src.width && rec.h === src.height : rec.last === X.frame) { rec.last = X.frame; return rec; }
    }
    const w = src.naturalWidth || src.videoWidth || src.width, h = src.naturalHeight || src.videoHeight || src.height;
    if (!(w > 0 && h > 0)) return null;
    if (rec && rec.tex && rec.ep === ctxEpoch && rec.w === w && rec.h === h && (!rec.cv || rec.v === (src.__glv | 0))) { rec.last = X.frame; return rec; }
    if (!rec) { rec = { rd: false, bu: 0, tex: null, w: 0, h: 0, flip: false, mips: false, cv: isCanvas(src), v: -1, ups: 0, last: 0, bytes: 0, ep: 0, ref: typeof WeakRef === 'function' ? new WeakRef(src) : null }; TEX.set(src, rec); if (REG) REG.register(src, rec); }
    if (rec.ep !== ctxEpoch) { rec.tex = null; rec.bytes = 0; rec.ep = ctxEpoch; rec.ups = 0; rec.job = null; }
    dropJob(rec);
    // a full batch may still name this texture
    if (rec.tex) settleAny(rec);
    const pack = canPack(rec, src, w, h), tw = pack ? (w + 3) & ~3 : w, th = pack ? (h + 3) & ~3 : h, fresh = !rec.tex || rec.w !== w || rec.h !== h;
    if (fresh) { if (rec.tex) { gl.deleteTexture(rec.tex); X.texBytes -= rec.bytes; } rec.tex = gl.createTexture(); }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, rec.tex);
    try { if (tw !== w || th !== h) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, px || src); } // BC7 wants multiples of 4: a clear edge
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, px || src); } catch (e) { return null; } // a closed bitmap or a broken image
    rec.ups++; rec.mips = !rec.cv || rec.ups < 3; // a canvas that keeps changing is not worth a mip chain each time
    if (rec.mips) gl.generateMipmap(gl.TEXTURE_2D);
    X.texBytes += (rec.mips ? 1.34 : 1) * tw * th * 4 - (fresh ? 0 : rec.bytes); rec.bytes = (rec.mips ? 1.34 : 1) * tw * th * 4;
    rec.w = w; rec.h = h; rec.tw = tw; rec.th = th; rec.packed = false; if (pack) queuePack(rec); rec.v = src.__glv | 0; rec.last = X.frame; TEXLIST.add(rec); X.stats.uploads++;
    if (X.onUpload && !rec.cv) X.onUpload(src);
    if (X.debug) why('upload ' + (src.id || src.__n || (src.src ? src.src.replace(/^.*\//, '') : src.constructor.name)) + ' ' + w + 'x' + h);
    return rec;
  }
  /* Painted sheets become BC7 on the card (js/08y-texpack.js), a quarter of the memory: drawn from the RGBA8 upload at first, encoded a few
     bands of blocks a frame, then swapped. Only sheets with a name (__pn, from pimg) in the tilted view; top-down keeps its exact pixels. */
  const PACK = { q: [], E: null, ep: 0, timer: 0, at: 0, off: false, wait: 0, n: 16384, t0: 0 };
  function canPack(rec, src, w, h) { return !rec.raw && !rec.cv && !!src.__pn && w * h >= 65536 && !PACK.off && typeof V25 !== 'undefined' && V25.on && X.texpack && !X.packSkip.test(src.__pn); }
  function queuePack(rec) { rec.job = { l: 0, x: 0, y: 0, ny: 0, dst: null, bytes: 0 }; PACK.q.push(rec); PACK.wait += rec.bytes; if (!PACK.timer) PACK.timer = setInterval(packIdle, 12); }
  function dropJob(rec) { const j = rec.job; if (!j) return; rec.job = null; PACK.wait -= rec.bytes; const i = PACK.q.indexOf(rec); if (i >= 0) PACK.q.splice(i, 1); if (j.dst) { if (rec.ep === ctxEpoch) gl.deleteTexture(j.dst); X.texBytes -= j.bytes; } }
  function packIdle() { if (!PACK.q.length) { clearInterval(PACK.timer); PACK.timer = 0; } else if (packFree() || performance.now() - PACK.at > 100) packStep(0); } // no frames are being drawn, or none that matter
  function packFree() { return X.dark || (typeof G !== 'undefined' && G.state !== 'play'); } // X.dark: the drop is held on a black screen (frame() in 11-main)
  function packStep(blocks) { // encode about that many 4x4 blocks; 0: as many as this card does in about 25 ms (PACK.n, learned as it goes)
    if (!PACK.q.length || lost) return;
    if (PACK.ep !== ctxEpoch) { PACK.ep = ctxEpoch; PACK.E = TexPack(gl); curProg = null; }
    const ok = PACK.E ? PACK.E.ready() : null; curFbo = undefined;
    if (ok === false) return;
    if (ok && PACK.E.busy()) return; // never more than one helping in the card's queue
    if (!blocks) { const t = performance.now() - PACK.t0; if (PACK.t0) PACK.n = t < 25 ? Math.min(131072, PACK.n * 1.5) : t > 50 ? Math.max(2048, PACK.n / 2) : PACK.n; blocks = PACK.n; PACK.t0 = performance.now(); } else PACK.t0 = 0;
    if (!ok) { PACK.off = true; while (PACK.q.length) dropJob(PACK.q[0]); return; }
    while (blocks > 0 && PACK.q.length) {
      const rec = PACK.q[0], j = rec.job;
      if (!j.dst) { j.dst = PACK.E.alloc(rec.tw, rec.th); j.bytes = PACK.E.size(rec.tw, rec.th); X.texBytes += j.bytes; }
      const n = PACK.E.step(rec.tex, j.dst, rec.tw, rec.th, j, blocks); if (n) blocks -= Math.max(n, 512); // a small mip still costs a render pass
      if (!n) { PACK.q.shift(); PACK.wait -= rec.bytes; gl.deleteTexture(rec.tex); X.texBytes -= rec.bytes; rec.tex = j.dst; rec.bytes = j.bytes; rec.job = null; rec.packed = true; X.packs++; }
    }
    PACK.E.mark(); blendOn = false; curProg = null; curFbo = undefined; if (bTarget) tDirty = true; else bBlend = -1; // the state step() changed
  }
  function rawOf(src) { // a sheet whose texture has to be exactly its size (patterns, shader passes)
    let r = texOf(src); if (!r || !r.tw || (r.tw === r.w && r.th === r.h)) return r;
    settleAny(r); dropRec(r); r.raw = true; r.packed = false; return texOf(src);
  }
  function trimTextures() { // over budget: let go of what hasn't been drawn for a while, oldest first
    if (X.texBytes <= X.texBudget) return;
    const old = []; for (const r of TEXLIST) if (r.tex && X.frame - r.last > 240) old.push(r);
    old.sort((a, b) => a.last - b.last);
    for (const r of old) { if (X.texBytes <= X.texBudget * 0.85) break; const s = r.ref && r.ref.deref(); if (s) TEX.delete(s); dropRec(r); }
  }
  function slotFor(rec, smp) {
    for (let i = 0; i < nslot; i++) if (slotTex[i] === rec && slotSmp[i] === smp) return i;
    if (nslot === NS) { if (X.debug) why('textures'); softFlush(); }
    slotTex[nslot] = rec; slotSmp[nslot] = smp; rec.rd = true; return nslot++;
  }

  /* ---------- flushing ---------- */
  function useProg(P, t) { if (curProg !== P) { gl.useProgram(P.p); curProg = P; P.w = 0; } if (P.w !== t._w || P.h !== t._h) { gl.uniform2f(P.res, 2 / t._w, 2 / t._h); P.w = t._w; P.h = t._h; } }
  function sync() { // GL state for the open batch, after it was taken up again without touching GL
    tDirty = false; const t = bTarget; if (!t) return;
    bindFbo(t); if (bBlend >= 0) setBlend(bBlend);
    if (bClip) { gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0x80, 0x80); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); gl.stencilMask(0); } else gl.disable(gl.STENCIL_TEST);
    if (bAdv && advCopy) { useProg(PROG_ADV, t); gl.uniform1i(PROG_ADV.mode, bAdv); gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, advCopy.tex); gl.bindSampler(14, SMP.near); }
    else useProg(PROG, t);
  }
  function park() { // set the open batch aside on its surface
    const t = bTarget; if (!t) return;
    if (!ni) { nv = ni = nslot = 0; return; }
    if (bAdv) { flush(); return; } // (never happens: those are drawn as they are emitted)
    t.pk = true; t.pkB = CUR; t.pkNv = nv; t.pkNi = ni; t.pkNs = nslot; t.pkBlend = bBlend; t.pkClip = bClip;
    for (let i = 0; i < nslot; i++) { t.pkTex[i] = slotTex[i]; t.pkSmp[i] = slotSmp[i]; }
    PARK.push(t); X.stats.parks++;
    CUR = SPARE.pop() || newSet(); VF = CUR.f; VU = CUR.u; IB = CUR.i; nv = ni = nslot = 0;
  }
  function unpark(t) { // make t's parked batch the open one (the open batch must be empty or parked)
    SPARE.push(CUR); CUR = t.pkB; VF = CUR.f; VU = CUR.u; IB = CUR.i; nv = t.pkNv; ni = t.pkNi; nslot = t.pkNs;
    for (let i = 0; i < nslot; i++) { slotTex[i] = t.pkTex[i]; slotSmp[i] = t.pkSmp[i]; t.pkTex[i] = t.pkSmp[i] = null; }
    bBlend = t.pkBlend; bAdv = 0; bClip = t.pkClip; t.pk = false; t.pkB = null; t.pkClip = null;
    unlist(t);
    bTarget = t; tDirty = true;
  }
  function unlist(t) { let k = PARK.indexOf(t); if (k < 0) return; for (; k < PARK.length - 1; k++) PARK[k] = PARK[k + 1]; PARK.pop(); } // (splice makes an array each time)
  function dropPark(t) { if (!t.pk) return; SPARE.push(t.pkB); for (let i = 0; i < t.pkNs; i++) t.pkTex[i] = t.pkSmp[i] = null; t.pk = false; t.pkB = null; t.pkClip = null; unlist(t); }
  function drawPark(t) { unpark(t); flush(); }
  function drawParked() { while (PARK.length) drawPark(PARK[PARK.length - 1]); }
  function settle(r) { // draw the parked batches that sample r (no open batch)
    for (let i = PARK.length - 1; i >= 0; i--) { const P = PARK[i]; if (P === r) continue; for (let j = 0; j < P.pkNs; j++) if (P.pkTex[j] === r) { drawPark(P); i = Math.min(i, PARK.length); break; } }
  }
  function detour(fn, arg) { // run fn with the open batch set aside, then take it up again
    const cur = bTarget, sb = bBlend, sc = bClip, sa = bAdv; park(); fn(arg);
    bTarget = cur; if (cur && cur.pk) unpark(cur); else { nv = ni = nslot = 0; bBlend = sb; bClip = sc; bAdv = sa; }
    tDirty = true;
  }
  function settleAny(r) { // r (a texture record or a surface) is about to change: draw every batch that samples it first
    if (!r.rd) return; r.rd = false;
    for (let i = 0; i < nslot; i++) if (slotTex[i] === r) { flush(); break; }
    if (PARK.length) detour(settle, r); settleLate(r);
  }
  function switchTo(t) { // drawing moves to surface t
    park(); if (t.rd) { t.rd = false; bTarget = null; settleLate(t); if (PARK.length) settle(t); }
    if (t.pk) unpark(t); else { nv = ni = nslot = 0; bClip = null; if (bAdv) { bBlend = -1; bAdv = 0; } }
    bTarget = t; tDirty = true;
  }
  /* A surface made with late: true (the light, glow and shape buffers of the game) keeps its full batches on the GPU's side, in t.dq, and
     draws them all when it is read. Else each one that fills up while the scene is drawn would end the scene's render pass, and
     its whole multisampled buffer would be written out and read back. A whole-buffer clear waits the same way (t.clr). */
  let direct = false; // a path or a clip is going through the stencil: in order, now
  function softFlush() {
    const t = bTarget; if (!t || !t.late || !ni || bAdv || bClip || direct) return flush();
    if (X.debug) X.stats.late = (X.stats.late | 0) + 1;
    pushRamps(); const e = DPOOL.pop() || { b: newBuf(), n: 0, bl: 0, ns: 0, tx: new Array(NS), sm: new Array(NS) }; upload(e.b);
    e.n = ni; e.bl = bBlend; e.ns = nslot; for (let i = 0; i < nslot; i++) { e.tx[i] = slotTex[i]; e.sm[i] = slotSmp[i]; }
    t.dq.push(e); X.stats.verts += nv; nv = ni = nslot = 0;
  }
  function dropLate(t) { for (const e of t.dq) DPOOL.push(e); t.dq.length = 0; t.clr = false; }
  function late(t) { // draw what waits on t (t is or becomes the bound target; the caller restores the batch state)
    if (!t.dq.length && !t.clr) return; const bb = bBlend, ba = bAdv; bindFbo(t);
    if (t.clr) { t.clr = false; gl.disable(gl.SCISSOR_TEST); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, t.opaque ? 1 : 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.disable(gl.STENCIL_TEST); useProg(PROG, t);
    for (const e of t.dq) { setBlend(e.bl); gl.bindVertexArray(e.b.vao); for (let i = 0; i < e.ns; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, e.tx[i].tex); gl.bindSampler(i, e.sm[i]); e.tx[i].bu |= 1 << i; e.tx[i] = e.sm[i] = null; }
      unhook(t, e.ns);
      gl.drawElements(gl.TRIANGLES, e.n, gl.UNSIGNED_SHORT, 0); X.stats.draws++; DPOOL.push(e); }
    if (t.dq.length) counted(t); t.dq.length = 0; t.msDirty = !!t.msaa; bBlend = bb; bAdv = ba; tDirty = true;
  }
  function drawLate(t) { bTarget = t; late(t); }
  function settleLate(r) { for (const t of LATE) if (t !== r) for (const e of t.dq) if (e.tx.indexOf(r) >= 0) { detour(drawLate, t); break; } }
  function drawAllLate() { for (const t of LATE) if (t.dq.length || t.clr) detour(drawLate, t); }
  function pushRamps() {
    if (rampHi < rampLo) return;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); // the ramp bytes are premultiplied already
    gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D, rampTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, rampLo, 256, rampHi - rampLo + 1, gl.RGBA, gl.UNSIGNED_BYTE, RAMP, rampLo * 1024);
    gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D, parTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, rampLo, 2, rampHi - rampLo + 1, gl.RGBA, gl.FLOAT, PAR, rampLo * 8);
    rampLo = RAMP_H; rampHi = -1; gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }
  function upload(b) {
    gl.bindVertexArray(b.vao); gl.bindBuffer(gl.ARRAY_BUFFER, b.vb);
    gl.bufferData(gl.ARRAY_BUFFER, VF, gl.STREAM_DRAW, 0, nv * STRIDE); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, IB, gl.STREAM_DRAW, 0, ni);
  }
  function unhook(t, n) { // t is still bound from when it was sampled: GL refuses to draw into it (units from n up; the ones below were just set)
    if (!t.bu || t.ms) return; for (let i = n; i < NS; i++) if (t.bu >> i & 1) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, null); } t.bu = 0;
  }
  function flush() {
    if (bTarget && (bTarget.dq.length || bTarget.clr)) late(bTarget);
    if (tDirty) sync();
    if (!ni || !bTarget) { nv = ni = 0; return; }
    bindFbo(bTarget);
    pushRamps(); const b = bufs[bufI]; bufI = (bufI + 1) % NBUF; upload(b);
    for (let i = 0; i < nslot; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, slotTex[i].tex); gl.bindSampler(i, slotSmp[i]); slotTex[i].bu |= 1 << i; }
    unhook(bTarget, nslot);
    gl.drawElements(gl.TRIANGLES, ni, gl.UNSIGNED_SHORT, 0);
    X.stats.draws++; X.stats.verts += nv; bTarget.msDirty = !!bTarget.msaa; bTarget.mipD = bTarget.mips; counted(bTarget);
    nv = ni = 0; nslot = 0;
  }
  function setBlend(b) {
    bBlend = b; bAdv = b >= 20 ? b : 0;
    if (bAdv) { if (blendOn) { gl.disable(gl.BLEND); blendOn = false; } return; }
    if (!blendOn) { gl.enable(gl.BLEND); blendOn = true; }
    const O = gl.ONE, Z = gl.ZERO, SA = gl.SRC_ALPHA, ISA = gl.ONE_MINUS_SRC_ALPHA, DA = gl.DST_ALPHA, IDA = gl.ONE_MINUS_DST_ALPHA;
    switch (b) {
      case 1: gl.blendFunc(O, O); break;
      case 2: gl.blendFuncSeparate(gl.DST_COLOR, ISA, O, ISA); break;
      case 3: gl.blendFuncSeparate(O, gl.ONE_MINUS_SRC_COLOR, O, ISA); break;
      case 4: gl.blendFunc(Z, ISA); break;
      case 5: gl.blendFunc(Z, SA); break;
      case 6: gl.blendFunc(DA, Z); break;
      case 7: gl.blendFunc(DA, ISA); break;
      case 8: gl.blendFunc(IDA, O); break;
      case 9: gl.blendFunc(O, Z); break;
      case 10: gl.blendFunc(IDA, Z); break;
      case 11: gl.blendFunc(IDA, SA); break;
      case 12: gl.blendFunc(IDA, ISA); break;
      default: gl.blendFunc(O, ISA);
    }
  }
  /* make c's target, blend mode and clip the current batch state; returns the additive flag for the info word */
  function begin(c) {
    const t = c._t; let b = c._blend, add = 0; pRec = null;
    if (b === 1 && (t.opaque || t.glow)) { b = 0; add = 16 << 8; }
    else if (b === 2 && !t.opaque) b = 33; // multiply needs the backdrop's alpha: only exact as a blend function on an opaque target
    if (bTarget !== t) switchTo(t);
    if (bBlend !== b || bClip !== c._clip || bAdv) {
      if (X.debug && ni) why(bAdv || b >= 20 ? 'adv' : bBlend !== b ? 'blend:' + BNAME[bBlend] + '>' + BNAME[b] : 'clip');
      softFlush(); if (t.late && (b >= 20 || c._clip || t.clipObj)) flush();
      if (bBlend !== b) setBlend(b);
      if (t.clipObj !== c._clip) applyClip(t, c._clip);
      { bClip = c._clip; if (bClip) { gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0x80, 0x80); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); gl.stencilMask(0); } else gl.disable(gl.STENCIL_TEST); }
      if (bAdv) { const d = copyOf(t); advCopy = d; useProg(PROG_ADV, t); gl.uniform1i(PROG_ADV.mode, bAdv); gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, d.tex); gl.bindSampler(14, SMP.near); X.stats.adv++; }
      else useProg(PROG, t);
    }
    return add;
  }
  let pRec = null, pSmp = null; // the pattern texture of the paint in use: a flush in the middle of a shape must give it a slot again
  function why(k) { if (X.debug > 1) { const m = (new Error().stack || '').split('\n').find((l, i) => i > 1 && !/08z-gl/.test(l)); if (m) k += ' @' + m.replace(/^\s*at\s+/, '').replace(/\(?https?:\/\/[^/]+\/js\//, '(').replace(/\?v=[^:]*/, ''); } const w = X.stats.why || (X.stats.why = {}); w[k] = (w[k] | 0) + 1; }
  function need(v, i) { if (nv + v > MAXV || ni + i > MAXI) { if (X.debug) why('full'); softFlush(); if (pRec) pInfo = ((pInfo & ~0x0F00) | slotFor(pRec, pSmp) << 8) >>> 0; } }

  /* ---------- colours ---------- */
  const COL = new Map(); let scratch2d = null;
  const HEXV = c => c <= 57 ? c - 48 : (c | 32) - 87;
  function parseColor(s) { // -> [r, g, b (0-255), a (0-1)] or null
    let c = COL.get(s); if (c !== undefined) return c;
    c = null;
    const n = s.length, c0 = s.charCodeAt(0);
    if (c0 === 35) {
      if (n === 7 || n === 9) c = [HEXV(s.charCodeAt(1)) * 16 + HEXV(s.charCodeAt(2)), HEXV(s.charCodeAt(3)) * 16 + HEXV(s.charCodeAt(4)), HEXV(s.charCodeAt(5)) * 16 + HEXV(s.charCodeAt(6)), n === 9 ? (HEXV(s.charCodeAt(7)) * 16 + HEXV(s.charCodeAt(8))) / 255 : 1];
      else if (n === 4 || n === 5) c = [HEXV(s.charCodeAt(1)) * 17, HEXV(s.charCodeAt(2)) * 17, HEXV(s.charCodeAt(3)) * 17, n === 5 ? HEXV(s.charCodeAt(4)) * 17 / 255 : 1];
      if (c && !(c[0] >= 0 && c[1] >= 0 && c[2] >= 0 && c[3] >= 0)) c = null;
    } else if (c0 === 114 && s.charCodeAt(1) === 103 && s.charCodeAt(2) === 98 && s.indexOf('%') < 0 && s.indexOf('/') < 0) {
      const i = s.indexOf('('), p = s.slice(i + 1, n - 1).split(',');
      if (p.length >= 3 && s.charCodeAt(n - 1) === 41) { const r = +p[0], g = +p[1], b = +p[2], a = p.length > 3 ? +p[3] : 1;
        if (r === r && g === g && b === b && a === a) c = [r < 0 ? 0 : r > 255 ? 255 : Math.round(r), g < 0 ? 0 : g > 255 ? 255 : Math.round(g), b < 0 ? 0 : b > 255 ? 255 : Math.round(b), a < 0 ? 0 : a > 1 ? 1 : a]; else c = false; }
    }
    if (c === null) { // named colours, hsl() and the rest: let a real 2D context normalise it
      const g = scratch(); g.fillStyle = '#010203'; g.fillStyle = s; const v = g.fillStyle;
      if (v === '#010203' && s.replace(/\s/g, '').toLowerCase() !== '#010203') c = false; else c = v !== s ? parseColor(v) : false;
    }
    if (COL.size > 6000) COL.clear();
    COL.set(s, c || false); return c || false;
  }
  const MTXT = new Map(); // text sizes by font and string (emptied when a web font arrives)
  function scratch() { return scratch2d || (scratch2d = document.createElement('canvas').getContext('2d')); }

  /* ---------- gradients and patterns (recorded on the native objects by the 2D patches) ---------- */
  function bakeRamp(m) { // 256 premultiplied texels; between stops the canvas interpolates colour and alpha separately (not premultiplied)
    const st = []; for (let i = 0; i < m.s.length; i += 2) { const c = parseColor(m.s[i + 1]) || [0, 0, 0, 0]; st.push([Math.min(1, Math.max(0, m.s[i])), c[0], c[1], c[2], c[3]]); }
    st.sort((a, b) => a[0] - b[0]);
    const out = m.ramp || (m.ramp = new Uint8Array(1024));
    if (!st.length) { out.fill(0); m.rv = m.v; return; }
    let k = 0;
    for (let i = 0; i < 256; i++) {
      const t = i / 255; while (k < st.length - 1 && st[k + 1][0] <= t) k++;
      const a = st[k], b = st[Math.min(st.length - 1, k + 1)], o = i * 4; let r, g, bl, al;
      if (t <= a[0] || b[0] <= a[0]) { const q = t < a[0] ? st[0] : a; r = q[1]; g = q[2]; bl = q[3]; al = q[4]; }
      else { const f = (t - a[0]) / (b[0] - a[0]); r = a[1] + (b[1] - a[1]) * f; g = a[2] + (b[2] - a[2]) * f; bl = a[3] + (b[3] - a[3]) * f; al = a[4] + (b[4] - a[4]) * f; }
      out[o] = r * al + 0.5; out[o + 1] = g * al + 0.5; out[o + 2] = bl * al + 0.5; out[o + 3] = al * 255 + 0.5;
    }
    m.rv = m.v;
  }
  function rampRow(m) {
    if (m.ep === epoch && m.rv === m.v && m.row >= 0) return m.row;
    if (m.rv !== m.v || !m.ramp) bakeRamp(m);
    if (rampN >= RAMP_H) { flush(); if (PARK.length) detour(drawParked); drawAllLate(); rampN = 0; epoch++; }
    const row = rampN++; RAMP.set(m.ramp, row * 1024);
    const p = m.p, o = row * 8;
    if (m.k === 3) { PAR[o] = p[0]; PAR[o + 1] = p[1]; PAR[o + 2] = p[2]; PAR[o + 4] = p[3]; PAR[o + 5] = p[4]; PAR[o + 6] = p[5]; }
    if (row < rampLo) rampLo = row; if (row > rampHi) rampHi = row;
    m.ep = epoch; m.row = row; return row;
  }

  /* ---------- the context ---------- */
  const IDENT = [1, 0, 0, 1, 0, 0];
  class Ctx {
    constructor(t) { this._t = t; this.gl = true; this.canvas = t.isMain ? mainCv : t; this._stack = []; this._sn = 0; this._px = []; this._subs = []; this._closed = []; this._reset(); }
    _reset() {
      this.a = 1; this.b = 0; this.c = 0; this.d = 1; this.e = 0; this.f = 0;
      this._ga = 1; this._blend = 0; this._fs = '#000000'; this._fc = [0, 0, 0, 1]; this._fp = null; this._ss = '#000000'; this._sc = [0, 0, 0, 1]; this._sp = null;
      this.lineWidth = 1; this.lineCap = 'butt'; this.lineJoin = 'miter'; this.miterLimit = 10; this._dash = null; this.lineDashOffset = 0;
      this.font = '10px sans-serif'; this.textAlign = 'start'; this.textBaseline = 'alphabetic'; this.imageSmoothingEnabled = true; this.imageSmoothingQuality = 'low';
      this._clip = null; this._sn = 0; this._px.length = 0; this._subs.length = 0; this._closed.length = 0; this._cx = 0; this._cy = 0; this._has = false;
      this.shadowBlur = 0; this.shadowColor = 'rgba(0,0,0,0)'; this.shadowOffsetX = 0; this.shadowOffsetY = 0; this.filter = 'none';
    }
    /* state */
    save() { // the entries are kept and filled again: a new array each time was a good part of a frame's garbage
      const q = this._stack[this._sn] || (this._stack[this._sn] = { n: new Float64Array(10), blend: 0, fs: null, fc: null, fp: null, ss: null, sc: null, sp: null, cap: null, join: null, dash: null, font: null, ta: null, tb: null, clip: null, smooth: true }), n = q.n; this._sn++;
      n[0] = this.a; n[1] = this.b; n[2] = this.c; n[3] = this.d; n[4] = this.e; n[5] = this.f; n[6] = this._ga; n[7] = this.lineWidth; n[8] = this.miterLimit; n[9] = this.lineDashOffset;
      q.blend = this._blend; q.fs = this._fs; q.fc = this._fc; q.fp = this._fp; q.ss = this._ss; q.sc = this._sc; q.sp = this._sp; q.cap = this.lineCap; q.join = this.lineJoin; q.dash = this._dash; q.font = this.font; q.ta = this.textAlign; q.tb = this.textBaseline; q.clip = this._clip; q.smooth = this.imageSmoothingEnabled; }
    restore() { if (!this._sn) return; const q = this._stack[--this._sn], n = q.n; this.a = n[0]; this.b = n[1]; this.c = n[2]; this.d = n[3]; this.e = n[4]; this.f = n[5]; this._ga = n[6]; this.lineWidth = n[7]; this.miterLimit = n[8]; this.lineDashOffset = n[9];
      this._blend = q.blend; this._fs = q.fs; this._fc = q.fc; this._fp = q.fp; this._ss = q.ss; this._sc = q.sc; this._sp = q.sp; this.lineCap = q.cap; this.lineJoin = q.join; this._dash = q.dash; this.font = q.font; this.textAlign = q.ta; this.textBaseline = q.tb; this._clip = q.clip; this.imageSmoothingEnabled = q.smooth; q.fp = q.sp = q.clip = null; }
    get globalAlpha() { return this._ga; } set globalAlpha(v) { if (v >= 0 && v <= 1) this._ga = +v; }
    get globalCompositeOperation() { return BNAME[this._blend]; } set globalCompositeOperation(v) { const b = B[v]; if (b !== undefined) this._blend = b; }
    get fillStyle() { return this._fs; }
    set fillStyle(v) { if (typeof v === 'string') { const c = parseColor(v); if (c) { this._fs = v; this._fc = c; this._fp = null; } } else if (v && (v.__g || v.__p)) { this._fs = v; this._fp = v; } }
    get strokeStyle() { return this._ss; }
    set strokeStyle(v) { if (typeof v === 'string') { const c = parseColor(v); if (c) { this._ss = v; this._sc = c; this._sp = null; } } else if (v && (v.__g || v.__p)) { this._ss = v; this._sp = v; } }
    setLineDash(a) { this._dash = a && a.length ? (a.length & 1 ? a.concat(a) : a.slice()) : null; }
    getLineDash() { return this._dash ? this._dash.slice() : []; }
    /* transform */
    translate(x, y) { this.e += this.a * x + this.c * y; this.f += this.b * x + this.d * y; }
    scale(x, y) { this.a *= x; this.b *= x; this.c *= y; this.d *= y; }
    rotate(r) { const co = Math.cos(r), si = Math.sin(r), a = this.a, b = this.b, c = this.c, d = this.d; this.a = a * co + c * si; this.b = b * co + d * si; this.c = c * co - a * si; this.d = d * co - b * si; }
    transform(a, b, c, d, e, f) { const A = this.a, Bq = this.b, C = this.c, D = this.d; this.a = A * a + C * b; this.b = Bq * a + D * b; this.c = A * c + C * d; this.d = Bq * c + D * d; this.e += A * e + C * f; this.f += Bq * e + D * f; }
    setTransform(a, b, c, d, e, f) { if (typeof a === 'object' && a) { f = a.f; e = a.e; d = a.d; c = a.c; b = a.b; a = a.a; } else if (a === undefined) { a = 1; b = 0; c = 0; d = 1; e = 0; f = 0; } this.a = a; this.b = b; this.c = c; this.d = d; this.e = e; this.f = f; }
    resetTransform() { this.a = 1; this.b = 0; this.c = 0; this.d = 1; this.e = 0; this.f = 0; }
    getTransform() { return { a: this.a, b: this.b, c: this.c, d: this.d, e: this.e, f: this.f }; }
    /* paths (kept in device space, as the canvas does) */
    beginPath() { this._px.length = 0; this._subs.length = 0; this._closed.length = 0; this._has = false; }
    _pt(x, y) { this._px.push(this.a * x + this.c * y + this.e, this.b * x + this.d * y + this.f); this._cx = x; this._cy = y; }
    moveTo(x, y) { this._subs.push(this._px.length); this._closed.push(0); this._pt(x, y); this._has = true; this._sx = x; this._sy = y; }
    lineTo(x, y) { if (!this._has) return this.moveTo(x, y); this._pt(x, y); }
    closePath() { if (!this._has) return; const s = this._subs[this._subs.length - 1]; this._closed[this._closed.length - 1] = 1; const x = this._px[s], y = this._px[s + 1]; this._subs.push(this._px.length); this._closed.push(0); this._px.push(x, y); this._cx = this._sx; this._cy = this._sy; }
    rect(x, y, w, h) { this.moveTo(x, y); this._pt(x + w, y); this._pt(x + w, y + h); this._pt(x, y + h); this.closePath(); }
    roundRect(x, y, w, h, r) {
      if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
      let q = typeof r === 'number' ? [r, r, r, r] : Array.isArray(r) ? (r.length === 1 ? [r[0], r[0], r[0], r[0]] : r.length === 2 ? [r[0], r[1], r[0], r[1]] : r.length === 3 ? [r[0], r[1], r[2], r[1]] : r.slice(0, 4)) : [0, 0, 0, 0];
      q = q.map(v => typeof v === 'object' && v ? v.x || 0 : +v || 0); const k = Math.min(1, w / Math.max(1e-9, q[0] + q[1]), w / Math.max(1e-9, q[3] + q[2]), h / Math.max(1e-9, q[0] + q[3]), h / Math.max(1e-9, q[1] + q[2])); q = q.map(v => v * k);
      this.moveTo(x + q[0], y); this.lineTo(x + w - q[1], y); if (q[1]) this.arc(x + w - q[1], y + q[1], q[1], -Math.PI / 2, 0);
      this.lineTo(x + w, y + h - q[2]); if (q[2]) this.arc(x + w - q[2], y + h - q[2], q[2], 0, Math.PI / 2);
      this.lineTo(x + q[3], y + h); if (q[3]) this.arc(x + q[3], y + h - q[3], q[3], Math.PI / 2, Math.PI);
      this.lineTo(x, y + q[0]); if (q[0]) this.arc(x + q[0], y + q[0], q[0], Math.PI, Math.PI * 1.5); this.closePath();
    }
    _k() { return Math.sqrt(Math.abs(this.a * this.d - this.b * this.c)); }
    arc(x, y, r, a0, a1, ccw) { this.ellipse(x, y, r, r, 0, a0, a1, ccw); }
    ellipse(x, y, rx, ry, rot, a0, a1, ccw) {
      if (!(rx >= 0 && ry >= 0) || a0 !== a0 || a1 !== a1) return;
      const T = Math.PI * 2; let sw = a1 - a0;
      if (!ccw) { if (sw >= T) sw = T; else if (sw < 0) sw = T - ((-sw) % T); } else { if (sw <= -T) sw = -T; else if (sw > 0) sw = -(T - (sw % T)); } // as browsers do it: a start that is past the end wraps to a full turn less the difference
      const rd = Math.max(rx, ry) * this._k(), n = Math.max(2, Math.ceil(Math.abs(sw) * 1.3), Math.min(256, Math.ceil(Math.abs(sw) * Math.sqrt(rd) * 0.85) + 1));
      const cr = rot ? Math.cos(rot) : 1, sr = rot ? Math.sin(rot) : 0, st = sw / n, cs = Math.cos(st), sn = Math.sin(st);
      let ux = Math.cos(a0), uy = Math.sin(a0); const P = this._px;
      for (let i = 0; i <= n; i++) {
        const lx = ux * rx, ly = uy * ry, px = x + lx * cr - ly * sr, py = y + lx * sr + ly * cr;
        if (i === 0 && !this._has) this.moveTo(px, py); else P.push(this.a * px + this.c * py + this.e, this.b * px + this.d * py + this.f); // _pt, without boxing its numbers
        if (i === n) { this._cx = px; this._cy = py; }
        const nx = ux * cs - uy * sn; uy = ux * sn + uy * cs; ux = nx;
      }
    }
    arcTo(x1, y1, x2, y2, r) { // the tangent arc between the two lines
      if (!this._has) this.moveTo(x1, y1);
      const x0 = this._cx, y0 = this._cy, ax = x0 - x1, ay = y0 - y1, bx = x2 - x1, by = y2 - y1, la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
      if (la < 1e-9 || lb < 1e-9 || !r) return this.lineTo(x1, y1);
      const co = (ax * bx + ay * by) / (la * lb), cr = ax * by - ay * bx; if (Math.abs(cr) < 1e-9) return this.lineTo(x1, y1);
      const th = Math.acos(Math.max(-1, Math.min(1, co))), d = r / Math.tan(th / 2), t1x = x1 + ax / la * d, t1y = y1 + ay / la * d, t2x = x1 + bx / lb * d, t2y = y1 + by / lb * d;
      const s = cr < 0 ? 1 : -1, cx = t1x + s * (-ay / la) * r * -1, cy = t1y + s * (ax / la) * r * -1;
      this.lineTo(t1x, t1y); this.arc(cx, cy, r, Math.atan2(t1y - cy, t1x - cx), Math.atan2(t2y - cy, t2x - cx), cr > 0);
    }
    quadraticCurveTo(cx, cy, x, y) { if (!this._has) this.moveTo(cx, cy); const x0 = this._cx, y0 = this._cy, n = Math.max(2, Math.min(48, Math.ceil(Math.sqrt((Math.hypot(cx - x0, cy - y0) + Math.hypot(x - cx, y - cy)) * this._k()) * 0.75)));
      for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; this._pt(u * u * x0 + 2 * u * t * cx + t * t * x, u * u * y0 + 2 * u * t * cy + t * t * y); } }
    bezierCurveTo(c1x, c1y, c2x, c2y, x, y) { if (!this._has) this.moveTo(c1x, c1y); const x0 = this._cx, y0 = this._cy, n = Math.max(3, Math.min(64, Math.ceil(Math.sqrt((Math.hypot(c1x - x0, c1y - y0) + Math.hypot(c2x - c1x, c2y - c1y) + Math.hypot(x - c2x, y - c2y)) * this._k()) * 0.75)));
      for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; this._pt(u * u * u * x0 + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * x, u * u * u * y0 + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * y); } }
    _inv() { const det = this.a * this.d - this.b * this.c; if (Math.abs(det) < 1e-12) return null; const i = 1 / det; return [this.d * i, -this.b * i, -this.c * i, this.a * i, (this.c * this.f - this.d * this.e) * i, (this.b * this.e - this.a * this.f) * i]; }

    /* paint: fills the module's p* variables for a style; false = nothing to draw */
    _paint(col, pat, add, alphaMul) {
      const ga = this._ga * (alphaMul === undefined ? 1 : alphaMul);
      if (!pat) { const a = col[3] * ga; if (a <= 0) return false; const k = a; pCol = ((a * 255 + 0.5) << 24 | (col[2] * k + 0.5) << 16 | (col[1] * k + 0.5) << 8 | (col[0] * k + 0.5)) >>> 0; pInfo = add; pUA = pUB = pUC = pVA = pVB = pVC = 0; return true; }
      if (ga <= 0) return false;
      const v = (ga * 255 + 0.5) | 0; pCol = (v << 24 | v << 16 | v << 8 | v) >>> 0;
      const iv = this._inv(); if (!iv) return false;
      if (pat.__g) {
        const m = pat.__g, row = rampRow(m), p = m.p;
        if (m.k === 2) { const dx = p[2] - p[0], dy = p[3] - p[1], l2 = dx * dx + dy * dy; if (l2 < 1e-12) return false; const gx = dx / l2, gy = dy / l2; // t = (user − p0)·d / |d|²
          pUA = gx * iv[0] + gy * iv[1]; pUB = gx * iv[2] + gy * iv[3]; pUC = gx * (iv[4] - p[0]) + gy * (iv[5] - p[1]); pVA = pVB = pVC = 0; pInfo = (2 | add | row << 16) >>> 0; }
        else { pUA = iv[0]; pUB = iv[2]; pUC = iv[4]; pVA = iv[1]; pVB = iv[3]; pVC = iv[5]; pInfo = (3 | add | row << 16) >>> 0; }
        return true;
      }
      const P = pat.__p, rec = rawOf(P.src); if (!rec) return false;
      let m = iv; if (P.m) { const q = P.m, det = q[0] * q[3] - q[1] * q[2]; if (Math.abs(det) < 1e-12) return false; const i = 1 / det, pi = [q[3] * i, -q[1] * i, -q[2] * i, q[0] * i, (q[2] * q[5] - q[3] * q[4]) * i, (q[1] * q[4] - q[0] * q[5]) * i];
        m = [pi[0] * iv[0] + pi[2] * iv[1], pi[1] * iv[0] + pi[3] * iv[1], pi[0] * iv[2] + pi[2] * iv[3], pi[1] * iv[2] + pi[3] * iv[3], pi[0] * iv[4] + pi[2] * iv[5] + pi[4], pi[1] * iv[4] + pi[3] * iv[5] + pi[5]]; }
      pSmp = rec.mips ? SMP.repMip : SMP.rep; pRec = rec; const unit = slotFor(rec, pSmp), sy = rec.flip ? -1 : 1;
      pUA = m[0] / rec.w; pUB = m[2] / rec.w; pUC = m[4] / rec.w; pVA = sy * m[1] / rec.h; pVB = sy * m[3] / rec.h; pVC = sy * m[5] / rec.h + (rec.flip ? 1 : 0);
      pInfo = (4 | unit << 8 | add) >>> 0; return true;
    }

    /* rectangles */
    fillRect(x, y, w, h) {
      if (lost || !(w === w && h === h) || w === 0 || h === 0) return;
      const add = begin(this); need(4, 6); if (!this._paint(this._fc, this._fp, add)) return;
      const a = this.a, b = this.b, c = this.c, d = this.d, e = this.e, f = this.f, x1 = x + w, y1 = y + h;
      quad(a * x + c * y + e, b * x + d * y + f, a * x1 + c * y + e, b * x1 + d * y + f, a * x1 + c * y1 + e, b * x1 + d * y1 + f, a * x + c * y1 + e, b * x + d * y1 + f);
      if (bAdv) flush();
    }
    clearRect(x, y, w, h) {
      if (lost) return; const t = this._t;
      if (this.b === 0 && this.c === 0 && !this._clip) { // axis aligned: a scissored clear
        let x0 = this.a * x + this.e, x1 = this.a * (x + w) + this.e, y0 = this.d * y + this.f, y1 = this.d * (y + h) + this.f; if (x0 > x1) { const q = x0; x0 = x1; x1 = q; } if (y0 > y1) { const q = y0; y0 = y1; y1 = q; }
        x0 = Math.max(0, Math.round(x0)); y0 = Math.max(0, Math.round(y0)); x1 = Math.min(t._w, Math.round(x1)); y1 = Math.min(t._h, Math.round(y1)); if (x1 <= x0 || y1 <= y0) return;
        if (bTarget !== t) switchTo(t);
        if (t.late && !x0 && !y0 && x1 === t._w && y1 === t._h) { nv = ni = nslot = 0; dropLate(t); t.clr = true; return; }
        flush(); bindFbo(t);
        gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, t._h - y1, x1 - x0, y1 - y0); gl.colorMask(true, true, true, true); gl.clearColor(0, 0, 0, t.opaque ? 1 : 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST); t.msDirty = !!t.msaa; t.mipD = t.mips; return;
      }
      const bl = this._blend, fs = this._fs, fc = this._fc, fp = this._fp, ga = this._ga; this._blend = 4; this._fc = [0, 0, 0, 1]; this._fp = null; this._ga = 1; this.fillRect(x, y, w, h); this._blend = bl; this._fs = fs; this._fc = fc; this._fp = fp; this._ga = ga;
    }
    strokeRect(x, y, w, h) { const px = this._px, su = this._subs, cl = this._closed, has = this._has, cx = this._cx, cy = this._cy; this._px = []; this._subs = []; this._closed = []; this._has = false; this.rect(x, y, w, h); this.stroke(); this._px = px; this._subs = su; this._closed = cl; this._has = has; this._cx = cx; this._cy = cy; }

    /* images */
    drawImage(src, a1, a2, a3, a4, a5, a6, a7, a8) {
      if (lost || !src) return;
      let tint = null, flat = 0; if (src.glTint) { tint = src.glTint; flat = src.glFlat ? 32 << 8 : 0; src = src.glSrc; }
      const t = this._t; let rec;
      if (src === t || (src === mainCv && t === MAIN)) rec = copyOf(t); else rec = texOf(src);
      if (!rec || !rec.tex) return;
      let sx = 0, sy = 0, sw = rec.w, sh = rec.h, dx = a1, dy = a2, dw, dh;
      if (a3 === undefined) { dw = sw; dh = sh; } else if (a5 === undefined) { dw = a3; dh = a4; } else { sx = a1; sy = a2; sw = a3; sh = a4; dx = a5; dy = a6; dw = a7; dh = a8; }
      if (!(dw === dw && dh === dh) || sw === 0 || sh === 0) return;
      const add = begin(this); need(4, 6);
      const ga = this._ga; if (ga <= 0) return;
      const unit = slotFor(rec, !this.imageSmoothingEnabled ? SMP.near : rec.mips ? SMP.mip : SMP.lin);
      if (tint) { const ta = ga * tint[3]; pCol = ((ta * 255 + 0.5) << 24 | (tint[2] * ta + 0.5) << 16 | (tint[1] * ta + 0.5) << 8 | (tint[0] * ta + 0.5)) >>> 0; }
      else { const v = (ga * 255 + 0.5) | 0; pCol = (v << 24 | v << 16 | v << 8 | v) >>> 0; }
      let pR = pCol; if (X.shape) { const al = (ga * 255 + 0.5) | 0; pCol = shapeCol(X.shape[0], al); pR = shapeCol(X.shape[1], al); }
      const info = ((X.shape ? 5 : 1) | unit << 8 | add | flat | (depOn && X.depthLine != null ? Math.max(1, Math.min(65535, Math.round(X.depthLine) + 8192)) << 16 : 0)) >>> 0;
      const tw = rec.tw || rec.w, th = rec.th || rec.h; let u0 = sx / tw, u1 = (sx + sw) / tw, v0 = sy / th, v1 = (sy + sh) / th;
      // the sampled area never leaves the source rectangle (as the canvas does), so atlas cells can't bleed into each other
      let bu0 = (Math.min(sx, sx + sw) + 0.5) / tw, bu1 = (Math.max(sx, sx + sw) - 0.5) / tw, bv0 = (Math.min(sy, sy + sh) + 0.5) / th, bv1 = (Math.max(sy, sy + sh) - 0.5) / th;
      if (bu0 > bu1) bu0 = bu1 = (bu0 + bu1) / 2; if (bv0 > bv1) bv0 = bv1 = (bv0 + bv1) / 2;
      if (rec.flip) { v0 = 1 - v0; v1 = 1 - v1; const q = 1 - bv0; bv0 = 1 - bv1; bv1 = q; }
      const bA = ((bu0 < 0 ? 0 : bu0 > 1 ? 1 : bu0) * 65535 + 0.5 | 0) | ((bv0 < 0 ? 0 : bv0 > 1 ? 1 : bv0) * 65535 + 0.5 | 0) << 16, bB = ((bu1 < 0 ? 0 : bu1 > 1 ? 1 : bu1) * 65535 + 0.5 | 0) | ((bv1 < 0 ? 0 : bv1 > 1 ? 1 : bv1) * 65535 + 0.5 | 0) << 16;
      const a = this.a, b = this.b, c = this.c, d = this.d, e = this.e, f = this.f, x1 = dx + dw, y1 = dy + dh;
      let o = nv * 8; const i0 = nv;
      VF[o] = a * dx + c * dy + e; VF[o + 1] = b * dx + d * dy + f; VF[o + 2] = u0; VF[o + 3] = v0; VU[o + 4] = pCol; VU[o + 5] = info; VU[o + 6] = bA; VU[o + 7] = bB; o += 8;
      VF[o] = a * x1 + c * dy + e; VF[o + 1] = b * x1 + d * dy + f; VF[o + 2] = u1; VF[o + 3] = v0; VU[o + 4] = pR; VU[o + 5] = info; VU[o + 6] = bA; VU[o + 7] = bB; o += 8;
      VF[o] = a * x1 + c * y1 + e; VF[o + 1] = b * x1 + d * y1 + f; VF[o + 2] = u1; VF[o + 3] = v1; VU[o + 4] = pR; VU[o + 5] = info; VU[o + 6] = bA; VU[o + 7] = bB; o += 8;
      VF[o] = a * dx + c * y1 + e; VF[o + 1] = b * dx + d * y1 + f; VF[o + 2] = u0; VF[o + 3] = v1; VU[o + 4] = pCol; VU[o + 5] = info; VU[o + 6] = bA; VU[o + 7] = bB;
      nv += 4; IB[ni++] = i0; IB[ni++] = i0 + 1; IB[ni++] = i0 + 2; IB[ni++] = i0; IB[ni++] = i0 + 2; IB[ni++] = i0 + 3;
      if (this._blend === 9) { /* 'copy' of a whole buffer: handled by the blend function */ }
      if (bAdv) flush();
    }

    /* fills */
    _path2d(P, fn, rule) { // a Path2D: replayed through the current transform (its commands are recorded by patch2D)
      const px = this._px, su = this._subs, cl = this._closed, has = this._has, cx = this._cx, cy = this._cy, sx = this._sx, sy = this._sy, c = P.__c;
      this._px = P2D.px; this._subs = P2D.su; this._closed = P2D.cl; this.beginPath();
      if (c) for (let i = 0; i < c.length; i += 2) this[c[i]].apply(this, c[i + 1]);
      fn.call(this, rule);
      this._px = px; this._subs = su; this._closed = cl; this._has = has; this._cx = cx; this._cy = cy; this._sx = sx; this._sy = sy;
    }
    fill(rule, r2) {
      if (rule && typeof rule === 'object') return this._path2d(rule, this.fill, r2);
      if (lost) return; if (typeof rule !== 'string') rule = 'nonzero';
      const px = this._px, subs = this._subs, ns = subs.length; if (!ns || px.length < 6) return;
      const add = begin(this);
      // look at the subpaths: is each convex, which way does it wind, where is it
      let nsub = 0, simple = true, allPts = 0; const info = FILLI;
      let X0 = 1e30, Y0 = 1e30, X1 = -1e30, Y1 = -1e30;
      for (let s = 0; s < ns; s++) {
        const i0 = subs[s], i1 = s + 1 < ns ? subs[s + 1] : px.length, n = (i1 - i0) >> 1; if (n < 3) continue;
        let x0 = 1e30, y0 = 1e30, x1 = -1e30, y1 = -1e30, area = 0, pos = 0, neg = 0, cdx = 0, cdy = 0, ldx = 0, ldy = 0;
        let ax = px[i1 - 4] , ay = px[i1 - 3], bx = px[i1 - 2], by = px[i1 - 1];
        for (let i = i0; i < i1; i += 2) {
          const cx = px[i], cy = px[i + 1];
          if (cx < x0) x0 = cx; if (cx > x1) x1 = cx; if (cy < y0) y0 = cy; if (cy > y1) y1 = cy;
          area += bx * cy - cx * by;
          const ex = cx - bx, ey = cy - by;
          if (ex * ex + ey * ey > 1e-8) {
            const cr = (bx - ax) * ey - (by - ay) * ex; if (cr > 1e-7) pos++; else if (cr < -1e-7) neg++;
            if (ex > 1e-6) { if (ldx < 0) cdx++; ldx = 1; } else if (ex < -1e-6) { if (ldx > 0) cdx++; ldx = -1; }
            if (ey > 1e-6) { if (ldy < 0) cdy++; ldy = 1; } else if (ey < -1e-6) { if (ldy > 0) cdy++; ldy = -1; }
            ax = bx; ay = by; bx = cx; by = cy;
          }
        }
        const convex = !(pos && neg) && cdx <= 2 && cdy <= 2;
        if (!convex) simple = false;
        const o = nsub * 8; info[o] = i0; info[o + 1] = i1; info[o + 2] = area > 0 ? 1 : -1; info[o + 3] = x0; info[o + 4] = y0; info[o + 5] = x1; info[o + 6] = y1; nsub++; allPts += n;
        if (x0 < X0) X0 = x0; if (y0 < Y0) Y0 = y0; if (x1 > X1) X1 = x1; if (y1 > Y1) Y1 = y1;
        if (nsub >= 256) break;
      }
      if (!nsub) return;
      const t = this._t; if (X1 < 0 || Y1 < 0 || X0 > t._w || Y0 > t._h) return; // off the buffer
      if (t.ss) { toMulti(t); begin(this); }
      if (simple && nsub > 1) { // several convex pieces: fine as plain fans if they can't interact
        const solid = !this._fp && this._fc[3] * this._ga >= 0.999 && this._blend === 0 && rule !== 'evenodd';
        let same = true; for (let i = 1; i < nsub; i++) if (info[i * 8 + 2] !== info[2]) { same = false; break; }
        if (!(solid && same)) {
          if (nsub > 16) simple = false;
          else outer: for (let i = 0; i < nsub; i++) for (let j = i + 1; j < nsub; j++) { const p = i * 8, q = j * 8; if (info[p + 3] < info[q + 5] && info[q + 3] < info[p + 5] && info[p + 4] < info[q + 6] && info[q + 4] < info[p + 6]) { simple = false; break outer; } }
        }
      }
      if (simple) {
        if (!this._paint(this._fc, this._fp, add)) return;
        for (let k = 0; k < nsub; k++) fan(px, info[k * 8], info[k * 8 + 1]);
        if (bAdv) flush();
        return;
      }
      if (nsub === 1 && starFan(px, info[0], info[1])) { // arrowheads, darts, chevrons: a fan from the right corner covers them exactly once
        if (this._paint(this._fc, this._fp, add)) fan(STAR, 0, info[1] - info[0]);
        if (bAdv) flush();
        return;
      }
      // stencil, then cover: exact for any path
      if (X.debug) why('stencil'); flush(); stencilFor(t); X.stats.stencil++; direct = true;
      gl.enable(gl.STENCIL_TEST); gl.colorMask(false, false, false, false); gl.stencilFunc(gl.ALWAYS, 0, 0xFF);
      if (rule === 'evenodd') { gl.stencilMask(0x01); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INVERT); }
      else { gl.stencilMask(0x7F); gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP); gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP); }
      pCol = 0; pInfo = 0; pUA = pUB = pUC = pVA = pVB = pVC = 0;
      for (let k = 0; k < nsub; k++) fan(px, info[k * 8], info[k * 8 + 1]);
      flush();
      const painted = this._paint(this._fc, this._fp, add); if (tDirty) sync(); // (the paint may have had to draw a parked batch: back to this one before the cover state)
      gl.enable(gl.STENCIL_TEST); gl.colorMask(true, true, true, true); gl.stencilMask(0x7F); gl.stencilOp(gl.ZERO, gl.ZERO, gl.ZERO);
      if (this._clip) gl.stencilFunc(gl.LESS, 0x80, 0xFF); else gl.stencilFunc(gl.NOTEQUAL, 0, 0x7F);
      if (painted) { need(4, 6); quad(X0 - 1, Y0 - 1, X1 + 1, Y0 - 1, X1 + 1, Y1 + 1, X0 - 1, Y1 + 1); }
      else { pCol = 0; pInfo = 0; need(4, 6); gl.colorMask(false, false, false, false); quad(X0 - 1, Y0 - 1, X1 + 1, Y0 - 1, X1 + 1, Y1 + 1, X0 - 1, Y1 + 1); }
      flush(); direct = false; gl.colorMask(true, true, true, true);
      if (this._clip) { gl.stencilFunc(gl.EQUAL, 0x80, 0x80); gl.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); gl.stencilMask(0); } else gl.disable(gl.STENCIL_TEST);
    }
    clip(rule, r2) { // the current clip ∩ the current path
      if (rule && typeof rule === 'object') return this._path2d(rule, this.clip, r2);
      const paths = this._clip ? this._clip.paths.slice() : [];
      paths.push({ px: Float32Array.from(this._px), subs: this._subs.slice(), rule: rule === 'evenodd' ? 1 : 0 });
      this._clip = { paths };
    }

    /* strokes */
    stroke(P) {
      if (P && typeof P === 'object') return this._path2d(P, this.stroke);
      if (lost) return; const px = this._px, subs = this._subs, ns = subs.length; if (!ns) return;
      let lw = this.lineWidth; if (!(lw > 0)) return;
      const iv = this._inv(); if (!iv) return;
      if (this._t.ss) toMulti(this._t);
      const add = begin(this);
      // hairlines: never thinner than a device pixel, fade instead (what coverage antialiasing does)
      const k = this._k(); let fade = 1; if (lw * k < 1) { fade = lw * k; lw = 1 / k; }
      if (!this._paint(this._sc, this._sp, add, fade)) return;
      const sim = Math.abs(this.a - this.d) < 1e-6 * k && Math.abs(this.b + this.c) < 1e-6 * k; // rotation and uniform scale only: tessellate in device space
      SK.h = (sim ? lw * k : lw) / 2; SK.join = this.lineJoin === 'round' ? 1 : this.lineJoin === 'bevel' ? 2 : 0; SK.cap = this.lineCap === 'round' ? 1 : this.lineCap === 'square' ? 2 : 0; SK.ml = this.miterLimit; SK.kdev = sim ? 1 : k;
      if (sim) { SK.a = 1; SK.b = 0; SK.c = 0; SK.d = 1; SK.e = 0; SK.f = 0; } else { SK.a = this.a; SK.b = this.b; SK.c = this.c; SK.d = this.d; SK.e = this.e; SK.f = this.f; }
      const dash = this._dash, ds = sim ? k : 1;
      for (let s = 0; s < ns; s++) {
        const i0 = subs[s], i1 = s + 1 < ns ? subs[s + 1] : px.length; let n = 0; const P = SKP;
        for (let i = i0; i < i1; i += 2) { // into stroke space, dropping repeats
          let x = px[i], y = px[i + 1]; if (!sim) { const ux = iv[0] * x + iv[2] * y + iv[4]; y = iv[1] * x + iv[3] * y + iv[5]; x = ux; }
          if (n && Math.abs(x - P[n - 2]) < 1e-5 && Math.abs(y - P[n - 1]) < 1e-5) continue; P[n++] = x; P[n++] = y;
        }
        let closed = this._closed[s] === 1; if (closed && n >= 4 && Math.abs(P[0] - P[n - 2]) < 1e-5 && Math.abs(P[1] - P[n - 1]) < 1e-5) n -= 2;
        if (n < 4) { if (n === 2 && SK.cap && (closed || i1 - i0 > 2)) { P[2] = P[0] + 1e-4; P[3] = P[1]; n = 4; closed = false; } else continue; }
        if (n === 4) closed = false;
        if (dash) dashed(P, n, closed, dash, this.lineDashOffset, ds); else polyline(P, 0, n, closed);
      }
      if (bAdv) flush();
    }

    /* text: drawn once into a small canvas (white), then a tinted sprite */
    fillText(s, x, y) { this._text(s, x, y, 0); }
    strokeText(s, x, y) { this._text(s, x, y, 1); }
    measureText(s) { const key = this.font + '|' + s; let m = MTXT.get(key); if (!m) { const g = scratch(); g.font = this.font; m = g.measureText(s); if (MTXT.size > 600) MTXT.clear(); MTXT.set(key, m); } return m; }
    _text(s, x, y, stroke) {
      if (lost) return; s = String(s); if (!s) return;
      const col = stroke ? this._sc : this._fc; const al = col[3] * this._ga; if (al <= 0) return;
      const k0 = this._k(); if (!(k0 > 1e-6)) return;
      const snap = this.b === 0 && this.c === 0 && this.a > 0 && this.d > 0;
      let k = snap ? k0 : Math.pow(2, Math.ceil(Math.log2(k0) * 2) / 2); k = Math.min(k, 8);
      const lw = stroke ? this.lineWidth : 0, key = this.font + '|' + this.textAlign + '|' + this.textBaseline + '|' + (stroke ? lw + this.lineJoin : '') + '|' + k.toFixed(3) + '|' + s;
      let T = TXT.get(key);
      if (!T) {
        const g = scratch(); g.font = this.font; g.textAlign = this.textAlign; g.textBaseline = this.textBaseline;
        const m = g.measureText(s), pad = 2 + lw * k, L = Math.ceil((m.actualBoundingBoxLeft || 0) * k + pad), R = Math.ceil((m.actualBoundingBoxRight || m.width) * k + pad), A = Math.ceil((m.actualBoundingBoxAscent || 0) * k + pad), D = Math.ceil((m.actualBoundingBoxDescent || 0) * k + pad);
        const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.min(4096, L + R)); cv.height = Math.max(1, Math.min(2048, A + D));
        const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, L, A); c.font = this.font; c.textAlign = this.textAlign; c.textBaseline = this.textBaseline;
        if (stroke) { c.strokeStyle = '#fff'; c.lineWidth = lw; c.lineJoin = this.lineJoin; c.miterLimit = this.miterLimit; c.strokeText(s, 0, 0); } else { c.fillStyle = '#fff'; c.fillText(s, 0, 0); }
        T = { cv, L, A, k, last: 0 }; TXT.set(key, T); X.stats.text++;
        if (TXT.size > 700) { const old = []; for (const [kk, v] of TXT) if (X.frame - v.last > 120) old.push(kk); for (const kk of old) { const v = TXT.get(kk), r = TEX.get(v.cv); if (r) dropRec(r); TXT.delete(kk); } }
      }
      T.last = X.frame;
      const add = begin(this); need(4, 6);
      const rec = texOf(T.cv); if (!rec) return;
      const unit = slotFor(rec, SMP.lin);
      pCol = ((al * 255 + 0.5) << 24 | (col[2] * al + 0.5) << 16 | (col[1] * al + 0.5) << 8 | (col[0] * al + 0.5)) >>> 0;
      const info = (1 | unit << 8 | add) >>> 0, w = T.cv.width / T.k, h = T.cv.height / T.k;
      let dx = x - T.L / T.k, dy = y - T.A / T.k;
      const a = this.a, b = this.b, c = this.c, d = this.d; let e = this.e, f = this.f;
      if (snap) { e += Math.round(a * dx + e) - (a * dx + e); f += Math.round(d * dy + f) - (d * dy + f); }
      const x1 = dx + w, y1 = dy + h; let o = nv * 8; const i0 = nv, bB = (65535 | 65535 << 16) >>> 0;
      VF[o] = a * dx + c * dy + e; VF[o + 1] = b * dx + d * dy + f; VF[o + 2] = 0; VF[o + 3] = 0; VU[o + 4] = pCol; VU[o + 5] = info; VU[o + 6] = 0; VU[o + 7] = bB; o += 8;
      VF[o] = a * x1 + c * dy + e; VF[o + 1] = b * x1 + d * dy + f; VF[o + 2] = 1; VF[o + 3] = 0; VU[o + 4] = pCol; VU[o + 5] = info; VU[o + 6] = 0; VU[o + 7] = bB; o += 8;
      VF[o] = a * x1 + c * y1 + e; VF[o + 1] = b * x1 + d * y1 + f; VF[o + 2] = 1; VF[o + 3] = 1; VU[o + 4] = pCol; VU[o + 5] = info; VU[o + 6] = 0; VU[o + 7] = bB; o += 8;
      VF[o] = a * dx + c * y1 + e; VF[o + 1] = b * dx + d * y1 + f; VF[o + 2] = 0; VF[o + 3] = 1; VU[o + 4] = pCol; VU[o + 5] = info; VU[o + 6] = 0; VU[o + 7] = bB;
      nv += 4; IB[ni++] = i0; IB[ni++] = i0 + 1; IB[ni++] = i0 + 2; IB[ni++] = i0; IB[ni++] = i0 + 2; IB[ni++] = i0 + 3;
      if (bAdv) flush();
    }

    /* gradients and patterns are native objects (so they also work on real 2D canvases); the patches record what we need */
    createLinearGradient(x0, y0, x1, y1) { return scratch().createLinearGradient(x0, y0, x1, y1); }
    createRadialGradient(x0, y0, r0, x1, y1, r1) { return scratch().createRadialGradient(x0, y0, r0, x1, y1, r1); }
    createPattern(src, rep) { if (src instanceof Surface || src === mainCv) return { __p: { src, m: null }, setTransform(m) { this.__p.m = m ? [m.a, m.b, m.c, m.d, m.e, m.f] : null; } }; return scratch().createPattern(src, rep); }
  }
  const TXT = new Map(), FILLI = new Float64Array(256 * 8), SKP = [], SK = { h: 1, join: 0, cap: 0, ml: 10, kdev: 1, a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };

  /* ---------- emit helpers ---------- */
  function vtx(x, y) { const o = nv * 8; VF[o] = x; VF[o + 1] = y; VF[o + 2] = pUA * x + pUB * y + pUC; VF[o + 3] = pVA * x + pVB * y + pVC; VU[o + 4] = pCol; VU[o + 5] = pInfo; VU[o + 6] = 0; VU[o + 7] = 0xFFFFFFFF; return nv++; }
  function quad(x0, y0, x1, y1, x2, y2, x3, y3) { const i = vtx(x0, y0); vtx(x1, y1); vtx(x2, y2); vtx(x3, y3); IB[ni++] = i; IB[ni++] = i + 1; IB[ni++] = i + 2; IB[ni++] = i; IB[ni++] = i + 2; IB[ni++] = i + 3; }
  function fan(px, i0, i1) {
    const n = (i1 - i0) >> 1; if (n < 3) return;
    if (n > MAXV - 4) return; need(n, (n - 2) * 3);
    const base = nv; for (let i = i0; i < i1; i += 2) vtx(px[i], px[i + 1]);
    for (let i = 1; i < n - 1; i++) { IB[ni++] = base; IB[ni++] = base + i; IB[ni++] = base + i + 1; }
  }
  /* a small outline that isn't convex but can be seen whole from one of its corners: its points into STAR, starting at that corner. The
     triangles then all wind the same way and span less than a full turn round it, so none of them overlap. */
  const STAR = [];
  function starFan(px, i0, i1) {
    const n = (i1 - i0) >> 1; if (n > 16) return false;
    for (let k = 0; k < n; k++) {
      const vx = px[i0 + k * 2], vy = px[i0 + k * 2 + 1]; let sg = 0, turn = 0, ok = true;
      for (let j = 1; j < n - 1; j++) {
        const a = i0 + (k + j) % n * 2, b = i0 + (k + j + 1) % n * 2, ax = px[a] - vx, ay = px[a + 1] - vy, bx = px[b] - vx, by = px[b + 1] - vy, cr = ax * by - ay * bx, dt = ax * bx + ay * by;
        if (Math.abs(cr) < 1e-7) { if (dt < 0) { ok = false; break; } continue; } // a repeated point, or an edge that runs back through the corner
        if (sg && (cr > 0) !== (sg > 0)) { ok = false; break; } sg = cr; turn += Math.atan2(Math.abs(cr), dt);
      }
      if (!ok || !sg || turn > 6.28) continue;
      for (let j = 0; j < n; j++) { const a = i0 + (k + j) % n * 2; STAR[j * 2] = px[a]; STAR[j * 2 + 1] = px[a + 1]; }
      return true;
    }
    return false;
  }
  // stroke-space vertex -> device
  function sv(x, y) { return vtx(SK.a * x + SK.c * y + SK.e, SK.b * x + SK.d * y + SK.f); }
  function tri(a, b, c) { IB[ni++] = a; IB[ni++] = b; IB[ni++] = c; }
  function arcFan(ci, cx, cy, a0, sw, h, first, last) { // triangles from vertex ci around (cx, cy) between two existing rim vertices
    const n = Math.max(1, Math.min(24, Math.ceil(Math.abs(sw) * Math.sqrt(h * SK.kdev) * 0.7))); let prev = first;
    for (let i = 1; i < n; i++) { const a = a0 + sw * i / n, v = sv(cx + Math.cos(a) * h, cy + Math.sin(a) * h); tri(ci, prev, v); prev = v; }
    tri(ci, prev, last);
  }
  /* one polyline (stroke space, n numbers) with joins and caps; consecutive segments share their join vertices, so translucent
     and additive strokes never overlap themselves */
  function polyline(P, o, n, closed) {
    const cnt = n >> 1, h = SK.h, segs = closed ? cnt : cnt - 1; if (cnt > 2000) return;
    need(cnt * 30 + 60, cnt * 90 + 180);
    let pL, pR, cL = 0, cR = 0; // rim vertices at the start of the current segment; where a closed loop ends
    if (closed) { joinAt(P, o, cnt, 0, h); cL = JR[0]; cR = JR[1]; pL = JR[2]; pR = JR[3]; }
    for (let i = 0; i < segs; i++) {
      const ia = o + i * 2, ib = o + ((i + 1) % cnt) * 2, ax = P[ia], ay = P[ia + 1], bx = P[ib], by = P[ib + 1];
      let dx = bx - ax, dy = by - ay; const len = Math.sqrt(dx * dx + dy * dy) || 1e-9; dx /= len; dy /= len; const nx = -dy * h, ny = dx * h;
      if (i === 0 && !closed) {
        let sx = ax, sy = ay; if (SK.cap === 2) { sx -= dx * h; sy -= dy * h; }
        pL = sv(sx + nx, sy + ny); pR = sv(sx - nx, sy - ny);
        if (SK.cap === 1) { const c = sv(ax, ay); arcFan(c, ax, ay, Math.atan2(ny, nx), Math.PI, h, pL, pR); }
      }
      let eL, eR, nL = 0, nR = 0;
      if (i === segs - 1) {
        if (closed) { eL = cL; eR = cR; }
        else { let ex = bx, ey = by; if (SK.cap === 2) { ex += dx * h; ey += dy * h; }
          eL = sv(ex + nx, ey + ny); eR = sv(ex - nx, ey - ny);
          if (SK.cap === 1) { const c = sv(bx, by); arcFan(c, bx, by, Math.atan2(-ny, -nx), Math.PI, h, eR, eL); } }
      } else { joinAt(P, o, cnt, i + 1, h); eL = JR[0]; eR = JR[1]; nL = JR[2]; nR = JR[3]; }
      tri(pL, pR, eR); tri(pL, eR, eL);
      pL = nL; pR = nR;
    }
  }
  const JR = [0, 0, 0, 0];
  /* the join at point i (between the segment before and after it): makes its vertices and wedge and returns
     [end-left, end-right of the incoming segment, start-left, start-right of the outgoing one] */
  function joinAt(P, o, cnt, i, h) {
    const ip = o + ((i + cnt - 1) % cnt) * 2, ic = o + i * 2, inx = o + ((i + 1) % cnt) * 2;
    const px = P[ic], py = P[ic + 1];
    let d0x = px - P[ip], d0y = py - P[ip + 1], d1x = P[inx] - px, d1y = P[inx + 1] - py; const l0 = Math.sqrt(d0x * d0x + d0y * d0y) || 1e-9, l1 = Math.sqrt(d1x * d1x + d1y * d1y) || 1e-9;
    d0x /= l0; d0y /= l0; d1x /= l1; d1y /= l1;
    const cr = d0x * d1y - d0y * d1x, dt = d0x * d1x + d0y * d1y;
    const n0x = -d0y * h, n0y = d0x * h, n1x = -d1y * h, n1y = d1x * h;
    if (dt > 0.9995 || (Math.abs(cr) < 1e-6 && dt > 0)) { // straight on: one shared pair
      const mx = (n0x + n1x) * 0.5, my = (n0y + n1y) * 0.5; JR[0] = JR[2] = sv(px + mx, py + my); JR[1] = JR[3] = sv(px - mx, py - my); return JR;
    }
    if (dt < -0.9999) { // doubling back: two ends
      JR[0] = sv(px + n0x, py + n0y); JR[1] = sv(px - n0x, py - n0y); JR[2] = sv(px + n1x, py + n1y); JR[3] = sv(px - n1x, py - n1y);
      if (SK.join === 1) { const c = sv(px, py); arcFan(c, px, py, Math.atan2(n0y, n0x), -Math.PI, h, JR[0], JR[1]); }
      return JR;
    }
    // miter vector: p ± m are where the two offset lines meet
    const q = 1 / (1 + dt), mx = (n0x + n1x) * q, my = (n0y + n1y) * q, ml = Math.sqrt(mx * mx + my * my) / h; // ml = 1 / cos(half the turn)
    const s = cr > 0 ? 1 : -1; // the inside of the turn is the +normal side when turning that way
    const innerOk = ml * h <= Math.min(l0, l1) + h * 0.01;
    const smooth = SK.join === 1 && dt > 0.97; // a round join this shallow looks the same as a miter
    if ((SK.join === 0 && ml <= SK.ml) || smooth) {
      if (innerOk) { const A = sv(px + mx, py + my), Bv = sv(px - mx, py - my); JR[0] = JR[2] = A; JR[1] = JR[3] = Bv; return JR; }
      // inside corner would overshoot the short segment: keep separate inner ends, share the outer miter
      const O = sv(px - s * mx, py - s * my), I0 = sv(px + s * n0x, py + s * n0y), I1 = sv(px + s * n1x, py + s * n1y);
      if (s > 0) { JR[0] = I0; JR[1] = O; JR[2] = I1; JR[3] = O; } else { JR[0] = O; JR[1] = I0; JR[2] = O; JR[3] = I1; }
      return JR;
    }
    // bevel or round: two outer points and a wedge between them
    const A = sv(px - s * n0x, py - s * n0y), Bv = sv(px - s * n1x, py - s * n1y);
    let I0, I1, C;
    if (innerOk) { I0 = I1 = C = sv(px + s * mx, py + s * my); }
    else { I0 = sv(px + s * n0x, py + s * n0y); I1 = sv(px + s * n1x, py + s * n1y); C = sv(px, py); }
    if (SK.join === 1) { const a0 = Math.atan2(-s * n0y, -s * n0x); let sw = Math.atan2(-s * n1y, -s * n1x) - a0; while (sw > Math.PI) sw -= Math.PI * 2; while (sw < -Math.PI) sw += Math.PI * 2;
      arcFan(C, px, py, a0, sw, h, A, Bv); }
    else tri(C, A, Bv);
    if (s > 0) { JR[0] = I0; JR[1] = A; JR[2] = I1; JR[3] = Bv; } else { JR[0] = A; JR[1] = I0; JR[2] = Bv; JR[3] = I1; }
    return JR;
  }
  const DP = [];
  function dashed(P, n, closed, dash, off, ds) { // cut a polyline into dashes (lengths in user units, ds = stroke-space units per user unit)
    let total = 0; for (const v of dash) total += v; if (!(total > 0)) return polyline(P, 0, n, closed);
    const cnt = n >> 1, segs = closed ? cnt : cnt - 1;
    let di = 0, pos = ((off % total) + total) % total; while (pos >= dash[di]) { pos -= dash[di]; di = (di + 1) % dash.length; }
    let left = (dash[di] - pos) * ds, on = (di & 1) === 0, m = 0;
    if (on) { DP[0] = P[0]; DP[1] = P[1]; m = 2; }
    for (let i = 0; i < segs; i++) {
      const ax = P[i * 2], ay = P[i * 2 + 1], j = ((i + 1) % cnt) * 2, bx = P[j], by = P[j + 1]; let len = Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay)), t = 0;
      if (len < 1e-9) continue;
      while (len - t > left) {
        t += left; const x = ax + (bx - ax) * t / len, y = ay + (by - ay) * t / len;
        if (on) { DP[m++] = x; DP[m++] = y; if (m >= 4) polyline(DP, 0, m, false); m = 0; } else { DP[0] = x; DP[1] = y; m = 2; }
        on = !on; di = (di + 1) % dash.length; left = dash[di] * ds; if (!(left > 0)) left = 1e-6;
      }
      left -= len - t; if (on) { DP[m++] = bx; DP[m++] = by; }
    }
    if (on && m >= 4) polyline(DP, 0, m, false);
  }

  /* ---------- clipping: bit 0x80 of the stencil buffer marks the clip region ---------- */
  function applyClip(t, clip) { // the batch is flushed
    t.clipObj = clip; if (!clip) return;
    stencilFor(t); useProg(PROG, t); direct = true;
    gl.enable(gl.STENCIL_TEST); gl.disable(gl.SCISSOR_TEST); gl.stencilMask(0xFF); gl.clearStencil(0); gl.clear(gl.STENCIL_BUFFER_BIT); gl.colorMask(false, false, false, false);
    pCol = 0; pInfo = 0; pUA = pUB = pUC = pVA = pVB = pVC = 0;
    const sb = bBlend; if (bAdv) setBlend(0);
    clip.paths.forEach((p, i) => {
      gl.stencilFunc(gl.ALWAYS, 0, 0xFF);
      if (p.rule) { gl.stencilMask(0x01); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INVERT); } else { gl.stencilMask(0x7F); gl.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP); gl.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP); }
      const ns = p.subs.length; for (let s = 0; s < ns; s++) fan(p.px, p.subs[s], s + 1 < ns ? p.subs[s + 1] : p.px.length);
      flush();
      gl.stencilMask(0xFF); gl.stencilFunc(gl.LESS, 0x80, i ? 0xFF : 0x7F); gl.stencilOp(gl.ZERO, gl.ZERO, gl.REPLACE);
      need(4, 6); quad(0, 0, t._w, 0, t._w, t._h, 0, t._h); flush();
    });
    direct = false; gl.colorMask(true, true, true, true); if (sb !== bBlend) setBlend(sb);
  }

  /* A sprite turned about its middle, for the many small parts drawn per frame (bug legs): the numbers come in X.Q, so nothing is boxed or
     allocated. Q = source x, y, w, h; middle x, y; width, height; cos, sin of its turn. m = the context whose transform places it, c = the one it
     is drawn on (they differ for shape sprites). h0, h1 as in X.shape, given in Q[10], Q[11] when shape is true. tint: src is drawn in the colour
     Q[12], Q[13], Q[14] (0-255), as with X.tint. */
  const Q = X.Q = new Float64Array(15);
  function shapeCol(h, a) { const v = Math.max(-255, Math.min(255, Math.round(h * 255))); return (a << 24 | (v > 0 ? v : 0) << 16 | (v < 0 ? -v : 0) << 8) >>> 0; }
  X.sprite = function (c, m, src, shape, tint) {
    if (lost) return; const rec = texOf(src); if (!rec || !rec.tex) return;
    const ga = c._ga, t = c._t; if (ga <= 0) return;
    const smp = !c.imageSmoothingEnabled ? SMP.near : rec.mips ? SMP.mip : SMP.lin;
    let P = null, unit = -1, add = 0, F, U, I, v, n;
    if (t !== bTarget && t.pk && !t.pkClip && !c._clip && !c._blend && t.pkBlend === 0 && t.pkNv + 4 <= MAXV && t.pkNi + 6 <= MAXI) { // straight onto the end of t's parked batch: no switching there and back
      for (let i = 0; i < t.pkNs; i++) if (t.pkTex[i] === rec && t.pkSmp[i] === smp) { unit = i; break; }
      if (unit < 0 && t.pkNs < NS) { unit = t.pkNs++; t.pkTex[unit] = rec; t.pkSmp[unit] = smp; rec.rd = true; }
      if (unit >= 0) P = t;
    }
    if (P) { F = P.pkB.f; U = P.pkB.u; I = P.pkB.i; v = P.pkNv; n = P.pkNi; }
    else { add = begin(c); need(4, 6); unit = slotFor(rec, smp); F = VF; U = VU; I = IB; v = nv; n = ni; }
    const al = (ga * 255 + 0.5) | 0, colL = shape ? shapeCol(Q[10], al) : tint ? ((ga * 255 + 0.5) << 24 | (Q[14] * ga + 0.5) << 16 | (Q[13] * ga + 0.5) << 8 | (Q[12] * ga + 0.5)) >>> 0 : (al << 24 | al << 16 | al << 8 | al) >>> 0, colR = shape ? shapeCol(Q[11], al) : colL;
    const info = ((shape ? 5 : 1) | unit << 8 | add | (depOn && X.depthLine != null ? Math.max(1, Math.min(65535, Math.round(X.depthLine) + 8192)) << 16 : 0)) >>> 0, sx = Q[0], sy = Q[1], sw = Q[2], sh = Q[3], w = rec.tw || rec.w, h = rec.th || rec.h, fl = rec.flip;
    let v0 = sy / h, v1 = (sy + sh) / h, b0 = (sy + 0.5) / h, b1 = (sy + sh - 0.5) / h, a0 = (sx + 0.5) / w, a1 = (sx + sw - 0.5) / w; const u0 = sx / w, u1 = (sx + sw) / w;
    if (a0 > a1) a0 = a1 = (a0 + a1) / 2; if (b0 > b1) b0 = b1 = (b0 + b1) / 2;
    if (fl) { v0 = 1 - v0; v1 = 1 - v1; const q = 1 - b0; b0 = 1 - b1; b1 = q; }
    const bA = ((a0 < 0 ? 0 : a0 > 1 ? 1 : a0) * 65535 + 0.5 | 0) | ((b0 < 0 ? 0 : b0 > 1 ? 1 : b0) * 65535 + 0.5 | 0) << 16, bB = ((a1 < 0 ? 0 : a1 > 1 ? 1 : a1) * 65535 + 0.5 | 0) | ((b1 < 0 ? 0 : b1 > 1 ? 1 : b1) * 65535 + 0.5 | 0) << 16;
    const co = Q[8], sn = Q[9], hw = Q[6] / 2, hh = Q[7] / 2, ex = m.a * Q[4] + m.c * Q[5] + m.e, ey = m.b * Q[4] + m.d * Q[5] + m.f;
    const ax = (m.a * co + m.c * sn) * hw, ay = (m.b * co + m.d * sn) * hw, cx = (m.c * co - m.a * sn) * hh, cy = (m.d * co - m.b * sn) * hh; // half its width and height on the target
    let o = v * 8;
    F[o] = ex - ax - cx; F[o + 1] = ey - ay - cy; F[o + 2] = u0; F[o + 3] = v0; U[o + 4] = colL; U[o + 5] = info; U[o + 6] = bA; U[o + 7] = bB; o += 8;
    F[o] = ex + ax - cx; F[o + 1] = ey + ay - cy; F[o + 2] = u1; F[o + 3] = v0; U[o + 4] = colR; U[o + 5] = info; U[o + 6] = bA; U[o + 7] = bB; o += 8;
    F[o] = ex + ax + cx; F[o + 1] = ey + ay + cy; F[o + 2] = u1; F[o + 3] = v1; U[o + 4] = colR; U[o + 5] = info; U[o + 6] = bA; U[o + 7] = bB; o += 8;
    F[o] = ex - ax + cx; F[o + 1] = ey - ay + cy; F[o + 2] = u0; F[o + 3] = v1; U[o + 4] = colL; U[o + 5] = info; U[o + 6] = bA; U[o + 7] = bB;
    I[n] = v; I[n + 1] = v + 1; I[n + 2] = v + 2; I[n + 3] = v; I[n + 4] = v + 2; I[n + 5] = v + 3;
    if (P) { P.pkNv = v + 4; P.pkNi = n + 6; } else { nv = v + 4; ni = n + 6; if (bAdv) flush(); }
  };

  /* ---------- 2D patches ---------- */
  let patched = false;
  function patch2D() {
    if (patched) return; patched = true;
    const P = CanvasRenderingContext2D.prototype;
    for (const m of ['fillRect', 'strokeRect', 'clearRect', 'fill', 'stroke', 'putImageData', 'fillText', 'strokeText']) {
      const o = P[m]; P[m] = function () { const c = this.canvas; c.__glv = (c.__glv | 0) + 1; return o.apply(this, arguments); };
    }
    { const o = P.drawImage; P.drawImage = function (s) { const c = this.canvas; c.__glv = (c.__glv | 0) + 1; if (s && s.glTint) arguments[0] = tintCanvas(s); return o.apply(this, arguments); }; }
    const oL = P.createLinearGradient, oR = P.createRadialGradient, oP = P.createPattern, oA = CanvasGradient.prototype.addColorStop, oT = CanvasPattern.prototype.setTransform;
    P.createLinearGradient = function (x0, y0, x1, y1) { const g = oL.call(this, x0, y0, x1, y1); g.__g = { k: 2, p: [x0, y0, x1, y1], s: [], v: 0, rv: -1, ramp: null, ep: 0, row: -1 }; return g; };
    P.createRadialGradient = function (x0, y0, r0, x1, y1, r1) { const g = oR.call(this, x0, y0, r0, x1, y1, r1); g.__g = { k: 3, p: [x0, y0, r0, x1, y1, r1], s: [], v: 0, rv: -1, ramp: null, ep: 0, row: -1 }; return g; };
    CanvasGradient.prototype.addColorStop = function (o, c) { oA.call(this, o, c); const m = this.__g; if (m) { m.s.push(o, c); m.v++; } };
    P.createPattern = function (src, rep) { const p = oP.call(this, src, rep); if (p) p.__p = { src, m: null }; return p; };
    CanvasPattern.prototype.setTransform = function (m) { oT.call(this, m); if (this.__p) this.__p.m = m ? [m.a, m.b, m.c, m.d, m.e, m.f] : null; };
    if (typeof Path2D !== 'undefined') { // Path2D objects are opaque: keep their commands so fill(path) can be replayed on the GPU
      const PP = Path2D.prototype;
      for (const m of ['moveTo', 'lineTo', 'closePath', 'rect', 'roundRect', 'arc', 'ellipse', 'arcTo', 'quadraticCurveTo', 'bezierCurveTo']) { const o = PP[m]; if (!o) continue;
        PP[m] = function (...a) { (this.__c || (this.__c = [])).push(m, a); return o.apply(this, a); }; }
      const oa = PP.addPath; PP.addPath = function (p, t) { if (p && p.__c && !t) { const c = this.__c || (this.__c = []); for (let i = 0; i < p.__c.length; i++) c.push(p.__c[i]); } return oa.call(this, p, t); };
    }
  }

  const P2D = { px: [], su: [], cl: [] };
  /* ---------- public ---------- */
  /* Returns the context for the game canvas, or null when the browser's own 2D canvas should be used instead: no WebGL2, WebGL2
     only through a software rasteriser (unless o.software allows it), or shaders that don't compile here. Everything that can fail
     is tried on a scratch canvas first, because a canvas that has given out a WebGL context can never give a 2D one. */
  // off: ?rawtex or localStorage 'liberty.texpack' = 'off'. A software renderer (tests) would spend its time encoding: off unless ?texpack.
  X.texpack = true; X.packs = 0; X.packSkip = /-(n|h|nh|dn|tn)$/; // shape data (normals, heights)
  X.init = function (canvas, o) {
    const attrs = { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !(o && o.software) };
    let g = null;
    try {
      const probe = document.createElement('canvas'); probe.width = probe.height = 4;
      const pg = probe.getContext('webgl2', attrs); if (!pg) { X.why = 'no hardware WebGL2'; return null; }
      if (pg.getParameter(pg.MAX_TEXTURE_SIZE) < 4096) { X.why = 'textures too small'; return null; }
      { const di = pg.getExtension('WEBGL_debug_renderer_info'), name = String(di ? pg.getParameter(di.UNMASKED_RENDERER_WEBGL) : pg.getParameter(pg.RENDERER)); X.renderer = name;
        if (!(o && o.software) && /swiftshader|llvmpipe|software|basic render/i.test(name)) { X.why = 'software WebGL (' + name + ')'; return null; } } // no graphics chip: the 2D canvas rasterises faster
      gl = pg; compile(VS, FS); compile(VS, FS_ADV); compile(VS, FS_POST); gl = null;
      const lose = pg.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
      g = canvas.getContext('webgl2', attrs);
    } catch (e) { console.warn('GLX: falling back to the 2D canvas.', e); gl = null; X.why = String(e && e.message || e); return null; }
    if (!g) { X.why = 'no context'; return null; }
    gl = X.gl = g; mainCv = canvas;
    try { patch2D(); initGL(); } catch (e) { console.warn(e); gl = X.gl = null; X.why = String(e && e.message || e); return null; }
    MAIN = X.main = new Surface(canvas.width, canvas.height, { msaa: true, opaque: true, main: true, stencil: true });
    { let ls = null; try { ls = localStorage.getItem('liberty.texpack'); } catch (e) { /* storage off */ } const q = typeof location !== 'undefined' ? location.search : '';
      X.texpack = typeof TexPack === 'function' && ls !== 'off' && !/[?&]rawtex\b/.test(q) && (/[?&]texpack\b/.test(q) || !/swiftshader|llvmpipe|software|basic render/i.test(X.renderer || '')); }
    X.on = true;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; X.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { ctxEpoch++; lost = false; X.lost = false; TXT.clear(); X.texBytes = 0; for (const r of TEXLIST) { r.tex = null; r.bytes = 0; r.job = null; } TEXLIST.clear(); PACK.q.length = 0; PACK.wait = 0; initGL(); for (const s of SURFS) { if (s.ss) leaveSingle(s); s.tex = s.fbo = s.ms = s.rb = s.sb = s.sbOn = s.tex2 = s.fbo2 = s.sb1 = null; s.bytes = 0; s._alloc(); } for (const f of lostHandlers) f(); });
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { for (const v of TXT.values()) { const r = TEX.get(v.cv); if (r) dropRec(r); } TXT.clear(); MTXT.clear(); });
    return MAIN.getContext();
  };
  X.onRestore = f => lostHandlers.push(f);
  /* o: msaa, opaque, glow (see Surface), mips: a buffer that is drawn rarely and shown often (ground tiles): it gets a mip chain, renewed when it was drawn to */
  X.surface = (w, h, o) => new Surface(w, h, o);
  X.isSurface = s => s instanceof Surface;
  /* a white sprite drawn in a colour: one texture for every colour, so tinted lights and particles share a batch. r, g, b 0-255, a 0-1.
     A 2D canvas context can draw it too (patch2D builds the tinted canvas on first use). */
  X.tint = (src, r, g, b, a) => ({ glTint: [Math.max(0, Math.min(255, r)), Math.max(0, Math.min(255, g)), Math.max(0, Math.min(255, b)), a == null ? 1 : a], glSrc: src, width: src.width, height: src.height, cv: null });
  /* the outline of src filled with one colour (hurt flashes): src's colours are ignored, only its coverage counts. Takes the same source rectangles as src. */
  X.flat = (src, r, g, b, a) => { const t = X.tint(src, r, g, b, a); t.glFlat = true; return t; };
  X.color = s => parseColor(s);
  function tintCanvas(t) {
    if (t.cv) return t.cv;
    const c = t.cv = document.createElement('canvas'); c.width = t.width; c.height = t.height; const g = c.getContext('2d'), q = t.glTint;
    g.drawImage(t.glSrc, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgba(' + q[0] + ',' + q[1] + ',' + q[2] + ',' + q[3] + ')'; g.fillRect(0, 0, c.width, c.height);
    return c;
  }
  X.begin = function () { // start of a frame: follow the canvas size
    if (!X.on || lost) return; X.frame++;
    if (MAIN._w !== mainCv.width || MAIN._h !== mainCv.height) { MAIN._w = mainCv.width; MAIN._h = mainCv.height; MAIN._realloc(); }
    const now = performance.now(), gap = now - PACK.at; PACK.at = now;
    if (PACK.q.length && !packFree()) packStep(gap < 20 ? 4096 : 1024); // in play a sliver, less while frames run late
    if (MAIN.ss) leaveSingle(MAIN); if (bTarget !== MAIN) switchTo(MAIN); nv = ni = nslot = 0; fresh(MAIN); MAIN.msDirty = true; // every frame paints the whole buffer
    X.last = X.stats; X.stats = { draws: 0, verts: 0, stencil: 0, uploads: 0, adv: 0, text: 0, parks: 0, passes: 0 };
    if ((X.frame & 63) === 0) trimTextures();
  };
  X.present = function () { // the game buffer, resolved straight onto the screen
    if (!X.on || lost) return; flush(); drawParked(); drawAllLate(); if (MAIN.ss) { switchTo(MAIN); toMulti(MAIN); } tDirty = false; dropStencil(MAIN);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, MAIN.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.disable(gl.SCISSOR_TEST);
    gl.blitFramebuffer(0, 0, MAIN._w, MAIN._h, 0, 0, MAIN._w, MAIN._h, gl.COLOR_BUFFER_BIT, gl.NEAREST); curFbo = undefined; bTarget = null; bBlend = -1;
  };
  /* The final grade of a frame in one pass over target c (postProcess in 08-fx), in place of five full-screen blend-mode fills:
     o.curve: apply toe (soft-light), sho (overlay) and sat (saturation toward grey); then lift (screen), drain (low-health grey)
     and grain (an opaque tile canvas, overlaid at alpha o.ga, moved by o.gx, o.gy device pixels). Colours are CSS strings. */
  X.grade = function (c, o) {
    if (!X.on || lost) return;
    const t = c._t; if (bTarget !== t) switchTo(t); flush(); let d = t.tex; const one = t.ss; if (one) leaveSingle(t); else d = copyOf(t).tex; const col = s => parseColor(s) || [0, 0, 0, 1];
    const gr = o.grain ? texOf(o.grain) : null;
    bTarget = t; if (one) fresh(t); else bindFbo(t); useProg(PROG_POST, t); gl.disable(gl.BLEND); blendOn = false; bBlend = -1; gl.disable(gl.STENCIL_TEST);
    const toe = col(o.toe), sho = col(o.sho), lift = col(o.lift), P = PROG_POST;
    gl.uniform3f(P.u_toe, toe[0] / 255, toe[1] / 255, toe[2] / 255); gl.uniform3f(P.u_sho, sho[0] / 255, sho[1] / 255, sho[2] / 255); gl.uniform3f(P.u_lift, lift[0] / 255, lift[1] / 255, lift[2] / 255);
    gl.uniform4f(P.u_k, o.curve ? 1 : 0, o.curve ? o.sat || 0 : 0, o.drain || 0, gr ? o.ga : 0); gl.uniform1f(P.u_h, t._h);
    if (gr) { gl.uniform4f(P.u_gr, o.gx, o.gy, 1 / gr.w, 1 / gr.h); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gr.tex); gl.bindSampler(0, SMP.rep); }
    cover(P, t, d);
  };
  /* A custom full-screen fragment pass over target c (used by the 2.5D light pass, js/08y-lit25.js). fs = fragment shader source
     (#version 300 es; u_dst = a copy of what c shows now, read with texelFetch(u_dst, ivec2(gl_FragCoord.xy), 0); output 'o').
     inputs = [[uniformName, surface | image | canvas, 'lin'|'near'], ...] on units 0-11 (surfaces are the GL way up: sample them
     at gl_FragCoord.xy / size). An image's texture may be a little larger than the image: a shader that declares 'uniform vec2 <name>_k' gets the
     share it fills, others get an exact one. set(gl, P) sets the other uniforms; P.u(name) is a cached uniform location. Blending is off. */
  const PASS = new Map();
  /* 2.5D: let images drawn from here on hide behind tall things. src = a surface the size of the game buffer whose B / A is the
     height of what is on screen (0..1) and A its coverage; px = device pixels that a height of 1 lifts a point up the screen;
     near, far = how far (device px) a surface's ground line must be in front of the sprite's before the sprite starts to
     fade and is gone. Then set X.depthLine to the device y of each sprite's ground point before its drawImage (null = always
     in front). X.depth(null) ends it. src must not be drawn into in between. */
  X.depthLine = null;
  X.shape = null; // [left, right]: while set, drawImage adds these (-1..1) to the blue channel of what it draws, sloping from the sprite's left edge to its right (shape sprites, lit25Shape in 08y)
  X.depth = function (src, px, near, far, ds) { // ds: how many pixels of src one pixel of the target covers (2 for a half-size target)
    if (!X.on || lost) return; X.flush(); depOn = !!src; X.depthLine = null;
    const r = src ? texOf(src) : null, h = src ? src.height : 0;
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_2D, r ? r.tex : null); gl.bindSampler(15, r ? SMP.near : null); // let go of it at the end: drawing into a texture that is still bound is an error
    gl.useProgram(PROG.p); curProg = PROG; gl.uniform4f(PROG.dk, r ? px : 0, h, near || 0, far || 1); gl.uniform1f(PROG.ds, ds || 1);
  };

  /* o.single: c is the game buffer and from here to the final grade it is drawn without multisampling (see single above). o.blend: lay the
     (premultiplied) output over c instead of replacing it. o.rect: [x0, y0, x1, y1], top row first: only this part of c is needed. */
  X.pass = function (c, fs, inputs, set, o) {
    if (!X.on || lost) return false;
    const t = c._t || c; if (bTarget !== t) switchTo(t); flush();
    let P = PASS.get(fs);
    if (!P) { P = compile(VS, fs); const L = new Map(); P.u = n => { let v = L.get(n); if (v === undefined) { v = gl.getUniformLocation(P.p, n); L.set(n, v); } return v; }; PASS.set(fs, P); curProg = null; }
    const tx = []; for (const inp of inputs || []) { const r = P.u(inp[0] + '_k') ? texOf(inp[1]) : rawOf(inp[1]); if (!r) return false; tx.push(r, r.tex); }
    let d = null; const whole = !(o && (o.blend || o.rect));
    if (o && o.single && t.msaa && t.isMain) single(t);
    if (t.ss && whole) d = flip2(t); else if (P.dst) d = copyOf(t).tex;
    bTarget = t; if (whole && !(d && t.msaa)) fresh(t); else bindFbo(t);
    useProg(P, t);
    for (let i = 0; i < tx.length / 2; i++) { const inp = inputs[i], r = tx[i * 2]; gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tx[i * 2 + 1]); r.bu |= 1 << i; gl.bindSampler(i, inp[2] === 'near' ? SMP.near : SMP.lin); gl.uniform1i(P.u(inp[0]), i); const k = P.u(inp[0] + '_k'); if (k) gl.uniform2f(k, r.w / (r.tw || r.w), r.h / (r.th || r.h)); }
    if (set) set(gl, P);
    if (o && o.blend) { setBlend(0); gl.disable(gl.STENCIL_TEST); if (d) { gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, d); gl.bindSampler(14, SMP.near); } fullQuad(t); bBlend = -1; return true; }
    if (o && o.rect) { const x0 = Math.max(0, Math.floor(o.rect[0])), y0 = Math.max(0, Math.floor(o.rect[1])), x1 = Math.min(t._w, Math.ceil(o.rect[2])), y1 = Math.min(t._h, Math.ceil(o.rect[3])); if (x1 <= x0 || y1 <= y0) { bBlend = -1; return true; } gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, t._h - y1, x1 - x0, y1 - y0); }
    cover(P, t, d); if (o && o.rect) gl.disable(gl.SCISSOR_TEST);
    return true;
  };
  /* Triangles with a fragment shader of their own, drawn in place over target c (moving liquids and the land beyond the border, js/07w-*).
     M = { v: Float32Array of 8 per vertex (x, y in c's current frame, then vec2 v_uv, vec4 v_dat), i: Uint16Array, n: indices to draw,
     ver: bump when v or i changed }: kept on the card, so a mesh that stands still costs one draw call. fs, inputs and set as in X.pass
     ('rep' = repeating with mips; no u_dst). add = lighter, else source-over; o is premultiplied. Needs a frame without rotation. */
  const VSM = `#version 300 es
in vec2 a_pos; in vec2 a_uv; in vec4 a_dat; uniform vec2 u_res; uniform vec4 u_xf; out vec2 v_uv; out vec4 v_dat;
void main() { vec2 p = a_pos * u_xf.xy + u_xf.zw; v_uv = a_uv; v_dat = a_dat; gl_Position = vec4(p.x * u_res.x - 1.0, 1.0 - p.y * u_res.y, 0.0, 1.0); }`;
  const MESH = new Map();
  X.mesh = function (c, M, fs, inputs, set, add) {
    if (!X.on || lost || !M.n) return false;
    const t = c._t; if (bTarget !== t) switchTo(t); flush();
    let P = PASS.get(fs);
    if (!P) { P = compile(VSM, fs); const L = new Map(); P.u = n => { let v = L.get(n); if (v === undefined) { v = gl.getUniformLocation(P.p, n); L.set(n, v); } return v; }; const p = P.p; P.at = ['a_pos', 'a_uv', 'a_dat'].map(n => gl.getAttribLocation(p, n)); PASS.set(fs, P); curProg = null; }
    for (let i = 0; i < inputs.length; i++) { const r = rawOf(inputs[i][1]); if (!r) return false; inputs[i][3] = r; }
    if (bTarget !== t) switchTo(t);
    let B = MESH.get(M);
    if (!B) { if (MESH.size > 8) { const [k, b] = MESH.entries().next().value; gl.deleteBuffer(b.vb); gl.deleteBuffer(b.ib); gl.deleteVertexArray(b.vao); MESH.delete(k); } B = { vao: gl.createVertexArray(), vb: gl.createBuffer(), ib: gl.createBuffer(), ver: -1, at: null }; MESH.set(M, B); }
    gl.bindVertexArray(B.vao); gl.bindBuffer(gl.ARRAY_BUFFER, B.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, B.ib);
    if (B.ver !== M.ver) { B.ver = M.ver; gl.bufferData(gl.ARRAY_BUFFER, M.v, gl.DYNAMIC_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, M.i, gl.DYNAMIC_DRAW); }
    if (B.at !== P) { B.at = P; for (let k = 0; k < 8; k++) gl.disableVertexAttribArray(k); P.at.forEach((a, k) => { if (a < 0) return; gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, k === 2 ? 4 : 2, gl.FLOAT, false, 32, k * 8); }); }
    bindFbo(t); useProg(P, t); setBlend(add ? 1 : 0); bBlend = -1; gl.disable(gl.STENCIL_TEST);
    for (let i = 0; i < inputs.length; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, inputs[i][3].tex); inputs[i][3].bu |= 1 << i; gl.bindSampler(i, inputs[i][2] === 'rep' ? SMP.repMip : inputs[i][2] === 'near' ? SMP.near : SMP.lin); gl.uniform1i(P.u(inputs[i][0]), i); inputs[i][3] = null; }
    gl.uniform4f(P.u('u_xf'), c.a, c.d, c.e, c.f); if (set) set(gl, P);
    gl.drawElements(gl.TRIANGLES, M.n, gl.UNSIGNED_SHORT, 0); X.stats.draws++; X.stats.verts += M.n; counted(t); t.msDirty = !!t.msaa; t.mipD = t.mips; tDirty = true; nv = ni = 0; nslot = 0;
    return true;
  };
  X.onRestore(() => { PASS.clear(); MESH.clear(); depOn = false; });
  X.flush = () => { flush(); if (PARK.length) detour(drawParked); drawAllLate(); };
  X.scene = src => { if (X.on && !lost && bTarget && bTarget !== src) { if (src.pk) detour(drawPark, src); } else flush(); if (src && src.hasStencil) dropStencil(src); }; // draw all that waits for src now, while its render pass is still open
  /* Raw WebGL in the middle of a frame: fn(gl) runs with the open batch set aside, blending, stencil, scissor and samplers off and no
     premultiply on uploads; it may change any state but must reset UNPACK_ROW_LENGTH / SKIP_*. Surfaces it samples need X.warm(s) before,
     surfaces it writes (s.fbo, the GL way up) X.touch(s). */
  X.raw = function (fn) {
    if (!X.on || lost) return;
    detour(() => {
      gl.disable(gl.BLEND); blendOn = false; gl.disable(gl.STENCIL_TEST); gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(null); for (let i = 0; i < NS; i++) gl.bindSampler(i, null);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      try { fn(gl); } finally { gl.disable(gl.SCISSOR_TEST); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); curFbo = undefined; curProg = null; lastDrawn = null; }
    });
  };
  X.touch = s => { if (!X.on || lost) return; if (s === bTarget) flush(); else if (s.pk) detour(drawPark, s); settleAny(s); s.mipD = s.mips; };
  X.warm = (src, px) => { if (X.on && !lost) texOf(src, px); }; // upload ahead of time (loading screens); px: src decoded elsewhere, not needed afterwards
  X.free = src => { const r = TEX.get(src); if (r) { if (r.tex) settleAny(r); TEX.delete(src); dropRec(r); } }; // let go of its texture now; drawing it again uploads it again
  X.packWait = () => PACK.q.length ? PACK.wait : (PACK.wait = 0); // bytes of RGBA8 uploads still to be encoded (loading code can hold back while this is high)
  X.isPacked = src => { const r = TEX.get(src); return !!(r && r.packed && r.tex); };
  X.has = src => { const r = TEX.get(src); return !!(r && r.tex && r.ep === ctxEpoch); };
  X.pixels = function (x, y, w, h, s) { // read back from the game buffer (tests) or from surface s: stalls, so never in a fight
    const t = s || MAIN; X.flush(); if (bTarget === t) flush(); if (!t.ss) resolve(t); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); curFbo = undefined; const out = new Uint8Array(w * h * 4); gl.readPixels(x, t._h - y - h, w, h, gl.RGBA, gl.UNSIGNED_BYTE, out); if (bTarget) bindFbo(bTarget); return out;
  };
  X.Surface = Surface; X.Ctx = Ctx;
  return X;
})();
