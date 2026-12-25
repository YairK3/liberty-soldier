# 2.5D light and effects

Only runs while the 2.5D switch is on, on the WebGL renderer, with effects on. Everything is inert otherwise.

| File | What it holds |
| --- | --- |
| `js/08y-lit25.js` | the NH buffer (view-space normal, height, coverage of what is on screen) and the light pass |
| `js/08f-fx25.js` | explosions, smoke, fire, muzzle flashes, blood, impacts: pooled particles with a real height |
| `js/08g-sky25.js` | tracers, orbital laser and lance, light columns, falling ordnance, weather |
| `js/08h-game25.js` | the only link to the game: its events and state in, one call per stage of the frame out |

## A frame

1. `g25Begin(cam)`: clears the NH buffer and reads what is in the air. `cam = { k, ox, oy }`: device pixels per world unit, and the projected world position of the top-left pixel.
2. Ground, then `g25Ground()`: scorch, blood and the shadows of airborne things, so they get lit.
3. Sprites, back to front. A sprite with shape also draws its `-nh` cell with the same transform into `lit25Ctx(ctx)`. `lit25Atlas(colour, normals, height, hMax)` makes that atlas on the GPU from baked world-space normals and heights.
4. `compositeLighting` calls `g25Light(FX.light)`, which replaces the light-map multiply. Lights are `lit25Light(x, y, h, radius, colour, strength, shadows)`; every `addLight` event light is one too.
5. `g25Over()`: smoke, fire, beams, tracers and weather. They hide, pixel by pixel, behind anything that stands nearer the camera (`lit25Depth`, `lit25Line`, on `GLX.depth` in 08z).

`LIT25.sunBaked = true` when the colour art already holds the sun: then only point lights shade it. `LIT25.debug` 1 shows the buffer, 2 sun shadows, 3 point lights. `D25.groundH(x, y)` lets the effects follow cliffs and craters.

The looks Yair picked (fireball, shockwave and firestorm; star, tongue and burst flashes; spray on hits, gush on kills) stay, and `window.__fxv` still overrides them.

## Limits

- Shadows come from what is on screen: a tall thing outside the view casts none.
- Point-light shadows only for the first lights flagged for them (`LIT25.MAXSH`), 24 lights in all.
- Kinds of bullets other than tracers (bolts, rockets, flames) still use their own drawing.

## Looking at it

`node tools/25d/shot.mjs <out-dir> blastA@0.4,laser,ashstorm@10` renders stills of the light lab (`tools/25d/lab.html`, stand-in sprites, no game needed) in seconds. `node tests/lit25.mjs` checks the light, the shadows, hiding behind tall things, and every lab scene.
