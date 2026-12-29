# The mix

`js/01a-audio.js` holds the machinery (voices, buses, ducks, reverb, limiter), `js/01e-mix.js` the tables and the behaviour. Test: `node tests/audio-mix.mjs`.

## Path of a sound
Every `AU.play` is one voice: gain, a lowpass for the air when it is far, pan, then a bus; plus a send into the reverb.

| Bus | Holds | Then |
| --- | --- | --- |
| `fx` | most sounds | compressor, duck, effects slider, muffle |
| `own` | the soldier's guns and gear | duck, effects slider, muffle |
| `big` | blasts | compressor, effects slider, muffle |
| `warn` | warnings, pain, interface | compressor, effects slider; skips the muffle and the low-health filter |
| ambience, music | beds, score | slider, duck, muffle |

All of it meets in a limiter, then a curve that is straight up to 0.7 and never passes 0.87. `LEVEL` in 01a is the gain staging. Chrome's compressor adds make-up gain by itself, so measure after changing a threshold.

## Voices
At most `AU.mix.max` (34) voices, and a cap per family. When it is full, the voice with the least worth (priority + 0.8 x volume - age) fades out in about 50 ms, or the new sound isn't started if it is worth less. Priority 3 always gets in. The same
sound again within its gap joins the running voice, which gets a little louder. Small sounds (priority under 2) get quieter the more of them run. Sounds that build their own nodes connect them to `kit.out`.

For a new sound: give it a family, and a range if it differs from the family's.
```js
AU.family({ titanstep: 'step' }); AU.range({ titanstep: 2600 }); AU.prio({ titanstep: 2 }); AU.gain({ titanstep: 1.2 });
```
Unlisted names are sorted by `RULES` in 01e (`...die`, `...step`, `...hit`, `...blast`); the rest go to `misc`. `AU.alert(name)` makes a sound a warning (priority 3, `warn` bus, ducks the fight).

## Place and distance
- `AU.kit.spatial(x, y, far, near)` returns volume, pan, distance and air cutoff. On screen the pan follows the picture; off screen it turns to the real direction, and sounds below the screen are slightly darker. Both views use it.
- Blasts beyond 900 units arrive late, up to 0.9 s.
- Rock and cliffs in the way (`M.occlude`, cached, at most 4 lines per 50 ms) take off level and treble; warnings are never occluded.
- Reverb: `open`, `canyon`, `base` (`sounds/ir_*.ogg`, modelled by `tools/sound/ir.py`), chosen twice a second from the rocks, cliffs and buildings around the soldier, crossfaded over 1.6 s. Frost is brighter, ash drier, the hive damper (`BIO`).

## Ducking
`AU.mix.duck('music' | 'amb' | 'fx' | 'own', to, hold, release, attack)`; the deepest running duck wins. Blasts duck everything but themselves and warnings; in a barrage each further blast ducks less. Warnings duck music and effects, long bursts lean on the
music. A big blast within 150 units leaves a quiet ringing (not with flashes turned off in Accessibility).

## Measuring
`node tools/sound/record.mjs out.wav tools/sound/fight.js sec=24` plays a fixed heavy fight (100 bugs, 3 turrets, barrages). Dec 2026, before the new music and ambience: -16.8 LUFS, -3.1 dB true peak (before this pass -23.6, with a loudness range of
0.6 LU against 2.2 now). Aim for -18 to -16 there and 10-14 LU less on a quiet walk.
