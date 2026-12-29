# Breaking scenery (2.5D only): js/07u-break25.js

A firefight changes the place: rocks crack and break, trees snap or burn, plants are flattened, each planet scars in its own way. Top-down never
calls into it. Test: `node tests/break25.mjs`. Pictures: `node tools/shots/break25.mjs <out> levels=1,2,3 hour=13 zoom=1.5 case=rocks,fire,ice,column,lava`.

## What breaks
- Blasts reach it from `explode()` (`brk25Blast`, only queued) and are handled in `brk25Tick` (from `updateEffects`), so nothing leaves the grid while somebody walks it.
- Rocks react to blasts of radius 45 and damage 100 or more (grenades, rockets, shells, charges; not flak): up to r 28 break at once, up to 46 after 2 hits, up to 60 after 3,
  larger ones only crack and shed pieces. A blast of r >= 90 counts double, r >= 250 breaks anything that can break. `rk.b25` = its state. `rk.mark25` (landmarks) never breaks.
- `brk25Remove` takes a rock out of `w.rocks`, `w.grid`, the 2.5D flow field (`h25FlowDug`) and wakes resting bodies. That is the only rule it changes: walking, shots, sight, cover and navigation all read those.
- Trees fall away from the blast and stay as a stump and a trunk; fire (`G.fires`, the flamethrower, firestorm blasts) sets them alight for 5 to 8 s, then they fall charred. Toadstools and resin burst in their own colour
  and leave a dusting of spores. Hive ferns are flattened or burnt. Brutes, chargers, titans, Tithe heavies, walkers and rovers do the same to whatever they walk through (near the camera only).
- Scars (`addScar` with `k: 25, b25`): `earth` (soil thrown over snow), `melt` (snow gone, wet ground), `char` (burnt moss, smoulders for a while), `spore`. Blasts by a lava crack throw glowing drops.

## How it is drawn
- Pieces are cut from the rock's own sprite: `brk25Shards` = a jagged Voronoi pattern, fixed by the rock's seed. The cracked look (`brk25Crack`, at most 10 canvases) uses the same pieces, so what flies off is what is missing.
- Live pools: 240 stones and shards, 70 falling trees, 10 burning trees, 26 smouldering patches. Whatever comes to rest is handed to the ground tiles: stones as litter (max 900), trunks and stumps in `B.done` (max 900), so a wrecked field costs nothing per frame.
- No sheets of its own: it reuses the planet's rocks, litter and trees.
- Own random stream (`B.rnd`); `Math.random` is swapped for it while the shared effect helpers run, so the game's order of random numbers is the same. All state hangs on `w.brk25`; a restarted mission has a new world.
