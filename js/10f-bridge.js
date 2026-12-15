/* War Table (sector war map) and Systems (settings, controls) terminals: the screens with no
   counterpart in the reference, drawn with the shared terminal components. */
TERM.add('war', {
  title: 'WAR TABLE', short: 'WAR', order: 40,
  glyph: '<path fill-rule="evenodd" d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zm0 3a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z"/><circle cx="12" cy="12" r="3"/>',
  tabs: [['map', 'GALAXY MAP']],
  alias: { war: 'map' },
  legacyNeeds: ['war'],
  legacy: () => ['war'],
  render: () => '<div class="t-view t-legacy brief"></div>',
});
TERM.add('systems', {
  title: 'SYSTEMS', short: 'SYSTEM', order: 50,
  glyph: '<path fill-rule="evenodd" d="M10 2h4l.6 2.6 2.2 1 2.3-1.4 2.8 2.8-1.4 2.3 1 2.2L22 10v4l-2.6.6-1 2.2 1.4 2.3-2.8 2.8-2.3-1.4-2.2 1L14 22h-4l-.6-2.6-2.2-1-2.3 1.4-2.8-2.8 1.4-2.3-1-2.2L2 14v-4l2.6-.6 1-2.2-1.4-2.3 2.8-2.8 2.3 1.4 2.2-1zm2 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/>',
  tabs: [['settings', 'SETTINGS'], ['controls', 'CONTROLS']],
  alias: { settings: 'settings', controls: 'controls' },
  legacyNeeds: ['settings', 'controls'],
  legacy: tab => [tab],
  render: () => '<div class="t-view t-legacy brief"></div>',
});
