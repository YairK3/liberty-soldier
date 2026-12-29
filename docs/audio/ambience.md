# Ambience

`js/01d-ambience.js` (`AMB`, plugged into `AU.mod.ambience`) plays the loops and takes in `sounds/amb/`. Test: `node tests/audio-ambience.mjs`. Credits: `assets/credits/sounds-ambience.md`.

## What plays
- **Beds**: `<hive|ash|frost>-<day|night>`, equal-power crossfade on `DN.dark`; both are loaded only while both are audible. Fog muffles them, storms, rain and death turn them down.
- **Weather and hazards**: `fog`, `blizzard`, `ashstorm`, `duststorm` (follow `WX.dens` / `WX.gust`, with a gust curve of their own), `ion`, `rain` (follows `TERR.rainK`; drips before and after), `heat`. Lightning: `zap` is replaced by `thunder`,
  late and duller the farther away. Tremors: `quakesub`, `quakerock`. Cryo geysers: `hiss` (the game called it, but no such sound existed) and `geyser`.
- **Places**: `brood` (nests), `works` (fabricators), `lava`, `acid`, `maw`, `hum` (uplinks), `whirl`; the nearest of each, the two closest kinds at once plus a fire whirl. Looked up 4 times a second.
- **Spots**: `AMB.SPOTS` (7-8 kinds per planet, 22-28 takes), 300-2000 units away, every 5-15 s, a quarter of that in a heavy fight. None of the last 3 kinds or 10 takes comes again. One take is loaded at a time.
- **Menus**: `ship` very quietly. Pause: silent (01a).

## Levels
Every loop is at -24 LUFS on disk, every take at -20; `BED`, `TRIM` and `PLACE` in 01d set the mix. Files that load later may override a family: `zap` is therefore moved out of the blasts on the first tick.

## Memory
`AMB.mb()` = decoded audio held, `AMB.MAX` = 40: past it silent loops are dropped, oldest first. A silent loop goes after 12 s, a place after 25 s, everything when the world changes.

## Rebuild
Fetch the pages in the credits file with `tools/sound/fsget.sh <dir> <urls>`, then `python3 -I tools/sound/ambience.py <dir> [name part ...]` (40 s). `BEDS` and `SPOTS` in that script are the recipes.
Freesound previews were used, not the original files. Volcano (661147) is a cut of the first 508 s of its preview.
