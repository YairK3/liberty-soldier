// 2.5D player-side baker. Usage: node tools/bake/p25-run.mjs <set[,set...]> [only=a,b] [out=dir] [preview=1] [n=32] [ppu=1] [ss=2]
//   set = a file in tools/bake/p25/ (e.g. soldier). Each set registers P25SETS[set] = async (o, emit) => layouts { atlasName: layout }.
//   only= bakes the atlases whose name contains one of the words; n= overrides nothing by itself, sets read it for quick tests;
//   ppu= scales the pixel density (0.5 for a fast draft); out= writes elsewhere (default assets/painted/p25/).
//   preview=1 writes contact sheets to /tmp/p25/<atlas>.png (colour | normals | height for a few cells).
// Layouts are merged into <out>/<set>.json. Deterministic.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = dirname(fileURLToPath(import.meta.url)), sets = (process.argv[2] || '').split(',').filter(Boolean);
if (!sets.length) { console.error('usage: p25-run.mjs <set> [key=value ...]'); process.exit(1); }
const opts = Object.fromEntries(process.argv.slice(3).map(a => a.split('=')));
const OUT = resolve(opts.out || join(HERE, '../../assets/painted/p25')), PREV = '/tmp/p25';
await mkdir(OUT, { recursive: true }); await mkdir(PREV, { recursive: true });
// one full-quality bake at a time on this machine (several agents share four cores); drafts (ppu below 1) don't wait
const LOCK = '/tmp/p25/lock'; if (+(opts.ppu || 1) >= 1) { for (;;) { try { await mkdir(LOCK); break; } catch { try { process.kill(+(await readFile(LOCK + '/pid', 'utf8')), 0); } catch { try { rmSync(LOCK, { recursive: true }); } catch { /* raced */ } continue; } await new Promise(r => setTimeout(r, 3000)); } }
  await writeFile(LOCK + '/pid', String(process.pid)); process.on('exit', () => rmSync(LOCK, { recursive: true, force: true })); }
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); page.setDefaultTimeout(0);
page.on('console', m => { const t = m.text(); if (!/GPU stall|GL Driver Message/.test(t)) console.log('[page]', t); });
page.on('pageerror', e => { console.error('[pageerror]', e.message); process.exitCode = 1; });
let bytes = 0, files = 0; const t0 = Date.now();
await page.exposeFunction('__emit', async (file, data) => { const p = join(/^prev-/.test(file) ? PREV : OUT, file); const buf = Buffer.from(data.split(',')[1], 'base64'); await writeFile(p, buf); bytes += buf.length; files++; });
await page.setContent('<html><body></body></html>');
await page.addScriptTag({ content: await readFile(join(HERE, 'p25.js'), 'utf8') });
await page.addScriptTag({ content: 'window.P25SETS = {};' });
for (const s of ['_common', ...sets]) { const f = join(HERE, 'p25', s + '.js'); if (existsSync(f)) await page.addScriptTag({ content: await readFile(f, 'utf8') }); }
for (const s of sets) {
  const lay = await page.evaluate(async ([s, o]) => { if (!P25SETS[s]) throw new Error('no set ' + s); return await P25SETS[s](o); }, [s, opts]).catch(e => { console.error(String(e.message || e).slice(0, 3000)); process.exitCode = 1; });
  if (!lay) continue;
  const jf = join(OUT, s + '.json'); let old = {}; try { old = JSON.parse(await readFile(jf, 'utf8')); } catch { /* first bake */ }
  await writeFile(jf, JSON.stringify(Object.assign(old, lay)));
}
console.log(`${files} files, ${(bytes / 1048576).toFixed(2)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await browser.close();
