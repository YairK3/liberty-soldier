# Mission modules

`js/06f-plan.js` holds the campaign plan (`CAMP_PLAN`, one line per mission) and the registry `MX`. New objectives, side objectives, sites, events and extractions are modules: one file, one `mxAdd()` per thing. The header of that file lists every hook. The shared files already call all of them, so a module normally needs no edit outside its own file.

## Rules

- **World data vs. runtime data.** `gen` writes positions to `w.<name>` with the RNG it is given, never `Math.random()`. `start` resets everything that changes during a mission. The same map must come out of the same level every time, and a retry must start clean.
- **Reserve your ground** in `keep(w)`: cliffs, craters, water, scenery, other sites and thrown emplacements stay off it. `solid(w)` is what blocks right now.
- **Both views.** Every visible thing needs a top-down drawing and a 2.5D one. In `draw`, put standing things in the depth queue: `v25Put(drawThing, thing)`, where the draw function uses `thing.x, thing.y`. In 2.5D use sheets that are already baked where you can (`pl25Cell`, layouts in `assets/painted/p25/*.json`, names requested in `sheets`), and in top-down the images in `assets/painted/` through `paint*`. Always draw something while an image is loading. Heights go up with `v25Lift(height)`. Read `docs/25d.md`.
- **No marks in the world.** No names, offers, tips, numbers, bars, rings, arrows or dashed lines over or around anything. A thing shows its state in its own art and light (a lamp that changes colour, a flame, a moving part). What is allowed is in the header of `js/09a-clean.js`: `wPrompt(x, y, rank)`, one keycap over the thing the use key works on now; `dangerSpot` / `dangerLane` for ground about to be hit, one per attack; `groundGlow` for a zone while it is counting. What to do and how far it is goes on the HUD card. `tests/clean.mjs` checks it.
- **Room for your enemies**: a module that places units in `start` returns how many from `room(w)`; `startMission` leaves those places free under the idle cap.
- **Enemies are not yours to change**, only where and when they appear: `spawnGroup` (calls in who is already on the map), `extractionWave`-style entries out of sight, `startBreach` (a breach or a Tithe drop), `spawnAlien`. Never drop units on top of the soldier or in view without a warning. Respect `G.maxAliens`.
- **A thing that enemies attack**: push `{ x, y, r, hp, max, dead, hurt(dmg, a) }` onto `MX.siege` in `start` and use `siegeSend` / `siegePull`.
- **Text**: one order of at most four words, a verb first, and a count: `card(cls, text, cnt, sub, f, at)`. No radio lines, tips or explanations. Plain words, no jargon the player hasn't met.
- **Show the way**: the one marker must lead to what the order asks for. A main objective has `next(w, p)` and returns `navStep(kind, icon, places)` (the nearest of `places`) or null when there is nowhere to go; a side card passes `at` (a place, an array, or null for no marker).
- **Difficulty** comes from `G.diff` (`dmg`, `hp`, `group`, `wave`) and `lvlScale(G.level)`; nothing may be impossible on Hard with a plain rifle.
- **Death**: the soldier respawns far away. Say what happens to your objective meanwhile, and never let it be lost for good because he was in the pod.
- **2.5D cliffs**: `keep` flattens the ground under you. Moving things must follow `groundZ(x, y)`.
- Allocation in hot paths, unbounded arrays and per-frame scans over all rocks are not OK: scan every 0.3 s.
- Sounds: use existing names in `AU.play` (01a-audio).

## Test

`mxAdd` modules are checked by `tests/mission-modules.mjs`. Give a `main` module a `bot(w, p)` hook, so `node tests/playtest.mjs <level>` can win it.
