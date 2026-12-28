'use strict';
/* Gear pack: sidearms (menus and icons). See docs/gear-kit.md. */
Object.assign(WSIL, { // 64x20
  flarepistol: '<path d="M18 4h27v1.5h3v8h-3V15H30l-2-2h-6.500l-3 7h-8l4-10.500-1-3z"/><path d="M20 4l-4-3h-2l2.500 5zM33 1.200h9v2h-9z"/>',
  sawnoff: '<path d="M22 4h32v8H40l-1 3H26l-3-2.500-9 6H7l1-5 8-6.500 2-3z"/><path d="M20 4l-3-3h-2l1.500 4.500zM50 2.200h2v2h-2z"/>',
});
(() => {
  const K = MENU_ART.wpnKit, { W, MAT, rr, ch, pg, ln, pth, fl, bolt, txt, shine, glow } = K, DK = '#0b0d10';
  MAT.sdawd = [[0, '#a8683a'], [0.45, '#7a4522'], [1, '#3c1f0e']];
  MAT.sdash = [[0, '#d9a868'], [0.5, '#a87438'], [1, '#5e3c18']];
  /* FP-1 Candle: fat red signal tube on a drab frame, two spare flares clipped on */
  W.flarepistol = { box: [18, 8, 150, 100], parts: [
    [pg(42, 58, 66, 56, 58, 102, 32, 102, 27, 95), 'gr'], [pg(30, 34, 44, 20, 50, 22, 44, 36), 'st'],
    [ch(34, 30, 46, 30, 4), 'ol'], [pg(66, 58, 112, 58, 106, 67, 72, 67), 'ol'],
    [rr(70, 24, 82, 32, 4), 'rd'], [ch(148, 20, 16, 40, 4), 'gm'], [rr(64, 21, 10, 38, 3), 'gm'], [rr(58, 17, 92, 5, 1.5), 'gm'],
    [rr(82, 48, 48, 12, 3), 'rd'], [rr(74, 47, 10, 14, 2), 'cu'], [rr(100, 44, 8, 20, 2), 'bk'],
  ], det: () => fl(rr(122, 24, 7, 24), '#f1ece2', 0.92) + fl(rr(134, 24, 7, 32), '#f1ece2', 0.92) + fl(rr(143, 10, 4, 8, 1), '#f5b82e') + pth('M66 62Q72 78 90 70L93 66', '#2a3038', 2.4) + fl(rr(153, 28, 2, 24, 1), DK, 0.6) + fl(rr(158, 28, 2, 24, 1), DK, 0.6) +
    txt(94, 38, 'FP-1', 7, '#ffe6d8', 0.85) + bolt(42, 38) + bolt(42, 52) + bolt(74, 62, 1.6) + shine(72, 25, 146, 0.55) + shine(60, 17.8, 148, 0.5) + pth('M34 72L56 68M33 80L55 76M32 88L54 84', DK, 1.4, 0.7) + glow(164, 40, 3.4, '#ff9a5a') };
  /* SG-2 Docket: a double cut to a hand's length */
  W.sawnoff = { box: [4, 14, 212, 80], parts: [
    [pg(70, 36, 78, 60, 44, 74, 26, 92, 8, 86, 14, 70, 40, 44), 'sdawd'], [pg(8, 86, 13, 72, 20, 74, 28, 91), 'cu'],
    [pg(64, 28, 52, 15, 58, 13, 74, 27), 'st'], [ch(62, 26, 44, 36, 6), 'gm'], [rr(102, 24, 5, 40, 1), 'cu'],
    [rr(106, 27, 104, 13, 2), 'st'], [rr(106, 41, 104, 12, 2), 'gm'], [pg(108, 52, 160, 52, 152, 65, 112, 65), 'sdawd'], [rr(202, 24, 10, 32, 2), 'bk'], [rr(174, 24, 14, 33, 2), 'yl'],
  ], det: () => ln(107, 40.5, 202, 40.5, DK, 1.6, 0.9) + fl(rr(196, 20, 4, 6, 1), '#d8a050') + pth('M80 62Q84 78 100 72L104 62M92 63Q93 70 88 72', '#2a3038', 2.4) + [118, 126, 134, 142].map(x => ln(x, 53, x - 2, 64, '#2a1408', 1.4, 0.7)).join('') + pth('M40 52L52 66M34 60L46 72', '#2a1408', 1.2, 0.7) +
    txt(70, 50, 'SG-2', 7, '#c8d0d8', 0.7) + bolt(68, 34, 2) + bolt(98, 34, 2) + bolt(98, 56, 2) + ln(178, 25, 178, 56, '#8a5a08', 0.9, 0.6) + ln(183, 25, 183, 56, '#8a5a08', 0.9, 0.6) + shine(108, 28, 200, 0.8) + shine(108, 41.8, 172, 0.4) + shine(66, 27, 100, 0.5) };
  /* Breach Maul: ram face up, wedge down, charge cell between */
  W.maul = { box: [0, 0, 214, 110], parts: [
    [rr(2, 45, 12, 18, 5), 'st'], [rr(12, 49, 140, 10, 2), 'gm'], [rr(18, 47, 44, 14, 5), 'gr'], [rr(84, 47, 38, 14, 5), 'gr'], [rr(128, 45, 24, 18, 3), 'yl'],
    [pg(156, 80, 194, 80, 180, 107, 172, 107), 'st'], [ch(152, 68, 46, 15, 3), 'st'], [ch(148, 28, 54, 44, 6), 'gm'], [rr(145, 21, 60, 9, 2), 'yl'], [ch(152, 12, 46, 11, 2), 'gm'], [ch(143, 1, 64, 13, 3), 'st'],
  ], det: () => [24, 32, 40, 48, 56, 90, 98, 106, 114].map(x => ln(x, 48, x, 60, DK, 1.8, 0.75) + ln(x + 1.6, 48, x + 1.6, 60, '#fff', 0.5, 0.14)).join('') + fl(rr(158, 38, 34, 24, 3), '#3a1f04') + [161, 170, 179].map(x => fl(rr(x, 41, 7, 18, 1.5), '#ffb547', 0.95)).join('') + glow(173, 50, 3, '#ffd27a') +
    `<rect x="150" y="30" width="50" height="40" rx="8" fill="#ffba4a" fill-opacity=".09"/>` + bolt(153, 33) + bolt(197, 33) + bolt(153, 66) + bolt(197, 66) + bolt(150, 7.5, 1.8) + bolt(200, 7.5, 1.8) + txt(175, 80, 'BM-1', 6, '#1a1f25', 0.7, 'middle') + shine(145, 2, 204, 0.9) + shine(14, 49.8, 126, 0.4) + shine(150, 28.8, 198, 0.4) + ln(176, 86, 176, 104, '#fff', 0.8, 0.4) };
  /* Throwing Hatchet: ash handle, bearded blade */
  W.hatchet = { box: [4, 10, 190, 92], parts: [
    ['M8 33Q6 25 16 25Q60 34 100 31L170 28V42L100 44Q58 48 14 42Q8 40 8 33Z', 'sdash'], [rr(140, 20, 34, 28, 3), 'gm'], [rr(144, 12, 24, 9, 2), 'gm'],
    [pg(142, 46, 172, 46, 186, 88, 110, 88, 122, 68), 'gm'], [pg(116, 76, 182, 76, 189, 94, 104, 94), 'st'],
  ], det: () => fl('M24 26.5L62 31V45.5L24 43Z', '#b23c1e', 0.95) + [31, 38, 45, 52, 59].map(x => ln(x, 27.5 + (x - 24) * 0.1, x - 3, 43.5, '#5a160a', 1.3, 0.85)).join('') + fl(rr(147, 54, 18, 14, 2), '#b23c1e', 0.95) + txt(156, 63.5, 'TH', 7.5, '#ffe6d8', 0.9, 'middle') +
    pth('M105 93.200H188', '#ffffff', 1.6, 0.95) + ln(118, 77, 181, 77, '#0b0d10', 0.8, 0.5) + bolt(146, 25) + bolt(168, 25) + bolt(146, 42) + bolt(168, 42) + shine(142, 20.8, 172, 0.5) + shine(66, 32, 138, 0.35) + `<circle cx="15" cy="33.500" r="2.600" fill="${DK}"/>` };
})();
{ const S = WPY_GROUPS.secondary; S.splice(S.findIndex(g => g[0] === 'mp') + 1, 0, ['sawn', 'SHOTGUNS', ['sawnoff']], ['signal', 'SIGNAL', ['flarepistol']]);
  const M = WPY_GROUPS.melee; M.find(g => g[0] === 'blade')[2].push('hatchet'); M.splice(1, 0, ['heavy', 'HEAVY', ['maul']]); }
Object.assign(WPY_CLASS, { flarepistol: 'SIGNAL PISTOL', sawnoff: 'SAWN-OFF SHOTGUN', maul: 'BREACHING HAMMER', hatchet: 'THROWING AXE' });
Object.assign(WPY_BLURB, {
  flarepistol: 'One flare that sticks to a bug or the ground. It burns 6 s, lights the night and marks everything near it on the map.',
  sawnoff: 'Two shells, 286 each at arm\'s length, and a kick that shoves you back. Useless at range. Needs both hands.',
  maul: 'Hold V for 0.8 s, then let go: 240 damage, a shock that throws small bugs back, and front plates start to crack.',
  hatchet: 'Quick chops. Hold V and let go to throw it at the cursor for 115. Pick it up, or draw a spare after 8 s.',
});
Object.assign(WPY_MELEE_ART, {
  maul: '<path d="M2 19h28v4H2z"/><path d="M28 9h14v22H28zM26 4h18v5H26zM30 31h10l-4 7h-2z"/>',
  hatchet: '<path d="M2 11q18 4 40 1v5q-22 2-40-1z" opacity=".75"/><path d="M30 8h9v11l6 15H22l8-14z"/>',
});
Object.assign(KIT_ROLE, { flarepistol: 'Sticks a flare that burns, lights and marks', sawnoff: 'Two huge close blasts; needs both hands' });
WEAPONS.flarepistol.traits = ['STICKS AND BURNS', 'MARKS ENEMIES', 'LIGHTS THE DARK'];
WEAPONS.sawnoff.traits = ['NEEDS BOTH HANDS'];
MELEE.maul.traits = ['HOLD TO CHARGE', 'GROUND SHOCK', 'CRACKS PLATES'];
MELEE.hatchet.traits = ['HOLD TO THROW'];
