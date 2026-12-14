# Field guide and mission checks

## Plan the approach

Open the tactical map during the first three minutes. Dashed routes lead from the landing zone to a nearby primary objective in gold and a radar mast in blue when present. The Cantor still has to be found by tracking its signal. The paths account for static obstacles. Watch for patrols, new emplacements and hazards. Idle patrols avoid picking the landing zone as a destination, but pursuers can still follow you there.

![Tactical map with the landing zone, primary and optional sites](missions/routes.jpg)

## Dead Circuit

Every seventh chapter has an industrial complex on the planet's existing terrain. Steel decks amplify sprinting. The striped fences block sight and movement. Walk around either end or break through and risk drawing attention. A destroyed gate stays down until the next deployment.

| Approach | What to do | Reward carried to extraction |
| --- | --- | --- |
| Cut the fuses | Enter the codes at A and B in either order. Break line of sight with nearby alerted enemies first. | One rare sample |
| Override | Enter the code at H to trigger the alarm. Hold the deck for a total of 24 seconds within 90 seconds. Leaving pauses progress and the deadline keeps running. | Two common samples |

Committing to the hub closes the fuse route. Missing the deadline fails the mission. Both successful routes grant a bonus call-in. Clear the remaining nests or fabricators and extract to bank the samples.

![Fuse station with a striped gate, two flank routes and a metal deck](missions/sabotage.jpg)

## Recover and extract

- Return to an uplink or relay to resume progress. A dropped core gets a recovery marker. The game periodically moves blocked cores to clear ground.
- After losing the Cantor, follow the tighter, faster tracking pulses. At shelters, clear the door and return for the next group. Watch the loss limit on the objective card.
- Preview the Sunder pod's actual landing point. Once armed, get outside the marked blast area. Dispatch it before the destroyer leaves or the mission can fail.
- Look for brackets around live holes, vents and prongs. Clear infrastructure early to reduce defenders available to local alarms.
- Prepare defenses before calling the Heron at the marked terminal. Infantry, specialists and a heavy escort arrive in three pushes. The bearing identifies the lead group. Hold the green ramp rectangle for one uninterrupted second to board.

![Landed Heron and boarding zone](missions/ramp.jpg)

## Verification

Run from the game directory with Playwright and Chromium installed. The first command checks levels 1–40. The second reproduces the extended sweep and refreshes these captures. The shared logic suite also checks route generation for the natural rotation.

```sh
node tests/missions.mjs
CAPTURE=1 PATH_LEVELS=260 node tests/missions.mjs
```

[Recorded results](missions/verification.txt) come from a scripted Chromium run at 1280 × 720 on Low, Normal difficulty, no modifiers, with the main frame loop frozen. The fixture uses seed 73 and resets mission randomness to `level * 71 + 73`. It advances simulation steps directly. These checks establish specific state transitions and timings. They do not measure human completion rates.

### Generation and objectives

The sweep covered levels 1–260 under natural rotation, forced Brood and forced Tithe. Across 780 generated maps, 36,285 reachable-target checks passed on a 20-unit walking grid. The checks include pickups, objective sites, optional structures, active weak points, extraction terminals and ramps. Civilian route segments also passed clearance checks. An earlier test flagged vaults on Tithe 202 and Brood 210 using a 70-unit interaction radius. The game accepts 82 units, and both seeds passed with that correction. This sweep addresses static geometry. Temporary obstructions and all possible level numbers remain outside its coverage.

Objective fixtures move the soldier directly and remove opposition where necessary. They cover an interrupted uplink, out-of-bounds and rock-blocked core drops, relay delivery and resumption, Cantor reacquisition, shelter group readiness, 12 rescues with zero losses, Sunder landing against preview, escape, and failure after departure without a charge.

On Tithe 7 and Brood 14 and 28, each sabotage run checked two flanks, gate collision and sight, a live breach, repeat damage, moving the camera away and back, deck noise, both successful choices, single payouts, an expired deadline and a fresh retry. The tests enter codes and check the handoff to extraction. They isolate objective logic from combat.

### Alarm response

Each alarm probe requested six defenders and received five after Normal scaling. The soldier waited at the landing zone. The table gives the first assigned unit inside 180 units of the target. Zero means local guards were already there.

| Alarm | Level | Arrival in seconds | Dispatch budget in seconds |
| --- | ---: | ---: | ---: |
| Uplink | 1 | 1.22 | 14 |
| Relay | 8 | 2.07 | 17 |
| Shelter | 3 | 1.70 | 7 |
| Sunder | 2 | 0.00 | 9 |

### Full extraction clock

Three level-one fixtures advanced 3,780 consecutive 60 Hz ticks each, including the full 60-second countdown. They used completed objectives and an invulnerable, stationary soldier. The busy map retained its existing guards and patrols. In the late case, the soldier moved to the landing zone at second 2 and returned to the pad at second 58.

| Scenario | First entry within 330 units of the pad per push, seconds | Heavy entry, seconds | Peak population / cap | Door gun shots / damaging hits / kills |
| --- | --- | ---: | ---: | ---: |
| Cleared Brood | 1.12, 26.17, 51.03 | 51.98 | 42 / 92 | 86 / 59 / 37 |
| Busy Tithe | 0.97, 26.00, 50.98 | 51.97 | 70 / 92 | 86 / 44 / 22 |
| Late return, Brood | 1.12, 26.08, 51.13 | 51.73 | 42 / 92 | 86 / 60 / 32 |

Each push added 14 offscreen enemies from at least two compass sectors. Duplicate calls at launch and after landing added none. The tests also interrupted boarding by toggling the death flag, confirmed the progress reset, and finished boarding. No other allied guns were present. The door gun performed especially well against stationary clusters near the ramp. Mobile human play and different defensive loadouts could change those outcomes.
