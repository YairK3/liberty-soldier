# The big moments: drop, extraction, giants, warnings

`js/01f-moments.js` (behaviour), `tools/sound/moments.py` (builds `sounds/mo_*.ogg`), credits in `assets/credits/sounds-moments.md`. Almost everything is read from game state in `AU.hook`; the gameplay files only gained `moclock` (06-mission `updateClock`) and `herongun` (`updateHeron`).

## What plays when
- **Drop**: launch at the first frame of the intro, `mofall` (wind, rattle, rumble) thickening with `p.dropT`, `brake` for the last 0.8 s ending on the ground, `impact`, `hatch` +0.2 s, `settle` +1 s while the ambience is ducked and comes back. A reinforcement hears the launch from far below first.
- **Extraction**: `call` (modem and squelch), a chirp at 30 and 20 s, a tick for each of the last ten seconds (stronger for the last three). The Heron is three loops at its real place and height with doppler: the far beat of the blades from T-21 (it flies in on its line before the game draws it), rotor and turbine near by; `wash` as it starts to land, `touch` and `ramp`, idling, `board` and `takeoff`. If you are lost while it waits, it leaves without you.
- **Destroyer**: one far horn at five minutes, two at one minute, chirps at 30 and 10 s, `depart` when it goes. `lastlife` once when the reserve reaches 0. The heartbeat hits hard on the way down and steps back after a few beats; it returns when health falls again.
- **Arrivals**: the Cantor when you locate it, a Bile Titan or Assessor Prime when it first hunts you within 1000 units.

## Giants
One entry per kind in `BOSS`: named sounds, `when` rules, `loops`, `calls`, `die`; the comment above the table describes each field. A sound is `[group, volume, speed, wobble]`.
- `when`: `[test(B), sound, options]` starts as the test turns true. With `fit(B)` it is a warning: the take is stretched so that it ends exactly when the attack lands (`len` = its own length, 1.5 s by default), it goes to the `warn` bus, and the giant keeps its other cries back meanwhile.
- `calls`: what the game's own `AU.play` calls become when they come from a giant (matched by the position of its parts, feet, gun or burst point); 0 silences a call that `when` already covers.
- Diapason: rock tearing and rising = it comes up under you; an organ chord drawing breath = it rears up; a gulp before each spit. Its rumble follows it underground, also while it sleeps. Escheat: limping footfalls, a spin-up 0.5 s before the gun (which has no wind-up in the game), three horn blasts that end as the belly opens, a loud furnace while the belly can be shot. Armour rings, weak points answer with a bright wet or white-hot hit over the shot's own sound. At 75, 50 and 25 % something breaks; under 35 % it rages: faster loops, more cries.
- **A new boss** works without an entry: `LIKE` picks the kit of its side (`d.fac`), warns from `B.tell` (seconds left) or `B.state === 'tell'` with `B.stT`, and keeps the game's sounds. To shape it, add an entry to `BOSS`, or put `snd: { ... }` into its `COLO` entry: its fields replace those of the entry, its `when` rules are added (`only: 1` = replace).
```js
snd: { when: [[B => B.state === 'stomp', ['es_alarm', .9], { fit: B => B.stT, len: 1.3 }]], calls: { screech: ['di_spit', .8, .9] } }
```
- The Fermata (switched off) borrows the Diapason's pipes.

## Memory
Held: about 19 MB decoded always, plus the kit of the planet's giant (Diapason 15 MB, Escheat 13 MB). `LAST` in moments.py caps the length of each group.

## Rebuild and check
`sh tools/sound/fsget.sh <dir> <pages from the credits file>`, then `python3 -I tools/sound/moments.py <dir> sounds [group,...]` (it borrows the cutting helpers from `foes.py`).
Scenes for `tools/sound/record.mjs`, all with `pre=tools/sound/moments-log.js` (prints when each recording started next to what the game did): `moments-drop.js sec=24`, `moments-extract.js sec=36`, `moments-boss.js sec=58 level=11` (or 12), `moments-warn.js sec=62`.
Measured Dec 2026: warnings end within 20 ms of the attack, footfalls, touchdown and pod impact start within 20 ms of theirs.

## Open
Judged by measurement only, nobody has listened. The supply pods keep their own sounds. Most of the giants' weight lies under 250 Hz, so laptop speakers carry less of it.
