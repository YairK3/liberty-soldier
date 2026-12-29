/* ===================== campaign war map: two liberation paths, one per faction, each ending in a boss world =====================
   Each sector (campaign) holds two paths of CAMP_N planets (04f): the Swarm path on odd mission levels and the Tithe path on
   even ones, so planet k of path f in sector S is mission level warBase(S) + 2k + f, and later planets are later (harder)
   missions; world generation still comes from startMission(level). The last planet of each path is a boss world (main
   objective 'boss': kill the faction's colossus, 04i). One win liberates a planet and opens the next one on its path; a
   loss changes nothing. The Tithe path opens once the first Swarm world is free. Both bosses down = the sector is free and
   the next campaign starts (SAVE.sector + 1).
   SAVE.war = { v: 2, s: sector, p: [0 or 100 per planet, index = path * CAMP_N + step], n: missions played here }.
   p empty = a fresh sector; SAVE.war null or without v 2 = an old save, migrated from SAVE.best. */

const WAR_W = 1000, WAR_H = 400; // map units; the canvas letterboxes them
const WAR_PATHS = [ // path 0 = Swarm (top), path 1 = Tithe (bottom)
  { f: 'bugs', name: 'The Swarm', front: 'Swarm front', y: 112, col: '#ff9a3a' },
  { f: 'tithe', name: 'The Tithe', front: 'Tithe front', y: 298, col: '#ff5a48' },
];
const WAR_MEMO = new Map();
function warCount() { return CAMP_N * 2; }
function warBase(s) { return 1 + (Math.max(1, s | 0) - 1) * warCount(); } // first mission level of sector s
/* the planets of a sector: [{ i, path, k, x, y, level, boss, adj }]; i = path * CAMP_N + k; .lanes = [[a, b]] */
function warPlanets(s) {
  s = Math.max(1, s | 0);
  if (WAR_MEMO.has(s)) return WAR_MEMO.get(s);
  const rnd = mulberry32(s * 977 + 0x5ec7), base = warBase(s), out = [];
  for (let path = 0; path < 2; path++) for (let k = 0; k < CAMP_N; k++) {
    const boss = k === CAMP_N - 1, x = 200 + k * ((WAR_W - 310) / (CAMP_N - 1)) + (boss ? 0 : (rnd() - 0.5) * 24);
    const y = WAR_PATHS[path].y + (boss ? 0 : (rnd() - 0.5) * 22);
    out.push({ i: path * CAMP_N + k, path, k, x: Math.round(x), y: Math.round(y), level: base + 2 * k + path, boss, adj: [] });
  }
  const lanes = [];
  for (let path = 0; path < 2; path++) for (let k = 1; k < CAMP_N; k++) lanes.push([path * CAMP_N + k - 1, path * CAMP_N + k]);
  lanes.push([0, CAMP_N]); // holding the first Swarm world opens the Tithe front
  for (const [a, b] of lanes) { out[a].adj.push(b); out[b].adj.push(a); }
  for (const pl of out) pl.adj.sort((a, b) => a - b);
  out.lanes = lanes;
  WAR_MEMO.set(s, out);
  return out;
}
/* name, biome and hazard of a planet come from its world (cached: genWorld is not free) */
const WAR_INFO = new Map();
function warInfo(level) {
  if (!WAR_INFO.has(level)) {
    const w = genWorld(level);
    WAR_INFO.set(level, { name: w.name, biome: w.pal.name, pal: w.pal, hazard: w.hazard, boss: w.colo && w.colo.boss ? COLO[w.colo.kind].name : '',
      main: w.sabotage ? 'sabotage' : w.main, tod: w.tod, hour: w.hour, weather: w.weather, nests: w.nests.length });
    if (WAR_INFO.size > 40) WAR_INFO.delete(WAR_INFO.keys().next().value);
  }
  return WAR_INFO.get(level);
}
function warFaction(level) { return typeof factionFor === 'function' ? factionFor(level) : 'bugs'; }
function warFactionName(f) { return f === 'bugs' ? 'The Swarm' : f === 'coda' ? 'The Coda' : String(f).charAt(0).toUpperCase() + String(f).slice(1); }

/* the war of the current sector, created or migrated when missing */
function warState() {
  const sec = SAVE.sector || 1, P = warPlanets(sec);
  let w = SAVE.war;
  if (DEV) SAVE.best = Math.max(SAVE.best, 2 * CAMP_N); // the mission arrows reach every planet
  const ok = w && w.v === 2 && w.s === sec && Array.isArray(w.p);
  if (!ok) { w = SAVE.war = { v: 2, s: sec, p: warMigrate(P, w && w.v === 2 ? 1 : SAVE.best || 1), n: 0 }; SAVE.op = null; } // an old save's operation can't run on the new map
  if (w.p.length !== P.length) w.p = P.map((pl, i) => (w.p[i] >= 100 ? 100 : 0));
  w.a = []; w.tasks = []; // defence events and planet orders are gone (one mission per planet)
  SAVE.lib = Math.min(99, warLib(w)); // the sector bar: the share of liberated planets
  return w;
}
/* an old save: planets below SAVE.best count as liberated (never a boss world, so a sector is never freed by a migration) */
function warMigrate(P, best) { return P.map(pl => (pl.level < best && !pl.boss ? 100 : 0)); }
function warOpen(w, P, i) { return DEV || i === 0 || w.p[i] >= 100 || P[i].adj.some(j => j < i && w.p[j] >= 100); }
function warAtk() { return null; } // no defence events any more (kept for callers)
function warStateOf(w, P, i) { return w.p[i] >= 100 ? 'liberated' : warOpen(w, P, i) ? 'contested' : 'locked'; }
function warLib(w) { return w.p.length ? Math.floor(w.p.filter(v => v >= 100).length * 100 / w.p.length) : 0; }
function warGain() { return 100; } // one win liberates a planet
function warIndexOf(level, sec) { const P = warPlanets(sec || SAVE.sector || 1); const k = P.findIndex(pl => pl.level === level); return k; }
function warPathDone(w, path) { return w.p.slice(path * CAMP_N, path * CAMP_N + CAMP_N).every(v => v >= 100); }
/* where to fight next: the next open planet on the same path as `near`, else the earliest open planet, else the first */
function warSuggest(near) {
  const w = warState(), P = warPlanets(w.s);
  const open = P.filter(pl => warStateOf(w, P, pl.i) === 'contested');
  const same = near != null && P[near] ? open.filter(pl => pl.path === P[near].path) : [];
  const pick = (same.length ? same : open).sort((a, b) => a.level - b.level)[0];
  return (pick || P[0]).level;
}
/* the briefing's selected mission must be a planet you can reach in this sector */
function warValidate() {
  if (G.daily) G.daily = false; // the Daily Op is gone
  const w = warState(), P = warPlanets(w.s), k = warIndexOf(SAVE.level);
  if (k >= 0 && warStateOf(w, P, k) !== 'locked') return false;
  SAVE.level = warSuggest(); SAVE.best = Math.max(SAVE.best, SAVE.level); saveGame();
  return true;
}
function warPick(level) {
  const w = warState(), P = warPlanets(w.s), k = warIndexOf(level);
  if (k < 0 || warStateOf(w, P, k) === 'locked') return false;
  G.daily = false; SAVE.level = level; SAVE.best = Math.max(SAVE.best, level); saveGame();
  return true;
}

/* mission result on the war: called from endMission (campaign only). Returns the report shown on the results screen.
   rnd and quit are kept for callers; a win liberates the planet, anything else leaves it as it was. */
function warAfterMission(level, win, di, opt, rnd, quit) {
  const w = warState(), P = warPlanets(w.s), k = warIndexOf(level, w.s), libBefore = warLib(w);
  const rep = { i: k, name: k >= 0 ? warInfo(level).name : '', from: k >= 0 ? w.p[k] : 0, to: 0, gain: 0, freed: false, opened: [], defended: false, lost: [], lostLevels: [], attack: null, libBefore,
    path: k >= 0 ? P[k].path : 0, boss: k >= 0 && P[k].boss, pathDone: false };
  if (k < 0) { rep.libGain = 0; return rep; } // not a planet of this sector: no war change
  w.n = (w.n || 0) + 1;
  const wasOpen = P.map(pl => warOpen(w, P, pl.i));
  if (win) w.p[k] = 100;
  rep.to = w.p[k]; rep.gain = rep.to - rep.from;
  if (rep.from < 100 && rep.to >= 100) {
    for (const pl of P) if (!wasOpen[pl.i] && warOpen(w, P, pl.i)) rep.opened.push(warInfo(pl.level).name);
    rep.pathDone = warPathDone(w, P[k].path);
    WARFX.pending = { s: w.s, i: k, opened: P.filter(pl => !wasOpen[pl.i] && warOpen(w, P, pl.i)).map(pl => pl.i), freed: !DEV && w.p.every(v => v >= 100) }; // the map plays it on its next visit (10b-warscene)
  }
  if (!DEV && w.p.every(v => v >= 100)) { // both bosses down: the sector is free and the next campaign starts fresh
    rep.freed = true; SAVE.sector = (SAVE.sector || 1) + 1; SAVE.war = { v: 2, s: SAVE.sector, p: [], n: 0 }; SAVE.lib = 0;
    rep.libGain = 100 - libBefore;
    frontReport(rep, level, win, quit);
    SAVE.level = warPlanets(SAVE.sector)[0].level; SAVE.best = Math.max(SAVE.best, SAVE.level);
    return rep;
  }
  SAVE.lib = Math.min(99, warLib(w)); rep.libGain = SAVE.lib - libBefore;
  const cur = warIndexOf(SAVE.level, w.s);
  if (win) SAVE.level = warSuggest(k); // planet won (or replayed): on to the next open one on this path
  else if (cur < 0 || warStateOf(w, P, cur) === 'locked') SAVE.level = warSuggest(k);
  SAVE.best = Math.max(SAVE.best, SAVE.level);
  frontReport(rep, level, win, quit);
  return rep;
}
/* endMission hook: fills G.libGain / G.libDone like the old sector bar did, plus G.warRes for the results screen */
function warEndMission(win) {
  const rep = warAfterMission(G.level, win, G.diffIdx, G.optDone);
  G.warRes = rep.i >= 0 ? rep : null;
  G.libGain = rep.libGain; G.libDone = rep.freed;
}
function warQuit(level) {
  warAfterMission(level, false, 0, false, null, true);
}

/* ---------- briefing: planet column line, mission-tab alert, War map tab ---------- */
const WAR_COL = { liberated: '#4fc3ff', contested: '#ffd23c', attack: '#ff4a3a', locked: '#59606b' };
const WAR_WORD = { liberated: 'Liberated', contested: 'Contested', attack: 'Under attack', locked: 'Locked' };
function warColHtml() {
  const w = warState(), P = warPlanets(w.s), k = warIndexOf(SAVE.level); if (k < 0) return '';
  const st = warStateOf(w, P, k), pl = P[k];
  return '<div class="lib wp" data-tip="One win liberates this planet and opens the next one on its path"><span style="color:' + WAR_COL[st] + '">' + WAR_WORD[st] + '</span><div class="lib-bar"><i style="width:' + w.p[k] + '%"></i></div><b>' + WAR_PATHS[pl.path].front + ' ' + (pl.k + 1) + '/' + CAMP_N + '</b></div>';
}
function warAlertHtml() { return ''; } // defence events and planet orders are gone
/* one line about a planet: its place on its path and what a win does */
function warStepText(w, P, i) {
  const pl = P[i], st = warStateOf(w, P, i), inf = warInfo(pl.level);
  if (st === 'locked') return pl.k === 0 ? 'Liberate ' + warInfo(P[0].level).name + ' to open the Tithe front' : 'Liberate ' + warInfo(P[i - 1].level).name + ' first';
  if (st === 'liberated') return 'Liberated · replay for samples, no change to the war';
  return pl.boss ? 'Kill the ' + inf.boss + ' to liberate the ' + WAR_PATHS[pl.path].front.toLowerCase() : 'One win liberates it' + (pl.k < CAMP_N - 1 ? ' and opens ' + warInfo(P[i + 1].level).name : '');
}
function warTabHtml() {
  const w = warState(), P = warPlanets(w.s), libN = P.filter(pl => w.p[pl.i] >= 100).length;
  const sw = (cls, t, tip) => '<span class="wm-key ' + cls + '" data-tip="' + tip + '"><i></i>' + t + '</span>';
  return '<div class="lo-head"><h3>Sector ' + w.s + '</h3><span class="wm-count">' + libN + '/' + P.length + ' liberated · beat both bosses to free the sector</span></div>' +
    '<div class="wm-wrap"><canvas id="warMap" tabindex="0" aria-label="Campaign war map. Left and right move along a front, up and down switch fronts, Enter picks a planet."></canvas></div>' +
    '<div class="wm-legend">' + sw('k-lib', 'Liberated', 'Won: the next planet on its path is open') + sw('k-con', 'Open', 'One win liberates it') + sw('k-lock', 'Locked', 'Liberate the planet before it first') + sw('k-atk', 'Boss world', 'Kill the colossus to finish the front') +
    '<span class="wm-hint">← → Front · ↑ ↓ Switch · Enter Select</span></div>' +
    '<div class="wm-info" id="wmInfo"></div>' + frontLastHtml();
}
function warTipText(w, P, i) {
  const pl = P[i], medal = SAVE.medals && SAVE.medals[pl.level];
  return warInfo(pl.level).name + (pl.boss ? ' · Boss' : '') + ' · ' + warStepText(w, P, i) + (medal ? ' · Best ' + medal : '');
}
function warInfoHtml(w, P, i) {
  const pl = P[i], inf = warInfo(pl.level), st = warStateOf(w, P, i), f = warFaction(pl.level), sel = pl.level === SAVE.level;
  return '<div class="wm-card" style="--wc:' + WAR_COL[st] + '"><b>' + inf.name.toUpperCase() + '</b><span class="wm-st">' + WAR_WORD[st] + '</span>' +
    '<span>' + inf.biome + (inf.hazard ? ' · <i style="color:' + HAZARDS[inf.hazard].col + '">⚠ ' + HAZARDS[inf.hazard].name + '</i>' : '') + ' · Mission ' + pl.level + ' · ' + warFactionName(f) + '</span>' +
    '<span class="wm-note">' + warStepText(w, P, i) + '</span>' +
    (sel ? '<em class="wm-sel">✔ Selected</em>' : st === 'locked' ? '' : '<button class="wm-go" data-lvl="' + pl.level + '">Select <kbd>Enter</kbd></button>') + '</div>';
}
/* arrow keys on the map: left/right along a front, up/down to the other front (same step); null = no move */
function warNav(P, hi, code) {
  const pl = P[hi]; if (!pl) return 0;
  if (code === 'ArrowRight') return pl.k < CAMP_N - 1 ? hi + 1 : null;
  if (code === 'ArrowLeft') return pl.k > 0 ? hi - 1 : null;
  if (code === 'ArrowDown') return pl.path === 0 ? hi + CAMP_N : null;
  if (code === 'ArrowUp') return pl.path === 1 ? hi - CAMP_N : null;
  return null;
}
/* wires the tab, the planet column picker and the mission-tab alert; called from showStart */
function bindWar() {
  let w = warState(), P = warPlanets(w.s); const cv = $('warMap');
  if (cv && cv._stop) cv._stop(); // re-bound on the same canvas (planet switch): stop the old draw loop first
  const pick = (lvl, viaKey) => {
    if (lvl === SAVE.level) return;
    if (!warPick(lvl)) { AU.init(); AU.play('err'); return; }
    AU.init(); AU.play('beep', 1); startMission(SAVE.level); showStart(true);
    if (viaKey) { const c = $('warMap'); if (c) c.focus(); }
  };
  for (const b of document.querySelectorAll('.wm-alert')) b.onclick = () => pick(+b.dataset.lvl);
  // the ◀ ▶ mission picker browses the open planets of this sector
  const open = P.filter(pl => warStateOf(w, P, pl.i) !== 'locked').map(pl => pl.level).sort((a, b) => a - b), cur = open.indexOf(SAVE.level);
  const mp = $('mPrev'), mn = $('mNext');
  if (mp && mn) {
    mp.disabled = cur <= 0; mn.disabled = cur < 0 || cur >= open.length - 1;
    mp.title = 'Previous open planet'; mn.title = 'Next open planet';
    mp.onclick = () => { if (cur > 0) pick(open[cur - 1]); };
    mn.onclick = () => { if (cur >= 0 && cur < open.length - 1) pick(open[cur + 1]); };
  }
  // the difficulty slider updates the win forecast on the mission screen even while the war map isn't shown
  let refresh = null;
  const diff = $('diff');
  if (diff && diff._frontListener) diff.removeEventListener('input', diff._frontListener);
  if (diff) diff.addEventListener('input', diff._frontListener = () => {
    const output = $('frontForecast'), i = warIndexOf(SAVE.level);
    if (output && i >= 0) output.textContent = frontGain(w, i);
    if (refresh) refresh();
  });
  if (!cv) return;
  ({ w, P } = warShown()); // a sector you just freed stays on the table until you move on
  let hi = w.s !== (SAVE.sector || 1) && (WARFX.pending || WARFX.run) ? (WARFX.pending || WARFX.run).i : Math.max(0, warIndexOf(SAVE.level)), hov = -1, raf = 0;
  const info = $('wmInfo');
  const showInfo = i => {
    if (info) info.innerHTML = warInfoHtml(w, P, i); const g = info && info.querySelector('.wm-go:not(.wm-op)'); if (g) g.onclick = () => pick(+g.dataset.lvl);
    const og = info && info.querySelector('.wm-op'); // 06e: start an operation on this planet
    if (og) og.onclick = () => { AU.init(); if (!opBegin(+og.dataset.lvl)) { AU.play('err'); return; } AU.play('done'); startMission(SAVE.level); G.briefTab = 'mission'; showStart(); };
  };
  showInfo(hi);
  refresh = () => showInfo(hi);
  let tip = $('wmtip'); if (!tip) { tip = document.createElement('div'); tip.id = 'wmtip'; tip.className = 'hidden'; document.body.appendChild(tip); }
  const seen = warSceneView(w, P), view = () => warView(cv.clientWidth || 600, cv.clientHeight || 300);
  // pointer and tooltip positions: the terminal may be zoomed on big screens (uiK), the canvas works in its own pixels
  const local = e => { const r = cv.getBoundingClientRect(); return [uiLocal(e.clientX, true) - uiLocal(r.left), uiLocal(e.clientY, true) - uiLocal(r.top)]; };
  const at = (mx, my) => { const v = view(); let best = -1, bd = 1e9; for (const pl of P) { const d = Math.hypot(v.x(pl) - mx, v.y(pl) - my); if (d < bd) { bd = d; best = pl.i; } } return best >= 0 && bd < v.r(P[best]) + 14 ? best : -1; };
  const showTip = (i, r) => {
    tip.textContent = warTipText(w, P, i); tip.style.borderLeftColor = WAR_COL[warStateOf(w, P, i)]; tip.classList.remove('hidden');
    // under a Swarm planet, over a Tithe one: clear of its name and inside the map. The tip is zoomed like the menus, so all in their px
    const v = view(), pl = P[i], x0 = uiLocal(r.left), y0 = uiLocal(r.top), tw = tip.offsetWidth, th = tip.offsetHeight, e = v.r(pl) + (pl.boss ? 26 : 18);
    tip.style.left = clamp(x0 + v.x(pl) - tw / 2, x0 + 8, Math.max(x0 + 8, x0 + v.cw - tw - 8)) + 'px'; tip.style.top = clamp(y0 + v.y(pl) + (pl.path ? -e - th : e), 8, Math.max(8, uiLocal(innerHeight, true) - th - 8)) + 'px';
  };
  cv.onfocus = () => showTip(hi, cv.getBoundingClientRect());
  cv.onblur = () => tip.classList.add('hidden');
  cv.onmousemove = e => {
    const r = cv.getBoundingClientRect(), i = at(...local(e));
    cv.style.cursor = i >= 0 && warStateOf(w, P, i) !== 'locked' ? 'pointer' : 'default';
    if (i !== hov) { hov = i; if (i >= 0) showInfo(i); else showInfo(hi); }
    if (i < 0) { tip.classList.add('hidden'); return; }
    showTip(i, r);
  };
  cv.onmouseleave = () => { hov = -1; tip.classList.add('hidden'); showInfo(hi); };
  cv.onclick = e => { const i = at(...local(e)); if (i >= 0) { tip.classList.add('hidden'); hi = i; pick(P[i].level); } };
  cv.onkeydown = e => {
    if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); pick(P[hi].level, true); return; }
    if (!/^Arrow/.test(e.code)) return;
    const n = warNav(P, hi, e.code);
    e.preventDefault(); if (n == null) return;
    hi = n; AU.init(); AU.play('tick'); showInfo(hi); showTip(hi, cv.getBoundingClientRect());
  };
  const card = () => { const c = $('wtGlobe'); return c && c.isConnected ? c : null; };
  let last = 0, still = '';
  const loop = now => {
    if (!cv.isConnected) { tip.classList.add('hidden'); return; }
    raf = requestAnimationFrame(loop);
    if (!cv.offsetParent) return; // tab hidden
    const calm = TERM.reduced(), low = document.body.classList.contains('fx-low');
    if (now - last < (calm ? 120 : low ? 62 : 30)) return; // ~30 pictures a second are plenty for a map (15 on low graphics)
    const q = Math.min(2.5, (window.devicePixelRatio || 1) * uiK()), cw = cv.clientWidth, ch = cv.clientHeight, W = Math.round(cw * q), H = Math.round(ch * q);
    const h = hov >= 0 ? hov : hi, foc = document.activeElement === cv, key = [W, H, h, foc, SAVE.level, w.p.join()].join('|');
    if (calm && key === still) return; // reduced motion: a still map, redrawn only when something changed
    last = now; still = key;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    drawWarScene(cv.getContext('2d'), q, view(), seen, w, P, now / 1000, h, foc, calm);
    const c = card(); if (c) warCardGlobe(c, P[+c.dataset.i], seen.p[+c.dataset.i] >= 100, now / 1000, calm);
  };
  raf = requestAnimationFrame(loop);
  cv._stop = () => cancelAnimationFrame(raf);
}
function warRgba(hex, a) { const n = parseInt(hex.slice(1), 16); return 'rgba(' + (n >> 16) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')'; }
function warCheck(g, x, y, r) { g.strokeStyle = 'rgba(220,240,255,.9)'; g.lineWidth = Math.max(2, r * 0.32); g.lineCap = 'round'; g.beginPath(); g.moveTo(x - r * 0.7, y); g.lineTo(x - r * 0.15, y + r * 0.55); g.lineTo(x + r * 0.75, y - r * 0.5); g.stroke(); g.lineCap = 'butt'; }
function warSkull(g, x, y, r, col) { // a horned skull: the boss mark
  g.save(); g.translate(x, y); g.fillStyle = col;
  g.beginPath(); g.moveTo(-r * 0.55, -r * 0.55); g.quadraticCurveTo(-r * 1.05, -r * 0.9, -r * 0.95, -r * 1.35); g.quadraticCurveTo(-r * 0.6, -r * 0.95, -r * 0.25, -r * 0.8); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(r * 0.55, -r * 0.55); g.quadraticCurveTo(r * 1.05, -r * 0.9, r * 0.95, -r * 1.35); g.quadraticCurveTo(r * 0.6, -r * 0.95, r * 0.25, -r * 0.8); g.closePath(); g.fill();
  g.beginPath(); g.arc(0, -r * 0.1, r * 0.72, Math.PI * 0.85, Math.PI * 2.15); g.lineTo(r * 0.42, r * 0.75); g.lineTo(-r * 0.42, r * 0.75); g.closePath(); g.fill();
  g.fillStyle = '#2a0a06'; g.beginPath(); g.arc(-r * 0.28, -r * 0.08, r * 0.19, 0, TAU); g.arc(r * 0.28, -r * 0.08, r * 0.19, 0, TAU); g.fill();
  g.fillRect(-r * 0.05, r * 0.42, r * 0.1, r * 0.33); g.fillRect(-r * 0.25, r * 0.48, r * 0.08, r * 0.27); g.fillRect(r * 0.17, r * 0.48, r * 0.08, r * 0.27);
  g.restore();
}
function warShip(g, x, y, r) { // the Super Destroyer, side on
  g.save(); g.translate(x, y);
  g.fillStyle = '#9aa7b6'; g.strokeStyle = '#1a222c'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(-r * 1.2, -r * 0.18); g.lineTo(r * 0.7, -r * 0.3); g.lineTo(r * 1.25, 0); g.lineTo(r * 0.7, r * 0.3); g.lineTo(-r * 1.2, r * 0.24); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#c9d4e0'; g.fillRect(-r * 0.5, -r * 0.52, r * 0.6, r * 0.26);
  g.fillStyle = '#ffd23c'; g.fillRect(-r * 1.1, -r * 0.06, r * 1.6, r * 0.08);
  g.fillStyle = 'rgba(120,200,255,.9)'; g.beginPath(); g.arc(-r * 1.28, 0, r * 0.14, 0, TAU); g.fill();
  g.restore();
}
function warMix(hex, to, t) { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.round(v + (to - v) * t)); return 'rgb(' + c.join(',') + ')'; }
function warLock(g, x, y, r) {
  g.fillStyle = 'rgba(200,208,218,.85)'; g.strokeStyle = 'rgba(200,208,218,.85)'; g.lineWidth = Math.max(1.5, r * 0.28);
  g.fillRect(x - r * 0.75, y - r * 0.15, r * 1.5, r * 1.1);
  g.beginPath(); g.arc(x, y - r * 0.15, r * 0.48, Math.PI, 0); g.stroke();
}
/* small cog for a non-bug enemy faction (factionFor comes from another module, if present) */
function warFactionIcon(g, x, y, r, f) {
  g.save(); g.translate(x, y);
  if (f === 'coda') { g.fillStyle = '#c08cff'; g.strokeStyle = '#140a24'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, -r * 1.15); g.lineTo(r * 0.6, 0); g.lineTo(0, r * 1.15); g.lineTo(-r * 0.6, 0); g.closePath(); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, r * 0.22, 0, TAU); g.fill(); g.restore(); return; } // a Coda crystal
  if (f === 'bugs') { // a pair of mandibles
    g.strokeStyle = '#ff9a3a'; g.lineCap = 'round'; g.lineWidth = Math.max(2, r * 0.34);
    for (const k of [-1, 1]) { g.beginPath(); g.moveTo(k * r * 0.25, r * 0.95); g.quadraticCurveTo(k * r * 1.35, r * 0.35, k * r * 0.3, -r * 0.95); g.stroke(); g.beginPath(); g.moveTo(k * r * 0.72, -r * 0.05); g.lineTo(k * r * 0.25, r * 0.05); g.stroke(); }
    g.restore(); return;
  }
  g.fillStyle = '#ff6a3a'; g.strokeStyle = '#1a0c06'; g.lineWidth = 1.5;
  g.beginPath();
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, rr = k % 2 ? r * 0.72 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#1a0c06'; g.beginPath(); g.arc(0, 0, r * 0.32, 0, TAU); g.fill();
  g.restore();
}

/* ---------- results: the planet's liberation ---------- */
function warResHtml() {
  const r = G.warRes; if (!r) return '';
  const ev = [], front = WAR_PATHS[r.path] ? WAR_PATHS[r.path].front : 'Front';
  if (r.from < 100 && r.to >= 100) ev.push('<small class="up">✔ ' + (r.opened.length && !r.freed ? (r.opened.length > 1 ? r.opened.length + ' planets' : r.opened[0]) + ' open' : r.pathDone ? front + ' free' : 'Liberated') + '</small>');
  else if (r.to < 100) ev.push('<small class="down">Still held by the enemy</small>');
  return resLibBar({ id: 'warFill', cls: 'wm-res', k: r.name, sub: r.boss ? front + ' · boss world' : front + ' planet', from: r.from, to: r.to, gain: r.gain, ev });
}
function warResAnim(ms) { setTimeout(() => { const f = $('warFill'); if (!f) return; f.style.width = f.dataset.to + '%'; if (typeof resLibCount === 'function') resLibCount(f); }, ms); }
