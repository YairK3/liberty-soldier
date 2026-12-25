/* 2.5D set `prop`: battle props (wrecked pod, broken sentry, bunker, fallen soldier + flag), points of interest (gun battery, shells,
   radar mast + dish, Warden strongbox, downed courier) and ash-planet debris. All weathered, half buried and dusted with ash.
   node tools/bake/p25-run.mjs prop [only=pod,gun,...]
   Several shapes here are one "raw" primitive: a box that only bounds a GLSL distance written by hand (folded lattices, bolt circles,
   parabolic dishes, wire coils, cloth), so a mast full of bracing costs three primitives instead of sixty. */
'use strict';
(() => {
// ---------- materials ----------
mat25('prAsh', { col: '#232120', rough: 0.98, det: 'leather', wear: 0.1, grime: 0.2 });
mat25('prRock', { col: '#454240', rough: 0.95, det: 'concrete', wear: 0.5, grime: 0.4 });
mat25('prSoot', { col: '#1b1918', rough: 0.9, det: 'poly', wear: 0, grime: 0.2 });
mat25('prDark', { col: '#0b0b0c', rough: 0.9, det: 'none', wear: 0 });
mat25('prRust', { col: '#4f3020', rough: 0.88, metal: 0.25, det: 'leather', wear: 0.4 });
mat25('prRustD', { col: '#32231b', rough: 0.9, metal: 0.2, det: 'leather', wear: 0.5 });
mat25('prPod', { col: '#737a7e', rough: 0.45, metal: 0.45, det: 'paint', wear: 1 });
mat25('prPodD', { col: '#454a4e', rough: 0.5, metal: 0.55, det: 'paint', wear: 1 });
mat25('prYel', { col: '#d09a24', rough: 0.6, metal: 0.05, det: 'paint', wear: 1 });
mat25('prRed', { col: '#87301e', rough: 0.6, metal: 0.05, det: 'paint', wear: 1 });
mat25('prSand', { col: '#6b604b', rough: 0.95, det: 'leather', wear: 0.2, grime: 0.9 });
mat25('prSandD', { col: '#585040', rough: 0.95, det: 'leather', wear: 0.2, grime: 0.9 });
mat25('prConc', { col: '#625f58', rough: 0.95, det: 'concrete', wear: 0.7, grime: 0.8, bump: 1 });
mat25('prConcD', { col: '#474541', rough: 0.95, det: 'concrete', wear: 0.7, grime: 0.8 });
mat25('prStain', { col: '#393633', rough: 0.95, det: 'poly', wear: 0 });
mat25('prHull', { col: '#7c877a', rough: 0.45, metal: 0.25, det: 'paint', wear: 1 });
mat25('prHullD', { col: '#5b6858', rough: 0.5, metal: 0.25, det: 'paint', wear: 1 });
mat25('prVault', { col: '#6d6b76', rough: 0.6, metal: 0.25, det: 'concrete', wear: 0.8, grime: 0.8 });
mat25('prVaultD', { col: '#454350', rough: 0.55, metal: 0.35, det: 'plate', wear: 0.7 });
mat25('prViolet', { col: '#2a1638', rough: 0.3, det: 'none', wear: 0, emis: [0.55, 0.28, 0.95] });
mat25('prEmber', { col: '#1a0703', rough: 0.9, det: 'none', wear: 0, emis: [0.62, 0.13, 0.015] });
mat25('prLamp', { col: '#23343c', rough: 0.12, metal: 0.1, det: 'glass', wear: 0 });
mat25('prFlag', { col: '#c08c1e', rough: 0.92, det: 'leather', wear: 0, grime: 0.3 });
mat25('prNavy', { col: '#1c2536', rough: 0.92, det: 'leather', wear: 0, grime: 0.3 });
mat25('prWood', { col: '#544431', rough: 0.92, det: 'leather', wear: 0.4 });
mat25('prDrab', { col: '#5d6440', rough: 0.6, metal: 0.15, det: 'paint', wear: 1 });
mat25('prGun', { col: '#59634a', rough: 0.5, metal: 0.25, det: 'paint', wear: 1 });
mat25('prGunD', { col: '#3b4233', rough: 0.52, metal: 0.35, det: 'paint', wear: 1 });
mat25('prDish', { col: '#8b8f8c', rough: 0.45, metal: 0.25, det: 'paint', wear: 0.9 });

// ---------- helpers ----------
/* the core prints a clip plane as `dot(P,n)-d`, which breaks when d is negative (`--`): hand it a number that prints itself in brackets */
class PM extends P25Model { _clip(o, c, R) { const k = super._clip(o, c, R); return k && k.map(p => p[3] < 0 ? [p[0], p[1], p[2], { valueOf: () => p[3], toFixed: n => `(${p[3].toFixed(n)})` }] : p); }
  /* noise relief makes the distance grow too fast, the marcher then lands inside the surface and the spot shades black: scale the distance down
     near the surface (farther out it stays true, or ground occlusion and soft shadows would spread) */
  _add(p) { super._add(p); const o = p.o; if (o.disp && !o.exact) { const e = p25primDist(Object.assign({}, p, { o: { sym: o.sym } })), s = o.ds || 0.6; o.disp = `(${p25f(s)}*(${o.disp})-${p25f(1 - s)}*${o.sub ? `(${e})` : `min(${e},1.6)`})`; } return this; } }
const TAU = Math.PI * 2, f = p25f, rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/* a hand-written distance e(q) (q = local point as GLSL text) inside a bounding box; works inside frames */
function raw(M, c, h, e, o = {}) { const R = M._R(Object.assign({}, M.def, o)), cc = M.pt(c), q = `(${p25mat3(R)}*(P-${p25v3(cc)}))`, bx = `sdBox(${q},${p25v3(h)},0.0)`;
  return M.box(c, h, 0, Object.assign({}, o, { exact: 1, disp: `max(${bx},${e(q)})-${bx}` })); }
/* n bolts on a circle in the local xy plane */
function bolts(M, c, R0, n, r, o = {}) { const s = TAU / n; return raw(M, c, [R0 + r, R0 + r, r], q => { const a = `(mod(atan(${q}.y,${q}.x),${f(s)})-${f(s / 2)})`, l = `length(${q}.xy)`; return `(length(vec3(${l}*cos(${a})-${f(R0)},${l}*sin(${a}),${q}.z))-${f(r)})`; }, o); }
/* 2n+1 bolts along local x, pitch p */
function row(M, c, n, p, r, o = {}) { return raw(M, c, [n * p + r, r, r], q => `(length(vec3(${q}.x-${f(p)}*clamp(floor(${q}.x/${f(p)}+0.5),${f(-n)},${f(n)}),${q}.yz))-${f(r)})`, o); }
/* 2n+1 boxes (louvres, ribs, slats) along local x */
function slats(M, c, n, p, h, o = {}) { return raw(M, c, [n * p + h[0], h[1], h[2]], q => `sdBox(vec3(${q}.x-${f(p)}*clamp(floor(${q}.x/${f(p)}+0.5),${f(-n)},${f(n)}),${q}.yz),${p25v3(h)},0.0)`, o); }
/* square lattice mast along local z from -L to L, half width w0 at the bottom and w1 at the top, n bays */
function lattice(M, c, L, w0, w1, n, rc, rb, o = {}) {
  const W = Math.max(w0, w1) + rc, bay = 2 * L / n, t = q => `((${q}.z+${f(L)})/${f(2 * L)})`, w = q => `mix(${f(w0)},${f(w1)},${t(q)})`, m = o.m, mb = o.mb || m, oo = Object.assign({}, o); delete oo.mb;
  raw(M, c, [W, W, L], q => `((length(abs(${q}.xy)-vec2(${w(q)}))-${f(rc)})*0.96)`, oo); // four legs
  const u = q => `abs(2.0*fract(${t(q)}*${f(n)})-1.0)`, wm = (w0 + w1) / 2, cs = bay / Math.hypot(bay, 2 * wm);
  const face = (q, a, b) => `(length(vec2((abs(${q}.${a})-${w(q)}*${u(q)})*${f(cs)},abs(${q}.${b})-${w(q)}))-${f(rb)})`;
  raw(M, c, [W, W, L], q => `(max(min(${face(q, 'x', 'y')},${face(q, 'y', 'x')}),max(abs(${q}.x),abs(${q}.y))-${w(q)}-${f(rc)})*0.9)`, Object.assign({}, oo, { m: mb })); // X bracing on all faces
  const zz = q => `(${q}.z-${f(bay)}*floor(${q}.z/${f(bay)}+0.5${n % 2 ? '+0.5' : ''})${n % 2 ? '+' + f(bay / 2) : ''})`;
  raw(M, c, [W, W, L], q => `(length(vec2(max(abs(${q}.x),abs(${q}.y))-${w(q)},${zz(q)}))-${f(rb * 1.15)})`, Object.assign({}, oo, { m: mb })); // horizontals
}
/* paint / soot / rust patch: draw the same shape again, a hair bigger, showing only where the noise is high */
const patch = (m, th = 0.5, sc = 0.22, s = 0, o = {}) => Object.assign({ m, disp: `max(0.0,(${f(th + 0.16)}-vnoise(P*${f(sc)}+${f(s)})-0.3*vnoise(P*${f(sc * 5)})-0.26*vnoise(P*${f(Math.max(1.6, sc * 14))}))*2.0)` }, o);
const lump = (a = 1, sc = 0.3) => `(vnoise(P*${f(sc)})-0.5)*${f(a)}+(vnoise(P*${f(sc * 4)})-0.5)*${f(a * 0.25)}`;
/* drifted ash against an object */
function drift(M, x, y, rx, ry, h, rz = 0, o = {}) { M.ell([x, y, -h * 0.8], [rx * 1.12, ry * 1.12, h * 1.8], Object.assign({ m: 'prAsh', k: 0.9, rot: [0, 0, rz], disp: lump(Math.min(2.4, h * 0.6), 0.24), g: 'ash' }, o)); }
function rocks(M, r, n, R0, R1, s0, s1, m = 'prRock', a0 = 0, a1 = TAU) { for (let i = 0; i < n; i++) { const a = a0 + r() * (a1 - a0), d = R0 + r() * (R1 - R0), s = s0 + r() * r() * (s1 - s0), cl = () => { const u = r() * TAU, v = 0.2 + r() * 0.7, h = Math.hypot(1, v); return [Math.cos(u) / h, Math.sin(u) / h, v / h, s * (0.45 + r() * 0.3)]; };
  M.box([Math.cos(a) * d, Math.sin(a) * d, s * 0.1], [s * 1.2, s * (0.7 + r() * 0.5), s * (0.5 + r() * 0.4)], s * 0.08, { m, clip: [cl(), cl(), cl()], rot: [r() * 40 - 20, r() * 40 - 20, r() * 360], tint: 0.6 + r() * 0.35, g: 'rk' + (i / 6 | 0) }); } }
function bag(M, r, x, y, z, rz, s = 1, o = {}) { M.box([x, y, z + 2.9 * s], [7.2 * s, 4.5 * s, 3.1 * s], 2.9 * s, Object.assign({ m: r() < 0.5 ? 'prSand' : 'prSandD', tint: 0.8 + r() * 0.35, rot: [r() * 8 - 4, r() * 8 - 4, rz + r() * 10 - 5], k: 0, disp: '(vnoise(P*0.45)-0.5)*1.3' }, o)); }
function shell(M, p, d, s = 1, ms = 1) { const at = t => [p[0] + d[0] * t * s, p[1] + d[1] * t * s, p[2] + d[2] * t * s]; // 24 long along d, centred on p
  M.cyl(at(-12), at(3.4), 3.5 * s, 0.35, { m: 'brass' }); M.cyl(at(-12.3), at(-11), 3.9 * s, 0.3, { m: 'brass', tint: 0.8 }); M.cyl(at(-10.6), at(-10), 3.62 * s, 0.05, { m: 'prDark' });
  M.cyl(at(3.4), at(6.4), 3.3 * s, 0.15, { m: 'prGunD' }); M.cyl(at(4.4), at(5.5), 3.42 * s, 0.1, { m: 'prRed' }); M.cone(at(6.2), at(11), 3.2 * s, 1.1 * s, { m: 'prGunD', k: 0.4 }); M.cyl(at(10.4), at(12.4), 0.9 * s, 0.2, { m: 'steel' }); }

/* an empty primitive: it only widens the layer's bounding sphere, so the soft ground shadow of something high up isn't cut off */
const halo = (M, c, r) => M.group('halo', () => M.ell(c, [r, r, r], { m: 'prDark', clip: [[0, 0, 1, -2000]] }));
const MODELS = {};
/* ---------- wrecked drop pod: nose buried, tail in the air, side hatch blown ---------- */
MODELS.pod = () => { const M = new PM('pod'), r = rng(11);
  M.frame([0, 0, 0], [38, 24, 0], () => {
    M.group('hull', () => {
      M.cyl([-29, 0, 0], [15, 0, 0], 11, 0.8, { m: 'prPod' });
      M.cone([15, 0, 0], [30, 0, 0], 10.9, 5, { m: 'prPodD', k: 0.5 });
      for (const x of [-20, -9, 4, 14]) M.tor([x, 0, 0], 11.05, 0.32, { sub: 1, m: 'prDark', rot: [0, 90, 0] });
      M.cyl([-17.5, 0, 0], [-11.5, 0, 0], 11.12, 0.1, { m: 'prYel' });
      M.cyl([-19.4, 0, 0], [-18.6, 0, 0], 11.12, 0.1, { m: 'prYel' });
      M.cyl([-28, 0, 0], [14, 0, 0], 11.17, 0.1, patch('prSoot', 0.78, 0.13, 3));
      M.box([-2.5, 8, 1], [6.8, 9, 7], 1.2, { sub: 1, m: 'prSoot' });     // the hatch opening
      M.cyl([-32, 0, 0], [-22, 0, 0], 8.4, 0.5, { sub: 1, m: 'prSoot' }); }); // open tail
    M.group('hatch', () => { // frame lip and what is left of the seat
      M.box([-2.5, 10.2, 1], [8.1, 1.3, 8.2], 0.5, { m: 'prPodD' }); M.box([-2.5, 10, 1], [6.6, 3, 6.8], 0.9, { sub: 1, m: 'prSoot' });
      M.box([-4, -1, -4], [5, 5, 1.6], 1, { m: 'strap' }); M.box([-7.6, -1, 1], [1.5, 5, 6], 1, { m: 'strap' }); M.box([-6, -1.6, 1], [0.5, 0.7, 6], 0.2, { m: 'prYel' });
      M.box([4, 3, -2], [0.6, 2.8, 3], 0.3, { m: 'gun' }); });
    M.group('tail', () => {
      M.tor([-29, 0, 0], 9.7, 1.3, { m: 'prPodD', rot: [0, 90, 0] }); bolts(M, [-30.1, 0, 0], 9.7, 14, 0.45, { m: 'steel', rot: [0, 90, 0] });
      M.ell([-24, 0, -2], [2, 5, 4], { m: 'prEmber', disp: '(vnoise(P*0.9)-0.3)*6.0' });
      for (let k = 0; k < 4; k++) { const a = 0.5 + k * 1.5; M.cap([-25, Math.cos(a) * 6, Math.sin(a) * 6], [-33 - k, Math.cos(a) * 5 + k - 1, Math.sin(a) * 5 - 5], 0.4, { m: k % 2 ? 'red' : 'black' }); } });
    // tail fins, one snapped short, with leading-edge strips
    for (let k = 0; k < 4; k++) { const a = 45 + k * 90, L = k === 2 ? 4 : 9; M.frame([0, 0, 0], [a, 0, 0], () => M.group('fin' + k, () => {
      M.box([-22, 0, 10 + L], [8, 0.75, L], 0.35, { m: 'prPodD', clip: [[0.72, 0, 0.69, 6]] });
      M.box([-22, 0, 11.4], [8.6, 1.5, 1.2], 0.4, { m: 'prPod' });
      if (k !== 2) M.box([-26.5, 0, 9 + L * 1.75], [2.4, 0.95, 1.5], 0.2, { m: 'prYel' }); })); }
    // stringers and thruster pods
    M.group('ribs', () => { raw(M, [-3, 0, 0], [17, 12.2, 12.2], q => { const l = `length(${q}.yz)`, a = `(mod(atan(${q}.z,${q}.y),${f(TAU / 6)})-${f(TAU / 12)})`; return `sdBox(vec3(${q}.x,${l}*cos(${a})-11.0,${l}*sin(${a})),vec3(16.6,0.9,0.75),0.2)`; }, { m: 'prPodD' }); M.box([-2.5, 11, 1], [6.7, 4, 6.9], 0.6, { sub: 1, m: 'prSoot' }); });
    for (const a of [100, 260]) M.frame([0, 0, 0], [a, 0, 0], () => M.group('th' + a, () => { M.box([8, 0, 11.8], [5, 2.6, 1.9], 0.8, { m: 'prPod' }); M.cone([4, 0, 12.6], [0.4, 0, 14], 1.2, 1.9, { m: 'gun' }); M.sph([-0.6, 0, 14.6], 1.5, { m: 'prSoot' }); }));
  }, [0, 0, 14]);
  // the blown hatch leaning in the ash, and two armour petals
  M.group('door', () => { M.box([-8, 25, 5], [7, 0.9, 7], 0.6, { m: 'prPod', rot: [52, 8, 12] }); M.box([-8, 25.7, 5.6], [5, 0.7, 1.1], 0.2, { m: 'prYel', rot: [52, 8, 12] }); M.box([-8, 26, 5], [4.6, 0.8, 4.6], 0.4, { sub: 1, m: 'prPodD', rot: [52, 8, 12] }); });
  M.group('pet', () => { M.box([16, 20, 4], [8, 5, 0.8], 0.35, { m: 'prPodD', rot: [28, -30, 40], clip: [[0.6, 0.8, 0, 5]] }); slats(M, [16, 20, 4.8], 2, 3, [0.5, 4, 0.5], { m: 'gun', rot: [28, -30, 40] });
    M.box([-30, -17, 3], [7, 5, 0.8], 0.35, { m: 'prPod', rot: [-20, 24, -30], clip: [[0.7, -0.7, 0, 5]] }); M.box([-30, -17, 3.9], [1.4, 4.4, 0.3], 0.1, { m: 'prYel', rot: [-20, 24, -30] }); });
  drift(M, 24, 1, 17, 17, 8); drift(M, 6, -13, 20, 9, 5, 8); drift(M, 8, 13, 15, 7, 3.2, -14); drift(M, -14, 2, 17, 11, 2.5);
  rocks(M, r, 13, 22, 38, 1, 3.4); return M; };

/* ---------- broken sentry: tripod with a snapped leg, head slumped, optic burnt out ---------- */
MODELS.sentry = () => { const M = new PM('sentry'), r = rng(23);
  M.group('hub', () => { M.cyl([0, 0, 9], [0, 0, 17], 5.4, 1, { m: 'prPodD' }); M.cyl([0, 0, 15], [1, 0, 21], 4, 0.6, { m: 'gun' }); bolts(M, [0, 0, 13], 5.5, 8, 0.7, { m: 'steel' }); M.tor([0, 0, 16.6], 5, 0.7, { m: 'prYel' }); });
  const leg = (a, broken) => M.frame([0, 0, 0], [0, 0, a], () => M.group('leg' + a, () => {
    M.cap([4, 0, 13], [broken ? 11 : 13, 0, 11], 2.1, { m: 'prPod' }); M.sph([broken ? 11.5 : 13.5, 0, 11], 2.7, { m: 'gun' });
    if (broken) { M.box([16, 1, 4.6], [6, 1.6, 1.3], 0.4, { m: 'prPodD', rot: [0, 42, 24] }); M.cyl([14, -1, 1], [22, -3, 1.4], 1, 0.2, { m: 'steel' }); }
    else { M.box([17, 0, 5.5], [6.6, 1.7, 1.5], 0.5, { m: 'prPod', rot: [0, 56, 0] }); M.cyl([9, 0, 7], [17, 0, 5], 0.8, 0.1, { m: 'steel' }); M.box([21, 0, 1], [4, 3.6, 1], 0.5, { m: 'prPodD' }); M.box([21, 0, 2], [2, 2.4, 0.5], 0.3, { m: 'prYel' }); } }));
  leg(20); leg(150, 1); leg(262);
  // the head: nose down, rolled to one side
  M.frame([0, 0, 0], [14, 20, 0], () => {
    M.group('head', () => {
      M.box([-2, 0, 0], [11.5, 8.4, 6.6], 1.4, { m: 'prPod', clip: [[0.7, 0, 0.71, 9.6], [-0.7, 0, 0.71, 11.4]] });
      M.box([-2, 0, 6.4], [6.8, 5.6, 0.9], 0.4, { m: 'prPodD' }); M.box([-2, -8.2, 0], [7, 0.7, 4], 0.3, { m: 'prPodD' }); M.box([-2, 8.2, 0], [7, 0.7, 4], 0.3, { m: 'prPodD' });
      M.box([3.2, 0, 0], [0.25, 9, 7], 0, { sub: 1, m: 'prDark' }); M.box([-9, 0, 0], [0.25, 9, 7], 0, { sub: 1, m: 'prDark' });
      M.box([-5.6, 0, 0.2], [1.5, 8.55, 6.75], 1.2, { m: 'prYel' });
      M.ell([1, 4, 7.6], [4.6, 4.2, 3.4], { sub: 1, m: 'prSoot', disp: '(vnoise(P*0.9)-0.5)*1.8' }); // the hole where the optic was
      M.ell([1, 4, 4.4], [2.6, 2.4, 1.2], { m: 'prEmber', disp: '(vnoise(P*1.1)-0.3)*4.0' });
      M.box([-2, 0, 0], [11.56, 8.46, 6.66], 1.4, patch('prSoot', 0.8, 0.16, 8, { clip: [[0.7, 0, 0.71, 9.66], [-0.7, 0, 0.71, 11.46]] })); });
    M.group('louv', () => { slats(M, [-2, 8.9, 0], 3, 1.7, [0.45, 0.5, 2.8], { m: 'gun', rot: [0, 0, 0] }); row(M, [-2, 0, 7.3], 1, 5.6, 0.5, { m: 'steel' }); });
    for (const y of [-3.1, 3.1]) M.group('brl' + y, () => { const d = y > 0 ? 6 : 0;
      M.box([10, y, -1.5], [3.4, 2.4, 2.8], 0.7, { m: 'gun' }); M.cyl([12, y, -1.5], [27 - d, y, -1.5], 1.35, 0.1, { m: 'gun' }); M.cyl([15, y, -1.5], [20, y, -1.5], 2, 0.3, { m: 'prPodD' });
      if (!d) { M.cyl([25, y, -1.5], [29, y, -1.5], 2, 0.4, { m: 'prPodD' }); M.box([27, y, -1.5], [0.5, 3, 1], 0, { sub: 1, m: 'prDark' }); } });
    // torn optic housing hanging off the side, snapped aerial
    M.group('opt', () => { M.cyl([4, 9, 5], [9, 12.5, 2.5], 2.2, 0.4, { m: 'gun' }); M.sph([9.6, 13, 2.2], 1.7, { m: 'glass' }); M.chain([[2, 6, 6], [2.4, 9, 8], [4, 10, 5]], [0.5, 0.5, 0.5], { m: 'red' }); M.chain([[-9, -5, 6], [-10, -6, 15], [-14, -9, 20]], [0.45, 0.4, 0.3], { m: 'black' }); });
  }, [0, 0, 26]);
  M.group('ammo', () => { M.box([-4, -21, 5], [6.4, 4, 5], 0.7, { m: 'prDrab', rot: [0, 12, 14] }); M.box([-4, -21, 5], [6.5, 4.1, 0.8], 0.2, { m: 'prYel', rot: [0, 12, 14] }); M.box([-4.8, -21, 10.2], [6.6, 4.3, 0.9], 0.4, { m: 'prDrab', rot: [-24, 12, 14] }); });
  M.group('belt', () => { const b = [[-3, -17, 9], [0, -13, 8], [2, -10, 12], [1, -8, 18], [2, -7, 23]]; for (let i = 0; i + 1 < b.length; i++) for (let j = 0; j < 3; j++) { const t = j / 3, p = b[i].map((v, k) => v + (b[i + 1][k] - v) * t); M.cap([p[0] - 1.8, p[1], p[2]], [p[0] + 1.8, p[1], p[2]], 0.75, { m: 'brass' }); } });
  drift(M, 2, 2, 13, 12, 3); drift(M, 20, 8, 9, 8, 3); drift(M, -7, -22, 10, 7, 2.4); rocks(M, r, 9, 18, 30, 0.8, 2.6); return M; };

/* ---------- bunker: sandbag and concrete strongpoint, one corner blown in ---------- */
MODELS.bunker = () => { const M = new PM('bunker'), r = rng(37);
  const cl = [[0.8, 0, 0.6, 28]]; // the sloped front
  M.group('body', () => {
    M.box([-2, 0, 14], [22, 19, 15], 1.2, { m: 'prConc', clip: cl });
    M.box([-3, 0, 31], [23, 21.5, 3], 0.9, { m: 'prConc', tint: 1.08 }); M.box([-5, 0, 35.2], [14, 13, 1.6], 0.7, { m: 'prConcD' });
    slats(M, [-3, 21.6, 31], 5, 4, [0.2, 0.5, 3.2], { m: 'prConcD', sub: 1 }); // formwork joints
    M.box([-2, 0, 9.2], [23, 20, 0.22], 0, { sub: 1, m: 'prConcD' }); M.box([-2, 0, 19], [23, 20, 0.22], 0, { sub: 1, m: 'prConcD' });
    M.box([20, 0, 21], [13, 14, 3.1], 0.5, { sub: 1, m: 'prSoot' });      // firing slit
    M.box([-3, 21, 20.5], [7, 13, 3], 0.5, { sub: 1, m: 'prSoot' });      // side slit
    M.box([-26, 3, 11], [10, 6, 12], 0.6, { sub: 1, m: 'prSoot' });        // back door
    M.ell([17, -20, 30], [14, 13, 14], { sub: 1, m: 'prConcD', disp: '(vnoise(P*0.32)-0.5)*9.0+(vnoise(P*1.1)-0.5)*2.0' }); // the blown corner
    M.ell([12, 18, 33], [5, 4, 4], { sub: 1, m: 'prConcD', disp: '(vnoise(P*0.6)-0.5)*3.5' });
    M.box([-2, 0, 14], [22.05, 19.05, 15.05], 1.2, patch('prStain', 0.8, 0.09, 5, { clip: [[0.8, 0, 0.6, 28.05], [0, 0, 1, 14]] })); });
  M.group('steel', () => { // slit hoods, door frame, vent, ladder rungs
    M.box([23, 0, 25.6], [2.6, 14.6, 0.8], 0.3, { m: 'prRust', rot: [0, 20, 0] }); M.box([-3, 20.6, 24.8], [8.4, 2, 0.8], 0.3, { m: 'prRust', rot: [-16, 0, 0] }); M.box([-3, 19.6, 16.6], [8, 1, 0.7], 0.2, { m: 'prRustD' });
    M.box([-24.6, 3, 11.5], [1, 8, 13], 0.4, { m: 'prRustD' }); M.box([-24.6, 3, 11], [3, 6, 11.8], 0.4, { sub: 1, m: 'prSoot' });
    M.box([-30, -7, 11], [6.2, 0.8, 11], 0.3, { m: 'prRust', rot: [4, 0, 36] }); // the door, hanging open
    M.cyl([-14, 9, 34], [-14, 9, 43], 2, 0.3, { m: 'prRustD' }); M.cyl([-14, 9, 42], [-14, 9, 44.4], 3.4, 0.7, { m: 'prRust' });
    M.cap([-9, -11, 36], [-10, -11.5, 60], 0.45, { m: 'gun' }); M.cap([-10, -11.5, 60], [-15, -13, 66], 0.35, { m: 'gun' }); });
  M.group('rebar', () => { for (let k = 0; k < 9; k++) { const t = k / 8, a = 2.6 + t * 1.9, x = 17 + Math.cos(a) * 12, y = -20 - Math.sin(a) * -1 * 12 * (a > 3.2 ? -1 : 1); const p = [4 + k * 1.9, -10 - (k % 3) * 2.4, 30 - k * 2.2]; M.cap(p, [p[0] + 4 + r() * 4, p[1] - 5 - r() * 3, p[2] + r() * 6 - 1], 0.4, { m: 'prRust' }); } });
  // rubble under the blown corner
  for (let k = 0; k < 11; k++) { const s = 1.8 + r() * 4; M.box([15 + r() * 15, -17 - r() * 13, s * 0.6 + r() * 3], [s, s * 0.8, s * 0.6], 0.4, { m: k % 3 ? 'prConc' : 'prConcD', rot: [r() * 80, r() * 80, r() * 180], g: 'rub' + (k / 6 | 0) }); }
  // sandbags: a parapet round the front in three courses, a few on the roof
  const arc = (n, a0, a1, z, g, skip = -1) => { for (let k = 0; k < n; k++) { if (k === skip) continue; const a = (a0 + (a1 - a0) * k / (n - 1)) , x = 2 + Math.cos(a) * 40, y = Math.sin(a) * 37; bag(M, r, x, y, z, a * 180 / Math.PI + 90, 1.05, { g: g + (k / 5 | 0) }); } };
  arc(9, -0.75, 2.15, 0, 'b0'); arc(8, -0.57, 1.97, 5.2, 'b1'); arc(6, -0.02, 1.79, 10.4, 'b2', 4);
  for (const [x, y, z, a] of [[8, 14, 34, 0], [-6, 17, 34, 4], [13, 3, 34, 88], [2, 15, 39, 8], [-29, 20, 0, 70], [-27, 30, 0, 20], [44, -30, 0, 130]]) bag(M, r, x, y, z, a, 1, { g: 'b3' + (z > 0 ? 'r' : 'g') });
  M.group('crate', () => { M.box([-34, 12, 5], [5, 7, 5], 0.6, { m: 'prDrab', rot: [0, 0, 18] }); M.box([-34, 12, 5], [5.2, 7.2, 1], 0.3, { m: 'prYel', rot: [0, 0, 18] }); M.box([-34, 12, 10.2], [5.4, 7.4, 0.8], 0.3, { m: 'prDrab', rot: [8, 6, 22] }); });
  drift(M, 24, -24, 19, 13, 4.5); drift(M, 0, 30, 30, 8, 3); drift(M, -30, 2, 13, 14, 2.4); drift(M, 34, 10, 9, 22, 3); rocks(M, r, 6, 46, 54, 1, 2.6); return M; };

/* ---------- fallen soldier by the colours: lies beside a cairn that holds the flag pole (pole = the origin) ---------- */
MODELS.fallen = () => { const M = new PM('fallen'), r = rng(41);
  M.group('cairn', () => { for (let k = 0; k < 9; k++) { const a = k / 9 * TAU, s = 3.2 + r() * 1.6; M.box([Math.cos(a) * 5.4, Math.sin(a) * 5.4, 1.4 + (k % 2) * 1.6], [s, s * 0.8, s * 0.7], 1, { m: 'prRock', rot: [r() * 40, r() * 40, r() * 180], tint: 0.9 + r() * 0.4 }); } M.cyl([0, 0, 0], [0, 0, 7], 3.4, 1, { m: 'prRock' }); });
  M.frame([0, 0, 0], [0, 0, -14], () => { // on his back, head towards -x, one knee up
    M.group('cape', () => { M.box([-2, 1, 0.8], [22, 12, 0.9], 0.8, { m: 'cape', clip: [[0.6, 0.8, 0, 17], [0.6, -0.8, 0, 17], [-0.6, 0.8, 0, 17]], disp: '(sin(P.x*0.35+P.y*0.9)+sin(P.y*0.6-P.x*0.2))*0.4+(vnoise(P*0.5)-0.5)*1.6' }); M.box([20, 1, 1.6], [1.2, 9, 0.8], 0.3, { m: 'capeTrim', disp: '(vnoise(P*0.6)-0.5)*1.4' }); });
    M.group('torso', () => { M.box([-9, 0, 5.4], [9, 7.6, 4.4], 2.6, { m: 'armour' }); M.box([-12, 0, 8.6], [5, 6, 1.8], 1, { m: 'armour', k: 0.4 }); M.box([-12, 0, 10], [0.4, 6.4, 1.2], 0, { sub: 1, m: 'prDark' }); M.box([-14.5, 0, 9.9], [1, 5, 0.7], 0.2, { m: 'trim' }); M.box([-3, 0, 5.6], [2.4, 6.6, 3.6], 1.4, { m: 'suit' }); M.box([1, 0, 5.4], [3, 7, 3.8], 1.6, { m: 'armourD' }); M.box([0.6, 5, 8], [1.8, 1.8, 1.6], 0.5, { m: 'canvas' }); M.box([0.6, -5, 8], [1.8, 1.8, 1.6], 0.5, { m: 'canvas' }); });
    M.group('arms', () => { M.ell([-14, 9.8, 6], [4.4, 3.6, 4.2], { m: 'armour' }); M.ell([-14, -9.8, 6], [4.4, 3.6, 4.2], { m: 'armour' }); M.box([-14, 10.4, 9.4], [1.3, 2.4, 0.7], 0.3, { m: 'trim', rot: [-30, 0, 0] }); M.box([-14, -10.4, 9.4], [1.3, 2.4, 0.7], 0.3, { m: 'trim', rot: [30, 0, 0] });
      M.cone([-12, 11, 5], [-5, 18, 3], 2.4, 2, { m: 'suit' }); M.cone([-5, 18, 3], [3, 17, 2.4], 2.6, 2, { m: 'armourD' }); M.ell([5.5, 16.5, 2.2], [2.6, 2, 1.6], { m: 'glove' });
      M.cone([-12, -11, 5], [-6, -12, 6], 2.4, 2.1, { m: 'suit' }); M.cone([-6, -12, 6], [-3, -3, 10.4], 2.5, 2, { m: 'armourD' }); M.ell([-2.4, -0.8, 11], [2, 2.6, 1.6], { m: 'glove' }); });
    M.group('head', () => { M.ell([-23, -1, 6], [6, 5.6, 5.8], { m: 'helmet' }); M.ell([-24.2, -0.4, 9], [3.2, 4.4, 3], { m: 'glass' }); M.box([-20.5, -1, 9.6], [0.8, 4.4, 1.8], 0.4, { m: 'armourD', rot: [0, 20, 0] }); M.box([-24, -1, 6], [5, 0.9, 6.1], 0.6, { m: 'trim' }); });
    M.group('legs', () => { M.cone([3, 4, 5], [14, 6, 13], 3.9, 3.2, { m: 'trouser' }); M.box([15, 6, 14], [2.2, 2.8, 2.6], 1, { m: 'armour', rot: [0, 40, 0] }); M.cone([15, 6, 12], [20, 7, 4], 2.9, 2.5, { m: 'armourD' }); M.box([22, 7.4, 2], [4, 2.4, 2], 1.2, { m: 'boot' });
      M.cone([3, -4, 5], [15, -8, 4], 3.9, 3, { m: 'trouser' }); M.box([15.5, -8, 5.6], [2.4, 2.8, 2.2], 1, { m: 'armour' }); M.cone([16, -8, 3.8], [26, -11, 3], 2.8, 2.3, { m: 'armourD' }); M.box([28, -11.5, 4], [2, 2.4, 3.8], 1.2, { m: 'boot', rot: [30, 10, -14] }); });
  }, [-6, 24, 0]);
  M.frame([0, 0, 0], [0, 14, -40], () => M.group('gun', () => { M.box([0, 0, 0], [9, 1.3, 2], 0.5, { m: 'gun' }); M.box([-11, 0, -0.6], [4, 1.1, 2.2], 0.6, { m: 'furn' }); M.box([8, 0, 0.4], [6, 1.5, 1.6], 0.5, { m: 'furn' }); M.cyl([12, 0, 0.6], [22, 0, 0.6], 0.6, 0.1, { m: 'gun' }); M.box([1, 0, -4], [1.6, 0.9, 3], 0.4, { m: 'poly', rot: [0, -14, 0] }); M.box([0, 0, 2.8], [4, 0.7, 0.8], 0.3, { m: 'steel' }); }), [16, 11, 6]);
  drift(M, 0, 0, 11, 10, 3.4); drift(M, -28, 28, 11, 9, 2.6); drift(M, 6, 33, 16, 7, 2); rocks(M, r, 6, 14, 26, 0.8, 2, 'prRock', 3.4, 6); return M; };
/* the flag: 95 tall, torn cloth streaming towards +x (east), 4 wave frames */
MODELS.flag = i => { const M = new PM('flag' + i), ph = i / 4 * TAU;
  M.group('pole', () => { M.cyl([0, 0, 3], [0, 0, 92], 1.15, 0.2, { m: 'steel' }); M.cyl([0, 0, 40], [0, 0, 45], 1.7, 0.4, { m: 'gun' }); M.cyl([0, 0, 12], [0, 0, 20], 1.6, 0.4, { m: 'strap' }); M.ell([0, 0, 94], [1.8, 1.8, 2.6], { m: 'brass' }); M.cyl([0, 0, 91], [0, 0, 92], 2, 0.3, { m: 'brass' }); for (const z of [88, 74, 60]) M.tor([0, 0, z], 1.6, 0.4, { m: 'black' }); });
  const wave = q => `((sin(${q}.x*0.17-${f(ph)})*4.2+sin(${q}.x*0.33-${f(ph * 2)}+${q}.z*0.12)*1.3+sin(${q}.x*0.08-${f(ph)}+${q}.z*0.1)*1.5)*smoothstep(-24.0,10.0,${q}.x)*0.9)`;
  const sag = q => `(${q}.z+(${q}.x+24.0)*0.13+sin(${q}.x*0.16-${f(ph)}+0.9)*1.0)`;
  const torn = q => `max(${q}.x-(20.0+7.0*vnoise(vec3(3.0,${q}.z*0.33,2.0))-9.0*smoothstep(3.0,0.0,abs(${q}.z+1.0+${q}.x*0.1))-4.0*vnoise(vec3(7.0,${q}.z*1.1,2.0))),max(abs(${sag(q)})-15.0+0.8*vnoise(vec3(${q}.x*0.4,5.0,1.0)),max(3.2-length(vec2(${q}.x-9.0,${sag(q)}+6.5)*vec2(1.0,0.8))-vnoise(${q}*0.9)*1.5,1.7-length(vec2(${q}.x+6.0,${sag(q)}-7.0))-vnoise(${q}*0.9))))`;
  const sheet = (q, t, lim) => `(max(abs(${q}.y-${wave(q)})-${t},${lim ? `max(${torn(q)},${lim})` : torn(q)})*0.62)`;
  M.group('cloth', () => { const c = [25, 0, 74], h = [28, 9, 23];
    raw(M, c, h, q => sheet(q, '0.35'), { m: 'prFlag' });
    raw(M, c, h, q => sheet(q, '0.45', `(max(abs(${sag(q)})-${q}.x*0.0-9.0+(${q}.x+16.0)*0.42,-14.0-${q}.x))`), { m: 'prNavy' });       // dark pennon wedge
    raw(M, c, h, q => sheet(q, '0.45', `(abs(abs(${sag(q)})-12.4)-0.8)`), { m: 'prNavy' });
    raw(M, c, h, q => sheet(q, '0.42', `(vnoise(vec3(${q}.x*0.14,1.0,${q}.z*0.16)+4.0)*-9.0+6.2)`), { m: 'prSoot', tint: 2.2 }); });
  halo(M, [22, 0, 60], 62); return M; };

/* ---------- gun battery: concrete ring, sandbags, shell rack ---------- */
const RACK = [-14, 0, 14].map(x => [x, 41, 17.5]);
MODELS.batbase = () => { const M = new PM('batbase'), r = rng(53);
  const oct = R0 => q => { const k = 0.9238795, s = 0.3826834; return `max(max(abs(${q}.x),abs(${q}.y))-${f(R0)},(abs(${q}.x)+abs(${q}.y))*0.7071068-${f(R0)})`; };
  M.group('ring', () => {
    raw(M, [0, 0, 5], [55, 55, 5.5], q => `(max(${oct(53)(q)},max(abs(${q}.z)-5.0,(${oct(53)(q)}+abs(${q}.z)-4.0)*0.7071)))`, { m: 'prConc' });
    M.cyl([0, 0, 9.8], [0, 0, 10.56], 51, 0, patch('prStain', 0.76, 0.07, 2));
    M.cyl([0, 0, 8], [0, 0, 20], 29, 0, { sub: 1, m: 'prConcD' }); M.cyl([0, 0, 0], [0, 0, 8.6], 28.9, 0.1, { m: 'prGunD', tint: 0.7 });
    M.tor([0, 0, 10], 41, 0.35, { sub: 1, m: 'prDark' });
    raw(M, [0, 0, 10], [53, 53, 1.2], q => { const s = TAU / 8, a = `(mod(atan(${q}.y,${q}.x)+${f(s / 2)},${f(s)})-${f(s / 2)})`, l = `length(${q}.xy)`; return `max(max(abs(${l}*sin(${a}))-0.35,30.0-${l}),abs(${q}.z)-0.8)`; }, { sub: 1, m: 'prDark' });
    M.tor([0, 0, 10], 28.6, 1.3, { m: 'prRustD' }); bolts(M, [0, 0, 10.4], 32.5, 24, 0.9, { m: 'prRust' });
    M.ell([-40, -36, 10], [13, 12, 8], { sub: 1, m: 'prConcD', disp: '(vnoise(P*0.35)-0.5)*7.0' }); M.ell([46, 27, 9], [8, 9, 6], { sub: 1, m: 'prConcD', disp: '(vnoise(P*0.5)-0.5)*5.0' }); });
  M.group('steps', () => { M.box([34, 51, 2.4], [10, 7, 2.6], 0.6, { m: 'prConc' }); M.box([34, 47, 5], [10, 6, 3], 0.6, { m: 'prConc' }); for (let k = 0; k < 6; k++) M.box([k * 5 - 12.5, 52.2, 7.4], [1.2, 1.2, 2], 0.1, { m: k % 2 ? 'prYel' : 'prYel', rot: [0, 32, 0] }); });
  M.group('rack', () => { // three shell cradles on the south side
    for (const x of [-21, -7, 7, 21]) M.box([x, 41, 13.6], [1, 9, 4], 0.3, { m: 'prGunD' }); M.box([0, 33.6, 12.4], [22, 1, 1.4], 0.3, { m: 'prGun' }); M.box([0, 48.6, 12.4], [22, 1, 1.4], 0.3, { m: 'prGun' });
    slats(M, [0, 41, 12.8], 1, 14, [4.6, 8.6, 0.6], { m: 'prDark' }); slats(M, [0, 50, 13], 1, 14, [3.4, 0.5, 1.2], { m: 'prYel' }); });
  // sandbags in broken arcs
  const arc = (n, a0, a1, z, g, R0 = 60) => { for (let k = 0; k < n; k++) { const a = a0 + (a1 - a0) * k / Math.max(1, n - 1); bag(M, r, Math.cos(a) * R0, Math.sin(a) * R0, z, a * 180 / Math.PI + 90, 1.12, { g: g + (k / 5 | 0) }); } };
  arc(10, 2.5, 4.84, 0, 'b0'); arc(8, 2.76, 4.58, 5.8, 'b1'); arc(4, 2.9, 3.68, 11.6, 'b2'); arc(4, 5.35, 6.13, 0, 'b3'); arc(3, 5.48, 6.0, 5.8, 'b4');
  bag(M, r, 58, 22, 0, 30, 1.1); bag(M, r, -52, 40, 0, 60, 1.1);
  M.group('crates', () => { M.box([-41, 14, 14.4], [7, 5, 4.5], 0.5, { m: 'prDrab', rot: [0, 0, 20] }); M.box([-41, 14, 14.4], [7.15, 5.15, 0.9], 0.2, { m: 'prYel', rot: [0, 0, 20] }); M.box([-43, 25, 13], [5, 4, 3], 0.5, { m: 'prWood', rot: [0, 0, -30] }); M.cyl([42, -12, 13], [42, -5, 13], 3.2, 0.4, { m: 'brass', tint: 0.6 }); M.cyl([38, -20, 13], [45, -17, 13], 3.2, 0.4, { m: 'brass', tint: 0.7 }); });
  drift(M, -44, -42, 22, 18, 6); drift(M, 50, 34, 17, 14, 4); drift(M, -46, 44, 18, 12, 4); drift(M, 40, -48, 20, 12, 4); drift(M, 8, 57, 26, 6, 2.5); drift(M, -20, -34, 16, 9, 12, -20, { k: 1 }); rocks(M, r, 9, 64, 74, 1, 3.4); return M; };
const GUN = { tr: [-2, 0, 36], el: 35 };
MODELS.batgun = () => { const M = new PM('batgun');
  M.group('table', () => { M.cyl([0, 0, 9], [0, 0, 14], 25, 1, { m: 'prGunD' }); M.cyl([0, 0, 13], [0, 0, 15.6], 20, 0.7, { m: 'prGun' }); bolts(M, [0, 0, 14.1], 22.6, 16, 0.9, { m: 'prRust' }); M.tor([0, 0, 11.5], 25, 0.6, { sub: 1, m: 'prDark' }); slats(M, [-12, 0, 15.7], 2, 2.6, [0.5, 9, 0.5], { m: 'gun' }); });
  M.group('cheeks', () => { // trunnion cheeks
    M.box([-4, 11, 25], [12, 1.8, 13], 0.7, { m: 'prGun', sym: 1, clip: [[0.75, 0, 0.66, 11], [-0.8, 0, 0.6, 12]] });
    M.cyl([-5, 14, 23], [-5, 8, 23], 3.4, 0.2, { sub: 1, sym: 1, m: 'prGunD' }); M.cyl([-2, 9, 36], [-2, 14.4, 36], 4.6, 0.6, { m: 'prGunD', sym: 1 }); M.cyl([-2, 14, 36], [-2, 15.2, 36], 2.2, 0.4, { m: 'steel', sym: 1 });
    M.box([-10, 13.2, 17], [3, 1.4, 2], 0.4, { m: 'prGunD', sym: 1 }); M.cap([6, 12.6, 17], [-9, 12.6, 30], 0.8, { m: 'steel', sym: 1 }); });
  M.frame([0, 0, 0], [0, -GUN.el, 0], () => {
    M.group('cradle', () => { M.box([0, 0, -1.5], [17, 6.6, 4], 0.9, { m: 'prGunD' }); M.cyl([-10, 0, 7.4], [24, 0, 7.4], 2.2, 0.5, { m: 'prGun' }); M.cyl([-6, 3.6, -5.4], [26, 3.6, -5.4], 1.8, 0.4, { m: 'steel', sym: 1 }); M.cyl([-10, 3.6, -5.4], [8, 3.6, -5.4], 2.5, 0.4, { m: 'prGun', sym: 1 }); for (const x of [15, 23]) M.box([x, 0, 0.6], [1.6, 6.4, 8.6], 1.2, { m: 'prGunD' }); });
    M.group('tube', () => { M.cone([6, 0, 0], [40, 0, 0], 6, 4.7, { m: 'prGun' }); M.cyl([38, 0, 0], [68, 0, 0], 4.2, 0.4, { m: 'prGun' }); M.cyl([39, 0, 0], [42, 0, 0], 5.2, 0.5, { m: 'prGunD' }); M.cyl([53, 0, 0], [55, 0, 0], 4.32, 0.1, { m: 'prYel' }); M.cyl([57, 0, 0], [58, 0, 0], 4.32, 0.1, { m: 'prYel' }); M.cyl([28, 0, 0], [66, 0, 0], 4.36, 0.1, patch('prRust', 0.8, 0.2, 9)); });
    M.group('brake', () => { M.box([72, 0, 0], [6, 6.6, 5.2], 1.4, { m: 'prGunD' }); M.box([70, 0, 0], [1.2, 9, 3.2], 0.3, { sub: 1, m: 'prDark' }); M.box([74.4, 0, 0], [1.2, 9, 3.2], 0.3, { sub: 1, m: 'prDark' }); M.cyl([66, 0, 0], [80, 0, 0], 3, 0, { sub: 1, m: 'prDark' }); });
    M.group('breech', () => { M.box([-15, 0, 0], [8, 7.6, 7.4], 1.2, { m: 'prGun' }); M.box([-15, 0, 0], [0.3, 8, 8], 0, { sub: 1, m: 'prDark' }); M.box([-22.5, 0, 0], [1.6, 5.6, 5.6], 0.8, { m: 'steel' }); M.cyl([-26, 0, 0], [-23, 0, 0], 3.8, 0.6, { m: 'prGunD' }); M.box([-15, 0, 7.4], [6, 1.6, 0.4], 0.1, { m: 'prYel' }); M.cap([-19, 8, 2], [-20, 14, 5], 0.8, { m: 'steel' }); M.sph([-20, 14.4, 5.2], 1.5, { m: 'prRed' }); M.cyl([-15, 5.4, 7], [-15, 5.4, 9.2], 1.7, 0.4, { m: 'prLamp' }); });
  }, GUN.tr);
  M.group('shield', () => { // two angled plates and a brow, the tube passes between them
    for (const s of [1, -1]) { M.box([14, s * 17, 31], [1.3, 10.5, 16], 0.6, { m: 'prGun', rot: [0, -16, s * -20], clip: [[0, s * 0.8, 0.6, 14.5], [0, s * 0.7, -0.7, 15]] }); M.box([15.7, s * 17, 27], [0.7, 6, 5], 0.4, { m: 'prGunD', rot: [0, -16, s * -20] }); M.cap([12, s * 15, 34], [-2, s * 12, 20], 0.9, { m: 'prGunD' }); }
    M.box([16.4, -18, 40], [0.8, 5, 1.1], 0.3, { m: 'prDark', rot: [0, -16, 20] }); M.box([15.2, 17, 18.6], [0.9, 9.2, 1.4], 0.2, { m: 'prYel', rot: [0, -16, -20] }); M.box([15.2, -17, 18.6], [0.9, 9.2, 1.4], 0.2, { m: 'prYel', rot: [0, -16, 20] }); });
  M.group('seat', () => { M.cyl([-10, -20, 14], [-10, -20, 22], 1, 0.2, { m: 'steel' }); M.box([-10, -20, 22.6], [3.4, 3.4, 1.1], 0.6, { m: 'strap' }); M.box([-13.6, -20, 27], [0.8, 3.2, 3.6], 0.5, { m: 'strap', rot: [0, -10, 0] }); M.tor([0, -17.5, 27], 3.2, 0.5, { m: 'steel', rot: [90, 0, 0] }); M.cyl([0, -13, 27], [0, -18, 27], 0.7, 0.1, { m: 'steel' }); M.chain([[-6, 12, 16], [-16, 13, 20], [-18, 8, 26], [-14, 6, 28]], [0.8, 0.8, 0.8, 0.8], { m: 'black' }); });
  return M; };
MODELS.shell = () => { const M = new PM('shell'); shell(M, [0, 0, 3.9], [1, 0, 0]); return M; };
MODELS.shellgnd = () => { const M = new PM('shellgnd'), r = rng(61); M.frame([0, 0, 0], [0, -9, 0], () => { shell(M, [0, 0, 0], [1, 0, 0]); }, [0, 0, 4.4]);
  M.group('crate', () => { M.box([-1, 7, 2.4], [13, 0.6, 1.5], 0.2, { m: 'prWood', rot: [12, 0, 4] }); M.box([-2, -6.6, 1.6], [12, 0.6, 1.5], 0.2, { m: 'prWood', rot: [-30, 0, -6] }); M.box([-6, 0, 0.9], [1.4, 8, 0.7], 0.2, { m: 'prWood' }); M.box([6, 1, 0.8], [1.4, 7, 0.7], 0.2, { m: 'prWood', rot: [0, 0, 14] }); });
  drift(M, -7, 1, 9, 8, 2.6); drift(M, 8, -5, 6, 4, 1.4); rocks(M, r, 4, 11, 16, 0.6, 1.4); return M; };

/* ---------- radar tower: footing, tapering lattice, head platform; the dish is its own atlas ---------- */
MODELS.mast = () => { const M = new PM('mast'), r = rng(71);
  M.group('foot', () => { M.box([0, 0, 2.6], [31, 31, 3.6], 1, { m: 'prConc' }); M.box([0, 0, 6.2], [31, 0.25, 0.6], 0, { sub: 1, m: 'prDark' }); M.box([0, 0, 6.2], [0.25, 31, 0.6], 0, { sub: 1, m: 'prDark' });
    M.box([0, 0, 2.6], [31.1, 31.1, 1.5], 0.4, { m: 'prYel', clip: [[0, -1, 0, -20]] }); slats(M, [0, 31, 2.6], 6, 4.6, [1.1, 0.5, 2.3], { m: 'black', rot: [0, 0, 0] });
    M.ell([33, -30, 5], [11, 10, 8], { sub: 1, m: 'prConcD', disp: '(vnoise(P*0.5)-0.5)*5.0' }); });
  M.group('shoes', () => { for (const s of [-1, 1]) { M.box([s * 23, 23, 7.4], [5, 5, 1.6], 0.4, { m: 'prRustD', sym: 1 }); M.box([s * 22.6, 22.6, 11], [2.6, 2.6, 4], 0.6, { m: 'prPodD', sym: 1 }); M.sph([s * 26, 26, 9.2], 0.9, { m: 'steel', sym: 1 }); M.sph([s * 20, 26, 9.2], 0.9, { m: 'steel', sym: 1 }); } });
  M.group('lat', () => lattice(M, [0, 0, 59], 51, 22.6, 7, 5, 1.75, 0.85, { m: 'prDish', mb: 'prDish', tint: 0.82 }));
  M.group('red', () => { for (const [z0, z1] of [[28.6, 48.8], [69.2, 89.6]]) raw(M, [0, 0, (z0 + z1) / 2], [22, 22, (z1 - z0) / 2], q => `((length(abs(${q}.xy)-vec2(mix(22.6,7.0,(${q}.z+${f((z0 + z1) / 2 - 8)})/102.0)))-1.86)*0.96)`, { m: 'prRed' }); });
  M.group('head', () => { M.box([0, 0, 110.6], [11.4, 11.4, 1.2], 0.4, { m: 'prPodD' }); M.box([0, 0, 108.4], [8.6, 8.6, 1.4], 0.4, { m: 'prPod' }); M.cyl([0, 0, 111], [0, 0, 115], 6.4, 0.6, { m: 'prPod' }); bolts(M, [0, 0, 115], 5.4, 10, 0.6, { m: 'steel' });
    for (const s of [-1, 1]) { M.cap([s * 10.6, 10.6, 111], [s * 10.6, 10.6, 118], 0.45, { m: 'prYel', sym: 1 }); M.cap([s * 10.6, -10.6, 118], [s * 10.6, 10.6, 118], 0.45, { m: 'prYel' }); } M.cap([-10.6, 10.6, 118], [10.6, 10.6, 118], 0.45, { m: 'prYel' }); });
  // ladder up the south face, cable down the east leg, work platform half way
  M.frame([0, 23.4, 8], [8.7, 0, 0], () => { M.group('ladder', () => { M.cyl([-3.4, 25, 6], [-3.4, 25, 106], 0.5, 0.1, { m: 'steel' }); M.cyl([3.4, 25, 6], [3.4, 25, 106], 0.5, 0.1, { m: 'steel' }); slats(M, [0, 25, 56], 12, 4, [0.4, 3.4, 0.4], { m: 'steel', rot: [0, 90, 90] }); }); });
  M.group('plat', () => { M.box([0, 0, 49], [18.4, 18.4, 0.7], 0.2, { m: 'prRustD' }); M.box([-3, -3, 49], [9, 9, 3], 0, { sub: 1, m: 'prDark' }); M.box([-13, 12, 53.4], [3.6, 4, 4], 0.5, { m: 'prPod' }); M.box([-13, 16.2, 53.6], [2.2, 0.4, 2.4], 0.1, { m: 'prPodD' }); M.cyl([15, 15, 50], [15, 15, 62], 0.6, 0.1, { m: 'gun' }); M.frame([0, 0, 0], [90, 0, 45], () => { M.cyl([0, 0, 0], [0, 0, 5], 4.6, 1.2, { m: 'prDish' }); }, [15, 15, 63]); });
  // power cabinet with the console on the east side
  M.group('cab', () => { M.box([40, 4, 11], [7, 8.4, 11], 0.9, { m: 'prPod' }); M.box([40, 4, 22.6], [7.8, 9.2, 0.9], 0.4, { m: 'prPodD' }); M.box([39.5, 12.2, 13], [5, 1, 7], 0.3, { m: 'prPodD' }); M.box([39.5, 13, 16.4], [3.8, 0.6, 2.8], 0.3, { m: 'prLamp' }); slats(M, [39.5, 13.2, 9.4], 2, 1.8, [0.6, 0.4, 1.6], { m: 'gun' }); M.box([47, 2, 9], [0.6, 4.8, 6], 0.3, { m: 'prPodD' }); M.cyl([44, 12, 20], [44, 14, 20], 1, 0.2, { m: 'prRed' }); M.box([40, 4, 11], [7.06, 8.46, 11.06], 0.9, patch('prRust', 0.82, 0.2, 4));
    M.chain([[34, 6, 5], [31, 12, 8], [24, 14, 8], [22.4, 18, 9], [20, 20.6, 24], [16, 16, 50], [8, 8, 106]], [1.1, 1.1, 1.1, 1.1, 0.9, 0.9, 0.9], { m: 'black' }); });
  drift(M, -28, -24, 20, 17, 7); drift(M, 28, 34, 24, 8, 2.6); drift(M, -34, 20, 9, 16, 4); drift(M, 44, -10, 14, 11, 4); rocks(M, r, 9, 36, 50, 1, 3.6); return M; };
MODELS.dish = () => { const M = new PM('dish'), R0 = 26;
  M.group('yoke', () => { M.cyl([0, 0, 115], [0, 0, 119.4], 5.6, 0.6, { m: 'prPodD' }); M.box([-3, 0, 122], [5, 5.4, 4], 0.9, { m: 'prPod' }); M.box([-1, 6.8, 128], [3, 1.2, 8], 0.5, { m: 'prPodD', sym: 1, rot: [0, 12, 0] }); M.cyl([0, 5, 133], [0, 9, 133], 2.8, 0.4, { m: 'steel', sym: 1 }); M.box([-11, 0, 122.6], [5, 4, 3], 0.7, { m: 'prPod' }); slats(M, [-11, 4.1, 122.6], 2, 1.7, [0.5, 0.4, 2], { m: 'gun' }); M.box([-11, 0, 125.9], [3.4, 1.4, 0.4], 0.1, { m: 'prYel' }); });
  M.frame([0, 0, 0], [0, -24, 0], () => { // boresight +x, tipped up 24 degrees
    const par = (q, t) => `((abs(${q}.x-dot(${q}.yz,${q}.yz)*0.0125)-${t})*0.8)`, brk = q => `(9.0-length(${q}.yz-vec2(21.0,17.0))-vnoise(${q}*0.35)*4.5)`; // a bite out of the rim
    M.group('refl', () => { raw(M, [2, 0, 0], [9, R0, R0], q0 => { const q = `(${q0}+vec3(2.0,0.0,0.0))`; return `max(max(${par(q, '0.45')},length(${q}.yz)-${f(R0)}),${brk(q)})`; }, { m: 'prDish' });
      raw(M, [2.4, 0, 0], [9, R0 + 0.6, R0 + 0.6], q0 => { const q = `(${q0}+vec3(2.4,0.0,0.0))`; return `max((length(vec2(length(${q}.yz)-${f(R0)},${q}.x-8.45))-0.95),${brk(q)})`; }, { m: 'prPodD' });
      raw(M, [1, 0, 0], [10, R0, R0], q0 => { const q = `(${q0}+vec3(1.0,0.0,0.0))`, s = TAU / 12, a = `(mod(atan(${q}.z,${q}.y),${f(s)})-${f(s / 2)})`; return `max(max(max(abs(length(${q}.yz)*sin(${a}))-0.5,abs(${q}.x+0.9-dot(${q}.yz,${q}.yz)*0.0125)-1.1),length(${q}.yz)-25.5),${brk(q)})*0.8`; }, { m: 'prPodD' }); // back ribs
      raw(M, [1.4, 0, 0], [9, R0, R0], q0 => { const q = `(${q0}+vec3(1.4,0.0,0.0))`, s = TAU / 12, a = `(mod(atan(${q}.z,${q}.y),${f(s)})-${f(s / 2)})`; return `max(max(${par(q, '0.52')},min(abs(length(${q}.yz)*sin(${a}))-0.16,min(abs(length(${q}.yz)-15.0)-0.16,abs(length(${q}.yz)-20.5)-0.16))),max(length(${q}.yz)-25.0,${brk(q)}))`; }, { m: 'prPodD' }); // panel seams
      M.cyl([-5, 0, 0], [0.6, 0, 0], 5, 0.6, { m: 'prPod' }); });
    M.group('feed', () => { for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + k * TAU / 3; M.cap([4.5, Math.cos(a) * 18, Math.sin(a) * 18], [21, Math.cos(a) * 2, Math.sin(a) * 2], 0.6, { m: 'steel' }); } M.cyl([18, 0, 0], [24, 0, 0], 2.6, 0.5, { m: 'prPod' }); M.cone([18.4, 0, 0], [16, 0, 0], 2.2, 1.2, { m: 'brass' }); M.sph([24.4, 0, 0], 1.9, { m: 'prLamp' }); });
  }, [2, 0, 133]);
  halo(M, [4, 0, 134], 52); return M; };

/* ---------- Warden strongbox: battered monolith, round door on the +x face ---------- */
const DZ = 27, DX = 41;
MODELS.vault = open => { const M = new PM('vault' + open), r = rng(83);
  const bat = [[0.995, 0, 0.1, 41.6], [-0.985, 0, 0.17, 41.6], [0, 0.985, 0.17, 35.6], [0, -0.985, 0.17, 35.6], [0.66, 0.66, 0.36, 52], [-0.66, 0.66, 0.36, 50], [0.66, -0.66, 0.36, 52], [-0.66, -0.66, 0.36, 50]];
  M.group('body', () => {
    M.box([-2, 0, 2], [50, 45, 5], 1.4, { m: 'prVaultD' });
    M.box([-2, 0, 28], [44, 38, 25], 1.2, { m: 'prVault', clip: bat });
    M.box([-2, 0, 28], [44.08, 38.08, 25.08], 1.2, patch('prStain', 0.84, 0.07, 7, { clip: bat.map(c => [c[0], c[1], c[2], c[3] + 0.08]) }));
    M.box([-2, 0, 21.5], [46, 40, 0.5], 0, { sub: 1, m: 'prDark' }); M.box([-2, 0, 37.5], [46, 40, 0.5], 0, { sub: 1, m: 'prDark' });
    slats(M, [-4, 38, 30], 1, 20, [4.4, 5.6, 13], { sub: 1, m: 'prVaultD', rot: [9.8, 0, 0] }); slats(M, [-4, -38, 30], 1, 20, [4.4, 5.6, 13], { sub: 1, m: 'prVaultD', rot: [-9.8, 0, 0] }); // wall niches
    for (let k = 0; k < 3; k++) M.ell([[20, 36, 34], [-20, -34, 40], [30, 26, 47]][k], [5, 4, 4], { sub: 1, m: 'prVaultD', disp: '(vnoise(P*0.6)-0.5)*4.0' });
    M.ell([-40, 30, 50], [13, 10, 10], { sub: 1, m: 'prVaultD', disp: '(vnoise(P*0.35)-0.5)*6.0' }); }); // a corner lost to the years
  M.group('roof', () => { M.box([-4, 0, 53.4], [31, 25, 2.2], 0.8, { m: 'prVaultD' }); M.box([-4, 0, 56.4], [21, 17, 2.2], 0.8, { m: 'prVault' }); M.box([-4, 0, 58.8], [21.5, 1.6, 0.9], 0, { sub: 1, m: 'prDark' }); M.box([-4, 0, 58.8], [1.6, 17.5, 0.9], 0, { sub: 1, m: 'prDark' }); M.cyl([-4, 0, 57], [-4, 0, 60.4], 6.4, 0.8, { m: 'prVaultD' }); M.tor([-4, 0, 60.4], 4, 0.55, { m: 'prViolet' });
    for (const sx of [-1, 1]) { M.box([-4 + sx * 25, 19, 56], [3, 3, 1.4], 0.4, { m: 'prVault', sym: 1 }); M.sph([-4 + sx * 25, 19, 57.4], 1, { m: 'steel', sym: 1 }); } });
  // glyph columns: three glowing chevrons in every wall niche
  const chev = (y, s) => M.frame([0, 0, 0], [s * 9.8, 0, 0], () => raw(M, [0, 0, 0], [24.6, 0.9, 12], q => `(max(abs(abs(${q}.x-20.0*clamp(floor(${q}.x/20.0+0.5),-1.0,1.0))*0.9+(${q}.z-7.0*clamp(floor(${q}.z/7.0+0.5),-1.0,1.0))-1.6)-0.55,max(abs(${q}.x-20.0*clamp(floor(${q}.x/20.0+0.5),-1.0,1.0))-3.2,abs(${q}.y)-0.6))*0.7)`, { m: 'prViolet', g: 'glyph' + s }), [-4, y, 30]);
  chev(32.9, 1); chev(-32.9, -1);
  M.group('butt', () => { M.box([39, 28, 22], [8, 5, 22], 1, { m: 'prVaultD', sym: 1, clip: [[0.92, 0, 0.39, 12.6]] }); M.box([46.4, 28, 13], [1.2, 2.6, 7], 0.3, { m: 'prVault', sym: 1 }); M.box([-30, 38, 14], [5, 6, 14], 1, { m: 'prVaultD', sym: 1, clip: [[0, 0.8, 0.6, 8]] }); });
  M.group('door', () => {
    M.cyl([30, 0, DZ], [DX + 3, 0, DZ], 23, 1.4, { m: 'prVaultD' }); bolts(M, [DX + 3, 0, DZ], 20.9, 16, 0.95, { m: 'steel', rot: [0, 90, 0] });
    M.cyl([open ? 14 : 38, 0, DZ], [60, 0, DZ], 18.6, 0, { sub: 1, m: open ? 'prSoot' : 'prDark' });
    M.box([44, 0, 2], [9, 15, 3.4], 0.8, { m: 'prVaultD' }); });
  const disc = () => { M.cyl([0, 0, 0], [6, 0, 0], 17.8, 1.5, { m: 'steel', tint: 0.72 }); M.cyl([5.6, 0, 0], [7, 0, 0], 14, 0.5, { m: 'prVaultD' });
    raw(M, [7.2, 0, 0], [1.1, 16, 16], q => { const s = TAU / 6, a = `(mod(atan(${q}.z,${q}.y),${f(s)})-${f(s / 2)})`, l = `length(${q}.yz)`; return `sdBox(vec3(${q}.x,${l}*cos(${a})-9.6,${l}*sin(${a})),vec3(1.0,5.8,1.5),0.3)`; }, { m: 'steel' });
    M.cyl([6, 0, 0], [9.6, 0, 0], 4.6, 0.8, { m: 'prVaultD' }); M.tor([10, 0, 0], 7, 0.75, { m: 'prYel', rot: [0, 90, 0], tint: 0.8 }); M.cap([10, -7, 0], [10, 7, 0], 0.6, { m: 'steel' }); M.cap([10, 0, -7], [10, 0, 7], 0.6, { m: 'steel' }); bolts(M, [6, 0, 0], 15.9, 12, 0.7, { m: 'gun', rot: [0, 90, 0] }); };
  if (!open) { M.frame([0, 0, 0], [15, 0, 0], () => M.group('disc', disc), [DX, 0, DZ]); M.group('hinge', () => { M.box([DX + 4, 19, DZ], [2.4, 4, 9], 0.8, { m: 'prVaultD' }); M.cyl([DX + 6, 21, DZ - 8], [DX + 6, 21, DZ + 8], 1.8, 0.4, { m: 'steel' }); }); }
  else { M.frame([0, 0, 0], [30, -58, 30], () => M.group('disc', disc), [62, 27, 6]); // the door, thrown clear
    M.group('in', () => { M.cyl([15, 0, DZ], [16.5, 0, DZ], 13, 0.4, { m: 'prVaultD' }); M.tor([17, 0, DZ], 10, 0.8, { m: 'prViolet', rot: [0, 90, 0] }); M.box([30, 0, 12.4], [11, 12, 2], 0.4, { m: 'prVaultD' }); M.box([35, -6, 17.4], [4, 4.4, 3.4], 0.5, { m: 'prDrab' }); M.box([35, -6, 17.4], [4.15, 4.55, 0.8], 0.2, { m: 'prYel' }); M.cyl([35, 5, 14], [35, 5, 21], 2.6, 0.6, { m: 'prViolet' }); M.cyl([35, 5, 20], [35, 5, 22.4], 3.2, 0.5, { m: 'steel' });
      M.tor([DX - 1, 0, DZ], 17.9, 0.8, { m: 'prViolet', rot: [0, 90, 0] }); M.box([DX + 4, 20, DZ + 3], [2.4, 3, 4], 0.6, { m: 'prVaultD', rot: [10, 20, 24] }); }); }
  M.group('lamp', () => { M.box([43.4, -28, 38], [2, 2.4, 3], 0.5, { m: 'gun' }); M.cyl([44, -28, 38.6], [46.4, -28, 38.6], 1.4, 0.3, { m: 'prLamp' }); });
  M.ell([-29, -16, 54.6], [11, 12, 3.2], { m: 'prAsh', disp: lump(2.4, 0.22), g: 'ash2' }); drift(M, -40, -18, 26, 34, 14); drift(M, -30, 34, 30, 18, 9); drift(M, 6, -42, 34, 14, 7); drift(M, 34, 42, 17, 10, 4); drift(M, 52, -20, 12, 14, 3); rocks(M, r, 11, 54, 66, 1.4, 4.4, 'prRock', open ? 1.2 : 0.4, 6); return M; };

/* ---------- downed courier: nose ploughed in, tail torn open, one wing in the air ---------- */
MODELS.wreck = () => { const M = new PM('wreck'), r = rng(97);
  M.frame([0, 0, 0], [-10, 13, 0], () => {
    const cl = [[0, 0.62, 0.78, 15.6], [0, -0.62, 0.78, 15.6], [0, 0.7, -0.71, 15], [0, -0.7, -0.71, 15]];
    M.group('hull', () => {
      M.box([-10, 0, 0], [37, 17, 14], 3, { m: 'prHull', clip: cl });
      M.box([32, 0, -1], [24, 15, 12], 2, { m: 'prHull', k: 0.5, clip: [[0.42, 0, 0.91, 10.4], [0.42, 0.91, 0, 15], [0.42, -0.91, 0, 15], [0.3, 0.55, 0.78, 13.4], [0.3, -0.55, 0.78, 13.4]] });
      M.box([-10, 0, 0], [34, 13.4, 10.6], 2, { sub: 1, m: 'prSoot', clip: [[1, 0, 0, -8]] });                                               // hollow tail
      M.box([-55, 0, 2], [18, 24, 24], 1, { sub: 1, m: 'prSoot', disp: '(vnoise(P*0.22+2.0)-0.5)*20.0+(vnoise(P*0.8)-0.5)*4.0' }); // torn end
      for (const x of [-20, 2, 20]) M.box([x, 0, 0], [0.3, 20, 18], 0, { sub: 1, m: 'prDark' });
      M.box([-9, 0, 14], [11, 6.4, 1.6], 0.4, { sub: 1, m: 'prHullD' });
      M.box([-3.5, 0, 0], [3.4, 17.3, 14.3], 0.3, { m: 'prRed', clip: cl.map(c => [c[0], c[1], c[2], c[3] + 0.3]) }); M.box([2, 0, 0], [0.8, 17.3, 14.3], 0.3, { m: 'prRed', clip: cl.map(c => [c[0], c[1], c[2], c[3] + 0.3]) });
      M.ell([-18, 13, 6], [7, 6, 5], { sub: 1, m: 'prSoot', disp: '(vnoise(P*0.5)-0.5)*4.0' });                                          // flak hole
      M.box([-10, 0, 0], [37.09, 17.09, 14.09], 3, patch('prSoot', 0.78, 0.1, 6, { clip: cl.map(c => [c[0], c[1], c[2], c[3] + 0.09]).concat([[1, 0, 0, -10.2]]) })); });
    M.group('ribs', () => { for (const x of [-42, -34, -26]) raw(M, [x, 0, 0], [0.9, 15, 12.6], q => `max(sdBox(${q},vec3(0.9,12.8,9.8),0.0),-sdBox(${q},vec3(3.0,10.6,7.4),1.0))`, { m: 'prRustD' }); M.box([-32, 0, -9], [14, 11, 1], 0.2, { m: 'prRustD' }); M.box([-30, -6, -4.6], [5, 4, 4], 0.5, { m: 'prDrab' }); for (let k = 0; k < 5; k++) M.chain([[-34, k * 4 - 9, 9 - (k % 2) * 4], [-44, k * 4.4 - 9, 7 - k], [-49, k * 5 - 11, -2 - (k * 3) % 5]], [0.55, 0.5, 0.4], { m: ['black', 'red', 'copper', 'black', 'prYel'][k] }); });
    M.move([1, 0, 2.2], () => M.group('canopy', () => { M.box([24, 0, 10], [10, 7.6, 5.4], 2.4, { m: 'glass', clip: [[0.62, 0, 0.78, 6], [0, 0.8, 0.6, 7], [0, -0.8, 0.6, 7]] }); for (const x of [17, 24]) M.box([x, 0, 10.2], [0.8, 7.9, 5.6], 0.4, { m: 'prHullD', clip: [[0.62, 0, 0.78, 6.3], [0, 0.8, 0.6, 7.3], [0, -0.8, 0.6, 7.3]] }); M.box([22, 0, 13.4], [9, 0.8, 1.4], 0.3, { m: 'prHullD' }); M.box([13, 0, 12.6], [3, 7, 2.6], 1, { m: 'prHullD' }); M.ell([28, 5, 15], [3, 2.6, 3], { sub: 1, m: 'prSoot', disp: '(vnoise(P*1.0)-0.5)*2.0' }); }));
    M.group('spine', () => { slats(M, [-9, 0, 13], 4, 2.3, [0.7, 6, 0.8], { m: 'gun' }); M.box([-26, 0, 14.4], [6, 3, 1.6], 0.7, { m: 'prHullD' }); row(M, [10, 9.5, 11.2], 3, 3, 0.45, { m: 'steel' }); M.box([8, 0, 14.2], [3, 3, 0.8], 0.3, { m: 'prYel' }); M.cap([-14, 7, 13], [-18, 9, 27], 0.45, { m: 'gun' }); });
    // the port wing folded up: the tall silhouette
    M.frame([0, 0, 0], [-62, 0, 0], () => M.group('wing', () => { const w = [[0.45, -0.89, 0, 17.6], [-0.3, -0.95, 0, 24]];
      M.box([-12, -24, 0], [14, 26, 1.5], 0.6, { m: 'prHullD', clip: w, disp: 'max(0.0,vnoise(P*0.35)-0.72)*6.0' }); M.box([-12, -10, 0], [15, 4, 3], 1.4, { m: 'prHull' }); M.box([-12, -30, 0], [14.2, 2.4, 1.62], 0.5, { m: 'prRed', clip: w }); M.box([-20.6, -24, 0], [0.3, 22, 2], 0, { sub: 1, m: 'prDark' }); M.box([-12, -20, 0], [15, 0.3, 2], 0, { sub: 1, m: 'prDark' });
      M.cyl([-22, -30, -4], [2, -30, -4], 4.4, 1.2, { m: 'prHull' }); M.cone([2, -30, -4], [7, -30, -4], 4.2, 2, { m: 'prHullD' }); M.cyl([-26, -30, -4], [-21, -30, -4], 3.8, 0.4, { m: 'gun' }); M.cyl([-28, -30, -4], [-22, -30, -4], 2.9, 0, { sub: 1, m: 'prSoot' }); }), [0, -10, 4]);
    M.group('stub', () => { M.box([-10, 19, -3], [13, 6, 2], 0.8, { m: 'prHullD' }); M.ell([-10, 27, -3], [18, 4, 5], { sub: 1, m: 'prSoot', disp: '(vnoise(P*0.6)-0.5)*5.0' }); for (let k = 0; k < 4; k++) M.cap([-18 + k * 5, 20, -3], [-19 + k * 6, 27 + (k % 2) * 3, -4 + k], 0.5, { m: 'prRust' }); });
  }, [0, 0, 16]);
  // on the ground: the other wing tip, the engine, cargo
  M.group('tip', () => { M.box([-20, 42, 3], [16, 9, 1.4], 0.5, { m: 'prHullD', rot: [16, 5, -24], clip: [[0.6, 0.8, 0, 11]] }); M.box([-20, 42, 3], [2, 9.1, 1.5], 0.4, { m: 'prRed', rot: [16, 5, -24], clip: [[0.6, 0.8, 0, 11]] }); });
  M.frame([0, 0, 0], [0, -12, 62], () => M.group('eng', () => { M.cyl([-9, 0, 0], [8, 0, 0], 6.4, 1.4, { m: 'prHull' }); M.cyl([-13, 0, 0], [-8, 0, 0], 5.6, 0.5, { m: 'gun' }); M.cyl([-15, 0, 0], [-9, 0, 0], 4.5, 0, { sub: 1, m: 'prSoot' }); M.cyl([7, 0, 0], [12, 0, 0], 4.6, 0.6, { m: 'prRustD' }); bolts(M, [12, 0, 0], 3.2, 7, 0.6, { m: 'steel', rot: [0, 90, 0] }); M.cyl([-2, 0, 0], [0, 0, 0], 6.55, 0.2, { m: 'prRed' }); }), [-46, -28, 5]);
  M.group('cargo', () => { M.box([14, 32, 6], [8, 6, 6], 0.7, { m: 'prDrab', rot: [0, 0, 14] }); M.box([14, 32, 6], [8.15, 6.15, 1.2], 0.3, { m: 'prYel', rot: [0, 0, 14] }); slats(M, [14, 32, 6], 1, 6, [0.8, 6.4, 6.4], { m: 'gun', rot: [0, 0, 14] }); M.box([29, 28, 4], [5, 5, 4], 0.6, { m: 'prDrab', rot: [18, 0, 50] }); M.box([2, 38, 1.8], [6, 5, 0.8], 0.3, { m: 'prDrab', rot: [6, -10, 40] }); });
  drift(M, 38, 0, 22, 25, 15); drift(M, 14, -19, 27, 12, 8, 6); drift(M, 16, 17, 24, 9, 5, -8); drift(M, -18, 6, 24, 16, 4); drift(M, -46, -26, 16, 12, 3.4); drift(M, -24, 46, 14, 8, 3); rocks(M, r, 13, 44, 62, 1.4, 4.6); return M; };

/* ---------- ash-planet debris ---------- */
MODELS.barrels = () => { const M = new PM('barrels'), r = rng(101);
  const drum = (m, dent) => { M.cyl([0, 0, 0], [0, 0, 22], 7.4, 0.6, { m, disp: dent ? '(vnoise(P*0.35)-0.5)*1.4' : '(vnoise(P*0.3)-0.5)*0.4' }); for (const z of [0.6, 7.4, 14.6, 21.6]) M.tor([0, 0, z], 7.4, 0.55, { m: 'prRustD' }); M.cyl([0, 0, 21.6], [0, 0, 23], 6.6, 0, { sub: 1, m: 'prRustD' }); M.cyl([0, 0, 0], [0, 0, 22], 7.46, 0.6, patch('prRust', 0.78, 0.25, 3)); M.cyl([3.6, 0, 21], [3.6, 0, 22.4], 1.3, 0.2, { m: 'gun' }); };
  M.frame([0, 0, 0], [4, -5, 0], () => M.group('d1', () => { drum('prRed'); M.cyl([0, 0, 9], [0, 0, 13], 7.5, 0.1, { m: 'prYel' }); }), [-6, -7, 0]);
  M.frame([0, 0, 0], [-7, 0, 30], () => M.group('d2', () => drum('prDrab', 1)), [11, -10, -4]);
  M.frame([0, 0, 0], [0, 86, 34], () => M.group('d3', () => { drum('prRust', 1); M.cyl([0, 0, 20], [0, 0, 24], 6.4, 0, { sub: 1, m: 'prSoot' }); }), [-14, 9, 6.4]);
  M.group('lid', () => { M.cyl([20, 14, 1.4], [20.6, 14.4, 2.4], 7, 0.3, { m: 'prRustD' }); M.box([13, 22, 0], [11, 7, 0.3], 0.2, { m: 'prDark', disp: '(vnoise(P*0.3)-0.35)*7.0' }); });
  drift(M, -8, -12, 15, 9, 4); drift(M, 12, -14, 12, 9, 3.4); drift(M, -8, 14, 14, 8, 3); rocks(M, r, 6, 20, 28, 0.8, 2.2); return M; };
MODELS.crates = () => { const M = new PM('crates'), r = rng(103);
  M.frame([0, 0, 0], [0, 0, 12], () => M.group('c1', () => { M.box([0, 0, 9], [12, 9, 9], 0.6, { m: 'prDrab' }); M.box([0, 0, 9], [12.6, 9.6, 1], 0.3, { m: 'gun' }); for (const x of [-9.4, 9.4]) M.box([x, 0, 9], [1.4, 9.7, 9.7], 0.4, { m: 'prGunD' }); M.box([0, 9.4, 12.6], [3, 0.7, 1.4], 0.3, { m: 'steel' }); M.box([0, 9.2, 5], [5, 0.3, 1.4], 0.05, { m: 'prYel' });
    M.box([2, 0, 20], [10, 7.4, 6], 0, { sub: 1, m: 'prSoot' }); M.box([-2, -8, 23], [12.6, 0.8, 8], 0.4, { m: 'prDrab', rot: [16, 0, 0] }); for (let k = 0; k < 4; k++) M.box([-5 + k * 4.4, 1, 13.4], [1.6, 5, 2.4], 0.5, { m: k % 2 ? 'canvas' : 'brass', rot: [0, 0, k * 7 - 10] }); }), [-8, -6, -1]);
  M.frame([0, 0, 0], [0, 12, -34], () => M.group('c2', () => { M.box([0, 0, 6], [9, 7, 6], 0.3, { m: 'prWood' }); M.box([1, 0, 8], [7.6, 5.8, 6], 0, { sub: 1, m: 'prSoot' }); slats(M, [0, 7.1, 6], 1, 7.6, [1, 0.6, 6.4], { m: 'prWood', tint: 0.8 }); slats(M, [0, -7.1, 6], 1, 7.6, [1, 0.6, 6.4], { m: 'prWood', tint: 0.8 }); M.box([0, 0, 4], [10, 8, 0.3], 0, { sub: 1, m: 'prDark' }); M.box([0, 0, 8.2], [10, 8, 0.3], 0, { sub: 1, m: 'prDark' }); M.box([8, 5, 11], [4, 4, 4], 0, { sub: 1, m: 'prWood', disp: '(vnoise(P*0.8)-0.5)*3.0' }); }), [16, 7, 0]);
  M.group('planks', () => { for (let k = 0; k < 6; k++) M.box([-14 + r() * 34, 14 + r() * 9, 0.9 + k * 0.4], [7 + r() * 5, 1.4, 0.5], 0.15, { m: 'prWood', rot: [r() * 10, r() * 14 - 7, r() * 180], tint: 0.7 + r() * 0.5 }); });
  drift(M, -14, -12, 17, 10, 4); drift(M, 18, 1, 13, 9, 2.6); rocks(M, r, 5, 22, 28, 0.7, 2); return M; };
MODELS.truck = () => { const M = new PM('truck'), r = rng(107);
  const wheel = (x, y, flat, z = 9) => M.group('w' + x + y, () => { const s = Math.sign(y); if (flat) { M.cyl([x, y - s * 2, z - 2.6], [x, y + s * 2, z - 2.6], 5.8, 0.5, { m: 'prRust' }); M.cyl([x, y + s * 1, z - 2.6], [x, y + s * 3, z - 2.6], 4.2, 0, { sub: 1, m: 'prRustD' }); }
    else { M.cyl([x, y - s * 3.4, z], [x, y + s * 3.4, z], 9.4, 1.6, { m: 'tyre' }); M.cyl([x, y + s * 1.6, z], [x, y + s * 5, z], 5.4, 0, { sub: 1, m: 'prRustD' }); M.cyl([x, y, z], [x, y + s * 2.4, z], 5, 0.4, { m: 'prRust' }); }
    M.cyl([x, y, z - (flat ? 2.6 : 0)], [x, y + s * 3.4, z - (flat ? 2.6 : 0)], 2, 0.4, { m: 'prRustD' }); });
  M.frame([0, 0, 0], [5, 3, 0], () => {
    M.group('frame', () => { M.box([-2, 7, 12], [46, 1.6, 2.4], 0.4, { m: 'prRustD', sym: 1 }); M.box([46, 0, 13], [2.2, 17, 3], 0.7, { m: 'prRust' }); for (const x of [28, -14, -34]) M.cyl([x, -17, 9.4], [x, 17, 9.4], 1.6, 0.2, { m: 'prRustD' }); });
    const c1 = [[0.86, 0, 0.5, 17]];
    M.group('cab', () => { // cab: hollow, windows gone
      M.box([18, 0, 29], [12, 16.4, 14.6], 2, { m: 'prRust', clip: c1 }); M.box([18, 0, 30], [10, 14.4, 12], 1, { sub: 1, m: 'prSoot', clip: [[0.86, 0, 0.5, 14.8]] });
      M.box([30, 0, 34.4], [9, 13, 5], 1, { sub: 1, m: 'prSoot' }); M.box([18, 0, 34.4], [6.6, 22, 4.6], 1, { sub: 1, m: 'prSoot' }); M.box([5, 0, 35], [4, 9, 4], 1, { sub: 1, m: 'prSoot' });
      M.box([18, 0, 29], [12.06, 16.46, 14.66], 2, patch('prSoot', 0.72, 0.1, 12, { clip: [[0.86, 0, 0.5, 17.06]] })); M.box([30, 0, 34.4], [9, 13, 5], 1, { sub: 1, m: 'prSoot' }); M.box([18, 0, 34.4], [6.6, 22, 4.6], 1, { sub: 1, m: 'prSoot' });
      M.box([18, 0, 24], [0.3, 17, 9], 0, { sub: 1, m: 'prDark' }); M.box([30, 0, 34.4], [6, 0.9, 7], 0.2, { m: 'prRustD', clip: [[0.86, 0, 0.5, 5.6]] });
      M.box([16, -6, 24], [4, 4.6, 2], 0.8, { m: 'prRustD' }); M.box([12, -6, 29], [1.2, 4.6, 5], 0.6, { m: 'prRustD' }); M.tor([25, -6, 29.4], 3.4, 0.4, { m: 'prRustD', rot: [0, 64, 0] });
      M.ell([14, 7, 44], [7, 6, 4], { sub: 1, m: 'prSoot', disp: '(vnoise(P*0.5)-0.5)*4.0' }); });
    M.group('hood', () => { M.box([37, 0, 21], [9.4, 13.4, 6.4], 1.8, { m: 'prRust', clip: [[0.4, 0, 0.92, 7.6]] }); M.box([34, 0, 27.4], [6, 9.6, 5], 0.5, { sub: 1, m: 'prSoot' }); M.box([34, 0, 22.6], [5, 5, 3], 0.6, { m: 'prRustD' }); for (const y of [-2.4, 2.4]) M.cyl([30, y, 26], [38, y, 26], 1.4, 0.2, { m: 'gun' });
      slats(M, [46.6, 0, 20.6], 4, 2.2, [0.6, 0.6, 3.8], { m: 'prSoot', rot: [0, 0, 90] }); M.cyl([45.6, 10.6, 21], [47.2, 10.6, 21], 2.4, 0.3, { m: 'prSoot', sym: 1 }); M.box([33, -4, 33.6], [8.4, 12, 0.6], 0.2, { m: 'prRustD', rot: [8, -34, 6] }); M.box([28, 15.6, 17], [10, 3, 1], 0.6, { m: 'prRustD', sym: 1 }); });
    M.group('bed', () => { M.box([-20, 0, 16.4], [25, 17.6, 1.6], 0.4, { m: 'prRustD' }); M.box([-20, 17, 22], [25, 0.7, 5], 0.2, { m: 'prRust' }); M.box([-26, -17, 22], [19, 0.7, 5], 0.2, { m: 'prRust' }); M.box([4, 0, 25], [0.8, 17.4, 8], 0.2, { m: 'prRust' }); slats(M, [-20, 17.8, 22], 3, 8, [0.8, 0.6, 5.4], { m: 'prRustD' }); M.box([-46, 6, 13], [0.8, 14, 5], 0.2, { m: 'prRust', rot: [0, 22, 0] }); M.box([-34, 17, 26], [6, 3, 4], 0, { sub: 1, m: 'prRust', disp: '(vnoise(P*0.5)-0.5)*4.0' });
      M.box([-20, 0, 18.1], [24.6, 17, 0.3], 0.1, patch('prAsh', 0.72, 0.13, 4)); });
    for (const x of [-4, -20, -37]) M.group('hoop' + x, () => { const t = x === -20 ? 10 : 0; raw(M, [x, 0, 33], [1, 18, 17], q => `(length(vec2(max(abs(${q}.y),${q}.z+${f(t)})-16.6+0.12*max(0.0,min(abs(${q}.y),${q}.z)),${q}.x))-0.75)*0.8`, { m: 'prRustD' }); });
    M.group('load', () => { M.cyl([-30, -6, 25], [-30, 9, 24.6], 6, 0.5, { m: 'prRust' }); M.cyl([-13, -8, 18], [-13, -8, 33], 6, 0.5, { m: 'prRust', disp: '(vnoise(P*0.35)-0.5)*1.4' }); M.tor([-13, -8, 25], 6, 0.5, { m: 'prRustD' }); M.box([-14, 8, 20.6], [7, 5, 3], 0.4, { m: 'prSoot' }); });
    wheel(28, 18, 0); wheel(28, -18, 1); wheel(-14, 18, 1); wheel(-14, -18, 0); wheel(-34, 18, 0); wheel(-34, -18, 0);
  }, [0, 0, -2]);
  M.group('tyre', () => M.tor([8, 36, 2.6], 6.4, 3, { m: 'tyre', rot: [8, 0, 0] }));
  drift(M, 34, -20, 22, 12, 7); drift(M, -26, -20, 26, 11, 5); drift(M, -6, 19, 34, 8, 3.4); drift(M, 44, 12, 12, 13, 4); rocks(M, r, 9, 46, 56, 1, 3); return M; };
MODELS.antenna = () => { const M = new PM('antenna'), r = rng(109);
  M.group('base', () => { M.box([-44, 0, 1.6], [11, 11, 2.6], 0.8, { m: 'prConc' }); M.box([-44, 0, 4.6], [6.6, 6.6, 0.8], 0.3, { m: 'prRustD' }); bolts(M, [-44, 0, 5.4], 7.6, 4, 0.9, { m: 'steel' }); });
  M.group('stub', () => lattice(M, [-44, 0, 15], 11, 4.6, 4.4, 2, 0.85, 0.5, { m: 'prRed' }));
  M.group('bent', () => { for (const [y, z] of [[4.4, 26], [-4.4, 26], [4.4, 24], [-4.4, 22]]) M.chain([[-44 + (z < 25 ? 4 : -4), y, z], [-37, y * 0.9, z + 3], [-30, y, 21]], [0.85, 0.85, 0.7], { m: 'prRust' }); });
  M.frame([0, 0, 0], [0, 79, 6], () => { M.group('fall', () => lattice(M, [0, 0, 0], 36, 4.4, 3.6, 7, 0.85, 0.5, { m: 'prDish', tint: 0.8 })); M.group('bands', () => { raw(M, [0, 0, 0], [6, 6, 5.4], q => `(length(abs(${q}.xy)-vec2(4.0))-0.98)`, { m: 'prRed' }); raw(M, [0, 0, 26], [6, 6, 5], q => `(length(abs(${q}.xy)-vec2(3.72))-0.98)`, { m: 'prRed' }); }); }, [4, 4, 13]);
  M.frame([0, 0, 0], [0, 100, 26], () => { M.group('tip', () => { lattice(M, [0, 0, 0], 11, 3.4, 1.4, 3, 0.7, 0.45, { m: 'prDish', tint: 0.8 }); M.cap([0, 0, 10], [0, 0, 24], 0.5, { m: 'steel' }); for (const z of [14, 18, 22]) M.cap([-6 + z * 0.15, 0, z], [6 - z * 0.15, 0, z], 0.35, { m: 'steel' }); }); }, [48, 11, 5]);
  M.frame([0, 0, 0], [30, -50, 40], () => M.group('drum', () => { M.cyl([0, 0, 0], [5, 0, 0], 8, 1, { m: 'prDish' }); M.cyl([4, 0, 0], [6, 0, 0], 6.8, 0.2, { sub: 1, m: 'prPodD' }); M.tor([5, 0, 0], 7.6, 0.6, { m: 'prPodD', rot: [0, 90, 0] }); M.cap([-5, 0, 0], [0, 0, 0], 1.4, { m: 'gun' }); }), [12, 20, 5]);
  M.group('wire', () => { M.chain([[-40, 6, 22], [-30, 14, 4], [-18, 20, 0.6], [-4, 17, 0.6], [8, 20, 2]], [0.55, 0.5, 0.5, 0.5, 0.5], { m: 'black' }); M.chain([[-46, -6, 20], [-50, -16, 2], [-34, -20, 0.6], [-14, -16, 0.6]], [0.4, 0.4, 0.4, 0.4], { m: 'gun' }); });
  drift(M, -46, -6, 15, 12, 3.6); drift(M, 34, 7, 18, 9, 3.4, 6); drift(M, 11, 22, 11, 8, 2.4); rocks(M, r, 9, 18, 40, 0.8, 2.6); return M; };
MODELS.bags = () => { const M = new PM('bags'), r = rng(113);
  const row1 = (n, z, x0, g) => { for (let k = 0; k < n; k++) { const x = x0 + k * 12.6; bag(M, r, x, Math.sin(x * 0.05) * 5, z, Math.cos(x * 0.05) * 13, 1.08, { g: g + (k >> 2) }); } };
  row1(6, 0, -31, 'r0'); for (let k = 0; k < 5; k++) bag(M, r, -25 + k * 12.6, 8.4 + Math.sin(k) * 1.5, 0, 6, 1.05, { g: 'r9' }); row1(5, 5.6, -26, 'r1'); row1(5, 11, -31, 'r2'); row1(3, 16.4, -26, 'r3');
  bag(M, r, 30, 17, 0, 50); bag(M, r, 40, 6, 0, 100); bag(M, r, 18, 23, 0, -20, 0.95);
  M.group('gear', () => { M.box([-8, 18, 4], [6, 4, 4], 0.5, { m: 'prDrab', rot: [0, 0, -14] }); M.box([-8, 18, 4], [6.15, 4.15, 0.8], 0.2, { m: 'prYel', rot: [0, 0, -14] }); M.cap([-30, 12, 1], [-24, 8.6, 27], 0.8, { m: 'prWood' }); M.box([-30.4, 12.6, 1.6], [3, 0.5, 4], 0.3, { m: 'prRustD', rot: [-10, 12, 30] }); M.ell([12.6, 0, 17.4], [5.4, 4.8, 4.8], { m: 'oliveD', clip: [[0, 0, -1, 0.4]] }); M.ell([12.6, 0, 17.4], [6.4, 5.6, 0.7], { m: 'armourD' }); M.box([12.6, 0, 19], [5.5, 0.8, 3.4], 0.6, { m: 'canvasD' }); });
  drift(M, -6, -7, 38, 9, 5); drift(M, 34, 8, 14, 12, 2.6); drift(M, -10, 17, 22, 8, 1.8); rocks(M, r, 6, 24, 40, 0.8, 2.4); return M; };
MODELS.wire = () => { const M = new PM('wire'), r = rng(127), Rr = 10, pt = 6.4;
  const coil = (c, L, R0, pit, ph, rz) => { const cs = TAU * R0 / Math.hypot(TAU * R0, pit); raw(M, c, [L, R0 + 1.4, R0 + 1.4], q => { const x = `(${q}.x-${f(pit / TAU)}*atan(${q}.z,${q}.y)+${f(ph)}+sin(${q}.x*0.21)*0.9)`, d = `length(vec2(length(${q}.yz)-${f(R0)}+sin(${q}.x*0.33+1.0)*0.7,(mod(${x}+${f(pit / 2)},${f(pit)})-${f(pit / 2)})*${f(cs)}))`;
    return `((min(${d}-0.24,max(${d}-0.62,abs(mod(atan(${q}.z,${q}.y)*${f(R0)},4.2)-2.1)-0.16)))*0.72)`; }, { m: 'prRust', tint: 1.15, rot: [0, 0, rz], g: 'coil' + rz + ph }); };
  coil([-1, 0, 9.2], 35, Rr, pt, 0, 3); coil([-1, 0, 9.2], 35, Rr * 0.96, pt * 1.12, 3, 3);
  for (const [x, y, t] of [[-33, -2, -8], [0, 1.5, 5], [33, 2, 14]]) M.group('p' + x, () => { M.cap([x, y, 0], [x + t * 0.4, y - 1, 27], 0.95, { m: 'prRustD' }); M.tor([x + t * 0.3, y - 0.8, 21], 1.7, 0.45, { m: 'prRust', rot: [90, 0, 0] }); M.tor([x + t * 0.15, y - 0.4, 12], 1.7, 0.45, { m: 'prRust', rot: [90, 0, 0] }); });
  M.group('rag', () => { M.box([14, 6, 15], [4, 0.4, 5], 0.2, { m: 'canvas', rot: [30, 10, 20], disp: '(vnoise(P*0.5)-0.5)*2.2' }); M.box([-17, 8.6, 9], [3.6, 0.3, 2.6], 0.1, { m: 'prYel', rot: [-10, 12, 6] }); });
  drift(M, -20, 0, 20, 9, 2.2); drift(M, 24, 2, 18, 10, 2.6); rocks(M, r, 6, 14, 30, 0.7, 2); return M; };

// ---------- atlases ----------
const D = { dust: 0.42, dustC: [0.3, 0.29, 0.28], q: 0.88 };
window.P25_PROP_MODELS = MODELS;
P25SETS.prop = o => { const S = (name, cells, model, ppu, x = {}) => { const n = o.n && cells > 1 ? Math.min(+o.n, cells) : cells; return Object.assign({ name: 'prop-' + name, cells: n, model: typeof model === 'string' ? (() => { let m; return () => m || (m = MODELS[model]()); })() : model, yaw: yaw25(n), ppu }, D, x); };
  const RD = Math.PI / 180, bore = L => [GUN.tr[0] + Math.cos(GUN.el * RD) * L, 0, GUN.tr[2] + Math.sin(GUN.el * RD) * L].map(v => +v.toFixed(1)), fd = [2 + Math.cos(24 * RD) * 24.4, 0, 133 + Math.sin(24 * RD) * 24.4].map(v => +v.toFixed(1));
  return p25bakeAll([
    S('pod', 16, 'pod', 5), S('sentry', 16, 'sentry', 5.5), S('bunker', 8, 'bunker', 4, { misc: { det: 0.5 } }),
    S('fallen', 8, 'fallen', 5.5, { misc: { det: 0.4 }, meta: { pole: [0, 0, 0], note: 'the flag (prop-flag) stands at this origin' } }),
    S('flag', 4, i => MODELS.flag(i), 5, { yaw: () => 0, key: i => 'f' + i, cells: 4, meta: { frames: 'cell = wave frame, wind towards +x', cloth: [25, 0, 74] }, misc: { shadow: 0.55 } }),
    S('batbase', 1, 'batbase', 4, { misc: { det: 0.5 }, yaw: () => 0, meta: { pit: [0, 0, 9], rack: RACK, rackYaw: Math.PI / 2 } }),
    S('batgun', 32, 'batgun', 4, { meta: { pivot: [0, 0, 0], muzzle: bore(78), breech: bore(-26), lamp: bore(-15).map((v, i) => v + [-5, 5.4, 8][i]), elev: GUN.el } }),
    S('shell', 16, 'shell', 6, { meta: { axisZ: 3.9 } }), S('shellgnd', 8, 'shellgnd', 6),
    S('mast', 1, 'mast', 4, { misc: { det: 0.6 }, yaw: () => 0, meta: { head: [0, 0, 115], screen: [39.5, 13.6, 16.4], lamp: [44, 14, 20] } }),
    S('dish', 32, 'dish', 4, { meta: { pivot: [0, 0, 115], feed: fd } }),
    S('vault0', 8, () => MODELS.vault(0), 4, { misc: { det: 0.5 }, meta: { door: [49, 0, DZ], lamp: [46.4, -28, 38.6] } }), S('vault1', 8, () => MODELS.vault(1), 4, { misc: { det: 0.5 }, meta: { door: [44, 0, DZ], lamp: [46.4, -28, 38.6] } }),
    S('wreck', 16, 'wreck', 4, { meta: { spark: [-40, 0, 24] } }),
    S('barrels', 8, 'barrels', 5), S('crates', 8, 'crates', 5), S('truck', 8, 'truck', 4), S('antenna', 8, 'antenna', 4.5), S('bags', 8, 'bags', 5), S('wire', 8, 'wire', 5),
  ], o); };
})();
