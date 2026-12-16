# AAA pass: scenery (rocks, nests, set dressing)

Branch `aaa/scenery`. Status: finished and tested; "Known gaps" lists what is left.

## What changed
- **Rocks** are scanned Poly Haven boulders (CC0) rendered top-down by a new WebGL G-buffer baker and lit in JS with the shared
  top-left sun, exact height-field shadows and horizon AO. 16 boulders + 8 large outcrops per biome (rocks with `rk.r >= 60` use the
  outcrops); each shape is clustered and radially warped so its footprint follows the collision circle `rk.r` within a few percent
  (fit numbers in `assets/painted/rocks.json`). Odd seeds are mirrored across the sun diagonal, doubling the silhouettes.
  Hive = layered sandstone with moss and lichen, Ash = basalt and obsidian with deep fissures, Frost = granite under a snow load.
- Each rock has two layers: the **body** (drawn live, over units) and a **base** (scree skirt, satellite stones, snow banks, contact AO
  and a long soft cast shadow as black alpha) stamped into the ground tiles, so it costs nothing per frame and lies under units.
  Bodies are plain sprites in the world pass, so the runtime light map still multiplies them.
- Ash fissure glow is a separate half-size atlas added live and into the glow map, only on rocks flagged `rk.crack`.
- **Nests**: new synthesised art. Burrow mouths are swollen resin collars with ropes down the slope, a deep fleshy throat that falls
  into shadow and a small hot glow at the bottom; sealed holes are collapsed, charred and rubble-filled with no glow. The nest floor is
  a root system of thick wet tendrils with real shadows, cracked resin crust and pustule clusters (frost-dusted on Frost worlds). The
  old neon web, starbursts and thin root lines are gone. Spore sac sprite rebaked (sac in a resin cup).
- **Set dressing**: dead branches, branch piles, fallen logs, bark litter, stone scatters (charred wood and obsidian on Ash, frozen
  wood, snow-covered stones and ice chunks on Frost). About 250 pieces a map in loose clusters, half of them beside a boulder.
  No collision, stamped into the ground tiles (under every unit and pickup), kept clear of the start, pad, terminals, nests, pools,
  caches, samples, props, points of interest, outposts and objective sites.

## Runtime (`js/07l-scenery.js`)
- `SCN` layouts (mirror `rocks.json`, `nests.json`, `dressing.json`), `scnNames(b)`, `sceneryFiles(b)` (registered in
  `window.PAINT_SETS` as `scenery`; `paintPreload` is wrapped so a biome switch requests them and retires the other `deco-*` sheets).
- Rocks: `scnRockVar(rk)` (cell, mirror; cached in `rk.scn`), `sceneryRock(rk)` (from `paintRock`), `sceneryRockGround(g, w, rk, near)`
  (from the rock block of `bakeGroundTile`; returns false while the base atlas loads, then the old soft shadow is baked and the tiles
  are marked stale once it arrives via `SCN.wait` / `scnTilesStale`), `scnHalf(im)` (half-size bitmap for normal zoom).
- Nests: `sceneryHole(h, dead)` (from `paintHole`), `sceneryNestFloor(n)` (from `paintNestWeb`), `scnBlit` (cell blit with mirror).
- Dressing: `sceneryDeco(w)` (lazy, own `mulberry32` seeded by the level, result in `w.scn.items`; never touches genWorld's RNG),
  `bakeScenery(g, w, near, k)` (hook in `bakeGroundTile`).
- Glow: `sceneryGlow(gg, w, vis)` (one hook line in `renderLighting`): ash fissures, throat glow, floor pores.
- Every hook falls back to the older drawing while an image is missing. Low graphics uses the same sprites (no glow map).

## Hook lines outside `07l`
- `js/07-art.js` `bakeGroundTile`: one line `bakeScenery(...)`, one line at the top of the rock shadow loop (`sceneryRockGround`).
  `drawNest`: the procedural throat light is now only drawn with the procedural hole.
- `js/07c-painted.js`: `paintRock`, `paintHole`, `paintNestWeb` forward to 07l; `PB.rock` removed; the rock-fissure and nest lines
  were removed from `paintGlow` (moved to `sceneryGlow`).
- `js/07d-paint-terrain.js` `paintSacs`: scale for the new sac sprite.
- `js/08-fx.js` `renderLighting`: one line calling `sceneryGlow`.

## Bake commands (deterministic)
    node tools/bake/scenery-fetch.mjs                      # Poly Haven models into /tmp/aaa/scenery/src (~500 MB, not committed)
    node tools/bake/scenery.mjs rocks [biome=..] [only=s|l] [shape=n] [sheet=1]   # ~5 min per large atlas, ~2 min per small one
    node tools/bake/scenery.mjs nests [biome=..] [only=hole,floor,sac] [sheet=1]  # ~2 min, needs no models
    node tools/bake/scenery.mjs dressing [biome=..] [sheet=1]                     # ~1 min per biome
`scenery.mjs` loads `lib.js`, `scenery-lib.js` (glTF loader, G-buffer, lighting) and the named script; previews (`_*.png`) go to
`/tmp/aaa/scenery/prev`. `tools/bake/rocks.js` was rewritten: it no longer runs through `run.mjs` and no longer bakes nests.
`tools/bake/_sheet.js` is a contact-sheet helper for looking at source models.

## Assets
`rocks-<b>.webp`, `rocks-<b>-l.webp`, `rocks-<b>-base.webp`, `rocks-<b>-lbase.webp`, `rocksglow-ash(-l).webp`, `nest-<b>.webp`
(3x2 cells of 512), `nestglow.webp`, `nestweb-<b>.webp` (2048), `nestwebglow.webp`, `sac.webp`, `deco-<b>.webp` (4x4 of 512), plus
the three json manifests. About 16 MB on disk for all biomes; decoded per biome roughly 2048² x3 + 4096x2048 x2 + small sheets ≈ 150 MB.

## Known gaps
- The spore stalk bulbs (`bulbs` atlas from `ground.js`) and the ash creep membrane are unchanged and still a little bright.
- The sac glow sprites and the green nest light in `renderLighting` (08-fx, atmosphere's file) are unchanged.
- No vegetation models beyond dead wood (the planets are barren by design); crystals are limited to ice chunks and obsidian stones.
- `egg.webp` (old baker) is no longer produced by any baker; the existing file is still used as it was.
- Fabricator and spire nests (Tithe, Coda) are untouched.

## Suggested CHANGELOG lines
- Rocks are now scanned boulders and outcrops with scree, snow banks and long soft shadows, different on every planet type.
- Bug nests were rebuilt: resin burrow mouths with deep glowing throats, thick tendrils across the ground, and sealed holes that visibly collapse.
- Planets have ground clutter: dead wood, bark, stone scatters, obsidian and ice chunks.
