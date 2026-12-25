/* The 2.5D Diapason baker (runs in the page; loaded by tools/bake/diapason25.mjs after lib25d.js). Contract: docs/25d.md.
   The worm boss is an original design: a hand-written signed distance field ray-marched in WebGL2 (headless Chromium on
   SwiftShader) from the shared 2.5D camera CAM25, lit by CAM25.SUN. Ash-world look: dark umber chitin under ash dust and rock
   crust, worn edges, and molten heat only in thin seams, the wound plate and the gullet.
   Parts, each an atlas of yaws (columns) x spine pitches (rows), one march per cell writing every layer at once (MRT):
     head-0 / head-1  jaw petals nearly shut / splayed wide
     seg-0 / 1 / 2    body plate: plain, spined, broken open (glows)
     tail             the tapering tip
   Layers (docs/25d.md): <name>.webp colour, -n world normal, -h height, -g glow (all but the colour at half size: gScale, nScale, hScale in the manifest). The "ground point" of a cell lies
   `half` model units under the part's centre, so heights are never negative.
   Model units: 1 = a body plate's radius. Model frame: +x along the spine toward the head, +z the back, y the flank. */
'use strict';
const D25B = { yaws: 16,
  parts: {
    head: { c: 448, span: 5.7, half: 2.7, id: 1, pitches: [-78, -52, -26, 0, 30, 65], files: [['d25-head-0', 0.12], ['d25-head-1', 1]] },
    seg: { c: 336, span: 3.3, half: 1.62, id: 0, pitches: [-78, -52, -26, 0, 26, 52, 78], files: [['d25-seg-0', 0], ['d25-seg-1', 1], ['d25-seg-2', 2]] },
    tail: { c: 176, span: 3.6, half: 1.8, id: 2, pitches: [-70, -35, 0, 35, 70], files: [['d25-tail', 0]] } } };

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uSpan, uHalf, uVar; uniform mat3 uM; uniform int uPart; uniform vec3 uSun, uCam, uUp;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oN; layout(location=2) out vec4 oH; layout(location=3) out vec4 oG;
const float PI = 3.14159265;
float sdEll(vec3 p, vec3 r){ float k0 = length(p/r), k1 = length(p/(r*r)); return k0*(k0-1.0)/max(k1, 1e-5); }
float sdCap(vec3 p, vec3 a, vec3 b, float ra, float rb){ vec3 pa = p-a, ba = b-a; float h = clamp(dot(pa,ba)/dot(ba,ba), 0.0, 1.0); return length(pa-ba*h) - mix(ra, rb, h); }
float smin(float a, float b, float k){ float h = max(k-abs(a-b), 0.0)/k; return min(a,b) - h*h*k*0.25; }
float smax(float a, float b, float k){ return -smin(-a, -b, k); }
float hash31(vec3 p){ p = fract(p*vec3(0.1031,0.1030,0.0973)); p += dot(p, p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash31(i), hash31(i+vec3(1,0,0)), f.x), mix(hash31(i+vec3(0,1,0)), hash31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash31(i+vec3(0,0,1)), hash31(i+vec3(1,0,1)), f.x), mix(hash31(i+vec3(0,1,1)), hash31(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a*vn(p); p = p*2.03+7.1; a *= 0.5; } return s; }
vec3 ry(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z); }
vec3 rz(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(c*p.x + s*p.y, -s*p.x + c*p.y, p.z); }
// materials: 0 chitin, 1 hot seam, 2 teeth/bone, 3 gullet, 4 belly, 5 horn, 6 eye, 7 flesh, 8 rock crust, 9 open wound
vec2 U(vec2 a, vec2 b){ return a.x < b.x ? a : b; }

/* ---- head ---- */
vec2 petals(vec3 p, float j){
  // five armoured petals round the mouth; the top one is the longest, one lower petal lost its tip in some old fight
  float a = atan(p.z, p.y), rr = length(p.yz), sec = 2.0*PI/5.0, id = floor((a - PI*0.5)/sec + 0.5), al = a - PI*0.5 - id*sec;
  float w = rr*sin(al), rad = rr*cos(al); id = mod(id, 5.0);
  float L = id < 0.5 ? 1.62 : id < 1.5 || id > 3.5 ? 1.42 : 1.3; bool broken = id > 1.5 && id < 2.5; if (broken) L = 0.95;
  float ang = mix(-0.34, 0.92, j) + (id < 0.5 ? 0.12*j : 0.0) - (broken ? -0.1 : 0.0);
  vec2 q = vec2(p.x - 0.55, rad - 0.92), d = vec2(cos(ang), sin(ang)), nn = vec2(-d.y, d.x);
  float u = dot(q, d), v = dot(q, nn);
  v += 0.30*max(u, 0.0)*max(u, 0.0)*mix(0.5, 0.75, j) - 0.10*u; // curls back in toward the axis like a claw
  float tt = clamp(u/L, 0.0, 1.0), W = (0.56*sqrt(max(1.0 - tt*tt, 0.0)) + 0.05)*smoothstep(-0.35, 0.25, u + 0.1);
  if (broken) W = 0.55*(1.0 - 0.25*tt);
  float th = 0.10 + 0.12*(1.0 - smoothstep(0.0, W + 0.02, abs(w)))*(1.0 - 0.6*tt) + 0.035*(1.0 - smoothstep(0.0, 0.09, abs(fract(u*3.2) - 0.5)*0.31)); // midrib and growth bands
  float cup = 0.42*w*w; // cupped across its width
  float vv = v + cup;
  float cut = broken ? u - L + 0.12*sin(w*17.0) + 0.1*sin(w*31.0 + 1.0) : u - L;
  float leaf = smax(smax(abs(vv) - th, abs(w) - W, 0.12), max(cut, -u - 0.28), 0.07)*0.62;
  vec2 r = vec2(leaf, vv < -th*0.25 ? 7.0 : 0.0);
  // hooked tip
  if (!broken) { vec3 Q = vec3(u, vv, w); r = U(r, vec2(sdCap(Q, vec3(L - 0.22, 0.0, 0.0), vec3(L + 0.2, -0.16, 0.0), 0.13, 0.015)*0.7, 5.0)); }
  // two rows of teeth down the inner edges, a few missing
  float ui = clamp(floor(u/0.19 + 0.5), 1.0, floor((L - 0.12)/0.19)), hs = hash31(vec3(ui, id, w > 0.0 ? 3.0 : 8.0));
  float ub = ui*0.19, wb = (0.56*sqrt(max(1.0 - (ub/L)*(ub/L), 0.0)) + 0.05)*0.80, tl = (0.24 + 0.16*hs)*(hs < 0.12 ? 0.25 : 1.0);
  vec3 Q = vec3(u, vv, abs(w)); r = U(r, vec2(sdCap(Q, vec3(ub, -0.05, wb), vec3(ub + 0.05, -0.08 - tl, wb*0.86), 0.062, 0.006)*0.7, 2.0));
  float um = clamp(floor(u/0.26 + 0.5), 1.0, 4.0)*0.26; if (um < L - 0.2) r = U(r, vec2(sdCap(vec3(u, vv, w), vec3(um, -0.08, 0.0), vec3(um + 0.04, -0.30, 0.0), 0.05, 0.006)*0.7, 2.0));
  return r;
}
vec2 headMap(vec3 p){
  float j = uVar; vec3 q = vec3(p.x, abs(p.y), p.z); float left = p.y < 0.0 ? 1.0 : 0.0;
  // the skull under the plates
  float sk = sdEll(p - vec3(-0.45, 0.0, 0.0), vec3(1.22, 1.10, 0.94));
  sk = smin(sk, sdEll(p - vec3(0.35, 0.0, 0.0), vec3(0.55, 1.08, 1.02)), 0.2);
  vec2 r = vec2(sk, 4.0);
  // layered plates: four down the crown, each lifting its rear edge over the next
  for (int i = 0; i < 4; i++) { float f = float(i); vec3 o = p - vec3(0.46 - f*0.50, 0.0, 0.60 + 0.05*f - f*f*0.035); o = ry(o, 0.40);
    float pl = sdEll(o, vec3(0.52, 1.10 - f*0.07, 0.50)); pl = smax(pl, -(o.x + 0.40 + 0.06*sin(o.y*9.0 + f*2.0)), 0.05); pl = smin(pl, sdEll(o - vec3(0.0, 0.0, 0.40), vec3(0.42, 0.13, 0.13)), 0.10); r = U(r, vec2(pl, 0.0)); }
  // cheek plates: three a side
  for (int i = 0; i < 3; i++) { float f = float(i); vec3 o = q - vec3(0.32 - f*0.55, 1.04 + 0.12*f - 0.07*f*f, -0.10 + 0.05*f); o = rz(o, 0.42); r = U(r, vec2(smax(sdEll(o, vec3(0.50, 0.30, 0.62 - 0.06*f)), -(o.x + 0.42 + 0.05*sin(o.z*8.0 + f)), 0.05), 0.0)); }
  // chin plates
  for (int i = 0; i < 3; i++) { float f = float(i); vec3 o = p - vec3(0.25 - f*0.5, 0.0, -0.78 + 0.03*f); r = U(r, vec2(sdEll(ry(o, -0.25), vec3(0.45, 0.72, 0.30)), 4.0)); }
  // horns: a big swept pair on the brow (the left one snapped), smaller ones on the cheeks and jaw
  vec3 h0 = vec3(-0.10, 0.66, 0.84), h1 = vec3(-0.80, 1.02, 1.42), h2 = vec3(-1.55, 1.02, 1.72);
  float hd = sdCap(q, h0, h1, 0.25, 0.15); if (left < 0.5) hd = smin(hd, sdCap(q, h1, h2, 0.15, 0.02), 0.08); else hd = smax(hd, dot(q - vec3(-0.70, 0.98, 1.34), normalize(vec3(-0.7, 0.2, 0.55))) + 0.05*sin(q.y*40.0), 0.02);
  hd = min(hd, sdCap(q, vec3(-0.30, 1.16, 0.18), vec3(-1.10, 1.72, 0.30), 0.17, 0.015));
  hd = min(hd, sdCap(q, vec3(-0.75, 1.10, -0.18), vec3(-1.45, 1.52, -0.28), 0.14, 0.012));
  hd = min(hd, sdCap(q, vec3(0.20, 0.55, -0.88), vec3(-0.35, 0.80, -1.40), 0.13, 0.012));
  hd = min(hd, sdCap(p, vec3(-0.55, 0.0, 0.98), vec3(-1.15, 0.0, 1.52), 0.16, 0.012));
  r = U(r, vec2(hd*0.9, 5.0));
  // battle scars: three claw slashes over the left brow, a crater in the right cheek
  float sc = 1e3; for (int i = 0; i < 3; i++) { float f = float(i); sc = min(sc, sdCap(p, vec3(0.62 - f*0.24, -0.25 - f*0.10, 1.12), vec3(0.05 - f*0.24, -1.22, 0.42 - f*0.05), 0.055, 0.075)); }
  sc = min(sc, length(p - vec3(-0.18, 1.30, 0.20)) - 0.2);
  if (sc < 0.12 && r.y < 0.5) r = vec2(smax(r.x, -sc, 0.03), sc < 0.02 ? 9.0 : r.y);
  // the maw: a round bore, ringed gullet, molten at the bottom
  float R = length(p.yz), mr = mix(0.70, 0.86, j), dep = clamp((0.75 - p.x)/1.7, 0.0, 1.0), br = mr*(1.0 - 0.50*dep);
  float bore = max(R - br, -(p.x + 0.98)); r.x = smax(r.x, -bore, 0.08);
  if (R < br + 0.10 && p.x > -1.1) { float k = clamp(floor((0.62 - p.x)/0.21 + 0.5), 0.0, 7.0), xk = 0.62 - k*0.21, bk = mr*(1.0 - 0.50*clamp((0.75 - xk)/1.7, 0.0, 1.0));
    float ring = length(vec2(R - bk, p.x - xk)) - 0.085; vec2 g = vec2(ring, 3.0);
    float n = 15.0 - k, a = atan(p.z, p.y) + k*0.7, sa = 2.0*PI/n, l = a - floor(a/sa + 0.5)*sa; vec3 o = vec3(p.x - xk, R*cos(l), R*sin(l));
    g = U(g, vec2(sdCap(o, vec3(0.0, bk - 0.02, 0.0), vec3(-0.05, bk*0.62, 0.0), 0.055, 0.006)*0.8, 2.0));
    g = U(g, vec2(p.x + 0.93, 3.0)); r = U(r, g); }
  float lip = length(vec2(R - mr - 0.10, p.x - 0.62)) - 0.13; r = U(r, vec2(lip, 7.0));
  r = U(r, petals(p, j));
  // eyes: clusters of small ones sunk between the brow plates and the cheeks
  for (int i = 0; i < 8; i++) { float f = float(i); vec3 c = vec3(0.70 - f*0.13 + 0.04*sin(f*4.0), 0.93 + 0.07*sin(f*2.3) + f*0.022, 0.56 + 0.15*sin(f*2.6 + 1.0)); float er = i == 2 ? 0.125 : 0.080 - 0.012*mod(f*2.0, 5.0);
    if (left > 0.5 && i < 3) continue; // blinded on the scarred side
    float s = length(q - c) - er; r.x = smax(r.x, -(s - 0.035), 0.03); r = U(r, vec2(s, 6.0)); }
  // neck: collar, then a thin hot seam
  r = U(r, vec2(max(R - 0.98, abs(p.x + 1.42) - 0.14) - 0.05, 0.0));
  r = U(r, vec2(max(R - 0.90, abs(p.x + 1.62) - 0.09), R > 0.86 && abs(p.x + 1.625 + 0.02*sin(atan(p.z, p.y)*7.0)) < 0.028 && sin(atan(p.z, p.y)*5.0 + 1.0) > -0.35 ? 1.0 : 4.0));
  return r;
}
/* ---- body plate ---- */
float barrel(vec3 p, out float R){ // a plate that swells to a flared rear lip
  R = length(vec2(p.y, p.z*(p.z > 0.0 ? 0.97 : 1.08))); float a = atan(p.z, p.y);
  float x = p.x, pr = x > -0.36 ? 0.80 + 0.21*cos((x + 0.36)*1.32) : 1.01 - 0.9*(x + 0.36)*(x + 0.36);
  pr += 0.030*cos(a*9.0 + 0.6)*smoothstep(0.7, -0.3, x); // fluted: long ridges running down the trunk
  float d = max(R - pr, max(x - 0.80 + 0.32*R*R, -x - 0.50 + 0.05*sin(a*7.0 + uVar*2.0) + 0.03*sin(a*17.0)));
  return d*0.85;
}
vec2 segMap(vec3 p){
  vec3 q = vec3(p.x, abs(p.y), p.z); float R, v = uVar, a = atan(p.z, p.y), b = barrel(p, R);
  b = smax(b, -(abs(p.x - 0.30 - 0.03*sin(a*5.0 + v)) - 0.016), 0.03); // a growth line
  vec2 r = vec2(b, p.z < -0.45*R ? 4.0 : 0.0);
  // the core behind the lip: dark, with one thin hot seam
  r = U(r, vec2(max(R - 0.80, abs(p.x + 0.50) - 0.40), abs(p.x + 0.60 + 0.025*sin(a*6.0)) < 0.045 ? 1.0 : 4.0));
  // keel scutes down the back
  float back = sdEll(ry(p - vec3(-0.05, 0.0, 0.98), 0.30), vec3(0.42, 0.26, 0.17)); r = U(r, vec2(back, 0.0));
  for (int i = 0; i < 2; i++) { float f = float(i); r = U(r, vec2(sdEll(ry(q - vec3(-0.08 - 0.1*f, 0.60 + 0.30*f, 0.80 - 0.42*f), 0.2), vec3(0.34, 0.17, 0.15)), 0.0)); }
  if (v > 0.5 && v < 1.5) { // spined plate: a tall back spine, swept flank spines, one of them snapped
    float s = smin(sdCap(p, vec3(0.05, 0.0, 0.92), vec3(-0.28, 0.0, 1.32), 0.21, 0.13), sdCap(p, vec3(-0.28, 0.0, 1.32), vec3(-0.80, 0.0, 1.58), 0.13, 0.012), 0.08);
    s = min(s, p.y > 0.0 ? sdCap(q, vec3(0.05, 0.72, 0.62), vec3(-0.60, 1.18, 1.00), 0.17, 0.012) : smax(sdCap(q, vec3(0.05, 0.72, 0.62), vec3(-0.60, 1.18, 1.00), 0.17, 0.08), q.y - 0.95 + 0.04*sin(q.x*30.0), 0.02));
    s = min(s, sdCap(q, vec3(0.05, 0.95, -0.05), vec3(-0.62, 1.50, -0.12), 0.16, 0.012)); r = U(r, vec2(s*0.9, 5.0));
  } else r = U(r, vec2(sdCap(q, vec3(-0.10, 0.92, 0.30), vec3(-0.50, 1.20, 0.40), 0.12, 0.03)*0.9, 5.0)); // stubby broken hooks
  if (v > 1.5) { // broken open: a bite out of the plate, the molten body behind it
    float n1 = vn(p*6.0)*0.16; float bite = min(min(sdEll(p - vec3(0.10, 0.62, 0.62), vec3(0.46, 0.50, 0.52)), sdEll(p - vec3(0.02, -0.92, 0.10), vec3(0.36, 0.34, 0.44))), min(sdEll(p - vec3(0.06, -0.18, -0.96), vec3(0.42, 0.52, 0.34)), sdEll(p - vec3(-0.05, 0.86, -0.45), vec3(0.30, 0.30, 0.34)))) - 0.05 + n1;
    r.x = smax(r.x, -bite, 0.03); if (bite < 0.02 && r.y != 1.0) r.y = 0.0;
    r = U(r, vec2(sdEll(p - vec3(0.05, 0.0, 0.0), vec3(0.62, 0.83, 0.83)) - 0.06*vn(p*7.0), 9.0)); }
  // ash and rock crusted onto the back
  if (r.x < 0.2 && r.y < 0.5) { float up = smoothstep(-0.1, 0.8, p.z/max(R, 0.2)), m = smoothstep(0.50, 0.72, vn(p*2.3 + v*5.7 + 3.0)*0.72 + 0.28*vn(p*5.1))*up*smoothstep(0.78, 0.5, p.x); float d = m*(0.13 + 0.05*vn(p*9.0 + 9.0)); if (d > 0.018) r = vec2((r.x - d + 0.018)*0.6, 8.0); }
  return r;
}
vec2 tailMap(vec3 p){
  float x = p.x, a = atan(p.z, p.y), t = clamp((x + 1.35)/2.35, 0.0, 1.0), k = fract(x*2.1 + 0.2), R = length(p.yz);
  float rr = mix(0.05, 0.86, pow(t, 0.8))*(0.90 + 0.12*(1.0 - k)) + 0.02*cos(a*7.0);
  vec2 r = vec2(max(R - rr, max(x - 1.05 + 0.40*R*R, -x - 1.4))*0.7, k > 0.94 && x > -0.7 ? 1.0 : 0.0);
  vec3 q = vec3(p.x, abs(p.y), p.z);
  float s = sdCap(p, vec3(-1.2, 0.0, 0.0), vec3(-1.72, 0.0, 0.30), 0.10, 0.005);
  s = min(s, sdCap(q, vec3(0.45, 0.45, 0.45), vec3(-0.15, 0.80, 0.80), 0.13, 0.01)); s = min(s, sdCap(p, vec3(-0.2, 0.0, 0.45), vec3(-0.75, 0.0, 0.85), 0.11, 0.01));
  return U(r, vec2(s, 5.0));
}
vec2 map(vec3 p){ return uPart == 1 ? headMap(p) : uPart == 0 ? segMap(p) : tailMap(p); }
vec3 nrm(vec3 p){ vec2 e = vec2(0.004, -0.004); return normalize(e.xyy*map(p+e.xyy).x + e.yyx*map(p+e.yyx).x + e.yxy*map(p+e.yxy).x + e.xxx*map(p+e.xxx).x); }
float shadow(vec3 ro, vec3 rd){ float res = 1.0, t = 0.04; for (int i = 0; i < 36; i++){ float h = map(ro+rd*t).x; res = min(res, 8.0*h/t); t += clamp(h, 0.03, 0.25); if (res < 0.01 || t > 4.0) break; } return smoothstep(0.0, 1.0, res); }
float aoc(vec3 p, vec3 n){ float oc = 0.0, s = 1.0; for (int i = 1; i <= 5; i++){ float h = 0.075*float(i); oc += (h - map(p+n*h).x)*s; s *= 0.72; } return clamp(1.0 - 1.35*oc, 0.0, 1.0); }
vec3 tone(vec3 c){ c = c*(1.0 + c*0.12)/(1.0 + 0.62*c); return pow(clamp(c, 0.0, 1.0), vec3(1.0/2.2)); }
void main(){
  oC = oN = oH = oG = vec4(0.0);
  vec2 s = (gl_FragCoord.xy/uRes - 0.5)*uSpan;
  vec3 ro = uM*(vec3(1,0,0)*s.x + uUp*s.y + uCam*8.0), rd = -(uM*uCam), L = uM*uSun, V = -rd, UPm = uM*vec3(0,0,1);
  float br = uSpan*0.62, bb = dot(ro, rd), disc = bb*bb - dot(ro, ro) + br*br; if (disc < 0.0) return;
  float t = max(0.0, -bb - sqrt(disc)), tEnd = -bb + sqrt(disc); vec2 h; bool hit = false;
  for (int i = 0; i < 150; i++){ h = map(ro+rd*t); if (h.x < 0.0015) { hit = true; break; } t += h.x*0.9; if (t > tEnd) break; }
  if (!hit) return;
  vec3 p = ro + rd*t, n = nrm(p); int m = int(h.y + 0.5); vec3 gn = n;
  float sd = uVar*3.1 + float(uPart)*7.0, big = fbm(p*3.1 + sd), pit = fbm(p*9.0 + sd), grain = fbm(p*30.0);
  { vec2 e = vec2(0.012, 0.0); float k = m == 0 ? 0.046 : m == 8 ? 0.075 : m == 4 ? 0.050 : m == 5 ? 0.016 : m == 9 || m == 7 ? 0.03 : 0.006; vec3 pp = m == 5 ? p*vec3(4.0, 12.0, 12.0) : p*11.0; float s0 = m == 5 ? 1.0 : 11.0;
    vec3 g = vec3(fbm(pp+e.xyy*s0), fbm(pp+e.yxy*s0), fbm(pp+e.yyx*s0)) - fbm(pp); g /= e.x; g -= n*dot(g, n); n = normalize(n - g*k); }
  vec3 alb, em = vec3(0.0); float gl = 0.4, sp = 0.5;
  float heat = 0.55 + 0.9*smoothstep(0.35, 0.65, fbm(p*5.0 + 3.0 + sd));
  if (m == 0) { alb = mix(vec3(0.026, 0.019, 0.017), vec3(0.054, 0.032, 0.023), big)*(0.5 + 0.8*pit); if (uPart == 1) alb *= vec3(1.25, 1.12, 1.0); gl = 0.62; sp = 0.9; }
  else if (m == 1) { alb = vec3(0.06, 0.03, 0.02); float gap = smoothstep(0.30, 0.55, fbm(p*3.7 + 1.7 + sd)); em = vec3(2.6, 0.72, 0.10)*heat*(0.25 + gap); }
  else if (m == 2) { alb = vec3(0.60, 0.50, 0.36)*(0.55 + 0.7*grain); gl = 0.7; sp = 0.7; }
  else if (m == 3) { float dep = clamp((0.62 - p.x)/1.5, 0.0, 1.0); alb = mix(vec3(0.24, 0.055, 0.035), vec3(0.3, 0.1, 0.03), dep)*(0.6 + 0.6*pit); gl = 0.8; sp = 1.0; float cr = smoothstep(0.02, 0.07, abs(fract((0.62 - p.x)/0.21 + 0.5) - 0.5)*0.21); em = mix(vec3(0.10, 0.012, 0.003), vec3(2.4, 0.62, 0.08), pow(dep, 1.6))*(0.35 + 0.6*heat)*(0.15 + 0.85*cr); if (p.x < -0.90) em = mix(vec3(3.0, 0.9, 0.12), vec3(5.0, 2.6, 0.7), smoothstep(0.35, 0.0, length(p.yz)))*(0.5 + 0.5*heat); }
  else if (m == 4) { alb = vec3(0.052, 0.038, 0.032)*(0.5 + 0.9*pit); gl = 0.3; sp = 0.35; }
  else if (m == 5) { alb = mix(vec3(0.030, 0.024, 0.022), vec3(0.17, 0.13, 0.095), smoothstep(0.35, 0.75, fbm(p*vec3(2.5, 9.0, 9.0))))*0.9; gl = 0.7; sp = 0.9; }
  else if (m == 6) { alb = vec3(0.10, 0.03, 0.01); gl = 1.0; sp = 2.0; float e = max(dot(gn, V), 0.0); em = vec3(3.4, 1.0, 0.12)*smoothstep(0.55, 0.98, e)*(1.0 - 0.9*smoothstep(0.90, 0.97, e)*step(0.5, 1.0)); }
  else if (m == 7) { alb = mix(vec3(0.26, 0.070, 0.050), vec3(0.42, 0.16, 0.10), pit)*(0.6 + 0.5*big); gl = 0.85; sp = 1.1; float vein = smoothstep(0.035, 0.0, abs(fbm(p*4.0) - 0.48)); em = vec3(0.9, 0.18, 0.03)*vein*0.5*smoothstep(1.4, 0.5, p.x); }
  else if (m == 8) { alb = mix(vec3(0.085, 0.077, 0.072), vec3(0.20, 0.18, 0.165), pit)*(0.7 + 0.5*grain); gl = 0.05; sp = 0.1; }
  else { float c = abs(fbm(p*4.2 + 2.0 + sd) - 0.5), hot = smoothstep(0.065, 0.0, c); alb = mix(vec3(0.10, 0.035, 0.022), vec3(0.03, 0.02, 0.018), pit); gl = 0.7; sp = 0.8; em = uPart == 1 ? vec3(0.7, 0.13, 0.02)*hot : vec3(4.6, 1.5, 0.24)*hot + vec3(0.65, 0.12, 0.015)*(0.4 + heat*0.5); }
  float c2 = 0.035; vec3 t1 = normalize(cross(gn, abs(gn.x) < 0.9 ? vec3(1,0,0) : vec3(0,1,0))), t2 = cross(gn, t1);
  float curv = (map(p+t1*c2).x + map(p-t1*c2).x + map(p+t2*c2).x + map(p-t2*c2).x - 4.0*h.x)/c2;
  if (m == 0 || m == 5) alb = mix(alb, vec3(0.42, 0.33, 0.25)*(0.5 + 0.8*grain), smoothstep(0.35, 1.3, curv + 0.5*(pit - 0.5))*0.6); // edges worn to pale umber
  alb *= mix(1.0, 0.35, smoothstep(-0.02, -0.55, curv));
  if (m == 0) { float scr = smoothstep(0.03, 0.0, abs(fbm(p*vec3(2.2, 5.0, 5.0) + 11.0) - 0.5))*step(0.52, vn(p*1.9)); alb = mix(alb, vec3(0.30, 0.24, 0.19), scr*0.12); }
  float up = dot(gn, UPm);
  if (m == 0 || m == 4 || m == 5 || m == 8) { float dust = smoothstep(0.30, 0.95, up*0.75 + 0.55*(big - 0.45) + 0.25*(1.0 - smoothstep(-0.4, 0.0, curv)))*(m == 5 ? 0.12 : m == 8 ? 0.35 : 0.17); alb = mix(alb, vec3(0.17, 0.148, 0.130)*(0.7 + 0.5*grain), dust); gl *= 1.0 - 0.8*dust; sp *= 1.0 - 0.8*dust; }
  float ndl = dot(n, L), sh = dot(gn, L) > -0.1 ? shadow(p + gn*0.02, L) : 0.0, ao = aoc(p, gn);
  vec3 key = vec3(1.0, 0.89, 0.75)*2.7, sky = vec3(0.50, 0.57, 0.72)*0.44, lava = vec3(1.0, 0.40, 0.14)*0.22;
  float un = dot(n, UPm);
  vec3 col = alb*(key*max(ndl, 0.0)*sh + sky*(0.55 + 0.45*un)*(0.25 + 0.75*ao) + lava*(0.5 - 0.5*un)*ao);
  vec3 keyC0 = key; vec3 H = normalize(L+V); float nh = max(dot(n, H), 0.0), fr = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 3.0);
  col += key*sp*sh*(pow(nh, mix(8.0, 70.0, gl))*0.16*(0.3 + gl))*(0.4 + 0.6*ao);
  col += (sky*(0.6 + 0.4*un)*0.30 + key*0.10*max(0.0, dot(n, normalize(L*vec3(1.0) - V*0.4)))*sh)*fr*(0.3 + sp)*ao;
  col *= m == 2 ? 0.85 : m == 7 || m == 3 ? 0.62 : m == 8 ? 0.55 : 0.50; col += keyC0*sp*sh*pow(nh, 90.0)*0.35*gl; // the game's grade lifts everything: keep the chitin dark, with a tight wet highlight
  col += em*(0.7 + 0.3*max(dot(n, V), 0.0));
  // heat spilling onto the plate next to a seam
  if (uPart == 0 && m != 1 && m != 9) { float nr = smoothstep(0.16, 0.0, abs(p.x + 0.60)); col += vec3(0.55, 0.14, 0.02)*nr*0.35; }
  oC = vec4(tone(col), 1.0);
  oN = vec4((n*uM)*0.5 + 0.5, 1.0);
  float hz = dot(p, UPm); oH = vec4(vec3(clamp((hz + uHalf)/(2.0*uHalf), 0.0, 1.0)), 1.0);
  oG = vec4(pow(clamp(em*0.30, 0.0, 1.0), vec3(1.0/2.2)), 1.0);
}`;

const B = {};
function glInit() {
  if (B.gl) return B.gl; const cv = document.createElement('canvas'); const gl = B.gl = cv.getContext('webgl2', { antialias: false }); if (!gl) throw new Error('no WebGL2');
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
  const pr = B.pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, '#version 300 es\nlayout(location=0) in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }')); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  pr.u = {}; for (const n of ['uRes', 'uSpan', 'uHalf', 'uVar', 'uM', 'uPart', 'uSun', 'uCam', 'uUp']) pr.u[n] = gl.getUniformLocation(pr, n);
  B.fb = gl.createFramebuffer(); return gl;
}
/* rows of world -> model for a spine heading yaw (game angle, y south) and pitch (up positive) */
function frameM(yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const X = [cp * cy, cp * sy, sp], Z = [-sp * cy, -sp * sy, cp];
  const Y = [X[1] * Z[2] - X[2] * Z[1], X[2] * Z[0] - X[0] * Z[2], X[0] * Z[1] - X[1] * Z[0]];
  return [X[0], Y[0], Z[0], X[1], Y[1], Z[1], X[2], Y[2], Z[2]]; // column-major: uM * v = (X.v, Y.v, Z.v)
}
/* one cell at px pixels: returns four px x px canvases (colour, normal, height, glow) */
function render25(part, px, yaw, pitch, v) {
  const gl = glInit(), pr = B.pr, P = D25B.parts[part];
  gl.bindFramebuffer(gl.FRAMEBUFFER, B.fb);
  if (B.px !== px) { B.px = px; B.tex = B.tex || [0, 1, 2, 3].map(() => gl.createTexture());
    B.tex.forEach((t, i) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, px, px, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); });
    gl.drawBuffers([0, 1, 2, 3].map(i => gl.COLOR_ATTACHMENT0 + i)); B.out = [0, 1, 2, 3].map(() => mk2d(px, px)); B.buf = new Uint8Array(px * px * 4); }
  gl.viewport(0, 0, px, px); gl.useProgram(pr); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.uniform2f(pr.u.uRes, px, px); gl.uniform1f(pr.u.uSpan, P.span); gl.uniform1f(pr.u.uHalf, P.half); gl.uniform1f(pr.u.uVar, v); gl.uniformMatrix3fv(pr.u.uM, false, frameM(yaw, pitch));
  gl.uniform1i(pr.u.uPart, P.id); gl.uniform3f(pr.u.uSun, ...CAM25.SUN); gl.uniform3f(pr.u.uCam, ...CAM25.VIEW); gl.uniform3f(pr.u.uUp, ...CAM25.UP);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  for (let i = 0; i < 4; i++) { gl.readBuffer(gl.COLOR_ATTACHMENT0 + i); gl.readPixels(0, 0, px, px, gl.RGBA, gl.UNSIGNED_BYTE, B.buf);
    const im = new ImageData(px, px); for (let y = 0; y < px; y++) im.data.set(B.buf.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4); B.out[i].getContext('2d').putImageData(im, 0, 0); }
  return B.out;
}
function mk2d(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
/* full bake of one file, or a sheet (o.sheet): o.part, o.i (file index), o.pick = [[yaw deg, pitch deg], ...] at o.px */
async function fullD25(o) {
  const ss = +(o.ss || 2), only = o.only ? o.only.split(',') : null, NY = D25B.yaws;
  const layout = { v: 1, yaws: NY, parts: {} }, t0 = performance.now();
  for (const part in D25B.parts) {
    const P = D25B.parts[part], C = P.c, NP = P.pitches.length; layout.parts[part] = { c: C, span: P.span, half: P.half, pitches: P.pitches, files: P.files.map(f => f[0]) };
    if (only && !only.includes(part)) continue;
    for (const [file, v] of P.files) {
      if (o.file && o.file !== file) continue;
      const at = [C, C >> 1, C >> 1, C >> 1].map(c => mk2d(NY * c, NP * c)), gs = at.map(c => { const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; return g; });
      for (let r = 0; r < NP; r++) for (let i = 0; i < NY; i++) { const cv = render25(part, C * ss, i / NY * Math.PI * 2, P.pitches[r] * Math.PI / 180, v);
        gs.forEach((g, k) => { const c = k ? C >> 1 : C; g.drawImage(cv[k], i * c, r * c, c, c); }); if (i === NY - 1) await new Promise(r => setTimeout(r)); }
      const Q = [+(o.q || 0.84), 0.74, 0.7, 0.72];
      for (let k = 0; k < 4; k++) await window.__emit(file + ['', '-n', '-h', '-g'][k] + '.webp', at[k].toDataURL('image/webp', Q[k]));
      const cells = []; for (let r = 0; r < NP; r++) for (let i = 0; i < NY; i++) cells.push([i * C, r * C, C, C, C / 2, C / 2 + P.half * CAM25.KZ * C / P.span]);
      await window.__emit(file + '.json', { ...manifest25({ name: file, ppu: C / P.span, cols: NY, angles: NY, cell: [C, C], cells: cells.slice(0, 1), hmax: P.half * 2, r: 1, h: P.half * 2, layers: ['color', 'n', 'h', 'g'], gScale: 0.5 }), nScale: 0.5, hScale: 0.5, pitches: P.pitches, unit: 'plate radius', cellsNote: 'regular grid: column = yaw, row = pitch, same anchor in every cell' });
      console.log(file, ((performance.now() - t0) / 1000).toFixed(0) + ' s');
    }
  }
  await window.__emit('d25.layout', layout);
}
async function sheetD25(o) { // quick look: spec "part:var:yaw:pitch,..." on one sheet over an ash-grey ground
  const L = o.sheet.split(',').map(s => s.split(':')), px = +(o.px || 360), ss = +(o.ss || 1), n = Math.min(L.length, +(o.cols || 5)), out = mk2d(n * px, Math.ceil(L.length / n) * px), g = out.getContext('2d'), k = +(o.layer || 0);
  g.fillStyle = '#4a4440'; g.fillRect(0, 0, out.width, out.height); g.imageSmoothingQuality = 'high';
  L.forEach(([part, v, y, p], i) => { const cv = render25(part, px * ss, y * Math.PI / 180, p * Math.PI / 180, +v); g.drawImage(cv[k], i % n * px, Math.floor(i / n) * px, px, px); });
  await window.__emit(o.name || 'sheet.jpg', out.toDataURL('image/jpeg', 0.9));
}
window.bakeD25 = o => o.sheet ? sheetD25(o) : fullD25(o);
