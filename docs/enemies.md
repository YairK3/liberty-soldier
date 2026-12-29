# Enemies: special types and group tactics

## Special types
`js/04n-specials.js` is the registry (its header lists every hook). A type has two files: `js/04o-<id>.js` (stats, AI, effects, sounds) and `js/07t-<id>25.js` (art tables and drawing). The shared code only calls hooks, so a new type needs no edits elsewhere.

`SPECIAL_PLAN` says which types a mission shows, never more than two, so their art fits the memory plan. `window.__specials = 'sforza,refrain'` forces types on any mission of their faction (tests, pictures). `ready: false` keeps a type out of the game.

| Id | Name | Side | What it does |
|---|---|---|---|
| `sforza` | Sforzando | Swarm | swollen runner that bursts |
| `refrain` | Refrain | Swarm | support: mends and drives the bugs round it |
| `legato` | Legato | Swarm | climbs cliffs, spins snaring resin |
| `surety` | Surety | Tithe | shield bearer others advance behind |
| `auditor` | Auditor | Tithe | long-range marksman |
| `notary` | Notary | Tithe | field engineer that plants guns |

## Group tactics
`js/04n-tactics.js` is the core both factions share; its header is the full API. `js/04n-swarm.js` and `js/04n-tithe.js` hold the behaviour of each side. Nothing runs in the tutorial, and flyers, burrowers, titans, Primes, the Cantor and boss parts are left out.

**How it hooks in.** `tactTick(dt)` (from `updateMission`) keeps squads, plans one squad a frame and hands out attack tokens. `tactSteer(a, ...)` (from `updateAliens`) replaces where a hunting ground unit walks after its own AI chose a direction; the result is in `TAC` and still goes through the route finder. Attacks stay in each unit's own AI: the core only holds the attack timer (`atkT`, `stT`) of units without a token.

**Squads** (`TACT.squads`): hunting units near each other, up to 10 (12 for a patrol), checked every 0.4 s. What one member sees, all know for 3 s. Fields: `m`, `n`, `peak`, `x`, `y`, `b`, `dist`, `seen`, `high`, `mem` (free for the policy).

**Units** (`a.tc`): `role`, `ang` (slot, angle round the soldier), `arr`, `tok`, `cov`, `spd`, `kind` (`melee`, `fire`, `heavy`).

| Role | What it does |
|---|---|
| `press` | goes for him with a token, else circles until one is free |
| `flank` | arc round him to a free side, swings wide through his aim, waits for the others, then presses |
| `ring` | holds a slot at `c.R` and drifts round him |
| `support` | ranged: its own AI, from its own side |
| `cover` | ranged: hides within its own range of him, steps out when it can shoot, goes back; after 6 s without an attack it goes looking for him |
| `high` | goes to the squad's high spot (height maps only) and shoots from there |
| `hold`, `regroup`, `retreat` | stands; walks to friends; falls back 3.5 s at most, then not again for 14 s |

**A faction** registers `tactPolicy('bugs' | 'tithe', { join, kind, plan, steer, tokens, ring })`, all optional; without one, `tactPlan` runs. `plan(sq, D)` runs every 0.4 s per squad and calls `tactRole(a, role, side, secs)`; `steer(a, c, sq, p, dist, spd)` runs each frame: `true` = it set `TAC` (use `tactGo`, `tactArc`, `tactHold`, `tactAway`), `false` = the unit's own AI, `undefined` = the core's role.

**Asks.** `tactCover(a)` and `tactHighFor(sq)` queue a search; answers appear in `a.tc.cov` and `sq.high` some frames later. All searches share `TACT_LOS` = 6 sight lines a frame. Reads: `tactSoldierHigh`, `tactFacing`, `tactShaken`, `tactHurt`, `tactOpen`, `tactLoad`. Orders: `tactRetreat(a)`, `tactStrike(sq)`.

**Difficulty** is `TACT_DIFF` (tokens per kind, share of flankers, cover, high ground, retreats, waiting). Easy has few tokens and no cover, height or retreats. Ranged and heavy units stand in line for a token: whoever has been ready the longest gets the next one.

**Debug:** `window.__tactDebug = true` draws squads, roles, slots, cover and tokens in both views. **Test:** `node tests/enemies/tactics.mjs [flat|25d]` tests the core with the factions' policies switched off, and prints the cost of 60 units.

## Swarm behaviour
`js/04n-swarm.js`, on top of the core. Numbers and per-difficulty rows (`SWM.D`, Easy to Extreme) are at the top of the file. `swarmThink` runs every 0.1 s over all hunting bugs within 950, across squads; `swarmSteer` turns the result into walking. Attacks are still each bug's own, with the same tells.

| Bug | Behaviour |
|---|---|
| Skitters (4 or more) | Fan out into a crescent and wait at 175 until its horns are closed (`wait` at most), then surge. Starting a reload, dropping below 40 HP or shooting into them triggers the surge sooner. Fewer than 4 just come. Some (`dodge`) run from a grenade |
| Hunters | Circle at 300 outside the aim, gather, run in and leap 0.27 s apart. If one is shot, the pack comes at once (not on Easy). After a miss they back off. With real height they look for a ledge to leap from |
| Spitters | Cover and high ground from the core; new place after 3 shots; fall back once when rushed, then hold for 7 s |
| Heavies | The nearest keeps him busy, the others walk round to his side; small bugs leave the lane of a charge |
| Spewers | Shell the place he has sat in for `camp` seconds when they can't see him, never spot on |
| Beaten pack | The last 1-2 of 7 or more, and hurt spitters or hunters, run to a nest or idle friends and come back with them (`home` = how many join). Off on Eradication and during extraction |

**Tells:** 0.35-0.45 s before a surge, a growl and yellow jaws snapping over the skitters; red eyes over hunters running in, then the usual crouch.

**Special bugs** (Sforzando, Refrain, Legato) keep their own steps; this file skips every type with a registry entry. `SPECIALS.swarm` is no unit (`fac: 'none'`), it only borrows the clock and the drawing hook.

**Test:** `node tests/enemies/swarm-ai.mjs`. **Tuning:** `node tools/swarm-ai/measure.mjs [out.png] [--diff=] [--pack=] [--d25] [--off]` drops the same packs on a soldier and prints directions covered, damage and paired leaps; `--off` = every bug on its own.
