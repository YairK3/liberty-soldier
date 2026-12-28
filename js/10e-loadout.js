/* ===================== Stratagem Loadout terminal (menu overhaul, section 5) =====================
   The home terminal of the ship (10d-term.js frame). Two tabs, walked in order:
   1 MISSION PREP: the planet column and mission briefing built from 10-hud's blocks (picker, objectives) beside a
   deployment summary and CONFIRM MISSION, which opens step 2. SQUAD LOADOUT stays locked (def.lockTab) until the
   mission is confirmed (LO.ready); a mission switch or a finished drop locks it again.
   2 SQUAD LOADOUT: five slots, the stratagem matrix grouped by family (each card shows its arrow code) and a
   preview column with stats, traits, unlock and DROP, which starts the mission. Esc goes back to MISSION PREP.
   A BOOSTER slot sits after the five stratagem slots, with a BOOSTERS family at the end of the matrix.
   Difficulty is not picked here: it is asked once on the first launch (diffFirst, 10f-bridge) and lives in Settings.
   Saves are unchanged: SAVE.loadout stays the compact list of up to MAX_LOADOUT ids; LO.slots keeps gaps
   (an emptied slot 2) only while the screen is open. Art comes from 10d-menu-art.js when it is loaded
   (getStratagemIcon, arrowGlyphs, startPreview); without it the game's iconBox, TERM.code and a small canvas
   preview stand in. */

/* ---------- data: sections, titles, stats, traits (pure, tested in logic.mjs) ---------- */
const LO_VEHICLE = new Set(['walker', 'rover']);
const LO_SECTIONS = [ // display order of the matrix; Z / C jump between them
  { k: 'weapon', name: 'Support weapons', fam: 'Support weapon', test: c => c.cat === 'weapon' && !LO_VEHICLE.has(c.pod) },
  { k: 'orbital', name: 'Orbital strikes', fam: 'Orbital', test: c => c.cat === 'strike' && !c.falcon },
  { k: 'falcon', name: 'Falcon hangar', fam: 'Falcon', test: c => c.cat === 'strike' && !!c.falcon },
  { k: 'defense', name: 'Defenses / sentries', fam: 'Defensive', test: c => c.cat === 'defense' },
  { k: 'pack', name: 'Backpacks', fam: 'Backpack', test: c => c.cat === 'pack' },
  { k: 'vehicle', name: 'Vehicles', fam: 'Vehicle', test: c => LO_VEHICLE.has(c.pod) },
  { k: 'supply', name: 'Logistics', fam: 'Logistics', test: c => c.cat === 'supply' },
];
const LO_OTHER = { k: 'other', name: 'Other', fam: 'Field', test: () => true }; // a stratagem added later still shows up
function loPickable(c) { return !!c && !c.bonus && c.kind !== 'extract'; } // the same rule as cleanLoadout
function loSection(c) { return LO_SECTIONS.find(s => s.test(c)) || LO_OTHER; }
function loSections() { // [{ k, name, list }] with only the pickable stratagems, empty sections dropped
  const out = LO_SECTIONS.concat(LO_OTHER).map(s => ({ k: s.k, name: s.name, list: [] }));
  for (const c of CALLINS) if (loPickable(c)) out.find(s => s.k === loSection(c).k).list.push(c);
  return out.filter(s => s.list.length);
}
/* support weapons show their model name (M-90 MACHINE GUN), the rest their stratagem name */
function loTitle(c) { const w = loSection(c).k === 'weapon' && WEAPONS[c.pod]; return (w ? w.name : c.name).toUpperCase(); }
/* seconds from the beacon landing to the first hit or the pod touching down, with the Hellpod Bay module */
function loCallIn(c) {
  const first = typeof firstImpact === 'function' && c.kind !== 'battery' ? firstImpact(c, 0, 0) : 0;
  return c.delay * (c.kind === 'pod' && hasModule('hellpod') ? 0.6 : 1) + first;
}
/* what the STATS block shows, scaled by the picked difficulty, modifiers, ship modules and perks like the game does */
function loStats(c) {
  const mul = typeof briefCdMul === 'function' ? briefCdMul() : 1;
  const callin = loCallIn(c);
  const cd = Math.round((c.falcon ? falconRearm(c) : callinCd(c)) * mul);
  const uses = c.falcon ? falconMax(c) : c.uses || Infinity;
  return { callin, cd, rearm: !!c.falcon, uses, usesTxt: c.falcon ? uses + ' CHARGES' : c.uses ? uses + ' PER MISSION' : 'UNLIMITED' };
}
const loSec = s => (s < 9.95 ? (Math.round(s * 10) / 10).toFixed(1) : String(Math.round(s))) + ' SEC';
const LO_TRAIT = { // our own words for what a stratagem does; the family, hellpod and support weapon armour come from data
  strafe: ['Line attack', 'Explosive'], cluster: ['Wide spread', 'Explosive'], napalm: ['Incendiary', 'Fire trail'], heavy: ['Anti-tank', 'Breaks nests', 'Danger close'],
  precision: ['Explosive', 'Anti-tank', 'Breaks nests'], barrage: ['Sustained barrage', 'Explosive', 'Danger close'], laser: ['Tracks targets', 'Ignores armour'],
  gas: ['Toxic cloud', 'Slows enemies', 'Ignores armour'], stun: ['Stuns', 'No damage'], lance: ['Seeks heavies', 'Anti-tank'],
  creep: ['Walking barrage', 'Explosive', 'Danger close'], veil: ['Smoke screen', 'Blocks sight'],
  sentry: ['Automated', 'Medium armour pen'], mortar: ['Automated', 'Indirect fire', 'Danger close'], rsentry: ['Automated', 'Anti-tank'],
  mines: ['Bug-triggered', 'Explosive', 'Danger close'], shield: ['Blocks fire', 'Heals'], hmgnest: ['Manned', 'Overheats'], atnest: ['Manned', 'Anti-tank'],
  barrier: ['Blocks enemies', 'Blocks fire'], stormrod: ['Chain lightning', 'Danger close'],
  walker: ['Armoured', 'Cannon and rockets'], rover: ['Fast', 'Roof gun'],
  jump: ['Mobility'], dog: ['Automated', 'Medium armour pen'], supplypack: ['Resupply', '4 uses'], shieldpack: ['Damage shield', 'Recharges'], pavise: ['Frontal shield', 'Recharges'],
  resupply: ['Ammo, grenades, stims'], flare: ['Illumination', 'Night and fog'],
  ccannon: ['Charge-up', 'No ammo'], tube: ['Single shot'], beam: ['Overheats'], kestrel: ['Lock-on'],
};
function loTraits(c) {
  const s = loSection(c), t = [{ weapon: 'Support weapon', orbital: 'Orbital strike', falcon: 'Falcon strike', defense: 'Defensive', pack: 'Backpack', vehicle: 'Vehicle', supply: 'Supply drop' }[s.k] || 'Stratagem'];
  if (c.kind === 'pod') t.push('Hellpod');
  const w = s.k === 'weapon' && WEAPONS[c.pod];
  if (w) { // the same armour wording as the weapon stats (Light / Medium / Heavy / Anti-tank / Ignores armour)
    const pen = (weaponStats(w).find(r => r[0] === 'Armour pen') || [])[1];
    if (pen) t.push(/anti-tank|ignores/i.test(pen) ? pen.replace(/ \(direct hit\)/, '') : pen + ' armour pen');
    if (w.blast) t.push('Explosive');
    if (w.flame) t.push('Incendiary');
    if (w.pierce) t.push('Piercing');
    if (w.arc) t.push('Chain lightning');
    if (w.backblast) t.push('Backblast');
  }
  for (const x of LO_TRAIT[c.id] || []) t.push(x);
  const seen = new Set();
  return t.filter(x => { const k = x.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 5).map(x => x.toUpperCase());
}
/* one pick on the matrix. slots: MAX_LOADOUT ids or null, active: the slot the pick goes into.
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
const loFirstEmpty = s => { const i = s.indexOf(null); return i < 0 ? 0 : i; };

/* ---------- state ---------- */
const LO = { slots: null, active: 0, focus: null, hover: null, sec: 0, prev: null, flash: -1, root: null, ready: false }; // ready: the mission was confirmed
function loSync() { // follow SAVE.loadout when it changed outside this screen (presets, import, restart)
  if (!LO.slots || LO.slots.filter(Boolean).join() !== SAVE.loadout.join()) { LO.slots = loPadSlots(SAVE.loadout); LO.active = loFirstEmpty(LO.slots); }
}
function loCommit() {
  SAVE.loadout = LO.slots.filter(Boolean); saveGame(); if (typeof buildActive === 'function') buildActive();
  if (typeof bindLoadout === 'function') bindLoadout(); // the old tray and the rail badge (it also refreshes the header)
}
function loCost(id) { return isUnlocked(id) ? null : UNLOCK_COST[id] || null; }
function loAfford(cost) { return !cost || (SAVE.samples.c >= cost.c && SAVE.samples.r >= (cost.r || 0)); }
/* requisition with samples, the same price list as before; a bought stratagem drops into an empty active slot */
function loBuy(id) {
  const cost = loCost(id); if (!cost) return true;
  if (!loAfford(cost)) return false;
  SAVE.samples.c -= cost.c; SAVE.samples.r -= cost.r || 0; SAVE.unlocked.push(id); (SAVE.loSeen || (SAVE.loSeen = [])).push(id); // you are looking at it: no NEW mark
  if (!LO.slots[LO.active] && !LO.slots.includes(id)) LO.slots = loAssign(LO.slots, LO.active, id).slots, LO.active = loFirstEmpty(LO.slots), LO.flash = LO.slots.indexOf(id);
  loCommit();
  return true;
}
const loCmp = () => typeof TERM !== 'undefined' && !!TERM.compare; // Tab: compare with the active slot's stratagem
/* open the terminal on a slot (the old Loadout tray uses it) */
function loOpen(slot) {
  LO.slots = loPadSlots(SAVE.loadout);
  LO.active = slot == null ? loFirstEmpty(LO.slots) : clamp(slot | 0, 0, MAX_LOADOUT - 1);
  LO.focus = LO.slots[LO.active] || null;
  TERM.go('loadout', 'squad');
  LO.root?.querySelector('.slo-slot[data-slot="' + LO.active + '"]')?.focus({ preventScroll: true }); // keyboard / pad users carry on from that slot
}

/* ---------- art hooks (10d-menu-art.js when present) ---------- */
function loIcon(c, size) {
  if (typeof getStratagemIcon === 'function') return getStratagemIcon(c.id, { size, tile: true });
  return iconBox(c.icon, c.cat);
}
function loArrows(code, size) {
  if (typeof arrowGlyphs === 'function') return arrowGlyphs(code, size ? { size } : undefined);
  return TERM.code(code);
}
const LO_LOCK = '<svg viewBox="0 0 12 12"><path d="M3.5 5V3.6a2.5 2.5 0 0 1 5 0V5H10v6H2V5zm1.5 0h2V3.6a1 1 0 0 0-2 0z"/></svg>';
const LO_PLUS = '<svg viewBox="0 0 24 24"><path d="M10.5 3h3v7.5H21v3h-7.5V21h-3v-7.5H3v-3h7.5z"/></svg>';

/* ---------- markup ---------- */
function loSlotCls(i) { const c = LO.slots[i], act = i === LO.active; return 'slo-slot' + (c ? ' full' : ' empty') + (act ? ' act on' : ''); }
function loSlotInner(i) {
  const c = CALLIN_BY_ID[LO.slots[i]], act = i === LO.active;
  return '<span class="slo-sh"><b>SLOT ' + (i + 1) + '</b>' + (c && act ? '<em>CLEAR</em>' : '') + '</span>' +
    (c ? '<span class="slo-sic">' + loIcon(c, 48) + '</span><span class="slo-sn">' + c.name.toUpperCase() + '</span>'
      : '<span class="slo-sic slo-plus">' + LO_PLUS + '</span><span class="slo-sn">' + (act ? 'SELECT STRATAGEM' : 'EMPTY') + '</span>');
}
function loSlotLabel(i) { const c = CALLIN_BY_ID[LO.slots[i]]; return 'Slot ' + (i + 1) + (c ? ': ' + c.name : ', empty'); }
function loSlotHtml(i) {
  return '<button class="' + loSlotCls(i) + '" data-slot="' + i + '" data-nav aria-pressed="' + (i === LO.active) + '" aria-label="' + loSlotLabel(i) + '">' + loSlotInner(i) + '</button>';
}
function loCardCls(c) { const cost = loCost(c.id); return 'slo-card' + (LO.slots.includes(c.id) ? ' eq' : '') + (cost ? ' locked' + (loAfford(cost) ? ' can' : '') : ''); }
function loCardLabel(c) { const j = LO.slots.indexOf(c.id); return c.name + (j >= 0 ? ', slot ' + (j + 1) : loCost(c.id) ? ', locked' : ''); }
function loCardInner(c) {
  const j = LO.slots.indexOf(c.id), cost = loCost(c.id);
  return '<span class="slo-cic">' + loIcon(c, 32) + '</span>' +
    '<span class="slo-cn">' + c.name.toUpperCase() + '</span>' +
    (cost ? '<span class="slo-cost">' + LO_LOCK + cost.c + '<i class="t-g c"></i>' + (cost.r ? cost.r + '<i class="t-g r"></i>' : '') + '</span>' // a locked card shows its price where the code goes
      : '<span class="slo-code">' + loArrows(c.code, 10) + '</span>') +
    (j >= 0 ? '<i class="slo-badge" title="Slot ' + (j + 1) + '">' + (j + 1) + '</i>' : '') + prepCardExtra(c.id, cost); // NEW, goal pin, saving bar, gap dot (10h-prep)
}
function loCardHtml(c) { return '<button class="' + loCardCls(c) + '" data-id="' + c.id + '" data-nav aria-label="' + loCardLabel(c) + '">' + loCardInner(c) + '</button>'; }
function loSecCount(s) { return s.list.filter(c => LO.slots.includes(c.id)).length + '/' + s.list.length; }
function loGridHtml() {
  return loSections().map((s, i) => '<section class="slo-sec" data-sec="' + i + '" data-k="' + s.k + '"><h4 class="slo-h"><span>' + s.name.toUpperCase() + '</span><em>' + loSecCount(s) + '</em></h4>' +
    '<div class="slo-grid">' + prepOrder(s.list).map(loCardHtml).join('') + '</div></section>').join('') + loBoostSecHtml(loSections().length);
}
/* [Z] FAMILY ••••••• [C]: the keycaps and dots go through the frame's category keys (cats / onCat) */
function loCatBarHtml() {
  const secs = loFams(), s = secs[clamp(LO.sec, 0, secs.length - 1)];
  return TERM.kc('Z', ' data-key="KeyZ" role="button" title="Previous family"') +
    '<b id="loCatName">' + s.name.toUpperCase() + '<small>' + (LO.sec + 1) + ' / ' + secs.length + '</small></b>' +
    '<span class="slo-dots">' + secs.map((x, i) => '<i class="' + (i === LO.sec ? 'on' : '') + '" data-tcat="' + x.k + '" title="' + x.name + '"></i>').join('') + '</span>' +
    TERM.kc('C', ' data-key="KeyC" role="button" title="Next family"');
}
/* the info column: the hovered card, else the focused one, else the active slot's stratagem */
function loShown() {
  return CALLIN_BY_ID[LO.hover] || CALLIN_BY_ID[LO.focus] || CALLIN_BY_ID[LO.slots[LO.active]] || CALLIN_BY_ID[LO.slots.find(Boolean)] || loSections()[0].list[0];
}
function loDelta(v, base, lowerIsBetter, unit) {
  if (base == null || v === base || !isFinite(v) || !isFinite(base)) return '';
  const d = v - base, good = lowerIsBetter ? d < 0 : d > 0;
  return '<em class="slo-d ' + (good ? 'up' : 'dn') + '">' + (d > 0 ? '+' : '−') + (unit ? loSec(Math.abs(d)).replace(' SEC', '') : Math.abs(d)) + '</em>';
}
function loInfoHtml(c) {
  const s = loSection(c), st = loStats(c), j = LO.slots.indexOf(c.id), cost = loCost(c.id);
  const vs = loCmp() && CALLIN_BY_ID[LO.slots[LO.active]] && LO.slots[LO.active] !== c.id ? CALLIN_BY_ID[LO.slots[LO.active]] : null, b = vs && loStats(vs);
  const desc = typeof promptText === 'function' ? promptText(c.desc) : c.desc;
  let act;
  if (cost) act = '<div class="slo-buy">' + TERM.cost(cost, { need: true }) + TERM.btn('UNLOCK STRATAGEM', { kind: 'amber', id: 'loBuy', attrs: ' data-buy="' + c.id + '"' + (loAfford(cost) ? '' : ' data-poor') }) + prepPinHtml(c.id) + '</div>';
  else if (j >= 0) act = TERM.owned('EQUIPPED · SLOT ' + (j + 1));
  else act = '<div class="slo-avail">' + (LO.slots[LO.active] ? 'REPLACES SLOT ' : 'ASSIGN TO SLOT ') + (LO.active + 1) + TERM.kc('Enter') + '</div>';
  return TERM.titleBlock(s.fam.toUpperCase() + ' STRATAGEM' + (vs ? ' <i>VS ' + vs.name.toUpperCase() + '</i>' : ''), loTitle(c), desc) +
    '<div class="t-panel flat slo-box">' + TERM.div('STATS', vs ? 'COMPARE' : '') + '<div class="t-kvs cols">' +
      TERM.kv('CALL-IN TIME', loSec(st.callin) + loDelta(st.callin, b && b.callin, true, true)) +
      TERM.kv(st.rearm ? 'REARM' : 'COOLDOWN', st.cd + ' SEC' + loDelta(st.cd, b && b.cd, true)) +
      TERM.kv('USES', st.usesTxt + loDelta(st.uses, b && b.uses, false)) +
    '</div></div>' +
    '<div class="t-panel flat slo-box">' + TERM.div('STRATAGEM TRAITS', prepLifts(c.id).length ? 'FILLS: ' + prepLifts(c.id).map(prepLabel).join(', ') : '') + TERM.traits(loTraits(c)) + '</div>' +
    '<div class="t-panel flat slo-box slo-call">' + TERM.div('CALL-IN CODE', c.code.length + ' INPUTS') +
      '<div class="slo-pad"><span class="slo-hold">HOLD ' + TERM.kc('Space') + '</span><span class="slo-keys">' + [...c.code].map(k => '<i class="slo-k">' + loArrows(k, 16) + '</i>').join('') + '</span></div></div>' + act;
}
/* the step buttons: CONFIRM MISSION on MISSION PREP, DROP on SQUAD LOADOUT. A glyph block, the action and a live
   sub line, and chevrons that run toward the next step; .go sweeps the amber fill across before the action runs */
const LO_GO_GLYPH = {
  prep: '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 2.6a7.4 7.4 0 1 0 0 14.8 7.4 7.4 0 0 0 0-14.8z"/><path d="M11 0h2v6h-2zM11 18h2v6h-2zM0 11h6v2H0zM18 11h6v2h-6z"/><circle cx="12" cy="12" r="2.2"/></svg>',
  squad: '<svg viewBox="0 0 24 24"><path d="M12 1.5l4.5 6V17l-4.5 3-4.5-3V7.5z"/><path d="M7.5 12L4 15.5V19l3.5-1.6zM16.5 12l3.5 3.5V19l-3.5-1.6z"/><path d="M10 20.6h4L12 24z"/></svg>',
};
function loGoSub(tab) {
  if (tab === 'prep') return loPlanetName() + ' · ' + DIFFS[loDeploy().di].name.toUpperCase();
  const n = SAVE.loadout.length;
  return n + '/' + MAX_LOADOUT + ' STRATAGEMS · ' + BOOSTERS[loBoostId()].name.toUpperCase();
}
function loConfirmHtml(tab) {
  const prep = tab === 'prep', dis = !prep && !SAVE.loadout.length;
  return '<button class="t-btn slo-go slo-confirm ' + (prep ? 'is-prep' : 'is-drop') + '" id="playBtn" data-nav data-step="' + (prep ? 'prep' : 'squad') + '"' + (dis ? ' disabled' : '') + '>' +
    '<span class="fill"></span>' +
    '<span class="slo-go-g">' + LO_GO_GLYPH[prep ? 'prep' : 'squad'] + '</span>' +
    '<span class="slo-go-t"><small class="slo-go-k">' + (prep ? 'STEP 1 OF 2' : 'STEP 2 OF 2') + '</small><b>' + (prep ? 'CONFIRM MISSION' : 'DROP INTO PLANET') + '</b><small class="slo-go-s">' + loGoSub(prep ? 'prep' : 'squad') + '</small></span>' +
    '<span class="slo-go-a" aria-hidden="true"><i></i><i></i><i></i></span>' +
  '</button>';
}
function loPlanetName() { try { return String(G.world.name || '').toUpperCase(); } catch (e) { return ''; } }
function loadoutSquadHtml() {
  loSync(); prepSeenInit();
  return '<div class="t-view slo" id="loScreen">' +
    '<div class="slo-l">' +
      '<div class="slo-slots slo-b6">' + LO.slots.map((_, i) => loSlotHtml(i)).join('') + loBoostSlotHtml() + '</div>' +
      prepReadyHtml() +
      '<div class="slo-cat" id="loCat">' + loCatBarHtml() + '</div>' +
      '<div class="t-scroll slo-scroll" id="loGrid">' + loGridHtml() + '</div>' +
    '</div>' +
    '<div class="slo-r">' +
      TERM.stage('<canvas id="loPrev" width="560" height="200"></canvas><div class="slo-bprev" id="loBPrev" aria-hidden="true"></div>', 'grid slo-prev', 'LIVE FEED · ' + SHIP_NAME.toUpperCase()) +
      '<div class="slo-info" id="loInfo">' + loInfoHtml(loShown()) + '</div>' +
      loConfirmHtml('squad') +
    '</div>' +
  '</div>';
}

/* ---------- live updates: patch elements in place so keyboard focus stays where it is ---------- */
function loRefresh() {
  const root = LO.root; if (!root || !root.isConnected) return;
  for (const b of root.querySelectorAll('.slo-slot')) { const i = +b.dataset.slot; b.className = loSlotCls(i); b.setAttribute('aria-pressed', i === LO.active); b.setAttribute('aria-label', loSlotLabel(i)); b.innerHTML = loSlotInner(i); }
  for (const b of root.querySelectorAll('.slo-card[data-id]')) { const c = CALLIN_BY_ID[b.dataset.id]; b.className = loCardCls(c); b.setAttribute('aria-label', loCardLabel(c)); b.innerHTML = loCardInner(c); }
  const secs = loSections();
  for (const h of root.querySelectorAll('.slo-sec')) { const s = secs[+h.dataset.sec]; if (s) h.querySelector('.slo-h em').textContent = loSecCount(s); }
  loBoostRefresh(root);
  prepReadySync();
  loConfirmSync();
  if (LO.flash >= 0) { TERM.flash(root.querySelector('.slo-slot[data-slot="' + LO.flash + '"]')); LO.flash = -1; }
  loInfo();
}
function loConfirmSync() {
  const cf = $('playBtn'); if (!cf || !cf.classList.contains('slo-go')) return;
  const tab = cf.dataset.step, s = cf.querySelector('.slo-go-s');
  if (tab === 'squad') cf.disabled = !SAVE.loadout.length;
  if (s) s.textContent = loGoSub(tab);
}
let loInfoId = null;
function loInfo(force) {
  if (loBoostInfo(force)) return; // a hovered or focused booster has its own info
  const c = loShown(), box = $('loInfo'); if (!box || !c) return;
  if (LO.hover || LO.focus) prepSaw(c.id);
  const key = c.id + '|' + loCmp() + '|' + LO.slots.join() + '|' + LO.active + '|' + SAVE.samples.c + '|' + SAVE.samples.r;
  if (!force && key === loInfoId) return;
  loInfoId = key; box.innerHTML = loInfoHtml(c);
  loPreview(c.id);
}
/* the preview stage: 10d-menu-art's scene when it draws one, else the fallback beam and pod */
function loPreview(id) {
  const cv = $('loPrev'); if (!cv) return;
  if (LO.prev && LO.prev.cv === cv) { if (LO.prev.id !== id) { LO.prev.id = id; LO.prev.h.set({ kind: 'stratagem', id }); } return; }
  loStopPreview();
  const p = LO.prev = { cv, id, h: null };
  if (typeof startPreview === 'function') {
    p.h = startPreview(cv, { kind: 'stratagem', id });
    setTimeout(() => { // a scene that drew nothing (art kit without scenes yet) hands over to the fallback
      if (LO.prev !== p || !cv.isConnected) return;
      let blank = true; try { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; for (let i = 3; i < d.length; i += 4 * 97) if (d[i]) { blank = false; break; } } catch (e) { blank = false; }
      if (blank) { try { p.h.stop(); } catch (e) { /* no-op handle */ } p.h = loFallbackPreview(cv, p.id); }
    }, 450);
  } else p.h = loFallbackPreview(cv, id);
}
function loStopPreview() { if (LO.prev) { try { LO.prev.h && LO.prev.h.stop(); } catch (e) { /* the old canvas is gone */ } LO.prev = null; } }
const loMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
/* Z / C or a dot: scroll the matrix to that family */
function loJumpTo(k) {
  const grid = $('loGrid'); if (!grid) return;
  const h = grid.querySelector('.slo-sec[data-k="' + k + '"]'); if (!h) return;
  LO.sec = +h.dataset.sec; LO.spyLock = performance.now() + 450;
  grid.scrollTo({ top: h.offsetTop - grid.offsetTop - 2, behavior: loMotion() });
  loCatSync();
  const a = document.activeElement; if (a && a.classList && a.classList.contains('slo-card')) { const f = h.querySelector('.slo-card'); if (f) f.focus({ preventScroll: true }); } // keyboard users land on the family's first card
}
function loCatSync() {
  const secs = loFams(), bar = $('loCat'); if (!bar) return;
  bar.innerHTML = loCatBarHtml();
  if (typeof TERM !== 'undefined') TERM.st.cats['loadout:squad'] = secs[LO.sec].k; // so the frame's Z / C step from here
}
function loSpy() { // the family bar follows the scroll
  const grid = $('loGrid'); if (!grid || performance.now() < (LO.spyLock || 0)) return;
  const top = grid.scrollTop + Math.min(70, grid.clientHeight / 4); let k = 0;
  for (const h of grid.querySelectorAll('.slo-sec')) if (h.offsetTop - grid.offsetTop <= top) k = +h.dataset.sec;
  if (grid.scrollTop > 0 && grid.scrollTop + grid.clientHeight >= grid.scrollHeight - 2) { // at the bottom the last families can't reach the top
    const vis = h => { const y = h.offsetTop - grid.offsetTop; return y >= grid.scrollTop - 2 && y <= grid.scrollTop + grid.clientHeight - 30; };
    const cur = grid.querySelector('.slo-sec[data-sec="' + LO.sec + '"]');
    if (cur && vis(cur)) k = LO.sec; // a family picked with Z / C stays named while its header is in view
    else for (const h of grid.querySelectorAll('.slo-sec')) if (vis(h)) k = +h.dataset.sec; // else the last one in view
  }
  if (k !== LO.sec) { LO.sec = k; loCatSync(); }
}

/* ---------- actions ---------- */
function loPick(id) {
  AU.init();
  const c = CALLIN_BY_ID[id]; if (!loPickable(c)) return;
  if (loCost(id)) { LO.focus = id; LO.hover = null; loInfo(true); AU.play('beep', 1); TERM.flash($('loBuy')); return; } // the info column shows this card's UNLOCK, not a card the mouse rests on
  const r = loAssign(LO.slots, LO.active, id);
  LO.slots = r.slots; LO.active = r.active; LO.focus = id; PREP.undo = null; // your own pick: R suggests again
  if (r.op !== 'remove') LO.flash = r.at;
  AU.play(r.op === 'remove' ? 'beep' : 'lock', 1);
  loCommit(); loRefresh();
}
function loSlot(i) {
  AU.init();
  if (i === LO.active && LO.slots[i]) { LO.slots[i] = null; PREP.undo = null; AU.play('beep', 1); loCommit(); }
  else { LO.active = i; AU.play('beep', 2); }
  LO.focus = LO.slots[i] || LO.focus;
  loRefresh();
}
function loClear(i) { if (!LO.slots[i]) return; LO.slots[i] = null; LO.active = i; PREP.undo = null; AU.init(); AU.play('beep', 1); loCommit(); loRefresh(); }
function loTryBuy(id) {
  AU.init();
  const card = LO.root && LO.root.querySelector('.slo-card[data-id="' + id + '"]'), cost = loCost(id);
  if (!cost) return true;
  if (!loAfford(cost)) { AU.play('err'); TERM.shake($('loBuy')); TERM.shake(card); TERM.toast('Not enough samples', true); return false; }
  const onBtn = document.activeElement && document.activeElement.id === 'loBuy'; // the info column is redrawn: keyboard focus goes back to the card
  loBuy(id); AU.play('pickup'); LO.focus = id;
  TERM.chrome(true); TERM.toast(CALLIN_BY_ID[id].name + ' unlocked');
  loRefresh(); TERM.flash(card, true);
  if (onBtn && card) card.focus({ preventScroll: true });
  return true;
}
/* MISSION PREP: confirm the mission and move on to SQUAD LOADOUT. SQUAD LOADOUT: drop. */
function loConfirm() {
  const btn = $('playBtn'), prep = !!btn && btn.dataset.step === 'prep';
  if (!prep && !SAVE.loadout.length) { AU.init(); AU.play('err'); TERM.shake(btn); TERM.toast('Pick at least one stratagem', true); return; }
  if (!btn || btn.classList.contains('go')) return;
  AU.init(); AU.play('lock');
  btn.classList.add('go'); // the amber fill sweeps across, then the next step
  if (prep) { LO.ready = true; setTimeout(() => { if (btn.isConnected && G.state === 'menu') TERM.go('loadout', 'squad'); }, 300); return; }
  setTimeout(() => { if (btn.isConnected && G.state === 'menu') deploy(); }, 380);
}
/* arrows / WASD on SQUAD LOADOUT: the frame's navMove scoring, but cards scrolled out of the matrix only count when
   moving from another card (so the matrix scrolls row by row), a target must lie past the focused item's edge, and
   one that doesn't line up with it must sit within 45° of the direction (no jumps from a card up to a slot) */
function loNav(dx, dy) {
  const root = LO.root, grid = $('loGrid'); if (!root || !grid) return false;
  const items = [...root.querySelectorAll('[data-nav]:not([disabled])')].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
  const cur = items.includes(document.activeElement) ? document.activeElement : null;
  if (!cur) { const on = root.querySelector('.slo-slot.act') || items[0]; if (on) TERM.focusItem(on); return true; }
  const g = grid.getBoundingClientRect(), inGrid = grid.contains(cur), a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bs = Infinity;
  for (const e of items) {
    if (e === cur) continue;
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (!inGrid && grid.contains(e) && (y < g.top || y > g.bottom)) continue;
    const along = dx ? (x - ax) * dx : (y - ay) * dy, across = dx ? Math.abs(y - ay) : Math.abs(x - ax);
    const edge = dx > 0 ? r.left - a.right : dx < 0 ? a.left - r.right : dy > 0 ? r.top - a.bottom : a.top - r.bottom;
    const overlap = dx ? (r.bottom > a.top + 2 && r.top < a.bottom - 2) : (r.right > a.left + 2 && r.left < a.right - 2);
    if (along <= 2 || edge < -4 || (!overlap && across > along)) continue;
    const s = along + across * (overlap ? 0.3 : 2.5);
    if (s < bs) { bs = s; best = e; }
  }
  if (best) { TERM.focusItem(best); AU.init(); AU.play('beep', 0); }
  return true;
}

/* ---------- binding ---------- */
function bindConfirm(root) {
  const b = root.querySelector('#playBtn'); if (!b) return;
  b.addEventListener('pointerdown', e => { if (!e.isTrusted) loConfirm(); }); // a pad's Enter (12-controls menuPad) presses it this way
}
function bindLoadoutSquad(root) {
  LO.root = root.querySelector('#loScreen') || root; LO.hover = null; loInfoId = null; PREP.undo = null; LO.ready = true; // reached the loadout: the step stays open
  const el = LO.root;
  el.onclick = e => { // the family bar's dots and Z/C keycaps are the frame's (data-tcat / data-key)
    const slot = e.target.closest('.slo-slot'), card = !slot && e.target.closest('.slo-card'), buy = !slot && !card && e.target.closest('[data-buy]');
    if (slot) loSlot(+slot.dataset.slot);
    else if (card) loPick(card.dataset.id);
    else if (buy) loTryBuy(buy.dataset.buy);
    else if (e.target.closest('#loSuggest')) prepSuggestToggle();
    else if (e.target.closest('#loPresets')) prepPresets();
    else if (e.target.closest('#loPin')) prepPin(e.target.closest('#loPin').dataset.pin);
    else if (e.target.closest('#playBtn')) loConfirm();
  };
  el.oncontextmenu = e => { const slot = e.target.closest('.slo-slot'); if (slot) { e.preventDefault(); loClear(+slot.dataset.slot); } }; // loClear skips an empty slot
  el.onmousemove = e => { // not mouseover: that also fires when keyboard focus scrolls the matrix under a resting mouse, and the info column would jump to that card
    const card = e.target.closest('.slo-card, .slo-slot.full'); const id = card ? card.dataset.id || LO.slots[+card.dataset.slot] : null;
    if (id && id !== LO.hover) { LO.hover = id; loInfo(); }
  };
  el.addEventListener('focusin', e => { // arrows / WASD move focus (10d-term navMove); the info column follows it
    const t = e.target, id = t.dataset && (t.dataset.id || (t.dataset.slot != null && LO.slots[+t.dataset.slot]));
    if (id) { LO.focus = id; LO.hover = null; loInfo(); }
  });
  const grid = $('loGrid');
  if (grid) { grid.onmouseleave = () => { LO.hover = null; loInfo(); }; grid.onscroll = loSpy; }
  el.querySelector('.slo-slots').onmouseleave = () => { LO.hover = null; loInfo(); };
  bindConfirm(el);
  loInfo(true);
  // keep the active slot's family in view when the screen opens
  const c = CALLIN_BY_ID[LO.slots[LO.active]]; if (c && grid) { const sec = grid.querySelector('.slo-card[data-id="' + c.id + '"]')?.closest('.slo-sec'); if (sec) grid.scrollTop = Math.max(0, sec.offsetTop - grid.offsetTop - 2); }
  LO.spyLock = 0; loSpy(); loCatSync();
  loBoostBind(el);
}

/* ---------- booster slot and BOOSTERS family ----------
   One booster per drop (SAVE.booster, always set). Its slot sits after the five stratagem slots; clicking it scrolls
   the matrix to the BOOSTERS family at the end and focuses the equipped card. Booster cards and the slot carry
   data-boost (never data-id), so they never go through loAssign; LO.hover / LO.focus hold 'b:' + id while one is
   shown. Locked boosters (UNLOCK_COST + SAVE.unlocked, like the old picker) are bought with the same UNLOCK button,
   which also equips them. Art: getBoosterIcon (10d-menu-art) when it exists, else the glyphs below. */
const LO_BOOST = { // our own words: card tag, family, EFFECT rows (numbers from the hooks in 04-entities, 05-callins, 06e-terrain) and traits
  vitals: { tag: '−20% DAMAGE', fam: 'SURVIVAL', fx: [['DAMAGE TAKEN', '−20%'], ['WORKS ON', 'EVERY HIT']], tr: ['Survival', 'Always on'] },
  lungs: { tag: 'MORE STAMINA', fam: 'MOBILITY', fx: [['SPRINT DRAIN', '−36%'], ['RECOVERY', '+40%']], tr: ['Mobility', 'Stamina'] },
  packed: { tag: 'FULL KIT ON DROP', fam: 'LOGISTICS', fx: [['MAGAZINES', 'FULL'], ['GRENADES', 'FULL'], ['STIMS', 'FULL']], tr: ['Logistics', 'On reinforce'] },
  budget: { tag: '+2 REINFORCEMENTS', sn: 'EXTRA REINF.', fam: 'LOGISTICS', fx: [['REINFORCEMENTS', '+2'], ['EVERY', 'MISSION']], tr: ['Logistics', 'Reinforcements'] },
  surefoot: { tag: 'NO TERRAIN SLOW', fam: 'MOBILITY', fx: [['MUD · WATER', 'NO SLOW'], ['DEEP SNOW', 'NO SLOW'], ['TREMORS', 'NO SLOW']], tr: ['Mobility', 'Terrain'] },
  lastwind: { tag: 'SPRINT ON HEALTH', fam: 'MOBILITY', fx: [['OUT OF BREATH', 'SPRINT ON'], ['COST', '7 HP / SEC'], ['STOPS AT', '25 HP']], tr: ['Mobility', 'Costs health'] },
  muffle: { tag: 'SLOWER ALARMS', fam: 'STEALTH', fx: [['CALL FOR HELP', '5 SEC'], ['NORMALLY', '3 SEC']], tr: ['Stealth', 'Delays breaches'] },
  sense: { tag: 'SAMPLES ON MAP', fam: 'RECON', fx: [['RANGE', '90 M'], ['SHOWN ON', 'MINIMAP'], ['IN THE FIELD', 'BRIGHTER']], tr: ['Recon', 'Samples'] },
  pilot: { tag: 'HERON −15 SEC', fam: 'EXTRACTION', fx: [['EXTRACTION', '45 SEC'], ['NORMALLY', '60 SEC']], tr: ['Extraction', 'Faster pickup'] },
  rush: { tag: 'STIM SPRINT', fam: 'COMBAT', fx: [['AFTER A STIM', '6 SEC'], ['RUN SPEED', '+20%'], ['STAMINA', 'NO DRAIN']], tr: ['Mobility', 'Stims'] },
};
const LO_BOOST_C = ['#b48cff', 'rgba(52,30,92,.85)']; // booster tiles: violet, apart from the four stratagem colours
const LO_BOOST_ICON = { // 48×48 glyphs in the stratagem icon style (class h = cream highlight)
  vitals: '<path d="M24 42C11 33 5 26 5 17.5a9.5 9.5 0 0 1 19-3.5 9.5 9.5 0 0 1 19 3.5C43 26 37 33 24 42z"/><path class="h" d="M21.5 17h5v5.5H32v5h-5.5V33h-5v-5.5H16v-5h5.5z"/>',
  lungs: '<path d="M20.5 15C13 12 7 20 6.5 30c-.4 7 2 10.5 6.5 10 5-.5 7.5-4 7.5-9z"/><path d="M27.5 15c7.5-3 13.5 5 14 15 .4 7-2 10.5-6.5 10-5-.5-7.5-4-7.5-9z"/><path class="h" d="M22.5 4h3v14.5l4.5 4.5-2 2-4-4-4 4-2-2 4.5-4.5z"/>',
  packed: '<path d="M17 3h14l5 9v23l-6 10H18l-6-10V12z"/><path class="h" d="M15.5 18h17v13h-17z"/><path d="M18 29v-6.5l2-3 2 3V29zM22.5 29v-6.5l2-3 2 3V29zM27 29v-6.5l2-3 2 3V29z"/>',
  budget: '<path d="M14 9a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM3 41c0-9.5 4.5-16 11-16s11 6.5 11 16z"/><path d="M27 13a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM16 44c0-9.5 4.5-15.5 11-15.5S38 34.5 38 44z"/><path class="h" d="M37 3h4v6h6v4h-6v6h-4v-6h-6V9h6z"/>',
  surefoot: '<path d="M13 4h13v19l12.5 5.5c3.5 1.5 5.5 4 5.5 7.5v3H9l1.5-12z"/><path class="h" d="M9 41h35v3.5h-4l-1.5 2.5h-3L34 44.5h-7L25.5 47h-3L21 44.5h-7L12.5 47h-3z"/><path class="h" d="M26 25l4.5 2-2.5 3.5-3.5-1.5zM33 28l4.5 2-2.5 3.5-3.5-1.5z"/>',
  lastwind: '<path d="M4 14h24a4 4 0 1 0-4-4h-4a8 8 0 1 1 8 8H4z"/><path d="M4 21h30a8 8 0 1 1-8 8h4a4 4 0 1 0 4-4H4z"/><path class="h" d="M14 30c3.5 4.5 5.5 7.5 5.5 10a5.5 5.5 0 0 1-11 0c0-2.5 2-5.5 5.5-10z"/>',
  muffle: '<path d="M5 7h38v26H23l-10 9v-9H5z"/><path class="h" d="M10 18.5h3v5h-3zM15 14h3v14h-3zM20 17h3v8h-3zM25 11.5h3v19h-3zM30 15.5h3v11h-3zM35 18.5h3v5h-3z"/>',
  sense: '<path d="M24 4a20 20 0 1 1 0 40 20 20 0 0 1 0-40zm0 6a14 14 0 1 0 0 28 14 14 0 0 0 0-28z"/><path class="h" d="M24 24V10.5a13.5 13.5 0 0 1 12.7 8.9z"/><path class="h" d="M30 25l5 5-5 5-5-5z"/><path d="M22 22h4v4h-4z"/>',
  pilot: '<path d="M24 3l5 9v7l14 7v6l-14-3v8l6 5v3H13v-3l6-5v-8L5 32v-6l14-7v-7z"/><path class="h" d="M22 12h4v8h-4zM6 38h5v3H6zM37 38h5v3h-5zM3 43h8v3H3zM37 43h8v3h-8z"/>',
  rush: '<g transform="rotate(45 24 24)"><path d="M17 3h14v4h-5v4h-4V7h-5z"/><path d="M18 11h12v24H18z"/><path class="h" d="M20.5 21h7v11.5h-7z"/><path d="M22.5 35h3v6l-1.5 5-1.5-5z"/></g><path class="h" d="M13 3l-7 11h5l-3 9 9-12.5h-5.5L15 3z"/>',
  _: '<path d="M24 5l17 15H31v8H17v-8H7z"/><path class="h" d="M17 31h14v5H17zM17 39h14v5H17z"/>', // a booster added later
};
function loBoostIcon(id, size) {
  if (typeof getBoosterIcon === 'function') { const a = getBoosterIcon(id, { size, tile: true }); if (a) return a; }
  return '<div class="ib slo-bib" style="--c:' + LO_BOOST_C[0] + ';--cb:' + LO_BOOST_C[1] + '"><svg viewBox="0 0 48 48">' + (LO_BOOST_ICON[id] || LO_BOOST_ICON._) + '</svg></div>';
}
const loBoostIds = () => Object.keys(BOOSTERS);
function loBoostId() { // the equipped booster; an unknown or locked one falls back to the default, as the old picker did
  if (!BOOSTERS[SAVE.booster] || !isUnlocked(SAVE.booster)) SAVE.booster = 'vitals';
  return SAVE.booster;
}
function loBoostCost(id) { return isUnlocked(id) ? null : UNLOCK_COST[id] || null; }
/* the Z / C families: the stratagem sections, then BOOSTERS */
function loFams() { return loSections().concat([{ k: 'booster', name: 'Boosters', list: [] }]); }
function loBoostCardCls(id) { const cost = loBoostCost(id); return 'slo-card slo-bcard' + (id === loBoostId() ? ' eq' : '') + (cost ? ' locked' + (loAfford(cost) ? ' can' : '') : ''); }
function loBoostCardLabel(id) { return BOOSTERS[id].name + ' booster' + (id === loBoostId() ? ', equipped' : loBoostCost(id) ? ', locked' : ''); }
function loBoostCardInner(id) {
  const cost = loBoostCost(id), m = LO_BOOST[id];
  return '<span class="slo-cic">' + loBoostIcon(id, 32) + '</span><span class="slo-cn">' + BOOSTERS[id].name.toUpperCase() + '</span>' +
    (cost ? '<span class="slo-cost">' + LO_LOCK + cost.c + '<i class="t-g c"></i>' + (cost.r ? cost.r + '<i class="t-g r"></i>' : '') + '</span>'
      : '<span class="slo-btag">' + (m ? m.tag : 'PASSIVE') + '</span>') +
    (id === loBoostId() ? '<i class="slo-badge slo-bchk" title="Equipped">' + TERM.CHECK + '</i>' : '') + prepCardExtra(id, cost);
}
function loBoostCardHtml(id) { return '<button class="' + loBoostCardCls(id) + '" data-boost="' + id + '" data-nav aria-label="' + loBoostCardLabel(id) + '">' + loBoostCardInner(id) + '</button>'; }
function loBoostSecHtml(i) {
  return '<section class="slo-sec slo-bsec" data-sec="' + i + '" data-k="booster"><h4 class="slo-h"><span>BOOSTERS</span><small class="slo-bnote">ONE PER DROP</small><em>1/' + loBoostIds().length + '</em></h4>' +
    '<div class="slo-grid">' + loBoostIds().map(loBoostCardHtml).join('') + '</div></section>';
}
function loBoostSlotInner() {
  const id = loBoostId();
  return '<span class="slo-sh"><b>BOOSTER</b></span><span class="slo-sic">' + loBoostIcon(id, 48) + '</span><span class="slo-sn">' + ((LO_BOOST[id] || {}).sn || BOOSTERS[id].name.toUpperCase()) + '</span>'; // sn: a shorter name for the narrow slot
}
function loBoostSlotHtml() { const id = loBoostId(); return '<button class="slo-bslot" data-boost="' + id + '" data-bslot data-nav aria-label="Booster: ' + BOOSTERS[id].name + '">' + loBoostSlotInner() + '</button>'; }
/* patch the slot and the cards in place (loRefresh), so a focused card keeps its focus */
function loBoostRefresh(root) {
  const id = loBoostId(), s = root.querySelector('.slo-bslot');
  if (s && s.dataset.boost !== id) { s.dataset.boost = id; s.setAttribute('aria-label', 'Booster: ' + BOOSTERS[id].name); s.innerHTML = loBoostSlotInner(); }
  for (const b of root.querySelectorAll('.slo-bcard')) {
    const k = b.dataset.boost, h = loBoostCardInner(k); b.className = loBoostCardCls(k); b.setAttribute('aria-label', loBoostCardLabel(k));
    if (b._h !== h) { b.innerHTML = h; b._h = h; }
  }
}
/* the info column: a hovered booster, else a focused one (hover on a stratagem wins, as for the cards) */
function loBoostShown() {
  const k = LO.hover || LO.focus;
  return typeof k === 'string' && k.startsWith('b:') && BOOSTERS[k.slice(2)] ? k.slice(2) : null;
}
function loBoostInfo(force) { // true when the info column shows a booster (loInfo then stops)
  const id = loBoostShown(), box = $('loInfo'), stage = LO.root && LO.root.querySelector('.slo-prev');
  const lk = !!id && !!loBoostCost(id);
  if (stage) { stage.classList.toggle('boost', !!id && !!box); stage.classList.toggle('blk', lk); }
  if (!id || !box) return false;
  const key = 'b|' + id + '|' + loBoostId() + '|' + loCmp() + '|' + SAVE.samples.c + '|' + SAVE.samples.r + '|' + lk;
  if (!force && key === loInfoId) return true;
  loInfoId = key; box.innerHTML = loBoostInfoHtml(id);
  const pv = $('loBPrev'); if (pv) pv.innerHTML = '<span class="slo-bp-ring"></span><span class="slo-bp-ic">' + loBoostIcon(id, 96) + (lk ? '<i class="slo-bp-lock">' + TERM.LOCK + '</i>' : '') + '</span><span class="slo-bp-tag">BOOSTER · ' + ((LO_BOOST[id] || {}).fam || 'PASSIVE') + (lk ? ' · LOCKED' : '') + '</span>';
  return true;
}
function loBoostTraits(id) { return ['Booster', 'Passive'].concat((LO_BOOST[id] || {}).tr || []).slice(0, 5).map(x => x.toUpperCase()); }
function loBoostInfoHtml(id) {
  const b = BOOSTERS[id], m = LO_BOOST[id] || {}, cost = loBoostCost(id), eq = loBoostId(), vs = loCmp() && eq !== id ? BOOSTERS[eq] : null;
  let act;
  if (cost) act = '<div class="slo-buy">' + TERM.cost(cost, { need: true }) + TERM.btn('UNLOCK BOOSTER', { kind: 'amber', id: 'loBuy', attrs: ' data-bbuy="' + id + '"' + (loAfford(cost) ? '' : ' data-poor') }) + prepPinHtml(id) + '</div>';
  else if (eq === id) act = TERM.owned('EQUIPPED · BOOSTER');
  else act = '<div class="slo-avail">EQUIP BOOSTER' + TERM.kc('Enter') + '</div>';
  return TERM.titleBlock('BOOSTER · ' + (m.fam || 'PASSIVE') + (vs ? ' <i>VS ' + vs.name.toUpperCase() + '</i>' : ''), b.name.toUpperCase(), b.desc) +
    '<div class="t-panel flat slo-box slo-beff">' + TERM.div('EFFECT', 'WHOLE MISSION') + '<div class="t-kvs cols">' + (m.fx || [['EFFECT', 'PASSIVE']]).map(r => TERM.kv(r[0], r[1])).join('') + '</div>' +
      (vs ? '<p class="slo-bvs"><b>NOW: ' + vs.name.toUpperCase() + '</b> ' + vs.desc + '</p>' : '') + '</div>' +
    '<div class="t-panel flat slo-box">' + TERM.div('BOOSTER TRAITS') + TERM.traits(loBoostTraits(id)) + '</div>' + act;
}
/* clicks: a card equips (a locked one shows its price), the slot jumps to the family, UNLOCK buys and equips */
function loBoostPick(id) {
  AU.init(); if (!BOOSTERS[id]) return;
  LO.focus = 'b:' + id;
  const slot = LO.root && LO.root.querySelector('.slo-bslot');
  if (loBoostCost(id)) { loInfo(true); AU.play('beep', 1); TERM.flash($('loBuy')); return; }
  if (id === loBoostId()) { loInfo(); AU.play('beep', 1); TERM.flash(slot); return; }
  SAVE.booster = id; saveGame(); AU.play('lock', 1);
  loRefresh(); loBoostLegacySync(); TERM.flash(slot);
}
function loBoostLegacySync() { // the old Loadout section (the Weaponry placeholder still shows it) has its own booster picker (#boostSeg)
  const seg = $('boostSeg'); if (!seg) return;
  for (const b of seg.children) { const k = b.dataset.boost; if (b.classList.contains('locked') && isUnlocked(k)) { b.classList.remove('locked'); b.textContent = BOOSTERS[k].name; } b.classList.toggle('on', k === SAVE.booster); }
}
function loBoostBuy(id) {
  AU.init();
  const cost = loBoostCost(id), card = LO.root && LO.root.querySelector('.slo-bcard[data-boost="' + id + '"]');
  if (!cost) { loBoostPick(id); return true; }
  if (!loAfford(cost)) { AU.play('err'); TERM.shake($('loBuy')); TERM.shake(card); TERM.toast('Not enough samples', true); return false; }
  const refocus = document.activeElement && document.activeElement.id === 'loBuy'; // the button is redrawn: keyboard focus goes back to the card
  SAVE.samples.c -= cost.c || 0; SAVE.samples.r -= cost.r || 0;
  if (!SAVE.unlocked.includes(id)) { SAVE.unlocked.push(id); (SAVE.loSeen || (SAVE.loSeen = [])).push(id); }
  SAVE.booster = id; saveGame(); AU.play('pickup'); LO.focus = 'b:' + id;
  TERM.chrome(true); TERM.toast(BOOSTERS[id].name + ' unlocked and equipped');
  loRefresh(); loBoostLegacySync(); TERM.flash(card, true); TERM.flash(LO.root.querySelector('.slo-bslot'));
  if (refocus && card) card.focus({ preventScroll: true });
  return true;
}
/* scroll the matrix to BOOSTERS and focus the equipped booster's card */
function loBoostReveal(smooth) {
  const grid = $('loGrid'), sec = grid && grid.querySelector('.slo-bsec'); if (!sec) return;
  LO.sec = +sec.dataset.sec; LO.spyLock = performance.now() + 450;
  grid.scrollTo({ top: sec.offsetTop - grid.offsetTop - 2, behavior: smooth ? loMotion() : 'auto' });
  loCatSync();
  const card = sec.querySelector('.slo-bcard[data-boost="' + loBoostId() + '"]'); if (card) card.focus({ preventScroll: true });
}
/* MISSION PREP's drop kit (and anything else) opens the squad tab on the boosters */
function loOpenBooster() {
  if (typeof TERM === 'undefined') return;
  TERM.go('loadout', 'squad', 'booster');
  loBoostReveal(false); // after the frame restored any old scroll position
}
function loBoostBind(el) {
  el.addEventListener('click', e => { // capture phase: booster clicks never reach the stratagem handler
    const t = e.target.closest('[data-bslot], [data-bbuy], .slo-bcard'); if (!t || !el.contains(t)) return;
    e.stopPropagation();
    if (t.hasAttribute('data-bslot')) { AU.init(); AU.play('beep', 2); loBoostReveal(true); }
    else if (t.dataset.bbuy) loBoostBuy(t.dataset.bbuy);
    else loBoostPick(t.dataset.boost);
  }, true);
  el.addEventListener('mousemove', e => { // like the stratagem cards: not mouseover, which also fires when focus scrolls the matrix under a resting mouse
    const t = e.target.closest('[data-boost]'); if (!t) return;
    const k = 'b:' + t.dataset.boost; if (k !== LO.hover) { LO.hover = k; loInfo(); }
  });
  el.addEventListener('focusin', e => { const t = e.target; if (t.dataset && t.dataset.boost) { LO.focus = 'b:' + t.dataset.boost; LO.hover = null; loInfo(); } });
  el.addEventListener('keydown', e => { // the booster slot is never empty: Delete on a booster must not clear a stratagem slot
    if ((e.code === 'Delete' || e.code === 'Backspace') && e.target.closest && e.target.closest('[data-boost]')) { e.preventDefault(); e.stopPropagation(); AU.init(); AU.play('err'); TERM.shake(el.querySelector('.slo-bslot')); }
  });
  loBoostRefresh(el);
}

/* ---------- preview fallback (while 10d-menu-art.js has no scene): a beam in the family colour and a falling pod ---------- */
function loFallbackPreview(cv, id) {
  const g = cv.getContext('2d'); let cur = id, t0 = performance.now(), run = true;
  const loop = now => {
    if (!run || !cv.isConnected) return;
    const c = CALLIN_BY_ID[cur], rgb = c ? catRgb(c) : '245,184,46', W = cv.width, H = cv.height, t = ((now - t0) / 1000) % 3.2;
    g.clearRect(0, 0, W, H); // the stage's grid and scanlines show through
    const bx = W * 0.56, by = H * 0.78, a = Math.min(1, t / 0.4);
    g.globalCompositeOperation = 'lighter';
    for (const [w, al] of [[34, 0.12], [9, 0.6], [2.5, 0.95]]) { const gr = g.createLinearGradient(0, by, 0, 0); gr.addColorStop(0, 'rgba(' + rgb + ',' + al * a + ')'); gr.addColorStop(1, 'rgba(' + rgb + ',0)'); g.fillStyle = gr; g.fillRect(bx - w / 2, 0, w, by); }
    g.strokeStyle = 'rgba(' + rgb + ',' + (0.5 + 0.4 * Math.sin(now / 90)) + ')'; g.lineWidth = 2; g.beginPath(); g.ellipse(bx, by, 26, 9, 0, 0, TAU); g.stroke();
    if (t > 1 && t < 1.9) { const k = (t - 1) / 0.9, py = by * k * k; g.fillStyle = 'rgba(255,180,90,.8)'; g.fillRect(bx - 3, py - 40, 6, 40); g.fillStyle = '#fff2c8'; g.beginPath(); g.arc(bx, py, 5, 0, TAU); g.fill(); }
    if (t >= 1.9 && t < 2.6) { const k = (t - 1.9) / 0.7; g.fillStyle = 'rgba(255,200,120,' + (1 - k) * 0.7 + ')'; g.beginPath(); g.ellipse(bx, by, 20 + k * 90, 7 + k * 30, 0, 0, TAU); g.fill(); }
    g.globalCompositeOperation = 'source-over';
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return { set(spec) { cur = spec.id; t0 = performance.now(); }, stop() { run = false; } };
}


/* ---------- MISSION PREP: planet column | mission briefing | deployment and CONFIRM MISSION ----------
   Built from 10-hud's blocks (planetColHtml, missionBriefHtml, startPlanet) plus bindWar (10b) and bindOp (06e).
   A mission switch (◀ ▶, war alert) runs startMission + showStart(true), which re-renders this tab in place: the
   running planet canvas is carried over so the globe fades to the new world. */
/* the drop as startMission will set it up: difficulty from Settings (Hard on a Daily Op), an operation's modifiers, booster and rank pay */
function loDeploy() {
  const di = G.daily ? 2 : clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1), d = Object.assign({ speed: 1 }, DIFFS[di]);
  const mods = playerMods().filter(id => modById(id)), o = SAVE.op;
  if (o && !G.daily && o.lvl === SAVE.level) for (const id of o.mods) if (modById(id) && !mods.includes(id)) mods.push(id);
  let pay = 0; for (const id of mods) { const m = modById(id); m.apply(d); pay += m.pay; }
  return { di, lives: d.lives + (hasBooster('budget') ? 2 : 0), pay: Math.round((d.pay || 1) * (1 + pay + (typeof vetPay === 'function' ? vetPay() : 0)) * 100) / 100, mods: mods.length };
}
function loDepSync() { // a mission switch or a Settings change keeps the DEPLOYMENT panel current
  const s = loDeploy(), bd = $('bfDiff'), lv = $('loDepLives'), py = $('loDepPay');
  if (bd) { bd.textContent = DIFFS[s.di].name; bd.dataset.d = s.di; }
  if (lv) lv.textContent = s.lives;
  if (py) { py.textContent = '×' + s.pay.toFixed(2); py.className = s.pay > 1 ? 'up' : ''; }
  loConfirmSync();
}
function loadoutPrepHtml() {
  loSync();
  // the frame calls this before it replaces the body: keep the running globe for bindLoadoutPrep
  const old = document.querySelector('#loScreen.slo-prep #planet');
  LO.keepPl = old && old._planetSet ? old : null;
  const s = loDeploy();
  return '<div class="t-view slo-prep brief" id="loScreen">' +
    '<div class="slo-pl war-l" id="loPl">' + planetColHtml() + prepStoryHtml() + '</div>' +
    '<div class="slo-ms t-scroll" id="loMs">' + TERM.div('Objectives', G.daily ? 'DAILY OP' : 'MISSION ' + SAVE.level) + prepMissionHtml() + '</div>' +
    '<div class="slo-dk">' +
      '<div class="t-panel slo-kit slo-dep">' + TERM.div('Deployment', G.daily ? 'HARD · FIXED' : '') +
        '<button class="slo-kv slo-dkv" data-goterm="systems" data-nav data-tip="Difficulty is set in Systems · Settings">' + TERM.kv('DIFFICULTY', '<span class="bf-diff" id="bfDiff" data-d="' + s.di + '">' + DIFFS[s.di].name + '</span>') + '</button>' +
        TERM.kv('REINFORCEMENTS', '<span id="loDepLives">' + s.lives + '</span>') +
        TERM.kv('SAMPLE PAY', '<span id="loDepPay"' + (s.pay > 1 ? ' class="up"' : '') + '>×' + s.pay.toFixed(2) + '</span>') +
        '<div data-tip="When time runs out the destroyer leaves: no stratagems, no reinforcements">' + TERM.kv('TIME LIMIT', Math.round(missionLimit() / 60) + ' MIN') + '</div>' +
        '<div data-tip="' + (/data-tip="([^"]*)"/.exec(supplyBrief(G.world)) || ['', ''])[1] + '">' + TERM.kv('SUPPLY CACHES', G.world.caches.length + (G.world.hazard === 'heat' ? ' · HALF' : '')) + '</div>' +
      '</div>' +
      prepStakeHtml() +
      loConfirmHtml('prep') +
    '</div>' +
  '</div>';
}
function bindLoadoutPrep(body) {
  const el = body.querySelector('#loScreen'); LO.root = el; if (!el) return;
  // planet globe: reuse the canvas that was running (its loop survives being moved) so a mission switch fades the surface
  const cv = $('planet'), keep = LO.keepPl; LO.keepPl = null;
  if (keep && cv && keep !== cv) { cv.replaceWith(keep); if (LO.plWorld !== G.world) startPlanet(); } else startPlanet();
  if (LO.plWorld !== G.world) LO.ready = false; // another mission: confirm it again before the loadout
  LO.plWorld = G.world;
  // ◀ ▶ step through missions; bindWar (when the war map is loaded) makes them browse the sector's open planets
  const goMission = n => { G.daily = false; SAVE.level = clamp(n, 1, SAVE.best); saveGame(); AU.init(); AU.play('beep', 1); startMission(SAVE.level); showStart(true); };
  $('mPrev').onclick = () => goMission(SAVE.level - 1);
  $('mNext').onclick = () => goMission(SAVE.level + 1);
  bindMissionSetup(); // tutorial box, Daily Op (each guarded by its element)
  if (typeof bindWar === 'function') bindWar(); // defence alerts
  if (typeof bindOp === 'function') bindOp(); // operation start / resume / abandon
  for (const b of el.querySelectorAll('.msel, #dailyBtn, .wm-alert, .op-btn')) b.setAttribute('data-nav', ''); // arrows / WASD reach them
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-goterm]');
    if (t) { TERM.go(t.dataset.goterm); return; }
    if (e.target.closest('#playBtn')) loConfirm();
  });
  bindPrepMission(el);
  bindConfirm(el);
  loDepSync();
  if (typeof diffFirst === 'function' && !$('loading')) diffFirst(); // a wiped save asks for the difficulty again
}

/* ---------- the terminal ---------- */
TERM.add('loadout', {
  title: 'STRATAGEM LOADOUT', short: 'LOADOUT', order: 10,
  glyph: '<path d="M12 1.5l3.6 6.2h-2.4v5.6h-2.4V7.7H8.4z"/><path d="M6 15h12l3 7.5H3z"/>',
  tabs: [['prep', 'MISSION PREP'], ['squad', 'SQUAD LOADOUT']], // the order you walk them in
  alias: { loadout: 'squad', mission: 'prep' },
  lockTab: tab => tab === 'squad' && !LO.ready && TERM.tabId !== 'squad' ? 'Confirm the mission first' : null, // open while you are on it (reached by code)
  sub: tab => tab === 'squad' ? loPlanetName() + ' · ' + (G.daily ? 'DAILY OP' : 'MISSION ' + SAVE.level) : '',
  cats: tab => tab === 'squad' ? loFams().map(s => [s.k, s.name.toUpperCase()]) : null, // the stratagem families, then BOOSTERS
  onCat: k => loJumpTo(k),
  render: tab => tab === 'prep' ? loadoutPrepHtml() : loadoutSquadHtml(),
  bind: (body, tab) => tab === 'prep' ? bindLoadoutPrep(body) : bindLoadoutSquad(body),
  leave: () => { prepSaw(null); loStopPreview(); LO.root = null; },
  compare: tab => tab === 'squad',
  onCompare: () => loInfo(true),
  hints: tab => tab === 'squad' ? [['R', 'Suggest kit'], ['Delete', 'Clear slot'], ['F', 'Drop']] : [['F', 'Confirm mission']],
  back: tab => { if (tab !== 'squad') return false; TERM.go('loadout', 'prep'); return true; }, // Esc: one step back
  canBack: tab => tab === 'squad',
  select: tab => tab === 'squad' ? 'Equip' : 'Select',
  badge: () => SAVE.loadout.length + '/' + MAX_LOADOUT,
  onKey: (e, tab) => {
    const k = e.code;
    if (k === 'KeyF') { loConfirm(); return true; }
    if (tab !== 'squad' || !LO.root) return false;
    if (k === 'KeyR') { if (!e.repeat) prepSuggestToggle(); return true; }
    if (k === 'KeyP') { prepPresets(); return true; }
    if (k === 'KeyG') return prepPin(/^b:/.test(LO.hover || LO.focus || '') ? (LO.hover || LO.focus).slice(2) : (loShown() || {}).id);
    if (k === 'Enter' && e.repeat) return true; // a held Enter would toggle the focused card on every repeat
    const nav = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }[k];
    if (nav) return loNav(nav[0], nav[1]);
    if (k === 'Delete' || k === 'Backspace') { loClear(LO.active); return true; }
    const n = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'].indexOf(k);
    if (n >= 0 && e.shiftKey && n < MAX_LOADOUT) { if (n !== LO.active) loSlot(n); LO.root.querySelector('.slo-slot[data-slot="' + n + '"]')?.focus({ preventScroll: true }); return true; } // selects only: a second press must not clear it
    return false;
  },
});
