// Downloads the CC0 Poly Haven models the scenery baker renders (rocks, stumps, roots, branches) into a cache folder.
// Usage: node tools/bake/scenery-fetch.mjs [dir=/tmp/aaa/scenery/src] [res=2k] [only=id,id]
// The models are NOT committed (about 600 MB); the baked atlases in assets/painted/ are. Credits: assets/credits/scenery.md.
// Needs `curl` (it honours the HTTPS proxy settings of the environment).
import { mkdir, writeFile, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const args = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));
const DIR = args.dir || process.env.SCENERY_SRC || '/tmp/aaa/scenery/src';
const { MODELS } = await import(join(HERE, 'scenery-models.mjs'));
const only = args.only ? args.only.split(',') : null;
const curl = (url, out) => execFileSync('curl', ['-sS', '--fail', '--retry', '3', '--max-time', '600', '-o', out, url], { stdio: ['ignore', 'inherit', 'inherit'] });
const exists = async (p, size) => { try { const s = await stat(p); return size ? s.size === size : s.size > 0; } catch { return false; } };
let total = 0;
for (const [id, m] of Object.entries(MODELS)) {
  if (only && !only.includes(id)) continue;
  const res = args.res || m.res || '2k', dir = join(DIR, id);
  await mkdir(join(dir, 'textures'), { recursive: true });
  const meta = JSON.parse(execFileSync('curl', ['-sS', '--fail', '--max-time', '60', 'https://api.polyhaven.com/files/' + id], { maxBuffer: 1 << 26 }).toString());
  const g = meta.gltf && meta.gltf[res] && meta.gltf[res].gltf;
  if (!g) { console.error('no gltf at', res, 'for', id); process.exitCode = 1; continue; }
  const main = join(dir, 'model.gltf');
  if (!(await exists(main, g.size))) curl(g.url, main);
  for (const [rel, f] of Object.entries(g.include || {})) {
    const p = join(dir, rel); await mkdir(dirname(p), { recursive: true });
    if (!(await exists(p, f.size))) curl(f.url, p);
    total += f.size;
  }
  await writeFile(join(dir, 'res.txt'), res);
  console.log('ok', id, res);
}
console.log('total', (total / 1048576).toFixed(0), 'MB in', DIR);
