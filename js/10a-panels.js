/* ===================== HUD panels: weapon and health (bottom left), stratagems (top left) =====================
   panelWeapon(p, dt) and panelStrat(p, dt) are called by updateHUD (10-hud) every frame. Text goes through HUD.set, so the
   page is only touched when a value changes; one-off flashes use the Web Animations API (panelAnim), which needs no reflow.
   The soldier's weapon, the support weapons with their own rules (w2Panel), the walker, the rover and the mounted guns all
   fill the same slots: ammo(round, line, bar, class), tiles (#nadeTxt, #stimTxt, #wPack), #wAlt keys and #wState chips. */
const PANEL = { who: '', wid: '', hp: null, trail: 100, trailT: 0, dl: 0, dlT: 0, nades: -1, stims: -1, rel: false, notch: -1 };
const PANEL_CALM = matchMedia('(prefers-reduced-motion: reduce)');
function panelAnim(el, frames, ms) { if (el && el.animate && !PANEL_CALM.matches) el.animate(frames, { duration: ms, easing: 'ease-out' }); }
const pnKey = k => '<kbd>' + k + '</kbd>';
const pnRound = (n, of, cls) => '<b class="' + (cls || '') + '">' + n + '</b><small>' + of + '</small>';
const pnWord = (t, cls) => '<span class="w2s ' + cls + '">' + t + '</span>';
const pnNote = (t, cls) => '<span class="nt ' + (cls || '') + '">' + t + '</span>';
function pnPips(n, of, cls) { let s = ''; for (let i = 0; i < of; i++) s += '<i class="' + (cls || '') + (i < n ? ' on' : '') + '"></i>'; return s; }
/* a kit tile: key, glyph, count, name on the top line; pips or a bar below */
function pnTile(key, glyph, count, name, low) { return '<span class="tl">' + (key ? pnKey(key) : '') + glyph + '<b>' + count + '</b><em>' + name + '</em></span><span class="tp">' + low + '</span>'; }
const pnBar = f => '<u style="width:' + Math.round(clamp(f, 0, 1) * 100) + '%"></u>';
function pnTileSet(id, html, cls) { HUD.set(id, 'html', html); HUD.set(id, 'cls', html ? 'it ' + (cls || '') : 'it hidden'); }
function pnAmmo(big, line, f, cls, notch) {
  HUD.set('roundTxt', 'html', big); HUD.set('magPips', 'html', line);
  HUD.set('ammoFill', 'width', (clamp(f, 0, 1) * 100).toFixed(1) + '%'); HUD.set('ammoBar', 'cls', 'w-bar ' + (cls || ''));
  notch = notch || 1; if (PANEL.notch !== notch) { PANEL.notch = notch; $('ammoBar').style.setProperty('--n', notch); }
}
function pnGun(slot, name, sil) {
  HUD.set('slot', 'text', slot); HUD.set('wName', 'text', name.toUpperCase()); HUD.set('wSil', 'html', sil);
  if (PANEL.wid !== name) { PANEL.wid = name; panelAnim($('wSil'), [{ transform: 'translateX(-14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 160); }
}

/* the health row. v 0..100 = the bar, num = the number shown. Losses flash red and add up in a small readout; a pale trail follows late. */
function pnHealth(who, v, num, dt) {
  const P = PANEL;
  if (P.world !== G.world || (who === 'self' && G.player.dead !== P.dead)) { P.world = G.world; P.dead = G.player.dead; P.who = ''; } // a new drop starts clean
  if (P.who !== who || P.hp == null) { P.who = who; P.hp = P.trail = v; P.trailT = P.dl = P.dlT = 0; }
  if (v >= P.trail) { P.trail = v; P.trailT = 0; } else { P.trailT += dt; if (P.trailT > 0.45) P.trail = Math.max(v, P.trail - dt * 60); }
  const d = v - P.hp, healing = who === 'self' && G.player.healT > 0;
  if (d < -0.5) {
    panelAnim($('hpBar'), [{ boxShadow: '0 0 0 2px #ff4a32, 0 0 16px #ff4a32', backgroundColor: 'rgba(255,74,50,.55)' }, { boxShadow: '0 0 0 0 #ff4a3200', backgroundColor: 'rgba(255,255,255,.08)' }], 320);
    if (d < -7) panelAnim($('hpNum'), [{ transform: 'scale(1.3)', color: '#ff4a32' }, { transform: 'none' }], 260);
  }
  if (d < -0.5 || (healing && d > 0) || d > 5) { if (P.dlT <= 0 || (d < 0) !== (P.dl < 0)) P.dl = 0; P.dl += d; P.dlT = 0.9; }
  P.hp = v; P.dlT = Math.max(0, P.dlT - dt);
  HUD.set('hpFill', 'width', v.toFixed(1) + '%'); HUD.set('hpTrail', 'width', P.trail.toFixed(1) + '%'); HUD.set('hpNum', 'text', num);
  const n = P.dlT > 0 ? Math.round(P.dl) : 0;
  HUD.set('hpDelta', 'text', n ? (n > 0 ? '+' : '\u2212') + Math.abs(n) : ''); HUD.set('hpDelta', 'cls', n > 0 ? 'up' : '');
}
/* a vehicle or mounted gun: its armour in the health row, the soldier inside as a tile */
function pnRide(who, v, p, dt, label) {
  const f = clamp(v.hp / v.maxHp * 100, 0, 100), ph = Math.ceil(clamp(p.hp, 0, 100));
  pnHealth(who, f, Math.ceil(v.hp), dt);
  HUD.set('shFill', 'width', '0%'); HUD.set('wpn', 'cls', 'mech' + (f < 30 ? ' low' : ''));
  pnTileSet('nadeTxt', pnTile('', P_HEART, ph, label, pnBar(p.hp / 100)), 'man' + (ph < 35 ? ' warn' : ''));
  PANEL.nades = PANEL.stims = -1;
}
const P_HEART = '<svg class="sm" viewBox="0 0 16 16"><path d="M6 1.5h4v4.5h4.5v4H10v4.5H6V10H1.5V6H6z"/></svg>';
const P_ROCKET = '<svg class="sm" viewBox="0 0 16 16"><path d="M8 .8c2 1.700 2.700 3.600 2.700 5.700v4H5.300v-4C5.300 4.400 6 2.500 8 .8zM4.500 8v4.500L2.500 14v-3.500zM11.500 8v4.500l2 1.500v-3.500zM6.300 11.500h3.400L8 15.500z"/></svg>';
const P_CLOCK = '<svg class="sm" viewBox="0 0 16 16"><path fill-rule="evenodd" d="M8 1a7 7 0 1 1 0 14A7 7 0 0 1 8 1zm-.9 2.700v5l3.700 2.200.9-1.500-2.800-1.700v-4z"/></svg>';
function pnStims(p) {
  const max = maxStims(), hurt = p.hp < 50 || p.bleed > 0 || injured('arm') || injured('leg');
  pnTileSet('stimTxt', pnTile('F', SMALL.stim, p.stims, 'STIM', p.stims ? pnPips(p.stims, max) : pnNote('NONE LEFT')), p.stims <= 0 ? 'none' + (hurt ? ' warn' : '') : hurt && p.healT <= 0 && !p.dead ? 'call' : 'stm');
  if (PANEL.stims > p.stims) panelAnim($('stimTxt'), [{ transform: 'scale(1.1)', backgroundColor: 'rgba(125,255,138,.6)' }, { transform: 'none' }], 420);
  PANEL.stims = p.stims;
}

function panelWeapon(p, dt) {
  if (p.emp) { emplacePanel(p, dt); return; }
  if (p.mech) { walkerPanel(p, dt); return; }
  if (p.car) { roverPanel(p, dt); return; }
  const w = curWeapon(), d = w.def, hp = clamp(p.hp, 0, 100);
  pnGun('W' + (p.cur + 1), d.name, '<svg viewBox="0 0 64 20">' + WSIL[w.id] + '</svg>' + attHudTag());
  if (d.hud) d.hud(p, w, d); else if (d.w2) w2Panel(p, w, d); else { // d.hud: gear kit weapons that draw their own count
    const rel = p.reloadT > 0, low = w.ammo <= d.mag * 0.25, none = !d.inf && w.mags <= 0;
    const mags = d.inf ? '<em>' + SMALL.mag + '∞</em>' : '<em class="' + (none ? 'z' : '') + '">' + SMALL.mag + '×' + w.mags + '</em>' + (d.maxMags <= 10 ? pnPips(w.mags, d.maxMags) : '');
    if (rel) pnAmmo('<b class="rt">' + p.reloadT.toFixed(1) + '</b><small>s</small>', pnNote('RELOADING', 'y') + (d.inf ? '' : '<em>' + SMALL.mag + '×' + w.mags + '</em>'), 1 - p.reloadT / (p.reloadMax || d.reload), 'rel');
    else pnAmmo(pnRound(w.ammo, '/' + d.mag, w.ammo === 0 ? 'empty' : low ? 'lowa' : ''),
      w.ammo === 0 ? (none ? pnNote('OUT OF AMMO', 'r') : pnNote(pnKey('R') + ' RELOAD', 'r') + '<em>' + SMALL.mag + (d.inf ? '∞' : '×' + w.mags) + '</em>') : none ? pnNote(low ? 'LAST ROUNDS' : 'LAST MAG', low ? 'r' : 'o') : mags,
      w.ammo / d.mag, low ? 'low' : '', d.mag <= 40 ? d.mag : 10);
    if (PANEL.rel && !rel && w.ammo >= d.mag) panelAnim($('roundTxt'), [{ transform: 'scale(1.18)', filter: 'brightness(1.8)' }, { transform: 'none', filter: 'none' }], 240);
    PANEL.rel = rel;
  }
  // health, stamina, shield pack, limb doll and what's wrong with him
  pnHealth('self', hp, p.dead ? 'KIA' : Math.ceil(hp), dt);
  const pk = p.pack, inj = p.inj || {};
  HUD.set('shFill', 'width', (pk && pk.id === 'shieldpack' ? pk.sh / pk.maxSh * 100 : 0).toFixed(1) + '%');
  HUD.set('wpn', 'cls', p.dead ? 'dead' : (hp < 35 ? 'low' : hp < 60 ? 'hurt' : '') + (p.healT > 0 ? ' heal' : ''));
  { const dc = injDollCls(p); if (HUD.dollCls !== dc) { HUD.dollCls = dc; $('doll').setAttribute('class', dc); } } // an SVG: className is read-only
  HUD.set('wState', 'html', p.dead ? '' : pnBleed(p) + (inj.leg ? pnNote('LEG HURT', 'r') : '') + (inj.arm ? pnNote('ARM HURT', 'r') : '') + (p.windDown ? pnNote('WINDED', 'c') : ''));
  const st = clamp(p.stam, 0, 1);
  HUD.set('stFill', 'width', (st * 100).toFixed(1) + '%'); HUD.set('stBar', 'cls', 'w-stam' + (p.windDown || st < 0.2 ? ' out' : st > 0.995 ? ' full' : ''));
  // kit: grenades, stims, backpack
  pnTileSet('nadeTxt', pnTile('G', SMALL.nade, p.nades, THROWABLES[nadeId()].short, p.nades ? pnPips(p.nades, maxNades()) : pnNote('NONE LEFT')), p.nades <= 0 ? 'none' : '');
  if (PANEL.nades > p.nades) panelAnim($('nadeTxt'), [{ transform: 'scale(1.1)', backgroundColor: 'rgba(255,210,60,.55)' }, { transform: 'none' }], 300);
  PANEL.nades = p.nades;
  pnStims(p); packTile(pk);
  const o = p.weapons[p.cur === 2 ? p.lastMain : p.cur ? 0 : 1] || (p.cur === 2 ? p.weapons[0] : null), side = p.cur !== 2 && p.weapons[2];
  HUD.set('wAlt', 'html', (o ? '<span>' + pnKey('Q') + o.def.short + (o.ammo + o.mags === 0 && !(o.def.w2 && o.def.w2 !== 'clip') ? ' <u>EMPTY</u>' : '') + '</span>' : '') + (side ? '<span>' + pnKey('3') + side.def.short + '</span>' : '') + '<span>' + pnKey('V') + MELEE[meleeHand()].short + '</span>');
}
const pnBleed = p => p.bleed > 0 ? pnNote('BLEEDING ' + Math.ceil(p.bleed) + 's', 'r bl') : '';
function packTile(k) {
  if (!k) { pnTileSet('wPack', ''); return; }
  const g = '<svg class="sm" viewBox="0 0 48 48">' + ICON[k.id] + '</svg>';
  if (k.def.txt) pnTileSet('wPack', pnTile(k.def.key || '', g, '', '', k.def.txt(k)), 'pk'); // gear kit packs
  else if (k.id === 'jump') { const cd = k.cd > 0; pnTileSet('wPack', pnTile('X', g, cd ? Math.ceil(k.cd) + 's' : '', 'JUMP', cd ? pnBar(1 - k.cd / k.def.cd) : pnNote('READY')), cd ? 'wait' : 'pk rdy'); }
  else if (k.id === 'supplypack') pnTileSet('wPack', pnTile('X', g, k.charges, 'SUPPLY', k.charges ? pnPips(k.charges, Math.max(k.charges, k.def.charges + (hasModule('engineering', 2) ? 1 : 0))) : pnNote('NONE LEFT')), k.charges ? 'pk' : 'none');
  else if (k.id === 'dog') pnTileSet('wPack', pnTile('', g, k.ammo, 'DOG', k.ammo ? pnBar(k.ammo / (k.maxAmmo || 1)) : pnNote('EMPTY')), k.ammo ? 'pk' : 'none');
  else { const f = k.sh / k.maxSh; pnTileSet('wPack', pnTile('', g, Math.round(f * 100) + '%', k.id === 'pavise' ? 'PAVISE' : 'SHIELD', f > 0 ? pnBar(f) : pnNote('DOWN')), f > 0 ? 'pk' : 'none warn'); }
}

/* support weapons with their own rules (04e-weapons2): charge, one-shot tubes, stripper clips, heat */
function w2Panel(p, w, d) {
  PANEL.rel = false;
  const rel = p.reloadT > 0, rf = 1 - p.reloadT / (p.reloadMax || d.reload || 1), secs = '<b class="rt">' + p.reloadT.toFixed(1) + '</b><small>s</small>';
  if (d.w2 === 'charge') {
    if (w.cool > 0) pnAmmo('<b class="hot">' + Math.ceil(w.cool) + '</b><small>s</small>', pnNote('COOLING', 'o'), 1 - w.cool / (w.coolMax || d.cool), 'w2cool');
    else if (w.charge > 0) pnAmmo(w.charge < 1 ? '<b class="chg">' + Math.floor(w.charge * 100) + '</b><small>%</small>' : pnWord(w.over > 0 ? 'OVERCHARGE' : 'RELEASE', w.over > 0 ? 'ov' : 'ok'), w.charge < 1 ? pnNote('CHARGING', 'c') : w.over > 0 ? pnNote('FIRES BY ITSELF', 'r') : pnNote('FULL CHARGE', 'c'), w.charge, w.over > 0 ? 'w2ov' : 'w2chg');
    else pnAmmo(pnWord('READY', 'ok'), pnNote('HOLD TO CHARGE'), 1, 'w2chg');
  } else if (d.w2 === 'tube') {
    let spare = 0; for (const pd of G.pods) if (pd.kind === 'weapon' && pd.weap.id === 'tube' && d2(pd.x, pd.y, p.x, p.y) < 900 * 900) spare += 1 + (pd.stock || 0);
    const spent = w.spent != null;
    pnAmmo(spent ? pnWord('SPENT', 'hot') : pnWord('LOADED', 'ok'), spare ? pnPips(spare, spare, 'tb') + pnNote(spare + ' MORE IN POD') : pnNote('LAST TUBE', 'o'), spent ? 0 : 1, spent ? 'low' : 'w2tube');
  } else if (d.w2 === 'clip') {
    if (rel && w.plan) pnAmmo(secs, w.plan.map((s, i) => '<span class="st' + (i < w.stage ? ' done' : i === w.stage ? ' on' : '') + '">' + (s === 'bolt' ? 'BOLT' : 'CLIP') + '</span>').join('<span class="st">›</span>'), rf, 'rel');
    else {
      const none = w.mags <= 0, low = w.ammo <= 3, clips = '<em class="' + (none ? 'z' : '') + '">×' + w.mags + '</em>' + pnPips(w.mags, d.maxMags, 'cl');
      pnAmmo(pnRound(w.ammo, '/' + d.mag, w.ammo === 0 ? 'empty' : low ? 'lowa' : ''), w.needBolt && w.ammo > 0 ? pnNote(pnKey('R') + ' WORK THE BOLT', 'r') : w.ammo === 0 ? none ? pnNote('OUT OF AMMO', 'r') : pnNote(pnKey('R') + ' RELOAD', 'r') + clips : none ? pnNote(low ? 'LAST ROUNDS' : 'NO SPARE CLIPS', low ? 'r' : 'o') : clips, w.ammo / d.mag, low ? 'low' : '', d.mag);
    }
  } else if (d.w2 === 'beam') {
    const h = w.heat || 0, sinks = '<em class="' + (w.mags ? '' : 'z') + '">×' + w.mags + '</em>' + pnPips(w.mags, d.maxMags, 'sk');
    if (rel) pnAmmo(secs, pnNote('NEW HEAT SINK', 'y') + '<em>×' + w.mags + '</em>', rf, 'rel');
    else if (w.vent > 0) pnAmmo('<b class="empty">' + Math.ceil(w.vent) + '</b><small>s</small>', pnNote('VENTING · NO SINKS', 'r'), h, 'w2ov');
    else pnAmmo('<b class="' + (h > 0.75 ? 'empty' : h > 0.45 ? 'lowa' : '') + '">' + Math.round(h * 100) + '</b><small>% HEAT</small>', h > 0.75 ? pnNote(w.mags ? pnKey('R') + ' SWAP SINK' : 'LET IT COOL', 'r') : sinks, h, 'w2heat');
  }
}
function walkerPanel(p, dt) {
  const k = p.mech, K = walkerK(k), low = k.ammo <= K.ammo * 0.2, sil = '<svg viewBox="0 0 64 20">' + (WSIL[K.id] || WSIL.walker) + '</svg>';
  pnGun('MECH', K.label, sil); pnRide('mech', k, p, dt, 'PILOT');
  pnAmmo(pnRound(k.ammo, '/' + K.ammo, k.ammo === 0 ? 'empty' : low ? 'lowa' : ''), k.ammo === 0 ? pnNote('CANNON EMPTY', 'r') : low ? pnNote('CANNON LOW', 'o') : pnNote(K.spin ? 'ROTARY CANNON' : 'AUTOCANNON'), k.ammo / K.ammo, low ? 'low' : '', 13);
  if (!K.rockets) pnTileSet('stimTxt', ''); else pnTileSet('stimTxt', pnTile('RMB', P_ROCKET, k.rockets, 'ROCKETS', k.rockets ? pnPips(k.rockets, K.rockets, 'rk') : pnNote('EMPTY')), k.rockets ? k.salvoCd > 0 && k.salvoN <= 0 ? 'wait' : 'rkt' : 'none');
  pnTileSet('wPack', '');
  HUD.set('wState', 'html', pnBleed(p) + (k.driveHit ? pnNote('DRIVE DAMAGED', 'r') : '') + (k.feedHit ? pnNote('FEED DAMAGED', 'r') : ''));
  HUD.set('wAlt', 'html', '<span>' + pnKey('E') + 'EXIT</span>');
  if (K.hud) K.hud(k); // other walkers (05g-vehicles)
}
function roverPanel(p, dt) {
  const c = p.car, K = roverK(c), hot = c.hot > 0;
  pnGun(K.name.toUpperCase(), K.label, '<svg viewBox="0 0 64 20">' + WSIL[K.sil || 'rover'] + '</svg>'); pnRide('car', c, p, dt, 'DRIVER');
  pnAmmo('<b>' + Math.round(roverSpeed(c) * 0.36) + '</b><small>KM/H</small>', hot ? pnNote('GUN OVERHEATED', 'r') : pnNote('GUN HEAT ' + Math.round(c.heat * 100) + '%', c.heat > 0.7 ? 'o' : ''), hot ? 1 : c.heat, hot ? 'w2ov' : 'w2heat');
  pnStims(p); pnTileSet('wPack', ''); HUD.set('wState', 'html', pnBleed(p));
  HUD.set('wAlt', 'html', '<span>' + pnKey('Shift') + (K.shift || 'DRIFT') + '</span><span>' + pnKey('E') + 'EXIT</span>');
  if (K.hud) K.hud(c); // the skiff (05g-vehicles)
}
function emplacePanel(p, dt) {
  const e = p.emp, d = e.d, cannon = d.kind === 'cannon', left = Math.max(0, Math.ceil(e.life));
  pnGun('MOUNT', d.name, '<svg viewBox="0 0 48 48" class="em">' + (ICON[e.k] || '') + '</svg>'); pnRide('emp', e, p, dt, 'GUNNER');
  if (cannon) pnAmmo(pnRound(e.ammo, '/' + d.ammo, e.ammo === 0 ? 'empty' : e.ammo <= 3 ? 'lowa' : ''), e.ammo <= 0 ? pnNote('OUT OF SHELLS', 'r') : e.load > 0 ? pnNote('LOADING', 'y') : pnNote('SHELL READY', 'c'), 1 - clamp(e.load / d.rate, 0, 1), e.load > 0 ? 'rel' : 'w2chg');
  else pnAmmo('<b class="' + (e.over || e.heat > 0.8 ? 'empty' : e.heat > 0.5 ? 'lowa' : '') + '">' + Math.round(e.heat * 100) + '</b><small>% HEAT</small>', e.over ? pnNote('OVERHEATED · COOLING', 'r') : e.heat > 0.8 ? pnNote('EASE OFF', 'o') : pnNote('NO AMMO LIMIT'), e.heat, e.over ? 'w2ov' : 'w2heat');
  pnStims(p); pnTileSet('wPack', pnTile('', P_CLOCK, fmtTime(left), 'LEFT', pnBar(e.life / d.life)), left < 20 ? 'warn' : 'pk');
  HUD.set('wState', 'html', pnBleed(p)); HUD.set('wAlt', 'html', '<span>' + pnKey('E') + 'EXIT</span>');
}

/* ---------- stratagems ----------
   One persistent row per stratagem (SROW), so ticking seconds only change text and a CSS variable and never restart an animation.
   Row states: ready, cool, out (no uses left), jam, away (extraction, not at the pad). While typing, rows that don't fit the
   code fold away; with a beacon in hand only that row is left. A long cooldown that ends slides the name out of the closed panel. */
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
  let h = '<div class="ci info"><div class="ib" style="--c:' + CAT.supply[0] + '"><svg viewBox="0 0 48 48">' + ICON.reinforce + '</svg><b class="badge"></b></div><div class="tx"><div class="nm">Reinforce</div><div class="sq"></div></div></div>';
  for (const c of list) h += '<div class="ci" style="--c:' + CAT[c.cat][0] + '"><div class="ib"><svg viewBox="0 0 48 48">' + ICON[c.icon] + '</svg><i class="sweep"></i><em class="cds"></em><b class="badge"></b></div><div class="tx"><div class="nm"></div><div class="sq"></div></div></div>';
  box.innerHTML = h; box.className = list.length > 7 ? list.length > 8 ? 'dn xl' : 'dn' : '';
  [...box.children].forEach((el, i) => S.rows.push({ c: i ? list[i - 1] : null, el, ib: el.firstChild, badge: el.querySelector('.badge'), cds: el.querySelector('.cds'), nm: el.querySelector('.nm'), sq: el.querySelector('.sq'), v: {}, st: '', pop: 0 }));
  if (had) for (const r of S.rows) if (r.c && r.c.bonus && !had.includes(r.c.id)) stratPop(r, 'NEW');
}
function rowSet(r, k, val) {
  if (r.v[k] === val) return; r.v[k] = val;
  if (k === 'cls') r.el.className = val; else if (k === 'p') r.el.style.setProperty('--p', val); else if (k === 'sq' || k === 'nm') r[k].innerHTML = promptText(val); else r[k].textContent = val;
}
function stratPop(r, word) {
  r.pop = 1.9; r.word = word;
  panelAnim(r.ib, [{ boxShadow: '0 0 0 0 #fff, 0 0 26px 6px ' + CAT[r.c.cat][0], filter: 'brightness(2.6)', transform: 'scale(1.22)' }, { boxShadow: '0 0 0 14px #ffffff00, 0 0 0 0 transparent', filter: 'none', transform: 'none' }], 620);
}
function panelStrat(p, dt) {
  const S = SROW, vis = CM.open || CM.ready;
  if (CM.err > S.err) S.bad = 0.9; S.err = CM.err; if (S.bad > 0) S.bad -= dt;
  for (const r of S.rows) if (r.pop > 0) r.pop -= dt;
  S.t -= dt;
  if (S.t > 0 && CM.open === S.open && CM.input === S.input && CM.ready === S.ready) return;
  S.t = 0.1; S.open = CM.open; S.input = CM.input; S.ready = CM.ready;
  let key = HUD.ver + (BIND.pad ? 'p' : ''); for (const c of G.active) if (callinVisible(c)) key += '|' + c.id;
  if (key !== S.key || S.world !== G.world) { S.key = key; stratBuild(p); }
  const why = jamReason(), typing = CM.open ? CM.input : '', held = CM.ready;
  { // reinforcements
    const r = S.rows[0], out = G.departed || G.lives <= 0;
    let t = G.departed ? 'No orbital support' : G.lives > 0 ? 'On call' : 'Final life';
    if (!G.elite && !G.departed && G.lives < G.maxLives && !G.tut) t += ' · +1 in ' + fmtTime(Math.ceil(reinforceTime() - (G.reinfT || 0)));
    if (p.dead && G.result == null) t = 'Inbound ' + Math.max(0, Math.ceil(p.respawnT)) + 's';
    rowSet(r, 'sq', t); rowSet(r, 'badge', G.departed ? 0 : G.lives == null ? '∞' : G.lives);
    rowSet(r, 'cls', 'ci info' + (out ? ' final' : '') + (typing || held ? ' tuck' : ''));
  }
  let shown = 0, slot = 0;
  for (const r of S.rows) {
    const c = r.c; if (!c) continue; slot++;
    const cd = G.cd[c.id] || 0, rdy = callinReady(c), left = c.bonus ? G.bonus[c.id] || 0 : c.falcon ? G.falcon.uses[c.id] || 0 : c.uses ? usesLeft(c) : null;
    const fr = c.falcon && G.falcon.re[c.id], max = fr ? falconRearm(c) : c.falcon ? 2 : callinCd(c), st = stratState(c, { ready: rdy, cd, jam: !!why, bonus: left, left });
    if (r.st === 'cool' && st === 'ready' && r.long && !p.dead) stratPop(r, 'READY'); // only waits long enough to have been forgotten
    if (st === 'cool' && r.st !== 'cool') r.long = max >= 8; r.st = st;
    const on = stratShown(c, typing, held); if (on) shown++;
    const nx = !!typing && on && st === 'ready', pop = r.pop > 0 && !vis, code = arrowsHtml(c.code, typing && on ? typing : '', st !== 'ready');
    rowSet(r, 'nm', (CM.open && !typing && !BIND.pad && SAVE.controls.quick && slot <= 10 ? '<kbd class="quick">' + slot % 10 + '</kbd> ' : '') + c.name + (pop || (r.pop > 0 && !typing && !held) ? ' <u>' + r.word + '</u>' : ''));
    rowSet(r, 'sq', held === c ? '<span class="go">' + pnKey('LMB') + ' Throw</span><span class="no">' + pnKey('RMB') + ' Cancel</span>'
      : st === 'out' ? '<span class="cdt">No uses left</span>' : st === 'jam' ? '<span class="cdt j">Jammed</span>' + code : st === 'away' ? '<span class="cdt">At the pad</span>' + code
      : st === 'cool' ? '<span class="cdt">' + (fr ? 'Rearming ' : '') + fmtTime(cd + 0.99) + '</span>' + code : code);
    rowSet(r, 'p', (st === 'cool' || st === 'jam') && cd > 0 && max > 0 ? Math.min(1, cd / max).toFixed(3) : 0);
    rowSet(r, 'cds', (st === 'cool' || st === 'jam') && cd > 0 ? cd > 99 ? fmtTime(cd + 0.99) : Math.ceil(cd) : '');
    rowSet(r, 'badge', left == null || st === 'cool' ? '' : c.bonus ? '×' + left : left);
    rowSet(r, 'cls', 'ci ' + st + (c.bonus ? ' bonus' : '') + (st === 'cool' && cd <= 3 && max >= 8 ? ' soon' : '') + (nx ? ' on' : '') + (held === c ? ' held' : '') + (!on ? ' tuck' : '') + (pop ? ' pop' : '') + (CM.flashT > 0 && CM.flashId === c.id && held === c ? ' flash' : ''));
  }
  HUD.set('strat', 'cls', (vis ? 'open' : '') + (S.bad > 0 && CM.open ? ' err' : '') + (held ? ' aim' : '') + (why ? ' jammed' : ''));
  HUD.set('stratT', 'text', held ? 'READY TO THROW' : why ? G.departed ? 'NO ORBITAL SUPPORT' : 'JAMMED' : typing ? shown === 1 ? 'ONE MATCH' : shown + ' MATCHES' : 'STRATAGEMS');
  HUD.set('callHint', 'html', !CM.open ? '' : S.bad > 0 ? '<b class="bad">NO SUCH CODE · START AGAIN</b>' : why && !G.departed ? '<b class="bad">' + why + '</b>'
    : BIND.pad ? 'D-pad · enter code' : (SAVE.controls.quick ? 'Digits select · ' : '') + pnKey('↑') + pnKey('↓') + pnKey('←') + pnKey('→') + ' / ' + pnKey('WASD') + (CM.via === 'arrows' && CM.input ? ' · WASD moves' : ''));
}
