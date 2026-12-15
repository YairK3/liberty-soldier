/* Weaponry terminal (PRIMARY, SECONDARY, THROWABLE). Placeholder from the terminal foundation:
   it shows the old Loadout section inside the new frame until the Weaponry screen replaces this file. */
TERM.add('weaponry', {
  title: 'WEAPONRY', short: 'ARMORY', order: 20,
  glyph: '<path d="M1.5 9h12.2l1-2h4.6v2H22v3.4h-6.3l-1.3 2.2h-2.2l-1.5 3.9H7.6l1.3-3.9H1.5z"/>',
  tabs: [['primary', 'PRIMARY'], ['secondary', 'SECONDARY'], ['throwable', 'THROWABLE']],
  legacyNeeds: ['loadout'],
  legacy: () => ['loadout'],
  render: () => '<div class="t-view t-legacy brief"></div>',
});
