/* ---------- audio: score for the menus, bosses, extraction and results ----------
   Composed and rendered by tools/music/moments*.py, notes in docs/audio/momentsmus.md. Everything grows out of the fronts' two motifs: the Drop (fourth up,
   step back, fourth up), here also in the major as "the Oath", and the Tithe's Demand. Keep `levels` in step with LEVELS in those files. */
Object.assign(MUSIC_SETS, {
  menu: { // the bridge before a drop: four 40 s sections, one stereo mix each (the menu has a single level)
    bpm: 72, beats: 4, bars: 12, key: 'D minor',
    dir: 'sounds/music/menu/', sections: ['a', 'b', 'c', 'd'], stems: ['mix'],
    levels: { calm: { mix: 1 } },
  },
  extract: { first: true, /* always from section a: the countdown is a + b */ // 30.0 s a section, so the 60 s countdown is a + b; the Oath comes in with `last`
    bpm: 144, beats: 4, bars: 18, key: 'D minor / F major',
    dir: 'sounds/music/extract/', sections: ['a', 'b'], stems: ['pulse', 'strings', 'brass', 'theme', 'drums'],
    levels: {
      call: { pulse: 1, strings: .62, brass: .3, drums: .42 },
      hold: { pulse: .9, strings: .95, brass: .85, drums: .85 },
      last: { pulse: .75, strings: .72, brass: .78, theme: 1, drums: .95 },
    },
  },
  'boss-swarm': { // the Diapason
    bpm: 144, beats: 4, bars: 18, key: 'D minor',
    dir: 'sounds/music/boss-swarm/', sections: ['a', 'b'], stems: ['organ', 'pulse', 'drive', 'theme', 'drums'],
    levels: {
      fight: { organ: .8, pulse: .9, drive: .9, theme: .32, drums: .85 },
      heavy: { organ: .85, pulse: .75, drive: .85, theme: 1, drums: 1 },
    },
  },
  'boss-tithe': { // the Escheat
    bpm: 84, beats: 4, bars: 12, key: 'C minor',
    dir: 'sounds/music/boss-tithe/', sections: ['a', 'b'], stems: ['engine', 'machine', 'gears', 'brass', 'choir'],
    levels: {
      fight: { engine: 1, machine: .88, gears: 1, brass: .7, choir: .22 },
      heavy: { engine: .9, machine: 1, gears: .85, brass: 1, choir: 1 },
    },
  },
});
Object.assign(window.MUSIC_STINGS, { // all but win and lose keep to D G F Bb C, the notes every set shares
  win: { file: 'stings/win' }, lose: { file: 'stings/lose' }, drop: { file: 'stings/drop', duck: .3 }, objective: { file: 'stings/objective', vol: .95, duck: .4 },
  boss: { file: 'stings/boss', duck: .2 }, bossdown: { file: 'stings/bossdown', duck: .1 },
});
