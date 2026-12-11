# Vehicles painted art (part 2) — notes
- Baker: tools/bake/vehicles.js (`node tools/bake/run.mjs vehicles set=turrets|walker|rover|emp|misc|all [only=v-name]`), writes assets/painted/v-*.webp (+ `*g.webp` glow masks) and vehicles-<set>.json; preview PNG must be moved out of assets/painted.
- Runtime: js/07j-paint-vehicles.js (PV layout table must match the bake cell sizes). Hooks: drawTurret (07-art), drawWalker (05b), drawRover (05c-rover), drawGunNest/drawWall (05c-emplace), dog + jets (09-render), paintGlowVehicles in 08-fx renderLighting.
- Done: baker, runtime, hooks. Left: see the latest commit message / status below.
