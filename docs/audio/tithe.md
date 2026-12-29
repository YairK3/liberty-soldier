# The Tithe: musical identity

Machines that repossess worlds. A press, a clock, a ledger being counted, and low brass that states the debt.

- **Tempo / metre**: 112 bpm, 4/4, 16 bars (34.286 s, exactly 1 512 000 samples at 44.1 kHz; one beat = 23 625 samples).
- **Key**: C minor with two foreign notes that never resolve: **Db** (minor second over the root) and **Gb** (tritone).

## Motif "the Demand" (7 notes, 2 bars)

```
beat    1     2     2.75  3.5   | 1        2.5   3
note    C     C     Db    C     | Gb       F     Db
length  3/4   1/2   1/2   1/2   | 1 1/2    1/2   2
```
Beats count from 1 inside each bar (2.75 = the last sixteenth of beat 2 ... i.e. 1.75 beats after the bar line; 3.5 = 2.5 beats after it).
As offsets in beats from the start: C 0, C 1, Db 1.75, C 2.5 | Gb 4, F 5.5, Db 6 (held 2).
Register: trombones/horns C3-Gb3 with tuba/bass octave below; bells or piano fragments C5-Gb5.

- Answer (bars 3-4): C 0, C 1, Db 1.75, C 2.5 | **Ab** 4, **G** 5.5, **Gb** 6 (held 2). The second half goes up and slides down in semitones.
- Fragment when calm / tense: only `C C Db C` or only the falling `Gb F Db`, far away.
- Heavy: motif + answer in full, in octaves.

## Harmony (4 bars per chord pair, 8-bar loop)

| bars | 1-2 | 3-4 | 5-6 | 7 | 8 |
| --- | --- | --- | --- | --- | --- |
| root | C | Ab | Db | F#(Gb) | G |
| colour | Cm (add Db) | Ab maj / C | Db maj over C pedal where the bass holds | Gb maj | G with b9 (Ab) |

## Machine rhythm

- Ledger tick (sixteenths): accents every **7** sixteenths, reset every 2 bars (7+7+7+7+4).
- Press (kick) on 1, 1.75 after, 2.5 after: steps `0 7 10` of 16 per bar; the anvil/plate on beats 2 and 4 (steps 4 and 12).
- Bass ostinato, per bar in sixteenths: `R . R R . R . Rb2 R . R . R5b . R Rb2` (R = root, Rb2 = minor second, R5b = tritone).


## What is rendered
Set `tithe` (`js/01c-music-tithe.js`), files in `sounds/music/tithe/`: three sections, five stems each, plus `hit-enter` (the press comes down as a fight starts) and `hit-clear` (steam and the last three notes of the Demand).

| section | material |
| --- | --- |
| `a` Assessment | press groove; the Demand in low brass, from bar 9 an octave of horns, choir and violins on top |
| `b` The Count | half time, growling bass that opens on the ledger accents, the Demand at half speed |
| `c` Foreclosure | four bars of 7/8 and one of 4/4 per four-bar phrase (4 x 14 + 8 sixteenths), the Demand squeezed into them |

| stem | content |
| --- | --- |
| `bed` | drone (whole cycles per loop), a plant working far off at uneven intervals, fragments of the Demand, thin strings |
| `pulse` | ledger ticks, gated noise, spiccato cellos, a soft heartbeat |
| `engine` | distorted bass, mono, side-chained to the kick |
| `drums` | press (kick), steel plates, gear noise, timpani fills, drops at bars 1 and 9 |
| `brass` | the theme, stabs, choir at the peak, tremolo violins, struck chimes |

Acoustic notes are started early by the time their sample needs to speak (up to 110 ms), then humanised by about 5 ms; machine parts sit exactly on the grid. Every filter, reverb and gate is circular, so loops have no seam.

## Measured (decoded Ogg)
Calm -26.5, tense -24, fight -18, heavy -16 LUFS in all sections; highest peak of the heavy sum 0.86. 1-4 kHz holds about 4 % of the energy in heavy. The step at a loop point is below 0.6 of the 99.9th percentile sample step of the same stem. The written theme note is the strongest pitch class in 64-79 % of the notes of the full heavy mix, and among the top three in 86-97 %.

## Rebuild
`tools/music/fetch.sh` once, then `python3 tools/music/tithe.py [a b c] [--scratch=dir]` (about a minute; the scratch folder gets float wavs). `LEVELS` in the script must match the js file. The render is seeded, so it repeats.

## Open
- One section is 34.3 s; with four stereo stems and one mono that is 54 MB at 44.1 kHz and 59 MB at 48 kHz.
- Nobody has listened to it; everything here is measured.
