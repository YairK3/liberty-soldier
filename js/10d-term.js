/* ==================================================================================================
   Menu frame: one bar on top and the screen below it. Nothing else.
   The bar holds the five screens (MISSION, LOADOUT, ARMORY, SHIP, SETTINGS), the sample bank and DEPLOY (#playBtn),
   which drops into the picked mission from any screen. A screen with parts of its own (Armory, Settings) gets a second,
   smaller strip of tabs (#tSubs). Each screen keeps its body in its own file and registers itself with TERM.add(id, def).
   showStart() (10-hud) opens the frame. Styles: term.css.

   House rules (Yair, Jan 2027): no descriptions, no tooltips, no key hints, no counters nobody acts on. A word stays on
   a menu only if the player can't choose or act without it.

   Keys (never while a <dialog> is open, a text field or list has focus, Ctrl/Alt/Meta is held, or in play):
     Q / E or 1-5   screens           Z / C   the screen's own tabs        Esc   back to MISSION
     Arrows / WASD  move focus        Enter / Space  press                 F     DEPLOY       O   Operations
   A held key fires once; held arrows repeat. F does nothing for the first 0.6 s (it heals in a mission).
   Gamepad (TERM.pad, from menuPad in 12-controls), through the same handler: LB/RB screens, LT/RT tabs, d-pad moves,
   A presses, B back, X DEPLOY.

   Focus: arrows go to the nearest [data-nav] item past the focused item's edge (navMove). Up from the top edge of the body
   goes to the screen's tabs, then to the bar; Left and Right walk a row (the bar wraps: Left from MISSION is DEPLOY); Down
   goes back to the item you left. Enter on a tab opens it and puts focus in the screen. Focus never drops to <body> on a
   re-render (restoreFocus); a screen that redraws part of its body itself wraps that in TERM.keepFocus(fn).
   The look is a white outline (term.css), so it can't be mistaken for the amber edge of a picked item.

   A screen's onKey(e, tab) sees a key before the frame does (not repeats of other keys than arrows, and not arrows, Enter or
   Space while focus is in the bar). Return true when you used the key. AT THE EDGE OF YOUR OWN GRID RETURN FALSE (or call
   TERM.navMove(dx, dy)): the frame then moves on, also up into the bar. A handler that returns true for every arrow
   traps a player without a mouse. The same holds for an element's own keydown listener (the war map): it must not
   preventDefault a key it has no use for.

   def = {
     title: 'ARMORY', order: 30,
     tabs: [['primary', 'PRIMARY'], …] the screen's own tabs (leave out for none; may be a function),
     render(tab): html for the body (wrap it in <div class="t-view">),
     bind(body, tab): wire the rendered body,
     leave(): stop canvases or timers (also runs before every re-render),
     onKey(e, tab): see above,
     back(tab): return true when Esc closed something inside the screen,
     alias: { war: null }  other ids this screen answers to (setBriefTab), value = its tab or null
   }

   For screens: TERM.go(id, tab, quiet), render(keepScroll), chrome(pop) (the sample bank after a purchase), spend(cost, el),
   afford(cost), toast(text, bad), flash(el, green), shake(el), focusItem(el), keepFocus(fn), navMove(dx, dy), reduced().
   Html: btn, kc, cost, kv, stat, ticks, traits, titleBlock, div, ribbon, owned, stage, code, glyph, emblem, esc.
   ================================================================================================== */
const TERM = (() => {
  const defs = {};
  const st = { id: null, tab: null, tabs: {} };
  const HOME = 'mission';
  const ALIAS = {}; // old briefing tab id → [terminal, tab]
  let opened = false, openedAt = 0;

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
  const glyph = name => '<i class="t-g">' + getUiGlyph(name) + '</i>'; // sample-c, sample-r, medal, lock…
  const emblem = () => getEmblem({ size: 40 });
  const div = (label, right) => '<div class="t-div"><span>' + label + '</span>' + (right ? '<em>' + right + '</em>' : '') + '</div>';
  function ticks(frac, n = 10) {
    const on = Math.round(clamp(frac, 0, 1) * n);
    return '<span class="t-ticks" aria-hidden="true">' + Array.from({ length: n }, (_, i) => '<i' + (i < on ? ' class="on"' : '') + '></i>').join('') + '</span>';
  }
  const stat = (label, frac, value) => '<div class="t-stat"><span>' + label + '</span>' + ticks(frac) + '<b>' + value + '</b></div>';
  const kv = (label, value, cls) => '<div class="t-kv"><span>' + label + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + value + '</b></div>';
  const traits = list => '<ul class="t-traits">' + list.filter(Boolean).map(t => Array.isArray(t) ? '<li class="' + t[1] + '">' + t[0] + '</li>' : '<li>' + t + '</li>').join('') + '</ul>';
  const titleBlock = (sub, title, desc) => '<div class="t-tb"><small>' + sub + '</small><h2>' + title + '</h2>' + (desc ? '<p>' + desc + '</p>' : '') + '</div>';
  /* c = { c: common, r: rare } (the shape of UNLOCK_COST and SHIP_TIER_COST); a part you can't pay is red */
  function cost(c, o = {}) {
    const have = SAVE.samples || { c: 0, r: 0 };
    const one = (k, name) => '<span class="t-cost' + (o.sm ? ' sm' : '') + (have[k] < c[k] ? ' short' : '') + '">' + glyph(name) + (c[k] || 0) + '</span>';
    return '<span class="t-costs">' + (c.c || !c.r ? one('c', 'sample-c') : '') + (c.r ? one('r', 'sample-r') : '') + '</span>';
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
  const stage = (inner, cls) => '<div class="t-stage ' + (cls || '') + '">' + (inner || '') + '</div>';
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
  const DROP_ART = '<svg viewBox="0 0 20 30" aria-hidden="true"><path d="M2 3l8 7 8-7"/><path d="M2 12l8 7 8-7"/><path d="M2 21l8 7 8-7"/></svg>';
  function shell() {
    return '<div id="shipTerm" role="application" aria-label="Ship menu">' +
      '<header class="t-head"><span class="t-emb">' + emblem() + '</span><nav class="t-tabs" id="tTabs" aria-label="Screens">' +
        tabsHtml() + '</nav><div class="t-tele" id="tTele"></div>' +
        '<button class="t-go" id="playBtn"><b>DEPLOY</b>' + DROP_ART + '</button></header>' +
      '<nav class="t-subs" id="tSubs" aria-label="Tabs"></nav>' +
      '<main class="t-body" id="tBody"></main></div>';
  }
  const tabsHtml = () => list().map(d => '<button class="t-tab" data-term="' + d.id + '">' + d.title + '</button>').join('');
  const subsHtml = d => many(d) ? tabsOf(d).map(t => '<button class="t-sub" data-ttab="' + t[0] + '">' + t[1] + '</button>').join('') : '';
  const mark = (el, on) => { el.classList.toggle('on', on); if (on) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current'); };
  function teleHtml() {
    const s = SAVE.samples || { c: 0, r: 0 };
    return '<div class="t-cur" aria-label="Samples"><span>' + glyph('sample-c') + '<b>' + s.c + '</b></span><span>' + glyph('sample-r') + '<b>' + s.r + '</b></span></div>';
  }
  function chrome(pop) { // the sample bank
    const tele = $('tTele'); if (!tele) return;
    tele.innerHTML = teleHtml();
    if (pop) tele.querySelector('.t-cur').classList.add('pop');
  }
  /* DEPLOY: drop into the picked mission from any screen. The dark ring covers the screen (.launch), then the game starts */
  const LAUNCH_MS = 440;
  function drop() {
    const t = $('shipTerm');
    if (!opened || G.state !== 'menu' || !t || t.classList.contains('launch')) return;
    AU.init();
    if (!SAVE.loadout.length) { AU.play('err'); go('loadout', null, true); toast('Pick a stratagem', true); return; }
    AU.play('lock'); t.classList.add('launch');
    setTimeout(() => { if (t.isConnected && G.state === 'menu') deploy(); else t.classList.remove('launch'); }, LAUNCH_MS);
  }
  /* (re)draws the open screen: the marks in the bar, its tabs and the body */
  function render(keepScroll) {
    const d = def(); if (!d || !$('shipTerm')) return;
    const body = $('tBody'), sc = keepScroll ? [...body.querySelectorAll('.t-scroll')].map(e => e.scrollTop) : null;
    const view = st.id + ':' + st.tab, moved = st.shown !== view;
    if (moved && inBar()) document.activeElement.blur(); // opened from the bar: focus goes into the screen
    const fk0 = focusKey(), fk = moved && fk0 ? { none: true } : fk0; // another view: focus its picked (or first) item, not the old item's slot
    st.shown = view;
    if (st.rendered && st.rendered.leave) try { st.rendered.leave(); } catch (e) { console.error(e); }
    if ($('tTabs').children.length !== list().length) $('tTabs').innerHTML = tabsHtml(); // a screen registered since
    for (const b of $('tTabs').children) mark(b, b.dataset.term === st.id);
    if (moved) $('tSubs').innerHTML = subsHtml(d);
    for (const b of $('tSubs').children) mark(b, b.dataset.ttab === st.tab);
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

  /* ---------- focus: never lost to <body> by a re-render ---------- */
  const ATTR_SKIP = /^data-(nav|tip)$/;
  const inBar = () => !!document.activeElement?.closest?.('.t-head, #tSubs');
  /* remembers which body item has focus (its id, its first data-* attribute, or its place in the nav order) */
  function focusKey() {
    const a = document.activeElement;
    if (!a || a === document.body) return { none: true };
    if (!a.closest('#shipTerm')) return null; // focus is in a dialog or elsewhere: leave it alone
    if (!a.closest('#tBody')) return null; // in the bar: stays there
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
    if (!el) el = firstItem(items) || $('tTabs').querySelector('.on');
    if (el) {
      el.focus({ preventScroll: true });
      // a mouse user's click re-rendered the view: no tooltip popping up on the item focus landed on (MTIP shows tips on focusin)
      if (!el.matches(':focus-visible') && typeof MTIP !== 'undefined') requestAnimationFrame(() => { if (document.activeElement === el) MTIP.hide(); });
    }
  }
  /* the item focus starts on: the picked one (.on) in view, else the first */
  function firstItem(items) {
    const cs = new Map(), on = e => e.classList.contains('on'), vis = items.filter(e => { const b = navBox(e, null, cs); return b && !b.far; });
    return vis.find(on) || vis[0] || items.find(on) || items[0] || null;
  }
  /* runs fn (a screen re-drawing part of its body itself) and keeps keyboard focus on the equivalent item */
  function keepFocus(fn) { const k = focusKey(); const r = fn(); restoreFocus(k); return r; }
  /* mouse and keyboard agree: a real mouse move onto a nav item moves focus there (no scroll, no outline until
     a key is used), so the next arrow press starts from what the pointer is on */
  function onHover(e) {
    if (!(e.movementX || e.movementY) || e.buttons) return;
    const t = e.target.closest && e.target.closest('#tBody [data-nav]'); if (!t || t === document.activeElement || t.disabled) return;
    const a = document.activeElement;
    if (a && a !== document.body && (!a.closest('#tBody') || typing(a) || a.tagName === 'SELECT')) return;
    t.focus({ preventScroll: true, focusVisible: false }); // the item's own hover look shows; the focus outline waits for a key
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
  /* the rows above the body, for a player who only uses arrows: Up from the body's top edge reaches the screen's tabs, then
     the bar; Left and Right walk them (the bar wraps, so Left from MISSION is DEPLOY); Down goes back to the item left */
  let lastItem = null;
  function toBar(from) {
    lastItem = from;
    const el = $('tSubs').querySelector('.on') || $('tTabs').querySelector('.on');
    if (!el) return false;
    el.focus(); AU.init(); AU.play('beep', 0); return true;
  }
  function barMove(dx, dy) {
    const a = document.activeElement, subs = !!a.closest('#tSubs');
    const row = subs ? [...$('tSubs').children] : [...$('tTabs').children, $('playBtn')], i = row.indexOf(a);
    let el = null;
    if (dx) el = subs ? row[i + dx] : step(row, i, dx);
    else if (dy < 0) el = subs && $('tTabs').querySelector('.on');
    else {
      el = !subs && $('tSubs').querySelector('.on');
      if (!el) { const items = navItems(); el = items.includes(lastItem) ? lastItem : firstItem(items); if (el) { focusItem(el); AU.init(); AU.play('beep', 0); } return true; }
    }
    if (el) { el.focus(); AU.init(); AU.play('beep', 0); }
    return true;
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
    if (inBar()) return barMove(dx, dy);
    const items = navItems(); if (!items.length) return dy < 0 && toBar(null);
    const cs = new Map(), on = e => e.classList.contains('on');
    const cur = items.includes(document.activeElement) ? document.activeElement : null;
    if (!cur) { focusItem(firstItem(items)); return true; }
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
    else if (dy) { // nothing further that way: show the rest of the list, then up into the bar
      const sc = scroller(cur), y = sc && sc.scrollTop;
      if (sc) sc.scrollTop += dy * sc.clientHeight;
      if (dy < 0 && !(y > 0)) toBar(cur);
    }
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
  }
  const typing = t => t && (t.isContentEditable || (t.tagName === 'INPUT' && !/^(checkbox|radio|button|range)$/.test(t.type)) || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT');
  const NATIVE = 'button, a[href], summary, input, select, textarea';
  const REPEATS = /^(Arrow(Up|Down|Left|Right)|Key[WASD])$/; // keys that may auto-repeat when held
  /* one handler for real keys, clicked keycaps and the gamepad (pad = true: Enter presses buttons itself, since a
     synthetic key can't). Returns true when the key was used. */
  function handle(e, pad) {
    const d = def(); if (!d) return false;
    const k = e.code, a = document.activeElement, inRange = a && a.type === 'range';
    if (e.repeat && !REPEATS.test(k)) return /^(Key|Digit|Enter$|NumpadEnter$|Space$|Escape$)/.test(k); // a held key fires once: no repeat buys, and F or Enter held since the last screen does nothing
    if (!(inBar() && /^(Arrow|Key[WASD]$|Enter$|Space$)/.test(k)) && d.onKey && d.onKey(e, st.tab)) return true; // in the bar, moving and pressing are the frame's
    if (k === 'KeyQ') return term(-1);
    if (k === 'KeyE') return term(1);
    if (/^Digit[1-9]$/.test(k)) { const l = list(), i = +k.slice(5) - 1; if (!l[i]) return false; if (l[i].id !== st.id) go(l[i].id); return true; }
    if (k === 'KeyZ') return tab(-1);
    if (k === 'KeyC') return tab(1);
    if (k === 'KeyF') { if (performance.now() - openedAt > 600) drop(); return true; } // F heals in a mission: a press meant for the fight doesn't start the next one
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
        if (a.matches(NATIVE)) { if (!pad || a.tagName === 'SELECT' || typing(a)) return false; a.click(); return true; } // the browser presses it 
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
  }
  addEventListener('keydown', onKey);
  function onClick(e) {
    const t = e.target.closest('[data-ttab],[data-term]:not(#shipTerm),#playBtn'); if (!t || !t.closest('#shipTerm')) return;
    if (t.id === 'playBtn') drop();
    else {
      if (t.dataset.ttab) go(st.id, t.dataset.ttab); else go(t.dataset.term);
      if (inBar()) barMove(0, 1), inBar() && barMove(0, 1); // Enter on the tab that is already open: into the screen
    }
  }
  /* the bar never takes focus from a mouse press: the next arrow starts from the body item you were on */
  function onDown(e) { if (e.button === 0 && e.target.closest && e.target.closest('.t-head, .t-subs')) e.preventDefault(); }
  /* gamepad (menuPad in 12-controls): LB/RB screens, LT/RT the screen's tabs, d-pad moves, A presses, B back, X deploys.
     Goes through the same handler as the keyboard. Returns false when menuPad should act (sliders and lists). */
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
      a.dispatchEvent(ev); if (ev.defaultPrevented) return true;
    }
    if (/^Arrow/.test(code) && a && (a.type === 'range' || a.tagName === 'SELECT') && (code === 'ArrowLeft' || code === 'ArrowRight' || a.tagName === 'SELECT')) return false; // menuPad steps sliders and lists
    const used = handle(fake(code, a), true); // def.onKey first (screens with their own grid navigation), then the frame
    return used || /^(LB|RB|LT|RT|X)$/.test(key); // shoulder and face buttons never fall through to menuPad's focus cycling
  }
  /* ---------- open (showStart) ---------- */
  function open(partial) {
    G.state = 'menu';
    if (typeof warValidate === 'function' && warValidate()) startMission(SAVE.level);
    if (partial && opened && $('shipTerm')) { chrome(); render(true); return; }
    if (typeof MTIP !== 'undefined') MTIP.hide();
    const s = $('screen'); s.className = 'term-bg'; s.innerHTML = shell(); s.scrollTop = 0;
    opened = true; openedAt = performance.now(); st.shown = null; lastItem = null;
    $('shipTerm').addEventListener('click', onClick);
    $('shipTerm').addEventListener('mousedown', onDown);
    $('shipTerm').addEventListener('mousemove', onHover);
    chrome();
    // first open, or code picked another old tab id before calling showStart() (G.briefTab = 'mission' after a restart or an operation start)
    const want = G.briefTab || 'mission';
    if (!st.id || want !== legacyId()) { const a = ALIAS[want]; if (a) { st.id = a[0]; st.tab = a[1]; } else if (defs[want]) { st.id = want; st.tab = null; } }
    go(st.id || HOME, st.tab, true);
  }
  function close() { opened = false; if (st.rendered && st.rendered.leave) try { st.rendered.leave(); } catch (e) { console.error(e); } st.rendered = null; }
  const reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  return { add, go, open, close, render, chrome, back, tab, term, drop, pad, navMove, focusItem, ALIAS, defs, st, HOME, keepFocus, navItems, reduced,
    get id() { return st.id; }, get tabId() { return st.tab; },
    kc, glyph, emblem, div, ticks, stat, kv, traits, titleBlock, cost, afford, spend, ribbon, owned, btn, stage, code, flash, shake, toast, esc, CHECK, LOCK };
})();
/* the old briefing API: setBriefTab('loadout') etc. open the matching terminal */
function setBriefTab(id) {
  const a = TERM.ALIAS[id];
  if (a) TERM.go(a[0], a[1], true); else TERM.go(id, null, true);
}
