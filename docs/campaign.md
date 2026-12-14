# Campaign field guide

## What to try

- **War map** shows the effect of the selected difficulty, what a loss costs, connected planets and your previous deployment. Open lanes stay accessible for the rest of the sector. Hitting the halfway mark earns a foothold. Keeping all planets at 100% and resolving active defences advances the sector.
- **Mission** adds a three-step optional assignment for each world. Complete a step and extract to advance. First cut asks you to destroy one nest or fabricator before finishing the main objective for two common samples. Fieldwork adds three common samples for finishing the side objective. Holdfast grants one rare sample for extracting without dying. You can replay a liberated planet to finish the sequence. Each step pays once on that planet.
- **Operations → Last Light** opens when you select a campaign mission above 10. Your first life is your only life until you complete the side objective before the destroyer leaves. That unlocks one reserve without recharge. The Extra Reinforcements booster has no effect in this operation. Pausing and restarting repeats the challenge. Returning to the briefing clears it. Wins, losses and penalised quits count in your campaign. Each planet's first Last Light win adds two rare samples. Further wins update the best time and pay regular campaign rewards.
- **Operations → Armour trim** previews the current suit in the soldier atlas. Select Apply trim to keep it. Four options are available immediately. Finishing a sector unlocks Pearl, and a Last Light win unlocks Aurora. The colour only changes the rendering. A damaged or unearned selection reverts to Issued.
- **Operations → Joint front** shows the local community war. Export your current season and merge logs from trusted friends. You can share a combined file again without multiplying the contribution. Erasing the local log has no effect on personal rewards.

[Routes](roadmap/campaign-routes.jpg) · [Debrief](roadmap/campaign-results.jpg) · [Last Light](roadmap/campaign-elite.jpg) · [Armour trim](roadmap/campaign-trim.jpg) · [Joint front](roadmap/campaign-joint-front.jpg)

## What the debrief counts

The game rounds extracted common and rare samples separately after applying difficulty × (1 + modifier bonus + veteran bonus). Major orders, campaign assignments and the first Last Light completion add their fixed rewards after the multiplier. Side-objective samples already travel in the soldier's inventory. A failure salvages half the common samples carried or dropped, rounded down. Rare samples are lost. Earned major orders still apply.

Veteran XP starts at 150 for a win or 40 for a loss, adds 1.5 per kill and 50 for a gold medal, then applies the difficulty factor and rounds to the nearest integer. The existing stealth award is added once after rounding. No proficiency goes into this sum. Reopening the receipt and calling the settlement function again cannot credit a second result.

Weapon proficiency retains the old save counter and thresholds of 0, 20, 60, 140, 260 and 450. Each primary kill contributes one point. Extracting in the campaign adds 20 points to the primary carried, regardless of the method used to complete the mission. A player relying on stealth, a vehicle or support gear can now earn the first optics and magazine options after a single extraction. With zero primary kills it takes 23 extractions to reach mastery. At 20 primary kills per successful mission the estimate falls from 23 to 12, including the extraction credits. Failures retain actual kill points only. Training and arcade sessions earn no field credit.

## Joint front design and limits

Every campaign outcome gets a random 128-bit event ID. The event contains that ID, the UTC week, planet number, difficulty, faction and result. The personal campaign is saved before normal outcome delivery. Pending and accepted entries have separate keys in browser storage. Retrying an accepted ID discards the duplicate. This also covers a failure between acceptance and queue removal. If the queue itself cannot be written, up to 64 pending entries survive in memory for this tab. Browser-wide storage failures can still prevent either save from persisting.

Four seven-day operations make a season, counted from 5 January 2026 UTC. The weekly goal alternates between five wins against the Swarm and five against the Tithe. Wins add 4, 6, 8 or 10 points by difficulty. A loss or penalised quit subtracts one. The displayed total is clamped to 0–100. A full bar earns a shared honour on this screen. Current and preceding seasons are retained, limited to 1,500 accepted events. Export before clearing a full log. Only the current season is exported. A different browser profile or origin has a separate log.

No hosting, account, remote analytics or outbound submission is involved. The exported records can reveal a group's play schedule by week. Share only with willing participants. File checks bound input size, record count, IDs, enumerated fields and dates. Participants can still fabricate outcomes. The prototype awards no shared currency. A public version would need server-issued mission IDs, authenticated accounts, authoritative result verification, transactional deduplication, rate limits, moderation, deletion controls and a retention policy. Its costs would include database writes and indexes per event, aggregation jobs, bandwidth, abuse handling, backups and monitoring. No paid service was provisioned or priced.

## Scripted verification

Run `node tests/campaign.mjs docs/roadmap` to regenerate the screenshots. The test uses Chromium, a 1280 × 720 viewport and seed 1425. Scenarios freeze the automatic game loop and drive real UI actions, scripted objective and inventory changes, clock values, settlement and save loading. They do not measure human win rates or wall-clock mission durations.

### Progression scenarios

Normal, starter kit, gold medal and a fixed eight-minute clock on each run. Each row represents one scripted settlement. Only the kill and stealth inputs change. The vehicle row models vehicle-attributed kills without driving a live vehicle.

| Scenario | Kills | Primary kills | Quiet objective / silent kill | Veteran XP | Primary proficiency |
|---|---:|---:|---|---:|---:|
| Stealth | 1 | 0 | 1 / 1 | 267 | 20 |
| Support | 20 | 0 | 0 / 0 | 288 | 20 |
| Vehicle | 20 | 0 | 0 / 0 | 288 | 20 |
| Rifle | 20 | 20 | 0 / 0 | 288 | 40 |

The ten-deployment simulation starts on a fresh Normal campaign, takes the suggested mission each time, uses 20 primary kills and an eight-minute clock per scripted win, clears production first and skips side objectives. It credits half the map's common samples rounded down and one rare where available. Purchases use the in-game prices through a scripted budget. The SMG is bought first, then the three Armory tiers. The rifle remains equipped.

| Deployment | Mission | Faction | Collected common / rare | Total credited | Purchase | Bank common / rare | Rifle level |
|---:|---:|---|---|---:|---|---|---:|
| 1 | 1 | Swarm | 3 / 1 | 6 | SMG | 1 / 1 | 2 |
| 2 | 1 | Swarm | 3 / 1 | 4 | — | 4 / 2 | 3 |
| 3 | 2 | Swarm | 4 / 1 | 7 | Armory I | 4 / 3 | 3 |
| 4 | 3 | Tithe | 5 / 1 | 8 | Armory II | 1 / 3 | 4 |
| 5 | 3 | Tithe | 5 / 1 | 6 | — | 6 / 4 | 4 |
| 6 | 4 | Swarm | 5 / 1 | 8 | — | 13 / 5 | 4 |
| 7 | 5 | Swarm | 5 / 1 | 8 | Armory III | 4 / 3 | 5 |
| 8 | 1 | Swarm | 3 / 1 | 4 | — | 7 / 4 | 5 |
| 9 | 2 | Swarm | 4 / 1 | 5 | — | 11 / 5 | 5 |
| 10 | 4 | Swarm | 5 / 1 | 6 | — | 16 / 6 | 5 |

The first purchase and level-two attachments arrive at eight simulated minutes. Armory tiers arrive at 24, 32 and 56 simulated minutes. The full ship costs 352 common and 44 rare samples. The equipment price table totals 227 common and 15 rare. In this scenario common samples constrain the upgrades. Routes can differ when a defence event intervenes. A group that never recovers rare samples will stall at tier two.

### Other checks

- First cut, Fieldwork and Holdfast paid once each. A failed attempt left the next step intact. A loss with seven common and three rare samples including ground drops returned three common. An old level-six rifle retained its equipped optic.
- The expiry case ended at 50% with its route open. A successful final defence moved into sector two and unlocked Pearl. The selected world and the previous outcome survived save sanitation.
- Last Light began with zero reserves despite the booster, granted a single pod for the optional task, and refused a second one after 500 simulated seconds. A slower repeat kept the faster time without another rare bonus. A normal deployment restored the eight reserves expected with the booster.
- The armour dialog was exercised with real UI input and reload. The same colour resolved in all three biome settings and left armour statistics, passive, grenade count and health unchanged. No blind human visibility study was performed.
- A simulated write outage left a pending event and a valid personal save. Two retries yielded one win. Importing an identical five-event file twice added five, then zero. A separate clock-controlled test checked season rollover, pruning and refusal of an invalid ID.
