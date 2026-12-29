# Surety (Tithe shield bearer)

Rules in `js/04o-surety.js`, drawing in `js/07t-surety25.js`, model in `tools/bake/p25/surety.js`, test `node tests/enemies/surety.mjs`.

## How it plays
- Walks slowly behind a slab shield (900 HP, 64 wide) that turns to the soldier at 1.4 rad/s. The slab is a wall for his side's shots (`suretyBullet`, called from `updateBullets`): bullets and rockets from the front stop on it for whoever stands behind it too. In 2.5D shots above `SURETY.TOP` pass over.
- Damage to the shield by penetration: `SURETY.PEN` (rifle 15%, pen 3 80%, 4 and up all). Three stages (`suretyStage`), then `suretyBreak`: 1.5 s dazed, then a baton and a fast charge.
- Within 80 units: 0.5 s wind-up with the shield lifted (its body is open), then a shove of 20 damage that throws the soldier back and ends his sprint.
- Ways past it: run round it (no armour behind, the power pack is a crit), a blast behind it, fire, gas, arcs, orbital strikes, a stun (the shield swings aside), or break it.
- `suretyCover(unit)` gives that unit's slot behind the nearest living Surety within 350, or null. The returned object is reused.

## Art
Legs (8 walk frames and standing, 16 yaws), body (guard and baton 24 yaws, heave and shove 12, raise and strike 12), shield (whole / cracked / glowing, 32 yaws), wreck, dropped shield. The shield is its own sheet, so it is drawn before or after the body by facing, and moves on its own (slam, hit jolt, stun).

Bake (about 10 minutes each on a free machine):

    node tools/bake/p25-run.mjs surety with=_tithe,_tihelp                                     # su-*, 2.5D, assets/painted/p25
    node tools/bake/p25-run.mjs surety with=_tithe,_tihelp view=top out=assets/painted/sut     # sut-*, top-down

`n=8 frames=0,2,8 out=/tmp/x` makes a quick draft; the game needs the full yaw counts. The drawing code reads pose ranges from the layout's `meta`, but the counts above for legs and shield are fixed in `07t`.
Memory (decoded, `node tools/perf/texmem.mjs p25/su- sut/`): 28 MB in 2.5D, 27 MB top-down; only the set of the view in use is loaded, and only on missions with Sureties. `fit` picks the sheet width that wastes least.
