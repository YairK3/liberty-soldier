# Liberty Soldier

**Roadmap build · 14 December 2026**

Play the campaign solo, rehearse a mission in the range, or defend the landing pad with a second pilot.

![The new Operations menu](docs/roadmap/operations.jpg)

## Launch on your computer

Extract the whole ZIP. Leave the files together. Use a desktop browser and a keyboard and mouse. The launcher needs Python 3.8 or newer and uses only its standard library.

- **macOS** — Open the extracted folder and double-click **Play.command**. If Finder blocks the script or the executable bit was removed, open Terminal in that folder and run `python3 play.py`.
- **Windows** — Double-click **Play.bat**, or open a terminal in that folder and run `py -3 play.py`.
- **Linux** — In the game folder run `python3 play.py`.

The launcher opens [the game](http://127.0.0.1:8765/) and serves it only on this computer. If the window doesn't appear, open that link yourself. Leave the terminal open during play. Press Ctrl+C in the terminal to shut down. If port 8765 is busy, first check for an earlier copy. Another port works with `python3 play.py --port 8766`, but the browser keeps separate saves for different ports.

## Your first drop

1. From the briefing, keep the tutorial on for the first deployment. **How to play** reopens the controls. **Operations → Field drills** lets you practise one step at a time without risking campaign progress.
2. Move with **WASD**, aim with the mouse, fire with left click, reload with **R** and heal with **F**. Use **E** at a terminal and copy the arrows. Hold **Tab** to see the map and opening routes.
3. Complete the primary task and clear the nests or fabricators. A guard signalling for help gives you three seconds to interrupt it. To study a moving patrol, sneak and tag it with **Z**.
4. At the extraction pad call the Heron using the displayed code. Prepare for three pushes. Once the shuttle touches down, stand inside the boarding area at its rear ramp for one second.
5. Open **Settings → Controls & HUD** to change keys, mouse buttons, hold or toggle modes, captions, minimap size and simplified stratagem input. Choose **Graphics → Low** for slower computers.

## Find the new activities

| Try this | Where to find it |
| --- | --- |
| Compare kit, practise codes or drive a vehicle | **Operations → Training range**. Gear choices follow unlocks. |
| Save and reuse a named kit | Open the loadout in the briefing. |
| Fast solo session | **Operations → Extraction defense**. Prepare for 12 seconds and defend for 60, then board. |
| Local two-player session | **Operations → Local co-op**. Open the same address in a second window of the same browser profile. Keep both windows visible. [Pairing and controls](docs/operations.md) |
| Share a season with friends | **Operations → Joint front**. Export and merge event files. This prototype works offline. |
| Change the look of your suit | **Operations → Armour trim**. Two more finishes unlock through play. |
| Industrial sabotage | Campaign mission 7 and each seventh mission thereafter. Choose the fuses or the timed override. |
| Elite rules | Select a campaign mission above 10, then **Operations → Last Light**. This challenge affects your campaign. |

## Bring a save

Progress lives in your browser. To transfer a campaign from another address, first open the old game and choose **Settings → Export save**. Back up any local progress, then use **Settings → Import save** in this copy. Import replaces the local profile. Solo and team defense records and the Joint front log are separate. Close the extra co-op window before starting a campaign. If the game warns about a conflicting save, export anything you want to keep before reloading.

[Mission routes](docs/missions.md) · [Equipment](docs/gear.md) · [Combat and recovery](docs/combat.md) · [Controls](docs/controls.md) · [Campaign and rewards](docs/campaign.md) · [Test results](docs/verification.md)
