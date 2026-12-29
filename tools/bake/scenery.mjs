// Scenery baker (AAA pass): rocks, set dressing and nests.
// Usage: node tools/bake/scenery.mjs <rocks|deco|nest|<name>25> [biome=hive|ash|frost|all] [src=/tmp/aaa/scenery/src] [out=assets/painted]
//        [only=..] [prev=dir] [key=value ...]
// Loads tools/bake/lib.js + scenery-lib.js (+ t25-lib.js for the 2.5D bakers, names ending in 25) + <name>.js into headless Chromium (WebGL2 through SwiftShader, so it runs without a
// GPU and gives the same pixels everywhere) and calls window.bake(opts). The page reads the Poly Haven models from `src`
// (fetch them first with `node tools/bake/scenery-fetch.mjs`) and writes its results through saveFile(name, dataURL | json).
// Files whose name starts with "_" are previews and go to `prev` (default /tmp/aaa/scenery/prev), never into the repo.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = dirname(fileURLToPath(import.meta.url));
const name = process.argv[2]; if (!name) { console.error('usage: scenery.mjs <rocks|deco|nest> [key=value...]'); process.exit(1); }
const opts = Object.fromEntries(process.argv.slice(3).map(a => { const i = a.indexOf('='); return [a.slice(0, i), a.slice(i + 1)]; }));
const SRC = resolve(opts.src || process.env.SCENERY_SRC || '/tmp/aaa/scenery/src');
const OUT = resolve(opts.out || join(HERE, '../../assets/painted')), PREV = resolve(opts.prev || '/tmp/aaa/scenery/prev');
await mkdir(OUT, { recursive: true }); await mkdir(PREV, { recursive: true });
const types = { '.gltf': 'application/json', '.json': 'application/json', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.js': 'text/javascript' };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=8192'] });
const page = await browser.newPage();
page.on('console', m => console.log('[page]', m.text()));
page.on('pageerror', e => { console.error('[pageerror]', e.message); process.exitCode = 1; });
await page.route('http://bake.local/**', async route => {
  const u = new URL(route.request().url()); let p = decodeURIComponent(u.pathname);
  if (p === '/' || p === '/index.html') return route.fulfill({ contentType: 'text/html', body: '<html><body></body></html>' });
  const file = p.startsWith('/src/') ? join(SRC, p.slice(5)) : p.startsWith('/painted/') ? join(OUT, p.slice(9)) : p.startsWith('/prev/') ? join(PREV, p.slice(6)) : join(HERE, p);
  try { route.fulfill({ contentType: types[extname(file)] || 'application/octet-stream', body: await readFile(file) }); } catch { route.fulfill({ status: 404, body: '' }); }
});
let bytes = 0, files = 0;
await page.exposeFunction('saveFile', async (file, data) => {
  const buf = typeof data !== 'string' ? Buffer.from(JSON.stringify(data)) : data.startsWith('data:') ? Buffer.from(data.split(',')[1], 'base64') : Buffer.from(data);
  const p = join(file.startsWith('_') ? PREV : OUT, file); await mkdir(dirname(p), { recursive: true }); await writeFile(p, buf);
  if (!file.startsWith('_')) { bytes += buf.length; files++; } console.log('wrote', p, (buf.length / 1024).toFixed(0) + ' KB');
});
await page.goto('http://bake.local/index.html');
for (const f of ['lib.js', 'scenery-lib.js', ...(name.endsWith('25') ? ['t25-lib.js'] : []), ...(['sites25', 'hivenest25', 'brood25'].includes(name) ? ['nests25.js'] : name === 'hiverock25' ? ['rocks25.js'] : name === 'frost25' ? [opts.kit + '25.js'] : []), name + '.js']) await page.addScriptTag({ content: await readFile(join(HERE, f), 'utf8') });
const t0 = Date.now();
await page.evaluate(async o => await window.bake(o), opts);
console.log(`${name}: ${files} files, ${(bytes / 1048576).toFixed(2)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
await browser.close();
