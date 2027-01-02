/* ===================== hud and screens (DOM) ===================== */
const HUD = (() => {
  const cache = Object.create(null);
  function set(id, prop, val) {
    const key = id + prop;
    if (cache[key] === val) return;
    cache[key] = val;
    const el = $(id);
    if (prop === 'text') el.textContent = val;
    else if (prop === 'html') el.innerHTML = /^(wAlt|wPack|tut|term|callHint|magPips|nadeTxt|stimTxt|wState)$/.test(id) ? promptText(val) : val;
    else if (prop === 'width') el.style.width = val;
    else if (prop === 'cls') el.className = val;
  }
  function invalidate() {
    for (const k in cache) delete cache[k];
    H.ver++;
    cardsHtml = null;
    if (G.msgs?.length) { for (const m of G.msgs) m.shown = null; G.msgDirty = true; }
  }
  function reset() { invalidate(); H.kills = 0; H.streak = 0; H.streakT = 0; const s = $('streak'); if (s) s.className = ''; }
  const H = { set, reset, invalidate, ver: 0, kills: 0, streak: 0, streakT: 0 };
  return H;
})();

/* objective cards: update the cards in place (matched by title) instead of rewriting the list, so a ticking timer
   doesn't restart every card's fade-in animation (that made the lower cards flash and look see-through) */
let cardsHtml = null; // setCards: 10h-alerts.js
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
const objIcon = k => '<svg viewBox="0 0 48 48">' + (OBJ_ICON[k] || OBJ_ICON.order) + '</svg>';
/* which glyph a HUD objective card shows, from its colour class and title */
function ocIcon(cls, text) {
  if (/\bhz\b/.test(cls)) return 'hazard';
  if (/\benv\b/.test(cls)) return envIconKey(); // 08b-daynight
  if (/\bpoi\b/.test(cls)) return poiIconKey(text); // 06d
  if (/\bcolo\b/.test(cls)) return coloIconKey(); // 04i
  { const q = mxIcon(cls, text); if (q) return q; } // 06f
  if (/\bmarshal\b/.test(cls)) return 'marshal'; // 04o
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

function updateHUD(dt) {
  if (G.range) rangeStatus();
  const p = G.player, w = G.world;
  statusHud(p, dt);
  panelWeapon(p, dt); // bottom-left weapon and health panel (10a-panels)

  // tutorial box (06f-training) and field tips (10g-hints)
  if (G.tut) HUD.set('tut', 'html', tutHtml());
  trainHud(); hintTick(dt);
  if (G.termPanel) {
    const P = G.termPanel;
    P.err = Math.max(0, P.err - dt);
    HUD.set('term', 'html', '<div class="term-h">' + (P.t.head || 'UPLINK ' + P.t.label) + ' · ENTER CODE</div><div class="term-c">' + arrowsHtml(P.t.code, P.input) + '</div><div class="term-f">' + (BIND.pad ? 'D-pad · B to close' : '<kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> / <kbd>WASD</kbd> · <kbd>Esc</kbd> close') + '</div>');
  }
  HUD.set('term', 'cls', G.termPanel ? (G.termPanel.err > 0 ? 'err' : '') : 'hidden');
  HUD.set('tut', 'cls', !G.tut ? 'hidden' : TUT_STEPS[G.tut.i].big ? 'big' : '');

  alertsHud(dt); // planet block, objective cards, messages, banners, streak (10h-alerts)
  // Keep the compass at native pixel density. Limit label layout and
  // rasterization to 30 Hz under load, independent of simulation hitstop.
  const now = performance.now();
  if (!AQ.glassOff || now >= nextCompass) {
    drawCompass();
    nextCompass = now + 32;
  }

  panelStrat(p, dt); // top-left stratagem panel (10a-panels)

  if (HUD.mapHeld !== !!keys.Tab) { HUD.mapHeld = !!keys.Tab; $('hud').classList.toggle('map', HUD.mapHeld); }
  miniT -= dt;
  if (miniT <= 0) { miniT = 0.1; drawMinimap(); }
}
/* compass strip: heading follows your aim; diamonds for objectives with distances */
const compassCv = $('compass'), cctx = compassCv.getContext('2d');
HUD_DPR = 0; hudDpr(); // size the compass now that it exists
const COMPASS_LBL = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
function wrapAng(a) { return ((a + Math.PI) % TAU + TAU) % TAU - Math.PI; }
let nextCompass = 0;
function fmtTime(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return m + ':' + (s < 10 ? '0' : '') + s; }

function hideScreen() {
  if (typeof TERM !== 'undefined') TERM.close();
  const screen = $('screen');
  screen.classList.add('hidden');
  // Each screen is rebuilt on entry. Disconnect canvases so their animation loops stop on deployment.
  screen.replaceChildren();
}
function isUnlocked(id) {
  if (!SAVE.unlocked) SAVE.unlocked = START_UNLOCKED.concat((SAVE.loadout || []).filter(x => !START_UNLOCKED.includes(x))); // old saves keep what they had equipped
  return DEV || SAVE.unlocked.includes(id) || !UNLOCK_COST[id];
}
function briefCdMul() {
  // Settings and an operation can change the difficulty without regenerating the map.
  const diff = { ...DIFFS[G.daily ? 2 : clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1)] };
  for (const id of playerMods()) modById(id)?.apply(diff);
  return diff.cd / (G.diff?.cd || 1);
}
const missionLevel = () => (G.daily ? dailyLevel(dayKey()) : SAVE.level); // the mission that Deploy starts
/* a save nobody has won a mission on */
function isRookie() { return !SAVE.wins && (SAVE.best || 1) <= 1 && !(SAVE.samples && (SAVE.samples.c || SAVE.samples.r)); }
/* the menus live in the frame (10d-term.js) */
function showStart(partial) { TERM.open(partial); }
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
function tutDue() { return !SAVE.tutDone && !SAVE.wins && !DEV; } // the tutorial plays by itself on the first drop only
function deploy() {
  G.briefTab = 'mission'; // the next visit to the menus starts at MISSION
  AU.init();
  try { window.focus(); } catch (e) { /* ignore */ }
  hideScreen();
  $('hud').classList.remove('hidden');
  HUD.reset();
  startMission(missionLevel()); // fresh mission with the chosen difficulty
  G.started = true;
  buildActive();
  if (G.wantTut == null) G.wantTut = tutDue(); // Systems, which also sets it, may never have been opened
  if (G.wantTut && !G.arcade && !G.elite) { startTutorial(); G.wantTut = false; } // once; the box is unticked for the next briefing
  G.intro = { t: 0 }; G.player.dropT = 2.4; G.zoom = 0.7; // fade in, ship and planet name, then the drop
  G.state = 'play'; input.active = true;
}
/* restarting or abandoning a campaign mission after 2 minutes counts as a loss for sector liberation (as dying out would) */
function quitCounts() { return !G.range && !G.arcade && !G.daily && !G.tut && (G.clock || 0) > 120 && G.result == null; }
function quitPenalty() {
  awardsQuit(); // 10g: what was counted stays counted
  if (!quitCounts() || G.settled) return;
  G.settled = true;
  if (typeof warQuit === 'function') warQuit(G.level); else SAVE.lib = Math.max(0, (SAVE.lib || 0) - 3);
  SAVE.kills += G.kills; SAVE.deaths += G.deaths;
  saveGame();
}
/* ---------- war-table artwork (Dec 2026): metallic primary renders, armour plates, ship blueprints ---------- */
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
