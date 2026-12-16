# AAA pass: units (soldier, Tithe machines, player machines)

Branch `aaa/units`, worktree `/home/user/wt/units`. Status at the end of this file.

## 1. Soldier (done)

What changed
- **Rebaked trooper** (`tools/bake/soldier.js`): lighter, worn ceramic armour plates over dark under-suit and olive canvas, faceted
  pauldrons with set-colour rims and a stencilled chevron, helmet with a small cyan visor arc, field pack with pouches, bed roll,
  radio and antenna, olive cape with a set-colour border. The art is baked "final" (normals, AO, self-shadow, rim light), so the
  runtime relief pass (`drawRelief`) is no longer applied to soldier cells (`sol2Cell` in `js/07f-paint-soldier.js`).
- **Legs with a real gait**: new part `part=legs` bakes `legs-walk` and `legs-run` (8 frames x 16 facings each, 5 px per model
  unit) and soft ground shadows `sol2-shadow` / `sol2-shadow-prone` (32 angles). `sol2.json` atlases carry `frames` and `angles`
  for these. Runtime: `legState(p, ra)` keeps `p.legA` (leg facing), `p.legPh` (cycle phase), `p.legRun`, `p.legShuf`; the cycle
  advances by distance really covered (`LEGS.walk` 108 / `LEGS.run` 138 world units per cycle, matched to the baked stride
  `GAIT.walk.A` 21.5 / `GAIT.run.A` 27.5 model units so feet do not slide). Legs face the direction of travel, not the aim; they
  run in reverse when back-pedalling; standing, the feet stay planted while the torso twists and shuffle round past
  `LEGS.plant`. A hurt leg shortens the stride. `paintSoldierUnder(p, PS, ra, jh)` draws shadow + legs and is called from
  `drawPlayer` (09-render) before the body turns to the aim.
- **Gun over the body**: guns are depth-tested against the body at bake time and drawn on top, so hands and shoulder cover the
  gun where they should. Reload swings the muzzle off line, the shoulders counter-swing against the stride.
- **Cape**: `cape2-0..4` now have `-trim` layers (border tinted with the armour/trim colour, `sol2TrimDraw`); the cape streams
  longer and narrower at speed. No black fringe.
- **Contact shadow**: the baked soft shadow replaces the two dark ellipses; it slides away and fades during a jump-pack hop.
- `SOL2.files()` (paint set `soldier`) now also lists `legs-walk`, `legs-run`, `sol2-shadow`, `sol2-shadow-prone`, cape trims and
  the worn backpack atlas, so the loader waits for them.
- Fists (melee) recoloured to the under-suit / glove colours.
- Weaponry menu: `wpySolDraw` (`js/10e-weaponry.js`, outside my ownership list, 4 lines) draws cape + trim, standing legs
  (frame 0 of `legs-walk`), body + trim, then the gun on top, matching the in-game layer order.

Fallbacks: `paintSoldier2` still returns null while any body or gun image is missing, and `drawPlayer` then draws the old
procedural soldier with its own shadow and stick legs. `paintSoldierUnder` falls back to a plain ellipse when the shadow atlas
is missing and skips the legs when their atlas is missing.

Bake commands (each writes a per-part manifest; the merge folds them into `assets/painted/sol2.json`)
```
node tools/bake/run.mjs soldier part=body     # 12 body atlases (4 poses x 3 weights) + trim + glow
node tools/bake/run.mjs soldier part=guns     # 17 guns
node tools/bake/run.mjs soldier part=extra    # capes, packs, prone, dead
node tools/bake/run.mjs soldier part=legs     # walk + run cycles, shadows   (only=legs- skips the shadows)
node tools/bake/soldier-merge.mjs
```
Add `preview=0` to skip the contact sheet; otherwise move `assets/painted/_preview-*.png` out of the repo.

## 2. Tithe machines (done: units; fabricator and Collector untouched)

- `tools/bake/tithe.js`: brighter two-tone gunmetal (`gun`, `gun2`), a new heat-stained steel material `heat`, a stronger rim
  light, deeper-red sensor emissive. Sensors are small hot slits/lenses instead of big bars (the Assessor's visor and the Shear's
  eyes were hidden under their own armour before and are now raised above it). Added mechanism per unit:
  Bailiff: exhaust stubs with a glowing throat, shoulder pistons, feed hose from the strongbox to the rifle, radiator fins, shin
  pistons. Shear: blade-arm pistons, glowing dorsal heat vents. Assessor / Prime: top hatch, tally lamp, brass ammunition belts,
  sloped shoulder shields with hazard rims over the cannon breeches, exhausts hot inside. Levy: engine deck grille, hot exhaust
  stacks, stowage bins over the tracks, hazard stripes on the launcher pod. Lien: lens housing with a small hot pupil.
- `js/07g-paint-tithe.js` `paintMachBody`: removed the flat red rectangle that was painted over every machine and the runtime
  relief pass (the atlases are baked final); added a footfall lurch (roll and bob from `a.ph`, drawing only) for Assessor,
  Bailiff and Shear.
- Bake: `node tools/bake/run.mjs tithe parts=bailiff,shear,assessor,prime,levy,lien` (about 10 minutes on 4 cores; move
  `assets/painted/_preview-*.png` out afterwards). Atlas layouts are unchanged (`PTI` in 07g).

## 3. Player machines (light touch)

- `pvCell` (07j) draws the baked atlas cells as they are; the runtime relief pass that an earlier commit laid over them
  greyed the paint out (the walker, rover and turrets are olive with yellow trim again). No rebake, no layout change.
- Not done: new materials or lighting in `tools/bake/vehicles.js`; the hazard-band overlays on the turret base and the walker
  knees are still drawn live.

## Status and merge notes
- Tests on the final commit: `node tests/logic.mjs` all good, `node tests/smoke.mjs` all good.
- Bug fixed on the way: the first run had added a second global `angDiff` in 07f with the opposite sign to the one in
  01-core, which broke rover, walker, emplacement and Kestrel steering. It is now the private `sol2AngD`.
- Outside the ownership list: `js/10e-weaponry.js` `wpySolDraw` (4 lines: cape trim, standing legs, gun drawn over the body,
  because the new atlases are layered differently).
- Assets: `assets/painted` grew by about 1.9 MB (new `legs-walk`, `legs-run`, `sol2-shadow*`, trim layers; the Tithe unit
  atlases were replaced at about the same size). No external assets, so there is no credits file.
- Nothing new in `PAINT_SETS`: the leg and shadow atlases load through `SOL2.files()` like the other soldier files.
- `drawRelief` (07b) is no longer called for the soldier, Tithe unit bodies or vehicle cells; the fabricator still uses it.
- After shots: `/tmp/aaa/units/after/` (eight scenes); state sheets `sh-basic.png`, `sh-walk.png`, `sh-kit.png` and the
  Weaponry armour tab `menu.png` in `/tmp/aaa/units/work/`.

## Draw cost
The soldier's cells, trim, shadow and legs and the Tithe units' shadow, legs, body (with hurt flash) and wrecks go through the unit
sprite cache `UC` (`js/07n-units.js`): pre-rotated, screen-size sprites drawn as plain blits. See docs/aaa/swarm.md, "Draw cost".

## Known gaps / ideas
- Soldier legs are mostly under the wide torso and pack from straight above; the boots show ahead of the chest during the
  stride. A separate sprint "port arms" body atlas and a per-gun arm overlay were not made.
- Fabricator: procedural overlays from an earlier pass (hazard bands, orange bars, smoke) are still drawn over the painted
  building in `paintFab`. Collector dropship and fabricator were not rebaked.
- Tithe wrecks are still quite dark.

## Suggested CHANGELOG lines
- The soldier has been rebuilt: worn armour plates, a moving cape in your trim colour, and legs that really walk and run under
  him, facing the way you move while the torso aims.
- Tithe machines look heavier and more mechanical: pistons, ammunition belts, glowing exhausts and small hot sensor slits, and
  the big walkers lurch with every step.
