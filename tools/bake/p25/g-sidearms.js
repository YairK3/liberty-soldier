/* Gear pack: sidearms, for the 2.5D view (js/05g-sidearms.js). Bake: node tools/bake/p25-run.mjs g-sidearms with=soldier,guns
   gun-flarepistol, gun-sawnoff: 32 yaws in the pistol pose, like guns.js (own frame: grip at the origin, bore along +x).
   sda-kit: hatchet flat (32 yaws, handle along x, edge to +y) and stuck in the ground (16), maul level (32), raised (16) and struck down (16),
   a burning flare (8). The origin of a held one is the hand. SDA25 in 05g holds the first cell of each. */
(() => {
  const S = [-1, 1], TAU = Math.PI * 2;
  mat25('sdaRed', { col: '#b23c1e', rough: 0.44, metal: 0.1, det: 'paint', wear: 0.8 });
  mat25('sdaHead', { col: '#5a6067', rough: 0.42, metal: 0.55, det: 'plate', wear: 1 });
  mat25('sdaFace', { col: '#9aa1a7', rough: 0.3, metal: 0.85, det: 'metal', wear: 1 });
  mat25('sdaCell', { col: '#4a2c08', rough: 0.2, det: 'none', wear: 0, emis: [1.0, 0.5, 0.1] });
  mat25('sdaAsh', { col: '#8a6238', rough: 0.55, det: 'leather', wear: 0.6 });
  mat25('sdaEdge', { col: '#e2e8ec', rough: 0.16, metal: 0.9, det: 'metal', wear: 0 });
  mat25('sdaBurn', { col: '#fff0d0', rough: 0.3, det: 'none', wear: 0, emis: [2.4, 1.3, 0.7] });

  const GUN = {};
  /* FP-1 Candle: a fat signal pistol, red tube on a drab frame, two spare flares in clips on its left side */
  GUN.flarepistol = { muzzle: [12.4, 0, 4.7], eject: null, build(M, k) {
    M.group('tube', () => { k.c(1.0, 11.4, 0, 4.7, 2.15, 0.2, 'sdaRed'); k.c(10.9, 12.4, 0, 4.7, 2.5, 0.3, 'gnDark'); k.c(0.4, 1.6, 0, 4.7, 2.4, 0.2, 'gnDark'); k.bore(12.4, 0, 4.7, 1.65); k.c(8.2, 9.0, 0, 4.7, 2.28, 0.1, 'gnWhite'); k.c(6.8, 7.6, 0, 4.7, 2.28, 0.1, 'gnWhite'); });
    M.group('frame', () => { k.ch(-3.4, 2.0, 1.7, 1.7, 6.3, 0.7, 0.3, 0.3, 'gnTan'); k.ch(1.2, 7.4, 1.3, 1.4, 3.1, 0, 0.4, 0.3, 'gnTan'); k.b(-2.8, 10.6, 0.4, 6.6, 7.2, 0.12, 'gnDark'); k.b(10.0, 10.8, 0.3, 7.0, 8.2, 0.1, 'gnYel'); M.cap([-3.2, 0, 5.4], [-4.7, 0, 7.4], 0.55, { m: 'steel' }); for (const s of S) { k.bolt(1.8, s, 1.7, 2.6, 0.5, 'steel'); k.bolt(-2, s, 1.7, 3.0); } });
    M.group('spare', () => { for (const z of [3.1, 5.6]) { k.c(2.6, 7.6, -3.1, z, 0.95, 0.15, 'sdaRed'); k.c(1.8, 2.8, -3.1, z, 1.02, 0.12, 'brass'); } k.b(4.6, 5.6, 0.55, 2.0, 6.7, 0.2, 'gnDark', { y: -3.0 }); });
    k.grip('gnTanD', { a: 16 }); k.guard(3.9, -0.2);
  } };
  /* SG-2 Docket: a double cut down to a hand's length. Wood grip and forend, brass-bound, yellow tape, two shells on the stock */
  GUN.sawnoff = { muzzle: [15.2, 0, 5.0], eject: null, build(M, k) {
    M.group('brl', () => { for (const s of S) { k.c(1.6, 15.0, s * 1.55, 5.0, 1.55, 0.12, 'gnBar'); k.c(14.1, 15.2, s * 1.55, 5.0, 1.75, 0.15, 'gnDark'); k.bore(15.2, s * 1.55, 5.0, 1.12, 3); } k.b(2, 14.4, 0.45, 5.9, 6.7, 0.12, 'gnDark'); k.b(13.6, 14.3, 0.3, 6.6, 7.5, 0.1, 'brass'); k.b(10.6, 12.2, 3.2, 3.3, 6.75, 0.6, 'gnYel'); });
    M.group('rec', () => { k.ch(-3.2, 2.4, 2.5, 1.8, 6.6, 1.0, 0.7, 0.3, 'gnRec'); k.ch(1.7, 2.5, 2.7, 1.9, 6.7, 1.0, 0.6, 0.15, 'brass'); for (const s of S) { M.cap([-2.2, s * 1.25, 6.2], [-3.6, s * 1.25, 8.0], 0.5, { m: 'steel' }); k.bolt(0.2, s, 2.5, 3.8, 0.55, 'brass'); } k.b(-1.4, 0.8, 0.45, 6.4, 7.2, 0.15, 'steel'); });
    M.group('fore', () => { k.ch(3.0, 9.8, 2.35, 1.5, 4.3, 0, 1.0, 0.4, 'gnWood'); for (const x of [4.4, 5.6, 6.8, 8.0]) for (const s of S) k.cut(x - 0.14, x + 0.14, s * 2.3 - 0.3, s * 2.3 + 0.3, 2, 4.1); });
    M.frame([-1, 0, 2.6], [0, 30, 0], () => M.group('grip', () => { M.cone([-1, 0, 2.6], [-1.4, 0, -4.0], 1.6, 1.95, { m: 'gnWood', k: 0.6 }); k.b(-3.3, 0.6, 1.75, -5.4, -4.2, 0.5, 'brass'); for (const z of [-2.8, -1.7, -0.6]) k.cut(-3.4, 1, 1.45, 2.2, z - 0.1, z + 0.1); }));
    k.guard(4.2, -0.5);
  } };
  const memo = {}, A = () => RIG25.pose.pistol.gun, at = v => v ? v.map((q, i) => +(q + A()[i]).toFixed(2)) : null;
  function gun(id) { if (memo[id]) return memo[id]; const M = new P25Model('gun-' + id); M.L('gun'); M.move(A(), () => GUN[id].build(M, P25GUN.kit(M))); P25SOL.body(M, 'pistol', 'm'); return memo[id] = M; }

  /* Breach Maul: a two-handed ram hammer. One flat striking face, one breaching wedge, a charge cell glowing between them. Head axis = y */
  function maul(M) {
    M.group('haft', () => { M.cyl([-11, 0, 0], [21, 0, 0], 1.15, 0.2, { m: 'gun' }); M.cyl([-10, 0, 0], [-1.5, 0, 0], 1.5, 0.35, { m: 'gnRub' }); M.cyl([3, 0, 0], [9.5, 0, 0], 1.5, 0.35, { m: 'gnRub' });
      for (const x of [-8.6, -6.6, -4.6, -2.6, 4.2, 6.2, 8.2]) M.tor([x, 0, 0], 1.45, 0.24, { m: 'gnTanD', rot: [0, 90, 0] }); M.sph([-11.4, 0, 0], 1.9, { m: 'steel' }); M.cyl([13.5, 0, 0], [17.6, 0, 0], 1.75, 0.3, { m: 'gnYel' }); });
    M.group('head', () => { M.box([21.3, 0, 0], [3.9, 5.2, 3.6], 0.9, { m: 'sdaHead' }); M.box([21.3, 4.8, 0], [4.2, 0.9, 3.9], 0.4, { m: 'gnYel' });
      M.box([21.3, 7.6, 0], [3.7, 2.2, 3.4], 0.6, { m: 'sdaHead' }); M.box([21.3, 10.0, 0], [4.5, 1.1, 4.2], 0.45, { m: 'sdaFace' });
      for (const s of S) for (const q of S) M.cyl([21.3 + s * 2.7, 9.6, q * 2.5], [21.3 + s * 2.7, 11.4, q * 2.5], 0.65, 0.2, { m: 'steel' });
      M.box([21.3, -6.4, 0], [2.8, 2.0, 2.6], 0.5, { m: 'sdaFace' }); M.cone([21.3, -7.8, 0], [21.3, -12.2, 0], 2.5, 0.5, { m: 'sdaFace' }); });
    M.group('cell', () => { for (const s of S) M.box([21.3, 0, s * 3.6], [2.0, 2.7, 0.45], 0.3, { m: 'sdaCell' }); M.box([25.2, 0, 0], [0.45, 2.7, 1.7], 0.3, { m: 'sdaCell' }); for (const y of [-1, 1]) for (const s of S) M.box([21.3, y, s * 3.9], [2.5, 0.35, 0.45], 0.15, { m: 'gun' }); M.box([18.9, 0, 3.6], [0.45, 3.8, 0.5], 0.2, { m: 'gun' }); });
  }
  /* Throwing Hatchet: ash handle with a red wrap, a bearded blade to +y and a hammer poll */
  function hatchet(M) {
    M.group('haft', () => { M.chain([[-8.5, -0.9, 0], [-4, 0, 0], [4, 0.2, 0], [10.4, 0, 0]], [1.05, 0.85, 0.85, 1.0], { m: 'sdaAsh' }); for (const x of [-6.6, -5.4, -4.2, -3.0]) M.tor([x, -0.4, 0], 0.95, 0.32, { m: 'sdaRed', rot: [0, 90, 0] }); });
    M.group('head', () => { M.box([9.4, 0, 0], [2.0, 1.9, 1.25], 0.3, { m: 'sdaHead' }); M.box([9.4, -2.4, 0], [1.5, 0.9, 1.15], 0.25, { m: 'sdaHead' });
      M.box([9.0, 4.4, 0], [5.4, 3.8, 0.8], 0.12, { m: 'sdaHead', clip: [[0.976, -0.217, 0, 2.7], [-0.838, -0.546, 0, 2.0]] }); M.box([9.0, 8.6, 0], [6.6, 1.2, 0.5], 0.2, { m: 'sdaEdge', clip: [[0.976, -0.217, 0, 3.7], [-0.838, -0.546, 0, 4.4]] }); M.box([9.0, 4.6, 0], [1.5, 1.2, 1.0], 0.3, { m: 'sdaRed' }); });
  }
  function flare(M) { M.frame([0, 0, 0], [0, -58, 0], () => M.group('f', () => { M.cyl([-0.5, 0, 0], [6.6, 0, 0], 1.35, 0.2, { m: 'sdaRed' }); M.cyl([5.8, 0, 0], [7.4, 0, 0], 1.55, 0.2, { m: 'gnDark' }); M.cyl([2.4, 0, 0], [3.4, 0, 0], 1.45, 0.05, { m: 'gnWhite' }); M.sph([7.9, 0, 0], 1.35, { m: 'sdaBurn' }); })); M.group('g', () => M.ell([0.4, 0, 0], [2.6, 2.4, 0.7], { m: 'black' })); }

  /* held ones are baked with the hand 36 up like the knife, the struck-down maul 20 up: nothing may dip under the ground */
  const at36 = (M, ry, rx, f, z = 36, x = 0) => M.move([x, 0, z], () => M.frame([0, 0, 0], [0, ry, 0], () => M.frame([0, 0, 0], [rx, 0, 0], () => f(M))));
  const CELLS = [['flat', 32, M => at36(M, 0, 0, hatchet)], ['stuck', 16, M => at36(M, 38, -90, hatchet, 10.5, -9)], ['maul', 32, M => at36(M, 0, 0, maul)],
    ['up', 16, M => at36(M, -118, 90, maul)], ['low', 16, M => at36(M, 22, -90, maul, 20)], ['flare', 8, flare]];
  P25SETS['g-sidearms'] = o => {
    const L = [], first = {}; for (const [id, n, b] of CELLS) { first[id] = L.length; let m; const mod = () => m || (b(m = new P25Model(id)), m); for (let i = 0; i < n; i++) L.push([id, i / n * TAU, mod]); }
    const n = +(o.n || 32);
    return p25bakeAll([...Object.keys(GUN).map(id => ({ name: 'gun-' + id, cells: n, yaw: yaw25(n), ppu: 6, ss: 2, dust: 0.12, layers: 'cnhgs', vis: ['gun'], get occ() { return gun(id).layers.body ? ['body'] : []; }, ctx: [], model: () => gun(id),
      meta: { pose: 'pistol', muzzle: at(GUN[id].muzzle), eject: at(GUN[id].eject), over: 0, angles: n } })),
      { name: 'sda-kit', cells: L.length, model: i => L[i][2](), key: i => L[i][0], yaw: i => L[i][1], ppu: 6, ss: 2, layers: 'cnhgs', meta: { first } }], o);
  };
})();
