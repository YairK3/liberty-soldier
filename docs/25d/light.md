# 2.5D light and effects

Only runs while the 2.5D switch is on, on the WebGL renderer, with effects on. Everything is inert otherwise.

| File | What it holds |
| --- | --- |
| `js/08y-lit25.js` | the NH buffer (view-space normal, height, coverage of what is on screen) and the light pass |
| `js/08f-fx25.js` | explosions, smoke, fire, muzzle flashes, blood, impacts: pooled particles with a real height |
| `js/08g-sky25.js` | tracers, orbital laser and lance, light columns, falling ordnance, weather |
| `js/08h-game25.js` | the only link to the game: its events and state in, one call per stage of the frame out |

## A frame

1. `g25Begin(sx, sy)` (the frame's shake): takes the camera from 01b-view25d, clears the NH buffer and reads what is in the air.
2. Ground, then `g25Ground()`: scorch, blood and the shadows of airborne things, so they get lit.
3. Sprites, back to front. A sprite with shape also draws its `-nh` cell with the same transform into `lit25Ctx(ctx)`. The buffer holds absolute heights (ground included), so anything off the ground or on a plateau draws with `lit25Shape(g, im, ...source, ...target, h0, h1)`, which adds a height, sloping from the left edge to the right one if `h1` is given (`GLX.shape`, sprite mode 5 in 08z). `lit25Atlas(colour, normals, height, hMax)` makes that atlas on the GPU from baked world-space normals and heights.
4. `compositeLighting` calls `g25Light(FX.light)`, which replaces the light-map multiply. Lights are `lit25Light(x, y, h, radius, colour, strength, shadows)`; every `addLight` event light is one too.
5. `g25Over()`: smoke, fire, beams, tracers and weather. They hide, pixel by pixel, behind anything that stands nearer the camera (`lit25Depth`, `lit25Line`, on `GLX.depth` in 08z).

`LIT25.sunBaked` is true in the game, because the 2.5D art has the sun (`V25.SUN`) baked in: only point lights shade it. The lab turns it off for its stand-in sprites. `LIT25.debug` 1 shows the buffer, 2 sun shadows, 3 point lights. Effects stand on `groundZ(x, y)`, so they follow cliffs and craters.

The looks Yair picked (fireball, shockwave and firestorm; star, tongue and burst flashes; spray on hits, gush on kills) stay, and `window.__fxv` still overrides them.

When `FX25.fill` (last frame's puffs, in screens' worth of pixels) passes `fx25Heavy`'s limit, smoke, fire, dirt and flames go into `FX25.half`, a half-size surface laid over the scene; sparks, embers and flashes stay full size.

## Limits

- Until a sprite draws into `lit25Ctx(ctx)` it is lit like flat ground, casts no live shadow and hides no effects. The old top-down art does none of that.
- Shadows come from what is on screen: a tall thing outside the view casts none.
- Point-light shadows only for the first lights flagged for them (`LIT25.MAXSH`), 24 lights in all.
- Those shadows are worked out first, at half size (`LIT25_SH`, one light per colour channel of `LIT25.sh`): neighbouring pixels start their steps at 16 different places and the light pass averages exactly that 4x4 block, leaving out what lies at another height. Small things in the air cast whole soft shadows this way, without more steps.
- Kinds of bullets other than tracers (bolts, rockets, flames) still use their own drawing.

## Looking at it

In the real game: `node tools/25d/game.mjs <out-dir> [blast,shell,fire,gun,laser,strike,storm,drop]` (planet 5, tilted).

`node tools/25d/shot.mjs <out-dir> blastA@0.4,laser,ashstorm@10` renders stills of the light lab (`tools/25d/lab.html`, stand-in sprites, no game needed) in seconds. `node tests/lit25.mjs` checks the light, the shadows, hiding behind tall things, and every lab scene.

## Shape files and exposure
- Save `-nh`, `-n` and `-h` images **lossless** (`toDataURL('image/webp', 1)`). Lossy WebP mixes the normals into the height channel, and the sprite then shadows itself with grain.
- Point lights roll off (`knee` in `LIT25_FS`, sooner on sprites than on the ground), and in 2.5D the glow map goes on with `screen` instead of `lighter` (`compositeLighting`), so bright sprites next to fire keep their detail.
