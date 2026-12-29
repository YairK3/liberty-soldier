/* ---------- audio: score for the Tithe front ----------
   Written and rendered by tools/music/tithe.py (its LEVELS must match these); the music itself is described in docs/audio/tithe.md. */
MUSIC_SETS.tithe = {
  bpm: 112, beats: 4, bars: 16, key: 'C minor',
  dir: 'sounds/music/tithe/',
  sections: ['a', 'b', 'c'],
  stems: ['bed', 'pulse', 'engine', 'drums', 'brass'], // engine is a mono file
  levels: {
    calm: { bed: 1 },
    tense: { bed: .85, pulse: .75 },
    fight: { bed: .5, pulse: .9, engine: .95, drums: .9, brass: .3 },
    heavy: { bed: .4, pulse: .8, engine: 1, drums: 1, brass: 1 } },
  hits: { enter: 'hit-enter', clear: 'hit-clear' },
};
