# Terrain agent notes (paint2/terrain)

Scope: everything on the ground (ground tiles, pebbles, craters, scorch, lava, boulders, nest holes/web/sacs/eggs,
pools, maws, bones, stalks, creep, frost drifts/ice, ash basalt lanes/embers, hive tufts/resin/clumps) + GT.k cap.

## Done
- ground.js: 4096 px tiles per biome (8 px/unit), baked (ground-*.webp ~3 MB each).
- ground.js: pebbles (cell 192), craters (1024), scorch (512), lava + glow (1536) re-baked at 2x. PB.peb.cell = 192 in 07c.
- rocks.js upgraded to CELL 768, 4x4 = 16 rocks per biome (baking).

## Left / in progress
- bake rocks/nest/web/sac, update PB.rock / PB.nest (cell 768, 16 rocks) in 07c.
- decor bake (ground.js only=decor) + js/07d-paint-terrain.js hooks in bakeGroundTile (pools, ice, drifts, basalt lanes,
  tufts, resin, clumps, bones, embers).
- maws, stalks, sacs, ash creep painted.
- GT.k cap 2.5 -> 4.
- screenshots, tests, CLAUDE.md paragraph.

Previews: /tmp/preview/terrain/ (bakers write _prev*/_preview* into assets/painted: move them out, never commit them).
