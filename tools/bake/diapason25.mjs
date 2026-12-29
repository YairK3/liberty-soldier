// 2.5D Diapason baker runner.
//   node tools/bake/diapason25.mjs [only=head,seg,tail] [file=d25-seg-1] [ss=2] [out=dir]      full bake
//   node tools/bake/diapason25.mjs out=dir sheet=head:1:90:-20,seg:2:45:60 [px=360] [ss=1] [cols=5]     quick look (part:variant:yaw:pitch)
// A full bake writes lossless square-cell sheets (colour, -n, -h, -g) into a folder in the temp directory (or out=), then d25-pack.py cuts and packs
// them into assets/painted/d25-*.webp (colour, -n, -h, -g) and writes the table D25L in js/09b-diapason25.js. With only=, file= or out= it stops before that:
// pack by hand once the folder holds every sheet. Loads lib25d.js and diapason25.js (the worm's SDF and renderer) into headless Chromium (WebGL2 on SwiftShader).
// Deterministic, original art, free tools only.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = dirname(fileURLToPath(import.meta.url));
const opts = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));
const OUT = resolve(opts.out || join(tmpdir(), 'd25-square'));
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); page.setDefaultTimeout(0);
page.on('console', m => { const t = m.text(); if (!/GPU stall|GL Driver Message/.test(t)) console.log('[page]', t); });
page.on('pageerror', e => { console.error('[pageerror]', e.message); process.exitCode = 1; });
await page.setContent('<html><body></body></html>');
let bytes = 0, n = 0; const t0 = Date.now();
await page.exposeFunction('__emit', async (file, data) => {
  if (file === 'd25.layout') file += '.json';
  const buf = typeof data === 'string' ? Buffer.from(data.split(',')[1], 'base64') : Buffer.from(JSON.stringify(data));
  await writeFile(join(OUT, file), buf); bytes += buf.length; n++; console.log('wrote', file, (buf.length / 1024).toFixed(0) + ' KB', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
});
for (const f of ['lib25d.js', 'diapason25.js']) await page.addScriptTag({ content: await readFile(join(HERE, f), 'utf8') });
try { await page.evaluate(async o => await window.bakeD25(o), opts); } catch (e) { console.error(String(e.message || e).slice(0, 4000)); process.exitCode = 1; }
console.log(`diapason25: ${n} files, ${(bytes / 1048576).toFixed(2)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
await browser.close();
if (!opts.out && !opts.sheet && !opts.only && !opts.file && !process.exitCode) process.exitCode = spawnSync('python3', ['-I', join(HERE, 'd25-pack.py'), OUT], { stdio: 'inherit' }).status;
