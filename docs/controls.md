# Movement, vehicles, HUD and controls

## Set up your controls

Choose **Controls & HUD** in the briefing Settings tab or in Pause. In **Bindings**, select an action and press a key or mouse button. Conflicts name the current action. Choose **Swap** to exchange both assignments or press Escape to cancel. **Defaults** restores only the current tab. A broken or duplicate binding map is restored as a unit when loaded. The rest of a valid save is retained.

The game uses physical keyboard positions. Browsers exposing a keyboard layout map can also display local letter names. Right and left versions of a modifier share an action. Arrow keys, Enter and Escape stay available for codes, lessons and cancelling. With the defaults, Shift + Tab holds the map while sprinting. Alt + Tab is left to the operating system. Focus loss clears held inputs and toggles. Browsers and desktop tools can reserve shortcuts and mouse side buttons.

**HUD & input** has separate hold or toggle modes for sprint, sneak and focus. Sneaking and sprinting cancel each other's toggles. Focus widens the view on foot. In **Codes + digits**, open stratagems, select a visible slot using 1 through 9 or 0, then aim and throw. Digits apply while the menu is open. The normal code and availability checks still run. Terminal codes always use directions.

Choose independent HUD and minimap sizes. On shorter or narrower screens the HUD size is capped to leave room for play. Toggle the compass, idle stratagems, major order, dialogue, streak and threat captions separately. Low health remains visible. Reduce explosion light here, then use Graphics or Accessibility for shake, flash, camera kick and hitstop.

[Bindings](controls/bindings.jpg) · [HUD and input settings](controls/assist.jpg)

## During a mission

- Sprinting pauses at exhaustion and resumes after some stamina returns. Firing and sneaking take priority. Movement follows corners in short collision steps. Point-blank aim follows a large visible enemy when the cursor is inside its outline.
- A reload already in progress continues during movement, dives, prone recovery and jumps. Swapping or entering a seat cancels the reload. Finish a dive, jump or knockdown before boarding. A held dive button triggers once.
- Approach a seat with a clear path. If the exit is blocked, stay aboard until the obstruction or hazard clears, or steer away. Emergency ejection searches farther and can cross barriers. The mission start is the fallback if every sampled location fails.
- The walker reports drive and feed damage. The rover brakes harder off throttle, crosses small rubble and can back away from an obstruction. Both fixed mounts rotate through 360 degrees. Their readouts show durability, gunner health and heat or ammunition.
- A warning strip calls out low health, callers, imminent attacks and area hazards. Injury labels explain movement or aiming effects. Identical notifications share a count. Mission failures and other urgent messages take priority over routine updates.

## Standard gamepad

Use the left stick for movement and steering, and the right stick for aim and throw distance. Press A to interact, B to dive or cancel, X to reload and Y to swap. RT fires or throws. LT focuses on foot and uses the walker's secondary action. Use LB with the D-pad for stratagems and the D-pad alone for terminal codes. Menu pauses and resumes. In menus, move with the D-pad, adjust values with left and right, select with A and close with B. Hold A on Deploy. The **Gamepad** tab lists the other gameplay shortcuts.

The browser must expose a pad through the Gamepad API. Tests use a simulated standard layout. Physical controllers, vendor-specific mappings and end-to-end controller-only campaign play still need hands-on verification. File dialogs and text entry may require a keyboard.

## Reproducible checks

Run `node tests/controls.mjs` from the project root with Playwright and Chromium installed. The checks passed in headless Chromium. The fixture freezes automatic frames, then steps the relevant code manually.

| Roadmap | Evidence and limits |
| --- | --- |
| G07 | Compared the same 180 fixed updates grouped into 30, 60 and 120 frames per second. Final positions, stamina, dive and recovery states matched. Covered duplicate input, corner clearance, a 27-unit gap, close aim, reload and swap. These are simulated frame groupings. |
| G13 | Walker, rover and both mounts rejected obstructed boarding and enclosed voluntary exits. Tested re-entry, destruction, ejection, seat cleanup, walker damage, rover braking and high-speed rock contact, and a full turn on each mount beside a rock. |
| G17 | Staged a caller, low health, gas, duplicate injuries, an extraction timer and eight blast effects. Checked onscreen bounds, a rendered world and the small pause menu. See [840 × 510](controls/alerts-840.jpg) and [1920 × 810](controls/alerts-1920.jpg). |
| G19 | Tested keyboard and mouse swaps, invalid saved bindings, reload persistence, guide and tutorial labels, simulated non-Latin key input, blur, Shift + Tab and an unconsumed synthetic Alt + Tab. Simulated pad inputs covered aim, movement, fire, rover entry and exit, codes, call-ins, pause, settings and resume. |
| G19 mission | Used I J K L for movement and codes, U for use and H for stratagems. Completed all three M1 uplinks, called extraction, advanced the full timer and boarded successfully. This input test teleports between objectives, clears enemies and marks nests destroyed. It ends by restoring keyboard and mouse defaults. |
