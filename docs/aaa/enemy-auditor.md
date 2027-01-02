# Auditor (Tithe marksman)

Rules in `js/04o-auditor.js`, drawing in `js/07t-auditor25.js`, model in `tools/bake/p25/auditor.js`, test `node tests/enemies/auditor.mjs [only=flat|25d]`.

## How it plays
- Walks to a perch 480-720 from the soldier with a clear line (`auPerch`: plateau rims, then beside a rock, then open ground; never the same one twice running), deploys (0.6 s), aims (1.25 s, the beam comes in from one side and follows about 0.15 s behind), locks direction and height (0.35 s), fires. One or two shots, then the next perch.
- The slug (`auRay`, `auFire`) does 42 (times the difficulty's damage) and stops on rocks, gates, terrain, wrecks, fabricators, emplacements and walls, and shield domes. Its own side takes 15.
- Ways out: cross the beam, break its sight for 0.45 s (smoke too), dive or jump as it fires, 30 damage while it aims (the lens counts double and is a crit from the front), a stagger or stun.
- Closer than 220 it backs off with a weak sidearm. One aims at a time, two on Hard and Extreme (`AUD.n`, `AUD.next`).
- While it hunts `a.state` is never 0, so the shared search and the group tactics leave it alone.
- The only marks are the beam (one thin line, bright once locked) and the glint of its lens, both drawn over fog and night (`auMarks`). The whine (`auWhine`) is synthesised in 04o on the game's audio context.

## Art
Bodies `travel` (24 yaws, mantle folded, rifle up), `half` (12), `aim` (24), `recoil` (16), the rifle as its own sheet (24, turned by the remainder so it lies on the beam), `femur` and `tibia` (12 yaws x 6 and 4 pitches), wreck (16), tumble (6 x 6, 2.5D only). Legs are live in both views: `auLegs` plants three feet and steps them, `auKnee` finds the knee, `auSeg` puts a baked segment between two joints. `auDep` 0..1 lowers the hips and spreads the feet.

Bake (about 3 minutes each on a free machine):

    node tools/bake/p25-run.mjs auditor with=_tithe,_tihelp                  # au-*, 2.5D
    node tools/bake/p25-run.mjs auditor-top with=_tithe,_tihelp,auditor      # aut-*, top-down

The layouts are `assets/painted/p25/auditor.json` and `auditor-top.json`. After the last bake `au-dead` colour was cut to 0.9 and the `au-rifle-s` shadow to 0.6 of its size (cells and `ppu` / `sppu` with it) to fit the plan.
Memory (decoded, `node tools/perf/texmem.mjs p25/au- p25/aut-`): 28 MB in 2.5D, 24 MB top-down; only the set of the view in use is loaded, on missions with Auditors.
