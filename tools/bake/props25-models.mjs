// Extra Poly Haven sets (all CC0, https://polyhaven.com) used by props25.js, on top of the models in scenery-models.mjs.
// Run once before baking: node tools/bake/props25-models.mjs [dir=/tmp/aaa/scenery/src]
// Textures land in <dir>/<id>/<id>_{diff,disp}.jpg (1k is enough: one tile covers about 60 world units at 4 px per unit).
// Keep this list and assets/credits/landmarks25.md in step.
export const TEXTURES = { rock_face_03: '1k', rock_08: '1k', bark_brown_02: '1k', rock_ground: '1k' };
export const MODELS_USED = ['dry_branches_medium_01']; // from scenery-models.mjs
import { mkdir, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = Object.fromEntries(process.argv.slice(2).map(a => a.split('='))), DIR = args.dir || process.env.SCENERY_SRC || '/tmp/aaa/scenery/src';
  const curl = (url, ...o) => execFileSync('curl', ['-sS', '--fail', '--retry', '3', '--max-time', '300', ...o, url], { maxBuffer: 1 << 26 });
  for (const [id, res] of Object.entries(TEXTURES)) {
    const dir = join(DIR, id); await mkdir(dir, { recursive: true });
    const meta = JSON.parse(curl('https://api.polyhaven.com/files/' + id).toString());
    for (const [key, short] of [['Diffuse', 'diff'], ['Displacement', 'disp']]) { const f = meta[key][res].jpg, p = join(dir, `${id}_${short}.jpg`);
      const s = await stat(p).catch(() => null); if (!s || s.size !== f.size) curl(f.url, '-o', p); console.log('ok', p, f.size); }
  }
}
