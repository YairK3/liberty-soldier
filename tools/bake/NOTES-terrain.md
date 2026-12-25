# Terrain agent notes (paint2/terrain)

Scope: everything on the ground (ground tiles, pebbles, craters, scorch, lava, boulders, nest holes/web/sacs/eggs,
pools, maws, bones, stalks, creep, frost drifts/ice, ash basalt lanes/embers, hive tufts/resin/clumps) + GT.k cap.

## Done
- ground.js: 4096 px tiles (8 px/unit); pebbles 192 cells, craters 1024, scorch 512, lava + glow 1536.
- rocks.js: 16 rocks per biome, 768 px cells (4x4), nests 768 cells, webs 2048, sac, egg. PB updated in 07c.
- ground.js only=decor (pools, ice, drifts, basalt, tufts, resin, clumps, bones) and only=nestdeco (maw, tentacle strip,
  bulbs + stem, ember, ash creep + glow), all baked.
- js/07d-paint-terrain.js with hooks (see CLAUDE.md "Terrain, part 2"); GT.cap 4 in 07-art.
- Screenshots in /mnt/project-files/painted-art-2/terrain/ (shots script /tmp/terrain/shots.mjs, perf /tmp/terrain/perf.mjs).
- logic + smoke tests pass.

## Possible follow-ups
- Assets total ~29.5 MB (over the ~25 MB budget): nestweb-*.webp (2 MB each) could go to 1536 px; ground tiles q 0.74.
- Ice sheets read a bit bright and round; drifts are plain; fissures (dc.fiss) are not drawn on painted ground.

Previews: /tmp/preview/terrain/ (bakers write _prev*/_preview* into assets/painted: move them out, never commit them).

## Swarm installations, 2.5D (sites25.js)
- `node tools/bake/scenery.mjs sites25 only=wallx,wally,tower,gate,pods,mound prev=<dir> ss=2`, then `node tools/bake/sites25-table.mjs`.
  It loads `nests25.js` first and uses its shader, materials and shapes, so the sites match the hives.
- Cells: wallx 0-2 north, 3-5 south; wally 0-2 west, 3-5 east; tower NW NE SE SW; gate lean +x -x +y -y; pods alive, firing ×2, dead;
  mound 12 vent yaws, dead. About 3.7 MB in all.
