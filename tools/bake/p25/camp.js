/* 2.5D set `camp`: the Sabotage mission's steel deck, its corner lamps and the modular blast fence (whole, damaged, broken, end posts),
   and the Eradication camp: canvas tent, flag, supply crate, radio table. Turning things face +x.
   node tools/bake/p25-run.mjs camp [only=deck,gate,...] [st=0,40]   (st: drafts, only these cells of each atlas) */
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
function row(M, c, n, p, r, o = {}) { return raw(M, c, [n * p + r, r, r], q => `(length(vec3(${q}.x-${f(p)}*clamp(floor(${q}.x/${f(p)}+0.5),${f(-n)},${f(n)}),${q}.yz))-${f(r)})`, o); }
function slats(M, c, n, p, h, o = {}) { return raw(M, c, [n * p + h[0], h[1], h[2]], q => `sdBox(vec3(${q}.x-${f(p)}*clamp(floor(${q}.x/${f(p)}+0.5),${f(-n)},${f(n)}),${q}.yz),${p25v3(h)},0.0)`, o); }
const patch = (m, th = 0.5, sc = 0.22, s = 0, o = {}) => Object.assign({ m, disp: `max(0.0,(${f(th + 0.16)}-vnoise(P*${f(sc)}+${f(s)})-0.3*vnoise(P*${f(sc * 5)})-0.26*vnoise(P*${f(Math.max(1.6, sc * 14))}))*2.0)` }, o);
function hose(M, P, r, o) { const Q = [], g = i => P[Math.max(0, Math.min(P.length - 1, i))]; for (let i = 0; i + 1 < P.length; i++) for (let j = 0; j < 3; j++) { const t = j / 3, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); Q.push([0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t))); }
  Q.push(P[P.length - 1]); return M.chain(Q, Q.map(() => r), Object.assign({ m: 'cpRub' }, o)); }
function bag(M, r, x, y, z, rz, s = 1, o = {}) { M.box([x, y, z + 2.9 * s], [7.2 * s, 4.5 * s, 3.1 * s], 2.9 * s, Object.assign({ m: r() < 0.5 ? 'cpSand' : 'cpSandD', tint: 0.8 + r() * 0.35, rot: [r() * 8 - 4, r() * 8 - 4, rz + r() * 10 - 5], k: 0, disp: '(vnoise(P*0.45)-0.5)*1.3' }, o)); }
const dirt = (M, x, y, rx, ry, h, s = 0) => M.ell([x, y, -h * 0.7], [rx, ry, h * 1.7], { m: 'cpDirt', disp: `(vnoise(P*0.24+${f(s)})-0.5)*${f(Math.min(2.4, h * 0.8))}+(vnoise(P*1.1)-0.5)*0.4`, g: 'dirt' });
/* our mark: a five-pointed stencil star with thin bridges, as a 2D distance in coordinates u, v (point up = +v), outer radius R */
const star = (u, v, R) => { const r = R * 0.4, A = 36 * D, ix = r * Math.cos(A), iy = r * Math.sin(A), ex = ix - R, ey = iy, L = Math.hypot(ex, ey), nx = ey / L, ny = -ex / L;
  const a = `abs(mod(atan(${u},${v})+${f(A)},${f(2 * A)})-${f(A)})`, l = `length(vec2(${u},${v}))`;
  return `max((${l}*cos(${a})-${f(R)})*${f(nx)}+${l}*sin(${a})*${f(ny)},${f(R * 0.045)}-abs(${l}*sin(${f(A)}-${a})))`; };

/* ---------- deck: a low 12-sided steel platform (vertices at 15 + 30k degrees), top at z = DZ ---------- */
const DZ = 4, AP = 115.9;
const MODELS = {};
MODELS.deck = () => { const M = new CM('deck'), l = q => `length(${q}.xy)`;
  const fold = (q, n, o = 0) => { const s = TAU / n; return `(mod(atan(${q}.y,${q}.x)+${f(s / 2 + o)},${f(s)})-${f(s / 2)})`; };
  const poly = (q, ap) => `(${l(q)}*cos(${fold(q, 12)})-${f(ap)})`, u = (q, n, o) => `(${l(q)}*cos(${fold(q, n, o)}))`, v = (q, n, o) => `(${l(q)}*sin(${fold(q, n, o)}))`;
  const slab = (ap, z0, z1, ch) => q => `max(max(${poly(q, ap)},abs(${q}.z)-${f((z1 - z0) / 2)}),(${poly(q, ap)}+abs(${q}.z)-${f((z1 - z0) / 2 - ch)})*0.7071)`;
  const sl = (ap, z0, z1, ch, o) => raw(M, [0, 0, (z0 + z1) / 2], [ap * 1.04, ap * 1.04, (z1 - z0) / 2], slab(ap, z0, z1, ch), o);
  const S60 = TAU / 6 / 2;
  M.group('slab', () => {
    sl(AP + 3, 0, 1.5, 0.6, { m: 'cpDeckD', tint: 0.8 });                 // skirt lying on the ground
    sl(AP, 0, DZ - 0.7, 0.8, { m: 'cpDeckD' });
    sl(AP - 2.6, 1, DZ, 0.4, { m: 'cpDeck' });
    // twelve floor sectors: alternate ones carry chequer plate and a lighter paint
    raw(M, [0, 0, DZ], [104, 104, 0.35], q => `(max(max(max(${u(q, 12)}-100.0,62.5-${l(q)}),abs(${v(q, 12)})-${u(q, 12)}*0.2679+1.2),abs(${q}.z)-0.12)-0.06*max(0.0,sin(${q}.x*1.75+${q}.y*1.75)*sin(${q}.x*1.75-${q}.y*1.75)*3.0-1.2))*0.8`, { m: 'cpDeckL' });
    // seams: rings and radial joints
    raw(M, [0, 0, DZ], [118, 118, 0.8], q => `min(abs(${poly(q, 101.5)})-0.45,abs(${l(q)}-30.0)-0.4)`, { m: 'cpPit', sub: 1 });
    raw(M, [0, 0, DZ], [118, 118, 0.8], q => `max(abs(${v(q, 12, TAU / 24)})-0.45,28.0-${l(q)})`, { m: 'cpPit', sub: 1 });
    // the light channel the live state ring lies in, between two steel lips
    raw(M, [0, 0, DZ], [64, 64, 0.8], q => `(abs(${l(q)}-58.0)-2.1)`, { m: 'cpChan', sub: 1 });
    raw(M, [0, 0, DZ], [64, 64, 0.5], q => `(length(vec2(abs(${l(q)}-58.0)-2.6,${q}.z))-0.5)`, { m: 'cpGun' });
  });
  M.group('bays', () => { // six grated bays, a pit under each
    const bay = (q, m) => `max(max(abs(${u(q, 6)}-82.0)-${f(14.5 - m)},abs(${v(q, 6)})-${u(q, 6)}*0.235+${f(m + 1.5)}),0.0)`;
    const B = (q, m) => `max(abs(${u(q, 6)}-82.0)-${f(14.5 - m)},abs(${v(q, 6)})-${u(q, 6)}*0.235+${f(m + 1.5)})`;
    raw(M, [0, 0, DZ], [102, 102, 1.4], q => `(abs(${B(q, 0)})-0.95)*0.9`, { m: 'cpDeckD', clip: [[0, 0, 1, 0.55]] });
    raw(M, [0, 0, DZ], [102, 102, 2.6], q => `${B(q, 0.9)}*0.9`, { m: 'cpPit', sub: 1 });
    raw(M, [0, 0, DZ - 0.4], [102, 102, 0.75], q => `max(${B(q, 0.6)},abs(mod(${u(q, 6)},3.0)-1.5)-0.5)*0.9`, { m: 'cpGun' });
    raw(M, [0, 0, DZ - 0.5], [102, 102, 0.55], q => `max(${B(q, 0.6)},abs(mod(${v(q, 6)},7.0)-3.5)-0.4)*0.9`, { m: 'cpGun' });
  });
  M.group('edge', () => { // hazard band along the twelve edges, bolted plates at the corners
    raw(M, [0, 0, DZ], [118, 118, 0.4], q => `max(max(abs(${u(q, 12)}-107.4)-4.0,abs(${v(q, 12)})-23.5),abs(${q}.z)-0.22)*0.9`, { m: 'cpYel' });
    raw(M, [0, 0, DZ], [118, 118, 0.4], q => `(max(max(abs(${u(q, 12)}-107.4)-4.05,abs(${v(q, 12)})-23.55),abs(${q}.z)-0.28)+0.4*step(0.5,fract((${v(q, 12)}+${u(q, 12)}*0.8)*0.085)))*0.8`, { m: 'black' });
    raw(M, [0, 0, DZ], [121, 121, 1], q => `max(max(max(abs(${u(q, 12, TAU / 24)}-108.0)-7.5,abs(${v(q, 12, TAU / 24)})-4.6),(abs(${u(q, 12, TAU / 24)}-108.0)+abs(${v(q, 12, TAU / 24)})-10.0)*0.7071),abs(${q}.z)-0.55)*0.9`, { m: 'cpDeckD' });
    raw(M, [0, 0, DZ + 0.5], [121, 121, 0.9], q => `(length(vec3(abs(${u(q, 12, TAU / 24)}-108.0)-4.6,abs(${v(q, 12, TAU / 24)})-2.6,${q}.z))-0.95)*0.9`, { m: 'steel' });
  });
  M.group('bolts', () => { // along the radial joints and round the inner plates
    raw(M, [0, 0, DZ], [102, 102, 0.7], q => `max(length(vec3(mod(${u(q, 12, TAU / 24)},9.0)-4.5,abs(${v(q, 12, TAU / 24)})-2.2,${q}.z))-0.62,abs(${u(q, 12, TAU / 24)}-80.0)-18.0)*0.8`, { m: 'steel', clip: null });
    raw(M, [0, 0, DZ], [56, 56, 0.7], q => `max(length(vec3(${l(q)}*cos(${fold(q, 36)})-52.6,${l(q)}*sin(${fold(q, 36)}),${q}.z))-0.7,${l(q)}-55.0)*0.8`, { m: 'steel' });
  });
  M.group('trunk', () => { // three covered cable trunks from the terminal to the rim, with loose cables beside two of them
    const o3 = -TAU / 12, t = (q) => [u(q, 3, o3), v(q, 3, o3)];
    raw(M, [0, 0, DZ + 0.7], [118, 118, 1.3], q => { const [a, b] = t(q); return `max(max(abs(${a}-79.0)-35.0,abs(${b})-4.4),max(abs(${q}.z)-1.0,(abs(${b})+${q}.z-4.5)*0.7071))*0.9`; }, { m: 'cpOlive' });
    raw(M, [0, 0, DZ + 0.8], [118, 118, 1.5], q => { const [a, b] = t(q); return `max(max(abs(mod(${a}-44.0,14.0)-7.0)-0.8,abs(${a}-79.0)-33.0),max(abs(${b})-5.2,abs(${q}.z)-1.25))*0.9`; }, { m: 'cpDeckD' });
    raw(M, [0, 0, DZ + 1.7], [118, 118, 0.6], q => { const [a, b] = t(q); return `max(max(abs(abs(${b})-2.6)-0.5,abs(${q}.z)-0.2),abs(${a}-79.0)-33.0)*0.9`; }, { m: 'cpYel' });
    raw(M, [0, 0, DZ + 0.4], [118, 118, 1.5], q => { const [a, b] = t(q); return `max(length(vec2(abs(${b}-7.8-sin(${a}*0.09)*0.9)-0.9,${q}.z))-0.8,abs(${a}-80.0)-36.0)*0.8`; }, { m: 'cpRub' });
  });
  M.group('wear', () => { // rust, soot and scuffed paint
    raw(M, [0, 0, DZ], [118, 118, 0.25], q => `max(max(abs(${q}.z)-0.14,${poly(q, 112)}),(1.14-vnoise(P*0.06+3.0)-0.35*vnoise(P*0.21+1.0)-0.3*vnoise(P*0.9))*3.0)*0.5`, { m: 'cpRust' });
    raw(M, [0, 0, DZ], [118, 118, 0.25], q => `max(max(abs(${q}.z)-0.15,${poly(q, 112)}),(1.16-vnoise(P*0.05+13.0)-0.3*vnoise(P*0.16+9.0)-0.28*vnoise(P*0.8+5.0))*3.0)*0.5`, { m: 'cpSoot', tint: 1.6 });
  });
  M.group('feet', () => { for (let i = 0; i < 12; i++) { const a = i * 30, c = Math.cos(a * D), s = Math.sin(a * D); M.box([c * 119, s * 119, 1.4], [4, 7, 1.4], 0.5, { m: 'cpGun', rot: [0, 0, a] }); if (i % 2) M.box([c * 116.2, s * 116.2, 2.6], [1.5, 12, 1.4], 0.4, { m: 'cpDeckD', rot: [0, 0, a] }); } });
  return M; };

/* ---------- corner lamp of the deck: a stub post, 15 high. 0 lit (its colour is added at run time), 1 dead ---------- */
MODELS.lamp = d => { const M = new CM('lamp' + d);
  M.group('p', () => { const oc = (r, z0, z1, o) => { const c = []; for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; c.push([Math.cos(a), Math.sin(a), 0, r * 0.924]); } M.box([0, 0, (z0 + z1) / 2], [r, r, (z1 - z0) / 2], 0.3, { ...o, clip: c }); };
    oc(6, 2.4, 5.4, { m: 'cpDeckD' }); for (let i = 0; i < 4; i++) bolt(M, [Math.cos(i * TAU / 4) * 4.6, Math.sin(i * TAU / 4) * 4.6, 5.3], [0, 0, 1], 0.8);
    oc(3.5, 5, 10.6, { m: 'cpOlive' }); M.cyl([0, 0, 6.4], [0, 0, 8.6], 3.55, 0.1, { m: 'black' }); M.cyl([0, 0, 10.4], [0, 0, 14], 2.7, 0.7, { m: d ? 'cpDead' : 'cpLens' });
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * TAU / 4; M.cap([Math.cos(a) * 3.3, Math.sin(a) * 3.3, 10.4], [Math.cos(a) * 3.3, Math.sin(a) * 3.3, 14.4], 0.4, { m: 'cpGun' }); } M.cyl([0, 0, 14.2], [0, 0, 15.6], 3.9, 0.6, { m: 'cpGun' }); });
  return M; };

/* ---------- blast fence, one module 18 wide (y -9 .. 9), front = +x ----------
   v 0/1 = the two alternating designs, dmg 1 = under 40% health */
const GH = 44, GW = 8.85;
MODELS.gate = (v, dmg) => { const M = new CM('gate' + v + dmg), lean = dmg ? (v ? -5 : 4) : 0, r = rng(11 + v * 7);
  const G = (c, rr, s) => M.ell(c, rr, { sub: 1, m: 'cpSoot', disp: `(fbm(P*0.5+${f(s)})-0.45)*3.0` });
  M.group('foot', () => {
    bx(M, -13.5, 13, -GW, GW, 0, 3.6, 0.7, { m: 'cpDeckD' });
    for (const y of [-5.6, 5.6]) { bolt(M, [10.8, y, 3.5], [0, 0, 1], 1.1); bolt(M, [-11.4, y, 3.5], [0, 0, 1], 1.1); }
    M.box([8.6, 0, 8.4], [1.1, GW, 6.6], 0.5, { m: 'cpGrey', tint: 0.62, rot: [0, -38, 0] }); M.frame([8.6, 0, 8.4], [0, -38, 0], () => { for (const y of [-3, 3]) M.box([9.8, y, 8.4], [0.35, 0.8, 6], 0.2, { m: 'cpDeckD' }); for (const y of [-7.2, 7.2]) for (const z of [3.8, 13]) bolt(M, [9.6, y, z], [1, 0, 0], 0.7); });                       // splash plate
    haz(M, 11.9, 13.3, -GW, GW, 0.8, 3.2, 'P.y+P.z', 2.25);
  });
  M.frame([0, 0, 4], [0, lean, 0], () => {
    M.group('slab', () => {
      bx(M, -2.6, 3.4, -GW, GW, 3, GH - 2.4, 0.8, { m: 'cpOlive' });
      bx(M, 3, 5.2, -7.6, 7.6, 25.4, GH - 5, 0.7, { m: v ? 'cpGrey' : 'cpOlive', tint: v ? 1 : 1.12 });     // upper applique
      bx(M, 3, 5.6, -7.6, 7.6, 11, 24, 0.7, { m: v ? 'cpOlive' : 'cpGrey', tint: v ? 1.12 : 1 });           // lower applique
      for (const y of [-6.2, 6.2]) { for (const z of [27.2, GH - 7]) bolt(M, [5.1, y, z], [1, 0, 0], 0.75); for (const z of [12.8, 22.2]) bolt(M, [5.5, y, z], [1, 0, 0], 0.75); }
      M.box([0, 0, 14], [8, 0.35, 40], 0, { sub: 1, m: 'cpPit', clip: [[-1, 0, 0, 1.5], [0, 0, 1, -4]] });
      if (dmg) { G([4.6, v ? 4 : -4.6, v ? 33 : 17], [4.4, 5, 5.6], 1); G([4, v ? -5.5 : 5, 40], [5, 4.6, 5], 4); G([-3, v ? 3 : -2, 30], [3, 5, 6], 7); }
    });
    M.group('chev', () => { const m = dmg ? 'cpRed' : 'cpYel', cz = v ? 31.4 : 30.6; // chevrons pointing up
      if (!v) for (const s of [-1, 1]) for (const z of [0, 5.2]) M.box([5.35, s * 2.7, cz + z - 1.6], [0.35, 3.9, 1.15], 0.1, { m, rot: [s * -36, 0, 0] });
      else { slats(M, [5.4, 0, cz], 2, 2.3, [0.5, 5.4, 0.9], { m: 'cpGun', rot: [0, -90, 0] }); for (const s of [-1, 1]) M.box([5.8, s * 2.7, 17.4], [0.35, 3.9, 1.15], 0.1, { m, rot: [s * -36, 0, 0] }); }
    });
    M.group('cap', () => { bx(M, -4.6, 5, -GW, GW, GH - 3.4, GH - 0.6, 0.6, { m: 'cpDeckD' }); haz(M, -3.8, 4.2, -GW, GW, GH - 1.2, GH - 0.1, 'P.y+P.x', 3); if (v) M.tor([0.2, 0, GH + 0.7], 1.9, 0.6, { m: 'steel', rot: [90, 0, 90] }); else M.box([0.2, 0, GH + 0.4], [2.2, 1.6, 0.8], 0.3, { m: 'cpGun' });
      if (dmg) G([0, v ? -8 : 7, GH + 1], [8, 5.6, 6], 9); });
    M.group('back', () => { for (const s of [-1, 1]) { bx(M, -4.6, -2, s > 0 ? 6.3 : -8.7, s > 0 ? 8.7 : -6.3, 3, GH - 3, 0.5, { m: 'cpOliveD' }); }
      bx(M, -4.2, -2.2, -6.5, 6.5, 21.6, 24, 0.3, { m: 'cpOliveD' }); bx(M, -4.2, -2.2, -6.5, 6.5, 34, 36, 0.3, { m: 'cpOliveD' });
      if (v) { bx(M, -7, -2.2, -4.2, 4.2, 25.6, 33, 0.7, { m: 'cpGrey' }); bx(M, -7.4, -6.6, -2.8, 0.6, 27.4, 31.4, 0.2, { m: 'cpDeckD' }); M.sph([-7.1, 2.6, 30.6], 0.9, { m: 'cpLensO' }); }
      for (const [z, m] of [[18.6, 'cpRub'], [16.4, 'cpRub']]) M.cyl([-5.4, -GW, z], [-5.4, GW, z], 0.95, 0, { m }); M.box([-5, 0, 17.5], [1.8, 1.1, 2.6], 0.3, { m: 'steel' }); });
  });
  M.group('strut', () => { const y = v ? 0 : 0; // raked brace with a hydraulic ram
    M.cyl([-11.6, y, 3.6], [-3.4, y, 31], 2.1, 0.3, { m: 'cpGrey' }); M.cyl([-11.4, y, 5], [-8.2, y, 15.6], 2.9, 0.5, { m: 'cpOliveD' }); M.cyl([-8.3, y, 15.2], [-8, y, 16.4], 3.1, 0.3, { m: 'cpYel' });
    M.cyl([-11.6, -4, 4.8], [-11.6, 4, 4.8], 2, 0.4, { m: 'cpGun' }); M.cyl([-3.6, -4, 31], [-3.6, 4, 31], 1.7, 0.3, { m: 'cpGun' });
    M.cap([-11, 6.8, 4], [-4, 7.4, 20], 0.8, { m: 'cpGun' }); M.cap([-11, -6.8, 4], [-4, -7.4, 20], 0.8, { m: 'cpGun' }); });
  if (dmg) { M.group('hurt', () => { for (const [y, z, a] of [[v ? 3 : -5, v ? 34 : 18, 20], [v ? 6 : -2.6, v ? 31 : 15, -14]]) M.chain([[3, y, z], [6.5, y + a * 0.05, z + 2], [8.4, y + a * 0.1, z - 0.6]], [0.5, 0.45, 0.4], { m: 'cpRust' });
      M.box([10.5, v ? -4 : 3, 4.6], [3.4, 2.4, 0.5], 0.2, { m: 'cpGrey', rot: [14, 22, 30] }); });
    M.box([0.4, 0, 24], [5.6, 8.9, 21], 0.8, patch('cpSoot', 0.86, 0.15, 3 + v * 4)); }
  else M.box([0.4, 0, 18], [3.06, 8.88, 16], 0.8, patch('cpRust', 0.86, 0.16, 5 + v * 3));
  return M; };
/* the fence after it is blown: a sheared base, bent stumps, plates thrown to both sides */
MODELS.gone = v => { const M = new CM('gone' + v), r = rng(31 + v * 9);
  M.group('foot', () => { bx(M, -13, 12.4, -GW, GW, 0, 3.2, 0.7, { m: 'cpDeckD' }); for (const y of [-5.6, 5.6]) { bolt(M, [10.4, y, 3.1], [0, 0, 1], 1.1); bolt(M, [-11.2, y, 3.1], [0, 0, 1], 1.1); } haz(M, 11.4, 12.7, -GW, GW, 0.6, 2.8, 'P.y+P.z', 2.25);
    M.ell([0, v ? 3 : -3, 3.6], [9, 7, 2.6], { sub: 1, m: 'cpSoot', disp: '(fbm(P*0.6)-0.45)*3.0' }); M.ell([1, v ? 2 : -2, 1.2], [6, 5, 0.9], { m: 'cpEmber', disp: '(vnoise(P*1.2)-0.35)*2.4' }); });
  M.group('stump', () => { const z = v ? [9.5, 5] : [6, 11]; // torn slab: its top edge is jagged
    raw(M, [0.4, 0, 7], [3, GW, 7], q => `(${q}.z+3.6-(1.0-abs(fract(${q}.y*0.19+${f(v * 0.4)})-0.5)*2.0)*6.0-vnoise(${q}*0.7)*2.6-(${q}.y*${f(v ? 0.26 : -0.26)}))*0.5`, { m: 'cpOlive', rot: [0, v ? 12 : -9, 0] });
    M.chain([[-3, 6.6, 3], [-4.4, 7, z[0]], [-9, 8, z[0] + 1.6]], [1.2, 1.1, 0.8], { m: 'cpOliveD' }); M.chain([[-3, -6.6, 3], [-3.2, -7, z[1]], [0.6, -8, z[1] + 3]], [1.2, 1.1, 0.8], { m: 'cpOliveD' });
    M.chain([[-11.6, 0, 4], [-9.6, 0.6, 9], [-12.4, 3.4, 12.6]], [2, 1.8, 1.3], { m: 'cpGrey' }); M.cyl([-11.6, -4, 4.4], [-11.6, 4, 4.4], 2, 0.4, { m: 'cpGun' });
    for (const y of [-4, 1, 5]) M.chain([[0, y, 6], [1.4, y + 0.6, 11 + (y * 7 % 3)], [4, y + 2, 12.4]], [0.5, 0.45, 0.4], { m: 'cpRust' }); });
  M.group('bits', () => { // front plate face up, cap rail across, scraps
    if (!v) { M.box([20, 1, 1.4], [7.4, 6.8, 0.9], 0.4, { m: 'cpGrey', rot: [4, 6, 24] }); for (const s of [-1, 1]) M.frame([20, 1, 1.4], [4, 6, 24], () => M.box([20 + s * 0.2, 1 + s * 2.4, 2.45], [1, 3.4, 0.2], 0.1, { m: 'cpYel', rot: [0, 0, s * 38] })); }
    else { M.box([-19, -2, 1.6], [3.4, 8.4, 1.2], 0.5, { m: 'cpDeckD', rot: [6, -5, -32] }); M.box([-19, -2, 2.9], [2.6, 8.2, 0.3], 0.1, { m: 'cpYel', rot: [6, -5, -32] }); M.box([18, -3, 1.2], [6, 4.4, 0.8], 0.3, { m: 'cpOlive', rot: [-6, 8, -18] }); }
    for (let i = 0; i < 9; i++) { const s = 0.8 + r() * 1.5, a = r() * TAU, d = 13 + r() * 11; M.box([Math.cos(a) * d, Math.sin(a) * d * 0.7, s * 0.4], [s * 1.6, s, s * 0.5], 0.2, { m: ['cpGrey', 'cpOlive', 'cpDeckD', 'cpGun'][i % 4], rot: [r() * 40 - 20, r() * 40 - 20, r() * 360], g: 'b' + (i > 4) }); } });
  M.box([0, 0, 3], [13.2, 8.95, 3.3], 0.7, patch('cpSoot', 0.9, 0.17, 2 + v * 5));
  return M; };
/* end post with its warning lamp. 0 standing, 1 broken */
MODELS.post = b => { const M = new CM('post' + b);
  M.group('foot', () => { bx(M, -10, 10, -5.4, 5.4, 0, 4.2, 0.9, { m: 'cpDeckD' }); for (const x of [-7.6, 7.6]) for (const y of [-3, 3]) bolt(M, [x, y, 4.1], [0, 0, 1], 1); });
  const body = () => { M.group('body', () => { const c = [[0.7071, 0.7071, 0, 6.2], [0.7071, -0.7071, 0, 6.2], [-0.7071, 0.7071, 0, 6.2], [-0.7071, -0.7071, 0, 6.2]];
      M.box([0, 0, 25], [5.4, 4.6, 22], 0.6, { m: 'cpGrey', clip: c }); for (const [z, m] of [[12, 'cpYel'], [16.4, 'black'], [20.8, 'cpYel']]) M.box([0, 0, z], [5.5, 4.7, 2.2], 0.3, { m, clip: c.map(k => [k[0], k[1], 0, 6.3]) });
      M.box([5.2, 0, 33], [0.9, 2.6, 5.4], 0.4, { m: 'cpOliveD' }); M.box([-5.6, 0, 26], [1.6, 2.8, 7], 0.5, { m: 'cpOlive' }); });
    M.group('head', () => { M.box([0, 0, 47], [6.4, 5.5, 1.5], 0.6, { m: 'cpDeckD' }); M.cyl([0, 0, 48], [0, 0, 49.8], 3.7, 0.4, { m: 'cpGun' }); if (!b) { M.cyl([0, 0, 49.6], [0, 0, 53.4], 2.6, 1.2, { m: 'cpLensO' }); } else M.cyl([0, 0, 49.6], [0, 0, 51], 2.6, 0.4, { m: 'cpDead' });
      for (let i = 0; i < 4; i++) { const a = (i + 0.5) * TAU / 4; M.chain([[Math.cos(a) * 3.4, Math.sin(a) * 3.4, 49.4], [Math.cos(a) * 3.4, Math.sin(a) * 3.4, 53], [0, 0, 55]], [0.35, 0.35, 0.35], { m: 'cpGun' }); } }); };
  if (!b) body(); else { M.group('stub', () => { M.box([0, 0, 8], [5.4, 4.6, 5], 0.6, { m: 'cpGrey' }); M.ell([3, 0, 14], [6, 7, 4.5], { sub: 1, m: 'cpSoot', disp: '(fbm(P*0.6)-0.45)*3.0' }); }); M.frame([0, 0, 0], [0, 84, 24], body, [-1, -2, 7.4]); M.box([0, 0, 8], [5.7, 4.9, 5.3], 0.6, patch('cpSoot', 0.56, 0.16, 2)); }
  return M; };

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
  const dc = { dust: 0.3, dustC: [0.36, 0.34, 0.32] }, G = [[0, 0], [1, 0], [0, 1], [1, 1]];
  const S = [
    { name: 'camp-deck', cells: 1, model: () => m('d', MODELS.deck), yaw: () => 0, ppu: 3, dust: 0.22, dustC: dc.dustC, misc: { det: 0.4, ao: 0.8 }, pad: 4, meta: { top: DZ, corners: '(k + 0.5) * 30 degrees at radius 118' } },
    { name: 'camp-lamp', cells: 2, model: i => m('l' + i, () => MODELS.lamp(i)), key: i => '' + i, yaw: () => 0, ppu: 5, meta: { cells: ['lit', 'dead'], lamp: [0, 0, 12.4] } },
    { name: 'camp-gate', cells: 128, model: i => m('g' + (i >> 5), () => MODELS.gate(...G[i >> 5])), key: i => '' + (i >> 5), yaw: Y(32), ppu: 4.5, misc: { shadow: 0.8, det: 0.6 }, meta: { frames: 'cell = (design + 2 * damaged) * 32 + yaw', width: 18, h: GH } },
    { name: 'camp-gone', cells: 64, model: i => m('b' + (i >> 5), () => MODELS.gone(i >> 5)), key: i => '' + (i >> 5), yaw: Y(32), ppu: 4.5, misc: { shadow: 0.8, det: 0.6 }, meta: { frames: 'cell = design * 32 + yaw' } },
    { name: 'camp-post', cells: 32, model: i => m('p' + (i >> 4), () => MODELS.post(i >> 4)), key: i => '' + (i >> 4), yaw: Y(16), ppu: 4.5, misc: { det: 0.6 }, meta: { frames: 'cell = broken * 16 + yaw', lamp: [0, 0, 52] } },
    { name: 'camp-tent', cells: 16, model: () => m('t', MODELS.tent), yaw: Y(16), ppu: 4, misc: { det: 0.5 }, meta: { door: [30, 0, 16], front: '+x' } },
    { name: 'camp-flag', cells: FN, model: i => MODELS.flag(i), key: i => 'f' + i, yaw: () => 0, ppu: 4.5, misc: { shadow: 0.7, det: 0.6 }, meta: { frames: 'cell = wave frame, wind towards +x', n: FN } },
    { name: 'camp-crate', cells: 32, model: i => m('c' + (i >> 4), () => MODELS.crate(i >> 4)), key: i => '' + (i >> 4), yaw: Y(16), ppu: 5, meta: { frames: 'cell = restocking * 16 + yaw', lamp: [14.5, 15.6, 15.8] } },
    { name: 'camp-radio', cells: 16, model: () => m('r', MODELS.radio), yaw: Y(16), ppu: 5, meta: { lantern: [-2.6, -10, 24] } },
  ].map(s => Object.assign({ q: 0.88 }, dc, s));
  if (o.st) for (const s of S) { const a = o.st.split(',').map(Number).filter(i => i < s.cells), mo = s.model, k = s.key, y = s.yaw; if (!a.length) a.push(0); s.cells = a.length; s.model = i => mo(a[i]); if (k) s.key = i => k(a[i]); s.yaw = i => y(a[i]); }
  return p25bakeAll(S, o); };
})();
