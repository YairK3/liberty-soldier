/* War Table (sector war map) and Systems (settings, controls, service record, save data):
   the terminals with no counterpart in the reference, drawn with the shared components (10d-term.js). */
const wtPad2 = n => String(n).padStart(2, '0');
const WT = { hi: 0, out: false }; // the war map's highlighted planet (mirrors bindWar's) and a pending exit to the side column
/* ---------- WAR TABLE ---------- */
function warLegendHtml() {
  const k = (cls, t, tip) => '<span class="wm-key ' + cls + '" data-tip="' + tip + '"><i></i>' + t + '</span>';
  return '<div class="wm-legend">' + k('k-lib', 'Liberated', 'Opens nearby routes') + k('k-con', 'Contested', 'Win here to raise liberation') + k('k-atk', 'Under attack', 'Win before the deadline to keep control') + k('k-lock', 'Locked', 'Liberate a neighbour first') + k('k-sup', 'Supply lane', 'Links liberated planets') +
    '<span class="wt-keys">' + TERM.kc('ArrowLeft') + TERM.kc('ArrowRight') + '<em>Browse</em>' + TERM.kc('Enter') + '<em>Pick</em></span></div>';
}
/* the selected-planet card; bindWar (10b) fills #wmInfo through warInfoHtml on hover and while browsing */
function wtPlanetHtml(w, P, i) {
  const pl = P[i], inf = warInfo(pl.level), st = warStateOf(w, P, i), a = warAtk(w, i), f = warFaction(pl.level), pct = w.p[i] | 0;
  const sel = pl.level === SAVE.level && !G.daily, hz = inf.hazard && HAZARDS[inf.hazard], medal = SAVE.medals && SAVE.medals[pl.level];
  const gain = st === 'locked' ? 'Reach it through a liberated neighbour.' : typeof frontGain === 'function' ? frontGain(w, i) : '';
  const links = pl.adj.map(j => '<span class="' + (warOpen(w, P, j) ? 'ok' : 'lk') + '">' + TERM.esc(warInfo(P[j].level).name) + '</span>').join('');
  const op = typeof opWarHtml === 'function' ? opWarHtml(pl.level).replace('class="wm-go wm-op"', 'class="wm-go wm-op t-btn slate wide" data-nav') : '';
  return '<div class="wt-card t-brk' + (sel ? ' sel' : ' dim') + '" style="--wc:' + WAR_COL[st] + '" data-st="' + st + '">' +
    '<div class="wt-ph"><b>' + TERM.esc(inf.name) + '</b><span class="t-badge wt-st">' + WAR_WORD[st] + '</span></div>' +
    '<small class="wt-sub">' + inf.biome + (i === 0 ? ' · Landing zone' : '') + '</small>' +
    (st === 'locked' ? '' : '<div class="wt-lib"><span>Liberation</span>' + TERM.ticks(pct / 100, 20) + '<b>' + pct + '%</b></div>') +
    '<div class="wt-kvs">' + TERM.kv('Mission', wtPad2(pl.level)) + TERM.kv('Enemy', warFactionName(f), f !== 'bugs' ? 'warn' : '') +
      TERM.kv('Hazard', hz ? '<i style="color:' + hz.col + '">▲</i> ' + hz.name : 'None', hz ? '' : 'dim') + TERM.kv('Best medal', medal || 'None', medal ? 'medal ' + medal : 'dim') + '</div>' +
    (a ? '<div class="wt-due"><i class="wt-dot"></i>Defend within <b>' + a.left + '</b> mission' + (a.left > 1 ? 's' : '') + '</div>' : '') +
    (gain ? '<p class="wt-gain">' + gain + '</p>' : '') +
    (links ? '<div class="wt-links"><span>Linked</span>' + links + '</div>' : '') +
    (sel ? '<div class="wt-target">' + TERM.CHECK + 'Deploy target</div>' : st === 'locked' ? '<div class="wt-target off">' + TERM.LOCK + 'Locked</div>'
      : '<button class="wm-go t-btn amber wide" data-lvl="' + pl.level + '" data-nav><b>Set as deploy target</b></button>') + op + '</div>';
}
warInfoHtml = wtPlanetHtml; // eslint-disable-line no-global-assign -- 10b's bindWar draws the card through this name
function wtAlertsHtml(w, P) {
  return w.a.map(e => { const pl = P[e.i], here = pl.level === SAVE.level && !G.daily;
    return '<button class="wm-alert wt-alert' + (here ? ' here' : '') + '" data-lvl="' + pl.level + '" data-nav data-tip="Win here before the deadline or it falls to 50%. Every completed campaign mission or penalised quit uses a turn.">' +
      '<i class="wt-dot"></i><span><b>' + TERM.esc(warInfo(pl.level).name) + '</b><small>Under attack · 50% if lost</small></span><em><b>' + e.left + '</b>' + (e.left > 1 ? 'missions' : 'mission') + '</em><u>' + (here ? 'Selected' : 'Defend') + '</u></button>'; }).join('');
}
function warTableHtml() {
  const w = warState(), P = warPlanets(w.s), libN = P.filter(pl => w.p[pl.i] >= 100).length, atk = w.a.length, lib = SAVE.lib || 0;
  const goal = libN * 2 < P.length ? 'Hold ' + Math.ceil(P.length / 2) + ' worlds for a foothold' : 'Hold every world to open sector ' + (w.s + 1);
  const orders = !G.daily && typeof frontOrdersHtml === 'function' ? frontOrdersHtml(w, warIndexOf(SAVE.level)) : '';
  const last = typeof frontLastHtml === 'function' ? frontLastHtml() : '';
  return '<div class="t-view wt-view"><div class="t-cols t-keep">' +
    '<div class="t-col wt-map">' + TERM.div('Sector ' + w.s + ' · galactic war map', wtPad2(libN) + ' / ' + wtPad2(P.length) + ' liberated') +
      '<div class="wm-wrap t-brk dim"><canvas id="warMap" tabindex="0" data-nav aria-label="Sector war map. Arrow keys browse planets, Enter picks one."></canvas><i class="t-scan"></i>' +
        '<span class="wt-hud tl">SEC ' + wtPad2(w.s) + ' · ' + P.length + ' WORLDS</span><span class="wt-hud tr">' + (atk ? '<i class="wt-dot"></i>' + atk + ' UNDER ATTACK' : 'FRONT STABLE') + '</span></div>' +
      warLegendHtml() + '</div>' +
    '<div class="t-col wt-side"><div class="t-scroll">' +
      '<div class="wt-camp">' + TERM.titleBlock('Sector ' + w.s + ' campaign', 'Liberation <b>' + lib + '%</b>', goal + '.') +
        '<div class="wt-libbar">' + TERM.ticks(lib / 100, 20) + '<b>' + wtPad2(libN) + '/' + wtPad2(P.length) + '</b></div></div>' +
      TERM.div('Selected planet', G.daily ? 'Daily op' : 'Deploy M' + wtPad2(SAVE.level)) + '<div class="wm-info" id="wmInfo"></div>' +
      (atk ? TERM.div('Defence alerts', atk + ' active') + '<div class="wt-alerts">' + wtAlertsHtml(w, P) + '</div>' : '') +
      (orders ? TERM.div('Planet orders') + orders : '') +
      (last ? TERM.div('Last report') + last : '') +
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
    const cv = $('warMap'); if (!cv) return;
    const tip = cv.onfocus; cv.onfocus = () => { if (tip && cv.matches(':focus-visible')) tip(); }; // the planet tip shows for keyboard focus only
    // the arrows browse planets in map order (10b). Past the last planet, Right and Down leave the map for the side
    // column instead of doing nothing, so a keyboard or gamepad can reach the alerts, the deploy button and operations.
    const w = warState(), P = warPlanets(w.s), order = P.slice().sort((a, b) => a.x - b.x || a.y - b.y).map(pl => pl.i), browse = cv.onkeydown;
    WT.hi = Math.max(0, warIndexOf(SAVE.level));
    cv.onkeydown = e => {
      const o = order.indexOf(WT.hi), fwd = e.code === 'ArrowRight' || e.code === 'ArrowDown', back = e.code === 'ArrowLeft' || e.code === 'ArrowUp';
      if (fwd && o >= order.length - 1) { WT.out = true; return; } // the frame moves focus (onKey below lets it through)
      WT.out = false; browse(e);
      if (fwd) WT.hi = order[o + 1]; else if (back) WT.hi = order[Math.max(0, o - 1)];
    };
    const a = document.activeElement; // the map takes focus when nothing else holds it (opening the terminal, after a pick)
    if (!G.daily && (!a || a === document.body || !a.isConnected)) cv.focus({ preventScroll: true });
  },
  onKey(e) { // the focused map canvas browses planets with the arrows and picks with Enter itself (cv.onkeydown above and in 10b)
    if (!(document.activeElement && document.activeElement.id === 'warMap' && /^(Arrow|Enter$|Space$)/.test(e.code))) return false;
    if (WT.out && /^Arrow(Right|Down)$/.test(e.code)) { WT.out = false; TERM.navMove(1, 0); } // past the last planet: over to the side column
    return true;
  },
  select: () => 'Pick planet',
  badge: () => { const w = warState(); return w && w.a.length ? '!' + w.a.length : ''; },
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
      TERM.div('Gameplay', 'Applies from the next drop') + '<div class="sys-list">' + sysRow('Difficulty', DIFFS[clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1)].desc, diffSegHtml(), 'sys-diff') + '</div>' +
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
    bindDiffSeg(body);
    if ($('tutChk')) $('tutChk').onchange = e => { G.wantTut = e.target.checked; AU.init(); AU.play('beep', 3); };
    for (const b of body.querySelectorAll('.seg button, .vol input')) b.setAttribute('data-nav', '');
    for (const v of body.querySelectorAll('.vol input')) { sysVolFill(v); v.addEventListener('input', () => sysVolFill(v)); }
  },
});

/* ---------- difficulty: asked once on the first launch, then only here in Settings ----------
   SAVE.diffSet says the question was answered (sanitizeSave counts a save from before it as answered). diffFirst(next)
   opens the picker when it hasn't been, else runs next at once; the guide's first run goes through it (10c-guide), and
   MISSION PREP calls it after a wiped save. Calls while the picker is open queue their next. */
const DIFF_TAG = ['Learn the ropes', 'The intended fight', 'Big swarms, lean caches', 'For veterans'];
const diffCur = () => clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1);
function diffSegHtml() {
  return '<span class="seg" id="diffSeg" role="radiogroup" aria-label="Difficulty">' + DIFFS.map((d, i) => '<button data-diff="' + i + '" role="radio" aria-checked="' + (i === diffCur()) + '" class="' + (i === diffCur() ? 'on' : '') + '" data-tip="' + TERM.esc(d.desc) + '">' + d.name + '</button>').join('') + '</span>';
}
function diffSet(i) { SAVE.difficulty = clamp(i | 0, 0, DIFFS.length - 1); SAVE.diffSet = true; saveGame(); } // the briefing reads SAVE.difficulty when it draws
function bindDiffSeg(body) {
  const seg = body.querySelector('#diffSeg'); if (!seg) return;
  seg.onclick = e => {
    const b = e.target.closest('[data-diff]'); if (!b) return;
    diffSet(+b.dataset.diff); AU.init(); AU.play('beep', 3);
    for (const x of seg.children) { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }
    const row = seg.closest('.sys-row'), d = row && row.querySelector('.sys-l small'); if (d) d.textContent = DIFFS[diffCur()].desc;
    TERM.toast('Difficulty: ' + DIFFS[diffCur()].name);
  };
}
const DIFF_Q = [];
function diffFirst(next) {
  if (next) DIFF_Q.push(next);
  if (SAVE.diffSet) { diffDone(); return; }
  if ($('diffPick')?.open) return;
  diffOpen();
}
function diffDone() { while (DIFF_Q.length) { const f = DIFF_Q.shift(); try { f(); } catch (e) { console.error(e); } } }
/* one card per difficulty: what it means in numbers we already show elsewhere (enemy damage, reinforcements, pay) */
function diffCardHtml(d, i) {
  const pips = DIFFS.map((_, j) => '<i class="' + (j <= i ? 'on' : '') + '"></i>').join('');
  return '<button class="dd-card' + (i === 1 ? ' rec' : '') + '" data-dd="' + i + '" role="radio" aria-checked="false" style="--dd:' + ['#7ddc8a', '#f5b82e', '#f08a3c', '#ef4f4f'][i] + '">' +
    '<span class="dd-pips">' + pips + '</span>' +
    '<b class="dd-n">' + d.name + '</b><small class="dd-t">' + DIFF_TAG[i] + '</small>' +
    '<span class="dd-kv"><span>Enemy damage</span><b>' + Math.round(d.dmg * 100) + '%</b></span>' +
    '<span class="dd-kv"><span>Reinforcements</span><b>' + d.lives + '</b></span>' +
    '<span class="dd-kv"><span>Sample pay</span><b>×' + (d.pay || 1).toFixed(2).replace(/0$/, '') + '</b></span>' +
    (i === 1 ? '<em class="dd-rec">Recommended</em>' : '') + '</button>';
}
function diffOpen() {
  $('diffPick')?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'diffPick'; dialog.className = 't-dlg t-brk dlg-diff';
  dialog.setAttribute('aria-labelledby', 'diffPickTitle');
  dialog.innerHTML = DLG.head({ id: 'diffPickTitle', title: 'Choose your difficulty', sub: 'You can change it any time in Systems · Settings', emblem: true, close: 'Normal', closeAria: 'Keep Normal' }) +
    '<div class="dlg-body"><p class="dd-lead">How hard should the war be? This sets the size of the swarms, how hard they hit and how many reinforcements you get.</p>' +
    '<div class="dd-grid" role="radiogroup" aria-label="Difficulty">' + DIFFS.map(diffCardHtml).join('') + '</div></div>' +
    DLG.foot(DLG.hint(['ArrowLeft', 'ArrowRight'], 'Choose') + DLG.hint('Enter', 'Confirm', 'Enter'),
      '<button id="diffGo" class="t-btn amber"><b>Confirm</b>' + DLG.kc('Enter') + '</button>');
  document.body.appendChild(dialog);
  let pick = diffCur();
  const cards = [...dialog.querySelectorAll('.dd-card')];
  const show = i => { pick = i; for (const c of cards) { const on = +c.dataset.dd === i; c.classList.toggle('on', on); c.setAttribute('aria-checked', on); } };
  const done = () => { if (!dialog.open) return; diffSet(pick); dialog.close(); };
  show(pick);
  DLG.wire(dialog);
  dialog.addEventListener('click', e => {
    const c = e.target.closest('.dd-card'); if (c) { AU.init(); AU.play('beep', 2); show(+c.dataset.dd); if (e.detail > 1) done(); return; }
    if (e.target.closest('#diffGo')) { AU.init(); AU.play('lock'); done(); }
    else if (e.target.closest('.dlg-x')) { pick = 1; done(); }
  });
  dialog.addEventListener('focusin', e => { const c = e.target.closest && e.target.closest('.dd-card'); if (c) show(+c.dataset.dd); });
  dialog.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const i = clamp(pick + (e.key === 'ArrowRight' ? 1 : -1), 0, DIFFS.length - 1); show(i); cards[i].focus(); AU.init(); AU.play('beep', 0); }
    else if (e.key === 'Enter') { e.preventDefault(); AU.init(); AU.play('lock'); done(); }
  });
  dialog.addEventListener('cancel', e => { e.preventDefault(); pick = 1; done(); }); // Esc keeps Normal
  dialog.addEventListener('close', () => { dialog.remove(); if (typeof TERM !== 'undefined' && TERM.st.id === 'loadout' && typeof loDepSync === 'function') loDepSync(); diffDone(); });
  dialog.showModal();
  cards[pick].focus();
}
/* after the loading screen: ask if the save has no answer yet (the guide's first run also asks, before itself) */
(() => {
  const ask = () => { if ($('loading') || $('pcOnly')) return false; diffFirst(); return true; };
  if (ask()) return;
  const mo = new MutationObserver(() => { if (ask()) mo.disconnect(); });
  mo.observe(document.body, { childList: true });
})();
