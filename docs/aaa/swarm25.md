# 2.5D Swarm (tilted camera)

Everything here is behind the 2.5D switch (`?view=25d`, off by default); top-down asks for none of these files. The shared camera
contract is `docs/25d.md`. `P25` (js/07q-swarm25.js) copies its numbers from `V25`; `withCtx` and the arcade map switch `P25.on` off
because menu canvases are drawn from above.

## Camera and projection
- Orthographic, fixed heading, pitched 55 degrees above the horizon. World x = screen x, world y = down the screen, z = up.
- Drawing frame (world units): `(x, y * sin55 - z * cos55)` (`p25y(y, z)`).
- Sun: `V25.SUN` = normalise(-0.5, 0.3, 0.81): from the left and in front, so visible faces are lit and shadows run right and a little up the screen.

## Baking
- `node tools/bake/swarm-run.mjs tilt=55 [only=skitter,titan] [layers=r,f,g,s,d] [preview=1] [out=dir]` (NODE_PATH=/opt/node-tools/node_modules in the cloud).
- Same SDF creatures as the top-down bake (`tools/bake/swarm-models.js`); `build({ tilt: true })` lets a model change for the
  tilted view (sides and belly are now seen). The ray-marcher (`tools/bake/swarm.js`) takes `pitch`, `zc`, `t0` per view.
- One cell per yaw (32 yaws, cell i = yaw i/32 turns, same convention as `a.ang`); never rotated at run time.
  Square cells; the ground point (0, 0, 0) is at (0.5, ay) of every cell.
- Layers: `sw25-<type>-r` rear, `-f` front (cut where the rear is nearer the camera, so drawing r then f is correct from every
  side), `-g` glow (half res), `-s` ground shadow (quarter res, centred on the ground point, ay 0.5), `-d` corpse with shadow (16 yaws, 4 columns).
- `-t` the dead bug in the air (every type but the titan): 16 yaws (columns) x 12 steps of a flip (rows) about one skew axis (`TUM25` in
  swarm-models.js), no shadow, lit without a ground under it (`uTum` turns the camera and the sun around the model). Step 0 = the pose of `-d`.
  `sw25Flip(d, n)` picks the step from `d.pitch` and `d.roll`; a body leaning in a pile uses it too. `layers=t` bakes only these
  (flyer: `only=flyer25 xl=t`), 30 to 110 s per type.
- `drawCorpses25(vis)` (09-render, right after `g25Ground()`) draws every corpse above blood and scorch marks: flat ones at once, those with
  `d.z > 1` or `d.lv > 0` through the depth queue, with `sw25CorpseShade` on the ground under them. The top-down view still draws corpses in the decal loop.
- `-nh` shape for the light pass (half res): view normal x, y in RG, height / 512 world units in B. `sw25Shape` draws it into `lit25Ctx(g)`
  (`lit25Shape`) when the lighting code runs, raised by the ground under the bug and its own height: the buffer holds absolute heights.
- More shapes, saved lossless: `-dn` corpse, `-tn` body in the air (heights `hb` radii too high in the sheet, taken off again when drawn), both half
  size; `sw25-flyer25-nh` (half size, centre `z0` radii up); `sw25-legs-<set>-n` (same cells as the legs, normals only: the height runs from one end
  of the segment to the other at run time). Bake: `layers=dn,tn`, `only=flyer25 xl=nh,dn,tn`, `only=legs layers=n`. The extras write `sw25-mound-nh`, `sw25-breach-nh`, `sw25-bile-nh` and `sw25-shield-nh` (half size; `nh` in their layout = cell px, bile: 2 = half).
- `-o` (titan only): the front layer with the maw open, used while it aims and fires.
- Resolution is capped at 3.6 px per unit; the titan has its own `ppu25` 2.2 and framing `frame25`. `stand=1` previews it with its legs.
- Bake types into separate folders side by side, then `node tools/swarm25/assemble.mjs <dir> ...` merges the layouts and packs the images into the game.
- **Packing** (`tools/swarm25/pack.py`, run by assemble): a baked sheet is a grid of square cells, two thirds of it empty. Every cell is cut to what is drawn in it and
  the pieces are packed into a new sheet; `js/07q-swarm25pack.js` (`SW25PK`, written by the tool) says where each piece went. `SWL25` keeps the sizes of the whole cells, and
  `sw25Put` / `sw25PutShape` / `sw25PutSil` draw cell j as if the grid were still there: always use those. Body-in-the-air, glow and shadow sheets also get smaller
  (`SCALE` in pack.py). 987 MB decoded became 405 MB for all three planets, about 360 on one. Always bake into a folder: a packed sheet can't be packed again.
- Layout table: `swarm25.json` and `SWL25` in js/07q-swarm25.js.

## Runtime (js/07q-swarm25.js)
- Switch: `P25.on`. While off, every function returns false and nothing is downloaded (`paintLoadAll` loads sets with 25 in their name only in 2.5D).
  Units draw inside the squashed world transform, so every hook goes through `sw25Hook(fn, a, z, b)`, which undoes the squash: the functions
  see a uniform scale where a bug at world (x, y) appears at (x, p25y(y, 0)). Hooks: drawAlien, drawCorpse, drawFlyerShadow, drawFlyer,
  drawMound, drawBile, drawLobs (07-art), the shadow pre-pass `sw25Shade` (09-render), `sw25GlowAll` (08-fx).
- `sw25Alien(g, a)` = everything `drawAlien` does for a Swarm unit: sends flyers and mounds to 07q, applies the Stalker fade, draws the shield
  plate before or after the body (07q), the bug, then its marks (HP bars, stun ring, the titan's beam from the maw to the ground).
- `sw25Draw(g, a, jo)`: ground shadow, leg shadows, far legs, rear layer, front layer, near legs. A leg is "near" when it points toward the
  camera by more than 0.2 of its length; far legs draw tibia then femur, near legs femur then tibia, each group sorted by depth.
- Hidden 11.25-degree steps: the heading is smoothed a little (`S.yaw`), a cell is kept until the heading is 62% into the next step
  (no flicker between two cells), and the change is a 75-130 ms crossfade on big bugs (R 19 and up; small ones just switch, a ghost shows more there than the few pixels of step) in which one of the two cells is always opaque.
  Hips turn smoothly along with the fade; feet never see the steps. No fade while a bug whips round.
- Life without rotation: bob and sway from the walk cycle, breathing (the rear layer only grows, so the seam to the front never opens), bite
  (front lifts back, then snaps along the heading), hit jolt, stagger, hurt flash, burn and gas tint, wind-up tremble, hunter crouch and leap
  arc (shadow slides along the sun), climbing out of the ground (sprite cut at the ground, legs unfold, a bank of loose earth over the cut).

### Rig (rig, overridden by rig.t25; all in hitbox radii R)
| key | meaning |
|---|---|
| `hx [3]`, `hy`, `hz` | hips, front / mid / hind pair. `hy` and `hz` may be one number or one per pair. Put them where the leg leaves the FLANK as seen by the camera: near legs are drawn over the body from the hip on, so a hip under the middle of the shell looks glued to its top |
| `fx [3]`, `fy [3]` | feet at rest, on the ground |
| `l1`, `l2` | true 3D bone lengths (`lm [3]` in t25: factor per pair). Without them they are derived from the top-down rig |
| `kz` | knee height while standing. The bones set how high the knee could go; below that the bend plane leans over (front knees forward, hind knees back) until the knee is at `kz` |
| `A`, `duty` | half stride, share of the cycle on the ground. Cycles per second = speed / (2 A R / duty) |
| `lift` | height of a step (default 0.3) |
| `wk` | leg thickness factor passed to `sw25Leg` (one number or one per pair) |
| `mouth`, `mouthZ` | the titan's maw: forward and up |

Tried and good on the skitter: `{ hx: [0.6, 0.2, -0.25], hy: [0.74, 0.8, 0.5], hz: [0.4, 0.38, 0.36], kz: 0.66, l1: 0.62, l2: 1.02, fx: [1.2, 0.2, -0.95], fy: [1.45, 1.75, 1.4], wk: 1.3 }`
(hips at the rim of the shell and low knees; hips further in lay the near thighs across the top of the shell).

### Gait
`swGait` (07m) advances the cycle by distance covered. `sw25Pose(a, T, R, ox, oy, oz, mode, s)` keeps each foot as a fixed world point in `a.s25.f`
(made once per bug): a planted foot cannot slide however the bug turns or strafes. A foot lifts when its swing phase comes, when the bug stands
still in an awkward stance (at most two at a time), or when the hip has left its reach; it lands ahead of its rest spot along the direction of
travel. Then two-bone IK in 3D with constant lengths. Output `SW25P` (hip, knee, foot per leg, world x, y, z), order `SW25O`, `SW25Q.near`.

### Viewer
`node tools/swarm25/view.mjs types=skitter act=walk,turn,bite zoom=6 assets=<bake dir>[,<legs dir>] out=<dir>` (all arguments are listed at the top of the file).
`trail=1` marks footholds, `figure=1` adds a soldier-sized capsule, `scene=1` puts all types in one picture, `rig={...}` tries t25 values
without a bake, `check=1` measures foot slip and bone lengths, `gl=1` draws with GLX.

## Air, ground and bile
Baker `tools/bake/swarm25-extras.js` (`window.bakeSwarm25x`, called at the end of `bakeSwarm25`), runtime `js/07q-swarm25air.js`.
Bake keys for `only=`: `flyer25`, `burrower25`, `bile25`, `shield25` (`xl=` picks parts: flyer25 `b,s,d`, burrower25 `m,e,c`). All
four at full quality take about 5 minutes on a shared 4-core machine. Layout tables sit next to `types` in `swarm25.json` under the same keys.
The generic body loop skips `flyer`; `flyer25` writes `types.flyer` with only a corpse (`d`), which `sw25Corpse` draws.

| file | contents |
|---|---|
| `sw25-flyer25` | the whole Descant: 24 yaws (columns) x 8 rows: wing stroke 0-5 (up to down, played ping-pong), 6 dive (wings folded, talons out), 7 screech (reared, wings flared, maw lit). The anchor (cell centre) is the BODY CENTRE, not the ground point |
| `sw25-flyer25-s` | the same 24 x 8 as ground shadows, then the same 8 rows again blurred (for height) |
| `sw25-flyer-d` | corpse with crumpled wings and shadow, 16 yaws |
| `sw25-flyer-t` | the dead Descant falling with its wings spread, 16 yaws x 12 steps of a flip |
| `sw25-mound-<biome>`, `sw25-mound-g` | 16 yaws x (2 travelling + 3 swelling frames); glow of the swell |
| `sw25-breach-<biome>` | 16 yaws x 3 frames: head and spades through the crust, reared up, coming down over the rim |
| `sw25-clods-<biome>` | 8 loose clods |
| `sw25-bile` | 4 puddles, 8 splats (span 2 radii, foreshortened, never rotated), 8 wobble frames of a glob |
| `sw25-shield`, `sw25-shield-s` | plate of the shield skitter, 32 yaws; its ground shadow |

- **Wings** are not SDF: `wing25` gives a point of a membrane for a stroke angle and sweep, meshed and lit in its own shader (veins,
  scalloped edge, sun through the skin when lit from behind, body shadow and body occlusion marched in the body's SDF). Each
  stroke frame is the average of 9 instants (real motion blur).
- **Height**: the body is drawn at `p25y(a.y, a.h + 0.42 R)`; the shadow lies `z * (0.62, -0.37)` world units down-sun on the ground, wider,
  softer (crossfade to the blurred rows) and fainter with height. In a dive the two close in on each other. The sprite leans at most 7
  degrees between baked yaws, which hides the 15 degree steps and reads as banking.
- **Undertone**: mound (`a.under`), swell (state 1, frames by `a.stT`), breach (first 0.4 s of state 2, and backwards in state 3); on the
  surface it is a normal `sw25Draw` body. Thrown clods are ballistic arcs computed from the clock (no state). The crust is
  baked per planet (`CRUST25` in the baker: basalt slabs, dry clay plates, snow slabs; `biomes=ash,hive,frost`) and a mission loads only its own. `SW25SOIL` colours the earth other bugs climb out of.
- **Bile**: `sw25Puddle` hits as a splat, spreads, bubbles and dries out; `sw25Glob` flies `sin(pi f) * 140` high with torn-off drops
  behind it and its own shadow on the ground.
- **Shield**: cells facing the camera have the skitter's body cut out of them (drawn after the body), cells facing away are whole (drawn before).
  Rebake `shield25` whenever the skitter's `tilt` model changes.
- DSL trap: the first primitive of a layer must have `k: 0`. With a blend, `col_*` loses its distance to float rounding and that layer's
  material wins everywhere when two layers are rendered as one (`genShader(M, 'all')`: corpses, breach frames).

The hooks are in place (see Runtime). Still open: splat decals (kind 1) could use `sw25Splat`.

## Mission structures (Belfry, spore tower, brood heart, brood farm eggs)

`js/07r-brood25.js` (after 07r-sites25.js) draws the four in the 2.5D view on every biome. Top-down never touches it: every hook is behind `V25.on`, and the `brood25` entry of `PAINT_SETS` loads nothing when the view is off.

**Art.** `assets/painted/brood25-{belfry,tower,heart,eggs}.webp`, each with `-n` and `-h` (shape for the light pass, half size, lossless), `-g` (glow), `-s` (ground shadow) and a `.json`. 4.5 MB together.

| Sheet | Cells | Height |
|---|---|---|
| belfry | 0-3 alive (picked by its place), 4 broken stump with the crown beside it | ~190 |
| tower | 0-2 alive, 3 and 4 dead | ~110 |
| heart | 0-3 the beat (0 at rest, 3 full), 4 burst | ~90 |
| eggs | 0-3 alive, 4 and 5 popped; baked for `e.r` = 12 and scaled by `e.r / 12` | ~40 |

**Baking.** `tools/bake/brood25.js` only adds shapes and packing; the renderer and materials are those of `nests25.js`.

    node tools/bake/scenery.mjs brood25 only=belfry cells=0 k=0.5 ss=1 prev=<dir>   # quick look
    node tools/bake/scenery.mjs brood25                                             # full bake
    node tools/bake/brood25-table.mjs                                               # writes BROOD25 in 07r-brood25.js; don't edit it by hand

Added to `nests25.js` for this: larger part limits (`MAXP` 1100, `MAXC` 112, `MAXE` 44), `s.dark` (darker flesh, default 0), and egg `glow` >= 3 = a bare burning core without the sinew net (vents, throat, spouts).

**Runtime.** `brood25Hook(fn, o)` is the first line of `drawRoost`, `drawHeart` and `drawTower`; eggs are queued one by one with `brood25Egg`, their floor and label with `brood25Nest`. `brood25Ground` bakes the resin floor into the ash ground tiles (elsewhere it is drawn in the shadow pass). `brood25Light(kind, o, L)` replaces the flat lights, and `brood25Y(o, z, old)` gives smoke and bursts their height (`old` = the top-down offset).

- Label and bar heights: `BR25_L`. Belfry 240, tower 158, heart 158, eggs 108. Drawn over everything.
- Below half health the glow stutters (`brood25Smoke`). On death the standing cell topples in 0.85 s (`brood25Topple`) while the wreck fades in; a thing that was already dead when first seen shows the wreck at once.
- Heart: `brood25Beat` crossfades cells 0-3. Eggs: `cl.warned` 1 = single jerks, 2 = no pause, both glow brighter.
- Belfry flock: six drawn-only Descants (`brood25Flock`), 176-212 up, behind the spire first and then in front. They are not enemies and can't be shot.

**Hits.** In 2.5D `roostHitAt` is a circle at the spire's foot; top-down it is still the capsule up to the crown. Released Descants start 90 units up the map at height 70: on screen that is at the crown, but their shadow is behind the spire.

**Loading.** Only the structures the world has (`brood25Has`), and only on Swarm missions.

**Pictures.** `node tools/shots/brood25.mjs <out> [scene,...] [biome=ash|hive|frost] [hour=13] [view=25d|top] [k=2]`; scenes are listed at the top of the file. `node tests/view25d.mjs` checks that all four draw, alive and dead.

## Legs
- **Sprites**: `LEGSETS25` in `tools/bake/swarm-models.js`: straight femur and tibia models for the sets a (light), b (heavy), c (titan stilts), axis along +x,
  dorsal side up. `bakeLegs25` bakes them (`only=legs`, `legsets=a,b`; `only=` unset bakes them too) into `sw25-legs-<a|b|c>.webp`, layout under `legs` in `swarm25.json`.
- **Directions** are indexed relative to the camera, not by azimuth and elevation: `psi` = the segment's angle on the screen (32 steps), `th` = its angle
  toward the camera (12 rows, 15 degrees apart). All cells of a row have the same projected length, so one cell fits every direction near it.
  Cells are stored lying along x (tight boxes) but lit by the world's sun for their real direction; the game turns them back, so the light is
  at most half a step off. Only the elevations a segment can take (`el`) are baked; other directions use the nearest cell.
- **Layout**: `{ np, th, a: { W, H, s: [femur, tibia] } }`, segment = `{ d: px per unit of length, h: cell height, w: cell width per row, m: per row a bit mask
  of the psi steps present }`. Positions are not stored: `sw25LegSet` repeats the baker's packing (femur rows, then tibia rows on a new line, left to right, wrap at W).
  Keep the two loops the same.
- **Runtime** (`js/07q-swarm25legs.js`): `sw25Leg(g, set, seg, x0,y0,z0, x1,y1,z1, thick)` puts the ends exactly on the two points; `thick` multiplies the
  baked thickness, which goes with the segment's length (pass `wk`). `sw25LegShadow(...)` is a soft strip; two that meet at a joint add up to one.
- Set c is modelled for the titan's proportions (shin about 2.3 times the thigh). If those bones change a lot, change the femur's radii with them or the knee won't match.
- Decoded: a 6 MB, b 18 MB, c 57 MB (c: 430 px on a 151-unit shin = 2.85 px per unit).
- **Ground bugs**: `lift25(M, P, dz)` stands a tilted build on its legs, `coxae25` adds the ball joints at the hips of `rig.t25` (which must stay in step with `dz`).
  Flanks, bellies and faces are extra parts behind `P.tilt`; `eyeT`, `mawT`, `glandT` are cooler versions of the emitters, which blew out to flat discs from the side.
