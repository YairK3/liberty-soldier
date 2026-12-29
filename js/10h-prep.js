/* ===================== Mission Prep and kit readiness (drawn by 10e-loadout.js, styles in prep.css) =====================
   MISSION PREP: the briefing column (prepMissionHtml: objectives with a line each, the drop-zone map, enemy intel,
   conditions), what is at stake (prepStakeHtml) and a line of story intel (prepStoryHtml).
   SQUAD LOADOUT: how the current kit stands up to this planet (prepThreats → prepReady, shown by prepReadyHtml), a suggested
   kit with undo (prepSuggest), NEW marks (SAVE.loSeen) and the card order inside a family (prepOrder).
   The numbers come from WEAPONS, TURRET_DEF, EMP_DEF, TOWER_DEF, PACKS and THROWABLES; strikes keep theirs in the code that drops
   them (05-callins triggerCallinRaw, 05d-arsenal arsTrigger), so PREP_STRIKE repeats those: update it when a strike changes. */

/* ---------- who you will meet ---------- */
/* portraits: assets/painted/intel.webp, one square per id in this order, baked by tools/bake/intel.mjs from the 2.5D art */
const PREP_ART = ['skitter', 'spitter', 'hunter', 'brute', 'charger', 'spewer', 'flyer', 'burrower', 'titan', 'bailiff', 'shear', 'assessor', 'levy', 'lien', 'assessor+big', 'sforza', 'refrain', 'surety', 'legato', 'auditor', 'notary'];
const PREP_UNIT = { // what it does, then where to hit it
  skitter: ['Runs in and bites, always in numbers.', 'No armour. Spread fire and fire itself clear them.'],
  spitter: ['Keeps its distance and spits bile.', 'No armour. Shoot it before it settles.'],
  hunter: ['Crouches, then leaps at you in packs.', 'No armour. Dive as it crouches.'],
  brute: ['Heavy front plates and a short charge.', 'Weak spot: the glowing back. Any gun hurts it there.'],
  charger: ['Runs straight at you and cannot turn.', 'Weak spot: the back. Sidestep, let it pass, then shoot.'],
  spewer: ['Lobs bile from far off. Leave the marked ground.', 'Soft from the side and behind.'],
  flyer: ['Circles overhead and dives.', 'No armour, but mines and mortars miss it.'],
  burrower: ['Tunnels under you and bursts out.', 'Safe underground. Move off the swelling soil, then hit it from behind.'],
  titan: ['A walking fortress with a sweeping bile beam.', 'Weak spot: the open mouth while it fires. Bring anti-tank weapons.'],
  bailiff: ['Stands off and fires in turns with its squad.', 'No armour. Break its line of sight.'],
  shear: ['Sprints in with spinning blades.', 'No armour. Keep it at range.'],
  assessor: ['Armoured front and a heavy gun that spins up.', 'Weak spot: the core on its back.'],
  levy: ['Fires rockets at the ground you stand on.', 'Soft from the side and behind.'],
  lien: ['A drone that harries you from above.', 'No armour, but mines and mortars miss it.'],
  'assessor+big': ['An oversized Assessor. Guards the pickup.', 'Weak spot: the core on its back.'],
};
Object.assign(PREP_UNIT, { // special types (docs/enemies.md)
  sforza: ['Digs in beside you, swells and bursts.', 'Shoot it inside its own pack: the burst hurts them too.'],
  refrain: ['Its song heals the pack and drives it on.', 'Kill it first. Hitting it mid-song breaks the song.'],
  legato: ['Climbs cliffs and snares you in resin.', 'Dive to break free. It is weak up close.'],
  surety: ['A walking shield the others hide behind.', 'Go round it, or break the shield with heavy weapons.'],
  auditor: ['Snipes along a red beam from far off.', 'Break the line when the beam locks. Shoot the lens.'],
  notary: ['Plants automatic guns and welds the heavies.', 'Kill it and its guns shut down.'],
});
const PREP_PEN = ['NONE', 'LIGHT', 'MEDIUM', 'HEAVY', 'ANTI-TANK'];
/* the unit types of a mission, most common first. The levels match alienType (04-entities) and machType (04f); logic.mjs compares them */
function prepUnits(faction, level, o = {}) {
  const L = lvlScale(level), u = (id, share, big) => { const d = ALIENS[id], f = Math.max(d.armor || 0, d.front || 0); return { id: big ? id + '+big' : id, name: big ? d.name + ' Prime' : d.name, armour: f, body: d.armor || 0, rear: !!d.rear, back: d.back, fly: !!d.fly, heavy: f >= 3 || !!big, share }; };
  const sp = specialRoster(level, faction).map(id => u(id, 6));
  if (faction === 'tithe') return [u('bailiff', 40), u('shear', 30), u('assessor', 8), L >= 3 && u('levy', 5), L >= 3 && u('lien', 5), o.titan !== false && level >= 4 && u('assessor', 1, true), ...sp].filter(Boolean);
  return [u('skitter', 50), u('spitter', 22), u('hunter', 15), u('brute', 8), L >= 2 && u('charger', 5), L >= 3 && u('spewer', 5), (L >= 3 || o.roost) && u('flyer', 4), L >= 4 && u('burrower', 3), o.titan !== false && level >= 4 && u('titan', 1), ...sp].filter(Boolean);
}

/* ---------- readiness: what a kit can do against a planet (pure, tested in logic.mjs) ---------- */
const PREP_ROWS = [ // k, label, glyph (24×24)
  ['crowd', 'CROWDS', '<path d="M5 8a3 3 0 1 1 6 0 3 3 0 0 1-6 0zM13 8a3 3 0 1 1 6 0 3 3 0 0 1-6 0zM2 20c0-5 2-7 6-7s4 2 4 2 0-2 4-2 6 2 6 7z"/>'],
  ['armour', 'ARMOUR', '<path d="M12 2l9 3v7c0 5-4 8-9 10-5-2-9-5-9-10V5zM12 5.200L6 7.200V12c0 3 2 5 6 6.800z"/>'],
  ['holes', 'NESTS', '<path d="M2 20c2-8 5-12 10-12s8 4 10 12h-6c0-4-1.500-6-4-6s-4 2-4 6z"/><path d="M11 1h2v5h-2zM5 3l1.500-1.300L9 5 7.500 6zM19 3l-1.500-1.300L15 5l1.500 1z"/>'],
  ['air', 'AIR', '<path d="M12 9l3 3-3 8-3-8zM10 9C7 3 4 3 1 5c4 0 5 4 8 7zM14 9c3-6 6-6 9-4-4 0-5 4-8 7z"/>'],
  ['deny', 'HOLDING', '<path d="M11 2h2v5h-2zM11 17h2v5h-2zM2 11h5v2H2zM17 11h5v2h-5zM12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/>'],
  ['heavy', 'HEAVIES', '<path d="M4 4l5 3h6l5-3-1 9-4 7H9l-4-7zM8 11l3 2-3 1zM16 11l-3 2 3 1z"/>'],
];
/* what each strike and helper brings, from its numbers in the code: pen = armour it beats (9 ignores armour), then points 0-3 */
const PREP_STRIKE = {
  strafe: { pen: 3, crowd: 2, holes: 1, air: 1 }, // 10 blasts r 52, 150 damage
  precision: { pen: 4, crowd: 1, holes: 2, heavy: 2 }, // one blast r 75, 1100
  cluster: { pen: 3, crowd: 3, holes: 1, air: 1 }, // 22 blasts r 50, 130
  napalm: { pen: 9, crowd: 3, deny: 2 }, // 7 fires r 50 for 8 s, fire ignores armour
  heavy: { pen: 5, crowd: 2, holes: 3, heavy: 3 }, // one blast r 150, 1500
  barrage: { pen: 4, crowd: 3, holes: 3, deny: 1, heavy: 2 }, // 14 blasts r 85, 320 over 6 s
  laser: { pen: 9, crowd: 2, holes: 1, heavy: 2 }, // 8 s, 520/s, ignores armour
  gas: { pen: 9, crowd: 3, deny: 2 }, // 32/s for 10 s, slows
  stun: { crowd: 1, deny: 2 }, // no damage
  creep: { pen: 4, crowd: 3, holes: 3, deny: 1, heavy: 2 }, // 27 blasts r 75, 300 over 8 s
  lance: { pen: 9, heavy: 3 }, // 3500 to one heavy
  veil: { deny: 1 }, flare: {}, resupply: { nade: 1 }, // resupply and the supply pack refill grenades
  mines: { pen: 4, crowd: 2, deny: 3 }, // 14 blasts r 62, 280; flyers pass over
  shield: { deny: 2 }, barrier: { deny: 2 },
  walker: { pen: 5, crowd: 2, holes: 2, air: 2, heavy: 2 }, rover: { pen: 2, crowd: 2, air: 2 },
  // the arsenal (05g): from its numbers
  singular: { pen: 4, crowd: 3, holes: 1, deny: 2, heavy: 1 }, mirror: { pen: 9, crowd: 3, deny: 1, heavy: 2 }, burrower: { pen: 5, crowd: 1, holes: 3 }, gunship: { pen: 3, crowd: 3, air: 2, deny: 3, heavy: 1 },
  brazier: { pen: 9, crowd: 3, deny: 3 }, tripfence: { pen: 4, crowd: 2, deny: 3 }, effigy: { crowd: 2, deny: 3 },
  harpoon: { pen: 4, deny: 1, heavy: 1 }, disc: { pen: 3, crowd: 3, heavy: 1 }, cryo: { pen: 9, crowd: 3, deny: 2, heavy: 2 },
  cloakpack: {}, hoverpack: {}, rackpack: { pen: 4, crowd: 1, heavy: 2 },
  skiff: { pen: 2, crowd: 2, air: 2 }, bulwarkmech: { pen: 9, crowd: 3, deny: 3 },
  jump: {}, shieldpack: {}, pavise: {}, supplypack: { nade: 1 }, dog: { pen: 2, crowd: 1, air: 2, deny: 1 },
};
/* points a gun earns, from its stats */
function prepGun(d) {
  const every = Math.max(d.rate, d.w2 === 'charge' ? d.charge + d.cool : d.w2 === 'tube' ? 30 : d.mag === 1 && !d.w2 ? d.reload || 0 : 0);
  const dps = (d.w2 === 'beam' ? d.dmgMax : (d.dmg || 0) * (d.pellets || 1) / every), one = Math.max(d.dmg || 0, d.impact || 0), r = d.blast ? d.blast.r : 0;
  const pen = d.pen == null ? 9 : Math.max(d.pen, d.impact ? d.ipen || 5 : 0);
  return {
    pen, crowd: d.flame || d.arc ? 3 : d.lock || d.w2 === 'tube' ? 0 : r ? (r >= 60 ? 2 : 1) + (d.mag > 1 ? 1 : 0) : d.w2 === 'beam' ? 2 : dps >= 400 ? 3 : dps >= 300 ? 2 : dps >= 150 ? 1 : 0,
    holes: r ? (d.mag > 1 || r >= 80 ? 3 : 2) : 0, // only blasts close a hole
    air: d.lock || d.flame ? 0 : r ? (r < 40 ? 2 : 0) : d.arc ? 3 : d.w2 ? 1 : d.pellets || d.rate < 0.12 ? 3 : 2,
    heavy: pen >= 4 && one >= 400 ? (one >= 900 || d.impact && d.mags > 4 ? 3 : 2) : d.flame ? 1 : 0,
  };
}
function prepCaps(id) { // a stratagem, a gun or a throwable id → { pen, crowd, holes, air, deny, heavy, nade }
  const c = CALLIN_BY_ID[id];
  if (PREP_STRIKE[id]) return PREP_STRIKE[id];
  if (c && TURRET_DEF[c.pod]) return { sentry: { pen: 2, crowd: 2, air: 2, deny: 3 }, mortar: { pen: 4, crowd: 3, deny: 3 }, rsentry: { pen: 4, crowd: 1, deny: 2, heavy: 3 } }[c.pod] || { deny: 2 };
  if (c && EMP_DEF[c.pod]) { const e = EMP_DEF[c.pod]; return e.kind === 'gun' ? { pen: e.pen, crowd: 3, air: 2, deny: 2 } : { pen: 5, crowd: 1, holes: 2, deny: 2, heavy: 3 }; }
  if (c && TOWER_DEF[c.pod]) return { pen: TOWER_DEF[c.pod].pen, crowd: 3, air: 2, deny: 3 };
  if (c && c.caps) return c.caps; // new gear can state its own points
  const w = WEAPONS[c ? c.pod : id];
  return w ? prepGun(w) : c && c.cat === 'strike' ? { pen: 3, crowd: 2, holes: 1 } : c && c.cat === 'defense' ? { pen: 2, crowd: 1, deny: 2 } : {};
}
/* the planet's demands: { rows: { k: need }, front: the toughest front plate's unit, ... } */
function prepThreats(w, level, di) {
  const boss = w.main === 'boss' && w.colo ? COLO[w.colo.kind].name : '', units = prepUnits(w.faction, level, { roost: !!w.roost });
  const holes = (w.nests || []).reduce((n, q) => n + q.holes.length, 0), L = lvlScale(level), flyer = units.find(u => u.fly);
  const tough = units.filter(u => !/\+big$/.test(u.id) && u.id !== 'titan').sort((a, b) => b.armour - a.armour)[0], big = units.find(u => u.id === 'titan' || /\+big$/.test(u.id));
  const hold = ['uplink', 'cells', 'erad', 'evac'].includes(w.main) || !!w.sabotage;
  return {
    rows: { crowd: 4 + (L >= 5 ? 1 : 0) + (di >= 2 ? 1 : 0), armour: 3, holes: w.nestFree ? 0 : holes > 14 ? 4 : 3, air: flyer ? (w.roost ? 4 : 3) : 0, deny: w.main === 'erad' ? 5 : hold ? 3 : 2, heavy: boss ? 5 : big ? 3 : 0 },
    front: tough.armour, tough: tough.name, small: units[0].name, flyer: flyer ? flyer.name : '', big: boss || (big ? big.name : ''), boss: !!boss,
    holes, nests: (w.nests || []).length, hole: w.faction === 'tithe' ? 'vent' : 'nest hole', flak: (w.outposts || []).some(q => q.k === 'aa'), hold,
  };
}
const prepSeals = id => !!(THROWABLES[id] && THROWABLES[id].seal);
const prepAn = s => (/^[aeiou]/i.test(s) ? 'an ' : 'a ') + s;
/* kit = { loadout: [ids], primary, sidearm, nade, nades: carried } → [{ k, need, have, state: 'ok' | 'thin' | 'gap' | 'none', text, by: [ids] }] */
function prepReady(kit, t) {
  const guns = [kit.primary, kit.sidearm].filter(Boolean), all = guns.concat(kit.loadout), refill = kit.loadout.some(id => prepCaps(id).nade), seal = prepSeals(kit.nade);
  return PREP_ROWS.map(([k]) => {
    const need = t.rows[k]; let have = 0; const by = [];
    const add = (id, v) => { if (v > 0) { have += v; by.push(id); } };
    if (need) {
      for (const id of all) {
        const c = prepCaps(id), side = id === kit.sidearm;
        if (k === 'armour') add(id, !(c.pen >= t.front) || side ? 0 : c.pen === t.front ? 1 : CALLIN_BY_ID[id] && CALLIN_BY_ID[id].cat === 'strike' ? 2 : 3); // equal penetration does half damage; a strike is not always ready
        else add(id, side ? (k === 'air' ? 1 : 0) : c[k] || 0);
      }
      if (k === 'holes' && seal) add(kit.nade, (kit.nades >= 4 ? 2 : 1) + (refill ? 1 : 0));
      if (k === 'armour' && seal) add(kit.nade, 1); // a grenade's blast beats plate, but you carry few
      if (k === 'crowd' && (seal || kit.nade === 'stunnade')) add(kit.nade, 1);
    }
    const state = !need ? 'none' : have >= need ? 'ok' : have > 0 ? 'thin' : 'gap';
    return { k, need, have, by, state, text: prepSay(k, state, t, by, kit) };
  });
}
function prepSay(k, state, t, by, kit) {
  const nadeOnly = by.length === 1 && by[0] === kit.nade, gunOnly = by.length && by.every(id => id === kit.primary || id === kit.sidearm);
  const S = {
    crowd: ['Nothing here thins out a swarm of ' + t.small + 's.', gunOnly ? 'Only your rifle stands against a swarm of ' + t.small + 's.' : 'Light on answers for a swarm of ' + t.small + 's.', 'Ready for a swarm of ' + t.small + 's.'],
    armour: ['Nothing here cracks ' + prepAn(t.tough) + '\'s armour.', nadeOnly ? 'Only grenades crack ' + prepAn(t.tough) + '\'s armour.' : 'Little here cracks ' + prepAn(t.tough) + '\'s armour.', 'Cracks ' + prepAn(t.tough) + '\'s front plates.'],
    holes: ['Nothing here seals a ' + t.hole + '.', nadeOnly ? 'Only grenades to seal ' + t.holes + ' ' + t.hole + 's.' : 'Not much to seal ' + t.holes + ' ' + t.hole + 's with.', 'Enough explosives for ' + t.holes + ' ' + t.hole + 's.'],
    air: ['Nothing here reaches ' + t.flyer + 's in the air.', 'Few answers to ' + t.flyer + 's in the air.', 'Reaches ' + t.flyer + 's in the air.'],
    deny: ['Nothing here holds ground while you wait.', t.hold ? 'Thin cover for the ground you must hold.' : 'Thin cover for the wait at the pad.', 'Holds ground while you wait.'],
    heavy: [t.boss ? 'Nothing here hurts the ' + t.big + '.' : 'Nothing here brings down ' + prepAn(t.big) + '.', t.boss ? 'Too little here for the ' + t.big + '.' : 'Little here brings down ' + prepAn(t.big) + '.', t.boss ? 'Can bring down the ' + t.big + '.' : 'Can bring down ' + prepAn(t.big) + '.'],
  };
  if (state === 'none') return { holes: 'Nests are optional on this mission.', air: 'No flyers reported.', heavy: 'No giants reported.' }[k] || '';
  return S[k][{ gap: 0, thin: 1, ok: 2 }[state]].replace('your rifle', 'your ' + (gunOnly && kit.primary ? { rifle: 'rifle', shotgun: 'shotgun', smg: 'SMG', dmr: 'marksman rifle' }[kit.primary] || 'gun' : 'rifle'));
}
/* the row that needs work most: gaps first, then thin ones by how short they are */
function prepWorst(rows) {
  const bad = rows.filter(r => r.state === 'gap' || r.state === 'thin'), rank = r => (r.state === 'gap' ? 10 : 0) + 1 - r.have / r.need;
  return bad.sort((a, b) => rank(b) - rank(a))[0] || null;
}
const prepScore = (kit, t) => prepReady(kit, t).reduce((s, r) => s + (r.need ? Math.min(1, r.have / r.need) + (r.have > 0 ? 0.35 : 0) : 0), 0);
/* five stratagems from pool (unlocked ids) that cover the planet best: greedy, one support weapon, backpack and vehicle at most,
   fewer jet strikes where flak waits. What you already carry wins ties and keeps its slot. */
function prepSuggest(kit, t, pool, n) {
  const nade = prepSeals(kit.nade) || !t.rows.holes ? kit.nade : 'frag', base = { primary: kit.primary, sidearm: kit.sidearm, nade, nades: kit.nades };
  const pick = pool.includes('resupply') ? ['resupply'] : [], kind = id => { const c = CALLIN_BY_ID[id]; return c.pod === 'walker' || c.pod === 'rover' ? 'v' : c.cat === 'weapon' ? 'w' : c.cat === 'pack' ? 'p' : ''; };
  const bulk = id => { const c = prepCaps(id); return Math.min(c.pen || 0, 5) + (c.crowd || 0) + (c.holes || 0) + (c.air || 0) + (c.deny || 0) + (c.heavy || 0); };
  while (pick.length < n) {
    const s0 = prepScore({ ...base, loadout: pick }, t); let best = null, bs = -1;
    for (const id of pool) {
      if (pick.includes(id) || (kind(id) && pick.some(q => kind(q) === kind(id)))) continue;
      const c = CALLIN_BY_ID[id], s = (prepScore({ ...base, loadout: pick.concat(id) }, t) - s0) * (c.falcon && t.flak ? 0.7 : 1) + bulk(id) * 0.02 + (kit.loadout.includes(id) ? 0.06 : 0);
      if (s > bs) { bs = s; best = id; }
    }
    if (!best) break; pick.push(best);
  }
  const slots = Array.from({ length: n }, (_, i) => (pick.includes((kit.slots || kit.loadout)[i]) ? (kit.slots || kit.loadout)[i] : null)), rest = pick.filter(id => !slots.includes(id));
  return { slots: slots.map(s => s || rest.shift() || null), nade };
}

/* ---------- readiness on SQUAD LOADOUT ---------- */
const PREP = { undo: null, w: null, t: null, key: '', rows: null, map: null, mapW: null, mapK: '', seenT: 0 };
function prepKit() { return { loadout: LO.slots ? LO.slots.filter(Boolean) : SAVE.loadout, slots: LO.slots, primary: primaryId(), sidearm: sidearmId(), nade: nadeId(), nades: maxNades() }; }
function prepT() { // the threats of the picked planet
  const di = G.diffIdx | 0; if (PREP.w !== G.world || PREP.di !== di) { PREP.w = G.world; PREP.di = di; PREP.t = prepThreats(G.world, G.world.level, di); } return PREP.t;
}
function prepRows() { const kit = prepKit(), key = [G.world.level, G.diffIdx, kit.loadout, kit.primary, kit.sidearm, kit.nade, kit.nades].join(); if (key !== PREP.key || PREP.rw !== G.world) { PREP.key = key; PREP.rw = G.world; PREP.rows = prepReady(kit, prepT()); } return PREP.rows; }
const prepName = id => (CALLIN_BY_ID[id] || THROWABLES[id] || WEAPONS[id] || { name: id }).name;
/* the rows a stratagem would lift from gap or thin, for its card dot and the info column */
function prepLifts(id) {
  if (LO.slots && LO.slots.includes(id)) return [];
  const c = prepCaps(id), t = prepT();
  return prepRows().filter(r => (r.state === 'gap' || r.state === 'thin') && (r.k === 'armour' ? c.pen >= t.front : (c[r.k] || 0) >= (r.state === 'gap' ? 1 : 2))).map(r => r.k);
}
const prepLabel = k => PREP_ROWS.find(r => r[0] === k)[1];
function prepLine() { // [class, sentence] for the readout's one line
  const rows = prepRows(), w = prepWorst(rows), t = prepT(), jets = prepKit().loadout.filter(id => CALLIN_BY_ID[id].falcon).length;
  if (w) return [w.state, w.text];
  if (t.flak && jets) return ['thin', 'Flak sites down there shoot down jet strikes thrown near them.'];
  return ['ok', 'This kit answers everything we expect down there.'];
}
function prepReadyInner() {
  const [cls, line] = prepLine(), lab = { ok: 'Ready', thin: 'Thin', gap: 'Gap', none: 'Not needed here' };
  return '<div class="pr-cells">' + prepRows().map(r => {
    const g = PREP_ROWS.find(q => q[0] === r.k), on = !r.need ? 0 : Math.max(r.have > 0 ? 1 : 0, Math.min(3, Math.floor(r.have / r.need * 3)));
    const tip = g[1] + ' · ' + lab[r.state] + '&#10;' + r.text + (r.by.length ? '&#10;From: ' + r.by.map(prepName).join(', ') : '');
    return '<div class="pr-c ' + r.state + '" data-row="' + r.k + '" data-tip="' + tip + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + g[2] + '</svg><b>' + (r.k === 'heavy' && prepT().boss ? 'BOSS' : g[1]) + '</b><span class="pr-t" aria-label="' + lab[r.state] + '">' + [0, 1, 2].map(i => '<i' + (i < on ? ' class="on"' : '') + '></i>').join('') + '</span></div>';
  }).join('') + '</div><div class="pr-foot"><p class="pr-say ' + cls + '" role="status">' + line + '</p>' +
    '<button class="t-btn slate" id="loSuggest" data-nav data-tip="' + (PREP.undo ? 'Put back the kit you had' : 'Fill the slots from what you own to suit this planet. Press again to undo') + '">' + TERM.kc('R') + (PREP.undo ? 'UNDO' : 'SUGGEST KIT') + '</button>' +
    '<button class="t-btn slate" id="loPresets" data-nav data-tip="Save this kit or load a saved one (shared with the Armory)">' + TERM.kc('P') + 'PRESETS</button></div>';
}
function prepReadyHtml() { return '<div class="pr-box" id="loReady" aria-label="Kit readiness for this planet">' + prepReadyInner() + '</div>'; }
function prepReadySync() {
  const el = $('loReady'); if (!el) return;
  const a = document.activeElement, id = a && el.contains(a) ? a.id : '';
  el.innerHTML = prepReadyInner(); MTIP.prepare();
  if (id && $(id)) $(id).focus({ preventScroll: true });
}
/* R: fill the slots for this planet; R again puts the old kit back */
function prepSuggestToggle() {
  AU.init();
  if (PREP.undo) {
    const u = PREP.undo; PREP.undo = null; LO.slots = u.slots; LO.active = u.active; SAVE.nade = u.nade;
    AU.play('beep', 1); loCommit(); loRefresh(); TERM.toast('Your kit is back'); return;
  }
  const kit = prepKit(), pool = CALLINS.filter(c => loPickable(c) && isUnlocked(c.id)).map(c => c.id), s = prepSuggest(kit, prepT(), pool, MAX_LOADOUT);
  if (s.slots.join() === LO.slots.join() && s.nade === kit.nade) { AU.play('beep', 2); TERM.toast('Your kit already suits this planet'); return; }
  const undo = { slots: LO.slots.slice(), active: LO.active, nade: SAVE.nade };
  LO.slots = s.slots; LO.active = loFirstEmpty(LO.slots); SAVE.nade = s.nade; LO.focus = null;
  AU.play('lock', 1); loCommit(); PREP.undo = undo; loRefresh();
  for (const b of LO.root.querySelectorAll('.slo-slot')) if (LO.slots[+b.dataset.slot] !== undo.slots[+b.dataset.slot]) TERM.flash(b);
  TERM.toast('Kit set' + (s.nade !== kit.nade ? ' · Frags equipped' : ''));
}
/* P: the presets of the Armory (12-gear: SAVE.kits), whole kits with weapons and armour */
function prepPresets() { AU.init(); AU.play('beep', 1); G.briefTab = 'loadout'; presetMenu(); }

/* ---------- NEW marks, progress to a locked card, order inside a family ---------- */
function prepSeenInit() { // an old save has looked at everything it owns
  isUnlocked(''); // builds SAVE.unlocked for a save that has none
  if (!Array.isArray(SAVE.loSeen)) SAVE.loSeen = SAVE.unlocked.slice();
  else if (SAVE.loSeen.some(id => !SAVE.unlocked.includes(id))) SAVE.loSeen = SAVE.loSeen.filter(id => SAVE.unlocked.includes(id)); // a restarted campaign locks them again
}
const prepNew = id => Array.isArray(SAVE.loSeen) && !!SAVE.unlocked && SAVE.unlocked.includes(id) && !SAVE.loSeen.includes(id);
function prepSaw(id) { // looked at: the mark goes when you move on to another card
  if (PREP.look && PREP.look !== id && prepNew(PREP.look)) {
    const old = PREP.look; SAVE.loSeen.push(old); saveGame();
    const b = LO.root && LO.root.querySelector('.slo-card[data-id="' + old + '"], .slo-card[data-boost="' + old + '"]'), m = b && b.querySelector('.slo-new'); if (m) m.remove();
  }
  PREP.look = id;
}
const prepFrac = c => { const b = SAVE.samples, need = goalWorth(c); return need ? goalWorth({ c: Math.min(b.c, c.c || 0), r: Math.min(b.r, c.r || 0) }) / need : 1; };
const prepPinned = id => SAVE.goal === id;
/* owned first in their usual order, then locked ones from the one you are closest to paying for */
function prepOrder(list) {
  return list.map((c, i) => ({ c, i, lock: loCost(c.id) })).sort((a, b) => !a.lock !== !b.lock ? (a.lock ? 1 : -1) : a.lock ? prepFrac(b.lock) - prepFrac(a.lock) || goalWorth(a.lock) - goalWorth(b.lock) || a.i - b.i : a.i - b.i).map(x => x.c);
}
function prepCardExtra(id, cost) { // corner marks and the saving bar of a card
  if (cost) return '<i class="slo-prog" style="--f:' + prepFrac(cost).toFixed(3) + '"></i>' + (prepPinned(id) ? '<i class="slo-pin" title="Your goal">' + GOAL_PIN + '</i>' : '');
  return prepNew(id) ? '<i class="slo-new">NEW</i>' : LO.slots.includes(id) || BOOSTERS[id] ? '' : prepLifts(id).length ? '<i class="slo-fit" title="Closes a gap on this planet"></i>' : '';
}
const prepPinHtml = id => goalPinBtn(id, 'slo-pinb'); // beside UNLOCK in the info column (10g-goal: X, or a click)
function prepPinSync() { if (LO.root && LO.root.querySelector('.slo-card')) loRefresh(); } // the pin marks on the cards (called by goalPin)
function prepPin() { // X: the card you are looking at
  const f = LO.hover || LO.focus || '', id = /^b:/.test(f) ? f.slice(2) : (loShown() || {}).id;
  if (!id || !goalCost(id)) return false;
  goalPin(id); return true;
}

/* ---------- MISSION PREP: objectives ---------- */
const PREP_MAIN = { // one line per main objective, by the glyph objRow gets; the full briefing stays in the tip
  uplink: 'Type the code, then hold each dish for 16 s', relay: 'Bring three cores back, then hold the relay', cantor: 'Follow its song and strike its back', nest: 'Blast every hole shut', fab: 'Blast every vent shut', spire: 'Break every prong', extract: 'Call the Heron and hold for 60 s',
  evac: 'Open the shelter and walk them to the lifter', heart: 'Call a Sunder Charge and get clear', blitz: 'Find and seal every nest, fast', camp: 'Hold the field camp against every side', worm: 'Stay out of the red lane, hit the glowing joints', foundry: 'Hit the open belly and the core behind',
  convoy: 'Stay near it and clear the road ahead', heist: 'Take the key plates, then the ledger', drill: 'Keep rig, pumps and power alive for 900 m', skygun: 'Take the gun and fire three shells',
};
const PREP_EXIT = { waveoff: 'The first pad may get too hot. Run for the second', flak: 'Two flak sites cover the pad. Blow them up', laststand: 'The Heron is 2:30 out. Hold the camp', burn: 'Outrun the fire to the pad', wounded: 'It lands damaged. Fix both engines' }; // by w.exit (06g-exits)
function prepObj(cls, icon, title, tip, tag) {
  const many = /^(\d+) × (.+)$/.exec(title); if (many && tag) { title = many[2]; tag = many[1] + ' ' + tag.toLowerCase() + 's'; } // '2 × Redoubt' reads 'Redoubt, 2 sites'
  const w = G.world, main = !tag, sab = w.sabotage && icon === 'relay';
  return '<div class="po ' + cls + (main ? ' main' : '') + '" data-mk="' + icon + '" data-tip="' + (main ? '' : title + '&#10;') + tip + '"><i>' + objIcon(icon) + '</i><span><b>' + title + '</b>' +
    '<small>' + (main ? (sab ? 'Cut both fuses, or hold the hub' : icon === 'extract' && PREP_EXIT[w.exit] || PREP_MAIN[icon] || tip) : tag) + '</small></span></div>';
}
function prepMissionHtml() {
  const w = G.world, need = nestNeed(w), nests = !need ? qmNestRow(prepObj, w) : prepObj('o', w.faction === CODA_ID ? 'spire' : w.faction === MACH_ID ? 'fab' : 'nest', need + (need < w.nests.length ? ' of ' + w.nests.length : '') + ' ' + nestWord(w, w.nests.length), w.nests.reduce((n, q) => n + q.holes.length, 0) + ' openings in all. Grenades dropped in, rockets and heavy strikes close them.');
  const opt = (!need ? nests : '') + (w.optional ? optBrief(prepObj) : '') + roostBrief(prepObj) + radarBrief(prepObj) + coloBrief(prepObj) + outBrief(prepObj);
  return (typeof warAlertHtml === 'function' ? warAlertHtml() : '') + opBriefHtml() +
    '<div class="po-main">' + mainBrief(prepObj) + (!need ? '' : nests) + (EXITS[w.exit] && w.exit !== 'heron' ? exBrief(prepObj) : prepObj('y', 'extract', 'Extract', 'Call the Heron at the pad with ↑ ← ↓ → ↑, hold for ' + (hasBooster('pilot') ? 45 : 60) + ' s, then stand on the ramp')) + '</div>' +
    '<div class="po-opt">' + opt + '</div>' +
    '<div class="pm-row"><section class="pm-map">' + TERM.div('Drop zone', 'Sector scan') + '<div class="pm-view" id="prepMap"><canvas width="720" height="720"></canvas>' + prepMarks() + '</div>' + prepLegend() + '</section>' +
    '<section class="pm-intel">' + TERM.div('Enemy: ' + facInfo(w.faction).name, prepT().boss ? 'Boss world' : '') + prepFoes() + TERM.div('Conditions') + prepCond() + '</section></div>';
}

/* ---------- MISSION PREP: the drop-zone map ---------- */
/* the ground of this very planet, painted once per world: colour, lakes, cracks, rocks, relief in 2.5D */
function prepGround(cv) {
  const w = G.world, S = cv.width, k = S / w.W, g = cv.getContext('2d'), P = w.pal;
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = P.ground; g.fillRect(0, 0, S, S);
  g.save(); g.scale(k, k);
  const r = mulberry32(w.level * 31 + 7);
  for (let i = 0; i < 46; i++) { const x = r() * w.W, y = r() * w.H, R = 200 + r() * 420, q = g.createRadialGradient(x, y, 0, x, y, R), c = i % 2 ? P.haze : P.hazeDark; q.addColorStop(0, 'rgba(' + c + ',' + (i % 2 ? 0.13 : 0.3) + ')'); q.addColorStop(1, 'rgba(' + c + ',0)'); g.fillStyle = q; g.fillRect(x - R, y - R, 2 * R, 2 * R); }
  const blob = (x, y, R, edge) => { g.beginPath(); for (let i = 0; i <= edge.length; i++) { const a = i / edge.length * TAU, q = R * edge[i % edge.length]; if (i) g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); else g.moveTo(x + q, y); } };
  for (const t of w.terr || []) { blob(t.x, t.y, t.R, t.edge); g.fillStyle = { water: 'rgba(60,140,170,.55)', mud: 'rgba(30,20,12,.5)', snow: 'rgba(225,238,250,.4)' }[t.k] || 'rgba(0,0,0,.3)'; g.fill(); }
  g.lineCap = g.lineJoin = 'round';
  for (const c of w.cracks) for (const l of c.lines) { g.beginPath(); g.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) g.lineTo(l[i], l[i + 1]); g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 26; g.stroke(); g.strokeStyle = 'rgba(' + P.crack + ',.75)'; g.lineWidth = 9; g.stroke(); }
  for (const q of w.pools) { blob(q.x, q.y, q.r * 1.15, q.edge); g.fillStyle = P.pool[0]; g.fill(); }
  for (const n of w.nests) { const R = n.creepR * 1.25, q = g.createRadialGradient(n.x, n.y, 0, n.x, n.y, R); q.addColorStop(0, w.faction === MACH_ID ? 'rgba(30,34,40,.75)' : 'rgba(96,36,26,.7)'); q.addColorStop(1, 'rgba(60,20,16,0)'); g.fillStyle = q; g.fillRect(n.x - R, n.y - R, 2 * R, 2 * R); }
  g.restore();
  const hf = w.h25;
  if (hf) { // relief: light from the top left over the height field
    const c = document.createElement('canvas'); c.width = hf.nx; c.height = hf.ny; const q = c.getContext('2d'), im = q.createImageData(hf.nx, hf.ny), H = hf.H;
    for (let y = 1; y < hf.ny; y++) for (let x = 1; x < hf.nx; x++) { const i = y * hf.nx + x, s = clamp((H[i] * 2 - H[i - 1] - H[i - hf.nx]) / 26, -1, 1), j = i * 4; im.data[j] = im.data[j + 1] = im.data[j + 2] = s > 0 ? 255 : 0; im.data[j + 3] = Math.abs(s) * (s > 0 ? 90 : 150); }
    q.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(c, 0, 0, S, S);
  }
  g.save(); g.scale(k, k);
  const rocks = (sh, m, style, al) => { g.fillStyle = style; g.globalAlpha = al; for (const o of w.rocks) { g.beginPath(); for (let i = 0; i < o.out.length; i += 2) g.lineTo(o.x + sh * o.r + o.out[i] * m, o.y + sh * 1.25 * o.r + o.out[i + 1] * m); g.closePath(); g.fill(); } };
  rocks(0.4, 1, '#000', 0.4); rocks(0, 1, 'rgb(' + P.rockDark + ')', 1); rocks(-0.16, 0.66, 'rgb(' + P.rockLight + ')', 0.7);
  g.restore();
  // scan look: darkened toward the edge, a grid square every 600 units like the tactical map
  const v = g.createRadialGradient(S / 2, S / 2, S * 0.3, S / 2, S / 2, S * 0.75); v.addColorStop(0, 'rgba(6,9,14,.24)'); v.addColorStop(1, 'rgba(6,9,14,.72)'); g.fillStyle = v; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(190,215,255,.13)'; g.lineWidth = 1; g.beginPath(); for (let i = 1; i < 6; i++) { const p = Math.round(i * S / 6) + 0.5; g.moveTo(p, 0); g.lineTo(p, S); g.moveTo(0, p); g.lineTo(S, p); } g.stroke();
}
const PREP_MK = { gen: 'relay', cell: 'relay', shelter: 'evac', evacpad: 'evac', heart: 'heart', camp: 'camp', circuit: 'relay', radar: 'poimast', eggs: 'eggs', post: 'post', roost: 'roost' }; // objPoints kinds → glyphs
function prepPlaces() { // [{ x, y, icon, cls, tip }] only what the ship knows before you land
  const w = G.world, out = [], add = (x, y, icon, cls, tip) => out.push({ x, y, icon, cls, tip });
  for (const q of w.outposts || []) add(q.x, q.y, '?', 'q bad', 'Enemy site, not identified');
  for (const q of w.pois || []) if (q.k !== 'mast') add(q.x, q.y, '?', 'q', 'Unknown site');
  for (const n of w.nests) add(n.x, n.y, w.faction === CODA_ID ? 'spire' : w.faction === MACH_ID ? 'fab' : 'nest', 'o', nestWord(w, 1) + ' · ' + n.holes.length + (w.faction === MACH_ID ? ' vents' : ' holes'));
  for (const t of w.terminals) add(t.x, t.y, 'uplink', 'b', 'Uplink ' + t.label);
  if (w.tower) add(w.tower.x, w.tower.y, 'tower', 'o sm', 'Spore tower · jams stratagems near it');
  if (w.blackbox) add(w.blackbox.x, w.blackbox.y, 'blackbox', 'y sm', 'Black box');
  for (const q of objPoints()) {
    if (q[5] === 'ping' || q[5] === 'alpha' || q[5] === 'out') continue; // the Cantor sings only after you land
    const main = q[4] > 1 || q[5] === 'colo'; add(q[0], q[1], q[5] === 'colo' ? w.colo.kind : PREP_MK[q[5]] || 'order', (q[5] === 'colo' || q[5] === 'heart' || q[5] === 'camp' || q[5] === 'roost' ? 'o' : 'b') + (main ? '' : ' sm'), q[3].charAt(0) + q[3].slice(1).toLowerCase());
  }
  add(w.extract.x, w.extract.y, 'extract', 'y', 'Extraction pad'); add(w.start.x, w.start.y, 'lz', 'y lz', 'You land here');
  return out;
}
const PREP_LZ = '<svg viewBox="0 0 48 48"><path d="M24 46L6 20h11V3h14v17h11z"/></svg>';
function prepMarks() {
  const w = G.world;
  return '<span class="pm-g" aria-hidden="true">' + 'ABCDEF'.split('').map(c => '<b>' + c + '</b>').join('') + '</span>' + prepPlaces().map(p =>
    '<span class="pm ' + p.cls + '" data-mk="' + p.icon + '" style="left:' + (p.x / w.W * 100).toFixed(1) + '%;top:' + (p.y / w.H * 100).toFixed(1) + '%" data-tip="' + p.tip + '">' + (p.icon === '?' ? '?' : p.icon === 'lz' ? PREP_LZ : objIcon(p.icon)) + '</span>').join('');
}
function prepLegend() {
  const w = G.world, d = Math.round(Math.hypot(w.start.x - w.extract.x, w.start.y - w.extract.y) / 10);
  return '<div class="pm-leg"><span class="lz"><i></i>Landing</span><span class="ex"><i></i>Extraction · ' + d + ' m</span><span class="un"><i>?</i>Not identified</span></div>' + (w.main === 'alpha' ? '<p class="pm-note">The Cantor moves. Its song shows on your map once you land.</p>' : '');
}

/* ---------- MISSION PREP: enemies and conditions ---------- */
function prepFoes() {
  const w = G.world, t = prepT(), pips = n => '<span class="pf-a" aria-hidden="true">' + [1, 2, 3, 4].map(i => '<i' + (i <= n ? ' class="on"' : '') + '></i>').join('') + '</span>';
  let h = '';
  if (t.boss) { coloIcons(); h = '<div class="pf boss" data-tip="' + BOSS_TIP[w.colo.kind] + '"><span class="pf-i">' + objIcon(w.colo.kind) + '</span>' + pips(4) + '<b>' + COLO[w.colo.kind].name + '</b></div>'; }
  for (const u of prepUnits(w.faction, w.level, { roost: !!w.roost })) {
    const x = PREP_UNIT[u.id], i = PREP_ART.indexOf(u.id);
    h += '<div class="pf' + (u.heavy ? ' hv' : '') + '" data-tip="' + u.name + ' · Armour ' + u.armour + (u.armour ? ' (' + PREP_PEN[u.armour].toLowerCase() + ')' : '') + (u.fly ? ' · Flies' : '') + '&#10;' + x[0] + '&#10;' + x[1] + '"><span class="pf-i"><svg viewBox="0 0 48 48">' + OBJ_ICON[w.faction === MACH_ID ? 'fab' : 'cantor'] + '</svg><i class="pf-p" style="--i:' + i + ';--n:' + (PREP_ART.length - 1) + '"></i></span>' + pips(u.armour) + '<b' + (u.name.length > 8 ? ' class="ln"' : '') + '>' + u.name.replace('Bile ', '').replace('Assessor Prime', 'Prime') + '</b></div>';
  }
  return '<div class="pf-row">' + h + '</div>';
}
const PREP_COND = { // what it does to you, in a line; the longer text stays in the tip
  ion: 'Stratagems cut out for 15 s at a time', meteor: 'Rocks fall in the open. They hurt bugs too', heat: 'Stamina returns at half speed. Caches hold half', tremor: 'Quakes slow you and wake the ground', firewhirl: 'Pillars of fire roam. Dive to put yourself out', acidrain: 'Rain burns in the open. Shelter by big rocks', cryo: 'Bursting vents slow you. Listen for the hiss',
  fog: 'Short sight for you and for them', blizzard: 'Short sight, strong wind, slower stamina', ashstorm: 'Gusts blind both sides, with a warning', duststorm: 'Gusts blind both sides, with a warning',
  dawn: 'Gets brighter as you fight', day: 'They spot you from a little farther', dusk: 'Night falls during the mission', night: 'Dark. Easier to sneak, harder to aim',
};
OBJ_ICON.fog = '<path d="M8 12h26v5H8zM14 21h30v5H14zM4 30h28v5H4z"/><path class="h" d="M38 12h6v5h-6zM4 21h6v5H4zM36 30h8v5h-8z"/>';
const PREP_SUN = { dawn: 'dusk', day: 'sun', dusk: 'dusk', night: 'moon' };
function prepCond() {
  const w = G.world, row = (cls, col, icon, name, k, tip) => '<div class="pc ' + cls + '" style="--hz:' + col + '" data-tip="' + tip + '"><i>' + objIcon(icon) + '</i><span><b>' + name + '</b><small>' + PREP_COND[k] + '</small></span></div>';
  let h = ''; const H = HAZARDS[w.hazard], W = WEATHER[w.weather], T = TOD[w.tod]; envIcons();
  if (H) h += row('hz', H.col, 'hazard', H.name, w.hazard, H.desc);
  if (W) h += row('', W.col, 'fog', W.name, w.weather, W.desc);
  if (T) h += row('', '#c8d6ea', PREP_SUN[w.tod], T.name + ' · ' + fmtHour(w.hour), w.tod, T.desc);
  if (w.sabotage) h += '<div class="pc" style="--hz:#5affc8" data-tip="Sprint on metal and patrols hear you. Sneak around the gates or blast a shortcut. Unseen fuse overrides grant a rare sample."><i>' + objIcon('fab') + '</i><span><b>Industrial decks</b><small>Metal floors carry the sound of a sprint</small></span></div>';
  if (!H && !W) h += '<div class="pc" style="--hz:#7dff8a"><i>' + objIcon('extract') + '</i><span><b>Clear skies</b><small>No hazards reported</small></span></div>';
  return '<div class="pc-list">' + h + '</div>';
}

/* ---------- MISSION PREP: what is at stake, story ---------- */
function prepMedals(w) { const n = w.nests.length; return { gold: (8 + n) * 60, silver: (12 + n) * 60 }; } // the limits of endMission (06-mission)
function prepStakeHtml() {
  const w = G.world, m = prepMedals(w), best = !G.daily && SAVE.medals && SAVE.medals[SAVE.level], rank = { bronze: 1, silver: 2, gold: 3 };
  const row = (k, txt) => '<li class="' + k + (best && rank[best] >= rank[k] ? ' won' : '') + '"><i></i><b>' + k.toUpperCase() + '</b><span>' + txt + '</span></li>';
  const W = warState(), P = warPlanets(W.s), i = warIndexOf(SAVE.level), open = i >= 0 && warStateOf(W, P, i) !== 'liberated';
  let sc = 0, sr = 0; for (const q of w.samples) if (q.rare) sr++; else sc++;
  return '<div class="t-panel slo-kit ps">' + TERM.div('At stake', best ? 'Best: ' + best : 'No medal yet') +
    '<ul class="ps-m">' + row('gold', 'No deaths, under ' + fmtTime(m.gold)) + row('silver', '2 deaths at most, under ' + fmtTime(m.silver)) + row('bronze', 'Get out alive') + '</ul>' +
    (i >= 0 ? '<p class="ps-w' + (open ? ' on' : '') + '">' + warStepText(W, P, i) + '</p>' : '') +
    '<p class="ps-s" data-tip="Pick them up and get out alive to bank them. Caches and sites hold more"><span>Samples on the ground</span><b><span>' + sc + TERM.glyph('sample-c') + '</span>' + (sr ? '<span>' + sr + TERM.glyph('sample-r') + '</span>' : '') + '</b></p></div>';
}
function prepStoryHtml() { // one line of the campaign's story, under the planet
  const w = G.world, s = w.faction === MACH_ID ? titheIntel(w.level) : storyIntel(), m = /^([^:]+): "(.*)"$/.exec(s) || ['', '', s];
  return '<blockquote class="ps-q">' + (m[1] ? '<cite>' + m[1] + '</cite>' : '') + '<p>' + m[2] + '</p></blockquote>';
}
function bindPrepMission(el) {
  const cv = el.querySelector('#prepMap canvas'), map = $('prepMap');
  if (cv) { // the ground is painted once per world and kept
    if (PREP.mapW !== G.world || !PREP.map) { PREP.map = document.createElement('canvas'); PREP.map.width = PREP.map.height = 720; prepGround(PREP.map); PREP.mapW = G.world; }
    cv.getContext('2d').drawImage(PREP.map, 0, 0);
  }
  if (!PREP.art) { PREP.art = new Image(); PREP.art.onload = () => { PREP.artOk = true; document.querySelectorAll('.pf-row').forEach(e => e.classList.add('art')); }; PREP.art.src = 'assets/painted/intel.webp'; }
  if (PREP.artOk) el.querySelector('.pf-row')?.classList.add('art');
  // an objective tile lights its places on the map, and a place lights its tile
  const light = k => { for (const m of el.querySelectorAll('[data-mk]')) m.classList.toggle('hl', !!k && k !== '?' && m.dataset.mk === k); if (map) map.classList.toggle('dimmed', !!k && k !== '?' && !!map.querySelector('.hl')); };
  const over = e => { const t = e.target.closest && e.target.closest('[data-mk]'); light(t ? t.dataset.mk : ''); };
  el.addEventListener('mouseover', over); el.addEventListener('focusin', over); el.addEventListener('mouseleave', () => light(''));
}
