# Score engine (`js/01c-music.js`)

Plays the sets of docs/audio.md. `AU.mod.music` calls it every frame; eight times a second it reads the game, the rest is WebAudio scheduling (about 0.02 ms a frame).

- **Intensity**: `musicThreat(s)` turns a sample of the game into one number (small enemies hunting you within 900, further ones a third; heavies; damage taken; breaches, drops, an uplink defence; for tense: suspicion, a nest within 750, a patrol within 800, an enemy calling help). `musicStep(st, s, dt)` smooths it and sets the state. Both are pure. Enter at `MUSIC_UP`, leave below `MUSIC_DOWN` for `MUSIC_HOLD` seconds.
- **Timing**: fight and heavy come in on the next beat, everything else on a bar line. After 70 s of calm the score rests at 30% for 50 s, then returns for a minute (`musicRest`); a set may give its own `rest` level.
- **Sets**: the front by `G.faction`; `boss-*` while a colossus is awake or a Cantor / titan is near, and 7 s longer (`heavy` below half health); `extract` with `call` (first 12 s), `hold`, `last` (15 s and the boarding); `menu` outside missions. A missing set is replaced by the front's own, then the other front's; with none at all the synth score in 01a plays. While a set is still decoding the running one carries on and keeps following the intensity.
- **Sections**: all stems start on one context time; the next section takes over at the sample of the loop end, sections that fail to load are skipped, and a set doesn't begin with the section heard last.
- **Memory**: `CAP` 130 MB of decoded sections (running, next, or the set about to be needed: a boss within 1900, extraction after the objectives). A set is measured when first decoded. Stingers are kept (a few MB) and come on top.
- **Stingers** (`MUSIC_STINGS`): `win`, `lose`, `drop` (landing), `objective` (an objective or nest done), `boss` or `bosswake` (it wakes), `bossdown` (else `objective`). `duck` = level of the score meanwhile (0.35). A stinger is skipped while another plays, except results and bosses.
- **Pause**: 01a calls the engine with `{ paused: true }`: lowpass at 420 Hz, half volume. Hidden tabs are silent. With the sound or the music slider off for 8 s everything is freed.
- **Debug**: `MUSIC.set / want / state / section / levels / bytes / loaded / stings / intensity / sample / failed`. An exception hands over to the synth score for good (`failed`).

Test: `node tests/audio-music.mjs` (logic, engine with generated sets, then the real sets' files, stems and sizes).
