/* ===================== points of interest (added 2026-12-10) =====================
   Side sites (which mission has which: SITE_PLAN in 06h-sites.js; only the radar tower is on every map) (w.pois, placed by genPoi at the end of genWorld with its own RNG, so the seeded layout never
   shifts). Each is a faint "?" on the minimap and tactical map until you come within POI_SEE (or the radar tower is online),
   then it gets its own glyph there and a compass mark until it is cleared.
   'battery'  Old gun battery: 3 shells lie around it; carry them to the gun one at a time (like the black box, carrying()).
              Fully loaded, it grants the Battery Salvo stratagem (bonus, SALVO): throw the beacon and the gun itself turns and
              shells the spot.
   'mast'     Radar tower: on every map, placed first RADAR_NEAR from the landing zone and known from the drop (map glyph with a pulse,
              compass and edge marker via objPoints kind 'radar', briefing tile radarBrief). E starts it, then stay within MAST_HOLD
              while it spins up (bugs come). Online: every bug shows on the maps for RADAR_SWEEP s (G.radarT), and every site, cache and
              sample shows on the maps (G.poiScan), and it decodes the strongbox lock.
   'vault'    Warden strongbox: sealed. A blast (grenade, strike) breaks the door, or type its code at the door once a mast is
              online. Holds 2 samples, 1 rare, and refills grenades and stims.
   'wreck'    Downed courier (from mission 2, half the maps): search nearby for reserve ammo, one stim and two samples.
   Hooks: genWorld (genPoi), objStart (poiStart), carrying (poiCarried), objInteract (poiInteract), updateObjectives (updatePoi),
   drawObjectives (drawPoi), objLights (poiLights), objMini (poiMini), objTactical (poiTactical) in 06b; explode (poiBlast) in
   04-entities; triggerCallinRaw / strikeShape (kind 'battery') and the drop message in 05-callins; drawPlayer (held shell) in
   09-render; compassMarks (poiCompass), ocIcon (poiIconKey), HUD cards (poiCard) and the result rows (poiRows) in 10-hud. */
const RADAR_NEAR = [520, 1000], RADAR_SWEEP = 30; // the radar tower stands this far from the landing zone; online, it shows every bug for RADAR_SWEEP s
const POI_SEE = 520, MAST_T = 14, MAST_HOLD = 190, WRECK_T = 5, VAULT_HP = 220, SHELLS = 3;
const POI_DEF = {
  battery: { name: 'Gun battery', col: '#ffb24a', solid: 30 },
  mast: { name: 'Radar tower', col: '#7fe0ff', solid: 22 },
  vault: { name: 'Strongbox', col: '#e0b8ff', solid: 42 },
  wreck: { name: 'Downed courier', col: '#b8e08a', solid: 26 }
};
const SALVO = { id: 'salvo', name: 'Battery Salvo', code: 'RLDDU', cd: 8, delay: 0.8, kind: 'battery', icon: 'salvo', cat: 'bonus', tint: '#ffb24a', bonus: true, desc: 'From a loaded gun battery. The old gun turns and shells the beacon.' };
if (!CALLIN_BY_ID.salvo) {
  CALLINS.forEach(c => { if (c.code.startsWith(SALVO.code) || SALVO.code.startsWith(c.code)) console.warn('Stratagem code clash:', c.id, 'salvo'); });
  CALLINS.push(SALVO); CALLIN_BY_ID.salvo = SALVO;
}
const SALVO_N = 6, SALVO_SPREAD = 150, SALVO_R = 80, SALVO_DMG = 420;

/* glyphs (ICON and OBJ_ICON live in 10-hud, which loads later) */
function poiIcons() {
  if (typeof ICON !== 'undefined' && !ICON.salvo) ICON.salvo = '<path d="M10 25l26-20 6 7-26 20z"/><path d="M18 33l27 6-1 4-28-5z"/><path d="M6 34a9 9 0 1 0 18 0a9 9 0 1 0-18 0z"/><path class="h" d="M12 34a3 3 0 1 0 6 0a3 3 0 1 0-6 0zM35 6l3-3 6 7-3 3zM40 22l3 2 3-2-1 4 2 3h-4l-2 3-1-4-3-1 3-2z"/>';
  if (typeof OBJ_ICON !== 'undefined' && !OBJ_ICON.poibat) {
    OBJ_ICON.poibat = '<path d="M10 25l26-20 6 7-26 20z"/><path d="M18 33l27 6-1 4-28-5z"/><path d="M6 34a9 9 0 1 0 18 0a9 9 0 1 0-18 0z"/><path class="h" d="M12 34a3 3 0 1 0 6 0a3 3 0 1 0-6 0zM35 6l3-3 6 7-3 3z"/>';
    OBJ_ICON.poimast = '<path d="M22 20h4l8 26h-4l-6-20-6 20h-4z"/><path d="M8 4c10 8 22 8 32 0l-2 10c-8 6-20 6-28 0z"/><path class="h" d="M24 8v12" stroke="#f3e6c8" stroke-width="3"/>';
    OBJ_ICON.poivault = '<path d="M4 10h40v32H4z"/><path class="h" d="M24 14a12 12 0 1 1 0 24 12 12 0 0 1 0-24zm0 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/>';
    OBJ_ICON.poiwreck = '<path d="M6 30l26-18 10 6-8 14-20 8z"/><path class="h" d="M30 6l4 6-4 2zM12 40l-6 4 2-8z"/>';
  }
}
const POI_ICON_KEY = { battery: 'poibat', mast: 'poimast', vault: 'poivault', wreck: 'poiwreck' };
function poiIconKey(text) { const t = text.toUpperCase(), k = siteIconKey(t); if (k) return k; return /BATTERY|SHELL/.test(t) ? 'poibat' : /MAST|RADAR/.test(t) ? 'poimast' : /STRONGBOX/.test(t) ? 'poivault' : 'poiwreck'; }

/* ---------- generation (end of genWorld, own RNG) ---------- */
function genPoi(w, level) {
  const rnd = mulberry32((level * 15731) ^ 0x9015a1), W = w.W, H = w.H;
  const kinds = ['battery', 'vault'];
  if (level >= 2 && rnd() < 0.5) kinds.push('wreck');
  for (let i = kinds.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  kinds.unshift('mast'); // the radar tower goes first, a short walk from the landing zone (RADAR_NEAR), so it can be switched on early
  const clear = (x, y, pad) => x > 260 && y > 260 && x < W - 260 && y < H - 260 &&
    !w.rocks.some(r => d2(x, y, r.x, r.y) < (r.r + pad) ** 2) && !w.pools.some(q => d2(x, y, q.x, q.y) < (q.r + pad) ** 2) &&
    !w.maws.some(m => d2(x, y, m.x, m.y) < (m.r + pad) ** 2) && !w.props.some(o => d2(x, y, o.x, o.y) < (pad + 60) ** 2);
  const E = w.evac, keys = [w.start, w.extract, w.tower, w.blackbox, w.gen, w.den, w.clutch, w.post, w.roost, w.heart, w.camp, E, E && E.pad, E && E.path[1]]
    .concat(w.terminals, w.cells || [], w.sabotage ? w.sabotage.nodes : [], w.nests, mxKeep(w).map(q => ({ x: q[0], y: q[1] }))).filter(Boolean);
  w.pois = [];
  for (const k of kinds) {
    for (let i = 0; i < 1200; i++) {
      const x = 320 + rnd() * (W - 640), y = 320 + rnd() * (H - 640), f = i < 300 ? 1 : i < 600 ? 0.75 : i < 900 ? 0.55 : 0.4; // late tries relax the spacing
      const ds = d2(x, y, w.start.x, w.start.y);
      if (k === 'mast' ? ds < (RADAR_NEAR[0] * f) ** 2 || ds > (RADAR_NEAR[1] / f) ** 2 : ds < (950 * f) ** 2) continue;
      if (keys.some(q => d2(x, y, q.x, q.y) < (460 * f) ** 2) || w.caches.some(c => d2(x, y, c.x, c.y) < 220 * 220)) continue;
      if (w.pois.some(q => d2(x, y, q.x, q.y) < (1150 * f) ** 2) || !clear(x, y, f < 0.5 ? 75 : 95)) continue;
      const q = { k, x, y, ang: rnd() * TAU, found: false, done: false };
      if (k === 'battery') {
        q.shells = [];
        for (let s = 0, t = 0; s < SHELLS && t < 200; t++) {
          const a = rnd() * TAU, d = 170 + rnd() * 190, sx = x + Math.cos(a) * d, sy = y + Math.sin(a) * d;
          if (!clear(sx, sy, 24) || q.shells.some(o => d2(sx, sy, o.x, o.y) < 90 * 90)) continue;
          q.shells.push({ x: sx, y: sy, rot: rnd() * TAU, shell: true, carried: false, loaded: false, cool: 0 }); s++;
        }
        while (q.shells.length < SHELLS) q.shells.push({ x: x + 70 + q.shells.length * 22, y: y + 60, rot: 0, shell: true, carried: false, loaded: false, cool: 0 });
      }
      w.pois.push(q); break;
    }
  }
  const old = sitePlan(level).old; w.pois = w.pois.filter(q => q.k === 'mast' || old.includes(q.k)); // which of them this mission keeps (06h); the places are drawn as before, so none of them moves
}

/* ---------- runtime setup (from objStart) ---------- */
function poiStart(w) {
  poiIcons();
  G.poiScan = false; G.poiDone = 0; G.radarT = 0;
  for (const q of w.pois || []) {
    Object.assign(q, { found: q.k === 'mast', done: false, flash: 0 }); // the radar tower is on the map from the drop
    if (q.k === 'battery') { q.loaded = 0; q.touched = false; q.aim = q.ang; q.aimTo = q.ang; q.kick = 0; q.salvo = []; }
    if (q.k === 'mast') { q.on = false; q.prog = 0; q.wave = 0; }
    if (q.k === 'vault') { q.hp = VAULT_HP; q.open = false; q.unlocked = false; q.openT = 0; q.head = 'STRONGBOX LOCK'; q.poi = true; q.code = ''; for (let i = 0; i < 6; i++) q.code += 'UDLR'[(Math.random() * 4) | 0]; }
    if (q.k === 'wreck') { q.on = false; q.prog = 0; }
  }
}
function poiLeft(w) { return (w.pois || []).filter(q => !q.done).length; }
function poiFind(q, near) {
  if (q.found) return; q.found = true;
  if (near) { msg('Site found: ' + POI_DEF[q.k].name, POI_DEF[q.k].col); AU.play('ping'); }
}
function poiClear(q, text) { q.done = true; G.poiDone = (G.poiDone || 0) + 1; msg(text, POI_DEF[q.k].col); AU.play('sting'); }
/* the shell the soldier is carrying, or null (06b carrying()) */
function poiCarried() {
  const P = G.world.pois; if (!P) return null;
  for (const q of P) if (q.shells) for (const s of q.shells) if (s.carried) return s;
  return null;
}
/* E near a site (from objInteract) */
function poiInteract(p) {
  const P = G.world.pois; if (!P) return false;
  for (const q of P) {
    const dd = d2(p.x, p.y, q.x, q.y);
    if (q.k === 'mast' && !q.done && !q.on && dd < 64 * 64) { q.on = true; poiFind(q); msg('Radar tower spinning up: stay close', POI_DEF.mast.col); AU.play('spinup', 0, q.x, q.y); poiWave(q, 1); return true; }
    if (q.k === 'wreck' && !q.done && !q.on && dd < 70 * 70) { q.on = true; poiFind(q); msg('Searching the wreck: stay close', POI_DEF.wreck.col); AU.play('beep', 0); poiWave(q, 0.6); return true; }
    if (q.k === 'vault' && !q.open && dd < 82 * 82) {
      if (G.poiScan) { G.termPanel = { t: q, input: '', err: 0 }; AU.play('beep', 0); }
      else { msg('Sealed. Blast it open, or get the code from the radar tower', POI_DEF.vault.col); AU.play('err'); }
      return true;
    }
  }
  return false;
}
function poiWave(q, f) { if (!G.tut) spawnGroup(q.x, q.y, (2 + lvlScale(G.level) * 0.5) * f * hiveFactor()); }

/* ---------- per frame (from updateObjectives) ---------- */
function updatePoi(dt, alive) {
  const w = G.world, P = w.pois; if (!P) return;
  const p = G.player;
  if (G.radarT > 0) G.radarT -= dt;
  for (const q of P) {
    const dd = d2(p.x, p.y, q.x, q.y);
    if (!q.found && alive && dd < POI_SEE * POI_SEE * (s25OnHigh() ? 1.5 : 1)) poiFind(q, true); // farther from high ground (04l)
    if (dd < 1400 * 1400) solidRing(q.x, q.y, POI_DEF[q.k].solid);
    if (q.flash > 0) q.flash -= dt;
    if (q.k === 'battery') poiBattery(q, dt, p, alive);
    else if (q.k === 'mast' && q.on && !q.done) {
      if (alive && dd < MAST_HOLD * MAST_HOLD) {
        const b = q.prog; q.prog = Math.min(1, q.prog + dt / MAST_T);
        if (((b * 10) | 0) !== ((q.prog * 10) | 0)) AU.play('upload');
        if (b < 0.5 && q.prog >= 0.5) poiWave(q, 0.8);
        if (q.prog >= 1) {
          q.on = false; G.poiScan = true; G.radarT = RADAR_SWEEP; for (const o of P) poiFind(o);
          poiClear(q, 'Radar online: sites, caches and samples marked, bugs shown for ' + RADAR_SWEEP + ' s');
        }
      }
    } else if (q.k === 'wreck' && q.on && !q.done) {
      if (alive && dd < 110 * 110) {
        q.prog = Math.min(1, q.prog + dt / WRECK_T);
        if (q.prog >= 1) {
          q.on = false; G.carried.c += 2;
          replenish(p, 0.75);
          p.stims = Math.min(maxStims(), p.stims + 1);
          AU.play('pickup'); poiClear(q, 'Courier salvaged · ammo, medical kit, +2 samples');
        }
      }
    } else if (q.k === 'vault' && !q.open) {
      if (q.unlocked) poiOpenVault(q, false);
      if (G.termPanel && G.termPanel.t === q && (!alive || dd > 110 * 110)) G.termPanel = null;
    }
    if (q.k === 'vault' && q.open) q.openT = Math.min(1, q.openT + dt * 1.5);
  }
}
function poiBattery(q, dt, p, alive) {
  q.kick = Math.max(0, q.kick - dt * 3);
  q.aim += clamp(wrapAng(q.aimTo - q.aim), -2.4 * dt, 2.4 * dt); // the gun traverses toward its target
  for (let i = q.salvo.length - 1; i >= 0; i--) {
    if ((q.salvo[i] -= dt) > 0) continue;
    q.salvo.splice(i, 1); q.kick = 1;
    const mx = q.x + Math.cos(q.aim) * 64, my = q.y + Math.sin(q.aim) * 64;
    if (!pl25BatShot(q)) { G.booms.push({ x: mx, y: my, r: 34, t: 0, max: 0.25 }); burst(mx, my, 12, '#c8bca8', 160, 0.7, 4); addLight(mx, my, 260, '255,200,130', 0.25, 1); } // 2.5D: at the raised muzzle (07p-mission25)
    AU.play('mortar', 0, mx, my);
    if (d2(p.x, p.y, q.x, q.y) < 700 * 700) G.shake = Math.max(G.shake, 5);
  }
  if (q.done) return;
  for (const s of q.shells) {
    if (s.loaded) continue;
    if (s.cool) s.cool = Math.max(0, s.cool - dt);
    if (s.carried) {
      s.x = p.x; s.y = p.y;
      if (d2(p.x, p.y, q.x, q.y) < 74 * 74) {
        s.carried = false; s.loaded = true; s.x = q.x; s.y = q.y; q.loaded++; q.flash = 0.3;
        AU.play('acclip', 0, q.x, q.y);
        if (q.loaded >= SHELLS) { poiClear(q, 'Battery loaded: Battery Salvo ready'); grantBonus('salvo', 2); }
        else msg('Shell loaded (' + q.loaded + '/' + SHELLS + ')', POI_DEF.battery.col);
      }
    } else if (alive && !p.mech && !carrying() && p.diveT <= 0 && p.ragT <= 0 && !s.cool && d2(p.x, p.y, s.x, s.y) < 26 * 26) {
      s.carried = true; poiFind(q);
      msg('Shell: carry it to the gun (E drops)', POI_DEF.battery.col); AU.play('pickup');
      if (!q.touched) { q.touched = true; poiWave(q, 0.7); }
    }
  }
}
function poiOpenVault(q, blast) {
  q.open = true; q.unlocked = true; q.openT = 0; poiFind(q);
  if (G.termPanel && G.termPanel.t === q) G.termPanel = null;
  const ca = Math.cos(q.ang), sa = Math.sin(q.ang), fx = q.x + ca * 58, fy = q.y + sa * 58; // loot spills out of the door
  G.world.samples.push({ x: fx - sa * 14, y: fy + ca * 14, rare: true, taken: false }, { x: fx + sa * 14, y: fy - ca * 14, rare: false, taken: false }, { x: fx + ca * 14, y: fy + sa * 14, rare: false, taken: false });
  const p = G.player; p.nades = Math.max(p.nades, maxNades()); p.stims = Math.max(p.stims, maxStims());
  burst(fx, fy, 18, '#e0b8ff', 150, 0.7, 3); AU.play(blast ? 'podopen' : 'doors', 0, q.x, q.y);
  poiClear(q, 'Strongbox open: samples, grenades and stims');
}
/* blasts break the strongbox door (from explode) */
function poiBlast(x, y, r, dmg) {
  for (const q of G.world.pois) {
    if (q.k !== 'vault' || q.open) continue;
    const d = Math.hypot(x - q.x, y - q.y); if (d > r + 40) continue;
    q.hp -= dmg * (1 - 0.5 * clamp(d / (r + 40), 0, 1)); q.flash = 0.15; poiFind(q);
    if (q.hp <= 0) poiOpenVault(q, true);
  }
}
/* Battery Salvo (triggerCallinRaw, kind 'battery'): the loaded gun turns and fires SALVO_N shells at the beacon */
function poiSalvo(b) {
  const bat = (G.world.pois || []).find(q => q.k === 'battery' && q.done);
  const gx = bat ? bat.x : b.x, gy = bat ? bat.y : b.y - 3000, fl = 1.1 + Math.hypot(b.x - gx, b.y - gy) / 3200;
  if (bat) bat.aimTo = Math.atan2(b.y - gy, b.x - gx);
  for (let i = 0; i < SALVO_N; i++) {
    const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * SALVO_SPREAD, ft = 0.7 + i * 0.45;
    G.strikes.push({ x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r, r: SALVO_R, dmg: SALVO_DMG, t: ft + fl, warn: true });
    if (bat) bat.salvo.push(ft);
  }
  msg('Battery firing!', POI_DEF.battery.col);
}

/* ---------- HUD ---------- */
function poiCard(card) {
  const P = G.world.pois; if (!P) return '';
  let h = '';
  const s = poiCarried(); if (s) { const q = P.find(o => o.shells && o.shells.includes(s)); h += card('y poi act', 'GUN BATTERY', q.loaded + '/' + SHELLS, 'Carry the shell to the gun'); }
  for (const q of P) {
    if (q.k === 'mast' && q.on && !q.done) h += card('b poi act', 'RADAR TOWER', Math.floor(q.prog * 100) + '%', d2(G.player.x, G.player.y, q.x, q.y) < MAST_HOLD * MAST_HOLD ? 'Stay near the tower' : 'Get back to the tower', q.prog);
    if (q.k === 'wreck' && q.on && !q.done) h += card('g poi act', 'DOWNED COURIER', Math.floor(q.prog * 100) + '%', 'Stay near the wreck', q.prog);
  }
  return h;
}
/* briefing tile: the radar tower is on every map, close to the drop */
function radarBrief(objRow) { poiIcons(); return objRow('b opt', 'poimast', 'Radar tower', 'E + hold ' + MAST_T + ' s to reveal sites, samples and enemies (' + RADAR_SWEEP + ' s)', 'Optional'); }
function poiRows() { const P = G.world && G.world.pois; return P && P.length ? [['Sites cleared', G.poiDone || 0, '']] : []; }
function poiCompass(add) { for (const q of G.world.pois || []) if (q.found && !q.done && q.k !== 'mast') add(q.x, q.y, POI_DEF[q.k].col, 0); for (const s of G.world.sites || []) if (s.found && !s.done) add(s.x, s.y, SITE_DEF[s.k].col, 0); }

/* ---------- map glyphs: faint ? until found, an icon after, dim once cleared ---------- */
function poiGlyph(c, k, x, y, s, col) {
  c.fillStyle = col; c.strokeStyle = col; c.lineWidth = Math.max(1, s * 0.35);
  if (k === 'battery') { c.beginPath(); c.arc(x, y + s * 0.3, s * 0.6, 0, TAU); c.fill(); c.beginPath(); c.moveTo(x, y + s * 0.3); c.lineTo(x + s * 1.1, y - s * 0.9); c.stroke(); }
  else if (k === 'mast') { c.beginPath(); c.moveTo(x - s * 0.8, y + s); c.lineTo(x, y - s * 0.4); c.lineTo(x + s * 0.8, y + s); c.stroke(); c.beginPath(); c.arc(x, y - s * 0.5, s * 0.75, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
  else if (k === 'vault') { c.fillRect(x - s, y - s * 0.8, s * 2, s * 1.6); c.fillStyle = 'rgba(0,0,0,.7)'; c.beginPath(); c.arc(x, y, s * 0.45, 0, TAU); c.fill(); }
  else { c.beginPath(); c.moveTo(x - s, y - s); c.lineTo(x + s, y + s); c.moveTo(x + s, y - s); c.lineTo(x - s, y + s); c.stroke(); }
}
function poiMini(c, k, pulse) {
  const w = G.world, P = w.pois; if (!P) return;
  if (G.poiScan) { // a mast is online: every cache and sample shows
    const p = G.player;
    c.fillStyle = 'rgba(224,200,74,.75)'; for (const o of w.caches) if (!o.open && d2(o.x, o.y, p.x, p.y) >= 900 * 900) c.fillRect(o.x * k - 1.5, o.y * k - 1.5, 3, 3);
    for (const sm of w.samples) if (!sm.taken) { c.fillStyle = sm.rare ? '#ff9a3a' : '#7dff8a'; c.fillRect(sm.x * k - 1, sm.y * k - 1, 2, 2); }
  }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 9px "Barlow Condensed", sans-serif';
  for (const q of P) {
    const x = q.x * k, y = q.y * k;
    if (!q.found) { c.fillStyle = 'rgba(230,236,242,.45)'; c.fillText('?', x, y + 0.5); continue; }
    c.globalAlpha = q.done ? 0.4 : 1;
    c.fillStyle = 'rgba(0,0,0,.55)'; c.beginPath(); c.arc(x, y, 4.6, 0, TAU); c.fill();
    poiGlyph(c, q.k, x, y, 2.6, q.done ? '#9aa2aa' : POI_DEF[q.k].col);
    if (q.k === 'mast' && !q.done) { c.strokeStyle = 'rgba(127,224,255,' + (0.25 + 0.5 * pulse) + ')'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, 6 + pulse * 3, 0, TAU); c.stroke(); } // the radar tower stands out until it's online
    c.globalAlpha = 1;
  }
}
function poiTactical(c, ox, oy, k, label, pulse) {
  const w = G.world, P = w.pois; if (!P) return;
  if (G.poiScan) for (const sm of w.samples) if (!sm.taken) { const x = ox + sm.x * k, y = oy + sm.y * k; c.fillStyle = sm.rare ? '#ff9a3a' : '#7dff8a'; c.beginPath(); c.moveTo(x, y - 3.5); c.lineTo(x + 3.5, y); c.lineTo(x, y + 3.5); c.lineTo(x - 3.5, y); c.closePath(); c.fill(); }
  for (const q of P) {
    const x = ox + q.x * k, y = oy + q.y * k, D = POI_DEF[q.k];
    if (!q.found) { c.font = '800 16px "Barlow Condensed", sans-serif'; c.fillStyle = 'rgba(230,236,242,.5)'; c.fillText('?', x, y + 5); continue; }
    c.globalAlpha = q.done ? 0.5 : 1;
    c.fillStyle = 'rgba(0,0,0,.6)'; c.beginPath(); c.arc(x, y, 9, 0, TAU); c.fill();
    poiGlyph(c, q.k, x, y, 5, q.done ? '#9aa2aa' : D.col);
    c.font = '700 13px "Barlow Condensed", sans-serif';
    label(D.name.toUpperCase() + (q.done ? ' ✓' : q.k === 'battery' ? ' ' + q.loaded + '/' + SHELLS : ''), x, y - 13, q.done ? '#9aa2aa' : D.col);
    c.globalAlpha = 1;
  }
}

/* ---------- world drawing (from drawObjectives) ---------- */
function drawPoi(vis) {
  const P = G.world.pois; if (!P) return;
  for (const q of P) {
    if (q.k === 'battery') { for (const s of q.shells) if (!s.carried && !s.loaded && vis(s.x, s.y, 20)) { if (V25.on) v25Put(drawShell25, s); else drawShell(s); } if (vis(q.x, q.y, 90)) v25Put(drawBattery, q); }
    else if (q.k === 'mast' && vis(q.x, q.y, 90)) v25Put(drawMast, q);
    else if (q.k === 'vault' && vis(q.x, q.y, 90)) v25Put(drawVault, q);
    else if (q.k === 'wreck' && vis(q.x, q.y, 80)) v25Put(drawWreck, q);
  }
}
function poiLabel(q, txt, dy, col) {
  pobLabel(txt, q.x, q.y + dy, col || POI_DEF[q.k].col);
}
function shellShape(len) { // a brass shell along +x with a grey nose
  ctx.fillStyle = '#b98a3a'; ctx.beginPath(); ctx.roundRect(-len / 2, -3.2, len * 0.72, 6.4, 1.5); ctx.fill();
  ctx.fillStyle = '#e8c070'; ctx.fillRect(-len / 2, -3.2, len * 0.72, 1.6);
  ctx.fillStyle = '#5c6268'; ctx.beginPath(); ctx.moveTo(len * 0.22, -3.2); ctx.quadraticCurveTo(len * 0.55, -2.6, len / 2, 0); ctx.quadraticCurveTo(len * 0.55, 2.6, len * 0.22, 3.2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c83a28'; ctx.fillRect(len * 0.16, -3.2, 2, 6.4);
}
function drawShell(s) {
  if (!paintShell(s)) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(s.x + 2, s.y + 4, 11, 4.5, s.rot, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.rot); shellShape(22); ctx.restore(); }
  const p = G.player, pu = 0.5 + 0.5 * Math.sin(G.t * 4 + s.rot);
  ctx.strokeStyle = 'rgba(255,178,74,' + (0.25 + 0.35 * pu) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(s.x, s.y, 16 + pu * 2, 0, TAU); ctx.stroke();
  if (!carrying() && d2(p.x, p.y, s.x, s.y) < 200 * 200) { ctx.textAlign = 'center'; ctx.font = '700 11px "Barlow Condensed", sans-serif'; ctx.fillStyle = '#ffb24a'; ctx.fillText('SHELL', s.x, s.y - 20); }
}
function drawShellHeld() { if (paintShellHeld()) return; ctx.save(); ctx.translate(-13, 0); ctx.rotate(Math.PI / 2); shellShape(18); ctx.restore(); } // in drawPlayer's frame
function drawBattery(q) {
  if (V25.on && pl25Hook(pl25Battery, q)) return; // 2.5D (07p-mission25)
  if (paintBattery(q)) return;
  const t = G.t, p = G.player;
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(q.x + 6, q.y + 8, 58, 50, 0, 0, TAU); ctx.fill();
  // concrete emplacement with a sandbag lip on the back
  const g = ctx.createLinearGradient(q.x - 50, q.y - 50, q.x + 50, q.y + 50); g.addColorStop(0, '#8a877e'); g.addColorStop(1, '#55534c');
  ctx.fillStyle = g; ctx.beginPath(); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU + Math.PI / 8; ctx.lineTo(q.x + Math.cos(a) * 52, q.y + Math.sin(a) * 52); } ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2c2a26'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(30,28,24,.35)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(q.x, q.y, 40, 0, TAU); ctx.stroke();
  for (let k = 0; k < 11; k++) { const a = q.ang + Math.PI * 0.55 + k / 10 * Math.PI * 0.9, sx = q.x + Math.cos(a) * 58, sy = q.y + Math.sin(a) * 58; ctx.fillStyle = k % 2 ? '#7a6a4a' : '#8c7b58'; ctx.beginPath(); ctx.ellipse(sx, sy, 10, 6.5, a + Math.PI / 2, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(40,30,16,.6)'; ctx.lineWidth = 1; ctx.stroke(); }
  // ammo rack: lit slots for loaded shells
  const ra = q.ang + Math.PI;
  for (let k = 0; k < SHELLS; k++) {
    const o = (k - 1) * 13, rx = q.x + Math.cos(ra) * 34 - Math.sin(ra) * o, ry = q.y + Math.sin(ra) * 34 + Math.cos(ra) * o;
    ctx.save(); ctx.translate(rx, ry); ctx.rotate(ra + Math.PI / 2);
    ctx.fillStyle = '#26282a'; ctx.fillRect(-4.5, -9, 9, 18);
    if (k < q.loaded) { ctx.rotate(-Math.PI / 2); shellShape(16); } else { ctx.strokeStyle = 'rgba(255,178,74,' + (0.3 + 0.3 * Math.sin(t * 4 + k)) + ')'; ctx.lineWidth = 1; ctx.strokeRect(-3.5, -8, 7, 16); }
    ctx.restore();
  }
  // the gun: turret ring, shield and a long barrel that recoils
  ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.aim);
  const kb = q.kick * 10;
  ctx.fillStyle = '#3c4234'; ctx.beginPath(); ctx.arc(0, 0, 24, 0, TAU); ctx.fill(); ctx.strokeStyle = '#1e221a'; ctx.lineWidth = 2; ctx.stroke();
  for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; ctx.fillStyle = '#20241c'; ctx.beginPath(); ctx.arc(Math.cos(a) * 20, Math.sin(a) * 20, 1.4, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#2a2e26'; ctx.fillRect(-kb + 8, -5, 54, 10); // barrel
  ctx.fillStyle = '#4a5240'; ctx.fillRect(-kb + 8, -5, 54, 3);
  ctx.fillStyle = '#1c1f19'; ctx.fillRect(-kb + 58, -7, 9, 14); ctx.fillStyle = '#3a4032'; ctx.fillRect(-kb + 60, -7, 2, 14); // muzzle brake
  ctx.fillStyle = '#566048'; ctx.beginPath(); ctx.moveTo(14, -20); ctx.quadraticCurveTo(26, 0, 14, 20); ctx.lineTo(8, 18); ctx.quadraticCurveTo(18, 0, 8, -18); ctx.closePath(); ctx.fill(); // gun shield
  ctx.strokeStyle = '#262a20'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#4c5440'; ctx.beginPath(); ctx.roundRect(-16, -11, 22, 22, 4); ctx.fill(); // breech
  ctx.fillStyle = q.done ? '#ffb24a' : '#4a2a1a'; ctx.beginPath(); ctx.arc(-10, 0, 3, 0, TAU); ctx.fill();
  ctx.restore();
  if (q.flash > 0) { ctx.strokeStyle = 'rgba(255,200,120,' + q.flash * 3 + ')'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(q.x, q.y, 30, 0, TAU); ctx.stroke(); }
  const dd = d2(p.x, p.y, q.x, q.y);
  if (dd < 340 * 340) poiLabel(q, q.done ? (G.bonus.salvo > 0 ? 'BATTERY READY · SALVO ' + G.bonus.salvo : 'GUN BATTERY') : 'GUN BATTERY ' + q.loaded + '/' + SHELLS + (poiCarried() ? ' · LOAD IT' : ' · FIND SHELLS'), -66);
}
function drawMast(q) {
  if (V25.on && pl25Hook(pl25Mast, q)) return; // 2.5D (07p-mission25)
  if (paintMast(q)) return;
  const t = G.t, p = G.player, live = q.on || q.done, spin = q.done ? t * 1.6 : q.on ? t * (0.5 + q.prog * 3) : 0.6;
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(q.x + 10, q.y + 10, 44, 36, 0, 0, TAU); ctx.fill();
  if (q.on && !q.done) { // hold zone and progress
    ctx.strokeStyle = 'rgba(127,224,255,.3)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -t * 20; ctx.beginPath(); ctx.arc(q.x, q.y, MAST_HOLD, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.strokeStyle = '#7fe0ff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(q.x, q.y, 44, -Math.PI / 2, -Math.PI / 2 + q.prog * TAU); ctx.stroke();
  }
  ctx.fillStyle = '#6a6c66'; ctx.fillRect(q.x - 30, q.y - 30, 60, 60); ctx.strokeStyle = '#2c2e2a'; ctx.lineWidth = 2; ctx.strokeRect(q.x - 30, q.y - 30, 60, 60); // footing
  for (let k = -24; k <= 24; k += 12) { ctx.fillStyle = (k / 12) % 2 ? '#e0b030' : '#1c1c1c'; ctx.fillRect(q.x + k - 3, q.y + 26, 6, 4); }
  ctx.strokeStyle = '#3a3e42'; ctx.lineWidth = 3; // lattice legs to the mast head
  for (const [sx, sy] of [[-24, -24], [24, -24], [24, 24], [-24, 24]]) { ctx.beginPath(); ctx.moveTo(q.x + sx, q.y + sy); ctx.lineTo(q.x + sx * 0.25, q.y + sy * 0.25 - 6); ctx.stroke(); }
  ctx.strokeStyle = 'rgba(58,62,66,.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(q.x - 24, q.y - 24); ctx.lineTo(q.x + 24, q.y + 24); ctx.moveTo(q.x + 24, q.y - 24); ctx.lineTo(q.x - 24, q.y + 24); ctx.stroke();
  ctx.save(); ctx.translate(q.x, q.y - 6); ctx.rotate(spin); // the dish
  ctx.fillStyle = '#9aa2a8'; ctx.beginPath(); ctx.ellipse(0, 0, 26, 12, 0, Math.PI, TAU); ctx.quadraticCurveTo(0, 6, -26, 0); ctx.fill(); ctx.strokeStyle = '#3a4046'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.strokeStyle = '#3a4046'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -2); ctx.lineTo(0, -18); ctx.stroke();
  ctx.fillStyle = live ? '#7fe0ff' : '#33454e'; ctx.beginPath(); ctx.arc(0, -18, 3, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#3a4048'; ctx.fillRect(q.x + 32, q.y - 4, 14, 16); ctx.fillStyle = q.done ? '#5aff8a' : q.on ? '#7fe0ff' : (Math.sin(t * 5) > 0 ? '#ffd23c' : '#6a5a1a'); ctx.fillRect(q.x + 35, q.y - 1, 8, 5); // power box
  if (q.done && live) { const r = ((t * 120) % 420); ctx.strokeStyle = 'rgba(127,224,255,' + (0.6 * (1 - r / 420)) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.stroke(); } // sweep rings
  const dd = d2(p.x, p.y, q.x, q.y);
  if (!q.on && !q.done && dd < 300 * 300) poiLabel(q, dd < 64 * 64 ? usePrompt() + ' POWER THE MAST' : 'SOUNDING MAST', -44);
  else if (q.done && dd < 300 * 300) poiLabel(q, 'MAST ONLINE', -44);
}
function drawVault(q) {
  if (V25.on && pl25Hook(pl25Vault, q)) return; // 2.5D (07p-mission25)
  if (paintVault(q)) return;
  const t = G.t, p = G.player;
  ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.ang);
  ctx.fillStyle = 'rgba(70,58,44,.55)'; ctx.beginPath(); ctx.ellipse(-6, 0, 66, 56, 0, 0, TAU); ctx.fill(); // earth berm
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.roundRect(-40, -34, 88, 76, 10); ctx.fill();
  const g = ctx.createLinearGradient(-40, -40, 40, 40); g.addColorStop(0, '#7a7a80'); g.addColorStop(1, '#46464c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-46, -38, 88, 76, 10); ctx.fill(); ctx.strokeStyle = '#26262a'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.strokeStyle = 'rgba(224,184,255,.35)'; ctx.lineWidth = 1.5; // Warden glyph band
  for (let k = 0; k < 6; k++) { const y = -26 + k * 10; ctx.beginPath(); ctx.moveTo(-36, y); ctx.lineTo(-30, y + 4); ctx.lineTo(-24, y); ctx.stroke(); }
  ctx.fillStyle = '#56565c'; ctx.fillRect(-18, -28, 30, 56); ctx.strokeStyle = 'rgba(20,20,24,.5)'; ctx.lineWidth = 1; ctx.strokeRect(-18, -28, 30, 56);
  // the round door on the front face
  const op = q.openT || 0;
  ctx.fillStyle = '#121216'; ctx.beginPath(); ctx.arc(44, 0, 19, 0, TAU); ctx.fill();
  if (q.open) { const gl = ctx.createRadialGradient(44, 0, 2, 44, 0, 18); gl.addColorStop(0, 'rgba(224,184,255,.8)'); gl.addColorStop(1, 'rgba(60,30,80,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(44, 0, 18, 0, TAU); ctx.fill(); }
  ctx.save(); ctx.translate(44 + op * 10, op * 30); ctx.rotate(op * 1.4);
  const dg = ctx.createRadialGradient(-5, -5, 2, 0, 0, 18); dg.addColorStop(0, q.flash > 0 ? '#ffffff' : '#b4b6bc'); dg.addColorStop(1, '#5a5c62');
  ctx.fillStyle = dg; ctx.beginPath(); ctx.arc(0, 0, 17, 0, TAU); ctx.fill(); ctx.strokeStyle = '#2a2a2e'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#3a3a40'; ctx.lineWidth = 2.5; for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5); ctx.lineTo(Math.cos(a) * 14, Math.sin(a) * 14); ctx.stroke(); }
  ctx.fillStyle = '#2a2a2e'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
  if (!q.open) { // cracks as it takes blast damage
    const dmg = 1 - clamp(q.hp / VAULT_HP, 0, 1); ctx.strokeStyle = 'rgba(20,16,12,.85)'; ctx.lineWidth = 1.2;
    for (let k = 0; k < Math.ceil(dmg * 5); k++) { const a = k * 1.9 + 0.4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4); ctx.lineTo(Math.cos(a + 0.3) * 10, Math.sin(a + 0.3) * 10); ctx.lineTo(Math.cos(a) * 16, Math.sin(a) * 16); ctx.stroke(); }
  }
  ctx.restore();
  ctx.fillStyle = q.open ? '#5aff8a' : G.poiScan ? (Math.sin(t * 5) > 0 ? '#e0b8ff' : '#5a3a6a') : '#ff4a3a'; ctx.beginPath(); ctx.arc(36, -24, 3, 0, TAU); ctx.fill(); // lock light
  ctx.restore();
  const dd = d2(p.x, p.y, q.x, q.y);
  if (dd < 320 * 320 && !G.termPanel) {
    if (q.open) poiLabel(q, 'STRONGBOX · OPEN', -56);
    else poiLabel(q, dd < 82 * 82 ? (G.poiScan ? usePrompt() + ' ENTER THE CODE' : 'SEALED · USE EXPLOSIVES') : 'WARDEN STRONGBOX', -56);
  }
}
function drawWreck(q) {
  if (V25.on && pl25Hook(pl25Wreck, q)) return; // 2.5D (07p-mission25)
  if (paintWreck(q)) return;
  const t = G.t, p = G.player;
  ctx.fillStyle = 'rgba(20,16,12,.45)'; ctx.beginPath(); ctx.ellipse(q.x - Math.cos(q.ang) * 50, q.y - Math.sin(q.ang) * 50, 70, 30, q.ang, 0, TAU); ctx.fill(); // the furrow it dug
  ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.ang);
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(6, 8, 42, 22, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#5c6a5a'; ctx.beginPath(); ctx.moveTo(-8, -14); ctx.lineTo(-30, -40); ctx.lineTo(-20, -42); ctx.lineTo(10, -14); ctx.closePath(); ctx.fill(); // the one wing left
  const g = ctx.createLinearGradient(0, -16, 0, 16); g.addColorStop(0, '#9aa496'); g.addColorStop(1, '#4e584c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-36, -12); ctx.lineTo(18, -15); ctx.quadraticCurveTo(36, 0, 18, 15); ctx.lineTo(-36, 12); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2a2e28'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#1c1e1a'; ctx.beginPath(); ctx.moveTo(-36, -12); ctx.lineTo(-24, -6); ctx.lineTo(-30, 2); ctx.lineTo(-22, 9); ctx.lineTo(-36, 12); ctx.closePath(); ctx.fill(); // torn tail
  ctx.fillStyle = '#c84a2a'; ctx.fillRect(-6, -14, 5, 28); ctx.fillStyle = 'rgba(30,30,30,.55)'; ctx.beginPath(); ctx.arc(4, 4, 9, 0, TAU); ctx.fill(); // band and a scorch
  ctx.fillStyle = '#2e5a6a'; ctx.beginPath(); ctx.moveTo(16, -9); ctx.quadraticCurveTo(28, 0, 16, 9); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#5c6440'; ctx.fillRect(-6, 18, 18, 12); ctx.fillStyle = q.done ? '#3a3f2e' : '#d8c048'; ctx.fillRect(-6, 23, 18, 2); // cargo crate thrown clear
  ctx.restore();
  if (!q.done && Math.sin(t * 9 + q.ang) > 0.3) { ctx.fillStyle = '#ffb04a'; ctx.beginPath(); ctx.arc(q.x - Math.cos(q.ang) * 28, q.y - Math.sin(q.ang) * 28, 2, 0, TAU); ctx.fill(); } // sparks
  if (q.on && !q.done) { ctx.strokeStyle = '#b8e08a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(q.x, q.y, 48, -Math.PI / 2, -Math.PI / 2 + q.prog * TAU); ctx.stroke(); }
  const dd = d2(p.x, p.y, q.x, q.y);
  if (dd < 300 * 300) poiLabel(q, q.done ? 'COURIER · EMPTY' : q.on ? 'SEARCHING…' : dd < 70 * 70 ? usePrompt() + ' SEARCH THE WRECK' : 'DOWNED COURIER', -48);
}
/* lights for renderLighting (from objLights) */
function poiLights(L, E) {
  const P = G.world.pois; if (!P) return;
  const t = G.t;
  for (const q of P) {
    if (q.k === 'battery') {
      if (!q.done) for (const s of q.shells) if (!s.carried && !s.loaded) E(s.x, s.y + v25Lift(8), 7, '255,190,100', 0.5 + 0.3 * Math.sin(t * 4 + s.rot));
      if (q.done) E(q.x - Math.cos(q.aim) * 10, q.y - Math.sin(q.aim) * 10 + v25Lift(35), 6, '255,180,80', 0.8);
      if (q.kick > 0.5) L(q.x + Math.cos(q.aim) * 64, q.y + Math.sin(q.aim) * 64, 200, '255,200,130', q.kick);
    } else if (q.k === 'mast') {
      const live = q.on || q.done; L(q.x, q.y, live ? 160 : 70, '127,224,255', live ? 0.45 : 0.15); E(q.x, V25.on ? q.y + v25Lift(130) : q.y - 24, 6, '127,224,255', live ? 1 : 0.25);
    } else if (q.k === 'vault') {
      L(q.x, q.y, 120, q.open ? '224,184,255' : '255,90,70', q.open ? 0.4 : 0.2); if (!V25.on || Math.sin(q.ang) > -0.1) E(q.x + Math.cos(q.ang) * 44, q.y + Math.sin(q.ang) * 44 + v25Lift(27), 10, q.open ? '224,184,255' : '255,80,60', 0.5);
    } else if (q.k === 'wreck' && !q.done) { L(q.x, q.y, 110, '255,170,80', 0.25 + 0.1 * Math.sin(t * 7)); E(q.x - Math.cos(q.ang) * 28, q.y - Math.sin(q.ang) * 28 + v25Lift(24), 8, '255,170,80', 0.6); }
  }
}
