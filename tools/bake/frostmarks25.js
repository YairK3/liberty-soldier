/* Landmarks of the frost planet for the 2.5D view (js/07t-frostmarks25.js).
   Run: node tools/bake/scenery.mjs frostmarks25 [only=blades,beast,arch,glacier,falls,ship,tower] [ss=2] [k=1 (size, quick looks: 0.4)] [nosave=1] prev=<dir> out=assets/painted/t25
        node tools/bake/t25-table.mjs        (writes the layouts into js/07t-frostmarks25.js)
        A slow one (falls, glacier) in parts: band=0/3, band=1/3, band=2/3 (kept in prev), then join=3.
   Every landmark is a real 3D form, sphere-traced through the tilted camera of t25-lib.js and lit by SUN25. The ice is a real volume: behind the
   surface the ray is refracted and walks through the body, losing red first, picking up light that came in through the ice, passing healed
   fractures, bubbles and whatever is frozen inside. What gets out at the far side becomes transparency, so the ground shows through thin edges.
   Forms are data: convex blocks (lists of planes), tapered rods, and two written out in the shader (the ship's hull, the stone tower).
   Units are world units. Layers: colour, -n/-h (half size, lossless), -g glow (quarter), -s ground shadow (straight down, 1 px per unit). */
'use strict';
const FM = { MB: 110, MP: 1100, MR: 240 }; // blocks, planes, rods at most

const fv = { add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm: a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, crs: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] };
class Mark {
  constructor(seed) { this.r = rng(seed * 7919 + 31); this.seed = seed; this.I = []; this.S = []; this.IR = []; this.SR = []; this.kind = 0; this.glow = 1; this.snow = 7; this.milk = 1; this.crack = 1; this.path = 130; this.blend = 1.5; this.skirt = 9; this.abs = 1; this.win = [0, 0, 1, 0]; }
  R(a, b) { return a + (b - a) * this.r(); }
  /* a block of ice (or stone): n sides round an axis, narrowing to `taper` at the top, cut off by slanted faces */
  block(o) {
    const a = fv.nrm(o.a || [0, 0, 1]), u = fv.nrm(fv.crs(Math.abs(a[2]) > 0.9 ? [0, 1, 0] : [0, 0, 1], a)), v = fv.crs(a, u), n = o.n || 6, P = [], L = o.L, w = o.w, tp = o.taper ?? 0.7, e = o.e || 1, ph = o.ph ?? this.r() * TAU, c = o.c;
    for (let i = 0; i < n; i++) { const t = ph + (i + this.R(-0.28, 0.28)) / n * TAU, s = fv.add(u.map(q => q * Math.cos(t)), v, Math.sin(t)), w1 = w * this.R(0.82, 1.08) * Math.hypot(Math.cos(t - ph), Math.sin(t - ph) * e), nn = fv.nrm(fv.add(s, a, w1 * (1 - tp) / L)); P.push([...nn, fv.dot(nn, fv.add(c, s, w1))]); }
    const m = o.tips ?? 3, th = o.tip ?? 0.8, p0 = this.r() * TAU; for (let i = 0; i < m; i++) { const t = p0 + (i + this.R(-0.25, 0.25)) / m * TAU, s = fv.add(u.map(q => q * Math.cos(t)), v, Math.sin(t)), k = th * this.R(0.65, 1.3), nn = fv.nrm(fv.add(a.map(q => q * Math.cos(k)), s, Math.sin(k))); P.push([...nn, fv.dot(nn, fv.add(c, a, L * this.R(0.9, 1)))]); }
    P.push([...a.map(q => -q), -fv.dot(a, fv.add(c, a, -(o.sink ?? 12)))]);
    const H = L + (o.sink ?? 12), mid = fv.add(c, a, H / 2 - (o.sink ?? 12)), W = w * Math.max(1, e) * 1.18; (o.solid ? this.S : this.I).push({ P, b: [...mid, Math.hypot(H / 2, W)], m: o.m || 0 }); return this; }
  rod(a, b, ra, rb, o = {}) { (o.solid ? this.SR : this.IR).push({ a, b, ra, rb, m: o.m || 0, k: o.k ?? 1 }); return this; }
  chain(pts, o) { for (let i = 0; i < pts.length - 1; i++) this.rod(pts[i].slice(0, 3), pts[i + 1].slice(0, 3), pts[i][3], pts[i + 1][3], o); return this; }
}
const crom = (P, n) => { const o = [], at = i => P[clamp(i, 0, P.length - 1)]; for (let i = 0; i < P.length - 1; i++) for (let q = 0; q < n; q++) { const t = q / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; o.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t))); } o.push(P[P.length - 1].slice()); return o; };

/* ---------- the landmarks ---------- (cls: how js/07t places it) */
const MARKS = {
  blades: { ppu: 3.5, box: [-150, -218, 150, 78], zs: 260, r: 76, make() { const s = new Mark(3); // a crown of great clear blades, glowing at the root
    const B = [[-8, -16, -0.07, -0.05, 262, 23, 1.7], [22, -26, 0.2, -0.1, 214, 19, 1.6], [-36, -16, -0.27, -0.06, 188, 18, 1.7], [14, 10, 0.1, 0.12, 150, 16, 1.5], [44, -6, 0.42, 0.0, 158, 15, 1.6], [-24, 20, -0.2, 0.2, 122, 14, 1.5], [-58, 6, -0.55, 0.06, 126, 14, 1.5], [34, 28, 0.34, 0.3, 92, 12, 1.4], [0, 40, 0.02, 0.42, 74, 11, 1.4], [-44, 38, -0.48, 0.42, 76, 11, 1.4], [62, -26, 0.66, -0.18, 100, 11, 1.4], [-64, -26, -0.72, -0.14, 96, 11, 1.4], [62, 22, 0.75, 0.3, 58, 9, 1.3], [-14, 56, -0.15, 0.7, 42, 8, 1.3], [-70, 26, -0.85, 0.3, 50, 8, 1.3], [24, 54, 0.3, 0.7, 36, 7, 1.3], [4, -42, 0.05, -0.3, 170, 15, 1.4]];
    for (const [x, y, tx, ty, L, w, e] of B) s.block({ c: [x, y, 0], a: [tx, ty, 1], L, w, e, n: 6, taper: 0.72, tip: 1.22, tips: 3, sink: 20 });
    s.glow = 1.7; s.milk = 0.4; s.snow = 4; s.path = 95; s.blend = 1; s.abs = 1.3; s.skirt = 13; s.core = [0, 0, 8, 135]; return s; } },
  beast: { ppu: 3.5, box: [-165, -205, 165, 118], zs: 190, r: 98, make() { const s = new Mark(5); // a walker of another age, caught between two steps
    s.block({ c: [-8, 10, 0], a: [0, -0.2, 1], L: 146, w: 96, e: 0.94, n: 8, taper: 0.82, tip: 0.36, tips: 4, ph: 0.35 }); s.block({ c: [50, 14, 0], L: 112, w: 56, n: 6, taper: 0.76, tip: 0.6, a: [0.1, 0.04, 1] }); s.block({ c: [-62, 26, 0], L: 84, w: 46, n: 6, taper: 0.76, tip: 0.65, a: [-0.12, 0.05, 1] });
    s.block({ c: [14, 66, 0], L: 34, w: 40, n: 6, taper: 0.7, tip: 0.7, a: [0.02, 0.2, 1] }); s.block({ c: [88, 52, 0], L: 40, w: 20, n: 5, taper: 0.5, a: [0.4, 0.3, 1] }); s.block({ c: [-92, 58, 0], L: 34, w: 17, n: 5, taper: 0.5, a: [-0.4, 0.3, 1] });
    const H = { solid: 1, m: 3, k: 9 }, B = { solid: 1, m: 4, k: 2 }, T = { solid: 1, m: 5, k: 1.5 };
    s.chain(crom([[62, 2, 66, 15], [36, 4, 78, 21], [2, 6, 88, 27], [-28, 10, 84, 22], [-52, 18, 64, 15], [-68, 26, 52, 17]], 2), H); // back, shoulder hump, neck
    s.chain([[-66, 26, 53, 18], [-84, 34, 40, 14], [-93, 40, 26, 9], [-97, 44, 10, 5.5], [-92, 48, 1, 3.5]], { ...H, k: 6 }); // head and trunk
    for (const [q, d] of [[-9, 1], [9, -1]]) { const w = (x, y) => [x + 0.42 * q, y + 0.9 * q]; s.chain(crom([[...w(-82, 34), 36, 5], [...w(-104, 48), 22, 4.6], [...w(-126, 60), 24, 3.8], [...w(-138, 64), 42, 2.6], [...w(-134, 60), 60, 0.8]], 3), T); s.chain(crom([[...w(-74, 32), 34, 3.4], [...w(-88, 48), 18, 3], [...w(-100, 60), 20, 2], [...w(-104, 62), 30, 0.6]], 2), T); void d; }
    const leg = (hx, hy, kx, ky, kz, fx, fy, fz, r) => { s.chain([[hx, hy, 72, r * 1.25], [kx, ky, kz, r * 0.8], [fx, fy, fz + 12, r * 0.62], [fx - 5, fy + 2, fz + 2, r * 0.86]], H); };
    leg(-30, 28, -48, 40, 48, -56, 46, 16, 13); leg(-26, -10, -14, -8, 40, -20, -6, 0, 13); leg(6, 30, 12, 42, 42, 4, 46, 0, 12); leg(50, 20, 40, 32, 40, 58, 38, 8, 12.5); leg(48, -14, 60, -14, 40, 74, -12, 2, 12); // five of the six legs, one lifted
    for (let i = 0; i < 9; i++) { const t = i / 8, x = 50 - 88 * t, z = 104 + 22 * Math.sin(t * 2.7) - 12 * (1 - t) - 8 * t; s.rod([x, 6 + 4 * t, z - 14], [x + 9, 4 + 4 * t, z + 15 * Math.sin(0.5 + t * 2.2)], 4.5, 0.9, B); } // plates along the spine
    s.chain([[70, 2, 62, 8], [92, 0, 44, 5], [104, 4, 24, 2.4]], H);
    s.glow = 1.5; s.milk = 0.10; s.snow = 8; s.path = 210; s.blend = 7; s.crack = 0.5; s.abs = 0.42; s.skirt = 12; s.core = [-4, -62, 46, 120]; s.win = [-26, 14, 128, 1]; return s; } },
  arch: { ppu: 2.9, box: [-250, -195, 250, 90], zs: 220, r: 36, make() { const s = new Mark(8); // the arch spans east-west: you walk under it going up the screen
    const C = t => { const a = Math.PI * t; return [-Math.cos(a) * 142, -10 + 14 * Math.sin(a * 1.4), Math.pow(Math.sin(a), 0.72) * 172 - 10]; }, n = 15;
    for (let i = 0; i < n; i++) { const t = (i + 0.1) / (n - 1) * 0.985, p = C(clamp(t - 0.035, 0, 1)), q = C(clamp(t + 0.085, 0, 1)), d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(...d), f = Math.abs(t * 2 - 1); s.block({ c: p, a: d, L: L * 1.5, w: 19 + 19 * Math.pow(f, 2.2) + s.R(-2, 3), e: 1.25, n: 7, taper: s.R(0.86, 1.02), tip: 0.5, tips: 2, sink: L * 0.45 }); }
    for (const sg of [-1, 1]) for (let k = 0; k < 6; k++) { const a = s.r() * TAU, w = s.R(9, 22); s.block({ c: [sg * 142 + Math.cos(a) * 30, -4 + Math.sin(a) * 28, 0], a: [Math.cos(a) * 0.35, Math.sin(a) * 0.35, 1], L: s.R(20, 70), w, n: 6, taper: 0.6, tip: 0.8 }); }
    for (let k = 0; k < 34; k++) { const t = s.R(0.2, 0.8), p = C(t), f = Math.abs(t * 2 - 1), L = s.R(12, 44) * (1 - f * 0.5), x = p[0] + s.R(-4, 4), y = p[1] + s.R(-4, 15), z = p[2] - 12 - 8 * f; s.rod([x, y, z + 8], [x, y, z - L], s.R(2.4, 4.8), 0.25, { k: 4 }); } // icicles
    s.glow = 0.42; s.milk = 0.7; s.snow = 7; s.path = 85; s.blend = 6; s.skirt = 14; s.core = [0, 0, 100, 400]; return s; } },
  glacier: { sy: 270, ppu: 2.8, box: [-325, -270, 325, 84], zs: 230, r: 210, tp: 192, make() { return wall(new Mark(11), 0); } },
  falls: { sy: 270, ppu: 2.8, box: [-325, -270, 325, 90], zs: 230, r: 210, tp: 194, make() { return wall(new Mark(14), 1); } },
  ship: { sy: 300, ppu: 2.8, box: [-275, -215, 270, 135], zs: 240, r: 225, make() { const s = new Mark(21); s.kind = 1; // the bow of a destroyer, driven into the ice
    s.ship = { at: [6, -34, 34], yaw: 0.17, pitch: 0.2, roll: -0.2 };
    for (let k = 0; k < 34; k++) { const side = k % 3 ? 1 : -1, t = s.R(-0.94, 1), x = t * 190, y = side > 0 ? s.R(18, 52) + 10 * t : s.R(-106, -82), out = side * s.R(0.3, 0.9), h = side > 0 ? s.R(18, 50) : s.R(24, 62); s.block({ c: [x, y, 0], a: [s.R(-0.4, 0.4), out, 1], L: h, w: s.R(12, 28), e: s.R(1, 1.7), n: 5 + (k & 1), taper: 0.66, tip: 0.8, sink: 14 }); }
    for (const [x, y, w, h] of [[-120, -30, 66, 26], [-20, -32, 82, 24], [90, -36, 80, 30], [165, -30, 52, 40]]) s.block({ c: [x, y, 0], L: h, w, e: 0.9, n: 8, taper: 0.7, tip: 0.35 });
    s.glow = 0.5; s.milk = 0.9; s.snow = 4; s.win = [0, -30, 205, 0.85]; s.path = 80; s.blend = 5; s.skirt = 14; s.core = [0, 0, 0, 260]; return s; } },
  tower: { ppu: 3.5, box: [-115, -240, 122, 82], zs: 290, r: 58, make() { const s = new Mark(33); s.kind = 2; // the needle's eye: a stone tower the wind has cut right through
    for (let k = 0; k < 26; k++) { const a = s.r() * TAU, d = s.R(24, 36), x = Math.cos(a) * d - 4, y = Math.sin(a) * d * 0.85; s.rod([x, y, 236], [x, y, 232 - s.R(16, 46)], s.R(2.2, 4.4), 0.25, { k: 3 }); }
    for (let k = 0; k < 10; k++) { const x = s.R(-10, 14), y = s.R(4, 16); s.rod([x, y, 158], [x, y, 158 - s.R(10, 30)], s.R(1.6, 3), 0.25, { k: 2.5 }); }
    for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + s.r() * 0.5, d = s.R(44, 58); s.block({ c: [Math.cos(a) * d, Math.sin(a) * d, 0], a: [Math.cos(a) * -0.3 + s.R(-0.3, 0.3), s.R(-0.3, 0.3), 1], L: s.R(14, 34), w: s.R(9, 17), n: 5, taper: 0.7, tip: 0.8, solid: 1, m: 1 }); }
    s.glow = 0.3; s.milk = 1; s.snow = 9; s.path = 30; s.skirt = 13; s.core = [0, 0, 0, 400]; return s; } },
};
/* the front of a glacier: seracs in two ranks, a snow field on top; with falls: a frozen cascade in a notch */
function wall(s, falls) {
  const lip0 = 146, X = 262, top = x => { const e = 1 - Math.pow(Math.abs(x) / 300, 5); return (150 + 34 * Math.sin(x * 0.013 + s.seed) + 18 * Math.sin(x * 0.041 + 2)) * e; }, gap = x => falls ? smooth(34, 70, Math.abs(x - 14)) : 1;
  for (let k = 0; k < 15; k++) { const x = -X + (k + s.R(0.2, 0.8)) * X * 2 / 15; s.block({ c: [x, -96 + s.R(-14, 8), 0], a: [s.R(-0.12, 0.12), -0.04, 1], L: falls && Math.abs(x - 14) < 74 ? lip0 + s.R(-6, 8) : Math.max(40, top(x) * s.R(0.9, 1.16)), w: s.R(30, 48), e: s.R(0.9, 1.3), n: 5 + (k & 1), taper: 0.92, tip: s.R(0.3, 0.6), tips: 3 }); } // the body
  for (let k = 0; k < 24; k++) { const x = -X + (k + s.R(0.1, 0.9)) * X * 2 / 24, g = gap(x); if (g < 0.5) continue; s.block({ c: [x, -50 + s.R(-12, 12), 0], a: [s.R(-0.16, 0.16), s.R(-0.04, 0.12), 1], L: Math.max(24, top(x) * s.R(0.6, 1.08)), w: s.R(13, 26), e: s.R(1, 1.7), n: 5 + (k & 1), taper: s.R(0.66, 0.9), tip: s.R(0.7, 1.15), tips: 2 }); } // seracs
  for (let k = 0; k < 20; k++) { const x = s.R(-X, X), g = gap(x); if (g < 0.5) continue; s.block({ c: [x, -18 + s.R(-10, 12), 0], a: [s.R(-0.35, 0.35), s.R(0.05, 0.45), 1], L: top(x) * s.R(0.16, 0.5), w: s.R(9, 20), e: s.R(1, 1.6), n: 5, taper: 0.66, tip: 0.95, tips: 2 }); }
  for (let k = 0; k < 18; k++) { const x = s.R(-X * 0.95, X * 0.95); if (falls && Math.abs(x - 14) < 70) continue; const w = s.R(4, 11); s.block({ c: [x, s.R(4, 40), 0], a: [s.R(-0.6, 0.6), s.R(-0.6, 0.6), 1], L: w * s.R(0.9, 2), w, n: 5, taper: 0.8, tip: 0.8, sink: 5 }); } // fallen blocks
  if (falls) { const lip = 150; for (let k = 0; k < 44; k++) { const u = (k + s.R(0.1, 0.9)) / 44 * 2 - 1, x = 14 + u * 56, b = s.R(0, 1), y0 = -58 + b * 10 - 12 * u * u, y1 = -30 + b * 18 - 14 * u * u, r = s.R(3.6, 7.5), stop = b > 0.74 ? s.R(30, 84) : -6; // curtains of water that froze as they fell
      const P = [[x * 0.94, y0 - 34, lip + 9, r], [x, y0 + 10 + 6 * b, lip - 14, r]]; if (stop < 0) P.push([x + s.R(-3, 3), y1, 58, r * 1.1], [14 + (x - 14) * 1.1, y1 + 12, 16, r * 1.6], [14 + (x - 14) * 1.35, y1 + 34, -5, r * 1.7]); else P.push([x + s.R(-2, 2), y1 - 8, stop, 0.4]); s.chain(P, { k: 2.4, m: 8 }); } }
  s.glow = 0.6; s.milk = 0.8; s.snow = 5.5; s.path = 130; s.blend = 2.2; s.skirt = 15; s.core = [0, -60, 40, 420]; s.crack = 0.9; return s; }

/* ---------- shader ---------- */
const FM_FS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
uniform vec4 uP[${FM.MP}]; uniform vec4 uB[${FM.MB}]; uniform ivec4 uBI[${FM.MB}]; uniform vec4 uRA[${FM.MR}]; uniform vec4 uRB[${FM.MR}]; uniform vec4 uRM[${FM.MR}];
uniform ivec4 uN;    // blocks: ice end, all end; rods: ice end, all end
uniform vec4 uView;  // x0, v0, units per px, mode (0 sprite, 1 ground shadow)
uniform vec4 uA, uQ, uCore; // zmax, seed, snow, skirt | glow, milk, crack, path | centre and reach of the glow
uniform vec4 uWin; // a window without snow: centre, radius, strength
uniform vec4 uK; // kind, blend, absorption
uniform mat3 uM; uniform vec3 uO; // the ship's frame
uniform vec3 uL; uniform vec2 uSC; uniform sampler2D uTex;
float h31(vec3 p){ p = fract(p*vec3(0.1031,0.1030,0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y)*p.z); }
vec3 h33(vec3 p){ p = fract(p*vec3(0.1031,0.1030,0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx)*p.zyx); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); i += 200.0;
  return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a*vn(p); p = p*2.03 + 7.1; a *= 0.5; } return s/0.9375; }
float fb2(vec3 p){ return (vn(p)*2.0 + vn(p*2.03 + 7.1) + 0.5*vn(p*4.1 + 3.3))/3.5; }
vec2 wor(vec3 p){ vec3 i = floor(p), f = fract(p); vec2 d = vec2(9.0); for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){ vec3 g = vec3(x,y,z), q = g + h33(i + g + 200.0) - f; float e = dot(q,q); if (e < d.x) d = vec2(e, d.x); else if (e < d.y) d.y = e; } return sqrt(d); }
float smin(float a, float b, float k){ float h = max(k - abs(a-b), 0.0)/k; return min(a,b) - h*h*k*0.25; }
float smax(float a, float b, float k){ return -smin(-a,-b,k); }
float box(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b + r; return length(max(q,0.0)) + min(max(q.x,max(q.y,q.z)),0.0) - r; }
float rod(vec3 p, vec4 a, vec4 b){ vec3 v = b.xyz - a.xyz, w = p - a.xyz; float h = clamp(dot(w,v)/dot(v,v), 0.0, 1.0); return length(w - v*h) - mix(a.w, b.w, h); }
float blocks(vec3 p, int i0, int i1, float k, out float id){ float d = 1e9; id = 0.0; for (int i = i0; i < i1; i++){ vec4 b = uB[i]; float bb = length(p - b.xyz) - b.w; if (bb > d + k) continue; if (bb > 80.0) { d = min(d, bb); continue; } float e = -1e9; ivec4 r = uBI[i]; for (int j = r.x; j < r.y; j++) e = max(e, dot(uP[j].xyz, p) - uP[j].w); if (e < d) id = float(r.z); d = smin(d, e, k); } return d; }
float rods(vec3 p, int i0, int i1, float d, inout float id){ for (int i = i0; i < i1; i++){ vec4 a = uRA[i], b = uRB[i]; vec3 m = (a.xyz + b.xyz)*0.5; float bb = length(p - m) - length(b.xyz - a.xyz)*0.5 - max(a.w,b.w), k = uRM[i].y; if (bb > d + k) continue; if (bb > 80.0) { d = min(d, bb); continue; } float e = rod(p, a, b); if (e < d) id = uRM[i].x; d = smin(d, e, k); } return d; }

/* the bow section of a destroyer; its own frame: -x bow, +x the torn end, z up */
vec3 toShip(vec3 p){ return uM*(p - uO); }
float hullW(float x){ return mix(56.0, 7.0, pow(clamp((-x - 40.0)/175.0, 0.0, 1.0), 1.35)); }
float hull(vec3 q, float in_){ float w = hullW(q.x) - in_, h = mix(30.0, 15.0, smoothstep(-60.0, -215.0, q.x)) - in_; vec2 a = vec2(abs(q.y) - w, abs(q.z + 2.0) - h); float ch = (abs(q.y) - w + abs(q.z + 2.0) - h + 17.0)*0.7071; return max(max(max(a.x, a.y), ch), -q.x - 216.0 + in_)*0.93; }
vec2 shipD(vec3 p){ vec3 q = toShip(p); float bb = box(q - vec3(-15.0, 0.0, 14.0), vec3(215.0, 68.0, 92.0), 0.0); if (bb > (uView.w > 0.5 ? 70.0 : 20.0)) return vec2(bb, 2.0);
  float tear = q.x - 172.0 - 22.0*(vn(vec3(q.yz*0.05, 3.0)) - 0.5) - 16.0*(vn(vec3(q.yz*0.17, 9.0)) - 0.5), d = hull(q, 0.0); float m = 2.0;
  float gr = 1e9; { vec3 c = vec3(mod(q.x + 14.0, 28.0) - 14.0, q.y, q.z); gr = abs(c.x) - 0.7; } d = max(d, -max(gr, -d - 1.6)); // seams between the plates
  float cav = max(hull(q, 6.0), 96.0 - q.x); float ribs = min(abs(mod(q.x, 20.0) - 10.0) - 1.6, min(abs(mod(q.z + 3.0, 19.0) - 9.5) - 1.3, abs(q.y - 14.0) - 1.2)); ribs = max(ribs, hull(q, 5.0)); ribs = max(ribs, tear + 5.0 + 14.0*vn(q*0.1)); if (cav < 0.5) { d = max(d, -cav); } d = max(d, tear); if (ribs < d) { d = ribs; m = 6.0; }
  // armour belt, deck houses, bridge, guns, mast
  float e = max(box(q - vec3(-30.0, 0.0, -2.0), vec3(120.0, hullW(q.x) + 3.0, 6.0), 1.0), tear); if (e < d) { d = e; m = 2.5; }
  e = box(q - vec3(70.0, 0.0, 34.0), vec3(58.0, 34.0, 10.0), 2.0); e = min(e, box(q - vec3(62.0, 0.0, 50.0), vec3(38.0, 25.0, 9.0), 2.0)); { vec3 b = q - vec3(44.0, 0.0, 66.0); float w = box(b, vec3(20.0 , 31.0, 8.5), 2.0); w = max(w, (-b.x + b.z*0.5 - 17.0)*0.89); e = min(e, w); } e = max(e, tear + 8.0); if (e < d) { d = e; m = 2.0; }
  { vec3 b = q - vec3(-38.0, 0.0, 32.0); float t = max(length(b.xy) - 24.0 + max(b.z, 0.0)*0.7, abs(b.z - 3.0) - 9.0); vec3 g = b - vec3(-30.0, 0.0, 7.0); g.y = abs(g.y) - 8.0; t = min(t, max(length(g.yz) - 3.0 - 0.9*step(g.x, -22.0), abs(g.x) - 27.0)); vec3 b2 = q - vec3(-112.0, 0.0, 24.0); t = min(t, max(length(b2.xy) - 17.0 + max(b2.z, 0.0)*0.7, abs(b2.z - 3.0) - 8.0)); g = b2 - vec3(-22.0, 0.0, 6.0); g.y = abs(g.y) - 5.5; t = min(t, max(length(g.yz) - 2.2, abs(g.x) - 20.0)); if (t < d) { d = t; m = 2.0; } }
  { float t = max(length(q.xy - vec2(64.0, 0.0)) - 3.0 + (q.z - 70.0)*0.02, abs(q.z - 84.0) - 26.0); t = min(t, box(q - vec3(64.0, 0.0, 92.0), vec3(1.4, 17.0, 1.4), 0.4)); t = min(t, box(q - vec3(64.0, 0.0, 101.0), vec3(1.2, 10.0, 1.2), 0.4)); t = min(t, box(q - vec3(70.0, 10.0, 80.0), vec3(7.0, 2.0, 5.0), 1.0)); if (t < d) { d = t; m = 7.0; } }
  { vec3 c = vec3(mod(q.x, 23.0) - 11.5, abs(q.y) - hullW(q.x)*0.66, q.z - 29.0); float n = h31(vec3(floor(q.x/23.0), 3.0, 1.0)); float t = max(box(c, vec3(4.0 + 4.0*n, 3.0 + 4.0*n, 3.5), 0.8), max(-q.x - 150.0, q.x - 150.0)); if (t < d) { d = t; m = 2.2; } } // hatches and boxes on deck
  return vec2(d, m); }

/* the stone tower: hard and soft beds, cut through by the wind */
float towerD(vec3 p){ float z = p.z, H = 262.0; float bb = max(length(p.xy - vec2(4.0, 0.0)) - 66.0, z - H - 6.0); if (bb > (uView.w > 0.5 ? 70.0 : 16.0)) return bb;
  vec2 c = vec2(8.0*sin(z*0.017) + 3.0*sin(z*0.05), 4.0*sin(z*0.021 + 1.0)); vec2 q = p.xy - c; float a = atan(q.y, q.x);
  float r = 27.0 + 30.0*exp(-z/26.0) + 13.0*exp(-pow((z - 108.0)/40.0, 2.0)) - 5.0*exp(-pow((z - 196.0)/16.0, 2.0)) + 22.0*exp(-pow((z - 238.0)/19.0, 2.0));
  float zz = z + 5.0*vn(vec3(p.xy*0.035, 4.0)) + p.x*0.06; float b1 = vn(vec3(zz*0.085, 1.5, 2.5)), b2 = vn(vec3(zz*0.31, 7.5, 2.5)); r += 11.0*(b1 - 0.5) + 4.0*(smoothstep(0.35, 0.6, b2) - 0.5);
  r *= 1.0 + 0.10*sin(a*2.0 + 0.6) + 0.06*sin(a*3.0 + z*0.02) + 0.13*(vn(vec3(q*0.055, z*0.02)) - 0.5)*2.0; r -= 3.0*pow(1.0 - abs(2.0*vn(vec3(cos(a)*3.0, sin(a)*3.0, z*0.012)) - 1.0), 5.0);
  float d = (length(q*vec2(1.0, 1.1)) - r)*0.62; d = smax(d, (z - H - 5.0*(vn(vec3(p.xy*0.05, 1.0)) - 0.5)*2.0)*0.8, 7.0);
  vec2 e = vec2((p.x - 3.0 - 0.10*(z - 120.0))/(15.5 + 3.0*(vn(p*0.05) - 0.5)), (z - 124.0)/36.0); float eye = (length(e) - 1.0)*13.0; return smax(d, -eye, 6.0) + 0.9*(fbm(p*0.16) - 0.5)*2.0; }

float gI; float iceD(vec3 p){ float id; float d = blocks(p, 0, uN.x, uK.y, id); d = rods(p, 0, uN.z, d, id); gI = id; if (d < 6.0) { float w = vn(p*0.045 + uA.y); d += 2.6*(w - 0.5) + 0.9*(vn(p*vec3(0.16,0.16,0.10) + 9.0) - 0.5); } return d; }
vec2 solidD(vec3 p){ float id = 0.0; float d = 1e9; if (uN.y > uN.x) d = blocks(p, uN.x, uN.y, 1.0, id); if (uN.w > uN.z) d = rods(p, uN.z, uN.w, d, id);
  if (uK.x == 1.0) { vec2 s = shipD(p); if (s.x < d) { d = s.x; id = s.y; } } else if (uK.x == 2.0) { float t = towerD(p); if (t < d) { d = t; id = 1.0; } } else if (d < 5.0 && id >= 3.0 && id < 4.0) d += 1.1*(fbm(p*vec3(0.2,0.2,0.09)) - 0.5)*2.0; return vec2(d, id); }
float base(vec3 p){ return min(iceD(p), solidD(p).x); }
float winM(vec3 p){ return mix(1.0, smoothstep(0.78, 1.12, length((p.xy - uWin.xy)*vec2(1.0, 1.15))/uWin.z + 0.5*(fbm(p*0.045 + 3.0) - 0.5)), uWin.w); }
float snowH(vec3 p){ return uA.z*winM(p)*(0.45 + 1.1*vn(vec3(p.xy*0.028, 5.0 + p.z*0.012))); }
float gB;
float snowD(vec3 p){ gB = base(p); float d; if (gB > uA.z*1.6 + 2.0) d = gB - uA.z*0.9; else { float h = snowH(p); d = base(p - vec3(0,0,h)) + h*0.52 + 1.2*(1.0 - min(1.0, h/(uA.z*0.3))) + 0.5*(vn(p*0.22) - 0.5); }
  if (p.z < uA.w*1.7 + 6.0) { float b = base(vec3(p.xy, 7.0)), n = vn(vec3(p.xy*0.03, 2.0)), w = 0.5 + 0.5*dot(normalize(p.xy + 0.01), vec2(0.969, 0.247)); float h = uA.w*(0.5 + 0.9*n)*(0.7 + 0.5*w)*smoothstep(34.0*(0.7 + 0.6*n)*(0.8 + 0.5*w), -2.0, b) - 1.2; d = smin(d, (p.z - h)*0.8, 5.0); } return d; }
float map(vec3 p){ float s = snowD(p); return min(s, gB); }
float shadow(vec3 ro, float k, float t0){ float res = 1.0, t = t0; for (int i = 0; i < 100; i++){ if (i > 43 && uView.w < 0.5) break; vec3 p = ro + uL*t; if (p.z > uA.x) break; float h = base(p); res = min(res, k*h/t); if (res < 0.004) break; t += clamp(h*0.85, 1.0, 26.0); } res = clamp(res, 0.0, 1.0); return res*res*(3.0 - 2.0*res); }
float occl(vec3 p, vec3 n){ float oc = 0.0, s = 1.0, w = 0.0; float hs[5] = float[5](1.5, 4.0, 9.0, 20.0, 40.0); for (int i = 0; i < 5; i++){ float h = hs[i]; vec3 q = p + n*h; oc += clamp((h - min(base(q), q.z + 1.0))/h, 0.0, 1.0)*s; w += s; s *= 0.8; } return clamp(1.0 - 1.1*oc/w, 0.0, 1.0); }

const vec3 KEY = vec3(1.0, 0.95, 0.86)*1.6, SKY = vec3(0.58, 0.70, 0.92), BNC = vec3(0.44, 0.52, 0.66), SNOW = vec3(0.36, 0.394, 0.458);
vec3 light(vec3 alb, vec3 n, float sh, float ao, float wrap, float hz){ float nl = dot(n, uL), nd = max(0.0, (nl + wrap)/(1.0 + wrap)); return alb*(KEY*nd*sh + SKY*0.66*ao*(0.42 + 0.58*max(0.0, n.z)) + BNC*0.5*ao*max(0.0, 1.0 - n.z)*(1.0 - 0.5*hz)); }
vec3 tri(vec3 p, vec3 n, float s){ vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; vec3 q = p/s; return texture(uTex, vec2(q.x, -q.z)).rgb*w.y + texture(uTex, vec2(q.y, -q.z)).rgb*w.x + texture(uTex, q.xy).rgb*w.z; }
vec3 env(vec3 r){ float c = fbm(vec3(r.xy/(abs(r.z) + 0.35)*1.6, 4.0)); return mix(vec3(0.16, 0.20, 0.27), vec3(0.50, 0.62, 0.80), smoothstep(-0.25, 0.75, r.z))*(0.55 + 0.9*c) + vec3(1.0, 0.95, 0.85)*1.3*pow(max(dot(r, uL), 0.0), 24.0); }

/* what the solid things are made of */
void mat(vec3 P, vec3 n0, float id, float cu, inout vec3 n, out vec3 alb, out float rgh, out vec3 emi){ emi = vec3(0.0); float m1 = fbm(P*0.05 + 11.0), m2 = fbm(P*0.3 + 31.0), edge = smoothstep(0.15, 0.9, cu), crease = smoothstep(0.0, -0.8, cu); rgh = 0.7; alb = vec3(0.1);
  if (id < 1.5) { vec3 t = tri(P, n0, 170.0), t2 = tri(P*1.0 + 40.0, n0, 61.0); float zz = P.z + 5.0*vn(vec3(P.xy*0.035, 4.0)) + P.x*0.06, bd = vn(vec3(zz*0.13, 3.5, 8.5)); float l = dot(t, vec3(0.33)); vec3 st = mix(vec3(0.062, 0.066, 0.078), vec3(0.135, 0.122, 0.116), smoothstep(0.3, 0.75, bd)); alb = st*(0.35 + l*4.2)*(0.7 + dot(t2, vec3(0.33))*2.0)*(0.75 + 0.5*m1)*(1.0 + 0.7*edge)*(1.0 - 0.55*crease); rgh = 0.75;
    float hd = (l - dot(tri(P + vec3(1.2,0.8,-1.2)*0.6, n0, 170.0), vec3(0.33)))*7.0; n = normalize(n + (uL - n*dot(uL, n))*clamp(hd, -0.5, 0.5)); }
  else if (id < 3.0) { vec3 q = toShip(P); vec2 pl = vec2(q.x, abs(q.y) > hullW(q.x) - 4.0 ? q.z : q.y); vec2 c = floor(pl/vec2(28.0, 17.0) + vec2(0.5, 0.0)); float pn = h31(vec3(c, 3.0)); vec2 f = abs(fract(pl/vec2(28.0, 17.0) + vec2(0.5, 0.0)) - 0.5); float seam = smoothstep(0.485, 0.497, max(f.x, f.y*0.985));
    alb = mix(vec3(0.075, 0.085, 0.100), vec3(0.125, 0.135, 0.150), pn)*(0.75 + 0.5*m1); if (id > 2.4) alb *= 0.62; float ya = step(abs(q.x + 74.0 + q.y*0.35), 7.5) + step(abs(q.x + 92.0 + q.y*0.35), 3.0); alb = mix(alb, vec3(0.42, 0.27, 0.035)*(0.7 + 0.6*m2), min(ya, 1.0)*step(id, 2.1)*smoothstep(0.32, 0.45, m2 + 0.2*m1)); // the fleet's yellow bands
    float burn = smoothstep(105.0, 170.0, q.x + 40.0*(m1 - 0.5)); alb = mix(alb, vec3(0.022, 0.02, 0.02), burn*0.8); float rust = smoothstep(0.55, 0.72, fbm(vec3(q.x*0.12, q.y*0.12, q.z*0.03) + 3.0))*0.6; alb = mix(alb, vec3(0.13, 0.062, 0.030)*(0.6 + 0.8*m2), rust); alb = mix(alb, vec3(0.30, 0.31, 0.33), edge*0.55*(1.0 - burn)); alb *= (1.0 - 0.75*seam)*(1.0 - 0.6*crease); rgh = mix(0.42, 0.8, max(rust, burn)) + 0.2*(m2 - 0.5);
    vec3 b = q - vec3(44.0, 0.0, 66.0); if (abs(b.y) < 28.0 && b.x < -8.0 && abs(b.z - 1.5) < 3.4 && fract(b.y/8.0) > 0.12) { alb = vec3(0.012, 0.016, 0.02); rgh = 0.12; } }
  else if (id < 4.0) { float h = pow(1.0 - abs(2.0*vn(P*vec3(0.5,0.5,0.16)) - 1.0), 2.0); alb = mix(vec3(0.085, 0.045, 0.028), vec3(0.30, 0.17, 0.095), h*0.7 + 0.3*m1)*(0.7 + 0.6*m2); rgh = 0.8; } // hide with matted wool
  else if (id < 5.0) { alb = mix(vec3(0.085, 0.075, 0.07), vec3(0.24, 0.21, 0.17), edge)*(0.7 + 0.6*m2); rgh = 0.5; }
  else if (id < 6.0) { alb = vec3(0.46, 0.39, 0.28)*(0.65 + 0.6*m2)*(1.0 - 0.3*crease); rgh = 0.3; } // ivory
  else if (id < 6.5) { alb = vec3(0.05, 0.048, 0.05)*(0.6 + 0.8*m2) + vec3(0.12, 0.06, 0.03)*edge; rgh = 0.7; } else { alb = vec3(0.09, 0.095, 0.105)*(0.7 + 0.6*m2); rgh = 0.5; } }

vec3 grad(vec3 P, float e, int w){ vec2 k = vec2(1.0, -1.0); vec3 g = vec3(0.0); for (int i = 0; i < 4; i++){ vec3 s = i == 0 ? k.xyy : i == 1 ? k.yyx : i == 2 ? k.yxy : k.xxx; vec3 q = P + s*e; g += s*(w == 0 ? iceD(q) : w == 1 ? solidD(q).x : snowD(q)); } return normalize(g); }

/* one ray through the ice. Returns light coming out; T = what is let through; E = its own glow */
vec3 through(vec3 P, vec3 n, vec3 I, float jit, out vec3 T, out vec3 E){ vec3 R = refract(I, n, 1.0/1.31); vec3 C = vec3(0.0); T = vec3(1.0); E = vec3(0.0);
  vec3 SG = vec3(0.036, 0.0105, 0.0055)*uK.z; float N = 56.0, ds = uQ.w/N, t = ds*(0.25 + jit); 
  float ct[12]; float cw[12]; vec3 cn[12]; for (int i = 0; i < 12; i++){ float fi = float(i) + uA.y*7.0; vec3 r1 = h33(vec3(fi, 3.0, 7.0)), r2 = h33(vec3(fi, 11.0, 1.0)); int bi = int(r2.z*float(max(uN.x, 1))); vec4 b = uB[min(bi, max(uN.x - 1, 0))]; vec3 c = b.xyz + (r1 - 0.5)*b.w*vec3(0.9, 0.9, 1.3), m = normalize(vec3(r2.x - 0.5, r2.y - 0.5, (r1.z - 0.5)*1.3)); // healed fractures: discs somewhere in the body
    float q = dot(m, R), tt = abs(q) < 0.03 ? -1.0 : dot(m, c - P)/q; ct[i] = tt; cn[i] = m; cw[i] = 0.0; if (tt > 0.0 && tt < uQ.w) { vec3 X = P + R*tt; float rr = length(X - c)/(b.w*(0.45 + 0.35*r1.x)) + 0.55*(fbm(X*0.05 + fi) - 0.5); float a = smoothstep(1.0, 0.93, rr); if (a > 0.0) { float fe = pow(1.0 - abs(2.0*fbm(X*0.09 + fi*3.0) - 1.0), 3.0); cw[i] = a*(0.10 + 0.55*fe + 0.65*smoothstep(0.82, 0.97, rr))*uQ.z; } } }
  float prev = 0.0; for (int i = 0; i < 56; i++){ vec3 q = P + R*t; float di = iceD(q); if (di > 0.6 && t > 3.0) break; if (q.z < -2.0) { C += T*SNOW*0.30*vec3(0.55, 0.85, 1.0); T *= 0.0; break; }
    vec2 so = uK.w > 0.0 ? solidD(q) : vec2(99.0, 0.0); if (so.x < 0.25) { vec3 sn = grad(q, 0.6, 1), alb, em, nn = sn; float rg; mat(q, sn, so.y, 0.0, nn, alb, rg, em); float dep = max(-di, 0.0); vec3 Ls = exp(-SG*(dep*1.3 + 6.0)); float r = pow(1.0 - max(dot(nn, -R), 0.0), 2.0); C += T*(alb*(KEY*max(dot(nn, uL)*0.8 + 0.2, 0.0)*Ls*0.9 + SKY*0.8*Ls*(0.6 + 0.4*nn.z)) + vec3(0.03, 0.09, 0.13)*r*Ls); T = vec3(0.0); break; }
    float st = min(ds, max(so.x, 0.4)), dep = max(-di, 0.0), v = fb2(q*vec3(0.03, 0.03, 0.017) + uA.y), mk = smoothstep(0.52, 0.78, v)*0.9 + 0.07, bub = smoothstep(0.80, 0.97, vn(q*vec3(0.75, 0.75, 0.13)))*smoothstep(0.45, 0.7, vn(q*0.05 + 60.0)); mk = (mk + bub*1.6)*uQ.y;
    vec3 Ls = exp(-SG*dep*1.5), La = exp(-SG*dep*0.8); float dust = smoothstep(0.62, 0.80, vn(vec3(q.xy*0.012, (q.z + 0.16*q.x)*0.11)))*0.5; float sc = (0.0042 + 0.030*mk)*st;
    vec3 src = KEY*0.62*Ls + SKY*0.62*La; C += T*src*sc*vec3(0.86, 0.96, 1.0); vec3 g = vec3(0.012, 0.20, 0.42)*uQ.x*0.0105*st*smoothstep(uCore.w, uCore.w*0.15, length(q - uCore.xyz))*smoothstep(1.0, 16.0, dep)*(0.6 + 0.8*v); E += T*g; T *= exp(-(SG*(1.0 + 1.5*dust) + 0.012*mk)*st);
    for (int j = 0; j < 12; j++) if (cw[j] > 0.0 && ct[j] > prev && ct[j] <= t) { float w = cw[j], sp = pow(abs(dot(reflect(R, cn[j]), uL)), 14.0); C += T*w*(Ls*KEY*(0.22 + 0.9*sp) + La*SKY*0.30); T *= 1.0 - 0.72*w; }
    prev = t; t += st; if (max(T.b, T.g) < 0.02) break; }
  if (t >= uQ.w - ds*1.5) { C += T*vec3(0.035, 0.12, 0.19); T *= 0.12; } return C; }

void main(){ vec2 px = gl_FragCoord.xy, uv = uView.xy + px*uView.z; o0 = o1 = o2 = vec4(0.0);
  if (uView.w > 0.5) { vec3 g = vec3(uv, 0.5); float s = 1.0 - shadow(g, 7.0, 1.5), oc = 0.0, w = 0.0, k = 1.0, dn = 1.0; if (s > 0.01 && uK.x == 0.0) { float t = 3.0; float in_ = 0.0; for (int i = 0; i < 40; i++){ vec3 p = g + uL*t; if (p.z > uA.x) break; if (solidD(p).x < 0.0) { in_ = 99.0; break; } in_ += iceD(p) < 0.0 ? 6.0 : 0.0; t += 6.0; } dn = mix(0.42, 1.0, 1.0 - exp(-in_*0.022)); } // ice lets some light through
    for (int i = 0; i < 6; i++){ float h = 1.6*pow(1.8, float(i)); oc += k*clamp((h - base(g + vec3(0,0,h)))/h, 0.0, 1.0); w += k; k *= 0.8; } o0 = vec4(1.0 - (1.0 - 0.64*s*dn)*(1.0 - 0.62*pow(clamp(oc/w*1.3, 0.0, 1.0), 1.1))); return; }
  vec3 V = vec3(0.0, uSC.y, uSC.x); float zt = uA.x; vec3 ro = vec3(uv.x, (uv.y + zt*uSC.y)/uSC.x, zt); float t = 1e9, d = 1.0, tG = zt/uSC.x; bool hit = false; vec3 P = ro;
  t = max(0.0, tG - (uA.w*1.7 + 6.0)/uSC.x); { float rad = uA.z*1.6 + 6.0; for (int i = 0; i < uN.y; i++) { vec3 w = uB[i].xyz - ro; float b = dot(w, -V), q = dot(w, w) - b*b, R = uB[i].w + rad; if (q < R*R) t = min(t, b - sqrt(R*R - q)); } for (int i = 0; i < uN.w; i++) { vec4 a = uRA[i], e = uRB[i]; vec3 w = (a.xyz + e.xyz)*0.5 - ro; float b = dot(w, -V), q = dot(w, w) - b*b, R = length(e.xyz - a.xyz)*0.5 + max(a.w, e.w) + rad; if (q < R*R) t = min(t, b - sqrt(R*R - q)); } if (uK.x > 0.0) t = 0.0; t = max(t, 0.0); }
  for (int i = 0; i < 230; i++){ P = ro - V*t; if (t > tG) break; d = map(P); if (d < 0.06) { hit = true; break; } t += d*0.8; } if (!hit) return;
  float sD = snowD(P), iD = iceD(P), iI = gI; vec2 so = solidD(P); float jit = h31(vec3(px, 1.0));
  float zN = clamp(P.z/uA.x, 0.0, 1.0); vec3 col, E = vec3(0.0), n; float A = 1.0;
  if (sD <= min(iD, so.x) + 0.04) { n = grad(P, 0.7, 2); float r0 = fbm(P*0.5), gx = fbm((P + vec3(0.5,0,0))*0.5) - r0, gy = fbm((P + vec3(0,0.5,0))*0.5) - r0; n = normalize(n - vec3(gx, gy, 0.0)*0.9); float sh = shadow(P + n*1.2, 9.0, 1.5), ao = occl(P, n); vec3 alb = SNOW*(0.93 + 0.14*fbm(P*0.25)); float thin = exp(-max(iD, 0.0)*0.5);
    col = light(alb, n, mix(sh, 1.0, 0.06), ao, 0.28, zN) + SNOW*vec3(0.10, 0.36, 0.62)*(1.0 - sh)*0.16*thin; col += step(0.9965, h31(floor(P*2.2)))*0.35*sh; E = vec3(0.01, 0.10, 0.20)*uQ.x*0.05*thin*smoothstep(uCore.w, 0.0, length(P - uCore.xyz)); A = smoothstep(0.0, 4.5, P.z + 3.0*(fbm(P*0.1) - 0.5)); }
  else if (so.x < iD) { vec3 n0 = grad(P, 0.45, 1), alb, em; n = n0; float ce = 1.6, cu = 0.0; { vec3 t1 = normalize(cross(n0, abs(n0.x) < 0.9 ? vec3(1,0,0) : vec3(0,1,0))), t2 = cross(n0, t1); cu = (solidD(P+t1*ce).x + solidD(P-t1*ce).x + solidD(P+t2*ce).x + solidD(P-t2*ce).x - 4.0*so.x)/ce; } float rg; mat(P, n0, so.y, cu, n, alb, rg, em); float b0 = fbm(P*0.7), bx = fbm(P*0.7 + vec3(0.35,0,0)) - b0, by = fbm(P*0.7 + vec3(0,0.35,0)) - b0, bz = fbm(P*0.7 + vec3(0,0,0.35)) - b0; if (so.y < 1.5) n = normalize(n - vec3(bx,by,bz)*2.2);
    float sh = shadow(P + n0*1.2, 11.0, 1.5), ao = occl(P, n0), rime = smoothstep(0.1, 0.9, -n0.x*0.9 + 0.3*n0.z + (fbm(P*0.35) - 0.5)*1.6)*smoothstep(0.42, 0.62, fbm(P*0.12 + 70.0))*0.75; rime = max(rime, smoothstep(0.35, 0.75, n0.z + (fbm(P*0.28 + 9.0) - 0.5)*0.9)*0.85); if (so.y > 1.5 && so.y < 3.0) rime *= 0.25 + 0.75*smoothstep(0.48, 0.60, fbm(P*0.035 + 20.0)); alb = mix(alb, SNOW*0.9, rime); rg = mix(rg, 0.9, rime);
    col = light(alb, n, sh, ao, 0.0, zN); vec3 HV = normalize(uL + V); float nh = max(dot(n, HV), 0.0), a2 = pow(max(rg, 0.1), 4.0), D = a2/(3.14159*pow(nh*nh*(a2 - 1.0) + 1.0, 2.0)); col += KEY*min(D*0.02, 0.8)*max(dot(n, uL), 0.0)*sh; float fr = 0.05 + 0.5*pow(1.0 - max(dot(n, V), 0.0), 4.0); col += env(reflect(-V, n))*fr*pow(1.0 - rg, 1.3)*1.6*ao; }
  else { vec3 n0 = grad(P, 0.5, 0); float ce = 1.7, c0 = iD, cu; { vec3 t1 = normalize(cross(n0, abs(n0.x) < 0.9 ? vec3(1,0,0) : vec3(0,1,0))), t2 = cross(n0, t1); cu = (iceD(P+t1*ce) + iceD(P-t1*ce) + iceD(P+t2*ce) + iceD(P-t2*ce) - 4.0*c0)/ce; }
    float w0 = wor(P*vec3(0.12,0.12,0.075)).x, wx = wor((P + vec3(0.6,0,0))*vec3(0.12,0.12,0.075)).x - w0, wy = wor((P + vec3(0,0.6,0))*vec3(0.12,0.12,0.075)).x - w0, wz = wor((P + vec3(0,0,0.6))*vec3(0.12,0.12,0.075)).x - w0; float b0 = fbm(P*0.35), bx = fbm(P*0.35 + vec3(0.2,0,0)) - b0, by = fbm(P*0.35 + vec3(0,0.2,0)) - b0, bz = fbm(P*0.35 + vec3(0,0,0.2)) - b0; // scalloped by the wind
    n = normalize(n0 + (vec3(wx,wy,wz)*1.5 - vec3(bx,by,bz)*0.8)); float sh = shadow(P + n0*1.4, 10.0, 2.0), ao = occl(P, n0), m2 = fbm(P*0.16 + 5.0), m3 = fbm(P*0.6 + 25.0);
    vec3 T, Ei; vec3 I = through(P - n0*0.3, n, -V, jit, T, Ei); if (uK.w == 0.0) I = max(I, (1.0 - T)*vec3(0.055, 0.13, 0.185)); I *= 0.72 + 0.4*ao; float edge = smoothstep(0.22, 1.0, cu)*(0.55 + 0.7*m3);
    float fr = clamp(edge*0.75 + smoothstep(0.50, 0.72, m2 + 0.22*m3 - 0.1 + 0.16*n0.z - 0.14*n0.x)*0.55 + smoothstep(16.0, 0.0, P.z)*0.45*m3, 0.0, 0.92)*mix(0.3, 1.0, winM(P)); // hoar frost: on arrises, in patches, at the foot
    float ndv = max(dot(n, V), 0.0), F = 0.035 + 0.965*pow(1.0 - ndv, 5.0); vec3 rf = env(reflect(-V, n))*min(F*1.5 + 0.02, 0.75)*(0.35 + 0.65*ao); vec3 HV = normalize(uL + V); float nh = max(dot(n, HV), 0.0); rf += KEY*sh*(pow(nh, 260.0)*1.6 + pow(nh, 40.0)*0.10);
    float fl = step(7.5, iI), sk = vn(vec3(P.xy*0.42, P.z*0.035)), s2 = vn(vec3(P.xy*0.9 + 9.0, P.z*0.11)); vec3 fa = mix(vec3(0.37, 0.43, 0.48), mix(vec3(0.10, 0.27, 0.40), vec3(0.42, 0.50, 0.56), smoothstep(0.30, 0.72, sk*0.65 + s2*0.35 + 0.25*n0.y - 0.12)), fl); fr = max(fr, fl*0.86); Ei = max(Ei, fl*vec3(0.008, 0.11, 0.22)*uQ.x*(1.0 - sk)*(0.25 + 0.75*ao)*2.5); vec3 fc = light(fa, n, max(sh, 0.12), ao, 0.4, zN); vec3 c = I + rf; col = mix(c, fc, fr); E = Ei*(1.0 - fr*0.75); float a = 1.0 - clamp(T.g, 0.0, 1.0)*(1.0 - fr); A = clamp(max(a, 0.50), 0.0, 1.0); col += T*(1.0 - fr)*vec3(0.15, 0.25, 0.31)*(0.45 + 0.55*ao); col += max(T.b - T.g, 0.0)*vec3(0.10, 0.22, 0.30)*(1.0 - fr); col /= mix(1.0, A, 0.55); if (P.z < 3.0) A *= smoothstep(-0.5, 3.0, P.z); }
  o0 = vec4(col + E*0.42, A); o1 = vec4(n, max(P.z, 0.0)); o2 = vec4(E, 1.0); }`;

const FG = {};
async function fmSetup(w, h) {
  if (!FG.gl) { const c = document.createElement('canvas'); c.width = c.height = 16; const gl = FG.gl = c.getContext('webgl2', { antialias: false }); gl.getExtension('EXT_color_buffer_float'); gl.getExtension('OES_texture_float_linear');
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const p = FG.p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main(){ gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FM_FS)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link');
    FG.u = n => gl.getUniformLocation(p, n); gl.bindVertexArray(gl.createVertexArray());
    const r = await fetch('/m-fr-wall.webp'), b = await createImageBitmap(await (r.ok ? r : await fetch('/painted/m-fr-wall.webp')).blob()); FG.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, FG.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D); }
  const gl = FG.gl; if (FG.w !== w || FG.h !== h) { if (FG.fb) { gl.deleteFramebuffer(FG.fb); FG.t.forEach(t => gl.deleteTexture(t)); } FG.fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, FG.fb); gl.activeTexture(gl.TEXTURE1); FG.t = [0, 1, 2].map(i => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, w, h); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); return t; }); gl.drawBuffers([0, 1, 2].map(i => gl.COLOR_ATTACHMENT0 + i)); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, FG.tex); FG.w = w; FG.h = h; }
  return gl; }
function shipM(q) { const [cy, sy, cp, sp, cr, sr] = [Math.cos(q.yaw), Math.sin(q.yaw), Math.cos(q.pitch), Math.sin(q.pitch), Math.cos(q.roll), Math.sin(q.roll)], mul = (A, B) => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j])); return mul([[1, 0, 0], [0, cr, -sr], [0, sr, cr]], mul([[cp, 0, -sp], [0, 1, 0], [sp, 0, cp]], [[cy, sy, 0], [-sy, cy, 0], [0, 0, 1]])); } // world -> ship (rows)
async function fmRender(s, w, h, view, mode) {
  const gl = await fmSetup(w, h), U = FG.u; gl.useProgram(FG.p); gl.viewport(0, 0, w, h); const B = [...s.I, ...s.S], R = [...s.IR, ...s.SR], P = [], BI = []; for (const b of B) { BI.push(P.length, P.length + b.P.length, b.m, 0); P.push(...b.P); }
  if (B.length > FM.MB || P.length > FM.MP || R.length > FM.MR) throw new Error(`too much: ${B.length} blocks ${P.length} planes ${R.length} rods`);
  if (P.length) { gl.uniform4fv(U('uP'), new Float32Array(P.flat())); gl.uniform4fv(U('uB'), new Float32Array(B.flatMap(b => b.b))); gl.uniform4iv(U('uBI'), new Int32Array(BI)); }
  if (R.length) { gl.uniform4fv(U('uRA'), new Float32Array(R.flatMap(r => [...r.a, r.ra]))); gl.uniform4fv(U('uRB'), new Float32Array(R.flatMap(r => [...r.b, r.rb]))); gl.uniform4fv(U('uRM'), new Float32Array(R.flatMap(r => [r.m, r.k, 0, 0]))); }
  gl.uniform4i(U('uN'), s.I.length, B.length, s.IR.length, R.length); gl.uniform4f(U('uView'), view.x0, view.y0, view.u, mode); gl.uniform4f(U('uA'), s.top, s.seed, s.snow, s.skirt); gl.uniform4f(U('uQ'), s.glow, s.milk, s.crack, s.path); gl.uniform4f(U('uCore'), ...s.core); gl.uniform4f(U('uWin'), ...s.win); gl.uniform4f(U('uK'), s.kind, s.blend, s.abs, s.S.length + s.SR.length + s.kind);
  if (s.ship) { const M = shipM(s.ship); gl.uniformMatrix3fv(U('uM'), true, new Float32Array(M.flat())); gl.uniform3f(U('uO'), ...s.ship.at); }
  gl.uniform3f(U('uL'), ...SUN25); gl.uniform2f(U('uSC'), T25.S, T25.C); gl.uniform1i(U('uTex'), 0);
  gl.enable(gl.SCISSOR_TEST); const T = 128, one = new Float32Array(4); const t0 = performance.now(); for (let y = 0; y < h; y += T) { if (y === T) FG.t1 = performance.now() - t0; for (let x = 0; x < w; x += T) { gl.scissor(x, y, T, T); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.FLOAT, one); } await new Promise(r => setTimeout(r)); } gl.disable(gl.SCISSOR_TEST); console.log('mode', mode, w, h, ((performance.now() - t0) / 1000).toFixed(1), 's, first row', (FG.t1 / 1000 || 0).toFixed(1)); const er = gl.getError(); if (er) throw new Error('gl ' + er);
  return Array.from({ length: mode ? 1 : 3 }, (_, k) => { const a = new Float32Array(w * h * 4); gl.readBuffer(gl.COLOR_ATTACHMENT0 + k); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, a); return a; }); }

async function bakeMark(name, ss, k, o) {
  const D = MARKS[name], s = D.make(), t0 = performance.now(), ppu = D.ppu * k, [x0, v0, x1, v1] = D.box, W = Math.round((x1 - x0) * ppu / 8) * 8, HH = Math.round((v1 - v0) * ppu / 8) * 8, [bi, bn] = (o.band || '0/1').split('/').map(Number), joined = +(o.join || 0), PAD = bn > 1 ? 16 : 0, Y0 = Math.max(0, Math.round(HH * bi / bn) - PAD), Y1 = Math.min(HH, Math.round(HH * (bi + 1) / bn) + PAD), H = joined ? 8 : Y1 - Y0, w = W * ss, h = H * ss; s.top = Math.max(D.zs, 60) + 4;
  const [c, n, e] = await fmRender(s, w, h, { x0, y0: v0 + Y0 / ppu, u: 1 / (ppu * ss) }, 0), N = w * h, G = { w, h, rgb: new Float32Array(N * 3), nrm: new Float32Array(N * 3), wz: new Float32Array(N), id: new Uint8Array(N), emi: new Float32Array(N * 3) }, fade = new Float32Array(N); let top = 0, edge = 0;
  for (let i = 0; i < N; i++) { const a = c[i * 4 + 3]; if (a < 0.004) continue; G.id[i] = 1; fade[i] = a; for (let q = 0; q < 3; q++) { G.rgb[i * 3 + q] = c[i * 4 + q]; G.nrm[i * 3 + q] = n[i * 4 + q]; G.emi[i * 3 + q] = e[i * 4 + q]; } G.wz[i] = n[i * 4 + 3]; top = Math.max(top, G.wz[i]); const x = i % w, y = (i / w) | 0; if (a > 0.2 && (x < 2 || y < 2 || x > w - 3 || (y > h - 3 && Y1 === HH))) edge++; }
  if (edge) console.log(`WARNING ${name}: ${edge} px touch the cell edge`);
  const M = maps25(G, ss, D.zs, i => fade[i] > 0.4), body = resolveG(G, ss, { fadeMap: fade }), put = q => { const a = canvas(q.w, q.h); putCell(a.getContext('2d'), q, 0, 0); return a; }, shr = (a, f) => { const b = canvas(Math.round(W * f), Math.round(HH * f)), g = b.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(a, 0, 0, b.width, b.height); return b; };
  let L4 = [put(body), put(M.nrm), put(M.hgt), put(emiResolve(G, ss, 1.6))]; if (bn > 1) { for (const q of [0, 1, 2, 3]) await saveCanvas(`_band-${name}-${bi}-${q}.png`, L4[q]); console.log('band', bi, bn, ((performance.now() - t0) / 1000).toFixed(1)); return; }
  if (joined) { const n = joined; L4 = [0, 1, 2, 3].map(() => canvas(W, HH)); for (let b = 0; b < n; b++) for (let q = 0; q < 4; q++) { const im = await createImageBitmap(await (await fetch(`/prev/_band-${name}-${b}-${q}.png`)).blob()), a = Math.round(HH * b / n), e = Math.round(HH * (b + 1) / n), y = Math.max(0, a - 16); const f = im.width / W; L4[q].getContext('2d').drawImage(im, 0, (a - y) * f, im.width, (e - a) * f, 0, a, W, e - a); } }
  const cc = L4[0];
  const sh = { x0: x0 - 10, y0: -Math.round(D.zs * 0.42 + 130), w: Math.round((x1 - x0) + 30 + D.zs * 0.62), h: 0, px: 1 }; if (D.sy) sh.y0 = -D.sy; sh.h = Math.round(-sh.y0 + 110); const S2 = 2, sr = await fmRender(s, sh.w * S2, sh.h * S2, { x0: sh.x0, y0: sh.y0, u: 1 / S2 }, 1), sc = canvas(sh.w, sh.h), si = new ImageData(sh.w, sh.h); let se = 0;
  for (let y = 0; y < sh.h; y++) for (let x = 0; x < sh.w; x++) { let a = 0; for (let q = 0; q < S2; q++) for (let p = 0; p < S2; p++) a += sr[0][((y * S2 + q) * sh.w * S2 + x * S2 + p) * 4]; a /= S2 * S2; const ed = Math.min(x, y, sh.w - 1 - x, sh.h - 1 - y); if (ed < 1 && a > 0.12) se++; si.data[(y * sh.w + x) * 4 + 3] = 255 * a * smooth(0, 6, ed); } { const raw = canvas(sh.w, sh.h); raw.getContext('2d').putImageData(si, 0, 0); const q = sc.getContext('2d'); q.filter = 'blur(2.6px)'; q.drawImage(raw, 0, 0); q.filter = 'none'; } if (se) console.log(`note ${name}: shadow reaches the cell edge (${se} px)`);
  const g = shr(L4[3], 0.25);
  // preview on snow, day and night
  const pv = canvas(W * 2, HH), pg = pv.getContext('2d'); for (const [j, bg] of [[0, '#8f98a8'], [1, '#8f98a8']]) { pg.save(); pg.beginPath(); pg.rect(j * W, 0, W, HH); pg.clip(); pg.translate(j * W, 0); pg.fillStyle = bg; pg.fillRect(0, 0, W, HH); pg.drawImage(sc, (sh.x0 - x0) * ppu, (sh.y0 * T25.S - v0) * ppu, sh.w * ppu, sh.h * T25.S * ppu); pg.drawImage(cc, 0, 0); if (j) { pg.globalCompositeOperation = 'multiply'; pg.fillStyle = '#2c3a66'; pg.fillRect(0, 0, W, HH); pg.globalCompositeOperation = 'lighter'; pg.drawImage(g, 0, 0, W, HH); } pg.fillStyle = '#e33'; pg.globalCompositeOperation = 'source-over'; pg.fillRect(-x0 * ppu - 2, -v0 * ppu - 2, 4, 4); pg.restore(); }
  await saveCanvas(`_${name}.png`, pv);
  const meta = { cell: [W, HH], ppu: D.ppu, ax: +(-x0 * ppu).toFixed(1), ay: +(-v0 * ppu).toFixed(1), r: D.r, top: Math.round(D.tp || top), zs: D.zs, s: [sh.w, sh.h, 1, -sh.x0, -sh.y0] };
  if (s.ship) { const M3 = shipM(s.ship), l = [64, 0, 112]; meta.lamp = [0, 1, 2].map(j => +(s.ship.at[j] + M3[0][j] * l[0] + M3[1][j] * l[1] + M3[2][j] * l[2]).toFixed(1)); }
  if (k === 1 && !o.nosave) { const f = 'lm-fr-' + name; await saveCanvas(f + '.webp', cc, 0.9); await saveCanvas(f + '-n.webp', shr(L4[1], 0.5), 1); await saveCanvas(f + '-h.webp', shr(L4[2], 0.5), 1); await saveCanvas(f + '-g.webp', g, 0.88); await saveCanvas(f + '-s.webp', sc, 0.85); await saveFile(f + '.json', { cell: [W, HH], cols: 1, unit: ppu, zScale: D.zs, shadow: { cell: [sh.w, sh.h], unit: 1, ox: -sh.x0, oy: -sh.y0 }, cells: [{ ax: -x0 * ppu, ay: -v0 * ppu, r: D.r, top: Math.round(D.tp || top) }], lamp: meta.lamp }); }
  console.log(name, ((performance.now() - t0) / 1000).toFixed(1) + ' s', JSON.stringify(meta), `${s.I.length + s.S.length} blocks ${s.IR.length + s.SR.length} rods`); }
window.bake = async o => { for (const n of (o.only || Object.keys(MARKS).join(',')).split(',')) await bakeMark(n, +(o.ss || 2), +(o.k || 1), o); };
