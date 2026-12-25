/* 2.5D bake core (page side; loaded after lib.js and scenery-lib.js). Renders scenery as the tilted 2.5D camera sees it.
   Frames (all in scene units; a "scene unit" becomes world units through each baker's own scale):
     world: x right (east), y down the map (south), z up.
     camera: orthographic, fixed heading, looking north, pitched T25.PITCH (55 deg) above the horizon.
       screen u = x,  screen v (down) = y*sin(pitch) - z*cos(pitch),  depth toward the camera = y*cos(pitch) + z*sin(pitch).
     So flat ground is squashed vertically by sin(pitch) and a point at height z rises z*cos(pitch) on screen.
   Sun: SUN25 = CAM25.SUN of docs/25d.md (from the west, high, a little from the camera side); override with t25Sun().
   What a baker gets:
     gbuffer25(size, view, draws)        meshes (scenery-lib draws) rasterised from the tilted camera: G.alb, G.nrm (world),
                                         G.wx/wy/wz (world position of each pixel), G.rgh, G.ao, G.id, G.dep.
     hfTilt(size, view, HF)              the same G-buffer from a procedural height field HF = { w, h, ppu, ox, oy, H, alb(i,x,y)->[r,g,b],
                                         rgh?, emi?(i)->[r,g,b], id?(i) }: ray-marched per screen pixel; vertical faces of steps come out as walls.
     topHeight(size, view, draws)        a straight-down height field of meshes (for shadows): { w, h, ppu, ox, oy, H }.
     shade25(G, top, o)                  lights a tilted G with the sun (shadow marched through `top`), sky, bounce, horizon AO from `top`
                                         and specular. Writes G.rgb (linear). o as lightG in scenery-lib plus { shSoft, aoK }.
     maps25(G, ss, zScale)               { nrm: rgba (world normal *0.5+0.5, alpha = coverage), hgt: rgba (grey = wz / zScale, alpha = coverage) }.
     groundView(view)                    the tilted view's footprint on the ground plane (for flat ground layers).
   resolveG / emiResolve / putCell / saveCanvas from scenery-lib work on these G-buffers unchanged. */
const T25 = { PITCH: 55 * Math.PI / 180 };
T25.S = Math.sin(T25.PITCH); T25.C = Math.cos(T25.PITCH);
let SUN25 = (() => { const l = [-0.5, 0.3, 0.81], n = Math.hypot(...l); return l.map(v => v / n); })();
function t25Sun(v) { const n = Math.hypot(...v); SUN25 = v.map(x => x / n); }
const t25v = (y, z) => y * T25.S - z * T25.C; // screen v of a world point

/* ---------- meshes from the tilted camera ---------- */
const T25GL = { prog: null };
function t25Program() {
  const gl = SL.gl; if (T25GL.prog && T25GL.gl === gl) return T25GL.prog;
  const vs = `#version 300 es
  in vec3 aPos; in vec3 aNor; in vec2 aUv;
  uniform mat4 uM; uniform vec4 uView; uniform vec3 uWarpC; uniform float uWarp[65]; uniform vec2 uSquash; uniform vec2 uSC;
  out vec3 vP; out vec3 vN; out vec2 vUv;
  void main() {
    vec4 p = uM * vec4(aPos, 1.0); vec3 n = mat3(uM) * aNor;
    if (uWarpC.z > 0.5) { vec2 d = p.xz - uWarpC.xy; float t = (atan(d.y, d.x) / 6.28318530718 + 0.5) * 64.0; int i = int(floor(t)); float f = t - float(i); i = clamp(i, 0, 63);
      p.xz = uWarpC.xy + d * mix(uWarp[i], uWarp[i + 1], f); }
    p.y = p.y * uSquash.x + uSquash.y;
    vP = p.xyz; vN = n; vUv = aUv;
    float v = p.z * uSC.x - p.y * uSC.y, dep = p.z * uSC.y + p.y * uSC.x; // model y is up, model z is world y (south)
    gl_Position = vec4((p.x - uView.x) / uView.z, (v - uView.y) / uView.z, -dep / uView.w, 1.0);
  }`;
  const fs = `#version 300 es
  precision highp float;
  in vec3 vP; in vec3 vN; in vec2 vUv;
  uniform sampler2D uDiff; uniform sampler2D uNor; uniform sampler2D uArm; uniform vec4 uFlags; uniform vec2 uUvK; uniform vec2 uSC;
  layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; layout(location = 2) out vec4 o2; layout(location = 3) out vec4 o3;
  void main() {
    if (vP.y < 0.0) discard;
    vec2 uv = vUv * uUvK.x;
    vec4 d = texture(uDiff, uv);
    if (uFlags.z > 0.5 && d.a < 0.5) discard;
    vec3 N = normalize(vN); if (N.y * uSC.x + N.z * uSC.y < 0.0) N = -N; // face the camera (the screen y axis is mirrored, so gl_FrontFacing can't be used)
    vec3 dp1 = dFdx(vP), dp2 = dFdy(vP); vec2 du1 = dFdx(uv), du2 = dFdy(uv);
    vec3 dp2perp = cross(dp2, N), dp1perp = cross(N, dp1);
    vec3 T = dp2perp * du1.x + dp1perp * du2.x, B = dp2perp * du1.y + dp1perp * du2.y;
    float im = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)) * (dot(N, cross(dp1, dp2)) < 0.0 ? -1.0 : 1.0); // the frame is negated on a mirrored screen
    vec3 tn = texture(uNor, uv).xyz * 2.0 - 1.0; tn.y = -tn.y; tn.xy *= uUvK.y;
    vec3 n = normalize(mat3(T * im, B * im, N) * tn);
    vec3 arm = texture(uArm, uv).rgb;
    o0 = vec4(d.rgb, 1.0);
    o1 = vec4(n.x, n.z, n.y, 1.0);                       // world normal: x, y (south), z (up)
    o2 = vec4(vP.x, vP.z, vP.y, uFlags.y);               // world position, id
    o3 = vec4(arm.g, uFlags.x > 0.5 ? arm.r : 1.0, 0.0, 1.0);
  }`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aNor'); gl.bindAttribLocation(p, 2, 'aUv'); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  T25GL.prog = p; T25GL.gl = gl; T25GL.u = {}; for (const n of ['uM', 'uView', 'uWarpC', 'uWarp', 'uSquash', 'uDiff', 'uNor', 'uArm', 'uFlags', 'uUvK', 'uSC']) T25GL.u[n] = gl.getUniformLocation(p, n);
  return p;
}
function t25Target(size) {
  const gl = slGL(size); // makes sure the context exists (and is this size)
  if (T25GL.fbo && T25GL.size === size && T25GL.gl === gl) return gl;
  if (T25GL.fbo) { gl.deleteFramebuffer(T25GL.fbo); for (const t of T25GL.tex) gl.deleteTexture(t); gl.deleteRenderbuffer(T25GL.depth); }
  T25GL.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, T25GL.fbo); T25GL.tex = []; T25GL.size = size;
  for (let i = 0; i < 4; i++) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, size, size); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); T25GL.tex.push(t); }
  T25GL.depth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, T25GL.depth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, size, size); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, T25GL.depth);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer incomplete');
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3]);
  return gl;
}
function newG25(size, view) {
  const n = size * size;
  return { w: size, h: size, ppu: size / (view.half * 2), view, alb: new Float32Array(n * 3), nrm: new Float32Array(n * 3), wx: new Float32Array(n), wy: new Float32Array(n), wz: new Float32Array(n), rgh: new Float32Array(n).fill(1), ao: new Float32Array(n).fill(1), id: new Uint8Array(n), hgt: null };
}
/* view: { cx, cy, half, zr } — cx = world x of the image centre, cy = screen v of the image centre, half = half width in scene units,
   zr = depth range (scene units) for the depth buffer. */
function gbuffer25(size, view, draws) {
  const gl = t25Target(size); t25Program(); gl.bindFramebuffer(gl.FRAMEBUFFER, T25GL.fbo); gl.viewport(0, 0, size, size);
  gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
  const u = T25GL.u; gl.useProgram(T25GL.prog); gl.uniform4f(u.uView, view.cx, view.cy, view.half, view.zr || 8); gl.uniform2f(u.uSC, T25.S, T25.C);
  gl.uniform1i(u.uDiff, 0); gl.uniform1i(u.uNor, 1); gl.uniform1i(u.uArm, 2);
  const flat = new Float32Array(65).fill(1);
  for (const d of draws) {
    gl.uniformMatrix4fv(u.uM, false, d.M);
    if (d.warp) { gl.uniform3f(u.uWarpC, d.warp.cx, d.warp.cy, 1); gl.uniform1fv(u.uWarp, d.warp.f); } else { gl.uniform3f(u.uWarpC, 0, 0, 0); gl.uniform1fv(u.uWarp, flat); }
    gl.uniform2f(u.uSquash, d.squash || 1, d.lift || 0); gl.uniform2f(u.uUvK, d.uvK || 1, d.norK || 1);
    for (const pr of d.part.prims) { const m = pr.mat;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, m.diff.t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, m.nor.t); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, (m.arm || m.diff).t);
      gl.uniform4f(u.uFlags, m.hasAO ? 1 : 0, d.id || 1, m.alpha ? 1 : 0, 0);
      gl.bindVertexArray(pr.vao); gl.drawElements(gl.TRIANGLES, pr.n, gl.UNSIGNED_INT, 0); }
  }
  gl.bindVertexArray(null);
  const n = size * size, buf = new Float32Array(n * 4), G = newG25(size, view);
  const rd = (k, f) => { gl.readBuffer(gl.COLOR_ATTACHMENT0 + k); gl.readPixels(0, 0, size, size, gl.RGBA, gl.FLOAT, buf); for (let i = 0; i < n; i++) f(i, i * 4); };
  rd(0, (i, q) => { G.alb[i * 3] = buf[q]; G.alb[i * 3 + 1] = buf[q + 1]; G.alb[i * 3 + 2] = buf[q + 2]; });
  rd(1, (i, q) => { G.nrm[i * 3] = buf[q]; G.nrm[i * 3 + 1] = buf[q + 1]; G.nrm[i * 3 + 2] = buf[q + 2]; });
  rd(2, (i, q) => { G.wx[i] = buf[q]; G.wy[i] = buf[q + 1]; G.wz[i] = buf[q + 2]; G.id[i] = Math.round(buf[q + 3]); });
  rd(3, (i, q) => { if (G.id[i]) { G.rgh[i] = buf[q]; G.ao[i] = buf[q + 1]; } });
  t25Fill(G);
  return G;
}
function t25Fill(G) { // empty pixels: put them on the ground plane so lighting and ground layers can use them
  const { w, h, view } = G;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (G.id[i]) continue;
    const [gx, gy] = t25Ground(G, x + 0.5, y + 0.5); G.wx[i] = gx; G.wy[i] = gy; G.wz[i] = 0; G.nrm[i * 3 + 2] = 1; }
  G.hgt = G.wz;
}
const t25Ground = (G, px, py) => { const v = G.view, u = v.cx + (px / G.w * 2 - 1) * v.half, sv = v.cy + (py / G.h * 2 - 1) * v.half; return [u, sv / T25.S]; };
/* pixel position of a world point in a tilted G */
const t25Px = (G, x, y, z) => { const v = G.view; return [((x - v.cx) / v.half + 1) * G.w / 2, ((t25v(y, z) - v.cy) / v.half + 1) * G.h / 2]; };

/* ---------- straight-down height field of meshes (shadows and AO) ---------- */
function topHeight(size, view, draws) { // view: { cx, cy (world y), half, zmax }
  const T = gbuffer(size, { cx: view.cx, cy: view.cy, half: view.half, zmax: view.zmax || 6 }, draws);
  return { w: size, h: size, ppu: T.ppu, ox: view.cx - view.half, oy: view.cy - view.half, H: Float32Array.from(T.hgt, v => v / T.ppu), id: T.id };
}
const topAt = (T, x, y) => { const px = (x - T.ox) * T.ppu - 0.5, py = (y - T.oy) * T.ppu - 0.5; if (px < 0 || py < 0 || px > T.w - 1 || py > T.h - 1) return 0; return bil(T.H, T.w, T.h, px, py); };

/* ---------- procedural height field from the tilted camera ----------
   HF: { w, h, ppu (px per scene unit), ox, oy (world of pixel 0,0), H (Float32Array, scene units), alb(i, x, y) -> [r,g,b] linear,
         rgh?(i) -> 0..1, emi?(i) -> [r,g,b], id?(i) -> 0..255 (0 = empty, the ray passes through), wallAlb?(i, z) -> [r,g,b] for step faces }
   Every screen pixel marches its view ray from the camera side (south, high) northward until it goes under the surface.
   A ray that ends inside a vertical step gets the step's wall: normal facing the camera side of the step, colour from wallAlb. */
function hfTilt(size, view, HF, o = {}) {
  const G = newG25(size, view), { w: W, h: Hh, ppu, ox, oy, H } = HF, hmax = HF.hmax ?? H.reduce((a, b) => Math.max(a, b), 0), step = o.step || 0.35 / ppu;
  const Hs = (x, y) => { const px = (x - ox) * ppu - 0.5, py = (y - oy) * ppu - 0.5; if (px < 0 || py < 0 || px > W - 1 || py > Hh - 1) return -1e9; return bil(H, W, Hh, px, py); };
  const idAt = (x, y) => { if (!HF.id) return 1; const px = Math.round((x - ox) * ppu - 0.5), py = Math.round((y - oy) * ppu - 0.5); if (px < 0 || py < 0 || px >= W || py >= Hh) return 0; return HF.id(py * W + px); };
  const y0 = oy, y1 = oy + Hh / ppu;
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const i = py * size + px, u = view.cx + ((px + 0.5) / size * 2 - 1) * view.half, sv = view.cy + ((py + 0.5) / size * 2 - 1) * view.half;
    // ray: y = (sv + z*C)/S. Start where z = hmax (or the southern edge), walk north (y down) while z drops.
    let y = Math.min(y1, (sv + hmax * T25.C) / T25.S), hit = false, wall = false, zPrev = (y * T25.S - sv) / T25.C, hPrev = Hs(u, y);
    while (y > y0) {
      const yn = y - step, z = (yn * T25.S - sv) / T25.C, hz = Hs(u, yn);
      if (z <= hz && idAt(u, yn)) { // crossed under the surface between y and yn: refine
        let a = y, b = yn; for (let k = 0; k < 8; k++) { const m = (a + b) / 2, zm = (m * T25.S - sv) / T25.C; if (zm <= Hs(u, m)) b = m; else a = m; }
        y = b; hit = true; wall = hz - hPrev > step * 2.5 * T25.S / T25.C; break; // a big jump in ground height within one step = a face
      }
      y = yn; zPrev = z; hPrev = hz;
      if (z < -1) break;
    }
    if (!hit) { const [gx, gy] = t25Ground(G, px + 0.5, py + 0.5); G.wx[i] = gx; G.wy[i] = gy; G.wz[i] = 0; G.nrm[i * 3 + 2] = 1; continue; }
    const z = (y * T25.S - sv) / T25.C, hpx = (u - ox) * ppu - 0.5, hpy = (y - oy) * ppu - 0.5, hi = Math.max(0, Math.min(W * Hh - 1, Math.round(hpy) * W + Math.round(hpx)));
    G.wx[i] = u; G.wy[i] = y; G.wz[i] = z; G.id[i] = HF.id ? HF.id(hi) || 1 : 1;
    let nx, ny, nz;
    const e = 0.75 / ppu, dx = (Hs(u + e, y) - Hs(u - e, y)) / (2 * e), dy = (Hs(u, y + e) - Hs(u, y - e)) / (2 * e);
    if (wall || Math.hypot(dx, dy) > 6) { // steep: the face looks at the camera side; lean it by the sideways slope
      const l = Math.hypot(dx, dy) || 1; nx = -dx / l; ny = -dy / l; nz = 0.08; const m = Math.hypot(nx, ny, nz); nx /= m; ny /= m; nz /= m;
      if (ny < 0.05 && ny * T25.C + nz * T25.S < 0) { ny = Math.abs(ny); }
    } else { const l = Math.hypot(dx, dy, 1); nx = -dx / l; ny = -dy / l; nz = 1 / l; }
    G.nrm[i * 3] = nx; G.nrm[i * 3 + 1] = ny; G.nrm[i * 3 + 2] = nz;
    const c = (wall || nz < 0.3) && HF.wallAlb ? HF.wallAlb(hi, z, u, y, nx, ny) : HF.alb(hi, hpx, hpy, z);
    G.alb[i * 3] = c[0]; G.alb[i * 3 + 1] = c[1]; G.alb[i * 3 + 2] = c[2];
    if (HF.rgh) G.rgh[i] = HF.rgh(hi); if (HF.ao) G.ao[i] = HF.ao(hi);
    if (HF.emi) { if (!G.emi) G.emi = new Float32Array(size * size * 3); const em = HF.emi(hi, z); G.emi[i * 3] = em[0]; G.emi[i * 3 + 1] = em[1]; G.emi[i * 3 + 2] = em[2]; }
  }
  G.hgt = G.wz;
  return G;
}
const hfTop = HF => ({ w: HF.w, h: HF.h, ppu: HF.ppu, ox: HF.ox, oy: HF.oy, H: HF.H });

/* ---------- lighting a tilted G ----------
   top: straight-down height field ({ w, h, ppu, ox, oy, H }) holding everything that can cast a shadow or block the sky. */
function shade25(G, top, o = {}) {
  const { w, h, alb, nrm, rgh } = G, n = w * h, rgb = G.rgb = new Float32Array(n * 3), L = SUN25;
  const key = o.key || [1.0, 0.95, 0.86], sky = o.sky || [0.62, 0.70, 0.86], bnc = o.bounce || [0.5, 0.4, 0.32], kd = o.kd ?? 1.6, ka = o.ka ?? 0.46, kb = o.kb ?? 0.22, ks = o.spec ?? 1;
  const toCam = [0, T25.C, T25.S], hv = [L[0] + toCam[0], L[1] + toCam[1], L[2] + toCam[2]], hn = Math.hypot(...hv); hv[0] /= hn; hv[1] /= hn; hv[2] /= hn;
  let hmax = 1e-3; for (let i = 0; i < top.H.length; i++) if (top.H[i] > hmax) hmax = top.H[i];
  const Lxy = Math.hypot(L[0], L[1]) || 1e-6, rise = L[2] / Lxy, ldx = L[0] / Lxy, ldy = L[1] / Lxy, soft = o.shSoft ?? 0.08, stepU = 1 / top.ppu;
  const sh = G.sh = new Float32Array(n), occ = G.occ = new Float32Array(n);
  const dirs = []; for (let k = 0; k < 10; k++) { const a = (k + 0.37) / 10 * TAU; dirs.push(Math.cos(a), Math.sin(a)); }
  const R = (o.aoR || [0.02, 0.05, 0.12, 0.28, 0.6]);
  for (let i = 0; i < n; i++) {
    const j = i * 3, x0 = G.wx[i], y0 = G.wy[i], nx = nrm[j], ny = nrm[j + 1], nz = nrm[j + 2];
    const z0 = G.wz[i] + stepU * 1.2 + 0.02 * Math.max(0, 1 - nz) * hmax; // lift off the surface (more on walls, which the top field can't resolve)
    // sun visibility: march toward the sun over the top height field
    let worst = 0, t = stepU * 1.5; const far = hmax / rise + 4 * stepU;
    if (nx * L[0] + ny * L[1] + nz * L[2] > -0.2) while (t < far) { const ray = z0 + rise * t; if (ray > hmax) break;
      const d = (topAt(top, x0 + ldx * t, y0 + ldy * t) - ray) / (soft * t / stepU * stepU + 1.2 * stepU); if (d > worst) { worst = d; if (d >= 1) break; } t += t < 12 * stepU ? stepU : t * 0.05; }
    sh[i] = 1 - Math.min(1, worst);
    // horizon AO over the top field, weighted toward the half-space the normal faces
    let sum = 0, wsum = 0; for (let k = 0; k < 10; k++) { const dx = dirs[k * 2], dy = dirs[k * 2 + 1], face = Math.max(0.15, 0.5 + 0.5 * (dx * nx + dy * ny) / Math.max(0.2, Math.hypot(nx, ny) + nz)); let hor = 0;
      for (let q = 0; q < R.length; q++) { const r = R[q] * (o.aoScale || 1), d = (topAt(top, x0 + dx * r, y0 + dy * r) - G.wz[i]) / r; if (d > hor) hor = d; }
      sum += face * hor / Math.sqrt(1 + hor * hor); wsum += face; }
    occ[i] = Math.max(0, 1 - (o.aoK ?? 1) * sum / wsum * (0.6 + 0.4 * nz));
  }
  for (let i = 0; i < n; i++) {
    if (!G.id[i] && !o.ground) continue;
    const j = i * 3, nx = nrm[j], ny = nrm[j + 1], nz = nrm[j + 2], ss = G.sss ? G.sss[i] : 0;
    const oc = occ[i] * (0.45 + 0.55 * G.ao[i]), shd = sh[i];
    let ndl = nx * L[0] + ny * L[1] + nz * L[2]; ndl = ss ? Math.max(0, (ndl + ss * 0.45) / (1 + ss * 0.45)) : Math.max(0, ndl);
    const d = ndl * shd * kd;
    const a = ka * oc * (0.42 + 0.58 * Math.max(0, nz)), fill = Math.max(0, -(nx * L[0] + ny * L[1]) * 0.8 + nz * 0.2) * 0.1 * oc;
    const b = kb * oc * Math.max(0, 1 - nz) * (1 - 0.6 * Math.min(1, G.wz[i] / hmax));
    const ndh = Math.max(0, nx * hv[0] + ny * hv[1] + nz * hv[2]), r = Math.max(0.06, rgh[i]), pw = 2 / (r * r * r * r) - 2, sp = ks * Math.pow(ndh, Math.min(pw, 600)) * (pw + 8) / 25 * 0.04 * shd * ndl * 2.2 * (0.4 + 0.6 * oc);
    for (let c = 0; c < 3; c++) rgb[j + c] = alb[j + c] * (key[c] * d + sky[c] * (a + fill) + bnc[c] * b) + sp * key[c] + (G.emi && !o.noEmi ? G.emi[j + c] : 0);
  }
  return G;
}

/* ---------- extra channels: world normal and height ---------- */
function maps25(G, ss, zScale, keep) {
  const { w, h } = G, W = w / ss | 0, Hh = h / ss | 0, nrm = new Uint8ClampedArray(W * Hh * 4), hgt = new Uint8ClampedArray(W * Hh * 4), n2 = ss * ss;
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    let nx = 0, ny = 0, nz = 0, z = 0, a = 0;
    for (let v = 0; v < ss; v++) for (let u = 0; u < ss; u++) { const i = (y * ss + v) * w + x * ss + u; if (!G.id[i] || (keep && !keep(i))) continue; nx += G.nrm[i * 3]; ny += G.nrm[i * 3 + 1]; nz += G.nrm[i * 3 + 2]; z += G.wz[i]; a++; }
    const o = (y * W + x) * 4; if (!a) continue; const m = Math.hypot(nx, ny, nz) || 1;
    nrm[o] = 255 * (nx / m * 0.5 + 0.5); nrm[o + 1] = 255 * (ny / m * 0.5 + 0.5); nrm[o + 2] = 255 * (nz / m * 0.5 + 0.5); nrm[o + 3] = 255 * a / n2;
    hgt[o] = hgt[o + 1] = hgt[o + 2] = 255 * Math.min(1, Math.max(0, z / a / zScale)); hgt[o + 3] = 255 * a / n2;
  }
  return { nrm: { rgba: nrm, w: W, h: Hh }, hgt: { rgba: hgt, w: W, h: Hh } };
}
/* ground footprint of a tilted view (world rect a flat layer must cover) */
function groundView(view) { return { x0: view.cx - view.half, x1: view.cx + view.half, y0: (view.cy - view.half) / T25.S, y1: (view.cy + view.half) / T25.S }; }
/* sheet helper: draws a list of { rgba, w, h } results into one canvas grid */
function sheet25(cells, cols, cw, ch) { const rows = Math.ceil(cells.length / cols), c = canvas(cols * cw, rows * ch), g = c.getContext('2d'); cells.forEach((r, k) => { if (r) putCell(g, r, (k % cols) * cw, ((k / cols) | 0) * ch); }); return c; }
