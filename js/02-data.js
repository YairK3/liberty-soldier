/* ===================== data: weapons, call-ins, aliens, planets ===================== */
const ARW = { U: '↑', D: '↓', L: '←', R: '→' };

const WEAPONS = {
  rifle: { name: 'AR-7 Rifle', short: 'RIFLE', mag: 30, mags: 8, maxMags: 10, recoil: 2, rate: 0.1, dmg: 22, spread: 0.05, speed: 950, reload: 1.5, range: 700, sound: 'shot', color: '#ffe27a', pen: 1 },
  mg: { name: 'M-90 Machine Gun', short: 'MG', recoil: 3, heavy: true, mag: 100, mags: 2, maxMags: 3, rate: 0.065, dmg: 30, spread: 0.09, speed: 1000, reload: 3.2, range: 800, sound: 'mg', color: '#ffcf5a', pen: 2 },
  rocket: { name: 'RL-4 Rocket Launcher', short: 'ROCKET', recoil: 12, heavy: true, mag: 1, mags: 8, maxMags: 8, rate: 0.6, dmg: 0, impact: 700, blast: { r: 85, dmg: 320 }, spread: 0, speed: 560, reload: 1.6, flags: 'A direct hit does 700 and pierces any armour', range: 900, sound: 'rocket', color: '#ff8a3a', backblast: true, pen: 4 },
  flame: { name: 'F-12 Flamethrower', short: 'FLAME', recoil: 0, mag: 150, mags: 2, maxMags: 3, rate: 0.035, dmg: 9, spread: 0.3, speed: 430, reload: 2.6, range: 270, sound: 'flame', color: '#ff9a3a', flame: true, pen: null, flags: 'Ignores armour and sets bugs on fire' }, // fire ignores armour
  rail: { name: 'RG-2 Railgun', short: 'RAIL', recoil: 8, heavy: true, mag: 1, mags: 14, maxMags: 20, rate: 0.8, dmg: 420, spread: 0, speed: 3200, reload: 1.0, range: 1000, sound: 'rail', color: '#9fe8ff', pierce: true, pen: 4, flags: 'Pierces every bug in a line' },
  arc: { name: 'AT-3 Arc Thrower', short: 'ARC', recoil: 3, mag: 24, mags: 4, maxMags: 6, rate: 0.5, dmg: 70, spread: 0, speed: 1, reload: 2.2, range: 300, sound: 'arc', color: '#9fe8ff', pen: 3, arc: { chain: 5, hop: 150 }, flags: 'Chains through up to 5 bugs, stuns small ones' }, // lightning chains from bug to bug
  /* other primaries, picked on the briefing screen */
  shotgun: { name: 'SG-8 Scattergun', short: 'SCATTER', mag: 8, mags: 6, maxMags: 8, recoil: 6, rate: 0.6, dmg: 24, pellets: 8, spread: 0.34, speed: 900, reload: 2.2, range: 320, sound: 'shotgun', color: '#ff9a3a', pen: 1, incendiary: true, flags: 'Incendiary pellets: bugs burn for 3 s' },
  smg: { name: 'SMG-9 Ranger', short: 'SMG', flags: 'One-handed: fires while carrying the black box', mag: 40, mags: 7, maxMags: 9, recoil: 1.2, rate: 0.07, dmg: 17, spread: 0.08, speed: 900, reload: 1.3, range: 520, sound: 'smg', color: '#ffe27a', pen: 1, oneHand: true }, // one-handed: fires while carrying the black box
  dmr: { name: 'MR-3 Marksman', short: 'MARKSMAN', mag: 15, mags: 6, maxMags: 8, recoil: 5, rate: 0.32, dmg: 75, spread: 0.008, speed: 1500, reload: 2.0, range: 950, sound: 'dmr', color: '#fff0a0', pen: 2 },
  gl: { name: 'GL-6 Grenade Launcher', short: 'GL', recoil: 5, mag: 8, mags: 3, maxMags: 4, rate: 0.45, dmg: 0, blast: { r: 65, dmg: 180 }, spread: 0.03, speed: 520, reload: 2.8, range: 480, sound: 'gl', color: '#ffb347', pen: 2 },
  /* sidearms (key 3): one-handed, quick to draw, endless spare magazines (inf) */
  pistol: { name: 'PS-4 Steward', short: 'STEWARD', side: true, oneHand: true, inf: true, mag: 15, mags: 4, maxMags: 4, recoil: 1.5, rate: 0.16, dmg: 24, spread: 0.06, speed: 950, reload: 1.0, range: 560, sound: 'pistol', color: '#ffe27a', pen: 1, noise: 260, flags: 'Endless spare mags, quiet' },
  revolver: { name: 'HR-6 Magistrate', short: 'MAGISTRATE', side: true, oneHand: true, inf: true, mag: 6, mags: 4, maxMags: 4, recoil: 5, rate: 0.42, dmg: 95, spread: 0.02, speed: 1300, reload: 2.0, range: 720, sound: 'revolver', color: '#fff0a0', pen: 2, noise: 400, flags: 'Six heavy rounds, pierces light armour' },
  mpistol: { name: 'MP-3 Hornet', short: 'HORNET', side: true, oneHand: true, inf: true, mag: 24, mags: 4, maxMags: 4, recoil: 1, rate: 0.045, burst: 3, gap: 0.26, dmg: 16, spread: 0.13, speed: 900, reload: 1.3, range: 480, sound: 'mpistol', color: '#ffe27a', pen: 1, noise: 300, flags: 'Three-round bursts' },
};

/* Stratagems. Pick up to 5 on the briefing screen; extraction is always added. No code may be a prefix of another. */
const CALLINS = [
  { id: 'strafe', name: 'Strafing Run', code: 'URR', cd: 15, delay: 0.35, kind: 'strafe', icon: 'strafe', cat: 'strike', falcon: 4, tint: '#ff5a3c', desc: 'A jet strafes a line across your throw.' },
  { id: 'precision', name: 'Precision Strike', code: 'RRU', cd: 25, delay: 0.8, kind: 'precision', icon: 'precision', cat: 'strike', tint: '#ff5a3c', desc: 'One heavy orbital shell. Kills brutes and nests.' },
  { id: 'cluster', name: 'Cluster Bomb', code: 'URDDR', cd: 30, delay: 0.5, kind: 'cluster', icon: 'cluster', cat: 'strike', falcon: 2, tint: '#ff5a3c', desc: 'Scatters bomblets over a wide area.' },
  { id: 'napalm', name: 'Napalm Strike', code: 'URDU', cd: 35, delay: 0.4, kind: 'napalm', icon: 'napalm', cat: 'strike', falcon: 2, tint: '#ff5a3c', desc: 'Firebombs a line; the ground burns for 8 s.' },
  { id: 'heavy', name: 'Heavy Bomb', code: 'URDLD', cd: 45, delay: 0.5, kind: 'heavy', icon: 'heavy', cat: 'strike', falcon: 2, tint: '#ff5a3c', desc: 'Breaks Bile Titans and whole nests, and stuns what survives. Stand well back.' },
  { id: 'barrage', name: 'Orbital Barrage', code: 'RDLUU', cd: 70, delay: 1.0, kind: 'barrage', icon: 'barrage', cat: 'strike', tint: '#ff5a3c', desc: 'Shells rain on a big area for 6 s. Throw it far.' },
  { id: 'laser', name: 'Orbital Laser', code: 'RDURD', cd: 90, delay: 0.8, kind: 'laser', icon: 'laser', cat: 'strike', tint: '#ff5a3c', desc: 'A beam that hunts nearby aliens for 8 s. It keeps away from you.' },
  { id: 'gas', name: 'Gas Strike', code: 'RRDL', cd: 45, delay: 0.5, kind: 'gas', icon: 'gas', cat: 'strike', tint: '#9dff6a', desc: 'A toxic cloud for 10 s. Bugs inside choke and slow down. Don\'t stand in it.' },
  { id: 'stun', name: 'Stun Field', code: 'RUDLR', cd: 40, delay: 0.4, kind: 'stun', icon: 'stun', cat: 'strike', tint: '#9fe8ff', desc: 'Freezes every alien in the area for 6 s.' },
  { id: 'sentry', name: 'Sentry Turret', code: 'DURRU', cd: 75, delay: 1.2, kind: 'pod', pod: 'sentry', icon: 'sentry', cat: 'defense', tint: '#7dd65a', desc: 'Automatic machine gun for 45 s.' },
  { id: 'mortar', name: 'Mortar Sentry', code: 'DURRR', cd: 90, delay: 1.2, kind: 'pod', pod: 'mortar', icon: 'mortar', cat: 'defense', tint: '#7dd65a', desc: 'Shells distant aliens for 60 s. Won\'t aim near you, but keep clear.' },
  { id: 'rsentry', name: 'Rocket Sentry', code: 'DURRL', cd: 100, delay: 1.2, kind: 'pod', pod: 'rsentry', icon: 'rsentry', cat: 'defense', tint: '#7dd65a', desc: 'Fires rockets at armoured bugs for 60 s. Cracks brutes and chargers.' },
  { id: 'mines', name: 'Minefield', code: 'DLUR', cd: 60, delay: 0.6, kind: 'mines', icon: 'mines', cat: 'defense', tint: '#7dd65a', desc: '14 mines that only bugs set off. Keep clear of the blasts.' },
  { id: 'shield', name: 'Shield Dome', code: 'DULRR', cd: 80, delay: 1.0, kind: 'pod', pod: 'shield', icon: 'shield', cat: 'defense', tint: '#7dd65a', desc: 'Aliens, acid and bile cannot pass it for 30 s. Heals you while you stand inside.' },
  { id: 'mg', name: 'Machine Gun', code: 'DLDUR', cd: 120, delay: 1.5, kind: 'pod', pod: 'mg', icon: 'mg', cat: 'weapon', tint: '#4fc3ff', desc: '100-round belt, high fire rate.' },
  { id: 'rocket', name: 'Rocket Launcher', code: 'DLRRL', cd: 120, delay: 1.5, kind: 'pod', pod: 'rocket', icon: 'rocket', cat: 'weapon', tint: '#4fc3ff', desc: 'Big blasts for brutes and nests.' },
  { id: 'flame', name: 'Flamethrower', code: 'DLUDU', cd: 110, delay: 1.5, kind: 'pod', pod: 'flame', icon: 'flame', cat: 'weapon', tint: '#4fc3ff', desc: 'Short-range fire stream that melts swarms.' },
  { id: 'rail', name: 'Railgun', code: 'DRDULR', cd: 110, delay: 1.5, kind: 'pod', pod: 'rail', icon: 'rail', cat: 'weapon', tint: '#4fc3ff', desc: 'Pierces every alien in a line.' },
  { id: 'gl', name: 'Grenade Launcher', code: 'DLULD', cd: 110, delay: 1.5, kind: 'pod', pod: 'gl', icon: 'gl', cat: 'weapon', tint: '#4fc3ff', desc: 'Explosive rounds, 8 per magazine.' },
  { id: 'arc', name: 'Arc Thrower', code: 'DRULR', cd: 110, delay: 1.5, kind: 'pod', pod: 'arc', icon: 'arc', cat: 'weapon', tint: '#4fc3ff', desc: 'Lightning that chains through up to 5 bugs. Great against swarms.' },
  { id: 'walker', name: 'Oathkeeper Walker', code: 'LDRDU', cd: 300, delay: 2.0, kind: 'pod', pod: 'walker', icon: 'walker', cat: 'weapon', uses: 2, tint: '#4fc3ff', desc: 'A two-legged combat walker. E to board. Autocannon and a rocket pod; it soaks the hits until it breaks.' },
  /* backpacks: one on your back at a time (X uses it); dropped where you die */
  { id: 'jump', name: 'Jump Pack', code: 'DUUDU', cd: 90, delay: 1.5, kind: 'pod', pod: 'jump', icon: 'jump', cat: 'pack', tint: '#4fc3ff', desc: 'X: leap over bugs and rocks; landing knocks small bugs away. Recharges in 5 s.' },
  { id: 'dog', name: 'Guard Dog', code: 'DUULR', cd: 120, delay: 1.5, kind: 'pod', pod: 'dog', icon: 'dog', cat: 'pack', tint: '#4fc3ff', desc: 'A drone circles you and shoots nearby bugs.' },
  { id: 'supplypack', name: 'Supply Pack', code: 'DLDDR', cd: 120, delay: 1.5, kind: 'pod', pod: 'supplypack', icon: 'supplypack', cat: 'pack', tint: '#4fc3ff', desc: 'X: refill ammo, a grenade and a stim. 4 uses.' },
  { id: 'shieldpack', name: 'Shield Pack', code: 'DULRL', cd: 120, delay: 1.5, kind: 'pod', pod: 'shieldpack', icon: 'shieldpack', cat: 'pack', tint: '#4fc3ff', desc: 'A bubble soaks up 150 damage and recharges when you stop getting hit.' },
  { id: 'resupply', name: 'Resupply', code: 'DDRU', cd: 80, delay: 1.5, kind: 'pod', pod: 'supply', icon: 'supply', cat: 'supply', tint: '#e0c84a', desc: 'Refills ammo, grenades and stims.' },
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
const PRIMARY_DESC = { rifle: 'All-rounder. 30 rounds.', shotgun: 'Eight incendiary pellets. Deadly up close; bugs keep burning.', smg: 'Fast and one-handed: shoots while carrying the black box.', dmr: 'Slow, accurate, hard-hitting. Pierces light armour.' };
const SIDEARMS = ['pistol', 'revolver', 'mpistol'];
const SIDEARM_DESC = { pistol: 'Service pistol. Fast, quiet, never runs dry.', revolver: 'Six slow, heavy rounds. Punches through light armour.', mpistol: 'Three-round bursts. Hoses down small bugs.' };
/* throwables (G), one type per mission, picked on the briefing. extra = carried count vs. frag; seal = drops into bug holes and seals them */
const THROWABLES = {
  frag: { name: 'HG-1 Frag', short: 'FRAG', extra: 0, seal: true, col: '#3a4a2a', desc: 'Big blast after a 1.6 s fuse. Seals bug holes.' },
  contact: { name: 'HG-3 Contact', short: 'CONTACT', extra: 0, seal: true, col: '#7a3328', desc: 'Goes off the moment it touches a bug or the ground. Smaller blast. Seals bug holes.' },
  firebrand: { name: 'HG-5 Firebrand', short: 'FIREBRAND', extra: -1, seal: true, col: '#b4502a', desc: 'Small blast, then the ground burns for 8 s. Seals bug holes.' },
  stunnade: { name: 'HG-7 Stun', short: 'STUN', extra: -1, seal: false, col: '#2f6a8c', desc: 'Freezes bugs nearby: small ones 4 s, heavies 2 s. Harmless to you. Bounces off bug holes.' },
  smokecan: { name: 'HG-2 Smoke', short: 'SMOKE', extra: 1, seal: false, col: '#8a8f94', desc: 'A cloud for 12 s. Bugs can\'t see through it. Lose a hunt or slip past a patrol.' },
};

/* boosters: one passive perk per mission, picked on the briefing screen */
const BOOSTERS = {
  vitals: { name: 'Hardened Vitals', desc: 'Take 20% less damage.' },
  lungs: { name: 'Marathon Lungs', desc: 'Sprint longer and get your breath back faster.' },
  packed: { name: 'Packed Pod', desc: 'Reinforce with full ammo, grenades and stims.' },
  budget: { name: 'Extra Reinforcements', desc: '+2 reinforcements every mission.' },
};

/* armour sets: picked on the briefing Loadout tab. The weight class trades speed and stamina regen against damage taken;
   each set carries one passive (`pas`, checked with armourHas(k)). 'oathline' is the default and plays exactly like the old soldier. */
const ARMOUR_WT = {
  light: { name: 'Light', spd: 1.1, stam: 1.3, dmg: 1.2, pips: 1 },
  medium: { name: 'Medium', spd: 1, stam: 1, dmg: 1, pips: 2 },
  heavy: { name: 'Heavy', spd: 0.88, stam: 0.75, dmg: 0.78, pips: 3 },
};
const ARMOUR_PAS = {
  quiet: { name: 'Low Profile', desc: 'Bugs spot you 25% closer and hear your shots 25% less far.' },
  hands: { name: 'Fast Hands', desc: 'Reload 25% faster.' },
  none: { name: 'Standard Issue', desc: 'No passive. No surprises.' },
  medkit: { name: 'Field Kit', desc: '+2 stims.' },
  bandolier: { name: 'Bandolier', desc: '+2 grenades.' },
  lining: { name: 'Blast Lining', desc: 'Explosions do half damage to you and never knock you down.' },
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
  return a.name + ' · ' + w.name + '&#10;' + (a.wt === 'medium' ? 'Speed, stamina and damage taken: standard' : 'Speed ' + pc(w.spd) + ' · Stamina regen ' + pc(w.stam) + ' · Damage taken ' + pc(w.dmg)) + '&#10;' + ARMOUR_PAS[a.pas].name + ': ' + ARMOUR_PAS[a.pas].desc; }

/* planet hazards: one per mission from mission 2 (frost worlds never get heat) */
const HAZARDS = {
  ion: { name: 'Ion Storms', desc: 'Storms knock stratagems offline for 15 s at a time.', col: '#7ab8ff' },
  meteor: { name: 'Meteor Showers', desc: 'Burning rocks fall around you. They crush bugs too.', col: '#ff8a3a' },
  heat: { name: 'Scorching Heat', desc: 'Stamina recovers half as fast.', col: '#ff5a3c' },
  tremor: { name: 'Tremors', desc: 'Quakes slow you down and shake bugs out of the ground.', col: '#c8a070' },
};
const PACKS = { // backpack stats (Engineering Bay adds the bonus in brackets)
  jump: { name: 'Jump Pack', short: 'JUMP', cd: 5, dist: 270 },
  dog: { name: 'Guard Dog', short: 'DOG', ammo: 400, range: 280, rate: 0.12, dmg: 20 }, // (+100 ammo)
  supplypack: { name: 'Supply Pack', short: 'SUPPLY', charges: 4 }, // (+1)
  shieldpack: { name: 'Shield Pack', short: 'SHIELD', hp: 150, delay: 4, regen: 60 }, // (+50 hp)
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
  { id: 'robotics', name: 'Robotics Workshop', tiers: ['Sentries and shield domes last 50% longer; minefields drop 20 mines.', 'Sentries carry 50% more ammo; mine blasts are 25% wider.', 'Sentries fire 30% faster and carry 30% more ammo.'] },
  { id: 'hellpod', name: 'Hellpod Bay', tiers: ['Stratagem pods land 40% sooner.', 'Your reinforcement pod crushes a wider area.', 'Reinforce in 2 s instead of 4 s.'] },
  { id: 'medical', name: 'Medical Bay', tiers: ['Stims also refill your stamina, even at full health.', 'Slowly heal to 50 HP after 5 s without damage.', 'Carry 1 more stim.'] },
  { id: 'logistics', name: 'Logistics Deck', tiers: ['Resupply cooldown −25%.', 'Resupply pods also heal you to full.', 'Supply caches give double.'] },
  { id: 'scramblers', name: 'Signal Scramblers', tiers: ['Bugs take 25% longer to spot you.', 'Bugs see 15% less far.', 'Your gunfire is heard 30% less far.'] },
  { id: 'bridge', name: 'Command Bridge', tiers: ['Reinforcements recharge every 120 s.', 'Reinforcements recharge every 90 s.', 'Reinforcements recharge every 60 s.'] },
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

/* Difficulty multipliers. "Hard" is the original balance; "Normal" is the default. */
const DIFFS = [
  { name: 'Easy', desc: 'Aliens hit softer, die faster and come in small groups. 8 reinforcements.', dmg: 0.45, hp: 0.7, group: 0.55, wave: 1.6, cap: 0.6, nest: 1.7, lives: 8, cd: 0.8 },
  { name: 'Normal', desc: 'A fair fight for most players. 6 reinforcements.', dmg: 0.7, hp: 0.85, group: 0.75, wave: 1.25, cap: 0.8, nest: 1.3, lives: 6, cd: 0.9 },
  { name: 'Hard', desc: 'The original balance: big swarms, hard hits. 5 reinforcements.', dmg: 1, hp: 1, group: 1, wave: 1, cap: 1, nest: 1, lives: 5, cd: 1 },
  { name: 'Extreme', desc: 'Even bigger swarms and harder hits. 3 reinforcements.', dmg: 1.3, hp: 1.2, group: 1.3, wave: 0.85, cap: 1.2, nest: 0.8, lives: 3, cd: 1.1 },
];

/* Mission modifiers: optional risk for extra sample pay. They edit a per-mission copy of the difficulty (startMission), so
   they need no code of their own except Blackout (hides the minimap). `pay` adds to the sample multiplier. */
const MODIFIERS = [
  { id: 'frenzy', name: 'Frenzied', desc: 'Bugs run 25% faster.', pay: 0.25, apply: d => { d.speed *= 1.25; } },
  { id: 'glass', name: 'Glass Cannon', desc: 'You take 60% more damage, bugs have 30% less health.', pay: 0.2, apply: d => { d.dmg *= 1.6; d.hp *= 0.7; } },
  { id: 'swarm', name: 'Swarming', desc: 'Bigger groups, and waves come 20% sooner.', pay: 0.3, apply: d => { d.group *= 1.3; d.wave *= 0.8; } },
  { id: 'slow', name: 'Long cooldowns', desc: 'Stratagem cooldowns are 40% longer.', pay: 0.15, apply: d => { d.cd *= 1.4; } },
  { id: 'blackout', name: 'Blackout', desc: 'No minimap.', pay: 0.2, apply: () => {} },
];
const modById = id => MODIFIERS.find(m => m.id === id);
/* Veteran rank: XP from every mission (win or loss) raises the rank (1..VET_MAX); some ranks add a small permanent perk.
   At the top rank you can prestige: rank and XP reset, and each prestige adds +5% samples for good. */
const VET_MAX = 20;
const VET_PERKS = [
  { id: 'nade', r: 3, text: '+1 grenade' },
  { id: 'pay1', r: 5, text: '+5% samples' },
  { id: 'stim', r: 8, text: '+1 stim' },
  { id: 'cd', r: 10, text: 'Stratagem cooldowns −5%' },
  { id: 'reinf', r: 14, text: 'Reinforcements recharge 10% faster' },
  { id: 'pay2', r: 18, text: '+10% samples' },
];
const xpForRank = r => 150 + 75 * r; // XP to climb from rank r to r + 1
function rankOf(xp) { let r = 1; while (r < VET_MAX && xp >= xpForRank(r)) { xp -= xpForRank(r); r++; } return { rank: r, into: r >= VET_MAX ? 0 : xp, need: r >= VET_MAX ? 0 : xpForRank(r) }; }
const vetRank = () => rankOf(SAVE.xp).rank;
const hasPerk = id => { const p = VET_PERKS.find(x => x.id === id); return !!p && vetRank() >= p.r; };
const vetPay = () => (hasPerk('pay1') ? 0.05 : 0) + (hasPerk('pay2') ? 0.1 : 0) + 0.05 * SAVE.prestige;

/* Daily Op: the (UTC) date picks the planet, two modifiers and Hard difficulty, the same for everyone that day */
function dayKey() { return new Date().toISOString().slice(0, 10); }
function daySeed(k) { let h = 7; for (let i = 0; i < k.length; i++) h = (Math.imul(h, 31) + k.charCodeAt(i)) >>> 0; return h; }
function dailyLevel(k) { return 3 + ((mulberry32(daySeed(k))() * 14) | 0); }
function dailyMods(k) { const r = mulberry32(daySeed(k) ^ 0xda11), pool = MODIFIERS.map(m => m.id), out = []; while (out.length < 2) out.push(pool.splice((r() * pool.length) | 0, 1)[0]); return out; }
function dailyScore(win, kills, samples, deaths, clock, pay) { return Math.max(0, Math.round((kills * 10 + samples * 25 + (win ? 2000 + Math.max(0, 1500 - clock) : 0) - deaths * 150) * (1 + pay))); }

/* Melee (V or middle mouse). Picked on the briefing screen. */
const MELEE = {
  knife: { name: 'Combat Knife', short: 'KNIFE', dmg: 75, range: 36, arc: 1.7, cd: 0.45, knock: 160, stun: 0, pen: 1, desc: 'Fast, deadly slash.' },
  fists: { name: 'Fists', short: 'FISTS', dmg: 30, range: 30, arc: 1.4, cd: 0.3, knock: 650, stun: 0.9, pen: 0, desc: 'Weaker, but knocks aliens back and dazes them.' },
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
  flyer: { name: 'Descant', r: 11, hp: 30, speed: 215, dmg: 11, atk: 1, color: '#b07a3a', dark: '#4a2a10', armor: 0, fly: 1 },
  burrower: { name: 'Undertone', r: 17, hp: 170, speed: 150, dmg: 22, atk: 1.1, color: '#9a6a3a', dark: '#4a2e14', armor: 1, back: 0, under: 1 },
};

/* biomes, by mission: 1 hive, 2 ash, 3 frost, 4 hive ... Each has its own ground, rocks, haze, cracks, pools, light and weather. */
const PALETTES = [
  { name: 'Hive world', ground: '#8a6a3e', speck: ['#7a5c34', '#9a7848', '#6e5230'], rockDark: [92, 70, 44], rockLight: [176, 142, 96], rockTop: '#b39064', rim: '#a88a5c', bowl: ['#2e2216', '#4a3826', '#8a6e48'],
    haze: '200,120,40', hazeDark: '40,26,12', crack: '232,162,30', crackCore: '255,230,150', crackDark: '#3a2410', pool: ['#b07a10', '#e8a21e', 'rgba(255,230,150,.55)', '255,190,60'],
    dirt: '#6e5232', creep: false, ambient: 'rgb(176,146,124)', grade: ['rgba(70,90,120,1)', 'rgba(140,110,90,1)', 'rgba(240,150,50,1)'], weather: 'spores', mote: '210,226,110', pebble: '#5e4a30', deco: 'hive' },
  { name: 'Ash world', ground: '#5a5754', speck: ['#68645f', '#4a4744', '#73706a'], rockDark: [44, 42, 42], rockLight: [124, 118, 112], rockTop: '#8a857e', rim: '#958f86', bowl: ['#2c2a28', '#3f3c39', '#7f7b73'],
    haze: '160,80,34', hazeDark: '22,20,18', crack: '232,104,30', crackCore: '255,224,160', crackDark: '#2e1608', pool: ['#4fae1e', '#86f03a', 'rgba(220,255,160,.55)', '130,255,70'],
    dirt: '#4a4540', creep: true, creepRim: '#6c3a8c', vein: '80,230,215', ambient: 'rgb(146,138,166)', grade: ['rgba(40,110,160,1)', 'rgba(120,110,120,1)', 'rgba(235,120,45,1)'], weather: 'ash', mote: '205,200,195', pebble: '#3e3c39', deco: 'ash' },
  { name: 'Frost world', ground: '#b9c4cc', speck: ['#c8d2da', '#a8b4bc', '#d6dee4'], rockDark: [80, 92, 104], rockLight: [168, 180, 192], rockTop: '#c8d2da', rim: '#dfe6ec', bowl: ['#56646e', '#7d8a94', '#c0ccd4'],
    haze: '170,200,230', hazeDark: '60,80,100', crack: '90,200,255', crackCore: '220,250,255', crackDark: '#1c3a4c', pool: ['#3a8ab0', '#6cc8ee', 'rgba(230,250,255,.6)', '120,210,255'],
    dirt: '#5a5048', creep: false, ambient: 'rgb(150,168,200)', grade: ['rgba(60,120,180,1)', 'rgba(130,150,170,1)', 'rgba(200,220,240,1)'], weather: 'snow', mote: '255,255,255', pebble: '#7d8a94', deco: 'frost' },
];

const NAME_A = ['Ka', 'Vor', 'Tel', 'Mar', 'Zeph', 'Ul', 'Dra', 'Hes', 'Nyx', 'Or', 'Qua', 'Sil', 'Thal', 'Ixa'];
const NAME_B = ['tos', 'ria', 'mund', 'kar', 'lune', 'phis', 'dor', 'vex', 'ra', 'neth', 'gal', 'cyon'];
const NAME_C = ['Prime', 'IV', 'Minor', 'II', 'VII', 'Major', 'IX'];
