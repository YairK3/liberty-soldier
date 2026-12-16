/* ===================== hud and screens (DOM) ===================== */
const HUD = (() => {
  const cache = Object.create(null);
  function set(id, prop, val) {
    const key = id + prop;
    if (cache[key] === val) return;
    cache[key] = val;
    const el = $(id);
    if (prop === 'text') el.textContent = val;
    else if (prop === 'html') el.innerHTML = /^(wAlt|wPack|tut|term|callHint|callins)$/.test(id) ? promptText(val) : val;
    else if (prop === 'width') el.style.width = val;
    else if (prop === 'cls') el.className = val;
  }
  function invalidate() {
    for (const k in cache) delete cache[k];
    cardsHtml = null;
    if (G.msgs?.length) { for (const m of G.msgs) m.shown = null; G.msgDirty = true; }
  }
  function reset() { invalidate(); H.trail = 100; H.trailT = 0; H.lastHp = null; H.kills = 0; H.streak = 0; H.streakT = 0; const s = $('streak'); if (s) s.className = ''; }
  const H = { set, reset, invalidate, trail: 100, trailT: 0, lastHp: null, kills: 0, streak: 0, streakT: 0 };
  return H;
})();

/* objective cards: update the cards in place (matched by title) instead of rewriting the list, so a ticking timer
   doesn't restart every card's fade-in animation (that made the lower cards flash and look see-through) */
let cardsHtml = null;
function setCards(html) {
  if (html === cardsHtml) return;
  cardsHtml = html; html = promptText(html);
  const box = $('objectives'), t = document.createElement('template'); t.innerHTML = html;
  const nw = [...t.content.children], old = [...box.children], title = el => (el.querySelector('span') || el).textContent;
  if (nw.length !== old.length || nw.some((el, i) => title(el) !== title(old[i]))) { box.replaceChildren(...nw); return; }
  nw.forEach((el, i) => { const o = old[i]; if (o.className !== el.className) o.className = el.className; if (o.innerHTML !== el.innerHTML) o.innerHTML = el.innerHTML; });
}
/* ---------- icons (inline SVG, drawn for this game) ---------- */
const ARROW_SVG = '<path d="M6 .5 11.5 6.5H8.2V11.5H3.8V6.5H.5Z"/>';
function arrowsHtml(code, typed, dim) {
  let s = '';
  for (let i = 0; i < code.length; i++) {
    const on = typed && i < typed.length, nx = typed && !dim && i === typed.length;
    s += '<svg class="ar ar' + code[i] + (on ? ' hit' : '') + (nx ? ' nx' : '') + (dim ? ' dim' : '') + '" viewBox="0 0 12 12">' + ARROW_SVG + '</svg>';
  }
  return s;
}
const ICON = { // 48×48, flat two-tone: shapes fill with the category colour, class h = cream highlight; inside .ib a dark stroke under each shape cuts the gaps
  strafe: '<g transform="rotate(45 24 24) translate(24 24) scale(.98) translate(-24 -24)"><path d="M24 3l5 9v10l14 8v5l-14-3-1 7 6 4v4l-10-2-10 2v-4l6-4-1-7-14 3v-5l14-8V12z"/><path class="h" d="M24 9l2.6 5v5h-5.2v-5zM31 26l10 6v2l-10-3zM17 26l-10 6v2l10-3z"/></g><path class="h" d="M3 37l6-6 3 3-6 6zM10 44l6-6 3 3-6 6z"/>',
  precision: '<g transform="translate(-2 3) translate(24 24) scale(.9) translate(-24 -24)"><path class="h" fill-rule="evenodd" d="M15 25a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 5.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z"/><g transform="rotate(40 24 24)"><path d="M19.5 1h9v23l-4.5 10-4.5-10z"/><path d="M15.5 1h4v9zM28.5 1h4l-4 9z"/><path class="h" d="M19.5 17h9v4h-9z"/></g></g>',
  cluster: '<g transform="rotate(-45 24 24)"><path d="M17 4h14l3 6v12l-10 7-10-7V10z"/><path class="h" d="M17 10h14v4H17z"/></g><path class="h" d="M27 25l5 5-5 5-5-5zM38 23l4 4-4 4-4-4zM36 35l5 5-5 5-5-5zM24 38l4 4-4 4-4-4z"/><path d="M42 33l3 3-3 3-3-3zM31 40l2.5 2.5-2.5 2.5-2.5-2.5z"/>',
  napalm: '<path d="M24 2l6 10 5-4 5 13-1 11-5 8H14l-5-8-1-11 6-8 4 6z"/><path class="h" d="M24 17l6 9 1 7-4 5h-6l-4-5 1-7 3 3z"/><path d="M4 42h40v4H4z"/>',
  heavy: '<g transform="translate(1 2) translate(24 24) scale(.88) translate(-24 -24)"><g transform="rotate(-30 24 24)"><path d="M18 1h12v8h-12zM12 3h6v6zM30 3h6l-6 6z"/><path d="M16 10h16l3 6v14l-11 14-11-14V16z"/><path class="h" d="M13 30h22l-11 14zM13 19h22v4H13z"/></g></g>',
  barrage: '<g transform="translate(11 21) rotate(25) scale(1.25)"><path d="M-3-10h6v13l-3 6-3-6z"/><path class="h" d="M-3 2h6l-3 7z"/></g><g transform="translate(24 16) rotate(25) scale(1.25)"><path d="M-3-10h6v13l-3 6-3-6z"/><path class="h" d="M-3 2h6l-3 7z"/></g><g transform="translate(37 21) rotate(25) scale(1.25)"><path d="M-3-10h6v13l-3 6-3-6z"/><path class="h" d="M-3 2h6l-3 7z"/></g><path d="M3 42l6-4 5 2 6-5 6 4 6-4 5 3 7-2v10H3z"/>',
  laser: '<g transform="rotate(-45 35 13)"><path d="M31 9h8v8h-8zM23 11h7v4h-7zM40 11h7v4h-7z"/></g><path class="h" d="M32 15l4 3-19 22-4-3z"/><path d="M13 27l3 7 7-1-5 5 3 7-7-4-6 4 2-7-6-4 7-1z"/>',
  gas: '<path d="M10 31a8 8 0 0 1 4-14 11 11 0 0 1 20-4 9 9 0 0 1 9 15 6 6 0 0 1-4 5H13z"/><g transform="rotate(35 14 36)"><path class="h" d="M9 30h10v15H9zM11 26h6v4h-6z"/><path d="M9 35h10v3H9z"/></g><path class="h" d="M30 37l4 3-3 4-4-3zM38 37l3 2-2 3-3-2z"/>',
  stun: '<path d="M3 3h13v5H8v8H3zM45 3H32v5h8v8h5zM3 45h13v-5H8v-8H3zM45 45H32v-5h8v-8h5z"/><path class="h" d="M28 5L14 27h9l-4 17 16-24h-9l5-15z"/>',
  sentry: '<path d="M8 45l7-9h18l7 9z"/><path d="M20 28h8v9h-8z"/><g transform="rotate(-28 22 23)"><path d="M10 15h20l3 4v11H10z"/><path class="h" d="M33 17h13v3.5H33zM33 24h13v3.5H33z"/><path class="h" d="M13 18h8v4h-8z"/></g>',
  mortar: '<path d="M5 45l5-7h28l5 7z"/><path d="M13 38l6-10h4l-5 10zM35 38l-6-10h-4l5 10z"/><g transform="rotate(32 24 26)"><path d="M19 10h10v22h-10z"/><path d="M17 6h14v5H17z"/></g><g transform="translate(40 8) rotate(40)"><path class="h" d="M-3-5h6v6l-3 5-3-5z"/></g><path class="h" d="M30 13l3-3 2 2-3 3zM35 10l2-2 2 2-2 2z"/>',
  rsentry: '<path d="M8 45l7-9h18l7 9z"/><path d="M20 28h8v9h-8z"/><g transform="rotate(-28 22 23)"><path d="M8 13h24v18H8z"/><path class="h" d="M32 15h7l5 3.5-5 3.5h-7zM32 23h7l5 3.5-5 3.5h-7z"/><path class="h" d="M11 16h9v4h-9z"/></g>',
  mines: '<g transform="translate(24 25) scale(1.22) translate(-29 -30)"><path d="M19 22l10-4 10 4 4 9-4 9-10 4-10-4-4-9z"/><path class="h" d="M24 26l5-2 5 2 2 5-2 5-5 2-5-2-2-5z"/><path d="M27.5 11h3v6h-3zM16 13l2.4-2 4 5.5-2.4 2zM42 13l-2.4-2-4 5.5 2.4 2z"/></g>',
  shield: '<path fill-rule="evenodd" d="M3 38a21 21 0 0 1 42 0zM9.5 38a14.5 14.5 0 0 1 29 0z"/><path class="h" d="M7 21a20 20 0 0 1 14-12l1 5a15 15 0 0 0-10 9z"/><path class="h" d="M24 23a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM18 33h12l2 5H16z"/><path d="M2 40h44v5H2z"/>',
  mg: '<g transform="translate(24 24) scale(1.14) translate(-24 -24)"><g transform="rotate(-28 24 26)"><path d="M3 21l9-3v9l-7 2zM12 17h19v9H12zM31 19.5h13v3.5H31zM42 18h4v6.5h-4z"/><path d="M15 26h5l-2 7h-5z"/><path class="h" d="M22 26h8v9h-8zM14 13h12v3H14z"/></g><path class="h" d="M24 38h4v4h-4zM18 41h4v4h-4zM12 42h4v4h-4z"/></g>',
  rocket: '<g transform="translate(24 24) scale(1.14) translate(-24 -24)"><g transform="rotate(-40 24 24)"><path d="M3 19h29v11H3z"/><path d="M14 30h5l-2 8h-5zM20 13h6v6h-6z"/><path class="h" d="M33 19.5h6l7 5-7 5h-6z"/><path class="h" d="M6 22h4v5H6z"/></g><path class="h" d="M3 40l5-2 1 3-5 2zM8 45l3-4 2.5 2-3 4z"/></g>',
  flame: '<g transform="translate(24 24) scale(1.14) translate(-24 -24)"><g transform="rotate(-30 24 24)"><path d="M3 21h21v8H3zM24 22.5h7v5h-7z"/><path d="M8 29h6l-2 8H6z"/><path d="M6 15h11v6H6z"/></g><path class="h" d="M28 15l5-6 6-2-2 4 7-1-4 4 6 2-6 3 4 5-8-2-6 3z"/></g>',
  rail: '<g transform="translate(24 24) scale(1.14) translate(-24 -24)"><g transform="rotate(-32 24 24)"><path d="M1 21h33v8H1zM34 20h12v3H34zM34 27h12v3H34z"/><path d="M8 29h6l-2 8H6z"/><path class="h" d="M12 19h3v12h-3zM18 19h3v12h-3zM24 19h3v12h-3zM34 24h13v2H34z"/></g></g>',
  gl: '<g transform="translate(24 24) scale(1.14) translate(-24 -24)"><g transform="rotate(-25 24 24)"><path d="M3 19h26v8H3zM29 17h12v12H29z"/><path d="M6 27h5l-1 7H5z"/></g><path class="h" d="M19 23a7 7 0 1 1 0 14 7 7 0 0 1 0-14z"/><path d="M19 26a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM15 30a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM23 30a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/><path class="h" d="M41 3l4 3 1 5-4 3-5-2-1-5z"/></g>',
  arc: '<g transform="translate(24 24) scale(1.14) translate(-24 -24)"><g transform="rotate(-32 24 26)"><path d="M2 22h24v8H2zM26 20h6v12h-6z"/><path d="M7 30h6l-2 8H5z"/><path class="h" d="M14 20h3v12h-3z"/></g><path class="h" d="M32 17l8-11 2 2-5 7 7-1-9 11 4-1-5 6-3-2 3-4-6 1z"/></g>',
  jump: '<g transform="rotate(-12 24 24)"><path d="M15 4h18l3 5v22H12V9z"/><path d="M6 11h7v24H6zM35 11h7v24h-7z"/><path class="h" d="M21.5 9h5v17h-5z"/><path class="h" d="M6 37h7l-3.5 9zM35 37h7l-3.5 9z"/></g>',
  dog: '<path d="M8 12l4-4 28 28-4 4zM40 12l-4-4-28 28 4 4z"/><path class="h" d="M10 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM38 4a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM10 32a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM38 32a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"/><path d="M20.5 16h7l4.5 4.5v7L27.5 32h-7L16 27.5v-7z"/><path class="h" d="M24 20.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z"/>',
  supplypack: '<path d="M17 3h14v6h-3V6h-8v3h-3z"/><path d="M12 9h24l4 5v29H8V14z"/><path class="h" d="M20 16h8v7h7v8h-7v7h-8v-7h-7v-8h7z"/>',
  shieldpack: '<path d="M24 2l17 6v15l-6 13-11 9-11-9-6-13V8z"/><path class="h" d="M24 9v29l-7-6-4-10V12z"/>',
  supply: '<path class="h" d="M11 12l3.5-8 3.5 8v14h-7zM20.5 9l3.5-8 3.5 8v17h-7zM30 12l3.5-8 3.5 8v14h-7z"/><path d="M3 22h42v23H3z"/><path class="h" d="M3 27h42v3.5H3z"/><path d="M14 22h3v-2h-3zM31 22h3v-2h-3z"/>',
  extract: '<path class="h" d="M24 2l17 15h-9l-8-7-8 7H7z"/><path d="M24 14l17 15h-9l-8-7-8 7H7z"/><path d="M14 35h20v4H14zM6 42h36v4H6z"/>',
  nuke: '<path d="M20.2 17.5L14 6.7A20 20 0 0 1 34 6.7L27.8 17.5A7.5 7.5 0 0 0 20.2 17.5zM31.5 24L44 24A20 20 0 0 1 34 41.3L27.8 30.5A7.5 7.5 0 0 0 31.5 24zM20.2 30.5L14 41.3A20 20 0 0 1 4 24L16.5 24A7.5 7.5 0 0 0 20.2 30.5z"/><path class="h" d="M24 19a5 5 0 1 1 0 10 5 5 0 0 1 0-10z"/>',
  reinforce: '<path d="M5 33a17 17 0 0 1 34 0v5H5z"/><path class="h" d="M10 30h24v4H10z"/><path d="M12 40h20v5H12z"/><path class="h" d="M35 2h6v7h6v6h-6v7h-6v-7h-7V9h7z"/>',
  walker: '<path d="M10 9h17l6 6v9l-4 4H13l-5-5V12z"/><path d="M33 15h11v4.5H33zM42 13.5h4v7.5h-4z"/><path d="M11 2h13v6H11z"/><path class="h" d="M26 11h3l3.5 4H26zM13 4h9v2h-9z"/><path d="M16 27h6l-5 9h-6zM11 35l5-1 5 7h-6zM9 41h15v4.5H9z"/><path d="M24 27h5l3 8-4.5 1zM27 34.5h5l-1.5 6.5h-5zM23 41h14v4.5H23z"/>',
};
const CAT = { pack: ['#4fb4f2', 'rgba(16,52,86,.85)'], strike: ['#f04a38', 'rgba(120,24,18,.85)'], weapon: ['#4fb4f2', 'rgba(16,52,86,.85)'], defense: ['#6ee05e', 'rgba(30,62,20,.85)'], supply: ['#f0c84a', 'rgba(70,62,18,.85)'], extract: ['#ffd23c', 'rgba(90,72,10,.85)'], bonus: ['#ff9a1e', 'rgba(110,45,0,.9)'] };
function iconBox(id, cat, badge, cdFrac, cdSec) { // cdFrac: 0..1 of the cooldown left, drawn as a clockwise dark sweep
  const c = CAT[cat];
  return '<div class="ib" style="--c:' + c[0] + ';--cb:' + c[1] + '"><svg viewBox="0 0 48 48">' + ICON[id] + '</svg>' +
    (cdFrac > 0 ? '<i class="sweep" style="--p:' + cdFrac.toFixed(3) + '"></i><em class="cds">' + cdSec + '</em>' : '') +
    (badge != null ? '<b class="badge">' + badge + '</b>' : '') + '</div>';
}
const WSIL = {
  walker: '<path d="M1 4h22v12H1zM23 7h30v5H23zM52 5.5h8v8h-8zM4 16h6v3H4zM14 16h6v3h-6z"/>',
  flame: '<path d="M1 6h40v6H1zM41 7.5h10v3H41zM8 12h6l-2 7H6zM18 2a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/><path d="M51 9c6-6 10-4 12-1-2-1-4 0-4 1.5 2 0 3.5 2 3 4-2-2-5-2-11-4.5z"/>',
  rail: '<path d="M1 7h50v4H1zM51 8h12v2H51zM8 11h6l-2 7H6zM16 4h20v3H16z"/>',
  gl: '<path d="M1 5h34v9H1zM35 7h16v5H35zM8 14h6l-2 6H6z"/><circle cx="57" cy="9.5" r="5"/>',
  shotgun: '<path d="M1 7h30V5h4v2h27v3H35v2H22l-3 6h-5l2-6H10l-4 5H1l3-5H1z"/><path d="M38 11h12v2.5H38z"/>',
  smg: '<path d="M8 6h36v4H8zM44 7h12v2H44zM14 10h6l-1.5 8h-5zM26 10h4v7h-4zM1 7h7v2H1z"/>',
  dmr: '<path d="M1 7h44V5h4v2h13v2H44v3H30l-2.5 6h-5l1.5-6H14l-3.5 5H4l3.5-5H1zM22 2h14v3H22z"/>',
  arc: '<path d="M1 6h34v7H1zM35 7.5h8v4h-8zM8 13h6l-2 6H6zM45 9.5l4-3 3 4 4-3 3 4 3-2" stroke="currentColor" stroke-width="1.4"/>',
  rifle: '<path d="M1 7h40V5h6v2h15v3H48v2H31l-2.5 6h-5l1.5-6H15l-3.5 5H5l3.5-5H1z"/>',
  mg: '<path d="M1 6h44V4.5h17v3H46V11H33l-1.5 7.5h-6L27 11H19l-2 3h-4.5v-3H1zM20 11.5h8v4h-8z"/>',
  rocket: '<path d="M1 5.5h55l6 3.5-6 3.5H1zM17 12.5h5.5v6H17zM29 12.5h4.5v4H29z"/>',
  pistol: '<path d="M14 5h32v5H30l-1 1h-4l-2.5 8h-6l2-9h-4.5zM46 6h3v2.5h-3z"/>',
  revolver: '<path d="M22 5h28v3.5H33v3h-3l-4 8h-6l3-8.5h-1zM24 4h2v1h-2z"/><circle cx="30" cy="9" r="3.6"/>',
  mpistol: '<path d="M12 5h34v5H30l-1 1h-3v8h-5v-8h-1l-2.5 7h-5l2-8h-2.5zM46 6h4v2.5h-4z"/>',
};
Object.assign(ICON, W2_ICON, EMP_ICON, ARS_ICON); Object.assign(WSIL, W2_WSIL, ARS_WSIL); // charge cannon, tubes, autocannon, heat beam (04e-weapons2)
const SKULL = '<svg viewBox="0 0 16 16"><path fill-rule="evenodd" d="M8 1a6 6 0 0 0-6 6c0 2 1 3.4 2 4.2V14h2v-1.5h1V14h2v-1.5h1V14h2v-2.8c1-.8 2-2.2 2-4.2a6 6 0 0 0-6-6zM5.5 6.2a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2zm5 0a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2z"/></svg>';
const OBJ_ICON = { // 48×48 objective glyphs in the stratagem icon style (fill = the objective colour, class h = cream highlight)
  uplink: '<path d="M21 26h6l5 19H16z"/><path d="M8 8a20 20 0 0 0 26 26z"/><path class="h" d="M12 13a14 14 0 0 0 16 16l-4 3a18 18 0 0 1-15-15z"/><path d="M22 20l4-4 3 3-4 4z"/><path class="h" d="M33 6a12 12 0 0 1 9 9l-4 1a8 8 0 0 0-6-6zM31 1a17 17 0 0 1 16 16h-3a14 14 0 0 0-13-13z"/>',
  nest: '<path d="M3 42c3-14 10-24 21-24s18 10 21 24z"/><path class="h" d="M15 42c1-7 4-12 9-12s8 5 9 12z"/><path d="M12 22l-4-9 6 6zM36 22l4-9-6 6zM24 18v-9l2 9z"/>',
  relay: '<path d="M14 9h20v34H14z"/><path d="M19 4h10v5H19z"/><path class="h" d="M26 13l-7 12h5l-2 12 8-14h-5l3-10z"/>',
  cantor: '<path d="M24 6c11 0 18 8 18 18 0 8-5 15-12 18v-6h-4v6h-4v-6h-4v6C11 39 6 32 6 24 6 14 13 6 24 6z"/><path class="h" d="M12 22l9 3-1 5-8-3zM36 22l-9 3 1 5 8-3z"/><path d="M8 10L2 2l10 5zM40 10l6-8-10 5z"/>',
  tower: '<path d="M18 45l3-30h6l3 30z"/><path d="M24 2l7 13H17z"/><path class="h" d="M21 22h6v4h-6zM20 32h8v4h-8z"/><path class="h" d="M8 12a3 3 0 1 1 0 .1zM40 9a3 3 0 1 1 0 .1zM38 22a2.5 2.5 0 1 1 0 .1zM9 25a2.5 2.5 0 1 1 0 .1z"/>',
  eggs: '<path d="M15 44c-6 0-9-4-9-10s4-14 9-14 9 8 9 14-3 10-9 10z"/><path d="M33 44c-6 0-9-4-9-10s4-14 9-14 9 8 9 14-3 10-9 10z"/><path d="M24 26c-5 0-8-4-8-9s3-13 8-13 8 8 8 13-3 9-8 9z"/><path class="h" d="M20 12c1-3 2-4 3-4l-1 6zM11 30c1-3 2-4 3-4l-1 6zM29 30c1-3 2-4 3-4l-1 6z"/>',
  post: '<path d="M20 4h8a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6h-8a6 6 0 0 1-6-6V10a6 6 0 0 1 6-6z"/><path class="h" d="M19 10h10v3H19zM19 16h10v3H19z"/><path d="M8 20h4a12 12 0 0 0 24 0h4a16 16 0 0 1-14 16v6h7v4H15v-4h7v-6A16 16 0 0 1 8 20z"/>',
  blackbox: '<path d="M5 16h38v28H5z"/><path d="M16 8h16v8h-4v-4h-8v4h-4z"/><path class="h" d="M5 26h38v4H5z"/><path class="h" d="M20 33h8v6h-8z"/>',
  extract: '<path d="M24 2l9 12v18l6 6v6l-9-4H18l-9 4v-6l6-6V14z"/><path class="h" d="M21 16h6v6h-6z"/><path class="h" d="M20 40h8l-4 7z"/>',
  hazard: '<path d="M24 3l22 40H2z"/><path class="h" d="M21 16h6l-1 14h-4zM21 34h6v5h-6z"/>',
  order: '<path d="M24 2l6.5 14 15.5 1.7-11.6 10.4 3.3 15.3L24 35.5l-13.7 7.9 3.3-15.3L2 17.7l15.5-1.7z"/><path class="h" d="M24 9l3.8 8.5-3.8.5-3.8-.5z"/>',
  spire: '<path d="M24 2l7 30-7 8-7-8z"/><path d="M12 20l4 18-4 4-4-4zM36 20l4 18-4 4-4-4z"/><path class="h" d="M24 8l3 22-3 4z"/><path class="h" d="M6 44h36v3H6z"/>', // Coda spire
  fab: '<path d="M6 44V22l9-6v6l9-6v6l9-6v28z"/><path d="M34 44V8h7v36z"/><path class="h" d="M11 30h6v6h-6zM21 30h6v6h-6z"/><path class="h" d="M35.5 12h4v4h-4z"/>', // Tithe fabricator
  roost: '<path d="M18 46l3-24 3-20 3 20 3 24z"/><path class="h" d="M22 30h4v4h-4zM22.5 18h3v4h-3z"/><path d="M4 10c4-2 7-1 9 2 2-3 5-4 9-2-4 0-6 2-9 5-3-3-5-5-9-5zM30 20c3-2 6-1 7 2 2-3 4-3 7-2-3 0-5 2-7 4-2-2-4-4-7-4z"/>',
  samples: '<path d="M17 3h14v5h-2v11l11 20c2 4 0 6-4 6H12c-4 0-6-2-4-6l11-20V8h-2z"/><path class="h" d="M13 33h22l3 6c1 2 0 3-2 3H12c-2 0-3-1-2-3z"/>',
};
const EMBLEM = '<img class="emblem" src="logo.svg" alt="">'; // the game logo (logo.svg: stencilled armour plate)
const objIcon = k => '<svg viewBox="0 0 48 48">' + (OBJ_ICON[k] || OBJ_ICON.order) + '</svg>';
/* which glyph a HUD objective card shows, from its colour class and title */
function ocIcon(cls, text) {
  if (/\bhz\b/.test(cls)) return 'hazard';
  if (/\benv\b/.test(cls)) return envIconKey(); // 08b-daynight
  if (/\bpoi\b/.test(cls)) return poiIconKey(text); // 06d
  if (/\bcolo\b/.test(cls)) return coloIconKey(); // 04i
  { const q = qmIconKey(cls, text); if (q) return q; } // 06e: operation, Blitz, Eradication
  const t = text.toUpperCase();
  for (const [re, k] of [[/FABRICATOR|DROP/, 'fab'], [/SPIRE|RIFT/, 'spire'], [/EVACUATE|COLONIST/, 'evac'], [/HEART|SUNDER/, 'heart'], [/UPLOAD/, 'uplink'], [/NEST|BREACH|BROOD|HIVE/, t.includes('BROOD') ? 'eggs' : 'nest'], [/RELAY|CORE|GRID|FUSE|HUB/, 'relay'], [/CANTOR/, 'cantor'], [/TOWER/, 'tower'], [/BLACK BOX/, 'blackbox'], [/POST/, 'post'], [/BELFRY/, 'roost'], [/EXTRACT|HERON|PAD/, 'extract'], [/ORDER/, 'order'], [/SAMPLE/, 'samples']]) if (re.test(t)) return k;
  return 'order';
}
const SMALL = {
  nade: '<svg class="sm" viewBox="0 0 16 16"><path d="M8 4.2a5.4 5.4 0 1 1 0 10.8A5.4 5.4 0 0 1 8 4.2zM6.2 1h3.6v2.6H6.2zM10.5 1.6l3 1.4-.8 1.4-2.6-1z"/></svg>',
  mag: '<svg class="sm" viewBox="0 0 16 16"><path d="M5 1h6.5v4.5L12.5 15H6L5 5.5z"/></svg>',
  stim: '<svg class="sm" viewBox="0 0 16 16"><path d="M1 6.8h9v2.4H1zM10 5.6h3v4.8h-3zM13 7.4h2.5v1.2H13zM2.6 4.6h1.4v6.8H2.6z"/></svg>',
};

/* weapon panel while piloting the walker: armour in the health bar, cannon rounds big, rockets as pips, the pilot's own health small */
function walkerHud(p, dt) {
  const wk = p.mech, hp = clamp(wk.hp / wk.maxHp * 100, 0, 100), lowA = wk.ammo <= WALKER.ammo * 0.2;
  HUD.set('slot', 'text', 'MECH');
  HUD.set('wName', 'text', 'OATHKEEPER');
  HUD.set('wSil', 'html', '<svg viewBox="0 0 64 20">' + WSIL.walker + '</svg>');
  HUD.set('roundTxt', 'html', '<b class="' + (wk.ammo === 0 ? 'empty' : lowA ? 'lowa' : '') + '">' + wk.ammo + '</b><small>/' + WALKER.ammo + '</small>');
  { let mp = ''; for (let i = 0; i < WALKER.rockets; i++) mp += '<i' + (i < wk.rockets ? ' class="on rk"' : ' class="rk"') + '></i>'; HUD.set('magPips', 'html', mp + '<span class="rkl">RKT</span>'); }
  HUD.set('ammoFill', 'width', (clamp(wk.ammo / WALKER.ammo, 0, 1) * 100).toFixed(1) + '%');
  HUD.set('ammoBar', 'cls', 'w-bar' + (lowA ? ' low' : ''));
  if (hp >= HUD.trail) { HUD.trail = hp; HUD.trailT = 0; } else { HUD.trailT += dt; if (HUD.trailT > 0.45) HUD.trail = Math.max(hp, HUD.trail - dt * 60); }
  if (hp < (HUD.lastHp == null ? hp : HUD.lastHp) - 0.5) { const el = $('hpBar'); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
  HUD.lastHp = hp;
  HUD.set('hpFill', 'width', hp.toFixed(1) + '%'); HUD.set('hpTrail', 'width', HUD.trail.toFixed(1) + '%'); HUD.set('shFill', 'width', '0%');
  HUD.set('hpNum', 'text', Math.ceil(wk.hp));
  HUD.set('wpn', 'cls', 'mech' + (hp < 30 ? ' low' : ''));
  HUD.set('stFill', 'width', (clamp(p.hp, 0, 100)).toFixed(1) + '%');
  HUD.set('nadeTxt', 'html', '<span>PILOT</span><small>' + Math.ceil(clamp(p.hp, 0, 100)) + '</small>');
  HUD.set('stimTxt', 'html', '');
  HUD.set('wAlt', 'html', '<span><kbd>RMB</kbd>ROCKETS</span><span><kbd>E</kbd>EXIT</span>');
  HUD.set('wPack', 'html', '');
}

let callT = 0;
function updateHUD(dt) {
  if (G.range) rangeStatus();
  const p = G.player, w = G.world;
  // weapon panel (bottom-left): weapon, big round count, magazine pips, ammo/reload bar, health with a damage trail, stamina, kit
  statusHud(p, dt);
  if (p.emp) mountedHud(p); else if (p.mech) walkerHud(p, dt); else if (p.car) roverHud(p, dt); else { // piloting: the panel shows the walker
  const wpn = curWeapon(), d = wpn.def;
  HUD.set('slot', 'text', 'W' + (p.cur + 1));
  HUD.set('wName', 'text', d.name.toUpperCase());
  HUD.set('wSil', 'html', '<svg viewBox="0 0 64 20">' + WSIL[wpn.id] + '</svg>' + attHudTag());
  if (d.w2) w2Hud(p, wpn, d); else { // charge, heat, tubes or clips (04e-weapons2)
  const reloading = p.reloadT > 0, lowA = wpn.ammo <= d.mag * 0.25;
  HUD.set('roundTxt', 'html', reloading ? '<span class="rl">RELOADING</span>' : '<b class="' + (wpn.ammo === 0 ? 'empty' : lowA ? 'lowa' : '') + '">' + wpn.ammo + '</b><small>/' + d.mag + '</small>');
  { let mp = ''; // spare magazines as pips (a count when there are too many to draw)
    if (d.inf) mp = '<em>' + SMALL.mag + '×∞</em>';
    else if (d.maxMags <= 10) for (let i = 0; i < d.maxMags; i++) mp += '<i' + (i < wpn.mags ? ' class="on"' : '') + '></i>';
    else mp = '<em>' + SMALL.mag + '×' + wpn.mags + '</em>';
    HUD.set('magPips', 'html', mp + (wpn.mags === 0 && wpn.ammo <= d.mag * 0.25 ? '<span class="noammo">NO SPARE MAGS</span>' : ''));
  }
  const ammoF = reloading ? 1 - p.reloadT / (p.reloadMax || d.reload) : wpn.ammo / d.mag;
  HUD.set('ammoFill', 'width', (clamp(ammoF, 0, 1) * 100).toFixed(1) + '%');
  HUD.set('ammoBar', 'cls', 'w-bar' + (reloading ? ' rel' : lowA ? ' low' : ''));
  }
  { // health: the bar drops at once, a pale trail follows after a short delay
    const hp = clamp(p.hp, 0, 100);
    if (hp >= HUD.trail) { HUD.trail = hp; HUD.trailT = 0; } else { HUD.trailT += dt; if (HUD.trailT > 0.45) HUD.trail = Math.max(hp, HUD.trail - dt * 60); }
    if (hp < (HUD.lastHp == null ? hp : HUD.lastHp) - 0.5) { const el = $('hpBar'); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
    HUD.lastHp = hp;
    HUD.set('hpFill', 'width', hp.toFixed(1) + '%'); HUD.set('hpTrail', 'width', HUD.trail.toFixed(1) + '%');
    HUD.set('hpNum', 'text', p.dead ? 'KIA' : Math.ceil(hp));
    const pk = p.pack, sh = pk && pk.id === 'shieldpack' ? pk.sh / pk.maxSh : 0;
    HUD.set('shFill', 'width', (sh * 100).toFixed(1) + '%');
    HUD.set('wpn', 'cls', (hp < 35 && !p.dead ? 'low' : '') + (p.healT > 0 ? ' heal' : ''));
    { const dc = injDollCls(p); if (HUD.dollCls !== dc) { HUD.dollCls = dc; $('doll').setAttribute('class', dc); } } // limb doll (an SVG: className is read-only)
  }
  HUD.set('stFill', 'width', (clamp(p.stam, 0, 1) * 100).toFixed(1) + '%');
  HUD.set('nadeTxt', 'html', SMALL.nade + '<span>' + p.nades + '</span><small>/' + maxNades() + '</small><em class="nk">' + THROWABLES[nadeId()].short + '</em>');
  { let pips = ''; for (let i = 0; i < maxStims(); i++) pips += '<i class="pip' + (i < p.stims ? ' on' : '') + '">' + SMALL.stim + '</i>'; HUD.set('stimTxt', 'html', pips); } // stims as syringe pips
  const other = p.weapons[p.cur === 2 ? p.lastMain : p.cur ? 0 : 1] || (p.cur === 2 ? p.weapons[0] : null), side = p.cur !== 2 && p.weapons[2];
  HUD.set('wAlt', 'html', (other ? '<span><kbd>Q</kbd>' + other.def.short + (other.ammo + other.mags === 0 ? ' <u>EMPTY</u>' : '') + '</span>' : '') + (side ? '<span><kbd>3</kbd>' + side.def.short + '</span>' : '') + '<span><kbd>V</kbd>' + (MELEE[SAVE.melee] || MELEE.knife).short + '</span>');
  { const pk = p.pack; HUD.set('wPack', 'html', !pk ? '' : '<svg viewBox="0 0 48 48">' + ICON[pk.id] + '</svg>' + (pk.id === 'jump' ? (pk.cd > 0 ? '<u>' + Math.ceil(pk.cd) + 's</u>' : '<kbd>X</kbd> JUMP') : pk.id === 'supplypack' ? '<kbd>X</kbd> ×' + pk.charges : pk.id === 'dog' ? 'DOG ' + pk.ammo : (pk.id === 'pavise' ? 'PAVISE ' : 'SHIELD ') + Math.round(pk.sh / pk.maxSh * 100) + '%')); }
  }

  // kill streak: kills within 2.5 s of each other chain up
  if (G.kills > (HUD.kills | 0)) { const n = G.kills - (HUD.kills | 0); HUD.streak = (HUD.streakT > 0 ? HUD.streak : 0) + n; HUD.streakT = 2.5; if (HUD.streak >= 3) { const el = $('streak'); el.innerHTML = '<b>×' + HUD.streak + '</b> KILL STREAK'; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); } }
  HUD.kills = G.kills;
  if (HUD.streakT > 0) { HUD.streakT -= dt; if (HUD.streakT <= 0) $('streak').classList.remove('pop'); }

  // tutorial box
  if (G.tut) {
    const st = TUT_STEPS[G.tut.i];
    HUD.set('tut', 'html', '<div class="tut-h">TUTORIAL ' + (G.tut.i + 1) + '/' + TUT_STEPS.length + '</div><div class="tut-t">' + st.text() + '</div><div class="tut-f">' + (st.info ? '<kbd>Enter</kbd> to continue' : '<span></span>') + '<button id="tutSkip">Skip</button></div>');
  }
  if (G.termPanel) {
    const P = G.termPanel;
    P.err = Math.max(0, P.err - dt);
    HUD.set('term', 'html', '<div class="term-h">' + (P.t.head || 'UPLINK ' + P.t.label) + ' · ENTER CODE</div><div class="term-c">' + arrowsHtml(P.t.code, P.input) + '</div><div class="term-f">' + (BIND.pad ? 'D-pad · B to close' : '<kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> / <kbd>WASD</kbd> · <kbd>Esc</kbd> close') + '</div>');
  }
  HUD.set('bark', 'text', G.bark && G.bark.t > 0 ? '\u201C' + G.bark.text + '\u201D' : '');
  HUD.set('term', 'cls', G.termPanel ? (G.termPanel.err > 0 ? 'err' : '') : 'hidden');
  HUD.set('tut', 'cls', !G.tut ? 'hidden' : TUT_STEPS[G.tut.i].big ? 'big' : '');

  // mission info (top right, under the minimap) and objective cards
  const lim = missionLimit(), left = Math.max(0, lim - (G.clock || 0)); // destroyer countdown (shorter on Blitz and Eradication maps)
  HUD.set('mission', 'html', '<b>' + w.name.toUpperCase() + '</b> · M' + G.level + ' · ' + w.pal.name.toUpperCase() + ' · <b class="fac" style="color:' + facInfo(w.faction).col + '">' + facInfo(w.faction).short + '</b>' +
    '<span class="' + (G.departed || left < 180 ? 'late' : '') + '"><small>DESTROYER</small>' + (G.departed ? 'LEFT ORBIT' : fmtTime(Math.ceil(left))) + '</span>' +
    '<i class="tbar"><u style="width:' + (left / lim * 100).toFixed(1) + '%"></u></i>' +
    '<em>' + SKULL + G.kills + (G.lives != null ? ' <svg viewBox="0 0 48 48">' + ICON.reinforce + '</svg>' + (G.departed || G.lives === 0 ? 'FINAL LIFE' : G.lives) : '') + '</em>');
  const done = doneCount(), nl = nestsLeft();
  let obj = '';
  // a card: diamond, text, count, optional sub line and progress bar (0..1)
  const card = (cls, text, cnt, sub, f) => '<div class="oc ' + cls + '">' + objIcon(ocIcon(cls, text)) + '<span>' + text + '</span>' + (cnt ? '<b>' + cnt + '</b>' : '') + (sub ? '<small>' + sub + '</small>' : '') + (f != null ? '<q><u style="width:' + (clamp(f, 0, 1) * 100).toFixed(1) + '%"></u></q>' : '') + '</div>';
  const pips = (n, of) => { let h = '<span class="opips">'; for (let i = 0; i < of; i++) h += '<i' + (i < n ? ' class="on"' : '') + '></i>'; return h + '</span>'; };
  if (G.arcade) obj += Arcade.cards(card);
  if (G.arcade && G.arcade.prep > 0) { /* the pad link replaces campaign objectives */ }
  else if (G.phase === 'obj') {
    obj += mainCards(card, pips);
    obj += card('o' + (nl === 0 ? ' ok' : '') + (w.nestFree ? ' opt' : ''), 'DESTROY ' + nestWord(w, 2).toUpperCase(), (w.nests.length - nl) + '/' + w.nests.length, w.nests.length <= 8 ? pips(w.nests.length - nl, w.nests.length) : '');
    if (w.optional === 'tower') obj += card('o opt' + (G.optDone ? ' ok' : ''), 'SPORE TOWER', G.optDone ? '✔' : '', '');
    else if (w.blackbox) obj += card('y opt' + (G.optDone ? ' ok' : ''), 'BLACK BOX', G.optDone ? '✔' : w.blackbox.carried ? 'CARRYING' : '', '');
    else obj += extraOptCard(card);
    obj += roostCard(card);
    obj += coloCard(card); // 04i
    obj += poiCard(card); // 06d: shell carry, mast, wreck
  } else if (G.result === 'win') obj += card('y ok', 'EXTRACTED', '');
  else if (G.shuttle && G.shuttle.state === 'wait') obj += card('y act', 'BOARD THE HERON', '', 'Stay in the ramp box · 1 s', G.shuttle.board || 0);
  else if (G.shuttle) obj += card('y act', 'HOLD THE PAD', fmtTime(G.extractT + .99), w.extract.signal || 'The Heron is landing');
  else if (G.extractT >= 0) obj += card('y act', 'HOLD THE PAD', fmtTime(G.extractT + 0.99), w.extract.signal || '', 1 - G.extractT / (G.extractMax || 60));
  else obj += card('y', 'EXTRACT', '', 'Pad terminal · <span class="code">' + arrowsHtml(CALLIN_BY_ID.extract.code) + '</span> · 3 waves');
  if (SAVE.order && !G.tut && !G.arcade && !isRookie()) { const o = SAVE.order, n = Math.min(o.goal, o.prog + (G.ord || 0)); obj += card('mo', 'MAJOR ORDER', n + '/' + o.goal, '', n / o.goal); }
  if (G.hz) { const hz = HAZARDS[G.hz.k], hx = typeof hazardNote === 'function' ? hazardNote(G.hz) : null, hn = hx ? hx.t : G.hz.on > 0 ? 'Storm: ' + Math.ceil(G.hz.on) + ' s' : G.hz.quake > 0 ? 'Quake!' : ''; obj += card('hz' + ((hx ? hx.act : G.hz.on > 0 || G.hz.quake > 0) ? ' act' : ''), hz.name.toUpperCase(), '', hn); } // acid rain, fire whirls, geysers: hazardNote (06e)
  obj += frontCard(card);
  obj += envCard(card); // time of day and weather (08b-daynight)
  if (G.carried.c + G.carried.r > 0 || G.sampleDrops.length) obj += card('g', 'SAMPLES', G.carried.c + (G.carried.r ? ' · ' + G.carried.r + ' rare' : ''), G.sampleDrops.length ? 'Recover dropped samples' : '');
  if ((G.breachBanner || 0) > 0) obj = card('o act', G.breachName || 'BUG BREACH', '') + obj;
  setCards(obj);
  // Keep the compass at native pixel density. Limit label layout and
  // rasterization to 30 Hz under load, independent of simulation hitstop.
  const now = performance.now();
  if (!AQ.glassOff || now >= nextCompass) {
    drawCompass();
    nextCompass = now + 32;
  }

  // messages
  if (G.msgDirty) {
    G.msgDirty = false;
    const box = $('msg'), live = G.msgs || [];
    for (const el of [...box.children]) if (!el.classList.contains('out') && !live.includes(el._m)) { el.classList.add('out'); setTimeout(() => el.remove(), 320); }
    for (const m of live) {
      if (!m.el || !m.el.isConnected) {
        const el = document.createElement('div'); el.style.color = m.color; el._m = m; m.el = el;
        el.classList.toggle('urgent', !!m.priority); el.style.order = -m.priority; box.appendChild(el);
      }
      if (m.count !== m.shown) { m.shown = m.count; m.el.innerHTML = promptText(m.text) + (m.count > 1 ? ' ×' + m.count : ''); }
    }
  }

  // stratagem panel (top-left, throttled)
  callT -= dt;
  if (callT <= 0 || CM.open !== HUD.lastOpen || CM.input !== HUD.lastInput || CM.ready !== HUD.lastReady) {
    callT = 0.12; HUD.lastOpen = CM.open; HUD.lastInput = CM.input; HUD.lastReady = CM.ready;
    const typing = CM.open && CM.input;
    let reinf = G.departed ? 'No orbital support' : G.lives > 0 ? 'Ready' : 'Final life';
    if (!G.elite && !G.departed && G.lives < G.maxLives && !G.tut) reinf += ' · +1 in ' + fmtTime(Math.ceil(reinforceTime() - (G.reinfT || 0)));
    if (p.dead && G.result == null) reinf = 'Inbound ' + Math.max(0, Math.ceil(p.respawnT)) + 's';
    let h = '<div class="ci info' + (CM.open ? ' off' : '') + '">' + iconBox('reinforce', 'supply', G.departed ? 0 : G.lives) + '<div class="tx"><div class="nm">Reinforce</div><div class="sq">' + reinf + '</div></div></div>';
    let slot = 0;
    for (const c of G.active) {
      if (!callinVisible(c)) continue;
      slot++;
      const cd = G.cd[c.id] || 0, rdy = callinReady(c);
      const match = typing && rdy && c.code.startsWith(CM.input);
      const isReady = CM.ready === c;
      let sq;
      if (isReady) sq = '<span class="go">Click to throw · RMB cancels</span>';
      else if (jammed() && c.kind !== 'extract') sq = '<span class="cdt">JAMMED</span>';
      else if (c.uses && usesLeft(c) <= 0) sq = '<span class="cdt">Used up</span>';
      else if (c.falcon && G.falcon.re[c.id]) sq = '<span class="cdt">' + fmtTime(cd + 0.99) + '</span> ' + arrowsHtml(c.code, '', true);
      else if (cd > 0) sq = '<span class="cdt">' + fmtTime(cd + 0.99) + '</span> ' + arrowsHtml(c.code, '', true);
      else if (!rdy && c.kind === 'extract') sq = '<span class="cdt">Go to the pad terminal</span>';
      else sq = arrowsHtml(c.code, match ? CM.input : '', false);
      const cls = (CM.flashT > 0 && CM.flashId === c.id ? ' flash' : '') + (rdy ? '' : ' cd') + (!rdy && cd <= 0 ? ' na' : '') + (jammed() && c.kind !== 'extract' ? ' jam' : '') + ((typing && !match) || (CM.ready && !isReady) ? ' off' : '') + (match ? ' on' : '') + (isReady ? ' rdy' : '');
      const fr = c.falcon && G.falcon.re[c.id], cdMax = fr ? falconRearm() : c.falcon ? 2 : callinCd(c), cdv = cd;
      h += '<div class="ci' + cls + '">' + iconBox(c.icon, c.cat, c.bonus ? G.bonus[c.id] : c.falcon ? (G.falcon.uses[c.id] || 0) : c.uses ? usesLeft(c) : null, cdv > 0 && cdMax > 0 ? cdv / cdMax : 0, Math.ceil(cdv)) + '<div class="tx"><div class="nm">' + (CM.open && !BIND.pad && SAVE.controls.quick && slot <= 10 ? '<kbd class="quick">' + slot % 10 + '</kbd> ' : '') + c.name + '</div><div class="sq">' + sq + '</div></div></div>';
    }
    HUD.set('callins', 'html', h);
    HUD.set('strat', 'cls', (CM.open || CM.ready ? 'open' : '') + (CM.err > 0 ? ' err' : '')); // collapsed to icons unless Space is held
  }
  HUD.set('callHint', 'html', CM.open ? BIND.pad ? 'D-pad · enter code' : (SAVE.controls.quick ? 'Digits select · ' : '') + '<kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> / <kbd>WASD</kbd>' + (CM.via === 'arrows' && CM.input ? ' · WASD moves' : '') : '');
  // center banner
  let c = '';
  if (p.dead) c = ''; // countdown and remaining lives on the death recap
  else if (G.oob) c = 'LEAVING MISSION AREA ' + Math.ceil(G.oobT);
  else if (G.extractT >= 0) c = 'HERON INBOUND ' + fmtTime(G.extractT + 0.99);
  HUD.set('center', 'text', c);

  if (HUD.mapHeld !== !!keys.Tab) { HUD.mapHeld = !!keys.Tab; $('hud').classList.toggle('map', HUD.mapHeld); }
  miniT -= dt;
  if (miniT <= 0) { miniT = 0.1; drawMinimap(); }
}
/* compass strip: heading follows your aim; diamonds for objectives with distances */
const compassCv = $('compass'), cctx = compassCv.getContext('2d');
HUD_DPR = 0; hudDpr(); // size the compass now that it exists
const COMPASS_LBL = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
function wrapAng(a) { return ((a + Math.PI) % TAU + TAU) % TAU - Math.PI; }
const CMP_MARKS = [];
let nextCompass = 0;
function drawCompass() {
  const W = 420, H = 46, p = G.player, w = G.world, head = p.ang + Math.PI / 2, span = Math.PI / 2;
  const px = rel => W / 2 + rel / span * (W / 2 - 14);
  cctx.setTransform(HUD_DPR, 0, 0, HUD_DPR, 0, 0);
  cctx.clearRect(0, 0, W, H);
  cctx.textAlign = 'center';
  const lbl = compassMarks(p, w, head, span, px); // which marks get a distance label: the heading text under them is skipped
  for (let d = 0; d < 360; d += 5) { // ticks every 5°, labels every 45°, numbers every 15°
    const rel = wrapAng(d * Math.PI / 180 - head); if (Math.abs(rel) > span) continue;
    const x = px(rel), major = d % 45 === 0, mid = d % 15 === 0, fade = 1 - Math.abs(rel) / span * 0.75;
    const h = major ? 10 : mid ? 6 : 3;
    cctx.fillStyle = 'rgba(232,236,241,' + (major ? 0.9 : mid ? 0.5 : 0.28) * fade + ')'; cctx.fillRect(x - 0.5, H - h, 1, h);
    const under = lbl.some(m => Math.abs(m.sx - x) < 16);
    if (under) { /* a distance label sits here */ }
    else if (major) { cctx.font = '700 13px "Barlow Condensed", sans-serif'; cctx.fillStyle = d === 0 ? 'rgba(255,90,60,' + fade + ')' : 'rgba(240,243,246,' + fade + ')'; cctx.fillText(COMPASS_LBL[d / 45], x, H - 13); }
    else if (mid && Math.abs(rel) > 0.12) { cctx.font = '600 10px "Barlow Condensed", sans-serif'; cctx.fillStyle = 'rgba(200,208,218,' + 0.55 * fade + ')'; cctx.fillText(d, x, H - 13); }
  }
  for (const m of CMP_MARKS) {
    const isNear = m.near;
    cctx.globalAlpha = m.off ? 0.4 : 1; cctx.fillStyle = m.col;
    const s = isNear ? 6 : 4.5, y0 = 9;
    cctx.beginPath(); cctx.moveTo(m.sx, y0 - s); cctx.lineTo(m.sx + s, y0); cctx.lineTo(m.sx, y0 + s); cctx.lineTo(m.sx - s, y0); cctx.closePath();
    cctx.strokeStyle = 'rgba(0,0,0,.6)'; cctx.lineWidth = 2; cctx.stroke(); cctx.fill();
    if (m.lbl) {
      cctx.font = (isNear ? '700 12px' : '600 10px') + ' "Barlow Condensed", sans-serif';
      cctx.fillStyle = isNear ? '#fff' : 'rgba(220,226,232,.72)'; cctx.fillText(Math.round(m.dist / 10) + 'm', m.sx, 28);
    }
  }
  cctx.globalAlpha = 1;
  // centre: heading pointer
  cctx.fillStyle = '#ffd23c'; cctx.beginPath(); cctx.moveTo(W / 2 - 6, H); cctx.lineTo(W / 2 + 6, H); cctx.lineTo(W / 2, H - 7); cctx.closePath(); cctx.fill();
}
/* objective marks: sorted left to right; a distance label only where it has room (and the nearest one always). Returns the labelled marks. */
function compassMarks(p, w, head, span, px) {
  CMP_MARKS.length = 0;
  const add = (x, y, col, pri) => { const rel = wrapAng(Math.atan2(x - p.x, -(y - p.y)) - head); CMP_MARKS.push({ rel, sx: px(clamp(rel, -span, span)), off: Math.abs(rel) > span, col, dist: Math.hypot(x - p.x, y - p.y), pri }); };
  if (G.phase === 'obj') { for (const t of w.terminals) if (!t.done) add(t.x, t.y, '#4fc3ff', 2); for (const n of w.nests) if (!n.dead) add(n.x, n.y, '#ff9a3a', w.main === 'blitz' ? 2 : 1); }
  add(w.extract.x, w.extract.y, G.phase === 'exfil' ? '#ffd23c' : 'rgba(255,210,60,.45)', G.phase === 'exfil' ? 3 : 0);
  if (w.tower && !w.tower.dead) add(w.tower.x, w.tower.y, '#ff6a3a', 1);
  if (w.blackbox && !w.blackbox.delivered && !w.blackbox.carried) add(w.blackbox.x, w.blackbox.y, 'rgba(255,210,60,.8)', 1);
  for (const q of objPoints()) add(q[0], q[1], q[2], q[4]);
  poiCompass(add); // 06d: found sites
  for (const sd of G.sampleDrops) add(sd.x, sd.y, '#7dff8a', 1);
  let near = null; for (const m of CMP_MARKS) if (m.pri > 0 && (!near || m.dist < near.dist)) near = m;
  CMP_MARKS.sort((a, b) => a.sx - b.sx);
  const taken = near && !near.off ? [near.sx] : [], out = [];
  for (const m of CMP_MARKS) {
    m.near = m === near; m.lbl = false;
    if (!m.off && (m.near || taken.every(x => Math.abs(x - m.sx) > 34))) { if (!m.near) taken.push(m.sx); m.lbl = true; out.push(m); }
  }
  return out;
}
function fmtTime(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + (s < 10 ? '0' : '') + s; }

/* ---------- screens ---------- */
function showScreen(html, cls, bg) { MTIP.hide(); const s = $('screen'); s.innerHTML = '<div class="panel ' + (cls || '') + '">' + html + '</div>'; s.className = bg || ''; s.scrollTop = 0; MTIP.prepare(); }
function hideScreen() {
  MTIP.hide();
  if (typeof TERM !== 'undefined') TERM.close();
  const screen = $('screen');
  screen.classList.add('hidden');
  // Each screen is rebuilt on entry. Disconnect canvases so their animation loops stop on deployment.
  screen.replaceChildren();
}
function codesTable(list) {
  return '<div class="codes">' + list.map(c => '<div>' + iconBox(c.icon, c.cat) + '<span>' + c.name + '</span><span class="code">' + arrowsHtml(c.code) + '</span></div>').join('') + '</div>';
}
/* loadout picker on the briefing screen: pick up to MAX_LOADOUT stratagems */
const CAT_NAME = { strike: 'Strikes', defense: 'Defenses', weapon: 'Support weapons', pack: 'Backpacks', supply: 'Supply' };
function isUnlocked(id) {
  if (!SAVE.unlocked) SAVE.unlocked = START_UNLOCKED.concat((SAVE.loadout || []).filter(x => !START_UNLOCKED.includes(x))); // old saves keep what they had equipped
  return SAVE.unlocked.includes(id) || !UNLOCK_COST[id];
}
/* the 5-slot tray docks at the bottom of the old Loadout section (sticky). Stratagems are picked on the
   Stratagem Loadout terminal (10e-loadout.js): the tray's button opens it, a slot opens it on that slot. */
function loadoutTrayHtml() {
  const sel = SAVE.loadout;
  let h = '<div class="lo-head"><h3>Stratagems</h3><span class="lo-count' + (sel.length === MAX_LOADOUT ? ' full' : '') + '">' + sel.length + '/' + MAX_LOADOUT + '</span>' +
    '<button class="lo-open" id="loOpen" data-tip="Pick, swap and unlock stratagems">STRATAGEM LOADOUT ▸</button></div>';
  h += '<div class="lo-slots">';
  for (let i = 0; i < MAX_LOADOUT; i++) { const c = CALLIN_BY_ID[sel[i]]; h += c ? '<button class="lo-slot" data-slot="' + i + '" data-id="' + c.id + '" data-tip="Change slot ' + (i + 1) + '" aria-label="Change ' + c.name + '">' + iconBox(c.icon, c.cat) + '<span>' + c.name + '</span></button>' : '<button class="lo-slot empty" data-slot="' + i + '" aria-label="Fill slot ' + (i + 1) + '"><span>Empty</span></button>'; }
  h += '</div>';
  return h;
}
function briefCdMul() {
  // Both the slider and modifiers can change without regenerating the map.
  const diff = { ...DIFFS[G.daily ? 2 : clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1)] };
  for (const id of G.daily ? dailyMods(dayKey()) : SAVE.mods) modById(id)?.apply(diff);
  return diff.cd / (G.diff?.cd || 1);
}
function bindLoadout() {
  if (typeof TERM !== 'undefined') TERM.chrome(); // the terminal header shows the sample bank, the rail the stratagem count
  const tray = $('loTray'); if (tray) tray.innerHTML = loadoutTrayHtml();
  if ($('playBtn')) $('playBtn').disabled = SAVE.loadout.length === 0;
  { const bs = $('bfSlots'); // the deploy bar mirrors your picks; the sample count lives only in the header
    if (bs) bs.innerHTML = SAVE.loadout.map(id => { const c = CALLIN_BY_ID[id]; return c ? iconBox(c.icon, c.cat) : ''; }).join('') || '<small>Pick a stratagem</small>';
    const bk = $('bankSamples'); if (bk) bk.innerHTML = '<i class="smp"></i>' + SAVE.samples.c + ' <i class="smp r"></i>' + SAVE.samples.r;
    const lc = $('loCount'); if (lc) { lc.textContent = SAVE.loadout.length + '/' + MAX_LOADOUT; lc.className = SAVE.loadout.length === MAX_LOADOUT ? 'full' : ''; } }
  if (tray) tray.onclick = e => {
    const s = e.target.closest('[data-slot]');
    if (!s && !e.target.closest('#loOpen')) return;
    loOpen(s ? +s.dataset.slot : undefined);
  };
}
function controlsHtml() {
  const k = (...keys) => promptText(keys.map(x => '<kbd>' + x + '</kbd>').join(''));
  const grp = (t, rows) => '<div class="ctl-g"><h4>' + t + '</h4>' + rows.map(([keys, what]) => '<div><span>' + keys + '</span><em>' + what + '</em></div>').join('') + '</div>';
  return '<div class="ctrls">' +
    grp('Movement', [[BIND.pad ? k('WASD') : k('W', 'A', 'S', 'D'), 'Move'], [k('Shift'), SAVE.controls.sprint ? 'Sprint (toggle)' : 'Sprint (hold)'], [k('Alt'), SAVE.controls.sneak ? 'Sneak (toggle)' : 'Sneak (hold)'], [k('C'), 'Dive'], [k('Tab'), 'Map (hold)']]) +
    grp('Fight', [[k('Mouse'), 'Aim'], [k('RMB'), SAVE.controls.focus ? 'Focus (toggle)' : 'Focus (hold)'], [k('Click'), 'Shoot'], [k('R'), 'Reload'], [k('G'), 'Grenade'], [k('V'), 'Melee / takedown'], [BIND.pad ? k('Q') : k('1', '2') + ' ' + k('Q'), 'Switch weapon'], [k('3'), 'Sidearm']]) +
    grp('Actions', [[k('Space') + ' + ' + k('Arrows'), 'Stratagem'], [k('E'), 'Use / board / exit'], [k('F'), 'Heal'], [k('X'), 'Backpack'], [k('Z'), 'Ping'], [k('Esc'), 'Pause']]) +
  '</div>';
}
/* Keep tooltips outside the scrolling panel and inside the viewport. */
const MTIP = (() => {
  const el = document.createElement('div'); el.id = 'mtip'; el.className = 'hidden'; document.body.appendChild(el);
  el.setAttribute('role', 'tooltip');
  let cur = null;
  const hide = () => { cur = null; el.classList.add('hidden'); };
  const show = e => {
    const t = e.target.closest && e.target.closest('#screen [data-tip]');
    if (!t || !t.dataset.tip) return hide();
    if (t === cur && el.textContent === t.dataset.tip) return;
    cur = t; el.textContent = t.dataset.tip; el.classList.remove('hidden');
    const r = t.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8) + 'px';
    el.style.top = (r.bottom + 8 + h <= innerHeight - 8 ? r.bottom + 8 : Math.max(8, r.top - 8 - h)) + 'px';
  };
  addEventListener('mouseover', show);
  addEventListener('focusin', e => requestAnimationFrame(() => {
    if (document.activeElement === e.target) show(e);
  }));
  addEventListener('focusout', hide);
  addEventListener('scroll', hide, true); addEventListener('mousedown', hide, true);
  const hideAll = () => {
    hide();
    for (const id of ['lo-tip', 'wmtip']) $(id)?.classList.add('hidden');
  };
  addEventListener('resize', hideAll);
  function prepare() {
    for (const t of document.querySelectorAll('#screen [data-tip]')) {
      if (t.tabIndex < 0 && !t.closest('button, label')) t.tabIndex = 0;
    }
  }
  return { hide: hideAll, prepare };
})();
const PURPOSE = {
  mission: 'Review objectives and deploy',
  war: 'Choose a planet to liberate',
  loadout: 'Choose gear and stratagems',
  ship: 'Spend samples on upgrades',
  controls: 'Check your controls',
  settings: 'Adjust graphics, sound and play',
};
const BRIEF_TABS = [['mission', 'Mission'], ['war', 'War map'], ['loadout', 'Loadout'], ['ship', 'Ship'], ['controls', 'Controls'], ['settings', 'Settings']];
const missionLevel = () => (G.daily ? dailyLevel(dayKey()) : SAVE.level); // the mission that Deploy starts
/* setBriefTab(id) lives in 10d-term.js: old briefing tab ids open the matching terminal */
/* the weapon preview keeps one height for every primary, so hovering a longer one doesn't push the panel */
function lockPrimPrev() {
  const box = $('primPrev'); if (!box || !box.offsetParent) return;
  const keep = box.innerHTML; box.style.minHeight = '';
  let h = 0;
  for (const k of PRIMARIES) { box.innerHTML = primPrevHtml(k); h = Math.max(h, box.offsetHeight); }
  box.innerHTML = keep; box.style.minHeight = h + 'px';
  const cv = box.querySelector('.wp-cv'); if (cv) startWeaponDemo(cv, box.dataset.id || primaryId());
}
addEventListener('resize', () => { if (G.state === 'menu') lockPrimPrev(); });
/* a brand-new player: no Major Order, ship modules or campaign restart to read through (briefing and HUD alike) */
function isRookie() { return !SAVE.wins && (SAVE.best || 1) <= 1 && !(SAVE.samples && (SAVE.samples.c || SAVE.samples.r)); }
/* in-place update of the open briefing: the frame, tabs, footer, planet canvas and war map canvas stay; only changed text and nodes are touched */
function morphNode(a, b) {
  if (a.nodeType === 1 && a.tagName === 'CANVAS') return; // keep live canvases
  if (a.nodeType === 1) {
    for (const at of Array.from(a.attributes)) if (!b.hasAttribute(at.name)) a.removeAttribute(at.name);
    for (const at of Array.from(b.attributes)) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
    if (a.tagName === 'INPUT') { a.value = b.value; a.checked = b.checked; }
  }
  const ac = a.childNodes, bc = b.childNodes;
  for (let i = 0; i < bc.length; i++) {
    const x = ac[i], y = bc[i];
    if (!x) a.appendChild(y.cloneNode(true));
    else if (x.nodeType === 3 && y.nodeType === 3) { if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; }
    else if (x.nodeType === 1 && y.nodeType === 1 && x.tagName === y.tagName) morphNode(x, y);
    else a.replaceChild(y.cloneNode(true), x);
  }
  while (a.childNodes.length > bc.length) a.removeChild(a.lastChild);
}
/* The briefing is the ship terminal (10d-term.js). The old briefing sections below are kept as
   building blocks: a terminal whose screen still shows an old section lists it in def.legacyNeeds. */
function showStart(partial) { TERM.open(partial); }
const objRow = (cls, icon, title, tip, tag) => '<div class="br-obj ' + cls + '" data-tip="' + tip + '"><i>' + objIcon(icon) + '</i><b>' + title + '</b>' + (tag ? '<em>' + tag + '</em>' : '') + '</div>';
/* the planet column: projector globe, planet name, hazard, mission picker, Daily Op, medal, war state, sector bar */
function planetColHtml() {
  const w = G.world, med = !G.daily && SAVE.medals && SAVE.medals[SAVE.level];
  return '<canvas id="planet" width="240" height="300"></canvas>' +
    '<div class="pl-name">' + w.name.toUpperCase() + '</div>' +
    '<div class="pl-biome">' + w.pal.name + (w.hazard ? ' · <b style="color:' + HAZARDS[w.hazard].col + '" data-tip="' + HAZARDS[w.hazard].desc + '">⚠ ' + HAZARDS[w.hazard].name + '</b>' : '') + '</div>' +
    '<div class="msel-row"><button class="msel" id="mPrev" title="Previous mission"' + (!G.daily && SAVE.level > 1 ? '' : ' disabled') + '>◀</button><span>' + (G.daily ? 'DAILY OP' : 'MISSION ' + SAVE.level) + '</span>' +
      '<button class="msel" id="mNext" title="Next mission"' + (!G.daily && SAVE.level < SAVE.best ? '' : ' disabled') + '>▶</button></div>' +
    dailyHtml() + (med ? '<div><span class="mmed ' + med + '" title="Best medal on this mission">' + med.toUpperCase() + ' MEDAL</span></div>' : '') +
    (typeof warColHtml === 'function' ? warColHtml() : '') +
    '<div class="lib"><span>Sector ' + (SAVE.sector || 1) + '</span><div class="lib-bar"><i style="width:' + (SAVE.lib || 0) + '%"></i></div><b>' + (SAVE.lib || 0) + '%</b></div>';
}
/* the mission briefing: defence alerts, operation, objectives, chips, difficulty and modifiers, Major Order */
function missionBriefHtml(rookie) {
  const w = G.world;
  return (typeof warAlertHtml === 'function' ? warAlertHtml() : '') + opBriefHtml() + // 06e: operation offer or progress
    '<h3 class="br-h">Objectives</h3><div class="br-objs">' +
      mainBrief(objRow) +
      (w.nestFree ? qmNestRow(objRow, w) : w.faction === CODA_ID ? objRow('o', 'spire', w.nests.length + ' ' + nestWord(w, w.nests.length), 'Blast the prongs and shatter each spire') : w.faction === MACH_ID ? objRow('o', 'fab', w.nests.length + ' ' + nestWord(w, w.nests.length), 'Grenade the vents or use heavy explosives') : objRow('o', 'nest', w.nests.length + ' Nests', 'Seal every nest hole with explosives')) +
      objRow('y', 'extract', 'Extract', 'Call the Heron at the pad and hold for 60 s') +
    '</div><div class="br-objs optional">' + optBrief(objRow) + roostBrief(objRow) + radarBrief(objRow) + coloBrief(objRow) + outBrief(objRow) +
    '</div>' +
    '<div class="br-chips"><span class="chip" data-tip="Time up ends stratagems and reinforcements">⏱ ' + (missionLimit() / 60) + ' MIN</span>' +
      enemyChip(w) + envChips(w) + (w.sabotage ? '<span class="chip" data-tip="Sprint on metal and patrols hear you. Sneak around the gates or blast a shortcut. Unseen fuse overrides grant a rare sample.">INDUSTRIAL DECKS</span>' : '') + supplyBrief(w) + '</div>' +
    setupMissionHtml() +
    (rookie ? '' : orderHtml());
}
/* old briefing sections by key (data-lg), for terminals that still show them */
function legacyBriefParts(rookie) {
  return {
    planet: '<div class="war-l" data-lg="planet">' + planetColHtml() + '</div>',
    mission: '<section class="br-tab" data-tab="mission" data-lg="mission">' + missionBriefHtml(rookie) + '</section>',
    war: '<section class="br-tab" data-tab="war" data-lg="war">' + (typeof warTabHtml === 'function' ? warTabHtml() : '') + '</section>',
    loadout: '<section class="br-tab" data-tab="loadout" data-lg="loadout">' + setupLoadoutHtml() + '<div id="loTray" class="lo-tray"></div></section>',
    controls: '<section class="br-tab" data-tab="controls" data-lg="controls">' + controlsHtml() + '</section>',
    settings: '<section class="br-tab" data-tab="settings" data-lg="settings">' + settingsHtml(rookie) + '</section>',
    foot: '<div class="brief-foot" data-lg="foot"><div class="bf-slots" id="bfSlots"></div><span class="bf-kit" id="bfKit"></span><span class="bf-arm" id="bfArm"></span><span class="bf-diff" id="bfDiff"></span><button class="deploy" id="playBtn"><span class="fill"></span><b>HOLD TO DEPLOY</b></button></div>',
  };
}
/* Restart campaign: needs a second click within 4 s */
function bindRestart() {
  let armed = 0;
  if ($('restartBtn')) $('restartBtn').onclick = e => {
    const b = e.currentTarget;
    if (!armed) { armed = setTimeout(() => { armed = 0; b.textContent = 'Restart campaign'; b.classList.remove('armed'); }, 4000); b.textContent = 'Confirm reset · lose missions, samples and unlocks'; b.classList.add('armed'); AU.init(); AU.play('err'); return; }
    clearTimeout(armed);
    Object.assign(SAVE, { level: 1, best: 1, wins: 0, kills: 0, deaths: 0, samples: { c: 0, r: 0 }, unlocked: null, loadout: DEFAULT_LOADOUT.slice(), primary: 'rifle', lib: 0, sector: 1, ship: {}, order: null, medals: {}, war: null, trim: 'issued', elite: {}, lastFront: null, op: null });
    saveGame(); G.briefTab = 'mission'; startMission(1); showStart();
  };
}
/* the old binders for whichever sections are built (need: a Set of keys); patch: a mission switch on the open terminal */
function legacyBind(need, patch) {
  const goMission = n => { G.daily = false; SAVE.level = clamp(n, 1, SAVE.best); saveGame(); AU.init(); AU.play('beep', 1); startMission(SAVE.level); showStart(true); };
  if (!patch) {
    if (need.has('loadout')) bindLoadout();
    bindSetup();
    if (need.has('settings')) bindSettings();
    if (need.has('foot')) bindHoldDeploy();
    bindRestart();
  } else if (need.has('mission')) bindMissionSetup();
  if (need.has('planet')) {
    startPlanet();
    $('mPrev').onclick = () => goMission(SAVE.level - 1);
    $('mNext').onclick = () => goMission(SAVE.level + 1);
  }
  if (typeof bindWar === 'function') bindWar(); // war map tab, mission-tab alerts; the ◀ ▶ picker browses open planets
  bindOp(); // 06e: operation buttons
}
function orderHtml() {
  ensureOrder(); const o = SAVE.order;
  return '<div class="mo-card"><div class="mo-h">' + objIcon('order') + 'MAJOR ORDER #' + o.n + '</div><div class="mo-t">' + orderText(o) + '</div><div class="lib-bar"><i style="width:' + Math.round(o.prog / o.goal * 100) + '%"></i></div><small>' + o.prog + '/' + o.goal + ' · Reward ' + o.reward.c + '<i class="smp"></i>' + o.reward.r + '<i class="smp r"></i></small></div>';
}
/* hold the button (or Enter) for 1 s to deploy */
function bindHoldDeploy() {
  const btn = $('playBtn'), fill = btn.querySelector('.fill');
  let t0 = 0, raf = 0;
  const stop = () => { cancelAnimationFrame(raf); raf = 0; t0 = 0; fill.style.width = '0%'; };
  const tick = now => {
    if (!t0) t0 = now;
    const f = Math.min(1, (now - t0) / 1000); fill.style.width = (f * 100) + '%';
    if (f >= 1) { stop(); deploy(); return; }
    raf = requestAnimationFrame(tick);
  };
  const start = e => { if (btn.disabled || raf) return; if (e) e.preventDefault(); AU.init(); AU.play('beep', 2); raf = requestAnimationFrame(tick); };
  btn.addEventListener('pointerdown', start);
  btn.addEventListener('pointerup', stop); btn.addEventListener('pointerleave', stop);
  btn.addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'Space') start(e); });
  btn.addEventListener('keyup', e => { if (e.code === 'Enter' || e.code === 'Space') stop(); });
}
/* slowly rotating planet in the biome's colours, lit from the left */
function startPlanet() {
  const cv2 = $('planet'); if (!cv2) return;
  if (cv2._planetSet) { cv2._planetSet(); return; } // already running (mission/planet switch): swap the surface, keep the loop and canvas
  const g = cv2.getContext('2d');
  let pal = G.world.pal, tex2 = null, prevTex = null, fade = 0, lastNow = 0;
  const buildTex = () => {
    pal = G.world.pal; const r = mulberry32(G.level * 97 + 3);
    const tex = makeCanvas(512, 240), tg = tex.getContext('2d');
    tg.fillStyle = pal.ground; tg.fillRect(0, 0, 512, 240);
    for (let i = 0; i < 260; i++) { tg.fillStyle = pal.speck[(r() * pal.speck.length) | 0]; tg.globalAlpha = 0.5 + r() * 0.5; tg.beginPath(); tg.arc(r() * 512, r() * 240, 2 + r() * r() * 22, 0, TAU); tg.fill(); }
    tg.globalAlpha = 0.5; tg.fillStyle = 'rgb(' + pal.haze + ')'; for (let i = 0; i < 10; i++) { tg.beginPath(); tg.ellipse(r() * 512, r() * 240, 30 + r() * 50, 8 + r() * 12, 0, 0, TAU); tg.fill(); }
    tg.globalAlpha = 0.8; tg.strokeStyle = 'rgb(' + pal.crack + ')'; tg.lineWidth = 1.2;
    for (let i = 0; i < 12; i++) { let x = r() * 512, y = r() * 240; tg.beginPath(); tg.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (r() - 0.5) * 40; y += (r() - 0.5) * 20; tg.lineTo(x, y); } tg.stroke(); }
    tg.globalAlpha = 1;
    const t2c = makeCanvas(1024, 240), t2 = t2c.getContext('2d'); t2.drawImage(tex, 0, 0); t2.drawImage(tex, 512, 0); // two copies so a strip never wraps
    return { t2c, r };
  };
  const first = buildTex(); tex2 = first.t2c; const r = first.r;
  cv2._planetSet = () => { prevTex = tex2; tex2 = buildTex().t2c; fade = 1; }; // old surface fades out over ~0.4 s
  const H = 300, dpr = Math.min(2, window.devicePixelRatio || 1); cv2.width = Math.round(240 * dpr); cv2.height = Math.round(H * dpr);
  const stars = []; for (let i = 0; i < 70; i++) stars.push([r() * 240, r() * 200, 0.4 + r() * 1.1, r() * TAU]);
  const rays = []; for (let i = 0; i < 9; i++) rays.push([r() * 2 - 1, r() * TAU, 0.6 + r() * 0.8]);
  const HOLO = '255,196,90';
  /* the emitter pedestal: stacked gunmetal rings, a glowing lens and running lights (drawn every frame for the lights) */
  const pedestal = t => {
    const px = 120, py = 252;
    const ring = (y, rx, ry, top, bot, edge) => { const gr = g.createLinearGradient(0, y - ry, 0, y + ry); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.beginPath(); g.ellipse(px, y, rx, ry, 0, 0, TAU); g.fill(); if (edge) { g.strokeStyle = edge; g.lineWidth = 1; g.beginPath(); g.ellipse(px, y, rx, ry, 0, Math.PI * 1.02, Math.PI * 1.98); g.stroke(); } };
    // base plate and its side wall
    g.fillStyle = '#0b0d10'; g.beginPath(); g.ellipse(px, py + 26, 92, 15, 0, 0, TAU); g.fill();
    const wall = g.createLinearGradient(px - 88, 0, px + 88, 0); wall.addColorStop(0, '#15191e'); wall.addColorStop(0.35, '#4a535e'); wall.addColorStop(0.55, '#2b323b'); wall.addColorStop(1, '#101317');
    g.fillStyle = wall; g.fillRect(px - 88, py + 12, 176, 12); g.beginPath(); g.ellipse(px, py + 24, 88, 13, 0, 0, Math.PI); g.fill();
    ring(py + 12, 88, 13, '#59636f', '#262c34', 'rgba(255,255,255,.25)');
    // running lights round the base rim
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU + t * 0.6, sx = Math.cos(a), sy = Math.sin(a); if (sy < -0.15) continue; const on = (i + Math.floor(t * 4)) % 4 === 0; g.fillStyle = on ? 'rgba(' + HOLO + ',1)' : 'rgba(' + HOLO + ',.35)'; g.fillRect(px + sx * 80 - 2, py + 14 + sy * 9, 4, 2); }
    // mid collar
    const wall2 = g.createLinearGradient(px - 64, 0, px + 64, 0); wall2.addColorStop(0, '#1a1e24'); wall2.addColorStop(0.4, '#5d6772'); wall2.addColorStop(1, '#14181d');
    g.fillStyle = wall2; g.fillRect(px - 64, py, 128, 10); g.beginPath(); g.ellipse(px, py + 10, 64, 10, 0, 0, Math.PI); g.fill();
    ring(py, 64, 10, '#6a7480', '#2b323b', 'rgba(255,255,255,.3)');
    for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; if (Math.sin(a) < 0) continue; g.strokeStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.moveTo(px + Math.cos(a) * 64, py + Math.sin(a) * 10); g.lineTo(px + Math.cos(a) * 64, py + Math.sin(a) * 10 + 9); g.stroke(); }
    // emitter well and lens
    ring(py - 2, 40, 6.5, '#0d1014', '#262c34');
    const lens = g.createRadialGradient(px, py - 2, 1, px, py - 2, 30); lens.addColorStop(0, 'rgba(255,250,230,1)'); lens.addColorStop(0.3, 'rgba(' + HOLO + ',.95)'); lens.addColorStop(1, 'rgba(' + HOLO + ',0)');
    g.fillStyle = lens; g.beginPath(); g.ellipse(px, py - 2, 30, 5, 0, 0, TAU); g.fill();
  };
  /* volumetric projection: a soft cone from the lens to the globe plus a few drifting rays */
  const beam = (t, cx, cy, R) => {
    const top = cy + R * 0.35, bot = 250;
    g.save(); g.globalCompositeOperation = 'lighter';
    const cone = g.createLinearGradient(0, bot, 0, top - 30); cone.addColorStop(0, 'rgba(' + HOLO + ',.42)'); cone.addColorStop(0.6, 'rgba(' + HOLO + ',.12)'); cone.addColorStop(1, 'rgba(' + HOLO + ',0)');
    g.fillStyle = cone; g.beginPath(); g.moveTo(120 - 26, bot); g.lineTo(120 - R * 0.95, top - 30); g.lineTo(120 + R * 0.95, top - 30); g.lineTo(120 + 26, bot); g.closePath(); g.fill();
    for (const [o, ph, w] of rays) { const a = 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(t * w * 2 + ph)), x0 = 120 + o * 20, x1 = 120 + o * R * 0.9; const rg = g.createLinearGradient(0, bot, 0, top - 20); rg.addColorStop(0, 'rgba(' + HOLO + ',' + a * 2 + ')'); rg.addColorStop(1, 'rgba(' + HOLO + ',0)'); g.strokeStyle = rg; g.lineWidth = w * 1.4; g.beginPath(); g.moveTo(x0, bot); g.lineTo(x1, top - 20); g.stroke(); }
    g.restore();
  };
  const N = 72;
  const loop = now => {
    if (!cv2.isConnected) return;
    const R = 92, cx = 120, cy = 116, t = now / 1000;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, 240, H);
    for (const s of stars) { g.globalAlpha = 0.35 + 0.35 * Math.sin(t * 1.5 + s[3]); g.fillStyle = '#dfe8ff'; g.fillRect(s[0], s[1], s[2], s[2]); }
    g.globalAlpha = 1;
    const glow = g.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.22); glow.addColorStop(0, 'rgba(' + pal.haze + ',.32)'); glow.addColorStop(1, 'rgba(' + pal.haze + ',0)');
    g.fillStyle = glow; g.fillRect(0, 0, 240, 240);
    const orbit = (front) => { g.save(); g.translate(cx, cy); g.rotate(-0.28); g.setLineDash([3, 5]); g.strokeStyle = 'rgba(200,220,255,' + (front ? 0.45 : 0.18) + ')'; g.lineWidth = 1; g.beginPath(); g.ellipse(0, 0, R * 1.24, R * 0.3, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); g.stroke(); g.setLineDash([]); g.restore(); };
    const sa = t * 0.35, shipFront = Math.sin(sa) > 0, ship = () => { const ex = Math.cos(sa) * R * 1.24, ey = Math.sin(sa) * R * 0.3, c = Math.cos(-0.28), s = Math.sin(-0.28); g.fillStyle = '#ffd23c'; g.beginPath(); g.arc(cx + ex * c - ey * s, cy + ex * s + ey * c, 2.2, 0, TAU); g.fill(); };
    beam(t, cx, cy, R);
    const tilt = 0.42, oring = (front) => { // the angled orbital ring: a solid band with tick marks
      g.save(); g.translate(cx, cy); g.rotate(tilt); g.strokeStyle = 'rgba(' + HOLO + ',' + (front ? 0.55 : 0.2) + ')'; g.lineWidth = 1.6; g.beginPath(); g.ellipse(0, 0, R * 1.16, R * 0.22, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); g.stroke();
      g.lineWidth = 1; for (let i = 0; i < 36; i++) { const a = i / 36 * TAU + t * 0.25; if ((Math.sin(a) > 0) !== front) continue; const x = Math.cos(a) * R * 1.16, y = Math.sin(a) * R * 0.22; g.beginPath(); g.moveTo(x, y); g.lineTo(x * 1.04, y * 1.04 + (i % 3 ? 0 : 2)); g.stroke(); }
      g.restore(); };
    orbit(false); oring(false); if (!shipFront) ship();
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.clip();
    const off = (now * 0.012) % 512, sw = (2 * R) / N;
    const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 0; lastNow = now; if (fade > 0) { fade = Math.max(0, fade - dt / 0.4); if (!fade) prevTex = null; }
    for (let pass = 0; pass < 2; pass++) { // pass 0: the surface; pass 1: the previous surface fading out on top (only while switching)
      const tex = pass ? prevTex : tex2; if (!tex) continue; g.globalAlpha = pass ? fade : 1;
      for (let k = 0; k < N; k++) { // each vertical strip samples the texture at its longitude: the surface bends round the sphere
        const x0 = -R + k * sw, l0 = Math.asin(clamp(x0 / R, -1, 1)), l1 = Math.asin(clamp((x0 + sw) / R, -1, 1));
        const u0 = off + (l0 / Math.PI + 0.5) * 256, u1 = off + (l1 / Math.PI + 0.5) * 256;
        g.drawImage(tex, u0, 0, Math.max(0.5, u1 - u0), 240, cx + x0, cy - R, sw + 0.6, R * 2);
      }
    }
    g.globalAlpha = 1;
    const sh = g.createRadialGradient(cx - 42, cy - 34, R * 0.15, cx - 10, cy, R * 1.22); sh.addColorStop(0, 'rgba(255,255,255,.16)'); sh.addColorStop(0.5, 'rgba(0,0,10,0)'); sh.addColorStop(1, 'rgba(0,0,10,.9)');
    g.fillStyle = sh; g.fillRect(0, 0, 240, 240);
    const dz = 0.5 + 0.5 * Math.sin(t * 5); // drop zone
    g.strokeStyle = 'rgba(255,210,60,' + (0.5 + 0.5 * dz) + ')'; g.lineWidth = 1.5; const zx = cx - 22, zy = cy - 14;
    g.beginPath(); g.arc(zx, zy, 6 + dz * 2, 0, TAU); g.stroke(); g.beginPath(); g.moveTo(zx - 12, zy); g.lineTo(zx - 5, zy); g.moveTo(zx + 5, zy); g.lineTo(zx + 12, zy); g.moveTo(zx, zy - 12); g.lineTo(zx, zy - 5); g.moveTo(zx, zy + 5); g.lineTo(zx, zy + 12); g.stroke();
    // holographic graticule: latitude rings, meridians that turn with the globe, a scan band sweeping down
    g.strokeStyle = 'rgba(' + HOLO + ',.16)'; g.lineWidth = 0.8;
    for (let k = -2; k <= 2; k++) { const la = k * 0.5, y = cy + Math.sin(la) * R, w = Math.cos(la) * R; g.beginPath(); g.ellipse(cx, y, w, w * 0.08, 0, 0, TAU); g.stroke(); }
    const rot = (now * 0.012) % 512 / 256 * Math.PI;
    for (let k = 0; k < 6; k++) { const lo = rot + k * Math.PI / 6, w = Math.abs(Math.sin(lo)) * R; g.beginPath(); g.ellipse(cx, cy, w, R, 0, Math.cos(lo) > 0 ? -Math.PI / 2 : Math.PI / 2, Math.cos(lo) > 0 ? Math.PI / 2 : Math.PI * 1.5); g.stroke(); }
    const sy = cy - R + ((t * 40) % (R * 2.6)); const sb = g.createLinearGradient(0, sy - 14, 0, sy + 2); sb.addColorStop(0, 'rgba(' + HOLO + ',0)'); sb.addColorStop(1, 'rgba(' + HOLO + ',.28)');
    g.fillStyle = sb; g.fillRect(cx - R, sy - 14, R * 2, 16);
    g.globalAlpha = 0.07; g.fillStyle = '#000'; for (let y = cy - R; y < cy + R; y += 3) g.fillRect(cx - R, y, R * 2, 1); g.globalAlpha = 1; // fine scanlines
    g.restore();
    g.save(); g.shadowColor = 'rgba(' + pal.haze + ',.9)'; g.shadowBlur = 12; g.strokeStyle = 'rgba(' + pal.haze + ',.55)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R, Math.PI * 0.55, Math.PI * 1.6); g.stroke(); g.restore(); // lit atmosphere rim
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
    orbit(true); oring(true); if (shipFront) ship();
    pedestal(t);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
/* weapon preview: silhouette, a small firing demo and stat bars (primary picker and support-weapon tooltips) */
const PEN_NAME = ['None', 'Light', 'Medium', 'Heavy', 'Anti-tank'];
function weaponStats(d) {
  if (d.w2) return w2Stats(d);
  const shot = d.blast ? d.blast.dmg + (d.impact || 0) : d.dmg * (d.pellets || 1);
  return [
    ['Damage', shot + (d.pellets ? ' (' + d.pellets + '×' + d.dmg + ')' : d.arc ? ' ×' + d.arc.chain + ' bugs' : ''), Math.min(1, Math.sqrt(shot / 450))],
    ['Fire rate', shotRate(d) + '/min', Math.min(1, 1 / d.rate / 15)],
    ['Magazine', d.mag + ' · ' + d.mags + ' spare', Math.min(1, d.mag / 100)],
    ['Range', Math.round(d.range / 10) + ' m', d.range / 1000],
    ['Armour pen', d.pen == null ? 'Ignores armour' : d.impact ? 'Anti-tank (direct hit)' : PEN_NAME[d.blast ? (d.blast.r < 60 ? 3 : d.blast.r < 100 ? 4 : 5) : d.pen], d.pen == null || d.impact ? 1 : (d.blast ? (d.blast.r < 60 ? 3 : 4) : d.pen) / 4],
  ];
}
function weaponPreviewHtml(id, demo) {
  const d = attDef(id);
  return '<div class="wp">' + (demo ? '<div class="wp-top">' + (weaponArtHtml(id) || '<svg class="wp-sil" viewBox="0 0 64 20">' + WSIL[id] + '</svg>') + '<canvas class="wp-cv" width="440" height="80"></canvas></div>' : '<svg class="wp-sil sm" viewBox="0 0 64 20">' + WSIL[id] + '</svg>') +
    '<div class="wp-stats">' + weaponStats(d).filter(s => !demo || ['Damage', 'Magazine', 'Armour pen'].includes(s[0])).map(s => '<div><span>' + s[0] + '</span><i><u style="width:' + Math.round(s[2] * 100) + '%"></u></i><em>' + s[1] + '</em></div>').join('') + '</div>' +
    (d.flags ? '<small class="wp-tag">' + d.flags + '</small>' : '') + '</div>';
}
/* the demo: the weapon fires at three dummy bugs at its own rate, spread and effect */
let WP_DEMO = 0;
function startWeaponDemo(cv, id) {
  if (WEAPONS[id].w2) { startW2Demo(cv, id, ++WP_DEMO); return; } // their own demo loops (04e-weapons2)
  const g = cv.getContext('2d'), d = attDef(id), W = cv.width, H = cv.height, my = H / 2, tgt = [[W * 0.62, my - 14], [W * 0.78, my + 12], [W * 0.92, my - 4]];
  const shots = [], fx = []; let fireT = 0.3, last = 0; const run = ++WP_DEMO;
  const bugs = tgt.map((p, i) => ({ x: p[0], y: p[1], hx: p[0], r: 10, ang: Math.PI, type: ['skitter', 'spitter', 'hunter'][i], emerge: 0, flash: 0, burn: 0, slow: 0, leg: i, state: 0, kx: 0 }));
  const hitBug = (x, y, burn) => { const b = bugs.find(q => Math.abs(q.x - x) < 14 && Math.abs(q.y - y) < 12); if (b) { b.flash = 0.07; b.kx = Math.min(10, b.kx + (d.blast ? 9 : 3)); if (burn) b.burn = 0.8; } };
  const loop = now => {
    if (!cv.isConnected || run !== WP_DEMO) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0); last = now;
    fireT -= dt;
    if (fireT <= 0) {
      fireT = Math.max(d.rate, 0.06) * (d.mag <= 1 ? 1.6 : 1);
      if (d.arc) fx.push({ arc: true, t: 0.16 });
      else for (let i = 0; i < (d.pellets || 1); i++) { const a = (Math.random() - 0.5) * d.spread; shots.push({ x: 8, y: my, vx: Math.cos(a), vy: Math.sin(a), sp: d.flame ? 260 : d.pierce ? 2400 : d.blast ? 420 : 1100, life: (d.range / 1000) * W / (d.flame ? 260 : 1) * (d.flame ? 1 : 0.001), flame: d.flame, inc: d.incendiary, maxX: d.range / 1000 * W }); }
      fx.push({ flash: true, t: 0.06 });
    }
    g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(0, my - 1, W, 2);
    for (const b of bugs) { b.flash -= dt; b.burn -= dt; b.kx *= Math.pow(0.02, dt); b.leg += dt * 0.35; b.x = b.hx + b.kx; }
    withCtx(g, () => { for (const b of bugs) drawAlien(b); });
    g.globalCompositeOperation = 'lighter';
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i]; s.x += s.vx * s.sp * dt; s.y += s.vy * s.sp * dt;
      const hit = tgt.find(([tx, ty]) => Math.abs(s.x - tx) < 9 && Math.abs(s.y - ty) < 8);
      if ((hit && !d.pierce) || s.x > Math.min(W, s.maxX) || s.y < 0 || s.y > H) {
        if (d.blast) { fx.push({ boom: true, x: s.x, y: s.y, t: 0.35 }); for (const b of bugs) if (Math.abs(b.x - s.x) < 40) hitBug(b.x, b.y); }
        else if (hit) { hitBug(hit[0], hit[1], s.inc || s.flame); if (s.inc || s.flame) fx.push({ burn: true, x: hit[0], y: hit[1], t: 0.8 }); }
        shots.splice(i, 1); continue;
      }
      if (s.flame) { g.fillStyle = 'rgba(255,' + (120 + Math.random() * 80 | 0) + ',40,.5)'; g.beginPath(); g.arc(s.x, s.y, 3 + s.x / W * 9, 0, TAU); g.fill(); }
      else { g.strokeStyle = d.color; g.lineWidth = d.pierce ? 3 : 2; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * (d.pierce ? 60 : 14), s.y - s.vy * (d.pierce ? 60 : 14)); g.stroke(); }
    }
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.t -= dt; if (f.t <= 0) { fx.splice(i, 1); continue; }
      if (f.flash) { g.fillStyle = 'rgba(255,220,140,.8)'; g.beginPath(); g.arc(10, my, 6, 0, TAU); g.fill(); }
      else if (f.boom) { g.fillStyle = 'rgba(255,150,60,' + f.t * 2 + ')'; g.beginPath(); g.arc(f.x, f.y, 26 * (1 - f.t), 0, TAU); g.fill(); }
      else if (f.burn) { for (let k = 0; k < 3; k++) { g.fillStyle = 'rgba(255,' + (110 + Math.random() * 90 | 0) + ',30,.6)'; g.beginPath(); g.arc(f.x + (Math.random() - 0.5) * 12, f.y - Math.random() * 12, 3, 0, TAU); g.fill(); } }
      else if (f.arc) {
        g.strokeStyle = 'rgba(160,225,255,' + f.t * 6 + ')'; g.lineWidth = 2; g.beginPath(); g.moveTo(10, my);
        for (const [tx, ty] of tgt) { for (let k = 1; k < 5; k++) g.lineTo(tx - (5 - k) * 14 + (Math.random() - 0.5) * 6, ty + (Math.random() - 0.5) * 14); g.lineTo(tx, ty); }
        if (f.t > 0.13) for (const b of bugs) hitBug(b.x, b.y);
        g.stroke();
      }
    }
    g.globalCompositeOperation = 'source-over';
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
function primPrevHtml(id) {
  return '<b class="wp-name">' + WEAPONS[id].name + '</b>' + weaponPreviewHtml(id, true);
}
function primaryTip(id) {
  const d = attDef(id);
  const desc = id === 'rifle' ? d.mag + ' rounds' : PRIMARY_DESC[id];
  return d.name + ' · ' + desc + ' · ' + shotRate(d) + '/min · ' + Math.round(d.range / 10) + ' m';
}
function showPrimaryPreview(id) {
  const button = document.querySelector('[data-prim="' + id + '"]');
  if (button) button.dataset.tip = primaryTip(id);
  const box = $('primPrev'); if (!box) return;
  box.innerHTML = primPrevHtml(id); box.dataset.id = id;
  if (G.briefTab === 'loadout') startWeaponDemo(box.querySelector('.wp-cv'), id);
}
/* briefing: difficulty slider, melee choice, tutorial toggle */
function setupMissionHtml() {
  return '<div class="setup">' +
    '<div class="set"><div class="set-h">Difficulty <b id="diffName"></b></div>' +
    '<input type="range" aria-label="Difficulty" id="diff" min="0" max="' + (DIFFS.length - 1) + '" step="1" value="' + clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1) + '">' +
    '<div class="ticks">' + DIFFS.map(d => '<span>' + d.name + '</span>').join('') + '</div></div>' +
    '<div class="set-col">' + modsHtml() + '</div>' +
    '</div>';
}
/* Daily Op and mission modifiers (Mission tab) */
function modsHtml() {
  const k = dayKey(), on = G.daily ? dailyMods(k) : SAVE.mods;
  const pay = on.reduce((n, id) => n + (modById(id) ? modById(id).pay : 0), 0);
  return '<div class="set"><div class="set-h">' + (G.daily ? 'Daily modifiers' : 'Modifiers') + ' <b id="modPay">' + (pay ? '+' + Math.round(pay * 100) + '% samples' : '') + '</b></div><div class="modrow" id="modRow">' +
    MODIFIERS.filter(m => !m.op).map(m => '<button class="mod' + (on.includes(m.id) ? ' on' : '') + '" data-mod="' + m.id + '"' + (G.daily ? ' disabled' : '') + ' data-tip="' + m.desc + ' +' + Math.round(m.pay * 100) + '% samples.">' + m.name + '</button>').join('') + '</div></div>';
}
/* the Daily Op button sits under the mission picker in the planet column */
function dailyHtml() {
  const best = SAVE.daily[dayKey()];
  return '<button class="daily' + (G.daily ? ' on' : '') + '" id="dailyBtn" data-tip="Daily challenge · Hard · 2 modifiers · separate score">' + (G.daily ? 'Back to campaign' : 'Daily Op') + '</button>' +
    '<small class="dbest">' + (best ? 'Best today <b>' + best.score + '</b> · ' + best.kills + ' kills' : '') + '</small>';
}
function bindMods() {
  if (!$('dailyBtn') || !$('modRow')) return;
  $('dailyBtn').onclick = () => { G.daily = !G.daily; AU.init(); AU.play('beep', 2); startMission(missionLevel()); showStart(true); };
  $('modRow').onclick = e => {
    const b = e.target.closest('[data-mod]'); if (!b || G.daily) return; const id = b.dataset.mod;
    SAVE.mods = SAVE.mods.includes(id) ? SAVE.mods.filter(x => x !== id) : SAVE.mods.concat(id); saveGame(); AU.init(); AU.play('beep', 3);
    b.classList.toggle('on', SAVE.mods.includes(id));
    const pay = SAVE.mods.reduce((n, x) => n + (modById(x) ? modById(x).pay : 0), 0); $('modPay').textContent = pay ? '+' + Math.round(pay * 100) + '% samples' : '';
  };
}
/* accessibility options (screen shake, flashes, camera kick, hitstop): shared by the briefing Settings tab and the pause screen */
const ACC_ROWS = [['shake', 'Screen shake', [['Off', 0], ['Half', 0.5], ['Full', 1]]], ['flash', 'Flashes', [['Off', 0], ['Half', 0.5], ['Full', 1]]], ['kick', 'Camera kick', [['Off', 0], ['Half', 0.5], ['Full', 1]]], ['stop', 'Hitstop', [['Off', false], ['On', true]]], ['sticky', 'Stratagems', [['Hold', false], ['Toggle', true]]]];
function accessHtml() {
  return ACC_ROWS.map(([k, label, opts]) => '<div class="pz-opt"><span>' + label + (k === 'sticky' ? ' <kbd data-binding="Space">' + controlLabel('Space') + '</kbd>' : '') + '</span><span class="seg" data-acc="' + k + '">' + opts.map(([n, v]) => '<button data-v="' + v + '" class="' + (SAVE.acc[k] === v ? 'on' : '') + '">' + n + '</button>').join('') + '</span></div>').join('');
}
function bindAccess() {
  if ($('graphicsBtn')) $('graphicsBtn').onclick = openGraphics;
  if ($('controlsBtn')) $('controlsBtn').onclick = openControls;
  for (const seg of document.querySelectorAll('[data-acc]')) seg.onclick = e => {
    const b = e.target.closest('[data-v]'); if (!b) return; const k = seg.dataset.acc, v = b.dataset.v === 'true' ? true : b.dataset.v === 'false' ? false : +b.dataset.v;
    SAVE.acc[k] = v;
    if (k === 'shake' || k === 'flash') { SAVE.graphics.preset = 'Custom'; applyGraphics(); }
    saveGame(); AU.init(); AU.play('beep', 3);
    for (const x of seg.children) x.classList.toggle('on', x === b);
  };
}
/* Settings tab: accessibility, volume, save tools (export, import, reset) */
function settingsHtml(rookie) {
  if (G.wantTut == null) G.wantTut = !SAVE.tutDone;
  return '<div class="setcols"><div><button class="big alt" id="graphicsBtn">Graphics</button><button class="big alt" id="controlsBtn">Controls &amp; HUD</button><h3 class="br-h">Training</h3><label class="chk set-tut"><input type="checkbox" id="tutChk"' + (G.wantTut ? ' checked' : '') + '> Tutorial on next drop</label>' +
    '<h3 class="br-h" data-tip="Reduced motion starts with half shake and flashes, no hitstop">Accessibility</h3>' + accessHtml() +
    '<h3 class="br-h">Sound</h3>' + volHtml() + '</div>' +
    '<div>' + vetHtml() + '<h3 class="br-h">Save data</h3>' +
    '<div class="savebtns"><button class="big alt" id="svExport" data-tip="Back up your browser save">Export save</button><button class="big alt" id="svImport" data-tip="Replace your progress with a saved file">Import save</button><input type="file" id="svFile" accept=".json,application/json" hidden></div>' +
    '<div class="savebtns danger">' + (rookie ? '' : '<button class="restart" id="restartBtn">Restart campaign</button>') + '<button class="restart" id="svReset">Reset all progress</button></div><p class="note" id="svMsg"></p></div></div>';
}
/* veteran rank panel (Settings tab) */
function vetHtml() {
  const r = rankOf(SAVE.xp), max = r.rank >= VET_MAX;
  return '<h3 class="br-h">Veteran rank</h3><div class="vetbox"><div class="vet-top"><b>' + (SAVE.prestige ? 'PRESTIGE ' + SAVE.prestige + ' · ' : '') + 'RANK ' + r.rank + '</b><span>' + (max ? 'MAX' : r.into + ' / ' + r.need + ' XP') + '</span></div>' +
    '<div class="lib-bar"><i style="width:' + (max ? 100 : Math.round(r.into / r.need * 100)) + '%"></i></div>' +
    '<details class="fold"><summary>Rank perks</summary><ul class="perks">' + VET_PERKS.map(p => '<li class="' + (r.rank >= p.r ? 'on' : '') + '"><em>R' + p.r + '</em>' + p.text + '</li>').join('') + (SAVE.prestige ? '<li class="on"><em>★</em>+' + SAVE.prestige * 5 + '% samples from prestige</li>' : '') + '</ul></details>' +
    '<button class="restart' + (max ? '' : ' off') + '" id="vetPrestige"' + (max ? '' : ' disabled') + '>' + (max ? 'Prestige · rank 1, +5% samples' : 'Prestige · rank ' + VET_MAX) + '</button></div>';
}
function bindSettings() {
  bindAccess(); bindVol();
  { let pa = 0; const pb = $('vetPrestige'); if (pb) pb.onclick = () => {
    if (vetRank() < VET_MAX) return;
    if (!pa) { pa = setTimeout(() => { pa = 0; pb.textContent = 'Prestige · rank 1, +5% samples'; pb.classList.remove('armed'); }, 4000); pb.textContent = 'Confirm rank and XP reset'; pb.classList.add('armed'); AU.init(); AU.play('err'); return; }
    clearTimeout(pa); SAVE.xp = 0; SAVE.prestige = Math.min(99, SAVE.prestige + 1); saveGame(); AU.play('done'); G.briefTab = 'settings'; showStart();
  }; }
  const msg = (t, bad) => { const m = $('svMsg'); m.textContent = t; m.className = 'note' + (bad ? ' err' : ''); };
  if (saveFailed && $('svMsg')) msg('Save failed · export to keep progress', true);
  if (!$('svExport')) return;
  $('svExport').onclick = () => {
    const url = URL.createObjectURL(new Blob([exportSave()], { type: 'application/json' })), a = document.createElement('a');
    a.href = url; a.download = 'liberty-soldier-save-' + dayKey() + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    msg('Save exported.');
  };
  $('svImport').onclick = () => $('svFile').click();
  $('svFile').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 1e6) { msg('That file is too large to be a save.', true); return; }
    const r = new FileReader();
    r.onload = () => {
      let o = null; try { o = JSON.parse(r.result); } catch (x) { /* handled below */ }
      if (!o || typeof o !== 'object' || Array.isArray(o) || !('level' in o || 'samples' in o)) { msg('That file is not a Liberty Soldier save.', true); return; }
      replaceSave(o); G.wantTut = null; G.daily = false; G.briefTab = 'settings'; AU.applyVol(); startMission(SAVE.level); showStart(); const m = $('svMsg'); if (m) m.textContent = 'Save imported.';
    };
    r.readAsText(f);
  };
  let armed = 0;
  $('svReset').onclick = e => {
    const b = e.currentTarget;
    if (!armed) { armed = setTimeout(() => { armed = 0; b.textContent = 'Reset all progress'; b.classList.remove('armed'); }, 4000); b.textContent = 'Confirm reset of progress and settings'; b.classList.add('armed'); AU.init(); AU.play('err'); return; }
    clearTimeout(armed); replaceSave(null); G.daily = false; G.briefTab = 'mission'; G.wantTut = null; AU.applyVol(); startMission(1); showStart();
  };
}
function setupLoadoutHtml() {
  return '<div class="kit-tools"><button id="compareKit">Compare weapons</button><button id="presetKit">Loadout presets</button><button id="practiceKit">Training range</button></div><div class="setup lo-setup">' +
    '<div class="set-col">' +
    '<div class="set set-prim"><div class="set-h">Primary</div><span class="seg" id="primSeg">' +
    PRIMARIES.map(k => { const c = UNLOCK_COST[k], lk = !isUnlocked(k); return '<button data-prim="' + k + '" data-tip="' + primaryTip(k) + '"' + (lk ? ' class="locked"' : '') + '>' + WEAPONS[k].short + (lk ? ' <small>🔒 ' + c.c + '<i class="smp"></i>' + (c.r ? c.r + '<i class="smp r"></i>' : '') + '</small>' : '') + '</button>'; }).join('') +
    '</span><small id="primDesc" class="err"></small><div id="primPrev"></div><div id="attPanel"></div></div>' +
    armourSetHtml() + '</div>' +
    '<div class="set-col">' +
    '<div class="set"><div class="set-h">Melee <kbd data-binding="KeyV">' + controlLabel('KeyV') + '</kbd></div><span class="seg" id="meleeSeg">' +
    Object.keys(MELEE).map(k => '<button data-melee="' + k + '" data-tip="' + MELEE[k].desc + '">' + MELEE[k].name + '</button>').join('') + '</span></div>' +
    '<div class="set"><div class="set-h">Sidearm <kbd data-binding="Digit3">' + controlLabel('Digit3') + '</kbd></div><span class="seg" id="sideSeg">' + lockSeg(SIDEARMS, 'side', k => WEAPONS[k].short, k => WEAPONS[k].name + ' · ' + SIDEARM_DESC[k]) + '</span></div>' +
    '<div class="set"><div class="set-h">Throwable <kbd data-binding="KeyG">' + controlLabel('KeyG') + '</kbd></div><span class="seg" id="nadeSeg">' + lockSeg(Object.keys(THROWABLES), 'nade', k => THROWABLES[k].short, k => { const T = THROWABLES[k]; return T.desc + (T.seal ? ' · seals holes' : ' · cannot seal holes') + ' · carry ' + (4 + T.extra); }) + '</span></div>' +
    '<div class="set"><div class="set-h">Booster</div><span class="seg" id="boostSeg">' + lockSeg(Object.keys(BOOSTERS), 'boost', k => BOOSTERS[k].name, k => BOOSTERS[k].name + ': ' + BOOSTERS[k].desc) + '</span></div>' +
    '</div></div>';
}
/* armour picker (Loadout tab): two sets per weight class, locked ones bought with samples like primaries */
function armourCardHtml(a) {
  const w = ARMOUR_WT[a.wt], lk = !isUnlocked(a.id), c = UNLOCK_COST[a.id];
  let pips = ''; for (let i = 0; i < 3; i++) pips += '<i' + (i < w.pips ? ' class="on"' : '') + '></i>';
  return '<button class="arm' + (lk ? ' locked' : '') + '" data-arm="' + a.id + '" style="--ac:' + armourTrim(a) + '" data-tip="' + armourTip(a) + '">' +
    armourArtHtml(a) + '<b>' + a.name.replace(/^\S+ /, '') + '</b><span class="arm-w"><span class="pips">' + pips + '</span></span>' +
    '<em>' + (lk ? '🔒 ' + c.c + '<i class="smp"></i>' + (c.r ? c.r + '<i class="smp r"></i>' : '') : ARMOUR_PAS[a.pas].name) + '</em></button>';
}
function armourSetHtml() { return '<div class="set set-arm"><div class="set-h">Armour</div><div class="arm-grid" id="armGrid">' + ARMOURS.map(armourCardHtml).join('') + '</div></div>'; }
function bindArmour() {
  const grid = $('armGrid'); if (!grid) return;
  const show = () => { const id = armourId(), a = ARMOUR_BY_ID[id];
    for (const b of grid.children) b.classList.toggle('on', b.dataset.arm === id);
    const bf = $('bfArm'); if (bf) { bf.innerHTML = '<i style="background:' + a.col + '"></i>' + a.name.replace(/^\S+ /, ''); bf.dataset.tip = armourTip(a); } };
  grid.onclick = e => {
    const b = e.target.closest('[data-arm]'); if (!b) return; const id = b.dataset.arm; AU.init();
    if (!isUnlocked(id)) {
      const c = UNLOCK_COST[id];
      if (SAVE.samples.c < c.c || SAVE.samples.r < c.r) { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); AU.play('err'); return; }
      SAVE.samples.c -= c.c; SAVE.samples.r -= c.r; SAVE.unlocked.push(id); AU.play('pickup');
      b.outerHTML = armourCardHtml(ARMOUR_BY_ID[id]); bindLoadout(); // refresh the sample counts
    } else AU.play('reload');
    SAVE.armour = id; saveGame(); show();
  };
  show();
}
/* a segmented picker whose locked entries show their sample cost (sidearms, throwables) */
function lockSeg(ids, attr, label, tip) {
  return ids.map(k => { const c = UNLOCK_COST[k], lk = !isUnlocked(k); return '<button data-' + attr + '="' + k + '" data-tip="' + tip(k) + '"' + (lk ? ' class="locked"' : '') + '>' + label(k) + (lk ? ' <small>🔒 ' + c.c + '<i class="smp"></i>' + (c.r ? c.r + '<i class="smp r"></i>' : '') + '</small>' : '') + '</button>'; }).join('');
}
/* click handler for lockSeg: buys a locked entry with samples, then sets SAVE[key] */
function bindLockSeg(el, attr, key, label, done) {
  el.onclick = e => {
    const b = e.target.closest('[data-' + attr + ']'); if (!b) return; const id = b.dataset[attr]; AU.init();
    if (!isUnlocked(id)) {
      const c = UNLOCK_COST[id];
      if (SAVE.samples.c >= c.c && SAVE.samples.r >= c.r) { SAVE.samples.c -= c.c; SAVE.samples.r -= c.r; SAVE.unlocked.push(id); AU.play('pickup'); b.classList.remove('locked'); b.textContent = label(id); bindLoadout(); }
      else { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); AU.play('err'); $('primDesc').textContent = 'Not enough samples'; return; }
    } else AU.play(attr === 'side' ? 'equip' : attr === 'boost' ? 'beep' : 'nade', attr === 'boost' ? 3 : undefined);
    SAVE[key] = id; saveGame(); done();
  };
}
function bindMissionSetup() { // the Mission tab's own controls (difficulty, tutorial, modifiers, Daily Op)
  const d = DIFFS[clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1)];
  if (!$('diff')) { bindMods(); return; }
  $('diffName').textContent = d.name; $('diff').dataset.tip = d.desc; $('diffName').dataset.tip = d.desc;
  $('diff').oninput = e => { SAVE.difficulty = +e.target.value; saveGame(); const dd = DIFFS[clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1)]; $('diffName').textContent = dd.name; $('diff').dataset.tip = dd.desc; $('diffName').dataset.tip = dd.desc; const bd = $('bfDiff'); if (bd) { bd.textContent = dd.name; bd.dataset.d = clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1); } };
  if ($('tutChk')) $('tutChk').onchange = e => { G.wantTut = e.target.checked; };
  bindMods();
}
/* old Loadout and Mission tab controls; each part only runs when its section is built (see legacyBind) */
function bindSetup() {
  if ($('tutChk')) $('tutChk').onchange = e => { G.wantTut = e.target.checked; };
  if (!$('primSeg')) { bindMissionSetup(); return; }
  $('compareKit').onclick = compareGear;
  $('presetKit').onclick = presetMenu;
  $('practiceKit').onclick = () => startRange(0);
  const show = () => {
    const d = DIFFS[clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1)];
    if ($('diff')) { $('diffName').textContent = d.name; $('diff').dataset.tip = d.desc; $('diffName').dataset.tip = d.desc; }
    { const bd = $('bfDiff'); if (bd) { bd.textContent = d.name; bd.dataset.d = clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1); } }
    for (const b of $('meleeSeg').children) b.classList.toggle('on', b.dataset.melee === SAVE.melee);
    const pid = primaryId();
    for (const b of $('primSeg').children) b.classList.toggle('on', b.dataset.prim === pid);
    $('primDesc').textContent = '';
    showPrimaryPreview(pid); attBind(); // customise panel (04g)
    if (!BOOSTERS[SAVE.booster] || !isUnlocked(SAVE.booster)) SAVE.booster = 'vitals';
    for (const b of $('boostSeg').children) b.classList.toggle('on', b.dataset.boost === SAVE.booster);
    const sid = sidearmId(), nid = nadeId();
    for (const b of $('sideSeg').children) b.classList.toggle('on', b.dataset.side === sid);
    for (const b of $('nadeSeg').children) b.classList.toggle('on', b.dataset.nade === nid);
    const bk = $('bfKit'); if (bk) bk.innerHTML = '<svg viewBox="0 0 64 20">' + WSIL[sid] + '</svg>' + WEAPONS[sid].short + ' · ' + SMALL.nade + THROWABLES[nid].short;
  };
  bindLockSeg($('sideSeg'), 'side', 'sidearm', k => WEAPONS[k].short, () => show());
  bindLockSeg($('nadeSeg'), 'nade', 'nade', k => THROWABLES[k].short, () => show());
  $('primSeg').onclick = e => {
    const b = e.target.closest('[data-prim]'); if (!b) return; const id = b.dataset.prim; AU.init();
    if (!isUnlocked(id)) { // requisition with samples, like stratagems
      const c = UNLOCK_COST[id];
      if (SAVE.samples.c >= c.c && SAVE.samples.r >= c.r) { SAVE.samples.c -= c.c; SAVE.samples.r -= c.r; SAVE.unlocked.push(id); AU.play('pickup'); }
      else { b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); AU.play('err'); $('primDesc').textContent = 'Not enough samples'; return; }
      b.classList.remove('locked'); b.textContent = WEAPONS[id].short; bindLoadout();
    } else AU.play('reload');
    SAVE.primary = id; saveGame(); show();
  };
  const preview = e => { const b = e.target.closest('[data-prim]'); if (b) showPrimaryPreview(b.dataset.prim); };
  const restore = () => showPrimaryPreview(primaryId());
  $('primSeg').onmouseover = preview;
  $('primSeg').onmouseleave = restore;
  for (const b of $('primSeg').children) { b.onfocus = preview; b.onblur = restore; }
  bindLockSeg($('boostSeg'), 'boost', 'booster', k => BOOSTERS[k].name, () => show()); // new boosters are bought with samples
  if ($('diff')) $('diff').oninput = e => { SAVE.difficulty = +e.target.value; saveGame(); show(); };
  $('meleeSeg').onclick = e => { const b = e.target.closest('[data-melee]'); if (!b) return; SAVE.melee = b.dataset.melee; saveGame(); AU.init(); AU.play('swing'); show(); };
  bindArmour();
  bindMods();
  show();
}
function deploy() {
  GUIDE.end();
  AU.init();
  try { window.focus(); } catch (e) { /* ignore */ }
  hideScreen();
  $('hud').classList.remove('hidden');
  HUD.reset();
  startMission(missionLevel()); // fresh mission with the chosen difficulty
  G.started = true;
  buildActive();
  if (G.wantTut && !G.arcade && !G.elite) { startTutorial(); G.wantTut = false; } // once; the box is unticked for the next briefing
  G.intro = { t: 0 }; G.player.dropT = 2.4; G.zoom = 0.7; // fade in, ship and planet name, then the drop
  G.state = 'play'; input.active = true;
}
/* restarting or abandoning a campaign mission after 2 minutes counts as a loss for sector liberation (as dying out would) */
function quitCounts() { return !G.range && !G.arcade && !G.daily && !G.tut && (G.clock || 0) > 120 && G.result == null; }
function quitPenalty() {
  if (!quitCounts() || G.settled) return;
  G.settled = true;
  if (typeof warQuit === 'function') warQuit(G.level); else SAVE.lib = Math.max(0, (SAVE.lib || 0) - 3);
  SAVE.kills += G.kills; SAVE.deaths += G.deaths;
  saveGame();
  communityRecord('quit');
}
/* ---------- pause: a ship-terminal overlay over the dimmed mission (styles in pause.css) ----------
   Header (PAUSED, planet / mission / difficulty, destroyer clock, samples, reinforcements), OPERATION STATUS
   (the HUD's objective cards, equipped stratagems with codes and readiness, combat record) and RESUME /
   RESTART / ABANDON on the left, SETTINGS on the right, key hints in the footer. Esc resumes (11-main), the
   gamepad goes through menuPad (12-controls); the keydown listener below adds H, G, K, M and arrow / WASD
   focus moves (pauseNav). Columns that scroll fade at the foot (pauseFade). */
const PZ_CAT = { strike: 'Strike', defense: 'Defense', weapon: 'Support weapon', pack: 'Backpack', supply: 'Supply', extract: 'Extraction', bonus: 'Uplink reward' };
/* the HUD objective cards (#objectives .oc) as terminal rows, so the pause lists exactly what the HUD shows;
   the Major Order, hazard and time of day go in a strip of tiles under them */
function pauseObjHtml() {
  let h = '', c = '';
  for (const el of $('objectives')?.children || []) {
    const q = s => el.querySelector(':scope > ' + s), cls = el.className.replace(/\boc\b/, '').trim(), cnt = q('b'), sub = q('small'), bar = el.querySelector(':scope > q > u');
    if (!sub && q('span')?.textContent === 'SAMPLES') continue; // carried samples are in the header and the combat record
    const row = '<div class="t-kv pz-o ' + cls + '"><i class="pz-oi">' + (q('svg')?.outerHTML || '') + '</i>' +
      '<span>' + TERM.esc(q('span')?.textContent || '') + (/\bopt\b/.test(cls) ? '<em class="t-badge">OPT</em>' : '') + (sub ? '<small>' + sub.innerHTML + '</small>' : '') + '</span>' +
      '<b>' + (cnt ? cnt.innerHTML : '') + '</b>' + (bar ? '<q><u style="width:' + bar.style.width + '"></u></q>' : '') + '</div>';
    if (/\b(mo|hz|env)\b/.test(cls)) c += row; else h += row;
  }
  return (h || '<div class="t-empty">No active objectives</div>') + (c ? '<div class="pz-conds">' + c + '</div>' : '');
}
/* one equipped stratagem: icon, name over its code, READY / cooldown / JAMMED / SPENT over the uses left */
function pauseStratRow(c) {
  const cd = (G.cd && G.cd[c.id]) || 0, col = (CAT[c.cat] || CAT.supply)[0];
  const n = c.falcon ? (G.falcon?.uses?.[c.id] || 0) : c.bonus ? ((G.bonus || {})[c.id] || 0) : c.uses ? usesLeft(c) : null;
  const ready = callinReady(c);
  let st = 'READY', k = 'ok';
  if (c.kind === 'extract') { st = G.phase !== 'exfil' ? 'STANDBY' : ready ? 'READY' : 'AT THE PAD'; k = ready ? 'ok' : 'off'; }
  else if (jammed()) { st = 'JAMMED'; k = 'bad'; }
  else if (cd > 0) { st = fmtTime(cd + 0.99); k = 'cd'; }
  else if (n === 0) { st = 'SPENT'; k = 'off'; }
  else if (!ready) { st = 'WAIT'; k = 'off'; }
  const left = n != null ? n + (c.falcon ? '/' + falconMax(c) : '') + ' left' : PZ_CAT[c.cat] || c.cat;
  return '<div class="t-row pz-sr ' + k + '" style="--c:' + col + '"><span class="t-ico"><svg viewBox="0 0 48 48">' + (ICON[c.icon] || '') + '</svg></span>' +
    '<b class="pz-sn">' + c.name + '</b>' + TERM.code(c.code) + '<span class="pz-ss">' + st + '<small>' + left + '</small></span></div>';
}
function pauseHtml() {
  const w = G.world, di = G.diffIdx, lim = missionLimit(), left = Math.max(0, lim - (G.clock || 0)), late = G.departed || left < 180;
  const fac = typeof facInfo === 'function' ? facInfo(w.faction) : null, range = !!G.range;
  const mode = range ? 'Training range' : G.tut ? 'Training' : G.arcade ? (G.arcade.duo ? 'Local co-op' : 'Extraction defense') : G.daily ? 'Daily Op · mission ' + G.level : 'Mission ' + G.level;
  const lives = G.departed ? 'OFF' : G.lives == null ? '—' : String(G.lives).padStart(2, '0');
  const next = !G.elite && !G.arcade && !G.departed && !G.tut && G.lives != null && G.lives < G.maxLives ? '+1 in ' + fmtTime(Math.ceil(reinforceTime() - (G.reinfT || 0))) : '';
  const smp = TERM.glyph('sample-c') + G.carried.c + (G.carried.r ? ' ' + TERM.glyph('sample-r') + G.carried.r : '');
  const acc = G.shots ? Math.round(G.hits / G.shots * 100) + '%' : '—', ready = G.active.filter(c => callinReady(c)).length;
  const hint = (k, label, attrs, cls) => '<button class="t-hint' + (cls ? ' ' + cls : '') + '" ' + attrs + '>' + TERM.kc(k) + '<span>' + label + '</span></button>';
  const dup = kv => kv.replace('"t-kv"', '"t-kv dup"'); // also in the header telemetry: only shown when the header hides it (narrow windows)
  const row = (title, sub, btn) => '<div class="sys-row"><div class="sys-l"><b>' + title + '</b><small>' + sub + '</small></div>' + btn + '</div>';
  return '<div id="pauseTerm" role="dialog" aria-modal="true" aria-labelledby="pzTitle">' +
    '<main class="t-body pz-body"><div class="t-view"><div class="t-cols">' +
      '<section class="t-col pz-ops"><div class="t-scroll">' +
        '<h2 class="pz-h">Operation status<em>' + (G.phase === 'obj' ? 'Phase · objectives' : G.result === 'win' ? 'Extracted' : 'Phase · extraction') + '</em></h2>' +
        '<div class="t-panel pz-objs">' + pauseObjHtml() + '</div>' +
        TERM.div('Equipped stratagems', ready + ' / ' + G.active.length + ' ready') + '<div class="pz-strats">' + G.active.map(pauseStratRow).join('') + '</div>' +
        TERM.div('Combat record', fmtTime(G.clock || 0) + ' on the ground') + '<div class="t-panel flat t-kvs cols pz-rec">' +
          TERM.kv('Kills', String(G.kills).padStart(3, '0')) + TERM.kv('Accuracy', acc) + TERM.kv('Stratagems', String(G.stratUsed || 0).padStart(2, '0')) + TERM.kv('Deaths', String(G.deaths || 0).padStart(2, '0'), G.deaths ? 'down' : '') +
          dup(TERM.kv('Reinforcements', lives + (next ? '<small>' + next + '</small>' : ''))) + dup(TERM.kv('Samples', smp)) +
        '</div>' +
      '</div><div class="pz-cmd">' +
        TERM.btn('Resume mission', { kind: 'amber pz-go', wide: true, id: 'resumeBtn', key: 'Escape' }) + // not .big: style.css's button.big would restyle it
        '<div class="t-cta">' + TERM.btn(range ? 'Reset practice' : 'Restart mission', { kind: 'slate', id: 'restartMis' }) + TERM.btn(range ? 'Return to briefing' : 'Abandon mission', { kind: 'red', id: 'quitBtn' }) + '</div>' +
      '</div></section>' +
      '<section class="t-col pz-set"><div class="t-scroll">' +
        '<h2 class="pz-h">Settings<em>Saved as you go</em></h2>' +
        TERM.div('Audio') + '<div class="t-panel pz-audio"><div class="pz-opt"><span>Sound</span><span class="seg"><button id="sOn" class="' + (SAVE.sound ? 'on' : '') + '">On</button><button id="sOff" class="' + (SAVE.sound ? '' : 'on') + '">Off</button></span></div>' + volHtml() + '</div>' +
        TERM.div('Display & input') + '<div class="t-panel pz-sys">' +
          row('Graphics', 'Quality preset, effects, resolution, frame rate', TERM.btn('Graphics', { kind: 'slate', id: 'graphicsBtn' })) +
          row('Controls &amp; HUD', 'Rebind keys, hold or toggle, HUD layout', TERM.btn('Controls', { kind: 'slate', id: 'controlsBtn' })) + '</div>' +
        TERM.div('Accessibility') + '<div class="t-panel pz-acc">' + accessHtml() + '</div>' +
        '<details class="pz-fold"><summary>Field controls<em>Reference</em></summary>' + controlsHtml() + '</details>' +
      '</div></section>' +
    '</div></div></main>' +
    // the header comes after the body in the DOM (grid areas place it on top) so Tab reaches Resume first
    '<header class="t-head pz-head"><div class="t-id">' +
      '<div class="t-title"><span class="t-emb">' + TERM.emblem() + '</span><h1 id="pzTitle">Paused</h1><span class="pz-hold"><i></i>Mission clock held</span></div>' +
      '<div class="pz-sub"><b>' + w.name + '</b><span>' + mode + '</span><span class="pz-diff" data-d="' + di + '">' + DIFFS[di].name + '</span>' +
        '<em>' + w.pal.name + (fac ? ' · <i style="color:' + fac.col + '">' + fac.short + '</i>' : '') + '</em></div>' +
    '</div><div class="t-tele pz-tele">' +
      '<div class="pz-tm" data-tip="Samples you carry. Extract to bank them."><small>Samples</small><b>' + smp + '</b></div>' +
      '<div class="pz-tm" data-tip="Reinforcements left' + (next ? ' · ' + next : '') + '"><small>Reinforcements</small><b>' + lives + '</b></div>' +
      '<div class="t-rank pz-clock' + (late ? ' late' : '') + '" data-tip="The destroyer leaves orbit when this runs out: no more stratagems, and a death ends the mission."><b>' + (G.departed ? 'GONE' : fmtTime(Math.ceil(left))) + '</b><small>' + (G.departed ? 'Destroyer left orbit' : 'Destroyer in orbit') + '</small><i><u style="width:' + (G.departed ? 0 : left / lim * 100).toFixed(1) + '%"></u></i></div>' +
    '</div></header>' +
    '<footer class="t-foot pz-foot"><div>' + hint('Escape', 'Resume', 'data-pk="Escape"') + hint('H', 'How to play', 'id="howBtn"') + hint('G', 'Graphics', 'data-pk="KeyG"') + hint('K', 'Controls', 'data-pk="KeyK"') + hint('M', SAVE.sound ? 'Mute' : 'Unmute', 'data-pk="KeyM" id="pzMute"') + '</div>' +
      '<div class="pz-x"><button class="t-hint" data-pk="ArrowDown">' + TERM.kc('ArrowUp') + TERM.kc('ArrowDown') + '<span>Move</span></button>' + hint('Enter', 'Select', 'data-pk="Enter"') + '</div></footer>' +
  '</div>';
}
function pauseSound(on) {
  SAVE.sound = on; saveGame(); AU.init(); if (on) AU.play('beep', 3);
  $('sOn')?.classList.toggle('on', on); $('sOff')?.classList.toggle('on', !on);
  const m = $('pzMute')?.querySelector('span'); if (m) m.textContent = on ? 'Mute' : 'Unmute';
}
/* arrows move focus to the nearest control in that direction (sliders keep ◀ ▶), like the ship terminal */
function pauseNav(dx, dy) {
  const items = [...document.querySelectorAll('#pauseTerm .t-body [data-nav]:not([disabled])')].filter(e => e.getClientRects().length);
  const cur = items.includes(document.activeElement) ? document.activeElement : null, go = e => { e.focus({ preventScroll: true }); e.scrollIntoView({ block: 'nearest' }); };
  if (!cur) { if (items.length) go($('resumeBtn') || items[0]); return; }
  const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
  let best = null, bs = Infinity;
  for (const e of items) {
    if (e === cur) continue;
    const r = e.getBoundingClientRect(), along = dx ? (r.left + r.width / 2 - ax) * dx : (r.top + r.height / 2 - ay) * dy;
    if (along <= 2) continue;
    const across = dx ? Math.abs(r.top + r.height / 2 - ay) : Math.abs(r.left + r.width / 2 - ax);
    const overlap = dx ? r.bottom > a.top + 2 && r.top < a.bottom - 2 : r.right > a.left + 2 && r.left < a.right - 2;
    const s = along + across * (overlap ? 0.3 : 2.5);
    if (s < bs) { bs = s; best = e; }
  }
  if (best) { go(best); AU.init(); AU.play('beep', 0); }
}
const PAUSE_KEYS = {
  Escape: () => resumeGame(), KeyH: () => $('howBtn')?.click(), KeyG: () => $('graphicsBtn')?.click(), KeyK: () => $('controlsBtn')?.click(), KeyM: () => pauseSound(!SAVE.sound),
  ArrowUp: () => pauseNav(0, -1), ArrowDown: () => pauseNav(0, 1), ArrowLeft: () => pauseNav(-1, 0), ArrowRight: () => pauseNav(1, 0),
  KeyW: () => pauseNav(0, -1), KeyS: () => pauseNav(0, 1), KeyA: () => pauseNav(-1, 0), KeyD: () => pauseNav(1, 0), // WASD like the ship terminal
  Enter: () => { const f = document.activeElement; if (f && f.matches('#pauseTerm .t-body [data-nav]')) f.click(); else pauseNav(0, 1); },
};
/* pause keys (Esc itself resumes through 11-main): never while a dialog is open or a text field has focus */
addEventListener('keydown', e => {
  if (G.state !== 'pause' || !$('pauseTerm') || e.code === 'Escape' || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
  const t = e.target, k = e.code;
  if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || (t.tagName === 'INPUT' && t.type !== 'range' && t.type !== 'checkbox'))) return;
  if (t && t.type === 'range' && (k === 'ArrowLeft' || k === 'ArrowRight')) return; // the slider steps itself
  if ((k === 'Enter' || k === 'Space') && t && /^(BUTTON|SUMMARY|INPUT|A)$/.test(t.tagName)) return; // the browser presses it
  if (!PAUSE_KEYS[k] || e.repeat && !/^(Arrow|Key[WASD]$)/.test(k)) return;
  e.preventDefault(); PAUSE_KEYS[k]();
});
/* a column that scrolls fades out at its foot while more is below (short windows) */
function pauseFade(root) {
  for (const s of root.querySelectorAll('.t-scroll')) {
    const f = () => s.classList.toggle('more', s.scrollTop + s.clientHeight < s.scrollHeight - 4);
    s.onscroll = f; f();
  }
}
addEventListener('resize', () => { if (G.state === 'pause' && $('pauseTerm')) pauseFade($('pauseTerm')); });
function pauseGame() {
  if (G.state !== 'play') return;
  // A decided result must settle even if focus changes during the outro.
  if (G.result && !G.tut && !G.range) return endMission();
  if (G.arcade?.duo) Wing.clearHost();
  G.state = 'pause'; input.active = false; clearKeys(); closeMenu();
  MTIP.hide();
  const s = $('screen'); s.className = 'pz-bg'; s.innerHTML = pauseHtml(); s.scrollTop = 0;
  MTIP.prepare();
  const root = $('pauseTerm');
  for (const el of root.querySelectorAll('.seg button, .vol input, summary')) el.setAttribute('data-nav', '');
  root.onclick = e => { const t = e.target.closest('[data-pk]'); if (t) { AU.init(); PAUSE_KEYS[t.dataset.pk](); } };
  GUIDE.bind();
  $('resumeBtn').onclick = resumeGame;
  $('sOn').onclick = () => pauseSound(true);
  $('sOff').onclick = () => pauseSound(false);
  bindVol(); bindAccess();
  root.querySelector('.pz-fold').ontoggle = () => pauseFade(root);
  pauseFade(root);
  if (G.range) {
    $('restartMis').onclick = () => startRange(G.range.lane);
    $('quitBtn').onclick = leaveRange;
    return;
  }
  // restarting and abandoning need a second click within 3 s; after 2 minutes they count as a loss (quitCounts)
  const arm = (b, idle, sure) => {
    if (b.armT) { clearTimeout(b.armT); b.armT = 0; return true; }
    const lab = b.querySelector('b');
    b.armT = setTimeout(() => { b.armT = 0; lab.textContent = idle; b.classList.remove('armed'); b.querySelector('small')?.remove(); }, 3000);
    lab.textContent = sure; b.classList.add('armed');
    if (quitCounts()) b.insertAdjacentHTML('beforeend', '<small>Counts as a loss</small>');
    AU.play('err'); return false;
  };
  $('restartMis').onclick = e => {
    AU.init(); if (!arm(e.currentTarget, 'Restart mission', 'Confirm restart')) return;
    if (G.arcade) return Arcade.restart(); quitPenalty(); eliteNext = !!G.elite; G.state = 'menu'; deploy(); // same planet, fresh drop, same loadout
  };
  $('quitBtn').onclick = e => {
    AU.init(); if (!arm(e.currentTarget, 'Abandon mission', 'Confirm abandon')) return;
    if (G.arcade) return Arcade.exit(); quitPenalty();
    G.state = 'menu'; startMission(missionLevel()); G.started = false; $('hud').classList.add('hidden'); showStart();
  };
}
/* volume sliders (pause screen): master, effects, music; saved when you let go */
const VOL_ROWS = [['vol', 'Volume', 1], ['sfxVol', 'Effects', 1], ['musVol', 'Music', 0.8]];
function volHtml() {
  return '<div class="vols">' + VOL_ROWS.map(([k, label, def]) => { const v = Math.round((SAVE[k] == null ? def : SAVE[k]) * 100);
    return '<label class="vol">' + label + '<input type="range" min="0" max="100" step="5" data-vol="' + k + '" value="' + v + '"><b>' + v + '%</b></label>'; }).join('') + '</div>';
}
function bindVol() {
  for (const el of document.querySelectorAll('[data-vol]')) {
    el.oninput = () => { SAVE[el.dataset.vol] = el.value / 100; el.nextElementSibling.textContent = el.value + '%'; AU.applyVol(); };
    el.onchange = () => { saveGame(); AU.init(); AU.play(el.dataset.vol === 'musVol' ? 'beep' : 'shot'); };
  }
}
pauseGame.refresh = () => { G.state = 'play'; pauseGame(); };
function resumeGame() { hideScreen(); G.state = 'play'; input.active = true; AU.init(); aqReset(false); }
/* ---------- results: the after-action report as a full-screen ship terminal (styles in result.css) ----------
   The same frame as the pause screen: a header (MISSION COMPLETE / FAILED, planet / mission / difficulty, sample
   bank, sector, veteran rank), the MISSION LEDGER on the left (rows count up one by one with a tick: the value,
   then the reward; the total lands last) and the ASSESSMENT on the right (medal, liberation bars that slide from
   the old value, Major Order and operation cards, the debrief line) over the continue button, key hints in the
   footer. Enter, Space or a click continue after 0.6 s (a pad's A through menuPad, which finds #againBtn focused);
   Esc or a pad's B finish the count at once (showResult.skip). A second render supersedes the first one's timers. */
function showResult(win) {
  G.state = 'over'; input.active = false; clearKeys();
  if (showResult.stop) showResult.stop();
  const w = G.world, di = G.diffIdx, rec = G.receipt || {}, x = rec.xp || { base: 0, kills: 0, medal: 0, scale: 1 }, esc = TERM.esc;
  const acc = G.shots ? Math.min(100, Math.round(G.hits / G.shots * 100)) : 0, medal = G.medal || '', earn = G.earn || { c: 0, r: 0, mult: 1 };
  const XP = n => '+' + Math.round(n) + ' XP', nests = (w.nests || []).length, gold = (8 + nests) * 60, silver = (12 + nests) * 60;
  const pills = (c, r) => '<span class="rs-smp">' + (c || !r ? TERM.glyph('sample-c') + '<span>+' + c + '</span>' : '') + (r ? TERM.glyph('sample-r') + '<span>+' + r + '</span>' : '') + '</span>';
  const opPay = G.opRes && G.opRes.done && G.opRes.pay; // an operation's end bonus is paid after the mission's own sums
  const lostS = (G.samples || 0) - (G.salvage || 0), sec = G.libDone ? (SAVE.sector || 2) - 1 : (SAVE.sector || 1);
  const quiet = (G.quietObjectives || 0) + Number(G.quietOptional || 0), banked = (rec.total || 0) + (opPay ? opPay.c + opPay.r : 0);
  // the ledger: each row counts its value (v) and then its reward (x) up; vt / xh are static text
  const rows = [
    { k: win ? 'Extraction' : 'Mission', sub: win ? 'Shuttle boarded' : 'Deployment credit', vt: win ? 'Complete' : 'Failed', vc: win ? 'up' : 'down', x: x.base },
    { k: 'Kills', sub: acc + '% accuracy · ' + (G.stratUsed || 0) + ' stratagems', v: G.kills, x: x.kills },
    { k: 'Deaths', sub: G.ffDeaths ? 'Own fire · ' + G.ffDeaths : G.deaths ? 'Reinforced ' + G.deaths + '×' : 'No reinforcements used', v: G.deaths, vc: G.deaths ? 'down' : '' },
    win ? { k: 'Samples extracted', sub: (rec.lostC || 0) + ' common · ' + (rec.lostR || 0) + ' rare × ' + earn.mult + ' pay', v: earn.c + earn.r, xh: pills(earn.c, earn.r), smp: 1 }
      : { k: 'Samples lost', sub: 'Half of ' + (rec.lostC || 0) + ' common salvaged · ' + (rec.lostR || 0) + ' rare lost', v: lostS, vc: lostS ? 'down' : '', xh: G.salvage ? pills(G.salvage, 0) : null, smp: 1 },
    ...outRows().map(r => ({ k: r[0], sub: 'Of ' + w.outposts.length + ' installation' + (w.outposts.length > 1 ? 's' : '') + ' on the planet', v: r[1], x: outXp() || null })),
    ...poiRows().map(r => ({ k: 'Points of interest', sub: r[0] + ' · ' + w.pois.length + ' on the planet', v: r[1] })),
    { k: 'Mission time', sub: win && !G.daily ? 'Gold under ' + fmtTime(gold) + ' with no deaths' : 'Destroyer window ' + fmtTime(missionLimit()), v: Math.round(G.clock || 0), time: 1, x: x.medal || null },
    { k: 'Difficulty', sub: DIFFS[di].name + ((G.mods || []).length ? ' · ' + G.mods.map(id => modById(id) ? modById(id).name : id).join(', ') : ''), xh: '×' + x.scale, cls: 'mult' },
    { k: 'Stealth bonus', sub: 'Quiet objectives ' + quiet + ' · silent kills ' + (G.takedowns || 0) + ' · calls stopped ' + (G.interruptions || 0), x: G.stealthXP || 0, tip: 'Quiet objectives, silent kills and stopped calls. Not scaled by difficulty.' },
    ...(opPay ? [{ k: 'Operation bonus', sub: 'Grade ' + opPay.grade + ' · +' + opPay.c + ' common, +' + opPay.r + ' rare', x: opPay.xp }] : []),
    { k: 'Total', sub: G.rankUp ? 'Rank up · rank ' + G.rankUp : 'Rank ' + vetRank(), v: banked, pre: TERM.glyph('sample-c'), plus: 1, x: G.xpGain || 0, cls: 'total', vc: 'up' },
  ];
  const rowHtml = (r, i) => '<div class="rs-row' + (r.cls ? ' ' + r.cls : '') + (r.v == null && !r.vt ? ' nv' : '') + '" id="rr' + i + '"' + (r.tip ? ' data-tip="' + esc(r.tip) + '"' : '') + '>' +
    '<span class="rs-k">' + r.k + (r.sub ? '<small>' + r.sub + '</small>' : '') + '</span>' +
    '<b class="rs-v' + (r.vc ? ' ' + r.vc : '') + '">' + (r.pre || '') + '<span class="n">' + (r.vt || (r.v == null ? '' : '–')) + '</span></b>' +
    '<em class="rs-x">' + (r.xh != null ? r.xh : r.x != null ? '<span class="n">–</span>' : '<i class="nil">—</i>') + '</em></div>';
  const n0 = rows.findIndex(r => r.cls === 'mult'); // difficulty, stealth, operation bonus and the total sit under the rule
  const perk = G.rankUp && VET_PERKS.find(p => p.r === G.rankUp);
  const ledger = '<div class="t-panel rs-ledger"><div class="rs-lh"><span>Entry</span><span>Value</span><span>Reward</span></div>' +
    '<div class="rs-rows">' + rows.slice(0, n0).map((r, i) => rowHtml(r, i)).join('') + '</div>' +
    '<div class="rs-sum">' + rows.slice(n0).map((r, i) => rowHtml(r, n0 + i)).join('') + '</div></div>' +
    (perk ? '<div class="rs-perk" id="rsPerk"><b>Rank ' + G.rankUp + '</b> perk unlocked · ' + perk.text + '</div>' : '') +
    receiptHtml(win);
  // the medal frame: the medal drops in when the count ends; a loss shows the cause instead, a Daily Op its score
  const tiers = '<ul class="rs-tiers">' + [['gold', '0 KIA · under ' + fmtTime(gold)], ['silver', '≤2 KIA · under ' + fmtTime(silver)], ['bronze', 'Any extraction']]
    .map(t => '<li class="' + t[0] + '" data-m="' + t[0] + '"><i></i><b>' + t[0] + '</b><span>' + t[1] + '</span></li>').join('') + '</ul>';
  const why = (k, v, c) => v ? '<div class="t-kv"><span>' + k + '</span><b' + (c ? ' class="' + c + '"' : '') + '>' + v + '</b></div>' : '';
  const medalBox = !win
    ? '<section class="rs-medal t-brk fail"><div id="medal"><div class="rs-fail"><i>✕</i><span>No medal<small>Mission failed</small></span></div></div>' +
      '<div class="rs-why">' + why('Cause', G.failWhy || 'Extraction failed', 'down') + why('Last hit', G.lastCause) + why('Salvaged', G.salvage ? G.salvage + ' common' : 'Nothing', G.salvage ? 'up' : '') + (G.dayScore ? why('Daily score', G.dayScore.score + (G.dayScore.best ? ' · best' : '')) : '') + '</div></section>'
    : G.daily ? '<section class="rs-medal t-brk"><div id="medal"><div class="rs-daily"><b>' + (G.dayScore ? G.dayScore.score : 0) + '</b><span>Daily score<small>' + (G.dayScore && G.dayScore.best ? 'Best today' : 'Today’s best stands') + '</small></span></div></div>' +
      '<div class="rs-why">' + why('Pay', '×' + earn.mult) + why('Kills', String(G.kills)) + why('Time', fmtTime(G.clock || 0)) + '</div></section>'
    : '<section class="rs-medal t-brk" id="rsMedal"><div id="medal"><div class="rs-await"><i></i><span>Assessing<small>Mission rating</small></span></div></div>' + tiers + '</section>';
  const libFrom = G.libDone ? clamp(100 - (G.libGain || 0), 0, 100) : clamp((SAVE.lib || 0) - (G.libGain || 0), 0, 100), libTo = G.libDone ? 100 : (SAVE.lib || 0);
  const o = SAVE.order;
  const mo = G.orderDone ? '<div class="t-panel rs-card mo done"><div class="rs-card-h"><span>Major order</span><b class="up">Complete ✔</b></div><p>' + G.orderDone.text + '</p><div class="rs-card-f">' + resTicks(1, 1, 20) + pills(G.orderDone.reward.c, G.orderDone.reward.r) + '</div></div>'
    : o && ORDER_TYPES.some(t => t.k === o.k) ? '<div class="t-panel rs-card mo"><div class="rs-card-h"><span>Major order ' + (o.n || 1) + '</span>' + (G.ord ? '<b class="up">+' + G.ord + '</b>' : '<b class="nil">No progress</b>') + '</div><p>' + orderText(o) + '</p>' +
      '<div class="rs-card-f">' + resTicks((o.prog - (G.ord || 0)) / o.goal, o.prog / o.goal, 20) + '<b>' + o.prog + ' / ' + o.goal + '</b><em>Reward</em>' + pills(o.reward.c, o.reward.r) + '</div></div>' : '';
  const line = typeof storyDebrief === 'function' ? storyDebrief(win) || '' : '', q = /^([^:"]{2,30}):\s*"?([\s\S]*?)"?$/.exec(line);
  const intel = line ? '<figure class="rs-intel"><figcaption>Debrief' + (q ? ' · ' + q[1] : '') + '</figcaption><blockquote>' + (q ? q[2] : line) + '</blockquote></figure>' : '';
  const progress = (G.daily ? '' : TERM.div('Liberation', 'Sector ' + sec) + (typeof warResHtml === 'function' ? warResHtml() : '') +
      resLibBar({ id: 'libFill', k: 'Sector ' + sec, sub: 'Sector liberation', from: libFrom, to: libTo, gain: G.libGain || 0, ev: G.libDone ? ['<small class="up">✔ Sector liberated</small>'] : [] })) +
    (mo || G.opRes ? TERM.div('Orders') + mo + opResHtml() : ''); // 06e: operation progress or summary
  // header: the bank after this mission, and the rank as it was before (it moves when the total lands)
  const s = SAVE.samples, rk = rankOf(SAVE.xp || 0), rk0 = rankOf(Math.max(0, (SAVE.xp || 0) - (G.xpGain || 0)));
  const rkFrac = r => r.rank >= VET_MAX ? 1 : r.into / Math.max(1, r.need), rkName = r => (SAVE.prestige ? 'P' + SAVE.prestige + ' · ' : '') + 'Rank ' + r.rank;
  const rkSub = r => r.rank >= VET_MAX ? 'Max rank' : Math.round(rkFrac(r) * 100) + '% to next';
  const fac = typeof facInfo === 'function' ? facInfo(w.faction) : null;
  const mode = G.daily ? 'Daily op · mission ' + G.level : 'Mission ' + G.level;
  const hint = (k, label, attrs, cls) => '<button class="t-hint' + (cls ? ' ' + cls : '') + '" type="button" ' + attrs + '>' + TERM.kc(k) + '<span>' + label + '</span></button>';
  const label = G.daily ? 'Daily briefing' : (opAgainText() || (win ? 'Mission ' + SAVE.level + ' briefing' : 'Back to briefing'));
  MTIP.hide();
  const screen = $('screen');
  screen.className = 'term-bg rs-bg';
  screen.innerHTML = '<div id="resTerm" class="' + (win ? 'win' : 'lose') + (G.daily ? ' is-daily' : '') + '" role="dialog" aria-modal="true" aria-labelledby="rsTitle">' +
    '<main class="t-body rs-body"><div class="t-view"><div class="t-cols">' +
      '<section class="t-col rs-left"><h2 class="rs-h2">Mission ledger<em>M' + String(G.level).padStart(2, '0') + ' · ' + fmtTime(G.clock || 0) + ' on the ground</em></h2>' +
        '<div class="t-scroll">' + ledger + '</div></section>' +
      '<section class="t-col rs-right"><h2 class="rs-h2">Assessment<em>' + (G.daily ? 'Daily op · no campaign progress' : G.libDone ? 'Sector ' + sec + ' liberated' : 'Sector ' + sec + ' · ' + (SAVE.lib || 0) + '% liberated') + '</em></h2>' +
        '<div class="t-scroll">' + medalBox + progress + intel + '</div>' +
        '<div class="rs-cmd">' + TERM.btn(label, { kind: 'amber rs-go', wide: true, id: 'againBtn', key: 'Enter' }) + '</div></section>' +
    '</div></div></main>' +
    '<header class="t-head rs-head"><div class="t-id">' +
      '<div class="t-title"><span class="t-emb">' + TERM.emblem() + '</span><h1 class="rs-h" id="rsTitle">' + (win ? 'Mission complete' : 'Mission failed') + '</h1>' +
        '<span class="rs-chip"><i></i>' + (G.daily ? 'Daily op report' : 'After-action report') + '</span></div>' +
      '<div class="rs-sub"><b>' + w.name + '</b><span>' + mode + '</span><span class="rs-diff" data-d="' + di + '">' + DIFFS[di].name + '</span>' +
        (G.opRes ? '<span class="rs-op">Operation ' + G.opRes.name + '</span>' : '') +
        '<em>' + w.pal.name + (fac ? ' · <i style="color:' + fac.col + '">' + fac.short + '</i>' : '') + '</em></div>' +
    '</div><div class="t-tele rs-tele">' +
      '<div class="rs-tm" id="rsBank" data-tip="Sample bank after this mission"><small>Sample bank' + (banked > 0 ? '<em>+' + banked + '</em>' : '') + '</small><b>' + TERM.glyph('sample-c') + s.c + ' ' + TERM.glyph('sample-r') + s.r + '</b></div>' +
      (G.daily ? '' : '<div class="rs-tm" data-tip="Sector liberation: every planet at 100% frees the sector"><small>Sector ' + (SAVE.sector || 1) + '</small><b>' + (SAVE.lib || 0) + '%</b></div>') +
      '<div class="t-rank rs-rank" id="rsRank" data-tip="' + esc('Veteran rank · ' + (rk.rank >= VET_MAX ? 'max' : rk.into + ' / ' + rk.need + ' XP') + (perk ? '\nRank ' + G.rankUp + ': ' + perk.text : '')) + '">' +
        '<b>' + rkName(rk0) + '</b><small>' + rkSub(rk0) + '</small><i><u style="width:' + Math.round(rkFrac(rk0) * 100) + '%"></u></i></div>' +
    '</div></header>' +
    '<footer class="t-foot rs-foot"><div>' + hint('Enter', 'Continue', 'data-rk="go"') + hint('Escape', 'Skip report', 'data-rk="skip" id="rsSkip"', 'rs-skip') + '</div>' +
      '<div><span class="rs-saved"><i></i>Report filed · progress saved</span></div></footer></div>';
  screen.scrollTop = 0; MTIP.prepare();
  const root = $('resTerm'), button = $('againBtn'), live = () => button.isConnected;
  pauseFade(root); // a column that scrolls fades at its foot (short windows)
  // the count: steps run on timers; skip() runs the rest at once, without the per-row ticks
  const steps = [], timers = [];
  let fast = false, done = false, ready = false, gone = false;
  const at = (t, fn) => steps.push({ t, fn });
  const run = s => { if (s.ran || !live()) return; s.ran = true; s.fn(); };
  const count = (el, to, fmt) => { // eased count-up over 0.4 s
    if (fast || !el) { if (el) el.textContent = fmt(to); return; }
    const t0 = performance.now(), step = now => { const f = Math.min(1, (now - t0) / 400), e = 1 - (1 - f) ** 3; el.textContent = fmt(f < 1 ? Math.round(to * e) : to); if (f < 1 && el.isConnected && !fast) requestAnimationFrame(step); else el.textContent = fmt(to); };
    requestAnimationFrame(step);
  };
  const follow = el => { // keep the row being counted in view when the ledger scrolls (short windows)
    const sc = el.closest('.t-scroll'); if (!sc || sc.scrollHeight <= sc.clientHeight) return;
    const r = el.getBoundingClientRect(), b = sc.getBoundingClientRect();
    if (r.bottom > b.bottom - 4) sc.scrollTo({ top: sc.scrollTop + r.bottom - b.bottom + 12, behavior: fast || TERM.reduced() ? 'auto' : 'smooth' });
  };
  const STEP = 330, T0 = 300;
  rows.forEach((r, i) => at(T0 + i * STEP, () => { // count each row up in turn
    const el = $('rr' + i); if (!el) return;
    el.classList.add('in'); if (!fast) { AU.play('tick'); follow(el); }
    if (r.smp) $('rsBank')?.classList.add('pop');
    if (r.cls === 'total') {
      const k = $('rsRank');
      if (k) { k.querySelector('b').textContent = rkName(rk); k.querySelector('small').innerHTML = (G.rankUp ? '<span class="rs-ru">Rank up</span> · ' : '') + rkSub(rk); k.querySelector('u').style.width = Math.round(rkFrac(rk) * 100) + '%'; if (G.rankUp) k.classList.add('pop', 'up'); }
      $('rsPerk')?.classList.add('in');
    }
    if (r.v != null && !r.vt) count(el.querySelector('.rs-v .n'), r.v, n => r.time ? fmtTime(n) : (r.plus ? '+' : '') + n);
    count(el.querySelector('.rs-x .n'), r.x || 0, XP);
  }));
  const tEnd = T0 + rows.length * STEP;
  if (typeof warResAnim === 'function') at(T0 + 500, () => warResAnim(0)); // the planet bar slides to its new value, then the sector bar
  at(T0 + 1100, () => { const f = $('libFill'); if (f) { f.style.width = libTo + '%'; resLibCount(f); } });
  at(T0 + 1700, () => { for (const t of root.querySelectorAll('.rs-ticks')) t.classList.add('go'); });
  if (medal) at(tEnd + 200, () => {
    const m = $('medal'); if (!m) return;
    m.innerHTML = '<div class="medal ' + medal + '"><i></i><span><em>Mission medal</em>' + medal.toUpperCase() + (G.medalNew ? '<small>NEW BEST</small>' : '<small>Mission ' + G.level + ' · best ' + (SAVE.medals[G.level] || medal) + '</small>') + '</span></div>';
    const box = $('rsMedal'); if (box) { box.classList.add('got', medal); box.querySelector('[data-m="' + medal + '"]')?.classList.add('on'); }
    AU.play('done');
  });
  const finish = () => { done = true; $('rsSkip')?.classList.add('done'); root.classList.add('done'); pauseFade(root); };
  at(tEnd + 260, finish);
  for (const s of steps) timers.push(setTimeout(() => run(s), s.t));
  const skip = () => { // Esc / B: the whole report at once
    if (done || gone || !live()) return false;
    fast = true; root.classList.add('fast');
    for (const s of steps.slice().sort((a, b) => a.t - b.t)) run(s);
    const last = $('rr' + (rows.length - 1)); if (last) follow(last);
    AU.play(medal ? 'done' : 'tick');
    return true;
  };
  const go = () => { if (gone) return; gone = true; stop(); startMission(missionLevel()); G.started = false; $('hud').classList.add('hidden'); showStart(); };
  const onKey = e => {
    if (G.state !== 'over' || !live() || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    if (e.code === 'Escape') { e.preventDefault(); skip(); }
    else if ((e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') && ready) { e.preventDefault(); go(); }
  };
  const stop = () => { for (const t of timers) clearTimeout(t); removeEventListener('keydown', onKey); if (showResult.stop === stop) showResult.stop = showResult.skip = null; };
  showResult.stop = stop; showResult.skip = skip;
  addEventListener('keydown', onKey);
  timers.push(setTimeout(() => { // a held key from the fight doesn't skip the screen; then the button takes focus, so a pad's A presses it (menuPad)
    if (gone || !live()) return;
    ready = true;
    const a = document.activeElement; if (!a || a === document.body || !a.isConnected) button.focus({ preventScroll: true });
  }, 600));
  button.onclick = go;
  const foot = root.querySelector('.rs-foot');
  foot.onmousedown = e => { if (e.target.closest('.t-hint')) e.preventDefault(); }; // hints never take focus from the button
  foot.onclick = e => { const t = e.target.closest('[data-rk]'); if (!t) return; AU.init(); if (t.dataset.rk === 'go') go(); else skip(); };
}
addEventListener('resize', () => { if (G.state === 'over' && $('resTerm')) pauseFade($('resTerm')); });
/* results: a segmented liberation bar that slides from the old value to the new one (the fill keeps its id: libFill, warFill) */
function resLibBar(o) {
  const d = Math.round(o.to - o.from), k = d > 0 ? 'gain' : d < 0 ? 'loss' : 'same';
  return '<div class="rs-lib ' + k + (o.cls ? ' ' + o.cls : '') + '"><div class="rs-lib-h"><span><small>' + o.sub + '</small>' + o.k + '</span><b class="' + (o.gain > 0 ? 'up' : o.gain < 0 ? 'down' : '') + '">' + (o.gain >= 0 ? '+' : '') + o.gain + '%</b></div>' +
    '<div class="rs-seg"><b style="width:' + o.from + '%"></b><i id="' + o.id + '" style="width:' + o.from + '%" data-from="' + o.from + '" data-to="' + o.to + '"></i></div>' +
    '<div class="rs-lib-f"><span>' + o.from + '% → <b class="rs-pct">' + o.from + '%</b></span>' + (o.ev && o.ev.length ? '<div class="rs-ev">' + o.ev.join('') + '</div>' : '') + '</div></div>';
}
/* counts a bar's percentage readout along with its slide */
function resLibCount(f) {
  const el = f && f.closest('.rs-lib') && f.closest('.rs-lib').querySelector('.rs-pct'); if (!el) return;
  const a = +f.dataset.from || 0, b = +f.dataset.to || 0, t0 = performance.now(), fast = !!f.closest('#resTerm.fast') || TERM.reduced();
  if (fast) { el.textContent = b + '%'; return; }
  const step = now => { const t = Math.min(1, (now - t0) / 1200), e = 1 - (1 - t) ** 3; el.textContent = Math.round(a + (b - a) * e) + '%'; if (t < 1 && el.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
/* a tick bar from an old fraction to a new one: kept segments white, gained ones green (they light up in turn once .go is set) */
function resTicks(from, to, n) {
  const a = Math.round(clamp(from, 0, 1) * n), b = Math.round(clamp(to, 0, 1) * n);
  let h = '<span class="t-ticks rs-ticks" aria-hidden="true">';
  for (let i = 0; i < n; i++) h += '<i class="' + (i < Math.min(a, b) ? 'on' : i < b ? 'up' : i < a ? 'down' : '') + '" style="--i:' + Math.max(0, i - Math.min(a, b)) + '"></i>';
  return h + '</span>';
}
/* ---------- war-table artwork (Dec 2026): metallic primary renders, armour plates, ship blueprints ---------- */
/* shared gradients for the weapon renders; ids are prefixed wa- and identical in every copy */
const WART_DEFS = '<defs><linearGradient id="wa-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9c3cd"/><stop offset=".42" stop-color="#5d6772"/><stop offset="1" stop-color="#1f252c"/></linearGradient>' +
  '<linearGradient id="wa-d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a525c"/><stop offset=".5" stop-color="#262b32"/><stop offset="1" stop-color="#121519"/></linearGradient>' +
  '<linearGradient id="wa-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6edf4"/><stop offset=".5" stop-color="#7d8894"/><stop offset="1" stop-color="#3a424b"/></linearGradient>' +
  '<linearGradient id="wa-y" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe680"/><stop offset="1" stop-color="#c99212"/></linearGradient></defs>';
const WART_VENTS = (x, y, n, gap) => { let s = ''; for (let i = 0; i < n; i++) s += '<rect x="' + (x + i * gap) + '" y="' + y + '" width="' + (gap * 0.55) + '" height="4" rx=".6" fill="#0b0d10"/>'; return s; };
const WART = {
  rifle: '<path d="M3 15l22-3h5v12l-6 2-19 4-2-2z" fill="url(#wa-d)"/><path d="M6 17l17-2.4v3L7 20z" fill="#0d1014" opacity=".6"/>' +
    '<rect x="28" y="11" width="41" height="13" rx="1.5" fill="url(#wa-s)"/><rect x="33" y="8" width="32" height="3" fill="#2a3038"/>' + WART_VENTS(34, 8.6, 10, 3.1).replace(/height="4"/g, 'height="1.6"') +
    '<rect x="39" y="3.5" width="18" height="5" rx="2" fill="url(#wa-d)"/><rect x="41" y="2.5" width="4" height="2" fill="#2a3038"/><circle cx="56.5" cy="6" r="1.7" fill="#4fc3ff"/><circle cx="56.5" cy="6" r=".7" fill="#e8f8ff"/>' +
    '<path d="M44 24h6.5l-3 10.5H41z" fill="url(#wa-d)"/><path d="M54 24h7.5l2.5 11-7.5 1.5z" fill="url(#wa-s)"/><path d="M55.5 27h5" stroke="#1a1f25" stroke-width=".8"/><path d="M56 30h5.6" stroke="#1a1f25" stroke-width=".8"/>' +
    '<rect x="69" y="12" width="30" height="10.5" rx="1" fill="url(#wa-d)"/>' + WART_VENTS(72, 15.2, 6, 4.4) +
    '<rect x="99" y="15" width="22" height="3.2" fill="url(#wa-b)"/><rect x="119" y="13.6" width="7" height="6" rx="1" fill="url(#wa-s)"/><path d="M121 14.5v4M123.4 14.5v4" stroke="#0b0d10" stroke-width=".9"/>' +
    '<rect x="30" y="21" width="9" height="1.6" fill="url(#wa-y)"/><path d="M28.5 11.6h40" stroke="rgba(255,255,255,.45)" stroke-width=".7"/>',
  shotgun: '<path d="M2 16l24-4h4v12l-7 2-18 4.5-3-2z" fill="url(#wa-d)"/>' +
    '<rect x="28" y="11" width="34" height="13" rx="1.5" fill="url(#wa-s)"/><rect x="34" y="7.5" width="9" height="3.5" rx="1" fill="url(#wa-d)"/><circle cx="41.5" cy="9.2" r="1.2" fill="#ffb03a"/>' +
    '<path d="M40 24h6.5l-3 10.5H37z" fill="url(#wa-d)"/><rect x="47" y="23" width="6" height="2.5" fill="#2a3038"/>' + WART_VENTS(30, 17, 5, 5.2) +
    '<rect x="62" y="12.5" width="62" height="4.2" fill="url(#wa-b)"/><rect x="62" y="17.6" width="50" height="4.6" rx="1.8" fill="url(#wa-s)"/>' +
    '<rect x="70" y="16.2" width="22" height="7.6" rx="1.4" fill="url(#wa-d)"/>' + WART_VENTS(72, 18, 5, 4) +
    '<rect x="121" y="11.8" width="5" height="5.6" rx="1" fill="url(#wa-s)"/><rect x="29" y="21.4" width="10" height="1.6" fill="url(#wa-y)"/><path d="M28.5 11.6h33" stroke="rgba(255,255,255,.45)" stroke-width=".7"/>',
  smg: '<path d="M14 14h14v3H18l-4 9h-3l3-9z" fill="url(#wa-d)"/>' +
    '<rect x="27" y="11" width="36" height="13" rx="1.5" fill="url(#wa-s)"/><rect x="30" y="8" width="28" height="3" fill="#2a3038"/>' +
    '<rect x="36" y="4.5" width="11" height="4.5" rx="1" fill="url(#wa-d)"/><circle cx="45.5" cy="6.7" r="1.3" fill="#ff5a3a"/>' +
    '<path d="M38 24h6.5l-3 10H35z" fill="url(#wa-d)"/><rect x="48" y="24" width="6" height="14" rx="1" fill="url(#wa-s)"/><path d="M48.5 28h5M48.5 31h5M48.5 34h5" stroke="#1a1f25" stroke-width=".7"/>' +
    '<rect x="63" y="12.5" width="16" height="9.5" rx="1" fill="url(#wa-d)"/>' + WART_VENTS(65, 15.4, 3, 4.4) +
    '<rect x="79" y="13" width="26" height="8" rx="3.5" fill="url(#wa-s)"/>' + WART_VENTS(83, 15, 5, 4.2) +
    '<rect x="28" y="21" width="9" height="1.6" fill="url(#wa-y)"/><path d="M27.5 11.6h35" stroke="rgba(255,255,255,.45)" stroke-width=".7"/>',
  dmr: '<path d="M2 14l20-2h8v12l-6 2-6 .5v4H8v-3.5l-5 .8-2-2z" fill="url(#wa-d)"/><path d="M10 12.5l10-1v3l-10 .8z" fill="#3a424c"/>' +
    '<rect x="28" y="11" width="38" height="13" rx="1.5" fill="url(#wa-s)"/>' +
    '<rect x="33" y="3.5" width="28" height="5.5" rx="2.7" fill="url(#wa-d)"/><rect x="31" y="2.6" width="5" height="7.4" rx="1.5" fill="url(#wa-s)"/><rect x="58" y="2.6" width="6" height="7.4" rx="1.5" fill="url(#wa-s)"/><path d="M38 9v2M54 9v2" stroke="#2a3038" stroke-width="2"/><circle cx="63" cy="6.3" r="2" fill="#4fc3ff" opacity=".9"/>' +
    '<path d="M42 24h6.5l-3 10.5H39z" fill="url(#wa-d)"/><rect x="51" y="24" width="7" height="7.5" rx="1" fill="url(#wa-s)"/>' +
    '<rect x="66" y="12" width="32" height="10" rx="1" fill="url(#wa-d)"/>' + WART_VENTS(69, 15, 6, 4.4) +
    '<rect x="98" y="15.2" width="24" height="2.8" fill="url(#wa-b)"/><rect x="120" y="13.8" width="6" height="5.6" rx="1" fill="url(#wa-s)"/><path d="M90 22l-4 9M92 22l5 9" stroke="#3a424c" stroke-width="1.3"/>' +
    '<rect x="29" y="21" width="9" height="1.6" fill="url(#wa-y)"/><path d="M28.5 11.6h37" stroke="rgba(255,255,255,.45)" stroke-width=".7"/>',
};
function weaponArtHtml(id) { return WART[id] ? '<svg class="wp-art" viewBox="0 0 128 40">' + WART_DEFS + WART[id] + '</svg>' : null; }
/* armour plate illustration (helmet + chest) by weight class; tinted with the set colour (--ac) */
const ARM_ART = {
  light: '<path d="M16 2.5c-4 0-6.5 2.6-6.5 6.3v2.4h13V8.8c0-3.7-2.5-6.3-6.5-6.3z" fill="url(#aa-m)"/><path d="M10.5 8.6h11v2.2h-11z" fill="var(--ac)" opacity=".9"/>' +
    '<path d="M10 13.5h12l2.5 4.5-1.5 11.5H9L7.5 18z" fill="url(#aa-m)"/><path d="M12 15h8l-.6 6h-6.8z" fill="var(--ac)" opacity=".75"/><path d="M13 24h6" stroke="#0b0d10" stroke-width="1"/>',
  medium: '<path d="M16 1.8c-4.6 0-7.4 3-7.4 7.2v3h14.8V9c0-4.2-2.8-7.2-7.4-7.2z" fill="url(#aa-m)"/><path d="M10 8.4h12v2.6H10z" fill="var(--ac)"/><path d="M8.6 12h14.8" stroke="#0b0d10" stroke-width="1"/>' +
    '<path d="M8 13.5h16l3 5-2 11H7l-2-11z" fill="url(#aa-m)"/><path d="M11 15h10l-.8 7.5h-8.4z" fill="var(--ac)" opacity=".85"/><path d="M5 14.5l4-1v6L5 20zM27 14.5l-4-1v6l4 .5z" fill="url(#aa-d)"/><path d="M12 25.5h8M12 27.5h8" stroke="#0b0d10" stroke-width=".9"/>',
  heavy: '<path d="M16 1.2c-5.2 0-8.4 3.3-8.4 7.8v3.6h16.8V9c0-4.5-3.2-7.8-8.4-7.8z" fill="url(#aa-m)"/><path d="M9.6 8h12.8v3.2H9.6z" fill="var(--ac)"/><path d="M11 6.5h10" stroke="rgba(255,255,255,.35)" stroke-width=".8"/>' +
    '<path d="M7 13h18l3.5 5.5-2.5 11.5H6L3.5 18.5z" fill="url(#aa-m)"/><path d="M10.5 14.6h11l-.8 8.4h-9.4z" fill="var(--ac)" opacity=".9"/><path d="M1.5 13.5l6.5-1.5 1 7.5-6.5 1.5zM30.5 13.5L24 12l-1 7.5 6.5 1.5z" fill="url(#aa-d)"/><path d="M2.3 15.5l5.5-1.2M29.7 15.5l-5.5-1.2" stroke="var(--ac)" stroke-width="1"/><path d="M11 25.5h10M11 27.6h10" stroke="#0b0d10" stroke-width=".9"/>',
};
const ARM_DEFS = '<defs><linearGradient id="aa-m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7b1bc"/><stop offset=".5" stop-color="#525c67"/><stop offset="1" stop-color="#22282f"/></linearGradient><linearGradient id="aa-d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a636e"/><stop offset="1" stop-color="#1a1e24"/></linearGradient></defs>';
/* armour set emblems: each set has its own badge shape (in the set colour, --sc), helmet, build and chest insignia; the helmet
   stripes and pauldron edges take the trim colour (--ac). ARM_ART above stays the fallback for an unknown set. */
const ARM_SET_DEFS = '<defs><linearGradient id="as-m" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9c3ce"/><stop offset=".45" stop-color="#5c6671"/><stop offset="1" stop-color="#1d2329"/></linearGradient>' +
  '<linearGradient id="as-d" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4d5560"/><stop offset="1" stop-color="#12161b"/></linearGradient>' +
  '<linearGradient id="as-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3c4148"/><stop offset="1" stop-color="#121417"/></linearGradient>' +
  '<filter id="as-gl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.1" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
/* per set, so each emblem keeps its own colour (gradient ids are document-wide) */
const armSetGrads = (id, c) => '<radialGradient id="as-bg-' + id + '" cx=".5" cy=".38" r=".7"><stop offset="0" stop-color="' + c + '" stop-opacity=".42"/><stop offset=".6" stop-color="' + c + '" stop-opacity=".1"/><stop offset="1" stop-color="' + c + '" stop-opacity="0"/></radialGradient>' +
  '<linearGradient id="as-v-' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="' + c + '"/><stop offset="1" stop-color="' + c + '" stop-opacity=".6"/></linearGradient></defs>';
const AS_BADGE = { // the backdrop shape: fill glow, hard outline, inner hairline
  skein: 'M32 2.5L61.5 32 32 61.5 2.5 32z', courier: 'M12 4h49L52 60H3z', oathline: 'M32 2.5l27 7.5v20c0 16.5-12 26.5-27 31.5C17 56.5 5 46.5 5 30V10z',
  mender: 'M32 3a29 29 0 1 1 0 58 29 29 0 0 1 0-58z', bulwark: 'M32 2.5l26 15v29l-26 15-26-15v-29z', anvil: 'M19 3h26l16 16v26L45 61H19L3 45V19z',
};
const AS_BODY = {
  skein: // light scout: a cloth hood over a slim helmet, a thin glowing slit, slim plates; insignia: an eye struck through (unseen)
    '<path d="M19 37h26l5 8-1.5 15h-33L14 45z" fill="url(#as-m)"/><path d="M14.5 45l5-8h4l-3 9zM49.5 45l-5-8h-4l3 9z" fill="url(#as-d)"/>' +
    '<path d="M32 7c-10.5 0-16 7.5-16 17.5l2.5 11.5h27L48 24.5C48 14.5 42.5 7 32 7z" fill="url(#as-c)"/><path d="M32 12c-7 0-10.5 5-10.5 11v9h21v-9c0-6-3.5-11-10.5-11z" fill="url(#as-m)"/>' +
    '<path d="M23 22.5h18l-1 3H24z" fill="url(#as-v-ID)" filter="url(#as-gl)"/><path d="M24 29h16" stroke="var(--ac)" stroke-width="1.6"/><path d="M19 13c3-3.5 7.5-5.5 13-5.5" stroke="rgba(255,255,255,.3)" stroke-width="1" fill="none"/>' +
    '<g class="as-ins" filter="url(#as-gl)"><path d="M24.5 48.5c4.5-5.5 10.5-5.5 15 0-4.5 5.5-10.5 5.5-15 0z" fill="none" stroke="var(--sc)" stroke-width="1.8"/><circle cx="32" cy="48.5" r="2.3" fill="var(--sc)"/><path d="M25 55l14-13" stroke="var(--sc)" stroke-width="2"/></g>',
  courier: // light runner: a rounded helmet with a wraparound visor and an aerial, quick-release pouches; insignia: a lightning bolt
    '<path d="M19.5 36h25l5 8-1.5 16h-32L14.5 44z" fill="url(#as-m)"/><path d="M17 50h7v7h-7zM40 50h7v7h-7z" fill="url(#as-d)"/><path d="M17 52.5h7M40 52.5h7" stroke="var(--ac)" stroke-width="1"/>' +
    '<path d="M41 14l7-11" stroke="#8a949f" stroke-width="1.3"/><circle cx="48" cy="3" r="1.4" fill="var(--sc)" filter="url(#as-gl)"/>' +
    '<path d="M32 8.5c-8 0-12 5.5-12 12.5V33h24V21c0-7-4-12.5-12-12.5z" fill="url(#as-m)"/><path d="M31 8.6h2v9h-2z" fill="var(--ac)"/>' +
    '<path d="M20.5 19.5c6.5-2 16.5-2 23 0V27c-7 2-16 2-23 0z" fill="url(#as-v-ID)" filter="url(#as-gl)"/><path d="M23 21c5-1 10-1.2 14-.6" stroke="#fff" stroke-opacity=".7" stroke-width=".9" fill="none"/>' +
    '<path class="as-ins" filter="url(#as-gl)" d="M35 38.5l-9.5 10h6l-3 9.5 10-11.5h-6l3-8z" fill="var(--sc)"/>',
  oathline: // standard issue: the classic helmet with a T visor and crest stripe, even plates; insignia: the Liberty star
    '<path d="M16 35h32l6 8.5-2 17H12l-2-17z" fill="url(#as-m)"/><path d="M10 43.5L16 35h6l-4 10.5zM54 43.5L48 35h-6l4 10.5z" fill="url(#as-d)"/><path d="M11 43.5l6-8M53 43.5l-6-8" stroke="var(--ac)" stroke-width="1.3"/>' +
    '<path d="M32 6c-9.5 0-15 6-15 14.5V33h30V20.5C47 12 41.5 6 32 6z" fill="url(#as-m)"/><path d="M30 6.2h4V15h-4z" fill="var(--ac)"/>' +
    '<path d="M21 19.5h22v4.5h-8.5v6h-5v-6H21z" fill="url(#as-v-ID)" filter="url(#as-gl)"/><path d="M19.5 14.5c2.5-4.5 7-7 12.5-7" stroke="rgba(255,255,255,.35)" stroke-width="1" fill="none"/>' +
    '<path class="as-ins" filter="url(#as-gl)" d="M32 39.5l2.3 5.6 6 .4-4.6 3.9 1.5 5.9-5.2-3.2-5.2 3.2 1.5-5.9-4.6-3.9 6-.4z" fill="var(--sc)"/>',
  mender: // field medic: a helmet with a pale band and a side lamp, a medic satchel on the hip; insignia: a cross in a ring
    '<path d="M16 35h32l6 8.5-2 17H12l-2-17z" fill="url(#as-m)"/><path d="M10 43.5L16 35h6l-4 10.5zM54 43.5L48 35h-6l4 10.5z" fill="url(#as-d)"/><path d="M41 52h11v8H41z" fill="#d9dde2"/><path d="M45.5 53.5h2v5h-2zM44 55h5v2h-5z" fill="var(--sc)"/>' +
    '<path d="M32 6c-9.5 0-15 6-15 14.5V33h30V20.5C47 12 41.5 6 32 6z" fill="url(#as-m)"/><path d="M17.3 15.5h29.4v3.4H17.3z" fill="#e4e7ea"/><path d="M30.5 15.5h3v3.4h-3z" fill="var(--sc)"/>' +
    '<path d="M21.5 21.5h21v5.5h-21z" fill="url(#as-v-ID)" filter="url(#as-gl)"/><path d="M45 23h3.5v4.5H45z" fill="#2a3038"/><circle cx="46.8" cy="25.2" r="1.3" fill="#fff" filter="url(#as-gl)"/><path d="M24 30.5h16" stroke="var(--ac)" stroke-width="1.4"/>' +
    '<g class="as-ins" filter="url(#as-gl)"><circle cx="30" cy="47" r="7" fill="none" stroke="var(--sc)" stroke-width="1.6"/><path d="M28 41.8h4v3.2h3.2v4h-3.2v3.2h-4V49h-3.2v-4H28z" fill="var(--sc)"/></g>',
  bulwark: // heavy grenadier: a squared helmet with a barred face grille, broad pauldrons, a grenade bandolier across the chest
    '<path d="M13 34h38l7.5 9.5-3 17.5H8.5l-3-17.5z" fill="url(#as-m)"/><path d="M2.5 37l12-4.5 3 11L5 47zM61.5 37l-12-4.5-3 11L59 47z" fill="url(#as-d)"/><path d="M3.5 38.5l11-4M60.5 38.5l-11-4" stroke="var(--ac)" stroke-width="1.6"/>' +
    '<path d="M18 36l28 24" stroke="#3a3128" stroke-width="5"/><g class="as-ins" filter="url(#as-gl)" fill="var(--sc)"><circle cx="23" cy="40.3" r="2.6"/><circle cx="29" cy="45.4" r="2.6"/><circle cx="35" cy="50.5" r="2.6"/><circle cx="41" cy="55.6" r="2.6"/></g>' +
    '<path d="M18 9h28l2.5 7v17h-33V16z" fill="url(#as-m)"/><path d="M17.5 13.5h29v3h-29z" fill="var(--ac)"/>' +
    '<path d="M21 19.5h22v10H21z" fill="url(#as-v-ID)" filter="url(#as-gl)"/><path d="M25 19v11M29 19v11M33 19v11M37 19v11M41 19v11" stroke="#1a1f25" stroke-width="1.8"/><path d="M19 10.5h26" stroke="rgba(255,255,255,.35)" stroke-width="1"/>',
  anvil: // heavy breacher: a massive dome with a blast collar, stacked pauldrons; insignia: an anvil
    '<path d="M12 35h40l8 9-3 17H7L4 44z" fill="url(#as-m)"/><path d="M1.5 38.5c3-4 8-6 13.5-6l2 12.5-14 4zM62.5 38.5c-3-4-8-6-13.5-6l-2 12.5 14 4z" fill="url(#as-d)"/><path d="M3 41.5c3.5-3 7.5-4.5 12.5-4.5M61 41.5c-3.5-3-7.5-4.5-12.5-4.5" stroke="var(--ac)" stroke-width="1.6" fill="none"/>' +
    '<path d="M14 30h36l2 6H12z" fill="url(#as-d)"/>' +
    '<path d="M32 4C21 4 15 11 15 21.5V31h34v-9.5C49 11 43 4 32 4z" fill="url(#as-m)"/><path d="M15.5 17.5c10-3 23-3 33 0" stroke="var(--ac)" stroke-width="2.2" fill="none"/>' +
    '<path d="M24 21h16l-1.5 7.5h-13z" fill="url(#as-v-ID)" filter="url(#as-gl)"/><path d="M20 10.5c3-4 7-5.5 12-5.5" stroke="rgba(255,255,255,.35)" stroke-width="1.1" fill="none"/>' +
    '<path class="as-ins" filter="url(#as-gl)" d="M21 41h22.5c0 3-2.5 4.5-6 4.5l-1 3.5c1.5.8 2.5 2 2.5 3.5H25c0-1.5 1-2.7 2.5-3.5l-1-3.5H22z" fill="var(--sc)"/>',
};
function armourArtHtml(a) {
  if (!AS_BODY[a.id]) return '<svg class="arm-art" viewBox="0 0 32 32">' + ARM_DEFS + ARM_ART[a.wt] + '</svg>';
  const b = AS_BADGE[a.id];
  return '<svg class="arm-art as" viewBox="0 0 64 64" style="--sc:' + a.col + '">' + ARM_SET_DEFS + armSetGrads(a.id, a.col) +
    '<path d="' + b + '" fill="url(#as-bg-' + a.id + ')"/><path d="' + b + '" fill="none" stroke="var(--sc)" stroke-width="1.6" stroke-opacity=".85"/>' +
    '<path d="' + b + '" fill="none" stroke="var(--sc)" stroke-width="5" stroke-opacity=".08" transform="translate(32 32) scale(.84) translate(-32 -32)"/>' +
    AS_BODY[a.id].replace(/#as-v-ID/g, '#as-v-' + a.id) + '</svg>';
}
/* Super Destroyer module blueprints: cyan wireframes drawn with stroke only (style: .ship-bp) */
const SHIP_BP = {
  cannons: '<rect x="14" y="40" width="30" height="10" rx="2"/><path d="M20 40v-6a9 9 0 0 1 18 0v6"/><path d="M33 30l36-16M35 35l36-16"/><path d="M50 22.5l2.5 5.5M58 19l2.5 5.5"/><circle cx="29" cy="34" r="3"/><path d="M8 50h44M10 54h40"/>',
  targeting: '<circle cx="40" cy="30" r="20"/><circle cx="40" cy="30" r="11"/><circle cx="40" cy="30" r="2"/><path d="M40 4v12M40 44v12M14 30h12M54 30h12"/><path d="M22 12l4 4M58 12l-4 4M22 48l4-4M58 48l-4-4"/>',
  hangar: '<path d="M40 6l5 16 22 12v5l-22-5-2 12 7 5v4l-10-3-10 3v-4l7-5-2-12-22 5v-5l22-12z"/><path d="M40 14v28M30 30h20"/>',
  armory: '<rect x="8" y="44" width="64" height="8" rx="1"/><path d="M14 44V22a4 4 0 0 1 8 0v22M26 44V18a4 4 0 0 1 8 0v26M38 44V22a4 4 0 0 1 8 0v22M50 44V18a4 4 0 0 1 8 0v26M62 44V24a3 3 0 0 1 6 0v20"/><path d="M14 30h8M26 26h8M38 30h8M50 26h8"/>',
  engineering: '<circle cx="34" cy="30" r="12"/><circle cx="34" cy="30" r="5"/><path d="M34 12v6M34 42v6M16 30h6M46 30h6M21 17l4 4M47 43l-4-4M47 17l-4 4M21 43l4-4"/><rect x="54" y="20" width="18" height="24" rx="2"/><path d="M58 26h10M58 31h10M58 36h6"/>',
  robotics: '<path d="M14 54h30M29 54l-10-14M29 54l10-14M29 54V40"/><rect x="20" y="28" width="18" height="12" rx="2"/><path d="M38 33h28M38 36h26"/><path d="M50 28l4-14 10 4M64 18l6 6"/>',
  hellpod: '<path d="M40 4c7 6 10 16 10 26v14H30V30c0-10 3-20 10-26z"/><path d="M30 44l-6 10M50 44l6 10M40 44v12"/><path d="M30 26h20M31 34h18"/><circle cx="40" cy="18" r="3"/>',
  medical: '<path d="M12 48l34-34 6 6-34 34z"/><path d="M46 14l6-6M54 10l6 6M40 20l6 6M18 40l-6 6-2-2"/><path d="M24 36l4 4M30 30l4 4"/><path d="M60 34v16M52 42h16"/>',
  logistics: '<path d="M14 24l26-12 26 12-26 12z"/><path d="M14 24v20l26 12V36M66 24v20L40 56"/><path d="M27 18l26 12M22 32v10M58 32v10"/>',
  scramblers: '<path d="M18 44a20 20 0 0 1 28-28z"/><path d="M32 30l10-10"/><circle cx="44" cy="18" r="2"/><path d="M50 12a10 10 0 0 1 6 6M54 6a18 18 0 0 1 10 10M60 2a26 26 0 0 1 14 14"/><path d="M24 44l-6 12h20l-6-12"/>',
  bridge: '<path d="M4 34l14-10h30l10 4h16l2 6-2 6H58l-10 4H18z"/><path d="M28 24v-8h12v8M32 16v-6"/><path d="M18 34h56M24 40h28"/><circle cx="64" cy="31" r="1.5"/>',
};
function shipBpHtml(id) { return SHIP_BP[id] ? '<svg class="ship-bp" viewBox="0 0 80 60" aria-hidden="true">' + SHIP_BP[id] + '</svg>' : ''; }
