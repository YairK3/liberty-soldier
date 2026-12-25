/* 2.5D set `ship`: drop pods (falling and planted), the Gavel rack pod, the extraction pad and its console, the Heron shuttle and the
   strike jet Falcon-1. Run: node tools/bake/p25-run.mjs ship [only=podfall|podsol|podsup|podwpn|podgavel|pad|heron|jet].
   Camera reminder: we look north and 55 degrees down, so faces with normals +-x are edge-on: anything that must be read (intakes,
   nozzles, interiors) is raked or opened toward the top or the south (+y). */
'use strict';
(() => {
/* ---------- painted patterns: a tint whose channels are GLSL expressions of the model point P ---------- */
const X = e => ({ e, toFixed: () => '(' + e + ')', valueOf: () => 1 });       // p25f() accepts it as if it were a number
const lin = h => p25hex(h).map(v => Math.pow(v, 2.2)), f = v => +v < 0 ? '(' + (+v).toFixed(4) + ')' : (+v).toFixed(4);
/* paint(material, [[mask, hex], ...], shade): the material's colour with other paints masked on top, times a shade expression */
function paint(mat, list, shade) {
  const b = P25MATS[mat].col.map(v => Math.pow(v, 2.2)), L = list.map(([m, h]) => [m, lin(h)]);
  return [0, 1, 2].map(c => X(L.reduce((e, [m, h]) => `mix(${e},${f(h[c] / Math.max(b[c], 1e-3))},${m})`, '1.0') + (shade ? '*' + shade : '')));
}
const rng = (e, a, b) => `(step(${f(a)},${e})*step(${e},${f(b)}))`, haz = (e, p) => `step(0.5,fract((${e})/${f(p)}))`;
const and = (...m) => '(' + m.join('*') + ')', or = (...m) => `min(1.0,${m.join('+')})`, not = m => `(1.0-${m})`;
const line = (e, at, w) => `smoothstep(${f(w)},${f(w * 0.4)},abs(${e}-${f(at)}))`;            // one seam
const seams = (e, s, off, w) => `smoothstep(${f(w)},${f(w * 0.4)},abs(fract((${e}-${f(off)})/${f(s)}+0.5)-0.5)*${f(s)})`; // a row of seams
const tone = (a, sa, b, sb, amt) => `(1.0+${f(amt)}*(hash31(vec3(floor(${a}/${f(sa)})+3.0,floor(${b}/${f(sb)})+7.0,2.0))-0.5))`; // panel-to-panel tone
const dots = (u, su, v, v0, r) => `step(length(vec2((fract(${u}/${f(su)})-0.5)*${f(su)},${v}-${f(v0)})),${f(r)})`; // a row of rivets
/* block stencil: 3 x 5 bitmaps, u to the right, v downward, s = pixel size */
const GL = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001001010010', 8: '111101111101111', 9: '111101111001111',
  A: '010101111101101', C: '111100100100111', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '111100101101111', H: '101101111101101', L: '100100100100111', N: '111101101101101', O: '111101101101111', P: '111101111100100', R: '110101110101101', S: '111100111001111', T: '111010010010010', U: '101101101101111', V: '101101101101010', X: '101101010101101', '-': '000000111000000' };
function txt(str, u, v, u0, v0, s) { const out = []; [...str].forEach((ch, i) => { const g = GL[ch]; if (!g) return; let n = 0; for (let k = 0; k < 15; k++) if (g[k] === '1') n |= 1 << k;
  const a = `((${u}-${f(u0 + i * 4 * s)})/${f(s)})`, b = `((${v}-${f(v0)})/${f(s)})`;
  out.push(`(step(0.0,${a})*step(${a},2.999)*step(0.0,${b})*step(${b},4.999)*float((${n}>>clamp(int(floor(${a}))+3*int(floor(${b})),0,14))&1))`); }); return or('0.0', ...out); }
const groove = (m, d) => `${f(d)}*(${m})`;

/* a model whose painted patterns (P.x, P.y, P.z in tints and grooves) follow the frame the part was added in */
class ShipModel extends P25Model {
  _add(p) { super._add(p); const q = this.layers[this.cur].at(-1);
    if (q.clip) q.clip = q.clip.map(c => c[3] < 0 ? [c[0], c[1], c[2], { toFixed: () => `(${c[3].toFixed(5)})`, valueOf: () => c[3] }] : c); // "- -0.1" would not compile
    if (!this.tf) return this; const o0 = this.pt([0, 0, 0]), R = this.rot([1, 0, 0, 0, 1, 0, 0, 0, 1]);
    const ax = 'xyz', loc = [0, 1, 2].map(i => `dot(P-${p25v3(o0)},${p25v3([R[i], R[3 + i], R[6 + i]])})`), sub = e => e.replace(/\bP\.([xyz])/g, (m, c) => loc[ax.indexOf(c)]);
    if (q.o.disp) q.o.disp = sub(q.o.disp); if (Array.isArray(q.o.tint)) q.o.tint = q.o.tint.map(t => t.e ? X(sub(t.e)) : t); return this; }
}

/* ---------- materials ---------- */
mat25('shHull', { col: '#6b757b', rough: 0.5, metal: 0.2, det: 'paint', wear: 0.8, grime: 0.7 });
mat25('shHullD', { col: '#3e454b', rough: 0.52, metal: 0.25, det: 'paint', wear: 0.8 });
mat25('shDark', { col: '#22262a', rough: 0.55, metal: 0.4, det: 'metal', wear: 0.6 });
mat25('shWhite', { col: '#cfcdc2', rough: 0.5, det: 'paint', wear: 0.8 });
mat25('shYel', { col: '#d8a428', rough: 0.52, metal: 0.05, det: 'paint', wear: 0.9 });
mat25('shTrim', { col: '#d8a428', rough: 0.52, metal: 0.05, det: 'plate', wear: 0.7, trim: 1 });
mat25('shGlass', { col: '#0a1a22', rough: 0.08, metal: 0.3, det: 'glass', wear: 0, emis: [0.0, 0.018, 0.03] });
mat25('shBurnt', { col: '#2a211c', rough: 0.9, metal: 0.1, det: 'concrete', wear: 0.4 });
mat25('shHeat', { col: '#6d6a6c', rough: 0.35, metal: 0.9, det: 'metal', wear: 0.4 });         // heat-blued nozzle steel
mat25('shHot1', { col: '#4a1c0c', rough: 0.7, det: 'metal', wear: 0, emis: [0.95, 0.2, 0.03] });
mat25('shHot2', { col: '#6a2408', rough: 0.7, det: 'none', wear: 0, emis: [1.5, 0.48, 0.08] });
mat25('shHot3', { col: '#ffd890', rough: 0.7, det: 'none', wear: 0, emis: [2.6, 1.7, 0.7] });
mat25('shLit', { col: '#8a8478', rough: 0.7, metal: 0.1, det: 'paint', wear: 0.5, emis: [0.3, 0.2, 0.09] });   // interior surfaces washed by warm lamps
mat25('shDeck', { col: '#6b6c69', rough: 0.55, metal: 0.4, det: 'metal', wear: 0.6, emis: [0.1, 0.075, 0.04] });
mat25('shLitD', { col: '#4c4a44', rough: 0.8, det: 'paint', wear: 0.5, emis: [0.1, 0.066, 0.028] });
mat25('shLamp', { col: '#fff0c8', rough: 0.3, det: 'none', wear: 0, emis: [1.5, 1.15, 0.6] });
mat25('shLampOff', { col: '#8f8b7a', rough: 0.25, det: 'glass', wear: 0 });
mat25('shPad', { col: '#77736a', rough: 0.95, det: 'concrete', wear: 0.6 });
mat25('shJet', { col: '#7e888e', rough: 0.42, metal: 0.25, det: 'paint', wear: 0.6 });
mat25('shJetD', { col: '#4a5359', rough: 0.45, metal: 0.3, det: 'paint', wear: 0.6 });
mat25('shMed', { col: '#2f7a4a', rough: 0.55, det: 'paint', wear: 0.6 });
mat25('shOlive', { col: '#6c7750', rough: 0.55, metal: 0.15, det: 'paint', wear: 0.9 });
const BIO = ['Hive', 'Ash', 'Frost'], EARTH = [['#5a4a36', '#3c3024'], ['#3b3735', '#262322'], ['#8d949b', '#5a5048']];
EARTH.forEach(([a, b], i) => { mat25('shEarth' + i, { col: a, rough: 1, det: 'concrete', wear: 0, grime: 0.3 }); mat25('shEarthD' + i, { col: b, rough: 1, det: 'concrete', wear: 0, grime: 0.4 }); });

/* ---------- drop pods ----------
   Pod frame: z = 0 at the nose tip, the door side is +y (toward the camera), 70 tall, 30 wide. */
const OCT = d => [[0.7071, 0.7071, 0, d], [-0.7071, 0.7071, 0, d], [0.7071, -0.7071, 0, d], [-0.7071, -0.7071, 0, d]];
function nose(M, hot) { // the ablative heat shield: a stepped ogive
  M.group('nose', () => {
    const D = '(fbm(P*0.7)-0.5)*0.9'; M.ell([0, 0, 20], [14, 14, 17], { m: 'shBurnt', disp: D, clip: [[0, 0, 1, 0]] });
    M.cyl([0, 0, 18], [0, 0, 21.5], 14.6, 0.8, { m: hot ? 'shHot1' : 'shDark' });
    if (hot) { M.ell([0, 0, 20], [14.1, 14.1, 17.1], { m: 'shHot1', k: 2, disp: D, clip: [[0, 0, 1, -5]] }); M.ell([0, 0, 20], [14.3, 14.3, 17.3], { m: 'shHot2', k: 3, disp: D, clip: [[0, 0, 1, -9.5]] }); M.ell([0, 0, 20], [14.5, 14.5, 17.6], { m: 'shHot3', k: 3, disp: D, clip: [[0, 0, 1, -14]] }); }
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) * 45 * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); M.box([c * 13.6, s * 13.6, 16], [1.6, 1.3, 3.4], 0.4, { m: hot ? 'shHot1' : 'shDark', rot: [0, 0, k * 45 + 22.5] }); }
  });
}
function crown(M, o = {}) { // the top: shoulder, retro motors and four air-brake fins
  const z = 57;
  M.group('crown', () => {
    M.box([0, 0, z + 1.5], [14.2, 14.2, 2.6], 0.7, { m: 'armour2', clip: OCT(16.4) });
    M.cyl([0, 0, z + 3], [0, 0, z + 7], 9.6, 0.9, { m: 'armourD' });
    M.cyl([0, 0, z + 6], [0, 0, z + 8.6], 7.2, 0.6, { m: 'armour' });
    M.cyl([0, 0, z + 7.4], [0, 0, z + 9.5], 4.6, 0.3, { m: 'shDark', sub: 1 });
    M.cyl([0, 0, z + 5.5], [0, 0, z + 7.6], 4.4, 0.2, { m: o.hot ? 'shHot2' : 'shHeat' });
    M.box([0, 0, z + 8.2], [6.6, 0.5, 0.5], 0.2, { m: 'steel' }); M.box([0, 0, z + 8.2], [0.5, 6.6, 0.5], 0.2, { m: 'steel' });
    for (let k = 0; k < 4; k++) { const a = (k * 90 + 45) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
      M.cyl([c * 11.4, s * 11.4, z + 3], [c * 11.4, s * 11.4, z + 6.4], 2.5, 0.4, { m: 'gun' }); M.cyl([c * 11.4, s * 11.4, z + 5.6], [c * 11.4, s * 11.4, z + 7], 1.7, 0.1, { m: 'black', sub: 1 }); }
  });
  if (!o.nofins) M.group('fins', () => { for (let k = 0; k < 4; k++) { const d = k * 90 + 45, a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), r = o.finR || 18.5, t = o.fin == null ? 30 : o.fin;
    M.frame([0, 0, 0], [0, 0, d], () => { M.frame([14, 0, z - 6], [0, t, 0], () => {
      M.box([14.6, 0, z + 3.5], [1, 5.2, 10], 0.5, { m: 'armour2', clip: [[0, 0.8, 0.6, 8.2], [0, -0.8, 0.6, 8.2]] });
      M.box([15.5, 0, z + 6.6], [0.5, 4, 1.5], 0.2, { m: 'shTrim' });
      M.box([15.4, 0, z - 1], [0.7, 0.8, 5.5], 0.3, { m: 'shDark' }); }); }); void r; void c; void s; } });
}
function ribs(M, z0, z1, m = 'armourD') { M.group('ribs', () => { for (let k = 0; k < 4; k++) { const a = (k * 90 + 45) * Math.PI / 180, c = Math.cos(a) * 15.7, s = Math.sin(a) * 15.7;
  M.box([c, s, (z0 + z1) / 2], [1.7, 3, (z1 - z0) / 2], 0.6, { m, rot: [0, 0, k * 90 + 45] });
  for (const z of [z0 + 4, z1 - 4]) M.box([c * 1.07, s * 1.07, z], [1.2, 1.9, 1.5], 0.4, { m: 'steel', rot: [0, 0, k * 90 + 45] }); } }); }

/* the soldier's pod */
function podSoldier(M, open, hot, b) {
  nose(M, hot);
  const p = paint('armour', [[and(rng('P.z', 25.5, 28.5), haz('P.x+P.y+P.z', 4)), '#1a1a18'], [txt('07', 'P.x', '(-P.z)', -11.6, -53, 0.9), '#23262a']], tone('P.x', 9, 'P.z', 11, 0.16));
  M.group('body', () => {
    M.box([0, 0, 39], [15, 15, 18.5], 0.9, { m: 'armour', clip: OCT(17.2), tint: p, disp: groove(or(line('P.z', 30, 0.35), line('P.z', 50, 0.35)), 0.35) });
    M.box([0, 0, 23], [15.4, 15.4, 2], 0.6, { m: 'shTrim', clip: OCT(17.6) });
    if (open) M.box([0, 9, 39.5], [8.6, 14, 15.2], 1.6, { m: 'shLitD', sub: 1 });
    else M.box([0, 16, 39.5], [9.4, 2, 15.6], 1, { m: 'shDark', sub: 1 });
  });
  M.group('side', () => { for (const s of [-1, 1]) { M.box([s * 15.2, 1, 40], [0.9, 5.5, 9], 0.4, { m: 'armour2' }); for (let i = 0; i < 4; i++) M.box([s * 16, 1, 35 + i * 3.4], [0.5, 4.2, 0.8], 0.2, { m: 'shDark' }); } });
  if (!open) M.group('door', () => { // closed hatch
    M.box([0, 14.6, 39.5], [8.6, 1.4, 14.8], 0.8, { m: 'armour', tint: paint('armour', [[and(rng('P.z', 43, 45)), '#1c1e20']], '1.08') });
    M.box([0, 15.9, 48.5], [5.6, 1, 2.4], 0.6, { m: 'visorHot' }); M.box([0, 15.8, 48.5], [6.8, 0.4, 3.6], 0.6, { m: 'shDark' });
    M.box([0, 16.1, 36], [4.6, 0.6, 4.4], 0.4, { m: 'shTrim' }); M.box([-6.2, 16.2, 37], [0.7, 0.9, 4], 0.3, { m: 'steel' });
    M.box([0, 16, 28], [6, 0.7, 1.6], 0.3, { m: 'armourD' }); });
  else {
    M.group('inside', () => { // padded cradle, harness, lamps
      M.box([0, -3.2, 40], [6.8, 1.6, 13], 1.2, { m: 'canvasD', disp: groove(seams('P.z', 5, 0, 0.7), 0.5) });
      M.box([0, -1.4, 52], [4.4, 1.5, 2.4], 0.9, { m: 'canvas' });
      for (const s of [-1, 1]) { M.box([s * 3.2, -1.2, 42], [0.9, 0.5, 9], 0.3, { m: 'shYel', rot: [0, s * 7, 0] }); M.box([s * 7.7, 4, 40], [0.7, 1.2, 12], 0.3, { m: 'cyan' }); M.box([s * 7.2, 9, 34], [1, 2.6, 2.2], 0.4, { m: 'armourD' }); }
      M.box([0, -0.7, 38.5], [2.2, 0.8, 1.8], 0.5, { m: 'steel' });
      M.box([0, 6, 25.2], [7.6, 7.5, 0.8], 0.3, { m: 'shDeck', disp: groove(or(seams('P.x', 2.2, 0, 0.5), seams('P.y', 2.2, 0, 0.5)), 0.4) });
    });
    M.group('hatch', () => { // the hatch has dropped open and forms the step toward the camera
      M.frame([0, 16, 25], [64, 0, 0], () => {
        M.box([0, 16.5, 11], [8.8, 1.5, 14.6], 0.9, { m: 'armour2' });
        M.box([0, 18, 11], [7, 0.6, 12.4], 0.4, { m: 'armourD', disp: groove(seams('P.z', 3.2, 0, 0.8), 0.5) });
        for (const s of [-1, 1]) M.box([s * 7.9, 18.2, 11], [0.8, 0.6, 13.4], 0.3, { m: 'shTrim' }); });
      for (const s of [-1, 1]) M.cyl([s * 8.8, 14.5, 38], [s * 8.6, 29, 18.5], 0.75, 0.2, { m: 'steel' });
    });
  }
  ribs(M, 24, 57); crown(M, { hot, fin: open ? 12 : 34 });
  M.group('lamps', () => { for (const s of [-1, 1]) M.sph([s * 11.9, 11.9, 58.4], 1.3, { m: hot || open ? 'amber' : 'shLampOff' }); });
  void b;
}

/* the supply pod: closed, a square armoured crate pod; open, petals down around a rack of crates */
const petalPaint = () => paint('armour2', [], tone('P.x', 7, 'P.z', 8, 0.2));
function podSupply(M, open, hot, used) {
  nose(M, hot);
  M.group('core', () => {
    M.box([0, 0, 23.5], [15, 15, 2.8], 0.8, { m: 'armourD', clip: OCT(18.4) });
    if (!open) {
      M.box([0, 0, 40], [15.2, 15.2, 15.5], 1.2, { m: 'armour', clip: OCT(18.8), tint: paint('armour', [[and(rng('P.z', 26, 28.6), haz('P.x+P.z-P.y', 4)), '#1a1a18']], tone('P.x+0.3', 15, 'P.z', 9, 0.14)), disp: groove(or(line('P.x', 0, 0.4), line('P.y', 0, 0.4)), 0.7) });
      M.box([0, 0, 47.5], [15.8, 15.8, 3], 0.6, { m: 'shTrim', clip: OCT(19.3) });
      for (const s of [-1, 1]) { M.box([s * 7.4, 15.6, 36.5], [5, 0.9, 6.4], 0.5, { m: 'armour2' }); M.box([s * 7.4, 16.4, 36.5], [3.6, 0.4, 5], 0.3, { m: 'armourD', disp: groove(seams('P.z', 2.5, 0, 0.5), 0.35) }); M.box([s * 2, 16.2, 31], [0.9, 0.8, 2.4], 0.3, { m: 'steel' }); }
      M.box([-15.8, 0, 37], [0.8, 8, 6], 0.4, { m: 'armour2' }); M.box([15.8, 0, 37], [0.8, 8, 6], 0.4, { m: 'armour2' });
    } });
  if (!open) { ribs(M, 25, 56); crown(M, { hot, fin: 34 }); return; }
  M.group('rack', () => { // a stepped display: low deck in front, high shelf behind, so the camera sees both loads
    M.box([0, -9, 41], [12.4, 2.6, 16.5], 0.7, { m: 'armour', tint: paint('armour', [], tone('P.x', 8, 'P.z', 8, 0.16)) });
    M.box([0, -6.2, 48], [11, 0.7, 8.6], 0.3, { m: 'shDark', disp: groove(seams('P.x', 3.6, 0, 0.5), 0.4) });
    for (const s of [-1, 1]) { M.box([s * 12.2, -4, 41], [1.1, 3.4, 16], 0.4, { m: 'gun' }); M.box([s * 12, 2.4, 33], [0.9, 7, 8.6], 0.4, { m: 'gun', clip: [[0, 0.77, 0.64, 7.6]] }); M.box([s * 11.2, -4.6, 47], [0.5, 0.7, 6], 0.2, { m: 'shLamp' }); }
    M.box([0, 1.5, 26.4], [12.2, 13, 0.9], 0.3, { m: 'gun' }); M.box([0, 14.4, 26.6], [12.4, 0.8, 1.5], 0.3, { m: 'shTrim' });
    M.box([0, -1.6, 41], [11.6, 5, 0.9], 0.3, { m: 'gun' }); M.box([0, 3.4, 41], [11.8, 0.7, 1.3], 0.3, { m: 'shTrim' });
  });
  if (!used) M.group('goods', () => {
    const crate = (x, y, z, h, m, st) => { M.box([x, y, z], h, 0.5, { m, disp: groove(line('P.x', x, 0.4), 0.3) }); for (const q of [-1, 1]) M.box([x + q * h[0] * 0.62, y, z], [0.55, h[1] + 0.3, h[2] + 0.3], 0.2, { m: st }); M.box([x, y + h[1] + 0.2, z + 0.4], [1.1, 0.4, 0.9], 0.15, { m: 'steel' }); };
    crate(-5.9, 8.8, 30.6, [5, 4.6, 3.3], 'olive', 'shDark'); crate(5.6, 9.2, 30, [4.9, 4.4, 2.7], 'furn', 'shYel'); crate(5.4, 8.6, 34.6, [4, 3.6, 1.9], 'olive', 'shDark');
    M.box([-6, -1.6, 45.8], [4.4, 3.4, 3.7], 0.6, { m: 'white' }); M.box([-6, 1.9, 45.6], [0.7, 0.3, 2.4], 0.05, { m: 'shMed' }); M.box([-6, 1.9, 45.6], [2.4, 0.3, 0.7], 0.05, { m: 'shMed' }); M.box([-6, -1.6, 49.6], [0.7, 2.2, 0.3], 0.05, { m: 'shMed' }); M.box([-6, -1.6, 49.6], [2.2, 0.7, 0.3], 0.05, { m: 'shMed' });
    for (let i = 0; i < 3; i++) { const x = 1.6 + i * 3.8; M.cyl([x, -1.2, 41], [x, -1.2, 48.4], 1.65, 0.4, { m: i % 2 ? 'furn' : 'olive' }); M.cyl([x, -1.2, 48], [x, -1.2, 50.2], 0.95, 0.2, { m: 'brass' }); }
    for (const q of [-1, 1]) M.frame([0, 0, 0], [0, 0, q > 0 ? 0 : 180], () => M.frame([14, 0, 22], [0, 20, 0], () => { M.box([24.5, 0, 26.4], [4.4, 5.4, 2.4], 0.5, { m: 'olive' }); M.box([24.5, 0, 26.4], [0.8, 5.8, 2.7], 0.2, { m: 'strap' }); M.box([24.5, 0, 28.8], [2.6, 1, 0.5], 0.3, { m: 'steel' }); }));
  });
  M.group('cap', () => { M.box([0, -7.6, 58.6], [14, 6.8, 2], 0.8, { m: 'armour2' }); M.box([0, -7.6, 60.4], [11, 4.4, 1.1], 0.5, { m: 'shTrim' }); M.box([0, -0.8, 58.6], [10, 0.7, 0.8], 0.3, { m: 'shLamp' });
    M.cyl([0, -7.6, 61], [0, -7.6, 63.8], 2.9, 0.6, { m: 'gun' }); M.cyl([9, -10, 60], [9, -10, 73], 0.42, 0.1, { m: 'steel' }); M.sph([9, -10, 73], 1, { m: 'redL' });
    for (const s of [-1, 1]) M.cyl([s * 7.4, -7.6, 60], [s * 7.4, -7.6, 63], 2, 0.4, { m: 'gun' }); });
  petals(M, 4, 0, 20, 28, 10.5);
}
/* n armoured petals hinged round the base ring (z 22), lying open: tilt = degrees above horizontal */
function petals(M, n, a0, tilt, len, hw) {
  for (let k = 0; k < n; k++) M.group('petal' + k, () => { const d = a0 + k * 360 / n;
    M.frame([0, 0, 0], [0, 0, d], () => { M.frame([14, 0, 22], [0, tilt, 0], () => {
      const L = len / 2, x = 14 + L, cl = [[0.5, 0.866, 0, L * 0.5 + hw * 0.62], [0.5, -0.866, 0, L * 0.5 + hw * 0.62]];
      M.box([x, 0, 22], [L, hw, 1.7], 0.7, { m: 'armour2', clip: cl });
      M.box([x, 0, 23.6], [L - 2, hw - 2.2, 0.9], 0.4, { m: 'shDark', clip: cl.map(c => [c[0], c[1], c[2], c[3] - 2.2]) });
      M.box([x - 1, 0, 24.3], [L - 6, 1.2, 0.8], 0.3, { m: 'gun' }); for (const s of [-1, 1]) M.box([x - 5, s * hw * 0.5, 24.2], [L * 0.45, 1.1, 0.7], 0.3, { m: 'gun' });
      M.box([x + L * 0.52, 0, 24.6], [1.7, hw * 0.52, 0.8], 0.3, { m: 'shTrim' });
      M.cyl([14, -hw * 0.75, 22], [14, hw * 0.75, 22], 1.5, 0.3, { m: 'steel' }); }); }); });
}

/* the weapon pod: closed, a slim pod with long doors; open, gull doors and a gun rack facing the camera. gun: 'mg' | null; tubes: Gavel rack */
function podWeapon(M, open, hot, gun, tubes) {
  nose(M, hot);
  M.group('core', () => {
    M.box([0, 0, 23.5], [15, 13, 2.8], 0.8, { m: 'armourD', clip: OCT(17.6) });
    if (!open) {
      M.box([0, 0, 40], [14.6, 12.6, 16], 1, { m: 'armour', clip: OCT(16.4), tint: paint('armour', [[and(rng('P.z', 26, 28.6), haz('P.x+P.z-P.y', 4)), '#1a1a18']], tone('P.x+0.3', 15, 'P.z', 12, 0.14)), disp: groove(line('P.x', 0, 0.4), 0.7) });
      for (const s of [-1, 1]) { M.box([s * 6.9, 12.4, 40], [4.9, 1.2, 13], 0.7, { m: 'armour2' }); M.box([s * 6.9, 13.7, 41], [2.2, 0.5, 10.6], 0.3, { m: 'shTrim' }); M.box([s * 1.3, 13.4, 36], [0.6, 1, 3], 0.3, { m: 'steel' }); }
    } });
  if (!open) { ribs(M, 25, 56); crown(M, { hot, fin: 34 }); return; }
  M.group('spine', () => {
    M.box([0, -7, 41], [13.4, 3.4, 16.5], 0.9, { m: 'armour', tint: paint('armour', [], tone('P.x', 9, 'P.z', 8, 0.16)) });
    M.box([0, -3.3, 41], [11.6, 0.8, 14.8], 0.3, { m: 'shDark', disp: groove(seams('P.x', 3.4, 0, 0.6), 0.45) });
    M.box([0, 1, 25.6], [12.4, 9.6, 1.1], 0.4, { m: 'gun' }); M.box([0, 10.6, 25.6], [12.6, 0.7, 1.4], 0.3, { m: 'shTrim' });
    for (const s of [-1, 1]) M.box([s * 12.4, -2.6, 41], [0.6, 0.8, 13], 0.25, { m: 'blue' });
  });
  M.group('cap', () => { M.box([0, -3.6, 58.6], [14.2, 8.4, 2.2], 0.8, { m: 'armour2' }); M.box([0, -3.6, 60.6], [10, 5.4, 1.2], 0.5, { m: 'armourD' });
    M.box([0, 3.6, 58.7], [12, 1.2, 1.1], 0.4, { m: 'shTrim' }); M.box([0, 3.6, 57.1], [9, 0.8, 0.5], 0.2, { m: 'shLamp' });
    for (const s of [-1, 1]) M.cyl([s * 6.6, -4, 60], [s * 6.6, -4, 63], 2, 0.4, { m: 'gun' }); M.cyl([0, -5, 61], [0, -5, 71], 0.42, 0.1, { m: 'steel' }); M.sph([0, -5, 71], 1, { m: 'redL' }); });
  for (const s of [-1, 1]) M.group('wing' + s, () => M.frame([s * 13.6, -5, 40], [0, 0, s * -112], () => { // doors folded out to the sides
    M.box([s * 13.6, 3, 40.5], [1.6, 8, 15.4], 0.8, { m: 'armour2' }); M.box([s * 12, 3, 40.5], [0.7, 6.4, 13.4], 0.4, { m: 'shDark' });
    M.box([s * 11.4, 3, 33], [0.8, 4.4, 1], 0.3, { m: 'gun' }); M.box([s * 11.4, 3, 46], [0.8, 4.4, 1], 0.3, { m: 'gun' });
    M.box([s * 11.2, 8.4, 40.5], [0.7, 0.9, 13.4], 0.3, { m: 'shTrim' });
    for (let i = 0; i < 3; i++) M.box([s * 10.6, 0.6 + i * 2.7, 36.4], [1, 1, 2.2], 0.3, { m: 'olive' }); }));
  if (tubes == null) {
    M.group('mounts', () => { for (const s of [-1, 1]) { M.box([s * 6.6, 0.6, 41], [1.2, 3.8, 1.2], 0.4, { m: 'shYel' }); M.box([s * 6.6, 4.2, 42.6], [1.2, 0.8, 2.2], 0.3, { m: 'shYel' }); }
      for (const s of [-1, 1]) M.cyl([s * 5.4, 4.4, 26], [s * 5.4, 4.4, 31], 3.5, 0.6, { m: 'olive' }); for (const s of [-1, 1]) { M.cyl([s * 5.4, 4.4, 30.6], [s * 5.4, 4.4, 31.8], 2.4, 0.3, { m: 'steel' }); } });
    if (gun) M.group('gun', () => { const y = 3.6, z = 43.6; // a belt-fed support gun lying across the rack
      M.box([-1, y, z], [7.4, 1.9, 2.6], 0.5, { m: 'gun' }); M.box([-1.5, y, z + 2.9], [6, 1.4, 0.7], 0.3, { m: 'steel' }); M.cyl([6, y, z + 0.4], [18.5, y, z + 0.4], 1.25, 0.2, { m: 'gun' }); M.cyl([16.4, y, z + 0.4], [20.4, y, z + 0.4], 1.9, 0.3, { m: 'shDark' });
      M.box([-12, y, z - 0.4], [4, 1.5, 2.3], 0.6, { m: 'furn' }); M.box([-15.7, y, z - 1], [0.9, 1.7, 3.4], 0.4, { m: 'poly' }); M.box([-5, y, z - 4.2], [1.1, 1.2, 2.4], 0.4, { m: 'furn', rot: [0, 14, 0] });
      M.box([2.6, y + 1.4, z - 4], [2.8, 2.2, 2.4], 0.4, { m: 'olive' }); M.box([10.5, y, z - 1.6], [3.8, 1.2, 0.8], 0.3, { m: 'furn' }); M.box([1, y, z + 4.4], [2.2, 0.9, 0.9], 0.3, { m: 'poly' }); });
  } else {
    M.group('cradle', () => { for (const z of [33, 50]) M.box([0, 4, z], [12.6, 0.9, 1], 0.3, { m: 'shYel' }); for (let i = 0; i <= 4; i++) M.box([-12 + i * 6, 5.8, 50], [0.5, 2.6, 1.3], 0.2, { m: 'steel' }); M.box([0, 11.6, 28.2], [12.4, 0.7, 2], 0.3, { m: 'steel' }); });
    M.group('tubes', () => { for (let i = 0; i < tubes; i++) { const x = -9 + i * 6; M.frame([x, 8.2, 27], [0, 0, 0], () => {
      M.cyl([x, 8.2, 26.6], [x, 8.2, 62], 2.55, 0.3, { m: 'shOlive', tint: paint('shOlive', [[or(rng('P.z', 55, 56.6), rng('P.z', 34, 35)), '#e0c040']]) }); M.cyl([x, 8.2, 59.6], [x, 8.2, 62.6], 2.95, 0.4, { m: 'shDark' }); M.cyl([x, 8.2, 60.6], [x, 8.2, 63.4], 1.9, 0.1, { m: 'black', sub: 1 }); M.cyl([x, 8.2, 59], [x, 8.2, 61.6], 1.7, 0.6, { m: 'red' });
      M.cyl([x, 8.2, 26], [x, 8.2, 30], 3, 0.4, { m: 'shDark' }); M.box([x, 11.1, 44], [0.9, 1, 3.4], 0.3, { m: 'poly' }); M.box([x, 11.2, 50.6], [0.7, 0.8, 1.2], 0.2, { m: 'gun' }); }); } });
  }
}
/* rough relief n steep enough to make the marcher overshoot: scales the primitive's whole distance by q (closes and reopens the brackets of p25primDist's "(e+(disp))") */
const rough = (n, q = 0.5) => `0.0))*${f(q)}+(((${n})*${f(q)}`;
/* the churned-earth crater rim round a planted pod */
function rim(M, b, R, seed, gap) {
  const e = 'shEarth' + b, d = 'shEarthD' + b, r = (k => () => (k = Math.imul(k ^ k >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0, ((k ^ k >>> 13) >>> 0) / 4294967296))(seed * 7919 + 13);
  const D = rough('(vnoise(P*0.3)-0.5)*4.6+(vnoise(P*0.8+5.0)-0.5)*1.7+(vnoise(P*2.0)-0.5)*0.5');
  M.group('rim', () => {
    M.tor([0, 0, 1], R, 4.6, { m: e, disp: D }); M.cyl([0, 0, -4], [0, 0, 1.7], R + 5.5, 1.5, { m: d, k: 2.5, disp: rough('(vnoise(P*0.35+9.0)-0.3)*2.0+(vnoise(P*1.1)-0.5)*0.8') });
    for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283 + r() * 0.5; if (gap && Math.abs(a - Math.PI / 2) < gap) continue; const q = R + 1 + r() * 9, s = 1.4 + r() * 2.2, x = Math.cos(a) * q, y = Math.sin(a) * q; M.box([x, y, q > R + 4 ? s * 0.5 : 3.6], [s * 1.2, s, s * 0.8], s * 0.45, { m: i % 3 ? e : d, rot: [r() * 50, r() * 50, r() * 180], disp: rough('(vnoise(P*0.5+2.0)-0.5)*2.4+(vnoise(P*1.4)-0.5)*0.9') }); }
  });
}
const cache = new Map(), memo = (k, fn) => { if (!cache.has(k)) { const M = new ShipModel(k); fn(M); cache.set(k, M); } return cache.get(k); };
const SINK = 13, FALL_TIP = 28;
const planted = (k, fn, R, seed, gap) => (i, b) => memo(k + ':' + i + ':' + b, M => { M.move([0, 0, -SINK], () => fn(M, i)); rim(M, b, R, seed + i, gap); });

const mSol = planted('sol', M => podSoldier(M, 1, 0), 19, 3, 0.55), mSup = planted('sup', (M, i) => podSupply(M, 1, 0, i === 1), 18, 5), mWpn = planted('wpn', (M, i) => podWeapon(M, 1, 0, i === 0), 19, 7), mGav = planted('gav', (M, i) => podWeapon(M, 1, 0, null, i), 19, 9);
const mFall = i => memo('fall' + i, M => M.frame([0, 0, 0], [FALL_TIP, 0, 0], () => [podSoldier, podSupply, podWeapon][i >> 1](M, 0, i & 1), [0, 0, 0]));

/* ---------- the extraction pad (hexagon, R 96, top at z 2.6) and its console ---------- */
function padModel(on) { return memo('pad' + on, M => {
  const H6 = d => [[0.866, 0.5, 0, d], [0.866, -0.5, 0, d], [-0.866, 0.5, 0, d], [-0.866, -0.5, 0, d]], ap = r => r * 0.866, r2 = 'length(P.xy)', lamp = on ? 'shLamp' : 'shLampOff';
  const hexd = 'max(abs(P.y),max(abs(0.866*P.x+0.5*P.y),abs(0.866*P.x-0.5*P.y)))'; // distance to the hexagon's edge line
  const ang = 'atan(P.y,P.x)', spokes = `(${and(`smoothstep(0.7,0.3,abs(sin(${ang}*3.0))*${r2}/3.0)`, `step(16.0,${r2})`)})`;
  const sm = or(line(hexd, 58, 0.6), line(hexd, 28, 0.6), spokes);
  const worn = '(0.55+0.45*smoothstep(0.35,0.5,fbm(P*0.35+2.0)))', yel = '#d0a02a';
  const H = or(and(rng('abs(P.x)', 10, 16.5), rng('abs(P.y)', 0, 20)), and(rng('abs(P.x)', 0, 10.2), rng('abs(P.y)', 0, 3.2)));
  M.group('slab', () => {
    M.box([0, 0, 0.5], [101, ap(101), 1.6], 0.5, { m: 'shDark', clip: H6(ap(101)) });
    M.box([0, 0, 1.2], [94, ap(94), 1.4], 0.4, { m: 'shPad', clip: H6(ap(94)), disp: groove(sm, 0.5),
      tint: paint('shPad', [[and(rng(r2, 38, 42.6), worn), yel], [and(rng(r2, 33.4, 34.4), worn), yel], [and(H, worn), yel], [and(rng(hexd, 71, 73), worn, `step(0.35,fract(${ang}*9.55))`), '#c9c7bd'], [txt('H7', 'P.x', 'P.y', -8, 46, 2.2), '#c9c7bd']],
        `(1.0-0.62*smoothstep(78.0,6.0,${r2})*(0.45+0.55*fbm(P*0.09+4.0)))*(0.9+0.2*hash31(vec3(floor(${ang}*0.95493),floor(${hexd}/28.7),3.0)))`) });
  });
  M.group('curb', () => { for (let k = 0; k < 6; k++) { const a = (k * 60 + 30) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), q = ap(97.4); // striped steel curbs, open toward the ramp side
    M.frame([0, 0, 0], [0, 0, k * 60 + 30], () => { M.box([q, 0, 2.2], [2.6, 46.6, 1.5], 0.5, { m: 'shYel', tint: paint('shYel', [[haz('P.y+P.x', 11), '#1b1b1a']]) }); M.box([q + 4.2, 0, 0.6], [2, 44, 1], 0.3, { m: 'gun' }); }); void c; void s; } });
  M.group('lights', () => { for (let k = 0; k < 12; k++) { const a = (k * 30 + 15) * Math.PI / 180, x = Math.cos(a) * 49, y = Math.sin(a) * 49; M.cyl([x, y, 2], [x, y, 3.2], 2, 0.4, { m: 'gun' }); M.sph([x, y, 2.9], 1.15, { m: on ? 'amber' : 'shLampOff' }); }
    for (let k = 0; k < 6; k++) { const a = (k * 60 + 30) * Math.PI / 180, x = Math.cos(a) * 66, y = Math.sin(a) * 66; M.tor([x, y, 2.6], 2.6, 0.5, { m: 'steel' }); } });
  for (let k = 0; k < 6; k++) M.group('post' + k, () => { const a = k * 60 * Math.PI / 180, x = Math.cos(a) * 92, y = Math.sin(a) * 92;
    if (k % 3 === 0) { M.cyl([x, y, 1.5], [x, y, 4.4], 4.6, 0.8, { m: 'armourD' }); M.cyl([x, y, 4], [x, y, 5], 2.8, 0.5, { m: lamp }); return; } // flush lamps under the nose and the ramp
    M.box([x, y, 3.4], [6.4, 6.4, 2], 0.7, { m: 'armourD', rot: [0, 0, k * 60] }); for (const [u, v] of [[-4.6, -4.6], [4.6, -4.6], [-4.6, 4.6], [4.6, 4.6]]) M.cyl([x + u, y + v, 4], [x + u, y + v, 6], 0.9, 0.2, { m: 'steel' });
    M.cone([x, y, 4], [x, y, 17], 3.4, 2.2, { m: 'shYel', tint: paint('shYel', [[haz('P.z', 6), '#1b1b1a']]) });
    M.box([x, y, 21.4], [4.6, 4, 3.4], 0.8, { m: 'armour2' }); M.box([x, y + 4, 21.4], [3.6, 0.7, 2.4], 0.4, { m: lamp }); M.box([x, y, 24.7], [3.2, 2.6, 0.7], 0.3, { m: lamp }); M.cyl([x, y, 25], [x, y, 28.4], 0.5, 0.1, { m: 'steel' }); M.sph([x, y, 28.8], 1.2, { m: on ? 'redL' : 'red' });
    M.chain([[x - 4, y, 5], [x * 0.93, y * 0.95, 3.4], [x * 0.84, y * 0.93, 2.6]], [0.7, 0.7, 0.7], { m: 'black' }); });
}); }
function consoleModel(on) { return memo('con' + on, M => { M.group('con', () => {
  M.box([0, 0, 1], [13, 9.5, 1.3], 0.4, { m: 'armourD' }); M.box([0, 0.5, 2.6], [11, 7.6, 0.8], 0.3, { m: 'shYel', tint: paint('shYel', [[haz('P.x+P.y', 4), '#1b1b1a']]) });
  M.box([0, -1.4, 11], [8.6, 4.8, 9], 1, { m: 'armour', tint: paint('armour', [], tone('P.x', 9, 'P.z', 7, 0.2)) }); M.box([0, 3.6, 9], [5.6, 0.7, 4.6], 0.4, { m: 'armourD', disp: groove(seams('P.z', 2.2, 0, 0.5), 0.4) });
  for (const s of [-1, 1]) { M.box([s * 9.2, -1.4, 13], [1.1, 5.4, 11.5], 0.5, { m: 'armour2', clip: [[0, 0.6, 0.8, 10.6]] }); M.box([s * 9.6, 2.9, 8], [1, 0.8, 5], 0.3, { m: 'shTrim' }); } });
  M.group('desk', () => { M.frame([0, 0, 21], [-34, 0, 0], () => {
    M.box([0, 0, 21], [8.4, 6.6, 1.5], 0.6, { m: 'armourD' }); M.box([0, -1.6, 22.4], [6.8, 3.8, 0.5], 0.3, { m: on ? 'shScreen' : 'shGlass', tint: on ? paint('shScreen', [[or(and(line('abs(P.x)+P.y*1.2', 1.6, 0.6), rng('P.y', -4, 1)), line('P.y', 1.4, 0.3)), '#fff0b0']]) : 1 });
    for (let i = 0; i < 6; i++) M.box([-5.5 + i * 2.2, 3.9, 22.6], [0.8, 0.8, 0.6], 0.2, { m: i === 1 && on ? 'greenL' : i === 4 && on ? 'amber' : 'poly' }); M.box([0, 6, 22.6], [8, 0.6, 1], 0.3, { m: 'steel' }); });
    M.cyl([7.6, -4.6, 21], [7.6, -4.6, 38], 0.6, 0.2, { m: 'steel' }); M.cyl([7.6, -4.6, 36.5], [7.6, -4.6, 40], 1.6, 0.6, { m: on ? 'orange' : 'red' });
    M.tor([-6, -5.5, 28], 3.4, 0.6, { m: 'steel', rot: [60, 0, 0] }); M.cyl([-6, -5.5, 20], [-6, -5.5, 27], 0.6, 0.1, { m: 'steel' }); M.ell([-6, -5.2, 28], [3.2, 3.2, 1], { m: 'armour', rot: [60, 0, 0] });
    M.chain([[8, 3, 3], [12, 8, 1.6], [18, 10, 1.1], [24, 9, 0.9]], [1, 1, 1, 0.9], { m: 'black' }); });
}); }
mat25('shScreen', { col: '#5a3f0c', rough: 0.3, det: 'none', wear: 0, emis: [0.75, 0.48, 0.1] });

/* ---------- the Heron: nose +x, origin = the landing point, wheels at z 0 ----------
   Hull x -64..148, floor z 16, roof z 62; the ramp hinge is at x -64 and its lip touches the ground at x -104. */
function heron(state) { return memo('heron' + state, M => { // 0 flying, 1 landed, 2 landed with the ramp down
  const fly = state === 0, open = state === 2, hot = fly;
  const cl = (d, e) => [[0, 0.7071, 0.7071, d], [0, -0.7071, 0.7071, d], [0, 0.7071, -0.7071, e], [0, -0.7071, -0.7071, e]];
  const roofY = 'abs(P.y)', band = and(rng('P.x', -23, -12)), band2 = rng('P.x', -9.5, -7);
  const grid = or(line('P.x', -44, 0.45), line('P.x', -4, 0.45), line('P.x', 24, 0.45), line('P.x', 52, 0.45), line('P.x', 82, 0.45), and(line(roofY, 10, 0.45), rng('P.x', -24, 90)), and(line('P.z', 48.5, 0.45), `step(20.0,${roofY})`), and(line('P.z', 30, 0.45), `step(20.0,${roofY})`));
  const riv = and(or(dots('P.x', 3.2, roofY, 11.4, 0.36), dots('P.x', 3.2, roofY, 8.6, 0.36), dots('P.x', 3.2, 'P.z', 50, 0.36), dots('P.x', 3.2, 'P.z', 28.6, 0.36)), 'step(P.x,88.0)');
  const hullPaint = paint('shHull', [[or(band, band2), '#d8a428'], [and(`step(P.z,24.5)`), '#3a4147'], [riv, '#3c4449'], [txt('H-7', 'P.x', '(-P.z)', 24, -47, 2.1), '#cfcdc2'], [txt('HERON', 'P.x', '(-P.z)', -50, -46, 1.25), '#cfcdc2'], [txt('H-7', 'P.x', 'P.y', 30, -8, 3), '#cfcdc2']],
    `${tone('P.x', 14, 'P.y+P.z', 11, 0.22)}*(1.0-0.3*smoothstep(0.45,0.75,fbm(vec3(P.x*0.05,P.y*0.4,P.z*0.12)+3.0)))`);
  M.group('hull', () => {
    M.box([13, 0, 39], [77, 25, 23], 1.4, { m: 'shHull', clip: cl(27, 28), tint: hullPaint, disp: groove(grid, 0.45) });
    M.box([-20, 0, 34.5], [48, 18.5, 17.5], 1, { m: 'shLitD', sub: 1 });                      // cargo bay (opens aft)
    M.box([-52, 0, 58], [26.5, 17, 12], 0.8, { m: 'shLitD', sub: 1 });                        // the roof is cut back over the tail
    M.box([67, 20, 33.5], [9.5, 14, 13.8], 1.4, { m: 'shLitD', sub: 1 });                     // the gunner's door (south side)
  });
  M.group('nose', () => {
    const N = [...cl(26, 26), [0.27, 0.963, 0, 15.2], [0.27, -0.963, 0, 15.2], [0.52, 0, 0.854, 14.4], [0.36, 0, -0.933, 15.8]];
    M.box([116, 0, 37], [32, 25, 24], 1.2, { m: 'shHull', clip: N, tint: paint('shHull', [[and(rng('P.x', 134, 137.5)), '#d8a428'], [`step(P.z,23.5)`, '#3a4147'], [`step(138.0,P.x)`, '#33393e']], tone('P.x', 13, 'P.y+P.z', 12, 0.18)), disp: groove(or(line('P.x', 100, 0.45), line('P.x', 127, 0.45), line('P.z', 32, 0.45)), 0.4) });
  });
  M.group('canopy', () => { // faceted cockpit glass with frames
    const C = [[0.56, 0, 0.8285, 8.4], [-0.7, 0, 0.714, 15.4], [0.2, 0.7, 0.68, 11.6], [0.2, -0.7, 0.68, 11.6], [0.3, 0.954, 0, 13.6], [0.3, -0.954, 0, 13.6]];
    M.box([108, 0, 54], [21, 15, 11], 0.6, { m: 'shGlass', clip: C });
    const bars = or(line('P.x', 95, 1.3), line('P.x', 106.5, 1), line('P.x', 118, 1), and(line('abs(P.y)', 0, 1), 'step(95.0,P.x)'), line('P.y', 7.6, 0.8), line('P.y', -7.6, 0.8), 'smoothstep(52.6,51.4,P.z)');
    M.box([108, 0, 54], [21.5, 15.5, 11.5], 0.6, { m: 'shHullD', clip: C.map(c => [c[0], c[1], c[2], c[3] + 0.5]), disp: `1.1*(1.0-${bars})` });
  });
  M.group('chin', () => { M.sph([134, 0, 24], 6, { m: 'shHullD' }); M.box([139, 3.4, 23.4], [2.6, 1.6, 1.6], 0.5, { m: 'shGlass' }); M.cyl([132, 0, 27], [132, 0, 31], 6.4, 0.8, { m: 'shDark' });
    M.cyl([140, 7, 33], [153, 6, 32.6], 0.9, 0.2, { m: 'steel' }); M.cyl([140, -7, 33], [153, -6, 32.6], 0.9, 0.2, { m: 'steel' });
    M.box([121, 15.6, 30], [5, 1.4, 2.2], 0.6, { m: 'shLamp', rot: [0, 0, -15] }); M.box([120.8, 15.2, 30], [6.4, 1.2, 3.4], 0.6, { m: 'shDark', rot: [0, 0, -15] }); });
  M.group('spine', () => { // roof equipment
    M.box([38, 0, 63.4], [30, 7, 2.8], 1, { m: 'shHullD', clip: [[0.5, 0, 0.866, 14.6], [-0.6, 0, 0.8, 18.6]] }); for (let i = 0; i < 6; i++) M.box([24 + i * 4.6, 0, 66.3], [1.1, 5, 0.6], 0.2, { m: 'black' });
    M.box([74, 0, 63.6], [8, 9.4, 2.6], 0.8, { m: 'shHull', clip: [[-0.5, 0, 0.866, 4.8]] }); M.box([79.6, 0, 64.2], [3, 7.6, 1.8], 0.3, { m: 'black' }); // twin scoop
    M.cyl([6, -13, 61], [6, -13, 64.6], 5, 0.9, { m: 'shHullD' }); M.sph([6, -13, 64.6], 3.6, { m: 'armour' }); // satcom dome
    M.box([-8, 9, 62.4], [7.6, 5.6, 0.9], 0.4, { m: 'shHullD', disp: groove(seams('P.x', 3, 0, 0.5), 0.4) }); M.box([54, 14.4, 61.4], [6, 3.4, 1], 0.4, { m: 'shHullD' });
    M.box([88, 11, 63], [2.4, 0.4, 5], 0.2, { m: 'shDark', clip: [[0.8, 0, 0.6, 3]] }); M.box([-14, -8, 65], [2.6, 0.4, 5], 0.2, { m: 'shDark', clip: [[0.8, 0, 0.6, 3]] });
    M.cyl([52, -14, 61.6], [52, -14, 63.6], 1.7, 0.4, { m: 'shDark' }); M.sph([52, -14, 64], 1.5, { m: 'redL' });
    for (const y of [-15.4, 15.4]) M.box([18, y, 62.6], [16, 0.5, 0.5], 0.2, { m: 'steel' }); });
  M.group('sponson', () => { M.box([-12, 28, 24], [40, 8, 9], 1.6, { m: 'shHull', sym: 1, clip: [[0.45, 0, 0.893, 20.5], [-0.45, 0, 0.893, 20.5], [0, 0.7, 0.714, 9.4], [0.6, 0, -0.8, 26], [-0.6, 0, -0.8, 26]], tint: paint('shHull', [[and(rng('P.z', 16, 19.5), haz('P.x+P.z', 6), rng('P.x', -44, 22)), '#d8a428'], [`step(P.z,20.5)`, '#2c3237']], tone('P.x', 16, 'P.z', 30, 0.2)), disp: groove(seams('P.x', 16, -4, 0.45), 0.4) });
    M.box([-12, 36.2, 25], [7, 0.6, 4.4], 0.4, { m: 'shHullD', sym: 1, disp: groove(seams('P.z', 2.4, 0, 0.5), 0.4) }); M.cyl([14, 35, 26], [14, 37, 26], 3, 0.5, { m: 'shDark', sym: 1 }); M.cyl([14, 36, 26], [14, 37.5, 26], 1.6, 0.3, { m: 'steel', sym: 1 }); });
  M.group('wing', () => { // high stub wings
    const W = [[0.94, 0.342, 0, 29], [-0.9, 0.436, 0, 24]];
    M.box([10, 38, 52], [34, 24, 3.4], 1, { m: 'shHull', sym: 1, clip: W, tint: paint('shHull', [[and(rng('abs(P.y)', 40.5, 44.5)), '#d8a428'], [and(line('P.x', -4, 0.7)), '#2c3237'], [and(rng('P.x', 4, 14), rng('abs(P.y)', 30, 38), haz('P.x+P.y', 4)), '#d8a428']], tone('P.x', 12, 'P.y', 12, 0.22)), disp: groove(or(line('P.x', -4, 0.45), line('P.x', 26, 0.45), line('P.y', 32, 0.4)), 0.4) });
    M.box([10, 26, 50], [26, 5, 6], 2, { m: 'shHullD', sym: 1 }); });
  M.group('nacelle', () => { const y = 62, z = 47; // vectored-thrust engines: raked intake in front, raked nozzle behind
    M.cyl([-8, y, z], [36, y, z], 14, 1.6, { m: 'shHull', sym: 1, tint: paint('shHull', [[rng('P.x', 27, 30.5), '#d8a428'], [and(rng('P.x', -9, 1)), '#33393e']], tone('P.x', 10, 'P.z', 30, 0.2)), disp: groove(or(line('P.x', 1, 0.45), line('P.x', 14, 0.45), line('P.x', 25, 0.45)), 0.5) });
    M.cone([34, y, z], [50, y, z], 14.6, 13.4, { m: 'shHullD', sym: 1, clip: [[0.62, 0, 0.785, 0.62 * 45 + 0.785 * z]] });
    M.cone([37, y, z], [54, y, z], 11.6, 11.2, { m: 'black', sym: 1, sub: 1 }); M.cone([35, y, z], [41, y, z], 4.6, 1.2, { m: 'steel', sym: 1 });
    M.cyl([36, y, z], [37.6, y, z], 11.8, 0.2, { m: 'shDark', sym: 1, disp: '0.9*step(0.55,fract(atan(P.y-62.0,P.z-47.0)*2.2282))' });
    M.box([10, y, z + 14], [11, 4.6, 2], 0.7, { m: 'shHullD', sym: 1 }); for (let i = 0; i < 5; i++) M.box([2 + i * 4, y, z + 16], [1.1, 3.4, 0.5], 0.2, { m: hot ? 'shHot2' : 'black', sym: 1 });
    M.box([12, y + 13.2, z], [8, 1.6, 5], 0.6, { m: 'shHullD', sym: 1, disp: groove(seams('P.x', 4, 0, 0.5), 0.4) }); });
  M.group('nozzle', () => { const y = 62, z = 47; M.frame([-8, 0, z], [0, fly ? 0 : -34, 0], () => {
    M.cone([-12, y, z], [-20, y, z], 12.6, 11.2, { m: 'shHeat', sym: 1, disp: groove(`smoothstep(0.86,0.96,cos(atan(P.y-62.0,P.z-47.0)*14.0))`, 0.6) });
    M.cyl([-16, y, z], [-29, y, z], 10.6, 0.4, { m: 'shHeat', tint: 0.6, sym: 1 });
    M.cone([-15, y, z], [-42, y, z], 9, 10, { m: hot ? 'shHot2' : 'shBurnt', sym: 1, sub: 1 }); M.cyl([-15, y, z], [-20, y, z], 9.4, 0.2, { m: hot ? 'shHot3' : 'shBurnt', sym: 1 });
    M.box([-32, y, z + 20], [13, 14, 14.4], 0.4, { m: hot ? 'shHot1' : 'shBurnt', sym: 1, sub: 1, rot: [0, 28, 0] }); }); });
  M.group('fin', () => { M.frame([0, 66, 58], [-14, 0, 0], () => { // tail fins on the engines
      M.box([-10, 66, 74], [15, 1.4, 17], 0.6, { m: 'shHull', sym: 0, clip: [[0.8, 0, 0.6, 7.4], [-0.95, 0, -0.3, 13.6]], tint: paint('shHull', [[rng('P.z', 78, 83), '#d8a428']], tone('P.x', 9, 'P.z', 9, 0.2)) }); });
    M.frame([0, -66, 58], [14, 0, 0], () => { M.box([-10, -66, 74], [15, 1.4, 17], 0.6, { m: 'shHull', clip: [[0.8, 0, 0.6, 7.4], [-0.95, 0, -0.3, 13.6]], tint: paint('shHull', [[rng('P.z', 78, 83), '#d8a428'], [txt('H7', 'P.x', '(-P.z)', -19, -74, 1.7), '#cfcdc2']], tone('P.x', 9, 'P.z', 9, 0.2)) }); }); });
  M.group('navl', () => { M.sph([-20, 74, 88], 1.6, { m: 'greenL' }); M.sph([-20, -74, 88], 1.6, { m: 'redL' }); M.box([30, 76.6, 47], [2, 0.8, 1.2], 0.4, { m: 'greenL' }); M.box([30, -76.6, 47], [2, 0.8, 1.2], 0.4, { m: 'redL' }); });
  M.group('stern', () => { // tail frame, hinge, hazard edging
    for (const s of [-1, 1]) { M.box([-62, s * 21, 39], [4, 4.4, 21.5], 1, { m: 'shHullD', clip: [[0, s * 0.7071, 0.7071, 14.4]] }); M.box([-66, s * 21, 50], [1.4, 2.6, 3], 0.5, { m: s > 0 ? 'greenL' : 'redL' }); M.box([-46, s * 18.6, 62], [18, 1.6, 1.2], 0.4, { m: 'shYel', tint: paint('shYel', [[haz('P.x+P.y', 6), '#1b1b1a']]) }); }
    M.cyl([-64.6, -17, 16], [-64.6, 17, 16], 1.7, 0.3, { m: 'steel' }); });
  M.group('bay', () => { // the lit cargo bay
    M.box([-20, 0, 16.6], [47, 18, 0.9], 0.2, { m: 'shLit', disp: groove(or(seams('P.x', 5, 0, 0.6), line('abs(P.y)', 6, 0.6)), 0.4), tint: paint('shLit', [[and(rng('P.x', -66, -58), haz('P.y+P.x', 6)), '#d8a428']]) });
    for (const s of [-1, 1]) { M.box([-34, s * 15.6, 23], [22, 2.4, 1], 0.4, { m: 'canvas' }); M.box([-34, s * 17.6, 30], [22, 0.8, 5], 0.4, { m: 'canvasD', disp: groove(seams('P.x', 7.3, 0, 0.7), 0.5) }); M.box([-34, s * 18, 42], [24, 0.7, 1.1], 0.3, { m: 'shLamp' }); M.box([-56, s * 12, 17.7], [6, 0.6, 0.4], 0.1, { m: 'amber' }); }
    M.box([-20, 0, 21], [6, 5, 4], 0.6, { m: 'olive' }); M.box([-20, 0, 25], [6.2, 0.8, 0.4], 0.1, { m: 'strap' }); });
  M.group('roofdoor', () => { const door = () => { M.box([-45, 0, 60.2], [20.4, 16.8, 1.6], 0.7, { m: 'shHull', tint: paint('shHull', [[and(rng('P.x', -64, -60), haz('P.y+P.x', 6)), '#d8a428'], [txt('07', '(-P.y)', 'P.x', -7, -55, 2), '#cfcdc2']], tone('P.x', 10, 'P.y', 9, 0.18)), disp: groove(or(line('P.y', 0, 0.5), line('P.x', -36, 0.45), line('P.x', -57, 0.45)), 0.4) });
      M.box([-46, 0, 58.3], [16, 13, 0.7], 0.3, { m: 'shLitD' }); for (const s of [-1, 1]) { M.box([-46, s * 10, 62], [13, 1.2, 0.8], 0.4, { m: 'shHullD' }); } };
    if (open) { M.frame([-27, 0, 61], [0, 82, 0], door); for (const s of [-1, 1]) M.cyl([-45, s * 16, 58], [-30, s * 14, 82], 0.9, 0.2, { m: 'steel' }); } else door(); });
  M.group('ramp', () => { const ramp = () => { M.box([-85.4, 0, 15.6], [21, 15.6, 1.5], 0.5, { m: 'shHullD' }); M.box([-85, 0, 17], [19.6, 12.6, 0.6], 0.2, { m: 'gun', disp: groove(seams('P.x', 3, 0, 0.8), 0.5), tint: 1.5 });
      for (const s of [-1, 1]) { M.box([-85.4, s * 14.4, 17.2], [20.8, 1.6, 0.8], 0.3, { m: 'shYel', tint: paint('shYel', [[haz('P.x+P.y', 6), '#1b1b1a']]) }); for (let i = 0; i < 5; i++) M.sph([-70 - i * 8, s * 14.4, 18.1], 0.8, { m: 'amber' }); }
      M.box([-105.4, 0, 15.6], [2, 14.6, 1], 0.4, { m: 'steel' }); };
    if (open) { M.frame([-64.6, 0, 16], [0, -20.5, 0], ramp); for (const s of [-1, 1]) M.cyl([-62, s * 17.4, 33], [-88, s * 16.6, 8.4], 0.8, 0.2, { m: 'steel' }); } else M.frame([-64.6, 0, 16], [0, 88, 0], ramp); });
  M.group('gun', () => { // door gun, its crew seat and light
    M.box([67, 14, 19.4], [9, 9, 0.9], 0.2, { m: 'shLit', disp: groove(seams('P.x', 3, 0, 0.6), 0.4) }); M.box([67, 24.4, 19.2], [10, 1.2, 1.2], 0.4, { m: 'shYel', tint: paint('shYel', [[haz('P.x', 4), '#1b1b1a']]) });
    M.box([67, 8.5, 34], [9.4, 0.8, 13], 0.3, { m: 'shLit', disp: groove(or(seams('P.x', 6, 67, 0.5), seams('P.z', 7, 32, 0.5)), 0.4) });
    M.box([72.6, 11.6, 23.4], [3, 2.6, 3.4], 0.5, { m: 'olive' }); M.box([72.6, 11.6, 27.2], [3.2, 2.8, 0.6], 0.2, { m: 'shYel' }); M.box([72.8, 10.4, 35], [2.4, 1, 3.4], 0.4, { m: 'red' }); M.box([60.4, 13, 23], [2.6, 3.4, 1], 0.4, { m: 'canvasD' }); M.box([60, 9.8, 36], [1.2, 0.7, 5], 0.2, { m: 'shLamp' });
    M.cyl([67, 23, 20], [67, 23, 29], 1.4, 0.3, { m: 'steel' }); M.box([67, 21, 31.4], [2.2, 6, 2.2], 0.5, { m: 'gun' }); M.cyl([67, 27, 31.6], [67, 41, 31], 1.1, 0.2, { m: 'gun' }); M.cyl([67, 38, 31.1], [67, 43, 30.9], 1.7, 0.3, { m: 'shDark' }); M.box([63.4, 20, 30.6], [2, 2.6, 2.4], 0.4, { m: 'olive' });
    M.box([67, 25.4, 48.6], [11, 0.8, 0.9], 0.3, { m: 'steel' }); M.box([46, 25.6, 34.5], [10, 0.9, 13], 0.6, { m: 'shHull', tint: 1.08, disp: groove(or(line('P.x', 46, 0.5), line('P.z', 36, 0.5)), 0.3) }); M.box([53, 26.6, 35], [0.7, 0.6, 3], 0.3, { m: 'steel' }); });
  if (!fly) M.group('gear', () => {
    const leg = (x, y, zt, w) => { M.cyl([x, y, 2], [x, y, zt], 2.5, 0.4, { m: 'steel' }); M.cyl([x, y, zt * 0.5], [x, y, zt + 2], 3.6, 0.6, { m: 'shHullD' }); M.box([x, y, 1.7], [w, w * 0.8, 1.7], 0.7, { m: 'shDark' }); M.box([x, y, 3.6], [w * 0.55, w * 0.5, 0.9], 0.4, { m: 'shYel' });
      M.cyl([x - w * 0.7, y, 3.4], [x - 1, y, zt * 0.72], 0.9, 0.2, { m: 'steel' }); M.cyl([x + w * 0.7, y, 3.4], [x + 1, y, zt * 0.72], 0.9, 0.2, { m: 'steel' }); };
    for (const s of [-1, 1]) { leg(-36, s * 31, 15, 6.4); leg(12, s * 31, 15, 6.4); } leg(108, 0, 19, 7); leg(108, 0, 19, 7);
    for (const s of [-1, 1]) for (const x of [-36, 12]) M.box([x, s * 38, 14], [6.4, 0.7, 4.4], 0.3, { m: 'shHull', rot: [s * -24, 0, 0] }); });
}); }

/* ---------- Falcon-1: nose +x, modelled round (0, 0, JZ); its layout is re-anchored so (ox, oy) is the jet's own centre ---------- */
const JZ = 16;
const falcon = () => memo('falcon', M => M.move([0, 0, JZ], () => {
  const sy = 'abs(P.y)';
  M.group('fuse', () => {
    M.chain([[41, 0, -1.2], [30, 0, -0.4], [16, 0, 0], [0, 0, 0.4], [-30, 0, 0.2]], [0.5, 2.4, 4.4, 5, 4.4], { m: 'shJet', tint: paint('shJet', [['step(30.5,P.x)', '#33393e'], [rng('P.x', 27, 28.6), '#d8a428']], tone('P.x', 8, 'P.y+P.z', 5, 0.16)) });
    M.box([-10, 0, 0], [26, 8.4, 3.4], 1.6, { m: 'shJet', k: 1.4, tint: paint('shJet', [], tone('P.x', 9, 'P.y', 6, 0.2)), disp: groove(or(seams('P.x', 11, 2, 0.3), line(sy, 4.2, 0.3)), 0.25) });
    M.box([-12, 0, 4.4], [22, 1.6, 1.5], 0.7, { m: 'shJetD', k: 0.6 }); });
  M.group('canopy', () => { M.ell([17, 0, 3.4], [9.5, 2.9, 3.6], { m: 'shGlass' }); for (const x of [12.6, 19.5]) M.tor([x, 0, 3.3], 3, 0.42, { m: 'shJetD', rot: [0, 90, 0], clip: [[0, 0, -1, 20]] }); M.box([8.4, 0, 4.4], [3, 2, 1.8], 0.8, { m: 'shJet' }); });
  M.group('intake', () => { M.box([9, 7.2, -0.6], [9, 2.9, 3], 0.7, { m: 'shJetD', sym: 1, clip: [[0.7, 0, 0.714, 5.4]] }); M.box([15.5, 7.2, -0.6], [6, 2.1, 2.2], 0.3, { m: 'black', sym: 1, sub: 1 }); });
  M.group('wing', () => { M.box([-4, 21, -0.6], [22, 16, 0.95], 0.4, { m: 'shJet', sym: 1, clip: [[0.77, 0.638, 0, 10.4], [-0.96, 0.28, 0, 13.4]], tint: paint('shJet', [[and(line(`P.x*0.77+${sy}*0.638`, 18.4, 1.1)), '#4a5359'], [and(rng(sy, 22, 25.4), 'step(-16.0,P.x)'), '#d8a428'], [and(line(`P.x*0.96-${sy}*0.28`, -17, 0.4)), '#2a2f33'], [txt('F1', 'P.x', 'P.y', -10, -20, 1.25), '#cfcdc2']], tone('P.x', 7, 'P.y', 7, 0.18)) });
    M.cyl([-19, 36.6, -0.6], [-4, 36.6, -0.6], 0.9, 0.3, { m: 'shJetD', sym: 1 }); });
  M.group('stores', () => { for (const y of [15.5, 28.5]) { M.box([-5, y, -2.2], [4, 0.5, 1.4], 0.2, { m: 'shJetD', sym: 1 }); M.chain([[-12, y, -4], [5, y, -4], [8.4, y, -4]], [1.35, 1.35, 0.4], { m: 'shWhite', sym: 1 }); M.cyl([1.4, y, -4], [2.8, y, -4], 1.5, 0.1, { m: 'shYel', sym: 1 }); M.box([-11, y, -4], [1.6, 2.8, 0.3], 0.1, { m: 'shJetD', sym: 1 }); M.box([-11, y, -4], [1.6, 0.3, 2.8], 0.1, { m: 'shJetD', sym: 1 }); } });
  M.group('tail', () => { M.box([-35, 11, -0.4], [8, 7, 0.7], 0.3, { m: 'shJet', sym: 1, clip: [[0.82, 0.57, 0, 6.4], [-0.93, 0.36, 0, 7.2]], tint: paint('shJet', [[`step(15.2,${sy})`, '#d8a428']]) }); });
  for (const s of [-1, 1]) M.group('fin' + s, () => M.frame([0, s * 6, 3], [s * -24, 0, 0], () => { M.box([-29, s * 6, 9.4], [8.4, 0.6, 8], 0.3, { m: 'shJet', clip: [[0.75, 0, 0.66, 5.6], [-0.95, 0, -0.3, 7.2]], tint: paint('shJet', [[rng('P.z', 12, 14.4), '#d8a428'], ['step(15.6,P.z)', '#4a5359']]) }); }));
  M.group('engine', () => { M.cyl([-30, 4.1, 0], [-37, 4.1, 0], 3.9, 0.5, { m: 'shHeat', tint: 0.8, sym: 1, disp: groove(seams('P.x', 2, 0, 0.35), 0.3) }); M.cyl([-36, 4.1, 0], [-41, 4.1, 0], 3.3, 0.3, { m: 'shHeat', tint: 0.55, sym: 1 }); M.cone([-36, 4.1, 0], [-46, 4.1, 0], 2.7, 2.9, { m: 'shHot2', sym: 1, sub: 1 }); M.box([-42, 4.1, 4.6], [4, 4, 4], 0.1, { m: 'shHot1', sym: 1, sub: 1, rot: [0, 28, 0] }); M.cyl([-35, 4.1, 0], [-38.4, 4.1, 0], 2.7, 0.1, { m: 'shHot3', sym: 1 }); });
  M.group('lamp', () => { M.sph([-8, -37, 0.4], 0.8, { m: 'redL' }); M.sph([-8, 37, 0.4], 0.8, { m: 'greenL' }); });
}));

window.P25SHIP = { X, paint, rng, haz, and, or, not, line, seams, tone, dots, txt, groove, memo, OCT };
const SPECS = window.P25SHIP.specs = [
  { name: 'ship-podfall', cells: 6, model: mFall, key: i => 'f' + i, yaw: () => 0, ppu: 6, dust: 0.05, layers: 'cnhgt', meta: { cells: 'soldier, soldier hot, supply, supply hot, weapon, weapon hot' } },
  { name: 'ship-podsol', cells: 6, model: i => mSol(0, i / 2 | 0), key: i => 's' + (i >> 1), yaw: i => i & 1 ? 0.55 : -0.12, ppu: 6, meta: { cells: 'biome*2 + yaw variant (biome 0 hive, 1 ash, 2 frost)' } },
  { name: 'ship-podsup', cells: 6, model: i => mSup(i & 1, i / 2 | 0), key: i => 'u' + i, yaw: () => 0.12, ppu: 6, meta: { cells: 'biome*2 + (1 = emptied)' } },
  { name: 'ship-podwpn', cells: 6, model: i => mWpn(i & 1, i / 2 | 0), key: i => 'w' + i, yaw: () => -0.1, ppu: 6, meta: { cells: 'biome*2 + (1 = weapon taken)' } },
  { name: 'ship-podgavel', cells: 15, model: i => mGav(i % 5, i / 5 | 0), key: i => 'g' + i, yaw: () => 0.1, ppu: 5, meta: { cells: 'biome*5 + tubes left in the rack (0-4)' } },
  { name: 'ship-pad', cells: 2, model: i => padModel(i), key: i => 'p' + i, yaw: () => 0, ppu: 4, meta: { cells: 'off, on', top: 2.6 } },
  { name: 'ship-padterm', cells: 2, model: i => consoleModel(i), key: i => 'c' + i, yaw: () => 0, ppu: 6, meta: { cells: 'off, on' } },
  { name: 'ship-heron', cells: 3, model: i => heron(i), key: i => 'h' + i, yaw: () => 0, ppu: 3.5, dust: 0.15, meta: { cells: 'flying, landed, landed with the ramp down' } },
  { name: 'ship-jet', cells: 32, model: falcon, yaw: yaw25(32), ppu: 4, dust: 0.05, meta: { centreZ: JZ } },
];
P25SETS.ship = async o => {
  const L = await p25bakeAll(SPECS.map(s => o.n ? Object.assign({}, s, { cells: Math.min(+o.n, s.cells) }) : s), o), j = L['ship-jet'];
  // the renderer hides everything below z = 0, so the jet is modelled JZ up and its cells are anchored on its centre afterwards (scells stay on the ground point below)
  if (j) for (const c of j.cells) c[5] = +(c[5] - JZ * Math.cos(P25.pitch * Math.PI / 180) * j.ppu).toFixed(2);
  return L;
};
})();
