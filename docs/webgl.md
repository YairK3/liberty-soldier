# The WebGL renderer (GLX)

The game's drawing code is about 15,000 lines of Canvas 2D calls (`ctx.drawImage`, paths, gradients, blend modes). Since December 2026 those calls run on the GPU: `js/08z-gl.js` is **GLX**, our own implementation of the Canvas 2D drawing API on WebGL2. No library is used and no game drawing code was rewritten for it; `ctx` in `09-render.js` is a GLX context instead of a `CanvasRenderingContext2D`.

Why this shape: Canvas 2D in Chrome is GPU-backed too, but every call is a separate, state-heavy operation, rotated sprites are filtered expensively, and blend modes such as soft-light force whole-canvas passes. GLX turns a frame into roughly a hundred batched draw calls.

## Which renderer runs

`09-render.js` picks at load:

| Case | Renderer |
|---|---|
| Hardware WebGL2 | GLX (`GPU === true`, `ctx.gl === true`) |
| No WebGL2, software WebGL (SwiftShader, llvmpipe), shaders fail to compile | Canvas 2D (`GLX.why` says why) |
| Graphics → Renderer → Compatibility (`localStorage['liberty.renderer'] = 'canvas'`) | Canvas 2D |
| `?canvas2d` in the address | Canvas 2D |
| `?webgl` in the address | GLX even in software (tests, screenshots) |

A canvas that has given out a WebGL context can never give a 2D one, so `GLX.init` tries everything that can fail on a scratch canvas first. The Renderer setting is per device, not in the save, and needs a reload (done at once from the ship, at the next start from a mission).

**Everything must keep working on Canvas 2D.** Both renderers run the same drawing code; anything GLX-only is behind `ctx.gl` / `GLX.on` / `GPU`.

## How GLX works

- **One open batch per surface.** 32 bytes a vertex: position, uv, premultiplied colour, an info word (mode, texture unit, flags, gradient row) and the uv bounds of the source rectangle. Modes: solid, sprite, linear gradient, radial gradient, pattern. A batch names up to 12 textures and ends only when its blend mode or clip changes, a 13th texture is needed, or it is full.
- **Drawing to another surface does not end a batch.** The open batch is parked on its surface (`park`, no GL calls) and taken up again when drawing returns (`switchTo`, `unpark`; the GL state is applied lazily by `sync` at the next flush). So `lightDisc`/`glowDisc` alternating between the light map and the glow map cost two draw calls a frame, not two per light. This matters most on tile-based GPUs (every Apple chip), where each render-target switch stores and reloads whole multisampled buffers: on an M2 the first version, which flushed on every switch, ran the Tithe scene at 0.39x the speed of Canvas 2D. A parked batch is drawn when its surface is sampled (`texOf`), when something it samples is about to change (`settle`/`settleAny`: a surface being drawn to, cleared or resized, a canvas being re-uploaded, the scratch copy being reused), when the gradient ramp wraps, and at `present()`. `GLX.stats.passes` counts render passes a frame (about 20 in a fight), `GLX.stats.parks` the parked batches.
- **Paths that need the stencil cost two draw calls each** and end the batch (any fill that is not one convex outline). Exception: a small outline (up to 16 points) that can be seen whole from one of its corners, such as an arrowhead or a chevron, is a triangle fan too (`starFan`). Keep them out of per-object loops: splat decals (six overlapping circles) are one tinted sprite on GLX (`splatSprite`, 09-render).
- **Sprites** (`drawImage`): one quad. The uv is clamped to the source rectangle in the shader, so atlas cells never bleed. Images get mipmaps and 4x anisotropy; a rotated, scaled cell costs the same as an aligned one, which is why the unit sprite cache (`UC`, 07n) is bypassed on GLX.
- **Gradients** are rows of a 256 × 1024 ramp texture (stops interpolated unpremultiplied, as browsers do); radial gradients solve the two-circle equation per pixel from a small float texture.
- **Paths** are flattened in device space. Convex fills are triangle fans; everything else is stencil-then-cover (non-zero and even-odd). Strokes are tessellated with joins, caps and dashes; hairlines fade instead of thinning. `clip()` is a stencil bit. Edges are antialiased by 4x MSAA on the main buffer, the light map and the glow map.
- **Blend modes.** Porter-Duff modes are blend functions. `lighter` on an opaque target is folded into the normal blend state (premultiplied colour, zero alpha), so glows and solids share a batch. Overlay, soft-light, saturation, colour and the other separable/non-separable modes run a second shader that reads the backdrop (the resolved MSAA texture, or a copy).
- **Text** is rendered once per string and font into a small 2D canvas and drawn as a tinted sprite.
- **2D canvases as sources.** Baked art (ground tiles, sprites built at load) stays on real 2D canvases. GLX patches the 2D prototypes to count draws per canvas (`canvas.__glv`), so a canvas is re-uploaded only when it changed, and to remember gradient stops, pattern sources and `Path2D` commands, which the browser does not let you read back.
- **Render targets.** `GLX.surface(w, h, { msaa, opaque })` is an offscreen target with the same drawing API (`getContext()`), used wherever a buffer is drawn into every frame.
- **Render passes are what costs on an Apple chip.** Each time drawing comes back to the multisampled game buffer the chip reads it in and writes it out again (about 100 MB at 2x). So: surfaces made with `late: true` (light map, glow map, 2.5D shape buffer) keep full batches in `t.dq` until they are read, instead of interrupting the scene; `GLX.scene(GLX.main)` finishes the scene before other buffers are drawn; `fresh(t)` clears before a draw that covers all of `t` (but never right after `t` was resolved); `dropStencil(t)` throws the stencil away at the end of a pass. After the 2.5D light pass (`GLX.pass(..., { single: true })`) the game buffer is two plain textures used in turn until `GLX.grade` writes the multisampled one again. Only soft sprites and whole-screen passes belong in that stretch; a path drawn there works (`toMulti`) but costs the move back. `node tools/shots/capture.mjs <out> ash5-blasts view=25d w=1440 h=900 dsf=2 passes=1` prints every pass, resolve, fill and target of a frame.
- **Painted sheets are BC7 on the card** in the 2.5D view (`js/08y-texpack.js`), a quarter of the memory of RGBA8. A sheet is uploaded as RGBA8 and drawn from that at once; a shader then encodes it, mips included, a helping of 4x4 blocks at a time (GPU to GPU through a pixel buffer, nothing is read back), and the texture is swapped. Frames in play encode 4096 blocks (1024 while they run late); in menus, while loading and while the drop is held in the dark (`GLX.dark`) as many as the card does in about 25 ms, on a timer, and never more than one helping is queued (`E.busy`). The drop waits for `GLX.packWait()` to reach 0. Left as RGBA8: canvases, sheets under 65,536 pixels, normals and heights (`GLX.packSkip`: BC7 shows on them), the top-down view, cards without `EXT_texture_compression_bptc`, software renderers (`?texpack` forces it there). Off: `?rawtex` or `localStorage['liberty.texpack'] = 'off'`. BC7 and not ASTC because every Mac and every PC card takes BC7, at the same 8 bits a texel; ASTC would only add phones, which can't play. A sheet whose sides aren't multiples of 4 gets clear padding: use `rec.tw`/`rec.th` for texture coordinates, and in a `GLX.pass` shader declare `uniform vec2 <name>_k` (the share the image fills) or it is given an exact, unpacked texture. The ground materials (07o-terrain25) go through the same encoder in their own context.
- **Context loss** is handled: frames are skipped while the context is gone and every texture and target is rebuilt when it returns.

Public API (all on `GLX`): `init(canvas, { software })`, `on`, `why`, `renderer`, `surface`, `isSurface`, `tint(src, r, g, b, a)`, `flat(src, r, g, b, a)` (only the outline of src, in one colour), `sprite(c, m, src, shape, tint)` (one turned quad, its numbers in `GLX.Q`: no context state and nothing allocated, for things drawn by the hundred), `color(css)`, `grade(ctx, o)`, `begin()`, `present()`, `flush()`, `warm(src)`, `has(src)`, `pixels(x, y, w, h)` (bottom row first), `onRestore(fn)`, `onUpload`, `stats` / `last` (`draws`, `verts`, `stencil`, `uploads`, `adv`), `debug` (adds `stats.why`: what ended each batch and what was uploaded), `texBytes`, `texBudget`.

## What the game does differently on GLX

- `fxTarget(w, h, o)` / `fxSurf(w, h)` (08-fx) return GLX surfaces: the light map, the glow map and its bloom chain, the weather layer caches and the air buffer (08c), the bloom buffers, the lens-fringe buffers. Sprites that are built once still use `fxCanvas`.
- `lightSprite(rgb)` and `softSprite(col)` return `GLX.tint` objects: one white sprite tinted per draw, so every light and soft particle shares a texture. A 2D context can draw a tint object too (the patched `drawImage` builds the tinted canvas on first use).
- `postProcess` calls `GLX.grade`: toe, shoulder, saturation, lift, low-health drain and film grain in one shader pass instead of five full-screen blend fills.
- `ucBegin` (07n) reports "not cached", so units are drawn straight from their atlases.
- `draw()` calls `GLX.begin()` first and `GLX.present()` last.
- Texture warm-up, top-down view only (2.5D: `art25Warm`, docs/25d.md) (`GLWARM`, `glWarmStart/Step/Save` in 09-render): the painted sheets a biome and faction used are remembered per device (`localStorage['liberty.glwarm']`) and uploaded one every 40 ms from the moment the briefing picks the planet.

## Rules when you change drawing code

- Use only Canvas 2D calls GLX implements: transforms, `globalAlpha`, `globalCompositeOperation`, fill/stroke styles (colours, gradients, patterns), line styles and dashes, paths (including `Path2D`, `roundRect`, `arcTo`), `fill`/`stroke`/`clip`, `fillRect`/`clearRect`/`strokeRect`, `drawImage`, `fillText`/`strokeText`/`measureText`. Not implemented: `getImageData`/`putImageData` on the game canvas, `filter`, shadows (`shadowBlur`), `isPointInPath`. Bake-time canvases are real 2D canvases and can use anything.
- A buffer you draw into every frame must come from `fxTarget`/`fxSurf`. A 2D canvas that changes every frame is uploaded every frame.
- Don't draw the game canvas, or a GLX surface, into a 2D canvas: it cannot be read without a stall. Draw it into another GLX surface.
- Many differently tinted copies of one sprite should be one white sprite and `GLX.tint`.
- `'copy'` only replaces what the draw covers (the canvas clears everything else); every use in the game covers the whole buffer.

## Measured

M2 MacBook Air (8 GB, on battery), Chrome 159, 1440x900 at 2x, Ultra, commit 318e321, `tools/perf/bench.mjs`, 8 s per scene. "1% low" is the frame rate of the slowest 1% of frames, which is what a stutter feels like.

At the display's 60 Hz (`uncapped=0`):

| scene | Canvas 2D fps | GLX fps | Canvas 2D 1% low | GLX 1% low |
|---|---|---|---|---|
| firefight (40 bugs) | 57.2 | 59.6 | 20.1 | 56.5 |
| swarm (96 bugs) | 54.3 | 60.0 | 29.3 | 56.5 |
| night (40 bugs) | 57.8 | 59.9 | 29.9 | 56.8 |
| blizzard (40 bugs) | 59.9 | 60.0 | 56.5 | 56.5 |
| blasts (48 bugs) | 58.0 | 60.0 | 29.9 | 56.5 |
| Tithe (36 machines) | 59.6 | 60.0 | 56.5 | 59.5 |

Uncapped (headroom):

| scene | Canvas 2D fps | GLX fps | speed-up |
|---|---|---|---|
| firefight | 95.4 | 142.8 | x1.50 |
| swarm | 70.9 | 135.6 | x1.91 |
| night | 74.2 | 134.5 | x1.81 |
| blizzard | 113.9 | 160.1 | x1.41 |
| blasts | 84.7 | 131.6 | x1.55 |
| Tithe | 206.8 | 142.8 | x0.69 |

GLX draws 72 to 80 draw calls in 16 to 20 render passes a frame in every scene. Its frame cost is nearly flat (about 7 ms uncapped whatever is on screen), which is why the light Tithe scene, where Canvas 2D has little to do, is the one place the old renderer has more headroom; both are far above the display rate there. Texture memory is 410 to 530 MB in the Swarm scenes and 680 to 930 MB on Tithe maps.

The first version (6a923ec, a flush on every render-target switch and stencil-filled splats) measured 213 to 481 draw calls a frame on the same Mac: night x0.98 and Tithe x0.39 uncapped, with 1% lows of 30 at 60 Hz in both.

## Tests and tools

- `node tests/gl2d.mjs [out-dir] [case,...]`: 16 drawing cases through the browser's canvas and through GLX, compared pixel by pixel (with an out-dir it writes canvas | GLX | difference pictures).
- `node tests/webgl.mjs`: the game on GLX: starts, draws the same picture as Canvas 2D in a day fight, a night fight and a blizzard, recovers from a lost context, offers the Renderer setting.
- `node tools/shots/capture.mjs <dir> [scenes] [renderer=2d]`: the 23 reference stills, on GLX by default.
- `node tools/perf/texpack.mjs <sheets> [out=dir]`: what BC7 does to a sheet (PSNR, crops raw | packed | difference x8). `bench.mjs pack=1` prints a scene's texture memory once everything is packed.
- `node tools/perf/frame.mjs [scenes] [view=25d|top] [root=dir] [why=1]`: the game's own script time, garbage, draws, stencil fills and uploads per frame, with the GL calls emptied, so it works without a graphics chip and compares two checkouts over the same frames.
- `node tools/perf/bench.mjs`: frame rate of six busy scenes on both renderers. On a machine with a graphics chip: `node tools/perf/bench.mjs channel=chrome headed=1 dsf=2` (add `uncapped=0` for the display's real frame rate). It also prints draw calls, render passes, uploads and texture memory per frame; these are the same on any machine, so `force=1 why=1` (or `why=2`, which names the calling function) on a machine without a graphics chip still shows what ends batches. Look at render passes first, then stencil fills, then texture-slot overflows.
- The other suites run on whatever the machine gives: Canvas 2D in CI (no graphics chip), so both renderers stay covered.
