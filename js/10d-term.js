/* ==================================================================================================
   Ship terminal framework: the pre-mission menus (Stratagem Loadout, Weaponry, Ship Management,
   War Table, Systems) share one frame drawn here: a 76 px header (emblem, title, [Q] tabs [E],
   sample bank and rank), a terminal rail on the left ([T] cycles terminals), the body, and a 44 px
   footer with key hints. Styles live in term.css; each screen keeps its body in its own file and
   registers itself with TERM.add(id, def). showStart() (10-hud) opens the frame.

   Keys (menu only: never while a <dialog> is open, a text field or list has focus, Ctrl/Alt/Meta is held, or in play):
     Q / E      previous / next tab          1-9   jump to a tab
     Z / C      previous / next category     T     next terminal (Shift+T back)
     Tab        compare info on/off          Esc   back (compare off, then def.back, then the home terminal)
     H          how to play                  O     operations (no footer hint)
     Arrows / WASD  move between [data-nav] items      Enter / Space  press the focused item
   A screen's onKey(e) sees every key first and returns true to stop the default; the gamepad (TERM.pad, from menuPad
   in 12-controls) goes through the same handler, so onKey gets the d-pad and A as arrows and Enter too.
   A held Q, T, Esc, Enter… fires once; held arrows repeat.

   Spatial navigation (navMove): the nearest [data-nav] item that lies past the focused item's edge in that direction;
   items more beside than ahead are skipped, and so are items scrolled out of view in another panel (a panel with
   nothing visible that way is entered at its nearest item). Moving inside a scroller scrolls it (focusItem scrolls
   only the item's own scrollers, never the clipped body). Entering a [role=listbox] from outside lands on its .on row.

   Focus: a re-render never drops focus to <body> (restoreFocus puts it back on the same item by id or data-* key,
   else the picked .on item, else the first); a screen that redraws part of its body itself wraps that in
   TERM.keepFocus(fn). Keyboard focus on a body item shows #tFocus, amber corner brackets that glide to it (ring());
   .t-card, .t-row, .t-btn, .t-brk and canvases draw their own. Moving the mouse onto an item focuses it silently, so
   the next arrow starts where the pointer is. Hints, tabs, rail buttons and keycaps never take focus on a click, and
   the footer's Enter hint presses the focused (or last focused) body item.

   Fit: header and footer stay on one line at any window size. fit() (after every render, chrome() and resize) steps
   data-fit on .t-head (0-8) and .t-foot (0-4) until nothing overlaps; term.css hides the least important parts per
   level (medals and sector, tab padding, currency labels, rank progress, subtitle, sample bank, smaller title /
   footer gaps, frame hint labels, screen hint labels).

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
     lockTab(tab): a reason string while that tab can't be opened from the tab strip (Q/E, digits, clicks, pad)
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
      '<i id="tFocus" aria-hidden="true"></i>' + // the amber focus brackets that follow keyboard focus (ring())
    '</div><div id="termLegacy" aria-hidden="true"></div>';
  }
  function railHtml() {
    return kc('T', ' data-key="KeyT" role="button" title="Next terminal"') + list().map(d => '<button class="t-term' + (d.id === st.id ? ' on' : '') + '" data-term="' + d.id + '" title="' + esc(d.title) + '" aria-label="' + esc(d.title) + '"><svg viewBox="0 0 24 24">' + (d.glyph || RAIL_GLYPH) + '</svg><span>' + d.short + '</span><b id="tBadge-' + d.id + '">' + (d.badge ? d.badge() || '' : '') + '</b></button>').join('');
  }
  function tabsHtml() {
    const ts = tabsOf(def());
    if (ts.length < 2) return '<span class="t-tab on" aria-current="page">' + ts[0][1] + '</span>';
    return kc('Q', ' data-key="KeyQ" role="button" title="Previous tab"') + ts.map((t, i) => { const lk = lockOf(st.id, t[0]);
      return '<button class="t-tab' + (t[0] === st.tab ? ' on' : '') + (lk ? ' lock' : '') + '" data-ttab="' + t[0] + '"' + (t[0] === st.tab ? ' aria-current="page"' : '') + (lk ? ' aria-disabled="true" title="' + esc(lk) + '"' : '') + '>' + (lk ? '<svg class="t-tablk" viewBox="0 0 12 12" aria-hidden="true"><path d="M3.5 5V3.6a2.5 2.5 0 0 1 5 0V5H10v6H2V5zm1.5 0h2V3.6a1 1 0 0 0-2 0z"/></svg>' : '') + t[1] + (t[2] ? '<i class="t-badge-dot" title="' + esc(t[2]) + '"></i>' : '') + '<i class="t-tabn">' + (i + 1) + '</i></button>'; }).join('') + kc('E', ' data-key="KeyE" role="button" title="Next tab"');
  }
  function teleHtml() {
    const s = SAVE.samples || { c: 0, r: 0 }, medals = Object.keys(SAVE.medals || {}).length;
    const r = typeof rankOf === 'function' ? rankOf(SAVE.xp || 0) : { rank: 1, into: 0, need: 1 };
    const max = typeof VET_MAX !== 'undefined' && r.rank >= VET_MAX, xp = max ? 1 : r.into / Math.max(1, r.need);
    return (typeof goalTrackHtml === 'function' ? goalTrackHtml() : '') + '<div class="t-cur" data-tip="Samples buy stratagems, gear and ship upgrades. Medals: best result per mission.">' +
      '<span class="tc-c"><span class="t-cur-k">CMN</span>' + glyph('sample-c') + '<b>' + s.c + '</b></span><span class="tc-r"><span class="t-cur-k">RARE</span>' + glyph('sample-r') + '<b>' + s.r + '</b></span>' +
      '<span class="tc-m"><span class="t-cur-k">MEDALS</span>' + glyph('medal') + '<b>' + medals + '</b></span><span class="tc-s"><span class="t-cur-k">SECTOR ' + (SAVE.sector || 1) + '</span><b>' + (SAVE.lib || 0) + '%</b></span></div>' +
      '<div class="t-rank" data-tip="Veteran rank · ' + (max ? 'max' : r.into + ' / ' + r.need + ' XP') + '"><b>' + (SAVE.prestige ? 'P' + SAVE.prestige + ' · ' : '') + 'Rank ' + r.rank + '</b><small>' + (max ? 'MAX RANK' : Math.round(xp * 100) + '% to next') + '</small><i><u style="width:' + Math.round(xp * 100) + '%"></u></i></div>';
  }
  function footHtml() {
    const d = def(), cmp = d.compare && d.compare(st.tab), canBack = st.id !== HOME || (d.canBack && d.canBack(st.tab));
    const extra = (d.hints && d.hints(st.tab, curCat())) || [];
    const hint = (k, label, act, cls, id) => '<button class="t-hint' + (cls ? ' ' + cls : '') + '"' + (id ? ' id="' + id + '"' : '') + ' data-act="' + act + '" title="' + esc(label) + '">' + kc(k) + '<span>' + label + '</span></button>';
    const MOUSE = '<svg class="t-mouse" viewBox="0 0 12 16" aria-hidden="true"><rect x="1.5" y="1.5" width="9" height="13" rx="4.5"/><path d="M6 1.5v4"/></svg>';
    return '<div class="t-foot-l">' + hint('Escape', canBack ? 'Back' : 'Close', 'back', canBack ? '' : 'off') + hint('H', 'How to play', 'how', 'sec', 'howBtn') + '</div>' +
      '<div class="t-foot-r">' + extra.map(([k, l]) => hint(k, l, 'key:' + (k.length === 1 ? 'Key' + k : k), 'x')).join('') +
      (cmp ? hint('Tab', 'Compare info', 'compare', 'x' + (st.compare ? ' on' : '')) : '') +
      '<button class="t-hint sel" data-act="select">' + MOUSE + kc('Enter') + '<span>' + ((d.select && d.select(st.tab)) || 'Select') + '</span></button></div>';
  }
  function chrome(pop) {
    const tele = $('tTele'); if (!tele) return;
    tele.innerHTML = teleHtml();
    if (pop) { const c = tele.querySelector('.t-cur'); c.classList.add('pop'); }
    for (const d of list()) { const b = $('tBadge-' + d.id); if (b && d.badge) { const v = d.badge(); b.textContent = v || ''; b.className = v === 'NEW' ? 'new' : /^(\d+)\/\1$/.test(v || '') ? 'full' : ''; } }
    if (typeof goalChrome === 'function') goalChrome();
    fit();
  }
  /* (re)draws the active terminal: title, tabs, rail, footer and the body */
  function render(keepScroll) {
    const d = def(); if (!d || !$('shipTerm')) return;
    const moved = st.shownTerm !== st.id; st.shownTerm = st.id;
    const body = $('tBody'), sc = keepScroll ? [...body.querySelectorAll('.t-scroll, .t-legacy')].map(e => e.scrollTop) : null;
    const view = st.id + ':' + st.tab, tabMoved = st.shown !== view, fk0 = focusKey();
    const fk = tabMoved && fk0 ? { none: true } : fk0; // another view: focus its picked (or first) item, not the old item's slot
    st.shown = view;
    parkLegacy();
    if (st.rendered && st.rendered.leave) try { st.rendered.leave(); } catch (e) { console.error(e); }
    $('tTitle').textContent = d.title;
    $('tSub').textContent = d.sub ? d.sub(st.tab) || '' : '';
    if (moved) { const h = document.querySelector('#shipTerm .t-title'); h.classList.remove('fresh'); void h.offsetWidth; h.classList.add('fresh'); } // another terminal: its title wipes in
    $('tTabs').innerHTML = tabsHtml();
    $('tTabs').classList.toggle('fresh', tabMoved); // the hatching under the new tab slides in (only when the tab changed)
    $('tRail').innerHTML = railHtml();
    $('tFoot').innerHTML = footHtml();
    $('shipTerm').classList.toggle('t-compare', !!(st.compare && d.compare && d.compare(st.tab)));
    $('shipTerm').dataset.term = st.id; $('shipTerm').dataset.tab = st.tab;
    const cat = curCat();
    body.innerHTML = d.render ? d.render(st.tab, cat) : '';
    body.classList.remove('swap', 'l', 'r'); if (!keepScroll) { void body.offsetWidth; body.classList.add('swap', st.dir < 0 ? 'l' : 'r'); }
    st.rendered = d;
    if (d.legacy) showLegacy(d.legacy(st.tab), body.querySelector('.t-view') || body);
    if (d.bind) d.bind(body, st.tab, cat);
    if (sc) [...body.querySelectorAll('.t-scroll, .t-legacy')].forEach((e, i) => { if (sc[i] != null) e.scrollTop = sc[i]; });
    G.briefTab = legacyId();
    if (typeof GUIDE !== 'undefined') { GUIDE.bind(); GUIDE.step(G.briefTab); } // #howBtn opens the guide
    MTIP.prepare();
    if (typeof goalChrome === 'function') goalChrome();
    fit();
    restoreFocus(fk);
  }
  /* the old briefing tab id for the current view (G.briefTab, the guide and older code read it) */
  function legacyId() {
    for (const k in ALIAS) if (ALIAS[k][0] === st.id && (ALIAS[k][1] == null || ALIAS[k][1] === st.tab)) return k;
    return st.id;
  }

  /* ---------- fit: the header and footer stay on one line at any width ----------
     Header levels drop the least important telemetry first: 1 medals + sector, 2 narrower tabs, 3 currency labels,
     4 the rank's progress line, 5 the subtitle, 6 the sample bank, 7 smaller title. Footer levels: 1 tighter gaps,
     2 frame hints (T, H, O) as keycaps only, 3 screen hints as keycaps only, 4 every hint but Back and Select. */
  function fitBar(el, max, ok) {
    if (!el) return;
    for (let n = 0; n <= max; n++) { el.dataset.fit = n; if (ok(el)) return; }
  }
  const fits = el => el.scrollWidth <= el.clientWidth + 1;
  function fit() {
    const head = document.querySelector('#shipTerm .t-head'); if (!head || !head.offsetWidth) return;
    // every title part and tab must end 12px before the telemetry (the title block itself may shrink, so check its children)
    fitBar(head, 8, h => {
      if (!fits(h)) return false;
      const tele = h.lastElementChild, lim = tele.offsetWidth ? tele.getBoundingClientRect().left - 12 : h.getBoundingClientRect().right;
      return [...h.querySelectorAll('.t-title > *, .t-tab')].every(e => !e.offsetWidth || e.getBoundingClientRect().right <= lim + 0.5);
    });
    const foot = $('tFoot');
    fitBar(foot, 4, f => fits(f) && [...f.children].every(fits) && (f.children.length < 2 || f.children[0].getBoundingClientRect().right <= f.children[1].getBoundingClientRect().left - 12));
  }
  let fitRaf = 0;
  addEventListener('resize', () => { if (!opened || fitRaf) return; fitRaf = requestAnimationFrame(() => { fitRaf = 0; fit(); ring(); }); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (opened) fit(); });

  /* ---------- focus: never lost to <body> by a re-render, and drawn as amber corner brackets ---------- */
  const ATTR_SKIP = /^data-(nav|tip|ring)$/;
  /* remembers which body item has focus (its id, its first data-* attribute, or its place in the nav order) */
  function focusKey() {
    const a = document.activeElement;
    if (!a || a === document.body) return { none: true };
    if (!a.closest('#shipTerm')) return null; // focus is in a dialog or elsewhere: leave it alone
    if (!a.closest('#tBody')) return { none: true }; // header, rail or footer button: rebuilt by render
    let sel = '';
    if (a.id) sel = '#' + CSS.escape(a.id);
    else for (const at of a.attributes) if (at.name.startsWith('data-') && !ATTR_SKIP.test(at.name)) { sel = a.tagName.toLowerCase() + '[' + at.name + '="' + CSS.escape(at.value) + '"]'; break; }
    return { sel, idx: navItems().indexOf(a) };
  }
  /* puts focus back on the same item after the body was rebuilt, else on the selected (.on) or first nav item */
  function restoreFocus(k) {
    const a = document.activeElement;
    if (!k || !opened || (a && a !== document.body && a.isConnected)) return;
    const body = $('tBody'); if (!body) return;
    const items = navItems();
    let el = null;
    if (k.sel) try { el = body.querySelector(k.sel); } catch (e) { el = null; }
    if (el && !items.includes(el) && !el.matches('input, select, textarea, button, [tabindex]')) el = null;
    if (!el && k.idx >= 0) el = items[Math.min(k.idx, items.length - 1)] || null;
    if (!el) { const cs = new Map(), on = e => e.classList.contains('on'), vis = items.filter(e => { const b = navBox(e, null, cs); return b && !b.far; }); el = vis.find(on) || vis[0] || items.find(on) || items[0] || null; }
    // a body without nav items (older markup): its first control, else the open terminal's rail button
    if (!el) el = [...body.querySelectorAll('button:not([disabled]), select, input, [tabindex="0"]')].find(e => e.getClientRects().length) || document.querySelector('#tRail .t-term.on');
    if (el) {
      el.focus({ preventScroll: true });
      // a mouse user's click re-rendered the view: no tooltip popping up on the item focus landed on (MTIP shows tips on focusin)
      if (!el.matches(':focus-visible') && typeof MTIP !== 'undefined') requestAnimationFrame(() => { if (document.activeElement === el) MTIP.hide(); });
    }
    ring();
  }
  /* runs fn (a screen re-drawing part of its body itself) and keeps keyboard focus on the equivalent item */
  function keepFocus(fn) { const k = focusKey(); const r = fn(); restoreFocus(k); return r; }
  /* the bracket ring (#tFocus) follows the focused [data-nav] item; .t-card, .t-row, .t-btn and .t-brk draw their own */
  const OWN_RING = '.t-card, .t-row, .t-btn, .t-brk, canvas, [data-ring="off"]';
  let ringRaf = 0, ringOn = null, ringClip = null;
  function ringTarget() {
    const a = document.activeElement;
    if (!a || a === document.body || !a.matches || !a.matches('#tBody [data-nav]') || a.matches(OWN_RING)) return null;
    try { if (!a.matches(':focus-visible')) return null; } catch (e) { /* old browser: always show */ }
    return a;
  }
  function clipBox(a) { // the nearest scrolling ancestor inside the body (the ring never floats over header or footer)
    for (let p = a.parentElement; p; p = p.parentElement) {
      if (p.id === 'tBody') return p;
      const s = getComputedStyle(p); if (/(auto|scroll|hidden)/.test(s.overflowY) || /(auto|scroll|hidden)/.test(s.overflowX)) return p;
    }
    return $('tBody');
  }
  function ringTick() {
    ringRaf = 0;
    const r = $('tFocus'); if (!r) return;
    const a = ringTarget();
    if (!a) { r.classList.remove('on'); ringOn = null; return; }
    if (a !== ringOn) { ringClip = clipBox(a); if (!ringOn) r.classList.add('snap'); ringOn = a; }
    const own = e => { const o = e.getBoundingClientRect(); return { left: uiLocal(o.left), top: uiLocal(o.top), right: uiLocal(o.right), bottom: uiLocal(o.bottom), width: uiLocal(o.width), height: uiLocal(o.height) }; };
    const b = own(a), c = own(ringClip), p = 3; // the terminal is zoomed on big windows (10a-scale): work in its own px
    const x = Math.round(b.left) - p, y = Math.round(b.top) - p, w = Math.round(b.width) + 2 * p, h = Math.round(b.height) + 2 * p;
    const ct = Math.max(0, c.top - y), cb = Math.max(0, y + h - c.bottom), cl = Math.max(0, c.left - x), cr = Math.max(0, x + w - c.right);
    r.style.transform = 'translate(' + x + 'px,' + y + 'px)'; r.style.width = w + 'px'; r.style.height = h + 'px';
    r.style.clipPath = ct || cb || cl || cr ? 'inset(' + ct + 'px ' + cr + 'px ' + cb + 'px ' + cl + 'px)' : '';
    r.classList.toggle('on', ct + cb < h - 6 && cl + cr < w - 6);
    if (r.classList.contains('snap')) { void r.offsetWidth; r.classList.remove('snap'); }
    ringRaf = requestAnimationFrame(ringTick); // keeps following while the item scrolls or animates
  }
  function ring() { if (!ringRaf) ringRaf = requestAnimationFrame(ringTick); }
  addEventListener('focusin', ring); addEventListener('focusout', ring);
  /* mouse and keyboard agree: a real mouse move onto a nav item moves focus there (no scroll, no ring unless the
     keyboard was in use), so the next arrow press starts from what the pointer is on */
  function onHover(e) {
    if (!(e.movementX || e.movementY) || e.buttons) return;
    const t = e.target.closest && e.target.closest('#tBody [data-nav]'); if (!t || t === document.activeElement || t.disabled) return;
    const a = document.activeElement;
    if (a && a !== document.body && (!a.closest('#tBody') || typing(a) || a.tagName === 'SELECT')) return;
    t.focus({ preventScroll: true, focusVisible: false }); // the item's own hover look shows; the ring waits for a key
  }

  /* ---------- navigation ---------- */
  function go(id, tab, cat, quiet) {
    if (!defs[id]) id = HOME;
    if (!defs[id]) id = list()[0].id;
    const ts = tabsOf(defs[id]);
    if (!tab || !ts.some(t => t[0] === tab)) tab = st.tabs[id] && ts.some(t => t[0] === st.tabs[id]) ? st.tabs[id] : ts[0][0];
    const same = st.id === id && st.tab === tab;
    if (!same) { // the body slides in from the side you moved towards
      const l = list(), oi = l.findIndex(x => x.id === st.id), ni = l.findIndex(x => x.id === id);
      st.dir = st.id !== id ? (ni < oi ? -1 : 1) : (ts.findIndex(t => t[0] === tab) < ts.findIndex(t => t[0] === st.tab) ? -1 : 1);
    }
    st.id = id; st.tab = tab; st.tabs[id] = tab;
    if (cat) st.cats[catKey()] = cat;
    if (!quiet) { AU.init(); AU.play('beep', 1); }
    render(same);
  }
  /* a screen may hold a tab shut (def.lockTab(tab) returns the reason): tab keys, clicks and the pad refuse it with a
     toast; go() itself (code, tests, a screen's own buttons) still opens it */
  function lockOf(id, t) { const d = defs[id]; return (d && d.lockTab && d.lockTab(t)) || null; }
  function tabTo(t) {
    const why = lockOf(st.id, t);
    if (why) { AU.init(); AU.play('err'); toast(why, true); shake(document.querySelector('#tTabs [data-ttab="' + t + '"]')); return; }
    go(st.id, t);
  }
  function tab(dir) { const ts = tabsOf(def()); if (ts.length < 2) return false; const i = ts.findIndex(t => t[0] === st.tab); tabTo(ts[(i + dir + ts.length) % ts.length][0]); return true; }
  function cat(dir) {
    const cs = catsOf(def(), st.tab); if (!cs || cs.length < 2) return false;
    const i = cs.findIndex(x => x[0] === curCat());
    st.cats[catKey()] = cs[(i + dir + cs.length) % cs.length][0];
    AU.init(); AU.play('beep', 2);
    if (def().onCat) keepFocus(() => def().onCat(st.cats[catKey()])); else render(true);
    return true;
  }
  function term(dir) { const l = list(), i = l.findIndex(d => d.id === st.id); go(l[(i + dir + l.length) % l.length].id); }
  function setCompare(on) {
    const d = def(); if (!(d.compare && d.compare(st.tab))) return false;
    st.compare = on == null ? !st.compare : on; AU.init(); AU.play('beep', 3);
    if (d.onCompare) { keepFocus(() => d.onCompare(st.compare)); $('shipTerm').classList.toggle('t-compare', st.compare); $('tFoot').innerHTML = footHtml(); fit(); }
    else render(true);
    return true;
  }
  function back() {
    const d = def();
    if (st.compare && d.compare && d.compare(st.tab)) { setCompare(false); return true; }
    if (d.back && d.back(st.tab)) return true;
    if (st.id !== HOME) { st.dir = -1; go(HOME); return true; }
    return false;
  }
  /* arrows / WASD: move focus to the nearest [data-nav] item in that direction */
  function navItems() { const b = $('tBody'); return b ? [...b.querySelectorAll('[data-nav]:not([disabled])')].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden') : []; }
  const SCROLLS = /(auto|scroll)/, CLIPS = /(auto|scroll|hidden|clip)/;
  /* the nearest ancestor inside the body that scrolls (a .t-scroll, a stacked column list…), or null */
  function scroller(e) {
    for (let p = e.parentElement; p && p.id !== 'tBody'; p = p.parentElement) { const s = getComputedStyle(p); if (SCROLLS.test(s.overflowY) || SCROLLS.test(s.overflowX)) return p; }
    return null;
  }
  /* where an item lies for navigation: its box, or, when it is scrolled out of view in a panel that doesn't hold the
     focused item (cur), its box moved to the nearest edge of that panel (moving there scrolls it in); null when it is cut
     off by a box that can't scroll (outside the body). An item in the same scroller as cur keeps its real box. */
  function navBox(e, cur, cs) {
    let r = e.getBoundingClientRect(), far = 0;
    for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) {
      let s = cs.get(p); if (!s) { const c = getComputedStyle(p); s = c.overflowX + ' ' + c.overflowY; cs.set(p, s); }
      if (cur && SCROLLS.test(s) && p.contains(cur)) break; // the shared scroller brings it into view
      if (CLIPS.test(s)) {
        const b = p.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        if (x < b.left || x > b.right || y < b.top || y > b.bottom) {
          if (!SCROLLS.test(s)) return null;
          const t = Math.max(b.top, Math.min(r.top, b.bottom - r.height)), l = Math.max(b.left, Math.min(r.left, b.right - r.width));
          far += Math.abs(t - r.top) + Math.abs(l - r.left);
          r = { left: l, top: t, right: l + r.width, bottom: t + r.height, width: r.width, height: r.height };
        }
      }
      if (p.id === 'tBody') break;
    }
    return { r, far };
  }
  function navMove(dx, dy) {
    const items = navItems(); if (!items.length) return false;
    const cs = new Map(), on = e => e.classList.contains('on');
    const cur = items.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) { const vis = items.filter(e => { const b = navBox(e, null, cs); return b && !b.far; }); focusItem(vis.find(on) || vis[0] || items.find(on) || items[0]); return true; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bs = Infinity;
    for (const e of items) {
      if (e === cur || e.contains(cur) || cur.contains(e)) continue;
      const nb = navBox(e, cur, cs); if (!nb) continue;
      const r = nb.r, x = r.left + r.width / 2, y = r.top + r.height / 2;
      // distance along the move from the near edges (a wide item next to a narrow one is still "right of" it);
      // the target must lie past the focused item's edge
      const along = dx ? (dx > 0 ? r.left - a.right : a.left - r.right) : (dy > 0 ? r.top - a.bottom : a.top - r.bottom);
      if (along < -4) continue;
      const overlap = dx ? (r.bottom > a.top + 2 && r.top < a.bottom - 2) : (r.right > a.left + 2 && r.left < a.right - 2);
      const across = dx ? Math.abs(y - ay) : Math.abs(x - ax);
      if (!overlap && across > Math.max(0, along)) continue; // more beside than ahead: not in this direction
      // an item scrolled out of view in another panel only wins when nothing visible lies that way
      const s = Math.max(0, along) + across * (overlap ? 0.3 : 2.5) + (nb.far ? 1e5 + nb.far : 0);
      if (s < bs) { bs = s; best = e; }
    }
    // entering a list from outside lands on its picked row ([role=listbox] holding a .on item), not the row level with you
    const lb = best && best.closest('[role=listbox]');
    if (lb && !lb.contains(cur)) { const pick = items.find(e => on(e) && lb.contains(e)); if (pick) best = pick; }
    if (best) { focusItem(best); AU.init(); AU.play('beep', 0); }
    return true;
  }
  /* focuses a body item and scrolls only its own scroller (scrollIntoView would also shift the clipped body) */
  function focusItem(e) {
    e.focus({ preventScroll: true });
    for (let sc = scroller(e); sc; sc = scroller(sc)) { // inner scroller first, then any that holds it
      const r = e.getBoundingClientRect(), b = sc.getBoundingClientRect(), s = getComputedStyle(sc), m = 6;
      const dy = !SCROLLS.test(s.overflowY) ? 0 : r.top < b.top + m ? r.top - b.top - m : r.bottom > b.bottom - m ? Math.min(r.bottom - b.bottom + m, r.top - b.top - m) : 0;
      const dx = !SCROLLS.test(s.overflowX) ? 0 : r.left < b.left + m ? r.left - b.left - m : r.right > b.right - m ? Math.min(r.right - b.right + m, r.left - b.left - m) : 0;
      if (dx || dy) sc.scrollBy(uiLocal(dx), uiLocal(dy));
    }
    ring();
  }
  /* presses an item as Enter would: the item's own key handler first (the war map), then the frame's */
  function press(el) {
    const ev = new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter', cancelable: true }); // not bubbling: only the element's own handler
    el.dispatchEvent(ev); if (ev.defaultPrevented) return true;
    return handle(fake('Enter', el), true);
  }
  /* the footer's Enter hint: presses the focused body item, or the one focused last (clicking the hint never takes focus) */
  function select() {
    const items = navItems(), a = document.activeElement;
    const f = items.includes(a) ? a : items.includes(lastNav) ? lastNav : null;
    if (!f) { const p = items.find(e => e.classList.contains('on')) || items[0]; if (p) focusItem(p); return; }
    if (f !== a) f.focus({ preventScroll: true });
    press(f);
  }
  const typing = t => t && (t.isContentEditable || (t.tagName === 'INPUT' && !/^(checkbox|radio|button|range)$/.test(t.type)) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
  const NATIVE = 'button, a[href], summary, input, select, textarea';
  const REPEATS = /^(Arrow(Up|Down|Left|Right)|Key[WASD])$/; // keys that may auto-repeat when held
  /* one handler for real keys, clicked keycaps and the gamepad (pad = true: Enter presses buttons itself, since a
     synthetic key can't). Returns true when the key was used. */
  function handle(e, pad) {
    const d = def(); if (!d) return false;
    if (d.onKey && d.onKey(e, st.tab, curCat())) return true;
    const k = e.code, a = document.activeElement, inRange = a && a.type === 'range';
    if (e.repeat && !REPEATS.test(k)) return /^(Key[QETZCHOB]|Digit\d|Tab|Escape|Enter|NumpadEnter|Space)$/.test(k); // a held Q, T, Esc or Enter fires once (no repeat buys)
    if (k === 'KeyQ') return tab(-1);
    if (k === 'KeyE') return tab(1);
    if (/^Digit[1-9]$/.test(k)) { const ts = tabsOf(d), i = +k.slice(5) - 1; if (!ts[i] || ts.length < 2) return false; if (ts[i][0] !== st.tab) tabTo(ts[i][0]); return true; }
    if (k === 'KeyZ') return cat(-1);
    if (k === 'KeyC') return cat(1);
    if (k === 'KeyT') { term(e.shiftKey ? -1 : 1); return true; }
    if (k === 'Tab') return setCompare(); // without compare, Tab keeps the browser's focus order
    if (k === 'Escape') return back();
    if (k === 'KeyB' && typeof goalOpen === 'function') { goalOpen(); return true; } // the header's goal tracker
    if (k === 'KeyH') { $('howBtn')?.click(); return true; }
    if (k === 'KeyO') { if (typeof openOperations === 'function') openOperations(); return true; } // no footer hint any more
    if (inRange && (k === 'ArrowLeft' || k === 'ArrowRight')) return false; // the slider steps itself (menuPad steps it for the pad)
    if (k === 'ArrowUp' || k === 'KeyW') return navMove(0, -1);
    if (k === 'ArrowDown' || k === 'KeyS') return navMove(0, 1);
    if (k === 'ArrowLeft' || k === 'KeyA') return navMove(-1, 0);
    if (k === 'ArrowRight' || k === 'KeyD') return navMove(1, 0);
    if (k === 'Enter' || k === 'Space') {
      if (a && a !== document.body && a.closest('#shipTerm')) {
        if (a.matches('input[type=checkbox], input[type=radio]')) { if (k === 'Enter' || pad) { a.click(); return true; } return false; }
        if (a.matches(NATIVE)) { if (!pad || a.id === 'playBtn' || a.tagName === 'SELECT' || typing(a)) return false; a.click(); return true; } // the browser presses it (playBtn: menuPad holds it)
        if (a.matches('#tBody [data-nav], [role=button]')) { a.click(); return true; }
      }
      const items = navItems(), on = items.find(x => x.classList.contains('on')) || items[0];
      if (on) { focusItem(on); return true; }
      return false;
    }
    return false;
  }
  const blocked = () => !opened || G.state !== 'menu' || !$('shipTerm') || !!document.querySelector('dialog[open]');
  function onKey(e) {
    if (blocked() || typing(e.target)) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return; // a focused widget (war map, slider) used the key
    if (handle(e, false)) e.preventDefault();
    ring();
  }
  addEventListener('keydown', onKey);
  /* clicks on the frame: tabs, terminals, categories, keycaps and footer hints */
  function onClick(e) {
    // #shipTerm itself carries data-term (the open terminal), so it must not count as a rail button
    const t = e.target.closest('[data-ttab],[data-term]:not(#shipTerm),[data-tcat],[data-key],[data-act]'); if (!t || !t.closest('#shipTerm')) return;
    if (t.dataset.ttab) tabTo(t.dataset.ttab);
    else if (t.dataset.term) go(t.dataset.term);
    else if (t.dataset.tcat) { if (t.dataset.tcat !== curCat()) { st.cats[catKey()] = t.dataset.tcat; AU.init(); AU.play('beep', 2); if (def().onCat) keepFocus(() => def().onCat(t.dataset.tcat)); else render(true); } }
    else if (t.dataset.key) key(t.dataset.key);
    else if (t.dataset.act) {
      const a = t.dataset.act;
      if (a === 'back') back();
      else if (a === 'term') term(1);
      else if (a === 'compare') setCompare();
      else if (a === 'how') { /* #howBtn's own onclick (GUIDE.bind) opens the guide */ }
      else if (a === 'ops') { if (typeof openOperations === 'function') openOperations(); }
      else if (a === 'select') select();
      else if (a.startsWith('key:')) key(a.slice(4));
    }
  }
  /* frame controls (hints, tabs, rail, keycaps) never take focus from a mouse press: focus stays on the body item,
     so the Enter hint presses what you picked and the next arrow starts from there */
  function onDown(e) { if (e.button === 0 && e.target.closest && e.target.closest('.t-hint, .t-tab, .t-term, [data-key]')) e.preventDefault(); }
  /* the last body item that had focus (the Enter hint presses it if focus has moved off the body since) */
  let lastNav = null;
  addEventListener('focusin', e => { const t = e.target; if (opened && t && t.matches && t.matches('#tBody [data-nav]')) lastNav = t; });
  /* gamepad (menuPad in 12-controls): LB/RB tabs, LT/RT categories, X terminals, Y compare, B back, d-pad moves,
     A presses. Goes through the same handler as the keyboard; a focused widget with its own key handling (the war
     map) gets the key first. Returns false when menuPad should act (sliders, hold-to-deploy, nothing to move to). */
  const PAD = { LB: 'KeyQ', RB: 'KeyE', LT: 'KeyZ', RT: 'KeyC', X: 'KeyT', Y: 'Tab', Enter: 'Enter', Escape: 'Escape', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight' };
  function fake(code, target) {
    const e = new KeyboardEvent('keydown', { code, key: code === 'Escape' || code === 'Enter' || code === 'Tab' || /^Arrow/.test(code) ? code : code.replace(/^(Key|Digit)/, '').toLowerCase(), bubbles: true, cancelable: true });
    Object.defineProperty(e, 'target', { value: target || document.body });
    return e;
  }
  function pad(key) {
    if (blocked()) return false;
    const code = PAD[key]; if (!code) return false;
    const a = document.activeElement;
    // the focused body item's own key handler first (the war map browses planets), as a real key would reach it
    if (a && a !== document.body && a.id !== 'playBtn' && a.closest('#tBody') && /^(Arrow|Enter)/.test(code)) {
      const ev = new KeyboardEvent('keydown', { code, key: code, cancelable: true }); // not bubbling: only the element's own handler
      a.dispatchEvent(ev); if (ev.defaultPrevented) { ring(); return true; }
    }
    if (/^Arrow/.test(code) && a && (a.type === 'range' || a.tagName === 'SELECT') && (code === 'ArrowLeft' || code === 'ArrowRight' || a.tagName === 'SELECT')) return false; // menuPad steps sliders and lists
    const used = handle(fake(code, a), true); // def.onKey first (screens with their own grid navigation), then the frame
    ring();
    return used || /^(LB|RB|LT|RT|X|Y)$/.test(key); // shoulder and face buttons never fall through to menuPad's focus cycling
  }
  /* send a key to the screen as if pressed (footer hints, clickable keycaps) */
  function key(code) {
    if (blocked()) return;
    handle(fake(code), false);
    ring();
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
    $('shipTerm').addEventListener('mousedown', onDown);
    $('shipTerm').addEventListener('mousemove', onHover);
    buildLegacy();
    chrome();
    // first open, or code picked another old tab id before calling showStart() (G.briefTab = 'mission' after a restart or an operation start)
    const want = G.briefTab || 'mission';
    if (!st.id || want !== legacyId()) { const a = ALIAS[want]; if (a) { st.id = a[0]; st.tab = a[1]; } else if (defs[want]) { st.id = want; st.tab = null; } }
    go(st.id || HOME, st.tab, null, true);
  }
  function close() { opened = false; cancelAnimationFrame(ringRaf); ringRaf = 0; ringOn = null; if (st.rendered && st.rendered.leave) try { st.rendered.leave(); } catch (e) { console.error(e); } st.rendered = null; }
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

  /* redraws only the footer hints (a screen whose hints(tab, cat) changed without a full render) */
  function foot() { if (!opened || !$('tFoot')) return; $('tFoot').innerHTML = footHtml(); fit(); }
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  return { add, go, open, close, render, chrome, back, tab, cat, term, setCompare, key, pad, navMove, focusItem, legacyId, ALIAS, defs, st, HOME,
    fit, foot, ring, keepFocus, navItems, reduced,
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
   Frame functions: TERM.go(id, tab, cat, quiet)  TERM.render(keepScroll)  TERM.chrome(pop) (header telemetry, badges)
     TERM.foot() (footer hints only)  TERM.fit() (re-fit header and footer)  TERM.keepFocus(fn) (redraw part of the body
     without losing focus)  TERM.navItems()  TERM.navMove(dx, dy)  TERM.focusItem(el)  TERM.ring() (re-place the focus
     brackets after moving something)  TERM.key(code) (as if pressed)  TERM.pad(key)  TERM.reduced() (reduced motion)
   ================================================================================================== */
