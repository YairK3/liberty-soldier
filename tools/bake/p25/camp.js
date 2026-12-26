/* 2.5D set `camp`: the Eradication camp: canvas tent, flag, supply crate, radio table. Turning things face +x.
   node tools/bake/p25-run.mjs camp [only=camp-tent,...] [st=0,40]   (st: drafts, only these cells of each atlas) */
'use strict';
(() => {
// ---------- materials ----------
mat25('cpDeck', { col: '#6b706f', rough: 0.58, metal: 0.3, det: 'paint', wear: 1, grime: 0.7 });
mat25('cpDeckL', { col: '#7d817c', rough: 0.55, metal: 0.3, det: 'paint', wear: 1, grime: 0.7 });
mat25('cpDeckD', { col: '#383d3f', rough: 0.6, metal: 0.4, det: 'paint', wear: 1, grime: 0.7 });
mat25('cpPit', { col: '#0c0e10', rough: 0.95, det: 'none', wear: 0 });
mat25('cpChan', { col: '#15191b', rough: 0.4, metal: 0.4, det: 'metal', wear: 0.3 });
mat25('cpRust', { col: '#57351f', rough: 0.9, metal: 0.2, det: 'leather', wear: 0.3 });
mat25('cpSoot', { col: '#1b1a19', rough: 0.95, det: 'poly', wear: 0, grime: 0.2 });
mat25('cpGrey', { col: '#7e8379', rough: 0.52, metal: 0.15, det: 'paint', wear: 1 });
mat25('cpOlive', { col: '#626b45', rough: 0.55, metal: 0.15, det: 'paint', wear: 1 });
mat25('cpOliveD', { col: '#434a32', rough: 0.58, metal: 0.2, det: 'paint', wear: 1 });
mat25('cpYel', { col: '#d6a326', rough: 0.58, metal: 0.05, det: 'paint', wear: 1 });
mat25('cpRed', { col: '#a8331f', rough: 0.58, metal: 0.05, det: 'paint', wear: 1 });
mat25('cpGun', { col: '#474c51', rough: 0.42, metal: 0.8, det: 'metal', wear: 0.8 });
mat25('cpRub', { col: '#1d1e1f', rough: 0.85, det: 'rubber', wear: 0.1 });
mat25('cpEmber', { col: '#1a0703', rough: 0.9, det: 'none', wear: 0, emis: [0.75, 0.18, 0.02] });
mat25('cpLens', { col: '#d8d6c8', rough: 0.2, det: 'none', wear: 0, emis: [0.5, 0.5, 0.46] });
mat25('cpLensO', { col: '#7a4a16', rough: 0.2, det: 'none', wear: 0, emis: [0.55, 0.2, 0.04] });
mat25('cpDead', { col: '#2a2d2e', rough: 0.2, det: 'glass', wear: 0 });
mat25('cpCanvas', { col: '#6d6c4d', rough: 0.95, det: 'leather', wear: 0.05, grime: 0.6 });
mat25('cpCanvasD', { col: '#52523b', rough: 0.95, det: 'leather', wear: 0.05, grime: 0.6 });
mat25('cpCanvasL', { col: '#7e7a58', rough: 0.95, det: 'leather', wear: 0.05, grime: 0.6 });
mat25('cpInside', { col: '#7a5f34', rough: 0.95, det: 'leather', wear: 0, emis: [0.3, 0.14, 0.035] });
mat25('cpInsideF', { col: '#6a5230', rough: 0.95, det: 'leather', wear: 0, emis: [0.13, 0.062, 0.018] });
mat25('cpInBed', { col: '#8d8058', rough: 0.95, det: 'leather', wear: 0, emis: [0.16, 0.09, 0.028] });
mat25('cpInBox', { col: '#6d7048', rough: 0.7, det: 'paint', wear: 0.8, emis: [0.1, 0.062, 0.018] });
mat25('cpWarm', { col: '#ffd890', rough: 0.4, det: 'none', wear: 0, emis: [1.4, 0.85, 0.3] });
mat25('cpGold', { col: '#cf9620', rough: 0.9, det: 'leather', wear: 0, grime: 0.3 });
mat25('cpInk', { col: '#1d1f23', rough: 0.92, det: 'leather', wear: 0, grime: 0.3 });
mat25('cpSten', { col: '#cfa53a', rough: 0.9, det: 'leather', wear: 0, grime: 0.6 });
mat25('cpRope', { col: '#a59468', rough: 0.95, det: 'cloth', wear: 0 });
mat25('cpWood', { col: '#67523a', rough: 0.92, det: 'leather', wear: 0.4 });
mat25('cpSand', { col: '#7a6c50', rough: 0.95, det: 'leather', wear: 0.2, grime: 0.9 });
mat25('cpSandD', { col: '#645840', rough: 0.95, det: 'leather', wear: 0.2, grime: 0.9 });
mat25('cpDirt', { col: '#3a342d', rough: 0.98, det: 'leather', wear: 0.1, grime: 0.2 });
mat25('cpFoam', { col: '#26282a', rough: 0.95, det: 'poly', wear: 0 });

// ---------- helpers (the same tricks as prop.js: a "raw" primitive is a box that bounds a distance written by hand) ----------
class CM extends P25Model { _clip(o, c, R) { const k = super._clip(o, c, R); return k && k.map(p => p[3] < 0 ? [p[0], p[1], p[2], { valueOf: () => p[3], toFixed: n => `(${p[3].toFixed(n)})` }] : p); }
  _add(p) { super._add(p); const o = p.o; if (o.disp && !o.exact) { const e = p25primDist(Object.assign({}, p, { o: { sym: o.sym } })), s = o.ds || 0.6; o.disp = `(${p25f(s)}*(${o.disp})-${p25f(1 - s)}*${o.sub ? `(${e})` : `min(${e},1.6)`})`; } return this; } }
const TAU = Math.PI * 2, D = Math.PI / 180, f = p25f, rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
function raw(M, c, h, e, o = {}) { const R = M._R(Object.assign({}, M.def, o)), cc = M.pt(c), q = `(${p25mat3(R)}*(P-${p25v3(cc)}))`, bx = `sdBox(${q},${p25v3(h)},0.0)`;
  return M.box(c, h, 0, Object.assign({}, o, { exact: 1, disp: `max(${bx},${e(q)})-${bx}` })); }
const bx = (M, x0, x1, y0, y1, z0, z1, rd, o) => M.box([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [(x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2], rd, o);
const haz = (M, x0, x1, y0, y1, z0, z1, expr, w, o = {}) => { bx(M, x0, x1, y0, y1, z0, z1, 0.15, { ...o, m: 'cpYel' });
  bx(M, x0 - 0.08, x1 + 0.08, y0 - 0.08, y1 + 0.08, z0 - 0.08, z1 + 0.08, 0.15, { ...o, m: 'black', exact: 1, disp: `0.17*step(0.5, fract((${expr})*${f(0.5 / w)}))` }); };
const bolt = (M, p, n, r, o = {}) => M.cyl(p, [p[0] + n[0] * r * 0.8, p[1] + n[1] * r * 0.8, p[2] + n[2] * r * 0.8], r, r * 0.3, { m: 'steel', ...o });
const patch = (m, th = 0.5, sc = 0.22, s = 0, o = {}) => Object.assign({ m, disp: `max(0.0,(${f(th + 0.16)}-vnoise(P*${f(sc)}+${f(s)})-0.3*vnoise(P*${f(sc * 5)})-0.26*vnoise(P*${f(Math.max(1.6, sc * 14))}))*2.0)` }, o);
function hose(M, P, r, o) { const Q = [], g = i => P[Math.max(0, Math.min(P.length - 1, i))]; for (let i = 0; i + 1 < P.length; i++) for (let j = 0; j < 3; j++) { const t = j / 3, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); Q.push([0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t))); }
  Q.push(P[P.length - 1]); return M.chain(Q, Q.map(() => r), Object.assign({ m: 'cpRub' }, o)); }
function bag(M, r, x, y, z, rz, s = 1, o = {}) { M.box([x, y, z + 2.9 * s], [7.2 * s, 4.5 * s, 3.1 * s], 2.9 * s, Object.assign({ m: r() < 0.5 ? 'cpSand' : 'cpSandD', tint: 0.8 + r() * 0.35, rot: [r() * 8 - 4, r() * 8 - 4, rz + r() * 10 - 5], k: 0, disp: '(vnoise(P*0.45)-0.5)*1.3' }, o)); }
const dirt = (M, x, y, rx, ry, h, s = 0) => M.ell([x, y, -h * 0.7], [rx, ry, h * 1.7], { m: 'cpDirt', disp: `(vnoise(P*0.24+${f(s)})-0.5)*${f(Math.min(2.4, h * 0.8))}+(vnoise(P*1.1)-0.5)*0.4`, g: 'dirt' });
/* our mark: a five-pointed stencil star with thin bridges, as a 2D distance in coordinates u, v (point up = +v), outer radius R */
const star = (u, v, R) => { const r = R * 0.4, A = 36 * D, ix = r * Math.cos(A), iy = r * Math.sin(A), ex = ix - R, ey = iy, L = Math.hypot(ex, ey), nx = ey / L, ny = -ex / L;
  const a = `abs(mod(atan(${u},${v})+${f(A)},${f(2 * A)})-${f(A)})`, l = `length(vec2(${u},${v}))`;
  return `max((${l}*cos(${a})-${f(R)})*${f(nx)}+${l}*sin(${a})*${f(ny)},${f(R * 0.045)}-abs(${l}*sin(${f(A)}-${a})))`; };

const MODELS = {};
/* ---------- camp tent: ridge tent with walls, 58 x 54, 55 high; the open end faces +x ---------- */
MODELS.tent = () => { const M = new CM('tent'), r = rng(77), HW = 26, EV = 21, RG = 54, X = 28;
  const sl = Math.atan2(RG - EV, HW + 2) / D, L = Math.hypot(HW + 2, RG - EV) / 2, wr = '((vnoise(vec3(P.x*0.2,P.y*0.09,P.z*0.09))-0.5)*1.9+sin(P.x*0.2094)*0.5*sin(P.x*0.2094)+(vnoise(P*0.5)-0.5)*0.45)';
  const ny = Math.sin(sl * D), nz = Math.cos(sl * D), dR = nz * RG; // roof plane: ny*|y| + nz*z = dR
  M.group('inside', () => { // lamp-lit lining, only seen through the open end
    M.box([-X + 4, 0, 26], [0.6, 24.5, 26], 0.2, { m: 'cpInside', clip: [[0, ny, nz, dR - 5 - nz * 26], [0, -ny, nz, dR - 5 - nz * 26]] }); M.box([1, 0, 0.6], [27, 22, 0.5], 0.2, { m: 'cpInsideF' });
    M.box([1, 22, 9], [24, 0.6, 9], 0.2, { m: 'cpInside', sym: 1 });
    M.box([8, 6, 5], [15, 5.4, 1.2], 0.8, { m: 'cpInBed' }); M.box([-3, 6, 7.2], [3.4, 4.6, 1.7], 1.4, { m: 'white' }); M.box([15, 6, 6.4], [7, 5.7, 0.9], 0.8, { m: 'cpInBox', disp: '(vnoise(P*0.5)-0.5)*0.8' }); for (const x of [-6, 21]) M.box([x, 6, 2.4], [0.7, 5.4, 2.6], 0.2, { m: 'cpWood' });
    M.box([17, -7, 5], [6, 4.4, 4.4], 0.6, { m: 'cpInBox' }); M.box([17, -7, 9.6], [6.3, 4.7, 0.7], 0.3, { m: 'cpInBox' }); M.cyl([17, -7, 10.2], [17, -7, 11.8], 2.4, 0.5, { m: 'cpGun' }); M.cyl([17, -7, 11.6], [17, -7, 16], 1.8, 0.6, { m: 'cpWarm' }); M.cyl([17, -7, 15.8], [17, -7, 17.4], 2.3, 0.5, { m: 'cpGun' });
    M.box([-10, -12, 6], [9, 6, 6], 0.6, { m: 'cpOlive' }); });
  M.group('wall', () => { M.box([0, HW - 0.6, EV / 2], [X, 1.7, EV / 2 + 1], 0.4, { m: 'cpCanvas', sym: 1, rot: [2, 0, 0], disp: wr });
    const g = (x, m, o = {}) => M.box([x, 0, 27], [1.5, HW + 0.4, 27], 0.3, { m, clip: [[0, ny, nz, dR - 0.4 - nz * 27], [0, -ny, nz, dR - 0.4 - nz * 27]], disp: '(vnoise(vec3(P.x,P.y*0.22,P.z*0.1))-0.5)*1.0', ...o });
    g(-X, 'cpCanvasD'); g(X, 'cpCanvas');
    M.box([X, 0, 17], [3, 11, 20], 0.5, { sub: 1, m: 'cpCanvasD' }); M.box([X, 0, 37], [3, 7.8, 7.8], 0.5, { sub: 1, m: 'cpCanvasD', rot: [45, 0, 0] }); });
  M.group('flap', () => { for (const s of [-1, 1]) { M.chain([[X + 1, s * 3, 46], [X + 2, s * 9.4, 34], [X + 2.8, s * 12.4, 22], [X + 2.4, s * 11.4, 10], [X + 2.6, s * 12.4, 1]], [1.2, 2.3, 1.7, 2.8, 3.1], { m: 'cpCanvasL', k: 1.4, disp: '(vnoise(vec3(P.x*0.6,P.y*0.9,P.z*0.12))-0.5)*1.5' }); M.tor([X + 2.8, s * 12.2, 21.6], 1.8, 0.5, { m: 'cpRope' }); } });
  M.group('roof', () => { // two sagging sheets, seams, the rolled ridge
    const sheet = (x, hx, t, m, o = {}) => M.frame([0, 0, RG], [0, 0, 0], () => M.box([x, (HW + 2) / 2, (RG + EV) / 2], [hx, L, t], 0.4, { m, sym: 1, rot: [-sl, 0, 0], disp: wr, ...o }));
    sheet(0, X + 2.6, 1.7, 'cpCanvas'); for (const x of [-15, 0, 15]) sheet(x, 0.75, 2, 'cpCanvasD'); for (const x of [-X - 1.6, X + 1.6]) sheet(x, 1, 2.05, 'cpCanvasD');
    M.box([-7.4, (HW + 2) * 0.62, RG - (RG - EV) * 0.62], [5, 6, 1.95], 0.2, { m: 'cpCanvasL', rot: [-sl, 0, 0], disp: wr });
    M.cyl([-X - 3, 0, RG + 0.4], [X + 3, 0, RG + 0.4], 1.5, 0.8, { m: 'cpCanvasD', disp: '(vnoise(P*0.4)-0.5)*0.8' }); });
  M.group('mark', () => { const cy = (HW + 2) * 0.5, cz = (RG + EV) / 2; raw(M, [7.5, cy, cz], [9, 9, 4], q => `max((abs(${q}.z)-1.95+${wr})*0.8,${star(`${q}.y`, `(-${q}.x)`, 7)})*0.7`, { m: 'cpSten', sym: 1, rot: [-sl, 0, 0], tint: 0.9 }); });
  M.group('poles', () => { M.cyl([X + 1.6, 0, 40], [X + 1.6, 0, RG + 4], 1, 0.2, { m: 'cpWood' }); M.cyl([-X - 1.4, 0, 0], [-X - 1.4, 0, RG + 4], 1, 0.2, { m: 'cpWood' }); M.cyl([X - 0.6, HW - 0.6, 0], [X - 0.6, HW - 0.6, EV + 2], 0.9, 0.2, { m: 'cpWood', sym: 1 }); });
  M.group('ropes', () => { const S = [[-24, 0], [0, 0], [24, 4]]; for (const [x, dx] of S) { M.cap([x, HW + 1.6, EV - 0.4], [x + dx, 41, 1], 0.42, { m: 'cpRope', sym: 1 }); M.cap([x + dx, 41.6, -1], [x + dx, 39.6, 4], 0.75, { m: 'cpGun', sym: 1 }); M.box([x + dx * 0.4, 32.6, 13], [0.7, 0.8, 1.1], 0.2, { m: 'cpWood', sym: 1 }); }
    M.cap([X + 2, 0, RG + 2.6], [49, 0, 1], 0.42, { m: 'cpRope' }); M.cap([-X - 2, 0, RG + 2.6], [-48, 0, 1], 0.42, { m: 'cpRope' }); M.cap([49.6, 0, -1], [47.6, 0, 4], 0.75, { m: 'cpGun' }); M.cap([-48.6, 0, -1], [-46.6, 0, 4], 0.75, { m: 'cpGun' }); });
  // sandbags along the sides and round the front corners
  for (const s of [-1, 1]) { for (let k = 0; k < 4; k++) bag(M, r, -20 + k * 13.4, s * 31, 0, 0, 1, { g: 'b' + s }); for (let k = 0; k < 2; k++) bag(M, r, -14 + k * 13.6 + (s > 0 ? 0 : 13), s * 30.6, 5.2, 0, 1, { g: 'c' + s });
    bag(M, r, 33, s * 26, 0, 78, 1, { g: 'd' + s }); bag(M, r, 33.6, s * 17.6, 0, 96, 0.92, { g: 'd' + s }); bag(M, r, 33, s * 22, 5.2, 84, 0.95, { g: 'd' + s }); }
  return M; };

/* ---------- the camp's colours: pole 98 high, gold swallowtail with the dark stencil star, FN wave frames, wind towards +x ---------- */
const FN = 8;
MODELS.flag = i => { const M = new CM('flag' + i), ph = i / FN * TAU, r = rng(5);
  M.group('pole', () => { M.cyl([0, 0, 2], [0, 0, 95], 1.2, 0.2, { m: 'steel' }); M.cyl([0, 0, 2], [0, 0, 30], 1.75, 0.4, { m: 'cpOliveD' }); M.cyl([0, 0, 29], [0, 0, 32], 2.3, 0.5, { m: 'cpGun' }); M.ell([0, 0, 97.4], [2, 2, 2.4], { m: 'brass' }); M.cyl([0, 0, 94], [0, 0, 95], 2.2, 0.3, { m: 'brass' });
    for (const z of [91.5, 66.5]) M.tor([0.4, 0, z], 1.8, 0.45, { m: 'cpGun' }); M.chain([[1.8, 0.8, 91], [2.3, 1.2, 50], [1.9, 1, 20]], [0.28, 0.28, 0.28], { m: 'cpRope' }); M.box([1.8, 1, 20], [0.7, 1.8, 0.5], 0.2, { m: 'steel' }); });
  M.group('foot', () => { M.cyl([0, 0, 0], [0, 0, 4], 7, 0.8, { m: 'cpDeckD' }); for (let k = 0; k < 4; k++) { const a = (k + 0.5) * TAU / 4; M.box([Math.cos(a) * 4, Math.sin(a) * 4, 5.4], [3.4, 0.6, 3.2], 0.2, { m: 'cpGun', rot: [0, 0, a / D] }); } });
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.3; bag(M, r, Math.cos(a) * 12.6, Math.sin(a) * 12.6, 0, a / D + 90, 0.94, { g: 'bg' + (k > 2) }); }
  const wave = q => `((sin(${q}.x*0.15-${f(ph)})*4.4+sin(${q}.x*0.3-${f(ph * 2)}+${q}.z*0.1)*1.2+sin(${q}.x*0.07-${f(ph)}+${q}.z*0.08)*1.6)*smoothstep(-23.0,8.0,${q}.x))`;
  const sag = q => `(${q}.z+(${q}.x+22.0)*0.09+sin(${q}.x*0.14-${f(ph)}+0.9)*0.9)`;
  const cut = q => `max(${q}.x-(22.0-max(0.0,(9.0-abs(${sag(q)}))*0.95)+0.7*vnoise(vec3(7.0,${q}.z*1.3,2.0))),max(abs(${sag(q)})-13.6+0.5*vnoise(vec3(${q}.x*0.5,5.0,1.0)),2.2-length(vec2(${q}.x-14.0,${sag(q)}+9.5))-vnoise(${q}*0.9)))`;
  const sheet = (q, t, lim) => `(max(abs(${q}.y-${wave(q)})-${t},${lim ? `max(${cut(q)},${lim})` : cut(q)})*0.6)`;
  M.group('cloth', () => { const c = [24, 0, 77], h = [25, 9, 19]; raw(M, c, h, q => sheet(q, '0.35'), { m: 'cpGold' });
    raw(M, c, h, q => sheet(q, '0.45', star(`(${q}.x+3.0)`, sag(q), 9.6)), { m: 'cpInk' });
    raw(M, c, h, q => sheet(q, '0.45', `(abs(${q}.x+18.4)-1.6)`), { m: 'cpInk' }); });
  return M; };

/* ---------- supply crate: 0 stocked (lid up, lit), 1 restocking (shut, strapped). The side you open faces +x ---------- */
MODELS.crate = shut => { const M = new CM('crate' + shut), hx = 13, hy = 20, H = 19;
  M.group('box', () => { bx(M, -hx, hx, -hy, hy, 2, H, 1, { m: 'cpOlive' }); if (!shut) bx(M, -hx + 1.8, hx - 1.8, -hy + 1.8, hy - 1.8, 9, H + 4, 0.5, { m: 'cpFoam', sub: 1 });
    for (const y of [-14, 0, 14]) bx(M, -hx - 0.8, hx + 0.8, y - 1.5, y + 1.5, 2, H - 2.4, 0.4, { m: 'cpOliveD' }); if (!shut) bx(M, -hx + 1.8, hx - 1.8, -hy + 1.8, hy - 1.8, 10, H + 4, 0.5, { m: 'cpFoam', sub: 1 });
    for (const y of [-13, 13]) bx(M, -hx, hx, y - 3, y + 3, 0, 2.4, 0.4, { m: 'cpGun' });
    for (const x of [-hx, hx]) for (const y of [-hy, hy]) M.box([x * 0.97, y * 0.97, 5], [1.6, 1.6, 3], 0.5, { m: 'cpGun' }); });
  M.group('front', () => { haz(M, hx + 0.5, hx + 1.1, -12.4, -1.6, 7, 11.6, 'P.y+P.z', 1.8); M.box([hx + 0.6, 7, 9.4], [0.4, 4.4, 2.6], 0.2, { m: 'cpGrey' }); for (const z of [8.4, 10.4]) M.box([hx + 1, 7, z], [0.2, 3.2, 0.4], 0, { m: 'cpInk' });
    for (const s of [-1, 1]) { M.box([hx + 0.8, s * 8.6, H - 2.4], [0.8, 1.6, 2], 0.3, { m: 'steel' }); M.chain([[2, s * (hy + 0.6), 12], [4, s * (hy + 2.6), 10], [-4, s * (hy + 2.6), 10], [-2, s * (hy + 0.6), 12]], [0.7, 0.7, 0.7, 0.7], { m: 'cpGun' }); } });
  const lid = () => { M.group('lid', () => { bx(M, -hx - 0.4, hx + 0.4, -hy - 0.4, hy + 0.4, H, H + 5, 1.1, { m: 'cpOlive', tint: 1.08 }); if (!shut) bx(M, -hx + 1.6, hx - 1.6, -hy + 1.6, hy - 1.6, H - 1, H + 2.6, 0.4, { m: 'cpFoam', sub: 1 }); for (const y of [-14, 0, 14]) bx(M, -hx - 0.9, hx + 0.9, y - 1.5, y + 1.5, H + 0.4, H + 5.7, 0.5, { m: 'cpOliveD' });
      raw(M, [0, 7, H + 5], [6, 6, 1], q => `max(abs(${q}.z)-0.35,${star(`${q}.y`, `(-${q}.x)`, 4.9)})*0.8`, { m: 'cpYel' }); M.box([0, -7, H + 5], [6.4, 4.4, 0.4], 0.2, { m: 'cpGrey' }); for (const x of [-3, 0, 3]) M.box([x, -7, H + 5.4], [0.6, 3.2, 0.2], 0, { m: 'cpInk' }); }); };
  if (shut) { lid(); M.group('strap', () => { for (const y of [-10.6, 10.6]) { bx(M, -hx - 1.2, hx + 1.2, y - 1, y + 1, 3, H + 6, 0.5, { m: 'cpYel', tint: 0.8 }); M.box([hx + 1.5, y, 14], [0.8, 1.7, 2], 0.3, { m: 'steel' }); } }); }
  else { M.frame([-hx, 0, H], [0, -104, 0], lid); M.group('stay', () => { for (const s of [-1, 1]) M.cap([-3, s * 18.6, H - 1], [-hx - 3.4, s * 18.6, H + 13], 0.55, { m: 'steel' }); });
    M.group('load', () => { for (let k = 0; k < 3; k++) { bx(M, -10.4, -1.6, -17.4 + k * 6.6, -11.8 + k * 6.6, 9, 18.6, 0.6, { m: k === 1 ? 'cpYel' : 'cpOliveD' }); M.box([-6, -14.6 + k * 6.6, 19], [2.6, 0.7, 0.6], 0.2, { m: 'steel' }); }
      raw(M, [5.6, -8.6, 13.4], [5.4, 9, 5], q => `(length(vec2(abs(abs(${q}.x)-2.7),mod(${q}.y+1.6,3.2)-1.6))-1.25+max(0.0,${q}.z-1.5)*0.28)*0.8`, { m: 'brass' });
      for (let k = 0; k < 2; k++) for (let j = 0; j < 2; j++) { const x = -6.4 + j * 6.4, y = 5.4 + k * 6.4; M.ell([x, y, 14], [2.5, 2.5, 3.2], { m: 'cpGrey' }); M.cyl([x, y, 16], [x, y, 18.6], 1.1, 0.3, { m: 'steel' }); M.box([x + 1.2, y, 17.6], [0.5, 0.8, 2], 0.2, { m: 'cpYel' }); }
      bx(M, 5.6, 10.6, 3.4, 17, 9, 16, 0.6, { m: 'white' }); bx(M, 6, 10.2, 9.2, 11.2, 15.4, 16.4, 0.1, { m: 'cpRed' }); }); }
  M.group('lamp', () => { M.box([hx + 0.4, 15.6, 15.8], [1.2, 1.9, 1.5], 0.4, { m: 'cpGun' }); M.sph([hx + 1.5, 15.6, 15.8], 1.05, { m: shut ? 'redL' : 'greenL' }); });
  return M; };

/* ---------- field radio on a folding table with a storm lantern; the operator's side faces +x ---------- */
MODELS.radio = () => { const M = new CM('radio');
  M.group('table', () => { bx(M, -7, 7, -14, 14, 18, 19.6, 0.4, { m: 'cpWood' }); for (const y of [-6, 6]) bx(M, -7.06, 7.06, y - 0.2, y + 0.2, 18.4, 20, 0, { m: 'cpPit', sub: 1 }); for (const s of [-1, 1]) { M.cap([-6, s * 12, 0.6], [6, s * 12, 18], 0.7, { m: 'cpGun' }); M.cap([6, s * 11, 0.6], [-6, s * 11, 18], 0.7, { m: 'cpGun' }); } M.cap([0, -11, 9.3], [0, 11, 9.3], 0.5, { m: 'cpGun' }); });
  M.group('set', () => { bx(M, -5.4, 3.4, -5, 9.6, 19.6, 30, 0.8, { m: 'cpOlive' }); bx(M, 3.2, 4, -4, 8.6, 20.8, 28.8, 0.3, { m: 'cpDeckD' }); M.box([4.2, -0.6, 26.2], [0.3, 2.6, 1.6], 0.1, { m: 'amber' }); for (const y of [4.2, 7]) M.cyl([3.8, y, 26.4], [5, y, 26.4], 1.1, 0.2, { m: 'black' }); for (let k = 0; k < 4; k++) M.cyl([3.8, -2.6 + k * 2.6, 22.6], [4.6, -2.6 + k * 2.6, 22.6], 0.6, 0.1, { m: 'steel' });
    M.box([-1, 2.4, 30.4], [2.4, 4.6, 0.6], 0.3, { m: 'cpGun' }); M.cone([-4, 8, 30], [-5.4, 9, 62], 0.6, 0.35, { m: 'cpGun' }); M.cyl([-4, 8, 29.6], [-4, 8, 32.6], 1.3, 0.3, { m: 'black' }); M.box([4.8, -9.4, 20.8], [1.4, 3.6, 1.1], 0.7, { m: 'black', rot: [0, 0, 20] }); hose(M, [[4.6, -6, 20.8], [6.4, -3, 20.2], [4.6, -2.6, 22.4]], 0.4); });
  M.group('lantern', () => { M.cyl([-2.6, -10, 19.6], [-2.6, -10, 21.6], 2.4, 0.5, { m: 'cpGun' }); M.cyl([-2.6, -10, 21.4], [-2.6, -10, 26], 1.8, 0.7, { m: 'cpWarm' }); M.cyl([-2.6, -10, 25.8], [-2.6, -10, 27.4], 2.3, 0.6, { m: 'cpGun' }); M.tor([-2.6, -10, 28.4], 2, 0.3, { m: 'cpGun', rot: [90, 0, 0] }); });
  M.group('under', () => { bx(M, -5, 5, -9, 0.6, 0, 8.6, 0.6, { m: 'cpOliveD' }); bx(M, -5.3, 5.3, -9.3, 0.9, 6.6, 7.6, 0.2, { m: 'cpGun' }); M.box([-1, 8, 3.4], [4.4, 4, 3.4], 1.4, { m: 'canvas', rot: [0, 0, 20] }); hose(M, [[-5.4, 6, 24], [-9, 6, 14], [-8, 4, 2], [-4, -4, 5]], 0.6); });
  return M; };

// ---------- atlases ----------
P25SETS.camp = o => { const mem = {}, m = (k, fn) => mem[k] || (mem[k] = fn()), Y = (n) => i => (i % n) / n * TAU;
  const dc = { dust: 0.3, dustC: [0.36, 0.34, 0.32] };
  const S = [
    { name: 'camp-tent', cells: 16, model: () => m('t', MODELS.tent), yaw: Y(16), ppu: 4, misc: { det: 0.5 }, meta: { door: [30, 0, 16], front: '+x' } },
    { name: 'camp-flag', cells: FN, model: i => MODELS.flag(i), key: i => 'f' + i, yaw: () => 0, ppu: 4.5, misc: { shadow: 0.7, det: 0.6 }, meta: { frames: 'cell = wave frame, wind towards +x', n: FN } },
    { name: 'camp-crate', cells: 32, model: i => m('c' + (i >> 4), () => MODELS.crate(i >> 4)), key: i => '' + (i >> 4), yaw: Y(16), ppu: 5, meta: { frames: 'cell = restocking * 16 + yaw', lamp: [14.5, 15.6, 15.8] } },
    { name: 'camp-radio', cells: 16, model: () => m('r', MODELS.radio), yaw: Y(16), ppu: 5, meta: { lantern: [-2.6, -10, 24] } },
  ].map(s => Object.assign({ q: 0.88 }, dc, s));
  if (o.st) for (const s of S) { const a = o.st.split(',').map(Number).filter(i => i < s.cells), mo = s.model, k = s.key, y = s.yaw; if (!a.length) a.push(0); s.cells = a.length; s.model = i => mo(a[i]); if (k) s.key = i => k(a[i]); s.yaw = i => y(a[i]); }
  return p25bakeAll(S, o); };
})();
