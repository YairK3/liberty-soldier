/* Hive planet landmarks (2.5D): the giants of js/07t-hivemarks25.js, ray-marched from the tilted camera with the 2.5D sun.
   Scans first (CC0, Poly Haven): python3 tools/bake/hivemarks25_fetch.py /tmp/aaa/scenery/src/hm
   Run: node tools/bake/scenery.mjs hivemarks25 only=arch[,lantern,...] [ss=2] [ppu=2.8] prev=/tmp/t25/marks out=<repo>/assets/painted/t25
     prev-only: add dry=1 (writes the preview picture, no sheets); ppu and ss may be lowered for a quick look.
   Every landmark is one GLSL scene: map(p) = signed distance (world units, x east, y south, z up, foot at 0,0,0), surf() = its material. The light is
   that of shade25 (t25-lib.js), so it sits next to the rocks. Files as in docs/aaa/terrain25.md; normals, heights and glow are half size, the
   ground shadow has 1 px per unit. HM[name] = { x0, x1, z0.. the box it needs; r foot radius; top; parts: [{ id, y }] one cell each, its anchor at (0, y), for things you walk through }. */
const HM_TEX = ['sandstone_cracks', 'marble_cliff_01', 'rock_boulder_dry', 'bark_willow', 'aerial_grass_rock', 'rusty_metal_sheet', 'rock_pitted_mossy', 'palm_bark']; // then the stencil layer
const HM_LIB = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
uniform sampler2DArray uTex; uniform vec4 uView; uniform vec2 uRes; uniform vec2 uOrg; uniform int uMode; uniform float uTop, uPpu, uZs; uniform vec2 uCut;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; layout(location=2) out vec4 oG;
const vec3 L = normalize(vec3(-0.5, 0.3, 0.81)); const float KY = 0.8191520443, KZ = 0.5735764364; const vec3 V = vec3(0.0, KZ, KY);
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float h2(vec2 p){ p = fract(p*vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y)*p.x*1.7 + p.y*p.x); }
float h3(vec3 p){ p = fract(p*0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y)*p.z); }
float n1(float x){ float i = floor(x), f = x - i; f = f*f*(3.0 - 2.0*f); return mix(h1(i), h1(i + 1.0), f); }
float vn(vec3 p){ vec3 i = floor(p), f = p - i; f = f*f*(3.0 - 2.0*f);
  return mix(mix(mix(h3(i), h3(i+vec3(1,0,0)), f.x), mix(h3(i+vec3(0,1,0)), h3(i+vec3(1,1,0)), f.x), f.y), mix(mix(h3(i+vec3(0,0,1)), h3(i+vec3(1,0,1)), f.x), mix(h3(i+vec3(0,1,1)), h3(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p){ return vn(p)*0.52 + vn(p*2.03 + 7.1)*0.27 + vn(p*4.1 + 3.3)*0.14 + vn(p*8.3 + 1.7)*0.07; }
float fb2(vec3 p){ return vn(p)*0.66 + vn(p*2.07 + 5.0)*0.34; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0)/k; return min(a, b) - h*h*k*0.25; }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }
float cone(vec3 p, vec3 a, vec3 b, float r1, float r2){ vec3 ba = b - a, pa = p - a; float h = clamp(dot(pa, ba)/dot(ba, ba), 0.0, 1.0); return (length(pa - ba*h) - mix(r1, r2, h))*0.96; }
float ell(vec3 p, vec3 r){ float k0 = length(p/r), k1 = length(p/(r*r)); return k0 < 0.001 ? -min(r.x, min(r.y, r.z)) : k0*(k0 - 1.0)/k1; }
float box(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec2 un(vec2 a, vec2 b){ return a.x < b.x ? a : b; }
vec4 tx(vec2 uv, float l, float lod){ return textureLod(uTex, vec3(uv, l), lod); }
vec4 tri(vec3 p, vec3 n, float size, float l){ vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; float lod = max(0.0, log2(1024.0/(size*uPpu))); vec4 c = vec4(0.0); // rgb linear, a = relief
  if (w.x > 0.02) c += w.x*tx(vec2(p.y, -p.z)/size, l, lod); if (w.y > 0.02) c += w.y*tx(vec2(p.x, -p.z)/size + 0.37, l, lod); if (w.z > 0.02) c += w.z*tx(p.xy/size + 0.71, l, lod);
  return vec4(pow(c.rgb, vec3(2.2)), c.a); }
struct S { vec3 a; float rough; vec3 e; float th; float bump; };
float lum(vec3 c){ return dot(c, vec3(0.3, 0.59, 0.11)); }
/* earth and small stones heaped round a foot: a low ragged dome */
float skirt(vec3 p, float R, float H){ float a = atan(p.y, p.x), q = length(p.xy)/(R*(0.86 + 0.34*fb2(vec3(cos(a)*1.7, sin(a)*1.7, R)))); float h = H*(1.0 - smoothstep(0.35, 1.0, q)) + 3.5*(fb2(vec3(p.xy/7.0, 1.0)) - 0.5)*(1.0 - smoothstep(0.8, 1.0, q)) - 1.6*smoothstep(0.92, 1.1, q); return (p.z - h)*0.75; }
/* moss: on what looks up, in patches */
float mossK(vec3 p, vec3 n, float amt){ return smoothstep(0.35, 0.8, n.z + (vn(p/3.0) - 0.5)*0.5)*smoothstep(0.62 - amt*0.35, 0.72 - amt*0.35, fb(p/38.0 + 11.0)*0.75 + vn(p/6.0)*0.25); }
vec3 mossC(vec3 p, vec3 n){ vec4 t = tri(p, n, 90.0, 4.0); float v = 0.5 + 1.1*fb(p/2.2); return mix(vec3(0.040, 0.056, 0.015), vec3(0.112, 0.108, 0.026), smoothstep(0.35, 0.7, vn(p/21.0)))*v*(0.6 + 1.6*t.a); }
vec3 earth(vec3 p, vec3 n){ vec4 t = tri(p, n, 70.0, 0.0); return mix(vec3(0.115, 0.058, 0.033), vec3(0.23, 0.120, 0.066), fb(p/16.0))*(0.35 + 1.5*t.a); }
`;
const HM_MAIN = `
vec3 nrm(vec3 p, float e){ vec2 k = vec2(1.0, -1.0); return normalize(k.xyy*map(p + k.xyy*e).x + k.yyx*map(p + k.yyx*e).x + k.yxy*map(p + k.yxy*e).x + k.xxx*map(p + k.xxx*e).x); }
float sunSee(vec3 p, float k){ ALL(true) float s = 1.0, t = 1.2; for (int i = 0; i < 110; i++){ vec3 q = p + L*t; if (q.z > uTop) break; float d = map(q).x; s = min(s, 0.5 + 0.5*d*max(k/t, 0.1)); if (s < 0.0) break; t += clamp(d*0.75, 0.7, 24.0); } s = max(s, 0.0); ALL(false) return s*s*(3.0 - 2.0*s); }
float occl(vec3 p, vec3 n){ float o = 0.0, w = 1.0, W = 0.0; float d = 1.4; for (int i = 0; i < 7; i++){ o += w*clamp((d - map(p + n*d).x)/d, 0.0, 1.0); W += w; w *= 0.88; d *= 1.85; } return clamp(1.0 - 1.15*o/W, 0.0, 1.0); }
vec3 tone(vec3 v){ return mix(v, 0.6 + (v - 0.6)/(1.0 + (v - 0.6)*1.1), step(0.6, v)); }
vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, 0.0), vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  oC = oN = oG = vec4(0.0); vec2 px = uOrg + vec2(gl_FragCoord.x, gl_FragCoord.y), w = uView.xy + px/uView.z; // w = drawing frame (or the ground plane in mode 1)
  if (uMode == 1) { vec3 g = vec3(w, 0.4); float sh = sunSee(g, 6.0), o = 0.0; for (int i = 0; i < 5; i++){ float h = 4.0*pow(1.9, float(i)); o += clamp((h - map(vec3(w, h)).x)/h, 0.0, 1.0)*0.2; } o = max(0.0, o - 0.2)/0.8;
    vec2 e = min(px, uRes - px); float edge = clamp(min(e.x, e.y)/14.0, 0.0, 1.0); oC = vec4(0.0, 0.0, 0.0, edge*min(0.86, 1.0 - (1.0 - 0.72*(1.0 - sh))*(1.0 - 0.75*o*o))); return; }
  vec3 D = -V, P = vec3(w.x, w.y/KY, 0.0) + V*(uTop/KY); float t = 0.0, T = (uTop + 1.0)/KY; vec2 m = vec2(1.0, 0.0); bool hit = false;
  for (int i = 0; i < 420; i++){ vec3 p = P + D*t; m = map(p); if (m.x < 0.12) { hit = true; break; } t += max(0.15, m.x*STEP); if (t > T) break; }
  if (!hit) return; vec3 p = P + D*t; if (p.z < 0.0) return;
  vec3 n0 = nrm(p, 0.7), n1_ = nrm(p, 0.28); vec3 nb = normalize(n0 + n1_); S s = surf(p, nb, m.y);
  if (s.bump > 0.0) { vec3 u = normalize(cross(nb, abs(nb.z) < 0.9 ? vec3(0,0,1) : vec3(1,0,0))), v = cross(nb, u); float e = 0.55, c0 = relief(p, nb, m.y), cu = relief(p + u*e, nb, m.y), cv = relief(p + v*e, nb, m.y); nb = normalize(nb - (u*(cu - c0) + v*(cv - c0))/e*s.bump); }
  float cv = clamp((map(p + n0*2.5).x - 2.5)*0.5 + 0.0, -1.0, 0.0); // hollows
  vec3 q = p + n0*0.9; float sun = dot(n0, L) > -0.25 || s.th > 0.0 ? sunSee(q, 11.0) : 0.0, oc = occl(p, n0)*(1.0 + cv*0.5), nl = dot(nb, L), dif = (nl > 0.0 ? nl : 0.0) + s.th*0.5*smoothstep(-1.0, 0.6, nl)*0.6;
  float sky = 0.5*(0.12 + 0.88*oc)*(0.42 + 0.58*max(0.0, nb.z)) + 0.07*oc, bnc = 0.24*(0.25 + 0.75*oc)*max(0.0, 1.0 - nb.z)*(1.0 - 0.55*min(1.0, p.z/uTop));
  vec3 H = normalize(L + V); float r = max(0.12, s.rough), pw = 2.0/(r*r*r*r) - 2.0, sp = pow(max(0.0, dot(nb, H)), min(pw, 400.0))*(pw + 8.0)/25.0*0.04*sun*max(nl, 0.0)*2.2;
  float skysp = (1.0 - r)*0.10*pow(1.0 - max(0.0, dot(nb, V)), 3.0)*oc;
  vec3 c = s.a*(vec3(1.0, 0.95, 0.86)*dif*sun*1.62 + vec3(0.62, 0.70, 0.86)*sky + vec3(0.54, 0.38, 0.27)*bnc) + vec3(1.0, 0.95, 0.86)*sp + vec3(0.62, 0.70, 0.86)*skysp + s.e*0.45;
  float a = smoothstep(0.0, 2.4, p.z + (vn(p/2.2) - 0.35)*2.0);
  oC = vec4(srgb(clamp(tone(c), 0.0, 1.0)), a); oN = vec4(nb*0.5 + 0.5, clamp(p.z/uZs, 0.0, 1.0)); oG = vec4(srgb(clamp(s.e, 0.0, 1.0)), 1.0);
}`;
const HM = {};

/* ---------- 1. the Needle's Eye: a window of banded sandstone ---------- */
const HM_ROCK = `
const vec3 B0 = vec3(0.60, 0.52, 0.40), B1 = vec3(0.40, 0.145, 0.085), B2 = vec3(0.225, 0.060, 0.050), B3 = vec3(0.50, 0.30, 0.17), B4 = vec3(0.33, 0.27, 0.27);
float layZ(vec3 p){ return p.z + p.x*0.07 - p.y*0.03 + (fb2(p/64.0) - 0.5)*20.0 + (vn(p/14.0) - 0.5)*2.5; }
float ledge(float z){ return (n1(z/11.0) - 0.5)*6.5 + (n1(z/3.6 + 40.0) - 0.5)*2.4 + (n1(z/1.4 + 9.0) - 0.5)*0.7; }
vec3 bands(vec3 p){ float z = layZ(p), k = n1(z/13.0 + 3.0)*0.75 + n1(z/4.0 + 71.0)*0.25, f = n1(z/1.7 + 20.0); // broad painted beds with hairlines in them
  vec3 c = mix(B2, B1, smoothstep(0.18, 0.34, k)); c = mix(c, B3, smoothstep(0.40, 0.46, k)); c = mix(c, B0, smoothstep(0.52, 0.58, k)); c = mix(c, B4, smoothstep(0.80, 0.86, k)); return c*(0.80 + 0.36*f); }
S rockS(vec3 p, vec3 n, float moss){ S s; vec4 t = tri(p, n, 105.0, 1.0), g = tri(p, n, 46.0, 0.0); float wear = fb(p/26.0);
  vec3 c = bands(p)*(0.50 + 0.80*t.a + 0.30*g.a)*(0.82 + 0.36*wear); c = mix(c, c*vec3(1.18, 1.10, 0.98) + 0.03, smoothstep(0.35, 0.85, n.z)*0.55); // the sun has bleached the tops
  float run = smoothstep(0.58, 0.74, vn(vec3(p.xy/7.5, p.z/90.0)))*(1.0 - smoothstep(0.2, 0.6, n.z)); c *= 1.0 - 0.45*run; // desert varnish runs down the faces
  float m = mossK(p, n, moss); c = mix(c, mossC(p, n), m*0.95); float ft = smoothstep(26.0, 2.0, p.z + (wear - 0.5)*26.0); c = mix(c, earth(p, n), ft*0.75);
  s.a = c; s.rough = 0.85; s.e = vec3(0.0); s.th = 0.0; s.bump = mix(1.0, 0.5, m); return s; }
float rockR(vec3 p, vec3 n){ return tri(p, n, 105.0, 1.0).a*2.6 + tri(p, n, 46.0, 0.0).a*0.9; }
float stone(vec3 p, vec3 r, float s){ vec3 q = p + (vec3(vn(p/r.x*1.4 + s), vn(p/r.x*1.4 + s + 9.0), vn(p/r.x*1.4 + s + 17.0)) - 0.5)*r.x*0.55; float d = ell(q, r); return smax(d, dot(q, normalize(vec3(h1(s) - 0.5, h1(s + 1.0) - 0.2, 0.9))) - r.z*0.72, 3.0)*0.8; }
`;
HM.arch = { r: 78, top: 250, box: [-190, 196, 112], zs: 260, sh: [-150, -260, 480, 380], step: 0.62, glsl: HM_ROCK + `
vec2 map(vec3 p){ float bb = length((p - vec3(0, 0, 110))/vec3(1.35, 0.72, 1.0)) - 135.0; if (bb > 60.0) return vec2(bb*0.7, 0.0);
  vec3 q = p + (vec3(fb2(p/47.0), fb2(p/47.0 + 9.0), fb2(p/47.0 + 21.0)) - 0.5)*vec3(26.0, 20.0, 18.0); float z = layZ(p), e = ledge(z);
  float d = cone(q, vec3(-58, 4, -12), vec3(-44, 2, 96), 41.0, 27.0); d = smin(d, cone(q, vec3(-44, 2, 96), vec3(-66, 0, 168), 27.0, 36.0), 14.0);
  d = smin(d, cone(q, vec3(56, 0, -12), vec3(47, 0, 80), 34.0, 21.0), 14.0); d = smin(d, cone(q, vec3(47, 0, 80), vec3(62, 0, 150), 21.0, 27.0), 12.0);
  d = smin(d, cone(q, vec3(-70, 0, 178), vec3(24, 0, 192), 40.0, 25.0), 16.0); d = smin(d, cone(q, vec3(24, 0, 190), vec3(118, -4, 168), 25.0, 17.0), 14.0); // the lintel, longer than its legs
  d = smin(d, ell(q - vec3(-84, 0, 214), vec3(46, 34, 24)), 12.0);
  float fl = abs(fb2(vec3(p.xy/15.0, p.z/80.0)) - 0.5)*2.0; d -= e - 4.0*(1.0 - smoothstep(0.0, 0.30, fl))*smoothstep(0.42, 0.6, vn(p/31.0 + 3.0)); // beds stand out, joints cut in
  d -= (vn(p/5.0) - 0.5)*1.6; d *= 0.72;
  d = min(d, stone(p - vec3(6, 34, 6), vec3(22, 17, 15), 3.0)); d = min(d, stone(p - vec3(30, 52, 3), vec3(12, 10, 9), 5.0)); d = min(d, stone(p - vec3(-24, 48, 4), vec3(16, 12, 11), 8.0)); d = min(d, stone(p - vec3(86, 30, 3), vec3(13, 11, 9), 13.0));
  return un(vec2(d, 0.0), vec2(skirt(p, 98.0, 7.0), 1.0)); }
S surf(vec3 p, vec3 n, float m){ S s = rockS(p, n, 0.42); if (m > 0.5) { s.a = mix(earth(p, n), mossC(p, n), smoothstep(0.5, 0.62, fb(p/14.0))); s.bump = 1.0; } return s; }
float relief(vec3 p, vec3 n, float m){ return rockR(p, n); }` };

/* ---------- 2. the Stacks: balanced boulders on worn necks ---------- */
HM.hoodoo = { r: 50, top: 292, box: [-100, 106, 72], zs: 300, sh: [-90, -250, 380, 330], step: 0.62, glsl: HM_ROCK + `
float cap_(vec3 p, vec3 r, float s){ p.xy = rot(s)*p.xy; float d = ell(p, r); d = smax(d, -p.z - r.z*0.42, 9.0); d = smax(d, abs(p.x + p.y*0.35) - r.x*0.84, 10.0); return d; }
vec2 map(vec3 p){ float bb = length((p - vec3(0, 0, 130))/vec3(1.0, 1.0, 1.75)) - 88.0; if (bb > 50.0) return vec2(bb*0.7, 0.0);
  vec3 q = p + (vec3(fb2(p/33.0), fb2(p/33.0 + 9.0), fb2(p/33.0 + 21.0)) - 0.5)*vec3(15.0, 13.0, 10.0); float e = ledge(layZ(p));
  float d = cone(q, vec3(6, -6, -10), vec3(4, -6, 74), 37.0, 20.0); d = smin(d, cone(q, vec3(4, -6, 74), vec3(0, -6, 128), 20.0, 12.5), 10.0);
  float b = cap_(q - vec3(3, -6, 146), vec3(37, 31, 21), 0.4); float c = cone(q, vec3(2, -6, 160), vec3(-3, -6, 190), 14.0, 11.0), h = cap_((q - vec3(-9, -6, 221))*mat3(0.985, 0, 0.17, 0, 1, 0, -0.17, 0, 0.985), vec3(68, 50, 33), -0.3), k = cap_(q - vec3(8, -8, 262), vec3(23, 19, 14), 1.0);
  d = smin(d, b, 4.0); d = smin(d, c, 4.0); d = smin(d, h, 3.0); d = smin(d, k, 2.0);
  float d2 = cone(q, vec3(-33, 14, -10), vec3(-36, 14, 76), 21.0, 8.5); d2 = smin(d2, cap_(q - vec3(-38, 14, 92), vec3(28, 23, 15), 0.9), 3.0); d = smin(d, d2, 5.0);
  float d3 = cone(q, vec3(33, 23, -8), vec3(37, 25, 42), 17.0, 7.5); d3 = smin(d3, cap_(q - vec3(38, 25, 54), vec3(21, 18, 11), 0.2), 3.0); d = smin(d, d3, 5.0);
  float fl = abs(fb2(vec3(p.xy/10.0, p.z/60.0)) - 0.5)*2.0; d -= e*0.62 - 2.4*(1.0 - smoothstep(0.0, 0.28, fl))*smoothstep(0.42, 0.6, vn(p/27.0 + 3.0)); d -= (vn(p/4.0) - 0.5)*1.3; d *= 0.72;
  d = min(d, stone(p - vec3(4, 46, 4), vec3(13, 11, 9), 3.0)); d = min(d, stone(p - vec3(-14, 55, 2), vec3(7, 6, 5), 5.0));
  return un(vec2(d, 0.0), vec2(skirt(p, 66.0, 7.0), 1.0)); }
S surf(vec3 p, vec3 n, float m){ S s = rockS(p, n, 0.25); if (m > 0.5) { s.a = mix(earth(p, n), mossC(p, n), smoothstep(0.52, 0.64, fb(p/14.0))); s.bump = 1.0; } return s; }
float relief(vec3 p, vec3 n, float m){ return rockR(p, n); }` };

/* ---------- 3. the Lantern: a fungus as tall as a ship, with a curtain of glowing threads ---------- */
HM.lantern = { r: 72, top: 345, back: 170, box: [-196, 196, 96], zs: 350, sh: [-180, -330, 560, 480], step: 0.66, glsl: `
vec3 stem(float z){ return vec3(16.0*sin(z/72.0) - 6.0*sin(z/31.0), 8.0*sin(z/58.0 + 0.6), z); }
/* cap: a bell turned about z with a wavy rolled rim. R radius, H height; returns distance; hangs = threads under it */
float bell(vec3 p, float R, float H, float s, out float e_, out float an){ float a = atan(p.y, p.x), r = length(p.xy), rim = 1.0 + 0.055*sin(a*5.0 + s) + 0.035*sin(a*9.0 + s*2.3) + 0.018*sin(a*17.0 + s); r /= rim; float e = clamp(r/R, 0.0, 1.0); e_ = r/R; an = a;
  float up = H*pow(max(0.0, 1.0 - pow(e, 2.3)), 0.62) + H*0.16*exp(-e*e*26.0), lo = up - mix(H*0.55, 7.0, smoothstep(0.0, 0.85, e)); up -= 1.6*smoothstep(0.35, 0.95, e)*(0.5 + 0.5*cos(a*52.0));
  float d = max(p.z - up, lo - p.z)*mix(0.72, 0.42, smoothstep(0.55, 0.95, e)); d = max(d, (r - R)*0.8); d = smin(d, length(vec2(r - R*0.975, p.z + 1.5)) - 5.2, 6.0); return d; }
float hang(vec3 p, float R, float N, float len, float s){ if (p.z > 6.0) return length(vec2(max(abs(length(p.xy) - R) - 4.0, 0.0), p.z - 6.0))*0.8 + 1.0; float a = atan(p.y, p.x), r = length(p.xy), st = 6.2831853/N, best = 1e3;
  for (float k = -1.0; k <= 1.0; k += 1.0){ float i = floor(a/st) + k; float h = h1(mod(i + N, N)*1.7 + s), l = len*(0.35 + 0.65*h*h + 0.25*h1(i + s + 4.0)), ac = (i + 0.5 + (h - 0.5)*0.6)*st, rr = R*(0.99 - 0.16*h1(i*3.1 + s)); vec2 c = vec2(cos(ac), sin(ac))*(rr + 3.0*sin(p.z/17.0 + h*9.0)); vec3 q = vec3(p.xy - c, p.z);
    float zc = clamp(q.z, -l, 4.0), wd = mix(1.7, 0.7, clamp(-zc/l, 0.0, 1.0)); float d = length(q - vec3(0, 0, zc)) - wd; d = smin(d, length(q + vec3(0, 0, l)) - (2.3 + 1.6*h), 2.5); best = min(best, d); } return best*0.72; }
float gE, gA, gW;
vec2 map(vec3 p){ float bb = length((p - vec3(0, 0, 190))/vec3(1.0, 1.0, 1.05)) - 205.0; if (bb > 60.0) return vec2(bb*0.8, 0.0);
  vec2 res = vec2(skirt(p, 92.0, 9.0), 1.0); vec3 c = stem(clamp(p.z, 0.0, 268.0)); vec2 o = p.xy - c.xy; float a = atan(o.y, o.x), z = p.z;
  float tw = a + z*0.012, rad = 17.5 + 9.0*exp(-z/70.0) + 34.0*exp(-max(z, 0.0)/17.0)*(0.55 + 0.45*cos(tw*6.0 + sin(tw*2.0)*1.5)) + 5.0*smoothstep(200.0, 262.0, z); rad += 2.2*sin(tw*11.0 + 2.0*sin(z/19.0))*exp(-z/160.0) + 1.5*(fb2(vec3(o/6.0, z/28.0)) - 0.5)*4.0;
  float d = (length(o) - rad)*0.62; d = max(d, z - 292.0); // the stalk with its roots
  vec3 A = stem(118.0), B = stem(82.0), C = stem(168.0); d = smin(d, cone(p, A, vec3(-84, 34, 160), 11.0, 7.0)*0.9, 12.0); d = smin(d, cone(p, vec3(-84, 34, 160), vec3(-92, 40, 184), 7.0, 6.5)*0.9, 6.0); d = smin(d, cone(p, B, vec3(76, 46, 104), 9.0, 6.0)*0.9, 12.0); d = smin(d, cone(p, vec3(76, 46, 104), vec3(84, 50, 128), 6.0, 5.0)*0.9, 6.0);
  float rg = length(vec2(length(o) - rad - 5.0, (z - 226.0 + 5.0*sin(a*7.0))*0.5)) - 4.0; d = smin(d, rg*0.7, 7.0); // a torn ring
  res = un(res, vec2(d, 2.0));
  float e, an; float b = bell(p - vec3(stem(268.0).xy, 262.0), 150.0, 74.0, 0.0, e, an); if (b < res.x) { res = vec2(b, 3.0); gE = e; gA = an; gW = 150.0; } res = un(res, vec2(hang(p - vec3(stem(268.0).xy, 262.0), 146.0, 74.0, 165.0, 1.0), 4.0)); res = un(res, vec2(hang(p - vec3(stem(268.0).xy, 268.0), 104.0, 44.0, 84.0, 5.0), 4.0));
  b = bell(p - vec3(-93, 40, 180), 58.0, 32.0, 2.0, e, an); if (b < res.x) { res = vec2(b, 3.0); gE = e; gA = an; gW = 58.0; } res = un(res, vec2(hang(p - vec3(-93, 40, 180), 55.0, 40.0, 58.0, 9.0), 4.0));
  b = bell(p - vec3(85, 50, 124), 42.0, 24.0, 4.0, e, an); if (b < res.x) { res = vec2(b, 3.0); gE = e; gA = an; gW = 42.0; } res = un(res, vec2(hang(p - vec3(85, 50, 124), 40.0, 30.0, 40.0, 13.0), 4.0));
  return res; }
const vec3 GL = vec3(0.10, 0.86, 0.80);
S surf(vec3 p, vec3 n, float m){ S s; s.rough = 0.8; s.e = vec3(0.0); s.th = 0.0; s.bump = 1.0; vec4 t = tri(p, n, 80.0, 3.0);
  if (m < 1.5) { s.a = mix(earth(p, n), mossC(p, n), smoothstep(0.42, 0.55, fb(p/14.0))); return s; }
  if (m < 2.5) { float k = fb(vec3(p.xy/9.0, p.z/40.0)); s.a = mix(vec3(0.30, 0.215, 0.20), vec3(0.62, 0.50, 0.42), k)*(0.30 + 1.3*t.a); s.a = mix(s.a, vec3(0.16, 0.055, 0.10)*(0.5 + t.a), smoothstep(150.0, 270.0, p.z + 40.0*(k - 0.5))*0.7); float mo = smoothstep(90.0, 10.0, p.z + 70.0*(fb(p/20.0) - 0.5))*smoothstep(0.38, 0.52, fb(p/12.0 + 5.0)); s.a = mix(s.a, mossC(p, n), mo*0.9); s.th = 0.12;
    float sp = smoothstep(0.80, 0.86, vn(p/6.5 + 40.0)); s.e = GL*sp*0.55*smoothstep(8.0, 40.0, p.z); s.a = mix(s.a, vec3(0.30, 0.75, 0.68), sp*0.8); return s; }
  if (m < 3.5) { map(p); float e = clamp(gE, 0.0, 1.0), a = gA, k = fb(p/19.0), fib = fb2(vec3(cos(a)*30.0, sin(a)*30.0, e*2.0)); float sc = gW/150.0; // wine-red velvet, violet to the rim, pale scales, veins of light
    vec3 c = mix(vec3(0.040, 0.010, 0.018), vec3(0.150, 0.020, 0.040), smoothstep(0.0, 0.75, e + (k - 0.5)*0.5)); c = mix(c, vec3(0.110, 0.060, 0.140), smoothstep(0.66, 0.97, e)*0.85); c *= (0.62 + 0.6*k)*(0.75 + 0.5*fib);
    vec2 u = vec2(cos(a), sin(a))*e*gW/(13.0*mix(1.0, 0.7, step(sc, 0.9))), ci = floor(u); float best = 9.0, bh = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 q = ci + vec2(x, y); float h = h2(q + gW); vec2 c2 = q + 0.5 + (vec2(h, h2(q + 7.0 + gW)) - 0.5)*0.8; float dd = length(u - c2)*(0.75 + 0.6*vn(vec3(u*3.0, 1.0)))/(0.12 + 0.36*h*h); if (dd < best) { best = dd; bh = h; } }
    float wart = smoothstep(1.0, 0.75, best)*step(e, 0.90)*step(0.25, n.z)*step(0.40, bh); c = mix(c, vec3(0.36, 0.27, 0.19)*(0.40 + 0.9*k), wart*0.9); 
    float rays = smoothstep(0.55, 0.95, cos(a*26.0 + 2.0*sin(e*9.0 + a*3.0)))*smoothstep(0.62, 0.95, e), rm = smoothstep(0.972, 0.998, gE); s.a = mix(c, vec3(0.30, 0.34, 0.36), rm*0.6); s.th = 0.35; s.rough = 0.55; s.bump = 0.25; s.e = GL*(rm*(0.12 + 0.55*fib*smoothstep(0.35, 0.65, vn(vec3(cos(a)*6.0, sin(a)*6.0, 2.0)))) + rays*0.22*smoothstep(0.70, 1.0, e)) + GL*wart*step(0.80, bh)*0.16; if (n.z < -0.1) { s.e = GL*0.5; }
    float mo = smoothstep(0.55, 0.66, fb(p/26.0 + 31.0))*smoothstep(0.6, 0.2, e); s.a = mix(s.a, mossC(p, n), mo*0.6*(1.0 - wart)); return s; }
  s.a = vec3(0.45, 0.80, 0.76); s.th = 0.8; s.rough = 0.4; s.bump = 0.0; s.e = GL*(0.50 + 0.5*vn(p/9.0)); return s; }
float relief(vec3 p, vec3 n, float m){ return tri(p, n, 80.0, 3.0).a*(m > 2.5 ? 1.0 : 3.4); }` };

/* ---------- 4. the Old One: a horned skull the size of a house ---------- */
const HM_BONE = `
vec3 boneC(vec3 p, vec3 n){ vec4 t = tri(p, n, 85.0, 2.0); float k = fb(p/22.0); vec3 c = mix(vec3(0.36, 0.28, 0.18), vec3(0.66, 0.58, 0.45), smoothstep(0.25, 0.7, k*0.6 + t.a*0.5)); return c*(0.55 + 0.75*t.a); }
S boneS(vec3 p, vec3 n, float moss){ S s; s.a = boneC(p, n); float cr = abs(fb(p/21.0 + 4.0) - 0.5); s.a *= 1.0 - 0.6*(1.0 - smoothstep(0.0, 0.018, cr))*smoothstep(0.45, 0.6, vn(p/40.0)); // splits
  float m = mossK(p, n, moss); s.a = mix(s.a, mossC(p, n), m*0.95); float ft = smoothstep(30.0, 0.0, p.z + 30.0*(fb(p/13.0) - 0.5)); s.a = mix(s.a, earth(p, n)*1.25, ft*0.8); s.rough = 0.62; s.e = vec3(0.0); s.th = 0.0; s.bump = 1.0; return s; }
float boneR(vec3 p, vec3 n){ return tri(p, n, 85.0, 2.0).a*1.5 + vn(vec3(p.xy/1.5, p.z/8.0))*0.25; }
`;
HM.skull = { r: 80, top: 285, back: 235, box: [-205, 205, 150], zs: 290, sh: [-190, -270, 560, 440], step: 0.68, glsl: HM_BONE + `
const mat2 RR = mat2(-0.72, -0.69, 0.69, -0.72); // the snout points down and left, at whoever comes up to it
float horn(vec3 q, vec3 a, vec3 b, vec3 c, vec3 d, float r, float cut){ float s = 1e3, t0 = 1e3; vec3 pr = a; float pt = r; for (int i = 1; i <= 9; i++){ float t = float(i)/9.0; if (t > cut) break; float u = 1.0 - t; vec3 x = a*u*u*u + b*3.0*u*u*t + c*3.0*u*t*t + d*t*t*t; float rr = r*(1.0 - t*0.93); s = smin(s, cone(q, pr, x, pt, rr), 2.0); pr = x; pt = rr; } return s; }
vec2 map(vec3 p){ float bb = length((p - vec3(0, 0, 90))/vec3(1.0, 0.9, 1.0)) - 205.0; if (bb > 60.0) return vec2(bb*0.8, 0.0);
  vec2 res = vec2(skirt(p, 104.0, 8.0), 1.0); vec3 q = vec3(RR*p.xy, p.z); q.x += 6.0; q.z += 7.0 + q.x*0.10; float sd = sign(q.y); vec3 s = vec3(q.x, abs(q.y), q.z); // it lies on its jaw, a little on its side
  float d = ell(s - vec3(-42, 0, 74), vec3(58, 47, 47)); d = smin(d, cone(s, vec3(-12, 0, 66), vec3(82, 0, 46), 41.0, 21.0), 18.0); d = smin(d, ell(s - vec3(94, 0, 40), vec3(27, 24, 19)), 14.0);
  d = smin(d, cone(s, vec3(-34, 40, 92), vec3(28, 35, 82), 14.0, 9.0), 10.0); d = smin(d, cone(s, vec3(28, 35, 82), vec3(80, 13, 66), 9.0, 6.0), 9.0); // brow and nose ridge
  d = smin(d, cone(s, vec3(-52, 46, 48), vec3(26, 42, 36), 12.0, 10.0), 8.0); d = smin(d, cone(s, vec3(26, 42, 36), vec3(88, 21, 26), 10.0, 9.0), 8.0); // cheekbone, upper jaw
  d = smin(d, cone(s, vec3(-66, 0, 112), vec3(-16, 0, 118), 9.0, 5.0), 14.0);
  float sock = ell(s - vec3(0, 45, 68), vec3(23, 25, 19)); d = smax(d, -sock, 5.0); d = smax(d, -ell(s - vec3(-42, 53, 70), vec3(22, 15, 15)), 6.0); d = smax(d, -ell((s - vec3(56, 27, 47))*vec3(1, 1, 1), vec3(18, 9, 7)), 4.0); d = smax(d, -ell(s - vec3(106, 8.5, 53), vec3(14, 5.5, 9)), 3.0);
  float su = abs(s.y + 3.0*sin(s.x/6.0) + 1.5*sin(s.x/2.7)); d += 1.6*(1.0 - smoothstep(0.0, 1.4, su))*step(30.0, s.z); d += (fb2(p/17.0) - 0.5)*3.6; // the seam of the skull
  float jaw = cone(s, vec3(-56, 40, 26), vec3(20, 39, 12), 11.0, 10.0); jaw = smin(jaw, cone(s, vec3(20, 39, 12), vec3(96, 14, 9), 10.0, 9.0), 6.0); jaw = smin(jaw, cone(s, vec3(-56, 40, 26), vec3(-58, 44, 58), 11.0, 8.0), 8.0); d = min(d, jaw*0.9);
  { float x = clamp(floor((s.x - 6.0)/10.5 + 0.5), 0.0, 8.0), xc = 6.0 + x*10.5, yy = mix(43.0, 19.0, smoothstep(6.0, 100.0, xc)), l = 13.0 + 9.0*h1(x + 3.0*sd) + 9.0*step(6.5, x); if (h1(x*7.0 + sd) > 0.16) d = smin(d, cone(s, vec3(xc, yy, 33), vec3(xc + 2.0, yy + 2.0, 33.0 - l), 4.6, 0.8), 2.0); }
  res = un(res, vec2(d*0.85, 2.0));
  float ho = sd > 0.0 ? horn(s, vec3(-58, 30, 100), vec3(-150, 74, 96), vec3(-168, 128, 230), vec3(-40, 118, 268), 23.0, 1.0) : horn(s, vec3(-58, 30, 100), vec3(-150, 74, 96), vec3(-168, 128, 230), vec3(-40, 118, 268), 23.0, 0.34); // one is broken off
  float h2_ = horn(s, vec3(-6, 32, 100), vec3(-20, 60, 124), vec3(4, 74, 150), vec3(34, 66, 164), 10.0, 1.0); ho = min(ho, h2_); 
  ho -= 1.3*sin(length(s - vec3(-58, 30, 100))/3.4 + vn(p/8.0)*3.0)*smoothstep(150.0, 40.0, s.z - 60.0)*0.6; if (ho < res.x) res = vec2(ho*0.82, 3.0);
  { float g = 1e3; for (int i = 0; i < 6; i++){ float f = float(i); vec3 c = vec3(-8.0 + 5.5*f*0.7, 28.0 + 4.0*h1(f), 52.0 + 4.0*h1(f + 5.0)); float st = cone(s, c, c + vec3(1, 5, 7.0 + 5.0*h1(f + 2.0)), 1.1, 0.9); vec3 t = c + vec3(1, 5, 7.0 + 5.0*h1(f + 2.0)); g = min(g, min(st, ell(s - t, vec3(4.6, 4.6, 2.6)))); } if (g < res.x) res = vec2(g*0.8, 4.0); } // small fungi living in the sockets
  return res; }
const vec3 GL = vec3(0.10, 0.86, 0.80);
S surf(vec3 p, vec3 n, float m){ S s; if (m < 1.5) { s.a = mix(earth(p, n), mossC(p, n), smoothstep(0.42, 0.55, fb(p/14.0))); s.rough = 0.9; s.e = vec3(0.0); s.th = 0.0; s.bump = 1.0; return s; }
  if (m > 3.5) { s.a = vec3(0.14, 0.36, 0.33); s.rough = 0.5; s.e = GL*(0.10 + 0.75*smoothstep(0.35, 0.75, vn(p/1.7))); s.th = 0.3; s.bump = 0.0; return s; }
  s = boneS(p, n, 0.62); vec3 q = vec3(RR*p.xy, p.z); q.x += 6.0; q.z += 7.0 + q.x*0.10; vec3 a = vec3(q.x, abs(q.y), q.z);
  if (m > 2.5) { float k = fb(vec3(p.xy/10.0, p.z/26.0)); s.a *= mix(vec3(0.62, 0.46, 0.33), vec3(0.95, 0.88, 0.78), smoothstep(120.0, 240.0, p.z + k*50.0)); }
  float in_ = smoothstep(26.0, 10.0, length(a - vec3(0, 36, 65))); s.a *= 1.0 - 0.75*in_; s.e = GL*in_*0.13; return s; }
float relief(vec3 p, vec3 n, float m){ return m < 1.5 ? tri(p, n, 70.0, 0.0).a*2.0 : boneR(p, n); }` };

/* ---------- 5. the Ribs: the rest of it, standing open, tall enough to walk through. One cell per rib, each with its own depth; the backbone is a sheet of its own (HM.spine) ---------- */
const HM_RIBS = HM_BONE + `
bool gAll = false; float rib(vec3 p, float i, float sd){ float k = 1.0 - 0.045*(i - 2.5)*(i - 2.5)*0.55, h = h1(i*3.0 + sd*1.7 + 5.0); if (i > 5.5 || i < 0.5) return 1e3; float lean = (h - 0.5)*26.0 + 10.0, cut = h < 0.24 ? 0.55 : 1.0; vec3 pr = vec3(0, 12, 6), P[7]; float s = 1e3;
  P[0] = vec3(0, 10, 9); P[1] = vec3(0, 44, 6); P[2] = vec3(0, 82, 30); P[3] = vec3(0, 98, 74); P[4] = vec3(0, 92, 120); P[5] = vec3(0, 68, 160); P[6] = vec3(0, 34, 184);
  float R[7]; R[0] = 9.0; R[1] = 8.5; R[2] = 8.6; R[3] = 7.8; R[4] = 6.8; R[5] = 5.2; R[6] = 2.2;
  for (int j = 0; j < 6; j++){ if (float(j)/6.0 > cut) break; vec3 a = P[j]*k, b = P[j + 1]*k; a.x += lean*a.z*a.z/33000.0*k; b.x += lean*b.z*b.z/33000.0*k; s = smin(s, cone(p*vec3(0.8, 1, 1), a*vec3(0.8, 1, 1), b*vec3(0.8, 1, 1), R[j]*k, R[j + 1]*k), 3.0); } return s; }
vec2 map(vec3 p){ bool all = gAll || uCut.x < -1e4; p = p.yxz; float bb = box(p - vec3(0, 0, 90), vec3(225, 108, 105), 20.0); if (bb > 40.0) return vec2(bb*0.85, 0.0);
  float yc = 16.0*sin(p.x/120.0); vec3 q = vec3(p.x, p.y - yc, p.z); float sd = sign(q.y); vec3 s = vec3(q.x, abs(q.y), q.z); vec2 res = vec2(1e3, 0.0);
  float x = (p.x + 174.0)/58.0, i = floor(x + 0.5); float d = 1e3; if (all) for (float k = -1.0; k <= 1.0; k += 1.0) d = min(d, rib(s - vec3((i + k)*58.0 - 174.0, 0, 0), i + k, sd)); else if (uCut.x > -0.5) return vec2((rib(s - vec3(uCut.x*58.0 - 174.0, 0, 0), uCut.x, sd) + (fb2(p/13.0) - 0.5)*2.2)*0.85, 2.0);
  float v = 29.0, j = clamp(floor(p.x/v + 0.5), -6.0, 6.0), sz = 1.0 - 0.09*max(0.0, abs(j) - 3.0); vec3 b = q - vec3(j*v, 0, -2); float ve = cone(b, vec3(-9, 0, 0), vec3(9, 0, 0), 12.0*sz, 13.5*sz); ve = smin(ve, cone(b, vec3(0, 0, 6), vec3(-7, 0, 23.0*sz), 5.5, 2.5), 5.0); ve = smin(ve, cone(vec3(b.x, abs(b.y), b.z), vec3(0, 8, 4), vec3(-4, 22, 6), 5.0, 3.0), 4.0); // half-buried backbone
  d = smin(d, ve, 5.0); d += (fb2(p/13.0) - 0.5)*2.2; res = un(res, vec2(d*0.85, 2.0));
  float mo = (s.y/ (30.0 + 9.0*vn(vec3(p.x/20.0, 0, 0)))), mz = 5.0*(1.0 - smoothstep(0.2, 1.0, mo)) + 2.6*(fb2(vec3(p.xy/7.0, 0)) - 0.5) - 1.4*smoothstep(0.8, 1.1, mo) - 6.0*smoothstep(160.0, 190.0, abs(p.x) + 14.0*vn(p/11.0)); res = un(res, vec2((p.z - mz)*0.75, 1.0)); return res; }
S surf(vec3 p, vec3 n, float m){ S s; if (m < 1.5) { s.a = mix(earth(p, n), mossC(p, n), smoothstep(0.40, 0.52, fb(p/14.0))); s.rough = 0.9; s.e = vec3(0.0); s.th = 0.0; s.bump = 1.0; return s; } s = boneS(p, n, 0.66); return s; }
float relief(vec3 p, vec3 n, float m){ return m < 1.5 ? tri(p, n, 70.0, 0.0).a*2.0 : boneR(p, n); }`;
HM.ribs = { r: 34, top: 205, back: 60, box: [-124, 124, 70], zs: 210, sh: [-2, -2, 4, 4], step: 0.7, all: true, parts: [1, 2, 3, 4, 5].map(i => ({ id: i, y: i * 58 - 174 })), glsl: HM_RIBS };
HM.spine = { r: 40, top: 40, back: 36, box: [-64, 64, 400], zs: 210, sh: [-150, -140, 520, 540], step: 0.7, all: true, parts: [{ id: -2, y: -196 }], glsl: HM_RIBS };


/* ---------- 6. the Seed Ship: a colony lander, nose down since before the war, flowering ---------- */
HM.ship = { r: 80, top: 318, box: [-140, 214, 124], zs: 320, sh: [-130, -320, 540, 460], step: 0.68, glsl: `
const vec3 AX = normalize(vec3(0.34, -0.10, 0.93)); 
vec3 loc(vec3 p){ vec3 x = normalize(cross(vec3(0, 1, 0), AX)), y = cross(AX, x); p -= vec3(-14, 6, -6); return vec3(dot(p, x), dot(p, y), dot(p, AX)); } // z runs up the hull, y faces the camera
float vines(vec3 q, float a){ float s = 0.0, z = q.z; for (int i = 0; i < 5; i++){ float f = float(i), c = f*1.31 + 0.7*sin(z/(38.0 + 9.0*f) + f*2.0) + z*0.004*(mod(f, 2.0)*2.0 - 1.0); float w = 4.5 + 8.0*vn(vec3(z/22.0, f, 3.0)); float dd = abs(mod(a - c + 3.14159, 6.28318) - 3.14159)*44.0; s = max(s, 1.0 - smoothstep(w*0.55, w, dd)); } s *= smoothstep(250.0, 150.0, z + 60.0*(vn(vec3(a*2.0, z/40.0, 1.0)) - 0.5)); return max(s, smoothstep(72.0, 34.0, z + 46.0*(fb2(vec3(cos(a)*2.0, sin(a)*2.0, z/30.0)) - 0.5))); }
vec2 map(vec3 p){ float bb = length((p - vec3(40, -10, 145))/vec3(0.95, 0.8, 1.25)) - 140.0; if (bb > 60.0 && p.z > 44.0) return vec2(min(bb*0.7, p.z - 38.0), 0.0);
  vec2 res = vec2(1.0, 1.0); { float a = atan(p.y, p.x), r = length(p.xy)/(1.0 + 0.10*sin(a*3.0 + 1.0) + 0.07*sin(a*7.0)); float h = 22.0*exp(-pow((r - 60.0)/19.0, 2.0)) + 9.0*(1.0 - smoothstep(50.0, 104.0, r)) + 9.0*(fb2(vec3(p.xy/15.0, 2.0)) - 0.5)*smoothstep(108.0, 80.0, r) - 2.0*smoothstep(94.0, 112.0, r); res = vec2((p.z - h)*0.6, 1.0); } // earth thrown up by the fall
  vec3 q = loc(p); float r = length(q.xy), a = atan(q.y, q.x), z = q.z; float R = 43.0*smoothstep(-70.0, 40.0, z)*(1.0 - 0.0*z) + 1.5*smoothstep(206.0, 214.0, z);
  R -= 1.0*(1.0 - smoothstep(0.0, 1.1, abs(mod(z, 34.0) - 17.0))); float se = abs(mod(a + 0.3*step(0.5, fract(floor((z + 17.0)/34.0)*0.5)), 0.785398) - 0.392699)*43.0; R -= 0.8*(1.0 - smoothstep(0.0, 0.9, se)); // plating
  R -= 3.0*smoothstep(0.55, 0.75, fb2(vec3(cos(a)*1.8, sin(a)*1.8, z/50.0) + 3.0)); // dents
  float d = max(r - R, z - 246.0); d = max(d, -(max(r - 36.0, 238.0 - z)));
  for (int i = 0; i < 3; i++){ vec2 rg = vec2(r - 43.5, z - (62.0 + 75.0*float(i))); d = min(d, max(abs(rg.x) - 2.2, abs(rg.y) - 3.2) - 0.6); }
  float hole = ell(q - vec3(-14, 42, 96), vec3(17, 22, 25)); hole += 5.0*(vn(p/5.0) - 0.5); float shell = max(d, 37.0 - r); d = max(d, -max(hole, 0.0 - 99.0)); // torn open
  res = un(res, vec2(d*0.8, 2.0)); res = un(res, vec2(max(max(r - 34.0, z - 236.0), -z)*0.9, 5.0));
  { float an = mod(a + 0.35, 2.0943951) - 1.0471976; vec3 f = vec3(r*cos(an), r*sin(an), z); float fo = 42.0 + (z - 150.0)*0.66 - 0.0, tp = 270.0 - (f.x - 42.0)*0.10; float fin = max(max(abs(f.y) - 3.2 - 1.5*smoothstep(70.0, 40.0, f.x), f.x - min(fo, 100.0)), max(150.0 - z, z - tp)); fin = max(fin, 40.0 - f.x); fin = max(fin, (f.x + 0.9*(z) - 352.0)*0.7); res = un(res, vec2(fin*0.8, 3.0)); } // three fins
  { float d2 = 1e3; for (int i = 0; i < 4; i++){ float f = float(i)*1.5708 + 0.5; vec3 c = q - vec3(cos(f)*20.0, sin(f)*20.0, 252.0); if (i == 3) c = q - vec3(0, 0, 250.0); float rr = length(c.xy), br = 6.5 + 8.0*smoothstep(-14.0, 26.0, c.z); d2 = min(d2, max(max(abs(rr - br) - 1.3, c.z - 24.0), -16.0 - c.z)); } res = un(res, vec2(d2*0.7, 4.0)); } // engine bells, open to the sky
  float vi = vines(q, a); if (vi > 0.02 && z < 246.0) { float lf = (vn(p/2.6)*0.6 + vn(p/6.0)*0.8); float dv = (r - R - 7.0*vi*lf + 1.2)*0.5; if (dv < res.x && vi > 0.12) res = vec2(dv, 6.0); }
  return res; }
S surf(vec3 p, vec3 n, float m){ S s; s.rough = 0.8; s.e = vec3(0.0); s.th = 0.0; s.bump = 1.0; vec3 q = loc(p); float a = atan(q.y, q.x), z = q.z, k = fb(p/18.0);
  if (m < 1.5) { s.a = mix(earth(p, n), mossC(p, n), smoothstep(0.46, 0.58, fb(p/15.0))); return s; }
  if (m > 5.5) { float v = vn(p/2.6)*0.6 + vn(p/6.0)*0.4; s.a = mix(vec3(0.030, 0.052, 0.014), vec3(0.15, 0.185, 0.035), smoothstep(0.3, 0.75, v))*(0.8 + 0.5*k); vec3 g = floor(p/6.0); float h = h3(g + 3.0), fl = smoothstep(2.6, 1.7, length(p - (g + 0.5 + (vec3(h, h3(g + 9.0), h3(g + 5.0)) - 0.5)*0.5)*6.0))*step(0.70, h)*smoothstep(0.45, 0.55, fb(p/24.0 + 8.0)); s.a = mix(s.a, mix(vec3(0.72, 0.10, 0.34), vec3(0.85, 0.42, 0.60), h3(g + 1.0)), fl); s.th = 0.35; s.bump = 0.0; return s; }
  if (m > 4.5) { s.a = vec3(0.035, 0.030, 0.028); float g = smoothstep(0.9, 0.97, sin(z*0.8))*0.5; s.a += g*0.03; s.e = vec3(1.0, 0.52, 0.12)*smoothstep(0.76, 0.80, vn(floor(p/vec3(4.0, 4.0, 5.0)) + 0.5))*0.7; s.bump = 0.0; return s; }
  vec4 t = tri(q, normalize(vec3(cos(a), sin(a), 0.001) + n*0.01), 95.0, 5.0); vec3 rust = pow(t.rgb, vec3(0.9))*vec3(1.15, 0.72, 0.48);
  if (m > 3.5) { s.a = mix(vec3(0.06, 0.055, 0.055), vec3(0.20, 0.10, 0.055), k); s.rough = 0.5; return s; }
  vec3 c = vec3(0.70, 0.69, 0.64)*(0.72 + 0.5*k); float bl = step(188.0, z)*step(z, 206.0) + step(212.0, z)*step(z, 218.0); c = mix(c, vec3(0.030, 0.150, 0.205), m > 2.5 ? 1.0 : bl); // white hull, sea-blue bands and fins
  if (m < 2.5) { vec2 uv = vec2((a - 1.25)*43.0/128.0 + 0.5, 0.5 - (z - 150.0)/128.0); if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) { float st = tx(uv, float(NTEX), 0.0).r; c = mix(c, vec3(0.030, 0.150, 0.205), st*smoothstep(0.25, 0.45, vn(p/4.0)*0.5 + k*0.6)); } float pn = h2(vec2(floor((a + 3.2)/0.785), floor((z + 17.0)/34.0))); c *= 0.86 + 0.22*pn; }
  float wear = smoothstep(0.50, 0.64, k*0.55 + t.a*0.25 + 0.3*vn(vec3(q.xy/4.0, z/45.0)) + 0.10*smoothstep(120.0, 0.0, z)); s.rough = mix(0.45, 0.9, wear); c = mix(c, rust*(0.35 + t.a), wear*0.92); float run = smoothstep(0.62, 0.78, vn(vec3(a*13.0, z/70.0, 2.0)))*smoothstep(0.3, 0.6, k); c = mix(c, vec3(0.20, 0.085, 0.035), run*0.6);
  float sc = smoothstep(26.0, 5.0, length(vec3(q.xy, z) - vec3(-14, 42, 96)) - 16.0); c *= 1.0 - 0.75*sc*(0.5 + 0.5*vn(p/5.0)); c = mix(c, mossC(p, n), mossK(p, n, 0.5)*0.8); s.a = mix(c, earth(p, n), smoothstep(46.0, 16.0, p.z + 34.0*(k - 0.5))*0.7); s.bump = 0.5*wear + 0.15; return s; }
float relief(vec3 p, vec3 n, float m){ return m < 1.5 ? tri(p, n, 70.0, 0.0).a*2.4 : tri(p, n, 60.0, 5.0).a*1.4; }` };

/* ---------- 7. the Spires: a clay city of something that has moved out, or not ---------- */
HM.spires = { r: 78, top: 372, back: 160, box: [-128, 136, 104], zs: 375, sh: [-130, -350, 520, 480], step: 0.62, glsl: `
vec4 T(int i){ return i == 0 ? vec4(4, -14, 352, 33) : i == 1 ? vec4(-42, -2, 236, 25) : i == 2 ? vec4(46, -20, 262, 25) : i == 3 ? vec4(-14, 28, 158, 22) : i == 4 ? vec4(38, 24, 128, 19) : i == 5 ? vec4(-62, 24, 96, 17) : i == 6 ? vec4(68, 8, 84, 15) : i == 7 ? vec4(8, 52, 66, 15) : vec4(-34, 54, 46, 13); }
vec4 gT; float gW;
vec2 map(vec3 p){ float bb = length((p - vec3(0, 0, 140))/vec3(0.72, 0.72, 1.5)) - 158.0; if (bb > 60.0) return vec2(bb*0.6, 0.0);
  float d = 1e3; gW = 9.0; vec3 q = p + (vec3(fb2(p/36.0), fb2(p/36.0 + 9.0), 0.5) - 0.5)*vec3(15, 15, 0);
  for (int i = 0; i < 9; i++){ vec4 t = T(i); vec2 c = t.xy + vec2(8.0*sin(q.z/70.0 + float(i)*2.0), 5.0*sin(q.z/55.0 + float(i))); vec2 o = q.xy - c; float h = clamp(q.z/t.z, 0.0, 1.0), a = atan(o.y, o.x); float R = t.w*(1.35 - 0.35*smoothstep(0.0, 0.16, h))*pow(max(1.0 - h, 0.0), 0.62) + 1.2 + t.w*0.13*sin(h*19.0 + float(i))*(1.0 - h); float R0 = R; R *= 1.0 + 0.13*sin(a*7.0 + h*5.0 + float(i)) + 0.05*sin(a*15.0);
    float e = length(vec2(max(length(o) - R, 0.0), max(q.z - t.z, 0.0))); if (length(o) < R && q.z < t.z) e = max(length(o) - R, q.z - t.z); e *= 0.8;
    // windows: rows of slots with light behind them
    float row = floor((q.z - 22.0)/25.0), zc = 22.0 + (row + 0.5)*25.0, n = floor(max(3.0, R0*0.28)), st = 6.2831853/n, aa = a + row*1.3 + float(i), k = floor(aa/st), ac = (k + 0.5)*st; vec2 w = vec2((aa - ac)*R0, q.z - zc); float ok = step(0.38, h2(vec2(k + 7.0, row + float(i)*13.0)))*step(5.0, R)*step(22.0, q.z); 
    float sz = clamp(R*0.16, 1.8, 4.2), win = max(length(vec2(w.x, w.y - clamp(w.y, -sz*1.3, sz*0.9))) - sz*(1.0 - 0.25*clamp(w.y/sz, -1.0, 1.0)), R - 6.5 - length(o)); if (ok > 0.5) { float hood = length(vec3(w.x, max(0.0, abs(w.y - sz*1.7) - 0.3), length(o) - R)) - sz*0.75; e = smin(e, max(hood, -(length(vec2(w.x, w.y)) - sz)), 2.0); e = max(e, -win); }
    if (e < d) { gT = t; gW = ok > 0.5 ? win : 9.0; } d = smin(d, e, 9.0); }
  d -= (n1(q.z/6.5 + fb2(p/20.0)*3.0) - 0.5)*2.4*0.7 + (vn(p/3.6) - 0.5)*1.4; vec2 res = vec2(d*0.62, 2.0); return un(res, vec2(skirt(p, 100.0, 12.0), 1.0)); }
S surf(vec3 p, vec3 n, float m){ S s; s.rough = 0.85; s.e = vec3(0.0); s.th = 0.0; s.bump = 1.0; float k = fb(p/20.0); vec4 t = tri(p, n, 75.0, 6.0);
  if (m < 1.5) { s.a = mix(earth(p, n)*vec3(0.8, 0.7, 0.8), mossC(p, n), smoothstep(0.50, 0.62, fb(p/14.0))); return s; }
  vec3 c = mix(vec3(0.105, 0.040, 0.055), vec3(0.27, 0.115, 0.115), k); c = mix(c, vec3(0.60, 0.46, 0.38), smoothstep(0.45, 1.0, p.z/gT.z + (k - 0.5)*0.7)*0.85); c *= 0.45 + 1.15*t.a; // oxblood clay, bleached toward the tips
  map(p); float hol = smoothstep(0.6, 0.0, gW)*step(20.0, p.z); s.a = mix(c, vec3(0.5, 0.25, 0.08), hol); s.e = vec3(1.0, 0.50, 0.11)*hol*(0.75 + 0.5*vn(p/9.0)); return s; }
float relief(vec3 p, vec3 n, float m){ return tri(p, n, 75.0, 6.0).a*2.2; }` };

/* ---------- the machine ---------- */
let HMG = null;
async function hmGL() {
  if (HMG) return HMG; const cv = document.createElement('canvas'); cv.width = cv.height = 16; const gl = cv.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: false }), N = HM_TEX.length;
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 11, gl.RGBA8, 1024, 1024, N + 1);
  const px = async url => { const im = new Image(); im.src = url; await im.decode(); const c = canvas(1024, 1024), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 1024, 1024); return g.getImageData(0, 0, 1024, 1024).data; };
  for (let i = 0; i < N; i++) { const d = await px('/src/hm/' + HM_TEX[i] + '_diff.jpg'), h = await px('/src/hm/' + HM_TEX[i] + '_disp.jpg'), hist = new Uint32Array(256); for (let k = 0; k < h.length; k += 4) hist[h[k]]++; // relief stretched to 0..1
    let lo = 0, hi = 255, s = 0; const n = h.length / 4; while ((s += hist[lo]) < n * 0.01) lo++; s = 0; while ((s += hist[hi]) < n * 0.01) hi--; for (let k = 0; k < h.length; k += 4) d[k + 3] = Math.max(0, Math.min(255, (h[k] - lo) / Math.max(1, hi - lo) * 255)); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 1024, 1024, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.buffer)); }
  { const c = canvas(1024, 1024), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 520px "Arial Narrow", Arial, sans-serif'; g.fillText('07', 512, 560); g.font = '900 150px Arial, sans-serif'; g.fillText('SEEDLING', 512, 760); g.fillRect(90, 800, 844, 26); g.fillStyle = '#000'; for (const x of [250, 512, 774]) g.fillRect(x - 7, 120, 14, 460); // stencil bridges
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, N, 1024, 1024, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); }
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return HMG = { gl, fbo: gl.createFramebuffer(), tex: [] };
}
function hmProg(gl, H) { const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { const l = gl.getShaderInfoLog(sh), n = +(/ERROR: \d+:(\d+)/.exec(l) || [])[1]; throw new Error(l + '\n>> ' + (s.split('\n')[n - 1] || '').slice(0, 400)); } return sh; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, '#version 300 es\nlayout(location=0) in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }')); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, HM_LIB + `const float STEP = ${H.step.toFixed(3)}; const int NTEX = ${HM_TEX.length};\n#define ALL(v) ${H.all ? 'gAll = v;' : ''}\n` + H.glsl + HM_MAIN)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; }
/* one picture, in tiles (y down). view = { x, y (top left in the frame), k px per unit } */
function hmDraw(M, prog, w, h, view, o) { const { gl } = M, T = 192, out = [0, 1, 2].map(() => new Uint8ClampedArray(w * h * 4)), buf = new Uint8Array(T * T * 4); gl.useProgram(prog); const U = n => gl.getUniformLocation(prog, n);
  for (const t of M.tex) gl.deleteTexture(t); M.tex = []; gl.bindFramebuffer(gl.FRAMEBUFFER, M.fbo); gl.activeTexture(gl.TEXTURE1); for (let i = 0; i < 3; i++) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, T, T); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); M.tex.push(t); } gl.drawBuffers([0, 1, 2].map(i => gl.COLOR_ATTACHMENT0 + i)); gl.viewport(0, 0, T, T);
  gl.uniform1i(U('uTex'), 0); gl.uniform4f(U('uView'), view.x, view.y, view.k, 0); gl.uniform2f(U('uRes'), w, h); gl.uniform1i(U('uMode'), o.mode || 0); gl.uniform1f(U('uTop'), o.top); gl.uniform1f(U('uPpu'), view.k); gl.uniform1f(U('uZs'), o.zs); gl.uniform2f(U('uCut'), o.id == null ? -1e5 : o.id, 0);
  for (let y = 0; y < h; y += T) for (let x = 0; x < w; x += T) { gl.uniform2f(U('uOrg'), x, y); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); const tw = Math.min(T, w - x), th = Math.min(T, h - y);
    for (let i = 0; i < (o.mode ? 1 : 3); i++) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.readPixels(0, 0, T, T, gl.RGBA, gl.UNSIGNED_BYTE, buf); for (let r = 0; r < th; r++) out[i].set(buf.subarray(r * T * 4, (r * T + tw) * 4), ((y + r) * w + x) * 4); } }
  return out; }
/* box filter; a = array giving the weight (alpha) of each pixel, f(i) = its alpha */
function hmDown(src, w, h, s, wt, alpha) { const W = w / s | 0, H = h / s | 0, out = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0, q = 0; for (let v = 0; v < s; v++) for (let u = 0; u < s; u++) { const i = ((y * s + v) * w + x * s + u) * 4, a = wt ? wt[i + 3] : 255; r += src[i] * a; g += src[i + 1] * a; b += src[i + 2] * a; q += a; } const o = (y * W + x) * 4; if (!q) continue; out[o] = r / q; out[o + 1] = g / q; out[o + 2] = b / q; out[o + 3] = alpha ? q / (s * s) : 255; } return { rgba: out, w: W, h: H }; }
window.bake = async o => { const M = await hmGL(), ss = +(o.ss || 2), S = Math.sin(55 * Math.PI / 180), C = Math.cos(55 * Math.PI / 180);
  for (const name of (o.only || Object.keys(HM).join(',')).split(',')) { const H = HM[name], u = +(o.ppu || H.ppu || 2.8), t0 = performance.now(), prog = hmProg(M.gl, H), [x0, x1, ys] = H.box, al = v => Math.ceil(v / 4) * 4, cw = al((x1 - x0) * u), up = Math.ceil((H.top * C + (H.back || 100) * S) * u), ch = al(up + ys * S * u), ax = -x0 * u, parts = H.parts || [null], [sx, sy, sw, sh] = H.sh;
    const cells = [], G = ch0 => canvas(ch0 === 1 ? cw : cw / 2, 1), rows = []; void G; let any = false;
    for (const q of parts) { const [c, n, g] = hmDraw(M, prog, cw * ss, ch * ss, { x: x0, y: -up / u + (q ? q.y * S : 0), k: u * ss }, { top: H.top, zs: H.zs, id: q ? q.id : null }); const hgt = new Uint8ClampedArray(n.length); for (let i = 0; i < n.length; i += 4) { hgt[i] = hgt[i + 1] = hgt[i + 2] = n[i + 3]; } let mg = 0; for (let i = 0; i < g.length; i += 4) mg = Math.max(mg, g[i], g[i + 1]); any ||= mg > 60;
      rows.push({ c: hmDown(c, cw * ss, ch * ss, ss, c, true), n: hmDown(n, cw * ss, ch * ss, ss * 2, c, true), h: hmDown(hgt, cw * ss, ch * ss, ss * 2, c, true), g: hmDown(g, cw * ss, ch * ss, ss * 2, null, false) }); }
    // crop every cell to what the parts cover together, on multiples of 4 px
    let bx0 = cw, bx1 = 0, by0 = ch, by1 = 0; for (const r of rows) for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (r.c.rgba[(y * cw + x) * 4 + 3] > 6) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    console.log(name, 'covers', bx0, bx1, by0, by1, 'of', cw, ch, bx0 < 3 || by0 < 3 || bx1 > cw - 4 || by1 > ch - 4 ? 'TOUCHES THE EDGE' : ''); bx0 = Math.max(0, (bx0 - 4) & ~3); by0 = Math.max(0, (by0 - 4) & ~3); const w = Math.min(cw - bx0, al(bx1 + 5 - bx0)), h = Math.min(ch - by0, al(by1 + 5 - by0));
    const sk = 1, [sg] = hmDraw(M, prog, sw * sk, sh * sk, { x: sx, y: sy + (parts[0] ? parts[0].y : 0), k: sk }, { mode: 1, top: H.top, zs: H.zs }), sr = { rgba: sg, w: sw * sk, h: sh * sk };
    const A = { c: canvas(w, h * parts.length), n: canvas(w / 2, h / 2 * parts.length), h: canvas(w / 2, h / 2 * parts.length), g: canvas(w / 2, h / 2 * parts.length), s: canvas(sw, sh * parts.length) };
    rows.forEach((r, i) => { const cut = (q, d) => { const c = canvas(q.w, q.h); putCell(c.getContext('2d'), q, 0, 0); A[d].getContext('2d').drawImage(c, d === 'c' ? -bx0 : -bx0 / 2, (d === 'c' ? -by0 : -by0 / 2) + 0, q.w, q.h); }; for (const d of ['c', 'n', 'h', 'g']) { const g = A[d].getContext('2d'); g.save(); g.beginPath(); const f = d === 'c' ? 1 : 0.5; g.rect(0, i * h * f, w * f, h * f); g.clip(); g.translate(0, i * h * f); cut(r[d], d); g.restore(); } if (!i) putCell(A.s.getContext('2d'), sr, 0, 0); cells.push({ ax: +(ax - bx0).toFixed(1), ay: up - by0, r: H.r, top: H.top, glow: any }); });
    const pv = canvas(w + 120, h + 60), pg = pv.getContext('2d'); pg.fillStyle = '#9a6a4a'; pg.fillRect(0, 0, pv.width, pv.height); pg.save(); pg.translate(60 + ax - bx0, 30 + up - by0); pg.scale(u, u * S); const sc = canvas(sw, sh); putCell(sc.getContext('2d'), sr, 0, 0); pg.drawImage(sc, sx, sy); if (H.r) { pg.strokeStyle = 'rgba(0,255,255,.5)'; pg.lineWidth = 0.5; pg.beginPath(); pg.arc(0, 0, H.r, 0, 7); pg.stroke(); } pg.restore(); for (let i = 0; i < parts.length; i++) pg.drawImage(A.c, 0, i * h, w, h, 60, 30, w, h);
    pg.fillStyle = '#4a5a3a'; pg.fillRect(20, pv.height - 40, 20 * u, 4); pg.fillStyle = '#223'; pg.beginPath(); pg.ellipse(60 + ax - bx0 + (H.r + 26) * u, 30 + up - by0 + 60 * u, 9 * u, 16 * u, 0, 0, 7); pg.fill(); // a soldier-sized mark
    await saveCanvas(`_lm-hv-${name}.png`, pv); if (any) { const nv = canvas(w, h), ng = nv.getContext('2d'); ng.fillStyle = '#0a0c16'; ng.fillRect(0, 0, w, h); ng.globalAlpha = 0.25; for (let i = 0; i < parts.length; i++) ng.drawImage(A.c, 0, i * h, w, h, 0, 0, w, h); ng.globalAlpha = 1; ng.globalCompositeOperation = 'lighter'; for (let i = 0; i < parts.length; i++) ng.drawImage(A.g, 0, i * h / 2, w / 2, h / 2, 0, 0, w, h); await saveCanvas(`_lm-hv-${name}-night.png`, nv); }
    console.log(name, 'cell', w, h, 'MB', ((w * h * parts.length * (1.5 + (any ? 0.25 : 0)) + sw * sh * parts.length) * 4 / 1048576).toFixed(1), (performance.now() - t0) | 0, 'ms'); M.gl.deleteProgram(prog); if (o.dry) continue;
    for (const [q, f, z] of [['c', '', 0.9], ['n', '-n', 0.86], ['h', '-h', 0.88], ['s', '-s', 0.82]]) await saveCanvas(`lm-hv-${name}${f}.webp`, A[q], z); if (any) await saveCanvas(`lm-hv-${name}-g.webp`, A.g, 0.86);
    await saveFile(`lm-hv-${name}.json`, { cell: [w, h], cols: 1, rows: parts.length, unit: u, zScale: H.zs, cells, shadow: { cell: [sw, sh], unit: 1, ox: -sx, oy: -sy } }); } };
