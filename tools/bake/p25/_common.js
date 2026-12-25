/* Shared by every p25 model set: the material library (one palette, so all player gear looks like one army) and the set runner. */
'use strict';
// armour and cloth
mat25('armour', { col: '#868a7c', rough: 0.52, metal: 0.1, det: 'plate', wear: 0.8 });   // main painted composite plates (field grey)
mat25('armour2', { col: '#676b61', rough: 0.55, metal: 0.1, det: 'plate', wear: 0.7 });  // secondary plates
mat25('armourD', { col: '#34373a', rough: 0.55, metal: 0.2, det: 'plate', wear: 0.6 });  // dark plates, joints
mat25('helmet', { col: '#8b8f82', rough: 0.38, metal: 0.1, det: 'plate', wear: 0.7 });
mat25('trim', { col: '#d9a52c', rough: 0.5, metal: 0.05, det: 'plate', wear: 0.7, trim: 1 }); // the set colour
mat25('visor', { col: '#06202a', rough: 0.08, metal: 0.2, det: 'glass', wear: 0, emis: [0.02, 0.32, 0.45] });
mat25('visorHot', { col: '#0b3a48', rough: 0.1, det: 'glass', wear: 0, emis: [0.12, 0.8, 1.1] });
mat25('suit', { col: '#3a3d40', rough: 0.88, det: 'cloth', wear: 0.1 });                 // undersuit
mat25('trouser', { col: '#5b5843', rough: 0.92, det: 'cloth', wear: 0.1 });
mat25('canvas', { col: '#5e604c', rough: 0.92, det: 'cloth', wear: 0.15 });              // packs, pouches
mat25('canvasD', { col: '#484a3a', rough: 0.92, det: 'cloth', wear: 0.15 });
mat25('strap', { col: '#2c2d27', rough: 0.85, det: 'cloth', wear: 0.1 });
mat25('glove', { col: '#2d2d2c', rough: 0.65, det: 'leather', wear: 0.3 });
mat25('boot', { col: '#2b2927', rough: 0.62, det: 'leather', wear: 0.4 });
mat25('sole', { col: '#181818', rough: 0.95, det: 'rubber', wear: 0 });
mat25('cape', { col: '#434a3e', rough: 0.9, det: 'cloth', wear: 0 });
mat25('capeTrim', { col: '#b08a2c', rough: 0.9, det: 'cloth', wear: 0, trim: 1 });
// weapons and machines
mat25('gun', { col: '#3d4147', rough: 0.36, metal: 0.85, det: 'metal', wear: 0.9 });     // blued steel
mat25('steel', { col: '#8d939a', rough: 0.32, metal: 0.95, det: 'metal', wear: 0.6 });
mat25('poly', { col: '#2b2d30', rough: 0.65, det: 'poly', wear: 0.3 });
mat25('furn', { col: '#645d4b', rough: 0.68, det: 'poly', wear: 0.4 });                  // weapon furniture, drab
mat25('olive', { col: '#667048', rough: 0.55, metal: 0.15, det: 'paint', wear: 0.9 });   // painted machines
mat25('oliveD', { col: '#4c5538', rough: 0.6, metal: 0.15, det: 'paint', wear: 0.9 });
mat25('hazard', { col: '#d6a326', rough: 0.55, metal: 0.1, det: 'paint', wear: 0.9 });   // yellow machine paint
mat25('white', { col: '#c9c7bd', rough: 0.55, det: 'paint', wear: 0.8 });
mat25('red', { col: '#9a3022', rough: 0.55, det: 'paint', wear: 0.8 });
mat25('black', { col: '#1b1c1d', rough: 0.7, det: 'poly', wear: 0.2 });
mat25('brass', { col: '#b88f3e', rough: 0.3, metal: 0.9, det: 'metal', wear: 0.5 });
mat25('copper', { col: '#9a5f34', rough: 0.35, metal: 0.9, det: 'metal', wear: 0.5 });
mat25('tyre', { col: '#1f1f1f', rough: 0.95, det: 'rubber', wear: 0.1 });
mat25('concrete', { col: '#7b766d', rough: 0.95, det: 'concrete', wear: 0.6 });
mat25('glass', { col: '#0a1a20', rough: 0.06, metal: 0.2, det: 'glass', wear: 0 });
// lights
mat25('cyan', { col: '#0b3a48', rough: 0.2, det: 'none', wear: 0, emis: [0.15, 0.8, 1.05] });
mat25('blue', { col: '#0d2c4a', rough: 0.2, det: 'none', wear: 0, emis: [0.2, 0.55, 1.0] });
mat25('orange', { col: '#3a1806', rough: 0.3, det: 'none', wear: 0, emis: [1.1, 0.45, 0.1] });
mat25('amber', { col: '#4a3206', rough: 0.3, det: 'none', wear: 0, emis: [1.0, 0.65, 0.15] });
mat25('redL', { col: '#3a0806', rough: 0.3, det: 'none', wear: 0, emis: [1.0, 0.1, 0.05] });
mat25('greenL', { col: '#1a3a12', rough: 0.3, det: 'none', wear: 0, emis: [0.2, 0.95, 0.25] });

/* bake a list of atlas specs, honouring only=, ppu= (density scale), ss=, preview=1; returns { name: layout } */
async function p25bakeAll(specs, o) {
  const only = o.only ? o.only.split(',') : null, out = {};
  for (const s of specs) { if (only && !only.some(w => s.name.includes(w))) continue;
    const spec = Object.assign({}, s, { ppu: (s.ppu || 6) * +(o.ppu || 1), ss: +(o.ss || s.ss || 2) }), data = {};
    const lay = await p25atlas(spec, async (f, url) => { await __emit(f, url); if (o.preview) data[f] = url; });
    if (s.meta) lay.meta = s.meta; out[s.name] = lay; p25drop();
    if (o.preview) { const im = {}; for (const k of ['c', 'n', 'h', 's']) { const f = s.name + (k === 'c' ? '' : '-' + k) + '.webp'; if (data[f]) { im[k] = new Image(); im[k].src = data[f]; await im[k].decode(); } }
      const pick = o.pick ? o.pick.split(',').map(Number) : [0, 1, 2, 3, 4, 5].map(i => Math.floor(i * lay.n / 6)); await __emit('prev-' + s.name + '.png', p25sheet(lay, im, pick.filter(i => i < lay.n)).toDataURL('image/png')); } }
  return out;
}

/* ---------- the soldier's rig: the measurements every soldier-related set shares (world units, he faces +x, +y is his right) ----------
   He stands about 57 tall and 27 wide over the pauldrons. Upper body and legs are baked apart (he can run one way and aim another). */
const RIG25 = {
  hipZ: 25, hipY: 4.6, waistZ: 28, chest: [0, 0, 36.5], shoulder: [-0.5, 9.6, 42], neckZ: 45, head: [1.2, 0, 50], headR: 6,
  back: -7,            // x of the back plate: packs are modelled with their front face here, centred on z 37
  capeZ: 43.5,         // the cape hangs from the shoulders at this height, just behind the back plate
  /* poses: where a gun's own origin (the trigger hand's grip, bore along +x) sits, and where the support hand goes */
  pose: {
    rifle: { gun: [10.5, 5, 33.5], support: [21, 2.4, 33.5] },      // stock in the right shoulder
    heavy: { gun: [6.5, 9, 26.5], support: [18, 6.5, 28] },          // carried at the hip
    shoulder: { gun: [7, 9.6, 41], support: [15, 6, 41.5] },         // launcher tube over the right shoulder, bore axis 4.5 above the grip
    pistol: { gun: [19.5, 1.2, 37.5], support: [18.6, -0.6, 36.6] }, // both arms out
  },
};
/* yaw of cell i of n: 0 = east, then clockwise on screen (the same angles as the game's p.ang) */
const yaw25 = n => i => i / n * Math.PI * 2;
