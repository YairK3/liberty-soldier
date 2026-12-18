# AAA pass: atmosphere (sky light, time of day, weather, air, final image)

Branch `aaa/atmos`. Runtime only, Canvas 2D, no new image files and no external assets (so there is no `assets/credits/atmos.md`).

## What changed

- **Sky model.** `atmSky(pal)` (08c) turns hour, biome, weather and hazard into a sunlit colour `ATM.lit` and a shadow colour
  `ATM.shd` from `SKY_KEYS` (night, dawn 6.3 h, day, dusk 18.7 h). The light map is now filled with the sunlit colour instead of
  one flat ambient. `PALETTES[*].ambient` became the biome's daylight colour (near white, warm on Hive and Frost, neutral on Ash),
  so day is bright and the hour does the darkening. The sun direction never changes (shadows are baked); the hour changes colour,
  contrast, cloud-shadow stretch, shafts and mist.
- **Cloud shadows.** `atmSkyLight(lg)` lays two drifting, world-anchored cloud layers in the shadow colour over the light map,
  stretched along the sun at dawn and dusk. Ground and units darken and cool together. `atmGlow(gg)` adds the blue skylight
  inside cloud shadows and warm sun shafts in the gaps (glow map).
- **Dawn and dusk** are warm low light with long cool cloud shadows and shafts; the old red-brown wash and red vignette are gone.
- **Night** is cool moonlight (readable ground and silhouettes); lights get wider halos because `bloomGlow` scatters more in
  dark or thick air.
- **Flashlight only when dark.** `ATM.torch` (0 in daylight, 1 at night, rising in deep dusk and storm brownouts) scales the
  cone, its rock shadows, the volumetric beam and `beamMotes`.
- **Air.** `atmAir()` draws one low-resolution buffer per frame: fog banks in two parallax layers, blizzard and storm sheets
  along the wind, spindrift low over snow, ground mist at dawn, dusk and night, low sun through murk. It cuts the clear pocket
  round the soldier with the same `WEATHER[k].clear` / `veil` numbers as before. Weather colours (`WEATHER[k].rgb`) are now
  the colour of lit fog, snow and dust instead of near-black veils.
- **Particles in depth.** `atmMotes()` (spores with big soft near-lens motes, ash flakes plus rising embers, light snow) and
  `atmStorm()` (driving snow or grit: fine far layer, middle streaks, a few big soft streaks past the lens). Density follows
  `WX.dens`, speed follows gusts.
- **Lightning.** In an ion storm `atmLightPost()` lights the whole light map in two pulses from a random side and throws hard
  shadows off rocks and big bugs away from the strike; scaled by `SAVE.acc.flash`.
- **Final image.** `atmGrade(pal)` + `postProcess`: a toe (soft-light), a warm shoulder (overlay), cool lifted blacks (screen),
  optional desaturation (Frost 0.2, Ash 0.06), per biome with night and golden-hour offsets (`BIOME_LOOK`, `LOOK_NIGHT`,
  `LOOK_GOLD`). `atmBloom()` adds highlight bloom from a quarter-size copy of the lit scene (color-burn threshold, warm tint),
  merged with the glow map so `compositeLighting` still draws once. The vignette is neutral and cool, elliptical, and is
  multiplied into the light map (`atmVig`), so it costs no screen pass and is never red; red edges now only come from the hurt
  and status washes. Grain is overlay-blended so it stays in the midtones.
- **Frost** uses a warm-white key (`ambient: rgb(246,242,234)`) with cool shadows and a 20% desaturation, so rocks and snow read
  neutral and the ground is less cobalt. The ground agent is also desaturating its textures: if the merged result looks grey,
  lower `BIOME_LOOK.snow.sat` first.

## Functions and hook points (for CLAUDE.md)

`js/08c-atmos.js` (loaded after 08b-daynight):
- State `ATM`; tables `SKY_KEYS`, `ATM_BIOME`, `BIOME_LOOK`, `LOOK_NIGHT`, `LOOK_GOLD`; `SUN_TH`.
- `atmTick(dt, sx, sy)`: called once at the top of `draw()` (09-render); integrates wind drift and refreshes the sky.
- `atmReset()`: from `envStart()`.
- `atmSky(pal)`: cached on `pal.name + envAmbKey() + hazard`. `ambientNow(pal)` (08-fx) now calls it and returns `ATM.ambS`
  (same signature; still what `castShadows` fills with).
- `atmSkyLight(lg)`: in `renderLighting` right after the light map fill. `atmGlow(gg)`: from `dnLights`.
- `atmLightPost(lg, w, vis)`: from `updateLighting` after `renderLighting` (lightning, vignette).
- `atmBloom()`: from `compositeLighting` when `AQ.level < 2`; returns the canvas to add instead of `FX.glow`.
- `atmAir(hi, k, dens, psx, psy, ca, sa, air)` and `atmStorm(k, dens, air, lo)`: from `drawEnvOverlay` (08b).
- `atmMotes(hi)`: from `drawAtmosphere` (08-fx). `atmGrade(pal)`: from `postProcess`.
- Helpers: `atmBuild` (512 px tiling noise masks, built once), `atmPat(slot, tex, rgb)` (tinted repeat pattern, re-tinted only
  when the colour changes; colours are quantised in steps of 4), `atmLayer(g, pat, k, par, th, ux, uy, dx, dy, alpha)`
  (world-anchored pattern fill with parallax), `atmPos`, `atmStreak`, `atmVig`.
- Layer caches (fps pass, 2026-12-16): every pattern layer goes through `atmLayerC(g, slot, ...)` (slots `L1`..`L16`), which
  renders the layer once into `ATM_C[slot]` (view size × k plus a margin `ATM_CM` 40 px, more for fast layers up to 192)
  and on later frames draws that buffer shifted by the camera/parallax/drift change (reprojection, snapped to whole pixels
  when nearly unscaled). It re-renders when the pattern, shape, scale (>2%) or alpha step changes, or the margin runs out
  (at most one re-render per frame). `atmCacheTrim()` (top of `atmTick`) drops slots unused for 240 frames.
  Flashlight/light pockets use one cached radial sprite (`atmPocket`, `ATM_POCKET`) instead of a gradient per frame.
- `fxSurf(w, h)` (08-fx) makes the bloom/glow scratch buffers at least 16512 px in area (taller than needed, `lw/lh` = the
  used part) so Chrome keeps them on the GPU; tiny canvases stay on the CPU and drawing the GPU scene into them stalls.

Removed: `envAmbient`, `envGradeK`, `ENV_P`, `FOG_BANKS`, `fogSprite` (08b); `biomeLook`, the old `BIOME_LOOK`, `FX.clouds`,
`FX.motes`, `FX.grade`, `FX.vig`, `AMB_CACHE` (08-fx). `envAmbKey()` stays (finer steps: 0.02 h, 4% density).
Unchanged signatures: `renderLighting(w, sx, sy, vis, dt)`, `addLight`, `castShadows`, the `paintGlow*` hooks, `lg`/`gg`.
Unchanged rules: `envSight`, `WEATHER[k].clear/veil/sight`, `drawThreatGlints`, the minimap, `FX.weather` (Off skips all
weather and motes), `FX.reducedWeather` (no cloud shadows, shafts, banks or near layers; fewer particles), `FX.shadows`,
`FX.glowStrength`, `SAVE.acc.flash`, low graphics (no light map: flat veil plus far/middle particles only).

Files touched: `js/08-fx.js`, `js/08b-daynight.js`, `js/08c-atmos.js`, `js/09-render.js` (one line: `atmTick` in `draw()`),
`js/02-data.js` (`ambient` of the three palettes, values only).

## Performance

`node tests/scenes.mjs` (PROFILE=1), draw calls per frame before → after: firefight 280 → 242, night 311 → 248, fog 286 → 250,
blizzard 273 → 267, swarm 580 → 586, explosions 656 → 638. Memory about +7 MiB (noise masks, tinted pattern slots, bloom
buffers). Frame times were measured while four other agents were baking, so they are not comparable; the first run's base
numbers are in `/tmp/aaa/atmos/perf/base.txt`. Per frame the pass adds: 2 pattern fills on the half-res light map, up to 2 on
the quarter-res glow map, one air buffer (half-res in weather, quarter-res otherwise) with 2-5 pattern fills, and 4 small
blits for bloom. No per-frame allocations.

A WebGL2 post pass was tried by the first run (`/tmp/aaa/atmos/work/gltest.mjs`) and dropped in favour of the Canvas 2D grade;
its measurements were lost in the interruption, so treat that as "not pursued", not as a proven result.

Since 2026-12-17 the whole renderer runs on WebGL (docs/webgl.md): the grade above is one shader pass there (`GLX.grade`), and the
light map, glow map, bloom buffers, layer caches and the air buffer are GPU render targets. The Canvas 2D path described here is
the fallback and draws the same picture.

## Known gaps

- No heat shimmer (needs a displacement pass; not cheap in Canvas 2D).
- Light shafts are cloud-gap glow, not true shadow-cast volumes from rocks.
- On Low graphics weather is off by preset, as before; night there is still the old radial fallback.
- Hive ground at dusk is very saturated red in sunlit patches: that comes from the ground texture under a warm key and should
  settle once the ground agent's calmer textures are merged; if not, lower the dusk key's red in `SKY_KEYS`.

## Suggested CHANGELOG lines

- Skies have weather you can feel: cloud shadows drift across the ground, dawn and dusk glow warm with long cool shadows, and nights are lit by cool moonlight.
- Fog, blizzards and dust storms now roll past in layers with gusts, spindrift and embers, and ion-storm lightning lights up the battlefield.
- A new filmic finish: gentler bloom, a soft lens vignette, fine grain, and your flashlight only shows when it is dark.
