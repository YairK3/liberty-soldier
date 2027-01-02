/* ===================== LOADOUT: five stratagems and one booster =====================
   Left: the five slots and the booster slot, a row of families, and that family's cards on the same six columns.
   Right: one panel for the card under the mouse, else the picked one: preview, name, arrow code, cooldown and uses,
   the vehicle's weapon choice, and UNLOCK with its price on a locked item. Nothing else belongs here.
   A click on a card equips or unequips it; a click on a slot aims the next pick at it; right-click or Delete empties it.
   Z / C step the families (the rest of the keys are the frame's, 10d-term.js).
   SAVE.loadout is the compact list of up to MAX_LOADOUT ids; LO.slots keeps the gaps while the screen is open.
   Cards carry data-id (stratagem) or data-boost (booster). Art: 10d-menu-art.js. */

/* ---------- data (pure, tested in logic.mjs) ---------- */
const LO_VEHICLE = new Set(['walker', 'rover']); // pods you drive (13-vehicles adds more; 10e-ship and 10d-menu-art read it)
const LO_SECTIONS = [
  { k: 'weapon', name: 'WEAPONS', test: c => c.cat === 'weapon' && !LO_VEHICLE.has(c.pod) },
  { k: 'strike', name: 'STRIKES', test: c => c.cat === 'strike' },
  { k: 'defense', name: 'DEFENSES', test: c => c.cat === 'defense' },
  { k: 'vehicle', name: 'VEHICLES', test: c => LO_VEHICLE.has(c.pod) },
  { k: 'gear', name: 'GEAR', test: () => true }, // backpacks, resupply, and anything added later
];
const LO_BOOSTER = 'booster'; // the last family: BOOSTERS instead of stratagems
/* three to five words for the items whose picture and name don't say what they do. Nothing for the others */
const LO_LINE = {
  arc: 'Lightning jumps between enemies', ccannon: 'Hold to charge', tube: 'Three single shots', beam: 'Melts heavy armour', kestrel: 'Locks on to heavies',
  harpoon: 'Reels enemies to you', disc: 'Bounces and comes back', cryo: 'Freezes enemies solid',
  lance: 'Hits the biggest enemy', veil: 'Smoke hides you', singular: 'Pulls enemies together', mirror: 'You steer the beam', burrower: 'Seals a whole nest', gunship: 'Jet circles and hunts',
  stormrod: 'Zaps anyone close, even you', effigy: 'Decoy that explodes',
  cloakpack: 'Invisible for 6 seconds', rackpack: 'Fires guided missiles', hoverpack: 'Hover for 3 seconds',
  vitals: '20% less damage', lungs: 'Longer sprints', packed: 'Reinforce with full kit', budget: '+2 reinforcements', surefoot: 'No slowing ground', lastwind: 'Exhausted sprints cost health',
  muffle: 'Slower enemy alarms', sense: 'Samples on the minimap', pilot: 'Shuttle 15 s sooner', rush: 'Stims make you faster',
  opener: 'First call-in recharges fast', hardland: 'Your pods stun enemies', cornered: 'Kills heal when nearly dead',
};
function loPickable(c) { return !!c && !c.bonus && c.kind !== 'extract'; } // the same rule as cleanLoadout
function loSection(c) { return LO_SECTIONS.find(s => s.test(c)); }
function loSections() { return LO_SECTIONS.map(s => ({ k: s.k, name: s.name, list: CALLINS.filter(c => loPickable(c) && loSection(c) === s) })).filter(s => s.list.length); }
/* the numbers worth choosing by, scaled by difficulty, ship modules and perks like the game does; uses: 0 = no limit */
function loStats(c) { return { cd: Math.round((c.falcon ? falconRearm(c) : callinCd(c)) * briefCdMul()), uses: c.falcon ? falconMax(c) : c.uses || 0 }; }
/* one pick. slots: MAX_LOADOUT ids or null, active: the slot the pick goes into.
   Not equipped: fills the active slot (replacing what was there), then the next empty slot becomes active.
   Equipped in the active slot: removed. Equipped elsewhere: swaps with the active slot's stratagem, or is
   removed when the active slot is empty, so a stratagem never sits in two slots. */
function loAssign(slots, active, id) {
  const s = slots.slice(), j = s.indexOf(id);
  if (j === active) { s[j] = null; return { slots: s, active, op: 'remove', at: j }; }
  if (j >= 0) {
    if (!s[active]) { s[j] = null; return { slots: s, active, op: 'remove', at: j }; }
    s[j] = s[active]; s[active] = id; return { slots: s, active, op: 'swap', at: active };
  }
  const op = s[active] ? 'replace' : 'add'; s[active] = id;
  let next = active;
  for (let k = 1; k < s.length; k++) { const q = (active + k) % s.length; if (!s[q]) { next = q; break; } }
  return { slots: s, active: next, op, at: active };
}
function loPadSlots(list) { const s = (list || []).slice(0, MAX_LOADOUT); while (s.length < MAX_LOADOUT) s.push(null); return s; }
const loFirstEmpty = s => Math.max(0, s.indexOf(null));

/* ---------- state ----------
   fam = the family shown, active = the slot the next pick goes into, aimed = you chose that slot yourself (an equipped
   card then moves into it; otherwise a click on it just unequips), pick = the item picked with a click or the keyboard,
   hover = the one under the mouse. An item is a stratagem or booster id (the two never share one). */
const LO = { slots: null, active: 0, aimed: false, fam: null, pick: null, hover: null, prev: null, shown: null, root: null };
const loIsBoost = id => !!BOOSTERS[id];
const loFamOf = id => loIsBoost(id) ? LO_BOOSTER : loSection(CALLIN_BY_ID[id]).k;
const loCost = id => isUnlocked(id) ? null : UNLOCK_COST[id] || null;
function loBooster() { // the equipped booster; an unknown or locked one falls back to the default
  if (!BOOSTERS[SAVE.booster] || !isUnlocked(SAVE.booster)) SAVE.booster = 'vitals';
  return SAVE.booster;
}
const loEquipped = id => loIsBoost(id) ? id === loBooster() : LO.slots.includes(id);
function loSync() { // follow SAVE.loadout when it changed outside this screen
  if (!LO.slots || LO.slots.filter(Boolean).join() !== SAVE.loadout.join()) { LO.slots = loPadSlots(SAVE.loadout); LO.active = loFirstEmpty(LO.slots); }
}
function loCommit() { SAVE.loadout = LO.slots.filter(Boolean); saveGame(); buildActive(); }

/* ---------- markup ---------- */
const loName = id => loIsBoost(id) ? BOOSTERS[id].name : CALLIN_BY_ID[id].name;
const loIcon = (id, size) => loIsBoost(id) ? getBoosterIcon(id, { size, tile: true }) : getStratagemIcon(id, { size, tile: true });
const loPrice = cost => '<span class="slo-price">' + [['c', 'sample-c'], ['r', 'sample-r']].filter(([k]) => cost[k]).map(([k, g]) => '<span' + (SAVE.samples[k] < cost[k] ? ' class="short"' : '') + '>' + TERM.glyph(g) + cost[k] + '</span>').join('') + '</span>';
const loPriceLabel = cost => cost.c + ' samples' + (cost.r ? ' and ' + cost.r + ' rare' : '');
const LO_ICO = { // the two stats: a clock and a stack of shells
  cd: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="M12 1.500a10.500 10.500 0 1 1 0 21 10.500 10.500 0 0 1 0-21zm0 2.800a7.700 7.700 0 1 0 0 15.400 7.700 7.700 0 0 0 0-15.400z"/><path d="M10.700 6.500h2.600v5l3.800 2.300-1.300 2.200-5.100-3.100z"/></svg>',
  uses: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.500 9.500Q2.500 5 5 2.500 7.500 5 7.500 9.500V18h-5zM9.500 9.500Q9.500 5 12 2.500 14.500 5 14.500 9.500V18h-5zM16.500 9.500Q16.500 5 19 2.500 21.500 5 21.500 9.500V18h-5zM2.500 19.500h5v2.500h-5zM9.500 19.500h5v2.500h-5zM16.500 19.500h5v2.500h-5z"/></svg>',
};
function loSlotHtml(i) { // i = 0..4, or MAX_LOADOUT for the booster
  const boost = i === MAX_LOADOUT, id = boost ? loBooster() : LO.slots[i], on = boost ? LO.fam === LO_BOOSTER : LO.fam !== LO_BOOSTER && i === LO.active;
  return '<button class="slo-slot' + (on ? ' act on' : '') + (id ? '' : ' empty') + (boost ? ' slo-bslot' : '') + '" data-slot="' + i + '" data-nav data-ring="off" aria-pressed="' + on + '" aria-label="' + (boost ? 'Booster' : 'Slot ' + (i + 1)) + ': ' + (id ? loName(id) : 'empty') + '">' +
    (id ? loIcon(id, 56) + '<b>' + loName(id) + '</b>' : '<i class="slo-plus"></i>') + '</button>';
}
const loSlotsHtml = () => Array.from({ length: MAX_LOADOUT + 1 }, (_, i) => loSlotHtml(i)).join('');
const loFams = () => loSections().concat({ k: LO_BOOSTER, name: 'BOOSTERS' });
const loFamsHtml = () => loFams().map(f => '<button class="slo-fam' + (f.k === LO.fam ? ' on' : '') + '" data-fam="' + f.k + '" data-nav data-ring="off" aria-pressed="' + (f.k === LO.fam) + '">' + f.name + '</button>').join('');
function loCardHtml(id) {
  const cost = loCost(id), eq = loEquipped(id);
  return '<button class="slo-card' + (eq ? ' eq' : '') + (cost ? ' locked' : '') + (id === LO.pick ? ' sel' : '') + '" ' + (loIsBoost(id) ? 'data-boost' : 'data-id') + '="' + id + '" data-nav data-ring="off" aria-pressed="' + eq + '" aria-label="' + loName(id) + (cost ? ', locked, ' + loPriceLabel(cost) : '') + '">' +
    loIcon(id, 56) + '<b>' + loName(id) + '</b>' + (cost ? loPrice(cost) : '') + (eq ? '<i class="slo-eq">' + TERM.CHECK + '</i>' : '') + '</button>';
}
function loCardsHtml() { // what you own first, then what you can buy
  const ids = LO.fam === LO_BOOSTER ? Object.keys(BOOSTERS) : loSections().find(s => s.k === LO.fam).list.map(c => c.id);
  return ids.filter(id => !loCost(id)).concat(ids.filter(loCost)).map(loCardHtml).join('');
}
function loInfoHtml(id) {
  const c = CALLIN_BY_ID[id], boost = loIsBoost(id), cost = loCost(id), st = boost ? null : loStats(c);
  return '<h2>' + loName(id) + '</h2>' + (LO_LINE[id] ? '<p>' + LO_LINE[id] + '</p>' : '') +
    (boost ? '' : '<div class="slo-code" role="img" aria-label="Code: ' + [...c.code].map(k => ({ U: 'up', D: 'down', L: 'left', R: 'right' })[k]).join(', ') + '">' + arrowGlyphs(c.code, { size: 30 }) + '</div>' +
      '<div class="slo-stats"><span aria-label="Cooldown ' + st.cd + ' seconds">' + LO_ICO.cd + st.cd + ' s</span>' + (st.uses ? '<span aria-label="' + st.uses + ' uses">' + LO_ICO.uses + st.uses + '</span>' : '') + '</div>' +
      vehOptHtml(id)) + // a vehicle's weapon choice (13-vehicles)
    (cost ? '<button class="slo-buy' + (TERM.afford(cost) ? '' : ' poor') + '" id="loBuy" data-buy="' + id + '" data-nav data-ring="off" aria-label="Unlock for ' + loPriceLabel(cost) + '"><b>UNLOCK</b>' + loPrice(cost) + '</button>' : '');
}
function loScreenHtml() {
  loSync(); LO.hover = null;
  if (!LO.pick || !(CALLIN_BY_ID[LO.pick] || BOOSTERS[LO.pick])) LO.pick = LO.slots[LO.active] || LO.slots.find(Boolean) || loSections()[0].list[0].id;
  LO.fam = loFamOf(LO.pick);
  return '<div class="t-view slo" id="loScreen">' +
    '<div class="slo-l"><div class="slo-slots" id="loSlots">' + loSlotsHtml() + '</div><div class="slo-fams" id="loFams">' + loFamsHtml() + '</div>' +
      '<div class="t-scroll slo-grid" id="loGrid">' + loCardsHtml() + '</div></div>' +
    '<div class="slo-r"><div class="slo-stage" id="loStage"><canvas id="loPrev"></canvas><div id="loBPrev"></div></div><div class="slo-info" id="loInfo"></div></div>' +
  '</div>';
}

/* ---------- live updates ---------- */
const loEl = id => LO.root && LO.root.querySelector(loIsBoost(id) ? '[data-boost="' + id + '"]' : '[data-id="' + id + '"]');
/* redraws buttons one by one, so the focused one stays in the page and keeps its focus */
function loPatch(box, html) {
  const t = document.createElement('template'); t.innerHTML = html;
  const old = [...box.children], now = [...t.content.children];
  if (old.length !== now.length) { box.replaceChildren(...now); return; }
  now.forEach((n, i) => { for (const a of n.attributes) if (old[i].getAttribute(a.name) !== a.value) old[i].setAttribute(a.name, a.value); if (old[i].innerHTML !== n.innerHTML) old[i].innerHTML = n.innerHTML; });
}
function loRefresh() {
  if (!LO.root || !LO.root.isConnected) return;
  loPatch($('loSlots'), loSlotsHtml()); loPatch($('loFams'), loFamsHtml());
  for (const b of $('loGrid').children) { // in place: a card that was just bought doesn't jump to the front
    const t = document.createElement('template'); t.innerHTML = loCardHtml(b.dataset.id || b.dataset.boost); const n = t.content.firstChild;
    for (const a of ['class', 'aria-pressed', 'aria-label']) b.setAttribute(a, n.getAttribute(a));
    if (b.innerHTML !== n.innerHTML) b.innerHTML = n.innerHTML;
  }
  loInfo(true);
}
function loFam(k, focus) { // show another family
  if (k !== LO.fam) { LO.fam = k; $('loGrid').innerHTML = loCardsHtml(); $('loGrid').scrollTop = 0; }
  loRefresh();
  if (focus) TERM.focusItem($('loGrid').firstChild);
}
function loInfo(force) {
  const id = LO.hover || LO.pick, box = $('loInfo'); if (!box || !LO.root || !id || (!force && id === LO.shown)) return;
  const f = box.contains(document.activeElement) && document.activeElement.id;
  LO.shown = id; box.innerHTML = loInfoHtml(id); if (f && $(f)) $(f).focus({ preventScroll: true });
  const boost = loIsBoost(id), stage = $('loStage');
  stage.classList.toggle('boost', boost); stage.classList.toggle('locked', !!loCost(id));
  if (boost) { $('loBPrev').innerHTML = getBoosterIcon(id, { size: 148 }); return; }
  const c = CALLIN_BY_ID[id], spec = loSection(c).k === 'weapon' ? { kind: 'weapon', id: c.pod } : { kind: 'stratagem', id }; // a support weapon fires on its stand instead of arriving in a pod
  if (!LO.prev) LO.prev = Object.assign(startPreview($('loPrev'), spec), { item: id });
  else if (LO.prev.item !== id) { LO.prev.set(spec); LO.prev.item = id; }
}

/* ---------- actions ---------- */
function loPick(id, key) { // a click (key: pressed with the keyboard or a pad)
  AU.init(); LO.pick = id; LO.hover = null;
  if (loCost(id)) { AU.play('beep', 1); loRefresh(); if (key) TERM.focusItem($('loBuy')); return; }
  if (loIsBoost(id)) {
    if (id !== loBooster()) { SAVE.booster = id; saveGame(); }
    AU.play('lock', 1); loRefresh(); TERM.flash(LO.root.querySelector('.slo-bslot')); return;
  }
  if (!LO.aimed && LO.slots.includes(id)) LO.active = LO.slots.indexOf(id); // no slot chosen: a click on an equipped card takes it out
  const r = loAssign(LO.slots, LO.active, id);
  LO.slots = r.slots; LO.active = r.active; LO.aimed = false;
  AU.play(r.op === 'remove' ? 'beep' : 'lock', 1);
  loCommit(); loRefresh();
  if (r.op !== 'remove') TERM.flash(LO.root.querySelector('[data-slot="' + r.at + '"]'));
}
function loSlot(i) {
  AU.init(); AU.play('beep', 2);
  const boost = i === MAX_LOADOUT, id = boost ? loBooster() : LO.slots[i];
  if (!boost) { LO.active = i; LO.aimed = true; }
  if (id) { LO.pick = id; LO.hover = null; }
  loFam(id ? loFamOf(id) : LO.fam === LO_BOOSTER ? LO_SECTIONS[0].k : LO.fam);
  const card = id && loEl(id); if (card) card.scrollIntoView({ block: 'nearest' });
}
function loClear(i) {
  if (i >= MAX_LOADOUT || !LO.slots[i]) return;
  LO.slots[i] = null; LO.active = i; LO.aimed = false; AU.init(); AU.play('beep', 1); loCommit(); loRefresh();
}
function loBuy(id) { // one click: pay, and equip it when it's a booster or a slot is free
  const cost = loCost(id), focus = document.activeElement === $('loBuy');
  if (!cost || !TERM.spend(cost, $('loBuy'))) return false;
  SAVE.unlocked.push(id); AU.play('pickup'); LO.pick = id; LO.hover = null;
  if (loIsBoost(id)) SAVE.booster = id;
  else if (LO.slots.includes(null)) { const r = loAssign(LO.slots, LO.slots[LO.active] ? loFirstEmpty(LO.slots) : LO.active, id); LO.slots = r.slots; LO.active = r.active; LO.aimed = false; }
  loCommit(); loRefresh();
  const card = loEl(id); TERM.flash($('loStage')); TERM.flash(card);
  if (focus && card) TERM.focusItem(card); // the button is gone
  return true;
}

/* ---------- binding ---------- */
const loItem = el => { const b = el.closest('.slo-card, .slo-slot'); return !b ? null : b.dataset.id || b.dataset.boost || (+b.dataset.slot === MAX_LOADOUT ? loBooster() : LO.slots[+b.dataset.slot]); };
function bindLoadoutScreen(body) {
  const el = LO.root = body.querySelector('#loScreen'); LO.prev = null; LO.shown = null; LO.aimed = false;
  el.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.slot) loSlot(+b.dataset.slot);
    else if (b.dataset.fam) { AU.init(); AU.play('beep', 1); loFam(b.dataset.fam); }
    else if (b.dataset.buy) loBuy(b.dataset.buy);
    else if (b.classList.contains('slo-card')) loPick(loItem(b), !e.detail);
  };
  el.oncontextmenu = e => { const s = e.target.closest('.slo-slot'); if (s) { e.preventDefault(); loClear(+s.dataset.slot); } };
  el.onmousemove = e => { const id = loItem(e.target); if (id && id !== LO.hover) { LO.hover = id; loInfo(); } }; // not mouseover: a list scrolling under a resting mouse must not change the panel
  const out = () => { LO.hover = null; loInfo(); }; // back to the picked item, so its UNLOCK can be reached across other cards
  $('loGrid').onmouseleave = out; $('loSlots').onmouseleave = out;
  el.addEventListener('focusin', e => { // keyboard focus picks; the frame also moves focus along with the mouse, and that doesn't
    const id = loItem(e.target); if (!id || id === LO.pick || !e.target.matches(':focus-visible')) return;
    loEl(LO.pick)?.classList.remove('sel'); LO.pick = id; LO.hover = null; loEl(id)?.classList.add('sel'); loInfo();
  });
  loInfo(true);
}

TERM.add('loadout', {
  title: 'LOADOUT', order: 20,
  alias: { loadout: null, squad: null },
  render: loScreenHtml,
  bind: bindLoadoutScreen,
  leave: () => { if (LO.prev) LO.prev.stop(); LO.prev = LO.root = null; },
  onKey: e => {
    if (!LO.root || e.repeat) return false;
    if (e.code === 'KeyZ' || e.code === 'KeyC') {
      const f = loFams(), i = f.findIndex(x => x.k === LO.fam), a = document.activeElement;
      AU.init(); AU.play('beep', 1); loFam(f[(i + (e.code === 'KeyC' ? 1 : f.length - 1)) % f.length].k, !!a && a.classList.contains('slo-card')); return true;
    }
    if (e.code === 'Delete' || e.code === 'Backspace') { // the focused slot or card, else the active slot
      const a = document.activeElement, b = a && a.closest('.slo-card, .slo-slot'), i = !b ? LO.active : b.dataset.slot ? +b.dataset.slot : LO.slots.indexOf(b.dataset.id);
      if (i >= 0) loClear(i); return true;
    }
    return false;
  },
});
