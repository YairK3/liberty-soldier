# AAA pass: the Swarm (bug units)

## What changed
Every Swarm unit is now a real 3D form: a signed-distance-field model (ellipsoids, round cones, carves) ray-marched in WebGL2
(headless Chromium on SwiftShader) with a top-left key light, cool fill, SDF soft shadows and AO, two-lobe chitin specular,
curvature wear and crease grime, procedural pitting / ridges / mottling, and subsurface for sacs. One species family (umber and
ochre chitin, bone blades and spikes, amber/acid bile, small hot amber eyes and green gland lights), one silhouette per type:

| type | design |
|---|---|
| skitter | flat scuttler: crescent head shield with swept cheek horns, pincers, saw-edged ribbed tail with a whip spine |
| hunter | lean oxblood needle body, hammer head, two long serrated bone scythes held forward, forked tail |
| spitter | ribbed nozzle head, olive thorax, a caged acid-bile bulb on its back, cheek glands |
| spewer | small armoured front dragging a bloated cluster of amber sacs with mortar siphons |
| brute | wide plated tank: spiked shoulder bosses, tusks, flank and dorsal spikes, green gland between the tail plates |
| charger | weathered bone battering ram with swept horns over a dark tapering body, the same gland at the tail |
| titan | slate carapace with keels and spines on stilt legs, amber flank sacs, lit maw between serrated jaws |
| flyer (Descant) | wasp-waisted diver: dark hump, wide head, hooked talons, banded sting (+ the membrane wings) |
| burrower (Undertone) | pale ringed grub behind a toothed shovel head and two digging spades |

## Files
- `tools/bake/swarm.js`: the baker core (model DSL `Model`, GLSL generation, lighting, atlas baking). Self-contained (does not use lib.js).
- `tools/bake/swarm-models.js`: materials (`mat`), the nine creatures (`SWARM[type] = { r, ppu, rig, build(P) }`), leg segment sets
  (`LEGSETS` a = light, b = heavy, c = titan stilts), `bakeSwarm`.
- `tools/bake/swarm-run.mjs`: runner. `NODE_PATH=/opt/node-tools/node_modules node tools/bake/swarm-run.mjs [only=skitter,legs,...] [out=dir] [preview=1] [angles=32] [ss=2]`.
  Full bake ~10 min; it rewrites the `SWL` layout table in `js/07m-swarm.js` (between the `/*SWL<*/ ... /*>SWL*/` markers) and
  `assets/painted/swarm.json`. `out=/tmp/x preview=1 angles=8` gives quick contact sheets (`prev-<type>.png` in `/tmp/aaa/swarm/prev`).
- Assets (`assets/painted/`): per type `sw-<type>-f` (front layer: head + thorax + weapons, 32 angles, 8 columns), `sw-<type>-r`
  (rear layer: abdomen), `sw-<type>-x` (quarter-res: glow-mask rows on top, ground-shadow rows below), `sw-<type>-d` (corpse, 16
  angles, 4 columns, shadow baked in); `sw-legs-a`, `sw-legs-b`, `sw-legs-c` (femur rows 0-3, tibia rows 4-7, 32 angles each).
  Still used from the old set: `bugwings`, `bugshield`, `mound-<biome>`, `moundglow`, `bile`. Removed: `bug-*`, `bugglow-*`,
  `bugdead-*`, `buglegs-*`, `bugs.json` (and their baker is no longer needed for bodies; `tools/bake/bugs.js` still bakes wings, shield, mounds, bile).
- `js/07m-swarm.js`: `SWL` (layout + rigs from the baker), `SWT` (rig per type), `swGait(a, T, R)` (walk cycle advanced by the
  distance really covered, so planted feet do not slide; `a.gc` cycle, `a.gm` 0 idle .. 1 walking), `swPose(T, R, cyc, swayY, mode)`
  (six two-bone legs into the shared `SWP` buffer; mode 1 tucked for flight, 2 trailing for a leap).
- `js/07e-paint-bugs.js`: `swarmAlien(a, jo)` (whole ground bug: baked shadow, legs, rear and front layers hinged at the waist with
  sway, breathing, tail wag, head twitch, bite rear-back and lunge, wind-up flicker, hurt flash, burn / gas tint, titan maw),
  `swLegsDraw` (painted leg segments along the pose), `swLegFrame` (cached pre-drawn leg frames for far or crowded bugs and
  `AQ.simpleLegs`), `swCell`, `swShadow`, `paintFlyer`, `paintShield`, `paintMound`, `paintCorpse`, `paintPuddle`, `paintGlob`,
  `paintGlowBugs` (glow rows of the x atlas into the glow map; weak spots throb).
- `js/07-art.js`: `drawAlien` now = stalker fade → `swarmAlien` or `drawAlienProc` (the old procedural bug, kept as the fallback)
  → `drawAlienMarks` (bars, labels, shield plate, stun ring, titan beam). `js/07c-painted.js`: `paintBug` is a stub; the two
  loader regexes name the new atlases.
- No hitbox, speed or AI change. Drawn size follows the model (1 model unit = the hitbox radius).

## Outside my ownership
- `js/08-fx.js` `renderLighting`, the painted-bug line: the condition is now `PGR && pBugOk(a.type)` (the flyer used to fall through
  to the old procedural eye blob) and the spitter's body light is smaller and bile-green.
- `tests/smoke.mjs`, `tests/scenes.mjs`: `pimg('bug-skitter')` → `pimg('sw-skitter-f')` (the "painted art loaded" probe).
- `tests/swarm-cost.mjs` (a tuning aid, not in CI) counts leg draws from the `sw-legs-*` sheets and the cached six-leg frames.

## Status, size, performance
- All nine types done to the same standard; logic and smoke tests pass. Checked: shield skitter, cloaked stalker, hunter crouch
  and leap, hurt flash, burning / gassed, surfaced burrower, titan wind-up, corpses of every type, low graphics.
- Download: new `sw-*` atlases 9.2 MB; the removed `bug*` atlases were about 13.5 MB. Decoded: about 280 MB for all `sw-*`
  (titan ~75 MB of it), less than the old set (its charger and titan sheets alone were over 200 MB). All of them now load with
  the mission (the old loader left the titan and corpses lazy, which showed the procedural fallback first).
- `tests/scenes.mjs` "swarm" scene (96 bugs): 683 draw calls, about 7 per bug (shadow, legs, two layers, glow, marks).
- Partial rebakes: `only=<types|legs>` and `layers=r,f,x,d` (for example `layers=d` rebakes only corpses).

## Draw cost: the unit sprite cache (`js/07n-units.js`, Dec 2026)
Drawing each layer as a rotated, scaled atlas cell every frame was the most expensive part of a crowded frame (a software
canvas filters every pixel of a rotated draw). `UC` now caches each layer once per (atlas cell, quantised angle, device size) in a
small canvas of its own, cropped to its opaque pixels, and draws it axis-aligned at whole device pixels (a plain blit).
- `ucBegin(g)` reads the canvas transform (only similarity transforms are cached); `ucDraw(im, cell, sx, sy, C, sw, sh, ang, wx, wy,
  sil, step)` draws a cell centred on a point of that frame, turned by `ang` plus the frame's own turn; `ucRect(...)` is the same
  for any source rectangle drawn about the frame's origin (soldier). Both return false when the caller must draw it itself
  (not a similarity, too big (`UC.maxSide` 400 px), not built yet), so every old path stays as the fallback.
- Angles are quantised so the farthest opaque pixel moves at most `step` px between steps (bodies 1, legs 1.5, shadows 3-4).
  Bugs keep their drawn heading (`a.ucA`) until it changes by more than about a pixel at the rim; breathing below 2% no longer
  changes the drawn size and the front layer's bob is dropped from its size (sub-pixel).
- Builds: at most `UC.budget` 48 a frame; while the cache is full, an entry is only built when asked for again within 40 frames;
  `lazy` entries (the soldier's aim) always wait for the second request. LRU by pixel count (`UC.maxPx` 24 M px, ~96 MB),
  freed canvases are reused. `ucStats()` / `ucClear()` for tests and debugging.
- `ucCrop(im, C, th)` measures the opaque bounds of every cell of an atlas once (quarter-size copy, one atlas a frame); `ucCell`
  draws only that part on the direct path (same pixels, less area).
- Swarm: `swarmAlien` hands the common case (not crouched, no squash) to `swarmFast` (07e): shadow, far-LOD leg frame or the 12
  live leg segments, rear and front layers (+ additive pass and hurt-flash silhouette) through `swLayer`; burning/gassed discs,
  titan mouth and marks stay live. Corpses (`paintCorpse`) too. Tithe: shadow, legs, body (+ flash) and wrecks (07g).
  Soldier: body cells, trim, shadow and legs through `ucRect` (07f).

## Known gaps / next
- The burrower's travelling mound and its glow web, the wings, the shield plate and bile puddles are the previous bake.
- Titan legs are one 256 px segment stretched to about 100 world units: fine at gameplay zoom, soft in extreme close-up.
- Mandibles are baked closed (the head twitches and lunges as a whole); wings, shield plate, mounds and bile are the previous bake.
- New atlases have no half-size mips (the old `bug-*` ones had); minification at 1080p is about 2x and looked clean.

## CHANGELOG suggestions
- The Swarm has been redesigned: every bug type now has its own body, weapons and silhouette, rendered as real 3D creatures.
- Bugs walk on thick jointed legs with planted feet, breathe, sway and rear back before they bite; corpses match the new bodies.
