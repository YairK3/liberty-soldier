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
   startPreview(canvas, { kind: 'stratagem'|'module'|'weapon', id, tier })  animated preview scene (one shared rAF loop, stops
                                                             when the canvas leaves the DOM); returns { live: true, set(spec), stop(), freeze(sec),
                                                             play() }. Another kind gives { live: false } and set() returns false for one, so a
                                                             screen can draw its own. Each frame resets the context state before and after.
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
    else if (c) key = c.cat === 'strike' ? (AIR.has(id) || c.falcon ? 'air' : 'orbital') : c.cat === 'weapon' ? (LO_VEHICLE.has(id) ? 'vehicle' : 'weapon')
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
  /* an explosion: a ragged burst (uneven spikes, so it never reads as a star or a gear) with a hot core */
  const BK = [1, 0.66, 0.9, 0.58, 1, 0.72, 0.84, 0.6, 0.95, 0.68];
  const burst = (cx, cy, R0, rot = 0) => {
    const pts = k => { let d = ''; for (let i = 0; i < 20; i++) { const a = rot + Math.PI * i / 10 - Math.PI / 2, rr = i % 2 ? R0 * k * 0.46 : R0 * k * BK[i >> 1]; d += (i ? 'L' : 'M') + r1(cx + Math.cos(a) * rr) + ' ' + r1(cy + Math.sin(a) * rr); } return d + 'Z'; };
    return P(pts(1)) + P(pts(0.58), 'H') + C(cx, cy, R0 * 0.2, 'W');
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
  /* a mortar bomb, nose up, centred on 0,0: fuse cap, teardrop body, finned tail */
  const MBOMB = P('M0 -10C3.6 -10 5.4 -6.3 5.4 -2.4C5.4 1.4 3.7 3.9 2.2 5.3H-2.2C-3.7 3.9 -5.4 1.4 -5.4 -2.4C-5.4 -6.3 -3.6 -10 0 -10Z') +
    P('M0 -10C2.7 -10 4.3 -8 4.9 -5.6H-4.9C-4.3 -8 -2.7 -10 0 -10Z', 'H') + R(-1.6, 5, 3.2, 3, 'S') + P('M-1.6 7.2L-5.4 11H5.4L1.6 7.2Z', 'S');
  /* a small rocket, nose right, centred on 0,0, with its exhaust */
  const ROCKET = P('M-10.5 -1.6L-14 0L-10.5 1.6Z', 'W') + R(-8, -2.7, 12, 5.4) + P('M4 -2.7L9.5 0L4 2.7Z', 'H') + P('M-8 -2.7L-11 -6L-4.5 -2.7ZM-8 2.7L-11 6L-4.5 2.7Z', 'S');
  const tripod = R(17, 31, 14, 5, 'B', 1) + P('M13 46L19 34L22.5 35L17.5 46ZM35 46L29 34L25.5 35L30.5 46ZM22.6 46L23 35.5L25 35.5L25.4 46Z', 'S');

  /* ---------- stratagem icons, 48×48 ---------- */
  const ICONS = {
    /* air strikes (Falcon-1 jet) */
    strafe: L('M24 31.5L37.5 45M31.5 24L45 37.5', 'H', 2.6, 'butt', '4 2.6') + star(38.5, 44, 5.4, 1.7, 6, 'H', 0.3) + star(44, 38.5, 5.4, 1.7, 6, 'H') +
      C(38.5, 44, 1.6, 'W') + C(44, 38.5, 1.6, 'W') + jet(18.5, 18.5, 0.83, 135),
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
    napalm2: [[9, 13], [24, 9.5], [39, 13]].map(([x, y]) => G(`translate(${x} ${y}) rotate(-24) scale(.74)`, R(-4.5, -9, 9, 17, 'B', 3) + P('M-4.5 -7L-8 -11L-2 -9.5ZM4.5 -7L8 -11L2 -9.5Z', 'S') + R(-4.5, -2, 9, 2.6, 'H'))).join('') +
      P('M2 46L2 34C4 31 5 29 6 26C8 29 9 31 11 30C12 27 13 25 15 23C16 27 18 29 20 28C21 25 22 24 24 22C25 26 27 28 29 27.5C30 25 31 24 33 23C34 27 36 28.5 38 28C39 26 40 25 42 24C42 28 44 31 46 33L46 46Z') +
      P('M6 46C6 42 7.5 40 9 37.5C10 40 11.5 41 13 40.5C14 38 15 36 16.5 35C17.5 38 19 40 21.5 39.5C22.5 37 24 35.5 25.5 34C26.5 37.5 28.5 40 31 40C32 37.5 33 36 35 35C36 38 37.5 40 40 41C41 43 41 45 41 46Z', 'H'),
    /* orbital strikes */
    precision: P('M21 1L27 1L27 21L24 29.5L21 21Z') + R(21, 1, 6, 4, 'S') + R(21, 13, 6, 3, 'H') + L('M15.5 3V16M32.5 3V16M11.5 8V13M36.5 8V13', 'H', 1.6) +
      `<ellipse cx="24" cy="39" rx="16.5" ry="5.6" fill="none" stroke="K" stroke-width="6.4"/><ellipse cx="24" cy="39" rx="16.5" ry="5.6" fill="none" stroke="B" stroke-width="3.6"/>` +
      E(24, 39, 6.5, 2.2, 'H') + L('M2.5 39H6M42 39H45.5', 'B', 2.4),
    barrage: P('M2 47V41.5L6.5 38.5L10.5 41L15 37.5L19.5 41L24 38L28.5 41L33 37.5L37.5 41L41.5 38.5L46 41.5V47Z', 'S') +
      burst(9.5, 38.5, 8, 0.3) + burst(24, 36.5, 9.2) + burst(38.5, 38.5, 8, -0.4) +
      shell(12, 13.5, 20, 1.05) + shell(25.5, 11.5, 20, 1.05) + shell(39, 13.5, 20, 1.05),
    laser: G('translate(10.5 10.5) rotate(-45)', R(-11, -3, 7, 6, 'S') + R(4, -3, 7, 6, 'S') + R(-2.5, -0.5, 5, 1, 'H') + C(0, 0, 4.5) + R(-1.6, 3, 3.2, 4, 'H')) +
      L('M14 14L36 36', 'B', 7.5, 'butt') + `<path d="M14 14L36 36" stroke="W" stroke-width="3" fill="none"/>` +
      star(37, 37, 9, 3.6, 8, 'B', 0.2) + C(37, 37, 3.4, 'W') + L('M27.5 45.5H46.5', 'S', 2.4),
    gas: G('rotate(-35 14 35)', R(9, 28, 10, 16, 'B', 2) + R(11.5, 24.5, 5, 4, 'S') + R(9, 34, 10, 3, 'H') + R(12.5, 22, 3, 3, 'H')) +
      U('<circle cx="26" cy="19" r="9"/><circle cx="35.5" cy="14" r="8"/><circle cx="39" cy="25" r="7.5"/><circle cx="29.5" cy="28" r="7"/><circle cx="19" cy="25" r="5.5"/>') +
      P('M30.5 11C26.6 11 24 13.8 24 17.4C24 19.9 25.3 21.6 27 22.4V25H34V22.4C35.7 21.6 37 19.9 37 17.4C37 13.8 34.4 11 30.5 11Z', 'H') +
      C(28, 17.6, 1.9, 'K') + C(33, 17.6, 1.9, 'K') + P('M30.5 20L31.6 22.2H29.4Z', 'K') + R(29.7, 22.8, 1.6, 2.2, 'K') +
      C(32, 38, 2, 'B') + C(40, 36, 1.5, 'B') + C(25, 39, 1.4, 'B'),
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
    mortar: P('M2 46L6 40.5H30L34 46Z', 'S') + L('M25 29L32 41', 'B', 2.8) + G('rotate(36 16 38)', R(11, 15, 10, 25, 'B', 1.5) + R(9.5, 14, 13, 4.6, 'H', 1) + R(11, 31, 10, 2.4, 'S')) +
      C(16, 38.5, 3, 'S') + G('translate(38.5 10) rotate(36)', MBOMB),
    rsentry: tripod + R(21, 26, 6, 6, 'S') + P('M5 14L9 12H28V31H5Z') + R(8, 16, 6, 4, 'H') + R(27, 13.5, 8, 7.5, 'S') + R(33, 15, 2, 4.5, 'K') +
      R(27, 22.5, 8, 7.5, 'S') + P('M35 23.5L41 26.25L35 29Z', 'H') + G('translate(40.5 9.5) rotate(-50)', ROCKET),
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
    rail: tilt(P('M2 20L8 19L8 30L3 31Z', 'S') + R(7, 18, 18, 12.5, 'B', 1.5) + R(10, 14, 11, 4, 'H', 1) + R(22, 15.5, 25, 4) + R(22, 28.5, 25, 4) + R(22, 22.7, 26, 2.6, 'W') +
      R(25, 13.5, 4.2, 21, 'S', 1) + P('M12 30.5L17 30.5L15 37.5L10 37.5Z', 'S')),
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
    supplypack: P('M14 14C14 6.5 18.5 2.5 24 2.5C29.5 2.5 34 6.5 34 14H30C30 9 27.5 6.5 24 6.5C20.5 6.5 18 9 18 14Z', 'S') + R(3, 21, 7, 18, 'S', 2) + R(38, 21, 7, 18, 'S', 2) +
      R(7.5, 11, 33, 35, 'B', 4) + R(7.5, 11, 33, 8, 'S', 3) + R(21, 13, 6, 4.5, 'H', 1) +
      R(12, 22, 24, 20, 'K', 2) + P('M14.5 40V30L17.5 25.5L20.5 30V40ZM21 40V28L24 23L27 28V40ZM27.5 40V30L30.5 25.5L33.5 30V40Z', 'H') + R(14.5, 35, 19, 2.4, 'S'),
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
    medical: P('M17 4H31V17H44V31H31V44H17V31H4V17H17Z') + L('M2.5 25.5H13L16.5 19L21.5 33L26.5 14L30.5 28.5L33 25.5H45.5', 'H', 2.6),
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

  /* ---------- the terminal emblem: a trooper's helmet, front view, star on the brow (one colour, cut-outs) ----------
     a dome with flared cheek guards, one wide visor band and two seams down to the chin plate: no eye holes or teeth, so it reads as a helmet and not a skull at 28 px */
  const EMBLEM_D = 'M24 2.5C13.4 2.5 7.2 9.4 7.2 19.4V27.2L3.6 33.6L11 38.6L15.4 45.5H32.6L37 38.6L44.4 33.6L40.8 27.2V19.4C40.8 9.4 34.6 2.5 24 2.5Z' +
    'M10.4 20.2H37.6L35.4 28.4H12.6Z' + // visor band
    'M24 6.6L25.6 10.8L30 10.9L26.5 13.6L27.8 17.9L24 15.3L20.2 17.9L21.5 13.6L18 10.9L22.4 10.8Z' + // brow star
    'M14.2 31.2H16.6L19.8 43.5H17.6ZM33.8 31.2H31.4L28.2 43.5H30.4Z'; // cheek seams
  function getEmblem(o) {
    o = o || {};
    const sz = o.size == null ? 28 : o.size;
    return `<svg class="ma-emblem${o.cls ? ' ' + esc(o.cls) : ''}" viewBox="0 0 48 48" width="${sz}" height="${sz}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
      `<path fill="currentColor" fill-rule="evenodd" d="${EMBLEM_D}"/><path d="M12.4 22H35.6" stroke="currentColor" stroke-opacity=".4" stroke-width="1"/></svg>`;
  }

  /* ---------- small UI glyphs (24×24) for the header, rows and buttons ---------- */
  const GLYPH = {
    lock: '<path fill="currentColor" fill-rule="evenodd" d="M7 10V7.5a5 5 0 0 1 10 0V10h1.5a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1zm2.6 0h4.8V7.5a2.4 2.4 0 0 0-4.8 0zM12 13.2a1.8 1.8 0 0 0-1 3.3V19h2v-2.5a1.8 1.8 0 0 0-1-3.3z"/>',
    check: '<path fill="currentColor" d="M3 12.6l2.6-2.6 4.2 4.2L18.4 5.6 21 8.2 9.8 19.4z"/>',
    req: '<rect x="1" y="1" width="22" height="22" rx="2" fill="#f5b82e"/><path fill="#16120a" fill-rule="evenodd" d="M6 5h9l3 3v11H6zm2 4v1.6h8V9zm0 3.6v1.6h8v-1.6zm0 3.6v1.6h5v-1.6z"/>',
    medal: '<path fill="#1d6fa3" d="M5 1h5.2L12 6.4 13.8 1H19l-4.4 9.2H9.4z"/><path fill="#7dd3fc" d="M7.6 1h2.6L12 6.4 13.8 1h2.6l-3.4 7.4h-2z" opacity=".55"/>' +
      '<circle cx="12" cy="15.5" r="7.5" fill="#38bdf8"/><circle cx="12" cy="15.5" r="5.6" fill="#0b4a6e"/><path fill="#e0f2fe" d="M12 10.9l1.4 2.9 3.1.4-2.3 2.2.6 3.1-2.8-1.5-2.8 1.5.6-3.1-2.3-2.2 3.1-.4z"/>',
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
  const NO_PREVIEW = () => ({ live: false, set() { return false; }, stop() {}, freeze() { return this; }, play() { return this; } });
  function startPreview(canvas, spec) { return PREVIEW ? PREVIEW.start(canvas, spec) : NO_PREVIEW(); }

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
      body = `<g fill="#aebccd" fill-opacity=".6" transform="translate(0 -1)">${sil}</g><g fill="#252d38">${sil}</g><g fill="none" stroke="#8494a8" stroke-opacity=".55" stroke-width=".8">${sil}</g>`;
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
  A.wpnKit = { W, MAT, ATT_ART, rr, ch, pg, el, ln, pth, fl, slots, holes, bolt, txt, hz, shine, glow }; // new weapon renders: MENU_ART.wpnKit.W[id] = { box, parts, det, det2, anchor }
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
    let top = GY; for (const p of pts) top = Math.min(top, p[1]);
    // the layer only covers rows top .. GY + 3, so its canvas spans just those device rows (from a row that is a multiple of 8, so the
    // gradients' dither pattern lines up and it rasterizes as before)
    const Y0 = Math.max(0, (Math.floor(top * k) - 2) & ~7), Y1 = Math.min(Math.round(BH * k), Math.ceil((GY + 3) * k) + 2);
    const c = off(w * k, Y1 - Y0), g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, -Y0);
    const path = () => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
    path(); g.fillStyle = col; g.fill();
    g.globalCompositeOperation = 'source-atop';
    for (let y = top; y < GY + 2; y += 2 + r() * 4) { const x = r() * w * 0.6 - w * 0.2, l = w * (0.3 + r() * 0.9); g.fillStyle = r() < 0.6 ? `rgba(0,0,0,${0.06 + r() * 0.08})` : `rgba(${P.rim},${0.02 + r() * 0.03})`; g.fillRect(x, y, l, 0.4 + r() * 0.9); }
    const vg = g.createLinearGradient(0, top, 0, GY); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.22)'); g.fillStyle = vg; g.fillRect(0, top, w, GY - top);
    const sg = g.createRadialGradient(sx, GY - 10, 0, sx, GY - 10, w * 0.5); sg.addColorStop(0, ca(P.sun, rimA * 0.35)); sg.addColorStop(1, ca(P.sun, 0)); g.fillStyle = sg; g.fillRect(0, 0, w, BH);
    const fg = g.createLinearGradient(0, top + (GY - top) * 0.25, 0, GY + 2); fg.addColorStop(0, ca(P.haze, 0)); fg.addColorStop(1, ca(P.haze, fogA)); g.fillStyle = fg; g.fillRect(0, top, w, GY + 2 - top);
    G.save(); G.setTransform(1, 0, 0, 1, 0, 0); G.drawImage(c, 0, Y0); G.restore();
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
  /* backdrops and overlays are kept in small module-level LRUs (the Ship screen calls set() on every hover): a backdrop depends only on
     the palette, the id (its seed) and the pixel size, an overlay only on the pixel size and dpr */
  const BG_LRU = new Map(), OV_LRU = new Map();
  function lruGet(m, key, n, make) {
    let c = m.get(key); if (c) { m.delete(key); m.set(key, c); return c; }
    c = make(); m.set(key, c); for (const k of m.keys()) { if (m.size <= n) break; m.delete(k); }
    return c;
  }
  const backdrop = h => lruGet(BG_LRU, h.sc.pal + '|' + (h.spec.id || '') + '|' + h.cv.width + 'x' + h.cv.height, 6, () => buildBg(h));
  const overlay = h => lruGet(OV_LRU, h.cv.width + 'x' + h.cv.height + '|' + Math.max(1, Math.round(h.dpr)), 3, () => buildOv(h));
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
  /* a sprite that is only a radial gradient (stops [[offset, colour], ...]) keeps its stops, so psDraw can fill the gradient itself when it is drawn big */
  function gradSprite(key, N, stops) { let c = SPR.get(key); if (c) return c; c = off(N, N); const g = c.getContext('2d'), gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2); for (const s of stops) gr.addColorStop(s[0], s[1]); g.fillStyle = gr; g.fillRect(0, 0, N, N); c.__gs = stops; SPR.set(key, c); return c; }
  const sprGlow = rgb => SPR.get('g' + rgb) || gradSprite('g' + rgb, 64, [[0, 'rgba(255,255,255,1)'], [0.16, `rgba(${rgb},.85)`], [0.45, `rgba(${rgb},.28)`], [1, `rgba(${rgb},0)`]]);
  const sprSoft = rgb => SPR.get('s' + rgb) || gradSprite('s' + rgb, 64, [[0, `rgba(${rgb},1)`], [0.5, `rgba(${rgb},.5)`], [1, `rgba(${rgb},0)`]]);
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
  const spr = (g, img, x, y, r, a) => { if (a <= 0.003 || r <= 0) return; g.globalAlpha = SA * (a > 1 ? 1 : a); psDraw(g, img, x - r, y - r, r * 2, r * 2); };
  /* the handle frame() is drawing: a stopped handle (cv.__maPrev cleared) that is frozen still draws as itself */
  let CUR_H = null;
  /* ---------- pre-scaled sprites: a soft sprite stretched over a big area costs about five times as much per pixel through a scaled,
     filtered blit as through a 1:1 blit on whole pixels. So a sprite drawn over more than PS_MIN device px is resampled once per size
     (sizes in 3% steps, 5% past PS_BIG px: at most 1.5% / 2.5% off) into a shared LRU and blitted 1:1 with its centre on the nearest
     device pixel. A size is only kept from its second use: a sprite that grows every frame would pay for the resample and then
     throw it away, so its first use at a size is drawn straight to the same whole-pixel rect. The LRU is emptied once no preview
     has drawn for 4 s (psIdle). ---------- */
  const PS_SEEN = new Set(); let psId = 0;
  const PS = new Map(), PS_STEP = Math.log(1.03), PS_STEP2 = Math.log(1.05), PS_BIG = 6e4, PS_MIN = 1200, PS_MAX = 6e5, PS_GMAX = 1.6e5, PS_CAP = 64e6; let psBytes = 0;
  const psQ = (v, st) => Math.max(1, Math.round(Math.exp(Math.round(Math.log(v) / st) * st)));
  let psT = 0, psLast = 0;
  function psIdle() {
    if (performance.now() - psLast < 4000) { psT = setTimeout(psIdle, 4000); return; }
    psT = 0; for (const [e, c] of PS) c.delete(e.__k); PS.clear(); PS_SEEN.clear(); psBytes = 0;
  }
  /* the cached size W x H of img (made on a miss) */
  function psGet(img, W, H) {
    let c = img.__ps; if (!c) c = img.__ps = new Map();
    const key = W * 65536 + H; let e = c.get(key);
    if (e) { PS.delete(e); PS.set(e, c); return e; }
    const sk = (img.__id || (img.__id = ++psId)) * 4294967296 + key;
    if (!PS_SEEN.has(sk)) { if (PS_SEEN.size > 8192) PS_SEEN.clear(); PS_SEEN.add(sk); return null; }
    if (!psT) psT = setTimeout(psIdle, 4000);
    e = off(W, H); e.getContext('2d').drawImage(img, 0, 0, W, H); e.__k = key; c.set(key, e); PS.set(e, c); psBytes += W * H * 4;
    for (const [o, oc] of PS) { if (psBytes <= PS_CAP || o === e) break; PS.delete(o); oc.delete(o.__k); psBytes -= o.width * o.height * 4; }
    return e;
  }
  /* ---------- soft runs: a run of big, overlapping soft sprites (a smoke wall, a gas cloud) between softBegin(g) and softEnd() is
     drawn at half resolution into one buffer and composited once. The sprites are blurry upscales of small bakes already, so the
     half-size buffer loses nothing visible, and the run costs about a quarter. Only psDraw sprites in source-over may sit in a run. ---------- */
  let SOFT = null;
  function softBegin(g) {
    const h = CUR_H; if (!h || !(g instanceof CanvasRenderingContext2D) || g.canvas !== h.cv) return;
    const W = Math.ceil(h.cv.width / 2), H = Math.ceil(h.cv.height / 2);
    let c = h.softC; if (!c || c.width !== W || c.height !== H) { c = h.softC = off(W, H); c.__g = c.getContext('2d'); }
    SOFT = { g, c, cg: c.__g, x0: W, y0: H, x1: 0, y1: 0 };
  }
  function softEnd() {
    const S = SOFT; if (!S) return; SOFT = null;
    const x0 = Math.max(0, S.x0), y0 = Math.max(0, S.y0), x1 = Math.min(S.c.width, S.x1), y1 = Math.min(S.c.height, S.y1);
    if (x1 <= x0 || y1 <= y0) return;
    const g = S.g, m = g.getTransform(), ga = g.globalAlpha, op = g.globalCompositeOperation;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.drawImage(S.c, x0, y0, x1 - x0, y1 - y0, x0 * 2, y0 * 2, (x1 - x0) * 2, (y1 - y0) * 2);
    S.cg.globalAlpha = 1; S.cg.clearRect(x0, y0, x1 - x0, y1 - y0);
    g.setTransform(m); g.globalAlpha = ga; g.globalCompositeOperation = op;
  }
  function softPut(S, img, x, y, w, hh, m) {
    const Wd = w * m.a / 2, Hd = hh * m.d / 2, cx = ((x + w / 2) * m.a + m.e) / 2, cy = ((y + hh / 2) * m.d + m.f) / 2, cg = S.cg;
    let X, Y, W, H; cg.globalAlpha = S.g.globalAlpha;
    if (Wd * Hd < PS_MIN || Wd * Hd > PS_MAX) { X = cx - Wd / 2; Y = cy - Hd / 2; W = Wd; H = Hd; cg.drawImage(img, X, Y, W, H); }
    else { const st = Wd * Hd > PS_BIG ? PS_STEP2 : PS_STEP; W = psQ(Wd, st); H = psQ(Hd, st); X = Math.round(cx - W / 2); Y = Math.round(cy - H / 2); const e = psGet(img, W, H); if (e) cg.drawImage(e, X, Y); else cg.drawImage(img, X, Y, W, H); }
    if (X < S.x0) S.x0 = Math.floor(X); if (Y < S.y0) S.y0 = Math.floor(Y); if (X + W > S.x1) S.x1 = Math.ceil(X + W); if (Y + H > S.y1) S.y1 = Math.ceil(Y + H);
  }
  function psDraw(g, img, x, y, w, hh) {
    if (SOFT && SOFT.g === g) {
      const m = g.getTransform();
      if (!m.b && !m.c && m.a > 0 && m.d > 0 && g.globalCompositeOperation === 'source-over') { softPut(SOFT, img, x, y, w, hh, m); return; }
      softEnd();
    }
    const k = CUR_H ? CUR_H.k : 0;
    if (w * hh * k * k < PS_MIN || !(g instanceof CanvasRenderingContext2D)) { g.drawImage(img, x, y, w, hh); return; }
    const m = g.getTransform();
    if (m.b !== 0 || m.c !== 0 || !(m.a > 0) || !(m.d > 0)) { g.drawImage(img, x, y, w, hh); return; }
    const st = w * hh * m.a * m.d > PS_BIG ? PS_STEP2 : PS_STEP, W = psQ(w * m.a, st), H = psQ(hh * m.d, st);
    if (img.__gs && W * H > PS_GMAX) { // a big plain glow: fill its gradient (half the cost of stretching the sprite, nothing to keep)
      let gr = img.__gr; if (!gr) { gr = img.__gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); for (const s of img.__gs) gr.addColorStop(s[0], s[1]); }
      const fs = g.fillStyle; g.translate(x + w / 2, y + hh / 2); g.scale(w / 2, hh / 2); g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.setTransform(m); g.fillStyle = fs; return;
    }
    if (W * H > PS_MAX) { g.drawImage(img, x, y, w, hh); return; }
    const e = psGet(img, W, H), X = Math.round((x + w / 2) * m.a + m.e - W / 2), Y = Math.round((y + hh / 2) * m.d + m.f - H / 2);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (e) g.drawImage(e, X, Y); else g.drawImage(img, X, Y, W, H);
    g.setTransform(m);
  }
  const curH = g => (g.canvas && g.canvas.__maPrev) || CUR_H;
  /* the light the current palette edges silhouettes with ('r,g,b'), read from the canvas' preview handle */
  const palRim = g => { const hh = curH(g), P = hh && hh.sc && PAL[hh.sc.pal]; return P ? P.rim : '255,190,130'; };
  /* ---------- baked layers: a vector part (a bug, a trooper) drawn once at device resolution and blitted 1:1 on whole pixels.
     Its normal ops go to S; its additive ops ('lighter') go to L, and every later normal op erases L where it covers it
     (destination-out), so blitting S and then adding L gives the same pixels as drawing the part straight onto the scene. ---------- */
  const SL_OPS = ['translate', 'scale', 'rotate', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'ellipse', 'arc', 'quadraticCurveTo', 'bezierCurveTo', 'rect'];
  function dualCtx(S, L) {
    const st = []; let op = 'source-over';
    const paint = k => (...a) => {
      if (op === 'lighter') { L.globalCompositeOperation = 'lighter'; L[k](...a); return; }
      S[k](...a); L.globalCompositeOperation = 'destination-out'; L[k](...a);
    };
    const F = { fill: paint('fill'), stroke: paint('stroke'), fillRect: paint('fillRect'), drawImage: paint('drawImage'),
      save() { st.push(op); S.save(); L.save(); }, restore() { if (st.length) op = st.pop(); S.restore(); L.restore(); } };
    for (const k of SL_OPS) F[k] = (...a) => { S[k](...a); L[k](...a); };
    return new Proxy(F, {
      get(t, k) { if (k in t) return t[k]; if (k === 'canvas') return S.canvas; if (k === 'globalCompositeOperation') return op; const v = S[k]; return typeof v === 'function' ? v.bind(S) : v; },
      set(t, k, v) { if (k === 'globalCompositeOperation') op = v; else { S[k] = v; L[k] = v; } return true; },
    });
  }
  /* per-handle store of baked layers, dropped when the scene, palette or size changes; least recently used out past SL_CAP bytes */
  const SL_CAP = 40e6;
  function slStore(h) {
    const id = h.spec.id + '|' + h.sc.pal + '|' + h.k;
    if (!h.sl || h.sl.id !== id) h.sl = { id, m: new Map(), bytes: 0 };
    return h.sl;
  }
  function slAlpha(c) { // the opaque bounds of a canvas, or null when it is empty
    const w = c.width, hh = c.height, d = c.getContext('2d').getImageData(0, 0, w, hh).data; let x0 = w, y0 = hh, x1 = -1, y1 = -1;
    for (let y = 0; y < hh; y++) { const r = y * w * 4; for (let x = 0; x < w; x++) if (d[r + x * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; } }
    return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1];
  }
  /* bake (or fetch) part key at K device px per unit; b = [x0, y0, x1, y1] its box in units about the anchor, draw(cg) draws it at 0, 0 */
  function slBake(h, key, K, b, draw) {
    const store = slStore(h), m = store.m; let e = m.get(key);
    if (e) { m.delete(key); m.set(key, e); return e; }
    const ox = Math.ceil(-b[0] * K) + 1, oy = Math.ceil(-b[1] * K) + 1, W = ox + Math.ceil(b[2] * K) + 1, H = oy + Math.ceil(b[3] * K) + 1;
    const S = off(W, H), Lc = off(W, H), sg = S.getContext('2d'), lg = Lc.getContext('2d');
    S.__maPrev = h; sg.setTransform(K, 0, 0, K, ox, oy); lg.setTransform(K, 0, 0, K, ox, oy);
    draw(dualCtx(sg, lg));
    let L = null, lx = 0, ly = 0; const lb = slAlpha(Lc);
    if (lb) { L = off(lb[2] - lb[0], lb[3] - lb[1]); L.getContext('2d').drawImage(Lc, -lb[0], -lb[1]); lx = lb[0]; ly = lb[1]; }
    e = { S, L, ox, oy, lx, ly, K, bytes: (W * H + (L ? L.width * L.height : 0)) * 4 };
    m.set(key, e); store.bytes += e.bytes;
    for (const [k2, e2] of m) { if (store.bytes <= SL_CAP || e2 === e) break; m.delete(k2); store.bytes -= e2.bytes; }
    return e;
  }
  /* blit a baked part with its anchor at (x, y): 1:1 on whole device pixels under a plain scale, else through the transform */
  function slBlit(g, e, x, y) {
    const m = g.getTransform();
    if (m.b === 0 && m.c === 0 && m.a === m.d && Math.abs(m.a - e.K) < 1e-6) {
      const X = Math.round(x * m.a + m.e) - e.ox, Y = Math.round(y * m.d + m.f) - e.oy;
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(e.S, X, Y);
      if (e.L) { const op = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; g.drawImage(e.L, X + e.lx, Y + e.ly); g.globalCompositeOperation = op; }
      g.setTransform(m); return;
    }
    const k = 1 / e.K; g.drawImage(e.S, x - e.ox * k, y - e.oy * k, e.S.width * k, e.S.height * k);
    if (e.L) { const op = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; g.drawImage(e.L, x + (e.lx - e.ox) * k, y + (e.ly - e.oy) * k, e.L.width * k, e.L.height * k); g.globalCompositeOperation = op; }
  }
  const slScale = g => { const m = g.getTransform(); return Math.hypot(m.a, m.b); };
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
  /* a hellpod, nose along angle a (0 = down), about 31 x 75 units at s = 1 with its centre at (x, y). o: heat 0..1 (entry glow on the nose),
     open 0..1 (the two halves fold out about hinges at local y 14), T (lamp blink), clip [y0, y1] (draw only that band of the hull, local units),
     bay 0..1 (the lit cradle inside), hollow (a dark mouth at the top of the clip band) */
  const PODG = {
    half: [0, -40, -6, -39.6, -10.4, -37.4, -13.2, -34.2, -13.2, -31, -15.5, -28.6, -15.5, 14, 0, 14],
    nose: [-15.5, 14, -14.2, 18.5, -10.5, 26, -6.4, 31, -2.6, 34, 2.6, 34, 6.4, 31, 10.5, 26, 14.2, 18.5, 15.5, 14],
    fin: [-15.5, -4, -15.5, -25, -22.5, -38.5, -26, -38, -24, -26.5, -19.6, -5],
  };
  const podPoly = (g, a, sx) => { g.beginPath(); g.moveTo(a[0] * sx, a[1]); for (let i = 2; i < a.length; i += 2) g.lineTo(a[i] * sx, a[i + 1]); g.closePath(); };
  function pod(g, x, y, a, s, rgb, o) {
    o = o || {}; const rim = palRim(g), open = o.open || 0, heat = o.heat || 0, T = o.T || 0, clip = o.clip;
    SA = g.globalAlpha;
    g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.lineJoin = 'round';
    if (clip) { g.beginPath(); g.rect(-40, clip[0], 80, clip[1] - clip[0]); g.clip(); }
    const hull = g.createLinearGradient(-15.5, 0, 15.5, 0);
    hull.addColorStop(0, '#07090c'); hull.addColorStop(0.3, '#161c23'); hull.addColorStop(0.68, '#3a444f'); hull.addColorStop(0.86, '#262e37'); hull.addColorStop(1, '#0e1216');
    if (open > 0 || o.bay) { // the payload bay: a dark cradle with lit rails
      const k = Math.max(o.bay || 0, cl(open * 1.6));
      g.fillStyle = '#06080b'; g.beginPath(); g.moveTo(-13, 14); g.lineTo(-13, -8); g.lineTo(-9, -13); g.lineTo(9, -13); g.lineTo(13, -8); g.lineTo(13, 14); g.closePath(); g.fill();
      g.fillStyle = '#12171d'; g.fillRect(-15.5, 8, 31, 6); g.fillRect(-11, -13, 3, 21); g.fillRect(8, -13, 3, 21);
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(${rgb},${0.9 * k})`; g.fillRect(-10, -11, 1, 18); g.fillRect(9, -11, 1, 18); g.fillRect(-12, 8.5, 24, 0.8);
      spr(g, sprGlow(rgb), 0, 2, 22, 0.55 * k);
      g.globalCompositeOperation = 'source-over';
    }
    const half = side => {
      g.save();
      const an = side * open * 1.66; if (an) { g.translate(side * 15.5, 14); g.rotate(an); g.translate(-side * 15.5, -14); }
      g.fillStyle = side < 0 ? '#080a0d' : '#1a2028'; podPoly(g, PODG.fin, side); g.fill();
      g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(side * 22 - 1, -33, 2, 22);
      g.fillStyle = hull; podPoly(g, PODG.half, side); g.fill();
      const x0 = side < 0 ? -15.5 : 0;
      g.fillStyle = `rgb(${rgb})`; g.fillRect(x0, -24, 15.5, 4.2); // the band in the category colour
      g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x0, -20.6, 15.5, 0.8);
      g.save(); g.beginPath(); g.rect(x0, 3, 15.5, 5); g.clip(); g.fillStyle = '#141414'; g.fillRect(x0, 3, 15.5, 5); // hazard stripes
      g.fillStyle = '#d9a52e'; for (let i = -3; i < 5; i++) { const sx = x0 + i * 4.4; g.beginPath(); g.moveTo(sx, 8); g.lineTo(sx + 2.2, 8); g.lineTo(sx + 6.2, 3); g.lineTo(sx + 4, 3); g.fill(); }
      g.restore();
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.55; g.beginPath(); g.moveTo(x0, -11); g.lineTo(x0 + 15.5, -11); g.moveTo(x0, -30.5); g.lineTo(x0 + 15.5, -30.5); g.moveTo(side * 7, -30); g.lineTo(side * 7, -24); g.stroke();
      g.fillStyle = 'rgba(0,0,0,.55)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(side * (2.5 + i * 3.6), -28.2, 0.45, 0, TAU); g.fill(); }
      if (side > 0) { g.fillStyle = 'rgba(220,228,236,.55)'; g.fillRect(4, -18, 1.2, 4); g.fillRect(6, -18, 2.6, 1); g.fillRect(7.4, -18, 1.2, 4); g.fillRect(6, -15, 2.6, 1); g.fillRect(10, -18, 1.2, 4); g.fillRect(9.4, -18, 2.6, 1); } // a stencilled number
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = side > 0 ? `rgba(${rim},.75)` : `rgba(${rim},.16)`; g.lineWidth = side > 0 ? 0.9 : 0.6;
      g.beginPath(); g.moveTo(side * 6, -39.6); g.lineTo(side * 10.4, -37.4); g.lineTo(side * 13.2, -34.2); g.lineTo(side * 13.2, -31); g.lineTo(side * 15.5, -28.6); g.lineTo(side * 15.5, 13); g.stroke();
      if (side > 0) { g.strokeStyle = `rgba(${rim},.4)`; g.lineWidth = 0.6; g.beginPath(); g.moveTo(15.5, -25); g.lineTo(22.5, -38.5); g.lineTo(26, -38); g.stroke(); }
      g.globalCompositeOperation = 'source-over';
      if (side > 0 && !o.noLamp) { const bl = 0.5 + 0.5 * Math.sin(T * 9); g.fillStyle = '#0c0f13'; g.fillRect(-1.6, -43, 3.2, 3.4); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow(rgb), 0, -42.4, 4 + 5 * bl, 0.5 + 0.5 * bl); g.globalCompositeOperation = 'source-over'; }
      g.restore();
    };
    if (!(clip && clip[1] <= -40)) { half(-1); half(1); }
    if (open <= 0 && !o.hollow) { g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(0, -40); g.lineTo(0, 14); g.stroke(); }
    const ng = g.createLinearGradient(-15, 0, 15, 0); ng.addColorStop(0, '#0a0807'); ng.addColorStop(0.62, '#3a302a'); ng.addColorStop(1, '#141110');
    g.fillStyle = ng; podPoly(g, PODG.nose, 1); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(-14.6, 17); g.lineTo(14.6, 17); g.moveTo(-11.5, 24); g.lineTo(11.5, 24); g.stroke();
    if (heat > 0) {
      g.globalCompositeOperation = 'lighter';
      const hg = g.createLinearGradient(0, 14, 0, 35); hg.addColorStop(0, 'rgba(255,90,20,0)'); hg.addColorStop(0.5, `rgba(255,120,40,${0.55 * heat})`); hg.addColorStop(1, `rgba(255,236,190,${0.95 * heat})`);
      g.fillStyle = hg; podPoly(g, PODG.nose, 1); g.fill();
      spr(g, sprGlow('255,150,60'), 0, 33, 34, 0.8 * heat); spr(g, sprGlow('255,240,210'), 0, 34, 12, heat);
      g.globalCompositeOperation = 'source-over';
    }
    if (o.hollow && clip) { // the open top of a hull cut at clip[0]
      const yy = clip[0];
      g.fillStyle = '#030405'; g.beginPath(); g.ellipse(0, yy, 15.3, 3.4, 0, 0, TAU); g.fill();
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rim},.55)`; g.lineWidth = 0.7; g.beginPath(); g.ellipse(0, yy, 15.3, 3.4, 0, 0.1, Math.PI - 0.1); g.stroke();
      g.strokeStyle = 'rgba(255,150,60,.5)'; g.lineWidth = 0.6; g.beginPath(); g.ellipse(0, yy, 15.3, 3.4, 0, Math.PI + 0.2, TAU - 0.2); g.stroke(); g.globalCompositeOperation = 'source-over';
    }
    g.restore();
  }
  /* the plasma tail of a falling pod: from (x, y) toward the back of a pod pointing along a (as pod()), length len, half-width w, strength k */
  function fireTrail(g, x, y, a, len, w, k) {
    if (k <= 0) return;
    SA = g.globalAlpha; g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y); g.rotate(a);
    let gr = g.createLinearGradient(0, 0, 0, -len); gr.addColorStop(0, `rgba(255,214,150,${0.8 * k})`); gr.addColorStop(0.14, `rgba(255,130,46,${0.55 * k})`); gr.addColorStop(0.5, `rgba(200,64,20,${0.2 * k})`); gr.addColorStop(1, 'rgba(120,36,10,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(-w * 0.95, -len * 0.3, -w * 0.2, -len); g.lineTo(w * 0.2, -len); g.quadraticCurveTo(w * 0.95, -len * 0.3, w, 0); g.closePath(); g.fill();
    gr = g.createLinearGradient(0, 0, 0, -len * 0.5); gr.addColorStop(0, `rgba(255,255,240,${k})`); gr.addColorStop(0.35, `rgba(255,214,140,${0.55 * k})`); gr.addColorStop(1, 'rgba(255,150,70,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-w * 0.5, 0); g.lineTo(-w * 0.1, -len * 0.5); g.lineTo(w * 0.1, -len * 0.5); g.lineTo(w * 0.5, 0); g.closePath(); g.fill();
    g.restore();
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
  function smokePuff(g, x, y, r0, a, col) { if (a <= 0.003 || r0 <= 0) return; const ga = g.globalAlpha; g.globalAlpha = ga * Math.min(1, a); psDraw(g, sprPuff(col || '150,156,164'), x - r0, y - r0, r0 * 2, r0 * 2); g.globalAlpha = ga; }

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
  /* ======== air strikes (SC.jet) and orbital strikes (SC.orbital) ========
     A small sprite kit baked once at a fixed size (fireballs, flame tongues, smoke in a few colours, tinted glows), a ground
     plane for depth (jetY/jetS), our Falcon-1, its ordnance and a stateless explosion built from those sprites. */
  const JET_SPR = {};
  const JET_SMK = { sD: [50, 40, 34], sK: [30, 24, 21], sG: [150, 148, 146], sV: [212, 206, 198], sGas: [126, 196, 64], sDu: [124, 96, 70], sB: [130, 200, 255] };
  const jetY = z => GY + 4 + z * 52, jetS = z => 0.7 + z * 1.6; // depth z 0 (horizon) .. 1 (by the camera) -> feet y and scale
  const jetR = (i, s) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); }; // a stable random per index
  const jetRim = (h, a) => ca((PAL[h.sc.pal] || PAL.dusk).sun, a);
  const jetHex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const jetMix = (a, b, k) => { const A = jetHex(a), B = jetHex(b); return `rgb(${Math.round(A[0] + (B[0] - A[0]) * k)},${Math.round(A[1] + (B[1] - A[1]) * k)},${Math.round(A[2] + (B[2] - A[2]) * k)})`; };
  const jetCol = (h, z) => jetMix('#100a07', ((PAL[h.sc.pal] || PAL.dusk).m || ['#4c2216'])[0], cl((1 - z) * 0.55)); // bugs fade into the haze with distance
  function jetNoise(seed) {
    const r = rng(seed), v = new Float32Array(64); for (let i = 0; i < 64; i++) v[i] = r();
    const at = (X, Y) => v[(Y & 7) * 8 + (X & 7)];
    return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      return (at(xi, yi) * (1 - sx) + at(xi + 1, yi) * sx) * (1 - sy) + (at(xi, yi + 1) * (1 - sx) + at(xi + 1, yi + 1) * sx) * sy; };
  }
  function jetBake(key, N, fn) {
    const c = off(N, N), g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data, nz = jetNoise(hash(key));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = (x + 0.5) / N * 2 - 1, dy = (y + 0.5) / N * 2 - 1, fx = x / N * 5, fy = y / N * 5;
      const n = nz(fx, fy) * 0.5 + nz(fx * 2.1 + 3.3, fy * 2.1) * 0.3 + nz(fx * 4.3, fy * 4.3 + 5.1) * 0.2, p = fn(dx, dy, Math.sqrt(dx * dx + dy * dy), n), i = (y * N + x) * 4;
      d[i] = p[0]; d[i + 1] = p[1]; d[i + 2] = p[2]; d[i + 3] = p[3];
    }
    g.putImageData(im, 0, 0); return (JET_SPR[key] = c);
  }
  function jetGlow(rgb) {
    const k = 'g' + rgb, c = JET_SPR[k]; if (c) return c;
    return (JET_SPR[k] = gradSprite('jg' + rgb, 128, [[0, `rgba(${rgb},1)`], [0.16, `rgba(${rgb},.62)`], [0.42, `rgba(${rgb},.2)`], [0.75, `rgba(${rgb},.05)`], [1, `rgba(${rgb},0)`]]));
  }
  function jetSpr(k) { // fH hot fireball, fC cooling fireball, fl flame tongue, s* smoke puffs (JET_SMK); a trailing digit picks a variant
    const c = JET_SPR[k]; if (c) return c;
    const b = k.replace(/\d+$/, '');
    if (b === 'fH') return jetBake(k, 96, (dx, dy, d, n) => { const q = sm(1 - d * (0.72 + 0.6 * n)) * cl((1 - d) * 5), e = q * (0.45 + 0.75 * n); return [255, 255 * cl(0.3 + e), 255 * cl(e * 1.6 - 0.5), 255 * cl(q * 1.5)]; });
    if (b === 'fC') return jetBake(k, 96, (dx, dy, d, n) => { const q = sm(1 - d * (0.68 + 0.65 * n)) * cl((1 - d) * 5), e = q * (0.35 + 0.85 * n); return [240, 255 * cl(0.08 + e * 0.6), 255 * cl(e * 0.28), 215 * cl(q * 1.2)]; });
    if (b === 'fl') return jetBake(k, 96, (dx, dy, d, n) => {
      const yy = (dy + 1) / 2, hw = 0.1 + 0.8 * Math.pow(yy, 0.75), xx = Math.abs(dx + (n - 0.5) * 0.8 * (1 - yy)) / hw;
      const q = sm(1 - xx) * sm(yy * 2.4 + (n - 0.5) * 0.7) * sm((1 - yy) / 0.1) * cl(yy * 8) * cl((1 - Math.abs(dx)) * 6), e = q * (0.3 + 0.75 * yy);
      return [255, 255 * cl(0.22 + e * 0.95), 255 * cl(e * 1.4 - 0.6), 255 * cl(q * 1.4)];
    });
    const m = JET_SMK[b];
    if (m) return jetBake(k, 96, (dx, dy, d, n) => { const a = sm((1 - d) / 0.55 - (n - 0.5) * 1.3) * cl((1 - d) * 6), L = 0.5 + 0.9 * cl(0.4 + dx * 0.22 - dy * 0.5 + (n - 0.5) * 0.9); return [m[0] * L, m[1] * L, m[2] * L, 255 * a * (0.6 + 0.4 * n)]; });
    return jetGlow('255,255,255');
  }
  function jetPut(g, img, x, y, w, hh, a) { if (!(a > 0.004) || w < 0.2 || hh < 0.2) return; g.globalAlpha = a < 1 ? a : 1; psDraw(g, img, x - w / 2, y - hh / 2, w, hh); }
  function jetPoly(g, a) { g.beginPath(); g.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.closePath(); g.fill(); }
  function jetFlash(g, w, rgb, a) { if (a <= 0.005) return; g.globalCompositeOperation = 'lighter'; g.globalAlpha = cl(a); g.fillStyle = `rgb(${rgb})`; g.fillRect(-2, -2, w + 4, BH + 4); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }

  /* an explosion, stateless in its age: ground light, billowing smoke, a dirt plume, fireball lobes, flash, shock ring, sparks and chunks.
     o: life, smoke (count), sk (smoke sprite), sa (smoke alpha), plume (height x), lobes, fd (fire seconds), ring (speed x, 0 = none), sparks, chunks, cold */
  function jetBoom(g, x, y, age, R, seed, o) {
    o = o || {}; const life = o.life || 2.8; if (age < 0 || age > life) return;
    const r = rng(seed), out = cl((life - age) / 1), cold = !!o.cold;
    g.globalCompositeOperation = 'lighter';
    const lit = cl(1 - age / (o.litT || 1.1));
    if (lit > 0) jetPut(g, jetGlow(cold ? '110,180,255' : '255,120,40'), x, y, R * 7, R * 1.7, 0.75 * lit * lit);
    g.globalCompositeOperation = 'source-over';
    const ns = o.smoke == null ? 5 : o.smoke, sk = o.sk || 'sD';
    for (let i = 0; i < ns; i++) {
      const st = 0.05 + r() * 0.2, ox = (r() - 0.5) * R * 1.3, rise = R * (0.8 + r() * 1.1) * (o.rise || 1), pr0 = R * (0.5 + r() * 0.35), tt = age - st;
      if (tt < 0) continue;
      const k = 1 - Math.exp(-tt * 1.5), pr = pr0 * (1 + k * 1.3);
      jetPut(g, jetSpr(sk + (i % 3)), x + ox * (1 + k * 0.5) + tt * 6, y - R * 0.25 - rise * k - tt * 5, pr * 2, pr * 2, (o.sa || 0.85) * cl(tt / 0.22) * out);
    }
    if (o.plume !== 0 && age < 1) { // dirt thrown straight up
      const k = 1 - Math.exp(-age * 7), pl = o.plume || 1;
      jetPut(g, jetSpr('sDu0'), x, y - R * 1.1 * k * pl, R * (0.8 + k * 0.5), R * 2.4 * k * pl, 0.9 * cl((1 - age) / 0.6));
    }
    g.globalCompositeOperation = 'lighter';
    const nf = o.lobes || 5, fd = o.fd || 0.85;
    for (let i = 0; i < nf; i++) {
      const a0 = r() * TAU, d0 = r() * R * 0.55, st = r() * 0.07, rr = R * (0.5 + r() * 0.45), tt = age - st;
      if (tt < 0 || tt > fd) continue;
      const q = tt / fd, gr = 1 - Math.exp(-tt * 10), px = x + Math.cos(a0) * d0 * (0.5 + gr), py = y - R * 0.3 + Math.sin(a0) * d0 * 0.45 - q * R * 0.7, pr = rr * (0.35 + gr * 0.85);
      if (cold) { jetPut(g, jetSpr('sB' + (i % 3)), px, py, pr * 2.2, pr * 2.2, (1 - q) * 0.9); jetPut(g, jetGlow('200,235,255'), px, py, pr * 1.6, pr * 1.6, (1 - q) * (1 - q)); }
      else { jetPut(g, jetSpr('fH' + (i % 3)), px, py, pr * 2, pr * 2, (1 - q) * (1 - q) * 1.2); jetPut(g, jetSpr('fC' + (i % 3)), px, py - q * R * 0.2, pr * 2.3, pr * 2.3, sm(1 - q) * 0.9); }
    }
    if (age < 0.12) jetPut(g, jetGlow(cold ? '200,235,255' : '255,245,225'), x, y - R * 0.3, R * 6, R * 4.5, 1 - age / 0.12);
    if (o.ring !== 0 && age < 0.45) { const rr = R * (1.2 + age * 9 * (o.ring || 1)); g.globalAlpha = 0.45 * (1 - age / 0.45) ** 1.5; g.strokeStyle = cold ? '#bfe6ff' : '#ffd9a8'; g.lineWidth = 0.7 + R * 0.025; g.beginPath(); g.ellipse(x, y, rr, rr * 0.2, 0, 0, TAU); g.stroke(); }
    const nk = o.sparks == null ? 10 : o.sparks; g.lineCap = 'round'; g.strokeStyle = cold ? '#d8f2ff' : '#ffd890'; g.lineWidth = 0.7 + R * 0.03;
    for (let i = 0; i < nk; i++) {
      const a0 = -Math.PI / 2 + (r() - 0.5) * 2.4, v = R * (4 + r() * 7), T = 0.35 + r() * 0.4;
      if (age > T) continue;
      const t0 = Math.max(0, age - 0.05);
      g.globalAlpha = 1 - age / T; g.beginPath(); g.moveTo(x + Math.cos(a0) * v * t0, y - R * 0.2 + Math.sin(a0) * v * t0 + R * 9 * t0 * t0); g.lineTo(x + Math.cos(a0) * v * age, y - R * 0.2 + Math.sin(a0) * v * age + R * 9 * age * age); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    const nc = o.chunks == null ? 7 : o.chunks, gR = R * 14; g.fillStyle = o.chunkCol || '#120c08'; g.globalAlpha = out; g.beginPath();
    for (let i = 0; i < nc; i++) {
      const a0 = -Math.PI / 2 + (r() - 0.5) * 2, v = R * (3 + r() * 5), cs = Math.min(4, R * (0.04 + r() * 0.05)), vy = -Math.sin(a0) * v, fl = 2 * vy / gR, tt = Math.min(age, fl), sp = (r() - 0.5) * 30 * Math.min(age, fl);
      const px = x + Math.cos(a0) * v * tt, py = y - vy * tt + 0.5 * gR * tt * tt, c = Math.cos(sp) * cs, d = Math.sin(sp) * cs;
      g.moveTo(px + c * 1.3, py + d * 1.3); g.lineTo(px - d, py + c); g.lineTo(px - c * 0.9, py - d * 0.7); g.closePath();
    }
    g.fill(); g.globalAlpha = 1;
  }
  /* a Swarm bug on the ground plane (the shared side-view bug), with a sun rim, burning, or flung and dead.
     o: a (alpha), col, rim, eye, big, burn (0..1), dead (seconds since it died, or < 0), fling [vx, vy, spin, flight time], ph0 (legs when it died) */
  const JET_STILL = [0, 0, Math.PI, 0.4];
  /* jetBug's bug: the rim copy (when rim is set) and the body, baked per look, scale and one of BUG_NF leg frames (still: this exact
     pose, for a corpse) and blitted; with no preview handle to keep the bake on, drawn as vectors */
  const BUG_NF = 24;
  const hexCol = c => (/^#[0-9a-f]{6}$/i.test(c) ? c : 'x'); // bugTone reads #rrggbb only: every other colour string gets the same default tones
  function bugPair(g, x, y, s, ph, dir, col, rim, eye, big, still) {
    const h = curH(g), K = h && g.globalAlpha > 0.995 ? slScale(g) : 0; // a fading bug is drawn part by part, as its parts show through each other
    if (!(K > 0)) { if (rim) bug(g, x + 0.5 * s, y - 0.7 * s, s, ph, dir, rim, false, big); bug(g, x, y, s, ph, dir, col, eye, big); return; }
    const p = still ? ph : Math.round((((ph % TAU) + TAU) % TAU) / TAU * BUG_NF) % BUG_NF * TAU / BUG_NF;
    const key = 'b' + (big ? 1 : 0) + dir + '|' + s.toFixed(4) + '|' + K.toFixed(4) + '|' + p.toFixed(4) + '|' + hexCol(col || '#140d09') + '|' + (rim ? hexCol(rim) : '-') + '|' + (eye === false ? 'n' : eye || 'd');
    const b = big ? [-33, -33.5, 33.5, 2.5] : dir < 0 ? [-28, -23.5, 30.5, 2] : [-30.5, -23.5, 28, 2];
    slBlit(g, slBake(h, key, K, [b[0] * s, b[1] * s, b[2] * s, b[3] * s], cg => { if (rim) bug(cg, 0.5 * s, -0.7 * s, s, p, dir, rim, false, big); bug(cg, 0, 0, s, p, dir, col, eye, big); }), x, y);
  }
  /* a trooper standing still (fixed aim and rim): baked once per look and scale, then blitted */
  function solStill(g, x, y, s, aim, rim) {
    const h = curH(g), K = h && g.globalAlpha > 0.995 ? slScale(g) : 0;
    if (!(K > 0)) { soldier(g, x, y, s, aim, rim); return; }
    slBlit(g, slBake(h, 'sol|' + s + '|' + aim + '|' + rim + '|' + K.toFixed(4), K, [-17 * s, -46 * s, 28.5 * s, 1.5 * s], cg => soldier(cg, 0, 0, s, aim, rim)), x, y);
  }
  /* a corpse at rest: baked already turned (so it blits 1:1 instead of through a rotated, filtered blit); false when it can't be */
  function jetCorpse(g, ax, ay, s, rot, dir, o) {
    const h = curH(g), K = h && g.globalAlpha > 0.995 ? slScale(g) : 0; if (!(K > 0)) return false;
    const m = g.getTransform(); if (m.b || m.c || m.a !== m.d) return false;
    const big = o.big, b = big ? [-33, -33.5, 33.5, 2.5] : dir < 0 ? [-28, -23.5, 30.5, 2] : [-30.5, -23.5, 28, 2], c = Math.cos(rot), n = Math.sin(rot);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [px, py] of [[b[0], b[1]], [b[2], b[1]], [b[0], b[3]], [b[2], b[3]]]) { const X = px * s * c - (py + 8) * s * n, Y = px * s * n + (py + 8) * s * c; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); }
    const ph = o.ph0 || 0, col = o.char || '#0b0705', key = 'd' + (big ? 1 : 0) + dir + '|' + s.toFixed(4) + '|' + K.toFixed(4) + '|' + ph.toFixed(4) + '|' + hexCol(col) + '|' + rot.toFixed(4);
    slBlit(g, slBake(h, key, K, [x0 - 1, y0 - 1, x1 + 1, y1 + 1], cg => { cg.rotate(rot); bug(cg, 0, 8 * s, s, ph, dir, col, false, big); }), ax, ay);
    return true;
  }
  function jetBug(g, x, y, s, dir, ph, o) {
    const a = o.a == null ? 1 : o.a; if (a <= 0.01) return;
    g.globalAlpha = a;
    if (o.dead != null && o.dead >= 0) {
      const f = o.fling || JET_STILL, T = f[3], tt = Math.min(o.dead, T), q = tt / T, fl = sm((o.dead - T) / 0.16); // flies tilted, rolls over when it lands
      const ax = x + f[0] * tt, ay = y - f[1] * tt * (1 - q) - 8 * s + fl * 3 * s, rot = (f[2] < 0 ? -0.5 : 0.5) * Math.sin(q * Math.PI) + f[2] * fl;
      if (!(fl >= 1 && jetCorpse(g, ax, ay, s, rot, dir, o))) { g.save(); g.translate(ax, ay); g.rotate(rot); bugPair(g, 0, 8 * s, s, o.ph0 || 0, dir, o.char || '#0b0705', null, false, o.big, true); g.restore(); }
    } else bugPair(g, x, y, s, ph, dir, o.col, o.rim, o.eye, o.big, false);
    if (o.burn > 0) {
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { const f = 0.75 + 0.25 * Math.sin(o.t * 13 + i * 2.1 + x); jetPut(g, jetSpr('fl' + i), x + (i - 1) * 9 * s, y - 12 * s - 9 * s * f, 13 * s, 30 * s * f * o.burn, a * o.burn); }
      jetPut(g, jetGlow('255,130,40'), x, y - 8 * s, 50 * s, 30 * s, 0.5 * a * o.burn);
      g.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = 1;
  }
  /* a stratagem beacon on the ground: a light column into the sky in the category colour, a blinking lamp and a pulse ring */
  function jetBeacon(g, x, y, s, T, a, rgb) {
    if (a <= 0.01) return;
    const bl = 0.5 + 0.5 * Math.sin(T * TAU * 2.2), pu = (T * 1.3) % 1;
    g.globalCompositeOperation = 'lighter';
    const gr = g.createLinearGradient(0, y, 0, 0); gr.addColorStop(0, `rgba(${rgb},${0.6 * a})`); gr.addColorStop(0.45, `rgba(${rgb},${0.2 * a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(x - 2.2 * s, 0, 4.4 * s, y - 7 * s); g.fillRect(x - 0.5 * s, 0, 1 * s, y - 7 * s);
    jetPut(g, jetGlow(rgb), x, y, 70 * s, 16 * s, (0.55 + 0.3 * bl) * a);
    g.globalAlpha = (1 - pu) * a * 0.8; g.strokeStyle = `rgb(${rgb})`; g.lineWidth = 0.9; g.beginPath(); g.ellipse(x, y, (5 + pu * 34) * s, (5 + pu * 34) * s * 0.22, 0, 0, TAU); g.stroke();
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = a;
    g.fillStyle = '#14181d'; g.fillRect(x - 2.4 * s, y - 7.5 * s, 4.8 * s, 7.5 * s); g.fillStyle = `rgb(${rgb})`; g.fillRect(x - 2.4 * s, y - 5 * s, 4.8 * s, 1.3 * s);
    g.globalCompositeOperation = 'lighter'; jetPut(g, jetGlow(rgb), x, y - 8 * s, 22 * s * (0.5 + 0.5 * bl), 22 * s * (0.5 + 0.5 * bl), a); jetPut(g, jetGlow('255,255,255'), x, y - 8 * s, 5 * s, 5 * s, a * (0.4 + 0.6 * bl));
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  /* an incoming shell: the head at (x, y) travelling along ang (pi/2 = straight down) with a hot trail of length len */
  function jetShell(g, x, y, ang, len, s, col) {
    const dx = Math.cos(ang), dy = Math.sin(ang), tx = x - dx * len, ty = y - dy * len, nx = -dy * 2.4 * s, ny = dx * 2.4 * s;
    g.globalCompositeOperation = 'lighter';
    const gr = g.createLinearGradient(tx, ty, x, y); gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(0.7, `rgba(${col},.5)`); gr.addColorStop(1, 'rgba(255,250,235,1)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(tx, ty); g.lineTo(x + nx, y + ny); g.lineTo(x - nx, y - ny); g.closePath(); g.fill();
    jetPut(g, jetGlow(col), x, y, 30 * s, 30 * s, 0.85); jetPut(g, jetGlow('255,255,245'), x, y, 9 * s, 9 * s, 1);
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  /* our Falcon-1 strike jet in side view, nose right, about 75 units long at scale 1. o: rim, rgb (tail chevron), load(g) (ordnance), gun (muzzle 0..1), burn */
  const JF = {
    body: [36, 1.2, 31, -0.4, 24, -2.6, 15, -4, 4, -4.7, -8, -4.5, -22, -4.1, -30, -3.5, -34.5, -2.8, -35, 0, -34.5, 2.6, -28, 3.8, -12, 4.8, 0, 5.6, 10, 4.6, 22, 3, 31, 2.1],
    canopy: [17, -3.9, 11, -7.2, 3, -8.1, -4, -6.6, -7, -4.5],
    wingN: [9, 3.2, -22, 13.4, -31, 13.8, -17, 4.4], wingF: [5, -4.4, -16, -9.8, -23, -9.8, -15, -4.3],
    finN: [-17, -4.2, -27, -16.5, -33, -17, -31, -3.6], finF: [-21, -4.2, -29, -13.5, -33.5, -13.8, -33, -3.4],
    stab: [-24, 2.8, -35, 8.2, -39.5, 8.4, -33, 2.4], intake: [7, 0.8, -5, 1, -6, 4.6, 5, 5.2],
    chev: [-24.6, -11.6, -28.6, -11.6, -27, -9.2, -23, -9.2],
  };
  function jetFalcon(g, x, y, s, pitch, T, o) {
    g.save(); g.translate(x, y); g.rotate(pitch); g.scale(s, s);
    g.globalCompositeOperation = 'lighter';
    let gr = g.createLinearGradient(-35, 0, -240, 0); gr.addColorStop(0, 'rgba(255,170,100,.5)'); gr.addColorStop(0.25, 'rgba(255,120,60,.14)'); gr.addColorStop(1, 'rgba(255,100,50,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-35, -2.4); g.lineTo(-240, -0.6); g.lineTo(-240, 1.2); g.lineTo(-35, 2.4); g.closePath(); g.fill();
    gr = g.createLinearGradient(-30, 0, -170, 0); gr.addColorStop(0, 'rgba(235,240,250,.35)'); gr.addColorStop(1, 'rgba(235,240,250,0)');
    g.strokeStyle = gr; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-31, 13.8); g.lineTo(-170, 13); g.moveTo(-23, -9.8); g.lineTo(-140, -9.5); g.stroke();
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#06080b'; jetPoly(g, JF.wingF); jetPoly(g, JF.finF);
    gr = g.createLinearGradient(0, -8, 0, 6); gr.addColorStop(0, '#46505b'); gr.addColorStop(0.45, '#1c222a'); gr.addColorStop(1, '#090c10');
    g.fillStyle = gr; jetPoly(g, JF.body); jetPoly(g, JF.finN);
    g.fillStyle = '#0d1116'; jetPoly(g, JF.stab);
    gr = g.createLinearGradient(0, 3, 0, 14); gr.addColorStop(0, '#222932'); gr.addColorStop(1, '#0b0e12'); g.fillStyle = gr; jetPoly(g, JF.wingN);
    g.fillStyle = '#05070a'; jetPoly(g, JF.intake);
    gr = g.createLinearGradient(4, -8.5, 6, -4); gr.addColorStop(0, 'rgba(160,200,230,1)'); gr.addColorStop(1, 'rgba(18,30,44,1)'); g.fillStyle = gr; jetPoly(g, JF.canopy);
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.35; g.beginPath(); g.moveTo(22, -2.4); g.lineTo(22, 3); g.moveTo(-8, -4.4); g.lineTo(-10, 4.8); g.moveTo(-22, -4); g.lineTo(-24, 3.6); g.moveTo(30, 0.7); g.lineTo(-30, 0.5); g.moveTo(0, 3.6); g.lineTo(-24, 11); g.stroke();
    if (o.rgb) { g.fillStyle = `rgb(${o.rgb})`; jetPoly(g, JF.chev); }
    if (o.load) o.load(g);
    g.globalAlpha = 1; g.strokeStyle = o.rim; g.lineWidth = 0.75; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(35, 0.6); g.lineTo(31, -0.4); g.lineTo(24, -2.6); g.lineTo(17, -3.9); g.moveTo(11, -7.2); g.lineTo(3, -8.1); g.lineTo(-4, -6.6);
    g.moveTo(-8, -4.5); g.lineTo(-22, -4.1); g.lineTo(-27, -16.5); g.lineTo(-33, -17); g.moveTo(-16, -9.8); g.lineTo(-23, -9.8); g.moveTo(9, 3.2); g.lineTo(-22, 13.4); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(12, -6.4); g.lineTo(5, -7.5); g.stroke();
    g.globalCompositeOperation = 'lighter';
    const fl = 0.85 + 0.15 * Math.sin(T * 61) * Math.sin(T * 23), L = (14 + 10 * (o.burn || 0)) * fl;
    gr = g.createLinearGradient(-35, 0, -35 - L, 0); gr.addColorStop(0, 'rgba(255,250,230,1)'); gr.addColorStop(0.3, 'rgba(255,170,80,.85)'); gr.addColorStop(1, 'rgba(255,90,30,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-35, -2.4); g.lineTo(-35 - L, 0); g.lineTo(-35, 2.4); g.closePath(); g.fill();
    jetPut(g, jetGlow('255,150,60'), -37, 0, 34, 22, 0.9); jetPut(g, jetGlow('255,240,220'), -35.5, 0, 9, 8, 1);
    if (((T * 1.7) % 1) < 0.14) jetPut(g, jetGlow('255,60,50'), -27, 13.8, 8, 8, 1);
    if (o.gun) { jetPut(g, jetGlow('255,230,160'), 39, 1.4, 22 * o.gun, 14 * o.gun, 1); jetPut(g, jetSpr('fH0'), 42, 1.4, 12 * o.gun, 6 * o.gun, 1); }
    g.restore();
  }
  /* ordnance, nose along +x: heavy (one big bomb), can (a napalm canister), else a finned bomb */
  const JB = { finA: [-10, -2.4, -17, -7.4, -19.5, -7.4, -16, -1.4], finB: [-10, 2.4, -17, 7.4, -19.5, 7.4, -16, 1.4], sfinA: [-5, -1.4, -9, -4, -10.5, -4, -9, -0.8], sfinB: [-5, 1.4, -9, 4, -10.5, 4, -9, 0.8] };
  function jetBomb(g, x, y, a, s, kind, rim) {
    g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s);
    if (kind === 'heavy') {
      g.fillStyle = '#10130d'; jetPoly(g, JB.finA); jetPoly(g, JB.finB); g.fillRect(-19, -0.8, 6, 1.6);
      const gr = g.createLinearGradient(0, -5, 0, 5); gr.addColorStop(0, '#565c45'); gr.addColorStop(0.45, '#272b1f'); gr.addColorStop(1, '#0d0f0a'); g.fillStyle = gr;
      g.beginPath(); g.moveTo(15, 0); g.bezierCurveTo(14, -4.2, 9, -5, 4, -5); g.lineTo(-10, -4.4); g.lineTo(-14, -2.2); g.lineTo(-14, 2.2); g.lineTo(-10, 4.4); g.lineTo(4, 5); g.bezierCurveTo(9, 5, 14, 4.2, 15, 0); g.fill();
      g.fillStyle = '#d9a52e'; g.fillRect(5, -4.9, 1.3, 9.8); g.fillRect(-6, -4.6, 1.3, 9.2);
      if (rim) { g.strokeStyle = rim; g.lineWidth = 0.6; g.beginPath(); g.moveTo(13, -2.6); g.bezierCurveTo(10, -4.6, 7, -5, 4, -5); g.lineTo(-10, -4.4); g.stroke(); }
    } else if (kind === 'can') {
      const gr = g.createLinearGradient(0, -3, 0, 3); gr.addColorStop(0, '#5a5040'); gr.addColorStop(0.5, '#2c271f'); gr.addColorStop(1, '#100e0b'); g.fillStyle = gr;
      g.beginPath(); g.moveTo(-7, -3); g.lineTo(7, -3); g.arc(7, 0, 3, -Math.PI / 2, Math.PI / 2); g.lineTo(-7, 3); g.arc(-7, 0, 3, Math.PI / 2, Math.PI * 1.5); g.fill();
      g.fillStyle = '#d0601e'; g.fillRect(-1.5, -3, 3, 6); g.fillStyle = '#0c0b09'; g.fillRect(-10.5, -1, 1.6, 2);
      if (rim) { g.strokeStyle = rim; g.lineWidth = 0.5; g.beginPath(); g.moveTo(-7, -3); g.lineTo(7, -3); g.stroke(); }
    } else {
      g.fillStyle = '#111410'; jetPoly(g, JB.sfinA); jetPoly(g, JB.sfinB);
      const gr = g.createLinearGradient(0, -2.4, 0, 2.4); gr.addColorStop(0, '#5b5f52'); gr.addColorStop(1, '#151711'); g.fillStyle = gr;
      g.beginPath(); g.moveTo(8, 0); g.quadraticCurveTo(7, -2.4, 3, -2.4); g.lineTo(-6, -2); g.lineTo(-6, 2); g.lineTo(3, 2.4); g.quadraticCurveTo(7, 2.4, 8, 0); g.fill();
      g.fillStyle = kind === 'fire' ? '#d0601e' : '#c9a23a'; g.fillRect(1.5, -2.4, 1, 4.8);
    }
    g.restore();
  }
  /* a jet pass from off-screen left to off-screen right: x, y and the pitch from the slope */
  function jetPass(T, t0, t1, w, yA, yB, dip) {
    const q = (T - t0) / (t1 - t0), x = -180 + (w + 360) * q, y = yA + (yB - yA) * q + dip * Math.sin(Math.PI * cl(q));
    return { q, x, y, p: Math.atan(((yB - yA) + dip * Math.PI * Math.cos(Math.PI * cl(q))) / (w + 360)), sp: (w + 360) / (t1 - t0) };
  }
  /* a band of fire on the ground at depth z: tongues ignite at ign(x) and flicker; die scales them all */
  function jetBurn(g, x0, x1, z, H, T, seed, ign, die) {
    const y = jetY(z), s = jetS(z), step = 7 * s; let j = 0;
    g.globalCompositeOperation = 'lighter';
    for (let x = x0; x < x1; x += step, j++) {
      const it = ign(x); if (!(T > it)) continue;
      const rr = jetR(j, seed), grow = sm((T - it) / 0.3) * die, fl = 0.72 + 0.28 * Math.sin(T * 11 + j * 1.9) * Math.sin(T * 6.7 + j * 0.7 + seed);
      const hh = H * s * (0.35 + 0.85 * rr * rr) * grow * fl, xx = x + (jetR(j, seed + 1) - 0.5) * step + Math.sin(T * 5 + j) * 2 * s; if (hh < 1) continue;
      if (j % 2 === 0) jetPut(g, jetSpr('fC' + (j % 3)), xx, y - 4 * s, step * 4.5, 16 * s * grow, 0.8);
      jetPut(g, jetSpr('fl' + (j % 3)), xx, y - hh * 0.42, hh * (0.3 + 0.3 * jetR(j, seed + 2)) + 5 * s, hh, 0.95);
      if (j % 3 === 0) jetPut(g, jetGlow('255,120,40'), x, y - hh * 0.3, hh * 2.6, hh * 1.4, 0.35 * grow);
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  /* a bug's death from a list of blasts {x, y, t, R}: the first blast in reach kills it and flings it away from the blast */
  function jetDoom(bx, bt, bz, list, reach) {
    let best = null;
    for (const e of list) { const x = bx(e.t), dx = x - e.x; if (Math.abs(dx) < e.R * reach && Math.abs(bz - e.z) < 0.28 && (!best || e.t < best.t)) best = { t: e.t, dx, R: e.R }; }
    return best;
  }
  const jetFling = (d, i, k) => [Math.sign(d.dx || 1) * (30 + jetR(i, 5) * 50) * k, (60 + jetR(i, 6) * 70) * k, (jetR(i, 8) < 0.5 ? -1 : 1) * Math.PI, 0.45 + 0.35 * k];

  /* ---- Strafing Run: the Falcon-1 dives in and stitches a line of cannon impacts through a row of bugs ---- */
  function jetStrafe(g, h, T) {
    const w = h.w, P = h.sc.P, vis = cl(T / 0.3) * cl((P - T) / 0.6), rim = jetRim(h, 0.8), js = 2.1, t0 = 0.25, t1 = 1.85;
    const path = tt => jetPass(tt, t0, t1, w, 30, 22, 66), J = path(T), lead = 132, gap = 0.042;
    const f0 = t0 + 150 / J.sp, n = Math.max(6, Math.floor((w * 0.97 - 165) / (J.sp * gap)));
    const R = [];
    for (let i = 0; i < n; i++) {
      const fi = f0 + i * gap, Jf = path(fi), mx = Jf.x + Math.cos(Jf.p) * 38 * js, my = Jf.y + Math.sin(Jf.p) * 38 * js + 1.5 * js, z = 0.5 + 0.2 * Math.sin(i * 0.7 + 0.6);
      R.push({ t: fi + 0.1, fi, mx, my, x: mx + lead + (jetR(i, 3) - 0.5) * 14, y: jetY(z), z, R: 9 * jetS(z) });
    }
    jetBeacon(g, w * 0.3, jetY(0.5), 1.2, T, vis * cl((1.2 - T) / 0.3), h.sc.rgb);
    g.fillStyle = '#0a0705';
    for (const r of R) if (T > r.t) { g.globalAlpha = 0.55 * vis; g.beginPath(); g.ellipse(r.x, r.y, 7 * jetS(r.z), 1.8 * jetS(r.z), 0, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    const B = [];
    for (let i = 0; i < 6; i++) { const z = 0.36 + jetR(i, 9) * 0.32, x0 = w * (0.36 + i * 0.12) + (jetR(i, 7) - 0.5) * 30, bx = tt => x0 - 22 * tt; B.push({ i, z, bx, d: jetDoom(bx, T, z, R, 1.5) }); }
    B.sort((a, b) => a.z - b.z);
    const drawBug = b => { const s = jetS(b.z), dead = b.d && T > b.d.t ? T - b.d.t : -1, x = b.bx(dead >= 0 ? b.d.t : T);
      jetBug(g, x, jetY(b.z), s, -1, T * 10 + b.i, { a: vis, col: jetCol(h, b.z), rim: jetRim(h, 0.55), dead, fling: dead >= 0 ? jetFling(b.d, b.i, 1) : null, ph0: b.i, t: T }); };
    for (const b of B) if (b.z < 0.5) drawBug(b);
    for (let i = 0; i < R.length; i++) jetBoom(g, R[i].x, R[i].y, T - R[i].t, R[i].R, 900 + i, { life: 1.8, smoke: 2, sa: 0.6, lobes: 3, fd: 0.35, sparks: 9, chunks: 5, ring: 0, plume: 1.9, litT: 0.6 });
    for (const b of B) if (b.z >= 0.5) drawBug(b);
    g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
    for (const r of R) if (T >= r.fi && T < r.t) { const q = (T - r.fi) / (r.t - r.fi), x = r.mx + (r.x - r.mx) * q, y = r.my + (r.y - r.my) * q, dx = r.x - r.mx, dy = r.y - r.my, l = Math.hypot(dx, dy);
      g.strokeStyle = 'rgba(255,170,90,.45)'; g.lineWidth = 3.6; g.beginPath(); g.moveTo(x - dx / l * 44, y - dy / l * 44); g.lineTo(x, y); g.stroke();
      g.strokeStyle = 'rgba(255,240,200,1)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x - dx / l * 40, y - dy / l * 40); g.lineTo(x, y); g.stroke(); }
    g.globalCompositeOperation = 'source-over';
    const firing = T > f0 - 0.02 && T < f0 + n * gap;
    if (J.q > -0.05 && J.q < 1.05) jetFalcon(g, J.x, J.y, js, J.p, T, { rim, rgb: h.sc.rgb, gun: firing ? 0.6 + 0.4 * Math.abs(Math.sin(T * 70)) : 0 });
  }

  /* ---- Cluster Bomb: a dispenser drops from the jet, opens, and a carpet of small blasts sweeps across the bugs ---- */
  function jetCluster(g, h, T) {
    const w = h.w, P = h.sc.P, vis = cl(T / 0.3) * cl((P - T) / 0.6), rim = jetRim(h, 0.8), js = 2, t0 = 0.3, t1 = 2.1;
    const path = tt => jetPass(tt, t0, t1, w, 40, 30, 12), J = path(T), tr = 0.78, to = 1.02, Jr = path(tr), vx = J.sp * 0.6, grav = 520;
    const rx = Jr.x, ry = Jr.y + 9 * js, ox = rx + vx * (to - tr), oy = ry + 0.5 * grav * (to - tr) ** 2, N = 24, E = [];
    for (let i = 0; i < N; i++) { const z = 0.06 + jetR(i, 2) * 0.86, x = w * (0.22 + 0.74 * (i + jetR(i, 1) * 0.9) / N), t = to + 0.2 + 0.36 * (x - w * 0.22) / (w * 0.74) + jetR(i, 3) * 0.06; E.push({ x, z, y: jetY(z), t, R: 7 + 8 * jetS(z) }); }
    jetBeacon(g, w * 0.55, jetY(0.5), 1.2, T, vis * cl((1.3 - T) / 0.3), h.sc.rgb);
    const B = [];
    for (let i = 0; i < 9; i++) { const z = 0.12 + jetR(i, 11) * 0.8, x0 = w * (0.3 + i * 0.085) + (jetR(i, 12) - 0.5) * 24, bx = tt => x0 - 16 * tt; B.push({ i, z, bx, d: jetDoom(bx, T, z, E, 1.6) }); }
    const items = B.map(b => ({ z: b.z, b })).concat(E.map((e, i) => ({ z: e.z, e, i }))).sort((a, b) => a.z - b.z);
    g.fillStyle = '#0a0705';
    for (const e of E) if (T > e.t) { g.globalAlpha = 0.5 * vis; g.beginPath(); g.ellipse(e.x, e.y, e.R * 0.9, e.R * 0.22, 0, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    for (const it of items) {
      if (it.e) { jetBoom(g, it.e.x, it.e.y, T - it.e.t, it.e.R, 300 + it.i, { life: 2.3, smoke: 3, lobes: 3, sparks: 5, chunks: 3, ring: 0.8, plume: 0.9, fd: 0.6 }); continue; }
      const b = it.b, s = jetS(b.z), dead = b.d && T > b.d.t ? T - b.d.t : -1;
      jetBug(g, b.bx(dead >= 0 ? b.d.t : T), jetY(b.z), s, -1, T * 9 + b.i, { a: vis, col: jetCol(h, b.z), rim: jetRim(h, 0.55), dead, fling: dead >= 0 ? jetFling(b.d, b.i, 1.1) : null, ph0: b.i, t: T });
    }
    if (T > tr && T < to) { const k = T - tr; jetBomb(g, rx + vx * k, ry + 0.5 * grav * k * k, Math.atan2(grav * k, vx), js * 1.15, 'bomb', rim); }
    if (T > to) {
      const k = T - to; if (k < 0.5) { jetPut(g, jetSpr('sG0'), ox + k * 40, oy, 30 + k * 60, 24 + k * 40, 0.6 * (1 - k / 0.5)); g.globalCompositeOperation = 'lighter'; if (k < 0.1) jetPut(g, jetGlow('255,230,180'), ox, oy, 46, 46, 1 - k / 0.1); g.globalCompositeOperation = 'source-over'; }
      g.fillStyle = '#0c0b09';
      for (const e of E) { if (T > e.t) continue; const q = (T - to) / (e.t - to), x = ox + (e.x - ox) * q, y = oy + (e.y - oy) * q * q; g.globalAlpha = 1; g.fillRect(x - 1.4, y - 1.4, 2.8, 2.8);
        g.globalCompositeOperation = 'lighter'; jetPut(g, jetGlow('255,200,120'), x, y - 2, 6, 6, 0.6); g.globalCompositeOperation = 'source-over'; }
      g.globalAlpha = 1;
    }
    if (J.q > -0.05 && J.q < 1.05) jetFalcon(g, J.x, J.y, js, J.p, T, { rim, rgb: h.sc.rgb, load: T < tr ? gg => jetBomb(gg, 0, 9, 0, 1.15, 'bomb', rim) : null });
  }

  /* ---- Napalm Strike: tumbling canisters burst and a wall of fire races along the ground ---- */
  function jetNapalm(g, h, T) {
    const w = h.w, P = h.sc.P, vis = cl(T / 0.3) * cl((P - T) / 0.6), rim = jetRim(h, 0.8), js = 2, t0 = 0.3, t1 = 2.3;
    const path = tt => jetPass(tt, t0, t1, w, 44, 32, 10), J = path(T), C = [];
    for (let i = 0; i < 2; i++) { const tr = 0.82 + i * 0.16, Jr = path(tr), x0 = Jr.x - (8 + i * 8) * js, y0 = Jr.y + 11 * js, z = 0.5 + i * 0.12, yl = jetY(z), tl = tr + 0.5, vx = J.sp * 0.62; C.push({ tr, tl, x0, y0, vx, gv: 2 * (yl - y0) / 0.25, x: x0 + vx * 0.5, y: yl, z }); }
    const ign = x => { let m = Infinity; for (const c of C) { const d = x - c.x; if (d > -70 && x < w + 30) m = Math.min(m, c.tl + (d > 0 ? Math.max(0, d - 30) / 430 : -d / 90)); } return m; };
    const die = 1 - sm((T - 3.7) / 0.9);
    jetBeacon(g, w * 0.42, jetY(0.55), 1.2, T, vis * cl((1.4 - T) / 0.3), h.sc.rgb);
    const B = [];
    for (let i = 0; i < 7; i++) { const z = 0.3 + jetR(i, 21) * 0.5, x0 = w * (0.34 + i * 0.1) + (jetR(i, 22) - 0.5) * 30; B.push({ i, z, x0 }); }
    B.sort((a, b) => a.z - b.z);
    const bugAt = (b, front) => {
      if ((b.z >= 0.56) !== front) return;
      const s = jetS(b.z); let tb = Infinity; for (let k = 0; k < 40; k++) { const tt = 1 + k * 0.08, x = b.x0 - 18 * tt; if (ign(x) <= tt) { tb = tt; break; } }
      const burn = T > tb ? cl((T - tb) / 0.2) * die : 0, dead = T > tb + 0.7 ? T - tb - 0.7 : -1, x = b.x0 - 18 * Math.min(T, tb) - 4 * cl((T - tb) / 0.7);
      jetBug(g, x, jetY(b.z), s, -1, T * (burn ? 16 : 9) + b.i, { a: vis, col: burn ? '#0b0705' : jetCol(h, b.z), rim: burn ? null : jetRim(h, 0.55), dead, fling: [8, 18, (b.i % 2 ? 1 : -1) * Math.PI, 0.45], ph0: b.i, t: T, burn: burn * (dead >= 0 ? cl(1 - (T - tb - 0.7) / 2.2) : 1) });
    };
    g.save(); g.globalCompositeOperation = 'source-over';
    for (let k = 0; k < 16; k++) { // smoke rising off the fire
      const x = w * (0.22 + 0.8 * jetR(k, 31)), it = ign(x); if (!(T > it)) continue;
      const ph = ((T - it) * 0.45 + jetR(k, 32)) % 1, a = sm((T - it) / 0.6) * (1 - ph) * cl(ph / 0.15) * cl((P - 0.3 - T) / 0.8);
      jetPut(g, jetSpr('sK' + (k % 3)), x + ph * 40, jetY(0.5) - 40 - ph * 150, 50 + ph * 90, 50 + ph * 90, 0.7 * a);
    }
    g.restore();
    for (const b of B) bugAt(b, false);
    jetBurn(g, 0, w + 20, 0.44, 30, T, 3, ign, die);
    for (const c of C) jetBoom(g, c.x, c.y, T - c.tl, 34, 50 + c.z * 10, { life: 2.6, smoke: 4, sk: 'sK', lobes: 7, fd: 1.1, sparks: 8, chunks: 0, ring: 0.7, plume: 0, rise: 1.4 });
    for (const b of B) bugAt(b, true);
    jetBurn(g, 0, w + 20, 0.68, 34, T, 7, x => ign(x) + 0.06, die);
    for (const c of C) if (T > c.tr && T < c.tl) { const k = T - c.tr; jetBomb(g, c.x0 + c.vx * k, c.y0 + 0.5 * c.gv * k * k, k * 9, js, 'can', rim); }
    if (J.q > -0.05 && J.q < 1.05) jetFalcon(g, J.x, J.y, js, J.p, T, { rim, rgb: h.sc.rgb, load: gg => { for (let i = 0; i < 2; i++) if (T < C[i].tr) jetBomb(gg, -8 - i * 8, 11, 0, 1, 'can', rim); } });
  }

  /* ---- Heavy Bomb: one huge bomb, a blinding flash, a shock ring racing out, debris and bugs thrown high ---- */
  function jetHeavy(g, h, T) {
    const w = h.w, P = h.sc.P, vis = cl(T / 0.3) * cl((P - T) / 0.6), rim = jetRim(h, 0.8), js = 2.1, t0 = 0.3, t1 = 2.3;
    const path = tt => jetPass(tt, t0, t1, w, 46, 24, 14), J = path(T), tr = 0.98, Jr = path(tr), x0 = Jr.x, y0 = Jr.y + 9 * js, z = 0.5, yl = jetY(z), tf = 0.56, vx = J.sp * 0.55;
    const gv = 2 * (yl - y0) / (tf * tf), ti = tr + tf, cx = x0 + vx * tf, a = T - ti;
    jetBeacon(g, cx, yl, 1.25, T, vis * cl((ti - T) / 0.2), h.sc.rgb);
    const E = [{ x: cx, y: yl, z, t: ti, R: 70 }], B = [];
    for (let i = 0; i < 7; i++) { const zz = 0.2 + jetR(i, 41) * 0.7, xx = cx + (i - 3) * w * 0.11 + (jetR(i, 42) - 0.5) * 30 + 40, bx = tt => xx - 14 * tt; B.push({ i, z: zz, bx, big: i === 3, d: jetDoom(bx, T, zz, E, 3.6) }); }
    B.sort((p, q) => p.z - q.z);
    if (a > 0 && a < 2.4) { // the ground shock: a dust skirt racing outward
      const D = 30 + 520 * (1 - Math.exp(-a * 2.2)), al = cl(1 - a / 2.4);
      for (let k = 0; k < 10; k++) { const sd = k % 2 ? 1 : -1, d = D * (0.55 + 0.45 * jetR(k, 51)), sz = 30 + 30 * jetR(k, 52) + a * 30; jetPut(g, jetSpr('sDu' + (k % 3)), cx + sd * d, yl + 4 - sz * 0.2, sz * 2.2, sz, 0.55 * al); }
    }
    const drawBug = b => { const s = jetS(b.z) * (b.big ? 1.25 : 1), dead = b.d && T > b.d.t ? T - b.d.t : -1;
      jetBug(g, b.bx(dead >= 0 ? b.d.t : T), jetY(b.z), s, -1, T * 8 + b.i, { a: vis, big: b.big, col: jetCol(h, b.z), rim: jetRim(h, 0.55), dead, fling: dead >= 0 ? jetFling(b.d, b.i, 2.4) : null, ph0: b.i, t: T }); };
    for (const b of B) if (b.z < z) drawBug(b);
    jetBoom(g, cx, yl, a, 62, 77, { life: 3.6, smoke: 9, sa: 0.9, lobes: 9, fd: 1.5, sparks: 22, chunks: 16, ring: 1.6, plume: 1.8, rise: 1.6, litT: 2 });
    if (a > 0 && a < 1.1) { // rocks thrown out with smoke trails
      for (let k = 0; k < 7; k++) { const an = -Math.PI / 2 + (jetR(k, 61) - 0.5) * 2.2, v = 200 + jetR(k, 62) * 180;
        for (let j = 3; j >= 0; j--) { const tt = Math.max(0, a - j * 0.05), x = cx + Math.cos(an) * v * tt, y = yl - 20 + Math.sin(an) * v * tt + 260 * tt * tt;
          if (j) jetPut(g, jetSpr('sD' + (j % 3)), x, y, 8 + j * 5, 8 + j * 5, 0.5 * (1 - a / 1.1)); else { g.globalAlpha = 1 - a / 1.1; g.fillStyle = '#0d0907'; g.fillRect(x - 2.5, y - 2.5, 5, 5); } }
      }
      g.globalAlpha = 1;
    }
    if (a > 0 && a < 0.45) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.55 * (1 - a / 0.45); g.strokeStyle = '#fff2d8'; g.lineWidth = 2; const D = 60 + a * 900; g.beginPath(); g.ellipse(cx, yl, D, D * 0.17, 0, 0, TAU); g.stroke();
      g.globalAlpha = 0.18 * (1 - a / 0.45); g.beginPath(); g.arc(cx, yl, 40 + a * 520, Math.PI, 0); g.stroke(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    for (const b of B) if (b.z >= z) drawBug(b);
    if (T > tr && T < ti) { const k = T - tr; jetBomb(g, x0 + vx * k, y0 + 0.5 * gv * k * k, Math.atan2(gv * k, vx), js * 1.05, 'heavy', rim); }
    if (J.q > -0.05 && J.q < 1.05) jetFalcon(g, J.x, J.y, js, J.p, T, { rim, rgb: h.sc.rgb, load: T < tr ? gg => jetBomb(gg, 1, 9, 0, 1.05, 'heavy', rim) : null });
    if (a > 0) jetFlash(g, w, '255,236,200', a < 0.04 ? 0.9 : 0.9 * cl(1 - (a - 0.04) / 0.18) ** 2);
  }

  /* ---- Napalm Barrage: two Falcons lay a carpet of firebombs in two rows; the whole field goes up ---- */
  function jetNapalm2(g, h, T) {
    const w = h.w, P = h.sc.P, vis = cl(T / 0.3) * cl((P - T) / 0.6), rim = jetRim(h, 0.8);
    const pathA = tt => jetPass(tt, 0.3, 2.3, w, 62, 50, 10), pathB = tt => jetPass(tt, 0.48, 2.48, w, 30, 22, 6), JA = pathA(T), JB2 = pathB(T), F = [];
    for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) {
      const tr = (r ? 0.98 : 0.8) + i * 0.13, Jr = (r ? pathB : pathA)(tr), js = r ? 1.25 : 1.9, x0 = Jr.x - 6 * js, y0 = Jr.y + 10 * js, z = r ? 0.3 : 0.7, yl = jetY(z), vx = Jr.sp * 0.6;
      F.push({ r, tr, tl: tr + 0.45, x0, y0, vx, gv: 2 * (yl - y0) / 0.2025, x: x0 + vx * 0.45, y: yl, z, js });
    }
    const ign = (x, r) => { let m = Infinity; for (const f of F) if (f.r === r) { const d = Math.abs(x - f.x); if (d < 95) m = Math.min(m, f.tl + Math.max(0, d - 18) / 170); } return m; };
    const die = 1 - sm((T - 4) / 1);
    jetBeacon(g, w * 0.5, jetY(0.5), 1.2, T, vis * cl((1.3 - T) / 0.3), h.sc.rgb);
    const B = [];
    for (let i = 0; i < 8; i++) { const z = 0.2 + jetR(i, 71) * 0.62, x0 = w * (0.3 + i * 0.085) + (jetR(i, 72) - 0.5) * 24; B.push({ i, z, x0 }); }
    for (let k = 0; k < 14; k++) { // smoke
      const r = k % 2, x = w * (0.2 + 0.8 * jetR(k, 81)), it = ign(x, r); if (!(T > it)) continue;
      const ph = ((T - it) * 0.4 + jetR(k, 82)) % 1, a = sm((T - it) / 0.6) * (1 - ph) * cl(ph / 0.15) * cl((P - 0.3 - T) / 0.8);
      jetPut(g, jetSpr('sK' + (k % 3)), x + ph * 40, jetY(0.5) - 40 - ph * 140, 50 + ph * 90, 50 + ph * 90, 0.7 * a);
    }
    g.globalAlpha = 1;
    const bugAt = b => {
      const s = jetS(b.z), r = b.z < 0.5 ? 1 : 0; let tb = Infinity; for (let k = 0; k < 40; k++) { const tt = 1 + k * 0.08; if (ign(b.x0 - 16 * tt, r) <= tt) { tb = tt; break; } }
      const burn = T > tb ? cl((T - tb) / 0.2) * die : 0, dead = T > tb + 0.6 ? T - tb - 0.6 : -1;
      jetBug(g, b.x0 - 16 * Math.min(T, tb), jetY(b.z), s, -1, T * (burn ? 16 : 9) + b.i, { a: vis, col: burn ? '#0b0705' : jetCol(h, b.z), rim: burn ? null : jetRim(h, 0.55), dead, fling: [6, 16, (b.i % 2 ? 1 : -1) * Math.PI, 0.45], ph0: b.i, t: T, burn: burn * (dead >= 0 ? cl(1 - dead / 2.2) : 1) });
    };
    for (const b of B) if (b.z < 0.5) bugAt(b);
    jetBurn(g, 0, w + 20, 0.3, 28, T, 5, x => ign(x, 1), die);
    for (const f of F) if (f.r) jetBoom(g, f.x, f.y, T - f.tl, 24, 500 + f.tr * 10, { life: 2.2, smoke: 3, sk: 'sK', lobes: 5, fd: 0.9, sparks: 6, chunks: 0, ring: 0.6, plume: 0 });
    for (const b of B) if (b.z >= 0.5) bugAt(b);
    jetBurn(g, 0, w + 20, 0.7, 34, T, 9, x => ign(x, 0), die);
    for (const f of F) if (!f.r) jetBoom(g, f.x, f.y, T - f.tl, 34, 600 + f.tr * 10, { life: 2.2, smoke: 3, sk: 'sK', lobes: 6, fd: 1, sparks: 8, chunks: 0, ring: 0.6, plume: 0 });
    for (const f of F) if (T > f.tr && T < f.tl) { const k = T - f.tr; jetBomb(g, f.x0 + f.vx * k, f.y0 + 0.5 * f.gv * k * k, Math.atan2(f.gv * k, f.vx), f.js, 'fire', rim); }
    const load = (r) => gg => { for (const f of F) if (f.r === r && T < f.tr) jetBomb(gg, -6 - (f.tr * 7 % 3) * 4, 10, 0, 1, 'fire', rim); };
    if (JB2.q > -0.05 && JB2.q < 1.05) jetFalcon(g, JB2.x, JB2.y, 1.25, JB2.p, T + 0.3, { rim, rgb: h.sc.rgb, load: load(1) });
    if (JA.q > -0.05 && JA.q < 1.05) jetFalcon(g, JA.x, JA.y, 1.9, JA.p, T, { rim, rgb: h.sc.rgb, load: load(0) });
  }

  const JET_SCN = { strafe: jetStrafe, cluster: jetCluster, napalm: jetNapalm, heavy: jetHeavy, napalm2: jetNapalm2 };
  SC.jet = (g, h, t, u) => { (JET_SCN[h.spec.id] || jetCluster)(g, h, u * h.sc.P, u); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
  SC.jet.meta = id => ({ strafe: { pal: 'dusk', P: 4.4, hero: 0.29 }, cluster: { pal: 'amber', P: 4.6, hero: 0.345 }, napalm: { pal: 'dusk', P: 5, hero: 0.36 },
    heavy: { pal: 'cold', P: 4.8, hero: 0.37 }, napalm2: { pal: 'night', P: 5.4, hero: 0.305 } })[id] || { pal: 'dusk', P: 4.6, hero: 0.35 };
  /* ---- orbital strikes: the shared timing is one loop T (seconds) per scene; shells come in from orbit, high and to the right ---- */
  const orbVis = (T, P) => cl(T / 0.3) * cl((P - T) / 0.6);
  function orbIncoming(g, x, y, T, t, D, s, col, ang, L) { // a shell landing at (x, y) at time t: in flight for D seconds, its trail lingers 0.2 s after
    const k = (t - T) / D; ang = ang == null ? Math.PI / 2 + 0.3 : ang; L = L || 360;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    if (k > 0 && k <= 1) jetShell(g, x - dx * L * k, y - dy * L * k, ang, Math.min(170 * s, L * (1 - k) + 40), s, col);
    else if (k <= 0 && k > -0.2 / D) { const a = 1 + k * D / 0.2; g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(x - dx * 200, y - dy * 200, x, y); gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(1, `rgba(255,240,220,${0.8 * a})`);
      g.strokeStyle = gr; g.lineWidth = 3 * s * a; g.beginPath(); g.moveTo(x - dx * 200, y - dy * 200); g.lineTo(x, y); g.stroke(); g.globalCompositeOperation = 'source-over'; }
  }
  function orbBugs(n, seed, xa, xb, za, zb, sp) { // a seeded troop walking left: { i, z, x0, sp }
    const B = []; for (let i = 0; i < n; i++) B.push({ i, z: za + jetR(i, seed) * (zb - za), x0: xa + (xb - xa) * (i + jetR(i, seed + 1) * 0.8) / n, sp: sp * (0.8 + 0.4 * jetR(i, seed + 2)) });
    return B.sort((a, b) => a.z - b.z);
  }
  /* draws a troop against a list of blasts {x, z, t, R}: walking until the first blast in reach, then flung */
  function orbTroop(g, h, T, vis, B, E, reach, k, filt) {
    for (const b of B) {
      if (filt && !filt(b)) continue;
      const bx = tt => b.x0 - b.sp * tt, d = b.d !== undefined ? b.d : (b.d = jetDoom(bx, T, b.z, E, reach)), dead = d && T > d.t ? T - d.t : -1, s = jetS(b.z) * (b.big ? 1.3 : 1);
      jetBug(g, bx(dead >= 0 ? d.t : T), jetY(b.z), s, -1, T * 9 + b.i, { a: vis, big: b.big, col: jetCol(h, b.z), rim: jetRim(h, 0.55), dead, fling: dead >= 0 ? jetFling(d, b.i, k) : null, ph0: b.i, t: T });
    }
  }

  /* ---- Precision Strike: a red beacon, one shell from orbit and a sharp, narrow impact that breaks the brute ---- */
  function orbPrecision(g, h, T) {
    const w = h.w, P = h.sc.P, vis = orbVis(T, P), rgb = h.sc.rgb, cx = w * 0.53, z = 0.56, y = jetY(z), ti = 1.62, a = T - ti;
    jetBeacon(g, cx - 14, y + 2, 1.3, T, vis * cl((ti + 0.05 - T) / 0.1), rgb);
    if (T > 0.5 && a < 0) { const k = cl((T - 0.5) / 0.9); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.25 + 0.35 * k * (0.6 + 0.4 * Math.sin(T * 40)); g.strokeStyle = `rgb(${rgb})`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(cx + 105, y - 340); g.lineTo(cx, y); g.stroke(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    const E = [{ x: cx, z, t: ti, R: 36 }], B = orbBugs(4, 3, w * 0.4, w * 0.92, 0.3, 0.8, 14); B[2].big = true; B[2].z = z + 0.02; B[2].x0 = cx + 40; B.sort((p, q) => p.z - q.z);
    orbTroop(g, h, T, vis, B, E, 3, 1.8, b => b.z < z);
    if (a > 0 && a < 0.45) { const k = 1 - a / 0.45; g.globalCompositeOperation = 'lighter'; // the light column that marks the hit
      const gr = g.createLinearGradient(cx - 14, 0, cx + 14, 0); gr.addColorStop(0, 'rgba(255,120,80,0)'); gr.addColorStop(0.5, `rgba(255,245,230,${k})`); gr.addColorStop(1, 'rgba(255,120,80,0)');
      g.fillStyle = gr; g.fillRect(cx - 14 * (0.4 + k * 0.6), 0, 28 * (0.4 + k * 0.6), y); g.globalCompositeOperation = 'source-over'; }
    jetBoom(g, cx, y, a, 36, 17, { life: 3, smoke: 6, lobes: 6, fd: 0.7, sparks: 18, chunks: 12, ring: 1.5, plume: 2.6, litT: 1.4 });
    orbTroop(g, h, T, vis, B, E, 3, 1.8, b => b.z >= z);
    orbIncoming(g, cx, y, T, ti, 0.34, 1.4, '255,190,120', Math.PI / 2 + 0.3, 380);
    if (a > 0) jetFlash(g, w, '255,230,200', 0.4 * cl(1 - a / 0.12) ** 2);
  }

  /* ---- Orbital Barrage: shells rain down over a wide area for seconds ---- */
  function orbBarrage(g, h, T) {
    const w = h.w, P = h.sc.P, vis = orbVis(T, P), rgb = h.sc.rgb, cx = w * 0.55, E = [];
    for (let i = 0; i < 22; i++) { const z = 0.08 + jetR(i, 91) * 0.86; E.push({ x: w * (0.1 + jetR(i, 92) * 0.86), z, y: jetY(z), t: 1.05 + i * 0.165 + jetR(i, 93) * 0.1, R: 15 + 17 * z }); }
    jetBeacon(g, cx, jetY(0.5), 1.2, T, vis * cl((1.6 - T) / 0.4), rgb);
    const dz = cl(T / 0.4) * cl((4.6 - T) / 0.5) * vis; // the danger area
    if (dz > 0) { g.save(); g.setLineDash([7, 6]); g.lineDashOffset = -T * 14; g.strokeStyle = `rgba(${rgb},${0.55 * dz})`; g.lineWidth = 1.1; g.beginPath(); g.ellipse(cx, jetY(0.5), w * 0.4, 26, 0, 0, TAU); g.stroke(); g.restore(); }
    const B = orbBugs(10, 101, w * 0.18, w * 1.02, 0.1, 0.9, 16);
    const items = B.map(b => ({ z: b.z, b })).concat(E.map((e, i) => ({ z: e.z, e, i }))).sort((p, q) => p.z - q.z);
    for (const it of items) {
      if (it.e) jetBoom(g, it.e.x, it.e.y, T - it.e.t, it.e.R, 140 + it.i, { life: 2.6, smoke: 4, sa: 0.7, lobes: 5, fd: 0.8, sparks: 9, chunks: 6, ring: 1, plume: 1.5 });
      else orbTroop(g, h, T, vis, [it.b], E, 2.4, 1.6);
    }
    for (const e of E) orbIncoming(g, e.x, e.y, T, e.t, 0.36, 0.7 + e.z * 0.7, '255,190,120');
  }

  /* ---- Orbital Laser: a beam from orbit sweeps across, leaving a molten scar and burning bugs ---- */
  function orbBeam(g, x0, y0, x1, y1, k, T) {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L, fl = 0.9 + 0.1 * Math.sin(T * 53);
    g.globalCompositeOperation = 'lighter';
    for (const [wd, c, al] of [[30, '255,50,30', 0.4], [11, '255,100,60', 0.85], [3.4, '255,246,236', 1]]) {
      const ww = wd * fl, gr = g.createLinearGradient(x1 + nx * ww, y1 + ny * ww, x1 - nx * ww, y1 - ny * ww); gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(0.5, `rgba(${c},${al * k})`); gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr; g.beginPath(); g.moveTo(x0 + nx * ww, y0 + ny * ww); g.lineTo(x1 + nx * ww, y1 + ny * ww); g.lineTo(x1 - nx * ww, y1 - ny * ww); g.lineTo(x0 - nx * ww, y0 - ny * ww); g.closePath(); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }
  function orbLaser(g, h, T) {
    const w = h.w, P = h.sc.P, vis = orbVis(T, P), rgb = h.sc.rgb, on = 1.05, offT = 4.9;
    const gp = tt => { const q = sm((tt - on) / (offT - on)); const z = 0.5 + 0.26 * Math.sin((tt - on) * 1.5); return { x: w * (0.16 + 0.72 * q) + 16 * Math.sin(tt * 2.3), z, y: jetY(z) }; };
    const k = cl((T - on) / 0.12) * cl((offT - T) / 0.3);
    jetBeacon(g, gp(on).x, gp(on).y, 1.2, T, vis * cl((on + 0.3 - T) / 0.3), rgb);
    const tEnd = Math.min(T, offT); let prev = null;
    g.lineCap = 'round';
    if (T > on) for (let tt = on; tt <= tEnd + 1e-6; tt += 0.04) { // the scar: char first, then the hot glow by age
      const p = gp(tt); if (prev) { const s = jetS(p.z), age = T - tt, ht = Math.exp(-age * 1.1);
        g.globalAlpha = 0.6 * vis; g.strokeStyle = '#0a0604'; g.lineWidth = 7 * s; g.beginPath(); g.moveTo(prev.x, prev.y); g.lineTo(p.x, p.y); g.stroke();
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = cl(ht * 1.1) * vis; g.strokeStyle = `rgb(255,${Math.round(70 + 180 * ht)},${Math.round(30 + 200 * ht * ht)})`; g.lineWidth = (1.5 + 3 * ht) * s; g.beginPath(); g.moveTo(prev.x, prev.y); g.lineTo(p.x, p.y); g.stroke(); g.globalCompositeOperation = 'source-over'; }
      prev = p;
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 12; i++) { // smoke rising from the scar
      const tt = on + ((i + 0.5) / 12) * (offT - on), age = T - tt; if (age < 0) continue; const p = gp(tt), ph = age * 0.5;
      jetPut(g, jetSpr('sD' + (i % 3)), p.x + ph * 20, p.y - 20 - ph * 70, 30 + ph * 50, 30 + ph * 50, 0.6 * cl(age / 0.3) * cl(1 - ph / 1.4) * vis);
    }
    g.globalAlpha = 1;
    const B = orbBugs(8, 111, w * 0.2, w * 1, 0.25, 0.78, 12);
    for (const b of B) { // a bug dies when the beam passes over it
      if (b.dt === undefined) { b.dt = Infinity; for (let tt = on; tt < offT; tt += 0.03) { const p = gp(tt); if (Math.abs(p.x - (b.x0 - b.sp * tt)) < 14 * jetS(b.z) && Math.abs(p.z - b.z) < 0.16) { b.dt = tt; break; } } }
      const s = jetS(b.z), dead = T > b.dt + 0.25 ? T - b.dt - 0.25 : -1, burn = T > b.dt ? cl(1 - (T - b.dt - 0.25) / 2.5) : 0;
      jetBug(g, b.x0 - b.sp * Math.min(T, b.dt), jetY(b.z), s, -1, T * (burn ? 18 : 9) + b.i, { a: vis, col: burn ? '#0b0705' : jetCol(h, b.z), rim: burn ? null : jetRim(h, 0.55), dead, fling: [10, 40, (b.i % 2 ? 1 : -1) * Math.PI, 0.5], ph0: b.i, t: T, burn });
    }
    if (k > 0) {
      const p = gp(T), s = jetS(p.z), tx = p.x * 0.75 + w * 0.2, ty = -20;
      orbBeam(g, tx, ty, p.x, p.y - 2, k, T);
      g.globalCompositeOperation = 'lighter';
      jetPut(g, jetGlow('255,120,60'), p.x, p.y, 150 * s, 40 * s, 0.9 * k); jetPut(g, jetGlow('255,240,220'), p.x, p.y - 3, 46 * s, 22 * s, k);
      for (let i = 0; i < 4; i++) jetPut(g, jetSpr('fH' + (i % 3)), p.x + Math.sin(T * 17 + i * 2) * 6 * s, p.y - 8 * s - i * 5 * s, (20 - i * 3) * s, (24 - i * 3) * s, k * (0.9 - i * 0.15));
      jetPut(g, jetGlow('255,200,170'), tx, 0, 80, 60, 0.6 * k);
      g.strokeStyle = '#ffd98a'; g.lineCap = 'round'; g.lineWidth = 1.1;
      for (let i = 0; i < 14; i++) { const ph = (T * 2.6 + jetR(i, 121)) % 1, an = -Math.PI / 2 + (jetR(i, 122) - 0.5) * 2.6, v = (90 + jetR(i, 123) * 120) * s * 0.6, tt = ph * 0.5;
        const x1 = p.x + Math.cos(an) * v * tt, y1 = p.y + Math.sin(an) * v * tt + 300 * tt * tt, x0 = p.x + Math.cos(an) * v * (tt - 0.04), y0 = p.y + Math.sin(an) * v * (tt - 0.04) + 300 * (tt - 0.04) ** 2;
        if (tt < 0.04) continue; g.globalAlpha = (1 - ph) * k; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
  }

  /* ---- Gas Strike: a shell bursts and a toxic green cloud rolls over the bugs, which stagger and drop ---- */
  function orbGas(g, h, T) {
    const w = h.w, P = h.sc.P, vis = orbVis(T, P), rgb = h.sc.rgb, cx = w * 0.52, cz = 0.5, cy = jetY(cz), ti = 1.05, a = T - ti;
    const Rc = a > 0 ? 300 * (1 - Math.exp(-a * 0.75)) : 0, fade = cl((5.1 - T) / 0.9) * vis, N = 26;
    jetBeacon(g, cx, cy, 1.2, T, vis * cl((ti + 0.1 - T) / 0.2), rgb);
    const puff = (i, front) => {
      const zz = 0.1 + jetR(i, 131) * 0.85; if ((zz >= 0.55) !== front) return;
      const dir = jetR(i, 132) < 0.5 ? -1 : 1, d = Math.pow(jetR(i, 133), 0.7), s = jetS(zz), sz = (26 + 22 * jetR(i, 134)) * (0.35 + 0.65 * (1 - Math.exp(-a * 1.1))) * (0.6 + s * 0.4);
      const x = cx + dir * d * Rc * 1.1 + Math.sin(T * 0.7 + i) * 8, y = jetY(zz) - sz * 0.45 - jetR(i, 135) * 30 * (1 - Math.exp(-a * 0.6)) + Math.cos(T * 0.9 + i) * 3;
      jetPut(g, jetSpr('sGas' + (i % 3)), x, y, sz * 2.3, sz * 1.9, (front ? 0.48 : 0.62) * cl(a / 0.3) * fade);
    };
    if (a > 0) { for (let i = 0; i < N; i++) puff(i, false); g.globalCompositeOperation = 'lighter'; jetPut(g, jetGlow('140,255,90'), cx, cy - 20, Rc * 2.6, 110, 0.22 * fade * cl(a / 0.4)); g.globalCompositeOperation = 'source-over'; }
    const B = orbBugs(7, 141, w * 0.28, w * 1.02, 0.25, 0.85, 20);
    for (const b of B) {
      if (b.tg === undefined) { b.tg = Infinity; for (let tt = ti; tt < P; tt += 0.05) { const r = 300 * (1 - Math.exp(-(tt - ti) * 0.75)) * 0.95; if (Math.abs(b.x0 - b.sp * tt - cx) < r) { b.tg = tt; break; } } }
      const s = jetS(b.z), ing = T > b.tg, slow = ing ? Math.min(T - b.tg, 1.3) : 0, x = b.x0 - b.sp * (Math.min(T, b.tg) + slow * 0.3), dead = T > b.tg + 1.3 ? T - b.tg - 1.3 : -1;
      jetBug(g, x, jetY(b.z), s, -1, ing ? b.tg * 9 + Math.sin(T * 6 + b.i) * 1.2 : T * 9 + b.i, { a: vis, col: ing ? jetMix('#101a08', '#2a3a14', 0.3) : jetCol(h, b.z), rim: ing ? 'rgba(170,255,110,.45)' : jetRim(h, 0.55), eye: 'rgba(190,255,120,1)', dead, fling: [0, 6, (b.i % 2 ? 1 : -1) * Math.PI * 0.55, 0.5], ph0: b.i, char: '#0e1508', t: T });
    }
    if (a > 0) for (let i = 0; i < N; i++) puff(i, true);
    if (a > 0 && a < 0.6) { jetBoom(g, cx, cy, a, 12, 5, { life: 0.6, smoke: 0, lobes: 3, fd: 0.3, sparks: 6, chunks: 4, ring: 1.2, plume: 1 }); }
    orbIncoming(g, cx, cy, T, ti, 0.34, 1.2, '200,255,150');
    g.globalAlpha = 1;
  }

  /* ---- Stun Field: a shell plants an emitter, an electric dome snaps open and freezes every bug in it, arcs crackling ---- */
  function orbArc(g, x0, y0, x1, y1, seed, jag, a) {
    const r = rng(seed); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
    const pts = [x0, y0]; for (let i = 1; i < 8; i++) { const q = i / 8; pts.push(x0 + (x1 - x0) * q + (r() - 0.5) * jag, y0 + (y1 - y0) * q + (r() - 0.5) * jag); } pts.push(x1, y1);
    for (const [lw, c] of [[5, `rgba(90,170,255,${0.22 * a})`], [2.2, `rgba(150,215,255,${0.6 * a})`], [0.9, `rgba(255,255,255,${a})`]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.stroke(); }
    g.globalCompositeOperation = 'source-over';
  }
  function orbStun(g, h, T) {
    const w = h.w, P = h.sc.P, vis = orbVis(T, P), rgb = h.sc.rgb, cx = w * 0.5, cz = 0.5, cy = jetY(cz), ti = 1.05, a = T - ti;
    const up = a > 0 ? 1 - Math.exp(-a * 9) : 0, fade = cl((4.2 - T) / 0.5), Rf = 175 * up, on = up * fade * vis, tick = Math.floor(T * 15);
    jetBeacon(g, cx, cy, 1.2, T, vis * cl((ti + 0.05 - T) / 0.15), rgb);
    const B = orbBugs(6, 151, w * 0.16, w * 0.9, 0.22, 0.86, 18), inF = b => a > 0 && Math.abs(b.x0 - b.sp * ti - cx) < 175 * 1.05;
    if (on > 0) { // the dome: a bright rim and faint fill, a ring on the ground
      g.globalCompositeOperation = 'lighter';
      const gr = g.createRadialGradient(cx, cy, Rf * 0.55, cx, cy, Rf); gr.addColorStop(0, 'rgba(110,190,255,0)'); gr.addColorStop(0.85, `rgba(110,190,255,${0.16 * on})`); gr.addColorStop(1, `rgba(200,240,255,${0.55 * on})`);
      g.fillStyle = gr; g.save(); g.translate(0, cy); g.scale(1, 0.62); g.beginPath(); g.arc(cx, 0, Rf, Math.PI, 0); g.fill(); g.restore();
      g.strokeStyle = `rgba(170,225,255,${0.8 * on})`; g.lineWidth = 1.4; g.beginPath(); g.ellipse(cx, cy, Rf, Rf * 0.2, 0, 0, TAU); g.stroke();
      jetPut(g, jetGlow('110,190,255'), cx, cy, Rf * 2.4, Rf * 0.5, 0.45 * on);
      g.globalCompositeOperation = 'source-over';
    }
    for (const b of B) {
      const s = jetS(b.z), fr = inF(b), x = b.x0 - b.sp * (fr ? ti : T), y = jetY(b.z), j = fr && on > 0 ? (jetR(tick, b.i) - 0.5) * 1.2 : 0;
      jetBug(g, x + j, y, s, -1, fr ? b.i * 1.7 : T * 9 + b.i, { a: vis, col: fr ? '#0f1c28' : jetCol(h, b.z), rim: fr ? `rgba(160,225,255,${0.3 + 0.6 * on})` : jetRim(h, 0.55), eye: fr ? 'rgba(200,240,255,1)' : null, t: T });
      if (fr && on > 0) { g.globalCompositeOperation = 'lighter'; jetPut(g, jetGlow('120,200,255'), x, y - 9 * s, 40 * s, 28 * s, 0.4 * on * (0.6 + 0.4 * Math.sin(T * 23 + b.i))); g.globalCompositeOperation = 'source-over'; }
    }
    g.globalAlpha = 1;
    if (on > 0) {
      const F = B.filter(inF);
      for (let i = 0; i < F.length; i++) { const b = F[i], s = jetS(b.z), x = b.x0 - b.sp * ti, y = jetY(b.z) - 10 * s;
        if (jetR(tick, i + 7) < 0.7) orbArc(g, cx, cy - 16, x, y, tick * 31 + i, 18, on);
        if (i && jetR(tick, i + 17) < 0.35) { const c = F[i - 1], cs = jetS(c.z); orbArc(g, x, y, c.x0 - c.sp * ti, jetY(c.z) - 10 * cs, tick * 17 + i, 14, on * 0.8); } }
      for (let i = 0; i < 3; i++) if (jetR(tick, 40 + i) < 0.6) { const a0 = Math.PI * (0.1 + jetR(tick, 50 + i) * 0.8), a1 = a0 + 0.35; orbArc(g, cx - Math.cos(a0) * Rf, cy - Math.sin(a0) * Rf * 0.62, cx - Math.cos(a1) * Rf, cy - Math.sin(a1) * Rf * 0.62, tick * 7 + i, 10, on * 0.7); }
      g.globalCompositeOperation = 'lighter'; jetPut(g, jetGlow('210,240,255'), cx, cy - 16, 30, 30, on * (0.7 + 0.3 * Math.sin(T * 31))); g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#1a2129'; g.globalAlpha = vis; g.fillRect(cx - 3, cy - 16, 6, 16); g.globalAlpha = 1;
    }
    if (a > 0 && a < 0.6) jetBoom(g, cx, cy, a, 22, 9, { cold: true, life: 0.8, smoke: 0, lobes: 4, fd: 0.4, sparks: 12, chunks: 5, ring: 2, plume: 0.8 });
    orbIncoming(g, cx, cy, T, ti, 0.32, 1.2, '150,210,255');
    if (a > 0) jetFlash(g, w, '170,215,255', a < 0.05 ? 0.4 : 0.4 * cl(1 - (a - 0.05) / 0.3));
  }

  /* ---- Orbital Lance: a lock on the biggest armoured bug, then one thin super-heavy rail shot spears straight through it ---- */
  function orbBeast(g, x, y, s, ph, dn, rim) { // a heavy armoured bug in side view, facing left; dn 0..1 = collapsed
    g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
    const legs = [[-26, -50, 0], [-8, -22, 2.1], [16, 10, 4.2], [34, 52, 1.0]];
    for (let pass = 0; pass < 2; pass++) for (const [hx, fx, p0] of legs) {
      const a = ph + p0 + (pass ? 0 : Math.PI), lift = Math.max(0, Math.sin(a)) * 7 * (1 - dn), sw = Math.cos(a) * 9 * (1 - dn), side = hx < 4 ? -1 : 1;
      const hipY = -36 + dn * 18, footX = fx + sw + dn * side * 14 + (pass ? 0 : 5), footY = -lift + (pass ? 0 : -3), kx = (hx + footX) / 2 + side * 12, ky = -58 + dn * 30 + lift * 0.4;
      g.strokeStyle = pass ? '#150e0a' : '#0b0706'; g.lineWidth = pass ? 7 : 5.5; g.beginPath(); g.moveTo(hx, hipY); g.lineTo(kx, ky); g.stroke();
      g.lineWidth = pass ? 4.5 : 3.6; g.beginPath(); g.moveTo(kx, ky); g.lineTo(footX, footY); g.stroke();
      if (pass && rim) { g.strokeStyle = rim; g.lineWidth = 0.8; g.beginPath(); g.moveTo(hx, hipY - 3); g.lineTo(kx, ky - 3); g.stroke(); }
    }
    g.translate(0, dn * 18); g.rotate(dn * 0.1);
    g.fillStyle = '#150e0b'; g.beginPath(); g.ellipse(32, -44, 34, 25, -0.12, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-6, -47, 29, 22, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(-38, -38, 16, 13, 0.3, 0, TAU); g.fill();
    g.fillStyle = '#2c2119'; // armour plates over the back
    for (let i = 0; i < 5; i++) { const px = -26 + i * 17, py = -64 + Math.abs(i - 1.5) * 3.2; g.beginPath(); g.ellipse(px, py + 8, 13, 9, -0.25 + i * 0.08, Math.PI * 1.05, Math.PI * 2.05); g.closePath(); g.fill(); }
    g.fillStyle = '#3a2d23'; g.beginPath(); g.moveTo(-26, -60); g.quadraticCurveTo(-48, -60, -56, -40); g.lineTo(-52, -26); g.quadraticCurveTo(-44, -44, -24, -48); g.closePath(); g.fill(); // the head shield
    g.fillStyle = '#0d0907'; for (let i = 0; i < 4; i++) { const px = -18 + i * 18; g.beginPath(); g.moveTo(px - 4, -66 + Math.abs(i - 1.5) * 3); g.lineTo(px + 1, -80 + Math.abs(i - 1.5) * 4); g.lineTo(px + 4, -65 + Math.abs(i - 1.5) * 3); g.fill(); }
    g.strokeStyle = '#0d0907'; g.lineWidth = 3; g.beginPath(); g.moveTo(-50, -30); g.quadraticCurveTo(-62, -28, -60, -18); g.moveTo(-46, -26); g.quadraticCurveTo(-56, -20, -50, -12); g.stroke();
    if (rim) { g.strokeStyle = rim; g.lineWidth = 1.1; g.beginPath(); g.moveTo(-54, -42); g.quadraticCurveTo(-48, -60, -26, -60); g.stroke();
      for (let i = 0; i < 5; i++) { const px = -26 + i * 17, py = -64 + Math.abs(i - 1.5) * 3.2; g.beginPath(); g.ellipse(px, py + 8, 13, 9, -0.25 + i * 0.08, Math.PI * 1.15, Math.PI * 1.75); g.stroke(); }
      g.beginPath(); g.ellipse(32, -44, 34, 25, -0.12, Math.PI * 1.3, Math.PI * 1.95); g.stroke(); }
    g.globalCompositeOperation = 'lighter';
    jetPut(g, jetGlow('255,150,60'), -47, -38, 8, 8, 1 - dn); jetPut(g, jetGlow('140,255,120'), 58, -40, 16, 22, (0.4 + 0.2 * Math.sin(ph * 2)) * (1 - dn));
    g.restore();
  }
  function orbLance(g, h, T) {
    const w = h.w, P = h.sc.P, vis = orbVis(T, P), rgb = h.sc.rgb, ts = 1.95, a = T - ts, rim = jetRim(h, 0.7);
    const bs = 1.05, walk = Math.min(T, ts) * 10, bx = w * 0.66 - walk, by = jetY(0.72), hx = bx + 4 * bs, hy = by - 74 * bs, dn = a > 0 ? sm((a - 0.1) / 0.6) : 0;
    const B = orbBugs(4, 161, w * 0.2, w * 1, 0.2, 0.55, 18);
    orbTroop(g, h, T, vis, B, [{ x: hx, z: 0.72, t: ts, R: 60 }], 3, 2.4);
    if (a > -1.6 && a < 0) { const k = sm((a + 1.6) / 1.2), sz = 120 - 66 * k, bl = a > -0.4 ? (Math.sin(T * 40) > 0 ? 1 : 0.3) : 1; // lock-on brackets
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rgb},${(0.4 + 0.6 * k) * bl * vis})`; g.lineWidth = 1.4; const cy = by - 40 * bs, cx2 = bx - 4;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.moveTo(cx2 + sx * sz, cy + sy * sz * 0.6 - sy * 12); g.lineTo(cx2 + sx * sz, cy + sy * sz * 0.6); g.lineTo(cx2 + sx * sz - sx * 16, cy + sy * sz * 0.6); g.stroke(); }
      g.globalAlpha = 0.25 + 0.4 * k; g.lineWidth = 0.7; g.beginPath(); g.moveTo(hx, 0); g.lineTo(hx, hy); g.stroke(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      jetBeacon(g, hx, hy + 6, 1, T, vis * k, rgb); }
    orbBeast(g, bx, by, bs, walk * 0.12, dn, rim);
    if (a > 0 && a < 3) { // the wound: a glowing hole and smoke
      g.globalCompositeOperation = 'lighter'; jetPut(g, jetGlow('255,200,120'), hx, hy + 6 + dn * 18, 30, 22, cl(1 - a / 2.5)); g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 5; i++) { const ph = (a * 0.6 + i / 5) % 1; jetPut(g, jetSpr('sD' + (i % 3)), hx + ph * 26, hy + dn * 18 - ph * 90, 18 + ph * 40, 18 + ph * 40, 0.6 * (1 - ph) * cl(a / 0.3) * cl((P - 0.4 - T) / 0.6)); }
      g.globalAlpha = 1;
    }
    jetBoom(g, hx, by, a, 30, 23, { cold: true, life: 2.6, smoke: 6, sk: 'sD', lobes: 4, fd: 0.4, sparks: 20, chunks: 12, ring: 2, plume: 3.4, litT: 1 });
    if (a > 0 && a < 1.4) { // armour shards
      for (let i = 0; i < 10; i++) { const an = -Math.PI / 2 + (jetR(i, 171) - 0.5) * 2.4, v = 140 + jetR(i, 172) * 160, tt = a, x = hx + Math.cos(an) * v * tt, y = hy + 10 + Math.sin(an) * v * tt + 240 * tt * tt;
        if (y > by + 4) continue; g.save(); g.translate(x, y); g.rotate(tt * (6 + i)); g.globalAlpha = cl(1 - a / 1.4); g.fillStyle = '#3a2d23'; g.beginPath(); g.moveTo(-5, -3); g.lineTo(6, -1); g.lineTo(1, 4); g.closePath(); g.fill(); g.strokeStyle = rim; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-5, -3); g.lineTo(6, -1); g.stroke(); g.restore(); }
      g.globalAlpha = 1;
    }
    if (a > -0.02 && a < 0.5) { const k = a < 0.05 ? 1 : 1 - (a - 0.05) / 0.45; // the lance itself, then the sky punched open where it came through
      g.globalCompositeOperation = 'lighter';
      for (const [wd, c, al] of [[14, '110,180,255', 0.35], [4, '180,225,255', 0.9], [1, '255,255,255', 1]]) { const gr = g.createLinearGradient(hx - wd, 0, hx + wd, 0); gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(0.5, `rgba(${c},${al * k})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(hx - wd, -2, wd * 2, by + 2); }
      g.fillStyle = `rgba(255,255,255,${k})`; g.fillRect(hx - 0.6, -2, 1.2, by + 2);
      jetPut(g, jetGlow('200,230,255'), hx, hy + 10, 60 * k + 20, 50 * k + 20, 0.8 * k); jetPut(g, jetGlow('255,255,255'), hx, hy + 10, 20, 20, k);
      g.strokeStyle = `rgba(210,235,255,${0.7 * k})`; g.lineWidth = 1.6; const rr = 20 + a * 260; g.beginPath(); g.ellipse(hx, 18, rr, rr * 0.18, 0, 0, TAU); g.stroke(); g.beginPath(); g.ellipse(hx, by, rr * 1.4, rr * 0.26, 0, 0, TAU); g.stroke();
      g.globalCompositeOperation = 'source-over';
    }
    if (a > 0) jetFlash(g, w, '190,220,255', 0.35 * cl(1 - a / 0.1) ** 2);
  }

  /* ---- Creeping Barrage: rows of shells walk forward from the trooper, one row after another ---- */
  function orbCreep(g, h, T) {
    const w = h.w, P = h.sc.P, vis = orbVis(T, P), rgb = h.sc.rgb, E = [], rows = 8;
    for (let r = 0; r < rows; r++) for (let j = 0; j < 3; j++) { const i = r * 3 + j, z = [0.18, 0.5, 0.82][j] + (jetR(i, 181) - 0.5) * 0.1;
      E.push({ x: w * (0.27 + r * 0.095) + (jetR(i, 182) - 0.5) * 22 + (j - 1) * 8, z, y: jetY(z), t: 1 + r * 0.42 + jetR(i, 183) * 0.05, R: 15 + 19 * z }); }
    jetBeacon(g, w * 0.27, jetY(0.5), 1.2, T, vis * cl((1.2 - T) / 0.3), rgb);
    const lane = cl(T / 0.4) * cl((4.4 - T) / 0.5) * vis; // the lane the barrage walks, ahead of the last row
    if (lane > 0) { const fr = cl((T - 1) / 0.55), x0 = w * 0.24 + w * 0.095 * Math.max(0, Math.min(rows, (T - 0.6) / 0.42)); g.globalCompositeOperation = 'lighter';
      for (let c = 0; c < 4; c++) { const x = Math.min(w * 0.98, x0 + w * 0.03 + c * 20) - 0, al = lane * (0.55 - c * 0.12) * (0.6 + 0.4 * Math.sin(T * 8 - c)); g.strokeStyle = `rgba(${rgb},${al})`; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 6, jetY(0.25)); g.lineTo(x + 2, jetY(0.5)); g.lineTo(x - 6, jetY(0.75)); g.stroke(); }
      g.globalCompositeOperation = 'source-over'; }
    const B = orbBugs(11, 191, w * 0.32, w * 1.05, 0.1, 0.9, 20);
    const items = B.map(b => ({ z: b.z, b })).concat(E.map((e, i) => ({ z: e.z, e, i }))).sort((p, q) => p.z - q.z);
    for (const it of items) {
      if (it.e) jetBoom(g, it.e.x, it.e.y, T - it.e.t, it.e.R, 200 + it.i, { life: 3, smoke: 4, sk: 'sDu', sa: 0.6, lobes: 6, fd: 0.9, sparks: 9, chunks: 5, ring: 1, plume: 1.6 });
      else orbTroop(g, h, T, vis, [it.b], E, 2.4, 1.5);
    }
    for (const e of E) orbIncoming(g, e.x, e.y, T, e.t, 0.34, 0.7 + e.z * 0.7, '255,190,120');
    solStill(g, w * 0.08, jetY(0.98), 1.7, -0.12, jetRim(h, 0.75));
  }

  /* ---- Orbital Veil: smoke shells land in a line and raise a wall that swallows the advancing bugs ---- */
  function orbVeil(g, h, T) {
    const w = h.w, P = h.sc.P, vis = orbVis(T, P), rgb = h.sc.rgb, zw = 0.42, yw = jetY(zw), S = [];
    for (let i = 0; i < 5; i++) S.push({ x: w * (0.3 + i * 0.165), t: 1 + i * 0.13 });
    const fade = cl((5.6 - T) / 0.9) * vis;
    jetBeacon(g, w * 0.62, yw, 1.1, T, vis * cl((1.3 - T) / 0.3), rgb);
    const B = orbBugs(7, 201, w * 0.42, w * 1.05, 0.02, 0.3, 14);
    for (const b of B) { const s = jetS(b.z), x = b.x0 - b.sp * T; jetBug(g, x, jetY(b.z), s, -1, T * 9 + b.i, { a: vis, col: jetCol(h, b.z), rim: jetRim(h, 0.55), t: T }); }
    for (const sh of S) { const a = T - sh.t; if (a > 0 && a < 0.7) jetBoom(g, sh.x, yw, a, 12, sh.x | 0, { life: 0.7, smoke: 0, lobes: 2, fd: 0.25, sparks: 6, chunks: 3, ring: 1, plume: 0.8 }); }
    softBegin(g);
    for (let layer = 0; layer < 2; layer++) for (const [si, sh] of S.entries()) { // the wall: puffs stacked up and spreading sideways
      const a = T - sh.t; if (a <= 0) continue;
      const grow = 1 - Math.exp(-a * 1.3), Hh = 120 * grow, n = 11;
      for (let j = 0; j < n; j++) { const i = si * 16 + j, q = jetR(i, 213) ** 0.8, sz = (36 + 22 * jetR(i, 211)) * (0.45 + 0.55 * grow) * (1 - q * 0.35) * (layer ? 0.8 : 1);
        const x = sh.x + (jetR(i, 212) - 0.5) * 150 * (0.35 + grow * 0.65) + Math.sin(T * 0.6 + i) * 6, y = yw - 10 - q * Hh + Math.cos(T * 0.5 + i) * 3 + (layer ? 10 : 0);
        jetPut(g, jetSpr((layer ? 'sV' : 'sG') + (i % 3)), x, y, sz * 2.4, sz * 2, (layer ? 0.7 : 0.95) * cl(a / 0.35) * fade); }
      if (!layer) jetPut(g, jetSpr('sG' + (si % 3)), sh.x, yw - 8, 230 * (0.4 + 0.6 * grow), 50, 0.9 * cl(a / 0.35) * fade);
    }
    softEnd();
    g.globalCompositeOperation = 'lighter'; // red eyes still glinting through the smoke
    for (const b of B) { const x = b.x0 - b.sp * T, s = jetS(b.z); jetPut(g, jetGlow('255,110,60'), x - 13 * s, jetY(b.z) - 11.5 * s, 7 * s, 7 * s, 0.5 * fade * (0.5 + 0.5 * Math.sin(T * 3 + b.i))); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    for (const sh of S) orbIncoming(g, sh.x, yw, T, sh.t, 0.32, 1, '220,220,220');
    solStill(g, w * 0.12, jetY(0.97), 1.7, -0.08, jetRim(h, 0.75));
  }

  /* ---- Tactical Nuke: a long red warning, a white-out, then a fireball that climbs into a mushroom over a racing shock ring ---- */
  function nukeSky(g, w, cx, cy, sky) {
    g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(0, 0, 0, BH); gr.addColorStop(0, 'rgba(255,110,40,0)'); gr.addColorStop(0.5, `rgba(255,120,50,${0.06 * sky})`); gr.addColorStop(0.73, `rgba(255,140,60,${0.3 * sky})`); gr.addColorStop(1, `rgba(255,120,40,${0.08 * sky})`); g.fillStyle = gr; g.fillRect(0, 0, w, BH);
    jetPut(g, jetGlow('255,160,70'), cx, cy, w * 1.6, 120, 0.7 * sky);
  }
  function orbNuke(g, h, T) {
    const w = h.w, P = h.sc.P, vis = orbVis(T, P), rgb = h.sc.rgb, cx = w * 0.56, cz = 0.42, cy = jetY(cz), td = 2.7, a = T - td, end = cl((P - T) / 1.2);
    if (a < 0) { // the warning
      const k = cl(T / 0.4), bl = 0.5 + 0.5 * Math.sin(T * (6 + T * 4)), rx = w * 0.44;
      g.save(); g.globalCompositeOperation = 'lighter'; jetPut(g, jetGlow('255,40,30'), cx, cy, rx * 2.2, rx * 0.42, 0.35 * k * (0.5 + 0.5 * bl));
      g.setLineDash([10, 7]); g.lineDashOffset = -T * 30; g.strokeStyle = `rgba(255,70,50,${(0.5 + 0.4 * bl) * k})`; g.lineWidth = 1.8; g.beginPath(); g.ellipse(cx, cy, rx, rx * 0.17, 0, 0, TAU); g.stroke();
      g.setLineDash([]); g.lineWidth = 0.8; g.strokeStyle = `rgba(255,90,60,${0.5 * k})`; g.beginPath(); g.ellipse(cx, cy, rx * 0.55, rx * 0.55 * 0.17, 0, 0, TAU); g.stroke(); g.restore();
      jetBeacon(g, cx, cy, 1.4, T * (1 + T * 0.5), k, rgb);
    }
    const B = orbBugs(9, 221, w * 0.12, w * 1, 0.1, 0.85, 14);
    if (a < 0.35) for (const b of B) { const s = jetS(b.z), x = b.x0 - b.sp * Math.min(T, td); jetBug(g, x, jetY(b.z), s, -1, Math.min(T, td) * 9 + b.i, { a: vis * cl(1 - a / 0.35), col: a > 0 ? '#000000' : jetCol(h, b.z), rim: a > 0 ? null : jetRim(h, 0.55), eye: a > 0 ? false : null, t: T }); }
    orbIncoming(g, cx, cy, T, td, 0.45, 1.6, '255,190,120', Math.PI / 2 + 0.12, 380);
    if (a <= 0) return;
    const sky = cl(1 - a / 4.5) * end; // the sky burns orange
    if (sky > 0 && g.globalAlpha === 1 && g.canvas === h.cv) { // both layers only add light, so they are baked together once per size and added at the sky's strength
      const key = h.cv.width + 'x' + h.cv.height; let L = h.nukeSky;
      if (!L || L.key !== key) { L = h.nukeSky = off(h.cv.width, h.cv.height); L.key = key; const lg = L.getContext('2d'); lg.setTransform(g.getTransform()); nukeSky(lg, w, cx, cy, 1); }
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = sky; g.drawImage(L, 0, 0); g.restore();
    } else if (sky > 0) { nukeSky(g, w, cx, cy, sky); g.globalCompositeOperation = 'source-over'; }
    const rise = 1 - Math.exp(-a * 0.6), capY = cy - 26 - 140 * rise, capR = 28 + 52 * (1 - Math.exp(-a * 0.9)), heat = Math.exp(-a * 0.45), A = end;
    const D = 30 + 900 * (1 - Math.exp(-a * 1.6)); // the ground skirt and dust wall racing outward
    for (let k = 0; k < 14; k++) { const sd = k % 2 ? 1 : -1, d = Math.min(D, w) * (0.35 + 0.65 * jetR(k, 231)), sz = 26 + 26 * jetR(k, 232) + a * 14; jetPut(g, jetSpr('sD' + (k % 3)), cx + sd * d, cy + 2 - sz * 0.25, sz * 2.6, sz * 1.1, 0.6 * A * cl(1 - d / (w * 0.9))); }
    for (let k = 0; k < 9; k++) { const sz = 30 + 16 * jetR(k, 233) + a * 10; jetPut(g, jetSpr('sD' + (k % 3)), cx + (k - 4) * 22 * (1 + a * 0.3), cy - 4 - sz * 0.3, sz * 2.2, sz * 1.4, 0.9 * A); }
    for (let i = 0; i < 9; i++) { const q = i / 8, y = cy - 6 - (cy - 6 - capY) * q, wd = 17 + 16 * (1 - q) ** 2 + 4 * Math.sin(i * 1.7 + T); jetPut(g, jetSpr('sD' + (i % 3)), cx + Math.sin(i * 1.3 + T * 0.4) * 4, y, wd * 2, wd * 1.8, 0.9 * A); } // the stem
    g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 7; i++) { const q = i / 6, y = cy - 6 - (cy - 6 - capY) * q; jetPut(g, jetSpr('fC' + (i % 3)), cx, y, 24 + 10 * (1 - q), 30, (0.5 + 0.4 * heat) * A); } g.globalCompositeOperation = 'source-over';
    const roll = a * 0.9, cap = (back) => { for (let i = 0; i < 16; i++) { const th = i / 16 * TAU + roll, sn = Math.sin(th); if ((sn < 0) !== back) continue; const x = cx + Math.cos(th) * capR * 1.05, y = capY + sn * capR * 0.32 - capR * 0.1, sz = capR * (0.62 + 0.18 * jetR(i, 241));
      jetPut(g, jetSpr('sD' + (i % 3)), x, y, sz * 2, sz * 1.8, 0.95 * A); g.globalCompositeOperation = 'lighter'; jetPut(g, jetSpr('fC' + (i % 3)), x, y + sz * 0.1, sz * 1.8, sz * 1.5, (0.45 + 0.55 * heat) * A * (back ? 0.6 : 0.8)); g.globalCompositeOperation = 'source-over'; } };
    cap(true);
    jetPut(g, jetSpr('sD1'), cx, capY - capR * 0.25, capR * 2.6, capR * 1.7, 0.95 * A);
    g.globalCompositeOperation = 'lighter'; // the core keeps glowing inside the cap
    jetPut(g, jetSpr('fH1'), cx, capY, capR * 2.2 * (0.6 + 0.4 * heat), capR * 1.6, (0.4 + 0.6 * heat) * A); jetPut(g, jetGlow('255,190,110'), cx, capY, capR * 5, capR * 3.4, 0.5 * heat * A);
    if (a < 1.2) { const fb = 1 - Math.exp(-a * 6); jetPut(g, jetSpr('fH0'), cx, cy - 20 * fb, 150 * fb, 130 * fb, (1 - a / 1.2) * A); }
    g.globalCompositeOperation = 'source-over';
    cap(false);
    if (a > 0.3 && a < 2.4) { const k = Math.sin(Math.PI * (a - 0.3) / 2.1), rr = capR * (1.3 + (a - 0.3) * 0.5), yy = capY + capR * 0.9 + (cy - capY) * 0.15; g.strokeStyle = `rgba(235,232,225,${0.5 * k * A})`; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, yy, rr, rr * 0.16, 0, 0, TAU); g.stroke(); } // the condensation ring
    if (a < 1.4) { g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(255,236,210,${0.8 * (1 - a / 1.4)})`; g.lineWidth = 2.4; g.beginPath(); g.ellipse(cx, cy, D, D * 0.15, 0, 0, TAU); g.stroke();
      g.globalAlpha = 0.25 * (1 - a / 1.4); g.beginPath(); g.arc(cx, cy, D * 0.7, Math.PI, 0); g.stroke(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    jetFlash(g, w, '255,250,240', a < 0.1 ? 1 : (1 - (a - 0.1) / 0.9) ** 2 * (a < 1 ? 1 : 0));
    if (a < 0.1) { g.globalAlpha = 1 - a / 0.1; g.fillStyle = '#fffdf6'; g.fillRect(0, 0, w, BH); g.globalAlpha = 1; }
  }

  /* ---- Battery Salvo: the old gun on the planet turns, fires shell after shell, and they arc over onto the beacon ---- */
  function orbGun(g, x, y, s, el, kick, rim) {
    g.save(); g.translate(x, y); g.scale(s, s);
    let gr = g.createLinearGradient(0, -30, 0, 0); gr.addColorStop(0, '#4d4942'); gr.addColorStop(1, '#1f1d19'); g.fillStyle = gr; // the concrete revetment
    g.beginPath(); g.moveTo(-58, 0); g.lineTo(-50, -26); g.lineTo(46, -26); g.lineTo(60, 0); g.closePath(); g.fill();
    g.fillStyle = '#2f2a22'; for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(12 + i * 9.5, -3 - (i % 2) * 7, 7, 4.2, 0, 0, TAU); g.fill(); } // sandbags
    g.fillStyle = '#0d0f0b'; g.fillRect(-26, -40, 40, 16); // the carriage
    g.save(); g.translate(-4, -40); g.rotate(-el); // the barrel, its cradle and the recoil slide
    g.fillStyle = '#1a1d16'; g.fillRect(-26, -6, 40, 13);
    gr = g.createLinearGradient(0, -5, 0, 5); gr.addColorStop(0, '#5a6048'); gr.addColorStop(0.5, '#2a2e22'); gr.addColorStop(1, '#0e100b'); g.fillStyle = gr;
    g.fillRect(-20 - kick, -4.2, 118, 8.4); g.fillRect(92 - kick, -5.6, 14, 11.2); g.fillStyle = '#0b0c09'; g.fillRect(96 - kick, -5.6, 2, 11.2); g.fillRect(101 - kick, -5.6, 2, 11.2);
    g.fillStyle = '#20241a'; g.fillRect(-14 - kick * 0.4, 4, 48, 5); // recuperator
    if (rim) { g.strokeStyle = rim; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-20 - kick, -4.2); g.lineTo(106 - kick, -4.2); g.stroke(); }
    g.restore();
    gr = g.createLinearGradient(0, -62, 0, -28); gr.addColorStop(0, '#4b5240'); gr.addColorStop(1, '#1b1e16'); g.fillStyle = gr; // the gun shield
    g.beginPath(); g.moveTo(-30, -28); g.lineTo(-36, -54); g.lineTo(-10, -62); g.lineTo(14, -58); g.lineTo(10, -28); g.closePath(); g.fill();
    if (rim) { g.strokeStyle = rim; g.lineWidth = 1; g.beginPath(); g.moveTo(-36, -54); g.lineTo(-10, -62); g.lineTo(14, -58); g.moveTo(-50, -26); g.lineTo(46, -26); g.stroke(); }
    g.fillStyle = '#ffb24a'; g.fillRect(-26, -46, 3, 3); g.fillRect(-20, -46, 3, 3);
    g.restore();
  }
  function orbSalvo(g, h, T) {
    const w = h.w, P = h.sc.P, vis = orbVis(T, P), rgb = h.sc.rgb, rim = jetRim(h, 0.8), gx = w * 0.12, gy = BH - 4, gs = 1.55;
    const shots = [0.75, 1.55, 2.35, 3.15], FL = 1.15, tg = [[0.68, 0.5], [0.86, 0.3], [0.76, 0.66], [0.93, 0.45]];
    const el = 0.32 + 0.3 * sm(T / 0.6) - 0.3 * sm((T - 4.4) / 0.8);
    let kick = 0; for (const f of shots) { const a = T - f; if (a > 0 && a < 0.6) kick = Math.max(kick, a < 0.04 ? a / 0.04 * 12 : 12 * Math.exp(-(a - 0.04) * 7)); }
    const ca = Math.cos(-el), sa = Math.sin(-el), mx = gx + (-4 + 108 * ca) * gs, my = gy + (-40 + 108 * sa) * gs;
    const E = shots.map((f, i) => ({ f, t: f + FL, x: w * tg[i][0], z: tg[i][1], y: jetY(tg[i][1]), R: 16 + 16 * tg[i][1] }));
    jetBeacon(g, w * 0.77, jetY(0.5), 1.2, T, vis * cl((4.4 - T) / 0.4), rgb);
    const B = orbBugs(7, 251, w * 0.56, w * 1.04, 0.12, 0.75, 14);
    const items = B.map(b => ({ z: b.z, b })).concat(E.map((e, i) => ({ z: e.z, e, i }))).sort((p, q) => p.z - q.z);
    for (const it of items) {
      if (it.e) jetBoom(g, it.e.x, it.e.y, T - it.e.t, it.e.R, 260 + it.i, { life: 2.8, smoke: 5, lobes: 6, fd: 0.9, sparks: 12, chunks: 8, ring: 1.2, plume: 1.8 });
      else orbTroop(g, h, T, vis, [it.b], E, 2.6, 1.6);
    }
    for (const e of E) { const q = (T - e.f) / FL; if (q <= 0 || q >= 1) continue; // shells in flight: a hot base glow on a high arc, with a trail
      const pos = qq => [mx + (e.x - mx) * qq, my + (e.y - my) * qq - 150 * 4 * qq * (1 - qq)];
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      for (let j = 6; j > 0; j--) { const [x0, y0] = pos(Math.max(0, q - j * 0.02)), [x1, y1] = pos(Math.max(0, q - (j - 1) * 0.02)); g.globalAlpha = (1 - j / 7) * 0.8; g.strokeStyle = '#ffb46a'; g.lineWidth = 2.2 * (1 - j / 8); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
      const [x, y] = pos(q); jetPut(g, jetGlow('255,180,90'), x, y, 22, 22, 0.9); jetPut(g, jetGlow('255,250,230'), x, y, 7, 7, 1);
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    for (const f of shots) { const a = T - f; if (a < 0 || a > 2.2) continue; // muzzle smoke drifting off
      for (let i = 0; i < 4; i++) { const k = 1 - Math.exp(-a * 2), sz = (14 + i * 6) * (0.5 + k); jetPut(g, jetSpr('sG' + (i % 3)), mx + ca * (10 + i * 14) * k + a * 10, my + sa * (10 + i * 14) * k - a * 12, sz * 2, sz * 2, 0.55 * cl(1 - a / 2.2)); }
      if (a < 0.7) for (let i = 0; i < 3; i++) jetPut(g, jetSpr('sDu' + i), gx + (i - 1) * 50, gy - 6, 50 + a * 60, 22 + a * 20, 0.5 * (1 - a / 0.7));
    }
    g.globalAlpha = 1;
    orbGun(g, gx, gy, gs, el, kick, rim);
    g.globalCompositeOperation = 'lighter';
    for (const f of shots) { const a = T - f; if (a < 0 || a > 0.25) continue; const k = 1 - a / 0.25;
      jetPut(g, jetGlow('255,220,150'), mx, my, 160 * k, 140 * k, k); jetPut(g, jetSpr('fH0'), mx + ca * 26, my + sa * 26, 64 * k + 10, 40 * k + 8, k); jetPut(g, jetSpr('fH2'), mx - sa * 14, my + ca * 14, 22 * k, 30 * k, k); jetPut(g, jetSpr('fH1'), mx + sa * 14, my - ca * 14, 22 * k, 30 * k, k); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  const ORB_SCN = { precision: orbPrecision, barrage: orbBarrage, laser: orbLaser, gas: orbGas, stun: orbStun, lance: orbLance, creep: orbCreep, veil: orbVeil, nuke: orbNuke, salvo: orbSalvo };
  SC.orbital = (g, h, t, u) => { (ORB_SCN[h.spec.id] || orbPrecision)(g, h, u * h.sc.P, u); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
  SC.orbital.meta = id => ({ precision: { pal: 'dusk', P: 4.4, hero: 0.392 }, barrage: { pal: 'dusk', P: 6, hero: 0.47 }, laser: { pal: 'cold', P: 6, hero: 0.52 },
    gas: { pal: 'dusk', P: 5.6, hero: 0.52 }, stun: { pal: 'night', P: 4.8, hero: 0.42 }, lance: { pal: 'night', P: 5, hero: 0.402 }, creep: { pal: 'dusk', P: 6.2, hero: 0.52 },
    veil: { pal: 'amber', P: 6.2, hero: 0.5 }, nuke: { pal: 'cold', P: 8, hero: 0.47 }, salvo: { pal: 'amber', P: 5.4, hero: 0.46 } })[id] || { pal: 'dusk', P: 5, hero: 0.5 };
  /* ---------- defence scenes: sentry, mortar, rsentry, mines, shield, hmgnest, atnest, barrier, stormrod ----------
     A close camera: the emplacement stands big on the foreground ground line DEF_G and the Swarm charges in from the right
     along ground lanes (y 186 far .. 216 near, scaled by defLane). Every event sits on the loop clock T = u·P and is read
     back with defBefore / defAfter, so any frame is a pure function of t and the loop wraps without a pop. */
  const DEF_G = 224;
  const defBefore = (T, te, P) => -((((te - T) % P) + P) % P); // seconds until the event at te, negative (0 at the event)
  const defAfter = (T, te, P) => (((T - te) % P) + P) % P;      // seconds since the event at te
  const defLane = y => 1.05 + (y - 186) / 30 * 0.95;            // bug scale on a ground lane
  const defLerp = (a, b, k) => a + (b - a) * k;
  const defMod = (j, n) => ((j % n) + n) % n;
  const defRim = h => ca(PAL[h.sc.pal].haze, 0.62);
  const DM = { hi: '#66727e', mid: '#2c353e', lo: '#161b21', ink: '#0b0e12', trim: '#d4a82a', olive: '#3f3d2b', oliveD: '#1f1e15' };
  function defLG(g, x0, y0, x1, y1, c) { const gr = g.createLinearGradient(x0, y0, x1, y1); c.forEach((s, i) => gr.addColorStop(i / (c.length - 1), s)); return gr; }
  function defPoly(g, fill, p) { g.fillStyle = fill; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); }
  function defLn(g, col, lw, p) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }
  function defBox(g, x, y, bw, bh, c) { g.fillStyle = defLG(g, 0, y, 0, y + bh, c); g.fillRect(x, y, bw, bh); }
  function defPt(x, y, s, ox, oy, a, lx, ly) { const c = Math.cos(a), n = Math.sin(a); return [x + (ox + lx * c - ly * n) * s, y + (oy + lx * n + ly * c) * s]; }
  function defShadow(g, x, y, rx, a) { if (a <= 0.004 || rx <= 0) return; const ga = g.globalAlpha; g.globalAlpha = ga * Math.min(1, a); psDraw(g, sprSoft('0,0,0'), x - rx, y - rx * 0.18, rx * 2, rx * 0.36); g.globalAlpha = ga; }
  function defBoom(g, x, y, a, R, seed, cut, life) { // the shared blast, cross-faded by cut s into a few cheap drifting smoke puffs (its own late smoke is most of its fill cost)
    if (a < 0) return; const ga = g.globalAlpha; life = life || cut * 2;
    if (a < cut) { g.globalAlpha = ga * cl((cut - a) / (cut * 0.45)); blast(g, x, y, a, R, seed); g.globalAlpha = ga; }
    if (a > cut * 0.45 && a < life) { const r = rng(seed * 7 + 1), k = sm((a - cut * 0.45) / (cut * 0.5)) * cl((life - a) / (life * 0.45));
      for (let i = 0; i < 3; i++) { const ox = (r() - 0.5) * R * 0.9, oy = R * (1.05 + r() * 0.5), rr = R * (0.85 + r() * 0.4);
        smokePuff(g, x + ox * (1 + a * 0.3) + a * 5, y - oy - a * R * 0.35, rr * (1 + a * 0.28), 0.6 * k, '40,30,25'); } }
  }

  function defGlow(g, x, y, rx, ry, rgb, a) { if (a <= 0.004) return; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha *= Math.min(1, a * 0.75); psDraw(g, sprSoft(rgb), x - rx, y - ry, rx * 2, ry * 2); g.restore(); }
  function defLamp(g, x, y, r, rgb, k) {
    g.fillStyle = `rgba(${rgb},${0.22 + 0.78 * k})`; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
    if (k <= 0) return; g.save(); g.globalCompositeOperation = 'lighter';
    radial(g, x, y, r * 6, [[0, `rgba(${rgb},${0.55 * k})`], [0.3, `rgba(${rgb},${0.16 * k})`], [1, `rgba(${rgb},0)`]]);
    g.fillStyle = `rgba(255,255,255,${0.85 * k})`; g.beginPath(); g.arc(x - r * 0.25, y - r * 0.25, r * 0.42, 0, TAU); g.fill(); g.restore();
  }
  function defHazard(g, x, y, bw, bh) { // yellow and black stripes
    g.save(); g.beginPath(); g.rect(x, y, bw, bh); g.clip(); g.fillStyle = DM.trim; g.fillRect(x, y, bw, bh); g.fillStyle = '#17140c';
    for (let i = -bh; i < bw; i += bh * 1.7) { g.beginPath(); g.moveTo(x + i, y + bh); g.lineTo(x + i + bh * 0.85, y + bh); g.lineTo(x + i + bh * 1.85, y); g.lineTo(x + i + bh, y); g.closePath(); g.fill(); }
    g.restore();
  }
  /* a rim-lit bug (the shared bug() twice: a sky-lit copy nudged toward the light, then the body), with an optional hit flash */
  /* sprites cached on the handle (rebuilt when the scene or the canvas size changes): static parts are drawn once at device
     resolution and blitted, which keeps every scene inside the frame budget */
  function defSpr(h, key, x0, y0, x1, y1, draw) {
    const id = h.spec.id + '|' + h.k; if (h.defSprId !== id) { h.defSprId = id; h.defSpr = new Map(); }
    let e = h.defSpr.get(key); if (e) return e;
    const k = h.k, c = off((x1 - x0) * k + 2, (y1 - y0) * k + 2), cg = c.getContext('2d'); c.__maPrev = h; cg.scale(k, k); cg.translate(-x0, -y0); draw(cg);
    e = { c, x0, y0, w: c.width / k, hh: c.height / k }; h.defSpr.set(key, e); return e;
  }
  function defCached(g, h, key, x, y, b, draw) { // a static part, drawn once by draw(cg) about the origin inside the box b = [x0, y0, x1, y1], blitted at (x, y) on whole device pixels
    const e = defSpr(h, key, b[0], b[1], b[2], b[3], draw), k = h.k; g.drawImage(e.c, Math.round((x + e.x0) * k) / k, Math.round((y + e.y0) * k) / k, e.w, e.hh);
  }
  function defSoldier(g, h, x, y, s, aim) { // the shared trooper, cached per pose (aim in 0.03 rad steps)
    const q = Math.round(aim / 0.03) * 0.03; defCached(g, h, 'sol' + s.toFixed(3) + '|' + q.toFixed(2), x, y, [-36 * s, -52 * s, 40 * s, 6 * s], cg => soldier(cg, 0, 0, s, q)); return q;
  }
  const DEF_BF = 12; // leg-cycle frames per bug sprite
  /* one frame of a bug's walk at its exact on-screen scale (so it blits 1:1), rim copy and body; with tint, its silhouette in that colour;
     rot/sq bake a turn and a squash into the frame (for corpses at rest) */
  function defBugSpr(h, s, col, eye, big, dir, ph, tint, rot, sq) {
    const f = Math.round(defMod(ph, TAU) / TAU * DEF_BF) % DEF_BF, key = 'bug' + (big ? 1 : 0) + dir + '|' + s.toFixed(3) + '|' + f + '|' + col + '|' + eye + '|' + (rot || 0).toFixed(2) + '|' + (sq || 1).toFixed(2);
    const R = 38 * s, b = rot ? [-R, -R, R, R] : (big ? [-33.5, -33.5, 34, 3] : dir < 0 ? [-28, -24, 31, 2.5] : [-30.5, -24, 29, 2.5]).map(v => v * s); // tight about the bug: blits cost per pixel
    if (tint) return defSpr(h, key + '|' + tint, b[0], b[1], b[2], b[3], cg => { const e = defBugSpr(h, s, col, eye, big, dir, ph, null, rot, sq); cg.drawImage(e.c, e.x0, e.y0, e.w, e.hh); cg.globalCompositeOperation = 'source-in'; cg.fillStyle = tint; cg.fillRect(e.x0, e.y0, e.w, e.hh); });
    return defSpr(h, key, b[0], b[1], b[2], b[3], cg => {
      if (rot || sq) { const by0 = 9.5 * s * (big ? 1.25 : 1); cg.translate(0, -by0); cg.rotate(rot || 0); cg.scale(1, sq || 1); cg.translate(0, by0); }
      bug(cg, 0.55 * s, -0.75 * s, s, f / DEF_BF * TAU, dir, defRim(h), false, big); bug(cg, 0, 0, s, f / DEF_BF * TAU, dir, col, eye, big);
    });
  }
  const defPx = (h, v) => Math.round(v * h.k) / h.k;
  const defBlit1 = (g, h, e, x, y) => g.drawImage(e.c, defPx(h, x + e.x0), defPx(h, y + e.y0), e.w, e.hh); // 1:1 on whole device pixels
  function defBug(g, h, x, y, s, ph, o) {
    o = o || {}; const dir = o.dir || -1, big = !!o.big, col = o.col || '#120c09';
    g.save(); if (o.alpha != null) g.globalAlpha *= o.alpha;
    if (!o.air) defShadow(g, x, y + 1, (big ? 30 : 22) * s, 0.55);
    const blit = e => { if (o.rot) { g.save(); g.translate(x, y - 10 * s); g.rotate(o.rot); g.drawImage(e.c, e.x0, 10 * s + e.y0, e.w, e.hh); g.restore(); } else defBlit1(g, h, e, x, y); };
    blit(defBugSpr(h, s, col, o.eye, big, dir, ph));
    if (o.flash > 0) { g.globalCompositeOperation = 'lighter'; g.globalAlpha *= Math.min(1, o.flash) * 0.36; blit(defBugSpr(h, s, col, o.eye, big, dir, ph, o.fcol || 'rgba(255,236,200,.75)')); }
    g.restore();
  }
  function defIchor(g, x, y, a, seed, n, sp, dir) { // droplets thrown from a hit (dir: +1 sprays right, -1 left)
    if (a < 0 || a > 0.6) return; const r = rng(seed);
    g.fillStyle = `rgba(178,206,62,${0.85 * (1 - a / 0.6)})`; g.beginPath();
    for (let i = 0; i < n; i++) {
      const an = -Math.PI / 2 + (r() - 0.5) * 2 + (dir || 0) * 0.7, v = sp * (0.35 + r()), px = x + Math.cos(an) * v * a, py = y + Math.sin(an) * v * a + 320 * a * a, d = 0.5 + r() * 0.9;
      if (py < y + 24) { g.moveTo(px + d, py); g.arc(px, py, d, 0, TAU); }
    }
    g.fill();
  }
  /* a bug killed a seconds ago: knocked back (kx) and up (up), turned over (spin half turns, tilt extra radians) about its middle,
     legs twitching, an ichor stain spreading under it, then it fades (life) */
  function defDying(g, h, x, y, s, a, o) {
    o = o || {}; const big = !!o.big, life = o.life || 1.6, fade = cl((life - a) / 0.5); if (a < 0 || fade <= 0) return;
    const fly = o.fly || 0.34, k = cl(a / fly), kx = o.kx != null ? o.kx : 14 * s, up = o.up != null ? o.up : 5 * s;
    const px = x + kx * (1 - (1 - k) * (1 - k)), lift = up * 4 * k * (1 - k), sp = o.spin || 0, rot = sp * Math.PI * sm(o.spinT ? cl(a / o.spinT) : k) + (o.tilt != null ? o.tilt : sp ? 0 : -0.3) * sm(k);
    g.save(); g.globalAlpha *= fade;
    const st = sm((a - fly * 0.7) / 0.7); if (st > 0) { g.fillStyle = 'rgba(44,52,14,.7)'; g.beginPath(); g.ellipse(px - 3 * s, y + 1, 15 * s * st * (big ? 1.5 : 1), 2.4 * s * st, 0, 0, TAU); g.fill(); }
    defShadow(g, px, y + 1, 20 * s * (big ? 1.4 : 1), 0.45 * (1 - cl(lift / (24 * s))));
    const cy = y - lift - 9.5 * s * (big ? 1.25 : 1), tw = 1.2 + Math.sin(a * 31) * 1.6 * Math.exp(-a * 2.2), body = o.col || '#120c09';
    const sq = sp ? 1 : 1 - 0.22 * sm(k), drop = sp ? 0 : 2.2 * s * sm(k); // a slumped bug (spin 0) sags flat onto the ground
    const by0 = 9.5 * s * (big ? 1.25 : 1), dr = o.dir || -1, bk = o.burn ? 0.2 * o.burn * (1 - cl(a / 1.1)) ** 1.5 : 0;
    if (k >= 1 && a > 0.9 && bk < 0.01) defBlit1(g, h, defBugSpr(h, s, body, false, big, dr, 1.2, null, rot, sq), px, cy + drop + by0); // at rest: one cached 1:1 frame
    else {
      g.translate(px, cy + drop); g.rotate(rot); g.scale(1, sq); const e = defBugSpr(h, s, body, false, big, dr, tw); g.drawImage(e.c, e.x0, by0 + e.y0, e.w, e.hh);
      if (bk > 0.01) { g.globalCompositeOperation = 'lighter'; g.globalAlpha *= bk; const e2 = defBugSpr(h, s, body, false, big, dr, tw, `rgb(${o.burnRgb || '255,96,24'})`); g.drawImage(e2.c, e2.x0, by0 + e2.y0, e2.w, e2.hh); }
    }
    g.restore();
    if (o.ichor !== false) defIchor(g, x, y - 10 * s, a, o.seed || 7, big ? 16 : 9, 70 * Math.sqrt(s), 1);
  }
  function defMuzzle(g, x, y, ang, s, seed, k) { // a muzzle flash: glow, forward cone and side spikes
    if (k <= 0) return; const r = rng(seed); k = Math.min(1, k);
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y); g.rotate(ang);
    radial(g, 4 * s, 0, 18 * s * k, [[0, `rgba(255,236,190,${0.85 * k})`], [0.35, `rgba(255,160,60,${0.4 * k})`], [1, 'rgba(255,110,30,0)']]);
    g.fillStyle = `rgba(255,214,140,${0.95 * k})`;
    const L = (13 + r() * 9) * s * k; g.beginPath(); g.moveTo(0, -2.6 * s); g.lineTo(L, 0); g.lineTo(0, 2.6 * s); g.closePath(); g.fill();
    for (const sd of [-1, 1]) { const l2 = (4 + r() * 5) * s * k; g.beginPath(); g.moveTo(0, -1 * s); g.lineTo(l2 * 0.55, sd * l2); g.lineTo(2.5 * s, 0); g.closePath(); g.fill(); }
    g.fillStyle = `rgba(255,255,240,${k})`; g.beginPath(); g.ellipse(2.5 * s, 0, 5.5 * s * k, 2.2 * s * k, 0, 0, TAU); g.fill();
    g.restore();
  }
  /* a spent casing ejected a seconds ago from (ex, ey): arcs up and back, bounces once and lies on the ground gy */
  /* a spent casing ejected a seconds ago from (ex, ey) with kick v = [vx, vxRand, vy, vyRand]: arcs, bounces once and lies on the ground gy */
  function defBrass(g, ex, ey, a, seed, gy, s, life, big, v) {
    if (a < 0 || a > life) return; v = v || [-26, -52, -80, -60]; const r = rng(seed), G = 620, vx = v[0] + r() * v[1], vy = v[2] + r() * v[3], sp = (r() < 0.5 ? -1 : 1) * (10 + r() * 14) * (big ? 0.5 : 1);
    const th = (-vy + Math.sqrt(vy * vy + 2 * G * Math.max(1, gy - ey))) / G; let x, y, rot;
    if (a < th) { x = ex + vx * a; y = ey + vy * a + G * a * a / 2; rot = sp * a; }
    else { const b = a - th, vb = (vy + G * th) * 0.28, bt = 2 * vb / G, bb = Math.min(b, bt); x = ex + vx * th + vx * 0.35 * bb; y = b < bt ? gy - vb * b + G * b * b / 2 : gy; rot = sp * th + sp * 0.4 * bb; }
    const L = (big ? 11 : 3.6) * s, W2 = (big ? 3.6 : 1.45) * s;
    g.save(); g.globalAlpha *= cl((life - a) / 0.35); g.translate(x, y); g.rotate(rot);
    g.fillStyle = '#9c7a2c'; g.fillRect(-L / 2, -W2 / 2, L, W2); g.fillStyle = 'rgba(255,224,140,.95)'; g.fillRect(-L / 2, -W2 / 2, L * 0.92, W2 * 0.38);
    if (big) { g.fillStyle = '#6e5420'; g.fillRect(-L / 2, -W2 / 2 - 0.5 * s, 1.4 * s, W2 + s); }
    g.restore();
    if (big && a > th) smokePuff(g, x + 2, y - 6 - (a - th) * 10, 5 + (a - th) * 5, 0.22 * cl(1 - (a - th) / 1.6), '150,150,146');
  }
  /* smoke left along a flight path(τ) (τ = 0 .. dur), a s after launch: dense puffs, each as old as it is since the shot passed */
  function defTrailLine(g, path, a, dur, life, w0, w1, col, al) { // the continuous core of a smoke trail: short stroked segments, wider and fainter with age
    g.save(); g.lineCap = 'butt'; const n = 12;
    for (let i = 0; i < n; i++) { const t0 = dur * i / n; if (t0 >= a) break; const t1 = Math.min(a, dur * (i + 1) / n), ag = a - (t0 + t1) / 2; if (ag > life) continue;
      const k = ag / life, p0 = path(t0), pm = path((t0 + t1) / 2), p1 = path(t1); g.strokeStyle = `rgba(${col},${al * (1 - k)})`; g.lineWidth = w0 + (w1 - w0) * Math.sqrt(k);
      g.beginPath(); g.moveTo(p0[0], p0[1] - ag * 4); g.lineTo(pm[0], pm[1] - ag * 4); g.lineTo(p1[0], p1[1] - ag * 4); g.stroke(); }
    g.restore();
  }
  function defTrail(g, path, a, dur, n, life, r0, r1, col, al, dx, dy) {
    for (let i = n; i >= 0; i--) {
      const ti = dur * i / n; if (ti > a) continue; const ag = a - ti; if (ag > life) continue;
      const p = path(ti), k = ag / life; smokePuff(g, p[0] + dx * ag, p[1] + dy * ag, r0 + (r1 - r0) * Math.sqrt(k), al * (1 - k) * cl(ag / 0.06), col);
    }
  }
  function defPile(g, x, y, wd, n, seed) { // spent brass lying in a heap
    const r = rng(seed);
    for (let i = 0; i < n; i++) { const px = x + (r() - 0.5) * wd * (0.4 + 0.6 * r()), py = y + (r() - 0.3) * 4, a = r() * TAU;
      g.save(); g.translate(px, py); g.rotate(a); g.fillStyle = '#7d6224'; g.fillRect(-2.4, -0.9, 4.8, 1.8); g.fillStyle = 'rgba(255,220,130,.75)'; g.fillRect(-2.4, -0.9, 4.2, 0.6); g.restore(); }
  }
  /* a forked lightning arc by midpoint displacement; k = brightness, rgb = the halo colour */
  function defArc(g, x0, y0, x1, y1, seed, k, rgb, wd) {
    const r = rng(seed), dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    let P = [[x0, y0], [x1, y1]], amp = L * 0.24;
    for (let lv = 0; lv < 4; lv++) { const Q = [P[0]]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], m = (r() - 0.5) * amp; Q.push([(a[0] + b[0]) / 2 + nx * m, (a[1] + b[1]) / 2 + ny * m], b); } P = Q; amp *= 0.52; }
    const br = [];
    for (let i = 2; i < P.length - 2; i += 3) if (r() < 0.5) { const a = P[i], ln = L * (0.1 + r() * 0.16), an = Math.atan2(dy, dx) + (r() - 0.5) * 2; br.push([a[0], a[1], a[0] + Math.cos(an) * ln * 0.5 + (r() - 0.5) * ln * 0.35, a[1] + Math.sin(an) * ln * 0.5 + (r() - 0.5) * ln * 0.35, a[0] + Math.cos(an) * ln, a[1] + Math.sin(an) * ln]); }
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round'; g.lineCap = 'round';
    for (const [lw, col] of [[wd * 6, `rgba(${rgb},${0.13 * k})`], [wd * 2.4, `rgba(${rgb},${0.5 * k})`], [wd * 0.9, `rgba(245,255,250,${k})`]]) {
      g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
      for (const b of br) { g.moveTo(b[0], b[1]); g.lineTo(b[2], b[3]); g.lineTo(b[4], b[5]); } g.stroke();
    }
    g.restore();
  }
  function defBrackets(g, x, y, rw, rh, rgb, a) { // lock-on corner brackets
    if (a <= 0) return; g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rgb},${a})`; g.lineWidth = 1.2; const c = Math.min(rw, rh) * 0.45;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.beginPath(); g.moveTo(x + sx * rw, y + sy * (rh - c)); g.lineTo(x + sx * rw, y + sy * rh); g.lineTo(x + sx * (rw - c), y + sy * rh); g.stroke(); }
    g.restore();
  }
  /* a gun that kills a list of bugs in turn ({ d: death time, x: death spot (fraction of w), y: lane, v: speed }): the current
     target is the next bug to die, the gun slews to it for `slew` s after each kill, then fires (on) until it drops */
  let DEF_X0 = 0; // kill spots are fractions of the open ground from DEF_X0 (just past the gun's reach, set per scene) to the right edge
  const defX = (f, w) => DEF_X0 + (w - DEF_X0) * f;
  function defGunner(T, P, list, w, px, py, slew) {
    let cur = null, prv = null;
    for (const b of list) {
      const s = defLane(b.y), X = defX(b.x, w), bf = defBefore(T, b.d, P), af = defAfter(T, b.d, P), pre = (w + 46 * s - X) / b.v;
      const o = { b, s, bf, af, X, x: X - bf * b.v, cy: b.y - 11 * s, alive: bf < 0 && bf > -pre };
      if (o.alive && (!cur || bf > cur.bf)) cur = o;
      if (!prv || af < prv.af) prv = o;
    }
    const ang = (x, y) => Math.atan2(y - py, x - px);
    let aim = cur ? ang(cur.x, cur.cy) : 0.06;
    if (prv && prv.af < slew) aim = defLerp(ang(prv.X, prv.cy), aim, sm(prv.af / slew));
    return { cur, prv, aim, on: !!cur && cur.x < w - 6 && (!prv || prv.af >= slew) };
  }
  function defPackDraw(g, h, T, P, list, w, cur, flash, die) { // the gunner's bugs, far lanes first (lists are sorted by y)
    for (let i = 0; i < list.length; i++) {
      const b = list[i], s = defLane(b.y), X = defX(b.x, w), bf = defBefore(T, b.d, P), af = defAfter(T, b.d, P), pre = (w + 46 * s - X) / b.v;
      if (af < 2) defDying(g, h, X, b.y, s, af, Object.assign({ seed: 40 + i * 7 }, die));
      if (bf < 0 && bf > -pre) { const x = X - bf * b.v; defBug(g, h, x, b.y, s, x * 0.17 / s, { flash: cur && cur.b === b ? flash : 0 }); }
    }
  }

  /* a gun crew trooper (side view, facing right, feet on y): the soldier()'s armour, but both hands on the gun's controls at world point
     hand (and hand2), standing or kneeling, the upper body leaning by lean radians about the hips */
  function defCrew(g, x, y, s, hand, hand2, kneel, lean) {
    const rim = `rgba(${palRim(g)},.7)`, D = '#0a0d11', M = '#151b22', C = '#0c0f13', hipY = kneel ? -10.5 : -15.5;
    g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
    const limb = (pts, w0, w1, col) => { g.strokeStyle = col; for (let i = 0; i < pts.length - 1; i++) { g.lineWidth = i ? w1 : w0; g.beginPath(); g.moveTo(pts[i][0], pts[i][1]); g.lineTo(pts[i + 1][0], pts[i + 1][1]); g.stroke(); } };
    const ik = (ax, ay, bx, by, L1, L2, bend) => { let dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1; const mx = (L1 + L2) * 0.999; if (d > mx) { dx *= mx / d; dy *= mx / d; d = mx; }
      const a1 = Math.atan2(dy, dx) + bend * Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)))); return [[ax, ay], [ax + Math.cos(a1) * L1, ay + Math.sin(a1) * L1], [ax + dx, ay + dy]]; };
    // legs
    if (kneel) {
      limb([[-1.5, hipY], [-7.5, -2.2], [-16, -1.4]], 3.8, 3, D); g.fillStyle = D; g.beginPath(); g.moveTo(-15, 0); g.lineTo(-19.5, -0.4); g.lineTo(-19, -3.2); g.lineTo(-15.5, -3); g.closePath(); g.fill();
      limb([[1.8, hipY], [9, -11], [8.6, -2.4]], 3.9, 3.1, M); g.fillStyle = M; g.beginPath(); g.moveTo(6.6, 0); g.lineTo(6.8, -3.2); g.lineTo(10, -3); g.lineTo(12.6, -0.8); g.lineTo(12.6, 0); g.closePath(); g.fill();
      g.fillStyle = '#1d242d'; g.beginPath(); g.arc(9.2, -11, 1.9, 0, TAU); g.fill(); g.fillStyle = '#1d242d'; g.beginPath(); g.arc(-7.5, -2.4, 1.8, 0, TAU); g.fill();
    } else {
      limb([[-1.5, -15.5], [-3.6, -8.2], [-5, -2]], 3.8, 3, D); limb([[1.8, -15.5], [4.6, -8.8], [3.6, -2]], 3.9, 3.1, M);
      g.fillStyle = D; g.beginPath(); g.moveTo(-7.4, 0); g.lineTo(-7, -2.8); g.lineTo(-3.4, -3.2); g.lineTo(-2.2, 0); g.closePath(); g.fill();
      g.fillStyle = M; g.beginPath(); g.moveTo(1.6, 0); g.lineTo(1.8, -3.2); g.lineTo(5, -3); g.lineTo(7.6, -0.8); g.lineTo(7.6, 0); g.closePath(); g.fill();
    }
    // the upper body in the standing frame, shifted onto the hips and leaned forward
    g.translate(0, hipY); g.rotate(lean || 0); g.translate(0, 15.5);
    const inv = (px, py) => { const lx = (px - x) / s, dy = (py - y) / s - hipY, c = Math.cos(-(lean || 0)), n = Math.sin(-(lean || 0)); return [lx * c - dy * n, lx * n + dy * c - 15.5]; };
    const h1 = inv(hand[0], hand[1]), h2 = hand2 ? inv(hand2[0], hand2[1]) : [h1[0] + 1, h1[1] + 2];
    g.fillStyle = '#0b0d11'; g.beginPath(); g.moveTo(-4, -34); g.quadraticCurveTo(-11, -31, -13.5, -19); g.lineTo(-15, -12); g.lineTo(-12.6, -13.2); g.lineTo(-11.6, -11); g.lineTo(-9.4, -13); g.lineTo(-7.6, -11.6); g.quadraticCurveTo(-6.6, -24, -2.5, -31); g.closePath(); g.fill(); // cape
    limb(ik(0.5, -32.5, h2[0], h2[1], 7.6, 7.8, 1), 3, 2.6, D); g.fillStyle = D; g.fillRect(h2[0] - 1.4, h2[1] - 1.3, 2.8, 2.6); // far arm
    g.fillStyle = C; g.beginPath(); g.moveTo(-9.6, -33); g.lineTo(-5, -34); g.lineTo(-4.6, -21); g.lineTo(-9.2, -22.5); g.closePath(); g.fill(); // pack
    g.fillStyle = D; g.fillRect(-5, -18, 9.8, 3.4); g.fillStyle = M; g.fillRect(-4.2, -17.6, 2.6, 3.6); g.fillRect(1.6, -17.6, 2.8, 3.4);
    g.fillStyle = M; g.beginPath(); g.moveTo(-4.8, -17.5); g.lineTo(-5.8, -26); g.lineTo(-5.6, -32.4); g.lineTo(-2.5, -35.4); g.lineTo(3.8, -35.2); g.lineTo(6.4, -31.4); g.lineTo(6.2, -25); g.lineTo(4.6, -17.5); g.closePath(); g.fill();
    g.strokeStyle = D; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-5.2, -26.5); g.lineTo(6, -26.8); g.moveTo(0.8, -35); g.lineTo(0.4, -27); g.stroke();
    g.fillStyle = M; g.beginPath(); g.moveTo(-5, -34.4); g.lineTo(-5.4, -38.5); g.quadraticCurveTo(-4.8, -44, 0.6, -44); g.quadraticCurveTo(5.8, -43.8, 6.2, -39.2); g.lineTo(6.4, -36.2); g.lineTo(3, -35.2); g.lineTo(-1.5, -35); g.closePath(); g.fill(); // helmet
    g.fillStyle = D; g.beginPath(); g.moveTo(1.2, -40.6); g.lineTo(6.5, -40.2); g.lineTo(6.6, -37.6); g.lineTo(1.4, -38.2); g.closePath(); g.fill();
    g.fillStyle = M; g.beginPath(); g.moveTo(-3.2, -35.6); g.quadraticCurveTo(2, -37.5, 5, -34.4); g.lineTo(5.2, -30.8); g.quadraticCurveTo(1, -29.6, -3, -31); g.closePath(); g.fill(); // pauldron
    limb(ik(3.2, -32, h1[0], h1[1], 7.6, 7.8, 1), 3, 2.5, M); g.fillStyle = '#1b2129'; g.fillRect(h1[0] - 1.5, h1[1] - 1.4, 3, 2.8); // near arm
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = rim; g.lineWidth = 0.85;
    g.beginPath(); g.moveTo(-2.8, -43.2); g.quadraticCurveTo(5.6, -44.2, 6.2, -39.4); g.stroke();
    g.beginPath(); g.moveTo(-2.6, -36.8); g.quadraticCurveTo(2.5, -38.4, 5.2, -34.6); g.moveTo(6.4, -30.5); g.lineTo(6.1, -25.2); g.lineTo(4.7, -18.6); g.stroke();
    g.lineWidth = 0.5; g.beginPath(); g.moveTo(-4.4, -33.6); g.quadraticCurveTo(-10.4, -30.4, -12.8, -19.5); g.stroke();
    g.fillStyle = 'rgba(120,226,255,.95)'; g.beginPath(); g.moveTo(1.6, -40.1); g.lineTo(6.3, -39.7); g.lineTo(6.3, -38.6); g.lineTo(1.7, -38.9); g.closePath(); g.fill();
    radial(g, 4.4, -39.3, 4.5, [[0, 'rgba(160,230,255,.55)'], [1, 'rgba(90,200,255,0)']]);
    g.restore();
  }
  /* ---- the machines (local units × s; side view, facing right, feet on y) ---- */
  function defTripod(g, hubY, spread, near) { // three legs with knees, chrome struts and pads
    const leg = (kx, ky, fx, fy, lw, front) => {
      g.strokeStyle = front ? '#1d242b' : DM.ink; g.lineWidth = lw; g.beginPath(); g.moveTo(0, hubY); g.lineTo(kx, ky); g.lineTo(fx, fy); g.stroke();
      g.strokeStyle = front ? 'rgba(170,190,200,.42)' : 'rgba(150,170,180,.2)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(0.6, hubY - lw * 0.4); g.lineTo(kx + 0.6, ky - lw * 0.4); g.lineTo(fx + 0.8, fy - lw * 0.35); g.stroke();
      g.strokeStyle = 'rgba(205,215,222,.55)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(kx + (fx - kx) * 0.12, ky + (fy - ky) * 0.12); g.lineTo(kx + (fx - kx) * 0.55, ky + (fy - ky) * 0.55); g.stroke();
      g.fillStyle = front ? '#2c353e' : '#181d23'; g.beginPath(); g.arc(kx, ky, lw * 0.66, 0, TAU); g.fill();
      defPoly(g, front ? '#252d35' : '#11151a', [fx - 7, fy + 1.2, fx + 7, fy + 1.2, fx + 4, fy - 3, fx - 4, fy - 3]);
    };
    if (!near) { leg(-spread * 0.52, hubY * 0.55, -spread, 0, 5.5); leg(spread * 0.52, hubY * 0.55, spread * 0.96, 0, 5.5); }
    else leg(-2, hubY * 0.45, -5, 5, 6, true);
  }
  function defSentryGun(g, x, y, s, aim, st) { // automated sentry (twin barrels) or rocket sentry (two launch pods)
    const rk = st.rocket, rgb = st.rgb, rim = st.rim, rec = st.rec || 0, part = st.part;
    if (st.h && !part) { defCached(g, st.h, 'sgun' + (rk ? 1 : 0) + s, x, y, [-70 * s, -80 * s, 72 * s, 14 * s], cg => defSentryGun(cg, 0, 0, s, aim, { rgb, rim, rocket: rk, part: 'base' })); defSentryGun(g, x, y, s, aim, { ...st, h: null, part: 'head' }); return; }
    if (part !== 'head') defShadow(g, x + 4 * s, y + 1, 62 * s, 0.7);
    g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
    if (part !== 'head') {
    defTripod(g, -46, 42, false);
    defBox(g, -15, -54, 30, 11, ['#4a5661', '#1a2026', '#101418']); g.fillStyle = '#56636e'; g.beginPath(); g.ellipse(0, -54, 15, 2.8, 0, 0, TAU); g.fill();
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(220,230,235,.45)'; g.fillRect(-11 + i * 7, -50, 1.3, 1.3); }
    defTripod(g, -46, 42, true);
    defPoly(g, defLG(g, -12, 0, 12, 0, ['#1a2027', '#38434d', '#181d23']), [-12, -54, -8, -72, 8, -72, 12, -54]);
    if (!rk) { // ammo can with a belt into the gun
      defBox(g, -42, -71, 22, 19, ['#585638', DM.olive, DM.oliveD]); defHazard(g, -42, -59, 22, 3); g.fillStyle = 'rgba(255,240,190,.35)'; g.fillRect(-42, -71, 22, 1.2);
      g.fillStyle = '#121410'; g.fillRect(-33, -74, 6, 3);
    } else { // rocket ready-rack box
      defBox(g, -40, -68, 20, 16, ['#4b5560', '#252c33', '#12161a']); defHazard(g, -40, -56, 20, 2.6);
    }
    }
    if (part === 'base') { g.restore(); return; }
    if (!rk) { const fx = defPt(0, 0, 1, 0, -72, aim, -16, 6); g.save(); g.setLineDash([1.6, 1.1]); defLn(g, '#b8943a', 3.2, [-30, -72, -26, -82]); g.beginPath(); g.moveTo(-30, -72); g.quadraticCurveTo(-28, -86, fx[0], fx[1]); g.stroke(); g.restore(); }
    g.translate(0, -72); g.rotate(aim);
    if (rk) { // far pod (above), head, near pod
      const pod = (y0, far, tubes) => {
        defBox(g, -8, y0, 46, 17, far ? ['#2f3842', '#1a2027', '#0e1216'] : ['#5b6772', '#2d363f', '#12171c']);
        g.fillStyle = far ? 'rgba(0,0,0,.35)' : 'rgba(0,0,0,.45)'; g.fillRect(4, y0, 2, 17); g.fillRect(24, y0, 2, 17);
        if (!far) { defHazard(g, -8, y0 + 13, 10, 4); g.fillStyle = 'rgba(230,240,245,.5)'; g.fillRect(-8, y0, 46, 1.1); }
        for (let i = 0; i < 2; i++) { const ty = y0 + 4.3 + i * 8.4;
          g.fillStyle = far ? '#0f1317' : '#1a2026'; g.fillRect(36, ty - 3.6, 4, 7.2);
          if (tubes[i]) { g.fillStyle = far ? '#5a2a20' : '#b8452c'; g.beginPath(); g.moveTo(40, ty - 2.8); g.quadraticCurveTo(46, ty - 2.4, 48, ty); g.quadraticCurveTo(46, ty + 2.4, 40, ty + 2.8); g.closePath(); g.fill();
            if (!far) { g.fillStyle = 'rgba(255,220,190,.6)'; g.fillRect(40, ty - 2.6, 5, 0.9); } }
          else { g.fillStyle = '#050607'; g.beginPath(); g.ellipse(40, ty, 1.6, 2.8, 0, 0, TAU); g.fill(); }
        }
      };
      pod(-25, true, st.tubes.slice(2));
      defPoly(g, defLG(g, 0, -15, 0, 12, ['#5d6a75', '#2a333c', '#11161b']), [-26, -10, -20, -16, 10, -16, 18, -9, 18, 8, 12, 12, -22, 12, -28, 6]);
      pod(-2, false, st.tubes.slice(0, 2));
      g.fillStyle = '#161b20'; defPoly(g, '#161b20', [-6, -20, 8, -20, 11, -15, 8, -11, -6, -11]); defLamp(g, 7, -15.5, 2, rgb, 1);
      defLamp(g, -22, -11, 1.5, rgb, st.blink);
      g.strokeStyle = rim; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-8, -25); g.lineTo(38, -25); g.stroke();
    } else {
      for (const yy of [-4.6, 4.6]) { // far barrel first
        const far = yy < 0, c = far ? ['#2e3740', '#151a1f'] : ['#4e5a65', '#1a2026'];
        defBox(g, 24, yy - 3.8, 29, 7.6, c);
        g.fillStyle = 'rgba(0,0,0,.6)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(28 + i * 5.2, yy - 0.4, 1.05, 0, TAU); g.fill(); }
        defBox(g, 53 - rec * 3, yy - 2, 25, 4, far ? ['#39434c', '#14191d'] : ['#5a6671', '#1b2127']);
        defBox(g, 76 - rec * 3, yy - 3.2, 9, 6.4, far ? ['#2b333b', '#101418'] : ['#46525d', '#151a1f']);
        g.fillStyle = '#07090b'; g.fillRect(79.5 - rec * 3, yy - 3.2, 1.5, 6.4);
        if (!far) { g.fillStyle = 'rgba(225,235,240,.5)'; g.fillRect(24, yy - 3.8, 29, 0.9); g.fillRect(53 - rec * 3, yy - 2, 25, 0.7); }
      }
      defPoly(g, defLG(g, 0, -19, 0, 15, ['#66737e', '#2c353e', '#11161b']), [-30, -11, -24, -19, 12, -19, 25, -11, 27, 8, 19, 15, -25, 15, -33, 7]);
      defPoly(g, '#78858f', [-24, -19, 12, -19, 19, -15, -28, -15]);
      g.fillStyle = 'rgba(0,0,0,.5)'; for (let i = 0; i < 4; i++) defPoly(g, 'rgba(0,0,0,.55)', [-26 + i * 4, -8, -24 + i * 4, -8, -28 + i * 4, 6, -30 + i * 4, 6]);
      g.fillRect(-6, -15, 1, 30); defHazard(g, 2, 8, 16, 3.4);
      defPoly(g, '#141a1f', [9, -19, 22, -19, 26, -13.5, 22, -8, 9, -8]); defLamp(g, 21, -13.5, 2.4, rgb, 1);
      defLamp(g, -24, -12, 1.6, rgb, st.blink);
      g.strokeStyle = rim; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-24, -19.2); g.lineTo(12, -19.2); g.lineTo(25, -11); g.stroke();
    }
    g.restore();
  }
  function defMortarGun(g, x, y, s, elev, st) { // automated mortar: splayed base, turntable, a fat tube on recoil buffers, 8-shell drum
    const rgb = st.rgb, rim = st.rim, rec = st.rec || 0, part = st.part;
    if (st.h && !part) { defCached(g, st.h, 'mgun' + s, x, y + (st.dip || 0) * s, [-72 * s, -36 * s, 76 * s, 14 * s], cg => defMortarGun(cg, 0, 0, s, elev, { rgb, rim, part: 'base' })); defMortarGun(g, x, y, s, elev, { ...st, h: null, part: 'top' }); return; }
    if (part !== 'top') defShadow(g, x + 6 * s, y + 1, 66 * s, 0.7);
    g.save(); g.translate(x, y + (st.dip || 0) * s); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
    if (part !== 'top') {
    for (const [fx, kx, lw, c] of [[-50, -30, 6, DM.ink], [52, 30, 6, DM.ink]]) { defLn(g, c, lw, [0, -22, kx, -12, fx, 0]); defPoly(g, '#12161a', [fx - 9, 1.5, fx + 9, 1.5, fx + 5, -3, fx - 5, -3]); defPoly(g, '#0c0f12', [fx - 3, 1.5, fx + 3, 1.5, fx, 7]); }
    defPoly(g, defLG(g, 0, -30, 0, -4, ['#4c5863', '#222a31', '#0f1317']), [-34, -4, 34, -4, 28, -24, -28, -24]);
    defHazard(g, -26, -10, 52, 3.2); g.fillStyle = 'rgba(225,235,240,.45)'; g.fillRect(-28, -24, 56, 1);
    defBox(g, -17, -33, 34, 9, ['#56626d', '#1d2329']); g.fillStyle = '#62707b'; g.beginPath(); g.ellipse(0, -33, 17, 2.6, 0, 0, TAU); g.fill();
    defLn(g, '#2a3239', 6, [-6, -26, 8, -16]); defLn(g, 'rgba(210,220,226,.5)', 1.6, [-3, -24, 6, -18]);
    g.strokeStyle = rim; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-28, -24.3); g.lineTo(28, -24.3); g.stroke();
    }
    if (part === 'base') { g.restore(); return; }
    g.save(); g.translate(0, -40); g.rotate(elev); // the tube
    for (const yy of [8.5, 13]) { defBox(g, -12, yy - 2.6, 44, 5.2, ['#3d4852', '#161b20']); defBox(g, 30 - rec * 9, yy - 1.4, 16, 2.8, ['#c8d2d8', '#5e6a72']); }
    g.translate(-rec * 9, 0);
    g.fillStyle = defLG(g, 0, -7.5, 0, 7.5, ['#7a8792', '#3a454f', '#1a2026', '#0c0f12']);
    g.beginPath(); g.moveTo(-22, -7.5); g.lineTo(74, -6.4); g.lineTo(74, 6.4); g.lineTo(-22, 7.5); g.closePath(); g.fill();
    for (const bx of [2, 26, 50]) defBox(g, bx, -8, 4, 16, ['#55616b', '#11161a']);
    defBox(g, 72, -8.6, 9, 17.2, ['#6a7681', '#2b343c', '#0f1317']); g.fillStyle = '#050607'; g.beginPath(); g.ellipse(81, 0, 2.2, 6.2, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(230,238,242,.5)'; g.fillRect(-22, -7.4, 94, 1);
    if (st.heat > 0) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = defLG(g, 40, 0, 82, 0, ['rgba(255,120,40,0)', `rgba(255,140,50,${0.5 * st.heat})`]); g.fillRect(40, -7, 42, 14); g.restore(); }
    g.restore();
    defBox(g, -6, -50, 14, 9, ['#3b4650', '#161b20']); defLamp(g, 5, -45.5, 2.1, rgb, 1);
    g.save(); g.translate(-30, -34); // the shell drum
    g.fillStyle = defLG(g, 0, -16, 0, 16, ['#59656f', '#262e36', '#0e1216']); g.beginPath(); g.arc(0, 0, 16, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(225,235,240,.4)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 15.4, -2.6, -0.5); g.stroke();
    for (let i = 0; i < 8; i++) { const a = st.drum + i * TAU / 8; g.fillStyle = '#7d6426'; g.beginPath(); g.arc(Math.cos(a) * 10, Math.sin(a) * 10, 3.6, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,220,140,.7)'; g.beginPath(); g.arc(Math.cos(a) * 10 - 0.8, Math.sin(a) * 10 - 0.8, 1.4, 0, TAU); g.fill(); }
    g.fillStyle = '#12161a'; g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.fill(); defLamp(g, 0, 0, 1.6, rgb, st.blink);
    g.restore();
    g.restore();
  }
  const DEF_HMG_PIV = [5, -46]; // the HMG's pivot on its post (nest units)
  function defHmgNest(g, x, y, s, aim, st, part) { // part 0: back bags and post; 1: the gun; 2: front bags
    const rgb = st.rgb, rim = st.rim, rec = st.rec || 0, heat = st.heat || 0;
    if (st.h && part !== 1) { defCached(g, st.h, 'hmg' + part + s, x, y, [-100 * s, -50 * s, 100 * s, 18 * s], cg => defHmgNest(cg, 0, 0, s, aim, { rgb, rim, blink: -1 }, part)); if (part === 2) { g.save(); g.translate(x, y); g.scale(s, s); defLamp(g, 60, -6, 1.6, rgb, st.blink); g.restore(); } return; }
    g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
    const bags = (y0, n, x0, sp, hh, seed, lit) => { // a row of filled sandbags, each a little different
      const r = rng(seed);
      for (let i = 0; i < n; i++) {
        const bx = x0 + i * sp + (r() - 0.5) * 3, rx = sp * 0.62 + r() * 2, ry = hh / 2 * (0.9 + r() * 0.2), cy = y0 - ry + (r() - 0.5) * 1.5;
        g.fillStyle = defLG(g, 0, cy - ry, 0, cy + ry, lit ? ['#6b6250', '#463f31', '#211d16'] : ['#4a4436', '#2e2a21', '#17150f']);
        g.beginPath(); g.moveTo(bx - rx, cy + ry * 0.2); g.bezierCurveTo(bx - rx, cy - ry * 1.05, bx + rx, cy - ry * 1.15, bx + rx, cy); g.bezierCurveTo(bx + rx * 1.02, cy + ry * 1.1, bx - rx, cy + ry * 1.2, bx - rx, cy + ry * 0.2); g.fill();
        g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(bx + rx * 0.55, cy - ry * 0.7); g.quadraticCurveTo(bx + rx * 0.4, cy, bx + rx * 0.6, cy + ry * 0.75); g.stroke();
        if (lit) { g.strokeStyle = rim; g.lineWidth = 0.7; g.beginPath(); g.moveTo(bx - rx * 0.7, cy - ry * 0.6); g.quadraticCurveTo(bx, cy - ry * 1.12, bx + rx * 0.7, cy - ry * 0.8); g.stroke(); }
      }
    };
    if (part === 2) {
      bags(3, 8, -44, 16.5, 12, 5, false);
      bags(-8, 7, -36, 16.5, 11.5, 9, true);
      if (st.blink >= 0) defLamp(g, 60, -6, 1.6, rgb, st.blink);
      g.restore(); return;
    }
    if (part === 0) {
      defShadow(g, 10, 2, 80, 0.6);
      bags(-6, 3, -40, 16, 11, 3, false);
      defLn(g, '#151a1f', 3.4, [5, -18, -10, 0]); defLn(g, '#151a1f', 3.4, [5, -18, 20, 0]);
      defBox(g, 1.5, -44, 7, 44, ['#46525d', '#1a2026', '#0f1317']); g.fillStyle = 'rgba(225,235,240,.35)'; g.fillRect(1.5, -44, 1, 44);
      g.fillStyle = '#56626d'; g.beginPath(); g.ellipse(5, -44, 6.5, 2, 0, 0, TAU); g.fill();
      g.restore(); return;
    }
    g.translate(DEF_HMG_PIV[0], DEF_HMG_PIV[1]); g.rotate(aim); g.translate(-rec * 2.2, 0);
    // barrel jacket, barrel, flash hider
    defBox(g, 14, -4.6, 58, 9.2, ['#5b6771', '#2a333b', '#11151a']);
    g.fillStyle = 'rgba(0,0,0,.65)'; for (let i = 0; i < 7; i++) g.fillRect(34 + i * 5.4, -2.6, 2.6, 5.2);
    defBox(g, 72 - rec * 3, -2.3, 24, 4.6, ['#5e6a74', '#1b2127']);
    defPoly(g, defLG(g, 0, -4, 0, 4, ['#5a6670', '#1a2026']), [96 - rec * 3, -2.6, 108 - rec * 3, -4.3, 108 - rec * 3, 4.3, 96 - rec * 3, 2.6]);
    g.fillStyle = '#05070a'; g.fillRect(100 - rec * 3, -4, 1.4, 8);
    g.fillStyle = 'rgba(230,238,242,.5)'; g.fillRect(14, -4.6, 58, 0.9);
    if (heat > 0.05) { // the barrel glows as it heats, hottest toward the muzzle
      g.save(); g.globalCompositeOperation = 'lighter'; const hk = heat * heat, c1 = `rgba(255,${Math.round(60 + 110 * hk)},${Math.round(20 + 50 * hk)},`;
      g.fillStyle = defLG(g, 70, 0, 106, 0, [c1 + '0)', c1 + (0.34 * hk).toFixed(3) + ')', c1 + (0.18 * hk).toFixed(3) + ')']); g.fillRect(70, -2.3, 36 - rec * 3, 4.6);
      g.fillStyle = c1 + (0.5 * hk).toFixed(3) + ')'; for (let i = 0; i < 7; i++) g.fillRect(34.8 + i * 5.4, -1.4, 1, 2.8);
      radial(g, 86, 0, 9 * hk, [[0, c1 + (0.16 * hk).toFixed(3) + ')'], [1, c1 + '0)']]); g.restore();
    }
    // receiver, spade grips, ammo can and belt
    defBox(g, -24, -8, 38, 15, ['#64717c', '#2a333b', '#12161b']); defPoly(g, '#7a8792', [-22, -8, 12, -8, 14, -10.5, -20, -10.5]);
    g.fillStyle = '#0b0e11'; g.fillRect(-4, -4, 10, 3); g.fillRect(-30, -6, 6, 3.4); g.fillRect(-30, 2, 6, 3.4); g.fillRect(-31, -6.5, 2.2, 12.4);
    g.fillStyle = 'rgba(0,0,0,.4)'; for (let i = 0; i < 4; i++) g.fillRect(-20 + i * 4, -6, 1.2, 10);
    defBox(g, -16, 7, 19, 14, ['#5c5a3c', DM.olive, DM.oliveD]); defHazard(g, -16, 17.5, 19, 2.6);
    g.save(); g.setLineDash([1.7, 1.1]); g.strokeStyle = '#c09a3e'; g.lineWidth = 3; g.beginPath(); g.moveTo(-6, 7); g.quadraticCurveTo(-4, 2, 2, 4); g.stroke(); g.restore();
    defLamp(g, -20, -4, 1.5, heat > 0.97 ? '255,80,60' : rgb, heat > 0.97 ? st.blink : 1);
    g.strokeStyle = rim; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-20, -10.6); g.lineTo(14, -10.6); g.stroke();
    // the gun shield, seen three-quarter on: its near wing toward us, the barrel through a collar
    defPoly(g, defLG(g, 0, -24, 0, 17, ['#4d5965', '#29323a', '#14191e']), [27, -24, 31, -22, 31, 15, 27, 17]);
    defPoly(g, defLG(g, 15, 0, 28, 0, ['#28313a', '#4a5662', '#333d46']), [27, -24, 15, -20, 15, 20, 27, 17]);
    defPoly(g, '#6d7a85', [27, -24, 31, -22, 19, -18.5, 15, -20]);
    defHazard(g, 15.5, 12, 11, 3.6); defPoly(g, '#080a0c', [16.5, -14, 25, -16, 25, -12, 16.5, -10]);
    g.fillStyle = 'rgba(0,0,0,.5)'; for (const [bx, by] of [[17.5, -17], [24.5, -19], [17.5, 9], [24.5, 9]]) { g.beginPath(); g.arc(bx, by, 1, 0, TAU); g.fill(); }
    g.fillStyle = defLG(g, 0, -6, 0, 6, ['#6c7984', '#232b33']); g.beginPath(); g.ellipse(21, 0, 3.2, 5.8, 0, 0, TAU); g.fill();
    g.strokeStyle = rim; g.lineWidth = 0.9; g.beginPath(); g.moveTo(15, -20); g.lineTo(27, -24); g.lineTo(31, -22); g.stroke();
    g.restore();
  }

  function defAtNest(g, x, y, s, aim, st) { // Anchor Cannon: trail legs and spades, low armoured carriage, long gun with muzzle brake and shield
    const rgb = st.rgb, rim = st.rim, rec = st.rec || 0, part = st.part;
    if (st.h && !part) { defCached(g, st.h, 'atb' + s, x - (st.kick || 0) * s, y, [-90 * s, -36 * s, 110 * s, 20 * s], cg => defAtNest(cg, 0, 0, s, aim, { rgb, rim, part: 'base' })); defAtNest(g, x, y, s, aim, { ...st, h: null, part: 'gun' }); return; }
    if (part !== 'gun') defShadow(g, x + 10 * s, y + 1, 96 * s, 0.75);
    g.save(); g.translate(x - (st.kick || 0) * s, y); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
    if (part !== 'gun') {
    for (const [k, fx, fy, lw, c] of [[0, -74, -1, 7, '#14181d'], [1, 46, 0, 6, '#14181d'], [2, -56, 4, 7.5, '#29313a']]) {
      defLn(g, c, lw, [k === 1 ? 14 : -10, -14, fx, fy]); if (k !== 1) defLn(g, 'rgba(190,205,212,.3)', 1, [-10, -16, fx + 1, fy - 3]);
      defPoly(g, k === 2 ? '#2f3841' : '#151a1f', [fx - 6, fy - 4, fx + 6, fy - 4, fx + 3, fy + 6, fx - 3, fy + 6]);
    }
    defPoly(g, defLG(g, 0, -28, 0, -4, ['#5c6874', '#28313a', '#11151a']), [-30, -4, 32, -4, 26, -24, -24, -24]);
    for (const wx of [-16, 18]) { g.fillStyle = defLG(g, wx - 9, -9, wx + 9, 9, ['#3c4650', '#14181d']); g.beginPath(); g.arc(wx, -6, 9, 0, TAU); g.fill(); g.fillStyle = '#5a6670'; g.beginPath(); g.arc(wx, -6, 3, 0, TAU); g.fill(); }
    defHazard(g, -24, -14, 48, 3.2);
    g.fillStyle = 'rgba(225,235,240,.4)'; g.fillRect(-24, -24, 50, 1);
    }
    if (part === 'base') { g.restore(); return; }
    defLamp(g, 22, -19, 1.7, rgb, st.blink);
    g.translate(0, -32); g.rotate(aim);
    const R = rec * 16;
    // barrel with muzzle brake and recoil cylinder
    g.fillStyle = defLG(g, 0, -6, 0, 6, ['#76838e', '#36414b', '#161b20', '#0c0f12']);
    g.beginPath(); g.moveTo(-4 - R, -6); g.lineTo(128 - R, -4.2); g.lineTo(128 - R, 4.2); g.lineTo(-4 - R, 6); g.closePath(); g.fill();
    g.fillStyle = 'rgba(235,242,246,.45)'; g.fillRect(-4 - R, -6, 132, 0.9);
    for (const bx of [44, 84]) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(bx - R, -5.4, 1.2, 10.8); }
    defBox(g, 126 - R, -7.5, 20, 15, ['#66727d', '#2a333b', '#0f1317']); g.fillStyle = '#050607'; g.fillRect(131 - R, -7.5, 2.4, 15); g.fillRect(138 - R, -7.5, 2.4, 15);
    defBox(g, -2, -14, 62, 7, ['#55616c', '#1f262d']); defBox(g, 58, -12.6, 20 - R * 0.9, 4.2, ['#d0d9de', '#6b767e']);
    defBox(g, -26, -10, 36, 20, ['#5c6873', '#262e36', '#10141a']);
    defBox(g, -40 - R, -9, 18, 18, ['#525e69', '#1d242a']); g.fillStyle = '#0b0e11'; g.fillRect(-44 - R, -3, 5, 6);
    defHazard(g, -38 - R, 5, 14, 2.6);
    // the shield: a broad angled plate with a hazard band and a sight window
    defPoly(g, defLG(g, 26, 0, 40, 0, ['#232a31', '#56636e', '#1c2228']), [27, -32, 37, -29, 38, 16, 28, 19]);
    defPoly(g, defLG(g, 14, 0, 28, 0, ['#252d35', '#47535f', '#323c45']), [27, -32, 14, -27, 14, 22, 28, 19]);
    defPoly(g, '#6a7782', [27, -32, 37, -29, 26, -24.5, 14, -27]); defHazard(g, 14.5, 12, 13, 4);
    defPoly(g, '#0a0c0f', [16, -20, 26, -23, 26, -18, 16, -15]); g.fillStyle = defLG(g, 0, -7, 0, 7, ['#6c7984', '#232b33']); g.beginPath(); g.ellipse(20.5, 0, 3.6, 7, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(0,0,0,.5)'; for (const [bx, by] of [[17, -22], [24.5, -25], [17, 8], [24.5, 8]]) { g.beginPath(); g.arc(bx, by, 1, 0, TAU); g.fill(); }
    g.strokeStyle = rim; g.lineWidth = 0.9; g.beginPath(); g.moveTo(14, -27); g.lineTo(27, -32); g.lineTo(37, -29); g.stroke();
    defBox(g, -12, -22, 18, 8, ['#46525d', '#161b20']); defLamp(g, 5, -18, 2.2, rgb, 1);
    defLn(g, '#1a2026', 2.4, [-8, 9, -14, 13]); // the elevation handwheel
    g.strokeStyle = defLG(g, -20, 7, -8, 19, ['#8d9aa4', '#2a333b']); g.lineWidth = 1.6; g.beginPath(); g.arc(-14, 13, 5.4, 0, TAU); g.stroke();
    g.lineWidth = 0.9; g.beginPath(); for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + rec * 3; g.moveTo(-14, 13); g.lineTo(-14 + Math.cos(a) * 5, 13 + Math.sin(a) * 5); } g.stroke();
    g.strokeStyle = rim; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-2 - R, -6.2); g.lineTo(126 - R, -4.6); g.stroke();
    g.restore();
  }
  function defPylon(g, x, y, s, st) { // Stormrod: tripod, capacitor housing, insulator stack, glowing coil, corona ring and crown
    const rgb = st.rgb, rim = st.rim, ch = st.charge || 0, ark = st.arc || '150,255,200', part = st.part;
    if (st.h && !part) { defCached(g, st.h, 'pyl' + s, x, y, [-66 * s, -198 * s, 80 * s, 16 * s], cg => defPylon(cg, 0, 0, s, { rgb, rim, part: 'base' })); defPylon(g, x, y, s, { ...st, h: null, part: 'live' }); return; }
    const B = part !== 'live', Lv = part !== 'base';
    if (B) defShadow(g, x + 6 * s, y + 1, 70 * s, 0.75);
    g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = 'round'; g.lineJoin = 'round';
    if (B) defTripod(g, -30, 44, false);
    for (const sx of [-1, 1]) { // capacitor cans either side, cabled into the housing
      const cx = sx * 25; if (B) { defBox(g, cx - 7, -60, 14, 34, sx < 0 ? ['#3c4650', '#1a2026', '#0d1013'] : ['#4f5b66', '#232b33', '#0f1317']);
      g.fillStyle = sx < 0 ? '#4a5560' : '#66737e'; g.beginPath(); g.ellipse(cx, -60, 7, 2.2, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(0,0,0,.4)'; for (let i = 0; i < 3; i++) g.fillRect(cx - 7, -52 + i * 8, 14, 1);
      defLn(g, '#14181c', 2.2, [cx, -62, cx - sx * 4, -70, sx * 12, -72]); }
      if (Lv) defLamp(g, cx + 3, -45, 1.4, rgb, sx < 0 ? st.blink : 1 - st.blink);
    }
    if (B) {
    defBox(g, -16, -78, 32, 52, ['#5f6b76', '#2b343c', '#10141a']);
    for (let i = 0; i < 6; i++) defBox(g, -19, -74 + i * 7, 38, 2.6, ['#74818c', '#1b2127']);
    defHazard(g, -16, -31, 32, 4); g.fillStyle = 'rgba(230,240,245,.45)'; g.fillRect(-16, -78, 32, 1);
    defTripod(g, -30, 44, true);
    }
    for (let i = 0; i < 7; i++) { // insulator discs
      const yy = -84 - i * 7.5, rr = 17 - i * 0.6; if (B) { defBox(g, -5, yy - 7.5, 10, 7.5, ['#3a444e', '#14191e']);
      g.fillStyle = defLG(g, 0, yy - 3.5, 0, yy + 3.5, ['#a5b2bb', '#47535d', '#151a1f']); g.beginPath(); g.ellipse(0, yy, rr, 3.6, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(240,248,252,.5)'; g.beginPath(); g.ellipse(-1.5, yy - 1.6, rr * 0.65, 0.9, 0, 0, TAU); g.fill(); }
      if (Lv && ch > 0.1) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${ark},${0.22 * ch})`; g.lineWidth = 1; g.beginPath(); g.ellipse(0, yy, rr, 3.6, 0, 0, Math.PI); g.stroke(); g.restore(); }
    }
    if (B) {
    defBox(g, -10, -168, 20, 32, ['#3e2c1d', '#1c130c']); // the coil
    g.strokeStyle = '#c9823e'; g.lineWidth = 1.8; for (let i = 0; i < 10; i++) { g.beginPath(); g.moveTo(-10, -139 - i * 2.9); g.lineTo(10, -141.5 - i * 2.9); g.stroke(); }
    g.strokeStyle = 'rgba(255,214,166,.6)'; g.lineWidth = 0.6; for (let i = 0; i < 10; i++) { g.beginPath(); g.moveTo(-8, -139.7 - i * 2.9); g.lineTo(1, -140.8 - i * 2.9); g.stroke(); }
    }
    if (Lv && ch > 0) { g.save(); g.globalCompositeOperation = 'lighter'; radial(g, 0, -152, 26, [[0, `rgba(${ark},${0.4 * ch})`], [1, `rgba(${ark},0)`]]); g.fillStyle = `rgba(${ark},${0.5 * ch})`; for (let i = 0; i < 10; i++) g.fillRect(-10, -138.4 - i * 2.9, 20, 1); g.restore(); }
    if (B) {
    const ring = (yy, rr, ry, lw) => { g.strokeStyle = defLG(g, 0, yy - ry - 3, 0, yy + ry + 3, ['#b2bec6', '#4a5660', '#151a1f']); g.lineWidth = lw; g.beginPath(); g.ellipse(0, yy, rr, ry, 0, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(240,248,252,.6)'; g.lineWidth = 1; g.beginPath(); g.ellipse(0, yy - lw * 0.3, rr - 1, ry - 0.6, 0, Math.PI * 1.06, Math.PI * 1.94); g.stroke(); };
    ring(-133, 22, 5, 4); ring(-172, 30, 7.5, 6);
    defLn(g, '#1d242a', 4, [0, -166, 0, -180]);
    g.fillStyle = defLG(g, -8, -192, 8, -176, ['#dce4e9', '#5f6c77', '#151a1f']); g.beginPath(); g.arc(0, -184, 9, 0, TAU); g.fill();
    g.strokeStyle = rim; g.lineWidth = 0.9; g.beginPath(); g.moveTo(16, -78); g.lineTo(16, -26); g.moveTo(7, -190); g.quadraticCurveTo(9.5, -184, 7, -178); g.stroke();
    }
    if (Lv) {
    g.save(); g.globalCompositeOperation = 'lighter';
    radial(g, 0, -184, 18 + 34 * ch, [[0, `rgba(240,255,250,${0.3 + 0.6 * ch})`], [0.25, `rgba(${ark},${0.22 + 0.4 * ch})`], [1, `rgba(${ark},0)`]]);
    if (ch > 0) { g.strokeStyle = `rgba(${ark},${0.5 * ch})`; g.lineWidth = 1.5; g.beginPath(); g.ellipse(0, -172, 30, 7.5, 0, 0, TAU); g.stroke(); }
    g.restore();
    }
    g.restore();
  }


  /* ---- sentry: the gun tracks the next bug with its targeting laser and hoses it, brass spilling behind the tripod ---- */
  const DEF_SEN = [{ d: 0.45, x: 0.28, y: 222, v: 125 }, { d: 1.4, x: 0.62, y: 200, v: 105 }, { d: 2.35, x: 0.4, y: 213, v: 118 }, { d: 3.3, x: 0.72, y: 206, v: 110 }, { d: 4.25, x: 0.16, y: 227, v: 128 }].sort((a, b) => a.y - b.y);
  function defSentryScene(g, h, t, u, T) {
    const w = h.w, P = h.sc.P, rgb = h.sc.rgb, rim = defRim(h), S = 1.78, tx = w * 0.14, gy = DEF_G, py = gy - 72 * S, RATE = 16, N = Math.round(P * RATE);
    DEF_X0 = tx + 92 * S;
    const at = Tq => defGunner(Tq, P, DEF_SEN, w, tx, py, 0.17), now = at(T), k0 = Math.floor(T * RATE), fa = T - k0 / RATE;
    const muz = (aim, j) => defPt(tx, py, S, 0, 0, aim, 86, j % 2 ? 4.6 : -4.6);
    defPile(g, tx - 50 * S, gy + 1, 50 * S, 22, 31);
    defPackDraw(g, h, T, P, DEF_SEN, w, now.cur, now.on ? 0.2 + 0.4 * (k0 % 2) : 0);
    const aim = now.aim + (now.on ? Math.sin(T * 97) * 0.007 : 0), fk = now.on ? 1 - fa * RATE * 1.6 : 0;
    if (fk > 0) { const m = muz(aim, k0); defGlow(g, m[0] - 20, gy, 90, 12, '255,170,80', 0.32 * fk); }
    defSentryGun(g, tx, gy, S, aim, { h, rgb, rim, rec: now.on ? 1 - fa * RATE : 0, blink: 0.5 + 0.5 * Math.sin(t * 6) });
    if (now.cur) { // targeting laser and lock brackets
      const sp = defPt(tx, py, S, 0, 0, aim, 23, -13.5), c = now.cur;
      g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rgb},.32)`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(sp[0], sp[1]); g.lineTo(c.x, c.cy); g.stroke(); g.restore();
      defBrackets(g, c.x, c.cy, 25 * c.s, 15 * c.s, rgb, (now.on ? 0.75 : 0.45) + 0.25 * Math.sin(t * 14));
    }
    for (let j = k0 - 22; j <= k0; j++) { // every round of the last 1.4 s: brass, tracer, hit
      const tj = j / RATE, a = T - tj, sj = j === k0 ? now : at(defMod(tj, P)); if (!sj.on) continue;
      const jj = defMod(j, N), ep = defPt(tx, py, S, 0, 0, sj.aim, 6, 13);
      defBrass(g, ep[0], ep[1], a, 500 + jj, gy + 1 + (jj % 4), S * 0.9, 1.35, false, [-14, -46, -40, -50]);
      const m = muz(sj.aim, j), r = rng(900 + jj), c = sj.cur, hx = c.x + (r() - 0.5) * 14 * c.s, hy = c.cy + (r() - 0.5) * 9 * c.s, fl = Math.hypot(hx - m[0], hy - m[1]) / 1900, p = a / fl;
      if (p < 1.1) { const p0 = Math.max(0, p - 0.4), p1 = Math.min(1, p); streak(g, m[0] + (hx - m[0]) * p0, m[1] + (hy - m[1]) * p0, m[0] + (hx - m[0]) * p1, m[1] + (hy - m[1]) * p1, j % 3 ? '255,190,110' : '255,236,170', j % 3 ? 1 : 1.8); }
      const ha = a - fl;
      if (ha >= 0 && ha < 0.05) { g.save(); g.globalCompositeOperation = 'lighter'; radial(g, hx, hy, 7, [[0, 'rgba(255,240,190,.9)'], [1, 'rgba(255,170,60,0)']]); g.restore(); }
      if (jj % 2 === 0) defIchor(g, hx, hy, ha, 700 + jj, 4, 70, 1);
    }
    if (fk > 0) defMuzzle(g, ...muz(aim, k0), aim, S * 0.85, k0, fk);
  }

  /* ---- mortar: an automated mortar lobs shells in high arcs that burst among a pack further out ---- */
  const DEF_MOR = [{ t: 0.1, f: 0.6, y: 205 }, { t: 1.75, f: 0.86, y: 199 }, { t: 3.4, f: 0.4, y: 211 }];
  const DEF_MOR_BUGS = [{ k: 0, dx: -12, dy: -5, v: 70 }, { k: 0, dx: 16, dy: 4, v: 78 }, { k: 1, dx: -16, dy: 2, v: 74 }, { k: 1, dx: 12, dy: -4, v: 66 },
    { k: 2, dx: -14, dy: 3, v: 80 }, { k: 2, dx: 18, dy: -4, v: 72 }];
  function defMortarTraj(M, I, F) { // a ballistic arc from M to I in F s that peaks near the top of the frame
    const Ay = 22, H1 = Math.max(4, M[1] - Ay), H2 = Math.max(4, I[1] - Ay), G = ((Math.sqrt(2 * H1) + Math.sqrt(2 * H2)) / F) ** 2, vy = -Math.sqrt(2 * G * H1);
    return tau => [M[0] + (I[0] - M[0]) * tau / F, M[1] + vy * tau + G * tau * tau / 2, Math.atan2(vy + G * tau, (I[0] - M[0]) / F)];
  }
  function defMortarShots(h, T, tx, gy, S, F) { // each shot: target, muzzle, the arc and its launch angle (the tube is laid along it)
    const w = h.w, P = h.sc.P;
    return DEF_MOR.map((s, k) => {
      const I = [defX(s.f, w), s.y]; let e = -1.05, M, tr;
      for (let it = 0; it < 2; it++) { M = defPt(tx, gy, S, 0, -40, e, 84, 0); tr = defMortarTraj(M, I, F); e = tr(0)[2]; }
      return { s, k, M, I, tr, e, a: defAfter(T, s.t, P), ai: defAfter(T, s.t + F, P) };
    });
  }
  function defMortarScene(g, h, t, u, T) {
    const w = h.w, P = h.sc.P, rgb = h.sc.rgb, rim = defRim(h), S = 1.62, tx = w * 0.13, gy = DEF_G, F = 1.5;
    DEF_X0 = tx + 70 * S;
    const shots = defMortarShots(h, T, tx, gy, S, F);
    let kl = 0, al = 1e9; shots.forEach((o, k) => { if (o.a < al) { al = o.a; kl = k; } });
    const el = defLerp(shots[kl].e, shots[(kl + 1) % shots.length].e, sm((al - 0.55) / 0.5)), rec = al < 0.6 ? Math.exp(-al * 9) * cl(al / 0.02) : 0;
    for (const o of shots) { // craters, and the target ring the mortar lays before each shell lands
      const ls = defLane(o.I[1]);
      if (o.ai < 3) { g.fillStyle = `rgba(10,8,6,${0.55 * cl(1 - o.ai / 3)})`; g.beginPath(); g.ellipse(o.I[0], o.I[1] + 1, 26 * ls * cl(o.ai / 0.15), 4.2 * ls, 0, 0, TAU); g.fill(); }
      const pre = o.a < F ? o.a : defBefore(T, o.s.t, P) > -0.5 ? 0 : -1;
      if (pre >= 0) { const k = sm(pre / 0.3) * (1 - sm((pre - F + 0.08) / 0.08)), pl = 0.6 + 0.4 * Math.sin(t * 14), rr = 24 * ls * (1.25 - 0.25 * pre / F);
        g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rgb},${0.75 * k * pl})`; g.lineWidth = 1.3;
        g.beginPath(); g.ellipse(o.I[0], o.I[1], rr, rr * 0.2, 0, 0, TAU); g.stroke();
        g.lineWidth = 1.6; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(o.I[0] + sx * (rr + 4), o.I[1]); g.lineTo(o.I[0] + sx * (rr + 11), o.I[1]); g.stroke(); }
        defGlow(g, o.I[0], o.I[1], rr, rr * 0.2, rgb, 0.18 * k); g.restore(); }
    }
    const bugs = DEF_MOR_BUGS.map((b, i) => ({ b, i, y: shots[b.k].I[1] + b.dy })).sort((p, q) => p.y - q.y);
    for (const { b, i, y } of bugs) { // the pack walks into the bursts and is thrown
      const o = shots[b.k], s = defLane(y), dx = o.I[0] + b.dx * s, d = o.s.t + F, bf = defBefore(T, d, P), af = defAfter(T, d, P), pre = (w + 46 * s - dx) / b.v;
      if (af < 2.1) defDying(g, h, dx + b.dx * s * 1.2, y, s, af, { kx: Math.sign(b.dx) * (26 + (i % 3) * 8) * s, up: (30 + (i % 3) * 12) * s, spin: 1, spinT: 0.3, fly: 0.75, life: 2.1, seed: 80 + i });
      if (bf < 0 && bf > -pre) { const x = dx - bf * b.v; defBug(g, h, x, y, s, x * 0.17 / s); }
    }
    defMortarGun(g, tx, gy, S, el, { h, rgb, rim, rec, drum: (kl + sm(al / 0.45)) * TAU / 8, blink: 0.5 + 0.5 * Math.sin(t * 5), dip: rec * 1.5, heat: al < 1.2 ? 0.8 * (1 - al / 1.2) : 0 });
    const lg = g;
    for (const o of shots) if (o.ai < 2.6) defBoom(g, o.I[0], o.I[1] - 2, o.ai, 15.5 * defLane(o.I[1]), 70 + o.k, 1.15, 2.6);
    for (const o of shots) {
      const a = o.a, e = o.e;
      if (a < 1.6) { // muzzle smoke rolling off and dust kicked up round the base plate
        for (let i = 0; i < 4; i++) { const ag = a - i * 0.04; if (ag < 0) continue; const dd = (10 + ag * 30) * (1 + i * 0.35); smokePuff(lg, o.M[0] + Math.cos(e) * dd + ag * 18, o.M[1] + Math.sin(e) * dd - ag * 8, 8 + ag * 20 + i * 2, 0.42 * cl(1 - ag / 1.6), '168,158,146'); }
        if (a < 1) for (let i = 0; i < 7; i++) { const sx = (i - 3) / 3; lg.save(); lg.translate(tx + sx * (40 + a * 70) * S * 0.6, gy - 2); lg.scale(1.5, 0.55); smokePuff(lg, 0, 0, 9 + a * 16, 0.32 * (1 - a), '128,110,94'); lg.restore(); }
      }
      if (a < F + 1.4) { defTrailLine(lg, o.tr, Math.min(a, F) + Math.max(0, a - F), F, 1.3, 2.4, 9, '186,178,166', 0.3); defTrail(lg, o.tr, Math.min(a, F), F, 20, 1.3, 5, 12, '178,170,160', 0.22, 7, -4); }
    }
    for (const o of shots) {
      const a = o.a;
      if (a < 0.14) { const m = o.M; defMuzzle(g, m[0], m[1], o.e, S * 1.6, 33 + o.k, 1 - a / 0.14); g.save(); g.globalCompositeOperation = 'lighter'; radial(g, m[0], m[1], 90, [[0, `rgba(255,190,110,${0.4 * (1 - a / 0.14)})`], [1, 'rgba(255,120,40,0)']]); g.restore(); }
      if (o.ai < 1.2) defShards(g, o.I[0], o.I[1] - 6, o.ai, 140 + o.k, 7, defLane(o.I[1]) * 0.8);
      if (a < F) {
        const p = o.tr(a);
        g.save(); g.setLineDash([3, 5]); g.lineDashOffset = -t * 30; g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rgb},${0.32 * cl(a / 0.2)})`; g.lineWidth = 1; g.beginPath(); // the plotted arc ahead of the shell
        for (let i = 0; i <= 14; i++) { const q = o.tr(a + (F - a) * i / 14); i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]); } g.stroke(); g.restore();
        const q = o.tr(Math.max(0, a - 0.07)); streak(g, q[0], q[1], p[0], p[1], '255,214,150', 1.8);
        g.save(); g.translate(p[0], p[1]); g.rotate(p[2]);
        g.globalCompositeOperation = 'lighter'; radial(g, -6, 0, 14, [[0, 'rgba(255,205,130,.8)'], [1, 'rgba(255,120,40,0)']]);
        g.globalCompositeOperation = 'source-over'; g.fillStyle = defLG(g, 0, -3.4, 0, 3.4, ['#5b646c', '#22282e', '#0c0f12']); g.beginPath(); g.moveTo(9, 0); g.quadraticCurveTo(7, -3.4, 0, -3.4); g.lineTo(-6, -2.6); g.lineTo(-6, 2.6); g.lineTo(0, 3.4); g.quadraticCurveTo(7, 3.4, 9, 0); g.fill();
        g.fillStyle = '#1a1f24'; g.fillRect(-10, -3.6, 4, 7.2); g.fillStyle = `rgba(${rgb},.9)`; g.fillRect(1, -3.3, 1.4, 6.6); g.fillStyle = 'rgba(255,250,230,.95)'; g.fillRect(-11, -1, 2, 2);
        g.restore();
      }
    }
  }

  /* ---- rocket sentry: twin launch pods lock an armoured brute and hit it three times, smoke trails hanging in the air ---- */
  const DEF_RS = [1.2, 2.8, 4.4], DEF_RS_F = 0.42, DEF_RS_TUBE = [[48, 2.3], [48, -20.7], [48, 10.7], [48, -12.3]];
  function defRocketScene(g, h, t, u, T) {
    const w = h.w, P = h.sc.P, rgb = h.sc.rgb, rim = defRim(h), S = 1.72, tx = w * 0.12, gy = DEF_G, py = gy - 72 * S, by = 214, bs = defLane(by) * 1.12;
    const hits = DEF_RS.map(s => s + DEF_RS_F), death = hits[2], xs = Math.max(0.64 * w, tx + 190 * S), v = 150, te = (w + 110 - xs) / v;
    const bx = T2 => { let x = T2 < te ? w + 110 - v * T2 : xs - 12 * (T2 - te); for (const ht of hits) if (T2 > ht) x += 18 * (1 - Math.exp(-(T2 - ht) * 7)); return x; };
    const hitPt = T2 => [bx(T2) - 17 * bs, by - 13 * bs];
    const alive = T < death, x = bx(Math.min(T, death)), cy = by - 12 * bs, ad = defAfter(T, death, P);
    const aimAt = (px2, py2) => Math.atan2(py2 - py, px2 - tx);
    let aim = alive ? aimAt(x - 10 * bs, cy) : defLerp(aimAt(bx(death), cy), 0.04, sm((ad - 0.6) / 1));
    if (!alive && ad > P - death) aim = aimAt(bx(T), cy);
    if (ad < 2.4) { defDying(g, h, bx(death) + 8, by, bs, ad, { big: true, kx: 40, up: 34, spin: 1, fly: 0.6, life: 2.4, seed: 61, burn: 1 }); defBoom(g, bx(death) - 10, by - 16, ad, 38, 77, 1.4, 2.6); if (ad < 1.2) defFire(g, bx(death) - 30, bx(death) + 40, by + 2, 26 * (1 - ad / 1.2), t, 1 - ad / 1.2, 5); }
    if (alive) {
      let fl = 0; for (const ht of hits) { const a = T - ht; if (a >= 0 && a < 0.16) fl = Math.max(fl, 1 - a / 0.16); }
      defBug(g, h, x, by, bs, x * 0.12 / bs, { big: true, flash: fl, fcol: 'rgba(255,220,180,.9)' });
      for (let j = 0; j < 2; j++) { const a = T - hits[j]; if (a > 0.1) { const hp = hitPt(T), ox = 4 + j * 9, oy = 3 - j * 9; // glowing breaches in the armour
        g.save(); g.globalCompositeOperation = 'lighter'; radial(g, hp[0] + ox, hp[1] + oy, 9, [[0, `rgba(255,170,70,${0.7 + 0.3 * Math.sin(t * 9 + j)})`], [1, 'rgba(255,80,20,0)']]); g.restore();
        const sm2 = (t * 16 + j * 9) % 26; smokePuff(g, hp[0] + ox + 3, hp[1] + oy - 6 - sm2, 5 + sm2 * 0.35, 0.3 * (1 - sm2 / 26), '70,66,62'); } }
      if (T > 0.4) { const nx = DEF_RS.find(s => s > T), pv = [...DEF_RS].reverse().find(s => s <= T), p0 = pv == null ? 0.4 : pv + 0.25, k = nx == null ? 1 : sm((T - p0) / (nx - p0));
        defBrackets(g, x + 4 * bs, cy, 30 * bs, 18 * bs, rgb, 0.75 + 0.25 * Math.sin(t * 16));
        g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rgb},.85)`; g.lineWidth = 1.8; g.beginPath(); g.arc(x - 6 * bs, cy, 9 * bs, -Math.PI / 2, -Math.PI / 2 + TAU * k); g.stroke();
        g.fillStyle = `rgba(${rgb},.9)`; g.fillRect(x - 6 * bs - 1, cy - 1, 2, 2); g.restore(); }
    }
    for (let j = 0; j < 2; j++) { const a = defAfter(T, hits[j], P); if (a < 3) { const hp = hitPt(hits[j]); defBoom(g, hp[0], hp[1], a, 18, 60 + j, 1, 2.2); defShards(g, hp[0], hp[1], a, 90 + j, 7, 1.3); if (a < 0.4) defSparks(g, hp[0], hp[1], a, 30 + j, 10, 1.3); } }
    if (ad < 1.8) defShards(g, bx(death), by - 18, ad, 95, 14, 1.8);
    defSentryGun(g, tx, gy, S, aim, { h, rgb, rim, rocket: true, tubes: [0, 1, 2, 3].map(i => !(i < 3 && T >= DEF_RS[i] && T < P - 0.12)), blink: 0.5 + 0.5 * Math.sin(t * 6) });
    for (let j = 0; j < 3; j++) { // rockets: a back blast, a hot exhaust, smoke trails that hang and drift
      const a = defAfter(T, DEF_RS[j], P); if (a > DEF_RS_F + 2) continue;
      const aim0 = aimAt(bx(DEF_RS[j]) - 10 * bs, cy), M = defPt(tx, py, S, 0, 0, aim0, ...DEF_RS_TUBE[j]), H = hitPt(hits[j]);
      const path = tau => { const p = Math.pow(cl(tau / DEF_RS_F), 1.3); return [M[0] + (H[0] - M[0]) * p, M[1] + (H[1] - M[1]) * p - 16 * Math.sin(Math.PI * p)]; };
      defTrail(g, path, Math.min(a, DEF_RS_F), DEF_RS_F, 64, 2, 3.6, 14, '184,186,190', 0.5, 7, -9);
      if (a < 0.7) { const bb = defPt(tx, py, S, 0, 0, aim0, -14, DEF_RS_TUBE[j][1]); for (let i = 0; i < 3; i++) smokePuff(g, bb[0] - a * (50 + i * 20), bb[1] - a * (10 + i * 12), 7 + a * 34, 0.45 * (1 - a / 0.7), '176,176,176'); if (a < 0.09) defMuzzle(g, M[0], M[1], aim0, S, 7 + j, 1 - a / 0.09); }
      if (a < DEF_RS_F) {
        const p = path(a), q = path(Math.max(0, a - 0.05)), r2 = path(a + 0.01), an = Math.atan2(r2[1] - p[1], r2[0] - p[0]);
        streak(g, q[0], q[1], p[0], p[1], '255,200,130', 2.4);
        g.save(); g.translate(p[0], p[1]); g.rotate(an); g.scale(1.35, 1.35); g.globalCompositeOperation = 'lighter';
        const fl = 0.8 + 0.2 * Math.sin(t * 60 + j);
        g.fillStyle = defLG(g, -30, 0, -5, 0, ['rgba(255,120,40,0)', `rgba(255,200,120,${0.85 * fl})`, 'rgba(255,255,230,1)']); g.beginPath(); g.moveTo(-5, -2.6); g.lineTo(-30 * fl, 0); g.lineTo(-5, 2.6); g.closePath(); g.fill();
        radial(g, -6, 0, 14, [[0, 'rgba(255,220,150,.75)'], [1, 'rgba(255,120,40,0)']]);
        g.globalCompositeOperation = 'source-over'; g.fillStyle = defLG(g, 0, -2, 0, 2, ['#5a646d', '#20262c']); g.fillRect(-5, -2, 13, 4); g.fillStyle = '#b8452c'; g.beginPath(); g.moveTo(8, -2); g.lineTo(13, 0); g.lineTo(8, 2); g.closePath(); g.fill();
        g.fillStyle = '#12161a'; g.beginPath(); g.moveTo(-5, -2); g.lineTo(-9, -4.5); g.lineTo(-2, -2); g.moveTo(-5, 2); g.lineTo(-9, 4.5); g.lineTo(-2, 2); g.fill(); g.restore();
      }
    }
  }
  function defShards(g, x, y, a, seed, n, s) { // armour plates blown off a hit
    if (a < 0 || a > 1.6) return; const r = rng(seed);
    for (let i = 0; i < n; i++) {
      const an = -Math.PI / 2 + (r() - 0.35) * 2.4, v = (60 + r() * 120) * s, px = x + Math.cos(an) * v * a, py = Math.min(y + 22 * s + r() * 8, y + Math.sin(an) * v * a + 360 * a * a), sz = (2 + r() * 3) * s;
      g.save(); g.globalAlpha *= cl((1.6 - a) / 0.4); g.translate(px, py); g.rotate(r() * 6 + a * (r() - 0.5) * 20);
      defPoly(g, '#1a1310', [-sz, -sz * 0.5, sz * 0.8, -sz * 0.7, sz, sz * 0.4, -sz * 0.6, sz * 0.6]);
      if (a < 0.6) { g.fillStyle = `rgba(255,150,60,${0.8 * (1 - a / 0.6)})`; g.fillRect(-sz * 0.6, -sz * 0.6, sz * 1.2, sz * 0.35); }
      g.restore();
    }
  }
  function defFire(g, x0, x1, base, hgt, t, k, seed) { // licking flames built from the shared fire sprites
    if (k <= 0) return; const r = rng(seed), n = Math.max(4, (x1 - x0) / 6 | 0);
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(0, base); g.scale(1, 1);
    radial(g, (x0 + x1) / 2, 0, (x1 - x0) * 0.7, [[0, `rgba(255,130,40,${0.25 * k})`], [1, 'rgba(255,90,20,0)']]);
    for (let i = 0; i < n * 2; i++) {
      const x = x0 + r() * (x1 - x0), per = 0.45 + r() * 0.35, ph = (t / per + r()) % 1, hh = hgt * k * (0.55 + 0.45 * r()), sz = (5 + r() * 6) * (1 - ph * 0.55) * (0.5 + 0.5 * k);
      g.globalAlpha = (1 - ph) * (0.5 + 0.5 * k); psDraw(g, sprFire(false, ph < 0.35, i % 3), x + Math.sin(t * 5 + i) * 2 - sz, -ph * hh - sz * 0.8, sz * 2, sz * 2);
    }
    g.restore();
  }
  /* ---- HMG nest: a trooper on a shielded heavy MG behind sandbags cuts down a rush; the barrel heats, overheats, vents steam, resumes ---- */
  const DEF_HMG = [{ d: 0.5, x: 0.45, y: 204, v: 130 }, { d: 1.2, x: 0.2, y: 222, v: 140 }, { d: 1.95, x: 0.62, y: 196, v: 120 }, { d: 2.7, x: 0.32, y: 214, v: 134 }, { d: 4.55, x: 0.06, y: 226, v: 118 }, { d: 5.2, x: 0.52, y: 200, v: 126 }].sort((a, b) => a.y - b.y);
  const DEF_HMG_C = [3.05, 4.2]; // overheated: the gun is silent and vents steam
  function defHmgHeat(T, P) { const c0 = DEF_HMG_C[0], c1 = DEF_HMG_C[1]; if (T >= c0 && T < c1) return 1 - 0.85 * sm((T - c0) / (c1 - c0)); return 0.15 + 0.85 * defAfter(T, c1, P) / (P - c1 + c0); }
  function defHmgScene(g, h, t, u, T) {
    const w = h.w, P = h.sc.P, rgb = h.sc.rgb, rim = defRim(h), S = 1.72, tx = w * 0.19, gy = DEF_G, px = tx + DEF_HMG_PIV[0] * S, py = gy + DEF_HMG_PIV[1] * S, RATE = 11, N = Math.round(P * RATE);
    DEF_X0 = px + 122 * S;
    const cool = Tq => Tq >= DEF_HMG_C[0] && Tq < DEF_HMG_C[1];
    const at = Tq => { const o = defGunner(Tq, P, DEF_HMG, w, px, py, 0.16); if (cool(Tq)) o.on = false; return o; };
    const now = at(T), k0 = Math.floor(T * RATE), fa = T - k0 / RATE, heat = defHmgHeat(T, P), blink = 0.5 + 0.5 * Math.sin(t * 14);
    const aim = now.aim + (now.on ? Math.sin(T * 83) * 0.012 : 0), rec = now.on ? 1 - fa * RATE : 0;
    const muz = a => defPt(px, py, S, 0, 0, a, 108, 0);
    defPackDraw(g, h, T, P, DEF_HMG, w, now.cur, now.on ? 0.25 + 0.45 * (k0 % 2) : 0);
    if (now.on) defGlow(g, muz(aim)[0] - 30, gy - 2, 120, 16, '255,170,80', 0.4 * (1 - fa * RATE));
    defHmgNest(g, tx, gy, S, aim, { h, rgb, rim }, 0);
    const ss = 2.65, g1 = defPt(px, py, S, 0, 0, aim, -30.5 - rec * 2.2, -4), g2 = defPt(px, py, S, 0, 0, aim, -30.5 - rec * 2.2, 3.5); // the gunner, hands on the spade grips
    defCrew(g, g1[0] - 13 * ss, gy - 6, ss, g1, g2, false, 0.12);
    defHmgNest(g, tx, gy, S, aim, { rgb, rim, rec, heat, blink }, 1);
    for (let j = k0 - 18; j <= k0; j++) { // the last 1.6 s of rounds: brass, tracers, hits
      const tj = j / RATE, a = T - tj, sj = j === k0 ? now : at(defMod(tj, P)); if (!sj.on) continue;
      const jj = defMod(j, N), ep = defPt(px, py, S, 0, 0, sj.aim, -2, 6);
      defBrass(g, ep[0], ep[1], a, 300 + jj, gy - 8 + (jj % 3) * 2, S * 1.1, 0.9, false, [-20, -40, -110, -60]);
      const m = muz(sj.aim), r = rng(800 + jj), c = sj.cur, hx = c.x + (r() - 0.5) * 16 * c.s, hy = c.cy + (r() - 0.5) * 10 * c.s, fl = Math.hypot(hx - m[0], hy - m[1]) / 2300, p = a / fl;
      if (p < 1.1) { const p0 = Math.max(0, p - 0.45), p1 = Math.min(1, p); streak(g, m[0] + (hx - m[0]) * p0, m[1] + (hy - m[1]) * p0, m[0] + (hx - m[0]) * p1, m[1] + (hy - m[1]) * p1, j % 2 ? '255,180,100' : '255,236,170', j % 2 ? 1.3 : 2.1); }
      const ha = a - fl;
      if (ha >= 0 && ha < 0.06) { g.save(); g.globalCompositeOperation = 'lighter'; radial(g, hx, hy, 9, [[0, 'rgba(255,240,190,.95)'], [1, 'rgba(255,170,60,0)']]); g.restore(); }
      if (jj % 2 === 0) defIchor(g, hx, hy, ha, 600 + jj, 5, 80, 1);
    }
    const sa = defAfter(T, DEF_HMG_C[0], P); // overheat: steam boils off the jacket, the warning lamp blinks
    if (sa < 2.2) for (let i = 0; i < 16; i++) {
      const ag = sa - i * 0.07; if (ag < 0 || ag > 1.1) continue; const r = rng(40 + i), q = defPt(px, py, S, 0, 0, aim, 36 + r() * 56, -5);
      smokePuff(g, q[0] + ag * (14 + r() * 10), q[1] - ag * (40 + r() * 26), 7 + ag * 26, 0.32 * (1 - ag / 1.1) * cl(ag / 0.1), '214,222,228');
    }
    defHmgNest(g, tx, gy, S, aim, { h, rgb, rim, blink }, 2);
    if (now.on) defMuzzle(g, ...muz(aim), aim, S * 1.05, k0, 1 - fa * RATE * 1.5);
  }

  /* ---- Anchor Cannon: a trooper lays the anti-tank gun on a charging armoured brute: the first shell strips its plates, the second blows it apart ---- */
  const DEF_AT = { sh: [1.2, 2.7], te: 1.15, h1: 0.62, h2: 0.34 }; // shot times, the brute comes on te s before the loop wraps, hit spots (fractions of w)
  function defAtScene(g, h, t, u, T) {
    const w = h.w, P = h.sc.P, rgb = h.sc.rgb, rim = defRim(h), S = 1.55, tx = w * 0.19, gy = DEF_G, px = tx, py = gy - 32 * S, by = 217, bs = defLane(by) * 1.12, F = 0.05;
    DEF_X0 = px + 150 * S;
    const A1 = DEF_AT.sh[0] + DEF_AT.te + F, A2 = DEF_AT.sh[1] + DEF_AT.te + F, x0 = w + 40 * bs, H1 = defX(DEF_AT.h1, w), H2 = defX(DEF_AT.h2, w), v0 = (x0 - H1) / A1, v1 = (H1 + 26 - H2) / (A2 - A1 - 0.5);
    const bxA = a => { let x = x0 - v0 * Math.min(a, A1); if (a > A1) { const b = a - A1; x += 26 * (1 - Math.exp(-b * 9)) - v1 * Math.max(0, Math.min(b, A2 - A1) - 0.5); } return x; };
    const aB = defAfter(T, P - DEF_AT.te, P), alive = aB < A2, ad = aB - A2, bx = bxA(Math.min(aB, A2)), bcy = by - 15 * bs;
    const cxy = x => [x - 6 * bs, by - 13 * bs], aimAt = q => Math.atan2(q[1] - py, q[0] - px);
    let aim = aimAt(cxy(alive ? bx : bxA(A2))); if (!alive) aim = defLerp(aim, -0.02, sm((ad - 0.5) / 0.9));
    const sa = DEF_AT.sh.map(s => defAfter(T, s, P)), last = Math.min(sa[0], sa[1]), rec = last < 0.9 ? Math.sin(Math.min(1, last / 0.05) * Math.PI / 2) * Math.exp(-Math.max(0, last - 0.05) * 5.5) : 0;
    const muz = defPt(px, py, S, 0, 0, aim, 146 - rec * 16, 0);
    // the brute: a hulking armoured bug; the first hit strips plates and leaves a glowing breach
    const h1a = defAfter(T, DEF_AT.sh[0] + F, P), h2a = defAfter(T, DEF_AT.sh[1] + F, P);
    if (!alive && ad < 3) {
      const cx = bxA(A2);
      g.save(); g.translate(cx, by + 1); g.scale(1, 0.2); radial(g, 0, 0, 70, [[0, 'rgba(10,6,4,.6)'], [1, 'rgba(10,6,4,0)']]); g.restore();
      defDying(g, h, cx, by, bs, ad, { big: true, kx: 46, up: 34, spin: 1, fly: 0.6, life: 2.9, seed: 61, burn: 1 });
      if (ad > 0.35) defFire(g, cx + 10, cx + 30 * bs, by + 2, 30, t, cl((ad - 0.35) / 0.3) * cl((2.9 - ad) / 0.8), 13);
    }
    if (alive) {
      const fl = Math.max(h1a < 0.18 && aB > A1 - 0.01 ? 1 - h1a / 0.18 : 0, 0), ph = aB * (aB > A1 ? 9 : 7) / 1;
      defBug(g, h, bx, by, bs, ph, { big: true, flash: fl, rot: aB > A1 ? -0.12 * Math.exp(-(aB - A1) * 3) * Math.sin((aB - A1) * 9) : 0 });
      if (aB > A1) { const q = [bx - 12 * bs, by - 19 * bs]; g.save(); g.globalCompositeOperation = 'lighter'; radial(g, q[0], q[1], 10, [[0, `rgba(255,170,70,${0.7 + 0.25 * Math.sin(t * 13)})`], [1, 'rgba(255,90,20,0)']]); g.restore();
        smokePuff(g, q[0] + 4, q[1] - 6 - ((t * 18) % 26), 5 + ((t * 18) % 26) * 0.35, 0.3, '70,64,60'); }
    }
    if (h1a < 1.6) { const q = [bxA(A1) - 18 * bs, by - 16 * bs]; defSparks(g, q[0], q[1], h1a, 33, 18, 1.4); defShards(g, q[0], q[1], h1a, 90, 9, 1.3); blast(g, q[0], q[1] + 4, h1a, 11, 51); }
    if (h2a < 3) { const q = [bxA(A2) - 6 * bs, by - 12 * bs]; defBoom(g, q[0], q[1], h2a, 32, 77, 1.4, 3); defShards(g, q[0], q[1] - 6, h2a, 95, 16, 1.7); defSparks(g, q[0], q[1], h2a, 37, 26, 2); }
    // the gun, its crew and the shots
    for (let i = 0; i < 2; i++) { const a = sa[i]; if (a < 1.8) for (let k = 0; k < 6; k++) { // dust thrown up off the ground by the blast
      const r = rng(70 + k), d = (k - 2.5) * 1.6, x = muz[0] - 10 + d * 12 * (1 + a * 2.2) + r() * 8, ag = a - 0.015 * Math.abs(d); if (ag < 0) continue;
      g.save(); g.translate(x, gy - 6 - ag * 14); g.scale(1.35, 0.8); smokePuff(g, 0, 0, 14 + ag * 28, 0.36 * cl(1 - ag / 1.8) * cl(ag / 0.04), '132,120,104'); g.restore(); } }
    defAtNest(g, tx, gy, S, aim, { h, rgb, rim, rec, blink: 0.5 + 0.5 * Math.sin(t * 6) });
    const ss = 2.25, wh = defPt(px, py, S, 0, 0, aim, -14, 13), fl = rec * 0.18; // the layer kneels at the handwheel, flinching as it fires
    defCrew(g, wh[0] - 19 * ss - rec * 4, gy, ss, [wh[0] - 3, wh[1] - 4], [wh[0] + 3, wh[1] + 3], true, 0.18 - fl);
    for (let i = 0; i < 2; i++) {
      const a = sa[i], br = defPt(px, py, S, 0, 0, aim, -40, 0);
      defBrass(g, br[0], br[1], a - 0.45, 120 + i, gy + 2, S * 1.1, 2.2, true, [-36, -20, -150, -30]);
      if (a < 0.06) { const tg = i ? [bxA(A2) - 6 * bs, by - 12 * bs] : [bxA(A1) - 18 * bs, by - 16 * bs], k = a / F; streak(g, muz[0] + (tg[0] - muz[0]) * Math.max(0, k - 0.6), muz[1] + (tg[1] - muz[1]) * Math.max(0, k - 0.6), muz[0] + (tg[0] - muz[0]) * Math.min(1, k), muz[1] + (tg[1] - muz[1]) * Math.min(1, k), '255,230,170', 3.2); }
      if (a < 2) for (let k = 0; k < 4; k++) { const ag = a - k * 0.05; if (ag < 0) continue; smokePuff(g, muz[0] + 10 + k * 10 + ag * 22, muz[1] - 4 - ag * 18 - k * 3, 9 + ag * 16 + k * 3, 0.5 * cl(1 - ag / 2) * cl(ag / 0.05), '150,146,140'); }
      if (a < 0.16) defAtFlash(g, muz[0], muz[1], aim, 1 - a / 0.16, i);
      if (a < 0.3) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(255,236,200,${0.6 * (1 - a / 0.3)})`; g.lineWidth = 2 * (1 - a / 0.3) + 0.5; g.beginPath(); g.ellipse(muz[0] + 4, muz[1], 8 + a * 260, 6 + a * 190, aim, -1.3, 1.3); g.stroke(); g.restore(); }
    }
  }
  function defAtFlash(g, x, y, ang, k, seed) { // the cannon's muzzle blast: a hot core, a forward jet and the brake venting up and down
    defMuzzle(g, x, y, ang, 2.6, 21 + seed, k);
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y); g.rotate(ang);
    radial(g, 0, 0, 70 * k, [[0, `rgba(255,214,150,${0.45 * k})`], [1, 'rgba(255,120,40,0)']]);
    g.fillStyle = `rgba(255,200,120,${0.85 * k})`;
    for (const bx of [-10, -3]) for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(bx - 3, 0); g.quadraticCurveTo(bx - 4, sd * 14 * k, bx + 1, sd * 26 * k); g.quadraticCurveTo(bx + 4, sd * 12 * k, bx + 3, 0); g.closePath(); g.fill(); }
    g.restore();
  }
  function defSparks(g, x, y, a, seed, n, s) { // a spray of hot sparks off armour
    if (a < 0 || a > 0.5) return; const r = rng(seed);
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const an = Math.PI + (r() - 0.5) * 2.6 + (r() < 0.3 ? Math.PI : 0), v = (120 + r() * 260) * s, k = a / (0.25 + r() * 0.25); if (k > 1) continue;
      const px = x + Math.cos(an) * v * a, py = y + Math.sin(an) * v * a + 200 * a * a, l = 4 + 6 * (1 - k);
      g.strokeStyle = `rgba(255,${200 + (r() * 55 | 0)},140,${1 - k})`; g.lineWidth = 1.1; g.beginPath(); g.moveTo(px, py); g.lineTo(px - Math.cos(an) * l, py - Math.sin(an) * l - 400 * a * 0.01); g.stroke();
    }
    g.restore();
  }

  /* ---- Stormrod Pylon: the pylon charges, then throws chain lightning through the pack, hop by hop ---- */
  const DEF_ZAP = [1.45, 3.4], DEF_HOP = 0.07, DEF_SHOCK = 0.4;
  const DEF_SR = [{ z: 0, i: 0, x: 0.12, y: 214, v: 112 }, { z: 0, i: 1, x: 0.38, y: 200, v: 104 }, { z: 0, i: 2, x: 0.6, y: 222, v: 116 }, { z: 0, i: 3, x: 0.82, y: 196, v: 100 },
    { z: 1, i: 0, x: 0.2, y: 225, v: 118 }, { z: 1, i: 1, x: 0.46, y: 207, v: 108 }, { z: 1, i: 2, x: 0.72, y: 194, v: 100 }].sort((a, b) => a.y - b.y);
  function defStormScene(g, h, t, u, T) {
    const w = h.w, P = h.sc.P, rgb = h.sc.rgb, rim = defRim(h), ark = '150,255,205', S = 1, tx = w * 0.17, gy = DEF_G, crown = [tx, gy - 184 * S];
    DEF_X0 = tx + 40 * S;
    const za = DEF_ZAP.map(z => defAfter(T, z, P)), zb = DEF_ZAP.map(z => defBefore(T, z, P));
    let charge = 0; for (let k = 0; k < 2; k++) { if (zb[k] > -0.75) charge = Math.max(charge, sm(1 + zb[k] / 0.75)); if (za[k] < 0.5) charge = Math.max(charge, 1 - za[k] / 0.5); }
    const pos = [];
    for (const b of DEF_SR) { const s = defLane(b.y), th = DEF_ZAP[b.z] + DEF_HOP * b.i, bf = defBefore(T, th, P), af = defAfter(T, th, P), pre = (w + 46 * s - defX(b.x, w)) / b.v;
      pos.push({ b, s, af, X: defX(b.x, w), alive: bf < 0 && bf > -pre, x: defX(b.x, w) - bf * b.v, cy: b.y - 11 * s }); }
    // scorch and the flash pooling on the ground
    for (const o of pos) if (o.af < 3) { g.save(); g.translate(o.X, o.b.y + 1); g.scale(1, 0.2); radial(g, 0, 0, 26 * o.s, [[0, `rgba(8,10,10,${0.55 * cl((3 - o.af) / 0.6)})`], [1, 'rgba(8,10,10,0)']]); g.restore(); }
    defPylon(g, tx, gy, S, { h, rgb, rim, charge, arc: ark, blink: 0.5 + 0.5 * Math.sin(t * 6) });
    if (charge > 0.05) { // crawling sparks round the crown as it charges
      for (let i = 0; i < 3; i++) { const sd = Math.floor(T / 0.05) * 5 + i, r = rng(sd), a0 = r() * TAU, a1 = a0 + 0.8 + r() * 1.6;
        defArc(g, crown[0] + Math.cos(a0) * 20, crown[1] + 10 + Math.sin(a0) * 5, crown[0] + Math.cos(a1) * 14, crown[1] + Math.sin(a1) * 12, sd, 0.6 * charge, ark, 0.7); }
      g.save(); g.globalCompositeOperation = 'lighter'; g.translate(tx, gy); g.scale(1, 0.2); radial(g, 0, 0, 150, [[0, `rgba(${ark},${0.22 * charge})`], [1, `rgba(${ark},0)`]]); g.restore();
    }
    for (const o of pos) {
      const s = o.s, hx = o.X;
      if (o.af < DEF_SHOCK) { // in the arc: locked rigid, jittering, lit through
        const j = rng(Math.floor(T / 0.03) * 13 + o.b.i), jx = (j() - 0.5) * 3 * s, jy = (j() - 0.5) * 2 * s;
        defBug(g, h, hx + jx, o.b.y + jy, s, 0.4 + j() * 0.6, { flash: 0.55 + 0.45 * j(), fcol: `rgba(${ark},.85)`, eye: 'rgba(230,255,240,1)' });
        defArc(g, hx - 16 * s, o.cy + (j() - 0.5) * 8 * s, hx + 14 * s, o.cy - 6 * s, Math.floor(T / 0.03) * 7 + o.b.i, 0.8, ark, 0.6);
        smokePuff(g, hx, o.cy - 10 * s - o.af * 30, 6 + o.af * 20, 0.25, '150,160,160');
      } else if (o.af - DEF_SHOCK < 2.2) {
        const a = o.af - DEF_SHOCK; defDying(g, h, hx, o.b.y, s, a, { kx: 3 * s, life: 2.2, seed: 30 + o.b.i * 5 + o.b.z * 17, burn: 1, burnRgb: ark, ichor: false });
        smokePuff(g, hx + a * 6, o.cy - 8 * s - a * 26, 6 + a * 14, 0.3 * cl(1 - a / 2.2), '120,124,126');
      }
      if (o.alive) defBug(g, h, o.x, o.b.y, s, o.x * 0.17 / s);
    }
    for (let z = 0; z < 2; z++) { // the chain: crown -> nearest -> next ..., each hop a little later, flickering
      const a = za[z]; if (a > DEF_SHOCK + 0.05) continue;
      const chain = pos.filter(o => o.b.z === z).sort((p, q) => p.b.i - q.b.i), fk = Math.floor(T / 0.035);
      let from = crown;
      for (const o of chain) {
        const ah = a - DEF_HOP * o.b.i, to = [o.X, o.cy]; if (ah < 0) break;
        const k = (0.65 + 0.35 * rng(fk * 3 + o.b.i)()) * cl(1 - (ah - 0.2) / (DEF_SHOCK - 0.15));
        defArc(g, from[0], from[1], to[0], to[1], fk * 11 + o.b.i * 3 + z, k, ark, 1.5);
        if (ah < 0.12) defArc(g, from[0], from[1], to[0], to[1], fk * 17 + o.b.i, k * 0.5, ark, 0.8);
        g.save(); g.globalCompositeOperation = 'lighter'; radial(g, to[0], to[1], 34 * o.s, [[0, `rgba(230,255,245,${0.5 * k})`], [0.3, `rgba(${ark},${0.25 * k})`], [1, `rgba(${ark},0)`]]);
        g.translate(to[0], o.b.y); g.scale(1, 0.2); radial(g, 0, 0, 60 * o.s, [[0, `rgba(${ark},${0.4 * k})`], [1, `rgba(${ark},0)`]]); g.restore();
        from = to;
      }
      if (a < 0.3) { g.save(); g.globalCompositeOperation = 'lighter'; radial(g, crown[0], crown[1], 90, [[0, `rgba(240,255,250,${0.55 * (1 - a / 0.3)})`], [0.3, `rgba(${ark},${0.2 * (1 - a / 0.3)})`], [1, `rgba(${ark},0)`]]); g.restore(); }
    }
  }
  /* ---- Minefield: fresh mines drop in and arm, the Swarm walks in, and one by one the mines bound up under them and burst ---- */
  const DEF_MINES = [{ x: 0.1, y: 232, ph: 0.2 }, { x: 0.36, y: 214, ph: 1.3, k: 1 }, { x: 0.58, y: 227, ph: 2.1, k: 2 }, { x: 0.7, y: 203, ph: 0.7, k: 0 }, { x: 0.25, y: 199, ph: 1.7 }, { x: 0.9, y: 219, ph: 2.6 }, { x: 0.47, y: 194, ph: 0.4 }];
  const DEF_MINE_T = [1.35, 2.95, 4.25], DEF_MINE_DROP = [0.12, 0.3, 0.2]; // detonations (by k) and when each replacement lands
  function defMine(g, x, y, s, lamp, red, ang, rgb, h) { // a bounding mine: a squat dark drum, a domed lid with an indicator ring, a sensor crown with three tines
    const lc = red ? '255,60,40' : rgb, rim = palRim(g);
    const body = (g, sc) => { g.save(); g.scale(sc, sc);
      g.fillStyle = '#0b0e11'; g.beginPath(); g.ellipse(0, -1, 10, 3, 0, 0, Math.PI); g.lineTo(-10, -5.5); g.lineTo(10, -5.5); g.closePath(); g.fill();
      g.fillStyle = defLG(g, -10, 0, 10, 0, ['#14181d', '#2a323a', '#101317']); g.fillRect(-10, -5.5, 20, 4.5); g.beginPath(); g.ellipse(0, -1, 10, 3, 0, 0, Math.PI); g.fill();
      g.save(); g.beginPath(); g.rect(-10, -4.4, 20, 2); g.clip(); defHazard(g, -10, -4.4, 20, 2); g.restore();
      g.fillStyle = defLG(g, 0, -9, 0, -2.5, ['#4b5560', '#262d35', '#181d22']); g.beginPath(); g.ellipse(0, -5.5, 10, 3.2, 0, 0, TAU); g.fill();
      g.strokeStyle = `rgba(${rim},.45)`; g.lineWidth = 0.6; g.beginPath(); g.ellipse(0, -5.5, 10, 3.2, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; g.beginPath(); g.ellipse(0, -5.6, 7.4, 2.3, 0, 0, TAU); g.stroke();
      g.fillStyle = defLG(g, 0, -9.5, 0, -5.5, ['#7d8a95', '#2e363e']); g.beginPath(); g.ellipse(0, -6.4, 3, 1.1, 0, 0, Math.PI); g.lineTo(-3, -7.4); g.ellipse(0, -7.4, 3, 1.1, 0, Math.PI, 0); g.closePath(); g.fill();
      g.strokeStyle = '#1a2026'; g.lineWidth = 0.7; g.beginPath(); for (const tx of [-1.8, 0.3, 2.2]) { g.moveTo(tx, -8); g.lineTo(tx * 1.3, -11.4); } g.stroke();
      g.fillStyle = `rgba(${rim},.35)`; g.fillRect(-0.2, -11.6, 0.9, 0.9);
      g.restore(); };
    if (h && !ang) defCached(g, h, 'mine' + s.toFixed(3), x, y, [-12 * s, -13 * s, 12 * s, 3 * s], cg => body(cg, s)); // the drum is static, only its lamp changes
    g.save(); g.translate(x, y); if (ang) g.rotate(ang); g.scale(s, s);
    if (!h || ang) body(g, 1);
    g.strokeStyle = `rgba(${lc},${0.3 + 0.7 * lamp})`; g.lineWidth = 0.9; g.beginPath(); g.ellipse(0, -5.8, 5.2, 1.6, 0, 0, TAU); g.stroke();
    if (lamp > 0.05) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${lc},${0.45 * lamp})`; g.lineWidth = 2.4; g.beginPath(); g.ellipse(0, -5.8, 5.2, 1.6, 0, 0, TAU); g.stroke(); radial(g, 4.8, -5.4, 4, [[0, `rgba(255,255,255,${0.9 * lamp})`], [0.3, `rgba(${lc},${0.6 * lamp})`], [1, `rgba(${lc},0)`]]); g.restore(); }
    g.restore();
    if (lamp > 0.05) defGlow(g, x, y, 30 * s, 7.5 * s, lc, 0.28 * lamp);
  }
  function defMinesScene(g, h, t, u, T) {
    const w = h.w, P = h.sc.P, rgb = h.sc.rgb, gy = DEF_G;
    DEF_X0 = w * 0.06;
    const ms = DEF_MINES.map(m => ({ m, s: defLane(m.y) * 1.05, x: defX(m.x, w) })), bugs = [];
    for (const o of ms) if (o.m.k != null) { const tk = DEF_MINE_T[o.m.k], v = 105 + o.m.k * 12; bugs.push({ o, tk, v, y: o.m.y - 0.5, s: defLane(o.m.y - 0.5) }); }
    const draw = [];
    for (const o of ms) draw.push([o.m.y, 0, o]);
    for (const b of bugs) draw.push([b.y, 1, b]);
    draw.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (const [, kind, o] of draw) {
      if (kind === 0) { // a mine: dropping in, armed and blinking, triggered (red), bounding up, gone (crater)
        const m = o.m, s = o.s;
        let st = 'armed', bt = 0, da = 0;
        if (m.k != null) {
          const tk = DEF_MINE_T[m.k], dl = DEF_MINE_DROP[m.k], af = defAfter(T, tk, P), bf = defBefore(T, tk, P);
          if (T < dl) st = 'gone'; else if (T < dl + 0.4) { st = 'drop'; da = T - dl; }
          if (bf > -0.4 && bf <= 0 && st === 'armed') st = 'trig';
          if (T >= tk) { if (af < 0.2) { st = 'bound'; bt = af; } else st = 'gone'; }
          if (st === 'gone' && (T >= tk || T < dl)) { const ca2 = T >= tk ? af : T + P - tk; g.save(); g.translate(o.x, m.y + 1); g.scale(1, 0.24); radial(g, 0, 0, 22 * s, [[0, `rgba(12,9,7,${0.7 * cl(1 - ca2 / P)})`], [0.6, `rgba(20,15,10,${0.4 * cl(1 - ca2 / P)})`], [1, 'rgba(20,15,10,0)']]); g.restore(); }
        }
        const blink = (Math.sin((t + m.ph) * 4.2) > 0.55 ? 1 : 0.15);
        if (st === 'armed') { defShadow(g, o.x + s, m.y + 1, 14 * s, 0.6); defMine(g, o.x, m.y, s, blink, false, 0, rgb, h); }
        else if (st === 'trig') { defShadow(g, o.x + s, m.y + 1, 14 * s, 0.6); defMine(g, o.x, m.y, s, Math.sin(t * 40) > 0 ? 1 : 0.2, true, 0, rgb, h); }
        else if (st === 'drop') { // falls out of the sky with a green streak, thuds down and lights up
          const k = cl(da / 0.22), y = m.y - (1 - k * k) * 260, x = o.x - (1 - k * k) * 40;
          if (k < 1) { streak(g, x + 18, y - 90, x, y, rgb, 1.6); defMine(g, x, y, s, 1, false, -0.3, rgb); }
          else { const a = da - 0.22; defShadow(g, o.x + s, m.y + 1, 14 * s, 0.6); defMine(g, o.x, m.y + 1.5 * s * Math.exp(-a * 20), s, cl(a / 0.08), false, 0, rgb);
            for (let i = 0; i < 4; i++) smokePuff(g, o.x + (i - 1.5) * 7 * s * (1 + a * 3), m.y - 2 * s - a * 10, 4 * s + a * 14, 0.35 * (1 - a / 0.18), '120,110,96'); }
        } else if (st === 'bound') { // kicked out of the ground, spinning, then it bursts
          const hgt = 22 * s * Math.sin(Math.min(1, bt / 0.2) * Math.PI / 2); smokePuff(g, o.x, m.y - 3 * s - bt * 20, 6 * s + bt * 30, 0.45, '130,120,104');
          defMine(g, o.x, m.y - hgt, s, 1, true, bt * 22, rgb);
        }
        if (m.k != null) { const ba = defAfter(T, DEF_MINE_T[m.k] + 0.2, P); if (ba < 3) { const by = m.y - 22 * s; defBoom(g, o.x, by + 10 * s, ba, 12 * s, 300 + m.k, 1.2, 2.5); defSparks(g, o.x, by, ba, 50 + m.k, 22, 1.3 * s);
          if (ba < 0.12) { g.save(); g.globalCompositeOperation = 'lighter'; radial(g, o.x, by, 120 * s, [[0, `rgba(255,236,190,${0.5 * (1 - ba / 0.12)})`], [1, 'rgba(255,150,60,0)']]); g.restore(); } } }
      } else { // the bug that sets it off: walks in, steps over the mine, and is thrown when it bursts
        const b = kind === 1 ? o : null, tb = b.tk + 0.2, bf = defBefore(T, tb, P), af = defAfter(T, tb, P), X = b.o.x - 6 * b.s, pre = (w + 50 * b.s - X) / b.v;
        if (af < 2.2) defDying(g, h, X, b.y, b.s, af, { kx: 22 * b.s, up: 46 * b.s, spin: 1, tilt: 0.4, fly: 0.62, life: 2.2, seed: 70 + b.o.m.k, burn: 0.8 });
        if (bf < 0 && bf > -pre) { const x = X - bf * b.v; defBug(g, h, x, b.y, b.s, x * 0.15 / b.s); }
      }
    }
  }

  /* ---- Shield Dome: the projector unfolds and throws up a dome round the trooper; bile spit and a leaping hunter splash off it ---- */
  const DEF_SH = { up: 0.15, down: 0.6, spit: [0.95, 2.15, 3.3, 4.5], fl: 0.82, leap: 2.45, hit: 2.78, kill: 3.95 };
  function defDomeHex(h, R) { // the dome's hex lattice, baked once per size: brighter toward the rim
    const key = 'domeHex' + Math.round(R * h.k); if (h.defCache && h.defCache.key === key) return h.defCache.c;
    const k = h.k, c = off(R * 2 * k + 4, R * k + 4), g = c.getContext('2d'); g.scale(k, k); g.translate(R + 2 / k, R + 1 / k);
    g.beginPath(); g.ellipse(0, 0, R, R, 0, Math.PI, TAU); g.closePath(); g.clip();
    const hs = R / 8.5;
    for (let row = -12; row <= 1; row++) for (let col = -12; col <= 12; col++) {
      const cx = col * hs * 1.5, cy = row * hs * 1.732 + (col % 2 ? hs * 0.866 : 0), d = Math.hypot(cx, cy) / R; if (d > 1.05) continue;
      const sq = Math.sqrt(Math.max(0, 1 - Math.min(1, d) ** 2)), sx = cx * (0.75 + 0.25 * sq); // squeeze the cells toward the rim as the dome curves away
      g.strokeStyle = `rgba(190,255,200,${0.1 + 0.5 * d ** 3})`; g.lineWidth = 0.6 / Math.max(0.6, sq + 0.3);
      g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, px = sx + Math.cos(a) * hs * 0.92 * (0.75 + 0.25 * sq), py = cy + Math.sin(a) * hs * 0.92; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.stroke();
    }
    h.defCache = { key, c }; return c;
  }
  function defProjector(g, x, y, s, open, rgb, k) { // the dome projector: three feet, a column and the emitter head
    g.save(); g.translate(x, y); g.scale(s, s); g.lineCap = 'round';
    defShadow(g, 0, 1, 24, 0.6);
    for (const [fx, c] of [[-1, '#141920'], [1, '#141920'], [0.3, '#28313a']]) { const ex = fx * (6 + 9 * open); defLn(g, c, 2.6, [0, -9, ex, -1]); defPoly(g, c, [ex - 3, 0.5, ex + 3, 0.5, ex + 1.5, -2, ex - 1.5, -2]); }
    const hy = -12 - 10 * open;
    defBox(g, -4.5, hy, 9, -hy - 4, ['#5c6874', '#2a333b', '#12161b']); defHazard(g, -4.5, -9, 9, 2.2);
    g.fillStyle = defLG(g, 0, hy - 5, 0, hy + 2, ['#8996a1', '#36414b']); g.beginPath(); g.ellipse(0, hy, 7, 2.6, 0, 0, TAU); g.fill();
    g.fillStyle = '#20272e'; g.beginPath(); g.ellipse(0, hy - 1.4, 4.2, 1.6, 0, 0, TAU); g.fill();
    g.save(); g.globalCompositeOperation = 'lighter'; radial(g, 0, hy - 2, 10 + 10 * k, [[0, `rgba(230,255,235,${0.5 + 0.5 * k})`], [0.3, `rgba(${rgb},${0.4 * k + 0.2})`], [1, `rgba(${rgb},0)`]]); g.restore();
    defLamp(g, 3, -6, 0.9, rgb, 1);
    g.restore();
  }
  function defShieldScene(g, h, t, u, T) {
    const w = h.w, P = h.sc.P, rgb = h.sc.rgb, gy = DEF_G, cx = w * 0.29, R = 128, S = DEF_SH;
    const end = cl((P - T) / S.down), flick = end < 1 ? (Math.sin(T * 70) > -0.2 ? 1 : 0.25) : 1, Rk = R * (T < S.up ? 0 : (T < S.up + 0.5 ? (1 - Math.pow(1 - (T - S.up) / 0.5, 3)) * (1 + 0.06 * Math.sin((T - S.up) / 0.5 * Math.PI)) : 1)) * (end < 1 ? sm(end * 1.6) : 1);
    const on = Rk > 1, open = sm(T / 0.25) * sm((P - T) / 0.25), gk = (on ? 1 : 0) * flick;
    // the spitter at range: rears up and lobs bile at the dome
    const sx = w * 0.8, syy = 208, ss = defLane(syy) * 1.12;
    let rear = 0; for (const sp of S.spit) { const a = defAfter(T, sp - 0.35, P); if (a < 0.6) rear = Math.max(rear, Math.sin(a / 0.6 * Math.PI)); }
    defBug(g, h, sx, syy, ss, t * 1.5, { rot: -0.35 * rear, big: false, eye: 'rgba(200,255,90,.95)' });
    if (rear > 0.05) { g.save(); g.globalCompositeOperation = 'lighter'; radial(g, sx - 20 * ss, syy - 18 * ss - rear * 6, 10 * ss, [[0, `rgba(200,255,80,${0.6 * rear})`], [1, 'rgba(150,220,40,0)']]); g.restore(); }
    // the hunter: runs in, leaps, slams into the dome, falls back stunned, is shot
    const hy = 222, hs = defLane(hy), hitX = cx + R * 0.93, hk = defAfter(T, S.hit, P), kl = defAfter(T, S.kill, P);
    const runIn = defBefore(T, S.leap, P), vH = 190, lx0 = hitX + 70;
    let hx = 0, hh = 0, hr = 0, alive = true, stun = false;
    if (runIn > -2.2 && runIn < 0) { hx = lx0 - runIn * vH; }
    else if (T >= S.leap && T < S.hit) { const k = (T - S.leap) / (S.hit - S.leap); hx = lx0 + (hitX + 18 * hs - lx0) * k; hh = Math.sin(k * Math.PI * 0.62) * 70; hr = -0.5 * k; }
    else if (T >= S.hit && T < S.kill) { const k = cl((T - S.hit) / 0.45); hx = hitX + 18 * hs + 60 * (1 - (1 - k) * (1 - k)); hh = Math.max(0, (Math.sin(0.62 * Math.PI) * 70) * (1 - k) - 160 * k * k + 40 * k * (1 - k) * 0); hr = -0.5 + 0.5 * k + (k >= 1 ? 0 : 0); stun = k >= 1; }
    else alive = false;
    if (!alive && kl < 2.2) defDying(g, h, hitX + 18 * hs + 60, hy, hs, kl, { kx: 18 * hs, life: 2.2, seed: 9 });
    if (alive && hx > 0 && hx < w + 60) {
      if (stun) { const j = Math.sin(t * 50) * 1.5; defBug(g, h, hx + j, hy, hs, 0.3 + Math.sin(t * 9) * 0.3, { flash: 0.25 + 0.25 * Math.sin(t * 30), fcol: `rgba(${rgb},.7)` }); defArc(g, hx - 14 * hs, hy - 18 * hs, hx + 12 * hs, hy - 10 * hs, Math.floor(T / 0.04), 0.6, rgb, 0.6); }
      else defBug(g, h, hx, hy - hh, hs, hx * 0.2 / hs, { rot: hr, air: hh > 2, flash: hk < 0.15 ? 1 - hk / 0.15 : 0, fcol: `rgba(${rgb},.9)` });
      if (hh > 2) defShadow(g, hx, hy + 1, 22 * hs * (1 - hh / 160), 0.5);
    }
    // the dome: back half of the footprint, the trooper inside, then the shell
    const by = gy - 2, bry = 15;
    if (gk > 0) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rgb},${0.35 * gk})`; g.lineWidth = 1.2; g.beginPath(); g.ellipse(cx, by, Rk, bry * Rk / R, 0, Math.PI, TAU); g.stroke(); g.restore(); }
    defProjector(g, cx - 34, gy + 2, 2.2, open, rgb, gk);
    const sold = [cx + 4, gy]; defSoldier(g, h, sold[0], sold[1], 2.05, T > S.kill - 0.5 && T < S.kill + 0.15 ? 0.06 : -0.05);
    if (T > S.kill - 0.45 && T < S.kill) { const k0 = Math.floor(T * 14), fa = T * 14 - k0, m = [sold[0] + (2 + 24.6 * Math.cos(0.06)) * 2.05, sold[1] + (-27 + 24.6 * Math.sin(0.06)) * 2.05];
      defMuzzle(g, m[0], m[1], 0.06, 1.2, k0, 1 - fa * 1.6); const tg = [hitX + 18 * hs + 60, hy - 12 * hs]; streak(g, defLerp(m[0], tg[0], fa * 0.8), defLerp(m[1], tg[1], fa * 0.8), defLerp(m[0], tg[0], Math.min(1, fa * 1.6 + 0.2)), defLerp(m[1], tg[1], Math.min(1, fa * 1.6 + 0.2)), '255,226,150', 1.6); }
    if (gk > 0) { // healing motes rising off the trooper
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) { const r = rng(i * 13 + 5), per = 1.4 + r(), ph = ((T + r() * per) % per) / per, x = sold[0] + (r() - 0.5) * 40, y = sold[1] - 20 - ph * 90;
        g.fillStyle = `rgba(${rgb},${0.75 * Math.sin(ph * Math.PI) * gk})`; g.fillRect(x - 3, y - 0.8, 6, 1.6); g.fillRect(x - 0.8, y - 3, 1.6, 6); }
      g.restore();
    }
    if (on) {
      g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = gk;
      const dome = defSpr(h, 'dome' + R, -R * 1.2, -R - 4, R * 1.2, R * 0.22, cg => { // the shell, baked once: fresnel, hex lattice, rim, footprint and ground light
        cg.globalCompositeOperation = 'lighter'; cg.globalAlpha = 0.9;
        const fr = cg.createRadialGradient(0, 0, R * 0.55, 0, 0, R); fr.addColorStop(0, `rgba(${rgb},0)`); fr.addColorStop(0.75, `rgba(${rgb},.07)`); fr.addColorStop(0.95, `rgba(${rgb},.22)`); fr.addColorStop(1, `rgba(230,255,235,.5)`);
        cg.fillStyle = fr; cg.beginPath(); cg.ellipse(0, 0, R, R, 0, Math.PI, TAU); cg.closePath(); cg.fill();
        const hx = defDomeHex(h, R); cg.globalAlpha = 0.55; cg.drawImage(hx, -R - 2 / h.k, -R - 1 / h.k, hx.width / h.k, hx.height / h.k);
        cg.globalAlpha = 1; cg.strokeStyle = `rgba(220,255,226,.75)`; cg.lineWidth = 1.3; cg.beginPath(); cg.ellipse(0, 0, R, R, 0, Math.PI, TAU); cg.stroke();
        cg.strokeStyle = `rgba(${rgb},.5)`; cg.lineWidth = 1.5; cg.beginPath(); cg.ellipse(0, 0, R, bry, 0, 0, Math.PI); cg.stroke();
        cg.save(); cg.scale(1, 0.16); radial(cg, 0, 0, R * 1.15, [[0, `rgba(${rgb},.16)`], [0.85, `rgba(${rgb},.1)`], [1, `rgba(${rgb},0)`]]); cg.restore();
      });
      const dk = Rk / R; if (Math.abs(dk - 1) < 1e-3) defBlit1(g, h, dome, cx, by); else g.drawImage(dome.c, cx + dome.x0 * dk, by + dome.y0 * dk, dome.w * dk, dome.hh * dk);
      const hex = defDomeHex(h, R);
      const band = ((T * 0.55) % 1); g.globalAlpha = 0.35 * gk; g.save(); g.beginPath(); g.ellipse(cx, by, Rk, Rk, 0, Math.PI, TAU); g.closePath(); g.clip(); const yb = by - Rk * band; const bg2 = g.createLinearGradient(0, yb - 14, 0, yb + 4); bg2.addColorStop(0, `rgba(${rgb},0)`); bg2.addColorStop(0.8, `rgba(${rgb},.35)`); bg2.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = bg2; g.fillRect(cx - Rk, yb - 14, Rk * 2, 18); g.restore();
      // impacts: the cells light up round the hit and a ripple runs out
      const hits = S.spit.map((sp, i) => [defAfter(T, sp + S.fl, P), i]); hits.push([hk, 9]);
      for (const [a, i] of hits) { if (a > 0.9) continue; const an = i === 9 ? -0.32 : -0.55 - i * 0.11, ix = cx + Math.cos(an) * Rk, iy = by + Math.sin(an) * Rk, kk = (1 - a / 0.9) * gk;
        g.save(); g.beginPath(); g.ellipse(cx, by, Rk, Rk, 0, Math.PI, TAU); g.closePath(); g.clip(); g.beginPath(); g.arc(ix, iy, 16 + a * 70, 0, TAU); g.clip();
        g.globalAlpha = Math.min(1, kk * 1.8); g.drawImage(hex, cx - Rk - 2 * Rk / R / h.k, by - Rk - 1 * Rk / R / h.k, hex.width / h.k * Rk / R, hex.height / h.k * Rk / R);
        g.restore();
        g.save(); g.globalCompositeOperation = 'lighter'; radial(g, ix, iy, 30, [[0, `rgba(240,255,240,${0.85 * kk})`], [0.3, `rgba(${rgb},${0.4 * kk})`], [1, `rgba(${rgb},0)`]]);
        g.beginPath(); g.ellipse(cx, by, Rk + 1, Rk + 1, 0, Math.PI, TAU); g.closePath(); g.clip();
        g.strokeStyle = `rgba(${rgb},${0.7 * kk})`; g.lineWidth = 1.6; g.beginPath(); g.arc(ix, iy, 6 + a * 80, 0, TAU); g.stroke(); g.restore(); }
      g.restore();
    }
    for (let i = 0; i < S.spit.length; i++) { // bile globs in flight, and the splash running down the dome
      const a = defAfter(T, S.spit[i], P), an = -0.55 - i * 0.11, ix = cx + Math.cos(an) * R, iy = by + Math.sin(an) * R, m0 = [sx - 22 * ss, syy - 20 * ss];
      if (a < S.fl) { const k = a / S.fl, x = defLerp(m0[0], ix, k), y = defLerp(m0[1], iy, k) - Math.sin(k * Math.PI) * 60;
        for (let j = 1; j < 6; j++) { const kk = Math.max(0, k - j * 0.03), xx = defLerp(m0[0], ix, kk), yy = defLerp(m0[1], iy, kk) - Math.sin(kk * Math.PI) * 60; smokePuff(g, xx, yy, 4 + j * 1.6, 0.3 * (1 - j / 6), '160,200,60'); }
        g.save(); g.globalCompositeOperation = 'lighter'; radial(g, x, y, 15, [[0, 'rgba(240,255,170,1)'], [0.3, 'rgba(180,240,60,.75)'], [1, 'rgba(120,200,30,0)']]); g.restore(); g.fillStyle = 'rgba(205,245,90,.95)'; g.beginPath(); g.arc(x, y, 3.6, 0, TAU); g.fill(); }
      else if (a < S.fl + 1.6 && on) { const b = a - S.fl, r = rng(400 + i);
        g.fillStyle = `rgba(170,215,50,${0.8 * cl(1 - b / 1.6)})`; g.beginPath();
        for (let j = 0; j < 9; j++) { const aa = an + (r() - 0.5) * 0.25 + b * 0.12 * r(), rr = R + 1 + r() * 2, d = 1 + r() * 1.8 * (1 - b / 1.6); const xx = cx + Math.cos(aa) * rr, yy = by + Math.sin(aa) * rr + b * b * 10 * r(); g.moveTo(xx + d, yy); g.arc(xx, yy, d, 0, TAU); }
        g.fill(); if (b < 0.3) defIchor(g, ix, iy, b, 500 + i, 10, 90, 1); }
    }
  }
  /* ---- Breakwater Wall: armoured panels punch up out of the ground across the Swarm's path; the rush slams into it and claws at it
     while the trooper behind it shoots over the top. The wall runs away from us toward the vanishing point of the bug lanes, so we see
     its bug-side face; at the end of the loop it sinks back into the ground. ---- */
  const DEF_BW = { yN: 236, yF: 186, n: 6, rise: 0.1, hk: 25, th: 11 };
  const DEF_BW_BUGS = [{ y: 226, imp: 1.15, d: 1.95, v: 230 }, { y: 205, imp: 1.3, d: 2.6, v: 215 }, { y: 216, imp: 1.55, d: 3.25, v: 225 }, { y: 194, imp: 1.85, d: 3.95, v: 205 }, { y: 232, imp: 2.2, d: 4.65, v: 235 }].sort((a, b) => a.y - b.y);
  function defBarrierScene(g, h, t, u, T) {
    const w = h.w, P = h.sc.P, rgb = h.sc.rgb, rim = defRim(h), B = DEF_BW, vy = 152.8, vx = w * 0.95, xN = w * 0.34;
    const wx = y => vx + (xN - vx) * (y - vy) / (B.yN - vy), qN = 1 / (B.yN - vy), qF = 1 / (B.yF - vy), yAt = f => vy + 1 / (qN + (qF - qN) * f);
    const upAt = f => sm((T - B.rise - f * 0.25) / 0.22) * sm((P - 0.05 - T - (1 - f) * 0.2) / 0.35); // panels rise near-first, sink far-first
    const Hw = (y, f) => B.hk * defLane(y) * upAt(f), thk = y => B.th * defLane(y);
    // the trooper behind the wall (drawn first: the wall hides him below its top edge)
    const yt = B.yN - 9, st = defLane(yt) * 1.18, xt = wx(B.yN) - B.th * defLane(B.yN) * 0.5 - 3 * st, shx = xt + 2 * st, shy = yt - 27 * st;
    // bug states: running in, slammed into the wall, clawing; shot dead in turn
    const bugs = DEF_BW_BUGS.map((b, i) => {
      const s = defLane(b.y), xs = wx(b.y) + 21 * s, ai = defAfter(T, b.imp, P), bi = defBefore(T, b.imp, P), pre = (w + 50 * s - xs) / b.v, ad = defAfter(T, b.d, P), claw = T >= b.imp && T < b.d, dead = !claw && bi <= -pre;
      let x = xs, rot = 0, ph = 0, st2 = 'run';
      if (!claw) { x = xs - bi * b.v; ph = x * 0.2 / s; }
      else { const k = ai; x = xs + 9 * s * Math.sin(Math.min(1, k / 0.22) * Math.PI) * Math.exp(-k * 2) + Math.sin(T * 11 + i) * 1.2 * s; rot = (0.22 + 0.12 * Math.sin(T * 8 + i * 2)) * sm(k / 0.3); ph = T * 16 + i; st2 = 'claw'; }
      return { b, i, s, xs, x, rot, ph, st: dead ? 'dead' : st2, ai, ad, cy: b.y - 13 * s, pre };
    });
    let cur = null; for (const o of bugs) if (o.st === 'claw' && T > o.b.d - 0.5 && (!cur || o.b.d < cur.b.d)) cur = o;
    const firing = cur && T > cur.b.d - 0.42, k0 = Math.floor(T * 13), fa = T * 13 - k0;
    const aim = cur ? Math.atan2(cur.cy - shy, cur.x - 8 * cur.s - shx) : 0.1;
    const qa = defSoldier(g, h, xt, yt, st, Math.max(-0.2, Math.min(0.5, aim)));
    const mz = [shx + Math.cos(qa) * 24.6 * st, shy + Math.sin(qa) * 24.6 * st];
    // the wall: near end cap, the bug-side face in panels, the top edge
    const N = B.n, panel = [];
    for (let i = 0; i < N; i++) { const y0 = yAt(i / N), y1 = yAt((i + 1) / N), f = (i + 0.5) / N; panel.push([y0, y1, f]); }
    const wall = (g, lamps) => { // panels, posts, the near end cap and the lit top edge
      for (let i = N - 1; i >= 0; i--) {
        const [y0, y1, f] = panel[i], h0 = Hw(y0, f), h1 = Hw(y1, f); if (h0 < 0.5) continue;
        const x0 = wx(y0), x1 = wx(y1), q = [x0, y0, x1, y1, x1, y1 - h1, x0, y0 - h0];
        defPoly(g, defLG(g, x0, y0 - h0, x1, y1, ['#56606a', '#363f48', '#1d2329']), q);
        g.save(); g.beginPath(); g.moveTo(q[0], q[1]); for (let j = 2; j < 8; j += 2) g.lineTo(q[j], q[j + 1]); g.closePath(); g.clip();
        const bandH = 0.16; defHazardQ(g, x0, y0 - h0, x1, y1 - h1, h0 * bandH, h1 * bandH);
        g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.9; for (const fy of [0.42, 0.7]) { g.beginPath(); g.moveTo(x0, y0 - h0 * fy); g.lineTo(x1, y1 - h1 * fy); g.stroke(); }
        g.strokeStyle = 'rgba(210,220,226,.16)'; g.lineWidth = 0.7; for (const fy of [0.44, 0.72]) { g.beginPath(); g.moveTo(x0, y0 - h0 * fy + 1); g.lineTo(x1, y1 - h1 * fy + 1); g.stroke(); }
        g.fillStyle = 'rgba(0,0,0,.4)'; for (const fy of [0.28, 0.86]) for (const fx of [0.12, 0.88]) { const px = defLerp(x0, x1, fx), py = defLerp(y0 - h0 * fy, y1 - h1 * fy, fx), r2 = 0.9 * defLane(py + h0 * fy); g.beginPath(); g.arc(px, py, r2, 0, TAU); g.fill(); }
        const sh = g.createLinearGradient(0, y0, 0, y0 - h0); sh.addColorStop(0, 'rgba(0,0,0,.45)'); sh.addColorStop(0.35, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(x0, y1 - h1 - 2, x1 - x0, y0 - (y1 - h1) + 4);
        g.restore();
        // the post between panels, with its status lamp
        const pt = thk(y0) * 0.5; defPoly(g, defLG(g, x0 - pt, 0, x0 + pt, 0, ['#2a3239', '#6a7682', '#2a3239']), [x0 - pt, y0, x0 + pt * 0.6, y0, x0 + pt * 0.6, y0 - h0 - 3 * defLane(y0), x0 - pt, y0 - h0 - 3 * defLane(y0)]);
        if (lamps) defLamp(g, x0, y0 - h0 - 1.5 * defLane(y0), 1.1 * defLane(y0), rgb, 0.55 + 0.45 * Math.sin(t * 5 + i));
      }
      // the top edge and the near end cap
      const hN = Hw(B.yN, 0.05);
      if (hN > 0.5) {
        const xNN = wx(B.yN), tN = thk(B.yN);
        defPoly(g, defLG(g, 0, B.yN - hN, 0, B.yN, ['#4a545e', '#262d34', '#12161a']), [xNN - tN, B.yN, xNN, B.yN, xNN, B.yN - hN, xNN - tN, B.yN - hN]);
        defHazard(g, xNN - tN, B.yN - hN, tN, hN * 0.16);
        g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 1; g.beginPath(); g.moveTo(xNN - tN, B.yN - hN * 0.42); g.lineTo(xNN, B.yN - hN * 0.42); g.stroke();
      }
      g.strokeStyle = rim; g.lineWidth = 1; g.beginPath(); let first = true;
      for (let i = 0; i <= 20; i++) { const f = i / 20, y = yAt(f), hh = Hw(y, Math.min(0.99, f)); if (hh < 0.5) continue; first ? g.moveTo(wx(y), y - hh) : g.lineTo(wx(y), y - hh); first = false; }
      g.stroke();
    };
    if (upAt(0) > 0.999 && upAt(1) > 0.999) { // fully up: the wall is one cached picture, only its lamps change
      defCached(g, h, 'wall' + w.toFixed(1), 0, 0, [0, 96, w, BH], cg => wall(cg, false));
      for (let i = 0; i < N; i++) { const y0 = panel[i][0], h0 = Hw(y0, panel[i][2]); defLamp(g, wx(y0), y0 - h0 - 1.5 * defLane(y0), 1.1 * defLane(y0), rgb, 0.55 + 0.45 * Math.sin(t * 5 + i)); }
    } else wall(g, true);
    const baseDust = panel.map(p => [wx(p[0]), p[0], p[2]]);
    // dents and scorch where the rush hit, and the dust when the panels punch up
    for (const o of bugs) if (T > o.b.imp && T < P - 0.6) { const px = wx(o.b.y), py = o.b.y - 13 * o.s, k = Math.min(1, (T - o.b.imp) / 0.15);
      g.fillStyle = `rgba(10,10,12,${0.5 * k})`; g.beginPath(); g.ellipse(px + 1.5, py, 2.2 * o.s, 5 * o.s, 0, 0, TAU); g.fill();
      g.strokeStyle = `rgba(230,236,240,${0.35 * k})`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(px + 1, py - 4 * o.s); g.lineTo(px + 2.5, py + 3 * o.s); g.stroke(); }
    for (const [x0, y0, f] of baseDust) { const a = T - B.rise - f * 0.25; if (a > 0 && a < 1.2) for (let j = 0; j < 3; j++) smokePuff(g, x0 + (j - 1) * 14 * defLane(y0) * (1 + a), y0 - 4 - a * 12, (6 + a * 14) * defLane(y0) * 0.6, 0.45 * (1 - a / 1.2), '128,112,92'); }
    // the rush, near lanes last
    for (const o of bugs) {
      if (o.st === 'dead') { if (o.ad < 1.8) defDying(g, h, o.xs + 4 * o.s, o.b.y, o.s, o.ad, { kx: 12 * o.s, tilt: -0.1, life: 1.8, seed: 20 + o.i }); continue; }
      if (o.st === 'run' && o.x > w + 60) continue;
      const fl = firing && cur === o && (k0 % 2) ? 0.5 : 0;
      defBug(g, h, o.x, o.b.y, o.s, o.ph, { rot: o.rot, flash: Math.max(fl, o.ai < 0.12 ? 0.6 * (1 - o.ai / 0.12) : 0) });
      if (o.ai < 0.35 && o.st === 'claw') defSparks(g, wx(o.b.y) + 2, o.b.y - 13 * o.s, o.ai, 90 + o.i, 14, o.s * 0.8);
    }
    // the trooper's fire over the top
    if (firing) {
      const tg = [cur.x - 8 * cur.s, cur.cy], r = rng(k0 * 7), hx = tg[0] + (r() - 0.5) * 10 * cur.s, hy = tg[1] + (r() - 0.5) * 8 * cur.s;
      streak(g, defLerp(mz[0], hx, Math.max(0, fa * 1.6 - 0.5)), defLerp(mz[1], hy, Math.max(0, fa * 1.6 - 0.5)), defLerp(mz[0], hx, Math.min(1, fa * 1.6)), defLerp(mz[1], hy, Math.min(1, fa * 1.6)), '255,226,150', 1.5);
      defMuzzle(g, mz[0], mz[1], aim, st * 0.6, k0, 1 - fa * 1.8);
      if (fa > 0.55) { g.save(); g.globalCompositeOperation = 'lighter'; radial(g, hx, hy, 8, [[0, 'rgba(255,240,190,.9)'], [1, 'rgba(255,170,60,0)']]); g.restore(); defIchor(g, hx, hy, fa - 0.55, k0, 5, 70, 1); }
    }
  }
  function defHazardQ(g, x0, y0, x1, y1, h0, h1) { // a hazard band along the top of a wall panel seen in perspective (the caller clips to the panel)
    g.save(); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x1, y1 + h1); g.lineTo(x0, y0 + h0); g.closePath(); g.clip();
    g.fillStyle = DM.trim; g.fill(); g.fillStyle = '#17140c';
    const n = 7; for (let i = 0; i < n; i++) { const fa = i / n, fb = (i + 0.5) / n, xa = defLerp(x0, x1, fa), ya = defLerp(y0, y1, fa), xb = defLerp(x0, x1, fb), yb = defLerp(y0, y1, fb), ha = defLerp(h0, h1, fa), hb = defLerp(h0, h1, fb);
      g.beginPath(); g.moveTo(xa, ya + ha); g.lineTo(xb, yb + hb); g.lineTo(xb + (xb - xa) * 0.9, yb - 1); g.lineTo(xa + (xb - xa) * 0.9, ya - 1); g.closePath(); g.fill(); }
    g.restore();
  }
  const DEF_SCN = { sentry: defSentryScene, mortar: defMortarScene, rsentry: defRocketScene, hmgnest: defHmgScene, atnest: defAtScene, stormrod: defStormScene, mines: defMinesScene, shield: defShieldScene, barrier: defBarrierScene };
  SC.turret = (g, h, t, u) => { (DEF_SCN[h.spec.id] || defSentryScene)(g, h, t, u, u * h.sc.P); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
  SC.turret.meta = id => ({ sentry: { pal: 'teal', P: 4.8, hero: 0.625 }, mortar: { pal: 'amber', P: 5, hero: 0.7 }, rsentry: { pal: 'teal', P: 5.6, hero: 0.545 }, hmgnest: { pal: 'dusk', P: 5.6, hero: 0.4 }, atnest: { pal: 'cold', P: 5.2, hero: 0.56 }, stormrod: { pal: 'night', P: 5, hero: 0.33 }, mines: { pal: 'night', P: 5.4, hero: 0.3 }, shield: { pal: 'dusk', P: 6.2, hero: 0.46 }, barrier: { pal: 'amber', P: 6.6, hero: 0.4 } })[id] || { pal: 'teal', P: 4.8, hero: 0.55 };
  /* ======== hellpod deliveries (SC.pod), the Lantern Flare (SC.flare), extraction (SC.extract) and reinforcement (SC.reinforce) ======== */
  const podDust = h => (h.sc.pal === 'amber' || h.sc.pal === 'dusk' ? '132,114,96' : '104,114,128');
  /* a static part baked once into a sprite at the canvas' density (rs = extra scale it will be drawn at): the box (x0, y0)-(x1, y1) is in
     design units round the anchor (x, y), draw(cg) paints it in the same units. Cleared when the size or the stratagem changes */
  function podCache(g, h, key, x, y, x0, y0, x1, y1, draw, rs) {
    rs = rs || 1; let M = h.podC; if (!M || M.k !== h.k || M.id !== h.spec.id || M.size > 240) { M = h.podC = new Map(); M.k = h.k; M.id = h.spec.id; }
    let c = M.get(key);
    if (!c) { const k = h.k * rs; c = off(Math.max(1, Math.ceil((x1 - x0) * k)), Math.max(1, Math.ceil((y1 - y0) * k))); c.__maPrev = g.canvas.__maPrev;
      const cg = c.getContext('2d'); cg.scale(k, k); cg.translate(-x0, -y0); draw(cg); M.set(key, c); }
    podBlit(g, c, x + x0, y + y0, x1 - x0, y1 - y0);
  }
  /* draws a sprite made at the canvas' density: straight onto the pixels (no resampling, many times cheaper on a CPU canvas) whenever the
     transform is a plain scale that matches it, else scaled as usual */
  function podBlit(g, c, x, y, dw, dh) {
    const m = g.getTransform();
    if (!m.b && !m.c && m.a > 0 && m.d > 0 && Math.abs(m.a * dw - c.width) < 1.5 && Math.abs(m.d * dh - c.height) < 1.5) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, Math.round(m.a * x + m.e), Math.round(m.d * y + m.f)); g.restore(); }
    else g.drawImage(c, x, y, dw, dh);
  }
  /* soldier() baked per aim (steps of 0.025 rad) and rim: rs = the scale it is drawn at when called inside a scaled frame */
  function podSol(g, h, x, y, s, aim, rim, rs) {
    const q = Math.round((aim || 0) / 0.025) * 0.025;
    podCache(g, h, 'S' + s + '|' + q.toFixed(3) + rim, x, y, -18 * s, -47 * s, 30 * s, 2 * s, cg => soldier(cg, 0, 0, s, q, rim), rs);
  }
  /* bug() baked per look, direction and one of 12 leg frames (dark = a colour laid over it for a variant in shadow): one image per bug per frame */
  function podBug(g, h, x, y, s, ph, dir, col, eye, big, dark) {
    const N = 12, f = ((Math.round(ph / TAU * N) % N) + N) % N, d = dir < 0 ? -1 : 1;
    podCache(g, h, 'b' + s.toFixed(2) + (big ? 'B' : '') + d + col + eye + f + (dark || ''), x, y, d > 0 ? -38 * s : -37 * s, -38 * s, d > 0 ? 37 * s : 38 * s, 5 * s, cg => {
      bug(cg, 0, 0, s, f / N * TAU, d, col, eye, big);
      if (dark) { cg.globalCompositeOperation = 'source-atop'; cg.fillStyle = dark; cg.fillRect(-40 * s, -40 * s, 80 * s, 50 * s); } // a shadowed variant: the same shape, nearly black
    });
  }
  const podR = (i, s) => { const v = Math.sin(i * 91.7 + s * 47.3) * 43758.5453; return v - Math.floor(v); }; // a stable random per index
  /* fade the whole scene back to the clean background (k = 1 shows only the background): keeps every loop seamless */
  function podFade(g, h, k) { if (k <= 0.002 || !h.bg) return; g.save(); g.globalCompositeOperation = 'source-over'; g.globalAlpha = cl(k); g.drawImage(h.bg, 0, 0, h.w, BH); g.restore(); }
  /* metal gradient across a part, lit from the top */
  const podMetal = (g, y0, y1, a, b, c) => { const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, a); gr.addColorStop(0.45, b); gr.addColorStop(1, c); return gr; };
  const podPts = (g, a) => { g.beginPath(); g.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.closePath(); };
  const podLine = (g, a) => { g.beginPath(); g.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1]); g.stroke(); };
  /* a stratagem beacon thrown in from the left: Tb = seconds since the throw (it lands at 0.42 on (x, y) and bounces), then it blinks */
  function podBeacon(g, x, y, Tb, s, rgb) {
    if (Tb < 0) return;
    const L = 0.42; let bx = x, by = y, rot = 0;
    if (Tb < L) { const q = Tb / L; bx = x - 170 * (1 - q); by = y - 50 * (1 - q) - 150 * q * (1 - q); rot = (1 - q) * 11; }
    else { const b = Tb - L; if (b < 0.34) { const q = b / 0.34; by = y - Math.abs(Math.sin(q * Math.PI * 2)) * 7 * (1 - q); rot = Math.sin(q * 18) * 0.45 * (1 - q); } }
    const on = Tb > L, bl = on ? 0.5 + 0.5 * Math.sin((Tb - L) * TAU * 2.4) : 0;
    SA = g.globalAlpha; g.save();
    if (on) { g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 2; i++) { const p = ((Tb - L) * 0.9 + i * 0.5) % 1; g.strokeStyle = `rgba(${rgb},${0.7 * (1 - p)})`; g.lineWidth = 1; g.beginPath(); g.ellipse(x, y, (6 + p * 50) * s, (6 + p * 50) * s * 0.2, 0, 0, TAU); g.stroke(); }
      g.save(); g.translate(x, y); g.scale(1, 0.24); spr(g, sprGlow(rgb), 0, 0, 40 * s, 0.5 + 0.3 * bl); g.restore(); g.globalCompositeOperation = 'source-over'; }
    g.translate(bx, by); g.rotate(rot); g.scale(s, s);
    g.fillStyle = '#07090b'; g.beginPath(); g.moveTo(-2.4, 0); g.lineTo(0, 4); g.lineTo(2.4, 0); g.fill();
    g.fillStyle = podMetal(g, -11, 0, '#3c4651', '#1a2027', '#090b0e'); g.beginPath(); g.moveTo(-3, 0); g.lineTo(-3.3, -9); g.lineTo(-2.2, -11); g.lineTo(2.2, -11); g.lineTo(3.3, -9); g.lineTo(3, 0); g.closePath(); g.fill();
    g.fillStyle = `rgb(${rgb})`; g.fillRect(-3.2, -6.6, 6.4, 1.7);
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${palRim(g)},.6)`; g.lineWidth = 0.5; g.beginPath(); g.moveTo(3.3, -9); g.lineTo(3, 0); g.stroke();
    spr(g, sprGlow(rgb), 0, -11.6, 3 + 9 * bl, on ? 0.45 + 0.55 * bl : 0.35); spr(g, sprGlow('255,255,255'), 0, -11.6, 2.4, on ? 0.3 + 0.7 * bl : 0.25);
    g.restore();
  }
  /* the beacon's light column: a wide soft shaft, the shared beam core, motes rising in it and a flare where it meets the ground */
  function podColumn(g, x, yb, grow, a, rgb, T) {
    if (a <= 0 || grow <= 0) return;
    const top = yb - (yb + 30) * grow; SA = g.globalAlpha;
    g.save(); g.globalCompositeOperation = 'lighter';
    const gr = g.createLinearGradient(x - 34, 0, x + 34, 0); gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.5, `rgba(${rgb},${0.2 * a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.fillRect(x - 34, top, 68, yb - top);
    for (let i = 0; i < 9; i++) { const q = (T * (0.35 + podR(i, 1) * 0.3) + podR(i, 2)) % 1, my = yb - q * (yb - top); spr(g, sprGlow(rgb), x + (podR(i, 3) - 0.5) * 12, my, 2 + podR(i, 4) * 2, a * Math.sin(q * Math.PI) * 0.8); }
    g.restore();
    beam(g, x, top, yb, 7, rgb, a);
    g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, yb); g.scale(4, 0.5); spr(g, sprGlow(rgb), 0, 0, 24, 0.7 * a); g.restore();
  }
  /* a pod's fall: it travels along its nose (angle a) at constant speed and reaches (x, y) at ti, D units after it appears */
  const podAt = (x, y, a, D, Df, ti, T) => { const r = D * cl((ti - T) / Df); return [x + Math.sin(a) * r, y - Math.cos(a) * r]; };
  /* the falling pod with its plasma tail and a smoke trail that stays in the sky and drifts after the impact */
  function podFall(g, h, x, y, a, s, rgb, D, Df, ti, T) {
    const t0 = ti - Df, dust = h.sc.pal === 'night' || h.sc.pal === 'cold' ? '120,128,140' : '150,136,120';
    if (T < t0) return;
    for (let k = 0; ; k++) { // the smoke trail: puffs left at fixed times along the path, each ageing on its own
      const tk = t0 + k * 0.03; if (tk > Math.min(T, ti)) break;
      const age = T - tk, [px, py] = podAt(x, y, a, D, Df, ti, tk), r0 = (4 + age * 20) * s; if (age > 2.2 || py < -30 - r0) continue;
      smokePuff(g, px + age * 12 + Math.sin(k * 1.7) * age * 5, py - 8 * s - age * 8, r0, 0.42 * cl(age / 0.06) * (1 - age / 2.2) ** 1.4, dust);
    }
    if (T >= ti) return;
    const [px, py] = podAt(x, y, a, D, Df, ti, T), nx = -Math.sin(a), ny = Math.cos(a), tip = 34 * s;
    fireTrail(g, px + nx * tip * 0.25, py + ny * tip * 0.25, a, 190 * s, 15 * s, 1);
    g.save(); g.globalCompositeOperation = 'lighter'; // the bow shock ahead of the nose
    g.translate(px + nx * tip, py + ny * tip); g.rotate(a); g.scale(1, 0.55); spr(g, sprGlow('255,190,120'), 0, 4 * s, 30 * s, 0.85); g.restore();
    pod(g, px, py, a, s, rgb, { heat: 1, T });
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,220,170,.5)'; g.lineWidth = 0.8; // speed lines
    for (let i = 0; i < 5; i++) { const o = (podR(i, 3) - 0.5) * 34 * s, l = (40 + podR(i, 4) * 60) * s, ox = px - ny * o, oy = py + nx * o; g.beginPath(); g.moveTo(ox - nx * l, oy - ny * l); g.lineTo(ox - nx * l * 0.35, oy - ny * l * 0.35); g.stroke(); }
    g.restore();
  }
  /* the landing: flash, a shock ring on the ground, dust rolling out both ways, a fireball with chunks (blast) and a scorched crater */
  function podImpact(g, h, x, y, age, s, rgb, seed, dk) {
    if (age < 0 || age > 2.3) return;
    const dust = podDust(h), cold = h.sc.pal === 'cold' || h.sc.pal === 'night', ga = g.globalAlpha, fo = cl((2.3 - age) / 0.8);
    g.globalAlpha = ga * fo; SA = g.globalAlpha;
    g.save(); g.translate(x, y + 1); g.scale(1, 0.18); spr(g, sprSoft('8,6,5'), 0, 0, 70 * s, 0.75 * cl(age / 0.1)); g.restore();
    g.save(); g.globalCompositeOperation = 'lighter';
    if (age < 0.7) { const k = (1 - age / 0.7) ** 2; spr(g, sprGlow('255,230,190'), x, y - 14 * s, (40 + 60 * k) * s, k); g.save(); g.translate(x, y); g.scale(3.2, 0.32); spr(g, sprGlow(rgb), 0, 0, 50 * s, k); g.restore(); }
    if (age < 0.55) { const q = age / 0.55, R = (24 + q * 240) * s; g.strokeStyle = `rgba(255,240,220,${0.75 * (1 - q) ** 1.5})`; g.lineWidth = 2.2 * (1 - q) + 0.4; g.beginPath(); g.ellipse(x, y + 1, R, R * 0.16, 0, 0, TAU); g.stroke();
      g.strokeStyle = `rgba(${rgb},${0.5 * (1 - q)})`; g.lineWidth = 1; g.beginPath(); g.ellipse(x, y + 1, R * 0.7, R * 0.11, 0, 0, TAU); g.stroke(); }
    g.restore();
    for (let i = 0; i < 6; i++) { // the dust skirt
      const sd = i % 2 ? 1 : -1, v = (90 + podR(i, seed) * 130) * s, dl = podR(i, seed + 1) * 0.08, tt = age - dl; if (tt < 0) continue;
      const d = v * (1 - Math.exp(-tt * 2.2)) / 2.2, r0 = (10 + tt * 9 + podR(i, seed + 2) * 6) * s, px = x + sd * (14 * s + d), py = y - r0 * 0.4 - tt * (3 + podR(i, seed + 3) * 6);
      smokePuff(g, px, py, r0, 0.66 * (dk || 1) * cl(tt / 0.06) * cl((2.4 - tt) / 1.4), dust);
    }
    blast(g, x, y - 2, age, 12 * s, seed, cold);
    g.globalAlpha = ga;
  }
  /* a dirt mound in front of the buried nose of a landed pod */
  function podMound(g, h, x, y, s) {
    const P = PAL[h.sc.pal] || PAL.cold;
    g.fillStyle = P.rock; g.beginPath(); g.moveTo(x - 30 * s, y + 2); g.quadraticCurveTo(x - 18 * s, y - 6 * s, x - 6 * s, y - 4 * s); g.quadraticCurveTo(x, y - 7 * s, x + 7 * s, y - 4.5 * s); g.quadraticCurveTo(x + 20 * s, y - 6 * s, x + 31 * s, y + 2); g.closePath(); g.fill();
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${P.rim},.25)`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x - 24 * s, y - 1.6 * s); g.quadraticCurveTo(x - 14 * s, y - 6 * s, x - 6 * s, y - 4.4 * s); g.moveTo(x + 7 * s, y - 4.9 * s); g.quadraticCurveTo(x + 18 * s, y - 6 * s, x + 26 * s, y - 1.5 * s); g.stroke(); g.restore();
    for (let i = 0; i < 7; i++) { const ox = (podR(i, 9) - 0.5) * 70 * s, r0 = (1 + podR(i, 10) * 2.4) * s; g.fillStyle = P.rock; g.beginPath(); g.ellipse(x + ox, y + 1 + podR(i, 11) * 3, r0 * 1.4, r0, 0, 0, TAU); g.fill(); }
  }
  /* steam venting from the seams of a landed pod */
  function podSteam(g, h, x, y, age, s) {
    const life = cl(1 - age / 4); if (life <= 0 || age < 0) return;
    for (let i = 0; i < 4; i++) { const ph = (age * 0.9 + i / 4) % 1, sd = i % 2 ? 1 : -1, px = x + sd * (14 + ph * 22) * s, py = y - (6 + ph * 30) * s;
      smokePuff(g, px, py, (5 + ph * 11) * s, 0.3 * (1 - ph) * cl(ph / 0.15) * life, '190,196,204'); }
  }
  /* ---- payloads ---- */
  /* the weapon render as a flat silhouette in the category colour, for the hologram's glow and scan band (cached on the handle) */
  function podSil(h, art, rgb) {
    const c = h.podSil; if (c && c.art === art && c.rgb === rgb) return c.cv;
    const cv = off(art.naturalWidth || art.width || 840, art.naturalHeight || art.height || 460), g = cv.getContext('2d');
    g.drawImage(art, 0, 0, cv.width, cv.height);
    const d = g.getImageData(0, 0, cv.width, cv.height).data; let x0 = cv.width, y0 = cv.height, x1 = 0, y1 = 0; // the gun's own bounds (the faint floor shadow left out)
    for (let y = 0; y < cv.height; y += 2) for (let x = 0; x < cv.width; x += 2) if (d[(y * cv.width + x) * 4 + 3] > 150) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0) { x0 = 0; y0 = 0; x1 = cv.width; y1 = cv.height; }
    g.globalCompositeOperation = 'source-in'; g.fillStyle = `rgb(${rgb})`; g.fillRect(0, 0, cv.width, cv.height);
    cv.bb = [x0 / cv.width, y0 / cv.height, x1 / cv.width, y1 / cv.height];
    h.podSil = { art, rgb, cv }; return cv;
  }
  const podName = id => { const c = typeof CALLIN_BY_ID !== 'undefined' && CALLIN_BY_ID[id]; return String((c && c.name) || (typeof WEAPONS !== 'undefined' && WEAPONS[id] && WEAPONS[id].name) || id).toUpperCase(); };
  /* corner brackets and a caption round a box, in the category colour */
  function podFrame(g, x0, y0, bw, bh, rgb, a, cap, sub) {
    if (a <= 0.01) return;
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = (g.globalAlpha || 1) * a; g.strokeStyle = `rgba(${rgb},.85)`; g.lineWidth = 1.1; const L = 10;
    for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x0 + bw, y0, -1, 1], [x0, y0 + bh, 1, -1], [x0 + bw, y0 + bh, -1, -1]]) { g.beginPath(); g.moveTo(cx, cy + sy * L); g.lineTo(cx, cy); g.lineTo(cx + sx * L, cy); g.stroke(); }
    if (cap) { // the caption, set once into a sprite (text is slow to draw every frame)
      const cy = Math.min(BH - 14, y0 + bh + 14), hh = g.canvas.__maPrev;
      const put = cg => { cg.font = "700 12px 'Barlow Condensed', 'Arial Narrow', sans-serif"; cg.textBaseline = 'alphabetic'; cg.fillStyle = `rgba(${rgb},1)`; cg.fillText(cap, 0, 0);
        const tw = cg.measureText(cap).width; cg.fillStyle = `rgba(${rgb},.45)`; cg.fillRect(0, 3, Math.max(tw, bw - 4), 0.8);
        if (sub) { cg.font = "600 8.5px 'Barlow Condensed', 'Arial Narrow', sans-serif"; cg.fillStyle = `rgba(${rgb},.75)`; cg.fillText(sub, 0, 12); } };
      const F1 = "700 12px 'Barlow Condensed'", F2 = "600 8.5px 'Barlow Condensed'", fs = document.fonts; // bake only once both weights are in
      let ok = !!(fs && fs.check(F1) && fs.check(F2)); if (fs && !ok && !podFrame.req) { podFrame.req = 1; fs.load(F1).catch(() => {}); fs.load(F2).catch(() => {}); }
      if (hh && hh.k && ok) podCache(g, hh, 'T' + cap + sub + rgb + bw, x0 + 2, cy, -2, -12, Math.max(300, bw + 4), 16, put);
      else { g.save(); g.translate(x0 + 2, cy); put(g); g.restore(); }
    }
    g.restore();
  }
  /* a support weapon as a hologram over the open pod: a projector cone, the render building from the bottom, an outline glow and a scan band.
     The gun's own pixel bounds (podSil) place it: bw wide at most, centred on (cx, cy) */
  /* the hologram's outline glow (four offset silhouettes) and the render itself, pre-scaled to their drawn size once */
  function podHoloSpr(h, art, sil, aw, ah) {
    const key = aw.toFixed(1) + '|' + h.k, c = h.podHS; if (c && c.art === art && c.sil === sil && c.key === key) return c;
    const bb = sil.bb, gw = (bb[2] - bb[0]) * aw + 6, gh = (bb[3] - bb[1]) * ah + 6, ox = 3 - bb[0] * aw, oy = 3 - bb[1] * ah; // cropped to the gun
    const k = h.k, c2 = off(Math.ceil(gw * k), Math.ceil(gh * k)), cg = c2.getContext('2d');
    cg.scale(k, k); cg.globalCompositeOperation = 'lighter'; cg.globalAlpha = 0.7; for (const [dx, dy] of [[-1.8, 0], [1.8, 0], [0, -1.8], [0, 1.8]]) cg.drawImage(sil, ox + dx, oy + dy, aw, ah);
    cg.globalCompositeOperation = 'source-over'; cg.globalAlpha = 1; cg.drawImage(art, ox, oy, aw, ah);
    return (h.podHS = { art, sil, key, c: c2, gw, gh });
  }
  function podHolo(g, h, cx, cy, T, k, rgb, baseY) {
    if (h.podArtId !== h.spec.id || !h.podArt) { h.podArt = holoArt(h); h.podArtId = h.spec.id; } // holoArt rebuilds its SVG text on every call: keep what it gave
    const art = h.podArt; if (!art || k <= 0) return;
    const sil = podSil(h, art, rgb), bb = sil.bb, sw = sil.width, shh = sil.height, ar = 460 / 840;
    const bw = Math.min(h.w * 0.6, 380), sc = Math.min(bw / (bb[2] - bb[0]), 118 / ((bb[3] - bb[1]) * ar)), aw = sc, ah = sc * ar; // the drawn image box
    const gw = (bb[2] - bb[0]) * aw, gh = (bb[3] - bb[1]) * ah, bob = Math.sin(T * 1.6) * 2.4, gx = cx - gw / 2, gy = cy - gh / 2 + bob, x0 = gx - bb[0] * aw, y0 = gy - bb[1] * ah;
    const rv = sm(k / 0.8), fl = 0.92 + 0.08 * Math.sin(T * 43) * Math.sin(T * 17);
    SA = g.globalAlpha; g.save(); g.globalCompositeOperation = 'lighter';
    let gr = g.createLinearGradient(0, baseY, 0, gy + gh * 0.6); gr.addColorStop(0, `rgba(${rgb},${0.5 * k})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.beginPath(); g.moveTo(cx - 8, baseY); g.lineTo(cx + 8, baseY); g.lineTo(gx + gw * 0.88, gy + gh * 0.7); g.lineTo(gx + gw * 0.12, gy + gh * 0.7); g.closePath(); g.fill();
    { const p = (T * 0.6) % 1; g.strokeStyle = `rgba(${rgb},${0.55 * k * (1 - p)})`; g.lineWidth = 0.8; g.beginPath(); g.ellipse(cx, baseY, 12 + p * gw * 0.45, (12 + p * gw * 0.45) * 0.16, 0, 0, TAU); g.stroke(); }
    g.strokeStyle = `rgba(${rgb},${0.6 * k})`; g.lineWidth = 1; g.beginPath(); g.ellipse(cx, baseY, 30, 5, 0, 0, TAU); g.stroke();
    const sa0 = SA, gr2 = Math.round(gw * 0.5); g.globalAlpha = sa0 * 0.4 * k; podCache(g, h, 'hg' + gr2 + rgb, cx, cy + bob, -gr2, -gr2 * 0.42, gr2, gr2 * 0.42, cg => { cg.scale(1, 0.42); SA = 1; spr(cg, sprGlow(rgb), 0, 0, gr2, 1); }); SA = sa0; g.globalAlpha = sa0;
    const cut = gy + gh * (1 - rv);
    g.beginPath(); g.rect(gx - 30, cut, gw + 60, gh + 60); g.clip();
    const hs = podHoloSpr(h, art, sil, aw, ah);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = SA * fl * cl(k * 1.3); podBlit(g, hs.c, gx - 3, gy - 3, hs.gw, hs.gh);
    g.globalCompositeOperation = 'lighter';
    { const p = (T * 0.42) % 1, by = gy - 4 + p * (gh + 8), bh = 6; g.globalAlpha = SA * 0.6 * k * Math.sin(p * Math.PI); g.drawImage(sil, bb[0] * sw, (by - y0) / ah * shh, (bb[2] - bb[0]) * sw, bh / ah * shh, gx, by, gw, bh); }
    g.restore();
    if (rv < 1) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(${rgb},.95)`; g.fillRect(gx - 16, cut - 0.7, gw + 32, 1.4); g.translate(cx, cut); g.scale(1, 0.06); spr(g, sprGlow(rgb), 0, 0, gw * 0.6, 0.9); g.restore(); }
    podFrame(g, gx - 12, gy - 10, gw + 24, gh + 20, rgb, sm((k - 0.6) / 0.4), podName(h.spec.id), 'SUPPORT WEAPON  //  PICK UP FROM THE POD');
  }
  const podLimb = (g, x0, y0, x1, y1, w0, w1, fill) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
    g.fillStyle = fill; g.beginPath(); g.moveTo(x0 + nx * w0, y0 + ny * w0); g.lineTo(x1 + nx * w1, y1 + ny * w1); g.lineTo(x1 - nx * w1, y1 - ny * w1); g.lineTo(x0 - nx * w0, y0 - ny * w0); g.closePath(); g.fill(); };
  const podIK = (hx, hy, ax, ay, L1, L2, back) => { // a two-bone leg: the knee, and the ankle clamped to reach
    let dx = ax - hx, dy = ay - hy, d = Math.hypot(dx, dy) || 0.001; const mx = (L1 + L2) * 0.995; if (d > mx) { dx *= mx / d; dy *= mx / d; d = mx; }
    const a0 = Math.atan2(dy, dx), ac = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d)))), a1 = back ? a0 + ac : a0 - ac;
    return [hx + Math.cos(a1) * L1, hy + Math.sin(a1) * L1, hx + dx, hy + dy];
  };
  /* the Oathkeeper Walker, side view facing right, feet on (x, y), about 120 units tall at s = 1: reverse-jointed legs, an armoured cab with a
     lit canopy, a cannon arm and a rocket rack. o: up 0..1 (crouched → standing), T, aim, fire 0..1 */
  function podWalker(g, x, y, s, o) {
    SA = g.globalAlpha; const rim = palRim(g), up = o.up, T = o.T || 0, hipY = -32 - 28 * up + Math.sin(T * 2.1) * 0.8 * up;
    g.save(); g.translate(x, y); g.scale(s, s); g.lineJoin = 'round'; g.lineCap = 'round';
    const leg = (ox, fx, far) => {
      const hy = hipY + 3, [kx, ky, ex, ey] = podIK(ox, hy, fx, -10, 32, 34, true), c1 = far ? '#0b0e12' : '#262f39', c2 = far ? '#080a0d' : '#1a2129';
      podLimb(g, ox, hy, kx, ky, 8.5, 6, c1);
      g.strokeStyle = far ? '#11151a' : '#3a4550'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(ox + 4, hy + 5); g.lineTo(kx + 3, ky - 3); g.stroke();
      podLimb(g, kx, ky, ex, ey, 5.5, 4.2, c2);
      g.strokeStyle = far ? '#0e1216' : '#2e3742'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(kx + 2, ky + 4); g.lineTo(ex + 3, ey - 6); g.stroke();
      g.fillStyle = c1; g.beginPath(); g.moveTo(ex - 5, ey - 2); g.lineTo(ex + 5, ey - 3); g.lineTo(ex + 20, -3); g.lineTo(ex + 23, 0); g.lineTo(ex - 14, 0); g.lineTo(ex - 11, -3.5); g.closePath(); g.fill();
      g.fillStyle = far ? '#0d1014' : '#323c47'; for (const [jx, jy, r] of [[ox, hy, 7.5], [kx, ky, 6], [ex, ey, 4.4]]) { g.beginPath(); g.arc(jx, jy, r, 0, TAU); g.fill(); }
      g.fillStyle = far ? '#050608' : '#0f1317'; for (const [jx, jy, r] of [[ox, hy, 3], [kx, ky, 2.4], [ex, ey, 1.8]]) { g.beginPath(); g.arc(jx, jy, r, 0, TAU); g.fill(); }
      if (!far) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rim},.55)`; g.lineWidth = 0.9; g.beginPath(); g.arc(ox, hy, 7.5, -2.2, -0.4); g.moveTo(kx + 2, ky - 5); g.lineTo(ex + 3.5, ey - 3); g.moveTo(ex + 6, ey - 3); g.lineTo(ex + 20, -3); g.stroke(); g.restore(); }
    };
    leg(-6, -12, true);
    g.save(); g.translate(0, hipY); g.rotate((1 - up) * 0.1);
    // rocket rack on the far shoulder
    g.fillStyle = '#0e1216'; g.fillRect(-30, -62, 26, 16); g.fillStyle = '#171d23'; g.fillRect(-30, -62, 26, 3);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { g.fillStyle = '#040506'; g.beginPath(); g.arc(-8 - j * 0.1, -58.5 + i * 4.6, 1.7, 0, TAU); g.fill(); g.fillStyle = '#b8402a'; g.beginPath(); g.arc(-8.3, -58.5 + i * 4.6, 0.8, 0, TAU); g.fill(); }
    g.fillStyle = '#0b0e12'; g.fillRect(-20, -48, 8, 6);
    g.strokeStyle = '#0c0f13'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-24, -44); g.lineTo(-34, -72); g.stroke(); // antenna
    g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('255,70,60'), -34, -72, 3 + 3 * (Math.sin(T * 6) > 0.6 ? 1 : 0), 0.9); g.globalCompositeOperation = 'source-over';
    // hip block and the cab
    g.fillStyle = '#12171c'; g.beginPath(); g.moveTo(-16, -2); g.lineTo(16, -2); g.lineTo(13, 9); g.lineTo(-13, 9); g.closePath(); g.fill();
    g.fillStyle = podMetal(g, -47, 2, '#4c5762', '#222a33', '#0b0e12'); podPts(g, [-30, -4, -35, -22, -27, -42, 0, -47, 22, -42, 38, -29, 40, -14, 28, -1, -20, 2]); g.fill();
    g.fillStyle = 'rgba(0,0,0,.28)'; podPts(g, [-30, -4, -35, -22, -12, -20, 40, -14, 28, -1, -20, 2]); g.fill();
    const cg = g.createLinearGradient(8, -41, 26, -24); cg.addColorStop(0, 'rgba(150,215,240,.95)'); cg.addColorStop(0.45, 'rgba(40,110,150,.95)'); cg.addColorStop(1, 'rgba(8,28,44,1)');
    g.fillStyle = cg; podPts(g, [6, -41, 21, -37.5, 35, -27, 19, -24.5, 5, -30]); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.7; podLine(g, [-33, -22, -12, -20, 40, -14]); podLine(g, [-6, -46, -8, -21]); podLine(g, [-20, 2, -22, -10]);
    g.fillStyle = '#d9a52e'; podPts(g, [-28, -10, -6, -12, -6, -9, -28, -7]); g.fill();
    g.fillStyle = '#141414'; for (let i = 0; i < 4; i++) { const sx = -26 + i * 5.5; podPts(g, [sx, -7.2, sx + 2, -7.4, sx + 4, -11.6, sx + 2, -11.4]); g.fill(); }
    g.fillStyle = 'rgba(220,228,236,.5)'; g.font = "700 7px 'Barlow Condensed', sans-serif"; g.fillText('OK-2', -26, -27);
    g.fillStyle = '#05070a'; for (let i = 0; i < 3; i++) g.fillRect(-34 + i * 0.6, -34 + i * 4, 4, 1.6); // rear vents
    g.globalCompositeOperation = 'lighter';
    spr(g, sprGlow('255,130,50'), -34, -30, 9, 0.35 + 0.15 * Math.sin(T * 9));
    g.strokeStyle = `rgba(${rim},.75)`; g.lineWidth = 0.9; podLine(g, [-34, -24, -27, -42, 0, -47, 22, -42, 38, -29, 40, -15]);
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 0.6; podLine(g, [9, -39, 20, -36]);
    spr(g, sprGlow('200,236,255'), 39, -20, 6, 0.9); // headlamp
    const hc = g.createLinearGradient(40, -20, 140, 10); hc.addColorStop(0, 'rgba(200,230,255,.28)'); hc.addColorStop(1, 'rgba(200,230,255,0)');
    g.fillStyle = hc; g.beginPath(); g.moveTo(40, -21); g.lineTo(150, -6); g.lineTo(140, 34); g.lineTo(40, -18); g.closePath(); g.fill();
    g.globalCompositeOperation = 'source-over';
    // the cannon arm on the near side
    g.save(); g.translate(16, -15); g.rotate(o.aim || 0);
    g.fillStyle = '#0b0e12'; g.fillRect(-6, 3, 14, 9); g.fillStyle = '#1e252d'; g.fillRect(-4, 4.5, 10, 6);
    g.fillStyle = podMetal(g, -7, 6, '#4a545f', '#232a33', '#0b0e12'); g.fillRect(-6, -7, 32, 13);
    g.fillStyle = '#12171c'; g.fillRect(26, -3.4, 36, 6.8); g.fillStyle = '#0a0d10'; for (let i = 0; i < 5; i++) g.fillRect(30 + i * 5.5, -3.4, 2, 6.8);
    g.fillStyle = '#1b2128'; g.fillRect(60, -5, 9, 10); g.fillStyle = '#05070a'; g.fillRect(64, -5, 1.4, 10);
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rim},.7)`; g.lineWidth = 0.8; podLine(g, [-6, -7, 26, -7]); podLine(g, [26, -3.4, 69, -3.6]);
    if (o.fire > 0) { const f = o.fire; spr(g, sprGlow('255,220,150'), 72, 0, 26 * f, 1); spr(g, sprGlow('255,255,240'), 71, 0, 8 * f, 1);
      g.fillStyle = `rgba(255,230,170,${f})`; g.beginPath(); g.moveTo(69, -3); g.lineTo(69 + 22 * f, 0); g.lineTo(69, 3); g.fill(); g.beginPath(); g.moveTo(70, -2); g.lineTo(76, -9 * f); g.lineTo(73, -1); g.moveTo(70, 2); g.lineTo(76, 9 * f); g.lineTo(73, 1); g.fill(); }
    g.restore();
    g.restore();
    leg(4, 8, false);
    g.restore();
  }
  /* the Dustjack Rover, side view facing right, wheels on (x, y), about 140 units long at s = 1. o: roll (wheel turn), pitch, aim (roof gun), T, fire, dust */
  function podRover(g, x, y, s, o) {
    SA = g.globalAlpha; const rim = palRim(g), T = o.T || 0;
    g.save(); g.translate(x, y); g.scale(s, s); g.lineJoin = 'round'; g.lineCap = 'round';
    const wheel = (wx, wy, r, far) => {
      g.fillStyle = far ? '#040506' : '#0a0c0e'; g.beginPath(); g.arc(wx, wy, r, 0, TAU); g.fill();
      g.fillStyle = far ? '#0a0c0e' : '#1b1f24';
      for (let i = 0; i < 14; i++) { const a = o.roll + i / 14 * TAU, c = Math.cos(a), sn = Math.sin(a); g.beginPath(); g.moveTo(wx + c * r * 0.82 - sn * 1.3, wy + sn * r * 0.82 + c * 1.3); g.lineTo(wx + c * r * 1.03 - sn * 1.6, wy + sn * r * 1.03 + c * 1.6); g.lineTo(wx + c * r * 1.03 + sn * 1.6, wy + sn * r * 1.03 - c * 1.6); g.lineTo(wx + c * r * 0.82 + sn * 1.3, wy + sn * r * 0.82 - c * 1.3); g.fill(); }
      g.fillStyle = far ? '#0c0f12' : podMetal(g, wy - r * 0.55, wy + r * 0.55, '#56616c', '#262e37', '#0d1014'); g.beginPath(); g.arc(wx, wy, r * 0.56, 0, TAU); g.fill();
      g.strokeStyle = far ? '#050607' : '#0e1114'; g.lineWidth = 1.6; g.beginPath(); for (let i = 0; i < 5; i++) { const a = o.roll + i / 5 * TAU; g.moveTo(wx + Math.cos(a) * r * 0.18, wy + Math.sin(a) * r * 0.18); g.lineTo(wx + Math.cos(a) * r * 0.5, wy + Math.sin(a) * r * 0.5); } g.stroke();
      g.fillStyle = far ? '#5a4a1c' : '#d9a52e'; g.beginPath(); g.arc(wx, wy, r * 0.16, 0, TAU); g.fill();
      if (!far) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rim},.45)`; g.lineWidth = 0.9; g.beginPath(); g.arc(wx, wy, r, -1.9, -0.2); g.stroke(); g.restore(); }
    };
    const R = 16;
    wheel(-36, -R - 2, R, true); wheel(50, -R - 2, R, true);
    g.save(); g.translate(0, -26); g.rotate(o.pitch || 0); g.translate(0, 26);
    g.strokeStyle = '#0b0e11'; g.lineWidth = 3; podLine(g, [-42, -R, -30, -30]); podLine(g, [44, -R, 30, -30]);
    // the roll cage behind the body
    g.strokeStyle = '#0f1317'; g.lineWidth = 2.6; podLine(g, [-34, -40, -30, -72, 14, -72, 34, -40]); podLine(g, [-8, -40, -8, -72]); podLine(g, [-30, -72, -8, -42]);
    const gl = g.createLinearGradient(14, -72, 30, -44); gl.addColorStop(0, 'rgba(170,215,240,.38)'); gl.addColorStop(1, 'rgba(40,80,110,.18)'); g.fillStyle = gl; podPts(g, [14, -72, 34, -42, 24, -42, 10, -68]); g.fill();
    // driver
    g.fillStyle = '#0c0f13'; podPts(g, [-10, -42, -9, -52, -3, -55, 5, -53, 7, -42]); g.fill();
    g.fillStyle = '#151b22'; g.beginPath(); g.moveTo(-6, -55); g.quadraticCurveTo(-6, -64, 0, -64.5); g.quadraticCurveTo(6, -64, 6.4, -57); g.lineTo(6.5, -54); g.lineTo(-5, -54); g.closePath(); g.fill();
    g.fillStyle = 'rgba(120,226,255,.95)'; g.fillRect(1.5, -60.2, 5, 1.3);
    // body
    g.fillStyle = podMetal(g, -44, -14, '#525d68', '#252d36', '#0b0e12'); podPts(g, [-66, -20, -69, -34, -58, -44, 24, -44, 50, -38, 70, -29, 71, -21, 60, -16, -58, -16]); g.fill();
    g.fillStyle = 'rgba(0,0,0,.3)'; podPts(g, [-66, -20, -68, -28, 70, -24, 71, -21, 60, -16, -58, -16]); g.fill();
    g.fillStyle = '#d9a52e'; g.fillRect(-56, -33, 96, 2.6); g.fillStyle = '#141414'; for (let i = 0; i < 6; i++) { const sx = 22 + i * 3.4; podPts(g, [sx, -30.4, sx + 1.4, -30.4, sx + 2.8, -33, sx + 1.4, -33]); g.fill(); }
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.7; podLine(g, [-20, -44, -22, -17]); podLine(g, [28, -43, 30, -17]);
    g.fillStyle = 'rgba(225,230,236,.5)'; g.font = "700 7px 'Barlow Condensed', sans-serif"; g.fillText('DJ-7', -14, -36);
    g.fillStyle = '#0b0e11'; podPts(g, [-62, -42, -74, -50, -72, -53, -59, -45]); g.fill(); // exhaust
    // fenders over the near wheels
    g.strokeStyle = '#161b21'; g.lineWidth = 4.2; g.beginPath(); g.arc(-42, -R - 2, R + 4, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); g.beginPath(); g.arc(44, -R - 2, R + 4, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = `rgba(${rim},.75)`; g.lineWidth = 0.9; podLine(g, [-69, -34, -58, -44, 24, -44, 50, -38, 70, -29]); podLine(g, [-30, -72, 14, -72, 34, -40]);
    g.strokeStyle = `rgba(${rim},.4)`; g.beginPath(); g.arc(-42, -R - 2, R + 6, Math.PI * 1.15, Math.PI * 1.85); g.arc(44, -R - 2, R + 6, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
    spr(g, sprGlow('230,240,255'), 69, -29, 7, 1); spr(g, sprGlow('255,60,40'), -68, -31, 5, 0.9);
    const hc = g.createLinearGradient(70, -29, 190, -10); hc.addColorStop(0, 'rgba(220,236,255,.3)'); hc.addColorStop(1, 'rgba(220,236,255,0)'); g.fillStyle = hc;
    g.beginPath(); g.moveTo(70, -31); g.lineTo(200, -24); g.lineTo(190, 16); g.lineTo(70, -27); g.closePath(); g.fill();
    g.globalCompositeOperation = 'source-over';
    // the roof gun on its ring mount
    g.fillStyle = '#0d1115'; g.fillRect(-17, -78, 6, 7); g.fillRect(-22, -73, 16, 2.4);
    g.save(); g.translate(-14, -81); g.rotate(o.aim || 0);
    g.fillStyle = '#1a2027'; podPts(g, [4, -12, 8, -12, 8, 8, 4, 8]); g.fill();
    g.fillStyle = podMetal(g, -5, 5, '#4a545f', '#222931', '#0a0d10'); g.fillRect(-10, -5, 20, 10);
    g.fillStyle = '#10141a'; g.fillRect(10, -3.2, 26, 2.2); g.fillRect(10, 1, 26, 2.2); g.fillRect(28, -4, 4, 8);
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rim},.7)`; g.lineWidth = 0.7; podLine(g, [-10, -5, 10, -5]); podLine(g, [4, -12, 8, -12]);
    if (o.fire > 0) { spr(g, sprGlow('255,220,150'), 38, 0, 18 * o.fire, 1); spr(g, sprGlow('255,255,240'), 37, 0, 6 * o.fire, 1); }
    g.restore();
    g.restore();
    wheel(-42, -R - 2, R, false); wheel(44, -R - 2, R, false);
    g.restore();
  }
  /* backpacks in front view, centred on (x, y), about 60 units tall at s = 1 */
  function podPackShell(g, rim, col) { // the common armoured shell, straps and a spine
    g.strokeStyle = '#0a0c0f'; g.lineWidth = 4; g.beginPath(); g.moveTo(-10, -26); g.quadraticCurveTo(-12, -44, -4, -40); g.moveTo(10, -26); g.quadraticCurveTo(12, -44, 4, -40); g.stroke();
    g.fillStyle = podMetal(g, -32, 24, col[0], col[1], col[2]); podPts(g, [-11, -32, 11, -32, 14, -24, 13, 18, 8, 25, -8, 25, -13, 18, -14, -24]); g.fill();
    g.fillStyle = 'rgba(0,0,0,.22)'; podPts(g, [-14, -24, -11, -32, -2, -32, -3, 25, -8, 25, -13, 18]); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.6; podLine(g, [-13, -8, 13, -8]); podLine(g, [0, -31, 0, 24]);
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rim},.7)`; g.lineWidth = 0.8; podLine(g, [-11, -32, 11, -32, 14, -24, 13, 18, 8, 25]); g.restore();
  }
  const podCyl = (g, x, y0, w, h, a, b, c) => { const gr = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0); gr.addColorStop(0, c); gr.addColorStop(0.62, a); gr.addColorStop(0.85, b); gr.addColorStop(1, c); g.fillStyle = gr; g.beginPath(); g.moveTo(x - w / 2, y0 + w * 0.3); g.quadraticCurveTo(x - w / 2, y0, x, y0); g.quadraticCurveTo(x + w / 2, y0, x + w / 2, y0 + w * 0.3); g.lineTo(x + w / 2, y0 + h - w * 0.3); g.quadraticCurveTo(x + w / 2, y0 + h, x, y0 + h); g.quadraticCurveTo(x - w / 2, y0 + h, x - w / 2, y0 + h - w * 0.3); g.closePath(); g.fill(); };
  function podJumpPack(g, x, y, s, T, thr, rgb) { // two thruster pods angled out from an armoured spine, flames from the bells
    const rim = palRim(g); SA = g.globalAlpha;
    g.save(); g.translate(x, y); g.scale(s, s); g.lineJoin = 'round';
    const pods = [[-1, -0.2], [1, 0.2]];
    if (thr > 0) {
      g.save(); g.globalCompositeOperation = 'lighter';
      for (const [sd, an] of pods) { g.save(); g.translate(sd * 22.3, 25); g.rotate(-an);
        const f = 0.8 + 0.2 * Math.sin(T * 53 + sd) * Math.sin(T * 21 + sd), L = 64 * thr * f, wd = 7.5;
        let gr = g.createLinearGradient(0, 0, 0, L); gr.addColorStop(0, 'rgba(255,236,190,.95)'); gr.addColorStop(0.22, 'rgba(255,150,60,.75)'); gr.addColorStop(1, 'rgba(200,60,20,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(-wd, 0); g.quadraticCurveTo(-wd * 0.9, L * 0.5, 0, L); g.quadraticCurveTo(wd * 0.9, L * 0.5, wd, 0); g.closePath(); g.fill();
        gr = g.createLinearGradient(0, 0, 0, L * 0.55); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(200,225,255,.6)'); gr.addColorStop(1, 'rgba(170,210,255,0)');
        g.fillStyle = gr; g.beginPath(); g.moveTo(-3.4, 0); g.lineTo(0, L * 0.55); g.lineTo(3.4, 0); g.closePath(); g.fill();
        for (let i = 1; i < 4; i++) spr(g, sprGlow('210,230,255'), 0, L * 0.12 * i, 3.4 - i * 0.6, 0.8 * thr); // shock diamonds
        spr(g, sprGlow('255,170,80'), 0, 3, 26 * thr, 0.85); g.restore(); }
      g.restore();
    }
    g.strokeStyle = '#090b0e'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(-7, -30); g.quadraticCurveTo(-9, -46, -1, -43); g.moveTo(7, -30); g.quadraticCurveTo(9, -46, 1, -43); g.stroke(); // straps
    for (const [sd, an] of pods) { // the thruster pods
      g.save(); g.translate(sd * 12, -26); g.rotate(-an);
      g.fillStyle = '#0c0f13'; podPts(g, [sd * 5, 4, sd * 13, 14, sd * 12, 30, sd * 5, 24]); g.fill(); // fin
      podCyl(g, 0, 0, 13, 44, '#56616c', '#2c343e', '#0b0e12');
      g.fillStyle = '#d9a52e'; g.fillRect(-6.5, 12, 13, 2.6); g.fillStyle = '#141414'; g.fillRect(-6.5, 17, 13, 1);
      g.fillStyle = '#0c0f12'; podPts(g, [-6, 42, 6, 42, 9, 52, -9, 52]); g.fill(); g.fillStyle = '#262d35'; g.fillRect(-7, 41, 14, 2.4);
      g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(255,150,70,${0.3 + 0.6 * thr})`; g.beginPath(); g.ellipse(0, 51.6, 8.4, 1.8, 0, 0, TAU); g.fill();
      g.strokeStyle = `rgba(${rim},${sd > 0 ? 0.75 : 0.25})`; g.lineWidth = 0.8; podLine(g, [5.5, 3, 6.5, 40]); g.restore();
      g.restore();
    }
    g.fillStyle = podMetal(g, -36, 16, '#4c5662', '#212831', '#0a0d10'); podPts(g, [-8, -36, 8, -36, 10, -28, 9, 10, 5, 17, -5, 17, -9, 10, -10, -28]); g.fill(); // spine
    g.fillStyle = 'rgba(0,0,0,.25)'; podPts(g, [-10, -28, -8, -36, -1, -36, -1, 17, -5, 17, -9, 10]); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.6; podLine(g, [-9, -16, 9, -16]); podLine(g, [-9, 0, 9, 0]);
    g.fillStyle = '#d9a52e'; podPts(g, [-7, 3, 0, 8, 7, 3, 7, 6.4, 0, 11.4, -7, 6.4]); g.fill();
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rim},.75)`; g.lineWidth = 0.8; podLine(g, [-8, -36, 8, -36, 10, -28, 9, 10]);
    for (let i = 0; i < 3; i++) spr(g, sprGlow(rgb), 0, -29 + i * 5, 3.6, 0.95); g.restore();
    g.restore();
  }
  /* the Guard Dog drone, side view facing right, centred on (x, y), about 64 units across at s = 1: an armoured head slung between two
     ducted fans, a gun under the nose and a sensor eye. o: fire, scan (beam angle), tilt */
  function podDog(g, x, y, s, T, o, rgb) {
    const rim = palRim(g); SA = g.globalAlpha;
    g.save(); g.translate(x, y); g.scale(s, s); g.rotate(o.tilt || 0); g.lineCap = 'round'; g.lineJoin = 'round';
    g.save(); g.globalCompositeOperation = 'lighter'; for (const dx of [-21, 21]) { const gr = g.createLinearGradient(0, -6, 0, 26); gr.addColorStop(0, `rgba(${rgb},.3)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.beginPath(); g.moveTo(dx - 9, -7); g.lineTo(dx + 9, -7); g.lineTo(dx + 13, 26); g.lineTo(dx - 13, 26); g.closePath(); g.fill(); } g.restore();
    const duct = (dx, front) => {
      g.strokeStyle = front ? '#232b34' : '#0c0f13'; g.lineWidth = 3.6; g.beginPath(); g.ellipse(dx, -9, 12, 3.6, 0, front ? 0 : Math.PI, front ? Math.PI : TAU); g.stroke();
      if (front) { g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(210,228,245,.1)'; g.beginPath(); g.ellipse(dx, -9, 11, 3, 0, 0, TAU); g.fill();
        g.strokeStyle = 'rgba(220,235,250,.35)'; g.lineWidth = 0.8; const a = T * 50 + dx; g.beginPath(); g.ellipse(dx, -9, 10, 2.8, 0, a, a + 1.1); g.stroke(); g.beginPath(); g.ellipse(dx, -9, 10, 2.8, 0, a + Math.PI, a + Math.PI + 1.1); g.stroke();
        g.strokeStyle = `rgba(${rim},.6)`; g.lineWidth = 0.8; g.beginPath(); g.ellipse(dx, -10.6, 12, 3.6, 0, 0.2, 1.3); g.stroke(); g.restore(); }
    };
    duct(-21, false); duct(21, false);
    g.strokeStyle = '#11161b'; g.lineWidth = 3; podLine(g, [-21, -8, -10, -4]); podLine(g, [21, -8, 10, -4]);
    g.fillStyle = '#0d1115'; g.fillRect(0, 4, 12, 6); g.fillStyle = '#0a0d10'; g.fillRect(12, 5.4, 18, 2.6); g.fillRect(27, 4.6, 3.6, 4.2); // gun
    g.fillStyle = podMetal(g, -12, 8, '#5a6570', '#28303a', '#0b0e12'); podPts(g, [-15, 6, -16, -4, -9, -12, 9, -12, 17, -5, 18, 3, 13, 8]); g.fill();
    g.fillStyle = 'rgba(0,0,0,.3)'; podPts(g, [-15, 6, -16, 0, 18, 0, 18, 3, 13, 8]); g.fill();
    g.fillStyle = '#d9a52e'; g.fillRect(-13, -3, 8, 2); g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.5; podLine(g, [0, -12, -1, 7]);
    g.strokeStyle = '#0b0e11'; g.lineWidth = 1; podLine(g, [-7, -12, -11, -22]);
    g.fillStyle = '#05070a'; g.beginPath(); g.arc(14.5, -3, 3.4, 0, TAU); g.fill();
    g.save(); g.globalCompositeOperation = 'lighter';
    spr(g, sprGlow(rgb), 14.8, -3, 10, 1); spr(g, sprGlow('255,255,255'), 14.8, -3, 2.6, 1); spr(g, sprGlow('255,70,60'), -11, -22, Math.sin(T * 7) > 0.5 ? 4 : 1.5, 0.9);
    if (o.scan != null) { const a = o.scan - (o.tilt || 0), L = 160; const gr = g.createLinearGradient(15, -3, 15 + Math.cos(a) * L, -3 + Math.sin(a) * L); gr.addColorStop(0, `rgba(${rgb},.5)`); gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.beginPath(); g.moveTo(15, -3); g.lineTo(15 + Math.cos(a - 0.1) * L, -3 + Math.sin(a - 0.1) * L); g.lineTo(15 + Math.cos(a + 0.1) * L, -3 + Math.sin(a + 0.1) * L); g.closePath(); g.fill(); }
    g.strokeStyle = `rgba(${rim},.75)`; g.lineWidth = 0.8; podLine(g, [-16, -4, -9, -12, 9, -12, 17, -5]);
    if (o.fire > 0) { spr(g, sprGlow('255,220,150'), 32, 6.3, 14 * o.fire, 1); spr(g, sprGlow('255,255,240'), 31.5, 6.3, 4.5 * o.fire, 1); }
    g.restore();
    duct(-21, true); duct(21, true);
    g.restore();
  }
  /* the Supply Pack: the lid opens and magazines and stims stand up out of it. open 0..1 */
  function podSupplyPack(g, x, y, s, T, open, rgb) {
    const rim = palRim(g); SA = g.globalAlpha;
    g.save(); g.translate(x, y); g.scale(s, s);
    for (const sx of [-1, 1]) { g.fillStyle = podMetal(g, -14, 18, '#4f553f', '#2a2e21', '#0e100a'); g.beginPath(); g.moveTo(sx * 13, -14); g.lineTo(sx * 21, -12); g.lineTo(sx * 21, 16); g.lineTo(sx * 13, 18); g.closePath(); g.fill(); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(sx > 0 ? 13 : -21, -6, 8, 1); }
    const up = sm(open) * 10; // contents rising out of the open top
    if (open > 0) {
      for (let i = 0; i < 4; i++) { const mx = -9 + i * 4.6, my = -30 - up * (0.7 + 0.3 * ((i * 7) % 3) / 2); g.fillStyle = '#16181a'; g.fillRect(mx - 1.6, my, 3.4, 14); g.fillStyle = '#e0b43a'; g.fillRect(mx - 1.6, my, 3.4, 2.4); }
      for (const sx of [-5, 7]) { const my = -33 - up * 1.05; g.fillStyle = '#2a3038'; g.fillRect(sx - 1.2, my, 2.4, 12); g.fillStyle = '#5fd06a'; g.fillRect(sx - 1.6, my - 2.6, 3.2, 3); }
    }
    podPackShell(g, rim, ['#5b6247', '#2e3325', '#0f110b']);
    g.save(); g.translate(0, -32); const la = sm(open) * 1.25; g.scale(1, Math.cos(la)); g.translate(0, -Math.sin(la) * 3); // the lid, tipping back
    g.fillStyle = podMetal(g, -4, 2, '#6a7254', '#383e2c', '#14160e'); podPts(g, [-12, -3, 12, -3, 14, 2, -14, 2]); g.fill(); g.restore();
    g.fillStyle = '#d9a52e'; g.fillRect(-11, -2, 22, 6); g.fillStyle = '#141414'; g.font = "800 5.5px 'Barlow Condensed', sans-serif"; g.textAlign = 'center'; g.fillText('SUPPLY', 0, 3.2);
    g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 4; i++) spr(g, sprGlow(rgb), -6 + i * 4, 12, 3.2, 0.9); g.restore();
    g.restore();
  }
  /* the Shield Pack with its emitter ring; the bubble is drawn by the scene */
  function podShieldPack(g, x, y, s, T, k, rgb) {
    const rim = palRim(g); SA = g.globalAlpha;
    g.save(); g.translate(x, y); g.scale(s, s);
    g.fillStyle = '#0d1115'; g.fillRect(-2.5, -44, 5, 14);
    podPackShell(g, rim, ['#4a545f', '#222a33', '#0b0e12']);
    for (const sx of [-1, 1]) { g.fillStyle = '#12171c'; g.fillRect(sx > 0 ? 13 : -18, -18, 5, 30); }
    g.strokeStyle = '#11161b'; g.lineWidth = 3.2; g.beginPath(); g.ellipse(0, -46, 12, 3.6, 0, 0, TAU); g.stroke();
    g.save(); g.globalCompositeOperation = 'lighter';
    g.strokeStyle = `rgba(${rgb},${0.5 + 0.5 * k})`; g.lineWidth = 1.2; g.beginPath(); g.ellipse(0, -46, 12, 3.6, 0, 0, TAU); g.stroke();
    spr(g, sprGlow(rgb), 0, -46, 20 * (0.6 + 0.4 * k), 0.8); spr(g, sprGlow('255,255,255'), 0, -46, 4, k);
    g.fillStyle = `rgba(${rgb},.9)`; g.fillRect(-8, -18, 16, 2.4); g.fillRect(-8, -13, 16 * (0.4 + 0.6 * k), 2.4);
    g.restore();
    g.restore();
  }
  /* a shield bubble centred on (x, y) of radius R: a fresnel edge, latitude lines and ripples where hits land (hits: [[x, y, age]]) */
  function podBubble(g, x, y, R, k, T, rgb, hits) {
    if (k <= 0) return; SA = g.globalAlpha;
    const r = R * sm(k);
    g.save(); g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(x, y, r * 0.55, x, y, r); gr.addColorStop(0, `rgba(${rgb},0)`); gr.addColorStop(0.8, `rgba(${rgb},${0.1 * k})`); gr.addColorStop(0.97, `rgba(${rgb},${0.32 * k})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.closePath(); g.fill();
    g.strokeStyle = `rgba(${rgb},${0.75 * k})`; g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, r, Math.PI, 0); g.stroke();
    g.strokeStyle = `rgba(${rgb},${0.16 * k})`; g.lineWidth = 0.7;
    for (let i = 1; i < 4; i++) { const yy = y - r * i / 4, rr = Math.sqrt(r * r - (r * i / 4) ** 2); g.beginPath(); g.ellipse(x, yy, rr, rr * 0.16, 0, 0, TAU); g.stroke(); }
    for (let i = 0; i < 5; i++) { const a = (i / 5 + T * 0.05) % 1 * Math.PI; g.beginPath(); g.ellipse(x, y, Math.abs(Math.cos(a)) * r, r, 0, Math.PI, TAU); g.stroke(); }
    const sw = (T * 0.5) % 1; g.strokeStyle = `rgba(255,255,255,${0.22 * k * Math.sin(sw * Math.PI)})`; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, y - r * sw, Math.sqrt(Math.max(0, 1 - sw * sw)) * r, Math.sqrt(Math.max(0, 1 - sw * sw)) * r * 0.16, 0, 0, TAU); g.stroke();
    for (const [hx, hy, a] of hits || []) { if (a < 0 || a > 0.6) continue; const q = a / 0.6; spr(g, sprGlow(rgb), hx, hy, 30 * (0.4 + q), (1 - q) * k); g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - q)})`; g.lineWidth = 1; g.beginPath(); g.arc(hx, hy, 4 + q * 26, 0, TAU); g.stroke(); }
    g.restore();
  }
  /* the Pavise: a tall plate in three-quarter view standing on (x, y), its edges lined with emitters that project a field round it */
  function podPavise(g, x, y, s, T, k, rgb, flash) {
    const rim = palRim(g); SA = g.globalAlpha;
    g.save(); g.translate(x, y); g.scale(s, s);
    g.strokeStyle = '#0a0d10'; g.lineWidth = 2.4; podLine(g, [-6, -30, -18, 0]); podLine(g, [4, -30, 14, 0]);
    const outline = [-20, -2, -25, -56, -17, -94, 12, -100, 23, -62, 20, -6, 0, 2];
    if (k > 0) { g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rgb},${0.22 * k})`; g.lineWidth = 9; g.lineJoin = 'round'; podPts(g, outline); g.stroke(); g.strokeStyle = `rgba(${rgb},${0.45 * k})`; g.lineWidth = 3.5; podPts(g, outline); g.stroke(); g.restore(); }
    const pg = g.createLinearGradient(-25, -60, 23, -40); pg.addColorStop(0, '#10151a'); pg.addColorStop(0.55, '#2c353f'); pg.addColorStop(0.8, '#46515c'); pg.addColorStop(1, '#1a2027');
    g.fillStyle = pg; podPts(g, outline); g.fill();
    g.fillStyle = 'rgba(0,0,0,.35)'; podPts(g, [-20, -2, -25, -56, -17, -94, -9, -95, -15, -56, -11, 0]); g.fill();
    g.fillStyle = '#05070a'; podPts(g, [-14, -80, 15, -84, 16, -78, -13, -74]); g.fill(); // vision slit
    g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = `rgba(${rgb},${0.35 + 0.4 * k})`; podPts(g, [-12, -78.6, 14, -82.4, 14.4, -80.8, -11.6, -77]); g.fill(); g.restore();
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 0.7; podLine(g, [-22, -40, 21, -46]); podLine(g, [-21, -20, 20, -24]); podLine(g, [2, -98, 4, 1]);
    g.fillStyle = '#d9a52e'; podPts(g, [-18, -58, 20, -63, 20.6, -59, -18.4, -54]); g.fill();
    g.fillStyle = '#141414'; for (let i = 0; i < 7; i++) { const sx = -15 + i * 5.2; podPts(g, [sx, -54.4, sx + 2, -54.6, sx + 4.2, -59.4, sx + 2.2, -59.2]); g.fill(); }
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const [ex, ey] of [[-25, -56], [-17, -94], [12, -100], [23, -62], [20, -6], [-20, -2]]) spr(g, sprGlow(rgb), ex, ey, 7, 0.6 + 0.4 * k);
    g.strokeStyle = `rgba(${rim},.75)`; g.lineWidth = 0.9; podLine(g, [12, -100, 23, -62, 20, -6]);
    if (flash > 0) { g.fillStyle = `rgba(${rgb},${0.3 * flash})`; podPts(g, outline); g.fill(); }
    g.restore();
    g.restore();
  }
  /* the Resupply crate in three-quarter view on (x, y): olive panels, yellow stripes, the lid open and the load glowing. open 0..1 */
  function podCrate(g, x, y, s, T, open, rgb) {
    const rim = palRim(g); SA = g.globalAlpha;
    g.save(); g.translate(x, y); g.scale(s, s); g.lineJoin = 'round';
    g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(6, 1, 60, 5, 0, 0, TAU); g.fill();
    const la = sm(open) * 1.9; // the lid hinges on the back edge
    const lid = () => { g.save(); g.translate(0, -52); g.transform(1, 0, 0.0, 1, 0, 0); const c = Math.cos(la), sn = Math.sin(la);
      const P = [[-40, 10], [40, 10], [52, -2], [-28, -2]].map(([px, py]) => { const d = py + 2, yy = -2 + d * c, zz = d * sn; return [px - zz * 0.5, yy - zz * 1.0]; });
      g.fillStyle = podMetal(g, -30, 10, '#6c7556', '#3c4230', '#171a10'); g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill();
      g.fillStyle = '#d9a52e'; const m = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], A = m(P[0], P[3], 0.4), B = m(P[1], P[2], 0.4), C = m(P[1], P[2], 0.6), D = m(P[0], P[3], 0.6);
      g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.lineTo(C[0], C[1]); g.lineTo(D[0], D[1]); g.closePath(); g.fill();
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rim},.6)`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(P[3][0], P[3][1]); g.lineTo(P[2][0], P[2][1]); g.stroke(); g.restore(); };
    if (la > 1.2) lid();
    g.fillStyle = podMetal(g, -54, -42, '#3a4030', '#22261b', '#121409'); podPts(g, [-40, -42, -28, -54, 52, -54, 40, -42]); g.fill(); // top opening rim
    if (open > 0) { // the load
      g.fillStyle = '#07080a'; podPts(g, [-36, -43, -26, -52, 48, -52, 38, -43]); g.fill();
      const up = sm(open) * 9;
      for (let i = 0; i < 7; i++) { const mx = -26 + i * 7, my = -50 - up * (0.6 + 0.4 * ((i * 5) % 3) / 2); g.fillStyle = '#17191c'; g.fillRect(mx, my, 4.4, 12); g.fillStyle = '#e0b43a'; g.fillRect(mx, my, 4.4, 2.6); }
      for (let i = 0; i < 3; i++) { const gx = 26 + i * 6, gy = -50 - up * 0.8; g.fillStyle = '#2a2f24'; g.beginPath(); g.arc(gx, gy, 3.2, 0, TAU); g.fill(); g.fillStyle = '#c9a23a'; g.fillRect(gx - 0.8, gy - 4.8, 1.6, 2); }
      for (let i = 0; i < 2; i++) { const sx = -34 + i * 5, sy = -52 - up * 1.1; g.fillStyle = '#2a3038'; g.fillRect(sx, sy, 2.6, 11); g.fillStyle = '#5fd06a'; g.fillRect(sx - 0.3, sy - 2.6, 3.2, 3); }
      g.save(); g.globalCompositeOperation = 'lighter'; g.translate(6, -50); g.scale(1, 0.3); spr(g, sprGlow(rgb), 0, 0, 52, 0.55 * sm(open)); g.restore();
    }
    g.fillStyle = podMetal(g, -54, 0, '#2c3124', '#1a1d14', '#0b0c08'); podPts(g, [40, 0, 52, -12, 52, -54, 40, -42]); g.fill(); // side
    g.fillStyle = podMetal(g, -42, 0, '#5d6549', '#343a29', '#15170f'); g.fillRect(-40, -42, 80, 42); // front
    g.fillStyle = '#d9a52e'; g.fillRect(-40, -30, 80, 7); g.fillStyle = '#141414'; for (let i = 0; i < 14; i++) { const sx = -40 + i * 6; podPts(g, [sx, -23, sx + 3, -23, sx + 6, -30, sx + 3, -30]); g.fill(); }
    g.fillStyle = '#d9a52e'; podPts(g, [40, -30, 52, -42, 52, -36, 40, -24]); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.8; g.strokeRect(-37, -40, 74, 38); podLine(g, [0, -42, 0, -30]); podLine(g, [0, -23, 0, 0]);
    g.fillStyle = '#0d0f0b'; for (const hx of [-30, 22]) g.fillRect(hx, -12, 9, 3); g.fillRect(44, -30, 4, 3);
    g.fillStyle = 'rgba(230,225,200,.6)'; g.font = "800 9px 'Barlow Condensed', sans-serif"; g.textAlign = 'center'; g.fillText('RESUPPLY', -16, -33.5); g.fillText('S-4', 22, -33.5);
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rim},.7)`; g.lineWidth = 0.9; podLine(g, [-40, -42, -28, -54, 52, -54, 52, -12]); g.restore();
    if (la <= 1.2) lid();
    g.restore();
  }
  /* the Sunder Charge: a squat demolition drum on legs with a countdown screen, hazard bands and arming lamps. arm 0..1, cd = seconds shown */
  function podCharge(g, x, y, s, T, arm, cd, rgb) {
    const rim = palRim(g); SA = g.globalAlpha;
    g.save(); g.translate(x, y); g.scale(s, s);
    g.strokeStyle = '#0a0c0f'; g.lineWidth = 3; podLine(g, [-18, -16, -30, 0]); podLine(g, [18, -16, 30, 0]); podLine(g, [0, -14, 0, 0]);
    podCyl(g, 0, -78, 50, 64, '#4c5662', '#2a323b', '#0b0e12');
    for (const by of [-70, -30]) { g.save(); g.beginPath(); g.rect(-25, by, 50, 7); g.clip(); g.fillStyle = '#141414'; g.fillRect(-25, by, 50, 7); g.fillStyle = '#d9a52e'; for (let i = -2; i < 10; i++) { const sx = -25 + i * 6; podPts(g, [sx, by + 7, sx + 3, by + 7, sx + 7, by, sx + 4, by]); g.fill(); } g.restore(); }
    g.fillStyle = '#0d1014'; g.beginPath(); g.ellipse(0, -78, 25, 6, 0, 0, TAU); g.fill(); g.fillStyle = '#1b2128'; g.beginPath(); g.ellipse(0, -79, 15, 3.6, 0, 0, TAU); g.fill();
    g.fillStyle = '#040506'; g.fillRect(-15, -58, 30, 15);
    g.save(); g.globalCompositeOperation = 'lighter';
    const on = arm >= 1, bl = Math.sin(T * (on ? 14 : 5)) > 0;
    g.fillStyle = `rgba(${rgb},${0.2 + 0.8 * arm})`; g.font = "800 12px 'Barlow Condensed', sans-serif"; g.textAlign = 'center'; g.fillText(on ? cd.toFixed(1) : '--.-', 0, -46.4);
    spr(g, sprGlow(rgb), 0, -51, 22, 0.25 + 0.3 * arm);
    for (let i = 0; i < 4; i++) spr(g, sprGlow(i < arm * 4 ? '255,90,40' : '120,120,120'), -12 + i * 8, -37, i < arm * 4 ? (bl ? 5 : 3.4) : 2, i < arm * 4 ? 1 : 0.3);
    spr(g, sprGlow('255,70,40'), 0, -84, on && bl ? 9 : 4, on ? 1 : 0.5);
    g.strokeStyle = `rgba(${rim},.7)`; g.lineWidth = 0.9; g.beginPath(); g.moveTo(25, -72); g.lineTo(25, -20); g.stroke();
    g.restore();
    g.strokeStyle = '#141a20'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(-25, -40); g.quadraticCurveTo(-36, -30, -30, -14); g.moveTo(25, -46); g.quadraticCurveTo(38, -40, 34, -18); g.stroke();
    g.fillStyle = '#0b0e11'; g.fillRect(-4, -90, 8, 8);
    g.restore();
  }
  /* bugs walking in from the right that a payload shoots: B = [{ x0, z, v, t0, td }] (td = when the shot lands); returns the muzzle flash 0..1.
     mx, my = the muzzle; shots fly for 0.08 s, the kill is a blast */
  function podTargets(g, h, T, B, mx, my, rgb, big) {
    let fire = 0;
    for (const b of B) {
      const s = 0.95 + b.z * 0.9, y = GY + 2 + b.z * 26, x = tt => b.x0 - b.v * Math.max(0, tt - b.t0);
      if (T < b.td) { podBug(g, h, x(T), y, s, T * 9 + b.x0, -1, '#120c08', null, big && b.big); }
      else blast(g, x(b.td), y - 6 * s, T - b.td, (b.big ? 16 : 10) * s, (b.x0 | 0) + 7, false);
      const ts = b.td - 0.08;
      if (T > ts - 0.02 && T < b.td + 0.04) fire = Math.max(fire, 1 - Math.abs(T - ts) / 0.06);
      if (T > ts && T < b.td) { const q = (T - ts) / 0.08, tx = x(b.td), ty = y - 9 * s, ax = mx + (tx - mx) * q, ay = my + (ty - my) * q; streak(g, ax - (tx - mx) * 0.25, ay - (ty - my) * 0.25, ax, ay, rgb, 1.6); }
    }
    return cl(fire);
  }
  /* holo chips over a supply drop: ammo, grenades, stims, each popping up in turn */
  function podChips(g, x, y, T, k, rgb) {
    if (k <= 0) return; SA = g.globalAlpha;
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineWidth = 1.1; g.lineJoin = 'round';
    for (let i = 0; i < 3; i++) {
      const q = sm((k * 3 - i) / 1), cx = x + (i - 1) * 30, cy = y - q * 8 + Math.sin(T * 2 + i) * 1.5; if (q <= 0) continue;
      g.globalAlpha = SA * q; g.strokeStyle = `rgba(${rgb},.9)`; g.fillStyle = `rgba(${rgb},.14)`;
      g.beginPath(); g.moveTo(cx - 10, cy - 7); g.lineTo(cx + 7, cy - 7); g.lineTo(cx + 10, cy - 4); g.lineTo(cx + 10, cy + 8); g.lineTo(cx - 10, cy + 8); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = `rgba(${rgb},1)`;
      if (i === 0) { g.fillRect(cx - 4, cy - 4, 3, 9); g.fillRect(cx + 1, cy - 4, 3, 9); }
      else if (i === 1) { g.beginPath(); g.arc(cx, cy + 1.5, 4, 0, TAU); g.fill(); g.fillRect(cx - 1, cy - 5, 2, 3); g.fillRect(cx, cy - 5, 4, 1.2); }
      else { g.fillRect(cx - 6, cy - 0.8, 10, 2.4); g.fillRect(cx + 4, cy - 2.4, 1.4, 5.6); g.fillRect(cx - 8, cy - 0.2, 2, 1.2); }
      spr(g, sprGlow(rgb), cx, cy, 16, 0.25 * q);
    }
    g.restore();
  }
  /* the arming code of the Sunder Charge on a holo strip: arrows light up one by one (k 0..1) */
  function podCode(g, x, y, code, k, T, rgb) {
    const n = code.length, bw = 15, x0 = x - n * bw / 2; SA = g.globalAlpha;
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
    for (let i = 0; i < n; i++) {
      const on = k * n > i + 0.5, cx = x0 + i * bw + bw / 2, a = { U: -Math.PI / 2, D: Math.PI / 2, L: Math.PI, R: 0 }[code[i]];
      g.strokeStyle = `rgba(${rgb},${on ? 0.95 : 0.35})`; g.lineWidth = 1; g.strokeRect(cx - 6, y - 6, 12, 12);
      g.save(); g.translate(cx, y); g.rotate(a); g.fillStyle = on ? 'rgba(255,240,220,1)' : `rgba(${rgb},.45)`; g.beginPath(); g.moveTo(4, 0); g.lineTo(-1, -4); g.lineTo(-1, -1.4); g.lineTo(-4, -1.4); g.lineTo(-4, 1.4); g.lineTo(-1, 1.4); g.lineTo(-1, 4); g.closePath(); g.fill(); g.restore();
      if (on) spr(g, sprGlow(rgb), cx, y, 12, 0.4);
    }
    g.restore();
  }
  const POD_KIND = { walker: 'walker', rover: 'rover', jump: 'jump', dog: 'dog', supplypack: 'spack', shieldpack: 'shield', pavise: 'pavise', resupply: 'crate', sunder: 'charge' };
  /* green spit lobbed from the right edge at (x, y), landing at T = tt; returns how long ago it landed (< 0 while in flight) */
  function podSpit(g, w, x, y, tt, T, fly) {
    const q = (T - (tt - fly)) / fly;
    if (q > 0 && q < 1) { const sx = w + 12, sy = GY - 30, x2 = sx + (x - sx) * q, y2 = sy + (y - sy) * q - Math.sin(q * Math.PI) * 34;
      g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('150,230,60'), x2, y2, 11, 1); spr(g, sprGlow('240,255,200'), x2, y2, 3.4, 1);
      for (let i = 1; i < 4; i++) { const q2 = Math.max(0, q - i * 0.05), x3 = sx + (x - sx) * q2, y3 = sy + (y - sy) * q2 - Math.sin(q2 * Math.PI) * 34; spr(g, sprGlow('150,230,60'), x3, y3, 6 - i, 0.5 - i * 0.12); } g.restore(); }
    return T - tt;
  }
  /* A hellpod delivery: the beacon is thrown in and blinks, its light column climbs, the pod streaks down and slams in, opens, and the
     payload is shown for most of the loop (a weapon as a hologram, everything else as the real item at work); the scene fades back to empty.
     Timed so the hero frame (0.74) catches a shot, a hit or the payload at its best */
  SC.pod = (g, h, t, u) => {
    const w = h.w, P = h.sc.P, T = (u < 0 ? u + 1 : u) * P, rgb = h.sc.rgb, id = h.spec.id, kind = POD_KIND[id] || 'weapon', HT = P * 0.74;
    const veh = kind === 'walker' || kind === 'rover', s = veh ? 1.45 : 1.4, px = kind === 'rover' ? w * 0.3 : kind === 'walker' ? w * 0.4 : w * 0.5;
    const tb = 0.05, ti = 1.5, Df = 0.7, D = 560, a = -0.32, yc = GY - 22 * s, age = T - ti;
    let shx = 0, shy = 0; if (age > 0 && age < 0.45) { const m = 3.4 * (1 - age / 0.45) ** 2; shx = Math.sin(age * 93) * m; shy = Math.cos(age * 71) * m * 0.7; }
    g.save(); g.translate(shx, shy);
    const colA = cl((T - tb - 0.42) / 0.2) * cl((ti + 0.12 - T) / 0.2);
    if (colA > 0) podColumn(g, px, GY - 2, sm((T - tb - 0.42) / 0.3), colA * (0.85 + 0.15 * Math.sin(T * 19)), rgb, T);
    if (T < ti) podBeacon(g, px, GY, T - tb, 1.7, rgb);
    podFall(g, h, px, yc, a, s, rgb, D, Df, ti, T);
    if (age >= 0) {
      const open = sm((age - 0.45) / 0.55), Tk = age - 0.8;
      g.save(); g.translate(px, GY + 1); g.scale(1, 0.18); spr(g, sprSoft('6,5,4'), 0, 0, 74 * s, 0.7 * cl(age / 0.1)); g.restore();
      if (age > 1.42) podCache(g, h, 'pod', px, yc, -80 * s, -50 * s, 80 * s, GY + 1 - yc, cg => pod(cg, 0, 0, 0, s, rgb, { open: 1, noLamp: 1 }));
      else { g.save(); g.beginPath(); g.rect(-60, -400, w + 120, GY + 404); g.clip(); pod(g, px, yc, 0, s, rgb, { open, T, heat: cl(1 - age / 1.4) ** 2 * 0.8 }); g.restore(); }
      podMound(g, h, px, GY, s);
      if (open > 0 && open < 1) { g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow(rgb), px, yc - 10 * s, 60 * s, 0.5 * Math.sin(open * Math.PI)); g.restore(); }
      podSteam(g, h, px, GY - 8, age - 0.4, s);
      const fr = sm((Tk - 0.5) / 0.5) * 0.85, cap = podName(id), fb = GY + 4; // the caption frame runs down to the ground, the caption sits under it
      g.save(); g.globalAlpha = kind === 'weapon' ? 1 : sm((age - 0.55) / 0.45);
      if (kind !== 'weapon' && age > 0.45 && age < 1.4) { g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow(rgb), px, GY - 40, 120, 0.5 * Math.sin(cl((age - 0.45) / 0.95) * Math.PI)); g.restore(); }
      if (kind === 'weapon') podHolo(g, h, px, 84, T, cl(Tk / 0.8), rgb, yc + 10 * s);
      else if (kind === 'walker') {
        const ws = 1.15, up = sm(Tk / 0.9), B = [{ x0: w + 20, z: 0.1, v: 46, t0: ti + 0.9, td: HT - 0.8 }, { x0: w + 60, z: 0.5, v: 44, t0: ti + 1.0, td: HT + 0.05 }];
        const fire = Tk > 0 ? podTargets(g, h, T, B, px + 87 * ws, GY - (60 + 15) * ws, '255,210,140', false) : 0;
        podWalker(g, px, GY, ws * (0.85 + 0.15 * up), { up, T, aim: -0.04 + 0.03 * Math.sin(T * 0.9), fire });
        podFrame(g, px - 56, GY - 178, 180, fb - GY + 178, rgb, fr, cap, 'VEHICLE  //  E TO BOARD  //  CANNON AND ROCKETS');
      } else if (kind === 'rover') {
        const rs = 1.3, dq = sm((Tk - 0.2) / 1.1), rx = px + 150 * dq, roll = (rx - px) / 16, st = Tk - 1.3, pitch = st > 0 ? -Math.sin(st * 9) * Math.exp(-st * 4) * 0.06 : dq > 0 && dq < 0.95 ? 0.02 : 0;
        if (dq > 0 && dq < 1) for (let i = 0; i < 6; i++) { const q = (T * 2.2 + i / 6) % 1; smokePuff(g, rx - 56 - q * 50, GY - 6 - q * 16, 6 + q * 16, 0.4 * (1 - q), podDust(h)); }
        const B = [{ x0: w + 20, z: 0.3, v: 44, t0: ti + 1.4, td: HT + 0.05 }];
        const fire = podTargets(g, h, T, B, rx + (-14 + 37) * rs, GY - 81 * rs, '255,210,140', false);
        podRover(g, rx, GY, rs, { roll, pitch, aim: -0.06 + 0.04 * Math.sin(T * 1.3), T, fire });
        podFrame(g, rx - 96, GY - 122, 192, fb - GY + 122, rgb, fr, cap, 'VEHICLE  //  E TO DRIVE  //  ROOF GUN');
      } else if (kind === 'jump') {
        const js = 1.55, rise = sm(Tk / 0.8), burst = 0.5 + 0.5 * Math.sin(T * 3.1), cy = GY - 40 - rise * 44 - burst * 5 + Math.sin(T * 1.7) * 1.5;
        podJumpPack(g, px, cy, js, T, rise * (0.55 + 0.45 * burst), rgb);
        podFrame(g, px - 62, GY - 186, 124, fb - GY + 186, rgb, fr, cap, 'BACKPACK  //  X TO LEAP');
      } else if (kind === 'dog') {
        const ds = 2.3, fly = sm(Tk / 1.1), dx = px - 14 + fly * 6 + Math.sin(T * 0.9) * 5, dy = GY - 28 - fly * 82 + Math.sin(T * 2.3) * 3;
        const B = [{ x0: w + 20, z: 0.25, v: 46, t0: ti + 0.9, td: HT - 0.85 }, { x0: w + 60, z: 0.6, v: 44, t0: ti + 1.0, td: HT + 0.05 }];
        const fire = fly > 0.9 ? podTargets(g, h, T, B, dx + 31 * ds, dy + 6.3 * ds, '255,210,140', false) : 0;
        podDog(g, dx, dy, ds, T, { fire, tilt: 0.05 + 0.03 * Math.sin(T * 1.3), scan: fire > 0 ? null : 0.5 + 0.22 * Math.sin(T * 1.6) }, rgb);
        podFrame(g, px - 96, GY - 160, 176, fb - GY + 160, rgb, fr, cap, 'BACKPACK  //  GUARDS YOU');
      } else if (kind === 'spack') {
        const ss = 1.85, rise = sm(Tk / 0.8), cy = GY - 28 - rise * 44 + Math.sin(T * 1.6) * 2;
        podSupplyPack(g, px, cy, ss, T, sm((Tk - 0.9) / 0.6), rgb);
        podChips(g, px + 92, GY - 120, T, cl((Tk - 1.2) / 1.2), rgb);
        podFrame(g, px - 60, GY - 178, 120, fb - GY + 178, rgb, fr, cap, 'BACKPACK  //  X TO RESUPPLY  //  4 USES');
      } else if (kind === 'shield') {
        const ps = 1.8, rise = sm(Tk / 0.8), cy = GY - 30 - rise * 34 + Math.sin(T * 1.6) * 1.5, bk = sm((Tk - 0.7) / 0.6), R = 108, hits = [];
        for (let i = 0; i < 4; i++) { const tt = HT + 0.08 - (2 - i) * 0.95, th = 0.45 + podR(i, 2) * 0.6, hx = px + Math.cos(th) * R, hy = GY - Math.sin(th) * R; if (tt < ti + 2) continue;
          hits.push([hx, hy, podSpit(g, w, hx, hy, tt, T, 0.6)]); }
        podBug(g, h, w - 30, GY + 6, 1.5, T * 3, -1, '#120c08', 'rgba(170,240,90,.95)');
        podShieldPack(g, px, cy, ps, T, bk, rgb);
        podBubble(g, px, GY, R, bk, T, rgb, hits);
        podFrame(g, px - R - 4, GY - R - 10, R * 2 + 8, fb - GY + R + 10, rgb, fr * 0.7, cap, 'BACKPACK  //  RECHARGING SHIELD');
      } else if (kind === 'pavise') {
        const vs = 1.5, rise = sm(Tk / 0.7), fk = sm((Tk - 0.5) / 0.5); let flash = 0;
        for (let i = 0; i < 5; i++) { const tt = HT + 0.08 - (3 - i) * 0.7, hy = GY - (50 + podR(i, 5) * 36) * vs, hx = px + 21 * vs; if (tt < ti + 1.9) continue;
          const hA = podSpit(g, w, hx, hy, tt, T, 0.42); if (hA > 0 && hA < 0.5) { flash = Math.max(flash, 1 - hA / 0.25); g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('190,255,120'), hx, hy, 26 * (1 - hA), 1 - hA / 0.5); g.strokeStyle = `rgba(230,255,200,${1 - hA / 0.5})`; g.lineWidth = 1;
            for (let j = 0; j < 7; j++) { const an = Math.PI * 0.55 + podR(j, i) * Math.PI * 0.9, r1 = 4 + hA * 60 * (0.5 + podR(j, i + 3)); g.beginPath(); g.moveTo(hx + Math.cos(an) * r1 * 0.6, hy + Math.sin(an) * r1 * 0.6 + hA * hA * 60); g.lineTo(hx + Math.cos(an) * r1, hy + Math.sin(an) * r1 + hA * hA * 80); g.stroke(); } g.restore(); } }
        podBug(g, h, w - 30, GY + 6, 1.5, T * 3, -1, '#120c08', 'rgba(170,240,90,.95)');
        podPavise(g, px, GY - (1 - rise) * 30, vs, T, fk, rgb, cl(flash));
        podFrame(g, px - 56, GY - 166, 112, fb - GY + 166, rgb, fr, cap, 'BACKPACK  //  STOPS HITS FROM THE FRONT');
      } else if (kind === 'crate') {
        podCrate(g, px - 8, GY - 2, 1.7, T, sm((Tk - 0.5) / 0.7), rgb);
        podChips(g, px + 4, GY - 132, T, cl((Tk - 1.0) / 1.2), rgb);
        podFrame(g, px - 82, GY - 150, 176, fb - GY + 150, rgb, fr, cap, 'AMMO  ·  GRENADES  ·  STIMS');
      } else if (kind === 'charge') {
        const arm = cl((Tk - 0.6) / 1.4), cd = 10 - Math.max(0, Tk - 2.1);
        podCharge(g, px, GY - 2, 1.6, T, arm, cd, rgb);
        podCode(g, px, GY - 166, 'LULLDRD', arm, T, rgb);
        podFrame(g, px - 64, GY - 154, 128, fb - GY + 154, rgb, fr, cap, arm >= 1 ? 'ARMED  //  CLEAR THE BLAST' : 'TYPE THE ARMING CODE');
      }
      g.restore();
      podImpact(g, h, px, GY, age, s, rgb, 41);
    }
    g.restore();
    podFade(g, h, Math.max(cl((0.3 - T) / 0.3), cl((T - (P - 0.55)) / 0.5)));
  };
  SC.pod.meta = (id, fam) => ({ pal: fam === 'supply' || fam === 'bonus' ? 'amber' : fam === 'vehicle' ? 'dusk' : fam === 'pack' ? 'cold' : 'night', P: 6.4, hero: 0.74 });
  /* ---- Lantern Flare ---- */
  /* the night: a flat dark wash until the flare pops, then the same dark with a lit hole round the flare's pool. The holed layer is baked
     once, larger than the frame, and moved with the flare (straight onto the pixels: a gradient over the whole frame costs far more) */
  function flareDark(g, h, cx, cy, on, dA) {
    if (on < 1) { g.fillStyle = `rgba(2,4,10,${dA * (1 - on)})`; g.fillRect(-10, -10, h.w + 20, BH + 20); }
    if (on <= 0) return;
    const M = 100, MY = 34, W = h.w + 2 * M, H = BH + 2 * MY;
    g.save(); g.globalAlpha = on;
    podCache(g, h, 'dark' + Math.round(h.w), cx, cy, -W / 2, -H / 2, W / 2, H / 2, cg => {
      const dg = cg.createRadialGradient(0, 0, 0, 0, 0, 330); dg.addColorStop(0, `rgba(2,4,10,${dA * 0.08})`); dg.addColorStop(0.45, `rgba(2,4,10,${dA * 0.3})`); dg.addColorStop(1, `rgba(2,4,10,${dA})`);
      cg.fillStyle = dg; cg.fillRect(-W / 2, -H / 2, W, H); });
    g.restore();
  }
  /* the bug pack: [x / width, speed, scale, big, shot at (s, -1 = never), ground offset], far ones first */
  const FLARE_PACK = [[0.86, -5, 1.2, 0, -1, -7], [0.66, -4, 1.15, 0, -1, -5], [1.03, -6, 1.2, 0, -1, -4], [0.76, -6, 1.8, 1, -1, 2], [0.5, -6, 1.35, 0, 4.0, 4], [0.585, -7, 1.6, 0, 5.05, 8], [0.95, -8, 1.6, 0, -1, 10]];
  /* the flare's place: thrown beacon at (bx, GY), launched at tl, climbing for 0.9 s to its pop, then sinking slowly and drifting on the wind */
  function flareAt(bx, tl, T) {
    const q = (T - tl) / 0.9;
    if (q < 1) { const e = 1 - (1 - cl(q)) ** 2.2; return [bx + 14 * e, GY - 10 - (GY - 56) * e]; }
    const a = T - tl - 0.9; return [bx + 14 + a * 11 + Math.sin(a * 0.9) * 4, 46 + a * 5.5 + Math.sin(a * 1.7) * 1.5];
  }
  /* a bug of the pack: walks in the dark, lit by the flare later; returns its x. k: dead since (< 0 = alive) */
  function flareBug(g, h, x, y, s, T, dir, big, dk, lit, fx, fy) {
    const pv = (big ? 11 : 9) * s;
    if (lit > 0.02) { // a long soft shadow thrown away from the flare
      const dx = x - fx, L = Math.min(110, Math.abs(dx) * (38 * s) / Math.max(30, y - fy)) + 10 * s;
      g.save(); g.translate(x + Math.sign(dx) * L * 0.5, y + 1); g.scale(1, 0.12); spr(g, sprSoft('0,0,0'), 0, 0, L * 0.7 + 14 * s, 0.75 * lit); g.restore();
    }
    if (dk < 0) podBug(g, h, x, y, s, T * 5.5, dir, '#140d09', false, big);
    else { const k = cl(dk / 0.3); g.save(); g.translate(x, y - pv - Math.sin(k * Math.PI) * 8); g.rotate(-dir * k * Math.PI); podBug(g, h, 0, pv, s, 1.3, dir, '#0d0907', false, big); g.restore(); }
  }
  /* the eyes of a bug as two hot points, drawn over the darkness (they are what you see before the flare) */
  function flareEyes(g, x, y, s, dir, big, ph, a) {
    if (a <= 0.01) return;
    const bob = Math.sin(ph * 2) * 0.35, ex = x + dir * s * (big ? 18.2 : 15.8), ey = y + s * ((big ? -12.6 : -10.5) + bob), blink = Math.sin(ph * 0.37 + x) > 0.96 ? 0.1 : 1;
    g.save(); g.globalCompositeOperation = 'lighter';
    spr(g, sprGlow('255,120,40'), ex, ey, 7 * s, 0.55 * a * blink); spr(g, sprGlow('255,200,120'), ex, ey, 2.4 * s, a * blink); spr(g, sprGlow('255,200,120'), ex - dir * 1.9 * s, ey - 0.6 * s, 1.6 * s, 0.8 * a * blink);
    g.restore();
  }
  /* Lantern Flare at night: the trooper throws the beacon, the flare climbs on a smoke trail and pops under a small chute; its light pulls
     a bug pack out of the dark (only their eyes showed before) and he opens up on the closest ones; the flare sinks, gutters and the dark returns */
  SC.flare = (g, h, t, u) => {
    const w = h.w, P = h.sc.P, T = (u < 0 ? u + 1 : u) * P, rgb = h.sc.rgb, sx = Math.round(w * 0.15), SS = 2.1, bx = Math.round(w * 0.42);
    const tb = 0.35, tl = 1.25, tp = tl + 0.9, tout = P - 1.1;
    const [fx, fy] = flareAt(bx, tl, Math.max(T, tl));
    const on = T >= tp ? cl((T - tp) / 0.2) * cl((tout - T) / 0.7) : 0, flick = 0.86 + 0.09 * Math.sin(T * 23) + 0.05 * Math.sin(T * 61 + 1);
    const pack = FLARE_PACK;
    // smoke trail of the climb, drifting on the wind
    if (T > tl) for (let k = 0; ; k++) { const tk = tl + k * 0.05; if (tk > Math.min(T, tp)) break; const age = T - tk, [qx, qy] = flareAt(bx, tl, tk);
      smokePuff(g, qx + age * 7, qy - age * 4, 3 + age * 5, 0.34 * cl(age / 0.1) * cl(1 - age / 4.5), '150,160,176'); }
    // the bugs (shadows, bodies), the trooper with his beacon
    const lightAt = x => on * flick * cl(1.15 - Math.abs(x - fx) / 330);
    for (const [xf, v, s, big, td, dy] of pack) { const x = w * xf + v * T, dk = td > 0 ? T - td : -1; flareBug(g, h, x, GY + dy, s, T, -1, !!big, dk, lightAt(x), fx, fy); }
    const tgt = pack.find(b => b[4] > 0 && T > b[4] - 0.55 && T < b[4]); let aim = 0.35 * cl(1 - (T - 0.6) / 0.4) + 0.02;
    if (T > tp + 0.3) { const b = tgt || pack[3], x = w * b[0] + b[1] * T, pvx = sx + 2 * SS, pvy = GY - 27 * SS; aim = Math.atan2(GY + b[5] - 11 * b[2] - pvy, x - pvx) * sm((T - tp - 0.3) / 0.4); }
    podSol(g, h, sx, GY, SS, aim, 'rgba(255,214,150,.65)');
    if (T > tb && T < tl + 1.2) { g.save(); g.globalAlpha *= cl((tl + 1.2 - T) / 0.5); podBeacon(g, bx, GY, T - tb, 1.5, rgb); g.restore(); }
    // the dark: one gradient, open round the flare's pool of light
    const cx = fx, cy = fy + (GY - fy) * 0.62;
    flareDark(g, h, cx, cy, on, 0.86);
    // flare light: a warm wash on the ground and a halo in the air (both baked once, moved with the flare)
    if (on > 0) {
      g.save(); g.globalCompositeOperation = 'lighter';
      g.globalAlpha = 0.5 * on * flick; podCache(g, h, 'pool', fx, GY, -300, -66, 300, 66, cg => { cg.scale(1, 0.22); SA = 1; spr(cg, sprGlow('255,190,110'), 0, 0, 300, 1); });
      g.globalAlpha = 0.5 * on * (0.8 + 0.2 * flick); podCache(g, h, 'halo', fx, fy, -130, -130, 130, 130, cg => { SA = 1; spr(cg, sprGlow('255,200,130'), 0, 0, 130, 1); });
      g.restore(); SA = 1;
    }
    // eyes in the dark: bright before the flare, dimmer once the bodies show
    for (const [xf, v, s, big, td, dy] of pack) { if (td > 0 && T > td) continue; const x = w * xf + v * T; flareEyes(g, x, GY + dy, s, -1, !!big, T * 5.5, 1 - 0.55 * lightAt(x)); }
    // the visor glow and the beacon blink, kept over the dark
    g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('90,200,255'), sx + 4.4 * SS, GY - 39.3 * SS, 7, 0.55); g.restore();
    if (T > tb + 0.42 && T < tl + 0.3) { g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow(rgb), bx, GY - 18, 22, 0.5 + 0.4 * Math.sin(T * 15)); g.restore(); }
    // the flare: rocket streak while climbing, then the pop and the burning head under its chute, dripping sparks
    if (T > tl && T < tp) { const [ox, oy] = flareAt(bx, tl, Math.max(tl, T - 0.12)); streak(g, ox, oy, fx, fy, '255,220,160', 2.2); g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('255,230,180'), fx, fy, 14, 1); g.restore(); }
    if (T >= tp) {
      const pa = T - tp, life = cl((tout + 0.4 - T) / 1.1);
      if (pa < 0.5) { const k = 1 - pa / 0.5; g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('255,250,230'), fx, fy, 60 + 160 * (1 - k), k); g.strokeStyle = `rgba(255,230,190,${0.7 * k})`; g.lineWidth = 1.5; g.beginPath(); g.arc(fx, fy, 10 + pa * 220, 0, TAU); g.stroke(); g.restore(); }
      const op = sm(pa / 0.6), cw = 15 * op, chy = fy - 30 * op; // the chute
      if (op > 0.05) {
        g.strokeStyle = 'rgba(210,205,190,.55)'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(fx - cw * 0.9, chy + 1); g.lineTo(fx, fy - 3); g.lineTo(fx + cw * 0.9, chy + 1); g.moveTo(fx, chy - 3); g.lineTo(fx, fy - 3); g.stroke();
        const cg = g.createLinearGradient(0, chy - 9, 0, chy + 2); cg.addColorStop(0, 'rgba(238,232,214,.95)'); cg.addColorStop(1, 'rgba(150,140,120,.9)');
        g.fillStyle = cg; g.beginPath(); g.moveTo(fx - cw, chy + 1); g.quadraticCurveTo(fx - cw, chy - 9 * op, fx, chy - 9.5 * op); g.quadraticCurveTo(fx + cw, chy - 9 * op, fx + cw, chy + 1); g.quadraticCurveTo(fx, chy - 2, fx - cw, chy + 1); g.fill();
        g.strokeStyle = 'rgba(120,110,96,.6)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(fx - cw * 0.4, chy - 7.8 * op); g.lineTo(fx - cw * 0.45, chy); g.moveTo(fx + cw * 0.4, chy - 7.8 * op); g.lineTo(fx + cw * 0.45, chy); g.stroke();
      }
      g.fillStyle = '#2a2622'; g.fillRect(fx - 1.6, fy - 4, 3.2, 5); // the canister
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12; i++) { const ph = ((pa * 1.4 + i / 12) % 1), born = T - ph / 1.4; if (born < tp) continue; const [qx, qy] = flareAt(bx, tl, born);
        spr(g, sprGlow('255,200,120'), qx + Math.sin(i * 2.3) * ph * 12 + ph * 6, qy + 3 + ph * ph * 80, 2.2 * (1 - ph) + 0.6, (1 - ph) * life); }
      for (let i = 0; i < 5; i++) { const ph = ((pa * 0.5 + i / 5) % 1); smokePuff(g, fx + ph * 18 + Math.sin(i * 3 + pa) * 3, fy - 6 - ph * 26, 3 + ph * 9, 0.2 * (1 - ph) * life, '200,190,175'); }
      spr(g, sprGlow('255,170,90'), fx, fy + 2, 26 * flick * life + 4, 0.9 * life); spr(g, sprGlow('255,255,240'), fx, fy + 2, 6 * life + 1, life);
      g.restore();
    }
    // his bursts at the closest bugs
    for (const b of pack) { if (b[4] < 0) continue; const td = b[4], dA = T - td, x = w * b[0] + b[1] * td, ty = GY + b[5] - 11 * b[2];
      if (T > td - 0.5 && T < td) { const pvx = sx + 2 * SS, pvy = GY - 27 * SS, mx = pvx + Math.cos(aim) * 24.6 * SS, my = pvy + Math.sin(aim) * 24.6 * SS, k = ((td - T) / 0.5 * 6) % 1, q = 1 - k;
        g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('255,200,120'), mx, my, 18 + 12 * k, 0.5 + 0.5 * k); spr(g, sprGlow('255,250,230'), mx + 2, my, 5, 1); g.restore();
        streak(g, mx + (x - mx) * Math.max(0, q - 0.22), my + (ty - my) * Math.max(0, q - 0.22), mx + (x - mx) * q, my + (ty - my) * q, '255,210,140', 1.4); }
      if (dA > 0 && dA < 0.4) { g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('190,255,110'), x, ty, 30 * (1 - dA / 0.4) + 6, 1 - dA / 0.4); g.restore(); }
    }
    podFade(g, h, Math.max(cl((0.3 - T) / 0.3), cl((T - (P - 0.45)) / 0.4)));
  };
  SC.flare.meta = () => ({ pal: 'night', P: 7.2, hero: 0.52 });
  /* ---- Extraction: the Heron ---- */
  /* the Heron dropship, side view, nose right, belly at (0, 0) and about 170 x 60 units at s = 1: a slab-sided hull with a glazed chin
     cockpit, two tilting engine pods on stub pylons, a high tail boom and fin, stilt legs with backward knees like a wading bird's, and a
     rear ramp drawn three-quarter so the lit hold shows when it drops. Pass 0 draws the far engine and legs, the hold and the ramp; pass 1
     the rest, so a trooper can walk up the ramp between the passes. o: ramp 0..1, gear 0..1, tilt (engine angle, + points the jets back
     and down), thrust 0..1, pitch, T, rgb, gun (chin gun angle), fire 0..1 */
  const EXG = {
    hull: [-54, 0, 40, 0, 52, -3, 61, -9, 66, -17, 60, -26, 48, -34, 30, -38, -40, -38, -60, -37],
    boom: [-38, -37, -50, -44.5, -97, -43.5, -102, -40, -98, -36.5, -66, -35.5, -60, -36],
    fin: [-83, -43.5, -91, -56, -99.5, -56, -102, -43.5],
    aft: [-54, 0, -60, -37, -71, -35, -65.5, -2],
    hole: [-56.4, -2.2, -60.6, -33.6, -69.4, -32, -64.9, -3.6],
    canopy: [34, -36.5, 47, -33.6, 58.6, -26.2, 63, -19, 51, -20, 37, -27],
  };
  const exPath = (g, a, ox, oy) => { ox = ox || 0; oy = oy || 0; g.beginPath(); g.moveTo(a[0] + ox, a[1] + oy); for (let i = 2; i < a.length; i += 2) g.lineTo(a[i] + ox, a[i + 1] + oy); g.closePath(); };
  /* an engine's thrust: a hot blue-white jet along angle ang (0 = straight down) from (x, y), with shock diamonds */
  function exJet(g, x, y, ang, len, wd, k, T) {
    if (k <= 0.01) return;
    SA = g.globalAlpha; g.save(); g.globalCompositeOperation = 'lighter'; g.translate(x, y); g.rotate(ang);
    const L = len * (0.92 + 0.08 * Math.sin(T * 37)), f = (0.9 + 0.1 * Math.sin(T * 53));
    let gr = g.createLinearGradient(0, 0, 0, L); gr.addColorStop(0, `rgba(170,220,255,${0.7 * k})`); gr.addColorStop(0.35, `rgba(90,160,255,${0.35 * k})`); gr.addColorStop(1, 'rgba(60,110,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-wd, 0); g.quadraticCurveTo(-wd * 1.25 * f, L * 0.4, 0, L); g.quadraticCurveTo(wd * 1.25 * f, L * 0.4, wd, 0); g.closePath(); g.fill();
    gr = g.createLinearGradient(0, 0, 0, L * 0.45); gr.addColorStop(0, `rgba(255,255,255,${k})`); gr.addColorStop(1, 'rgba(200,230,255,0)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(-wd * 0.55, 0); g.lineTo(0, L * 0.45); g.lineTo(wd * 0.55, 0); g.closePath(); g.fill();
    for (let i = 1; i <= 3; i++) spr(g, sprGlow('200,230,255'), 0, L * 0.1 * i + Math.sin(T * 40 + i) * 0.4, wd * (0.7 - i * 0.12), 0.55 * k);
    spr(g, sprGlow('120,190,255'), 0, 2, wd * 3.2, 0.7 * k);
    g.restore();
  }
  /* a stilt leg: hip at (lx, 0), backward knee, a foot pad; gear 0 folded up under the belly, 1 down on its pad 17 units below */
  function exLeg(g, lx, gear, far) {
    const fx = lx + 12 - 10 * gear, fy = 3 + 14 * gear, [kx, ky, ax, ay] = podIK(lx, -1, fx, fy, 10, 9.5, true);
    const c1 = far ? '#0b0e12' : '#2a323b', c2 = far ? '#07090c' : '#161b21';
    podLimb(g, lx, -1, kx, ky, 2.4, 1.7, c1); podLimb(g, kx, ky, ax, ay, 1.6, 1.2, c2);
    g.fillStyle = c1; g.beginPath(); g.arc(kx, ky, 1.9, 0, TAU); g.fill();
    if (!far) { g.strokeStyle = '#0a0c0f'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(lx + 1.5, 0); g.lineTo(kx + 0.8, ky - 1.4); g.stroke(); // the piston
      g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${palRim(g)},.4)`; g.lineWidth = 0.5; g.beginPath(); g.moveTo(lx + 1.2, -1); g.lineTo(kx + 1.2, ky - 0.5); g.stroke(); g.restore(); }
    g.fillStyle = c2; g.beginPath(); g.moveTo(ax - 5, ay + 2); g.lineTo(ax - 3.6, ay - 0.6); g.lineTo(ax + 3.6, ay - 0.6); g.lineTo(ax + 5, ay + 2); g.closePath(); g.fill();
  }
  /* an engine pod on its pylon; returns the nozzle (local) and its jet angle */
  function exPod(g, cx, cy, tilt, far, o) {
    g.save(); g.translate(cx, cy); g.rotate(tilt);
    const rim = palRim(g), gr = g.createLinearGradient(0, -7, 0, 7);
    if (far) { gr.addColorStop(0, '#1a1f25'); gr.addColorStop(1, '#06080a'); } else { gr.addColorStop(0, '#4f5964'); gr.addColorStop(0.45, '#262d35'); gr.addColorStop(1, '#0c0f13'); }
    g.fillStyle = far ? '#090b0e' : '#14181d'; g.beginPath(); g.moveTo(-6, 7); g.lineTo(-4.4, 12); g.lineTo(4.4, 12); g.lineTo(6, 7); g.closePath(); g.fill(); // the nozzle bell
    g.fillStyle = gr; g.beginPath(); g.moveTo(-24, -4); g.quadraticCurveTo(-24, -7, -20, -7); g.lineTo(14, -7); g.quadraticCurveTo(21, -6.6, 21, 0); g.quadraticCurveTo(21, 6.6, 14, 7); g.lineTo(-20, 7); g.quadraticCurveTo(-24, 7, -24, 4); g.closePath(); g.fill();
    if (!far) {
      g.fillStyle = '#07090b'; g.beginPath(); g.ellipse(19.5, 0, 2, 5.6, 0, 0, TAU); g.fill(); // intake
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(-14, -7); g.lineTo(-14, 7); g.moveTo(6, -7); g.lineTo(6, 7); g.moveTo(-24, 2); g.lineTo(14, 2); g.stroke();
      g.fillStyle = `rgba(${o.rgb},.9)`; g.fillRect(-12.5, -6.2, 3, 12.4); // a band in the extraction colour
      g.fillStyle = 'rgba(0,0,0,.5)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(-10 + i * 5, -5.2, 0.4, 0, TAU); g.fill(); }
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rim},.6)`; g.lineWidth = 0.7; g.beginPath(); g.moveTo(-21, -6.8); g.lineTo(14, -6.8); g.quadraticCurveTo(20, -6.4, 20.8, -1.5); g.stroke();
      const nb = Math.sin(o.T * 5) > 0.7; spr(g, sprGlow('90,255,140'), 20.5, -4.5, 3.5, nb ? 1 : 0.3);
      g.globalCompositeOperation = 'source-over';
    }
    g.restore();
    return [cx - Math.sin(tilt) * 12, cy + Math.cos(tilt) * 12];
  }
  /* the Heron's fixed parts (boom, fin, rear face, hull side with its door, windows and markings, canopy, pylon, rim light), baked once by exHeron */
  function exHull(g, rgb) {
    const rim = palRim(g), o = { rgb }; SA = 1; g.lineJoin = 'round'; g.lineCap = 'round';
    // tail boom and fin
    let gr = g.createLinearGradient(0, -45, 0, -35); gr.addColorStop(0, '#47515b'); gr.addColorStop(1, '#151a20');
    g.fillStyle = gr; exPath(g, EXG.boom); g.fill(); exPath(g, EXG.fin); g.fill();
    g.fillStyle = `rgba(${o.rgb},.85)`; g.beginPath(); g.moveTo(-88, -50); g.lineTo(-89.6, -53); g.lineTo(-99.2, -53); g.lineTo(-99.6, -50); g.closePath(); g.fill();
    g.fillStyle = '#0d1014'; g.fillRect(-104, -40.6, 20, 2.2); // stabiliser, edge on
    g.strokeStyle = '#11151a'; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-72, -44); g.lineTo(-74, -51); g.stroke(); // antenna
    // the rear face (in shade) round the hold opening
    g.fillStyle = '#12161b'; g.beginPath(); exPath(g, EXG.aft); const Hh = EXG.hole; g.moveTo(Hh[0], Hh[1]); for (let i = 2; i < Hh.length; i += 2) g.lineTo(Hh[i], Hh[i + 1]); g.closePath(); g.fill('evenodd');
    // the hull side
    gr = g.createLinearGradient(0, -38, 0, 0); gr.addColorStop(0, '#56606b'); gr.addColorStop(0.18, '#3a434d'); gr.addColorStop(0.6, '#20262e'); gr.addColorStop(1, '#0d1014');
    g.fillStyle = gr; exPath(g, EXG.hull); g.fill();
    g.save(); exPath(g, EXG.hull); g.clip();
    g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(-60, -12, 130, 12); // lower hull in shade
    g.fillStyle = `rgba(${o.rgb},.9)`; g.fillRect(-60, -27.5, 92, 2.6); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(-60, -24.9, 92, 0.6);
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 0.5; g.beginPath();
    for (const px of [-42, -24, 4, 30]) { g.moveTo(px, -38); g.lineTo(px, 0); }
    g.moveTo(-60, -16); g.lineTo(46, -16); g.moveTo(-60, -33); g.lineTo(32, -33); g.stroke();
    g.fillStyle = 'rgba(0,0,0,.45)'; for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(-52 + i * 5.4, -35.4, 0.38, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(230,226,212,.55)'; g.font = "800 6.5px 'Barlow Condensed', sans-serif"; g.textAlign = 'left'; g.fillText('HN-3', -50, -18.5);
    g.fillStyle = 'rgba(230,226,212,.32)'; g.font = "700 3.2px 'Barlow Condensed', sans-serif"; g.fillText('SDV UNBROKEN OATH', -50, -12.5);
    // the side door: open, a door gunner's helmet in red light
    g.fillStyle = '#07080a'; g.fillRect(9, -31, 17, 27);
    g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('255,70,50'), 18, -26, 14, 0.5); g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#0b0d10'; g.beginPath(); g.arc(19, -19, 3.4, Math.PI, 0); g.lineTo(22.4, -16.5); g.lineTo(15.6, -16.5); g.closePath(); g.fill(); g.fillRect(14, -16.5, 10, 12.5);
    g.fillStyle = 'rgba(255,120,90,.7)'; g.fillRect(20.4, -19.6, 2.6, 0.9);
    g.strokeStyle = '#1b2026'; g.lineWidth = 1.4; g.strokeRect(8.4, -31.6, 18.2, 28.2);
    g.fillStyle = '#d9a52e'; g.fillRect(9, -2.6, 17, 1.2); // the door sill
    g.fillStyle = 'rgba(0,0,0,.5)'; for (let i = 0; i < 6; i++) g.fillRect(-50 + i * 2.4, -9, 1.2, 5); // vents
    const gg = g.createLinearGradient(0, -14, 0, 0); gg.addColorStop(0, 'rgba(40,30,20,0)'); gg.addColorStop(1, 'rgba(40,30,20,.35)'); g.fillStyle = gg; g.fillRect(-60, -14, 130, 14); // grime low on the hull
    g.strokeStyle = 'rgba(0,0,0,.4)'; g.lineWidth = 0.45; g.strokeRect(33, -14, 10, 9); g.strokeRect(-30, -14, 8, 10); // service hatches
    for (const wx of [-46, -34]) { g.fillStyle = '#0a0c0f'; g.fillRect(wx - 3.2, -31.6, 6.4, 5); g.fillStyle = 'rgba(255,190,120,.8)'; g.fillRect(wx - 2.4, -30.8, 4.8, 3.4); }
    g.restore();
    // canopy, nose probe, chin gun
    gr = g.createLinearGradient(0, -37, 0, -19); gr.addColorStop(0, '#a9d0e6'); gr.addColorStop(0.35, '#3f6e8c'); gr.addColorStop(1, '#0c1c28');
    g.fillStyle = gr; exPath(g, EXG.canopy); g.fill();
    g.fillStyle = 'rgba(5,10,14,.7)'; g.beginPath(); g.arc(44, -26, 3, Math.PI, 0); g.lineTo(47, -21); g.lineTo(41, -21); g.closePath(); g.fill(); // the pilot
    g.strokeStyle = '#0e1318'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(47, -33.6); g.lineTo(50, -20); g.moveTo(55.5, -28.6); g.lineTo(58, -19.5); g.stroke();
    g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(36, -34.5); g.lineTo(46, -32.4); g.stroke(); g.restore();
    g.strokeStyle = '#1a1f25'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(66, -17); g.lineTo(75, -16.4); g.stroke();
    g.fillStyle = '#1f252c'; g.beginPath(); g.moveTo(-24, -21); g.lineTo(-19, -28); g.lineTo(-3, -28); g.lineTo(1, -21); g.closePath(); g.fill();
    // rim light along the top
    g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${rim},.65)`; g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(-60, -37); g.lineTo(-40, -38); g.lineTo(30, -38); g.lineTo(48, -34); g.moveTo(-50, -44.5); g.lineTo(-97, -43.5); g.moveTo(-91, -56); g.lineTo(-99.5, -56); g.stroke();
    g.strokeStyle = `rgba(${rim},.25)`; g.lineWidth = 0.6; g.beginPath(); g.moveTo(-60, -37); g.lineTo(-54, 0); g.stroke();
  }
  function exHeron(g, x, y, s, o, pass) {
    const rim = palRim(g), T = o.T, rp = o.ramp, gear = o.gear, tilt = o.tilt;
    SA = g.globalAlpha; g.save(); if (o.gy) { g.beginPath(); g.rect(-400, -400, 4000, o.gy + 400); g.clip(); } g.translate(x, y); g.rotate(o.pitch); g.scale(s, s); g.lineJoin = 'round'; g.lineCap = 'round';
    if (pass === 0) {
      const [nx, ny] = exPod(g, -9, -19, tilt, true, o); exJet(g, nx, ny, tilt, 30 + 26 * o.thrust, 4.4, o.thrust * 0.85, T + 1.3);
      g.fillStyle = '#0a0d10'; g.fillRect(-20, -25, 18, 6); // far pylon
      exLeg(g, 35, gear, true); exLeg(g, -31, gear, true);
      if (rp > 0.01) { // the hold: lit from inside, ribs, a lamp, the floor
        const H = EXG.hole, hg = g.createLinearGradient(-70, 0, -56, 0); hg.addColorStop(0, '#2b170e'); hg.addColorStop(1, '#6a3a1c');
        g.fillStyle = hg; exPath(g, H); g.fill();
        g.save(); exPath(g, H); g.clip();
        g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.8; for (let i = 0; i < 4; i++) { const q = 0.15 + i * 0.24, x0 = -56.4 + (-64.9 + 56.4) * q, x1 = -60.6 + (-69.4 + 60.6) * q, y0 = -2.2 + (-3.6 + 2.2) * q, y1 = -33.6 + (-32 + 33.6) * q; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
        g.fillStyle = 'rgba(20,10,6,.8)'; g.beginPath(); g.moveTo(-56.4, -2.2); g.lineTo(-64.9, -3.6); g.lineTo(-64.2, -7); g.lineTo(-57, -5.6); g.closePath(); g.fill(); // floor edge
        g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('255,150,70'), -62, -30, 14, 0.85 * rp); spr(g, sprGlow('255,210,150'), -62, -31, 3, rp);
        g.restore();
      }
      if (rp > 0) { // the ramp, folding down from its hinge; its inside face shows once it drops
        const A = -1.7315 - 1.918 * rp, dx = Math.cos(A) * 36, dy = Math.sin(A) * 36, H0 = [-55.5, -0.6], H1 = [-65.5, -2.6];
        const Q = [H0[0], H0[1], H1[0], H1[1], H1[0] + dx, H1[1] + dy, H0[0] + dx, H0[1] + dy];
        if (rp > 0.12) {
          const rg = g.createLinearGradient(H0[0], H0[1], H0[0] + dx, H0[1] + dy); rg.addColorStop(0, '#4a4036'); rg.addColorStop(1, '#2a241f');
          g.fillStyle = rg; exPath(g, Q); g.fill();
          g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 0.5; for (let i = 1; i < 9; i++) { const q = i / 9; g.beginPath(); g.moveTo(H0[0] + dx * q, H0[1] + dy * q); g.lineTo(H1[0] + dx * q, H1[1] + dy * q); g.stroke(); }
          g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${o.rgb},${0.8 * rp})`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(H0[0], H0[1]); g.lineTo(H0[0] + dx, H0[1] + dy); g.moveTo(H1[0], H1[1]); g.lineTo(H1[0] + dx, H1[1] + dy); g.stroke();
          for (let i = 0; i < 4; i++) { const q = (i + 0.5) / 4, bl = Math.sin(T * 6 - i * 1.3) > 0.2 ? 1 : 0.3; spr(g, sprGlow(o.rgb), H0[0] + dx * q, H0[1] + dy * q, 2.6, bl * rp); } g.restore();
        } else { g.fillStyle = '#1b2026'; exPath(g, Q); g.fill(); }
        g.fillStyle = '#0b0d10'; g.beginPath(); g.moveTo(H0[0] + dx, H0[1] + dy); g.lineTo(H1[0] + dx, H1[1] + dy); g.lineTo(H1[0] + dx * 1.03, H1[1] + dy * 1.03 + 1.2); g.lineTo(H0[0] + dx * 1.03, H0[1] + dy * 1.03 + 1.2); g.closePath(); g.fill(); // its lip
      }
      g.restore(); return;
    }
    podCache(g, o.h, 'heron', 0, 0, -106, -60, 80, 6, cg => exHull(cg, o.rgb), s);
    g.globalCompositeOperation = 'source-over';
    g.save(); g.translate(50, 1.5); g.rotate(o.gun);
    g.fillStyle = '#1c2229'; g.fillRect(2, -1.6, 11, 1.1); g.fillRect(2, 0.5, 11, 1.1);
    if (o.fire > 0) { g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('255,200,120'), 14, 0, 6 + 5 * o.fire, o.fire); spr(g, sprGlow('255,250,230'), 14.5, 0, 2.4, 1); g.globalCompositeOperation = 'source-over'; }
    g.restore();
    g.fillStyle = '#262d35'; g.beginPath(); g.arc(50, 1.5, 3.6, 0, TAU); g.fill(); g.fillStyle = '#0a0d10'; g.beginPath(); g.arc(51, 1.8, 1.4, 0, TAU); g.fill();
    // near pylon and engine, and its jet
    const [nx, ny] = exPod(g, -14, -14, tilt, false, o); exJet(g, nx, ny, tilt, 34 + 30 * o.thrust, 5, o.thrust, T);
    exLeg(g, 30, gear, false); exLeg(g, -36, gear, false);
    g.globalCompositeOperation = 'lighter';
    const st = (T * 1.1) % 1 < 0.08; spr(g, sprGlow('255,255,255'), 2, 0.5, st ? 9 : 2, st ? 1 : 0.3);
    spr(g, sprGlow('255,60,50'), -99, -56.5, Math.sin(T * 4) > 0 ? 5 : 2.5, Math.sin(T * 4) > 0 ? 1 : 0.4);
    spr(g, sprGlow('255,240,220'), -102.5, -39.5, 3, 0.7);
    g.restore();
  }
  /* the extraction readout, top left: the countdown to touchdown, then BOARD NOW, then EXTRACTED */
  function exHud(g, T, Tl, Tb, rgb) {
    const x = 16, y = 22; g.save(); g.globalAlpha *= cl((T - 0.2) / 0.3); g.textBaseline = 'alphabetic';
    g.font = "700 12px 'Barlow Condensed', 'Arial Narrow', sans-serif"; g.fillStyle = `rgba(${rgb},1)`; g.fillText('EXTRACTION', x, y);
    g.fillStyle = `rgba(${rgb},.45)`; g.fillRect(x, y + 3, 86, 0.8);
    const done = T >= Tb, rem = Math.max(0, Tl - T);
    g.font = "700 22px 'Barlow Condensed', 'Arial Narrow', sans-serif"; g.fillStyle = done ? 'rgba(140,240,160,.95)' : `rgba(${rgb},${rem > 0 ? 1 : 0.6 + 0.4 * Math.sin(T * 9) ** 2})`;
    g.fillText(done ? 'ABOARD' : '00:' + String(Math.ceil(rem)).padStart(2, '0'), x, y + 25);
    g.font = "600 8.5px 'Barlow Condensed', 'Arial Narrow', sans-serif"; g.fillStyle = 'rgba(235,230,215,.8)';
    g.fillText(done ? 'EXTRACTED' : rem > 0 ? 'HERON INBOUND' : 'BOARD THE HERON', x, y + 37);
    g.restore();
  }
  /* the landing pad: a raised slab with striped edges, chasing lamps along its front and two floodlight masts */
  function exPad(g, h, x0, x1, T, rgb) {
    const P = PAL[h.sc.pal] || PAL.amber, top = GY - 9, fr = GY - 4;
    podCache(g, h, 'pad' + x0 + '|' + x1, 0, 0, x0 - 16, GY - 58, x1 + 16, GY + 2, cg => { // the slab, its stripes and the masts never change
      cg.fillStyle = '#2b2a27'; cg.beginPath(); cg.moveTo(x0 + 8, top); cg.lineTo(x1 - 8, top); cg.lineTo(x1, fr); cg.lineTo(x0, fr); cg.closePath(); cg.fill();
      cg.strokeStyle = 'rgba(230,200,120,.35)'; cg.lineWidth = 0.8; cg.beginPath(); for (let i = 1; i < 6; i++) { const q = i / 6, xa = x0 + 8 + (x1 - x0 - 16) * q, xb = x0 + (x1 - x0) * q; cg.moveTo(xa, top + 0.5); cg.lineTo(xb, fr - 0.5); } cg.stroke();
      cg.fillStyle = '#141414'; cg.fillRect(x0, fr, x1 - x0, 5);
      cg.save(); cg.beginPath(); cg.rect(x0, fr, x1 - x0, 5); cg.clip(); cg.fillStyle = '#c99a2c'; for (let sx = x0 - 6; sx < x1; sx += 9) { cg.beginPath(); cg.moveTo(sx, fr + 5); cg.lineTo(sx + 4.5, fr + 5); cg.lineTo(sx + 9.5, fr); cg.lineTo(sx + 5, fr); cg.fill(); } cg.restore();
      cg.globalCompositeOperation = 'lighter'; cg.strokeStyle = `rgba(${P.rim},.35)`; cg.lineWidth = 0.7; cg.beginPath(); cg.moveTo(x0 + 8, top); cg.lineTo(x1 - 8, top); cg.stroke(); cg.globalCompositeOperation = 'source-over';
      cg.fillStyle = '#121519'; for (const mx of [x0 - 10, x1 + 10]) { cg.fillRect(mx - 1.2, GY - 52, 2.4, 52); cg.fillRect(mx - 4, GY - 55, 8, 4); }
    });
    g.save(); g.globalCompositeOperation = 'lighter'; SA = g.globalAlpha;
    const n = Math.max(4, Math.round((x1 - x0) / 34)); for (let i = 0; i <= n; i++) { const lx = x0 + (x1 - x0) * i / n, on = ((T * 1.6 - i / n) % 1 + 1) % 1 < 0.22; spr(g, sprGlow(rgb), lx, fr - 0.5, on ? 9 : 3.5, on ? 1 : 0.45); }
    for (const [mx, sd] of [[x0 - 10, 1], [x1 + 10, -1]]) { // floodlight cones
      const fg = g.createLinearGradient(mx, GY - 53, mx + sd * 70, GY); fg.addColorStop(0, 'rgba(255,236,190,.24)'); fg.addColorStop(1, 'rgba(255,220,160,0)');
      g.fillStyle = fg; g.beginPath(); g.moveTo(mx, GY - 53); g.lineTo(mx + sd * 120, GY - 4); g.lineTo(mx + sd * 30, GY - 4); g.closePath(); g.fill();
      spr(g, sprGlow('255,240,210'), mx, GY - 53, 8, 0.9);
    }
    g.restore();
  }
  /* Extraction: the countdown runs while the Heron swings in over a lit pad, flares, drops its legs and settles in a storm of dust; the ramp
     falls, the trooper (kneeling on watch) runs up it while the chin gun cuts down two bugs coming at the nose; the ramp closes, it lifts off */
  SC.extract = (g, h, t, u) => {
    const w = h.w, P = h.sc.P, T = (u < 0 ? u + 1 : u) * P, rgb = h.sc.rgb, hs = 2.05, hx = Math.round(w * 0.57), yB = GY - 21 * hs, pad0 = hx - 205;
    const Tl = 3.3, Tr0 = Tl + 0.15, Trun = Tl + 0.6, S = 1.6, xs = hx - 236, v = 122;
    // the ramp line in world units: tip on the ground, hinge at the hold floor
    const A1 = -1.7315 - 1.918, tipX = hx + hs * (-60.5 + Math.cos(A1) * 36), tipY = yB + hs * (-1.6 + Math.sin(A1) * 36), hingeX = hx + hs * -60.5, hingeY = yB + hs * -1.6, PT = GY - 6;
    const gyAt = x => (x < pad0 - 4 ? GY : x < pad0 + 4 ? GY - (x - pad0 + 4) * 0.75 : x < tipX ? PT : x < hingeX ? tipY + (x - tipX) * (hingeY - tipY) / (hingeX - tipX) : hingeY), dist = Math.max(0, T - Trun) * v, ax = xs + dist, Tb = Trun + (hingeX + 46 - xs) / v, TL = Tb + 0.75;
    // the Heron's flight
    let bx, by, pitch, tilt, thrust;
    if (T < Tl) { const q1 = 1 - (1 - cl((T - 0.25) / 2.3)) ** 3, q2 = sm((T - 2.55) / (Tl - 2.55)); bx = hx + 340 * (1 - q1); by = yB - 270 * (1 - q1) - 58 * (1 - q2) + Math.sin(T * 2.4) * 2 * (1 - q2);
      pitch = -0.13 * (1 - q1) * q1 * 4 * 0.6 - 0.02 * (1 - q2); tilt = 0.42 * (1 - q1) + 0.05; thrust = 1; }
    else if (T < TL) { bx = hx; by = yB; pitch = 0; tilt = 0; thrust = T < TL - 0.5 ? 0.45 + 0.55 * cl(1 - (T - Tl) / 0.4) : 0.45 + 0.55 * cl((T - TL + 0.5) / 0.5); }
    else { const q = T - TL; bx = hx + 40 * q * q; by = yB - 26 * q - 120 * q * q; pitch = 0.08 * sm(q / 0.8); tilt = 0.3 * sm(q / 0.8); thrust = 1; }
    const gear = T < TL ? sm((T - 1.7) / 1.0) : 1 - sm((T - TL - 0.3) / 0.8), ramp = T < Tb ? sm((T - Tr0) / 0.7) : 1 - sm((T - Tb - 0.05) / 0.55);
    const alt = yB - by, near = cl(1 - alt / 170);
    exPad(g, h, pad0, hx + 150, T, rgb);
    // shadow, ground glow and the rotor wash
    g.save(); g.translate(bx - 6 * hs, GY); g.scale(1, 0.09); spr(g, sprSoft('0,0,0'), 0, 0, 95 * hs, 0.7 * near); g.restore();
    const ex = bx - 14 * hs, kd = near * thrust;
    if (kd > 0.02) { g.save(); g.globalCompositeOperation = 'lighter'; g.translate(ex, GY - 6); g.scale(1, 0.16); spr(g, sprGlow('130,190,255'), 0, 0, 90, 0.7 * kd); spr(g, sprGlow('230,245,255'), 0, 0, 26, 0.8 * kd); g.restore();
      for (let i = 0; i < 22; i++) { const sd = i % 2 ? 1 : -1, ph = ((T * 0.8 + podR(i, 3)) % 1 + 1) % 1; smokePuff(g, ex + sd * (14 + ph * 210), GY - 6 - ph * 18 - podR(i, 5) * 8, 8 + ph * 28, 0.6 * (1 - ph) * cl(ph / 0.08) * (0.35 + 0.65 * kd), '196,170,132'); } }
    const o = { ramp, gear, tilt, thrust, pitch, T, rgb, gun: 0.38, fire: 0, gy: GY + 3, h };
    // the two bugs coming at the nose, and the chin gun's bursts
    const gunX = bx + 50 * hs, gunY = by + 1.5 * hs, BUGS = EX_BUGS;
    for (const [t0, td, sp, sc] of BUGS) { if (T < t0) continue; const x = w + 24 - sp * (Math.min(T, td) - t0);
      if (T > td - 0.5 && T < td && T < TL) { o.gun = Math.atan2(GY - 10 * sc - gunY, x - gunX); o.fire = ((td - T) / 0.5 * 6) % 1; } }
    exHeron(g, bx, by, hs, o, 0);
    // the trooper: kneeling on watch, then up and running for the ramp
    if (T < Tb + 0.2) {
      let pose;
      if (T < Trun - 0.3) pose = { hip: [0.8, -9.6], feet: [[-8.4, 0], [5.4, 0]], aim: -0.1 + 0.04 * Math.sin(T * 0.8), lean: 0.08 };
      else if (T < Trun) { const k = sm((T - Trun + 0.3) / 0.3); pose = { hip: [0.8 - 0.8 * k, -9.6 - 5 * k], feet: [[-8.4 + 4 * k, 0], [5.4 - 1.6 * k, 0]], aim: -0.1 + 0.7 * k, lean: 0.08 + 0.12 * k }; }
      else { const du = dist / S, ph = du / 15 * Math.PI, f = p => [7.5 * Math.cos(p), -Math.max(0, -Math.sin(p)) * 5.5], f1 = f(ph), f2 = f(ph + Math.PI);
        const gy0 = gyAt(ax), fy = fx => (gyAt(ax + fx * S) - gy0) / S;
        pose = { hip: [0.6, -14.4 - Math.abs(Math.sin(ph)) * 0.9], feet: [[f1[0], f1[1] + fy(f1[0])], [f2[0], f2[1] + fy(f2[0])]], aim: 0.62, lean: 0.24 }; }
      const gy0 = gyAt(ax), fade = cl((hingeX + 40 - ax) / 26);
      if (fade > 0) { g.save(); g.globalAlpha *= fade; if (ax < tipX) { g.save(); g.translate(ax, gy0); g.scale(1, 0.12); spr(g, sprSoft('0,0,0'), 0, 0, 16 * S, 0.5); g.restore(); }
        reinTrooper(g, ax, gy0, S, Object.assign(pose, { rim: `rgba(${PAL.amber.rim},.6)`, h })); g.restore(); }
    }
    exHeron(g, bx, by, hs, o, 1);
    for (const [t0, td, sp, sc] of BUGS) { if (T < t0) continue; const xd = w + 24 - sp * (td - t0);
      if (T < td) podBug(g, h, w + 24 - sp * (T - t0), GY, sc, (T - t0) * 13, -1, '#140d09', 'rgba(255,150,60,.95)');
      else { const dA = T - td, k = cl(dA / 0.3), pv = 9 * sc; g.save(); g.translate(xd + 5 * k, GY - pv - Math.sin(k * Math.PI) * 9); g.rotate(k * Math.PI); podBug(g, h, 0, pv, sc, 1.3, -1, '#0d0907', false); g.restore();
        if (dA < 0.35) { g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('190,255,110'), xd, GY - 10 * sc, 28 * (1 - dA / 0.35) + 6, 1 - dA / 0.35); g.restore(); } }
      if (T > td - 0.5 && T < td) { const k = ((td - T) / 0.5 * 6) % 1, q = 1 - k, mx = gunX + Math.cos(o.gun) * 15 * hs, my = gunY + Math.sin(o.gun) * 15 * hs, x = w + 24 - sp * (T - t0), ty = GY - 10 * sc;
        streak(g, mx + (x - mx) * Math.max(0, q - 0.3), my + (ty - my) * Math.max(0, q - 0.3), mx + (x - mx) * q, my + (ty - my) * q, '255,210,140', 1.3); }
    }
    // the searchlight under the nose while it comes in
    const sl = cl(1 - (T - Tl - 0.5) / 0.8) * cl((T - 0.4) / 0.4); if (sl > 0) { const sx = bx + 46 * hs, sy = by + 1 * hs;
      g.save(); g.globalCompositeOperation = 'lighter'; const sg = g.createLinearGradient(sx, sy, sx - 30, GY); sg.addColorStop(0, `rgba(255,246,220,${0.3 * sl})`); sg.addColorStop(1, 'rgba(255,236,200,0)');
      g.fillStyle = sg; g.beginPath(); g.moveTo(sx - 2, sy); g.lineTo(sx + 2, sy); g.lineTo(sx + 34, GY); g.lineTo(sx - 76, GY); g.closePath(); g.fill(); spr(g, sprGlow('255,250,230'), sx, sy, 7, sl); g.restore(); }
    exHud(g, T, Tl, Tb, rgb);
    podFade(g, h, Math.max(cl((0.3 - T) / 0.3), cl((T - (P - 0.45)) / 0.4)));
  };
  /* the bugs that run at the Heron's nose: [walks in at, shot at, speed, scale] */
  const EX_BUGS = [[3.1, 4.55, 62, 1.35], [3.7, 5.3, 58, 1.5]];
  SC.extract.meta = () => ({ pal: 'amber', P: 8.4, hero: 0.535 });
  /* ---- a posable trooper for the reinforcement and extraction scenes ---- */
  /* the trooper of soldier() with legs of our own: o.hip = [x, y] and o.feet = [[back x, y], [front x, y]] in trooper units from (x, y)
     (standing: hip [0, -15.5], feet on y 0), o.aim (rifle), o.lean (torso tilt about the hip), o.dir (-1 faces left), o.rim. The upper body is
     soldier()'s, cut at the belt and hung on the hip; the legs are two-bone IK with the knees forward */
  function reinTrooper(g, x, y, s, o) {
    const dir = o.dir || 1, hx = o.hip[0], hy = o.hip[1], rim = o.rim || `rgba(${palRim(g)},.7)`, D = '#0a0d11', M = '#151b22';
    SA = g.globalAlpha;
    g.save(); g.translate(x, y); g.scale(s * dir, s); g.lineCap = 'round'; g.lineJoin = 'round';
    const leg = (jx, f, col, near) => {
      const ax0 = f[0], ay0 = f[1] - 2.2, [kx, ky, ax, ay] = podIK(hx + jx, hy, ax0, ay0, 7.7, 7.3, false);
      podLimb(g, hx + jx, hy, kx, ky, 2.05, 1.7, col); podLimb(g, kx, ky, ax, ay, 1.7, 1.45, col);
      g.fillStyle = col; g.beginPath(); g.arc(kx, ky, 1.7, 0, TAU); g.fill();
      const lift = ay - ay0, tilt = cl(-lift / 4) * 0.5; // a boot in the air points its toe down a little
      g.save(); g.translate(ax, ay); g.rotate(tilt);
      g.fillStyle = col; g.beginPath(); g.moveTo(-2.6, 2.2); g.lineTo(-2.3, -1); g.lineTo(1, -1.3); g.lineTo(3.9, 1.2); g.lineTo(3.9, 2.2); g.closePath(); g.fill();
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(-2.6, 1.6, 6.5, 0.6);
      g.restore();
      if (near) {
        g.fillStyle = '#1d242d'; g.beginPath(); g.arc(kx + 0.4, ky, 1.9, 0, TAU); g.fill(); // knee pad
        g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = rim; g.lineWidth = 0.8;
        const n1 = Math.atan2(ky - hy, kx - hx - jx) - Math.PI / 2, n2 = Math.atan2(ay - ky, ax - kx) - Math.PI / 2;
        g.beginPath(); g.moveTo(hx + jx + Math.cos(n1) * 1.9, hy + Math.sin(n1) * 1.9); g.lineTo(kx + Math.cos(n1) * 1.7, ky + Math.sin(n1) * 1.7);
        g.moveTo(kx + Math.cos(n2) * 1.6, ky + Math.sin(n2) * 1.6); g.lineTo(ax + Math.cos(n2) * 1.4, ay + Math.sin(n2) * 1.4); g.stroke(); g.restore();
      }
    };
    leg(-1.5, o.feet[0], D, false);
    leg(1.8, o.feet[1], M, true);
    g.save(); g.translate(hx, hy); g.rotate(o.lean || 0); g.beginPath(); g.rect(-30, -60, 70, 61); g.clip();
    if (o.h) podSol(g, o.h, 0, 15.5, 1, o.aim || 0, rim, s); else soldier(g, 0, 15.5, 1, o.aim || 0, rim);
    g.restore();
    g.restore();
  }
  /* the fresh trooper's edge light: the pod's blue in the tube, the dusk sky's warm light once he is out (k 0..1, in a few steps so it caches) */
  const reinRim = k => `rgba(${(160 + 95 * k) | 0},${(215 - 31 * k) | 0},${(255 - 125 * k) | 0},${(0.7 - 0.08 * k).toFixed(2)})`;
  /* where the rifle's muzzle is for a reinTrooper pose (world units) */
  const reinMuzzle = (x, y, s, o) => { const a = o.aim || 0, l = o.lean || 0, px = 2 + Math.cos(a) * 24.6, py = -11.5 + Math.sin(a) * 24.6;
    return [x + s * (o.dir || 1) * (o.hip[0] + px * Math.cos(l) - py * Math.sin(l)), y + s * (o.hip[1] + px * Math.sin(l) + py * Math.cos(l))]; };
  /* keyframes [t, v0, v1, ...]: values eased (smoothstep) between neighbouring keys */
  function reinKey(K, t) {
    if (t <= K[0][0]) return K[0].slice(1);
    for (let i = 1; i < K.length; i++) if (t < K[i][0]) { const a = K[i - 1], b = K[i], q = sm((t - a[0]) / (b[0] - a[0])); return a.slice(1).map((v, j) => v + (b[j + 1] - v) * q); }
    return K[K.length - 1].slice(1);
  }
  /* a bug that walks in and is thrown by a blast at tb from (bx, GY): returns nothing, draws it flying, then on its back */
  function reinBug(g, h, x0, v, dir, s, T, tb, cx) {
    if (T < tb) { podBug(g, h, x0 + v * T, GY, s, T * Math.abs(v) * 0.22, dir, '#140d09', 'rgba(255,150,60,.95)'); return; }
    const xb = x0 + v * tb, d = xb - cx, sd = d < 0 ? -1 : 1, ad = Math.min(Math.abs(d), 150), vx = sd * (190 - ad * 0.7), vy = -(330 - ad * 1.1), G = 900, tf = 2 * -vy / G, a = T - tb;
    let x, y, rot;
    if (a < tf) { x = xb + vx * a; y = GY + vy * a + G / 2 * a * a; rot = sd * Math.PI * a / tf; }
    else { x = xb + vx * tf + vx * 0.12 * (1 - Math.exp(-(a - tf) * 7)); y = GY; rot = sd * Math.PI; }
    const pv = 9 * s;
    if (a >= tf) { g.save(); g.translate(x, GY + 1); g.scale(1, 0.25); spr(g, sprSoft('40,60,10'), 0, 0, 22 * s, 0.5 * cl((a - tf) / 0.3)); g.restore(); }
    g.save(); g.translate(x, y - pv); g.rotate(rot); podBug(g, h, 0, pv, s, 1.3, dir, '#0d0907', false); g.restore();
    if (a < 0.9) { g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('255,140,50'), x, y - pv, 20 * s, 0.6 * (1 - a / 0.9)); g.restore(); }
  }
  /* the reinforcement readout, top left: reinforcements left as pips (one spent at the landing) and a status line */
  function reinHud(g, T, t0, ti, rgb) {
    if (T < t0) return;
    const a = cl((T - t0) / 0.3), x = 16, y = 24, land = T >= ti;
    g.save(); g.globalAlpha *= a; g.textBaseline = 'alphabetic';
    g.font = "700 12px 'Barlow Condensed', 'Arial Narrow', sans-serif"; g.fillStyle = `rgba(${rgb},1)`; g.fillText('REINFORCEMENTS', x, y);
    for (let i = 0; i < 5; i++) { const used = i === 4 && land, bl = i === 4 && !land ? 0.55 + 0.45 * Math.sin(T * 12) : 1;
      g.fillStyle = used ? `rgba(${rgb},.18)` : `rgba(${rgb},${0.95 * bl})`; g.fillRect(x + 84 + i * 8, y - 8, 5, 7); }
    g.font = "600 8.5px 'Barlow Condensed', 'Arial Narrow', sans-serif";
    if (!land) { const q = cl((T - t0) / (ti - t0)); g.fillStyle = 'rgba(150,210,255,.9)'; g.fillText('POD INBOUND', x, y + 13); g.fillStyle = 'rgba(150,210,255,.2)'; g.fillRect(x + 52, y + 8, 70, 3); g.fillStyle = 'rgba(150,210,255,.95)'; g.fillRect(x + 52, y + 8, 70 * q, 3); }
    else { g.fillStyle = `rgba(150,210,255,${0.6 + 0.4 * Math.sin(T * 7) ** 2})`; g.fillText('TROOPER DEPLOYED', x, y + 13); }
    g.restore();
  }
  /* Reinforcement: a blue beam marks the drop, two bugs sniff at it, the pod slams in and throws them, its cap blows off, a fresh trooper rises
     in the tube, steps onto the rim, drops to the ground, stands, raises his rifle and drops a bug coming in from the right */
  SC.reinforce = (g, h, t, u) => {
    const w = h.w, P = h.sc.P, T = (u < 0 ? u + 1 : u) * P, rgb = h.sc.rgb, B = '90,190,255', px = Math.round(w * 0.36), ps = 1.55, yc = GY - 22 * ps, rimY = yc - 16 * ps;
    const t0 = 0.3, ti = 1.6, tc = ti + 0.6, tr = tc + 0.12, age = T - ti, S = 2.45, R0 = (rimY - GY) / S, E = 15.5 * ps / S, Lx = E + 14;
    let shx = 0, shy = 0; if (age > 0 && age < 0.45) { const m = 3.6 * (1 - age / 0.45) ** 2; shx = Math.sin(age * 93) * m; shy = Math.cos(age * 71) * m * 0.7; }
    g.save(); g.translate(shx, shy);
    const colA = cl((T - t0) / 0.25) * cl((ti + 0.12 - T) / 0.2);
    if (colA > 0) podColumn(g, px, GY - 2, sm((T - t0) / 0.35), colA * (0.9 + 0.1 * Math.sin(T * 23)), B, T);
    if (T < ti) { g.save(); g.globalCompositeOperation = 'lighter'; g.translate(px, GY); g.scale(1, 0.2); spr(g, sprGlow(B), 0, 0, 70, 0.6 * colA); g.restore();
      for (let i = 0; i < 2; i++) { const q = ((T * 1.2 + i * 0.5) % 1 + 1) % 1; g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${B},${0.6 * (1 - q) * colA})`; g.lineWidth = 1.2; g.beginPath(); g.ellipse(px, GY, 12 + q * 60, (12 + q * 60) * 0.18, 0, 0, TAU); g.stroke(); g.restore(); } }
    reinBug(g, h, px + 122, -34, -1, 1.25, T, ti, px);
    reinBug(g, h, px - 128, 36, 1, 1.15, T, ti, px);
    podFall(g, h, px, yc, -0.2, ps, rgb, 560, 0.62, ti, T);
    // the bug about to be shot: walks in from the right, dies at td
    const td = tr + 3.0, bx0 = w + 24, bv = -54, bs = 1.45, bT = T - (td - 1.5), bxd = bx0 + bv * 1.5;
    if (age >= 0) {
      g.save(); g.translate(px, GY + 1); g.scale(1, 0.18); spr(g, sprSoft('6,5,4'), 0, 0, 74 * ps, 0.7 * cl(age / 0.1)); g.restore();
      const capOff = T >= tc, heat = cl(1 - age / 1.4) ** 2 * 0.8;
      if (capOff && heat <= 0) podCache(g, h, 'hull', px, yc, -30 * ps, -22 * ps, 30 * ps, GY + 1 - yc, cg => pod(cg, 0, 0, 0, ps, rgb, { clip: [-16, 40], hollow: true }));
      else { g.save(); g.beginPath(); g.rect(-60, -400, w + 120, GY + 404); g.clip(); pod(g, px, yc, 0, ps, rgb, capOff ? { T, heat, clip: [-16, 40], hollow: true } : { T, heat }); g.restore(); }
      podMound(g, h, px, GY, ps);
      if (capOff) { // the cap: blown off on its bolts, it tumbles up and out of the frame
        const ca = T - tc, c0 = yc - 30 * ps;
        if (ca < 0.9) { const cx = px - 150 * ca, cy = c0 - 520 * ca + 200 * ca * ca, r = -5.5 * ca;
          pod(g, cx - 30 * ps * Math.sin(r), cy + 30 * ps * Math.cos(r), r, ps, rgb, { T, clip: [-50, -16] });
          g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('255,170,80'), cx, cy + 14 * ps, 14 * ps, 0.8 * cl(1 - ca / 0.5)); g.restore(); }
        g.save(); g.globalCompositeOperation = 'lighter'; // blue light from the open tube, and the blow-off flash
        g.translate(px, rimY); g.scale(1, 0.3); spr(g, sprGlow(B), 0, 0, 34 * ps, 0.75 * cl(1 - ca / 3.5) + 0.25); g.restore();
        if (ca < 0.5) { g.save(); g.globalCompositeOperation = 'lighter'; const k = 1 - ca / 0.5; spr(g, sprGlow('255,235,200'), px, rimY - 6, 70 * k + 20, k); g.restore(); beam(g, px, rimY - 170, rimY, 6, B, k * 0.9); }
        for (let i = 0; i < 4; i++) smokePuff(g, px + (podR(i, 4) - 0.5) * 50 + (i % 2 ? 1 : -1) * ca * 30, rimY - 8 - ca * 34, 8 + ca * 18, 0.26 * cl(1 - ca / 1.1) * cl(ca / 0.05), '190,196,204');
      }
      podSteam(g, h, px, GY - 8, age - 0.4, ps);
      // the trooper: [t, hip x, hip y, back foot x, y, front foot x, y, aim, lean] in trooper units from the pod's foot
      if (T >= tr) {
        const tj = tr + 1.15, tl = tj + 0.36, K = [
          [tr, 0, R0 + 30, -1.5, R0 + 45, 2, R0 + 45, 0.62, 0],
          [tr + 0.45, 0, R0 + 1.5, -1.5, R0 + 16, 2, R0 + 16, 0.62, 0],
          [tr + 0.75, 1.6, R0 - 3, -1.5, R0 + 12, E - 0.6, R0, 0.55, 0.12],
          [tr + 1.05, E - 1.2, R0 - 13.6, E - 6.5, R0 - 4.5, E - 0.6, R0, 0.5, 0.22],
          [tj, E - 1.2, R0 - 13.6, E - 6.5, R0 - 4.5, E - 0.6, R0, 0.5, 0.22],
          [tl, Lx, -9, Lx - 4.2, 0, Lx + 3.6, 0, 0.5, 0.42],
          [tl + 0.25, Lx, -9, Lx - 4.2, 0, Lx + 3.6, 0, 0.5, 0.42],
          [tl + 0.75, Lx - 0.4, -15.2, Lx - 4.2, 0, Lx + 3.6, 0, 0.45, 0.03],
          [tl + 1.05, Lx - 0.4, -15.2, Lx - 4.2, 0, Lx + 3.6, 0, 0, 0.06]];
        let v = reinKey(K, T);
        if (T > tj && T < tl) { // the drop to the ground: a short arc, legs tucked
          const q = (T - tj) / (tl - tj), a0 = K[4], a1 = K[5], ln = (p, i) => p[i] + (a1[i] - p[i]) * q, tuck = Math.sin(q * Math.PI);
          const hx = ln(a0, 1), hy = ln(a0, 2) - tuck * 6, o1x = (a0[3] - a0[1]) + ((a1[3] - a1[1]) - (a0[3] - a0[1])) * q, o1y = (a0[4] - a0[2]) + ((a1[4] - a1[2]) - (a0[4] - a0[2])) * q, o2x = (a0[5] - a0[1]) + ((a1[5] - a1[1]) - (a0[5] - a0[1])) * q, o2y = (a0[6] - a0[2]) + ((a1[6] - a1[2]) - (a0[6] - a0[2])) * q;
          v = [hx, hy, hx + o1x, hy + o1y * (1 - 0.3 * tuck), hx + o2x + tuck * 2, hy + o2y * (1 - 0.35 * tuck), 0.5, ln(a0, 8)];
        }
        const o = { hip: [v[0], v[1]], feet: [[v[2], v[3]], [v[4], v[5]]], aim: v[6], lean: v[7], rim: T < tl ? 'rgba(160,215,255,.7)' : reinRim(Math.round(sm((T - tl) / 0.8) * 6) / 6), h };
        const fire = T > td - 0.42 && T < td, aimP = [px + S * (Lx - 0.4 + 2), GY + S * (-15.2 - 11.5)], tgt = [bxd + 8, GY - 12];
        const aimF = Math.atan2(tgt[1] - aimP[1], tgt[0] - aimP[0]); if (T > tl + 0.75) o.aim = aimF * sm((T - tl - 0.75) / 0.3);
        if (T > tl - 0.05 && T < tl + 1.2) { const k = T - tl + 0.05; for (let i = 0; i < 4; i++) smokePuff(g, px + S * Lx + (i - 1.5) * (10 + k * 26), GY - 3 - k * 6, 5 + k * 12, 0.5 * cl(1 - k / 1.2), podDust(h)); }
        g.save(); g.beginPath(); g.rect(-60, -60, w + 120, BH + 120); g.moveTo(px - E * S - 1, rimY); g.ellipse(px, rimY, E * S + 1, 3.4 * ps, 0, Math.PI, 0, true); g.lineTo(px + E * S + 1, GY + 40); g.lineTo(px - E * S - 1, GY + 40); g.closePath(); g.clip('evenodd');
        reinTrooper(g, px, GY, S, o);
        g.restore();
        g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(${B},.55)`; g.lineWidth = 1; g.beginPath(); g.ellipse(px, rimY, 15.3 * ps, 3.4 * ps, 0, 0.15, Math.PI - 0.15); g.stroke(); g.restore();
        if (fire) { const [mx, my] = reinMuzzle(px, GY, S, o), k = ((td - T) / 0.42 * 5) % 1;
          g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('255,200,120'), mx, my, 16 + 10 * k, 0.6 + 0.4 * k); spr(g, sprGlow('255,250,230'), mx + 3, my, 5, 1); g.restore();
          const q = 1 - k, ex = mx + (tgt[0] - mx) * q, ey = my + (tgt[1] - my) * q; streak(g, mx + (tgt[0] - mx) * Math.max(0, q - 0.25), my + (tgt[1] - my) * Math.max(0, q - 0.25), ex, ey, '255,210,140', 1.4); }
      }
    }
    if (bT > 0) { // the bug coming in, and its death
      const dA = T - td;
      if (dA < 0) bug(g, bx0 + bv * bT, GY, bs, bT * 12, -1, '#140d09', 'rgba(255,150,60,.95)');
      else { const k = cl(dA / 0.3), x = bxd + 6 * k, y = GY - Math.sin(k * Math.PI) * 10, pv = 9 * bs;
        g.save(); g.translate(x, y - pv); g.rotate(-k * Math.PI); bug(g, 0, pv, bs, 1.3, -1, '#0d0907', false); g.restore();
        if (dA < 0.35) { g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('190,255,110'), bxd + 4, GY - 12, 30 * (1 - dA / 0.35) + 6, 1 - dA / 0.35); g.restore(); }
        if (dA < 1.2) for (let i = 0; i < 6; i++) { const an = -Math.PI / 2 + (podR(i, 7) - 0.5) * 2.2, sp = 50 + podR(i, 8) * 60; g.fillStyle = `rgba(140,200,60,${0.8 * (1 - dA / 1.2)})`; g.beginPath(); g.arc(bxd + 4 + Math.cos(an) * sp * dA, GY - 12 + Math.sin(an) * sp * dA + 180 * dA * dA, 1.3, 0, TAU); g.fill(); }
      }
    }
    if (age >= 0) podImpact(g, h, px, GY, age, ps, B, 23, 0.4);
    g.restore();
    reinHud(g, T, t0, ti, rgb);
    podFade(g, h, Math.max(cl((0.3 - T) / 0.3), cl((T - (P - 0.5)) / 0.45)));
  };
  SC.reinforce.meta = () => ({ pal: 'dusk', P: 6.6, hero: 0.79 });
  /* ======== the ship module hologram (SC.holo) and the armory weapon stand (SC.studio) ========
     Both scenes bake their static parts (icon sprite, text panels, the weapon render, the plinth) into canvases kept on the handle,
     keyed by id, tier, width and density, and draw only light, motion and a few strokes per frame. */
  const HOLO_C = '110,220,255', HOLO_HI = '214,246,255', HOLO_AMB = '255,190,92', HOLO_RED = '255,112,92';
  const holoF = (wt, px) => wt + ' ' + px + "px 'Barlow Condensed', 'Arial Narrow', sans-serif";
  function holoFonts() { // both weights in? Text is baked into sprites, so a bake waits for them (and asks once)
    const fs = document.fonts; if (!fs || !fs.check) return true;
    const a = holoF(700, 20), b = holoF(600, 10), ok = fs.check(a) && fs.check(b);
    if (!ok && !holoFonts.req) { holoFonts.req = 1; fs.load(a).catch(() => {}); fs.load(b).catch(() => {}); }
    return ok;
  }
  /* a static layer drawn once in design units into a canvas at the handle's density; key changes rebuild it */
  function holoBake(h, slot, key, bw, bh, draw) {
    const M = h.holoB || (h.holoB = {}), k = h.k, full = key + '|' + k + '|' + bw + 'x' + bh;
    let e = M[slot]; if (e && e.key === full) return e.c;
    const c = off(Math.ceil(bw * k), Math.ceil(bh * k)), cg = c.getContext('2d'); cg.scale(k, k); draw(cg);
    M[slot] = { key: full, c }; return c;
  }
  /* blit a baked layer on whole device pixels so its text stays sharp */
  function holoPut(g, h, c, x, y) { // straight onto the pixels when the transform is the plain design scale (no resampling)
    const m = g.getTransform(), k = h.k;
    if (!m.b && !m.c && Math.abs(m.a - k) < 1e-6 && Math.abs(m.d - k) < 1e-6) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, Math.round(x * k + m.e), Math.round(y * k + m.f)); g.restore(); }
    else g.drawImage(c, Math.round(x * k) / k, Math.round(y * k) / k, c.width / k, c.height / k);
  }
  const holoAge = (T, t0, P) => ((T - t0) % P + P) % P; // time since t0, wrapped into the loop
  const holoS = (g, a, lw, rgb) => { g.strokeStyle = `rgba(${rgb || HOLO_C},${a})`; g.lineWidth = lw || 1; };
  const holoFi = (g, a, rgb) => { g.fillStyle = `rgba(${rgb || HOLO_C},${a})`; };
  const holoPath = (g, p, close) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); if (close) g.closePath(); };
  const HOLO_GS = new Map(); // soft glow sprites by colour; hot ones have a white core
  function holoGlowSpr(rgb, hot) {
    const key = rgb + (hot ? 'h' : ''); let c = HOLO_GS.get(key); if (c) return c;
    c = off(48, 48); const g = c.getContext('2d'), gr = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    if (hot) { gr.addColorStop(0, 'rgba(245,253,255,1)'); gr.addColorStop(0.2, `rgba(${rgb},.75)`); gr.addColorStop(0.55, `rgba(${rgb},.2)`); }
    else { gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(0.5, `rgba(${rgb},.4)`); }
    gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, 48, 48); HOLO_GS.set(key, c); return c;
  }
  function holoDot(g, x, y, r, a, rgb, soft) { // a glow from a cached sprite (a gradient per glint costs far more on a CPU canvas)
    if (!(a > 0.01) || r <= 0) return; const ga = g.globalAlpha; g.globalAlpha = ga * Math.min(1, a); g.drawImage(holoGlowSpr(rgb || HOLO_C, !soft), x - r, y - r, r * 2, r * 2); g.globalAlpha = ga;
  }
  /* blit a baked canvas of the handle's density at design (x, y) on whole device pixels, with alpha (no resampling) */
  function holoBlit(g, h, c, x, y, a) {
    const m = g.getTransform(), k = h.k, ga = g.globalAlpha;
    if (a != null) g.globalAlpha = ga * a;
    if (!m.b && !m.c && Math.abs(m.a - k) < 1e-6 && Math.abs(m.d - k) < 1e-6) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, Math.round(x * k + m.e), Math.round(y * k + m.f)); g.restore(); }
    else g.drawImage(c, x, y, c.width / k, c.height / k);
    g.globalAlpha = ga;
  }
  function holoInfo(h) { // what the readouts say: the module, the tier being viewed, the tier owned and the refit cost
    const id = h.spec.id, m = (typeof SHIP_MODULES !== 'undefined' && SHIP_MODULES.find(q => q.id === id)) || { name: id, tiers: [] };
    let own = 0; try { own = typeof moduleLvl === 'function' ? moduleLvl(id) | 0 : 0; } catch (e) { own = 0; }
    const tier = Math.max(1, Math.min(3, (h.spec.tier | 0) || own || 1)), cost = typeof SHIP_TIER_COST !== 'undefined' ? SHIP_TIER_COST[tier - 1] : null;
    return { id, name: String(m.name || id).toUpperCase(), fx: (m.tiers && m.tiers[tier - 1]) || '', tier, own, st: tier <= own ? 0 : tier === own + 1 ? 1 : 2, cost };
  }
  /* the schematic's headline for each module and tier (from SHIP_MODULES' tier text) */
  const HOLO_STAT = {
    cannons: ['COOLDOWN −10%', 'COOLDOWN −18%', 'COOLDOWN −25%'], targeting: ['STRIKE AREA +10%', 'STRIKE AREA +20%', 'AREA +30%  DMG +25%'],
    hangar: ['FALCON USES +1', 'FALCON USES +2', 'REARM 30% FASTER'], armory: ['+1 GRENADE  +1 STIM', '+2 GRENADES  +2 STIMS', 'BLAST RADIUS +30%'],
    engineering: ['SUPPORT MAGS +1', 'PACK CAPACITY UP', 'SUPPORT RELOAD −25%'], robotics: ['SENTRY LIFE +50%', 'SENTRY AMMO +50%', 'SENTRY FIRE RATE +30%'],
    hellpod: ['POD DROP 40% SOONER', 'CRUSH RADIUS UP', 'REINFORCE IN 2 S'], medical: ['STIMS REFILL STAMINA', 'REGEN TO 50 HP', 'STIMS +1'],
    logistics: ['RESUPPLY CD −25%', 'RESUPPLY HEALS FULL', 'CACHES GIVE DOUBLE'], scramblers: ['SPOT TIME +25%', 'BUG SIGHT −15%', 'GUNFIRE NOISE −30%'],
    bridge: ['REINFORCE 120 S', 'REINFORCE 90 S', 'REINFORCE 60 S'],
  };
  function holoWrap(g, s, mw, max) { // word-wrap into at most max lines; the last line is cut with an ellipsis
    const out = []; let line = '';
    for (const wd of String(s).split(/\s+/)) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width <= mw || !line) line = t; else { out.push(line); line = wd; } }
    if (line) out.push(line);
    if (out.length > max) { out.length = max; let l = out[max - 1]; while (l.length > 1 && g.measureText(l + '…').width > mw) l = l.slice(0, -1); out[max - 1] = l + '…'; }
    return out;
  }
  /* a glass readout plate: dark fill, a cut top-right corner, a hairline edge and corner ticks */
  function holoPlate(g, x, y, w, hh, cut) {
    const p = [x, y, x + w - cut, y, x + w, y + cut, x + w, y + hh, x, y + hh];
    const gr = g.createLinearGradient(0, y, 0, y + hh); gr.addColorStop(0, 'rgba(6,22,34,.78)'); gr.addColorStop(1, 'rgba(3,10,18,.62)');
    g.fillStyle = gr; holoPath(g, p, true); g.fill();
    holoS(g, 0.22, 0.8); holoPath(g, p, true); g.stroke();
    holoS(g, 0.85, 1.2); g.beginPath(); g.moveTo(x, y + 9); g.lineTo(x, y); g.lineTo(x + 9, y); g.moveTo(x + w - 9, y + hh); g.lineTo(x + w, y + hh); g.lineTo(x + w, y + hh - 9); g.stroke();
    holoFi(g, 0.05); for (let yy = y + 2; yy < y + hh; yy += 3) g.fillRect(x + 1, yy, w - 2, 0.5); // faint glass lines
  }
  /* the left plate: ship, module name, tier and pips, status and what the tier does. Returns the baked canvas and where the live bits go */
  function holoReadout(h, I, pw, compact) {
    const key = I.id + I.tier + I.own + (compact ? 'c' : 'f') + pw + holoFonts(), M = h.holoR;
    if (M && M.key === key && M.k === h.k) return M;
    const R = { key, k: h.k }, pad = 10, mw = pw - pad * 2;
    const meas = off(4, 4).getContext('2d');
    let fs = compact ? 27 : 24; meas.font = holoF(700, fs); while (fs > 14 && meas.measureText(I.name).width > mw) meas.font = holoF(700, --fs);
    meas.font = holoF(600, 11.5); const lines = compact ? [] : holoWrap(meas, I.fx, mw, 3);
    const yShip = 15, yName = compact ? 30 : 42, yTier = yName + (compact ? 22 : 19), yStat = yTier + (compact ? 19 : 17), yFx = yStat + 20;
    const ph = Math.max(compact ? 96 : 120, compact ? yStat + 10 : yFx + Math.max(1, lines.length) * 14 - 2);
    const tierTxt = 'TIER ' + I.tier + '/3', tf = compact ? 16 : 13;
    meas.font = holoF(700, tf); const tw = meas.measureText(tierTxt).width;
    R.ph = ph; R.pips = { x: pad + tw + 9, y: yTier - (compact ? 11 : 9), w: compact ? 20 : 17, hh: compact ? 8 : 7 }; R.stat = { x: pad + 4, y: yStat - (compact ? 5 : 4) };
    const stTxt = I.st === 0 ? 'ONLINE' : I.st === 1 ? 'REFIT READY' : 'OFFLINE', stCol = I.st === 0 ? HOLO_C : I.st === 1 ? HOLO_AMB : HOLO_RED;
    let stSub = I.st === 0 ? 'ALL SYSTEMS NOMINAL' : I.st === 1 ? (I.cost ? 'COST ' + I.cost.c + ' SAMPLES' + (I.cost.r ? ' + ' + I.cost.r + ' RARE' : '') : 'AWAITING REFIT') : 'NEEDS TIER ' + (I.tier - 1) + ' FIRST';
    R.stCol = stCol;
    R.c = holoBake(h, 'read', key, pw, ph + 2, g => {
      holoPlate(g, 0.5, 0.5, pw - 1, ph, 10);
      g.textBaseline = 'alphabetic';
      if (!compact) {
        g.font = holoF(600, 9.5); holoFi(g, 0.75); g.fillText('SDV UNBROKEN OATH', pad, yShip);
        g.textAlign = 'right'; holoFi(g, 0.4); g.fillText('SHIP SYSTEMS', pw - pad - 8, yShip); g.textAlign = 'left';
        holoFi(g, 0.25); g.fillRect(pad, yShip + 4, mw, 0.7);
      }
      g.font = holoF(700, fs); holoFi(g, 1, HOLO_HI); g.fillText(I.name, pad, yName);
      g.font = holoF(700, tf); holoFi(g, 0.95); g.fillText(tierTxt, pad, yTier);
      for (let i = 0; i < 3; i++) { const P = R.pips, x = P.x + i * (P.w + 3); holoS(g, 0.55, 0.8); holoPath(g, [x + 2, P.y, x + P.w, P.y, x + P.w - 2, P.y + P.hh, x, P.y + P.hh], true); g.stroke(); }
      g.font = holoF(700, compact ? 14 : 11.5); holoFi(g, 1, stCol); g.fillText(stTxt, pad + 10, yStat);
      if (!compact) { const sw = g.measureText(stTxt).width; g.font = holoF(600, 10.5); holoFi(g, 0.6, stCol); const sub = '·  ' + stSub; g.fillText(sub, pad + 16 + sw, yStat);
        holoFi(g, 0.22); g.fillRect(pad, yStat + 6, mw, 0.7);
        g.font = holoF(600, 11.5); holoFi(g, 0.88, HOLO_HI); lines.forEach((l, i) => g.fillText(l, pad, yFx + i * 14)); }
    });
    return (h.holoR = R);
  }
  /* the right plate: a frame, a dot grid and the headline; the animated schematic draws inside R.ix, R.iy, R.iw, R.ih */
  function holoSchemPlate(h, I, pw, ph, compact) {
    const stat = (HOLO_STAT[I.id] || [])[I.tier - 1] || '', key = I.id + I.tier + pw + 'x' + ph + (compact ? 'c' : 'f') + holoFonts();
    const top = compact ? 8 : 22;
    const c = holoBake(h, 'sch', key, pw, ph + 2, g => {
      holoPlate(g, 0.5, 0.5, pw - 1, ph, 10);
      if (!compact) {
        g.textBaseline = 'alphabetic'; g.font = holoF(600, 9.5); holoFi(g, 0.75); g.fillText('SCHEMATIC', 10, 15);
        g.font = holoF(700, 11); g.textAlign = 'right'; holoFi(g, 1, HOLO_HI); g.fillText(stat, pw - 18, 15); g.textAlign = 'left';
        holoFi(g, 0.25); g.fillRect(10, 19, pw - 20, 0.7);
      }
      holoFi(g, 0.1); for (let y = top + 6; y < ph - 4; y += 10) for (let x = 14; x < pw - 8; x += 10) g.fillRect(x, y, 0.8, 0.8);
    });
    return { c, ix: 8, iy: top + 2, iw: pw - 16, ih: ph - top - 8 };
  }
  /* ---- the schematics: line art in the projector's cyan, stateless in T (0..P), one per module; tier changes what they show ---- */
  function holoJet(g, x, y, s, a) { // a small side-view jet, nose right
    g.save(); g.translate(x, y); g.scale(s, s);
    holoFi(g, 0.22 * a); holoS(g, 0.9 * a, 1 / s);
    holoPath(g, [12, 0, 7, -1.6, 2, -2, -4, -2.4, -9, -7, -11.5, -7, -10, -2, -12, -1, -12, 1.3, -3, 1.6, 4, 1.6], true); g.fill(); g.stroke();
    holoPath(g, [-1, 0.4, -6, 4.2, -8.5, 4.2, -5.5, 0.4]); g.stroke();
    holoFi(g, 0.6 * a, HOLO_HI); holoPath(g, [7, -1.5, 3, -3.4, 0.5, -2.2], true); g.fill();
    g.restore();
  }
  const HOLO_SCH = { // each draws in a 180 × 90 box (scaled to the plate)
    cannons(g, W, H, T, P, tier) { // the destroyer's gun drops shells on the planet; more shots per loop as the cooldown falls
      const n = 2 + tier, R = 300, pcx = W * 0.62, pcy = H + R - 26, A0 = -Math.PI / 2 - 0.5, A1 = -Math.PI / 2 + 0.5;
      holoS(g, 0.1, 9); g.beginPath(); g.arc(pcx, pcy, R + 6, A0, A1); g.stroke();
      holoS(g, 0.7, 1.3); g.beginPath(); g.arc(pcx, pcy, R, A0, A1); g.stroke();
      holoS(g, 0.16, 0.8); for (let i = 1; i < 3; i++) { g.beginPath(); g.arc(pcx, pcy, R - i * 9, A0 + 0.04 * i, A1 - 0.04 * i); g.stroke(); }
      const hull = [3, 13, 16, 6, W * 0.5, 6, W * 0.6, 14, W * 0.5, 22, 14, 24, 3, 19];
      holoFi(g, 0.13); holoS(g, 0.85, 1.2); holoPath(g, hull, true); g.fill(); g.stroke();
      holoS(g, 0.45, 0.8); g.strokeRect(W * 0.14, 1, 18, 5); g.beginPath(); g.moveTo(16, 15); g.lineTo(W * 0.52, 15); g.stroke();
      holoDot(g, 3, 16, 7, .8);
      const gx = W * 0.34, gy = 27, tx = W * 0.8, ty = pcy - Math.sqrt(R * R - (tx - pcx) ** 2), ang = Math.atan2(ty - gy, tx - gx), c2 = Math.cos(ang), s2 = Math.sin(ang);
      let kick = 0, bar = 1;
      for (let i = 0; i < n; i++) { const a = holoAge(T, (i / n) * P, P); if (a < 0.3) kick = Math.max(kick, (1 - a / 0.3) ** 2); bar = Math.min(bar, a / (P / n)); }
      const L = 22 - 7 * kick, mx = gx + c2 * L, my = gy + s2 * L;
      holoS(g, 0.4, 0.8); g.setLineDash([2, 3]); g.beginPath(); g.moveTo(mx, my); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
      holoS(g, 1, 3.2); g.beginPath(); g.moveTo(gx + c2 * 4, gy + s2 * 4); g.lineTo(mx, my); g.stroke();
      holoFi(g, 0.35); holoS(g, 0.95, 1.1); g.beginPath(); g.arc(gx, gy, 6, 0, TAU); g.fill(); g.stroke();
      for (let i = 0; i < n; i++) {
        const a = holoAge(T, (i / n) * P, P);
        if (a < 0.08) holoDot(g, mx, my, 12, 1);
        if (a < 0.5) { const q = a / 0.5, sx = mx + (tx - mx) * q, sy = my + (ty - my) * q, q0 = Math.max(0, q - 0.25);
          holoS(g, 0.9, 1.6, HOLO_HI); g.beginPath(); g.moveTo(mx + (tx - mx) * q0, my + (ty - my) * q0); g.lineTo(sx, sy); g.stroke(); holoDot(g, sx, sy, 4, 1); }
        else if (a < 1.6) { const q = (a - 0.5) / 1.1; holoS(g, 0.95 * (1 - q), 1.5, HOLO_HI); g.beginPath(); g.ellipse(tx, ty, 4 + q * 28, (4 + q * 28) * 0.32, 0, 0, TAU); g.stroke();
          if (a < 0.7) holoDot(g, tx, ty - 2, 18, .95);
          holoS(g, 0.7 * (1 - q), 1, HOLO_HI); for (let j = 0; j < 5; j++) { const a2 = -Math.PI / 2 + (j - 2) * 0.42, l = 6 + q * 16; g.beginPath(); g.moveTo(tx + Math.cos(a2) * l * 0.5, ty + Math.sin(a2) * l * 0.5); g.lineTo(tx + Math.cos(a2) * l, ty + Math.sin(a2) * l); g.stroke(); } }
      }
      const bx = W - 66, by = 2, bw = 62; holoS(g, 0.45, 0.8); g.strokeRect(bx, by, bw, 5); holoFi(g, bar > 0.97 ? 1 : 0.6, bar > 0.97 ? HOLO_HI : HOLO_C); g.fillRect(bx + 1.2, by + 1.2, (bw - 2.4) * cl(bar), 2.6);
    },
    targeting(g, W, H, T, P, tier) { // a reticle locks on, then the strike's footprint: the old ring dashed, the new one wider
      holoS(g, 0.17, 0.9); for (let i = 0; i < 4; i++) { g.beginPath(); for (let j = 0; j <= 30; j++) { const a = j / 30 * TAU, r = 12 + i * 12 + Math.sin(a * 3 + i) * 4; const x = W * 0.48 + Math.cos(a) * r * 2.1, y = H * 0.52 + Math.sin(a) * r * 0.85; j ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
      const pts = [[W * 0.3, H * 0.5], [W * 0.7, H * 0.48]], r0 = 25, r1 = r0 * (1 + 0.1 * tier);
      for (let i = 0; i < 2; i++) {
        const [x, y] = pts[i], a = holoAge(T, i * P / 2, P), lock = sm(a / 0.9), str = a > 1.1 && a < 3.6;
        const bugs = [[-0.6, -0.3], [0.5, 0.45], [0.98, -0.25], [-1.06, 0.45], [0.1, 0.9], [-0.2, -0.85]];
        for (const [bx, by] of bugs) { const px = x + bx * r0, py = y + by * r0 * 0.72, inR = Math.hypot(bx, by) <= 1 + 0.1 * tier, hit = str && inR && a < 1.5, gone = a >= 1.5 && a < 3.9 && inR;
          if (hit) holoDot(g, px, py, 7, 1);
          holoFi(g, gone ? 0.18 : 0.9, HOLO_AMB); g.fillRect(px - 2, py - 2, 4, 4); }
        if (a > 3.9) continue;
        const fade = cl((3.9 - a) / 0.4), b = 7 + (1 - lock) * 24;
        holoS(g, 0.95 * fade, 1.3);
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { g.beginPath(); g.moveTo(x + sx * b, y + sy * (b - 5)); g.lineTo(x + sx * b, y + sy * b); g.lineTo(x + sx * (b - 5), y + sy * b); g.stroke(); }
        if (lock > 0.98 && a < 1.1) { holoS(g, 0.6, 0.8, HOLO_HI); g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 4, y); g.moveTo(x, y - 4); g.lineTo(x, y + 4); g.stroke(); }
        if (a > 1) { const q = sm((a - 1) / 0.5);
          holoS(g, 0.6 * fade, 1); g.setLineDash([3, 3]); g.beginPath(); g.ellipse(x, y, r0, r0 * 0.72, 0, 0, TAU); g.stroke(); g.setLineDash([]);
          holoFi(g, 0.08 * fade, HOLO_HI); g.beginPath(); g.ellipse(x, y, r1 * q, r1 * 0.72 * q, 0, 0, TAU); g.fill();
          holoS(g, fade, 1.6, HOLO_HI); g.stroke();
          if (a < 1.5) holoDot(g, x, y, r1 * 1.2, 0.55 * (1 - (a - 1) / 0.5)); }
      }
    },
    hangar(g, W, H, T, P, tier) { // Falcons roll out of the bay and climb away; the next one waits inside; one pip per use
      const deck = H - 12, n = tier === 3 ? 3 : 2, dur = 3.6;
      holoS(g, 0.8, 1.3); g.beginPath(); g.moveTo(0, deck); g.lineTo(W, deck); g.stroke();
      holoS(g, 0.35, 0.9); for (let x = 54; x < W; x += 14) { g.beginPath(); g.moveTo(x, deck + 4); g.lineTo(x + 7, deck + 4); g.stroke(); }
      holoFi(g, 0.1); holoS(g, 0.85, 1.2); holoPath(g, [0, deck, 0, deck - 46, 40, deck - 46, 48, deck - 38, 48, deck]); g.fill(); g.stroke();
      const open = (() => { let o = 0; for (let i = 0; i < n; i++) { const a = holoAge(T, 0.3 + i * P / n, P); if (a < 1.6) o = Math.max(o, sm(a / 0.4) * sm((1.6 - a) / 0.4)); } return o; })();
      holoS(g, 0.4, 0.8); for (let i = 1; i < 6; i++) { const y = deck - 46 + i * 7 * (1 - open * 0.75); if (y > deck - 1) break; g.beginPath(); g.moveTo(3, y); g.lineTo(45, y); g.stroke(); }
      let launching = false;
      for (let i = 0; i < n; i++) {
        const a = holoAge(T, 0.3 + i * P / n, P); if (a > dur) continue; launching = true;
        let x, y, ang = 0; if (a < 1.3) { x = 22 + 42 * sm(a / 1.3); y = deck - 7; } else { const q = a - 1.3; x = 64 + q * 52 + q * q * 34; y = deck - 7 - Math.max(0, q - 0.25) ** 1.5 * 30; ang = -Math.min(0.4, Math.max(0, q - 0.25) * 0.5); }
        g.save(); g.translate(x, y); g.rotate(ang);
        if (a > 1.1) { const f = cl((a - 1.1) / 0.3); holoDot(g, -24, 0, 12 * f, .95); holoS(g, 0.55 * f, 2, HOLO_HI); g.beginPath(); g.moveTo(-23, 0); g.lineTo(-23 - 26 * f, 0); g.stroke(); }
        holoJet(g, 0, 0, 1.9, 1); g.restore();
      }
      if (!launching || open < 0.2) { g.save(); g.beginPath(); g.rect(1, deck - 45, 46, 45); g.clip(); holoJet(g, 26, deck - 7, 1.9, 0.45); g.restore(); }
      const uses = 1 + Math.min(2, tier);
      for (let i = 0; i < 3; i++) { const x = W - 8 - (2 - i) * 14, on = i < uses, bonus = i >= 1 && on; g.save(); g.translate(x, 9); g.rotate(-Math.PI / 2); holoFi(g, on ? (bonus ? 0.95 : 0.6) : 0.12, bonus ? HOLO_HI : HOLO_C); holoPath(g, [6, 0, -4.5, -4.5, -3, 0, -4.5, 4.5], true); g.fill(); g.restore(); }
    },
    armory(g, W, H, T, P, tier) { // the belt rack fills: grenades and stims, the extra slots lit; at tier 3 a grenade shows its wider blast
      const extra = tier === 1 ? 1 : 2, ng = 2 + extra, ns = 2 + extra, gap = 17, sx = 12, y = H - 12;
      holoS(g, 0.6, 1.2); g.beginPath(); g.moveTo(2, y + 2); g.lineTo(W - 2, y + 2); g.stroke();
      const fill = (T / (P * 0.8)) * (ng + ns + 1) - 0.3, out = cl((P - T) / (P * 0.1)); // racks up, then clears before the loop starts again
      for (let i = 0; i < ng + ns; i++) {
        const st = i >= ng, x = sx + (i + (st ? 0.8 : 0)) * gap, bonus = st ? i - ng >= ns - extra : i >= ng - extra;
        const q = cl(fill - i), drop = (1 - sm(q)) * 22, rgb = bonus ? HOLO_HI : HOLO_C;
        holoS(g, bonus ? 0.7 : 0.35, 1, rgb); g.strokeRect(x - 7, y - 36, 14, 36);
        if (bonus) { holoFi(g, 0.35 + 0.3 * Math.sin(TAU * T / P * 4 + i), HOLO_HI); g.fillRect(x - 7, y + 5, 14, 2.5); }
        if (q <= 0) continue;
        g.save(); g.globalAlpha *= cl(q * 3) * out; g.translate(x, y - 16 - drop);
        holoFi(g, 0.25, rgb); holoS(g, 1, 1.2, rgb);
        if (!st) { g.beginPath(); g.arc(0, 3, 6.2, 0, TAU); g.fill(); g.stroke(); g.strokeRect(-2.5, -6.5, 5, 3.5); g.beginPath(); g.moveTo(2.5, -5.5); g.lineTo(6, -0.5); g.stroke(); g.beginPath(); g.moveTo(-6, 3); g.lineTo(6, 3); g.stroke(); }
        else { g.fillRect(-3, -9, 6, 17); g.strokeRect(-3, -9, 6, 17); g.beginPath(); g.moveTo(0, 8); g.lineTo(0, 13); g.moveTo(-4.5, -11); g.lineTo(4.5, -11); g.moveTo(-3, -3); g.lineTo(3, -3); g.stroke(); }
        g.restore();
      }
      if (tier === 3) { const a = holoAge(T, P * 0.3, P / 2), x = W - 22, yy = 22; if (a < 2) { const q = a / 2;
        holoS(g, 0.5, 1); g.setLineDash([2, 2.5]); g.beginPath(); g.arc(x, yy, 13, 0, TAU); g.stroke(); g.setLineDash([]);
        holoS(g, 1 - q, 1.6, HOLO_HI); g.beginPath(); g.arc(x, yy, 3 + 14 * sm(q / 0.5), 0, TAU); g.stroke();
        if (a < 0.15) holoDot(g, x, yy, 12, 1); } }
    },
    engineering(g, W, H, T, P, tier) { // a support weapon on the bench: a mag rises into it, the reload bar runs, a gear turns
      const y = 30, x0 = 10, x1 = 142, rl = tier === 3 ? 0.75 : 1, per = P / 2;
      holoFi(g, 0.13); holoS(g, 0.95, 1.2);
      holoPath(g, [x0, y - 6, x1 - 34, y - 6, x1 - 34, y - 9, x1, y - 9, x1, y + 2, x1 - 34, y + 2, x1 - 40, y + 8, x0 + 40, y + 8, x0 + 30, y + 19, x0 + 16, y + 19, x0 + 20, y + 8, x0, y + 8], true); g.fill(); g.stroke();
      holoS(g, 0.5, 0.9); g.strokeRect(x0 + 50, y - 14, 28, 8); for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(x1 - 31 + i * 8, y - 9); g.lineTo(x1 - 31 + i * 8, y + 2); g.stroke(); }
      const a = T % per, dur = 1.7 * rl, q = cl(a / dur), mx = x0 + 60, my = y + 8 + (1 - sm(q)) * 26;
      g.save(); g.beginPath(); g.rect(mx - 10, y + 8, 22, 40); g.clip(); holoFi(g, 0.3, HOLO_HI); holoS(g, 1, 1.1, HOLO_HI); g.fillRect(mx - 6, my, 12, 17); g.strokeRect(mx - 6, my, 12, 17); g.restore();
      const mags = tier >= 1 ? 3 : 2;
      for (let i = 0; i < mags; i++) { const bx = 8 + i * 15, by = H - 22, b = i === mags - 1; holoFi(g, b ? 0.35 : 0.14, b ? HOLO_HI : HOLO_C); holoS(g, b ? 1 : 0.55, 1, b ? HOLO_HI : HOLO_C); g.fillRect(bx, by, 11, 17); g.strokeRect(bx, by, 11, 17); }
      const bx = 70, by = H - 10, bw = 96; holoS(g, 0.45, 0.9); g.strokeRect(bx, by, bw, 5); holoFi(g, q >= 1 ? 1 : 0.65, q >= 1 ? HOLO_HI : HOLO_C); g.fillRect(bx + 1.2, by + 1.2, (bw - 2.4) * q, 2.6);
      if (tier === 3) { holoS(g, 0.8, 1, HOLO_HI); g.beginPath(); g.moveTo(bx + bw * 0.75, by - 3); g.lineTo(bx + bw * 0.75, by + 8); g.stroke(); }
      const gx = W - 14, gy = 14, ga = T / P * TAU * (tier === 3 ? 3 : 2);
      holoFi(g, 0.12); holoS(g, 0.9, 1.2); g.beginPath(); for (let i = 0; i < 20; i++) { const a2 = ga + i / 20 * TAU, r = i % 2 ? 8.5 : 11.5; i ? g.lineTo(gx + Math.cos(a2) * r, gy + Math.sin(a2) * r) : g.moveTo(gx + Math.cos(a2) * r, gy + Math.sin(a2) * r); } g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.arc(gx, gy, 3.5, 0, TAU); g.stroke();
    },
    robotics(g, W, H, T, P, tier) { // a sentry tracks bugs and fires bursts; the ammo bar drains slower and the rate climbs with the tier
      const gx = 34, gy = H - 34, bugs = [[0.6, 0.3], [0.86, 0.56], [0.7, 0.8], [0.93, 0.2]], per = P / bugs.length;
      holoS(g, 0.7, 1.2); g.beginPath(); g.moveTo(0, H - 6); g.lineTo(W, H - 6); g.stroke();
      holoS(g, 0.9, 1.2); g.beginPath(); g.moveTo(gx, gy + 7); g.lineTo(gx - 16, H - 6); g.moveTo(gx, gy + 7); g.lineTo(gx + 16, H - 6); g.moveTo(gx, gy + 7); g.lineTo(gx + 2, H - 6); g.stroke();
      const idx = Math.floor(T / per) % bugs.length, a = T % per, cur = bugs[idx], prv = bugs[(idx + bugs.length - 1) % bugs.length];
      const ang0 = Math.atan2(prv[1] * H - gy, prv[0] * W - gx), ang1 = Math.atan2(cur[1] * H - gy, cur[0] * W - gx), ang = ang0 + (ang1 - ang0) * sm(a / 0.45);
      const shots = tier === 3 ? 5 : 4, gap = tier === 3 ? 0.1 : 0.14; let fl = 0;
      const mx = gx + Math.cos(ang) * 28, my = gy + Math.sin(ang) * 28, tx = cur[0] * W, ty = cur[1] * H;
      for (let s = 0; s < shots; s++) { const sa = a - 0.55 - s * gap; if (sa < 0 || sa > 0.16) continue; const q = sa / 0.16; if (sa < 0.05) fl = 1;
        holoS(g, 0.95, 1.5, HOLO_HI); g.beginPath(); g.moveTo(mx + (tx - mx) * Math.max(0, q - 0.3), my + (ty - my) * Math.max(0, q - 0.3)); g.lineTo(mx + (tx - mx) * q, my + (ty - my) * q); g.stroke(); }
      const die = 0.55 + shots * gap;
      bugs.forEach((b, i) => { const ai = holoAge(T, i * per, P), dead = ai >= die && ai < die + 0.7, gone = ai >= die + 0.7 && ai < P - 2.2 * per;
        if (gone) return; const walk = ai >= die ? 0 : ai < die ? (ai > P / 2 ? ai - P : ai) - die : 0, x = b[0] * W - walk * 4, y = b[1] * H, al = dead ? 0.35 * (1 - (ai - die) / 0.7) : cl((ai > P / 2 ? ai - (P - 2.2 * per) : 1) / 0.4);
        holoFi(g, 0.9 * al, HOLO_AMB); g.beginPath(); g.ellipse(x, y, 6, 3.6, 0, 0, TAU); g.fill();
        holoS(g, 0.7 * al, 0.8, HOLO_AMB); g.beginPath(); for (const sd of [-1, 1]) for (let l = -1; l <= 1; l++) { g.moveTo(x + l * 3, y + sd * 3); g.lineTo(x + l * 3 - 2, y + sd * 6.5); } g.stroke();
        if (i === idx && !dead) { holoS(g, 0.85, 1, HOLO_AMB); g.strokeRect(x - 9, y - 7, 18, 14); }
        if (dead && ai < die + 0.2) holoDot(g, x, y, 10, .9); });
      g.save(); g.translate(gx, gy); g.rotate(ang); holoFi(g, 0.28); holoS(g, 1, 1.2); g.fillRect(-10, -7, 20, 14); g.strokeRect(-10, -7, 20, 14);
      g.beginPath(); g.moveTo(10, -3); g.lineTo(27, -3); g.moveTo(10, 3); g.lineTo(27, 3); g.stroke(); holoS(g, 0.5, 0.8); g.strokeRect(-6, -4, 7, 8);
      if (fl) holoDot(g, 29, 0, 10, 1); g.restore();
      const dr = tier >= 2 ? 0.5 : 0.8, rl = P - 0.6, ammo = T < rl ? 1 - (T / rl) * dr : 1 - dr + dr * sm((T - rl) / 0.6), bx = 76, by = 3, bw = 100; holoS(g, 0.45, 0.9); g.strokeRect(bx, by, bw, 5); holoFi(g, 0.8); g.fillRect(bx + 1.2, by + 1.2, (bw - 2.4) * ammo, 2.6);
    },
    hellpod(g, W, H, T, P, tier) { // a pod streaks in on its beacon and lands sooner; from tier 2 its crush ring is wider
      const per = P / 2, ground = H - 9, eta = 1.15, ridge = [0, ground, 30, ground - 3, 52, ground, 120, ground, 140, ground - 4, 160, ground - 1, W, ground];
      holoS(g, 0.75, 1.2); holoPath(g, ridge); g.stroke();
      const pod = () => { holoFi(g, 0.3); holoS(g, 1, 1.2); holoPath(g, [-6, -12, 6, -12, 8, 8, 0, 15, -8, 8], true); g.fill(); g.stroke(); holoS(g, 0.6, 0.9); g.beginPath(); g.moveTo(-7, -2); g.lineTo(7, -2); g.stroke(); holoPath(g, [-6, -12, -11, -17, -9, -6]); g.stroke(); holoPath(g, [6, -12, 11, -17, 9, -6]); g.stroke(); };
      for (let i = 0; i < 2; i++) {
        const a = holoAge(T, 2.2 + i * per, P), x1 = i ? W * 0.68 : W * 0.38, x0 = x1 - 70, y0 = -30; if (a > per) continue;
        const bl = 0.5 + 0.5 * Math.sin(TAU * a * 3); holoDot(g, x1, ground - 1, 7, 0.9 * bl, HOLO_AMB);
        if (a < eta + 0.1) { holoS(g, 0.5, 0.9, HOLO_AMB); g.setLineDash([3, 3]); g.lineDashOffset = -a * 30; g.beginPath(); g.moveTo(x1, ground); g.lineTo(x1, 2); g.stroke(); g.setLineDash([]); g.lineDashOffset = 0; }
        const ang = Math.atan2(ground - 15 - y0, x1 - x0) - Math.PI / 2;
        if (a < eta) { const q = a / eta, f = q * q, px = x0 + (x1 - x0) * f, py = y0 + (ground - 15 - y0) * f;
          const gr = g.createLinearGradient(px - (x1 - x0) * 0.35 * q, py - (ground - y0) * 0.35 * q, px, py); gr.addColorStop(0, `rgba(${HOLO_HI},0)`); gr.addColorStop(1, `rgba(${HOLO_HI},.85)`);
          g.strokeStyle = gr; g.lineWidth = 3; g.beginPath(); g.moveTo(px - (x1 - x0) * 0.35 * q, py - (ground - y0) * 0.35 * q); g.lineTo(px, py); g.stroke();
          g.save(); g.translate(px, py); g.rotate(ang); pod(); g.restore(); }
        else { const b = a - eta, fade = cl((per - a) / 0.5);
          g.save(); g.globalAlpha *= fade; g.translate(x1, ground - 15); pod(); g.restore();
          if (b < 1.3) { const q = b / 1.3, R = (tier >= 2 ? 34 : 22) * sm(q / 0.7);
            holoS(g, (1 - q), 1.6, HOLO_HI); g.beginPath(); g.ellipse(x1, ground, R, R * 0.28, 0, 0, TAU); g.stroke();
            if (tier >= 2) { holoS(g, 0.4 * (1 - q), 1); g.setLineDash([2, 2.5]); g.beginPath(); g.ellipse(x1, ground, 22, 6, 0, 0, TAU); g.stroke(); g.setLineDash([]); }
            if (b < 0.18) holoDot(g, x1, ground - 6, 22, 1); } }
      }
      const a = holoAge(T, 2.2, per), bx = 4, by = 4, bw = 58, old = bw, nw = bw * 0.6;
      holoS(g, 0.3, 0.8); g.setLineDash([2, 2]); g.strokeRect(bx, by, old, 5); g.setLineDash([]);
      holoS(g, 0.6, 0.9); g.strokeRect(bx, by, nw, 5); holoFi(g, a < eta ? 0.7 : 1, a < eta ? HOLO_C : HOLO_HI); g.fillRect(bx + 1.2, by + 1.2, (nw - 2.4) * cl(a / eta), 2.6);
    },
    medical(g, W, H, T, P, tier) { // a heart monitor sweeps, the cross pulses on each beat; from tier 2 the HP bar climbs back to half
      const span = 2, sweep = (T % span) / span, base = H * 0.5, amp = H * 0.34, x0 = 4, ww = W - 48;
      const ecg = t => { const f = ((t / 0.8 % 1) + 1) % 1; return f < 0.08 ? Math.sin(f / 0.08 * Math.PI) * 0.12 : f < 0.14 ? 0 : f < 0.17 ? -(f - 0.14) / 0.03 * 0.25 : f < 0.2 ? -0.25 + (f - 0.17) / 0.03 * 1.25 : f < 0.24 ? 1 - (f - 0.2) / 0.04 * 1.35 : f < 0.27 ? -0.35 + (f - 0.24) / 0.03 * 0.35 : f < 0.42 ? 0 : f < 0.54 ? Math.sin((f - 0.42) / 0.12 * Math.PI) * 0.22 : 0; };
      const t0 = Math.floor(T / span) * span;
      holoS(g, 0.12, 0.8); for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x0, H * i / 4); g.lineTo(x0 + ww, H * i / 4); g.stroke(); }
      for (let pass = 0; pass < 2; pass++) { // what was written this sweep, then the rest of the last one, dimmer
        g.beginPath(); let first = true; const xa = pass ? sweep + 0.07 : 0, xb = pass ? 1 : sweep;
        for (let s = xa; s <= xb; s += 0.006) { const tt = (pass ? t0 - span : t0) + s * span, x = x0 + s * ww, y = base - ecg(tt) * amp; first ? g.moveTo(x, y) : g.lineTo(x, y); first = false; }
        holoS(g, pass ? 0.3 : 1, pass ? 1.1 : 1.6, pass ? HOLO_C : HOLO_HI); g.stroke();
      }
      const hx = x0 + sweep * ww, hy = base - ecg(t0 + sweep * span) * amp; holoDot(g, hx, hy, 7, 1);
      const beat = (T / 0.8) % 1, pk = beat > 0.17 && beat < 0.5 ? 1 - (beat - 0.17) / 0.33 : 0, cx = W - 21, cy = 22, s = 11 + pk * 2;
      if (pk > 0) holoDot(g, cx, cy, 20, 0.4 * pk);
      holoFi(g, 0.2 + 0.45 * pk, HOLO_HI); holoS(g, 1, 1.3, HOLO_HI); holoPath(g, [cx - s / 3, cy - s, cx + s / 3, cy - s, cx + s / 3, cy - s / 3, cx + s, cy - s / 3, cx + s, cy + s / 3, cx + s / 3, cy + s / 3, cx + s / 3, cy + s, cx - s / 3, cy + s, cx - s / 3, cy + s / 3, cx - s, cy + s / 3, cx - s, cy - s / 3, cx - s / 3, cy - s / 3], true); g.fill(); g.stroke();
      const hp = tier === 2 ? (T < 0.4 ? 0.5 - 0.28 * sm(T / 0.4) : 0.22 + 0.28 * sm((T - 3.2) / (P - 3.6))) : tier === 3 ? 0.5 : 0.22, bx = W - 40, by = H - 9, bw = 36;
      holoS(g, 0.45, 0.9); g.strokeRect(bx, by, bw, 5); holoFi(g, 0.9, hp >= 0.5 ? HOLO_HI : HOLO_C); g.fillRect(bx + 1.2, by + 1.2, (bw - 2.4) * hp, 2.6); holoFi(g, 0.9, HOLO_HI); g.fillRect(bx + bw / 2, by - 2, 0.9, 9);
      const stims = tier === 3 ? 4 : 3; for (let i = 0; i < stims; i++) { const x = bx + i * 9.5, on = i === 3; holoFi(g, on ? 1 : 0.55, on ? HOLO_HI : HOLO_C); g.fillRect(x, by - 18, 4, 10); g.fillRect(x + 1.5, by - 8, 1, 3); }
      if (tier === 1) { const c4 = T % 4, st = c4 < 3.6 ? 1 - 0.7 * c4 / 3.6 : 0.3 + 0.7 * sm((c4 - 3.6) / 0.4); holoS(g, 0.5, 0.8); g.strokeRect(bx, by - 26, bw, 4); holoFi(g, 0.9, HOLO_HI); g.fillRect(bx + 1, by - 25, (bw - 2) * st, 2); }
    },
    logistics(g, W, H, T, P, tier) { // crates ride the conveyor into a resupply pod; at tier 3 each crate comes doubled
      const y = H - 16, sp = 34, L = 132, v = (L + sp) / P * 2;
      holoS(g, 0.8, 1.2); g.beginPath(); g.moveTo(0, y); g.lineTo(L, y); g.moveTo(0, y + 8); g.lineTo(L, y + 8); g.stroke();
      for (let x = 6; x < L; x += 13) { const a = TAU * (T / P) * 6; holoS(g, 0.45, 0.9); g.beginPath(); g.arc(x, y + 4, 3.2, a, a + 4.2); g.stroke(); }
      g.save(); g.beginPath(); g.rect(0, 0, L, H); g.clip();
      for (let i = -1; i < L / sp + 1; i++) { const x = ((i * sp + T * v) % (L + sp) + L + sp) % (L + sp) - sp;
        for (let j = 0; j < (tier === 3 ? 2 : 1); j++) { const bx = x + j * 3, by = y - 16 - j * 15, c = j ? HOLO_HI : HOLO_C; holoFi(g, 0.22, c); holoS(g, 1, 1.1, c); g.fillRect(bx, by, 16, 15); g.strokeRect(bx, by, 16, 15); holoS(g, 0.55, 0.8, c); g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + 16, by + 15); g.moveTo(bx + 16, by); g.lineTo(bx, by + 15); g.stroke(); } }
      g.restore();
      const px = W - 24, py = y - 4, pulse = 0.5 + 0.5 * Math.sin(T / P * TAU * 8);
      holoDot(g, px, py, 20, 0.15 + 0.15 * pulse, HOLO_C, true);
      holoFi(g, 0.2); holoS(g, 1, 1.2); holoPath(g, [px - 11, py + 16, px - 10, py - 14, px, py - 26, px + 10, py - 14, px + 11, py + 16], true); g.fill(); g.stroke();
      holoS(g, 0.55, 0.9); g.beginPath(); g.moveTo(px - 10, py - 4); g.lineTo(px + 10, py - 4); g.moveTo(px - 10, py + 6); g.lineTo(px + 10, py + 6); g.stroke();
      if (tier !== 3) { const q = (T / P * 2) % 1, R = 10, rx = 16, ry = 15; holoS(g, 0.3, 2.4); g.beginPath(); g.arc(rx, ry, R, 0, TAU); g.stroke();
        holoS(g, 1, 2.4, HOLO_HI); g.beginPath(); g.arc(rx, ry, R, -Math.PI / 2, -Math.PI / 2 + TAU * q); g.stroke();
        holoS(g, 0.4, 1); g.setLineDash([1.5, 2]); g.beginPath(); g.arc(rx, ry, R + 5, -Math.PI / 2, -Math.PI / 2 + TAU * 0.75); g.stroke(); g.setLineDash([]);
        if (tier === 2) { holoFi(g, 1, HOLO_HI); g.fillRect(rx + 18, ry - 5, 4, 10); g.fillRect(rx + 15, ry - 2, 10, 4); } }
      else { g.font = holoF(700, 13); holoFi(g, 1, HOLO_HI); g.fillText('×2', 6, 18); }
    },
    scramblers(g, W, H, T, P, tier) { // the bugs' sight ring round the trooper shrinks with the tier; the radar sweep only half finds them
      const cx = 48, cy = H * 0.5, R = 41, sw = T / P * TAU * 2;
      holoS(g, 0.28, 0.9); for (let i = 1; i <= 3; i++) { g.beginPath(); g.arc(cx, cy, R * i / 3, 0, TAU); g.stroke(); }
      g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
      for (let i = 0; i < 12; i++) { const a = sw - i * 0.055; holoS(g, 0.6 * (1 - i / 12), 1.4); g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke(); }
      const blips = [[0.7, 0.8], [2.1, 0.75], [3.4, 0.9], [4.6, 0.85], [5.5, 0.72]];
      for (const [ba, br] of blips) { const d = ((sw - ba) % TAU + TAU) % TAU, f = Math.max(0, 1 - d / 2.4), j = Math.sin(TAU * T / P * 52 + ba * 9) * 2;
        holoFi(g, 0.12 + 0.6 * f, HOLO_AMB); g.fillRect(cx + Math.cos(ba) * br * R - 2 + j, cy + Math.sin(ba) * br * R - 2, 4, 4); }
      const rr = R * 0.6 * (1 - 0.1 * tier); g.beginPath();
      for (let i = 0; i <= 48; i++) { const a = i / 48 * TAU, n = 1 + 0.07 * Math.sin(a * 7 + T / P * TAU * 4) + 0.05 * Math.sin(a * 13 - T / P * TAU * 6); const x = cx + Math.cos(a) * rr * n, y = cy + Math.sin(a) * rr * n; i ? g.lineTo(x, y) : g.moveTo(x, y); }
      holoS(g, 1, 1.4, HOLO_HI); g.setLineDash([3, 2]); g.stroke(); g.setLineDash([]);
      holoS(g, 0.35, 0.9); g.beginPath(); g.arc(cx, cy, R * 0.6, 0, TAU); g.stroke();
      holoFi(g, 1, HOLO_HI); g.beginPath(); g.arc(cx, cy, 2.6, 0, TAU); g.fill();
      const wx = 104, ww = 72; g.beginPath(); // the jamming: a carrier buried in noise, and the level meters
      for (let i = 0; i <= 48; i++) { const x = wx + i / 48 * ww, nz = Math.sin(i * 12.9898 + Math.floor(T * 12) * 78.233) * 43758.5453, y = 26 + Math.sin(i / 48 * TAU * 2 + T / P * TAU * 8) * 8 + ((nz - Math.floor(nz)) - 0.5) * 9; i ? g.lineTo(x, y) : g.moveTo(x, y); }
      holoS(g, 0.9, 1.2); g.stroke();
      for (let i = 0; i < 6; i++) { const lv = (0.3 + 0.7 * Math.abs(Math.sin(TAU * T / P * (3 + i) + i * 1.7))) * (1 - 0.18 * tier); holoFi(g, 0.65); g.fillRect(wx + i * 12, H - 5 - lv * 34, 9, lv * 34); }
    },
    bridge(g, W, H, T, P, tier) { // the reinforcement clock: a dial runs down from 120/90/60 s and a fresh trooper pip lights
      const secs = [120, 90, 60][tier - 1], cx = 40, cy = H * 0.5, R = 34, q = (T / P) % 1, left = Math.ceil(secs * (1 - q) - 0.001);
      holoS(g, 0.22, 4); g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.stroke();
      holoS(g, 1, 4, HOLO_HI); g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - q)); g.stroke();
      holoS(g, 0.55, 1); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.beginPath(); g.moveTo(cx + Math.cos(a) * (R - 8), cy + Math.sin(a) * (R - 8)); g.lineTo(cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4)); g.stroke(); }
      g.font = holoF(700, 20); g.textAlign = 'center'; g.textBaseline = 'middle'; holoFi(g, 1, HOLO_HI); g.fillText(String(left), cx, cy - 2); g.font = holoF(600, 9); holoFi(g, 0.75); g.fillText('SEC', cx, cy + 13); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      const n = 5, fresh = q > 0.9 || q < 0.05, px = 94, gap = 19, fk = q < 0.05 ? 1 - q / 0.05 : 1;
      for (let i = 0; i < n; i++) { const x = px + i * gap, y = cy + 2, on = i < n - 1 || fresh, nw = i === n - 1 && fresh, al = on ? (nw ? 0.12 + 0.88 * fk : 0.6) : 0.12, c = nw ? HOLO_HI : HOLO_C;
        g.save(); g.translate(x, y); holoFi(g, 0.3 * al + (nw ? 0.3 : 0), c); holoS(g, Math.max(0.3, al), 1.1, c);
        g.beginPath(); g.arc(0, -13, 4.5, 0, TAU); g.fill(); g.stroke(); holoPath(g, [-7, -6.5, 7, -6.5, 5.5, 9, 2, 9, 2, 14, -2, 14, -2, 9, -5.5, 9], true); g.fill(); g.stroke(); g.restore(); }
      if (q > 0.9) holoDot(g, px + (n - 1) * gap, cy - 2, 22 * (1 - (q - 0.9) / 0.1) + 4, .9);
      holoS(g, 0.4, 0.9); g.beginPath(); g.moveTo(px - 10, cy + 22); g.lineTo(W - 4, cy + 22); g.stroke();
    },
  };
  /* the module icon as a hologram: recoloured to the projector's cyan (its light and dark kept), a soft halo, interlaced scan lines.
     The clean recolour (I.sil) feeds the scan band. Baked once per id, size and density */
  function holoIcon(h, S) {
    const id = h.spec.id, k = h.k, key = id + '|' + S + '|' + k; if (h.holoI && h.holoI.key === key) return h.holoI;
    if (h.holoSvgId !== id) { h.holoSvg = getModuleIcon(id, { size: 384 }); h.holoSvgId = id; }
    const img = artImage('hm:' + id, h.holoSvg, null); if (!img) return null;
    const pad = Math.round(S * 0.2), N = Math.ceil((S + pad * 2) * k), o = pad * k, s = S * k;
    const a = off(N, N), ag = a.getContext('2d'), e = off(N, N), eg = e.getContext('2d');
    ag.drawImage(img, o, o, s, s);
    let ok = false;
    try { // the icon's dark ink lines become bright edges, its light fills a thin translucent glass; the edges alone make the back layers
      const im = ag.getImageData(0, 0, N, N), d = im.data, ed = eg.createImageData(N, N), q = ed.data;
      for (let i = 0; i < d.length; i += 4) { const A = d[i + 3]; if (!A) continue;
        const L = (d[i] * 0.3 + d[i + 1] * 0.55 + d[i + 2] * 0.15) / 255, E = L < 0.12 ? 1 : L > 0.4 ? 0 : (0.4 - L) / 0.28, m = Math.min(1, E * 0.8 + L * 0.35);
        d[i] = 70 + 160 * m; d[i + 1] = 196 + 54 * m; d[i + 2] = 255; d[i + 3] = A * Math.min(1, 0.3 + 0.32 * L + 0.75 * E);
        q[i] = d[i]; q[i + 1] = d[i + 1]; q[i + 2] = 255; q[i + 3] = A * E; }
      ag.putImageData(im, 0, 0); eg.putImageData(ed, 0, 0); ok = true;
    } catch (err) { ok = false; }
    if (!ok) { ag.globalCompositeOperation = 'color'; ag.fillStyle = 'rgb(80,205,255)'; ag.fillRect(0, 0, N, N); ag.globalCompositeOperation = 'destination-in'; ag.drawImage(img, o, o, s, s); eg.globalAlpha = 0.5; eg.drawImage(a, 0, 0); }
    const c = off(N, N), cg = c.getContext('2d');
    cg.shadowColor = 'rgba(60,180,255,.9)'; cg.shadowBlur = 10 * k; cg.drawImage(a, 0, 0); cg.shadowBlur = 0; cg.shadowColor = 'rgba(0,0,0,0)'; // baked once, never per frame
    cg.globalCompositeOperation = 'lighter'; cg.globalAlpha = 0.35; cg.drawImage(e, 0, 0); cg.globalAlpha = 1;
    cg.globalCompositeOperation = 'destination-out'; cg.fillStyle = 'rgba(0,0,0,.45)';
    const st = Math.max(2, Math.round(2.4 * k)), lw = Math.max(1, Math.round(0.9 * k)); for (let y = 0; y < N; y += st) cg.fillRect(0, y, N, lw);
    return (h.holoI = { key, c, sil: a, edge: e, N, pad, S, D: N / k });
  }
  /* the floor projector under the hologram: a ringed emitter lens in perspective (baked), its light pool and beam drawn live */
  function holoEmitter(h) { // the floor projector: its light pool on the floor and the ringed lens body, baked
    return holoBake(h, 'emit', 'e', 320, 70, g => {
      const cx = 160, cy = 34;
      g.save(); g.translate(cx, cy); g.scale(1, 0.22); radial(g, 0, 0, 150, [[0, 'rgba(80,200,255,.32)'], [0.4, 'rgba(60,170,240,.1)'], [1, 'rgba(60,170,240,0)']]); g.restore();
      g.save(); g.translate(cx, cy + 6); g.scale(1, 0.2); radial(g, 0, 0, 66, [[0, 'rgba(0,0,0,.6)'], [1, 'rgba(0,0,0,0)']]); g.restore();
      const body = g.createLinearGradient(0, cy - 6, 0, cy + 12); body.addColorStop(0, '#22303c'); body.addColorStop(0.5, '#0d151d'); body.addColorStop(1, '#05080b');
      g.fillStyle = body; g.beginPath(); g.ellipse(cx, cy + 4, 50, 10, 0, 0, Math.PI); g.lineTo(cx - 50, cy - 1); g.ellipse(cx, cy - 1, 50, 10, 0, Math.PI, 0, true); g.closePath(); g.fill();
      const top = g.createLinearGradient(0, cy - 11, 0, cy + 9); top.addColorStop(0, '#2c3b48'); top.addColorStop(1, '#101a23'); g.fillStyle = top; g.beginPath(); g.ellipse(cx, cy - 1, 50, 10, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(160,210,240,.35)'; g.lineWidth = 0.8; g.beginPath(); g.ellipse(cx, cy - 1, 50, 10, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
      for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, c2 = Math.cos(a), s2 = Math.sin(a); g.fillStyle = i % 6 ? 'rgba(0,0,0,.45)' : 'rgba(255,190,90,.7)'; g.fillRect(cx + c2 * 44 - 0.8, cy - 1 + s2 * 8.6 - 0.5, 1.6, 1); }
      g.fillStyle = '#060b10'; g.beginPath(); g.ellipse(cx, cy - 1, 32, 6.4, 0, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(110,220,255,.55)'; g.lineWidth = 0.9; g.beginPath(); g.ellipse(cx, cy - 1, 32, 6.4, 0, 0, TAU); g.stroke();
      g.save(); g.translate(cx, cy - 1); g.scale(1, 0.2); radial(g, 0, 0, 26, [[0, 'rgba(225,250,255,.95)'], [0.35, 'rgba(110,220,255,.7)'], [1, 'rgba(60,170,255,0)']]); g.restore();
      g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(cx - 50, cy + 4, 0.7, 10); g.fillRect(cx + 49.3, cy + 4, 0.7, 10);
    });
  }
  /* the projector's light and the fixed wireframe, baked (painted 'lighter', laid on 'lighter'): the beam with its rays, the ring at the
     hologram's foot, the tilted orbit, the equator and the tick crown. Box: x from cx - 170, y from top */
  function holoFrame(h, S, cy, ey, top) {
    return holoBake(h, 'frame', 'f' + S + '|' + cy, 340, ey + 4 - top, g => {
      g.translate(170, -top); const cx = 0, footY = cy + S * 0.5 + 4, ry = footY + 2;
      const gr = g.createLinearGradient(0, ey, 0, cy - S * 0.55); gr.addColorStop(0, 'rgba(90,210,255,.3)'); gr.addColorStop(0.55, 'rgba(90,210,255,.07)'); gr.addColorStop(1, 'rgba(90,210,255,0)');
      g.fillStyle = gr; holoPath(g, [cx - 28, ey - 1, cx + 28, ey - 1, cx + S * 0.62, cy - S * 0.55, cx - S * 0.62, cy - S * 0.55], true); g.fill();
      for (let i = 0; i < 9; i++) { const f = (i + 0.5) / 9 - 0.5, al = 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(i * 1.9)); g.strokeStyle = `rgba(150,230,255,${al})`; g.lineWidth = 0.7;
        g.beginPath(); g.moveTo(cx + f * 52, ey - 1); g.lineTo(cx + f * S * 1.15, footY - 10); g.stroke(); }
      holoS(g, 0.55, 1); g.beginPath(); g.ellipse(cx, ry, S * 0.56, 7, 0, 0, TAU); g.stroke();
      holoS(g, 0.08, 2.4); g.beginPath(); g.ellipse(cx, ry, S * 0.66, 8.6, 0, 0, TAU); g.stroke();
      const Ro = S * 0.74;
      g.save(); g.translate(cx, cy + 4); g.rotate(-0.16);
      holoS(g, 0.12, 1); g.beginPath(); g.ellipse(0, 0, Ro, Ro * 0.24, 0, Math.PI, TAU); g.stroke();
      holoS(g, 0.32, 1); g.beginPath(); g.ellipse(0, 0, Ro, Ro * 0.24, 0, 0, Math.PI); g.stroke();
      g.restore();
      const Rm = S * 0.66;
      holoS(g, 0.1, 0.8); g.beginPath(); g.ellipse(cx, cy, Rm, Rm * 0.18, 0, 0, TAU); g.stroke();
      for (let i = 0; i < 48; i++) { const a = i / 48 * TAU, r0 = Rm + 3, r1 = r0 + (i % 12 ? 2.5 : 6); holoS(g, i % 12 ? 0.16 : 0.45, 0.8); g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke(); }
    });
  }
  /* Ship module diagnostic: the module's icon as a turning, flickering hologram over a floor projector, gimbal rings round it,
     a readout plate (ship, module, tier pips, status, what the tier does) and a schematic of what the module does */
  SC.holo = (g, h, t, u) => {
    const w = h.w, P = h.sc.P, T = u * P, cx = w * 0.5, cy = 94, sc = h.k / (h.dpr || 1), compact = sc < 0.8 || w < 470;
    const I = holoInfo(h), S = compact ? 98 : 112;
    const side = compact ? 18 : 22, pw = Math.min(compact ? 168 : 196, (w - S * 1.35) / 2 - side), py = compact ? 22 : 26;
    // the projector: floor pool and emitter, then its beam and the fixed wireframe (baked), flickering a little
    const ex = cx, ey = GY + 14, footY = cy + S * 0.5 + 4, ry = footY + 2, top = Math.floor(cy - S * 0.78);
    holoBlit(g, h, holoEmitter(h), ex - 160, ey - 34);
    const fl = 0.9 + 0.1 * Math.sin(TAU * u * 29) * Math.sin(TAU * u * 11);
    g.save(); g.globalCompositeOperation = 'lighter';
    holoBlit(g, h, holoFrame(h, S, cy, ey, top), cx - 170, top, fl);
    for (let i = 0; i < 14; i++) { const r = rng(i * 131 + 7), x0 = ex + (r() - 0.5) * 50, p = (u * (1 + (i % 2)) + r()) % 1, y = ey - p * (ey - (cy - S * 0.4)), spread = 1 + p * 1.2;
      holoFi(g, 0.7 * Math.sin(p * Math.PI), HOLO_HI); g.fillRect(cx + (x0 - cx) * spread, y, 1.1, 1.1); }
    // live wireframe: dashes running round the foot ring, three nodes on the orbit, a meridian ring that turns once per loop
    holoS(g, 0.3, 2.4); g.beginPath();
    for (let i = 0; i < 16; i++) { const a0 = i / 16 * TAU + u * TAU, a1 = a0 + TAU / 16 * 0.42; g.moveTo(cx + Math.cos(a0) * S * 0.66, ry + Math.sin(a0) * 8.6); g.ellipse(cx, ry, S * 0.66, 8.6, 0, a0, a1); }
    g.stroke();
    { const Ro = S * 0.74, c0 = Math.cos(-0.16), s0 = Math.sin(-0.16);
      for (let i = 0; i < 3; i++) { const a = TAU * (u * 2 + i / 3), x = Math.cos(a) * Ro, y = Math.sin(a) * Ro * 0.24, fr = Math.sin(a) > 0 ? 1 : 0.35; holoDot(g, cx + x * c0 - y * s0, cy + 4 + x * s0 + y * c0, 4.5, 0.9 * fr); } }
    { const Rm = S * 0.66, rx = Rm * Math.abs(Math.cos(TAU * u)); holoS(g, 0.13, 0.8); g.beginPath(); g.ellipse(cx, cy, Math.max(0.5, rx), Rm, 0, 0, TAU); g.stroke(); }
    // the hologram: a depth stack that sways (parallax), flicker, rare glitch slices, a scan band twice a loop; all blits on whole pixels
    const H = holoIcon(h, S);
    if (H) {
      const yaw = 0.38 * Math.sin(TAU * u), sn = Math.sin(yaw), bob = 2.4 * Math.sin(TAU * u * 2), D = H.D, hy = cy + bob;
      const slot = Math.floor(T * 9), glitch = rng(hash('g' + slot + I.id))() < 0.07, gs = rng(slot * 7 + 3);
      const flick = (0.86 + 0.14 * Math.sin(TAU * u * 41) * Math.sin(TAU * u * 17)) * (glitch ? 0.75 : 1);
      for (let i = 3; i >= 1; i--) { const d = i * 3.6; holoBlit(g, h, H.edge, cx - sn * d * 1.5 - D / 2, hy - d * 0.22 - D / 2, (0.36 - i * 0.08) * flick); }
      const fx = cx + sn * 2 - D / 2, fy = hy - D / 2;
      if (!glitch) holoBlit(g, h, H.c, fx, fy, flick);
      else { const m = g.getTransform(), k = h.k, n = 5; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = flick;
        for (let j = 0; j < n; j++) { const sy = Math.round(j / n * H.N), sh = Math.round((j + 1) / n * H.N) - sy, dx = gs() < 0.6 ? (gs() - 0.5) * 10 : 0;
          g.drawImage(H.c, 0, sy, H.N, sh, Math.round((fx + dx) * k + m.e), Math.round(fy * k + m.f) + sy, H.N, sh); }
        g.restore(); }
      const p = (u * 2) % 1, by = -S / 2 - 6 + p * (S + 12), bh = 7, ba = Math.sin(p * Math.PI), k = h.k;
      const sy0 = Math.max(0, Math.round((by + D / 2) * k)), sy1 = Math.min(H.N, Math.round((by + bh + D / 2) * k));
      if (sy1 > sy0 + 1) { const m = g.getTransform(); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.85 * ba; g.drawImage(H.sil, 0, sy0, H.N, sy1 - sy0, Math.round(fx * k + m.e), Math.round(fy * k + m.f) + sy0, H.N, sy1 - sy0); g.restore(); }
      holoFi(g, 0.6 * ba, HOLO_HI); g.fillRect(cx - S * 0.62, hy + by + bh * 0.5, S * 1.24, 0.8);
    }
    g.restore();
    // readouts: the plate on the left, the schematic on the right
    const R = holoReadout(h, I, pw, compact);
    holoPut(g, h, R.c, side, py);
    const pulse = 0.5 + 0.5 * Math.sin(TAU * u * 4);
    g.save(); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) { const Pp = R.pips, x = side + Pp.x + i * (Pp.w + 3), y = py + Pp.y, on = i < I.tier, mine = i < I.own;
      if (!on) continue; const rgb = mine ? HOLO_C : HOLO_AMB, a = mine ? 0.9 : 0.55 + 0.4 * pulse;
      holoFi(g, a, rgb); holoPath(g, [x + 3, y + 1.2, x + Pp.w - 1, y + 1.2, x + Pp.w - 2.6, y + Pp.hh - 1.2, x + 1.4, y + Pp.hh - 1.2], true); g.fill(); }
    holoDot(g, side + R.stat.x, py + R.stat.y, 5, 0.55 + 0.45 * pulse, R.stCol, true);
    holoFi(g, 1, R.stCol); g.beginPath(); g.arc(side + R.stat.x, py + R.stat.y, 1.8, 0, TAU); g.fill();
    g.restore();
    const sw = pw, sx = w - side - sw, sh = R.ph, Sp = holoSchemPlate(h, I, sw, sh, compact);
    holoPut(g, h, Sp.c, sx, py);
    const fn = HOLO_SCH[I.id];
    if (fn) { const q = Math.min(Sp.iw / 180, Sp.ih / 90);
      g.save(); g.translate(sx + Sp.ix, py + Sp.iy); g.beginPath(); g.rect(-2, -2, Sp.iw + 4, Sp.ih + 4); g.clip(); g.translate((Sp.iw - 180 * q) / 2, (Sp.ih - 90 * q) / 2); g.scale(q, q);
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
      try { fn(g, 180, 90, T, P, I.tier); } catch (e) { if (window.__auDebug) console.warn(e); }
      g.restore(); }
    // a scan tick running down both plates
    g.save(); g.globalCompositeOperation = 'lighter'; const sp = (u * 3) % 1; holoFi(g, 0.22 * Math.sin(sp * Math.PI)); g.fillRect(side + 1, py + 1 + sp * (R.ph - 2), pw - 2, 1); g.fillRect(sx + 1, py + 1 + sp * (sh - 2), sw - 2, 1); g.restore();
  };
  SC.holo.meta = () => ({ pal: 'holo', P: 8, hero: 0.36 });
  /* ---- the armory stand: the weapon render floats over a lit display plinth; guns fire a short beat now and then ---- */
  const STUDIO_THROW = { frag: 1, contact: 1, firebrand: 1, stunnade: 1, smokecan: 1 }, STUDIO_MELEE = { knife: 1, fists: 1 };
  const stuWpn = id => (typeof WEAPONS !== 'undefined' && WEAPONS[id]) || null;
  function studioKind(id) { // throw / melee (no firing), else how the gun fires
    if (STUDIO_THROW[id] || (typeof THROWABLES !== 'undefined' && THROWABLES[id])) return 'throw';
    const d = stuWpn(id) || {};
    if (STUDIO_MELEE[id] || (!stuWpn(id) && typeof MELEE !== 'undefined' && MELEE[id])) return 'melee';
    if (d.flame || id === 'flame') return 'flame';
    if (id === 'beam' || d.w2 === 'beam') return 'beam';
    if (d.arc || id === 'arc') return 'arc';
    if (id === 'rail' || id === 'ccannon' || d.w2 === 'charge') return 'charge';
    if (d.backblast || id === 'rocket' || id === 'tube' || id === 'kestrel' || d.lock) return 'launch';
    if (id === 'gl' || id === 'acannon' || d.blast) return 'shell';
    return 'gun';
  }
  const STU_TF = 3.3; // when the firing beat starts in the loop
  function studioShots(id, kind) { // seconds after STU_TF at which rounds leave the muzzle
    const d = stuWpn(id) || {}, r = d.rate || 0.2, out = [];
    let n = 1, gap = 0.3;
    if (kind === 'gun') { n = r < 0.09 ? 6 : r < 0.13 ? 4 : r < 0.3 ? 3 : 2; gap = Math.max(0.065, Math.min(0.45, r)); }
    else if (kind === 'shell') { n = id === 'acannon' ? 3 : 2; gap = id === 'acannon' ? 0.26 : 0.45; }
    else if (kind === 'arc') { n = 2; gap = 0.5; }
    else if (kind === 'charge') return [0.75];
    else if (kind === 'flame' || kind === 'beam') return [0];
    for (let i = 0; i < n; i++) out.push(i * gap);
    return out;
  }
  function studioName(id) {
    const d = stuWpn(id) || (typeof THROWABLES !== 'undefined' && THROWABLES[id]) || (typeof MELEE !== 'undefined' && MELEE[id]) || {};
    const cat = typeof PRIMARIES !== 'undefined' && PRIMARIES.includes(id) ? 'PRIMARY' : typeof SIDEARMS !== 'undefined' && SIDEARMS.includes(id) ? 'SIDEARM'
      : studioKind(id) === 'throw' ? 'THROWABLE' : STUDIO_MELEE[id] || (typeof MELEE !== 'undefined' && MELEE[id]) ? 'MELEE' : 'SUPPORT';
    return { name: String(d.name || id).toUpperCase(), cat };
  }
  /* the card render (level, muzzle right), its pixel bounds, muzzle and back end, read once from its pixels */
  function studioArt(h) {
    const id = h.spec.id, att = Array.isArray(h.spec.att) ? h.spec.att : [], ak = id + ':' + att.join(',');
    if (h.stuSvgK !== ak) { h.stuSvg = getWeaponRender(id, { size: 'card', att }); h.stuSvgK = ak; }
    const img = artImage('sw:' + ak, h.stuSvg, null); if (!img) return null;
    if (h.stuM && h.stuM.img === img) return h.stuM;
    const iw = img.naturalWidth || img.width || 840, ih = img.naturalHeight || img.height || 460, c = off(iw, ih), cg = c.getContext('2d');
    cg.drawImage(img, 0, 0, iw, ih);
    let d = null; try { d = cg.getImageData(0, 0, iw, ih).data; } catch (e) { d = null; }
    let x0 = iw, y0 = ih, x1 = 0, y1 = 0;
    if (d) for (let y = 0; y < ih; y += 2) for (let x = 0; x < iw; x += 2) if (d[(y * iw + x) * 4 + 3] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 <= x0) { x0 = iw * 0.05; x1 = iw * 0.95; y0 = ih * 0.12; y1 = ih * 0.88; d = null; }
    const end = (xa, xb) => { let ya = ih, yb = 0; if (d) for (let x = Math.round(xa); x <= xb; x += 1) for (let y = y0; y <= y1; y += 1) if (d[(y * iw + x) * 4 + 3] > 140) { if (y < ya) ya = y; if (y > yb) yb = y; } return yb >= ya ? (ya + yb) / 2 : (y0 + y1) / 2; };
    const span = x1 - x0, mz = [x1 + 2, end(x1 - span * 0.02, x1)], bk = [x0, end(x0, x0 + span * 0.02)];
    return (h.stuM = { img, iw, ih, bb: [x0, y0, x1 + 2, y1 + 2], mz, bk });
  }
  /* the render cropped and scaled once to its drawn size, a white silhouette of it (light sweep, flashes, rim) and its reflection */
  function studioSpr(h, M, s) {
    const k = h.k, key = M.img.src.length + '|' + s.toFixed(3) + '|' + k + '|' + h.stuSvgK; if (h.stuS && h.stuS.key === key) return h.stuS;
    const [x0, y0, x1, y1] = M.bb, bw = (x1 - x0) * s, bh = (y1 - y0) * s, p = 3, W = Math.ceil((bw + p * 2) * k), H = Math.ceil((bh + p * 2) * k);
    const c = off(W, H), cg = c.getContext('2d'); cg.drawImage(M.img, x0, y0, x1 - x0, y1 - y0, p * k, p * k, bw * k, bh * k);
    const sil = off(W, H), sg = sil.getContext('2d'); sg.drawImage(c, 0, 0); sg.globalCompositeOperation = 'source-in'; sg.fillStyle = '#fff'; sg.fillRect(0, 0, W, H);
    cg.globalCompositeOperation = 'destination-over'; cg.globalAlpha = 0.2; cg.drawImage(sil, 0, -Math.max(1, Math.round(0.9 * k))); cg.globalAlpha = 1; cg.globalCompositeOperation = 'source-over'; // a cool rim from the top light
    const rh = Math.ceil(H * 0.5), rf = off(W, rh), rg = rf.getContext('2d'); // flipped, squashed to half, fading out
    rg.save(); rg.translate(0, rh); rg.scale(1, -0.5); rg.drawImage(c, 0, 0); rg.restore();
    rg.globalCompositeOperation = 'destination-in'; const fd = rg.createLinearGradient(0, 0, 0, rh); fd.addColorStop(0, 'rgba(0,0,0,.55)'); fd.addColorStop(0.5, 'rgba(0,0,0,.12)'); fd.addColorStop(1, 'rgba(0,0,0,0)'); rg.fillStyle = fd; rg.fillRect(0, 0, W, rh);
    return (h.stuS = { key, c, sil, rf, W, H, p, bw, bh, dw: W / k, dh: H / k, rh: rh / k, lc: null });
  }
  /* the plinth (top glass, lit lip, front face with a light strip and the name plate, its soft reflection on the floor) and the lamp cone */
  function studioPlinth(g, w, pw, PT, info, compact) {
    {
      const cx = w / 2, x0 = cx - pw / 2, x1 = cx + pw / 2, ins = 14, back = PT - 10, front = PT + 5, bot = PT + 26;
      // the floor reflection of the front face, then a dark contact shadow
      let gr = g.createLinearGradient(0, bot, 0, bot + 22); gr.addColorStop(0, 'rgba(120,150,190,.12)'); gr.addColorStop(1, 'rgba(120,150,190,0)'); g.fillStyle = gr; g.fillRect(x0 + 2, bot, pw - 4, 22);
      gr = g.createLinearGradient(0, bot, 0, bot + 14); gr.addColorStop(0, 'rgba(190,225,255,.16)'); gr.addColorStop(1, 'rgba(190,225,255,0)'); g.fillStyle = gr; g.fillRect(x0 + 10, bot + 3, pw - 20, 7);
      g.save(); g.translate(cx, bot); g.scale(1, 0.09); radial(g, 0, 0, pw * 0.62, [[0, 'rgba(0,0,0,.75)'], [0.7, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,0)']]); g.restore();
      // front face
      gr = g.createLinearGradient(0, front, 0, bot); gr.addColorStop(0, '#1c242d'); gr.addColorStop(0.25, '#121820'); gr.addColorStop(1, '#06080b'); g.fillStyle = gr; g.fillRect(x0, front, pw, bot - front);
      gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(0.2, 'rgba(0,0,0,0)'); gr.addColorStop(0.8, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = gr; g.fillRect(x0, front, pw, bot - front);
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x0, bot - 2.5, pw, 2.5);
      // the light strip and its glow, amber ticks at its ends
      const sy = front + 6;
      g.save(); g.globalCompositeOperation = 'lighter';
      gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, 'rgba(150,205,255,0)'); gr.addColorStop(0.12, 'rgba(150,205,255,.75)'); gr.addColorStop(0.88, 'rgba(150,205,255,.75)'); gr.addColorStop(1, 'rgba(150,205,255,0)');
      g.fillStyle = gr; g.fillRect(x0 + 8, sy, pw - 16, 1.1);
      gr = g.createLinearGradient(0, sy - 4, 0, sy + 6); gr.addColorStop(0, 'rgba(110,180,255,0)'); gr.addColorStop(0.5, 'rgba(110,180,255,.16)'); gr.addColorStop(1, 'rgba(110,180,255,0)'); g.fillStyle = gr; g.fillRect(x0 + 8, sy - 4, pw - 16, 10);
      g.restore();
      g.fillStyle = 'rgba(245,184,46,.85)'; for (const sx of [x0 + 7, x1 - 13]) for (let i = 0; i < 3; i++) g.fillRect(sx + i * 2.2, front + 12, 1.2, 5);
      if (pw > 150 && !compact) { g.textBaseline = 'alphabetic'; g.textAlign = 'center'; g.font = holoF(700, 8.5); g.fillStyle = 'rgba(205,218,232,.62)'; g.fillText(info.name, cx, bot - 5.5);
        if (pw > 300) { g.font = holoF(600, 7.5); g.fillStyle = 'rgba(205,218,232,.32)'; g.textAlign = 'left'; g.fillText(info.cat, x0 + 22, bot - 5.5); g.textAlign = 'right'; g.fillText('SDV UNBROKEN OATH  ARMORY', x1 - 22, bot - 5.5); }
        g.textAlign = 'left'; }
      // the lit lip and the glass top in perspective
      gr = g.createLinearGradient(0, back, 0, front); gr.addColorStop(0, '#0d1218'); gr.addColorStop(0.55, '#141b23'); gr.addColorStop(1, '#1d2731'); g.fillStyle = gr;
      holoPath(g, [x0 + ins, back, x1 - ins, back, x1, front, x0, front], true); g.fill();
      g.save(); g.clip(); g.globalCompositeOperation = 'lighter';
      gr = g.createLinearGradient(0, back, 0, back + 5); gr.addColorStop(0, 'rgba(170,200,235,.16)'); gr.addColorStop(1, 'rgba(170,200,235,0)'); g.fillStyle = gr; g.fillRect(x0, back, pw, 5);
      g.restore();
      g.fillStyle = 'rgba(205,228,255,.5)'; g.fillRect(x0, front - 0.3, pw, 1.1);
      g.strokeStyle = 'rgba(205,228,255,.14)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x0 + ins, back + 0.4); g.lineTo(x1 - ins, back + 0.4); g.stroke();
      g.strokeStyle = 'rgba(205,228,255,.2)'; g.beginPath(); g.moveTo(x0 + 0.4, front); g.lineTo(x0 + ins + 0.4, back); g.moveTo(x1 - 0.4, front); g.lineTo(x1 - ins - 0.4, back); g.stroke();
    }
  }
  function studioCone(g, w, pw, PT) { // the spotlight: a soft cone and the pool it throws on the plinth (painted additive)
    {
      const cx = w / 2, top = 4, bw = Math.max(pw * 0.6, 150);
      let gr = g.createLinearGradient(0, top, 0, PT + 4); gr.addColorStop(0, 'rgba(205,225,255,.2)'); gr.addColorStop(0.5, 'rgba(205,225,255,.075)'); gr.addColorStop(1, 'rgba(205,225,255,.03)');
      g.fillStyle = gr; holoPath(g, [cx - 14, top, cx + 14, top, cx + bw, PT + 4, cx - bw, PT + 4], true); g.fill();
      gr = g.createLinearGradient(0, top, 0, PT); gr.addColorStop(0, 'rgba(225,238,255,.14)'); gr.addColorStop(1, 'rgba(225,238,255,0)'); g.fillStyle = gr; holoPath(g, [cx - 7, top, cx + 7, top, cx + bw * 0.45, PT, cx - bw * 0.45, PT], true); g.fill();
      g.save(); g.translate(cx, PT - 1); g.scale(1, 0.12); radial(g, 0, 0, bw * 1.05, [[0, 'rgba(210,228,255,.38)'], [0.5, 'rgba(190,215,255,.12)'], [1, 'rgba(190,215,255,0)']]); g.restore();
      g.save(); g.translate(cx, GY + 30); g.scale(1, 0.14); radial(g, 0, 0, bw * 1.3, [[0, 'rgba(170,200,240,.14)'], [1, 'rgba(170,200,240,0)']]); g.restore();
      radial(g, cx, top, 26, [[0, 'rgba(235,245,255,.7)'], [0.3, 'rgba(200,225,255,.25)'], [1, 'rgba(200,225,255,0)']]);
    }
  }
  /* the stand's static layer, baked once: the bay dimmed round it, the spotlight, the plinth, the lamp and the weapon's soft shadow on the glass.
     Light is painted 'lighter' into the layer and the layer is laid over the room, which on a dark room is all but the same as adding it */
  function studioStage(h, pw, PT, info, bw, compact) {
    const w = h.w;
    return holoBake(h, 'stage', 's' + pw + '|' + Math.round(bw) + info.name + holoFonts() + compact, w, BH, g => {
      const cx = w / 2;
      g.save(); g.translate(cx, PT - 70); g.scale(1, 0.55); radial(g, 0, 0, Math.max(pw * 0.62, 190), [[0, 'rgba(2,3,5,.62)'], [0.6, 'rgba(2,3,5,.4)'], [1, 'rgba(2,3,5,0)']]); g.restore();
      g.save(); g.globalCompositeOperation = 'lighter'; studioCone(g, w, pw, PT); g.restore();
      studioPlinth(g, w, pw, PT, info, compact);
      g.save(); g.translate(cx, PT - 1); g.scale(1, 0.1); radial(g, 0, 0, bw * 0.55, [[0, 'rgba(0,0,0,.55)'], [1, 'rgba(0,0,0,0)']]); g.restore();
      studioLamp(g, cx);
    });
  }
  function studioLamp(g, cx) { // the lamp housing at the top of the frame (opaque, drawn over the cone)
    const gr = g.createLinearGradient(0, -2, 0, 7); gr.addColorStop(0, '#2a323c'); gr.addColorStop(1, '#0b0f14');
    g.fillStyle = gr; holoPath(g, [cx - 22, -2, cx + 22, -2, cx + 17, 5, cx - 17, 5], true); g.fill();
    g.fillStyle = 'rgba(240,248,255,.95)'; g.fillRect(cx - 14, 4.4, 28, 1.3);
    g.fillStyle = 'rgba(245,184,46,.8)'; g.fillRect(cx - 20, 0.5, 2, 1.4);
  }
  const STU_DOT = off(16, 16); { const g = STU_DOT.getContext('2d'), gr = g.createRadialGradient(8, 8, 0, 8, 8, 8); gr.addColorStop(0, 'rgba(235,244,255,1)'); gr.addColorStop(0.35, 'rgba(210,228,255,.45)'); gr.addColorStop(1, 'rgba(210,228,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 16, 16); }
  /* light on the metal: fill(lg, sprite px per unit) paints into a scratch canvas, which is masked by the silhouette and added on top */
  function studioLit(g, h, S, a, fill) {
    if (a <= 0.01) return;
    const W2 = Math.ceil(S.W / 2), H2 = Math.ceil(S.H / 2); // half resolution: soft light needs no more
    let c = S.lc; if (!c || c.width !== W2 || c.height !== H2) c = S.lc = off(W2, H2);
    const lg = c.getContext('2d'); lg.globalCompositeOperation = 'source-over'; lg.clearRect(0, 0, W2, H2); lg.save(); lg.scale(W2 / S.W, H2 / S.H); fill(lg, S.W / S.dw);
    lg.globalCompositeOperation = 'destination-in'; lg.drawImage(S.sil, 0, 0); lg.restore();
    g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.drawImage(c, -S.dw / 2, -S.dh / 2, S.dw, S.dh); g.restore();
  }
  function studioFlash(g, x, y, ang, s, k, seed, rgb) { // a muzzle flash: glow, a forward cone, side spikes and a white core
    if (k <= 0.01) return;
    const r = rng(seed), L = (22 + r() * 12) * s, c = Math.cos(ang), n = Math.sin(ang);
    g.save(); g.globalCompositeOperation = 'lighter';
    holoDot(g, x, y, 22 * s * (0.7 + 0.3 * k), 0.9 * k, rgb);
    g.translate(x, y); g.rotate(ang);
    const gr = g.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, `rgba(255,250,232,${k})`); gr.addColorStop(0.35, `rgba(${rgb},${0.8 * k})`); gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr; holoPath(g, [0, -3.2 * s, L * 0.3, -2.4 * s * (0.8 + r() * 0.5), L, 0, L * 0.3, 2.4 * s * (0.8 + r() * 0.5), 0, 3.2 * s], true); g.fill();
    for (const sd of [-1, 1]) { const a2 = sd * (0.75 + r() * 0.35), l2 = (7 + r() * 6) * s; g.fillStyle = `rgba(${rgb},${0.7 * k})`; g.beginPath(); g.moveTo(0, -1 * s); g.lineTo(Math.cos(a2) * l2, Math.sin(a2) * l2); g.lineTo(0, 1 * s); g.fill(); }
    holoDot(g, 1, 0, 5 * s, k, '255,240,210');
    g.restore();
  }
  /* Weapon stand: the render floats over a lit display plinth (glass top with its reflection, a light strip, the name plate) under a spotlight
     with dust in it; it bobs and rocks a little, a light sweep crosses the metal once a loop, and guns fire a short beat with a kick */
  SC.studio = (g, h, t, u) => {
    const w = h.w, P = h.sc.P, T = u * P, cx = w / 2, id = h.spec.id, kind = h.stuKindId === id ? h.stuKind : (h.stuKindId = id, h.stuKind = studioKind(id));
    const PT = 172, info = studioName(id), M = studioArt(h);
    const thr = kind === 'throw', mel = kind === 'melee', gun = !thr && !mel;
    let s = 1, bw = 160, bh = 80;
    if (M) { const iw = M.bb[2] - M.bb[0], ih = M.bb[3] - M.bb[1], mw = thr ? 160 : mel ? Math.min(w * 0.7, 440) : kind === 'flame' || kind === 'beam' || kind === 'arc' || kind === 'charge' ? Math.min(w * 0.74, 470) : Math.min(w * 0.82, 520), mh = thr ? 128 : mel ? 118 : 138;
      s = Math.min(mw / iw, mh / ih); bw = iw * s; bh = ih * s; }
    const pw = Math.round(Math.min(w * 0.88, Math.max(210, bw + 90)));
    const compact = h.k / (h.dpr || 1) < 0.8 || w < 470;
    holoPut(g, h, studioStage(h, pw, PT, info, bw, compact), 0, 0);
    // the weapon's pose: a slow bob, plus the kick of each shot
    const shots = gun ? (h.stuShId === id ? h.stuSh : (h.stuShId = id, h.stuSh = studioShots(id, kind))) : [];
    const kickK = kind === 'launch' ? 6 : kind === 'charge' ? 5 : kind === 'shell' ? 3.6 : id === 'shotgun' ? 4.5 : kind === 'gun' ? 2.4 : kind === 'arc' ? 1.6 : 0.8;
    let kick = 0, lastShot = -9, flash = 0, flashI = -1;
    for (let i = 0; i < shots.length; i++) { const a = T - STU_TF - shots[i]; if (a >= 0) { kick = Math.max(kick, Math.exp(-a * 16) * (a < 0.03 ? a / 0.03 : 1)); if (a < 0.07) { flash = 1 - a / 0.07; flashI = i; } lastShot = Math.max(lastShot, STU_TF + shots[i]); } }
    if ((kind === 'flame' || kind === 'beam') && T > STU_TF && T < STU_TF + (kind === 'flame' ? 1 : 1.1)) kick = 0.35 + 0.25 * Math.sin(T * 90) * Math.sin(T * 37);
    /* the bob is blitted on whole device pixels while the weapon is still (a turned or scaled draw of a sprite this size costs ten times
       more on a CPU canvas); the recoil kick and the throwables' slow rock use the full transform */
    const still = !thr && kick < 0.004, bob = Math.sin(TAU * u) * 2.6 + (thr ? Math.sin(TAU * u * 2) * 0.8 : 0), rock = thr ? 0.09 * Math.sin(TAU * u) : -kick * Math.min(0.035, 0.008 * kickK);
    const wx = still ? Math.round(cx * h.k) / h.k : cx - kick * kickK, wy0 = PT - 8 - bh / 2 + bob, wy = still ? Math.round(wy0 * h.k) / h.k : wy0;
    const pvx = -bw * 0.18, pvy = bh * 0.15; // the grip: the gun turns about it as it kicks
    const toW = (lx, ly) => { const ax = lx - pvx, ay = ly - pvy, c = Math.cos(rock), n = Math.sin(rock); return [wx + pvx + ax * c - ay * n, wy + pvy + ax * n + ay * c]; };
    // shadow and the reflection on the glass top
    if (!M) { SC.loading(g, h, t); return; }
    const S = studioSpr(h, M, s);
    g.save(); g.beginPath(); holoPath(g, [cx - pw / 2 + 14, PT - 10, cx + pw / 2 - 14, PT - 10, cx + pw / 2, PT + 5, cx - pw / 2, PT + 5], true); g.clip();
    const ry = PT - 7 + (PT - 8 - (wy0 + bh / 2)) * 0.5; if (still) holoBlit(g, h, S.rf, wx - S.dw / 2, ry, 0.5); else { g.globalAlpha = 0.5; g.drawImage(S.rf, wx - S.dw / 2, ry, S.dw, S.rh); } g.restore();
    // the gun itself, a cool rim from the top light, the light sweep and the flash on the metal
    if (still) holoBlit(g, h, S.c, wx - S.dw / 2, wy - S.dh / 2);
    g.save(); g.translate(wx + pvx, wy + pvy); g.rotate(rock); g.translate(-pvx, -pvy);
    if (!still) g.drawImage(S.c, -S.dw / 2, -S.dh / 2, S.dw, S.dh);
    const sw = (T - 0.5) / 1.5;
    if (sw > 0 && sw < 1) studioLit(g, h, S, Math.sin(sw * Math.PI) * 0.75, (lg, q) => { const X = (-0.25 + sw * 1.5) * S.W, Wd = S.W * 0.12, gr = lg.createLinearGradient(X - Wd, 0, X + Wd + S.H * 0.35, S.H);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.42, 'rgba(225,238,255,.25)'); gr.addColorStop(0.5, 'rgba(255,255,255,.7)'); gr.addColorStop(0.58, 'rgba(225,238,255,.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); lg.fillStyle = gr; lg.fillRect(0, 0, S.W, S.H); });
    const mzL = [(M.mz[0] - M.bb[0]) * s - bw / 2, (M.mz[1] - M.bb[1]) * s - bh / 2], bkL = [(M.bk[0] - M.bb[0]) * s - bw / 2, (M.bk[1] - M.bb[1]) * s - bh / 2];
    const fcol = kind === 'charge' ? '150,225,255' : kind === 'arc' ? '160,210,255' : kind === 'beam' ? '255,120,70' : '255,190,100';
    let glow = flash;
    if (kind === 'flame' && T > STU_TF && T < STU_TF + 1.05) glow = 0.55 + 0.2 * Math.sin(T * 63);
    if (kind === 'beam' && T > STU_TF && T < STU_TF + 1.1) glow = 0.5 + 0.15 * Math.sin(T * 71);
    if (kind === 'charge') { const c0 = T - STU_TF; if (c0 > 0 && c0 < 0.75) glow = Math.max(glow, 0.6 * c0 / 0.75); }
    if (glow > 0.02) studioLit(g, h, S, glow * 0.7, (lg, q) => { const mx = (mzL[0] + S.dw / 2) * q, my = (mzL[1] + S.dh / 2) * q, gr = lg.createRadialGradient(mx, my, 0, mx, my, S.W * 0.6);
      gr.addColorStop(0, `rgba(${fcol},.9)`); gr.addColorStop(0.3, `rgba(${fcol},.3)`); gr.addColorStop(1, `rgba(${fcol},0)`); lg.fillStyle = gr; lg.fillRect(0, 0, S.W, S.H); });
    g.restore();
    // the firing beat, in world space at the moving muzzle
    if (gun) {
      const [mx, my] = toW(mzL[0], mzL[1]), ang = rock, d = stuWpn(id) || {}, big = kind === 'launch' ? 1.7 : kind === 'shell' ? 1.35 : kind === 'charge' ? 1.5 : id === 'shotgun' || id === 'revolver' ? 1.45 : kind === 'gun' && (d.heavy || id === 'mg') ? 1.4 : 1.25;
      if (kind === 'gun' || kind === 'shell' || kind === 'launch' || kind === 'charge') {
        if (flashI >= 0) studioFlash(g, mx, my, ang, big, flash, hash(id) + flashI * 17, kind === 'charge' ? '140,220,255' : '255,186,90');
        for (let i = 0; i < shots.length; i++) { const a = T - STU_TF - shots[i]; if (a < 0 || a > 2.4) continue; // smoke curling off the muzzle
          for (let j = 0; j < 2; j++) smokePuff(g, mx + 4 + a * (16 + j * 10), my - a * (14 + j * 8) - j * 2, 3 + a * (8 + j * 3), 0.16 * (1 - a / 2.4) * cl(a / 0.08) * (kind === 'gun' ? 0.8 : 1.4), '170,178,190'); }
        if (kind === 'gun') { // spent brass: up and back out of the port, tumbling
          const [px, py] = toW(-bw * 0.04, -bh * 0.18), red = id === 'shotgun';
          for (let i = 0; i < shots.length; i++) { const a = T - STU_TF - shots[i] - 0.02; if (a < 0 || a > 0.75) continue; const r = rng(i * 31 + hash(id));
            const vx = 30 + r() * 30, vy = -(80 + r() * 40), x = px + vx * a, y = py + vy * a + 260 * a * a, sp = (6 + r() * 8) * a;
            g.save(); g.translate(x, y); g.rotate(sp); g.globalAlpha = cl((0.75 - a) / 0.2); g.fillStyle = red ? '#b8402a' : '#d8a24a'; g.fillRect(-2.2, -0.8, 4.4, 1.6); g.fillStyle = red ? '#d9b26a' : '#fff0c0'; g.fillRect(-2.2, -0.8, red ? 1.4 : 4.4, red ? 1.6 : 0.5); g.restore(); }
        }
        if (kind === 'launch') { // the round leaving, and the backblast out of the rear
          const a = T - STU_TF - shots[0];
          if (a >= 0 && a < 0.22) { const x = mx + a * 1500, gr = g.createLinearGradient(x - 90, 0, x, 0); gr.addColorStop(0, 'rgba(255,190,110,0)'); gr.addColorStop(1, 'rgba(255,230,180,.9)');
            g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = gr; g.lineWidth = 2.2; g.beginPath(); g.moveTo(Math.max(mx, x - 90), my); g.lineTo(x, my); g.stroke(); holoDot(g, x, my, 7, 1, '255,190,110'); g.restore(); }
          if (a >= 0 && a < 2.2) { const [bx2, by2] = toW(bkL[0], bkL[1]);
            if (a < 0.12) studioFlash(g, bx2, by2, Math.PI + rock, 1.4, 1 - a / 0.12, hash(id) + 5, '255,170,80');
            for (let j = 0; j < 7; j++) { const r = rng(j * 13 + 3), q = a / 2.2; smokePuff(g, bx2 - 6 - a * (34 + r() * 46) * (1 - q * 0.45), by2 - a * (10 + r() * 18) + (r() - 0.5) * 12, 6 + a * (16 + r() * 14), 0.42 * (1 - q) * cl(a / 0.05), '176,182,192'); } }
        }
        if (kind === 'charge') { const c0 = T - STU_TF; // the charge building at the muzzle, then the shot
          if (c0 > 0 && c0 < 0.75) { const q = c0 / 0.75; g.save(); g.globalCompositeOperation = 'lighter'; holoDot(g, mx, my, 5 + q * 13, 0.5 + 0.5 * q, '120,210,255');
            const r = rng(Math.floor(T * 30)); g.strokeStyle = `rgba(170,230,255,${0.7 * q})`; g.lineWidth = 0.8; for (let j = 0; j < 3; j++) { const a2 = r() * TAU, l = 6 + r() * 10 * q; g.beginPath(); g.moveTo(mx, my); g.lineTo(mx + Math.cos(a2) * l * 0.5 + (r() - 0.5) * 3, my + Math.sin(a2) * l * 0.5); g.lineTo(mx + Math.cos(a2) * l, my + Math.sin(a2) * l); g.stroke(); } g.restore(); }
          const a = c0 - 0.75; if (a >= 0 && a < 0.3) { const k = 1 - a / 0.3; g.save(); g.globalCompositeOperation = 'lighter';
            const gr = g.createLinearGradient(mx, 0, w + 20, 0); gr.addColorStop(0, `rgba(235,250,255,${k})`); gr.addColorStop(1, `rgba(120,210,255,${0.3 * k})`); g.strokeStyle = gr;
            g.lineWidth = 1.6 * k + 0.6; g.beginPath(); g.moveTo(mx, my); g.lineTo(w + 20, my + (w - mx) * Math.tan(rock)); g.stroke();
            g.lineWidth = 6 * k; g.strokeStyle = `rgba(120,210,255,${0.2 * k})`; g.stroke(); g.restore(); }
        }
      } else if (kind === 'flame') {
        const a0 = T - STU_TF;
        g.save(); g.globalCompositeOperation = 'lighter';
        holoDot(g, mx + 1, my, 3.6, 0.95, '90,150,255'); // the pilot light
        if (a0 > 0 && a0 < 1) { const k = cl(a0 / 0.05) * cl((1 - a0) / 0.1), L = 34 + 8 * Math.sin(T * 53), c = Math.cos(rock), n = Math.sin(rock); // the hot core at the nozzle
          const gr = g.createLinearGradient(mx, my, mx + c * L, my + n * L); gr.addColorStop(0, `rgba(255,250,225,${0.95 * k})`); gr.addColorStop(0.4, `rgba(255,200,90,${0.7 * k})`); gr.addColorStop(1, 'rgba(255,120,30,0)');
          g.fillStyle = gr; g.beginPath(); g.moveTo(mx - n * 2.5, my + c * 2.5); g.lineTo(mx + c * L - n * 7, my + n * L + c * 7 - 4); g.lineTo(mx + c * L * 1.1, my + n * L - 3); g.lineTo(mx + c * L + n * 6, my + n * L - c * 6 - 5); g.lineTo(mx + n * 2.5, my - c * 2.5); g.closePath(); g.fill(); }
        for (let j = 0; j < 34; j++) { const te = j * 0.03, a = a0 - te; if (te > 1 || a < 0 || a > 0.42) continue; const r = rng(j * 7 + 1), q = a / 0.42, sp = 190 + r() * 60;
          const x = mx + Math.cos(rock) * a * sp + (r() - 0.5) * 10 * q, y = my + Math.sin(rock) * a * sp - q * q * 34 + (r() - 0.5) * 14 * q, rad = 4 + q * 17;
          if (q < 0.4) holoDot(g, x, y, rad * 1.15, 0.85 * (1 - q), '255,170,70'); else holoDot(g, x, y, rad * 1.1, 0.75 * (1 - q), q < 0.7 ? '255,120,40' : '200,70,20', true); }
        g.restore();
        for (let j = 0; j < 5; j++) { const a = a0 - 0.3 - j * 0.16; if (a < 0 || a > 1.8) continue; smokePuff(g, mx + 50 + j * 12 + a * 16, my - 24 - a * 30, 9 + a * 16, 0.2 * (1 - a / 1.8) * cl(a / 0.2), '90,86,84'); }
      } else if (kind === 'beam') {
        const a0 = T - STU_TF;
        if (a0 > 0 && a0 < 1.1) { const k = cl(a0 / 0.06) * cl((1.1 - a0) / 0.12), ex = w + 20, ey = my + (ex - mx) * Math.tan(rock), fl = 0.85 + 0.15 * Math.sin(T * 97);
          g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
          g.strokeStyle = `rgba(255,90,50,${0.22 * k})`; g.lineWidth = 9; g.beginPath(); g.moveTo(mx, my); g.lineTo(ex, ey); g.stroke();
          g.strokeStyle = `rgba(255,150,90,${0.6 * k * fl})`; g.lineWidth = 3.2; g.stroke();
          g.strokeStyle = `rgba(255,245,225,${k})`; g.lineWidth = 1.1; g.stroke();
          holoDot(g, mx, my, 13, k, '255,120,60'); g.restore(); }
      } else if (kind === 'arc') {
        for (let i = 0; i < shots.length; i++) { const a = T - STU_TF - shots[i]; if (a < 0 || a > 0.16) continue; const k = 1 - a / 0.16, r = rng(i * 99 + Math.floor(T * 40));
          g.save(); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
          for (const [lw, al] of [[5, 0.18], [1.8, 0.7], [0.8, 1]]) { g.strokeStyle = lw > 2 ? `rgba(120,180,255,${al * k})` : `rgba(215,235,255,${al * k})`; g.lineWidth = lw; g.beginPath(); g.moveTo(mx, my); let x = mx, y = my; const L = Math.min(170, w - mx + 10), n = 9;
            const rr = rng(i * 7 + 2 + Math.floor(T * 40)); for (let j = 1; j <= n; j++) { x = mx + L * j / n; y = my + (rr() - 0.5) * 16 * Math.sin(j / n * Math.PI) + Math.tan(rock) * (x - mx); g.lineTo(x, y); } g.stroke(); }
          holoDot(g, mx, my, 13 * k + 5, k, '120,180,255'); void r; g.restore(); }
      }
      // the flash lights the plinth top
      const pl = Math.max(flash * (kind === 'launch' ? 1.4 : 1), kind === 'flame' && T > STU_TF && T < STU_TF + 1 ? 0.5 : 0, kind === 'beam' && T > STU_TF && T < STU_TF + 1.1 ? 0.35 : 0);
      if (pl > 0.02) { g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.45 * Math.min(1, pl); g.drawImage(holoGlowSpr(fcol, false), Math.min(mx + 30, cx + pw / 2 - 20) - 130, PT - 19, 260, 36); g.restore(); }
    }
    // dust turning in the spotlight
    g.save(); g.globalCompositeOperation = 'lighter';
    const cw = Math.max(pw * 0.6, 150);
    for (let i = 0; i < 28; i++) { const r = rng(i * 977 + 5), y0 = 8 + r() * (PT - 14), half = 14 + (cw - 14) * (y0 - 4) / (PT), x0 = cx + (r() * 2 - 1) * half * 1.05;
      const x = x0 + 9 * Math.sin(TAU * (u + r())) + 3 * Math.sin(TAU * (2 * u + r())), y = y0 + 6 * Math.sin(TAU * (u + r())) - 3 * Math.cos(TAU * (3 * u + r()));
      const inC = cl(1 - Math.abs(x - cx) / (half + 1)), tw = 0.5 + 0.5 * Math.sin(TAU * (2 * u + r())), a = inC * (0.25 + 0.6 * tw) * (0.4 + 0.6 * r()), z = 1 + r() * 2.2;
      if (a < 0.03) continue; g.globalAlpha = a; g.drawImage(STU_DOT, x - z, y - z, z * 2, z * 2); }
    g.restore();
  };
  SC.studio.meta = id => { const k = studioKind(id);
    const hero = k === 'throw' || k === 'melee' ? 0.17 : k === 'charge' ? (STU_TF + 0.79) / 6 : k === 'flame' || k === 'beam' ? (STU_TF + 0.42) / 6 : k === 'launch' ? (STU_TF + 0.035) / 6 : (STU_TF + 0.02) / 6;
    return { pal: 'studio', P: 6, hero }; };
  SC.loading = (g, h, t) => { // a quiet spinner while art loads
    const x = h.w / 2, y = 104, a = (t * 4) % TAU;
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    g.strokeStyle = 'rgba(120,200,255,.15)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 10, 0, TAU); g.stroke();
    g.strokeStyle = 'rgba(150,215,255,.75)'; g.beginPath(); g.arc(x, y, 10, a, a + 1.4); g.stroke(); g.restore();
  };

  /* ---------- embers that drift through every scene ---------- */
  /* each ember's seeded constants (the same rng draws, in the same order, as when they were drawn inline) */
  const EMB = [];
  function ember(i) {
    let e = EMB[i]; if (e) return e;
    const r = rng(i * 7919 + 13), sp = 8 + r() * 18, x0 = r(), xv = 0.6 + r(), y0 = r(), fq = 2 + r() * 4, rad = 1.2 + r() * 1.4, G = 170 + (r() * 60 | 0);
    return (EMB[i] = { sp, x0, xv, y0, fq, rad, warm: sprite('e' + G, 24, (cg, N) => emberDot(cg, N, `255,${G},90`)) });
  }
  /* a soft dot fading from rgb to transparent orange (the fade colour is orange for the cold embers too, as before); its alpha comes from globalAlpha */
  function emberDot(g, N, rgb) { const gr = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2); gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = gr; g.beginPath(); g.arc(N / 2, N / 2, N / 2, 0, TAU); g.fill(); }
  function embers(g, h, t) {
    const n = Math.round(h.w / 22), warm = h.sc.pal !== 'holo' && h.sc.pal !== 'cold' && h.sc.pal !== 'night', cold = warm ? null : sprite('ec', 24, (cg, N) => emberDot(cg, N, '160,210,255'));
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const e = ember(i), x = (e.x0 * h.w + t * e.sp * e.xv) % (h.w + 20) - 10, y = BH - ((e.y0 * BH + t * e.sp * 0.8) % (BH + 20)), fl = 0.5 + 0.5 * Math.sin(t * e.fq + i);
      g.globalAlpha = (warm ? 0.55 : 0.35) * fl; g.drawImage(warm ? e.warm : cold, x - e.rad, y - e.rad, e.rad * 2, e.rad * 2);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  window.__maPrim = { bug, soldier, blast, flames, bolt, beam, streak, smokePuff, jetSide }; /*DEV*/
  /* ---------- the engine: one rAF loop for every live preview ---------- */
  const LIVE = new Set();
  let raf = 0;
  function frame(h, now) {
    const cv = h.cv, dpr = Math.min(2, (window.devicePixelRatio || 1) * (typeof uiK === 'function' ? uiK() : 1)), cw = cv.clientWidth || cv.width / dpr || 300, chh = cv.clientHeight || cv.height / dpr || 150;
    const W = Math.max(2, Math.round(cw * dpr)), H = Math.max(2, Math.round(chh * dpr));
    if (cv.width !== W || cv.height !== H || !h.bg) { cv.width = W; cv.height = H; h.dpr = dpr; h.k = H / BH; h.w = W / h.k; h.bg = backdrop(h); h.ov = overlay(h); }
    const g = cv.getContext('2d'), t = h.fixed != null ? Math.max(0, h.fixed) : Math.max(0, (now - h.t0) / 1000), u = (t % h.sc.P) / h.sc.P; // a rAF stamp can precede t0 by a few ms: never hand a scene negative time
    ctxReset(g); // the canvas may be shared with other drawing (the Ship screen's schematic), so start from a clean state
    g.drawImage(h.bg, 0, 0);
    g.setTransform(h.k, 0, 0, h.k, 0, 0);
    CUR_H = h; psLast = performance.now();
    try { (SC[h.sc.key] || SC.loading)(g, h, t, u); } catch (e) { if (window.__auDebug) console.warn(e); }
    softEnd(); CUR_H = null;
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    embers(g, h, t);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(h.ov, 0, 0);
    const sb = ((t * 0.25) % 1) * H; g.fillStyle = 'rgba(255,255,255,.035)'; g.fillRect(0, sb, W, Math.max(2, H * 0.04));
    ctxReset(g);
  }
  function ctxReset(g) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    g.filter = 'none'; g.shadowBlur = 0; g.shadowOffsetX = 0; g.shadowOffsetY = 0; g.shadowColor = 'rgba(0,0,0,0)';
    g.imageSmoothingEnabled = true; if (g.setLineDash) g.setLineDash([]); g.lineDashOffset = 0;
  }
  const KNOWN = { stratagem: 1, module: 1, weapon: 1 }; // kinds with scenes; anything else gets live: false so a screen can draw its own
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
    const spec0 = Object.assign({ kind: 'stratagem' }, spec);
    if (!cv || !cv.getContext || !KNOWN[spec0.kind]) return { live: false, set() { return false; }, stop() {}, freeze() { return this; }, play() { return this; } };
    if (cv.__maPrev) cv.__maPrev.stop();
    const h = { cv, live: true, spec: spec0, t0: performance.now(), bg: null, fixed: null, drawn: false, seen: false };
    h.sc = sceneFor(h.spec);
    h.set = s => { // same canvas, new item: returns false (and stops) for a kind with no scene
      const sp = Object.assign({ kind: 'stratagem' }, s);
      if (!KNOWN[sp.kind]) { h.stop(); return false; }
      h.spec = sp; h.sc = sceneFor(sp); h.bg = null; h.t0 = performance.now(); h.drawn = false; h.fixed = null; holoArt(h);
      cv.__maPrev = h; if (!LIVE.has(h)) LIVE.add(h); if (!raf) raf = requestAnimationFrame(loop); return h; };
    h.stop = () => { LIVE.delete(h); if (cv.__maPrev === h) cv.__maPrev = null; };
    h.freeze = sec => { h.fixed = sec != null ? sec : h.sc.P * h.sc.hero; h.drawn = false; frame(h, 0); h.drawn = true; return h; };
    h.play = () => { h.fixed = null; h.t0 = performance.now(); return h; };
    cv.__maPrev = h; holoArt(h); LIVE.add(h);
    if (!raf) raf = requestAnimationFrame(loop);
    return h;
  }
  A.setPreview({ start, sceneFor, SC });
  /* new preview scenes: scene(id, meta, draw) with meta { pal, P, hero } and draw(g, h, t, u, T): t seconds, u 0..1 in the loop, T = u * P; h.w = width of the 240-unit-tall stage */
  A.scene = (id, meta, draw) => { SCENE_OF[id] = 'x:' + id; SC['x:' + id] = (g, h, t, u) => { draw(g, h, t, u, u * h.sc.P); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }; SC['x:' + id].meta = () => meta; };
  A.sceneKit = Object.assign({ SC, SCENE_OF, ORB_SCN, JET_SCN, DEF_SCN, POD_KIND, BH, GY, spr, sprGlow, rng, cl, sm }, window.__maPrim);
})();
