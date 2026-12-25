// Offline art baker. Usage: node tools/bake/run.mjs <name> [key=value ...]
// Loads tools/bake/lib.js and tools/bake/<name>.js into headless Chromium, calls window.bake(opts) and writes what it returns
// ([{ file: 'x.webp', url: dataURL } | { file: 'x.json', json: obj }]) into assets/painted/.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '../../assets/painted');
const name = process.argv[2]; if (!name) { console.error('usage: run.mjs <name>'); process.exit(1); }
const opts = Object.fromEntries(process.argv.slice(3).map(a => a.split('=')));
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('console', m => console.log('[page]', m.text()));
page.on('pageerror', e => { console.error('[pageerror]', e.message); process.exitCode = 1; });
await page.setContent('<html><body></body></html>');
await page.addScriptTag({ content: await readFile(join(HERE, 'lib.js'), 'utf8') });
await page.addScriptTag({ content: await readFile(join(HERE, 'lib25d.js'), 'utf8') }); // the 2.5D camera and sprite format (docs/25d.md)
await page.addScriptTag({ content: await readFile(join(HERE, name + '.js'), 'utf8') });
const t0 = Date.now();
const res = await page.evaluate(async o => await window.bake(o), opts);
let bytes = 0;
for (const r of res) {
  const p = join(OUT, r.file); await mkdir(dirname(p), { recursive: true });
  const buf = r.json ? Buffer.from(JSON.stringify(r.json)) : Buffer.from(r.url.split(',')[1], 'base64');
  await writeFile(p, buf); bytes += buf.length; console.log('wrote', r.file, (buf.length / 1024).toFixed(0) + ' KB');
}
console.log(`${name}: ${res.length} files, ${(bytes / 1048576).toFixed(2)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
await browser.close();
