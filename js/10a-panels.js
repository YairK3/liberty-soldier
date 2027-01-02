/* ===================== HUD panels: health, ammo and kit (bottom left), stratagems (top left) =====================
   Icons, numbers and bars only, never words: colour says the rest (orange = low, red = empty or too hot, yellow bar = reloading).
   panelWeapon(p, dt) and panelStrat(p, dt) are called by updateHUD (10-hud) every frame. Text goes through HUD.set, so the
   page is only touched when a value changes; one-off flashes use the Web Animations API (panelAnim), which needs no reflow.
   The soldier's weapon, the support weapons with their own rules (w2Panel), the walker, the rover and the mounted guns all fill
   the same slots: pnAmmo(number, spares, bar, class), and the tiles #nadeTxt, #stimTxt, #wPack (pnTile). */
const PANEL = { who: '', wid: '', hp: null, trail: 100, trailT: 0, nades: -1, stims: -1, rel: false };
const PANEL_CALM = matchMedia('(prefers-reduced-motion: reduce)');
function panelAnim(el, frames, ms) { if (el && el.animate && !PANEL_CALM.matches) el.animate(frames, { duration: ms, easing: 'ease-out' }); }
const pnNum = (n, cls) => '<b class="' + (cls || '') + '">' + n + '</b>';                                    // the big number: '', lowa, empty, chg, hot
const pnPct = (f, cls) => pnNum(Math.round(f * 100), cls) + '<small>%</small>';                             // heat, charge, fuel
const pnMags = n => '<em class="' + (n > 0 ? '' : 'z') + '">' + SMALL.mag + n + '</em>';                     // spare magazines, clips, sinks, tanks
const pnCount = (n, of) => n <= 0 ? 'empty' : n <= of ? 'lowa' : '';                                        // colour of a count, low from `of` down
const pnBar = (f, cls) => '<s class="' + (cls || '') + '"><u style="width:' + Math.round(clamp(f, 0, 1) * 100) + '%"></u></s>';
const pnTile = (glyph, n) => glyph + (typeof n === 'string' && n[0] === '<' ? n : n === '' ? '' : '<b>' + n + '</b>'); // a kit tile: glyph, then a count or a pnBar
function pnTileSet(id, html, cls) { HUD.set(id, 'html', html); HUD.set(id, 'cls', html ? 'it ' + (cls || '') : 'it hidden'); }
/* big = the number, line = what is left in reserve, f = the bar; the bar shows only with a class (rel, w2heat, w2chg...): a magazine is a number already */
function pnAmmo(big, line, f, cls) {
  HUD.set('roundTxt', 'html', big); HUD.set('magPips', 'html', line);
  HUD.set('ammoFill', 'width', (clamp(f, 0, 1) * 100).toFixed(1) + '%'); HUD.set('ammoBar', 'cls', 'w-bar ' + (cls || ''));
}
function pnGun(id, sil, box) { // the shape of what you hold
  HUD.set('wSil', 'html', '<svg viewBox="0 0 ' + (box || '64 20') + '">' + sil + '</svg>');
  if (PANEL.wid !== id) { PANEL.wid = id; panelAnim($('wSil'), [{ transform: 'translateX(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 160); }
}

/* the health row: v 0..100 = the bar, num = the number shown. Losses flash red; a trail follows late. */
function pnHealth(who, v, num, dt) {
  const P = PANEL;
  if (P.world !== G.world || (who === 'self' && G.player.dead !== P.dead)) { P.world = G.world; P.dead = G.player.dead; P.who = ''; } // a new drop starts clean
  if (P.who !== who || P.hp == null) { P.who = who; P.hp = P.trail = v; P.trailT = 0; }
  if (v >= P.trail) { P.trail = v; P.trailT = 0; } else { P.trailT += dt; if (P.trailT > 0.45) P.trail = Math.max(v, P.trail - dt * 60); }
  const d = v - P.hp; P.hp = v;
  if (d < -0.5) panelAnim($('hpBar'), [{ boxShadow: '0 0 0 2px #ff4a32, 0 0 16px #ff4a32' }, { boxShadow: '0 0 0 0 #ff4a3200' }], 320);
  if (d < -7) panelAnim($('hpNum'), [{ transform: 'scale(1.3)', color: '#ff4a32' }, { transform: 'none' }], 260);
  HUD.set('hpFill', 'width', v.toFixed(1) + '%'); HUD.set('hpTrail', 'width', P.trail.toFixed(1) + '%'); HUD.set('hpNum', 'text', num);
}
/* a vehicle or mounted gun: its armour in the health row, the soldier inside as a tile */
function pnRide(who, v, p, dt) {
  const f = clamp(v.hp / v.maxHp * 100, 0, 100), ph = Math.ceil(clamp(p.hp, 0, 100));
  pnHealth(who, f, Math.ceil(v.hp), dt); pnDoll(p);
  HUD.set('wpn', 'cls', 'mech' + (f < 30 ? ' low' : '') + (v.driveHit || v.feedHit ? ' dmg' : ''));
  pnTileSet('nadeTxt', pnTile(P_HEART, ph), ph < 35 ? 'warn' : '');
  PANEL.nades = PANEL.stims = -1;
}
function pnDoll(p) { // shown only while something is wrong with him; an SVG: className is read-only
  let c = injDollCls(p); if (c === 'doll') c += ' off';
  if (HUD.dollCls !== c) { HUD.dollCls = c; $('doll').setAttribute('class', c); }
}
const P_HEART = '<svg class="sm" viewBox="0 0 16 16"><path d="M6 1.5h4v4.5h4.5v4H10v4.5H6V10H1.5V6H6z"/></svg>';
const P_ROCKET = '<svg class="sm" viewBox="0 0 16 16"><path d="M8 .8c2 1.700 2.700 3.600 2.700 5.700v4H5.300v-4C5.300 4.400 6 2.500 8 .8zM4.500 8v4.500L2.500 14v-3.500zM11.500 8v4.500l2 1.500v-3.500zM6.300 11.500h3.400L8 15.500z"/></svg>';
const P_CLOCK = '<svg class="sm" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1zm-.9 2.700v5l3.700 2.200.9-1.500-2.800-1.700v-4z"/></svg>';
const P_SHIELD = '<svg class="sm" viewBox="0 0 16 16"><path d="M8 .8l6 2v5c0 3.700-2.500 6.200-6 7.500-3.500-1.300-6-3.800-6-7.500v-5z"/></svg>';
const P_BOOST = '<svg class="sm" viewBox="0 0 16 16"><path d="M1 2l6 6-6 6V9.800L2.800 8 1 6.200zM8 2l6 6-6 6V9.800L9.800 8 8 6.200z"/></svg>';
const P_BURST = '<svg class="sm" viewBox="0 0 16 16"><path d="M8 0l1.700 4.600L14 2.500l-2.300 4.100L16 8l-4.300 1.400L14 13.500l-4.300-2.100L8 16l-1.700-4.600L2 13.500l2.300-4.100L0 8l4.300-1.400L2 2.500l4.300 2.100z"/></svg>';
function pnStims(p) { // pulses green when one would help
  const hurt = p.hp < 50 || p.bleed > 0 || injured('arm') || injured('leg');
  pnTileSet('stimTxt', pnTile(SMALL.stim, p.stims), p.stims <= 0 ? 'none' : hurt && p.healT <= 0 && !p.dead ? 'stm call' : 'stm');
  if (PANEL.stims > p.stims) panelAnim($('stimTxt'), [{ transform: 'scale(1.3)' }, { transform: 'none' }], 300);
  PANEL.stims = p.stims;
}
const pnReload = (p, d) => 1 - p.reloadT / (p.reloadMax || d.reload || 1);

function panelWeapon(p, dt) {
  if (p.emp) { emplacePanel(p, dt); return; }
  if (p.mech) { walkerPanel(p, dt); return; }
  if (p.car) { roverPanel(p, dt); return; }
  const w = curWeapon(), d = w.def, hp = clamp(p.hp, 0, 100);
  pnGun(w.id, WSIL[w.id]);
  if (d.hud) d.hud(p, w, d); else if (d.w2) w2Panel(p, w, d); else { // d.hud: gear kit weapons that draw their own count
    const rel = p.reloadT > 0;
    pnAmmo(pnNum(w.ammo, pnCount(w.ammo, d.mag > 1 ? d.mag * 0.25 : 0)), d.inf ? '' : pnMags(w.mags), rel ? pnReload(p, d) : 0, rel ? 'rel' : '');
    if (PANEL.rel && !rel && w.ammo >= d.mag) panelAnim($('roundTxt'), [{ transform: 'scale(1.18)', filter: 'brightness(1.8)' }, { transform: 'none', filter: 'none' }], 240);
    PANEL.rel = rel;
  }
  pnHealth('self', hp, Math.ceil(hp), dt); pnDoll(p);
  HUD.set('wpn', 'cls', p.dead ? 'dead' : (hp < 35 ? 'low' : hp < 60 ? 'hurt' : '') + (p.healT > 0 ? ' heal' : ''));
  const st = clamp(p.stam, 0, 1);
  HUD.set('stFill', 'width', (st * 100).toFixed(1) + '%'); HUD.set('stBar', 'cls', 'w-stam' + (p.windDown || st < 0.2 ? ' out' : st > 0.995 ? ' full' : ''));
  pnTileSet('nadeTxt', pnTile(SMALL.nade, p.nades), p.nades <= 0 ? 'none' : '');
  if (PANEL.nades > p.nades) panelAnim($('nadeTxt'), [{ transform: 'scale(1.3)' }, { transform: 'none' }], 300);
  PANEL.nades = p.nades;
  pnStims(p); packTile(p.pack);
}
function packTile(k) { // a count, or a bar for what recharges
  if (!k) { pnTileSet('wPack', ''); return; }
  const n = k.def.txt ? k.def.txt(k) // gear kit packs
    : k.id === 'jump' ? pnBar(k.cd > 0 ? 1 - k.cd / k.def.cd : 1, k.cd > 0 ? 'wait' : '')
    : k.id === 'supplypack' ? k.charges : k.id === 'dog' ? k.ammo : pnBar(k.sh / k.maxSh, k.sh <= 0 ? 'wait' : '');
  pnTileSet('wPack', pnTile('<svg class="sm" viewBox="0 0 48 48">' + ICON[k.id] + '</svg>', n), n === 0 ? 'pk none' : 'pk');
}

/* support weapons with their own rules (04e-weapons2): charge, one-shot tubes, stripper clips, heat */
function w2Panel(p, w, d) {
  PANEL.rel = false;
  const rel = p.reloadT > 0;
  if (d.w2 === 'charge') {
    if (w.cool > 0) pnAmmo(pnNum(Math.ceil(w.cool), 'hot'), '', 1 - w.cool / (w.coolMax || d.cool), 'w2cool');
    else pnAmmo(w.charge > 0 ? pnPct(Math.min(1, w.charge), w.over > 0 ? 'empty' : 'chg') : pnNum('\u221e'), '', w.charge, w.over > 0 ? 'w2ov' : 'w2chg');
  } else if (d.w2 === 'tube') {
    let spare = 0; for (const pd of G.pods) if (pd.kind === 'weapon' && pd.weap.id === 'tube' && d2(pd.x, pd.y, p.x, p.y) < 900 * 900) spare += 1 + (pd.stock || 0);
    const n = w.spent != null ? 0 : 1; pnAmmo(pnNum(n, n ? '' : 'empty'), pnMags(spare), 0, '');
  } else if (d.w2 === 'clip') pnAmmo(pnNum(w.ammo, w.needBolt && !rel ? 'empty' : pnCount(w.ammo, 3)), pnMags(w.mags), rel && w.plan ? (w.stage + pnReload(p, d)) / w.plan.length : 0, rel ? 'rel' : ''); // one bar for clip, clip, bolt
  else if (d.w2 === 'beam') {
    const h = w.heat || 0;
    pnAmmo(pnPct(h, w.vent > 0 || h > 0.75 ? 'empty' : h > 0.45 ? 'lowa' : ''), pnMags(w.mags), rel ? pnReload(p, d) : h, rel ? 'rel' : w.vent > 0 ? 'w2ov' : 'w2heat');
  }
}
function walkerPanel(p, dt) {
  const k = p.mech, K = walkerK(k);
  pnGun(K.id, WSIL[K.id] || WSIL.walker); pnRide('mech', k, p, dt);
  pnAmmo(pnNum(k.ammo, pnCount(k.ammo, K.ammo * 0.2)), '', 0, '');
  pnTileSet('stimTxt', K.rockets ? pnTile(P_ROCKET, k.rockets) : '', !k.rockets ? 'none' : k.salvoCd > 0 && k.salvoN <= 0 ? 'wait' : '');
  pnTileSet('wPack', '');
  if (K.hud) K.hud(k); // other walkers (05g-vehicles)
}
function roverPanel(p, dt) { // the roof gun's heat
  const c = p.car, K = roverK(c), hot = c.hot > 0;
  pnGun(K.sil || 'rover', WSIL[K.sil || 'rover']); pnRide('car', c, p, dt);
  pnAmmo(pnPct(hot ? 1 : c.heat, hot ? 'empty' : c.heat > 0.7 ? 'lowa' : ''), '', hot ? 1 : c.heat, hot ? 'w2ov' : 'w2heat');
  pnStims(p); pnTileSet('wPack', '');
  if (K.hud) K.hud(c); // the skiff (05g-vehicles)
}
function emplacePanel(p, dt) {
  const e = p.emp, d = e.d;
  pnGun(e.k, ICON[e.k] || '', '48 48'); pnRide('emp', e, p, dt);
  if (d.kind === 'cannon') pnAmmo(pnNum(e.ammo, pnCount(e.ammo, 3)), '', 1 - e.load / d.rate, e.load > 0 ? 'rel' : '');
  else pnAmmo(pnPct(e.heat, e.over || e.heat > 0.8 ? 'empty' : e.heat > 0.5 ? 'lowa' : ''), '', e.heat, e.over ? 'w2ov' : 'w2heat');
  pnStims(p); pnTileSet('wPack', pnTile(P_CLOCK, fmtTime(Math.max(0, Math.ceil(e.life)))), e.life < 20 ? 'warn' : ''); // when it falls apart
}

/* ---------- stratagems ----------
   One persistent row per stratagem (SROW), so ticking seconds only change text and a CSS variable and never restart an animation.
   Closed: icons. Open: icon and arrow code. Row states: ready, cool, out (no uses left), jam, away (extraction, not at the pad).
   While typing, rows that don't fit the code fold away; with a beacon in hand only that icon is left. */
const SROW = { key: '', rows: [], world: null, t: 0, open: null, input: null, ready: null, err: 0, bad: 0, ids: [] };
/* pure: which state a stratagem is in (tests/logic.mjs) */
function stratState(c, o) {
  if (c.kind === 'extract') return o.ready ? 'ready' : 'away';
  if (c.bonus ? !(o.bonus > 0) : c.uses && !(o.left > 0)) return 'out';
  if (o.jam) return 'jam';
  return o.cd > 0 ? 'cool' : o.ready ? 'ready' : 'cool';
}
/* pure: is the row shown for what has been typed (or is ready to throw) */
function stratShown(c, input, held) { return held ? held === c : !input || c.code.startsWith(input); }
function stratBuild(p) {
  const S = SROW, list = G.active.filter(callinVisible), had = S.world === G.world ? S.ids : null, box = $('callins');
  S.world = G.world; S.ids = list.map(c => c.id); S.rows.length = 0;
  const row = (cls, col, icon) => '<div class="ci' + cls + '" style="--c:' + col + '"><div class="ib"><svg viewBox="0 0 48 48">' + icon + '</svg><i class="sweep"></i><em class="cds"></em><b class="badge"></b></div><div class="sq"></div></div>';
  box.innerHTML = row(' info', CAT.supply[0], ICON.reinforce) + list.map(c => row('', CAT[c.cat][0], ICON[c.icon])).join('');
  box.className = list.length > 7 ? 'dn' : '';
  [...box.children].forEach((el, i) => S.rows.push({ c: i ? list[i - 1] : null, el, ib: el.firstChild, badge: el.querySelector('.badge'), cds: el.querySelector('.cds'), sq: el.querySelector('.sq'), v: {}, st: '' }));
  if (had) for (const r of S.rows) if (r.c && r.c.bonus && !had.includes(r.c.id)) stratPop(r);
}
function rowSet(r, k, val) {
  if (r.v[k] === val) return; r.v[k] = val;
  if (k === 'cls') r.el.className = val; else if (k === 'p') r.el.style.setProperty('--p', val); else if (k === 'sq') r.sq.innerHTML = val; else r[k].textContent = val;
}
function stratPop(r) { // the icon flares: a new reward, or ready after a long wait
  panelAnim(r.ib, [{ boxShadow: '0 0 0 0 #fff, 0 0 26px 6px ' + CAT[r.c.cat][0], filter: 'brightness(2.6)', transform: 'scale(1.22)' }, { boxShadow: '0 0 0 14px #ffffff00, 0 0 0 0 transparent', filter: 'none', transform: 'none' }], 620);
}
function panelStrat(p, dt) {
  const S = SROW, vis = CM.open || CM.ready;
  if (CM.err > S.err) S.bad = 0.9; S.err = CM.err; if (S.bad > 0) S.bad -= dt;
  S.t -= dt;
  if (S.t > 0 && CM.open === S.open && CM.input === S.input && CM.ready === S.ready) return;
  S.t = 0.1; S.open = CM.open; S.input = CM.input; S.ready = CM.ready;
  let key = HUD.ver; for (const c of G.active) if (callinVisible(c)) key += '|' + c.id;
  if (key !== S.key || S.world !== G.world) { S.key = key; stratBuild(p); }
  const why = jamReason(), typing = CM.open ? CM.input : '', held = CM.ready;
  { // reinforcements; while you are down, the seconds until the next drop
    const r = S.rows[0];
    rowSet(r, 'badge', G.departed ? 0 : G.lives == null ? '\u221e' : G.lives);
    rowSet(r, 'cds', p.dead && G.result == null ? Math.max(0, Math.ceil(p.respawnT)) : '');
    rowSet(r, 'cls', 'ci info' + (G.departed || G.lives <= 0 ? ' final' : '') + (typing || held ? ' tuck' : ''));
  }
  for (const r of S.rows) {
    const c = r.c; if (!c) continue;
    const cd = G.cd[c.id] || 0, rdy = callinReady(c), left = c.bonus ? G.bonus[c.id] || 0 : c.falcon ? G.falcon.uses[c.id] || 0 : c.uses ? usesLeft(c) : null;
    const max = c.falcon ? G.falcon.re[c.id] ? falconRearm(c) : 2 : callinCd(c), st = stratState(c, { ready: rdy, cd, jam: !!why, bonus: left, left });
    if (r.st === 'cool' && st === 'ready' && r.long && !p.dead) stratPop(r); // only waits long enough to have been forgotten
    if (st === 'cool' && r.st !== 'cool') r.long = max >= 8; r.st = st;
    const on = stratShown(c, typing, held), wait = (st === 'cool' || st === 'jam') && cd > 0;
    rowSet(r, 'sq', held ? '' : arrowsHtml(c.code, typing && on ? typing : '', st !== 'ready'));
    rowSet(r, 'p', wait && max > 0 ? Math.min(1, cd / max).toFixed(3) : 0);
    rowSet(r, 'cds', wait ? cd > 99 ? fmtTime(cd + 0.99) : Math.ceil(cd) : '');
    rowSet(r, 'badge', left == null || wait || st === 'cool' ? '' : left);
    rowSet(r, 'cls', 'ci ' + st + (c.bonus ? ' bonus' : '') + (held === c ? ' held' : '') + (st === 'ready' && alertCall() === c.id ? ' call' : '') + (!on ? ' tuck' : '') + (CM.flashT > 0 && CM.flashId === c.id && held === c ? ' flash' : ''));
  }
  HUD.set('strat', 'cls', (vis ? 'open' : '') + (S.bad > 0 && CM.open ? ' err' : ''));
}
