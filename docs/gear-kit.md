# Adding gear

New weapons, grenades, packs, stratagems, armour and vehicles are added as packs. A pack is two files that nobody else edits:

- `js/05g-<pack>.js`: rules, numbers and in-game drawing. Loaded after `05d-arsenal.js` and before `06-mission.js`.
- `js/13-<pack>.js`: menu entries, icons, renders and previews. Loaded after `10f-pause.js` and before `11-main.js`.

`js/02c-gear.js` is the glue: hook lists (`gearOn`, `gearRun`, `gearAny`, `gearMul`, `gearSum`, `gearVal`), `gearCallins(list, cost)` and the lure helpers.
All js files share one global scope, so give every top-level name a pack prefix. `tests/logic.mjs` fails on a function defined twice.

## Fields you can set

| Thing | Fields the game reads |
|---|---|
| `WEAPONS[id]` | the usual numbers, and always `recoil`, `rate`, `heavy`: the handling code uses them. `gear(p, w, d, dt, held)` replaces trigger and reload completely (the pattern of `lockFire` in 05d). `shot(b, p, w)` sees each round just fired by the normal code (set `b.g`). `gearReload(p, w)` returns true to take over R. `hud(p, w, d)` replaces the round count (helpers in `10a-panels.js`, see `w2Panel`) |
| a bullet's `b.g` | an object `{ step(b, dt), hit(b, a, kind), end(b, a), draw(b) }`. `end` runs when the round stops (`b.wall` = it hit a rock, `a` = the enemy) and returns true when it did everything itself; it may set `b.on = true` and new speed to fly on |
| `THROWABLES[id]` | `name, short, extra, seal, col, desc`, plus `fuse` (s), `touch` (goes off on the first enemy or on landing; `n.hitA` = that enemy), `blast(n, wide)`, `step(n, dt)`, `throw(p)` (true = handled itself; take the grenade off `p.nades`) |
| `MELEE[id]` | the usual numbers, `sound`, `attack(p, m)` (true = handled itself), `hit(a, p, kind)` |
| `PACKS[id]` | `use(p, k)` for X, `tick(p, k, dt)`, `txt(k)` = the count on its HUD tile, or a `pnBar(...)`; no words, `tint`, and the standard `cd`, `charges`, `ammo`, `hp` |
| a stratagem | the usual fields, plus `trigger(b)` (beacon done; `b.x, b.y, b.ang`), `shape(k)` = danger area (`{ r }`, `{ len, half }` or `{ along, fwd, len, half }`; `k` = targeting module size), `first` = seconds from beacon to first effect, `land(pod)` for `kind: 'pod'` things that aren't a weapon or pack, `range` = throw range |

## Hooks (`gearOn(name, fn)`)

| Name | When, and what fn gets |
|---|---|
| `reset` | a mission starts: clear your state |
| `tick(dt)` | every frame, with the stratagems |
| `speed(p)`, `reload(p, w)`, `spread(p, w)`, `throw(p)`, `sight(p)`, `noise(p)` | multipliers for the soldier: movement, reload time, spread, throw distance, how far enemies see you and hear you |
| `nades()`, `stims()` | extra carried |
| `hurt(dmg, p, quiet, sx, sy)` | returns the damage left after your pack or armour soaked some |
| `hurtDone(p, lost, quiet)`, `lethal(p)` | after a hit; `lethal` returns true if it saved him (and has set `p.hp`) |
| `dealt(a, pen, quiet)` | multiplier on damage to enemy `a` |
| `kill(a, kx, ky, kind)` | an enemy died |
| `interact(p)`, `key(code)` | E, any key; return true to swallow it |
| `ground(vis)`, `air(vis)`, `screen(p)`, `lights(L, E, vis)` | drawing: under units, over units, screen space, light map and glow map |

Damage from things that aren't the soldier's own hands: set `G.ally = true` around it and back after. Name what killed him with `G.blastSrc = 'your ...'` around `explode`.
Never call anything that queries aliens while looping over `NEAR`; collect first, act after.
Lures: make `q = { x, y, r, life, bite(a) }`, call `gearLureArea(q, R, max)` every half second. All factions follow it.

Feel (docs/feel.md): a gun with its own `gear()` takes its trigger from `gunTrig()`, its scatter from `aimOff(d)`, calls `gunKick(p, w)` after each round and `aimHit(a, kind)` on a hit. Its character can go into `GUN_TUNE[id]` (`brass: false` = no spent case). Mounted guns call `gunMount`. Shake, kick and hitstop only through `feelShake`, `feelKick` and `feelStop`. A melee weapon with `attack` keeps its own rhythm (no combo or lunge), and `MEL.now` is true while a blow deals its damage.

### Hooks added by the packs (December 2026)

Same rules as above: `gearRun` calls everybody, `gearAny` stops at the first true, `gearMul` multiplies, `gearVal` passes a value through.

- `blocked(x, y, r)` (any): something of yours stands there, pods and seats keep off.
- `interactLast(p)` (any): E with nothing else in reach.
- `melee(id)` (val): what is in his hand now, for example `fists` while the hatchet is out.
- `swing25(p, a, bob)`, `swingFlat(p)` (any): draw your own melee swing in 2.5D or top-down.
- `body25(cell, x, y, z)`, `body2d(g, frame, col, id)` (run): plates over the soldier's body. `cell` and `frame` are the angle, +32 lying down. `body2d` also draws the Armory turntable.
- `foeSpeed(a)` (mul), `foeArmour(armour, a)` (val): slow an enemy, change its armour for this hit.
- `dealt(a, pen, quiet, dmg)` (mul): damage you do.
- `flareLit(lit, x, y)` (val): is this spot lit at night.
- A backpack with `def.draw` in `PACKS` draws itself instead of the baked pack sheet.

## Art

- 2.5D is the main view: every new thing gets its own p25 model. Make a bake file `tools/bake/p25/g-<pack>.js`, add `GEAR.sets.push('g-<pack>')` to `05g-<pack>.js`, and name the sheets a mission needs with `GEAR.sheets.push((w, wt, guns) => [...prefixes])`.
  Guns: atlas `gun-<id>` with `pose`, `muzzle`, `eject` in the layout, as in `tools/bake/p25/guns.js`; they are picked up by name, and `pl25Use` already lists the primary, the sidearm and equipped support weapons and packs (`kit-pack-<id>`).
- Top-down must still look right: guns get a stand-in there; anything else needs a small canvas drawing.
- Draw in 2.5D through the depth queue (`v25Put`, `V25Q.add`), `pl25Hook`, `pl25Begin`/`pl25Cell`/`pl25End`; the 07p files show how. Both renderers must work: only the canvas calls listed in docs/webgl.md.
- Memory: keep a gun near the size of the existing ones; run `python3 tools/bake/p25-fit.py g-<pack>` and measure with `node tools/perf/texmem.mjs`.

## Menus

- Icon: `ICON[id]` (48x48, fills with the category colour, class `h` = highlight) and `MENU_ART.ICONS[id]` (see the header of 10d-menu-art). Silhouette `WSIL[id]` (64x20).
- Weapon render: `MENU_ART.wpnKit.W[id] = { box, parts, det, det2, anchor }` with the helpers in `wpnKit`.
- Preview: `MENU_ART.scene(id, { pal, P, hero }, draw)`; drawing helpers in `MENU_ART.sceneKit`.
- Menus: armory `WPY_NADE` and, only if the name and picture do not explain it, 3-4 words in `WPY_SAY`; loadout `LO_SECTIONS`, `LO_VEHICLE`, and the same kind of line in `LO_LINE`. No descriptions (CLAUDE.md, Menus).
- Cost: `UNLOCK_COST[id] = { c, r }`. Never add a cost to something players already have.

- In a mission: a gun's `d.hud` and a vehicle's `K.hud` draw the ammo block with the helpers of `10a-panels.js` (`pnAmmo`, `pnNum`, `pnPct`, `pnMags`, `pnCount`, `pnBar`, `pnTileSet`): numbers and bars, no words; a pack sets `def.txt`.
- Maps: `gearOn('mapMarks', (dot) => dot(obj, 'box', colour, 'Name'))` marks things you placed.

## Codes in use by the gear packs

DRLLU DLRDU DRURD (support), DUDLR DULUD DUUDR (packs), RDLRU URLUR ULRUR RUUDL (strikes), DRULL DRLDD DULLD (defences), LDRRU LDURL (vehicles).
