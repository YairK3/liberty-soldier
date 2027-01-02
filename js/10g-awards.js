/* ===================== silent milestones and the rank insignia =====================
   AW_LIST: counters with three goals each. Reaching a goal pays samples; nothing about it is shown (the payout is part of the samples
   on the results screen) and the count of goals reached unlocks two armour trims (SUIT_TRIMS.aw in 01-core).
   Save: SAVE.aw = { n: { counter: total }, t: { id: goals reached 0..3 }, s: [stratagem ids called at least once], title: unused,
     rec: { level: [best win time s, most kills in a win, won without dying 0/1, best medal on Easy, Normal, Hard, Extreme (0..3)] } }
   (sanitised in 01-core; null = a save from before this file: awardsInit fills the counters from what the save proves and marks
   the goals they reach as done WITHOUT pay).
   During a mission the hooks add to AW.run (awTick / awKill, one line each at the event); awardsAfterMission (endMission) and
   awardsQuit (quitPenalty) bank it. A counter is either a key of SAVE.aw.n or a function in AW_FN that reads another part of the save.
   For other screens: awardsAfterMission(win) → G.awards (what it paid) and G.newBest (fastest win here), awTierCount(),
   rankInsignia(rank, prestige, size), rankBand(rank). */
const AW_PAY = [1, 2, 4]; // common samples per goal; `r` adds that many rare to the third
const awWpnK = ids => ids.reduce((s, id) => s + ((SAVE.wpn && SAVE.wpn[id] && SAVE.wpn[id].k) || 0), 0);
/* counters read from other parts of the save */
const AW_FN = {
  gold: () => { const L = new Set(Object.keys(SAVE.medals || {}).filter(k => SAVE.medals[k] === 'gold')), R = (SAVE.aw && SAVE.aw.rec) || {}; for (const k in R) if (R[k].slice(3).includes(3)) L.add(k); return L.size; }, // different missions
  best: () => (SAVE.pb && SAVE.pb.kills) || 0, // the one-mission records live in SAVE.pb (10g-stats)
  elite: () => Object.keys(SAVE.elite || {}).length, prest: () => SAVE.prestige || 0, seen: () => (SAVE.aw && SAVE.aw.s.length) || 0,
  wrifle: () => awWpnK(['rifle']), wshot: () => awWpnK(['shotgun']), wsmg: () => awWpnK(['smg']), wdmr: () => awWpnK(['dmr']),
};
/* id, goals, rare on the third goal, nopay, counter (default: the id). walk counts metres */
const AW_LIST = [
  ['swarm', [300, 2000, 8000]], ['tithe', [200, 1200, 5000]], ['heavy', [25, 150, 600], 1],
  ['hole', [25, 120, 500]], ['weak', [20, 120, 500]], ['best', [100, 175, 300]],
  ['td', [10, 60, 250]], ['ambush', [25, 150, 600]], ['call', [5, 30, 120]],
  ['quiet', [3, 15, 60]], ['strat', [40, 300, 1200]], ['strike', [75, 600, 2500]],
  ['ally', [50, 400, 1500]], ['ride', [25, 200, 800]], ['seen', [10, 20, 32], 1],
  ['cache', [15, 80, 300]], ['poi', [5, 30, 120]], ['out', [5, 30, 120]],
  ['opt', [3, 15, 60]], ['common', [50, 300, 1200]], ['rare', [5, 40, 150]],
  ['walk', [10000, 75000, 300000]], ['clean', [3, 15, 60], 1], ['stim', [20, 120, 500]],
  ['last', [1, 5, 20]], ['civ', [20, 80, 250]], ['fall', [10, 50, 200], 0, 1],
  ['win', [5, 30, 120]], ['sector', [1, 3, 8], 1], ['gold', [1, 6, 12], 1],
  ['hard', [3, 15, 60], 1], ['ext', [1, 8, 30], 1], ['elite', [1, 3, 8], 1],
  ['prest', [1, 3, 10], 1], ['hive', [2, 10, 40]], ['ash', [2, 10, 40]],
  ['frost', [2, 10, 40]], ['cantor', [1, 5, 20]], ['worm', [1, 3, 8], 1],
  ['esch', [1, 3, 8], 1], ['rifle', [150, 800, 3000], 0, 0, 'wrifle'], ['shotgun', [150, 800, 3000], 0, 0, 'wshot'],
  ['smg', [150, 800, 3000], 0, 0, 'wsmg'], ['dmr', [150, 800, 3000], 0, 0, 'wdmr'], ['side', [40, 250, 1000]],
  ['supp', [100, 800, 3000]], ['nade', [40, 300, 1200]], ['fist', [20, 120, 500]],
].map(a => ({ id: a[0], goals: a[1], r: a[2] || 0, nopay: !!a[3], key: a[4] || a[0] }));
const AW = { run: {} }; // run = this mission's counts

const awFresh = () => ({ n: {}, t: {}, s: [], title: '', rec: {} });
/* a save without SAVE.aw: fill in what it can prove. Everything already reached counts as earned but pays nothing. */
function awardsInit() {
  if (SAVE.aw) return SAVE.aw;
  const a = SAVE.aw = awFresh(), n = a.n, M = SAVE.medals || {}, lv = Object.keys(M).map(Number);
  const tithe = lv.filter(l => campPath(l)).length, share = lv.length ? 1 - tithe / lv.length : SAVE.best > 1 ? 0.5 : 1; // kills were never split by faction: go by the planets won
  n.swarm = Math.round((SAVE.kills || 0) * share); n.tithe = (SAVE.kills || 0) - n.swarm;
  n.win = SAVE.wins || 0; n.fall = SAVE.deaths || 0; n.clean = lv.filter(l => M[l] === 'gold').length; // a gold medal means no deaths
  for (const l of lv) { const k = PALETTES[(l - 1) % PALETTES.length].deco; n[k] = (n[k] || 0) + 1; }
  n.sector = Math.max(0, (SAVE.sector || 1) - 1);
  const p = SAVE.war && SAVE.war.v === 2 && SAVE.war.s === SAVE.sector ? SAVE.war.p : [];
  n.worm = n.sector + (p[CAMP_N - 1] >= 100 ? 1 : 0); n.esch = n.sector + (p[CAMP_N * 2 - 1] >= 100 ? 1 : 0);
  n.common = SAVE.samples.c; n.rare = SAVE.samples.r; // at least what is banked plus what was spent
  const spent = c => { if (c) { n.common += c.c || 0; n.rare += c.r || 0; } };
  if (!DEV) { for (const id of SAVE.unlocked || []) spent(UNLOCK_COST[id]); for (const id in SAVE.ship) for (let i = 0; i < SAVE.ship[id]; i++) spent(SHIP_TIER_COST[i]); }
  awGrant(false);
  return a;
}
/* ---------- counting ---------- */
const awOn = () => !(G.tut || G.range || G.arcade || G.daily || G.settled);
const awRaw = key => AW_FN[key] ? AW_FN[key]() : (SAVE.aw && SAVE.aw.n[key]) || 0;
const awVal = d => awRaw(d.key);
const awTier = id => (SAVE.aw && SAVE.aw.t[id]) || 0;
function awTierCount() { let n = 0; for (const d of AW_LIST) n += awTier(d.id); return n; }
/* from startMission: a new mission starts counting at zero */
function awardsStart() { awardsInit(); AW.run = {}; G.awards = null; G.newBest = false; }
/* one event: called from the game code at the moment it happens */
function awTick(key, n = 1) { if (awOn()) AW.run[key] = (AW.run[key] || 0) + n; }
/* every enemy that dies (from damageAlien, before the primary's own bookkeeping clears G.attB) */
function awKill(a, kind, weak, quiet) {
  if (a.tut || a.rangeDummy || !awOn()) return;
  awTick(a.d.mach ? 'tithe' : 'swarm');
  const src = G.blastSrc || '';
  if (G.ally) { if (!quiet && src !== 'a meteor') awTick('ally'); return; } // quiet = a fire whirl or a geyser did it
  if (tdHeavy(a) || a.type === 'spewer') awTick('heavy');
  if (G.tdQuiet) { awTick('td'); awTick('fist'); return; }
  if (weak) awTick('weak'); else if (kind === 'crit') awTick('ambush');
  const p = G.player;
  if (G.awArea || /stratagem|orbital|gas explosion|a mine|Sunder/.test(src)) awTick('strike');
  else if (/^your [A-Z]/.test(src)) awTick('nade');
  else if (quiet || /blowing up|crash|charge$|tower$/.test(src)) return; // burning, wrecks: nobody's weapon
  else if (p.mech || p.car || p.emp) awTick('ride');
  else if (p.swing === 0.2 && !src) awTick('fist'); // set by meleeAttack this very step
  else if (!G.attB) awTick(p.cur === 2 ? 'side' : p.cur === 1 ? 'supp' : 'prim');
}
function awCalled(id) { awTick('strat'); if (!awOn()) return; awardsInit(); if (SAVE.aw.s.length < 60 && !SAVE.aw.s.includes(id)) SAVE.aw.s.push(id); }
/* ---------- banking ---------- */
function awBank() {
  const a = awardsInit(), r = AW.run, E = G.world && G.world.evac;
  r.td = G.takedowns || r.td || 0; r.call = G.interruptions || 0; r.quiet = (G.quietObjectives || 0) + Number(!!G.quietOptional);
  r.poi = G.poiDone || 0; r.out = G.outDone || 0; r.opt = G.optDone ? 1 : 0; r.fall = G.deaths || 0; r.civ = (E && E.saved) || 0;
  for (const k in r) if (r[k] && k !== 'prim') a.n[k] = Math.round((a.n[k] || 0) + r[k]);
  AW.run = {};
}
/* marks every goal the counters have reached; pay = false only for the backfill of an old save */
function awGrant(pay) {
  const a = SAVE.aw, out = [];
  for (const d of AW_LIST) {
    const v = awVal(d);
    for (let t = awTier(d.id); t < 3 && v >= d.goals[t]; t++) {
      a.t[d.id] = t + 1;
      if (!pay) continue;
      const w = awPay(d, t);
      SAVE.samples.c += w.c; SAVE.samples.r += w.r;
      out.push({ id: d.id + (t + 1), pay: w });
    }
  }
  return out;
}
const awPay = (d, t) => d.nopay ? { c: 0, r: 0 } : { c: AW_PAY[t], r: t === 2 ? d.r : 0 };
/* endMission, once, before the save is written */
function awardsAfterMission(win) {
  if (G.range || G.arcade || G.tut || G.daily) { G.awards = []; return G.awards; }
  if (AW.done === G.world) return G.awards || []; // once per drop
  AW.done = G.world;
  awBank();
  const a = SAVE.aw, n = a.n, up = k => { n[k] = (n[k] || 0) + 1; };
  if (win) {
    up('win'); up(G.world.pal.deco);
    if (!G.deaths) up('clean');
    if (G.departed || (G.deaths > 0 && G.lives === 0)) up('last');
    if (G.diffIdx >= 2) up('hard');
    if (G.diffIdx >= 3) up('ext');
    if (G.libDone) up('sector');
    if (G.earn) { n.common = (n.common || 0) + G.earn.c; n.rare = (n.rare || 0) + G.earn.r; }
    const r = a.rec[G.level] || [0, 0, 0, 0, 0, 0, 0], tm = Math.max(1, Math.floor(G.clock || 0));
    G.newBest = r[0] > 0 && tm < r[0]; // a first win sets the record, it doesn't beat one
    r[0] = r[0] ? Math.min(r[0], tm) : tm; r[1] = Math.max(r[1], G.kills); if (!G.deaths) r[2] = 1;
    r[3 + G.diffIdx] = Math.max(r[3 + G.diffIdx], AW_MED[G.medal] || 0);
    a.rec[G.level] = r;
  }
  G.awards = awGrant(true);
  return G.awards;
}
/* restarting or abandoning keeps what was counted (from quitPenalty) */
function awardsQuit() {
  if (!awOn() || AW.done === G.world || !SAVE.aw || !Object.keys(AW.run).length) return;
  AW.done = G.world; awBank(); awGrant(true); saveGame();
}
const AW_MED = { bronze: 1, silver: 2, gold: 3 };

/* ---------- veteran rank: bands and insignia ---------- */
const RANK_BANDS = [
  { r: 1, name: 'Recruit', c: '#8792a4', d: '#3a4351' }, { r: 5, name: 'Trooper', c: '#cf8648', d: '#5e371a' }, { r: 9, name: 'Sergeant', c: '#c6d3e2', d: '#48566a' },
  { r: 13, name: 'Lieutenant', c: '#54b9f0', d: '#174d70' }, { r: 17, name: 'Commander', c: '#f5b82e', d: '#6d4c0b' }, { r: 20, name: 'Oathbearer', c: '#ffd76a', d: '#8a2f1c' },
];
function rankBand(rank) { let b = RANK_BANDS[0]; for (const x of RANK_BANDS) if (rank >= x.r) b = x; return b; }
/* a plate per band with one chevron per step inside it; wings from Lieutenant, a star at the top; prestige stars along the foot */
function rankInsignia(rank, prestige, size) {
  const b = rankBand(rank), i = RANK_BANDS.indexOf(b), step = rank - b.r + 1, top = i === 5, id = 'ri' + rank + '-' + (AW.uid = (AW.uid || 0) + 1);
  let s = '<svg class="rk-ins" viewBox="0 0 48 48" width="' + (size || 48) + '" height="' + (size || 48) + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + b.name + ', rank ' + rank + '">' +
    '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + b.d + '"/><stop offset="1" stop-color="#0b0e13"/></linearGradient></defs>';
  if (i >= 3) s += '<path d="M9 13L0 9L3 17L0 18L4 24L2 25L9 33ZM39 13L48 9L45 17L48 18L44 24L46 25L39 33Z" fill="' + b.c + '" stroke="#0a0c0f" stroke-width="1.4" stroke-linejoin="round"/>';
  s += '<path d="M24 1.5L40 7.5V27C40 36 33 42 24 46.5C15 42 8 36 8 27V7.5Z" fill="url(#' + id + ')" stroke="' + b.c + '" stroke-width="2.4" stroke-linejoin="round"/>';
  const starD = (x, y, r) => { let d = ''; for (let k = 0; k < 10; k++) { const a = Math.PI * k / 5 - Math.PI / 2, q = k % 2 ? r * 0.44 : r; d += (k ? 'L' : 'M') + (x + Math.cos(a) * q).toFixed(1) + ' ' + (y + Math.sin(a) * q).toFixed(1); } return d + 'Z'; };
  if (top) s += '<path d="' + starD(24, 21, 13) + '" fill="' + b.c + '"/><path d="' + starD(24, 21, 5.5) + '" fill="#8a2f1c"/>';
  else {
    const y0 = i >= 4 ? 20 : 13; if (i >= 4) s += '<path d="' + starD(24, 12, 6.5) + '" fill="' + b.c + '"/>';
    for (let k = 0; k < step; k++) { const y = y0 + k * 6.2; s += '<path d="M14 ' + (y + 5) + 'L24 ' + y + 'L34 ' + (y + 5) + 'V' + (y + 8.6) + 'L24 ' + (y + 3.6) + 'L14 ' + (y + 8.6) + 'Z" fill="' + b.c + '"/>'; }
  }
  const n = Math.min(5, prestige | 0);
  for (let k = 0; k < n; k++) s += '<path d="' + starD(24 + (k - (n - 1) / 2) * 7.6, 41, 4.6) + '" fill="#fff" stroke="#0a0c0f" stroke-width="1.2"/>';
  return s + '</svg>';
}
awardsInit();
