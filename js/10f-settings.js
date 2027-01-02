/* SETTINGS: one screen for every option, also opened from the pause screen. */
const wtPad = n => String(n).padStart(2, '0');
/* ---------- SYSTEMS ---------- */
const MENU_KEYS = [['Previous / next tab', 'Q', 'E'], ['Jump to a tab', '1', '-', '9'], ['Previous / next category', 'Z', 'C'], ['Next terminal (Shift for back)', 'T'], ['Compare info', 'Tab'], ['Back', 'Esc'], ['Move', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], ['Select, equip or buy', 'Enter'], ['How to play', 'H'], ['Operations', 'O']];
const sysRow = (label, desc, ctrl, cls, tag) => '<' + (tag || 'div') + ' class="sys-row' + (cls ? ' ' + cls : '') + '"><span class="sys-l"><b>' + label + '</b>' + (desc ? '<small>' + desc + '</small>' : '') + '</span>' + ctrl + '</' + (tag || 'div') + '>';
function sysKeysHtml() {
  return '<div class="t-panel flat sys-keys">' + MENU_KEYS.map(([t, ...k]) => '<div><em>' + t + '</em><span>' + k.map(x => x === '-' ? '<i class="sys-to">–</i>' : TERM.kc(x)).join('') + '</span></div>').join('') + '</div>';
}
function systemsHtml(tab, rookie) {
  if (G.wantTut == null) G.wantTut = tutDue();
  if (tab === 'controls') {
    return '<div class="t-view sys-view sys-ctl"><div class="t-cols t-keep">' +
      '<div class="t-col"><div class="t-scroll">' + TERM.div('Field controls', typeof BIND !== 'undefined' && BIND.pad ? 'Gamepad' : 'Keyboard and mouse') + controlsHtml() + '</div></div>' +
      '<div class="t-col sys-side"><div class="t-scroll">' + TERM.titleBlock('Input', 'Controls & HUD', 'Rebind keys and buttons, set hold or toggle, and choose what the HUD shows.') +
        TERM.btn('Rebind controls', { kind: 'amber', wide: true, id: 'controlsBtn' }) +
        TERM.div('Terminal keys', 'Gamepad: bumpers, triggers, X, Y') + sysKeysHtml() +
      '</div></div></div></div>';
  }
  const r = rankOf(SAVE.xp), max = r.rank >= VET_MAX, medals = Object.keys(SAVE.medals || {}).length;
  const danger = (id, label, desc, btn) => sysRow(label, desc, '<button class="t-btn red restart" id="' + id + '" data-nav><b>' + btn + '</b></button>', 'danger');
  return '<div class="t-view sys-view sys-set"><div class="t-cols t-keep">' +
    '<div class="t-col"><div class="t-scroll">' +
      TERM.div('Gameplay', 'Applies from the next drop') + '<div class="sys-list">' + sysRow('Difficulty', DIFFS[clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1)].desc, diffSegHtml(), 'sys-diff') +
        sysRow('Tutorial on next drop', 'Practice moves and stratagems before the mission', '<input type="checkbox" id="tutChk" data-nav' + (G.wantTut ? ' checked' : '') + '>', 'chk set-tut', 'label') + hintRowsHtml() + '</div>' +
      TERM.div('Display', 'Kept on this device') + '<div class="sys-list">' + sysRow('Graphics', 'Quality, effects, resolution and frame rate', TERM.btn('Configure', { kind: 'slate', id: 'graphicsBtn' })) +
        sysRow('HUD size', '<span data-hudtext>' + hudSizeText() + '</span>', hudSegHtml()) + (fullCan() ? sysRow('Fullscreen', 'Hold Esc or press F11 to leave', fullSegHtml()) : '') + '</div>' +
      TERM.div('Sound') + '<div class="sys-list">' + volHtml() + '</div>' +
      TERM.div('Accessibility') + '<div class="sys-list sys-acc">' + accessHtml() + '</div>' +
    '</div></div>' +
    '<div class="t-col"><div class="t-scroll">' +
      TERM.div('Service record', wtPad(SAVE.wins || 0) + ' wins') +
      '<div class="t-panel sys-rank">' + awRankHtml(r, max) + // insignia, title, XP, next perk (10g)
        '<div class="sys-stats">' + TERM.kv('Missions won', SAVE.wins || 0) + TERM.kv('Kills', SAVE.kills || 0) + TERM.kv('Deaths', SAVE.deaths || 0) + TERM.kv('Medals', medals) + '</div>' +
        '<button class="t-btn wide' + (max ? ' amber' : ' slate') + ' restart" id="vetPrestige"' + (max ? '' : ' disabled') + ' data-nav><b>' + (max ? 'Prestige · rank 1, +5% samples' : 'Prestige · reach rank ' + VET_MAX) + '</b></button></div>' +
      TERM.div('Save data') + '<div class="sys-list sys-save">' +
        sysRow('Back up', 'Download this browser save as a file', TERM.btn('Export', { kind: 'slate', id: 'svExport', attrs: ' data-tip="Back up your browser save"' })) +
        sysRow('Restore', 'Replace your progress with a saved file', TERM.btn('Import', { kind: 'slate', id: 'svImport', attrs: ' data-tip="Replace your progress with a saved file"' }) + '<input type="file" id="svFile" accept=".json,application/json" hidden>') +
        (rookie ? '' : danger('restartBtn', 'Restart campaign', 'Back to mission 1 with no samples or unlocks', 'Restart campaign')) +
        danger('svReset', 'Reset everything', 'Progress and settings, as on first launch', 'Reset all progress') +
        '<p class="note" id="svMsg" role="status"></p></div>' +
    '</div></div>' +
  '</div></div>';
}
/* sliders show their value as a filled tick track (--v) */
function sysVolFill(el) { el.style.setProperty('--v', el.value + '%'); }
TERM.add('settings', {
  title: 'SETTINGS', order: 50,
  tabs: [['settings', 'SETTINGS'], ['controls', 'CONTROLS'], ['awards', 'COMMENDATIONS']],
  alias: { systems: 'settings', settings: 'settings', controls: 'controls', awards: 'awards' },
  render: (tab, cat) => (tab === 'awards' ? awardsHtml(cat) : systemsHtml(tab, isRookie())),
  bind(body, tab) {
    if (tab === 'awards') { awardsBind(body); return; }
    if ($('awOpen')) $('awOpen').onclick = () => TERM.go('systems', 'awards');
    bindSettings(); // accessibility, volume, prestige, export / import / reset (each guarded by its element)
    bindRestart();
    bindDiffSeg(body);
    if ($('tutChk')) $('tutChk').onchange = e => { G.wantTut = e.target.checked; AU.init(); AU.play('beep', 3); };
    hintBind();
    for (const b of body.querySelectorAll('.seg button, .vol input')) b.setAttribute('data-nav', '');
    for (const v of body.querySelectorAll('.vol input')) { sysVolFill(v); v.addEventListener('input', () => sysVolFill(v)); }
  },
});

