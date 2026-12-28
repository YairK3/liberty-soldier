'use strict';
/* Gear pack: throwables (menu entries, renders, stat rows). Rules and in-game art: js/05g-throwables.js. The previews are the armory stand of
   10d-menu-art, which shows any throwable's render. WPY_NADE holds what the grenades really do; tests/gear-throwables.mjs measures it in play. */
WPY_GROUPS.throwable.find(g => g[0] === 'ex')[2].push('sinkhole');
WPY_GROUPS.throwable.find(g => g[0] === 'fire')[2].push('thermite');
WPY_GROUPS.throwable.find(g => g[0] === 'tac')[2].push('choir');
WPY_GROUPS.throwable.push(['blade', 'THROWING KNIVES', ['knives']]);
Object.assign(WPY_CLASS, { sinkhole: 'GRAVITY GRENADE', thermite: 'THERMITE CHARGE', choir: 'DECOY', knives: 'THROWING KNIVES' });
Object.assign(WPY_BLURB, {
  sinkhole: 'Drags small enemies into one spot for 2 s, then collapses on them. It tugs at you too, and big ones barely move.',
  thermite: 'Clamps onto the first heavy or bug hole it touches and burns one spot for 4 s, armour or not. Wasted on a swarm.',
  choir: 'Sings on its legs for 7 s. Enemies walk over and bite it, and the noise never gives you away. Pops with a stun.',
  knives: 'Silent and straight, with triple damage on enemies that haven\'t noticed you. Walk over a thrown knife to get it back.',
});
Object.assign(WPY_NADE, {
  sinkhole: { dmg: THW.sink.dmg, r: THW.sink.r, fuse: 1.1, dur: THW.sink.t }, thermite: { dmg: THW.limp.dps * THW.limp.t, r: THW.limp.r, fuse: 0, dur: THW.limp.t },
  choir: { dmg: 0, r: THW.choir.sr, fuse: 1.1, dur: THW.choir.t }, knives: { dmg: THW.knife.dmg, r: 0, fuse: 0, dur: 0 },
});
const THW_TIP = { // k: tooltip per stat row
  sinkhole: { dmg: THW.sink.dmg + ' from the collapse, within ' + (THW.sink.br / 10).toFixed(1) + ' m', rad: 'Pulls from ' + THW.sink.r / 10 + ' m', dur: 'Pulls for ' + THW.sink.t + ' s' },
  thermite: { dmg: THW.limp.dps + ' a second through any armour', rad: 'Burns what lies within ' + THW.limp.r / 10 + ' m when it lands on the ground', dur: 'Burns for ' + THW.limp.t + ' s' },
  choir: { rad: 'Stun when it pops: ' + THW.choir.sr / 10 + ' m. Heard from ' + THW.choir.r / 10 + ' m', dur: 'Sings for up to ' + THW.choir.t + ' s, less if it is bitten to pieces' },
  knives: { dmg: THW.knife.dmg + ', or ' + THW.knife.dmg * 3 + ' on an unaware enemy', rad: 'No blast', fuse: 'Flies ' + THW.knife.range / 10 + ' m, no fuse' },
};
const THW_TRAITS = { sinkhole: ['PULLS ENEMIES IN', 'EXPLOSIVE'], thermite: ['IGNORES ARMOUR', 'STICKS TO HEAVIES', 'BURNS THROUGH BUILDINGS'], choir: ['LURES ENEMIES', 'SMALL STUN'], knives: [WPY_PEN[2], 'SILENT', 'TRIPLE DAMAGE UNSEEN', 'REUSABLE'] };
{ // the shared stat rows and traits, with this pack's wording
  const stats0 = wpyStats, traits0 = wpyTraits;
  wpyStats = id => { const R = stats0(id), T = THW_TIP[id]; if (T) for (const q of R) { q.f = Math.min(1, q.f); if (T[q.k]) q.tip = T[q.k]; if (id === 'knives' && q.k === 'fuse') q.t = '---'; } return R; };
  wpyTraits = id => { const X = THW_TRAITS[id]; if (!X) return traits0(id); const t = traits0(id).filter(v => v !== 'EXPLOSIVE' && !(id === 'knives' && v === 'IMPACT FUSE')); return X.concat(t); };
}

/* ---------- renders for the cards and the armory stand (10d-menu-art wpnKit) ---------- */
{
  const { W, MAT, rr, ch, pg, el, ln, pth, fl, bolt, txt, hz, shine, glow } = MENU_ART.wpnKit, DK = '#06080a';
  MAT.thwVi = [[0, '#c3bff4'], [0.24, '#6a67b4'], [0.68, '#37356c'], [1, '#131230']]; // indigo enamel
  MAT.thwTe = [[0, '#b4f0e4'], [0.24, '#3f9a8c'], [0.7, '#1c544c'], [1, '#081e1b']]; // teal enamel
  MAT.thwRu = [[0, '#f3b48e'], [0.26, '#bd5a36'], [0.7, '#6e2712'], [1, '#2a0d05']]; // rust paint
  /* GX-4 Sinkhole: two weighted half shells sprung apart round a captive core */
  W.sinkhole = { box: [2, 8, 116, 92], parts: [
    [rr(44, 26, 32, 4, 2) + rr(44, 78, 32, 4, 2), 'st'],
    [`M46 18V90H40C18 88 10 72 10 54S18 20 40 18Z`, 'thwVi'], [`M74 18V90H80C102 88 110 72 110 54S102 20 80 18Z`, 'thwVi'],
    [rr(44, 15, 6, 78, 2) + rr(70, 15, 6, 78, 2), 'gm'], [ch(4, 42, 10, 24, 3) + ch(106, 42, 10, 24, 3), 'gm'],
    [rr(20, 30, 17, 7, 2) + rr(16, 50, 17, 7, 2) + rr(20, 70, 17, 7, 2) + rr(83, 30, 17, 7, 2) + rr(87, 50, 17, 7, 2) + rr(83, 70, 17, 7, 2), 'bk'],
  ], det: () => `<circle cx="60" cy="54" r="20" fill="#7a5cff" fill-opacity=".22"/><circle cx="60" cy="54" r="13" fill="#a88cff" fill-opacity=".55"/>` + glow(60, 54, 8, '#dccdff') + pth('M52 40Q60 34 68 40M52 68Q60 74 68 68M54 46Q46 54 54 62M66 46Q74 54 66 62', '#d9c9ff', 1.1, 0.85) +
    txt(26, 46, 'GX-4', 5, '#e6e2ff', 0.8, 'middle') + pth('M16 40Q22 24 38 21M86 21Q100 26 104 40', '#fff', 1.4, 0.4) + shine(45, 15.6, 49, 0.6) + shine(71, 15.6, 75, 0.6) + bolt(9, 54) + bolt(111, 54) };
  /* TB-2 Limpet: a squat burner with three sprung claws */
  W.thermite = { box: [0, 10, 128, 92], parts: [
    [pg(30, 52, 16, 60, 6, 92, 12, 95, 24, 68, 34, 62) + pg(98, 52, 112, 60, 122, 92, 116, 95, 104, 68, 94, 62), 'st'],
    [rr(46, 14, 36, 14, 3), 'gm'], [rr(54, 9, 20, 7, 2), 'or'],
    [`M28 74V44Q28 26 46 26H82Q100 26 100 44V74Z`, 'thwRu'], [rr(24, 72, 80, 12, 3), 'gm'], [rr(38, 84, 52, 6, 2), 'bk'],
    [rr(34, 48, 9, 17, 2) + rr(50, 48, 9, 17, 2) + rr(69, 48, 9, 17, 2) + rr(85, 48, 9, 17, 2), 'bk'],
    [pg(58, 82, 70, 82, 68, 100, 60, 100), 'st'],
  ], det: () => hz(28, 34, 72, 7) + [36, 52, 71, 87].map(x => fl(rr(x, 51, 5, 11, 1.5), '#ff8a3a', 0.9) + fl(rr(x + 1.5, 53, 2, 7, 1), '#fff0c4', 0.9)).join('') + txt(64, 81, 'TB-2 THERMITE', 5, '#ffc9a0', 0.8, 'middle') + pth('M33 42Q35 30 48 28', '#fff', 1.5, 0.4) + shine(47, 14.7, 81, 0.6) + shine(26, 72.7, 102, 0.45) +
    bolt(18, 63, 2.2) + bolt(110, 63, 2.2) + bolt(30, 78) + bolt(98, 78) + ln(9, 88, 12, 80, '#fff', 0.8, 0.5) };
  /* DL-7 Choirboy: a teal tin on three legs with brass bells and a whip aerial */
  W.choir = { box: [0, 0, 124, 112], parts: [
    [pg(48, 78, 26, 106, 32, 109, 56, 82) + pg(76, 78, 98, 106, 92, 109, 68, 82) + rr(59, 82, 6, 27, 2), 'st'], [rr(20, 104, 14, 5, 2) + rr(90, 104, 14, 5, 2) + rr(55, 106, 14, 5, 2), 'gr'],
    [rr(61, 2, 2.4, 24, 1), 'bk'], [rr(50, 22, 24, 9, 3), 'gm'], [rr(40, 30, 44, 54, 9), 'thwTe'],
    [pg(42, 46, 28, 42, 9, 28, 9, 76, 28, 62, 42, 58) + pg(82, 46, 96, 42, 115, 28, 115, 76, 96, 62, 82, 58), 'cu'], [rr(5, 25, 6, 54, 3) + rr(113, 25, 6, 54, 3), 'cu'],
    [rr(37, 35, 50, 5, 2) + rr(37, 74, 50, 5, 2), 'cu'], [el(62, 57, 13, 13), 'cu'], [el(62, 57, 9.5, 9.5), 'bk'],
  ], det: () => glow(62.2, 3.5, 2.4, '#8ff5e4') + glow(62, 57, 4, '#b6fff2') + `<circle cx="62" cy="57" r="7.2" fill="none" stroke="#8ff5e4" stroke-width=".8" stroke-opacity=".7"/>` + txt(62, 71.5, 'DL-7', 4.6, '#d9fff7', 0.8, 'middle') + pth('M13 33L28 44H40M111 33L96 44H84', '#fff6d8', 1.1, 0.55) + ln(7, 30, 7, 74, '#fff4cc', 1, 0.7) + ln(115, 30, 115, 74, '#fff4cc', 1, 0.5) +
    `<rect x="44" y="42" width="4" height="30" rx="2" fill="#fff" fill-opacity=".18"/>` + bolt(42, 37.5, 1.2) + bolt(82, 37.5, 1.2) + pth('M1 44Q-2 52 1 60M123 44Q126 52 123 60', '#8ff5e4', 1.2, 0.7) };
  /* TK-8 Pinions: three feather-shaped throwing knives, fanned */
  const blade = `M58 -7C82 -13 118 -13 146 -7C162 -4 172 -1 178 0C172 1 162 4 146 7C118 13 82 13 58 7Z`, cuts = [74, 94, 114].map(x => `<path d="M${x} -13L${x + 9} -7L${x + 3} -13Z" fill="${DK}" fill-opacity=".85"/><path d="M${x} 13L${x + 9} 7L${x + 3} 13Z" fill="${DK}" fill-opacity=".85"/>`).join('');
  const one = o => `<g transform="translate(8 56) rotate(${o})"><path d="${blade}" fill="#76818d"/><path d="M58 -7C82 -13 118 -13 146 -7C162 -4 172 -1 178 0H58Z" fill="#d6dfe7"/><path d="M60 -8C84 -13 118 -13 146 -7C162 -4 172 -1 178 0" fill="none" stroke="#fff" stroke-width="1.1" stroke-opacity=".85"/>${cuts}<path d="M58 0H168" stroke="#2f3841" stroke-width="2.4"/><path d="M52 -14H58V14H52Z" fill="#8a95a1"/><path d="M52 -14H54V14H52Z" fill="#e4ebf1"/><path d="M14 -5.5H52V5.5H14Z" fill="#1b2026"/>${[17, 24, 31, 38, 45].map(x => `<path d="M${x} -6.5H${x + 4}V6.5H${x}Z" fill="#b8392a"/><path d="M${x} -6.5H${x + 4}V-4H${x}Z" fill="#f08a6a"/>`).join('')}<circle cx="7" cy="0" r="6.5" fill="none" stroke="#9aa5b0" stroke-width="3.4"/></g>`;
  W.knives = { box: [0, -6, 194, 122], parts: [[rr(20, 49, 16, 14, 4), 'gm']], det: () => one(17) + one(0) + one(-17) + bolt(15, 56, 2.4) };
}
