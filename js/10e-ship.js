/* Ship Management terminal (DESTROYER, STRATAGEMS, SHIP MODULE). Placeholder from the terminal foundation:
   it shows the old Ship section inside the new frame until the Ship Management screen replaces this file. */
TERM.add('ship', {
  title: 'SHIP MANAGEMENT', short: 'SHIP', order: 30,
  glyph: '<path d="M1 14.5l4.2-3.6h5.4l2.3-3.4h4.4l1.2 3.4H23l-2.6 5.6H3.2z"/><path d="M6 18.8h13v1.7H6z"/>',
  tabs: [['destroyer', 'DESTROYER'], ['stratagems', 'STRATAGEMS'], ['module', 'SHIP MODULE']],
  alias: { ship: null },
  legacyNeeds: ['ship'],
  legacy: () => ['ship'],
  render: () => '<div class="t-view t-legacy brief"></div>',
  badge: () => { const t = SHIP_MODULES.reduce((n, m) => n + moduleLvl(m.id), 0); return t ? t + '/' + SHIP_MODULES.length * 3 : ''; },
});
