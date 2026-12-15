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
  { id: 'orb', name: 'Orbital Cannons', mods: ['cannons', 'targeting'], strat: ['precision', 'barrage', 'laser', 'lance', 'creep'],
    line: 'The destroyer\'s main guns and the targeting suite that walks their shells onto your beacon.' },
  { id: 'hgr', name: 'Hangar', mods: ['hangar'], strat: ['strafe', 'cluster', 'napalm', 'heavy'],
    line: 'Falcon-1 jets fly fast runs across your throw, then return to rearm.' },
  { id: 'rob', name: 'Robotics Workshop', mods: ['robotics'], strat: ['sentry', 'mortar', 'rsentry', 'stormrod', 'mines', 'dog', 'walker', 'rover'],
    line: 'Sentries, mines, the guard drone and the machines you can climb into.' },
  { id: 'pod', name: 'Hellpod Bay', mods: ['hellpod'], strat: ['shield', 'hmgnest', 'atnest', 'barrier'],
    line: 'Drop tubes that put fortifications on the ground, and put you back in the fight.' },
  { id: 'log', name: 'Logistics Deck', mods: ['logistics', 'medical'], strat: ['resupply', 'jump', 'supplypack', 'shieldpack', 'pavise'],
    line: 'Ammunition, medicine and backpacks for long fights far from the pad.' },
  { id: 'brg', name: 'Command Bridge', mods: ['bridge', 'scramblers'], strat: ['gas', 'stun', 'veil', 'flare'],
    line: 'Fleet command: reinforcements, signal warfare and battlefield support from orbit.' },
];
const SM_FALLBACK = { strike: 'orb', defense: 'rob', weapon: 'eng', pack: 'log', supply: 'log' };
/* what each module tier does, as numbers (index = tier, 0 = not installed). Mirrors the hooks in 04-entities, 05-callins, 06-mission and 12-balance. */
const SM_MODFX = {
  cannons: [['Stratagem cooldowns', ['—', '−10%', '−18%', '−25%']]],
  targeting: [['Strike area', ['—', '+10%', '+20%', '+30%']], ['Strike damage', ['—', '—', '—', '+25%']]],
  hangar: [['Jet strike uses', ['—', '+1', '+2', '+2']], ['Jet rearm time', ['—', '—', '—', '−30%']]],
  armory: [['Grenades carried', ['—', '+1', '+2', '+2']], ['Stims carried', ['—', '+1', '+2', '+2']], ['Grenade blast', ['—', '—', '—', '+30%']]],
  engineering: [['Support magazines', ['—', '+1', '+1', '+1']], ['Backpack charges', ['—', '—', '+1', '+1']], ['Support reload', ['—', '—', '—', '−25%']]],
  robotics: [['Sentry and dome time', ['—', '+50%', '+50%', '+50%']], ['Mines per field', ['14', '20', '20', '20']], ['Sentry ammo', ['—', '—', '+50%', '+95%']], ['Sentry fire rate', ['—', '—', '—', '+30%']]],
  hellpod: [['Pod call-in time', ['—', '−40%', '−40%', '−40%']], ['Drop crush radius', ['—', '—', '+54%', '+54%']], ['Reinforce drop', ['4 SEC', '4 SEC', '4 SEC', '2 SEC']]],
  medical: [['Stims refill stamina', ['NO', 'YES', 'YES', 'YES']], ['Field regen', ['—', '—', '2 HP/S', '2 HP/S']], ['Stims carried', ['—', '—', '—', '+1']]],
  logistics: [['Resupply cooldown', ['—', '−25%', '−25%', '−25%']], ['Resupply heals', ['NO', 'NO', 'YES', 'YES']], ['Supply caches', ['×1', '×1', '×1', '×2']]],
  scramblers: [['Time to spot you', ['—', '+25%', '+25%', '+25%']], ['Enemy sight', ['—', '—', '−15%', '−15%']], ['Gunfire noise', ['—', '—', '—', '−30%']]],
  bridge: [['Reinforce timer', ['150 SEC', '120 SEC', '90 SEC', '60 SEC']]],
};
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
  strafe: ['Explosive'], precision: ['Explosive'], cluster: ['Explosive', 'Wide area'], napalm: ['Incendiary'], heavy: ['Explosive'],
  barrage: ['Explosive', 'Wide area'], laser: ['Tracks targets'], gas: ['Toxic', 'Slows enemies'], stun: ['Stuns enemies'], lance: ['Seeks heavies'],
  creep: ['Explosive', 'Walking fire'], veil: ['Blocks sight'], sentry: ['Automated'], mortar: ['Automated', 'Explosive'], rsentry: ['Automated', 'Explosive'],
  stormrod: ['Automated', 'Arc'], mines: ['Bug-triggered'], shield: ['Barrier', 'Heals'], hmgnest: ['Mounted gun'], atnest: ['Mounted gun'],
  barrier: ['Blocks fire'], dog: ['Automated'], walker: ['Vehicle'], rover: ['Vehicle'], flare: ['Illumination'], resupply: ['Ammo and stims'],
  jump: ['Mobility'], supplypack: ['Ammo and stims'], shieldpack: ['Shield'], pavise: ['Frontal shield'], flame: ['Incendiary'], arc: ['Chains'],
  rail: ['Pierces'], gl: ['Explosive'], rocket: ['Explosive'], acannon: ['Explosive'], kestrel: ['Lock-on'], beam: ['Heat'], ccannon: ['Charge'], tube: ['Single shot'],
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
/* the rows of a tab: { key, icon, name, state: own | part | lock, cost, can, … } */
function smRows(tab) {
  const d = smDept();
  if (tab === 'destroyer') return SM_DEPTS.map(x => {
    const s = smDeptState(x);
    return { key: x.id, icon: smModIcon(x.mods[0]), name: x.name, sub: 'PERMITS ' + s.own + '/' + s.all + ' · TIERS ' + s.tiers + '/' + s.max, state: s.done ? 'own' : 'part', buy: s.buy, dept: x };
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
  if (c.cat === 'defense') return TURRET_DEF[c.pod] || c.pod === 'stormrod' ? 'Sentry' : c.kind === 'pod' ? 'Emplacement' : 'Defensive';
  if (c.cat === 'weapon') return c.pod === 'walker' || c.pod === 'rover' ? 'Vehicle' : 'Support weapon';
  return c.cat === 'pack' ? 'Backpack' : 'Supply';
}
function smTraits(c) {
  const t = [smFamily(c)];
  if (c.kind === 'pod') t.push('Hellpod');
  const w = WEAPONS[c.pod];
  if (w && c.cat === 'weapon') t.push(w.pen == null ? 'Ignores armour' : w.impact || w.pen >= 4 ? 'Anti-tank' : PEN_NAME[w.pen] + ' armour penetrating');
  if (c.falcon) t.push('Rearms after ' + c.falcon + ' uses');
  if (c.uses) t.push(c.uses + ' per mission');
  for (const x of SM_TRAIT_X[c.id] || []) if (t.length < 5 && !t.includes(x)) t.push(x);
  if (/keep clear|follow too close|zaps you/i.test(c.desc) && t.length < 6) t.push('Danger close');
  return t;
}
/* cooldowns as the briefing would run them: the difficulty slider and modifiers can change without a new mission (briefCdMul in 10-hud) */
const smCdMul = () => (typeof briefCdMul === 'function' ? briefCdMul() : 1);
/* [label, base (no ship modules or perks), yours, yours is better] */
function smStratStats(c) {
  const pod = c.kind === 'pod', dl = c.delay * (pod && hasModule('hellpod') ? 0.6 : 1), cdm = smCdMul(), dcd = (G.diff ? G.diff.cd : 1) * cdm;
  const cd = c.falcon ? falconRearm() * cdm : callinCd(c) * cdm, cd0 = (c.falcon ? FALCON_REARM : c.cd) * dcd;
  const uses = c.uses ? c.uses + ' per mission' : c.falcon ? falconMax(c) + ' per rearm' : 'Unlimited';
  return [
    ['Call-in time', smSec(c.delay), smSec(dl), dl < c.delay],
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
  if (tab === 'destroyer') { sub = '<small class="dim">' + r.sub + '</small>'; right = r.state === 'own' ? TERM.ribbon(false) : r.buy ? '<i class="sm-up" title="Something here is affordable"></i>' : ''; }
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
    rows.map((r, i) => (tab === 'module' && r.t === 1 ? smGroupHtml(r) : '') + smRowHtml(tab, r, i, i === at)).join('') + '</div>';
}
const smPanel = (title, body, right) => '<section class="t-panel sm-panel">' + TERM.div(title, right) + body + '</section>';
/* STATS rows: with compare on (Tab) the base value is struck through before yours */
function smKvs(stats) {
  const cmp = TERM.compare;
  return '<div class="sm-kvs">' + stats.map(([k, base, now, better]) => TERM.kv(k, (cmp && base !== now ? '<em class="was">' + base + '</em><i>→</i>' : '') + now, better ? 'up' : '')).join('') + '</div>';
}
/* cost line and purchase button, or the green OWNED box */
function smBuyHtml(cost, label, can, after) {
  const have = smHave(), short = [cost.c > have.c ? (cost.c - have.c) + ' common' : '', cost.r > have.r ? (cost.r - have.r) + ' rare' : ''].filter(Boolean).join(' and ');
  const note = after ? 'INSTALL ' + after.toUpperCase() + ' FIRST' : can ? 'SAMPLES READY' : 'NEED ' + short.toUpperCase();
  return '<div class="sm-costline"><span class="sm-ck">COST</span>' + TERM.cost(cost, { need: true }) + '<em class="' + (can ? 'ok' : after ? 'wait' : 'no') + '">' + note + '</em></div>' +
    TERM.btn(label, { kind: can ? 'amber' : 'slate', wide: true, key: 'Enter', id: 'smBuy' });
}
const smOwned = note => TERM.owned('OWNED') + (note ? '<small class="sm-note">' + note + '</small>' : '');
/* the right column for the picked row: { tb, grid, cta, view, code, tag } */
function smDetail(tab) {
  const rows = smRows(tab), r = rows[smPickIdx(tab, rows)];
  if (!r) return { tb: '', grid: '', cta: '', view: null, tag: '' };
  if (tab === 'destroyer') {
    const d = r.dept, s = smDeptState(d), mods = smMods(d), cmp = TERM.compare;
    const fx = mods.flatMap(m => { const L = moduleLvl(m.id); return cmp ? (L < 3 ? [[m.name + ' T' + (L + 1) + ': ' + m.tiers[L], 'nx']] : []) : L ? [[m.tiers[L - 1], 'got']] : []; });
    const cheapest = smStrats(d).filter(c => !isUnlocked(c.id)).map(c => UNLOCK_COST[c.id]).concat(mods.map(smNextCost)).filter(Boolean).sort((a, b) => a.c + a.r * 4 - b.c - b.r * 4)[0];
    return {
      tb: TERM.titleBlock('Department ' + (SM.dept + 1) + ' of ' + SM_DEPTS.length + ' · ' + SHIP_NAME, d.name, d.line),
      grid: smPanel('Stats', '<div class="sm-kvs">' + TERM.kv('Stratagem permits', s.own + ' / ' + s.all, s.own === s.all ? 'up' : '') + TERM.kv('Module tiers', s.tiers + ' / ' + s.max, s.tiers === s.max ? 'up' : '') +
          TERM.kv('Cheapest purchase', cheapest ? TERM.cost(cheapest, { sm: true }) : 'NONE LEFT') + '</div>') +
        smPanel(cmp ? 'Next tiers' : 'Active effects', fx.length ? TERM.traits(fx) : '<p class="sm-none">' + (cmp ? 'Every module here is at its top tier.' : 'No modules installed here yet.') + '</p>'),
      cta: '<div class="t-cta">' + TERM.btn('Stratagems <small>' + s.own + '/' + s.all + '</small>', { kind: 'slate', key: '2', attrs: ' data-go="stratagems"' }) + TERM.btn('Ship modules <small>' + s.tiers + '/' + s.max + '</small>', { kind: 'slate', key: '3', attrs: ' data-go="module"' }) + '</div>',
      view: { kind: 'dest', id: d.id }, tag: 'Ship schematic',
    };
  }
  if (tab === 'stratagems') {
    const c = r.c, inLo = (SAVE.loadout || []).indexOf(c.id);
    return {
      tb: TERM.titleBlock(smFamily(c) + ' permit', c.name, typeof promptText === 'function' ? promptText(c.desc) : c.desc),
      grid: smPanel('Stats', smKvs(smStratStats(c)), TERM.compare ? 'BASE → YOURS' : '') + smPanel('Stratagem traits', TERM.traits(smTraits(c))),
      cta: r.state === 'own' ? smOwned(inLo >= 0 ? 'In your loadout · slot ' + (inLo + 1) : 'Pick it on the Stratagem Loadout terminal') : smBuyHtml(r.cost, 'Unlock stratagem', r.can),
      view: { kind: 'stratagem', id: c.id }, code: c.code, tag: 'Field record',
    };
  }
  const m = r.m, L = r.L, T = r.t, fx = SM_MODFX[m.id] || [];
  /* STATS: what this tier changes (the tier before → this tier); compare (Tab) shows every tier of the module side by side */
  const stats = TERM.compare
    ? '<div class="sm-tiers"><div class="hd"><span></span>' + [0, 1, 2, 3].map(t => '<b class="' + (t === L ? 'cur' : t === T ? 'nx' : '') + '">' + (t ? 'T' + SM_ROMAN[t] : 'BASE') + '</b>').join('') + '</div>' +
      fx.map(([k, v]) => '<div><span>' + k + '</span>' + v.map((x, t) => '<b class="' + (t === L ? 'cur' : t === T ? 'nx' : t < L ? 'got' : '') + '">' + x + '</b>').join('') + '</div>').join('') + '</div>'
    : '<div class="sm-kvs">' + fx.map(([k, v]) => { const a = v[T - 1], b = v[T]; return TERM.kv(k, a !== b ? '<em class="now">' + a + '</em><i>→</i>' + b : b, a !== b ? 'up' : ''); }).join('') + '</div>';
  const need = r.state !== 'own' && !r.next ? smTierName(m, L + 1) : '';
  return {
    tb: TERM.titleBlock(m.name + ' · tier ' + SM_ROMAN[T] + ' upgrade', r.name, m.tiers[T - 1]),
    grid: TERM.compare ? '<section class="t-panel sm-panel wide">' + TERM.div('Tier comparison · ' + m.name, 'NOW · THIS TIER') + stats + '</section>'
      : smPanel('Stats', stats, 'TIER ' + (SM_ROMAN[T - 1] || 'BASE') + ' → ' + SM_ROMAN[T]) +
        smPanel('Module tiers', TERM.traits(m.tiers.map((x, i) => [SM_ROMAN[i + 1] + ' · ' + smTierName(m, i + 1), (i < L ? 'got' : i === L ? 'nx' : 'dim') + (i + 1 === T ? ' sel' : '')])), L >= 3 ? 'MAXED' : 'TIER ' + L + '/3'),
    cta: r.state === 'own' ? smOwned(L >= 3 ? 'All three tiers of ' + m.name + ' are installed' : 'Installed · next: ' + smTierName(m, L + 1))
      : smBuyHtml(r.cost, need ? 'Requires ' + need : L ? 'Purchase upgrade' : 'Install module', r.can, need),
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
    const sc = l.querySelector('.sm-list'), sy = sc ? sc.scrollTop : 0, hadFocus = !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('.sm-l'));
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
  MTIP.prepare();
}
function smSelect(i, focus) {
  const tab = smTab(), rows = smRows(tab); if (!rows.length) return;
  i = clamp(i, 0, rows.length - 1);
  if (tab === 'destroyer') { if (i === SM.dept) return; smSetDept(i); smPaint(); }
  else { if (i === smPickIdx(tab, rows)) { if (focus) smFocusRow(i); return; } SM.pick[smPickKey(tab)] = rows[i].key; smPaint(); }
  if (focus) smFocusRow(i);
  AU.init(); AU.play('beep', 0);
}
function smFocusRow(i) { const b = document.querySelectorAll('#tBody .sm-row')[i]; if (b) TERM.focusItem(b); }
/* Enter / the purchase button: unlock the picked stratagem or install the module's next tier. Samples are spent and saved at once. */
function smBuy() {
  const tab = smTab(), rows = smRows(tab), r = rows[smPickIdx(tab, rows)]; if (!r) return false;
  if (tab === 'destroyer') { TERM.go('ship', 'stratagems'); return true; }
  if (r.state === 'own' || !r.cost) return false;
  const btn = $('smBuy');
  if (tab === 'module' && !r.next) { // tiers go in order: refuse, then walk the selection to the tier that comes first
    AU.init(); AU.play('err'); TERM.shake(btn); TERM.toast('Install ' + smTierName(r.m, r.L + 1) + ' first', true);
    smSelect(rows.findIndex(x => x.m === r.m && x.next), true); return false;
  }
  if (!TERM.spend(r.cost, btn)) return false; // refused: sound, shake and toast come from the frame
  if (tab === 'stratagems') { isUnlocked(r.key); if (!SAVE.unlocked.includes(r.key)) SAVE.unlocked.push(r.key); AU.play('pickup'); TERM.toast(r.name + ' unlocked'); }
  else { SAVE.ship = SAVE.ship || {}; SAVE.ship[r.m.id] = Math.min(3, r.t); AU.play('done'); TERM.toast(r.name + ' installed' + (r.t >= 3 ? ' · ' + r.m.name + ' maxed' : '')); }
  saveGame(); TERM.chrome(true);
  smPaint(true);
  const row = document.querySelector('#tBody .sm-row.on'); TERM.flash(row, true); TERM.flash(document.querySelector('#tBody .sm-cta > :first-child'), true);
  return true;
}

/* ---------- registration ---------- */
TERM.add('ship', {
  title: 'SHIP MANAGEMENT', short: 'SHIP', order: 30,
  glyph: '<path d="M1 14.5l4.2-3.6h5.4l2.3-3.4h4.4l1.2 3.4H23l-2.6 5.6H3.2z"/><path d="M6 18.8h13v1.7H6z"/>',
  tabs: SM_TABS,
  alias: { ship: null },
  sub: () => SHIP_NAME,
  cats: () => SM_DEPTS.map(d => [d.id, d.name]),
  render: smRender,
  bind(body) {
    body.querySelector('.t-view.sm').addEventListener('click', e => {
      const row = e.target.closest('.sm-row'), go = e.target.closest('[data-go]');
      if (row) smSelect(+row.dataset.i);
      else if (go) TERM.go('ship', go.dataset.go);
      else if (e.target.closest('#smBuy')) smBuy();
    });
    SMV.key = '';
    smView(smDetail(smTab()).view);
  },
  leave() { SMV.run++; SMV.mine = ''; SMV.key = ''; SMV.cv = null; smStopArt(); },
  onCat(cat) { const i = SM_DEPTS.findIndex(d => d.id === cat); smSetDept(i < 0 ? 0 : i); smPaint(true); },
  onCompare() { smPaint(); },
  compare: () => true,
  select: tab => tab === 'destroyer' ? 'Open stratagems' : tab === 'stratagems' ? 'Unlock' : 'Purchase',
  onKey(e, tab) {
    const k = e.code, a = document.activeElement, rows = smRows(tab), at = smPickIdx(tab, rows);
    if (k === 'ArrowUp' || k === 'KeyW') { smSelect(at - 1, true); return true; }
    if (k === 'ArrowDown' || k === 'KeyS') { smSelect(at + 1, true); return true; }
    if (k === 'Home' || k === 'End') { smSelect(k === 'Home' ? 0 : rows.length - 1, true); return true; }
    if (k === 'Enter' || k === 'NumpadEnter' || k === 'Space') {
      if (a && a.tagName === 'BUTTON' && a.closest('#tBody') && !a.classList.contains('sm-row')) return false; // the browser presses the focused button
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
const SMV = { run: 0, key: '', cv: null, art: null, mine: '', dept: 'eng' };
/* what runs on the canvas: one of our loops (SMV.mine = 'ship' or 'field'; SMV.run++ stops it) or the art helper's scene (SMV.art) */
function smView(spec) {
  const cv = $('smCv'); if (!cv || !spec) return;
  const key = spec.kind + ':' + spec.id; if (SMV.key === key && SMV.cv === cv) return;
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
  const html = '<div class="sm-holo' + (c ? ' c-' + c.cat : ' mod') + '">' + (c ? iconBox(c.icon, c.cat) : smModIcon(spec.id)) + '</div>';
  if (holo) holo.outerHTML = html; else cv.insertAdjacentHTML('afterend', html);
  if (SMV.mine !== 'field') { SMV.mine = 'field'; smFieldScene(cv); }
}
function smStopArt() { if (SMV.art) { try { SMV.art.stop(); } catch (e) { console.error(e); } SMV.art = null; } }
/* keeps a canvas at its laid-out size × device pixels; returns false once it has left the page */
function smFit(cv) {
  if (!cv.isConnected) return false;
  const dpr = Math.min(2, devicePixelRatio || 1), w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr));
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
function smShipScene(cv) {
  const run = ++SMV.run, g = cv.getContext('2d');
  const R = mulberry32(911), stars = Array.from({ length: 150 }, () => [R() * 1100, R() * 300, R() * 1.3 + 0.2, R()]);
  const pods = [], jets = []; let last = 0, t = 0, glow = {}, podT = 0, jetT = 0, shotT = 0, shot = 0;
  const path = (pts, close) => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); if (close !== false) g.closePath(); };
  const planet = (G.world && G.world.pal && G.world.pal.ground) || '#342e2b';
  const loop = now => {
    if (run !== SMV.run || !smFit(cv)) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0); last = now; t += dt; smClock((now - SM_T0) / 1000 + 4021);
    const W = cv.width, H = cv.height, s = Math.min(W / 1040, H / 290), ox = (W - 1000 * s) / 2, oy = (H - 300 * s) / 2 - H * 0.02;
    const sel = SMV.dept;
    for (const d of SM_DEPTS) glow[d.id] = (glow[d.id] || 0) + ((d.id === sel ? 1 : 0) - (glow[d.id] || 0)) * Math.min(1, dt * 7);
    g.setTransform(1, 0, 0, 1, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#04070c'); bg.addColorStop(1, '#0a121c'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
    // stars drift slowly astern
    for (const [x, y, r, k] of stars) { const sx = ((x - t * 6 * (0.4 + k)) % 1100 + 1100) % 1100 / 1100 * W, sy = y / 300 * H; g.fillStyle = 'rgba(200,220,255,' + (0.25 + 0.5 * k * (0.7 + 0.3 * Math.sin(t * 2 + x))) + ')'; g.fillRect(sx, sy, r * s * 1.4, r * s * 1.4); }
    g.setTransform(s, 0, 0, s, ox, oy);
    // the planet below, lit limb
    g.save(); g.beginPath(); g.arc(560, 1290, 1060, 0, TAU); g.fillStyle = planet; g.globalAlpha = 0.55; g.fill(); g.globalAlpha = 1;
    const lim = g.createRadialGradient(560, 1290, 1040, 560, 1290, 1100); lim.addColorStop(0, 'rgba(90,170,255,0)'); lim.addColorStop(0.35, 'rgba(110,190,255,.35)'); lim.addColorStop(1, 'rgba(110,190,255,0)');
    g.fillStyle = lim; g.beginPath(); g.arc(560, 1290, 1100, 0, TAU); g.fill(); g.restore();
    // blueprint grid
    g.strokeStyle = 'rgba(56,189,248,.06)'; g.lineWidth = 1 / s * 1.2; g.beginPath(); for (let x = 0; x <= 1000; x += 50) { g.moveTo(x, 0); g.lineTo(x, 300); } for (let y = 0; y <= 300; y += 50) { g.moveTo(0, y); g.lineTo(1000, y); } g.stroke();
    // engines
    const fl = 0.75 + 0.25 * Math.sin(t * 31) * Math.sin(t * 17);
    for (const y of [136, 152, 168]) { const e = g.createRadialGradient(30, y, 0, 30, y, 70 * fl); e.addColorStop(0, 'rgba(255,240,200,.9)'); e.addColorStop(0.25, 'rgba(255,160,70,.45)'); e.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = e; g.fillRect(-50, y - 70, 120, 140); }
    // hull body
    path(SM_SHIP.hull); const hb = g.createLinearGradient(0, 100, 0, 200); hb.addColorStop(0, 'rgba(70,110,150,.30)'); hb.addColorStop(1, 'rgba(20,40,60,.55)'); g.fillStyle = hb; g.fill();
    path(SM_SHIP.tower); g.fill(); path(SM_SHIP.top); g.fill();
    // department glow, clipped to the hull (the bridge is its tower)
    g.save(); path(SM_SHIP.hull); g.clip();
    for (const [id, [x0, x1]] of Object.entries(SM_SHIP.zone)) { const k = glow[id]; if (k < 0.01) continue; const zg = g.createLinearGradient(0, 100, 0, 200); zg.addColorStop(0, 'rgba(245,184,46,' + 0.32 * k + ')'); zg.addColorStop(1, 'rgba(245,184,46,' + 0.1 * k + ')'); g.fillStyle = zg; g.fillRect(x0, 90, x1 - x0, 120); }
    // the scan band sweeping bow-ward
    const sx = (t * 260) % 1400 - 200, sb = g.createLinearGradient(sx - 60, 0, sx + 10, 0); sb.addColorStop(0, 'rgba(120,210,255,0)'); sb.addColorStop(0.85, 'rgba(120,210,255,.22)'); sb.addColorStop(1, 'rgba(200,240,255,.5)');
    g.fillStyle = sb; g.fillRect(sx - 60, 90, 70, 120); g.restore();
    if (glow.brg > 0.01) { g.fillStyle = 'rgba(245,184,46,' + 0.3 * glow.brg + ')'; path(SM_SHIP.tower); g.fill(); path(SM_SHIP.top); g.fill(); }
    // outlines, panel lines, windows
    g.lineJoin = 'round'; g.strokeStyle = 'rgba(140,210,255,.75)'; g.lineWidth = 1.6; path(SM_SHIP.hull); g.stroke(); path(SM_SHIP.tower); g.stroke(); path(SM_SHIP.top); g.stroke();
    g.strokeStyle = 'rgba(140,210,255,.28)'; g.lineWidth = 1; g.beginPath();
    g.moveTo(60, 150); g.lineTo(930, 150); for (const x of [150, 190, 330, 440, 560, 700, 860]) { g.moveTo(x, 106); g.lineTo(x, 196); }
    g.moveTo(600, 80); g.lineTo(690, 78); g.moveTo(645, 48); g.lineTo(645, 24); g.moveTo(656, 48); g.lineTo(662, 30); g.stroke();
    g.fillStyle = 'rgba(190,230,255,.55)'; for (let x = 200; x < 560; x += 14) g.fillRect(x, 117, 4, 2.2); for (let x = 612; x < 690; x += 9) g.fillRect(x, 72, 4, 2);
    // engines (nozzles), guns, hangar doors, pod tubes
    g.strokeStyle = 'rgba(140,210,255,.7)'; g.lineWidth = 1.4;
    for (const y of [136, 152, 168]) { path([[40, y - 6], [22, y - 8], [22, y + 8], [40, y + 6]]); g.stroke(); }
    const gun = (x, y, a, L, k) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = 'rgba(30,50,70,.9)'; g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill(); g.stroke(); g.fillRect(4, -5, L, 3); g.strokeRect(4, -5, L, 3); g.fillRect(4, 2, L, 3); g.strokeRect(4, 2, L, 3); g.restore(); };
    gun(770, 106, -0.06, 96); gun(818, 182, 0.1, 102);
    g.beginPath(); g.moveTo(452, 200); g.lineTo(440, 218); g.moveTo(538, 199); g.lineTo(550, 217); g.stroke(); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(452, 198, 86, 5);
    for (let k = 0; k < 4; k++) { g.fillStyle = 'rgba(30,50,70,.9)'; g.fillRect(598 + k * 22, 192, 12, 9); g.strokeRect(598 + k * 22, 192, 12, 9); }
    // running lights
    if (Math.sin(t * 3) > 0.6) { g.fillStyle = '#ff4a32'; g.beginPath(); g.arc(970, 148, 3, 0, TAU); g.fill(); }
    if (Math.sin(t * 3 + 2) > 0.6) { g.fillStyle = '#4ade80'; g.beginPath(); g.arc(44, 126, 3, 0, TAU); g.fill(); g.beginPath(); g.arc(645, 24, 2.5, 0, TAU); g.fill(); }
    // department action: guns fire, jets launch, pods drop, the bridge transmits, the bays hum
    g.globalCompositeOperation = 'lighter';
    if (glow.orb > 0.3) { shotT -= dt; if (shotT <= 0) { shotT = 1.1; shot = 0.35; } }
    if (shot > 0) { shot -= dt; const k = shot / 0.35; for (const [x, y, a] of [[870, 100, -0.06], [922, 192, 0.1]]) { const m = g.createRadialGradient(x, y, 0, x, y, 30); m.addColorStop(0, 'rgba(255,240,200,' + k + ')'); m.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = m; g.fillRect(x - 30, y - 30, 60, 60); }
      g.strokeStyle = 'rgba(255,200,120,' + k * 0.8 + ')'; g.lineWidth = 2; g.beginPath(); g.moveTo(922, 192); g.lineTo(980, 300); g.stroke(); }
    if (glow.hgr > 0.3) { jetT -= dt; if (jetT <= 0) { jetT = 1.6; jets.push({ x: 496, y: 206, vx: -40, vy: 30, t: 0 }); } }
    if (glow.pod > 0.3) { podT -= dt; if (podT <= 0) { podT = 0.7; pods.push({ x: 604 + ((Math.random() * 4) | 0) * 22, y: 200, v: 40, t: 0 }); } }
    for (let i = jets.length - 1; i >= 0; i--) { const j = jets[i]; j.t += dt; j.vx -= dt * 260; j.vy += dt * 40; j.x += j.vx * dt; j.y += j.vy * dt; if (j.t > 1.5) { jets.splice(i, 1); continue; }
      const a = 1 - j.t / 1.5; g.save(); g.translate(j.x, j.y); g.rotate(Math.atan2(j.vy, j.vx)); g.fillStyle = 'rgba(160,220,255,' + a + ')'; g.beginPath(); g.moveTo(10, 0); g.lineTo(-8, -7); g.lineTo(-4, 0); g.lineTo(-8, 7); g.closePath(); g.fill();
      const tr = g.createLinearGradient(-4, 0, -40, 0); tr.addColorStop(0, 'rgba(255,190,110,' + a + ')'); tr.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = tr; g.fillRect(-40, -1.5, 36, 3); g.restore(); }
    for (let i = pods.length - 1; i >= 0; i--) { const q = pods[i]; q.t += dt; q.v += dt * 220; q.y += q.v * dt; if (q.y > 330) { pods.splice(i, 1); continue; }
      const tr = g.createLinearGradient(0, q.y - 40, 0, q.y); tr.addColorStop(0, 'rgba(255,120,40,0)'); tr.addColorStop(1, 'rgba(255,200,120,.8)'); g.fillStyle = tr; g.fillRect(q.x + 3, q.y - 40, 6, 40); g.fillStyle = '#ffe6b0'; g.fillRect(q.x + 3, q.y, 6, 8); }
    if (glow.brg > 0.3) for (let k = 0; k < 3; k++) { const p = (t * 0.6 + k / 3) % 1; g.strokeStyle = 'rgba(245,184,46,' + (1 - p) * 0.7 + ')'; g.lineWidth = 1.5; g.beginPath(); g.arc(645, 24, 6 + p * 46, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
    for (const id of ['eng', 'rob', 'log']) { const k = glow[id]; if (k < 0.05) continue; const [x0, x1] = SM_SHIP.zone[id];
      for (let n = 0; n < 6; n++) { const p = (t * 0.35 + n / 6) % 1, x = x0 + 8 + p * (x1 - x0 - 16); g.fillStyle = 'rgba(255,210,120,' + 0.6 * k * Math.sin(p * Math.PI) + ')'; g.fillRect(x, 172, 7, 3); }
      for (let n = 0; n < 4; n++) { const on = Math.sin(t * 4 + n * 1.7 + x0) > 0; g.fillStyle = on ? 'rgba(255,220,140,' + 0.9 * k + ')' : 'rgba(255,220,140,' + 0.15 * k + ')'; g.fillRect(x0 + 14 + n * (x1 - x0 - 28) / 3, 130, 4, 4); } }
    g.globalCompositeOperation = 'source-over';
    // markers: a numbered dot per department, the picked one ringed with a callout
    g.font = '700 12px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    SM_DEPTS.forEach((d, i) => { const [x, y] = SM_SHIP.at[d.id], k = glow[d.id];
      g.fillStyle = k > 0.5 ? '#f5b82e' : 'rgba(12,20,30,.92)'; g.strokeStyle = k > 0.5 ? '#f5b82e' : 'rgba(140,210,255,.8)'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = k > 0.5 ? '#0b0e12' : 'rgba(190,230,255,.95)'; g.fillText(String(i + 1), x, y + 0.5);
      if (k > 0.05) { const p = (t * 0.9) % 1; g.strokeStyle = 'rgba(245,184,46,' + (1 - p) * k + ')'; g.beginPath(); g.arc(x, y, 9 + p * 14, 0, TAU); g.stroke(); } });
    const d = SM_DEPTS.find(x => x.id === sel), [ax, ay] = SM_SHIP.at[sel] || [500, 150], st = smDeptState(d), up = sel === 'brg';
    const lx = clamp(ax - 90, 8, 1000 - 196), ly = up ? 6 : 238, lw = 188, lh = 46;
    g.strokeStyle = 'rgba(245,184,46,.9)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(ax, ay + (up ? -10 : 10)); g.lineTo(ax, up ? ly + lh : ly); g.stroke();
    g.fillStyle = 'rgba(9,11,15,.86)'; g.fillRect(lx, ly, lw, lh); g.strokeRect(lx, ly, lw, lh); g.fillStyle = '#f5b82e'; g.fillRect(lx, ly, 3, lh);
    g.textAlign = 'left'; g.fillStyle = '#f1f5f9'; g.font = '700 17px "Barlow Condensed", sans-serif'; g.fillText(d.name.toUpperCase(), lx + 11, ly + 15);
    g.fillStyle = '#8892b0'; g.font = '600 13px "Barlow Condensed", sans-serif'; g.fillText('PERMITS ' + st.own + '/' + st.all + '   ·   TIERS ' + st.tiers + '/' + st.max, lx + 11, ly + 33);
    g.textAlign = 'right'; g.fillStyle = 'rgba(140,210,255,.75)'; g.font = '600 12px "Barlow Condensed", sans-serif'; g.fillText((SHIP_NAME || '').toUpperCase() + '  ·  HULL 100%', 995, 290);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
/* fallback scene behind the icon hologram: dusk sky, ridges, embers, a floor grid */
function smFieldScene(cv) {
  const run = ++SMV.run, g = cv.getContext('2d'), R = mulberry32(57);
  const ridge = k => Array.from({ length: 24 }, (_, i) => 0.55 - k * 0.12 + Math.sin(i * 0.9 + k * 3) * 0.04 + (R() - 0.5) * 0.06);
  const rid = [ridge(0), ridge(1), ridge(2)], emb = Array.from({ length: 40 }, () => [R(), R(), R()]);
  let last = 0, t = 0;
  const loop = now => {
    if (run !== SMV.run || !smFit(cv)) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0); last = now; t += dt; smClock((now - SM_T0) / 1000 + 4021);
    const W = cv.width, H = cv.height;
    const sky = g.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#120d0b'); sky.addColorStop(0.5, '#3b2418'); sky.addColorStop(0.62, '#6a3a1e'); sky.addColorStop(1, '#140f0c'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    const sun = g.createRadialGradient(W * 0.7, H * 0.52, 0, W * 0.7, H * 0.52, W * 0.5); sun.addColorStop(0, 'rgba(255,190,110,.45)'); sun.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = sun; g.fillRect(0, 0, W, H);
    rid.forEach((r, k) => { g.fillStyle = ['#2a1a14', '#1c130f', '#110c0a'][k]; g.beginPath(); g.moveTo(0, H); r.forEach((v, i) => g.lineTo(i / (r.length - 1) * W, (v + k * 0.07) * H)); g.lineTo(W, H); g.fill(); });
    g.strokeStyle = 'rgba(245,184,46,.12)'; g.lineWidth = 1; g.beginPath();
    for (let i = -10; i <= 10; i++) { g.moveTo(W / 2 + i * W * 0.02, H * 0.72); g.lineTo(W / 2 + i * W * 0.12, H); }
    for (let j = 0; j < 6; j++) { const y = H * 0.72 + Math.pow(j / 6, 2) * H * 0.28; g.moveTo(0, y); g.lineTo(W, y); } g.stroke();
    g.globalCompositeOperation = 'lighter';
    for (const e of emb) { const y = ((e[1] - t * (0.03 + e[2] * 0.05)) % 1 + 1) % 1, x = e[0] * W + Math.sin(t + e[2] * 9) * W * 0.01; g.fillStyle = 'rgba(255,' + (120 + e[2] * 90 | 0) + ',40,' + (0.25 + e[2] * 0.5) * Math.sin(y * Math.PI) + ')'; g.fillRect(x, y * H, 1.6 + e[2] * 2, 1.6 + e[2] * 2); }
    g.globalCompositeOperation = 'source-over';
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

