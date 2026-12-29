# The big moments: menu, bosses, extraction, stingers

Sets and stingers in `js/01c-music-moments.js`, written in `tools/music/moments_{menu,extract,boss,sting}.py` on top of `perf.py`; `moments.py` holds the shared themes, the desk and the mastering.

## The Oath
The Swarm's motif (the Drop: a fourth up, a step back, a fourth up, see swarm.md) in the major. It doesn't fall onto the flat second, it climbs home. Bars in D (C4 = 60), length in beats:

`D3 1.5 G3 .5 F#3 1 B3 1 | A3 3 F#3 .5 G3 .5 | A3 1.5 D4 .5 C#4 1 B3 1 | A3 2 F#3 1 E3 1 | D3 1.5 G3 .5 F#3 1 B3 1 | D4 2.5 C4 .5 Bb3 1 | A3 1.5 B3 .5 C#4 1 E4 1 | D4 4`
over D, D, Bm, A, G, Gm, A, D. The Bb in bar 6 is the one shadow in it. In `extract` it stands in F over Bb, F, Dm, C, Bb, Bbm, C, F, so the D minor ostinato fits under it.

## Sets

| set | tempo, length | sections | stems |
| --- | --- | --- | --- |
| `menu` | 72 with rubato, 4 x 40.0 s | `a` Watch (far horn with the Drop, the ship's clock), `b` Muster (the Drop as a string chorale, a distant drum corps), `c` Names (piano and one cello; the Demand's half step and tritone in the piano), `d` Oath (in the major, held back, then dark again) | `mix` |
| `extract` | 144, 2 x 30.0 s: the 60 s countdown is a + b | `a` the Oath in long notes over 16 bars, `b` eight dark bars, then the Oath at full speed; both end in a two-bar climb | `pulse` (mono), `strings`, `brass`, `theme` (only in `last`), `drums` |
| `boss-swarm` | 144, 2 x 30.0 s | `a` the Drop at half speed over a 3+3+3+3+2+2 gallop, `b` sinking organ clusters, shouts, a new horn line, two bars of hammering | `organ` (our own additive pipes, church organ, low choir), `pulse` (mono), `drive`, `theme`, `drums` |
| `boss-tithe` | 84 (3/4 of the front's 112), 2 x 34.286 s | `a` Demand, answer, both raised, then the Demand at half speed; `b` chanted stabs, a horn lament, the debt called in | `engine` (mono, ducked by the press), `machine`, `gears`, `brass`, `choir` |

Stingers: `win` and `lose` have the score to themselves (D major, D minor). `drop`, `objective`, `bossdown` use only D G F Bb C, the notes D minor and C minor share, so they fit over either front; `boss` is a D / Ab cluster.

## Rebuild
`sh tools/music/fetch.sh`, then from the repo root `python3 tools/music/moments.py [menu] [extract] [boss-swarm] [boss-tithe] [stings] [wav=<dir>]` (1 to 3 min each). Seeds are fixed. `LEVELS` must match the js file; `*TARGET` is the loudness of each stem before the set is brought to -16 LUFS; `S.ride` is a fader curve over a section; `master` prints everything.
Seams work as in swarm.md: a section starts with the previous one's ringing tail, after 40 ms of its own.

## Measured (decoded Ogg, stereo loudness)
menu -20.8 / -20.0 / -19.9 / -19.3 LUFS (a to d); extract call -22, hold -18, last -16; both bosses fight -18, heavy -16; highest peak of any sum 0.87. Stingers -14.5 (win, boss, bossdown) to -18 (lose).
With the engine's 25 ms overlap the step at every section change is at most 0.2 of the 99.9th percentile sample step. In `last` and `heavy` 1-2 kHz lies 14-17 dB and 2-4 kHz 20-24 dB under the whole.
The written theme note is among the three strongest pitch classes in about 70 % of the longer notes of the full `last` mix. Decoded at 48 kHz: extract and boss-swarm 52 MB a section, boss-tithe 59, menu 15; the six stingers 16 together.

## Open
Nobody has listened to it. Balance and phrasing were judged from loudness, spectra, pitch salience and onset timing. An extraction that follows another one starts with section `b` (the engine never begins with the section heard last), so its last 15 s carry the broad version of the Oath instead of the fast one.
