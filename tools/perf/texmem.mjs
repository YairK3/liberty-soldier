// node tools/perf/texmem.mjs [prefix ...]   graphics memory of painted sheets once decoded (width x height x 4), grouped by prefix.
// node tools/perf/texmem.mjs missions [heavy]   what each of the 12 missions loads in 2.5D, by part: MB on the card as RGBA8, then packed as BC7 (what a Mac
// holds). A new player's loadout, or with `heavy` the five stratagems that cost most. The lists are the game's own (tools/perf/sheets.mjs).
// Prefixes are paths under assets/painted/, for example: sw25- t25/ t25h/ p25/tb- e25-. Without any: every 2.5D set. Allowances: docs/25d.md, Memory.
import { readdirSync, openSync, readSync, closeSync, statSync } from 'node:fs';
if (process.argv[2] === 'missions') {
  const { loadGame, missions, heavyLoadout, PARTS } = await import('./sheets.mjs'), G = await loadGame(), heavy = process.argv[3] === 'heavy', loadout = heavy ? heavyLoadout(G, 5) : null; if (heavy) console.log('loadout: ' + loadout.join(', '));
  const L = missions(G, { loadout }), P = PARTS.filter(p => L.some(m => m.cost[p] > 0)), row = (a, m, k) => console.log(a.padEnd(26) + P.concat('total').map(p => m[k][p].toFixed(0).padStart(11)).join(''));
  for (const [k, t] of [['cost', 'RGBA8, MB'], ['packed', 'BC7, MB']]) { console.log('\n' + t.padEnd(26) + P.concat('total').map(p => p.padStart(11)).join('')); for (const m of L) row(`${m.level} ${m.planet} ${m.faction} ${m.main}`, m, k); }
  process.exit(0);
}
const root = new URL('../../assets/painted/', import.meta.url).pathname;
function size(file) { // width and height from the WebP header
  const b = Buffer.alloc(40), f = openSync(file, 'r'); readSync(f, b, 0, 40, 0); closeSync(f);
  const k = b.toString('latin1', 12, 16);
  if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (k === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 16383), 1 + ((v >>> 14) & 16383)]; }
  if (k === 'VP8 ') return [b.readUInt16LE(26) & 16383, b.readUInt16LE(28) & 16383];
  throw new Error('not a WebP: ' + file);
}
const files = readdirSync(root, { recursive: true }).map(String).filter(f => f.endsWith('.webp'));
const asked = process.argv.slice(2), sets = asked.length ? asked : ['sw25-', 't25/', 't25h/', 't25f/', 'd25-', 'e25-', 'ti25-', ...new Set(files.filter(f => f.startsWith('p25/')).map(f => f.replace(/^(p25\/[a-z0-9]+)[-./].*$/, '$1')))];
for (const s of sets) {
  const L = files.filter(f => f.startsWith(s)).map(f => { const [w, h] = size(root + f); return { f, w, h, mb: w * h * 4 / 1048576, disk: statSync(root + f).size / 1048576 }; });
  if (!L.length) continue;
  const sum = k => L.reduce((a, o) => a + o[k], 0), big = L.sort((a, b) => b.mb - a.mb).slice(0, asked.length ? 8 : 2), over = L.filter(o => Math.max(o.w, o.h) > 4096);
  console.log(`${s.padEnd(12)} ${String(L.length).padStart(4)} files ${sum('mb').toFixed(0).padStart(6)} MB decoded ${sum('disk').toFixed(1).padStart(6)} MB on disk${over.length ? `  ${over.length} sheets over 4096 px` : ''}`);
  for (const o of big) console.log(`    ${o.mb.toFixed(0).padStart(4)} MB  ${o.w}x${o.h}  ${o.f}`);
}
