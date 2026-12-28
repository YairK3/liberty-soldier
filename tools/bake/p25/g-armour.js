/* Armour add-ons (js/05g-armour.js): one small atlas per set, drawn over the soldier's body, so the big body sheets stay shared by weight class.
   Bake: node tools/bake/p25-run.mjs g-armour with=soldier     arm-<id>: 32 yaws standing, 32 prone, 16 fallen (meta: prone, dead = first cell)
         node tools/bake/p25-run.mjs g-armtop with=soldier,g-armour     arm-<id>-top: 32 yaws from straight above + 32 prone, for the top-down soldier and the menu (rename arm-<id>-top-t.webp to arm-<id>-top-trim.webp; not fitted)
   Every part is cut by the soldier's own body (occ), so it can go over the body sprite and still hide behind head and arms.
   shoulders(M) builds in the body's frame, head(M) in the helmet's frame (its centre is 0,0,0, about 6 across). Materials with trim: 1 take the trim colour. */
'use strict';
(() => {
  const S = [-1, 1];
  mat25('agCloth', { col: '#454b5c', rough: 0.95, det: 'cloth', wear: 0 });
  mat25('agClothD', { col: '#2f3440', rough: 0.95, det: 'cloth', wear: 0 });
  mat25('agTrim', { col: '#d9a52c', rough: 0.5, metal: 0.05, det: 'plate', wear: 0.6, trim: 1 });
  mat25('agTrimC', { col: '#d9a52c', rough: 0.9, det: 'cloth', wear: 0, trim: 1 });
  mat25('agBlack', { col: '#1d2028', rough: 0.4, metal: 0.2, det: 'paint', wear: 0.6 });
  mat25('agWhite', { col: '#d6d5cd', rough: 0.55, det: 'paint', wear: 0.9, grime: 0.9 });
  mat25('agBone', { col: '#bdb7a4', rough: 0.55, metal: 0.05, det: 'plate', wear: 1.1, grime: 0.95 });
  mat25('agBoneD', { col: '#8b8677', rough: 0.6, det: 'plate', wear: 1, grime: 0.95 });
  mat25('agLeather', { col: '#6a4a30', rough: 0.7, det: 'leather', wear: 0.5 });
  mat25('agLeatherD', { col: '#4a3425', rough: 0.75, det: 'leather', wear: 0.4 });
  mat25('agHaz', { col: '#cf9a22', rough: 0.55, metal: 0.1, det: 'paint', wear: 1.1 });
  mat25('agParch', { col: '#d8c79a', rough: 0.95, det: 'cloth', wear: 0, grime: 0.7 });
  mat25('agInk', { col: '#5a4326', rough: 0.95, det: 'cloth', wear: 0 });
  mat25('agWax', { col: '#8e1420', rough: 0.35, det: 'none', wear: 0 });
  mat25('agChar', { col: '#34302e', rough: 0.75, metal: 0.15, det: 'plate', wear: 0.9, grime: 1 });
  mat25('agBrick', { col: '#5a4c43', rough: 0.7, metal: 0.1, det: 'plate', wear: 1.2, grime: 1 });
  mat25('agEmber', { col: '#5a1c06', rough: 0.4, det: 'none', wear: 0, emis: [1.5, 0.42, 0.05] });
  mat25('agLens', { col: '#1a1440', rough: 0.05, metal: 0.3, det: 'glass', wear: 0, emis: [0.28, 0.16, 0.8] });
  mat25('agGlass', { col: '#08222a', rough: 0.05, metal: 0.3, det: 'glass', wear: 0, emis: [0.05, 0.6, 0.5] });
  const cloth = (a, f = 1.5) => `${a.toFixed(2)}*(vnoise(P*0.45)-0.5)+${(a * 0.4).toFixed(2)}*sin(P.y*${f}+P.x*0.6+2.0*vnoise(P*0.3))`;

  const SET = {
    /* Magpie Rig: two-tone feather blades behind the left ear, goggles on the brow, a cable reel on the left shoulder, bulging loot bags */
    magpie: {
      wt: 'l',
      shoulders(M) {
        M.group('reel', () => { M.box([-1, -11.6, 46.6], [3.2, 2.4, 0.8], 0.4, { m: 'agBlack', rot: [14, 0, 0] });
          M.cyl([-1, -9.6, 50], [-1, -14.2, 48.9], 2.6, 0.3, { m: 'copper' }); for (const [y, z] of [[-9.4, 50.05], [-14.4, 48.85]]) M.cyl([-1, y, z], [-1, y - 0.9, z - 0.2], 3.9, 0.3, { m: 'agTrim' });
          M.cyl([-1, -15.1, 48.7], [-1, -16, 48.5], 1.2, 0.2, { m: 'steel' }); M.chain([[1.2, -12, 51.4], [5.4, -13.5, 49], [7, -14.6, 43]], [0.45, 0.45, 0.45], { m: 'steel' }); M.tor([7.1, -14.8, 41.6], 1.5, 0.5, { m: 'steel', rot: [90, 0, 0] }); });
        for (const s of S) M.group('bag' + s, () => { M.box([-2.2, s * 10.2, 25.8], [4.6, 3.4, 5.0], 2.0, { m: 'agLeather', disp: cloth(0.8) }); M.box([-2.2, s * 11.2, 29.6], [4.9, 3.1, 1.9], 1.1, { m: 'agLeatherD', rot: [s * -14, 0, 0] });
          M.box([-2.2, s * 13.9, 27.6], [1.0, 0.5, 2.4], 0.3, { m: 'agTrim' }); M.box([-5.2, s * 9.6, 32], [0.8, 0.8, 2.0], 0.3, { m: 'brass', rot: [s * 20, 20, 0] }); M.cap([1.0, s * 10.2, 30.5], [1.6, s * 10.8, 34], 0.8, { m: 'agBlack' }); });
        M.group('sash', () => { M.chain([[-3, -8.6, 46], [2.5, -7.6, 45], [6.8, -2.5, 40], [6.4, 4, 34], [2, 8.4, 30]], [1.1, 1.1, 1.1, 1.1, 1.1], { m: 'agLeatherD' }); for (const [x, y, z] of [[7.2, -4.2, 41.8], [7.6, -0.6, 38.3], [7.2, 2.8, 35.2]]) M.sph([x + 0.4, y, z], 1.15, { m: 'brass' }); });
      },
      head(M) {
        M.group('gog', () => { M.tor([0, 0, 2.6], 6.0, 0.7, { m: 'agLeatherD', rot: [0, -14, 0] }); for (const s of S) { M.cyl([4.3, s * 2.3, 3.7], [7.0, s * 2.6, 4.7], 2.0, 0.3, { m: 'brass' }); M.cyl([6.7, s * 2.55, 4.6], [7.25, s * 2.6, 4.8], 1.55, 0.1, { m: 'agLens' }); } });
        M.group('feath', () => { for (let i = 0; i < 4; i++) { const a = -8 + i * 17, L = 6.6 - i * 0.75; M.frame([-2.5, -5.6, 1.5], [i * -5, 24 + a, 12 + i * 6], () => { M.box([-2.5 - L, -5.9, 1.5], [L, 0.4, 1.75], 0.35, { m: i % 2 ? 'agWhite' : 'agBlack' }); M.box([-2.5 - L * 2 + 1.6, -5.95, 1.5], [1.7, 0.5, 1.6], 0.35, { m: 'agTrim' }); }); }
          M.cyl([-2.2, -4.6, 1.2], [-2.2, -6.9, 1.2], 2.2, 0.4, { m: 'agBlack' }); });
      },
    },
    /* Whisper Shroud: a deep hood with a drooping point and a ragged shoulder mantle */
    whisper: {
      wt: 'l',
      shoulders(M, lie) { // lying down: no folds (they are waves round the upright axis) and a thicker drape over the back
        const X = lie ? 3.2 : 0, fold = (n, am, ph = 0) => lie ? '0.35*sin(P.y*0.7)' : `${am.toFixed(2)}*sin(${n.toFixed(1)}*atan(P.y,P.x+1.2)+${ph.toFixed(1)})*smoothstep(48.0,37.0,P.z)`;
        M.group('mantle', () => {
          M.ell([-1.2, 0, 40.6], [10.6 + X, 18.2, 9.0], { m: 'agCloth', disp: fold(9, 0.75), clip: [[0, 0, -1, 0.6]] });
          M.ell([-1.2, 0, 39.6], [11.0 + X, 18.6, 8.4], { m: 'agClothD', disp: fold(9, 0.8, 0.8), clip: [[0, 0, 1, 0.9], [0, 0, -1, 4.2]] });
          M.ell([-1.2, 0, 40.4], [10.85 + X, 18.45, 8.9], { m: 'agTrimC', disp: fold(9, 0.75), clip: [[0, 0, 1, 0.3], [0, 0, -1, 0.7]] }); });
        if (!lie) for (const [x, y, z, r] of [[5.6, -11.5, 34.6, 14], [8.2, -4.6, 34.4, 4], [8.0, 5.2, 34.8, -6], [4.6, 12.4, 34.4, -16], [-7.4, 11.5, 34.6, 8], [-7.0, -11.5, 34.4, -8]]) M.group('rag', () => M.box([x, y, z], [0.9, 2.6, 3.2], 0.6, { m: 'agClothD', rot: [r, 0, y * 3] }));
        M.group('clasp', () => { M.cyl([8.6, 0.4, 42.8], [10.4, 0.4, 43.2], 1.9, 0.3, { m: 'steel' }); M.cyl([10.2, 0.4, 43.2], [10.7, 0.4, 43.3], 1.0, 0.1, { m: 'agGlass' }); });
      },
      head(M) {
        M.group('hood', () => { const o = { m: 'agCloth', disp: '0.28*sin(P.y*1.7+P.x*0.5)' };
          M.ell([-0.9, 0, 0.7], [7.9, 7.3, 7.8], { ...o, clip: [[1, 0, 0.12, 4.0]] }); M.ell([-3.4, 0, -4.4], [6.6, 7.8, 5.0], { ...o, k: 2.0 }); M.cone([-5.0, 0, 3.6], [-12.8, 0.8, -0.6], 4.3, 0.9, { ...o, k: 2.6 });
          M.cap([-6, 0, 7.2], [3.0, 0, 8.0], 0.45, { m: 'agClothD', k: 0.5 }); });
        M.group('rim', () => { M.tor([3.5, 0, 0.5], 6.6, 0.95, { m: 'agClothD', rot: [0, 84, 0] }); M.tor([2.4, 0, 0.6], 7.05, 0.5, { m: 'agTrimC', rot: [0, 84, 0] }); });
      },
    },
    /* Sapper Harness: a load-bearing exo frame, a big ram over the throwing arm, demolition blocks on the left shoulder, a rangefinder */
    sapper: {
      wt: 'm',
      shoulders(M) {
        for (const s of S) M.group('exo' + s, () => {
          M.chain([[-3.6, s * 9.4, 26.5], [-5.6, s * 12.4, 34], [-6.2, s * 13.8, 42.5], [-3.6, s * 14.4, 48.4], [1.2, s * 14.6, 48.6]], [1.15, 1.15, 1.25, 1.25, 1.1], { m: 'agHaz' });
          M.cyl([-1.0, s * 13.6, 45.0], [-1.0, s * 17.4, 45.0], 3.6, 0.5, { m: 'gun' }); M.cyl([-1.0, s * 17.0, 45.0], [-1.0, s * 18.2, 45.0], 2.5, 0.3, { m: 'agTrim' }); M.cyl([-1.0, s * 18.0, 45.0], [-1.0, s * 18.7, 45.0], 1.0, 0.2, { m: 'steel' });
          M.cyl([-3.6, s * 8.6, 26.5], [-3.6, s * 11.4, 26.5], 2.6, 0.4, { m: 'gun' }); });
        M.group('ram', () => { M.cyl([-9.5, 13.4, 50.4], [0.5, 14.2, 51.4], 2.3, 0.4, { m: 'agHaz' }); M.cyl([0.3, 14.2, 51.4], [6.4, 14.8, 50.0], 1.2, 0.2, { m: 'steel' }); M.sph([6.8, 14.8, 49.8], 1.8, { m: 'gun' }); M.cyl([-10.4, 13.3, 50.3], [-9.2, 13.4, 50.4], 2.7, 0.3, { m: 'gun' });
          for (const x of [-6.6, -3.6]) M.cyl([x - 0.6, 13.6, 50.7], [x + 0.6, 13.7, 50.8], 2.5, 0.2, { m: 'black' }); M.chain([[-9.8, 12.2, 52], [-10, 8, 52], [-8, 5, 47]], [0.5, 0.5, 0.5], { m: 'black' }); });
        M.group('blocks', () => { M.box([-1.6, -12.8, 49.0], [4.8, 3.8, 0.7], 0.3, { m: 'gun', rot: [8, 0, 0] }); for (const i of [-1, 0, 1]) { M.box([-1.6 + i * 3.1, -12.8, 51.6], [1.35, 3.4, 2.0], 0.35, { m: 'agParch', rot: [8, 0, 0] }); M.box([-1.6 + i * 3.1, -12.8, 51.7], [1.45, 0.7, 2.1], 0.2, { m: 'agTrim', rot: [8, 0, 0] }); }
          M.box([-1.6, -11.4, 53.8], [2.0, 1.2, 0.8], 0.2, { m: 'black', rot: [8, 0, 0] }); M.sph([-0.6, -11.4, 54.7], 0.55, { m: 'redL' }); M.chain([[-3.4, -11.6, 54], [-7.2, -9, 53], [-7.6, -7, 47]], [0.4, 0.4, 0.4], { m: 'red' }); });
      },
      head(M) {
        M.group('rf', () => { M.box([0.6, 0, 5.4], [2.2, 5.0, 0.9], 0.4, { m: 'gun' }); M.box([4.4, 3.4, 4.2], [2.6, 1.8, 1.7], 0.5, { m: 'agHaz' }); M.cyl([6.6, 3.4, 4.2], [8.4, 3.4, 4.1], 1.45, 0.2, { m: 'black' }); M.cyl([8.2, 3.4, 4.1], [8.7, 3.4, 4.1], 1.1, 0.1, { m: 'agGlass' });
          M.box([5.0, -2.6, 4.7], [1.0, 1.7, 0.9], 0.3, { m: 'gun' }); M.box([5.9, -2.6, 4.7], [0.3, 1.3, 0.55], 0.1, { m: 'amber' }); });
      },
    },
    /* Last Oath: a red crest worn ear to ear, wax-sealed oath papers on the shoulders, a lit reliquary */
    oathlast: {
      wt: 'm',
      shoulders(M) {
        for (const s of S) M.group('papers' + s, () => { for (const [x, z, l, r] of [[2.6, 39.2, 5.0, 6], [-1.2, 37.8, 6.4, -4], [-4.6, 39.8, 4.4, 9]]) { M.box([x, s * 16.4, z], [1.5, 0.28, l], 0.15, { m: 'agParch', rot: [s * -7, r, 0], disp: '0.5*sin(P.z*0.7+P.x)' }); for (const q of [0.35, 0.05, -0.25, -0.55]) M.box([x + 0.02, s * 16.75, z + l * q], [1.0, 0.25, 0.22], 0.08, { m: 'agInk', rot: [s * -7, r, 0], disp: '0.5*sin(P.z*0.7+P.x)' }); M.sph([x, s * 16.5, z + l - 0.6], 1.25, { m: 'agWax' }); }
          M.cyl([-5.8, s * 15.2, 45.2], [4.6, s * 15.2, 45.2], 0.8, 0.2, { m: 'brass' }); });
        M.group('lamp', () => { M.cyl([-1.0, -12.2, 47.2], [-1.0, -12.2, 48.4], 3.0, 0.3, { m: 'brass' }); M.cyl([-1.0, -12.2, 48.2], [-1.0, -12.2, 51.8], 1.7, 0.2, { m: 'amber' }); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.78; M.cap([-1 + Math.cos(a) * 2.4, -12.2 + Math.sin(a) * 2.4, 48], [-1 + Math.cos(a) * 2.2, -12.2 + Math.sin(a) * 2.2, 52], 0.42, { m: 'brass' }); }
          M.cone([-1.0, -12.2, 52.2], [-1.0, -12.2, 54.6], 2.7, 0.5, { m: 'brass' }); });
        M.group('chain', () => { M.chain([[4.4, -8.2, 44.4], [7.2, -4, 41.4], [7.9, 0.4, 40.4], [7.2, 4.6, 41.4], [4.4, 8.4, 44.4]], [0.5, 0.5, 0.5, 0.5, 0.5], { m: 'brass' }); M.cyl([7.6, 0.4, 38.8], [8.6, 0.4, 38.8], 1.9, 0.3, { m: 'agTrim' }); });
      },
      head(M) {
        M.group('crest', () => { M.cyl([-1.5, 0, 0.5], [1.1, 0, 0.5], 7.4, 0.4, { m: 'brass', clip: [[0, 0, -1, -1.4]] });
          M.cyl([-1.3, 0, 0.8], [0.9, 0, 0.8], 12.4, 0.7, { m: 'agTrimC', clip: [[0, 0, -1, -2.6]], disp: '0.45*sin(28.0*atan(P.y,P.z-50.8))*smoothstep(7.0,11.0,length(vec2(P.y,P.z-50.8)))' }); });
        M.group('brow', () => { M.box([5.2, 0, 3.6], [1.3, 3.8, 0.8], 0.35, { m: 'brass', rot: [0, -14, 0] }); M.box([6.7, 0, 1.4], [0.6, 0.55, 2.9], 0.25, { m: 'brass' }); });
      },
    },
    /* Rampart Shell: a notched gorget wall round the head and stacked slab shoulders */
    rampart: {
      wt: 'h',
      shoulders(M) {
        M.group('wall', () => { const W = (R, z0, z1, m, cl) => M.cyl([0.6, 0.3, z0], [0.6, 0.3, z1], R, 0.4, { m, clip: cl });
          W(12.2, 41.6, 50.2, 'agBone', [[-1, 0, 0, 1.6]]); M.cyl([0.6, 0.3, 40], [0.6, 0.3, 53], 9.7, 0.2, { m: 'agBoneD', sub: 1 });
          for (let i = -2; i <= 2; i++) { const a = i * 0.52; M.box([0.6 + Math.cos(a) * 11, 0.3 + Math.sin(a) * 11, 50.2], [2.2, 1.0, 1.7], 0.2, { m: 'agBoneD', sub: 1, rot: [0, 0, a * 57.3] }); } });
        M.group('band', () => { M.tor([0.6, 0.3, 45.2], 12.1, 0.75, { m: 'agTrim', clip: [[-1, 0, 0, 0.8]] }); for (const a of [-0.9, 0, 0.9]) M.sph([0.6 + Math.cos(a) * 12.4, 0.3 + Math.sin(a) * 12.4, 43], 0.7, { m: 'steel' }); });
        for (const s of S) M.group('slab' + s, () => { M.box([-1.0, s * 14.8, 47.4], [7.4, 4.8, 1.7], 0.7, { m: 'agBone', rot: [s * -16, 0, 0] }); M.box([-1.0, s * 18.0, 42.6], [6.7, 1.7, 4.0], 0.7, { m: 'agBone', rot: [s * -9, 0, 0] }); M.box([-1.0, s * 18.4, 36.6], [5.6, 1.4, 3.2], 0.6, { m: 'agBoneD', rot: [s * 5, 0, 0] });
          M.box([-1.0, s * 15.4, 49.1], [1.4, 4.4, 0.5], 0.2, { m: 'agTrim', rot: [s * -16, 0, 0] }); M.box([-1.0, s * 19.8, 42.8], [1.4, 0.5, 3.6], 0.2, { m: 'agTrim', rot: [s * -9, 0, 0] }); for (const x of [-6.4, 4.4]) { M.sph([x, s * 13.4, 49.6], 0.65, { m: 'steel' }); M.sph([x, s * 19.7, 44.4], 0.6, { m: 'steel' }); } });
      },
      head(M) { M.group('cap', () => { M.box([0.2, 0, 5.2], [5.0, 4.4, 1.7], 0.9, { m: 'agBone' }); M.box([0.0, 0, 6.8], [4.6, 0.9, 0.6], 0.3, { m: 'agTrim' }); M.box([5.6, 0, 3.4], [1.3, 4.6, 0.8], 0.4, { m: 'agBoneD' }); }); },
    },
    /* Cinder Plate: reactive bricks over a glowing bed on both shoulders, two hot stacks behind them */
    cinder: {
      wt: 'h',
      shoulders(M) {
        for (const s of S) { M.group('bed' + s, () => M.frame([-0.5, s * 13, 46], [s * -20, 0, 0], () => { M.box([-0.8, s * 13.2, 46.6], [6.4, 5.4, 1.0], 0.5, { m: 'agChar' }); M.box([-0.8, s * 13.2, 47.7], [5.7, 4.7, 0.4], 0.1, { m: 'agEmber' });
          for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) M.box([-4.9 + i * 4.1, s * (10.7 + j * 5.0), 48.6], [1.75, 2.15, 1.25], 0.35, { m: i === 1 && j === 1 ? 'agTrim' : 'agBrick', rot: [0, 0, (i * 7 + j * 5) % 4 - 1.5] }); }));
          M.group('low' + s, () => { M.box([-0.8, s * 19.0, 40.2], [5.4, 0.6, 3.6], 0.2, { m: 'agEmber', rot: [s * -6, 0, 0] }); for (const i of [-1, 0, 1]) M.box([-0.8 + i * 3.7, s * 19.7, 40.2], [1.55, 0.8, 3.2], 0.35, { m: 'agBrick', rot: [s * -6, 0, 0] }); });
          M.group('stack' + s, () => { M.cyl([-8.0, s * 11.4, 40], [-9.4, s * 11.9, 54.5], 2.0, 0.4, { m: 'agChar' }); M.cyl([-9.2, s * 11.85, 52.6], [-9.55, s * 11.95, 55.8], 2.6, 0.4, { m: 'gun' }); M.cyl([-9.4, s * 11.9, 54.6], [-9.7, s * 12, 57], 1.8, 0.1, { m: 'black', sub: 1 }); M.cyl([-9.35, s * 11.9, 54.0], [-9.45, s * 11.9, 54.9], 1.85, 0.1, { m: 'agEmber' }); for (const z of [44, 47.4]) M.cyl([-8.4 - (z - 44) * 0.1, s * 11.6, z], [-8.5 - (z - 44) * 0.1, s * 11.6, z + 1.1], 2.4, 0.2, { m: 'agTrim' }); }); }
        M.group('gorg', () => { M.box([6.2, 0.2, 43.4], [1.2, 5.6, 1.9], 0.6, { m: 'agChar', rot: [0, -20, 0] }); for (const i of [-1, 0, 1]) M.box([7.4, 0.2 + i * 3.4, 43.6], [0.4, 1.0, 0.6], 0.1, { m: 'agEmber', rot: [0, -20, 0] }); });
      },
      head(M) { M.group('hb', () => { M.box([-1.2, 0, 5.3], [4.6, 3.4, 0.9], 0.4, { m: 'agEmber' }); for (const i of [-1, 0, 1]) for (const s of S) M.box([-1.2 + i * 3.1, s * 1.85, 6.0], [1.35, 1.6, 1.1], 0.35, { m: 'agBrick' }); }); },
    },
  };
  window.P25ARM = SET;
  const HEAD = [2.0, 0.6, 50];
  const stand = (M, id) => { const D = SET[id]; M.L('body'); P25SOL.body(M, 'rifle', D.wt); M.L('add'); D.shoulders(M); M.frame([0, 0, 0], [0, 0, 0], () => D.head(M), HEAD); return M; };
  const prone = (M, id) => { const D = SET[id]; P25SOL.prone(M, D.wt); M.L('add'); M.frame([0, 0, 0], [0, 86, 0], () => { D.shoulders(M, true); M.frame([0, 0, 0], [0, -62, 0], () => D.head(M), [-0.6, 0.4, 50]); }, [-30, 0, 6.4]); return M; };
  const dead = (M, id) => { const D = SET[id]; P25SOL.dead(M, D.wt); M.L('add'); M.frame([0, 0, 0], [0, 88, 6], () => { D.shoulders(M, true); M.frame([0, 0, 46], [10, 0, 58], () => M.frame([0, 0, 0], [0, -8, 0], () => D.head(M), [-0.8, 0, 50])); }, [-28, 0, 6.2]); return M; };
  const TAU = Math.PI * 2;
  function memo(id) { const C = {}, F = { stand, prone, dead }; return k => C[k] || (C[k] = F[k](new P25Model('arm-' + id + k), id)); }
  P25SETS['g-armour'] = o => p25bakeAll(Object.keys(SET).map(id => { const m = memo(id), kind = i => i < 32 ? 'stand' : i < 64 ? 'prone' : 'dead', n = +(o.n || 80);
    return { name: 'arm-' + id, cells: n, model: i => m(kind(i)), key: kind, yaw: i => i < 64 ? (i % 32) / 32 * TAU : (i - 64) / 16 * TAU, vis: o.demo ? ['add', 'body'] : ['add'], occ: o.demo ? [] : ['body'], ppu: 4.5, dust: 0.2, layers: 'cnhgt', meta: { prone: 32, dead: 64 } }; }), o);
  P25SETS['g-armtop'] = o => p25bakeAll(Object.keys(SET).map(id => { const m = memo(id); return { name: 'arm-' + id + '-top', cells: 64, model: i => m(i < 32 ? 'stand' : 'prone'), key: i => i < 32 ? 'stand' : 'prone', yaw: i => (i % 32) / 32 * TAU, vis: ['add'], occ: ['body'], ppu: 5.5, pitch: 90, sun: [-0.5, -0.5, 0.71], dust: 0.2, layers: 'ct', meta: { prone: 32 } }; }), o);
})();
