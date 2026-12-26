/* Standing scenery of the ash planet for the 2.5D view. Frame, sun and file layout: docs/aaa/terrain25.md.
   Run: node tools/bake/props25-models.mjs (once), then
        node tools/bake/scenery.mjs props25 [only=column,spire,tree,vent,litter,bones] [k=0,3] [ss=2] prev=/tmp/t25/props out=<repo>/assets/painted/t25
   layers=s re-bakes only the ground shadows. k= renders only those shapes and writes the preview _props25-<sheet>.png, no sheets.
   Output per sheet: p25-<sheet>.webp / -n / -h / -s / (-g) + .json.
   How it works. Shapes are signed distance fields (basalt columns, glass shards, blocks, round-cone trees and bones, vents), assembled
   in JS as records in a data texture and ray-marched on WebGL2; scanned rock and bark relief (Poly Haven displacement, projected
   triplanar or around each limb) displaces the surface itself, so silhouettes and normals carry it and nothing smears down a face.
   The burnt branches in the litter are scanned meshes through gbuffer25. Both kinds are lit the same way: the shape is rendered as a depth map
   from 8 points on the sun's disc (soft shadows, sharp at contact) and from 40 sky directions (true sky visibility, also under
   branches and ledges, which a top height field can't resolve), then shaded with shade25's constants plus a glass reflection.
   1 scene unit = 1 world unit here. */
const P25 = { unit: 4, gl: null, pre: 'p25-', swap: [] };
const P25_HIVE = [['c = vec3(0.2, 0.172, 0.138)', 'c = vec3(0.40, 0.335, 0.235)'], ['mix(c, vec3(0.06, 0.052, 0.048), smoothstep(0.45, 0.68, fb(p * 0.33 + 5.0)) * 0.75)', 'mix(c, mix(vec3(0.13, 0.085, 0.045), vec3(0.075, 0.092, 0.024), smoothstep(0.35, 0.6, upg)), smoothstep(0.5, 0.7, fb(p * 0.33 + 5.0)) * 0.6)'],
  ['vec3(0.105, 0.098, 0.096), lowD * 0.45', 'vec3(0.135, 0.072, 0.044), lowD * 0.6'], ['* 0.3 * uMat.x; } // bone', '* 0.05 * uMat.x; } // bone']]; // pale, mossy bones in red earth (set=hive writes hv-*)
const rad = d => d * Math.PI / 180, norm3 = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/* ============ shader ============ */
const P25_VS = `#version 300 es
in vec2 aP; out vec2 vP; void main() { vP = aP; gl_Position = vec4(aP, 0.0, 1.0); }`;
const P25_FS = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
in vec2 vP;
uniform sampler2D uD, uRock, uGrain, uBark, uCind;
uniform vec3 uC, uR, uV, uW, uLo, uHi; uniform vec2 uHalf; uniform int uDepth; uniform float uSeed;
uniform int nCol, nFal, nRock, nCone, nShard, nVent, nHole;   // element counts
uniform int bCol, bFal, bRock, bCone, bShard, bVent, bHole;   // first texel of each block
uniform vec4 uLean; uniform vec4 uMat;                        // uMat: ash amount, rust, ember, mode
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1; layout(location = 2) out vec4 o2; layout(location = 3) out vec4 o3;
vec4 D(int i) { return texelFetch(uD, ivec2(i & 255, i >> 8), 0); }
uint hu(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v.x ^ v.z; }
float h3(vec3 p) { return float(hu(uvec3(ivec3(p) + 4096)) >> 8u) / 16777216.0; }
vec3 h33(vec3 p) { uvec3 v = uvec3(ivec3(p) + 4096); v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v >> 8u) / 16777216.0; }
float hs(float a, float b) { return h3(vec3(floor(a * 977.0), floor(b * 31.0), 7.0)); }
float vn(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float fb(vec3 p) { return (vn(p) * 4.0 + vn(p * 2.03 + 7.1) * 2.0 + vn(p * 4.1 + 3.3)) / 7.0; }
vec3 cel(vec3 p) { vec3 i = floor(p), f = p - i; float a = 9.0, b = 9.0, id = 0.0; for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec3 g = vec3(x, y, z), h = h33(i + g), r = g + h - f; float d = dot(r, r); if (d < a) { b = a; a = d; id = h.x; } else if (d < b) b = d; } return vec3(sqrt(a), sqrt(b), id); }
float smax(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return max(a, b) + h * h * k * 0.25; }
float smin(float a, float b, float k) { return -smax(-a, -b, k); }
vec2 tri(sampler2D s, vec3 p, vec3 n, float k) { vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; return texture(s, p.yz * k).rg * w.x + texture(s, p.xz * k + 0.37).rg * w.y + texture(s, p.xy * k + 0.71).rg * w.z; }
vec2 triL(sampler2D s, vec3 p, vec3 n, float k) { vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; return textureLod(s, p.yz * k, 1.0).rg * w.x + textureLod(s, p.xz * k + 0.37, 1.0).rg * w.y + textureLod(s, p.xy * k + 0.71, 1.0).rg * w.z; }
int gK, gI; float gL; vec2 gUV; vec3 gNg;   // nearest element: kind, index, height along it, limb coordinates, coarse normal
/* a basalt column: polygon planes, drums with offsets and joints, a broken tilted top */
float column(vec3 p, int i) {
  vec4 a = D(bCol + i * 11), b = D(bCol + i * 11 + 1), c = D(bCol + i * 11 + 2); float s = b.z;
  vec3 q = p; q.xy -= a.xy + c.xy * p.z;
  float far = length(q.xy) - b.w; if (far > 6.0) return max(far, p.z - a.z - 6.0);
  float L = 11.0 + 9.0 * hs(s, 1.0), t = (p.z + 40.0 * s) / L, k = floor(t), f = t - k; vec3 j = h33(vec3(k, float(i), 3.0)) - 0.5; q.xy -= j.xy * 1.1;
  float d = -1e3; int np = int(a.w); for (int m = 0; m < np; m++) { vec4 e = D(bCol + i * 11 + 3 + m); d = smax(d, dot(q.xy, e.xy) - e.z, 0.9); }
  float e = min(f, 1.0 - f) * L; if (j.z > -0.2) d += 0.55 * (1.0 - smoothstep(0.0, 0.75, e));
  float top = p.z - a.z - dot(q.xy, b.xy); top += (fb(p * 0.13 + s * 50.0) - 0.5) * 7.0;
  return smax(d, top * 0.9, 1.1);
}
float fallen(vec3 p, int i) { // a broken drum lying about: hexagonal prism along an axis
  vec4 a = D(bFal + i * 3), b = D(bFal + i * 3 + 1), c = D(bFal + i * 3 + 2); vec3 q = p - a.xyz; float far = length(q) - length(vec2(a.w, b.w)) - 1.0; if (far > 5.0) return far;
  vec3 ax = b.xyz, u = c.xyz, v = cross(ax, u); float x = dot(q, u), y = dot(q, v), z = dot(q, ax), d = -1e3;
  for (int m = 0; m < 6; m++) { float t = 1.0472 * float(m) + (hs(c.w, float(m)) - 0.5) * 0.35; d = smax(d, x * cos(t) + y * sin(t) - a.w * (0.8 + 0.16 * hs(c.w, float(m) + 9.0)), 0.8); }
  float e = abs(z) - b.w + x * (hs(c.w, 3.0) - 0.5) * 0.7 + (fb(p * 0.2 + c.w * 40.0) - 0.5) * 5.0; return smax(d, e, 1.0) * 0.95;
}
float rock(vec3 p, vec4 a, vec4 b) { // a block: ball cut by random planes. b: seed, squash, roughness, kind
  vec3 q = (p - a.xyz) / a.w; q.z /= b.y; float r = length(q); if (r > 1.6) return (r - 1.0) * a.w * min(1.0, b.y);
  float d = r - 1.0; for (int m = 0; m < 9; m++) { vec3 n = normalize(h33(vec3(m, floor(b.x * 991.0), 5.0)) - 0.5); d = smax(d, dot(q, n) - 0.52 - 0.22 * h3(vec3(m, floor(b.x * 991.0), 9.0)), 0.07); }
  return d * a.w * min(1.0, b.y); }
/* a glass shard: tapering polygon around a leaning axis with an oblique broken tip */
float shard(vec3 p, int i) {
  vec4 a = D(bShard + i * 3), b = D(bShard + i * 3 + 1), c = D(bShard + i * 3 + 2); // a: base xyz, radius; b: axis, length; c: seed, taper power, sides, twist
  vec3 q = p - a.xyz; float z = dot(q, b.xyz); vec3 u = normalize(cross(b.xyz, vec3(0.13, 1.0, 0.05))), v = cross(b.xyz, u); float t = clamp(z / b.w, -0.3, 1.2);
  float w = a.w * (t < 0.0 ? 1.0 - t * 0.35 : pow(max(0.0, 1.0 - t * 0.93), c.y)); vec2 e = vec2(dot(q, u), dot(q, v)); float far = length(e) - a.w * 1.5; if (far > 8.0) return far;
  float d = -1e3, tt = clamp(z / b.w, -0.3, 1.2); int ns = int(c.z);
  for (int m = 0; m < ns; m++) { float ph = 6.28318 * (float(m) + 0.6 * hs(c.x, float(m))) / float(ns) + c.w * 0.5, o = 0.74 + 0.3 * hs(c.x, float(m) + 20.0), sl = c.y * (0.8 + 0.3 * hs(c.x, float(m) + 40.0)), br = 0.3 + 0.45 * hs(c.x, float(m) + 60.0);
    float lim = a.w * (o + 0.12 - tt * sl * 0.62 - max(0.0, tt - br) * sl * 0.4); d = max(d, dot(e, vec2(cos(ph), sin(ph))) - lim); }   // two slopes per side: the break makes the facets
  for (int m = 0; m < 5; m++) { float ph = 6.28318 * hs(c.x, float(m) + 80.0), at = (0.12 + 0.17 * float(m)) * b.w, r0 = a.w * (0.84 - 0.6 * at / b.w); vec3 fn = normalize(vec3(cos(ph), sin(ph), a.w / b.w * (0.15 + 1.1 * hs(c.x, float(m) + 90.0)))); d = max(d, dot(vec3(e, z - at), fn) - r0); }
  d = max(d, dot(q - b.xyz * b.w * (0.84 + 0.1 * hs(c.x, 77.0)), normalize(b.xyz + (h33(vec3(i, floor(c.x * 911.0), 2.0)) - 0.5) * 1.5))); d = max(d, z - b.w);
  return d * 0.85; }
uniform vec4 uTop; uniform vec2 uEmb; // broken trunk: xy, height, radius (0 = none)
float limb(vec3 p, int i, out float h) { vec4 a = D(bCone + i * 2), b = D(bCone + i * 2 + 1); vec3 pa = p - a.xyz, ba = b.xyz - a.xyz; h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); float w = abs(b.w); return length(pa - ba * h) - mix(a.w, w, h); }
float ventH(vec3 p, int i, out vec3 info) { // height of a cinder cone; info: r / throat radius, depth below the rim (0..1), angle
  vec4 a = D(bVent + i * 2), b = D(bVent + i * 2 + 1); vec2 q = p.xy - a.xy; float r = length(q); vec2 dn = q / max(r, 0.01);
  float an = vn(vec3(dn * 2.2 + 5.0, b.w * 30.0)), gul = vn(vec3(dn * 5.5, r * 0.05 + b.w * 9.0)), Rt = b.x * (0.82 + 0.4 * an), Ro = a.z * (0.8 + 0.45 * vn(vec3(dn * 1.4, b.w * 17.0)));
  float rim = a.w * (0.72 + 0.5 * vn(vec3(dn * 1.8 + 9.0, b.w * 11.0))); if (dot(dn, vec2(cos(b.z), sin(b.z))) > 0.55) rim *= 1.0 - 0.45 * smoothstep(0.55, 0.95, dot(dn, vec2(cos(b.z), sin(b.z)))); // breached side
  float t = clamp((r - Rt) / (Ro - Rt), 0.0, 1.0), H = rim * pow(1.0 - t, 1.55) - 2.2 * t - (gul - 0.5) * 5.0 * t * (1.0 - t) * 3.0; info = vec3(r / Rt, 0.0, an);
  if (r < Rt) { float dd = (Rt - r) * 2.6; H = max(rim - dd * (0.7 + 0.5 * an), a.w * 0.18); info.y = clamp(1.0 - H / rim, 0.0, 1.0); }
  if (r > Ro) H = -2.2 - (r - Ro) * 0.5; return H; }
float map(vec3 p) {
  float d = 1e5, k; gK = 0; gI = 0; gL = 0.0;
  for (int i = 0; i < nCol; i++) { k = column(p, i); if (k < d) { d = k; gK = 1; gI = i; } }
  for (int i = 0; i < nFal; i++) { k = fallen(p, i); if (k < d) { d = k; gK = 2; gI = i; } }
  for (int i = 0; i < nShard; i++) { k = shard(p, i); if (k < d) { d = k; gK = 5; gI = i; } }
  if (nCone > 0) { float dc = 1e5, h; for (int i = 0; i < nCone; i++) { k = limb(p, i, h); float mk = D(bCone + i * 2).w * 0.35; if (k < dc) { gI = i; gL = h; } dc = smin(dc, k, uMat.w > 0.5 ? (mk < 0.62 ? 0.12 : min(mk, 1.2)) : max(0.3, min(mk, 3.0))); } if (uTop.w > 0.0) { vec2 tq = p.xy - uTop.xy; float tr = length(tq) / uTop.w; if (tr < 2.2) { float j = vn(vec3(tq * 3.2 / uTop.w, uSeed)) * 0.65 + vn(vec3(tq * 7.0 / uTop.w, uSeed + 5.0)) * 0.35, cut = (p.z - uTop.z - uTop.w * (pow(j, 2.0) * 4.6 - 1.6 + 0.5 * tq.x / uTop.w)) * 0.3; dc = max(dc, mix(cut, -9.0, smoothstep(1.7, 2.2, tr))); } } if (dc < d) { d = dc; gK = uMat.w > 0.5 ? 9 : 4; } }
  for (int i = 0; i < nVent; i++) { vec3 f; k = (p.z - ventH(p, i, f)) * 0.5; if (k < d) { d = k; gK = 6; gI = i; } }
  for (int i = 0; i < nHole; i++) { vec4 a = D(bHole + i * 2), b = D(bHole + i * 2 + 1); vec3 q = (p - a.xyz) / b.xyz; float hd = (length(q) - 1.0) * min(b.x, min(b.y, b.z)) + (vn(p * 0.4) - 0.5) * 2.0; if (d < 3.0) { float dd = smax(d, -hd, 0.8); if (dd > d + 0.3 && nCone == 0) gK = 7; d = dd; } }
  for (int i = 0; i < nRock; i++) { vec4 a = D(bRock + i * 2), b = D(bRock + i * 2 + 1); k = rock(p, a, b); if (k < d) { d = k; gK = int(b.w); gI = 500 + i; } }
  return d; }
vec3 limbUV(vec3 p, int i, float h) { vec4 a = D(bCone + i * 2), b = D(bCone + i * 2 + 1), c = D(bCone + 2 * nCone + i); vec3 ax = normalize(b.xyz - a.xyz), u = normalize(cross(ax, abs(ax.z) > 0.8 ? vec3(1, 0, 0) : vec3(0, 0, 1))), v = cross(ax, u), q = p - a.xyz; float r = mix(a.w, abs(b.w), h); float an = atan(dot(q, v), dot(q, u)); return vec3(an / 6.28318 * max(1.0, floor(r * 0.13 + 0.5)), (c.x + dot(q, ax)) * 0.021 + float(i) * 0.137 * step(0.5, c.y), r); }
/* the full surface: coarse field + scanned relief */
float mapD(vec3 p, vec3 n) {
  float d = map(p); if (d > 3.0) return d - 1.6; int K = gK;
  if (K == 4) { vec3 q = limbUV(p, gI, gL); float am = min(q.z * 0.2, 1.9); float rel = textureLod(uBark, q.xy, 1.0).g; d -= (rel - 0.55) * am + (fb(p * 0.17) - 0.5) * am * 1.6; return d; }
  if (K == 9) { vec3 c = cel(p * 0.42 + uSeed), c2 = cel(p * 1.3 + 7.0); float cr = smoothstep(0.09, 0.0, c.y - c.x) * smoothstep(0.42, 0.6, fb(p * 0.12 + uSeed)); d -= (fb(p * 0.5) - 0.5) * 0.55 + (fb(p * 1.7) - 0.5) * 0.22; d += cr * 0.45 + smoothstep(0.3, 0.12, c2.x) * 0.2 * smoothstep(0.45, 0.6, fb(p * 0.3 + 3.0)); return d * 0.85; }                                           // bone
  if (K == 5 || K == 8) { float A = K == 5 ? min(1.0, D(bShard + gI * 3).w / 13.0) : 0.15; vec3 c = cel(p * 0.062 / max(A, 0.35) + uSeed), c2 = cel(p * vec3(0.2, 0.2, 0.13) / max(A, 0.4) + uSeed + 4.0); d += max(0.0, 0.5 - c.x * c.x) * 2.3 * A * smoothstep(0.45, 0.6, c.z) + max(0.0, 0.5 - c2.x * c2.x) * 0.55 * A * smoothstep(0.45, 0.6, vn(p * 0.07 + 3.0)) + sin(c.x * 26.0) * 0.02 * A * smoothstep(0.5, 0.65, vn(p * 0.05 + 11.0)); d -= (triL(uGrain, p, n, 0.02).g - 0.5) * 0.18 * A; return d * 0.8; }  // conchoidal scoops: hollow in the middle, sharp ridges where two meet
  if (K == 6) { vec3 c = cel(p * 0.24), c2 = cel(p * 0.62 + 3.0); d -= (0.62 - c.x) * 2.3 + (0.6 - c2.x) * 0.8 + (triL(uCind, p, n, 0.03).g - 0.5) * 0.9; return d * 0.8; }                          // welded spatter
  if (K == 3) { vec3 c = cel(p * 0.75); d += smoothstep(0.42, 0.1, c.x) * 0.9; d -= (triL(uCind, p, n, 0.045).g - 0.5) * 1.1; return d * 0.8; }                                                       // cinder with gas holes
  float a = triL(uRock, p, n, 0.0185).g - 0.5, b = triL(uGrain, p, n, 0.041).g - 0.5; d -= a * 1.7 + b * 0.5 + (fb(p * 0.45) - 0.5) * 0.5; return d; }
vec3 coarseN(vec3 p, float e) { vec2 k = vec2(1, -1); return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) + k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e)); }
vec3 fineN(vec3 p, vec3 n, float e) { vec2 k = vec2(1, -1); return normalize(k.xyy * mapD(p + k.xyy * e, n) + k.yyx * mapD(p + k.yyx * e, n) + k.yxy * mapD(p + k.yxy * e, n) + k.xxx * mapD(p + k.xxx * e, n)); }
void main() {
  o0 = o1 = o2 = o3 = vec4(0.0);
  vec3 ro = uC + uR * vP.x * uHalf.x + uV * vP.y * uHalf.y, rd = -uW; ro += uW * 600.0;
  vec3 ta = (uLo - ro) / (rd + vec3(1e-7)), tb = (uHi - ro) / (rd + vec3(1e-7)), t0 = min(ta, tb), t1 = max(ta, tb); float t = max(t0.x, max(t0.y, t0.z)), te = min(t1.x, min(t1.y, t1.z)); if (t > te) discard;
  float d = 0.0; bool hit = false; vec3 n = uW, p = ro; float eps = uDepth > 0 ? 0.25 : 0.05;
  for (int i = 0; i < 220; i++) { p = ro + rd * t; d = uDepth > 0 ? map(p) : mapD(p, n); if (uDepth == 0 && d < 1.6 && ((i & 3) == 0 || d < eps)) { n = coarseN(p, 0.6); d = mapD(p, n); } if (d < eps) { hit = true; break; } t += max(d * 0.72, eps * 0.6); if (t > te) break; }
  if (!hit) { discard; }
  if (uDepth > 0) { if (p.z < -1.0) discard; o2 = vec4(p, 1.0); return; }
  if (p.z < 0.0) discard;
  vec3 ng = coarseN(p, 0.5); d = mapD(p, ng); int K = gK, I = gI; float L = gL; vec3 N = fineN(p, ng, 0.16);
  if (dot(N, uW) < 0.0) N = normalize(N - uW * dot(N, uW) * 1.05);
  float cav = clamp(mapD(p + N * 0.9, ng) / 0.9, 0.0, 1.0), cav2 = clamp(mapD(p + N * 3.0, ng) / 3.0, 0.0, 1.0), edge = clamp(1.0 + mapD(p - N * 1.1, ng) / 1.1, 0.0, 1.0); map(p); // restore ids
  float el = h3(vec3(I, floor(uSeed * 13.0), K)), n1 = fb(p * 0.045 + uSeed), n2 = fb(p * 0.16 + uSeed + 9.0), n3 = fb(p * 0.6 + uSeed); vec3 c; float r = 0.8; vec3 em = vec3(0.0);
  float up = N.z, upg = ng.z, ash = 0.0; vec3 ashC = vec3(0.2, 0.192, 0.184) * (0.72 + 0.56 * n3);
  if (K == 1 || K == 2 || K == 7 || K == 10) { // basalt
    vec2 s = tri(uRock, p, ng, 0.0185), g = tri(uGrain, p, ng, 0.041); float v = pow(s.r * 2.0, 0.8) * pow(g.r * 2.0, 0.7);
    c = mix(vec3(0.066, 0.067, 0.073), vec3(0.104, 0.099, 0.096), n1) * v * (0.78 + 0.44 * el); c *= 0.72 + 0.5 * n2;
    float ru = smoothstep(0.52, 0.72, fb(p * vec3(0.09, 0.09, 0.035) + uSeed * 3.0)) * uMat.y; c = mix(c, vec3(0.17, 0.085, 0.045) * v, ru * 0.62);
    c = mix(c, c * 1.75 + 0.012, smoothstep(0.35, 0.95, edge) * (0.35 + 0.65 * n3)); r = 0.72 - 0.16 * n2; 
    ash = smoothstep(0.62, 0.95, upg + (n2 - 0.5) * 0.9 + (up - upg) * 0.9 - 0.25 * edge) * uMat.x * (0.35 + 0.65 * smoothstep(0.35, 0.6, n1 * 0.5 + el * 0.5)); ash = max(ash, 0.55 * uMat.x * smoothstep(0.35, 0.0, up) * 0.0 + smoothstep(0.55, 0.2, cav2) * smoothstep(0.1, 0.5, up) * 0.6);
  } else if (K == 5 || K == 8) { // obsidian: black glass with grey flow bands and a frosted, chipped rind
    float bd = fb(vec3(dot(p, normalize(vec3(0.3, 0.2, 1.0))) * 0.22 + n1 * 5.0, n2 * 2.0, uSeed)), rind = smoothstep(0.64, 0.76, fb(p * 0.07 + uSeed * 5.0) + 0.14 * smoothstep(0.5, 0.0, p.z / 40.0));
    c = mix(vec3(0.046, 0.048, 0.056), vec3(0.07, 0.07, 0.078), smoothstep(0.4, 0.65, bd)); r = 0.13 + 0.07 * n3; vec2 s = tri(uRock, p, ng, 0.0185); vec3 rc = vec3(0.115, 0.107, 0.103) * pow(s.r * 2.0, 0.9); c = mix(c, rc, rind); r = mix(r, 0.7, rind);
    c = mix(c, vec3(0.2, 0.2, 0.215), smoothstep(0.45, 1.0, edge) * 0.55); ash = smoothstep(0.72, 0.95, upg + (n2 - 0.5) * 0.6) * uMat.x * 0.7;
    float ru = smoothstep(0.56, 0.75, fb(p * 0.06 + 31.0)) * uMat.y; c = mix(c, vec3(0.13, 0.06, 0.035), ru * 0.5);
  } else if (K == 4) { // charred wood
    vec3 q = limbUV(p, I, L); vec2 s = texture(uBark, q.xy).rg; float cr = smoothstep(0.5, 0.18, s.g), aw = h3(vec3(floor(p / 5.0)));
    c = vec3(0.052, 0.049, 0.05) * pow(s.r * 2.0, 0.8) * (0.7 + 0.7 * n2); c = mix(c, vec3(0.15, 0.142, 0.138), smoothstep(0.55, 0.85, s.g) * 0.55 * (0.4 + n1)); // grey burnt scales on black
    c = mix(c, vec3(0.15, 0.1, 0.066) * s.r * 2.0, smoothstep(0.6, 0.72, n1) * 0.5); c *= 1.0 - 0.5 * cr; r = 0.55 + 0.3 * n3; // some brown wood left
    ash = smoothstep(0.55, 0.95, upg + (n2 - 0.5) * 0.7 + (s.g - 0.5) * 0.4) * uMat.x * 0.75;
    float hot = uMat.z * smoothstep(0.55, 0.72, fb(p * 0.06 + uSeed * 7.0) + 0.07 * smoothstep(60.0, 0.0, p.z) + (n3 - 0.5) * 0.2); float glow = hot * smoothstep(uEmb.x, uEmb.y, s.g + (n2 - 0.5) * 0.16); em = mix(vec3(0.6, 0.04, 0.0), vec3(2.6, 0.72, 0.1), glow) * glow; ash *= 1.0 - hot * 0.7;
  } else if (K == 6) { vec3 f; float H = ventH(p, I, f); vec2 s = tri(uCind, p, ng, 0.03);
    c = mix(vec3(0.085, 0.078, 0.078), vec3(0.15, 0.095, 0.07), smoothstep(0.35, 0.7, n1)) * pow(s.r * 2.0, 0.8) * (0.75 + 0.5 * n2); r = 0.75;
    float su = smoothstep(0.5, 0.72, fb(p * 0.11 + uSeed * 2.0) + 0.2 * smoothstep(2.4, 1.0, f.x) - 0.12 * smoothstep(1.6, 2.8, f.x)); c = mix(c, vec3(0.3, 0.245, 0.085) * (0.5 + 0.8 * n3), su * 0.6);
    float wh = smoothstep(0.6, 0.72, fb(p * 0.15 + 77.0)) * smoothstep(3.0, 1.0, f.x); c = mix(c, vec3(0.36, 0.33, 0.29), wh * 0.6);
    ash = smoothstep(0.72, 0.95, upg + (n2 - 0.5) * 0.5) * uMat.x * smoothstep(1.2, 2.0, f.x) * 0.8;
    float in_ = f.x < 1.0 ? f.y : 0.0, hot = smoothstep(0.12, 0.72, in_ + (n2 - 0.5) * 0.25); vec3 pl = cel(p * vec3(0.3, 0.3, 0.2) + uSeed * 2.0); float crust = smoothstep(0.05, 0.3, pl.y - pl.x) * (1.0 - 0.3 * smoothstep(0.7, 1.0, hot)) * (0.75 + 0.25 * n3); em = mix(vec3(2.5, 0.66, 0.08), vec3(0.4, 0.028, 0.004), crust) * hot * (0.5 + 0.6 * hot);
    vec3 e2 = cel(p * 0.13 + uSeed); float ck = smoothstep(0.075, 0.0, e2.y - e2.x) * smoothstep(0.5, 0.62, fb(p * 0.05 + uSeed * 11.0)) * smoothstep(3.2, 1.2, f.x); em += vec3(2.2, 0.42, 0.05) * ck; ash *= 1.0 - ck; c *= 1.0 - 0.6 * hot;
    em += c * vec3(2.2, 0.55, 0.1) * smoothstep(1.7, 0.9, f.x) * max(0.0, 0.25 + dot(N.xy, normalize(-(p.xy - D(bVent + I * 2).xy)))) * 0.6;
  } else if (K == 3) { vec2 s = tri(uCind, p, ng, 0.045); c = mix(vec3(0.09, 0.08, 0.08), vec3(0.17, 0.09, 0.062), smoothstep(0.4, 0.62, n1 * 0.5 + el * 0.5)) * pow(s.r * 2.0, 0.8); r = 0.9; ash = smoothstep(0.7, 0.95, upg + (n2 - 0.5) * 0.4) * uMat.x * 0.5; c *= 0.5 + 0.5 * cav;
  } else { c = vec3(0.2, 0.172, 0.138) * (0.5 + 0.75 * n2) * (0.75 + 0.5 * triL(uGrain, p, ng, 0.05).r); c = mix(c, vec3(0.06, 0.052, 0.048), smoothstep(0.45, 0.68, fb(p * 0.33 + 5.0)) * 0.75); r = 0.6; c *= 0.55 + 0.45 * cav; c *= mix(0.5, 1.4, smoothstep(0.25, 0.95, cav2)); c = mix(c, c * vec3(1.22, 0.9, 0.62), smoothstep(0.45, 0.7, n1) * 0.6); ash = smoothstep(0.8, 1.0, upg) * 0.3 * uMat.x; } // bone
  float lowD = smoothstep(9.0, 0.0, p.z + (n2 - 0.5) * 10.0); c = mix(c, vec3(0.105, 0.098, 0.096), lowD * 0.45 * (K == 9 ? 0.4 : 1.0)); // dust thrown up at the foot
  ash = clamp(ash, 0.0, 1.0) * smoothstep(0.15, 0.5, n3 + 0.25 * upg + 0.1); c = mix(c, ashC, ash * 0.85); r = mix(r, 0.95, ash);
  o0 = vec4(c, r); o1 = vec4(N, (0.45 + 0.55 * cav) * (0.6 + 0.4 * cav2)); o2 = vec4(p, float(K)); o3 = vec4(em, 1.0);
}`;
function p25Init() {
  if (P25.prog) return SL.gl; const gl = slGL(SL.size || 64), sh = (ty, src) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, P25_VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, P25.swap.reduce((t, [a, b]) => t.replace(a, () => b), P25_FS))); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  P25.prog = p; P25.u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); P25.u[a.name] = gl.getUniformLocation(p, a.name); }
  P25.vao = gl.createVertexArray(); gl.bindVertexArray(P25.vao); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'aP'); gl.vertexAttribPointer(gl.getAttribLocation(p, 'aP'), 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
  P25.data = gl.createTexture(); return gl;
}
async function p25Tex(id) { // R: diffuse luminance relative to its surroundings (0.5 = average), G: displacement stretched to 0..1
  const gl = p25Init(), im = async s => { const b = await createImageBitmap(await (await fetch(`/src/${id}/${id}_${s}.jpg`)).blob()), c = canvas(b.width, b.height), g = c.getContext('2d'); g.drawImage(b, 0, 0); return g.getImageData(0, 0, b.width, b.height); };
  const A = await im('diff'), B = await im('disp'), n = A.width, L = new Float32Array(n * n), out = new Uint8Array(n * n * 4); let m = 0; for (let i = 0; i < n * n; i++) { L[i] = 0.3 * s2lin(A.data[i * 4] / 255) + 0.6 * s2lin(A.data[i * 4 + 1] / 255) + 0.1 * s2lin(A.data[i * 4 + 2] / 255); m += L[i]; } m /= n * n;
  const bl = boxBlur(L, n, n, n / 10, 2), hist = new Uint32Array(256); for (let i = 0; i < n * n; i++) hist[B.data[i * 4]]++; let lo = 0, hi = 255, s = 0; while ((s += hist[lo]) < n * n * 0.01) lo++; s = 0; while ((s += hist[hi]) < n * n * 0.01) hi--;
  for (let i = 0; i < n * n; i++) { out[i * 4] = 255 * clamp(0.5 * L[i] / (bl[i] * 0.7 + m * 0.3), 0, 1); out[i * 4 + 1] = 255 * clamp((B.data[i * 4] - lo) / (hi - lo || 1), 0, 1); out[i * 4 + 3] = 255; }
  const q = f => { let k = 0, s = 0; const h = new Uint32Array(256); for (let i = 0; i < n * n; i++) h[out[i * 4 + 1]]++; while ((s += h[k]) < n * n * f) k++; return k / 255; }; if (id.startsWith('bark')) P25.emb = [q(0.16), q(0.025)]; // embers sit in the deepest 8-30% of the bark
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, out); gl.generateMipmap(gl.TEXTURE_2D);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t;
}

/* ============ the two kinds of shape ============
   sdf shape:  { cols, fals, rocks, cones, shards, vents, holes, mat: [ash, rust, ember, 0], seed, box: [lo, hi] }
   mesh shape: { draws, mat, seed, box } */
function p25Load(S) { // pack a shape's records into the data texture
  const gl = p25Init(), rec = [], u = P25.u, block = (list, name) => { const b = rec.length; gl.uniform1i(u['b' + name], b); gl.uniform1i(u['n' + name], list ? list.length : 0); return b; };
  gl.useProgram(P25.prog);
  block(S.cols, 'Col'); for (const c of S.cols || []) { rec.push([c.x, c.y, c.h, c.pl.length], [c.tx, c.ty, c.s, c.R], [c.lx, c.ly, 0, 0]); for (let k = 0; k < 8; k++) rec.push(c.pl[k] || [0, 0, 0, 0]); }
  block(S.fals, 'Fal'); for (const f of S.fals || []) { const u1 = norm3(cross3(f.ax, Math.abs(f.ax[2]) > 0.8 ? [1, 0, 0] : [0, 0, 1])); rec.push([f.x, f.y, f.z, f.r], [...f.ax, f.l], [...u1, f.s]); }
  block(S.rocks, 'Rock'); for (const r of S.rocks || []) rec.push([r.x, r.y, r.z, r.r], [r.s, r.q || 1, 0, r.k || 10]);
  block(S.cones, 'Cone'); for (const c of S.cones || []) rec.push([...c.a, c.ra], [...c.b, c.rb]); for (const c of S.cones || []) rec.push([c.at || 0, 0, 0, 0]);
  block(S.shards, 'Shard'); for (const s of S.shards || []) rec.push([s.x, s.y, s.z || -4, s.r], [...norm3(s.ax), s.l], [s.s, s.tp || 0.9, s.n || 6, s.tw || 0]);
  block(S.vents, 'Vent'); for (const v of S.vents || []) rec.push([v.x, v.y, v.R, v.h], [v.rt, 0, v.br ?? 1.6, v.s]);
  block(S.holes, 'Hole'); for (const h of S.holes || []) rec.push([...h.c, 0], [...h.r, 0]);
  const rows = Math.ceil(Math.max(1, rec.length) / 256), a = new Float32Array(256 * rows * 4); rec.forEach((r, i) => a.set(r, i * 4));
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, P25.data); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 256, rows, 0, gl.RGBA, gl.FLOAT, a); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
  gl.uniform1f(u.uSeed, S.seed || 0); gl.uniform2f(u.uEmb, ...P25.emb); gl.uniform4f(u.uTop, ...(S.brk || [0, 0, 0, 0])); gl.uniform4f(u.uMat, ...(S.mat || [1, 1, 0, 0])); gl.uniform3f(u.uLo, ...S.box[0]); gl.uniform3f(u.uHi, ...S.box[1]);
}
function p25Draw(size, C, R, V, W, half, depth) { // orthographic view of the loaded sdf along -W; image x = R, image y (down) = V
  const gl = t25Target(size), u = P25.u; gl.bindFramebuffer(gl.FRAMEBUFFER, T25GL.fbo); gl.viewport(0, 0, size, size); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.useProgram(P25.prog);
  [['uD', P25.data], ['uRock', P25.tx.rock], ['uGrain', P25.tx.grain], ['uBark', P25.tx.bark], ['uCind', P25.tx.cind]].forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[n], i); });
  gl.uniform3f(u.uC, ...C); gl.uniform3f(u.uR, ...R); gl.uniform3f(u.uV, ...V); gl.uniform3f(u.uW, ...W); gl.uniform2f(u.uHalf, half, half); gl.uniform1i(u.uDepth, depth ? 1 : 0); gl.bindVertexArray(P25.vao);
  const T = depth ? size : 128; gl.enable(gl.SCISSOR_TEST); for (let y = 0; y < size; y += T) for (let x = 0; x < size; x += T) { gl.scissor(x, y, T, T); gl.drawArrays(gl.TRIANGLES, 0, 3); if (!depth) gl.flush(); } gl.disable(gl.SCISSOR_TEST); gl.bindVertexArray(null); return gl;
}
const p25Read = (gl, k, n, size) => { const b = new Float32Array(n * 4); gl.readBuffer(gl.COLOR_ATTACHMENT0 + k); gl.readPixels(0, 0, size, size, gl.RGBA, gl.FLOAT, b); return b; };
/* the tilted colour view -> G */
function p25View(S, size, view) {
  if (S.draws) return p25Char(gbuffer25(size, Object.assign({ zr: 900 }, view), S.draws), S);
  const gl = p25Draw(size, [view.cx, view.cy * T25.S, -view.cy * T25.C], [1, 0, 0], [0, T25.S, -T25.C], [0, T25.C, T25.S], view.half), n = size * size, G = newG25(size, view); G.emi = new Float32Array(n * 3);
  const a = p25Read(gl, 0, n, size), b = p25Read(gl, 1, n, size), c = p25Read(gl, 2, n, size), d = p25Read(gl, 3, n, size);
  for (let i = 0; i < n; i++) { const q = i * 4, j = i * 3; if (!c[q + 3]) continue; for (let k = 0; k < 3; k++) { G.alb[j + k] = a[q + k]; G.nrm[j + k] = b[q + k]; G.emi[j + k] = d[q + k]; } G.rgh[i] = a[q + 3]; G.ao[i] = b[q + 3]; G.wx[i] = c[q]; G.wy[i] = c[q + 1]; G.wz[i] = c[q + 2]; G.id[i] = c[q + 3]; }
  return t25Fill(G) || G;
}
/* charred-wood grade for scanned meshes */
function p25Char(G, S) {
  const n = G.w * G.h; let s = 0, c = 0; for (let i = 0; i < n; i++) if (G.id[i]) { s += lum(G.alb, i * 3); c++; } s /= c || 1; const [ashK, , emb] = S.mat || [1, 0, 0], sd = S.seed || 0; if (emb) G.emi = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { if (!G.id[i]) continue; const j = i * 3, x = G.wx[i], y = G.wy[i], z = G.wz[i], dl = clamp(lum(G.alb, j) / s, 0.1, 3), n1 = fb2(x * 0.05 + sd, y * 0.05 + z * 0.05, 3, 11), n2 = fb2(x * 0.2 + z * 0.13, y * 0.2 - z * 0.17 + sd, 3, 23), up = G.nrm[j + 2];
    let k = 0.05 * Math.pow(dl, 0.9) * (0.65 + 0.8 * n2), r = k * 1.03, g = k * 0.98, b = k; const br = smooth(0.52, 0.68, n1) * 0.55; r = mix(r, 0.14 * dl, br); g = mix(g, 0.098 * dl, br); b = mix(b, 0.068 * dl, br);
    const gr = smooth(1.3, 2.4, dl) * 0.35; r = mix(r, 0.17, gr); g = mix(g, 0.163, gr); b = mix(b, 0.158, gr);
    let ash = smooth(0.5, 0.9, up + (n2 - 0.5) * 0.9) * ashK * 0.4; const lo = smooth(8, 0, z + (n2 - 0.5) * 8) * 0.45; r = mix(r, 0.105, lo); g = mix(g, 0.098, lo); b = mix(b, 0.096, lo);
    if (emb) { const hot = emb * smooth(0.5, 0.64, fb2(x * 0.07 + sd * 3, y * 0.07 + z * 0.09, 3, 41)), gl = hot * smooth(0.6, 0.25, dl) * (0.4 + n2); G.emi[j] = 2.8 * gl + 0.2 * hot * smooth(1, 0.5, dl); G.emi[j + 1] = 0.68 * gl * gl * 1.4 + 0.02 * hot; G.emi[j + 2] = 0.1 * gl * gl; ash *= 1 - hot; }
    r = mix(r, 0.23, ash); g = mix(g, 0.222, ash); b = mix(b, 0.213, ash); G.alb[j] = r; G.alb[j + 1] = g; G.alb[j + 2] = b; G.rgh[i] = 0.6 + 0.35 * ash; }
  return G;
}

/* ============ visibility from directions ============ */
function p25Dirs() { // sun disc (8) and a cosine-free spread over the sky (40)
  const L = SUN25, a = norm3(cross3(L, [0, 0, 1])), b = cross3(L, a), sun = [], sky = []; for (let k = 0; k < 8; k++) { const r = 0.045 * Math.sqrt((k + 0.5) / 8), t = k * 2.39996; sun.push(norm3(L.map((v, c) => v + a[c] * Math.cos(t) * r + b[c] * Math.sin(t) * r))); }
  for (let k = 0; k < 40; k++) { const z = 0.06 + 0.93 * (k + 0.5) / 40, r = Math.sqrt(1 - z * z), t = k * 2.39996 + 0.4; sky.push([Math.cos(t) * r, Math.sin(t) * r, z]); } return { sun, sky };
}
function p25DirMap(S, dir, size) { // first surface met along each ray that comes from `dir`; depth is measured along dir
  const [lo, hi] = S.box, c = lo.map((v, k) => (v + hi[k]) / 2), half = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, R = norm3(Math.abs(dir[2]) > 0.95 ? cross3(dir, [0, 1, 0]) : cross3([0, 0, 1], dir)), V = cross3(R, dir).map(v => v), n = size * size, dep = new Float32Array(n).fill(-1e9); let gl;
  if (!S.draws) { gl = p25Draw(size, c, R, V, dir, half, true); }
  else { // turn the shape so `dir` points at the tilted camera, then lift it along that axis (keeps the image, avoids the ground clip)
    const cam = [0, T25.C, T25.S], cr = [1, 0, 0], cv = [0, T25.S, -T25.C], lift = 2000, m = new Float32Array(16), w2m = v => [v[0], v[2], v[1]]; // model frame: x, up, south
    const row = k => [0, 1, 2].map(q => cr[k] * R[q] + cv[k] * V[q] + cam[k] * dir[q]), M = [row(0), row(1), row(2)], tr = [0, 1, 2].map(k => cam[k] * lift - dot3(M[k], c)), P = [0, 2, 1];
    for (let r = 0; r < 3; r++) { for (let q = 0; q < 3; q++) m[q * 4 + r] = M[P[r]][P[q]]; m[12 + r] = tr[P[r]]; } m[15] = 1;
    const G = gbuffer25(size, { cx: 0, cy: 0, half, zr: 4000 }, S.draws.map(d => Object.assign({}, d, { M: M4.mul(m, d.M) })));
    for (let i = 0; i < n; i++) if (G.id[i]) dep[i] = G.wy[i] * cam[1] + G.wz[i] * cam[2] - lift; return { dir, R, V, c, half, size, dep }; }
  const b = p25Read(gl, 2, n, size); for (let i = 0; i < n; i++) if (b[i * 4 + 3]) dep[i] = (b[i * 4] - c[0]) * dir[0] + (b[i * 4 + 1] - c[1]) * dir[1] + (b[i * 4 + 2] - c[2]) * dir[2];
  return { dir, R, V, c, half, size, dep };
}
function p25Vis(M, x, y, z, bias) { // 0..1, bilinear compare
  const dx = x - M.c[0], dy = y - M.c[1], dz = z - M.c[2], s = M.size, u = ((dx * M.R[0] + dy * M.R[1] + dz * M.R[2]) / M.half + 1) * s / 2 - 0.5, v = ((dx * M.V[0] + dy * M.V[1] + dz * M.V[2]) / M.half + 1) * s / 2 - 0.5; if (u < 0 || v < 0 || u >= s - 1 || v >= s - 1) return 1;
  const t = dx * M.dir[0] + dy * M.dir[1] + dz * M.dir[2] + bias, i = (v | 0) * s + (u | 0), fx = u - (u | 0), fy = v - (v | 0), d = M.dep;
  return ((d[i] < t ? 1 : 0) * (1 - fx) + (d[i + 1] < t ? 1 : 0) * fx) * (1 - fy) + ((d[i + s] < t ? 1 : 0) * (1 - fx) + (d[i + s + 1] < t ? 1 : 0) * fx) * fy;
}
function p25Light(G, V) { // shade25's constants with the direction maps as visibility, plus a sky reflection for glass
  const n = G.w * G.h, rgb = G.rgb = new Float32Array(n * 3), L = SUN25, key = [1, 0.95, 0.86], sky = [0.62, 0.7, 0.86], bnc = [0.36, 0.33, 0.32], kd = 1.75, ka = 0.6, kb = 0.26, cam = [0, T25.C, T25.S], hv = norm3([L[0], L[1] + cam[1], L[2] + cam[2]]), ps = 2 * V.sun[0].half / V.sun[0].size, pa = 2 * V.sky[0].half / V.sky[0].size;
  for (let i = 0; i < n; i++) { if (!G.id[i]) continue; const j = i * 3, nx = G.nrm[j], ny = G.nrm[j + 1], nz = G.nrm[j + 2], X = G.wx[i] + nx * 0.8, Y = G.wy[i] + ny * 0.8, Z = G.wz[i] + nz * 0.8; let ndl = nx * L[0] + ny * L[1] + nz * L[2], sh = 0; if (ndl > 0) for (const m of V.sun) sh += p25Vis(m, X, Y, Z, ps * 1.1 + 0.5) / V.sun.length; else ndl = 0;
    let s = 0, w = 0; for (const m of V.sky) { const f = Math.max(0, 0.12 + 0.88 * (nx * m.dir[0] + ny * m.dir[1] + nz * m.dir[2])); if (!f) continue; w += f; s += f * p25Vis(m, X, Y, Z, pa * 1.2 + 0.6); } const oc = Math.pow(s / (w || 1), 1.15) * G.ao[i];
    const d = ndl * sh * kd, a = ka * oc * (0.42 + 0.58 * Math.max(0, nz)), fill = Math.max(0, -(nx * L[0] + ny * L[1]) * 0.8 + nz * 0.2) * 0.14 * oc, b = kb * (0.35 + 0.65 * oc) * Math.max(0, 1 - nz);
    const r = Math.max(0.09, G.rgh[i]), ndh = Math.max(0, nx * hv[0] + ny * hv[1] + nz * hv[2]), pw = 2 / (r * r * r * r) - 2, sp = Math.pow(ndh, Math.min(pw, 400)) * (Math.min(pw, 400) + 8) / 25 * 0.04 * sh * ndl * 2.2 * (0.4 + 0.6 * oc), nv = Math.max(0, ny * cam[1] + nz * cam[2]), gl = r < 0.5 ? Math.pow((0.5 - r) / 0.4, 1.2) : 0;
    let e0 = 0, e1 = 0; if (gl) { const rx = 2 * nv * nx, ry = 2 * nv * ny - cam[1], rz = 2 * nv * nz - cam[2], F = 0.1 + 0.9 * Math.pow(1 - nv, 4), up = smooth(-0.15, 0.25, rz), soft = smooth(0.35, 0.95, -rx * 0.75 + rz * 0.45 + ry * 0.2); e0 = gl * F * oc * up * (0.55 + 0.5 * (1 - rz)); e1 = gl * F * (0.35 + 0.65 * sh) * soft * 4.6; }
    for (let c = 0; c < 3; c++) rgb[j + c] = G.alb[j + c] * (key[c] * d + sky[c] * (a + fill) + bnc[c] * b) + sp * key[c] + sky[c] * e0 + key[c] * e1 + (G.emi ? G.emi[j + c] : 0); }
  return G;
}
function p25Shadow(V, cell, unit, ox, oy) { // straight-down ground layer: sun shadow and contact AO as black alpha, faded at the cell edge
  const [w, h] = cell, out = new Float32Array(w * h), sun = new Float32Array(w * h), edg = new Float32Array(w * h), ps = 2 * V.sun[0].half / V.sun[0].size;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const wx = (x + 0.5 - ox) / unit, wy = (y + 0.5 - oy) / unit; let s = 0, a = 0, ws = 0; for (const m of V.sun) s += p25Vis(m, wx, wy, 0, ps) / V.sun.length; for (const m of V.sky) { ws += m.dir[2]; a += m.dir[2] * p25Vis(m, wx, wy, 0, 1); } a /= ws;
    const ed = Math.min(1, Math.min(x, y, w - 1 - x, h - 1 - y) / 10); out[y * w + x] = a; sun[y * w + x] = s; edg[y * w + x] = ed; }
  const ao = boxBlur(out, w, h, 4, 2), near = boxBlur(out, w, h, 1, 1), sb = boxBlur(sun, w, h, 1, 1), b = ao.map((v, i) => { const a = mix(near[i], v, smooth(0.35, 0.75, v)); return (1 - (0.42 + 0.58 * sb[i]) * (0.42 + 0.58 * Math.pow(a, 1.3))) * edg[i]; }), // the open-ground AO is smoothed: 40 sky directions leave faint rays
    rgba = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) rgba[i * 4 + 3] = 255 * b[i]; return { rgba, w, h };
}
const p25Crop = (r, x, y, w, h) => { const o = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j++) { const sy = y + j; if (sy < 0 || sy >= r.h) continue; for (let i = 0; i < w; i++) { const sx = x + i; if (sx < 0 || sx >= r.w) continue; const a = (j * w + i) * 4, b = (sy * r.w + sx) * 4; o[a] = r.rgba[b]; o[a + 1] = r.rgba[b + 1]; o[a + 2] = r.rgba[b + 2]; o[a + 3] = r.rgba[b + 3]; } } return { rgba: o, w, h }; };

/* ============ shapes ============ */
const shell = (S, R, top, pad = 6) => { S.box = [[-R - pad, -R - pad, -3], [R + pad, R + pad, top + pad]]; S.r = S.r || R; S.top = top; return S; };
function debris(r, n, R0, R1, s0, s1, k = 10) { const o = []; for (let i = 0; i < n; i++) { const a = r() * TAU, d = mix(R0, R1, Math.pow(r(), 1.4)), s = mix(s0, s1, Math.pow(r(), 2.2)); o.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, z: s * (0.1 + 0.25 * r()), r: s, s: r(), q: 0.6 + 0.35 * r(), k }); } return o; }
const COLUMNS = [ // R footprint, sp column spacing, H tallest, prof(x, y in -1..1, d 0..1, r) -> height share, lean per unit height at the rim (fan) and overall
  { R: 46, sp: 17, H: 150, prof: (x, y, d) => 1 - 0.75 * d - 0.25 * y, fan: 0.05, lean: [0.03, 0] },
  { R: 66, sp: 19, H: 112, prof: (x, y, d) => (Math.abs(y + 0.15 * x) < 0.5 ? 0.95 - 0.38 * Math.abs(x - 0.35) : 0.36) - 0.3 * Math.max(0, y), fan: 0, lean: [-0.06, 0], cut: (x, y) => Math.abs(y + 0.15 * x) < 0.72 },
  { R: 62, sp: 21, H: 96, prof: (x, y, d, r) => r() < 0.17 ? 0.95 : 0.22 + 0.28 * r() * (1 - d) + 0.12 * (1 - y), fan: 0, lean: [0.02, -0.02] },
  { R: 50, sp: 17, H: 124, prof: (x, y, d) => 0.95 - 0.5 * d * d - 0.16 * y, fan: 0.24, lean: [0.1, -0.03] },
  { R: 34, sp: 15, H: 158, prof: (x, y, d) => 1 - 0.6 * d - 0.3 * Math.max(0, x), fan: -0.05, lean: [-0.05, 0] },
  { R: 68, sp: 20, H: 88, prof: (x, y, d) => 0.35 + 0.65 * smooth(0.35, 0.9, d) * (0.65 - 0.5 * y), fan: 0.03, lean: [0, 0], cut: (x, y, d) => d > 0.34 && !(y > 0.45 && Math.abs(x) < 0.4) }];
function makeColumn(k) {
  const c = COLUMNS[k], r = rng(900 + k * 37), pts = [], n = Math.ceil(c.R / c.sp) + 3, ro = r() * 1; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const x = (i + (j & 1) * 0.5) * c.sp + (r() - 0.5) * c.sp * 0.42, y = j * c.sp * 0.866 + (r() - 0.5) * c.sp * 0.42; pts.push([x * Math.cos(ro) - y * Math.sin(ro), x * Math.sin(ro) + y * Math.cos(ro)]); }
  const cols = []; let top = 0;
  for (const p of pts) { const d = Math.hypot(...p) / (c.R - c.sp * 0.45); if (d > 1 || (c.cut && !c.cut(p[0] / c.R, p[1] / c.R, d))) continue; if (d > 0.8 && r() < 0.25) continue;
    let poly = []; for (let a = 0; a < 24; a++) poly.push([Math.cos(a / 24 * TAU) * c.sp, Math.sin(a / 24 * TAU) * c.sp]); const pl = []; const nb = pts.filter(q => q !== p).map(q => [q[0] - p[0], q[1] - p[1]]).sort((a, b) => Math.hypot(...a) - Math.hypot(...b)).slice(0, 12);
    for (const q of nb) { const l = Math.hypot(...q), nx = q[0] / l, ny = q[1] / l, o = l / 2 - 0.25; const np = []; let cut = false; for (let a = 0; a < poly.length; a++) { const A = poly[a], B = poly[(a + 1) % poly.length], da = A[0] * nx + A[1] * ny - o, db = B[0] * nx + B[1] * ny - o; if (da <= 0) np.push(A); else cut = true; if (da * db < 0) { const t = da / (da - db); np.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } } if (cut) { poly = np; pl.push([nx, ny, o, 0]); } }
    const x = p[0] / c.R, y = p[1] / c.R, h = Math.max(5, c.H * clamp(c.prof(x, y, d, r) + (r() - 0.5) * 0.2, 0.05, 1)); top = Math.max(top, h); const t = 0.16 + 0.35 * r(), ta = r() * TAU;
    cols.push({ x: p[0], y: p[1], h, pl: pl.slice(0, 8), R: Math.max(...poly.map(q => Math.hypot(...q))) + 1, tx: Math.cos(ta) * t, ty: Math.sin(ta) * t, s: r(), lx: c.lean[0] + x * c.fan, ly: c.lean[1] + y * c.fan }); }
  const fals = []; for (let i = 0; i < 4 + (k % 3); i++) { const a = r() * TAU * 0.6 - 0.2, d = c.R * (0.85 + 0.3 * r()), rr = c.sp * (0.36 + 0.1 * r()), t = r() * TAU; fals.push({ x: Math.cos(a) * d, y: Math.sin(a) * d * 0.95, z: rr * 0.55, r: rr, l: rr * (0.8 + 1.3 * r()), ax: norm3([Math.cos(t), Math.sin(t), (r() - 0.5) * 0.7]), s: r() }); }
  return shell({ cols, fals, rocks: debris(r, 26, c.R * 0.75, c.R * 1.22, 1.5, 7), mat: [1, k === 2 || k === 5 ? 1 : 0.6, 0, 0], seed: k + 1.5, r: c.R }, c.R * 1.25 + c.H * (Math.hypot(...c.lean) + Math.abs(c.fan) * 0.8), top + 5);
}
const SPIRES = [ // [x, y, lean x, lean y, radius, length, sides]
  { R: 34, H: 205, sh: [[0, 0, 0.16, -0.03, 24, 200, 6], [-14, 8, -0.12, 0.08, 15, 112, 5], [17, 6, 0.34, 0.1, 13, 78, 5], [2, 16, 0.02, 0.3, 11, 46, 6]] },
  { R: 42, H: 165, sh: [[-12, -4, -0.28, -0.02, 22, 168, 6], [13, 0, 0.2, 0.02, 20, 140, 5], [2, 12, 0.02, 0.2, 14, 74, 6], [28, 10, 0.5, 0.15, 10, 52, 5], [-28, 12, -0.6, 0.2, 9, 44, 5]] },
  { R: 26, H: 178, sh: [[0, 0, -0.2, 0.02, 19, 184, 5], [9, 7, 0.1, 0.12, 12, 82, 6], [-10, 9, -0.4, 0.2, 8, 48, 5]] },
  { R: 45, H: 120, sh: [[0, -6, 0.42, -0.04, 27, 130, 6], [-20, 2, 0.3, 0.05, 18, 92, 5], [-34, 10, 0.22, 0.12, 12, 56, 5], [22, 12, 0.6, 0.18, 12, 60, 6]] },
  { R: 38, H: 218, sh: [[4, -6, -0.1, -0.04, 25, 220, 6], [-14, 4, -0.24, 0.05, 17, 150, 6], [20, 4, 0.16, 0.06, 14, 104, 5], [4, 18, -0.04, 0.22, 12, 66, 5], [-26, 16, -0.5, 0.25, 9, 40, 6]] },
  { R: 40, H: 94, sh: [[-6, 0, -0.55, 0.02, 20, 110, 6], [8, -4, 0.12, -0.02, 18, 90, 5], [18, 8, 0.6, 0.1, 13, 72, 6], [0, 15, 0.1, 0.4, 12, 50, 5]] }];
function makeSpire(k) {
  const c = SPIRES[k], r = rng(300 + k * 71), shards = c.sh.map(([x, y, lx, ly, R, l, n]) => ({ x, y, z: -5, ax: [lx, ly, 1], r: R, l, n, s: r(), tp: 0.75 + 0.3 * r(), tw: (r() - 0.5) * 0.7 })), a = r() * TAU;
  for (let i = 0; i < 7; i++) { const t = a + i * 0.9 + r() * 0.5, d = c.R * (0.75 + 0.35 * r()), l = 10 + 16 * r(); shards.push({ x: Math.cos(t) * d, y: Math.sin(t) * d, z: -2, ax: [Math.cos(t) * (0.4 + r()), Math.sin(t) * (0.4 + r()), 1], r: 3.5 + 4 * r(), l, n: 5, s: r(), tp: 0.8 }); }
  let reach = 0, top = 0; for (const s of shards) { const L = Math.hypot(...s.ax); reach = Math.max(reach, Math.hypot(s.x + s.ax[0] / L * s.l, s.y + s.ax[1] / L * s.l) + 5, Math.hypot(s.x, s.y) + s.r * 1.3); top = Math.max(top, s.l / L); }
  return shell({ shards, rocks: [...debris(r, 14, c.R * 0.6, c.R * 1.2, 1.5, 5.5), ...debris(r, 10, c.R * 0.6, c.R * 1.25, 1.2, 4, 8)], mat: [0.9, k === 1 || k === 3 ? 0.9 : 0.35, 0, 0], seed: k * 3 + 2.3, r: c.R }, Math.max(reach, c.R * 1.28), top + 2);
}
function limbs(r, P) { // P: { r, h, lean: [x, y], branches, from, spread, up, kink, tip, roots } -> { cones, brk }
  const cones = [], add = (a, b, ra, rb, at) => cones.push({ a, b, ra, rb, at }); let p = [0, 0, -4], dir = norm3([P.lean[0], P.lean[1], 1]), R0 = P.r * 1.12, at = 0; const N = 8, tr = [];
  for (let i = 0; i < N; i++) { const l = (P.h + 4) / N / dir[2], q = [p[0] + dir[0] * l, p[1] + dir[1] * l, p[2] + dir[2] * l], r1 = P.r * mix(1, P.tip ?? 0.5, Math.pow((i + 1) / N, 0.85)); add(p, q, R0, r1, at); at += l; tr.push([p, q, R0, r1]); p = q; R0 = r1; dir = norm3([dir[0] + (r() - 0.5) * P.kink + P.lean[0] * 0.1, dir[1] + (r() - 0.5) * P.kink, 1]); }
  const brk = P.whole ? null : [p[0], p[1], p[2] - R0 * 0.9, R0];
  const branch = (o, d, l, R, depth) => { let q = o, rr = R, s = r() * 40; const n = depth ? 4 : 6, snapped = r() < 0.4 - depth * 0.12, stop = snapped ? 0.5 : 0.14; if (snapped) l *= 0.6;
    for (let i = 0; i < n; i++) { const ll = l / n * (0.7 + 0.6 * r()), e = [q[0] + d[0] * ll, q[1] + d[1] * ll, q[2] + d[2] * ll]; if (e[2] > P.h * 1.16 || Math.hypot(e[0], e[1]) > 60 || e[2] < 4) return; const r1 = Math.max(0.42, R * mix(1, stop, Math.pow((i + 1) / n, 0.8))); add(q, e, rr, r1, s); s += ll; q = e; rr = r1;
      if (i > 0 && i < n && depth < 2 && cones.length < 150 && r() < (depth ? 0.5 : 0.8)) { const side = norm3(cross3(d, [r() - 0.5, r() - 0.5, r() - 0.5])), t = norm3(d.map((v, c) => v * 0.8 + side[c] * (0.7 + 0.5 * r()) + (c === 2 ? 0.25 : 0))); branch(q, t, l * (0.32 + 0.3 * r()), rr * 0.72, depth + 1); }
      d = norm3([d[0] + (r() - 0.5) * 0.55, d[1] + (r() - 0.5) * 0.55, d[2] + (r() - 0.36) * 0.5]); } };
  let ga = r() * TAU; for (let i = 0; i < P.branches; i++) { const t = mix(P.from, 0.93, (i + r() * 0.7) / P.branches), s = tr[Math.min(N - 1, t * N | 0)], f = t * N % 1, o = s[0].map((v, c) => v + (s[1][c] - v) * f), R = mix(s[2], s[3], f); ga += 2.0 + r() * 0.9; branch(o, norm3([Math.cos(ga), Math.sin(ga) * 0.9, P.up + r() * 0.6]), P.spread * (1.2 - 0.55 * t) * (0.65 + 0.6 * r()), R * (0.36 + 0.2 * r()), 0); }
  const nr = P.roots || 7; for (let i = 0; i < nr; i++) { const a = (i + r() * 0.7) / nr * TAU, l = P.r * (1.5 + 1.3 * r()), w = 0.4 + 0.25 * r(); const rz = P.r * (1.1 + 0.9 * r()); let q = [Math.cos(a) * P.r * 0.42 + P.lean[0] * rz * 1.2, Math.sin(a) * P.r * 0.42 + P.lean[1] * rz * 1.2, rz * (P.lean[0] > 0.3 ? 0.7 : 1)], rr = P.r * w, b = a; const zs = [0.42, 0.06, -0.3, -1.1], ds = [0.42, 0.68, 0.9, 1.15]; let s = 0;
    for (let m = 0; m < 4; m++) { b += (r() - 0.5) * 0.35; const e = [Math.cos(b) * l * ds[m] * 1.1, Math.sin(b) * l * ds[m] * 1.1, P.r * zs[m] * w * 2], r1 = P.r * w * [0.7, 0.46, 0.28, 0.12][m]; add(q, e, rr, r1, s); s += 8; q = e; rr = r1; } }
  return { cones, brk };
}
const TREES = [{ r: 7.5, h: 112, lean: [0.1, -0.02], branches: 8, from: 0.36, spread: 62, up: 0.45, kink: 0.24, tip: 0.55 }, { r: 10, h: 92, lean: [-0.2, 0.03], branches: 6, from: 0.38, spread: 64, up: 0.3, kink: 0.3, ember: 1, hole: 1, tip: 0.66 }, { r: 6, h: 138, lean: [-0.06, 0], branches: 11, from: 0.28, spread: 52, up: 0.45, kink: 0.16, tip: 0.35 }, { r: 9, h: 74, lean: [0.42, 0.05], branches: 5, from: 0.45, spread: 58, up: 0.6, kink: 0.25, tip: 0.7 },
  { r: 14, h: 44, lean: [0.08, 0.04], branches: 1, from: 0.55, spread: 34, up: 0.3, kink: 0.12, tip: 0.86, roots: 9, ember: 1, hole: 1 },
  { r: 11, h: 22, lean: [-0.12, 0.05], branches: 0, from: 0.5, spread: 1, up: 0, kink: 0.1, tip: 0.9, roots: 8, log: 1 }];
async function makeTree(k) {
  const r = rng(610 + k * 29), P = TREES[k], { cones, brk } = limbs(r, P), holes = P.hole ? [{ c: [P.r * 0.25, P.r * 0.95, k === 4 ? 20 : 26], r: [P.r * 0.42, P.r * 0.7, k === 4 ? 11 : 13] }] : [];
  if (P.log) { // the trunk that broke off this stump, lying beside it: a bent line of limbs with hollowed, torn ends and two broken boughs
    const a0 = [-6, 25, 8.4], pts = [a0]; let d = norm3([0.95, 0.12, -0.035]); for (let i = 0; i < 4; i++) { const p = pts[i]; pts.push([p[0] + d[0] * 15, p[1] + d[1] * 15, p[2] + d[2] * 15]); d = norm3([d[0], d[1] - 0.13 * (r() + 0.2), d[2]]); } for (let i = 0; i < 4; i++) cones.push({ a: pts[i], b: pts[i + 1], ra: 9.4 - i * 0.7, rb: 8.7 - i * 0.7, at: i * 15 });
    cones.push({ a: pts[2], b: [pts[2][0] + 6, pts[2][1] - 3, 25], ra: 3.6, rb: 2.4, at: 0 }, { a: [pts[2][0] + 6, pts[2][1] - 3, 25], b: [pts[2][0] + 14, pts[2][1] - 7, 34], ra: 2.4, rb: 1.3, at: 18 }, { a: pts[3], b: [pts[3][0] + 9, pts[3][1] + 12, 9], ra: 3, rb: 1.6, at: 0 });
    holes.push({ c: [a0[0] - 11, a0[1] - 1, 10], r: [8, 12, 12] }, { c: [pts[4][0] + 8, pts[4][1], 8], r: [7, 11, 11] }, { c: [a0[0] - 3, a0[1], 8.6], r: [9, 4.8, 4.8] }); }
  let R = 0, top = 0; for (const c of cones) for (const q of [c.a, c.b]) { R = Math.max(R, Math.hypot(q[0], q[1]) + 5); top = Math.max(top, q[2] + 4); }
  return shell({ cones, brk, holes, rocks: debris(r, 9, P.r * 1.6, P.r * 3.4, 0.8, 2.4), mat: [0.8, 0, P.ember || 0, 0], seed: k * 2 + 4.7, r: P.r * 1.5 }, R, top + 6);
}
const VENTS = [[{ x: 0, y: 0, R: 32, h: 34, rt: 9, br: 1.9 }], [{ x: -6, y: -2, R: 25, h: 24, rt: 8, br: 0.9 }, { x: 16, y: 10, R: 15, h: 13, rt: 4.6, br: 1.6 }], [{ x: 0, y: 0, R: 34, h: 16, rt: 13, br: 2.4 }], [{ x: 0, y: 0, R: 17, h: 27, rt: 5.5, br: 1.3 }]];
function makeVent(k) { const r = rng(770 + k * 13), vents = VENTS[k].map(v => Object.assign({ s: r() }, v)), R = Math.max(...vents.map(v => Math.hypot(v.x, v.y) + v.R)), h = Math.max(...vents.map(v => v.h)); return shell({ vents, rocks: [...debris(r, 14, R * 0.75, R * 1.15, 1, 3.6, 3), ...debris(r, 6, R * 0.7, R * 1.1, 1, 3.2)], mat: [0.8, 0.5, 0, 0], seed: k * 5 + 1.2, r: R }, R * 1.28, h * 1.3 + 2); }
async function makeLitter(k) {
  const r = rng(4400 + k * 17), one = (s, kd, q = 0.75, x = 0, y = 0) => ({ x, y, z: s * q * 0.45, r: s, s: r(), q, k: kd }), W = [13, 10, 14, 12, 8, 11, 13, 10, 12, 13, 15, 14, 14, 11, 14, 10][k];
  if (k < 4) return shell({ rocks: [one(W * [0.8, 0.85, 0.55, 0.45][k], 10), ...debris(r, 3 + k * 2, W * 0.55, W, 1, W * (k > 1 ? 0.42 : 0.22))], mat: [0.7, 0.8, 0, 0], seed: k + 20.5 }, W * 1.2, W);
  if (k < 7) return shell({ rocks: [one(W * 0.6, 3, 0.8), ...debris(r, 4 + k, W * 0.5, W, 0.8, W * 0.35, 3)], mat: [0.8, 0.5, 0, 0], seed: k + 30.5 }, W * 1.2, W);
  if (k < 10) { const sh = []; for (let i = 0; i < 4 + k - 7; i++) { const a = r() * TAU, d = i ? W * 0.55 * r() : 0; sh.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, z: -1.5, ax: [Math.cos(a) * (0.5 + 0.9 * r()), Math.sin(a) * (0.5 + 0.9 * r()), 1], r: i ? 2.6 + 2 * r() : 5, l: i ? 9 + 7 * r() : W * 1.5, n: 5, s: r(), tp: 0.8 }); } return shell({ shards: sh, rocks: debris(r, 8, W * 0.3, W, 0.6, 2, 8), mat: [0.5, 0.3, 0, 0], seed: k + 40.5 }, W * 1.3, W * 1.2); }
  if (k < 13) { const m = (await loadModel('dry_branches_medium_01')).parts, lay = (n, yaw, x, z, f, y = 0) => { const p = m[n], s = W * 1.9 * f / p.size; return { part: p, id: 1, M: M4.chain(M4.trans(x, y, z), M4.rotY(yaw), M4.scale(s), M4.trans(-p.c[0], -p.lo[1], -p.c[2])) }; };
    return shell({ draws: [[lay(0, 1.1, 0, 0, 1), lay(0, 2.3, 2, 1, 0.7)], [lay(2, 0.5, 0, 0, 1)], [lay(1, 0.3, 0, 1, 1), lay(0, 1.7, -2, 0, 0.8, 0.8), lay(2, 2.6, 2, -2, 0.75, 1.6)]][k - 10], mat: [0.9, 0, 0], seed: k }, W * 1.2, W); }
  const bh = []; const cones = [], C = (a, b, ra, rb) => cones.push({ a, b, ra, rb: rb ?? ra }); // bones of something that did not make it
  if (k === 13) { C([-9, 2, 1.4], [8, -2, 1.5], 1.25, 1.15); C([-9.5, 3.3, 1.6], [-9.2, 3, 1.6], 1.9); C([-10, 0.9, 1.6], [-9.6, 1, 1.6], 1.7); C([8.6, -0.9, 1.6], [8.4, -1, 1.6], 1.7); C([8.4, -3.2, 1.6], [8.2, -3.1, 1.6], 1.8); C([-3, 6, 0.9], [5, 8, 0.8], 0.75, 0.6); }
  if (k === 14) { for (let i = 0; i < 6; i++) { const x = -9 + i * 3.6, h = 8.5 - Math.abs(i - 2) * 0.9; let p = null; for (let j = 0; j <= 5; j++) { const t = j / 5 * (i === 4 ? 1.5 : 2.5), q = [x + j * 0.35 + (r() - 0.5) * 0.3, 5 - Math.sin(t) * h * 0.2 - t * 3.4, 0.6 + Math.sin(t) * h]; if (p) C(p, q, 0.85 - j * 0.07, 0.8 - j * 0.07); p = q; } C([x, 5.5, 1], [x + 1.8, 5.6, 1], 1.5, 1.2); } }
  if (k === 15) { C([0, 0, 3.2], [4.5, 1.5, 2.8], 4.2, 3); C([5, 1.7, 2.2], [10, 3.4, 1.4], 2.6, 1.5); C([-2.5, -2.5, 4.5], [-7, -6.5, 7.5], 1.3, 0.4); C([-3, 1.5, 4.5], [-8, 3.5, 7], 1.3, 0.4); C([3, 4.6, 0.8], [10, 6.6, 0.8], 0.9, 0.6); }
  { const t = [0.35, 0.95, -0.5][k - 13], ct = Math.cos(t), st = Math.sin(t); for (const c of cones) for (const e of ['a', 'b']) { const [x, y, z] = c[e]; c[e] = [x * ct - y * st, x * st + y * ct, z]; } if (k === 15) for (const h of [0, 1]) { const q = [[4.2, 4.6], [6.6, 0.6]][h]; bh[h] = [q[0] * ct - q[1] * st, q[0] * st + q[1] * ct]; } }
  return shell({ cones, bone: true, holes: k === 15 ? [{ c: [...bh[0], 4], r: [1.5, 1.6, 1.3] }, { c: [...bh[1], 4.6], r: [1.2, 1.3, 1.2] }] : [], rocks: debris(r, 5, W * 0.5, W, 0.6, 1.8), mat: [0.6, 0, 0, 1], seed: k }, W * 1.25, 13);
}
/* carcasses: the skeleton of something huge, lying along x and turned to one of eight directions (the game picks by the bone's angle).
   up = on its back with the ribs clawing at the sky, else ribs arched over the ground; dig = how deep it has sunk, miss = share of ribs lost */
const BONES = [{ up: 1, dig: 0, miss: 0.08, skull: 1 }, { up: 0, dig: 4, miss: 0.12, skull: 1 }, { up: 1, dig: 5, miss: 0.2, skull: 0 }, { up: 1, dig: 1, miss: 0.1, skull: 1, side: 1 }, { up: 0, dig: 0, miss: 0.05, skull: 1 }, { up: 1, dig: 3, miss: 0.25, skull: 1 }, { up: 0, dig: 7, miss: 0.1, skull: 1 }, { up: 1, dig: 0, miss: 0.15, skull: 1, side: 1 }];
function makeBones(k) {
  const B = BONES[k], r = rng(5200 + k * 41), yaw = k * Math.PI / 4, ct = Math.cos(yaw), st = Math.sin(yaw), cones = [], holes = [], bend = (k & 1 ? 1 : -1) * (7 + r() * 5), roll = B.side ? (k > 4 ? -0.5 : 0.5) : (r() - 0.5) * 0.24, cr = Math.cos(roll), sr = Math.sin(roll);
  const pt = (x, y, z) => { const y1 = y * cr - z * sr + bend * (1 - (x / 50) ** 2), z1 = y * sr + z * cr - B.dig; return [x * ct - y1 * st, x * st + y1 * ct, z1]; }, C = (a, b, ra, rb) => cones.push({ a: pt(...a), b: pt(...b), ra, rb: rb ?? ra }), L = (a, b, w) => { const m = q => a.map((v, i) => v + (b[i] - v) * q); C(a, m(0.22), w, w * 0.58); C(m(0.22), m(0.78), w * 0.58, w * 0.52); C(m(0.78), b, w * 0.52, w * 0.86); }; // L = a limb bone with knobbed ends
  const zs = B.up ? 3.6 : 25, spine = t => [-50 + t * 74, 0, B.up ? zs + 3 * Math.sin(t * 3) : zs * (0.32 + 0.68 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.95)))], nV = 17;
  for (let i = 0; i < nV; i++) { const t = i / (nV - 1), p = spine(t), q = spine(t + 0.036), w = 1.1 + 2.1 * Math.sin(Math.PI * Math.min(1, t * 0.8 + 0.18)), up = B.up ? -1 : 1; C(p, q, w, w * 0.82); // vertebra, its spinous process and wings
    C([p[0] + 0.8, 0, p[2]], [p[0] - 1.6, 0, p[2] + up * w * (B.up ? 1.2 : 2.9)], w * 0.6, w * 0.24); for (const s of [-1, 1]) C([p[0] + 0.8, 0, p[2]], [p[0] - 0.4, s * w * 2.1, p[2] + up * 0.6], w * 0.5, w * 0.22); }
  const nR = 9; for (let i = 0; i < nR; i++) { const t = 0.3 + i / nR * 0.68, p = spine(t), z = Math.sin(Math.PI * (0.22 + 0.68 * i / nR)), W = 17 * z, H = (B.up ? 30 : p[2] + B.dig) * (B.up ? z : 1); for (const s of [-1, 1]) { if (r() < B.miss) continue;
    const end = (r() < 0.24 ? 0.45 + 0.3 * r() : 1) * (B.up ? 2.5 + 0.2 * r() : 2.35), sw = (r() - 0.5) * 5 - 3, n = 7; let a = null; for (let j = 0; j <= n; j++) { const u = j / n * end, y = s * (W * Math.sin(Math.min(u, 2.7)) * 1.02 + 1.4), zz = B.up ? p[2] + H * (1 - Math.cos(u)) * 0.56 : p[2] - H * (1 - Math.cos(u)) * 0.6, x = p[0] + sw * (j / n) ** 1.4 + (r() - 0.5) * 0.35, q = [x, y, zz]; if (a) C(a, q, 1.75 - 0.16 * (j - 1) * z, 1.75 - 0.16 * j * z); a = q; } } }
  { const p = spine(0.13), z = Math.max(4 + B.dig, p[2]); for (const s of [-1, 1]) { C([p[0] - 5, s * 2, z], [p[0] + 1, s * 8, z + 5], 2.6, 3.4); C([p[0] + 1, s * 8, z + 5], [p[0] + 8, s * 10, z + 2], 3.2, 1.8); // pelvis and hind legs
    const y = s * (17 + 5 * r()), x = p[0] + 10 + 8 * r(); L([p[0] + 1, s * 10, z], [x, y, 2.4 + B.dig], 2.7); L([x, y, 2.4 + B.dig], [x - 15 - 5 * r(), y + s * 5, 1.4 + B.dig], 2.3); } }
  for (const s of [-1, 1]) { const p = spine(0.9), y = s * (20 + 4 * r()); L([p[0] - 2, s * 11, 5 + B.dig], [p[0] - 4, y, 2 + B.dig], 2.4); L([p[0] - 3, y, 2 + B.dig], [p[0] + 10, y + s * (4 + 5 * r()), 1.2 + B.dig], 2); }
  if (B.skull) { const x0 = 29, z0 = 6.5 + B.dig * 0.6, up = 1; C([x0, 0, z0], [x0 + 7, 0, z0 + 1], 6.6, 5.8); C([x0 + 7, 0, z0], [x0 + 21, 0, z0 - 2.4], 5, 2.7); for (const s of [-1, 1]) { // skull: brain case, snout, cheek arches, tusks, horns, teeth
      C([x0 + 2, s * 5.5, z0 - 1.4], [x0 + 11, s * 6.6, z0 - 2.2], 1.5, 1.3); C([x0 + 11, s * 6.6, z0 - 2.2], [x0 + 17, s * 3, z0 - 2.4], 1.3, 1.1); let h = [x0 - 1, s * 4.6, z0 + 3.6]; for (const [dx, dy, dz, w0, w1] of [[-5, 6, 4, 2.6, 2.1], [-3, 6, 6.5, 2.1, 1.5], [2, 3, 7, 1.5, 0.8], [5, 0, 4.5, 0.8, 0.2]]) { const q = [h[0] + dx, h[1] + s * dy, h[2] + dz * up]; C(h, q, w0, w1); h = q; }
      C([x0 + 20, s * 2.4, z0 - 3], [x0 + 24, s * 4.2, z0 - 2], 1.1, 0.7); C([x0 + 24, s * 4.2, z0 - 2], [x0 + 25.5, s * 4, z0 + 2.6], 0.7, 0.15); for (let i = 0; i < 4; i++) C([x0 + 8 + i * 3, s * (4.2 - i * 0.5), z0 - 4], [x0 + 8.3 + i * 3, s * (4.4 - i * 0.5), z0 - 7], 0.8, 0.25);
      holes.push({ c: pt(x0 + 7.6, s * 5.4, z0 + 2.6), r: [2.9, 2.9, 2.6] }, { c: pt(x0 + 20, s * 1.7, z0 - 0.2), r: [1.5, 1.5, 1.4] }); } }
  let R = 0, top = 0; for (const c of cones) for (const q of [c.a, c.b]) { R = Math.max(R, Math.hypot(q[0], q[1]) + 4); top = Math.max(top, q[2] + 3); }
  return shell({ cones, holes, rocks: debris(r, 10, 12, 46, 0.8, 2.6), mat: [0.75, 0, 0, 1], seed: k * 2 + 60.3, r: 50 }, R, top + 4);
}
const SHEETS = { // cell in px at `unit` px per world unit; ax, ay = ground point of the centre; zs = zScale
  column: { n: 6, cols: 3, make: makeColumn, zs: 170 }, spire: { n: 6, cols: 3, make: makeSpire, zs: 240 }, tree: { n: 6, cols: 3, make: makeTree, zs: 170 }, vent: { n: 4, cols: 2, make: makeVent, zs: 50 }, litter: { n: 16, cols: 4, make: makeLitter, zs: 20, unit: 5 },
  bones: { n: 8, cols: 4, make: makeBones, zs: 60, unit: 5 } };

window.bake = async o => { if (o.set === 'hive') { P25.pre = 'hv-'; P25.swap = P25_HIVE; }
  const only = o.only ? o.only.split(',') : Object.keys(SHEETS), pick = o.k ? o.k.split(',').map(Number) : null, SS = +(o.ss || 2); p25Init(); P25.tx = {}; for (const [k, id] of [['rock', 'rock_face_03'], ['grain', 'rock_08'], ['bark', 'bark_brown_02'], ['cind', 'rock_ground']]) P25.tx[k] = await p25Tex(id); const dirs = p25Dirs();
  for (const name of only) { const T = SHEETS[name], U = T.unit || P25.unit, res = [];
    for (let k = 0; k < T.n; k++) { if (pick && !pick.includes(k)) continue; const t0 = performance.now(), S = await T.make(k);
      if (o.layers === 's') { if (!S.draws) p25Load(S); const [lo, hi] = S.box, kx = -SUN25[0] / SUN25[2] * S.top, ky = -SUN25[1] / SUN25[2] * S.top; res.push({ V: { sun: dirs.sun.map(d => p25DirMap(S, d, 768)), sky: dirs.sky.map(d => p25DirMap(S, d, 256)) }, sh: [lo[0] - 4 + Math.min(0, kx), lo[1] - 4 + Math.min(0, ky), hi[0] + 4 + Math.max(0, kx), hi[1] + 4 + Math.max(0, ky)] }); continue; }
      const [lo, hi] = S.box, u0 = lo[0], u1 = hi[0], v0 = lo[1] * T25.S - hi[2] * T25.C, v1 = hi[1] * T25.S, half = Math.max(u1 - u0, v1 - v0) / 2, px = Math.ceil(half * 2 * U / 16) * 16, view = { cx: (u0 + u1) / 2, cy: (v0 + v1) / 2, half: px / U / 2 };
      if (!S.draws) p25Load(S); const G = p25View(S, px * SS, view), t1 = performance.now(), V = { sun: dirs.sun.map(d => p25DirMap(S, d, o.fast ? 384 : 768)), sky: dirs.sky.filter((d, i) => !o.fast || i % 2 === 0).map(d => p25DirMap(S, d, 256)) }, t2 = performance.now(); p25Light(G, V);
      const n = G.w * G.h, fm = new Float32Array(n).fill(1); for (let i = 0; i < n; i++) if (G.id[i] && G.wz[i] < 1.6) fm[i] = smooth(-0.3, 1.5, G.wz[i] + (fb2(G.wx[i] * 0.5, G.wy[i] * 0.5, 2, 5) - 0.5) * 1.6); // the foot melts into the ground
      const col = resolveG(G, SS, { fadeMap: fm }), m = maps25(G, SS * 2, T.zs), glow = G.emi ? emiResolve(G, SS, 0.55) : null, [ax, ay] = t25Px(G, 0, 0, 0).map(v => v / SS);
      let bx0 = 1e9, bx1 = 0, by0 = 1e9, by1 = 0, top = 0; for (let y = 0; y < col.h; y++) for (let x = 0; x < col.w; x++) if (col.rgba[(y * col.w + x) * 4 + 3] > 3) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); by0 = Math.min(by0, y); by1 = Math.max(by1, y); } for (let i = 0; i < n; i++) if (G.id[i] && G.wz[i] > top) top = G.wz[i];
      let gsum = 0, L = 0, c = 0; if (G.emi) for (let i = 0; i < n * 3; i += 3) if (G.emi[i] > 0.4) gsum++; const hist = []; for (let i = 0; i < col.w * col.h; i++) if (col.rgba[i * 4 + 3] > 250) { L += col.rgba[i * 4 + 1]; hist.push(col.rgba[i * 4 + 1]); c++; } hist.sort((a, b) => a - b);
      const rise = Math.hypot(SUN25[0], SUN25[1]) / SUN25[2], sx = -SUN25[0] / SUN25[2] * S.top, sy = -SUN25[1] / SUN25[2] * S.top; // cast shadow reach
      res.push({ k, col, m, glow: gsum > 20 ? glow : null, ax, ay, bb: [bx0, by0, bx1, by1], r: +S.r?.toFixed(1), top: +top.toFixed(1), V, sh: [lo[0] - 4 + Math.min(0, sx), lo[1] - 4 + Math.min(0, sy), hi[0] + 4 + Math.max(0, sx), hi[1] + 4 + Math.max(0, sy)] });
      console.log(name, k, `${px}px view ${t1 - t0 | 0} maps ${t2 - t1 | 0} light ${performance.now() - t2 | 0} ms; top ${top.toFixed(0)} green p5/50/95 ${hist[c * 0.05 | 0]}/${hist[c >> 1]}/${hist[c * 0.95 | 0]}`); }
    const SU = U / 2, sx0 = Math.min(...res.map(r => r.sh[0])), sy0 = Math.min(...res.map(r => r.sh[1])), sx1 = Math.max(...res.map(r => r.sh[2])), sy1 = Math.max(...res.map(r => r.sh[3])), OX = Math.ceil(-sx0 * SU), OY = Math.ceil(-sy0 * SU), sw = Math.ceil((OX + sx1 * SU) / 4) * 4, shh = Math.ceil((OY + sy1 * SU) / 4) * 4;
    if (o.layers === 's') { const c = sheet25(res.map(r => p25Shadow(r.V, [sw, shh], SU, OX, OY)), Math.min(T.cols, res.length), sw, shh); await saveCanvas(`${P25.pre}${name}-s.webp`, c, 0.85); continue; }
    const l = Math.max(...res.map(r => r.ax - r.bb[0])) + 4, rr = Math.max(...res.map(r => r.bb[2] - r.ax)) + 5, u = Math.max(...res.map(r => r.ay - r.bb[1])) + 4, d = Math.max(...res.map(r => r.bb[3] - r.ay)) + 5, AX = Math.ceil(l / 2) * 2, AY = Math.ceil(u / 2) * 2, cw = Math.ceil((AX + rr) / 8) * 8, ch = Math.ceil((AY + d) / 8) * 8;
    for (const r of res) { const x = Math.round((r.ax - AX) / 2) * 2, y = Math.round((r.ay - AY) / 2) * 2; r.cx = r.ax - x; r.cy = r.ay - y; r.c = p25Crop(r.col, x, y, cw, ch); r.n = p25Crop(r.m.nrm, x / 2, y / 2, cw / 2, ch / 2); r.h = p25Crop(r.m.hgt, x / 2, y / 2, cw / 2, ch / 2); if (r.glow) { r.g = p25Crop(r.glow, x / 2, y / 2, cw / 2, ch / 2); for (let i = 3; i < r.g.rgba.length; i += 4) r.g.rgba[i] = 255; } r.s = p25Shadow(r.V, [sw, shh], SU, OX, OY); }
    const cols = Math.min(T.cols, res.length), rows = Math.ceil(res.length / cols);
    /* preview: what the game does — flat dark ground, shadow squashed by sin(55), sprite on its anchor, glow added; the ring is a soldier (r 12) */
    const mx = Math.max(cw, 20), gx = Math.max(cw + 8, 0), gy = ch + 14, pv = canvas(cols * gx + sw * 0.5, rows * gy + 20), g = pv.getContext('2d'), nd = g.createImageData(pv.width, pv.height); for (let y = 0; y < pv.height; y++) for (let x = 0; x < pv.width; x++) { const i = (y * pv.width + x) * 4, q = 40 + 26 * (fb2(x / 90, y / 70, 4, 3) - 0.5) + 10 * (hash2(x >> 1, y >> 1, 4) - 0.5); nd.data[i] = q * 1.03; nd.data[i + 1] = q; nd.data[i + 2] = q; nd.data[i + 3] = 255; } g.putImageData(nd, 0, 0);
    const tmp = q => { const c = canvas(q.w, q.h); putCell(c.getContext('2d'), q, 0, 0); return c; };
    for (const pass of [0, 1]) res.forEach((r, i) => { const X = (i % cols) * gx + r.cx, Y = (i / cols | 0) * gy + r.cy + 6; if (!pass) { g.drawImage(tmp(r.s), X - OX * 2, Y - OY * 2 * T25.S, sw * 2, shh * 2 * T25.S); return; } g.drawImage(tmp(r.c), X - r.cx, Y - r.cy); if (r.g) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.5; g.filter = 'blur(5px)'; g.drawImage(tmp(r.g), X - r.cx, Y - r.cy, cw, ch); g.filter = 'none'; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } g.strokeStyle = '#e8c23a'; g.beginPath(); g.ellipse(X - r.cx + 14 * U * 0.6, Y - r.cy + ch - 8 * U * 0.7, 12 * U * 0.5, 12 * U * T25.S * 0.5, 0, 0, TAU); if (i === 0) g.stroke(); });
    await saveCanvas(`_props25-${name}${pick ? '-' + pick.join('') : ''}.png`, pv);
    if (pick) continue;
    const put = async (sfx, key, w, h, q) => { if (!res.some(r => r[key])) return; const c = sheet25(res.map(r => r[key] || null), cols, w, h); if (key === 'g') { const b = canvas(c.width, c.height), bg = b.getContext('2d'); bg.fillStyle = '#000'; bg.fillRect(0, 0, b.width, b.height); bg.drawImage(c, 0, 0); return saveCanvas(`${P25.pre}${name}${sfx}.webp`, b, q); } await saveCanvas(`${P25.pre}${name}${sfx}.webp`, c, q); };
    await put('', 'c', cw, ch, 0.9); await put('-n', 'n', cw / 2, ch / 2, 0.88); await put('-h', 'h', cw / 2, ch / 2, 0.9); await put('-g', 'g', cw / 2, ch / 2, 0.88); await put('-s', 's', sw, shh, 0.85);
    await saveFile(`${P25.pre}${name}.json`, { cell: [cw, ch], cols, rows, unit: U, zScale: T.zs, glow: res.some(r => r.g), cells: res.map(r => ({ ax: +r.cx.toFixed(1), ay: +r.cy.toFixed(1), r: r.r, top: r.top })), shadow: { cell: [sw, shh], unit: SU, ox: OX, oy: OY } });
  }
};
