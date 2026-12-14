# Liberty Soldier · roadmap build r1

14 December 2026 · [Play locally](../START-HERE.md) · [Roadmap ledger](../ROADMAP.md) · [Changes](../CHANGELOG.md)

This record covers the supplied r1 archive. It adds patrol recon to the existing navigation and stealth features and includes first playable versions of G03–G30. The logs below come from the archive. See the [roadmap](../ROADMAP.md) for GitHub review status and results from the imported build.

| IDs | What to inspect | Evidence |
| --- | --- | --- |
| G01, G02 | Patrol navigation, stealth, calls and recon | [Logic](roadmap/checks/logic.txt), [stealth](roadmap/checks/stealth.txt), [field trials](balance.md) |
| G03, G08, G18 | Impact feedback, death recap, pod steering, recoverable drops, warnings and sound levels | [Combat checks and paired captures](combat.md) |
| G04, G12, G21, G24 | Difficulty, supplies, enemy formations and the Cantor's two phases | [Before and after](balance.md) |
| G05, G06, G20, G22, G23 | Objectives, extraction timing, industrial sabotage, noisy decks and gates | [Mission guide](missions.md) and [extended log](missions/verification.txt) |
| G07, G13, G17, G19 | Movement, seats, controls, gamepad prototype, alerts and accessibility | [Controls and viewport checks](controls.md) |
| G09 | Frame times, memory and repeated deployment | [Measurements below](#performance) |
| G10, G11, G16, G27 | Equipment, presets, placement, onboarding and range | [Gear comparisons and drills](gear.md) |
| G14, G15, G25, G26, G29 | Campaign economy, planet assignments, Last Light, trim and offline seasons | [Progression, data and limitations](campaign.md) |
| G28, G30 | Two-client local co-op and solo extraction defense | [Run instructions and limits](operations.md) |

| Operations | Field defense |
| --- | --- |
| ![Seven optional activities](roadmap/operations.jpg) | ![Solo defense in progress](roadmap/defense.jpg) |

## What the tests establish

- All 40 automated field attempts reached a result in the revised balance trial. There were 35 wins, five Extreme losses and no timeouts. The original run had 36 wins, two losses and two timeouts. All five legacy objectives, both active factions where supported and four difficulties are represented. The driver uses normal health and game actions with direct access to coordinates and codes. [Full input policy and records](balance.md).
- Across 260 levels in each of three generation configurations, 36,285 static route checks passed. Three assisted defenses ran the full countdown. The final push reached the pad area about nine seconds before landing. The separate co-op fixture uses two local pages with delayed and duplicated input, a disconnect, rejoin, death and assisted boarding. The guest sees the host's objective and result.
- Campaign cases cover fresh, malformed and veteran data, repeated settlement, an interrupted result countdown, old-save import and a simulated Joint front write failure. A stale second window cannot overwrite a newer observed profile. Local storage still has no transaction spanning two simultaneous writes. Use one campaign window and export before switching origins.
- Some tests teleport, set invulnerability, complete objectives, shorten clocks or grant equipment to isolate a particular transition. The real-time smoke test uses such shortcuts. The full countdown, endurance and normal-health field trials use separate fixtures described in the linked reports.

## Performance

Linux sandbox, Intel Xeon Platinum 8573C, nine exposed logical processors and about 9.7 GiB RAM. Headless Chromium 158.0.8127.0 with Playwright 1.62.1 on Node 24.24.0. All figures are single-run observations from the same environment. Variation in other jobs, terrain caching, dynamic resolution and actor counts affects the comparison. Do not use these figures as hardware requirements or expected player frame rates.

**Original → r1** in each column. Higher FPS is better. The p95 column shows the 95th percentile of frame duration in milliseconds. Slowest 30 is the lowest FPS sustained across a rolling 30-frame window. Height is the internal canvas after adaptation.

### Six scenes

Seed 47, 1280 × 720 viewport, automatic graphics. Each scene has original and revised screenshots with the corresponding JSON alongside them.

| Scene | Mean FPS | p95 ms | Slowest 30 FPS | Render height, px |
| --- | ---: | ---: | ---: | ---: |
| Firefight ([before](roadmap/scenes/before/firefight.jpg) · [after](roadmap/scenes/after/firefight.jpg)) | 40.3 → 43.6 | 33.4 → 33.4 | 33.3 → 36 | 576 → 576 |
| Swarm ([before](roadmap/scenes/before/swarm.jpg) · [after](roadmap/scenes/after/swarm.jpg)) | 30.5 → 43.9 | 83.3 → 33.4 | 20.5 → 38.3 | 320 → 403 |
| Night ([before](roadmap/scenes/before/night.jpg) · [after](roadmap/scenes/after/night.jpg)) | 44.3 → 45.4 | 33.4 → 33.4 | 38.3 → 34.6 | 482 → 576 |
| Fog ([before](roadmap/scenes/before/fog.jpg) · [after](roadmap/scenes/after/fog.jpg)) | 52.9 → 51.9 | 33.3 → 33.4 | 43.9 → 40.9 | 482 → 482 |
| Blizzard ([before](roadmap/scenes/before/blizzard.jpg) · [after](roadmap/scenes/after/blizzard.jpg)) | 50.9 → 51.4 | 33.3 → 33.4 | 39.1 → 40.9 | 482 → 482 |
| Explosions ([before](roadmap/scenes/before/explosions.jpg) · [after](roadmap/scenes/after/explosions.jpg)) | 45.8 → 45 | 33.4 → 33.4 | 41.9 → 40 | 320 → 320 |

### Traversal and busy fights

The 108-second Hard mission 5 route uses seed 47 and deliberately moves an invulnerable soldier across the map boundary and back. Both builds crossed and returned. The separate 40-enemy benchmark starts at 1600 × 900, then allows scaling. See [original measurements](roadmap/checks/original-benchmarks.json) and [revised measurements](roadmap/checks/r1-benchmarks.json).

| Scene | Mean FPS | p95 ms | Slowest 30 FPS | Render height, px |
| --- | ---: | ---: | ---: | ---: |
| Warmup | 52.4 → 51.6 | 33.4 → 33.4 | 23.1 → 16.7 | 403 → 320 |
| Interior | 52.7 → 51.3 | 33.3 → 33.4 | 40 → 38.3 | 482 → 320 |
| Approach | 47.3 → 52.8 | 33.4 → 33.3 | 34.6 → 45 | 403 → 320 |
| Edge | 54.2 → 44 | 33.3 → 33.4 | 40.9 → 32.1 | 360 → 320 |
| 40 enemies · full | 15.5 → 13.6 | 83.3 → 133.3 | 14.8 → 13 | 900 → 900 |
| 40 enemies · repeat | 15.8 → 13.2 | 83.3 → 149.9 | 15.4 → 12.2 | 900 → 900 |
| 40 enemies · adaptive | 43.4 → 48.7 | 33.4 → 49.9 | 35.3 → 31.6 | 450 → 360 |
| 40 enemies · steady | 52.9 → 53.5 | 33.4 → 33.4 | 45 → 35.3 | 450 → 360 |

The 20-second mission 5 firefight averaged 43.1 → 51.7 FPS. Its slowest 30-frame average was 21.4 → 30.0. The edge segment slowed from 54.2 to 44.0 FPS with 91 → 109 actors. Warm-up included a 433.3 ms stall. Unscaled rendering also stayed below 30 FPS in the dense case. **Sustained 60 FPS and a 30 FPS floor are unverified.** Use Auto or Low when necessary.

### Measured rendering change

On Auto only, 34 visible ground creatures trigger cached distant leg animations. The renderer preserves close limb detail within 108 world units while high-detail animation is active. It reverts below 24 creatures. The cutoffs avoid switching every frame around a single threshold. Simulation, hit detection and the 60 Hz step are independent of this choice.

A separate seeded 96-enemy landing runs 15 warm-up frames and 30 sampled frames per build with a forced canvas readback. Mean image draws changed from 1482.5 to 624.8 (57.9% fewer). Median draw plus readback changed from 70.2 to 63.6 ms. The p95 changed from 100.5 to 74.6 ms. These timings include synchronous readback overhead.

### Endurance

The 1,505-second Low case advances all 90,300 simulation steps, moving the player and injecting eight overlapping strikes periodically. It uses protected health, sparse drawing and garbage collection at checkpoints. The destroyer departed on schedule. Retained JavaScript heap rose from 5.33 MiB on initial deployment to 8.33 MiB at 301 seconds and 9.00 MiB at the end. The final sample held 411 terrain scars and 53 actors. The relief cache occupied 7.9 MiB. These measurements exclude most graphics and process memory.

Six fresh deployments followed by a full assisted extraction were repeated at 800 × 600 Low, 1920 × 800 Auto and 1280 × 720 High. Heap samples after each group were 8.65, 9.62 and 9.70 MiB. Results establish that these stress cases completed. They do not exclude a longer-term leak. [Raw samples](roadmap/checks/endurance.txt).

## Reproduce the checks

Run from the extracted game directory. Runtime play needs no Node installation. For the development tests, install Playwright and Chromium. Copy the original unpacked project to `../original` for the optional baseline commands. Run the browser suites in sequence.

```sh
npm install --no-save --no-package-lock playwright@1.62.1
npx playwright install chromium
```

| Command | Output |
| --- | --- |
| `node tests/logic.mjs` | [Passed](roadmap/checks/logic.txt) |
| `node tests/smoke.mjs` | [Passed](roadmap/checks/smoke.txt) |
| `node tests/stealth.mjs` | [Passed](roadmap/checks/stealth.txt) |
| `node tests/graphics.mjs` | [Passed](roadmap/checks/graphics.txt) |
| `node tests/scenes.mjs ../scenes-final` | [Passed](roadmap/checks/scenes.txt) |
| `node tests/endurance.mjs` | [Passed](roadmap/checks/endurance.txt) |
| `SHOTS=docs/roadmap node tests/operations.mjs` | [Passed](roadmap/checks/operations.txt) |
| `node tests/campaign.mjs` | [Passed](roadmap/checks/campaign.txt) |
| `node tests/gear.mjs` | [Passed](roadmap/checks/gear.txt) |
| `node tests/controls.mjs` | [Passed](roadmap/checks/controls.txt) |
| `node tests/balance.mjs` | [Passed](roadmap/checks/balance.txt) |
| `node tests/combat.mjs` | [Passed](roadmap/checks/combat.txt) |
| `node tests/missions.mjs` | [Passed](roadmap/checks/missions.txt) |
| `GAME_ROOT=../original node tests/swarm-cost.mjs` | [Passed](roadmap/checks/cost-original.txt) |
| `node tests/swarm-cost.mjs` | [Passed](roadmap/checks/cost-final.txt) |
| `node tests/release.mjs` | [Passed](roadmap/checks/release.txt) |

Extended route sweep and balance trials are slower. The included trial files are an earlier integrated gameplay checkpoint. Later changes addressed the save and result handoff and local multiplayer. Run these commands to generate new records.

```sh
CAPTURE=1 PATH_LEVELS=260 node tests/missions.mjs
GAME_ROOT=../original node tests/field.mjs > before.jsonl
node tests/field.mjs > after.jsonl
```

Early overlapping development runs lost Chromium pages under memory pressure. The original smoke comparison stopped after the benchmark sections, so it supplies measurements only. The integrated smoke run passed. The failed integrated logic attempt was repeated independently and passed all 228 checks. The integrated smoke run covered 73 checks. An expanded co-op fixture once waited for a link while the drone was outside the pad. The final fixture checks that the timer stops, steers the drone back, and walks the soldier back after the respawn. See the logs above for the successful runs. Some screenshots and longer-running suites were recorded during integration, before the last save and input edits. The final unpacked launcher check runs with external requests blocked.

### Build identity

The supplied file is a ZIP without Git history. Reproducible identifiers are SHA-256 digests.

- Original upload `d7defa085c870f9f8a2f38fc61bba0458ed4b028210ce3235d4d6276a06fd121`
- [Runtime manifest](roadmap/runtime.sha256) `f25494f996654aba7576ac9baa5781645cb54e93cd250448ee65e9330638d90b`

From the extracted folder, `shasum -a 256 -c docs/roadmap/runtime.sha256` verifies the 487 runtime files. Test logs and screenshots are outside that manifest.

## Open checks

Independent players have yet to assess first-mission comprehension, death cues or balance. A [playtest sheet](playtest.md) is included. The controller checks use a simulated standard pad. Physical controllers, integrated GPUs, actual macOS and Windows desktop launches, other browser engines and a native macOS package were not tested. Co-op is a same-browser soldier and drone prototype. Joint front uses local file exchange. No hosted multiplayer or global war service is included.
