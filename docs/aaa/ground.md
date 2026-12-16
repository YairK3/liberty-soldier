# AAA pass: ground

Branch `aaa/ground`. The terrain surface of all three biomes is now built from photo-scanned CC0 materials, relit offline with
the game's top-left sun and blended per planet by a world-space splat. Everything static is still baked into the ground tiles
(`GT`), so the per-frame cost is unchanged.

## What changed
- **Layered materials.** Each biome has a base material and three more (512 world units each, 2048 px), plus one or two
  256-unit materials for the 06e terrain patches:
  - Hive: cracked dry clay (base), red-brown soil, gravel and scree, dark damp soil, wet mud with puddles, shallow water.
  - Ash: volcanic grit (base), drifts of fine ash, basalt slabs, cinders and scree, wet ash mud.
  - Frost: wind-packed snow (base), exposed ice, frozen gravel with snow in the hollows, dark rock, deep powder snow.
- **World-space splat** (`gkWorld`, 8 world units per cell, own hash noise seeded by the level, never `genWorld`'s RNG): a macro
  height field and one weight map per layer. Rules tie the materials to the world: scree and darker soil round rocks (snow
  tails downwind of rocks on Frost, ash tails on Ash), trampled dark ground round nests, compacted cleared ground at the start,
  the extraction pad and the uplinks, basalt/scorch along lava fissures and the old basalt lanes, damp ground round pools,
  ice on the frost ice sheets, bare snow where the drifts lie.
- **Blend by height.** Each layer has a blend-height mask (`gm-<biome>-<i>m`); alpha = (weight + mask) ^ 32, so a soft weight
  becomes a crisp edge that follows the material's own relief (stones poke through, soil fills the gaps).
- **Macro relief.** The height field is shaded with the sun (overlay) so slopes and hollows read at screen scale and no
  512-unit repeat shows.
- **Terrain patches (06e).** Mud, shallow water and deep snow are materials of the same splat, with their edge on the gameplay
  edge (`inPatch`): ponds have a smooth shoreline, a muddy shore and damp soil beyond, plus baked reeds (`bakeReeds`).
- **Craters.** `crater2-<biome>-<0..2>`: a height field (bowl, uneven raised rim, slump gullies, ejecta rays) carrying real
  gravel, lit and self-shadowed; the rim's cast shadow is kept as dark alpha. Used for world craters and blast scars.
- **Fissures** (the "lava cracks"). `crackJag` now meanders like a fracture instead of zig-zagging; `gkCrackShape` gives it
  a width (narrow seams opening into pockets, tapering branches). Baked: stained shoulders, lit far lip, the opening with
  its sun-facing wall and dark depth, a dim hot floor in the pockets. Live: only the pockets glow, added, breathing.
  Per biome: lava (Ash), a dull sulphur seep (Hive), a blue-ice crevasse (Frost).
- **Palette values** (`PALETTES`, values only): `crack` on Hive and Frost and `pool[3]` (the pool light/glow colour) on all
  three are much dimmer, because 08-fx strokes the whole crack and draws a disc on every pool with them (the neon ribbons
  and blobs of the baseline). The fissure's own colours now live in `GK_CRACK`.
- **Pebbles** follow the materials (`gkPebble`): dense on scree, sparse elsewhere, none on water, mud or deep snow.
- Removed (superseded, about 15 MB): `ground-<biome>.webp`, `lava-*`, `lavaglow-*`, `ice-*`, `drift-*`, `basalt.webp`,
  `crater-<biome>-*`. Their painted hooks are gone; without the `gm-*` images the game falls back to the procedural ground.

## Code
- `js/07k-ground.js` (all new): `GK`, `gkGround(b)` (the `PT` object `paintGround` returns, flagged `gk`), `gkLayer(b, i)`,
  `gkWorld(w)` (macro fields; about 0.5 s once per planet), `gkTileJob(g, w, PT, x0, y0, size, k)` + `gkTileStep(J)` (composite
  one tile as a job: each step does one masked layer, the last step the relief; `gkTile` runs a job to the end),
  `gkWeight(w, li, x, y)`, `gkPebble(w, x, y)`, `GK_N` (layers per biome), `GK_SOFT` (how far each mask moves its edge),
  fissures: `GK_CRACK`, `gkCrackShape(cr)`, `gkCrackPoly`, `gkCrackBake(g, w, cr)`, `gkCrackLive(w, cr)`.
- `js/07-art.js`: `bakeGroundTile` calls `gkTile` first (`GKT`); when it ran, the old pattern/macro/haze fill and the biome
  multiply are skipped. The crack block is one call to `gkCrackBake`; pebbles ask `gkPebble`; `bakeTerrain` gets `GKT`.
  `drawGround`: live cracks are `gkCrackLive`. Tiles bake as jobs (see Tile scheduling below).
  `crackJag` rewritten (still pure, cached in `cr.jag`; 08-fx uses it for the crack light).
- `js/07c-painted.js`: `paintGround` returns `gkGround(b)`; `paintCrater` draws `crater2-*`; `gm`/`crater2` added to the
  tile-refresh and biome-retire patterns.
- `js/07d-paint-terrain.js`: the `terrain` paint set lists the `gm-*` and `crater2-*` files; `paintDecoLow` only draws
  embers now; drifts left `paintDecoHigh`.
- `js/06e-terrain.js`: `bakeTerrain(g, w, near, lay)` skips its flat mud/water/snow shapes when `lay` is set and calls
  `bakeReeds`. Cryo vents are unchanged.
- `js/02-data.js`: `crack` (Hive, Frost, Ash slightly) and `pool[3]` values.

## Bake
```
python3 tools/bake/ground_fetch.py                 # once: ~170 MB of Poly Haven 2k maps into /tmp/aaa/ground/src (not committed)
python3 tools/bake/ground2.py what=mats,craters    # everything (about 8 minutes); needs numpy, scipy, Pillow
python3 tools/bake/ground2.py what=mats only=frost-1,frost-4 prev=/tmp/prev   # single materials, with JPG previews
```
Deterministic (seeded numpy RNG). `synth()` re-tiles each scan into a non-repeating seamless sheet (warped Voronoi cells
reading the source at random offsets, height-aware seams); `relight()` = albedo x (cool ambient x AO + warm sun x N.L x cast
shadow) + specular. Ice, shallow water and powder snow are procedural (`proc_ice`, `proc_water`, `proc_powder`).
`tools/bake/ground.js` still bakes pools, tufts, resin, clumps, bones and the nest decor; its ground, lava, ice, drift,
basalt and crater outputs are no longer used.

## Cost
- Download: `gm-*` and `crater2-*` about 19 MB for the three biomes (about 6.5 MB needed per biome); 15 MB of old files removed.
- Decoded per biome: four 2048 px sheets + half-size copies at low density + three 1024 px masks (twice: image and alpha
  canvas) + the small patch sheets: about 110 MB. The old 4096 px ground sheet (64 MB + mip) is gone.
- Tile bake: 15-35 ms per tile in headless software rendering on the busy build machine (most of it the layer composites).
  That is why the cold-tile budget went from 3 to 2 per frame. Per-frame drawing is unchanged (tiles + one path fill per
  visible fissure).

## Tile scheduling (fps pass, 2026-12-16)
- `bakeGroundTile(w, tx, ty)` = `bakeTileJob(w, tx, ty, cv)` + `bakeTileStep(J)` until done; `bakeTileRest(J)` is the old
  remainder (decor, rocks, terrain, scars). `GT.job` holds the one tile in progress, so a 15-35 ms bake is spread over
  several frames instead of landing in one.
- `drawGround` keeps a smoothed camera velocity (`GT.vx/vy`) and prefetches the tiles the camera is about to need (view +
  margin, shifted up to 512 units ahead). Order: a visible missing tile (nearest the centre; a bare-pattern quadrant shows
  meanwhile), then a tile ahead when there is time, then a visible tile that is stale or at the wrong density (it is rebuilt
  into a spare canvas and swapped in, so it never flashes). Budget per frame: 7 ms while a visible tile is missing (4 when
  auto quality is lowered), else 3 (1.5); the cost of a step is tracked in `GT.stepMs`. The very first view still bakes
  at once.
- `gtStaleAll()` marks every tile (and the job) stale instead of dropping them; images that finish loading call it.
- `GT_SOFT` (software rasteriser detected through WebGL's renderer string): tile canvases get `willReadFrequently` and each
  step is flushed with a 1-pixel read, so deferred raster cost stays inside the step that caused it.
- Decor images (`PAINT_BM` in 07c: pools, craters, bones, pebbles, clumps, resin, tufts, embers, scorch, the 4th/5th ground
  layers and masks) are converted to decoded `ImageBitmap`s on load (`im.bm`, returned by `pimg`), which removes the
  20-30 ms first-draw decode when they first enter a tile.

## Known gaps
- 08-fx still strokes the whole fissure line into the light and glow maps; I only dimmed the colours it uses. The lighting
  owner could switch it to `cr.gkGlow` (a `Path2D` of the hot pockets) for a glow that matches the pockets exactly.
- Pools, tufts, resin, clumps and bones are the earlier painted sprites, unchanged.
- `drawOutside` (map edge) is unchanged.
- Low graphics uses the same tiles (nothing here depends on `fxOn()`).

## Suggested CHANGELOG lines
- The ground of every planet is rebuilt from photo-scanned soil, rock, ash, snow and ice, with scree round boulders,
  trampled earth round nests and cleared ground at landing pads.
- Craters now have real depth, lava runs in fissures with glowing pockets, and ponds, mud and deep snow look like what they are.
- The Frost world is a cold, pale snowfield with dark ice instead of a blue cartoon.
