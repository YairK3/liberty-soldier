/* The Tithe's shared look (2.5D bakes): one palette for its troops and its bases. Load it with with=_tithe (p25-run.mjs).
   Slate-blue steel plates for machines, grey-green plates for buildings and ships, brass edges and engraved ledger plaques going green,
   yellow and black hazard bands, rust runs, red sensor slits, amber furnace light. */
'use strict';
mat25('tiHull', { col: '#66717c', rough: 0.42, metal: 0.45, det: 'paint', wear: 1.0, grime: 0.7 });    // unit armour: slate-blue steel
mat25('tiHullD', { col: '#3a424b', rough: 0.48, metal: 0.45, det: 'paint', wear: 0.9, grime: 0.7 });   // shadowed plates, shrouds, buttress caps
mat25('tiHullL', { col: '#939ea8', rough: 0.36, metal: 0.5, det: 'paint', wear: 0.9, grime: 0.6 });    // front plates, visor frames
mat25('tiBase', { col: '#646a5b', rough: 0.55, metal: 0.25, det: 'paint', wear: 1.0, grime: 0.8 });    // buildings, the Collector: grey-green
mat25('tiBaseD', { col: '#43483f', rough: 0.6, metal: 0.25, det: 'paint', wear: 0.9, grime: 0.8 });
mat25('tiGun', { col: '#3c4046', rough: 0.35, metal: 0.85, det: 'metal', wear: 0.9 });                 // barrels, joints, pistons housings
mat25('tiSteel', { col: '#a4abb2', rough: 0.3, metal: 0.95, det: 'metal', wear: 0.5 });                // bare rods, blades, worn rims
mat25('tiBrass', { col: '#b58a35', rough: 0.4, metal: 0.8, det: 'metal', wear: 0.7, grime: 0.9 });     // plate edges, ledger plaques
mat25('tiVerd', { col: '#5d8a72', rough: 0.8, metal: 0.2, det: 'metal', wear: 0.2 });                  // brass gone green
mat25('tiHaz', { col: '#d8b022', rough: 0.55, metal: 0.1, det: 'paint', wear: 1.0, grime: 0.8 });      // hazard yellow
mat25('tiInk', { col: '#1a1b1c', rough: 0.65, metal: 0.1, det: 'paint', wear: 0.6 });                  // hazard black, sockets
mat25('tiRed', { col: '#a2321f', rough: 0.5, metal: 0.1, det: 'paint', wear: 1.0 });                   // the Tithe's red bands
mat25('tiRust', { col: '#74421f', rough: 0.9, metal: 0.3, det: 'metal', wear: 0.3 });
mat25('tiRub', { col: '#242424', rough: 0.9, det: 'rubber', wear: 0.1 });                              // hoses, treads
mat25('tiBore', { col: '#070707', rough: 1, det: 'none', wear: 0, grime: 0 });
mat25('tiChar', { col: '#262321', rough: 0.95, metal: 0.2, det: 'concrete', wear: 0.3 });              // burnt out
mat25('tiEye', { col: '#3a0806', rough: 0.15, det: 'none', wear: 0, emis: [1.15, 0.16, 0.07] });       // red sensors
mat25('tiCore', { col: '#4a2206', rough: 0.3, det: 'none', wear: 0, emis: [1.15, 0.55, 0.14] });       // reactor cores, furnaces
mat25('tiLamp', { col: '#4a3206', rough: 0.3, det: 'none', wear: 0, emis: [1.0, 0.7, 0.22] });         // amber lamps
mat25('tiEmber', { col: '#2a0e06', rough: 0.9, det: 'concrete', wear: 0, emis: [0.75, 0.2, 0.04] });   // coals in a wreck
