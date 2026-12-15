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
    INK, FAM, ICONS, MODS, BOOS, uid, esc, paint, iconSvg,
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
