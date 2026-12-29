// Which sheets a 2.5D mission loads and what they cost on the card, worked out in Node: the game's own scripts run against a dummy page, so
// the lists are the real files(biome, world) of every set. Used by texmem.mjs (missions) and tests/art25.mjs.
import vm from 'node:vm';
import { readFileSync, existsSync, openSync, readSync, closeSync } from 'node:fs';
const ROOT = new URL('../../', import.meta.url).pathname, MB = 1048576, MIPS = 1.34;

export function webpSize(file) { // width and height from the WebP header
  const b = Buffer.alloc(40), f = openSync(file, 'r'); readSync(f, b, 0, 40, 0); closeSync(f);
  const k = b.toString('latin1', 12, 16);
  if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (k === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 16383), 1 + ((v >>> 14) & 16383)]; }
  if (k === 'VP8 ') return [b.readUInt16LE(26) & 16383, b.readUInt16LE(28) & 16383];
  throw new Error('not a WebP: ' + file);
}

/* the game's globals without a browser. Files that need a real page (menus, the renderer) stop half way: nothing here asks them for anything. */
export async function loadGame(search = '?view=25d&dev') {
  const dummy = () => { const own = {}; return new Proxy(function () {}, {
    get(t, k) { if (k === Symbol.toPrimitive) return h => h === 'string' ? '' : 0; if (k === Symbol.iterator) return function* () {}; if (k === 'then') return undefined; if (k in own) return own[k]; if (k === 'length' || k === 'width' || k === 'height') return 0; return own[k] = dummy(); },
    set(t, k, v) { own[k] = v; return true; }, apply: () => dummy(), construct: () => dummy(), has: () => true }); };
  const kept = {}, localStorage = { getItem: k => k in kept ? kept[k] : null, setItem: (k, v) => { kept[k] = String(v); }, removeItem: k => { delete kept[k]; } }, none = () => {}, C = class {};
  class Path2D {} for (const k of ['moveTo', 'lineTo', 'closePath', 'arc', 'ellipse', 'rect', 'quadraticCurveTo', 'bezierCurveTo', 'addPath']) Path2D.prototype[k] = none;
  const g = { console: { log: none, warn: none, info: none, error: none }, localStorage, sessionStorage: localStorage, URLSearchParams, URL, performance, structuredClone, setTimeout: () => 0, clearTimeout: none, setInterval: () => 0, clearInterval: none,
    requestAnimationFrame: () => 0, cancelAnimationFrame: none, addEventListener: none, removeEventListener: none, dispatchEvent: none, matchMedia: () => ({ matches: false, addEventListener: none }), location: { search, href: 'http://localhost/' + search, hash: '' },
    navigator: { userAgent: 'node', getGamepads: () => [], maxTouchPoints: 0 }, innerWidth: 1440, innerHeight: 900, devicePixelRatio: 2, document: dummy(), Image: class {}, Path2D, HTMLElement: C, HTMLCanvasElement: class {}, HTMLImageElement: class {}, CanvasRenderingContext2D: class {}, DOMMatrix: class {},
    fetch: async u => { const f = ROOT + String(u).replace(/\?.*/, ''); return existsSync(f) ? { ok: true, json: async () => JSON.parse(readFileSync(f, 'utf8')) } : { ok: false }; } };
  g.window = g.self = g; vm.createContext(g); const stopped = [];
  for (const [, f] of readFileSync(ROOT + 'index.html', 'utf8').matchAll(/\['([\w-]+\.js)'/g)) if (f !== '11-main.js') try { vm.runInContext(readFileSync(ROOT + 'js/' + f, 'utf8'), g, { filename: f }); } catch (e) { stopped.push(f + ': ' + e.message); }
  const run = code => vm.runInContext(code, g);
  if (/25d/.test(search)) { await run('PL25.wait'); await new Promise(r => setImmediate(r)); }
  run('GLX.on = true'); // normals and heights are only loaded for the WebGL renderer
  return { run, stopped };
}

/* what one sheet costs, MB: images get mips; a colour sheet's normals and height end up in one texture of half its width and height (lit25Atlas,
   08y) and are let go; the ground materials live in two texture arrays of fixed size (t25GL, 07o). */
export const PARTS = ['ground', 'scenery', 'units', 'special', 'bases', 'soldier', 'machines', 'objectives', 'boss', 'mini', 'arena', 'other'];
export function partOf(n) {
  if (/^t25\/((\w+-)?floor|m-)/.test(n)) return 'ground'; if (/^(t25|p25\/life-)/.test(n)) return 'scenery';
  if (/^(sw25-cantor|p25\/md-)/.test(n)) return 'mini'; if (/^p25\/ar-/.test(n)) return 'arena'; // the Cantor and the Distrainer; the boss arenas
  if (/^(sw25-(sforza|refrain|legato)|p25\/(su|sup|au|auditor|nt)-)/.test(n)) return 'special'; // docs/enemies.md, at most two types a mission
  if (/^(sw25-|p25\/ti-)/.test(n)) return 'units'; if (/^(site25|brood25|p25\/tb-)/.test(n)) return 'bases'; if (/^[de]25-/.test(n)) return 'boss';
  if (/^p25\/(sol-|gun-|kit-(cape|pack|knife))/.test(n)) return 'soldier'; if (/^p25\/(obj|prop|camp)-/.test(n)) return 'objectives'; if (/^p25\//.test(n)) return 'machines'; return 'other';
}
const SIZE = new Map();
export function sheetSize(n) { let s = SIZE.get(n); if (!s) { const f = ROOT + 'assets/painted/' + n + '.webp'; SIZE.set(n, s = existsSync(f) ? webpSize(f) : [0, 0]); } return s; }
export function sheetMB(n, all) {
  const [w, h] = sheetSize(n), full = w * h * 4 / MB;
  if (/^t25\/m-/.test(n)) return /-g$/.test(n) ? full * MIPS : (/-n$/.test(n) ? 1024 * 1024 : 2048 * 2048) * 4 * MIPS / MB;
  if (/^t25\/(\w+-)?floor/.test(n)) return full * MIPS;
  const m = /^(.*)-([nh])$/.exec(n); if (m && !/^sw25-/.test(n) && all.has(m[1])) return m[2] === 'n' ? sheetSize(m[1]).reduce((a, v) => a * (v >> 1), 4) / MB : 0;
  return full * MIPS;
}
/* the same once the card has packed it as BC7 (08y-texpack; canPack and packSkip in 08z-gl): a quarter, except shape data and small sheets */
export function packedMB(n, all) { const v = sheetMB(n, all), [w, h] = sheetSize(n); return /-(n|h|nh|dn|tn)$/.test(n) || w * h < 65536 ? v : v / 4; }
export function costOf(names, packed) { const o = Object.fromEntries(PARTS.map(p => [p, 0])), all = new Set(names), mb = packed ? packedMB : sheetMB; let t = 0; for (const n of all) { const v = mb(n, all); o[partOf(n)] += v; t += v; } o.total = t; o.sheets = all.size; return o; }

/* the stratagems that cost most memory together, for the worst case the player can bring */
export function heavyLoadout(G, level) {
  const { run } = G, names = ids => [...run(`(() => { SAVE.loadout = ${JSON.stringify(ids)}; const w = G.world; return art25List(w); })()`)];
  run(`G.world = genWorld(${level})`); const got = [], ids = [...run('CALLINS.filter(c => !c.bonus && c.cat !== "extract").map(c => c.id)')];
  while (got.length < run('MAX_LOADOUT')) { let best = null, bm = -1; for (const id of ids) if (!got.includes(id)) { const v = costOf(names([...got, id])).total; if (v > bm) { bm = v; best = id; } } got.push(best); }
  return got;
}
/* one row a mission: { level, planet, faction, main, names, cost }. o.loadout, o.armour: what the player brings (else a new player's) */
export function missions(G, o = {}) {
  const { run } = G; run(`SAVE.loadout = ${o.loadout ? JSON.stringify(o.loadout) : 'DEFAULT_LOADOUT.slice()'}; SAVE.armour = ${JSON.stringify(o.armour || 'oathline')}`);
  const out = []; for (let level = 1; level <= 12; level++) { const r = JSON.parse(run(`(() => { const w = G.world = genWorld(${level}); G.faction = w.faction; G.level = ${level}; return JSON.stringify({ level: ${level}, planet: w.pal.deco, faction: w.faction, main: w.main, names: [...art25List(w)] }); })()`)); r.cost = costOf(r.names); r.packed = costOf(r.names, true); out.push(r); }
  return out;
}
