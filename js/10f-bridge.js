/* War Table (sector war map) and Systems (settings, controls, service record, save data):
   the terminals with no counterpart in the reference, drawn with the shared components (10d-term.js). */
const wtPad2 = n => String(n).padStart(2, '0');
const WT = { hi: 0, out: false }; // the war map's highlighted planet (mirrors bindWar's) and a pending exit to the side column
/* ---------- WAR TABLE ---------- */
function warLegendHtml() {
  const k = (cls, t, tip) => '<span class="wm-key ' + cls + '" data-tip="' + tip + '"><i></i>' + t + '</span>';
  return '<div class="wm-legend">' + k('k-lib', 'Liberated', 'Won: the next planet on its front is open') + k('k-con', 'Open', 'One win liberates it') + k('k-lock', 'Locked', 'Liberate the planet before it first') + k('k-atk', 'Boss world', 'Kill the colossus to free the front') +
    '<span class="wt-keys">' + TERM.kc('ArrowLeft') + TERM.kc('ArrowRight') + '<em>Front</em>' + TERM.kc('ArrowUp') + TERM.kc('ArrowDown') + '<em>Switch</em>' + TERM.kc('Enter') + '<em>Pick</em></span></div>';
}
/* the selected-planet card; bindWar (10b) fills #wmInfo through warInfoHtml on hover and while browsing */
function wtPlanetHtml(w, P, i) {
  const pl = P[i], inf = warInfo(pl.level), st = warStateOf(w, P, i), f = warFaction(pl.level);
  const sel = pl.level === SAVE.level, hz = inf.hazard && HAZARDS[inf.hazard], medal = SAVE.medals && SAVE.medals[pl.level], F = WAR_PATHS[pl.path];
  const word = st === 'contested' ? (pl.boss ? 'Boss world' : 'Open') : WAR_WORD[st];
  return '<div class="wt-card t-brk' + (sel ? ' sel' : ' dim') + (pl.boss ? ' boss' : '') + '" style="--wc:' + (pl.boss && st !== 'liberated' ? '#ff4a3a' : WAR_COL[st]) + '" data-st="' + st + '">' +
    '<div class="wt-ph"><b>' + TERM.esc(inf.name) + '</b><span class="t-badge wt-st">' + word + '</span></div>' +
    '<small class="wt-sub">' + inf.biome + ' · ' + F.front + ' ' + (pl.k + 1) + '/' + CAMP_N + '</small>' +
    '<div class="wt-kvs">' + TERM.kv('Mission', wtPad2(pl.level)) + TERM.kv('Enemy', warFactionName(f), f !== 'bugs' ? 'warn' : '') +
      (pl.boss ? TERM.kv('Boss', inf.boss || 'Colossus', 'warn') : '') +
      TERM.kv('Hazard', hz ? '<i style="color:' + hz.col + '">▲</i> ' + hz.name : 'None', hz ? '' : 'dim') + TERM.kv('Best medal', medal || 'None', medal ? 'medal ' + medal : 'dim') + '</div>' +
    '<p class="wt-gain">' + warStepText(w, P, i) + '</p>' +
    (sel ? '<div class="wt-target">' + TERM.CHECK + 'Deploy target</div>' : st === 'locked' ? '<div class="wt-target off">' + TERM.LOCK + 'Locked</div>'
      : '<button class="wm-go t-btn amber wide" data-lvl="' + pl.level + '" data-nav><b>Set as deploy target</b></button>') + '</div>';
}
warInfoHtml = wtPlanetHtml; // eslint-disable-line no-global-assign -- 10b's bindWar draws the card through this name
/* one row per front: its planets as pips and how far the liberation has come */
function wtFrontsHtml(w, P) {
  return WAR_PATHS.map((F, path) => {
    const row = P.filter(pl => pl.path === path), n = row.filter(pl => w.p[pl.i] >= 100).length, done = n === CAMP_N, open = warStateOf(w, P, row[0].i) !== 'locked';
    const pips = row.map(pl => { const st = warStateOf(w, P, pl.i); return '<i class="wt-pip ' + st + (pl.boss ? ' boss' : '') + (pl.level === SAVE.level ? ' here' : '') + '" title="' + TERM.esc(warInfo(pl.level).name) + '"></i>'; }).join('');
    const boss = warInfo(row[CAMP_N - 1].level).boss || 'colossus';
    return '<div class="t-panel flat wt-front" style="--fc:' + F.col + '"><div class="wt-fh"><b>' + F.front + '</b><span>' + (done ? 'Liberated' : open ? n + '/' + CAMP_N : 'Locked') + '</span></div>' +
      '<div class="wt-pips">' + pips + '</div><small>' + (done ? 'The ' + boss + ' is dead.' : open ? 'Final boss: the ' + boss + '.' : 'Opens when ' + TERM.esc(warInfo(P[0].level).name) + ' is liberated.') + '</small></div>';
  }).join('');
}
function warTableHtml() {
  const w = warState(), P = warPlanets(w.s), libN = P.filter(pl => w.p[pl.i] >= 100).length, lib = SAVE.lib || 0;
  const bossN = P.filter(pl => pl.boss && w.p[pl.i] >= 100).length;
  const goal = bossN ? 'One boss down. Finish the other front to free the sector.' : 'Fight along both fronts and kill each faction’s boss.';
  const last = typeof frontLastHtml === 'function' ? frontLastHtml() : '';
  return '<div class="t-view wt-view"><div class="t-cols t-keep">' +
    '<div class="t-col wt-map">' + TERM.div('Sector ' + w.s + ' · campaign war map', wtPad2(libN) + ' / ' + wtPad2(P.length) + ' liberated') +
      '<div class="wm-wrap t-brk dim"><canvas id="warMap" tabindex="0" data-nav aria-label="Campaign war map. Left and right move along a front, up and down switch fronts, Enter picks a planet."></canvas><i class="t-scan"></i>' +
        '<span class="wt-hud tl">SEC ' + wtPad2(w.s) + ' · 2 FRONTS · ' + P.length + ' WORLDS</span><span class="wt-hud tr">BOSSES ' + bossN + '/2</span></div>' +
      warLegendHtml() + '</div>' +
    '<div class="t-col wt-side"><div class="t-scroll">' +
      '<div class="wt-camp">' + TERM.titleBlock('Sector ' + w.s + ' campaign', 'Liberation <b>' + lib + '%</b>', goal) +
        '<div class="wt-libbar">' + TERM.ticks(lib / 100, 20) + '<b>' + wtPad2(libN) + '/' + wtPad2(P.length) + '</b></div></div>' +
      TERM.div('Fronts') + '<div class="wt-fronts">' + wtFrontsHtml(w, P) + '</div>' +
      TERM.div('Selected planet', 'Deploy M' + wtPad2(SAVE.level)) + '<div class="wm-info" id="wmInfo"></div>' +
      (last ? TERM.div('Last report') + last : '') +
    '</div></div>' +
  '</div></div>';
}
TERM.add('war', {
  title: 'WAR TABLE', short: 'WAR', order: 40,
  glyph: '<path fill-rule="evenodd" d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zm0 3a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z"/><circle cx="12" cy="12" r="3"/>',
  tabs: [['map', 'GALAXY MAP']],
  alias: { war: 'map' },
  sub: () => 'MISSION ' + SAVE.level,
  render: () => warTableHtml(),
  bind() {
    if (typeof bindWar === 'function') bindWar();
    const cv = $('warMap'); if (!cv) return;
    const tip = cv.onfocus; cv.onfocus = () => { if (tip && cv.matches(':focus-visible')) tip(); }; // the planet tip shows for keyboard focus only
    // the arrows browse planets in map order (10b). Past the last planet, Right and Down leave the map for the side
    // column instead of doing nothing, so a keyboard or gamepad can reach the alerts, the deploy button and operations.
    // the arrows browse planets (10b warNav). Past the end of a front (Right) or below the Tithe front (Down) they leave the
    // map for the side column instead of doing nothing, so a keyboard or gamepad can reach the deploy button.
    const w = warState(), P = warPlanets(w.s), browse = cv.onkeydown;
    WT.hi = Math.max(0, warIndexOf(SAVE.level));
    cv.onkeydown = e => {
      if (/^Arrow/.test(e.code) && warNav(P, WT.hi, e.code) == null && /^Arrow(Right|Down)$/.test(e.code)) { WT.out = true; return; } // the frame moves focus (onKey below lets it through)
      WT.out = false; browse(e);
      if (/^Arrow/.test(e.code)) { const n = warNav(P, WT.hi, e.code); if (n != null) WT.hi = n; }
    };
    const a = document.activeElement; // the map takes focus when nothing else holds it (opening the terminal, after a pick)
    if (!a || a === document.body || !a.isConnected) cv.focus({ preventScroll: true });
  },
  onKey(e) { // the focused map canvas browses planets with the arrows and picks with Enter itself (cv.onkeydown above and in 10b)
    if (!(document.activeElement && document.activeElement.id === 'warMap' && /^(Arrow|Enter$|Space$)/.test(e.code))) return false;
    if (WT.out && /^Arrow(Right|Down)$/.test(e.code)) { WT.out = false; TERM.navMove(1, 0); } // past the last planet: over to the side column
    return true;
  },
  select: () => 'Pick planet',
  badge: () => { const w = warState(); return w ? w.p.filter(v => v >= 100).length + '/' + w.p.length : ''; },
});

/* ---------- SYSTEMS ---------- */
const MENU_KEYS = [['Previous / next tab', 'Q', 'E'], ['Jump to a tab', '1', '-', '9'], ['Previous / next category', 'Z', 'C'], ['Next terminal (Shift for back)', 'T'], ['Compare info', 'Tab'], ['Back', 'Esc'], ['Move', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], ['Select, equip or buy', 'Enter'], ['How to play', 'H'], ['Operations', 'O']];
const sysRow = (label, desc, ctrl, cls, tag) => '<' + (tag || 'div') + ' class="sys-row' + (cls ? ' ' + cls : '') + '"><span class="sys-l"><b>' + label + '</b>' + (desc ? '<small>' + desc + '</small>' : '') + '</span>' + ctrl + '</' + (tag || 'div') + '>';
function sysKeysHtml() {
  return '<div class="t-panel flat sys-keys">' + MENU_KEYS.map(([t, ...k]) => '<div><em>' + t + '</em><span>' + k.map(x => x === '-' ? '<i class="sys-to">–</i>' : TERM.kc(x)).join('') + '</span></div>').join('') + '</div>';
}
function systemsHtml(tab, rookie) {
  if (G.wantTut == null) G.wantTut = !SAVE.tutDone;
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
      TERM.div('Display') + '<div class="sys-list">' + sysRow('Graphics', 'Quality preset, effects, resolution and frame rate', TERM.btn('Configure', { kind: 'slate', id: 'graphicsBtn' })) + '</div>' +
      TERM.div('Accessibility', 'Reduced motion starts at half') + '<div class="sys-list sys-acc">' + accessHtml() + '</div>' +
      TERM.div('Sound') + '<div class="sys-list">' + volHtml() + '</div>' +
      TERM.div('Training') + '<div class="sys-list">' + sysRow('Tutorial on next drop', 'Practice moves and stratagems before the mission', '<input type="checkbox" id="tutChk" data-nav' + (G.wantTut ? ' checked' : '') + '>', 'chk set-tut', 'label') + '</div>' +
    '</div></div>' +
    '<div class="t-col"><div class="t-scroll">' +
      TERM.div('Service record', wtPad2(SAVE.wins || 0) + ' wins') +
      '<div class="t-panel sys-rank">' + TERM.titleBlock(SAVE.prestige ? 'Prestige ' + SAVE.prestige : 'Veteran', 'Rank <b>' + r.rank + '</b>', max ? 'Maximum rank. Prestige to start over with +5% samples.' : (r.need - r.into) + ' XP to rank ' + (r.rank + 1)) +
        '<div class="sys-xp">' + TERM.ticks(max ? 1 : r.into / r.need, 20) + '<b>' + (max ? 'MAX' : r.into + ' / ' + r.need + ' XP') + '</b></div>' +
        '<div class="sys-stats">' + TERM.kv('Missions won', SAVE.wins || 0) + TERM.kv('Kills', SAVE.kills || 0) + TERM.kv('Deaths', SAVE.deaths || 0) + TERM.kv('Medals', medals) + '</div>' +
        TERM.div('Rank perks') +
        TERM.traits(VET_PERKS.map(p => [p.text + ' <em>R' + wtPad2(p.r) + '</em>', r.rank >= p.r ? '' : 'dim']).concat(SAVE.prestige ? [['+' + SAVE.prestige * 5 + '% samples from prestige <em>P' + wtPad2(SAVE.prestige) + '</em>', '']] : [])) +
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
TERM.add('systems', {
  title: 'SYSTEMS', short: 'SYSTEM', order: 50,
  glyph: '<path fill-rule="evenodd" d="M10 2h4l.6 2.6 2.2 1 2.3-1.4 2.8 2.8-1.4 2.3 1 2.2L22 10v4l-2.6.6-1 2.2 1.4 2.3-2.8 2.8-2.3-1.4-2.2 1L14 22h-4l-.6-2.6-2.2-1-2.3 1.4-2.8-2.8 1.4-2.3-1-2.2L2 14v-4l2.6-.6 1-2.2-1.4-2.3 2.8-2.8 2.3 1.4 2.2-1zm2 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/>',
  tabs: [['settings', 'SETTINGS'], ['controls', 'CONTROLS']],
  alias: { settings: 'settings', controls: 'controls' },
  render: tab => systemsHtml(tab, isRookie()),
  bind(body, tab) {
    bindSettings(); // accessibility, volume, prestige, export / import / reset (each guarded by its element)
    bindRestart();
    if ($('tutChk')) $('tutChk').onchange = e => { G.wantTut = e.target.checked; AU.init(); AU.play('beep', 3); };
    for (const b of body.querySelectorAll('.seg button, .vol input')) b.setAttribute('data-nav', '');
    for (const v of body.querySelectorAll('.vol input')) { sysVolFill(v); v.addEventListener('input', () => sysVolFill(v)); }
  },
});
