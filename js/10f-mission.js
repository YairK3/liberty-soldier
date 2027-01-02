/* MISSION, the home screen: the sector war map and the picked planet. Picking a planet is picking the mission. */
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
TERM.add('mission', {
  title: 'MISSION', order: 10,
  alias: { mission: null, war: null, prep: null },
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
});

