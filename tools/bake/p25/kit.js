/* Soldier kit for the 2.5D camera: backpacks, cape, pavise plate, guard dog drone, and the small pickups and throwables.
   Prefix kit-. window.P25KIT exposes the builders the soldier set needs:
     pack(M, id)    'field' | 'jump' | 'supplypack' | 'shieldpack' | 'dog' | 'pavise' | 'blackbox', front face at RIG25.back
     cape(M, f)     f = 0 (hanging still) .. 4 (streaming out behind at a sprint)
     pavise(M)      the held Pavise plate, on the soldier's left (-y) front quarter
     dog(M)         the guard dog drone, centre at DOG_Z above the ground
     nozzles        jump pack exhaust points
   Every builder adds to M's current layer. The cape is one GLSL surface (kcape below) that the DSL cannot express, so this file adds
   its functions to the shader by wrapping p25shader; that changes nothing for models that don't call them.
   Draft options: demo=1 draws packs and cape on a stand-in mannequin (to judge them), n= limits the yaws. */
'use strict';
(() => {
  const TAU = Math.PI * 2, B = RIG25.back;
  /* ---------- materials ---------- */
  mat25('kitOlive', { col: '#5d6644', rough: 0.6, metal: 0.12, det: 'paint', wear: 1.7, grime: 0.95 });
  mat25('kitOliveD', { col: '#454c33', rough: 0.64, metal: 0.12, det: 'paint', wear: 1.5, grime: 0.95 });
  mat25('kitWhite', { col: '#b9b6a8', rough: 0.58, metal: 0.05, det: 'paint', wear: 1.5, grime: 0.95 });
  mat25('kitHaz', { col: '#c08f22', rough: 0.6, metal: 0.05, det: 'paint', wear: 1.6, grime: 0.9 });
  mat25('kitCap', { col: '#565c60', rough: 0.4, metal: 0.75, det: 'metal', wear: 1.2, grime: 0.8 });
  mat25('kitNavy', { col: '#3f5062', rough: 0.56, metal: 0.15, det: 'paint', wear: 1.6, grime: 0.95 });
  mat25('kitNavyD', { col: '#2c3947', rough: 0.58, metal: 0.15, det: 'paint', wear: 0.7 });
  mat25('kitGrey', { col: '#747b80', rough: 0.45, metal: 0.35, det: 'paint', wear: 0.8 });
  mat25('kitFoam', { col: '#232426', rough: 0.98, det: 'rubber', wear: 0, grime: 0.8 });
  mat25('kitGlassG', { col: '#1f7a34', rough: 0.07, metal: 0, det: 'glass', wear: 0, grime: 0.1, emis: [0.05, 0.42, 0.1] });
  mat25('kitGoo', { col: '#8dffa0', rough: 0.2, det: 'none', wear: 0, grime: 0, emis: [0.25, 0.85, 0.32] });
  mat25('kitCrystal', { col: '#d06a14', rough: 0.12, metal: 0, det: 'glass', wear: 0.6, grime: 0.15, emis: [0.3, 0.09, 0.01] });
  mat25('kitCrystalHot', { col: '#e08a30', rough: 0.12, det: 'glass', wear: 0.5, grime: 0.1, emis: [0.5, 0.21, 0.03] });
  mat25('kitCross', { col: '#58d868', rough: 0.35, det: 'none', wear: 0, grime: 0.2, emis: [0.1, 0.55, 0.16] });
  mat25('kitCrossOff', { col: '#39483b', rough: 0.6, det: 'paint', wear: 0.4 });
  mat25('kitBand', { col: '#bdbdb8', rough: 0.45, metal: 0.05, det: 'paint', wear: 0.5, grime: 0.3, trim: 1 });        // category colour at runtime
  mat25('kitLamp', { col: '#d8d8d4', rough: 0.15, det: 'none', wear: 0, grime: 0, trim: 1, emis: [0.4, 0.4, 0.4] });
  mat25('kitMark', { col: '#a59d80', rough: 0.92, det: 'cloth', wear: 0 });
  mat25('kitCape', { col: '#4a5243', rough: 0.93, det: 'cloth', wear: 0, grime: 0.45 });
  mat25('kitFrag', { col: '#4d5c33', rough: 0.5, metal: 0.2, det: 'paint', wear: 0.9 });
  mat25('kitContact', { col: '#93392a', rough: 0.48, metal: 0.15, det: 'paint', wear: 0.8 });
  mat25('kitFire', { col: '#c05a26', rough: 0.45, metal: 0.15, det: 'paint', wear: 0.8 });
  mat25('kitStun', { col: '#33779c', rough: 0.42, metal: 0.25, det: 'paint', wear: 0.8 });
  mat25('kitSmoke', { col: '#8d9296', rough: 0.45, metal: 0.4, det: 'paint', wear: 0.8 });

  /* ---------- the cape as one GLSL distance ----------
     The centre line is a quadratic curve in the xz plane (A shoulders, C2 control, E hem); t runs along it, y across it. Folds displace the
     sheet along the curve's normal: tight at the pinned shoulders, deep at the hem. part: 0 cloth, 1 trim border, 2 chevron mark. */
  const GLSL = `
float kcape(vec3 p, vec2 A, vec2 C2, vec2 E, vec4 fo, int part){ // fo: fold depth, fold count, ripple depth, phase
  vec2 q = p.xz; float t = 0.0, bd = 1e9; for (int i = 0; i <= 6; i++){ float s = float(i)/6.0; vec2 c = mix(mix(A,C2,s),mix(C2,E,s),s); float dd = dot(q-c,q-c); if (dd < bd) { bd = dd; t = s; } }
  vec2 dA = C2 - A, dB = A - 2.0*C2 + E;
  for (int i = 0; i < 3; i++){ vec2 c = A + 2.0*dA*t + dB*t*t - q, d1 = 2.0*(dA + dB*t); t = clamp(t - dot(c,d1)/max(dot(d1,d1) + 2.0*dot(c,dB), 0.5*dot(d1,d1)), 0.0, 1.0); }
  vec2 c = A + 2.0*dA*t + dB*t*t, tg = normalize(dA + dB*t), nr = vec2(tg.y, -tg.x); vec2 r = q - c; float len = length(dA) + length(E - C2);
  float sd = dot(r, nr), al = dot(r, tg);                                  // off the sheet; past its ends
  float hw = mix(7.0, 9.8, smoothstep(0.0, 0.2, t)) + 2.8*smoothstep(0.1, 1.0, t) + 0.55*sin(t*7.0 + fo.w + sign(p.y)*1.3)*t;
  float v = p.y/hw, g = smoothstep(0.02, 0.85, t);
  float a = v*fo.y + fo.w + 0.5*sin(t*4.0 + v*2.0);
  float f = (sin(a) + 0.35*sin(a*2.3 + 1.7))*fo.x*g + sin(t*9.0 - fo.w*1.7 + v*1.6)*fo.z*t*t + (v*v)*1.6*(1.0 - 0.6*t)*(1.0 - g*0.4);
  float th = 0.24; float sheet = (abs(sd - f) - th)*0.62;
  float fr = 0.012*sin(v*23.0 + fo.w) + 0.02*sin(v*9.7 + 1.0) + 0.035*smoothstep(0.5, 0.9, vnoise(vec3(v*11.0, 3.0, fo.w*0.0))) ; // frayed, uneven hem
  float hem = (t - (1.0 - 0.035 - fr))*len + max(al, 0.0)*step(0.999, t);
  float up = -min(al, 0.0)*step(t, 0.001);
  float side = abs(p.y) - hw + 0.12*sin(t*31.0 + p.y);
  float tear = length(vec2((v - 0.42)*hw*1.3, max(0.0, (0.86 - t))*len)) - 0.75 - 0.5*(t - 0.86);  // one rip in the hem
  float e = max(max(sheet, up), max(max(hem, side), -tear));
  if (part == 0) return e;
  if (part == 1) { float b1 = abs(abs(p.y) - (hw - 1.55)) - 0.62; float b2 = abs((t - 0.875)*len) - 0.75; float b = min(max(b1, (t - 0.905)*len), max(b2, abs(p.y) - hw + 0.95));
    return max(e - 0.05, b*0.8); }
  float ch = 1e9; for (int i = 0; i < 3; i++) { float k = (t - 0.60 - float(i)*0.075)*len + abs(p.y)*0.62; ch = min(ch, max(abs(k) - 0.55, abs(p.y) - 4.6 + float(i)*1.1)); }
  return max(e - 0.05, ch*0.75);
}
`;
  if (!window.__kitGlsl) { window.__kitGlsl = 1; const p0 = window.p25shader;
    window.p25shader = (...a) => { const s = p0(...a).replace(/\)--(\d)/g, ')+$1'); /* a clip plane with a negative offset prints '--' */ return s.includes('kcape(') ? s.replace('const Mat MATS[', () => GLSL + 'const Mat MATS[') : s; }; }
  /* an arbitrary GLSL distance inside a bounding box */
  function custom(M, c, h, expr, o) { const b = `sdBox(P-${p25v3(c)},${p25v3(h)},0.0)`; M.box(c, h, 0, Object.assign({}, o, { disp: `max(${b},${expr})-${b}` })); }

  /* cape frames: control point, hem, folds */
  const CAPE = [
    { c: [-9.4, 29], e: [-12.5, 11.5], fo: [0.95, 11.5, 0.0, 0.4] },
    { c: [-9.6, 28.5], e: [-17.5, 12.5], fo: [1.15, 10.5, 0.5, 1.5] },
    { c: [-9.6, 28.8], e: [-24.0, 15.0], fo: [1.1, 9.5, 0.9, 2.7] },
    { c: [-9.4, 29.5], e: [-30.0, 19.0], fo: [1.05, 8.8, 1.3, 3.9] },
    { c: [-9.4, 30.5], e: [-34.0, 24.0], fo: [1.0, 8.2, 1.7, 5.2] },
  ];
  function cape(M, f) {
    const K = CAPE[f], A = [B - 0.4, RIG25.capeZ + 2.8], v2 = a => `vec2(${p25f(a[0])},${p25f(a[1])})`, call = p => `kcape(P,${v2(A)},${v2(K.c)},${v2(K.e)},${p25v4(K.fo)},${p})`;
    const x0 = K.e[0] - 5, x1 = B + 2.5, z0 = Math.min(K.e[1], 26) - 5, z1 = A[1] + 1.5, c = [(x0 + x1) / 2, 0, (z0 + z1) / 2], h = [(x1 - x0) / 2, 14.5, (z1 - z0) / 2];
    custom(M, c, h, call(0), { m: 'kitCape', g: 'capeS' }); custom(M, c, h, call(1), { m: 'capeTrim', g: 'capeS' }); custom(M, c, h, call(2), { m: 'kitMark', g: 'capeS' });
    // the cowl: a loose roll of cloth over the shoulders and round the back of the neck
    M.group('cowl', () => {
      M.chain([[1.5, 8.4, 45.6], [-2.6, 8.0, 46.4], [-6.2, 5.2, 46.6], [-7.6, 0, 46.2], [-6.2, -5.2, 46.6], [-2.6, -8.0, 46.4], [1.5, -8.4, 45.6]], [0.9, 1.5, 1.8, 1.9, 1.8, 1.5, 0.9], { m: 'kitCape', k: 1.0, disp: '0.45*(vnoise(vec3(P.y*0.5,P.x*0.7,P.z*1.6))-0.5)+0.12*sin(P.z*2.6+P.x*0.9+P.y*0.35)' });
      M.chain([[-3.4, 7.2, 44.6], [-7.0, 4.4, 44.7], [-8.0, 0, 44.4], [-7.0, -4.4, 44.7], [-3.4, -7.2, 44.6]], [1.0, 1.35, 1.5, 1.35, 1.0], { m: 'kitCape', k: 0.7 });
      M.cyl([0.6, 7.4, 46.4], [0.2, 7.6, 47.5], 1.35, 0.3, { m: 'brass', sym: 1 }); }); // cloak pins
  }

  /* ---------- small parts ---------- */
  const bolt = (M, p, ax, r = 0.35, o = {}) => M.cyl([p[0] - ax[0] * 0.3, p[1] - ax[1] * 0.3, p[2] - ax[2] * 0.3], [p[0] + ax[0] * 0.28, p[1] + ax[1] * 0.28, p[2] + ax[2] * 0.28], r, 0.1, Object.assign({ m: 'steel' }, o));
  const hose = (M, pts, r, o = {}) => M.chain(pts, pts.map(() => r), Object.assign({ m: 'black', k: 0.1 }, o));
  /* a bar handle standing off a face: from a to b, lifted by n */
  const handle = (M, a, b, n, r = 0.45, o = {}) => { const A = a.map((v, i) => v + n[i]), C = b.map((v, i) => v + n[i]); M.cap(a, A, r, Object.assign({ m: 'gun' }, o)); M.cap(b, C, r, Object.assign({ m: 'gun' }, o)); M.cap(A, C, r * 1.15, Object.assign({ m: 'gun' }, o)); };
  /* cylinder wedge between angles a0..a1 (less than half a turn) about a vertical axis: painted ring segments, arc plates */
  const wedge = (a0, a1) => [[Math.sin(a0), -Math.cos(a0), 0, 0], [-Math.sin(a1), Math.cos(a1), 0, 0]];
  /* ribbon along x or y: a thin strap wrapped over a box (top + both sides). c centre, h box half sizes, w half width of the strap */
  const wrapX = (M, x, y, z, hy, hz, w, m = 'strap', t = 0.28) => M.box([x, y, z], [w, hy + t, hz + t], 0.5, { m });

  /* ---------- backpacks ---------- */
  const harness = M => M.group('harness', () => { // shoulder straps that disappear over the shoulders, shared by the hard packs
    for (const s of [-1, 1]) M.chain([[B - 0.6, s * 5.6, 44.4], [B + 1.4, s * 6.0, 46.4], [B + 4.8, s * 6.2, 47.2]], [0.75, 0.8, 0.7], { m: 'strap', k: 0.3 }); });
  const PACK = {
    field(M) { // the issue rucksack: canvas sack, lid, bedroll, radio with whip antenna, canteen
      M.group('sack', () => {
        M.box([-10.9, 0, 36.2], [3.9, 7.0, 8.2], 2.2, { m: 'canvas', disp: '0.22*sin(P.z*1.1+P.y*0.5)*sin(P.y*0.8+1.0)' });
        M.box([-15.0, 0, 34.2], [1.7, 5.0, 4.7], 1.3, { m: 'canvas', disp: '0.16*sin(P.z*1.4+P.y)' });               // rear pocket
        M.box([-15.4, 0, 38.0], [1.75, 5.35, 1.7], 0.9, { m: 'canvasD', rot: [0, 12, 0] });                             // its flap
        M.box([-11.3, 0, 44.6], [4.6, 7.5, 1.9], 1.5, { m: 'canvasD', rot: [0, 5, 0], disp: '0.18*sin(P.y*1.0+P.x*0.8)' }); }); // lid
      M.group('straps', () => { for (const s of [-1, 1]) { M.box([-11.6, s * 3.3, 45.0], [5.0, 0.62, 1.95], 0.6, { m: 'strap', rot: [0, 5, 0] }); M.box([-16.4, s * 3.3, 40.6], [0.4, 0.62, 3.4], 0.25, { m: 'strap', rot: [0, -8, 0] });
        M.box([-17.2, s * 3.3, 38.2], [0.35, 0.95, 0.85], 0.2, { m: 'steel', rot: [0, 6, 0] }); } });
      M.group('roll', () => { M.cyl([-11.4, -8.4, 26.6], [-11.4, 8.4, 26.6], 2.75, 0.9, { m: 'trouser', disp: '0.12*sin(P.y*2.2+P.z*1.5)' });
        for (const s of [-1, 1]) { M.tor([-11.4, s * 8.35, 26.6], 1.4, 0.28, { m: 'canvasD', rot: [90, 0, 0] }); M.cyl([-11.4, s * 5 - 0.65, 26.6], [-11.4, s * 5 + 0.65, 26.6], 3.02, 0.2, { m: 'strap' }); } });
      M.group('radio', () => { M.box([-10.4, -8.7, 39.0], [2.5, 1.9, 4.2], 0.5, { m: 'oliveD' }); M.box([-13.0, -8.7, 40.6], [0.25, 1.3, 1.5], 0.15, { m: 'black' }); M.box([-13.2, -8.7, 41.0], [0.18, 0.85, 0.45], 0.08, { m: 'amber' });
        for (const y of [-9.4, -8.0]) M.cyl([-10.4, y, 43], [-10.4, y, 44.0], 0.5, 0.15, { m: 'black' }); M.cyl([-11.6, -9.4, 43], [-11.6, -9.4, 45.4], 0.55, 0.2, { m: 'gun' }); M.cone([-11.6, -9.4, 45], [-13.4, -10.4, 62], 0.3, 0.16, { m: 'black' }); M.sph([-13.4, -10.4, 62], 0.42, { m: 'red' }); });
      M.group('canteen', () => { M.box([-10.6, 8.9, 34.4], [2.3, 1.9, 3.6], 1.7, { m: 'canvasD' }); M.cyl([-10.6, 8.9, 37.4], [-10.6, 8.9, 39.2], 1.05, 0.3, { m: 'black' }); M.box([-10.6, 9.1, 35.4], [2.5, 1.95, 0.5], 0.4, { m: 'strap' });
        M.box([-13.6, 7.2, 41.0], [0.9, 0.35, 1.8], 0.2, { m: 'trim', rot: [0, 0, 25] }); }); // rank tab in the set colour
    },
    jump(M) { // two canted turbines on an armoured spine
      M.group('spine', () => {
        M.box([-10.2, 0, 37.5], [3.2, 4.6, 8.6], 1.1, { m: 'armourD', clip: [[-0.55, 0, 0.83, 7.4]] });
        M.box([-13.4, 0, 38.4], [0.9, 3.1, 6.4], 0.6, { m: 'armour' }); M.box([-14.4, 0, 38.4], [0.4, 0.2, 5.2], 0.05, { m: 'black', sub: 1 });
        M.box([-14.25, 0, 42.6], [0.25, 2.2, 0.55], 0.12, { m: 'trim' }); M.box([-14.3, 0, 34.0], [0.2, 1.9, 0.35], 0.1, { m: 'orange' });
        for (const z of [35.8, 37.0, 38.2, 39.4]) M.box([-14.3, 0, z], [0.35, 1.9, 0.22], 0.08, { m: 'gun', rot: [0, 25, 0] });
        M.cap([-10.8, 0, 29.4], [-10.8, 0, 25.6], 2.5, { m: 'kitGrey' }); M.tor([-10.8, 0, 27.6], 2.5, 0.25, { m: 'strap' }); }); // fuel bulb
      for (const s of [-1, 1]) M.frame([-11.5, s * 7.4, 37], [s * -7, 14, 0], () => { const y = s * 8.0, x = -11.5; // nozzle end swings back and out
        M.group('jet' + s, () => {
          M.cyl([x, y, 30.5], [x, y, 45.2], 3.55, 0.8, { m: 'kitGrey' }); M.cyl([x, y, 43.4], [x, y, 46.4], 2.75, 0.1, { m: 'black', sub: 1 });          // intake bore
          for (const z of [33.6, 40.6]) M.tor([x, y, z], 3.55, 0.22, { m: 'black', sub: 1 });
          M.cyl([x, y, 34.6], [x, y, 39.4], 3.85, 0.35, { m: 'armour' });
          M.tor([x, y, 45.0], 3.15, 0.55, { m: 'steel' }); M.sph([x, y, 43.6], 1.25, { m: 'gun' });
          for (let k = 0; k < 5; k++) { const a = k / 5 * TAU; M.box([x + Math.cos(a) * 1.7, y + Math.sin(a) * 1.7, 43.8], [1.35, 0.12, 0.5], 0.05, { m: 'steel', rot: [38, 0, a * 180 / Math.PI] }); }
          M.box([x - 3.75, y, 37], [0.25, 0.9, 1.7], 0.1, { m: 'hazard' }); M.box([x - 3.9, y, 37], [0.2, 0.9, 0.35], 0.05, { m: 'black' }); });
        M.group('noz' + s, () => {
          M.cyl([x, y, 28.9], [x, y, 30.9], 2.7, 0.3, { m: 'gun' }); M.cone([x, y, 29.4], [x, y, 26.4], 2.0, 2.9, { m: 'steel' }); M.cyl([x, y, 22], [x, y, 25.6], 4, 0.05, { m: 'black', sub: 1 });
          M.cyl([x, y, 25.2], [x, y, 27.2], 2.15, 0.3, { m: 'black', sub: 1 }); M.cyl([x, y, 26.4], [x, y, 27.3], 2.1, 0.1, { m: 'orange' });
          for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.78; M.cap([x + Math.cos(a) * 2.9, y + Math.sin(a) * 2.9, 30.2], [x + Math.cos(a) * 2.9, y + Math.sin(a) * 2.9, 27.2], 0.28, { m: 'copper' }); } });
        M.group('fin' + s, () => { M.box([x - 1.2, y + s * 4.6, 35.6], [2.0, 0.35, 3.6], 0.2, { m: 'armour2', clip: [[-0.6, 0, 0.8, 2.6]] }); M.box([x - 1.2, y + s * 4.75, 34.2], [1.9, 0.32, 0.6], 0.15, { m: 'trim' }); }); });
      M.group('plumb', () => { for (const s of [-1, 1]) { hose(M, [[-12.6, s * 2.0, 28], [-14.8, s * 3.4, 29.6], [-14.6, s * 5.0, 32.4]], 0.5, { m: 'copper' }); hose(M, [[-11, s * 3.8, 45.2], [-11.6, s * 5.0, 46.4], [-12.4, s * 6.4, 44.6]], 0.45); } });
    },
    supplypack(M) { // a pack frame with two sealed supply crates and ammo drums
      M.group('frame', () => { for (const s of [-1, 1]) { M.cap([-8.4, s * 8.6, 26.8], [-8.4, s * 8.6, 47.2], 0.6, { m: 'gun' }); M.cap([-8.4, s * 8.6, 26.8], [-16.4, s * 8.6, 26.8], 0.6, { m: 'gun' }); }
        for (const z of [26.8, 47.2]) M.cap([-8.4, -8.6, z], [-8.4, 8.6, z], 0.6, { m: 'gun' }); M.box([-12.4, 0, 26.9], [4.4, 8.4, 0.5], 0.3, { m: 'gun' }); });
      for (const [i, z] of [31.6, 41.0].entries()) M.group('box' + i, () => { const h = i ? 4.5 : 4.2;
        M.box([-12.6, 0, z], [4.1, 8.0, h], 0.8, { m: i ? 'kitOlive' : 'kitOliveD' }); M.box([-12.6, 0, z + h * 0.42], [4.5, 8.4, 0.16], 0.05, { m: 'black', sub: 1 });
        for (const s of [-1, 1]) for (const e of [-1, 1]) M.box([-15.9, s * 7.2, z + e * (h - 0.9)], [1.0, 1.05, 1.05], 0.35, { m: 'steel' });
        M.box([-16.75, 0, z - 0.6], [0.14, 2.5, 0.75], 0.08, { m: 'white' }); M.box([-16.75, 0, z - 0.6], [0.14, 0.75, 2.5], 0.08, { m: 'white' });
        for (const s of [-1, 1]) M.box([-16.8, s * 4.6, z + h * 0.42], [0.35, 0.7, 1.1], 0.18, { m: 'steel' }); });
      M.group('top', () => { M.box([-12.6, 0, 45.6], [0.8, 2.6, 0.14], 0.08, { m: 'white' }); M.box([-12.6, 0, 45.6], [2.6, 0.8, 0.14], 0.08, { m: 'white' });
        for (const s of [-1, 1]) { M.box([-12.7, s * 5.2, 36.6], [4.45, 0.6, 9.3], 0.5, { m: 'strap' }); M.box([-17.25, s * 5.2, 36.0], [0.3, 0.95, 0.9], 0.15, { m: 'steel' }); }
        M.box([-9.4, 0, 47.9], [0.9, 2.2, 0.7], 0.3, { m: 'trim' }); });
      for (const s of [-1, 1]) M.group('drum' + s, () => { M.cyl([-12.2, s * 8.4, 31.4], [-12.2, s * 11.0, 31.4], 3.5, 0.5, { m: 'kitGrey' }); M.cyl([-12.2, s * 11.3, 31.4], [-12.2, s * 11.5, 31.4], 1.2, 0.1, { m: 'black' }); M.tor([-12.2, s * 11.0, 31.4], 2.3, 0.18, { m: 'black', rot: [90, 0, 0], sub: 1 });
        M.box([-12.2, s * 9.4, 40.6], [2.0, 1.4, 3.0], 0.6, { m: 'canvas' }); M.box([-12.2, s * 9.7, 43.2], [2.2, 1.5, 0.9], 0.5, { m: 'canvasD' }); M.box([-14.35, s * 9.6, 41.0], [0.2, 0.55, 0.4], 0.08, { m: 'greenL' }); });
    },
    shieldpack(M) { // an emitter dish between two coil columns
      M.group('hull', () => { M.box([-10.6, 0, 36.6], [3.7, 6.0, 9.4], 2.4, { m: 'armour2' }); M.box([-13.0, 0, 28.8], [2.0, 3.8, 1.8], 0.7, { m: 'armourD' }); M.box([-11.0, 0, 45.6], [2.8, 4.0, 1.3], 0.7, { m: 'armour' });
        M.cyl([-13.2, 0, 37.6], [-15.6, 0, 37.6], 5.6, 0.8, { m: 'armour' }); M.cyl([-14.9, 0, 37.6], [-17, 0, 37.6], 4.3, 0.3, { m: 'black', sub: 1 });
        for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; bolt(M, [-15.6, Math.cos(a) * 5.0, 37.6 + Math.sin(a) * 5.0], [-1, 0, 0], 0.32); } });
      M.group('dish', () => { M.tor([-15.3, 0, 37.6], 3.7, 0.42, { m: 'blue', rot: [0, 90, 0] }); M.tor([-15.4, 0, 37.6], 2.5, 0.35, { m: 'copper', rot: [0, 90, 0] }); M.ell([-15.0, 0, 37.6], [1.5, 1.8, 1.8], { m: 'cyan' });
        for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + Math.PI / 2; M.cap([-15.5, Math.cos(a) * 4.6, 37.6 + Math.sin(a) * 4.6], [-16.5, Math.cos(a) * 1.3, 37.6 + Math.sin(a) * 1.3], 0.36, { m: 'steel' }); } });
      for (const s of [-1, 1]) M.group('coil' + s, () => { const y = s * 8.6, x = -11.2; M.cyl([x, y, 28.0], [x, y, 46.4], 1.5, 0.3, { m: 'gun' });
        M.cyl([x, y, 31.5], [x, y, 42.5], 1.75, 0.3, { m: 'blue' }); for (let k = 0; k < 7; k++) M.tor([x, y, 32.0 + k * 1.66], 1.95, 0.42, { m: 'copper' });
        for (const z of [29.2, 44.6]) M.cyl([x, y, z - 1.3], [x, y, z + 1.3], 2.5, 0.5, { m: 'armourD' }); M.sph([x, y, 47.2], 1.35, { m: 'steel' }); M.sph([x, y, 48.6], 0.55, { m: 'cyan' });
        M.box([-10.6, s * 6.6, 44.4], [1.4, 1.2, 0.8], 0.3, { m: 'gun' }); M.box([-10.6, s * 6.6, 29.4], [1.4, 1.2, 0.8], 0.3, { m: 'gun' }); });
      M.group('misc', () => { M.box([-13.95, 0, 45.4], [0.2, 2.4, 0.45], 0.1, { m: 'trim' }); for (const y of [-2.2, -0.75, 0.75, 2.2]) M.box([-15.05, y, 28.9], [0.2, 0.35, 0.9], 0.08, { m: 'black' });
        for (const s of [-1, 1]) hose(M, [[-14, s * 3.0, 29.6], [-15.6, s * 5.4, 28.6], [-13.4, s * 8.0, 29.4]], 0.5); });
    },
    dog(M) { // the drone's dock: a landing cradle on top of an ammunition hopper
      M.group('hopper', () => { M.box([-11.4, 0, 34.0], [4.2, 6.6, 6.8], 1.0, { m: 'kitNavy' }); M.box([-15.7, 0, 34.0], [0.5, 4.6, 5.0], 0.2, { m: 'kitNavyD' }); M.box([-16.2, 0, 32.2], [0.3, 3.4, 2.2], 0.1, { m: 'black' });
        for (let k = 0; k < 7; k++) M.cap([-16.3, -2.7 + k * 0.9, 31.0], [-16.3, -2.7 + k * 0.9, 33.0], 0.36, { m: 'brass' }); // belt seen through the window
        M.box([-16.25, 0, 37.4], [0.2, 2.8, 0.6], 0.1, { m: 'trim' }); for (const y of [-4, 4]) for (const z of [29.8, 38.2]) bolt(M, [-16.2, y, z], [-1, 0, 0], 0.35); });
      M.group('deck', () => { M.box([-12.6, 0, 42.3], [6.0, 7.6, 1.0], 0.5, { m: 'armourD' }); M.box([-12.6, 0, 43.2], [4.6, 5.8, 0.5], 0.3, { m: 'gun' }); M.cyl([-12.6, 0, 43.2], [-12.6, 0, 44.3], 2.6, 0.3, { m: 'steel' }); M.cyl([-12.6, 0, 44.0], [-12.6, 0, 44.7], 1.6, 0.2, { m: 'cyan' });
        for (const s of [-1, 1]) for (const e of [-1, 1]) M.box([-12.6 + e * 3.4, s * 4.6, 43.7], [0.9, 0.45, 0.2], 0.08, { m: 'hazard', rot: [0, 0, 45 * s * e] }); });
      for (const s of [-1, 1]) for (const e of [-1, 1]) M.group('arm', () => { const x = -12.6 + e * 4.6; M.sph([x, s * 6.8, 43.0], 0.95, { m: 'steel' }); M.cap([x, s * 6.8, 43.0], [x + e * 0.8, s * 9.2, 46.2], 0.6, { m: 'gun' }); M.cap([x + e * 0.8, s * 9.2, 46.2], [x, s * 7.8, 48.6], 0.55, { m: 'gun' }); M.box([x, s * 7.6, 48.8], [0.8, 0.7, 0.6], 0.25, { m: 'hazard' }); });
      M.group('side', () => { for (const s of [-1, 1]) { M.cyl([-11.2, s * 6.4, 32.6], [-11.2, s * 8.6, 32.6], 3.0, 0.5, { m: 'kitGrey' }); M.cyl([-11.2, s * 8.5, 32.6], [-11.2, s * 8.9, 32.6], 1.3, 0.1, { m: 'black' }); }
        hose(M, [[-14.6, 5.6, 36], [-17.6, 6.8, 38.6], [-16.8, 6.2, 42]], 0.55); M.cone([-8.8, -7.4, 42], [-9.2, -8.6, 56], 0.3, 0.16, { m: 'black' }); M.sph([-9.2, -8.6, 56], 0.45, { m: 'blue' }); });
    },
    pavise(M) { // the power pack that drives the plate's arm
      M.group('cell', () => { M.box([-10.6, 0, 37.0], [3.6, 6.4, 7.6], 1.0, { m: 'armourD', clip: [[-0.6, 0, 0.8, 7.2]] }); for (const s of [-1, 1]) { M.cap([-13.6, s * 3.2, 32], [-13.6, s * 3.2, 41.4], 2.3, { m: 'kitNavy' }); for (const z of [34, 39.6]) M.cyl([-13.6, s * 3.2, z - 0.6], [-13.6, s * 3.2, z + 0.6], 2.5, 0.2, { m: 'steel' }); M.box([-15.95, s * 3.2, 36.8], [0.2, 0.5, 1.3], 0.1, { m: 'cyan' }); }
        M.box([-10.6, 0, 28.6], [2.6, 5.0, 1.4], 0.5, { m: 'gun' }); M.box([-12.2, 0, 43.0], [1.6, 4.6, 0.4], 0.2, { m: 'armour', rot: [0, -37, 0] }); M.box([-12.5, 0, 43.3], [0.45, 3.6, 0.4], 0.12, { m: 'trim', rot: [0, -37, 0] });
        for (const y of [-3.0, 0, 3.0]) M.box([-8.6, y, 44.7], [1.3, 0.9, 0.35], 0.15, { m: 'gun' }); for (const s of [-1, 1]) { M.box([-10.6, s * 6.5, 36], [2.4, 0.35, 4.6], 0.2, { m: 'armour2' }); for (const z of [33.4, 34.8, 36.2]) M.box([-10.6, s * 6.9, z], [1.7, 0.2, 0.3], 0.08, { m: 'black' }); }
        M.box([-14.3, 0, 36.8], [0.4, 0.7, 5.2], 0.15, { m: 'steel' }); M.box([-13.3, 0, 28.6], [0.3, 3.6, 0.7], 0.15, { m: 'hazard' }); for (const y of [-2.4, 0, 2.4]) M.box([-13.6, y, 28.6], [0.2, 0.45, 1.0], 0.05, { m: 'black', rot: [35, 0, 0] }); });
      M.group('shoulder', () => { M.cyl([-10.2, -5.6, 42.4], [-10.2, -9.4, 42.4], 2.3, 0.5, { m: 'gun' }); M.cyl([-10.2, -9.2, 42.4], [-10.2, -9.9, 42.4], 1.1, 0.2, { m: 'hazard' }); M.cap([-10.2, -8.2, 42.4], [-7.6, -13.4, 39.6], 1.15, { m: 'kitGrey' }); M.sph([-7.6, -13.4, 39.6], 1.6, { m: 'steel' });
        hose(M, [[-12.8, -5.4, 38], [-13.4, -8.8, 38.6], [-8.6, -13.2, 38.2]], 0.5); });
    },
    blackbox(M) {
      M.frame([0, 0, 0], [0, 0, 90], () => M.move([0, 0, 28], () => recorder(M)), [B - 7.4, 0, 0]);
      M.group('sling', () => { for (const s of [-1, 1]) M.chain([[B - 5.4, s * 5.2, 44.6], [B - 0.6, s * 5.6, 45.2], [B + 1.4, s * 6.0, 46.4], [B + 4.8, s * 6.2, 47.2]], [0.7, 0.75, 0.8, 0.7], { m: 'strap', k: 0.3 }); }); },
  };
  // the harness goes last: a smooth-union primitive must not be the first one of a layer (the shader's 1e9 start value swallows it)
  const pack = (M, id) => { (PACK[id] || PACK.field)(M); if (id !== 'field' && id !== 'blackbox' && PACK[id]) harness(M); };
  const nozzles = (() => { const M = new P25Model('n'), out = []; for (const s of [-1, 1]) M.frame([-11.5, s * 7.4, 37], [s * -7, 14, 0], () => out.push(M.pt([-11.5, s * 8.0, 25.6]).map(v => +v.toFixed(2)))); return out; })();

  /* the held plate: a curved shield with a viewport, on the left front quarter (radius 18 about the soldier, as in drawPavise) */
  const PAV_A = [-1.32, 0.02];
  function pavise(M) {
    const mid = (PAV_A[0] + PAV_A[1]) / 2, at = (a, r, z) => [Math.cos(a) * r, Math.sin(a) * r, z], dg = 180 / Math.PI;
    M.group('plate', () => {
      M.cyl([0, 0, 7.5], [0, 0, 43.5], 19.2, 0.5, { m: 'armour', clip: wedge(PAV_A[0], PAV_A[1]) });
      M.cyl([0, 0, 5], [0, 0, 46], 17.5, 0, { m: 'armourD', sub: 1 }); // (the last word on the inside is the liner carve below)
      M.box(at(mid, 18.4, 35.5), [1.6, 4.4, 1.7], 0.3, { m: 'black', sub: 1, rot: [0, 0, mid * dg] }); // viewport
      for (const e of [0, 1]) M.box(at(PAV_A[e], 18.4, 43.5), [2.5, 3.4, 3.4], 0.1, { m: 'steel', sub: 1, rot: [45, 0, PAV_A[e] * dg] }); // cut top corners
      for (const z of [15.5, 28.5]) M.tor([0, 0, z], 19.2, 0.14, { m: 'black', sub: 1 }); });
    M.group('rib', () => { M.cyl([0, 0, 16.6], [0, 0, 27.4], 19.7, 0.3, { m: 'armour2', clip: wedge(PAV_A[0] + 0.16, PAV_A[1] - 0.16) }); });
    M.group('band', () => { M.cyl([0, 0, 8.6], [0, 0, 11.6], 19.55, 0.2, { m: 'trim', clip: wedge(PAV_A[0] + 0.02, PAV_A[1] - 0.02) }); M.cyl([0, 0, 40.2], [0, 0, 41.4], 19.55, 0.2, { m: 'trim', clip: wedge(PAV_A[0] + 0.12, PAV_A[1] - 0.12) }); });
    M.group('liner', () => M.cyl([0, 0, 5], [0, 0, 46], 17.8, 0, { m: 'armourD', sub: 1 }));
    M.group('port', () => { const r = [0, 0, mid * dg]; M.box(at(mid, 18.3, 35.5), [0.35, 4.3, 1.6], 0.2, { m: 'visor', rot: r }); for (const s of [-1, 1]) M.box(at(mid, 19.1, 35.5 + s * 2.1), [0.6, 5.2, 0.5], 0.25, { m: 'steel', rot: r });
      for (const z of [19.4, 22, 24.6]) for (const s of [-1, 1]) M.box(at(mid + s * 0.085, 19.8, z), [0.3, 1.9, 0.6], 0.08, { m: 'hazard', rot: [s * 32, 0, (mid + s * 0.085) * dg] }); // three chevrons
      for (const e of [0.12, 0.38, 0.62, 0.88]) for (const z of [13.4, 30.6]) { const a = PAV_A[0] + (PAV_A[1] - PAV_A[0]) * e; bolt(M, at(a, 19.35, z), [Math.cos(a), Math.sin(a), 0], 0.5); } });
    M.group('grip', () => { for (const z of [20, 30]) M.cap(at(mid, 17.6, z), at(mid, 15.4, z), 0.7, { m: 'gun' }); M.cap(at(mid, 15.4, 20), at(mid, 15.4, 30), 0.85, { m: 'poly' }); M.cap(at(mid - 0.3, 17, 36), at(mid - 0.4, 13.2, 38), 0.9, { m: 'kitGrey' }); });
  }

  /* ---------- guard dog drone: four ducted fans, a turtle-backed hull, a chin gun ---------- */
  const DOG_Z = 44;
  function dog(M) { M.move([0, 0, DOG_Z], () => {
    for (const e of [-1, 1]) for (const s of [-1, 1]) { const x = e * 8.6, y = s * 8.8, z = 1.4; M.frame([x, y, z], [s * -6, e * 6, 0], () => M.group('duct' + e + s, () => {
      M.cyl([x, y, z - 1.7], [x, y, z + 1.7], 5.2, 0.7, { m: 'kitGrey' }); M.cyl([x, y, z - 3], [x, y, z + 3], 4.25, 0, { m: 'black', sub: 1 });
      M.tor([x, y, z + 1.45], 4.75, 0.35, { m: e > 0 ? 'hazard' : 'armourD' });
      M.box([x, y, z - 1.1], [4.4, 0.3, 0.35], 0.1, { m: 'gun', rot: [0, 0, 30] }); M.box([x, y, z - 1.1], [4.4, 0.3, 0.35], 0.1, { m: 'gun', rot: [0, 0, 120] });
      M.cyl([x, y, z - 1.4], [x, y, z + 1.2], 1.1, 0.4, { m: 'steel' }); for (let k = 0; k < 3; k++) { const a = k * 120 + e * 20 + s * 35, c = Math.cos(a / 57.2958), q = Math.sin(a / 57.2958); M.box([x + c * 2.5, y + q * 2.5, z + 0.5], [1.75, 0.55, 0.12], 0.08, { m: 'poly', rot: [18, 0, a] }); } })); }
    M.group('booms', () => { for (const e of [-1, 1]) { M.cone([e * 3.4, 2.6, 0.2], [e * 5.6, 5.4, 1.0], 1.5, 0.95, { m: 'armourD', sym: 1 }); } });
    M.group('hull', () => { M.ell([0, 0, 0], [7.4, 4.6, 3.6], { m: 'olive' }); M.box([-0.6, 0, 2.7], [4.4, 2.8, 1.5], 1.1, { m: 'olive', k: 0.9 }); M.box([-6.2, 0, 0.6], [2.4, 2.4, 1.9], 0.7, { m: 'armourD', k: 0.3 });
      M.box([-0.4, 0, 4.2], [5.4, 0.13, 0.5], 0.04, { m: 'black', sub: 1 }); for (const x of [-3.2, 1.6]) M.box([x, 0, 2.6], [0.14, 5, 2.2], 0.04, { m: 'black', sub: 1 }); });
    M.group('trimm', () => { M.box([-0.9, 1.45, 4.15], [2.0, 0.42, 0.14], 0.08, { m: 'hazard' }); M.box([-0.9, -1.45, 4.15], [2.0, 0.42, 0.14], 0.08, { m: 'hazard' }); M.box([-8.6, 0, 0.8], [0.2, 1.7, 0.9], 0.1, { m: 'black' }); for (const z of [0.3, 1.3]) M.box([-8.8, 0, z], [0.2, 1.7, 0.14], 0.05, { m: 'steel' });
      M.cone([-5.4, 1.6, 2.2], [-7.6, 2.4, 9.2], 0.28, 0.14, { m: 'black' }); M.sph([-7.6, 2.4, 9.2], 0.42, { m: 'redL' }); M.sph([-1.0, 0, 4.4], 0.5, { m: 'blue' }); });
    M.group('head', () => { M.box([6.4, 0, 0.7], [2.0, 2.6, 1.9], 0.8, { m: 'armourD' }); M.cyl([7.6, 0, 1.1], [9.0, 0, 1.1], 1.55, 0.35, { m: 'gun' }); M.sph([8.6, 0, 1.1], 1.12, { m: 'cyan' }); for (const s of [-1, 1]) M.box([8.3, s * 1.9, 1.7], [0.4, 0.32, 0.32], 0.12, { m: 'amber' }); M.box([7.2, 0, 2.75], [1.9, 2.2, 0.3], 0.2, { m: 'olive', rot: [0, 10, 0] }); });
    M.group('gun', () => { M.box([2.8, 0, -3.9], [3.2, 1.3, 1.2], 0.35, { m: 'gun' }); M.cyl([5.8, 0, -3.9], [12.2, 0, -3.9], 0.62, 0.12, { m: 'gun' }); M.cyl([8.0, 0, -3.9], [10.4, 0, -3.9], 0.95, 0.2, { m: 'poly' }); M.cyl([12.0, 0, -3.9], [13.4, 0, -3.9], 0.9, 0.15, { m: 'steel' }); M.cyl([13, 0, -3.9], [14, 0, -3.9], 0.45, 0, { m: 'black', sub: 1 });
      M.cyl([1.2, 1.2, -4.0], [1.2, 3.0, -4.0], 1.7, 0.3, { m: 'oliveD' }); M.box([1.8, 0, -2.4], [1.2, 0.9, 1.0], 0.3, { m: 'steel' }); });
  }); }
  const DOG_MUZZLE = [13.4, 0, DOG_Z - 3.9];

  /* ---------- stratagem beacon: a ground spike with folding feet; the band and lamp take the category colour ---------- */
  function beacon(M) {
    M.group('body', () => { M.cone([0, 0, 0.3], [0, 0, 3], 0.4, 1.6, { m: 'steel' }); M.cyl([0, 0, 2.2], [0, 0, 13.6], 2.7, 0.5, { m: 'gun' }); M.cyl([0, 0, 1.8], [0, 0, 4.6], 3.1, 0.5, { m: 'armourD' });
      M.cyl([0, 0, 6.4], [0, 0, 9.6], 3.0, 0.25, { m: 'kitBand' }); for (const z of [5.5, 10.5]) M.tor([0, 0, z], 2.75, 0.16, { m: 'black', sub: 1 }); M.cyl([0, 0, 12.0], [0, 0, 14.4], 3.15, 0.5, { m: 'armour' });
      for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.78; bolt(M, [Math.cos(a) * 3.1, Math.sin(a) * 3.1, 13.2], [Math.cos(a), Math.sin(a), 0], 0.32); } });
    M.group('lamp', () => { M.cyl([0, 0, 14.2], [0, 0, 16.0], 1.9, 0.3, { m: 'kitLamp' }); M.sph([0, 0, 16.0], 1.85, { m: 'kitLamp' }); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.5, c = Math.cos(a), s = Math.sin(a); M.chain([[c * 2.35, s * 2.35, 14], [c * 2.3, s * 2.3, 16.6], [0, 0, 18.7]], [0.24, 0.24, 0.24], { m: 'gun' }); } });
    for (let k = 0; k < 3; k++) M.group('foot' + k, () => { const a = k / 3 * TAU + Math.PI / 2 - 0.25, c = Math.cos(a), s = Math.sin(a), d = a * 180 / Math.PI; M.chain([[c * 2.8, s * 2.8, 5.2], [c * 5.0, s * 5.0, 4.4], [c * 6.8, s * 6.8, 0.8]], [0.6, 0.62, 0.5], { m: 'gun' }); M.box([c * 7.0, s * 7.0, 0.5], [1.3, 0.9, 0.45], 0.2, { m: 'steel', rot: [0, 0, d] }); });
    M.group('ant', () => { M.cone([2.2, -1.6, 13.6], [3.2, -2.4, 24.6], 0.28, 0.14, { m: 'black' }); M.sph([3.2, -2.4, 24.6], 0.42, { m: 'kitLamp' }); M.box([-0.4, 2.75, 11.6], [1.0, 0.3, 0.7], 0.1, { m: 'black' }); M.box([-0.4, 3.0, 11.7], [0.6, 0.12, 0.25], 0.05, { m: 'cyan' }); });
  }

  /* ---------- grenades: long axis +x, resting on the ground, about 11 long (drawn larger than life like the old art) ---------- */
  const fuze = (M, x, r, m = 'steel') => M.group('fuze', () => { M.cyl([x, 0, 0], [x + 1.7, 0, 0], r, 0.25, { m }); M.box([x + 2.0, 0, 0.3], [0.9, 0.95, 1.1], 0.3, { m: 'gun' });
    M.chain([[x + 2.4, 0, 1.6], [x + 0.6, 0, 2.6], [x - 2.2, 0.2, 3.9], [x - 5.0, 0.3, 4.0]], [0.42, 0.42, 0.4, 0.34], { m: 'steel' }); M.tor([x + 2.4, 2.0, 0.6], 1.05, 0.22, { m: 'brass', rot: [70, 20, 0] }); });
  const NADE = {
    frag(M) { M.group('b', () => { M.ell([0, 0, 0], [4.4, 3.7, 3.7], { m: 'kitFrag', disp: '-0.34*(1.0-smoothstep(0.0,0.24,abs(sin(P.x*1.25))))*-1.0' }); for (let k = 0; k < 4; k++) M.box([0, 0, 0], [3.9, 0.16, 4], 0.02, { m: 'black', sub: 1, rot: [k * 45 + 22, 0, 0], clip: [[0, 0, 1, 9]] }); M.ell([0, 0, 0], [4.05, 3.35, 3.35], { m: 'kitFrag' }); M.cyl([2.9, 0, 0], [3.8, 0, 0], 2.0, 0.2, { m: 'hazard' }); }); fuze(M, 3.6, 1.5); },
    contact(M) { M.group('b', () => { M.ell([0.4, 0, 0], [4.2, 3.3, 3.3], { m: 'kitContact' }); M.cyl([0.2, 0, 0], [1.1, 0, 0], 3.42, 0.2, { m: 'white' }); M.cone([3.6, 0, 0], [5.8, 0, 0], 1.6, 0.8, { m: 'steel' }); M.cyl([5.6, 0, 0], [6.9, 0, 0], 0.55, 0.15, { m: 'brass' }); });
      M.group('t', () => { M.cone([-3, 0, 0], [-6.6, 0, 0], 1.6, 0.9, { m: 'gun' }); for (let k = 0; k < 4; k++) M.box([-5.6, 0, 0], [1.6, 0.22, 3.1], 0.12, { m: 'kitContact', rot: [k * 45, 0, 0] }); M.cyl([-7.1, 0, 0], [-6.2, 0, 0], 3.1, 0.15, { m: 'gun' }); M.cyl([-8, 0, 0], [-6, 0, 0], 2.6, 0, { m: 'black', sub: 1 }); M.cap([-5.6, 0, 0], [-7.0, 0, 0], 0.8, { m: 'gun' }); }); },
    firebrand(M) { M.group('b', () => { M.cyl([-4.8, 0, 0], [3.6, 0, 0], 3.05, 0.7, { m: 'kitFire' }); for (const x of [-3.4, 2.4]) M.tor([x, 0, 0], 3.1, 0.38, { m: 'gun', rot: [0, 90, 0] }); M.cyl([-1.9, 0, 0], [0.7, 0, 0], 3.2, 0.15, { m: 'black' });
      for (let k = 0; k < 7; k++) { const a = k / 7 * TAU; M.box([-0.6, Math.cos(a) * 3.15, Math.sin(a) * 3.15], [0.95, 0.42, 0.42], 0.2, { m: 'orange', rot: [a * 180 / Math.PI, 0, 0] }); } M.cyl([-5.3, 0, 0], [-4.6, 0, 0], 2.2, 0.2, { m: 'brass' }); }); fuze(M, 3.5, 1.4); },
    stunnade(M) { M.group('b', () => { M.box([-0.6, 0, 0], [4.0, 3.2, 3.2], 0.5, { m: 'kitStun', clip: [0, 1, 2, 3].map(k => [0, Math.cos(k * Math.PI / 2 + Math.PI / 4), Math.sin(k * Math.PI / 2 + Math.PI / 4), 3.35]) });
      for (const x of [-2.6, 1.4]) for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; M.cyl([x, Math.cos(a) * 2.7, Math.sin(a) * 2.7], [x, Math.cos(a) * 4, Math.sin(a) * 4], 0.72, 0.05, { m: 'black', sub: 1 }); } M.cyl([-4.4, 0, 0], [3.2, 0, 0], 2.55, 0.1, { m: 'cyan' });
      M.cyl([-5.4, 0, 0], [-4.2, 0, 0], 3.0, 0.3, { m: 'gun' }); M.cyl([3.0, 0, 0], [4.0, 0, 0], 2.8, 0.3, { m: 'gun' }); }); fuze(M, 3.9, 1.4); },
    smokecan(M) { M.group('b', () => { M.cyl([-5.2, 0, 0], [3.8, 0, 0], 2.85, 0.5, { m: 'kitSmoke' }); M.cyl([-1.2, 0, 0], [0.2, 0, 0], 2.95, 0.1, { m: 'hazard' }); M.cyl([0.7, 0, 0], [1.1, 0, 0], 2.95, 0.05, { m: 'white' }); for (const x of [-4.4, 3.0]) M.tor([x, 0, 0], 2.85, 0.32, { m: 'steel', rot: [0, 90, 0] });
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.3; M.cyl([2.0, Math.cos(a) * 2.5, Math.sin(a) * 2.5], [2.0, Math.cos(a) * 3.4, Math.sin(a) * 3.4], 0.48, 0.05, { m: 'black', sub: 1 }); }
      for (let k = 0; k < 4; k++) { const a = k / 4 * TAU; M.cyl([-5.6, Math.cos(a) * 1.5, Math.sin(a) * 1.5], [-4.8, Math.cos(a) * 1.5, Math.sin(a) * 1.5], 0.5, 0, { m: 'black', sub: 1 }); } }); fuze(M, 3.7, 1.4); },
  };
  const NADES = ['frag', 'contact', 'firebrand', 'stunnade', 'smokecan'];
  const nade = (M, id) => M.frame([0, 0, 0], [18, 0, 0], () => NADE[id](M), [0, 0, 3.6]);

  /* ---------- samples ---------- */
  const vial = (M, g = 'vial') => M.group(g, () => { M.cap([-4.4, 0, 0], [4.4, 0, 0], 2.7, { m: 'kitGlassG' }); M.ell([-0.8, -0.3, 0.35], [2.5, 1.3, 2.5], { m: 'kitGoo' }); M.sph([2.7, 0.9, 1.95], 0.85, { m: 'kitGoo' }); M.sph([-3.4, 1.0, 2.0], 0.65, { m: 'kitGoo' });
    for (const e of [-1, 1]) { M.cyl([e * 4.0, 0, 0], [e * 6.6, 0, 0], 3.25, 0.5, { m: 'kitGrey' }); M.cyl([e * 6.4, 0, 0], [e * 7.5, 0, 0], 2.1, 0.35, { m: 'gun' }); M.tor([e * 5.2, 0, 0], 3.25, 0.16, { m: 'black', rot: [0, 90, 0], sub: 1 }); }
    M.cap([-4.2, 2.1, 2.2], [4.2, 2.1, 2.2], 0.36, { m: 'steel' }); M.cap([-4.2, -2.1, 2.2], [4.2, -2.1, 2.2], 0.36, { m: 'steel' }); });
  const crystal = (M, p, r, h, rot, m = 'kitCrystal') => M.box(p, [r, r, h], 0.06, { m, rot, clip: [0, 1, 2, 3].map(k => [Math.cos(k * TAU / 4 + 0.5) * 0.8, Math.sin(k * TAU / 4 + 0.5) * 0.8, 0.6, h * 0.55]) });
  function sampleC(M) { M.frame([0, 0, 0], [0, -13, 28], () => vial(M), [0, 0, 4.4]); M.group('clip', () => { M.box([-4.6, -2.4, 0.8], [2.6, 3.0, 0.8], 0.3, { m: 'gun', rot: [0, 0, 28] }); M.box([4.8, 2.6, 1.8], [1.3, 3.0, 1.8], 0.4, { m: 'gun', rot: [0, 0, 28] }); }); }
  function sampleR(M) {
    M.group('tray', () => { M.cyl([0, 0, 0], [0, 0, 3.4], 6.8, 0.6, { m: 'gun', clip: [0, 1, 2, 3, 4, 5].map(k => [Math.cos(k * TAU / 6 + 0.3), Math.sin(k * TAU / 6 + 0.3), 0, 6.2]) }); M.cyl([0, 0, 2.2], [0, 0, 5], 5.0, 0.2, { m: 'black', sub: 1 }); M.cyl([0, 0, 1.6], [0, 0, 2.6], 4.9, 0.1, { m: 'kitCrystalHot' }); });
    for (let k = 0; k < 6; k++) M.group('claw', () => { const a = (k + 0.5) * TAU / 6 + 0.3, c = Math.cos(a), s = Math.sin(a); if (k % 2) M.chain([[c * 6.6, s * 6.6, 1.6], [c * 7.0, s * 7.0, 5.0], [c * 4.6, s * 4.6, 7.4]], [0.75, 0.65, 0.4], { m: 'steel' }); else bolt(M, [c * 6.0, s * 6.0, 3.4], [0, 0, 1], 0.5); });
    M.group('xt', () => { crystal(M, [0, 0, 6.6], 2.0, 6.4, [4, 6, 20], 'kitCrystalHot'); crystal(M, [-2.7, 1.6, 4.8], 1.35, 4.3, [-14, -24, 50]); crystal(M, [2.8, 1.4, 5.0], 1.45, 4.6, [-16, 22, 10]); crystal(M, [1.0, -2.8, 5.2], 1.3, 4.8, [22, 8, 70]); crystal(M, [-1.6, -2.3, 4.0], 1.1, 3.6, [24, -20, 0]); crystal(M, [0.4, 3.2, 3.8], 1.05, 3.0, [-28, 2, 35], 'kitCrystalHot'); });
  }
  function sampleDrop(M) { // a torn satchel with the vials spilling out
    M.group('bag', () => { M.box([0, -1.5, 5.0], [8.2, 5.2, 5.0], 2.3, { m: 'canvas', disp: '0.4*sin(P.x*0.75+P.z*0.6)*sin(P.y*0.7+1.0)' }); M.box([0.2, 0.6, 9.0], [8.6, 5.4, 1.1], 0.9, { m: 'canvasD', rot: [-14, 0, 2], disp: '0.25*sin(P.x*0.8+P.y*0.5)' }); M.box([0.2, 4.4, 6.6], [8.0, 0.6, 2.4], 0.5, { m: 'canvasD' });
      for (const x of [-4.4, 4.4]) { M.box([x, 0.6, 9.2], [0.85, 5.6, 1.15], 0.7, { m: 'strap', rot: [-14, 0, 0] }); M.box([x, 5.0, 5.6], [0.8, 0.45, 2.6], 0.2, { m: 'strap' }); M.box([x, 5.5, 5.4], [1.1, 0.25, 0.9], 0.12, { m: 'brass' }); } M.box([0, 5.0, 6.6], [2.0, 0.35, 1.3], 0.15, { m: 'hazard' });
      hose(M, [[-8, -3, 6], [-11.4, -1, 3.2], [-10.6, 3.6, 0.9], [-7, 6.6, 0.8]], 0.7, { m: 'strap' }); });
    for (const [x, y, a, i] of [[9.6, 5.6, 35, 0], [-4.6, 8.8, -14, 1], [10.0, -3.6, 100, 2]]) M.frame([0, 0, 0], [0, 0, a], () => M.group('v' + i, () => { M.cap([-2.4, 0, 0], [2.4, 0, 0], 1.75, { m: 'kitGlassG' }); M.ell([0, 0, 0.35], [1.8, 0.9, 1.55], { m: 'kitGoo' }); for (const e of [-1, 1]) M.cyl([e * 2.5, 0, 0], [e * 4.4, 0, 0], 2.05, 0.35, { m: 'kitGrey' }); }), [x, y, 2.05]);
  }

  /* ---------- mine, armed ---------- */
  function mine(M) {
    M.group('base', () => { M.cyl([0, 0, 0], [0, 0, 2.6], 7.2, 0.7, { m: 'oliveD' }); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + 0.39; M.box([Math.cos(a) * 7.0, Math.sin(a) * 7.0, 1.3], [0.9, 1.5, 1.4], 0.35, { m: 'gun', rot: [0, 0, a * 57.2958] }); } });
    M.group('ring', () => { M.cyl([0, 0, 2.2], [0, 0, 3.3], 5.9, 0.3, { m: 'black' }); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; M.cyl([0, 0, 2.3], [0, 0, 3.42], 5.95, 0.3, { m: 'hazard', clip: wedge(a, a + 0.52) }); } });
    M.group('cap', () => { M.cyl([0, 0, 2.6], [0, 0, 4.6], 3.9, 0.5, { m: 'kitGrey' }); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.5, c = Math.cos(a), s = Math.sin(a); M.chain([[c * 1.6, s * 1.6, 5.0], [c * 3.6, s * 3.6, 4.7], [c * 4.6, s * 4.6, 3.6]], [0.5, 0.5, 0.42], { m: 'gun' }); M.cone([c * 2.7, s * 2.7, 4.6], [c * 3.2, s * 3.2, 7.4], 0.3, 0.15, { m: 'steel' }); }
      M.cyl([0, 0, 4.4], [0, 0, 5.4], 1.9, 0.3, { m: 'gun' }); M.sph([0, 0, 5.4], 1.25, { m: 'redL' }); });
  }

  /* ---------- boxes ---------- */
  /* a stencilled line of made-up lettering on a top face: blocks and bars that read as print at this scale */
  const stencil = (M, x, y, z, ws, hh, m = 'kitWhite') => { for (const w of ws) { if (w > 0) M.box([x + w / 2, y, z], [w / 2, hh, 0.1], 0.03, { m }); x += Math.abs(w) + 0.32; } };
  /* a hard equipment case: half sizes, height, paint; rim seam, ribs, corner caps */
  function hardBox(M, hx, hy, h, m, o = {}) {
    M.group('hb', () => { M.box([0, 0, h / 2], [hx, hy, h / 2], 0.6, { m, disp: '0.22*(vnoise(P*0.42)-0.5)' }); if (o.seam) for (const y of [-1, 1]) M.box([0, y * hy, o.seam], [hx + 1, 0.3, 0.2], 0.05, { m: 'black', sub: 1 }); if (o.seam) for (const x of [-1, 1]) M.box([x * hx, 0, o.seam], [0.3, hy + 1, 0.2], 0.05, { m: 'black', sub: 1 });
      for (const x of o.ribs || []) for (const s of [-1, 1]) M.box([x, s * hy, (o.seam || h) / 2 - 0.3], [0.75, 0.55, (o.seam || h) / 2 - 1.1], 0.25, { m }); });
    M.group('hc', () => { const c = o.cap || 1.3; for (const x of [-1, 1]) for (const z of o.open ? [0] : [0, 1]) { M.box([x * (hx - c + 0.3), hy - c + 0.3, z ? h - c + 0.25 : c - 0.05], [c, c, c], 0.28, { m: 'kitCap', sym: 1 }); bolt(M, [x * (hx - c + 0.2), hy + 0.32, z ? h - c + 0.1 : c], [0, 1, 0], 0.32, { sym: 1 }); } });
  }
  /* front latch on the +y face (towards the camera at yaw 0) */
  const latch = (M, x, y, z, s = 1) => { M.box([x, y + 0.2, z], [1.0 * s, 0.4, 1.5 * s], 0.2, { m: 'steel' }); M.box([x, y + 0.55, z - 0.5 * s], [0.7 * s, 0.35, 0.7 * s], 0.2, { m: 'gun' }); };
  const cross = (M, p, r, w, axis, m, t = 0.22) => { const a = axis === 'z' ? [[r, w, t], [w, r, t]] : [[r, t, w], [w, t, r]]; for (const h of a) M.box(p, h, 0.12, { m }); };
  function weaponCase(M, open, paint) {
    const hx = 17, hy = 6.4, h = open ? 6.0 : 9.6, D = paint === 'kitNavy' ? 'kitNavyD' : 'kitOliveD';
    if (!open) { hardBox(M, hx, hy, h, paint, { seam: 5.8, ribs: [-12, -4.4, 4.4, 12], cap: 1.3 });
      M.group('lid', () => { M.box([0, 0, 9.7], [13.6, 4.4, 0.45], 0.3, { m: D }); M.box([-9.6, 0, 10.2], [2.2, 3.4, 0.18], 0.1, { m: 'kitHaz' }); for (const y of [-1.2, 1.2]) M.box([-9.6, y, 10.32], [2.5, 0.4, 0.16], 0.05, { m: 'black', rot: [0, 0, 35] });
        M.box([9.2, 0, 10.2], [3.0, 0.75, 0.3], 0.2, { m: 'cyan' }); M.box([9.2, 0, 10.05], [3.6, 1.3, 0.3], 0.15, { m: 'black' }); // gun pictogram
        M.box([-0.6, 0.0, 10.25], [4.6, 0.5, 0.14], 0.08, { m: 'kitWhite' }); M.box([-3.6, 0.8, 10.25], [1.3, 0.75, 0.14], 0.08, { m: 'kitWhite' }); M.box([-0.6, 1.2, 10.25], [0.5, 1.0, 0.14], 0.08, { m: 'kitWhite', rot: [0, 0, 12] }); }); }
    else { M.group('tub', () => { M.box([0, 0, h / 2], [hx, hy, h / 2], 0.9, { m: paint }); M.box([0, 0, h], [hx - 1.1, hy - 1.1, 4.0], 0.5, { m: 'kitFoam', sub: 1 }); M.box([0, 0, 2.2], [hx - 1, hy - 1, 1.5], 0.2, { m: 'kitFoam' }); M.box([0, 0, 4], [12, 2.6, 1.0], 0.6, { m: 'kitFoam', sub: 1 }); });
      M.group('ribs', () => { for (const x of [-12, -4.4, 4.4, 12]) M.box([x, hy, 2.8], [0.75, 0.55, 2.2], 0.25, { m: paint }); for (const x of [-1, 1]) for (const y of [-1, 1]) M.box([x * (hx - 1.0), y * (hy - 1.0), 1.25], [1.3, 1.3, 1.3], 0.28, { m: 'kitCap' }); });
      M.group('inside', () => { M.box([-3, 0.2, 4.2], [4.4, 1.1, 0.9], 0.35, { m: 'gun' }); M.cyl([1, 0.2, 4.4], [10.6, 0.2, 4.4], 0.62, 0.15, { m: 'steel' }); M.box([3.6, 0.2, 4.2], [2.8, 0.95, 0.85], 0.35, { m: 'furn' }); M.box([-9.2, 0.4, 4.0], [2.2, 1.25, 0.8], 0.4, { m: 'furn' }); M.box([-1.4, 2.3, 4.1], [0.9, 1.7, 0.7], 0.25, { m: 'poly', rot: [0, 0, 12] }); for (const x of [6.4, 9.2]) M.box([x, 3.4, 4.1], [1.1, 1.0, 0.8], 0.25, { m: 'brass' }); });
      M.frame([0, -hy, h], [104, 0, 0], () => M.group('olid', () => { const y = -hy + hy * 1.0; M.box([0, y, h + 1.9], [hx, hy, 1.9], 0.9, { m: paint }); M.box([0, y, h - 0.4], [hx - 1.1, hy - 1.1, 2.7], 0.5, { m: 'kitFoam', sub: 1 }); for (const x of [-9, -3, 3, 9]) M.box([x, y, h + 2.3], [1.5, hy - 1.6, 0.5], 0.3, { m: 'kitFoam' }); M.box([0, y, h + 1.75], [2.6, 1.4, 0.18], 0.1, { m: 'cyan' }); for (const x of [-1, 1]) M.box([x * (hx - 1.0), y + hy - 1.0, h + 2.75], [1.3, 1.3, 1.3], 0.28, { m: 'kitCap' }); })); }
    M.group('front', () => { if (!open) for (const x of [-8.2, 8.2]) latch(M, x, hy, 6.0, 1.15); handle(M, [-3, hy, open ? 3.6 : 3.4], [3, hy, open ? 3.6 : 3.4], [0, 1.7, 0.2], 0.5); for (const s of [-1, 1]) handle(M, [s * hx, -2, 3.6], [s * hx, 2, 3.6], [s * 1.4, 0, 0.3], 0.42); });
  }
  /* small supply boxes: 0 ammo (olive steel can), 1 stims (white medical case), 2 grenades (open rack) */
  function supply(M, k) {
    if (k === 0) { M.group('can', () => { M.box([0, 0, 5.6], [8.4, 5.0, 5.6], 0.7, { m: 'kitOlive', disp: '0.22*(vnoise(P*0.42)-0.5)' }); M.box([0, 0, 11.0], [8.8, 5.4, 1.1], 0.5, { m: 'kitOliveD' }); for (const y of [-1, 1]) M.box([0, y * 5.0, 5.0], [6.4, 0.4, 3.3], 0.2, { m: 'kitOlive' }); M.box([0, 5.45, 5.0], [5.8, 0.25, 2.7], 0.1, { m: 'kitOliveD' }); });
      M.group('mark', () => { M.box([0, 5.6, 7.1], [5.6, 0.2, 0.42], 0.08, { m: 'kitHaz' }); for (const x of [-3, 0, 3]) { M.cap([x, 5.55, 3.1], [x, 5.55, 4.5], 0.75, { m: 'brass' }); M.cone([x, 5.55, 5.0], [x, 5.55, 6.0], 0.6, 0.25, { m: 'copper' }); } handle(M, [-4, 0, 12], [4, 0, 12], [0, 0, 1.8], 0.55); for (const s of [-1, 1]) { M.box([s * 8.9, 0, 8.6], [0.4, 1.6, 2.6], 0.2, { m: 'steel' }); M.box([s * 9.2, 0, 7.0], [0.4, 1.0, 0.7], 0.2, { m: 'gun' }); } });
      M.group('loose', () => { for (const [x, y, a] of [[10.6, 6.6, 20], [12.2, 4.4, 64], [-9.6, 8.2, -30]]) { const c = Math.cos(a / 57.3), s = Math.sin(a / 57.3); M.cap([x - c * 1.2, y - s * 1.2, 0.65], [x + c * 0.8, y + s * 0.8, 0.65], 0.62, { m: 'brass' }); M.cone([x + c * 1.2, y + s * 1.2, 0.62], [x + c * 2.4, y + s * 2.4, 0.5], 0.5, 0.18, { m: 'copper' }); } }); }
    if (k === 1) { hardBox(M, 8.6, 5.6, 9.4, 'kitWhite', { seam: 6.2, cap: 1.1, capM: 'kitGrey' });
      M.group('med', () => { cross(M, [0, 5.75, 3.4], 2.2, 0.75, 'y', 'kitCross'); M.box([0, 0, 9.5], [6.2, 3.8, 0.35], 0.2, { m: 'kitGrey' }); cross(M, [0, 0, 9.95], 2.9, 0.95, 'z', 'kitCross'); for (const x of [-5, 5]) latch(M, x, 5.6, 6.2, 0.8); handle(M, [-2.6, 5.6, 7.6], [2.6, 5.6, 7.6], [0, 1.2, 0.5], 0.4); });
      M.group('stim', () => { M.frame([0, 0, 0], [0, 0, -24], () => { M.cyl([-3.4, 0, 0], [1.6, 0, 0], 1.15, 0.2, { m: 'kitGlassG' }); M.cyl([1.5, 0, 0], [2.6, 0, 0], 1.35, 0.2, { m: 'steel' }); M.cyl([-4.4, 0, 0], [-3.3, 0, 0], 1.4, 0.3, { m: 'kitWhite' }); M.cone([2.6, 0, 0], [5.0, 0, 0], 0.25, 0.1, { m: 'steel' }); }, [8.6, 9.0, 1.4]); }); }
    if (k === 2) { M.group('tray', () => { M.box([0, 0, 3.6], [9.0, 5.8, 3.6], 0.7, { m: 'kitOlive' }); M.box([0, 0, 7.2], [7.9, 4.7, 2.6], 0.4, { m: 'kitFoam', sub: 1 }); M.box([0, 0, 4.0], [8.0, 4.8, 0.9], 0.1, { m: 'kitFoam' }); M.box([0, 5.9, 3.6], [8.2, 0.22, 0.75], 0.08, { m: 'kitHaz' }); for (const x of [-6, -2, 2, 6]) M.box([x, 6.0, 3.6], [0.6, 0.2, 0.95], 0.05, { m: 'black', rot: [0, 35, 0] });
        for (const s of [-1, 1]) for (const y of [-1, 1]) M.box([s * 8.1, y * 4.9, 3.6], [1.2, 1.2, 3.9], 0.4, { m: 'kitGrey' }); });
      for (const x of [-5, 0, 5]) M.group('g' + x, () => { for (const y of [-2.2, 2.4]) { M.ell([x, y, 6.2], [2.05, 2.05, 2.5], { m: 'kitFrag', disp: '0.16*step(0.0,sin(P.z*2.6))' }); M.cyl([x, y, 8.4], [x, y, 9.6], 0.9, 0.2, { m: 'steel' }); M.chain([[x, y, 9.8], [x + 1.4, y + 0.4, 9.4], [x + 2.1, y + 0.6, 7.2]], [0.32, 0.32, 0.28], { m: 'steel' }); } });
      M.group('end', () => { for (const s of [-1, 1]) handle(M, [s * 9, -2, 5], [s * 9, 2, 5], [s * 1.3, 0, 0.4], 0.42); }); }
  }
  /* the resupply crate that lands in a pod: lit crosses while it has stock */
  function resupply(M, used) { const h = 15.5, hx = 13.5, hy = 10.5, c = used ? 'kitCrossOff' : 'kitCross';
    M.group('rs', () => { M.box([0, 0, h / 2], [hx, hy, h / 2], 0.6, { m: used ? 'kitOliveD' : 'kitOlive', disp: '0.22*(vnoise(P*0.42)-0.5)' }); if (used) { M.box([0, 0, h], [hx - 1.8, hy - 1.8, 9], 0.5, { m: 'kitFoam', sub: 1 }); M.box([0, 0, 5.2], [hx - 1.6, hy - 1.6, 1.0], 0.2, { m: 'kitFoam' }); for (const x of [-4, 4]) M.box([x, 0, 9.5], [0.4, hy - 1.6, 3.6], 0.1, { m: 'gun' }); }
      for (const y of [-1, 1]) M.box([0, y * hy, 10.8], [hx + 1, 0.35, 0.25], 0.05, { m: 'black', sub: 1 }); for (const x of [-1, 1]) M.box([x * hx, 0, 10.8], [0.35, hy + 1, 0.25], 0.05, { m: 'black', sub: 1 }); });
    for (const s of [-1, 1]) M.group('post' + s, () => { for (const y of [-1, 1]) { M.box([s * (hx - 1.1), y * (hy - 1.1), h / 2 + 0.1], [1.45, 1.45, h / 2 + 0.2], 0.3, { m: 'kitCap', clip: [[s * 0.7071, y * 0.7071, 0, 1.72]] }); for (const z of [2.2, 13.6]) bolt(M, [s * (hx - 1.1), y * (hy + 0.3), z], [0, y, 0], 0.5); } handle(M, [s * hx, -3.4, 7.5], [s * hx, 3.4, 7.5], [s * 1.9, 0, 0.4], 0.6); });
    M.group('face', () => { M.box([0, hy + 0.15, 5.6], [4.8, 0.35, 4.2], 0.25, { m: 'kitGrey' }); cross(M, [0, hy + 0.5, 5.6], 3.4, 1.15, 'y', c); for (const x of [-8, 8]) { latch(M, x, hy, 11.0, 1.3); M.box([x, hy + 0.15, 4.6], [1.9, 0.25, 2.8], 0.15, { m: 'kitOliveD' }); for (const z of [3.2, 4.6, 6.0]) M.box([x, hy + 0.4, z], [1.5, 0.2, 0.32], 0.1, { m: 'black' }); }
      if (!used) { stencil(M, -6.6, 8.6, h + 0.02, [0.9, 0.35, 0.9, 0.7, 0.35, 0.9, 0.35, 0.8, 0.9], 0.5); stencil(M, -6.6, -8.7, h + 0.02, [0.4, 0.8, 0.4], 0.4); M.box([0, 0, h + 0.2], [7.6, 7.2, 0.5], 0.3, { m: 'kitGrey' }); cross(M, [0, 0, h + 0.8], 5.8, 1.9, 'z', c, 0.3); for (const s of [-1, 1]) M.box([s * 9.4, 0, h], [0.75, hy - 2.2, 0.35], 0.2, { m: 'kitHaz' }); } });
    if (used) M.group('left', () => { M.box([-8.2, 1.4, 6.9], [1.3, 2.6, 0.8], 0.3, { m: 'poly', rot: [0, 0, 24] }); M.box([8, -3, 6.8], [2.4, 0.8, 0.6], 0.3, { m: 'strap', rot: [0, 0, 40] });
      M.frame([0, -hy, h], [104, 0, 0], () => M.group('rlid', () => { M.box([0, 0, h + 0.9], [hx, hy, 0.9], 0.5, { m: 'kitOliveD' }); M.box([0, 0, h + 0.1], [hx - 2, hy - 2, 0.35], 0.2, { m: 'kitGrey' }); for (const x of [-7, 0, 7]) M.box([x, 0, h - 0.3], [0.7, hy - 2.4, 0.4], 0.15, { m: 'gun' }); })); }); }
  /* supply cache crate: a planked field chest with straps and lamp; open = looted, lid thrown back */
  const CRATE_LAMP = [9.0, 9.4, 11.2];
  function crate(M, open) { const hx = 14, hy = 9, h = open ? 11 : 11;
    M.group('ch', () => { M.box([0, 0, h / 2], [hx, hy, h / 2], 0.5, { m: 'kitOlive', disp: '0.22*(vnoise(P*0.42)-0.5)' }); if (open) { M.box([0, 0, h], [hx - 1.5, hy - 1.5, 8.4], 0.4, { m: 'kitFoam', sub: 1 }); M.box([0, 0, 2.4], [hx - 1.4, hy - 1.4, 0.8], 0.1, { m: 'kitFoam' }); }
      for (const z of [3.7, 7.2]) for (const y of [-1, 1]) M.box([0, y * hy, z], [hx + 1, 0.28, 0.16], 0.04, { m: 'black', sub: 1 }); });
    M.group('fr', () => { for (const x of [-1, 1]) for (const y of [-1, 1]) { M.box([x * (hx - 1.0), y * (hy - 1.0), h / 2], [1.35, 1.35, h / 2 + 0.05], 0.28, { m: 'kitCap' }); bolt(M, [x * (hx - 1.0), y * (hy + 0.3), 2.4], [0, y, 0], 0.45); bolt(M, [x * (hx - 1.0), y * (hy + 0.3), 8.6], [0, y, 0], 0.45); } for (const x of [-6, 6]) for (const y of [-1, 1]) M.box([x, y * hy, h / 2], [1.0, 0.6, h / 2 - 0.4], 0.3, { m: 'gun' }); });
    M.group('st', () => { M.box([0, hy + 0.1, 5.4], [4.7, 0.2, 1.7], 0.08, { m: 'kitHaz' }); for (const x of [-3.4, -0.9, 1.6]) M.box([x + 0.5, hy + 0.26, 5.4], [0.55, 0.16, 2.1], 0.04, { m: 'black', rot: [0, 32, 0], clip: [] }); for (const s of [-1, 1]) handle(M, [s * hx, -3.2, 6.4], [s * hx, 3.2, 6.4], [s * 1.7, 0, 0.3], 0.55); M.box([9.0, hy + 0.2, 8.6], [1.9, 0.5, 1.3], 0.2, { m: 'black' }); });
    const lid = () => M.group('lid', () => { M.box([0, 0, h + 1.7], [hx + 0.3, hy + 0.3, 1.8], 0.6, { m: 'kitOlive', disp: '0.22*(vnoise(P*0.42)-0.5)' }); if (open) M.box([0, 0, h], [hx - 1.4, hy - 1.4, 2.4], 0.3, { m: 'kitFoam', sub: 1 });
      for (const x of [-6, 6]) M.box([x, 0, h + 1.8], [1.0, hy + 0.7, 2.1], 0.6, { m: 'gun' }); M.box([0, 0, h + 3.45], [4.3, hy - 1.4, 0.25], 0.12, { m: 'kitHaz' });
      stencil(M, -12.4, -4.6, h + 3.5, [0.9, 0.35, 0.9, -0.3, 0.9], 0.75); stencil(M, -12.4, 4.4, h + 3.5, [0.5, 0.3, 0.8, 0.3, 0.5], 0.4); stencil(M, 8.2, 4.8, h + 3.5, [0.35, 0.18, 0.5, 0.18, 0.35, 0.18, 0.18], 0.9);
      M.box([10.4, -4.2, h + 3.4], [1.9, 1.5, 0.28], 0.2, { m: 'gun' }); for (const x of [9.2, 11.6]) bolt(M, [x, -4.2, h + 3.7], [0, 0, 1], 0.35);
      for (const k of [-1, 0, 1]) { M.box([0, k * 3.3 - 0.8, h + 3.6], [2.0, 0.55, 0.2], 0.05, { m: 'black', rot: [0, 0, 32], clip: [[-1, 0, 0, 0.0]] }); M.box([0, k * 3.3 - 0.8, h + 3.6], [2.0, 0.55, 0.2], 0.05, { m: 'black', rot: [0, 0, -32], clip: [[1, 0, 0, 0.0]] }); }
      for (const x of [-1, 1]) for (const y of [-1, 1]) M.box([x * (hx - 1.2), y * (hy - 1.2), h + 1.9], [1.75, 1.75, 1.75], 0.3, { m: 'kitCap' }); });
    if (!open) { lid(); M.group('la', () => { for (const x of [-3, 3]) latch(M, x, hy + 0.3, h - 0.2, 1.1); }); }
    else { M.frame([0, -hy, h], [106, 0, 0], lid); M.group('junk', () => { M.box([-6.5, 1.0, 4.4], [1.4, 2.8, 1.1], 0.3, { m: 'poly', rot: [0, 0, 28] }); M.box([3.5, -1.5, 3.9], [3.4, 2.2, 0.8], 0.4, { m: 'canvas', rot: [0, 0, -14], disp: '0.3*sin(P.x*1.6+P.y)' }); M.cyl([7.4, 3.2, 4.0], [10.6, 1.8, 4.0], 0.9, 0.2, { m: 'kitSmoke' }); for (const [x, y] of [[-1, 4.2], [0.8, 4.8], [-2.6, 4.9]]) M.cap([x, y, 3.8], [x + 1.4, y - 0.4, 3.8], 0.5, { m: 'brass' }); }); } }
  /* the black box flight recorder, about 20 x 14 x 12 */
  function recorder(M) {
    M.group('rb', () => { M.box([0, 0, 5.4], [10, 6.8, 5.4], 1.1, { m: 'black' }); for (const x of [-5.2, 5.2]) M.box([x, 0, 5.4], [1.2, 7.15, 5.75], 0.6, { m: 'armourD' }); M.box([0, 0, 5.4], [2.1, 7.0, 5.6], 0.5, { m: 'kitHaz' }); });
    M.group('caps', () => { for (const x of [-1, 1]) for (const z of [1.6, 9.3]) M.box([x * 8.8, 5.6, z], [1.45, 1.45, 1.6], 0.3, { m: 'kitCap', sym: 1 }); handle(M, [-3.6, 0, 11], [3.6, 0, 11], [0, 0, 1.9], 0.6); });
    M.group('panel', () => { M.box([7.6, 7.0, 5.6], [0.001, 0.001, 0.001], 0, { m: 'black' }); M.cyl([-7.9, 6.6, 5.5], [-7.9, 7.6, 5.5], 1.1, 0.2, { m: 'gun' }); M.sph([-7.9, 7.5, 5.5], 0.72, { m: 'redL' }); M.box([0, 7.15, 5.4], [1.3, 0.25, 2.4], 0.1, { m: 'black' }); for (const z of [4.0, 5.4, 6.8]) M.box([0, 7.4, z], [0.85, 0.15, 0.35], 0.06, { m: 'amber' }); M.cyl([7.9, 6.6, 5.5], [7.9, 7.5, 5.5], 1.2, 0.2, { m: 'steel' }); M.cyl([7.9, 7.2, 5.5], [7.9, 7.9, 5.5], 0.6, 0, { m: 'black', sub: 1 }); });
  }

  window.P25KIT = { pack, cape, pavise, dog, nozzles, DOG_Z, capeFrames: CAPE.length };

  /* ---------- specs ---------- */
  function mannequin(M) { // demo=1 only: a rough soldier to judge packs and cape on
    M.L('body'); M.ell([-0.5, 0, 37], [6.4, 8.6, 9.6], { m: 'armour' }); M.sph([1.2, 0, 50.5], 6, { m: 'helmet' }); M.ell([5.6, 0, 50.5], [2, 4, 1.4], { m: 'visorHot' }); M.sph([-0.5, 10.6, 42], 4, { m: 'armour2', sym: 1 }); M.cap([0, 11, 40], [9, 7, 33], 2.3, { m: 'suit', sym: 1 });
    M.cone([0, 4.6, 26], [2, 4.8, 14], 4, 3, { m: 'trouser', sym: 1 }); M.cone([2, 4.8, 14], [0, 5, 2.5], 3, 2.4, { m: 'boot', sym: 1 }); M.box([2, 5, 1.6], [4.6, 2.3, 1.6], 0.8, { m: 'boot', sym: 1 }); M.cap([4, 5, 33.5], [36, 5, 33.5], 1.2, { m: 'gun' });
  }
  function worn(name, layer, build, o, extra) { const sol = typeof P25SOL !== 'undefined' && P25SOL && P25SOL.body && !o.demo, n = +(o.n || 32);
    const make = () => { const M = new P25Model(name); if (sol) { M.L('body'); P25SOL.body(M, o.pose || 'rifle', o.wt || 'm'); } else if (o.demo) { mannequin(M); if (o.withpack && layer === 'cape') { M.L('body'); pack(M, o.withpack); } } M.L(layer); build(M); return M; }; let mm;
    return Object.assign({ name, cells: n, model: () => mm || (mm = make()), yaw: yaw25(n), vis: o.demo ? [layer, 'body'] : [layer], occ: o.demo ? [] : ['body'], ctx: [], ppu: 6 }, extra); }
  const still = (name, builds, ppu, yaw, meta, extra) => ({ name, cells: builds.length, model: i => { const M = new P25Model(name + i); builds[i](M); return M; }, key: i => 'k' + i, yaw: () => yaw, ppu, meta, ...extra });
  P25SETS.kit = o => { const n = +(o.n || 0), specs = [], one = b => { let m; return () => m || (m = (() => { const M = new P25Model('k'); b(M); return M; })()); };
    for (const id of Object.keys(PACK)) specs.push(worn('kit-pack-' + id, 'pack', M => pack(M, id), o, { lead: 1, meta: id === 'jump' ? { nozzles } : undefined }));
    specs.push(worn('kit-pavise', 'pack', pavise, o, { lead: 1 }));
    for (let f = 0; f < CAPE.length; f++) specs.push(worn('kit-cape' + f, 'cape', M => cape(M, f), o, { lead: 1 }));
    specs.push({ name: 'kit-dog', cells: n || 32, model: one(dog), yaw: yaw25(n || 32), ppu: 6, pad: 16, meta: { z: DOG_Z, muzzle: DOG_MUZZLE } });
    specs.push(still('kit-beacon', [beacon], 8, 0, { lamp: [0, 0, 16] }));
    { const Y = Math.min(n || 8, 8), mods = NADES.map(id => one(M => nade(M, id))); specs.push({ name: 'kit-nades', cells: NADES.length * Y, model: i => mods[(i / Y) | 0](), key: i => NADES[(i / Y) | 0], yaw: i => (i % Y) / Y * TAU, ppu: 8, meta: { order: NADES, yaws: Y } }); }
    specs.push(still('kit-samples', [sampleC, sampleR, sampleDrop], 8, 0, { order: ['common', 'rare', 'drop'] }));
    specs.push(still('kit-mine', [mine], 8, 0, { lamp: [0, 0, 6] }));
    specs.push(still('kit-supply', [0, 1, 2].map(k => M => supply(M, k)), 7, -0.22, { order: ['ammo', 'stim', 'grenade'] }));
    specs.push(still('kit-resupply', [M => resupply(M, false), M => resupply(M, true)], 6, 0, { order: ['full', 'used'] }));
    specs.push(still('kit-case', [[0, 'kitNavy'], [1, 'kitNavy'], [0, 'kitOlive'], [1, 'kitOlive']].map(([a, p]) => M => weaponCase(M, a, p)), 7, -0.25, { order: ['closed navy', 'open navy', 'closed olive', 'open olive'] }));
    for (const k of [0, 1]) specs.push({ name: 'kit-crate' + k, cells: n || 16, model: one(M => crate(M, k)), yaw: yaw25(n || 16), ppu: 6, meta: { lamp: CRATE_LAMP } });
    specs.push(still('kit-blackbox', [recorder], 8, -0.2, { lamp: [-7.9, 7.5, 5.5] }));
    { const ids = ['jump', 'supplypack', 'shieldpack', 'dog', 'pavise']; specs.push(still('kit-packdrop', ids.map(id => M => M.frame([0, 0, 0], [0, 0, 0], () => PACK[id](M), [12, 0, id === 'jump' ? -22.6 : -25.6])), 6, -Math.PI / 2 + 0.35, { order: ids })); }
    if (o.count) { for (const s of specs) { const L = s.model(0).layers; console.log(s.name, Object.entries(L).filter(e => e[1].length).map(e => e[0] + ':' + e[1].length).join(' ')); } return {}; }
    const list = specs.filter(s => o.only || !s.lead); return p25bakeAll(list, o); };
})();
