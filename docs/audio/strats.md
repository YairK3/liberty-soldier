# Stratagems, machines, objectives

Code: `js/01f-strats.js`. Recordings: `sounds/sr_*.ogg` (all CC0, `assets/credits/sounds-strats.md`), cut by `tools/sound/strats.py`.

## What exists
- **Recordings by need**: `SETS` pairs a test (loadout, ground, objective, machine on the field) with groups. `hold()` checks it once a second, loads what is wanted and drops the rest. Until a group is in, a sound falls through to the older ElevenLabs take or synth. `AU.strats.held` / `.bytes` show what is loaded.
- **Blasts** (`boom`, `bigboom` → `blast()`): `blastA` / `blastHeavy` stay the main voice, through a random EQ, pitched by radius. On top: crack, sub, debris by ground (dirt, rock, snow, plus metal on Tithe maps), echo tail, later falling debris (`aftermath`). `E0` is recent blast energy: the higher it is, the shorter the main take and the thinner its layers. Beyond 1100 units a distant rolling take plays.
- **Call-ins**: `beacons()` follows each beacon and starts the approach so that it ends with the beacon's timer; the strike sound takes over from there. Jets are panned along their real path.
- **Machines**: `machines()` drives walker servos, rover engine (three loops blended by rpm and load), turret motors, dog. **Objectives**: `goals()`.

## Giving new gear a sound
Nothing is required:
- A stratagem with no sound of its own gets an approach from its kind. If nothing is heard when it triggers, its category gives one: `defense` → `deploy`, `supply` → `podopen`, Falcon → `jet`, other strikes → `precision`, the rest → `podopen`.
- A weapon in `WEAPONS` whose `sound` name nobody made borrows the nearest one (flame, blast, arc, pellets, heavy, fast, else marksman).

To choose: set `snd: 'jet' | 'shell' | 'guns' | 'pod' | 'none'` on the `CALLINS` entry (`'walker'` / `'rover'` also load those recordings). For its own voice, add takes to `G` in the baker, the group to `SETS`, an `AU.def({ name(arg) { ... } })`, and the name to `AU.family` / `range`, then `AU.play(name, arg, x, y)`.

## Rebuild
`python3 -I tools/sound/strats.py <folder with the raw files> sounds [group,...]`. Raw files are named by freesound id; fetch them with `tools/sound/fsget.sh` from the pages in the credits. Takes are levelled to -14 dBFS over their loudest 120 ms.

## Check
`node tools/sound/record.mjs out.wav scene.js` records the real game (push a landed beacon into `G.beacons` in the scene). Loudness and timing are measured; nobody has listened to it critically yet.

## Open
- Decoded size is 31-36 MB on most missions, about 40 with the rover and 50 if every stratagem were equipped. The biggest groups are `far`, `nuke`, `jet` and `tail`.
- The heavy blast's own long rumble still fills the gaps in a barrage; it is ducked, not removed.
- Still ElevenLabs or synth: whatever has no `sr_` group in `SETS`.
