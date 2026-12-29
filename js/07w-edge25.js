/* What lies beyond the edge of the map in the 2.5D view (docs/aaa/liquid25.md). Only runs while V25.on with the relief ground ready.

   The mission area ends at the amber line (x or y = 0 or W / H; edge25Line). The ground goes on for EVERYTHING the soldier can reach
   (380 units past the line) and then breaks off:

     0 .. 390 units outside      solid ground, the same materials as inside. Free for landmarks (class `edge`)
     390 .. ~535                 the rim: ragged, so the ground ends somewhere in here. edge25Solid(x, y, margin) says whether a spot is still on it
     beyond                      a cliff EDGE25.D units deep with a ledge or two, then open air over the far landscape

   "Units outside" is edge25Dist(w, x, y), a rounded box, so corners behave the same. A landmark that rises from below (a mesa, a berg) may stand
   beyond the rim too: put its foot at z = edge25H(w, x, y) and draw it after the ground; it will not be hidden by anything here.

   Three pieces: the rim and the cliff are part of the ground tiles (EDGE25_GLSL is spliced into the ground shader of 07o-terrain25, so they get the
   planet's own rock, snow, light and shadows; the tile is transparent past them), the landscape below is drawn first, before the tiles
   (edge25Under: one shader on up to four rectangles, only where there is no ground), and the line on top (edge25Line).
   The landscape: t25/edge-<planet>.webp (tools/bake/edge25.py; RGB = ground, alpha 0 = sea or river, which the shader draws moving). It slides
   slower than the ground when the camera moves (`far`), its sea slower still, clouds between: that gives the depth, since the camera has no perspective. */
const EDGE25 = { D: 330, IN: 384, OUT: 560, off: false };
const edge25On = () => V25.on && !EDGE25.off;
function edge25Dist(w, x, y) { // how far outside the map (negative inside); corners rounded
  const qx = Math.abs(x - w.W / 2) - w.W / 2, qy = Math.abs(y - w.H / 2) - w.H / 2; if (qx <= 0 || qy <= 0) return Math.max(qx, qy);
  return Math.pow(Math.pow(qx, 6) + Math.pow(qy, 6), 1 / 6);
}
/* the ground shader's noise, number for number (T25_FS_A: hash, vn) */
function edge25Hash(x, y) { let h = (Math.imul(x + 32768, 374761393) + Math.imul(y + 32768, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) & 0xffffff) / 16777215; }
function edge25Vn(x, y) { const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = edge25Hash(i, j), b = edge25Hash(i + 1, j), c = edge25Hash(i, j + 1), d = edge25Hash(i + 1, j + 1); return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v; }
const edge25Rim = (x, y) => 418 + 96 * edge25Vn(x / 190, y / 190) + 44 * (edge25Vn(x / 58 + 7, y / 58) - 0.5) + 15 * (edge25Vn(x / 17, y / 17 + 3) - 0.5);
function edge25H(w, x, y) { // height of the ground out there, relative to the plain (0 = level, -EDGE25.D = nothing left)
  const d = edge25Dist(w, x, y); if (d < EDGE25.IN - 24) return 0;
  const e = d - edge25Rim(x, y), n = edge25Vn(x / 130 + 31, y / 130), l = 16 + 74 * n * n + 34 * (edge25Vn(x / 27 + 11, y / 27) - 0.5) * n + 16 * (edge25Vn(x / 11, y / 11 + 5) - 0.5), S = t25Sm; return -5 * S(-34, 0, e) - (50 + 60 * n) * S(0, 9, e) - (EDGE25.D - 55 - 60 * n) * S(l, l + 34, e);
}
const edge25Solid = (w, x, y, m) => edge25H(w, x, y) > -6 && edge25Dist(w, x, y) + (m || 0) < edge25Rim(x, y);
const EDGE25_GLSL = `uniform vec4 uEdge; // map width, height, depth of the drop, 1 = this tile reaches the rim (js/07w-edge25.js has the same in JS)
float edge25(vec2 p) {
  if (uEdge.w < 0.5) return 0.0;
  vec2 q = abs(p - uEdge.xy * 0.5) - uEdge.xy * 0.5; float d = min(q.x, q.y) <= 0.0 ? max(q.x, q.y) : pow(pow(q.x, 6.0) + pow(q.y, 6.0), 1.0 / 6.0); if (d < 360.0) return 0.0;
  float e = d - (418.0 + 96.0 * vn(p / 190.0) + 44.0 * (vn(p / 58.0 + vec2(7, 0)) - 0.5) + 15.0 * (vn(p / 17.0 + vec2(0, 3)) - 0.5)), n = vn(p / 130.0 + vec2(31, 0)), l = 16.0 + 74.0 * n * n + 34.0 * (vn(p / 27.0 + vec2(11, 0)) - 0.5) * n + 16.0 * (vn(p / 11.0 + vec2(0, 5)) - 0.5);
  return -5.0 * smoothstep(-34.0, 0.0, e) - (50.0 + 60.0 * n) * smoothstep(0.0, 9.0, e) - (uEdge.z - 55.0 - 60.0 * n) * smoothstep(l, l + 34.0, e);
}
float H(vec2 p) { return H0(p) + edge25(p); }
`;
/* puts it into the planet's ground shader (t25FS). The patterns must be found, or the ground would run on without an end (tests/liquid25.mjs) */
function edge25Splice(src, kit) {
  const d = Object.keys(T25_KITS).find(k => T25_KITS[k] === kit); if (!EDGE25_BODY[d]) return src; EDGE25.miss = [];
  const put = (a, b) => { if (!src.includes(a)) { EDGE25.miss.push(a); return; } src = src.replace(a, b); };
  put('float H(vec2 p) {', 'float H0(vec2 p) {'); put('const mat2 RT', EDGE25_GLSL + 'const mat2 RT'); put('float st = 1.2, ya', 'float st = max(1.2, range / 136.0), ya');
  const two = src.includes('oE = vec4(sqrt(clamp(em'); // the ground shader in two passes: the fade travels with `hide` (see edge25Fin)
  put(two ? '  float lum1 = ' : '  col += em; col = mix(col, 0.7', () => edge25FadeGLSL(d) + (two ? '  float lum1 = ' : '  col += em; col = mix(col, 0.7'));
  if (two) put('0.0, 1.0)), hide);', '0.0, 1.0)), (floor(eA * 127.0) + 128.0 * step(0.5, hide)) / 255.0);');
  else { put('oC = vec4(col, 1.0);', 'oC = vec4(col * eA, eA);'); put('clamp(z / 512.0, 0.0, 1.0), 1.0);', 'clamp(z / 512.0, 0.0, 1.0), 1.0) * eA;'); put('vec4(pow(clamp(em, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0);', 'vec4(pow(clamp(em, 0.0, 1.0), vec3(1.0 / 2.2)) * eA, eA);'); }
  return src;
}
function edge25Fin(src) { // the second pass, where there is one: takes the fade out of `hide` again
  EDGE25.missF = []; const put = (a, b) => { if (!src.includes(a)) { EDGE25.missF.push(a); return; } src = src.replace(a, b); };
  put('hide = c.a;', 'hide = step(0.5, c.a), eA = clamp((c.a * 255.0 - 128.0 * hide) / 127.0, 0.0, 1.0);'); put('oC = vec4(col, 1.0);', 'oC = vec4(col * eA, eA);'); put('oN = vec4(b.rgb, 1.0);', 'oN = vec4(b.rgb, 1.0) * eA;'); put('vec3(1.0 / 2.2)), 1.0);', 'vec3(1.0 / 2.2)) * eA, eA);'); return src;
}
function edge25Uniform(gl, w, lo) { const P = T25R.prog; if (EDGE25.up !== P) { EDGE25.up = P; EDGE25.ul = gl.getUniformLocation(P, 'uEdge'); } gl.uniform4f(EDGE25.ul, w.W, w.H, EDGE25.D, lo < -EDGE25.D ? 1 : 0); }

/* the cliff sinks into the haze of what is below; lava lights it from underneath */
const EDGE25_FADE = { ash: '0.115, 0.045, 0.030', hive: '0.33, 0.33, 0.28', frost: '0.17, 0.28, 0.38' };
const edge25FadeGLSL = deco => `  float eA = 1.0; if (uEdge.w > 0.5 && z < -12.0) { float dz = -z / uEdge.z, th = vn(vec2(p.x + p.y, z) / 60.0) * 0.16; eA = 1.0 - smoothstep(0.56, 0.92, dz + th); col = mix(col, vec3(${EDGE25_FADE[deco] || EDGE25_FADE.ash}), smoothstep(0.10, 0.85, dz) * 0.62);
    ${deco === 'ash' ? 'vec3 ug = vec3(0.62, 0.10, 0.012) * pow(smoothstep(0.38, 1.0, dz), 1.5) * (0.15 + 1.1 * rel * rel) * (0.4 + 0.6 * vn(vec2(p.x + p.y, z) / 34.0)) * (1.0 - 0.6 * max(N.z, 0.0)); col += ug; em += ug * 0.4;' : ''} }
`;
/* does a tile (its corner x0, y0, size s, in the squashed ground frame) reach the rim; is it all air */
function edge25Far(w, x0, y0, s, near) { // smallest or largest distance outside the map of all the ground the tile can show
  const y1 = y0 + s, a = y0 - EDGE25.D * T25R.K - 8, W = w.W, H = w.H, cl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  if (near) return edge25Dist(w, cl(W / 2, x0, x0 + s), cl(H / 2, a, y1));
  return Math.max(edge25Dist(w, x0, a), edge25Dist(w, x0 + s, a), edge25Dist(w, x0, y1), edge25Dist(w, x0 + s, y1));
}
const edge25Reach = (w, x0, y0, s) => edge25On() && edge25Far(w, x0 - 70, y0, s + 80, false) > 358;
const edge25Void = (w, tx, ty) => edge25On() && edge25Far(w, tx * GT.S - 4, ty * GT.S - 4, GT.S + 8, true) > EDGE25.OUT + 104;

/* ---------- the landscape below ---------- */
const EDGE25_FS = `#version 300 es
precision highp float;
uniform sampler2D u_v, u_n; uniform float u_t, u_glow, u_ky; uniform vec2 u_cam;
in vec2 v_uv; out vec4 o;
NOISE
vec3 N(vec2 p) { return texture(u_n, p).rgb; }
vec3 hot(float t) { return t < 0.35 ? mix(vec3(0.03, 0.012, 0.01), vec3(0.42, 0.045, 0.01), t / 0.35) : t < 0.7 ? mix(vec3(0.42, 0.045, 0.01), vec3(0.98, 0.33, 0.04), (t - 0.35) / 0.35) : mix(vec3(0.98, 0.33, 0.04), vec3(1.0, 0.84, 0.42), (t - 0.7) / 0.3); }
void main() {
  vec2 P = vec2(v_uv.x, v_uv.y * u_ky), c = u_cam; // P: where on the picture plane; a layer that moves by f of the ground's speed is sampled at P - c * (1 - f)
  vec2 q = P - c * 0.42, s = P - c * 0.5; vec4 v = texture(u_v, q / 1750.0); float sh = textureLod(u_v, q / 1750.0, 5.0).a; vec3 col; float gl = 0.0;
BODY
  if (u_glow > 0.5) { float op = smoothstep(-40.0, -130.0, edge25(v_uv)) * smoothstep(-150.0, -240.0, edge25(vec2(v_uv.x, v_uv.y - 0.7 * 0.7 * uEdge.z))); o = vec4(clamp(col, 0.0, 1.0) * gl * op, 0.0); return; } // the glow map knows no ground: leave out what the plateau hides
  o = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;
const EDGE25_BODY = {
  ash: `  s *= 1.35; vec3 w = N(s / 610.0 + u_t * 0.0016), w2 = N(s / 240.0 - u_t * 0.003); vec2 d = s + (w.rb - 0.5) * 120.0 + (w2.rb - 0.5) * 26.0 + u_t * vec2(5.0, 2.2);
  float e = N(d / 900.0).g, e2 = N(d / 330.0 + 0.3).g, open = smoothstep(0.42, 0.74, N(s / 1300.0 + u_t * vec2(0.0012, -0.0009)).r + (w2.r - 0.5) * 0.3), wd = 0.03 + 0.10 * open;
  float m = max(1.0 - smoothstep(wd, wd + 0.12, e), (1.0 - smoothstep(0.0, 0.10 + 0.2 * open, e2)) * 0.7), pu = 0.5 + 0.5 * sin(u_t * 0.5 + w.r * 14.0), tt = m * (0.6 + 0.25 * open + 0.15 * pu) + smoothstep(0.25, 0.8, sh) * 0.16 * (1.0 - v.a) + open * 0.12;
  vec3 crust = vec3(0.085, 0.06, 0.055) * (0.55 + 0.9 * w2.b) * (0.7 + 0.5 * smoothstep(0.1, 0.5, e2)); col = mix(crust, hot(clamp(tt, 0.0, 1.0)), smoothstep(0.08, 0.3, tt)); gl = smoothstep(0.3, 0.9, tt) * (1.0 - v.a) * 0.55;
  col = v.rgb * 0.95 + col * (1.0 - v.a) * mix(1.0, 0.72, smoothstep(0.4, 1.0, sh)); gl = max(gl, v.a * smoothstep(0.5, 0.9, v.r - v.b) * 0.4);
  vec2 k = P - c * 0.24; float sm = smoothstep(0.46, 0.80, N(k / 1100.0 + u_t * vec2(0.0045, -0.002)).r * 0.75 + N(k / 420.0 + u_t * vec2(0.008, -0.004)).b * 0.38); // smoke lying over it, lit from below
  col = mix(col, vec3(0.15, 0.115, 0.11) + vec3(0.13, 0.034, 0.012) * (1.0 - sm), sm * 0.90); gl *= 1.0 - sm * 0.8; col = mix(col, vec3(0.15, 0.06, 0.04), 0.16);`,
  frost: `  float sw = N(s / 520.0 + u_t * vec2(0.006, 0.003)).r + N(s / 190.0 - u_t * vec2(0.007, 0.01)).b * 0.5, gx = dFdx(sw), rip = N(s / vec2(130.0, 60.0) + u_t * vec2(0.012, 0.02)).r;
  col = mix(vec3(0.012, 0.045, 0.07), vec3(0.045, 0.12, 0.16), smoothstep(0.5, 1.0, sw)) + vec3(0.10, 0.17, 0.21) * smoothstep(0.66, 0.82, rip) * smoothstep(0.7, 1.0, sw); col += vec3(0.13, 0.2, 0.23) * smoothstep(0.12, 0.6, sh) * (0.35 + 0.65 * N(s / 60.0 + sin(u_t * 0.4) * 0.03).r); // brash and spray round the ice
  col = v.rgb * vec3(0.66, 0.73, 0.80) + col * (1.0 - v.a);
  vec2 k = P - c * 0.22; float cl = smoothstep(0.52, 0.86, N(k / 1300.0 + u_t * vec2(0.006, 0.0014)).r * 0.78 + N(k / 460.0 + u_t * vec2(0.010, 0.003)).b * 0.36), up = N(k / 460.0 + vec2(0.02, -0.03) + u_t * vec2(0.010, 0.003)).b - N(k / 460.0 + u_t * vec2(0.010, 0.003)).b;
  col = mix(col, vec3(0.60, 0.69, 0.78) * (0.86 + clamp(up * 1.6, -0.25, 0.25)), cl * 0.80); col = mix(col, vec3(0.17, 0.29, 0.39), 0.24);`,
  hive: `  float rip = N(s / vec2(110.0, 50.0) + u_t * vec2(0.014, 0.01)).r; col = mix(vec3(0.05, 0.10, 0.10), vec3(0.42, 0.47, 0.45), smoothstep(0.52, 0.85, rip) * 0.6 + 0.12);
  float cs = smoothstep(0.55, 0.75, N(q / 1500.0 + u_t * vec2(0.004, 0.002)).r); col = v.rgb * mix(0.98, 0.62, cs) + col * (1.0 - v.a);
  vec2 k = P - c * 0.24; float a1 = N(k / 1250.0 + u_t * vec2(0.005, 0.0012)).r, b1 = N(k / 430.0 + u_t * vec2(0.009, 0.002)).b, cl = smoothstep(0.52, 0.88, a1 * 0.78 + b1 * 0.36), up = N(k / 430.0 + vec2(0.02, -0.03) + u_t * vec2(0.009, 0.002)).b - b1; // mist in the canyon, thin over the mesas
  col = mix(col, vec3(0.80, 0.77, 0.68) * (0.88 + clamp(up * 1.5, -0.22, 0.22)), cl * 0.90); col = mix(col, vec3(0.52, 0.53, 0.48), 0.30);`,
};
const EDGE25_SRC = {}, EDGE25_FLAT = { ash: '#5a1c0a', frost: '#0c2632', hive: '#3c4636' };
const edge25Sheet = w => 't25/edge-' + w.pal.deco;
/* four rectangles round the map, cut to the view, as one mesh. Returns how many */
function edge25Rects(w, L, T, R, B) {
  const I = EDGE25.IN - 6, Q = EDGE25.Q || (EDGE25.Q = []), x0 = Math.max(L, -I), x1 = Math.min(R, w.W + I); Q.length = 0;
  if (L < -I) Q.push(L, T, Math.min(R, -I), B); if (R > w.W + I) Q.push(Math.max(L, w.W + I), T, R, B); if (T < -I && x1 > x0) Q.push(x0, T, x1, Math.min(B, -I)); 
  const s = w.H + I; if (B > s && x1 > x0) Q.push(x0, Math.max(T, s), x1, B); // south: the cliff itself hides the first stretch
  for (const [cx, cy] of EDGE25.C || (EDGE25.C = [[0, 0], [1, 0], [0, 1], [1, 1]])) { const X = cx ? w.W + 300 : -I, Y = cy ? w.H + 300 : -I, a = Math.max(X, L), b = Math.max(Y, T), c = Math.min(X + I - 300, R), d = Math.min(Y + I - 300, B); if (c > a && d > b) Q.push(a, b, c, d); } // the rounded corners
  return Q.length >> 2;
}
function edge25Mesh(g, w, glow) {
  const Q = EDGE25.Q, n = Q.length >> 2; if (!n) return false; const M = EDGE25.M || (EDGE25.M = { v: new Float32Array(8 * 4 * 8), i: new Uint16Array(6 * 8), n: 0, ver: 0 });
  if (!glow) { const V = M.v, I = M.i; let o = 0; for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++, o += 8) { V[o] = V[o + 2] = Q[i * 4 + (k === 1 || k === 2 ? 2 : 0)]; V[o + 1] = V[o + 3] = Q[i * 4 + (k > 1 ? 3 : 1)]; } const b = i * 4, j = i * 6; I[j] = I[j + 3] = b; I[j + 1] = b + 1; I[j + 2] = I[j + 4] = b + 2; I[j + 5] = b + 3; } M.n = n * 6; M.ver++; }
  const d = w.pal.deco, fs = EDGE25_SRC[d] || (EDGE25_SRC[d] = EDGE25_FS.replace('NOISE', () => { const A = T25_FS_A, i = A.indexOf('float hash('); return A.slice(i, A.indexOf('const mat2 RT', i)) + EDGE25_GLSL.slice(0, EDGE25_GLSL.indexOf('float H(')); }).replace('BODY', EDGE25_BODY[d]));
  return GLX.mesh(g, M, fs, [['u_v', pimg(edge25Sheet(w)), 'rep'], ['u_n', liq25Noise(), 'rep']], (gl, P) => { gl.uniform1f(P.u('u_t'), G.t % 5000); gl.uniform1f(P.u('u_glow'), glow ? 1 : 0); gl.uniform1f(P.u('u_ky'), V25.KY); gl.uniform4f(P.u('uEdge'), w.W, w.H, EDGE25.D, 1); gl.uniform2f(P.u('u_cam'), G.cam.x, G.cam.y * V25.KY - camZ() * V25.KZ); }, glow);
}
function edge25Under(w, L, T, R, B) { // drawGround, before the tiles
  EDGE25.n = 0; if (!edge25On() || !EDGE25_BODY[w.pal.deco]) return;
  EDGE25.n = edge25Rects(w, L - 2, T - 2, R + 2, B + 2); if (!EDGE25.n) return;
  if (ctx.gl && pimg(edge25Sheet(w)) && edge25Mesh(ctx, w, false)) return;
  const Q = EDGE25.Q, im = pimg(edge25Sheet(w)); ctx.fillStyle = EDGE25_FLAT[w.pal.deco]; for (let i = 0; i < Q.length; i += 4) ctx.fillRect(Q[i], Q[i + 1], Q[i + 2] - Q[i], Q[i + 3] - Q[i + 1]);
  if (!im) return; const S = 1750, H = S / V25.KY, ox = G.cam.x * 0.42, oy = G.cam.y * 0.42; // Canvas 2D: the picture, standing still
  for (let y = Math.floor((T - oy) / H) * H + oy; y < B; y += H) for (let x = Math.floor((L - ox) / S) * S + ox; x < R; x += S) ctx.drawImage(im, x, y, S, H);
}

/* ---------- the border line ---------- */
function edge25Path(g, w, L, T, R, B) { // the sides in view, following the ground; dashes stay put along them
  const st = 24, side = (ax, ay, bx, by, len) => { const hor = ay === by, a = Math.max(0, Math.floor(((hor ? L : T) - 40) / st)), b = Math.min(Math.ceil(len / st), Math.ceil(((hor ? R : B) + 40 + (hor ? 0 : 90)) / st)); let on = false;
    for (let i = a; i <= b; i++) { const t = Math.min(len, i * st), x = hor ? t : ax, y = hor ? ay : t, Y = y - t25At(w, x, y) * T25R.K; if (on) g.lineTo(x, Y); else { g.moveTo(x, Y); on = true; } } };
  g.beginPath(); if (T < 30 && B > -130) side(0, 0, w.W, 0, w.W); if (B > w.H - 30 && T < w.H + 30) side(0, w.H, w.W, w.H, w.W); if (L < 30 && R > -30) side(0, 0, 0, w.H, w.H); if (R > w.W - 30 && L < w.W + 30) side(w.W, 0, w.W, w.H, w.H);
}
function edge25Line(w, L, T, R, B) { // in place of drawOutside; false = draw the old one
  if (!edge25On() || GT.w !== w || !t25Ready(w)) return false; if (L > 60 && T > 60 && R < w.W - 60 && B < w.H - 150) return true;
  const oob = G.oob ? 1 : 0, pu = 0.5 + 0.5 * Math.sin(G.t * (oob ? 7 : 2.4)), c = oob ? '255,84,48' : '255,186,58'; ctx.save(); ctx.lineJoin = 'round';
  edge25Path(ctx, w, L, T, R, B); ctx.strokeStyle = 'rgba(' + c + ',' + (0.10 + 0.05 * pu).toFixed(3) + ')'; ctx.lineWidth = 20; ctx.stroke(); // a soft band, then the marching dashes on a dark bed
  ctx.setLineDash([30, 18]); ctx.lineDashOffset = -G.t * 14; ctx.strokeStyle = 'rgba(10,6,4,.6)'; ctx.lineWidth = 7; ctx.stroke(); ctx.strokeStyle = 'rgba(' + c + ',' + (0.78 + 0.2 * pu).toFixed(3) + ')'; ctx.lineWidth = 3.4; ctx.stroke(); ctx.restore(); return true;
}
function edge25Glow(g, w) { // glow map (t25Glow): the lava lake, and the line so it reads at night
  if (!edge25On()) return; if (EDGE25.n && w.pal.deco === 'ash' && ctx.gl && pimg(edge25Sheet(w))) edge25Mesh(g, w, true);
  const p = G.cam, hw = VW / 2 / SCALE + 20, hh = VH / 2 / SCALE / V25.KY + 20, L = p.x - hw, R = p.x + hw, T = p.y - hh, B = p.y + hh; if (L > 60 && T > 60 && R < w.W - 60 && B < w.H - 150) return;
  g.save(); g.globalCompositeOperation = 'lighter'; edge25Path(g, w, L, T, R, B); g.setLineDash([30, 18]); g.lineDashOffset = -G.t * 14; g.lineWidth = 3.4; g.strokeStyle = 'rgba(' + (G.oob ? '255,84,48' : '255,170,50') + ',' + (0.12 + 0.4 * DN.dark).toFixed(3) + ')'; g.stroke(); g.restore();
}
/* near the border the camera steps back and leans out a little, so what lies beyond comes into the picture (dirZoom, 09b). Fills EDGE25.cam: zoom factor, lean x, lean up the screen */
function edge25Cam(w, p) {
  const c = EDGE25.cam || (EDGE25.cam = { z: 1, ox: 0, ov: 0 }); c.z = 1; c.ox = c.ov = 0; if (!edge25On() || !w || !p || p.dead || !EDGE25_BODY[w.pal.deco]) return c;
  const f = d => t25Sm(300, 20, d), l = f(p.x), r = f(w.W - p.x), t = f(p.y), b = f(w.H - p.y), k = Math.max(l, r, t, b); c.z = 1 - 0.2 * k; c.ox = (r - l) * 110; c.ov = (b - t) * 95; return c;
}
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'edge25', files: (b, w) => V25.on && EDGE25_BODY[b] ? ['t25/edge-' + b] : [] });
