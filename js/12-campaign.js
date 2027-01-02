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
/* results: how far the primary came this mission (levels gained and the parts they unlock) and the campaign extras, under the mission
   ledger. A mastered weapon with nothing to add shows nothing. STATS.w0 (10g-stats) = its proficiency when the mission began */
function receiptHtml(win) {
  const r = G.receipt;
  if (!r || !WEAPONS[r.id]) return '';
  const k0 = STATS.wid === r.id ? Math.min(STATS.w0, r.k) : r.k - r.credit, lv0 = wpnLevelOf(k0), up = r.lv > lv0, gain = r.k - k0, maxed = !r.next;
  const extras = r.extras.map(v => '<small class="up">✔ ' + v + '</small>').join('');
  if (!up && (maxed || gain <= 0)) return extras ? '<div class="rs-prof">' + TERM.div('Field report') + extras + '</div>' : '';
  const lo = ATT_XP[r.lv - 1] || 0, span = r.next ? r.next - lo : 1;
  const bar = resTicks(maxed ? 1 : Math.max(0, k0 - lo) / span, maxed ? 1 : (r.k - lo) / span, 20);
  const got = Object.keys(ATTACH).filter(id => ATTACH[id].lvl > lv0 && ATTACH[id].lvl <= r.lv), nxt = Object.keys(ATTACH).filter(id => ATTACH[id].lvl === r.lv + 1);
  return '<div class="rs-prof">' + TERM.div(up ? 'Weapon level up' : 'Weapon progress', gain ? '+' + gain + ' proficiency' : '') +
    '<div class="rs-prof-w"><b>' + WEAPONS[r.id].name + '</b><span class="t-badge amber">' + (up ? 'LV ' + lv0 + ' → ' + r.lv : 'LV ' + r.lv) + '</span>' + bar + '<em>' + (maxed ? 'MAX' : (r.k - lo) + ' / ' + span) + '</em></div>' +
    got.map(id => '<div class="rs-att">' + attSvg(id) + '<span><b>' + ATTACH[id].name + '</b><small>' + ATTACH[id].tip + '</small></span><em>Unlocked</em></div>').join('') +
    (nxt.length ? '<small>' + (r.next - r.k) + ' to go for ' + nxt.map(id => ATTACH[id].name).join(' and ') + '</small>' : '') + extras + '</div>';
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
  { id: 'elite', icon: 'elite', title: 'Last Light', disabled: () => !eliteAvailable(), run: campaignElite },
  { id: 'cape', icon: 'cape', title: 'Armour trim', run: campaignPaint },
  { id: 'war', icon: 'war', title: 'Joint front', run: campaignCommunity }
);
