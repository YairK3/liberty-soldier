/* Campaign desk. Campaign objectives never gate boarding. Only an explicit elite drop
   changes mission rules. Community events are stored outside the personal save. */
const FRONT_TASK = [
  { name: 'First cut', short: 'Cut production first', goal: 'Destroy one nest or factory before finishing the primary objective', c: 2, r: 0 },
  { name: 'Fieldwork', short: 'Finish the side objective', goal: 'Complete the marked optional objective', c: 3, r: 0 },
  { name: 'Holdfast', short: 'Keep everyone alive', goal: 'Extract without a death', c: 0, r: 1 }
];
function frontTask(w, i) {
  return i < 0 ? null : FRONT_TASK[w.tasks[i] || 0] || null;
}
function frontReward(t) { return t.r ? '+' + t.r + ' rare' : '+' + t.c + ' common'; }
function frontGain(w, i) {
  const remain = 100 - w.p[i], win = Math.min(remain, warGain(SAVE.difficulty, false));
  if (!remain) return warAtk(w, i) ? 'Win to hold 100% · missed defence falls to 50%' : 'Replay · no liberation change';
  const extra = Math.min(10, remain - win);
  return 'Win +' + win + '%' + (extra ? ' · side objective +' + extra + '%' : '') + (w.p[i] ? ' · loss or quit after 2 min −' + Math.min(10, w.p[i]) + '%' : ' · no ground at risk');
}
function frontOrdersHtml(w, i) {
  if (G.daily || i < 0) return '';
  const t = frontTask(w, i);
  const label = G.world ? nestWord(G.world, 1).toLowerCase() : 'nest';
  return '<div class="front-orders" id="frontOrders"><div><strong>' +
    (t ? 'Optional · ' + t.name + ' ' + (1 + (w.tasks[i] || 0)) + '/3' : 'Orders complete') +
    '</strong><span id="frontForecast">' + frontGain(w, i) + '</span></div>' +
    (t ? '<p>' + t.goal.replace('nest or factory', label) + (t === FRONT_TASK[2] ? '' : ', then extract') + ' · <b>' + frontReward(t) + '</b></p>' : '') + '</div>';
}
function frontRoutes(w, P, i) {
  const routes = P[i].adj.map(j => warInfo(P[j].level).name + (warOpen(w, P, j) ? ' ✓' : ' 🔒')).join(' · ');
  const lock = warStateOf(w, P, i) === 'locked';
  return '<div class="front-routes">' + (lock ? 'Reach via a liberated neighbour' : frontGain(w, i)) +
    '<br>Linked worlds · ' + routes + '</div>';
}
function frontReport(rep, level, win, quit) {
  if (rep.i < 0) return;
  SAVE.lastFront = { level, win, quit: !!quit, from: rep.from, to: rep.to, freed: !!rep.freed, defended: !!rep.defended,
    lost: rep.lostLevels, opened: rep.opened.length };
}
function frontLastHtml() {
  const l = SAVE.lastFront;
  if (!l) return '';
  const changes = [
    l.quit ? 'Abandoned' : l.defended ? 'Defence held' : l.win ? 'Extracted' : 'Failed',
    'M' + l.level + ' · ' + l.from + '% → ' + l.to + '%'
  ];
  if (l.freed) changes.push('Sector secured');
  if (l.opened) changes.push(l.opened + (l.opened === 1 ? ' new route' : ' new routes'));
  if (l.lost.length) changes.push('Defence expired on ' + l.lost.map(n => 'M' + n).join(', '));
  return '<div class="front-last"><b>Last report</b> ' + changes.join(' · ') + '</div>';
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
  G.front = null;
  if (!active) return;
  const i = warIndexOf(G.level);
  if (i < 0) return;
  const w = warState(), stage = w.tasks[i] || 0;
  G.front = { sector: w.s, i, stage, first: false };
}
function frontCheck() {
  const t = G.front;
  if (t && !t.stage && !t.first && !G.tut && G.world.nests.some(n => n.dead) && !mainDone()) {
    t.first = true;
    msg('First cut secured · Extract for +2 common', '#7dff8a');
  }
}
function campaignReserve() {
  if (!G.elite || G.eliteReserve || !G.optDone || G.departed || G.player.dead || G.result || G.tut) return;
  G.lives = G.maxLives = 1;
  G.eliteReserve = true;
  msg('Last Light · Reserve pod secured', '#7dff8a');
}
function frontMet(t) { return t.stage === 0 ? t.first : t.stage === 1 ? G.optDone : t.stage === 2 && !G.deaths; }
function frontCard(card) {
  if (G.daily || G.arcade || G.range || G.tut || G.result) return '';
  if (G.elite) return card('y opt', 'LAST LIGHT', G.lives ? '1 POD' : 'FINAL LIFE',
    G.departed ? 'Destroyer departed' : G.eliteReserve ? 'No recharge' : 'Side objective grants one pod');
  const t = G.front, task = t && FRONT_TASK[t.stage];
  if (!task || G.phase !== 'obj') return '';
  const failed = t.stage === 0 && !t.first && mainDone() || t.stage === 2 && G.deaths > 0;
  return card('g opt' + (frontMet(t) && t.stage !== 2 ? ' ok' : ''), task.name.toUpperCase(),
    failed ? 'MISSED' : frontMet(t) && t.stage !== 2 ? '✓' : frontReward(task), failed ? 'Retry next visit' : task.short);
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
  const t = G.front;
  if (t && t.sector === SAVE.sector && t.stage < FRONT_TASK.length && frontMet(t)) {
    const w = warState();
    if ((w.tasks[t.i] || 0) === t.stage) {
      const task = FRONT_TASK[t.stage];
      w.tasks[t.i] = t.stage + 1;
      SAVE.samples.c += task.c; SAVE.samples.r += task.r;
      receipt.extras.push(task.name + ' · ' + frontReward(task));
    }
  }
  if (G.elite) {
    const seconds = Math.max(1, Math.ceil(G.clock)), best = SAVE.elite[G.level];
    SAVE.elite[G.level] = best ? Math.min(best, seconds) : seconds;
    if (!best) {
      SAVE.samples.r += 2;
      receipt.extras.push('Last Light · +2 rare' + (Object.keys(SAVE.elite).length === 1 ? ' · Aurora trim unlocked' : ''));
    } else receipt.extras.push('Last Light · best ' + fmtTime(SAVE.elite[G.level]) + ' · bonus claimed');
  }
}
function receiptHtml(win) {
  const r = G.receipt;
  if (!r) return '';
  const x = r.xp;
  const next = r.next ? Object.values(ATTACH).filter(a => a.lvl === r.lv + 1).map(a => a.short).join(' / ') || 'Mastery' : 'Mastered';
  const primary = WEAPONS[r.id].short + ' · LV ' + r.lv;
  const skill = (r.credit ? '+' + r.credit + ' field credit · ' : '') + (r.next ? (r.next - r.k) + ' to ' : '') + next;
  const account = win ? r.lostC + ' common / ' + r.lostR + ' rare × ' + G.earn.mult + ' → ' + G.earn.c + ' / ' + G.earn.r
    : 'Half of ' + r.lostC + ' common → ' + G.salvage + ' saved · ' + r.lostR + ' rare lost';
  const xp = '(' + x.base + ' base + ' + x.kills + ' from kills' + (x.medal ? ' + ' + x.medal + ' gold' : '') + ') × ' + x.scale +
    ' + ' + G.stealthXP + ' stealth';
  return '<div class="res-bar campaign-receipt"><div><span>Field report</span><b class="up">+' + G.xpGain + ' XP</b></div>' +
    '<small>' + xp + '</small><small>' + account + '</small>' +
    (G.optDone ? '<small>Side reward counted on collection' + (win && G.warRes ? ' · up to +10% liberation' : '') + '</small>' : '') +
    r.extras.map(v => '<small class="up">' + v + '</small>').join('') +
    '<strong>' + primary + '</strong><small>' + skill + '</small></div>';
}

/* Local community prototype. A 28-day UTC season comprises four seven-day
   operations. One immutable key per event, so concurrent tabs cannot overwrite
   a shared counter. No player identifier, fetch or gameplay save dependence. */
const CommunityWar = (() => {
  const root = 'liberty.front.v1.', sent = root + 'accepted.', queue = root + 'pending.';
  const weekMs = 7 * 86400000, epoch = Date.UTC(2026, 0, 5), volatile = new Map();
  const week = (now = Date.now()) => Math.floor((now - epoch) / weekMs);
  const season = w => Math.floor(w / 4);
  const cap = 1500;
  const canonical = (e, now) => {
    if (!e || typeof e.id !== 'string' || !/^[a-f0-9]{32}$/.test(e.id) ||
        !Number.isInteger(e.week) || e.week > week(now) || season(e.week) < season(week(now)) - 1 ||
        !['win', 'lose', 'quit'].includes(e.result) || !['bugs', 'tithe', 'coda'].includes(e.faction) ||
        !Number.isInteger(e.level) || e.level < 1 || e.level > 9999 ||
        !Number.isInteger(e.diff) || e.diff < 0 || e.diff > 3) return null;
    return { id: e.id, week: e.week, result: e.result, faction: e.faction, level: e.level, diff: e.diff };
  };
  function read(store, key, now) {
    const raw = store.getItem(key);
    if (!raw || raw.length > 512) return null;
    let v;
    try { v = canonical(JSON.parse(raw), now); } catch { return null; }
    return v && key.endsWith('.' + v.id) ? v : null;
  }
  function keysOf(store) {
    const keys = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k && (k.startsWith(sent) || k.startsWith(queue))) keys.push(k);
    }
    return keys;
  }
  // A failure after accepting but before dropping the pending key is safe.
  function accept(e, store, now) {
    const old = read(store, sent + e.id, now);
    if (!old) store.setItem(sent + e.id, JSON.stringify(e));
    store.removeItem(queue + e.id);
    volatile.delete(e.id);
    return !old;
  }
  function list(store, now) {
    const events = [], pending = new Map(volatile);
    for (const k of keysOf(store)) {
      const e = read(store, k, now);
      if (e) {
        if (k.startsWith(sent)) events.push(e); else pending.set(e.id, e);
      } else store.removeItem(k); // corrupt or beyond two-season retention
    }
    return { events, pending };
  }
  function submit(raw, store, now = Date.now()) {
    const e = canonical(raw, now);
    if (!e) return 'invalid';
    try {
      store = store || window.localStorage;
      if (read(store, sent + e.id, now)) return 'duplicate';
      if (list(store, now).events.length >= cap) return 'full';
      store.setItem(queue + e.id, JSON.stringify(e));
      accept(e, store, now);
      return 'accepted';
    } catch {
      if (volatile.size < 64) volatile.set(e.id, e);
      return 'pending';
    }
  }
  function retry(store, now = Date.now()) {
    try {
      store = store || window.localStorage;
      const { events, pending } = list(store, now);
      let count = events.length;
      for (const e of pending.values()) {
        if (!canonical(e, now)) { volatile.delete(e.id); continue; }
        if (count >= cap) break;
        if (accept(e, store, now)) count++;
      }
      return true;
    } catch { return false; }
  }
  function stats(store, now = Date.now()) {
    try {
      store = store || window.localStorage;
      const { events, pending } = list(store, now), w = week(now), s = season(w);
      const current = events.filter(e => season(e.week) === s);
      const previous = events.filter(e => season(e.week) === s - 1);
      const wins = a => a.filter(e => e.result === 'win').length;
      const rival = w % 2 === 0 ? 'bugs' : 'tithe';
      const score = current.reduce((n, e) => n + (e.result === 'win' ? 4 + 2 * e.diff : -1), 0);
      return {
        current, week: w, season: s, wins: wins(current), previous: wins(previous), points: clamp(score, 0, 100),
        pending: pending.size, rival, objective: wins(current.filter(e => e.week === w && e.faction === rival)),
        remaining: Math.ceil((epoch + 4 * (s + 1) * weekMs - now) / 86400000), full: events.length >= cap
      };
    } catch { return null; }
  }
  function merge(packet, store, now = Date.now()) {
    if (!packet || packet.format !== 'liberty-front-1' || !Array.isArray(packet.events) || packet.events.length > cap)
      throw new Error('Invalid field log');
    store = store || window.localStorage;
    const clean = packet.events.map(e => canonical(e, now));
    if (clean.some(e => !e)) throw new Error('Invalid or expired record');
    const snapshot = list(store, now), ids = new Set([...snapshot.events.map(e => e.id), ...snapshot.pending.keys()]);
    let count = 0;
    for (const e of clean) if (!ids.has(e.id) && ids.size < cap) {
      if (accept(e, store, now)) count++;
      ids.add(e.id);
    }
    return count;
  }
  function erase() {
    volatile.clear();
    for (const k of keysOf(localStorage)) localStorage.removeItem(k);
  }
  return { submit, retry, stats, merge, erase, week };
})();
function communityRecord(result) {
  try {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    CommunityWar.retry();
    G.frontDelivery = CommunityWar.submit({ id, week: CommunityWar.week(), level: G.level, faction: G.faction, diff: G.diffIdx, result });
  } catch { G.frontDelivery = 'offline'; }
}

// Native modal handles focus and Escape. It never replaces the active briefing.
function campaignDialog(section, title, html) {
  const dlg = document.createElement('dialog');
  dlg.id = 'campaignDialog'; dlg.setAttribute('aria-labelledby', 'campaignTitle');
  dlg.innerHTML = '<header><div><small>' + section + '</small><h2 id="campaignTitle">' + title + '</h2></div>' +
    '<button class="campaign-close" aria-label="Back to briefing">✕</button></header>' + html;
  const back = document.activeElement;
  dlg.onclose = () => { dlg.remove(); if (back && back.isConnected && G.state === 'menu') back.focus(); };
  dlg.querySelector('.campaign-close').onclick = () => dlg.close();
  dlg.onkeydown = e => e.stopPropagation();
  document.body.appendChild(dlg); dlg.showModal();
  return dlg;
}
function armourTrim(ar = armour(), id = SAVE.trim) {
  return SUIT_TRIMS[id]?.col || ar.col;
}
function campaignPaint() {
  const ar = armour(), gun = primaryId(), id = SAVE.trim;
  const name = 'sol2-' + sol2Pose(gun) + '-' + SOL2_WT[ar.wt];
  const dlg = campaignDialog('Quartermaster / ' + ar.name, 'Armour trim',
    '<div class="campaign-fit"><div class="campaign-rig"><canvas width="600" height="420" aria-label="Armour preview"></canvas>' +
    '<div id="trimFallback">' + armourArtHtml(ar) + '</div><b id="trimLabel"></b></div><div class="campaign-colours">' +
    Object.entries(SUIT_TRIMS).map(([key, t]) => {
      const allowed = trimAllowed(SAVE, key);
      return '<button data-trim="' + key + '" style="--t:' + armourTrim(ar, key) + '"' + (allowed ? '' : ' disabled') + '>' +
        '<i></i>' + t.label + (allowed ? '' : '<small>' + t.lock + '</small>') + '</button>';
    }).join('') + '</div></div><p>Trim follows your armour between missions. Defence, speed and detection stay the same.</p>' +
    '<footer><span id="trimStatus" role="status"></span><button class="campaign-apply" id="wearTrim">Apply trim</button></footer>');
  let pick = id, pending = 0;
  const canvas = dlg.querySelector('canvas'), g = canvas.getContext('2d');
  function preview() {
    if (!dlg.open) return;
    const col = armourTrim(ar, pick);
    dlg.style.setProperty('--ac', col);
    const frame = 29;
    if (!sol2A(name) || !pimg(name) || !pimg('cape2-2') || !pimg('gun-' + gun) || (col !== '#f2c230' && !pimg(name + '-trim'))) {
      if (++pending < 100) setTimeout(preview, 60);
      return;
    }
    $('trimFallback').hidden = true;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.save(); g.translate(288, 190); g.scale(7, 7);
    sol2Cell(g, 'cape2-2', frame); sol2Cell(g, 'gun-' + gun, frame);
    sol2Cell(g, name, frame); sol2TrimDraw(g, name, frame, col);
    g.restore();
  }
  function select(key) {
    pick = key;
    for (const btn of dlg.querySelectorAll('[data-trim]')) btn.setAttribute('aria-pressed', String(btn.dataset.trim === key));
    $('trimLabel').textContent = SUIT_TRIMS[key].label;
    $('trimStatus').textContent = key === SAVE.trim ? 'Equipped' : 'Preview only';
    preview();
  }
  for (const btn of dlg.querySelectorAll('[data-trim]')) btn.onclick = () => select(btn.dataset.trim);
  $('wearTrim').onclick = () => {
    if (!trimAllowed(SAVE, pick)) return;
    SAVE.trim = pick; saveGame();
    $('trimStatus').textContent = saveFailed ? 'Equipped for this session only' : 'Equipped';
    for (const b of document.querySelectorAll('[data-arm]')) {
      const suit = ARMOUR_BY_ID[b.dataset.arm];
      if (suit) b.style.setProperty('--ac', armourTrim(suit));
    }
    AU.play('equip');
  };
  select(id);
}
function eliteAvailable() { return !G.daily && SAVE.level > 10 && G.state === 'menu'; }
function campaignElite() {
  if (!eliteAvailable()) return;
  const best = SAVE.elite[SAVE.level];
  const dlg = campaignDialog('Elite operation / M' + SAVE.level + ' · ' + G.world.name + ' · ' + DIFFS[SAVE.difficulty].name, 'Last Light',
    '<div class="campaign-banner"><strong>One life on arrival</strong><p>Go straight for extraction after the main objectives, or risk a detour. ' +
    'Complete the ' + ({ post: 'listening post', tower: 'spore tower', eggs: 'brood farm', blackbox: 'black box' }[G.world.optional] || 'side') +
    ' objective before orbital departure to earn one reserve pod. It never recharges, even with Extra Reinforcements.</p></div>' +
    '<p>Your selected kit, difficulty and modifiers apply. Wins, losses and quitting after two minutes affect the campaign. ' +
    'A restart repeats this challenge. Returning to the briefing turns it off.</p>' +
    '<footer><span>' + (best ? 'Best ' + fmtTime(best) + ' · bonus claimed' : 'First clear here · +2 rare' + (!Object.keys(SAVE.elite).length ? ' and Aurora trim' : '')) +
    '</span><button class="campaign-apply" id="deployElite">Deploy now</button></footer>');
  $('deployElite').onclick = () => {
    if (!eliteAvailable()) return;
    dlg.close();
    eliteNext = true;
    G.wantTut = false;
    try { deploy(); } finally { eliteNext = false; }
  };
}
function campaignCommunity() {
  const dlg = campaignDialog('Community war / Local prototype', 'Joint front',
    '<section id="communityStats"></section>' +
    '<p>Campaign wins earn 4–10 points by difficulty. Losses and penalised quits cost one point. ' +
    'Combine logs with trusted friends using files. No account or server is involved, and shared results never affect your personal save.</p>' +
    '<p>Exports contain random event IDs, weeks, planets, factions, difficulties and outcomes for this season. The browser keeps up to 1,500 events across two seasons.</p>' +
    '<div class="front-tools"><button id="frontRetry">Retry</button><button id="frontExport">Export log</button>' +
    '<button id="frontImport">Merge logs</button><input type="file" id="frontFiles" accept=".json" hidden multiple><button id="frontErase">Erase local log</button></div>' +
    '<p role="status" id="frontStatus"></p>');
  function refresh(status = '') {
    const s = CommunityWar.stats();
    $('frontStatus').textContent = status;
    $('frontExport').disabled = !s || !s.current.length;
    $('frontImport').disabled = !s || s.full;
    $('communityStats').innerHTML = s ?
      '<div class="campaign-banner"><small>Season ' + (s.season + 1) + ' · ' + s.remaining + ' d left</small>' +
      '<strong>Collective liberation <b>' + s.points + '%</b></strong><progress max="100" value="' + s.points + '"></progress>' +
      (s.points === 100 ? '<small>★ Season honour · Joint front secured</small>' : '') +
      '<p>' + s.wins + ' wins in ' + s.current.length + ' missions · ' + s.previous + ' wins last season · ' + s.pending + ' pending</p></div>' +
      '<div class="front-week">This week · repel ' + warFactionName(s.rival) + ' <b>' + (s.objective >= 5 ? 'Invasion stopped ✓' : s.objective + ' / 5 wins') + '</b></div>' +
      (s.full ? '<p>Log full. Export before clearing this log.</p>' : '') :
      '<p>Community log unavailable. Personal progression remains separate.</p>';
  }
  $('frontRetry').onclick = () => refresh(CommunityWar.retry() ? 'Retry complete.' : 'Storage unavailable. Retry later.');
  $('frontExport').onclick = () => {
    const s = CommunityWar.stats();
    if (!s) return refresh();
    const file = new Blob([JSON.stringify({ format: 'liberty-front-1', events: s.current })], { type: 'application/json' });
    const a = document.createElement('a');
    a.download = 'joint-front-' + (s.season + 1) + '.json'; a.href = URL.createObjectURL(file);
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const files = $('frontFiles');
  $('frontImport').onclick = () => files.click();
  files.onchange = async () => {
    let added = 0, failed = 0;
    for (const f of Array.from(files.files)) {
      if (f.size > 512000) { failed++; continue; }
      try {
        const packet = JSON.parse(await f.text());
        if (!dlg.open) return;
        added += CommunityWar.merge(packet);
      } catch { failed++; }
    }
    files.value = '';
    if (dlg.open) refresh(added + ' new events. Duplicate IDs skipped.' + (failed ? ' Could not process ' + failed + ' files. Check format, age and available space.' : ''));
  };
  const erase = $('frontErase');
  let armed = false;
  erase.onclick = () => {
    if (!armed) {
      armed = true; erase.textContent = 'Confirm erase';
      setTimeout(() => { armed = false; erase.textContent = 'Erase local log'; }, 4000);
      return;
    }
    armed = false; erase.textContent = 'Erase local log';
    try { CommunityWar.erase(); refresh('Community log erased.'); } catch { refresh('Storage unavailable.'); }
  };
  CommunityWar.retry(); refresh();
}
OPS_ACTIONS.push(
  { id: 'elite', icon: 'elite', title: 'Last Light', caption: () => eliteAvailable() ? 'Elite drop · one life until the side objective' : 'Elite operation · campaign mission 11+', disabled: () => !eliteAvailable(), run: campaignElite },
  { id: 'cape', icon: 'cape', title: 'Armour trim', caption: () => SUIT_TRIMS[SAVE.trim].label + ' · preview colours', run: campaignPaint },
  { id: 'war', icon: 'war', title: 'Joint front', caption: () => 'Community war · combine local logs', run: campaignCommunity }
);
