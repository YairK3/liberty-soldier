/* ===================== weapon attachments (armory customisation for primaries) =====================
   Each primary has 4 slots (optic, muzzle, magazine, underbarrel). Attachments change the weapon's numbers through a
   modified copy of its WEAPONS entry (attDef), which makeWeapon uses, so every place that reads w.def sees them.
   Unlocks come from weapon level: proficiency (SAVE.wpn[id].k), from primary kills and campaign extractions.
   Extra effects outside the def: laser length (attLaser), flashlight throw (attLight), how far bugs see you at night (attSight). */
const ATT_SLOTS = [['optic', 'Optic'], ['muzzle', 'Muzzle'], ['mag', 'Magazine'], ['under', 'Underbarrel']];
/* m: multipliers on def fields; mag: magazine size ×; mags: spare mags +; noise ×; laser ×; light ×; night: bug sight × at full dark */
const ATTACH = {
  reflex: { slot: 'optic', name: 'Pinprick Reflex', short: 'REFLEX', lvl: 2, m: { spread: 0.75, reload: 1.05 }, laser: 1.2, tip: 'Spread −25%, laser +20% · Reload +5%.' },
  scope: { slot: 'optic', name: 'Farcry 3× Scope', short: '3× SCOPE', lvl: 4, m: { spread: 0.45, range: 1.25, rate: 1.2 }, laser: 1.5, tip: 'Spread −55%, range +25%, laser +50% · Shot interval +20%.' },
  brake: { slot: 'muzzle', name: 'Brakeline Compensator', short: 'BRAKE', lvl: 1, m: { recoil: 0.6, spread: 0.85 }, noise: 1.25, tip: 'Recoil −40%, spread −15% · Noise +25%' },
  hush: { slot: 'muzzle', name: 'Hushcan Suppressor', short: 'HUSH', lvl: 3, m: { dmg: 0.9, speed: 0.9 }, noise: 0.5, tip: 'Noise −50% · Damage −10%, slower rounds.' },
  hider: { slot: 'muzzle', name: 'Cinder Flash Hider', short: 'HIDER', lvl: 5, m: { recoil: 1.1 }, noise: 0.75, night: 0.7, tip: 'Night detection −30%, noise −25%, flash seen from 40% less far · Recoil +10%.' },
  quick: { slot: 'mag', name: 'Snapline Quick Mag', short: 'QUICK', lvl: 2, mag: 0.7, mags: 3, m: { reload: 0.65 }, tip: 'Reload −35%, +3 spare mags · Magazine −30%.' },
  drum: { slot: 'mag', name: 'Rattler Drum', short: 'DRUM', lvl: 4, mag: 1.5, mags: -2, m: { reload: 1.35 }, tip: 'Magazine +50% · Reload +35%, −2 spare mags.' },
  grip: { slot: 'under', name: 'Steadfast Grip', short: 'GRIP', lvl: 1, m: { recoil: 0.65, spread: 0.85 }, tip: 'Recoil −35%, spread −15%.' },
  lantern: { slot: 'under', name: 'Lantern Rail Light', short: 'LIGHT', lvl: 3, light: 1.45, night: 1.15, tip: 'Flashlight +45% · Night detection +15%' },
};
const ATT_XP = [0, 20, 60, 140, 260, 450]; // proficiency for weapon levels 1..6
/* original glyphs, 24×24, drawn like the weapon silhouettes */
const ATT_ICON = {
  none: '<path d="M6 12h12" stroke="currentColor" stroke-width="2" fill="none" opacity=".5"/>',
  reflex: '<path d="M5 17V9l3-3h8l3 3v8z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.8" fill="#ff5a3c"/><path d="M3 18h18" stroke="currentColor" stroke-width="2"/>',
  scope: '<path d="M2 10h3l2-2h10l2 2h3v4h-3l-2 2H7l-2-2H2z" fill="currentColor"/><circle cx="20" cy="12" r="1.3" fill="#7fd8ff"/><path d="M10 16v4h4v-4" fill="currentColor"/>',
  brake: '<path d="M2 9h20v6H2z" fill="currentColor"/><path d="M8 9v6M12 9v6M16 9v6" stroke="#14171c" stroke-width="1.6"/>',
  hush: '<path d="M2 10h4v4H2z" fill="currentColor"/><rect x="6" y="7" width="16" height="10" rx="2" fill="currentColor"/><path d="M10 7v10M14 7v10M18 7v10" stroke="#14171c" stroke-width=".8" opacity=".6"/>',
  hider: '<path d="M2 10h10v4H2z" fill="currentColor"/><path d="M12 9l9-3M12 12h10M12 15l9 3" stroke="currentColor" stroke-width="2"/>',
  quick: '<path d="M8 3h7v8l-2 9H8z" fill="currentColor"/><path d="M17 6l-3 6h3l-2 6" stroke="#ffd23c" stroke-width="1.6" fill="none"/>',
  drum: '<circle cx="12" cy="13" r="8" fill="currentColor"/><circle cx="12" cy="13" r="3" fill="#14171c"/><path d="M9 2h6v4H9z" fill="currentColor"/>',
  grip: '<path d="M3 5h18v4H3z" fill="currentColor"/><path d="M9 9h6l-1 12h-4z" fill="currentColor"/><path d="M10 13h4M10 16h4" stroke="#14171c" stroke-width="1"/>',
  lantern: '<path d="M2 9h10v6H2z" fill="currentColor"/><path d="M12 8h3v8h-3z" fill="currentColor"/><path d="M17 8l5-3M17 12h5M17 16l5 3" stroke="#ffe9a8" stroke-width="1.6"/>',
};
function attSvg(id, cls) { return '<svg class="' + (cls || 'att-i') + '" viewBox="0 0 24 24">' + (ATT_ICON[id] || ATT_ICON.none) + '</svg>'; }

/* ---------- weapon level ---------- */
function wpnRec(id) { const w = SAVE.wpn || (SAVE.wpn = {}); return w[id] || (w[id] = { k: 0, a: {} }); }
function wpnLevelOf(k) { let l = 1; while (l < ATT_XP.length && k >= ATT_XP[l]) l++; return l; } // pure: proficiency → level 1..6
function wpnLevel(id) { return DEV ? ATT_XP.length : wpnLevelOf((SAVE.wpn && SAVE.wpn[id] && SAVE.wpn[id].k) || 0); }
function attFits(wid, aid) { const no = WEAPONS[wid] && WEAPONS[wid].noAtt; return !no || !no.includes(aid); } // gear packs: a gun may refuse parts that make no sense on it
function attUnlocked(wid, aid) { const a = ATTACH[aid]; return !!a && attFits(wid, aid) && wpnLevel(wid) >= a.lvl; }
/* the equipped ids for a primary, dropping unknown, misplaced or locked ones */
function attEquipped(wid) {
  if (!PRIMARIES.includes(wid)) return [];
  const rec = SAVE.wpn && SAVE.wpn[wid], out = [];
  if (!rec || !rec.a) return out;
  for (const [s] of ATT_SLOTS) { const id = rec.a[s]; if (id && ATTACH[id] && ATTACH[id].slot === s && attUnlocked(wid, id)) out.push(id); }
  return out;
}
function attSet(wid, slot, id) {
  const rec = wpnRec(wid);
  if (!id || id === 'none') { delete rec.a[slot]; return true; }
  if (!ATTACH[id] || ATTACH[id].slot !== slot || !attUnlocked(wid, id)) return false;
  rec.a[slot] = id; ATT_CACHE.clear(); return true;
}

/* ---------- numbers ---------- */
function baseNoise(d) { return d.noise || (d.flame ? 220 : d.blast || d.backblast ? 520 : d.pierce ? 480 : d.oneHand ? 300 : 380); } // same as updatePlayer
/* pure: a modified copy of def d with the attachments ids applied */
function attApply(d, ids) {
  if (!ids || !ids.length) return d;
  const o = Object.assign({}, d), m = {}; let mag = 1, mags = 0, noise = 1;
  for (const id of ids) { const a = ATTACH[id]; if (!a) continue; for (const k in a.m || {}) m[k] = (m[k] || 1) * a.m[k]; mag *= a.mag || 1; mags += a.mags || 0; noise *= a.noise || 1; }
  for (const k in m) if (typeof o[k] === 'number') o[k] = o[k] * m[k];
  if (m.dmg) o.dmg = Math.max(1, Math.round(o.dmg));
  o.mag = Math.max(Math.min(2, d.mag), Math.round(d.mag * mag)); o.mags = Math.max(1, d.mags + mags); o.maxMags = Math.max(o.mags, d.maxMags + mags);
  if (d.mag === 1 && m.rate) o.reload *= m.rate; // single shot: the interval is the reload
  o.noise = Math.round(baseNoise(d) * noise); o.att = ids.slice();
  return o;
}
const ATT_CACHE = new Map();
/* the def makeWeapon uses: WEAPONS[id] itself when nothing is fitted */
function attDef(id) {
  const ids = attEquipped(id); if (!ids.length) return WEAPONS[id];
  const key = id + '|' + ids.join(); let d = ATT_CACHE.get(key);
  if (!d) { d = attApply(WEAPONS[id], ids); ATT_CACHE.set(key, d); }
  return d;
}
function attHeld() { const p = G.player; if (!p || p.cur !== 0 || p.mech) return null; const w = p.weapons && p.weapons[0]; return w && w.def.att ? w.def.att : null; }
function attProd(k) { const ids = attHeld(); let f = 1; if (ids) for (const id of ids) f *= ATTACH[id][k] || 1; return f; }
function attLaser() { return 700 * attProd('laser'); }
function attLight() { return attProd('light'); }
function attSight() { const f = attProd('night'); if (f === 1) return 1; const dk = typeof DN !== 'undefined' ? DN.dark : 0; return 1 + (f - 1) * dk; }

/* ---------- kills → weapon XP (from damageAlien, while G.attB is set by a primary bullet) ---------- */
function attKill() {
  if (G.arcade || G.range) return;
  const p = G.player, w = p && p.weapons[0]; if (!w || !PRIMARIES.includes(w.id) || G.tut) return;
  const rec = wpnRec(w.id), l0 = wpnLevelOf(rec.k); rec.k = Math.min(1e9, rec.k + 1);
  const l1 = wpnLevelOf(rec.k);
  if (l1 > l0) { const got = Object.keys(ATTACH).filter(k => ATTACH[k].lvl === l1).map(k => ATTACH[k].short); msg(w.def.short + ' level ' + l1 + (got.length ? ': ' + got.join(', ') + ' unlocked' : ''), '#ffd23c'); AU.play('ready'); }
}

/* ---------- HUD: equipped glyphs after the weapon silhouette ---------- */
function attHudTag() { const ids = attHeld(); return ids && ids.length ? '<span class="att-tag">' + ids.map(id => attSvg(id)).join('') + '</span>' : ''; }

/* ---------- briefing: customise panel under the primary preview (Loadout tab) ---------- */
function attRows(b, m) {
  const sh = d => d.dmg * (d.pellets || 1);
  const r = [['Range m', b.range / 10, m.range / 10, 1, 1], ['RPM', shotRate(b), shotRate(m), 0, 1], ['Damage', sh(b), sh(m), 0, 1], ['Magazine', b.mag, m.mag, 0, 1], ['Reload', kitReload(primaryId(), b), kitReload(primaryId(), m), 2, -1], ['Recoil', b.recoil, m.recoil, 1, -1], ['Arc °', b.spread * 180 / Math.PI, m.spread * 180 / Math.PI, 2, -1], ['Noise', baseNoise(b), m.noise || baseNoise(m), 0, -1]];
  return r.map(([n, x, y, dp, good]) => {
    const dl = Math.round((y - x) * 10 ** dp) / 10 ** dp, c = dl === 0 ? '' : (dl > 0) === (good > 0) ? 'up' : 'dn';
    return '<div><span>' + n + '</span><b>' + (+y).toFixed(dp) + (n === 'Reload' ? 's' : n === 'Noise' ? 'u' : '') + '</b><em class="' + c + '">' + (dl ? (dl > 0 ? '+' : '') + dl.toFixed(dp) : '') + '</em></div>';
  }).join('');
}
function attPanelHtml(wid, hover) {
  const rec = wpnRec(wid), lv = wpnLevel(wid), nx = ATT_XP[lv], pv = ATT_XP[lv - 1];
  const f = nx == null ? 1 : (rec.k - pv) / (nx - pv);
  const eq = attEquipped(wid), sel = {}; for (const id of eq) sel[ATTACH[id].slot] = id;
  const pre = Object.assign({}, sel); if (hover) { if (hover[1] === 'none') delete pre[hover[0]]; else pre[hover[0]] = hover[1]; }
  let h = '<div class="att-h" data-tip="1 proficiency per primary kill · 20 per successful campaign extraction"><span class="set-h">Attachments</span><b>LV ' + lv + '</b><i class="att-xp"><u style="width:' + Math.round(f * 100) + '%"></u></i><small>' + (nx == null ? 'MAX' : rec.k + '/' + nx + ' pts') + '</small></div><div class="att-body"><div class="att-slots">';
  for (const [s, nm] of ATT_SLOTS) {
    h += '<div class="att-row"><span>' + nm + '</span>';
    const ids = ['none'].concat(Object.keys(ATTACH).filter(k => ATTACH[k].slot === s && attFits(wid, k)));
    for (const id of ids) {
      const a = ATTACH[id], lk = a && lv < a.lvl, on = id === 'none' ? !sel[s] : sel[s] === id;
      h += '<button class="att-b' + (on ? ' on' : '') + (lk ? ' locked' : '') + '" data-slot="' + s + '" data-att="' + id + '" data-tip="' + (a ? a.name + ' · ' + a.tip + (lk ? ' · ' + ATT_XP[a.lvl - 1] + ' points' : '') : 'Remove attachment') + '">' + attSvg(id) + '<small>' + (lk ? 'LV ' + a.lvl : a ? a.short : 'NONE') + '</small></button>';
    }
    h += '</div>';
  }
  const ids = ATT_SLOTS.map(([s]) => pre[s]).filter(Boolean);
  return h + '</div><div class="att-stats">' + attRows(WEAPONS[wid], attApply(WEAPONS[wid], ids)) + '</div></div>';
}
function attBind() {
  const box = $('attPanel'); if (!box) return;
  const wid = primaryId();
  const draw = hv => { box.innerHTML = attPanelHtml(wid, hv); };
  draw();
  box.onclick = e => {
    const b = e.target.closest('[data-att]'); if (!b) return; AU.init();
    if (b.classList.contains('locked')) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); AU.play('err'); return; }
    attSet(wid, b.dataset.slot, b.dataset.att); saveGame(); AU.play('equip'); draw([b.dataset.slot, b.dataset.att]); showPrimaryPreview(wid);
  };
  box.onmouseover = e => { const b = e.target.closest('[data-att]'); if (!b || b.classList.contains('hov')) return; draw([b.dataset.slot, b.dataset.att]); const nb = box.querySelector('[data-slot="' + b.dataset.slot + '"][data-att="' + b.dataset.att + '"]'); if (nb) nb.classList.add('hov'); };
  box.onmouseleave = () => draw();
}
