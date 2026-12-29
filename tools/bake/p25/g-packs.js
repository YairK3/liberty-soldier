/* Gear pack "packs": three backpacks and their ground pickups. Bake (needs the soldier to cut them out behind him, and the kit's paints):
     node tools/bake/p25-run.mjs g-packs with=soldier,kit [only=kit-pack-cloakpack]     then  python3 tools/bake/p25-fit.py g-packs
   Atlases: kit-pack-cloakpack, kit-pack-rackpack, kit-pack-hoverpack (32 yaws, same frame as kit.js: front face at RIG25.back) and
   gpk-drop (the same three standing on the ground). demo=1 puts them on a stand-in body. */
'use strict';
(() => {
  const TAU = Math.PI * 2, B = RIG25.back;
  mat25('gpkInk', { col: '#33323f', rough: 0.34, metal: 0.35, det: 'plate', wear: 0.5, grime: 0.5 });
  mat25('gpkInk2', { col: '#4d4a60', rough: 0.3, metal: 0.4, det: 'plate', wear: 0.6, grime: 0.5 });
  mat25('gpkVio', { col: '#2a1c52', rough: 0.12, det: 'none', wear: 0, emis: [0.5, 0.26, 1.15] });
  mat25('gpkPrism', { col: '#8f7ad8', rough: 0.06, det: 'glass', wear: 0.2, grime: 0, emis: [0.2, 0.14, 0.5] });
  mat25('gpkRust', { col: '#6f4230', rough: 0.6, metal: 0.15, det: 'paint', wear: 1.6, grime: 0.9 });
  mat25('gpkTip', { col: '#c9481f', rough: 0.35, det: 'paint', wear: 0.3, grime: 0.2, emis: [0.16, 0.03, 0.0] });
  mat25('gpkPale', { col: '#aeb4b4', rough: 0.42, metal: 0.15, det: 'plate', wear: 1.1, grime: 0.7 });
  mat25('gpkPale2', { col: '#7f898d', rough: 0.45, metal: 0.2, det: 'plate', wear: 1.0, grime: 0.7 });
  mat25('gpkJet', { col: '#0c3040', rough: 0.2, det: 'none', wear: 0, emis: [0.25, 0.85, 1.15] });
  const bolt = (M, p, r = 0.35) => M.cyl([p[0] + 0.3, p[1], p[2]], [p[0] - 0.28, p[1], p[2]], r, 0.1, { m: 'steel' });
  const hose = (M, pts, r, m = 'black') => M.chain(pts, pts.map(() => r), { m, k: 0.1 });

  const PACK = {
    /* Mantle Cloak: a prism in a dark shell; overlapping mirror plates hang from the shoulders like folded wing cases */
    cloakpack(M) {
      M.group('core', () => { M.box([-10.2, 0, 36.4], [3.2, 4.8, 8.8], 1.8, { m: 'gpkInk' }); M.box([-10.6, 0, 46.2], [3.0, 6.2, 1.3], 0.7, { m: 'gpkInk2' });
        M.box([-13.6, 0, 37.6], [1.6, 2.7, 4.7], 0.9, { m: 'gun' }); M.box([-15.2, 0, 37.6], [0.7, 1.8, 3.8], 0.3, { m: 'black', sub: 1 }); });
      M.group('prism', () => { M.box([-14.4, 0, 37.6], [1.35, 1.35, 3.3], 0.15, { m: 'gpkPrism', rot: [0, 0, 45] }); M.sph([-14.6, 0, 42.6], 0.65, { m: 'gpkVio' }); for (const s of [-1, 1]) M.cap([-15.1, s * 2.5, 34], [-15.1, s * 2.5, 41.2], 0.26, { m: 'gpkVio' }); });
      for (const s of [-1, 1]) for (const [k, z, w] of [[0, 43.2, 0], [1, 37.8, 0.5], [2, 32.2, 1.1]]) M.group('leaf' + s + k, () => M.frame([-11.6, s * 6.6, z], [s * (14 + k * 7), 10 + k * 5, s * -14], () => {
        const y = s * 7.6; M.ell([-12.2 - w, y, z - 1.6], [1.15, 3.3 - k * 0.15, 5.6], { m: k === 1 ? 'gpkInk2' : 'gpkInk' }); M.ell([-13.0 - w, y, z - 1.8], [0.6, 2.2, 4.4], { m: 'gpkInk2' });
        M.cap([-13.5 - w, y, z + 0.6], [-13.1 - w, y, z - 5.2], 0.24, { m: 'gpkVio' }); }));
      M.group('foot', () => { M.box([-10.8, 0, 26.8], [2.6, 4.0, 1.5], 0.6, { m: 'gun' }); for (const y of [-2.6, -1.3, 0, 1.3, 2.6]) M.box([-13.5, y, 26.8], [0.2, 0.32, 0.9], 0.06, { m: 'black' });
        for (const s of [-1, 1]) hose(M, [[-12.6, s * 2.6, 28], [-14.4, s * 4.6, 28.6], [-13.4, s * 6.8, 31]], 0.5); });
      M.group('ant', () => { for (const s of [-1, 1]) { M.cyl([-10.4, s * 5.4, 47.0], [-10.4, s * 5.4, 48.3], 0.95, 0.25, { m: 'steel' }); M.sph([-10.4, s * 5.4, 48.6], 0.6, { m: 'gpkVio' }); } M.box([-13.7, 0, 46.2], [0.2, 3.4, 0.5], 0.1, { m: 'trim' }); });
    },
    /* Hornet Rack: a loader on the back, a four-tube block over each shoulder, open muzzles forward */
    rackpack(M) {
      M.group('loader', () => { M.box([-10.6, 0, 35.2], [3.6, 5.8, 7.4], 0.9, { m: 'kitOliveD', clip: [[-0.6, 0, 0.8, 7.0]] }); M.box([-14.5, 0, 34.4], [0.5, 3.9, 5.2], 0.3, { m: 'gpkRust' });
        for (const z of [30.8, 33.2, 35.6, 38.0]) M.box([-15.1, 0, z], [0.3, 3.0, 0.45], 0.1, { m: 'black' }); for (const y of [-4.6, 4.6]) for (const z of [29.6, 40]) bolt(M, [-14.4, y, z]);
        M.box([-10.6, 0, 26.6], [2.8, 4.6, 1.2], 0.4, { m: 'gun' }); });
      M.group('yoke', () => { M.cyl([-10.8, -11.4, 44.4], [-10.8, 11.4, 44.4], 1.35, 0.3, { m: 'steel' }); M.box([-10.8, 0, 43.6], [2.2, 3.4, 2.2], 0.6, { m: 'gun' }); M.box([-13.1, 0, 44.0], [0.25, 2.3, 0.6], 0.1, { m: 'trim' });
        M.cone([-11.4, 0, 45], [-12.4, 0, 53.4], 0.32, 0.18, { m: 'black' }); M.sph([-12.4, 0, 53.4], 0.5, { m: 'redL' }); });
      for (const s of [-1, 1]) { const y = s * 11.6, z = 50.0;
        M.group('arm' + s, () => { M.cap([-10.8, s * 10.4, 44.4], [-9.6, s * 11.4, 47.2], 1.2, { m: 'gun' }); hose(M, [[-13.4, s * 4.2, 41], [-15.8, s * 7.6, 43.4], [-14.6, s * 10.8, 47.4]], 0.6); });
        M.frame([-8, y, z], [0, -7, s * 2], () => {
          M.group('block' + s, () => { M.box([-7.6, y, z], [6.9, 4.7, 4.7], 0.7, { m: 'kitOlive' }); for (const x of [-12.4, -3.0]) M.box([x, y, z], [0.8, 5.0, 5.0], 0.4, { m: 'gun' });
            M.box([-7.7, y, z + 4.7], [2.8, 3.4, 0.25], 0.12, { m: 'gpkRust' }); M.box([-7.7, y + s * 4.75, z], [2.8, 0.25, 2.6], 0.12, { m: 'hazard' }); for (const x of [-9.4, -7.7, -6.0]) M.box([x, y + s * 4.95, z], [0.4, 0.15, 2.7], 0.04, { m: 'black', rot: [0, 30, 0] }); });
          M.group('tubes' + s, () => { for (const a of [-1, 1]) for (const b of [-1, 1]) { const Y = y + a * 2.25, Z = z + b * 2.25; M.cyl([-2.6, Y, Z], [0.4, Y, Z], 1.95, 0.2, { m: 'steel' }); M.cyl([-1.8, Y, Z], [2, Y, Z], 1.5, 0.05, { m: 'black', sub: 1 }); M.cone([-3.2, Y, Z], [-0.9, Y, Z], 1.35, 0.35, { m: 'gpkTip' });
            M.cyl([-14.9, Y, Z], [-13.6, Y, Z], 1.7, 0.2, { m: 'gun' }); M.cyl([-15.6, Y, Z], [-14.3, Y, Z], 1.15, 0.05, { m: 'black', sub: 1 }); } }); }); }
    },
    /* Heron Wing: a slim lift engine with two folded three-blade wings, a ring thruster under the root of each */
    hoverpack(M) {
      M.group('spine', () => { M.box([-10.0, 0, 37.0], [3.0, 3.9, 9.4], 1.4, { m: 'gpkPale2' }); M.box([-13.0, 0, 38.6], [1.0, 2.5, 6.4], 0.7, { m: 'gpkPale' }); M.box([-14.1, 0, 38.4], [0.4, 0.28, 5.0], 0.05, { m: 'gpkJet' }); M.box([-13.7, 0, 45.6], [0.5, 2.0, 0.5], 0.15, { m: 'trim' });
        M.cyl([-10.4, 0, 28.6], [-10.4, 0, 25.0], 2.6, 0.6, { m: 'gun' }); M.cyl([-10.4, 0, 24.4], [-10.4, 0, 26.6], 1.7, 0.1, { m: 'black', sub: 1 }); });
      for (const s of [-1, 1]) {
        M.group('hinge' + s, () => { M.cyl([-11.4, s * 3.6, 43.2], [-11.4, s * 6.8, 43.2], 2.1, 0.4, { m: 'gun' }); M.cyl([-11.4, s * 6.6, 43.2], [-11.4, s * 7.2, 43.2], 1.2, 0.2, { m: 'hazard' }); M.chain([[-11.4, s * 6.4, 43.2], [-13.6, s * 11.0, 47.4], [-16.6, s * 16.4, 47.8]], [1.35, 1.1, 0.6], { m: 'gpkPale2', k: 0.3 }); });
        for (const [k, a, L] of [[0, 24, 11.6], [1, 46, 11.2], [2, 66, 9.6]]) M.group('blade' + s + k, () => M.frame([-12.6, s * 9.4, 46.0], [s * -a, 0, s * -20], () => {
          const y0 = s * 9.4, x = -12.8 - k * 0.7; M.box([x, y0 + s * L / 2, 46], [0.42, L / 2 + 0.4, 1.95 - k * 0.15], 0.35, { m: k === 1 ? 'gpkPale2' : 'gpkPale', clip: [[0, s * 0.7, -0.72, L * 0.7 - 3.4 + 0]] });
          M.box([x - 0.42, y0 + s * L / 2, 47.4 - k * 0.15], [0.16, L / 2 - 0.6, 0.22], 0.06, { m: k === 0 ? 'trim' : 'black' }); }));
        M.group('ring' + s, () => { const p = [-12.6, s * 8.6, 35.0]; M.cap([-10.6, s * 3.4, 37.4], [p[0], p[1] - s * 2.6, p[2] + 1.0], 1.0, { m: 'gun' });
          M.tor(p, 3.0, 1.05, { m: 'gpkPale' }); M.tor([p[0], p[1], p[2] - 1.0], 2.75, 0.5, { m: 'gun' }); M.tor([p[0], p[1], p[2] - 0.2], 1.95, 0.28, { m: 'gpkJet' }); M.sph(p, 0.95, { m: 'steel' });
          for (let k = 0; k < 4; k++) { const a = k / 4 * TAU + 0.4; M.box([p[0] + Math.cos(a) * 1.7, p[1] + Math.sin(a) * 1.7, p[2] + 0.2], [1.4, 0.14, 0.6], 0.05, { m: 'steel', rot: [35, 0, a * 360 / TAU] }); }
          hose(M, [[-12.6, s * 2.2, 31.4], [-14.6, s * 5.0, 31.2], [-14.6, s * 7.4, 33.4]], 0.5, 'copper'); }); }
    },
  };
  const harness = M => M.group('harness', () => { for (const s of [-1, 1]) M.chain([[B - 0.6, s * 5.6, 44.4], [B + 1.4, s * 6.0, 46.4], [B + 4.8, s * 6.2, 47.2]], [0.75, 0.8, 0.7], { m: 'strap', k: 0.3 }); }); // last: see kit.js
  const META = { cloakpack: { core: [-15.2, 0, 37.6] }, rackpack: { tubes: [-1, 1].flatMap(s => [-1, 1].flatMap(b => [-1, 1].map(a => [1, +(s * 11.6 + a * 2.25).toFixed(2), +(51 + b * 2.25).toFixed(2)]))) }, hoverpack: { nozzles: [[-12.6, -8.6, 33.6], [-12.6, 8.6, 33.6], [-10.4, 0, 24.8]] } };
  function dummy(M) { M.L('body'); M.ell([-0.5, 0, 37], [6.4, 8.6, 9.6], { m: 'armour' }); M.sph([1.2, 0, 50.5], 6, { m: 'helmet' }); M.ell([5.6, 0, 50.5], [2, 4, 1.4], { m: 'visorHot' }); M.sph([-0.5, 10.6, 42], 4, { m: 'armour2', sym: 1 }); M.cone([0, 4.6, 26], [2, 4.8, 3], 4, 2.4, { m: 'trouser', sym: 1 }); }
  P25SETS['g-packs'] = o => { const n = +(o.n || 32), ids = Object.keys(PACK), sol = typeof P25SOL !== 'undefined' && !o.demo, specs = [];
    for (const id of ids) { let mm; const make = () => { const M = new P25Model('kit-pack-' + id); if (sol) { M.L('body'); P25SOL.body(M, 'rifle', 'm'); } else dummy(M); M.L('pack'); PACK[id](M); harness(M); return M; };
      specs.push({ name: 'kit-pack-' + id, cells: n, model: () => mm || (mm = make()), yaw: yaw25(n), vis: sol ? ['pack'] : ['pack', 'body'], occ: sol ? ['body'] : [], ctx: [], ppu: 6, meta: META[id] }); }
    const low = { cloakpack: -25.4, rackpack: -25.6, hoverpack: -24.2 }, drops = ids.map(id => { const M = new P25Model('gpk-' + id); M.frame([0, 0, 0], [0, 0, 0], () => PACK[id](M), [12, 0, low[id]]); return M; });
    specs.push({ name: 'gpk-drop', cells: ids.length, model: i => drops[i], key: i => 'k' + i, yaw: () => -Math.PI / 2 + 0.35, ppu: 6, meta: { order: ids } });
    return p25bakeAll(specs, o); };
})();
