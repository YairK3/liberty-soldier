/* p25 set `mech`: the Oathkeeper walker (torso, walk cycle, pilot) and the Dustjack rover (body with steering, roof gun, driver).
   World units, +x forward, +y right, z up. Shapes are modelled in place at their true height; see the meta of each spec. */
'use strict';
(() => {
  const D = Math.PI / 180;
  /* Local fixes to the shared baker (big models show its limits; every other set is untouched):
     - a clip plane below the origin prints "--1.0", which GLSL reads as a decrement;
     - shadow rays gave up after 64 short steps, cutting the shadows of anything above ~z 70: long steps while outside every bound; and the penumbra ended at a layer's bounding sphere (gPad);
     - the legs' `cover` layer (a stand-in for the torso) shades them but throws no ground shadow;
     - the shadow rectangle was too narrow for tall models;
     - spec.qn sets the quality of the normal layer (these are large atlases);
     - the ground shadow is ray-marched in its own quarter-resolution pass (it ends up at a quarter density anyway): 3-4x faster. */
  { const gen = window.p25shader, ren = window.p25render, must = (s, a, b) => { if (!s.includes(a)) throw new Error('mech: p25.js changed, revisit the local fix for: ' + a); return s.replace(a, () => b); };
    window.p25shader = (...a) => { let s = gen(...a).replace(/--(?=\d)/g, '- -'); s = must(s, 'i < 64', 'i < 110'); s = must(s, 't += clamp(h*0.9, 0.06, 2.0);', 't += h < gFar ? clamp(h*0.9, 0.06, 2.0) : max(h*0.95, 0.06);');
      s = must(s, '{ float tg = -O.z/D.z;', 'if (uMisc.y > 0.0) { float tg = -O.z/D.z;'); s = must(s, 'float gFar = 1e9;', 'float gFar = 1e9, gPad = 2.0;').replace(/if \(bb > 2\.0\)/g, 'if (bb > gPad)').replace('float map_cover(vec3 P){', 'float map_cover(vec3 P){ if (gPad > 10.0) return 1e9;');
      s = must(s, 'vec2 s = (gl_FragCoord', 'if (uDust < 0.0) gPad = 18.0; vec2 s = (gl_FragCoord'); return must(s, '// march the visible layers', 'if (uDust < 0.0) return; // march the visible layers'); };
    window.p25render = (pr, w, h, o) => { const m = o.misc || {}, c = ren(pr, w, h, { ...o, misc: { ...m, shadow: 0 } }), q = 4, sw = Math.ceil(w / q), sh = Math.ceil(h / q), k = [sw * q / w, sh * q / h];
      const s = ren(pr, sw, sh, { ...o, dust: -1, misc: { ...m, shadow: 1 }, span: [o.span[0] * k[0], o.span[1] * k[1]], off: [o.off[0] + o.span[0] * (k[0] - 1) / 2, o.off[1] + o.span[1] * (k[1] - 1) / 2] }).s;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c.s[(y * w + x) * 4 + 3] = s[((y / q | 0) * sw + (x / q | 0)) * 4 + 3]; return c; };
    window.p25atlas = (0, eval)('(' + must(must(window.p25atlas.toString(), "k === 'n' ? 0.92", "k === 'n' ? (spec.qn || 0.92)"), 'cxw + R + Math.abs(sun[0]) * sl + pad', 'cxw + R + Math.abs(sun[0]) / Math.hypot(sun[0], sun[1]) * sl + pad + 16') + ')'); }
  mat25('mxPaint', { col: '#676c4c', rough: 0.52, metal: 0.12, det: 'paint', wear: 0.85 });   // Oathkeeper main paint
  mat25('mxPaint2', { col: '#4a5038', rough: 0.58, metal: 0.12, det: 'paint', wear: 0.9 });
  mat25('mxSand', { col: '#a48b5a', rough: 0.6, metal: 0.08, det: 'paint', wear: 0.85 });     // Dustjack main paint
  mat25('mxSand2', { col: '#7a6843', rough: 0.65, metal: 0.08, det: 'paint', wear: 0.9 });
  mat25('mxDark', { col: '#2f3236', rough: 0.5, metal: 0.5, det: 'metal', wear: 0.9 });
  mat25('mxChrome', { col: '#b9bec4', rough: 0.2, metal: 1, det: 'none', wear: 0.2 });        // piston rods
  mat25('mxLamp', { col: '#d8d2b8', rough: 0.15, det: 'none', wear: 0, emis: [1.0, 0.9, 0.62] });
  mat25('mxDead', { col: '#22282a', rough: 0.15, metal: 0.2, det: 'glass', wear: 0 });
  mat25('mxNose', { col: '#c4532a', rough: 0.45, det: 'paint', wear: 0.4 });
  mat25('mxHot', { col: '#2a1208', rough: 0.6, det: 'none', wear: 0, emis: [1.1, 0.35, 0.06] });
  mat25('mxEmber', { col: '#180a05', rough: 0.9, det: 'concrete', wear: 0, emis: [0.62, 0.13, 0.015] });
  mat25('mxCan', { col: '#7d3226', rough: 0.55, metal: 0.1, det: 'paint', wear: 0.9 });
  mat25('mxSeat', { col: '#3d3a30', rough: 0.85, det: 'leather', wear: 0.4 });

  const f = v => v.toFixed(3);
  // relief expressions (added to the distance: positive carves, negative raises)
  const seam = (ax, at, dep = 0.3, w = 0.3) => `${f(dep)}*smoothstep(${f(w)},${f(w * 0.3)},abs(P.${ax}-(${f(at)})))`;
  const louv = (ax, per, dep = 0.7) => `${f(dep)}*smoothstep(-0.2,0.5,sin(P.${ax}*${f(Math.PI * 2 / per)}))`;
  const riv = (ax, per, off, bx, at, r = 0.55) => `-0.28*smoothstep(${f(r)},${f(r * 0.6)},length(vec2(mod(P.${ax}-(${f(off)}),${f(per)})-${f(per / 2)},P.${bx}-(${f(at)}))))`;
  const sum = (...e) => e.join('+');

  /* build along a segment: local x runs from A to B, local z points to the front side (+x) of a hanging limb */
  function seg(M, A, B, fn) { const d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], l = Math.hypot(...d), u = d.map(v => v / l), phi = Math.acos(u[0]) / D, psi = Math.atan2(u[1], -u[2]) / D;
    M.move(A, () => M.frame([0, 0, 0], [psi, 0, 0], () => M.frame([0, 0, 0], [0, phi, 0], () => fn(l)))); }
  /* hydraulic ram: thick sleeve then a bright rod */
  function ram(M, a, b, r, t = 0.55, o = {}) { const m = a.map((v, i) => v + (b[i] - v) * t); M.cyl(a, m, r, 0.3, { m: 'mxDark', ...o }); M.cyl(a.map((v, i) => v + (b[i] - v) * (t - 0.08)), m, r * 1.25, 0.2, { m: 'gun', ...o }); M.cyl(m, b, r * 0.55, 0, { m: 'mxChrome', ...o }); }
  /* seven-segment style stencil digits: c = centre, U = reading direction, V = up, h = digit height, thickness along N */
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd' };
  function digits(M, txt, c, U, V, h, m = 'white') { const w = h * 0.52, st = h * 0.085, at = (a, b) => c.map((v, i) => v + U[i] * a + V[i] * b), n = txt.length;
    const N = [0, 1, 2].map(i => (U[i] || V[i]) ? 0 : 1);
    [...txt].forEach((ch, k) => { const ox = (k - (n - 1) / 2) * (w + h * 0.24), H = (a, b, lu, lv) => M.box(at(ox + a, b), [0, 1, 2].map(i => Math.abs(U[i]) * lu + Math.abs(V[i]) * lv + N[i] * 0.16), 0, { m });
      const L = w / 2 - st * 0.6, Q = h / 4 - st * 0.8;
      for (const s of SEG[ch]) ({ a: () => H(0, h / 2 - st, L, st), g: () => H(0, 0, L, st), d: () => H(0, -h / 2 + st, L, st), f: () => H(-w / 2, h / 4, st, Q), b: () => H(w / 2, h / 4, st, Q), e: () => H(-w / 2, -h / 4, st, Q), c: () => H(w / 2, -h / 4, st, Q) })[s](); }); }
  /* hazard plate: a yellow box with slanted black bars laid on its face. ax: the long axis; fn: the axis the face looks along */
  function hazard(M, c, h, ax, face, sgn, n, slant = 32) { M.box(c, h, 0.3, { m: 'hazard' }); const up = 3 - ax - face, L = h[ax] * 2, step = L / n;
    for (let i = 0; i < n; i++) { const p = c.slice(); p[ax] += -h[ax] + step * (i + 0.5); p[face] += sgn * h[face]; const b = [0, 0, 0]; b[ax] = step * 0.24; b[up] = h[up] * 1.5; b[face] = 0.14;
      const rot = [0, 0, 0]; rot[face] = slant; const cl = []; // cut the bars at the plate's edges (planes in the bar's own rotated frame)
      const R = p25rot(...rot), inv = v => [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]];
      const e = [0, 0, 0]; e[up] = 1; const a = inv(e); cl.push([...a, h[up] - 0.2], [...a.map(v => -v), h[up] - 0.2]);
      M.box(p, b, 0, { m: 'black', rot, clip: cl }); } }

  /* ===================== walker ===================== */
  const HIP = 55, FY = 28, HY = 14.5, STEP = 44; // hip height, foot and hip half-width, world units walked per step (WALKER.stride)
  /* pose of frame i (0-7 = the walk cycle, 8 = standing). ph = frame / 4 matches wk.step % 2: the left foot (-y) swings while ph < 1,
     the right one while ph >= 1. A planted foot moves back exactly as fast as the body moves forward. */
  function pose(i) {
    if (i === 8) return { bob: 0, feet: [{ x: -7, z: 0, p: 0 }, { x: 8, z: 0, p: 0 }] };
    const ph = i / 4, foot = left => { const q = left ? ph : (ph + 1) % 2; if (q >= 1) return { x: STEP / 2 - STEP * (q - 1), z: 0, p: 0 }; // planted: +22 .. -22
      const e = q * q * (3 - 2 * q); return { x: -STEP / 2 + STEP * e, z: 15 * Math.sin(Math.PI * Math.min(1, q * 1.02)), p: 26 * Math.cos(Math.PI * q * 0.9) * Math.sin(Math.PI * q) + (q === 0 ? 0 : 0) }; };
    return { bob: [-2.4, -1.4, 0, -1.2, -2.4, -1.4, 0, -1.2][i], feet: [foot(true), foot(false)] };
  }
  function leg(M, s, ft, hz) {
    const H = [0, s * HY, hz], A = [ft.x, s * FY, ft.z + 9], l1 = 27, l2 = 30.5; let d = A.map((v, i) => v - H[i]), l = Math.min(Math.hypot(...d), l1 + l2 - 0.4), u = d.map(v => v / Math.hypot(...d));
    const a = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)); let b = [-1 + u[0] * u[0], u[0] * u[1], u[0] * u[2]]; const bl = Math.hypot(...b); b = b.map(v => v / bl); // bends backward
    const K = H.map((v, i) => v + u[i] * a + b[i] * h), id = s < 0 ? 'L' : 'R';
    M.group('thigh' + id, () => {
      M.cyl([0, s * (HY - 7), hz], [0, s * (HY + 7.6), hz], 7.4, 1, { m: 'mxDark' }); M.cyl([0, s * (HY + 7), hz], [0, s * (HY + 9), hz], 5, 0.5, { m: 'mxPaint' }); M.cyl([0, s * (HY + 8.5), hz], [0, s * (HY + 9.7), hz], 2.2, 0.3, { m: 'steel' });
      seg(M, H, K, L => {
        M.box([L * 0.5, 0, 0], [L * 0.42, 4.6, 4.6], 1.2, { m: 'mxDark' });
        M.box([L * 0.48, 0, 3.4], [L * 0.4, 7.4, 5], 1.3, { m: 'mxPaint', clip: [[0.75, 0, 0.66, 9.8], [-0.75, 0, 0.66, 9.8], [0, 0.75, 0.66, 7.4], [0, -0.75, 0.66, 7.4]] });
        M.box([L * 0.48, 0, 8.5], [L * 0.2, 2.4, 0.35], 0.15, { m: 'hazard' });
        for (const e of [-1, 1]) M.box([L * 0.46, e * 7.6, 1.4], [L * 0.24, 0.7, 2.8], 0.3, { m: 'mxPaint2' });
        ram(M, [3, 3.4, -5.6], [L - 1, 3.4, -5.4], 1.7); ram(M, [3, -3.4, -5.6], [L - 1, -3.4, -5.4], 1.7); }); });
    M.group('shank' + id, () => {
      M.cyl([K[0], K[1] - 6.6, K[2]], [K[0], K[1] + 6.6, K[2]], 5.6, 0.9, { m: 'mxPaint2' }); M.cyl([K[0], K[1] - 7.6, K[2]], [K[0], K[1] + 7.6, K[2]], 3.2, 0.4, { m: 'steel' });
      seg(M, K, A, L => {
        M.box([-2.4, 0, -4.6], [5.4, 5.2, 1.4], 0.7, { m: 'hazard', rot: [0, 18, 0] });                    // knee guard, faces back
        M.box([L * 0.5, 0, 0], [L * 0.46, 4.4, 3.8], 1, { m: 'mxDark' });
        M.box([L * 0.5, 0, 4], [L * 0.38, 7.2, 3], 1.1, { m: 'mxPaint', clip: [[-0.8, 0, 0.6, 9.2], [0.5, 0.86, 0, 9.6], [0.5, -0.86, 0, 9.6], [0, 0.7, 0.7, 5.8], [0, -0.7, 0.7, 5.8]] }); // shin guard
        M.box([L * 0.44, 0, 7.1], [L * 0.24, 0.8, 0.5], 0.2, { m: 'mxPaint2' });
        M.box([L * 0.78, 0, 7.05], [1, 3.6, 0.2], 0.1, { m: 'hazard' });
        for (const e of [-1, 1]) ram(M, [4, e * 4.9, -4], [L - 1.5, e * 3.9, -4], 1.7, 0.5); }); });
    M.group('foot' + id, () => { // ankle and a four-clawed foot, pitched about the ankle in the swing
      M.sph(A, 4.6, { m: 'steel' }); M.cyl([A[0], A[1] - 5.8, A[2]], [A[0], A[1] + 5.8, A[2]], 3, 0.4, { m: 'mxDark' });
      M.frame(A, [0, ft.p, 0], () => { const X = A[0], Y = A[1], Z = A[2] - 9;
        M.box([X + 1, Y, Z + 5], [9.4, 9, 4], 1.5, { m: 'mxPaint2', clip: [[0.6, 0, 0.8, 6.6], [-0.7, 0, 0.7, 6.8], [0, 0.6, 0.8, 7], [0, -0.6, 0.8, 7]] });
        M.box([X + 8.6, Y, Z + 6], [0.6, 6.6, 1.2], 0.2, { m: 'hazard', rot: [0, 36, 0] }); M.box([X + 1, Y, Z + 1.4], [10.2, 9.6, 1.4], 0.6, { m: 'black' });
        for (const t of [-1, 0, 1]) M.frame([X + 5, Y, 0], [0, 0, t * 14], () => {
          M.box([X + 11.5, Y + t * 5.4, Z + 3.4], [5.4, 3, 3.1], 0.7, { m: 'mxPaint2', clip: [[0.5, 0, 0.87, 4]] }); M.box([X + 16.6, Y + t * 5.4, Z + 1.9], [3.4, 2, 1.9], 0.4, { m: 'mxDark', clip: [[0.5, 0, 0.87, 1.5], [0.7, 0.7, 0, 3], [0.7, -0.7, 0, 3]] }); });
        M.box([X - 10.5, Y, Z + 3], [4, 4.6, 3], 0.8, { m: 'mxPaint', clip: [[-0.6, 0, 0.8, 3.4]] }); M.box([X - 14, Y, Z + 1.5], [1.5, 3.4, 1.5], 0.4, { m: 'mxDark' }); }); });
    M.group('hose' + id, () => { M.chain([[-5, s * 10, hz + 2], [-9, s * 20, hz - 5], [K[0] - 3, K[1] + s * 7, K[2] + 7], [K[0] + 4, K[1] + s * 6.5, K[2] - 7]], [0.85, 0.85, 0.85, 0.85], { m: 'black' }); });
  }
  function legsModel(i) { const M = new P25Model('mxlegs' + i), p = pose(i), hz = HIP + p.bob; M.L('legs');
    leg(M, -1, p.feet[0], hz); leg(M, 1, p.feet[1], hz);
    M.group('pelvis', () => {
      M.box([-1, 0, hz], [9.5, 8, 7], 1.6, { m: 'mxDark', disp: louv('z', 3.2, 0.3) });
      M.cyl([0, 0, hz + 4], [0, 0, hz + 8.5], 12.5, 0.8, { m: 'gun', disp: '0.35*smoothstep(0.1,0.5,sin(26.0*atan(P.y,P.x)))' });
      M.box([-1, 0, hz + 5.5], [10.5, 10, 2], 0.8, { m: 'mxPaint2' });
      M.box([10.6, 0, hz - 3.5], [1.1, 6.2, 8.5], 0.6, { m: 'mxPaint', rot: [0, -12, 0], clip: [[0, 0.75, -0.66, 7.6], [0, -0.75, -0.66, 7.6]] });
      hazard(M, [12.6, 0, hz - 1.5], [0.35, 4.8, 2.1], 1, 0, 1, 4);
      M.box([-12, 0, hz - 3], [1.1, 6.2, 8], 0.6, { m: 'mxPaint', rot: [0, 12, 0] });
      M.box([0, HY + 10.5, hz + 4.5], [9.5, 1.1, 6.5], 0.6, { m: 'mxPaint', sym: 1, rot: [14, 0, 0], clip: [[0.75, 0, -0.66, 7.6], [-0.75, 0, -0.66, 7.6]], disp: seam('x', 0, 0.3) });
      M.box([0, HY + 12.1, hz + 2.6], [7, 0.4, 0.9], 0.2, { m: 'hazard', sym: 1, rot: [14, 0, 0] });
      M.box([0, HY + 3.5, hz + 10], [8.6, 7.5, 1], 0.5, { m: 'mxPaint2', sym: 1, rot: [-10, 0, 0] }); });
    M.L('cover'); M.cyl([0, 0, hz + 12], [0, 0, hz + 30], 15, 3, {}); // stands in for the torso: shades the hips, never drawn
    return M; }

  function torsoModel(wr) { const M = new P25Model('mxtorso' + (wr ? 'w' : '')); M.L('torso');
    const P1 = 'mxPaint', P2 = 'mxPaint2';
    M.group('ring', () => { M.cyl([0, 0, 60.5], [0, 0, 65], 14.5, 0.8, { m: 'mxDark', disp: '0.35*smoothstep(0.1,0.5,sin(30.0*atan(P.y,P.x)))' }); M.box([-2, 0, 65], [15, 12, 2.5], 1, { m: 'black' }); });
    M.group('hull', () => {
      M.box([-1, 0, 74], [19, 16, 9.5], 1.6, { m: P1, clip: [[0.7, 0, -0.72, 14.5], [0, 0.7, -0.72, 13], [0, -0.7, -0.72, 13], [-0.7, 0, -0.72, 15]], disp: sum(seam('x', -6), seam('x', 9), riv('x', 5, 0, 'z', 81)) });
      M.box([-7, 0, 86.5], [13, 18.5, 5.5], 1.5, { m: P1, clip: [[0, 0.6, 0.8, 13], [0, -0.6, 0.8, 13]], disp: sum(seam('y', 10.5), seam('y', -10.5), riv('x', 4.6, 0, 'y', 16), riv('x', 4.6, 0, 'y', -16)) });
      M.box([20.5, 0, 77.5], [11, 11.5, 8], 1.5, { m: P1, clip: [[0.75, 0, -0.66, 7.5], [0.8, 0.6, 0, 13], [0.8, -0.6, 0, 13]], disp: seam('z', 75, 0.35) });
      M.box([15, 0, 91], [13.5, 8.6, 14], 1.5, { m: 'black', sub: 1 });                                     // the open cockpit
      M.box([13, 0, 78], [11, 8.4, 1.2], 0.2, { m: 'black' }); });
    M.group('cab', () => {
      M.box([-7, 0, 96], [7.5, 11, 5.5], 1.2, { m: P1, clip: [[-0.6, 0, 0.8, 6.4], [0, 0.7, 0.7, 10], [0, -0.7, 0.7, 10]], disp: seam('x', -6) });
      M.box([1, 0, 101], [7.5, 10.2, 1.3], 0.6, { m: P2, rot: [0, 4, 0] });
      M.box([1, 0, 102.4], [4.6, 5.4, 0.7], 0.3, { m: P1, rot: [0, 4, 0], disp: seam('y', 0, 0.3) });
      M.box([3.5, 0, 86], [1.6, 5.6, 8.5], 1, { m: 'mxSeat', rot: [0, -10, 0], disp: louv('z', 3, 0.35) });
      M.box([8, 0, 80.2], [5, 5.6, 1.6], 0.9, { m: 'mxSeat' });
      M.box([22.5, 0, 83], [2.6, 7.2, 3], 0.8, { m: 'mxDark', rot: [0, -25, 0] });
      if (!wr) { M.box([20.8, -3.4, 85.2], [0.5, 2.6, 1.6], 0.2, { m: 'cyan', rot: [0, -48, 0] }); M.box([20.8, 3.2, 85.2], [0.5, 2, 1.6], 0.2, { m: 'amber', rot: [0, -48, 0] }); }
      M.cap([18, 5.4, 82], [15.5, 5.4, 87], 0.7, { m: 'steel', sym: 1 }); });
    M.group('cage', () => { const g = { m: 'hazard' };
      M.cap([8, 9.8, 101], [31, 8.6, 85.8], 1.15, { ...g, sym: 1 });
      if (!wr) M.cap([8, 0, 101.4], [31.5, 0, 85.8], 0.95, g); else M.cone([8, 0, 101.4], [17, 3.5, 99], 0.95, 0.8, g);
      M.cap([19.5, -9.3, 93.5], [19.5, wr ? 2 : 9.3, wr ? 92 : 93.5], 0.95, g);
      M.cap([31, -8.8, 85.6], [31, 8.8, 85.6], 1.25, g); M.cap([31, 8.8, 85.6], [8, 10.2, 85.6], 1.1, { ...g, sym: 1 });
      M.cap([8.5, 9.8, 100.6], [8.5, 10.2, 85.6], 1.1, { ...g, sym: 1 });
      M.cap([19.5, 9.3, 93.5], [18, 10, 85.6], 0.85, { ...g, sym: 1 }); });
    M.group('chin', () => {
      M.box([17, 13.6, 78], [9.5, 1.3, 7.2], 0.7, { m: P2, sym: 1, rot: [0, 0, 8], clip: [[0.7, 0, -0.7, 8.6], [0.7, 0, 0.7, 9]] });
      hazard(M, [31.4, 0, 81.6], [0.5, 7.6, 2], 1, 0, 1, 5);
      M.cyl([25, 0, 69.5], [31.5, 0, 70.5], 2.9, 0.6, { m: 'mxDark' }); M.cyl([31, 0, 70.4], [31.9, 0, 70.55], 2.3, 0.2, { m: wr ? 'mxDead' : 'mxLamp' });
      M.box([26.5, 6, 70.5], [2, 1.6, 1.2], 0.4, { m: 'steel', sym: 1 }); });
    M.group('lamps', () => { for (const s of [-1, 1]) { if (wr && s > 0) continue;
        M.cyl([3.5, s * 7.4, 105.4], [10, s * 7.4, 104.9], 3, 0.7, { m: 'mxDark' }); M.tor([10, s * 7.4, 104.9], 2.7, 0.5, { m: 'steel', rot: [0, 90, 0] }); M.cyl([9.6, s * 7.4, 104.9], [10.6, s * 7.4, 104.8], 2.4, 0.3, { m: wr ? 'mxDead' : 'mxLamp' }); M.box([5, s * 7.4, 102.5], [1.2, 1.2, 1.4], 0.2, { m: 'gun' }); } });
    M.group('engine', () => {
      M.box([-24, 0, 80], [7.5, 13.5, 12], 1.6, { m: P2, clip: [[-0.7, 0, 0.7, 9.8], [-0.7, 0, -0.7, 10.4]], disp: seam('z', 86, 0.3) });
      M.box([-31.6, 0, 79], [0.8, 9.6, 6.4], 0.3, { m: 'mxDark', disp: louv('z', 2.6, 0.9) });
      M.box([-24, 0, 92.4], [5.8, 7, 0.8], 0.3, { m: 'mxDark', disp: louv('y', 2.4, 0.8) }); M.tor([-24, 0, 93], 5, 0.6, { m: 'steel' });
      M.box([-22, 14.2, 80], [5, 0.9, 7], 0.4, { m: 'mxDark', sym: 1, disp: louv('z', 2.6, 0.8) });
      M.cap([-29, -8.5, 67], [-29, 8.5, 67], 4.4, { m: 'mxPaint' }); M.cyl([-29, 4, 67], [-29, 5.6, 67], 4.8, 0.2, { m: 'hazard', sym: 1 });
      if (!wr) M.box([-32.4, 0, 73.2], [0.4, 8.4, 0.5], 0.1, { m: 'mxHot' }); });
    M.group('stacks', () => { M.cyl([-28, 10, 88], [-30, 10.5, wr ? 99 : 107], 2.8, 0.4, { m: 'gun', sym: 1 }); M.cyl([-28.4, 10, 92], [-29.5, 10.4, 102], 3.6, 0.4, { m: 'steel', sym: 1, clip: [[0, 0, 1, wr ? 98 : 999]], disp: '0.8*smoothstep(0.2,0.6,sin(P.z*2.4))*step(0.0,sin(9.0*atan(P.y-10.2,P.x+29.0)))' });
      M.cyl([-29.7, 10.4, 104], [-30.4, 10.6, 109], 2.1, 0, { m: 'black', sym: 1, sub: 1 }); });
    M.group('rails', () => { M.chain([[-17, 15, 91], [-17, 15, 95], [-5, 15, 95], [-5, 15, 91]], [0.55, 0.55, 0.55, 0.55], { m: 'steel', sym: 1 });
      M.cap([-15, -9, 100], [-19, -10, 114], 0.42, { m: 'black' }); M.cyl([-15, -9, 97], [-15, -9, 101.5], 1.3, 0.3, { m: 'gun' });
      M.box([-10, 5, 102.6], [2.6, 2.6, 1.6], 0.6, { m: 'mxDark' }); if (!wr) M.sph([-10, 5, 104.6], 1.2, { m: 'redL' }); });
    // left arm: autocannon
    const cy = -28, cz = 80, droop = wr ? 14 : 0;
    M.group('shoulderL', () => { M.cyl([-2, -16, 84], [-2, -27, 84], 6.6, 1, { m: 'mxDark' }); M.cyl([-2, -33.6, 84], [-2, -26, 84], 5, 0.8, { m: 'steel' });
      M.box([-3, -28, 93], [10.5, 8, 1.6], 0.8, { m: P1, rot: [16, 0, 0], clip: [[0.7, -0.7, 0, 9.6], [-0.7, -0.7, 0, 9.6]], disp: seam('x', -3) }); for (const x of [-1.2, 1.4]) M.box([x, -28, 94.65], [0.7, 6.4, 0.14], 0, { m: 'white', rot: [16, 0, 0] }); for (const x of [-10, 4.4]) M.sph([x, -26, 94.8], 0.75, { m: 'steel' });
      M.box([-3, -35.2, 87.4], [8, 1.2, 5], 0.6, { m: P1, clip: [[0.7, 0, -0.7, 6.4], [-0.7, 0, -0.7, 6.4]] }); M.box([-3, -36.5, 90], [7.4, 0.35, 0.9], 0.15, { m: 'hazard' }); });
    M.frame([-2, cy, 84], [0, droop, 0], () => { M.group('cannon', () => {
      M.box([7, cy, cz], [14.5, 5.4, 6.2], 1.1, { m: P2, clip: [[0.7, 0, 0.7, 12.6]], disp: wr ? '0.0' : sum(seam('x', 2), riv('x', 5, -8, 'z', 75.5)) });
      M.box([8, cy - 5.6, cz + 1], [8, 0.5, 2.4], 0.2, { m: 'mxDark', disp: wr ? '0.0' : louv('x', 2.4, 0.4) });
      M.box([6, cy, cz + 6.4], [7, 2.4, 0.8], 0.3, { m: 'gun' });
      M.cyl([20, cy, cz], [38, cy, cz], 4.1, 0.6, { m: 'mxDark', disp: '0.9*smoothstep(0.1,0.5,sin(P.x*2.2))*smoothstep(0.0,0.4,sin(6.0*atan(P.z-80.0,P.y+28.0)))' }); M.tor([21.5, cy, cz], 4.2, 0.7, { m: 'hazard', rot: [0, 90, 0] });
      M.cyl([37, cy, cz], [54, cy, cz], 2.4, 0.2, { m: 'gun' }); M.cyl([51.5, cy, cz], [59.5, cy, cz], 3.7, 0.6, { m: 'mxDark', disp: '0.9*smoothstep(0.2,0.6,sin(P.x*2.6))' }); M.cyl([55, cy, cz], [61, cy, cz], 1.7, 0, { m: 'black', sub: 1 });
      ram(M, [20, cy, cz - 5.6], [37, cy, cz - 4.6], 1.4); }); });
    M.group('drum', () => { M.cyl([-6, cy - 6, 70], [-6, cy + 5, 70], 7.6, 1, { m: P1, disp: '0.3*smoothstep(0.35,0.1,abs(P.y+28.5))' }); M.cyl([-6, cy - 6.8, 70], [-6, cy, 70], 4.4, 0.4, { m: P2 }); M.cyl([-6, cy - 7.6, 70], [-6, cy, 70], 1.7, 0.3, { m: 'steel' });
      M.chain([[-1, cy + 1, 64.5], [8, cy + 1, 66], [12, cy + 1, 74]], [2, 2, 2], { m: 'brass', disp: '0.45*smoothstep(0.0,0.5,sin(P.x*3.6+P.z*2.0))' }); });
    // right shoulder: rocket pod
    M.group('pod', () => { M.cyl([-2, 16, 84], [-2, 25, 84], 6.6, 1, { m: 'mxDark' }); M.box([0, 26, 80], [7, 4, 5], 1, { m: 'mxDark' });
      M.box([2, 28.4, 91], [17, 10, 10.4], 1.4, { m: P1, clip: [[0, 0.7, 0.7, 12.8], [0, -0.7, 0.7, 12.8], [-0.7, 0, -0.7, 17]], disp: sum(seam('x', -8), seam('x', 10), riv('z', 5, 1, 'x', -11)) });
      M.box([19.3, 28.4, 91], [1, 9.2, 9.4], 0.4, { m: 'mxDark' });
      for (const y of [24, 32.8]) for (const z of [86.6, 95.4]) M.cyl([10, y, z], [24, y, z], 3.5, 0, { m: 'black', sub: 1 });
      for (const y of [24, 32.8]) for (const z of [86.6, 95.4]) { if (wr && !(y < 30 && z < 90)) continue; M.cone([13, y, z], [19.6, y, z], 2.9, 1.1, { m: 'mxNose' }); }
      if (!wr) { M.box([13, 28.4, 102.4], [8, 8, 0.8], 0.4, { m: P2, rot: [0, -8, 0] }); hazard(M, [-8, 28.4, 101.3], [2, 7, 0.4], 1, 2, 1, 4); }
      M.box([13, 28.4, 103.3], [5.4, 5.4, 0.3], 0.1, { m: P1 }); M.tor([4.2, 28.4, 102.2], 1.1, 0.35, { m: 'steel', rot: [90, 0, 0] }); for (const y of [21.4, 35.4]) M.cyl([4.6, y - 1.4, 102], [4.6, y + 1.4, 102], 1, 0.2, { m: 'gun' });
      M.box([1, 28.4, 101.45], [0.5, 7.2, 0.15], 0, { m: 'white' }); M.box([19.9, 28.4, 101.4], [0.6, 7, 0.7], 0.2, { m: 'hazard' });
      for (const y of [24, 32.8]) M.cyl([-13, y, 91], [-18, y, 91], 3, 0.4, { m: 'gun' }); });
    M.group('marks', () => { if (!wr) { digits(M, '07', [1, 38.5, 90], [1, 0, 0], [0, 0, 1], 8.5); }
      M.box([-9, 13.4, 92.1], [6.5, 1.1, 0.2], 0.05, { m: 'white', sym: 1, tint: 0.8 });
      for (const k of [0, 1, 2]) M.box([-15 + k * 4, 16.4, 72], [0.8, 0.5, 4.4], 0.2, { m: 'hazard', sym: 1, rot: [0, 24, 0] }); });
    M.group('hoses', () => { M.chain([[-16, -13, 82], [-14, -21, 86], [-8, -25, 82]], [1.1, 1.1, 1.1], { m: 'black' }); M.chain([[-16, -13, 78], [-15, -20, 78], [-9, -24, 76]], [0.9, 0.9, 0.9], { m: 'mxNose' }); M.chain([[-18, 13, 84], [-19, 21, 88], [-14, 25, 90]], [1.1, 1.1, 1.1], { m: 'black' }); });
    if (wr) M.group('wreck', () => { M.sph([16, 12, 84], 6.5, { m: 'black', sub: 1, disp: '1.2*sin(P.x*1.7)*sin(P.z*1.9)*sin(P.y*1.5)' }); M.sph([-20, -12, 91], 7, { m: 'black', sub: 1, disp: '1.4*sin(P.x*1.7)*sin(P.z*1.9)*sin(P.y*1.5)' }); M.sph([14, 35, 101], 8, { m: 'black', sub: 1, disp: '1.4*sin(P.x*1.7)*sin(P.z*1.9)*sin(P.y*1.5)' });
        M.sph([-19, -10, 86], 3, { m: 'mxEmber', disp: '0.8*sin(P.x*3.0)*sin(P.y*3.1)' }); M.sph([14, 10, 80], 1.6, { m: 'mxEmber' }); M.chain([[15, 12, 82], [20, 17, 78], [19, 18, 71]], [0.5, 0.5, 0.4], { m: 'copper' }); M.box([-16, 19, 90], [6, 0.8, 5], 0.4, { m: P2, rot: [35, 10, 20] }); });
    M.L('pilot'); // the soldier strapped in
    M.group('pilot', () => { person(M, 9.5, 0, 82); M.chain([[9, 7, 90], [12, 8, 84.5], [16, 5.6, 86.6]], [2.3, 1.9, 1.7], { m: 'suit', sym: 1 }); M.sph([16.2, 5.5, 87], 1.8, { m: 'glove', sym: 1 }); M.chain([[9, 3, 82], [17, 4, 82.5]], [2.6, 2.2], { m: 'trouser', sym: 1 }); });
    return M; }
  /* a seated trooper from the waist up; z = the seat */
  function person(M, x, y, z) {
    M.box([x - 0.5, y, z + 5.5], [3.6, 5.2, 5.4], 2, { m: 'armour' }); M.box([x + 2.6, y, z + 6.8], [1.2, 3.8, 3], 0.8, { m: 'armour2' });
    for (const s of [-1, 1]) { M.ell([x - 0.4, y + s * 6.6, z + 9.4], [3, 2.8, 2.8], { m: 'armour' }); M.box([x, y + s * 7.4, z + 11], [1.9, 1.3, 0.6], 0.3, { m: 'trim', rot: [s * -28, 0, 0] }); M.box([x + 2.4, y + s * 2.6, z + 7], [1.6, 0.7, 4.2], 0.3, { m: 'strap' }); }
    M.ell([x + 0.8, y, z + 15], [4.4, 4, 4.4], { m: 'helmet' }); M.box([x + 3.7, y, z + 14.6], [1.5, 3, 1.3], 0.7, { m: 'visorHot' }); M.box([x + 0.4, y, z + 18.9], [3.2, 0.7, 0.6], 0.3, { m: 'trim' }); M.box([x + 3, y, z + 12], [1.7, 2.2, 1.2], 0.6, { m: 'armourD' }); }

  /* ===================== rover ===================== */
  const WX = [24, -21.5], WY = 18.5, WR = 10.5;
  function wheel(M, x, y, z, st, id) { // axle along y, turned st degrees
    const s = Math.sign(y) || 1, c = Math.cos(st * D), n = Math.sin(st * D), lx = `((P.x-(${f(x)}))*${f(c)}+(P.y-(${f(y)}))*${f(n)})`, ly = `((P.y-(${f(y)}))*${f(c)}-(P.x-(${f(x)}))*${f(n)})`, an = `atan(P.z-${f(z)},${lx})`, rr = `length(vec2(${lx},P.z-${f(z)}))`;
    M.group('w' + id, () => M.frame([x, y, 0], [0, 0, st], () => {
      M.cyl([x, y - 4.6, z], [x, y + 4.6, z], WR, 1.8, { m: 'tyre', disp: `1.1*smoothstep(-0.1,0.4,sin(20.0*${an}+1.1*sign(${ly})*abs(${ly})))*smoothstep(${f(WR - 2.4)},${f(WR - 1.2)},${rr})*smoothstep(0.2,0.6,abs(${ly}))` });
      M.cyl([x, y + s * 2.4, z], [x, y + s * 6, z], 6.2, 0.5, { m: 'black', sub: 1 });
      M.cyl([x, y, z], [x, y + s * 3.4, z], 5.8, 0.4, { m: 'mxSand2', disp: `0.9*smoothstep(0.35,0.75,sin(6.0*${an}))*smoothstep(2.2,3.0,${rr})*smoothstep(5.2,4.6,${rr})` });
      M.tor([x, y + s * 3.6, z], 5.9, 0.6, { m: 'steel', rot: [90, 0, 0] });
      M.cyl([x, y, z], [x, y + s * 5, z], 2, 0.5, { m: 'mxDark' }); M.sph([x, y + s * 5, z], 1, { m: 'hazard' }); })); }
  function roverModel(st, wr) { const M = new P25Model('mxrover'); M.L('body'); const S1 = 'mxSand', S2 = 'mxSand2';
    wheel(M, WX[0], -WY, WR, st, 'fl'); wheel(M, WX[0], WY, WR, st + (wr ? 9 : 0), 'fr'); wheel(M, WX[1], -WY, WR, 0, 'rl'); wheel(M, WX[1], WY, WR, 0, 'rr');
    M.group('chassis', () => {
      M.box([0, 6.5, 11.5], [35, 1.6, 2], 0.5, { m: 'mxDark', sym: 1 }); M.box([-1, 0, 14], [17, 12, 1.4], 0.5, { m: 'mxDark' });
      for (const x of WX) { M.cap([x, -14, WR], [x, 14, WR], 1.8, { m: 'mxDark' }); M.sph([x, 0, WR], 3.8, { m: 'gun' }); M.cap([x - 5, 7, 11], [x, 14, WR - 1], 0.9, { m: 'steel', sym: 1 }); M.cyl([x + 4, 11.4, 9], [x + 2.5, 9.6, 22], 2.1, 0.2, { m: 'mxNose', sym: 1, disp: '0.8*smoothstep(-0.2,0.5,sin(P.z*3.2))' }); } });
    M.group('hood', () => {
      M.box([24, 0, 21.5], [13, 9.6, 5.5], 1.4, { m: S1, clip: [[0.26, 0, 0.966, 5.6], [0.4, 0.92, 0, 11.6], [0.4, -0.92, 0, 11.6]], disp: sum(seam('x', 13.5), seam('y', 6.8, 0.25), seam('y', -6.8, 0.25)) });
      M.box([24, 0, 27.1], [5, 3.6, 0.9], 0.3, { m: 'mxDark', rot: [0, 15, 0], disp: louv('x', 2.4, 0.6) });
      M.box([37, 0, 19.5], [0.7, 6, 3.6], 0.3, { m: 'mxDark', disp: louv('y', 2, 0.7) });
      M.cyl([35, 7.2, 21.5], [38.4, 7.2, 21.3], 2.8, 0.5, { m: 'mxDark', sym: 1 }); M.cyl([38, -7.2, 21.3], [38.9, -7.2, 21.3], 2.3, 0.3, { m: 'mxLamp' }); M.cyl([38, 7.2, 21.3], [38.9, 7.2, 21.3], 2.3, 0.3, { m: wr ? 'mxDead' : 'mxLamp' }); });
    M.group('bumper', () => { hazard(M, [40.4, 0, 13.5], [1.6, 13, 2.4], 1, 0, 1, 7); M.box([38, 0, 11], [3, 9, 1], 0.4, { m: 'steel', rot: [0, 28, 0] }); M.cyl([41, -4, 17], [41, 4, 17], 1.9, 0.3, { m: 'mxDark', disp: '0.3*sin(P.y*5.0)' });
      M.chain([[41, 10, 15], [42, 9.5, 25], [42, 0, 26]], [1, 1, 1], { m: 'gun', sym: 1 }); M.cap([42, 4.5, 15.5], [42, 4.5, 25.8], 0.8, { m: 'gun', sym: 1 }); M.tor([42.4, 8.5, 11.6], 1.5, 0.5, { m: 'mxNose', rot: [90, 0, 0], sym: 1 }); });
    M.group('fenders', () => {
      for (const x of WX) { const k = x > 0 ? 1 : -1; if (!(wr && x > 0)) { M.box([x, 18.6, 23.8], [7.5, 5.4, 0.8], 0.4, { m: S1, sym: 1 }); M.box([x + k * 10.6, 18.6, 21.4], [4.2, 5.4, 0.8], 0.4, { m: S1, sym: 1, rot: [0, k * 38, 0] }); }
        else { M.box([x, -18.6, 23.8], [7.5, 5.4, 0.8], 0.4, { m: S1 }); M.box([x + 10.6, -18.6, 21.4], [4.2, 5.4, 0.8], 0.4, { m: S1, rot: [0, 38, 0] }); M.box([x - 4, 17, 24], [5, 4, 0.7], 0.3, { m: S2, rot: [12, 24, 14] }); }
        M.box([x, 13.2, 21], [11, 0.9, 3.6], 0.4, { m: S2, sym: 1 }); }
      M.box([WX[0], -23.4, 23.9], [7, 0.5, 1], 0.2, { m: 'hazard' }); if (!wr) M.box([WX[0], 23.4, 23.9], [7, 0.5, 1], 0.2, { m: 'hazard' }); });
    M.group('tub', () => {
      M.box([0.5, 13.6, 19], [12, 1.4, 5.2], 0.7, { m: S1, sym: 1, disp: sum(seam('x', -4), riv('x', 4, 0, 'z', 15.5)), clip: [[0.5, 0, 0.86, 8]] });
      M.box([0, 18.4, 12.2], [11, 3.6, 0.8], 0.3, { m: 'mxDark', sym: 1, disp: louv('x', 1.6, 0.25) });
      M.box([11.5, 0, 22], [1.6, 13.4, 5.2], 0.7, { m: S1 }); M.box([9.6, 0, 26.2], [2.2, 12.6, 1.6], 0.7, { m: 'mxDark' });
      if (!wr) { M.box([7.7, -7, 26], [0.3, 2.6, 1], 0.1, { m: 'cyan', rot: [0, -20, 0] }); M.box([7.7, 1.5, 26], [0.3, 1.5, 0.8], 0.1, { m: 'amber' }); }
      M.cap([8, -6.5, 25], [3.8, -6.5, 26.6], 0.6, { m: 'gun' }); M.tor([3.6, -6.5, 26.8], 3, 0.55, { m: 'black', rot: [0, -62, 0] });
      for (const y of [-6.5, 6.5]) { M.box([-3.5, y, 18.4], [4.6, 4.4, 1.8], 1, { m: 'mxSeat', disp: seam('x', -2, 0.3, 0.5) }); M.box([-8.6, y, 24], [1.5, 4.4, 6.5], 1.1, { m: 'mxSeat', rot: [0, -12, 0], disp: louv('z', 2.8, 0.3) }); }
      M.box([-2, 0, 19], [6, 1.4, 2.4], 0.6, { m: 'mxDark' }); M.cap([1, 0, 21], [2, 0.6, 25], 0.5, { m: 'steel' }); });
    M.group('cage', () => { const g = { m: 'mxDark' }, z = 41.5;
      M.cap([11.5, 12.6, 26], [5.5, 11.6, z], 1.25, { ...g, sym: 1 }); M.cap([5.5, 11.6, z], [-15, 11.6, z], 1.25, { ...g, sym: 1 }); M.cap([-15, 11.6, z], [-15.5, 13, 18], 1.25, { ...g, sym: 1 }); M.cap([-15, 11.6, z], [-32, 11.5, 25], 1.15, { ...g, sym: 1 });
      M.cap([5.5, -11.6, z], [5.5, wr ? 3 : 11.6, wr ? 38.5 : z], 1.25, g); M.cap([-15, -11.6, z], [-15, 11.6, z], 1.25, g); M.cap([-15, 11, 40], [-15, -11, 25], 0.9, g); M.cap([-15, -11, 40], [-15, 11, 25], 0.9, g);
      M.cap([9, -12, 32.5], [9, 12, 32.5], 0.8, g); M.cap([5.5, 11.6, z], [-4, 5, 42.4], 0.8, { ...g, sym: 1 });
      M.cyl([5.2, 4.2, 43.8], [8.2, 4.2, 43.6], 1.9, 0.4, { m: 'mxDark', sym: 1 }); M.cyl([8, 4.2, 43.6], [8.6, 4.2, 43.6], 1.5, 0.2, { m: wr ? 'mxDead' : 'mxLamp', sym: 1 });
      M.cyl([-11, 0, 41], [-11, 0, 43.4], 7.2, 0.5, { m: 'gun', disp: '0.4*smoothstep(0.1,0.5,sin(20.0*atan(P.y,P.x+11.0)))*smoothstep(6.0,6.5,length(P.xy+vec2(11.0,0.0)))' }); M.cyl([-11, 0, 42.4], [-11, 0, 45], 5, 0.3, { m: 'black', sub: 1 });
      M.cyl([-2, 11.6, z], [2, 11.6, z], 1.75, 0.5, { m: 'hazard', sym: 1 }); });
    M.group('rear', () => {
      M.box([-26, 0, 19.5], [9.5, 11.6, 4], 1, { m: S1, disp: seam('x', -22) });
      M.box([-23.5, 0, 26], [6, 7, 4], 1, { m: 'mxDark', disp: louv('x', 2.6, 0.5) }); M.cyl([-23.5, 0, 29], [-23.5, 0, 31.6], 3.6, 0.6, { m: 'steel' }); M.cyl([-19.5, 4.5, 28], [-27.5, 4.5, 28], 1.8, 0.4, { m: 'copper', sym: 1 });
      M.chain([[-27, -8.5, 25], [-33, -9.5, 26], [-35, -9.6, 33]], [1.3, 1.3, 1.5], { m: 'steel' }); M.cyl([-34.6, -9.6, 31], [-35.5, -9.6, 35.6], 1, 0, { m: 'black', sub: 1 });
      M.box([-35, 9.8, 18], [1, 1.6, 1.2], 0.3, { m: wr ? 'mxDead' : 'redL', sym: 1 }); M.box([-36, 0, 12.6], [1.4, 12, 1.6], 0.5, { m: 'mxDark' });
      M.cap([-32, 11, 24], [-36, 12, 48], 0.36, { m: 'black' }); if (!wr) M.box([-38.6, 12.3, 45.4], [3, 0.25, 1.7], 0.1, { m: 'hazard', clip: [[-0.5, 0, 0.86, 1.2], [-0.5, 0, -0.86, 1.2]] }); });
    if (!wr) M.group('spare', () => M.frame([-38, 0, 23], [0, 16, 0], () => { M.cyl([-40.4, 0, 23], [-35, 0, 23], 9.2, 1.7, { m: 'tyre', disp: '0.9*smoothstep(-0.1,0.4,sin(18.0*atan(P.z-23.0,P.y)))*smoothstep(7.0,8.2,length(P.yz-vec2(0.0,23.0)))' }); M.cyl([-42, 0, 23], [-39, 0, 23], 5.4, 0.4, { m: 'black', sub: 1 }); M.cyl([-39.8, 0, 23], [-37, 0, 23], 5.1, 0.4, { m: S2 }); M.cyl([-41, 0, 23], [-37, 0, 23], 1.8, 0.4, { m: 'steel' }); }));
    M.group('cans', () => { // jerrycans on the right running board, ammo and a tool on the left
      const can = (x, y, m) => { M.box([x, y, 18.6], [3.4, 2.1, 5.4], 0.8, { m, disp: `0.35*smoothstep(0.5,0.2,abs(abs(P.x-(${f(x)}))-(abs(P.z-18.6))*0.6))` }); M.cap([x - 1.6, y, 25], [x + 1.6, y, 25], 0.5, { m }); M.cyl([x + 2.2, y, 23.5], [x + 2.6, y, 25.2], 0.8, 0.2, { m: 'black' }); };
      can(6, 18.6, 'mxCan'); if (!wr) can(-1.8, 18.6, 'olive'); M.box([2, 20.9, 18], [8.4, 0.25, 0.7], 0.1, { m: 'strap' });
      M.box([4, -18.4, 16.6], [5.4, 3, 3.6], 0.6, { m: 'olive', disp: seam('z', 18.4, 0.3) }); M.box([4, -18.4, 20.4], [1.8, 0.5, 0.5], 0.2, { m: 'gun' }); M.box([4, -21.5, 16], [2.6, 0.2, 1.3], 0, { m: 'white' });
      M.box([-5.5, -18.2, 16], [3, 2.8, 3], 0.6, { m: 'mxDark' });
      M.cap([-10, 0, 40], [-10, 0, 40.1], 0.1, { m: 'black' });
      M.cap([-27, -10.5, 25.6], [-27, 10.5, 25.6], 2.6, { m: 'canvas', disp: '0.25*sin(P.y*1.6)*sin(P.x*2.0+P.y)' }); M.cyl([-27, 5.4, 25.6], [-27, 6.4, 25.6], 2.9, 0.2, { m: 'strap', sym: 1 }); });
    M.group('marks', () => { if (!wr) digits(M, '22', [-21.5, 18.4, 24.55], [0, 1, 0], [1, 0, 0], 6.5); M.box([0, 15.1, 20.5], [9, 0.2, 0.7], 0.05, { m: 'white', sym: 1 }); });
    if (wr) M.group('wreck', () => { const dp = '1.0*sin(P.x*1.7)*sin(P.z*1.9)*sin(P.y*1.5)'; M.sph([29, 7, 28], 5.5, { m: 'black', sub: 1, disp: dp }); M.sph([-1, 16, 25], 5, { m: 'black', sub: 1, disp: dp }); M.sph([-33, 3, 24], 5.5, { m: 'black', sub: 1, disp: dp }); M.sph([28, 6, 23], 1.8, { m: 'mxEmber', disp: '0.6*sin(P.x*3.0)*sin(P.y*3.1)' }); M.chain([[27, 6, 24], [32, 10, 27], [34, 13, 22]], [0.5, 0.5, 0.4], { m: 'copper' }); });
    M.L('driver'); M.group('driver', () => { person(M, -4.6, -6.5, 20); for (const s of [-1, 1]) { M.chain([[-4.5, -6.5 + s * 6.6, 28.6], [-0.5, -6.5 + s * 6, 24.6], [3, -6.5 + s * 2.6, 27.4]], [2.1, 1.8, 1.5], { m: 'suit' }); M.sph([3.4, -6.5 + s * 2.6, 27.8], 1.6, { m: 'glove' }); M.chain([[-3.5, -6.5 + s * 2.4, 21], [4, -6.5 + s * 2.8, 22], [6.5, -6.5 + s * 2.8, 17]], [2.3, 2.1, 1.8], { m: 'trouser' }); } });
    return M; }
  /* roof gun: origin = the ring's centre, projected on the ground; modelled at true height (ring top z 43.4) */
  function gunModel() { const M = new P25Model('mxrgun'); M.L('gun'); const z = 50;
    M.group('mount', () => { M.cyl([0, 0, 43.4], [0, 0, 45], 5.6, 0.5, { m: 'mxDark' }); M.box([0, 3.6, 47.4], [3.2, 0.8, 3.6], 0.4, { m: 'mxSand2', sym: 1 }); M.cyl([0, -5, 49.4], [0, 5, 49.4], 1.7, 0.3, { m: 'steel' }); });
    M.group('recv', () => { M.box([0, 0, z], [8, 2.5, 2.7], 0.6, { m: 'gun', disp: seam('x', 2.5, 0.25) }); M.box([-1.5, 0, z + 2.8], [4.6, 1.9, 0.6], 0.3, { m: 'mxDark' });
      M.box([-9, 0, z], [1.2, 3.4, 1.6], 0.4, { m: 'mxDark' }); M.chain([[-9.6, 2.8, z + 1.4], [-12.4, 2.8, z + 1], [-12.4, 2.8, z - 2.6]], [0.6, 0.75, 0.75], { m: 'black', sym: 1 });
      M.cyl([8, 0, z], [19, 0, z], 2.5, 0.4, { m: 'mxDark', disp: `0.7*smoothstep(0.0,0.5,sin(P.x*2.6))*smoothstep(0.0,0.4,sin(6.0*atan(P.z-${f(z)},P.y)))` }); M.cyl([18, 0, z], [31, 0, z], 1.35, 0.1, { m: 'gun' }); M.cyl([28.6, 0, z], [34, 0, z], 2.1, 0.4, { m: 'mxDark', disp: '0.6*smoothstep(0.2,0.6,sin(P.x*3.2))' }); M.cyl([32, 0, z], [35, 0, z], 0.95, 0, { m: 'black', sub: 1 });
      M.cyl([7, 0, z - 2.6], [15, 0, z - 2.4], 0.8, 0.1, { m: 'mxChrome' }); });
    M.group('shield', () => { M.box([6.6, 6.6, z + 0.5], [0.6, 3.9, 6.4], 0.3, { m: 'mxSand', sym: 1, rot: [0, -10, 14], clip: [[0, 0.7, 0.7, 5.6], [0, 0.7, -0.7, 5.6]] }); M.box([7.4, 0, z + 5.6], [0.6, 3.2, 1.7], 0.3, { m: 'mxSand', rot: [0, -10, 0] }); M.box([6.6, 9, z + 1], [0.8, 1, 4], 0.2, { m: 'hazard', sym: 1, rot: [0, -10, 14] }); M.box([5, 3.8, z - 2], [2, 0.6, 0.6], 0.2, { m: 'gun', sym: 1 }); });
    M.group('ammo', () => { M.box([-2, 6.8, z - 2.2], [3.8, 2.4, 3.4], 0.5, { m: 'olive', disp: seam('z', z - 0.4, 0.3) }); M.box([-2, 6.8, z + 1.4], [1.4, 0.4, 0.4], 0.1, { m: 'gun' }); M.chain([[-1, 5.8, z + 1.2], [0, 4.4, z + 2.4], [0.4, 2.2, z + 0.8]], [1.1, 1.1, 1.1], { m: 'brass', disp: '0.35*smoothstep(0.0,0.5,sin(P.y*6.0))' });
      M.box([1, -4.2, z + 3.2], [2.6, 1.3, 1.3], 0.4, { m: 'mxDark' }); M.cyl([3.4, -4.2, z + 3.2], [3.9, -4.2, z + 3.2], 1, 0.1, { m: 'cyan' }); });
    return M; }

  /* ===================== specs ===================== */
  const DUST = { q: 0.84, qn: 0.74, dust: 0.5, dustC: [0.47, 0.41, 0.33] };
  window.P25SETS.mech = o => { const nn = d => o.n ? +o.n : d, T = nn(32), L = nn(16), fr = o.frames ? o.frames.split(',').map(Number) : [0, 1, 2, 3, 4, 5, 6, 7, 8], legM = fr.map(legsModel), st = o.steer ? o.steer.split(',').map(Number) : [-24, 0, 24];
    const tor = torsoModel(false), torw = torsoModel(true), rv = st.map(a => roverModel(a, false)), rw = st.map(a => roverModel(a, true)), rg = gunModel();
    if (o.count) for (const m of [legM[0], tor, torw, rv[0], rw[0], rg]) console.log(m.name, Object.entries(m.layers).map(([k, v]) => k + ':' + v.length).join(' '));
    const torsoAt = 'legs origin; z offset = bob of the leg frame';
    return p25bakeAll([
      { name: 'mech-legs', cells: fr.length * L, model: i => legM[(i / L) | 0], key: i => 'f' + ((i / L) | 0), yaw: i => yaw25(L)(i % L), vis: ['legs'], ctx: ['cover'], ppu: 3.3, ...DUST,
        meta: { cell: 'frame * 16 + yaw', yaws: 16, frames: 9, stand: 8, cycle: STEP * 2, stride: STEP, phase: 'frame = round((wk.step % 2) * 4) % 8', bob: fr.map(i => pose(i).bob), feet: fr.map(i => pose(i).feet.map((q, k) => [+q.x.toFixed(1), k ? FY : -FY, +q.z.toFixed(1)])), hipZ: HIP } },
      { name: 'mech-torso', cells: T, model: () => tor, yaw: yaw25(T), vis: ['torso'], ppu: 4.5, ...DUST, dust: 0.35,
        meta: { cell: 'yaw', yaws: 32, on: torsoAt, muzzle: [60, -28, 80], rockets: [[21, 24, 95.4], [21, 32.8, 95.4], [21, 24, 86.6], [21, 32.8, 86.6]], eject: [6, -34, 82], lamps: [[11, -7.4, 105], [11, 7.4, 105], [32, 0, 70.5]], exhaust: [[-30, -10.5, 108], [-30, 10.5, 108]], pilot: [10.3, 0, 97] } },
      { name: 'mech-torsow', cells: T, model: () => torw, yaw: yaw25(T), vis: ['torso'], ppu: 3.3, ...DUST, dust: 0.3, misc: { char: 0.7 }, meta: { cell: 'yaw', yaws: 32, on: torsoAt, smoke: [-20, -11, 92] } },
      { name: 'mech-pilot', cells: T, model: () => tor, yaw: yaw25(T), vis: ['pilot'], occ: ['torso'], ppu: 4.5, layers: 'cnhgt', dust: 0.1, meta: { cell: 'yaw', yaws: 32, on: 'over mech-torso, same origin, only while piloted' } },
      { name: 'mech-rover', cells: st.length * T, model: i => rv[(i / T) | 0], key: i => 's' + ((i / T) | 0), yaw: i => yaw25(T)(i % T), vis: ['body'], ppu: 3.7, ...DUST, dust: 0.6,
        meta: { cell: 'steer * 32 + yaw', yaws: 32, steer: st, gun: [-11, 0, 43.4], lamps: [[39, -7.2, 21.3], [39, 7.2, 21.3]], tail: [[-36, -9.8, 18], [-36, 9.8, 18]], exhaust: [-35, -9.6, 34], wheels: [[24, -18.5], [24, 18.5], [-21.5, -18.5], [-21.5, 18.5]] } },
      { name: 'mech-roverw', cells: st.length * T, model: i => rw[(i / T) | 0], key: i => 's' + ((i / T) | 0), yaw: i => yaw25(T)(i % T), vis: ['body'], ppu: 3, ...DUST, dust: 0.5, misc: { char: 0.75 }, meta: { cell: 'steer * 32 + yaw', yaws: 32, steer: st, gun: [-11, 0, 43.4], smoke: [28, 6, 26] } },
      { name: 'mech-driver', cells: T, model: () => rv[(st.length / 2) | 0], yaw: yaw25(T), vis: ['driver'], occ: ['body'], ppu: 4.5, layers: 'cnhgt', dust: 0.2, meta: { cell: 'yaw', yaws: 32, on: 'over the rover body, same origin, before the gun; only while driven' } },
      { name: 'mech-rgun', cells: T, model: () => rg, yaw: yaw25(T), vis: ['gun'], ppu: 5, ...DUST, dust: 0.3, meta: { cell: 'yaw (gun angle)', yaws: 32, at: [-11, 0, 0], muzzle: [34.5, 0, 50], hot: [[9, 0, 50], [31, 0, 50]], eject: [2, -4, 50], z: 'modelled at true height; place the origin at the rotated `at` point of the rover' } },
    ], o); };
})();
