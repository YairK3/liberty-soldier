# Enemy sounds

`js/01f-foes.js` (profiles, watching the field), `tools/sound/foes.py` (builds `sounds/fo_*.ogg`), credits in `assets/credits/sounds-foes.md`.

## How it works
- **Profiles** `P[type]`: `voice`, `alert`, `hurt`, `die`, `tell`, `on` (sound when `a.state` becomes a number), `pre` (warning before an attack without a wind-up, from `a.atkT`), `step` (group, volume, speed, stride in units), `legs` / `mass` (share of the crowd beds), `loop`.
- **Game calls** (`roar`, `growl`, `die`, `acid`, `mstep`, `hit`...) are `AU.def`s that look up who stands at x, y (`who`) and use its profile. False while a recording is missing: the older sound plays.
- **The hook** compares each enemy's `state`, `atkT`, `aggro`, `bite` with last frame (fields `_fs _ft _fa _fb _fd _fv` on the enemy) for everything without a call: leaps, dives, noticing you, being winded after a charge, footsteps of the 10 nearest (heavies count as closer).
- **Beds** (`foe...` loops): legs and throats of the crowd, one pair left of you and one right, louder and faster with number and speed; wing beats, tunnelling, treads, rotor for the nearest unit that has them; dropship; fabricator.
- A caller (reinforcements) repeats its call from where it stands every 1.25 s until it is through, dead or stunned.
- Deaths: the type's voice, plus tearing when a blast killed it, sizzling when it burnt.
- Only the recordings of the current front are held (about 41 MB decoded for the Swarm, 21 MB for the Tithe); `hold()` swaps them when the planet changes.
- Warnings (`foetell`, and `roar`, `growl`, `screech`, `spinup`) use the `warn` bus, which neither ducks nor muffles. Steps, voices and hurt sounds have low priority and give way.
- Yair's `roar_*` are a layer of the Brute, Titan and Cantor tells, `bugvoice_*` is over half of the small bugs' chatter, `squelch_*` stays every flesh hit, `smack_*` every armour hit.

## A new enemy type
Nothing to do for a reasonable result: `like(d)` picks the nearest profile from `mach`, `fly`, `under`, `r`, `hvy`, `keep`, `speed`, and `state` 1 counts as its wind-up. To give it its own voice, add an entry to `P`, or put `snd: { ... }` in its `ALIENS` entry: with
`size` it is a complete profile, without it only replaces parts of the borrowed one. New recordings: a line in `G` of foes.py, its take count in `SWARM` or `TITHE`.

## Rebuild
`sh tools/sound/fsget.sh <dir> <pages from the credits file>`, then `python3 -I tools/sound/foes.py <dir> sounds [group,...]`. Needs ffmpeg, numpy, scipy.

## Check
`node tools/sound/record.mjs out.wav tools/sound/foes-swarm.js sec=28 level=5` (or `foes-tithe.js`, level=6): a mixed fight with the music off; prints what played.

## Open
Judged by measurement only, nobody has listened yet. The Coda keeps its old sounds. The lock-on beep, drop alarm and shield sounds are still single takes.
