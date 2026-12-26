# 2.5D terrain

Behind the 2.5D switch (off by default). `docs/25d.md` is the shared contract and wins over this file.

## Frame
- World: x right, y down the map (south), z up, all in world units. Orthographic camera at a fixed heading, looking north,
  pitched 55 degrees above the horizon: drawing frame = `(x, y*sin55 - z*cos55)`, depth towards the camera = `y*cos55 + z*sin55`.
- Sun `SUN25` in `tools/bake/t25-lib.js`: from the west, high, a little from the camera side (faces we see must get light).
- Standing things never rotate at run time; variety comes from the number of shapes (no mirroring: it would flip the sun).

## Sprite sheets (`assets/painted/t25/`)
Every sheet `<name>.webp` = lit colour, straight alpha (sun and AO baked in, no ground shadow in it). Next to it, same grid:
`<name>-n.webp` world normal (`n*0.5+0.5`), `<name>-h.webp` height above ground (grey, `z / zScale`), half size;
`<name>-g.webp` glow on black, half size, only where something glows. `<name>-s.webp` = black alpha: contact AO and cast shadow
on the flat ground, straight-down view (the runtime squashes it by sin55), with its own extent.
`<name>.json`: `{ cell: [w, h], cols, rows, unit (px per scene unit), zScale, cells: [{ ax, ay (ground contact point of the
centre, px), r (footprint radius), top (height) }], shadow: { cell, unit, ox, oy } }`.
Density: about 4 px per world unit at the size the thing is used in game.

## Terrain data (height thread, `js/04j-height.js`)
`w.h25 = { cell: 8, nx, ny, H (Float32Array, 0 = normal ground), cliffs: [{ pts, h, bb }], ramps: [{ x, y, ang, w, len }],
trenches: [{ pts, w, d }], craters: [{ x, y, r, d }] }`, `h25At(x, y)`, `h25Cliff(x, y)`, `h25Crater(...)` → `window.h25Changed(x, y, r)`.

## Bakers
`tools/bake/t25-lib.js` is the shared core (tilted mesh G-buffer, tilted ray-march of a height field, lighting, extra channels).
`node tools/bake/scenery.mjs <name>25 [prev=dir]` loads it for every baker whose name ends in 25. Models: `scenery-fetch.mjs`.

Materials: `python3 tools/bake/mats25_fetch.py`, then `mats25.py`. After any sprite bake run `node tools/bake/t25-table.mjs`: it writes the
layouts into the `T25S` table of `js/07o-scenery25.js`.

## Kits: one per planet
`T25_KITS[pal.deco]` (top of `js/07o-terrain25.js` lists every field) holds what differs between planets: materials, the material part of the
ground shader, masks, sprite sheets, rock skins, scenery, lights, nest sheets. Ash is at the end of that file; `js/07o-hive25.js` and
`js/07o-frost25.js` hold the others. The heights, the ray march, tiles, craters, strips, sprite drawing and the Swarm nest are shared.
A planet without a kit keeps the old ground and gets no heights (`h25Want`). Only one kit is in memory: `t25GL(kit)` swaps the shader and
materials, `js/08i-art25.js` lets go of the sheets. Hive, sinkhole and skeleton sheets load only for missions that have them (`T25_ONLY`). Sheets are prefixed `hv-` / `fr-`; `t25-table.mjs` sorts them by prefix.
The shader is `T25_FS_A` + kit `glsl` + `T25_FS_B` (`t25FS`), with `fns` before main and `post` on the lit colour.

## At run time
Active when `t25Ready(w)`: the 2.5D view is on, the planet has a kit, painted art is on, every file has loaded and WebGL2 works (a software one is
enough). Otherwise the old ground is drawn, squashed. Top-down loads none of these files and takes none of these paths.

**Ground, `js/07o-terrain25.js`.** The 256-unit tiles and their scheduling (`drawGround`, 07-art) stay; `bakeTileJob` hands a tile to
`t25TileJob`, which renders it in one shader pass on its own WebGL2 canvas (`T25R.gl`):
- `t25Field(w)` builds a 2-unit height field from the shapes in `w.h25`, with ragged edges, rubble at the foot of cliffs and rims round craters.
  Flat without `w.h25`. `t25At(w, x, y)` reads it. The rules use the 8-unit field of 04j; the two agree to within a few units except at cliff edges.
- The shader (`T25_FS`) walks the view ray onto that field, picks materials by slope, height, noise and masks (`t25Decals`: lava, scree, mud),
  puts the wall sheet on steep faces, and lights with `V25.SUN`, terrain shadows and occlusion.
- A tile lives in the squashed ground frame: pixel y' = y - z * T25R.K. To stamp something on it, subtract `t25At * K` (see `addScar`).
- `tile.x25` = `{ nh, em, oc, strips }`: normals and height for the light pass, molten light, and the pieces of cliff that hide ground behind them.
  Strips go through the depth queue (`t25Strip`), so a unit behind a cliff is covered; they fade when the soldier is the one behind.
- `window.h25Changed` collects craters; `t25Tick` digs them once a frame and marks only the tiles around them stale. A stale tile is baked again one step a frame (`t25TileStep`: decals and half the relief, the other half, normals and glow, cliff pieces, picture), so a crater shows within about a quarter of a second, under its own fireball. Scorch, craters and prints left since a tile was baked wait in `tile.pend`; `t25Marks` stamps one tile a frame.
- Lava cracks and pools are molten rock in 2.5D (green acid top-down); the damage is the same.

**Scenery, `js/07o-scenery25.js`.** `drawRock` → `t25Rock`, `drawNest` → `t25Nest`, `draw()` → `t25Queue` (burnt trees), `renderLighting` →
`t25Lights`. `t25Skin(w, rk)` picks a rock's look from its seed, size and distance to a nest (boulder, basalt columns, needle, vent, hive spire)
and scales it so its foot fills the collision circle; the circle never changes. Ground shadows and small litter are baked into the tiles.
Trees and litter have no collision. Everything sinks when the ground under it is dug away.

**Sinkhole mouths and carcasses.** `maw` and `tentacle` come from `nests25.js` (`only=maw,tentacle`), `p25-bones` from `props25.js`
(`only=bones`, about 16 min). The mouth is drawn on the ground by `t25Maw` (from `t25Live`) before anything that stands; its five
tentacles stand in the depth queue and sway live (`t25Bent`: slices of one sprite, each sheared a little more than the one below).
There are eight carcasses, one per direction; `t25BoneSkin` picks the nearest to the bone's `rot`. All are looks only, no collision.

## The hive kit (`js/07o-hive25.js`, planets 1, 4, 7, 10)

- **Ground.** Eight materials `m-hv-*` (soil, clay, damp, gravel, wall, dirt, moss, slab; `tools/bake/hive25_mats.py`). Masks: acid, gravel round rocks, mud;
  water, moss, sulphur cracks. Water, acid and mud are painted by the shader; `hv25Live` adds the slow sheen and the bubbles on top.
- **Growth.** `hv25Grow(w)` (own random numbers, cached in `w.hv25`) turns the flat map's tufts, clumps and resin into standing plants and adds up to 24 groves:
  moss underfoot, a tree or a clump of giant fungi, ferns and flowers, reeds along the water. Looks only, nothing collides. `hv25Plant` sways a plant with the
  wind and bends it away from the soldier through the last argument of `t25Sprite` (`lean`: the top shifted sideways per unit of height).
- **Nests** use the hive's own sheets (`hv-hole`, `hv-stalk`, `hv-sac`, `hv-egg`): olive horn, brown amber, green glow; rocks near a nest become `hv-spire`.
- **Night.** Fireflies over the groves (`hv25Fly`), glowing fungi, acid and nests. Fog, dust storm and acid rain are the shared 2.5D weather (08g).
- **Sheets.** `hiverock25.js`, `hiveflora25.js`, `hivenest25.js`, and `props25.js only=bones set=hive`, all through `scenery.mjs`; then
  `t25-halve.py hv-rocks hv-rocks-l` (halves normals and shadows, 70 MB less) and `t25-table.mjs`. Plants are clouds of surface samples, so a branch throws
  the shadow of a branch; the head comment of each baker has the commands.
- **Memory.** Sheets about 220 MB, materials 230 MB (shared by every tile).

**Known limits.** The height in the normal buffer is above the thing's own foot, so lights on top of a plateau are slightly off for sprites.
The bug camps (forts, Burst-Pod Bed, Bile Mound) are still the top-down art. Cost on a real graphics card has not been measured.
