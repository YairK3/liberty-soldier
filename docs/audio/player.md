# Soldier, guns, impacts and interface

`js/01f-player.js` (tables, defs, watching), `tools/sound/player.py` (builds `sounds/pl_*.ogg`), credits in `assets/credits/sounds-player.md`.

## How it works
- **Files**: one Ogg per group, takes in slots of equal length. `N` in the js file is the table the builder prints (`group: [takes, slot seconds]`); the file is sliced into buffers after the first click. 82 groups, about 430 takes, 1.8 MB, 24.5 MB decoded. A missing group falls back to the older sound.
- **Guns** (`GUN`): Yair's shots stay the voice. `g_*` are more takes of the same recordings (the snap of one with the body of another, treble shifted by up to 2 dB). Around them: `mech` (rises over the last 22 % of the magazine), `lock` on the last round, `punch` for heavy guns, and after a burst one `guntail` whose shape follows `AU.mix.where` (open land, canyon with two slapbacks, base). `HEAVY` launchers keep their sound and get low end and a long roll. With the hush muzzle (`gunSuppressed`) `sup_*` replaces the shot and there is no tail.
- **Casings**: at most one per 0.085-0.15 s, landing 0.36-0.52 s later on the ground they meet; shotgun hulls have their own.
- **Reload**: the picked reload, timed to `p.reloadMax` (so it also fits a hurt arm or a module), with magazine, pouch, belt, bolt or shells in the time before it. Swapping weapons cuts it off.
- **Ground** (`AU.player.ground(x, y)`): gravel (ash), soil (hive), snow (frost), ice sheets, mud and shallows (06e-terrain), metal (extraction pad, uplinks, relay, fuse rooms). Used by steps, dives, casings and rounds that land.
- **Hook**: watches `BULLETS` (rounds that run out land with `landed`; enemy rounds that pass within 80 units play `whiz`) and the soldier (`body`: dive, slide, up, fall; breath below 22 % stamina until 45 %, laboured below 35 health; a grunt after 9 health lost to fire, gas or acid).
- **Hits taken**: `kindOf(G.lastHit)` sorts the cause into claw, bolt, bile, fire, blast. Voices go through a helmet filter and pitch shift, at most every 0.45-0.8 s.
- **Interface**: `beep` 0-3 = key, relay, switch, breaker; the arrows of a code are one relay ringing at D, F, A, C (down, left, right, up); `lock` completes it with a breaker and the same chord. `pickup` in a menu is a purchase.

## New gear
A weapon with one of the `GUN` sounds needs nothing. With its own `sound` it plays that alone; add an entry to `GUN` (picked-style shots) or `HEAVY` (`AU.player.guns` is the live table, but the def is made at load, so edit the file).

## Rebuild
`sh tools/sound/fsget.sh <dir> <pages from the credits file>`, then `python3 -I tools/sound/player.py <dir> sounds [group,...]`, and copy the printed table to `N`. Needs ffmpeg, numpy, scipy.

## Check
`node tools/sound/record.mjs out.wav tools/sound/player-walk.js sec=25 level=2` (ash; 3 = frost) and `tools/sound/player-menu.js sec=19 level=1`.

## Open
Judged by measurement only; nobody has listened yet. The full firearm library could not be fetched here (its archive.org mirror is not on the allowed list), so extra gun takes come from the cuts already in the repo. Stim, shield, launcher shots, low-magazine and heartbeat keep their older generated takes with real layers around some of them.
