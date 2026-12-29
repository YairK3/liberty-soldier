/* ===================== lit25: lighting for the 2.5D camera (GPU renderer only, off by default) =====================
   A deferred light pass. While 2.5D is on, every sprite that has shape also draws into one extra buffer, LIT25.nh, the size of
   the game buffer (the "NH" buffer):
     R, G = view-space normal x, y (0.5 bias; x right, y up the screen, z toward the camera, so nz = sqrt(1 - x² - y²))
     B    = height of that surface above the ground / LIT25.HMAX world units
     A    = coverage
   Cleared pixels (coverage 0) are flat ground at height 0; the shader blends edges by coverage. Baked 2.5D sprites ship a matching "-nh" atlas with
   the same cells as their colour atlas (draw it with the same transform into lit25Ctx()).

   lit25Pass(lm) then relights the game buffer in one full-screen shader (GLX.pass, 08z-gl): for every pixel it rebuilds the world
   point from the screen position and the stored height, shades the light map by the surface normal (sun and sky), adds up to
   LIT25.MAXL point lights that have a height (explosions, muzzle flashes, fires, flares) with N·L and a little specular, and
   ray-marches the NH heights toward the sun and the brightest lights for shadows, so anything that writes a height casts a
   shadow that fits the tilted camera, and a blast lights the side of a bug that faces it.

   Camera, sun and ground height come from 01b-view25d (V25.KY, V25.KZ, V25.SUN, groundZ); the contract is docs/25d.md. */
/* world (x, y, h) -> the camera's flat screen-world coordinates (before the camera's scale and offset) */
function d25Y(y, h) { return y * V25.KY - (h || 0) * V25.KZ; }
/* height of the ground at a point (plateaus, craters) */
function d25G(x, y) { return groundZ(x, y); }

const LIT25 = {
  on: false, // set each frame by lit25Begin: 2.5D on, GPU renderer, fx on
  nh: null, sh: null, HMAX: 512, MAXL: 24, MAXSH: 4,
  // V25.SUN in view space (right, up the screen, toward the camera)
  sunView: (() => { const [x, y, z] = V25.SUN, s = V25.KY, c = V25.KZ; return [x, -y * s + z * c, y * c + z * s]; })(),
  sunK: 1, // share of daylight that comes from the sun (0 at night); set by the caller or atmosphere
  sunBaked: true,  // true: the sprites' colour already holds the sun and its shadows, so only the point lights shade them
  spec: 0.35, debug: 0, // debug 1: normals, 2: shadows only, 3: point lights only
  ep: 0, L: [], n: 0, cam: { k: 1, ox: 0, oy: 0 },
  arrP: new Float32Array(24 * 4), arrC: new Float32Array(24 * 4),
};
function lit25Enabled() { return !!(V25.on && typeof GLX !== 'undefined' && GLX.on && (typeof fxOn !== 'function' || fxOn())); }
/* world vectors from view-space ones: right (1,0,0), up the screen (0,-sin,cos), toward the camera (0,cos,sin) */
function lit25ToWorld(v) { const s = V25.KY, c = V25.KZ; return [v[0], -v[1] * s + v[2] * c, v[1] * c + v[2] * s]; }

/* Start a frame. w, h = game buffer size in device pixels; cam = { k: device px per world unit, ox, oy: screen-world coordinates
   of the buffer's top-left pixel }. Clears the NH buffer and the light list. */
function lit25Begin(w, h, cam) {
  LIT25.on = lit25Enabled(); LIT25.n = 0;
  if (!LIT25.on) return false;
  if (!LIT25.nh || LIT25.nh.width !== w || LIT25.nh.height !== h) { if (LIT25.nh) LIT25.nh.destroy(); LIT25.nh = GLX.surface(w, h, { late: true }); }
  if (cam) { LIT25.cam.k = cam.k; LIT25.cam.ox = cam.ox; LIT25.cam.oy = cam.oy; }
  const g = LIT25.nh.getContext();
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, w, h);
  return true;
}
/* the NH buffer's context, with the same transform as g (the game context) so a sprite's -nh cell lands on its colour cell */
function lit25Ctx(g) { if (!LIT25.on) return null; const c = LIT25.nh.getContext(); if (g) c.setTransform(g.getTransform()); return c; }
/* a shape cell under g's transform, raised by h0 world units at its left edge and h1 at its right: for whatever is off the ground or stands on a
   plateau, since the buffer holds absolute heights (ground included) and baked cells start at 0. h0 may be negative (cells baked with room below). */
const LIT25_H = [0, 0];
function lit25Shape(g, im, sx, sy, sw, sh, dx, dy, dw, dh, h0, h1) {
  const c = lit25Ctx(g); if (!c || !im) return false; LIT25_H[0] = h0 / LIT25.HMAX; LIT25_H[1] = (h1 == null ? h0 : h1) / LIT25.HMAX;
  c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; GLX.shape = LIT25_H; c.drawImage(im, sx, sy, sw, sh, dx, dy, dw, dh); GLX.shape = null; return true;
}

/* An -nh atlas made on the GPU from baked images: n = world-space normals (rgb = n * 0.5 + 0.5; x right, y toward the camera's
   side, z up), h = height above the ground (hMax world units at 255), col = the colour atlas (its alpha is the coverage).
   Half the size of col, kept until the images go; returns null until all three have loaded. Draw it like the colour atlas with
   source rectangles scaled by .width / col.width. */
const LIT25_AT = new WeakMap();
const LIT25_CONV = `#version 300 es
precision highp float;
uniform sampler2D u_dst, u_c, u_n, u_hh; uniform vec2 u_px, u_c_k; uniform float u_sy, u_hz, u_hk; out vec4 o;
void main() {
  vec2 uv = vec2(gl_FragCoord.x, 1.0 / u_px.y - gl_FragCoord.y) * u_px; vec4 t = vec4(0.0);
  for (int i = 0; i < 4; i++) { vec2 p = uv + (vec2(i & 1, i >> 1) - 0.5) * 0.5 * u_px; float a = textureLod(u_c, p * u_c_k, 0.0).a; vec3 n = normalize(textureLod(u_n, p, 0.0).rgb * 2.0 - 1.0 + 1e-5);
    t += vec4(n.x * 0.5 + 0.5, (-n.y * u_sy + n.z * u_hz) * 0.5 + 0.5, textureLod(u_hh, p, 0.0).r * u_hk, 1.0) * a; }
  o = clamp(t * 0.25, 0.0, 1.0);
}`;
function lit25Atlas(col, n, h, hMax, keep) { // keep: n and h are needed once more
  if (!LIT25.on) return null; let s = LIT25_AT.get(col); if (s && s.ep === LIT25.ep) return s;
  for (const i of [col, n, h]) if (!i || (i.complete === false) || !(i.naturalWidth || i.width)) return null;
  const w = (col.naturalWidth || col.width) >> 1, hh = (col.naturalHeight || col.height) >> 1; if (s) s.destroy(); s = GLX.surface(w, hh); s.ep = LIT25.ep;
  if (!GLX.pass(s, LIT25_CONV, [['u_c', col], ['u_n', n], ['u_hh', h]], (gl, U) => { gl.uniform2f(U.u('u_px'), 1 / w, 1 / hh); gl.uniform1f(U.u('u_sy'), V25.KY); gl.uniform1f(U.u('u_hz'), V25.KZ); gl.uniform1f(U.u('u_hk'), (hMax || 255) / LIT25.HMAX); })) { s.destroy(); return null; }
  if (!keep) for (const i of [n, h]) { GLX.free(i); if (i.__pn && typeof GLWARM !== 'undefined' && GLWARM.names) GLWARM.names.delete(i.__pn); } // both live on in s: no need to keep them on the card
  LIT25_AT.set(col, s); return s;
}
if (typeof GLX !== 'undefined') GLX.onRestore(() => { LIT25.ep++; }); // a lost context empties them

/* a point light for this frame: world x, y, height h (units), radius r, colour 'r,g,b' or [r,g,b] (0-255), intensity a,
   sh = casts shadows (the brightest LIT25.MAXSH with sh get them) */
function lit25Light(x, y, h, r, col, a, sh) {
  if (!LIT25.on || a <= 0.004) return;
  let o = LIT25.L[LIT25.n]; if (!o) o = LIT25.L[LIT25.n] = {};
  if (typeof col === 'string') { const p = col.split(','); o.r = +p[0]; o.g = +p[1]; o.b = +p[2]; } else { o.r = col[0]; o.g = col[1]; o.b = col[2]; }
  o.x = x; o.y = y; o.h = h; o.rad = r; o.a = a; o.sh = !!sh; o.w = a * r; LIT25.n++;
}
/* event lights (addLight in 08-fx) come in here with a height while 2.5D is on; renderLighting skips their flat sprite */
function lit25FromEvents() {
  if (!LIT25.on || typeof LIGHTS === 'undefined') return;
  for (const l of LIGHTS) if (l.life > 0) { const f = Math.max(0, l.life / l.max); lit25Light(l.x, l.y, (l.h25 != null ? l.h25 : (l.sh ? Math.min(90, l.r * 0.18) : 24)) + d25G(l.x, l.y), l.r, l.col, l.a * f * 1.4, l.sh); }
}

/* Effects drawn after the light pass, between lit25Depth(true) and lit25Depth(false), go behind tall things: call lit25Line(y)
   with the world y an effect stands on before drawing it (null: always in front). Needs the camera of lit25Begin. */
function lit25Depth(on, ds) { const k = LIT25.cam.k; GLX.depth(on && LIT25.on ? LIT25.nh : null, LIT25.HMAX * V25.KZ * k, 5 * k, 16 * k, ds); }
function lit25Line(y) { GLX.depthLine = y == null ? null : (y * V25.KY - LIT25.cam.oy) * LIT25.cam.k; }

/* shared by both shaders: the NH buffer, the projection and the march toward a light through what is on screen */
const LIT25_GLSL = `#version 300 es
precision highp float;
uniform sampler2D u_dst, u_nh;
uniform vec2 u_res, u_o; uniform float u_k, u_sy, u_hz, u_hmax;
uniform int u_ns; uniform vec4 u_LP[24], u_LC[24];
out vec4 o;
vec4 NH(vec2 dev) { return texelFetch(u_nh, ivec2(dev.x, u_res.y - 1.0 - dev.y), 0); }
vec2 proj(vec3 Q) { return vec2((Q.x - u_o.x) * u_k, ((Q.y * u_sy - Q.z * u_hz) - u_o.y) * u_k); }
// fraction of light that reaches P from direction D (unit, world), out to distance far; j = 0..1, where in its stretch each step looks
float march(vec3 P, vec3 D, float far, int steps, float j) {
  // short steps first (contact shadows, small bugs), longer ones further out
  float sh = 1.0;
  for (int i = 0; i < 32; i++) {
    if (i >= steps) break;
    float u = (float(i) + j) / float(steps), t = 2.0 + far * u * u;
    vec3 Q = P + D * t; vec2 dv = proj(Q);
    if (dv.x < 0.0 || dv.y < 0.0 || dv.x >= u_res.x || dv.y >= u_res.y) break;
    vec4 s = NH(dv); float hb = s.b / max(s.a, 0.004) * u_hmax, d = hb - Q.z;
    // the visible surface at Q's pixel is d above Q along the view ray: Q is inside it if that surface isn't far in front
    if (s.a > 0.5 && d > 2.0 + t * 0.03 && d / u_sy < 70.0) sh = min(sh, 1.0 - clamp((d - 2.0 - t * 0.03) / (2.0 + t * 0.07), 0.0, 1.0));
    if (sh < 0.02) break;
  }
  return sh;
}
// the same toward a low sun or the moon (08k), over a longer way; what is off screen throws nothing, so shadows fade toward the edge
float marchSun(vec3 P, vec3 D, float far, float j) {
  float sh = 1.0;
  for (int i = 0; i < 16; i++) {
    float u = (float(i) + j) / 16.0, t = 3.0 + far * u * u; vec3 Q = P + D * t; vec2 dv = proj(Q);
    float ed = min(min(dv.x, dv.y), min(u_res.x - dv.x, u_res.y - dv.y)); if (ed < 1.0) break;
    vec4 s = NH(dv); float d = s.b / max(s.a, 0.004) * u_hmax - Q.z;
    if (s.a > 0.5 && d > 3.0 + t * 0.02 && d < 110.0) sh = min(sh, 1.0 - clamp((d - 3.0 - t * 0.02) / (3.0 + t * 0.06), 0.0, 1.0) * min(1.0, ed / 60.0));
    if (sh < 0.02) break;
  }
  return sh;
}
// the surface seen at a pixel: normal (world), height, coverage, position
struct Surf { vec3 N, P; float a, h; };
Surf surf(vec2 dev) {
  vec4 nh = NH(floor(dev)); Surf S;
  if (nh.a > 0.004) nh.rgb /= nh.a; else nh = vec4(0.5, 0.5, 0.0, 0.0); // premultiplied
  vec3 nv = vec3(nh.rg * 2.0 - 1.0, 0.0); nv.z = sqrt(max(0.0, 1.0 - dot(nv.xy, nv.xy)));
  S.N = normalize(mix(vec3(0.0, 0.0, 1.0), normalize(vec3(nv.x, -nv.y * u_sy + nv.z * u_hz, nv.y * u_hz + nv.z * u_sy)), nh.a));
  S.a = nh.a; S.h = nh.b * u_hmax * step(0.5, nh.a); vec2 ws = dev / u_k + u_o;
  S.P = vec3(ws.x, (ws.y + S.h * u_hz) / u_sy, S.h); return S;
}
`;
/* Shadows of the up to 4 brightest lights, one per channel, at half size. Neighbouring pixels start their steps at 16 different places (a 4x4
   pattern) and LIT25_FS averages exactly that block, so a small thing high up (a body, a flyer) casts one soft whole shadow instead of dots. */
const LIT25_SH = LIT25_GLSL + `
uniform vec4 u_lk; uniform vec3 u_ls;
void main() {
  vec2 px = floor(gl_FragCoord.xy), q = mod(px, 4.0), f = px * 2.0 + 1.0; Surf S = surf(vec2(f.x, u_res.y - f.y));
  vec2 b = mod(q, 2.0), c = floor(q * 0.5); float j = (4.0 * (2.0 * b.x + 3.0 * b.y - 4.0 * b.x * b.y) + 2.0 * c.x + 3.0 * c.y - 4.0 * c.x * c.y + 0.5) / 16.0;
  vec4 r = vec4(1.0);
  for (int i = 0; i < 4; i++) { if (i >= u_ns || u_LC[i].w < 0.5) break;
    vec3 Dv = u_LP[i].xyz - S.P; float d = length(Dv); if (d >= u_LP[i].w || dot(S.N, Dv) <= -0.15 * d) continue;
    r[i] = march(S.P + S.N * 2.5, Dv / max(d, 0.001), min(d, 300.0), 14, j); }
  if (u_lk.z > 0.01 && dot(S.N, u_ls) > -0.1) r.a = marchSun(S.P + S.N * 3.0, u_ls, 420.0, j); // the hour's sun has the last channel
  o = r;
}`;
const LIT25_FS = LIT25_GLSL + `
uniform sampler2D u_lm, u_sh; uniform float u_lmOn, u_sunK, u_spec, u_live; uniform vec3 u_sun; uniform int u_n, u_dbg;
uniform vec4 u_lk; uniform vec3 u_ls, u_ll, u_lh, u_lg; uniform vec4 u_lr; // 08k-light25: on, shading, live shadows, darkness; sun, its light, shade / light, gain, rim (w: colour taken out of the ground)
// the 4x4 block of the shadow buffer around this pixel (four bilinear reads on texel corners), without what lies at another height
vec4 shadows(float h) {
  vec2 c = floor(gl_FragCoord.xy * 0.5 + 0.5), sz = vec2(textureSize(u_sh, 0)); vec4 s = vec4(0.0); float w = 0.0;
  for (int i = 0; i < 4; i++) { vec2 e = c + vec2(i & 1, i >> 1) * 2.0 - 1.0; vec4 t = texelFetch(u_nh, ivec2(clamp(e * 2.0, vec2(0.0), u_res - 1.0)), 0);
    float k = 0.002 + exp(-max(0.0, abs(t.b / max(t.a, 0.004) * step(0.5, t.a) * u_hmax - h) - 7.0) * 0.25); s += textureLod(u_sh, e / sz, 0.0) * k; w += k; }
  return s / w;
}
void main() {
  vec2 dev = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  vec3 alb = texelFetch(u_dst, ivec2(gl_FragCoord.xy), 0).rgb;
  Surf S = surf(dev); vec3 N = S.N, P = S.P, C = vec3(0.0, u_hz, u_sy); // C: toward the camera
  // sun and sky reshape the flat light map: flat open ground keeps exactly what the light map says
  float sunL = max(dot(N, u_sun), 0.0), shS = 1.0;
  if (u_live > 0.5 && u_sunK > 0.02 && dot(N, u_sun) > 0.0) shS = march(P + N * 2.5, u_sun, 340.0, 22, 0.3 + 0.7 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))));
  float ambK = 1.0 - 0.7 * u_sunK;
  float base = ambK * (0.62 + 0.38 * N.z) + (1.0 - ambK) * sunL * shS;
  float flat0 = ambK + (1.0 - ambK) * u_sun.z;
  float shape = u_live > 0.5 ? clamp(base / flat0, 0.0, 1.6) : 1.0; // baked sun: the colour art already has it
  vec3 lm = u_lmOn > 0.5 ? texture(u_lm, gl_FragCoord.xy / u_res).rgb : vec3(1.0);
  vec3 light = lm * shape, pts = vec3(0.0), spec = vec3(0.0), rim = vec3(0.0);
  vec4 SH = vec4(1.0); bool near = u_lk.z > 0.01; for (int i = 0; i < 4; i++) if (i < u_ns && distance(u_LP[i].xyz, P) < u_LP[i].w) near = true;
  if (near) SH = shadows(S.h);
  if (u_lk.x > 0.5) { // the sky's share of the light map turns into sun and shade; what lamps and fires added on top stays, softer on pale ground
    alb = mix(alb, vec3(dot(alb, vec3(0.3, 0.6, 0.1))), u_lr.w * (1.0 - 0.8 * S.a) * (1.0 - smoothstep(0.75, 0.95, max(alb.r, alb.g)))); // not lava and other bright things
    vec3 sky = min(lm, u_ll), ex = lm - sky; float nl = dot(N, u_ls), sun = mix(1.0, SH.a, u_lk.z);
    float w = mix(1.0, clamp((nl + 0.12) / (u_ls.z + 0.12), 0.0, 1.0), u_lk.y) * sun;
    light = sky * mix(u_lh, u_lg * (1.0 + 0.5 * u_lk.y * max(nl - u_ls.z, 0.0)), w) + ex / (1.0 + 0.7 * dot(alb, vec3(0.3, 0.6, 0.1)) * u_lk.w);
    float fr = 1.0 - max(dot(N, C), 0.0);
    light = mix(light, vec3(dot(light, vec3(0.3, 0.6, 0.1))), 0.3 * S.a); // what stands keeps more of its own colour than the ground
    rim = u_lr.rgb * fr * fr * smoothstep(-0.1, 0.6, nl) * sun * S.a * (0.3 + 1.4 * alb);
  }
  for (int i = 0; i < 24; i++) {
    if (i >= u_n) break;
    vec4 LP = u_LP[i], LC = u_LC[i];
    vec3 Dv = LP.xyz - P; float d = length(Dv); if (d >= LP.w) continue;
    vec3 L = Dv / max(d, 0.001);
    float at = 1.0 - d / LP.w; at *= at; float nl = dot(N, L);
    float wrap = max((nl + 0.15) / 1.15, 0.0); if (wrap <= 0.0) continue;
    float sh = i < 4 && LC.w > 0.5 ? SH[i] : 1.0;
    vec3 c = LC.rgb * at * sh;
    pts += c * wrap;
    vec3 H = normalize(L + C); spec += c * pow(max(dot(N, H), 0.0), 24.0) * S.a;
  }
  // many or close lights roll off instead of burning the art out to white; sprites sooner than the ground, since they face the light
  float knee = mix(2.4, 1.05, S.a), pm = max(pts.r, max(pts.g, pts.b)), sm = max(spec.r, max(spec.g, spec.b));
  if (pm > 0.001) pts *= knee * (1.0 - exp(-pm / knee)) / pm;
  if (sm > 0.001) spec *= 0.8 * (1.0 - exp(-sm / 0.8)) / sm;
  vec3 col = alb * (light + pts) + spec * u_spec * alb.g * 2.0 + rim;
  float cm = max(col.r, max(col.g, col.b)); // and what is left above 0.7 is squeezed with its hue kept
  if (cm > 0.7 && pm > 0.001) col *= mix(1.0, (0.7 + 0.3 * (1.0 - exp(-(cm - 0.7) / 0.3))) / cm, min(1.0, pm * 4.0) * S.a);
  if (u_dbg == 1) col = NH(floor(dev)).rgb * vec3(1.0, 1.0, 4.0);
  else if (u_dbg == 2) col = vec3(shS);
  else if (u_dbg == 3) col = pts;
  o = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

/* Relight target (default: the game buffer) in place. lm: the light map surface (any size, stretched over the buffer) or null. */
const LIT25_ONE = { single: true };
function lit25Pass(lm, target) {
  if (!LIT25.on) return false;
  const T = target || GLX.main, cam = LIT25.cam, P = LIT25.arrP, Cc = LIT25.arrC;
  // brightest first, so the shadowed ones and the ones kept when there are too many are the ones that matter
  const L = LIT25.L.slice(0, LIT25.n).sort((a, b) => (b.sh - a.sh) * 1e6 + b.w - a.w), n = Math.min(L.length, LIT25.MAXL);
  let ns = 0; const cast = typeof l25Cast === 'function' ? l25Cast() : 0, msh = cast > 0.01 ? LIT25.MAXSH - 1 : LIT25.MAXSH; // 08k: the hour's long shadows take a channel
  for (let i = 0; i < n; i++) { const l = L[i]; P[i * 4] = l.x; P[i * 4 + 1] = l.y; P[i * 4 + 2] = l.h; P[i * 4 + 3] = l.rad;
    Cc[i * 4] = l.r / 255 * l.a; Cc[i * 4 + 1] = l.g / 255 * l.a; Cc[i * 4 + 2] = l.b / 255 * l.a; Cc[i * 4 + 3] = l.sh && ns < msh ? (ns++, 1) : 0; }
  const sun = lit25ToWorld(LIT25.sunView), sn = Math.hypot(...sun);
  const inputs = [['u_nh', LIT25.nh, 'near']]; if (lm) inputs.push(['u_lm', lm, 'lin']); else inputs.push(['u_lm', LIT25.nh, 'near']);
  const common = (gl, U) => {
    gl.uniform2f(U.u('u_res'), T.width, T.height); gl.uniform2f(U.u('u_o'), cam.ox, cam.oy); gl.uniform1f(U.u('u_k'), cam.k);
    gl.uniform1f(U.u('u_sy'), V25.KY); gl.uniform1f(U.u('u_hz'), V25.KZ); gl.uniform1f(U.u('u_hmax'), LIT25.HMAX);
    gl.uniform1i(U.u('u_ns'), ns); gl.uniform4fv(U.u('u_LP'), P); gl.uniform4fv(U.u('u_LC'), Cc); if (typeof l25Set === 'function') l25Set(gl, U, cast);
  };
  if (ns || cast > 0.01) { // their shadows first, at half size, and only where one of these lights reaches (a sphere of radius r is a circle of radius r on screen; the hour's long shadows are everywhere)
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (let i = 0; i < ns; i++) { const l = L[i], x = (l.x - cam.ox) * cam.k / 2, y = (d25Y(l.y, l.h) - cam.oy) * cam.k / 2, r = l.rad * cam.k / 2 + 6; x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); }
    const w = Math.ceil(T.width / 2), h = Math.ceil(T.height / 2); if (!LIT25.sh || LIT25.sh.width !== w || LIT25.sh.height !== h) { if (LIT25.sh) LIT25.sh.destroy(); LIT25.sh = GLX.surface(w, h); }
    if (!GLX.pass(LIT25.sh, LIT25_SH, [['u_nh', LIT25.nh, 'near']], common, cast > 0.01 ? null : { rect: [x0, y0, x1, y1] })) return false;
  }
  inputs.push(['u_sh', ns || cast > 0.01 ? LIT25.sh : LIT25.nh, 'lin']);
  return GLX.pass(T, LIT25_FS, inputs, (gl, U) => {
    common(gl, U);
    gl.uniform1f(U.u('u_lmOn'), lm ? 1 : 0); gl.uniform1f(U.u('u_live'), LIT25.sunBaked ? 0 : 1); gl.uniform1f(U.u('u_sunK'), LIT25.sunK); gl.uniform1f(U.u('u_spec'), LIT25.spec);
    gl.uniform3f(U.u('u_sun'), sun[0] / sn, sun[1] / sn, sun[2] / sn);
    gl.uniform1i(U.u('u_n'), n); gl.uniform1i(U.u('u_dbg'), LIT25.debug | 0);
  }, LIT25_ONE);
}
