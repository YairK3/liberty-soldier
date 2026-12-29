/* ===================== commendations, titles, records per mission, rank insignia =====================
   Commendations (AW_LIST): three tiers each, counted from play and never gated. Save: SAVE.aw =
     { n: { counter: total }, t: { id: tiers earned 0..3 }, s: [stratagem ids called at least once], title: id | '',
       rec: { level: [best win time s, most kills in a win, won without dying 0/1, best medal on Easy, Normal, Hard, Extreme (0..3)] } }
   (sanitised in 01-core; null = a save from before this file: awardsInit fills the counters from what the save proves and marks
   the tiers they reach as earned WITHOUT pay).
   During a mission the hooks add to AW.run (awTick / awKill, one line each at the event); awardsAfterMission (endMission) and
   awardsQuit (quitPenalty) bank it. A tier reached mid-mission shows a banner; its pay arrives when the mission is banked.
   A counter is either a key of SAVE.aw.n or a function in AW_FN that reads another part of the save.
   For other screens: awardsAfterMission(win) → G.awards, awardsNext(n), awTierCount(), awTitle(), rankInsignia(rank, prestige, size),
   rankBand(rank), vetStars(xp). View: Systems → COMMENDATIONS (awardsHtml / awardsBind); rank panel: awRankHtml. Styles: awards.css. */
const AW_CATS = [['combat', 'Combat'], ['stealth', 'Stealth'], ['strat', 'Stratagems'], ['explore', 'Exploration'], ['surv', 'Survival'], ['camp', 'Campaign'], ['world', 'Worlds'], ['arms', 'Arms']];
const AW_PAY = [1, 2, 4]; // common samples per tier; `r` on a commendation adds that many rare to tier III
const AW_NUM = ['I', 'II', 'III'];
const awN = n => Math.round(n).toLocaleString('en-US');
const awWpnK = ids => ids.reduce((s, id) => s + ((SAVE.wpn && SAVE.wpn[id] && SAVE.wpn[id].k) || 0), 0);
/* counters read from other parts of the save */
const AW_FN = {
  gold: () => { const L = new Set(Object.keys(SAVE.medals || {}).filter(k => SAVE.medals[k] === 'gold')), R = (SAVE.aw && SAVE.aw.rec) || {}; for (const k in R) if (R[k].slice(3).includes(3)) L.add(k); return L.size; }, // different missions
  best: () => (SAVE.pb && SAVE.pb.kills) || 0, // the one-mission records live in SAVE.pb (10g-stats)
  elite: () => Object.keys(SAVE.elite || {}).length, prest: () => SAVE.prestige || 0, seen: () => (SAVE.aw && SAVE.aw.s.length) || 0,
  wrifle: () => awWpnK(['rifle']), wshot: () => awWpnK(['shotgun']), wsmg: () => awWpnK(['smg']), wdmr: () => awWpnK(['dmr']),
};
/* icons: fills are the kit's tokens (B base, S shade, H highlight, K ink), coloured by the tier earned */
const AW_ICON = (() => {
  const P = (d, f = 'B') => '<path d="' + d + '" fill="' + f + '"/>', C = (x, y, r, f = 'B') => '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + f + '"/>', R = (x, y, w, h, f = 'B') => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + f + '"/>';
  const G = (t, s) => '<g transform="' + t + '">' + s + '</g>', L = (d, f = 'B', w = 3) => '<path d="' + d + '" fill="none" stroke="K" stroke-width="' + (w + 2.6) + '" stroke-linejoin="round"/><path d="' + d + '" fill="none" stroke="' + f + '" stroke-width="' + w + '" stroke-linejoin="round"/>';
  const star = (x, y, r, f = 'H') => { let d = ''; for (let i = 0; i < 10; i++) { const a = Math.PI * i / 5 - Math.PI / 2, q = i % 2 ? r * 0.44 : r; d += (i ? 'L' : 'M') + (x + Math.cos(a) * q).toFixed(1) + ' ' + (y + Math.sin(a) * q).toFixed(1); } return P(d + 'Z', f); };
  const bug = P('M24 13C31 13 35 20 35 28C35 37 30 43 24 43C18 43 13 37 13 28C13 20 17 13 24 13Z') + P('M24 5C28 5 31 8 31 13H17C17 8 20 5 24 5Z', 'S') + P('M22.7 17H25.3V40H22.7Z', 'S'), legs = L('M14 22L5 16M13 29H3M14 35L6 42M34 22L43 16M35 29H45M34 35L42 42', 'S', 2.6);
  const planet = inner => C(24, 24, 18) + inner + L('M4 32C12 42 38 34 45 15', 'H', 2.2);
  const gun = d => G('rotate(-24 24 24)', d);
  const eye = P('M3 24C10 13 38 13 45 24C38 35 10 35 3 24Z') + C(24, 24, 7.5, 'K') + C(24, 24, 4.2, 'H');
  return {
    swarm: legs + bug + L('M8 42L40 6', 'H', 3.4),
    tithe: P('M8 12L16 5H32L40 12V31L33 43H15L8 31Z') + R(12, 17, 24, 7, 'K') + R(15, 18.7, 6, 3.6, 'H') + R(27, 18.7, 6, 3.6, 'H') + R(17, 32, 14, 3, 'S') + R(17, 37, 14, 3, 'S'),
    heavy: P('M6 30C6 16 14 8 24 8C34 8 42 16 42 30L36 40H12Z') + P('M6 30L1 14L13 20ZM42 30L47 14L35 20Z', 'S') + P('M15 27L22 30L20 34L14 32ZM33 27L26 30L28 34L34 32Z', 'H') + P('M20 40L24 35L28 40V44H20Z', 'S'),
    hole: P('M2 41C7 27 14 20 24 20C34 20 41 27 46 41Z') + P('M14 41C15 33 19 29 24 29C29 29 33 33 34 41Z', 'K') + L('M15 28L33 42M33 28L15 42', 'H', 3.6) + P('M24 3L28 9V16H20V9Z', 'S'),
    weak: C(24, 24, 19) + C(24, 24, 13, 'K') + C(24, 24, 9, 'S') + star(24, 24, 7) + P('M22.5 0H25.5V9H22.5ZM22.5 39H25.5V48H22.5ZM0 22.5H9V25.5H0ZM39 22.5H48V25.5H39Z', 'H'),
    best: P('M24 2C29 12 40 16 40 29C40 39 33 46 24 46C15 46 8 39 8 29C8 22 12 19 14 13L19 19Z') + P('M24 20C27 26 33 28 33 35C33 40 29 43 24 43C19 43 15 40 15 35C15 30 21 28 24 20Z', 'H'),
    td: G('rotate(40 24 24)', P('M20 2L28 10V29H20Z', 'H') + P('M14 28H34V33H14Z', 'S') + R(20, 33, 8, 13)) + C(38, 38, 3, 'S'),
    ambush: eye + L('M8 41L40 7', 'H', 3.4),
    call: P('M5 31C5 18 13 9 24 9C35 9 43 18 43 31H33C33 24 30 20 24 20C18 20 15 24 15 31Z') + R(3, 31, 14, 9, 'S') + R(31, 31, 14, 9, 'S') + L('M17 30L31 44M31 30L17 44', 'H', 3.2),
    quiet: P('M24 4C34 4 40 11 40 21C40 27 37 30 35 34L30 45H18L13 34C11 30 8 27 8 21C8 11 14 4 24 4Z') + P('M13 20H35L32 27H16Z', 'K') + R(22, 26, 4, 15, 'H'),
    strat: R(7, 6, 34, 36) + P('M24 10L30 18H18ZM24 38L18 30H30ZM12 24L20 18V30ZM36 24L28 30V18Z', 'H'),
    strike: P('M20 1H28V12L24 20L20 12ZM7 5H13V14L10 20L7 14ZM35 5H41V14L38 20L35 14Z', 'H') + P('M24 21L29 30L39 25L35 35L46 40L34 41L36 47H12L14 41L2 40L13 35L9 25L19 30Z'),
    ally: P('M10 45L16 34H32L38 45Z', 'S') + R(20, 26, 8, 9, 'S') + P('M8 11H29L33 15V27H8Z') + R(33, 13, 13, 4, 'H') + R(33, 20, 13, 4, 'H') + C(15, 19, 3.4, 'H'),
    seen: R(3, 4, 19, 19) + R(26, 4, 19, 19, 'S') + R(3, 27, 19, 19, 'S') + R(26, 27, 19, 19) + star(12.5, 13.5, 6.5) + P('M35.5 7L42 18H29Z', 'H') + P('M12.5 43L6 32H19Z', 'H') + C(35.5, 36.5, 5.5, 'H'),
    ride: P('M9 8H30L37 14V25L32 30H13L8 25Z') + R(35, 14, 12, 5, 'S') + P('M13 13H25V20H13Z', 'H') + P('M14 30H21L17 38H22V44H8V38ZM26 30H33L36 38H40V44H26V38H30Z', 'S'),
    cache: P('M4 20H44V43H4Z') + P('M4 20L10 7H38L44 20Z', 'S') + R(4, 27, 40, 4, 'H') + R(20, 24, 8, 10, 'H'),
    poi: P('M24 2C34 2 40 9 40 18C40 29 28 37 24 46C20 37 8 29 8 18C8 9 14 2 24 2Z') + C(24, 18, 8.5, 'K') + star(24, 18, 7),
    out: P('M4 44V18H11V23H17V18H31V23H37V18H44V44Z') + R(19, 31, 10, 13, 'K') + R(23, 2, 2.6, 17, 'S') + P('M25 3H38L34 7.5L38 12H25Z', 'H'),
    opt: P('M10 3H33L41 11V45H10Z') + P('M33 3V11H41Z', 'S') + L('M16 22L20 26L27 18M16 35L20 39L27 31', 'H', 3) + R(30, 23, 7, 3, 'S') + R(30, 36, 7, 3, 'S'),
    common: P('M17 3H31V8H29V19L40 39C42 43 40 45 36 45H12C8 45 6 43 8 39L19 19V8H17Z') + P('M14 32H34L37 39C38 42 37 42 35 42H13C11 42 10 42 11 39Z', 'H'),
    rare: P('M24 2L42 13V35L24 46L6 35V13Z') + P('M24 24L42 13V35L24 46Z', 'S') + P('M24 7L35 13.5L24 20L13 13.5Z', 'H'),
    walk: P('M12 3H25L27 21L38 27C42 29 43 33 43 36H12Z') + R(10, 37, 34, 6, 'S') + P('M15 8H21V11H15ZM15 14H22V17H15ZM16 20H23V23H16Z', 'H'),
    clean: P('M24 2L42 9V24C42 35 34 42 24 46C14 42 6 35 6 24V9Z') + L('M14 24L21 31L35 15', 'H', 4.4),
    stim: G('rotate(45 24 24)', R(18, 9, 12, 24) + R(14, 4, 20, 5, 'S') + R(22, 33, 4, 12, 'H') + R(18, 18, 12, 9, 'H')) ,
    last: P('M10 45V14C10 7 16 3 24 3C32 3 38 7 38 14V45H30V38H18V45Z', 'S') + P('M20 45L22 27L18 24L22 16H27L31 23L28 27L30 45Z', 'H') + C(24.5, 11.5, 3.6, 'H'),
    fall: P('M24 4C34 4 41 11 41 21C41 27 38 30 35 32V40H13V32C10 30 7 27 7 21C7 11 14 4 24 4Z') + C(17, 21, 4.6, 'K') + C(31, 21, 4.6, 'K') + P('M24 26L27 32H21Z', 'K') + R(17, 40, 4, 5, 'S') + R(22, 40, 4, 5, 'S') + R(27, 40, 4, 5, 'S'),
    civ: C(16, 13, 6.5) + P('M5 40C5 28 9 22 16 22C23 22 27 28 27 40Z') + C(33, 18, 5.4, 'S') + P('M24 42C24 32 27 26 33 26C39 26 43 32 43 42Z', 'S') + star(16, 32, 5),
    win: P('M4 33L13 24L33 21L45 28V34L34 37H12Z') + P('M33 23L41 28L33 29Z', 'H') + P('M10 24L6 12H13L19 23Z', 'S') + P('M20 38H28L24 46Z', 'H'),
    sector: P('M24 2L30 17L46 18L34 28L38 44L24 35L10 44L14 28L2 18L18 17Z') + C(24, 24, 7, 'K') + C(24, 24, 4.6, 'H'),
    gold: P('M10 2H20L24 13L28 2H38L30 20H18Z', 'S') + C(24, 31, 14.5) + C(24, 31, 10.5, 'K') + star(24, 31, 9.5),
    hard: P('M24 3L45 15V22L24 10L3 22V15Z') + P('M24 16L45 28V35L24 23L3 35V28Z', 'H') + P('M24 29L38 37V44L24 36L10 44V37Z', 'S'),
    ext: P('M24 2L31 14L45 12L38 24L45 36L31 34L24 46L17 34L3 36L10 24L3 12L17 14Z') + C(24, 23, 8.5, 'H') + C(20.8, 22, 2, 'K') + C(27.2, 22, 2, 'K') + R(21, 28, 6, 4.6, 'H'),
    elite: P('M20 18H28V44H20Z') + R(14, 42, 20, 4, 'S') + P('M24 1C29 7 30 10 30 13C30 17 27 19 24 19C21 19 18 17 18 13C18 10 20 8 24 1Z', 'H') + L('M8 8L13 12M4 19H11M40 8L35 12M44 19H37', 'S', 2.4),
    prest: P('M24 5C34 5 43 13 43 24L47 24L40 33L33 24H37C37 17 31 11 24 11Z') + P('M24 43C14 43 5 35 5 24H1L8 15L15 24H11C11 31 17 37 24 37Z', 'S') + star(24, 24, 9),
    hive: planet(P('M14 16L18 9H26L30 16L26 23H18ZM28 28L31 23H37L40 28L37 33H31Z', 'S')),
    ash: planet(P('M24 14L34 34H14Z', 'S') + P('M24 14L27.5 21L24 24L20.5 21Z', 'H')),
    frost: planet(P('M22.6 11H25.4V37H22.6Z', 'H') + G('rotate(60 24 24)', P('M22.6 11H25.4V37H22.6Z', 'H')) + G('rotate(120 24 24)', P('M22.6 11H25.4V37H22.6Z', 'H'))),
    worm: P('M4 45C4 33 12 33 12 22C12 10 18 4 27 4C37 4 43 11 43 20C43 28 37 32 31 30L28 25C33 25 35 23 35 20C35 15 32 12 27 12C22 12 20 16 20 22C20 34 14 36 14 45Z') + P('M31 30L34 22L37 28L41 23L40 32L35 35Z', 'H') + P('M12 21L20 24M10 30L18 32M6 37L15 40', 'S') + C(29, 9, 2.4, 'H'),
    esch: P('M8 26V12L16 17V12L24 17V4H30V17H36L41 26Z') + R(5, 25, 38, 7, 'S') + P('M10 32H16L12 45H4ZM22 32H28V45H21ZM34 32H39L45 45H37Z') + R(13, 21, 6, 3, 'H') + R(24, 21, 6, 3, 'H'),
    cantor: P('M7 27C7 14 14 7 24 7C34 7 41 14 41 27C41 35 36 41 31 43H17C12 41 7 35 7 27Z') + P('M14 25H34C34 35 30 39 24 39C18 39 14 35 14 25Z', 'K') + P('M16 26L19 32L22 26ZM26 26L29 32L32 26Z', 'H') + L('M4 13C1 9 1 6 4 2M44 13C47 9 47 6 44 2', 'S', 2.4),
    rifle: gun(P('M1 19H31V26H14L10 34H3L6 26H1Z') + R(31, 20, 15, 3.4, 'S') + P('M18 26H24L22 35H16Z', 'S') + R(14, 14, 12, 4, 'H')),
    shotgun: gun(P('M1 21L12 19H30V26H14L6 32H1Z') + R(30, 18.5, 16, 3.4) + R(30, 23.5, 16, 3.4, 'S') + R(24, 24, 9, 5, 'H')) + R(32, 36, 5, 9, 'H') + R(40, 36, 5, 9, 'H'),
    smg: gun(P('M10 17H36V25H10Z') + R(36, 19, 8, 3.4, 'S') + P('M23 25H29V38H23Z', 'H') + P('M12 25H18L16 33H11Z', 'S') + R(2, 18, 8, 3, 'S')),
    dmr: gun(P('M1 22H30V28H13L9 34H2L4 28H1Z') + R(30, 23, 17, 2.8, 'S') + R(12, 14, 16, 5.4, 'H') + P('M20 28H25L24 33H19Z', 'S')),
    side: gun(P('M8 15H42V24H25L20 40H10L14 24H8Z') + R(12, 17.5, 16, 2.6, 'H') + P('M13 27H19L16 37H12Z', 'S')),
    supp: gun(P('M2 16H28V31H2Z') + R(28, 18, 18, 4.4, 'S') + R(28, 24.6, 18, 4.4, 'S') + R(6, 31, 8, 8, 'S') + P('M7 20H20V23H7ZM7 25H20V28H7Z', 'H')),
    nade: P('M24 16C34 16 40 22 40 31C40 40 33 46 24 46C15 46 8 40 8 31C8 22 14 16 24 16Z') + R(18, 7, 12, 9, 'S') + P('M30 7L43 13L40 20L34 14H30Z', 'H') + C(13, 9, 5, 'S') + C(13, 9, 2, 'K') + R(12, 29, 24, 4, 'H'),
    fist: P('M8 20H36L42 26V36L34 44H14L8 38Z') + P('M8 20V12H15V20ZM16 20V9H23V20ZM24 20V9H31V20ZM32 20V12H38V22Z') + P('M8 26H27V33H16V30H8Z', 'S') + P('M41 4L43 11L47 13L41 15Z', 'H'),
  };
})();
/* id, category, name, counter, goals, text ('#' = the goal), title [name, tier that grants it], rare on tier III, icon (default: id), nopay */
const AW_LIST = [
  ['swarm', 'combat', 'Pest Control', 'swarm', [300, 2000, 8000], 'Kill # of the Swarm', ['Hivebreaker', 3]],
  ['tithe', 'combat', 'Past Due', 'tithe', [200, 1200, 5000], 'Destroy # Tithe units', ['Unpaid Debt', 3]],
  ['heavy', 'combat', 'Heavy Lifting', 'heavy', [25, 150, 600], 'Bring down # heavy units', ['Big Game', 2], 1],
  ['hole', 'combat', 'Plugged', 'hole', [25, 120, 500], 'Seal # bug holes or factory vents', ['Hole Plugger', 2]],
  ['weak', 'combat', 'Soft Spot', 'weak', [20, 120, 500], 'Kill # enemies through a weak spot'],
  ['best', 'combat', 'Busy Morning', 'best', [100, 175, 300], 'Kill # enemies in one mission'],
  ['td', 'stealth', 'Quiet Hands', 'td', [10, 60, 250], 'Make # silent takedowns', ['Whisper', 2]],
  ['ambush', 'stealth', 'Never Saw It', 'ambush', [25, 150, 600], 'Shoot dead # enemies that had not noticed you'],
  ['call', 'stealth', 'Dropped Call', 'call', [5, 30, 120], 'Stop # calls for help'],
  ['quiet', 'stealth', 'Nobody Was Here', 'quiet', [3, 15, 60], 'Finish # objectives before anyone spots you', ['Nobody', 3]],
  ['strat', 'strat', 'On the Line', 'strat', [40, 300, 1200], 'Call in # stratagems', ['Dial Tone', 2]],
  ['strike', 'strat', 'Falling Sky', 'strike', [75, 600, 2500], 'Kill # enemies with strikes and mines', ['Bad Weather', 3]],
  ['ally', 'strat', 'Hired Help', 'ally', [50, 400, 1500], 'Let sentries and drones kill # enemies', ['Delegator', 2]],
  ['ride', 'strat', 'Heavier Boots', 'ride', [25, 200, 800], 'Kill # enemies from a walker, rover or gun nest'],
  ['seen', 'strat', 'Full Catalogue', 'seen', [10, 20, 32], 'Use # different stratagems', ['Quartermaster', 3], 1],
  ['cache', 'explore', 'Finders Keepers', 'cache', [15, 80, 300], 'Open # supply caches', ['Magpie', 2]],
  ['poi', 'explore', 'Off the Route', 'poi', [5, 30, 120], 'Clear # points of interest'],
  ['out', 'explore', 'Trespasser', 'out', [5, 30, 120], 'Clear # enemy installations', ['Trespasser', 2]],
  ['opt', 'explore', 'Side Work', 'opt', [3, 15, 60], 'Finish # optional objectives'],
  ['common', 'explore', 'Deep Pockets', 'common', [50, 300, 1200], 'Bring home # common samples'],
  ['rare', 'explore', 'Fragile Goods', 'rare', [5, 40, 150], 'Bring home # rare samples'],
  ['walk', 'explore', 'Boots on the Ground', 'walk', [10000, 75000, 300000], 'Walk # km', ['Long Walker', 2]],
  ['clean', 'surv', 'Not Today', 'clean', [3, 15, 60], 'Win # missions without dying', ['Untouched', 3], 1],
  ['stim', 'surv', 'Field Medicine', 'stim', [20, 120, 500], 'Use # stims'],
  ['last', 'surv', 'Last One Out', 'last', [1, 5, 20], 'Win # missions on your final life', ['Last One Out', 1]],
  ['civ', 'surv', 'Everyone Home', 'civ', [20, 80, 250], 'Evacuate # colonists', ['Shepherd', 2]],
  ['fall', 'surv', 'Back in the Pod', 'fall', [10, 50, 200], 'Die # times and go again', ['Frequent Faller', 3], 0, 0, 1],
  ['win', 'camp', 'Round Trip', 'win', [5, 30, 120], 'Win # missions', ['Lifer', 3]],
  ['sector', 'camp', 'Free Sky', 'sector', [1, 3, 8], 'Liberate # sectors', ['Liberator', 1], 1],
  ['gold', 'camp', 'Gold Standard', 'gold', [1, 6, 12], 'Earn gold on # different missions', ['Gold Standard', 3], 1],
  ['hard', 'camp', 'The Hard Way', 'hard', [3, 15, 60], 'Win # missions on Hard or Extreme', 0, 1],
  ['ext', 'camp', 'Unreasonable', 'ext', [1, 8, 30], 'Win # missions on Extreme', ['Unreasonable', 2], 1],
  ['elite', 'camp', 'One Candle', 'elite', [1, 3, 8], 'Clear Last Light on # planets', ['Last Light', 1], 1],
  ['prest', 'camp', 'Twice Sworn', 'prest', [1, 3, 10], 'Prestige # times', ['Twice Sworn', 1], 1],
  ['hive', 'world', 'Hive Worlds', 'hive', [2, 10, 40], 'Win # missions on hive planets'],
  ['ash', 'world', 'Ash Worlds', 'ash', [2, 10, 40], 'Win # missions on ash planets'],
  ['frost', 'world', 'Frost Worlds', 'frost', [2, 10, 40], 'Win # missions on frost planets'],
  ['cantor', 'world', 'Out of Tune', 'cantor', [1, 5, 20], 'Kill # Cantors'],
  ['worm', 'world', 'Choir Silenced', 'worm', [1, 3, 8], 'Kill the Diapason # times', ['Choirbreaker', 1], 1],
  ['esch', 'world', 'Foreclosure', 'esch', [1, 3, 8], 'Destroy the Escheat # times', ['Foreclosed', 1], 1],
  ['rifle', 'arms', 'AR-7 Rifle', 'wrifle', [150, 800, 3000], 'Reach # proficiency with the AR-7'],
  ['shotgun', 'arms', 'SG-8 Scattergun', 'wshot', [150, 800, 3000], 'Reach # proficiency with the SG-8'],
  ['smg', 'arms', 'SMG-9 Ranger', 'wsmg', [150, 800, 3000], 'Reach # proficiency with the SMG-9'],
  ['dmr', 'arms', 'MR-3 Marksman', 'wdmr', [150, 800, 3000], 'Reach # proficiency with the MR-3', ['Deadeye', 3]],
  ['side', 'arms', 'Plan B', 'side', [40, 250, 1000], 'Kill # enemies with a sidearm'],
  ['supp', 'arms', 'Special Delivery', 'supp', [100, 800, 3000], 'Kill # enemies with support weapons'],
  ['nade', 'arms', 'Pull and Pray', 'nade', [40, 300, 1200], 'Kill # enemies with throwables'],
  ['fist', 'arms', 'Too Close', 'fist', [20, 120, 500], 'Kill # enemies in melee', ['Knuckles', 2]],
].map(a => ({ id: a[0], cat: a[1], name: a[2], key: a[3], goals: a[4], text: a[5], title: a[6] || null, r: a[7] || 0, icon: a[8] || a[0], nopay: !!a[9] }));
const AW_BY = Object.fromEntries(AW_LIST.map(d => [d.id, d]));
const AW_TIERS = AW_LIST.length * 3;
const AW = { run: {}, at: {}, told: {}, toastT: 0, toasts: 0, cur: null }; // run = this mission's counts, at = the run count at which a counter's next tier lands

const awFresh = () => ({ n: {}, t: {}, s: [], title: '', rec: {} });
/* a save without SAVE.aw: fill in what it can prove. Everything already reached counts as earned but pays nothing. */
function awardsInit() {
  if (SAVE.aw) return SAVE.aw;
  const a = SAVE.aw = awFresh(), n = a.n, M = SAVE.medals || {}, lv = Object.keys(M).map(Number);
  const tithe = lv.filter(l => campPath(l)).length, share = lv.length ? 1 - tithe / lv.length : SAVE.best > 1 ? 0.5 : 1; // kills were never split by faction: go by the planets won
  n.swarm = Math.round((SAVE.kills || 0) * share); n.tithe = (SAVE.kills || 0) - n.swarm;
  n.win = SAVE.wins || 0; n.fall = SAVE.deaths || 0; n.clean = lv.filter(l => M[l] === 'gold').length; // a gold medal means no deaths
  for (const l of lv) { const k = PALETTES[(l - 1) % PALETTES.length].deco; n[k] = (n[k] || 0) + 1; }
  n.sector = Math.max(0, (SAVE.sector || 1) - 1);
  const p = SAVE.war && SAVE.war.v === 2 && SAVE.war.s === SAVE.sector ? SAVE.war.p : [];
  n.worm = n.sector + (p[CAMP_N - 1] >= 100 ? 1 : 0); n.esch = n.sector + (p[CAMP_N * 2 - 1] >= 100 ? 1 : 0);
  n.common = SAVE.samples.c; n.rare = SAVE.samples.r; // at least what is banked plus what was spent
  const spent = c => { if (c) { n.common += c.c || 0; n.rare += c.r || 0; } };
  if (!DEV) { for (const id of SAVE.unlocked || []) spent(UNLOCK_COST[id]); for (const id in SAVE.ship) for (let i = 0; i < SAVE.ship[id]; i++) spent(SHIP_TIER_COST[i]); }
  n.star = Math.min(99, vetStars(SAVE.xp));
  awGrant(false);
  return a;
}
/* ---------- counting ---------- */
const awOn = () => !(G.tut || G.range || G.arcade || G.daily || G.settled);
const awRaw = key => AW_FN[key] ? AW_FN[key]() : (SAVE.aw && SAVE.aw.n[key]) || 0;
const awVal = d => awRaw(d.key);
const awTier = id => (SAVE.aw && SAVE.aw.t[id]) || 0;
function awTierCount() { let n = 0; for (const d of AW_LIST) n += awTier(d.id); return n; }
/* from startMission: a new mission starts counting at zero */
function awardsStart() {
  awardsInit(); AW.run = {}; AW.at = {}; AW.told = {}; AW.toasts = 0; AW.toastT = -99; G.awards = null;
  for (const d of AW_LIST) { const t = awTier(d.id); if (t < 3 && !AW_FN[d.key]) AW.at[d.key] = Math.max(1, d.goals[t] - awRaw(d.key)); }
}
/* one event: called from the game code at the moment it happens */
function awTick(key, n = 1) {
  if (!awOn()) return;
  const v = AW.run[key] = (AW.run[key] || 0) + n;
  if (v >= AW.at[key]) awToast(key);
}
function awToast(key) { // rare on purpose: two per mission at most, a tier once; the rest wait for the results
  AW.at[key] = Infinity;
  if (AW.toasts >= 2 || G.time - AW.toastT < 20 || G.state !== 'play') return;
  const d = AW_LIST.find(x => x.key === key); if (!d) return;
  AW.toasts++; AW.toastT = G.time;
  const t = awTier(d.id), w = awPay(d, t); // paid when the mission is banked; anything about the mission itself outranks it (10h-alerts)
  moment({ k: 'award', rank: 1.5, icon: awIcon(d, t + 1), label: 'Commendation earned', title: d.name + ' ' + AW_NUM[t], sub: awText(d, t), life: 3.4, gains: w.c ? ['+' + w.c + ' sample' + (w.c > 1 ? 's' : '') + (w.r ? ' · +' + w.r + ' rare' : '')] : null }); AU.play('sting');
}
/* every enemy that dies (from damageAlien, before the primary's own bookkeeping clears G.attB) */
function awKill(a, kind, weak, quiet) {
  if (a.tut || a.rangeDummy || !awOn()) return;
  awTick(a.d.mach ? 'tithe' : 'swarm');
  const src = G.blastSrc || '';
  if (G.ally) { if (!quiet && src !== 'a meteor') awTick('ally'); return; } // quiet = a fire whirl or a geyser did it
  if (tdHeavy(a) || a.type === 'spewer') awTick('heavy');
  if (G.tdQuiet) { awTick('td'); awTick('fist'); return; }
  if (weak) awTick('weak'); else if (kind === 'crit') awTick('ambush');
  const p = G.player;
  if (G.awArea || /stratagem|orbital|gas explosion|a mine|Sunder/.test(src)) awTick('strike');
  else if (/^your [A-Z]/.test(src)) awTick('nade');
  else if (quiet || /blowing up|crash|charge$|tower$/.test(src)) return; // burning, wrecks: nobody's weapon
  else if (p.mech || p.car || p.emp) awTick('ride');
  else if (p.swing === 0.2 && !src) awTick('fist'); // set by meleeAttack this very step
  else if (!G.attB) awTick(p.cur === 2 ? 'side' : p.cur === 1 ? 'supp' : 'prim');
}
function awCalled(id) { awTick('strat'); if (!awOn()) return; awardsInit(); if (SAVE.aw.s.length < 60 && !SAVE.aw.s.includes(id)) SAVE.aw.s.push(id); }
/* ---------- banking ---------- */
function awBank() {
  const a = awardsInit(), r = AW.run, E = G.world && G.world.evac;
  r.td = G.takedowns || r.td || 0; r.call = G.interruptions || 0; r.quiet = (G.quietObjectives || 0) + Number(!!G.quietOptional);
  r.poi = G.poiDone || 0; r.out = G.outDone || 0; r.opt = G.optDone ? 1 : 0; r.fall = G.deaths || 0; r.civ = (E && E.saved) || 0;
  for (const k in r) if (r[k] && k !== 'prim') a.n[k] = Math.round((a.n[k] || 0) + r[k]);
  AW.run = {};
}
/* marks every tier the counters have reached; pay = false only for the backfill of an old save */
function awGrant(pay) {
  const a = SAVE.aw, out = [];
  for (const d of AW_LIST) {
    const v = awVal(d);
    for (let t = awTier(d.id); t < 3 && v >= d.goals[t]; t++) {
      a.t[d.id] = t + 1;
      if (!pay) continue;
      const w = awPay(d, t);
      SAVE.samples.c += w.c; SAVE.samples.r += w.r;
      out.push({ id: d.id + (t + 1), name: d.name + ' ' + AW_NUM[t], text: awText(d, t) + (d.title && d.title[1] === t + 1 ? ' · New title: ' + d.title[0] : ''), icon: awIcon(d, t + 1), pay: w });
    }
  }
  return out;
}
const awPay = (d, t) => d.nopay ? { c: 0, r: 0 } : { c: AW_PAY[t], r: t === 2 ? d.r : 0 };
const awText = (d, t) => d.text.replace('#', awN(d.key === 'walk' ? d.goals[t] / 1000 : d.goals[t])).replace(/^(.* )1 (times|missions|sectors|planets|Cantors|different missions)$/, (m, a, w) => a + ({ times: 'once', missions: 'a mission', sectors: 'a sector', planets: 'one planet', Cantors: 'a Cantor', 'different missions': 'a mission' })[w]).replace(' 1 missions', ' a mission');
/* endMission, once, before the save is written */
function awardsAfterMission(win) {
  if (G.range || G.arcade || G.tut || G.daily) { G.awards = []; return G.awards; }
  if (AW.done === G.world) return G.awards || []; // once per drop
  AW.done = G.world;
  awBank();
  const a = SAVE.aw, n = a.n, up = k => { n[k] = (n[k] || 0) + 1; };
  if (win) {
    up('win'); up(G.world.pal.deco);
    if (!G.deaths) up('clean');
    if (G.departed || (G.deaths > 0 && G.lives === 0)) up('last');
    if (G.diffIdx >= 2) up('hard');
    if (G.diffIdx >= 3) up('ext');
    if (G.libDone) up('sector');
    if (G.earn) { n.common = (n.common || 0) + G.earn.c; n.rare = (n.rare || 0) + G.earn.r; }
    const r = a.rec[G.level] || [0, 0, 0, 0, 0, 0, 0], tm = Math.max(1, Math.floor(G.clock || 0));
    r[0] = r[0] ? Math.min(r[0], tm) : tm; r[1] = Math.max(r[1], G.kills); if (!G.deaths) r[2] = 1;
    r[3 + G.diffIdx] = Math.max(r[3 + G.diffIdx], AW_MED[G.medal] || 0);
    a.rec[G.level] = r;
  }
  n.star = Math.min(1e6, (n.star || 0) + Math.max(0, vetStars(SAVE.xp) - vetStars(SAVE.xp - (G.xpGain || 0))));
  G.awards = awGrant(true);
  return G.awards;
}
/* restarting or abandoning keeps what was counted (from quitPenalty) */
function awardsQuit() {
  if (!awOn() || AW.done === G.world || !SAVE.aw || !Object.keys(AW.run).length) return;
  AW.done = G.world; awBank(); awGrant(true); saveGame();
}
/* the n closest unfinished commendations, for the results screen and the view */
function awardsNext(n) {
  awardsInit();
  return AW_LIST.filter(d => awTier(d.id) < 3 && !(d.key === 'elite' && SAVE.best <= 10) && !(d.key === 'prest' && vetRank() < VET_MAX))
    .map(d => { const t = awTier(d.id), of = d.goals[t]; return { d, t, at: Math.min(of, awVal(d)), of }; })
    .sort((x, y) => y.at / y.of - x.at / x.of || x.t - y.t).slice(0, n)
    .map(o => ({ id: o.d.id, name: o.d.name + ' ' + AW_NUM[o.t], text: awText(o.d, o.t), icon: awIcon(o.d, o.t), at: o.d.key === 'walk' ? Math.floor(o.at / 1000) : o.at, of: o.d.key === 'walk' ? o.of / 1000 : o.of }));
}
const AW_MED = { bronze: 1, silver: 2, gold: 3 }, AW_MEDN = ['', 'bronze', 'silver', 'gold'];

/* ---------- icons ---------- */
const AW_FAM = [{ c: '#7c8798', s: '#475061', h: '#c3ccd8' }, { c: '#cf8648', s: '#7d4a22', h: '#fff0e2' }, { c: '#bccadb', s: '#64748b', h: '#ffffff' }, { c: '#f5b82e', s: '#97690c', h: '#fff8e2' }]; // none, bronze, silver, gold
function awIcon(d, tier, size) { return MENU_ART.iconSvg(AW_ICON[d.icon], AW_FAM[tier], { size: size || 48, title: d.name }, 'aw'); }

/* ---------- titles ---------- */
const AW_TITLES = AW_LIST.filter(d => d.title);
const awTitleOk = id => !!(AW_BY[id] && AW_BY[id].title && (DEV || awTier(id) >= AW_BY[id].title[1]));
/* the chosen title, else the name of the rank band */
function awTitle() { const id = SAVE.aw && SAVE.aw.title; return id && awTitleOk(id) ? AW_BY[id].title[0] : rankBand(vetRank()).name; }

/* ---------- veteran rank: bands, insignia, stars past the last rank ---------- */
const RANK_BANDS = [
  { r: 1, name: 'Recruit', c: '#8792a4', d: '#3a4351' }, { r: 5, name: 'Trooper', c: '#cf8648', d: '#5e371a' }, { r: 9, name: 'Sergeant', c: '#c6d3e2', d: '#48566a' },
  { r: 13, name: 'Lieutenant', c: '#54b9f0', d: '#174d70' }, { r: 17, name: 'Commander', c: '#f5b82e', d: '#6d4c0b' }, { r: 20, name: 'Oathbearer', c: '#ffd76a', d: '#8a2f1c' },
];
function rankBand(rank) { let b = RANK_BANDS[0]; for (const x of RANK_BANDS) if (rank >= x.r) b = x; return b; }
const VET_FULL = (() => { let s = 0; for (let r = 1; r < VET_MAX; r++) s += xpForRank(r); return s; })(), VET_STAR = 2500; // XP past the last rank: a service star each
function vetStars(xp) { return Math.max(0, Math.floor((xp - VET_FULL) / VET_STAR)); }
/* a plate per band with one chevron per step inside it; wings from Lieutenant, a star at the top; prestige stars along the foot */
function rankInsignia(rank, prestige, size) {
  const b = rankBand(rank), i = RANK_BANDS.indexOf(b), step = rank - b.r + 1, top = i === 5, id = 'ri' + rank + '-' + (AW.uid = (AW.uid || 0) + 1);
  let s = '<svg class="rk-ins" viewBox="0 0 48 48" width="' + (size || 48) + '" height="' + (size || 48) + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + b.name + ', rank ' + rank + '">' +
    '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + b.d + '"/><stop offset="1" stop-color="#0b0e13"/></linearGradient></defs>';
  if (i >= 3) s += '<path d="M9 13L0 9L3 17L0 18L4 24L2 25L9 33ZM39 13L48 9L45 17L48 18L44 24L46 25L39 33Z" fill="' + b.c + '" stroke="#0a0c0f" stroke-width="1.4" stroke-linejoin="round"/>';
  s += '<path d="M24 1.5L40 7.5V27C40 36 33 42 24 46.5C15 42 8 36 8 27V7.5Z" fill="url(#' + id + ')" stroke="' + b.c + '" stroke-width="2.4" stroke-linejoin="round"/>';
  const starD = (x, y, r) => { let d = ''; for (let k = 0; k < 10; k++) { const a = Math.PI * k / 5 - Math.PI / 2, q = k % 2 ? r * 0.44 : r; d += (k ? 'L' : 'M') + (x + Math.cos(a) * q).toFixed(1) + ' ' + (y + Math.sin(a) * q).toFixed(1); } return d + 'Z'; };
  if (top) s += '<path d="' + starD(24, 21, 13) + '" fill="' + b.c + '"/><path d="' + starD(24, 21, 5.5) + '" fill="#8a2f1c"/>';
  else {
    const y0 = i >= 4 ? 20 : 13; if (i >= 4) s += '<path d="' + starD(24, 12, 6.5) + '" fill="' + b.c + '"/>';
    for (let k = 0; k < step; k++) { const y = y0 + k * 6.2; s += '<path d="M14 ' + (y + 5) + 'L24 ' + y + 'L34 ' + (y + 5) + 'V' + (y + 8.6) + 'L24 ' + (y + 3.6) + 'L14 ' + (y + 8.6) + 'Z" fill="' + b.c + '"/>'; }
  }
  const n = Math.min(5, prestige | 0);
  for (let k = 0; k < n; k++) s += '<path d="' + starD(24 + (k - (n - 1) / 2) * 7.6, 41, 4.6) + '" fill="#fff" stroke="#0a0c0f" stroke-width="1.2"/>';
  return s + '</svg>';
}
/* the header's rank plate (10d-term teleHtml): insignia, rank, title and progress */
function awRankTele(r, max, xp) {
  return '<div class="t-rank rk" data-tip="' + TERM.esc(awTitle() + ' · ' + (max ? 'top rank' : r.into + ' / ' + r.need + ' XP to rank ' + (r.rank + 1))) + '">' + rankInsignia(r.rank, SAVE.prestige, 34) +
    '<b>' + (SAVE.prestige ? 'P' + SAVE.prestige + ' · ' : '') + 'Rank ' + r.rank + '</b><small>' + TERM.esc(awTitle()) + '</small><i><u style="width:' + Math.round(xp * 100) + '%"></u></i></div>';
}
/* the rank half of the Service Record (Systems → Settings); the prestige button stays in 10f-bridge */
function awRankHtml(r, max) {
  const next = VET_PERKS.find(p => p.r > r.rank), over = Math.max(0, SAVE.xp - VET_FULL), into = over % VET_STAR, stars = (SAVE.aw && SAVE.aw.n.star) || 0;
  const lead = max ? 'Top rank. Prestige for +5% samples, or stay and collect service stars.' : (r.need - r.into) + ' XP to rank ' + (r.rank + 1);
  return '<div class="rk-top">' + rankInsignia(r.rank, SAVE.prestige, 84) + TERM.titleBlock((SAVE.prestige ? 'Prestige ' + SAVE.prestige + ' · ' : '') + rankBand(r.rank).name, 'Rank <b>' + r.rank + '</b>' + (awTitle() !== rankBand(r.rank).name ? '<span class="rk-ttl">' + TERM.esc(awTitle()) + '</span>' : ''), lead) + '</div>' +
    '<div class="sys-xp">' + TERM.ticks(max ? into / VET_STAR : r.into / r.need, 20) + '<b>' + (max ? into + ' / ' + VET_STAR + ' XP' : r.into + ' / ' + r.need + ' XP') + '</b></div>' +
    '<div class="rk-next"><span class="rk-nk">' + (next ? 'Next perk' : max ? 'Next star' : 'Next up') + '</span><b>' + (next ? next.text : max ? 'Service star ' + (stars + 1) : 'Prestige and the Oathbearer insignia') + '</b><em>' + (next ? 'Rank ' + next.r : max ? stars + ' earned' : 'Rank ' + VET_MAX) + '</em></div>' +
    '<ol class="rk-road" aria-label="Rank perks">' + VET_PERKS.map(p => '<li class="' + (r.rank >= p.r ? 'on' : p === next ? 'nx' : '') + '" data-tip="' + TERM.esc('Rank ' + p.r + ' · ' + p.text) + '"><b>R' + p.r + '</b><span>' + p.text.replace('Stratagem cooldowns', 'Cooldowns').replace('Reinforcements recharge 10% faster', 'Reinforce +10%') + '</span></li>').join('') + '</ol>' +
    '<button class="t-btn slate wide" id="awOpen" data-nav><b>Commendations · ' + awTierCount() + ' / ' + AW_TIERS + '</b></button>';
}

/* ---------- the COMMENDATIONS tab ---------- */
const awPayHtml = w => (w.c ? '<span class="aw-pay">' + TERM.glyph('sample-c') + w.c + '</span>' : '') + (w.r ? '<span class="aw-pay r">' + TERM.glyph('sample-r') + w.r + '</span>' : '');
const awAmt = (d, v) => awN(d.key === 'walk' ? Math.floor(v / 100) / 10 : v);
function awCardHtml(d) {
  const t = awTier(d.id), done = t >= 3, g = d.goals[Math.min(t, 2)], v = done ? Math.max(g, awVal(d)) : Math.min(g, awVal(d));
  return '<button class="aw-card t' + t + (AW.cur === d.id ? ' on' : '') + '" data-aw="' + d.id + '" data-nav>' + awIcon(d, t, 44) +
    '<span class="aw-cb"><b>' + d.name + '<span class="aw-pips" aria-label="' + t + ' of 3 tiers">' + [1, 2, 3].map(i => '<i class="' + (t >= i ? 'on t' + i : '') + '"></i>').join('') + '</span></b>' +
    '<small>' + awText(d, Math.min(t, 2)) + '</small>' +
    '<span class="aw-pr">' + TERM.ticks(done ? 1 : v / g, 16) + '<em>' + (done ? 'Complete' : awAmt(d, v) + ' / ' + awAmt(d, g)) + '</em></span></span></button>';
}
function awDetailHtml(id) {
  const d = AW_BY[id], t = awTier(id), v = awVal(d), T = d.title;
  return '<div class="aw-dh">' + awIcon(d, t, 76) + TERM.titleBlock(AW_CATS.find(c => c[0] === d.cat)[1], d.name, t >= 3 ? 'All three tiers earned. Total ' + awAmt(d, v) + '.' : awAmt(d, v) + ' so far, ' + awAmt(d, Math.max(0, d.goals[t] - v)) + ' to tier ' + AW_NUM[t] + '.') + '</div>' +
    '<ul class="aw-tiers">' + d.goals.map((g, i) => '<li class="' + (t > i ? 'on' : t === i ? 'nx' : '') + '"><i class="t' + (i + 1) + '">' + (t > i ? TERM.CHECK : AW_NUM[i]) + '</i><span>' + awText(d, i) + (T && T[1] === i + 1 ? '<small>Title · ' + T[0] + '</small>' : '') + '</span>' + awPayHtml(awPay(d, i)) + '</li>').join('') + '</ul>';
}
function awTitlesHtml() {
  const cur = (SAVE.aw && awTitleOk(SAVE.aw.title) && SAVE.aw.title) || '', own = AW_TITLES.filter(d => awTitleOk(d.id));
  return TERM.div('Title', own.length + ' of ' + AW_TITLES.length + ' earned') + '<div class="aw-titles" role="radiogroup" aria-label="Title">' +
    [['', rankBand(vetRank()).name]].concat(own.map(d => [d.id, d.title[0]])).map(([id, n]) => '<button data-title="' + id + '" role="radio" aria-checked="' + (id === cur) + '" class="' + (id === cur ? 'on' : '') + '" data-nav>' + n + '</button>').join('') +
    (own.length ? '' : '<small>Commendations with a title are marked in their tier list.</small>') + '</div>';
}
function awRecordsHtml() {
  const R = (SAVE.aw && SAVE.aw.rec) || {}, M = SAVE.medals || {}, base = warBase(SAVE.sector || 1), L = new Set();
  for (let i = 0; i < CAMP_N * 2; i++) L.add(base + i);
  for (const k of Object.keys(R).concat(Object.keys(M))) L.add(+k);
  const now = [...L].filter(l => l >= base).sort((a, b) => a - b), old = [...L].filter(l => l < base).sort((a, b) => b - a);
  const row = l => {
    const r = R[l], med = M[l] || '', seen = r || med;
    return '<tr class="' + (seen ? '' : 'no') + '"><th scope="row"><span>M' + String(l).padStart(2, '0') + '</span>' + TERM.esc(seen || l <= SAVE.best ? planetName(l) : 'Not visited') + '</th><td>' + (r && r[0] ? fmtTime(r[0]) : '–') + '</td><td>' + (r && r[1] ? r[1] : '–') + '</td><td>' + (r && r[2] || med === 'gold' ? '<b class="up">Yes</b>' : '–') + '</td>' +
      '<td class="aw-md">' + (r && r.slice(3).some(Boolean) ? r.slice(3).map((m, i) => '<i class="' + AW_MEDN[m] + '" data-tip="' + DIFFS[i].name + ' · ' + (AW_MEDN[m] || 'no win') + '">' + DIFFS[i].name[0] + '</i>').join('') : med ? '<i class="' + med + ' any" data-tip="Won before medals were kept per difficulty">' + med + '</i>' : r ? '' : '–') + '</td></tr>';
  };
  const head = '<thead><tr><th>Mission</th><th>Time</th><th>Kills</th><th data-tip="Won without dying">Clean</th><th data-tip="Best medal on Easy, Normal, Hard and Extreme">Medals</th></tr></thead>';
  return '<table class="aw-rec">' + head + '<tbody>' + now.map(row).join('') + '</tbody></table>' + (old.length ? TERM.div('Earlier sectors') + '<table class="aw-rec">' + head + '<tbody>' + old.map(row).join('') + '</tbody></table>' : '');
}
function awTotalsHtml() {
  const n = awardsInit().n, k = (n.swarm || 0) + (n.tithe || 0);
  return '<div class="sys-stats aw-tot">' + [['Enemies killed', awN(k)], ['Missions won', awN(n.win || 0)], ['Won clean', awN(n.clean || 0)], ['Holes sealed', awN(n.hole || 0)], ['Stratagems', awN(n.strat || 0)], ['Takedowns', awN(n.td || 0)], ['Samples', awN((n.common || 0) + (n.rare || 0))], ['Km walked', awN((n.walk || 0) / 1000)]].map(([a, b]) => TERM.kv(a, b)).join('') + '</div>';
}
/* the best of any one mission: SAVE.pb, kept by 10g-stats */
function awBestsHtml() {
  const b = SAVE.pb || {}, u = t => '<small>' + t + '</small>';
  return '<div class="sys-stats aw-tot aw-pbs">' + [['Longest streak', b.streak && '×' + b.streak], ['Most kills', b.kills && awN(b.kills)], ['Biggest blast', b.blast && b.blast + u('kills')], ['Silent kills', b.quiet && awN(b.quiet)], ['Closest call', b.clutch && b.clutch + u('HP')], ['Fastest objective', b.quick && fmtTime(b.quick)]].map(([k, v]) => TERM.kv(k, v || '–')).join('') + '</div>';
}
function awTrimHtml() { // the next armour trim commendations unlock
  const n = awTierCount(), t = Object.values(SUIT_TRIMS).filter(x => x.aw).find(x => n < x.aw);
  return '<div class="aw-sum">' + TERM.ticks(n / AW_TIERS, 36) + '<b>' + n + ' / ' + AW_TIERS + ' tiers</b>' + (t ? '<em><i style="background:' + t.col + '"></i>' + t.label + ' armour trim at ' + t.aw + '</em>' : '') + '</div>';
}
function awardsHtml(cat) {
  awardsInit();
  const L = AW_LIST.filter(d => d.cat === cat); if (!L.some(d => d.id === AW.cur)) AW.cur = (L.find(d => awTier(d.id) < 3) || L[0]).id;
  return '<div class="t-view sys-view aw-view"><div class="t-cols t-keep">' +
    '<div class="t-col">' + awTrimHtml() + '<div class="aw-cats">' + TERM.catTabs() + '</div><div class="t-scroll"><div class="aw-grid">' + L.map(awCardHtml).join('') + '</div>' +
      TERM.div('Almost there') + '<div class="aw-soon">' + awardsNext(3).map(o => '<button data-soon="' + o.id + '" data-nav>' + o.icon + '<span><b>' + o.name + '</b><small>' + o.text + '</small></span><em>' + awN(o.at) + ' / ' + awN(o.of) + '</em></button>').join('') + '</div></div></div>' +
    '<div class="t-col"><div class="t-scroll"><div class="t-panel aw-det" id="awDet">' + awDetailHtml(AW.cur) + '</div>' + awTitlesHtml() + TERM.div('Lifetime') + awTotalsHtml() + TERM.div('Best in one mission') + awBestsHtml() + TERM.div('By mission', 'Sector ' + (SAVE.sector || 1)) + awRecordsHtml() + '</div></div>' +
  '</div></div>';
}
function awardsBind(body) {
  const pick = id => {
    if (!AW_BY[id] || id === AW.cur) return;
    AW.cur = id; $('awDet').innerHTML = awDetailHtml(id);
    for (const c of body.querySelectorAll('.aw-card')) c.classList.toggle('on', c.dataset.aw === id);
  };
  const view = body.querySelector('.aw-view'); // rebuilt with the body, so the listeners go with it
  view.addEventListener('focusin', e => { const c = e.target.closest('.aw-card'); if (c) pick(c.dataset.aw); });
  view.addEventListener('click', e => {
    const c = e.target.closest('.aw-card'), s = e.target.closest('[data-soon]'), t = e.target.closest('[data-title]');
    if (c) { pick(c.dataset.aw); AU.init(); AU.play('beep', 2); }
    else if (s) { AW.cur = s.dataset.soon; TERM.go('systems', 'awards', AW_BY[AW.cur].cat); const el = $('tBody').querySelector('[data-aw="' + AW.cur + '"]'); if (el) TERM.focusItem(el); }
    else if (t) { awardsInit().title = t.dataset.title; saveGame(); AU.init(); AU.play('beep', 3); TERM.chrome(); TERM.render(true); }
  });
}
awardsInit();
