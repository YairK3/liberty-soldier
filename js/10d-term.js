/* ==================================================================================================
   Menu frame: one bar on top and the screen below it. Nothing else.
   The bar holds the five screens (MISSION, LOADOUT, ARMORY, SHIP, SETTINGS), the sample bank and DEPLOY (#playBtn),
   which drops into the picked mission from any screen. A screen with parts of its own (Armory, Settings) gets a second,
   smaller strip of tabs. Each screen keeps its body in its own file and registers itself with TERM.add(id, def).
   showStart() (10-hud) opens the frame. Styles: term.css.

   House rules (Yair, Jan 2027): no descriptions, no tooltips, no key hints, no counters nobody acts on. A word stays on
   a menu only if the player can't choose or act without it.

   Keys (menu only: never while a <dialog> is open, a text field or list has focus, Ctrl/Alt/Meta is held, or in play):
     Q / E or 1-5   screens           Z / C   the screen's own tabs        Esc   back to MISSION
     Arrows / WASD  move between [data-nav] items      Enter / Space  press the focused item      F  DEPLOY
   A screen's onKey(e, tab) sees every key first and returns true to stop the default; the gamepad (TERM.pad, from menuPad
   in 12-controls) goes through the same handler. A held key fires once; held arrows repeat.

   Spatial navigation (navMove): the nearest [data-nav] item past the focused item's edge in that direction. Focus never
   drops to <body> on a re-render (restoreFocus); a screen that redraws part of its body wraps that in TERM.keepFocus(fn).

   def = {
     title: 'ARMORY', order: 30,
     tabs: [['primary', 'PRIMARY'], …] the screen's own tabs (leave out for none),
     render(tab): html for the body (wrap it in <div class="t-view">),
     bind(body, tab): wire the rendered body,
     leave(): stop canvases or timers when the screen is left,
     onKey(e, tab): return true when the screen handled the key,
     back(tab): return true when Esc closed something inside the screen,
     alias: { war: null }  other ids this screen answers to (setBriefTab), value = its tab or null
   }
   ================================================================================================== */
const TERM = (() => {
  const defs = {};
  const st = { id: null, tab: null, tabs: {} };
  const HOME = 'mission';
  const ALIAS = {}; // old briefing tab id → [terminal, tab]
  let opened = false, lastFocus = null;

  /* ---------- registry ---------- */
  function add(id, def) {
    defs[id] = Object.assign({ order: 50 }, def, { id });
    for (const k in defs[id].alias || {}) ALIAS[k] = [id, defs[id].alias[k]];
    if (opened && st.id === id) render(true);
  }
  const list = () => Object.values(defs).sort((a, b) => a.order - b.order);
  const def = () => defs[st.id];
  const tabsOf = d => (typeof d.tabs === 'function' ? d.tabs() : d.tabs) || [['main', d.title]];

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
  const many = d => tabsOf(d).length > 1;
  function shell() {
    return '<div id="shipTerm" role="application" aria-label="Ship menu">' +
      '<header class="t-head"><span class="t-emb">' + emblem() + '</span><nav class="t-tabs" id="tTabs" aria-label="Screens"></nav><div class="t-tele" id="tTele"></div>' +
        '<button class="t-go" id="playBtn"><b>DEPLOY</b></button></header>' +
      '<nav class="t-subs" id="tSubs" aria-label="Tabs"></nav>' +
      '<main class="t-body" id="tBody"></main>' +
      '<i id="tFocus" aria-hidden="true"></i>' + // the amber focus brackets that follow keyboard focus (ring())
    '</div>';
  }
  const tabsHtml = () => list().map(d => '<button class="t-tab' + (d.id === st.id ? ' on' : '') + '" data-term="' + d.id + '"' + (d.id === st.id ? ' aria-current="page"' : '') + '>' + d.title + '</button>').join('');
  const subsHtml = d => many(d) ? tabsOf(d).map(t => '<button class="t-sub' + (t[0] === st.tab ? ' on' : '') + '" data-ttab="' + t[0] + '"' + (t[0] === st.tab ? ' aria-current="page"' : '') + '>' + t[1] + '</button>').join('') : '';
  function teleHtml() {
    const s = SAVE.samples || { c: 0, r: 0 };
    return '<div class="t-cur" aria-label="Samples"><span class="tc-c">' + glyph('sample-c') + '<b>' + s.c + '</b></span><span class="tc-r">' + glyph('sample-r') + '<b>' + s.r + '</b></span></div>';
  }
  function chrome(pop) { // the sample bank
    const tele = $('tTele'); if (!tele) return;
    tele.innerHTML = teleHtml();
    if (pop) tele.querySelector('.t-cur').classList.add('pop');
  }
  /* DEPLOY: drop into the picked mission from any screen */
  function drop() {
    if (!opened || G.state !== 'menu') return;
    AU.init();
    if (!SAVE.loadout.length) { AU.play('err'); go('loadout', null, true); toast('Pick a stratagem', true); return; }
    const b = $('playBtn'); if (!b || b.classList.contains('go')) return;
    AU.play('lock'); b.classList.add('go'); // the button flashes, then the drop
    setTimeout(() => { if (b.isConnected && G.state === 'menu') deploy(); }, 260);
  }
  /* (re)draws the active terminal: title, tabs, rail, footer and the body */
  function render(keepScroll) {
    const d = def(); if (!d || !$('shipTerm')) return;
    const body = $('tBody'), sc = keepScroll ? [...body.querySelectorAll('.t-scroll')].map(e => e.scrollTop) : null;
    const view = st.id + ':' + st.tab, tabMoved = st.shown !== view, fk0 = focusKey();
    const fk = tabMoved && fk0 ? { none: true } : fk0; // another view: focus its picked (or first) item, not the old item's slot
    st.shown = view;
    if (st.rendered && st.rendered.leave) try { st.rendered.leave(); } catch (e) { console.error(e); }
    $('tTabs').innerHTML = tabsHtml();
    $('tSubs').innerHTML = subsHtml(d);
    $('shipTerm').classList.toggle('t-hassub', many(d));
    $('shipTerm').dataset.term = st.id; $('shipTerm').dataset.tab = st.tab;
    body.innerHTML = d.render ? d.render(st.tab) : '';
    body.classList.remove('swap', 'l', 'r'); if (!keepScroll) { void body.offsetWidth; body.classList.add('swap', st.dir < 0 ? 'l' : 'r'); }
    st.rendered = d;
    if (d.bind) d.bind(body, st.tab);
    if (sc) [...body.querySelectorAll('.t-scroll')].forEach((e, i) => { if (sc[i] != null) e.scrollTop = sc[i]; });
    G.briefTab = legacyId();
    if (typeof MTIP !== 'undefined') MTIP.prepare();
    restoreFocus(fk);
  }
  /* the old briefing tab id for the current view (G.briefTab, the guide and older code read it) */
  function legacyId() {
    for (const k in ALIAS) if (ALIAS[k][0] === st.id && (ALIAS[k][1] == null || ALIAS[k][1] === st.tab)) return k;
    return st.id;
  }

  addEventListener('resize', () => { if (opened) ring(); });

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
  function go(id, tab, quiet) {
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
    if (!quiet) { AU.init(); AU.play('beep', 1); }
    render(same);
  }
  const step = (l, i, dir) => l[(i + dir + l.length) % l.length];
  function term(dir) { const l = list(); go(step(l, l.findIndex(d => d.id === st.id), dir).id); return true; } // Q / E: the next screen
  function tab(dir) { const ts = tabsOf(def()); if (ts.length < 2) return false; go(st.id, step(ts, ts.findIndex(t => t[0] === st.tab), dir)[0]); return true; } // Z / C: the screen's own tabs
  function back() {
    const d = def();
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
  const typing = t => t && (t.isContentEditable || (t.tagName === 'INPUT' && !/^(checkbox|radio|button|range)$/.test(t.type)) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
  const NATIVE = 'button, a[href], summary, input, select, textarea';
  const REPEATS = /^(Arrow(Up|Down|Left|Right)|Key[WASD])$/; // keys that may auto-repeat when held
  /* one handler for real keys, clicked keycaps and the gamepad (pad = true: Enter presses buttons itself, since a
     synthetic key can't). Returns true when the key was used. */
  function handle(e, pad) {
    const d = def(); if (!d) return false;
    if (d.onKey && d.onKey(e, st.tab)) return true;
    const k = e.code, a = document.activeElement, inRange = a && a.type === 'range';
    if (e.repeat && !REPEATS.test(k)) return /^(Key[QEZCF]|Digit\d|Tab|Escape|Enter|NumpadEnter|Space)$/.test(k); // a held Q, T, Esc or Enter fires once (no repeat buys)
    if (k === 'KeyQ') return term(-1);
    if (k === 'KeyE') return term(1);
    if (/^Digit[1-9]$/.test(k)) { const l = list(), i = +k.slice(5) - 1; if (!l[i]) return false; if (l[i].id !== st.id) go(l[i].id); return true; }
    if (k === 'KeyZ') return tab(-1);
    if (k === 'KeyC') return tab(1);
    if (k === 'KeyF') { drop(); return true; }
    if (k === 'Escape') return back();
    if (k === 'KeyO') { if (typeof openOperations === 'function') openOperations(); return true; }
    if (inRange && (k === 'ArrowLeft' || k === 'ArrowRight')) return false; // the slider steps itself (menuPad steps it for the pad)
    if (k === 'ArrowUp' || k === 'KeyW') return navMove(0, -1);
    if (k === 'ArrowDown' || k === 'KeyS') return navMove(0, 1);
    if (k === 'ArrowLeft' || k === 'KeyA') return navMove(-1, 0);
    if (k === 'ArrowRight' || k === 'KeyD') return navMove(1, 0);
    if (k === 'Enter' || k === 'Space') {
      if (a && a !== document.body && a.closest('#shipTerm')) {
        if (a.matches('input[type=checkbox], input[type=radio]')) { if (k === 'Enter' || pad) { a.click(); return true; } return false; }
        if (a.matches(NATIVE)) { if (!pad || a.tagName === 'SELECT' || typing(a)) return false; a.click(); return true; } // the browser presses it (playBtn: menuPad holds it)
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
  function onClick(e) {
    const t = e.target.closest('[data-ttab],[data-term]:not(#shipTerm),#playBtn'); if (!t || !t.closest('#shipTerm')) return;
    if (t.id === 'playBtn') drop();
    else if (t.dataset.ttab) go(st.id, t.dataset.ttab);
    else go(t.dataset.term);
  }
  /* the bar never takes focus from a mouse press: the next arrow starts from the body item you were on */
  function onDown(e) { if (e.button === 0 && e.target.closest && e.target.closest('.t-head, .t-subs')) e.preventDefault(); }
  /* gamepad (menuPad in 12-controls): LB/RB screens, LT/RT the screen's tabs, X deploys, B back, d-pad moves, A presses. Goes through the same handler as the keyboard; a focused widget with its own key handling (the war
     map) gets the key first. Returns false when menuPad should act (sliders, nothing to move to). */
  const PAD = { LB: 'KeyQ', RB: 'KeyE', LT: 'KeyZ', RT: 'KeyC', X: 'KeyF', Enter: 'Enter', Escape: 'Escape', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight' };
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
    if (a && a !== document.body && a.closest('#tBody') && /^(Arrow|Enter)/.test(code)) {
      const ev = new KeyboardEvent('keydown', { code, key: code, cancelable: true }); // not bubbling: only the element's own handler
      a.dispatchEvent(ev); if (ev.defaultPrevented) { ring(); return true; }
    }
    if (/^Arrow/.test(code) && a && (a.type === 'range' || a.tagName === 'SELECT') && (code === 'ArrowLeft' || code === 'ArrowRight' || a.tagName === 'SELECT')) return false; // menuPad steps sliders and lists
    const used = handle(fake(code, a), true); // def.onKey first (screens with their own grid navigation), then the frame
    ring();
    return used || /^(LB|RB|LT|RT|X)$/.test(key); // shoulder and face buttons never fall through to menuPad's focus cycling
  }
  /* send a key to the screen as if pressed (footer hints, clickable keycaps) */
  function key(code) {
    if (blocked()) return;
    handle(fake(code), false);
    ring();
  }

  /* ---------- open (showStart) ---------- */
  function open(partial) {
    G.state = 'menu';
    if (typeof warValidate === 'function' && warValidate()) startMission(SAVE.level);
    if (partial && opened && $('shipTerm')) { chrome(); render(true); return; }
    if (typeof MTIP !== 'undefined') MTIP.hide();
    const s = $('screen'); s.className = 'term-bg'; s.innerHTML = shell(); s.scrollTop = 0;
    opened = true;
    $('shipTerm').addEventListener('click', onClick);
    $('shipTerm').addEventListener('mousedown', onDown);
    $('shipTerm').addEventListener('mousemove', onHover);
    chrome();
    // first open, or code picked another old tab id before calling showStart() (G.briefTab = 'mission' after a restart or an operation start)
    const want = G.briefTab || 'mission';
    if (!st.id || want !== legacyId()) { const a = ALIAS[want]; if (a) { st.id = a[0]; st.tab = a[1]; } else if (defs[want]) { st.id = want; st.tab = null; } }
    go(st.id || HOME, st.tab, true);
  }
  function close() { opened = false; cancelAnimationFrame(ringRaf); ringRaf = 0; ringOn = null; if (st.rendered && st.rendered.leave) try { st.rendered.leave(); } catch (e) { console.error(e); } st.rendered = null; }
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  return { add, go, open, close, render, chrome, back, tab, term, drop, key, pad, navMove, focusItem, legacyId, ALIAS, defs, st, HOME, ring, keepFocus, navItems, reduced,
    get id() { return st.id; }, get tabId() { return st.tab; },
    kc, glyph, emblem, div, ticks, stat, kv, traits, titleBlock, cost, afford, spend, ribbon, owned, btn, stage, code, flash, shake, toast, esc, pad3, CHECK, LOCK };
})();
/* the old briefing API: setBriefTab('loadout') etc. open the matching terminal */
function setBriefTab(id) {
  const a = TERM.ALIAS[id];
  if (a) TERM.go(a[0], a[1], true); else TERM.go(id, null, true);
}
