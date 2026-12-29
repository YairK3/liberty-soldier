/* Ash planet landmarks (2.5D): the giants of js/07t-ashmarks25.js, ray-marched from the tilted camera with the 2.5D sun.
   Scans first (CC0, Poly Haven, 1k): python3 tools/bake/ashmarks25_fetch.py [/tmp/aaa/scenery/src/lm]
   Run: node tools/bake/scenery.mjs ashmarks25 only=colossus[,blades,...] [ss=2] [ppu=2.8] prev=/tmp/t25/marks [out=<repo>/assets/painted]
     A slow one in parts: band=0/3, band=1/3, band=2/3 (kept in prev), then join=3. dry=1 writes only the preview picture; ppu and ss may be lowered for a quick look. Then node tools/bake/t25-table.mjs.
   Every landmark is one GLSL scene: map(p) = (signed distance, material) in world units, x east, y south, z up, foot at 0,0,0; surf() = its
   material. The light is that of shade25 (t25-lib.js). Files as in docs/aaa/terrain25.md: colour at ppu px per unit, normals, heights and glow half
   size, ground shadow 1 px per unit. AM[name] = { r: foot radius, top, box: [x0, x1, south reach], back: north reach, zs: height at 255, sh: [x, y, w, h] of the shadow }.
   (The same method as hivemarks25.js.) */
const AM_TEX = ['rock_face_04', 'seaside_rock', 'rock_face', 'burned_ground_01', 'rusty_metal_02', 'rust_coarse_01', 'rock_boulder_cracked']; // then the stencil layer
const AM_LIB = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DArray;
uniform sampler2DArray uTex; uniform vec4 uView; uniform vec2 uRes; uniform vec2 uOrg; uniform int uMode; uniform float uTop, uPpu, uZs;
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
mat3 frame(vec3 z){ vec3 x = normalize(cross(abs(z.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0), z)); return mat3(x, cross(z, x), z); } // columns: x, y, z of a frame along z; p*frame(z) is local
vec2 un(vec2 a, vec2 b){ return a.x < b.x ? a : b; }
vec4 tx(vec2 uv, float l, float lod){ return textureLod(uTex, vec3(uv, l), lod); }
vec4 tri(vec3 p, vec3 n, float size, float l){ vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; float lod = max(0.0, log2(1024.0/(size*uPpu))); vec4 c = vec4(0.0); // rgb linear, a = relief
  if (w.x > 0.02) c += w.x*tx(vec2(p.y, -p.z)/size, l, lod); if (w.y > 0.02) c += w.y*tx(vec2(p.x, -p.z)/size + 0.37, l, lod); if (w.z > 0.02) c += w.z*tx(p.xy/size + 0.71, l, lod);
  return vec4(pow(c.rgb, vec3(2.2)), c.a); }
struct S { vec3 a; float rough; vec3 e; float th; float bump; float refl; };
float lum(vec3 c){ return dot(c, vec3(0.3, 0.59, 0.11)); }
/* colour of something hot: 0 = just red, 1 = nearly white */
vec3 hot(float t){ return vec3(1.0, 0.30, 0.045)*smoothstep(0.0, 0.45, t) + vec3(0.0, 0.42, 0.06)*smoothstep(0.35, 0.85, t) + vec3(0.0, 0.18, 0.42)*smoothstep(0.75, 1.1, t); }
/* cooled lava skin: 0 = crust, 1 = bright crack */
float crust(vec3 p, float s){ float a = abs(vn(p/s) - 0.5), b = abs(vn(p/s*2.1 + 9.0) - 0.5); return max(1.0 - smoothstep(0.0, 0.07, a), 0.7*(1.0 - smoothstep(0.0, 0.06, b))); }
/* grit and small stones heaped round a foot: a low ragged dome */
float skirt(vec3 p, float R, float H){ float a = atan(p.y, p.x), q = length(p.xy)/(R*(0.86 + 0.34*fb2(vec3(cos(a)*1.7, sin(a)*1.7, R)))); float h = H*(1.0 - smoothstep(0.35, 1.0, q)) + 3.5*(fb2(vec3(p.xy/7.0, 1.0)) - 0.5)*(1.0 - smoothstep(0.8, 1.0, q)) - 1.6*smoothstep(0.92, 1.1, q); return (p.z - h)*0.75; }
vec3 grit(vec3 p, vec3 n){ vec4 t = tri(p, n, 60.0, 0.0), g = tri(p, n, 34.0, 1.0); vec3 c = mix(vec3(0.075, 0.055, 0.044), vec3(0.27, 0.175, 0.115), smoothstep(0.35, 0.7, fb(p/22.0))); return c*(0.35 + 0.9*t.a + 0.5*g.a); }
/* pale ash lying on what looks up */
float ashK(vec3 p, vec3 n, float amt){ return smoothstep(0.55, 0.92, n.z + (vn(p/2.3) - 0.5)*0.35)*smoothstep(0.60 - amt*0.4, 0.75 - amt*0.4, fb(p/27.0 + 3.0)); }
vec3 ashC(vec3 p){ return vec3(0.33, 0.255, 0.195)*(0.72 + 0.5*fb(p/3.0)); }
/* ---------- basalt: a bundle of six-sided columns along a bone ---------- */
vec3 hexc(vec2 p, float s){ vec2 r = vec2(1.0, 1.7320508)*s, h = r*0.5, a = mod(p, r) - h, b = mod(p - h, r) - h, g = dot(a, a) < dot(b, b) ? a : b; vec2 c = p - g; g = abs(g); return vec3(c, s*0.5 - max(dot(g, vec2(0.5, 0.8660254)), g.x)); }
float hexd(vec2 g, float s){ g = abs(g); return max(dot(g, vec2(0.5, 0.8660254)), g.x) - s*0.5; }
float gSeam, gCol; vec2 gUV; // of the nearest bundle: distance to the edge of the column, its random number, how far along it
/* a to b, radius r1 to r2, columns s across, ends uneven by j; e = squash of the cross-section's y */
float bun(vec3 p, vec3 a, vec3 b, float r1, float r2, float s, float j, float seed, float e, inout float best){ vec3 z = b - a; float l = length(z); z /= l; mat3 F = frame(z); vec3 q = (p - a)*F; q.y /= e;
  float rm = max(r1, r2) + s; float bd = length(vec2(max(length(q.xy) - rm, 0.0), max(abs(q.z - l*0.5) - l*0.5 - j*1.6, 0.0)))*min(1.0, e); if (bd > s) return bd;
  q.xy += (vec2(vn(p/55.0 + seed), vn(p/55.0 + seed + 9.0)) - 0.5)*s*0.5; vec2 o = vec2(h1(seed), h1(seed + 3.0))*s*2.0; vec3 h0 = hexc(q.xy + o, s); float d = 1e3;
  for (int i = 0; i < 7; i++){ vec2 c = h0.xy; if (i > 0) { float an = float(i - 1)*1.04719755; c += vec2(cos(an), sin(an))*s; } vec2 cc = c - o; float r = length(cc), h = h2(floor(c/s*4.0 + 0.5) + seed*7.0), h_ = h2(floor(c/s*4.0 + 0.5) + seed*3.0 + 50.0), k = (r2 - r1)/l, rr = r - s*0.35*(h_ - 0.5) - r1; float z0 = -j*h_, z1 = l + j*(h*1.6 - 0.8);
    if (k < -0.001) z1 = min(z1, rr/k + j*(h - 0.5)); else if (k > 0.001) z0 = max(z0, rr/k - j*(h - 0.5)); else if (rr > 0.0) continue; if (z1 - z0 < s*0.4) continue;
    vec2 g = q.xy + o - c; float dx = hexd(g, s - 0.9 - s*0.06*h_), dz = max(q.z - z1 + g.x*0.12*(h - 0.5) + g.y*0.2*(h_ - 0.5), z0 - q.z); float w = length(max(vec2(dx, dz) + 0.8, 0.0)) - 0.8 + min(max(dx, dz) + 0.8, 0.0); w *= min(1.0, e); d = min(d, w); if (w < best) { best = w; gSeam = -dx; gCol = h; gUV = vec2(q.z, z1); } }
  return min(d, max(bd, s*0.6)); }
vec3 basalt(vec3 p, vec3 n){ vec4 t = tri(p, n, 75.0, 0.0), g = tri(p, n, 40.0, 2.0); vec3 c = mix(vec3(0.070, 0.058, 0.052), vec3(0.150, 0.120, 0.100), gCol)*(0.45 + 0.75*t.a + 0.35*g.a)*(0.75 + 0.5*fb(p/30.0)); // charcoal, a little warm
  float st = 9.0 + 14.0*gCol, jn = abs(fract((gUV.x + 40.0*gCol)/st) - 0.5)*st; c *= 0.55 + 0.45*smoothstep(0.0, 1.3, jn); // the cross joints every column has
  c = mix(c, vec3(0.19, 0.085, 0.045)*(0.5 + t.a), smoothstep(0.52, 0.68, fb(p/19.0 + 21.0))*0.55); // iron
  c *= 0.45 + 0.55*smoothstep(0.0, 2.2, gSeam); return c; }
float basaltR(vec3 p, vec3 n){ return tri(p, n, 75.0, 0.0).a*2.0 + tri(p, n, 40.0, 2.0).a*0.8; }
float stone(vec3 p, vec3 r, float s){ vec3 q = p + (vec3(vn(p/r.x*1.4 + s), vn(p/r.x*1.4 + s + 9.0), vn(p/r.x*1.4 + s + 17.0)) - 0.5)*r.x*0.55; float d = ell(q, r); return smax(d, dot(q, normalize(vec3(h1(s) - 0.5, h1(s + 1.0) - 0.2, 0.9))) - r.z*0.72, 3.0)*0.8; }
`;
const AM_MAIN = `
vec3 nrm(vec3 p, float e){ vec2 k = vec2(1.0, -1.0); return normalize(k.xyy*map(p + k.xyy*e).x + k.yyx*map(p + k.yyx*e).x + k.yxy*map(p + k.yxy*e).x + k.xxx*map(p + k.xxx*e).x); }
float sunSee(vec3 p, float k){ float s = 1.0, t = 1.2; for (int i = 0; i < 110; i++){ vec3 q = p + L*t; if (q.z > uTop) break; float d = map(q).x; s = min(s, 0.5 + 0.5*d*max(k/t, 0.1)); if (s < 0.0) break; t += clamp(d*0.75, 0.7, 24.0); } s = max(s, 0.0); return s*s*(3.0 - 2.0*s); }
float occl(vec3 p, vec3 n){ float o = 0.0, w = 1.0, W = 0.0; float d = 1.4; for (int i = 0; i < 7; i++){ o += w*clamp((d - map(p + n*d).x)/d, 0.0, 1.0); W += w; w *= 0.88; d *= 1.85; } return clamp(1.0 - 1.15*o/W, 0.0, 1.0); }
vec3 tone(vec3 v){ return mix(v, 0.6 + (v - 0.6)/(1.0 + (v - 0.6)*1.1), step(0.6, v)); }
vec3 srgb(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, 0.0), vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
vec3 envm(vec3 r){ vec3 c = mix(vec3(1.05, 0.78, 0.55), vec3(0.045, 0.055, 0.085), smoothstep(0.02, 0.30, r.z + 0.12*(vn(r*4.0) - 0.5))); c = mix(vec3(0.030, 0.020, 0.017), c, smoothstep(-0.42 + 0.5*(vn(r*5.0 + 2.0) - 0.5), 0.05, r.z)); return c*(0.75 + 0.5*vn(r*3.0 + 5.0)) + vec3(1.0, 0.85, 0.62)*pow(max(0.0, dot(r, L)), 7.0)*2.2; } // hazy sky over burnt ground
void main(){
  oC = oN = oG = vec4(0.0); vec2 px = uOrg + vec2(gl_FragCoord.x, gl_FragCoord.y), w = uView.xy + px/uView.z; // w = drawing frame (or the ground plane in mode 1)
  if (uMode == 1) { vec3 g = vec3(w, 0.4); float sh = sunSee(g, 6.0), o = 0.0; for (int i = 0; i < 5; i++){ float h = 4.0*pow(1.9, float(i)); o += clamp((h - map(vec3(w, h)).x)/h, 0.0, 1.0)*0.2; } o = max(0.0, o - 0.2)/0.8;
    vec2 e = min(px, uRes - px); float edge = clamp(min(e.x, e.y)/14.0, 0.0, 1.0); oC = vec4(0.0, 0.0, 0.0, edge*min(0.86, 1.0 - (1.0 - 0.72*(1.0 - sh))*(1.0 - 0.75*o*o))); return; }
  vec3 D = -V, P = vec3(w.x, w.y/KY, 0.0) + V*(uTop/KY); float t = 0.0, T = (uTop + 1.0)/KY; vec2 m = vec2(1.0, 0.0); bool hit = false;
  for (int i = 0; i < 420; i++){ vec3 p = P + D*t; m = map(p); if (m.x < 0.12) { hit = true; break; } t += max(0.15, m.x*STEP); if (t > T) break; }
  if (!hit) return; vec3 p = P + D*t; if (p.z < 0.0) return;
  vec3 n0 = nrm(p, 0.7), n1_ = nrm(p, 0.28); vec3 nb = normalize(n0 + n1_); map(p); S s; s.refl = 0.0; surf(p, nb, m.y, s);
  if (s.bump > 0.0) { vec3 u = normalize(cross(nb, abs(nb.z) < 0.9 ? vec3(0,0,1) : vec3(1,0,0))), v = cross(nb, u); float e = 0.55, c0 = relief(p, nb, m.y), cu = relief(p + u*e, nb, m.y), cv = relief(p + v*e, nb, m.y); nb = normalize(nb - (u*(cu - c0) + v*(cv - c0))/e*s.bump); }
  float cv = clamp((map(p + n0*2.5).x - 2.5)*0.5, -1.0, 0.0); // hollows
  vec3 q = p + n0*0.9; float sun = dot(n0, L) > -0.25 || s.th > 0.0 ? sunSee(q, 11.0) : 0.0, oc = occl(p, n0)*(1.0 + cv*0.5), nl = dot(nb, L), dif = (nl > 0.0 ? nl : 0.0) + s.th*0.5*smoothstep(-1.0, 0.6, nl)*0.6;
  float sky = 0.5*(0.12 + 0.88*oc)*(0.42 + 0.58*max(0.0, nb.z)) + 0.07*oc, bnc = 0.24*(0.25 + 0.75*oc)*max(0.0, 1.0 - nb.z)*(1.0 - 0.55*min(1.0, p.z/uTop));
  vec3 H = normalize(L + V); float r = max(0.12, s.rough), pw = 2.0/(r*r*r*r) - 2.0, sp = pow(max(0.0, dot(nb, H)), min(pw, 400.0))*(pw + 8.0)/25.0*0.04*sun*max(nl, 0.0)*2.2;
  float fr = pow(1.0 - max(0.0, dot(nb, V)), 3.0), skysp = (1.0 - r)*0.10*fr*oc;
  vec3 c = s.a*(vec3(1.0, 0.95, 0.86)*dif*sun*1.62 + vec3(0.62, 0.70, 0.86)*sky + vec3(0.54, 0.38, 0.27)*bnc) + vec3(1.0, 0.95, 0.86)*sp + vec3(0.62, 0.70, 0.86)*skysp + s.e*0.45;
  if (s.refl > 0.0) { vec3 R = reflect(-V, nb); c += envm(R)*s.refl*(0.30 + 0.70*fr)*(0.35 + 0.65*oc)*(0.45 + 0.55*sun); }
  float a = smoothstep(0.0, 2.4, p.z + (vn(p/2.2) - 0.35)*2.0);
  oC = vec4(srgb(clamp(tone(c), 0.0, 1.0)), a); oN = vec4(nb*0.5 + 0.5, clamp(p.z/uZs, 0.0, 1.0)); oG = vec4(srgb(clamp(s.e, 0.0, 1.0)), 1.0);
}`;
const AM = {};

/* ---------- 1. the Colossus: a giant of basalt columns that never got out of the ground, its heart still hot ----------
   It leans back, so the tilted camera sees its face, its chest and its raised hand from the front. */
AM.colossus = { r: 80, top: 318, box: [-228, 166, 112], back: 205, zs: 330, sh: [-230, -350, 580, 480], step: 0.85, glsl: `
const vec3 HT = vec3(2, 6, 116); const vec3 FC = vec3(0, 0.66, 0.75); // the heart; where the face looks
vec3 eyeP(vec3 p){ vec3 e = p - vec3(5, -50, 199), u = vec3(0, -0.75, 0.66); e = vec3(e.x, dot(e, u), dot(e, FC)); e.x = abs(e.x) - 11.5; e.y -= e.x*0.18; return e; } // x across, y up the face, z out of it
vec2 map(vec3 p){ float bb = length((p - vec3(-26, -40, 132))/vec3(1.18, 0.92, 1.3)) - 164.0; if (bb > 50.0) return vec2(bb*0.8, 0.0);
  float b = 1e3, d = 1e3, g;
  g = length(p - vec3(0, -16, 66)) - 122.0; if (g > 26.0) d = min(d, g); else {
    d = min(d, bun(p, vec3(0, 16, -14), vec3(0, -4, 66), 60.0, 44.0, 17.0, 9.0, 1.0, 0.86, b)); // waist
    d = min(d, bun(p, vec3(0, -2, 58), vec3(0, -46, 148), 42.0, 70.0, 16.0, 12.0, 2.0, 0.62, b)); } // chest
  g = length(p - vec3(-124, -84, 200)) - 142.0; if (g > 26.0) d = min(d, g); else {
    d = min(d, bun(p, vec3(-42, -34, 124), vec3(-86, -46, 152), 27.0, 32.0, 13.0, 8.0, 3.0, 1.0, b)); // shoulder
    d = min(d, bun(p, vec3(-82, -44, 148), vec3(-138, -74, 184), 25.0, 20.0, 10.0, 8.0, 5.0, 1.0, b)); d = min(d, bun(p, vec3(-130, -66, 174), vec3(-160, -124, 242), 25.0, 15.0, 9.5, 9.0, 6.0, 1.0, b)); // the arm it holds up
    g = length(p - vec3(-168, -152, 268)) - 62.0; if (g > 26.0) d = min(d, g); else {
      d = min(d, bun(p, vec3(-159, -120, 236), vec3(-166, -146, 260), 18.0, 28.0, 8.5, 4.0, 7.0, 0.6, b)); // palm
      d = min(d, bun(p, vec3(-184, -142, 258), vec3(-207, -150, 284), 9.0, 7.5, 6.0, 3.0, 8.0, 1.0, b)); d = min(d, bun(p, vec3(-206, -152, 280), vec3(-208, -138, 304), 7.5, 5.5, 5.6, 3.0, 28.0, 1.0, b));
      d = min(d, bun(p, vec3(-174, -148, 262), vec3(-186, -178, 286), 9.0, 7.5, 6.0, 3.0, 9.0, 1.0, b)); d = min(d, bun(p, vec3(-186, -178, 284), vec3(-180, -176, 312), 7.5, 5.5, 5.6, 3.0, 29.0, 1.0, b));
      d = min(d, bun(p, vec3(-160, -148, 262), vec3(-160, -180, 288), 9.0, 7.5, 6.0, 3.0, 10.0, 1.0, b)); d = min(d, bun(p, vec3(-160, -181, 286), vec3(-154, -178, 314), 7.5, 5.5, 5.6, 3.0, 30.0, 1.0, b));
      d = min(d, bun(p, vec3(-147, -142, 256), vec3(-134, -168, 276), 8.6, 7.0, 6.0, 3.0, 11.0, 1.0, b)); d = min(d, bun(p, vec3(-134, -168, 274), vec3(-131, -162, 299), 7.2, 5.2, 5.6, 3.0, 31.0, 1.0, b)); // fingers, half closed
      d = min(d, bun(p, vec3(-148, -126, 240), vec3(-122, -124, 254), 9.0, 7.0, 6.0, 3.0, 12.0, 1.0, b)); d = min(d, bun(p, vec3(-122, -125, 252), vec3(-118, -132, 278), 7.0, 5.2, 5.6, 3.0, 32.0, 1.0, b)); } } // thumb
  g = length(p - vec3(88, -2, 84)) - 108.0; if (g > 26.0) d = min(d, g); else {
    d = min(d, bun(p, vec3(42, -34, 122), vec3(86, -42, 146), 27.0, 32.0, 13.0, 8.0, 4.0, 1.0, b));
    d = min(d, bun(p, vec3(84, -42, 144), vec3(132, -2, 92), 25.0, 20.0, 10.0, 8.0, 13.0, 1.0, b)); d = min(d, bun(p, vec3(132, -8, 102), vec3(78, 46, 24), 23.0, 17.0, 9.5, 9.0, 14.0, 1.0, b)); d = min(d, bun(p, vec3(80, 42, 34), vec3(62, 56, -8), 24.0, 29.0, 11.0, 6.0, 15.0, 1.0, b)); } // the arm it leans on
  g = length(p - vec3(4, -62, 186)) - 62.0; if (g > 26.0) d = min(d, g); else {
    d = min(d, bun(p, vec3(2, -40, 142), vec3(3, -56, 172), 23.0, 20.0, 9.0, 5.0, 16.0, 1.0, b)); // neck
    float hd = bun(p, vec3(4, -46, 162), vec3(-2, -94, 212), 31.0, 21.0, 8.0, 13.0, 17.0, 0.92, b); // skull
    hd = min(hd, bun(p, vec3(-9, -30, 172), vec3(19, -30, 173), 11.0, 11.0, 7.0, 5.0, 18.0, 1.0, b)); // jaw
    hd = min(hd, min(bun(p, vec3(5, -55, 208), vec3(-27, -58, 216), 8.0, 5.5, 6.0, 5.0, 19.0, 1.0, b), bun(p, vec3(3, -55, 208), vec3(35, -58, 214), 8.0, 5.5, 6.0, 5.0, 33.0, 1.0, b))); hd = min(hd, bun(p, vec3(4, -58, 206), vec3(4, -38, 188), 5.0, 6.5, 6.0, 1.0, 20.0, 1.0, b)); // brow, nose
    d = min(d, max(hd, -ell(eyeP(p), vec3(8.0, 5.5, 13.0)))); }
  vec3 hq = p - HT - vec3(0, 8, 4); hq.x += 6.0*sin(p.z/11.0); float hollow = min(ell(hq, vec3(24, 24, 24)), ell(hq - vec3(0, 0, 2), vec3(9, 30, 52))); d = smax(d, -(hollow + (vn(p/6.0) - 0.5)*8.0), 2.0);
  vec2 res = vec2(d, 0.0); float ht = ell(p - HT + vec3(0, 13, 1), vec3(21, 17, 38)) - 4.0*vn(p/7.0); res = un(res, vec2(ht*0.9, 2.0));
  if (p.z < 26.0) { res = un(res, vec2(stone(p - vec3(-36, 72, 5), vec3(15, 12, 11), 3.0), 3.0)); res = un(res, vec2(stone(p - vec3(-70, 44, 4), vec3(11, 10, 9), 5.0), 3.0)); res = un(res, vec2(stone(p - vec3(14, 82, 3), vec3(9, 8, 7), 8.0), 3.0));
    float b2 = 1e3, c = bun(p, vec3(-78, 24, 5), vec3(-58, 60, 6), 7.0, 7.0, 13.0, 4.0, 23.0, 1.0, b2); if (c < res.x) res = vec2(c, 0.0); }
  return un(res, vec2(skirt(p, 104.0, 9.0), 1.0)); }
void surf(vec3 p, vec3 n, float m, inout S s){ s.rough = 0.8; s.e = vec3(0.0); s.th = 0.0; s.bump = 1.0; float hv = length(p - HT); vec3 spill = vec3(1.0, 0.33, 0.07)*exp(-hv/22.0)*max(0.0, 0.3 + 0.7*dot(n, normalize(HT - p + vec3(0, 8, 0))));
  if (m > 0.5 && m < 1.5) { s.a = grit(p, n); return; }
  if (m > 1.5 && m < 2.5) { float k = crust(p + 4.0*vn(p/5.0), 15.0), c = length((p - HT)*vec3(1.0, 0.5, 0.6)); s.a = vec3(0.03, 0.015, 0.01); s.bump = 0.3; s.e = hot(1.12 - c/26.0 + 0.35*k - 0.75*smoothstep(0.52, 0.66, vn(p/6.0 + 3.0))*smoothstep(4.0, 14.0, c)); return; }
  if (m > 2.5) { gSeam = 9.0; gCol = 0.4; gUV = vec2(3.0); }
  float gap = smoothstep(0.30, 0.75, 1.0 - map(p + n*2.6).x/2.6); map(p); if (m > 2.5) { gSeam = 9.0; gCol = 0.4; gUV = vec2(3.0); gap = 0.0; }
  s.a = basalt(p, n); s.a = mix(s.a, ashC(p), ashK(p, n, 0.55)*0.8); s.rough = 0.62;
  float reach = exp(-max(0.0, hv - 20.0)/46.0), vein = smoothstep(0.52 - 0.34*reach, 0.80 - 0.34*reach, vn(vec3(p.xy/17.0, p.z/26.0) + 4.0))*smoothstep(0.03, 0.30, reach); s.e = hot(1.0*vein)*gap*smoothstep(0.0, 0.3, vein); // the heat runs up between the columns
  s.e += spill*2.6*(lum(s.a) + 0.05); vec3 e = eyeP(p); s.e += vec3(1.0, 0.42, 0.09)*smoothstep(1.55, 0.75, length(e/vec3(8.0, 5.5, 9.0)))*step(e.z, 3.0)*step(180.0, p.z); }
float relief(vec3 p, vec3 n, float m){ return m > 0.5 && m < 1.5 ? tri(p, n, 60.0, 0.0).a*2.4 : basaltR(p, n); }` };

/* ---------- 2. the Shards: obsidian blades thrown up by one blow, leaning out of the wound ---------- */
AM.blades = { r: 84, top: 330, box: [-206, 210, 124], back: 150, zs: 340, sh: [-190, -350, 580, 500], step: 0.8, glsl: `
float gE; // distance to the nearest edge of the blade, 0 = on it
float blade(vec3 p, vec3 a, vec3 dir, float len, float w, float t, float tw, float seed, inout float best){ vec3 q = p - a; float bd = length(q - dir*clamp(dot(q, dir), 0.0, len)) - w; if (bd > 14.0) return bd; q = q*frame(dir); q.xy = rot(tw)*q.xy; float h = q.z/len;
  q.x += w*0.16*sin(h*3.0 + seed); float W = w*mix(1.0, 0.62, h), T = t*mix(1.0, 0.55, h); // rhomb, chisel tip
  float sc = (vn(vec3(q.xy/9.0, q.z/26.0) + seed) - 0.5)*3.0 + 1.1*abs(sin(q.z/11.0 + 5.0*vn(vec3(q.x/16.0, q.z/38.0, seed))))*smoothstep(0.35, 0.7, vn(vec3(q.x/20.0, q.z/44.0, seed + 5.0))); // shell-shaped flakes
  vec2 u = vec2(abs(q.x)/W, abs(q.y)/T); float r1 = (u.x + u.y - 1.0)*W*T/length(vec2(W, T)), r2 = abs(q.x) - W*0.86; float s1 = h1(seed)*0.7 + 0.35, sd = h1(seed + 2.0) > 0.5 ? 1.0 : -1.0;
  float c1 = dot(q - vec3(0, 0, len), normalize(vec3(sd*0.92, 0.12, 0.62*s1))), c2 = dot(q - vec3(-sd*w*0.35, 0, len*0.93), normalize(vec3(-sd*0.95, -0.1, 0.42))); float d = max(max(r1, r2), max(c1, c2)) + sc*0.55; d = max(d, -q.z - 30.0);
  if (d < best) { best = d; gE = min(min(abs(r1 - r2)*1.5 + 0.0, abs(q.y) < 1e9 ? W*0.86 - abs(q.x) : 0.0), min(abs(max(r1, r2) - max(c1, c2))*2.0 + 1.0, 40.0)); gCol = h1(seed + 8.0); gUV = vec2(q.z, len); gSeam = 9.0; } return d*0.86; }
vec2 map(vec3 p){ float bb = length((p - vec3(0, -10, 130))/vec3(1.2, 0.9, 1.25)) - 172.0; if (bb > 60.0) return vec2(bb*0.85, 0.0); float b = 1e3, d = 1e3;
  d = min(d, blade(p, vec3(-6, -16, -20), normalize(vec3(0.16, 0.02, 1.0)), 345.0, 42.0, 24.0, 0.25, 1.0, b));
  d = min(d, blade(p, vec3(-34, 0, -20), normalize(vec3(-0.40, 0.10, 1.0)), 270.0, 34.0, 19.0, -0.35, 2.0, b));
  d = min(d, blade(p, vec3(38, -8, -20), normalize(vec3(0.62, 0.0, 1.0)), 262.0, 33.0, 18.0, 0.5, 3.0, b));
  d = min(d, blade(p, vec3(-56, -24, -20), normalize(vec3(-0.85, -0.12, 1.0)), 205.0, 27.0, 15.0, 0.1, 4.0, b));
  d = min(d, blade(p, vec3(24, 26, -20), normalize(vec3(0.30, 0.34, 1.0)), 170.0, 25.0, 14.0, -0.2, 5.0, b));
  d = min(d, blade(p, vec3(-22, 34, -20), normalize(vec3(-0.30, 0.42, 1.0)), 128.0, 21.0, 12.0, 0.6, 6.0, b));
  d = min(d, blade(p, vec3(60, 22, -20), normalize(vec3(0.95, 0.30, 1.0)), 150.0, 21.0, 12.0, 0.2, 7.0, b));
  d = min(d, blade(p, vec3(4, -42, -20), normalize(vec3(-0.10, -0.30, 1.0)), 246.0, 30.0, 17.0, -0.6, 8.0, b));
  d = min(d, blade(p, vec3(-14, -46, -20), normalize(vec3(-0.52, -0.34, 1.0)), 292.0, 24.0, 13.0, 0.4, 11.0, b)); d = min(d, blade(p, vec3(34, -36, -20), normalize(vec3(0.42, -0.30, 1.0)), 288.0, 23.0, 13.0, 0.1, 12.0, b)); d = min(d, blade(p, vec3(-40, 22, -20), normalize(vec3(-0.62, 0.30, 1.0)), 150.0, 18.0, 10.0, 0.9, 13.0, b)); d = min(d, blade(p, vec3(44, 6, -20), normalize(vec3(0.42, 0.16, 1.0)), 196.0, 17.0, 10.0, 0.0, 14.0, b));
  d = min(d, blade(p, vec3(-58, 30, -20), normalize(vec3(-0.9, 0.5, 1.0)), 96.0, 16.0, 9.0, 0.2, 9.0, b)); d = min(d, blade(p, vec3(6, 60, -12), normalize(vec3(0.05, 0.8, 1.0)), 74.0, 13.0, 8.0, 0.2, 10.0, b));
  vec2 res = vec2(d, 0.0); { float a = atan(p.y, p.x), r = length(p.xy)/(1.0 + 0.10*sin(a*3.0 + 1.0) + 0.08*sin(a*7.0)), h = 17.0*exp(-pow((r - 62.0)/20.0, 2.0)) + 7.0*(1.0 - smoothstep(50.0, 108.0, r)) + 12.0*(fb2(vec3(p.xy/13.0, 2.0)) - 0.5)*smoothstep(110.0, 80.0, r) - 2.0*smoothstep(98.0, 116.0, r); res = un(res, vec2((p.z - h)*0.55, 1.0)); }
  for (int i = 0; i < 7; i++){ float f = float(i), a = 0.5 + f*0.92 + h1(f)*0.5, r = 74.0 + 22.0*h1(f + 4.0); vec3 c = vec3(cos(a)*r, sin(a)*r, 3.0); float z = 7.0 + 6.0*h1(f + 8.0); if (length(p - c) < z*2.5) { float w = blade(p, c - vec3(0, 0, 4), normalize(vec3(cos(a + 2.0*h1(f)), sin(a), 0.5)), z*2.2, z*0.8, z*0.45, f, f + 20.0, b); if (w < res.x) res = vec2(w, 0.0); } }
  return res; }
void surf(vec3 p, vec3 n, float m, inout S s){ s.rough = 0.9; s.e = vec3(0.0); s.th = 0.0; s.bump = 1.0; float cr = length(p.xy - vec2(2, 4));
  if (m > 0.5) { s.a = mix(grit(p, n), vec3(0.03, 0.024, 0.022)*(0.6 + tri(p, n, 60.0, 0.0).a), smoothstep(92.0, 52.0, cr + 26.0*(fb(p/14.0) - 0.5))); float k = crust(vec3(p.xy, 0.0), 21.0)*smoothstep(66.0, 34.0, cr); s.e = hot(k*0.8)*step(0.03, k)*smoothstep(0.2, 0.6, k); return; }
  float k = fb(p/16.0); vec4 t = tri(p, n, 55.0, 1.0); s.a = mix(vec3(0.005, 0.005, 0.008), vec3(0.018, 0.014, 0.018), k); s.rough = 0.17 + 0.18*k; s.refl = 0.80 - 0.30*k; s.bump = 0.22;
  float band = smoothstep(0.74, 0.80, n1(gUV.x/15.0 + 3.0*fb2(p/40.0) + gCol*20.0)); s.a = mix(s.a, vec3(0.075, 0.020, 0.012), band*0.75); s.refl *= 1.0 - 0.45*band; // mahogany bands
  float ed = 1.0 - smoothstep(0.4, 3.6, gE); s.a = mix(s.a, vec3(0.14, 0.075, 0.045), ed*0.5); s.e = vec3(0.75, 0.24, 0.05)*ed*0.03; s.th = ed*0.5; // light comes through the thin edges
  float dust = smoothstep(44.0, 4.0, p.z + 40.0*(fb(p/11.0) - 0.5))*0.8 + ashK(p, n, 0.25)*0.5; s.a = mix(s.a, ashC(p)*0.75, clamp(dust, 0.0, 1.0)); s.refl *= 1.0 - clamp(dust*1.2, 0.0, 1.0); s.rough = mix(s.rough, 0.9, dust);
  s.e += vec3(1.0, 0.30, 0.05)*smoothstep(64.0, 0.0, p.z)*smoothstep(80.0, 30.0, cr)*0.28*(1.0 - 0.6*dust); }
float relief(vec3 p, vec3 n, float m){ return m > 0.5 ? tri(p, n, 60.0, 0.0).a*2.6 : tri(p, n, 55.0, 1.0).a*1.2; }` };

/* ---------- 3. the Chimney: a cinder cone that still breathes ---------- */
AM.cone = { r: 92, top: 146, box: [-150, 156, 128], back: 128, zs: 150, sh: [-150, -210, 400, 350], step: 0.62, glsl: `
float gA, gR, gL; // angle, radius, distance to the middle of the lava stream
float hill(vec2 q){ float a = atan(q.y, q.x), r = length(q)*(1.0 + 0.07*sin(a*3.0 + 0.6) + 0.035*sin(a*7.0 + 2.0)); gA = a; gR = r; float x = max(0.0, r - 27.0);
  float h = 146.0*exp(-x/46.0)*(1.0 - smoothstep(60.0, 122.0, r)) + 9.0*(1.0 - smoothstep(80.0, 128.0, r)) - 2.5*smoothstep(108.0, 128.0, r); float rim = 5.0*sin(a*2.0 - 0.7) + 3.0*sin(a*5.0 + 1.0) + 8.0*(vn(vec3(q/9.0, 3.0)) - 0.5); h += rim*exp(-x/16.0);
  float gl = abs(vn(vec3(a*7.0, r/60.0, 1.0)) - 0.5)*2.0; h -= 5.0*(1.0 - smoothstep(0.0, 0.35, gl))*smoothstep(24.0, 50.0, r)*smoothstep(118.0, 80.0, r); // gullies
  h = mix(h, 80.0 + 0.045*r*r + 5.0*vn(vec3(q/8.0, 8.0)), smoothstep(27.5, 20.0, r)); // crater
  float along = max(0.0, r - 16.0), cx = 9.0*sin(r/21.0) - 6.0, w = (6.0 + r*0.07 + 3.5*sin(r/8.0) + 4.0*(vn(vec3(r/9.0, a, 6.0)) - 0.5))*smoothstep(113.0, 88.0, r + 8.0*(vn(vec3(q/7.0, 2.0)) - 0.5)); vec2 dir = vec2(-0.30, 0.954), sd = vec2(0.954, 0.30); gL = (abs(dot(q, sd) - cx) - w)*step(0.0, dot(q, dir)) + 60.0*step(dot(q, dir), 0.0); if (r > 112.0) gL = max(gL, r - 112.0);
  float br = exp(-pow(dot(q, sd)/13.0, 2.0))*step(0.0, dot(q, dir)); h -= 24.0*br*smoothstep(42.0, 26.0, r)*smoothstep(14.0, 24.0, r); // the breach in the rim
  h += (6.0*exp(-pow(gL/4.5, 2.0)) - 3.0*smoothstep(3.0, -4.0, gL))*smoothstep(20.0, 34.0, r)*smoothstep(118.0, 96.0, r); // levees
  h += (fb2(vec3(q/6.5, 1.0)) - 0.5)*5.0*smoothstep(128.0, 100.0, r) + (vn(vec3(q/2.6, 4.0)) - 0.5)*2.2*smoothstep(124.0, 100.0, r); return h; }
vec2 map(vec3 p){ if (p.z > 152.0) return vec2(p.z - 146.0, 0.0); vec2 res = vec2((p.z - hill(p.xy))*mix(0.30, 0.55, smoothstep(24.0, 44.0, gR)), 0.0); float m = gL < 0.0 && gR > 16.0 || gR < 17.0 ? 2.0 : 0.0; res.y = m;
  for (int i = 0; i < 8; i++){ float f = float(i), a = f*0.83 + 0.5*h1(f), r = 62.0 + 44.0*h1(f + 3.0), z = 4.0 + 6.0*h1(f + 9.0); vec2 c = vec2(cos(a), sin(a))*r; if (length(p.xy - c) < z*2.4) { float hh = hill(c); if (gL > 6.0) res = un(res, vec2(stone(p - vec3(c, hh + z*0.3), vec3(z*1.2, z, z), f + 2.0), 1.0)); } } return res; }
void surf(vec3 p, vec3 n, float m, inout S s){ s.rough = 0.92; s.e = vec3(0.0); s.th = 0.0; s.bump = 1.0; hill(p.xy); float k = fb(p/18.0), r = gR, L0 = gL; vec4 t = tri(p, n, 44.0, 3.0), g = tri(p, n, 26.0, 6.0);
  vec3 c = mix(vec3(0.040, 0.030, 0.028), vec3(0.120, 0.050, 0.034), smoothstep(0.40, 0.68, k + 0.25*exp(-abs(r - 28.0)/14.0))); c *= 0.55 + 0.9*t.a + 0.3*g.a; float bn = sin(p.z/5.5 + 5.0*fb2(p/25.0)); c *= 0.85 + 0.2*bn*smoothstep(110.0, 60.0, r); // layers of cinder, black and brick red
  c = mix(c, vec3(0.42, 0.31, 0.08), smoothstep(0.62, 0.74, vn(p/5.0 + 7.0))*exp(-abs(r - 30.0)/7.0)*0.55); // sulphur
  c = mix(c, grit(p, n), smoothstep(78.0, 112.0, r + 30.0*(k - 0.5))); c = mix(c, ashC(p)*0.8, ashK(p, n, 0.2)*0.55*smoothstep(40.0, 70.0, r)); s.a = c;
  if (m > 1.5) { float cr = crust(vec3(p.xy, 0.0) + 5.0*vn(p/6.0), 13.0), cool = smoothstep(18.0, 112.0, r); s.a = vec3(0.022, 0.014, 0.012)*(0.6 + t.a); s.bump = 0.5; float ed = smoothstep(0.0, -4.0, L0); s.e = r < 17.0 ? hot(0.95 - r/45.0 + 0.3*cr) : hot((mix(0.80, 0.02, pow(cool, 0.8))*(0.30 + 0.70*ed) + cr*mix(0.30, 0.62, cool) - 0.40*smoothstep(0.42, 0.62, fb2(vec3(p.xy/7.0, 2.0)))*smoothstep(26.0, 60.0, r))*smoothstep(114.0, 98.0, r)); return; }
  float near = exp(-max(L0, 0.0)/6.0)*smoothstep(118.0, 90.0, r)*0.55 + (r < 29.0 ? smoothstep(29.0, 17.0, r)*0.9 : 0.0) + 0.0; s.e = vec3(1.0, 0.32, 0.06)*near*(0.10 + 3.0*lum(c)); }
float relief(vec3 p, vec3 n, float m){ return tri(p, n, 44.0, 3.0).a*2.2 + tri(p, n, 26.0, 6.0).a*0.8; }` };

/* ---------- 4. the Halcyon: the stern of a dropship from an earlier war, engines to the sky ---------- */
AM.hull = { r: 84, top: 262, box: [-140, 246, 122], back: 130, zs: 270, sh: [-140, -260, 560, 430], step: 0.7, glsl: `
const vec3 AX = normalize(vec3(0.56, -0.12, 0.80));
vec3 loc(vec3 p){ vec3 x = normalize(cross(vec3(0, 1, 0), AX)); vec3 y = cross(AX, x); p -= vec3(-36, 8, -14); return vec3(dot(p, x), dot(p, y), dot(p, AX)); } // z up the hull to the tail, y to the camera, x to its right
float se(vec2 q, vec2 b, float n){ q = abs(q)/b; return (pow(pow(q.x, n) + pow(q.y, n), 1.0/n) - 1.0)*min(b.x, b.y); }
vec2 sect(float z){ float t = clamp(z/230.0, 0.0, 1.0); return vec2(mix(43.0, 51.0, smoothstep(0.0, 0.55, t)) - 9.0*smoothstep(0.72, 1.0, t), mix(33.0, 38.0, smoothstep(0.0, 0.5, t)) - 6.0*smoothstep(0.75, 1.0, t)); }
float hole(vec3 q){ vec3 h = q - vec3(-12, 36, 96); h.xz = rot(0.25)*h.xz; return ell(h, vec3(27, 26, 40)) + 9.0*(vn(vec3(q.xz/7.0, 1.0)) - 0.5) + 4.0*(vn(vec3(q.xz/2.6, 5.0)) - 0.5); }
float gHo; vec3 gQ;
vec2 map(vec3 p){ float bb = length((p - vec3(52, 0, 110))/vec3(1.25, 0.8, 1.05)) - 145.0; if (bb > 50.0) return vec2(bb*0.75, 0.0);
  vec2 res; { float a = atan(p.y, p.x), r = length(p.xy)/(1.0 + 0.09*sin(a*3.0 + 2.0) + 0.07*sin(a*7.0)); float h = 22.0*exp(-pow((r - 64.0)/18.0, 2.0)) + 8.0*(1.0 - smoothstep(50.0, 108.0, r)) + 10.0*(fb2(vec3(p.xy/14.0, 2.0)) - 0.5)*smoothstep(110.0, 80.0, r) - 2.0*smoothstep(98.0, 116.0, r); res = vec2((p.z - h)*0.58, 1.0); } // earth thrown up by the fall, ash since
  vec3 q = loc(p); gQ = q; vec2 b = sect(q.z); float o = se(q.xy, b, 3.4), ho = hole(q); gHo = ho; float sh = max(o, q.z - 226.0); sh = max(sh, -q.z - 40.0);
  float in_ = max(o + 3.6, q.z - 214.0); float pl = min(abs(mod(q.z, 32.0) - 16.0), 40.0); float gr = 1.0 - smoothstep(0.0, 0.9, pl); float d = sh + 0.9*gr*step(q.z, 222.0); // skin
  d = max(d, -in_); d = max(d, -max(ho, -q.y)); // hollow, with a hole burnt in the side
  { float rz = mod(q.z + 6.5, 13.0) - 6.5; float rib = max(max(o + 2.5, -(o + 8.5)), abs(rz) - 1.5); d = min(d, max(rib, q.z - 205.0)); float st = max(max(o + 3.0, -(o + 6.5)), abs(abs(q.x) - 17.0) - 1.3); d = min(d, max(st, q.z - 205.0)); } // frames and stringers
  d = min(d, max(se(q.xy, b*0.70, 3.0), max(q.z - 214.0, 60.0 - q.z))*0.9 + 0.0*ho); 
  { float cw = max(max(o - 3.5, -(o + 3.5)), abs(q.z - 214.0) - 15.0); d = min(d, cw); d = min(d, max(max(o - 2.2, -o - 3.0), abs(q.z - 60.0) - 3.0)); d = min(d, max(max(o - 1.8, -o - 3.0), abs(q.z - 160.0) - 5.0)); d = max(d, -max(ho, -q.y)*step(q.z, 150.0) - 100.0*step(150.0, q.z)); } // cowl, bands
  res = un(res, vec2(d*0.85, 2.0));
  { vec2 u = vec2(abs(q.x) - 22.5, q.y); float z = q.z - 214.0, R = 13.5 + 7.5*smoothstep(4.0, 42.0, z), rr = length(u); float bell = max(abs(rr - R) - 1.5, abs(z - 21.0) - 21.0); bell = min(bell, length(vec2(rr - R - 1.0, z - 41.0)) - 2.0); bell = min(bell, max(abs(rr - R) - 2.6, abs(z - 24.0) - 1.4)); bell = min(bell, max(rr - 11.0, abs(z + 2.0) - 6.0)); res = un(res, vec2(bell*0.85, 3.0)); } // four engine bells
  { float t = clamp((-q.x - 40.0)/86.0, 0.0, 1.0); vec3 w = vec3(-q.x - 83.0, q.y - 2.0 + 10.0*t, q.z - 118.0 - 26.0*t); float hz = mix(44.0, 20.0, t), th = mix(8.0, 3.5, t); float tear = 78.0 - 41.0 - 15.0*vn(vec3(q.z/9.0, 1.0, 1.0)) - 6.0*vn(vec3(q.z/3.0, 4.0, 1.0)); float wg = max(max(abs(w.z) - hz, w.x - tear), max(-w.x - 46.0, abs(w.y) - th*(1.0 - 0.5*pow(abs(w.z)/hz, 2.0)))); float sp = min(length(vec2(w.y, w.z - 12.0)) - 3.0, length(vec2(w.y, w.z + 14.0)) - 3.0); wg = min(wg, max(sp, abs(w.x - 6.0) - 52.0 + 9.0*step(0.0, w.z))); float wr = max(max(abs(mod(w.x, 14.0) - 7.0) - 1.1, abs(w.x - 28.0) - 27.0), max(abs(w.z) - hz*0.72, abs(w.y) - th*0.7)); wg = min(wg, wr); res = un(res, vec2(wg*0.8, 4.0)); } // the wing it kept, torn at the end, spars bare
  { vec3 f = q; f.x = abs(f.x) - 30.0; f.xy = rot(-0.38)*f.xy; f.y -= 34.0; float h = f.y + 6.0, sg = q.x > 0.0 ? 46.0 : 21.0 + 7.0*vn(vec3(q.z/4.0, 1.0, 1.0)); float fn = max(max(abs(f.x) - 2.6, abs(f.z - 190.0 - h*0.55) - 27.0 + h*0.36), max(h - sg, -h - 4.0)); res = un(res, vec2(fn*0.8, 5.0)); } // fins, one snapped
  { vec3 w = q - vec3(52, 0, 126); float st = max(max(w.x - 12.0 - 9.0*vn(vec3(q.z/6.0, 2.0, 2.0)), -w.x - 6.0), max(abs(w.z) - 40.0, abs(w.y) - 8.0)); res = un(res, vec2(st*0.8, 4.0)); }
  { vec3 c = p - vec3(-62, 62, 10); c.xy = rot(0.7)*c.xy; c.xz = rot(0.35)*c.xz; float pn = max(box(c - vec3(0, 0, 3.0*sin(c.x/14.0)), vec3(26, 14, 1.6), 0.6), -(length(c.xy - vec2(26, 9)) - 12.0)); res = un(res, vec2(pn*0.8, 4.0)); }
  return res; }
void surf(vec3 p, vec3 n, float m, inout S s){ s.rough = 0.9; s.e = vec3(0.0); s.th = 0.0; s.bump = 1.0; if (m < 1.5) { s.a = grit(p, n); return; }
  vec3 q = loc(p); float k = fb(p/20.0); vec4 r5 = tri(q, normalize(n), 90.0, 5.0), r4 = tri(q.zxy, normalize(n), 120.0, 4.0); vec3 rust = mix(vec3(0.080, 0.036, 0.022), vec3(0.26, 0.095, 0.035), r5.a*0.8 + 0.3*k - 0.1); float ho = hole(q); vec2 b = sect(q.z); float o = se(q.xy, b, 3.4);
  vec3 c = vec3(0.52, 0.49, 0.43); float pn = h2(vec2(floor(q.z/32.0 + 0.5) + 3.0, floor((atan(q.y, q.x) + 3.2)/0.7))); c *= 0.80 + 0.26*pn; // bone-white hull
  if (m < 2.5) { float bd = step(166.0, q.z)*step(q.z, 188.0); c = mix(c, vec3(0.42, 0.075, 0.030), bd); float hz = step(199.0, q.z); c = mix(c, step(0.5, fract((q.x + q.z*0.9)/20.0)) > 0.5 ? vec3(0.62, 0.36, 0.03) : vec3(0.03), hz);
    vec2 uv = vec2(0.5 + (q.x - 6.0)/74.0, 0.5 - (q.z - 138.0)/74.0); vec2 u2 = vec2(uv.x, uv.y); if (n.y > 0.1 && u2.x > 0.0 && u2.x < 1.0 && u2.y > 0.0 && u2.y < 1.0) { float st = tx(u2, float(NTEX), 0.0).r; c = mix(c, vec3(0.42, 0.075, 0.030), st*smoothstep(0.30, 0.45, r4.a*0.5 + k*0.5)); } }
  if (m > 4.5) c = mix(vec3(0.42, 0.075, 0.030), c, step(q.z, 0.0)); if (m > 3.5 && m < 4.5) c = mix(c, vec3(0.42, 0.075, 0.030), step(-104.0, q.x)*step(q.x, -92.0));
  float wear = smoothstep(0.47, 0.60, k*0.60 + r4.a*0.30 + 0.25*vn(vec3(q.xy/5.0, q.z/40.0)) - 0.05); s.rough = mix(0.5, 0.92, wear); c = mix(c, rust*(0.45 + 0.9*r5.a), wear*0.93); float run = smoothstep(0.60, 0.78, vn(vec3(q.x/3.2, q.y/3.2, q.z/60.0))); c = mix(c, vec3(0.10, 0.045, 0.025), run*0.5);
  float inner = step(o, -2.6)*step(m, 2.5)*step(q.z, 206.0); c = mix(c, vec3(0.050, 0.040, 0.036)*(0.6 + r5.a), inner);
  float soot = 0.92*exp(-max(ho, 0.0)/17.0) + 0.75*smoothstep(150.0, 236.0, q.z + 60.0*(k - 0.5))*(m < 2.5 ? 0.8 : 1.0); c *= 1.0 - clamp(soot*(0.65 + 0.6*k), 0.0, 0.93); // smoke-black round the hole and the engines
  if (m > 2.5 && m < 3.5) { vec2 u = vec2(abs(q.x) - 22.5, q.y); float ins = 1.0 - smoothstep(-1.0, 0.8, length(u) - 13.5 - 7.5*smoothstep(4.0, 42.0, q.z - 214.0)); c = mix(vec3(0.085, 0.070, 0.062), vec3(0.20, 0.105, 0.06), r5.a)*(0.6 + 0.6*k); c = mix(c, vec3(0.30, 0.17, 0.09), smoothstep(246.0, 256.0, q.z)*0.6); c = mix(c, vec3(0.03, 0.022, 0.02), ins*0.75); s.rough = 0.45; s.bump = 0.5; s.e = vec3(1.0, 0.30, 0.05)*ins*smoothstep(240.0, 212.0, q.z)*0.32; }
  if (inner > 0.5) s.e = vec3(1.0, 0.30, 0.05)*(0.06 + 0.9*crust(p, 11.0)*smoothstep(0.45, 0.6, vn(p/17.0)))*smoothstep(118.0, 40.0, q.z); // it never quite stopped burning
  float ft = smoothstep(52.0, 14.0, p.z + 40.0*(k - 0.5)); c = mix(c, grit(p, n), ft*0.75); c = mix(c, ashC(p), ashK(p, n, 0.6)*0.85*(1.0 - inner)); s.a = c; s.bump = m > 2.5 && m < 3.5 ? 0.4 : 0.35 + 0.5*wear; }
float relief(vec3 p, vec3 n, float m){ return m < 1.5 ? tri(p, n, 60.0, 0.0).a*2.4 : tri(loc(p), n, 70.0, 5.0).a*1.6; }` };

/* ---------- 5. the Spillway: lava coming over a wall of columns at the edge of the map ---------- */
AM.fall = { r: 236, top: 250, box: [-262, 266, 104], back: 128, zs: 260, sh: [-270, -250, 760, 390], step: 0.8, glsl: `
float hC(vec2 c){ float x = c.x - 10.0, e = 1.0 - smoothstep(130.0, 222.0, abs(x) + 26.0*(vn(vec3(c/40.0, 2.0)) - 0.5)); float f = c.y + 24.0*(vn(vec3(c.x/52.0, 5.0, 1.0)) - 0.5) + 30.0*(1.0 - e) - 20.0; // f = how far in front of the wall
  float h = (212.0 + 34.0*(vn(vec3(c/70.0, 9.0)) - 0.5))*e*(1.0 - smoothstep(-34.0, 26.0, f)*0.80) - 60.0*smoothstep(8.0, 44.0, f) + 26.0*(h2(floor(c + 0.5)) - 0.5)*smoothstep(-70.0, -10.0, f);
  float ch = smoothstep(44.0, 34.0, abs(x)); h = mix(h, c.y < -14.0 ? 178.0 + 5.0*h2(c) : -20.0, ch); h = mix(h, -20.0, smoothstep(-92.0, -112.0, c.y)); return abs(x) > 222.0 ? -20.0 : h; }
float gB;
float cols(vec3 p, float s, inout float best){ if (p.z > 262.0) return p.z - 250.0; p.xy += (vec2(vn(vec3(p.xy/41.0, p.z/300.0)), vn(vec3(p.xy/41.0, p.z/300.0 + 9.0))) - 0.5)*24.0; vec3 h0 = hexc(p.xy, s); float d = 1e3; for (int i = 0; i < 7; i++){ vec2 c = h0.xy; if (i > 0) { float an = float(i - 1)*1.04719755; c += vec2(cos(an), sin(an))*s; } float h = hC(c); h = h < 7.0 ? -20.0 : h; float r = h2(floor(c/s*4.0 + 0.5)); vec2 g = p.xy - c; float dx = hexd(g, s - 1.0 - 1.4*r), dz = p.z - h + g.x*0.14*(r - 0.5) + g.y*0.10*(r - 0.3); float w = length(max(vec2(dx, dz) + 1.2, 0.0)) - 1.2 + min(max(dx, dz) + 1.2, 0.0); if (w < d) d = w; if (w < best) { best = w; gSeam = -dx; gCol = r; gUV = vec2(p.z, h); } } return min(d, s*0.8)*0.85; }
float lavaY(vec3 p){ return -6.0 + 22.0*(1.0 - smoothstep(0.0, 70.0, p.z))*0.55 + 3.0*sin(p.x/7.0 + 2.0*sin(p.z/33.0)) + 5.0*(vn(vec3(p.x/8.0, p.z/40.0, 1.0)) - 0.5) + 14.0*smoothstep(168.0, 186.0, p.z)*-1.0; }
vec2 map(vec3 p){ float b = 1e3; vec2 res = vec2(cols(p, 21.0, b), 0.0); float x = p.x - 10.0;
  float w = 25.0 + 6.0*sin(p.z/29.0) + 9.0*(vn(vec3(sign(x), p.z/16.0, 2.0)) - 0.5) + 14.0*(1.0 - smoothstep(0.0, 70.0, p.z)); x += 5.0*sin(p.y/17.0)*step(p.y, -14.0); float fl = max(max(abs(x) - w, p.y - lavaY(p)), max(p.z - 188.0 + 0.05*p.y, -40.0 - p.y - 60.0)); res = un(res, vec2(fl*0.55, 2.0)); // the fall and the channel behind it
  float a = length((p.xy - vec2(12, 34))/vec2(92.0, 34.0)) - 1.0 + 0.55*(fb2(vec3(p.xy/26.0, 3.0)) - 0.5); float pl = p.z - 5.0 + 9.0*smoothstep(-0.02, 0.12, a) - 2.5*exp(-pow(a/0.07, 2.0)) + 1.5*(vn(vec3(p.xy/8.0, 6.0)) - 0.5); res = un(res, vec2(max(pl, length(p.xy - vec2(12, 34)) - 110.0)*0.7, 3.0)); // the pool under it
  float sl = p.z - 13.0*(1.0 - smoothstep(20.0, 84.0, p.y + 16.0*(vn(vec3(p.x/30.0, 2.0, 1.0)) - 0.5)))*(1.0 - smoothstep(190.0, 256.0, abs(x))) - 4.0*(fb2(vec3(p.xy/9.0, 1.0)) - 0.5) + 2.0*smoothstep(80.0, 98.0, p.y) + 2.0*smoothstep(225.0, 262.0, abs(x)) + 16.0*smoothstep(0.10, -0.12, a); sl = max(sl, -30.0 - p.y); res = un(res, vec2(sl*0.7, 1.0)); // scree
  for (int i = 0; i < 9; i++){ float f = float(i), X = -210.0 + 52.0*f + 26.0*h1(f), z = 7.0 + 9.0*h1(f + 5.0); vec3 c = vec3(X, 58.0 + 18.0*h1(f + 2.0), 5.0); if (abs(X - 12.0) > 100.0 && length(p - c) < z*2.6) res = un(res, vec2(stone(p - c, vec3(z*1.3, z, z*0.9), f + 1.0), 4.0)); }
  return res; }
void surf(vec3 p, vec3 n, float m, inout S s){ s.rough = 0.8; s.e = vec3(0.0); s.th = 0.0; s.bump = 1.0; float x = p.x - 10.0; float side = max(abs(x) - 38.0, 0.0), fr = smoothstep(-60.0, 0.0, p.y); vec3 spill = vec3(1.0, 0.32, 0.06)*(exp(-side/20.0)*0.8*smoothstep(205.0, 160.0, p.z)*max(0.15, 0.6 - 0.8*sign(x)*n.x) + 0.7*exp(-max(length((p.xy - vec2(12, 34))/vec2(1.7, 1.0)) - 38.0, 0.0)/16.0)*exp(-p.z/28.0));
  if (m > 1.5 && m < 2.5) { float st = fb2(vec3(p.x/5.0, p.z/70.0, 1.0)), sk = smoothstep(0.54, 0.70, vn(vec3(p.x/6.5, p.z/36.0, 3.0))), ed = smoothstep(0.0, 9.0, 34.0 - abs(x)); s.a = vec3(0.03, 0.015, 0.01); s.bump = 0.2; float top_ = smoothstep(176.0, 188.0, p.z), sk2 = smoothstep(0.50, 0.62, fb2(vec3(p.xy/8.0, 4.0))); s.e = hot(mix(0.30 + 0.62*st + 0.12*ed - 0.55*sk, 0.46 - 0.42*sk2 + 0.4*crust(vec3(p.xy, 2.0), 12.0), top_)); return; }
  if (m > 2.5 && m < 3.5) { float a = length((p.xy - vec2(12, 34))/vec2(92.0, 34.0)), c = crust(vec3(p.xy, 1.0) + 5.0*vn(p/7.0), 17.0), nearF = exp(-length((p.xy - vec2(12, 10))/vec2(1.5, 1.0))/24.0); s.a = vec3(0.030, 0.020, 0.017); s.bump = 0.5; s.e = hot(0.95*nearF + 0.62*c*(1.0 - smoothstep(0.75, 1.0, a)) + 0.02 - 0.35*smoothstep(0.7, 1.0, a)); return; }
  if (m > 0.5 && m < 1.5) s.a = grit(p, n); else { if (m > 3.5) { gSeam = 9.0; gCol = 0.4; gUV = vec2(3.0); } s.a = basalt(p, n); s.a = mix(s.a, ashC(p), ashK(p, n, 0.5)*0.8); s.rough = 0.62; }
  s.e = spill*(0.10 + 5.0*lum(s.a)); }
float relief(vec3 p, vec3 n, float m){ return m > 0.5 && m < 1.5 ? tri(p, n, 60.0, 0.0).a*2.4 : basaltR(p, n); }` };

/* ---------- 6. the Gate: an arch whose columns fan out like the spokes of a wheel, from one rock to another ---------- */
AM.arch = { r: 34, top: 252, box: [-206, 206, 58], back: 74, zs: 260, sh: [-200, -270, 580, 370], step: 0.85, glsl: `
vec2 map(vec3 p){ float bb = length((p - vec3(0, -4, 72))/vec3(1.0, 0.42, 1.04)) - 190.0; if (bb > 60.0) return vec2(bb*0.4, 0.0); float b = 1e3, d = 1e3;
  for (int i = 0; i < 15; i++){ float f = float(i), a = -0.12 + f*(3.38/14.0), j = h1(f + 2.0) - 0.5, up = sin(max(a, 0.0)); vec2 dr = vec2(cos(a), sin(a)); float r0 = 112.0 + 5.0*j, r1 = 160.0 + 22.0*(1.0 - up) + 16.0*j; vec3 A = vec3(dr.x*r0, -10.0*up + 4.0*j, dr.y*r0*1.30 - 4.0), B = vec3(dr.x*r1, -14.0*up - 4.0*j, dr.y*r1*1.28 - 4.0); float R = 25.0 + 9.0*(1.0 - up);
    d = min(d, bun(p, A, B, R*0.80, R, 12.0, 14.0, f + 40.0, 0.86, b)); }
  vec2 res = vec2(d, 0.0); float sd = sign(p.x); vec3 q = vec3(abs(p.x) - 140.0, p.y, p.z); res = un(res, vec2(skirt(q, 52.0, 8.0), 1.0));
  res = un(res, vec2(stone(p - vec3(-86, 22, 4), vec3(12, 10, 9), 3.0), 3.0)); res = un(res, vec2(stone(p - vec3(98, 34, 3), vec3(9, 8, 7), 5.0), 3.0)); return res; }
void surf(vec3 p, vec3 n, float m, inout S s){ s.rough = 0.8; s.e = vec3(0.0); s.th = 0.0; s.bump = 1.0; if (m > 0.5 && m < 1.5) { s.a = grit(p, n); return; } if (m > 2.5) { gSeam = 9.0; gCol = 0.4; gUV = vec2(3.0); }
  s.a = basalt(p, n); s.a = mix(s.a, ashC(p), ashK(p, n, 0.6)*0.85); s.rough = 0.62; }
float relief(vec3 p, vec3 n, float m){ return m > 0.5 && m < 1.5 ? tri(p, n, 60.0, 0.0).a*2.4 : basaltR(p, n); }` };

/* ---------- the machine ---------- */
let AMG = null;
async function amGL() {
  if (AMG) return AMG; const cv = document.createElement('canvas'); cv.width = cv.height = 16; const gl = cv.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: false }), N = AM_TEX.length;
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 11, gl.RGBA8, 1024, 1024, N + 1);
  const px = async url => { const im = new Image(); im.src = url; await im.decode(); const c = canvas(1024, 1024), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 1024, 1024); return g.getImageData(0, 0, 1024, 1024).data; };
  for (let i = 0; i < N; i++) { const d = await px('/src/lm/' + AM_TEX[i] + '_diff.jpg'), h = await px('/src/lm/' + AM_TEX[i] + '_disp.jpg'), hist = new Uint32Array(256); for (let k = 0; k < h.length; k += 4) hist[h[k]]++; // relief stretched to 0..1
    let lo = 0, hi = 255, s = 0; const n = h.length / 4; while ((s += hist[lo]) < n * 0.01) lo++; s = 0; while ((s += hist[hi]) < n * 0.01) hi--; for (let k = 0; k < h.length; k += 4) d[k + 3] = Math.max(0, Math.min(255, (h[k] - lo) / Math.max(1, hi - lo) * 255)); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 1024, 1024, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(d.buffer)); }
  { const c = canvas(1024, 1024), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '900 520px "Arial Narrow", Arial, sans-serif'; g.fillText('31', 512, 560); g.font = '900 170px Arial, sans-serif'; g.fillText('HALCYON', 512, 770); g.fillStyle = '#000'; for (const x of [250, 512, 774]) g.fillRect(x - 7, 120, 14, 460); // stencil bridges
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, N, 1024, 1024, 1, gl.RGBA, gl.UNSIGNED_BYTE, c); }
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return AMG = { gl, fbo: gl.createFramebuffer(), tex: [] };
}
function amProg(gl, H) { const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { const l = gl.getShaderInfoLog(sh), n = +(/ERROR: \d+:(\d+)/.exec(l) || [])[1]; throw new Error(l + '\n>> ' + (s.split('\n')[n - 1] || '').slice(0, 400)); } return sh; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, '#version 300 es\nlayout(location=0) in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }')); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, AM_LIB + `const float STEP = ${H.step.toFixed(3)}; const int NTEX = ${AM_TEX.length};\n` + H.glsl + AM_MAIN)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; }
/* one picture, in tiles (y down). view = { x, y (top left in the frame), k px per unit } */
function amDraw(M, prog, w, h, view, o, from = 0, to = h) { const { gl } = M, T = 192, out = [0, 1, 2].map(() => new Uint8ClampedArray(w * h * 4)), buf = new Uint8Array(T * T * 4); gl.useProgram(prog); const U = n => gl.getUniformLocation(prog, n);
  for (const t of M.tex) gl.deleteTexture(t); M.tex = []; gl.bindFramebuffer(gl.FRAMEBUFFER, M.fbo); gl.activeTexture(gl.TEXTURE1); for (let i = 0; i < 3; i++) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, T, T); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); M.tex.push(t); } gl.drawBuffers([0, 1, 2].map(i => gl.COLOR_ATTACHMENT0 + i)); gl.viewport(0, 0, T, T);
  gl.uniform1i(U('uTex'), 0); gl.uniform4f(U('uView'), view.x, view.y, view.k, 0); gl.uniform2f(U('uRes'), w, h); gl.uniform1i(U('uMode'), o.mode || 0); gl.uniform1f(U('uTop'), o.top); gl.uniform1f(U('uPpu'), view.k); gl.uniform1f(U('uZs'), o.zs);
  for (let y = from; y < to; y += T) for (let x = 0; x < w; x += T) { gl.uniform2f(U('uOrg'), x, y); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); const tw = Math.min(T, w - x), th = Math.min(T, to - y);
    for (let i = 0; i < (o.mode ? 1 : 3); i++) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.readPixels(0, 0, T, T, gl.RGBA, gl.UNSIGNED_BYTE, buf); for (let r = 0; r < th; r++) out[i].set(buf.subarray(r * T * 4, (r * T + tw) * 4), ((y + r) * w + x) * 4); } }
  return out; }
/* box filter; wt = picture whose alpha weighs each pixel */
function amDown(src, w, h, s, wt, alpha) { const W = w / s | 0, H = h / s | 0, out = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let r = 0, g = 0, b = 0, q = 0; for (let v = 0; v < s; v++) for (let u = 0; u < s; u++) { const i = ((y * s + v) * w + x * s + u) * 4, a = wt ? wt[i + 3] : 255; r += src[i] * a; g += src[i + 1] * a; b += src[i + 2] * a; q += a; } const o = (y * W + x) * 4; if (!q) continue; out[o] = r / q; out[o + 1] = g / q; out[o + 2] = b / q; out[o + 3] = alpha ? q / (s * s) : 255; } return { rgba: out, w: W, h: H }; }
const amBand = (h, i, k) => i >= k ? h : Math.round(h * i / k / 16) * 16;
const amCut = (q, x, y, w, h) => { const c = canvas(q.w, q.h), d = canvas(w, h); putCell(c.getContext('2d'), q, 0, 0); d.getContext('2d').drawImage(c, -x, -y); return d; };
window.bake = async o => { const M = await amGL(), ss = +(o.ss || 2), S = Math.sin(55 * Math.PI / 180), C = Math.cos(55 * Math.PI / 180);
  for (const name of (o.only || Object.keys(AM).join(',')).split(',')) { const H = AM[name], u = +(o.ppu || H.ppu || 2.8), t0 = performance.now(), prog = amProg(M.gl, H), [x0, x1, ys] = H.box, al = v => Math.ceil(v / 4) * 4, cw = al((x1 - x0) * u), up = Math.ceil((H.top * C + (H.back || 100) * S) * u), ch = al(up + ys * S * u), ax = -x0 * u, [sx, sy, sw, sh] = H.sh;
    let c, n, g; if (o.join) { [c, n, g] = [0, 1, 2].map(() => new Uint8ClampedArray(cw * ss * ch * ss * 4)); // put the bands together
      for (let i = 0; i < +o.join; i++) for (const [q, a] of [['c', c], ['n', n], ['g', g]]) for (const al of ['', 'a']) { const im = new Image(); im.src = `/prev/_band-${name}-${i}${q}${al}.png`; await im.decode(); const cv = canvas(im.width, im.height), x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, im.width, im.height).data, y0 = amBand(ch * ss, i, +o.join) * cw * ss * 4; if (al) for (let k = 0; k < d.length; k += 4) a[y0 + k + 3] = d[k]; else for (let k = 0; k < d.length; k += 4) { a[y0 + k] = d[k]; a[y0 + k + 1] = d[k + 1]; a[y0 + k + 2] = d[k + 2]; } } }
    else { const [i, k] = (o.band || '0/1').split('/').map(Number), y0 = amBand(ch * ss, i, k), y1 = amBand(ch * ss, i + 1, k); [c, n, g] = amDraw(M, prog, cw * ss, ch * ss, { x: x0, y: -up / u, k: u * ss }, { top: H.top, zs: H.zs }, y0, y1);
      if (o.band) { for (const [q, a] of [['c', c], ['n', n], ['g', g]]) for (const al of ['', 'a']) { const d = a.slice(y0 * cw * ss * 4, y1 * cw * ss * 4); for (let j = 0; j < d.length; j += 4) { if (al) d[j] = d[j + 1] = d[j + 2] = d[j + 3]; d[j + 3] = 255; } const cv = canvas(cw * ss, y1 - y0); cv.getContext('2d').putImageData(new ImageData(d, cw * ss, y1 - y0), 0, 0); await saveCanvas(`_band-${name}-${i}${q}${al}.png`, cv); } console.log(name, 'band', i, (performance.now() - t0) | 0, 'ms'); continue; } }
    const hgt = new Uint8ClampedArray(n.length); for (let i = 0; i < n.length; i += 4) hgt[i] = hgt[i + 1] = hgt[i + 2] = n[i + 3]; let mg = 0; for (let i = 0; i < g.length; i += 4) mg = Math.max(mg, g[i], g[i + 1]); const any = mg > 60;
    const R = amDown(c, cw * ss, ch * ss, ss, c, true); let bx0 = cw, bx1 = 0, by0 = ch, by1 = 0; for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (R.rgba[(y * cw + x) * 4 + 3] > 6) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; } // crop, on multiples of 4 px
    console.log(name, 'covers', bx0, bx1, by0, by1, 'of', cw, ch, bx0 < 3 || by0 < 3 || bx1 > cw - 4 || by1 > ch - 4 ? 'TOUCHES THE EDGE' : ''); bx0 = Math.max(0, (bx0 - 4) & ~3); by0 = Math.max(0, (by0 - 4) & ~3); const w = Math.min(cw - bx0, al(bx1 + 5 - bx0)), h = Math.min(ch - by0, al(by1 + 5 - by0));
    const half = (q, wt, a) => amCut(amDown(q, cw * ss, ch * ss, ss * 2, wt, a), bx0 / 2, by0 / 2, w / 2, h / 2), A = { c: amCut(R, bx0, by0, w, h), n: half(n, c, true), h: half(hgt, c, true), g: half(g, null, false) };
    const [sg] = amDraw(M, prog, sw, sh, { x: sx, y: sy, k: 1 }, { mode: 1, top: H.top, zs: H.zs }); A.s = amCut({ rgba: sg, w: sw, h: sh }, 0, 0, sw, sh);
    const pv = canvas(w + 120, h + 60), pg = pv.getContext('2d'); pg.fillStyle = '#8d6f57'; pg.fillRect(0, 0, pv.width, pv.height); pg.save(); pg.translate(60 + ax - bx0, 30 + up - by0); pg.scale(u, u * S); pg.drawImage(A.s, sx, sy); if (H.r) { pg.strokeStyle = 'rgba(0,255,255,.5)'; pg.lineWidth = 0.5; pg.beginPath(); pg.arc(0, 0, H.r, 0, 7); pg.stroke(); } pg.restore(); pg.drawImage(A.c, 60, 30);
    pg.fillStyle = '#223'; pg.beginPath(); pg.ellipse(60 + ax - bx0 + (H.r + 26) * u, 30 + up - by0 + 60 * u, 9 * u, 16 * u, 0, 0, 7); pg.fill(); // a soldier-sized mark
    await saveCanvas(`_lm-as-${name}.png`, pv); if (any) { const nv = canvas(w, h), ng = nv.getContext('2d'); ng.fillStyle = '#0a0c16'; ng.fillRect(0, 0, w, h); ng.globalAlpha = 0.25; ng.drawImage(A.c, 0, 0); ng.globalAlpha = 1; ng.globalCompositeOperation = 'lighter'; ng.drawImage(A.g, 0, 0, w, h); await saveCanvas(`_lm-as-${name}-night.png`, nv); }
    console.log(name, 'cell', w, h, 'MB', ((w * h * (1.5 + (any ? 0.25 : 0)) + sw * sh) * 4 / 1048576).toFixed(1), (performance.now() - t0) | 0, 'ms'); M.gl.deleteProgram(prog); if (o.dry) continue;
    for (const [q, f, z] of [['c', '', 0.9], ['n', '-n', 1], ['h', '-h', 1], ['s', '-s', 0.82]]) await saveCanvas(`t25/lm-as-${name}${f}.webp`, A[q], z); if (any) await saveCanvas(`t25/lm-as-${name}-g.webp`, A.g, 0.86);
    await saveFile(`t25/lm-as-${name}.json`, { cell: [w, h], cols: 1, rows: 1, unit: u, zScale: H.zs, cells: [{ ax: +(ax - bx0).toFixed(1), ay: up - by0, r: H.r, top: H.top, glow: any }], shadow: { cell: [sw, sh], unit: 1, ox: -sx, oy: -sy } }); } };
