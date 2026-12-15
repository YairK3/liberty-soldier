/* Stratagem Loadout terminal (SQUAD LOADOUT, MISSION PREP). Placeholder from the terminal foundation:
   it shows the old briefing sections inside the new frame until the Stratagem Loadout screen replaces this file. */
TERM.add('loadout', {
  title: 'STRATAGEM LOADOUT', short: 'LOADOUT', order: 10,
  glyph: '<path d="M12 1.5l3.6 6.2h-2.4v5.6h-2.4V7.7H8.4z"/><path d="M6 15h12l3 7.5H3z"/>',
  tabs: [['squad', 'SQUAD LOADOUT'], ['prep', 'MISSION PREP']],
  alias: { loadout: 'squad', mission: 'prep' },
  legacyNeeds: ['planet', 'mission', 'loadout', 'foot'],
  legacy: tab => tab === 'prep' ? ['planet', 'mission', 'foot'] : ['loadout', 'foot'],
  render: tab => '<div class="t-view t-legacy brief' + (tab === 'prep' ? ' split' : '') + '"></div>',
  badge: () => SAVE.loadout.length + '/' + MAX_LOADOUT,
});
