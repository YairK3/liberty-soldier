'use strict';
/* Gear pack: primaries (menu entries, icons, renders). Rules are in 05g-primaries.js. See docs/gear-kit.md. */
(() => {
  WPY_GROUPS.primary.find(g => g[0] === 'ar')[2].push('needle');
  WPY_GROUPS.primary.find(g => g[0] === 'mk')[2].push('boltgun');
  WPY_GROUPS.primary.push(['heat', 'HEAT WEAPONS', ['ember']]);
  Object.assign(WPY_CLASS, { needle: 'NEEDLE RIFLE', boltgun: 'CROSSBOW', ember: 'HEAT CARBINE' });
  Object.assign(WPY_BLURB, {
    needle: 'Darts stick where they hit. R sets them all off, and eight in one target go off alone. More darts hit far harder.',
    boltgun: 'One silent bolt at a time. Pins small enemies for 1.5 s. Walk over a spent bolt to take it back.',
    ember: 'No magazines. It hits harder as it heats up and locks when it overheats. R vents, and a hot vent throws fire.',
  });
  Object.assign(KIT_ROLE, {
    needle: 'Tag, then pop. Strong on one big target, slow to finish crowds.',
    boltgun: 'Quiet work from a distance. Too slow for a swarm at your feet.',
    ember: 'Never needs supply. The rifle is steadier when you must keep firing.',
  });
  WEAPONS.needle.traits = ['STICKING DARTS', 'R SETS THEM OFF', 'BLASTS PIERCE HEAVY ARMOUR'];
  WEAPONS.boltgun.traits = ['NO FLASH', 'PINS SMALL ENEMIES', 'REUSABLE BOLTS'];
  WEAPONS.ember.traits = ['NO MAGAZINES', 'DAMAGE RISES WITH HEAT', 'HOT VENT BURNS'];

  Object.assign(WSIL, { // 64x20
    needle: '<path d="M1 8h9v5l-2 3H1zM10 8h28v5H10zM12 2h22v2H12zM13 5h2v2h-2zM16.5 5h2v2h-2zM20 5h2v2h-2zM23.5 5h2v2h-2zM27 5h2v2h-2zM30.5 5h2v2h-2zM38 8h22v1.6H38zM38 11h22v1.6H38zM42 7h2v7h-2zM49 7h2v7h-2zM56 6.5h7v7.5h-7zM15 13h5l-2 6h-4z"/>',
    boltgun: '<path d="M1 8h10l3-1h30v5H22l-2 6h-5l1.5-6H9l-3 4H1zM16 2h14v3.5H16zM44 7.5h16l3 1.2-3 1.3H44zM46 1h3.5l3 7.7-3 7.8H46l2.5-7.8z"/><path d="M47 1.5L30 9l17 7" stroke="currentColor" stroke-width="1" fill="none"/>',
    ember: '<path d="M1 8h9l2-2h24v8H22l-2 5h-5l1-5H8l-3 3H1zM12 5L8 0h4l3 5zM38 6h2.4v8H38zM42 6h2.4v8H42zM46 6h2.4v8H46zM50 6h2.4v8H50zM36 8.5h18v3H36zM54 5h8v10h-8z"/>',
  });

  const K = MENU_ART.wpnKit, { W, rr, ch, pg, ln, pth, fl, slots, holes, bolt, txt, shine, glow } = K, DK = '#0b0e12';
  Object.assign(K.MAT, { // paints: teal, olive drab for the tiller, rust red, scorched steel
    gprT: [[0, '#a5e2dc'], [0.14, '#4a9c96'], [0.6, '#235654'], [1, '#0c2221']], gprTd: [[0, '#6fa9a4'], [0.16, '#2f625f'], [0.65, '#173433'], [1, '#081413']],
    gprO: [[0, '#c0c98e'], [0.16, '#77853f'], [0.65, '#444f22'], [1, '#1a1f0d']], gprOd: [[0, '#8a9560'], [0.2, '#4c5629'], [0.7, '#2c3318'], [1, '#12150a']],
    gprR: [[0, '#ffc09a'], [0.14, '#cc6a38'], [0.6, '#7d3517'], [1, '#331306']], gprS: [[0, '#b39a90'], [0.2, '#6b5349'], [0.65, '#382a26'], [1, '#150e0c']],
  });

  /* NR-6 Tally: teal needle rifle, glass hopper of glowing darts on top, twin barrel cage, trigger box with a red lamp and an antenna */
  W.needle = { box: [0, -10, 300, 104], parts: [
    [rr(1, 32, 9, 34, 2.5), 'gr'], [pg(9, 34, 62, 30, 62, 54, 44, 54, 9, 62), 'gprTd'], [rr(58, 28, 5, 30, 1), 'yl'],
    [ch(63, 30, 100, 26, 4), 'gprT'], [ch(68, 53, 88, 6, 2), 'bk'], [pg(86, 56, 102, 56, 96, 88, 81, 88, 79, 82), 'gr'],
    [rr(78, 25, 82, 6, 1), 'bk'], [ch(74, 5, 9, 26, 2), 'gprT'], [ch(155, 5, 9, 26, 2), 'gprT'], [rr(82, 5, 74, 3.5, 1) + rr(82, 14.5, 74, 2, 0.5), 'gm'],
    [ch(163, 30, 22, 24, 4), 'gprTd'], [rr(184, 35, 88, 4, 1) + rr(184, 45, 88, 4, 1), 'st'], [rr(184, 29, 84, 2.8, 1) + rr(184, 53, 84, 2.8, 1), 'gm'],
    [[192, 210, 228, 246].map(x => rr(x, 28, 5, 28, 1.5)).join(''), 'bk'], [ch(128, 40, 24, 18, 2), 'gm'], [rr(262, 30, 5, 24, 1), 'yl'],
    [ch(267, 31, 20, 22, 3), 'bk'], [pg(140, 55, 158, 55, 158, 64, 142, 64), 'bk'], [rr(170, 54, 30, 7, 2), 'gr'],
  ], det: () => [0, 1, 2, 3, 4, 5, 6, 7].map(i => { const x = 86 + i * 8.7; return fl(rr(x, 8.5, 4, 15.5, 1.8), '#ffb52a') + fl(rr(x + 0.8, 10, 1.2, 9, 0.6), '#fff2c0') + ln(x + 6.4, 8, x + 6.4, 25, '#0b0e12', 1); }).join('') +
    pth('M132 41L124 -7', '#2a3038', 1.6) + `<circle cx="124" cy="-7" r="2" fill="#ff4d3a"/>` + glow(146, 45, 3, '#ff4d3a') + `<circle cx="146" cy="45" r="2.6" fill="#ff5a3a"/>` + fl(rr(131, 43, 8, 3, 0.8), '#f5b82e') +
    fl(rr(96, 35, 20, 6, 1), DK) + txt(69, 48, 'NR-6', 6, '#d5efec', 0.6) + bolt(68, 34) + bolt(158, 34) + bolt(158, 51) + pth('M90 58Q96 69 110 66L113 57', '#2a3038', 2) + shine(66, 30.8, 160) + shine(165, 30.8, 183) + fl(rr(284, 35, 3, 4), DK) + fl(rr(284, 45, 3, 4), DK),
  anchor: { rail: [66, 160, 4, 100], muz: [286, 42], mag: [142, 58], und: [214, 57] } };

  /* XB-1 Quietus: the crossbow from the side: olive tiller, limbs seen edge-on and swept back, string to the latch, scope, spare bolts below */
  W.boltgun = { box: [0, -4, 312, 100], parts: [
    [rr(1, 34, 9, 40, 2.5), 'gr'], [pg(9, 36, 74, 32, 74, 54, 58, 54, 44, 66, 9, 72) + pg(30, 46, 58, 43, 52, 53, 40, 58, 28, 58), 'gprO', 0, 1],
    [ch(20, 27, 36, 9, 3), 'gprOd'], [ch(74, 32, 92, 22, 4), 'gprO'], [rr(70, 31, 5, 24, 1), 'yl'], [pg(94, 53, 110, 53, 104, 84, 90, 84, 88, 78), 'gprOd'],
    [ch(164, 34, 96, 17, 3), 'gprO'], [ch(188, 48, 44, 12, 3), 'gprOd'], [rr(120, 27.5, 166, 3.6, 1), 'st'], [pg(284, 24.5, 306, 29.3, 284, 34), 'st'],
    [ch(250, 26, 24, 30, 4), 'bk'], [pg(252, 30, 238, 12, 210, 2, 208, 6, 230, 17, 242, 33), 'gm'], [pg(252, 48, 238, 66, 212, 77, 210, 73, 230, 62, 242, 46), 'gm'],
    [rr(200, -2, 14, 12, 5), 'bk'], [rr(202, 70, 14, 12, 5), 'bk'],
    [rr(86, 8, 62, 10, 4) + rr(80, 6, 10, 14, 2.5) + rr(142, 4.5, 15, 17, 3) + rr(94, 17, 7, 13, 1) + rr(130, 17, 7, 13, 1), 'bk', 'optic'],
  ], det: () => ln(208, 3, 124, 29, '#e8e2c8', 1.6) + ln(210, 77, 124, 31, '#e8e2c8', 1.6) + fl(pg(124, 22, 146, 22, 152, 27.5, 124, 27.5), '#f5b82e') + fl(rr(120, 25, 5, 9, 1), DK) +
    [0, 1, 2].map(i => ln(170, 63 + i * 5, 232, 63 + i * 5, '#9aa2a8', 2) + fl(rr(168, 61.6 + i * 5, 12, 3, 0.5), '#f5b82e') + fl(pg(232, 61 + i * 5, 240, 63 + i * 5, 232, 65 + i * 5), '#c8d0d8')).join('') +
    `<circle cx="207" cy="4" r="2.4" fill="#f5b82e"/><circle cx="209" cy="76" r="2.4" fill="#f5b82e"/>` + txt(80, 48, 'XB-1', 6, '#e4e8cf', 0.6) + bolt(156, 38) + bolt(258, 32) + bolt(258, 50) + pth('M94 54Q100 66 114 63L117 54', '#2a3038', 2) + shine(76, 32.8, 162) + shine(166, 34.8, 248),
  det2: { optic: `<ellipse cx="156" cy="13" rx="1.6" ry="6.6" fill="#7fd8ff" fill-opacity=".9"/>` + shine(90, 8.8, 140, 0.4) + fl(rr(112, 4, 7, 4, 1), '#2c3239') },
  anchor: { rail: [84, 150, 27, 114], muz: [300, 29], mag: [150, 54], und: [178, 51] } };

  /* HC-4 Ember: rust-red carbine, coal behind three windows, exhaust stacks leaning back, ribbed glowing barrel, scorched bell */
  W.ember = { box: [0, -2, 270, 96], parts: [
    [rr(1, 32, 9, 40, 2.5), 'gr'], [pg(9, 34, 56, 32, 56, 56, 40, 58, 9, 68), 'bk'], [pg(58, 28, 36, 2, 47, 1, 72, 28), 'gprS'], [pg(33, 4, 47, -1, 50, 5, 37, 10), 'bk'],
    [ch(54, 27, 7, 32, 2), 'bk'], [ch(60, 27, 96, 32, 6), 'gprR'], [pg(82, 58, 98, 58, 92, 90, 77, 90, 75, 84), 'gr'], [ch(80, 20, 46, 8, 2), 'bk'],
    [rr(155, 34, 70, 18, 1), 'gprS'], [[157, 168, 179, 190, 201].map((x, i) => rr(x, 27 + i * 0.4, 7, 32 - i * 0.8, 1.5)).join(''), 'bk'],
    [ch(222, 26, 34, 34, 4), 'gprS'], [rr(218, 25, 8, 36, 1.5), 'gprR'], [ch(162, 57, 42, 9, 3), 'gr'], [pg(182, 65, 197, 65, 195, 86, 184, 86), 'gr'],
  ], det: () => [78, 101, 124].map(x => fl(rr(x, 35, 18, 14, 2), DK) + fl(rr(x + 1.5, 36.5, 15, 11, 1.5), '#ff7a1e') + fl(rr(x + 3, 38.5, 12, 4, 1.5), '#ffd98a', 0.85)).join('') +
    [164.6, 175.6, 186.6, 197.6, 208.6].map((x, i) => fl(rr(x, 35, i === 4 ? 9 : 3, 16), '#ff8a2a') + fl(rr(x, 40, i === 4 ? 9 : 3, 5), '#ffe0a0', 0.8)).join('') +
    [86, 95, 104, 113].map(x => fl(rr(x, 22, 6, 3.4, 0.6), '#ff8a2a')).join('') + pth('M134 30Q146 21 160 23L206 24Q214 25 219 31', '#b8683a', 3.4) + pth('M134 29.4Q146 20.4 160 22.4L206 23.4', '#f0b080', 0.9) + glow(41, 1, 5, '#ff8a2a') + slots(230, 34, 2, 11, 7, 3) + slots(230, 48, 2, 11, 7, 3) +
    txt(64, 55, 'HC-4', 5.5, '#2a0f06', 0.8) + bolt(66, 33) + bolt(150, 53) + pth('M86 60Q92 70 106 67L109 59', '#2a3038', 2) + shine(66, 27.8, 150) + shine(224, 26.8, 252) + fl(rr(253, 34, 3, 18, 1), DK),
  anchor: { rail: [80, 126, 20, 103], muz: [254, 43], mag: [140, 58], und: [189, 65] } };
})();
