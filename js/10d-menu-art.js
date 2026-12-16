/* ===================== menu art kit (added 2026-12-15) =====================
   Original art for the ship terminal menus (Ship Management, Weaponry, Stratagem Loadout and the shared header).
   Nothing here is copied from another game: every shape is drawn for Liberty Soldier.
   Loaded after 10-hud.js. Every function returns markup (or a handle) and never an empty string: an unknown id gets a
   neutral fallback, so a menu never shows a broken or empty box. Gradient and clip ids are unique per copy.

   getStratagemIcon(id, { size = 48, tile, cls, title })   every CALLINS id (round 6, bonus and 'reinforce' too); colour-coded
   stratagemFamily(id)                                       { key, label, c, s, h } (orbital, air, weapon, vehicle, pack, defense, supply, bonus, extract)
   getModuleIcon(id, opts) / getBoosterIcon(id, opts)        SHIP_MODULES and BOOSTERS glyphs in the same style
   getWeaponRender(id, { size: 'card'|'stage'|'thumb', locked, att, cls })   side-profile render; alias weaponRenderHtml
   getEmblem({ size = 28, cls })                             the terminal helmet emblem (fill = currentColor)
   getUiGlyph(name, { size, cls })                           lock, check, req, medal, sample-c/-r/-s, xp, star, arrow-U/D/L/R
   arrowGlyphs(code, { typed, size })                        a stratagem code as crisp triangle glyphs
   startPreview(canvas, { kind: 'stratagem'|'module'|'weapon', id })  animated preview scene; returns { set(spec), stop() }
   MENU_ART                                                  id lists for tests and the contact sheet (tools/menu-art/sheet.mjs) */
(() => {
  'use strict';
  let SEQ = 0;
  const uid = p => 'ma' + p + (++SEQ).toString(36);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  /* the game's tables are top-level consts of earlier classic scripts (not window properties), so look them up directly */
  const CB = () => (typeof CALLIN_BY_ID !== 'undefined' ? CALLIN_BY_ID : {});
  const r1 = v => Math.round(v * 100) / 100;

  /* ---------- colour families (the same hues as the HUD stratagem panel, CAT in 10-hud, and the in-world beams) ---------- */
  const INK = '#0a0c0f';
  const FAM = {
    orbital: { label: 'ORBITAL STRIKE', c: '#f04a38', s: '#a3271b', h: '#fff1e6' },
    air: { label: 'AIR STRIKE', c: '#f04a38', s: '#a3271b', h: '#fff1e6' },
    weapon: { label: 'SUPPORT WEAPON', c: '#4fb4f2', s: '#1d68a3', h: '#eef8ff' },
    vehicle: { label: 'SUPPORT VEHICLE', c: '#4fb4f2', s: '#1d68a3', h: '#eef8ff' },
    pack: { label: 'BACKPACK', c: '#4fb4f2', s: '#1d68a3', h: '#eef8ff' },
    defense: { label: 'DEFENSIVE', c: '#6ee05e', s: '#2d8826', h: '#f2ffec' },
    supply: { label: 'SUPPLY', c: '#f0c84a', s: '#a07812', h: '#fffbea' },
    bonus: { label: 'UPLINK REWARD', c: '#ff9a1e', s: '#b05606', h: '#fff3e2' },
    extract: { label: 'EXTRACTION', c: '#ffd23c', s: '#a8840e', h: '#fffbe6' },
    module: { label: 'SHIP MODULE', c: '#c9d3de', s: '#5b6775', h: '#f5b82e' },
    booster: { label: 'BOOSTER', c: '#5fd6c6', s: '#1d7a70', h: '#f0fffd' },
    none: { label: 'EQUIPMENT', c: '#9aa6b4', s: '#4b5562', h: '#f1f5f9' },
  };
  const AIR = new Set(['strafe', 'cluster', 'napalm', 'heavy']);
  function stratagemFamily(id) {
    const c = CB()[id] || null;
    let key = 'none';
    if (id === 'reinforce') key = 'supply';
    else if (c) key = c.cat === 'strike' ? (AIR.has(id) || c.falcon ? 'air' : 'orbital') : c.cat === 'weapon' ? (id === 'walker' || id === 'rover' ? 'vehicle' : 'weapon')
      : c.cat === 'pack' ? 'pack' : c.cat === 'defense' ? 'defense' : c.cat === 'supply' ? 'supply' : c.cat === 'bonus' ? 'bonus' : c.cat === 'extract' ? 'extract' : 'none';
    else if (ICONS[id]) key = ICON_FAM[id] || 'none';
    const f = FAM[key];
    return { key, label: f.label, c: f.c, s: f.s, h: f.h };
  }

  /* ---------- tiny SVG builders. Fills are tokens: B base, S shade, H highlight, K ink, W white-hot, swapped per family ---------- */
  const R = (x, y, w, h, f = 'B', rx = 0, ex = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''} fill="${f}"${ex}/>`;
  const C = (x, y, r, f = 'B') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
  const E = (x, y, rx, ry, f = 'B') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}"/>`;
  const P = (d, f = 'B') => `<path d="${d}" fill="${f}"/>`;
  const G = (t, s) => `<g transform="${t}">${s}</g>`;
  /* a line: an ink underlay first so it stays crisp on any background */
  const L = (d, f = 'H', w = 2.2, cap = 'round', dash = '') => `<path d="${d}" fill="none" stroke="K" stroke-width="${w + 2.4}" stroke-linecap="${cap}" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>` +
    `<path d="${d}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
  /* a union of shapes (no fill attributes inside) with one outline around the whole blob, not between its parts */
  const U = (shapes, f = 'B') => `<g fill="K" stroke="K" stroke-width="2.6" stroke-linejoin="round">${shapes}</g><g fill="${f}" stroke="none">${shapes}</g>`;
  const star = (cx, cy, R0, r0, n, f = 'B', rot = 0) => {
    let d = '';
    for (let i = 0; i < n * 2; i++) { const a = rot + Math.PI * i / n - Math.PI / 2, rr = i % 2 ? r0 : R0; d += (i ? 'L' : 'M') + r1(cx + Math.cos(a) * rr) + ' ' + r1(cy + Math.sin(a) * rr); }
    return P(d + 'Z', f);
  };
  /* the Falcon-1 strike jet, top view, nose up, centred on 0,0 (our own design: cranked delta, twin canted fins, canards) */
  const JET = P('M0 -19C1.8 -16 3 -12 3 -8L3.5 -3L18 7L18 11L4.2 8L4.2 12L9.5 16.5L9.5 19L2 17.5L0 20L-2 17.5L-9.5 19L-9.5 16.5L-4.2 12L-4.2 8L-18 11L-18 7L-3.5 -3L-3 -8C-3 -12 -1.8 -16 0 -19Z') +
    P('M3.6 -1L15.5 7.4L15.5 9.2L4 6.4ZM-3.6 -1L-15.5 7.4L-15.5 9.2L-4 6.4Z', 'S') + P('M0 -15C1.3 -13 1.8 -10 1.8 -6.5L-1.8 -6.5C-1.8 -10 -1.3 -13 0 -15Z', 'H') +
    P('M3 -9L7 -6.5L7 -5L3.2 -6ZM-3 -9L-7 -6.5L-7 -5L-3.2 -6Z', 'B');
  const jet = (x, y, s, a) => G(`translate(${x} ${y}) rotate(${a}) scale(${s})`, JET);
  /* a support weapon drawn level (muzzle right), then tilted up the same way for every weapon icon */
  const tilt = (s, a = -30, k = 1.06) => G(`rotate(${a} 24 24) translate(24 24) scale(${k}) translate(-24 -24)`, s);
  /* a falling shell, nose down, centred on 0,0 */
  const SHELL = P('M-3.2 -10L3.2 -10L3.2 3L0 10L-3.2 3Z') + R(-3.2, -10, 6.4, 3.2, 'S') + R(-3.2, -1.6, 6.4, 2.4, 'H');
  const shell = (x, y, a, s = 1) => G(`translate(${x} ${y}) rotate(${a}) scale(${s})`, SHELL);
  const tripod = R(17, 31, 14, 5, 'B', 1) + P('M13 46L19 34L22.5 35L17.5 46ZM35 46L29 34L25.5 35L30.5 46ZM22.6 46L23 35.5L25 35.5L25.4 46Z', 'S');

  /* ---------- stratagem icons, 48×48 ---------- */
  const ICONS = {
    /* air strikes (Falcon-1 jet) */
    strafe: jet(15, 15, 0.74, 135) + L('M25 31L41.5 47.5', 'H', 2.6, 'butt', '4.5 3') + L('M31 25L47.5 41.5', 'H', 2.6, 'butt', '4.5 3') +
      star(40, 43, 4.2, 1.6, 4, 'H', 0.4) + star(44.5, 36, 3, 1.2, 4, 'B', 0.2),
    cluster: G('translate(14 13) rotate(-45)', P('M-5 -9L5 -9L5 5C5 9 2.5 12 0 13.5C-2.5 12 -5 9 -5 5Z') + P('M-5 -8.5L-9 -13L-3.5 -13L-1.5 -9ZM5 -8.5L9 -13L3.5 -13L1.5 -9Z', 'S') +
      R(-5, -3, 10, 2.6, 'H') + P('M-0.6 -1L0.6 -1L0.6 12L-0.6 12Z', 'K')) +
      C(27, 25, 3.4, 'H') + C(35, 22, 3) + C(24, 34, 3) + C(32, 32, 3.4, 'H') + C(40, 30, 3) + C(29, 41, 3.2) + C(38, 39, 3.4, 'H') + C(44.5, 37.5, 2.4) +
      star(20, 42, 3.2, 1.2, 4, 'H', 0.3) + star(44, 22, 3, 1.1, 4, 'H'),
    napalm: G('translate(22 11) rotate(-28)', R(-4.5, -9, 9, 17, 'B', 3) + P('M-4.5 -7L-8 -11L-2 -9.5ZM4.5 -7L8 -11L2 -9.5Z', 'S') + R(-4.5, -2, 9, 2.6, 'H') + P('M-2 8L2 8L0 11Z', 'S')) +
      P('M3 46L3 37C5 34 7 33 8 29C10 32 11 34 13 33C14 29 15 26 18 23C19 28 21 31 24 31C25 27 27 25 30 22C31 27 33 30 36 30C37 27 39 26 41 24C41 29 43 33 45 36L45 46Z') +
      P('M9 46C9 42 11 40 12 37.5C13 40 15 41.5 17 40.5C18 37.5 19 35.5 21 34C22 38 24 40 27 39.5C28 36.5 30 35 32 33.5C33 37 35 39.5 38 40.5C39 42.5 39 44.5 39 46Z', 'H'),
    heavy: G('rotate(18 24 24)', P('M15 11L33 11L33 25C33 34 28.5 40 24 45C19.5 40 15 34 15 25Z') + R(18, 2, 12, 9, 'S', 1) +
      P('M18 3L12 0L12 9.5L18 10.5ZM30 3L36 0L36 9.5L30 10.5Z', 'B') + R(15, 15, 18, 3.6, 'H') + R(15, 21, 18, 1.8, 'H') + P('M19 29L29 29L24 38Z', 'S')) +
      L('M5 18L5 30M43 14L43 26M9 34L9 40', 'H', 1.8),
    napalm2: jet(36, 10, 0.5, 120) + G('translate(13 13) rotate(-25) scale(.8)', R(-4.5, -9, 9, 17, 'B', 3) + R(-4.5, -2, 9, 2.6, 'H')) +
      G('translate(26 18) rotate(-25) scale(.7)', R(-4.5, -9, 9, 17, 'B', 3) + R(-4.5, -2, 9, 2.6, 'H')) +
      P('M2 46L2 34C4 31 5 29 6 26C8 29 9 31 11 30C12 27 13 25 15 23C16 27 18 29 20 28C21 25 22 24 24 22C25 26 27 28 29 27.5C30 25 31 24 33 23C34 27 36 28.5 38 28C39 26 40 25 42 24C42 28 44 31 46 33L46 46Z') +
      P('M6 46C6 42 7.5 40 9 37.5C10 40 11.5 41 13 40.5C14 38 15 36 16.5 35C17.5 38 19 40 21.5 39.5C22.5 37 24 35.5 25.5 34C26.5 37.5 28.5 40 31 40C32 37.5 33 36 35 35C36 38 37.5 40 40 41C41 43 41 45 41 46Z', 'H'),
    /* orbital strikes */
    precision: P('M21 1L27 1L27 21L24 29.5L21 21Z') + R(21, 1, 6, 4, 'S') + R(21, 13, 6, 3, 'H') + L('M15.5 3V16M32.5 3V16M11.5 8V13M36.5 8V13', 'H', 1.6) +
      `<ellipse cx="24" cy="39" rx="16.5" ry="5.6" fill="none" stroke="K" stroke-width="6.4"/><ellipse cx="24" cy="39" rx="16.5" ry="5.6" fill="none" stroke="B" stroke-width="3.6"/>` +
      E(24, 39, 6.5, 2.2, 'H') + L('M2.5 39H6M42 39H45.5', 'B', 2.4),
    barrage: G('translate(12 17) rotate(25) scale(1.15)', SHELL) + G('translate(25 9) rotate(25) scale(1.15)', SHELL) + G('translate(37 18) rotate(25) scale(1.15)', SHELL) +
      L('M17 7L21 -1M30 0L33 -5M42 8L46 1', 'H', 1.5) +
      P('M2 47L2 42L6 39.5L9 42L13.5 37.5L18 42L23 39.5L28 42.5L32.5 38L37 42L41 39.5L46 42L46 47Z', 'S') + star(14, 39, 5, 2, 5, 'H') + star(31, 39, 6, 2.2, 5, 'H', 0.3),
    laser: G('translate(10.5 10.5) rotate(-45)', R(-11, -3, 7, 6, 'S') + R(4, -3, 7, 6, 'S') + R(-2.5, -0.5, 5, 1, 'H') + C(0, 0, 4.5) + R(-1.6, 3, 3.2, 4, 'H')) +
      L('M14 14L36 36', 'B', 7.5, 'butt') + `<path d="M14 14L36 36" stroke="W" stroke-width="3" fill="none"/>` +
      star(37, 37, 9, 3.6, 8, 'B', 0.2) + C(37, 37, 3.4, 'W') + L('M27.5 45.5H46.5', 'S', 2.4),
    gas: G('rotate(-35 14 35)', R(9, 28, 10, 16, 'B', 2) + R(11.5, 24.5, 5, 4, 'S') + R(9, 34, 10, 3, 'H') + R(12.5, 22, 3, 3, 'H')) +
      U('<circle cx="26" cy="19" r="9"/><circle cx="35.5" cy="14" r="8"/><circle cx="39" cy="25" r="7.5"/><circle cx="29.5" cy="28" r="7"/><circle cx="19" cy="25" r="5.5"/>') +
      C(28.5, 17, 2.4, 'H') + C(36, 12, 1.8, 'H') + C(38, 24, 1.6, 'H') + C(32, 38, 2, 'B') + C(40, 36, 1.5, 'B') + C(25, 39, 1.4, 'B'),
    stun: `<path d="M12.2 8.6A19 19 0 0 1 35.8 8.6M39.4 12.2A19 19 0 0 1 39.4 35.8M35.8 39.4A19 19 0 0 1 12.2 39.4M8.6 35.8A19 19 0 0 1 8.6 12.2" fill="none" stroke="K" stroke-width="7"/>` +
      `<path d="M12.2 8.6A19 19 0 0 1 35.8 8.6M39.4 12.2A19 19 0 0 1 39.4 35.8M35.8 39.4A19 19 0 0 1 12.2 39.4M8.6 35.8A19 19 0 0 1 8.6 12.2" fill="none" stroke="B" stroke-width="4"/>` +
      P('M27.5 6L15 26L22.5 26L18.5 42L33 21L25.5 21L30 6Z', 'H') + C(5, 5, 1.8, 'H') + C(43, 5, 1.8, 'H') + C(5, 43, 1.8, 'H') + C(43, 43, 1.8, 'H'),
    lance: P('M8 30L24 23L40 30L36.5 41.5L24 46.5L11.5 41.5Z', 'S') + P('M13 31.5L24 27L35 31.5L33 39L24 42.5L15 39Z', 'B') +
      R(20, 0, 8, 31, 'B') + R(22.5, 0, 3, 31, 'W') + star(24, 31, 8, 2.6, 6, 'H', 0.25) + C(24, 31, 2.6, 'W') +
      `<ellipse cx="24" cy="31" rx="20" ry="5" fill="none" stroke="H" stroke-width="1.4" stroke-dasharray="3 2.4"/>`,
    creep: star(9.5, 39, 5.5, 2.2, 6) + C(9.5, 39, 2, 'H') + star(21, 27.5, 8, 3, 7) + C(21, 27.5, 3, 'H') + star(36, 13.5, 11, 4.2, 8) + C(36, 13.5, 4.4, 'H') +
      L('M13.5 30.5L16 32.5L13.5 34.5M26.5 18.5L29 20.5L26.5 22.5', 'H', 1.8) + L('M3 46H18', 'S', 2.2) + L('M29 46H45', 'S', 2.2),
    veil: U('<circle cx="8" cy="39" r="6.5"/><circle cx="17" cy="35" r="7.5"/><circle cx="27" cy="36" r="7.5"/><circle cx="37" cy="36.5" r="7"/><circle cx="43" cy="40.5" r="5"/><rect x="2" y="39" width="44" height="7"/>', 'H') +
      P('M6 15C12 6 36 6 42 15C36 24 12 24 6 15Z') + C(24, 15, 5.2, 'H') + C(24, 15, 2.2, 'K') + L('M9 27L39 3', 'H', 2.8),
    /* defensive */
    sentry: tripod + R(21, 26, 6, 6, 'S') + P('M9 13L30 13L34 17L34 27L9 27Z') + R(12, 16, 7, 4.5, 'H') + R(34, 15.5, 12, 3.2, 'H') + R(34, 21.5, 12, 3.2, 'H') + R(26, 15, 3, 10, 'S'),
    mortar: P('M3 46L7 40.5L29 40.5L33 46Z', 'S') + G('rotate(40 16 40)', R(12, 12, 8, 28) + R(10.5, 11, 11, 4, 'H') + R(12, 30, 8, 2.4, 'S')) +
      L('M26 26L31 40', 'B', 3) + L('M30 13Q37 1 45 10', 'H', 1.8, 'round', '2.6 2.4') + shell(44, 14, -35, 0.75),
    rsentry: tripod + R(21, 26, 6, 6, 'S') + P('M7 11L30 11L30 27L7 27Z') + R(10, 14, 6, 4, 'H') + R(29, 12, 8, 6.5, 'S') + R(29, 20.5, 8, 6.5, 'S') +
      P('M37 12.5L44 15.25L37 18ZM37 21L44 23.75L37 26.5Z', 'H'),
    mines: E(10, 21, 6.5, 2.6, 'S') + C(10, 19.5, 1.3, 'H') + E(38, 17, 6.5, 2.6, 'S') + C(38, 15.5, 1.3, 'H') +
      E(24, 38, 18, 7, 'S') + P('M8 37C8 27 40 27 40 37C35 40.5 13 40.5 8 37Z') + R(22, 22.5, 4, 7, 'H') + C(24, 21, 2.4, 'W') +
      P('M12 35L17 32.5L17 34.5L12.5 37ZM36 35L31 32.5L31 34.5L35.5 37Z', 'H') + `<ellipse cx="24" cy="38" rx="22.5" ry="9" fill="none" stroke="B" stroke-width="1.3" stroke-dasharray="2.6 2.4"/>`,
    shield: P('M3 39A21 21 0 0 1 45 39L39.5 39A15.5 15.5 0 0 0 8.5 39Z') + P('M8.5 30A18 18 0 0 1 20 20.5L21 23.8A14.5 14.5 0 0 0 11.8 31.4Z', 'H') +
      R(20, 30, 8, 9, 'H', 1.5) + C(24, 26.5, 2.6, 'W') + R(2, 39, 44, 6, 'S', 1) + L('M24 10V14M15 13L17 16.5M33 13L31 16.5', 'B', 1.6),
    hmgnest: P('M3 46L3 39C3 36 5.5 35 9 35L39 35C42.5 35 45 36 45 39L45 46Z', 'S') + L('M13 36V45M24 36V45M35 36V45', 'K', 1) +
      R(7, 20, 15, 8, 'B', 1) + R(4, 21.5, 4, 5, 'S') + R(25, 20.5, 11, 6, 'S', 1) + R(25, 22, 21, 3, 'H') + C(28, 23.5, 1, 'K') + C(31, 23.5, 1, 'K') +
      P('M19 10L25 8.5L26.5 33.5L20.5 35Z') + R(21, 16, 4.6, 2.2, 'K'),
    atnest: P('M5 46L11 36L37 36L43 46Z', 'S') + G('rotate(-16 24 29)', R(10, 23, 20, 13, 'B', 1.5) + R(29, 25.5, 13, 7) + R(41, 23.5, 6, 11, 'H', 1) + R(14, 19.5, 15, 3.6, 'H') + R(13, 27, 6, 4, 'S')) +
      P('M7 22L12 17.5L12 36L7 36Z'),
    barrier: [3, 18, 33].map(x => R(x, 13, 12, 30) + R(x, 13, 12, 5.5, 'H') + P(`M${x + 1.5} 18.5L${x + 5} 13H${x + 7}L${x + 3.5} 18.5ZM${x + 7.5} 18.5L${x + 11} 13H${x + 12}V14.2L${x + 9.5} 18.5Z`, 'K') + R(x - 1, 42, 14, 4, 'S')).join('') +
      P('M22 27L25 25L26 29L23 31ZM36 33L38.5 31.5L39.5 34.5L37 35.5Z', 'K'),
    stormrod: P('M13 46L17 40L31 40L35 46Z') + P('M20.5 40L22 12L26 12L27.5 40Z', 'S') + R(17, 18, 14, 3, 'B') + R(18, 26, 12, 3, 'B') + R(19, 34, 10, 2.6, 'B') +
      C(24, 8.5, 5.4, 'H') + C(24, 8.5, 2.2, 'W') + P('M18.5 7L10.5 12.5L14 13.5L3 22L13.5 16.5L11.5 15.5L19 10.5Z') + P('M29.5 7L37.5 12.5L34 13.5L45 22L34.5 16.5L36.5 15.5L29 10.5Z'),
    /* support weapons */
    mg: tilt(P('M3 21.5L12 18.5L12 29L5 30.5Z', 'S') + R(12, 18, 18, 10, 'B', 1) + R(15, 28, 9, 8, 'S', 1) + R(15, 30.5, 9, 1.8, 'H') + R(30, 20, 12, 6, 'B', 1) +
      C(33.5, 23, 1.2, 'K') + C(37, 23, 1.2, 'K') + C(40.5, 23, 1.2, 'K') + R(42, 21.6, 5, 2.8, 'H') + P('M24 28L28.5 28L26.5 35L22 35Z') + P('M17 18L17 14.5L26 14.5L26 18L24 18L24 16.5L19 16.5L19 18Z', 'H') +
      L('M38 26L35.5 34M39.5 26L42 34', 'B', 1.6)),
    rocket: tilt(P('M2 18L6 19.5L6 28.5L2 30Z', 'S') + R(5, 19, 31, 10, 'B', 1) + R(31, 19, 4.5, 10, 'S') + P('M36 19.8L45 24L36 28.2Z', 'H') +
      R(14, 13, 10, 5, 'H', 1) + R(16, 18, 3, 1.5, 'S') + P('M14 29L19.5 29L17.5 36.5L12 36.5Z', 'S') + R(9, 22, 5, 4, 'H')),
    flame: tilt(R(4, 20.5, 25, 7, 'B', 1) + R(29, 21.5, 6.5, 5, 'S') + R(8, 27.5, 16, 7.5, 'H', 3.5) + R(13, 27.5, 2, 7.5, 'S') + P('M14 34L19 34L17 40L12 40Z', 'S') + P('M2 19L5 20.5L5 27.5L2 29Z', 'S') +
      U('<path d="M35.5 19.5C40 15 44 18 46.5 14.5C46 20 48.5 22 45 26.5C42.5 29.5 39 28.5 35.5 27.5Z"/>') + P('M36 21.5C39 20 42 21.5 44 19.5C43.5 23 44.5 24 42.5 26C40.5 27 38.5 26.5 36 26Z', 'H'), -28),
    rail: tilt(P('M2 20L8 19L8 29L3 30Z', 'S') + R(7, 18.5, 17, 11, 'B', 1) + R(18, 16.5, 28, 3.2) + R(18, 28.2, 28, 3.2) + R(18, 22.4, 29, 3.2, 'W') +
      R(21, 15, 2.4, 18, 'S') + R(27, 15, 2.4, 18, 'S') + R(33, 15, 2.4, 18, 'S') + P('M12 29.5L17 29.5L15 37L10 37Z', 'S') + R(10, 21.5, 6, 3, 'H')),
    gl: tilt(P('M2 19.5L9 18.5L9 28L3 29Z', 'S') + R(8, 18.5, 18, 9, 'B', 1) + R(26, 17, 15, 11, 'B', 1.5) + R(40, 16, 4.5, 13, 'H', 1) + C(20, 30.5, 7, 'H') +
      C(20, 27, 1.6, 'K') + C(16.8, 32, 1.6, 'K') + C(23.2, 32, 1.6, 'K') + R(29, 20, 9, 2, 'S') + P('M10 27.5L15 27.5L13.5 34L9 34Z', 'S')),
    arc: tilt(P('M2 20.5L7 20L7 29L2.5 29.5Z', 'S') + R(6, 20.5, 19, 8.5, 'B', 1) + R(9, 29, 10, 6, 'S', 1) + P('M24 19L35 14.5L36.5 17.5L26.5 22.5Z') + P('M24 30.5L35 35L36.5 32L26.5 27Z') +
      C(27.5, 24.75, 3.8, 'H') + C(27.5, 24.75, 1.6, 'S')) + L('M33 13L37 17L39.5 12L43 16.5L46.5 11', 'H', 1.8) + L('M38.5 26L41 28L44.5 25L47 27.5', 'H', 1.5),
    ccannon: tilt(P('M2 20L6 19L6 31L3 32Z', 'S') + R(5, 18.5, 25, 13, 'B', 2) + R(10, 16.5, 3.2, 17, 'S', 1) + R(16, 16.5, 3.2, 17, 'S', 1) + R(22, 16.5, 3.2, 17, 'S', 1) +
      R(30, 21.5, 8, 7) + P('M14 31.5L19 31.5L17 38L12 38Z', 'S')) + C(40.5, 15.5, 6.2, 'H') + C(40.5, 15.5, 3, 'W') + `<circle cx="40.5" cy="15.5" r="9" fill="none" stroke="B" stroke-width="1.4" stroke-dasharray="2.4 2"/>`,
    tube: G('rotate(-34 24 24)', R(3, 26.5, 40, 8.5, 'S', 1) + R(42, 27.5, 4, 6.5, 'H') + R(1, 27.5, 3, 6.5, 'H') + R(3, 13, 40, 9.5, 'B', 1) + R(42, 14, 4.5, 7.5, 'H', 1) + R(0.5, 14, 3, 7.5, 'H') +
      R(13, 9.5, 8, 3.5, 'H', 0.8) + R(30, 13, 2.5, 9.5, 'H') + P('M16 22.5L21 22.5L19.5 26.5L14.5 26.5Z', 'K')),
    acannon: tilt(P('M2 20L9 18.5L9 30L3 31Z', 'S') + R(8, 18, 20, 12, 'B', 1) + R(28, 21.5, 14, 4.5) + R(41, 19.5, 6, 8.5, 'H', 1) + R(13, 10, 10, 8, 'H', 1) +
      L('M15.5 11V17M18 11V17M20.5 11V17', 'S', 1.1, 'butt') + P('M13 30L18 30L16 37L11 37Z', 'S') + R(30, 20.5, 6, 1.4, 'S')),
    beam: tilt(P('M2 20L7 19.5L7 29L2.5 29.5Z', 'S') + R(6, 19, 19, 10.5, 'B', 2) + R(9, 13, 2.2, 6, 'S') + R(13, 13, 2.2, 6, 'S') + R(17, 13, 2.2, 6, 'S') + R(21, 13, 2.2, 6, 'S') +
      R(25, 20.5, 5, 7.5, 'S', 1) + R(30, 21.6, 17, 5.2, 'B') + R(30, 23, 17, 2.4, 'W') + P('M11 29.5L16 29.5L14 36L9 36Z', 'S')),
    kestrel: tilt(P('M2 18.5L6 19.5L6 29L2 30.5Z', 'S') + R(5, 19, 29, 10, 'B', 1) + P('M34 19L40 21L40 27L34 29Z', 'H') + R(11, 10.5, 11, 8.5, 'S', 1) + R(13, 12.5, 7, 4.5, 'H') +
      P('M13 29L18 29L16.5 36L11 36Z', 'S'), -24, 0.95) + L('M34 3H31V6M42 3H45V6M34 15H31V12M42 15H45V12', 'H', 1.6) + P('M38 6.5L40.5 9L38 11.5L35.5 9Z', 'H'),
    walker: R(15, 4.5, 10, 5.5, 'S', 1) + P('M16 5L18 2.5H23L24.5 5Z', 'H') + P('M12 10L30 10L35 16L35 24L30 28L14 28L9 23L9 14Z') + P('M28 12.5L32.5 17L27 17Z', 'H') +
      R(30, 18.5, 13, 4.2, 'S') + R(42, 19.2, 5, 2.8, 'H') + P('M24 27L29 27L32.5 35.5L28.5 36.5ZM28.5 36.5L32.5 35.5L33.5 43.5L28.5 43.5Z', 'S') + R(25, 42.5, 12, 3.5, 'S', 1) +
      P('M14 27L20 27L16.5 36L11.5 35ZM11.5 35L16.5 36L19 43.5L14 43.5Z') + R(9.5, 42.5, 12, 3.5, 'B', 1) + R(13, 15, 10, 2.4, 'H'),
    rover: P('M4 31L8 21.5L21 18.5L34 18.5L41 24L45.5 27L45.5 32L4 33Z') + L('M13 21.5L17 11.5H30L33.5 18.5', 'B', 2) + R(19.5, 7.5, 15, 2.6, 'H') + R(23, 9.5, 4, 3, 'S') +
      P('M23 20L31 20L36 24.5L23 24.5Z', 'H') + C(12.5, 35, 7, 'S') + C(12.5, 35, 2.6, 'H') + C(37.5, 35, 7, 'S') + C(37.5, 35, 2.6, 'H') + R(40, 28, 5, 2, 'H'),
    /* backpacks */
    jump: P('M14 6L34 6L37 11L37 32L11 32L11 11Z') + R(8, 13, 8, 20, 'S', 2) + R(32, 13, 8, 20, 'S', 2) + P('M8.5 33L15.5 33L14 37L10 37ZM32.5 33L39.5 33L38 37L34 37Z', 'S') +
      R(22, 10, 4, 18, 'H') + P('M10 38L14 38L12 47ZM34 38L38 38L36 47Z', 'H') + R(15, 8, 5, 2, 'H'),
    dog: L('M10 10L38 38M38 10L10 38', 'S', 3.2) + C(9.5, 9.5, 6.2, 'H') + C(38.5, 9.5, 6.2, 'H') + C(9.5, 38.5, 6.2, 'H') + C(38.5, 38.5, 6.2, 'H') +
      C(9.5, 9.5, 1.6, 'K') + C(38.5, 9.5, 1.6, 'K') + C(9.5, 38.5, 1.6, 'K') + C(38.5, 38.5, 1.6, 'K') +
      P('M20 15H28L33 20V28L28 33H20L15 28V20Z') + R(30, 22.4, 15, 3.2, 'H') + C(24, 24, 3.6, 'K') + C(24, 24, 1.6, 'W'),
    supplypack: P('M17 3H31V8.5H28V6H20V8.5H17Z', 'S') + P('M11 8.5H37L40 13V43.5H8V13Z') + R(12, 31, 24, 10, 'S', 1.5) + R(15, 34, 18, 1.6, 'H') +
      P('M20.5 12H27.5V17.5H33V24.5H27.5V30H20.5V24.5H15V17.5H20.5Z', 'H'),
    shieldpack: `<path d="M5 33A19 19 0 0 1 43 33" fill="none" stroke="K" stroke-width="6.6"/><path d="M5 33A19 19 0 0 1 43 33" fill="none" stroke="H" stroke-width="3.6"/>` +
      P('M17 16H31L34 21V44H14V21Z') + R(17, 34, 14, 7, 'S', 1) + C(24, 26, 4, 'H') + C(24, 26, 1.8, 'W') + C(5, 33, 2.2, 'B') + C(43, 33, 2.2, 'B') + C(24, 14, 2, 'B'),
    pavise: P('M10 3L38 3L41 8L41 30L24 46L7 30L7 8Z') + P('M14 7L34 7L36.5 10L36.5 28L24 40L11.5 28L11.5 10Z', 'S') + R(13, 13, 22, 4.5, 'K', 1) + R(14.5, 14.2, 19, 1.4, 'B') +
      P('M17 24L24 20L31 24L31 28L24 24L17 28Z', 'H') + C(11, 7.5, 1.4, 'H') + C(37, 7.5, 1.4, 'H') + C(10.5, 28, 1.4, 'H') + C(37.5, 28, 1.4, 'H'),
    /* supply */
    resupply: P('M10.5 22L10.5 10L14 4L17.5 10L17.5 22ZM20.5 22L20.5 7L24 1L27.5 7L27.5 22ZM30.5 22L30.5 10L34 4L37.5 10L37.5 22Z', 'H') +
      R(10.5, 15, 7, 7, 'S') + R(20.5, 15, 7, 7, 'S') + R(30.5, 15, 7, 7, 'S') + R(3, 21, 42, 24, 'B', 1.5) + R(3, 27, 42, 3.4, 'H') + R(3, 41, 42, 4, 'S') + R(8, 33, 6, 4, 'S') + R(34, 33, 6, 4, 'S'),
    flare: P('M5 18C9 5 39 5 43 18C39 15.5 34.5 16 30.5 18.5C27.5 15.5 20.5 15.5 17.5 18.5C13.5 16 9 15.5 5 18Z', 'H') + P('M5 18C9 5 24 5 24 5C17 7 13 12 11.5 16.5C9.5 16.3 7 16.8 5 18Z', 'B') +
      L('M6.5 18.5L21.5 29M17.5 18.5L22.5 29M30.5 18.5L25.5 29M41.5 18.5L26.5 29', 'B', 1.1) + R(21, 28, 6, 8, 'B', 1) + R(21, 30.5, 6, 1.6, 'H') +
      star(24, 41.5, 7, 2.4, 6, 'H') + C(24, 41.5, 2.4, 'W'),
    /* uplink rewards and mission stratagems */
    nuke: P('M2 47C6 39.5 13.5 37 24 37C34.5 37 42 39.5 46 47Z', 'S') + P('M20 21L28 21L28.5 31C31.5 32.5 34 34.5 36 37L12 37C14 34.5 16.5 32.5 19.5 31Z') +
      P('M7.5 20C7.5 9 15 3.5 24 3.5C33 3.5 40.5 9 40.5 20C37 23.5 31 23 28 21.5C26.5 22.5 21.5 22.5 20 21.5C17 23 11 23.5 7.5 20Z') + P('M12.5 14C14.5 9 19 6.5 24 6.5C20.5 8.5 18 12 17 16Z', 'H') +
      `<ellipse cx="24" cy="28" rx="11" ry="3" fill="none" stroke="H" stroke-width="1.6"/>` + C(24, 13, 2.6, 'W'),
    salvo: P('M4 46L8 38.5L26 38.5L30 46Z', 'S') + R(11, 30, 13, 9, 'B', 1.5) + G('rotate(-38 17 33)', R(17, 29.5, 26, 6.5) + R(42, 28.5, 4, 8.5, 'H') + R(22, 28, 7, 9.5, 'S')) +
      star(41, 10, 6, 2.4, 6, 'H') + C(41, 10, 2.2, 'W') + R(33, 41, 3, 6, 'H', 1) + R(37.5, 41, 3, 6, 'H', 1) + R(42, 41, 3, 6, 'H', 1),
    sunder: R(20.5, 3, 7, 6, 'S', 1) + L('M27.5 5.5C33 4 35 8 39 6', 'H', 1.4) + R(8, 9, 32, 30, 'B', 3) + R(8, 27, 32, 6, 'H') +
      P('M10 27H14L9.5 33H8V30ZM18 27H22L17.5 33H13.5ZM26 27H30L25.5 33H21.5ZM34 27H38L33.5 33H29.5ZM40 29.5V33H37.5Z', 'K') + R(13, 13, 22, 10, 'K', 1.5) +
      P('M16 15.5H20.5V16.8H17.4V17.4H20.5V20.5H16V19.2H19.1V18.6H16ZM22.5 15.5H24V20.5H22.5ZM26 15.5H30.5V20.5H26ZM27.4 16.8V19.2H29.1V16.8Z', 'H') + R(11, 39, 6, 4.5, 'S') + R(31, 39, 6, 4.5, 'S'),
    extract: P('M24 1L35 11.5H29L24 6.8L19 11.5H13Z', 'H') + P('M24 10L35 20.5H29L24 15.8L19 20.5H13Z', 'B') +
      P('M3 33L13 27L33 26L44.5 30.5L44.5 34.5L33 37.5L9 37.5Z') + P('M33 27.5L40.5 30.5L33 31.5Z', 'H') + R(11, 37.5, 9, 4, 'S') + R(27, 37.5, 9, 4, 'S') + R(14, 30, 14, 2.2, 'S') + R(1.5, 29, 4, 6, 'S'),
    reinforce: P('M24 6C13 6 7 13 7 23V31C7 34 9 36 12 37L14 43L20 45H28L34 43L36 37C39 36 41 34 41 31V23C41 13 35 6 24 6Z') +
      P('M11 22H37L35 29L28 31H20L13 29Z', 'K') + R(13, 23.5, 22, 2, 'H') + R(21, 35, 6, 1.6, 'S') + R(20, 38, 8, 1.6, 'S') +
      C(38, 10, 8.5, 'H') + P('M36.2 4.8H39.8V8.2H43.2V11.8H39.8V15.2H36.2V11.8H32.8V8.2H36.2Z', 'B'),
  };
  /* ship modules (Super Destroyer), same 48×48 grid: steel with amber accents */
  const MODS = {
    cannons: P('M3 46C3 37 9 31 18 31C27 31 33 37 33 46Z', 'S') + G('rotate(-32 18 34)', R(16, 27.5, 28, 5.2) + R(16, 34.5, 28, 5.2) + R(43, 26.5, 4, 7.2, 'H') + R(43, 33.5, 4, 7.2, 'H')) + C(18, 37, 4, 'H') + R(1, 44, 34, 3, 'B'),
    targeting: `<circle cx="24" cy="24" r="17" fill="none" stroke="K" stroke-width="6.4"/><circle cx="24" cy="24" r="17" fill="none" stroke="B" stroke-width="3.6"/>` +
      `<circle cx="24" cy="24" r="8.5" fill="none" stroke="K" stroke-width="4.6"/><circle cx="24" cy="24" r="8.5" fill="none" stroke="B" stroke-width="2"/>` +
      L('M24 1V12M24 36V47M1 24H12M36 24H47', 'B', 2.6, 'butt') + C(24, 24, 2.8, 'H') + L('M34 8H40V14', 'H', 1.8) + L('M14 40H8V34', 'H', 1.8),
    hangar: P('M3 46V20C3 11 12 5 24 5C36 5 45 11 45 20V46H38V22C38 16 32 12 24 12C16 12 10 16 10 22V46Z', 'S') + jet(24, 30, 0.72, 0) + C(6.5, 46, 1.6, 'H') + C(41.5, 46, 1.6, 'H') + L('M15 46H33', 'H', 1.6, 'butt', '3 2'),
    armory: R(4, 40, 40, 6, 'S', 1) + C(13, 30, 7.5) + R(10, 19, 6, 5, 'S') + R(9.5, 30, 7, 2.2, 'H') + P('M14 19L19 16.5L20 18L15.5 21Z', 'H') +
      P('M25 40V17L28.5 9L32 17V40Z') + R(25, 30, 7, 2.2, 'H') + P('M35 40V19L38.5 11L42 19V40Z') + R(35, 30, 7, 2.2, 'H') + R(25, 36, 7, 4, 'S') + R(35, 36, 7, 4, 'S'),
    engineering: P('M21 3H27L28 8.5L32.5 10.4L37.1 7.2L40.8 10.9L37.6 15.5L39.5 20L45 21V27L39.5 28L37.6 32.5L40.8 37.1L37.1 40.8L32.5 37.6L28 39.5L27 45H21L20 39.5L15.5 37.6L10.9 40.8L7.2 37.1L10.4 32.5L8.5 28L3 27V21L8.5 20L10.4 15.5L7.2 10.9L10.9 7.2L15.5 10.4L20 8.5Z') +
      C(24, 24, 9, 'S') + C(24, 24, 4.2, 'K') + G('rotate(-45 24 24)', R(21.5, 6, 5, 36, 'H', 1.5) + P('M19 3H29V10H26.5V6H21.5V10H19Z', 'H')),
    robotics: P('M6 46L9 39H25L28 46Z', 'S') + R(13, 33, 10, 6, 'S') + L('M18 35L13 18L32 9', 'B', 6) + C(18, 35, 4, 'H') + C(13, 18, 3.6, 'H') + C(32, 9, 3.2, 'H') +
      P('M34 6L44 3L45 6L37 9L44 12L43 15L33 12Z', 'B'),
    hellpod: P('M24 47C28 42 32 33 32 24V12L28 7H20L16 12V24C16 33 20 42 24 47Z') + R(16, 18, 16, 3, 'H') + R(16, 26, 16, 2, 'S') + P('M16 12L9 8V20L16 22ZM32 12L39 8V20L32 22Z', 'S') +
      P('M20 7L22 1H26L28 7Z', 'S') + L('M10 3L13 0M38 3L35 0', 'H', 1.6) + C(24, 13, 2.4, 'H'),
    medical: P('M17 4H31V17H44V31H31V44H17V31H4V17H17Z') + P('M20 7H28V20H41V23H25V7Z', 'H') + G('rotate(45 24 24)', R(21.5, 15, 5, 18, 'K', 1) + R(22.5, 17, 3, 13, 'H')),
    logistics: P('M4 22L16 16L28 22L16 28Z', 'H') + P('M4 22V36L16 42V28Z') + P('M28 22V36L16 42V28Z', 'S') + P('M20 12L32 6L44 12L32 18Z', 'H') + P('M20 12V26L32 32V18Z') + P('M44 12V26L32 32V18Z', 'S') +
      L('M10 19L22 25M26 9L38 15', 'K', 1),
    scramblers: P('M7 40A17 17 0 0 1 31 16Z', 'B') + L('M19 28L29 18', 'S', 2.4) + C(30, 17, 2.4, 'H') + P('M12 40L8 47H28L24 40Z', 'S') +
      L('M34 8L37 11L35 13L39 16M38 4L41 7.5L39 9.5L44 13M42 1L45 5', 'H', 1.8) + L('M33 29L45 41M45 29L33 41', 'H', 2.6),
    bridge: P('M2 30L12 23H36L44 26.5H47V33.5H44L36 37H12Z') + P('M17 23V15H30V23Z', 'S') + R(21, 10, 3, 5, 'S') + R(19, 17, 9, 2.4, 'H') + R(9, 29, 32, 2, 'S') + C(40, 30, 1.6, 'H') + C(34, 30, 1.6, 'H') +
      P('M2 30L12 23H14L5.5 30Z', 'H'),
  };
  /* boosters */
  const BOOS = {
    vitals: P('M24 3L41 9V23C41 33 34 41 24 46C14 41 7 33 7 23V9Z') + P('M24 37C19 33 14 29 14 23C14 19.5 16.5 17 19.5 17C21.5 17 23 18 24 19.5C25 18 26.5 17 28.5 17C31.5 17 34 19.5 34 23C34 29 29 33 24 37Z', 'H'),
    lungs: R(22, 4, 4, 14, 'S') + P('M22 16C17 14 9 17 7 27C5 37 8 44 14 44C19 44 22 40 22 33Z') + P('M26 16C31 14 39 17 41 27C43 37 40 44 34 44C29 44 26 40 26 33Z') +
      L('M12 28L16 25M11 34L17 31M36 28L32 25M37 34L31 31', 'H', 1.8),
    packed: P('M24 46C29 41 33 33 33 25V14L29 9H19L15 14V25C15 33 19 41 24 46Z') + R(15, 20, 18, 2.6, 'S') + P('M18.5 33V26L20.5 22.5L22.5 26V33ZM25.5 33V26L27.5 22.5L29.5 26V33Z', 'H') + C(24, 14, 2.2, 'H') +
      P('M36 4H40V8H44V12H40V16H36V12H32V8H36Z', 'H'),
    budget: P('M15 8C9 8 6 12 6 17V21C6 23 7 24 9 25L10 29H20L21 25C23 24 24 23 24 21V17C24 12 21 8 15 8Z', 'S') + P('M33 8C27 8 24 12 24 17V21C24 23 25 24 27 25L28 29H38L39 25C41 24 42 23 42 21V17C42 12 39 8 33 8Z', 'S') +
      P('M24 15C17 15 13 20 13 26V31C13 33.5 14.5 35 17 36L18.5 41H29.5L31 36C33.5 35 35 33.5 35 31V26C35 20 31 15 24 15Z') + R(15.5, 24, 17, 4, 'K') + R(17, 25.2, 14, 1.6, 'H') + P('M36 34H40V38H44V42H40V46H36V42H32V38H36Z', 'H'),
    surefoot: P('M14 4H28V24L40 29C43 30 44 32 44 35V38H8V24L14 21Z') + R(8, 38, 36, 5, 'S', 1) + L('M12 43V46M19 43V46M26 43V46M33 43V46M40 43V46', 'H', 2, 'butt') + R(14, 10, 14, 3, 'H') + R(14, 16, 14, 2, 'S'),
    lastwind: C(30, 7, 4.5) + P('M28 13L20 18L14 16L12 19L20 22.5L23 20L25.5 28L19 34L12 33L11 37L21 38.5L28.5 31.5L33 38L31.5 45H35.5L38 37L32 27L34 19L38 23L44 23L44 20L39 19.5L34 13Z') +
      P('M8 30C6.5 28.5 4 27 4 24.5C4 23 5 22 6.5 22C7.3 22 8 22.5 8 23C8 22.5 8.7 22 9.5 22C11 22 12 23 12 24.5C12 27 9.5 28.5 8 30Z', 'H'),
    muffle: R(18, 26, 12, 20, 'S', 2) + R(22.5, 6, 3, 21, 'B') + C(24, 6, 3, 'H') + L('M14 12A12 12 0 0 1 14 28M34 12A12 12 0 0 0 34 28M9 7A19 19 0 0 1 9 33M39 7A19 19 0 0 0 39 33', 'B', 2) +
      L('M6 44L42 4', 'H', 3),
    sense: `<circle cx="24" cy="26" r="19" fill="none" stroke="B" stroke-width="1.6" stroke-dasharray="3 2.6"/><circle cx="24" cy="26" r="12.5" fill="none" stroke="B" stroke-width="1.6"/>` +
      P('M19 6H29V9H27.5V18L34 31C35.5 34 34 36 31 36H17C14 36 12.5 34 14 31L20.5 18V9H19Z') + P('M16.5 30H31.5L33 33C33.5 34.2 33 35 31.5 35H16.5C15 35 14.5 34.2 15 33Z', 'H') + C(39, 11, 3, 'H'),
    pilot: P('M3 30L12 23L31 22L42 26.5L45 30.5L42 34L31 36L9 36Z') + P('M31 23.5L39 26.5L31 28.5Z', 'H') + R(13, 36, 8, 3.5, 'S') + R(26, 36, 8, 3.5, 'S') +
      L('M2 15H14M6 9H20M2 41H12', 'H', 2) + `<circle cx="34" cy="12" r="8" fill="H"/><path d="M34 7V12L37.5 14" fill="none" stroke="K" stroke-width="2" stroke-linecap="round"/>`,
    rush: G('rotate(45 24 24)', R(20, 4, 8, 6, 'S', 1) + R(18.5, 10, 11, 22, 'B', 2) + R(18.5, 18, 11, 2, 'S') + R(22.5, 32, 3, 6, 'S') + R(23.3, 38, 1.4, 8, 'H') + R(21, 13, 6, 4, 'H')) +
      P('M38 4L31 16H36.5L33 27L42 13H36.5L40 4Z', 'H'),
  };
  const ICON_FAM = {};
  for (const k in MODS) ICON_FAM[k] = 'module';
  for (const k in BOOS) ICON_FAM[k] = 'booster';
  /* a neutral glyph for anything unknown: a hex plate with a question chevron, never an empty box */
  const FALLBACK = P('M24 3L42 13.5V34.5L24 45L6 34.5V13.5Z', 'S') + P('M24 9L37 16.5V31.5L24 39L11 31.5V16.5Z') +
    P('M19 19C19 15.5 21 14 24 14C27 14 29.5 15.8 29.5 19C29.5 22.5 25.5 23 25.5 26.5H22.5C22.5 21.5 26.5 21 26.5 19C26.5 17.6 25.5 17 24 17C22.5 17 22 17.8 22 19ZM22.5 29H25.5V32H22.5Z', 'H');

  function paint(svg, fam) { // swap the fill tokens for the family colours
    const map = { B: fam.c, S: fam.s, H: fam.h, K: INK, W: '#ffffff' };
    return svg.replace(/(fill|stroke)="([BSHKW])"/g, (m, a, t) => a + '="' + map[t] + '"');
  }
  function iconSvg(body, fam, o, kind) {
    o = o || {};
    const sz = o.size == null ? 48 : o.size, id = uid('t');
    const tile = o.tile ? `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c222b"/><stop offset="1" stop-color="#0b0e12"/></linearGradient></defs>` +
      `<rect x=".5" y=".5" width="47" height="47" rx="2.5" fill="url(#${id})" stroke="${fam.c}" stroke-opacity=".38"/><rect x="2" y="44.5" width="44" height="2" fill="${fam.c}" opacity=".55"/>` : '';
    const inner = `<g stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" paint-order="stroke">${paint(body, fam)}</g>`;
    return `<svg class="ma-ico ma-${kind}${o.cls ? ' ' + esc(o.cls) : ''}" viewBox="0 0 48 48" width="${sz}" height="${sz}" xmlns="http://www.w3.org/2000/svg"` +
      ` role="img" aria-label="${esc(o.title || '')}"${o.title ? '' : ' aria-hidden="true"'}>` + tile +
      (o.tile ? `<g transform="translate(24 24) scale(.8) translate(-24 -24)">${inner}</g>` : inner) + '</svg>';
  }
  function stratName(id) { return CB()[id] ? CB()[id].name : id === 'reinforce' ? 'Reinforce' : ''; }
  function getStratagemIcon(id, o) {
    const f = stratagemFamily(id), body = ICONS[id] || ICONS[(CB()[id] || {}).icon || ''] || FALLBACK;
    return iconSvg(body, f, Object.assign({ title: stratName(id) }, o), 'strat');
  }
  function getModuleIcon(id, o) { return iconSvg(MODS[id] || FALLBACK, FAM.module, Object.assign({ title: (typeof SHIP_MODULES !== 'undefined' && (SHIP_MODULES.find(m => m.id === id) || {}).name) || '' }, o), 'mod'); }
  function getBoosterIcon(id, o) { return iconSvg(BOOS[id] || FALLBACK, FAM.booster, Object.assign({ title: (typeof BOOSTERS !== 'undefined' && BOOSTERS[id] && BOOSTERS[id].name) || '' }, o), 'boost'); }

  /* ---------- the terminal emblem: a trooper's helmet, front view, star on the brow (one colour, cut-outs) ---------- */
  const EMBLEM_D = 'M24 3C13.5 3 7 10 7 20.5V30C7 33.4 9.2 35.4 12 36.4L14 42.6L20 45H28L34 42.6L36 36.4C38.8 35.4 41 33.4 41 30V20.5C41 10 34.5 3 24 3Z' +
    'M10.6 19.4H37.4L35.2 27.2L28.4 29.4H19.6L12.8 27.2Z' + // visor slit
    'M24 7.8L25.4 11.6L29.4 11.7L26.2 14.1L27.4 18L24 15.7L20.6 18L21.8 14.1L18.6 11.7L22.6 11.6Z' + // brow star
    'M19.4 33.4H21.4V39.6H19.4ZM23 33.4H25V40.4H23ZM26.6 33.4H28.6V39.6H26.6Z'; // breathing slots
  function getEmblem(o) {
    o = o || {};
    const sz = o.size == null ? 28 : o.size;
    return `<svg class="ma-emblem${o.cls ? ' ' + esc(o.cls) : ''}" viewBox="0 0 48 48" width="${sz}" height="${sz}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
      `<path fill="currentColor" fill-rule="evenodd" d="${EMBLEM_D}"/><path d="M12 21.2H36" stroke="currentColor" stroke-opacity=".35" stroke-width=".8"/></svg>`;
  }

  /* ---------- small UI glyphs (24×24) for the header, rows and buttons ---------- */
  const GLYPH = {
    lock: '<path fill="currentColor" fill-rule="evenodd" d="M7 10V7.5a5 5 0 0 1 10 0V10h1.5a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2.6 0h4.8V7.5a2.4 2.4 0 0 0-4.8 0zM12 13.2a1.8 1.8 0 0 0-1 3.3V19h2v-2.5a1.8 1.8 0 0 0-1-3.3z"/>',
    check: '<path fill="currentColor" d="M3 12.6l2.6-2.6 4.2 4.2L18.4 5.6 21 8.2 9.8 19.4z"/>',
    req: '<rect x="1" y="1" width="22" height="22" rx="2" fill="#f5b82e"/><path fill="#16120a" fill-rule="evenodd" d="M6 5h9l3 3v11H6zm2 4v1.6h8V9zm0 3.6v1.6h8v-1.6zm0 3.6v1.6h5v-1.6z"/>',
    medal: '<rect x="1" y="1" width="22" height="22" rx="2" fill="#38bdf8"/><path fill="#06202e" d="M7.5 3h3l1.5 4 1.5-4h3l-2.6 6.2A5.6 5.6 0 1 1 10.1 9.2z"/><path fill="#38bdf8" d="M12 11.2l1 2.2 2.4.2-1.8 1.6.6 2.4-2.2-1.3-2.2 1.3.6-2.4-1.8-1.6 2.4-.2z"/>',
    'sample-c': '<circle cx="12" cy="12" r="10.5" fill="#22c55e"/><path fill="#052e14" d="M10 5h4v1.4h-.8v4.2l3.6 6.4c.6 1.2 0 2-1.2 2H8.4c-1.2 0-1.8-.8-1.2-2l3.6-6.4V6.4H10z"/><path fill="#86efac" d="M9 15.2h6l1 1.8H8z"/>',
    'sample-r': '<path fill="#fb923c" d="M12 1.5l9.5 5.2v10.6L12 22.5l-9.5-5.2V6.7z"/><path fill="#7c2d12" d="M12 12.2l9.5-5.5v10.6L12 22.5z" opacity=".55"/><path fill="#fed7aa" d="M12 1.5l9.5 5.2-9.5 5.5-9.5-5.5z" opacity=".85"/>',
    'sample-s': '<path fill="#e879f9" d="M12 1l3 6-3 9-3-9zM5.5 7l3.5 4-1 8-4-5zM18.5 7l1.5 7-4 5-1-8z"/><path fill="#fdf4ff" d="M12 1l1.4 6L12 11 10.6 7z"/><path fill="#a21caf" d="M5 20h14v2H5z"/>',
    xp: '<path fill="currentColor" d="M12 2l9 5v3l-9-5-9 5V7zM12 9l9 5v3l-9-5-9 5v-3zM12 16l9 5v1.5L12 18l-9 4.5V21z"/>',
    star: '<path fill="currentColor" d="M12 1.5l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.6l-6.4 3.5L7 14l-5.3-5 7.2-.9z"/>',
    'arrow-U': '<path fill="currentColor" d="M12 3l9 15H3z"/>',
    'arrow-D': '<path fill="currentColor" d="M12 21L3 6h18z"/>',
    'arrow-L': '<path fill="currentColor" d="M3 12l15-9v18z"/>',
    'arrow-R': '<path fill="currentColor" d="M21 12L6 21V3z"/>',
  };
  function getUiGlyph(name, o) {
    o = o || {};
    const sz = o.size == null ? 16 : o.size;
    return `<svg class="ma-glyph ma-g-${esc(name)}${o.cls ? ' ' + esc(o.cls) : ''}" viewBox="0 0 24 24" width="${sz}" height="${sz}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
      (GLYPH[name] || GLYPH.star) + '</svg>';
  }
  /* a stratagem code as triangle glyphs; typed: how many are already entered (drawn amber), the next one is outlined */
  function arrowGlyphs(code, o) {
    o = o || {};
    const sz = o.size == null ? 12 : o.size, typed = o.typed | 0;
    let s = '<span class="ma-arrows" style="display:inline-flex;gap:2px;align-items:center">';
    for (let i = 0; i < String(code).length; i++) {
      const k = String(code)[i], col = i < typed ? '#f5b82e' : '#e2e8f0', nx = o.typed != null && i === typed;
      s += `<svg viewBox="0 0 24 24" width="${sz}" height="${sz}" style="color:${col}${nx ? ';filter:drop-shadow(0 0 2px #f5b82e)' : ''}" aria-hidden="true">${GLYPH['arrow-' + k] || GLYPH['arrow-U']}</svg>`;
    }
    return s + '</span>';
  }

  /* placeholders replaced below by the weapon renders and the preview engine */
  let WEAPON_ART = null, PREVIEW = null;
  function getWeaponRender(id, o) { return WEAPON_ART ? WEAPON_ART.render(id, o || {}) : iconSvg(FALLBACK, FAM.none, o, 'wpn'); }
  function startPreview(canvas, spec) { return PREVIEW ? PREVIEW.start(canvas, spec) : { set() {}, stop() {} }; }

  const MENU_ART = {
    INK, FAM, ICONS, MODS, BOOS, FALLBACK, uid, esc, paint, iconSvg,
    stratagemIds() { return (typeof CALLINS !== 'undefined' ? CALLINS.map(c => c.id) : Object.keys(ICONS)).concat('reinforce'); },
    moduleIds() { return typeof SHIP_MODULES !== 'undefined' ? SHIP_MODULES.map(m => m.id) : Object.keys(MODS); },
    boosterIds() { return typeof BOOSTERS !== 'undefined' ? Object.keys(BOOSTERS) : Object.keys(BOOS); },
    weaponIds() { return WEAPON_ART ? WEAPON_ART.ids() : []; },
    glyphIds() { return Object.keys(GLYPH); },
    setWeaponArt(w) { WEAPON_ART = w; }, setPreview(p) { PREVIEW = p; },
    hasIcon(id) { return !!ICONS[id] || !!ICONS[(CB()[id] || {}).icon || '']; },
  };
  Object.assign(window, { MENU_ART, stratagemFamily, getStratagemIcon, getModuleIcon, getBoosterIcon, getEmblem, getUiGlyph, arrowGlyphs, getWeaponRender, weaponRenderHtml: getWeaponRender, startPreview });
})();

/* ===================== weapon renders: layered metal, polymer and paint, lit from the top ===================== */
(() => {
  'use strict';
  const A = MENU_ART;
  /* materials: vertical gradients per part (objectBoundingBox), so every block shades on its own like a bevelled plate */
  const MAT = {
    gm: [[0, '#79848f'], [0.1, '#4c5661'], [0.48, '#272d34'], [1, '#0c0f12']], // gunmetal
    st: [[0, '#f0f4f7'], [0.18, '#b2bcc6'], [0.52, '#5f6974'], [1, '#232930']], // bright steel (barrels, slides)
    bk: [[0, '#4a525c'], [0.12, '#2c3239'], [0.6, '#16191d'], [1, '#07080a']], // black polymer
    gr: [[0, '#3c424a'], [0.5, '#1b1e22'], [1, '#08090b']], // rubber grip
    yl: [[0, '#fff0a6'], [0.22, '#f8c63c'], [0.68, '#c98a12'], [1, '#6e4604']], // industrial yellow
    ol: [[0, '#97a668'], [0.28, '#66733c'], [0.72, '#3d4623'], [1, '#1a1f0d']], // olive drab
    rd: [[0, '#ff9a7c'], [0.28, '#dc4a30'], [0.72, '#8c2213'], [1, '#430d06']], // signal red
    og: [[0, '#ffc08a'], [0.28, '#e66f2c'], [0.72, '#96380e'], [1, '#481805']], // incendiary orange
    bl: [[0, '#9ad9ff'], [0.28, '#3d98cf'], [0.72, '#1a5580'], [1, '#0a253a']], // blue enamel
    wt: [[0, '#ffffff'], [0.25, '#e1e7ec'], [0.7, '#99a4ae'], [1, '#4c5661']], // white ceramic
    sg: [[0, '#c3cad1'], [0.3, '#8a939d'], [0.72, '#545c66'], [1, '#262b31']], // smoke grey paint
    cu: [[0, '#ffe6b8'], [0.3, '#dca35a'], [0.72, '#8a5a22'], [1, '#3a240b']], // brass / copper
    gl: [[0, '#d8f6ff'], [0.4, '#3d8db5'], [1, '#062436']], // optic glass
    cy: [[0, '#f2fdff'], [0.4, '#8ae8ff'], [1, '#1aa3d4']], // emissive cyan
    or: [[0, '#fff4cc'], [0.4, '#ffba4a'], [1, '#e0560c']], // emissive orange
  };
  const n2 = v => Math.round(v * 10) / 10;
  /* path builders */
  const rr = (x, y, w, h, r = 0) => { r = Math.min(r, w / 2, h / 2); return r ? `M${n2(x + r)} ${y}H${n2(x + w - r)}A${r} ${r} 0 0 1 ${x + w} ${n2(y + r)}V${n2(y + h - r)}A${r} ${r} 0 0 1 ${n2(x + w - r)} ${y + h}H${n2(x + r)}A${r} ${r} 0 0 1 ${x} ${n2(y + h - r)}V${n2(y + r)}A${r} ${r} 0 0 1 ${n2(x + r)} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`; };
  const ch = (x, y, w, h, c = 2) => `M${x + c} ${y}H${x + w - c}L${x + w} ${y + c}V${y + h - c}L${x + w - c} ${y + h}H${x + c}L${x} ${y + h - c}V${y + c}Z`;
  const pg = (...p) => { let d = ''; for (let i = 0; i < p.length; i += 2) d += (i ? 'L' : 'M') + p[i] + ' ' + p[i + 1]; return d + 'Z'; };
  const el = (cx, cy, rx, ry) => `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`;
  /* detail builders (raw svg with explicit colours) */
  const DK = '#06080a';
  const ln = (x1, y1, x2, y2, c = DK, w = 0.9, o = 1) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linecap="round"/>`;
  const pth = (d, c = DK, w = 0.9, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-opacity="${o}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const fl = (d, c, o = 1) => `<path d="${d}" fill="${c}"${o < 1 ? ` fill-opacity="${o}"` : ''}/>`;
  const slots = (x, y, n, gap, w, h, vert) => { let s = ''; for (let i = 0; i < n; i++) { const X = vert ? x : x + i * gap, Y = vert ? y + i * gap : y; s += fl(rr(X, Y, w, h, Math.min(w, h) / 2), DK) + ln(X + 0.6, Y + h, X + w - 0.6, Y + h, '#ffffff', 0.5, 0.22); } return s; };
  const holes = (x, y, n, gap, r) => { let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${x + i * gap}" cy="${y}" r="${r}" fill="${DK}"/><path d="M${x + i * gap - r * 0.7} ${y + r * 0.75}A${r} ${r} 0 0 0 ${x + i * gap + r * 0.7} ${y + r * 0.75}" stroke="#fff" stroke-opacity=".25" stroke-width=".5" fill="none"/>`; return s; };
  const bolt = (x, y, r = 1.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#1a1f25"/><circle cx="${x - r * 0.3}" cy="${y - r * 0.3}" r="${r * 0.45}" fill="#c9d2db" fill-opacity=".8"/>`;
  const txt = (x, y, s, fs = 5, c = '#e8edf3', o = 0.75, a = 'start') => `<text x="${x}" y="${y}" fill="${c}" fill-opacity="${o}" font-family="'JetBrains Mono','Barlow Condensed',monospace" font-weight="700" font-size="${fs}" letter-spacing=".4" text-anchor="${a}">${s}</text>`;
  const hz = (x, y, w, h) => { const id = A.uid('h'); let s = `<clipPath id="${id}"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath><g clip-path="url(#${id})"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f5b82e"/>`;
    for (let i = -h; i < w + h; i += 7) s += `<path d="M${n2(x + i)} ${y + h}L${n2(x + i + h)} ${y}H${n2(x + i + h + 3.2)}L${n2(x + i + 3.2)} ${y + h}Z" fill="#14110a" fill-opacity=".9"/>`; return s + '</g>'; };
  const shine = (x1, y1, x2, o = 0.45) => ln(x1, y1, x2, y1, '#ffffff', 0.7, o); // a lit top edge
  const glow = (cx, cy, r, c) => `<circle cx="${cx}" cy="${cy}" r="${r * 2.2}" fill="${c}" fill-opacity=".18"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}"/><circle cx="${cx - r * 0.25}" cy="${cy - r * 0.25}" r="${r * 0.4}" fill="#fff"/>`;

  /* ---------- the weapons: parts [d, material, slot tag], det = details, det2 = details per slot tag, anchors for attachments ---------- */
  const W = {};
  /* AR-7 Rifle: skeleton stock, slab receiver with a yellow side plate, vented handguard */
  W.rifle = { box: [0, 6, 282, 102], parts: [
    [rr(1, 32, 8, 36, 2.5), 'gr'],
    [pg(7, 34, 50, 29, 62, 29, 62, 58, 48, 58, 14, 67, 7, 67) + pg(17, 42, 47, 38, 47, 50, 19, 57), 'bk', 0, 1],
    [ch(58, 23, 100, 20, 3), 'gm'],
    [pg(60, 42, 152, 42, 152, 58, 130, 62, 100, 62, 88, 58, 60, 58), 'gm'],
    [ch(76, 27, 46, 11, 2), 'yl'],
    [rr(68, 18, 80, 5, 1), 'bk'],
    [pg(90, 58, 106, 58, 101, 93, 87, 93, 84, 87), 'gr'],
    [ch(158, 25, 68, 25, 3), 'bk'],
    [rr(204, 19, 14, 6, 1.5), 'gm'],
    [rr(226, 33, 40, 6.5, 1), 'st'],
    [pg(119, 58, 137, 58, 142, 91, 143, 97, 136, 99, 125, 101, 121, 99, 120, 94), 'bk', 'mag'],
    [ch(76, 11, 11, 8, 1.5) + ch(138, 11, 6, 8, 1), 'bk', 'optic'],
    [ch(264, 30, 15, 12.5, 2), 'gm', 'muzzle'],
  ], det: () => slots(166, 31, 5, 11, 7, 3) + slots(166, 40, 5, 11, 7, 3) + fl(rr(126, 28, 22, 8, 1), DK) + ln(127, 35, 147, 35, '#fff', 0.5, 0.2) + fl(rr(148, 30, 9, 4, 1), '#f5b82e') +
    txt(80, 35.5, 'AR-7', 6, '#1a1405', 0.9) + bolt(66, 48) + bolt(146, 48) + bolt(170, 46) + bolt(218, 46) + pth('M88 62Q95 74 110 70L114 62', '#2a3038', 2) + ln(71, 20.5, 146, 20.5, '#0a0c0f', 1.2, 1) +
    [74, 80, 86, 92, 98, 104, 110, 116, 122, 128, 134, 140].map(x => ln(x, 18.6, x, 22.4, '#05070a', 1.2)).join('') + shine(60, 23.8, 156) + shine(160, 25.8, 224) + shine(227, 33.8, 264, 0.6) + fl(rr(205.5, 20.5, 11, 2, 1), '#f5b82e', 0.8),
  det2: { mag: pth('M120 70L141 69M121 80L142 79', DK, 0.8, 0.8) + fl(pg(122, 95, 141, 93, 142, 97, 136, 99, 125, 100.5, 122, 99), '#f5b82e', 0.85), muzzle: ln(268, 33, 268, 39, DK, 1.4) + ln(272, 33, 272, 39, DK, 1.4) + ln(276, 33, 276, 39, DK, 1.4), optic: fl(rr(80, 13, 3, 3, 0.5), '#ff7a3a') },
  anchor: { rail: [68, 148, 18, 108], muz: [266, 36], mag: [119, 58], und: [196, 50] } };

  /* SG-8 Scattergun: pump action, barrel over a magazine tube, shell carrier with red shells */
  W.shotgun = { box: [0, 12, 288, 94], parts: [
    [rr(1, 33, 8, 36, 2.5), 'gr'],
    [pg(7, 35, 62, 29, 68, 29, 68, 56, 58, 56, 12, 70, 7, 70), 'bk'],
    [ch(66, 24, 72, 29, 3), 'gm'],
    [ch(78, 30, 40, 14, 2), 'yl'],
    [pg(86, 52, 102, 52, 96, 88, 82, 88, 79, 82), 'gr'],
    [rr(136, 37, 104, 9.5, 4.5), 'gm'],
    [rr(136, 27, 142, 9, 1.5), 'st'],
    [ch(170, 33, 50, 17, 4), 'bk'],
    [rr(120, 20, 12, 5, 1.5), 'bk', 'optic'],
    [ch(273, 25, 9, 13, 1.5), 'gm', 'muzzle'],
  ], det: () => [0, 1, 2, 3].map(i => fl(rr(81 + i * 9, 32, 7, 10, 2), '#b8321e') + fl(rr(81 + i * 9, 39, 7, 3, 1), '#e1b064')).join('') +
    [176, 182, 188, 194, 200, 206, 212].map(x => ln(x, 35, x, 48, '#05070a', 1.6) + ln(x + 1.4, 35, x + 1.4, 48, '#fff', 0.5, 0.18)).join('') +
    holes(146, 31.5, 9, 13, 1.4) + fl(rr(70, 27, 14, 6, 1), DK) + txt(120, 50, 'SG-8', 5.5, '#c8d0d8', 0.6) + bolt(74, 48) + bolt(130, 48) + bolt(232, 41.5) +
    pth('M84 53Q90 65 104 62L108 53', '#2a3038', 2) + shine(68, 24.8, 136) + shine(137, 27.8, 276, 0.65) + ln(137, 37.8, 238, 37.8, '#fff', 0.6, 0.35) + `<circle cx="276" cy="25.5" r="1.6" fill="#ffd36b"/>`,
  det2: { muzzle: ln(276, 28, 276, 35, DK, 1.2) },
  anchor: { rail: [96, 134, 24, 116], muz: [280, 31.5], mag: [106, 53], und: [195, 50] } };

  /* SMG-9 Ranger: compact receiver, perforated shroud, long straight magazine, folding wire stock */
  W.smg = { box: [0, 8, 208, 108], parts: [
    [rr(6, 33, 7, 28, 2), 'gr'],
    [rr(10, 35, 34, 4.5, 1) + rr(10, 52, 34, 4.5, 1), 'bk'],
    [ch(40, 25, 94, 27, 3), 'gm'],
    [pg(60, 45, 122, 45, 118, 53, 64, 53), 'yl'],
    [rr(52, 20, 72, 5, 1), 'bk'],
    [pg(64, 52, 80, 52, 74, 88, 60, 88, 57, 82), 'gr'],
    [ch(134, 27, 42, 21, 3), 'bk'],
    [rr(176, 34, 16, 6.5, 1), 'st'],
    [pg(98, 52, 113, 52, 115, 106, 100, 106), 'bk', 'mag'],
    [ch(58, 13, 9, 8, 1.5) + ch(116, 13, 6, 8, 1), 'bk', 'optic'],
    [ch(190, 31, 11, 12, 2), 'gm', 'muzzle'],
  ], det: () => holes(143, 34, 4, 8, 1.8) + holes(143, 41, 4, 8, 1.8) + fl(rr(84, 29, 24, 7, 1), DK) + fl(rr(108, 30, 8, 4, 1), '#f5b82e') + txt(64, 51, 'SMG-9', 5, '#1a1405', 0.85) +
    bolt(46, 46) + bolt(128, 46) + pth('M66 53Q71 64 84 61L88 53', '#2a3038', 2) + shine(42, 25.8, 132) + shine(136, 27.8, 174) + shine(177, 34.8, 190, 0.6) +
    [56, 62, 68, 74, 80, 86, 92, 98, 104, 110, 116].map(x => ln(x, 20.6, x, 24.4, '#05070a', 1.1)).join(''),
  det2: { mag: fl(pg(100, 100, 115, 100, 115, 106, 100, 106), '#f5b82e', 0.85) + pth('M101 62H113M101 74H114M101 86H114', DK, 0.7, 0.7), muzzle: ln(194, 34, 194, 40, DK, 1.3) + ln(197.5, 34, 197.5, 40, DK, 1.3) },
  anchor: { rail: [52, 124, 20, 88], muz: [192, 37], mag: [98, 52], und: [155, 48] } };

  /* MR-3 Marksman: thumbhole stock, long fluted barrel, scope as standard, folded bipod */
  W.dmr = { box: [0, 2, 320, 84], parts: [
    [rr(1, 30, 8, 42, 2.5), 'gr'],
    [pg(7, 32, 72, 27, 80, 27, 80, 57, 66, 57, 50, 72, 9, 74, 7, 70) + pg(40, 44, 60, 41, 56, 55, 46, 61, 40, 58), 'bk', 0, 1],
    [ch(28, 24, 32, 6, 2), 'yl'],
    [ch(78, 25, 86, 23, 3), 'gm'],
    [rr(82, 41, 78, 3.5, 1), 'yl'],
    [pg(98, 48, 113, 48, 108, 79, 95, 79, 93, 74), 'gr'],
    [ch(164, 26, 86, 19, 3), 'bk'],
    [rr(250, 31.5, 54, 6.5, 1), 'st'],
    [rr(196, 45, 44, 3.5, 1), 'gm'],
    [rr(90, 20, 70, 5, 1), 'bk'],
    [pg(125, 48, 143, 48, 145, 73, 127, 73), 'bk', 'mag'],
    [rr(98, 7, 56, 8, 4) + rr(92, 5, 10, 12, 2.5) + rr(146, 4.5, 13, 13, 3) + rr(104, 14, 6, 6, 1) + rr(138, 14, 6, 6, 1), 'bk', 'optic'],
    [ch(302, 28.5, 13, 13, 2), 'gm', 'muzzle'],
  ], det: () => slots(172, 31, 6, 12, 8, 3) + ln(252, 33.6, 302, 33.6, DK, 0.7, 0.8) + ln(252, 36, 302, 36, DK, 0.7, 0.8) + fl(rr(122, 30, 26, 7, 1), DK) + txt(84, 37, 'MR-3', 6, '#c8d0d8', 0.55) +
    bolt(86, 50) + bolt(156, 32) + bolt(236, 41) + pth('M98 49Q104 60 118 58L121 49', '#2a3038', 2) + shine(80, 25.8, 162) + shine(166, 26.8, 248) + shine(251, 32.3, 302, 0.65) +
    pth('M240 47L246 50', '#4c5661', 2),
  det2: { mag: fl(pg(127, 69, 145, 69, 145, 73, 127, 73), '#f5b82e', 0.85), optic: `<ellipse cx="158.5" cy="11" rx="1.4" ry="5" fill="#7fd8ff" fill-opacity=".9"/>` + fl(rr(118, 7, 3, 8), '#f5b82e', 0.9) + fl(rr(122, 3.5, 6, 3.5, 1), '#2c3239') + shine(100, 7.8, 144, 0.4),
    muzzle: ln(306, 31.5, 306, 38.5, DK, 1.4) + ln(310, 31.5, 310, 38.5, DK, 1.4) },
  anchor: { rail: [90, 160, 20, 124], muz: [308, 35], mag: [125, 48], und: [222, 45] } };

  /* PS-4 Steward: slab-sided service pistol */
  W.pistol = { box: [10, 14, 150, 92], parts: [
    [pg(36, 44, 66, 44, 58, 96, 24, 96, 19, 90), 'gr'],
    [pg(28, 43, 132, 43, 132, 51, 72, 53, 34, 51), 'bk'],
    [ch(98, 43.5, 30, 4.5, 1), 'yl'],
    [ch(22, 24, 122, 20, 2.5), 'gm'],
    [rr(144, 29, 6, 9, 1), 'st'],
    [rr(22, 95, 34, 5, 1.5), 'bk'],
  ], det: () => [28, 32, 36, 40, 44, 48].map(x => ln(x, 27, x, 41, '#05070a', 1.1) + ln(x + 1.1, 27, x + 1.1, 41, '#fff', 0.4, 0.2)).join('') + fl(rr(84, 28, 24, 7, 1), DK) + txt(112, 40, 'PS-4', 5, '#c8d0d8', 0.6) +
    fl(rr(26, 21, 5, 3), '#2c3239') + fl(rr(138, 21, 3, 3), '#2c3239') + pth('M66 52Q72 66 88 60L90 52', '#2a3038', 2) + shine(24, 24.8, 142, 0.6) + pth('M30 60L52 58M29 70L51 68M27 80L49 78', DK, 0.8, 0.7) + bolt(128, 47) };
  /* HR-6 Magistrate: heavy six-shot revolver with a vented rib */
  W.revolver = { box: [16, 10, 156, 92], parts: [
    [pg(42, 54, 64, 54, 56, 98, 30, 98, 25, 90), 'gr'],
    [pg(44, 22, 86, 22, 86, 52, 70, 58, 46, 58, 38, 46), 'gm'],
    [pg(34, 22, 46, 17, 49, 25, 40, 28), 'gm'],
    [rr(54, 26, 30, 26, 4), 'st'],
    [rr(84, 26, 84, 12, 1.5), 'st'],
    [rr(84, 20, 84, 6, 1), 'gm'],
    [rr(86, 38, 58, 7, 3), 'gm'],
    [ch(160, 15, 6, 6, 1), 'bk'],
  ], det: () => ln(57, 30, 81, 30, DK, 1, 0.7) + ln(57, 37, 81, 37, DK, 1, 0.7) + ln(57, 44, 81, 44, DK, 1, 0.7) + slots(90, 21.5, 9, 8.5, 5, 2.5) + `<circle cx="47" cy="78" r="5" fill="#f5b82e"/><circle cx="47" cy="78" r="2.4" fill="#3a2b08"/>` +
    txt(120, 35.5, 'HR-6', 5, '#1a1f25', 0.75) + pth('M64 56Q68 70 84 64L86 56', '#2a3038', 2) + shine(85, 26.8, 166, 0.7) + shine(55, 27, 82, 0.6) + bolt(78, 50) };
  /* MP-3 Hornet: burst-fire machine pistol with an extended magazine and a fold-down grip */
  W.mpistol = { box: [10, 14, 164, 108], parts: [
    [pg(38, 48, 64, 48, 58, 90, 32, 90, 27, 84), 'gr'],
    [pg(28, 45, 122, 45, 116, 54, 42, 54), 'bk'],
    [ch(22, 26, 104, 20, 2.5), 'gm'],
    [ch(126, 28, 26, 16, 3), 'bk'],
    [rr(152, 31.5, 9, 8.5, 1), 'st'],
    [pg(96, 54, 106, 54, 112, 74, 103, 76), 'bk'],
    [rr(33, 89, 24, 27, 1.5), 'bk'],
    [ch(60, 44.5, 30, 5, 1), 'yl'],
  ], det: () => holes(132, 33, 3, 7, 1.5) + holes(132, 39.5, 3, 7, 1.5) + fl(rr(76, 30, 22, 7, 1), DK) + txt(30, 42, 'MP-3', 5, '#c8d0d8', 0.6) +
    fl(rr(33, 111, 24, 5, 1), '#f5b82e', 0.9) + pth('M66 54Q71 66 86 60L88 54', '#2a3038', 2) + shine(24, 26.8, 124, 0.6) + pth('M36 96H54M36 103H54', DK, 0.7, 0.7) + bolt(118, 40) };

  /* throwables */
  W.frag = { box: [6, 4, 86, 104], parts: [
    [el(45, 66, 27, 31), 'ol'],
    [rr(36, 23, 18, 13, 2), 'gm'],
    [rr(33, 33, 24, 6, 2), 'gm'],
    [pg(54, 24, 62, 26, 71, 52, 70, 76, 66, 76, 66, 52, 56, 30), 'st'],
  ], det: () => fl(rr(18.5, 59, 53, 7, 2), '#f5b82e', 0.95) + pth('M22 50Q45 46 68 50M20 78Q45 84 70 78M45 36V96', DK, 1.1, 0.6) + `<circle cx="27" cy="22" r="7.5" fill="none" stroke="#d3dbe3" stroke-width="2.4"/><circle cx="27" cy="22" r="7.5" fill="none" stroke="${DK}" stroke-width=".6" stroke-opacity=".6"/>` +
    ln(33, 26, 37, 28, '#d3dbe3', 1.8) + txt(45, 64.5, 'HG-1', 5.5, '#1a1405', 0.9, 'middle') + `<ellipse cx="34" cy="52" rx="6" ry="9" fill="#fff" fill-opacity=".14"/>` };
  W.contact = { box: [10, 6, 80, 102], parts: [
    [rr(26, 38, 38, 60, 6), 'gm'],
    [`M26 42A19 16 0 0 1 64 42V46H26Z`, 'rd'],
    [rr(23, 44, 44, 6, 2), 'st'],
    [rr(36, 20, 18, 8, 2), 'rd'],
    [rr(28, 92, 34, 8, 2), 'bk'],
  ], det: () => hz(26, 66, 38, 8) + `<circle cx="45" cy="31" r="3" fill="#ffd2c4"/>` + txt(45, 85, 'HG-3', 5.5, '#c8d0d8', 0.7, 'middle') + ln(45, 28, 45, 26.5, '#8a1d10', 2) + shine(27, 38.8, 63, 0.3) +
    `<rect x="30" y="52" width="4" height="40" rx="2" fill="#fff" fill-opacity=".12"/>` };
  W.firebrand = { box: [10, 4, 80, 104], parts: [
    [rr(25, 30, 40, 66, 6), 'og'],
    [rr(30, 18, 30, 13, 3), 'gm'],
    [rr(23, 92, 44, 8, 2), 'bk'],
    [rr(33, 46, 24, 20, 3), 'or'],
  ], det: () => hz(25, 74, 40, 8) + fl(rr(36, 48.5, 18, 15, 2), '#fff6da', 0.4) + pth('M45 62C40 58 41 54 45 50C44 55 49 55 47 60', '#ff5a1e', 1.6, 0.9) + `<circle cx="62" cy="14" r="5" fill="none" stroke="#d3dbe3" stroke-width="2"/>` + ln(57, 18, 58, 16, '#d3dbe3', 1.6) +
    txt(45, 42, 'HG-5', 5.5, '#2a0e02', 0.8, 'middle') + `<rect x="29" y="34" width="4" height="56" rx="2" fill="#fff" fill-opacity=".14"/>` };
  W.stunnade = { box: [10, 4, 80, 104], parts: [
    [rr(27, 30, 36, 64, 7), 'bl'],
    [rr(31, 16, 28, 14, 3), 'gm'],
    [rr(36, 6, 4, 11, 1.5) + rr(50, 6, 4, 11, 1.5), 'st'],
    [rr(25, 92, 40, 8, 2), 'bk'],
    [rr(25, 42, 40, 5, 2) + rr(25, 60, 40, 5, 2) + rr(25, 78, 40, 5, 2), 'cy'],
  ], det: () => glow(38, 6, 1.6, '#8ae8ff') + glow(52, 6, 1.6, '#8ae8ff') + txt(45, 56, 'HG-7', 5.5, '#e8f8ff', 0.7, 'middle') + pth('M40 6L44 3L46 7L52 5', '#cdf6ff', 0.8, 0.9) + `<rect x="31" y="34" width="4" height="56" rx="2" fill="#fff" fill-opacity=".16"/>` };
  W.smokecan = { box: [8, 0, 84, 104], parts: [
    [rr(26, 34, 38, 62, 5), 'sg'],
    [rr(24, 26, 42, 10, 3), 'gm'],
    [rr(36, 20, 18, 7, 2), 'gm'],
    [rr(24, 92, 42, 8, 2), 'bk'],
  ], det: () => holes(32, 31, 5, 6.5, 1.5) + fl(rr(26, 54, 38, 11, 1), '#e8edf3', 0.9) + txt(45, 62, 'SMOKE', 5.5, '#2a3038', 0.9, 'middle') + txt(45, 82, 'HG-2', 5, '#1a1f25', 0.6, 'middle') +
    `<g fill="#cfd6dd" fill-opacity=".35"><circle cx="40" cy="16" r="6"/><circle cx="50" cy="11" r="7"/><circle cx="58" cy="5" r="5"/><circle cx="32" cy="9" r="4"/></g>` + `<rect x="29" y="38" width="4" height="52" rx="2" fill="#fff" fill-opacity=".16"/>` };
  /* melee */
  W.knife = { box: [0, 18, 212, 42], parts: [
    [rr(3, 29.5, 12, 19, 4), 'gm'],
    [rr(12, 31, 52, 16, 6), 'gr'],
    [rr(62, 23, 8, 32, 2), 'gm'],
    [pg(70, 30, 182, 30, 206, 37, 194, 46, 70, 46), 'st'],
  ], det: () => [20, 27, 34, 41, 48, 55].map(x => ln(x, 33, x, 45, '#05070a', 1.6) + ln(x + 1.5, 33, x + 1.5, 45, '#fff', 0.5, 0.16)).join('') + fl(rr(12, 36, 52, 3), '#f5b82e', 0.9) +
    ln(78, 34.5, 176, 34.5, '#2a3038', 1.6, 0.8) + ln(72, 30.8, 182, 30.8, '#ffffff', 0.8, 0.8) + pth('M72 45.2H193L205 37.4', '#ffffff', 0.9, 0.85) + txt(100, 42, 'LS COMBAT', 4.5, '#1a1f25', 0.55) + bolt(9, 39, 1.6) };
  W.fists = { box: [4, 12, 150, 78], parts: [
    [ch(6, 34, 70, 40, 6), 'gm'],
    [rr(70, 22, 58, 62, 16), 'bk'],
    [rr(104, 24, 34, 14, 7) + rr(106, 39, 34, 14, 7) + rr(106, 54, 32, 14, 7) + rr(102, 69, 30, 13, 6.5), 'gm'],
    [ch(86, 16, 15, 12, 3) + ch(103, 15, 15, 12, 3) + ch(120, 18, 13, 12, 3), 'st'],
    [rr(72, 52, 42, 15, 7.5), 'st'],
  ], det: () => fl(rr(6, 45, 70, 6), '#f5b82e', 0.95) + ln(12, 60, 72, 60, DK, 0.9, 0.6) + bolt(14, 40) + bolt(14, 68) + bolt(68, 40) + bolt(68, 68) +
    pth('M110 31H134M112 46H136M112 61H134M108 75H128', DK, 0.8, 0.55) + shine(74, 22.8, 124, 0.35) + shine(88, 16.8, 99, 0.75) + shine(105, 15.8, 116, 0.75) + shine(122, 18.8, 131, 0.75) + shine(76, 52.8, 110, 0.6) + bolt(96, 40, 1.8) };

  /* support weapons */
  W.mg = { box: [0, 4, 312, 98], parts: [
    [rr(1, 32, 8, 26, 2.5), 'gr'], [ch(7, 32, 48, 25, 4), 'bk'],
    [ch(52, 22, 112, 32, 3), 'gm'], [ch(70, 13, 62, 10, 2), 'gm'], [pg(80, 13, 84, 6, 120, 6, 124, 13, 118, 13, 116, 10, 88, 10, 86, 13), 'bk'],
    [ch(90, 54, 44, 31, 3), 'ol'], [pg(64, 54, 80, 54, 74, 88, 60, 88, 57, 82), 'gr'],
    [rr(164, 26, 102, 19, 4), 'gm'], [rr(266, 31, 30, 8, 1), 'st'], [ch(294, 28, 14, 14, 2), 'gm'],
    [pg(238, 45, 243, 45, 233, 92, 228, 92) + pg(250, 45, 255, 45, 263, 92, 258, 92), 'gm'],
  ], det: () => holes(176, 35.5, 7, 12.5, 3) + txt(112, 73, 'M-90', 7, '#f5f0d0', 0.6, 'middle') + fl(rr(92, 60, 40, 3), '#f5b82e', 0.9) +
    [0, 1, 2, 3, 4, 5].map(i => fl(rr(118 + i * 7, 46 - i * 1.8, 5, 9, 1.5), '#d8a050') + fl(rr(118 + i * 7, 46 - i * 1.8, 5, 3, 1), '#b37a30')).join('') +
    fl(rr(140, 30, 18, 8, 1), DK) + bolt(58, 30) + bolt(58, 46) + bolt(160, 30) + bolt(160, 46) + shine(54, 22.8, 162) + shine(166, 26.8, 264) + shine(267, 31.8, 294, 0.6) + ln(298, 31, 298, 39, DK, 1.4) + ln(302, 31, 302, 39, DK, 1.4) };
  W.rocket = { box: [0, 2, 318, 86], parts: [
    [pg(0, 20, 16, 28, 16, 58, 0, 66), 'gm'], [rr(12, 28, 266, 30, 6), 'ol'], [ch(270, 22, 24, 42, 3), 'gm'], [pg(294, 30, 314, 43, 294, 56), 'rd'],
    [ch(118, 7, 46, 17, 3), 'bk'], [rr(126, 22, 8, 7, 1) + rr(150, 22, 8, 7, 1), 'gm'],
    [pg(100, 58, 116, 58, 112, 84, 98, 84, 96, 80), 'gr'], [pg(190, 58, 204, 58, 202, 80, 190, 80), 'gr'], [rr(48, 56, 44, 10, 4), 'gr'],
  ], det: () => fl(rr(12, 34, 266, 4), '#fff', 0.07) + hz(30, 28, 22, 30) + fl(rr(230, 28, 8, 30), '#f5b82e', 0.9) + txt(150, 46, 'RL-4  HE-AT', 7, '#eef2d8', 0.55, 'middle') +
    `<ellipse cx="162" cy="15.5" rx="1.8" ry="5.5" fill="#7fd8ff"/>` + ln(298, 37, 308, 43, '#ffd2c4', 1, 0.7) + shine(14, 28.8, 276, 0.35) + bolt(276, 28) + bolt(276, 58) + bolt(20, 33) + bolt(20, 53) };
  W.flame = { box: [0, 10, 304, 84], parts: [
    [rr(1, 32, 8, 24, 2.5), 'gr'], [ch(7, 33, 38, 21, 3), 'bk'], [ch(42, 27, 112, 28, 4), 'gm'],
    [rr(152, 34, 108, 10, 1.5), 'st'], [ch(162, 26, 80, 10, 2), 'gm'], [ch(258, 29, 20, 20, 3), 'gm'],
    [rr(78, 54, 86, 26, 13), 'rd'], [pg(64, 55, 80, 55, 74, 88, 60, 88, 57, 82), 'gr'], [rr(198, 44, 12, 18, 3), 'gr'],
  ], det: () => holes(170, 31, 8, 9.5, 1.6) + fl(rr(96, 54, 6, 26), '#f5b82e', 0.9) + fl(rr(140, 54, 6, 26), '#f5b82e', 0.9) + txt(121, 70, 'FUEL', 7, '#ffe6d8', 0.75, 'middle') + pth('M82 60C76 48 70 46 64 44', '#1a1f25', 3) +
    glow(281, 51, 2, '#ffb547') + fl(rr(108, 33, 30, 8, 1), DK) + shine(44, 27.8, 152) + shine(153, 34.8, 258, 0.6) + shine(80, 55.8, 162, 0.4) + txt(60, 44, 'F-12', 6, '#c8d0d8', 0.55) };
  W.rail = { box: [0, 10, 312, 82], parts: [
    [rr(1, 34, 8, 26, 2.5), 'gr'], [ch(7, 34, 30, 24, 3), 'bk'], [ch(34, 26, 120, 36, 4), 'wt'], [ch(60, 30, 70, 10, 2), 'bl'],
    [rr(150, 26, 156, 7, 1.5) + rr(150, 52, 156, 7, 1.5), 'gm'], [rr(150, 37, 150, 11, 2), 'cy'],
    [ch(176, 20, 12, 45, 2) + ch(216, 20, 12, 45, 2) + ch(256, 20, 12, 45, 2), 'bk'],
    [pg(70, 62, 86, 62, 80, 92, 66, 92, 63, 86), 'gr'], [ch(96, 62, 40, 14, 2), 'yl'],
  ], det: () => `<rect x="150" y="37" width="150" height="11" fill="#bff4ff" fill-opacity=".35"/>` + ln(152, 42.5, 298, 42.5, '#ffffff', 1.4, 0.9) + [182, 222, 262].map(x => glow(x, 42.5, 1.6, '#8ae8ff')).join('') +
    txt(66, 37.5, 'RG-2', 6.5, '#e8f6ff', 0.85) + txt(100, 72, 'HV  CELL', 5.5, '#1a1405', 0.8) + shine(36, 26.8, 152, 0.7) + shine(151, 26.8, 304, 0.55) + bolt(42, 34) + bolt(146, 34) + bolt(42, 54) + bolt(146, 54) };
  W.gl = { box: [0, 12, 270, 84], parts: [
    [rr(1, 33, 8, 26, 2.5), 'gr'], [ch(7, 34, 36, 22, 3), 'bk'], [ch(40, 28, 92, 26, 4), 'gm'],
    [rr(82, 46, 56, 38, 9), 'gm'], [rr(128, 25, 112, 27, 5), 'bk'], [ch(238, 21, 13, 35, 2), 'gm'],
    [pg(58, 54, 74, 54, 69, 88, 55, 88, 52, 82), 'gr'], [ch(160, 52, 22, 20, 3), 'gr'], [rr(150, 19, 40, 6, 1), 'gm'],
  ], det: () => [0, 1, 2, 3].map(i => ln(90 + i * 12, 48, 90 + i * 12, 82, DK, 1.6, 0.85)).join('') + fl(rr(82, 62, 56, 4), '#f5b82e', 0.9) + fl(rr(128, 34, 112, 4), '#fff', 0.06) +
    txt(184, 44, 'GL-6', 7, '#c8d0d8', 0.55) + bolt(46, 34) + bolt(124, 34) + shine(42, 28.8, 130) + shine(130, 25.8, 238, 0.35) + ln(244, 24, 244, 53, DK, 1.4) };
  W.arc = { box: [0, 4, 290, 90], parts: [
    [rr(1, 34, 8, 26, 2.5), 'gr'], [ch(7, 34, 34, 24, 3), 'bk'], [ch(38, 28, 104, 32, 4), 'gm'], [ch(70, 60, 50, 20, 3), 'yl'],
    [rr(140, 26, 50, 36, 8), 'cu'], [pg(190, 28, 254, 16, 258, 23, 198, 40) + pg(190, 60, 254, 72, 258, 65, 198, 48), 'st'],
    [pg(60, 60, 74, 60, 69, 90, 55, 90, 52, 84), 'gr'],
  ], det: () => [148, 154, 160, 166, 172, 178, 184].map(x => ln(x, 27, x, 61, '#3a1f08', 1.6, 0.85)).join('') + glow(256, 19.5, 3.4, '#8ae8ff') + glow(256, 68.5, 3.4, '#8ae8ff') +
    pth('M257 22L264 32L258 38L268 46L260 52L257 66', '#bff4ff', 1.6, 0.95) + pth('M257 22L264 32L258 38L268 46L260 52L257 66', '#8ae8ff', 4, 0.25) + txt(74, 73, 'AT-3', 6, '#1a1405', 0.85) +
    glow(196, 44, 2.6, '#8ae8ff') + bolt(46, 34) + bolt(134, 34) + shine(40, 28.8, 140) + shine(142, 27, 188, 0.6) };
  W.ccannon = { box: [0, 4, 296, 86], parts: [
    [rr(1, 34, 8, 28, 2.5), 'gr'], [ch(7, 34, 26, 26, 3), 'bk'], [ch(30, 24, 152, 42, 6), 'wt'], [ch(40, 30, 40, 12, 2), 'bl'],
    [rr(92, 17, 13, 56, 3) + rr(114, 17, 13, 56, 3) + rr(136, 17, 13, 56, 3) + rr(158, 17, 13, 56, 3), 'bk'],
    [rr(180, 33, 72, 24, 6), 'gm'], [ch(250, 26, 22, 38, 4), 'gm'], [pg(56, 66, 72, 66, 67, 92, 53, 92, 50, 86), 'gr'],
  ], det: () => [98.5, 120.5, 142.5, 164.5].map(x => fl(rr(x - 1.6, 22, 3.2, 46, 1.6), '#8ae8ff', 0.95) + fl(rr(x - 4, 22, 8, 46, 3), '#8ae8ff', 0.18)).join('') +
    glow(272, 45, 5, '#8ae8ff') + `<circle cx="272" cy="45" r="14" fill="#8ae8ff" fill-opacity=".1"/>` + txt(44, 39.5, 'EC-9', 6.5, '#eef8ff', 0.9) + txt(200, 48, 'LODESTAR', 5.5, '#c8d0d8', 0.55) +
    shine(32, 24.8, 180, 0.75) + shine(182, 33.8, 250, 0.4) + bolt(38, 58) + bolt(176, 58) };
  W.tube = { box: [0, 6, 312, 80], parts: [
    [rr(12, 30, 288, 27, 6), 'ol'], [rr(0, 26, 17, 35, 4) + rr(295, 26, 17, 35, 4), 'bk'], [ch(118, 11, 20, 19, 2), 'yl'],
    [pg(96, 57, 110, 57, 106, 84, 94, 84, 92, 80), 'gr'], [ch(176, 57, 16, 18, 2), 'gr'],
  ], det: () => hz(36, 30, 26, 27) + txt(160, 47, 'DT-2  GAVEL', 7.5, '#eef2d8', 0.6, 'middle') + txt(250, 40, 'BACKBLAST', 4.5, '#ffe6a0', 0.7, 'middle') + fl(rr(122, 15, 12, 7, 1), DK) + `<circle cx="128" cy="18.5" r="2" fill="#ff5a3a"/>` +
    pth('M40 57Q160 74 270 57', '#1a1f25', 2.2, 0.8) + shine(14, 30.8, 298, 0.35) + fl(rr(12, 36, 288, 3), '#fff', 0.06) };
  W.acannon = { box: [0, 0, 318, 90], parts: [
    [rr(1, 32, 8, 30, 2.5), 'gr'], [ch(7, 32, 56, 28, 4), 'bk'], [ch(60, 22, 122, 42, 4), 'gm'], [ch(100, 6, 44, 17, 2), 'yl'],
    [rr(182, 34, 112, 12, 1.5), 'st'], [rr(182, 29, 52, 22, 4), 'gm'], [ch(292, 27, 22, 26, 3), 'gm'],
    [pg(80, 64, 96, 64, 91, 92, 77, 92, 74, 86), 'gr'], [ch(196, 51, 18, 18, 2), 'gr'],
  ], det: () => [0, 1, 2, 3, 4].map(i => fl(rr(104 + i * 7.6, 9, 5.5, 13, 2), '#d8a050') + fl(rr(104 + i * 7.6, 9, 5.5, 4, 2), '#f2d79a')).join('') + fl(rr(150, 32, 26, 9, 1), DK) +
    txt(66, 56, 'AC-5 THRESHER', 6, '#c8d0d8', 0.55) + slots(298, 31, 3, 6, 3, 6) + slots(298, 43, 3, 6, 3, 6) + bolt(66, 28) + bolt(176, 28) + bolt(66, 58) + bolt(176, 58) +
    shine(62, 22.8, 180) + shine(183, 34.8, 292, 0.6) + fl(rr(100, 20, 44, 2.5), '#6e4604', 0.6) };
  W.beam = { box: [0, 0, 254, 84], parts: [
    [rr(1, 34, 8, 26, 2.5), 'gr'], [ch(7, 34, 26, 24, 3), 'bk'], [ch(30, 28, 122, 32, 6), 'gm'],
    [rr(44, 12, 7, 17, 1.5) + rr(58, 12, 7, 17, 1.5) + rr(72, 12, 7, 17, 1.5) + rr(86, 12, 7, 17, 1.5) + rr(100, 12, 7, 17, 1.5) + rr(114, 12, 7, 17, 1.5), 'bk'],
    [rr(150, 30, 62, 28, 8), 'wt'], [ch(210, 34, 15, 20, 3), 'gm'], [rr(70, 58, 52, 18, 6), 'og'], [pg(50, 60, 64, 60, 59, 88, 45, 88, 42, 82), 'gr'],
  ], det: () => [47.5, 61.5, 75.5, 89.5, 103.5, 117.5].map(x => fl(rr(x - 1, 12, 2, 4, 1), '#ffb547', 0.95)).join('') + glow(225, 44, 3.6, '#ffba4a') + fl(rr(215, 37, 7, 14, 2), '#ffd27a', 0.9) +
    `<circle cx="225" cy="44" r="12" fill="#ffba4a" fill-opacity=".12"/>` + txt(160, 48, 'HB-3', 6.5, '#2a3038', 0.7) + txt(96, 70, 'SINK', 5.5, '#2a0e02', 0.8, 'middle') + fl(rr(70, 62, 52, 3), '#ffd27a', 0.6) +
    shine(32, 28.8, 150) + shine(152, 30.8, 210, 0.7) + bolt(38, 52) + bolt(146, 52) };
  W.kestrel = { box: [0, 0, 300, 88], parts: [
    [pg(0, 26, 16, 32, 16, 62, 0, 68), 'gm'], [rr(12, 32, 260, 30, 8), 'gm'], [pg(270, 33, 296, 40, 296, 54, 270, 61), 'wt'],
    [ch(110, 4, 62, 26, 4), 'bk'], [rr(124, 29, 8, 5, 1) + rr(150, 29, 8, 5, 1), 'gm'],
    [pg(96, 62, 112, 62, 108, 88, 94, 88, 92, 84), 'gr'], [pg(194, 62, 208, 62, 206, 84, 194, 84), 'gr'],
  ], det: () => fl(rr(12, 40, 260, 4), '#fff', 0.06) + fl(rr(220, 32, 10, 30), '#f5b82e', 0.95) + fl(rr(40, 32, 6, 30), '#f5b82e', 0.95) + fl(rr(116, 9, 40, 16, 2), '#04141c') +
    pth('M120 21L128 14L134 18L142 12L150 16', '#8ae8ff', 1.2, 0.9) + `<rect x="135" y="11" width="10" height="10" fill="none" stroke="#ff5a3a" stroke-width="1"/>` + glow(164, 16, 2, '#ff5a3a') +
    txt(150, 52, 'ML-8 KESTREL', 7, '#c8d0d8', 0.6, 'middle') + `<circle cx="292" cy="47" r="2.4" fill="#1a1f25"/>` + shine(14, 32.8, 270, 0.4) + bolt(22, 36) + bolt(22, 58) };

  /* ---------- attachments (primaries only), drawn at the weapon's anchors ---------- */
  const ATT_ART = {
    reflex: (a) => { const x = a.rail[3], y = a.rail[2]; return { parts: [[ch(x - 10, y - 12, 20, 12, 2.5), 'bk'], [rr(x - 9, y - 2, 18, 2.5, 0.5), 'gm']],
      det: fl(rr(x - 7, y - 10, 11, 7, 1), '#5cc6f0', 0.55) + `<circle cx="${x - 1.5}" cy="${y - 6.5}" r="1.1" fill="#ff4d3a"/>` + shine(x - 9, y - 11.2, x + 9, 0.6) }; },
    scope: (a) => { const x = a.rail[3], y = a.rail[2]; return { parts: [[rr(x - 24, y - 13, 48, 7.5, 3.6), 'bk'], [rr(x - 28, y - 15, 9, 11.5, 2.5), 'bk'], [rr(x + 18, y - 16.5, 12, 14, 3), 'bk'], [rr(x - 4, y - 17.5, 8, 5, 1), 'gm'], [rr(x - 15, y - 6, 6, 6, 1) + rr(x + 9, y - 6, 6, 6, 1), 'gm']],
      det: `<ellipse cx="${x + 29.5}" cy="${y - 9.5}" rx="1.4" ry="5.4" fill="#7fd8ff"/>` + fl(rr(x + 12, y - 13, 3, 7.5), '#f5b82e', 0.95) + shine(x - 22, y - 12.2, x + 16, 0.45) }; },
    brake: (a) => { const [x, y] = a.muz; return { parts: [[ch(x - 1, y - 5.5, 17, 11, 2), 'gm']], det: slots(x + 2, y - 4.2, 4, 3.6, 2, 3) + slots(x + 2, y + 1.4, 4, 3.6, 2, 3) + shine(x, y - 4.8, x + 15, 0.5) }; },
    hush: (a) => { const [x, y] = a.muz; return { parts: [[rr(x - 1, y - 6, 34, 12, 4), 'bk']], det: ln(x + 6, y - 5.6, x + 6, y + 5.6, '#3a424c', 1.2) + ln(x + 26, y - 5.6, x + 26, y + 5.6, '#3a424c', 1.2) + fl(rr(x + 10, y - 6, 3, 12), '#f5b82e', 0.9) + shine(x + 1, y - 5.2, x + 31, 0.4) }; },
    hider: (a) => { const [x, y] = a.muz; return { parts: [[rr(x - 1, y - 4.5, 15, 9, 1.5), 'gm']], det: ln(x + 5, y - 1.5, x + 14, y - 1.5, DK, 1.3) + ln(x + 5, y + 1.5, x + 14, y + 1.5, DK, 1.3) + shine(x, y - 3.8, x + 13, 0.5) }; },
    quick: (a) => { const [x, y] = a.mag; return { parts: [[pg(x, y, x + 17, y, x + 18, y + 30, x + 1, y + 30), 'bk']], det: fl(rr(x - 3, y + 27, 22, 5, 1.5), '#f5b82e') + pth(`M${x + 2} ${y + 10}H${x + 16}M${x + 2} ${y + 18}H${x + 16}`, DK, 0.7, 0.7) }; },
    drum: (a) => { const [x, y] = a.mag; return { parts: [[rr(x + 1, y, 15, 10, 1), 'bk'], [el(x + 9, y + 22, 15, 15), 'bk']], det: `<circle cx="${x + 9}" cy="${y + 22}" r="11" fill="none" stroke="#f5b82e" stroke-width="2"/><circle cx="${x + 9}" cy="${y + 22}" r="4" fill="#3a424c"/>` + bolt(x + 9, y + 22, 1.6) +
      `<path d="M${x - 2} ${y + 14}A13 13 0 0 1 ${x + 5} ${y + 8}" stroke="#fff" stroke-opacity=".3" stroke-width="1" fill="none"/>` }; },
    grip: (a) => { const [x, y] = a.und; return { parts: [[ch(x - 5, y - 1, 10, 22, 2.5), 'gr']], det: pth(`M${x - 3} ${y + 6}H${x + 3}M${x - 3} ${y + 10}H${x + 3}M${x - 3} ${y + 14}H${x + 3}`, DK, 0.9, 0.9) }; },
    lantern: (a) => { const [x, y] = a.und; return { parts: [[rr(x - 12, y - 1, 22, 9, 2.5), 'bk'], [ch(x + 9, y - 2, 6, 11, 1.5), 'gm']], det: glow(x + 16, y + 3.5, 2.2, '#fff3c4') + `<path d="M${x + 17} ${y + 3.5}L${x + 40} ${y - 5}L${x + 40} ${y + 12}Z" fill="#fff3c4" fill-opacity=".1"/>` }; },
  };

  /* ---------- assembling an SVG ---------- */
  const ALIASES = { knife: 'knife', fists: 'fists' };
  function attList(id, att) {
    if (!W[id] || !W[id].anchor) return [];
    if (att == null) return typeof attEquipped === 'function' ? attEquipped(id) : [];
    const list = Array.isArray(att) ? att : Object.values(att);
    const bySlot = {};
    for (const a of list) if (a && ATT_ART[a]) bySlot[typeof ATTACH !== 'undefined' && ATTACH[a] ? ATTACH[a].slot : a] = a;
    return Object.values(bySlot);
  }
  const SLOT = { reflex: 'optic', scope: 'optic', brake: 'muzzle', hush: 'muzzle', hider: 'muzzle', quick: 'mag', drum: 'mag', grip: 'under', lantern: 'under' };
  function render(id, o) {
    const size = o.size === 'stage' || o.size === 'thumb' ? o.size : 'card';
    const def = W[ALIASES[id] || id];
    if (!def) return A.iconSvg(A.FALLBACK, A.FAM.none, { cls: o.cls }, 'wpn');
    const p = A.uid('w'), att = attList(id, o.att), taken = new Set(att.map(a => SLOT[a]));
    const parts = def.parts.filter(q => !q[2] || !taken.has(q[2]));
    let attDet = '';
    for (const a of att) { const r = ATT_ART[a](def.anchor); parts.push(...r.parts); attDet += r.det; }
    const used = new Set(parts.map(q => q[1]));
    let defs = '';
    for (const m of used) defs += `<linearGradient id="${p}${m}" x1="0" y1="0" x2="0" y2="1">` + MAT[m].map(s => `<stop offset="${s[0]}" stop-color="${s[1]}"/>`).join('') + '</linearGradient>';
    const sil = parts.map(q => `<path d="${q[0]}"${q[3] ? ' fill-rule="evenodd"' : ''}/>`).join('');
    const [bx, by, bw, bh] = def.box, cx = bx + bw / 2, cy = by + bh / 2;
    /* fit the box into the target aspect with a margin */
    const asp = size === 'stage' ? 420 / 230 : size === 'thumb' ? 4 : 16 / 9, pad = size === 'thumb' ? 0.04 : bw / bh > asp ? 0.045 : 0.09;
    let vw = bw * (1 + pad * 2), vh = bh * (1 + pad * 2);
    if (vw / vh < asp) vw = vh * asp; else vh = vw / asp;
    if (size === 'stage') vh *= 1.08;
    const vx = cx - vw / 2, vy = cy - vh / 2 + (size === 'stage' ? vh * 0.03 : 0);
    let body;
    if (o.locked) {
      body = `<g fill="#3a4350" fill-opacity=".55" transform="translate(0 -1.2)">${sil}</g><g fill="#0b0e12">${sil}</g><g fill="none" stroke="#5a6675" stroke-opacity=".35" stroke-width=".8">${sil}</g>`;
    } else {
      const paint = parts.map(q => `<path d="${q[0]}" fill="url(#${p}${q[1]})"${q[3] ? ' fill-rule="evenodd"' : ''}/>`).join('');
      const det = def.det() + Object.keys(def.det2 || {}).filter(k => !taken.has(k)).map(k => def.det2[k]).join('') + attDet;
      body = `<g fill="#e9f0f7" fill-opacity=".5" transform="translate(0 -1)">${sil}</g><g fill="#000" fill-opacity=".55" transform="translate(0 1.3)">${sil}</g>` + paint + det;
      /* soft top light and bottom shade over the whole gun, then (stage) a specular sweep, all clipped to the silhouette */
      defs += `<clipPath id="${p}c">${sil}</clipPath><linearGradient id="${p}v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/></linearGradient>`;
      body += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="url(#${p}v)" clip-path="url(#${p}c)"/>`;
      if (size === 'stage') {
        defs += `<linearGradient id="${p}s" x1="0" y1="0" x2="1" y2=".35"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".36" stop-color="#fff" stop-opacity="0"/><stop offset=".43" stop-color="#fff" stop-opacity=".2"/>` +
          `<stop offset=".455" stop-color="#fff" stop-opacity=".42"/><stop offset=".48" stop-color="#fff" stop-opacity=".1"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
        body += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="url(#${p}s)" clip-path="url(#${p}c)"/>`;
      }
    }
    let under = '';
    if (size === 'stage') {
      defs += `<radialGradient id="${p}f"><stop offset="0" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>`;
      under = `<ellipse cx="${cx}" cy="${by + bh + vh * 0.06}" rx="${bw * 0.48}" ry="${vh * 0.045}" fill="url(#${p}f)"/>`;
      body = `<g transform="rotate(-4 ${cx} ${cy})">${body}</g>`;
    }
    const name = (typeof WEAPONS !== 'undefined' && WEAPONS[id] && WEAPONS[id].name) || (typeof THROWABLES !== 'undefined' && THROWABLES[id] && THROWABLES[id].name) || (typeof MELEE !== 'undefined' && MELEE[id] && MELEE[id].name) || id;
    return `<svg class="ma-wpn ma-${size}${o.locked ? ' ma-locked' : ''}${o.cls ? ' ' + A.esc(o.cls) : ''}" viewBox="${n2(vx)} ${n2(vy)} ${n2(vw)} ${n2(vh)}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${A.esc(name)}">` +
      `<defs>${defs}</defs>${under}${body}</svg>`;
  }
  A.setWeaponArt({ render, ids: () => Object.keys(W), has: id => !!W[id], W, ATT_ART });
})();

/* ===================== preview scenes: animated canvas dioramas for the menu viewports ===================== */
(() => {
  'use strict';
  const A = MENU_ART;
  const TAU = Math.PI * 2, BH = 240; // scenes are laid out in a 240-unit-tall design space; the width follows the canvas
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  const rng = seed => { let a = seed >>> 0 || 1; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const cl = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const sm = v => { v = cl(v); return v * v * (3 - 2 * v); };
  const ca = (c, a) => c.replace('A', (a < 0 ? 0 : a > 1 ? 1 : a).toFixed(3));
  const off = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

  /* ---------- palettes: sky stops (zenith → horizon), sun, mesa layers far → near (m), ground, haze, stones, rim = the light that edges
     silhouettes (r,g,b), body = what hangs in the sky; holo and studio are the ship's projector room and armory bay (room) ---------- */
  const PAL = {
    dusk: { sky: ['#0c0507', '#28110d', '#6b2c18', '#c86a2c'], sun: 'rgba(255,176,96,A)', rim: '255,184,120', m: ['#4c2216', '#2c140c', '#170a06'], ground: ['#3a2214', '#0b0604'], haze: 'rgba(236,140,72,A)', rock: '#120805', body: 'ring', stars: 0.15, cloud: '255,150,96' },
    teal: { sky: ['#040a0d', '#0d2126', '#26514a', '#6c9c86'], sun: 'rgba(200,246,222,A)', rim: '190,240,220', m: ['#1f3f39', '#112623', '#081311'], ground: ['#1d2d28', '#050a09'], haze: 'rgba(150,214,190,A)', rock: '#0a1211', body: 'moons', stars: 0.35, cloud: '170,230,205' },
    cold: { sky: ['#04070f', '#0d1a2c', '#284262', '#5f86ae'], sun: 'rgba(178,216,255,A)', rim: '176,214,255', m: ['#20334c', '#121d2c', '#080e16'], ground: ['#1b2735', '#04070b'], haze: 'rgba(140,180,230,A)', rock: '#0a1018', body: 'moon', stars: 0.6, cloud: '160,196,240' },
    amber: { sky: ['#100904', '#35210c', '#8a5c1e', '#dca448'], sun: 'rgba(255,214,128,A)', rim: '255,212,140', m: ['#5e3f16', '#36230c', '#1a1006'], ground: ['#36260e', '#0d0803'], haze: 'rgba(244,188,96,A)', rock: '#150e05', body: 'moonlow', stars: 0.1, cloud: '255,200,120' },
    night: { sky: ['#010207', '#040a15', '#0b182a', '#1b3150'], sun: 'rgba(120,152,204,A)', rim: '150,180,230', m: ['#0f1b2c', '#08111c', '#03070d'], ground: ['#0d141c', '#020305'], haze: 'rgba(90,122,172,A)', rock: '#05080c', body: 'moonbig', stars: 1, cloud: '110,140,190' },
    holo: { room: 'holo', sky: ['#020509', '#05101b', '#081624'], sun: 'rgba(80,200,255,A)', rim: '110,220,255', ground: ['#07111b', '#010306'], haze: 'rgba(60,170,230,A)', rock: '#030609' },
    studio: { room: 'studio', sky: ['#05070a', '#0d1117', '#0a0d11'], sun: 'rgba(210,228,255,A)', rim: '200,222,255', ground: ['#0c1015', '#030405'], haze: 'rgba(170,200,240,A)', rock: '#050608' },
  };
  const GY = 176; // ground line in design units

  /* the top profile of a mesa layer: plateaus, slanted cliffs with ledges, now and then a thin spire; closed down to floor */
  function mesas(r, w, base, hMin, hMax, step, spire, floor) {
    const H = () => base - (hMin + r() * (hMax - hMin));
    let x = -30, y = H();
    const pts = [[x, floor], [x, y]];
    while (x < w + 30) {
      const flat = step * (0.6 + r() * 2.2), n = 2 + (r() * 3 | 0);
      for (let i = 0; i < n; i++) { x += flat / n; pts.push([x, y + (r() - 0.5) * 1.4]); }
      if (spire && r() < spire) { const sh = 10 + r() * (hMax - hMin) * 0.7, sw = 2.5 + r() * 4; pts.push([x + 1, y - sh * 0.35], [x + sw * 0.3, y - sh], [x + sw * 0.75, y - sh * 0.96], [x + sw, y - sh * 0.3], [x + sw + 2, y]); x += sw + 2; }
      const ny = r() < 0.2 ? base - r() * 3 : H(), dh = ny - y, run = Math.abs(dh) * (0.14 + r() * 0.2);
      if (Math.abs(dh) > 10 && r() < 0.55) { const my = y + dh * (0.35 + r() * 0.3), lw = step * (0.15 + r() * 0.25); pts.push([x + run * 0.5, my], [x + run * 0.5 + lw, my + (r() - 0.5)]); x += run * 0.5 + lw; pts.push([x + run * 0.5, ny]); x += run * 0.5; }
      else { x += run; pts.push([x, ny]); }
      y = ny;
    }
    pts.push([x, floor]);
    return pts;
  }
  const bgMix = (a, b, k) => { const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), A = p(a), B = p(b); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * k)).join(',') + ')'; };
  /* one mesa layer, textured (strata, erosion streaks, sun-side glow, fog at its foot) in its own canvas, then a rim of light on its top */
  function bgLayer(G, w, k, pts, col, P, sx, rimA, fogA, r) {
    const c = off(w * k, BH * k), g = c.getContext('2d'); g.scale(k, k);
    const path = () => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
    path(); g.fillStyle = col; g.fill();
    let top = GY; for (const p of pts) top = Math.min(top, p[1]);
    g.globalCompositeOperation = 'source-atop';
    for (let y = top; y < GY + 2; y += 2 + r() * 4) { const x = r() * w * 0.6 - w * 0.2, l = w * (0.3 + r() * 0.9); g.fillStyle = r() < 0.6 ? `rgba(0,0,0,${0.06 + r() * 0.08})` : `rgba(${P.rim},${0.02 + r() * 0.03})`; g.fillRect(x, y, l, 0.4 + r() * 0.9); }
    const vg = g.createLinearGradient(0, top, 0, GY); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.22)'); g.fillStyle = vg; g.fillRect(0, top, w, GY - top);
    const sg = g.createRadialGradient(sx, GY - 10, 0, sx, GY - 10, w * 0.5); sg.addColorStop(0, ca(P.sun, rimA * 0.35)); sg.addColorStop(1, ca(P.sun, 0)); g.fillStyle = sg; g.fillRect(0, 0, w, BH);
    const fg = g.createLinearGradient(0, top + (GY - top) * 0.25, 0, GY + 2); fg.addColorStop(0, ca(P.haze, 0)); fg.addColorStop(1, ca(P.haze, fogA)); g.fillStyle = fg; g.fillRect(0, top, w, GY + 2 - top);
    G.drawImage(c, 0, 0, w, BH);
    G.save(); G.globalCompositeOperation = 'lighter'; G.lineJoin = 'round';
    const rg = G.createLinearGradient(sx - w * 0.5, 0, sx + w * 0.5, 0); rg.addColorStop(0, `rgba(${P.rim},${rimA * 0.12})`); rg.addColorStop(0.5, `rgba(${P.rim},${rimA * 0.7})`); rg.addColorStop(1, `rgba(${P.rim},${rimA * 0.12})`);
    G.strokeStyle = rg; G.lineWidth = 0.7; G.beginPath();
    for (let i = 1; i < pts.length - 2; i++) { const a = pts[i], b = pts[i + 1]; if (Math.abs(b[1] - a[1]) < Math.abs(b[0] - a[0]) * 0.35) { G.moveTo(a[0], a[1] + 0.3); G.lineTo(b[0], b[1] + 0.3); } }
    G.stroke();
    G.restore();
  }
  /* what hangs in the sky: a ringed giant, moons; drawn faint so the scene always reads first */
  function bgBody(g, P, w, r) {
    const moon = (x, y, R, lit, a, crater) => {
      g.save(); g.globalAlpha = a;
      radial(g, x, y, R * 2.6, [[0, `rgba(${P.rim},.16)`], [1, `rgba(${P.rim},0)`]]);
      const mg = g.createLinearGradient(x + R * lit, y - R, x - R * lit, y + R); mg.addColorStop(0, `rgba(${P.rim},.95)`); mg.addColorStop(0.55, `rgba(${P.rim},.45)`); mg.addColorStop(1, 'rgba(10,14,22,.9)');
      g.fillStyle = mg; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
      if (crater) { g.fillStyle = 'rgba(0,0,0,.16)'; for (let i = 0; i < 6; i++) { const a0 = r() * TAU, d = r() * R * 0.7; g.beginPath(); g.arc(x + Math.cos(a0) * d, y + Math.sin(a0) * d, R * (0.08 + r() * 0.14), 0, TAU); g.fill(); } }
      g.restore();
    };
    if (P.body === 'ring') {
      const x = w * 0.17, y = 40, R = 40;
      g.save(); g.globalAlpha = 0.42;
      const ring = (a0, a1) => { g.save(); g.translate(x, y); g.rotate(-0.28); for (const [rr, lw, al] of [[1.95, 3.2, 0.35], [1.7, 1.6, 0.5], [1.5, 0.8, 0.3]]) { g.strokeStyle = `rgba(${P.cloud},${al})`; g.lineWidth = lw; g.beginPath(); g.ellipse(0, 0, R * rr, R * rr * 0.2, 0, a0, a1); g.stroke(); } g.restore(); };
      ring(Math.PI, TAU);
      const pg = g.createLinearGradient(x + R, y + R * 0.3, x - R, y - R * 0.4); pg.addColorStop(0, `rgba(${P.cloud},.9)`); pg.addColorStop(0.5, 'rgba(120,60,40,.7)'); pg.addColorStop(1, 'rgba(20,10,10,.9)');
      g.fillStyle = pg; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill();
      g.save(); g.beginPath(); g.arc(x, y, R, 0, TAU); g.clip(); g.translate(x, y); g.rotate(-0.28);
      for (let i = 0; i < 7; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,.12)' : `rgba(${P.cloud},.1)`; g.fillRect(-R, -R + i * R * 0.3 + r() * 4, R * 2, 2 + r() * 5); }
      g.restore();
      ring(0, Math.PI);
      g.restore();
    } else if (P.body === 'moons') { moon(w * 0.16, 44, 17, 0.8, 0.55, true); moon(w * 0.27, 24, 6, 0.8, 0.5, false); }
    else if (P.body === 'moon') moon(w * 0.2, 38, 13, 0.6, 0.6, true);
    else if (P.body === 'moonlow') moon(w * 0.14, GY - 70, 26, 0.9, 0.3, true);
    else if (P.body === 'moonbig') moon(w * 0.8, 46, 17, 0.25, 0.9, true);
  }
  /* the projector room (modules) and the armory bay (weapons) */
  function bgRoom(g, h, P, w, r) {
    const holo = P.room === 'holo', cx = w / 2;
    const wall = g.createLinearGradient(0, 0, 0, GY); wall.addColorStop(0, P.sky[0]); wall.addColorStop(0.62, P.sky[1]); wall.addColorStop(1, P.sky[2]); g.fillStyle = wall; g.fillRect(0, 0, w, GY + 1);
    const pw = holo ? 64 : 78, x0 = cx - Math.ceil(cx / pw) * pw;
    for (let x = x0; x < w; x += pw) { // wall panels with seams
      g.fillStyle = `rgba(${P.rim},${0.008 + r() * 0.022})`; g.fillRect(x + 1, 6, pw - 2, GY - 12);
      g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x, 0, 1.2, GY); g.fillStyle = `rgba(${P.rim},.05)`; g.fillRect(x + 1.2, 0, 0.6, GY);
    }
    for (const y of holo ? [44, 128] : [64, 138]) { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, y, w, 1.2); g.fillStyle = `rgba(${P.rim},.05)`; g.fillRect(0, y + 1.2, w, 0.6); }
    if (holo) {
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) { g.strokeStyle = `rgba(${P.rim},${0.05 - i * 0.008})`; g.lineWidth = 0.8; g.beginPath(); g.arc(cx, 98, 80 + i * 24, 0, TAU); g.stroke(); }
      for (let i = 0; i < 72; i++) { const a = i / 72 * TAU, r0 = 152, r1 = r0 + (i % 6 ? 3 : 8); g.strokeStyle = `rgba(${P.rim},.07)`; g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, 98 + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, 98 + Math.sin(a) * r1); g.stroke(); }
      for (const px of [w * 0.1, w * 0.9]) { const pg = g.createLinearGradient(px - 10, 0, px + 10, 0); pg.addColorStop(0, `rgba(${P.rim},0)`); pg.addColorStop(0.5, `rgba(${P.rim},.1)`); pg.addColorStop(1, `rgba(${P.rim},0)`); g.fillStyle = pg; g.fillRect(px - 10, 0, 20, GY); }
      g.fillStyle = `rgba(${P.rim},.35)`; g.fillRect(0, 10, w, 0.8);
      g.restore();
      g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, GY - 26, w, 12);
      for (let i = 0; i < w / 9; i++) { g.fillStyle = r() < 0.2 ? 'rgba(255,190,90,.5)' : `rgba(${P.rim},${0.15 + r() * 0.4})`; g.fillRect(r() * w, GY - 22 + r() * 5, 1.4, 1); }
    } else {
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const [y, a] of [[64, 0.32], [138, 0.16]]) { const lg = g.createLinearGradient(0, y - 7, 0, y + 9); lg.addColorStop(0, `rgba(${P.rim},0)`); lg.addColorStop(0.45, `rgba(${P.rim},${a * 0.3})`); lg.addColorStop(0.5, `rgba(${P.rim},${a})`); lg.addColorStop(0.58, `rgba(${P.rim},${a * 0.3})`); lg.addColorStop(1, `rgba(${P.rim},0)`); g.fillStyle = lg; g.fillRect(0, y - 7, w, 16); }
      g.restore();
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) { // lockers at both ends of the bay
        const lx = sx < 0 ? 14 + i * 30 : w - 40 - i * 30; if (Math.abs(lx + 13 - cx) < 150) continue;
        g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(lx, 76, 26, 56); g.strokeStyle = `rgba(${P.rim},.07)`; g.lineWidth = 0.7; g.strokeRect(lx + 0.5, 76.5, 25, 55);
        g.fillStyle = 'rgba(255,184,60,.55)'; g.fillRect(lx + 4, 81, 2.4, 1.4); g.fillStyle = `rgba(${P.rim},.06)`; for (let j = 0; j < 5; j++) g.fillRect(lx + 5, 92 + j * 7, 16, 1);
      }
      g.save(); g.beginPath(); g.rect(0, GY - 15, w, 6); g.clip(); g.fillStyle = 'rgba(40,34,20,.6)'; g.fillRect(0, GY - 15, w, 6);
      g.fillStyle = 'rgba(245,184,46,.16)'; for (let x = -10; x < w + 10; x += 10) { g.beginPath(); g.moveTo(x, GY - 9); g.lineTo(x + 6, GY - 15); g.lineTo(x + 10, GY - 15); g.lineTo(x + 4, GY - 9); g.fill(); }
      g.restore();
    }
    // floor: dark and glossy with perspective seams
    const fl = g.createLinearGradient(0, GY, 0, BH); fl.addColorStop(0, P.ground[0]); fl.addColorStop(1, P.ground[1]); g.fillStyle = fl; g.fillRect(0, GY, w, BH - GY);
    const vy = GY - (holo ? 70 : 95);
    g.save(); g.beginPath(); g.rect(0, GY, w, BH - GY); g.clip();
    for (let i = -16; i <= 16; i++) { const x1 = cx + i * (holo ? 54 : 70), a = (holo ? 0.13 : 0.06) * (1 - Math.abs(i) / 18); g.strokeStyle = holo ? `rgba(${P.rim},${a})` : `rgba(0,0,0,.5)`; g.lineWidth = holo ? 0.7 : 0.9; g.beginPath(); g.moveTo(cx + (x1 - cx) * (GY - vy) / (BH - vy), GY); g.lineTo(x1, BH); g.stroke(); }
    for (let j = 1; j < 9; j++) { const y = GY + (BH - GY) * (j / 9) ** 1.7; g.fillStyle = holo ? `rgba(${P.rim},${0.04 + j * 0.012})` : 'rgba(0,0,0,.4)'; g.fillRect(0, y, w, holo ? 0.7 : 0.9); }
    g.globalCompositeOperation = 'lighter';
    const rf = g.createLinearGradient(0, GY, 0, GY + 26); rf.addColorStop(0, ca(P.haze, holo ? 0.14 : 0.08)); rf.addColorStop(1, ca(P.haze, 0)); g.fillStyle = rf; g.fillRect(0, GY, w, 26);
    g.restore();
    g.fillStyle = ca(P.haze, 0.25); g.fillRect(0, GY, w, 0.8);
  }
  function buildBg(h) {
    const P = PAL[h.sc.pal] || PAL.cold, w = h.w, k = h.k, c = off(w * k, BH * k), g = c.getContext('2d'), r = rng(hash(h.sc.pal + ':' + (h.spec.id || '')));
    g.scale(k, k);
    if (P.room) { bgRoom(g, h, P, w, r); return c; }
    const sky = g.createLinearGradient(0, 0, 0, GY); sky.addColorStop(0, P.sky[0]); sky.addColorStop(0.42, P.sky[1]); sky.addColorStop(0.78, P.sky[2]); sky.addColorStop(1, P.sky[3]);
    g.fillStyle = sky; g.fillRect(0, 0, w, GY + 2);
    for (let i = 0; i < w * 0.5 * P.stars; i++) { // stars, thinning toward the horizon
      const x = r() * w, y = r() ** 1.6 * GY * 0.72, a = (0.2 + r() * 0.6) * (1 - y / (GY * 0.78)), big = r() < 0.06;
      g.fillStyle = `rgba(225,236,255,${a})`; g.fillRect(x, y, big ? 1.3 : 0.7, big ? 1.3 : 0.7);
      if (big && a > 0.35) { g.fillStyle = `rgba(225,236,255,${a * 0.3})`; g.fillRect(x - 2, y + 0.4, 5.3, 0.5); g.fillRect(x + 0.4, y - 2, 0.5, 5.3); }
    }
    const sx = w * (0.62 + r() * 0.2), sy = GY - 22;
    bgBody(g, P, w, r);
    for (let i = 0; i < 7; i++) { // long thin cloud bands lit from below
      const cx = r() * w, cy = 18 + r() * (GY - 90), L = 70 + r() * 170, T = 1.5 + r() * 4;
      g.save(); g.translate(cx, cy); g.scale(L, T); radial(g, 0, 0, 1, [[0, `rgba(${P.cloud},${0.07 + r() * 0.07})`], [1, `rgba(${P.cloud},0)`]]); g.restore();
      g.fillStyle = `rgba(${P.rim},.05)`; g.fillRect(cx - L * 0.4, cy + T * 0.55, L * 0.8, 0.5);
    }
    const sun = g.createRadialGradient(sx, sy, 0, sx, sy, w * 0.6); sun.addColorStop(0, ca(P.sun, 0.6)); sun.addColorStop(0.12, ca(P.sun, 0.3)); sun.addColorStop(0.4, ca(P.sun, 0.1)); sun.addColorStop(1, ca(P.sun, 0));
    g.fillStyle = sun; g.fillRect(0, 0, w, GY + 2);
    const hb = g.createLinearGradient(0, GY - 70, 0, GY); hb.addColorStop(0, ca(P.haze, 0)); hb.addColorStop(0.7, ca(P.haze, 0.14)); hb.addColorStop(1, ca(P.haze, 0.32)); g.fillStyle = hb; g.fillRect(0, GY - 70, w, 72);
    if (P.body !== 'moonbig') { radial(g, sx, sy, 22, [[0, ca(P.sun, 0.9)], [0.25, ca(P.sun, 0.45)], [1, ca(P.sun, 0)]]); radial(g, sx, sy, 6, [[0, 'rgba(255,252,240,.95)'], [0.7, ca(P.sun, 0.8)], [1, ca(P.sun, 0)]]); }
    // mesas, far → near, each fainter and hazier with distance
    const L = [[GY - 4, 34, 86, 46, 0.05, 0.5, 0.42, 0.08], [GY, 16, 50, 34, 0.12, 0.42, 0.26, 0.03], [GY + 1, 5, 22, 24, 0.08, 0.32, 0.12, 0]];
    L.forEach(([base, a, b, step, spire, rimA, fogA, hz], i) => { bgLayer(g, w, k, mesas(r, w, base, a, b, step, spire, GY + 3), bgMix(P.m[i], P.sky[3], hz), P, sx, rimA, fogA, r); });
    // ground: haze at the horizon, perspective grain, a sheen under the sun, stones that grow toward the viewer, cracks
    const gr = g.createLinearGradient(0, GY, 0, BH); gr.addColorStop(0, bgMix(P.ground[0], P.sky[3], 0.25)); gr.addColorStop(0.18, P.ground[0]); gr.addColorStop(1, P.ground[1]);
    g.fillStyle = gr; g.fillRect(0, GY, w, BH - GY);
    for (let j = 0; j < 34; j++) {
      const f = (j + r()) / 34, y = GY + 1 + (BH - GY) * f ** 1.8, n = 3 + (f * 9 | 0);
      for (let i = 0; i < n; i++) { const x = r() * w, len = (10 + r() * 46) * (0.4 + f * 1.8); g.fillStyle = r() < 0.6 ? `rgba(0,0,0,${0.08 + r() * 0.12})` : `rgba(${P.rim},${0.02 + r() * 0.035})`; g.fillRect(x, y, len, 0.35 + f * 1.3); }
    }
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(sx, GY + 6); g.scale(1, 0.16); radial(g, 0, 0, w * 0.4, [[0, ca(P.sun, 0.3)], [0.4, ca(P.sun, 0.1)], [1, ca(P.sun, 0)]]); g.restore();
    const vx = w / 2, vy = GY - 60;
    for (let i = 0; i < 6; i++) { // cracks running toward the viewer
      let x = r() * w, y = GY + 3 + r() * 14; g.strokeStyle = 'rgba(0,0,0,.32)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 7; s++) { const dx = x - vx, dy = y - vy, d = Math.hypot(dx, dy), st = 3 + (y - GY) * 0.25; x += dx / d * st + (r() - 0.5) * st; y += dy / d * st; g.lineTo(x, y); g.lineWidth += 0.12; }
      g.stroke();
    }
    for (let i = 0; i < w / 6; i++) { // stones, back-lit: a rim on top and a shadow toward the viewer
      const f = r() ** 1.5, x = r() * w, y = GY + 2 + f * (BH - GY - 4), s = (0.5 + f * 4.5) * (0.5 + r()), n = 5 + (r() * 3 | 0), sh = [];
      for (let q = 0; q < n; q++) { const a = Math.PI + q / (n - 1) * Math.PI, rr = s * (0.7 + r() * 0.5); sh.push([x + Math.cos(a) * rr * 1.3, y + Math.sin(a) * rr * 0.8]); }
      g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(x + s * 0.3, y + s * 0.25, s * 1.5, s * 0.4, 0, 0, TAU); g.fill();
      g.fillStyle = P.rock; g.beginPath(); sh.forEach((p, q) => (q ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill();
      g.strokeStyle = `rgba(${P.rim},${0.12 + (1 - f) * 0.14})`; g.lineWidth = 0.5; g.beginPath(); sh.slice(1, -1).forEach((p, q) => (q ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke();
    }
    const hz = g.createLinearGradient(0, GY - 3, 0, GY + 10); hz.addColorStop(0, ca(P.haze, 0)); hz.addColorStop(0.3, ca(P.haze, 0.3)); hz.addColorStop(1, ca(P.haze, 0)); g.fillStyle = hz; g.fillRect(0, GY - 3, w, 13);
    const fd = g.createLinearGradient(0, GY + 24, 0, BH); fd.addColorStop(0, 'rgba(0,0,0,0)'); fd.addColorStop(1, 'rgba(0,0,0,.4)'); g.fillStyle = fd; g.fillRect(0, GY + 24, w, BH - GY - 24);
    return c;
  }
  function buildOv(h) {
    const W = h.cv.width, H = h.cv.height, c = off(W, H), g = c.getContext('2d');
    g.save(); g.translate(W / 2, H / 2); g.scale(W / H, 1);
    const v = g.createRadialGradient(0, 0, H * 0.32, 0, 0, H * 0.78); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(0.55, 'rgba(0,0,0,.12)'); v.addColorStop(1, 'rgba(0,0,0,.55)');
    g.fillStyle = v; g.fillRect(-H / 2 - 1, -H / 2 - 1, H + 2, H + 2); g.restore();
    const lb = g.createLinearGradient(0, 0, 0, H); lb.addColorStop(0, 'rgba(0,0,0,.3)'); lb.addColorStop(0.08, 'rgba(0,0,0,0)'); lb.addColorStop(0.9, 'rgba(0,0,0,0)'); lb.addColorStop(1, 'rgba(0,0,0,.32)');
    g.fillStyle = lb; g.fillRect(0, 0, W, H);
    const d = Math.max(1, Math.round(h.dpr)); g.fillStyle = 'rgba(0,0,0,.035)'; for (let y = 0; y < H; y += 3 * d) g.fillRect(0, y, W, d); // a faint CRT texture, no more
    return c;
  }

  /* ---------- drawing primitives (design units) ---------- */
  function radial(g, x, y, r, stops) { const gr = g.createRadialGradient(x, y, 0, x, y, r); for (const s of stops) gr.addColorStop(s[0], s[1]); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  /* soft sprites shared by every preview, built once: a hot glow (white centre fading through rgb), a plain soft disc, lumpy top-lit puffs, fire */
  const SPR = new Map();
  function sprite(key, N, draw) { let c = SPR.get(key); if (!c) { c = off(N, N); draw(c.getContext('2d'), N); SPR.set(key, c); } return c; }
  const sprGlow = rgb => sprite('g' + rgb, 64, (g, N) => { const gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.16, `rgba(${rgb},.85)`); gr.addColorStop(0.45, `rgba(${rgb},.28)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, N, N); });
  const sprSoft = rgb => sprite('s' + rgb, 64, (g, N) => { const gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2); gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.5, `rgba(${rgb},.5)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, N, N); });
  const sprPuff = rgb => sprite('p' + rgb, 128, (g, N) => {
    const r = rng(77);
    for (let i = 0; i < 10; i++) { const a = r() * TAU, d = i ? N * 0.16 * (0.35 + r() * 0.65) : 0, x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d * 0.8, rr = N * (i ? 0.2 + r() * 0.12 : 0.34);
      const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, `rgba(${rgb},.55)`); gr.addColorStop(0.55, `rgba(${rgb},.3)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, N, N); }
    g.globalCompositeOperation = 'source-atop';
    const lt = g.createLinearGradient(N * 0.3, N * 0.12, N * 0.6, N * 0.9); lt.addColorStop(0, 'rgba(255,244,232,.2)'); lt.addColorStop(0.42, 'rgba(255,244,232,0)'); lt.addColorStop(0.62, 'rgba(0,0,0,0)'); lt.addColorStop(1, 'rgba(0,0,0,.28)');
    g.fillStyle = lt; g.fillRect(0, 0, N, N);
  });
  const sprFire = (cold, hot, v) => sprite('f' + (cold ? 1 : 0) + (hot ? 1 : 0) + (v | 0), 112, (g, N) => { // lumpy fire, three shapes per kind
    const r = rng(31 + (v | 0) * 7 + (hot ? 3 : 0)), st = hot ? (cold ? [[0, '255,255,255,.9'], [0.35, '196,232,255,.6'], [0.7, '110,176,255,.25'], [1, '50,100,220,0']] : [[0, '255,252,232,.9'], [0.3, '255,224,140,.65'], [0.65, '255,146,48,.3'], [1, '210,70,12,0']])
      : (cold ? [[0, '150,200,255,.6'], [0.5, '80,140,235,.3'], [1, '30,60,170,0']] : [[0, '255,166,64,.6'], [0.5, '232,88,24,.32'], [1, '120,30,8,0']]);
    for (let i = 0; i < 8; i++) { const a = r() * TAU, d = i ? N * 0.17 * (0.3 + r() * 0.7) : 0, x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d * 0.85, rr = N * (i ? 0.16 + r() * 0.14 : 0.3);
      const gr = g.createRadialGradient(x, y, 0, x, y, rr); for (const [o, c] of st) gr.addColorStop(o, `rgba(${c})`); g.fillStyle = gr; g.fillRect(0, 0, N, N); }
  });
  const BL = []; // scratch: fireball lobes of the blast being drawn
  let SA = 1; // the alpha in effect when the current primitive started: sprites fade with whatever fade the caller set
  const spr = (g, img, x, y, r, a) => { if (a <= 0.003 || r <= 0) return; g.globalAlpha = SA * (a > 1 ? 1 : a); g.drawImage(img, x - r, y - r, r * 2, r * 2); };
  /* the light the current palette edges silhouettes with ('r,g,b'), read from the canvas' preview handle */
  const palRim = g => { const hh = g.canvas && g.canvas.__maPrev, P = hh && hh.sc && PAL[hh.sc.pal]; return P ? P.rim : '255,190,130'; };
  function beam(g, x, top, bot, wd, rgb, a) {
    if (a <= 0) return;
    SA = g.globalAlpha; g.save(); g.globalCompositeOperation = 'lighter';
    let gr = g.createLinearGradient(x - wd * 4, 0, x + wd * 4, 0); gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.5, `rgba(${rgb},${a * 0.16})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(x - wd * 4, top, wd * 8, bot - top);
    gr = g.createLinearGradient(x - wd, 0, x + wd, 0);
    gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.3, `rgba(${rgb},${a * 0.32})`); gr.addColorStop(0.44, `rgba(${rgb},${a * 0.8})`); gr.addColorStop(0.5, `rgba(255,255,255,${a})`); gr.addColorStop(0.56, `rgba(${rgb},${a * 0.8})`); gr.addColorStop(0.7, `rgba(${rgb},${a * 0.32})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(x - wd, top, wd * 2, bot - top);
    radial(g, x, bot, wd * 3.5, [[0, `rgba(${rgb},${a * 0.5})`], [1, `rgba(${rgb},0)`]]);
    g.save(); g.translate(x, bot); g.scale(1, 0.26); spr(g, sprGlow(rgb), 0, 0, wd * 6, a * 0.75); g.restore();
    g.restore();
  }
  /* an explosion, stateless in its age (s): scorch, dust skirt, flash, fireball lobes that cool into a climbing smoke column, debris and sparks.
     Each part has its own seeded stream, so nothing jumps when another part ends. */
  function blast(g, x, y, age, R, seed, cold) {
    if (age < 0 || age > 3.2) return;
    const q = Math.sqrt(R / 15), end = cl((3.2 - age) / 0.9), rS = rng(seed), rF = rng(seed * 31 + 7), rD = rng(seed * 17 + 3), rK = rng(seed * 13 + 5);
    SA = g.globalAlpha; g.save();
    // scorch and the cooling glow on it
    g.save(); g.translate(x, y + 1); g.scale(1, 0.22); spr(g, sprSoft('10,7,6'), 0, 0, R * 1.6, 0.55 * cl(age / 0.12) * end); g.restore();
    // dust skirt rolling out along the ground
    const dust = sprPuff(cold ? '96,104,116' : '104,84,66');
    for (let i = 0; i < 4; i++) { const sd = i % 2 ? 1 : -1, v = (20 + rK() * 26) * q, st = rK() * 0.06, tt = age - st; if (tt < 0) continue;
      const px = x + sd * (R * 0.5 + v * tt * (1 - tt * 0.18)), pr = R * (0.45 + tt * 0.5) * (0.8 + i * 0.12);
      spr(g, dust, px, y - pr * 0.35, pr, 0.4 * cl(tt / 0.1) * cl((1.9 - tt) / 1.2)); }
    // smoke billowing out of the fireball and climbing
    const smk = sprPuff(cold ? '46,52,62' : '40,30,25'), ns = R < 10 ? 7 : 12;
    for (let i = 0; i < ns; i++) {
      const a0 = rS() * TAU, d = R * (0.1 + rS() * 0.55), st = 0.05 + rS() * 0.3, vy = (11 + rS() * 17) * (0.5 + R / 28), vx = (rS() - 0.35) * 8 * q, sz = 0.42 + rS() * 0.36, tt = age - st;
      if (tt < 0) continue;
      const px = x + Math.cos(a0) * d * (1 + tt * 0.4) + vx * tt, py = y - R * 0.55 + Math.sin(a0) * d * 0.5 - vy * tt * (1 - tt * 0.13), pr = R * sz * (1 + tt * 0.9);
      spr(g, smk, px, py, pr, 0.8 * cl(tt / 0.14) * cl((3.05 - age) / 1.5));
    }
    // the fireball: a lumpy body that darkens into the smoke (drawn normally, so it holds against bright skies), hot cores added on top
    const body = sprPuff(cold ? '88,130,190' : '198,84,28'), nl = R < 10 ? 5 : 8; BL.length = 0;
    for (let i = 0; i < nl; i++) {
      const a0 = rF() * TAU, d = R * (0.15 + rF() * 0.5), sz = 0.45 + rF() * 0.45, dl = rF() * 0.08, tt = cl((age - dl) / 1.05);
      if (age < dl || tt >= 1) continue;
      const px = x + Math.cos(a0) * d * (0.7 + tt * 0.5), py = y - R * 0.4 + Math.sin(a0) * d * 0.6 - tt * R * 0.85, rr = R * sz * (0.65 + tt * 0.75);
      spr(g, body, px, py, rr * 1.15, 0.85 * (1 - tt) ** 1.5); BL.push(px, py, rr, tt, i % 3);
    }
    g.globalCompositeOperation = 'lighter';
    if (age < 2.4) { const k = (1 - age / 2.4) ** 2; spr(g, sprGlow(cold ? '110,180,255' : '255,128,48'), x, y - R * 0.4, R * 3, 0.45 * k); }
    if (age < 1.3) { g.save(); g.translate(x, y + 1); g.scale(1, 0.25); spr(g, sprSoft(cold ? '120,190,255' : '255,110,30'), 0, 0, R * 1.3, 0.6 * (1 - age / 1.3)); g.restore(); }
    for (let i = 0; i < BL.length; i += 5) { const [px, py, rr, tt, v] = [BL[i], BL[i + 1], BL[i + 2], BL[i + 3], BL[i + 4]];
      spr(g, sprFire(cold, false, v), px, py, rr * 1.2, 0.9 * (1 - tt) ** 1.4);
      spr(g, sprFire(cold, true, (v + 1) % 3), px, py - rr * 0.1, rr * 0.9, 1 - tt * 1.9); }
    if (age < 0.16) { const k = 1 - age / 0.16; spr(g, sprGlow(cold ? '200,230,255' : '255,232,190'), x, y - R * 0.3, R * (1.6 + age * 8), k);
      g.save(); g.translate(x, y - R * 0.3); g.scale(2.6, 0.14); spr(g, sprGlow(cold ? '160,210,255' : '255,200,140'), 0, 0, R * 1.4, k * 0.8); g.restore(); }
    if (age < 0.45) { const k = 1 - age / 0.45; g.strokeStyle = cold ? `rgba(200,236,255,${0.55 * k})` : `rgba(255,226,180,${0.55 * k})`; g.lineWidth = 1.4 * k + 0.3; g.beginPath(); g.ellipse(x, y, R * (1 + age * 6.5), R * (1 + age * 6.5) * 0.2, 0, 0, TAU); g.stroke(); }
    // sparks
    g.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
      const a0 = -Math.PI / 2 + (rK() - 0.5) * 2.5, v = (90 + rK() * 170) * q, life = 0.3 + rK() * 0.45; if (age > life) continue;
      const vx = Math.cos(a0) * v, vy = Math.sin(a0) * v, p = (s) => [x + vx * s, y - R * 0.2 + vy * s + 260 * s * s], A = p(age), B = p(Math.max(0, age - 0.035));
      if (A[1] > y + 2) continue;
      g.strokeStyle = cold ? `rgba(200,235,255,${1 - age / life})` : `rgba(255,${200 - i * 6},${110 - i * 6},${1 - age / life})`; g.lineWidth = 0.9; g.beginPath(); g.moveTo(B[0], B[1]); g.lineTo(A[0], A[1]); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    // debris: dark chunks on ballistic arcs that land and lie until the end
    for (let i = 0; i < 9; i++) {
      const a0 = -Math.PI / 2 + (rD() - 0.5) * 2.1, v = (50 + rD() * 110) * q, sz = (0.6 + rD() * 1.1) * Math.max(0.7, q), spin = (rD() - 0.5) * 18, gy = y + rD() * 4;
      const vx = Math.cos(a0) * v, vy = Math.sin(a0) * v, tl = Math.max(0.05, (-vy + Math.sqrt(vy * vy + 4 * 115 * (gy - y + R * 0.2))) / 230), s = Math.min(age, tl);
      const px = x + vx * s, py = Math.min(gy, y - R * 0.2 + vy * s + 115 * s * s);
      const fa = cl((age - 0.03) / 0.06) * cl((2.2 - age) / 0.8); if (fa <= 0) continue;
      g.save(); g.translate(px, py); g.rotate(spin * s); g.globalAlpha = SA * fa * 0.95;
      g.fillStyle = i < 3 && age < 0.9 ? `rgb(${Math.round(255 - age * 200)},${Math.round(130 - age * 110)},${Math.round(40 - age * 30)})` : cold ? '#0f1318' : '#120d0a';
      g.beginPath(); g.moveTo(-sz, -sz * 0.3); g.lineTo(sz * 0.2, -sz); g.lineTo(sz * 1.1, -sz * 0.1); g.lineTo(sz * 0.4, sz * 0.7); g.lineTo(-sz * 0.7, sz * 0.5); g.closePath(); g.fill(); g.restore();
    }
    g.restore();
  }
  function streak(g, x0, y0, x1, y1, rgb, w) {
    SA = g.globalAlpha; g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    let gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.75, `rgba(${rgb},.18)`); gr.addColorStop(1, `rgba(${rgb},.45)`);
    g.strokeStyle = gr; g.lineWidth = w * 3.4; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.8, `rgba(${rgb},.85)`); gr.addColorStop(1, 'rgba(255,255,255,1)');
    g.strokeStyle = gr; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    spr(g, sprGlow(rgb), x1, y1, w * 2.8, 0.9);
    g.restore();
  }
  /* bug tones derived from the base colour, cached per colour */
  const BUGC = new Map();
  function bugTone(col) {
    let c = BUGC.get(col); if (c) return c;
    const m = /^#([0-9a-f]{6})$/i.exec(col), v = m ? [0, 2, 4].map(i => parseInt(m[1].slice(i, i + 2), 16)) : [20, 13, 9];
    const f = (k, add) => 'rgb(' + v.map(c => Math.round(Math.min(255, c * k + add))).join(',') + ')';
    c = { base: m ? col : 'rgb(20,13,9)', hi: f(2.6, 34), mid: f(1.55, 12), lo: f(0.45, 0), leg: f(0.9, 3), far: f(1.25, 10), seam: f(0.3, 0) };
    BUGC.set(col, c); return c;
  }
  /* a Swarm bug in side view (facing +x when dir = 1): plated abdomen, a spined shield over the thorax, a lowered head with working
     mandibles and glowing eyes, six jointed legs on a tripod gait driven by ph; big = a hulking heavy with a crest of spines */
  function bug(g, x, y, s, ph, dir, col, eye, big) { // a side-view Swarm bug, legs cycling with ph
    const T = bugTone(col || '#140d09'), B = big ? 1 : 0, bob = Math.sin(ph * 2) * 0.35, rim = palRim(g);
    g.save(); g.translate(x, y); g.scale(dir * s, s); g.lineCap = 'round'; g.lineJoin = 'round';
    const L1 = big ? 9.5 : 7.6, L2 = big ? 14.5 : 12, sp = big ? 1.12 : 1;
    const leg = (hx, hy, fx, phs, near) => {
      const f = ph + phs, X = fx * sp + Math.sin(f) * 4.4, Y = -Math.max(0, Math.cos(f)) * 3.2;
      let dx = X - hx, dy = Y - hy, d = Math.hypot(dx, dy); const mx = (L1 + L2) * 0.985; if (d > mx) { dx *= mx / d; dy *= mx / d; d = mx; }
      const a0 = Math.atan2(dy, dx), ac = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
      let kx = hx + Math.cos(a0 - ac) * L1, ky = hy + Math.sin(a0 - ac) * L1; const ky2 = hy + Math.sin(a0 + ac) * L1;
      if (ky2 < ky) { kx = hx + Math.cos(a0 + ac) * L1; ky = ky2; }
      const fx2 = hx + dx, fy2 = hy + dy, k = near ? 1 : 0.85;
      g.strokeStyle = near ? T.leg : T.far; g.lineWidth = (big ? 2.7 : 1.9) * k; g.beginPath(); g.moveTo(hx, hy); g.lineTo(kx, ky); g.stroke();
      g.lineWidth = (big ? 1.7 : 1.15) * k; g.beginPath(); g.moveTo(kx + 1.4, ky - 1.8); g.lineTo(kx, ky); g.lineTo(fx2, fy2); g.lineTo(fx2 + (fx2 > hx ? 1.8 : -1.8), fy2 + 0.3); g.stroke();
    };
    const hy = (big ? -8.5 : -6.4) + bob;
    leg(-5.5, hy - 1, -16, Math.PI, false); leg(2, hy - 1, 1.5, 0, false); leg(8.5, hy - 1, 18.5, Math.PI, false);
    const ax = big ? -13 : -12, ay = (big ? -15 : -12) + bob, arx = big ? 14 : 12, ary = big ? 9 : 6.9;
    const gr = g.createLinearGradient(0, ay - ary - 5 - B * 6, 0, -3); gr.addColorStop(0, T.mid); gr.addColorStop(0.4, T.base); gr.addColorStop(1, T.lo);
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(ax, ay, arx, ary, -0.14, 0, TAU); g.fill(); // abdomen
    g.beginPath(); g.moveTo(ax - arx * 0.85, ay - 2); g.lineTo(ax - arx - 4.5, ay - 5 - B * 2); g.lineTo(ax - arx * 0.8, ay + 2.4); g.fill(); // tail spike
    const tb = bob, cr = B * 5.5; // thorax shield with a crest
    g.beginPath(); g.moveTo(-5, -7.5 + tb); g.quadraticCurveTo(-4.5, -18.5 + tb - cr, 3.5, -19.5 + tb - cr); g.quadraticCurveTo(11, -18.5 + tb - cr * 0.8, 12, -10.5 + tb); g.lineTo(9, -6.2 + tb); g.quadraticCurveTo(2, -4.6 + tb, -5, -7.5 + tb); g.fill();
    const hx = big ? 15 : 13.4, hyy = (big ? -11 : -9.2) + bob, hrx = big ? 7 : 5.4, hry = big ? 5.6 : 4.4;
    g.beginPath(); g.ellipse(hx, hyy, hrx, hry, 0.45, 0, TAU); g.fill(); // head
    const spikes = big ? [[-2, 5.5, -0.5], [3.5, 7, -0.25], [8.5, 5.5, 0.05], [ax - 4, 5, -0.6], [ax + 3.5, 4.2, -0.4]] : [[0, 3, -0.35], [5, 2.6, -0.1]];
    for (const [sx, sl, sa] of spikes) { const top = sx < -4 ? ay - ary * Math.sqrt(Math.max(0, 1 - ((sx - ax) / arx) ** 2)) + 1 : -19 + tb - cr * (1 - Math.abs(sx - 3.5) / 12) + 0.8; g.beginPath(); g.moveTo(sx - 1.6, top + 0.6); g.lineTo(sx + Math.sin(sa) * sl - 0.4, top - Math.cos(sa) * sl); g.lineTo(sx + 1.6, top + 0.8); g.fill(); }
    // plate seams and gloss on the abdomen
    g.save(); g.translate(ax, ay); g.rotate(-0.14);
    for (const bx of [-arx * 0.55, -arx * 0.15, arx * 0.27]) { const hh = ary * Math.sqrt(1 - (bx / arx) ** 2) * 0.92;
      g.strokeStyle = T.seam; g.lineWidth = 0.9; g.beginPath(); g.ellipse(bx, 0, 2.4, hh, 0, -Math.PI / 2, Math.PI / 2); g.stroke();
      g.strokeStyle = T.mid; g.lineWidth = 0.5; g.beginPath(); g.ellipse(bx - 1, 0, 2.4, hh * 0.92, 0, -Math.PI / 2, -0.2); g.stroke(); }
    g.globalAlpha = 0.55; g.strokeStyle = T.hi; g.lineWidth = 1; g.beginPath(); g.ellipse(-arx * 0.1, -ary * 0.3, arx * 0.62, ary * 0.5, 0, Math.PI * 1.18, Math.PI * 1.8); g.stroke(); g.globalAlpha = 1;
    g.restore();
    g.strokeStyle = T.seam; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-1, -6 + tb); g.quadraticCurveTo(3, -13 + tb - cr * 0.6, 9.5, -8 + tb); g.stroke(); // shield seam
    // mandibles and antenna
    const op = (0.5 + 0.5 * Math.sin(ph * 1.3)) * 1.6, mx0 = hx + hrx * 0.75;
    g.fillStyle = T.mid;
    g.beginPath(); g.moveTo(mx0 - 0.5, hyy - 1.4); g.quadraticCurveTo(mx0 + 6, hyy - 3.6 - op, mx0 + 9 + B * 2, hyy + 1.6 - op * 0.3); g.lineTo(mx0 + 7.2 + B * 2, hyy + 0.2 - op * 0.3); g.quadraticCurveTo(mx0 + 4, hyy - 1.4 - op * 0.5, mx0, hyy + 0.4); g.fill();
    g.beginPath(); g.moveTo(mx0 - 1, hyy + 1); g.quadraticCurveTo(mx0 + 5, hyy + 4.4 + op, mx0 + 8.4 + B * 2, hyy + 2.2 + op * 0.4); g.lineTo(mx0 + 6.6 + B * 2, hyy + 1.6 + op * 0.3); g.quadraticCurveTo(mx0 + 3.4, hyy + 2.4, mx0 - 1, hyy + 2.4); g.fill();
    if (!big) { g.strokeStyle = T.leg; g.lineWidth = 0.55; g.beginPath(); g.moveTo(hx + 1, hyy - hry + 0.6); g.quadraticCurveTo(hx + 4, hyy - 10 + Math.sin(ph * 0.7) * 0.8, hx + 9, hyy - 9.5 + Math.sin(ph * 0.7 + 1) * 1.2); g.stroke(); }
    // rim light along the top edges
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rim},.42)`; g.lineWidth = 0.75;
    g.beginPath(); g.ellipse(ax, ay, arx, ary, -0.14, Math.PI + 0.3, TAU - 0.25); g.stroke();
    g.beginPath(); g.moveTo(-4.5, -15 + tb - cr * 0.7); g.quadraticCurveTo(-3.6, -18.3 + tb - cr, 3.5, -19.3 + tb - cr); g.quadraticCurveTo(10.6, -18.3 + tb - cr * 0.8, 11.6, -11.5 + tb); g.stroke();
    g.beginPath(); g.ellipse(hx, hyy, hrx, hry, 0.45, Math.PI + 0.5, TAU + 0.2); g.stroke();
    if (eye !== false) { const ec = eye || 'rgba(255,150,60,.95)', ex = hx + hrx * 0.45, ey = hyy - hry * 0.3;
      radial(g, ex, ey, big ? 4.2 : 3.2, [[0, ec], [1, 'rgba(0,0,0,0)']]);
      g.fillStyle = ec; g.beginPath(); g.arc(ex, ey, big ? 1.5 : 1.15, 0, TAU); g.fill(); g.beginPath(); g.arc(ex - 1.9, ey - 0.6, big ? 0.9 : 0.7, 0, TAU); g.fill(); }
    g.restore();
    leg(-8, hy, -19, 0, true); leg(-0.5, hy, -2, Math.PI, true); leg(6.5, hy, 16, 0, true);
    g.restore();
  }
  /* a trooper in side view facing right: boots, armoured legs, belt, plated chest, back pack, a cape, a helmet with a lit visor slit, and a
     rifle held at aim around (2, -27); rim = the edge light ('rgba(...)'), the palette's own light when left out */
  function soldier(g, x, y, s, aim, rim) { // a trooper silhouette with a rim light, rifle at aim angle
    rim = rim || `rgba(${palRim(g)},.7)`; aim = aim || 0; SA = g.globalAlpha;
    g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
    const D = '#0a0d11', M = '#151b22', C = '#0c0f13';
    // cape behind, flared back by the wind
    g.fillStyle = '#0b0d11'; g.beginPath(); g.moveTo(-4, -34); g.quadraticCurveTo(-11, -31, -13.5, -19); g.lineTo(-15.5, -11.5); g.lineTo(-12.6, -12.8); g.lineTo(-11.8, -10.4); g.lineTo(-9.4, -12.6); g.lineTo(-7.6, -11); g.quadraticCurveTo(-6.6, -24, -2.5, -31); g.closePath(); g.fill();
    // legs: back leg straight, front leg bent forward
    const limb = (pts, w0, w1, col) => { g.strokeStyle = col; for (let i = 0; i < pts.length - 1; i++) { g.lineWidth = i ? w1 : w0; g.beginPath(); g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[i + 1][0], pts[i + 1][1]); g.stroke(); } };
    limb([[-1.5, -15.5], [-3.6, -8.2], [-5, -2]], 3.8, 3, D);
    limb([[1.8, -15.5], [4.6, -8.8], [3.6, -2]], 3.9, 3.1, M);
    g.fillStyle = D; g.beginPath(); g.moveTo(-7.4, 0); g.lineTo(-7, -2.8); g.lineTo(-3.4, -3.2); g.lineTo(-2.2, 0); g.closePath(); g.fill();
    g.fillStyle = M; g.beginPath(); g.moveTo(1.6, 0); g.lineTo(1.8, -3.2); g.lineTo(5, -3); g.lineTo(7.6, -0.8); g.lineTo(7.6, 0); g.closePath(); g.fill();
    g.fillStyle = '#1d242d'; g.beginPath(); g.arc(4.9, -8.8, 1.9, 0, TAU); g.fill(); // knee pad
    // pack, belt, torso
    g.fillStyle = C; g.beginPath(); g.moveTo(-9.6, -33); g.lineTo(-5, -34); g.lineTo(-4.6, -21); g.lineTo(-9.2, -22.5); g.closePath(); g.fill();
    g.fillStyle = D; g.fillRect(-5, -18, 9.8, 3.4); g.fillStyle = M; g.fillRect(-4.2, -17.6, 2.6, 3.6); g.fillRect(1.6, -17.6, 2.8, 3.4);
    g.fillStyle = M; g.beginPath(); g.moveTo(-4.8, -17.5); g.lineTo(-5.8, -26); g.lineTo(-5.6, -32.4); g.lineTo(-2.5, -35.4); g.lineTo(3.8, -35.2); g.lineTo(6.4, -31.4); g.lineTo(6.2, -25); g.lineTo(4.6, -17.5); g.closePath(); g.fill();
    g.strokeStyle = D; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-5.2, -26.5); g.lineTo(6, -26.8); g.moveTo(0.8, -35); g.lineTo(0.4, -27); g.stroke(); // plate seams
    // helmet: dome, brow, neck guard, visor slit
    g.fillStyle = M; g.beginPath(); g.moveTo(-5, -34.4); g.lineTo(-5.4, -38.5); g.quadraticCurveTo(-4.8, -44, 0.6, -44); g.quadraticCurveTo(5.8, -43.8, 6.2, -39.2); g.lineTo(6.4, -36.2); g.lineTo(3, -35.2); g.lineTo(-1.5, -35); g.closePath(); g.fill();
    g.fillStyle = D; g.beginPath(); g.moveTo(1.2, -40.6); g.lineTo(6.5, -40.2); g.lineTo(6.6, -37.6); g.lineTo(1.4, -38.2); g.closePath(); g.fill();
    // arms and rifle (rotated about the shoulder pivot)
    const ca2 = Math.cos(aim), sa2 = Math.sin(aim), at = (lx, ly) => [2 + lx * ca2 - ly * sa2, -27 + lx * sa2 + ly * ca2];
    const grip = at(1.5, 1.6), fore = at(10.5, 1.4), sh = [0.5, -32.5], sh2 = [3.2, -32];
    limb([sh, [sh[0] - 1.5, (sh[1] + grip[1]) / 2 + 2.5], grip], 3, 2.6, D);
    g.save(); g.translate(2, -27); g.rotate(aim);
    g.fillStyle = C; g.beginPath();
    g.moveTo(-6, -1.8); g.lineTo(-1, -2.4); g.lineTo(-1, -3.2); g.lineTo(9.5, -3.2); g.lineTo(10, -2); g.lineTo(16.5, -1.9); g.lineTo(16.5, -1); g.lineTo(22.5, -0.9); g.lineTo(22.5, -1.6); g.lineTo(24.6, -1.6); g.lineTo(24.6, 1.4); g.lineTo(16.5, 1.4); g.lineTo(16, 2.2); g.lineTo(8.6, 2.2);
    g.lineTo(8.2, 7); g.lineTo(5.6, 7.4); g.lineTo(5.4, 2.2); g.lineTo(3.2, 2.2); g.lineTo(2.2, 5.6); g.lineTo(0.4, 5.6); g.lineTo(0.6, 2.2); g.lineTo(-1.2, 2.4); g.lineTo(-6.2, 3.4); g.closePath(); g.fill();
    g.fillStyle = M; g.fillRect(2.6, -5.4, 5.6, 2.2); g.fillRect(10.5, -1.6, 5.2, 2.8);
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = rim; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-5.5, -1.9); g.lineTo(-1, -2.5); g.moveTo(2.8, -5.4); g.lineTo(8, -5.4); g.moveTo(9.8, -2.1); g.lineTo(16.5, -2); g.moveTo(16.6, -1.1); g.lineTo(24.4, -1.7); g.stroke();
    g.restore();
    g.fillStyle = M; g.beginPath(); g.moveTo(-3.2, -35.6); g.quadraticCurveTo(2, -37.5, 5, -34.4); g.lineTo(5.2, -30.8); g.quadraticCurveTo(1, -29.6, -3, -31); g.closePath(); g.fill(); // pauldron
    limb([sh2, [(sh2[0] + fore[0]) / 2 + 0.5, (sh2[1] + fore[1]) / 2 + 3], fore], 3, 2.5, M);
    // rim light down the front, visor glow
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = rim; g.lineWidth = 0.85;
    g.beginPath(); g.moveTo(-2.8, -43.2); g.quadraticCurveTo(5.6, -44.2, 6.2, -39.4); g.stroke();
    g.beginPath(); g.moveTo(-2.6, -36.8); g.quadraticCurveTo(2.5, -38.4, 5.2, -34.6); g.moveTo(6.4, -30.5); g.lineTo(6.1, -25.2); g.lineTo(4.7, -18.6); g.stroke();
    g.beginPath(); g.moveTo(2.4, -15.2); g.lineTo(5.3, -9.4); g.lineTo(4.4, -2.4); g.moveTo(5.1, -3); g.lineTo(7.6, -0.9); g.stroke();
    g.lineWidth = 0.5; g.beginPath(); g.moveTo(-4.4, -33.6); g.quadraticCurveTo(-10.4, -30.4, -12.8, -19.5); g.stroke();
    g.fillStyle = 'rgba(120,226,255,.95)'; g.beginPath(); g.moveTo(1.6, -40.1); g.lineTo(6.3, -39.7); g.lineTo(6.3, -38.6); g.lineTo(1.7, -38.9); g.closePath(); g.fill();
    spr(g, sprGlow('90,200,255'), 4.4, -39.3, 4.5, 0.55);
    g.restore();
  }
  /* our Falcon-1 strike jet in side view, nose right: a long needle nose, bubble canopy, swept tail, a bomb on the belly pylon */
  function jetSide(g, x, y, s, flip) { // our Falcon-1, side view, nose right
    g.save(); g.translate(x, y); g.scale(flip ? -s : s, s); g.lineJoin = 'round';
    const rim = palRim(g); SA = g.globalAlpha;
    g.fillStyle = '#0a0d11'; g.beginPath(); g.moveTo(-13, -4.4); g.lineTo(-20.5, -14.6); g.lineTo(-24.6, -14.6); g.lineTo(-23.4, -3.6); g.closePath(); g.fill(); // tail fin
    g.fillStyle = '#0c1015'; g.beginPath(); g.moveTo(-1, 4); g.lineTo(-0.2, 6.2); g.lineTo(1.6, 6.2); g.lineTo(2.4, 4); g.closePath(); g.fill(); // pylon
    g.beginPath(); g.ellipse(0.6, 7.6, 6.4, 1.7, 0, 0, TAU); g.fill(); g.beginPath(); g.moveTo(-5.2, 7.6); g.lineTo(-7.4, 5.4); g.lineTo(-7.4, 9.8); g.closePath(); g.fill(); // bomb
    const fg = g.createLinearGradient(0, -8, 0, 5); fg.addColorStop(0, '#2a333e'); fg.addColorStop(0.45, '#141a21'); fg.addColorStop(1, '#06080b');
    g.fillStyle = fg; g.beginPath(); g.moveTo(27, 0.6); g.lineTo(19, -2.2); g.lineTo(12, -4.2); g.lineTo(-6, -4.9); g.lineTo(-16, -4.5); g.lineTo(-24, -3.2); g.lineTo(-26.4, -1.2); g.lineTo(-26.4, 2.2); g.lineTo(-20, 3.4); g.lineTo(-6, 4.3); g.lineTo(10, 3.4); g.lineTo(20, 1.8); g.closePath(); g.fill();
    g.fillStyle = '#05070a'; g.beginPath(); g.moveTo(8.4, -0.6); g.lineTo(13, 0.6); g.lineTo(8, 2.2); g.closePath(); g.fill(); // intake
    g.fillStyle = '#0d1116'; g.beginPath(); g.moveTo(6, 1.4); g.lineTo(-10, 1.8); g.lineTo(-16.5, 3.6); g.lineTo(2, 3.2); g.closePath(); g.fill(); // wing, edge-on
    g.beginPath(); g.moveTo(-17, 0.4); g.lineTo(-27.5, -0.6); g.lineTo(-26.5, 1.6); g.lineTo(-18, 1.8); g.closePath(); g.fill(); // tailplane
    const cg = g.createLinearGradient(0, -8.6, 0, -4); cg.addColorStop(0, 'rgba(190,226,250,.9)'); cg.addColorStop(0.5, 'rgba(90,140,180,.8)'); cg.addColorStop(1, 'rgba(20,34,48,.9)');
    g.fillStyle = cg; g.beginPath(); g.moveTo(13.4, -4.1); g.quadraticCurveTo(8, -8.8, 0, -7.6); g.lineTo(-2.6, -4.8); g.closePath(); g.fill(); // canopy
    g.fillStyle = 'rgba(245,184,46,.85)'; g.beginPath(); g.moveTo(-17.6, -7.6); g.lineTo(-22.4, -7.6); g.lineTo(-23.2, -9.6); g.lineTo(-18.8, -9.6); g.closePath(); g.fill(); // fin stripe
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.45; g.beginPath(); g.moveTo(-6, -4.8); g.lineTo(-6, 4.2); g.moveTo(14.5, -3.4); g.lineTo(14.5, 2.6); g.moveTo(-15, -4.4); g.lineTo(-15, 3.4); g.stroke();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = `rgba(${rim},.6)`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(26, 0.2); g.lineTo(19, -2.3); g.lineTo(13.4, -4.1); g.moveTo(-2.6, -4.9); g.lineTo(-16, -4.6); g.lineTo(-24, -3.3); g.moveTo(-13.2, -4.6); g.lineTo(-20.5, -14.6); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(10, -6.4); g.quadraticCurveTo(6, -8, 1.5, -7.4); g.stroke();
    spr(g, sprGlow('255,70,60'), -24, -14.6, 2.2, 0.9);
    const fl = g.createLinearGradient(-26, 0, -42, 0); fl.addColorStop(0, 'rgba(255,240,210,.95)'); fl.addColorStop(0.3, 'rgba(255,160,70,.6)'); fl.addColorStop(1, 'rgba(255,90,30,0)');
    g.fillStyle = fl; g.beginPath(); g.moveTo(-26.4, -1.4); g.quadraticCurveTo(-34, -0.4, -42, 0.5); g.quadraticCurveTo(-34, 1.6, -26.4, 2.4); g.closePath(); g.fill();
    spr(g, sprGlow('255,150,60'), -26.5, 0.5, 9, 0.95);
    for (let i = 1; i < 4; i++) spr(g, sprGlow('255,220,170'), -26.5 - i * 4.2, 0.5, 1.6 - i * 0.3, 0.7 - i * 0.15);
    g.restore();
  }
  function pod(g, x, y, a, s, rgb) { // a hellpod pointing along angle a (0 = down)
    g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
    g.fillStyle = '#1a2027'; g.beginPath(); g.moveTo(-7, -16); g.lineTo(7, -16); g.lineTo(9, -5); g.lineTo(9, 8); g.lineTo(0, 19); g.lineTo(-9, 8); g.lineTo(-9, -5); g.closePath(); g.fill();
    g.fillStyle = '#0c0f13'; g.beginPath(); g.moveTo(-7, -16); g.lineTo(-13, -21); g.lineTo(-13, -11); g.lineTo(-9, -7); g.closePath(); g.moveTo(7, -16); g.lineTo(13, -21); g.lineTo(13, -11); g.lineTo(9, -7); g.closePath(); g.fill();
    g.fillStyle = `rgb(${rgb})`; g.fillRect(-9, -2, 18, 3);
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-8.5, -5); g.lineTo(-8.5, 8); g.stroke();
    g.restore();
  }
  function fireTrail(g, x, y, ang, len, w, k) {
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y); g.rotate(ang);
    const gr = g.createLinearGradient(0, 0, 0, -len); gr.addColorStop(0, `rgba(255,240,200,${0.95 * k})`); gr.addColorStop(0.15, `rgba(255,150,50,${0.7 * k})`); gr.addColorStop(1, 'rgba(160,50,20,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-w, 0); g.lineTo(w, 0); g.lineTo(w * 0.3, -len); g.lineTo(-w * 0.3, -len); g.closePath(); g.fill(); g.restore();
  }
  function flames(g, x0, x1, base, hgt, t, k, seed) { // a flickering fire wall
    if (k <= 0) return;
    const r = rng(seed), H = hgt * k; SA = g.globalAlpha;
    g.save(); g.globalCompositeOperation = 'lighter';
    const bg = g.createLinearGradient(0, base + 4, 0, base - H * 0.7); bg.addColorStop(0, 'rgba(255,120,40,0)'); bg.addColorStop(0.12, 'rgba(255,130,45,.4)'); bg.addColorStop(1, 'rgba(255,80,20,0)');
    g.fillStyle = bg; g.fillRect(x0 - 12, base - H * 0.7, x1 - x0 + 24, H * 0.7 + 4);
    const lay = [[1.08, 10, 'rgba(255,96,30,.42)', 'rgba(200,44,12,.26)', 'rgba(90,14,4,0)'], [0.72, 7, 'rgba(255,170,74,.55)', 'rgba(255,104,30,.36)', 'rgba(200,50,10,0)'], [0.36, 4, 'rgba(255,246,214,.85)', 'rgba(255,206,120,.5)', 'rgba(255,150,60,0)']]
      .map(([hk, wd, a, b, c]) => { const gr = g.createLinearGradient(0, base, 0, base - H * 1.15 * hk); gr.addColorStop(0, a); gr.addColorStop(0.5, b); gr.addColorStop(1, c); return [hk, wd, gr]; });
    const tongue = (x, wd, hh, sw) => { g.beginPath(); g.moveTo(x - wd, base); g.bezierCurveTo(x - wd * 0.9, base - hh * 0.45, x - wd * 0.2 + sw * 0.5, base - hh * 0.6, x + sw, base - hh); g.bezierCurveTo(x + wd * 0.1 + sw * 0.6, base - hh * 0.55, x + wd * 0.95, base - hh * 0.35, x + wd, base); g.closePath(); g.fill(); };
    const T = [];
    for (let x = x0; x < x1; x += 7) { const a = r() * 20, b = r(); const f = 0.66 + 0.34 * Math.sin(t * 8 + a) * Math.sin(t * 4.7 + x * 0.7); T.push([x + Math.sin(a) * 2, hgt * k * (0.45 + b * 0.65) * f, Math.sin(t * 5 + x * 0.3 + a) * 5]); }
    for (const [hk, wd, gr] of lay) { g.fillStyle = gr; for (const [x, hh, sw] of T) tongue(x, wd, hh * hk, sw * (0.6 + hk * 0.4)); }
    const sp = sprGlow('255,190,100'), n = Math.max(2, (x1 - x0) / 14 | 0);
    for (let i = 0; i < n; i++) { const sx = x0 + r() * (x1 - x0), per = 0.8 + r() * 0.7, o = r() * per, ph = ((t + o) % per) / per; spr(g, sp, sx + Math.sin(t * 3 + i) * 3 + ph * 6, base - ph * H * 1.6, 1.4, (1 - ph) * k); }
    g.restore();
  }
  function bolt(g, x0, y0, x1, y1, rgb, seed, jag) { // a jagged lightning arc
    const r = rng(seed), n = 9, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const pts = [[x0, y0]];
    for (let i = 1; i < n; i++) { const t = i / n, o = (r() - 0.5) * jag * (0.6 + Math.sin(t * Math.PI)); pts.push([x0 + dx * t + nx * o, y0 + dy * t + ny * o]); }
    pts.push([x1, y1]);
    const br = [];
    for (let b = 0; b < 2; b++) { const p = pts[2 + (r() * (n - 4) | 0)], an = Math.atan2(dy, dx) + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.6), len = L * (0.1 + r() * 0.14), q = [p]; let px = p[0], py = p[1];
      for (let k = 0; k < 3; k++) { px += Math.cos(an) * len / 3 + (r() - 0.5) * jag * 0.4; py += Math.sin(an) * len / 3 + (r() - 0.5) * jag * 0.4; q.push([px, py]); } br.push(q); }
    SA = g.globalAlpha; g.save(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round'; g.lineCap = 'round';
    const line = P => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.stroke(); };
    for (const [w, a] of [[7, 0.1], [3, 0.32], [1.5, 0.75]]) { g.strokeStyle = `rgba(${rgb},${a})`; g.lineWidth = w; line(pts); g.lineWidth = w * 0.55; for (const q of br) line(q); }
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 0.75; line(pts); g.lineWidth = 0.45; for (const q of br) line(q);
    const gs = sprGlow(rgb); spr(g, gs, x0, y0, 6, 0.8); spr(g, gs, x1, y1, 9, 0.9);
    g.restore();
  }
  function smokePuff(g, x, y, r0, a, col) { if (a <= 0.003 || r0 <= 0) return; const ga = g.globalAlpha; g.globalAlpha = ga * Math.min(1, a); g.drawImage(sprPuff(col || '150,156,164'), x - r0, y - r0, r0 * 2, r0 * 2); g.globalAlpha = ga; }

  /* turrets and emplacements, side view, facing right, standing on (x, y) */
  function turret(g, kind, x, y, aim, fire) {
    g.save(); g.translate(x, y);
    const dark = '#11161c', mid = '#1e252d', rim = 'rgba(190,230,190,.55)';
    g.fillStyle = dark; g.strokeStyle = dark; g.lineCap = 'round';
    const legs = () => { g.lineWidth = 2.4; g.beginPath(); g.moveTo(-2, -16); g.lineTo(-13, 0); g.moveTo(2, -16); g.lineTo(13, 0); g.moveTo(0, -16); g.lineTo(0, 0); g.stroke(); g.fillRect(-6, -20, 12, 5); };
    if (kind === 'sentry' || kind === 'rsentry') {
      legs(); g.translate(0, -24); g.rotate(aim);
      g.fillStyle = mid; g.fillRect(-12, -7, 22, 13);
      g.fillStyle = dark; if (kind === 'sentry') { g.fillRect(10, -5, 18, 3); g.fillRect(10, 1, 18, 3); } else { g.fillRect(9, -8, 13, 7); g.fillRect(9, 1, 13, 7); g.fillStyle = 'rgba(255,190,120,.9)'; g.fillRect(22, -6, 3, 3); g.fillRect(22, 3, 3, 3); }
      g.fillStyle = 'rgba(120,255,140,.9)'; g.fillRect(-9, -4, 3, 2);
      g.strokeStyle = rim; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-12, -7); g.lineTo(10, -7); g.stroke();
      if (fire) { g.globalCompositeOperation = 'lighter'; radial(g, 30, kind === 'sentry' ? -2 : 0, 9 * fire, [[0, 'rgba(255,250,210,1)'], [0.4, 'rgba(255,190,80,.7)'], [1, 'rgba(255,120,30,0)']]); }
    } else if (kind === 'mortar') {
      g.fillRect(-16, -4, 32, 4); g.lineWidth = 2; g.beginPath(); g.moveTo(-4, -4); g.lineTo(6, -22); g.stroke();
      g.save(); g.translate(-6, -4); g.rotate(-1.05 + aim); g.fillStyle = mid; g.fillRect(0, -4, 34, 8); g.fillStyle = dark; g.fillRect(30, -5, 6, 10); g.restore();
      if (fire) { g.globalCompositeOperation = 'lighter'; radial(g, -6 + Math.cos(-1.05) * 38, -4 + Math.sin(-1.05) * 38, 11 * fire, [[0, 'rgba(255,245,200,1)'], [1, 'rgba(255,140,40,0)']]); }
    } else if (kind === 'hmgnest' || kind === 'atnest') {
      g.fillStyle = '#2a2520'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(-20 + i * 10, -4, 6.5, 4.5, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-15 + i * 10, -11, 6.5, 4.5, 0, 0, TAU); g.fill(); }
      g.translate(-6, -20); g.rotate(aim); g.fillStyle = mid; g.fillRect(-10, -6, 22, 12);
      g.fillStyle = dark; if (kind === 'hmgnest') { g.fillRect(12, -2.5, 32, 5); g.fillRect(4, -15, 4, 26); } else { g.fillRect(12, -4.5, 40, 9); g.fillRect(50, -6.5, 8, 13); g.fillRect(-14, -10, 4, 20); }
      g.strokeStyle = rim; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-10, -6); g.lineTo(12, -6); g.stroke();
      if (fire) { g.globalCompositeOperation = 'lighter'; radial(g, kind === 'hmgnest' ? 47 : 62, 0, (kind === 'hmgnest' ? 10 : 18) * fire, [[0, 'rgba(255,250,215,1)'], [0.4, 'rgba(255,190,80,.7)'], [1, 'rgba(255,120,30,0)']]); }
    } else if (kind === 'stormrod') {
      g.beginPath(); g.moveTo(-14, 0); g.lineTo(-8, -8); g.lineTo(8, -8); g.lineTo(14, 0); g.fill();
      g.fillStyle = mid; g.beginPath(); g.moveTo(-4, -8); g.lineTo(-2, -58); g.lineTo(2, -58); g.lineTo(4, -8); g.fill();
      g.fillStyle = dark; for (let i = 0; i < 4; i++) g.fillRect(-7 + i, -18 - i * 11, 14 - i * 2, 3);
      g.globalCompositeOperation = 'lighter'; radial(g, 0, -62, 9 + (fire || 0) * 6, [[0, 'rgba(230,250,255,1)'], [0.35, 'rgba(120,220,255,.7)'], [1, 'rgba(60,160,255,0)']]);
    }
    g.restore();
  }

  /* ---------- the scene table: pal = palette, P = loop seconds, hero = the frame the contact sheet shows ---------- */
  const CAT_RGB = { orbital: '255,90,60', air: '255,90,60', weapon: '90,190,255', vehicle: '90,190,255', pack: '90,190,255', defense: '120,255,110', supply: '255,210,80', bonus: '255,150,40', extract: '255,210,80', none: '200,210,220' };
  const SCENE_OF = {
    strafe: 'jet', cluster: 'jet', napalm: 'jet', heavy: 'jet', napalm2: 'jet',
    precision: 'orbital', barrage: 'orbital', laser: 'orbital', gas: 'orbital', stun: 'orbital', lance: 'orbital', creep: 'orbital', veil: 'orbital', nuke: 'orbital', salvo: 'orbital',
    sentry: 'turret', mortar: 'turret', rsentry: 'turret', hmgnest: 'turret', atnest: 'turret', stormrod: 'turret', mines: 'turret', shield: 'turret', barrier: 'turret',
    flare: 'flare', extract: 'extract', reinforce: 'reinforce',
  };
  /* Each scene owns its timing and palette: SC.<key>.meta(id, fam) returns { pal, P, hero } and sits next to the scene's code. */
  function sceneFor(spec) {
    const key = spec.kind === 'module' ? 'holo' : spec.kind === 'weapon' ? 'studio' : SCENE_OF[spec.id] || 'pod';
    const fam = spec.kind === 'stratagem' ? stratagemFamily(spec.id).key : 'none', fn = SC[key] || SC.loading;
    return Object.assign({ key, pal: 'cold', P: 5, hero: 0.5, rgb: CAT_RGB[fam] || CAT_RGB.none }, fn.meta ? fn.meta(spec.id, fam) : {});
  }

  /* images (SVG art drawn into the scenes), cached per id and tint */
  const IMG = new Map();
  function artImage(key, svg, tint) {
    let e = IMG.get(key);
    if (!e) {
      e = { img: new Image(), cv: null, ok: false };
      const sq = /viewBox="0 0 48 48"/.test(svg); // icons raster square, weapon renders wide
      e.img.onload = () => {
        e.ok = true;
        if (tint) { const c = off(e.img.naturalWidth || 300, e.img.naturalHeight || 150), g = c.getContext('2d'); g.drawImage(e.img, 0, 0, c.width, c.height); g.globalCompositeOperation = 'source-atop'; g.fillStyle = tint; g.fillRect(0, 0, c.width, c.height); e.cv = c; }
      };
      e.img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/<svg([^>]*)>/, (m, at) => '<svg' + at.replace(/\s(width|height)="[^"]*"/g, '') + ' width="' + (sq ? 384 : 840) + '" height="' + (sq ? 384 : 460) + '">')); // a fixed raster size, sharp at 2x
      IMG.set(key, e);
    }
    return e.ok ? e.cv || e.img : null;
  }
  function holoArt(h) {
    const { id, kind } = h.spec;
    if (kind === 'module') return artImage('m:' + id, getModuleIcon(id, { size: 384 }), 'rgba(90,210,255,.55)');
    if (kind === 'weapon') return artImage('w:' + id, getWeaponRender(id, { size: 'stage', att: [] }));
    const wpn = A.weaponIds().includes(id);
    return wpn ? artImage('pw:' + id, getWeaponRender(id, { size: 'stage', att: [] })) : artImage('s:' + id, getStratagemIcon(id, { size: 384 }), null);
  }

  /* ---------- scenes ---------- */
  const SC = {};
  SC.jet = (g, h, t, u) => {
    const w = h.w, id = h.spec.id, P = h.sc.P, x = -60 + (w + 140) * (u / 0.62), y = 62 + Math.sin(u * 3) * 3;
    const drops = id === 'strafe' ? [] : id === 'heavy' ? [0.5] : id === 'cluster' ? [0.42] : id === 'napalm2' ? [0.3, 0.45, 0.6] : [0.38, 0.52];
    if (id === 'strafe') { // gun run: tracers stitch a line of impacts under the jet
      for (let i = 0; i < 14; i++) { const ti = 0.18 + i * 0.022, ix = -60 + (w + 140) * (ti / 0.62) + 70, age = (u - ti) * P; if (age < 0) continue;
        if (age < 0.12) streak(g, ix - 50, y + 10, ix, GY, '255,220,140', 1.4);
        blast(g, ix, GY, age - 0.1, 7, 900 + i, false); }
    } else for (const [k, d] of drops.entries()) {
      const bx0 = -60 + (w + 140) * (d / 0.62), age = (u - d) * P; if (age < 0) continue;
      const fall = Math.min(1, age / 0.7), bx = bx0 + fall * 60, by = y + 8 + fall * fall * (GY - y - 8);
      if (fall < 1) { g.fillStyle = '#0a0d10'; g.save(); g.translate(bx, by); g.rotate(0.5 - fall * 0.4); g.fillRect(-5, -2, 10, 4); g.restore(); continue; }
      const a2 = age - 0.7;
      if (id === 'cluster') for (let i = 0; i < 9; i++) blast(g, bx - 40 + i * 12 + Math.sin(i * 7) * 6, GY + (i % 3) * 3, a2 - i * 0.05, 9, 300 + i);
      else if (id === 'napalm' || id === 'napalm2') { flames(g, bx - (id === 'napalm2' ? 70 : 55), bx + 65, GY + 2, 46, t, cl(a2 / 0.3) * cl((P - a2 * 0.6) / 1), 70 + k); blast(g, bx, GY, a2, 12, 50 + k); }
      else blast(g, bx, GY, a2, id === 'heavy' ? 30 : 16, 40 + k);
    }
    if (u < 0.62) { jetSide(g, x, y, 1.15); if (id === 'napalm2') jetSide(g, x - 70, y - 24, 0.9); }
  };
  SC.jet.meta = () => ({ pal: 'dusk', P: 4.2, hero: 0.55 });
  SC.orbital = (g, h, t, u) => {
    const w = h.w, id = h.spec.id, P = h.sc.P, cx = w * 0.56, rgb = h.sc.rgb;
    if (u < 0.3 && id !== 'salvo') { const k = 0.5 + 0.5 * Math.sin(t * 20); beam(g, cx - 40, 0, GY, 2.5, '255,70,50', 0.25 + 0.35 * k); radial(g, cx - 40, GY, 5, [[0, 'rgba(255,90,60,.9)'], [1, 'rgba(255,90,60,0)']]); }
    if (id === 'precision' || id === 'heavy') { const ti = 0.32, age = (u - ti) * P; if (age < 0 && age > -0.35) streak(g, cx, GY - 400 * (-age / 0.35) - 60, cx, GY - 400 * (-age / 0.35), '255,200,120', 3); blast(g, cx, GY, age, 22, 7); }
    else if (id === 'barrage' || id === 'creep' || id === 'salvo') {
      const n = id === 'creep' ? 12 : 10;
      for (let i = 0; i < n; i++) {
        const ti = 0.28 + i * (id === 'creep' ? 0.045 : 0.05), ix = id === 'creep' ? w * 0.22 + i * (w * 0.06) + (i % 3) * 8 : cx - 120 + ((i * 97) % 240), age = (u - ti) * P;
        if (age < 0 && age > -0.3) { const k = -age / 0.3; if (id === 'salvo') streak(g, ix - 160 * k - 20, GY - 150 * Math.sin(k * Math.PI) - 10, ix - 160 * k, GY - 150 * Math.sin(k * Math.PI), '255,200,120', 2.2); else streak(g, ix + 80 * k - 30, GY - 300 * k - 50, ix + 80 * k, GY - 300 * k, '255,200,120', 2.4); }
        blast(g, ix, GY + (i % 2) * 3, age, 15 + (i % 3) * 3, 100 + i);
      }
      if (id === 'salvo' && u > 0.1 && u < 0.6) radial(g, 0, GY - 30, 30 * (0.5 + 0.5 * Math.sin(t * 30)), [[0, 'rgba(255,220,150,.6)'], [1, 'rgba(255,120,40,0)']]);
    } else if (id === 'laser') {
      const on = cl((u - 0.28) / 0.04) * cl((0.92 - u) / 0.05), lx = cx - 120 + 240 * sm((u - 0.28) / 0.64);
      if (on > 0) { beam(g, lx, 0, GY, 7, '255,80,60', on); beam(g, lx, 0, GY, 2.2, '255,240,220', on);
        g.save(); g.globalCompositeOperation = 'lighter'; radial(g, lx, GY, 30, [[0, `rgba(255,220,180,${on})`], [0.3, `rgba(255,90,40,${0.6 * on})`], [1, 'rgba(255,60,20,0)']]); g.restore();
        for (let i = 0; i < 6; i++) smokePuff(g, lx - 10 - i * 14 - ((t * 20) % 14), GY - 10 - i * 7, 10 + i * 3, 0.25 * on * (1 - i / 6), '60,40,34'); }
    } else if (id === 'gas' || id === 'veil') {
      const age = (u - 0.32) * P, k = cl(age / 0.8) * cl((P * 0.68 - age) / 1);
      if (age < 0 && age > -0.3) streak(g, cx + 30, GY + 300 * (age / 0.3) - 40, cx + 30, GY + 300 * (age / 0.3), '255,220,160', 2.4);
      if (age > 0) { blast(g, cx + 30, GY, age, 9, 3);
        const col = id === 'gas' ? '120,220,80' : '150,158,166', n = id === 'gas' ? 14 : 18;
        for (let i = 0; i < n; i++) { const r = rng(40 + i), px = id === 'gas' ? cx + 30 + (r() - 0.5) * 220 * k : cx + 30 - 200 + i * 24, py = GY - 6 - r() * (id === 'gas' ? 40 : 90) * k, pr = (18 + r() * 22) * (0.4 + k);
          smokePuff(g, px + Math.sin(t * 0.8 + i) * 6, py + Math.cos(t * 0.6 + i) * 3, pr, (id === 'gas' ? 0.32 : 0.55) * k, col); }
        if (id === 'gas') for (let i = 0; i < 3; i++) bug(g, cx - 60 + i * 50, GY, 0.85, t * (2 + i), -1, '#1d2410', 'rgba(190,255,120,.9)');
      }
    } else if (id === 'stun') {
      const age = (u - 0.32) * P; if (age < 0 && age > -0.3) streak(g, cx, GY + 300 * (age / 0.3) - 40, cx, GY + 300 * (age / 0.3), '180,230,255', 2.4);
      if (age > 0) { const k = cl(age / 0.4), f = cl((P * 0.66 - age) / 0.6), R = 30 + 110 * k;
        g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(150,220,255,${0.8 * f})`; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, GY, R, R * 0.22, 0, 0, TAU); g.stroke();
        radial(g, cx, GY - 20, R, [[0, `rgba(150,220,255,${0.25 * f})`], [1, 'rgba(120,200,255,0)']]); g.restore();
        for (let i = 0; i < 4; i++) { const bx = cx - 90 + i * 60; bug(g, bx, GY, 0.9, 0, i % 2 ? 1 : -1, '#0e1a24', 'rgba(170,230,255,1)'); if (f > 0 && Math.sin(t * 13 + i * 3) > 0.2) bolt(g, cx, GY - 30, bx, GY - 10, '140,210,255', (t * 12 | 0) + i, 14); }
        blast(g, cx, GY, age, 10, 9, true); }
    } else if (id === 'lance') {
      bug(g, cx + 10, GY, 2.1, t * 0.6, -1, '#120b08', null, true);
      const age = (u - 0.38) * P;
      if (age > -0.12 && age < 0.5) { const k = age < 0 ? 0.4 : 1 - age / 0.5; beam(g, cx, 0, GY, 4, '255,120,90', k); beam(g, cx, 0, GY, 1.4, '255,255,255', k); }
      blast(g, cx, GY - 8, age, 26, 21);
    } else if (id === 'nuke') {
      const age = (u - 0.16) * P;
      if (age > 0) {
        const k = cl(age / 2.4);
        if (age < 0.5) { g.fillStyle = `rgba(255,250,235,${0.9 * (1 - age / 0.5)})`; g.fillRect(0, 0, w, BH); }
        g.save(); g.globalCompositeOperation = 'lighter';
        g.strokeStyle = `rgba(255,230,200,${0.7 * (1 - cl(age / 1.6))})`; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, GY, 40 + age * 220, (40 + age * 220) * 0.16, 0, 0, TAU); g.stroke(); g.restore();
        const top = GY - 30 - 110 * k, capR = 26 + 34 * k;
        for (let i = 0; i < 10; i++) smokePuff(g, cx + Math.sin(i * 1.7) * 10, GY - (GY - top) * (i / 10), 14 + i * 1.4, 0.7, '70,44,30');
        for (let i = 0; i < 12; i++) { const a0 = i / 12 * TAU; smokePuff(g, cx + Math.cos(a0) * capR * 0.8, top + Math.sin(a0) * capR * 0.35, capR * 0.55, 0.75, '90,52,34'); }
        g.save(); g.globalCompositeOperation = 'lighter'; radial(g, cx, top, capR * 1.2, [[0, `rgba(255,210,140,${0.85 * (1 - k * 0.6)})`], [0.5, `rgba(255,110,40,${0.5 * (1 - k * 0.5)})`], [1, 'rgba(200,60,20,0)']]);
        radial(g, cx, GY - 10, 90, [[0, `rgba(255,170,90,${0.5 * (1 - k * 0.5)})`], [1, 'rgba(255,100,40,0)']]); g.restore();
        for (let i = 0; i < 8; i++) smokePuff(g, cx - 160 + i * 46, GY - 6, 22 + k * 20, 0.45 * k, '80,58,44');
      }
    }
    if (id !== 'nuke' && id !== 'lance' && id !== 'stun' && id !== 'gas') for (let i = 0; i < 3; i++) { const bx = (w * 0.9 - ((t * 22 + i * 70) % (w * 0.5))); bug(g, bx, GY + 1, 0.75, t * 9 + i, -1); }
  };
  SC.orbital.meta = id => ({ pal: 'dusk', P: id === 'nuke' ? 6 : id === 'laser' || id === 'creep' || id === 'barrage' ? 5.5 : 4.4,
    hero: id === 'laser' ? 0.55 : id === 'nuke' ? 0.3 : id === 'barrage' || id === 'creep' ? 0.6 : 0.5 });
  SC.turret = (g, h, t, u) => {
    const w = h.w, id = h.spec.id, P = h.sc.P, tx = w * 0.24, rgb = h.sc.rgb;
    if (id === 'shield') {
      soldier(g, tx + 30, GY, 1.2, -0.1, 'rgba(160,255,170,.7)');
      const R = 62; g.save(); g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(tx + 30, GY, R * 0.6, tx + 30, GY, R); gr.addColorStop(0, 'rgba(120,255,140,0)'); gr.addColorStop(0.92, 'rgba(120,255,140,.22)'); gr.addColorStop(1, 'rgba(200,255,210,.7)');
      g.fillStyle = gr; g.beginPath(); g.arc(tx + 30, GY, R, Math.PI, 0); g.fill();
      g.strokeStyle = 'rgba(160,255,170,.18)'; g.lineWidth = 0.8; for (let i = 1; i < 6; i++) { g.beginPath(); g.ellipse(tx + 30, GY, R * Math.sin(i / 6 * Math.PI / 2 + 0.3), R, 0, Math.PI, 0); g.stroke(); }
      g.restore();
      for (let i = 0; i < 4; i++) { const ti = (u * 4 + i * 0.25) % 1, sx = w * 0.85 - ti * (w * 0.85 - tx - 30 - R * 0.8), sy = GY - 40 - Math.sin(ti * Math.PI) * 50;
        if (ti < 0.95) { radial(g, sx, sy, 5, [[0, 'rgba(230,255,120,.95)'], [1, 'rgba(160,220,40,0)']]); } else { g.save(); g.globalCompositeOperation = 'lighter'; radial(g, tx + 30 + R * 0.8, GY - 40, 16, [[0, 'rgba(200,255,200,.8)'], [1, 'rgba(120,255,140,0)']]); g.restore(); } }
      bug(g, w * 0.86, GY, 1.3, t * 2, -1, '#1a120b', null, true);
      return;
    }
    const bugs = [];
    for (let i = 0; i < 4; i++) { const ph = (u + i * 0.27) % 1, bx = w + 30 - ph * (w * 0.68); bugs.push([bx, ph, i]); }
    if (id === 'barrier') {
      const up = sm((u - 0.05) / 0.2);
      for (let i = 0; i < 4; i++) { const px = tx + 90 + i * 0, py = GY - 46 * up; g.fillStyle = '#1b222a'; g.fillRect(tx + 70, py + i * 0, 14, 46 * up); }
      g.fillStyle = '#1b222a'; g.fillRect(tx + 70, GY - 52 * up, 16, 52 * up); g.fillStyle = 'rgba(245,184,46,.9)'; g.fillRect(tx + 70, GY - 52 * up, 16, 5 * up);
      g.strokeStyle = 'rgba(190,255,190,.5)'; g.lineWidth = 0.8; g.strokeRect(tx + 70, GY - 52 * up, 16, 52 * up);
      soldier(g, tx, GY, 1.15, -0.05, 'rgba(160,255,170,.7)');
      for (const [bx, ph, i] of bugs) { const x = Math.max(tx + 100 + i * 6, bx); bug(g, x, GY, 1, t * 10 + i, -1); if (x === tx + 100 + i * 6 && Math.sin(t * 8 + i) > 0.6) { g.save(); g.globalCompositeOperation = 'lighter'; radial(g, tx + 87, GY - 20 - i * 5, 8, [[0, 'rgba(255,220,150,.8)'], [1, 'rgba(255,150,60,0)']]); g.restore(); } }
      if (Math.sin(t * 25) > 0) streak(g, tx + 20, GY - 30, w * 0.7, GY - 16, '255,220,140', 1.2);
      return;
    }
    if (id === 'mines') {
      for (let i = 0; i < 6; i++) { const mx = tx + 40 + i * 40; g.fillStyle = '#151a20'; g.beginPath(); g.ellipse(mx, GY + 1, 6, 2.4, 0, 0, TAU); g.fill();
        if (Math.sin(t * 6 + i) > 0.3) { g.save(); g.globalCompositeOperation = 'lighter'; radial(g, mx, GY - 2, 4, [[0, 'rgba(255,80,60,1)'], [1, 'rgba(255,60,40,0)']]); g.restore(); } }
      for (const [bx, ph, i] of bugs) { const trig = tx + 40 + ((i + 2) % 6) * 40, gone = bx < trig; if (!gone) bug(g, bx, GY, 1, t * 10 + i, -1); else blast(g, trig, GY, (trig - bx) / (w * 0.68) * P, 16, 600 + i); }
      return;
    }
    turret(g, id, tx, GY, 0, 0);
    for (const [bx, ph, i] of bugs) {
      const alive = ph < 0.78 || id === 'stormrod' && ph < 0.7;
      if (alive) bug(g, bx, GY, id === 'atnest' && i === 0 ? 1.8 : 1, t * 10 + i, -1, null, null, id === 'atnest' && i === 0);
      else blast(g, bx, GY - 4, (ph - 0.78) * P, id === 'atnest' ? 20 : 9, 500 + i);
      if (!alive) continue;
      if (id === 'sentry' || id === 'hmgnest') { if (ph > 0.45 && Math.sin(t * 40 + i) > 0.2) streak(g, tx + (id === 'hmgnest' ? 40 : 28), GY - (id === 'hmgnest' ? 20 : 25), bx, GY - 10, '255,225,150', 1.3); }
      else if (id === 'stormrod' && ph > 0.4 && ((t * 3 + i) % 1) < 0.4) bolt(g, tx, GY - 62, bx, GY - 10, '140,220,255', (t * 15 | 0) + i * 7, 18);
    }
    if (id === 'sentry' || id === 'hmgnest') turret(g, id, tx, GY, 0, Math.sin(t * 40) > 0 ? 1 : 0.4);
    if (id === 'rsentry' || id === 'atnest' || id === 'mortar') {
      const per = id === 'mortar' ? 1.2 : 0.9, k = (t % per) / per, bx = w * 0.75;
      if (id === 'mortar') { const x = tx + (bx - tx) * k, y = GY - 30 - Math.sin(k * Math.PI) * 140; radial(g, x, y, 4, [[0, 'rgba(255,230,170,1)'], [1, 'rgba(255,150,60,0)']]); blast(g, bx - 20, GY, (t % per) - per * 0.98 + 0.0, 14, 70 + (t / per | 0)); }
      else { const x = tx + 26 + (bx - tx) * k; if (k < 0.9) { streak(g, x - 30, GY - 24, x, GY - 22, '255,200,120', id === 'atnest' ? 3 : 2); for (let i = 1; i < 5; i++) smokePuff(g, x - i * 16, GY - 23, 5 + i * 2, 0.18, '150,150,150'); } }
      blast(g, bx, GY - 4, ((t % per) - per * 0.9), id === 'atnest' ? 18 : 12, 80 + (t / per | 0));
      turret(g, id, tx, GY, 0, (t % per) < 0.12 ? 1 : 0);
    }
    if (id === 'stormrod') turret(g, id, tx, GY, 0, 0.5 + 0.5 * Math.sin(t * 20));
  };
  SC.turret.meta = () => ({ pal: 'teal', P: 4.8, hero: 0.55 });
  SC.pod = (g, h, t, u) => {
    const w = h.w, P = h.sc.P, rgb = h.sc.rgb, px = w * 0.5, land = 0.36;
    const beaconOn = u < land + 0.02;
    if (beaconOn) { beam(g, px, 0, GY, 3.5, rgb, 0.5 + 0.2 * Math.sin(t * 12)); radial(g, px, GY, 7, [[0, `rgba(${rgb},1)`], [1, `rgba(${rgb},0)`]]); }
    const fall = (u - 0.2) / (land - 0.2), ang = 0.32;
    if (fall > 0 && fall < 1) { const k = fall * fall, x = px - Math.sin(ang) * (1 - k) * 420, y = GY - 19 - Math.cos(ang) * (1 - k) * 420; fireTrail(g, x, y, Math.PI - ang, 110, 7, 1); pod(g, x, y, -ang, 1.3, rgb); }
    const age = (u - land) * P;
    if (age > 0) {
      blast(g, px, GY, age, 10, 11, true);
      for (let i = 0; i < 10; i++) smokePuff(g, px + (i - 4.5) * 14 * (1 + age), GY - 4 - (i % 3) * 3, 10 + age * 10, 0.35 * cl(1 - age / 2.2), '150,140,130');
      const open = sm((age - 0.4) / 0.5);
      g.save(); g.translate(px, GY - 8); g.fillStyle = '#1a2027';
      for (const s of [-1, 1]) { g.save(); g.rotate(s * open * 0.7); g.beginPath(); g.moveTo(0, 6); g.lineTo(s * 10, 2); g.lineTo(s * 10, -20); g.lineTo(s * 3, -26); g.lineTo(0, -26); g.closePath(); g.fill(); g.fillStyle = `rgb(${rgb})`; g.fillRect(s > 0 ? 2 : -10, -12, 8, 2.4); g.fillStyle = '#1a2027'; g.restore(); }
      g.restore();
      const art = holoArt(h), hk = sm((age - 0.7) / 0.5);
      if (art && hk > 0) {
        const wpn = A.weaponIds().includes(h.spec.id), aw = wpn ? 170 : 74, ah = wpn ? aw * 230 / 420 : 74, ay = GY - 60 - (wpn ? 10 : 18) + Math.sin(t * 1.6) * 3;
        g.save(); g.globalAlpha = hk * (0.85 + 0.15 * Math.sin(t * 30)); g.drawImage(art, px - aw / 2, ay - ah / 2, aw, ah);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = hk * 0.35;
        const gr = g.createLinearGradient(0, GY - 16, 0, ay - ah / 2); gr.addColorStop(0, `rgba(${rgb},.6)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr;
        g.beginPath(); g.moveTo(px - 8, GY - 16); g.lineTo(px + 8, GY - 16); g.lineTo(px + aw / 2, ay + ah / 2 - 6); g.lineTo(px - aw / 2, ay + ah / 2 - 6); g.closePath(); g.fill();
        const sy = ay - ah / 2 + ((t * 40) % ah); g.globalAlpha = hk * 0.5; g.fillStyle = `rgba(${rgb},.6)`; g.fillRect(px - aw / 2, sy, aw, 1.2);
        g.restore();
      }
    }
  };
  SC.pod.meta = (id, fam) => ({ pal: fam === 'supply' || fam === 'bonus' ? 'amber' : 'cold', P: 5.2, hero: 0.8 });
  SC.flare = (g, h, t, u) => {
    const w = h.w, P = h.sc.P, fx = w * 0.5 + Math.sin(t * 0.7) * 30;
    const up = cl(u / 0.12), pop = u > 0.12, fy = pop ? 40 + (u - 0.12) * 120 : GY - up * (GY - 40);
    if (!pop) streak(g, w * 0.5, GY, w * 0.5, fy, '255,230,170', 2);
    if (pop) {
      const k = cl((u - 0.12) / 0.05) * cl((1 - u) / 0.12), L = 0.5 + 0.08 * Math.sin(t * 23) + 0.05 * Math.sin(t * 7);
      g.save(); g.globalCompositeOperation = 'lighter';
      radial(g, fx, fy, 260, [[0, `rgba(255,236,190,${0.3 * k * L})`], [0.4, `rgba(255,210,140,${0.12 * k})`], [1, 'rgba(255,200,120,0)']]);
      radial(g, fx, GY, 220, [[0, `rgba(255,220,160,${0.32 * k})`], [1, 'rgba(255,200,120,0)']]);
      radial(g, fx, fy, 6, [[0, `rgba(255,255,255,${k})`], [1, 'rgba(255,220,160,0)']]); g.restore();
      g.strokeStyle = 'rgba(200,200,190,.5)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(fx - 11, fy - 22); g.lineTo(fx, fy); g.lineTo(fx + 11, fy - 22); g.stroke();
      g.fillStyle = 'rgba(210,205,190,.85)'; g.beginPath(); g.ellipse(fx, fy - 24, 13, 6, 0, Math.PI, 0); g.fill();
      for (let i = 0; i < 6; i++) { const sx = fx + Math.sin(t * 3 + i) * 3, sy = fy + ((t * 30 + i * 9) % 50); radial(g, sx, sy, 1.6, [[0, `rgba(255,220,150,${(1 - (sy - fy) / 50) * k})`], [1, 'rgba(255,200,120,0)']]); }
      for (let i = 0; i < 5; i++) { const bx = w * 0.15 + i * w * 0.17 + Math.sin(t + i) * 6; bug(g, bx, GY, 0.95, t * 6 + i, i % 2 ? -1 : 1, '#120c08', 'rgba(255,160,70,1)'); }
    }
    soldier(g, w * 0.5 - 70, GY, 1.1, -0.6, 'rgba(255,220,160,.6)');
  };
  SC.flare.meta = () => ({ pal: 'night', P: 7, hero: 0.45 });
  SC.extract = (g, h, t, u) => {
    const w = h.w, px = w * 0.55, dn = sm(u / 0.6), y = 20 + dn * (GY - 40), hov = u > 0.6 ? Math.sin(t * 2) * 2 : 0;
    g.fillStyle = '#1a1f26'; g.fillRect(px - 60, GY - 3, 120, 5); for (let i = 0; i < 6; i++) { if (Math.sin(t * 6 - i) > 0) { g.save(); g.globalCompositeOperation = 'lighter'; radial(g, px - 55 + i * 22, GY - 2, 4, [[0, 'rgba(255,210,80,1)'], [1, 'rgba(255,180,40,0)']]); g.restore(); } }
    for (let i = 0; i < 10; i++) smokePuff(g, px + (i - 4.5) * 16 * (1 + dn), GY - 4, 12 + dn * 6, 0.25 * dn, '170,150,120');
    g.save(); g.translate(px, y + hov); g.fillStyle = '#10151b';
    g.beginPath(); g.moveTo(-62, -2); g.lineTo(-40, -14); g.lineTo(30, -16); g.lineTo(58, -6); g.lineTo(62, 4); g.lineTo(40, 10); g.lineTo(-50, 10); g.closePath(); g.fill();
    g.fillRect(-30, 10, 16, 8); g.fillRect(14, 10, 16, 8); g.fillRect(-68, -12, 10, 16);
    g.fillStyle = 'rgba(140,200,240,.7)'; g.beginPath(); g.moveTo(30, -15); g.lineTo(52, -7); g.lineTo(30, -6); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,220,160,.55)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-40, -14); g.lineTo(30, -16); g.lineTo(58, -6); g.stroke();
    g.globalCompositeOperation = 'lighter'; for (const ex of [-22, 22]) { radial(g, ex, 22, 16, [[0, 'rgba(255,240,200,.9)'], [0.4, 'rgba(255,170,60,.5)'], [1, 'rgba(255,120,30,0)']]); fireTrail(g, ex, 18, 0, -30 * (1 - dn * 0.5), 5, 0.6); }
    radial(g, 60, -2, 5, [[0, Math.sin(t * 8) > 0 ? 'rgba(255,80,60,1)' : 'rgba(255,80,60,.2)'], [1, 'rgba(255,60,40,0)']]);
    g.restore();
    soldier(g, px - 120, GY, 1.1, -0.2);
  };
  SC.extract.meta = () => ({ pal: 'amber', P: 7, hero: 0.75 });
  SC.reinforce = (g, h, t, u) => {
    const w = h.w, P = h.sc.P, px = w * 0.5, land = 0.4;
    if (u < land + 0.05) beam(g, px, 0, GY, 5, '90,190,255', 0.6 + 0.2 * Math.sin(t * 10));
    const fall = (u - 0.25) / (land - 0.25);
    if (fall > 0 && fall < 1) { const k = fall * fall, y = GY - 19 - (1 - k) * 380; fireTrail(g, px, y, Math.PI, 100, 7, 1); pod(g, px, y, 0, 1.3, '90,190,255'); }
    const age = (u - land) * P;
    if (age > 0) { blast(g, px, GY, age, 12, 5, true); const up = sm((age - 0.6) / 0.6); pod(g, px - 22, GY - 18, 0.25, 1.2, '90,190,255'); if (up > 0) soldier(g, px + 4, GY, 1.2 * (0.6 + 0.4 * up), -0.15 * up, 'rgba(255,210,150,.7)'); }
  };
  SC.reinforce.meta = () => ({ pal: 'amber', P: 5, hero: 0.72 });
  SC.holo = (g, h, t, u) => {
    const w = h.w, cx = w * 0.5, cy = 100, art = holoArt(h);
    g.save(); g.globalCompositeOperation = 'lighter';
    radial(g, cx, GY + 6, 120, [[0, 'rgba(60,180,255,.35)'], [1, 'rgba(60,180,255,0)']]);
    g.strokeStyle = 'rgba(110,220,255,.55)'; g.lineWidth = 1.2; g.beginPath(); g.ellipse(cx, GY + 4, 70, 12, 0, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(110,220,255,.3)'; g.setLineDash([6, 5]); g.lineDashOffset = -t * 20; g.beginPath(); g.ellipse(cx, GY + 4, 90, 16, 0, 0, TAU); g.stroke(); g.setLineDash([]);
    const gr = g.createLinearGradient(0, GY, 0, 20); gr.addColorStop(0, 'rgba(90,200,255,.22)'); gr.addColorStop(1, 'rgba(90,200,255,0)'); g.fillStyle = gr;
    g.beginPath(); g.moveTo(cx - 60, GY + 4); g.lineTo(cx + 60, GY + 4); g.lineTo(cx + 100, 20); g.lineTo(cx - 100, 20); g.closePath(); g.fill();
    g.restore();
    if (art) {
      const s = h.spec.kind === 'weapon' ? 0 : 1, aw = 132, flick = 0.82 + 0.18 * Math.sin(t * 37) * Math.sin(t * 11);
      g.save(); g.globalAlpha = flick; g.drawImage(art, cx - aw / 2, cy - aw / 2 + Math.sin(t * 1.4) * 3, aw, aw);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.35 * flick; g.drawImage(art, cx - aw / 2 + 1.5, cy - aw / 2 + Math.sin(t * 1.4) * 3, aw, aw); g.restore();
      const sy = cy - aw / 2 + ((t * 45) % aw); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(140,230,255,.35)'; g.fillRect(cx - aw / 2 - 10, sy, aw + 20, 1.5); g.restore();
    }
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(110,220,255,.55)'; g.font = "600 8px 'JetBrains Mono', monospace";
    for (let i = 0; i < 5; i++) { const bw2 = 20 + 26 * (0.5 + 0.5 * Math.sin(t * (1 + i * 0.3) + i)); g.fillRect(24, 40 + i * 14, bw2, 3); g.fillRect(w - 24 - bw2, 40 + i * 14, bw2, 3); }
    g.fillText('SDV UNBROKEN OATH', 24, 30); g.textAlign = 'right'; g.fillText(('0000' + ((t * 137) | 0) % 10000).slice(-4) + ' // ' + String(h.spec.id).toUpperCase(), w - 24, 30); g.restore();
  };
  SC.holo.meta = () => ({ pal: 'holo', P: 6, hero: 0.35 });
  SC.studio = (g, h, t, u) => {
    const w = h.w, cx = w * 0.5, art = holoArt(h);
    g.save(); g.globalCompositeOperation = 'lighter';
    const cone = g.createLinearGradient(0, 0, 0, GY); cone.addColorStop(0, 'rgba(200,225,255,.2)'); cone.addColorStop(1, 'rgba(200,225,255,0)'); g.fillStyle = cone;
    g.beginPath(); g.moveTo(cx - 30, 0); g.lineTo(cx + 30, 0); g.lineTo(cx + 170, GY + 20); g.lineTo(cx - 170, GY + 20); g.closePath(); g.fill();
    radial(g, cx, GY + 8, 150, [[0, 'rgba(160,200,255,.22)'], [1, 'rgba(160,200,255,0)']]);
    for (let i = 0; i < 26; i++) { const r = rng(i * 31 + 7), x = cx + (r() - 0.5) * 260 + Math.sin(t * 0.3 + i) * 8, y = (r() * GY + t * (4 + r() * 6)) % GY; radial(g, x, y, 1.2 + r(), [[0, `rgba(230,240,255,${0.25 + 0.3 * r()})`], [1, 'rgba(230,240,255,0)']]); }
    g.restore();
    if (art) { const aw = Math.min(w * 0.82, 380), ah = aw * 230 / 420, y = 104 - ah / 2 + Math.sin(t * 1.2) * 2.5; g.drawImage(art, cx - aw / 2, y, aw, ah); }
  };
  SC.studio.meta = () => ({ pal: 'holo', P: 7, hero: 0.3 });
  SC.loading = (g, h, t) => { g.fillStyle = 'rgba(120,200,255,.4)'; g.fillRect(h.w / 2 - 30 + Math.sin(t * 3) * 25, 118, 12, 3); };

  /* ---------- embers that drift through every scene ---------- */
  function embers(g, h, t) {
    const n = Math.round(h.w / 22), warm = h.sc.pal !== 'holo' && h.sc.pal !== 'cold' && h.sc.pal !== 'night';
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const r = rng(i * 7919 + 13), sp = 8 + r() * 18, x = (r() * h.w + t * sp * (0.6 + r())) % (h.w + 20) - 10, y = BH - ((r() * BH + t * sp * 0.8) % (BH + 20)), fl = 0.5 + 0.5 * Math.sin(t * (2 + r() * 4) + i);
      radial(g, x, y, 1.2 + r() * 1.4, [[0, warm ? `rgba(255,${170 + (r() * 60 | 0)},90,${0.55 * fl})` : `rgba(160,210,255,${0.35 * fl})`], [1, 'rgba(255,150,60,0)']]);
    }
    g.restore();
  }

  window.__maPrim = { bug, soldier, blast, flames, bolt, beam, streak, smokePuff, jetSide }; /*DEV*/
  /* ---------- the engine: one rAF loop for every live preview ---------- */
  const LIVE = new Set();
  let raf = 0;
  function frame(h, now) {
    const cv = h.cv, dpr = Math.min(2, window.devicePixelRatio || 1), cw = cv.clientWidth || cv.width / dpr || 300, chh = cv.clientHeight || cv.height / dpr || 150;
    const W = Math.max(2, Math.round(cw * dpr)), H = Math.max(2, Math.round(chh * dpr));
    if (cv.width !== W || cv.height !== H || !h.bg) { cv.width = W; cv.height = H; h.dpr = dpr; h.k = H / BH; h.w = W / h.k; h.bg = buildBg(h); h.ov = buildOv(h); }
    const g = cv.getContext('2d'), t = h.fixed != null ? h.fixed : (now - h.t0) / 1000, u = (t % h.sc.P) / h.sc.P;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.drawImage(h.bg, 0, 0);
    g.setTransform(h.k, 0, 0, h.k, 0, 0);
    try { (SC[h.sc.key] || SC.loading)(g, h, t, u); } catch (e) { if (window.__auDebug) console.warn(e); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    embers(g, h, t);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(h.ov, 0, 0);
    const sb = ((t * 0.25) % 1) * H; g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(0, sb, W, Math.max(2, H * 0.04));
  }
  function loop(now) {
    raf = 0;
    for (const h of LIVE) {
      if (!h.cv.isConnected) { if (h.seen) { LIVE.delete(h); h.cv.__maPrev = null; } continue; }
      h.seen = true;
      if (document.hidden || h.fixed != null && h.drawn) continue;
      frame(h, now); h.drawn = true;
    }
    if (LIVE.size) raf = requestAnimationFrame(loop);
  }
  function start(cv, spec) {
    if (!cv || !cv.getContext) return { set() {}, stop() {}, freeze() {} };
    if (cv.__maPrev) cv.__maPrev.stop();
    const h = { cv, spec: Object.assign({ kind: 'stratagem' }, spec), t0: performance.now(), bg: null, fixed: null, drawn: false, seen: false };
    h.sc = sceneFor(h.spec);
    h.set = s => { h.spec = Object.assign({ kind: 'stratagem' }, s); h.sc = sceneFor(h.spec); h.bg = null; h.t0 = performance.now(); h.drawn = false; holoArt(h); if (!LIVE.has(h)) LIVE.add(h); if (!raf) raf = requestAnimationFrame(loop); return h; };
    h.stop = () => { LIVE.delete(h); if (cv.__maPrev === h) cv.__maPrev = null; };
    h.freeze = sec => { h.fixed = sec != null ? sec : h.sc.P * h.sc.hero; h.drawn = false; frame(h, 0); h.drawn = true; return h; };
    h.play = () => { h.fixed = null; h.t0 = performance.now(); return h; };
    cv.__maPrev = h; holoArt(h); LIVE.add(h);
    if (!raf) raf = requestAnimationFrame(loop);
    return h;
  }
  A.setPreview({ start, sceneFor, SC });
})();
