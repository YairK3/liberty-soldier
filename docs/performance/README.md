# Lighting and frame pacing

Chromium 160 headless on Linux, 1280 × 720, device scale 1, two CPU cores available to the container. Baseline `0f88b12`, updated renderer `73a4ec1`. This machine did not reproduce Yair’s 5 FPS.

The old adaptive controller disabled lighting in all six scenes. The new one kept it on. The middle column below also shows the old renderer with adaptation disabled to show the cost of keeping full detail. Adaptive results include changes in resolution and effects.

| Scene | Old adaptive FPS (ms) | Old full FPS (ms) | New adaptive FPS (ms) | New slowest 30 frames, FPS | New gaps over 50 ms | World height, old → new |
|---|---:|---:|---:|---:|---:|---:|
| Firefight | 58.1 (17.22) | 26.5 (37.78) | 52.4 (19.07) | 43.9 | 0 | 720 → 482 |
| 96 enemies | 46.9 (21.30) | 12 (83.33) | 45.4 (22.04) | 38.3 | 1 | 360 → 320 |
| Night | 54 (18.52) | 23.9 (41.85) | 51.4 (19.44) | 40 | 1 | 720 → 482 |
| Fog | 46.9 (21.30) | 19.9 (50.18) | 48.6 (20.56) | 42.8 | 0 | 720 → 482 |
| Blizzard | 58.1 (17.22) | 21.9 (45.74) | 50 (20.00) | 42.9 | 0 | 540 → 482 |
| Eight blasts | 45.8 (21.85) | 10.9 (91.85) | 40.3 (24.81) | 36.7 | 1 | 450 → 320 |

All updated scenes had a 95th percentile frame interval of 33.4 ms. The slowest 30-frame rate measures the worst consecutive 30 intervals. Individual frames can still miss budget.

## Live and high-DPI smoke results

The steady 30 FPS minimum remains unverified on Yair’s machine and was missed in parts of the live smoke run. Lighting stayed enabled throughout the measured phases.

| Workload | Mean FPS | Slowest 30-frame FPS | World height |
|---|---:|---:|---:|
| DPR 2, 40 enemies, full | 13.9 | 13.0 | 900 |
| DPR 2, same scene after adaptation | 43.2 | 38.3 | 504 |
| Live traversal warm-up | 52.3 | 22.0 | 320 |
| Interior | 48.9 | 38.3 | 320 |
| Approach | 46.5 | 40.9 | 320 |
| Boundary | 45.7 | 36.7 | 320 |
| Live fight | 50.1 | 22.5 | 320 |

The largest initial relocation stall fell from 466.6 ms on the first implementation to 183.4 ms with scenery preparation. During the measured interior, approach and boundary phases, four frames exceeded 50 ms. The live fight uses randomized enemies and effects and measures seconds 3–20.

## Rendering work

Both columns in each pair use adaptive mode. Calls count Canvas 2D paint operations across all canvases. Sprites count `drawImage` submissions, including layer copies. The last two columns count live detached canvases after garbage collection and estimate their RGBA storage. These figures exclude browser buffers, GPU copies and decoded images. The new scenery bitmaps used an additional 45.9 MiB here, bounded at 48 MiB. Smaller canvas buffers do not establish lower total memory use.

| Scene | Calls | Sprites | Detached canvases | Canvas MiB |
|---|---:|---:|---:|---:|
| Firefight | 287 → 283 | 116 → 147 | 342 → 464 | 82.8 → 69.8 |
| 96 enemies | 624 → 595 | 359 → 412 | 323 → 384 | 74.1 → 66.1 |
| Night | 288 → 304 | 116 → 179 | 348 → 466 | 83 → 69.9 |
| Fog | 292 → 295 | 120 → 158 | 330 → 458 | 82.6 → 69.5 |
| Blizzard | 290 → 288 | 116 → 149 | 326 → 464 | 74.5 → 69.9 |
| Eight blasts | 827 → 645 | 446 → 418 | 348 → 415 | 74.8 → 66.9 |

## Where the time went

Before edits, a forced canvas readback in the firefight took 37.7 ms with every pass enabled. Skipping the lighting composite gave 25.5 ms, skipping enemy drawing gave 25.7 ms, skipping post-processing gave 29.9 ms, and skipping terrain gave 31.0 ms. These are separate diagnostic medians, with 16 samples after four warm-up draws. They overlap and include raster scheduling. The checked-in profiler uses 24 samples after 12 warm-up draws for repeat runs.

The following sweep forces each successive quality level in the updated firefight. The same one-pixel readback forces raster work. This excludes browser presentation and HUD compositing, so small changes and HUD blur timings are noisy. The changes are cumulative and depend on their order.

| Change from preceding level | Median raster ms | Saved ms |
|---|---:|---:|
| Full detail | 36.9 | — |
| Disable HUD blur | 33.9 | +3.0 |
| Skip film grain | 32.3 | +1.6 |
| Skip soft-light grade | 28.0 | +4.3 |
| Cache leg animation and simplify distant vents | 27.7 | +0.3 |
| Thin decorative particles and motes | 26.3 | +1.4 |
| 80% scale | 18.4 | +7.9 |
| 67% scale | 14.2 | +4.2 |
| Quarter-size light map and alternate eligible frames | 12.9 | +1.3 |
| 56% scale | 12.3 | +0.6 |
| 50% scale | 10.2 | +2.1 |
| 40% scale with 320 px floor | 9.7 | +0.5 |

Other measurements and limits

- A separate cold relocation trace showed 208 ms in prop drawing and 189 ms in objective drawing on the first pan. Prefiltering selected scenery cut the first visible objective pass to 17 ms in a repeat. A later battery pass still cost 212 ms, so the final loader prioritizes sites present on the map. These instrumented runs also shared the CPU with functional tests.
- Batching 16 consecutive same-colour tracer bodies saves 15 stroke submissions. The eight-blast fixture dropped from 827 to 645 total calls with lighting restored. Individual gains for fog caching, view culling and particle thinning were not isolated.
- Existing 256-unit terrain tiles already stream near the camera. The new scatter index limits each bake to nearby stones and pebbles. Optional material work and prefetch share a deadline. Existing bullet, particle, decal, corpse and light pools remain bounded.
- The simulation steps at 60 Hz with up to three ticks per render. Distant enemies skip impossible sight-cone checks. Patrol movement, targeting rules, collision geometry and spawn caps stay active across the map. The existing timed line-of-sight checks remain in place. There is no separate pathfinding queue to throttle.
- World geometry stays resident for gameplay. The renderer retires old biome sheets, defers corpse and Titan sheets, and prepares common painted textures during loading. Static props use prefiltered atlases so moving flags and glints remain live.
- The initial trial kept lighting on but still averaged only 37.5 FPS in the blast fixture. The final run reached 40.3. Adaptive mode was slower than the old unlit mode in five scenes. It retained the flashlight, glow, and painted bodies in all six.

## Reproduction

Install Playwright and its Chromium build as described in `tests/smoke.mjs`. Run from the repository root with other benchmarks idle.

```sh
baseline=$(mktemp -d)
git archive 0f88b12 | tar -x -C "$baseline"
GAME_ROOT="$baseline" node tests/scenes.mjs /tmp/before
GAME_ROOT="$baseline" FULL=1 node tests/scenes.mjs /tmp/full
node tests/scenes.mjs /tmp/after
GAME_ROOT="$baseline" SCENE=firefight PROFILE=1 node tests/scenes.mjs /tmp/profile
SCENE=firefight STAGES=1 node tests/scenes.mjs /tmp/stages
node tests/logic.mjs
node tests/smoke.mjs
```

Each scene uses a fresh tab, seed 47, 90 warm-up frames, 90 measured frames and six separate instrumented draws. The camera moves and enemy poses change. Fixed enemies, bullets and blast ages keep the workload comparable. The smoke test runs live simulation, including a 20-second fight and a 108-second traversal. Timings vary with browser scheduling and adaptive level.

## Paired screenshots

| Scene | Old adaptive | New adaptive |
|---|---|---|
| Firefight | ![Before Firefight](before/firefight.jpg) | ![After Firefight](after/firefight.jpg) |
| 96 enemies | ![Before 96 enemies](before/swarm.jpg) | ![After 96 enemies](after/swarm.jpg) |
| Night | ![Before Night](before/night.jpg) | ![After Night](after/night.jpg) |
| Fog | ![Before Fog](before/fog.jpg) | ![After Fog](after/fog.jpg) |
| Blizzard | ![Before Blizzard](before/blizzard.jpg) | ![After Blizzard](after/blizzard.jpg) |
| Eight blasts | ![Before Eight blasts](before/explosions.jpg) | ![After Eight blasts](after/explosions.jpg) |
