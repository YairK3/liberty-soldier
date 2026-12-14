# Liberty Soldier | Gameplay roadmap for Codex

**Repository** [YairK3/liberty-soldier](https://github.com/YairK3/liberty-soldier)

**Reference build** [7b97ad9](https://github.com/YairK3/liberty-soldier/commit/7b97ad9709a616ba290407a128c6aacf999b85b8) · 14 December 2026

**Purpose** Give each Codex chat a self-contained assignment. This document is a backlog. Only implement the task the user selects.

## Start a new chat

Paste the following prompt. Replace `TASK_ID` with an available task ID. You can also select a specific bullet, such as “G06, evacuation only.”

> Work on YairK3/liberty-soldier. Implement TASK_ID from the repository’s ROADMAP.md. Claim the task, update its checkboxes and record the PR and test evidence. Read AGENTS.md first and follow the shared instructions in this file. Check the latest main and open PRs. Verify what already works, implement the missing behavior, add regression tests, and run the required checks. Use one new branch and one PR. Do not merge. Report the PR link, tested commit, evidence against each acceptance check, and anything you could not verify. Leave all unrelated tasks alone.

If a request arrives without a task ID or a clear assignment, ask which task to work on. If the user asks what to do next, recommend the first unclaimed TODO P0 task that does not conflict with open work. If a selected task is already complete, show the evidence and identify any remaining gap before changing code.

## Task tracker

Read the row and the [tracking rules](#tracking-rules) before starting. The table on `main` records merged updates. **Always check remote branches and open PRs too.** A claim on another branch is visible before its PR lands.

| ID | Priority | Task | Status | Owner / branch | PR and verification |
|---|---|---|---|---|---|
| G01 | P0 | [Enemy navigation and tactics](#g01--enemy-navigation-and-tactics) | 🟢 DONE | `claude/g01-navigation` | [#21](https://github.com/YairK3/liberty-soldier/pull/21) · [CI passed](https://github.com/YairK3/liberty-soldier/actions/runs/49323133161) · `7b97ad9` |
| G02 | P0 | [Stealth, detection and rewards](#g02--stealth-detection-and-rewards) | 🟢 DONE | `claude/g02-stealth` | [#19](https://github.com/YairK3/liberty-soldier/pull/19) · [#23](https://github.com/YairK3/liberty-soldier/pull/23) · `0372b11` · all five suites passed |
| G03 | P0 | [Combat clarity and death feedback](#g03--combat-clarity-and-death-feedback) | ⬜ TODO | — | — |
| G04 | P0 | [Difficulty and balance](#g04--difficulty-and-balance) | ⬜ TODO | — | — |
| G05 | P0 | [Mission pacing and extraction](#g05--mission-pacing-and-extraction) | ⬜ TODO | — | [#20](https://github.com/YairK3/liberty-soldier/pull/20) added three waves · pacing and balance remain |
| G06 | P0 | [Objective reliability and procedural maps](#g06--objective-reliability-and-procedural-maps) | ⬜ TODO | — | — |
| G07 | P0 | [Movement, aiming and interaction](#g07--movement-aiming-and-interaction) | ⬜ TODO | — | — |
| G08 | P0 | [Death, respawning and recovery](#g08--death-respawning-and-recovery) | ⬜ TODO | — | — |
| G09 | P0 | [Performance and stability](#g09--performance-and-stability) | ⬜ TODO | — | — |
| G10 | P1 | [Weapon identity and attachments](#g10--weapon-identity-and-attachments) | ⬜ TODO | — | — |
| G11 | P1 | [Stratagem balance and usability](#g11--stratagem-balance-and-usability) | ⬜ TODO | — | — |
| G12 | P1 | [Supplies and logistics](#g12--supplies-and-logistics) | ⬜ TODO | — | — |
| G13 | P1 | [Vehicles and mounted equipment](#g13--vehicles-and-mounted-equipment) | ⬜ TODO | — | — |
| G14 | P1 | [Progression and rewards](#g14--progression-and-rewards) | ⬜ TODO | — | — |
| G15 | P1 | [War map and campaign decisions](#g15--war-map-and-campaign-decisions) | ⬜ TODO | — | — |
| G16 | P1 | [Practical onboarding](#g16--practical-onboarding) | ⬜ TODO | — | — |
| G17 | P1 | [HUD and information priority](#g17--hud-and-information-priority) | ⬜ TODO | — | — |
| G18 | P1 | [Audio and atmosphere](#g18--audio-and-atmosphere) | ⬜ TODO | — | — |
| G19 | P1 | [Controls and accessibility](#g19--controls-and-accessibility) | ⬜ TODO | — | — |
| G20 | P2 | [Mission variety](#g20--mission-variety) | ⬜ TODO | — | — |
| G21 | P2 | [Faction differentiation](#g21--faction-differentiation) | ⬜ TODO | — | — |
| G22 | P2 | [Environments with gameplay impact](#g22--environments-with-gameplay-impact) | ⬜ TODO | — | — |
| G23 | P2 | [Interactive environments](#g23--interactive-environments) | ⬜ TODO | — | — |
| G24 | P2 | [Elite encounters and bosses](#g24--elite-encounters-and-bosses) | ⬜ TODO | — | — |
| G25 | P2 | [Endgame and replayability](#g25--endgame-and-replayability) | ⬜ TODO | — | — |
| G26 | P2 | [Player identity and customization](#g26--player-identity-and-customization) | ⬜ TODO | — | — |
| G27 | P2 | [Training range](#g27--training-range) | ⬜ TODO | — | — |
| G28 | P3 | [Online co-op](#g28--online-co-op) | ⬜ TODO | — | — |
| G29 | P3 | [Persistent community war](#g29--persistent-community-war) | ⬜ TODO | — | — |
| G30 | P3 | [Additional modes](#g30--additional-modes) | ⬜ TODO | — | — |

### Tracking rules

Use the branch name as the owner so two chats using the same GitHub login can distinguish their work. Only change the assigned row and its task section, except when recording a verified prior merge. Keep previous PR links and checked items.

1. **⬜ TODO** means available work remains. Fetch origin and check this table, remote `claude/gNN*` branches, and open and merged PRs mentioning the ID. Read the remote branch’s `ROADMAP.md` if it differs from main. An active claim takes precedence over TODO on main. Never take over another chat’s work without checking with the user.
2. **🟡 IN PROGRESS** means claimed. Use one predictable branch per task, using the pattern `claude/gNN`. Before gameplay edits, update the row with status, branch and scope. Commit the claim and push the new branch. Confirm the remote points to your claim commit. If another agent won the push, stop and coordinate. Do not force-push. For a later slice, use a new suffix if the old branch was already merged.
3. Check each completed subtask with `[x]` as you verify it. Split a partly completed bullet into finished and remaining work. Keep untested items unchecked. Record a short dated note under the task with scope, tested SHA, commands, results and any limitations. Put detailed evidence in the PR.
4. **🔴 BLOCKED** means work cannot proceed. Record the precise blocker, completed checks and next action. Push that update to the task branch when possible. If pushing fails, report that the claim is local only. Resume with IN PROGRESS when resolved.
5. **🔵 IN REVIEW** means the selected work is tested and the PR is open. Put the ID in the PR title. After opening it, add the linked PR number and test summary to the row, then commit and push that documentation change to the same branch. Check CI on the final head. If the PR closes unmerged, release the claim or record the blocker. Never mark an unmerged task DONE.
6. **🟢 DONE** requires a merged PR on `main`, verified acceptance checks and no remaining required scope. The agent handling or confirming the merge must fetch origin, verify the PR’s merged state and commit on `origin/main`, then record DONE, PR, merge SHA and results. For a partial merge, return the row to TODO or BLOCKED with the remaining scope and evidence. Do not count a prototype as a complete expansion.
7. **After merge** a closed branch cannot update main. Carry the verified status change in the next authorized PR or a separate documentation PR if authorized. Never push directly to main or merge a PR just to update the tracker. If a merge happened outside the chat, the next agent must reconcile its status before assigning work. State any pending tracker update in the handoff.

This is a manual workflow. A local edit alone cannot reserve work for other chats. A green build alone cannot establish completion.

## Shared instructions for every chat

1. Read the repository’s current `AGENTS.md`. Fetch origin, inspect `origin/main`, the last 15 commits, the last three changelog diffs, remote branches, open PRs and their changed files. Check for local edits. Preserve other people's work.
2. Start from current main on your own `claude/...` branch. Avoid editing files another PR is changing. Flag unavoidable overlaps. Never force-push another person's branch. Only merge if explicitly instructed in the current conversation.
3. Reproduce the problem or record the current behavior first. These are proposed improvements, not a list of verified defects. Read the relevant systems before adding new ones. Reuse existing helpers and settings. File references below are starting points, relative to `js/` unless otherwise specified.
4. Keep changes limited to the selected task. For a large expansion, deliver the stated first playable slice and document what remains. Do not enable unfinished features globally. Do not infer authorization to deploy, publish, purchase services or change production data.
5. Add focused regression tests. Use fixed seeds and record the mission level, faction, difficulty, equipment and inputs for reproducible scenarios. Follow the test and reporting instructions below. Update the changelog and cache versions where required by `AGENTS.md`.
6. Follow the tracking rules above. Future chats should be able to recover the owner, progress, verification and next step from GitHub alone.

### Existing behavior to protect

- The game uses plain JavaScript, classic scripts, canvas and a fixed 60 Hz simulation. Preserve update timing, streamed terrain, spatial queries, adaptive graphics and the separation of simulation and rendering. Avoid expensive per-enemy work on every tick.
- Preserve seeded world layouts unless the task changes generation deliberately. Keep the introduction, tutorial, optional objectives, Daily Ops, war map, mission results and save migration working.
- Preserve existing saves under `hive_drop_v1`. Default and validate new fields. Keep stable equipment IDs and test an older save. Avoid irreversible progression changes.
- The reference build is single-player with bugs and Tithe machines active. Coda is disabled by default. Inspect the latest branch for changes. If multiplayer exists, preserve host authority and client mirroring.
- Patrols start on the map. Physical nests and fabricators produce defenders. Do not restore ambient player-centered spawning, random breaches, tremor spawns or unrestricted reinforcement chains.
- A detecting patrol member or guard can signal for help. Preserve the visible and audible warning, three-second interruption window, cancellation on death, shared cooldown and mission cap. Keep faction-specific breaches, dropships and rifts behind completed calls.
- Ordinary objective alarms rally defenders toward the event. Extraction deliberately brings **three fresh waves**, even on a cleared map, at the shuttle call, 35 seconds left and 10 seconds left. Keep offscreen entry, the population limit and successful boarding. No recurring waves after landing.
- Preserve the normal 25-minute mission clock and the consequences of destroyer departure unless explicitly asked to change them.

### Testing and definition of done

Run from the repository root. Use the current repository instructions if commands have changed.

```sh
# First-time setup if needed
npm i --no-save playwright
npx playwright install chromium

# Required before opening a PR
node tests/logic.mjs
node tests/smoke.mjs

# Graphics changes and performance-sensitive work
node tests/graphics.mjs
node tests/scenes.mjs /tmp/liberty-scenes
```

- Run heavy browser suites sequentially. Compare performance on the same machine, resolution, preset and seeds. Report average FPS, p95 frame time and worst sustained slowdown. Check busy fights and long traversal for simulation changes.
- Exercise the selected task in real gameplay as well as isolated tests. For broad gameplay changes, play at least three relevant missions, covering both active factions when applicable. Use normal health and standard equipment for balance claims. Label any teleports, scripted kills, invulnerability, clock skips or forced objectives.
- Include screenshots for visual changes in the PR and final report. Show before and after where useful. Do not hide failures, relax assertions to get green tests, or claim untested behavior works. Follow the repository rule against opening a PR with failing tests.
- Report what changed, what remained unchanged, tested commit, exact checks and results, unresolved risks, and PR link. If blocked, explain what still needs verification.

## Priority and order

| Priority | Tasks | Focus |
|---|---|---|
| P0 | G01–G09 | Reliable, readable and fair missions |
| P1 | G10–G19 | Equipment, progression, onboarding and usability |
| P2 | G20–G27 | More variety, deeper systems and replayability |
| P3 | G28–G30 | Optional large expansions |

**Suggested order** With G01 merged, start with movement and combat clarity. Then tackle stealth, objective reliability and recovery. Measure pacing and difficulty before changing rewards. Run performance checks throughout. Balance existing equipment before expanding the arsenal.

**Parallel chats** Assign separate IDs and check file ownership. G01/G02/G07/G08 often touch the same entity code. G04/G05/G06 share mission logic. G13/G14/G16/G17/G19 can overlap in menus or input. Sequence conflicting work and rebase on the newly merged main. Shared version and changelog edits need special care.

## P0 · Core gameplay

### G01 — Enemy navigation and tactics

**Start with** `04b-navigation.js`, `03-world.js`, `04-entities.js`, `04f-machines.js`, `05c-emplace.js`, `06-mission.js`.

- [x] Reproduce blocked movement around rocks, walls, wrecks and narrow passages. Detect lack of progress and choose an alternate reachable route. Budget route searches across ticks.
- [x] Improve separation and approach angles in crowds. Keep small bugs swarming, hunters flanking, heavy units pressuring defenses, and ranged units seeking useful positions.
- [x] Handle moving vehicles, temporary barriers and hazards. Preserve attack warnings and recovery windows. Avoid giving enemies knowledge of unseen player movement.

**Accept when** Groups reach a reachable target around obstacles, avoid persistent pileups, recover when a route opens and cannot walk through cover. Compare swarm performance before and after.

**14 December 2026 · G01 completed.** [PR #21](https://github.com/YairK3/liberty-soldier/pull/21) merged as [7b97ad9](https://github.com/YairK3/liberty-soldier/commit/7b97ad9709a616ba290407a128c6aacf999b85b8). The PR reports 227 logic checks, 73 smoke checks, graphics and all six scenes passing. Eight of eight units arrived in each of seven obstacle layouts. Smoke broke tracking in the Tithe test. Search is local and bounded. Large mazes and every moving collision were not exhaustively tested. Recheck combat pressure under G04.

### G02 — Stealth, detection and rewards

**Start with** `04i-stealth.js`, `04-entities.js`, `08b-daynight.js`, `06-mission.js`, `10-hud.js`.

- [x] Make unaware, suspicious, investigating, alerted and searching behavior distinguishable. Store sound origins and last known positions. Resume patrols after unsuccessful searches.
- [x] Check sight cones, smoke, cover, darkness and weather. Improve overlapping cone readability and identify the detecting enemy and active caller in a crowd.
- [x] Show interrupted-call feedback and test caller death, cooldown, mission cap and reset ([#19](https://github.com/YairK3/liberty-soldier/pull/19), logic and smoke passed).
- [x] Check simultaneous spotters, stun behavior and readability of the cancellation cue during large fights.
- [x] Track undetected objectives, takedowns and interrupted calls. Reward distinct accomplishments once. Compare quiet and loud progression without encouraging repeated alarm farming.
- [ ] Optional follow-up after baseline tuning: prototype a suppressor, decoy, quiet armor or recon tool. Keep temporary camouflage as a separate experiment.

**Accept when** A player can bypass a moving group, perform a silent takedown, escape pursuit and cancel a call. A completed call still produces the correct faction response. Compare quiet and loud runs on the same map.

**14 December 2026 · G02 completed.** [PR #23](https://github.com/YairK3/liberty-soldier/pull/23) merged into main as [0372b11](https://github.com/YairK3/liberty-soldier/commit/0372b1155b49cb79bd6c32aa9466f1a9c4ad5734). The merged files match tested commit `8d0215e`. All five Node suites passed, including `tests/stealth.mjs`, `tests/logic.mjs` (227 checks), `tests/smoke.mjs` (73 checks), `tests/graphics.mjs` and `tests/scenes.mjs` (six scenes).

Seeded scenarios verified patrol bypass, silent melee, escape through smoke, patrol resumption, call interruption and both faction responses. The cancellation message remained readable with 56 staged enemies. On the same mission 1 uplink, the quiet run earned 260 XP and the loud run earned 250 XP. Both used a teleport and forced extraction to isolate scoring. Full unassisted balance remains unmeasured. Equipment experiments are optional.

### G03 — Combat clarity and death feedback

**Start with** `04-entities.js`, `04c-injury.js`, `08-fx.js`, `09-render.js`, `10-hud.js`, `01a-audio.js`.

- [ ] Distinguish regular hits, weak points, blocked shots, armor breaks, shield loss and stagger through shape, sound and motion.
- [ ] Keep the player, incoming damage direction, enemy attack warnings, mines, fire and gas visible during overlapping explosions. Separate hostile and friendly projectiles.
- [ ] Add a compact death recap with recent damage, source, self-damage, injury context and dropped equipment or samples. Clear history between lives and missions.

**Accept when** Testers can explain a deflection and a death on both low and high graphics. Essential cues remain readable with audio muted or reduced effects enabled.

### G04 — Difficulty and balance

**Start with** `02-data.js` (`DIFFS`), `04-entities.js`, `06-mission.js`, `06c-missions2.js`.

- [ ] Establish baselines for completion, deaths, mission length, ammunition, stims, heavy enemies and calls. Compare starter and upgraded equipment, stealth and loud play, and optional modifiers.
- [ ] Tune enemy composition, recovery time, supplies and payouts together. Avoid relying solely on health increases. Keep difficulty-specific numbers in the existing table.
- [ ] Look for abrupt jumps between adjacent planets and combinations that deny reasonable escape. Check that higher risk pays enough to justify it.

| Difficulty | Intended feel | Initial completion hypothesis for familiar players |
|---|---|---|
| Easy | Learn and recover | 90–98% |
| Normal | Starter gear remains viable | 70–85% |
| Hard | Planning and loadouts matter | 45–65% |
| Extreme | Mastery and resource management | 20–40% |

**Accept when** Results include sample sizes and comparable before/after runs. Treat the ranges as hypotheses. Do not infer completion rates from a few scripted missions.

### G05 — Mission pacing and extraction

**Start with** `03-world.js`, `05-callins.js`, `06-mission.js`, `06b-objectives.js`, `06c-missions2.js`, `06d-poi.js`.

- [ ] Separate the landing zone from unavoidable fights. Provide useful recon information, alternate routes, quiet regrouping areas and worthwhile exploration.
- [ ] Measure defender arrival against uplink progress, relay activation, civilian releases and Sunder landing or arming. Avoid waves arriving after the fight is over.
- [x] Send three fresh offscreen waves even on a cleared map and stop at landing ([#20](https://github.com/YairK3/liberty-soldier/pull/20), Normal regression counts 0 → 14 → 28 → 42 → 42).
- [ ] Differentiate the three extraction pushes with infantry, specialists and a final heavy threat. Let players prepare defenses. Check arrival angles and door-gunner effectiveness.
- [ ] Keep destroying infrastructure meaningful before extraction. Tune wave size through `DIFFS` and preserve the hard cap.

**Accept when** Test a cleared map, a busy map and a player returning late to the pad. Confirm each wave fires once, reaches the fight, and stops spawning at landing. Play the full 60 seconds without skipping time.

### G06 — Objective reliability and procedural maps

**Start with** `03-world.js`, `06-mission.js`, `06b-objectives.js`, `06c-missions2.js`, `06d-poi.js`.

- [ ] Validate reachable terminals, collision clearance, paths to objectives and recoverable item drops across seeded maps. Extend the generation sweep in `tests/logic.mjs`.
- [ ] Uplinks and relays: clarify progress, interruption and resumption. Power cells: mark dropped cells and recover any that become unreachable.
- [ ] Alpha hunt: make tracking cues useful after losing contact. Evacuation: recover stuck civilians, expose group readiness, losses, required survivors and failure conditions.
- [ ] Sunder: preview effective placement, show arming progress and give an escape warning. Nests and fabricators: distinguish active holes and vulnerable components.
- [ ] Extraction: show the terminal, arrival and boarding area clearly. Recheck objective state after death, interrupted interactions and simultaneous completions.

**Accept when** Each objective can be completed or legitimately failed without a soft lock. Include failing seeds and replayable regression cases.

### G07 — Movement, aiming and interaction

**Start with** `04-entities.js`, `03-world.js`, `05b-walker.js`, `05c-rover.js`, `05c-emplace.js`, `11-main.js`.

- [ ] Fix snagging at corners and narrow gaps. Check sprint transitions, stamina regeneration, dives, prone recovery and accidental repeat inputs.
- [ ] Improve close-range aiming near large targets. Define how reload, swap, interaction and movement overlap. Clear held input on focus loss.
- [ ] Select reachable entry and exit positions for vehicles and mounts. Keep the player inside the vehicle if no safe exit exists and explain why.

**Accept when** Repeat the same movement sequence at different render rates. No duplicate dive, stuck input, clipping or trapped exit. Coordinate rebinding with G19.

### G08 — Death, respawning and recovery

**Start with** `04-entities.js`, `04c-injury.js`, `06-mission.js`, `09-render.js`, `10-hud.js`.

- [ ] Warn about dangerous landings. Prefer legal, survivable locations while preserving pod steering. Test protection duration and repeated deaths under pressure.
- [ ] Mark dropped equipment, samples, backpacks and mission items. Keep them recoverable and prevent duplication.
- [ ] Communicate remaining lives, final-life status and the effects of destroyer departure. Check extraction and objective state across respawns.

**Accept when** A player can regain control after landing in a crowded fight. Verify last-life loss, item recovery, sample salvage and death after orbital departure.

### G09 — Performance and stability

**Start with** `11-main.js`, `09-render.js`, `08-fx.js`, `07d-paint-terrain.js`, `04-entities.js`, `10c-graphics.js`.

- [ ] Profile extraction, swarms, simultaneous strikes, map edges, repeated deployments and missions lasting over 20 minutes. Track memory and frame-time spikes.
- [ ] Fix the measured bottleneck. Preserve fixed-step timing, streaming, adaptive lighting and essential low-preset warnings.
- [ ] Test several resolutions, aspect ratios and integrated graphics where available. Record hardware and preset details.

**Accept when** Provide comparable six-scene and traversal results with no gameplay regression. Proposed hardware targets are 60 FPS recommended and 30 FPS minimum. Prior cloud measurements alone cannot establish hardware requirements.

## P1 · Equipment, progression and usability

### G10 — Weapon identity and attachments

**Start with** `02-data.js`, `04-entities.js`, `04e-weapons2.js`, `04g-attachments.js`, `10-hud.js`.

- [ ] Compare damage, penetration, accuracy, recoil, magazine, reload and time to defeat common enemies. Show meaningful tradeoffs and attachment effects in loadout comparisons.
- [ ] Keep assault rifles versatile, SMGs mobile, shotguns strong up close, marksman weapons precise and machine guns effective against crowds. Make heat, blast risk and limited supplies matter for specialist choices.
- [ ] Preserve useful sidearms. Check whether any attachment dominates its slot. Coordinate weapon audio with G18 and progression with G14.

**Accept when** Document a reason to choose each tested weapon and an encounter where another choice wins. Verify displayed stats match equipped behavior.

### G11 — Stratagem balance and usability

**Start with** `02-data.js`, `05-callins.js`, `05c-emplace.js`, `09-render.js`, `10-hud.js`.

- [ ] Review cooldowns, limited uses and loadout roles. Compare the existing roster before adding more options.
- [ ] Align impact previews with actual throws, directional targeting, delays and terrain. Explain invalid placement and show friendly danger zones.
- [ ] Check sentry target selection, wall placement and deployment failure recovery. Support named loadout presets with validation for locked or unavailable items.

**Accept when** Test successful, blocked and interrupted deployments. Verify actual impact matches the preview, charges are spent correctly, and old loadouts still work.

### G12 — Supplies and logistics

**Start with** `03-world.js`, `05-callins.js`, `06d-poi.js`, `06-mission.js`, `10-hud.js`.

- [ ] Measure ammo, grenade and stim use by mission length and playstyle. Adjust caches, outpost incentives, refill quantities and supply cooldowns.
- [ ] Preview what a cache can restore. Make scarcity legible in the briefing when a planet changes supply availability.
- [ ] Clarify the departure countdown and which resources or reinforcements become unavailable.

**Accept when** A starter loadout has practical recovery options on Normal. Test partial inventories, empty supplies and post-departure behavior.

### G13 — Vehicles and mounted equipment

**Start with** `05b-walker.js`, `05c-rover.js`, `05c-emplace.js`, `07j-paint-vehicles.js`, `10-hud.js`.

- [ ] Walker: improve terrain handling, aiming, ammo and durability cues, component damage feedback and emergency ejection.
- [ ] Rover: improve steering, braking, fast collisions, small-obstacle traversal and recovery when stuck.
- [ ] Mounts: clarify interaction, ammo and durability. Test entry, exit and full rotation near obstacles under pressure. Preserve full rotation on both existing mounted guns.

**Accept when** Test narrow paths, enclosed exits, destruction, emergency ejection and mission reset. No duplicated gear, invisible pilot or lingering vehicle state.

### G14 — Progression and rewards

**Start with** `01-core.js`, `02-data.js`, `04g-attachments.js`, `06-mission.js`, `10-hud.js`.

- [ ] Map the first ten missions from a fresh save. Measure time to the first useful unlock, ship tiers and gear purchases. Compare common and rare sample demand.
- [ ] Reassess the reference requirement of 450 kills per primary for level six. Compare stealth, support, vehicle and combat progression. Coordinate with G02 to avoid double rewards.
- [ ] Explain rewards, next unlock, optional bonuses and failed-mission salvage. Preserve existing unlocks when changing thresholds.

**Accept when** Test a fresh save, veteran save, failed mission and repeated results screen. Show how currency and XP were calculated and verify rewards are granted exactly once.

### G15 — War map and campaign decisions

**Start with** `10b-warmap.js`, `02b-story.js`, `06-mission.js`, `01-core.js`.

- [ ] Explain liberation gains, defense deadlines, neighboring routes and loss consequences before deployment.
- [ ] Give repeat visits different goals. Prototype one sequence such as disrupting communications, sabotaging production, clearing a stronghold and defending the planet.
- [ ] Add visible consequences and sector milestones. Preserve deterministic planet identity, replay access and migration.

**Accept when** Simulate wins, losses, abandoned missions, expired defenses and sector transitions. A returning player can tell what changed and why.

### G16 — Practical onboarding

**Start with** `06-mission.js`, `10c-guide.js`, `04i-stealth.js`, `10-hud.js`.

- [ ] Build on the existing movement, melee, shooting and stratagem tutorial. First slice: bypass a moving patrol, perform a takedown, interrupt a call and break contact.
- [ ] Add short lessons for armor, weak points, nest destruction, supplies, sample recovery, terminal codes, extraction and boarding.
- [ ] Make lessons skippable and replayable. Offer contextual hints for unfamiliar objectives. Keep training isolated from campaign losses, rewards and timers.

**Accept when** A new player can finish the first mission without outside instructions. Test skip, replay, failed lesson and normal campaign handoff.

### G17 — HUD and information priority

**Start with** `10-hud.js`, `09-render.js`, `04i-stealth.js`, `10c-graphics.js`, root `style.css`.

- [ ] Prioritize low health, imminent attacks, callers and objective failures over routine notifications. Group duplicates and explain status effects.
- [ ] Keep objective progress, ammo and minimap legible. Offer HUD and minimap scaling and independent visibility for nonessential elements.
- [ ] Check small displays, ultrawide layouts, long labels, paused menus and heavy effects. Avoid DOM and storage work in the render loop.

**Accept when** Supply screenshots at multiple resolutions with simultaneous alerts. Critical prompts remain visible and controls remain clickable.

### G18 — Audio and atmosphere

**Start with** `01a-audio.js`, `04-entities.js`, `05-callins.js`, `06-mission.js`, `08b-daynight.js`.

- [ ] Distinguish faction calls, heavy arrivals, incoming threats, weapons, material impacts and low ammo. Prioritize essential cues over explosions and repeated dialogue.
- [ ] Add biome ambience and vary music for exploration, escalation, extraction and the last life. Smooth transitions and limit repeated cues.
- [ ] Respect volume settings and preserve visual equivalents for urgent sounds.

**Accept when** Compare quiet and crowded encounters. Check mute, pause, restart, overlapping alerts and repeated missions for clipping or leaked audio.

### G19 — Controls and accessibility

**Start with** `01-core.js`, `11-main.js`, `10-hud.js`, `10c-graphics.js`, `10c-guide.js`.

- [ ] Add keyboard and mouse rebinding, conflict detection, defaults and updated prompts throughout the tutorial, guide and HUD. Test alternate keyboard layouts and focus loss.
- [ ] Offer hold or toggle choices for sprint, sneak and aiming where applicable. Review shortcut collisions, including Shift + Tab and Alt + Tab.
- [ ] Extend existing accessibility controls with readable text sizing, non-color cues, reduced flashes, shake and explosion brightness, visual alerts and optional simplified stratagem input.
- [ ] Treat full controller gameplay as a separate slice. Cover aim, movement, menus, vehicles, terminals and call-ins before claiming complete support.

**Accept when** Complete a mission with alternate bindings. Restart, restore defaults, navigate without relying on color alone and recover from an invalid saved binding.

## P2 · Content and replayability

For these tasks, build and verify the first slice before expanding the catalog. Keep new content compatible with existing campaign and save rules.

### G20 — Mission variety

**Start with** `06b-objectives.js`, `06c-missions2.js`, `03-world.js`, `10-hud.js`.

- [ ] Prototype one new mission. Recommended first choice: sabotage with a quiet infiltration route and a louder defensive alternative.
- [ ] Next candidates: fortress assault, last stand, convoy escort, reconnaissance, prisoner rescue, interception, artillery defense, sector boss and an expanded black-box recovery mission.
- [ ] Define generation, briefing, success, failure, rewards, markers, faction compatibility and extraction. Long-term goal: eight to ten distinct mission types if testing supports them.

**Accept when** Complete, fail and retry the new mission across several seeds. Existing mission rotation remains valid.

### G21 — Faction differentiation

**Start with** `04-entities.js`, `04f-machines.js`, `04h-coda.js`, `02-data.js`.

- [ ] Compare bug swarms and close pressure against machine ranged fire and defensive formations. Give each faction distinct counterplay, infrastructure and readable calls.
- [ ] Evaluate Coda mobility, shields, disruption and rifts in isolated tests. Keep its default switch unchanged unless the assignment explicitly enables it.

**Accept when** Same-map comparisons reward different tactics. Verify faction-specific spawns, objective substitutions and state cleanup when switching factions.

### G22 — Environments with gameplay impact

**Start with** `03-world.js`, `07d-paint-terrain.js`, `08b-daynight.js`, `09-render.js`.

- [ ] Prototype one biome with a mechanical difference. Candidates include dense forest, abandoned city, snow base, industrial complex or cave entrance.
- [ ] Use bridges, chokepoints, trenches, strongholds, wrecks and elevation cues to offer distinct routes. Keep visual cover consistent with collision and sight.

**Accept when** Show at least two viable approaches to an objective. Test pathfinding, visibility, seeded replay and terrain streaming.

### G23 — Interactive environments

**Start with** `03-world.js`, `04-entities.js`, `07i-paint-props.js`, `08-fx.js`.

- [ ] Start with a breakable fence that opens a route. Update collision, sight, navigation and visuals together.
- [ ] Later candidates include destructible cover, fuel containers, spreading fire, collapsing structures, wreck cover, craters and hazards affecting both sides.

**Accept when** Destruction occurs once, stays consistent when terrain streams back in, and cannot trap an objective or leave invisible cover.

### G24 — Elite encounters and bosses

**Start with** `06b-objectives.js`, `04-entities.js`, `04f-machines.js`, `07-art.js`.

- [ ] Prototype one encounter with readable wind-ups, multiple attack patterns, a recovery window, weak points and a distinct reward.
- [ ] Candidates include a hive queen, siege beast, burrower, machine command walker, mobile factory, Coda commander or sector boss.

**Accept when** At least two substantially different loadouts can win. Verify phase changes, damage cues, death, retry and correct reward handling.

### G25 — Endgame and replayability

**Start with** `02-data.js`, `06-mission.js`, `10b-warmap.js`, `01-core.js`.

- [ ] The reference level scaling caps at mission 10. Prototype an elite operation with a different decision or constraint beyond that point.
- [ ] Consider persistent multi-mission consequences, weekly challenges, invasions, sector modifiers, mastery goals, cosmetics, optional hardcore rules, personal records and prestige rewards.

**Accept when** Show what changes for an experienced player beyond enemy health. Check old saves, repeat payouts, optional participation and campaign continuity.

### G26 — Player identity and customization

**Start with** `01-core.js`, `07f-paint-soldier.js`, `10-hud.js`, `10b-warmap.js`.

- [ ] Start with a saved armor color or cape selection with a preview. Consider helmets, skins, insignias, ship names, titles, poses, veteran markings and challenge rewards.
- [ ] Keep cosmetics independent of combat power and maintain player visibility on every biome.

**Accept when** Selection survives reload and mission changes. Invalid or locked selections fall back safely without changing stats.

### G27 — Training range

**Start with** `06-mission.js`, `04g-attachments.js`, `05-callins.js`, `10-hud.js`.

- [ ] Add a replayable practice area available from the briefing. First slice: switch unlocked equipment, compare damage and armor response, reset targets and return safely.
- [ ] Expand to attachment comparisons, stratagem codes, controlled enemy groups, patrol stealth, vehicles and weakness demonstrations.

**Accept when** Training cannot farm XP, spend campaign resources, change liberation or trigger a quit penalty. Verify normal equipment and mission state on return.

## P3 · Optional expansions

These projects require their own scope decisions. For each, start with a design and a local proof of concept. Keep existing single-player behavior available.

### G28 — Online co-op

**Start with** `11-main.js`, `04-entities.js`, `05-callins.js`, `06-mission.js`.

- [ ] Map single-player assumptions and separate simulation authority from input and rendering. Prototype two local clients with one authoritative host.
- [ ] Synchronize positions, spawns, objectives, damage, reinforcements and extraction. Test latency, disconnect and reconnect before expanding to four players.
- [ ] Later scope includes shared vehicles, resupply, friendly fire, revives, team scaling, invitations, lobbies and communication.

**Accept when** Both clients agree on a complete objective and extraction without duplicate enemies or rewards. Document limitations and how to run the prototype.

### G29 — Persistent community war

**Start with** `10b-warmap.js`, `01-core.js`, `06-mission.js`.

- [ ] Prototype local aggregation of mission outcomes with unique event IDs. Handle duplicate submissions, offline play, retries and season rollover.
- [ ] Explore collective liberation, invasions, global objectives, weekly developments, shared rewards, statistics and seasons. Document privacy, abuse prevention and service costs before proposing hosted infrastructure.

**Accept when** Retried events count once, offline play still works and a simulated outage cannot damage personal progression.

### G30 — Additional modes

**Start with** `06-mission.js`, `06c-missions2.js`, `10-hud.js`, `01-core.js`.

- [ ] Prototype one mode behind an explicit selection. Extraction-only defense is a small first candidate that reuses existing waves.
- [ ] Alternatives include survival, roguelite campaigns, hardcore, daily competition, custom missions, challenge maps and community operations.

**Accept when** Entry, win, loss, restart, exit and score handling work without changing normal campaign pacing or saves.

## Cross-task playtest plan

Use this for milestone reviews. An individual PR needs the relevant subset.

- [ ] Play at least 30 complete missions at normal health without cheats. Cover each of the five existing primary objectives on all four difficulties and both active factions where supported.
- [ ] Compare quiet and loud routes on identical seeds. Log detection, calls started, calls cancelled, enemies engaged, objective time, deaths, supplies and XP per minute.
- [ ] Include a cleared-map extraction and a heavily contested extraction. Play the entire countdown. Record whether the last wave arrives in time and whether boarding remains possible.
- [ ] Test starter and upgraded gear, self-damage, dropped items, final life, orbital departure, loss, retry and mission transitions.
- [ ] Run long sessions, repeated missions, low graphics, smaller screens and save migration. Record frame pacing and memory changes.
- [ ] Ask five to ten independent players to try the game. Observe the first mission without coaching. Record where they get lost, why they think they died and what makes them want another mission.
- [ ] Resolve reproducible mission blockers, unavoidable death loops, save loss and major performance regressions. Track remaining balance concerns separately from confirmed bugs.

### Copyable test record

```text
Task ID and PR
Commit and platform
Mission level, seed, faction and difficulty
Loadout and modifiers
Normal play or scripted assistance
Steps and expected behavior
Observed behavior and measurements
Acceptance checks passed or missed
Screenshots, test logs and remaining risks
```
