# Tithe painted art (agent "tithe") — notes

Baker: `tools/bake/tithe.js` (analytic height primitives per unit, rendered per angle in workers, lit in screen space).
Bake: `node tools/bake/run.mjs tithe parts=<list>`; each run writes `assets/painted/tithe-<parts>.json` (layout manifest);
move `_preview-*.png` from assets/painted to /tmp/preview/tithe/ after every run.

## Done (baked)
- bailiff, shear (2 frames: rest, hot), assessor, prime, levy, lien: body 32 angles (8 cols), glow, legs/treads (16 angles x frames,
  16 cols), ground shadow (32 angles), wreck (16 angles) + wreck glow. prime reuses assessor legs/wreck.
- ship (Collector, 32 angles + glow + shadow), fab live/dead (1 image each, shadow baked in) + glow, vent (16 angles x 4 states:
  closed, half, open, dead), rocket, fabpad (concrete octagon 2048 px for 360 units).

## Runtime (done)
- js/07g-paint-tithe.js (PTI layouts, hooks listed in CLAUDE.md "Painted art"), hooks in 04f-machines (drawMachine, drawMachWreck,
  drawFab, drawMachAir), 08-fx renderLighting (paintGlowTithe), 07-art creep alpha (`n.padP`), index.html FILES.
- Screenshot harness: /tmp/tithe/shots.mjs (scenes squad, fab, drop, wrecks, night; ANG0=1 freezes all units at angle 0).
- logic + smoke tests pass.

## Possible follow-ups
- Wrecks are quite dark (charred); bailiff brass reads a bit yellow; pad slab joints still read as a grid.
- Shear wreck's thrown blades are clipped at the cell edge (world 58).
