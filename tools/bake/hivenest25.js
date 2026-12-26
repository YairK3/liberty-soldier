/* Hive planet (2.5D): its nest and its amber. Uses the shapes and the ray marcher of nests25.js with another palette.
   Run: node tools/bake/scenery.mjs hivenest25 [only=hv-hole,hv-stalk,hv-sac,hv-egg,hv-spire,hv-resin] ss=2 prev=/tmp/t25/hive out=<repo>/assets/painted/t25
     [cells=0,2] [k=0.5] quick looks. Then node tools/bake/t25-table.mjs.
   Resin is brown amber, chitin olive horn, and what glows is bright green. */
for (const n of ['hole', 'stalk', 'sac', 'egg', 'spire']) { N25['hv-' + n] = N25[n]; GEN['hv-' + n] = GEN[n]; }
N25['hv-resin'] = { n: 6, cols: 3, px: 5, w: 320, h: 300, ax: 160, ay: 196, zs: 40, sh: { x0: -30, y0: -36, w: 80, h: 68, px: 3 } };
const HV_GREEN = [
  ['R = vec3(0.082, 0.046, 0.036)', 'R = vec3(0.118, 0.066, 0.028)'], ['C = vec3(0.084, 0.058, 0.068)', 'C = vec3(0.122, 0.092, 0.050)'],
  ['F = mix(vec3(0.24, 0.075, 0.050)', 'F = mix(vec3(0.200, 0.128, 0.052)'], ['vec3(0.118, 0.066, 0.062) : vec3(0.185, 0.082, 0.048)', 'vec3(0.190, 0.165, 0.078) : vec3(0.140, 0.175, 0.040)'],
  ['hot = mix(vec3(1.0, 0.36, 0.055)', 'hot = mix(vec3(0.30, 1.0, 0.07)'], ['amb = mix(vec3(1.0, 0.43, 0.10)', 'amb = mix(vec3(0.50, 1.0, 0.13)'],
  ['alb*vec3(0.40, 0.22, 0.27)', 'alb*vec3(0.30, 0.36, 0.18)'], ['vec3(0.50, 0.33, 0.20), pow(1.0 - ndv', 'vec3(0.42, 0.44, 0.18), pow(1.0 - ndv'], ['vec3(0.20, 0.075, 0.045), 0.7', 'vec3(0.12, 0.10, 0.035), 0.7'],
  ['rc = vec3(0.098, 0.060, 0.052)', 'rc = vec3(0.115, 0.070, 0.032)'], ['alb*vec3(1.15, 0.8, 0.7), in_', 'alb*vec3(0.85, 0.95, 0.55), in_'], ['vec3(0.085, 0.08, 0.08), du', 'vec3(0.135, 0.078, 0.050), du'],
];
const HV_AMBER = [
  ['vec3(0.118, 0.066, 0.062) : vec3(0.185, 0.082, 0.048)', 'vec3(0.50, 0.20, 0.025) : vec3(0.55, 0.21, 0.022)'], ['alb*vec3(0.40, 0.22, 0.27)', 'alb*vec3(0.55, 0.36, 0.25)'], ['vec3(0.50, 0.33, 0.20), pow(1.0 - ndv', 'vec3(0.80, 0.48, 0.14), pow(1.0 - ndv'],
  ['hot = mix(vec3(1.0, 0.36, 0.055)', 'hot = mix(vec3(1.0, 0.40, 0.03)'], ['R = vec3(0.082, 0.046, 0.036)', 'R = vec3(0.24, 0.092, 0.018)'], ['vec3(0.085, 0.08, 0.08), du', 'vec3(0.135, 0.078, 0.050), du'],
];
GEN['hv-resin'] = v => { const s = new Shape(760 + v), r = s.r, n = [7, 5, 9, 6, 4, 8][v]; let top = 0;
  for (let k = 0; k < n; k++) { const a = k * 2.4 + v, d = k ? s.R(5, 14) : 0, br = k ? s.R(2.6, 6.5) : s.R(7, 9.5), x = Math.cos(a) * d, y = Math.sin(a) * d * 0.9, up = k ? s.R(0.8, 1.5) : s.R(1.3, 2.1); s.egg([x, y, br * up * 0.62], br, br * up, [wob(s, 0.22), wob(s, 0.2), 1], { m: SAC, k: 3.2, glow: 0.16, ribs: 0 }); top = Math.max(top, br * up * 1.7); }
  for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + r(), l = s.R(10, 19), rr = s.R(1.4, 2.6); s.tube([[Math.cos(a) * 4, Math.sin(a) * 4, 3, rr], [Math.cos(a) * l * 0.6, Math.sin(a) * l * 0.6, 1, rr], [Math.cos(a) * l, Math.sin(a) * l, -0.6, rr * 0.8]], { m: RESIN, k: 3, n: 6 }); }
  s.top = top + 4; return s; };
{ const run = window.bake, pals = { 'hv-resin': HV_AMBER };
  window.bake = async o => { for (const n of (o.only || 'hv-hole,hv-stalk,hv-sac,hv-egg,hv-spire,hv-resin').split(',')) { N25_PAL.length = 0; N25_PAL.push(...(pals[n] || HV_GREEN)); for (const k in NG) delete NG[k]; await run({ ...o, only: n }); } }; }
