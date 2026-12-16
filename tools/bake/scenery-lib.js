/* Scenery baker core (page side; loaded after lib.js by tools/bake/scenery.mjs).
   1. loadModel(id): a Poly Haven glTF (geometry + diffuse / normal / ARM textures) from /src/<id>/.
   2. gbuffer(size, view, draws): rasterises instances straight down (orthographic, WebGL2) into albedo, normal, height,
      roughness, AO and id buffers. Everything a top-down camera sees is a height field, so
   3. shadeG(G, o) can light it in JS with exact height-field shadows (marched toward the shared top-left sun), horizon AO,
      sky fill, ground bounce and specular, after a material pass has regraded the scanned surface for the biome.
   Screen frame used everywhere: x right, y down, z up (toward the camera). LIGHT comes from lib.js. */
const SL = { gl: null, models: {}, size: 0 };
const LXY = Math.hypot(LIGHT[0], LIGHT[1]), LDX = LIGHT[0] / LXY, LDY = LIGHT[1] / LXY, LRISE = LIGHT[2] / LXY;

/* ---------- small matrix kit (column-major 4x4) ---------- */
const M4 = {
  id: () => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; },
  trans: (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]),
  scale: (x, y, z) => new Float32Array([x, 0, 0, 0, 0, y ?? x, 0, 0, 0, 0, z ?? x, 0, 0, 0, 0, 1]),
  rotY(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); },
  rotX(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); },
  rotZ(a) { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); },
  quat(x, y, z, w) { return new Float32Array([1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0, 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 0, 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, 0, 0, 0, 1]); },
  chain(...m) { let o = m[0]; for (let i = 1; i < m.length; i++) o = M4.mul(o, m[i]); return o; }, // chain(A, B, C) applies C first
  pt(m, x, y, z) { return [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]; },
};

/* ---------- WebGL ---------- */
function slGL(size) {
  if (SL.gl && SL.size === size) return SL.gl;
  if (!SL.cv) { SL.cv = document.createElement('canvas'); SL.gl = SL.cv.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true }); if (!SL.gl) throw new Error('no WebGL2'); if (!SL.gl.getExtension('EXT_color_buffer_float')) throw new Error('no float render targets'); SL.aniso = SL.gl.getExtension('EXT_texture_filter_anisotropic'); slProgram(); }
  const gl = SL.gl; SL.size = size;
  if (SL.fbo) { gl.deleteFramebuffer(SL.fbo); for (const t of SL.tex) gl.deleteTexture(t); gl.deleteRenderbuffer(SL.depth); }
  SL.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, SL.fbo); SL.tex = [];
  for (let i = 0; i < 3; i++) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, size, size); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); SL.tex.push(t); }
  SL.depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, SL.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, size, size); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, SL.depth);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer incomplete');
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
  return gl;
}
function slProgram() {
  const gl = SL.gl;
  const vs = `#version 300 es
  in vec3 aPos; in vec3 aNor; in vec2 aUv;
  uniform mat4 uM; uniform vec4 uView; uniform vec3 uWarpC; uniform float uWarp[65]; uniform vec2 uSquash;
  out vec3 vP; out vec3 vN; out vec2 vUv;
  void main() {
    vec4 p = uM * vec4(aPos, 1.0); vec3 n = mat3(uM) * aNor;
    if (uWarpC.z > 0.5) { vec2 d = p.xz - uWarpC.xy; float t = (atan(d.y, d.x) / 6.28318530718 + 0.5) * 64.0; int i = int(floor(t)); float f = t - float(i); i = clamp(i, 0, 63);
      p.xz = uWarpC.xy + d * mix(uWarp[i], uWarp[i + 1], f); }
    p.y = p.y * uSquash.x + uSquash.y;
    vP = p.xyz; vN = n; vUv = aUv;
    gl_Position = vec4((p.x - uView.x) / uView.z, (p.z - uView.y) / uView.z, -p.y / uView.w, 1.0);
  }`;
  const fs = `#version 300 es
  precision highp float;
  in vec3 vP; in vec3 vN; in vec2 vUv;
  uniform sampler2D uDiff; uniform sampler2D uNor; uniform sampler2D uArm; uniform vec4 uFlags; uniform vec2 uUvK;
  layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; layout(location = 2) out vec4 o2;
  void main() {
    if (vP.y < 0.0) discard;
    vec2 uv = vUv * uUvK.x;
    vec4 d = texture(uDiff, uv);
    if (uFlags.z > 0.5 && d.a < 0.5) discard;
    vec3 N = normalize(vN); if (N.y < 0.0) N = -N;
    vec3 dp1 = dFdx(vP), dp2 = dFdy(vP); vec2 du1 = dFdx(uv), du2 = dFdy(uv);
    vec3 dp2perp = cross(dp2, N), dp1perp = cross(N, dp1);
    vec3 T = dp2perp * du1.x + dp1perp * du2.x, B = dp2perp * du1.y + dp1perp * du2.y;
    float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
    vec3 tn = texture(uNor, uv).xyz * 2.0 - 1.0; tn.y = -tn.y; tn.xy *= uUvK.y;
    vec3 n = normalize(mat3(T * im, B * im, N) * tn);
    if (n.y < 0.02) { n.y = 0.02; n = normalize(n); }
    vec3 arm = texture(uArm, uv).rgb;
    o0 = vec4(d.rgb, 1.0);
    o1 = vec4(n.x, n.z, n.y, 1.0);
    o2 = vec4(vP.y, arm.g, uFlags.x > 0.5 ? arm.r : 1.0, uFlags.y);
  }`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aNor'); gl.bindAttribLocation(p, 2, 'aUv'); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  SL.prog = p; SL.u = {}; for (const n of ['uM', 'uView', 'uWarpC', 'uWarp', 'uSquash', 'uDiff', 'uNor', 'uArm', 'uFlags', 'uUvK']) SL.u[n] = gl.getUniformLocation(p, n);
}
async function slTexture(url, srgb) {
  const gl = SL.gl || slGL(64), bmp = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  if (SL.aniso) gl.texParameterf(gl.TEXTURE_2D, SL.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  bmp.close(); return t;
}
/* a model = parts (one per glTF mesh node), each with its GL buffers, bounding box in its own node space and the node matrix */
async function loadModel(id) {
  if (SL.models[id]) return SL.models[id];
  const gl = slGL(SL.size || 64), base = '/src/' + id + '/', g = await (await fetch(base + 'model.gltf')).json();
  const bins = await Promise.all(g.buffers.map(b => fetch(base + b.uri).then(r => r.arrayBuffer())));
  const acc = i => { const a = g.accessors[i], bv = g.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    const off = (bv.byteOffset || 0) + (a.byteOffset || 0), stride = bv.byteStride || 0, bytes = T.BYTES_PER_ELEMENT * n;
    if (!stride || stride === bytes) return new T(bins[bv.buffer].slice(off, off + a.count * bytes));
    const out = new T(a.count * n), dv = new DataView(bins[bv.buffer]); for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = T === Float32Array ? dv.getFloat32(off + k * stride + c * 4, true) : dv.getUint16(off + k * stride + c * 2, true); return out; };
  const texs = {}, tex = async (ti, srgb) => { if (ti == null) return null; const uri = g.images[g.textures[ti.index].source].uri; if (!texs[uri]) texs[uri] = await slTexture(base + uri, srgb); return { t: texs[uri], uri }; };
  const mats = []; for (const m of g.materials) { const p = m.pbrMetallicRoughness || {}, arm = await tex(p.metallicRoughnessTexture, false); mats.push({ diff: await tex(p.baseColorTexture, true), nor: await tex(m.normalTexture, false), arm, hasAO: !!(arm && /_arm_/.test(arm.uri)), alpha: m.alphaMode === 'MASK' || m.alphaMode === 'BLEND' }); }
  const parts = [], world = (ni, pm) => { const n = g.nodes[ni]; let m = n.matrix ? new Float32Array(n.matrix) : M4.chain(M4.trans(...(n.translation || [0, 0, 0])), n.rotation ? M4.quat(...n.rotation) : M4.id(), M4.scale(...(n.scale || [1, 1, 1]))); m = M4.mul(pm, m);
    if (n.mesh != null) { const prims = []; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const pr of g.meshes[n.mesh].primitives) { const pos = acc(pr.attributes.POSITION), nor = acc(pr.attributes.NORMAL), uv = acc(pr.attributes.TEXCOORD_0); let idx = acc(pr.indices); if (!(idx instanceof Uint32Array)) idx = new Uint32Array(idx);
        for (let k = 0; k < pos.length; k += 3) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], pos[k + c]); hi[c] = Math.max(hi[c], pos[k + c]); }
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        [[pos, 3], [nor, 3], [uv, 2]].forEach(([d, n2], k) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n2, gl.FLOAT, false, 0, 0); });
        const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
        prims.push({ vao, n: idx.length, mat: mats[pr.material || 0] }); }
      parts.push({ name: n.name, prims, lo, hi, c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], size: Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) }); }
    for (const c of n.children || []) world(c, m); };
  for (const ni of g.scenes[g.scene || 0].nodes) world(ni, M4.id());
  return SL.models[id] = { id, parts };
}
/* view: { cx, cy, half } in scene units (cy = screen-down axis), zmax = tallest height; draws: [{ part, M, id, warp, uvK, norK, squash, lift }] */
function gbuffer(size, view, draws) {
  const gl = slGL(size); gl.bindFramebuffer(gl.FRAMEBUFFER, SL.fbo); gl.viewport(0, 0, size, size);
  gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
  gl.useProgram(SL.prog); gl.uniform4f(SL.u.uView, view.cx, view.cy, view.half, view.zmax || 4);
  gl.uniform1i(SL.u.uDiff, 0); gl.uniform1i(SL.u.uNor, 1); gl.uniform1i(SL.u.uArm, 2);
  const flat = new Float32Array(65).fill(1);
  for (const d of draws) {
    gl.uniformMatrix4fv(SL.u.uM, false, d.M);
    if (d.warp) { gl.uniform3f(SL.u.uWarpC, d.warp.cx, d.warp.cy, 1); gl.uniform1fv(SL.u.uWarp, d.warp.f); } else { gl.uniform3f(SL.u.uWarpC, 0, 0, 0); gl.uniform1fv(SL.u.uWarp, flat); }
    gl.uniform2f(SL.u.uSquash, d.squash || 1, d.lift || 0); gl.uniform2f(SL.u.uUvK, d.uvK || 1, d.norK || 1);
    for (const pr of d.part.prims) { const m = pr.mat;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, m.diff.t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, m.nor.t); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, (m.arm || m.diff).t);
      gl.uniform4f(SL.u.uFlags, m.hasAO ? 1 : 0, d.id || 1, m.alpha ? 1 : 0, 0);
      gl.bindVertexArray(pr.vao); gl.drawElements(gl.TRIANGLES, pr.n, gl.UNSIGNED_INT, 0); }
  }
  gl.bindVertexArray(null);
  const n = size * size, buf = new Float32Array(n * 4), ppu = size / (view.half * 2);
  const G = { w: size, h: size, ppu, alb: new Float32Array(n * 3), nrm: new Float32Array(n * 3), hgt: new Float32Array(n), rgh: new Float32Array(n), ao: new Float32Array(n), id: new Uint8Array(n) };
  gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.readPixels(0, 0, size, size, gl.RGBA, gl.FLOAT, buf); for (let i = 0; i < n; i++) { G.alb[i * 3] = buf[i * 4]; G.alb[i * 3 + 1] = buf[i * 4 + 1]; G.alb[i * 3 + 2] = buf[i * 4 + 2]; }
  gl.readBuffer(gl.COLOR_ATTACHMENT1); gl.readPixels(0, 0, size, size, gl.RGBA, gl.FLOAT, buf); for (let i = 0; i < n; i++) { G.nrm[i * 3] = buf[i * 4]; G.nrm[i * 3 + 1] = buf[i * 4 + 1]; G.nrm[i * 3 + 2] = buf[i * 4 + 2]; }
  gl.readBuffer(gl.COLOR_ATTACHMENT2); gl.readPixels(0, 0, size, size, gl.RGBA, gl.FLOAT, buf); for (let i = 0; i < n; i++) { G.hgt[i] = buf[i * 4] * ppu; G.rgh[i] = buf[i * 4 + 1]; G.ao[i] = buf[i * 4 + 2]; G.id[i] = Math.round(buf[i * 4 + 3]); }
  for (let i = 0; i < n; i++) if (!G.id[i]) { G.nrm[i * 3 + 2] = 1; G.ao[i] = 1; G.rgh[i] = 1; }
  return G;
}
/* ---------- image helpers on Float32Array maps ---------- */
function boxBlur(src, w, h, r, pass = 3) { // separable box blur run `pass` times: close to a gaussian of sigma ~ r * sqrt(pass / 3)
  if (arguments.length < 4) { pass = h == null ? 3 : h; r = w; w = h = Math.round(Math.sqrt(src.length)); } // short form for square maps: boxBlur(src, r, pass)
  let a = Float32Array.from(src), b = new Float32Array(w * h); r = Math.max(1, Math.round(r));
  for (let p = 0; p < pass; p++) {
    for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += a[o + Math.min(w - 1, Math.max(0, x))]; for (let x = 0; x < w; x++) { b[o + x] = s / (2 * r + 1); s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[Math.min(h - 1, Math.max(0, y)) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / (2 * r + 1); s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
  }
  return a;
}
function distField(mask, w, h, maxD) { // approximate distance (px) to the nearest set pixel, two-pass chamfer, capped at maxD
  const d = new Float32Array(w * h), A = 1, B = 1.4142;
  for (let i = 0; i < w * h; i++) d[i] = mask[i] ? 0 : maxD;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let v = d[i]; if (x > 0) v = Math.min(v, d[i - 1] + A); if (y > 0) { v = Math.min(v, d[i - w] + A); if (x > 0) v = Math.min(v, d[i - w - 1] + B); if (x < w - 1) v = Math.min(v, d[i - w + 1] + B); } d[i] = v; }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let v = d[i]; if (x < w - 1) v = Math.min(v, d[i + 1] + A); if (y < h - 1) { v = Math.min(v, d[i + w] + A); if (x < w - 1) v = Math.min(v, d[i + w + 1] + B); if (x > 0) v = Math.min(v, d[i + w - 1] + B); } d[i] = v; }
  return d;
}
/* non-tiling value noise / fBm over continuous coordinates */
function vn2(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y), u = fade(x - xi), v = fade(y - yi), a = hash2(xi, yi, s), b = hash2(xi + 1, yi, s), c = hash2(xi, yi + 1, s), d = hash2(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
function fb2(x, y, oct, s, gain = 0.5) { let a = 1, t = 0, n = 0; for (let i = 0; i < oct; i++) { t += a * vn2(x, y, s + i * 31); n += a; a *= gain; x = x * 2 + 17.3; y = y * 2 + 9.1; } return t / n; }
function vor2(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y); let f1 = 9, f2 = 9, id = 0; // [F1, F2, id]
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const cx = xi + i, cy = yi + j, px = cx + hash2(cx, cy, s), py = cy + hash2(cx, cy, s + 9), d = Math.hypot(px - x, py - y); if (d < f1) { f2 = f1; f1 = d; id = hash2(cx, cy, s + 77); } else if (d < f2) f2 = d; }
  return [f1, f2, id]; }
const lin2s = v => v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
const s2lin = v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
const lum = (a, i) => a[i] * 0.2126 + a[i + 1] * 0.7152 + a[i + 2] * 0.0722;
function bil(a, w, h, x, y) { x = Math.max(0, Math.min(w - 1.001, x)); y = Math.max(0, Math.min(h - 1.001, y)); const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * w + xi; return (a[i] * (1 - fx) + a[i + 1] * fx) * (1 - fy) + (a[i + w] * (1 - fx) + a[i + w + 1] * fx) * fy; }

/* ---------- lighting ----------
   G gets: sh (sun visibility 0..1), occ (ambient visibility 0..1). o: { shLen (max march px), aoR ([px...]), aoK } */
function lightMaps(G, o = {}) {
  const { w, h, hgt } = G, n = w * h, sh = G.sh = new Float32Array(n), occ = G.occ = new Float32Array(n);
  let hmax = 0; for (let i = 0; i < n; i++) if (hgt[i] > hmax) hmax = hgt[i];
  const soft = o.shSoft ?? 0.1, gr = o.groundRise || LRISE; // groundRise: a lower sun for the bare ground only (longer cast shadows)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // soft shadow: the largest blocker above the sun ray, relative to the distance travelled
    const i = y * w + x, h0 = hgt[i] + 0.75, rise = G.id[i] ? LRISE : gr, far = hmax / rise + 4; let worst = 0, t = 1.5;
    while (t < far) { const sx = x + LDX * t, sy = y + LDY * t; if (sx < 0 || sy < 0 || sx > w - 1 || sy > h - 1) break; const ray = h0 + rise * t; if (ray > hmax) break;
      const d = (bil(hgt, w, h, sx, sy) - ray) / (soft * t + 1.2); if (d > worst) { worst = d; if (d >= 1) break; } t += t < 12 ? 1 : t * (G.id[i] ? 0.07 : 0.022); }
    sh[i] = 1 - Math.min(1, worst);
  }
  const R = o.aoR || [3, 7, 16, 36, 80], ND = 10, dirs = []; for (let k = 0; k < ND; k++) { const a = (k + 0.37) / ND * TAU; dirs.push(Math.cos(a), Math.sin(a)); }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { // horizon AO: how much of the sky each direction can see
    const i = y * w + x, h0 = hgt[i]; let sum = 0;
    for (let k = 0; k < ND; k++) { const dx = dirs[k * 2], dy = dirs[k * 2 + 1]; let hor = 0;
      for (let q = 0; q < R.length; q++) { const r = R[q], sx = Math.round(x + dx * r), sy = Math.round(y + dy * r); if (sx < 0 || sy < 0 || sx >= w || sy >= h) break; const d = (hgt[sy * w + sx] - h0) / r; if (d > hor) hor = d; }
      sum += hor / Math.sqrt(1 + hor * hor); } // sin of the horizon angle
    occ[i] = Math.max(0, 1 - (o.aoK ?? 1) * sum / ND);
  }
  return G;
}
/* Final colour. G needs alb/nrm/rgh/ao/sh/occ and optional emi (Float32Array n*3), sss (Float32Array n, snow-like softness).
   o: { key, sky, bounce [r,g,b], kd, ka, kb, spec, exposure }. Returns { rgb: Float32Array n*3 (linear) } stored in G.rgb. */
function lightG(G, o = {}) {
  const { w, h, alb, nrm, rgh, hgt } = G, n = w * h, rgb = G.rgb = new Float32Array(n * 3);
  const key = o.key || [1.0, 0.95, 0.86], sky = o.sky || [0.62, 0.70, 0.86], bnc = o.bounce || [0.5, 0.4, 0.32], kd = o.kd ?? 1.55, ka = o.ka ?? 0.5, kb = o.kb ?? 0.22, ks = o.spec ?? 1;
  const hv = [LIGHT[0], LIGHT[1], LIGHT[2] + 1], hn = Math.hypot(...hv); hv[0] /= hn; hv[1] /= hn; hv[2] /= hn;
  let hmax = 1; for (let i = 0; i < n; i++) if (hgt[i] > hmax) hmax = hgt[i];
  for (let i = 0; i < n; i++) {
    if (!G.id[i]) continue;
    const j = i * 3, nx = nrm[j], ny = nrm[j + 1], nz = nrm[j + 2], ss = G.sss ? G.sss[i] : 0;
    const occ = G.occ[i] * (0.45 + 0.55 * G.ao[i]), shd = G.sh[i];
    let ndl = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]; ndl = ss ? Math.max(0, (ndl + ss * 0.45) / (1 + ss * 0.45)) : Math.max(0, ndl); // snow wraps the light
    const d = ndl * (ss ? shd + (1 - shd) * ss * 0.12 : shd) * kd;
    const a = ka * occ * (0.42 + 0.58 * nz), fill = Math.max(0, -(nx * LIGHT[0] + ny * LIGHT[1]) * 0.8 + nz * 0.2) * 0.1 * occ;
    const b = kb * occ * Math.max(0, 1 - nz) * (1 - 0.6 * Math.min(1, hgt[i] / hmax));
    const ndh = Math.max(0, nx * hv[0] + ny * hv[1] + nz * hv[2]), r = Math.max(0.06, rgh[i]), pw = 2 / (r * r * r * r) - 2, sp = ks * Math.pow(ndh, Math.min(pw, 600)) * (pw + 8) / 25 * 0.04 * shd * ndl * 2.2 * (0.4 + 0.6 * occ);
    for (let c = 0; c < 3; c++) rgb[j + c] = alb[j + c] * (key[c] * d + sky[c] * (a + fill) + bnc[c] * b) + sp * key[c] + (G.emi ? G.emi[j + c] : 0);
  }
  return G;
}
/* linear rgb + coverage -> downsampled straight-alpha RGBA8. cov(i) gives 0..1 coverage; pixels without coverage may carry
   `under` (alpha 0..1 of a black ground shadow). ss = supersampling factor. */
function resolveG(G, ss, o = {}) {
  const { w, h, rgb } = G, W = w / ss | 0, H = h / ss | 0, out = new Uint8ClampedArray(W * H * 4), ex = o.exposure ?? 1, under = o.under, keep = o.keep, fm = o.fadeMap, n2 = ss * ss; // fadeMap: per-pixel partial coverage (feathered edges)
  const tone = v => { v *= ex; return v < 0.6 ? v : 0.6 + (v - 0.6) / (1 + (v - 0.6) * 1.1); }; // soft shoulder above 0.6
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let r = 0, g = 0, b = 0, a = 0, ua = 0;
    for (let v = 0; v < ss; v++) for (let u = 0; u < ss; u++) { const i = (y * ss + v) * w + x * ss + u; if (G.id[i] && (!keep || keep(i))) { const j = i * 3, f = fm ? fm[i] : 1; r += tone(rgb[j]) * f; g += tone(rgb[j + 1]) * f; b += tone(rgb[j + 2]) * f; a += f; if (under && f < 1) ua += under[i] * (1 - f); } else if (under) ua += under[i]; }
    const o4 = (y * W + x) * 4, cov = a / n2, ta = cov + ua / n2; // solid colour over a black shadow: premultiplied sum, then un-premultiply
    if (ta <= 0) continue;
    out[o4] = 255 * lin2s(r / n2 / ta); out[o4 + 1] = 255 * lin2s(g / n2 / ta); out[o4 + 2] = 255 * lin2s(b / n2 / ta); out[o4 + 3] = 255 * Math.min(1, ta);
  }
  return { rgba: out, w: W, h: H };
}
function emiResolve(G, ss, gain = 1, keep) { // emissive only, on black (for the glow map), at half the output size
  const { w, h } = G, s2 = ss * 2, W = w / s2 | 0, H = h / s2 | 0, out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0; for (let v = 0; v < s2; v++) for (let u = 0; u < s2; u++) { const i = (y * s2 + v) * w + x * s2 + u; if (keep && !keep(i)) continue; const j = i * 3; r += G.emi[j]; g += G.emi[j + 1]; b += G.emi[j + 2]; }
    const o4 = (y * W + x) * 4, k = gain / (s2 * s2); out[o4] = 255 * lin2s(Math.min(1, r * k)); out[o4 + 1] = 255 * lin2s(Math.min(1, g * k)); out[o4 + 2] = 255 * lin2s(Math.min(1, b * k)); out[o4 + 3] = 255; }
  return { rgba: out, w: W, h: H };
}
/* recompute normals of marked pixels from the (edited) height field, blended by k(i) with the scanned normal */
function normalsFromHeight(G, kf, src) {
  const { w, h, nrm } = G, H = src || G.hgt;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, k = kf(i); if (k <= 0) continue;
    const dx = (H[i + 1] - H[i - 1]) * 0.5, dy = (H[i + w] - H[i - w]) * 0.5, l = Math.hypot(dx, dy, 1), j = i * 3;
    let nx = nrm[j] * (1 - k) - dx / l * k, ny = nrm[j + 1] * (1 - k) - dy / l * k, nz = nrm[j + 2] * (1 - k) + k / l; const m = Math.hypot(nx, ny, nz) || 1; nrm[j] = nx / m; nrm[j + 1] = ny / m; nrm[j + 2] = nz / m; }
}
function putCell(g, res, x, y) { g.putImageData(new ImageData(res.rgba, res.w, res.h), x, y); }
async function saveCanvas(name, c, q = 0.9) { await saveFile(name, c.toDataURL(name.endsWith('.png') ? 'image/png' : 'image/webp', q)); }
