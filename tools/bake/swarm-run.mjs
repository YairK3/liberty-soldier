// Swarm baker runner. Usage: node tools/bake/swarm-run.mjs [only=skitter,hunter,legs,...] [layers=r,f,x,d] [out=dir] [preview=1] [angles=32] [ss=2] [ppu=1]
// Loads tools/bake/swarm.js (SDF renderer) and swarm-models.js (the creatures) into headless Chromium (WebGL2 on SwiftShader),
// calls window.bakeSwarm(opts) and writes every file it emits into assets/painted/ (or out=). Deterministic.
// preview=1 also writes <out>/prev-<type>.png contact sheets. After a full bake it rewrites the layout table in js/07m-swarm.js.
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = dirname(fileURLToPath(import.meta.url));
const opts = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));
const OUT = resolve(opts.out || join(HERE, '../../assets/painted'));
const PREV = resolve(opts.prevdir || '/tmp/aaa/swarm/prev');
await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('console', m => { const t = m.text(); if (!/GPU stall|GL Driver Message/.test(t)) console.log('[page]', t); });
page.on('pageerror', e => { console.error('[pageerror]', e.message); process.exitCode = 1; });
await page.setContent('<html><body></body></html>');
let bytes = 0, n = 0; const t0 = Date.now(); let layout = null;
await page.exposeFunction('__emit', async (file, data) => {
  const p = join(/^prev/.test(file) ? PREV : OUT, file); await mkdir(dirname(p), { recursive: true });
  const buf = typeof data === 'string' ? Buffer.from(data.split(',')[1], 'base64') : Buffer.from(JSON.stringify(data));
  if (file === 'swarm.json' || file === 'swarm25.json') layout = data;
  await writeFile(p, buf); bytes += buf.length; n++; console.log('wrote', file, (buf.length / 1024).toFixed(0) + ' KB', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
});
for (const f of ['swarm.js', 'swarm-models.js', ...(/cantor/.test(opts.only || '') ? ['swarm-cantor.js'] : []), 'swarm25-extras.js', ...(await readdir(HERE)).filter(f => /^swarm-(sforza|refrain|legato)\.js$/.test(f))]) await page.addScriptTag({ content: await readFile(join(HERE, f), 'utf8') }); // the special enemies' own model files come last
const T25 = 'tilt' in opts || opts.mode === '25'; // 2.5D bake: node tools/bake/swarm-run.mjs tilt=55 [only=...]
try { opts.prev = JSON.parse(await readFile(join(OUT, T25 ? 'swarm25.json' : 'swarm.json'), 'utf8')); } catch { /* first bake */ }
try { await page.evaluate(async o => await (o.T25 ? window.bakeSwarm25(o) : window.bakeSwarm(o)), Object.assign({}, opts, { T25 })); } catch (e) { console.error(String(e.message || e).slice(0, 4000)); process.exitCode = 1; }
console.log(`swarm: ${n} files, ${(bytes / 1048576).toFixed(2)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
if (layout && !opts.out) { // keep the runtime table in step with the bake
  const js = join(HERE, T25 ? '../../js/07q-swarm25.js' : '../../js/07m-swarm.js'), M0 = T25 ? '/*SWL25<*/' : '/*SWL<*/', M1 = T25 ? '/*>SWL25*/' : '/*>SWL*/'; let s = '';
  try { s = await readFile(js, 'utf8'); } catch { /* not there yet */ }
  const a = s.indexOf(M0), b = s.indexOf(M1);
  if (a >= 0 && b > a) { s = s.slice(0, a + M0.length) + JSON.stringify(layout) + s.slice(b); await writeFile(js, s); console.log('updated the layout table in', js); }
}
await browser.close();
