/* Campaign: the elite drop (Last Light: one life), armour trims and the weapon's field qualification.
   Campaign objectives never gate boarding. Only an explicit elite drop changes mission rules. */
function frontReport(rep, level, win, quit) {
  if (rep.i < 0) return;
  SAVE.lastFront = { level, win, quit: !!quit, from: rep.from, to: rep.to, freed: !!rep.freed, defended: false, lost: [], opened: rep.opened.length };
}

// A one-shot flag is consumed when deploy() creates the world. Briefing previews,
// daily operations, training, a normal retry and alternate modes cannot inherit it.
let eliteNext = false;
function campaignStart() {
  const active = !G.daily && !G.arcade && !G.range;
  G.settled = false;
  G.receipt = null;
  G.elite = active && eliteNext && G.level > 10;
  eliteNext = false;
  G.eliteReserve = false;
  if (G.elite) G.lives = G.maxLives = 0;
}
function campaignReserve() {
  if (!G.elite || G.eliteReserve || !G.optDone || G.departed || G.player.dead || G.result || G.tut) return;
  G.lives = G.maxLives = 1;
  G.eliteReserve = true;
  msg('Last Light · Reserve pod secured', '#7dff8a');
}
function frontCard(card) {
  if (G.daily || G.arcade || G.range || G.tut || G.result) return '';
  if (G.elite) return card('y opt', 'LAST LIGHT', G.lives ? '1 POD' : 'FINAL LIFE',
    G.departed ? 'Destroyer departed' : G.eliteReserve ? 'No recharge' : 'Side objective grants one pod');
  return '';
}
function campaignBank(win, lostC, lostR, xp) {
  const id = G.player.weapons[0]?.id || primaryId();
  const rec = wpnRec(id);
  // A field qualification counts as proficiency, never a kill or veteran XP.
  const credit = win && !G.daily && !G.tut && !G.range && !G.arcade ? Math.min(20, 1e9 - rec.k) : 0;
  rec.k += credit;
  const lv = wpnLevelOf(rec.k), next = ATT_XP[lv];
  const receipt = G.receipt = { lostC, lostR, xp, id, credit, lv, next, k: rec.k, extras: [] };
  if (!win || G.daily || G.tut || G.range || G.arcade) return;
  if (G.elite) {
    const seconds = Math.max(1, Math.ceil(G.clock)), best = SAVE.elite[G.level];
    SAVE.elite[G.level] = best ? Math.min(best, seconds) : seconds;
    if (!best) {
      SAVE.samples.r += 2;
      receipt.extras.push('Last Light · +2 rare' + (Object.keys(SAVE.elite).length === 1 ? ' · Aurora trim unlocked' : ''));
    } else receipt.extras.push('Last Light · best ' + fmtTime(SAVE.elite[G.level]) + ' · bonus claimed');
  }
}

function armourTrim(ar = armour(), id = SAVE.trim) {
  return SUIT_TRIMS[id]?.col || ar.col;
}
function eliteAvailable() { return !G.daily && SAVE.level > 10 && G.state === 'menu'; }
function campaignElite() {
  if (!eliteAvailable()) return;
  eliteNext = true;
  G.wantTut = false;
  try { deploy(); } finally { eliteNext = false; }
}
OPS_ACTIONS.push(
  { id: 'elite', icon: 'elite', title: 'Last Light', disabled: () => !eliteAvailable(), run: campaignElite }
);
