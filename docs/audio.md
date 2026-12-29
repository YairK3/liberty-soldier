# Audio

Read this before touching sound. `js/01a-audio.js` holds the core (`AU`: buses, one-shots, loops, sample groups, synth versions). Everything newer lives in files that
load right after it and use the extension API documented at the end of 01a (`AU.bank`, `AU.def`, `AU.loopDef`, `AU.gap`, `AU.alert`, `AU.hook`, `AU.onReset`, `AU.mod`, `AU.kit`).

| File | Holds |
| --- | --- |
| `js/01c-music.js` | the adaptive score engine, plays the stems in `MUSIC_SETS` |
| `js/01c-music-swarm.js`, `-tithe.js`, `-moments.js` | the sets: Swarm front, Tithe front, and menus / bosses / extraction / results |
| `js/01d-ambience.js` | planet beds, time of day, weather, hazards |
| `js/01e-mix.js` | voice limits, distance, occlusion, ducking |
| `js/01f-foes.js`, `-player.js`, `-strats.js`, `-moments.js` | sounds by owner: enemies; soldier, guns, impacts, menus; stratagems, vehicles, objectives; drop, bosses, extraction |

A sound is `AU.play(name, arg, x, y)` in the game code. An `AU.def` version runs first; if it returns false, the ElevenLabs take (`EL`), the sample version (`K`) and the synth (`S`) follow.

## Yair's picks (keep them)
Gun shots, `blastA` / `blastHeavy`, the reload, `roar_*`, `squelch_*` / `smack_*` (hits) and `bugvoice_*` were chosen by Yair from auditions. They stay the main voice of their sound. Layers around them (a distant
tail, a casing, a second take from the same recording session) are fine; replacing them is not. He asked for real CC0 recordings wherever a sound can be one, no laser samples on guns.

## Music sets
```js
MUSIC_SETS['swarm'] = {
  bpm: 126, beats: 4, bars: 16, key: 'D minor',
  dir: 'sounds/music/swarm/',            // files are <section>-<stem>.ogg
  sections: ['a', 'b'],                  // same stems and length in each; the engine alternates them at loop ends
  stems: ['bed', 'pulse', 'strings', 'brass', 'drums'],   // every stem of a section loops together, sample-locked
  levels: {                              // stem volumes per state; a missing stem is silent
    calm: { bed: 1 }, tense: { bed: 1, pulse: .7 }, fight: { bed: .7, pulse: 1, strings: 1, drums: .8 }, heavy: { pulse: 1, strings: 1, brass: 1, drums: 1 } },
  hits: { enter: 'hit-enter', clear: 'hit-clear' },       // optional one-shots: a fight starts, a fight ends
};
```
States: `calm` (nobody hunts you), `tense` (suspicion, a nest or patrol close by), `fight`, `heavy` (a big wave or heavies). Special sets, played instead of the front's own while they apply:
`menu`, `boss-swarm`, `boss-tithe`, `extract` (levels `call`, `hold`, `last`: the last 15 s), and stingers in `MUSIC_STINGS = { win, lose, drop, boss, objective, ... }` (`{ file, vol, duck }`).
All sets render to -16 LUFS for their loudest level. Decoded audio costs 0.34 MB per second and stereo stem, so a section stays under about 32 s x 5 stems (55 MB); only the running set and the next one are held.

## Tools
- `tools/music/fetch.sh` + `tools/music/orch.py`: an offline orchestra (recorded VSCO/VCSL instruments, CC0; FluidR3 GM, MIT). Each set has its own `tools/music/<set>.py`.
- `tools/sound/fsget.sh`: fetches CC0 recordings from freesound.org by page URL, refuses any other licence, prints the credits row.
- `tools/sound/record.mjs`: records what the game plays during a scripted scene and prints loudness, peak and voice count.

## Rules
- Files: Ogg Vorbis, 44.1 kHz, mono for anything positional, stereo for music and ambience beds; seamless if looped. One-shots peak-normalised near -3 dB, trimmed so they start within 5 ms.
- Every file has a row in `assets/credits/` (source page, author, licence). CC0 for recordings; MIT is fine for FluidR3.
- A sound that can happen more than twice a second needs at least 4 takes; use `kit.smp`, which never repeats the last take.
- Nothing may allocate per frame without need, and a missing or undecoded file must fall through quietly.
