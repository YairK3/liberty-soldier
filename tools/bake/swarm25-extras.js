/* 2.5D Swarm extras (after swarm.js and swarm-models.js; hook window.bakeSwarm25x, called by bakeSwarm25): what the generic
   body bake can't do. Same camera and light as the bodies (docs/aaa/swarm25.md, "Air, ground and bile").
   flyer25    the whole Descant: SDF body (fly / dive / screech pose) + four membrane wings as lit, translucent meshes with motion
              blur, per yaw x frame; the same frames as ground shadows (sharp and soft); a corpse with crumpled wings
   burrower25 the Undertone's travelling mound with its furrow, the swell, its glow, the breach frames, and loose clods
   bile25     puddles and splats lying on the ground plane, wobbling globs
   shield25   the shield skitter's plate, all yaws, cut where the skitter's body is nearer the camera, + its ground shadow
   Everything is deterministic. Cells are square; the anchor is (0.5, ay) of the cell. */
'use strict';
const D2R = Math.PI / 180;
function rng25(s) { return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function cells25(n, cols, c, fn) { const at = mk2d(cols * c, Math.ceil(n / cols) * c), g = at.getContext('2d'); g.imageSmoothingQuality = 'high';
  for (let i = 0; i < n; i++) { g.save(); g.translate((i % cols) * c, Math.floor(i / cols) * c); g.beginPath(); g.rect(0, 0, c, c); g.clip(); fn(g, i); g.restore(); } return at; }
function blurred25(im, px) { const c = mk2d(im.width, im.height), g = c.getContext('2d'); g.filter = `blur(${px}px)`; g.drawImage(im, 0, 0); return c; }
function program25(key, vs, fs, uni) { let pr = SW.prog.get(key); if (pr) return pr; const gl = glInit(), mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(sh), ln = +(/ERROR: \d+:(\d+)/.exec(log) || [])[1]; throw new Error(key + ': ' + log + (ln ? '\n>> ' + s.split('\n')[ln - 1] : '')); } return sh; };
  pr = gl.createProgram(); gl.attachShader(pr, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(key + ' link: ' + gl.getProgramInfoLog(pr));
  pr.u = {}; for (const n of uni) pr.u[n] = gl.getUniformLocation(pr, n); SW.prog.set(key, pr); return pr; }
const LS25 = (() => { const v = [-0.5, 0.3, 0.81], l = Math.hypot(...v); return v.map(x => x / l); })();

/* ================= flyer ================= */
mat('hump', { col: '#33261f', gloss: 0.66, spec: 1.0, bump: 0.6, iri: 0.3, pit: 0.5, mott: 0.5, wet: 0.6 });
const FL25 = { z0: 1.5, zc: 0.42, yaws: 24, flap: 6 }; // z0 = height the model's centre is baked at
const FLPOSE = { fly: { pitch: -10, th0: 6, dth: 12 }, dive: { pitch: 36, th0: -8, dth: 1.5 }, scr: { pitch: -34, th0: 30, dth: 17 } };
function flyer25Model(pose, dead) {
  const S = FLPOSE[pose] || FLPOSE.fly, M = mk('flyer25', { dead }, SWARM.flyer), eye = dead ? 'tip' : 'eye', dv = pose === 'dive', sc = pose === 'scr';
  const body = () => {
    M.part('r', () => { let x = -0.16, z = 0.42, th = dead ? 0 : S.th0; // banded abdomen, curling under toward the sting
      for (let i = 0; i < 7; i++) { const u = i / 6, w = lerp(0.23, 0.11, u) + (i === 1 || i === 2 ? 0.07 : 0);
        M.ell([x, 0, z], [0.17, w, w], { m: i % 2 ? 'chitinD' : 'shell', rot: [0, -th + 9, 0], k: i ? 0.008 : 0, grad: 0.35, tint: i % 2 ? 1 : 0.8 });
        if (i > 0 && i < 6) M.cone([x, 0, z + w * 0.8], [x - 0.13 * Math.cos(th * D2R), 0, z + w + 0.11], 0.05, 0.008, { m: 'bone', k: 0.03 }); // dorsal thorns
        x -= 0.23 * Math.cos(th * D2R); z -= 0.23 * Math.sin(th * D2R); th += dead ? 0 : S.dth; }
      const c = Math.cos(th * D2R), s = Math.sin(th * D2R); M.chain([[x + 0.1 * c, 0, z + 0.1 * s], [x - 0.14 * c, 0, z - 0.14 * s], [x - 0.42 * Math.cos((th + 14) * D2R), 0, z - 0.42 * Math.sin((th + 14) * D2R)]], [0.1, 0.06, 0.008], { m: 'bone', k: 0.04 }); });
    M.part('f', () => {
      M.ell([0.24, 0, 0.44], [0.46, 0.38, 0.33], { m: 'hump', disp: '0.007*sin(P.x*34.0)' });                            // flight-muscle hump
      M.ell([0.3, 0, 0.7], [0.32, 0.08, 0.1], { m: 'shell', tint: 0.75, k: 0.05, rot: [0, 6, 0] });                                    // keel
      M.ell([0.18, 0.25, 0.62], [0.22, 0.11, 0.09], { m: 'shell', tint: 0.75, sym: true, k: 0.03, rot: [18, 0, -14] });               // wing roots
      M.ell([0.24, 0, 0.18], [0.34, 0.24, 0.12], { m: 'under', k: 0.05 });
      const hz = dv ? 0.46 : 0.36;
      M.ell([0.8, 0, hz], [0.24, 0.36, 0.2], { m: 'chitin', k: 0.03, rot: [0, 14, 0] });                                  // wide wedge head
      M.ell([0.72, 0, hz + 0.16], [0.24, 0.2, 0.08], { m: 'shell', tint: 0.8, k: 0.03, rot: [0, 16, 0], grad: 0.4 });               // brow plate
      M.ell([0.84, 0.27, hz + 0.04], [0.14, 0.12, 0.12], { m: 'tip', sym: true, k: 0.02 });
      M.ell([0.93, 0.3, hz + 0.09], [0.05, 0.05, 0.045], { m: eye, sym: true, k: 0.01 });
      const op = sc ? 0.16 : 0; if (sc) M.ell([1.0, 0, hz - 0.08], [0.06, 0.1, 0.07], { m: 'maw', k: 0.02 });
      M.chain([[0.92, 0.12, hz - 0.08], [1.14, 0.2 + op, hz - 0.14], [1.3, 0.06 + op, hz - 0.18]], [0.065, 0.05, 0.008], { m: 'bone', sym: true, k: 0.03 }); // mandibles
      M.cone([0.86, 0.1, hz + 0.14], [1.2, 0.42, hz + 0.44], 0.026, 0.008, { m: 'chitinD', sym: true, k: 0.02 });       // antennae
      // raptorial talons: thrown forward in a dive, folded under the chin otherwise
      const T = dv ? [[0.55, 0.26, 0.24], [0.98, 0.5, 0.14], [1.52, 0.34, 0.2], [1.74, 0.16, 0.12]] : sc ? [[0.55, 0.26, 0.24], [0.9, 0.62, 0.3], [1.3, 0.66, 0.5], [1.46, 0.5, 0.34]] : [[0.55, 0.26, 0.24], [0.8, 0.46, -0.06], [1.12, 0.36, -0.14], [1.22, 0.2, -0.3]];
      M.chain(T.slice(0, 2), [0.085, 0.075], { m: 'chitinD', sym: true, k: 0.03 }); M.chain(T.slice(1), [0.085, 0.06, 0.008], { m: 'bone', sym: true, k: 0.025 });
      if (!dead) for (let i = 0; i < 2; i++) { const hx = 0.22 - i * 0.24, b = dv ? 0.5 : 0.18, dn = dv ? 0.14 : 0.36; // trailing legs
        M.cone([hx, 0.2, 0.2], [hx - b * 0.5, 0.42, 0.2 - dn * 0.3], 0.06, 0.045, { m: 'chitinD', sym: true, k: 0.03 });
        M.cone([hx - b * 0.5, 0.42, 0.2 - dn * 0.3], [hx - b - 0.24, 0.34, 0.12 - dn], 0.045, 0.01, { m: 'boneD', sym: true, k: 0.02 }); } });
    if (dead) deadLegs(M, SWARM.flyer);
  };
  if (dead) body(); else M.frame([0, 0, FL25.zc], [0, S.pitch, 0], body, [0, 0, FL25.z0 - FL25.zc]);
  return M;
}
/* wing geometry: a point of a wing in the model frame. o: { side, hind, phi (stroke angle, deg), sweep (deg), pose pitch, lift, flat } */
function wing25(o, u, v) {
  const L = o.hind ? 1.72 : 2.35, uu = 0.05 + 0.95 * u, le = -0.1 * Math.sin(Math.PI * Math.min(1, uu * 1.05)) + 0.2 * Math.pow(uu, 2.6);
  const ch = (o.hind ? 0.5 : 0.4) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(uu, 0.72))), 0.62) * (0.45 + 0.55 * Math.min(1, uu * 2.2)) + 0.012;
  const s = uu * L, c = (le + ch * v) * L, sw = o.sweep * D2R, px = -Math.sin(sw) * s - Math.cos(sw) * c, py = Math.cos(sw) * s - Math.sin(sw) * c;
  const ph = o.phi * (0.78 + 0.3 * u) * D2R, cam = 0.05 * Math.sin(Math.PI * v) * Math.sin(Math.PI * u) * L - 0.07 * v * u * L * Math.sign(o.phi || 1) * Math.min(1, Math.abs(o.phi) / 30);
  let p = [(o.hind ? 0.04 : 0.32) + px, o.side * (0.2 + py * Math.cos(ph) - cam * Math.sin(ph)), 0.62 + (o.hind ? -0.05 : 0) + py * Math.sin(ph) + cam * Math.cos(ph)];
  if (o.flat) { p[2] = Math.max(0.035 + 0.05 * v * (1 - v) + (o.hind ? 0 : 0.02), p[2]); return p; }
  if (o.low) { p[2] -= o.low; return p; } // a dead body in the air: spread wings on the dropped back
  const R = rotM(0, o.pitch, 0), d = mulMV(R, [p[0], p[1], p[2] - FL25.zc]); return [d[0], d[1], d[2] + FL25.z0];
}
const NU = 36, NV = 12;
function wingMesh25(o) { // position, normal, uv per vertex; triangle list
  const V = [], e = 1e-3, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const vert = (u, v) => { const p = wing25(o, u, v), a = sub(wing25(o, u + e, v), wing25(o, Math.max(0, u - e), v)), b = sub(wing25(o, u, v + e), wing25(o, u, v - e));
    let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const l = Math.hypot(...n) || 1; n = n.map(x => x / l); return [...p, ...n, u, v]; };
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = vert(Math.min(0.998, i / NU), j / NV), b = vert(Math.min(0.998, (i + 1) / NU), j / NV), c = vert(Math.min(0.998, i / NU), (j + 1) / NV), d = vert(Math.min(0.998, (i + 1) / NU), (j + 1) / NV); V.push(...a, ...b, ...c, ...c, ...b, ...d); }
  return new Float32Array(V);
}
const WING_VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aU; out vec3 vP, vN; out vec2 vU;
uniform float uYaw, uPitch, uSpan, uZC; uniform vec3 uSun; uniform highp int uShadow; uniform highp mat3 uTum; uniform highp float uTumZ; uniform highp int uTumOn;
void main(){ vP = aP; vN = aN; vU = aU; float c = cos(uYaw), s = sin(uYaw); vec3 P = uTumOn == 1 ? uTum*(aP - vec3(0.0, 0.0, uTumZ)) + vec3(0.0, 0.0, uTumZ) : aP, w = vec3(c*P.x - s*P.y, s*P.x + c*P.y, P.z);
  if (uShadow == 1) { w -= uSun*(w.z/uSun.z); }
  float zc = uShadow == 1 ? 0.0 : uZC; vec2 q = vec2(w.x, w.y*sin(uPitch) - (w.z - zc)*cos(uPitch))/(uSpan*0.5); gl_Position = vec4(q.x, -q.y, 0.0, 1.0); }`;
const WING_MAIN = `
in vec3 vP, vN; in vec2 vU; uniform highp int uShadow; uniform float uHind;
vec2 vor(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec2 g = vec2(x, y); float d = length(g + hash33(vec3(i + g, 3.0 + uHind)).xy*0.85 - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return vec2(a, b - a); }
void main(){
  float u = vU.x, v = vU.y, L = mix(2.35, 1.72, uHind), ch = mix(0.38, 0.48, uHind)*L*pow(max(0.02, sin(3.1416*pow(0.05 + 0.95*u, 0.72))), 0.62);
  // struts fan out of the leading spar and end in points of the scalloped trailing edge
  float strut = 9.0, sc = 0.0; float E[5] = float[5](0.2, 0.42, 0.62, 0.8, 0.94); float pe = 0.0;
  for (int k = 0; k < 5; k++){ float e1 = E[k], e0 = e1*0.45 - 0.05, x = clamp((u - e0)/(e1 - e0), 0.0, 1.15), vk = pow(x, 1.5), sl = 1.5*sqrt(x + 0.02)/(e1 - e0)/L; strut = min(strut, u < e0 ? 9.0 : abs(v - vk)*ch/sqrt(1.0 + sl*sl*ch*ch));
    if (u > pe && u <= e1) sc = sin(3.1416*(u - pe)/(e1 - pe)); pe = e1; }
  float tat = fbm(vec3(u*13.0, v*2.0, 4.0 + uHind)); float edge = 1.0 - 0.17*sc*smoothstep(0.02, 0.2, u) - 0.12*smoothstep(0.5, 0.75, tat);
  if (v > edge) discard;
  float hole = smoothstep(0.71, 0.73, fbm(vec3(u*9.0 + 3.0, v*4.0, 8.0 + uHind*3.0))); if (hole > 0.5 && v > 0.45) discard;   // battle-worn nicks
  vec2 c2 = vor(vec2(u*L*4.6, v*ch*4.6)); float cell = smoothstep(0.075, 0.02, c2.y);
  float spar = smoothstep(0.075, 0.045, v*ch)*smoothstep(1.02, 0.9, u), w = 0.026*(1.0 - 0.5*u);
  float vein = max(smoothstep(w*1.25, w*0.55, strut), cell*0.62), rim = smoothstep(0.03, 0.0, (edge - v)*ch); vein = max(vein, rim*0.6);
  float solid = max(spar, vein); 
  if (uShadow == 1) { o = vec4(0.0, 0.0, 0.0, mix(0.34, 0.6, solid)); return; }
  vec3 Pw = vP; if (uTumOn == 1) Pw = uTum*(vP - vec3(0.0, 0.0, uTumZ)) + vec3(0.0, 0.0, uTumZ);
  float cy = cos(uYaw), sy = sin(uYaw), cp = cos(uPitch), sp = sin(uPitch); vec3 vw = vec3(0.0, cp, sp), V = vec3(cy*vw.x + sy*vw.y, -sy*vw.x + cy*vw.y, vw.z);
  vec3 Ls = normalize(vec3(-0.5, 0.3, 0.81)), Lt = vec3(cy*Ls.x + sy*Ls.y, -sy*Ls.x + cy*Ls.y, Ls.z); if (uTumOn == 1) { V = transpose(uTum)*V; Lt = transpose(uTum)*Lt; }
  { float t = 0.05, d; for (int i = 0; i < 40; i++){ d = mapVis(vP + V*t); if (d < 0.004) discard; t += max(d, 0.01); if (t > 3.0) break; } }        // the body is nearer the camera
  vec3 N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
  N = normalize(N + (fbm(vP*9.0) - 0.5)*0.35*vec3(1.0, 0.6, 0.0) + (1.0 - solid)*0.15*vec3(sin(c2.x*6.0), cos(c2.x*5.0), 0.0));
  if (uMode == 3) { vec3 w = uTumOn == 1 ? uTum*N : N; w = vec3(cy*w.x - sy*w.y, sy*w.x + cy*w.y, w.z); o = vec4(w.x*0.5 + 0.5, (-w.y*sp + w.z*cp)*0.5 + 0.5, clamp((Pw.z + uHB)*uTone.x/512.0, 0.0, 1.0), 1.0); return; } // shape for the light pass
  float nl = dot(N, Lt), sh = shadow(vP + Lt*0.05, Lt, 8.0), front = max(nl, 0.0), back = max(-nl, 0.0);
  vec3 memb = vec3(0.235, 0.12, 0.055)*(0.75 + 0.5*fbm(vP*5.0))*mix(1.15, 0.45, smoothstep(0.75, 0.0, u))*mix(0.75, 1.1, v), hard = vec3(0.055, 0.032, 0.022);
  vec3 key = vec3(1.0, 0.93, 0.82)*2.5, sky = vec3(0.7, 0.78, 0.92)*0.42;
  vec3 cM = memb*(key*front*sh*0.8 + sky) + vec3(0.62, 0.27, 0.07)*key*0.36*(0.10 + 0.95*back + 0.2*front)*(0.35 + 0.65*sh)*mix(1.25, 0.4, smoothstep(0.7, 0.0, u));       // sun glowing through the skin
  vec3 H = normalize(Lt + V); float ndh = max(dot(N, H), 0.0), fr = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  vec3 film = 0.5 + 0.5*cos(6.2832*(dot(N, V)*1.6 + u*1.1 + vec3(0.0, 0.33, 0.6))); cM += (pow(ndh, 26.0)*0.55*sh + fr*0.25)*mix(vec3(1.0), film, 0.45);
  vec3 cV = mix(hard, vec3(0.42, 0.33, 0.21), spar*0.55*smoothstep(0.0, 0.05, v*ch))*(key*front*sh + key*back*0.12 + sky) + pow(ndh, 18.0)*0.3*sh;
  vec3 col = mix(cM, cV, solid); float a = mix(mix(0.5, 0.82, clamp(smoothstep(0.45, 0.0, u) + fr*0.6, 0.0, 1.0)), 0.97, solid);
  if (uTone.x > 0.0) { float l = dot(col, vec3(0.3, 0.5, 0.2)); col = mix(col, vec3(l)*vec3(1.0, 0.92, 0.82), 0.7)*0.6; a = min(1.0, a + 0.12); }
  o = vec4(tone(col), a); }`;
const WING_U = ['uYaw', 'uPitch', 'uSpan', 'uZC', 'uSun', 'uShadow', 'uHind', 'uTone', 'uTum', 'uTumZ', 'uTumOn', 'uMode', 'uHB'];
function wingProg25(key, M, opts) { const src = genShader(M, 'all', opts).src, cut = src.indexOf('void main(){'); return program25(key, WING_VS, src.slice(0, cut) + WING_MAIN, WING_U); }
let WBUF = null;
function drawWing25(pr, px, mesh, o) { // one wing alone in the GL canvas
  const gl = glInit(), cv = SW.cv, old = gl.getParameter(gl.ARRAY_BUFFER_BINDING); if (cv.width !== px || cv.height !== px) cv.width = cv.height = px;
  gl.viewport(0, 0, px, px); gl.useProgram(pr); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  WBUF = WBUF || gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, WBUF); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW);
  [[0, 3, 0], [1, 3, 12], [2, 2, 24]].forEach(([l, n, of]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 32, of); });
  gl.uniform1f(pr.u.uYaw, o.yaw); gl.uniform1f(pr.u.uPitch, o.pitch); gl.uniform1f(pr.u.uSpan, o.span); gl.uniform1f(pr.u.uZC, o.zc); gl.uniform3f(pr.u.uSun, ...LS25); gl.uniform1i(pr.u.uShadow, o.shadow ? 1 : 0); gl.uniform1f(pr.u.uHind, o.hind); gl.uniform3f(pr.u.uTone, o.mode === 3 ? SWARM.flyer.r : o.dead ? 1 : 0, 1, 0); gl.uniform1i(pr.u.uMode, o.mode || 0); gl.uniform1f(pr.u.uHB, o.hb || 0);
  gl.uniform1i(pr.u.uTumOn, o.tum ? 1 : 0); if (o.tum) { gl.uniformMatrix3fv(pr.u.uTum, false, o.tum); gl.uniform1f(pr.u.uTumZ, o.tumZ || 0); }
  gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 8); gl.finish(); gl.disableVertexAttribArray(1); gl.disableVertexAttribArray(2); gl.bindBuffer(gl.ARRAY_BUFFER, old); return cv;
}
/* the four wings of a pose at one instant, far to near, onto a 2D context of px x px */
function wings25(g, pr, px, W, o) {
  const cp = Math.cos(o.pitch), sp = Math.sin(o.pitch), c = Math.cos(o.yaw), s = Math.sin(o.yaw);
  const L = W.map(w => { const p = o.tum ? tumPt25(o, wing25(w, 0.5, 0.5)) : wing25(w, 0.5, 0.5); return { w, d: (s * p[0] + c * p[1]) * cp + p[2] * sp }; }).sort((a, b) => a.d - b.d); // nearness to the camera
  for (const { w } of L) g.drawImage(drawWing25(pr, px, w.mesh || (w.mesh = wingMesh25(w)), Object.assign({}, o, { hind: w.hind })), 0, 0);
}
function wingSet25(pose, k, sub) { // k = flap frame, sub = -1..1 inside its exposure
  const out = [], P = FLPOSE[pose].pitch;
  for (const side of [-1, 1]) for (const hind of [0, 1]) { let phi, sweep;
    if (pose === 'fly') { const c = Math.cos(Math.PI * (k + 0.5 + sub * 0.34) / FL25.flap); phi = hind ? 9 + 36 * c : 16 + 46 * c; sweep = hind ? 34 : 4 - 5 * c; }
    else if (pose === 'dive') { phi = (hind ? 10 : 24) + sub * 1.5; sweep = hind ? 76 : 60; }
    else { phi = (hind ? 22 : 44) + sub * 5; sweep = hind ? 26 : -10; }
    out.push({ side, hind, phi, sweep, pitch: P }); }
  return out;
}
async function flyer25(o, layout, X) {
  const p = X.p, R = SWARM.flyer.r, N = +(o.angles ? Math.min(FL25.yaws, o.angles) : FL25.yaws), F = FL25.flap + 2, span = 5.4, c = Math.ceil(span * R * 4 * X.pk / 8) * 8, cs = Math.ceil(7.6 * R * 1.25 * X.pk / 8) * 8, ss = X.ss, px = c * ss, SUB = ss > 1 ? 9 : 3;
  const lay = { n: N, cols: N, flap: FL25.flap, c, w: span, ay: 0.5, z0: FL25.z0, s: { c: cs, w: 7.6, ay: 0.5 } }, base = { pitch: p, span, zc: FL25.z0, t0: 6 };
  if (X.lw('b') || X.lw('s')) {
    const poses = {}; for (const k of ['fly', 'dive', 'scr']) { const M = flyer25Model(k); poses[k] = { b: program('fl25' + k, genShader(M, 'all').src), w: wingProg25('fl25w' + k, M) }; }
    const sets = []; for (let f = 0; f < F; f++) { const pose = f < FL25.flap ? 'fly' : f === FL25.flap ? 'dive' : 'scr', A = []; for (let i = 0; i < SUB; i++) A.push(wingSet25(pose, f, SUB > 1 ? i / (SUB - 1) * 2 - 1 : 0)); sets.push({ pose, A }); }
    const acc = mk2d(px, px), ag = acc.getContext('2d'), one = mk2d(px, px), og = one.getContext('2d'), body = {};
    const expose = (pr, set, opt, P) => { ag.globalCompositeOperation = 'copy'; ag.globalAlpha = 1; ag.fillStyle = 'rgba(0,0,0,0)'; ag.fillRect(0, 0, px, px); ag.globalCompositeOperation = 'lighter'; ag.globalAlpha = 1 / set.A.length;
      for (const W of set.A) { og.clearRect(0, 0, px, px); wings25(og, pr, P, W, opt); ag.drawImage(one, 0, 0); } };
    if (X.lw('b')) { const at = cells25(N * F, N, c, (g, i) => { const y = i % N, f = Math.floor(i / N), S = sets[f], yaw = y / N * Math.PI * 2, bk = S.pose + y;
        if (!body[bk]) { body[bk] = mk2d(px, px); body[bk].getContext('2d').drawImage(renderView(poses[S.pose].b, px, Object.assign({ yaw }, base)), 0, 0); }
        g.drawImage(body[bk], 0, 0, c, c); expose(poses[S.pose].w, S, Object.assign({ yaw }, base), px); g.drawImage(acc, 0, 0, c, c); });
      await __emit('sw25-flyer25.webp', at.toDataURL('image/webp', X.q)); X.at.flyer = at; }
    if (X.lw('s')) { const p2 = cs * 2, sb = Object.assign({}, base, { span: 7.6, zc: 0 }); // rows 0..F-1 sharp, then the same rows soft (a high flyer). Baked about the shadow of the model's centre
      const off = [-LS25[0] / LS25[2] * FL25.z0, -LS25[1] / LS25[2] * FL25.z0 * Math.sin(p)], big = 7.6 + 2 * Math.max(...off), pb = Math.round(p2 * big / 7.6 / 2) * 2, sh = {};
      const at = cells25(N * F, N, cs, (g, i) => { const y = i % N, f = Math.floor(i / N), S = sets[f], yaw = y / N * Math.PI * 2, bk = S.pose + y, t = mk2d(pb, pb), tg = t.getContext('2d');
        if (!sh[bk]) { sh[bk] = mk2d(pb, pb); sh[bk].getContext('2d').drawImage(renderView(poses[S.pose].b, pb, Object.assign({}, sb, { yaw, mode: 2, span: big })), 0, 0); }
        tg.globalAlpha = 1 / S.A.length; tg.globalCompositeOperation = 'lighter';
        for (const W of S.A) { const u = mk2d(pb, pb); wings25(u.getContext('2d'), poses[S.pose].w, pb, W, Object.assign({}, sb, { yaw, span: big, shadow: 1 })); tg.drawImage(u, 0, 0); }
        tg.globalAlpha = 1; tg.globalCompositeOperation = 'source-over'; tg.drawImage(sh[bk], 0, 0);
        const k = cs / 7.6; g.filter = 'blur(0.7px)'; g.drawImage(t, cs / 2 - (big / 2 + off[0]) * k, cs / 2 - (big / 2 + off[1]) * k, big * k, big * k); g.filter = 'none'; });
      const two = mk2d(at.width, at.height * 2), tg = two.getContext('2d'); tg.drawImage(at, 0, 0); const soft = blurred25(at, cs * 0.026); tg.drawImage(soft, 0, at.height); lay.s.soft = F;
      await __emit('sw25-flyer25-s.webp', two.toDataURL('image/webp', 0.86)); X.at.flyerS = two; }
    dropPrograms(); }
  if (X.lw('d')) { const D = flyer25Model('fly', true), pb = program('fl25dead', genShader(D, 'all').src), pw = wingProg25('fl25wdead', D), fr = { pitch: p, span: 5.2, zc: 0.3, t0: 5 }, cd = Math.ceil(5.2 * R * 3.6 * X.pk / 8) * 8, P = cd * ss;
    const W = [[-1, 0, -13, 30], [-1, 1, -10, 62], [1, 0, 26, 66], [1, 1, -12, 40]].map(([side, hind, phi, sweep]) => ({ side, hind, phi, sweep, flat: 1 }));
    const at = cells25(16, 4, cd, (g, i) => { const yaw = i / 16 * Math.PI * 2, t = mk2d(P, P), tg = t.getContext('2d'); tg.drawImage(renderView(pb, P, Object.assign({ yaw, mode: 2 }, fr)), 0, 0); 
      g.save(); g.filter = `blur(${Math.max(0.6, cd * 0.01)}px)`; g.drawImage(t, 0, 0, cd, cd); tg.clearRect(0, 0, P, P); wings25(tg, pw, P, W, Object.assign({ yaw }, fr, { shadow: 1, zc: 0.3 })); g.globalAlpha = 0.5; g.drawImage(t, 0, -0.3 * Math.cos(p) / 5.2 * cd * -1, cd, cd); g.restore();
      g.drawImage(renderView(pb, P, Object.assign({ yaw, tone: [0.75, 0.62, 0.2] }, fr)), 0, 0, cd, cd); tg.clearRect(0, 0, P, P); wings25(tg, pw, P, W, Object.assign({ yaw, dead: 1 }, fr)); g.drawImage(t, 0, 0, cd, cd); });
    await __emit('sw25-flyer-d.webp', at.toDataURL('image/webp', 0.88)); X.at.flyerD = at; dropPrograms();
    layout.types.flyer = Object.assign({}, layout.types.flyer, { d: { c: cd, w: 5.2, ay: +(0.5 + 0.3 * Math.cos(p) / 5.2).toFixed(4) }, r0: R, rig: SWARM.flyer.rig, zmax: 0.8 }); } // the generic corpse code draws it
  const R3 = [R, 1, 0], WD = [[-1, 0, -13, 30], [-1, 1, -10, 62], [1, 0, 26, 66], [1, 1, -12, 40]].map(([side, hind, phi, sweep]) => ({ side, hind, phi, sweep })); // a corpse's four wings
  const shapeCell = (g, pb, pw, W, q, cs) => { const P = cs * ss, t = mk2d(P, P), tg = t.getContext('2d'), Q = Object.assign({ mode: 3 }, q); tg.drawImage(renderView(pb, P, Object.assign({ tone: R3 }, Q)), 0, 0); wings25(tg, pw, P, W, Q); g.drawImage(t, 0, 0, cs, cs); };
  if (X.lw('nh')) { const c2 = Math.ceil(c / 2 / 8) * 8, poses = {}; for (const k of ['fly', 'dive', 'scr']) { const M = flyer25Model(k); poses[k] = { b: program('fl25' + k, genShader(M, 'all').src), w: wingProg25('fl25w' + k, M) }; } // shape: wings at the middle of their exposure; heights from z0 radii below the centre
    const at = cells25(N * F, N, c2, (g, i) => { const f = i / N | 0, k = f < FL25.flap ? 'fly' : f === FL25.flap ? 'dive' : 'scr'; shapeCell(g, poses[k].b, poses[k].w, wingSet25(k, f, 0), Object.assign({}, base, { yaw: (i % N) / N * Math.PI * 2 }), c2); });
    lay.nh = { c: c2, w: span, ay: 0.5 }; await __emit('sw25-flyer25-nh.webp', at.toDataURL('image/webp', 1)); dropPrograms(); }
  if (X.lw('dn')) { const D = flyer25Model('fly', true), pb = program('fl25dead', genShader(D, 'all').src), pw = wingProg25('fl25wdead', D), cd = Math.ceil(5.2 * R * 3.6 * X.pk / 2 / 8) * 8, W = WD.map(w => Object.assign({ flat: 1 }, w));
    const at = cells25(16, 4, cd, (g, i) => shapeCell(g, pb, pw, W, { pitch: p, span: 5.2, zc: 0.3, t0: 5, yaw: i / 16 * Math.PI * 2 }, cd));
    layout.types.flyer = Object.assign({}, layout.types.flyer, { dn: { c: cd, w: 5.2, ay: +(0.5 + 0.3 * Math.cos(p) / 5.2).toFixed(4) } }); await __emit('sw25-flyer-dn.webp', at.toDataURL('image/webp', 1)); dropPrograms(); }
  for (const l of ['t', 'tn']) if (X.lw(l)) { const D = flyer25Model('fly', true), AIR = { ground: 50 }, pb = program('fl25air', genShader(D, 'all', AIR).src), pw = wingProg25('fl25wair', D, AIR), nh = l === 'tn', hb = 2.6;
    const W = WD.map(w => Object.assign({ low: 0.26 }, w)), A = { span: 5.6, zc: 0.3, t0: 5 }, ct = Math.ceil(A.span * R * 3 * X.pk / (nh ? 2 : 1) / 8) * 8, P = ct * ss;
    const at = cells25(TUM25.yaws * TUM25.n, TUM25.yaws, ct, (g, i) => { const q = Object.assign({ pitch: p, yaw: (i % TUM25.yaws) / TUM25.yaws * Math.PI * 2, tum: tumMat25((i / TUM25.yaws | 0) / TUM25.n * Math.PI * 2), tumZ: 0.3 }, A);
      if (nh) { q.hb = hb; shapeCell(g, pb, pw, W, q, ct); return; }
      const t = mk2d(P, P), tg = t.getContext('2d'); g.drawImage(renderView(pb, P, Object.assign({ tone: [0.75, 0.62, 0.2] }, q)), 0, 0, ct, ct); wings25(tg, pw, P, W, Object.assign({ dead: 1 }, q)); g.drawImage(t, 0, 0, ct, ct); });
    const L = { c: ct, w: A.span, ay: +(0.5 + 0.3 * Math.cos(p) / A.span).toFixed(4), n: TUM25.n }; if (nh) L.hb = hb;
    await __emit(`sw25-flyer-${l}.webp`, at.toDataURL('image/webp', nh ? 1 : 0.88)); dropPrograms(); layout.types.flyer = Object.assign({}, layout.types.flyer, { [l]: L }); }
  layout.flyer25 = Object.assign({}, layout.flyer25, lay);
}

/* ================= burrower: mound, swell, breach, clods ================= */
/* the crust it breaks through, per planet: ash = loose heap, ashD = the dark soil underneath, crust = the broken plates */
const CRUST25 = {
  ash: { ash: { col: '#463e39', gloss: 0.2, spec: 0.16, bump: 1.5, pit: 0.9, mott: 0.9, wet: 0.03, wear: 0.25 }, ashD: { col: '#2a2624', gloss: 0.15, spec: 0.1, bump: 1.6, pit: 1, mott: 1, wet: 0, wear: 0.1 },
    crust: { col: '#544b45', gloss: 0.25, spec: 0.22, bump: 1.2, pit: 0.8, mott: 0.8, wet: 0.05, wear: 0.4 } },
  hive: { ash: { col: '#5a4029', gloss: 0.22, spec: 0.16, bump: 1.6, pit: 0.8, mott: 1, wet: 0.08, wear: 0.15 }, ashD: { col: '#33221a', gloss: 0.3, spec: 0.2, bump: 1.6, pit: 0.9, mott: 1, wet: 0.2, wear: 0.05 },
    crust: { col: '#6b5238', gloss: 0.25, spec: 0.2, bump: 1.4, pit: 0.7, mott: 1, wet: 0.08, wear: 0.35 } },
  frost: { ash: { col: '#a9b6c4', gloss: 0.35, spec: 0.3, bump: 0.9, pit: 0.35, mott: 0.35, wet: 0.05, wear: 0.1, sss: 0.2 }, ashD: { col: '#4b5058', gloss: 0.25, spec: 0.2, bump: 1.5, pit: 0.9, mott: 0.9, wet: 0.1, wear: 0.4 },
    crust: { col: '#c3d0dc', gloss: 0.6, spec: 0.6, bump: 0.6, pit: 0.3, mott: 0.45, wet: 0.2, wear: 0.2, sss: 0.3 } },
};
function crust25(b) { for (const m in CRUST25[b]) mat(m, CRUST25[b][m]); }
crust25('ash');
mat('pit', { col: '#120e0c', gloss: 0.1, spec: 0, bump: 0.6, mott: 0.8, wet: 0, wear: 0 });
mat('heat', { col: '#ff9030', gloss: 0.4, spec: 0.3, bump: 0.6, pit: 0.2, mott: 0.7, wet: 0.2, emis: [1.5, 0.55, 0.1] });
/* soft skirts: where a heap of loose ash meets the ground it fades out instead of ending in a cut edge */
function skirt25(src) { return src.replace('o = vec4(tone(col), 1.0);', 'o = vec4(tone(col), smoothstep(0.0, 0.07, p.z + 0.05*(fbm(p*9.0) - 0.62)));'); }
function slab25(M, r, x, y, z, s, out, o = {}) { const th = Math.atan2(y, x) / D2R, m = r() < 0.55 ? 'crust' : 'ash', q = r() * 9; // a tilted, ragged plate of broken crust
  const lx = s * (0.65 + 0.6 * r()), ly = s * (0.65 + 0.75 * r()), f = f4(1.9 / s), am = f4(s * 0.17);
  M.box([x, y, z], [lx, ly, s * 0.13], s * 0.07, Object.assign({ m, rot: [(r() - 0.5) * 30, out + (r() - 0.5) * 22, th + (r() - 0.5) * 80], tint: 0.72 + 0.45 * r(), disp: `${am}*(sin(P.x*${f}+${f4(q)})*sin(P.y*${f}*1.3+${f4(q * 2)})+0.12*sin((P.x+P.y+P.z)*${f}*2.7))` }, o)); }
const HEAP = '(0.13*(vnoise(P*5.0)-0.5)+0.07*(vnoise(P*13.0+3.0)-0.5))';
function mound25Model(f) { // f 0,1 = travelling (the crust jostles), 2..4 = the swell. Four layers, each with its own bounding sphere (speed)
  const M = new Model('mound25'), r = rng25(77), sw = f < 2 ? 0 : (f - 1) / 3, j = f === 1 ? 1 : 0, H = 0.4 + sw * 0.34, W = 1 + sw * 0.18; M.L('f');
  M.ell([0, 0, -0.02], [1.22 * W, 0.98 * W, H], { m: 'ashD', disp: HEAP });
  M.ell([-0.2, 0.05, 0], [0.9 * W, 0.42 * W, H * 1.2], { m: 'ash', k: 0.2, disp: HEAP });                                         // an off-centre ridge along its path
  if (sw) M.ell([0.02, 0, 0.0], [0.98 * W, 0.8 * W, H * 1.02 + 0.05 * sw], { m: 'heat', k: 0.05, disp: '0.10*sin(P.x*9.0+P.y*4.0)*sin(P.y*11.0+1.0)+0.05*sin(P.x*23.0)*sin(P.y*21.0)' });
  const ring = (l, n, rho, s, ph) => { M.L(l); for (let i = 0; i < n; i++) { const a = ph + i / n * 6.283 + (r() - 0.5) * 0.55, q = rho * (1 + (r() - 0.5) * 0.34) * (1 + sw * 0.16), x = Math.cos(a) * q * 1.2, y = Math.sin(a) * q, base = Math.sqrt(Math.max(0.02, 1 - q * q / (W * W)));
      const hop = (r() - 0.35) * 0.09 * j, tl = (r() - 0.5) * 16 * j, sz = s * (0.6 + 0.75 * r()); slab25(M, r, x, y, H * base + 0.02 + hop + sw * 0.07 * (1 - rho), sz, lerp(8, 46, rho) - sw * lerp(34, 60, rho) + tl); } };
  ring('a', 5, 0.3, 0.27, 0.4); ring('a', 7, 0.62, 0.26, 0); ring('b', 9, 0.95, 0.19, 0.3);
  for (let i = 0; i < 9; i++) { const a = r() * 6.283, q = 1.15 + r() * 0.5, z = 0.05 + r() * 0.06; M.ell([Math.cos(a) * q * 1.1, Math.sin(a) * q, 0.03], [z * 1.3, z, z], { m: r() < 0.5 ? 'ash' : 'crust', rot: [r() * 60, 0, r() * 180], disp: '0.02*sin(P.x*31.0)*sin(P.y*27.0+P.z*20.0)' }); }
  // the furrow it leaves: two low banks of heaved crust either side of a dark trough
  M.L('t'); for (const sd of [-1, 1]) M.cone([-0.9, sd * 0.42, -0.03], [-2.4, sd * 0.22, -0.05], 0.22, 0.09, { m: 'ashD', disp: '0.7*' + HEAP });
  for (let i = 0; i < 6; i++) for (const sd of [-1, 1]) { const u = i / 5, x = -1.15 - i * 0.25, y = sd * (0.5 - 0.22 * u) * (0.8 + 0.45 * r()), s = lerp(0.18, 0.08, u) * (0.6 + 0.8 * r());
    slab25(M, r, x + (r() - 0.5) * 0.2, y, s * 0.45, s, 0, { rot: [sd * -(10 + 34 * r()), (r() - 0.5) * 30, r() * 90] }); }
  return M;
}
function breach25Model(f) { // 0 = head and spades through the crust, 1 = reared up, 2 = coming down over the rim
  const S = [{ p: -62, x: 0.05, z: -0.6 }, { p: -44, x: 0.12, z: -0.02 }, { p: -14, x: 0.1, z: 0.08 }][f], M = SWARM.burrower.build({ tilt: true, xf: [[-0.55, 0, 0.35], [0, S.p, 0], [S.x + 0.3, 0, S.z]] }), r = rng25(191 + f); M.L('h');
  M.ell([-0.1, 0, 0], [1.04, 0.9, 0.1], { m: 'pit' });
  const n = 15; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + (r() - 0.5) * 0.25, q = 1.02 + f * 0.09 + (r() - 0.5) * 0.14, s = 0.15 + r() * 0.1; slab25(M, r, Math.cos(a) * q * 1.12 - 0.1, Math.sin(a) * q, s * 0.55, s, -lerp(44, 14, f / 2)); }
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283 + 0.2; M.ell([Math.cos(a) * 1.16 - 0.1, Math.sin(a) * 1.03, -0.03], [0.32, 0.28, 0.15], { m: 'ashD', k: 0.08, disp: HEAP }); }
  return M;
}
async function burrower25(o, layout, X) {
  const p = X.p, R = SWARM.burrower.r, N = Math.min(16, +(o.angles || 16)), ss = X.ss, lay = Object.assign({}, layout.burrower25);
  const bake = (key, M, span, zc, c, n, extra) => { const src = genShader(M, 'all').src, pr = program(key, skirt25(src)), b = Object.assign({ pitch: p, span, zc, t0: 5 }, extra);
    return cells25(n, n, c, (g, i) => { const yaw = i / n * Math.PI * 2; g.filter = `blur(${Math.max(0.6, c * 0.006)}px)`; g.drawImage(renderView(pr, c, Object.assign({ yaw, mode: 2 }, b)), 0, 0, c, c); g.filter = 'none'; g.drawImage(renderView(pr, c * ss, Object.assign({ yaw }, b)), 0, 0, c, c); }); };
  const shape = (key, M, span, zc, c) => { const pr = program(key + 'n', genShader(M, 'all').src); return cells25(N, N, c, (g, i) => g.drawImage(renderView(pr, c * 2, { pitch: p, span, zc, t0: 5, yaw: i / N * Math.PI * 2, mode: 3, tone: [R, 1, 0] }), 0, 0, c, c)); };
  const BM = (o.biomes || 'ash,hive,frost').split(','), mS = 5.4, mz = 0.15, mc = Math.ceil(mS * R * 3 * X.pk / 8) * 8, cg = Math.ceil(mc / 24) * 8, eS = 4.9, ez = 0.55, ec = Math.ceil(eS * R * 3.8 * X.pk / 8) * 8;
  for (const b of BM) { crust25(b); // everything that shows the ground, once per planet
    if (X.lw('m')) { const at = mk2d(N * mc, 5 * mc), g = at.getContext('2d'); for (let f = 0; f < 5; f++) { g.drawImage(bake('mound25' + b + f, mound25Model(f), mS, mz, mc, N, { tone: [0, 0.8, 0] }), 0, f * mc); dropPrograms(); }
      X.at['mound_' + b] = at; await __emit(`sw25-mound-${b}.webp`, at.toDataURL('image/webp', X.q)); }
    if (X.lw('e')) { const at = mk2d(N * ec, 3 * ec), g = at.getContext('2d'); for (let f = 0; f < 3; f++) { g.drawImage(bake('breach25' + b + f, breach25Model(f), eS, ez, ec, N, {}), 0, f * ec); dropPrograms(); }
      X.at['breach_' + b] = at; await __emit(`sw25-breach-${b}.webp`, at.toDataURL('image/webp', X.q)); }
    if (X.lw('c')) { const c = 48, at = cells25(8, 8, c, (g, i) => { const M = new Model('clod' + i), r = rng25(400 + i * 13); M.L('f'); M.frame([0, 0, 1], [r() * 90, r() * 90, r() * 180], () => { M.box([0, 0, 1], [0.42 + r() * 0.2, 0.34 + r() * 0.18, 0.2 + r() * 0.16], 0.1, { m: i % 2 ? 'crust' : 'ash', disp: '0.24*(fbm(P*3.4)-0.5)' }); });
        const pr = program('clod' + b + i, genShader(M, 'f', { ground: 5 }).src); g.drawImage(renderView(pr, c * 4, { pitch: p, span: 2.1, zc: 1, t0: 4 }), 0, 0, c, c); });
      lay.c = { n: 8, c, w: 2.1 }; X.at['clods_' + b] = at; await __emit(`sw25-clods-${b}.webp`, at.toDataURL('image/webp', X.q)); dropPrograms(); } }
  crust25('ash');
  if (X.lw('m')) lay.m = { n: N, cols: N, c: mc, w: mS, ay: +(0.5 + mz * Math.cos(p) / mS).toFixed(4), g: cg, move: 2, swell: 3 }; if (X.lw('e')) lay.e = { n: N, cols: N, c: ec, w: eS, ay: +(0.5 + ez * Math.cos(p) / eS).toFixed(4), frames: 3 };
  if (X.lw('g')) { const gl = mk2d(N * cg, 3 * cg), gg = gl.getContext('2d'); for (let f = 2; f < 5; f++) { const pr = program('mound25g' + f, skirt25(genShader(mound25Model(f), 'all').src)); // the swell's glow, the same everywhere
      gg.drawImage(cells25(N, N, cg, (t, i) => t.drawImage(renderView(pr, cg * 2, { pitch: p, span: mS, zc: mz, t0: 5, yaw: i / N * Math.PI * 2, mode: 1 }), 0, 0, cg, cg)), 0, (f - 2) * cg); dropPrograms(); }
    await __emit('sw25-mound-g.webp', gl.toDataURL('image/webp', 0.86)); }
  if (X.lw('nh')) for (const [k, fr, c, S, z, mod] of [['mound', 5, mc / 2, mS, mz, mound25Model], ['breach', 3, ec / 2, eS, ez, breach25Model]]) { const at = mk2d(N * c, fr * c), g = at.getContext('2d'); // shapes for the light pass, half size
    for (let f = 0; f < fr; f++) { g.drawImage(shape(k + f, mod(f), S, z, c), 0, f * c); dropPrograms(); } (k === 'mound' ? lay.m : lay.e).nh = c; await __emit(`sw25-${k}-nh.webp`, at.toDataURL('image/webp', 1)); }
  layout.burrower25 = lay;
}

/* ================= bile ================= */
const BILE_FS = `
uniform float uSeed, uKind, uShape;
float smin2(float a, float b, float k){ float h = max(k - abs(a - b), 0.0)/k; return min(a, b) - h*h*k*0.25; }
float shape(vec2 q){ // signed distance-ish outline: joined pools with fingers; kind 1 = a thrown splat
  float wob = (fbm(vec3(q*3.1, uSeed)) - 0.47)*0.34 + (fbm(vec3(q*9.0, uSeed + 4.0)) - 0.47)*0.09; float d = 9.0;
  if (uKind < 0.5) { d = length(q*vec2(1.0, 1.08)) - 0.62; for (int i = 0; i < 7; i++){ vec3 h = hash33(vec3(float(i), uSeed, 2.0)); float a = (float(i) + h.x*0.8)*0.8976; d = smin2(d, length(q - vec2(cos(a), sin(a))*(0.5 + 0.24*h.y)) - (0.13 + 0.15*h.z), 0.22); } }
  else { d = length(q) - 0.27; for (int i = 0; i < 9; i++){ vec3 h = hash33(vec3(float(i), uSeed, 5.0)); float a = (float(i) + h.x*0.9)*0.698, l = 0.34 + 0.4*h.y; vec2 e = vec2(cos(a), sin(a)); float t = clamp(dot(q, e)/l, 0.0, 1.0); d = smin2(d, length(q - e*t*l) - mix(0.09, 0.03, t) , 0.09); d = smin2(d, length(q - e*l) - 0.035 - 0.045*h.z, 0.07); } }
  d += wob*(uKind < 0.5 ? 1.0 : 0.35);
  for (int i = 0; i < 12; i++){ vec3 h = hash33(vec3(float(i), uSeed, 9.0)); float a = h.x*6.2832, l = 0.86 + 0.13*h.y; if (uKind > 0.5) l -= 0.12; d = min(d, length((q - vec2(cos(a), sin(a))*l)) - 0.008 - 0.03*h.z*h.z); } // flung drops
  return d; }
float bub(vec2 q, out vec2 n){ float b = 0.0; n = vec2(0.0); for (int i = 0; i < 16; i++){ vec3 h = hash33(vec3(float(i), uSeed, 13.0)); vec2 c = (h.xy - 0.5)*1.15; float r = 0.016 + 0.05*h.z*h.z*h.z, d = length(q - c); if (d < r && shape(c) < -0.12) { b = sqrt(1.0 - d*d/(r*r)); n = (q - c)/r; } } return b; }
float height(vec2 q){ float d = -shape(q); float th = smoothstep(0.0, 0.11, d); return 0.05*sqrt(th*(2.0 - th)) + 0.010*(fbm(vec3(q*5.0, uSeed + 20.0)) - 0.5)*th; }
void main(){
  vec2 s = (gl_FragCoord.xy/uRes - 0.5)*uSpan; float sp = sin(uPitch), cp = cos(uPitch); vec2 q = vec2(s.x, -s.y/sp); float d = shape(q);
  vec3 L = normalize(vec3(-0.5, 0.3, 0.81)), V = vec3(0.0, cp, sp);
  float etch = smoothstep(0.13, 0.0, d)*(0.5 + 0.5*fbm(vec3(q*14.0, uSeed)));                                                   // scorched, wet ground round it
  if (d > 0.0) { if (uShape > 0.5) { o = vec4(0.0); return; } o = vec4(0.022, 0.016, 0.008, etch*0.62*smoothstep(1.0, 0.9, length(q))); o.rgb = pow(o.rgb, vec3(1.0/2.2)); return; }
  vec2 e = vec2(0.006, 0.0); vec3 n = normalize(vec3(height(q - e.xy) - height(q + e.xy), height(q - e.yx) - height(q + e.yx), 2.0*e.x)); float depth = smoothstep(0.0, 0.3, -d);
  vec2 bn; float b = bub(q, bn); if (b > 0.0) n = normalize(vec3(bn*0.8, 0.35 + b));
  float mk = fbm(vec3(q*4.0 + 3.0, uSeed)), str = smoothstep(0.05, 0.0, abs(fbm(vec3(q*3.0, uSeed + 7.0)) - 0.5));
  vec3 deep = vec3(0.27, 0.096, 0.0006), thin = vec3(0.075, 0.021, 0.001), c = mix(thin, deep, depth); c = mix(c, vec3(0.13, 0.085, 0.001), smoothstep(0.42, 0.7, mk)*depth*0.8); c *= 1.0 - 0.45*str*depth;
  float froth = smoothstep(0.32, 0.1, worley(vec3(q*24.0, uSeed)))*smoothstep(0.1, 0.03, -d)*smoothstep(0.4, 0.62, fbm(vec3(q*5.0, uSeed + 11.0)));
  vec3 key = vec3(1.0, 0.93, 0.82)*2.5; float nl = max(dot(n, L), 0.0); vec3 col = c*(key*(0.16 + 0.55*nl) + 0.12);
  col += vec3(0.6, 0.45, 0.2)*froth*(0.3 + nl);
  vec3 H = normalize(L + V), rf = reflect(-V, n); float ndh = max(dot(n, H), 0.0), fr = 0.04 + 0.5*pow(1.0 - max(dot(n, V), 0.0), 4.0);
  col += mix(vec3(0.10, 0.10, 0.11), vec3(0.55, 0.62, 0.72), smoothstep(-0.1, 0.9, rf.z + 0.25*(fbm(vec3(rf*3.0)) - 0.5)))*fr*smoothstep(0.02, 0.35, 1.0 - n.z + 0.03); col += key*(pow(ndh, 420.0)*3.0 + pow(ndh, 130.0)*0.10);
  if (b > 0.0) col = mix(col, col*1.3 + vec3(0.12, 0.07, 0.01), 0.6)*mix(0.55, 1.1, smoothstep(0.0, 0.5, b));
  col += vec3(0.10, 0.042, 0.0)*depth*(0.5 + mk); o = vec4(tone(col), mix(0.62, 0.93, smoothstep(0.0, 0.14, -d)));
  if (uShape > 0.5) o = vec4(n.x*0.5 + 0.5, (-n.y*sp + n.z*cp)*0.5 + 0.5, 0.0, 1.0); }`; // its shape for the light pass: flat on the ground, glossy and bumpy
async function bile25(o, layout, X) {
  const src = GLSL_HEAD + 'struct Dummy { float a; };\nuniform vec2 uRes; uniform float uSpan, uPitch; uniform vec3 uTone; out vec4 o;\nvec3 tone(vec3 c){ c = c/(1.0 + 0.25*c)*1.16; return pow(clamp(c, 0.0, 1.0), vec3(1.0/2.2)); }\n' + BILE_FS;
  const pr = program25('bile25', '#version 300 es\nlayout(location=0) in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }', src, ['uRes', 'uSpan', 'uPitch', 'uSeed', 'uKind', 'uShape']);
  const draw = (px, seed, kind, sh) => { const gl = glInit(); if (SW.cv.width !== px || SW.cv.height !== px) SW.cv.width = SW.cv.height = px; gl.viewport(0, 0, px, px); gl.useProgram(pr); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(pr.u.uRes, px, px); gl.uniform1f(pr.u.uSpan, 2); gl.uniform1f(pr.u.uPitch, X.p); gl.uniform1f(pr.u.uSeed, seed); gl.uniform1f(pr.u.uKind, kind); gl.uniform1f(pr.u.uShape, sh ? 1 : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.finish(); return SW.cv; };
  // puddles: 4 x 1 cells of 384; splats: 4 x 1 of 192 below them; both span 2 radii. Globs: 8 wobble frames of 96
  const cp = Math.round(384 * X.pk / 8) * 8, cs = cp / 2, cg = 96, hf = mk2d(cp * 2, (cp + cs + cg) / 2), hg = hf.getContext('2d'), at = mk2d(cp * 4, cp + cs + cg), g = at.getContext('2d'); g.imageSmoothingQuality = 'high';
  for (let i = 0; i < 4; i++) { g.drawImage(draw(cp * 2, 3 + i * 7.3, 0), i * cp, 0, cp, cp); } for (let i = 0; i < 8; i++) g.drawImage(draw(cs * 2, 2 + i * 5.1, 1), i * cs, cp, cs, cs);
  for (let i = 0; i < 4; i++) hg.drawImage(draw(cp, 3 + i * 7.3, 0, 1), i * cp / 2, 0, cp / 2, cp / 2); for (let i = 0; i < 8; i++) hg.drawImage(draw(cs, 2 + i * 5.1, 1, 1), i * cs / 2, cp / 2, cs / 2, cs / 2);
  mat('globM', { col: '#b0680a', gloss: 0.92, spec: 1.2, sss: 1, bump: 0.15, pit: 0, mott: 0.3, wet: 1, emis: [0.2, 0.085, 0.004] });
  for (let i = 0; i < 8; i++) { const M = new Model('glob' + i), a = i / 8 * 6.283, w = 0.09 * Math.sin(a); M.L('f'); M.ell([0, 0, 1], [0.62 + w, 0.62 - w, 0.62 - w * 0.6], { m: 'globM', rot: [20, 0, i * 45], disp: `0.08*(fbm(P*2.6+${f4(1.5 * Math.cos(a) + 2)})-0.5)` });
    for (let k = 0; k < 5; k++) { const b = a * (k & 1 ? 1 : -1) + k * 1.9, q = 0.5 + 0.12 * Math.sin(a * 2 + k); M.ell([Math.cos(b) * q, Math.sin(b) * q, 1 + 0.35 * Math.sin(k * 2.3 + a)], [0.24, 0.2, 0.22], { m: 'globM', k: 0.22 }); }
    const b = a + 0.7; M.ell([Math.cos(b) * 0.88, Math.sin(b) * 0.8, 1.1], [0.09, 0.09, 0.09], { m: 'globM', k: 0.05 });
    const pg = program('glob' + i, genShader(M, 'f', { ground: 5 }).src); g.drawImage(renderView(pg, cg * 3, { pitch: X.p, span: 2.2, zc: 1, t0: 4 }), i * cg, cp + cs, cg, cg);
    hg.drawImage(renderView(pg, cg, { pitch: X.p, span: 2.2, zc: 1, t0: 4, mode: 3, tone: [25 / 2.2, 1, 0] }), i * cg / 2, (cp + cs) / 2, cg / 2, cg / 2); } // heights for a glob 25 units across, its centre one radius up
  X.at.bile = at; layout.bile25 = { nh: 2, p: { n: 4, c: cp, y: 0, w: 2 }, s: { n: 8, c: cs, y: cp, w: 2 }, g: { n: 8, c: cg, y: cp + cs, w: 2.2 } };
  await __emit('sw25-bile.webp', at.toDataURL('image/webp', X.q)); await __emit('sw25-bile-nh.webp', hf.toDataURL('image/webp', 1)); dropPrograms();
}

/* ================= shield plate of a shield skitter ================= */
function shield25Model(body) { // layer r = the skitter itself (occluder, shadow and AO), layer f = the plate
  const M = new Model('shield25'); if (body) M.layers.r = [...body.layers.r, ...body.layers.f]; M.L('f');
  const n = 7; for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) / ((n - 1) / 2), a = u * 58, c = Math.cos(a * D2R), s = Math.sin(a * D2R), h = lerp(0.7, 0.44, Math.abs(u) ** 1.5), rr = 1.72; // fused upright staves, curved round the head
    const x = c * rr - 0.12, y = s * rr * 0.94; M.ell([x, y, h * 0.92 + 0.04], [0.1, 0.37, h], { m: 'boneD', rot: [0, -13, a], k: i ? 0.05 : 0, tint: i % 2 ? 0.6 : 0.8, disp: '0.006*sin(P.z*30.0+P.y*3.0)' });
    const hx = x - c * 0.2, top = h * 1.86; M.cone([x - c * 0.14, y - s * 0.14, top - 0.12], [hx - c * 0.12, y - s * 0.24, top + 0.2 - 0.06 * Math.abs(u)], 0.1, 0.012, { m: i % 2 ? 'tip' : 'bone', k: 0.06 }); } // spikes along the rim
  M.ell([1.67, 0, 0.72], [0.12, 0.1, 0.68], { m: 'chitin', rot: [0, -13, 0], k: 0.05 });                       // central keel
  for (const z of [0.3, 0.68]) M.chain([-50, -25, 0, 25, 50].map(a => [Math.cos(a * D2R) * 1.8 - 0.12 - z * 0.2, Math.sin(a * D2R) * 1.72, z]), [0.04, 0.06, 0.07, 0.06, 0.04], { m: 'chitin', k: 0.05 }); // binding ridges
  M.chain([[0.55, 0.5, 0.3], [1.05, 0.78, 0.34], [1.36, 0.9, 0.36]], [0.09, 0.08, 0.06], { m: 'chitinD', sym: true, k: 0.04 }); // the struts that carry it
  return M;
}
async function shield25(o, layout, X) {
  const p = X.p, T = SWARM.skitter, N = X.N, span = 4.6, zc = 0.4, c = Math.ceil(span * T.r * T.ppu * X.pk / 8) * 8, body = T.build({ tilt: true }), cut = program('sh25c', genShader(shield25Model(body), 'f').src), full = program('sh25f', genShader(shield25Model(null), 'f').src), b = { pitch: p, span, zc, t0: 5 };
  const at = cells25(N, 8, c, (g, i) => { const yaw = i / N * Math.PI * 2; g.drawImage(renderView(Math.sin(yaw) < -0.2 ? full : cut, c * X.ss, Object.assign({ yaw }, b)), 0, 0, c, c); }); // facing away it is drawn before the body, uncut
  const cn = c / 2, an = cells25(N, 8, cn, (g, i) => { const yaw = i / N * Math.PI * 2; g.drawImage(renderView(Math.sin(yaw) < -0.2 ? full : cut, cn * 2, Object.assign({ yaw, mode: 3, tone: [T.r, 1, 0] }, b)), 0, 0, cn, cn); });
  const w2 = 6.4, c2 = Math.ceil(w2 * T.r * 1.4 / 8) * 8, sh = blurred25(cells25(N, 8, c2, (g, i) => g.drawImage(renderView(full, c2 * 2, { pitch: p, span: w2, zc: 0, t0: 5, yaw: i / N * Math.PI * 2, mode: 2 }), 0, 0, c2, c2)), 0.9);
  layout.shield25 = { nh: cn, n: N, cols: 8, c, w: span, ay: +(0.5 + zc * Math.cos(p) / span).toFixed(4), s: { c: c2, w: w2, ay: 0.5 } }; X.at.shield = at; X.at.shieldS = sh;
  await __emit('sw25-shield.webp', at.toDataURL('image/webp', X.q)); await __emit('sw25-shield-nh.webp', an.toDataURL('image/webp', 1)); await __emit('sw25-shield-s.webp', sh.toDataURL('image/webp', 0.86)); dropPrograms();
}

window.SW25X = { flyer25, burrower25, bile25, shield25 };
window.bakeSwarm25x = async function (o, layout) { // o as in bakeSwarm25; layers (per key): flyer25 b,s,d,t and the shapes nh,dn,tn; burrower25 m,e,c,g,nh (biomes=ash,hive,frost)
  const only = o.only ? o.only.split(',') : null, X = { p: TILT.deg * Math.PI / 180, N: +(o.angles || 32), ss: +(o.ss || 2), pk: +(o.ppu || 1), q: +(o.q || 0.9), at: {}, lw: l => !o.xl || o.xl.split(',').includes(l) };
  for (const k of Object.keys(window.SW25X)) { if (only && !only.includes(k)) continue; const t0 = performance.now(); X.at = {}; await window.SW25X[k](o, layout, X);
    if (o.preview) for (const a of Object.keys(X.at)) { const im = X.at[a], c = mk2d(im.width, im.height), g = c.getContext('2d'); g.fillStyle = '#423d3a'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0); await __emit(`prev25-${k}-${a}.png`, c.toDataURL('image/png')); }
    console.log(k, 'done in', ((performance.now() - t0) / 1000).toFixed(1), 's'); }
};
