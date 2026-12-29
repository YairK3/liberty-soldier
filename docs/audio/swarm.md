# Swarm score

Set `swarm` (`js/01c-music-swarm.js`), composed and rendered by `tools/music/swarm.py`. 128 bpm, 4/4, 16 bars a section = 30.0 s exactly, D minor with a flat second (Eb, phrygian) and, where it gets ugly, Ab.

## The motif ("The Drop")
Eight notes: a fourth up, a step back, another fourth up, then a fall onto the flat second and home.

| bar | notes (C4 = 60), length in beats |
| --- | --- |
| 1 | D3 1.5, G3 0.5, F3 1, Bb3 1 |
| 2 | A3 2.5, F3 0.5, Eb3 1 |
| 3 | D3 (long) |

Full theme, 8 bars (horns at this pitch, trombones an octave under):

| bar | melody | chord |
| --- | --- | --- |
| 1 | D3 1.5, G3 .5, F3 1, Bb3 1 | Dm |
| 2 | A3 2.5, F3 .5, Eb3 1 | Dm |
| 3 | D3 1.5, G3 .5, F3 1, C4 1 | Bb |
| 4 | Bb3 2.5, A3 .5, G3 1 | Gm |
| 5 | A3 1.5, D4 .5, C4 1, F4 1 | F |
| 6 | Eb4 2.5, D4 .5, Bb3 1 | Eb |
| 7 | A3 2, G3 1, Eb3 1 | Cm6 (= A half-diminished) |
| 8 | D3 4 | D5, no third |

Using it: calm takes notes 1-4 or only the last three (F Eb D), slow, one instrument. The dotted rhythm (1.5 .5 1 1) is enough to recall it on drums or low brass. For a win, end bar 8 on D major with F#4 on top; for a loss, stop on the Eb.

## What exists
- `sounds/music/swarm/`: sections `a` (the theme over a march), `b` (the hive: pedal D, bars of 5+5+6 sixteenths, clusters, a phrygian line in the horns), `c` (the theme at half speed over a chorale, then eight bars of climb onto A). Each has five stems of exactly 1 323 000 samples: `bed`, `pulse` (mono), `drive` (cello and violin ostinato, counter-lines, trombones and tuba), `theme` (horns, violins and cellos in octaves, choir, cymbal swells), `drums`. Plus `hit-enter` (4.5 s) and `hit-clear` (8 s), which use only D, A and the flat second so they fit over any bar.
- `tools/music/perf.py`: the performance layer over `orch.py`: crossfaded dynamic layers, round robin, phrasing, slides, layered drums (soundfont taiko for the body, a recorded bass drum for the skin, a stick click), low synthesis, `chain()` (the tail of each section rings into the next).
- Seams: a section's file begins with its own tail for 40 ms and then the previous section's (a > b > c > a), so it loops onto itself and also follows its neighbour. Starting a set cold therefore lets a little reverb of `c` through at the start of `a`.

## Rebuild
`sh tools/music/fetch.sh`, then `python3 tools/music/swarm.py [wav=<dir>]` (about 3 min; `hits` renders only the two hits). The random seeds are fixed. `TARGET` sets the loudness of each part, `LEVELS` the state mixes; copy `LEVELS` to `js/01c-music-swarm.js` when it changes, and `TRIM`/`ride` even out the sections.

## Measured (LUFS, a / b / c)
calm -25.7 / -24.4 / -25.8, tense -24.1 / -23.0 / -24.3, fight -17.1 / -17.0 / -17.3, heavy -15.6 / -16.0 / -16.5; highest peak of any sum 0.90. In heavy 1-2 kHz sits about 15 dB and 2-4 kHz 20-22 dB under the whole, which leaves room for guns.
Two decoded sections take 95 MB at 48 kHz. A sixth stem would not fit under the engine's 120 MB cap with two sections loaded.

## Open
Nobody has listened to it yet; balance and phrasing were judged from loudness, spectra, pitch salience and onset timing.
