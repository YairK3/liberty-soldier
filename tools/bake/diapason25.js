/* The 2.5D Diapason baker (runs in the page; loaded by tools/bake/diapason25.mjs).
   The worm boss is an original design: a hand-written signed distance field ray-marched in WebGL2 (headless Chromium on
   SwiftShader), seen from the 2.5D camera (orthographic, fixed heading, pitched 55 degrees: js/01b-view25d.js), lit by the game's
   sun (tools/bake/lib.js LIGHT, = V25.sun). Ash-world look: near-black glossy chitin plates, worn umber edges, an orange-amber
   glow in the joints between the plates, the eye pits and the throat.
   Three parts, each an atlas of 32 headings (columns) x 7 spine pitches (rows): the head (closed and open jaw, one file each),
   a body segment and the tail tip. Every cell also has a glow mask (emissive only, pre-coloured, half size) for the glow map.
   Model units: 1 = a body segment's radius. Model frame: +x forward along the spine (toward the head), +z the back (dorsal), y left. */
'use strict';
const D25 = { pitch: 55 * Math.PI / 180, sun: (() => { const l = [-0.6, -0.8, 0.9], n = Math.hypot(...l); return l.map(v => v / n); })(),
  pitches: [-80, -55, -30, 0, 30, 55, 80], yaws: 32,
  parts: { head: { c: 320, span: 5.8, id: 1 }, seg: { c: 256, span: 3.6, id: 0 }, tail: { c: 192, span: 3.4, id: 2 } } };

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uSpan; uniform mat3 uM; uniform int uPart; uniform float uJaw; uniform int uMode; uniform vec3 uSun; uniform vec3 uCam; uniform vec3 uUp; uniform vec3 uRight;
out vec4 o;
float sdEll(vec3 p, vec3 r){ float k0 = length(p/r); float k1 = length(p/(r*r)); return k0*(k0-1.0)/max(k1, 1e-5); }
float sdCap(vec3 p, vec3 a, vec3 b, float ra, float rb){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba)/dot(ba, ba), 0.0, 1.0); return length(pa - ba*h) - mix(ra, rb, h); }
float sdTorusX(vec3 p, float R, float r){ vec2 q = vec2(length(p.yz) - R, p.x); return length(q) - r; }
float smin(float a, float b, float k){ float h = max(k - abs(a-b), 0.0)/k; return min(a,b) - h*h*k*0.25; }
float smax(float a, float b, float k){ float h = max(k - abs(a-b), 0.0)/k; return max(a,b) + h*h*k*0.25; }
float hash31(vec3 p){ p = fract(p*vec3(0.1031,0.1030,0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y)*p.z); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash31(i), hash31(i+vec3(1,0,0)), f.x), mix(hash31(i+vec3(0,1,0)), hash31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash31(i+vec3(0,0,1)), hash31(i+vec3(1,0,1)), f.x), mix(hash31(i+vec3(0,1,1)), hash31(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a*vnoise(p); p = p*2.03 + 7.1; a *= 0.5; } return s; }
// materials: 0 plate chitin, 1 joint membrane (glows), 2 teeth, 3 throat (glows), 4 belly, 5 spine/claw, 6 eye (glows), 7 gum
vec2 U(vec2 a, vec2 b){ return a.x < b.x ? a : b; }
vec2 headMap(vec3 p){
  float j = uJaw;
  vec3 q = vec3(p.x, abs(p.y), p.z);
  float skull = sdEll(p - vec3(-0.15, 0.0, 0.05), vec3(1.25, 1.08, 1.02));
  skull = smin(skull, sdEll(p - vec3(-0.55, 0.0, 0.55), vec3(0.95, 0.62, 0.55)), 0.25); // brow hump
  skull = smin(skull, sdEll(q - vec3(0.25, 0.72, -0.05), vec3(0.75, 0.42, 0.6)), 0.2); // cheek bosses
  // crest plates down the back of the skull
  for (int i = 0; i < 3; i++) { float fi = float(i); skull = smin(skull, sdEll(p - vec3(-0.25 - fi*0.42, 0.0, 0.95 - fi*0.08), vec3(0.32, 0.36, 0.14)), 0.06); }
  // plate seams: grooves round the skull
  skull = smax(skull, -(abs(length(p.yz)*0.9 + p.x*0.25 - 0.92) - 0.02), 0.03);
  // the maw: a round bore into the front
  float mr = mix(0.42, 0.62, j);
  float bore = max(length(p.yz) - mr, -(p.x - 0.1));
  skull = smax(skull, -bore, 0.08);
  vec2 r = vec2(skull, 0.0);
  // collar ring where the neck plate meets the skull
  r = U(r, vec2(sdTorusX(p - vec3(-1.15, 0.0, 0.05), 0.86, 0.13), 0.0));
  // neck joint behind the skull (glows)
  r = U(r, vec2(max(length(p.yz - vec2(0.0, 0.05)) - 0.74, abs(p.x + 1.24) - 0.1), 1.0)); r = U(r, vec2(max(length(p.yz - vec2(0.0, 0.05)) - 0.7, abs(p.x + 1.37) - 0.04) - 0.02, 0.0)); // a short flat-backed band, so stacked sprites don't paint it over the next plate
  // throat: deep inside the bore (glows)
  r = U(r, vec2(sdEll(p - vec3(-0.15, 0.0, 0.0), vec3(0.35, mr*0.95, mr*0.95)), 3.0));
  // gum ring and a ring of hooked teeth round the bore, pointing in
  r = U(r, vec2(sdTorusX(p - vec3(0.62, 0.0, 0.0), mr + 0.06, 0.11), 7.0));
  for (int k = 0; k < 14; k++) { float a = float(k)/14.0*6.2832 + 0.2; vec2 cs = vec2(cos(a), sin(a));
    vec3 base = vec3(0.6, cs*(mr + 0.05)), tip = vec3(0.45 + 0.25*j, cs*(mr*0.35));
    r = U(r, vec2(sdCap(p, base, tip, 0.075, 0.008), 2.0)); }
  // a second, inner ring
  for (int k = 0; k < 10; k++) { float a = float(k)/10.0*6.2832; vec2 cs = vec2(cos(a), sin(a));
    vec3 base = vec3(0.2, cs*(mr*0.92)), tip = vec3(0.12, cs*(mr*0.3));
    r = U(r, vec2(sdCap(p, base, tip, 0.06, 0.006), 2.0)); }
  // four jaw petals hinged at the rim: closed they meet in a beak in front of the mouth, open they splay back
  for (int k = 0; k < 4; k++) { float a = float(k)*1.5708 + 0.7854; vec2 cs = vec2(cos(a), sin(a));
    vec3 hinge = vec3(0.72, cs*(mr + 0.18));
    float ang = mix(-0.42, 1.05, j); // angle off the forward axis (negative = toward the axis)
    vec3 dir = normalize(vec3(cos(ang), cs*sin(ang)));
    vec3 tip = hinge + dir*1.05;
    float pet = sdCap(p, hinge, tip, 0.36, 0.1);
    // flatten the petal across its width: blend with a thinner capsule
    pet = smax(pet, abs(dot(p - hinge, vec3(0.0, -cs.y, cs.x))) - 0.3, 0.06);
    r = U(r, vec2(pet, 5.0));
    // teeth on the inner face of each petal
    for (int t = 0; t < 3; t++) { float u = 0.3 + float(t)*0.25; vec3 b = hinge + dir*u; vec3 inw = normalize(vec3(-sin(ang)*0.0, -cs)) ;
      r = U(r, vec2(sdCap(p, b + inw*0.08, b + inw*0.32 + dir*0.06, 0.05, 0.005), 2.0)); }
  }
  // eye pits: three on each side of the brow (glow)
  for (int k = 0; k < 3; k++) { float fk = float(k); r = U(r, vec2(length(q - vec3(0.35 - fk*0.28, 0.62 - fk*0.05, 0.62 + fk*0.06)) - 0.09 + fk*0.015, 6.0)); }
  return r;
}
vec2 segMap(vec3 p){
  vec3 q = vec3(p.x, abs(p.y), p.z);
  float rad = length(p.yz);
  float barrel = sdEll(p, vec3(0.74, 1.0, 1.0));
  barrel = smin(barrel, sdEll(p - vec3(0.0, 0.0, 0.25), vec3(0.7, 0.9, 0.86)), 0.1); // a higher back
  barrel = smax(barrel, -(abs(p.x + 0.12) - 0.018), 0.025); // a seam across the plate
  barrel = smax(barrel, -(abs(p.x - 0.24) - 0.014), 0.02);
  // overlapping lip at the front edge of the plate
  vec2 r = vec2(smin(barrel, sdTorusX(p - vec3(0.5, 0.0, 0.03), 0.9, 0.11), 0.06), 0.0);
  // joint membrane behind the plate (glows), and the front of the next one
  r = U(r, vec2(max(length(p.yz - vec2(0.0, 0.03)) - 0.8, abs(p.x + 0.77) - 0.1), 1.0)); // the joint: a short glowing band behind the plate
  r = U(r, vec2(max(length(p.yz - vec2(0.0, 0.03)) - 0.76, abs(p.x + 0.9) - 0.04) - 0.02, 0.0)); // closed off by a dark rear plate
  // dorsal spines and flank hooks
  r = U(r, vec2(sdCap(q, vec3(0.12, 0.34, 0.82), vec3(-0.42, 0.52, 1.5), 0.15, 0.02), 5.0));
  r = U(r, vec2(sdCap(q, vec3(0.1, 0.92, -0.05), vec3(-0.3, 1.32, -0.25), 0.12, 0.02), 5.0));
  // ventral plates (lighter, dusty)
  r = U(r, vec2(sdEll(p - vec3(0.0, 0.0, -0.62), vec3(0.5, 0.62, 0.38)), 4.0));
  return r;
}
vec2 tailMap(vec3 p){
  // a tapering run of three small rings ending in a stinger; the front end (x = +1) meets the last body segment
  float x = p.x, rr = mix(0.06, 0.78, clamp((x + 1.35)/2.35, 0.0, 1.0));
  float body = max(length(p.yz) - rr*(1.0 - 0.06*smoothstep(0.7, 1.0, abs(fract(x*1.6 + 0.3)*2.0 - 1.0))), max(x - 0.95, -x - 1.4));
  body = smax(body, -(abs(fract(x*1.6 + 0.3) - 0.5) - 0.03), 0.04); // ring gaps
  vec2 r = vec2(body, 0.0);
  float gap = abs(fract(x*1.6 + 0.3) - 0.5);
  r = U(r, vec2(max(length(p.yz) - rr*0.9, max(x - 0.95, -x - 1.4)), gap < 0.07 && x > -1.0 ? 1.0 : 0.0));
  r = U(r, vec2(sdCap(p, vec3(0.9, 0.0, 0.03), vec3(1.25, 0.0, 0.03), 0.64, 0.68), 1.0)); // joint into the body
  r = U(r, vec2(sdCap(p, vec3(-1.3, 0.0, 0.0), vec3(-2.0, 0.0, 0.25), 0.08, 0.0), 5.0)); // stinger
  vec3 q = vec3(p.x, abs(p.y), p.z);
  r = U(r, vec2(sdCap(q, vec3(0.3, 0.2, 0.55), vec3(-0.1, 0.32, 1.0), 0.09, 0.01), 5.0));
  return r;
}
vec2 map(vec3 p){ return uPart == 1 ? headMap(p) : uPart == 0 ? segMap(p) : tailMap(p); }
vec3 nrm(vec3 p){ vec2 e = vec2(0.003, 0.0); return normalize(vec3(map(p+e.xyy).x-map(p-e.xyy).x, map(p+e.yxy).x-map(p-e.yxy).x, map(p+e.yyx).x-map(p-e.yyx).x)); }
float shadow(vec3 ro, vec3 rd){ float res = 1.0, t = 0.03; for (int i = 0; i < 48; i++){ float h = map(ro + rd*t).x; res = min(res, 7.0*h/t); t += clamp(h*0.8, 0.015, 0.15); if (res < 0.003 || t > 5.0) break; } return clamp(res, 0.0, 1.0); }
float aoc(vec3 p, vec3 n){ float oc = 0.0, s = 1.0; for (int i = 1; i <= 5; i++){ float h = 0.02 + 0.08*float(i); oc += (h - map(p + n*h).x)*s; s *= 0.75; } return clamp(1.0 - 1.4*oc, 0.0, 1.0); }
vec3 tone(vec3 c){ c = c/(1.0 + 0.22*c)*1.12; return pow(clamp(c, 0.0, 1.0), vec3(1.0/2.2)); }
void main(){
  vec2 s = (gl_FragCoord.xy/uRes - 0.5)*uSpan; // x right, y up (screen plane, model units)
  vec3 O = uRight*s.x + uUp*s.y - uCam*8.0;
  vec3 ro = uM*O, rd = uM*uCam, L = uM*uSun, V = -rd, UPm = uM*vec3(0.0, 0.0, 1.0);
  float br = uSpan*0.72; // bounding sphere
  float bb = dot(ro, rd), cc = dot(ro, ro) - br*br, disc = bb*bb - cc;
  if (disc < 0.0) { o = vec4(0.0); return; }
  float t = max(0.0, -bb - sqrt(disc)), tEnd = -bb + sqrt(disc); vec2 h = vec2(1.0); bool hit = false;
  for (int i = 0; i < 160; i++){ h = map(ro + rd*t); if (h.x < 0.001) { hit = true; break; } t += h.x*0.8; if (t > tEnd) break; }
  if (!hit) { o = vec4(0.0); return; }
  vec3 p = ro + rd*t, n = nrm(p);
  int m = int(h.y + 0.5);
  // relief: pitting and fine grain on the plates (a bump on the normal)
  float pit = fbm(p*9.0), grain = fbm(p*31.0);
  { vec2 e = vec2(0.01, 0.0); float k = m == 0 || m == 4 ? 0.9 : m == 5 ? 0.4 : 0.2;
    vec3 g = vec3(fbm((p+e.xyy)*9.0) - fbm((p-e.xyy)*9.0), fbm((p+e.yxy)*9.0) - fbm((p-e.yxy)*9.0), fbm((p+e.yyx)*9.0) - fbm((p-e.yyx)*9.0))/(2.0*e.x);
    g -= n*dot(g, n); n = normalize(n - g*0.02*k); }
  vec3 alb; float gloss, spec; vec3 em = vec3(0.0);
  float pulse = 0.65 + 0.35*fbm(p*4.0 + 3.0);
  if (m == 0) { alb = vec3(0.032, 0.026, 0.023)*(0.75 + 0.5*pit); gloss = 0.85; spec = 1.0; }
  else if (m == 1) { alb = vec3(0.16, 0.05, 0.02); gloss = 0.5; spec = 0.6; float vein = smoothstep(0.06, 0.0, abs(fbm(p*vec3(3.0, 7.0, 7.0)) - 0.5)); em = vec3(0.55, 0.13, 0.02)*(0.25 + 0.75*pulse) + vec3(2.6, 1.0, 0.22)*vein;
    float band = uPart == 1 ? smoothstep(-1.5, -1.2, p.x) : uPart == 0 ? smoothstep(-0.98, -0.72, p.x) : 1.0; // lit where it meets the plate, dark at the far cap
    em *= band; alb *= 0.4 + 0.6*band; }
  else if (m == 2) { alb = vec3(0.62, 0.52, 0.38)*(0.8 + 0.3*grain); gloss = 0.6; spec = 0.6; }
  else if (m == 3) { alb = vec3(0.3, 0.08, 0.02); gloss = 0.3; spec = 0.4; float depth = smoothstep(0.3, -0.3, p.x); em = mix(vec3(2.4, 0.7, 0.1), vec3(4.0, 2.4, 0.9), depth)*(0.7 + 0.3*pulse); }
  else if (m == 4) { alb = vec3(0.075, 0.058, 0.047)*(0.8 + 0.4*pit); gloss = 0.45; spec = 0.5; }
  else if (m == 5) { alb = vec3(0.022, 0.018, 0.016); gloss = 0.95; spec = 1.2; }
  else if (m == 6) { alb = vec3(0.3, 0.1, 0.02); gloss = 0.9; spec = 1.0; em = vec3(4.0, 1.9, 0.4); }
  else { alb = vec3(0.2, 0.05, 0.04); gloss = 0.6; spec = 0.5; em = vec3(0.5, 0.12, 0.03); }
  // worn umber edges on convex plate rims, grime in the creases
  float e1 = 0.035, cv = (map(p + n*e1).x - e1)/e1; // < 0 in creases
  float curv = 0.0; { vec3 t1 = normalize(cross(n, abs(n.x) < 0.9 ? vec3(1,0,0) : vec3(0,1,0))), t2 = cross(n, t1); float c2 = 0.03;
    curv = (map(p+t1*c2).x + map(p-t1*c2).x + map(p+t2*c2).x + map(p-t2*c2).x - 4.0*map(p).x)/c2; }
  if (m == 0 || m == 5) alb = mix(alb, vec3(0.2, 0.13, 0.08)*(0.7 + 0.6*grain), smoothstep(0.4, 1.4, curv)*0.7);
  alb *= mix(1.0, 0.45, smoothstep(-0.05, -0.6, curv));
  float ndl = dot(n, L), sh = ndl > -0.2 ? shadow(p + n*0.01, L) : 0.0, ao = aoc(p, n);
  vec3 keyC = vec3(1.0, 0.92, 0.8)*2.6, skyC = vec3(0.55, 0.6, 0.72)*0.45, lavaC = vec3(1.0, 0.42, 0.14)*0.35;
  float up = dot(n, UPm);
  vec3 col = alb*(keyC*max(ndl, 0.0)*sh + skyC*(0.5 + 0.5*up)*ao + lavaC*max(-up, 0.0)*ao);
  vec3 H = normalize(L + V); float ndh = max(dot(n, H), 0.0);
  float sp = pow(ndh, mix(10.0, 120.0, gloss))*mix(0.4, 2.2, gloss) + pow(ndh, 600.0)*4.0*gloss*smoothstep(0.4, 0.7, fbm(p*12.0));
  float fres = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 3.0);
  col += keyC*spec*sp*sh*0.5*(0.4 + 0.6*ao);
  col += (skyC*1.4*(0.5 + 0.5*up) + lavaC*1.2*max(-up, 0.0))*fres*spec*ao; // sky rim on top, lava bounce underneath
  // glow from the joints spills onto the plate edges next to them
  if (m == 0) { float near = uPart == 1 ? smoothstep(-0.7, -1.1, p.x)*smoothstep(-1.36, -1.3, p.x) : smoothstep(-0.25, -0.55, p.x)*smoothstep(-0.87, -0.8, p.x); col += vec3(0.9, 0.3, 0.05)*near*0.35*ao; }
  if (uMode == 1) { float a = clamp(max(em.r, max(em.g, em.b))*0.45, 0.0, 1.0); o = vec4(pow(clamp(em/max(max(em.r, max(em.g, em.b)), 1e-3), 0.0, 1.0), vec3(1.0/2.2)), a); return; }
  col += em*(0.75 + 0.25*dot(n, V));
  o = vec4(tone(col), 1.0);
}`;

const B = { gl: null, cv: null, pr: null };
function glInit() {
  if (B.gl) return B.gl; const cv = B.cv = document.createElement('canvas'); cv.width = cv.height = 16;
  const gl = B.gl = cv.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false, alpha: true }); if (!gl) throw new Error('no WebGL2');
  const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
  const pr = B.pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, '#version 300 es\nlayout(location=0) in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }')); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  pr.u = {}; for (const n of ['uRes', 'uSpan', 'uM', 'uPart', 'uJaw', 'uMode', 'uSun', 'uCam', 'uUp', 'uRight']) pr.u[n] = gl.getUniformLocation(pr, n);
  return gl;
}
/* the model's frame for a spine heading yaw (game angle: atan2(dy, dx), y pointing south, toward the camera) and pitch (up positive) */
function frameM(yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const X = [cp * cy, cp * sy, sp], Z = [-sp * cy, -sp * sy, cp];
  // game frame (x east, y south, z up) is left-handed, so Y = X x Z keeps the model's left/right mirror-free on screen
  const Y = [X[1] * Z[2] - X[2] * Z[1], X[2] * Z[0] - X[0] * Z[2], X[0] * Z[1] - X[1] * Z[0]];
  return [X[0], Y[0], Z[0], X[1], Y[1], Z[1], X[2], Y[2], Z[2]]; // column-major: uM * v = (X.v, Y.v, Z.v)
}
function render(part, px, yaw, pitch, jaw, mode) {
  const gl = glInit(), cv = B.cv, pr = B.pr, P = D25.parts[part];
  if (cv.width !== px) { cv.width = cv.height = px; }
  gl.viewport(0, 0, px, px); gl.useProgram(pr); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const p = D25.pitch;
  gl.uniform2f(pr.u.uRes, px, px); gl.uniform1f(pr.u.uSpan, P.span); gl.uniformMatrix3fv(pr.u.uM, false, frameM(yaw, pitch));
  gl.uniform1i(pr.u.uPart, P.id); gl.uniform1f(pr.u.uJaw, jaw); gl.uniform1i(pr.u.uMode, mode);
  gl.uniform3f(pr.u.uSun, D25.sun[0], D25.sun[1], D25.sun[2]);
  gl.uniform3f(pr.u.uCam, 0, -Math.cos(p), -Math.sin(p)); // looking north and down
  gl.uniform3f(pr.u.uUp, 0, -Math.sin(p), Math.cos(p)); // screen up: farther north, or higher
  gl.uniform3f(pr.u.uRight, 1, 0, 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.finish(); return cv;
}
function mk2d(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
async function bakeD25(o) {
  const ss = +(o.ss || 2), only = o.only ? o.only.split(',') : null, NY = +(o.yaws || D25.yaws), PI = D25.pitches;
  const q = +(o.q || 0.82), qg = +(o.qg || 0.8);
  const jobs = [];
  for (const part of ['head', 'seg', 'tail']) {
    if (only && !only.includes(part)) continue;
    for (const jaw of part === 'head' ? [0, 1] : [0]) jobs.push({ part, jaw, file: 'd25-' + part + (part === 'head' ? '-' + jaw : '') });
  }
  for (const J of jobs) {
    const P = D25.parts[J.part], C = P.c, G = C >> 1, at = mk2d(NY * C, PI.length * C), gt = mk2d(NY * G, PI.length * G);
    const g = at.getContext('2d'), gg = gt.getContext('2d'); g.imageSmoothingQuality = 'high'; gg.imageSmoothingQuality = 'high';
    for (let r = 0; r < PI.length; r++) for (let i = 0; i < NY; i++) {
      const yaw = i / NY * Math.PI * 2, pit = PI[r] * Math.PI / 180;
      let cv = render(J.part, C * ss, yaw, pit, J.jaw, 0); g.drawImage(cv, i * C, r * C, C, C);
      cv = render(J.part, C, yaw, pit, J.jaw, 1); gg.drawImage(cv, i * G, r * G, G, G);
    }
    await window.__emit(J.file + '.webp', at.toDataURL('image/webp', q));
    await window.__emit(J.file + 'g.webp', gt.toDataURL('image/webp', qg));
    if (o.preview) await window.__emit('prev-' + J.file + '.png', at.toDataURL('image/png'));
  }
  const layout = { v: 1, pitch: 55, yaws: NY, pitches: PI, parts: {} };
  for (const k in D25.parts) layout.parts[k] = { c: D25.parts[k].c, span: D25.parts[k].span };
  await window.__emit('d25.json', layout);
}
window.bakeD25 = bakeD25;
window.renderD25 = render;
