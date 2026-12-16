// Merges the soldier bake manifests (assets/painted/sol2-{body,guns,extra}*.json) into assets/painted/sol2.json and deletes them.
// Run after `node tools/bake/run.mjs soldier part=...` (any parts, any order; atlases baked later win).
import { readdir, readFile, writeFile, unlink } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const DIR = join(dirname(fileURLToPath(import.meta.url)), '../../assets/painted');
const out = JSON.parse(await readFile(join(DIR, 'sol2.json'), 'utf8').catch(() => '{"atlases":{}}'));
const files = (await readdir(DIR)).filter(f => /^sol2-(body|guns|extra|legs).*\.json$/.test(f)).sort();
for (const f of files) {
  const m = JSON.parse(await readFile(join(DIR, f), 'utf8'));
  for (const [k, v] of Object.entries(m)) {
    if (k === 'atlases') for (const [n, a] of Object.entries(v)) { // keep only the fields the game needs; cells as flat arrays
      out.atlases[n] = { s: a.s, trim: a.trim ? 1 : 0, glow: a.glow ? 1 : 0, cells: a.cells };
      if (a.frames) { out.atlases[n].frames = a.frames; out.atlases[n].angles = a.angles; }
    } else out[k] = v;
  }
  await unlink(join(DIR, f));
}
await writeFile(join(DIR, 'sol2.json'), JSON.stringify(out));
console.log('sol2.json:', Object.keys(out.atlases).length, 'atlases from', files.length, 'manifests');
