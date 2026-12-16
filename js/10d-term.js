/* ==================================================================================================
   Ship terminal framework: the pre-mission menus (Stratagem Loadout, Weaponry, Ship Management,
   War Table, Systems) share one frame drawn here: a 76 px header (emblem, title, [Q] tabs [E],
   sample bank and rank), a terminal rail on the left ([T] cycles terminals), the body, and a 44 px
   footer with key hints. Styles live in term.css; each screen keeps its body in its own file and
   registers itself with TERM.add(id, def). showStart() (10-hud) opens the frame.

   Keys (menu only, never while a dialog is open or a text field has focus):
     Q / E      previous / next tab          1-9   jump to a tab
     Z / C      previous / next category     T     next terminal (Shift+T back)
     Tab        compare info on/off          Esc   back (the screen first, then the home terminal)
     Arrows / WASD  move between [data-nav] items      Enter / Space  press the focused item
   A screen's onKey(e) sees every key first and returns true to stop the default.

   def = {
     title: 'WEAPONRY', short: 'ARMORY', order: 20, glyph: '<path …/>' (24×24 rail icon),
     tabs: [['primary', 'PRIMARY'], …] or a function returning that list,
     cats(tab): [['ar', 'ASSAULT RIFLES'], …] or null (Z/C categories of a tab),
     render(tab, cat): html for the body (wrap it in <div class="t-view">),
     bind(body, tab, cat): wire the rendered body,
     leave(): stop canvases or timers when the screen is left,
     onKey(e, tab, cat): return true when the screen handled the key,
     compare(tab): true when Tab compare applies (the frame then toggles #shipTerm.t-compare and re-renders),
     hints(tab, cat): extra footer hints on the right, [['R', 'CYCLE CONFIG'], …] (a click sends that key to onKey),
     select(tab): footer label for Enter (default 'SELECT'),
     back(tab): return true when Esc closed something inside the screen,
     badge(): text for the small badge on the rail button (e.g. '3/5'),
     alias: { mission: 'prep' }  old briefing tab ids this screen answers to (setBriefTab)
   }
   ================================================================================================== */
const TERM = (() => {
  const defs = {};
  const st = { id: null, tab: null, cats: {}, compare: false, tabs: {} };
  const HOME = 'loadout';
  const ALIAS = {}; // old briefing tab id → [terminal, tab]
  let opened = false, lastFocus = null;

  /* ---------- registry ---------- */
  function add(id, def) {
    defs[id] = Object.assign({ order: 50, short: id.toUpperCase() }, def, { id });
    for (const k in defs[id].alias || {}) ALIAS[k] = [id, defs[id].alias[k]];
    if (opened && st.id === id) render(true);
  }
  const list = () => Object.values(defs).sort((a, b) => a.order - b.order);
  const def = () => defs[st.id];
  const tabsOf = d => (typeof d.tabs === 'function' ? d.tabs() : d.tabs) || [['main', d.title]];
  const catsOf = (d, tab) => (d.cats ? d.cats(tab) : null) || null;
  const catKey = () => st.id + ':' + st.tab;
  function curCat() {
    const cs = catsOf(def(), st.tab); if (!cs || !cs.length) return null;
    let c = st.cats[catKey()]; if (!cs.some(x => x[0] === c)) c = st.cats[catKey()] = cs[0][0];
    return c;
  }

  /* ---------- small html helpers (component index at the end of this file) ---------- */
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const KEYNAME = { Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Space: 'Space', ArrowUp: '▲', ArrowDown: '▼', ArrowLeft: '◀', ArrowRight: '▶' };
  function kc(k, attrs) { const t = KEYNAME[k] || k; return '<kbd class="kc' + (t.length > 1 ? ' wide' : '') + '"' + (attrs || '') + '>' + esc(t) + '</kbd>'; }
  function glyph(name, cls) {
    const art = typeof getUiGlyph === 'function' ? getUiGlyph(name) : '';
    const k = { 'sample-c': 'c', 'sample-r': 'r', medal: 'm', req: 'x' }[name] || name;
    return '<i class="t-g ' + k + (cls ? ' ' + cls : '') + '">' + (art || '') + '</i>';
  }
  function emblem() {
    if (typeof getEmblem === 'function') { const e = getEmblem({ size: 28 }); if (e) return e; }
    return '<img src="logo.svg" alt="">';
  }
  const div = (label, right) => '<div class="t-div"><span>' + label + '</span>' + (right ? '<em>' + right + '</em>' : '') + '</div>';
  function ticks(frac, n = 10, base) { // base: the compared value (0..1): segments gained show green, lost show red
    const on = Math.round(clamp(frac, 0, 1) * n), was = base == null ? on : Math.round(clamp(base, 0, 1) * n);
    let h = '<span class="t-ticks" aria-hidden="true">';
    for (let i = 0; i < n; i++) h += '<i class="' + (i < Math.min(on, was) ? 'on' : i < on ? 'up' : i < was ? 'down' : '') + '"></i>';
    return h + '</span>';
  }
  const pad3 = v => typeof v === 'number' ? String(Math.round(v)).padStart(3, '0') : v;
  /* STAT ROW: label | 10 ticks | 055 | +12 (delta shows only with compare on) */
  function stat(label, frac, value, o = {}) {
    const d = o.delta == null || o.delta === 0 ? '' : o.delta;
    const cls = !d ? 'same' : (o.lowerBetter ? d < 0 : d > 0) ? 'up' : 'down';
    return '<div class="t-stat"' + (o.tip ? ' data-tip="' + esc(o.tip) + '"' : '') + '><span>' + label + '</span>' + ticks(frac, 10, o.base) + '<b>' + (o.raw ? value : pad3(value)) + '</b><span class="t-delta ' + cls + '">' + (d ? (d > 0 ? '+' : '') + (o.fmt ? o.fmt(d) : Math.round(d)) : '±0') + '</span></div>';
  }
  const kv = (label, value, cls) => '<div class="t-kv"><span>' + label + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + value + '</b></div>';
  const traits = list => '<ul class="t-traits">' + list.filter(Boolean).map(t => Array.isArray(t) ? '<li class="' + t[1] + '">' + t[0] + '</li>' : '<li>' + t + '</li>').join('') + '</ul>';
  const titleBlock = (sub, title, desc) => '<div class="t-tb"><small>' + sub + '</small><h2>' + title + '</h2>' + (desc ? '<p>' + desc + '</p>' : '') + '</div>';
  function cost(c, o = {}) { // c = { c: common, r: rare } (UNLOCK_COST / SHIP_TIER_COST shape)
    const have = SAVE.samples || { c: 0, r: 0 }, sm = o.sm ? ' sm' : '';
    let h = '<span class="t-costs">';
    if (c.c || !c.r) h += '<span class="t-cost' + sm + (have.c < c.c ? ' short' : '') + '">' + glyph('sample-c') + (o.need ? Math.min(have.c, c.c) + '/' : '') + c.c + '</span>';
    if (c.r) h += '<span class="t-cost r' + sm + (have.r < c.r ? ' short' : '') + '">' + glyph('sample-r') + (o.need ? Math.min(have.r, c.r) + '/' : '') + c.r + '</span>';
    return h + '</span>';
  }
  const afford = c => !!c && SAVE.samples.c >= (c.c || 0) && SAVE.samples.r >= (c.r || 0);
  /* spend samples on a cost; returns false (and plays the refusal) when short */
  function spend(c, el) {
    AU.init();
    if (!afford(c)) { AU.play('err'); if (el) shake(el); toast('Not enough samples', true); return false; }
    SAVE.samples.c -= c.c || 0; SAVE.samples.r -= c.r || 0; saveGame(); chrome(true); return true;
  }
  const CHECK = '<svg viewBox="0 0 16 16"><path d="M2.5 8.5l3.5 3.5 7.5-8"/></svg>';
  const LOCK = '<svg viewBox="0 0 16 16"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2H13v7.5H3V7zm2 0h3V5a1.5 1.5 0 0 0-3 0z"/></svg>';
  const ribbon = locked => '<span class="t-ribbon' + (locked ? ' lock' : '') + '">' + (locked ? LOCK : CHECK) + '</span>';
  const owned = text => '<div class="t-owned">' + CHECK + (text || 'OWNED') + '</div>';
  function btn(label, o = {}) {
    return '<button class="t-btn ' + (o.kind || '') + (o.wide ? ' wide' : '') + (o.big ? ' big' : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + (o.attrs || '') + (o.disabled ? ' disabled' : '') + ' data-nav>' + (o.key ? kc(o.key) : '') + '<b>' + label + '</b></button>';
  }
  function catBar(o = {}) { // [Z]  ENGINEERING BAY  [C], for the active tab's categories
    const cs = catsOf(def(), st.tab), c = curCat(); if (!cs) return '';
    const i = cs.findIndex(x => x[0] === c);
    return '<div class="t-catbar">' + kc('Z', ' data-key="KeyZ" role="button" title="Previous category"') + '<b>' + cs[i][1] + (o.sub ? '<small>' + o.sub + '</small>' : cs.length > 1 ? '<small>' + (i + 1) + ' / ' + cs.length + '</small>' : '') + '</b>' + kc('C', ' data-key="KeyC" role="button" title="Next category"') + '</div>';
  }
  function catTabs() { // horizontal variant: ASSAULT RIFLES  SHOTGUNS  ENERGY-BASED, the active one underlined
    const cs = catsOf(def(), st.tab), c = curCat(); if (!cs) return '';
    return '<div class="t-cats">' + kc('Z', ' data-key="KeyZ" role="button"') + cs.map(x => '<button class="t-cat' + (x[0] === c ? ' on' : '') + '" data-tcat="' + x[0] + '">' + x[1] + '</button>').join('') + kc('C', ' data-key="KeyC" role="button"') + '</div>';
  }
  const stage = (inner, cls, tag) => '<div class="t-stage ' + (cls || '') + '">' + (inner || '') + '<i class="t-scan"></i>' + (tag ? '<span class="t-stage-tag">' + tag + '</span>' : '') + '</div>';
  const ARROW_PATH = { U: 'M5 1 9.5 9H.5Z', D: 'M5 9 .5 1h9Z', L: 'M1 5 9 .5v9Z', R: 'M9 5 1 9.5v-9Z' };
  const code = (c, typed) => '<span class="t-code">' + [...c].map((k, i) => '<svg viewBox="0 0 10 10"' + (typed != null && i < typed ? ' class="on"' : '') + '><path d="' + ARROW_PATH[k] + '"/></svg>').join('') + '</span>';
  function flash(el, green) { if (!el) return; el.classList.remove('t-flash', 'green'); void el.offsetWidth; el.classList.add('t-flash'); if (green) el.classList.add('green'); }
  function shake(el) { if (!el) return; el.classList.remove('t-shake'); void el.offsetWidth; el.classList.add('t-shake'); }
  function toast(text, bad) {
    const b = $('tBody'); if (!b) return;
    b.querySelector('.t-toast')?.remove();
    const t = document.createElement('div'); t.className = 't-toast' + (bad ? ' bad' : ''); t.textContent = text; b.appendChild(t);
    setTimeout(() => t.remove(), 1900);
  }

  /* ---------- frame ---------- */
  const RAIL_GLYPH = '<path d="M3 4h18v3H3zm0 6.5h18v3H3zM3 17h18v3H3z"/>';
  function shell() {
    return '<div id="shipTerm" role="application" aria-label="Ship terminal">' +
      '<header class="t-head"><div class="t-id"><div class="t-title"><span class="t-emb">' + emblem() + '</span><h1 id="tTitle"></h1><span class="t-sub" id="tSub"></span></div><nav class="t-tabs" id="tTabs" aria-label="Tabs"></nav></div><div class="t-tele" id="tTele"></div></header>' +
      '<nav class="t-rail" id="tRail" aria-label="Terminals"></nav>' +
      '<main class="t-body" id="tBody"></main>' +
      '<footer class="t-foot" id="tFoot"></footer>' +
    '</div><div id="termLegacy" aria-hidden="true"></div>';
  }
  function railHtml() {
    return kc('T', ' data-key="KeyT" role="button" title="Next terminal"') + list().map(d => '<button class="t-term' + (d.id === st.id ? ' on' : '') + '" data-term="' + d.id + '" title="' + esc(d.title) + '" aria-label="' + esc(d.title) + '"><svg viewBox="0 0 24 24">' + (d.glyph || RAIL_GLYPH) + '</svg><span>' + d.short + '</span><b id="tBadge-' + d.id + '">' + (d.badge ? d.badge() || '' : '') + '</b></button>').join('');
  }
  function tabsHtml() {
    const ts = tabsOf(def());
    if (ts.length < 2) return '<span class="t-tab on" aria-current="page">' + ts[0][1] + '</span>';
    return kc('Q', ' data-key="KeyQ" role="button" title="Previous tab"') + ts.map((t, i) => '<button class="t-tab' + (t[0] === st.tab ? ' on' : '') + '" data-ttab="' + t[0] + '"' + (t[0] === st.tab ? ' aria-current="page"' : '') + '>' + t[1] + (t[2] ? '<i class="t-badge-dot" title="' + esc(t[2]) + '"></i>' : '') + '<i class="t-tabn">' + (i + 1) + '</i></button>').join('') + kc('E', ' data-key="KeyE" role="button" title="Next tab"');
  }
  function teleHtml() {
    const s = SAVE.samples || { c: 0, r: 0 }, medals = Object.keys(SAVE.medals || {}).length;
    const r = typeof rankOf === 'function' ? rankOf(SAVE.xp || 0) : { rank: 1, into: 0, need: 1 };
    const max = typeof VET_MAX !== 'undefined' && r.rank >= VET_MAX, xp = max ? 1 : r.into / Math.max(1, r.need);
    return '<div class="t-cur" data-tip="Samples buy stratagems, gear and ship upgrades. Medals: best result per mission.">' +
      '<span><span class="t-cur-k">CMN</span>' + glyph('sample-c') + '<b>' + s.c + '</b></span><span><span class="t-cur-k">RARE</span>' + glyph('sample-r') + '<b>' + s.r + '</b></span>' +
      '<span><span class="t-cur-k">MEDALS</span>' + glyph('medal') + '<b>' + medals + '</b></span><span><span class="t-cur-k">SECTOR ' + (SAVE.sector || 1) + '</span><b>' + (SAVE.lib || 0) + '%</b></span></div>' +
      '<div class="t-rank" data-tip="Veteran rank · ' + (max ? 'max' : r.into + ' / ' + r.need + ' XP') + '"><b>' + (SAVE.prestige ? 'P' + SAVE.prestige + ' · ' : '') + 'Rank ' + r.rank + '</b><small>' + (max ? 'MAX RANK' : Math.round(xp * 100) + '% to next') + '</small><i><u style="width:' + Math.round(xp * 100) + '%"></u></i></div>';
  }
  function footHtml() {
    const d = def(), cmp = d.compare && d.compare(st.tab), canBack = st.id !== HOME || (d.canBack && d.canBack(st.tab));
    const extra = (d.hints && d.hints(st.tab, curCat())) || [];
    const hint = (k, label, act, cls, id) => '<button class="t-hint' + (cls ? ' ' + cls : '') + '"' + (id ? ' id="' + id + '"' : '') + ' data-act="' + act + '">' + kc(k) + '<span>' + label + '</span></button>';
    const MOUSE = '<svg class="t-mouse" viewBox="0 0 12 16"><rect x="1" y="1" width="10" height="14" rx="5"/><path d="M6 1v5"/></svg>';
    return '<div>' + hint('Escape', canBack ? 'Back' : 'Close', 'back', canBack ? '' : 'off') + hint('T', 'Terminals', 'term') + hint('H', 'How to play', 'how', '', 'howBtn') + hint('O', 'Operations', 'ops', '', 'opsBtn') + '</div>' +
      '<div>' + extra.map(([k, l]) => hint(k, l, 'key:' + (k.length === 1 ? 'Key' + k : k))).join('') +
      (cmp ? hint('Tab', 'Compare info', 'compare', st.compare ? 'on' : '') : '') +
      '<button class="t-hint" data-act="select">' + MOUSE + kc('Enter') + '<span>' + ((d.select && d.select(st.tab)) || 'Select') + '</span></button></div>';
  }
  function chrome(pop) {
    const tele = $('tTele'); if (!tele) return;
    tele.innerHTML = teleHtml();
    if (pop) { const c = tele.querySelector('.t-cur'); c.classList.add('pop'); }
    for (const d of list()) { const b = $('tBadge-' + d.id); if (b && d.badge) { const v = d.badge(); b.textContent = v || ''; b.className = /^(\d+)\/\1$/.test(v || '') ? 'full' : ''; } }
  }
  /* (re)draws the active terminal: title, tabs, rail, footer and the body */
  function render(keepScroll) {
    const d = def(); if (!d || !$('shipTerm')) return;
    const body = $('tBody'), sc = keepScroll ? [...body.querySelectorAll('.t-scroll, .t-legacy')].map(e => e.scrollTop) : null;
    parkLegacy();
    if (st.rendered && st.rendered.leave) try { st.rendered.leave(); } catch (e) { console.error(e); }
    $('tTitle').textContent = d.title;
    $('tSub').textContent = d.sub ? d.sub(st.tab) || '' : '';
    $('tTabs').innerHTML = tabsHtml();
    $('tRail').innerHTML = railHtml();
    $('tFoot').innerHTML = footHtml();
    $('shipTerm').classList.toggle('t-compare', !!(st.compare && d.compare && d.compare(st.tab)));
    $('shipTerm').dataset.term = st.id; $('shipTerm').dataset.tab = st.tab;
    const cat = curCat();
    body.innerHTML = d.render ? d.render(st.tab, cat) : '';
    body.classList.remove('swap'); if (!keepScroll) { void body.offsetWidth; body.classList.add('swap'); }
    st.rendered = d;
    if (d.legacy) showLegacy(d.legacy(st.tab), body.querySelector('.t-view') || body);
    if (d.bind) d.bind(body, st.tab, cat);
    if (sc) [...body.querySelectorAll('.t-scroll, .t-legacy')].forEach((e, i) => { if (sc[i] != null) e.scrollTop = sc[i]; });
    G.briefTab = legacyId();
    if (typeof GUIDE !== 'undefined') { GUIDE.bind(); GUIDE.step(G.briefTab); } // #howBtn opens the guide
    MTIP.prepare();
  }
  /* the old briefing tab id for the current view (G.briefTab, the guide and older code read it) */
  function legacyId() {
    for (const k in ALIAS) if (ALIAS[k][0] === st.id && (ALIAS[k][1] == null || ALIAS[k][1] === st.tab)) return k;
    return st.id;
  }

  /* ---------- navigation ---------- */
  function go(id, tab, cat, quiet) {
    if (!defs[id]) id = HOME;
    if (!defs[id]) id = list()[0].id;
    const ts = tabsOf(defs[id]);
    if (!tab || !ts.some(t => t[0] === tab)) tab = st.tabs[id] && ts.some(t => t[0] === st.tabs[id]) ? st.tabs[id] : ts[0][0];
    const same = st.id === id && st.tab === tab;
    st.id = id; st.tab = tab; st.tabs[id] = tab;
    if (cat) st.cats[catKey()] = cat;
    if (!quiet) { AU.init(); AU.play('beep', 1); }
    render(same);
  }
  function tab(dir) { const ts = tabsOf(def()); const i = ts.findIndex(t => t[0] === st.tab); go(st.id, ts[(i + dir + ts.length) % ts.length][0]); }
  function cat(dir) {
    const cs = catsOf(def(), st.tab); if (!cs || cs.length < 2) return false;
    const i = cs.findIndex(x => x[0] === curCat());
    st.cats[catKey()] = cs[(i + dir + cs.length) % cs.length][0];
    AU.init(); AU.play('beep', 2);
    if (def().onCat) def().onCat(st.cats[catKey()]); else render(true);
    return true;
  }
  function term(dir) { const l = list(), i = l.findIndex(d => d.id === st.id); go(l[(i + dir + l.length) % l.length].id); }
  function setCompare(on) {
    const d = def(); if (!(d.compare && d.compare(st.tab))) return false;
    st.compare = on == null ? !st.compare : on; AU.init(); AU.play('beep', 3);
    if (d.onCompare) { d.onCompare(st.compare); $('shipTerm').classList.toggle('t-compare', st.compare); $('tFoot').innerHTML = footHtml(); }
    else render(true);
    return true;
  }
  function back() {
    const d = def();
    if (st.compare && d.compare && d.compare(st.tab)) { setCompare(false); return true; }
    if (d.back && d.back(st.tab)) return true;
    if (st.id !== HOME) { go(HOME); return true; }
    return false;
  }
  /* arrows / WASD: move focus to the nearest [data-nav] item in that direction */
  function navItems() { return [...$('tBody').querySelectorAll('[data-nav]:not([disabled])')].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden'); }
  function navMove(dx, dy) {
    const items = navItems(); if (!items.length) return false;
    const cur = items.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) { const pick = items.find(e => e.classList.contains('on')) || items[0]; focusItem(pick); return true; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bs = Infinity;
    for (const e of items) {
      if (e === cur) continue;
      const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const along = dx ? (x - ax) * dx : (y - ay) * dy, across = dx ? Math.abs(y - ay) : Math.abs(x - ax);
      if (along <= 2) continue;
      const overlap = dx ? (r.bottom > a.top + 2 && r.top < a.bottom - 2) : (r.right > a.left + 2 && r.left < a.right - 2);
      const s = along + across * (overlap ? 0.3 : 2.5);
      if (s < bs) { bs = s; best = e; }
    }
    if (best) { focusItem(best); AU.init(); AU.play('beep', 0); }
    return true;
  }
  function focusItem(e) { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  const typing = t => t && (t.isContentEditable || (t.tagName === 'INPUT' && !/^(checkbox|radio|button|range)$/.test(t.type)) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
  function onKey(e) {
    if (!opened || G.state !== 'menu' || !$('shipTerm') || document.querySelector('dialog[open]') || typing(e.target)) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return; // a focused widget (war map, slider) used the key
    const d = def(); if (!d) return;
    if (d.onKey && d.onKey(e, st.tab, curCat())) { e.preventDefault(); return; }
    const k = e.code, inRange = e.target && e.target.type === 'range';
    let done = true;
    if (k === 'KeyQ') tab(-1);
    else if (k === 'KeyE') tab(1);
    else if (/^Digit[1-9]$/.test(k)) { const ts = tabsOf(d), i = +k.slice(5) - 1; if (ts[i]) go(st.id, ts[i][0]); else done = false; }
    else if (k === 'KeyZ') done = cat(-1);
    else if (k === 'KeyC') done = cat(1);
    else if (k === 'KeyT') term(e.shiftKey ? -1 : 1);
    else if (k === 'Tab') { setCompare(); }
    else if (k === 'Escape') back();
    else if (k === 'KeyH') $('howBtn')?.click();
    else if (k === 'KeyO') $('opsBtn')?.click();
    else if (inRange && /^Arrow/.test(k)) done = false;
    else if (k === 'ArrowUp' || k === 'KeyW') navMove(0, -1);
    else if (k === 'ArrowDown' || k === 'KeyS') navMove(0, 1);
    else if (k === 'ArrowLeft' || k === 'KeyA') navMove(-1, 0);
    else if (k === 'ArrowRight' || k === 'KeyD') navMove(1, 0);
    else if (k === 'Enter' || k === 'Space') {
      const a = document.activeElement;
      if (a && (a.tagName === 'BUTTON' || a.tagName === 'SUMMARY' || a.tagName === 'INPUT' || a.tagName === 'A')) done = false; // the browser presses it
      else if (a && a.matches && a.matches('#tBody [data-nav]')) a.click();
      else { const on = $('tBody').querySelector('[data-nav].on') || navItems()[0]; if (on) focusItem(on); }
    } else done = false;
    if (done) e.preventDefault();
  }
  addEventListener('keydown', onKey);
  /* clicks on the frame: tabs, terminals, categories, keycaps and footer hints */
  function onClick(e) {
    const t = e.target.closest('[data-ttab],[data-term],[data-tcat],[data-key],[data-act]'); if (!t || t.id === 'shipTerm' || !t.closest('#shipTerm')) return; // the root carries data-term too
    if (t.dataset.ttab) go(st.id, t.dataset.ttab);
    else if (t.dataset.term) go(t.dataset.term);
    else if (t.dataset.tcat) { if (t.dataset.tcat !== curCat()) { st.cats[catKey()] = t.dataset.tcat; AU.init(); AU.play('beep', 2); if (def().onCat) def().onCat(t.dataset.tcat); else render(true); } }
    else if (t.dataset.key) key(t.dataset.key);
    else if (t.dataset.act) {
      const a = t.dataset.act;
      if (a === 'back') back();
      else if (a === 'term') term(1);
      else if (a === 'compare') setCompare();
      else if (a === 'how') { /* #howBtn's own onclick (GUIDE.bind) opens the guide */ }
      else if (a === 'ops') { if (typeof openOperations === 'function') openOperations(); }
      else if (a === 'select') { const f = document.activeElement; if (f && f.matches('#tBody [data-nav]')) f.click(); else navMove(0, 1); }
      else if (a.startsWith('key:')) key(a.slice(4));
    }
  }
  /* gamepad (menuPad in 12-controls): LB/RB tabs, LT/RT categories, X terminals, Y compare, B back, d-pad moves */
  function pad(key) {
    if (!opened) return false;
    const a = document.activeElement;
    if (/^Arrow/.test(key) && a && (a.type === 'range' || a.tagName === 'SELECT')) return false; // menuPad steps sliders and lists
    const d = def(), code = { LB: 'KeyQ', RB: 'KeyE', LT: 'KeyZ', RT: 'KeyC', X: 'KeyT', Y: 'Tab' }[key];
    if (code && d.onKey) { const e = new KeyboardEvent('keydown', { code }); if (d.onKey(e, st.tab, curCat())) return true; }
    switch (key) {
      case 'LB': tab(-1); return true; case 'RB': tab(1); return true;
      case 'LT': cat(-1); return true; case 'RT': cat(1); return true;
      case 'X': term(1); return true; case 'Y': setCompare(); return true;
      case 'ArrowUp': return navMove(0, -1); case 'ArrowDown': return navMove(0, 1);
      case 'ArrowLeft': return navMove(-1, 0); case 'ArrowRight': return navMove(1, 0);
    }
    return false;
  }
  /* send a key to the screen as if pressed (footer hints, clickable keycaps) */
  function key(code) {
    const e = new KeyboardEvent('keydown', { code, key: code.replace(/^Key/, '').toLowerCase(), bubbles: true });
    Object.defineProperty(e, 'target', { value: document.body });
    onKey(e);
  }

  /* ---------- legacy views: old briefing sections shown inside a terminal until rebuilt ---------- */
  function parkLegacy() { const h = $('termLegacy'); if (!h) return; for (const n of [...$('tBody').querySelectorAll('[data-lg]')]) h.appendChild(n); }
  function showLegacy(keys, into) { const h = $('termLegacy'); for (const k of keys) { const n = h && h.querySelector('[data-lg="' + k + '"]'); if (n) into.appendChild(n); } }
  function legacyKeys() { const s = new Set(); for (const d of list()) for (const k of d.legacyNeeds || []) s.add(k); return s; }

  /* ---------- open (showStart) ---------- */
  function open(partial) {
    G.state = 'menu';
    if (typeof warValidate === 'function' && warValidate()) startMission(SAVE.level);
    if (partial && opened && $('shipTerm')) { legacyPatch(); chrome(); render(true); return; }
    MTIP.hide();
    const s = $('screen'); s.className = 'term-bg'; s.innerHTML = shell(); s.scrollTop = 0;
    opened = true;
    $('shipTerm').addEventListener('click', onClick);
    buildLegacy();
    chrome();
    // first open, or code picked another old tab id before calling showStart() (G.briefTab = 'mission' after a restart or an operation start)
    const want = G.briefTab || 'mission';
    if (!st.id || want !== legacyId()) { const a = ALIAS[want]; if (a) { st.id = a[0]; st.tab = a[1]; } else if (defs[want]) { st.id = want; st.tab = null; } }
    go(st.id || HOME, st.tab, null, true);
  }
  function close() { opened = false; if (st.rendered && st.rendered.leave) try { st.rendered.leave(); } catch (e) { console.error(e); } st.rendered = null; }
  /* builds the old sections the registered screens still use, then runs their old binders */
  function buildLegacy() {
    const need = legacyKeys(), h = $('termLegacy'); if (!need.size) return;
    const parts = legacyBriefParts(isRookie());
    h.innerHTML = [...need].map(k => parts[k] || '').join('');
    legacyBind(need);
  }
  function legacyPatch() {
    const need = legacyKeys(); if (!need.size) return;
    const parts = legacyBriefParts(isRookie()), tmp = document.createElement('div');
    for (const k of ['planet', 'mission', 'war']) {
      if (!need.has(k)) continue;
      tmp.innerHTML = parts[k]; const src = tmp.firstElementChild, dst = document.querySelector('#shipTerm [data-lg="' + k + '"], #termLegacy [data-lg="' + k + '"]');
      if (src && dst) morphNode(dst, src);
    }
    legacyBind(need, true);
  }

  return { add, go, open, close, render, chrome, back, tab, cat, term, setCompare, key, pad, navMove, focusItem, legacyId, ALIAS, defs, st, HOME,
    get id() { return st.id; }, get tabId() { return st.tab; }, get catId() { return curCat(); }, get compare() { return st.compare; },
    kc, glyph, emblem, div, ticks, stat, kv, traits, titleBlock, cost, afford, spend, ribbon, owned, btn, catBar, catTabs, stage, code, flash, shake, toast, esc, pad3, CHECK, LOCK };
})();
/* the old briefing API: setBriefTab('loadout') etc. open the matching terminal */
function setBriefTab(id) {
  const a = TERM.ALIAS[id];
  if (a) TERM.go(a[0], a[1], null, true); else TERM.go(id, null, null, true);
}

/* ==================================================================================================
   Component index (html helpers; classes in term.css)
     TERM.kc('Q')                    keycap                         .kc
     TERM.div('STATS', 'right')      section divider                 .t-div
     TERM.titleBlock(sub, title, d)  amber-bar title block           .t-tb
     TERM.stage(html, 'grid', tag)   240 px preview viewport          .t-stage (put a <canvas> inside)
     TERM.stat(label, frac, v, {delta, base, lowerBetter, raw, fmt, tip})   10-tick stat row   .t-stat .t-ticks
     TERM.ticks(frac, 10, base)      bare tick bar
     TERM.kv(label, value)           STATS key/value row               .t-kv  (.t-kvs.cols for 3 columns)
     TERM.traits(['HELLPOD', …])     amber-tick trait list             .t-traits
     TERM.cost({c, r}, {sm, need})   sample cost pills (red when short) .t-cost
     TERM.spend(cost, el)            pay or refuse (sound, shake, toast); refreshes the header
     TERM.ribbon(locked)             green check / red lock tab for list rows   .t-ribbon
     TERM.owned('OWNED')             green owned box                   .t-owned
     TERM.btn(label, {kind: 'amber'|'green'|'slate'|'red', id, wide, big, key, attrs, disabled})   .t-btn
     TERM.catBar() / TERM.catTabs()  the [Z] category [C] switcher of the active tab
     TERM.code('UDLR')               stratagem arrow code              .t-code
     TERM.glyph('sample-c'|'sample-r'|'medal'|'req')   small currency glyph   .t-g
     TERM.flash(el, green) / TERM.shake(el) / TERM.toast(text, bad)   feedback
   Classes without helpers: .t-cols (--l: left width) .t-col .t-scroll .t-panel .t-split .t-row (42 px list row)
     .t-ico (dark icon box) .t-card (.on = amber frame + brackets) .t-grid (--cols) .t-badge (.eq .amber .lvl)
     .t-brk (corner brackets on anything) .t-hatch .t-cta .t-empty
   Put data-nav on every item arrows/WASD should reach; Enter/Space clicks the focused one.
   ================================================================================================== */
