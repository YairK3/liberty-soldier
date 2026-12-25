// 2.5D Diapason baker runner. Usage: node tools/bake/diapason25.mjs [only=head,seg,tail] [ss=2] [yaws=32] [out=dir] [preview=1] [q=0.82]
// Loads tools/bake/diapason25.js (the worm's SDF and renderer) into headless Chromium (WebGL2 on SwiftShader), calls
// window.bakeD25(opts) and writes assets/painted/d25-*.webp (colour + glow) and d25.json. Deterministic, original art, free tools only.
// After a full bake it rewrites the layout table D25L in js/09b-diapason25.js (between the /*D25L<*/ ... /*>D25L*/ markers).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = dirname(fileURLToPath(import.meta.url));
const opts = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));
const OUT = resolve(opts.out || join(HERE, '../../assets/painted'));
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('console', m => { const t = m.text(); if (!/GPU stall|GL Driver Message/.test(t)) console.log('[page]', t); });
page.on('pageerror', e => { console.error('[pageerror]', e.message); process.exitCode = 1; });
await page.setContent('<html><body></body></html>');
let bytes = 0, n = 0, layout = null; const t0 = Date.now();
await page.exposeFunction('__emit', async (file, data) => {
  const p = join(OUT, file); await mkdir(dirname(p), { recursive: true });
  const buf = typeof data === 'string' ? Buffer.from(data.split(',')[1], 'base64') : Buffer.from(JSON.stringify(data));
  if (file === 'd25.json') layout = data;
  await writeFile(p, buf); bytes += buf.length; n++; console.log('wrote', file, (buf.length / 1024).toFixed(0) + ' KB', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
});
await page.addScriptTag({ content: await readFile(join(HERE, 'diapason25.js'), 'utf8') });
try { await page.evaluate(async o => await window.bakeD25(o), opts); } catch (e) { console.error(String(e.message || e).slice(0, 4000)); process.exitCode = 1; }
console.log(`diapason25: ${n} files, ${(bytes / 1048576).toFixed(2)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (layout && !opts.out && !opts.only) {
  const js = join(HERE, '../../js/09b-diapason25.js'); let s = await readFile(js, 'utf8');
  const a = s.indexOf('/*D25L<*/'), b = s.indexOf('/*>D25L*/');
  if (a >= 0 && b > a) { s = s.slice(0, a + 9) + JSON.stringify(layout) + s.slice(b); await writeFile(js, s); console.log('updated D25L in js/09b-diapason25.js'); }
}
await browser.close();
