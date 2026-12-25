/* Collects 2.5D Swarm bakes made into separate folders (so types can bake side by side) into the game:
   node tools/swarm25/assemble.mjs <dir> [<dir> ...]   copies every sw25-*.webp into assets/painted/, merges the swarm25.json layouts
   into assets/painted/swarm25.json and rewrites the SWL25 table in js/07q-swarm25.js. Later folders win. */
import { readFile, writeFile, readdir, copyFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..'), OUT = join(ROOT, 'assets/painted'), JS = join(ROOT, 'js/07q-swarm25.js');
let L = { types: {} }; try { L = JSON.parse(await readFile(join(OUT, 'swarm25.json'), 'utf8')); } catch { /* first time */ }
let n = 0;
for (const d of process.argv.slice(2)) {
  for (const f of await readdir(d)) if (/^sw25-.*\.webp$/.test(f)) { await copyFile(join(d, f), join(OUT, f)); n++; }
  let q; try { q = JSON.parse(await readFile(join(d, 'swarm25.json'), 'utf8')); } catch { continue; }
  for (const k in q) if (k === 'types') for (const t in q.types) L.types[t] = Object.assign({}, L.types[t], q.types[t]); else if (k === 'legs') L.legs = Object.assign({}, L.legs, q.legs); else L[k] = q[k];
}
await writeFile(join(OUT, 'swarm25.json'), JSON.stringify(L));
let s = await readFile(JS, 'utf8'); const a = s.indexOf('/*SWL25<*/') + 10, b = s.indexOf('/*>SWL25*/'); s = s.slice(0, a) + JSON.stringify(L) + s.slice(b); await writeFile(JS, s);
console.log(n + ' images, types: ' + Object.keys(L.types).join(' ') + '; ' + Object.keys(L).filter(k => k !== 'types').join(' '));
