/* Collects 2.5D Swarm bakes made into separate folders (so types can bake side by side) into the game:
   node tools/swarm25/assemble.mjs <dir> [<dir> ...]   merges the swarm25.json layouts into assets/painted/swarm25.json
   and the SWL25 table in js/07q-swarm25.js, then packs every sw25-*.webp of the folders into assets/painted/ (pack.py). Later folders win.
   Always bake into a folder (out=<dir>): the sheets in assets/painted/ are packed and can't be packed again. */
import { readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..'), OUT = join(ROOT, 'assets/painted'), JS = join(ROOT, 'js/07q-swarm25.js');
let L = { types: {} }; try { L = JSON.parse(await readFile(join(OUT, 'swarm25.json'), 'utf8')); } catch { /* first time */ }
for (const d of process.argv.slice(2)) {
  let q; try { q = JSON.parse(await readFile(join(d, 'swarm25.json'), 'utf8')); } catch { continue; }
  for (const k in q) if (k === 'types') for (const t in q.types) L.types[t] = Object.assign({}, L.types[t], q.types[t]); else if (k === 'legs') L.legs = Object.assign({}, L.legs, q.legs); else L[k] = q[k];
}
await writeFile(join(OUT, 'swarm25.json'), JSON.stringify(L));
let s = await readFile(JS, 'utf8'); const a = s.indexOf('/*SWL25<*/') + 10, b = s.indexOf('/*>SWL25*/'); s = s.slice(0, a) + JSON.stringify(L) + s.slice(b); await writeFile(JS, s);
console.log('types: ' + Object.keys(L.types).join(' ') + '; ' + Object.keys(L).filter(k => k !== 'types').join(' '));
process.exitCode = spawnSync('python3', ['-I', join(ROOT, 'tools/swarm25/pack.py'), ...process.argv.slice(2)], { stdio: 'inherit' }).status;
