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
/* the selected-planet card; bindWar (10b) fills #wmInfo through warInfoHtml on hover and while browsing, and turns its globe */
const WT_MAIN = { uplink: '3 uplinks', cells: 'Warden relay', alpha: 'The Cantor', evac: 'Evacuation', demo: 'Brood heart', blitz: 'Blitz', erad: 'Eradication', sabotage: 'Dead Circuit' };
function wtPlanetHtml(w, P, i) {
  const pl = P[i], inf = warInfo(pl.level), st = warStateOf(w, P, i), f = warFaction(pl.level), here = w.s === (SAVE.sector || 1);
  const sel = here && pl.level === SAVE.level, hz = inf.hazard && HAZARDS[inf.hazard], medal = SAVE.medals && SAVE.medals[pl.level], F = WAR_PATHS[pl.path], best = SAVE.elite && SAVE.elite[pl.level];
  const word = st === 'contested' ? (pl.boss ? 'Boss world' : 'Open') : WAR_WORD[st], tod = TOD[inf.tod], wx = WEATHER[inf.weather];
  const fact = (k, v, cls) => '<div class="' + (cls || '') + '"><small>' + k + '</small><b>' + v + '</b></div>';
  return '<div class="wt-card t-brk' + (sel ? ' sel' : ' dim') + (pl.boss ? ' boss' : '') + '" style="--wc:' + (pl.boss && st !== 'liberated' ? '#ff6a54' : WAR_COL[st]) + '" data-st="' + st + '">' +
    '<div class="wt-top"><canvas id="wtGlobe" data-i="' + i + '" data-st="' + st + '" aria-hidden="true"></canvas><div class="wt-ph"><span class="t-badge wt-st">' + word + '</span><b>' + TERM.esc(inf.name) + '</b>' +
      '<small class="wt-sub">' + inf.biome + '<br>' + F.front + ' ' + (pl.k + 1) + ' of ' + CAMP_N + '</small></div></div>' +
    '<div class="wt-facts">' + fact('Mission', wtPad2(pl.level)) + fact('Enemy', warFactionName(f), f !== 'bugs' ? 'tithe' : 'swarm') +
      fact('Objective', pl.boss ? 'Kill the ' + (inf.boss || 'Colossus') : WT_MAIN[inf.main] || 'Uplinks', pl.boss ? 'warn' : '') + fact('Conditions', (tod ? tod.name : 'Day') + (wx ? ' · ' + wx.name : '')) +
      fact('Hazard', hz ? '<i style="color:' + hz.col + '">▲</i> ' + hz.name : 'None', hz ? '' : 'dim') +
      fact('Your best', medal ? '<i class="wt-md ' + medal + '"></i>' + medal + (best ? ' · ' + fmtTime(best) : '') : st === 'liberated' ? 'No medal' : 'Not won yet', medal ? 'md ' + medal : 'dim') + '</div>' +
    '<p class="wt-gain">' + warStepText(w, P, i) + '</p>' +
    (!here ? '' : sel ? '<div class="wt-target">' + TERM.CHECK + 'Deploy target</div>' : st === 'locked' ? '<div class="wt-target off">' + TERM.LOCK + 'Locked</div>'
      : '<button class="wm-go t-btn amber wide" data-lvl="' + pl.level + '" data-nav><b>Set as deploy target</b></button>') + '</div>';
}
warInfoHtml = wtPlanetHtml; // eslint-disable-line no-global-assign -- 10b's bindWar draws the card through this name
/* one row per front: its planets as pips and how far the liberation has come */
function wtFrontsHtml(w, P) {
  return WAR_PATHS.map((F, path) => {
    const row = P.filter(pl => pl.path === path), n = row.filter(pl => w.p[pl.i] >= 100).length, done = n === CAMP_N, open = warStateOf(w, P, row[0].i) !== 'locked', boss = warInfo(row[CAMP_N - 1].level).boss || 'colossus';
    const pips = row.map(pl => { const st = warStateOf(w, P, pl.i); return '<i class="wt-pip ' + st + (pl.boss ? ' boss' : '') + (pl.level === SAVE.level ? ' here' : '') + '" title="' + TERM.esc(warInfo(pl.level).name) + '"></i>'; }).join('');
    const tip = done ? 'The ' + boss + ' is dead.' : open ? 'Final boss: the ' + boss + '.' : 'Opens when ' + TERM.esc(warInfo(P[0].level).name) + ' is liberated.';
    return '<div class="wt-front" style="--fc:' + F.col + '" data-tip="' + tip + '"><b>' + F.front + '</b><span>' + (done ? 'Free' : open ? n + '/' + CAMP_N : 'Locked') + '</span><div class="wt-pips">' + pips + '</div></div>';
  }).join('');
}
function warTableHtml() {
  const { w, P, freed } = warShown(), libN = P.filter(pl => w.p[pl.i] >= 100).length, lib = warLib(w);
  const bossN = P.filter(pl => pl.boss && w.p[pl.i] >= 100).length, medals = P.filter(pl => SAVE.medals && SAVE.medals[pl.level]).length;
  const goal = freed ? 'Every world on both fronts is free.' : bossN ? 'One boss down. Finish the other front to free the sector.' : 'Fight along both fronts and kill each faction’s boss.';
  const last = !freed && typeof frontLastHtml === 'function' ? frontLastHtml() : '';
  return '<div class="t-view wt-view' + (freed ? ' freed' : '') + '"><div class="t-cols t-keep">' +
    '<div class="t-col wt-map">' + TERM.div('Sector ' + w.s + ' · campaign war map', wtPad2(libN) + ' / ' + wtPad2(P.length) + ' liberated') +
      '<div class="wm-wrap t-brk dim"><canvas id="warMap" tabindex="0" data-nav aria-label="Campaign war map. Left and right move along a front, up and down switch fronts, Enter picks a planet."></canvas><i class="t-scan"></i>' +
        '<span class="wt-hud tl">' + (w.s > 1 ? 'SECTORS FREED ' + (w.s - (freed ? 0 : 1)) : '2 FRONTS · ' + P.length + ' WORLDS') + '</span><span class="wt-hud tr">MEDALS ' + medals + '/' + P.length + ' · BOSSES ' + bossN + '/2</span>' +
        (freed ? '<div class="wt-freed" role="status"><small>Both fronts liberated</small><b>Sector ' + w.s + ' is free</b><p>The war moves on to a new sector with harder worlds.</p>' + TERM.btn('Enter sector ' + (w.s + 1), { kind: 'amber', id: 'wtNext' }) + '</div>' : '') + '</div>' +
      warLegendHtml() + '</div>' +
    '<div class="t-col wt-side"><div class="t-scroll">' +
      '<div class="wt-camp">' + TERM.titleBlock('Sector ' + w.s + ' campaign', 'Liberation <b>' + lib + '%</b>', goal) + '</div>' +
      '<div class="t-panel flat wt-fronts">' + wtFrontsHtml(w, P) + '</div>' +
      TERM.div('Selected planet', freed ? '' : 'Deploy M' + wtPad2(SAVE.level)) + '<div class="wm-info" id="wmInfo"></div>' +
      (last ? '<div class="wt-last">' + last + '</div>' : '') +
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
    const nx = $('wtNext'); if (nx) nx.onclick = () => { WARFX.run = WARFX.pending = null; AU.init(); AU.play('lock'); TERM.render(); }; // the freed sector makes way for the next one
    const tip = cv.onfocus; cv.onfocus = () => { if (tip && cv.matches(':focus-visible')) tip(); }; // the planet tip shows for keyboard focus only
    // the arrows browse planets in map order (10b). Past the last planet, Right and Down leave the map for the side
    // column instead of doing nothing, so a keyboard or gamepad can reach the alerts, the deploy button and operations.
    // the arrows browse planets (10b warNav). Past the end of a front (Right) or below the Tithe front (Down) they leave the
    // map for the side column instead of doing nothing, so a keyboard or gamepad can reach the deploy button.
    const { w, P } = warShown(), browse = cv.onkeydown;
    WT.hi = Math.max(0, warIndexOf(SAVE.level));
    cv.onkeydown = e => {
      if (/^Arrow/.test(e.code) && warNav(P, WT.hi, e.code) == null && /^Arrow(Right|Down)$/.test(e.code)) { WT.out = true; return; } // the frame moves focus (onKey below lets it through)
      WT.out = false; browse(e);
      if (/^Arrow/.test(e.code)) { const n = warNav(P, WT.hi, e.code); if (n != null) WT.hi = n; }
    };
    const a = document.activeElement; // the map takes focus when nothing else holds it (opening the terminal, after a pick)
    if (!a || a === document.body || !a.isConnected) (nx || cv).focus({ preventScroll: true });
  },
  onKey(e) { // the focused map canvas browses planets with the arrows and picks with Enter itself (cv.onkeydown above and in 10b)
    if (!(document.activeElement && document.activeElement.id === 'warMap' && /^(Arrow|Enter$|Space$)/.test(e.code))) return false;
    if (WT.out && /^Arrow(Right|Down)$/.test(e.code)) { WT.out = false; TERM.navMove(1, 0); } // past the last planet: over to the side column
    return true;
  },
  select: () => 'Pick planet',
  badge: () => { const w = warState(); if (TERM.st.id !== 'war' && warFxLive(w) && WARFX.pending) return 'NEW'; return w ? w.p.filter(v => v >= 100).length + '/' + w.p.length : ''; },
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
      TERM.div('Gameplay', 'Applies from the next drop') + '<div class="sys-list">' + sysRow('Difficulty', DIFFS[clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1)].desc, diffSegHtml(), 'sys-diff') +
        sysRow('Tutorial on next drop', 'Practice moves and stratagems before the mission', '<input type="checkbox" id="tutChk" data-nav' + (G.wantTut ? ' checked' : '') + '>', 'chk set-tut', 'label') + hintRowsHtml() + '</div>' +
      TERM.div('Display', 'Kept on this device') + '<div class="sys-list">' + sysRow('Graphics', 'Quality, effects, resolution and frame rate', TERM.btn('Configure', { kind: 'slate', id: 'graphicsBtn' })) +
        sysRow('HUD size', '<span data-hudtext>' + hudSizeText() + '</span>', hudSegHtml()) + (fullCan() ? sysRow('Fullscreen', 'Hold Esc or press F11 to leave', fullSegHtml()) : '') + '</div>' +
      TERM.div('Sound') + '<div class="sys-list">' + volHtml() + '</div>' +
      TERM.div('Accessibility') + '<div class="sys-list sys-acc">' + accessHtml() + '</div>' +
    '</div></div>' +
    '<div class="t-col"><div class="t-scroll">' +
      TERM.div('Service record', wtPad2(SAVE.wins || 0) + ' wins') +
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
TERM.add('systems', {
  title: 'SYSTEMS', short: 'SYSTEM', order: 50,
  glyph: '<path fill-rule="evenodd" d="M10 2h4l.6 2.6 2.2 1 2.3-1.4 2.8 2.8-1.4 2.3 1 2.2L22 10v4l-2.6.6-1 2.2 1.4 2.3-2.8 2.8-2.3-1.4-2.2 1L14 22h-4l-.6-2.6-2.2-1-2.3 1.4-2.8-2.8 1.4-2.3-1-2.2L2 14v-4l2.6-.6 1-2.2-1.4-2.3 2.8-2.8 2.3 1.4 2.2-1zm2 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z"/>',
  tabs: [['settings', 'SETTINGS'], ['controls', 'CONTROLS'], ['awards', 'COMMENDATIONS']],
  alias: { settings: 'settings', controls: 'controls', awards: 'awards' },
  cats: tab => (tab === 'awards' ? AW_CATS : null), // 10g-awards.js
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

/* ---------- difficulty: asked once on the first launch, then only here in Settings ----------
   SAVE.diffSet says the question was answered (sanitizeSave counts a save from before it as answered). diffFirst(next)
   opens the picker when it hasn't been, else runs next at once; on a save nobody has played it is the whole first launch
   (Drop in = straight into the training, See the ship first / Esc = MISSION PREP). MISSION PREP calls it after a wiped save. Calls while the picker is open queue their next. */
const DIFF_TAG = ['Learn the ropes', 'The intended fight', 'Big swarms, lean caches', 'For veterans'];
const diffCur = () => clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1);
function diffSegHtml() {
  return '<span class="seg" id="diffSeg" role="radiogroup" aria-label="Difficulty">' + DIFFS.map((d, i) => '<button data-diff="' + i + '" role="radio" aria-checked="' + (i === diffCur()) + '" class="' + (i === diffCur() ? 'on' : '') + '">' + d.name + '</button>').join('') + '</span>';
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
  const rookie = isRookie() && !SAVE.tutDone && G.state === 'menu'; // nobody has played on this save: one press drops you straight into the training
  dialog.id = 'diffPick'; dialog.className = 't-dlg t-brk dlg-diff';
  dialog.setAttribute('aria-labelledby', 'diffPickTitle');
  dialog.innerHTML = DLG.head({ id: 'diffPickTitle', title: 'Choose your difficulty', sub: 'You can change it any time in Systems · Settings', emblem: true, close: 'Normal', closeAria: 'Keep Normal' }) +
    '<div class="dlg-body"><p class="dd-lead">' + (rookie ? 'Drop onto a hostile planet, do the job, get out alive. How hard should it be?' : 'How hard should the war be? This sets the size of the swarms, how hard they hit and how many reinforcements you get.') + '</p>' +
    '<div class="dd-grid" role="radiogroup" aria-label="Difficulty">' + DIFFS.map(diffCardHtml).join('') + '</div></div>' +
    DLG.foot(DLG.hint(['ArrowLeft', 'ArrowRight'], 'Choose') + DLG.hint('Enter', rookie ? 'Drop in' : 'Confirm', 'Enter'),
      (rookie ? '<button id="diffShip" class="t-btn"><b>See the ship first</b></button>' : '') +
      '<button id="diffGo" class="t-btn amber"><b>' + (rookie ? 'Drop in' : 'Confirm') + '</b>' + DLG.kc('Enter') + '</button>');
  document.body.appendChild(dialog);
  let pick = diffCur();
  const cards = [...dialog.querySelectorAll('.dd-card')];
  const show = i => { pick = i; for (const c of cards) { const on = +c.dataset.dd === i; c.classList.toggle('on', on); c.setAttribute('aria-checked', on); } };
  const done = go => { if (!dialog.open) return; diffSet(pick); dialog.close(); if (go && rookie) { DIFF_Q.length = 0; G.wantTut = true; deploy(); } };
  show(pick);
  DLG.wire(dialog);
  dialog.addEventListener('click', e => {
    const c = e.target.closest('.dd-card'); if (c) { AU.init(); AU.play('beep', 2); show(+c.dataset.dd); if (e.detail > 1) done(true); return; }
    if (e.target.closest('#diffGo')) { AU.init(); AU.play('lock'); done(true); }
    else if (e.target.closest('#diffShip')) { AU.init(); AU.play('beep', 2); done(); }
    else if (e.target.closest('.dlg-x')) { pick = 1; done(); }
  });
  dialog.addEventListener('focusin', e => { const c = e.target.closest && e.target.closest('.dd-card'); if (c) show(+c.dataset.dd); });
  dialog.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const i = clamp(pick + (e.key === 'ArrowRight' ? 1 : -1), 0, DIFFS.length - 1); show(i); cards[i].focus(); AU.init(); AU.play('beep', 0); }
    else if (e.key === 'Enter' && !e.target.closest('#diffShip, .dlg-x')) { e.preventDefault(); AU.init(); AU.play('lock'); done(true); }
  });
  dialog.addEventListener('cancel', e => { e.preventDefault(); pick = 1; done(); }); // Esc keeps Normal
  dialog.addEventListener('close', () => { dialog.remove(); if (typeof TERM !== 'undefined' && TERM.st.id === 'loadout' && typeof loDepSync === 'function') loDepSync(); diffDone(); if (G.state === 'menu' && !document.querySelector('dialog[open]')) $('playBtn')?.focus({ preventScroll: true }); });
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
