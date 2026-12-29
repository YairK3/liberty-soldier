/* ===================== this mission's moments and personal bests =====================
   Counts what the results screen (js/10g-results.js) shows as highlights. Reset by statStart() (end of startMission).
   Hooks, all one-liners: fireBullet (b.by = statGun()), updateBullets and meleeAttack (STATS.by while a shot or swing lands),
   damageAlien's kill block (statKill), explode (statBlast), throwBeacon / refundPod (statCall), COMBAT.damage (statHurt),
   killPlayer (statDeath), updateMission (statTick), endMission (statBank, before saveGame). No allocations per frame.
   SAVE.pb = { streak, blast, quiet, kills, clutch, quick }: personal bests, 0 = none yet; clutch (HP) and quick (seconds) are better low. */
const STATS = { on: false, by: null, n: 0, chain: 0, chainT: -9, streak: 0, blast: 0, blastBy: '', quiet: 0, lo: 100, clutch: 100, guns: {}, calls: {}, killers: {}, hurt: {},
  quick: 0, quickWhat: '', last: 0, main: 0, nests: 0, poll: 0, wid: '', w0: 0, best: {} };
const STAT_PB = { streak: 1, blast: 1, quiet: 1, kills: 1, clutch: -1, quick: -1 }; // 1 = higher is better
const STAT_STAGE = { uplink: 'Uplink', cells: 'Core delivered' }; // main objectives made of three like steps; the rest count once, when done
const STAT_MAIN = { alpha: 'The Cantor', boss: 'The boss', demo: 'Brood heart', evac: 'Evacuation' };
function statStart() {
  const s = STATS;
  s.by = null; s.n = s.chain = s.streak = s.blast = s.quiet = s.quick = s.last = s.main = s.nests = s.poll = 0; s.chainT = -9; s.lo = s.clutch = 100;
  s.blastBy = s.quickWhat = ''; s.guns = {}; s.calls = {}; s.killers = {}; s.hurt = {}; s.best = {};
  s.wid = primaryId(); s.w0 = (SAVE.wpn && SAVE.wpn[s.wid] && SAVE.wpn[s.wid].k) || 0;
}
/* what the soldier is firing right now: a weapon id, or the machine he sits in */
function statGun() { const p = G.player; return !p ? null : p.mech ? 'mech' : p.car ? 'car' : p.emp ? 'emp' : p.weapons && p.weapons[p.cur] ? p.weapons[p.cur].id : null; }
/* one of the soldier's own kills. mine = near him (the same rule as the kill tick) */
function statKill(a, mine, quiet) {
  if (G.ally || a.tut || G.tut) return;
  const s = STATS; s.n++;
  if (mine) { s.chain = G.t - s.chainT < 3 ? s.chain + 1 : 1; s.chainT = G.t; if (s.chain > s.streak) s.streak = s.chain; }
  let by = s.by;
  if (!by) {
    const src = G.blastSrc;
    if (src) by = /stratagem|orbital/.test(src) ? 'strike' : /^your [A-Z]/.test(src) ? 'nade' : null;
    else if (!quiet && !(a.burn > 0)) { const w = curWeapon(); if (w && (w.def.arc || w.def.w2 === 'beam')) by = w.id; } // arc and beam have no bullet
  }
  if (by) s.guns[by] = (s.guns[by] || 0) + 1;
}
function statBlast(n0, src) { // kills inside one explosion
  const k = STATS.n - n0;
  if (k > STATS.blast && !/Tithe|meteor/.test(src || '')) { STATS.blast = k; STATS.blastBy = src || ''; }
}
function statCall(c, n) { if (c.kind !== 'extract' && !G.tut) STATS.calls[c.id] = Math.max(0, (STATS.calls[c.id] || 0) + (n || 1)); }
function statHurt(src, hp) { if (hp > 0 && !G.tut) STATS.hurt[src] = (STATS.hurt[src] || 0) + hp; }
function statDeath(src) { STATS.killers[src] = (STATS.killers[src] || 0) + 1; STATS.lo = 100; } // a life that ends isn't a close call
/* closest call: the lowest health you came back from (25 HP up again) or extracted with; and the quickest objective */
function statTick(p) {
  const s = STATS;
  if (!p.dead && p.dropT <= 0) {
    if (p.hp < s.lo) s.lo = p.hp;
    else if (p.hp >= s.lo + 25) { if (s.lo < s.clutch) s.clutch = s.lo; s.lo = p.hp; }
  }
  if (G.time < s.poll || G.phase !== 'obj' && G.phase !== 'exfil') return;
  s.poll = G.time + 0.5;
  const w = G.world, main = statStage(w); let nests = 0; for (const n of w.nests) if (n.dead) nests++;
  if (main > s.main || nests > s.nests) {
    const gap = (G.clock || 0) - s.last;
    if (gap >= 5 && (!s.quick || gap < s.quick)) { s.quick = gap; s.quickWhat = main > s.main ? (w.sabotage ? 'Grid offline' : STAT_STAGE[w.main] || STAT_MAIN[w.main] || 'Main objective') : typeof isMach === 'function' && isMach() ? 'Fabricator down' : 'Nest sealed'; }
    s.last = G.clock || 0;
  }
  s.main = main; s.nests = nests;
}
function statStage(w) { const n = doneCount(); return STAT_STAGE[w.main] && !w.sabotage ? n : w.main === 'blitz' || w.main === 'erad' ? 0 : n >= 3 ? 1 : 0; }
/* pure: folds a mission's numbers into the bests; returns { key: true } for the ones that beat an earlier record (a first entry only sets it) */
function statMerge(pb, now) {
  const beat = {};
  for (const k in STAT_PB) {
    const v = now[k], old = pb[k] || 0; if (!(v > 0)) continue;
    if (!old || (STAT_PB[k] > 0 ? v > old : v < old)) { pb[k] = v; if (old) beat[k] = true; }
  }
  return beat;
}
function statBank(win) {
  const s = STATS, p = G.player;
  if (win && p && !p.dead && s.lo < s.clutch) s.clutch = s.lo;
  s.clutch = Math.max(1, Math.ceil(s.clutch)); s.quiet = G.takedowns || 0; s.quick = Math.round(s.quick);
  if (!SAVE.pb) SAVE.pb = {};
  s.best = statMerge(SAVE.pb, { streak: s.streak > 2 ? s.streak : 0, blast: s.blast > 1 ? s.blast : 0, quiet: s.quiet, kills: G.kills, clutch: s.clutch <= 50 ? s.clutch : 0, quick: s.quick });
}
/* the biggest entry of a tally: [key, value] or null */
function statTop(o) { let b = null; for (const k in o) if (o[k] > 0 && (!b || o[k] > b[1])) b = [k, o[k]]; return b; }
