# Ambient life in 2.5D (`js/07v-life25.js`)

Animals, birds, tracks, wind-blown bits and the gusts that bend plants. Looks only: nothing here can be hit, targeted or shown on the map, nothing changes a rule, and all chance comes from `LF25.rnd`, never `Math.random`. Runs only in the 2.5D view, from `draw()`, on the game clock (`G.t`), so it stops with the pause.

| What | Where in the file | Notes |
| --- | --- | --- |
| Ground animals (24 at most) | `LF25.KIND`, `LF25.SET`, `life25Herds`, `life25Herd` | ash: glass beetles, ember moths; hive: frill hoppers, moths, dragonflies over water; frost: four-eared hares. Herds appear just out of sight, never near nests, outposts, liquids or enemies, and not in a big fight. They run from the soldier (half the distance when he sneaks), shots, blasts, landings and enemies to the nearest rock that isn't past the danger, and slip under it |
| Birds (14) | `life25Birds` | one flock at a time: resting on the ground until somebody comes near, or crossing in a wedge; a shot breaks it up, then it finds itself again |
| Ice jellies (3, frost) | `life25Jellies` | 115 to 190 units up, fade when they would cover the soldier |
| The great glider | `life25Great`, `L.big` | along the strip outside the border when the soldier is near it (never over the map); its shadow alone crosses the view every 70 to 120 s |
| Tracks (700, oldest replaced) | `life25Print`, `life25Track` | `addScar` hands over boot, walker and tyre prints (k 5, 8, 9); heavy enemies (r 17 and up) and animals add their own. Drawn each frame from `life-prints-<planet>` (16 headings, rows in `LF25_PR`), fading over 120 to 190 s, 26 s in full blizzard, 40 s in a full storm gust |
| Wind | `life25Gust(x, y)` 0..1 | a noise field that drifts with `G.wind`, so gusts travel over the land. `life25Lean(o)` for plants (also pushed by the soldier, enemies, vehicles: `LF25.P`), `life25Sway(o)` for trees, `LF25.fp` = the flags' clock |
| Bits (40) | `life25Loose`, `life25Puff` | leaves / ash flakes / snow clods lie still until a gust takes them; threads of drift; puffs at feet and landings |

Rules: animals are blue, white, cream or grey, never red or green-yellow, and smaller than the smallest enemy; glow stays faint. Birds, jellies and puffs draw over the units, so they stay small, thin or fade.

Art, all baked by us: `node tools/bake/p25-run.mjs life ss=2 ppu=0.8 [only=hare]` (about 5 min; flying poses are modelled `lift` units up, since the baker cuts at the ground) and `python3 tools/bake/life25.py` (20 s: tracks, bits, jelly, great shadow). The runtime uses colour, shadow and glow only: delete `-n` and `-h` files and take `n` and `h` out of `layers` in `life.json` (`python3 tools/bake/life25.py trim`).

A film of it: `node tools/shots/life25.mjs <out> <name> level=3 walk=west shoot=4 secs=8`. Test: `node tests/life25.mjs`.

Boss missions have tracks, dust and wind but no animals: the boss needs the room in graphics memory (mission 11 sits just under the limits in tests/art25.mjs).
