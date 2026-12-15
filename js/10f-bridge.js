/* War Table (sector war map) and Systems (settings, controls, service record, save data):
   the terminals with no counterpart in the reference, drawn with the shared components (10d-term.js). */
/* ---------- WAR TABLE ---------- */
function warLegendHtml() {
  const k = (cls, t, tip) => '<span class="wm-key ' + cls + '" data-tip="' + tip + '"><i></i>' + t + '</span>';
  return '<div class="wm-legend">' + k('k-lib', 'Liberated', 'Opens nearby routes') + k('k-con', 'Contested', 'Win here to raise liberation') + k('k-atk', 'Under attack', 'Win before the deadline to keep control') + k('k-lock', 'Locked', 'Liberate a neighbour first') + k('k-sup', 'Supply lane', 'Links liberated planets') + '</div>';
}
function warTableHtml() {
  const w = warState(), P = warPlanets(w.s), libN = P.filter(pl => w.p[pl.i] >= 100).length, atk = w.a.length;
  const goal = libN * 2 < P.length ? 'Hold ' + Math.ceil(P.length / 2) + ' for a foothold' : 'Hold every world for sector ' + (w.s + 1);
  return '<div class="t-view wt-view"><div class="t-cols" style="--l:minmax(0,1fr)">' +
    '<div class="t-col wt-map">' + TERM.div('Sector ' + w.s + ' · galactic war map', libN + ' / ' + P.length + ' liberated') +
      '<div class="wm-wrap t-brk dim"><canvas id="warMap" tabindex="0" aria-label="Sector war map. Arrow keys browse planets, Enter picks one."></canvas><i class="t-scan"></i></div>' +
      warLegendHtml() + '</div>' +
    '<div class="t-col wt-side"><div class="t-scroll">' +
      TERM.titleBlock('Sector ' + w.s + ' campaign', 'Liberation ' + (SAVE.lib || 0) + '%', goal + '.') +
      '<div class="wt-lib">' + TERM.ticks((SAVE.lib || 0) / 100, 20) + '</div>' +
      TERM.div('Selected planet') + '<div class="wm-info" id="wmInfo"></div>' +
      (atk ? TERM.div('Defence alerts', atk) : '') + (typeof warAlertHtml === 'function' ? warAlertHtml() : '') +
      (typeof frontLastHtml === 'function' ? frontLastHtml() : '') +
      TERM.div('Operations') + '<div class="t-panel flat wt-ops"><p>Multi-mission operations, elite contracts, community fronts and squad play.</p>' + TERM.btn('Open operations', { kind: 'slate', wide: true, key: 'O', attrs: ' data-act="ops"' }) + '</div>' +
    '</div></div>' +
  '</div></div>';
}
TERM.add('war', {
  title: 'WAR TABLE', short: 'WAR', order: 40,
  glyph: '<path fill-rule="evenodd" d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zm0 3a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z"/><circle cx="12" cy="12" r="3"/>',
  tabs: [['map', 'GALAXY MAP']],
  alias: { war: 'map' },
  sub: () => G.daily ? 'DAILY OP' : 'MISSION ' + SAVE.level,
  render: () => warTableHtml(),
  bind() {
    if (typeof bindWar === 'function') bindWar();
    const cv = $('warMap'); if (cv && !G.daily) requestAnimationFrame(() => { if (document.activeElement === document.body) cv.focus({ preventScroll: true }); });
  },
  onKey(e) { // the focused map canvas browses planets with the arrows and picks with Enter itself (cv.onkeydown in 10b)
    return document.activeElement && document.activeElement.id === 'warMap' && /^(Arrow|Enter$|Space$)/.test(e.code);
  },
  select: () => 'Pick planet',
  badge: () => { const w = warState(); return w && w.a.length ? '!' + w.a.length : ''; },
});

/* ---------- SYSTEMS ---------- */
const MENU_KEYS = [['Q', 'E', 'Previous / next tab'], ['1', '9', 'Jump to a tab'], ['Z', 'C', 'Previous / next category'], ['T', null, 'Next terminal (Shift+T back)'], ['Tab', null, 'Compare info on or off'], ['Esc', null, 'Back to the loadout terminal'], ['▲', '▼', 'Move (or W A S D)'], ['Enter', null, 'Select, equip or buy (or Space)'], ['H', null, 'How to play'], ['O', null, 'Operations']];
function systemsHtml(tab, rookie) {
  if (G.wantTut == null) G.wantTut = !SAVE.tutDone;
  if (tab === 'controls') {
    return '<div class="t-view sys-view"><div class="t-cols" style="--l:minmax(0,1fr)">' +
      '<div class="t-col"><div class="t-scroll">' + TERM.div('Field controls') + controlsHtml() + '</div></div>' +
      '<div class="t-col sys-side">' + TERM.titleBlock('Input', 'Controls & HUD', 'Rebind keys and buttons, set hold or toggle, and choose what the HUD shows.') +
        TERM.btn('Rebind controls', { kind: 'amber', wide: true, id: 'controlsBtn' }) +
        TERM.div('Terminal keys') + '<div class="t-panel flat sys-keys">' + MENU_KEYS.map(([a, b, t]) => '<div>' + '<span>' + TERM.kc(a) + (b ? TERM.kc(b) : '') + '</span><em>' + t + '</em></div>').join('') + '</div>' +
      '</div></div></div>';
  }
  const r = rankOf(SAVE.xp), max = r.rank >= VET_MAX;
  return '<div class="t-view sys-view"><div class="t-cols" style="--l:50%">' +
    '<div class="t-col"><div class="t-scroll">' +
      TERM.div('Display') + '<div class="t-panel flat sys-row"><div><b>Graphics</b><small>Quality preset, effects, resolution and frame rate</small></div>' + TERM.btn('Graphics', { kind: 'slate', id: 'graphicsBtn' }) + '</div>' +
      TERM.div('Accessibility') + '<div class="t-panel flat sys-acc" data-tip="Reduced motion starts with half shake and flashes, no hitstop">' + accessHtml() + '</div>' +
      TERM.div('Sound') + '<div class="t-panel flat">' + volHtml() + '</div>' +
      TERM.div('Training') + '<label class="t-panel flat sys-row chk set-tut"><div><b>Tutorial on next drop</b><small>Practice moves and stratagems before the mission</small></div><input type="checkbox" id="tutChk"' + (G.wantTut ? ' checked' : '') + '></label>' +
    '</div></div>' +
    '<div class="t-col"><div class="t-scroll">' +
      TERM.div('Service record', (SAVE.wins || 0) + ' wins · ' + (SAVE.kills || 0) + ' kills') +
      '<div class="t-panel sys-rank">' + TERM.titleBlock(SAVE.prestige ? 'Prestige ' + SAVE.prestige : 'Veteran', 'Rank ' + r.rank, max ? 'Maximum rank. Prestige to start over with +5% samples.' : r.into + ' / ' + r.need + ' XP to rank ' + (r.rank + 1)) +
        '<div class="sys-xp">' + TERM.ticks(max ? 1 : r.into / r.need, 20) + '</div>' +
        TERM.traits(VET_PERKS.map(p => [p.text + ' <em>R' + p.r + '</em>', r.rank >= p.r ? '' : 'dim']).concat(SAVE.prestige ? [['+' + SAVE.prestige * 5 + '% samples from prestige', '']] : [])) +
        '<button class="t-btn wide' + (max ? ' amber' : ' slate') + ' restart" id="vetPrestige"' + (max ? '' : ' disabled') + ' data-nav><b>' + (max ? 'Prestige · rank 1, +5% samples' : 'Prestige · reach rank ' + VET_MAX) + '</b></button></div>' +
      TERM.div('Save data') + '<div class="t-panel flat sys-save">' +
        '<div class="t-cta">' + TERM.btn('Export save', { kind: 'slate', id: 'svExport', attrs: ' data-tip="Back up your browser save"' }) + TERM.btn('Import save', { kind: 'slate', id: 'svImport', attrs: ' data-tip="Replace your progress with a saved file"' }) + '</div><input type="file" id="svFile" accept=".json,application/json" hidden>' +
        '<div class="t-cta">' + (rookie ? '' : '<button class="t-btn red restart" id="restartBtn" data-nav><b>Restart campaign</b></button>') + '<button class="t-btn red restart" id="svReset" data-nav><b>Reset all progress</b></button></div>' +
        '<p class="note" id="svMsg"></p></div>' +
    '</div></div>' +
  '</div></div>';
}
TERM.add('systems', {
  title: 'SYSTEMS', short: 'SYSTEM', order: 50,
  glyph: '<path fill-rule="evenodd" d="M10 2h4l.6 2.6 2.2 1 2.3-1.4 2.8 2.8-1.4 2.3 1 2.2L22 10v4l-2.6.6-1 2.2 1.4 2.3-2.8 2.8-2.3-1.4-2.2 1L14 22h-4l-.6-2.6-2.2-1-2.3 1.4-2.8-2.8 1.4-2.3-1-2.2L2 14v-4l2.6-.6 1-2.2-1.4-2.3 2.8-2.8 2.3 1.4 2.2-1zm2 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/>',
  tabs: [['settings', 'SETTINGS'], ['controls', 'CONTROLS']],
  alias: { settings: 'settings', controls: 'controls' },
  render: tab => systemsHtml(tab, isRookie()),
  bind(body, tab) {
    bindSettings(); // accessibility, volume, prestige, export / import / reset (each guarded by its element)
    bindRestart();
    if ($('tutChk')) $('tutChk').onchange = e => { G.wantTut = e.target.checked; };
    for (const b of body.querySelectorAll('.seg button, .vol input')) b.setAttribute('data-nav', '');
  },
});
