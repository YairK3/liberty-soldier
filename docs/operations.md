# Extraction defense and Local co-op

The briefing's **Operations** button opens the optional activities. The regular deployment button still starts the selected campaign or Daily Op. The two defense modes use the first planet, your selected difficulty, equipment and ship upgrades. The campaign's optional modifiers are suspended. Practice, solo and team actions cannot advance a campaign order or improve proficiency.

## Play a defense

In **Extraction defense**, use the first 12 seconds to prepare. The Heron leaves automatically for the pad and the ordinary three waves arrive from different approaches at 60, 35 and 10 seconds remaining. A solo soldier has one reserve. Board at the rear ramp to finish. **Esc** pauses and offers a restart or a return to briefing.

Only wins can set a local record. The game adds 1,000 points for extraction, 10 per kill, 100 per unused reserve and 5 per whole second left under two minutes. It multiplies this subtotal by 1, 1.25, 1.5 or 1.75 from Easy to Extreme and rounds once. Extra lives never recharge in defense. Solo and team records use separate keys per difficulty. Losing, quitting or retrying pays no campaign reward.

![Solo defense](roadmap/defense.jpg)

## Link the wing pilot

1. Launch the game once using the [local launcher](../START-HERE.md). Open the same address in two separate visible windows in one browser profile. Close the first-run guide in each window.
2. In the first window choose **Operations → Local co-op → Host**. In the second choose **Operations → Local co-op → Join**. Enter the seven-character code from the host. Select **Connect**. The host can then choose **Launch defense**.
3. Keep the soldier and drone inside the gold circle for a total of ten seconds. Leaving pauses the link. Once linked, protect the soldier through the three waves and board. The team has two soldier reserves.
4. Keep the host window focused to share one keyboard. The soldier uses the usual controls. The pilot uses **I J K L** to fly and holds **O** to assist. A reassigned soldier key has priority. You can also focus the second window to fly with **WASD** and **Space**. Only one window receives keyboard input at once.
5. The drone stays within 390 world units of the pad. It automatically targets nearby enemies in sight while assisting. Its heat meter recovers while idle. Overheating locks it for two seconds. At zero health the drone reboots at the pad after six seconds. The soldier must still survive and board.
6. **Esc** in the wing window leaves the room. To reconnect, choose Join again with the same code from the host's HUD. If a window closed without saying goodbye, allow just over two seconds for the old connection to expire. The host can pause and wait. A closed host ends the session. If the host process disappears entirely, use Esc to leave the waiting screen.

![Wing pilot camera](roadmap/wing.jpg)

## Implementation and boundaries

The original loop has a single world, soldier, input map, camera, render context, sound graph and save. In this prototype only the host runs the 60 Hz simulation. It owns the map, enemy lifecycle, projectiles, health, shared objective, reserves, extraction, score and result. The host's game loop still controls adaptive rendering. The other window is a viewer with its own camera and controls. It paints a deterministic pad and replaces its enemy list on each snapshot. It does no AI, hit resolution, reward or score processing. Hostile areas and friendly equipment are simplified rings. Some animation, equipment, vehicle detail and effects are omitted from this camera.

- Two local clients exchange messages through the same origin's BroadcastChannel at 20 Hz. A room code selects the channel. No external service, account or remote matchmaking is involved. Keep both windows visible to avoid browser throttling. Use this mode only in a trusted local session.
- Guest packets contain a peer ID, increasing sequence number and five input bits. A host accepts one current pilot, ignores older packets, drops stale input after 250 ms, and releases the slot after 2.2 seconds without contact. Full state replaces the previous view after any skipped packets. The host must remain open. There is no migration.
- This is the G28 two-client prototype. Internet transport, independent soldier campaigns, four players, shared driving, revives, voice and public coordination are future work. G30 implements the selected extraction-only scenario.

## Reproduce

Run `SHOTS=docs/roadmap node tests/operations.mjs` with the [test setup](verification.md). Chromium opens two real pages at seed 2804. The test drives UI buttons, adds 80–120 ms of delay and duplicated packets at 190 ms to the guest, checks movement, firing, heat and damage, disconnects, rejoins, and checks shared state, loss, restart, scoring, normal deployment and save isolation. Both clients see the same count of living enemies, HP, reserves, objective progress, extraction clock and outcome. The test also steers the pilot outside the circle, confirms that the link timer waits, and returns to the circle. The host advances every simulation step. It forces a death, then protects health and moves to the ramp to test boarding. These checks exercise synchronization and state transitions. They do not measure human difficulty or internet latency.
