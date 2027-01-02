/* ===================== Armory: one grid of everything on the tab, the picked item big beside it =====================
   Registered with TERM (10d-term.js); the tabs are the frame's. Left: #wpyGrid, one card per item (art, name; a green check
   on what you carry, the price on what is locked). Right: #wpyStage (render, or the painted soldier turning on the
   ARMOUR tab with its trim dots; TEST FIRE opens the training range of 12-gear) and #wpyInfo (name, stat bars, CUSTOMIZE,
   EQUIP / UNLOCK). CUSTOMIZE (owned primaries) swaps #wpyInfo for the attachments of 04g: a click fits a part, a click on
   the fitted one takes it off, hovering or focusing one shows on the render and the bars what it would do.
   A click or an arrow picks a card; a second click, a double-click, Enter or the button equips it (or buys it when locked).
   Every bar runs "longer is better" and carries no number; WPY_SAY holds the only other words, at most four per item.
   Saves: SAVE.primary, sidearm, melee, nade, armour, trim, unlocked, samples; SAVE.wpn[id].a = the fitted parts. */
const WPY_TABS = [['primary', 'PRIMARY'], ['secondary', 'SIDEARM'], ['melee', 'MELEE'], ['throwable', 'THROWABLE'], ['armour', 'ARMOUR']];
/* throwable numbers as nadeBlast (04-entities) and the throw (fuse) use them; a logic test keeps them in step */
const WPY_NADE = { frag: { dmg: 260, r: 110, fuse: 1.6, dur: 0 }, contact: { dmg: 210, r: 78, fuse: 0, dur: 0 },
  firebrand: { dmg: 70, r: 85, fuse: 1.1, dur: 8 }, stunnade: { dmg: 0, r: 150, fuse: 1.1, dur: 4 }, smokecan: { dmg: 0, r: 115, fuse: 1.1, dur: 12 } };
/* what the bars can't show and you can't choose or play without: armour passives by id, and gear with a control of its own */
const WPY_SAY = {
  quiet: 'HARDER TO SPOT', hands: 'FASTER RELOADS', medkit: '+2 STIMS', bandolier: '+2 GRENADES', lining: 'HALF BLAST DAMAGE', scavenge: 'KILLS DROP AMMO',
  ghost: 'VANISH AFTER TAKEDOWNS', reach: 'THROW FARTHER', oath: 'SURVIVE ONE DEADLY HIT', brace: 'TOUGHER STANDING STILL', reactive: 'BIG HITS BURN ENEMIES',
  needle: () => controlLabel('KeyR') + ' DETONATES DARTS', maul: () => 'HOLD ' + controlLabel('KeyV') + ' TO CHARGE', hatchet: () => 'HOLD ' + controlLabel('KeyV') + ' TO THROW',
};
/* what a throwable's lasting effect is called on its bar */
const WPY_FX = { firebrand: 'FIRE', stunnade: 'STUN', smokecan: 'SMOKE', sinkhole: 'PULL', thermite: 'BURN', choir: 'LURE' };
const WPY = { tab: 'primary', sel: {}, view: 'stats', solF: 0, solT: 0 }; // sel: the card picked on each tab; view: stats or cust

/* ---------- roster ---------- */
function wpyItems(tab) {
  if (tab === 'armour') return ['light', 'medium', 'heavy'].flatMap(wt => ARMOURS.filter(a => a.wt === wt).map(a => a.id));
  return tab === 'primary' ? PRIMARIES : tab === 'secondary' ? SIDEARMS : tab === 'melee' ? Object.keys(MELEE) : Object.keys(THROWABLES);
}
/* the SAVE field an item is equipped through */
function wpyKind(id) { return PRIMARIES.includes(id) ? 'primary' : SIDEARMS.includes(id) ? 'sidearm' : MELEE[id] ? 'melee' : ARMOUR_BY_ID[id] ? 'armour' : 'nade'; }
function wpyOn(kind) { // what you carry in that slot right now
  return kind === 'primary' ? primaryId() : kind === 'sidearm' ? sidearmId() : kind === 'melee' ? meleeId() : kind === 'armour' ? armourId() : nadeId();
}
const wpyEquipped = id => wpyOn(wpyKind(id)) === id;
const wpyName = id => (WEAPONS[id] || MELEE[id] || THROWABLES[id] || ARMOUR_BY_ID[id]).name.replace(/^[A-Z]+-\d+ /, '').toUpperCase(); // without the model number
function wpySay(id) { const s = WPY_SAY[ARMOUR_BY_ID[id] ? ARMOUR_BY_ID[id].pas : id]; return typeof s === 'function' ? s() : s || ''; }
function wpySel(tab) { // the card picked on a tab: kept between visits, starts on what you carry
  const items = wpyItems(tab);
  if (!items.includes(WPY.sel[tab])) WPY.sel[tab] = items.find(wpyEquipped) || items[0];
  return WPY.sel[tab];
}
const wpyCanFit = id => wpyKind(id) === 'primary' && isUnlocked(id);

/* ---------- stat bars: { k key, n label, v the real number, f bar 0..1, longer is better } ---------- */
function wpyNadeCarry(k) { return 4 + Math.min(2, moduleLvl('armory')) + (hasPerk('nade') ? 1 : 0) + (armourHas('bandolier') ? 2 : 0) + (THROWABLES[k].extra || 0); }
function wpyStats(id) {
  const kind = wpyKind(id);
  if (kind === 'armour') {
    const w = ARMOUR_WT[ARMOUR_BY_ID[id].wt];
    return [{ k: 'arm', n: 'ARMOUR', v: w.dmg, f: (1.5 - w.dmg) / 0.9 }, { k: 'spd', n: 'SPEED', v: w.spd, f: (w.spd - 0.7) / 0.5 }, { k: 'stam', n: 'STAMINA', v: w.stam, f: w.stam / 1.5 }];
  }
  if (kind === 'nade') {
    const N = WPY_NADE[id], r = N.r * (hasModule('armory', 3) ? 1.3 : 1), n = wpyNadeCarry(id);
    const R = [{ k: 'dmg', n: 'DAMAGE', v: N.dmg, f: Math.sqrt(N.dmg / 800) }, { k: 'rad', n: 'AREA', v: r, f: r / 222 }, { k: 'carry', n: 'CARRIED', v: n, f: n / 12 }];
    if (N.dur) R.push({ k: 'dur', n: WPY_FX[id] || 'EFFECT', v: N.dur, f: N.dur / 12 });
    return R;
  }
  if (kind === 'melee') {
    const m = MELEE[id], rate = 60 / m.cd;
    return [{ k: 'dmg', n: 'DAMAGE', v: m.dmg, f: m.dmg / 120 }, { k: 'pen', n: 'PIERCING', v: m.pen, f: m.pen / 3 }, { k: 'rate', n: 'SPEED', v: rate, f: rate / 220 },
      { k: 'reach', n: 'REACH', v: m.range, f: m.range / 48 }, { k: 'knock', n: 'KNOCKBACK', v: m.knock, f: m.knock / 700 }];
  }
  return wpyGunBars(attDef(id)).filter(s => WPY_BARS.includes(s.k));
}
const WPY_BARS = ['dmg', 'pen', 'rate', 'cap', 'rng'];                               // choosing a gun
const WPY_ATT_BARS = ['dmg', 'rate', 'cap', 'rel', 'rng', 'acc', 'quiet', 'light']; // fitting parts: everything a part can change
function wpyGunBars(d) {
  const shot = d.dmg * (d.pellets || 1), rpm = shotRate(d), rel = kitReload(d.side ? '' : primaryId(), d), part = k => (d.att || []).reduce((n, a) => n * (ATTACH[a][k] || 1), 1), seen = baseNoise(d) * part('night');
  return [
    { k: 'dmg', n: 'DAMAGE', v: shot, f: Math.sqrt(shot / 300) }, { k: 'pen', n: 'PIERCING', v: d.pen, f: d.pen == null ? 1 : d.pen / 3 }, { k: 'rate', n: 'FIRE RATE', v: rpm, f: Math.sqrt(rpm / 1200) },
    { k: 'cap', n: 'MAGAZINE', v: d.mag, f: d.mag / 50 }, { k: 'rel', n: 'RELOAD', v: rel, f: 1 - rel / 3.2 }, { k: 'rng', n: 'RANGE', v: d.range / 10, f: d.range / 1000 },
    { k: 'acc', n: 'ACCURACY', v: d.spread, f: 1 - Math.sqrt(d.spread / 0.55) * 0.85 - d.recoil * 0.03 }, { k: 'quiet', n: 'STEALTH', v: seen, f: 1 - seen / 560 }, { k: 'light', n: 'LIGHT', v: part('light'), f: part('light') / 2 },
  ];
}
function wpyBar(s, b) { // b: the row to compare with (a part being previewed): what it gains is green, what it costs is red
  const p = f => clamp(f, s.v || b && b.v ? 0.03 : 0, 1) * 100, x = p(s.f), y = b ? p(b.f) : x, lo = Math.min(x, y);
  const word = Math.abs(x - y) < 0.5 ? '' : x > y ? ', better' : ', worse';
  return '<div class="wpy-bar" data-stat="' + s.k + '" role="img" aria-label="' + s.n + ' ' + Math.round(x) + ' of 100' + word + '"><span>' + s.n + '</span><i><u style="width:' + lo.toFixed(1) + '%"></u>' +
    (word ? '<s class="' + (x > y ? 'up' : 'dn') + '" style="left:' + lo.toFixed(1) + '%;width:' + Math.abs(x - y).toFixed(1) + '%"></s>' : '') + '</i></div>';
}

/* ---------- html ---------- */
function wpyArt(id, size, locked, att) {
  const a = ARMOUR_BY_ID[id];
  return a ? '<span class="wpy-arm" style="--ac:' + armourTrim(a) + '">' + armourArtHtml(a) + '</span>' : getWeaponRender(id, { size, locked, att: att || [] });
}
function wpyPrice(id) {
  const c = UNLOCK_COST[id] || { c: 0, r: 0 }, h = SAVE.samples, one = (n, k, g) => (n ? '<span' + (h[k] < n ? ' class="short"' : '') + '>' + TERM.glyph(g) + n + '</span>' : '');
  return '<span class="wpy-price">' + one(c.c, 'c', 'sample-c') + one(c.r, 'r', 'sample-r') + '</span>';
}
const wpyMark = id => (!isUnlocked(id) ? wpyPrice(id) : wpyEquipped(id) ? '<span class="wpy-eq">' + TERM.CHECK + '</span>' : '');
const wpyLabel = id => wpyName(id) + (!isUnlocked(id) ? ', locked' : wpyEquipped(id) ? ', equipped' : '');
function wpyCardHtml(id) {
  const on = id === wpySel(WPY.tab);
  return '<button class="wpy-card' + (on ? ' on' : '') + (wpyEquipped(id) ? ' eq' : '') + (isUnlocked(id) ? '' : ' locked') + '" data-wid="' + id + '" data-nav data-ring="off" role="option" aria-selected="' + on + '" aria-label="' + wpyLabel(id) + '">' +
    '<span class="wpy-art">' + wpyArt(id, 'card', false) + '</span><b>' + wpyName(id) + '</b><span class="wpy-tag">' + wpyMark(id) + '</span></button>';
}
function wpyStageHtml(id) {
  const kind = wpyKind(id), own = isUnlocked(id), a = ARMOUR_BY_ID[id];
  return '<div class="wpy-model">' + (a ? '<canvas class="wpy-sol" aria-hidden="true"></canvas>' + wpyArt(id, 'stage') : wpyArt(id, 'stage', false, kind === 'primary' ? attEquipped(id) : [])) + '</div>' +
    (a && own ? '<div class="wpy-trims" role="radiogroup" aria-label="Trim colour">' + Object.keys(SUIT_TRIMS).filter(k => trimAllowed(SAVE, k)).map(k =>
      '<button data-trim="' + k + '" data-nav data-ring="off" role="radio" aria-checked="' + (SAVE.trim === k) + '" aria-label="' + SUIT_TRIMS[k].label + '" class="' + (SAVE.trim === k ? 'on' : '') + '" style="--sw:' + armourTrim(a, k) + '"></button>').join('') + '</div>' : '') +
    (own && (kind === 'primary' || kind === 'sidearm' || kind === 'nade') ? '<button class="wpy-test" id="practiceKit" data-nav data-ring="off">TEST FIRE</button>' : '');
}
function wpyInfoHtml(id) {
  if (WPY.view === 'cust') return wpyCustHtml(id);
  const own = isUnlocked(id), eq = own && wpyEquipped(id), say = wpySay(id);
  return '<div class="wpy-what"><h2>' + wpyName(id) + (say ? '<small>' + say + '</small>' : '') + '</h2><div class="wpy-bars">' + wpyStats(id).map(s => wpyBar(s)).join('') + '</div></div><div class="wpy-act" id="wpyAct">' +
    (wpyCanFit(id) ? '<button class="t-btn" id="wpyCust" data-nav data-ring="off"><b>CUSTOMIZE</b></button>' : '') +
    (eq ? '<div class="wpy-on" id="wpyEquip">' + TERM.CHECK + 'EQUIPPED</div>'
      : '<button class="t-btn amber' + (own || TERM.afford(UNLOCK_COST[id]) ? '' : ' poor') + '" id="wpyEquip" data-nav data-ring="off"><b>' + (own ? 'EQUIP' : 'UNLOCK') + '</b>' + (own ? '' : wpyPrice(id)) + '</button>') + '</div>';
}
function wpyCustHtml(id) {
  const need = Object.keys(ATTACH).some(a => attFits(id, a) && !attUnlocked(id, a)); // the gun's level matters only while parts wait for it
  return '<div class="wpy-cust"><h2>' + wpyName(id) + (need ? '<small>LV ' + wpnLevel(id) + '</small>' : '') + '<button class="t-btn" id="wpyCust" data-nav data-ring="off"><b>DONE</b></button></h2>' +
    attPanelHtml(id) + '<div class="wpy-bars two" id="wpyAttBars">' + wpyAttBars(id) + '</div></div>';
}
const wpyWith = (id, part) => (part ? attEquipped(id).filter(a => ATTACH[a].slot !== ATTACH[part].slot).concat(part) : attEquipped(id)); // the parts with this one fitted
function wpyAttBars(id, part) {
  const rows = ids => wpyGunBars(attApply(WEAPONS[id], ids)), now = rows(attEquipped(id)), then = rows(wpyWith(id, part));
  return WPY_ATT_BARS.map(k => wpyBar(then.find(s => s.k === k), now.find(s => s.k === k))).join('');
}
function weaponryHtml(tab) {
  WPY.tab = tab || WPY.tab;
  const id = wpySel(WPY.tab);
  if (WPY.view === 'cust' && !wpyCanFit(id)) WPY.view = 'stats';
  return '<div class="t-view wpy" data-tab="' + WPY.tab + '"><div class="t-scroll wpy-l"><div class="wpy-grid" id="wpyGrid" role="listbox" aria-label="' + WPY_TABS.find(t => t[0] === WPY.tab)[1] + '">' + wpyItems(WPY.tab).map(wpyCardHtml).join('') + '</div></div>' +
    '<section class="wpy-r' + (WPY.view === 'cust' ? ' cust' : '') + '"><div class="wpy-stage" id="wpyStage" data-wid="' + id + '">' + wpyStageHtml(id) + '</div><div class="wpy-info" id="wpyInfo">' + wpyInfoHtml(id) + '</div></section></div>';
}

/* ---------- armour: the painted soldier (07f atlases) turning on the stand ---------- */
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
  const f = WPY.solF, fi = Math.round(f), frame = ((fi % 32) + 32) % 32, k = h / 60;
  const g = cv.getContext('2d');
  g.clearRect(0, 0, w, h);
  const a0 = f / 32 * TAU; // turns about the middle of body and cape together
  g.save(); g.translate(w / 2 + Math.cos(a0) * 9 * k, h / 2 + Math.sin(a0) * 9 * k); g.scale(k, k); g.rotate((f - fi) / 32 * TAU);
  wpySolCell(g, 'cape2-2', frame); sol2TrimDraw(g, 'cape2-2', frame, col);
  { const L = sol2A('legs-walk'); if (L && pimg('legs-walk')) { const nA = L.angles || 16, ai = Math.round(frame * nA / 32) % nA; g.save(); g.rotate((frame / 32 - ai / nA) * TAU); wpySolCell(g, 'legs-walk', ai); g.restore(); } } // standing legs (frame 0 of the walk cycle)
  wpySolCell(g, name, frame); sol2TrimDraw(g, name, frame, col); gearRun('body2d', g, frame, col, id); // gear packs (02c)
  wpySolCell(g, 'gun-' + gun, frame); // the gun is depth-tested against the body in the bake and goes on top
  g.restore();
  cv.classList.add('on'); cv.nextElementSibling?.remove(); // the emblem that stood in while the images loaded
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
    if (!document.querySelector('#wpyStage .wpy-sol')) { WPY.solT = 0; return; }
    WPY.solF = (WPY.solF + Math.min(0.1, (now - last) / 1000) * WPY_SOL_SPIN) % 32; last = now;
    wpySolDraw();
    WPY.solT = requestAnimationFrame(tick);
  };
  wpySolDraw();
  WPY.solT = requestAnimationFrame(tick);
}

/* ---------- updates in place: the cards are patched, never rebuilt, so clicks, hover and scroll stay put ---------- */
const wpyRoot = () => document.querySelector('#tBody .wpy');
function weaponryRefresh() {
  const root = wpyRoot(); if (!root) return;
  const id = wpySel(WPY.tab), stage = $('wpyStage');
  if (WPY.view === 'cust' && !wpyCanFit(id)) WPY.view = 'stats';
  for (const b of root.querySelectorAll('.wpy-card')) {
    const w = b.dataset.wid;
    b.classList.toggle('on', w === id); b.setAttribute('aria-selected', w === id); b.setAttribute('aria-label', wpyLabel(w));
    b.classList.toggle('eq', wpyEquipped(w)); b.classList.toggle('locked', !isUnlocked(w));
    b.querySelector('.wpy-tag').innerHTML = wpyMark(w);
    if (ARMOUR_BY_ID[w]) b.querySelector('.wpy-arm').style.setProperty('--ac', armourTrim(ARMOUR_BY_ID[w]));
  }
  TERM.keepFocus(() => {
    stage.innerHTML = wpyStageHtml(id);
    stage.classList.toggle('swap', stage.dataset.wid !== id); stage.dataset.wid = id;
    root.querySelector('.wpy-r').classList.toggle('cust', WPY.view === 'cust');
    $('wpyInfo').innerHTML = wpyInfoHtml(id);
  });
  if (ARMOUR_BY_ID[id]) wpySolLoop();
}
function wpyPreview(part) { // the render and the bars as they would be with this part (null: as fitted)
  const id = wpySel(WPY.tab), box = $('wpyAttBars'); if (attEquipped(id).includes(part)) part = null;
  if (!box || WPY.part === part) return;
  WPY.part = part;
  box.innerHTML = wpyAttBars(id, part);
  document.querySelector('#wpyStage .wpy-model').innerHTML = wpyArt(id, 'stage', false, wpyWith(id, part));
}

/* ---------- actions ---------- */
function wpySelect(id) {
  if (!id || id === wpySel(WPY.tab)) return;
  WPY.sel[WPY.tab] = id; AU.init(); AU.play('beep', 1);
  weaponryRefresh();
}
function wpyEquipSel() {
  const id = wpySel(WPY.tab), kind = wpyKind(id); AU.init();
  if (!isUnlocked(id)) {
    if (!TERM.spend(UNLOCK_COST[id], $('wpyEquip'))) return;
    SAVE.unlocked.push(id); saveGame(); AU.play('pickup');
  } else {
    if (wpyEquipped(id)) return;
    SAVE[kind] = id; saveGame(); AU.play({ primary: 'reload', sidearm: 'equip', melee: 'swing', armour: 'reload' }[kind] || 'nade');
  }
  weaponryRefresh(); TERM.flash(document.querySelector('.wpy-card.on .wpy-tag > *'), true);
}
function wpyTrim(k) {
  if (!trimAllowed(SAVE, k) || SAVE.trim === k) return;
  SAVE.trim = k; saveGame(); AU.init(); AU.play('equip');
  weaponryRefresh();
}
function wpyCustToggle() {
  WPY.view = WPY.view === 'cust' ? 'stats' : 'cust'; WPY.part = null;
  AU.init(); AU.play('beep', 1);
  weaponryRefresh();
}
function wpyFit(part, el) {
  const id = wpySel(WPY.tab), on = attEquipped(id).includes(part); AU.init();
  if (!attUnlocked(id, part)) { TERM.shake(el); AU.play('err'); return; }
  attSet(id, ATTACH[part].slot, on ? null : part); saveGame(); AU.play('equip'); WPY.part = null;
  weaponryRefresh();
}
function wpyTest() {
  const id = wpySel(WPY.tab);
  startRange(0);
  if (!G.range) return;
  if (wpyKind(id) === 'nade') { G.range.nade = id; G.player.nades = maxNades(); }
  else if (G.range.weapon !== id) { G.range.weapon = id; startRange(0); }
}
const WPY_ARROWS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
function weaponryKey(e) { // arrows pick the card they land on; Enter on the picked card equips it. Everything else is the frame's
  const root = wpyRoot(); if (!root) return false;
  const go = WPY_ARROWS[e.code];
  if (go) {
    const a = document.activeElement;
    if (!root.contains(a)) TERM.focusItem(root.querySelector('.wpy-card.on')); // the first arrow starts from the picked card
    TERM.navMove(go[0], go[1]);
    const c = document.activeElement.closest('.wpy-card'); if (c) wpySelect(c.dataset.wid);
    return true;
  }
  if (/^(Enter|NumpadEnter|Space)$/.test(e.code) && !root.contains(document.activeElement)) { if (!e.repeat) wpyEquipSel(); return true; }
  return false;
}
function wpyBind() {
  const root = wpyRoot(); if (!root) return;
  root.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.wid) { if (b.dataset.wid !== wpySel(WPY.tab)) wpySelect(b.dataset.wid); else if (!e.detail) wpyEquipSel(); } // detail 0 = Enter or the gamepad
    else if (b.dataset.trim) wpyTrim(b.dataset.trim);
    else if (b.dataset.att) wpyFit(b.dataset.att, b);
    else if (b.id === 'wpyEquip') wpyEquipSel();
    else if (b.id === 'wpyCust') wpyCustToggle();
    else if (b.id === 'practiceKit') wpyTest();
  };
  root.ondblclick = e => { const c = e.target.closest('.wpy-card'); if (c && isUnlocked(c.dataset.wid)) wpyEquipSel(); }; // a double-click never spends samples
  const part = e => { const b = e.target.closest('[data-att]'); wpyPreview(b ? b.dataset.att : null); };
  root.addEventListener('mouseover', part); root.addEventListener('focusin', part);
  if (WPY.tab === 'armour') wpySolLoop();
}

TERM.add('weaponry', {
  title: 'ARMORY', order: 30,
  alias: { armory: null },
  tabs: WPY_TABS,
  render: weaponryHtml,
  bind: wpyBind,
  leave: () => { cancelAnimationFrame(WPY.solT); WPY.solT = 0; },
  onKey: weaponryKey,
  back: () => { if (WPY.view !== 'cust') return false; wpyCustToggle(); return true; },
});
