/* ===================== core: utils, save, input, audio ===================== */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const d2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
function angDiff(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- save ---------- */
const SAVE_KEY = 'hive_drop_v1'; // kept from the game's first name (Hive Drop) so existing saves still load
const SAVE_VER = 2;
/* Dev mode: ?dev in the address unlocks every mission, weapon, stratagem, ship module and trim, for testing. It runs on
   its own copy of the save (made from the real one the first time), so the real progress is never written. */
const DEV = typeof location !== 'undefined' && !['0', null].includes(new URLSearchParams(location.search).get('dev'));
/* ?perf shows the speed readout, ?perf=run plays the speed test (11b-perf.js, loaded only then). The test starts from a fresh save
   under a key that is never written, and nothing else on this device can be changed while it runs. */
const PERF = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('perf') : null, PERF_RUN = PERF === 'run';
const STORE_KEY = PERF_RUN ? SAVE_KEY + '_perf' : DEV ? SAVE_KEY + '_dev' : SAVE_KEY;
if (PERF_RUN && !new URLSearchParams(location.search).has('view')) location.replace('?' + new URLSearchParams([...new URLSearchParams(location.search), ['view', '25d'], ['perfstage', '1']])); // both views: 2.5D first, then top-down
if (PERF_RUN) for (const k of ['setItem', 'removeItem', 'clear']) { const f = Storage.prototype[k]; Storage.prototype[k] = function (...a) { if (this !== localStorage) return f.apply(this, a); }; }
const SUIT_TRIMS = {
  issued: { label: 'Issued', col: '' },
  tide: { label: 'Tide', col: '#27deff' },
  ember: { label: 'Ember', col: '#ff6840' },
  lime: { label: 'Citron', col: '#bbfa44' },
  pearl: { label: 'Pearl', col: '#fffef1', lock: 'Secure a sector' },
  aurora: { label: 'Aurora', col: '#ec83ff', lock: 'Win Last Light' },
  garnet: { label: 'Garnet', col: '#ff2f55', lock: 'Earn 30 commendation tiers', aw: 30 }, // aw: tiers earned in 10g-awards.js
  cobalt: { label: 'Cobalt', col: '#4f7dff', lock: 'Earn 75 commendation tiers', aw: 75 }
};
function trimAllowed(s, id) {
  return typeof id === 'string' && Object.hasOwn(SUIT_TRIMS, id) && (DEV ||
    (id !== 'pearl' || s.sector > 1) && (id !== 'aurora' || !!Object.keys(s.elite || {}).length) &&
    (!SUIT_TRIMS[id].aw || !!s.aw && Object.values(s.aw.t).reduce((n, v) => n + v, 0) >= SUIT_TRIMS[id].aw));
}
// Graphics share the campaign save, including export/import. Shake and flash live in acc.
const GRAPHICS_PRESETS = {
  Auto:   { lighting: 'High', shadows: 'On', particles: 'High', weather: 'Full', scale: 100, cap: 'Unlimited', fps: 'Off', terrain: 'Normal' },
  Low:    { lighting: 'Off', shadows: 'Off', particles: 'Low', weather: 'Off', scale: 50, cap: '30', fps: 'Off', terrain: 'Near' },
  Medium: { lighting: 'Low', shadows: 'Off', particles: 'Medium', weather: 'Reduced', scale: 75, cap: '60', fps: 'Off', terrain: 'Normal' },
  High:   { lighting: 'High', shadows: 'On', particles: 'High', weather: 'Full', scale: 90, cap: '60', fps: 'Off', terrain: 'Normal' },
  Ultra:  { lighting: 'High', shadows: 'On', particles: 'High', weather: 'Full', scale: 100, cap: 'Unlimited', fps: 'Off', terrain: 'Far' }
};
function graphicsPreset(preset) { return { preset, ...GRAPHICS_PRESETS[preset] }; }
function readGraphics(s) {
  const g = s.graphics;
  if (!g) return graphicsPreset(s.gfx === 'low' ? 'Low' : 'Auto');
  const own = { cap: ['30', '60', 'Unlimited'].includes(g.cap) ? g.cap : undefined, fps: g.fps === 'On' ? 'On' : 'Off' }; // rows of their own beside the quality
  if (typeof g.preset === 'string' && Object.hasOwn(GRAPHICS_PRESETS, g.preset)) { const q = graphicsPreset(g.preset); return { ...q, cap: own.cap || q.cap, fps: own.fps }; }
  const out = graphicsPreset('Auto');
  if (g.preset !== 'Custom') return out;
  out.preset = 'Custom';
  for (const key of ['lighting', 'shadows', 'particles', 'weather', 'cap', 'terrain']) {
    if (Object.values(GRAPHICS_PRESETS).some(p => p[key] === g[key])) out[key] = g[key];
  }
  if (g.fps === 'On') out.fps = 'On';
  if (Number.isInteger(g.scale)) out.scale = clamp(g.scale, 50, 100);
  return out;
}
// Canonical actions retain the original names consumed by the simulation.
// Map physical keys at the input boundary, so old saves and recorded sequences still work.
const CONTROL_NAMES = {
  KeyW: 'Move up', KeyA: 'Move left', KeyS: 'Move down', KeyD: 'Move right',
  ShiftLeft: 'Sprint', AltLeft: 'Sneak', KeyC: 'Dive', KeyE: 'Use',
  Mouse0: 'Fire', Mouse2: 'Focus aim', KeyR: 'Reload', KeyQ: 'Swap weapon',
  Digit1: 'Primary', Digit2: 'Support', Digit3: 'Sidearm', KeyV: 'Melee',
  KeyG: 'Grenade', KeyF: 'Heal', KeyX: 'Backpack', KeyZ: 'Ping',
  Space: 'Stratagems', Tab: 'Map', KeyM: 'Mute', Mouse1: 'Melee shortcut', ControlLeft: 'Dive shortcut'
};
const CONTROL_ACTIONS = Object.keys(CONTROL_NAMES);
const CONTROL_SCALES = [85, 100, 115, 130];
const VALID_BINDING = /^(?:Key[A-Z]|Digit[0-9]|Mouse[0-4]|Numpad[0-9]|Space|Tab|ShiftLeft|ControlLeft|AltLeft|Minus|Equal|Backquote|BracketLeft|BracketRight|Backslash|IntlBackslash|Semicolon|Quote|Comma|Period|Slash)$/;
function readControls(raw) {
  const c = raw && typeof raw === 'object' ? raw : {}, bind = {}, used = new Set();
  // Keep complete swaps. Damaged/conflicting maps reset as one unit to guarantee every action has a key.
  for (const action of CONTROL_ACTIONS) {
    const v = c.bind?.[action] ?? action;
    if (typeof v !== 'string' || !VALID_BINDING.test(v) || used.has(v)) {
      for (const a of CONTROL_ACTIONS) bind[a] = a;
      break;
    }
    bind[action] = v; used.add(v);
  }
  const scale = k => CONTROL_SCALES.includes(c[k]) ? c[k] : 100;
  return { bind, hud: scale('hud'), map: scale('map'), blast: [0.3, 0.6, 1].includes(c.blast) ? c.blast : 1,
    sprint: c.sprint === true, sneak: c.sneak === true, near: c.near === true, focus: c.focus === true, assist: c.assist !== false, quick: c.quick === true,
    alerts: c.alerts !== false, compass: c.compass !== false, barks: c.barks !== false, streak: c.streak !== false,
    orders: c.orders !== false, icons: c.icons !== false };
}
const SAVE_DEFAULTS = () => ({ ver: SAVE_VER, controls: readControls(), level: 1, best: 1, wins: 0, kills: 0, deaths: 0, sound: true, vol: 1, sfxVol: 1, musVol: 0.8, loadout: null, kits: [], gfx: 'high', graphics: graphicsPreset('Auto'), difficulty: 1, melee: 'knife', tutDone: false, hints: { on: true, vet: 0, seen: {} }, samples: { c: 0, r: 0 }, unlocked: null, primary: 'rifle', booster: 'vitals', sidearm: 'pistol', nade: 'frag', lib: 0, sector: 1, ship: {}, order: null, medals: {}, wpn: {}, acc: { shake: 1, flash: 1, stop: true, kick: 1, sticky: false }, mods: [], daily: {}, xp: 0, prestige: 0, armour: 'oathline', war: null , op: null, diffSet: false, aw: null, goal: null, vopt: {}, bossBest: {} });
/* Turns anything (a damaged, hand-edited, imported or old save) into a save the game can run on: every field the code
   relies on gets the right type and range, unknown fields are dropped. Never throws. */
function sanitizeSave(s) {
  const def = SAVE_DEFAULTS();
  if (!s || typeof s !== 'object' || Array.isArray(s)) s = {};
  const num = (v, d, lo, hi) => { v = v === '' || (typeof v !== 'number' && typeof v !== 'string') ? NaN : +v; return Number.isFinite(v) ? clamp(v, lo, hi) : d; }; // null, true and [] are damage, not 0 or 1
  const int = (v, d, lo, hi) => Math.floor(num(v, d, lo, hi));
  const str = (v, d) => (typeof v === 'string' && v.length < 40 ? v : d);
  const id = (v, d) => (str(v, '') in {} ? d : str(v, d)); // 'constructor' and friends are found in every lookup table
  def.level = int(s.level, 1, 1, 9999);
  def.best = Math.max(def.level, int(s.best, 1, 1, 9999)); // the mission picker allows 1..best
  def.wins = int(s.wins, 0, 0, 1e9); def.kills = int(s.kills, 0, 0, 1e12); def.deaths = int(s.deaths, 0, 0, 1e9);
  def.xp = int(s.xp, 0, 0, 1e9); def.prestige = int(s.prestige, 0, 0, 99);
  def.sound = s.sound !== false;
  def.vol = num(s.vol, 1, 0, 1); def.sfxVol = num(s.sfxVol, 1, 0, 1); def.musVol = num(s.musVol, 0.8, 0, 1);
  def.controls = readControls(s.controls);
  def.graphics = readGraphics(s);
  def.gfx = def.graphics.lighting === 'Off' ? 'low' : 'high';
  def.difficulty = int(s.difficulty, 1, 0, 3);
  def.diffSet = s.diffSet === true || (s.diffSet == null && (s.difficulty != null || s.level != null)); // asked once on the first launch (diffFirst); any save from before that question counts as answered
  def.melee = id(s.melee, 'knife'); def.primary = id(s.primary, 'rifle'); def.booster = id(s.booster, 'vitals');
  def.armour = id(s.armour, 'oathline'); // an unknown or locked id falls back to the Oath Line in armourId()
  def.sidearm = id(s.sidearm, 'pistol'); def.nade = id(s.nade, 'frag'); // validated against SIDEARMS / THROWABLES (and unlocks) when used
  def.tutDone = !!s.tutDone;
  for (const k of ['walker', 'rover']) if (s.vopt && typeof s.vopt[k] === 'string' && s.vopt[k].length < 20) def.vopt[k] = s.vopt[k]; // vehicle options (05g-vehicles), checked when used
  { // field tips (10g-hints.js): on/off, the ones already shown, and `vet` = the highest mission known when a save from before the tips was loaded (0 = a new player): tips for things met by then stay quiet
    const h = s.hints && typeof s.hints === 'object' && !Array.isArray(s.hints) ? s.hints : null;
    def.hints = { on: !h || h.on !== false, vet: h ? int(h.vet, 0, 0, 9999) : def.wins >= 3 ? def.best : 0, seen: {} };
    if (h && h.seen && typeof h.seen === 'object') for (const k of Object.keys(h.seen).slice(0, 120)) if (/^[a-z0-9-]{1,24}$/.test(k) && h.seen[k]) def.hints.seen[k] = 1;
  }
  def.goal = typeof s.goal === 'string' && /^[a-z0-9]{1,20}(:[1-3])?$/.test(s.goal) ? s.goal : null; // the pinned purchase (10g-goal.js); an unknown or owned id is ignored there
  def.wpn = {}; // weapon XP and attachments (04g-attachments.js): { id: { k: kills, a: { slot: attachment id }, cf, ci } }; ids are checked when used
  // cf = three saved slot maps and ci = the active one (0..3, 3 = stock) of the Weaponry screen (10e-weaponry.js); only kept with a valid cf
  const slots = o => { const a = {}; if (o && typeof o === 'object') for (const k of ['optic', 'muzzle', 'mag', 'under']) if (typeof o[k] === 'string' && o[k].length < 20) a[k] = o[k]; return a; };
  if (s.wpn && typeof s.wpn === 'object') {
    for (const id of Object.keys(s.wpn).slice(0, 24)) {
      const r = s.wpn[id]; if (!(id.length < 20 && r && typeof r === 'object')) continue;
      const rec = def.wpn[id] = { k: int(r.k, 0, 0, 1e9), a: slots(r.a) };
      if (Array.isArray(r.cf) && r.cf.length === 3) { rec.cf = r.cf.map(slots); rec.ci = Number.isInteger(r.ci) && r.ci >= 0 && r.ci <= 3 ? r.ci : 0; }
    }
  }
  else if (def.kills) def.wpn[def.primary] = { k: Math.floor(def.kills / 2), a: {} }; // old saves: half the lifetime kills go to the primary in use
  def.lib = int(s.lib, 0, 0, 99); def.sector = int(s.sector, 1, 1, 9999);
  const wr = s.war; // campaign war map (10b-warmap.js): null or v 1 = old save, migrated from best on first use
  if (wr && typeof wr === 'object' && Array.isArray(wr.p)) def.war = { v: wr.v === 2 ? 2 : 1, s: int(wr.s, 1, 1, 9999), p: wr.p.slice(0, 12).map(v => int(v, 0, 0, 100)), a: (Array.isArray(wr.a) ? wr.a : []).filter(e => e && typeof e === 'object').slice(0, 4).map(e => ({ i: int(e.i, 0, 0, 11), left: int(e.left, 1, 1, 9) })), n: int(wr.n, 0, 0, 1e6) };
  if (def.war) {
    def.war.tasks = (Array.isArray(wr.tasks) ? wr.tasks : []).slice(0, 12).map(n => int(n, 0, 0, 3));
    def.war.routes = int(wr.routes, 0, 0, 4095);
  }
  const lf = s.lastFront;
  def.lastFront = lf && Number.isInteger(lf.level) ? {
    level: int(lf.level, 1, 1, 9999), win: !!lf.win, quit: !!lf.quit, defended: !!lf.defended, freed: !!lf.freed,
    from: int(lf.from, 0, 0, 100), to: int(lf.to, 0, 0, 100), opened: int(lf.opened, 0, 0, 12),
    lost: (Array.isArray(lf.lost) ? lf.lost : []).slice(0, 4).map(n => int(n, 1, 1, 9999))
  } : null;
  def.elite = {};
  if (s.elite && typeof s.elite === 'object' && !Array.isArray(s.elite))
    for (const k of Object.keys(s.elite)) if (/^[1-9]\d{1,3}$/.test(k) && +k > 10 && Number.isInteger(s.elite[k]) && s.elite[k] > 0)
      def.elite[k] = Math.min(1e6, s.elite[k]);
  def.aw = null; // commendations, title and personal bests (10g-awards.js); null = not counted yet, awardsInit fills it from the rest of the save
  const obj = o => o && typeof o === 'object' && !Array.isArray(o) ? o : {}, aw = s.aw;
  if (aw && typeof aw === 'object' && !Array.isArray(aw)) {
    def.aw = { n: {}, t: {}, s: [...new Set((Array.isArray(aw.s) ? aw.s : []).filter(x => typeof x === 'string' && /^\w{1,16}$/.test(x)))].slice(0, 60), title: typeof aw.title === 'string' && /^[a-z]{0,10}$/.test(aw.title) ? aw.title : '', rec: {} };
    for (const k of Object.keys(obj(aw.n)).slice(0, 80)) if (/^[a-z]{1,10}$/.test(k)) def.aw.n[k] = int(aw.n[k], 0, 0, 1e12);
    for (const k of Object.keys(obj(aw.t)).slice(0, 80)) if (/^[a-z]{1,10}$/.test(k)) def.aw.t[k] = int(aw.t[k], 0, 0, 3);
    for (const k of Object.keys(obj(aw.rec)).slice(-120)) if (/^[1-9]\d{0,3}$/.test(k) && Array.isArray(aw.rec[k])) def.aw.rec[k] = [1e6, 1e6, 1, 3, 3, 3, 3].map((hi, i) => int(aw.rec[k][i], 0, 0, hi));
  }
  def.trim = trimAllowed(def, s.trim) ? s.trim : 'issued';
  def.pb = {}; // personal bests of one mission (10g-stats): 0 = none yet
  for (const k of ['streak', 'blast', 'quiet', 'kills', 'clutch', 'quick']) def.pb[k] = int(s.pb && s.pb[k], 0, 0, 1e6);
  const op = s.op; // a running operation (06e-ops.js): old saves have none; a broken one is dropped
  if (op && typeof op === 'object' && Array.isArray(op.steps) && op.steps.length >= 2 && op.steps.length <= 3 && op.steps.every(x => typeof x === 'string' && x.length < 12)) {
    const n = op.steps.length, res = (Array.isArray(op.res) ? op.res : []).slice(0, n).map(v => (v ? 1 : 0)), i = int(op.i, res.length, 0, n - 1);
    def.op = { lvl: int(op.lvl, 1, 1, 9999), name: str(op.name, 'Iron Psalm'), steps: op.steps.slice(), mods: (Array.isArray(op.mods) ? op.mods : []).filter(x => typeof x === 'string' && x.length < 12).slice(0, 2), i: Math.min(i, res.length), res: res.slice(0, Math.min(i, res.length)), di: int(op.di, 1, 0, 3) };
  }
  const sm = s.samples && typeof s.samples === 'object' ? s.samples : {};
  def.samples = { c: int(sm.c, 0, 0, 1e9), r: int(sm.r, 0, 0, 1e9) };
  // Preset roster and lock checks run after the game data has loaded.
  const kitIds = v => Array.isArray(v) ? v.slice(0, 12).map(x => str(x, '')) : [];
  def.kits = (Array.isArray(s.kits) ? s.kits : []).slice(0, 6).filter(k => k && str(k.name, '').trim()).map(k => ({
    name: k.name.trim().slice(0, 24), primary: str(k.primary, ''), sidearm: str(k.sidearm, ''),
    nade: str(k.nade, ''), armour: str(k.armour, ''), booster: str(k.booster, ''), melee: str(k.melee, ''),
    loadout: kitIds(k.loadout), att: kitIds(k.att)
  }));
  def.loadout = Array.isArray(s.loadout) ? s.loadout.filter(x => typeof x === 'string').slice(0, 12) : null;
  def.unlocked = Array.isArray(s.unlocked) ? s.unlocked.filter(x => typeof x === 'string' && !(x in {})).slice(0, 200) : null;
  def.loSeen = Array.isArray(s.loSeen) ? s.loSeen.filter(x => typeof x === 'string' && x.length < 40).slice(0, 200) : null; // unlocked items already looked at on the loadout; null = everything owned so far (10h-prep)
  if (Array.isArray(s.ship)) { const o = {}; for (const id of s.ship) if (typeof id === 'string') o[id] = id === 'bridge' ? 2 : 1; def.ship = o; } // old saves: one-off modules become tier 1 (the old bridge already gave 90 s, tier 2)
  else if (s.ship && typeof s.ship === 'object') for (const id in s.ship) { const t = int(s.ship[id], 0, 0, 3); if (t) def.ship[id] = t; }
  const medals = s.medals && typeof s.medals === 'object' ? s.medals : {};
  for (const k in medals) if (/^\d{1,4}$/.test(k) && ['bronze', 'silver', 'gold'].includes(medals[k])) def.medals[k] = medals[k];
  if (s.bossBest && typeof s.bossBest === 'object') for (const k in s.bossBest) if (/^[a-z]{1,16}[0-3]$/.test(k) && +s.bossBest[k] > 0) def.bossBest[k] = num(s.bossBest[k], 0, 1, 1e5); // fastest boss kills in seconds, by boss and difficulty
  const o = s.order;
  if (o && typeof o === 'object' && typeof o.k === 'string' && o.reward && typeof o.reward === 'object') {
    def.order = { k: o.k, goal: Math.max(1, int(o.goal, 1, 1, 1e6)), prog: int(o.prog, 0, 0, 1e6), n: Math.max(1, int(o.n, 1, 1, 1e6)), reward: { c: int(o.reward.c, 0, 0, 1e6), r: int(o.reward.r, 0, 0, 1e6) } };
    for (const k in o) if (!(k in def.order) && (typeof o[k] === 'string' || typeof o[k] === 'number' || typeof o[k] === 'boolean') && String(o[k]).length < 60) def.order[k] = o[k]; // keep extra order details
  }
  const ac = s.acc && typeof s.acc === 'object' ? s.acc : {};
  def.acc = { shake: num(ac.shake, 1, 0, 1), flash: num(ac.flash, 1, 0, 1), stop: ac.stop !== false, kick: [0, 0.5, 1].includes(+ac.kick) ? +ac.kick : 1, sticky: ac.sticky === true };
  def.mods = Array.isArray(s.mods) ? s.mods.filter(x => typeof x === 'string').slice(0, 8) : [];
  const dl = s.daily && typeof s.daily === 'object' ? s.daily : {};
  for (const k of Object.keys(dl).slice(-60)) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && dl[k] && typeof dl[k] === 'object') def.daily[k] = { score: int(dl[k].score, 0, 0, 1e9), win: !!dl[k].win, kills: int(dl[k].kills, 0, 0, 1e9), time: int(dl[k].time, 0, 0, 1e6) };
  // reduced motion is the default for players who ask their system for it (until they pick something themselves)
  if (!s.acc && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) def.acc = { shake: 0.5, flash: 0.5, stop: false, kick: 0.5, sticky: false };
  return def;
}
let saveFailed = false; // shown on the settings tab when the browser refuses to store the save (private mode, full disk)
let lastStoredSave = null;
const SAVE = (() => {
  let raw = null;
  try { lastStoredSave = localStorage.getItem(STORE_KEY); raw = JSON.parse(lastStoredSave || (DEV && localStorage.getItem(SAVE_KEY)) || 'null'); } catch (e) { /* ignore: a broken save starts fresh */ }
  const s = sanitizeSave(raw);
  if (DEV) { s.sector = 1; s.samples = { c: 999, r: 999 }; s.xp = 1e9; } // sector 1 = missions 1-12; top veteran rank
  return s;
})();
function writeProfile(profile) {
  if (PERF_RUN) return;
  try {
    // A second window used by Wing may still hold yesterday's campaign.
    // Never replace a newer on-disk profile with that window's stale copy.
    if (localStorage.getItem(STORE_KEY) !== lastStoredSave) {
      saveFailed = true;
      if (!document.getElementById('profileConflict')) {
        const warning = document.createElement('div');
        warning.id = 'profileConflict'; warning.setAttribute('role', 'alert');
        warning.textContent = 'Another window changed the save. Export this session in Settings if needed, then reload to use the newer save.';
        document.body.append(warning);
      }
      return;
    }
    const raw = JSON.stringify(profile);
    localStorage.setItem(STORE_KEY, raw); lastStoredSave = raw; saveFailed = false;
  } catch { saveFailed = true; }
}
function saveGame() {
  if (typeof G !== 'undefined' && G.range) {
    // Keep pause preferences over the campaign that entered the range.
    if (!G.range.campaign) return;
    const state = { ...G.range.campaign };
    for (const k of ['sound','vol','sfxVol','musVol','gfx','graphics','controls','acc']) state[k] = SAVE[k];
    return writeProfile(state);
  }
  writeProfile(SAVE);
}
/* replace the whole save in place (import, reset): the SAVE object itself must stay the same one */
function replaceSave(s) { const n = sanitizeSave(s); for (const k of Object.keys(SAVE)) delete SAVE[k]; Object.assign(SAVE, n); if (typeof awardsInit === 'function') awardsInit(); applyControls(); applyGraphics(); saveGame(); }
function exportSave() { return JSON.stringify(Object.assign({ game: 'liberty-soldier' }, SAVE), null, 1); }

/* ---------- input ---------- */
const keys = Object.create(null);
const mouse = { sx: 0, sy: 0, down: false, consumed: false, moved: false };
const input = { onDown: null, onUp: null, onClear: null, onHide: null, active: false };
function clearKeys() {
  for (const k in keys) keys[k] = false;
  mouse.down = false; mouse.rdown = false; mouse.consumed = false; mouse.focus = false;
  if (input.onClear) input.onClear();
}
// Key and button events are translated together by 12-controls.
addEventListener('blur', () => { clearKeys(); if (input.onHide) input.onHide(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearKeys(); if (input.onHide) input.onHide(); } });

/* audio: AU lives in 01a-audio.js */
const OPS_ACTIONS = []; // Optional briefing activities registered by gameplay modules.
