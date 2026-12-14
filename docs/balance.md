# Field trials · 14 December 2026

## What changed

On Normal a fresh soldier starts with six reserve lives. One life comes back after 135 seconds below capacity and the supply pod takes 63 seconds to recharge. A field cache restores up to four rifle magazines, two grenades and two stims in one visit. Approach the gold square to see the exact [refill](balance/supply.jpg) for the current kit. If everything is full the cache gives samples. Heat halves the refill with each item rounded up. Logistics III doubles the refill. A courier wreck restores up to 75% of reserve capacity, one stim and two common samples. Bonus magazines survive partial refills.

At five minutes to departure, start planning a last resupply. At one minute the warning names the closing window. After the destroyer leaves, reinforcements and fresh supply requests end. Pods already on the ground, packs, caches and the extraction call still work.

- **Recon** — Sneak and tag a patrolling enemy. The [heading and group size](balance/recon.jpg) disappear if the target starts investigating, enters combat or loses its tag. The arrow shows its current destination, which may change at the next waypoint.
- **Brood** — Break contact with smoke, move away from melee pressure and close holes before the next breach.
- **Tithe** — Bailiffs stand off in ranks and stagger their volleys. Move across the firing lines or break sight, flank Assessors and attack fabricator vents. Caller markers distinguish a drop from a breach.
- **Cantor hunt** — Sidestep the [locked charge lane](balance/charge.jpg) or leave the [resonance circles](balance/resonance.jpg) before impact. At half health the Cantor calls a pack and can mark three locations. A collision with terrain or the end of an attack exposes its core to double damage for 1.9 seconds, falling to 1.45 in phase two. A kill drops two common samples and one rare, grants a 45-second radar sweep and retains the mission's bonus strike.

## Comparable runs

The [original](balance/baseline.jsonl) and [integrated checkpoint](balance/integrated.jsonl) each contain 40 seeded Chromium simulations on the same machine. Each of four difficulties has eight unmodified starter scenarios, with five Brood missions on levels 1, 8, 5, 2 and 3 and three Tithe missions on levels 1, 3 and 2. The eight extra variants are outside the means. Faction overrides hold layouts and mission types comparable. The two builds share the same inputs policy and seed per level. Changes to game logic can consume randomness in different orders. These trials capture the combined changes to the game, including pacing and pathfinding.

The driver moves, aims, launches call-ins, fights, completes tasks and boards through game logic. It gets precise enemy positions and reads terminal and call-in codes, can react every 1/60 second and skips presentation. It never teleports, forces a win, adds supplies or overrides damage. Its 540-second cutoff is a test budget. All attempts, including losses and cutoffs, count toward the means. **These samples cannot establish player completion rates.** The roadmap's target ranges still need human testing.

| Build | Tier | Wins / 8 | Deaths | Seconds | Rounds | Grenades | Stims | Heavies | Calls begun / completed | Supply requests |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Original | Easy | 8 | 0.12 | 214 | 298 | 7.62 | 2.88 | 5.25 | 1.00 / 0.50 | 2.12 |
| Integrated | Easy | 8 | 0.00 | 203 | 328 | 7.88 | 2.50 | 3.88 | 0.75 / 0.12 | 2.25 |
| Original | Normal | 8 | 0.38 | 247 | 410 | 7.50 | 5.38 | 7.00 | 1.50 / 0.62 | 2.25 |
| Integrated | Normal | 8 | 0.25 | 206 | 364 | 7.88 | 4.88 | 5.25 | 1.00 / 0.12 | 2.25 |
| Original | Hard | 7 | 2.00 | 269 | 492 | 6.75 | 8.75 | 7.25 | 1.75 / 0.62 | 2.25 |
| Integrated | Hard | 8 | 1.62 | 234 | 464 | 8.12 | 9.38 | 7.38 | 2.00 / 0.50 | 2.50 |
| Original | Extreme | 5 | 2.12 | 217 | 397 | 3.50 | 8.75 | 8.00 | 1.75 / 0.12 | 2.00 |
| Integrated | Extreme | 3 | 2.88 | 167 | 377 | 3.62 | 9.00 | 8.38 | 2.12 / 0.50 | 2.00 |

Heavies count unique units seen by the simulation, including spewers. Rounds track decreases in loaded ammo. Calls count observed hostile callers and completed alerts. Supply requests count launches attempted when ready. The driver visits caches only when already nearby, so the isolated checks below carry more weight for cache behavior.

The original had 36 wins, two losses and two timeouts during Tithe escorts. The checkpoint had 35 wins, five losses and zero timeouts. Extreme ended earlier because of losses at the relay, a tower, two escorts and one extraction defense. The four-modifier Extreme uplink still permitted extraction, with three deaths, 340 rounds, five grenades and four stims over 240 seconds. That case combines Swarming, Glass Cannon, Frenzied and Long cooldowns. Other combinations and maps can still present traps.

## Loadout and route comparisons

Each row below is one integrated Normal run. Quiet means sneaking near enemies and holding fire against distant unaware units. The driver still fights. The upgraded kit pairs a marksman rifle and revolver with Armory II, Logistics I and Signal Scramblers I. Swarming plus Frenzied uses the starter kit.

| Faction and level | Approach | Seconds | Rounds | Grenades | Stims | First detected at | XP |
|---|---|---:|---:|---:|---:|---:|---:|
| Brood 1 | Loud | 189 | 212 | 7 | 2 | 18 s | 407 |
| Brood 1 | Quiet | 192 | 163 | 7 | 2 | 11 s | 407 |
| Brood 1 | Upgraded | 190 | 78 | 7 | 1 | 132 s | 472 |
| Brood 1 | Swarming + Frenzied | 171 | 233 | 7 | 3 | 10 s | 416 |
| Tithe 1 | Loud | 172 | 306 | 5 | 2 | 7 s | 399 |
| Tithe 1 | Quiet | 181 | 178 | 5 | 5 | 10 s | 394 |
| Tithe 1 | Upgraded | 180 | 81 | 5 | 1 | 21 s | 341 |
| Tithe 1 | Swarming + Frenzied | 173 | 264 | 5 | 3 | 8 s | 352 |
| Brood 5 | Loud | 257 | 587 | 11 | 7 | 5 s | 538 |
| Brood 5 | Upgraded | 219 | 138 | 17 | 7 | 10 s | 499 |
| Brood 8 | Loud | 291 | 709 | 11 | 13 | 5 s | 519 |

Both Cantor loadouts killed the boss and extracted without dying. The starter completed the hunt at 37 seconds and the upgraded kit at 27. Both had the same call-in choices. On level 1, the quieter route saved ammunition on both maps but attracted the Brood earlier. The Tithe quiet run used three more stims. The longer cell mission consumed over three times as many rounds and six times as many stims as the starter Brood uplink.

The starter Brood uplink returned 289, 407, 544 and 606 XP across the four tiers. That works out to about 91, 129, 187 and 182 XP/minute. Extreme's time cost and deaths can offset its XP premium. The extraction multiplier pays 10, 10, 15 and 19 common samples respectively for ten carried without upgrades or modifiers. Rare samples are rounded separately. Risk remains high for an unprepared team on Extreme.

## Focused checks

- Across planets 1–12, 10,000 evenly spaced draws per faction, planet and tier measured the ambient heavy mix independently of map events. The sharpest step was planet 2 to 3, when spewers and Levies enter their respective pools. Brood increases were 2.98, 4.29, 4.87 and 5.23 percentage points. Tithe increases were 3.27, 4.82, 5.54 and 6.01. Both plateau after planet 10. Scripted waves and objectives can add separate spikes.
- On the same level 1 layout, two Skitters closed to a mean range of 121 world units after one second. Two Bailiffs stayed at 266 with four hostile bolts and staggered starts. Machine fabricators, objective substitutions through level 21 and cross-faction cleanup passed. Coda remains disabled by default. The isolated test briefly enabled it and checked spires, a shield break without spillover, recharge, a telegraphed blink, stun interruption and rift arrivals.
- Supply fixtures covered empty, partial, upgraded and full inventories, heat, duplicate pickup, packs, pod consumption and extraction after departure. Encounter fixtures verified a charge hit, recovery damage, half-health reinforcement, stationary warning zones, dodging, one reward and a clean retry. Screenshots are staged fixtures.

Run from the project root with Playwright and Chromium installed. Use the extracted original build as the comparison directory. Run scenarios in order for comparisons. Shared engine state can affect an isolated replay.

```sh
node tests/balance.mjs
node tests/balance.mjs docs/balance
GAME_ROOT=../original node tests/field.mjs > before.jsonl
node tests/field.mjs > after.jsonl
```
