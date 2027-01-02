/* ===================== data: weapons, call-ins, aliens, planets ===================== */
const ARW = { U: '↑', D: '↓', L: '←', R: '→' };

const WEAPONS = {
  rifle: { name: 'AR-7 Rifle', short: 'RIFLE', mag: 30, mags: 8, maxMags: 10, recoil: 2, rate: 0.1, dmg: 24, spread: 0.05, speed: 950, reload: 1.5, range: 700, sound: 'shot', color: '#ffe27a', pen: 1 },
  mg: { name: 'M-90 Machine Gun', short: 'MG', recoil: 3, heavy: true, mag: 100, mags: 3, maxMags: 4, rate: 0.065, dmg: 30, spread: 0.09, speed: 1000, reload: 3.2, range: 800, sound: 'mg', color: '#ffcf5a', pen: 2 },
  rocket: { name: 'RL-4 Rocket Launcher', short: 'ROCKET', recoil: 12, heavy: true, mag: 1, mags: 10, maxMags: 10, rate: 0.6, dmg: 0, impact: 700, blast: { r: 85, dmg: 320 }, spread: 0, speed: 560, reload: 1.6, flags: 'A direct hit does 700 and pierces any armour', range: 900, sound: 'rocket', color: '#ff8a3a', backblast: true, pen: 4 },
  flame: { name: 'F-12 Flamethrower', short: 'FLAME', recoil: 0, mag: 150, mags: 2, maxMags: 3, rate: 0.035, dmg: 10, spread: 0.3, speed: 430, reload: 2.6, range: 310, sound: 'flame', color: '#ff9a3a', flame: true, pen: null, flags: 'Ignores armour and sets bugs on fire' }, // fire ignores armour
  rail: { name: 'RG-2 Railgun', short: 'RAIL', recoil: 8, heavy: true, mag: 1, mags: 19, maxMags: 24, rate: 0.8, dmg: 420, spread: 0, speed: 3200, reload: 1.0, range: 1000, sound: 'rail', color: '#9fe8ff', pierce: true, pen: 4, flags: 'Pierces every bug in a line' },
  arc: { name: 'AT-3 Arc Thrower', short: 'ARC', recoil: 3, mag: 24, mags: 4, maxMags: 6, rate: 0.5, dmg: 70, spread: 0, speed: 1, reload: 2.2, range: 300, sound: 'arc', color: '#9fe8ff', pen: 3, arc: { chain: 5, hop: 150 }, flags: 'Chains through up to 5 bugs, stuns small ones' }, // lightning chains from bug to bug
  /* other primaries, picked on the briefing screen */
  shotgun: { name: 'SG-8 Scattergun', short: 'SCATTER', mag: 8, mags: 6, maxMags: 8, recoil: 6, rate: 0.6, dmg: 24, pellets: 8, spread: 0.34, speed: 900, reload: 2.2, range: 320, sound: 'shotgun', color: '#ff9a3a', pen: 1, incendiary: true, flags: 'Incendiary pellets: bugs burn for 3 s' },
  smg: { name: 'SMG-9 Ranger', short: 'SMG', flags: 'One-handed: fires while carrying the black box', mag: 40, mags: 9, maxMags: 11, recoil: 1.2, rate: 0.07, dmg: 18, spread: 0.08, speed: 900, reload: 1.3, range: 520, sound: 'smg', color: '#ffe27a', pen: 1, oneHand: true }, // one-handed: fires while carrying the black box
  dmr: { name: 'MR-3 Marksman', short: 'MARKSMAN', mag: 15, mags: 6, maxMags: 8, recoil: 5, rate: 0.38, dmg: 75, spread: 0.008, speed: 1500, reload: 2.0, range: 950, sound: 'dmr', color: '#fff0a0', pen: 2 },
  gl: { name: 'GL-6 Grenade Launcher', short: 'GL', recoil: 5, mag: 8, mags: 3, maxMags: 4, rate: 0.45, dmg: 0, blast: { r: 65, dmg: 180 }, spread: 0.03, speed: 520, reload: 2.8, range: 480, sound: 'gl', color: '#ffb347', pen: 2 },
  /* sidearms (key 3): one-handed, quick to draw, endless spare magazines (inf) */
  pistol: { name: 'PS-4 Steward', short: 'STEWARD', side: true, oneHand: true, inf: true, mag: 15, mags: 4, maxMags: 4, recoil: 1.5, rate: 0.16, dmg: 24, spread: 0.06, speed: 950, reload: 1.0, range: 560, sound: 'pistol', color: '#ffe27a', pen: 1, noise: 260, flags: 'Endless spare mags, quiet' },
  revolver: { name: 'HR-6 Magistrate', short: 'MAGISTRATE', side: true, oneHand: true, inf: true, mag: 6, mags: 4, maxMags: 4, recoil: 5, rate: 0.42, dmg: 95, spread: 0.02, speed: 1300, reload: 2.0, range: 720, sound: 'revolver', color: '#fff0a0', pen: 2, noise: 400, flags: 'Six heavy rounds, pierces light armour' },
  mpistol: { name: 'MP-3 Hornet', short: 'HORNET', side: true, oneHand: true, inf: true, mag: 24, mags: 4, maxMags: 4, recoil: 1, rate: 0.045, burst: 3, gap: 0.14, dmg: 16, spread: 0.13, speed: 900, reload: 1.3, range: 480, sound: 'mpistol', color: '#ffe27a', pen: 1, noise: 300, flags: 'Three-round bursts' },
};

/* Stratagems. Pick up to 5 on the briefing screen; extraction is always added. No code may be a prefix of another. */
const CALLINS = [
  { id: 'strafe', name: 'Strafing Run', code: 'URR', cd: 15, delay: 0.35, kind: 'strafe', icon: 'strafe', cat: 'strike', falcon: 4, tint: '#ff5a3c', desc: 'Jet attack across your throw' },
  { id: 'precision', name: 'Precision Strike', code: 'RRU', cd: 25, delay: 0.8, kind: 'precision', icon: 'precision', cat: 'strike', tint: '#ff5a3c', desc: 'Breaks brutes and nests' },
  { id: 'cluster', name: 'Cluster Bomb', code: 'URDDR', cd: 30, delay: 0.5, kind: 'cluster', icon: 'cluster', cat: 'strike', falcon: 2, tint: '#ff5a3c', desc: 'Wide blast' },
  { id: 'napalm', name: 'Napalm Strike', code: 'URDU', cd: 35, delay: 0.4, kind: 'napalm', icon: 'napalm', cat: 'strike', falcon: 2, tint: '#ff5a3c', desc: '8 s fire trail' },
  { id: 'heavy', name: 'Heavy Bomb', code: 'URDLD', cd: 45, rearm: 75, delay: 0.5, kind: 'heavy', icon: 'heavy', cat: 'strike', falcon: 2, tint: '#ff5a3c', desc: 'Titans and nests · keep clear' },
  { id: 'barrage', name: 'Orbital Barrage', code: 'RDLUU', cd: 50, delay: 1.0, kind: 'barrage', icon: 'barrage', cat: 'strike', tint: '#ff5a3c', desc: '6 s barrage · keep clear' },
  { id: 'laser', name: 'Orbital Laser', code: 'RDURD', cd: 75, delay: 0.8, kind: 'laser', icon: 'laser', cat: 'strike', tint: '#ff5a3c', desc: 'Tracks aliens for 8 s' },
  { id: 'gas', name: 'Gas Strike', code: 'RRDL', cd: 45, delay: 0.5, kind: 'gas', icon: 'gas', cat: 'strike', tint: '#9dff6a', desc: '10 s slow and damage · keep clear' },
  { id: 'stun', name: 'Stun Field', code: 'RUDLR', cd: 40, delay: 0.4, kind: 'stun', icon: 'stun', cat: 'strike', tint: '#9fe8ff', desc: '6 s freeze · 30% more damage taken' },
  { id: 'sentry', name: 'Sentry Turret', code: 'DURRU', cd: 75, delay: 1.2, kind: 'pod', pod: 'sentry', icon: 'sentry', cat: 'defense', tint: '#7dd65a', desc: '55 s auto fire' },
  { id: 'mortar', name: 'Mortar Sentry', code: 'DURRR', cd: 90, delay: 1.2, kind: 'pod', pod: 'mortar', icon: 'mortar', cat: 'defense', tint: '#7dd65a', desc: '60 s long range · keep clear' },
  { id: 'rsentry', name: 'Rocket Sentry', code: 'DURRL', cd: 100, delay: 1.2, kind: 'pod', pod: 'rsentry', icon: 'rsentry', cat: 'defense', tint: '#7dd65a', desc: '60 s anti-armour' },
  { id: 'mines', name: 'Minefield', code: 'DLUR', cd: 60, delay: 0.6, kind: 'mines', icon: 'mines', cat: 'defense', tint: '#7dd65a', desc: '14 bug-triggered mines · keep clear' },
  { id: 'shield', name: 'Shield Dome', code: 'DULRR', cd: 80, delay: 1.0, kind: 'pod', pod: 'shield', icon: 'shield', cat: 'defense', tint: '#7dd65a', desc: '30 s barrier and healing' },
  { id: 'mg', name: 'Machine Gun', code: 'DLDUR', cd: 120, delay: 1.5, kind: 'pod', pod: 'mg', icon: 'mg', cat: 'weapon', tint: '#4fc3ff', desc: '100-round belt · rapid fire' },
  { id: 'rocket', name: 'Rocket Launcher', code: 'DLRRL', cd: 120, delay: 1.5, kind: 'pod', pod: 'rocket', icon: 'rocket', cat: 'weapon', tint: '#4fc3ff', desc: 'Brutes and nests' },
  { id: 'flame', name: 'Flamethrower', code: 'DLUDU', cd: 110, delay: 1.5, kind: 'pod', pod: 'flame', icon: 'flame', cat: 'weapon', tint: '#4fc3ff', desc: 'Short range · ignores armour' },
  { id: 'rail', name: 'Railgun', code: 'DRDULR', cd: 110, delay: 1.5, kind: 'pod', pod: 'rail', icon: 'rail', cat: 'weapon', tint: '#4fc3ff', desc: 'Pierces lines of enemies' },
  { id: 'gl', name: 'Grenade Launcher', code: 'DLULD', cd: 110, delay: 1.5, kind: 'pod', pod: 'gl', icon: 'gl', cat: 'weapon', tint: '#4fc3ff', desc: '8 explosive rounds' },
  { id: 'arc', name: 'Arc Thrower', code: 'DRULR', cd: 110, delay: 1.5, kind: 'pod', pod: 'arc', icon: 'arc', cat: 'weapon', tint: '#4fc3ff', desc: 'Chains to 5 enemies' },
  { id: 'walker', name: 'Oathkeeper Walker', code: 'LDRDU', cd: 260, delay: 2.0, kind: 'pod', pod: 'walker', icon: 'walker', cat: 'weapon', uses: 2, tint: '#4fc3ff', desc: 'E to board · cannon and rockets' },
  /* backpacks: one on your back at a time (X uses it); dropped where you die */
  { id: 'jump', name: 'Jump Pack', code: 'DUUDU', cd: 90, delay: 1.5, kind: 'pod', pod: 'jump', icon: 'jump', cat: 'pack', tint: '#4fc3ff', desc: 'X to leap · 5 s recharge' },
  { id: 'dog', name: 'Guard Dog', code: 'DUULR', cd: 120, delay: 1.5, kind: 'pod', pod: 'dog', icon: 'dog', cat: 'pack', tint: '#4fc3ff', desc: 'Automatic defence drone' },
  { id: 'supplypack', name: 'Supply Pack', code: 'DLDDR', cd: 120, delay: 1.5, kind: 'pod', pod: 'supplypack', icon: 'supplypack', cat: 'pack', tint: '#4fc3ff', desc: 'X for ammo, grenade and stim · 4 uses' },
  { id: 'shieldpack', name: 'Shield Pack', code: 'DULRL', cd: 120, delay: 1.5, kind: 'pod', pod: 'shieldpack', icon: 'shieldpack', cat: 'pack', tint: '#4fc3ff', desc: '200 damage shield · bursts when it breaks' },
  { id: 'resupply', name: 'Resupply', code: 'DDRU', cd: 70, delay: 1.5, kind: 'pod', pod: 'supply', icon: 'supply', cat: 'supply', tint: '#e0c84a', desc: 'Ammo, grenades and stims' },
  /* uplink rewards: not in the loadout picker, limited uses (G.bonus[id]) */
  { id: 'napalm2', name: 'Napalm Barrage', code: 'LRLRD', cd: 4, delay: 0.4, kind: 'napalm2', icon: 'napalm', cat: 'bonus', tint: '#ff9a1e', bonus: true, desc: 'Uplink reward. Carpets a wide area in fire.' },
  { id: 'nuke', name: 'Tactical Nuke', code: 'UUDDRL', cd: 4, delay: 2.5, kind: 'nuke', icon: 'nuke', cat: 'bonus', tint: '#ff9a1e', bonus: true, desc: 'Uplink reward. Wipes out everything in a huge radius, nests included.' },
  { id: 'extract', name: 'Call Extraction', code: 'ULDRU', cd: 0, delay: 0, kind: 'extract', icon: 'extract', cat: 'extract', tint: '#ffd23c', desc: 'Always available once objectives are done.' },
];
const SLOGANS = [ // our own lines for the briefing and results
  'Liberty doesn\'t extract itself.', 'Your sacrifice is pre-approved.', 'Every bug hole sealed is a hole in tyranny.',
  'Courage is mandatory. Helmets are recommended.', 'Reinforcements are a privilege, not a plan.', 'Aim small. Liberate big.',
  'Friendly fire is still technically fire.', 'Read the brief. Then forget it. Then improvise.', 'Liberty Command thanks you in advance.',
  'If it bleeds bile, it can be liberated.', 'A clean extraction is a patriotic extraction.', 'The ship is proud of you. Statistically.',
];
const SHIP_NAME = 'SDV Unbroken Oath'; // our own destroyer, not a name from the inspiration
const DEFAULT_LOADOUT = ['strafe', 'precision', 'sentry', 'mg', 'resupply'];
const FALCON_REARM = 45; // seconds, once a jet strike's uses are spent (each strike rearms on its own)
/* requisition: 8 stratagems start unlocked; the rest cost samples (c = common, r = rare) */
const START_UNLOCKED = ['strafe', 'barrage', 'sentry', 'mg', 'resupply', 'precision', 'cluster', 'mines'];
const UNLOCK_COST = { napalm: { c: 6, r: 0 }, heavy: { c: 6, r: 0 }, laser: { c: 10, r: 2 }, stun: { c: 6, r: 0 }, mortar: { c: 8, r: 0 }, shield: { c: 5, r: 0 }, rsentry: { c: 8, r: 1 },
  rocket: { c: 6, r: 0 }, flame: { c: 6, r: 0 }, rail: { c: 8, r: 1 }, gl: { c: 6, r: 0 },
  smg: { c: 4, r: 0 }, dmr: { c: 6, r: 1 }, // primaries too (rifle and scattergun are free)
  revolver: { c: 6, r: 1 }, mpistol: { c: 5, r: 0 }, contact: { c: 4, r: 0 }, firebrand: { c: 6, r: 0 }, stunnade: { c: 5, r: 0 }, smokecan: { c: 4, r: 0 }, // sidearms and throwables (Steward and frag are free)
  walker: { c: 10, r: 2 }, jump: { c: 5, r: 0 }, dog: { c: 8, r: 1 }, shieldpack: { c: 6, r: 1 } }; // backpacks (the supply pack is free)
const PRIMARIES = ['rifle', 'shotgun', 'smg', 'dmr'];
const PRIMARY_DESC = { rifle: '30 rounds', shotgun: '8 incendiary pellets · close range', smg: 'One-handed · works with black box', dmr: 'Accurate · pierces light armour' };
const SIDEARMS = ['pistol', 'revolver', 'mpistol'];
const SIDEARM_DESC = { pistol: 'Quiet · unlimited ammo', revolver: '6 rounds · pierces light armour', mpistol: '3-round bursts' };
/* throwables (G), one type per mission, picked on the briefing. extra = carried count vs. frag; seal = drops into bug holes and seals them */
const THROWABLES = {
  frag: { name: 'HG-1 Frag', short: 'FRAG', extra: 0, seal: true, col: '#3a4a2a', desc: '1.6 s fuse · large blast' },
  contact: { name: 'HG-3 Contact', short: 'CONTACT', extra: 2, seal: true, col: '#7a3328', desc: 'Impact · small blast · +2 carried' },
  firebrand: { name: 'HG-5 Firebrand', short: 'FIREBRAND', extra: -1, seal: true, col: '#b4502a', desc: '8 s fire' },
  stunnade: { name: 'HG-7 Stun', short: 'STUN', extra: -1, seal: false, col: '#2f6a8c', desc: '4 s stun, heavies 2 s · 30% more damage taken' },
  smokecan: { name: 'HG-2 Smoke', short: 'SMOKE', extra: 1, seal: false, col: '#8a8f94', desc: 'Blocks vision for 12 s' },
};

/* boosters: one passive perk per mission, picked on the briefing screen */
const BOOSTERS = {
  vitals: { name: 'Hardened Vitals', desc: 'Take 20% less damage.' },
  lungs: { name: 'Marathon Lungs', desc: 'Sprint longer and get your breath back faster.' },
  packed: { name: 'Packed Pod', desc: 'Reinforce with full ammo, grenades and stims.' },
  budget: { name: 'Extra Reinforcements', desc: '+2 reinforcements every mission.' },
  // round 6 (wired in 06e-terrain.js and small hooks); bought with samples like primaries
  surefoot: { name: 'Sure Footing', desc: 'Mud, water, deep snow and quakes no longer slow you.' },
  lastwind: { name: 'Last Wind', desc: 'Keep sprinting when out of breath: it costs health instead (stops at 25 HP).' },
  muffle: { name: 'Signal Static', desc: 'Enemies calling for help take 5 s instead of 3.' },
  sense: { name: 'Sample Sense', desc: 'Samples near you show on the minimap and glow brighter.' },
  pilot: { name: 'Express Pickup', desc: 'The Heron arrives 15 s sooner when you call extraction.' },
  rush: { name: 'Adrenal Dose', desc: 'Stims also give 6 s of faster, tireless running.' },
};
Object.assign(UNLOCK_COST, { surefoot: { c: 4, r: 0 }, lastwind: { c: 5, r: 0 }, muffle: { c: 6, r: 0 }, sense: { c: 4, r: 0 }, pilot: { c: 6, r: 1 }, rush: { c: 5, r: 0 } });

/* armour sets: picked on the briefing Loadout tab. The weight class trades speed and stamina regen against damage taken;
   each set carries one passive (`pas`, checked with armourHas(k)). 'oathline' is the default and plays exactly like the old soldier. */
const ARMOUR_WT = {
  light: { name: 'Light', spd: 1.1, stam: 1.3, dmg: 1.2, pips: 1 },
  medium: { name: 'Medium', spd: 1, stam: 1, dmg: 1, pips: 2 },
  heavy: { name: 'Heavy', spd: 0.88, stam: 0.75, dmg: 0.78, pips: 3 },
};
const ARMOUR_PAS = {
  quiet: { name: 'Low Profile', desc: 'Detection −25%' },
  hands: { name: 'Fast Hands', desc: 'Reload time −25%' },
  none: { name: 'Standard Issue', desc: 'No bonus' },
  medkit: { name: 'Field Kit', desc: '+2 stims.' },
  bandolier: { name: 'Bandolier', desc: '+2 grenades.' },
  lining: { name: 'Blast Lining', desc: 'Half blast damage, no knockdown' },
};
const ARMOURS = [
  { id: 'skein', name: 'LC-11 Skein', wt: 'light', pas: 'quiet', col: '#4fd1c5' },
  { id: 'courier', name: 'LC-14 Courier', wt: 'light', pas: 'hands', col: '#e8a23a' },
  { id: 'oathline', name: 'LC-30 Oath Line', wt: 'medium', pas: 'none', col: '#f2c230' },
  { id: 'mender', name: 'LC-36 Mender', wt: 'medium', pas: 'medkit', col: '#6fdc7a' },
  { id: 'bulwark', name: 'LC-60 Bulwark', wt: 'heavy', pas: 'bandolier', col: '#e0603a' },
  { id: 'anvil', name: 'LC-68 Anvil', wt: 'heavy', pas: 'lining', col: '#7ab0e8' },
];
const ARMOUR_BY_ID = Object.fromEntries(ARMOURS.map(a => [a.id, a]));
const DEFAULT_ARMOUR = 'oathline';
Object.assign(UNLOCK_COST, { skein: { c: 5, r: 0 }, courier: { c: 5, r: 0 }, bulwark: { c: 6, r: 0 }, anvil: { c: 8, r: 1 }, mender: { c: 4, r: 0 } }); // the Oath Line is free
function armourTip(a) { const w = ARMOUR_WT[a.wt], pc = v => (v > 1 ? '+' : '') + Math.round((v - 1) * 100) + '%';
  return w.name + (a.wt === 'medium' ? '' : ' · Speed ' + pc(w.spd) + ' · Regen ' + pc(w.stam) + ' · Damage taken ' + pc(w.dmg)) + ' · ' + ARMOUR_PAS[a.pas].name + ' · ' + ARMOUR_PAS[a.pas].desc; }

/* planet hazards: one per mission from mission 2, picked by hazardKeys(biome) in genWorld. `only`: biomes it can appear on,
   `no`: biomes it never appears on, `x2`: biomes where it is twice as likely (its home). The round-6 ones run in 06e-terrain.js. */
const HAZARDS = {
  ion: { name: 'Ion Storms', desc: 'Storms knock stratagems offline for 15 s at a time.', col: '#7ab8ff' },
  meteor: { name: 'Meteor Showers', desc: 'Burning rocks fall around you. They crush bugs too.', col: '#ff8a3a' },
  heat: { name: 'Scorching Heat', desc: 'Stamina recovers half as fast.', col: '#ff5a3c', no: ['snow'] },
  tremor: { name: 'Tremors', desc: 'Quakes slow you down and shake bugs out of the ground.', col: '#c8a070' },
  firewhirl: { name: 'Fire Whirls', desc: 'Pillars of fire wander the land. They set you and bugs alight and leave the ground burning. Dive or find water to put yourself out.', col: '#ff7a2a', only: ['ash', 'spores'], x2: ['ash'] },
  acidrain: { name: 'Acid Rain', desc: 'Corrosive downpours eat at you in the open. Shelter by big rocks or under a shield dome. A warning comes first.', col: '#b6e04a', only: ['spores'], x2: ['spores'] },
  cryo: { name: 'Cryo Geysers', desc: 'Vents burst with freezing mist. Caught in one, you crawl for a few seconds. Watch for the hiss and the red glow.', col: '#8fe0ff', only: ['snow'], x2: ['snow'] },
};
function hazardKeys(biome) { // biome = pal.weather ('spores' hive, 'ash', 'snow' frost); home hazards count twice
  const out = [];
  for (const k of Object.keys(HAZARDS)) { const h = HAZARDS[k]; if ((h.only && !h.only.includes(biome)) || (h.no && h.no.includes(biome))) continue; out.push(k); if (h.x2 && h.x2.includes(biome)) out.push(k); }
  return out;
}
const PACKS = { // backpack stats (Engineering Bay adds the bonus in brackets)
  jump: { name: 'Jump Pack', short: 'JUMP', cd: 5, dist: 270 },
  dog: { name: 'Guard Dog', short: 'DOG', ammo: 400, range: 280, rate: 0.12, dmg: 20 }, // (+100 ammo)
  supplypack: { name: 'Supply Pack', short: 'SUPPLY', charges: 4 }, // (+1)
  shieldpack: { name: 'Shield Pack', short: 'SHIELD', hp: 200, delay: 4, regen: 60 }, // (+50 hp)
};
/* Super Destroyer modules: permanent upgrades bought with samples on the briefing screen */
/* Super Destroyer modules: each has 3 tiers bought in order with samples (c = common, r = rare) */
const SHIP_TIER_COST = [{ c: 6, r: 0 }, { c: 10, r: 1 }, { c: 16, r: 3 }];
const SHIP_MODULES = [
  { id: 'cannons', name: 'Orbital Cannons', tiers: ['Stratagem cooldowns −10%.', 'Stratagem cooldowns −18%.', 'Stratagem cooldowns −25%.'] },
  { id: 'targeting', name: 'Targeting Computer', tiers: ['Orbital and jet strikes hit a 10% wider area.', 'Strike area +20%.', 'Strike area +30% and +25% damage.'] },
  { id: 'hangar', name: 'Expanded Hangar', tiers: ['Falcon-1 jet strikes get +1 use.', 'Falcon-1 jet strikes get +2 uses.', 'Falcon-1 rearms 30% faster.'] },
  { id: 'armory', name: 'Armory', tiers: ['Carry 1 more grenade and stim.', 'Carry 2 more grenades and stims.', 'Grenades blast 30% wider.'] },
  { id: 'engineering', name: 'Engineering Bay', tiers: ['Support weapons drop with +1 magazine.', 'Backpacks get more charges, ammo and shield.', 'Support weapons reload 25% faster.'] },
  { id: 'robotics', name: 'Robotics Workshop', tiers: ['Sentries and shield domes last 50% longer; sentries carry 25% more ammo; minefields drop 20 mines.', 'Sentries carry 50% more ammo; mine blasts are 25% wider.', 'Sentries fire 30% faster and carry 30% more ammo.'] },
  { id: 'hellpod', name: 'Hellpod Bay', tiers: ['Stratagem pods land 40% sooner.', 'All pods crush a wider area and stun what is near.', 'Reinforce in 2 s instead of 4 s, unhurt for the first 5 s.'] },
  { id: 'medical', name: 'Medical Bay', tiers: ['Stims also refill your stamina, even at full health.', 'Slowly heal to 50 HP after 5 s without damage.', 'Carry 2 more stims.'] },
  { id: 'logistics', name: 'Logistics Deck', tiers: ['Resupply cooldown −25%.', 'Resupply pods also heal you to full.', 'Supply caches give double.'] },
  { id: 'scramblers', name: 'Signal Scramblers', tiers: ['Bugs take 25% longer to spot you.', 'Bugs see 15% less far.', 'Your gunfire is heard 30% less far.'] },
  { id: 'bridge', name: 'Command Bridge', tiers: ['Base reinforcement time falls to 120 s before difficulty and perks.', 'Base reinforcement time falls to 90 s before difficulty and perks.', 'Base reinforcement time falls to 60 s before difficulty and perks.'] },
];
/* Major Orders: a campaign goal across missions, paid out in samples */
const ORDER_TYPES = [
  { k: 'hunter', text: n => 'Kill ' + n + ' hunters', goal: 60 },
  { k: 'brute', text: n => 'Kill ' + n + ' brutes', goal: 15 },
  { k: 'charger', text: n => 'Kill ' + n + ' chargers', goal: 10 },
  { k: 'spitter', text: n => 'Kill ' + n + ' spitters', goal: 70 },
  { k: 'holes', text: n => 'Seal ' + n + ' bug holes', goal: 25 },
  { k: 'caches', text: n => 'Open ' + n + ' supply caches', goal: 10 },
  { k: 'extract', text: n => 'Extract ' + n + ' times', goal: 3 },
  { k: 'samples', text: n => 'Extract with ' + n + ' samples', goal: 20 },
  { k: 'flyer', text: n => 'Kill ' + n + ' descants', goal: 25, min: 3 }, // min: only offered once that mission is reached
];
/* balance stops growing with the mission number here; past it the difficulty slider is the knob (the planet itself still changes) */
const SCALE_CAP = 10;
function lvlScale(level) { return Math.min(level, SCALE_CAP); }
const MISSION_LIMIT = 25 * 60; // seconds until the destroyer leaves orbit
/* this map's limit: Blitz and Eradication maps set a shorter w.limit (06e-ops.js) */
function missionLimit() { return (typeof G !== 'undefined' && G.world && G.world.limit) || MISSION_LIMIT; }

/* Difficulty multipliers. Hard sets the reference enemy stats and Normal is the default. */
const DIFFS = [
  { name: 'Easy', desc: 'Aliens hit softer, die faster and come in small groups. 8 reinforcements.', dmg: 0.45, hp: 0.7, group: 0.55, wave: 1.6, cap: 0.6, nest: 1.5,
    extractWave: 10, patrols: 3, patrolSize: 5, guards: 1, callWindup: 3, callCooldown: 55, callLimit: 3, lives: 8, heavy: 0.55, recover: 0.8, cacheKit: 2, cacheAmmo: 0.45, pay: 1, xp: 1, cd: 0.8 },
  { name: 'Normal', desc: 'Balanced patrols. 6 reinforcements, each recharges in 135 s before upgrades.', dmg: 0.7, hp: 0.85, group: 0.75, wave: 1.25, cap: 0.8, nest: 1.15,
    extractWave: 14, patrols: 4, patrolSize: 6, guards: 1, callWindup: 3, callCooldown: 45, callLimit: 5, lives: 6, heavy: 0.85, recover: 0.9, cacheKit: 2, cacheAmmo: 0.34, pay: 1, xp: 1.25, cd: 0.9 },
  { name: 'Hard', desc: 'Big swarms and lean caches. 5 reinforcements. Samples ×1.45.', dmg: 1, hp: 1, group: 1, wave: 1, cap: 1, nest: 0.9,
    extractWave: 16, patrols: 5, patrolSize: 7, guards: 2, callWindup: 3, callCooldown: 35, callLimit: 7, lives: 5, heavy: 1, recover: 1, cacheKit: 1, cacheAmmo: 0.3, pay: 1.45, xp: 1.5, cd: 1 },
  { name: 'Extreme', desc: 'More heavies and lean caches. 3 reinforcements. Samples ×1.9.', dmg: 1.3, hp: 1.2, group: 1.3, wave: 0.85, cap: 1.2, nest: 0.7,
    extractWave: 19, patrols: 6, patrolSize: 8, guards: 2, callWindup: 3, callCooldown: 25, callLimit: 9, lives: 4, heavy: 1.1, recover: 1, cacheKit: 1, cacheAmmo: 0.25, pay: 1.9, xp: 1.75, cd: 1.1 },
];

/* Mission modifiers: optional risk for extra sample pay. They edit a per-mission copy of the difficulty (startMission), so
   they need no code of their own except Blackout (hides the minimap). `pay` adds to the sample multiplier. */
const MODIFIERS = [
  { id: 'frenzy', name: 'Frenzied', desc: 'Bugs run 25% faster.', pay: 0.25, apply: d => { d.speed *= 1.25; } },
  { id: 'glass', name: 'Glass Cannon', desc: 'You take 60% more damage, bugs have 30% less health.', pay: 0.2, apply: d => { d.dmg *= 1.6; d.hp *= 0.7; } },
  { id: 'swarm', name: 'Swarming', desc: 'Bigger groups and faster nest spawns.', pay: 0.3, apply: d => { d.group *= 1.3; d.nest *= 0.8; d.wave *= 0.8; } },
  { id: 'slow', name: 'Long cooldowns', desc: 'Stratagem cooldowns are 40% longer.', pay: 0.15, apply: d => { d.cd *= 1.4; } },
  { id: 'blackout', name: 'Blackout', desc: 'No minimap.', pay: 0.2, apply: () => {} },
  // op: operation-wide only (06e-ops.js): never a briefing toggle or a Daily Op pick
  { id: 'thin', name: 'Thin ranks', desc: '2 fewer reinforcements.', pay: 0.15, op: true, apply: d => { d.lives = Math.max(1, d.lives - 2); } },
  { id: 'patrol', name: 'Heavy patrols', desc: '50% more patrols.', pay: 0.15, op: true, apply: d => { d.patrol = (d.patrol || 1) * 1.5; } },
];
const modById = id => MODIFIERS.find(m => m.id === id);
/* Veteran rank: XP from every mission (win or loss) raises the rank (1..VET_MAX); some ranks add a small permanent perk.
   At the top rank you can prestige: rank and XP reset, and each prestige adds +5% samples for good. */
const VET_MAX = 20;
const VET_PERKS = [
  { id: 'nade', r: 3, text: '+1 grenade' },
  { id: 'pay1', r: 5, text: '+10% samples' },
  { id: 'stim', r: 8, text: '+1 stim' },
  { id: 'cd', r: 10, text: 'Stratagem cooldowns −10%' },
  { id: 'reinf', r: 14, text: 'Reinforcements recharge 20% faster' },
  { id: 'pay2', r: 18, text: '+10% samples' },
];
const xpForRank = r => 150 + 75 * r; // XP to climb from rank r to r + 1
function rankOf(xp) { let r = 1; while (r < VET_MAX && xp >= xpForRank(r)) { xp -= xpForRank(r); r++; } return { rank: r, into: r >= VET_MAX ? 0 : xp, need: r >= VET_MAX ? 0 : xpForRank(r) }; }
const vetRank = () => rankOf(SAVE.xp).rank;
const hasPerk = id => { const p = VET_PERKS.find(x => x.id === id); return !!p && vetRank() >= p.r; };
const vetPay = () => (hasPerk('pay1') ? 0.1 : 0) + (hasPerk('pay2') ? 0.1 : 0) + 0.05 * SAVE.prestige;

/* Daily Op: the (UTC) date picks the planet, two modifiers and Hard difficulty, the same for everyone that day */
function dayKey() { return new Date().toISOString().slice(0, 10); }
function daySeed(k) { let h = 7; for (let i = 0; i < k.length; i++) h = (Math.imul(h, 31) + k.charCodeAt(i)) >>> 0; return h; }
function dailyLevel(k) { return 3 + ((mulberry32(daySeed(k))() * 14) | 0); }
/* the modifiers a mission runs with besides an operation's: the player can't pick any any more (the briefing toggles
   are gone, SAVE.mods is ignored); a Daily Op keeps its two */
function playerMods() { return G.daily ? dailyMods(dayKey()) : []; }
function dailyMods(k) { const r = mulberry32(daySeed(k) ^ 0xda11), pool = MODIFIERS.filter(m => !m.op).map(m => m.id), out = []; while (out.length < 2) out.push(pool.splice((r() * pool.length) | 0, 1)[0]); return out; }
function dailyScore(win, kills, samples, deaths, clock, pay) { return Math.max(0, Math.round((kills * 10 + samples * 25 + (win ? 2000 + Math.max(0, 1500 - clock) : 0) - deaths * 150) * (1 + pay))); }

/* Melee (V or middle mouse). Picked on the briefing screen. */
const MELEE = {
  knife: { name: 'Combat Knife', short: 'KNIFE', dmg: 75, range: 36, arc: 1.7, cd: 0.45, knock: 160, stun: 0, pen: 1, desc: 'Fast slash' },
  fists: { name: 'Fists', short: 'FISTS', dmg: 44, range: 30, arc: 1.4, cd: 0.3, knock: 650, stun: 0.9, pen: 0, desc: 'Stun and knockback' },
};

/* armor: compared with a weapon's pen (lower = bounces off, equal = half damage). front/back override armor
   when the hit comes from within ±60° of the bug's facing (front) or from behind. */
const ALIENS = {
  skitter: { name: 'Skitter', r: 11, hp: 35, speed: 150, dmg: 9, atk: 0.75, color: '#c9822e', dark: '#6e3c12', armor: 0 },
  hunter: { name: 'Hunter', r: 9, hp: 40, speed: 175, dmg: 12, atk: 0.9, color: '#a8622a', dark: '#4e260c', armor: 0 },
  spitter: { name: 'Spitter', r: 15, hp: 75, speed: 92, dmg: 13, atk: 2.4, color: '#e09a2a', dark: '#6e3c12', keep: 290, armor: 0 },
  spewer: { name: 'Bile Spewer', r: 20, hp: 220, speed: 50, dmg: 28, atk: 3.5, color: '#e09a2a', dark: '#6e3c12', keep: 420, armor: 1, back: 0 },
  brute: { name: 'Brute', r: 26, hp: 460, speed: 68, dmg: 30, atk: 1.3, color: '#b8622c', dark: '#5a2a10', armor: 1, front: 3, rear: 1 },
  charger: { name: 'Charger', r: 28, hp: 650, speed: 62, dmg: 40, atk: 1.4, color: '#a85a24', dark: '#4a2210', armor: 1, front: 3, rear: 1 },
  titan: { name: 'Bile Titan', r: 60, hp: 4000, speed: 40, dmg: 45, atk: 2, color: '#9a5a2a', dark: '#3e200c', armor: 4 },
  // fly: ignores rocks, circles you and dives (04-entities updateFlyer); under: tunnels and bursts up beneath you (updateBurrower)
  flyer: { name: 'Descant', r: 11, hp: 30, speed: 215, dmg: 14, atk: 1, color: '#b07a3a', dark: '#4a2a10', armor: 0, fly: 1 },
  burrower: { name: 'Undertone', r: 17, hp: 170, speed: 150, dmg: 22, atk: 1.1, color: '#9a6a3a', dark: '#4a2e14', armor: 1, back: 0, under: 1 },
};

/* biomes, by mission: 1 hive, 2 ash, 3 frost, 4 hive ... Each has its own ground, rocks, haze, cracks, pools, light and weather. */
const PALETTES = [
  { name: 'Hive world', ground: '#342e2b', speck: ['#5e3e2a', '#7a5238', '#523624'], rockDark: [56, 50, 46], rockLight: [150, 142, 132], rockTop: '#9c948a', rim: '#7c5a3e', bowl: ['#1e1610', '#33261c', '#6a5038'],
    haze: '200,120,40', hazeDark: '40,26,12', crack: '64,72,22', crackCore: '226,232,140', crackDark: '#3a2410', pool: ['#b07a10', '#e8a21e', 'rgba(255,230,150,.55)', '120,86,30'],
    dirt: '#45301f', creep: false, ambient: 'rgb(252,243,228)', grade: ['rgba(70,90,120,1)', 'rgba(140,110,90,1)', 'rgba(240,150,50,1)'], weather: 'spores', mote: '210,226,110', pebble: '#463428', deco: 'hive' },
  { name: 'Ash world', ground: '#242529', speck: ['#46423f', '#33302e', '#4e4a46'], rockDark: [30, 28, 28], rockLight: [108, 102, 98], rockTop: '#76716b', rim: '#66615b', bowl: ['#171615', '#252321', '#55514b'],
    haze: '160,80,34', hazeDark: '22,20,18', crack: '255,84,14', crackCore: '255,224,160', crackDark: '#2e1608', pool: ['#4fae1e', '#86f03a', 'rgba(220,255,160,.55)', '62,110,36'],
    dirt: '#332f2c', creep: true, creepRim: '#6c3a8c', vein: '80,230,215', ambient: 'rgb(238,236,242)', grade: ['rgba(40,110,160,1)', 'rgba(120,110,120,1)', 'rgba(235,120,45,1)'], weather: 'ash', mote: '205,200,195', pebble: '#2a2826', deco: 'ash' },
  { name: 'Frost world', ground: '#273c51', speck: ['#7a8894', '#606e7a', '#8694a0'], rockDark: [50, 58, 70], rockLight: [136, 148, 162], rockTop: '#a2aebb', rim: '#9aa6b2', bowl: ['#2c3640', '#46525e', '#8a98a6'],
    haze: '170,200,230', hazeDark: '60,80,100', crack: '26,54,76', crackCore: '170,214,236', crackDark: '#1c3a4c', pool: ['#3a8ab0', '#6cc8ee', 'rgba(230,250,255,.6)', '48,84,104'],
    dirt: '#3e3832', creep: false, ambient: 'rgb(246,242,234)', grade: ['rgba(60,120,180,1)', 'rgba(130,150,170,1)', 'rgba(200,220,240,1)'], weather: 'snow', mote: '255,255,255', pebble: '#4c5864', deco: 'frost' },
];

const NAME_A = ['Ka', 'Vor', 'Tel', 'Mar', 'Zeph', 'Ul', 'Dra', 'Hes', 'Nyx', 'Or', 'Qua', 'Sil', 'Thal', 'Ixa'];
const NAME_B = ['tos', 'ria', 'mund', 'kar', 'lune', 'phis', 'dor', 'vex', 'ra', 'neth', 'gal', 'cyon'];
const NAME_C = ['Prime', 'IV', 'Minor', 'II', 'VII', 'Major', 'IX'];
