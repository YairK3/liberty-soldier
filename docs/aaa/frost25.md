# 2.5D frost planet

The tilted view's frost world: missions 3 and 9 (Swarm), 6 and 12 (Tithe). It is a kit (`T25_KITS.frost`, `js/07o-frost25.js`) for the shared
terrain and scenery code; read [terrain25.md](terrain25.md) first. The top-down game never touches any of it.

## Ground
Eight materials, `assets/painted/t25/m-fr-<name>` (2048 px, `-n` = normal + relief): `snow` wind-packed, `powder`, `ice` glare ice, `scree` stones in snow,
`wall` cliff rock with ice falls, `cut` layered firn (trench and crater sides), `blue` crevasse walls, `melt` slush floes.
- `masks`: r crevasses (from `w.cracks`), g scree, b powder in the lee of rocks. `masks2`: r glare ice (from `w.deco.ice`), g ponds (from `w.pools`).
- Glare ice is only looks and is dark, matt grey-blue. **Ponds hurt**, so they look different: a broken white rim round open black-blue water that gives off a little light.
- `field` banks drifts a few units high along the wind (`fr25Wind`). Looks only: the height rules (`04j-height.js`) don't know about them. It stays flat round ponds and geyser vents.
- `h25Clear` in `04j-height.js` keeps cliffs and trenches 80 units away from `w.vents`.
- `post` lets light seep through snow, so its shaded side stays soft.

## Scenery
Sheets `fr-*` (layers as in terrain25.md, normals and heights at half size and lossless, glow at a quarter): `rocks`, `rocks-l`, `ice` (needles), `column`, `tree`,
`litter`, `bones`, and the nest: `floor`, `hole`, `hole-dead`, `stalk`, `stalk-dead`, `sac`, `egg`, `egg-dead`, `maw`, `tentacle`, `spire`.
The baker reuses the ash planet's shapes and swaps the materials: snow settles on what faces up, broken by broad noise so it lies in mounds.

## Weather
`js/08g-sky25.js`, kinds `snow` (always on when the palette's weather is snow) and `blizzard`: flakes at real heights that streak with the wind, plus
drifting snow banks that hide what is behind them. Queued in `08h-game25.js`. Day, night and fog need nothing of their own.
The blizzard is kept thin around the fight: `SKY25.eye` in `js/08h-game25.js` clears it for 1.8 x `WEATHER.blizzard.clear` (12% density inside), and its density is `st` in `S25W`.

## Bake
```
python3 tools/bake/frost25_fetch.py && python3 tools/bake/frost25_mats.py      # ground
node tools/bake/scenery.mjs frost25 kit=rocks|props|nests [only=...] ss=2 prev=/tmp/t25/fr out=assets/painted/t25
python3 tools/bake/frost25_floor.py <dir with the fresh fr-floor*.webp> assets/painted/t25     # snow on the nest floor, once per bake
node tools/bake/t25-table.mjs                                                    # layouts into js/07o-frost25.js
```
All of the scenery takes about 20 minutes on 4 cores. Memory: `node tools/perf/texmem.mjs t25/fr- t25/m-fr-`.
