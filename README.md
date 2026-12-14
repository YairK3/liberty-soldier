# Liberty Soldier

**[Start this build](START-HERE.md)** · [Roadmap and evidence](docs/verification.md) · [Change log](CHANGELOG.md)

Clone the repository or extract its ZIP, then run `python3 play.py` from the folder, or use **Play.command** on macOS and **Play.bat** on Windows. The **Operations** button opens the range, field drills, local co-op, extraction defense, armour trim, Joint front and the late-game Last Light challenge.

Liberty Soldier is a top-down sci-fi shooter with a solo campaign. Drop onto an alien world, complete the mission, destroy the nests, and board the Heron before your last life runs out.

![Operations in the local build](docs/roadmap/operations.jpg)

![Briefing screen on the bridge war table](docs/briefing.jpg)

| | |
|---|---|
| ![Fighting off a swarm at night with the rifle](docs/firefight.jpg) | ![An airstrike landing among the bugs](docs/blast.jpg) |

## Published releases

Use the local launcher above to test this branch. Published releases may differ.

- **In the browser:** https://yairk3.github.io/liberty-soldier/ (PC with keyboard and mouse; touch-only devices get a note instead).
- **Mac app:** download `Liberty-Soldier.dmg` from the [mac-latest release](https://github.com/YairK3/liberty-soldier/releases/tag/mac-latest). It is a small native wrapper around the same game, plays offline and updates itself.
  - The app is not signed with an Apple Developer certificate, so the first launch is blocked by Gatekeeper. Open **System Settings > Privacy & Security**, scroll down and click **Open Anyway** next to "Liberty Soldier", then confirm. After that it opens normally.

## Controls

| Key | Action |
|---|---|
| `W` `A` `S` `D` | Move |
| Mouse / left click | Aim / fire |
| `Shift` | Sprint |
| `C` or `Ctrl` | Dive |
| `R` | Reload |
| `1` `2` `3`, `Q`, wheel | Primary, support weapon, sidearm, swap |
| `V` or middle click | Melee |
| `G` / `F` | Grenade / stim |
| `E` | Interact (uplinks, caches, objectives) |
| `X` | Use backpack |
| `Z` | Ping a bug or the ground |
| Hold `Space` + arrow keys | Enter a stratagem code, then throw the beacon |
| Hold `Tab` | Tactical map |
| `Esc` | Cancel / pause |

## What's in it

- **Missions across a sector war map.** Each planet has its own seeded layout, biome (hive, ash, frost), hazards (ion storms, meteors, tremors, heat), day/night cycle and weather. A 25-minute timer runs until the destroyer leaves.
- **Varied objectives.** Upload data at uplinks, wake a relay with carried cores, hunt a giant brute, evacuate colonists, break a brood heart, plus optional objectives and points of interest.
- **Stratagems.** 20+ call-ins entered as arrow codes: airstrikes, orbital barrage, napalm, gas, sentries, mortars, mines, shield domes, supply drops, emplaced guns and walls, and drivable walker and rover vehicles.
- **Weapons and gear.** Primary weapons with attachments and weapon XP, support weapons (charge cannon, autocannon, heat beam and more), sidearms, throwables, armour sets, backpacks, boosters and melee.
- **Enemies with real rules.** Armour and weak spots, flyers and burrowers, stealth and sight ranges, patrols and breaches, and a second machine faction with its own drop ships and fabricators.
- **Meta progression.** Ship upgrades, veteran ranks, Major Orders, daily operation, modifiers, difficulty from Easy to Extreme and accessibility options.
- **Presentation.** Dynamic lighting and bloom, ground and rock art generated at load, a synthesized and sampled audio mix with a reactive music layer, and a bridge war-table briefing screen.

## Tech

- Plain JavaScript and `<canvas>`. No libraries, no bundler, no build step: `index.html` loads classic scripts from `js/` in order.
- World generation from a seeded RNG, so a given mission is always the same planet.
- Audio is WebAudio synthesis plus a small bank of CC0 samples (Kenney, see `sounds/LICENSE-kenney.txt`).
- Tests: `tests/logic.mjs` (fast logic checks) and `tests/smoke.mjs` (plays the briefing, a fight, a full win with extraction, a loss and the phone note in headless Chromium, failing on any page or console error). GitHub Actions runs the smoke test on every change to the game.
- `desktop/` builds the Mac app (a Swift WebKit wrapper); CI publishes it to the `mac-latest` release.
- Architecture notes live in [`CLAUDE.md`](CLAUDE.md) and player-facing changes in [`CHANGELOG.md`](CHANGELOG.md).

```bash
# run locally
python3 play.py

# tests
npm i --no-save playwright && npx playwright install chromium
node tests/logic.mjs
node tests/smoke.mjs
```

## How it was made

Designed and directed by the repository owner and built together with AI coding agents (Claude Code): the owner sets the design, features and balance, and reviews and tests what the agents write. The repo keeps its working notes in `CLAUDE.md` for exactly that reason.

## Credits

Game design, code and art are original. Sound samples from Kenney's Sci-Fi and Impact packs (CC0). Barlow Condensed is bundled locally via Fontsource under the [SIL Open Font License](assets/fonts/OFL.txt).
