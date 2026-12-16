/* ===================== sector war map: planets, lanes, liberation, defence events ===================== */
/* Each sector holds 6-9 planets joined by lanes (seeded by the sector number, so the layout never changes). Planet i of
   sector S is mission level warBase(S) + i, and indices follow the lanes outward from the landing planet (index 0), so
   world generation still comes from startMission(level) and later planets are later (harder) missions.
   SAVE.war = { s: sector, p: [liberation % per planet], a: [{ i, left }] defence events, n: missions played here }.
   p empty = a fresh sector (all 0); SAVE.war null = an old save, migrated from SAVE.lib and SAVE.best. */

const WAR_W = 1000, WAR_H = 400; // map units; the canvas letterboxes them
const WAR_DEF_LEFT = 3; // missions to answer a defence event
const WAR_ATK_CHANCE = 0.3;
const WAR_MEMO = new Map();
function warCount(s) { return 6 + ((mulberry32(s * 7331 + 0xa11e5)() * 4) | 0); }
const WAR_BASE = [0, 1];
function warBase(s) { // first mission level of sector s
  s = Math.max(1, s | 0);
  for (let k = WAR_BASE.length; k <= s; k++) WAR_BASE[k] = WAR_BASE[k - 1] + warCount(k - 1);
  return WAR_BASE[s];
}
function segCross(a, b, c, d) { // proper crossing of segments ab and cd
  const o = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
/* the planets of a sector: [{ i, x, y, level, adj }], index 0 = landing planet, indices in lane (BFS) order */
function warPlanets(s) {
  s = Math.max(1, s | 0);
  if (WAR_MEMO.has(s)) return WAR_MEMO.get(s);
  const r0 = mulberry32(s * 7331 + 0xa11e5), n = 6 + ((r0() * 4) | 0), rnd = mulberry32(s * 977 + 0x5ec7);
  const pts = [{ x: 70 + rnd() * 40, y: 140 + rnd() * 120 }];
  for (let tries = 0; pts.length < n && tries < 4000; tries++) {
    const minD = tries < 2500 ? 165 : 120;
    const q = { x: 90 + rnd() * (WAR_W - 160), y: 55 + rnd() * (WAR_H - 110) };
    if (q.x < pts[0].x + 80) continue;
    if (pts.every(p => Math.hypot(p.x - q.x, p.y - q.y) >= minD)) pts.push(q);
  }
  while (pts.length < n) pts.push({ x: 160 + pts.length * 90, y: 60 + (pts.length % 4) * 90 }); // never happens in practice
  const ord = pts.map((p, k) => k).sort((a, b) => pts[a].x - pts[b].x || a - b); // start is leftmost
  const lanes = [];
  for (let k = 1; k < ord.length; k++) { // each planet joins the nearest one to its left: a tree that grows rightward
    const a = ord[k]; let best = -1, bd = 1e9;
    for (let m = 0; m < k; m++) { const b = ord[m], d = Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y); if (d < bd) { bd = d; best = b; } }
    lanes.push([a, best]);
  }
  const has = (a, b) => lanes.some(l => (l[0] === a && l[1] === b) || (l[0] === b && l[1] === a));
  const pairs = [];
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) pairs.push([a, b, Math.hypot(pts[a].x - pts[b].x, pts[a].y - pts[b].y)]);
  pairs.sort((u, v) => u[2] - v[2]);
  let extra = 0;
  for (const [a, b, d] of pairs) { // a couple of loops so liberation can come from two sides
    if (extra >= 2 || d > 300) break;
    if (has(a, b) || rnd() < 0.4) continue;
    if (lanes.some(l => l[0] !== a && l[0] !== b && l[1] !== a && l[1] !== b && segCross(pts[a], pts[b], pts[l[0]], pts[l[1]]))) continue;
    lanes.push([a, b]); extra++;
  }
  // BFS from the landing planet; ties go left to right
  const adj0 = pts.map(() => []); for (const [a, b] of lanes) { adj0[a].push(b); adj0[b].push(a); }
  const depth = pts.map(() => -1), seq = []; depth[0] = 0;
  let front = [0];
  while (front.length) {
    front.sort((a, b) => pts[a].x - pts[b].x || a - b); seq.push(...front);
    const next = [];
    for (const a of front) for (const b of adj0[a]) if (depth[b] < 0) { depth[b] = depth[a] + 1; next.push(b); }
    front = next;
  }
  const idx = []; seq.forEach((old, k) => { idx[old] = k; });
  const base = warBase(s);
  const out = seq.map((old, k) => ({ i: k, x: Math.round(pts[old].x), y: Math.round(pts[old].y), level: base + k, depth: depth[old], adj: adj0[old].map(o => idx[o]).sort((a, b) => a - b) }));
  out.lanes = lanes.map(([a, b]) => [idx[a], idx[b]]);
  WAR_MEMO.set(s, out);
  return out;
}
/* name, biome and hazard of a planet come from its world (cached: genWorld is not free) */
const WAR_INFO = new Map();
function warInfo(level) {
  if (!WAR_INFO.has(level)) {
    const w = genWorld(level);
    WAR_INFO.set(level, { name: w.name, biome: w.pal.name, pal: w.pal, hazard: w.hazard });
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
  const fresh = w && w.s === sec && Array.isArray(w.p) && w.p.length === 0;
  if (!w || w.s !== sec || !Array.isArray(w.p) || (w.p.length !== P.length && !fresh)) {
    w = SAVE.war = { s: sec, p: warMigrate(P, w ? 0 : SAVE.lib || 0, w ? 1 : SAVE.best || 1), a: [], n: 0 };
  } else if (fresh) w.p = P.map(() => 0);
  w.a = (w.a || []).filter(e => e && P[e.i] && w.p[e.i] >= 100 && e.left > 0);
  if (!Array.isArray(w.tasks)) w.tasks = [];
  w.routes = w.routes || 0;
  // Once scouted, a route stays accessible even when a neighbouring defence falls.
  for (const pl of P) if (warOpen(w, P, pl.i)) w.routes |= 1 << pl.i;
  SAVE.lib = Math.min(99, warLib(w)); // the sector bar is the planet average
  return w;
}
/* an old save: missions below SAVE.best on this sector's planets count as liberated, then the old sector % is spread
   over the planets in lane order. Never frees the whole sector. */
function warMigrate(P, lib, best) {
  const p = P.map(pl => (pl.level < best ? 100 : 0));
  let want = Math.round(clamp(lib, 0, 99) / 100 * P.length * 100) - p.reduce((a, b) => a + b, 0);
  for (let i = 0; i < p.length && want > 0; i++) { const add = Math.min(100 - p[i], want); p[i] += add; want -= add; }
  if (p.every(v => v >= 100)) p[p.length - 1] = 50;
  return p;
}
function warOpen(w, P, i) { return i === 0 || !!(w.routes & (1 << i)) || w.p[i] > 0 || P[i].adj.some(j => w.p[j] >= 100); }
function warAtk(w, i) { return (w.a || []).find(e => e.i === i) || null; }
function warStateOf(w, P, i) { return w.p[i] >= 100 ? (warAtk(w, i) ? 'attack' : 'liberated') : warOpen(w, P, i) ? 'contested' : 'locked'; }
function warLib(w) { return w.p.length ? Math.floor(w.p.reduce((a, b) => a + b, 0) / w.p.length) : 0; }
function warGain(di, opt) { return 45 + 15 * clamp(di | 0, 0, 3) + (opt ? 10 : 0); } // Easy 3 wins a planet, Normal to Extreme 2
function warIndexOf(level, sec) { const P = warPlanets(sec || SAVE.sector || 1); const k = level - P[0].level; return k >= 0 && k < P.length ? k : -1; }
/* where to fight next: the most urgent defence, else an open planet (next to `near` if possible), else the first */
function warSuggest(near) {
  const w = warState(), P = warPlanets(w.s);
  if (w.a.length) return P[w.a.slice().sort((a, b) => a.left - b.left)[0].i].level;
  const open = P.filter(pl => warStateOf(w, P, pl.i) === 'contested');
  const nb = near != null && P[near] ? open.filter(pl => P[near].adj.includes(pl.i) || pl.i === near) : [];
  const pick = (nb.length ? nb : open).sort((a, b) => w.p[b.i] - w.p[a.i] || a.i - b.i)[0];
  return (pick || P[0]).level;
}
/* the briefing's selected mission must be a planet you can reach in this sector */
function warValidate() {
  if (G.daily) return false;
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
   rnd is injectable for tests. quit = an abandoned mission (counts as a loss, never starts a defence event). */
function warAfterMission(level, win, di, opt, rnd, quit) {
  rnd = rnd || Math.random;
  const w = warState(), P = warPlanets(w.s), k = warIndexOf(level, w.s), libBefore = warLib(w);
  const rep = { i: k, name: k >= 0 ? warInfo(level).name : '', from: k >= 0 ? w.p[k] : 0, to: 0, gain: 0, freed: false, opened: [], defended: false, lost: [], lostLevels: [], attack: null, libBefore };
  if (k < 0) { rep.libGain = 0; return rep; } // not a planet of this sector: no war change
  w.n = (w.n || 0) + 1;
  const held = w.p.filter(v => v >= 100).length;
  const wasOpen = P.map(pl => warOpen(w, P, pl.i));
  for (const e of w.a.slice()) { // defence deadlines tick down with every mission
    if (win && e.i === k) { rep.defended = true; w.a.splice(w.a.indexOf(e), 1); continue; }
    if (--e.left <= 0) { w.a.splice(w.a.indexOf(e), 1); w.p[e.i] = 50; rep.lost.push(warInfo(P[e.i].level).name); rep.lostLevels.push(P[e.i].level); }
  }
  if (rep.from < 100) w.p[k] = win ? Math.min(100, w.p[k] + warGain(di, opt)) : Math.max(0, w.p[k] - 10);
  rep.to = w.p[k]; rep.gain = rep.to - rep.from;
  if (rep.from < 100 && rep.to >= 100) for (const pl of P) if (!wasOpen[pl.i] && warOpen(w, P, pl.i)) rep.opened.push(warInfo(pl.level).name);
  rep.foothold = held * 2 < P.length && w.p.filter(v => v >= 100).length * 2 >= P.length;
  if (!w.a.length && w.p.every(v => v >= 100)) { // sector free: the next sector's war starts fresh
    rep.freed = true; SAVE.sector = (SAVE.sector || 1) + 1; SAVE.war = { s: SAVE.sector, p: [], a: [], n: 0 }; SAVE.lib = 0;
    rep.libGain = 100 - libBefore;
    frontReport(rep, level, win, quit);
    if (win) { SAVE.level = warPlanets(SAVE.sector)[0].level; SAVE.best = Math.max(SAVE.best, SAVE.level); }
    return rep;
  }
  if (!quit && !w.a.length && w.n >= 3) { // a defence event: a liberated planet on the front comes under attack
    const lib = P.filter(pl => w.p[pl.i] >= 100 && pl.i !== k);
    const front = lib.filter(pl => pl.adj.some(j => w.p[j] < 100));
    const pool = front.length ? front : lib;
    if (lib.length >= 2 && rnd() < WAR_ATK_CHANCE) { const t = pool[(rnd() * pool.length) | 0]; w.a.push({ i: t.i, left: WAR_DEF_LEFT }); rep.attack = { name: warInfo(t.level).name, left: WAR_DEF_LEFT, level: t.level }; }
  }
  SAVE.lib = Math.min(99, warLib(w)); rep.libGain = SAVE.lib - libBefore;
  if (win && rep.to >= 100) { SAVE.level = warSuggest(k); SAVE.best = Math.max(SAVE.best, SAVE.level); } // planet won (or defended): on to the next
  else if (warStateOf(w, P, warIndexOf(SAVE.level, w.s) < 0 ? 0 : warIndexOf(SAVE.level, w.s)) === 'locked' || warIndexOf(SAVE.level, w.s) < 0) SAVE.level = warSuggest(k);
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
  if (G.daily) return '';
  const w = warState(), P = warPlanets(w.s), k = warIndexOf(SAVE.level); if (k < 0) return '';
  const st = warStateOf(w, P, k), a = warAtk(w, k);
  return '<div class="lib wp" data-tip="100% liberation opens nearby routes"><span style="color:' + WAR_COL[st] + '">' + (st === 'attack' ? '⚠ ' : '') + WAR_WORD[st] + '</span><div class="lib-bar"><i style="width:' + w.p[k] + '%"></i></div><b>' + w.p[k] + '%</b></div>' +
    (a ? '<div class="wm-due">Defend within ' + a.left + ' mission' + (a.left > 1 ? 's' : '') + '</div>' : '');
}
function warAlertHtml() {
  if (G.daily) return '';
  const w = warState(), P = warPlanets(w.s);
  return frontOrdersHtml(w, warIndexOf(SAVE.level)) + w.a.map(e => { const pl = P[e.i], here = pl.level === SAVE.level;
    return '<button class="wm-alert' + (here ? ' here' : '') + '" data-lvl="' + pl.level + '" data-tip="Win here before the deadline or fall to 50%. Every completed campaign mission or penalised quit uses a turn.">⚠ <b>' + warInfo(pl.level).name.toUpperCase() + ' UNDER ATTACK · 50% if lost</b><span>' + e.left + ' mission' + (e.left > 1 ? 's' : '') + ' left</span><em>' + (here ? 'Selected' : 'Defend') + '</em></button>'; }).join('');
}
function warTabHtml() {
  const w = warState(), P = warPlanets(w.s), libN = P.filter(pl => w.p[pl.i] >= 100).length;
  const sw = (cls, t, tip) => '<span class="wm-key ' + cls + '" data-tip="' + tip + '"><i></i>' + t + '</span>';
  return '<div class="lo-head"><h3>Sector ' + w.s + '</h3><span class="wm-count">' + libN + '/' + P.length + ' liberated · ' + (libN * 2 < P.length ? 'Hold ' + Math.ceil(P.length / 2) + ' for a foothold' : 'Hold every world for sector ' + (w.s + 1)) + '</span></div>' +
    '<div class="wm-wrap"><canvas id="warMap" tabindex="0" aria-label="Sector war map. Arrow keys browse planets, Enter picks one."></canvas></div>' +
    '<div class="wm-legend">' + sw('k-lib', 'Liberated', 'Opens nearby routes') + sw('k-con', 'Contested', 'Win here to raise liberation') + sw('k-atk', 'Under attack', 'Win before the deadline to keep control') + sw('k-lock', 'Locked', 'Liberate a neighbour first') + sw('k-sup', 'Supply lane', 'Links liberated planets') +
    '<span class="wm-hint">← → Browse · Enter Select</span></div>' +
    '<div class="wm-info" id="wmInfo"></div>' + frontLastHtml();
}
function warTipText(w, P, i) {
  const pl = P[i], st = warStateOf(w, P, i), a = warAtk(w, i);
  const action = a ? 'Defend within ' + a.left + (a.left === 1 ? ' mission' : ' missions')
    : st === 'locked' ? 'Liberate a neighbour first' : st === 'liberated' ? 'No liberation gain' : 'Win to raise liberation';
  const medal = SAVE.medals && SAVE.medals[pl.level];
  return warInfo(pl.level).name + ' · ' + action + (medal ? ' · Best ' + medal : '');
}
function warInfoHtml(w, P, i) {
  const pl = P[i], inf = warInfo(pl.level), st = warStateOf(w, P, i), a = warAtk(w, i), f = warFaction(pl.level), sel = pl.level === SAVE.level && !G.daily;
  return '<div class="wm-card" style="--wc:' + WAR_COL[st] + '"><b>' + inf.name.toUpperCase() + '</b><span class="wm-st">' + WAR_WORD[st] + '</span>' +
    '<span>' + inf.biome + (inf.hazard ? ' · <i style="color:' + HAZARDS[inf.hazard].col + '">⚠ ' + HAZARDS[inf.hazard].name + '</i>' : '') + ' · Mission ' + pl.level + (f !== 'bugs' ? ' · ' + warFactionName(f) : '') + '</span>' +
    (st === 'locked' ? '<span class="wm-note">Liberate a neighbour first</span>' : '<div class="lib-bar"><i style="width:' + w.p[i] + '%"></i></div><span class="wm-pct">' + w.p[i] + '%</span>') +
    (a ? '<span class="wm-note r">Defend within ' + a.left + ' mission' + (a.left > 1 ? 's' : '') + '</span>' : '') +
    (sel ? '<em class="wm-sel">✔ Selected</em>' : st === 'locked' ? '' : '<button class="wm-go" data-lvl="' + pl.level + '">Select <kbd>Enter</kbd></button>') + (typeof opWarHtml === 'function' ? opWarHtml(pl.level) : '') + '</div>' + frontRoutes(w, P, i); // 06e: operation line
}
/* wires the tab, the planet column picker and the mission-tab alert; called from showStart */
function bindWar() {
  const w = warState(), P = warPlanets(w.s), cv = $('warMap');
  if (cv && cv._stop) cv._stop(); // re-bound on the same canvas (planet switch): stop the old draw loop first
  const pick = (lvl, viaKey) => {
    if (lvl === SAVE.level && !G.daily) return;
    if (!warPick(lvl)) { AU.init(); AU.play('err'); return; }
    AU.init(); AU.play('beep', 1); startMission(SAVE.level); showStart(true);
    if (viaKey) { const c = $('warMap'); if (c) c.focus(); }
  };
  for (const b of document.querySelectorAll('.wm-alert')) b.onclick = () => pick(+b.dataset.lvl);
  // the ◀ ▶ mission picker browses the open planets of this sector
  const open = P.filter(pl => warStateOf(w, P, pl.i) !== 'locked').map(pl => pl.level), cur = open.indexOf(SAVE.level);
  const mp = $('mPrev'), mn = $('mNext');
  if (mp && mn) {
    mp.disabled = G.daily ? false : cur <= 0; mn.disabled = G.daily ? false : cur < 0 || cur >= open.length - 1;
    if (G.daily) { mp.disabled = mn.disabled = true; }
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
  let hi = Math.max(0, warIndexOf(SAVE.level)), hov = -1, raf = 0;
  const info = $('wmInfo');
  const showInfo = i => {
    if (info) info.innerHTML = warInfoHtml(w, P, i); const g = info && info.querySelector('.wm-go:not(.wm-op)'); if (g) g.onclick = () => pick(+g.dataset.lvl);
    const og = info && info.querySelector('.wm-op'); // 06e: start an operation on this planet
    if (og) og.onclick = () => { AU.init(); if (!opBegin(+og.dataset.lvl)) { AU.play('err'); return; } AU.play('done'); startMission(SAVE.level); G.briefTab = 'mission'; showStart(); };
  };
  showInfo(hi);
  refresh = () => showInfo(hi);
  let tip = $('wmtip'); if (!tip) { tip = document.createElement('div'); tip.id = 'wmtip'; tip.className = 'hidden'; document.body.appendChild(tip); }
  const view = () => { // Reserve space below the last row for two-line labels.
    const cw = cv.clientWidth || 600, ch = cv.clientHeight || 300, s = Math.min(cw / WAR_W, (ch - 22) / WAR_H);
    const sx = Math.min(cw / WAR_W, s * 1.4);
    return { s, sx, ox: (cw - WAR_W * sx) / 2, oy: (ch - 22 - WAR_H * s) / 2, cw, ch };
  };
  const at = (mx, my) => { const v = view(); let best = -1, bd = 1e9; for (const pl of P) { const d = Math.hypot(v.ox + pl.x * v.sx - mx, v.oy + pl.y * v.s - my); if (d < bd) { bd = d; best = pl.i; } } return bd < Math.max(22, 34 * v.s) ? best : -1; };
  const showTip = (i, r) => {
    tip.textContent = warTipText(w, P, i); tip.style.borderLeftColor = WAR_COL[warStateOf(w, P, i)]; tip.classList.remove('hidden');
    const v = view(), px = r.left + v.ox + P[i].x * v.sx, py = r.top + v.oy + P[i].y * v.s, tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = clamp(px + 26, 8, innerWidth - tw - 8) + 'px'; tip.style.top = clamp(py - th / 2, 8, innerHeight - th - 8) + 'px';
  };
  cv.onfocus = () => showTip(hi, cv.getBoundingClientRect());
  cv.onblur = () => tip.classList.add('hidden');
  cv.onmousemove = e => {
    const r = cv.getBoundingClientRect(), i = at(e.clientX - r.left, e.clientY - r.top);
    cv.style.cursor = i >= 0 && warStateOf(w, P, i) !== 'locked' ? 'pointer' : 'default';
    if (i !== hov) { hov = i; if (i >= 0) showInfo(i); else showInfo(hi); }
    if (i < 0) { tip.classList.add('hidden'); return; }
    showTip(i, r);
  };
  cv.onmouseleave = () => { hov = -1; tip.classList.add('hidden'); showInfo(hi); };
  cv.onclick = e => { const r = cv.getBoundingClientRect(), i = at(e.clientX - r.left, e.clientY - r.top); if (i >= 0) { tip.classList.add('hidden'); hi = i; pick(P[i].level); } };
  cv.onkeydown = e => {
    const order = P.slice().sort((a, b) => a.x - b.x || a.y - b.y).map(pl => pl.i), o = order.indexOf(hi);
    if (e.code === 'ArrowRight' || e.code === 'ArrowDown') hi = order[Math.min(order.length - 1, o + 1)];
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') hi = order[Math.max(0, o - 1)];
    else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); pick(P[hi].level, true); return; }
    else return;
    e.preventDefault(); AU.init(); AU.play('tick'); showInfo(hi); showTip(hi, cv.getBoundingClientRect());
  };
  const stars = []; { const r = mulberry32(w.s * 31 + 7); for (let i = 0; i < 140; i++) stars.push([r(), r(), 0.4 + r() * 1.2, r() * TAU]); }
  const loop = now => {
    if (!cv.isConnected) { tip.classList.add('hidden'); return; }
    raf = requestAnimationFrame(loop);
    if (!cv.offsetParent) return; // tab hidden
    const dpr = Math.min(2, window.devicePixelRatio || 1), cw = cv.clientWidth, ch = cv.clientHeight;
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) { cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); }
    drawWarMap(cv.getContext('2d'), dpr, view(), w, P, now / 1000, stars, hov >= 0 ? hov : hi, document.activeElement === cv);
  };
  raf = requestAnimationFrame(loop);
  cv._stop = () => cancelAnimationFrame(raf);
}
function drawWarMap(g, dpr, v, w, P, t, stars, hi, focus) {
  const { s, ox, oy, cw, ch } = v, X = pl => ox + pl.x * v.sx, Y = pl => oy + pl.y * s, R = Math.max(10, 19 * s);
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
  const bg = g.createRadialGradient(cw * 0.3, ch * 0.4, 10, cw * 0.5, ch * 0.5, cw * 0.8); bg.addColorStop(0, '#0e1a2e'); bg.addColorStop(1, '#05080f');
  g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
  for (const st of stars) { g.globalAlpha = 0.25 + 0.3 * Math.sin(t * 1.3 + st[3]); g.fillStyle = '#dfe8ff'; g.fillRect(st[0] * cw, st[1] * ch, st[2], st[2]); }
  g.globalAlpha = 1;
  // faint territory glow around liberated planets
  for (const pl of P) if (w.p[pl.i] >= 100) { const gr = g.createRadialGradient(X(pl), Y(pl), R, X(pl), Y(pl), R * 5); gr.addColorStop(0, 'rgba(79,195,255,.14)'); gr.addColorStop(1, 'rgba(79,195,255,0)'); g.fillStyle = gr; g.fillRect(X(pl) - R * 5, Y(pl) - R * 5, R * 10, R * 10); }
  // lanes
  for (const [a, b] of P.lanes) {
    const A = P[a], B = P[b], la = w.p[a] >= 100, lb = w.p[b] >= 100, sa = warStateOf(w, P, a), sb = warStateOf(w, P, b);
    g.beginPath(); g.moveTo(X(A), Y(A)); g.lineTo(X(B), Y(B));
    if (la && lb) { g.setLineDash([]); g.strokeStyle = 'rgba(79,195,255,.7)'; g.lineWidth = 2.5; }
    else if (la || lb) { g.setLineDash([7, 6]); g.lineDashOffset = -t * 14; g.strokeStyle = 'rgba(255,210,60,.65)'; g.lineWidth = 2; }
    else if (sa !== 'locked' && sb !== 'locked') { g.setLineDash([4, 6]); g.strokeStyle = 'rgba(255,210,60,.35)'; g.lineWidth = 1.5; }
    else { g.setLineDash([2, 7]); g.strokeStyle = 'rgba(140,150,165,.3)'; g.lineWidth = 1.2; }
    g.stroke(); g.setLineDash([]); g.lineDashOffset = 0;
    if (la && lb) { // supply convoys travel the lane
      const f = (t * 0.25 + (a * 0.37 + b * 0.61)) % 1; g.fillStyle = '#bfe9ff'; g.beginPath(); g.arc(lerp(X(A), X(B), f), lerp(Y(A), Y(B), f), 2, 0, TAU); g.fill();
    }
  }
  // planets
  g.textAlign = 'center';
  for (const pl of P) {
    const i = pl.i, x = X(pl), y = Y(pl), st = warStateOf(w, P, i), inf = warInfo(pl.level), col = WAR_COL[st], sel = pl.level === SAVE.level && !G.daily;
    if (st === 'attack') { const k = (t * 1.2) % 1; g.strokeStyle = 'rgba(255,74,58,' + (1 - k) * 0.8 + ')'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, R * (1.3 + k * 1.4), 0, TAU); g.stroke(); }
    // sphere in the biome colours
    const sg = g.createRadialGradient(x - R * 0.4, y - R * 0.4, R * 0.1, x, y, R);
    sg.addColorStop(0, warMix(inf.pal.ground, 255, 0.35)); sg.addColorStop(0.6, inf.pal.ground); sg.addColorStop(1, warMix(inf.pal.ground, 0, 0.65));
    g.globalAlpha = st === 'locked' ? 0.35 : 1; g.fillStyle = sg; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
    g.globalAlpha = 1;
    // liberation ring: track + arc
    g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(x, y, R + 4, 0, TAU); g.stroke();
    if (st !== 'locked') { g.strokeStyle = col; g.beginPath(); g.arc(x, y, R + 4, -Math.PI / 2, -Math.PI / 2 + TAU * w.p[i] / 100); g.stroke(); }
    else { g.strokeStyle = 'rgba(140,150,165,.5)'; g.lineWidth = 1.5; g.setLineDash([3, 3]); g.beginPath(); g.arc(x, y, R + 4, 0, TAU); g.stroke(); g.setLineDash([]); warLock(g, x, y, R * 0.5); }
    if (sel) { // drop reticle on the planet you deploy to
      g.save(); g.translate(x, y); g.rotate(t * 0.6); g.strokeStyle = '#ffd23c'; g.lineWidth = 2;
      for (let k = 0; k < 4; k++) { g.rotate(TAU / 4); g.beginPath(); g.arc(0, 0, R + 10, -0.45, 0.45); g.stroke(); }
      g.restore();
    }
    if (i === hi && (focus || !sel)) { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); g.arc(x, y, R + 15, 0, TAU); g.stroke(); g.setLineDash([]); }
    if (warFaction(pl.level) !== 'bugs') warFactionIcon(g, x + R * 0.95, y - R * 0.95, Math.max(5, R * 0.42), warFaction(pl.level));
    // labels
    const fs = Math.max(12, Math.round(15 * Math.min(1.25, s * 1.2)));
    g.font = '700 ' + fs + 'px "Barlow Condensed", sans-serif';
    g.fillStyle = st === 'locked' ? 'rgba(160,168,180,.55)' : '#eef2f6';
    g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 3; g.lineJoin = 'round';
    // On short displays the two-line label would cross the lower edge.
    const ny = y + R + 9 + 2 * fs > ch ? y - R - 10 - fs : y + R + 8 + fs; g.strokeText(inf.name.toUpperCase(), x, ny); g.fillText(inf.name.toUpperCase(), x, ny);
    g.font = '600 ' + (fs - 2) + 'px "Barlow Condensed", sans-serif';
    const sub = st === 'locked' ? 'LOCKED' : st === 'attack' ? '⚠ ' + warAtk(w, i).left + ' LEFT' : w.p[i] + '%';
    g.fillStyle = st === 'locked' ? 'rgba(140,150,165,.55)' : col; g.strokeText(sub, x, ny + fs - 1); g.fillText(sub, x, ny + fs - 1);
    if (typeof opWarMark === 'function') opWarMark(g, pl, x, y, R, fs); // 06e: running operation tag
    if (i === 0) { g.font = '600 ' + (fs - 3) + 'px "Barlow Condensed", sans-serif'; g.fillStyle = 'rgba(160,190,230,.6)'; g.fillText('LANDING', x, y - R - 9); }
  }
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
  g.fillStyle = '#ff6a3a'; g.strokeStyle = '#1a0c06'; g.lineWidth = 1.5;
  g.beginPath();
  for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, rr = k % 2 ? r * 0.72 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#1a0c06'; g.beginPath(); g.arc(0, 0, r * 0.32, 0, TAU); g.fill();
  g.restore();
}

/* ---------- results: the planet's liberation ---------- */
function warResHtml() {
  const r = G.warRes; if (!r || G.daily) return '';
  const ev = [];
  if (r.freed) ev.push('<small class="up">Sector liberated' + (SAVE.sector === 2 ? ' · Pearl trim unlocked' : '') + '</small>');
  else if (r.from < 100 && r.to >= 100) ev.push('<small class="up">Planet liberated' + (r.opened.length ? ' · Routes to ' + r.opened.join(', ') : '') + '</small>');
  if (r.foothold) ev.push('<small class="up">Foothold secured · half the sector held</small>');
  if (r.defended) ev.push('<small class="up">Defence held</small>');
  for (const n of r.lost) ev.push('<small class="down">' + n + ' contested</small>');
  if (r.attack) ev.push('<small class="down">⚠ ' + r.attack.name + ' · Defend within ' + r.attack.left + ' missions</small>');
  return '<div class="res-bar wm-res"><div><span>' + r.name + '</span><b class="' + (r.gain > 0 ? 'up' : r.gain < 0 ? 'down' : '') + '">' + (r.gain >= 0 ? '+' : '') + r.gain + '%</b></div><div class="lib-bar"><i id="warFill" style="width:' + r.from + '%" data-to="' + r.to + '"></i></div>' + (ev.length ? ev.join('') : '<small>' + r.to + '%</small>') + '</div>';
}
function warResAnim(ms) { setTimeout(() => { const f = $('warFill'); if (f) f.style.width = f.dataset.to + '%'; }, ms); }
