/* ===================== campaign war map: two liberation paths, one per faction, each ending in a boss world =====================
   Each sector (campaign) holds two paths of CAMP_N planets (04f): the Swarm path on odd mission levels and the Tithe path on
   even ones, so planet k of path f in sector S is mission level warBase(S) + 2k + f, and later planets are later (harder)
   missions; world generation still comes from startMission(level). The last planet of each path is a boss world (main
   objective 'boss': kill the faction's colossus, 04i). One win liberates a planet and opens the next one on its path; a
   loss changes nothing. The Tithe path opens once the first Swarm world is free. Both bosses down = the sector is free and
   the next campaign starts (SAVE.sector + 1).
   SAVE.war = { v: 2, s: sector, p: [0 or 100 per planet, index = path * CAMP_N + step], n: missions played here }.
   p empty = a fresh sector; SAVE.war null or without v 2 = an old save, migrated from SAVE.best. */

const WAR_W = 1000; // map units across; warView (10b-warscene) fits them to the window
const WAR_PATHS = [ // path 0 = Swarm (top), path 1 = Tithe (bottom)
  { f: 'bugs', name: 'Swarm', front: 'Swarm front', y: 112, col: '#ff9a3a' },
  { f: 'tithe', name: 'Tithe', front: 'Tithe front', y: 298, col: '#ff5a48' },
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
      main: w.sabotage ? 'sabotage' : w.main, tod: w.tod, hour: w.hour, weather: w.weather, nests: w.nests.length, goals: warGoals(w) });
    if (WAR_INFO.size > 40) WAR_INFO.delete(WAR_INFO.keys().next().value);
  }
  return WAR_INFO.get(level);
}
/* what a mission asks for, as [OBJ_ICON key, short name]: the main objective, the nests that must go, an unusual extraction */
const WAR_MAIN = { uplink: ['uplink', '3 uplinks'], cells: ['relay', 'Warden relay'], alpha: ['cantor', 'The Cantor'], evac: ['evac', 'Evacuation'], demo: ['heart', 'Brood heart'], blitz: ['blitz', 'Blitz'], erad: ['camp', 'Eradication'],
  sabotage: ['relay', 'Sabotage'], convoy: ['convoy', 'Hauler escort'], drill: ['drill', 'Drill defence'], heist: ['heist', 'Vault heist'], skygun: ['skygun', 'Sky gun'] };
const WAR_EXIT = { waveoff: 'Two pads', flak: 'Flak at the pad', laststand: 'Last stand', burn: 'Outrun the fire', wounded: 'Damaged shuttle' };
function warGoals(w) {
  const n = nestNeed(w), out = [w.main === 'boss' && w.colo ? [w.colo.kind, bossName(w)] : WAR_MAIN[w.sabotage ? 'sabotage' : w.main] || WAR_MAIN.uplink];
  if (n) out.push([w.faction === MACH_ID ? 'fab' : w.faction === CODA_ID ? 'spire' : 'nest', n + ' ' + nestWord(w, n).toLowerCase()]);
  if (WAR_EXIT[w.exit]) out.push(['extract', WAR_EXIT[w.exit]]);
  return out;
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
  w.a = []; w.tasks = []; // defence events and planet orders are gone (12-campaign still reads tasks)
  SAVE.lib = Math.min(99, warLib(w)); // the sector bar: the share of liberated planets
  return w;
}
/* an old save: planets below SAVE.best count as liberated (never a boss world, so a sector is never freed by a migration) */
function warMigrate(P, best) { return P.map(pl => (pl.level < best && !pl.boss ? 100 : 0)); }
function warOpen(w, P, i) { return DEV || i === 0 || w.p[i] >= 100 || P[i].adj.some(j => j < i && w.p[j] >= 100); }
function warStateOf(w, P, i) { return w.p[i] >= 100 ? 'liberated' : warOpen(w, P, i) ? 'contested' : 'locked'; }
function warLib(w) { return w.p.length ? Math.floor(w.p.filter(v => v >= 100).length * 100 / w.p.length) : 0; }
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

/* arrow keys on the map: left/right along a front, up/down to the other front, always to a world you can reach; null = no move */
function warNav(w, P, i, code) {
  const pl = P[i]; if (!pl) return null;
  const ok = j => warStateOf(w, P, j) !== 'locked', row = P.filter(q => q.path === pl.path && ok(q.i)), at = row.indexOf(pl);
  if (code === 'ArrowRight' || code === 'ArrowLeft') { const q = row[at + (code === 'ArrowRight' ? 1 : -1)]; return q ? q.i : null; }
  if ((code === 'ArrowDown') !== (pl.path === 0)) return null;
  const other = P.filter(q => q.path !== pl.path && ok(q.i)).sort((a, b) => Math.abs(a.k - pl.k) - Math.abs(b.k - pl.k))[0];
  return other ? other.i : null;
}

/* ---------- map marks ---------- */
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
function warLock(g, x, y, r) {
  g.fillStyle = 'rgba(200,208,218,.85)'; g.strokeStyle = 'rgba(200,208,218,.85)'; g.lineWidth = Math.max(1.5, r * 0.28);
  g.fillRect(x - r * 0.75, y - r * 0.15, r * 1.5, r * 1.1);
  g.beginPath(); g.arc(x, y - r * 0.15, r * 0.48, Math.PI, 0); g.stroke();
}
/* an enemy's sign: mandibles for the Swarm, a cog for the Tithe, a crystal for the Coda */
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
