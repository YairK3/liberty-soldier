# Combat feedback, recovery and audio

Run `node tests/combat.mjs` from the project root with Playwright and Chromium installed. Set `CAPTURE=1` to refresh the four images. The 14 December 2026 local run passed **47 checks** in Chromium at 1280 × 720 with seed 31808 on Normal. The script controls the simulation clock, creates encounters and advances selected systems. It uses the game's damage, respawn, pickup, mission, rendering and audio functions.

## G03 · Reading a fight

A barred ring and **DEFLECTED** mean the hit failed to penetrate. A slash means half damage, a cross means a regular hit and a diamond means a critical hit. Weak points and ambushes get distinct tags. Front plating stronger than the body breaks after penetrating frontal hits take 45% of maximum health from a surviving enemy. Deflections add no wear. Breaking a plate reduces that enemy's front rating to its body rating. The test checked that a second target retains the original protection.

In both captures, the Brute on the right deflected the hit. The Charger on the left lost its plate. The lower right target took a weak point hit and the one above the player staggered. The arrowhead indicates incoming damage. Small chevrons track hostile shots, triangles mark mines and the nearest hazard of each kind gets a label. Gas has a dashed outline and fire has a solid outline. The game draws these indicators after lighting, explosions and flash effects, with up to four enemy event tags at once.

| Low, sound off, flash and shake off | High, same settings |
| --- | --- |
| ![Low preset, combat](combat/low.jpg) | ![High preset, combat](combat/high.jpg) |
| ![Low preset, death recap](combat/recap-low.jpg) | ![High preset, death recap](combat/recap.jpg) |

The soldier lost a shield to acid, took a Brute strike and died to their own grenade. The recap shows the three latest damage groups within eight seconds. It counts actual damage through the last point of health and separates shield loss. Consecutive fire ticks are grouped. The script verified the arm injury, four dropped entries, a single self-inflicted death, input cleanup and a fresh history on the next life. A separate Tithe mission attributed the fatal bolt to a Bailiff.

## G08 · Reinforcement and recovery

The pod ranks up to 64 legal candidate spots near the death, preferring space away from hostiles and hazards. It warns during descent and permits deliberate steering into danger. Landing corrects blocked sites. In a fully surrounded area the safest available point can still be dangerous.

- With 22 Hunters and a fire covering the body, the chosen site was clear and more than 180 world units away. Steering moved the pod. A gas patch added during descent triggered a warning. Another case checked the armed Sunder radius.
- Protection started at 1.5 seconds after touchdown. Damage remained blocked after 89 simulation ticks at 60 Hz and applied after 91 ticks.
- One death produced one support item, one pack and one sample bundle even after a repeated death call. The script moved the player to the recovery point, reclaimed the same items with 31 rounds, four common and one rare sample, then retried a stale pickup. A separate case checked an out-of-bounds drop and later obstruction.
- Terminal progress stayed at 60% and the extraction clock kept running when updated. The pod could not board the shuttle before landing. The next death exhausted the reserves and banked two common samples on failure. Death after the destroyer departed ended a separate mission.

## G18 · Audio checks

Faction calls, heavy arrivals, landing warnings and other urgent sounds use the effects volume and bypass the explosion muffle. Nearby warnings briefly reduce routine effects to 46% and the supplied score to 42% of their current settings. Final life reduces the score to 58% before this additional ducking. The existing exploration, combat and extraction music remains intact. Blown grit and cracking ice accompany the ash and frost ambience.

A Web Audio analyser sampled the master output with music volume zero and effects at full level. The quiet sample included a low magazine alert. The crowded case included repeated explosions, bolts, overlapping faction calls, a plate fracture and a landing warning.

| Condition | Observed absolute peak, full scale 1 |
| --- | ---: |
| Quiet | 0.03145 |
| Crowded | 0.19626 |
| Master muted | 0 |
| Effects at zero | 0.00021 |
| Paused | 0 |
| Mission reset | 0.00053 |

The number of looping buffer sources started stayed at three across four additional deployments. Values vary with real-time scheduling. The test looks for headroom, decay below the thresholds in the script and stable loop counts. It cannot rule out every transient or measure perceived loudness on speakers. The images were reviewed at both presets. Independent player comprehension, physical listening tests and unassisted full missions remain outside this fixture.
