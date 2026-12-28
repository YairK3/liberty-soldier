/* ---------- audio: score for the Swarm front ----------
   Composed and rendered by tools/music/swarm.py, notes in docs/audio/swarm.md. 128 bpm, D minor with a flat second; three 30 s sections:
   a = the theme over a march, b = the hive, c = the theme at half speed and a climb. `pulse` is mono, the rest stereo. Keep `levels` in step with LEVELS in swarm.py. */
MUSIC_SETS['swarm'] = {
  bpm: 128, beats: 4, bars: 16, key: 'D minor',
  dir: 'sounds/music/swarm/',
  sections: ['a', 'b', 'c'],
  stems: ['bed', 'pulse', 'strings', 'brass', 'theme', 'drums'],
  levels: {
    calm: { bed: 1 },
    tense: { bed: .85, pulse: .85, strings: .16 },
    fight: { bed: .35, pulse: .85, strings: 1, brass: .85, drums: .92 },
    heavy: { bed: .3, pulse: .85, strings: 1, brass: 1, theme: 1, drums: 1 },
  },
};
