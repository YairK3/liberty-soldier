/* Helpers for the Tithe's p25 sets (units in tithe.js; the bases may use them too). Load with with=_tithe,_tihelp: _tithe.js holds the palette,
   this file a few extra materials and the small parts all their machines are built from. Keep emissive parts small: they bloom in the game. */
'use strict';
mat25('tiHeat', { col: '#6f5746', rough: 0.36, metal: 0.85, det: 'metal', wear: 0.6 });   // heat-stained exhausts
mat25('tiBone', { col: '#bcb396', rough: 0.6, det: 'paint', wear: 0.95 });                // stencil paint
mat25('tiHot', { col: '#3a0a04', rough: 0.4, det: 'none', wear: 0, emis: [1.2, 0.2, 0.05] });  // red-hot barrels
mat25('tiDead', { col: '#141618', rough: 0.2, metal: 0.3, det: 'glass', wear: 0 });       // a sensor that went out
const TI = (() => {
  const D = Math.PI / 180, f = v => v.toFixed(3), sub = (a, b) => a.map((v, i) => v - b[i]), mixp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  /* relief expressions for o.disp (added to the distance: positive carves, negative raises) */
  const seam = (ax, at, dep = 0.3, w = 0.3) => `${f(dep)}*smoothstep(${f(w)},${f(w * 0.3)},abs(P.${ax}-(${f(at)})))`;                    // one panel line
  const louv = (ax, per, dep = 0.7) => `${f(dep)}*smoothstep(-0.2,0.5,sin(P.${ax}*${f(Math.PI * 2 / per)}))`;                              // louvres, ribs
  const riv = (ax, per, off, bx, at, r = 0.55) => `-0.28*smoothstep(${f(r)},${f(r * 0.6)},length(vec2(mod(P.${ax}-(${f(off)}),${f(per)})-${f(per / 2)},P.${bx}-(${f(at)}))))`; // a row of rivets
  const sum = (...e) => e.join('+');
  /* build along a segment: local x runs from A to B, local z points forward (+x) of a hanging limb */
  function seg(M, A, B, fn) { const d = sub(B, A), l = Math.hypot(...d), u = d.map(v => v / l), phi = Math.acos(Math.max(-1, Math.min(1, u[0]))) / D, psi = Math.atan2(u[1], -u[2]) / D;
    M.move(A, () => M.frame([0, 0, 0], [psi, 0, 0], () => M.frame([0, 0, 0], [0, phi, 0], () => fn(l)))); }
  /* hydraulic ram: thick sleeve, then a bright rod */
  function ram(M, a, b, r, t = 0.55, o = {}) { const m = mixp(a, b, t); M.cyl(a, m, r, Math.min(0.3, r * 0.3), { m: 'tiGun', ...o }); M.cyl(mixp(a, b, t - 0.08), m, r * 1.25, 0.1, { m: 'tiHullD', ...o }); M.cyl(m, b, r * 0.55, 0, { m: 'tiSteel', ...o }); }
  /* two bones from hip H to ankle A, the knee bending toward dir; returns the knee */
  function knee(H, A, l1, l2, dir) { const d = sub(A, H), l0 = Math.hypot(...d) || 1, l = Math.min(l0, l1 + l2 - 0.05), u = d.map(v => v / l0), a = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const dt = dir[0] * u[0] + dir[1] * u[1] + dir[2] * u[2]; let b = dir.map((v, i) => v - u[i] * dt); const bl = Math.hypot(...b) || 1; return H.map((v, i) => v + u[i] * a + b[i] / bl * h); }
  /* stencil digits: c = centre, U = reading direction, V = up (both unit axes), h = digit height */
  const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abfgcd' };
  function digits(M, txt, c, U, V, h, m = 'tiBone') { const w = h * 0.52, st = h * 0.085, at = (a, b) => c.map((v, i) => v + U[i] * a + V[i] * b), n = txt.length, N = [0, 1, 2].map(i => (U[i] || V[i]) ? 0 : 1);
    [...txt].forEach((ch, k) => { const ox = (k - (n - 1) / 2) * (w + h * 0.24), H = (a, b, lu, lv) => M.box(at(ox + a, b), [0, 1, 2].map(i => Math.abs(U[i]) * lu + Math.abs(V[i]) * lv + N[i] * 0.16), 0, { m }), L = w / 2 - st * 0.6, Q = h / 4 - st * 0.8;
      for (const s of SEG[ch]) ({ a: () => H(0, h / 2 - st, L, st), g: () => H(0, 0, L, st), d: () => H(0, -h / 2 + st, L, st), f: () => H(-w / 2, h / 4, st, Q), b: () => H(w / 2, h / 4, st, Q), e: () => H(-w / 2, -h / 4, st, Q), c: () => H(w / 2, -h / 4, st, Q) })[s](); }); }
  /* hazard plate: a yellow box with slanted black bars on its face. ax: long axis, face: axis it looks along, sgn: which way, n: bars */
  function hazard(M, c, h, ax, face, sgn, n, slant = 32) { M.box(c, h, Math.min(0.3, ...h) * 0.9, { m: 'tiHaz' }); const up = 3 - ax - face, step = h[ax] * 2 / n, rot = [0, 0, 0]; rot[face] = slant;
    const R = p25rot(...rot), inv = v => [R[0] * v[0] + R[3] * v[1] + R[6] * v[2], R[1] * v[0] + R[4] * v[1] + R[7] * v[2], R[2] * v[0] + R[5] * v[1] + R[8] * v[2]], e = [0, 0, 0]; e[up] = 1; const a = inv(e), cl = [[...a, h[up] - 0.15], [...a.map(v => -v), h[up] - 0.15]];
    for (let i = 0; i < n; i++) { const p = c.slice(); p[ax] += -h[ax] + step * (i + 0.5); p[face] += sgn * h[face]; const b = [0, 0, 0]; b[ax] = step * 0.24; b[up] = h[up] * 1.5; b[face] = 0.14; M.box(p, b, 0, { m: 'tiInk', rot, clip: cl }); } }
  /* the Tithe's mark, a ledger tally: four strokes and one across, on a face (U, V as for digits), s = half height */
  function tally(M, c, U, V, s, m = 'tiBone') { const N = [0, 1, 2].map(i => (U[i] || V[i]) ? 0 : 1), at = (a, b) => c.map((v, i) => v + U[i] * a + V[i] * b), dim = (u, v) => [0, 1, 2].map(i => Math.abs(U[i]) * u + Math.abs(V[i]) * v + N[i] * 0.16);
    for (let k = 0; k < 4; k++) M.box(at((k - 1.5) * s * 0.55, 0), dim(s * 0.11, s), 0, { m }); M.box(at(0, 0), dim(s * 1.25, s * 0.12), 0, { m }); }
  /* a round sensor looking along +x: dark housing, steel bezel, hot lens. dead = went out */
  function eye(M, c, r, dead) { M.cyl([c[0] - r * 1.4, c[1], c[2]], [c[0], c[1], c[2]], r * 1.5, r * 0.2, { m: 'tiGun' }); M.tor(c, r * 1.2, r * 0.22, { m: 'tiSteel', rot: [0, 90, 0] }); M.sph([c[0] - r * 0.35, c[1], c[2]], r, { m: dead ? 'tiDead' : 'tiEye' }); }
  /* a shell hole torn into what came before in this group, embers inside */
  function hole(M, c, r, ember = true) { M.sph(c, r, { m: 'tiInk', sub: 1, disp: `${f(r * 0.18)}*sin(P.x*1.7)*sin(P.z*1.9)*sin(P.y*1.5)` }); if (ember) M.sph(c.map((v, i) => v - (i === 2 ? r * 0.75 : 0)), r * 0.45, { m: 'tiEmber', disp: '0.4*sin(P.x*3.0)*sin(P.y*3.1)' }); }
  return { D, f, seam, louv, riv, sum, seg, ram, knee, digits, hazard, tally, eye, hole, mixp,
    DUST: { q: 0.86, qn: 0.76, dust: 0.38, dustC: [0.42, 0.37, 0.32] } }; // spread into every spec: same dust and quality for units and buildings
})();
