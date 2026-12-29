/* ===================== Weaponry: the armory terminal (PRIMARY / SECONDARY / THROWABLE / ARMOUR) =====================
   Registered with TERM (10d-term.js). Left 36%: [Z] categories [C] and a 2-column grid of 16:9 cards (mastery level,
   EQUIPPED, locked cost). Right: the showcase stage (render, [R] weapon config 1/2/3/stock or armour trim, drag to turn,
   TEST FIRE [G], PRESETS [P]), the title block, 10-tick stats ([Tab] compare: deltas against what you carry plus time to
   kill), traits, and CUSTOMIZE [F] / EQUIP [Enter]. Customize swaps the stats for the attachment editor (#attPanel, 04g).
   The r1 tools live here too: ALL WEAPONS opens compareGear() (12-gear), PRESETS is a drawer over currentKit/kitProblem/
   applyKit, TEST FIRE opens the training range with the selected weapon.
   Saves: SAVE.primary, sidearm, melee, nade, armour, trim, unlocked and samples as before; SAVE.wpn[id] = { k, a, cf, ci }
   where a = the fitted parts (what the game reads), cf = three saved configs and ci = the active one (3 = stock). A save
   without cf has its fit in config 1; cf/ci are only written when you switch configs or fit a part. */
const WPY_TABS = [['primary', 'PRIMARY'], ['secondary', 'SECONDARY'], ['melee', 'MELEE'], ['throwable', 'THROWABLE'], ['armour', 'ARMOUR']];
/* the categories of each tab: [id, label, items]; items that aren't listed land in SPECIAL. The grid only shows the open category. */
const WPY_GROUPS = {
  primary: [['ar', 'ASSAULT RIFLES', ['rifle']], ['sg', 'SHOTGUNS', ['shotgun']], ['smg', 'SMGS', ['smg']], ['mk', 'MARKSMAN', ['dmr']]],
  secondary: [['pistol', 'PISTOLS', ['pistol', 'revolver']], ['mp', 'MACHINE PISTOLS', ['mpistol']]],
  melee: [['blade', 'BLADES', ['knife']], ['unarmed', 'UNARMED', ['fists']]],
  throwable: [['ex', 'EXPLOSIVE', ['frag', 'contact']], ['fire', 'INCENDIARY', ['firebrand']], ['tac', 'TACTICAL', ['stunnade', 'smokecan']]],
};
const WPY_CLASS = { rifle: 'ASSAULT RIFLE', shotgun: 'SHOTGUN', smg: 'SUBMACHINE GUN', dmr: 'MARKSMAN RIFLE', pistol: 'PISTOL', revolver: 'REVOLVER', mpistol: 'MACHINE PISTOL',
  knife: 'BLADE', fists: 'UNARMED', frag: 'FRAG GRENADE', contact: 'IMPACT GRENADE', firebrand: 'INCENDIARY GRENADE', stunnade: 'STUN GRENADE', smokecan: 'SMOKE GRENADE' };
const WPY_BLURB = {
  rifle: 'Dependable full-auto rifle with a deep magazine. Holds its accuracy at medium range.',
  shotgun: 'Eight incendiary pellets per shell. Brutal up close, and every bug it hits burns for 3 s.',
  smg: 'Light and one-handed: it keeps firing while you carry the black box or a Warden core.',
  dmr: 'Hard-hitting precision rifle that pierces light armour. Long reach, slow follow-up shots.',
  pistol: 'Quiet sidearm with endless spare magazines. Draw it fast when the primary runs dry.',
  revolver: 'Six heavy rounds that pierce light armour. Slow to reload, punishing when it lands.',
  mpistol: 'Fires three-round bursts. Draws fast and chews through small bugs at short range.',
  knife: 'A fast slash for 75. On a bug that hasn\'t seen you, it is a silent takedown.',
  fists: 'Knock bugs back and stun them for 0.9 s. Buys space rather than kills.',
  frag: 'Timed 1.6 s fuse and a large blast. Drops into bug holes and seals them.',
  contact: 'Bursts on the first bug or surface it touches. A smaller blast with no wait, and two more in the pouch.',
  firebrand: 'Leaves an 8 s fire patch that burns through armour. Seals bug holes.',
  stunnade: 'Stuns small bugs for 4 s and heavies for 2 s. Held enemies take 30% more damage. It cannot seal holes.',
  smokecan: 'A 12 s cloud that blocks sight lines, your own turrets included. Carry one extra.',
  skein: 'Light plates that keep you fast and hard to spot. Bugs notice you a quarter later.',
  courier: 'Light kit with quick-release pouches: every reload is a quarter faster.',
  oathline: 'Standard issue medium armour. No tricks, no weak spots, nothing to unlearn.',
  mender: 'Medium armour with a field kit sewn in: two extra stims on every drop.',
  bulwark: 'Heavy plates with a grenade bandolier. Slow on its feet, hard to put down.',
  anvil: 'Heavy armour with blast lining: explosions do half damage and never knock you down.',
};
/* throwable numbers as nadeBlast (04-entities) and the throw (fuse) use them; a logic test keeps them in step */
const WPY_NADE = { frag: { dmg: 260, r: 110, fuse: 1.6, dur: 0 }, contact: { dmg: 210, r: 78, fuse: 0, dur: 0 },
  firebrand: { dmg: 70, r: 85, fuse: 1.1, dur: 8 }, stunnade: { dmg: 0, r: 150, fuse: 1.1, dur: 4 }, smokecan: { dmg: 0, r: 115, fuse: 1.1, dur: 12 } };
/* by pen (damageAlien): below the armour bounces, equal does half; bugs have 0 (none), 1 (light), 3 (heavy front plates), 4 (titan) */
const WPY_PEN = ['NO ARMOUR PENETRATION', 'HALF DAMAGE ON ARMOUR', 'PIERCES LIGHT ARMOUR', 'PIERCES MEDIUM ARMOUR', 'PIERCES HEAVY ARMOUR', 'ANTI-TANK'];
const WPY_TTK = [['spitter', 'SPITTER', false], ['spewer', 'SPEWER · FRONT', false], ['brute', 'BRUTE · REAR', true]];
const WPY_GLYPH = '<path d="M1.5 9h12.2l1-2h4.6v2H22v3.4h-6.3l-1.3 2.2h-2.2l-1.5 3.9H7.6l1.3-3.9H1.5z"/>';
/* screen state: the card picked on each tab, the detail view (stats or the attachment editor), the presets drawer */
const WPY = { tab: 'primary', sel: {}, view: 'stats', kits: false, cur: [0, 0], dirty: false, solF: 0, solT: 0, solDrag: false, quiet: false, ptr: 0 };

/* ---------- roster ---------- */
function wpyRoster(tab) {
  if (tab === 'armour') return ['light', 'medium', 'heavy'].map(wt => ({ id: wt, name: ARMOUR_WT[wt].name.toUpperCase(), ids: ARMOURS.filter(a => a.wt === wt).map(a => a.id) }));
  const all = tab === 'primary' ? PRIMARIES : tab === 'secondary' ? SIDEARMS : tab === 'melee' ? Object.keys(MELEE) : Object.keys(THROWABLES);
  const cats = WPY_GROUPS[tab].map(([id, name, ids]) => ({ id, name, ids: ids.filter(x => all.includes(x)) })).filter(c => c.ids.length);
  const rest = all.filter(x => !cats.some(c => c.ids.includes(x)));
  if (rest.length) cats.push({ id: 'special', name: 'SPECIAL', ids: rest });
  return cats;
}
const wpyItems = tab => wpyRoster(tab).flatMap(c => c.ids);
/* the SAVE field an item is equipped through */
function wpyKind(id) { return PRIMARIES.includes(id) ? 'primary' : SIDEARMS.includes(id) ? 'sidearm' : MELEE[id] ? 'melee' : ARMOUR_BY_ID[id] ? 'armour' : 'nade'; }
function wpyTabOf(id) { const k = wpyKind(id); return k === 'primary' || k === 'armour' || k === 'melee' ? k : k === 'nade' ? 'throwable' : 'secondary'; }
function wpyOn(kind) { // what you carry in that slot right now
  return kind === 'primary' ? primaryId() : kind === 'sidearm' ? sidearmId() : kind === 'melee' ? meleeId() : kind === 'armour' ? armourId() : nadeId();
}
const wpyEquipped = id => wpyOn(wpyKind(id)) === id;
const wpyDef = id => WEAPONS[id] || MELEE[id] || THROWABLES[id] || ARMOUR_BY_ID[id];
const wpyName = id => wpyDef(id).name.toUpperCase();
const wpyGun = id => { const k = wpyKind(id); return k === 'primary' || k === 'sidearm'; };
function wpySel(tab) { // the card picked on a tab: kept between visits, starts on what you carry
  const items = wpyItems(tab);
  if (!items.includes(WPY.sel[tab])) WPY.sel[tab] = items.find(wpyEquipped) || items[0];
  return WPY.sel[tab];
}
function wpyCatOf(tab, id) { const r = wpyRoster(tab); return r.find(c => c.ids.includes(id)) || r[0]; }

/* ---------- weapon configs: R cycles 1, 2, 3 and stock (–) ---------- */
const cfgHas = a => !!a && Object.keys(a).length > 0;
function cfgState(wid) { // read-only: the three configs and the active one; the active config always mirrors what is fitted
  const r = (SAVE.wpn && SAVE.wpn[wid]) || { k: 0, a: {} }, a = r.a || {};
  const cf = Array.isArray(r.cf) && r.cf.length === 3 ? r.cf.map(c => Object.assign({}, c)) : [Object.assign({}, a), {}, {}];
  let ci = Number.isInteger(r.ci) && r.ci >= 0 && r.ci <= 3 ? r.ci : 0;
  if (ci === 3 && cfgHas(a)) { const free = cf.findIndex(c => !cfgHas(c)); if (free >= 0) ci = free; } // parts fitted elsewhere (a preset) while on stock; all three taken: stays unsaved on stock
  if (ci < 3) cf[ci] = Object.assign({}, a);
  return { cf, ci };
}
function cfgCommit(wid) { const s = cfgState(wid), r = wpnRec(wid); r.cf = s.cf; r.ci = s.ci; return r; }
function cfgSwitch(wid, j) {
  const r = cfgCommit(wid); if (j === r.ci) return false;
  r.ci = j; r.a = j < 3 ? Object.assign({}, r.cf[j]) : {};
  ATT_CACHE.clear(); WPY.dirty = true; return true;
}
function cfgParts(wid, i) { // the parts of config i that can be fitted at the weapon's level
  const s = cfgState(wid), a = i < 3 ? s.cf[i] : {};
  return ATT_SLOTS.map(([sl]) => a[sl]).filter(id => id && ATTACH[id] && ATTACH[id].slot && attUnlocked(wid, id));
}

/* ---------- numbers ---------- */
const wpyPad = v => String(Math.max(0, Math.round(v))).padStart(3, '0');
const wpyNadeWide = () => (hasModule('armory', 3) ? 1.3 : 1);
function wpyNadeCarry(k) { return 4 + Math.min(2, moduleLvl('armory')) + (hasPerk('nade') ? 1 : 0) + (armourHas('bandolier') ? 2 : 0) + (THROWABLES[k].extra || 0); }
const wpyPc = v => (v > 1 ? '+' : v < 1 ? '−' : '±') + Math.abs(Math.round((v - 1) * 100)) + '%';
/* one stat row: k key, n label, v value, t shown text, f bar fill 0..1, up 1 = higher is better, tip = the plain value */
function wpyStats(id) {
  const kind = wpyKind(id);
  if (kind === 'armour') {
    const a = ARMOUR_BY_ID[id], w = ARMOUR_WT[a.wt], rating = Math.round(100 / w.dmg), spd = Math.round(w.spd * 100), st = Math.round(w.stam * 100);
    const det = a.pas === 'quiet' ? 75 : 100, nades = maxNades() - (armourHas('bandolier') ? 2 : 0) + (a.pas === 'bandolier' ? 2 : 0), stims = maxStims() - (armourHas('medkit') ? 2 : 0) + (a.pas === 'medkit' ? 2 : 0);
    return [
      { k: 'arm', n: 'ARMOUR RATING', v: rating, t: wpyPad(rating), f: (rating - 50) / 100, up: 1, tip: 'Damage taken ' + wpyPc(w.dmg) },
      { k: 'spd', n: 'SPEED', v: spd, t: wpyPad(spd), f: (spd - 60) / 60, up: 1, tip: 'Move speed ' + wpyPc(w.spd) },
      { k: 'stam', n: 'STAMINA REGEN', v: st, t: wpyPad(st), f: (st - 40) / 110, up: 1, tip: 'Stamina regen ' + wpyPc(w.stam) },
      { k: 'det', n: 'DETECTION', v: det, t: wpyPad(det), f: det / 100, up: -1, tip: det < 100 ? 'Bugs spot you 25% later' : 'Normal detection' },
      { k: 'nades', n: 'GRENADES', v: nades, t: wpyPad(nades), f: nades / 10, up: 1, tip: nades + ' with your throwable and ship' },
      { k: 'stims', n: 'STIMS', v: stims, t: wpyPad(stims), f: stims / 10, up: 1, tip: stims + ' with your ship' },
    ];
  }
  if (kind === 'nade') {
    const N = WPY_NADE[id] || { dmg: 0, r: 0, fuse: 1, dur: 0 }, r = N.r * wpyNadeWide() / 10, carry = wpyNadeCarry(id);
    return [
      { k: 'dmg', n: 'DAMAGE', v: N.dmg, t: wpyPad(N.dmg), f: N.dmg / 300, up: 1, tip: N.dmg ? N.dmg + ' at the centre' : 'No blast damage' },
      { k: 'rad', n: 'RADIUS', v: r, t: wpyPad(r), f: r / 16, up: 1, tip: r.toFixed(1) + ' m' },
      { k: 'fuse', n: 'FUSE', v: N.fuse, t: N.fuse ? N.fuse.toFixed(1) : 'IMP', f: N.fuse / 2, up: -1, tip: N.fuse ? N.fuse + ' s after the throw' : 'Goes off on impact' },
      { k: 'dur', n: 'EFFECT', v: N.dur, t: N.dur ? wpyPad(N.dur) : '---', f: N.dur / 12, up: 1, tip: N.dur ? N.dur + ' s' : 'Instant' },
      { k: 'carry', n: 'CARRY', v: carry, t: wpyPad(carry), f: carry / 9, up: 1, tip: carry + ' with your armour and ship' },
    ];
  }
  if (kind === 'melee') {
    const m = MELEE[id], rate = Math.round(60 / m.cd), arc = Math.round(m.arc * 180 / Math.PI);
    return [
      { k: 'dmg', n: 'DAMAGE', v: m.dmg, t: wpyPad(m.dmg), f: Math.sqrt(m.dmg / 200), up: 1, tip: m.dmg + ' per swing' },
      { k: 'rate', n: 'SWING RATE', v: rate, t: wpyPad(rate), f: rate / 220, up: 1, tip: rate + ' swings a minute' },
      { k: 'reach', n: 'REACH', v: m.range / 10, t: (m.range / 10).toFixed(1), f: m.range / 50, up: 1, tip: (m.range / 10).toFixed(1) + ' m' },
      { k: 'arc', n: 'ARC', v: arc, t: wpyPad(arc), f: arc / 120, up: 1, tip: arc + '° in front of you' },
      { k: 'knock', n: 'KNOCKBACK', v: m.knock, t: wpyPad(m.knock), f: m.knock / 700, up: 1, tip: m.stun ? 'Stuns for ' + m.stun + ' s' : 'No stun' },
    ];
  }
  const d = attDef(id), shot = d.dmg * (d.pellets || 1), rpm = shotRate(d), rel = kitReload(id, d);
  return [
    { k: 'dmg', n: 'DAMAGE', v: shot, t: wpyPad(shot), f: Math.sqrt(shot / 200), up: 1, tip: d.pellets ? d.pellets + ' pellets × ' + d.dmg : shot + ' per shot' },
    { k: 'cap', n: 'CAPACITY', v: d.mag, t: wpyPad(d.mag), f: d.mag / 50, up: 1, tip: d.mag + ' rounds · ' + (d.heat ? 'then it overheats' : d.inf ? 'endless spare mags' : d.mags + ' spare') },
    { k: 'rate', n: 'FIRE RATE', v: rpm, t: wpyPad(rpm), f: rpm / 1200, up: 1, tip: rpm + ' rounds a minute' + (d.burst ? ' in a burst' : '') },
    { k: 'rec', n: 'RECOIL', v: d.recoil * 10, t: wpyPad(d.recoil * 10), f: d.recoil / 10, up: -1, tip: 'Kick ' + d.recoil.toFixed(1) },
    { k: 'rng', n: 'RANGE', v: d.range / 10, t: wpyPad(d.range / 10), f: d.range / 1000, up: 1, tip: Math.round(d.range / 10) + ' m' },
    { k: 'rel', n: 'RELOAD', v: rel, t: rel.toFixed(1), f: rel / 3.2, up: -1, tip: rel.toFixed(2) + ' s with your armour and ship' },
  ];
}
function wpyTraits(id) {
  const kind = wpyKind(id), t = [];
  if (kind === 'armour') {
    const a = ARMOUR_BY_ID[id], P = ARMOUR_PAS[a.pas];
    t.push(ARMOUR_WT[a.wt].name.toUpperCase() + ' ARMOUR');
    if (a.pas === 'none') t.push(['NO PASSIVE', 'dim']);
    else t.push('PASSIVE · ' + P.name.toUpperCase(), P.desc.replace(/\.$/, '').toUpperCase());
    return t;
  }
  if (kind === 'nade') {
    const T = THROWABLES[id], N = WPY_NADE[id] || {};
    if (N.dmg && id !== 'firebrand') t.push('EXPLOSIVE');
    if (id === 'firebrand') t.push('INCENDIARY', 'FIRE IGNORES ARMOUR');
    if (id === 'stunnade') t.push('STUN', 'HELD ENEMIES TAKE +30%');
    if (id === 'smokecan') t.push('BLOCKS LINE OF SIGHT');
    t.push(N.fuse === 0 ? 'IMPACT FUSE' : 'TIMED FUSE');
    t.push(T.seal ? 'SEALS BUG HOLES' : ['CANNOT SEAL HOLES', 'dim']);
    if (T.extra) t.push((T.extra > 0 ? '+' : '') + T.extra + ' CARRIED');
    return t;
  }
  if (kind === 'melee') {
    const m = MELEE[id];
    t.push(WPY_PEN[m.pen] || WPY_PEN[0], 'SILENT TAKEDOWN');
    if (m.knock > 400) t.push('HEAVY KNOCKBACK');
    if (m.stun) t.push('STUN');
    if (m.traits) t.push(...m.traits); // gear packs (02c)
    return t;
  }
  const d = attDef(id);
  t.push(d.pen == null ? 'IGNORES ARMOUR' : WPY_PEN[d.pen] || WPY_PEN[5]);
  if (d.burst) t.push(d.burst + '-ROUND BURST'); else if (d.rate <= 0.12) t.push('FULL AUTO'); // every gun fires while the trigger is held
  if (d.pellets) t.push(d.pellets + '-PELLET SPREAD');
  if (d.incendiary) t.push('INCENDIARY');
  if (d.oneHand) t.push('ONE-HANDED');
  if (d.inf && !d.heat) t.push('ENDLESS SPARE MAGS'); if (d.traits) t.push(...d.traits); // gear packs: a gun's own rules
  if (d.spread <= 0.02) t.push('PRECISION');
  if ((d.noise || baseNoise(d)) < 300) t.push('QUIET');
  if (d.heavy) t.push('HEAVY');
  return t;
}
const wpyTk = f => Math.max(f > 0 ? 1 : 0, clamp(Math.round(f * 10), 0, 10));

/* ---------- art: the art kit's renders (10d-menu-art.js) once it has them, placeholders until then ---------- */
let WPY_SEQ = 0;
const wpyRealArt = id => typeof getWeaponRender === 'function' && typeof MENU_ART !== 'undefined' && MENU_ART.weaponIds && MENU_ART.weaponIds().includes(id);
const WPY_NADE_ART = '<path d="M24 11a11 11 0 1 1 0 22 11 11 0 0 1 0-22z"/><path d="M20 5h8v6h-8zM28 6l8 3-1.5 3-7.5-2z"/>';
const WPY_MELEE_ART = {
  knife: '<path d="M4 25l26-9c8-3 14-2 17 0-4 2-9 4-17 6L9 28z"/><path d="M2 24h9l2 6H4z" opacity=".75"/>',
  fists: '<path d="M14 12h20a4 4 0 0 1 4 4v12a6 6 0 0 1-6 6H18l-6-6V16a4 4 0 0 1 2-4z"/><path d="M18 12v10M24 12v10M30 12v10" stroke="#0b0d10" stroke-width="1.4" opacity=".6"/>',
};
function wpyMetal(top, mid, low) {
  const g = 'wpym' + (++WPY_SEQ).toString(36);
  return { id: g, defs: '<defs><linearGradient id="' + g + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + top + '"/><stop offset=".5" stop-color="' + mid + '"/><stop offset="1" stop-color="' + low + '"/></linearGradient></defs>' };
}
function wpyArt(id, size, o) {
  o = o || {};
  const cls = 'wpy-ph wpy-ph-' + size + (o.locked ? ' lk' : '');
  if (ARMOUR_BY_ID[id]) { const a = ARMOUR_BY_ID[id]; return '<span class="' + cls + ' arm" style="--ac:' + armourTrim(a, o.trim) + '">' + armourArtHtml(a) + '</span>'; }
  if (wpyRealArt(id)) { const opts = { size, locked: !!o.locked }; if (o.att) opts.att = o.att; return getWeaponRender(id, opts); }
  if (o.locked) {
    if (WSIL[id]) return '<svg class="' + cls + '" viewBox="0 0 64 20" fill="currentColor">' + WSIL[id] + '</svg>';
    return '<svg class="' + cls + ' sq" viewBox="0 0 48 40" fill="currentColor">' + (WPY_MELEE_ART[id] || WPY_NADE_ART) + '</svg>';
  }
  if (WART[id]) return '<svg class="' + cls + '" viewBox="0 0 128 40">' + WART_DEFS + WART[id] + '</svg>';
  if (WSIL[id]) { const m = wpyMetal('#c3ccd6', '#5f6974', '#20262d'); return '<svg class="' + cls + '" viewBox="0 0 64 20">' + m.defs + '<g fill="url(#' + m.id + ')" stroke="#0b0d10" stroke-width=".5" paint-order="stroke">' + WSIL[id] + '</g></svg>'; }
  if (WPY_MELEE_ART[id]) { const m = wpyMetal('#d7dee6', '#7d8792', '#2a3038'); return '<svg class="' + cls + ' sq" viewBox="0 0 48 40" fill="url(#' + m.id + ')">' + m.defs + WPY_MELEE_ART[id] + '</svg>'; }
  const col = THROWABLES[id] ? THROWABLES[id].col : '#9aa6b4';
  return '<svg class="' + cls + ' sq" viewBox="0 0 48 40">' + '<g fill="' + col + '" stroke="#0b0d10" stroke-width="1.2" paint-order="stroke">' + WPY_NADE_ART + '</g>' +
    '<path d="M15 19a10 10 0 0 1 7-6" stroke="#fff" stroke-opacity=".45" stroke-width="1.6" fill="none"/><path d="M14 22h20M15 27h18" stroke="#0b0d10" stroke-width="1.2" opacity=".5"/></svg>';
}

/* ---------- html ---------- */
const wpyEsc = s => TERM.esc(s);
function wpyCardHtml(id, sel) {
  const kind = wpyKind(id), lk = !isUnlocked(id), eq = !lk && wpyEquipped(id), c = UNLOCK_COST[id];
  const lvl = kind === 'primary' ? '<span class="t-badge lvl">LVL ' + wpnLevel(id) + '</span>' : kind === 'armour' ? '<span class="wpy-pips">' + [1, 2, 3].map(i => '<i' + (i <= ARMOUR_WT[ARMOUR_BY_ID[id].wt].pips ? ' class="on"' : '') + '></i>').join('') + '</span>' : '';
  return '<button class="t-card wpy-card' + (id === sel ? ' on' : '') + (eq ? ' eq' : '') + (lk ? ' locked' : '') + '" data-wid="' + id + '" data-nav role="option" aria-selected="' + (id === sel) + '" aria-label="' + wpyEsc(wpyDef(id).name) + (lk ? ', locked' : eq ? ', equipped' : '') + '">' +
    '<span class="wpy-tl">' + lvl + (eq ? '<span class="t-badge eq">EQUIPPED</span>' : '') + '</span>' +
    '<span class="wpy-art">' + wpyArt(id, 'card', { locked: lk }) + '</span>' +
    '<span class="wpy-nm">' + wpyName(id) + '</span>' +
    (lk ? '<span class="wpy-pad">' + TERM.LOCK + '</span><span class="wpy-cost">' + TERM.cost(c, { sm: true }) + '</span>' : '') +
    '</button>';
}
function wpyGridHtml(tab) { // only the cards of the picked card's category (Z / C or the category tabs switch it)
  const sel = wpySel(tab);
  return wpyCatOf(tab, sel).ids.map(id => wpyCardHtml(id, sel)).join('');
}
const wpyGridCat = tab => wpyCatOf(tab, wpySel(tab)).id;
function wpyCatsHtml(tab) { // the frame's category tabs, synced to the selected card first
  const cat = wpyCatOf(tab, wpySel(tab));
  if (cat && TERM.st.id === 'weaponry') TERM.st.cats['weaponry:' + tab] = cat.id;
  return TERM.catTabs();
}
function wpyCfgHtml(id) {
  const kind = wpyKind(id);
  if (kind === 'armour') { // armour trims (SUIT_TRIMS, shared with the Quartermaster in 12-campaign): R cycles them
    const a = ARMOUR_BY_ID[id];
    return '<div class="wpy-cfg trim"><span>' + TERM.kc('R', ' data-key="KeyR" role="button"') + 'CYCLE TRIM</span><div class="wpy-cfgb">' +
      Object.entries(SUIT_TRIMS).map(([k, t]) => {
        const ok = trimAllowed(SAVE, k), tip = t.label + (ok ? '' : ' · ' + t.lock);
        return '<button data-trim="' + k + '" data-nav class="' + (SAVE.trim === k ? 'on' : '') + '" style="--sw:' + armourTrim(a, k) + '"' + (ok ? '' : ' disabled') + ' data-tip="' + wpyEsc(tip) + '" aria-label="Trim ' + wpyEsc(tip) + '"><i class="sw"></i>' + (ok ? '' : TERM.LOCK) + '</button>';
      }).join('') + '</div></div>';
  }
  if (kind !== 'primary') {
    const key = kind === 'sidearm' ? 'Digit3' : kind === 'melee' ? 'KeyV' : 'KeyG';
    return '<div class="wpy-cfg slot"><span>' + TERM.kc(controlLabel(key)) + (kind === 'sidearm' ? 'DRAW SIDEARM' : kind === 'melee' ? 'MELEE STRIKE' : 'THROW') + '</span></div>';
  }
  const s = cfgState(id), lk = !isUnlocked(id);
  return '<div class="wpy-cfg"><span>' + TERM.kc('R', ' data-key="KeyR" role="button"') + 'CYCLE WEAPON CONFIG</span><div class="wpy-cfgb">' +
    [0, 1, 2, 3].map(i => {
      const parts = cfgParts(id, i), tip = i === 3 ? 'Stock · no attachments' : 'Config ' + (i + 1) + ' · ' + (parts.length ? parts.map(a => ATTACH[a].name).join(', ') : 'empty');
      return '<button data-cfg="' + i + '" data-nav class="' + (s.ci === i ? 'on' : '') + '"' + (lk ? ' disabled' : '') + ' data-tip="' + wpyEsc(tip) + '" aria-label="' + wpyEsc(tip) + '">' + (i === 3 ? '–' : i + 1) +
        (i < 3 ? '<i>' + ATT_SLOTS.map(([sl]) => '<u' + (s.cf[i][sl] && attUnlocked(id, s.cf[i][sl]) ? ' class="on"' : '') + '></u>').join('') + '</i>' : '') + '</button>';
    }).join('') + '</div></div>';
}
function wpyStageHtml(id) {
  const lk = !isUnlocked(id), kind = wpyKind(id), parts = kind === 'primary' && !lk ? attEquipped(id) : [];
  const testable = !lk && kind !== 'melee' && kind !== 'armour';
  const model = kind === 'armour'
    ? '<canvas class="wpy-sol" aria-hidden="true"></canvas><div class="wpy-solfb">' + wpyArt(id, 'stage', { locked: lk }) + '</div>'
    : wpyArt(id, 'stage', { locked: lk, att: kind === 'primary' ? parts : undefined });
  return '<div class="wpy-spot"></div><div class="wpy-mark">' + wpyEsc(wpyDef(id).name.split(' ')[kind === 'armour' ? 1 : 0] || '') + '</div><div class="wpy-floor"></div>' +
    '<div class="wpy-model' + (kind === 'armour' ? ' sol' : '') + '"><div class="wpy-tilt">' + model + '</div></div>' +
    wpyCfgHtml(id) +
    (parts.length ? '<div class="wpy-fit">' + parts.map(a => '<span>' + attSvg(a) + ATTACH[a].short + '</span>').join('') + '</div>' : '') +
    '<div class="wpy-sbtns"><button class="wpy-sbtn" id="presetKit" data-nav data-tip="Save or load your whole kit">PRESETS ' + TERM.kc('P') + '</button>' +
    '<button class="wpy-sbtn" id="practiceKit" data-nav' + (testable ? '' : ' disabled') + ' data-tip="' + (testable ? 'Try it on the training range' : kind === 'armour' ? 'Armour is tested in the field' : lk ? 'Unlock it first' : 'Melee is tried on the range with V') + '">TEST FIRE ' + TERM.kc('G') + '</button></div>' +
    '<i class="t-scan"></i>';
}
/* locked: how far the bank is from its price */
const wpyLockNote = id => { const c = !isUnlocked(id) && UNLOCK_COST[id]; return c ? ' · <em class="wpy-lk' + (TERM.afford(c) ? ' ok' : '') + '">' + (goalShort(c) || 'READY TO UNLOCK') + '</em>' : ''; };
function wpyTitleHtml(id) {
  const kind = wpyKind(id), cls = kind === 'armour' ? ARMOUR_WT[ARMOUR_BY_ID[id].wt].name.toUpperCase() + ' ARMOUR' : WPY_CLASS[id] || wpyCatOf(wpyTabOf(id), id).name;
  const slot = { primary: 'PRIMARY', sidearm: 'SIDEARM', melee: 'MELEE', armour: 'BODY', nade: 'THROWABLE' }[kind];
  return TERM.titleBlock(cls + ' · ' + slot + (kind === 'primary' && isUnlocked(id) ? ' · LVL ' + wpnLevel(id) : '') + wpyLockNote(id), wpyName(id), wpyEsc(WPY_BLURB[id] || wpyDef(id).desc || ''));
}
/* a stat row in the shared .t-stat layout; b = the carried item's row when another one is picked (ticks gained or lost, coloured by
   whether that helps you: more recoil is red, less is green) */
function wpyStatRow(s, b) {
  const n = wpyTk(s.f), m = b ? wpyTk(b.f) : n, low = s.up < 0;
  let tk = '<span class="t-ticks" aria-hidden="true">';
  for (let i = 0; i < 10; i++) tk += '<i class="' + (i < Math.min(n, m) ? 'on' : i < n ? (low ? 'down' : 'up') : i < m ? (low ? 'up gap' : 'down gap') : '') + '"></i>';
  tk += '</span>';
  let dl = b ? '=' : '', cls = 'same';
  if (b) {
    const dv = s.v - b.v, rd = Math.abs(dv) < 1 ? Math.round(dv * 10) / 10 : Math.round(dv);
    if (rd) { dl = (rd > 0 ? '+' : '−') + Math.abs(rd); cls = (rd > 0) !== low ? 'up' : 'down'; }
  }
  return '<div class="t-stat" data-stat="' + s.k + '" data-tip="' + wpyEsc(s.tip) + '"><span>' + s.n + '</span>' + tk + '<b>' + s.t + '</b><span class="' + (TERM.compare ? 't-delta ' : 'wpy-dv ') + cls + '">' + dl + '</span></div>';
}
function wpyStatRows(id) {
  const mine = wpyStats(id), on = wpyOn(wpyKind(id)), ref = TERM.compare || on !== id ? wpyStats(on) : null;
  return mine.map((s, i) => wpyStatRow(s, ref && ref[i])).join('');
}
function wpyTtkHtml(id) { // r1's time-to-kill comparison, for guns
  const on = wpyOn(wpyKind(id)), d = attDef(id), e = attDef(on);
  const num = s => (/^[\d.]+ s$/.test(s) ? parseFloat(s) : s === '1 hit' ? 0 : null);
  return WPY_TTK.map(([type, label, rear]) => {
    const a = kitTime(id, d, type, rear), b = kitTime(on, e, type, rear), x = num(a), y = num(b);
    const dl = on === id || x == null || y == null || Math.abs(x - y) < 0.005 ? '' : '<em class="' + (x < y ? 'up' : 'down') + '">' + (x < y ? '−' : '+') + Math.abs(x - y).toFixed(2) + '</em>';
    return '<div class="wpy-ttk"><span>' + label + '</span><b' + (a === 'Block' ? ' class="blk"' : '') + '>' + a.toUpperCase() + '</b>' + dl + '</div>';
  }).join('');
}
/* what a hit does against each armour class, by damageAlien's rule: pen below the armour bounces, equal does half, above does all.
   Guns and melee: damage a second while firing (reloads left out). Grenades: one blast at its centre (explode's pen by radius). */
const WPY_ARM = [['UNARMOURED', 'Skitters, hunters, spitters'], ['LIGHT', 'Brutes and chargers from the side'], ['MEDIUM', 'Shield plates'], ['HEAVY', 'Brutes and chargers from the front']];
function wpyArm(id) { // [unarmoured, light, medium, heavy], or null when it does no damage
  const kind = wpyKind(id); let v = 0, pen = 0;
  if (kind === 'armour') return null;
  if (kind === 'nade') { const N = WPY_NADE[id] || {}, r = (id === 'firebrand' ? 55 : N.r) * wpyNadeWide(); v = N.dmg; pen = r < 60 ? 3 : r < 100 ? 4 : 5; }
  else if (kind === 'melee') { v = MELEE[id].dmg / MELEE[id].cd; pen = MELEE[id].pen; }
  else {
    const d = attDef(id), n = d.burst || 1;
    v = d.dmg * (d.pellets || 1) * n * 60 / ((n - 1) * shotTicks(d.rate) + shotTicks(d.burst ? d.gap : d.rate)); pen = d.pen == null ? 9 : d.pen;
  }
  return v ? [0, 1, 2, 3].map(a => pen < a ? 0 : pen === a && a > 0 ? v / 2 : v) : null;
}
function wpyArmHtml(id) {
  const m = wpyArm(id); if (!m) return '';
  const kind = wpyKind(id), on = wpyOn(kind), e = on !== id ? wpyArm(on) : null, tab = wpyTabOf(id);
  const top = Math.max(...wpyItems(tab).map(x => (wpyArm(x) || [0])[0])); // one scale for the whole tab, so bars compare between items
  return '<div class="wpy-arm">' + WPY_ARM.map(([n, who], a) => {
    const v = m[a], f = v / top, how = !v ? 'BOUNCES OFF' : a && v < m[0] ? Math.round(v) + ' · HALF' : Math.round(v);
    return '<div class="' + (!v ? 'no' : a && v < m[0] ? 'half' : '') + '" data-tip="' + who + (e ? '&#10;' + wpyEsc(wpyDef(on).name) + ': ' + (e[a] ? Math.round(e[a]) : 'bounces off') : '') + '"><span>' + n + '</span><i><u style="width:' + (f * 100).toFixed(1) + '%"></u>' +
      (e ? '<s style="left:' + (e[a] / top * 100).toFixed(1) + '%"></s>' : '') + '</i><b>' + how + '</b></div>';
  }).join('') + '</div>';
}
const wpyChips = id => '<div class="wpy-chips">' + wpyTraits(id).filter(t => !/ARMOUR$/.test(t) || /IGNORES/.test(t)).map(t => Array.isArray(t) ? '<span class="dim">' + t[0] + '</span>' : '<span>' + t + '</span>').join('') + '</div>';
function wpyDetailHtml(id) {
  const kind = wpyKind(id), on = wpyOn(kind), gun = wpyGun(id), cmp = TERM.compare;
  const vs = on !== id ? 'VS ' + wpyName(on) : cmp ? 'EQUIPPED' : '', arm = !cmp && wpyArmHtml(id);
  const all = gun ? '<button class="wpy-mini" id="compareKit" data-nav data-tip="Every weapon side by side">ALL WEAPONS</button>' : '';
  return '<div class="t-panel wpy-stats' + (on !== id ? ' vs' : '') + '"><div class="t-div"><span>STATS</span>' + (vs ? '<em class="wpy-vs">' + vs + '</em>' : '') + '</div>' + wpyStatRows(id) + '</div>' +
    '<div class="t-panel wpy-traits"><div class="t-div"><span>' + (cmp && gun ? 'TIME TO KILL' : arm ? (gun || kind === 'melee' ? 'DAMAGE / S BY ARMOUR' : 'BLAST DAMAGE BY ARMOUR') : kind === 'armour' ? 'ARMOUR TRAITS' : 'WEAPON TRAITS') + '</span><em>' + all + '</em></div>' +
    (cmp && gun ? wpyTtkHtml(id) + '<p class="wpy-note">Normal difficulty, every shot landing.</p>' : arm ? arm + wpyChips(id) : TERM.traits(wpyTraits(id))) + '</div>';
}
function wpyAttOpts(slot) { return ['none'].concat(Object.keys(ATTACH).filter(k => ATTACH[k].slot === slot && attFits(wpySel(WPY.tab), k))); }
/* the attachment editor; keeps 04g's #attPanel contract (.att-b with data-slot/data-att, eight .att-stats rows) */
function wpyCustHtml(id, hover) {
  const rec = (SAVE.wpn && SAVE.wpn[id]) || { k: 0 }, s = cfgState(id), lv = wpnLevel(id), nx = ATT_XP[lv], pv = ATT_XP[lv - 1], f = nx == null ? 1 : (rec.k - pv) / (nx - pv);
  const sel = {}; for (const a of attEquipped(id)) sel[ATTACH[a].slot] = a;
  const pre = Object.assign({}, sel); if (hover) { if (hover[1] === 'none') delete pre[hover[0]]; else pre[hover[0]] = hover[1]; }
  let h = '<div class="t-panel wpy-cust" id="attPanel"><div class="t-div"><span>' + (s.ci < 3 ? 'CONFIG ' + (s.ci + 1) : 'STOCK') + ' · ATTACHMENTS</span><em>LVL ' + lv + '</em></div>' +
    '<div class="wpy-xp" data-tip="1 point per kill with this primary · 20 per extraction"><i><u style="width:' + Math.round(f * 100) + '%"></u></i><small>' + (nx == null ? 'MAX LEVEL' : rec.k + ' / ' + nx + ' PTS') + '</small></div>' +
    '<div class="wpy-attnote" role="status">' + wpyAttNote(id, hover || wpyCurPart()) + '</div><div class="wpy-cbody"><div class="att-slots">';
  ATT_SLOTS.forEach(([sl, nm], si) => {
    h += '<div class="att-row"><span>' + nm.toUpperCase() + '</span>';
    wpyAttOpts(sl).forEach((a, oi) => {
      const A = ATTACH[a], lk = A && lv < A.lvl, on = a === 'none' ? !sel[sl] : sel[sl] === a, cur = WPY.cur[0] === si && WPY.cur[1] === oi;
      h += '<button data-nav class="att-b' + (on ? ' on' : '') + (lk ? ' locked' : '') + (cur ? ' cur' : '') + '" data-slot="' + sl + '" data-att="' + a + '" aria-label="' + wpyEsc(A ? A.name + ' · ' + A.tip + (lk ? ' · unlocks at level ' + A.lvl : '') : 'No ' + nm.toLowerCase()) + '">' + attSvg(a) + '<small>' + (lk ? 'LVL ' + A.lvl : A ? A.short : 'NONE') + '</small></button>';
    });
    h += '</div>';
  });
  const ids = ATT_SLOTS.map(([sl]) => pre[sl]).filter(Boolean);
  return h + '</div><div class="att-stats">' + attRows(WEAPONS[id], attApply(WEAPONS[id], ids)) + '</div></div></div>';
}
/* the line under the XP bar: the part under the cursor or the mouse (instead of a tooltip, which would cover the next row) */
function wpyCurPart() { const sl = ATT_SLOTS[WPY.cur[0]]; return sl ? [sl[0], wpyAttOpts(sl[0])[WPY.cur[1]]] : null; }
function wpyAttNote(id, part) {
  if (!part) return '';
  const A = ATTACH[part[1]], nm = (ATT_SLOTS.find(([sl]) => sl === part[0]) || [, part[0]])[1];
  if (!A) return '<b>NO ' + wpyEsc(nm.toUpperCase()) + '</b> · Stock ' + wpyEsc(nm.toLowerCase());
  const lk = wpnLevel(id) < A.lvl;
  return '<b>' + wpyEsc(A.name.toUpperCase()) + '</b> · ' + wpyEsc(A.tip) + (lk ? ' · <em>Unlocks at level ' + A.lvl + '</em>' : '');
}
function wpyActHtml(id) {
  const kind = wpyKind(id), lk = !isUnlocked(id), eq = !lk && wpyEquipped(id), c = UNLOCK_COST[id], prim = kind === 'primary';
  const equip = lk ? TERM.btn('UNLOCK ' + TERM.cost(c, { sm: true }), { kind: 'amber' + (TERM.afford(c) ? '' : ' poor'), id: 'wpyEquip', key: 'Enter' })
    : eq ? TERM.btn(TERM.CHECK + 'EQUIPPED', { kind: 'green done', id: 'wpyEquip', attrs: ' aria-disabled="true"' })
    : TERM.btn(WPY.fresh === id ? 'EQUIP NOW' : 'EQUIP', { kind: 'amber' + (WPY.fresh === id ? ' gl-next' : ''), id: 'wpyEquip', key: 'Enter' });
  if (kind === 'armour') return (lk ? goalPinBtn(id) : '') + equip;
  const cust = WPY.view === 'cust';
  if (lk) return goalPinBtn(id) + equip; // nothing to customise yet: pin it instead
  return TERM.btn(cust ? 'DONE' : 'CUSTOMIZE', { kind: 'slate' + (cust ? ' on' : ''), id: 'wpyCust', key: 'F', disabled: !prim || lk, attrs: prim ? '' : ' data-tip="Only primaries take attachments"' }) + equip;
}
/* under the cards: how far this primary has come and what each level brings, then what is still locked on this tab */
function wpyMoreHtml(id) {
  const tab = WPY.tab, cat = wpyCatOf(tab, id).ids, lk = wpyItems(tab).filter(x => !isUnlocked(x) && !cat.includes(x));
  let h = '';
  if (wpyKind(id) === 'primary') {
    const own = isUnlocked(id), k = (SAVE.wpn && SAVE.wpn[id] && SAVE.wpn[id].k) || 0, lv = wpnLevel(id), n = ATT_XP.length, nx = ATT_XP[lv], f = nx == null ? 0 : (k - ATT_XP[lv - 1]) / (nx - ATT_XP[lv - 1]);
    const say = !own ? 'UNLOCK IT TO START' : nx == null ? 'TOP LEVEL' : (nx - k) + (nx - k === 1 ? ' KILL' : ' KILLS') + ' TO LEVEL ' + (lv + 1);
    h += '<div class="wpy-lv' + (own ? '' : ' off') + '">' + TERM.div('WEAPON LEVEL ' + lv, '<b>' + say + '</b>') +
      '<div class="wpy-track" data-tip="One point per kill with it, 20 for every extraction" style="--f:' + ((lv - 1 + f) / (n - 1)).toFixed(3) + '">' + ATT_XP.map((xp, i) => {
        const parts = Object.keys(ATTACH).filter(a => ATTACH[a].lvl === i + 1);
        return '<div class="' + (own && i < lv ? 'got' : i === lv ? 'nx' : '') + '"><b>' + (i + 1) + '</b><span>' + parts.map(a => attSvg(a)).join('') + '</span>' + (parts.length ? parts.map(a => '<small>' + ATTACH[a].short + '</small>').join('') : '<small>TOP LEVEL</small>') + '</div>';
      }).join('') + '</div></div>';
  }
  if (lk.length) h += '<div class="wpy-tzs">' + TERM.div('STILL LOCKED') + lk.slice(0, 4).map(x => {
    const g = goalInfo(x);
    return '<button class="wpy-tz' + (g.ready ? ' can' : '') + '" data-tz="' + x + '" data-nav aria-label="' + wpyEsc(g.name) + ', locked"><span class="wpy-tzi">' + wpyArt(x, 'thumb', { locked: wpyKind(x) !== 'armour' }) + '</span><span class="wpy-tzn"><b>' + wpyName(x) + '</b><small>' + wpyEsc(wpyTease(x)) + '</small></span><span class="gl-pr">' + goalBar(g.frac) + goalPrice(g) + '</span></button>';
  }).join('') + '</div>';
  return h;
}
function wpyTease(id) { // one line on why you would want it
  const k = wpyKind(id);
  return k === 'armour' ? ARMOUR_WT[ARMOUR_BY_ID[id].wt].name + ' · ' + ARMOUR_PAS[ARMOUR_BY_ID[id].pas].desc.replace(/\.$/, '') : k === 'nade' ? THROWABLES[id].desc : PRIMARY_DESC[id] || SIDEARM_DESC[id] || '';
}
/* what you carry, one tile per slot (the open tab's tiles lit); a click opens that item on its tab */
const WPY_CARRY = [['primary', 'primary', 'PRIMARY'], ['sidearm', 'secondary', 'SIDEARM'], ['melee', 'melee', 'MELEE'], ['nade', 'throwable', 'THROWABLE'], ['armour', 'armour', 'ARMOUR']];
function wpyCarryHtml() {
  return TERM.div('CARRIED KIT') + '<div class="wpy-crow">' + WPY_CARRY.map(([kind, tab, label]) => {
    const id = wpyOn(kind), d = wpyDef(id);
    return '<button class="wpy-cr' + (tab === WPY.tab ? ' on' : '') + '" data-carry="' + id + '" data-nav data-tip="' + wpyEsc(label.charAt(0) + label.slice(1).toLowerCase() + ' · ' + d.name) + '">' +
      '<small>' + label + '</small><span class="wpy-crt">' + wpyArt(id, 'thumb') + '</span><b>' + wpyEsc((d.short || d.name).toUpperCase()) + '</b></button>';
  }).join('') + '</div>';
}
function wpyCarryDraw() { const el = $('wpyCarry'); if (el && wpyRoot() && wpyRoot().contains(el)) el.innerHTML = wpyCarryHtml(); }
function wpyCarryGo(id) {
  const tab = wpyTabOf(id); AU.init();
  if (tab === WPY.tab) { wpySelect(id, false, true); return; }
  WPY.sel[tab] = id; AU.play('beep', 2); TERM.go('weaponry', tab);
}
/* the whole body: everything between the shared header and footer */
function weaponryHtml(tab) {
  WPY.tab = tab || WPY.tab;
  const id = wpySel(WPY.tab);
  if (WPY.view === 'cust' && (wpyKind(id) !== 'primary' || !isUnlocked(id))) WPY.view = 'stats';
  return '<div class="t-view wpy" data-tab="' + WPY.tab + '"><div class="t-cols" style="--l: 36%">' +
    '<section class="t-col wpy-l"><div class="wpy-cats" id="wpyCats">' + wpyCatsHtml(WPY.tab) + '</div><div class="t-scroll"><div class="t-grid wpy-grid" id="wpyGrid" role="listbox" data-cat="' + wpyGridCat(WPY.tab) + '" aria-label="' + WPY.tab + '">' + wpyGridHtml(WPY.tab) + '</div><div class="wpy-more" id="wpyMore">' + wpyMoreHtml(id) + '</div></div>' +
      '<div class="wpy-carry" id="wpyCarry">' + wpyCarryHtml() + '</div></section>' +
    '<section class="t-col wpy-r">' +
      '<div class="t-stage grid wpy-stage" id="wpyStage" data-wid="' + id + '">' + wpyStageHtml(id) + '</div>' +
      '<div class="wpy-title" id="wpyTitle">' + wpyTitleHtml(id) + '</div>' +
      '<div class="wpy-detail' + (WPY.view === 'cust' ? ' cust' : '') + '" id="wpyDetail">' + (WPY.view === 'cust' ? wpyCustHtml(id) : wpyDetailHtml(id)) + '</div>' +
      '<div class="t-cta wpy-act" id="wpyAct">' + wpyActHtml(id) + '</div>' +
    '</section></div>' + wpyKitsHtml() +
  '</div>';
}

/* ---------- presets (r1): the whole kit, six named slots; the logic lives in 12-gear (currentKit, kitProblem, applyKit) ---------- */
function wpyKitsHtml() {
  return '<aside class="wpy-kits' + (WPY.kits ? ' open' : '') + '" id="wpyKits" aria-hidden="' + !WPY.kits + '"><header><h3>LOADOUT PRESETS</h3><span id="kitCount"></span><button class="wpy-x" id="kitClose" aria-label="Close presets">✕</button></header>' +
    '<p>Saves weapons, attachments, armour, booster and stratagems. The same name updates a preset.</p>' +
    '<form id="kitStore"><input maxlength="24" id="kitName" required placeholder="PRESET NAME" aria-label="Preset name" autocomplete="off">' + TERM.btn('SAVE', { kind: 'amber' }) + '</form>' +
    '<div id="kitNote" role="status"></div><div id="kitList" class="t-scroll"></div></aside>';
}
function wpyKitIcon(id) {
  const c = CALLIN_BY_ID[id]; if (!c) return '';
  return typeof getStratagemIcon === 'function' ? getStratagemIcon(id, { size: 22 }) : iconBox(c.icon, c.cat);
}
function wpyKitsDraw() {
  const list = $('kitList'); if (!list) return;
  list.replaceChildren();
  $('kitCount').textContent = SAVE.kits.length + '/6';
  if (!SAVE.kits.length) { const p = document.createElement('p'); p.className = 'wpy-empty'; p.textContent = 'No presets yet. Name your current kit to save it.'; list.appendChild(p); }
  SAVE.kits.forEach((k, i) => {
    const row = document.createElement('div'), why = kitProblem(k);
    row.className = 'kit-row';
    row.innerHTML = '<button class="kit-use t-row" data-nav><b></b><small></small><span class="kit-ic"></span></button><button class="kit-del" aria-label="Delete preset">✕</button>';
    row.querySelector('b').textContent = k.name;
    row.querySelector('small').textContent = why || [WEAPONS[k.primary], WEAPONS[k.sidearm], THROWABLES[k.nade]].map(x => x.short).join(' · ');
    if (!why) row.querySelector('.kit-ic').innerHTML = k.loadout.map(wpyKitIcon).join('');
    const use = row.firstChild; use.disabled = !!why;
    use.onclick = () => { if (!applyKit(k)) return; AU.init(); AU.play('equip'); WPY.dirty = true; TERM.toast('PRESET LOADED · ' + k.name); weaponryRefresh(true); };
    row.lastChild.onclick = () => { SAVE.kits.splice(i, 1); saveGame(); $('kitNote').textContent = 'Preset removed'; wpyKitsDraw(); };
    list.appendChild(row);
  });
}
function wpyKitsOpen(open) {
  WPY.kits = open; const el = $('wpyKits'); if (!el) return;
  el.classList.toggle('open', open); el.setAttribute('aria-hidden', !open);
  if (open) { wpyKitsDraw(); $('kitNote').textContent = ''; requestAnimationFrame(() => $('kitName') && $('kitName').focus()); }
  else if (document.activeElement && el.contains(document.activeElement)) document.activeElement.blur();
}

/* ---------- armour stage: the painted soldier (07f atlases) turning on the stand ---------- */
function wpySolDraw() {
  const cv = document.querySelector('#wpyStage .wpy-sol'); if (!cv) return false;
  const id = wpySel('armour'), a = ARMOUR_BY_ID[id], gun = sol2Gun({ id: primaryId(), def: WEAPONS[primaryId()] }); // new guns have no top-down sheet: their stand-in
  const name = typeof SOL2_WT !== 'undefined' ? 'sol2-' + sol2Pose(gun) + '-' + SOL2_WT[a.wt] : '', col = armourTrim(a);
  if (!name || typeof sol2A !== 'function' || !sol2A(name) || !pimg(name) || !pimg('cape2-2') || !pimg('gun-' + gun) || (col !== '#f2c230' && !pimg(name + '-trim'))) return false;
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * dpr), h = Math.round(r.height * dpr);
  if (!w || !h) return false;
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  // continuous turn: the nearest of the 32 baked angles, turned by the rest of the angle (as the game draws it, so the light
  // only drifts by under 6° before the next cell takes over)
  const f = WPY.solF, fi = Math.round(f), frame = ((fi % 32) + 32) % 32, k = h / 52;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.save(); g.translate(w / 2, h * 0.5); g.scale(k, k); g.rotate((f - fi) / 32 * TAU);
  wpySolCell(g, 'cape2-2', frame); sol2TrimDraw(g, 'cape2-2', frame, col);
  { const L = sol2A('legs-walk'); if (L && pimg('legs-walk')) { const nA = L.angles || 16, ai = Math.round(frame * nA / 32) % nA; g.save(); g.rotate((frame / 32 - ai / nA) * TAU); wpySolCell(g, 'legs-walk', ai); g.restore(); } } // standing legs (frame 0 of the walk cycle)
  wpySolCell(g, name, frame); sol2TrimDraw(g, name, frame, col); gearRun('body2d', g, frame, col, id); // gear packs (02c)
  wpySolCell(g, 'gun-' + gun, frame); // the gun is depth-tested against the body in the bake and goes on top
  g.restore();
  cv.classList.add('on'); cv.parentNode.querySelector('.wpy-solfb')?.classList.add('off');
  return true;
}
function wpySolCell(g, name, i) { // one atlas cell from the full-size image (sol2Cell would pick the half-size mip by the game's zoom)
  const A = sol2A(name), im = pimg(name), c = A && A.cells[i]; if (!c || !im) return;
  const s = A.s; g.drawImage(im, c[0], c[1], c[2], c[3], c[4] / s, c[5] / s, c[2] / s, c[3] / s);
}
const WPY_SOL_SPIN = 4.2; // atlas angles a second: one full turn in about 7.6 s
function wpySolLoop() { // a smooth turntable on animation frames; stops when the canvas leaves the page
  cancelAnimationFrame(WPY.solT);
  let last = performance.now();
  const tick = now => {
    const cv = document.querySelector('#wpyStage .wpy-sol'); if (!cv) { WPY.solT = 0; return; }
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!WPY.solDrag) WPY.solF = (WPY.solF + dt * WPY_SOL_SPIN) % 32;
    wpySolDraw();
    WPY.solT = requestAnimationFrame(tick);
  };
  wpySolDraw();
  WPY.solT = requestAnimationFrame(tick);
}

/* ---------- live updates (the grid is patched, not rebuilt, so hover and scroll stay put) ---------- */
function wpyRoot() { const b = $('tBody'); return b && b.querySelector('.wpy'); }
function weaponryRefresh(all) {
  const root = wpyRoot(); if (!root) return;
  if (all) { // a purchase, an equip or a preset: rebuild the body in place
    const keepKits = WPY.kits, sc = root.querySelector('.t-scroll').scrollTop;
    const tmp = document.createElement('div'); tmp.innerHTML = weaponryHtml(WPY.tab);
    root.replaceWith(tmp.firstChild);
    wpyRoot().querySelector('.t-scroll').scrollTop = sc;
    wpyBind(); if (keepKits) wpyKitsOpen(true); else wpyFocus();
    $('tSub').textContent = wpySub(WPY.tab);
    TERM.chrome(); TERM.foot(); MTIP.prepare();
    return;
  }
  const id = wpySel(WPY.tab), grid = $('wpyGrid'), cat = wpyGridCat(WPY.tab);
  if (grid && grid.dataset.cat !== cat) { // another category: its cards replace the grid
    grid.innerHTML = wpyGridHtml(WPY.tab); grid.dataset.cat = cat;
    grid.classList.remove('swap'); void grid.offsetWidth; grid.classList.add('swap');
    grid.closest('.t-scroll').scrollTop = 0;
  }
  for (const b of root.querySelectorAll('.wpy-card')) { const on = b.dataset.wid === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }
  $('wpyCats').innerHTML = wpyCatsHtml(WPY.tab); $('wpyMore').innerHTML = wpyMoreHtml(id);
  const stage = $('wpyStage'), swap = stage.dataset.wid !== id;
  stage.innerHTML = wpyStageHtml(id); stage.dataset.wid = id;
  if (swap) { const m = stage.querySelector('.wpy-model'); m.classList.add('swap'); }
  $('wpyTitle').innerHTML = wpyTitleHtml(id);
  if (WPY.view === 'cust' && (wpyKind(id) !== 'primary' || !isUnlocked(id))) WPY.view = 'stats';
  wpyDetail(id);
  $('wpyAct').innerHTML = wpyActHtml(id);
  TERM.foot(); // Enter says EQUIP or UNLOCK
  wpyCarryDraw(); wpyStageAfter();
  MTIP.prepare();
}
function wpyStageAfter() { if (wpyKind(wpySel(WPY.tab)) === 'armour') wpySolLoop(); } // draws now and keeps turning
/* keep keyboard focus on what the keys act on (the part under the editor's cursor, else the picked card), so Enter after a
   click, a rebuild or a footer hint presses the right thing; focus outside the terminal (a dialog) is left alone */
function wpyFocus() {
  const root = wpyRoot(); if (!root || WPY.kits) return;
  const a = document.activeElement;
  if (a && a !== document.body && a.isConnected && !(a.closest && a.closest('#shipTerm'))) return;
  const sl = ATT_SLOTS[WPY.cur[0]];
  const el = (WPY.view === 'cust' && sl && root.querySelector('#attPanel [data-slot="' + sl[0] + '"][data-att="' + wpyAttOpts(sl[0])[WPY.cur[1]] + '"]')) || root.querySelector('.wpy-card.on');
  if (el && el !== a) { WPY.quiet = true; el.focus({ preventScroll: true }); WPY.quiet = false; }
}
/* the editor's cursor and stat preview, updated in place (rebuilding the buttons would swallow a click in progress) */
function wpyCurMark() {
  const p = wpyRoot() && wpyRoot().querySelector('#attPanel'); if (!p) return;
  const sl = ATT_SLOTS[WPY.cur[0]][0], att = wpyAttOpts(sl)[WPY.cur[1]];
  for (const b of p.querySelectorAll('.att-b')) b.classList.toggle('cur', b.dataset.slot === sl && b.dataset.att === att);
}
function wpyAttPreview(hover) {
  const p = wpyRoot() && wpyRoot().querySelector('#attPanel'); if (!p) return;
  const id = wpySel(WPY.tab), pre = {}; for (const a of attEquipped(id)) pre[ATTACH[a].slot] = a;
  if (hover) { if (hover[1] === 'none') delete pre[hover[0]]; else pre[hover[0]] = hover[1]; }
  for (const b of p.querySelectorAll('.att-b')) b.classList.toggle('hov', !!hover && b.dataset.slot === hover[0] && b.dataset.att === hover[1]);
  p.querySelector('.att-stats').innerHTML = attRows(WEAPONS[id], attApply(WEAPONS[id], ATT_SLOTS.map(([sl]) => pre[sl]).filter(Boolean)));
  const note = p.querySelector('.wpy-attnote'); if (note) note.innerHTML = wpyAttNote(id, hover || wpyCurPart());
}
function wpyDetail(id, hover) {
  const box = $('wpyDetail'); if (!box) return;
  box.classList.toggle('cust', WPY.view === 'cust');
  box.innerHTML = WPY.view === 'cust' ? wpyCustHtml(id, hover) : wpyDetailHtml(id);
  if (hover) { const nb = box.querySelector('[data-slot="' + hover[0] + '"][data-att="' + hover[1] + '"]'); if (nb) nb.classList.add('hov'); }
}
function wpyCards() { // refresh card badges (equipped, level, cost) without rebuilding the grid
  const root = wpyRoot(); if (!root) return;
  for (const b of root.querySelectorAll('.wpy-card')) {
    const tmp = document.createElement('div'); tmp.innerHTML = wpyCardHtml(b.dataset.wid, wpySel(WPY.tab));
    const n = tmp.firstChild; b.className = n.className; b.setAttribute('aria-label', n.getAttribute('aria-label'));
    b.querySelector('.wpy-tl').innerHTML = n.querySelector('.wpy-tl').innerHTML;
    if (wpyKind(b.dataset.wid) === 'armour') b.querySelector('.wpy-art').innerHTML = n.querySelector('.wpy-art').innerHTML;
  }
}
function wpySub(tab) { const ids = wpyItems(tab), own = ids.filter(isUnlocked).length; return own + '/' + ids.length + ' OWNED'; }

/* ---------- actions ---------- */
function wpySelect(id, quiet, focus) {
  if (!id) return;
  const change = id !== wpySel(WPY.tab);
  if (change && goalEnd) goalEnd();
  if (change) { WPY.sel[WPY.tab] = id; WPY.fresh = null; if (!quiet) { AU.init(); AU.play('beep', 1); } weaponryRefresh(); } // may swap the grid to another category
  const root = wpyRoot(), card = root && root.querySelector('.wpy-card[data-wid="' + id + '"]');
  if (focus && card) { WPY.quiet = true; card.focus({ preventScroll: true }); WPY.quiet = false; }
  if (card && (focus || change)) card.scrollIntoView({ block: 'nearest' });
}
function wpyEquipSel() {
  const id = wpySel(WPY.tab), kind = wpyKind(id); AU.init();
  if (!isUnlocked(id)) {
    const root = wpyRoot();
    if (!TERM.spend(UNLOCK_COST[id], $('wpyEquip'))) { TERM.shake(root.querySelector('.wpy-card.on .wpy-cost')); return false; }
    // bought: the reveal, and EQUIP NOW is the next Enter
    SAVE.unlocked.push(id); saveGame(); AU.play('pickup'); WPY.dirty = true; WPY.fresh = id;
    weaponryRefresh(true);
    buyMoment({ stage: $('wpyStage'), id, name: wpyDef(id).name, stamp: 'UNLOCKED', cost: UNLOCK_COST[id] });
    return true;
  } else if (wpyEquipped(id)) { AU.play('beep', 1); TERM.flash($('wpyEquip'), true); return true; }
  else AU.play(kind === 'primary' ? 'reload' : kind === 'sidearm' ? 'equip' : kind === 'melee' ? 'swing' : kind === 'armour' ? 'reload' : 'nade');
  SAVE[kind] = id; WPY.fresh = null; saveGame(); WPY.dirty = true;
  weaponryRefresh(true);
  const root = wpyRoot();
  TERM.flash($('wpyStage')); $('wpyStage').classList.add('sweep');
  TERM.flash($('wpyEquip'), true);
  const card = root.querySelector('.wpy-card.on'); if (card) card.classList.add('pop');
  return true;
}
function wpyCycle(dir) {
  const id = wpySel(WPY.tab), kind = wpyKind(id); AU.init();
  if (kind === 'armour') {
    const ks = Object.keys(SUIT_TRIMS).filter(k => trimAllowed(SAVE, k)), i = ks.indexOf(SAVE.trim);
    if (ks.length < 2) { AU.play('err'); return; }
    wpyTrim(ks[(i + (dir || 1) + ks.length) % ks.length]); return;
  }
  if (kind !== 'primary' || !isUnlocked(id)) { AU.play('err'); TERM.shake($('wpyStage').querySelector('.wpy-cfg')); return; }
  const r = cfgCommit(id); cfgSwitch(id, (r.ci + (dir || 1) + 4) % 4); saveGame(); AU.play('equip');
  TERM.toast(r.ci === 3 ? 'STOCK CONFIG' : 'CONFIG ' + (r.ci + 1) + (cfgParts(id, r.ci).length ? '' : ' · EMPTY'));
  wpyCfgShown(id);
}
function wpyCfgShown(id) { // after a config switch: stock has nothing to edit, so the editor closes
  const cust = WPY.view === 'cust';
  if (cust && cfgState(id).ci === 3) WPY.view = 'stats';
  weaponryRefresh(); wpyCards(); wpyFocus();
}
function wpyTrim(k) {
  if (!trimAllowed(SAVE, k) || SAVE.trim === k) return;
  SAVE.trim = k; saveGame(); WPY.dirty = true; AU.init(); AU.play('equip');
  TERM.toast('TRIM · ' + SUIT_TRIMS[k].label.toUpperCase());
  weaponryRefresh(); wpyCards(); wpyFocus();
}
function wpyCustToggle(on) {
  const id = wpySel(WPY.tab);
  if (on == null) on = WPY.view !== 'cust';
  if (on && (wpyKind(id) !== 'primary' || !isUnlocked(id))) { AU.init(); AU.play('err'); TERM.shake($('wpyCust')); return; }
  if (on && cfgState(id).ci === 3) wpyOffStock(id); // stock is read-only: customise a config
  WPY.view = on ? 'cust' : 'stats';
  if (on) { const sel = {}; for (const a of attEquipped(id)) sel[ATTACH[a].slot] = a; const s0 = ATT_SLOTS[0][0]; WPY.cur = [0, Math.max(0, wpyAttOpts(s0).indexOf(sel[s0] || 'none'))]; }
  AU.init(); AU.play('beep', on ? 2 : 1);
  weaponryRefresh(); wpyFocus();
}
function wpyOffStock(wid) { // the first empty config, else config 1 (it is edited, not overwritten: its parts come back first)
  const free = cfgState(wid).cf.findIndex(c => !cfgHas(c)), j = free < 0 ? 0 : free;
  cfgSwitch(wid, j); saveGame(); TERM.toast('CONFIG ' + (j + 1));
}
function wpyFit(wid, slot, att) {
  const b = wpyRoot() && wpyRoot().querySelector('#attPanel [data-slot="' + slot + '"][data-att="' + att + '"]');
  AU.init();
  if (b && b.classList.contains('locked')) { TERM.shake(b); AU.play('err'); return; }
  if (cfgState(wid).ci === 3) wpyOffStock(wid);
  if (!attSet(wid, slot, att)) { TERM.shake(b); AU.play('err'); return; }
  cfgCommit(wid); saveGame(); AU.play('equip'); WPY.dirty = true;
  const stage = $('wpyStage'); stage.innerHTML = wpyStageHtml(wid);
  wpyDetail(wid, [slot, att]); wpyCards(); wpyCarryDraw();
  wpyFocus(); MTIP.prepare();
}
function wpyTest() {
  const id = wpySel(WPY.tab), kind = wpyKind(id);
  if (!isUnlocked(id) || kind === 'melee' || kind === 'armour') { AU.init(); AU.play('err'); TERM.shake($('practiceKit')); return; }
  WPY.kits = false;
  startRange(0);
  if (!G.range) return;
  if (kind === 'nade') { G.range.nade = id; G.player.nades = maxNades(); }
  else if (G.range.weapon !== id) { G.range.weapon = id; startRange(0); }
}
/* arrows and WASD: the nearest card in that direction, measured on screen (the secondary tab has slot headers).
   Returns false when no card lies that way (left wraps to the end of the row above). */
function wpyMove(dx, dy) {
  const root = wpyRoot(), cards = [...root.querySelectorAll('.wpy-card')], cur = root.querySelector('.wpy-card.on');
  if (!cur) return false;
  const r0 = cur.getBoundingClientRect(), x0 = r0.left + r0.width / 2, y0 = r0.top + r0.height / 2;
  let best = null, bd = Infinity;
  for (const c of cards) {
    if (c === cur) continue;
    const r = c.getBoundingClientRect(), x = r.left + r.width / 2 - x0, y = r.top + r.height / 2 - y0;
    const along = dx ? x * dx : y * dy, across = dx ? Math.abs(y) : Math.abs(x);
    if (along < 4) continue;
    const s = along + across * 2.5; if (s < bd) { bd = s; best = c; }
  }
  if (!best && dx < 0) best = cards[cards.indexOf(cur) - 1];
  if (best) { wpySelect(best.dataset.wid, false, true); return true; }
  cur.focus({ preventScroll: true });
  return false;
}
function wpyCustMove(ds, dop) {
  const id = wpySel(WPY.tab), si = clamp(WPY.cur[0] + ds, 0, ATT_SLOTS.length - 1), opts = wpyAttOpts(ATT_SLOTS[si][0]);
  const to = [si, clamp(ds ? Math.min(WPY.cur[1], opts.length - 1) : WPY.cur[1] + dop, 0, opts.length - 1)];
  if (to[0] === WPY.cur[0] && to[1] === WPY.cur[1]) { wpyFocus(); return false; }
  WPY.cur = to;
  AU.init(); AU.play('beep', 1);
  if (!wpyRoot().querySelector('#attPanel')) wpyDetail(id);
  wpyCurMark(); wpyAttPreview([ATT_SLOTS[si][0], opts[WPY.cur[1]]]); wpyFocus();
  return true;
}
/* arrows, WASD and the d-pad (the frame sends the pad's arrows here first): cards in the grid, the part cursor while
   customizing, and past the grid's edge (or from a focused stage button, carried tile or action) the frame's
   spatial move, so a gamepad reaches every button on the screen */
function wpyArrow(dx, dy) {
  const a = document.activeElement, root = wpyRoot();
  const inside = a && a !== document.body && root.contains(a), card = inside && a.closest('.wpy-card');
  if (WPY.view === 'cust' && (!inside || card || a.closest('.att-b'))) {
    if (wpyCustMove(dy, dx)) return true;
    if (!dy) { AU.init(); AU.play('beep', 0); return true; } // the row's end
  } else if (!inside || card) {
    if (wpyMove(dx, dy)) return true;
  } else if (WPY.view === 'cust' && dy) { // entering the editor from a button above or below it lands on its cursor
    const ed = root.querySelector('#attPanel .att-b') && root.querySelector('#attPanel'), r = a.getBoundingClientRect(), e = ed && ed.getBoundingClientRect();
    if (e && (dy > 0 ? r.bottom <= e.top + 2 : r.top >= e.bottom - 2)) { a.blur(); wpyFocus(); AU.init(); AU.play('beep', 0); return true; }
  }
  const from = document.activeElement;
  TERM.navMove(dx, dy);
  if (document.activeElement === from) { AU.init(); AU.play('beep', 0); } // nothing that way
  return true;
}
function wpyCustPick() { const id = wpySel(WPY.tab), s = ATT_SLOTS[WPY.cur[0]][0]; wpyFit(id, s, wpyAttOpts(s)[WPY.cur[1]]); }
/* keys the frame passes to the screen first (Q/E tabs, Z/C categories, T terminals, Tab compare, Esc and digits stay with the frame) */
function weaponryKey(e) {
  if (!wpyRoot()) return false;
  if (WPY.kits) { // the drawer: Esc (back) or P closes it, the frame's arrows move between presets
    if (e.code === 'KeyP' && !e.repeat) { wpyKitsOpen(false); wpyFocus(); return true; }
    return false;
  }
  const cust = WPY.view === 'cust', k = e.code;
  switch (k) {
    case 'ArrowLeft': case 'KeyA': return wpyArrow(-1, 0);
    case 'ArrowRight': case 'KeyD': return wpyArrow(1, 0);
    case 'ArrowUp': case 'KeyW': return wpyArrow(0, -1);
    case 'ArrowDown': case 'KeyS': return wpyArrow(0, 1);
    case 'Enter': case 'Space': case 'NumpadEnter': {
      const a = document.activeElement, card = a && a.closest && a.closest('.wpy-card');
      if (a && a.tagName === 'BUTTON' && !card && $('tBody').contains(a)) return false; // a focused button: the browser presses it
      if (e.repeat) return true;
      if (cust) wpyCustPick();
      else { if (card) wpySelect(card.dataset.wid, true); wpyEquipSel(); }
      return true;
    }
    case 'KeyX': { const id = wpySel(WPY.tab); if (isUnlocked(id)) return false; if (!e.repeat) goalPin(id); return true; }
    case 'KeyR': if (!e.repeat) wpyCycle(e.shiftKey ? -1 : 1); return true;
    case 'KeyF': if (!e.repeat) wpyCustToggle(); return true;
    case 'KeyP': if (!e.repeat) { AU.init(); AU.play('beep', 2); wpyKitsOpen(true); } return true;
    case 'KeyG': if (!e.repeat) wpyTest(); return true;
  }
  return false;
}
function weaponryCompare() { // Tab: the frame toggles #shipTerm.t-compare; redraw the stats with deltas and time to kill
  if (WPY.view === 'cust') { WPY.view = 'stats'; $('wpyAct').innerHTML = wpyActHtml(wpySel(WPY.tab)); }
  wpyDetail(wpySel(WPY.tab)); wpyFocus(); MTIP.prepare();
}
/* leaving the screen: the old Loadout section (still built for the Loadout terminal) catches up with what changed here */
function weaponryLeave() {
  cancelAnimationFrame(WPY.solT); WPY.solT = 0; WPY.solDrag = false; WPY.kits = false;
  if (!WPY.dirty) return;
  WPY.dirty = false; WPY.fresh = null;
  const lg = $('termLegacy'), old = lg && lg.querySelector('[data-lg="loadout"]');
  if (!old || typeof legacyBriefParts !== 'function') return;
  wpyRoot()?.remove(); // its ids (#attPanel, #compareKit…) would shadow the old section's
  try { // rebuilt rather than re-bound: unlock padlocks, trims, attachments and the stratagem tray all follow the save
    const tmp = document.createElement('div'); tmp.innerHTML = legacyBriefParts(isRookie()).loadout;
    old.replaceWith(tmp.firstElementChild);
    bindLoadout(); bindSetup();
  } catch (err) { console.error(err); }
}

/* ---------- binding (one delegated handler on the root; parts of the body are redrawn in place) ---------- */
function wpyBind() {
  const root = wpyRoot(); if (!root) return;
  root.onclick = e => {
    const t = e.target;
    const card = t.closest('.wpy-card');
    if (card) { // a keyboard or gamepad press (detail 0) on the picked card equips it; a mouse click picks
      if (e.detail === 0 && card.dataset.wid === wpySel(WPY.tab)) wpyEquipSel(); else wpySelect(card.dataset.wid);
      return;
    }
    const cfg = t.closest('[data-cfg]'); if (cfg) { const id = wpySel(WPY.tab); if (cfgSwitch(id, +cfg.dataset.cfg)) { saveGame(); AU.init(); AU.play('equip'); wpyCfgShown(id); } return; }
    const cr = t.closest('[data-carry]'); if (cr) { wpyCarryGo(cr.dataset.carry); return; }
    const tz = t.closest('[data-tz]'); if (tz) { wpySelect(tz.dataset.tz, false, true); return; }
    const tr = t.closest('[data-trim]'); if (tr) { wpyTrim(tr.dataset.trim); return; }
    const att = t.closest('#attPanel [data-att]'); if (att) { WPY.cur = [ATT_SLOTS.findIndex(([s]) => s === att.dataset.slot), wpyAttOpts(att.dataset.slot).indexOf(att.dataset.att)]; wpyFit(wpySel(WPY.tab), att.dataset.slot, att.dataset.att); return; }
    const b = t.closest('button'); if (!b) return;
    if (b.id === 'wpyEquip') wpyEquipSel();
    else if (b.id === 'wpyCust') wpyCustToggle();
    else if (b.id === 'presetKit') { AU.init(); AU.play('beep', 2); wpyKitsOpen(!WPY.kits); }
    else if (b.id === 'practiceKit') wpyTest();
    else if (b.id === 'compareKit') { AU.init(); AU.play('beep', 1); compareGear(); }
    else if (b.id === 'kitClose') { wpyKitsOpen(false); wpyFocus(); }
  };
  root.addEventListener('focusin', e => { // the gamepad d-pad (the frame's navMove) moves focus: a focused card is picked, a focused part is the cursor
    if (WPY.quiet || performance.now() - (WPY.ptr || 0) < 600) return; // our own focus moves, and mouse presses (the click handles those)
    const t = e.target, card = t.closest && t.closest('.wpy-card'), ab = t.closest && t.closest('#attPanel .att-b');
    if (card && card.dataset.wid !== wpySel(WPY.tab)) wpySelect(card.dataset.wid, true); // navMove has beeped
    else if (ab && WPY.view === 'cust') {
      const si = ATT_SLOTS.findIndex(([sl]) => sl === ab.dataset.slot), oi = wpyAttOpts(ab.dataset.slot).indexOf(ab.dataset.att);
      if (si >= 0 && oi >= 0 && (si !== WPY.cur[0] || oi !== WPY.cur[1])) { WPY.cur = [si, oi]; wpyCurMark(); wpyAttPreview([ab.dataset.slot, ab.dataset.att]); }
    }
  }); // the root is new on every bind, so listeners don't pile up
  root.addEventListener('pointerdown', () => { WPY.ptr = performance.now(); }, true);
  root.ondblclick = e => { const card = e.target.closest('.wpy-card'); if (card) { wpySelect(card.dataset.wid, true); wpyEquipSel(); } };
  root.onmouseover = e => { // previewing a part shows its numbers
    const b = e.target.closest('#attPanel [data-att]'); if (!b || b.classList.contains('hov')) return;
    wpyAttPreview([b.dataset.slot, b.dataset.att]);
  };
  root.onmouseout = e => { const p = root.querySelector('#attPanel'); if (p && p.contains(e.target) && !p.contains(e.relatedTarget)) wpyAttPreview(null); };
  // drag the stage to turn the weapon (it settles back) or the soldier (smoothly, one atlas angle per 14 px)
  const stage = $('wpyStage');
  WPY.solDrag = false; // a rebuild in the middle of a drag drops it
  stage.onpointerdown = e => {
    if (e.button !== 0 || e.target.closest('button')) return;
    const x0 = e.clientX, y0 = e.clientY, f0 = WPY.solF, tilt = () => stage.querySelector('.wpy-tilt');
    stage.setPointerCapture(e.pointerId); stage.classList.add('drag'); WPY.solDrag = true;
    stage.onpointermove = m => {
      if (stage.querySelector('.wpy-sol')) { WPY.solF = f0 - (m.clientX - x0) / 14; wpySolDraw(); return; }
      const t = tilt(); if (!t) return;
      t.style.setProperty('--ry', clamp((m.clientX - x0) * 0.35, -42, 42) + 'deg');
      t.style.setProperty('--rx', clamp((y0 - m.clientY) * 0.25, -16, 16) + 'deg');
    };
    stage.onpointerup = stage.onpointercancel = stage.onlostpointercapture = () => {
      stage.onpointermove = null; stage.classList.remove('drag'); WPY.solDrag = false;
      const t = tilt(); if (t) { t.style.setProperty('--ry', '0deg'); t.style.setProperty('--rx', '0deg'); }
    };
  };
  $('kitStore').onsubmit = e => {
    e.preventDefault();
    const name = $('kitName').value.trim(), k = currentKit(name);
    const idx = SAVE.kits.findIndex(v => v.name.toLowerCase() === name.toLowerCase());
    const err = !name ? 'Enter a name' : kitProblem(k) || (idx < 0 && SAVE.kits.length >= 6 ? 'Six presets saved. Delete one first.' : '');
    if (err) { $('kitNote').textContent = err; AU.init(); AU.play('err'); return; }
    SAVE.kits[idx < 0 ? SAVE.kits.length : idx] = k;
    saveGame(); AU.init(); AU.play('done');
    $('kitNote').textContent = saveFailed ? 'Session only · storage unavailable' : 'Saved ' + name;
    $('kitName').value = ''; wpyKitsDraw();
  };
  $('kitName').onkeydown = e => { if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); wpyKitsOpen(false); wpyFocus(); } };
  if (WPY.kits) wpyKitsDraw();
  wpyStageAfter();
}

TERM.add('weaponry', {
  title: 'WEAPONRY', short: 'ARMORY', order: 20, glyph: WPY_GLYPH,
  tabs: () => goalTabs('weaponry', WPY_TABS),
  sub: tab => wpySub(tab),
  cats: tab => wpyRoster(tab).map(c => [c.id, c.name]),
  render: tab => weaponryHtml(tab),
  bind: () => { wpyBind(); goalLook('weaponry', WPY.tab); },
  leave: () => weaponryLeave(),
  onKey: e => weaponryKey(e),
  onCat: cat => { const c = wpyRoster(WPY.tab).find(x => x.id === cat); if (c) wpySelect(c.ids.includes(wpySel(WPY.tab)) ? wpySel(WPY.tab) : c.ids.find(wpyEquipped) || c.ids[0], true, true); },
  compare: () => true,
  onCompare: () => weaponryCompare(),
  hints: tab => tab === 'primary' ? [['R', 'Cycle config'], ['F', 'Customize'], ['G', 'Test fire']] : tab === 'armour' ? [['R', 'Cycle trim'], ['P', 'Presets']] : tab === 'melee' ? [['P', 'Presets']] : [['G', 'Test fire'], ['P', 'Presets']],
  select: tab => isUnlocked(wpySel(tab)) ? 'Equip' : 'Unlock',
  back: () => {
    if (WPY.kits) { wpyKitsOpen(false); wpyFocus(); return true; }
    if (WPY.view === 'cust') { wpyCustToggle(false); return true; }
    return false;
  },
});
