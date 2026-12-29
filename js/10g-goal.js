/* ===================== Goals and purchases (menus) =====================
   What the player is saving for, and the moment something is bought. Used by the terminal header, Weaponry, Ship
   Management, and (behind typeof guards) by the results screen and Mission Prep / Squad Loadout.

   Ids: an UNLOCK_COST key (weapon, throwable, armour, stratagem or booster) or 'module:tier' ('armory:2').
     goalGet()          { id, kind, name, icon, cost: { c, r }, have: { c, r }, frac, ready, pinned, open() } or null.
                        The pinned item (SAVE.goal) while it is still locked, else a suggestion (goalSuggest).
                        A tier further up costs everything up to it. have is capped at cost; frac counts a rare as 4 common.
     goalPin(id)        pin an item, or unpin it when it is the pinned one; goalPin(null) clears. A bare module id pins its next tier.
     goalInfo(id)       the same object for any locked item, or null when it is owned or unknown
     goalPinBtn(id)     html of the [X] PIN GOAL button (any [data-pin] element works: one delegated click handler)
     goalOpen()         [B]: opens the goal's item in its own terminal
     buyMoment(o)       the reveal over a preview stage after a purchase
     goalNew(term, tab) things on a tab you can afford and haven't looked at since they came into reach (the green dots)
   Styles: goal.css. */
const GOAL_RARE = 4; // a rare sample counts as this many common ones when costs are compared (as the ship's cheapest purchase did)
/* suggestions, in order: cheap things every drop benefits from, then armour-breakers, then the long hauls. Whatever is not listed follows by price. */
const GOAL_PICKS = ['armory:1', 'mender', 'cannons:1', 'rocket', 'logistics:1', 'engineering:1', 'hangar:1', 'medical:1', 'smg', 'robotics:1', 'sense', 'shield', 'mortar', 'hellpod:1', 'bridge:1',
  'armory:2', 'rail', 'dog', 'cannons:2', 'medical:2', 'dmr', 'logistics:2', 'targeting:1', 'engineering:2', 'walker', 'laser', 'cannons:3', 'medical:3', 'armory:3'];
const goalWorth = c => (c.c || 0) + (c.r || 0) * GOAL_RARE;
/* 'armory:2' → { m, t }, or null */
function goalMod(id) {
  const p = /^([a-z]+):([1-3])$/.exec(id || ''), m = p && SHIP_MODULES.find(x => x.id === p[1]);
  return m ? { m, t: +p[2] } : null;
}
function goalKind(id) {
  if (goalMod(id)) return 'module';
  if (!Object.prototype.hasOwnProperty.call(UNLOCK_COST, id)) return null;
  return ARMOUR_BY_ID[id] ? 'armour' : BOOSTERS[id] ? 'booster' : CALLIN_BY_ID[id] ? 'stratagem' : PRIMARIES.includes(id) || SIDEARMS.includes(id) || THROWABLES[id] || Object.prototype.hasOwnProperty.call(MELEE, id) ? 'weapon' : null;
}
/* what is left to pay for an item, or null when it is owned or unknown */
function goalCost(id) {
  const k = goalKind(id); if (!k) return null;
  if (k !== 'module') return isUnlocked(id) ? null : { c: UNLOCK_COST[id].c || 0, r: UNLOCK_COST[id].r || 0 };
  const { m, t } = goalMod(id), o = { c: 0, r: 0 };
  for (let i = moduleLvl(m.id); i < t; i++) { o.c += SHIP_TIER_COST[i].c; o.r += SHIP_TIER_COST[i].r; }
  return o.c || o.r ? o : null;
}
/* every locked item: gear and permits, and each module's next tier */
function goalAll() {
  return Object.keys(UNLOCK_COST).filter(id => goalKind(id) && goalCost(id)).concat(SHIP_MODULES.filter(m => moduleLvl(m.id) < 3).map(m => m.id + ':' + (moduleLvl(m.id) + 1)));
}
/* the next sensible purchase; kind limits it ('module'). It only moves on when something is bought, never because the bank changed. */
function goalSuggest(kind) {
  const all = goalAll().filter(id => !kind || goalKind(id) === kind);
  return GOAL_PICKS.find(id => all.includes(id)) || all.sort((a, b) => goalWorth(goalCost(a)) - goalWorth(goalCost(b)))[0] || null;
}
function goalName(id) {
  const k = goalKind(id);
  if (k === 'module') { const { m, t } = goalMod(id); return typeof smTierName === 'function' ? smTierName(m, t) : m.name + ' ' + t; }
  return k === 'armour' ? ARMOUR_BY_ID[id].name : k === 'booster' ? BOOSTERS[id].name : k === 'stratagem' ? CALLIN_BY_ID[id].name : (WEAPONS[id] || THROWABLES[id] || MELEE[id] || { name: id }).name;
}
function goalIcon(id, size) {
  const k = goalKind(id), s = size || 32;
  if (k === 'module') return smModIcon(goalMod(id).m.id);
  if (k === 'stratagem') return typeof getStratagemIcon === 'function' ? getStratagemIcon(id, { size: s }) : iconBox(CALLIN_BY_ID[id].icon, CALLIN_BY_ID[id].cat);
  if (k === 'booster') return typeof getBoosterIcon === 'function' ? getBoosterIcon(id, { size: s }) : '';
  return wpyArt(id, 'thumb');
}
function goalInfo(id) {
  const cost = goalCost(id); if (!cost) return null;
  const b = SAVE.samples || { c: 0, r: 0 }, have = { c: Math.min(b.c, cost.c), r: Math.min(b.r, cost.r) };
  return { id, kind: goalKind(id), name: goalName(id), icon: goalIcon(id), cost, have, frac: goalWorth(have) / goalWorth(cost), ready: have.c >= cost.c && have.r >= cost.r, pinned: SAVE.goal === id, open: () => goalGo(id) };
}
function goalGet() {
  const own = SAVE.goal && goalInfo(SAVE.goal); if (own) return own;
  const id = goalSuggest(); return id ? goalInfo(id) : null;
}
function goalPin(id) {
  if (id && !id.includes(':') && SHIP_MODULES.some(m => m.id === id) && !goalKind(id)) id += ':' + (moduleLvl(id) + 1);
  if (id && !goalCost(id)) return false;
  SAVE.goal = id && SAVE.goal !== id ? id : null; saveGame();
  AU.init(); AU.play(SAVE.goal ? 'lock' : 'beep', 1);
  if (typeof TERM !== 'undefined' && $('shipTerm')) { TERM.toast(SAVE.goal ? 'GOAL SET · ' + goalName(id).toUpperCase() : 'GOAL CLEARED'); TERM.chrome(); goalPinSync(); if (typeof prepPinSync === 'function') prepPinSync(); }
  return !!SAVE.goal;
}
/* opens an item in the terminal that sells it, with it picked and focused */
function goalGo(id) {
  const kind = goalKind(id); if (!kind || typeof TERM === 'undefined') return false;
  if (!$('shipTerm')) showStart();
  const a = document.activeElement; if (a && a !== document.body) a.blur(); // the frame would put focus back on the old row
  if (kind === 'weapon' || kind === 'armour') {
    const tab = wpyTabOf(id); WPY.sel[tab] = id; WPY.view = 'stats'; WPY.kits = false;
    TERM.go('weaponry', tab); wpyFocus();
  } else if (kind === 'booster') {
    loOpenBooster();
    const card = document.querySelector('#tBody .slo-bcard[data-boost="' + id + '"]'); if (card) TERM.focusItem(card);
  } else {
    const mod = goalMod(id), tab = mod ? 'module' : 'stratagems';
    const i = SM_DEPTS.findIndex(d => mod ? smMods(d).includes(mod.m) : smStrats(d).some(c => c.id === id)); if (i < 0) return false;
    smSetDept(i);
    SM.pick[tab + ':' + SM_DEPTS[i].id] = mod ? mod.m.id + ':' + Math.min(mod.t, moduleLvl(mod.m.id) + 1) : id; // a tier further up: start with the one you can install
    TERM.go('ship', tab, SM_DEPTS[i].id); smFocusRow(smPickIdx(tab, smRows(tab)));
  }
  return true;
}
function goalOpen() { const g = goalGet(); return g ? g.open() : false; }

/* ---------- html ---------- */
/* '4/6' with the sample glyph, per currency: how much of the price is in the bank */
function goalPrice(g) {
  const one = (k, gl) => g.cost[k] ? '<span class="' + (g.have[k] >= g.cost[k] ? 'ok' : '') + '">' + g.have[k] + '/' + g.cost[k] + TERM.glyph(gl) + '</span>' : '';
  return one('c', 'sample-c') + one('r', 'sample-r');
}
const goalBar = frac => TERM.ticks(frac < 1 ? Math.min(0.94, frac) : 1); // never looks full while something is missing
/* the tracker in the terminal header (teleHtml in 10d-term); [B] or a click opens the item */
function goalTrackHtml() {
  const g = goalGet(); if (!g) return '';
  const tip = (g.pinned ? 'Your pinned goal' : 'Suggested next purchase') + ' · ' + g.name;
  return '<button class="gl-track' + (g.ready ? ' ready' : '') + (g.pinned ? ' pinned' : '') + '" data-key="KeyB" data-tip="' + TERM.esc(tip) + '" aria-label="' + TERM.esc((g.ready ? 'Ready to buy: ' : 'Goal: ') + g.name) + '">' +
    '<span class="gl-ic k-' + g.kind + '">' + g.icon + '</span><span class="gl-tx"><small>' + (g.ready ? 'READY TO BUY' : g.pinned ? 'SAVING FOR' : 'SUGGESTED GOAL') + '</small><b>' + TERM.esc(g.name) + '</b><span class="gl-pr">' + goalBar(g.frac) + goalPrice(g) + '</span></span>' + TERM.kc('B') + '</button>';
}
const GOAL_PIN = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 1.5h6v1.7L9.8 4.4v3.1l2.4 2v1.4H8.7V15h-1.4v-4.1H3.8V9.5l2.4-2V4.4L5 3.2z"/></svg>';
const goalPinLabel = on => GOAL_PIN + (on ? 'PINNED' : 'PIN AS GOAL');
function goalPinBtn(id, cls) {
  const on = SAVE.goal === id;
  return '<button class="t-btn slate gl-pin' + (on ? ' on' : '') + (cls ? ' ' + cls : '') + '" data-pin="' + id + '" data-nav aria-pressed="' + on + '" data-tip="Keep its price in view on every screen">' + TERM.kc('X') + '<b>' + goalPinLabel(on) + '</b></button>';
}
function goalPinSync() { // every pin button on the page follows SAVE.goal
  for (const b of document.querySelectorAll('.gl-pin[data-pin]')) { const on = b.dataset.pin === SAVE.goal; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.querySelector('b').innerHTML = goalPinLabel(on); }
}
addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-pin]'); if (b) { e.stopPropagation(); goalPin(b.dataset.pin); } }, true);
/* 'NEEDS 3 MORE COMMON', or '' when it is affordable */
function goalShort(cost) {
  const b = SAVE.samples, c = (cost.c || 0) - b.c, r = (cost.r || 0) - b.r;
  return c > 0 || r > 0 ? 'NEEDS ' + [c > 0 ? c + ' MORE COMMON' : '', r > 0 ? r + (c > 0 ? '' : ' MORE') + ' RARE' : ''].filter(Boolean).join(' AND ') : '';
}

/* ---------- "you can afford something new here" dots: they go out once you have looked at the tab ---------- */
const GOAL_SEEN = 'liberty.shop.seen'; // per device: affordable ids already looked at
let goalSeenIds = (() => { try { const v = JSON.parse(localStorage.getItem(GOAL_SEEN) || '[]'); return new Set(Array.isArray(v) ? v.filter(x => typeof x === 'string') : []); } catch (e) { return new Set(); } })();
function goalOn(term, tab) { // locked, affordable ids sold on a tab
  const can = goalAll().filter(id => TERM.afford(goalCost(id)));
  if (term === 'weaponry') return can.filter(id => /^(weapon|armour)$/.test(goalKind(id)) && (!tab || wpyTabOf(id) === tab));
  return can.filter(id => { const k = goalKind(id); return tab === 'module' ? k === 'module' : tab === 'stratagems' ? k === 'stratagem' : !tab && (k === 'module' || k === 'stratagem'); });
}
const goalNew = (term, tab) => goalOn(term, tab).filter(id => !goalSeenIds.has(id));
function goalLook(term, tab) { // called when a tab is shown
  const can = new Set(goalAll().filter(id => TERM.afford(goalCost(id)))), next = new Set([...goalSeenIds].filter(id => can.has(id)).concat(goalOn(term, tab)));
  if (next.size === goalSeenIds.size && [...next].every(id => goalSeenIds.has(id))) return;
  goalSeenIds = next; try { localStorage.setItem(GOAL_SEEN, JSON.stringify([...next])); } catch (e) { /* private mode: this session only */ }
}
/* the frame's tab entries with a dot where something new is in reach (TERM's third tab field = the dot's title) */
const goalTabs = (term, tabs) => tabs.map(([k, n]) => TERM.id === term && TERM.tabId === k || !goalNew(term, k).length ? [k, n] : [k, n, 'New: you can afford something here']);
function goalChrome() { // the rail buttons (after the frame drew them)
  for (const t of ['weaponry', 'ship']) { const b = document.querySelector('#tRail [data-term="' + t + '"]'); if (b) b.classList.toggle('fresh', TERM.id !== t && goalNew(t).length > 0); }
}

/* ---------- the purchase moment ----------
   buyMoment({ stage, id, name, stamp, cost, big, rows: [[label, before, after]], done }): a light sweep over the stage, the stamp,
   the price ticking off the bank, then what changed. Any key or click ends it early and still does its own job. */
let goalEnd = null;
function buyMoment(o) {
  if (goalEnd) goalEnd();
  const was = { c: SAVE.samples.c + (o.cost.c || 0), r: SAVE.samples.r + (o.cost.r || 0) }, calm = TERM.reduced();
  const reached = SAVE.goal === o.id || goalModDone(SAVE.goal); // the pinned goal: clear it and name the next one
  if (reached) { SAVE.goal = null; saveGame(); }
  TERM.chrome(); if (!calm) goalBank(was);
  if (!o.stage) return;
  const next = reached ? goalGet() : null, el = document.createElement('div');
  el.className = 'gl-mo' + (o.big ? ' big' : ''); el.setAttribute('role', 'status');
  el.innerHTML = '<i class="gl-sw"></i><div class="gl-st"><b>' + o.stamp + '</b></div><div class="gl-ln"><b>' + TERM.esc(o.name) + '</b>' +
    (o.rows && o.rows.length ? '<div class="gl-rows">' + o.rows.map(([k, a, b], i) => '<div style="--i:' + i + '"><span>' + k + '</span><em>' + a + '</em><i>▶</i><b>' + b + '</b></div>').join('') + '</div>' : '') +
    (reached ? '<small>GOAL REACHED' + (next ? ' · NEXT: ' + TERM.esc(next.name.toUpperCase()) : '') + '</small>' : '') + '</div>';
  o.stage.appendChild(el);
  let timer = 0;
  const end = () => { if (goalEnd !== end) return; goalEnd = null; clearTimeout(timer); removeEventListener('keydown', skip, true); removeEventListener('pointerdown', skip, true); el.classList.add('out'); setTimeout(() => el.remove(), calm ? 0 : 160); if (o.done) o.done(); };
  const skip = e => { if (!e.repeat) end(); };
  goalEnd = end; timer = setTimeout(end, o.big ? 4200 : 2100);
  setTimeout(() => { if (goalEnd === end) { addEventListener('keydown', skip, true); addEventListener('pointerdown', skip, true); } }, 0); // not the press that bought it
}
const goalModDone = id => { const x = goalMod(id); return !!x && moduleLvl(x.m.id) >= x.t; };
function goalBank(was) { // the header's sample counts run down from what they were
  for (const [k, cls] of [['c', '.tc-c'], ['r', '.tc-r']]) {
    const el = document.querySelector('#tTele ' + cls), b = el && el.querySelector('b'), to = SAVE.samples[k], d = was[k] - to; if (!b || d <= 0) continue;
    const m = document.createElement('u'); m.className = 'gl-minus'; m.textContent = '−' + d; el.appendChild(m);
    const t0 = performance.now(), step = now => { if (!b.isConnected) return; const f = clamp((now - t0 - 120) / 520, 0, 1); b.textContent = Math.round(was[k] - d * f); if (f < 1) requestAnimationFrame(step); else m.remove(); };
    b.textContent = was[k]; requestAnimationFrame(step);
  }
}
