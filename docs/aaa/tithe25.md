# 2.5D Tithe units

The Tithe's troops, machines, dropship and rockets for the tilted camera (docs/25d.md). Buildings are in `js/07s-tithe-bases25.js`, the Escheat in `js/09b-escheat25.js`.

- **Art:** `assets/painted/p25/ti-*` with the layouts in `tithe.json`, all from our own code-made models in `tools/bake/p25/tithe.js`. Materials are in `p25/_tithe.js` (shared with the bases), modelling helpers in `p25/_tihelp.js` (`TI`).
- **Bake:** `sh tools/bake/p25-all.sh tithe` (about 15 minutes on 4 cores), or one sheet: `node tools/bake/p25-run.mjs tithe with=_tithe,_tihelp only=ti-bailiff preview=1`. `n=4 flips=2 frames=0,8` makes a small draft; use `out=/tmp/x` with it.
- **Memory:** 327 MB decoded (`node tools/perf/texmem.mjs p25/ti-`) for all sheets with their light layers; the allowance is 400 MB. Normals and height are half size, glow a quarter (`small: 1` in a spec). In 2.5D the flat unit sheets are not loaded.

## Sheets
| Unit | Sheets | Cell |
| --- | --- | --- |
| Bailiff, Shear, Assessor | `-legs` (8 walk frames + standing, 16 yaws), body (32 yaws; Bailiff aim / port, Shear run / wind / cut) | `frame * 16 + yaw`, `pose * 32 + yaw` |
| Levy | hull (4 tread frames), `-pod` (down / raised) | `* 32 + yaw` |
| Lien | body; rotor blades are drawn live | yaw |
| Wrecks | `-dead` (16 yaws); `-tum` for Bailiff and Shear (8 steps of a flip); the Lien's flip is in `ti-lien-dead` | `flip * 16 + yaw` |
| Collector | `ti-ship`, `ti-ship-dead` (16 yaws) | yaw |
| Levy rocket | `ti-rocket`, 7 pitches | `pitch * 32 + yaw` |

The Prime is the Assessor scaled by its radius. `meta` holds muzzles, eyes, core, vents, engines and smoke points in the unit's own frame, in model units (`TI25_U[type].r0` is the radius the model was made for).

## Runtime (`js/07s-tithe25.js`)
- `ti25Pick(a)` returns the draw function 09-render queues for a unit, or null for the old art. The functions are registered with `pl25Shadows`, so shadows are laid before any body.
- `ti25Gait` turns distance covered into a leg frame. Legs and the Levy's hull follow the movement (backwards too), the body and the pod aim.
- Units jump out of the Collector's bay and fall faster and faster; the ship hovers at `90 * TI25.SHIP_Z`. `shipPos` (04f) is where the hull appears on screen, so what you aim at is what you hit. A crashed ship leaves a wreck for `TI25.WRECK_T` seconds (no collision).
- Bolts leave at the drawn muzzle: `b.mz` is the extra height, gone after 170 units (`pl25FoeLift`). Damage and cover still use the real path (04l).
- Wrecks thrown by blasts use the flip sheets while in the air; heavies have none and fly as they lie.

Test: `node tests/tithe25.mjs`. Pictures: `node tools/shots/sheet25.mjs cases.js out.png level=2 faction=tithe`.
