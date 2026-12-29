/* ---------- Ship Management terminal (menu overhaul, section 3) ----------
   Registered with the shared frame (TERM.add, js/10d-term.js). Tabs: DESTROYER (department overview), STRATAGEMS
   (permits bought with samples) and SHIP MODULE (11 modules, 3 tiers each, bought in order). The department is the
   frame's Z / C category and is shared by all three tabs. Rows only select (click, arrows or W / S); Enter or the
   purchase button buys. Saves are unchanged: SAVE.unlocked (isUnlocked in 10-hud), SAVE.ship (moduleLvl), SAVE.samples.
   Styles: ship.css. Icons and the stratagem / module preview scenes come from js/10d-menu-art.js when it is loaded. */
const SM_TABS = [['destroyer', 'DESTROYER'], ['stratagems', 'STRATAGEMS'], ['module', 'SHIP MODULE']];
/* each department issues some stratagems and houses some modules. Anything not listed falls back by category (smStrats / smMods). */
const SM_DEPTS = [
  { id: 'eng', name: 'Engineering Bay', mods: ['engineering', 'armory'], strat: ['mg', 'rocket', 'flame', 'rail', 'gl', 'arc', 'ccannon', 'tube', 'acannon', 'beam', 'kestrel'],
    line: 'Builds the support weapons your hellpods carry down, and keeps the armory stocked.' },
  { id: 'orb', name: 'Orbital Cannons', mods: ['cannons', 'targeting'], strat: ['precision', 'barrage', 'laser', 'gas', 'stun', 'lance', 'creep'],
    line: 'The destroyer\'s main guns and the targeting suite that walks their shells onto your beacon.' },
  { id: 'hgr', name: 'Hangar', mods: ['hangar'], strat: ['strafe', 'cluster', 'napalm', 'heavy'],
    line: 'Falcon-1 jets fly fast runs across your throw, then return to rearm.' },
  { id: 'rob', name: 'Robotics Workshop', mods: ['robotics'], strat: ['sentry', 'mortar', 'rsentry', 'stormrod', 'mines', 'shield', 'dog', 'walker', 'rover'],
    line: 'Sentries, mines, shield domes, the guard drone and the machines you can climb into.' },
  { id: 'pod', name: 'Hellpod Bay', mods: ['hellpod'], strat: ['hmgnest', 'atnest', 'barrier'],
    line: 'Drop tubes that put fortifications on the ground, and put you back in the fight.' },
  { id: 'log', name: 'Logistics Deck', mods: ['logistics', 'medical'], strat: ['resupply', 'jump', 'supplypack', 'shieldpack', 'pavise'],
    line: 'Ammunition, medicine and backpacks for long fights far from the pad.' },
  { id: 'brg', name: 'Command Bridge', mods: ['bridge', 'scramblers'], strat: ['veil', 'flare'],
    line: 'Fleet command: reinforcements, signal warfare, smoke and flares from orbit.' },
];
const SM_FALLBACK = { strike: 'orb', defense: 'rob', weapon: 'eng', pack: 'log', supply: 'log' };
/* what each module tier does, as numbers (index = tier, 0 = not installed). Mirrors the hooks in 04-entities, 05-callins, 06-mission and 12-*.
   A function gives live values (smFx resolves it). */
const SM_MODFX = {
  cannons: [['Stratagem cooldowns', ['—', '−10%', '−18%', '−25%']]],
  targeting: [['Strike area', ['—', '+10%', '+20%', '+30%']], ['Strike damage', ['—', '—', '—', '+25%']]],
  hangar: [['Jet strike uses', ['—', '+1', '+2', '+2']], ['Jet rearm time', ['—', '—', '—', '−30%']]],
  armory: [['Grenades carried', ['—', '+1', '+2', '+2']], ['Stims carried', ['—', '+1', '+2', '+2']], ['Grenade blast', ['—', '—', '—', '+30%']]],
  engineering: [['Support magazines', ['—', '+1', '+1', '+1']], ['Supply pack charges', ['—', '—', '+1', '+1']], ['Guard dog ammo', ['—', '—', '+100', '+100']],
    ['Shield pack and Pavise', ['—', '—', '+50 HP', '+50 HP']], ['Support reload', ['—', '—', '—', '−25%']]],
  robotics: [['Sentry and dome time', ['—', '+50%', '+50%', '+50%']], ['Mines per field', ['14', '20', '20', '20']], ['Mine blast radius', ['—', '—', '+25%', '+25%']], ['Sentry ammo', ['—', '+25%', '+50%', '+95%']], ['Sentry fire rate', ['—', '—', '—', '+30%']]],
  hellpod: [['Pod beacon countdown', ['—', '−40%', '−40%', '−40%']], ['Drop crush radius', ['—', '—', '+54%', '+54%']], ['Pod landing stun', ['—', '—', '2 SEC', '2 SEC']], ['Respawn wait', ['4 SEC', '4 SEC', '4 SEC', '2 SEC']], ['Safe after landing', ['1.5 SEC', '1.5 SEC', '1.5 SEC', '5 SEC']]],
  medical: [['Stims refill stamina', ['NO', 'YES', 'YES', 'YES']], ['Field regen', ['—', '—', '2 HP/S', '2 HP/S']], ['Stims carried', ['—', '—', '—', '+2']]],
  logistics: [['Resupply cooldown', ['—', '−25%', '−25%', '−25%']], ['Resupply heals', ['NO', 'NO', 'YES', 'YES']], ['Supply caches', ['×1', '×1', '×1', '×2']]],
  scramblers: [['Time to spot you', ['—', '+25%', '+25%', '+25%']], ['Enemy sight', ['—', '—', '−15%', '−15%']], ['Gunfire noise', ['—', '—', '—', '−30%']]],
  bridge: [['Reinforce timer', () => [150, 120, 90, 60].map(v => Math.round(v * smRecover()) + ' SEC')]], // reinforceTime() in 06-mission, at the chosen difficulty
};
/* the reinforce timer multiplier at the difficulty picked in the briefing (and the veteran perk) */
const smRecover = () => ((typeof DIFFS !== 'undefined' && DIFFS[SAVE.difficulty]) || G.diff || {}).recover * (typeof hasPerk === 'function' && hasPerk('reinf') ? 0.8 : 1) || 1;
const smFx = id => (SM_MODFX[id] || []).map(([k, v]) => [k, typeof v === 'function' ? v() : v]);
/* hellpod T1 text in 02-data says pods land 40% sooner; only the beacon countdown is shortened (12-gear), the 1 s fall is not */
const SM_TIER_TEXT = { hellpod: ['Stratagem pod beacons count down 40% faster.'] };
const smTierText = (m, t) => (SM_TIER_TEXT[m.id] || [])[t - 1] || m.tiers[t - 1];
/* each module tier is its own row on the SHIP MODULE tab, under our own upgrade names (bought in order) */
const SM_TIER_NAMES = {
  cannons: ['Autoloader Racks', 'Twin Rammer Drive', 'Coolant Jackets'],
  targeting: ['Wide Spotting Array', 'Ballistic Solver', 'Kill-Box Uplink'],
  hangar: ['Extra Ordnance Racks', 'Double Pylons', 'Hot Rearm Crews'],
  armory: ['Bandolier Lockers', 'Deep Lockers', 'Shaped Charge Casings'],
  engineering: ['Spare Magazine Crates', 'Pack Overhaul', 'Quick-Feed Drills'],
  robotics: ['Extended Power Cells', 'Ammo Hoppers', 'Servo Overclock'],
  hellpod: ['Fast-Drop Rails', 'Reinforced Pod Nose', 'Express Drop Tube'],
  medical: ['Stamina Compound', 'Field Regenerator', 'Extra Stim Pouch'],
  logistics: ['Priority Manifest', 'Medic Crates', 'Double Caches'],
  scramblers: ['Signal Ghosting', 'Sensor Haze', 'Muzzle Dampers'],
  bridge: ['Rapid Muster', 'Standby Pods', 'Hot Drop Bay'],
};
const SM_ROMAN = ['', 'I', 'II', 'III'];
const smTierName = (m, t) => (SM_TIER_NAMES[m.id] || [])[t - 1] || m.name + ' ' + SM_ROMAN[t];
/* traits the data can't tell us (the rest comes from smTraits: family, hellpod, armour, uses) */
const SM_TRAIT_X = {
  strafe: ['Explosive'], precision: ['Explosive'], cluster: ['Explosive', 'Wide area'], napalm: ['Incendiary'], heavy: ['Explosive', 'Stuns enemies'],
  barrage: ['Explosive', 'Wide area'], laser: ['Tracks targets', 'Ignores armour'], gas: ['Toxic', 'Slows enemies'], stun: ['Stuns enemies', 'Marks for +30%'], lance: ['Seeks heavies', 'Three targets'],
  creep: ['Explosive', 'Walking fire'], veil: ['Blocks sight'], sentry: ['Automated'], mortar: ['Automated', 'Explosive'], rsentry: ['Automated', 'Explosive', 'Danger close'],
  stormrod: ['Automated', 'Arc'], mines: ['Enemy-triggered'], shield: ['Barrier', 'Heals'], hmgnest: ['Mounted gun'], atnest: ['Mounted gun'],
  barrier: ['Blocks fire'], dog: ['Automated'], walker: ['Vehicle'], rover: ['Vehicle'], flare: ['Illumination'], resupply: ['Ammo and stims'],
  jump: ['Mobility'], supplypack: ['Ammo and stims'], shieldpack: ['Shield'], pavise: ['Frontal shield'], flame: ['Incendiary'], arc: ['Chains'],
  rail: ['Pierces'], gl: ['Explosive'], rocket: ['Explosive'], acannon: ['Explosive'], kestrel: ['Lock-on'], beam: ['Heat'], ccannon: ['Charge', 'Pierces'], tube: ['Single shot'],
};
/* session-only UI state: the department (index into SM_DEPTS) and the picked row per tab and department */
const SM = { dept: 0, pick: {}, flash: '' };
const smTab = () => (TERM.id === 'ship' && TERM.tabId) || 'destroyer';
const smDept = () => SM_DEPTS[SM.dept] || SM_DEPTS[0];
function smStrats(d) {
  const listed = new Set(SM_DEPTS.flatMap(x => x.strat));
  const own = d.strat.map(id => CALLIN_BY_ID[id]).filter(c => c && !c.bonus && c.kind !== 'extract');
  return own.concat(CALLINS.filter(c => !c.bonus && c.kind !== 'extract' && !listed.has(c.id) && (SM_FALLBACK[c.cat] || 'log') === d.id));
}
function smMods(d) {
  const listed = new Set(SM_DEPTS.flatMap(x => x.mods));
  const own = d.mods.map(id => SHIP_MODULES.find(m => m.id === id)).filter(Boolean);
  return own.concat(d.id === 'brg' ? SHIP_MODULES.filter(m => !listed.has(m.id)) : []);
}
const smHave = () => SAVE.samples || { c: 0, r: 0 };
const smAfford = cost => !!cost && smHave().c >= cost.c && smHave().r >= cost.r;
const smNextCost = m => moduleLvl(m.id) >= 3 ? null : SHIP_TIER_COST[moduleLvl(m.id)];
/* progress of a department: permits owned / total, module tiers / max, and whether anything in it can be bought now */
function smDeptState(d) {
  const st = smStrats(d), md = smMods(d);
  const own = st.filter(c => isUnlocked(c.id)).length, tiers = md.reduce((n, m) => n + moduleLvl(m.id), 0);
  const buy = st.some(c => !isUnlocked(c.id) && smAfford(UNLOCK_COST[c.id])) || md.some(m => smAfford(smNextCost(m)));
  return { own, all: st.length, tiers, max: md.length * 3, buy, done: own === st.length && tiers === md.length * 3 };
}
/* what a department's installed tiers give right now: [[label, value], …] in plain numbers */
const smNow = d => smMods(d).flatMap(m => { const L = moduleLvl(m.id); return smFx(m.id).filter(([, v]) => v[L] !== v[0]).map(([k, v]) => [k, v[L]]); });
/* what going from tier `from` (the one below) to tier t changes: [[label, before, after], …] */
const smStep = (m, t, from = t - 1) => smFx(m.id).filter(([, v]) => v[t] !== v[from]).map(([k, v]) => [k, v[from] === '—' ? 'BASE' : v[from], v[t]]);
/* the rows of a tab: { key, icon, name, state: own | part | lock, cost, can, … } */
function smRows(tab) {
  const d = smDept();
  if (tab === 'destroyer') return SM_DEPTS.map(x => {
    const s = smDeptState(x);
    return { key: x.id, icon: smModIcon(x.mods[0]), name: x.name, sub: smNow(x).map(([k, v]) => v === 'YES' ? k : k + ' ' + v).join(' · '), s, state: s.done ? 'own' : 'part', buy: s.buy, dept: x };
  });
  if (tab === 'stratagems') return smStrats(d).map(c => {
    const own = isUnlocked(c.id), cost = own ? null : UNLOCK_COST[c.id];
    return { key: c.id, icon: smStratIcon(c), name: c.name, state: own ? 'own' : 'lock', cost, can: smAfford(cost), c };
  });
  return smMods(d).flatMap(m => {
    const L = moduleLvl(m.id);
    return [1, 2, 3].map(t => {
      const cost = SHIP_TIER_COST[t - 1], next = t === L + 1;
      return { key: m.id + ':' + t, icon: smModIcon(m.id), name: smTierName(m, t), state: t <= L ? 'own' : 'lock', cost: t <= L ? null : cost, can: next && smAfford(cost), next, m, t, L };
    });
  });
}
const smPickKey = tab => tab + ':' + smDept().id;
/* the picked row; with nothing picked yet the SHIP MODULE tab starts on the first tier you can buy next */
function smPickIdx(tab, rows) {
  if (tab === 'destroyer') return SM.dept;
  const i = rows.findIndex(r => r.key === SM.pick[smPickKey(tab)]);
  if (i >= 0) return i;
  const n = tab === 'module' ? rows.findIndex(r => r.next) : -1;
  return n >= 0 ? n : 0;
}
/* the department is the frame's category for every tab of this terminal, so Z / C and the DESTROYER list stay in step */
function smSetDept(i) {
  SM.dept = (i + SM_DEPTS.length) % SM_DEPTS.length;
  for (const [t] of SM_TABS) TERM.st.cats['ship:' + t] = SM_DEPTS[SM.dept].id;
}

/* ---------- numbers for the detail panel ---------- */
const smSec = v => (Math.round(v * 10) / 10) + ' SEC';
function smFamily(c) {
  if (typeof stratagemFamily === 'function') { const f = stratagemFamily(c.id); if (f && f.label) return f.label; }
  if (c.cat === 'strike') return c.falcon ? 'Jet strike' : 'Orbital strike';
  if (c.cat === 'defense') return TURRET_DEF[c.pod] || c.pod === 'stormrod' ? 'Sentry' : c.kind === 'pod' && c.pod !== 'shield' && c.pod !== 'mines' ? 'Emplacement' : 'Defensive';
  if (c.cat === 'weapon') return LO_VEHICLE.has(c.pod) ? 'Vehicle' : 'Support weapon';
  return c.cat === 'pack' ? 'Backpack' : 'Supply';
}
function smTraits(c) {
  const t = [smFamily(c)];
  if (c.kind === 'pod') t.push('Hellpod');
  const w = WEAPONS[c.pod];
  if (w && c.cat === 'weapon') { // what the shot really pierces: blasts by radius (explode in 04-entities), direct hits by ipen
    const pn = w.pen == null ? null : Math.max(w.blast ? (w.blast.r < 60 ? 3 : w.blast.r < 100 ? 4 : 5) : w.pen, w.impact ? (w.ipen || 5) : 0);
    t.push(pn == null ? 'Ignores armour' : pn >= 4 ? 'Anti-tank' : PEN_NAME[pn] + ' armour penetrating');
  }
  if (c.falcon) t.push('Rearms after ' + falconMax(c) + ' uses');
  if (c.uses) t.push(c.uses + ' per mission');
  for (const x of SM_TRAIT_X[c.id] || []) if (t.length < 5 && !t.includes(x)) t.push(x);
  if (/keep clear|follow too close|zaps you/i.test(c.desc) && t.length < 6) t.push('Danger close');
  return t;
}
/* cooldowns as the briefing would run them: the difficulty slider and modifiers can change without a new mission (briefCdMul in 10-hud) */
const smCdMul = () => (typeof briefCdMul === 'function' ? briefCdMul() : 1);
/* [label, base (no ship modules or perks), yours, yours is better]. Call-in time = beacon countdown + time to the first impact
   (a pod's 1 s fall, a jet's run in: firstImpact in 12-gear, as the in-game aim readout shows it). */
function smStratStats(c) {
  let hit = 0; try { hit = typeof firstImpact === 'function' ? firstImpact(c, 0, 0) || 0 : 0; } catch (e) { hit = 0; }
  const pod = c.kind === 'pod', d0 = c.delay + hit, dl = c.delay * (pod && hasModule('hellpod') ? 0.6 : 1) + hit, cdm = smCdMul(), dcd = (G.diff ? G.diff.cd : 1) * cdm;
  const cd = c.falcon ? falconRearm(c) * cdm : callinCd(c) * cdm, cd0 = (c.falcon ? c.rearm || FALCON_REARM : c.cd) * dcd;
  const uses = c.uses ? c.uses + ' per mission' : c.falcon ? falconMax(c) + ' per rearm' : 'Unlimited';
  return [
    ['Call-in time', smSec(d0), smSec(dl), dl < d0],
    ['Uses', c.uses ? uses : c.falcon ? c.falcon + ' per rearm' : uses, uses, !!c.falcon && falconMax(c) > c.falcon],
    [c.falcon ? 'Rearm time' : 'Cooldown time', Math.round(cd0) + ' SEC', Math.round(cd) + ' SEC', Math.round(cd) < Math.round(cd0)],
  ];
}
/* icons: the art helper (10d-menu-art) when it is loaded, the game's own icons otherwise */
function smStratIcon(c) {
  if (typeof getStratagemIcon === 'function') { const s = getStratagemIcon(c.id, { size: 28 }); if (s) return s; }
  return iconBox(c.icon, c.cat);
}
function smModIcon(id) {
  if (typeof getModuleIcon === 'function') { const s = getModuleIcon(id); if (s) return s; }
  return typeof shipBpHtml === 'function' ? shipBpHtml(id) : '';
}

/* ---------- markup ---------- */
function smRowHtml(tab, r, i, on) {
  let right = '', sub = '';
  if (tab === 'destroyer') { sub = '<small class="' + (r.sub ? 'now' : 'dim') + '">' + (r.sub || 'NO UPGRADES YET') + '</small>'; const n = (a, b) => '<b class="' + (a === b ? 'full' : '') + '">' + a + '/' + b + '</b>'; right = '<span class="sm-cnt">' + n(r.s.own, r.s.all) + n(r.s.tiers, r.s.max) + '</span>'; }
  else if (tab === 'stratagems') { if (r.state === 'own') right = TERM.ribbon(false); else { sub = '<small>' + TERM.cost(r.cost, { sm: true }) + '</small>'; right = TERM.ribbon(true); } }
  else {
    right = TERM.ribbon(r.state !== 'own');
    sub = r.state === 'own' ? '<small class="dim">INSTALLED · TIER ' + SM_ROMAN[r.t] + '</small>'
      : '<small' + (r.next ? '' : ' class="after"') + '>' + TERM.cost(r.cost, { sm: true }) + '<em>' + (r.next ? 'TIER ' + SM_ROMAN[r.t] : 'AFTER TIER ' + SM_ROMAN[r.t - 1]) + '</em></small>';
  }
  const tn = tab === 'module' ? '<b class="sm-tn">' + SM_ROMAN[r.t] + '</b>' : '';
  return '<button class="t-row sm-row ' + r.state + (r.state === 'lock' ? ' locked' : '') + (r.next ? ' next' : '') + (on ? ' on' : '') + '" data-i="' + i + '" data-nav role="option" aria-selected="' + on + '">' +
    '<span class="t-ico">' + r.icon + tn + '</span><span class="t-nm">' + r.name + sub + '</span>' + right + '</button>';
}
/* SHIP MODULE rows sit under a small header per module: name and tier pips */
const smGroupHtml = r => '<div class="sm-grp"><span>' + r.m.name + '</span><span class="sm-tp" aria-label="Tier ' + r.L + ' of 3">' + [1, 2, 3].map(t => '<i' + (t <= r.L ? ' class="on"' : '') + '></i>').join('') + '</span><em>' + (r.L >= 3 ? 'MAXED' : 'TIER ' + r.L + '/3') + '</em></div>';
function smListHtml(tab) {
  const rows = smRows(tab), at = smPickIdx(tab, rows), d = smDept(), s = smDeptState(d);
  return TERM.catBar({ sub: (SM.dept + 1) + ' / ' + SM_DEPTS.length + (tab === 'destroyer' ? '' : tab === 'stratagems' ? ' · PERMITS ' + s.own + '/' + s.all : ' · TIERS ' + s.tiers + '/' + s.max) }) +
    '<div class="t-scroll sm-list" role="listbox" aria-label="' + (tab === 'destroyer' ? 'Departments' : d.name) + '">' +
    (tab === 'destroyer' ? '<div class="sm-hd" aria-hidden="true"><span>GIVES YOU NOW</span><b>PERMITS</b><b>TIERS</b></div>' : '') +
    rows.map((r, i) => (tab === 'module' && r.t === 1 ? smGroupHtml(r) : '') + smRowHtml(tab, r, i, i === at)).join('') + '</div>' + smLowHtml(tab);
}
/* under the list: how far the whole ship has come, and the next upgrade worth having (the pinned one when it is a module) */
function smLowHtml(tab) {
  const all = CALLINS.filter(c => !c.bonus && c.kind !== 'extract'), own = all.filter(c => isUnlocked(c.id)).length, max = SHIP_MODULES.length * 3, t = SHIP_MODULES.reduce((n, m) => n + moduleLvl(m.id), 0);
  const bar = (n, a, b) => '<div class="sm-pg"><span>' + n + '</span><i><u style="width:' + (100 * a / b).toFixed(1) + '%"></u></i><b>' + a + '/' + b + '</b></div>';
  const pin = goalMod(SAVE.goal) && goalCost(SAVE.goal) ? SAVE.goal : null, id = pin || goalSuggest('module'), g = id && goalInfo(id);
  let h = tab === 'destroyer' ? '<section class="sm-tot">' + TERM.div('SHIP PROGRESS') + bar('MODULE TIERS', t, max) + bar('STRATAGEM PERMITS', own, all.length) + '</section>' : '';
  if (g) {
    const { m, t: T } = goalMod(id), st = smStep(m, T, moduleLvl(m.id));
    h += '<section class="sm-nx">' + TERM.div(pin ? 'YOUR GOAL' : 'NEXT BEST UPGRADE') + '<button class="sm-nxb' + (g.ready ? ' can' : '') + '" data-open="' + id + '" data-nav><span class="t-ico">' + smModIcon(m.id) + '</span>' +
      '<span class="sm-nxt"><b>' + smTierName(m, T) + '</b><small>' + m.name + ' · TIER ' + SM_ROMAN[T] + '</small></span><span class="gl-pr">' + goalBar(g.frac) + goalPrice(g) + '</span>' +
      '<span class="sm-nxf">' + st.slice(0, 2).map(([k, a, b]) => '<span>' + k + '<em>' + a + '</em><i>▶</i><b>' + b + '</b></span>').join('') + '</span></button></section>';
  } else if (t >= max) h += '<p class="sm-none">Every module is at its top tier.</p>';
  return '<div class="sm-low">' + h + '</div>';
}
const smPanel = (title, body, right) => '<section class="t-panel sm-panel">' + TERM.div(title, right) + body + '</section>';
/* STATS rows: with compare on (Tab) the base value is struck through before yours */
function smKvs(stats) {
  const cmp = TERM.compare;
  return '<div class="sm-kvs">' + stats.map(([k, base, now, better]) => TERM.kv(k, (cmp && base !== now ? '<em class="was">' + base + '</em><i>→</i>' : '') + now, better ? 'up' : '')).join('') + '</div>';
}
/* cost line, pin and purchase buttons, or the green OWNED box */
function smBuyHtml(cost, label, can, after, id) {
  const note = after ? 'INSTALL ' + after.toUpperCase() + ' FIRST' : can ? 'SAMPLES READY' : goalShort(cost);
  return '<div class="sm-costline"><span class="sm-ck">COST</span>' + TERM.cost(cost, { need: true }) + '<em class="' + (can ? 'ok' : after ? 'wait' : 'no') + '">' + note + '</em></div>' +
    '<div class="sm-buy">' + goalPinBtn(id) + TERM.btn(label, { kind: can ? 'amber' : 'slate', wide: true, key: 'Enter', id: 'smBuy' }) + '</div>';
}
const smOwned = note => TERM.owned('OWNED') + (note ? '<small class="sm-note">' + note + '</small>' : '');
/* the right column for the picked row: { tb, grid, cta, view, code, tag } */
function smDetail(tab) {
  const rows = smRows(tab), r = rows[smPickIdx(tab, rows)];
  if (!r) return { tb: '', grid: '', cta: '', view: null, tag: '' };
  if (tab === 'destroyer') {
    const d = r.dept, s = smDeptState(d), mods = smMods(d), cmp = TERM.compare;
    const now = smNow(d), nx = mods.filter(m => moduleLvl(m.id) < 3).map(m => [smTierName(m, moduleLvl(m.id) + 1) + ' · ' + smTierText(m, moduleLvl(m.id) + 1), 'nx']);
    const cheapest = smStrats(d).filter(c => !isUnlocked(c.id)).map(c => UNLOCK_COST[c.id]).concat(mods.map(smNextCost)).filter(Boolean).sort((a, b) => a.c + a.r * 4 - b.c - b.r * 4)[0];
    return {
      tb: TERM.titleBlock('Department ' + (SM.dept + 1) + ' of ' + SM_DEPTS.length + ' · ' + SHIP_NAME, d.name, d.line),
      grid: smPanel('Stats', '<div class="sm-kvs">' + TERM.kv('Stratagem permits', s.own + ' / ' + s.all, s.own === s.all ? 'up' : '') + TERM.kv('Module tiers', s.tiers + ' / ' + s.max, s.tiers === s.max ? 'up' : '') +
          TERM.kv('Cheapest purchase', cheapest ? TERM.cost(cheapest, { sm: true }) : 'NONE LEFT') + '</div>') +
        (!cmp && now.length ? smPanel('Gives you now', '<div class="sm-kvs">' + now.map(([k, v]) => TERM.kv(k, v, 'up')).join('') + '</div>')
          : smPanel(cmp ? 'Next tiers' : 'First upgrades', nx.length ? TERM.traits(nx) : '<p class="sm-none">Every module here is at its top tier.</p>')),
      cta: '<div class="t-cta">' + TERM.btn('Stratagems <small>' + s.own + '/' + s.all + '</small>', { kind: 'slate', key: '2', attrs: ' data-go="stratagems"' }) + TERM.btn('Ship modules <small>' + s.tiers + '/' + s.max + '</small>', { kind: 'slate', key: '3', attrs: ' data-go="module"' }) + '</div>',
      view: { kind: 'dest', id: d.id }, tag: 'Ship schematic',
    };
  }
  if (tab === 'stratagems') {
    const c = r.c, inLo = (SAVE.loadout || []).indexOf(c.id);
    return {
      tb: TERM.titleBlock(smFamily(c) + ' permit', c.name, typeof promptText === 'function' ? promptText(c.desc) : c.desc),
      grid: smPanel('Stats', smKvs(smStratStats(c)), TERM.compare ? 'BASE → YOURS' : '') + smPanel('Stratagem traits', TERM.traits(smTraits(c))),
      cta: r.state !== 'own' ? smBuyHtml(r.cost, 'Unlock stratagem', r.can, '', c.id) : inLo >= 0 ? smOwned('In your loadout · slot ' + (inLo + 1))
        : '<div class="sm-buy eq">' + TERM.owned('OWNED') + TERM.btn((SAVE.loadout || []).length < MAX_LOADOUT ? 'Equip now' : 'Swap into loadout', { kind: 'amber' + (SM.fresh === c.id ? ' gl-next' : ''), key: 'Enter', id: 'smEquip' }) + '</div>',
      view: { kind: 'stratagem', id: c.id }, code: c.code, tag: 'Field record',
    };
  }
  const m = r.m, L = r.L, T = r.t, fx = smFx(m.id);
  /* STATS: what this tier changes (the tier before → this tier); compare (Tab) shows every tier of the module side by side */
  const stats = TERM.compare
    ? '<div class="sm-tiers"><div class="hd"><span></span>' + [0, 1, 2, 3].map(t => '<b class="' + (t === L ? 'cur' : t === T ? 'nx' : '') + '">' + (t ? 'T' + SM_ROMAN[t] : 'BASE') + '</b>').join('') + '</div>' +
      fx.map(([k, v]) => '<div><span>' + k + '</span>' + v.map((x, t) => '<b class="' + (t === L ? 'cur' : t === T ? 'nx' : t < L ? 'got' : '') + '">' + x + '</b>').join('') + '</div>').join('') + '</div>'
    : '<div class="sm-kvs">' + fx.map(([k, v]) => { const a = v[T - 1], b = v[T]; return TERM.kv(k, a !== b ? '<em class="now">' + a + '</em><i>→</i>' + b : b, a !== b ? 'up' : ''); }).join('') + '</div>';
  const need = r.state !== 'own' && !r.next ? smTierName(m, L + 1) : '';
  return {
    tb: TERM.titleBlock(m.name + ' · tier ' + SM_ROMAN[T] + ' upgrade', r.name, smTierText(m, T)),
    grid: TERM.compare ? '<section class="t-panel sm-panel wide">' + TERM.div('Tier comparison · ' + m.name, 'NOW · THIS TIER') + stats + '</section>'
      : smPanel('Stats', stats, 'TIER ' + (SM_ROMAN[T - 1] || 'BASE') + ' → ' + SM_ROMAN[T]) +
        smPanel('Module tiers', TERM.traits(m.tiers.map((x, i) => [SM_ROMAN[i + 1] + ' · ' + smTierName(m, i + 1), (i < L ? 'got' : i === L ? 'nx' : 'dim') + (i + 1 === T ? ' sel' : '')])), L >= 3 ? 'MAXED' : 'TIER ' + L + '/3'),
    cta: r.state === 'own' ? smOwned(L >= 3 ? 'All three tiers of ' + m.name + ' are installed' : 'Installed · next: ' + smTierName(m, L + 1))
      : smBuyHtml(r.cost, need ? 'Requires ' + need : L ? 'Purchase upgrade' : 'Install module', r.can, need, r.key),
    view: { kind: 'module', id: m.id, tier: T }, tag: 'Bay feed',
  };
}
function smRender(tab, cat) {
  const i = SM_DEPTS.findIndex(d => d.id === cat); if (i >= 0) SM.dept = i;
  const D = smDetail(tab);
  return '<div class="t-view sm" data-tab="' + tab + '"><div class="t-cols sm-cols" style="--l: 38%">' +
    '<div class="t-col sm-l">' + smListHtml(tab) + '</div>' +
    '<div class="t-col sm-r">' + TERM.stage('<canvas id="smCv"></canvas>' + (D.code ? '<span class="sm-code">' + TERM.code(D.code) + '</span>' : ''), 'sm-stage', '<b>' + D.tag + '</b> <em id="smClock"></em>') +
      '<div class="sm-det">' + smDetHtml(D) + '</div></div>' +
  '</div></div>';
}
const smDetHtml = D => D.tb + '<div class="t-split sm-grid">' + D.grid + '</div><div class="sm-cta">' + D.cta + '</div>';
/* repaint in place: the list (keeping its scroll and the focused row), the detail and the stage label. The canvas keeps running. */
function smPaint(listToo) {
  const body = $('tBody'), view = body && body.querySelector('.t-view.sm'); if (!view) return;
  const tab = smTab(), l = view.querySelector('.sm-l');
  if (listToo) {
    const sc = l.querySelector('.sm-list'), sy = sc ? sc.scrollTop : 0, f = document.activeElement, hadFocus = !f || f === document.body || !!(f.closest && f.closest('.sm-l'));
    l.innerHTML = smListHtml(tab);
    const list = l.querySelector('.sm-list'); list.scrollTop = sy;
    const on = list.querySelector('.sm-row.on'); if (on) { on.scrollIntoView({ block: 'nearest' }); if (hadFocus) on.focus({ preventScroll: true }); }
  } else {
    const rows = smRows(tab), at = smPickIdx(tab, rows);
    l.querySelectorAll('.sm-row').forEach((b, i) => { b.classList.toggle('on', i === at); b.setAttribute('aria-selected', i === at); });
  }
  const D = smDetail(tab), r = view.querySelector('.sm-r');
  r.querySelector('.sm-det').innerHTML = smDetHtml(D);
  const tag = r.querySelector('.t-stage-tag b'); if (tag) tag.textContent = D.tag;
  const st = r.querySelector('.t-stage'), code = st.querySelector('.sm-code');
  if (D.code) { if (code) code.innerHTML = TERM.code(D.code); else st.insertAdjacentHTML('beforeend', '<span class="sm-code">' + TERM.code(D.code) + '</span>'); } else if (code) code.remove();
  smView(D.view);
  TERM.foot(); // what Enter does for this row
  MTIP.prepare();
}
function smSelect(i, focus) {
  if (goalEnd) goalEnd();
  const tab = smTab(), rows = smRows(tab); if (!rows.length) return;
  i = clamp(i, 0, rows.length - 1);
  if (tab === 'destroyer') { if (i === SM.dept) { if (focus) smFocusRow(i); return; } smSetDept(i); smPaint(); }
  else { if (i === smPickIdx(tab, rows)) { if (focus) smFocusRow(i); return; } SM.pick[smPickKey(tab)] = rows[i].key; smPaint(); }
  const f = document.activeElement; // focus and selection stay on the same row
  if (focus || (f && f.classList && f.classList.contains('sm-row') && +f.dataset.i !== i)) smFocusRow(i);
  AU.init(); AU.play('beep', 0);
}
function smFocusRow(i) { const b = document.querySelectorAll('#tBody .sm-row')[i]; if (b) TERM.focusItem(b); }
/* Enter / the purchase button: unlock the picked stratagem or install the module's next tier. Samples are spent and saved at once. */
function smBuy() {
  const tab = smTab(), rows = smRows(tab), r = rows[smPickIdx(tab, rows)]; if (!r) return false;
  if (tab === 'destroyer') { TERM.go('ship', 'stratagems'); return true; }
  if (tab === 'stratagems' && r.state === 'own' && !(SAVE.loadout || []).includes(r.key)) return smEquip(r.key);
  if (r.state === 'own' || !r.cost) { AU.init(); AU.play('beep', 0); TERM.toast(tab === 'module' ? r.name + ' is installed' : r.name + ' is already unlocked'); return false; }
  const btn = $('smBuy'), fromBtn = !!btn && document.activeElement === btn;
  if (tab === 'module' && !r.next) { // tiers go in order: refuse, then walk the selection to the tier that comes first
    AU.init(); AU.play('err'); TERM.shake(btn); TERM.toast('Install ' + smTierName(r.m, r.L + 1) + ' first', true);
    smSelect(rows.findIndex(x => x.m === r.m && x.next), true); return false;
  }
  if (!TERM.spend(r.cost, btn)) return false; // refused: sound, shake and toast come from the frame
  if (tab === 'stratagems') { isUnlocked(r.key); if (!SAVE.unlocked.includes(r.key)) SAVE.unlocked.push(r.key); AU.play('pickup'); SM.fresh = r.key; }
  else { SAVE.ship = SAVE.ship || {}; SAVE.ship[r.m.id] = Math.min(3, r.t); AU.play('done'); }
  saveGame(); TERM.chrome(true);
  smPaint(true);
  smMoment(tab, r);
  if (fromBtn) smFocusRow(smPickIdx(tab, smRows(tab))); // the button is gone (OWNED box): keep focus on the list
  const row = document.querySelector('#tBody .sm-row.on'); TERM.flash(row, true); TERM.flash(document.querySelector('#tBody .sm-cta > :first-child'), true);
  return true;
}

/* bought: the reveal over the stage. A module tier also lights its bay on the ship schematic, with its numbers before and after. */
function smMoment(tab, r) {
  const stage = document.querySelector('#tBody .sm-stage');
  if (tab !== 'module') { buyMoment({ stage, id: r.key, name: r.name, stamp: 'UNLOCKED', cost: r.cost }); return; }
  smView({ kind: 'dest', id: smDept().id }); SMV.hit = 1; stage.classList.add('lit');
  const tag = stage.querySelector('.t-stage-tag b'); if (tag) tag.textContent = smDept().name;
  buyMoment({ stage, id: r.key, name: r.name, stamp: r.t >= 3 ? 'TOP TIER' : 'INSTALLED', cost: r.cost, big: true, rows: smStep(r.m, r.t),
    done() { stage.classList.remove('lit'); if (stage.isConnected) { const D = smDetail(smTab()); if (tag) tag.textContent = D.tag; smView(D.view); } } });
}
/* an owned stratagem that isn't carried: into a free slot, or on to the loadout screen to choose what it replaces */
function smEquip(id) {
  AU.init(); SM.fresh = '';
  if ((SAVE.loadout = SAVE.loadout || []).length < MAX_LOADOUT) {
    SAVE.loadout.push(id); saveGame(); buildActive(); bindLoadout(); AU.play('lock', 1);
    TERM.chrome(); TERM.toast(CALLIN_BY_ID[id].name + ' · SLOT ' + SAVE.loadout.length); smPaint(true); return true;
  }
  AU.play('beep', 2); TERM.go('loadout', 'squad');
  const card = document.querySelector('#tBody .slo-card[data-id="' + id + '"]'); if (card) TERM.focusItem(card);
  return true;
}

/* ---------- registration ---------- */
TERM.add('ship', {
  title: 'SHIP MANAGEMENT', short: 'SHIP', order: 30,
  glyph: '<path d="M1 14.5l4.2-3.6h5.4l2.3-3.4h4.4l1.2 3.4H23l-2.6 5.6H3.2z"/><path d="M6 18.8h13v1.7H6z"/>',
  tabs: () => goalTabs('ship', SM_TABS),
  alias: { ship: null },
  sub: () => SHIP_NAME,
  cats: () => SM_DEPTS.map(d => [d.id, d.name]),
  render: smRender,
  bind(body) {
    const view = body.querySelector('.t-view.sm');
    view.addEventListener('click', e => {
      const row = e.target.closest('.sm-row'), go = e.target.closest('[data-go]');
      if (row) smSelect(+row.dataset.i);
      else if (go) TERM.go('ship', go.dataset.go);
      else if (e.target.closest('#smBuy, #smEquip')) smBuy();
      else if (e.target.closest('[data-open]')) goalGo(e.target.closest('[data-open]').dataset.open);
    });
    // focus that reaches a row by other means (the gamepad d-pad, Tab-free focus moves) selects it too
    view.addEventListener('focusin', e => { const row = e.target.closest && e.target.closest('.sm-row'); if (row) smSelect(+row.dataset.i); });
    SMV.key = '';
    goalLook('ship', smTab());
    smView(smDetail(smTab()).view);
    // the picked row takes focus when nothing else has it, so Enter, the d-pad and gamepad A start from the list
    const f = document.activeElement; if (!f || f === document.body) smFocusRow(smPickIdx(smTab(), smRows(smTab())));
  },
  leave() { SMV.run++; SMV.mine = ''; SMV.key = ''; SMV.cv = null; smStopArt(); },
  onCat(cat) { const i = SM_DEPTS.findIndex(d => d.id === cat); smSetDept(i < 0 ? 0 : i); smPaint(true); },
  onCompare() { smPaint(); },
  compare: () => true,
  select: tab => { if (tab === 'destroyer') return 'Open stratagems'; const rows = smRows(tab), r = rows[smPickIdx(tab, rows)], own = r && r.state === 'own'; return tab === 'module' ? own ? 'Installed' : 'Purchase' : !own ? 'Unlock' : (SAVE.loadout || []).includes(r.key) ? 'Equipped' : 'Equip'; },
  onKey(e, tab) {
    const k = e.code, a = document.activeElement, rows = smRows(tab), at = smPickIdx(tab, rows);
    // the upgrade card under the list: down from the last row, up again to the picked row
    const nx = document.querySelector('#tBody .sm-nxb'), low = nx && a === nx;
    if (k === 'ArrowUp' || k === 'KeyW') { if (low) smFocusRow(at); else smSelect(at - 1, true); return true; }
    if (k === 'ArrowDown' || k === 'KeyS') { if (at === rows.length - 1 && nx && nx.getClientRects().length) TERM.focusItem(nx); else if (!low) smSelect(at + 1, true); return true; }
    if (k === 'KeyX' && tab !== 'destroyer' && rows[at] && rows[at].state !== 'own') { if (!e.repeat) goalPin(rows[at].key); return true; }
    if (k === 'Home' || k === 'End') { smSelect(k === 'Home' ? 0 : rows.length - 1, true); return true; }
    // left from the detail panel goes back to the picked row: the buy button sits low and to the right of the list,
    // so the frame's spatial move ("more beside than ahead") finds no row that way
    if ((k === 'ArrowLeft' || k === 'KeyA') && a && a.closest && a.closest('#tBody .sm-r')) { const pin = a.id === 'smBuy' && document.querySelector('#tBody .sm-cta .gl-pin'); if (pin) TERM.focusItem(pin); else smFocusRow(at); return true; }
    if ((k === 'ArrowRight' || k === 'KeyD') && (!a || a === document.body || a.classList.contains('sm-row'))) {
      const b = document.querySelector('#tBody .sm-cta .t-btn.amber, #tBody #smBuy') || document.querySelector('#tBody .sm-cta button'); if (b) { TERM.focusItem(b); return true; }
      return false;
    }
    if (k === 'Enter' || k === 'NumpadEnter' || k === 'Space') {
      if (a && a.tagName === 'BUTTON' && !a.classList.contains('sm-row')) return false; // the browser presses the focused button (ours or the footer's)
      if (!e.repeat) smBuy();
      return true;
    }
    return false;
  },
  badge: () => { const t = SHIP_MODULES.reduce((n, m) => n + moduleLvl(m.id), 0); return t ? t + '/' + SHIP_MODULES.length * 3 : ''; },
});

/* ---------- preview viewport ----------
   DESTROYER: our own schematic of the SDV Unbroken Oath with the picked department lit (smShipScene).
   STRATAGEMS / SHIP MODULE: the art helper's startPreview (10d-menu-art) when it is loaded; smFieldScene otherwise. */
const SMV = { hit: 0, run: 0, key: '', cv: null, art: null, mine: '', dept: 'eng' };
/* what runs on the canvas: one of our loops (SMV.mine = 'ship' or 'field'; SMV.run++ stops it) or the art helper's scene (SMV.art) */
function smView(spec) {
  const cv = $('smCv'); if (!cv || !spec) return;
  const key = spec.kind + ':' + spec.id + ':' + (spec.tier || 0); if (SMV.key === key && SMV.cv === cv) return;
  if (SMV.cv !== cv) { smStopArt(); SMV.run++; SMV.mine = ''; SMV.cv = cv; } // a new canvas after a re-render
  SMV.key = key;
  const holo = cv.parentNode.querySelector('.sm-holo');
  if (spec.kind === 'dest') {
    if (holo) holo.remove();
    smStopArt(); SMV.dept = spec.id;
    if (SMV.mine !== 'ship') { SMV.mine = 'ship'; smShipScene(cv); }
    return;
  }
  /* the art helper (10d-menu-art) draws the item when it has a scene for it: startPreview may return null, a handle with
     live: false, or set() may return false when it has none, and then our own hologram shows instead */
  if (typeof startPreview === 'function') {
    let h = null;
    try {
      if (SMV.art) h = SMV.art.set(spec) === false ? null : SMV.art;
      else { h = startPreview(cv, spec) || null; if (h && h.live === false) { h.stop(); h = null; } }
    } catch (e) { console.error(e); h = null; }
    if (h) { if (holo) holo.remove(); if (SMV.mine) { SMV.run++; SMV.mine = ''; } SMV.art = h; return; }
    smStopArt();
  }
  // fallback: the item's own icon as a hologram over a field scene
  const c = spec.kind === 'stratagem' ? CALLIN_BY_ID[spec.id] : null;
  const html = '<div class="sm-holo' + (c ? ' c-' + c.cat : ' sm-bay') + '">' + (c ? iconBox(c.icon, c.cat) : smModIcon(spec.id)) + '</div>';
  if (holo) holo.outerHTML = html; else cv.insertAdjacentHTML('afterend', html);
  if (SMV.mine !== 'field') { SMV.mine = 'field'; smFieldScene(cv); }
}
function smStopArt() { if (SMV.art) { try { SMV.art.stop(); } catch (e) { console.error(e); } SMV.art = null; } }
/* keeps a canvas at its laid-out size × device pixels; returns false once it has left the page */
function smFit(cv) {
  if (!cv.isConnected) return false;
  const dpr = Math.min(2, (devicePixelRatio || 1) * (typeof uiK === 'function' ? uiK() : 1)), w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  return true;
}
function smClock(t) { const el = $('smClock'); if (el) { const s = Math.floor(t); el.textContent = 'T+' + String(Math.floor(s / 3600)).padStart(2, '0') + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); } }
const SM_T0 = performance.now();

/* the destroyer, side on, bow to the right, in a 1000 × 300 box. Department regions are hull slices (the bridge is its tower). */
const SM_SHIP = {
  hull: [[40, 128], [150, 112], [420, 104], [585, 100], [720, 100], [860, 116], [975, 148], [880, 176], [720, 192], [520, 200], [300, 198], [150, 186], [40, 172]],
  tower: [[588, 100], [606, 66], [676, 60], [708, 98]],
  top: [[620, 66], [628, 50], [662, 48], [668, 64]],
  zone: { log: [50, 190], rob: [190, 330], eng: [330, 440], hgr: [440, 560], pod: [560, 700], orb: [700, 985] },
  at: { log: [120, 150], rob: [262, 152], eng: [386, 150], hgr: [500, 188], pod: [636, 176], brg: [646, 76], orb: [842, 140] },
};
/* every frame starts from a clean context: the art helper (10d-menu-art) may hand this canvas back with its own state left on it */
function smScnReset(g) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.filter = 'none';
  g.shadowBlur = 0; g.shadowColor = 'rgba(0,0,0,0)'; g.setLineDash([]); g.lineDashOffset = 0; g.lineCap = 'butt'; g.lineJoin = 'miter';
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; if ('letterSpacing' in g) g.letterSpacing = '0px';
}
const smScnCalm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const smScnLayer = (w, h, old) => { const c = old || document.createElement('canvas'); c.width = w; c.height = h; return c; };

/* the destroyer, side on, bow right (SM_SHIP world box 1000 × 300, plume to x −80) */
function smShipScene(cv) {
  const run = ++SMV.run, g = cv.getContext('2d'), calm = smScnCalm();
  const R = mulberry32(911), stars = Array.from({ length: 220 }, () => [R(), R(), R(), R() * TAU]);
  const Pth = pts => { const p = new Path2D(); pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); return p; };
  const hullP = Pth(SM_SHIP.hull), towP = Pth(SM_SHIP.tower), topP = Pth(SM_SHIP.top), twP = new Path2D(); twP.addPath(towP); twP.addPath(topP);
  const TOPE = SM_SHIP.hull.slice(0, 7), BOTE = SM_SHIP.hull.slice(6).reverse();
  const edge = (pts, x) => { for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; if (x <= x1) return y0 + (y1 - y0) * clamp((x - x0) / (x1 - x0), 0, 1); } return pts[pts.length - 1][1]; };
  const planetCol = (G.world && G.world.pal && G.world.pal.ground) || '#342e2b';
  const shipName = (typeof SHIP_NAME === 'string' ? SHIP_NAME : '').toUpperCase();
  const HEAD = 'Rajdhani, "Barlow Condensed", sans-serif', MONO = '"JetBrains Mono", ui-monospace, monospace';
  const AMB = '245,184,46', CY = '140,210,255';
  /* where the callout goes per department: below the hull (centred, or left / right of a world x that keeps it off the animation), or beside the tower */
  const CALL = { log: ['b', 'c'], rob: ['b', 'c'], eng: ['b', 'c'], hgr: ['b', 'r', 514], pod: ['b', 'l', 588], orb: ['b', 'l', 905], brg: ['s', 'r', 712] };
  const ZONE = id => id === 'brg' ? [588, 708] : SM_SHIP.zone[id] || [0, 0];
  let L = null, last = 0, t = 0, glow = {}, sel0 = '', selT = 0, info = null, infoT = 0;
  const pods = [], jets = [], shells = [], sparks = []; let podT = 0, jetT = 0, shotT = 0.3, shot1 = 0, gunK = [0, 0], flash = [0, 0], sparkT = 0;

  /* ---- layout and the baked layers (rebuilt when the canvas size changes) ---- */
  function layout(W, H) {
    const k = W / Math.max(1, cv.clientWidth || W), top = 10 * k, bot = 66 * k;
    const s = Math.max(0.05, Math.min((W - 28 * k) / 1080, (H - top - bot) / 194));
    const free = Math.max(0, H - top - bot - 194 * s);
    const ox = (W - 1080 * s) / 2 + 80 * s, oy = top + free * 0.45 - 24 * s;
    const n = { W, H, k, s, ox, oy, X: x => ox + x * s, Y: y => oy + y * s, compact: H / k < 230 };
    n.pTop = Math.max(n.Y(206) + 42 * k, H * 0.68); n.pR = Math.max(W * 1.35, H * 2); n.pX = W * 0.56;
    n.bg = smScnLayer(W, H, L && L.bg); n.hull = smScnLayer(W, H, L && L.hull);
    bakeBg(n); bakeHull(n);
    return n;
  }
  function bakeBg(n) {
    const c = n.bg.getContext('2d'), { W, H, k } = n;
    let gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#02050a'); gr.addColorStop(0.55, '#06101b'); gr.addColorStop(1, '#0b1826');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    for (const [x, y, r, a] of [[0.18, 0.3, 0.55, 0.16], [0.62, 0.12, 0.4, 0.07]]) { // nebula haze
      gr = c.createRadialGradient(W * x, H * y, 0, W * x, H * y, W * r); gr.addColorStop(0, 'rgba(40,110,160,' + a + ')'); gr.addColorStop(1, 'rgba(40,110,160,0)'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
    }
    gr = c.createRadialGradient(W * 0.93, H * 0.06, 0, W * 0.93, H * 0.06, W * 0.38); gr.addColorStop(0, 'rgba(255,236,200,.35)'); gr.addColorStop(0.12, 'rgba(255,200,140,.12)'); gr.addColorStop(1, 'rgba(255,170,90,0)');
    c.fillStyle = gr; c.fillRect(0, 0, W, H); // far sun, top right
    c.globalCompositeOperation = 'lighter'; gr = c.createLinearGradient(W * 0.6, 0, W, 0); gr.addColorStop(0, 'rgba(160,210,255,0)'); gr.addColorStop(1, 'rgba(200,230,255,.22)');
    c.fillStyle = gr; c.fillRect(W * 0.6, H * 0.06 - k, W * 0.4, 2 * k); c.globalCompositeOperation = 'source-over'; // anamorphic streak
    for (const [x, y, b] of stars) if (b < 0.8) { c.fillStyle = 'rgba(200,220,255,' + (0.12 + b * 0.4) + ')'; const r = (0.6 + b) * k; c.fillRect(x * W, y * H, r, r); }
    c.setTransform(n.s, 0, 0, n.s, n.ox, n.oy); c.strokeStyle = 'rgba(56,189,248,.055)'; c.lineWidth = k / n.s; c.beginPath(); // blueprint grid in ship units
    for (let x = -100; x <= 1100; x += 50) { c.moveTo(x, -400); c.lineTo(x, 700); } for (let y = -400; y <= 700; y += 50) { c.moveTo(-100, y); c.lineTo(1100, y); } c.stroke();
    c.setTransform(1, 0, 0, 1, 0, 0);
    // the planet below: the biome colour, lit from the sun side, with a layered atmosphere rim
    const px = n.pX, py = n.pTop + n.pR, pr = n.pR;
    c.save(); c.beginPath(); c.arc(px, py, pr, 0, TAU); c.clip();
    c.fillStyle = planetCol; c.globalAlpha = 0.5; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
    gr = c.createRadialGradient(W * 0.9, n.pTop - H * 0.2, 0, W * 0.9, n.pTop - H * 0.2, W * 0.9); gr.addColorStop(0, 'rgba(255,220,180,.18)'); gr.addColorStop(0.5, 'rgba(0,0,0,.25)'); gr.addColorStop(1, 'rgba(0,0,0,.75)');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    const rp = mulberry32(5), depth = Math.max(1, H - n.pTop); // cloud decks and dark land, flatter toward the limb
    for (let i = 0; i < 46; i++) { const f = Math.pow(rp(), 1.4), y = n.pTop + f * depth * 1.1, rx = (40 + rp() * 150) * k * (0.5 + f), ry = rx * (0.05 + 0.14 * f);
      c.fillStyle = i % 3 ? 'rgba(225,235,245,' + (0.03 + rp() * 0.05) + ')' : 'rgba(0,0,0,' + (0.1 + rp() * 0.12) + ')'; c.beginPath(); c.ellipse(rp() * W, y, rx, ry, (rp() - 0.5) * 0.08, 0, TAU); c.fill(); }
    c.restore();
    const rim = c.createLinearGradient(0, 0, W, 0); rim.addColorStop(0, 'rgba(90,170,255,.25)'); rim.addColorStop(0.7, 'rgba(120,200,255,.85)'); rim.addColorStop(1, 'rgba(170,225,255,1)');
    for (const [w, a] of [[22, 0.05], [10, 0.1], [4, 0.28], [1.4, 0.9]]) { c.globalAlpha = a; c.strokeStyle = rim; c.lineWidth = w * k; c.beginPath(); c.arc(px, py, pr - w * k * 0.3, Math.PI * 1.02, Math.PI * 1.98); c.stroke(); }
    c.globalAlpha = 1;
    gr = c.createLinearGradient(0, n.pTop - 40 * k, 0, n.pTop + 4 * k); gr.addColorStop(0, 'rgba(90,170,255,0)'); gr.addColorStop(1, 'rgba(90,170,255,.08)'); c.fillStyle = gr; c.fillRect(0, n.pTop - 40 * k, W, 44 * k);
    n.tw = stars.filter(([x, y, b]) => b >= 0.8 && Math.hypot(x * W - px, y * H - py) > pr + 6 * k); // live twinklers, only in open space
  }
  function bakeHull(n) {
    const c = n.hull.getContext('2d'), px = v => v * n.k / n.s;
    c.clearRect(0, 0, n.W, n.H); c.setTransform(n.s, 0, 0, n.s, n.ox, n.oy); c.lineJoin = 'round'; c.lineCap = 'round';
    let gr = c.createLinearGradient(0, 96, 0, 204); gr.addColorStop(0, '#2c4a66'); gr.addColorStop(0.2, '#1a2f45'); gr.addColorStop(0.62, '#101d2c'); gr.addColorStop(1, '#09111b');
    c.fillStyle = gr; c.fill(hullP);
    gr = c.createLinearGradient(0, 44, 0, 100); gr.addColorStop(0, '#34567a'); gr.addColorStop(1, '#162a3e'); c.fillStyle = gr; c.fill(towP); c.fill(topP);
    c.save(); c.clip(hullP);
    c.fillStyle = 'rgba(0,0,0,.24)'; c.fillRect(0, 168, 1000, 40); // lower armour belt
    c.fillStyle = 'rgba(120,190,240,.05)'; c.fillRect(0, 128, 1000, 6);
    const rim = c.createLinearGradient(0, 98, 0, 124); rim.addColorStop(0, 'rgba(180,230,255,.5)'); rim.addColorStop(1, 'rgba(180,230,255,0)');
    c.strokeStyle = rim; c.lineWidth = 16; c.stroke(hullP); // sun-side rim light along the top
    c.lineWidth = px(1); c.strokeStyle = 'rgba(' + CY + ',.07)'; c.beginPath(); for (let x = 60; x < 980; x += 35) { c.moveTo(x, 96); c.lineTo(x, 206); } c.stroke();
    c.strokeStyle = 'rgba(' + CY + ',.22)'; c.beginPath(); for (const x of [190, 330, 440, 560, 700]) { c.moveTo(x, 96); c.lineTo(x, 206); } c.moveTo(40, 150); c.lineTo(940, 150); c.moveTo(40, 168); c.lineTo(900, 168); c.stroke();
    const r2 = mulberry32(77); c.strokeStyle = 'rgba(' + CY + ',.12)'; c.beginPath(); // plate seams
    for (let i = 0; i < 46; i++) { const x = 70 + r2() * 860, y = edge(TOPE, x) + 8 + r2() * (edge(BOTE, x) - edge(TOPE, x) - 16); c.moveTo(x, y); c.lineTo(x + 14 + r2() * 30, y); } c.stroke();
    c.fillStyle = 'rgba(190,230,255,.5)'; for (let x = 200; x < 556; x += 13) if ((x / 13 | 0) % 5) c.fillRect(x, edge(TOPE, x) + 12, 4, 2.2);
    c.fillStyle = 'rgba(190,230,255,.22)'; for (let x = 210; x < 690; x += 17) c.fillRect(x, 158, 3, 1.8);
    c.restore();
    c.save(); c.clip(towP); c.fillStyle = 'rgba(190,230,255,.6)'; for (let x = 612; x < 690; x += 8) c.fillRect(x, 72, 4, 2.2); c.restore();
    // dorsal greebles (vents, masts) and the belly: hangar door frame, pod tubes
    const r3 = mulberry32(31); c.fillStyle = '#18293b'; c.strokeStyle = 'rgba(' + CY + ',.55)'; c.lineWidth = px(1);
    for (let x = 175; x < 570; x += 22 + r3() * 26) { const w = 8 + r3() * 16, h = 3 + r3() * 6, y = edge(TOPE, x + w / 2); c.fillRect(x, y - h, w, h + 1); c.strokeRect(x, y - h, w, h + 1); }
    for (const x of [300, 470]) { const y = edge(TOPE, x); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 18); c.moveTo(x - 4, y - 12); c.lineTo(x + 4, y - 12); c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(452, 197, 86, 6); c.strokeRect(452, 197, 86, 6);
    c.beginPath(); c.moveTo(452, 200); c.lineTo(440, 218); c.moveTo(538, 199); c.lineTo(550, 217); c.stroke();
    for (let q = 0; q < 4; q++) { c.fillStyle = '#122233'; c.fillRect(598 + q * 22, 190, 12, 10); c.strokeRect(598 + q * 22, 190, 12, 10); }
    c.beginPath(); c.moveTo(645, 48); c.lineTo(645, 22); c.moveTo(656, 48); c.lineTo(663, 30); c.moveTo(638, 34); c.lineTo(652, 34); c.stroke();
    for (const y of [136, 152, 168]) { c.fillStyle = '#0f1c2a'; c.beginPath(); c.moveTo(40, y - 6); c.lineTo(20, y - 9); c.lineTo(20, y + 9); c.lineTo(40, y + 6); c.closePath(); c.fill(); c.stroke(); }
    c.fillStyle = 'rgba(' + AMB + ',.55)'; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(905 + i * 9, 132); c.lineTo(911 + i * 9, 132); c.lineTo(917 + i * 9, 140); c.lineTo(911 + i * 9, 140); c.closePath(); c.fill(); } // bow chevrons
    // outline: a soft glow pass, then the crisp line
    c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(70,160,255,.18)'; c.lineWidth = px(6);
    for (const p of [hullP, towP, topP]) c.stroke(p);
    c.globalCompositeOperation = 'source-over'; c.strokeStyle = 'rgba(150,215,255,.92)'; c.lineWidth = px(1.3);
    for (const p of [hullP, towP, topP]) c.stroke(p);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* ---- live parts ---- */
  const gun = (i, x, y, a, len, n) => { // turret with recoil
    const px = v => v * n.k / n.s, kick = gunK[i] * 7;
    g.save(); g.translate(x, y); g.rotate(a); g.lineWidth = px(1.1); g.strokeStyle = 'rgba(' + CY + ',.8)'; g.fillStyle = '#132436';
    g.fillRect(4 - kick, -5, len, 3); g.strokeRect(4 - kick, -5, len, 3); g.fillRect(4 - kick, 2, len, 3); g.strokeRect(4 - kick, 2, len, 3);
    g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.stroke(); g.restore();
  };
  function zoneGlow(n, id, a) { // the picked department: amber light, hatching and bright section edges, clipped to its hull slice (or the tower)
    if (a < 0.01) return;
    const [x0, x1] = ZONE(id), clipP = id === 'brg' ? null : hullP;
    g.save();
    if (clipP) { g.beginPath(); g.rect(x0, 0, x1 - x0, 300); g.clip(); g.clip(clipP); } else g.clip(twP);
    g.fillStyle = 'rgba(14,9,2,' + 0.6 * a + ')'; g.fillRect(x0, 0, x1 - x0, 300); // take the blue out first, so the amber reads amber (not olive)
    g.globalCompositeOperation = 'lighter';
    const gr = g.createLinearGradient(0, id === 'brg' ? 44 : 96, 0, id === 'brg' ? 100 : 206); gr.addColorStop(0, 'rgba(' + AMB + ',' + 0.5 * a + ')'); gr.addColorStop(0.5, 'rgba(' + AMB + ',' + 0.2 * a + ')'); gr.addColorStop(1, 'rgba(' + AMB + ',' + 0.12 * a + ')');
    g.fillStyle = gr; g.fillRect(x0, 0, x1 - x0, 300);
    g.strokeStyle = 'rgba(' + AMB + ',' + 0.13 * a + ')'; g.lineWidth = 2; g.beginPath(); for (let x = x0 - 120; x < x1; x += 9) { g.moveTo(x, 210); g.lineTo(x + 110, 40); } g.stroke();
    g.globalCompositeOperation = 'source-over'; g.strokeStyle = 'rgba(' + AMB + ',' + 0.95 * a + ')'; g.lineWidth = 2.2 * n.k / n.s; g.beginPath();
    if (clipP) { g.moveTo(x0 + 1, 0); g.lineTo(x0 + 1, 300); g.moveTo(x1 - 1, 0); g.lineTo(x1 - 1, 300); g.stroke(); } else { g.stroke(towP); g.stroke(topP); }
    g.restore();
    // corner brackets outside the hull, in screen pixels
    const k = n.k, b = 7 * k, yt = n.Y(id === 'brg' ? 46 : Math.min(edge(TOPE, x0), edge(TOPE, x1))) - 6 * k, yb = n.Y(id === 'brg' ? 102 : Math.max(edge(BOTE, x0), edge(BOTE, x1))) + 6 * k, L0 = n.X(x0), L1 = n.X(x1);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.strokeStyle = 'rgba(' + AMB + ',' + a + ')'; g.lineWidth = 1.5 * k; g.beginPath();
    g.moveTo(L0, yt + b); g.lineTo(L0, yt); g.lineTo(L0 + b, yt); g.moveTo(L1 - b, yt); g.lineTo(L1, yt); g.lineTo(L1, yt + b);
    g.moveTo(L0, yb - b); g.lineTo(L0, yb); g.lineTo(L0 + b, yb); g.moveTo(L1 - b, yb); g.lineTo(L1, yb); g.lineTo(L1, yb - b); g.stroke(); g.restore();
  }
  function installed(n, id, h) { // a tier was just fitted: the bay flares and a light runs out along the hull from it
    const [x0, x1] = ZONE(id), cx = (x0 + x1) / 2, r = (1 - h) * 900;
    g.save(); g.clip(id === 'brg' ? twP : hullP); g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(' + AMB + ',' + 0.7 * h * h + ')'; g.fillRect(x0, 0, x1 - x0, 300); g.restore();
    if (calm) return;
    g.save(); g.clip(hullP); g.globalCompositeOperation = 'lighter';
    for (const s of [-1, 1]) { const x = cx + s * r, gr = g.createLinearGradient(x - s * 120, 0, x, 0); gr.addColorStop(0, 'rgba(' + AMB + ',0)'); gr.addColorStop(1, 'rgba(255,226,160,' + 0.75 * h + ')'); g.fillStyle = gr; g.fillRect(Math.min(x, x - s * 120), 90, 120, 120); }
    g.restore();
  }
  function action(n, dt) { // per department: guns fire, jets launch, pods drop, the bridge transmits, the bays work
    const k = n.k / n.s, A = glow;
    g.globalCompositeOperation = 'lighter';
    // orbital cannons: alternate guns, barrel recoil, muzzle flash, shells streaking down toward the planet
    const fire = i => { gunK[i] = 1; flash[i] = 1; const [x, y, a] = i ? [920, 193, 0.1] : [868, 100, -0.06]; shells.push({ x, y, vx: Math.cos(a + 0.55) * 760, vy: Math.sin(a + 0.55) * 760, t: 0 }); };
    if (A.orb > 0.3) { shotT -= dt; if (shotT <= 0) { shotT = 1.2; shot1 = 0.19; fire(0); } }
    if (shot1 > 0 && (shot1 -= dt) <= 0) fire(1);
    for (const i of [0, 1]) { gunK[i] = Math.max(0, gunK[i] - dt * 4); flash[i] = Math.max(0, flash[i] - dt * 6); }
    for (const [i, x, y] of [[0, 870, 100], [1, 922, 193]]) if (flash[i] > 0) { const f = flash[i], m = g.createRadialGradient(x, y, 0, x, y, 34); m.addColorStop(0, 'rgba(255,244,214,' + f + ')'); m.addColorStop(0.3, 'rgba(255,170,80,' + 0.6 * f + ')'); m.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = m; g.fillRect(x - 34, y - 34, 68, 68); }
    for (let i = shells.length - 1; i >= 0; i--) { const q = shells[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.t > 0.7) { shells.splice(i, 1); continue; }
      const a = 1 - q.t / 0.7, l = 0.05, tr = g.createLinearGradient(q.x - q.vx * l, q.y - q.vy * l, q.x, q.y); tr.addColorStop(0, 'rgba(255,160,70,0)'); tr.addColorStop(1, 'rgba(255,236,190,' + a + ')');
      g.strokeStyle = tr; g.lineWidth = 2.2 * k; g.beginPath(); g.moveTo(q.x - q.vx * l, q.y - q.vy * l); g.lineTo(q.x, q.y); g.stroke(); }
    // hangar: the door glows, jets drop out and peel away astern
    if (A.hgr > 0.3) { jetT -= dt; if (jetT <= 0) { jetT = 1.5; jets.push({ x: 496, y: 204, vx: -30, vy: 34, t: 0 }); } }
    if (A.hgr > 0.05) { g.fillStyle = 'rgba(' + AMB + ',' + 0.5 * A.hgr * (0.75 + 0.25 * Math.sin(t * 5)) + ')'; g.fillRect(454, 199, 82, 3); }
    for (let i = jets.length - 1; i >= 0; i--) { const j = jets[i]; j.t += dt; j.vx -= dt * 300; j.vy += dt * 26; j.x += j.vx * dt; j.y += j.vy * dt; if (j.t > 1.6) { jets.splice(i, 1); continue; }
      const a = Math.min(1, (1.6 - j.t) * 2); g.save(); g.translate(j.x, j.y); g.rotate(Math.atan2(j.vy, j.vx));
      const tr = g.createLinearGradient(-6, 0, -46, 0); tr.addColorStop(0, 'rgba(255,200,130,' + 0.9 * a + ')'); tr.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = tr; g.fillRect(-46, -1.6, 40, 3.2);
      g.fillStyle = 'rgba(190,230,255,' + a + ')'; g.beginPath(); g.moveTo(11, 0); g.lineTo(-7, -7); g.lineTo(-3, 0); g.lineTo(-7, 7); g.closePath(); g.fill(); g.restore(); }
    // hellpod bay: tubes flash, pods fall with a growing re-entry flame
    if (A.pod > 0.3) { podT -= dt; if (podT <= 0) { podT = 0.6; pods.push({ x: 604 + ((Math.random() * 4) | 0) * 22, y: 200, v: 50, t: 0 }); } }
    for (let i = pods.length - 1; i >= 0; i--) { const q = pods[i]; q.t += dt; q.v += dt * 260; q.y += q.v * dt; const lim = (n.pTop - n.oy) / n.s + 10; if (q.y > lim + 30) { pods.splice(i, 1); continue; }
      const a = clamp((lim + 30 - q.y) / 40, 0, 1), fl = 18 + q.v * 0.12; if (q.t < 0.12) { g.fillStyle = 'rgba(255,220,160,' + (1 - q.t / 0.12) + ')'; g.fillRect(q.x - 2, 192, 16, 10); }
      const tr = g.createLinearGradient(0, q.y - fl, 0, q.y); tr.addColorStop(0, 'rgba(255,110,40,0)'); tr.addColorStop(1, 'rgba(255,210,140,' + 0.9 * a + ')'); g.fillStyle = tr; g.fillRect(q.x + 2, q.y - fl, 8, fl);
      g.fillStyle = 'rgba(255,240,210,' + a + ')'; g.fillRect(q.x + 3, q.y, 6, 9); }
    // command bridge: transmit rings and an uplink beam from the mast
    if (A.brg > 0.05) { for (let i = 0; i < 3; i++) { const p = (t * 0.55 + i / 3) % 1; g.strokeStyle = 'rgba(' + AMB + ',' + (1 - p) * 0.75 * A.brg + ')'; g.lineWidth = 1.6 * k; g.beginPath(); g.arc(645, 22, 6 + p * 48, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); }
      const top = -n.oy / n.s, gr = g.createLinearGradient(0, 22, 0, top); gr.addColorStop(0, 'rgba(' + AMB + ',' + 0.35 * A.brg + ')'); gr.addColorStop(1, 'rgba(' + AMB + ',0)'); g.fillStyle = gr; g.fillRect(644, top, 2 * k, 22 - top);
      g.fillStyle = 'rgba(255,230,170,' + 0.9 * A.brg + ')'; for (let i = 0; i < 3; i++) { const y = 22 - ((t * 120 + i * 40) % 120) * (22 - top) / 120; g.fillRect(643, y, 4 * k, 6 * k); } }
    // bays (engineering, robotics, logistics): chase lights along the deck and blinking lamps; engineering welds, robotics flies a drone
    for (const id of ['eng', 'rob', 'log']) { const a = A[id]; if (a < 0.05) continue; const [x0, x1] = SM_SHIP.zone[id], y = id === 'log' ? 176 : 174;
      for (let i = 0; i < 6; i++) { const p = (t * 0.35 + i / 6) % 1, x = x0 + 8 + p * (x1 - x0 - 16); g.fillStyle = 'rgba(255,210,120,' + 0.7 * a * Math.sin(p * Math.PI) + ')'; g.fillRect(x, y, 7, 3); }
      for (let i = 0; i < 4; i++) { const on = Math.sin(t * 4 + i * 1.7 + x0) > 0; g.fillStyle = 'rgba(255,220,140,' + (on ? 0.9 : 0.15) * a + ')'; g.fillRect(x0 + 14 + i * (x1 - x0 - 28) / 3, 130, 4, 4); } }
    if (A.eng > 0.3) { sparkT -= dt; if (sparkT <= 0) { sparkT = 0.08 + Math.random() * 0.3; const x = 350 + Math.random() * 70, y = 140 + Math.random() * 20; for (let i = 0; i < 4; i++) sparks.push({ x, y, vx: (Math.random() - 0.5) * 90, vy: -Math.random() * 60, t: 0 }); } }
    for (let i = sparks.length - 1; i >= 0; i--) { const q = sparks[i]; q.t += dt; q.vy += dt * 260; q.x += q.vx * dt; q.y += q.vy * dt; if (q.t > 0.45) { sparks.splice(i, 1); continue; } g.fillStyle = 'rgba(255,230,170,' + (1 - q.t / 0.45) + ')'; g.fillRect(q.x, q.y, 2 * k, 2 * k); }
    if (A.rob > 0.05) { const a = t * 1.3, x = 262 + Math.cos(a) * 52, y = 178 + Math.sin(a) * 8, m = g.createRadialGradient(x, y, 0, x, y, 12); m.addColorStop(0, 'rgba(140,230,255,' + A.rob + ')'); m.addColorStop(1, 'rgba(140,230,255,0)'); g.fillStyle = m; g.fillRect(x - 12, y - 12, 24, 24); }
    g.globalCompositeOperation = 'source-over';
  }
  function plumes(n) { // engine exhaust, always on
    const fl = calm ? 0.9 : 0.82 + 0.18 * Math.sin(t * 31) * Math.sin(t * 17);
    g.globalCompositeOperation = 'lighter';
    for (const y of [136, 152, 168]) {
      const len = 78 * fl, gr = g.createLinearGradient(20, 0, 20 - len, 0); gr.addColorStop(0, 'rgba(255,246,220,.95)'); gr.addColorStop(0.2, 'rgba(255,176,90,.6)'); gr.addColorStop(1, 'rgba(255,110,40,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(20, y - 7); g.quadraticCurveTo(20 - len * 0.4, y - 8, 20 - len, y); g.quadraticCurveTo(20 - len * 0.4, y + 8, 20, y + 7); g.closePath(); g.fill();
    }
    const h = g.createRadialGradient(22, 152, 0, 22, 152, 60); h.addColorStop(0, 'rgba(255,170,90,.35)'); h.addColorStop(1, 'rgba(255,120,50,0)'); g.fillStyle = h; g.fillRect(-40, 92, 120, 120);
    g.globalCompositeOperation = 'source-over';
  }
  function ruler(n, sel, a) { // frame ruler above the ship, when there is room
    const k = n.k, y = n.Y(18) - 18 * k; if (y < 40 * k) return;
    g.strokeStyle = 'rgba(' + CY + ',.28)'; g.lineWidth = k; g.beginPath(); g.moveTo(n.X(0), y); g.lineTo(n.X(1000), y);
    for (let x = 0; x <= 1000; x += 50) { const tl = x % 250 ? 3 : 6; g.moveTo(n.X(x), y); g.lineTo(n.X(x), y + tl * k); } g.stroke();
    g.font = '500 ' + 11 * k + 'px ' + MONO; g.fillStyle = 'rgba(' + CY + ',.62)'; g.textAlign = 'center'; g.textBaseline = 'bottom';
    for (let x = 0; x <= 1000; x += 250) { g.textAlign = x ? x < 1000 ? 'center' : 'right' : 'left'; g.fillText('FR ' + String(x).padStart(4, '0'), n.X(x), y - 3 * k); }
    const [x0, x1] = ZONE(sel); g.strokeStyle = 'rgba(' + AMB + ',' + a + ')'; g.lineWidth = 2 * k; g.beginPath(); g.moveTo(n.X(x0), y); g.lineTo(n.X(x1), y); g.moveTo(n.X(x0), y - 4 * k); g.lineTo(n.X(x0), y + 6 * k); g.moveTo(n.X(x1), y - 4 * k); g.lineTo(n.X(x1), y + 6 * k); g.stroke();
  }
  function markers(n, sel) {
    const k = n.k, r = (n.compact ? 7 : 8) * k;
    g.font = '700 ' + (n.compact ? 9.5 : 11) * k + 'px ' + MONO; g.textAlign = 'center'; g.textBaseline = 'middle';
    SM_DEPTS.forEach((d, i) => {
      const [wx, wy] = SM_SHIP.at[d.id] || [500, 150], x = n.X(wx), y = n.Y(wy), on = d.id === sel, a = glow[d.id] || 0;
      if (a > 0.05) { const p = calm ? 0.4 : (t * 0.9) % 1; g.strokeStyle = 'rgba(' + AMB + ',' + (1 - p) * a + ')'; g.lineWidth = 1.4 * k; g.beginPath(); g.arc(x, y, r + 2 * k + p * 14 * k, 0, TAU); g.stroke(); }
      g.fillStyle = on ? '#f5b82e' : 'rgba(8,14,22,.92)'; g.strokeStyle = on ? '#ffe3a1' : 'rgba(' + CY + ',.85)'; g.lineWidth = 1.4 * k;
      g.beginPath(); g.arc(x, y, on ? r + k : r, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = on ? '#0b0e12' : 'rgba(205,235,255,.95)'; g.fillText(String(i + 1), x, y + 0.5 * k);
    });
  }
  function callout(n, sel, a) {
    const d = SM_DEPTS.find(x => x.id === sel); if (!d || !info) return;
    const k = n.k, cp = n.compact, idx = SM_DEPTS.indexOf(d) + 1, st = info.st, [wx, wy] = SM_SHIP.at[sel] || [500, 150], mx = n.X(wx), my = n.Y(wy);
    const fT = '700 ' + (cp ? 13 : 16) * k + 'px ' + HEAD, fS = '500 ' + (cp ? 10 : 11.5) * k + 'px ' + MONO, name = d.name.toUpperCase();
    const sub = 'PERMITS ' + st.own + '/' + st.all + '  ·  TIERS ' + st.tiers + '/' + st.max;
    g.font = fT; if ('letterSpacing' in g) g.letterSpacing = k + 'px'; const tw = g.measureText(name).width; if ('letterSpacing' in g) g.letterSpacing = '0px';
    g.font = fS; const sw = g.measureText(sub).width;
    const chip = (cp ? 18 : 22) * k, pad = 10 * k, bw = Math.max(tw + chip + pad * 2 + 8 * k, sw + pad * 2 + 4 * k + (st.buy ? 14 * k : 0)), bh = (cp ? 38 : 46) * k;
    let [band, side, ax] = CALL[sel] || ['b', 'c'], ay = my, bx, by;
    if (band === 's' && n.Y(92) - bh < 10 * k) { band = 'b'; side = 'c'; ay = n.Y(edge(BOTE, wx)) - 6 * k; } // no room beside the tower on a short stage: go below, leader from the keel
    if (band === 's') { bx = n.X(ax); by = n.Y(92) - bh; } else { by = Math.max(n.Y(206) + 14 * k, ay + 20 * k); bx = side === 'c' ? mx - bw * 0.42 : side === 'r' ? Math.max(n.X(ax), mx - 16 * k) : Math.min(n.X(ax), mx + 16 * k) - bw; }
    bx = clamp(bx, 8 * k, n.W - bw - 8 * k); by = clamp(by, 6 * k, n.H - bh - 8 * k);
    const e = 1 - Math.pow(1 - a, 3), dy = (1 - e) * 6 * k; by += dy;
    // leader: down (or across) from the marker, with an elbow to the box edge
    g.strokeStyle = 'rgba(' + AMB + ',' + 0.9 * e + ')'; g.lineWidth = 1.2 * k; g.beginPath();
    let ex, ey;
    if (band === 's') { ey = clamp(my, by + 10 * k, by + bh - 10 * k); g.moveTo(mx + 10 * k, my); g.lineTo(mx + 18 * k, my); g.lineTo(mx + 18 * k, ey); ex = bx; g.lineTo(ex, ey); }
    else if (mx >= bx + 12 * k && mx <= bx + bw - 12 * k) { g.moveTo(mx, ay + 10 * k); g.lineTo(mx, by); ex = mx; ey = by; }
    else { ey = by + bh / 2; ex = mx < bx ? bx : bx + bw; g.moveTo(mx, ay + 10 * k); g.lineTo(mx, ey); g.lineTo(ex, ey); }
    g.stroke(); g.fillStyle = 'rgba(' + AMB + ',' + e + ')'; g.fillRect(ex - 2.5 * k, ey - 2.5 * k, 5 * k, 5 * k);
    // plate: dark glass with a cut corner, amber edge bar and a completion bar
    const cut = 9 * k; g.globalAlpha = e;
    g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + bw - cut, by); g.lineTo(bx + bw, by + cut); g.lineTo(bx + bw, by + bh); g.lineTo(bx, by + bh); g.closePath();
    g.fillStyle = 'rgba(7,10,15,.88)'; g.fill(); g.strokeStyle = 'rgba(' + AMB + ',.75)'; g.lineWidth = k; g.stroke();
    g.fillStyle = '#f5b82e'; g.fillRect(bx, by, 3 * k, bh);
    const done = (st.own + st.tiers) / Math.max(1, st.all + st.max); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(bx + 3 * k, by + bh - 3 * k, bw - 3 * k, 2 * k); g.fillStyle = 'rgba(' + AMB + ',.9)'; g.fillRect(bx + 3 * k, by + bh - 3 * k, (bw - 3 * k) * done, 2 * k);
    const ty = by + (cp ? 14 : 17) * k;
    g.fillStyle = '#f5b82e'; g.fillRect(bx + pad, ty - chip * 0.45, chip, chip * 0.9);
    g.fillStyle = '#0b0e12'; g.font = '700 ' + (cp ? 10 : 12) * k + 'px ' + MONO; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(idx).padStart(2, '0'), bx + pad + chip / 2, ty + 0.5 * k);
    g.textAlign = 'left'; g.fillStyle = '#f4f7fb'; g.font = fT; if ('letterSpacing' in g) g.letterSpacing = k + 'px'; g.fillText(name, bx + pad + chip + 8 * k, ty + k); if ('letterSpacing' in g) g.letterSpacing = '0px';
    g.font = fS; g.fillStyle = '#b4bfd6'; g.fillText(sub, bx + pad, by + bh - (cp ? 11 : 13) * k);
    if (st.buy) { const x = bx + bw - pad - 4 * k, y = by + bh - (cp ? 11 : 13) * k; g.fillStyle = '#4ade80'; g.beginPath(); g.moveTo(x, y - 4 * k); g.lineTo(x + 4 * k, y); g.lineTo(x, y + 4 * k); g.lineTo(x - 4 * k, y); g.closePath(); g.fill(); }
    g.globalAlpha = 1;
    return [bx, by, bw, bh];
  }

  const loop = now => {
    if (run !== SMV.run || !smFit(cv)) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0); last = now; t += dt; smClock((now - SM_T0) / 1000 + 4021);
    smScnReset(g);
    const W = cv.width, H = cv.height;
    if (!L || L.W !== W || L.H !== H || L.cw !== cv.clientWidth) { L = layout(W, H); L.cw = cv.clientWidth; }
    const n = L, sel = SMV.dept;
    for (const d of SM_DEPTS) glow[d.id] = (glow[d.id] || 0) + ((d.id === sel ? 1 : 0) - (glow[d.id] || 0)) * Math.min(1, dt * 7);
    if (sel !== sel0) { sel0 = sel; selT = 0; infoT = 0; } selT += dt;
    if ((infoT -= dt) <= 0) { const d = SM_DEPTS.find(x => x.id === sel); info = d ? { st: smDeptState(d) } : null; infoT = 0.5; } // cheap refresh (purchases repaint without restarting the scene)
    g.drawImage(n.bg, 0, 0);
    if (!calm) for (const [x, y, b, ph] of n.tw) { const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * (1.2 + b * 2) + ph)), r = (1 + b) * n.k; g.fillStyle = 'rgba(220,235,255,' + a + ')'; g.fillRect(x * W, y * H, r, r); }
    g.setTransform(n.s, 0, 0, n.s, n.ox, n.oy);
    plumes(n);
    if (SMV.hit > 0) { SMV.hit = Math.max(0, SMV.hit - dt / 1.6); glow[sel] = 1; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(n.hull, 0, 0); g.setTransform(n.s, 0, 0, n.s, n.ox, n.oy);
    for (const d of SM_DEPTS) zoneGlow(n, d.id, glow[d.id] || 0);
    if (SMV.hit > 0) installed(n, sel, SMV.hit);
    gun(0, 770, 106, -0.06, 96, n); gun(1, 818, 182, 0.1, 102, n);
    if (!calm) { // a slow scan across the hull every 6 s
      const p = (t % 6) / 1.8; if (p < 1) { const x = -60 + p * 1120, sb = g.createLinearGradient(x - 70, 0, x, 0); sb.addColorStop(0, 'rgba(120,210,255,0)'); sb.addColorStop(1, 'rgba(170,230,255,.22)');
        g.save(); g.clip(hullP); g.globalCompositeOperation = 'lighter'; g.fillStyle = sb; g.fillRect(x - 70, 90, 70, 120); g.restore(); } }
    if (Math.sin(t * 3) > 0.6) { g.fillStyle = '#ff4a32'; g.beginPath(); g.arc(972, 148, 3, 0, TAU); g.fill(); }
    if (Math.sin(t * 3 + 2) > 0.6) { g.fillStyle = '#4ade80'; g.beginPath(); g.arc(44, 126, 3, 0, TAU); g.fill(); g.beginPath(); g.arc(645, 22, 2.5, 0, TAU); g.fill(); }
    action(n, calm ? dt * 0.5 : dt);
    g.setTransform(1, 0, 0, 1, 0, 0);
    ruler(n, sel, glow[sel] || 0);
    markers(n, sel);
    const box = callout(n, sel, clamp(selT / 0.25, 0, 1));
    // footer lines, skipped where the callout sits
    const k = n.k, fy = H - 9 * k; g.font = '500 ' + 11 * k + 'px ' + MONO; g.textBaseline = 'alphabetic';
    const clear = (x0, x1) => !box || box[1] + box[3] < fy - 10 * k || x1 < box[0] || x0 > box[0] + box[2];
    g.fillStyle = 'rgba(' + CY + ',.55)'; g.textAlign = 'right'; const ft = shipName + '  ·  HULL 100%' + (n.compact ? '' : '  ·  SIDE ELEVATION'); const fw = g.measureText(ft).width;
    if (clear(W - 12 * k - fw, W - 12 * k)) g.fillText(ft, W - 12 * k, fy);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

/* fallback scene behind the icon hologram (.sm-holo): a projector on a dusk battlefield (stratagems) or in a ship bay (modules),
   tinted by the item's category. The holo's size and place come from its layout box, so the beam meets it at any stage size. */
function smFieldScene(cv) {
  const run = ++SMV.run, g = cv.getContext('2d'), calm = smScnCalm(), R = mulberry32(57);
  const COL = { strike: '240,74,56', defense: '110,224,94', weapon: '79,180,242', pack: '79,180,242', supply: '240,200,74', bonus: '255,154,30', extract: '255,210,60', mod: '56,189,248' };
  const ridges = [0, 1, 2, 3].map(l => Array.from({ length: 34 }, (_, i) => Math.sin(i * (0.55 + l * 0.13) + l * 2.1) * (0.03 + l * 0.01) + Math.sin(i * 1.7 + l) * 0.012 + (R() - 0.5) * 0.03));
  const emb = Array.from({ length: 70 }, () => [R(), R(), R(), R() * TAU]), masts = [[0.12, 1], [0.83, 2], [0.9, 1]];
  let last = 0, t = 0, L = null, holo = null, hb = null, flashT = 1.5, flashes = [];
  const puff = smScnLayer(64, 64); { const c = puff.getContext('2d'), gr = c.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); }
  const smoke = smScnLayer(64, 64); { const c = smoke.getContext('2d'); c.drawImage(puff, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#1c1512'; c.fillRect(0, 0, 64, 64); }

  function bake(W, H, k, bay, rgb) {
    const c = (L && L.bg && L.bg.width === W && L.bg.height === H) ? L.bg : smScnLayer(W, H), x = c.getContext('2d'), hz = H * (bay ? 0.64 : 0.62);
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
    if (!bay) {
      let gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#08080b'); gr.addColorStop(0.3, '#1a1013'); gr.addColorStop(0.52, '#4a2617'); gr.addColorStop(0.615, '#9a5426'); gr.addColorStop(0.625, '#160f0c'); gr.addColorStop(1, '#060505');
      x.fillStyle = gr; x.fillRect(0, 0, W, H);
      gr = x.createRadialGradient(W * 0.74, hz, 0, W * 0.74, hz, W * 0.5); gr.addColorStop(0, 'rgba(255,200,130,.55)'); gr.addColorStop(0.25, 'rgba(255,140,70,.18)'); gr.addColorStop(1, 'rgba(255,120,60,0)'); x.fillStyle = gr; x.fillRect(0, 0, W, H);
      gr = x.createLinearGradient(0, hz - H * 0.3, 0, hz); gr.addColorStop(0, 'rgba(' + rgb + ',0)'); gr.addColorStop(1, 'rgba(' + rgb + ',.12)'); x.fillStyle = gr; x.fillRect(0, hz - H * 0.3, W, H * 0.3); // a hint of the category in the haze
      x.fillStyle = 'rgba(0,0,0,.22)'; for (let i = 0; i < 4; i++) { x.beginPath(); x.ellipse(W * (0.15 + i * 0.26), H * (0.14 + (i % 2) * 0.1), W * 0.22, H * 0.018, -0.03, 0, TAU); x.fill(); } // cloud bands
      const tone = ['#3d2419', '#2a1a14', '#1a110e', '#0d0908'];
      ridges.forEach((r, l) => {
        const base = hz - H * (0.11 - l * 0.035);
        x.fillStyle = tone[l]; x.beginPath(); x.moveTo(0, H);
        r.forEach((v, i) => { const px = i / (r.length - 1) * W, py = base + v * H; if (i) { const qx = (i - 0.5) / (r.length - 1) * W; x.quadraticCurveTo(qx, py, px, py); } else x.lineTo(px, py); });
        x.lineTo(W, H); x.closePath(); x.fill();
        x.strokeStyle = 'rgba(255,170,100,' + (0.16 - l * 0.035) + ')'; x.lineWidth = k; x.beginPath(); r.forEach((v, i) => { const px = i / (r.length - 1) * W, py = base + v * H; i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke();
        if (l === 1) for (const [mx, h] of masts) { const px = mx * W, py = base + r[Math.round(mx * (r.length - 1))] * H; x.fillStyle = tone[1]; x.fillRect(px - k, py - 26 * h * k, 2 * k, 26 * h * k); x.fillRect(px - 5 * k, py - 20 * h * k, 10 * k, 2 * k); }
      });
      gr = x.createLinearGradient(0, hz, 0, H); gr.addColorStop(0, 'rgba(120,60,30,.25)'); gr.addColorStop(0.2, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, hz, W, H - hz);
    } else {
      let gr = x.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#06090d'); gr.addColorStop(0.5, '#101820'); gr.addColorStop(0.64, '#17212c'); gr.addColorStop(0.645, '#0b1016'); gr.addColorStop(1, '#05080b');
      x.fillStyle = gr; x.fillRect(0, 0, W, H);
      x.lineWidth = k; for (let i = 1; i < 10; i++) { const px = i * W / 10; x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(px, 0, 2 * k, hz); x.fillStyle = 'rgba(150,190,230,.06)'; x.fillRect(px + 2 * k, 0, k, hz); }
      x.fillStyle = 'rgba(0,0,0,.3)'; x.fillRect(0, H * 0.26, W, 2 * k); x.fillRect(0, H * 0.47, W, 2 * k);
      x.fillStyle = 'rgba(160,220,255,.22)'; for (let px = 8 * k; px < W; px += 18 * k) if ((px / (18 * k) | 0) % 7) x.fillRect(px, H * 0.16, 9 * k, 3 * k);
      const dl = W * 0.3, dr = W * 0.7, dt = H * 0.1; // the bay door behind the projector
      x.fillStyle = '#0a1016'; x.fillRect(dl, dt, dr - dl, hz - dt); x.strokeStyle = 'rgba(' + rgb + ',.28)'; x.lineWidth = 2 * k; x.strokeRect(dl, dt, dr - dl, hz - dt);
      x.strokeStyle = 'rgba(150,190,230,.08)'; x.lineWidth = k; x.beginPath(); for (let i = 1; i < 6; i++) { x.moveTo(dl, dt + i * (hz - dt) / 6); x.lineTo(dr, dt + i * (hz - dt) / 6); } x.moveTo(W / 2, dt); x.lineTo(W / 2, hz); x.stroke();
      for (const lx of [0.18, 0.5, 0.82]) { gr = x.createLinearGradient(0, 0, 0, hz); gr.addColorStop(0, 'rgba(200,230,255,.16)'); gr.addColorStop(1, 'rgba(200,230,255,0)'); x.fillStyle = gr; x.beginPath(); x.moveTo(W * lx - 14 * k, 0); x.lineTo(W * lx + 14 * k, 0); x.lineTo(W * lx + 70 * k, hz); x.lineTo(W * lx - 70 * k, hz); x.closePath(); x.fill(); x.fillStyle = 'rgba(230,245,255,.8)'; x.fillRect(W * lx - 14 * k, 0, 28 * k, 3 * k); }
      x.save(); x.beginPath(); x.rect(0, hz - 7 * k, W, 7 * k); x.clip(); x.fillStyle = 'rgba(245,184,46,.35)'; x.fillRect(0, hz - 7 * k, W, 7 * k); x.fillStyle = 'rgba(0,0,0,.6)'; for (let px = -20 * k; px < W; px += 16 * k) { x.beginPath(); x.moveTo(px, hz); x.lineTo(px + 8 * k, hz - 7 * k); x.lineTo(px + 16 * k, hz - 7 * k); x.lineTo(px + 8 * k, hz); x.closePath(); x.fill(); } x.restore();
      for (const px of [0, W - 26 * k]) { x.fillStyle = '#080c11'; x.fillRect(px, 0, 26 * k, hz); x.fillStyle = 'rgba(150,190,230,.08)'; x.fillRect(px + (px ? 0 : 24 * k), 0, 2 * k, hz); }
    }
    // floor grid in perspective, in the category colour
    x.strokeStyle = 'rgba(' + rgb + ',' + (bay ? 0.16 : 0.12) + ')'; x.lineWidth = k; x.beginPath();
    for (let i = -14; i <= 14; i++) { x.moveTo(W / 2 + i * W * 0.018, hz + 2 * k); x.lineTo(W / 2 + i * W * 0.13, H); }
    for (let j = 1; j < 9; j++) { const y = hz + Math.pow(j / 9, 2.2) * (H - hz); x.moveTo(0, y); x.lineTo(W, y); } x.stroke();
    const gr2 = x.createLinearGradient(0, hz, 0, hz + (H - hz) * 0.35); gr2.addColorStop(0, bay ? 'rgba(10,16,22,.9)' : 'rgba(20,14,11,.85)'); gr2.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr2; x.fillRect(0, hz, W, (H - hz) * 0.35);
    return { bg: c, W, H, k, bay, rgb, hz, key: W + 'x' + H + (bay ? 'b' : 'f') + rgb };
  }
  function measure(W, H, k) { // the hologram's layout box (untransformed) and its CSS scale
    if (!holo) return null;
    let sc = 1; try { const m = new DOMMatrix(getComputedStyle(holo).transform); sc = Math.hypot(m.a, m.b) || 1; } catch (e) {}
    const w = holo.offsetWidth * sc * k, h = holo.offsetHeight * sc * k, cy = H / 2 - 0.04 * h;
    return { cx: W / 2, top: cy - h / 2, bot: cy + h / 2, w, h, sc };
  }

  const loop = now => {
    if (run !== SMV.run || !smFit(cv)) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0); last = now; t += dt; smClock((now - SM_T0) / 1000 + 4021);
    smScnReset(g);
    const W = cv.width, H = cv.height, k = W / Math.max(1, cv.clientWidth || W);
    const h = cv.parentNode && cv.parentNode.querySelector('.sm-holo');
    const bay = h ? h.classList.contains('sm-bay') : /^module:/.test(SMV.key);
    const cat = bay ? 'mod' : ((h && /\bc-(\w+)/.exec(h.className)) || [])[1] || 'strike', rgb = COL[cat] || COL.strike;
    if (!L || L.key !== W + 'x' + H + (bay ? 'b' : 'f') + rgb) L = bake(W, H, k, bay, rgb);
    if (h !== holo || !hb || hb.W !== W || hb.H !== H) { holo = h; hb = measure(W, H, k); if (hb) { hb.W = W; hb.H = H; } }
    g.drawImage(L.bg, 0, 0);
    g.globalCompositeOperation = 'lighter';
    if (!bay) { // horizon gun flashes and their glow in the haze
      if (!calm && (flashT -= dt) <= 0) { flashT = 1.2 + Math.random() * 3; const side = Math.random() < 0.5 ? 0.06 + Math.random() * 0.28 : 0.66 + Math.random() * 0.3; flashes.push({ x: side * W, t: 0 }); }
      for (let i = flashes.length - 1; i >= 0; i--) { const f = flashes[i]; f.t += dt; if (f.t > 0.6) { flashes.splice(i, 1); continue; } const a = Math.pow(1 - f.t / 0.6, 2), r = 70 * k; g.globalAlpha = a * 0.55; g.drawImage(puff, f.x - r, L.hz - H * 0.09 - r * 0.6, r * 2, r * 1.2); g.globalAlpha = a; g.fillStyle = '#ffe2b0'; g.fillRect(f.x - 1.5 * k, L.hz - H * 0.085, 3 * k, 2 * k); }
      g.globalAlpha = 1;
      for (const [mx, hh] of masts) if (Math.sin(t * 2.4 + mx * 9) > 0.7) { g.fillStyle = 'rgba(255,60,40,.9)'; const base = L.hz - H * 0.075 + ridges[1][Math.round(mx * 33)] * H; g.fillRect(mx * W - 1.5 * k, base - 27 * hh * k, 3 * k, 3 * k); }
    }
    g.globalCompositeOperation = 'source-over';
    if (!bay) for (let i = 0; i < 2; i++) { // slow smoke columns behind the near ridge
      const x0 = W * (i ? 0.2 : 0.86), base = L.hz - H * 0.05;
      for (let j = 0; j < 9; j++) { const p = ((t * 0.05 + j / 9 + i * 0.37) % 1), r = (14 + p * 46) * k; g.globalAlpha = 0.55 * Math.sin(p * Math.PI); g.drawImage(smoke, x0 + p * 40 * k - r, base - p * H * 0.42 - r, r * 2, r * 2); }
      g.globalAlpha = 1;
    }
    // the projector: emitter disc, light pool, beam up to the hologram, turning floor rings, a rising scan line
    if (hb) {
      const c = L.rgb, cx = hb.cx, ey = Math.min(H - 10 * k, hb.bot + 26 * k * hb.sc), rx = Math.max(34 * k, hb.w * 0.42), ry = rx * 0.2;
      const fl = calm ? 0.9 : 0.86 + 0.14 * Math.sin(t * 23) * Math.sin(t * 7.3);
      g.globalCompositeOperation = 'lighter';
      g.save(); g.translate(cx, ey); g.scale(1, 0.24); const pool = g.createRadialGradient(0, 0, 0, 0, 0, rx * 2.4); pool.addColorStop(0, 'rgba(' + c + ',.35)'); pool.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = pool; g.fillRect(-rx * 2.4, -rx * 2.4, rx * 4.8, rx * 4.8); g.restore();
      const top = hb.top + hb.h * 0.15, bw0 = rx * 0.85, bw1 = hb.w * 0.62, beam = g.createLinearGradient(0, ey, 0, top);
      beam.addColorStop(0, 'rgba(' + c + ',' + 0.42 * fl + ')'); beam.addColorStop(0.6, 'rgba(' + c + ',' + 0.12 * fl + ')'); beam.addColorStop(1, 'rgba(' + c + ',0)');
      g.fillStyle = beam; g.beginPath(); g.moveTo(cx - bw0, ey); g.lineTo(cx - bw1, top); g.lineTo(cx + bw1, top); g.lineTo(cx + bw0, ey); g.closePath(); g.fill();
      const core = g.createLinearGradient(0, ey, 0, top); core.addColorStop(0, 'rgba(255,255,255,' + 0.12 * fl + ')'); core.addColorStop(0.5, 'rgba(255,255,255,0)'); g.fillStyle = core; g.fillRect(cx - bw0 * 0.1, top, bw0 * 0.2, ey - top);
      if (!calm) { const p = (t / 2.4) % 1, y = ey - p * (ey - top), w = bw0 + (bw1 - bw0) * p; g.fillStyle = 'rgba(' + c + ',' + 0.55 * (1 - p) + ')'; g.fillRect(cx - w, y, w * 2, 1.5 * k); }
      g.globalCompositeOperation = 'source-over';
      g.lineWidth = 1.2 * k; for (const [m, sp, a] of [[1.6, 1, 0.5], [2.15, -0.6, 0.3]]) { g.strokeStyle = 'rgba(' + c + ',' + a + ')'; g.setLineDash([10 * k, 7 * k]); g.lineDashOffset = calm ? 0 : t * 40 * sp * k; g.beginPath(); g.ellipse(cx, ey, rx * m, ry * m, 0, 0, TAU); g.stroke(); }
      g.setLineDash([]);
      const disc = g.createLinearGradient(0, ey - ry, 0, ey + ry * 1.8); disc.addColorStop(0, '#5a6573'); disc.addColorStop(0.5, '#1c232c'); disc.addColorStop(1, '#0a0d11');
      g.fillStyle = disc; g.beginPath(); g.ellipse(cx, ey + ry * 0.5, rx, ry * 1.3, 0, 0, TAU); g.fill();
      g.fillStyle = '#0b0f14'; g.beginPath(); g.ellipse(cx, ey, rx * 0.86, ry * 0.86, 0, 0, TAU); g.fill();
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(' + c + ',' + 0.85 * fl + ')'; g.lineWidth = 2 * k; g.beginPath(); g.ellipse(cx, ey, rx * 0.72, ry * 0.72, 0, 0, TAU); g.stroke();
      g.fillStyle = 'rgba(' + c + ',.5)'; g.beginPath(); g.ellipse(cx, ey, rx * 0.4, ry * 0.4, 0, 0, TAU); g.fill();
    }
    // embers (field) or dust in the bay light
    g.globalCompositeOperation = 'lighter';
    for (const [ex, ey0, s, ph] of emb) {
      const sp = bay ? 0.012 + s * 0.012 : 0.03 + s * 0.05, y = ((ey0 - (calm ? 0 : t) * sp) % 1 + 1) % 1, x = ex * W + Math.sin(t * (bay ? 0.4 : 1) + ph) * W * 0.012;
      const a = (bay ? 0.12 + s * 0.25 : 0.25 + s * 0.55) * Math.sin(y * Math.PI), r = (bay ? 1 + s * 1.2 : 1.4 + s * 2) * k;
      g.fillStyle = bay ? 'rgba(190,225,255,' + a + ')' : 'rgba(255,' + (120 + s * 90 | 0) + ',40,' + a + ')'; g.fillRect(x, y * H, r, r);
    }
    g.globalCompositeOperation = 'source-over';
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
