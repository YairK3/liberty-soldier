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
`js/04n-tactics.js` (shared core), `js/04n-swarm.js`, `js/04n-tithe.js`.
