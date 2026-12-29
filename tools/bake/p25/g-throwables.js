/* Gear pack: throwables, for the 2.5D view (js/05g-throwables.js). One atlas, thw-kit, about 11 units long per item like kit-nades:
   thrown bodies (8 yaws, resting on the ground), the working devices (sinkhole open and hanging in the air, limpet clamped down and
   burning, Choirboy up on its legs), the Pinions knife in flight (16 yaws, level, middle 2.6 up) and stuck in the ground (4 yaws, 45 degrees off the axes). */
(() => {
  const TAU = Math.PI * 2, D = 180 / Math.PI;
  mat25('thwIndigo', { col: '#4b4a86', rough: 0.45, metal: 0.25, det: 'paint', wear: 0.9 });
  mat25('thwCore', { col: '#1a1236', rough: 0.2, det: 'none', wear: 0, emis: [0.55, 0.4, 1.15] });
  mat25('thwCoreHot', { col: '#2a2050', rough: 0.2, det: 'none', wear: 0, emis: [1.0, 0.85, 1.7] });
  mat25('thwRust', { col: '#a3482a', rough: 0.5, metal: 0.15, det: 'paint', wear: 0.9 });
  mat25('thwCap', { col: '#3a1206', rough: 0.3, det: 'none', wear: 0, emis: [0.9, 0.28, 0.05] });
  mat25('thwMelt', { col: '#fff0c0', rough: 0.3, det: 'none', wear: 0, emis: [2.2, 1.6, 0.8] });
  mat25('thwHotSteel', { col: '#7a4a34', rough: 0.4, metal: 0.8, det: 'metal', wear: 0.4, emis: [0.32, 0.07, 0.01] });
  mat25('thwTeal', { col: '#2f7a70', rough: 0.45, metal: 0.2, det: 'paint', wear: 0.9 });
  mat25('thwBell', { col: '#d0a040', rough: 0.24, metal: 0.95, det: 'metal', wear: 0.3 });
  mat25('thwBlade', { col: '#aab4be', rough: 0.2, metal: 0.95, det: 'metal', wear: 0.4 });
  mat25('thwEdge', { col: '#e6edf2', rough: 0.14, metal: 0.9, det: 'metal', wear: 0 });
  const flat = h => [[0, 0, 1, h], [0, 0, -1, h]]; // a slice of a fat ellipsoid: very thin ellipsoids give streaky shadows
  const ring = (n, f, o = 0) => { for (let k = 0; k < n; k++) { const a = k / n * TAU + o; f(Math.cos(a), Math.sin(a), a * D, k); } };

  /* ---------- Sinkhole: two weighted half shells round a core, long axis x. open = how far the shells have parted ---------- */
  function sinkhole(M, open) {
    for (const s of [-1, 1]) M.group('sh' + s, () => {
      const x = s * open;
      M.ell([x, 0, 0], [4.7, 4.1, 4.1], { m: 'thwIndigo', clip: [[-s, 0, 0, -0.85]] });
      M.ell([x, 0, 0], [3.3, 2.9, 2.9], { m: 'black', sub: 1 });
      M.tor([x + s * 1.25, 0, 0], 3.85, 0.42, { m: 'gun', rot: [0, 90, 0] });
      ring(6, (c, q, d) => M.box([x + s * 2.7, c * 3.35, q * 3.35], [1.15, 0.42, 0.5], 0.15, { m: 'steel', rot: [d, 0, 0] }), 0.3);
      M.cyl([x + s * 4.2, 0, 0], [x + s * 5.6, 0, 0], 1.5, 0.3, { m: 'gun' }); M.cyl([x + s * 5.4, 0, 0], [x + s * 5.9, 0, 0], 0.8, 0.1, { m: 'thwCore' });
    });
    M.group('core', () => { M.sph([0, 0, 0], open > 1 ? 2.1 : 2.5, { m: open > 1 ? 'thwCoreHot' : 'thwCore' });
      if (open > 1) ring(3, (c, q) => M.cap([-open - 1, c * 2.9, q * 2.9], [open + 1, c * 2.9, q * 2.9], 0.24, { m: 'steel' }), 0.5); else ring(3, (c, q, d) => M.box([0, c * 3.7, q * 3.7], [1.0, 0.5, 0.5], 0.15, { m: 'hazard', rot: [d, 0, 0] }), 0.6); });
  }

  /* ---------- Limpet: a squat burner with three sprung claws; its mouth points along -z ---------- */
  function limpet(M, on) {
    M.group('b', () => { M.cyl([0, 0, 1.1], [0, 0, 4.4], 4.0, 0.6, { m: 'thwRust' }); M.cyl([0, 0, 0.6], [0, 0, 1.7], 4.3, 0.3, { m: on ? 'thwHotSteel' : 'gun' });
      M.cyl([0, 0, 4.2], [0, 0, 5.5], 2.5, 0.4, { m: on ? 'thwHotSteel' : 'gun' }); M.cyl([0, 0, 5.3], [0, 0, 6.1], 1.5, 0.25, { m: on ? 'thwMelt' : 'thwCap' });
      ring(6, (c, s, d) => M.box([c * 3.95, s * 3.95, 2.9], [0.3, 0.7, 0.95], 0.1, { m: on ? 'thwMelt' : 'black', rot: [0, 0, d] }), 0.52);
      M.tor([0, 0, 4.3], 3.2, 0.24, { m: 'hazard' }); });
    ring(3, (c, s, d, k) => M.group('claw' + k, () => {
      const r = on ? [4.0, 7.0, 7.9] : [3.8, 5.7, 5.9], z = on ? [3.4, 3.6, 0.2] : [3.6, 4.0, 1.3];
      M.chain([0, 1, 2].map(i => [c * r[i], s * r[i], z[i]]), [0.85, 0.75, 0.3], { m: 'steel' }); M.sph([c * r[1], s * r[1], z[1]], 0.95, { m: 'gun' });
      M.box([c * 3.9, s * 3.9, z[0]], [1.0, 1.05, 0.9], 0.25, { m: 'gun', rot: [0, 0, d] }); }));
    if (on) M.group('melt', () => { M.ell([0, 0, 0.8], [7.6, 7.2, 4], { m: 'thwHotSteel', clip: flat(0.4), disp: '0.25*sin(P.x*1.3)*sin(P.y*1.5+1.0)' }); M.ell([0, 0, 1.05], [5.4, 5.1, 4], { m: 'thwMelt', clip: flat(0.4) }); });
  }

  /* ---------- Choirboy: a plump little loudhailer. Folded: a teal tin with a brass mouth; up: three legs and three bells ---------- */
  function bell(M, a, z, r, l, tilt) { M.frame([0, 0, z], [0, -tilt, a], () => {
    M.cone([1.6, 0, z], [l, 0, z], 0.8, r * 0.62, { m: 'thwBell' }); M.cone([l - 0.4, 0, z], [l + 1.7, 0, z], r * 0.6, r, { m: 'thwBell', clip: [[1, 0, 0, l + 1.6]], k: 0.4 });
    M.cone([l + 0.1, 0, z], [l + 2.4, 0, z], r * 0.4, r * 0.95, { m: 'black', sub: 1 }); M.tor([l + 1.6, 0, z], r + 0.35, 0.26, { m: 'thwEdge', rot: [0, 90, 0] }); M.sph([l + 0.2, 0, z], r * 0.38, { m: 'cyan' }); }); }
  function choirShut(M) { // lying down, long axis x
    M.group('b', () => { M.cyl([-4.6, 0, 0], [2.6, 0, 0], 3.3, 0.9, { m: 'thwTeal' }); for (const x of [-3.2, 1.2]) M.tor([x, 0, 0], 3.3, 0.34, { m: 'thwBell', rot: [0, 90, 0] });
      ring(4, (c, s) => { M.cyl([-1, c * 2.4, s * 2.4], [-1, c * 3.7, s * 3.7], 1.0, 0.05, { m: 'black', sub: 1 }); }, 0.4); M.cyl([-2, 0, 0], [0, 0, 0], 2.7, 0.1, { m: 'cyan' }); });
    M.group('m', () => { M.cone([2.2, 0, 0], [4.8, 0, 0], 1.8, 3.4, { m: 'thwBell', clip: [[1, 0, 0, 4.9]] }); M.cone([3.2, 0, 0], [5.6, 0, 0], 1.0, 3.2, { m: 'black', sub: 1 }); M.sph([3.4, 0, 0], 1.0, { m: 'thwEdge' }); M.tor([4.7, 0, 0], 3.75, 0.3, { m: 'thwEdge', rot: [0, 90, 0] }); });
    M.group('legs', () => ring(3, (c, s) => { M.cap([-4.4, c * 3.6, s * 3.6], [2.0, c * 3.6, s * 3.6], 0.42, { m: 'steel' }); M.sph([-4.6, c * 3.6, s * 3.6], 0.75, { m: 'gun' }); }, 0.9));
  }
  function choirUp(M) {
    M.group('b', () => { M.cyl([0, 0, 4.2], [0, 0, 11.4], 3.0, 0.9, { m: 'thwTeal' }); for (const z of [5.4, 10.4]) M.tor([0, 0, z], 3.0, 0.34, { m: 'thwBell' }); M.cyl([0, 0, 6.5], [0, 0, 7.4], 3.12, 0.1, { m: 'cyan' });
      M.cyl([0, 0, 11.2], [0, 0, 12.6], 1.6, 0.3, { m: 'gun' }); M.cone([0, 0, 12.4], [0.3, 0, 19.0], 0.32, 0.16, { m: 'black' }); M.sph([0.3, 0, 19.0], 0.7, { m: 'cyan' }); });
    ring(3, (c, s, d, k) => { M.group('bell' + k, () => bell(M, d, 9.1, 2.5, 4.0, 10));
      M.group('leg' + k, () => { const a = d / D + 1.05, x = Math.cos(a), y = Math.sin(a); M.chain([[x * 2.6, y * 2.6, 5.6], [x * 5.0, y * 5.0, 4.6], [x * 6.6, y * 6.6, 0.4]], [0.6, 0.58, 0.45], { m: 'steel' }); M.sph([x * 6.7, y * 6.7, 0.5], 0.75, { m: 'gun' }); }); });
  }

  /* ---------- Pinions: a throwing knife shaped like a flight feather, blade forward (+x), middle at the origin ---------- */
  function knife(M) {
    M.group('blade', () => { M.ell([2.0, 0, 0], [7.4, 2.2, 2.0], { m: 'thwBlade', clip: flat(0.5) }); M.ell([2.2, 0, 0], [7.5, 2.4, 2.0], { m: 'thwEdge', clip: flat(0.2) });
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) M.box([-1.6 + i * 2.6, s * 2.25, 0], [0.95, 0.2, 1], 0.02, { m: 'black', sub: 1, rot: [0, 0, s * 34] }); // the barbs of the feather
      M.cap([-3.5, 0, 0.42], [7.6, 0, 0.12], 0.36, { m: 'gun' }); });
    M.group('grip', () => { M.cap([-8.2, 0, 0], [-3.6, 0, 0], 0.85, { m: 'gun' }); for (let i = 0; i < 4; i++) M.tor([-7.6 + i * 1.15, 0, 0], 0.85, 0.24, { m: 'red', rot: [0, 90, 0] }); M.tor([-9.9, 0, 0], 1.35, 0.42, { m: 'steel' });
      for (const s of [-1, 1]) M.box([-3.6, s * 1.4, 0], [0.5, 1.5, 0.45], 0.2, { m: 'steel', rot: [0, 0, s * 24] }); });
  }
  const lie = (M, f, z) => M.frame([0, 0, 0], [18, 0, 0], () => f(M), [0, 0, z]);
  /* cells, in the order js/05g-throwables.js reads them (THW25): name, how many yaws */
  const CELLS = [['sinkhole', 8, M => lie(M, q => sinkhole(q, 0), 4)], ['sinkOpen', 8, M => M.frame([0, 0, 0], [0, 24, 0], () => sinkhole(M, 2.1), [0, 0, 8])],
    ['thermite', 8, M => M.frame([0, 0, 3], [50, 20, 0], () => limpet(M, false), [0, 0, 1.6])], ['limpetOn', 4, M => limpet(M, true)],
    ['choir', 8, M => lie(M, choirShut, 3.9)], ['choirUp', 8, choirUp], ['knives', 16, M => M.move([0, 0, 2.6], () => knife(M))], ['knifeStuck', 4, M => M.frame([0, 0, 0], [0, 62, 0], () => knife(M), [0, 0, 8.7]), Math.PI / 4]];
  P25SETS['g-throwables'] = o => {
    const at = {}, L = []; for (const [id, n, b, a0] of CELLS) { at[id] = [L.length, n]; let m; const mod = () => m || (b(m = new P25Model(id)), m); for (let i = 0; i < n; i++) L.push([id, i / n * TAU + (a0 || 0), mod]); }
    return p25bakeAll([{ name: 'thw-kit', cells: L.length, model: i => L[i][2](), key: i => L[i][0], yaw: i => L[i][1], ppu: 8, meta: { at } }], o);
  };
})();
