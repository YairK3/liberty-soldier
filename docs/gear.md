# Equipment and field drills · 14 December 2026

## Try a build

From [Loadout](gear/loadout.jpg), choose **Compare**, **Presets** or **Training range**. Presets hold the selected primary and its attachments, sidearm, throwable, armour, melee, booster and up to five stratagems. Save up to six names. Saving the same name updates it. Imports with missing or locked gear stay disabled until the kit is usable. An older profile needs no preset data.

Open [Compare](gear/compare.jpg) to see how a change affects the equipped build. The last three columns estimate the time between the first and final direct hits against the displayed targets at Normal mission 1 health. They assume an aware target, full magazine, all pellets landing, immediate repeat bursts and no burn or ambush bonus. They include reloads and the game's 60 Hz shot timer. Actual play adds travel, movement, aim, injuries, crowd effects and the risk of running dry. The [specialist section](gear/specialists.jpg) below the main table lists heat, blast and supply constraints.

### G10 equipment review

| Equipment | Where it helps | A stronger choice elsewhere |
|---|---|---|
| AR-7 Rifle | Mixed medium-range patrols | Marksman against a Spewer's armour |
| SG-8 Scattergun | Several light enemies close together | Rifle across an open lane |
| SMG-9 Ranger | Protect a one-handed cargo run | Marksman on a distant armoured target |
| MR-3 Marksman | Accurate first hit across open ground | Ranger while carrying cargo |
| M-90 MG | A long hold with many attackers | Rifle when a short reload matters |
| PS-4 Steward | Quiet backup with a quick reload | Magistrate against light armour |
| HR-6 Magistrate | Hard single hits from the backup slot | Steward for sustained use |
| MP-3 Hornet | Short bursts against nearby light enemies | Steward for quieter, more precise shots |
| RL-4 Rocket | Repeated attacks on heavy enemies or nests | Rail against a line of attackers |
| F-12 Flame | Ignore armour at short reach | MG across a wider approach |
| RG-2 Rail | Reach a row of advancing enemies | Arc against a scattered group |
| GL-6 Launcher | Area damage on a moving crowd | Scattergun when splash threatens the player |
| AT-3 Arc | Chain through nearby groups | Rail against an isolated distant target |
| EC-9 Lodestar | Piercing bolt without a supply dependency | Rail when several rapid follow-ups matter |
| DT-2 Gavel | A heavy target needs an immediate high-impact hit | Rocket for a prolonged fight |
| AC-5 Thresher | Repeated direct and flak damage | MG on light targets during an extended hold |
| HB-3 Searline | Sustained damage on a single exposed target | Arc on multiple moving enemies |

The original scope cost could disappear in the fixed-step timer. A stock AR-7 and the old 3× fit both took seven ticks. The new 20% interval cost takes eight ticks and costs at least one tick on every primary. Reflex trades a smaller accuracy benefit for a reload penalty. Neither optic replaces the stock choice for a fast, reload-heavy encounter.

The brake trades noise against recoil. Hush sacrifices damage and projectile speed. The hider raises recoil for a smaller noise and night-visibility gain. Quick and drum magazines trade capacity and spares in opposite directions. The grip delays reloads and the lamp increases night exposure. These are mechanical tradeoffs. Human preference and long-run pick rates remain unmeasured.

### G11 stratagem review

The following recharge times are in seconds at Hard difficulty before upgrades and modifiers. The loadout tooltip uses the selected difficulty, modifiers, ship modules and relevant perks. Jet attacks have two seconds between uses and rearm independently after the last charge.

| Role | Existing options and base limits | Tradeoff |
|---|---|---|
| Jets | Strafe ×4, cluster ×2, napalm ×2, heavy ×2. Rearm 45 | A fast line, a wide scatter, lingering fire or a single large hit |
| Orbit | Precision 25, stun 40, gas 45, barrage 70, laser 90 | Frequent point damage, interruption, area denial, sustained scatter or tracking |
| Automated defence | Mines 60, sentry 75, mortar 90, rocket sentry 100 | Position and target type affect friendly danger and wasted shots |
| Field works | Wall 75, dome 80, HMG 150, Anchor 180 | Cover and healing leave the soldier free, mounted weapons need a pilot |
| Support | Gavel 60, flame / rail / GL / Arc / Searline 110, MG / rocket / Thresher 120, Lodestar 140 | Lower replacement time for expendables, longer time for equipment that lasts |
| Mobility | Jump 90, rover 150 ×3, walker 300 ×2 | A frequent escape, fast travel or a limited armoured push |
| Other packs | Dog, supply and shield 120 each | One slot shared between automation, endurance and protection |
| Logistics | Flare 50, resupply 70 | Visibility or recovery during a longer hold |

Bonus salvo, Sunder, napalm barrage and nuke calls are earned in a mission. Extraction stays separate. No additional combat items or across-the-board cooldown changes were needed for this pass.

Use the [wall outline](gear/wall.jpg) to check the entire segment. Its direction stays fixed after the throw. Blocked terrain and access conflicts leave the code selected and spend nothing. A newly obstructed drop refunds the call. The orange circle marks a pod's landing danger, separate from a protective dome. Red areas include the possible scatter and splash. The time estimate is to first impact and uses the earliest possible offset for randomized strikes. Sticky beacons can move with a large enemy. A tracking laser can leave the first circle. Mortar and rocket sentries check the player's position again just before firing.

### G16 and G27 practice

**Operations → Field drills** opens a sequence of ten exercises. Pass a [moving patrol](gear/patrol.jpg), perform a takedown, stop an alarm, break contact with smoke, find a weak point, seal a nest, open a cache, recover samples, enter an uplink code and [board](gear/boarding.jpg). Pick any lesson, skip it, or reset after a failed attempt. Training shortens the upload to three seconds and brings the shuttle straight to the pad. A campaign extraction takes 60 seconds.

**Operations → Training range** offers [three stationary targets](gear/range.jpg) and a six-enemy live group. Compare a fitted primary to stock or try another unlocked weapon. **Try a code** temporarily adds an unlocked stratagem, including a [vehicle](gear/walker.jpg), without editing the saved loadout. Reset restores practice supplies and targets. Briefing or the pause menu returns to the selected operation. The campaign clock, order, liberation, XP, samples, lives and quit penalty stay separate. Sound, graphics and control preferences remain editable.

For the original on-drop tutorial, enable **Tutorial on next drop** in Settings. Its last card follows the actual objective and faction. Completion or skipping starts a clean live mission.

## Verification

Run `node tests/gear.mjs` from the repository root with Playwright and Chromium installed. Set `CAPTURE=1` to refresh the linked images. The fixture uses seed 161027 and steps the regular simulation at 60 Hz. It covers preset validation, equipped stats, moving after a throw, a late obstruction, cancellation, departure interruption, terrain adjustment, charge accounting, sentry checks, practice vehicle boarding, all ten lesson passes, a failed call and retry, skipping, death protection, reset and campaign handoff. It compares the saved profile before and after practice, including attempted rewards and a long-session quit.

All 24 direct-hit comparisons matched. For each of eight fitted or standard weapons the test measures actual shot and reload cadence and sends each emitted hit through the damage model for an aware Spitter, Spewer front and Brute rear. A separate live projectile check covers a blocked plate and a rear bonus. The strike tests check all eight scheduled blast patterns including scatter and splash, with targeting at levels zero and three.

For a separate scripted Mission 1 run, see [field trials](balance.md) and run 1 in [the integrated results](balance/integrated.jsonl). The Normal starter kit reached the shuttle at 189 seconds with no deaths. These are automated checks with scripted reactions and known objective positions. They establish a playable route. A first-time human player's ability to finish unaided remains unverified.
