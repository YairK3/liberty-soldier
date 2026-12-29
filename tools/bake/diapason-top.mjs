// Top-down Diapason baker: the model of diapason25.js (same SDF, same colours) seen from the steep camera the top-down view uses.
//   node tools/bake/diapason-top.mjs [only=wt-head-1,wt-seg-0] [ss=2] [q=0.84] [out=dir]     full bake (about 2 min)
//   node tools/bake/diapason-top.mjs out=dir sheet=head:1:90:88,seg:2:45:0 [px=300] [cols=6]  quick look (part:variant:yaw:pitch)
// Writes assets/painted/wt-*.webp: 16 headings (columns) x spine pitches (rows, WTOP.pit in js/04i-worm.js), light from the top-left
// baked in, plus -g (glow, half size). The layout here must match WTOP in js/04i-worm.js. Deterministic, our own art, free tools only.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = dirname(fileURLToPath(import.meta.url)), opts = Object.fromEntries(process.argv.slice(2).map(a => a.split('=')));
const OUT = resolve(opts.out || join(HERE, '../../assets/painted')); await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); page.setDefaultTimeout(0);
page.on('pageerror', e => { console.error(e.message); process.exitCode = 1; });
await page.setContent('<html><body></body></html>');
await page.exposeFunction('__emit', async (file, data) => { const b = Buffer.from(data.split(',')[1], 'base64'); await writeFile(join(OUT, file), b); console.log(file, (b.length / 1024).toFixed(0) + ' KB'); });
for (const f of ['lib25d.js', 'diapason25.js']) await page.addScriptTag({ content: await readFile(join(HERE, f), 'utf8') });
await page.evaluate(async o => {
  const r = 66 * Math.PI / 180, KY = Math.sin(r), KZ = Math.cos(r), l = Math.hypot(0.6, 0.8, 1.35);
  Object.assign(CAM25, { PITCH: 66, KY, KZ, UP: [0, -KY, KZ], VIEW: [0, KZ, KY], SUN: [-0.6 / l, -0.8 / l, 1.35 / l] }); // the key light of 07-art (LIGHT_X, LIGHT_Y)
  if (o.sheet) return sheetD25(o);
  const NY = 16, pit = [-66, -33, 0, 33, 66, 88], ss = +(o.ss || 2);
  const L = [['wt-head-0', 'head', 0.12, 352], ['wt-head-1', 'head', 1, 352], ['wt-seg-0', 'seg', 0, 208], ['wt-seg-1', 'seg', 1, 208], ['wt-seg-2', 'seg', 2, 208], ['wt-tail', 'tail', 0, 176]];
  for (const [file, part, v, C] of L) {
    if (o.only && !o.only.split(',').includes(file)) continue;
    const at = [mk2d(NY * C, pit.length * C), mk2d(NY * C / 2, pit.length * C / 2)], g = at.map(c => { const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; return x; });
    for (let j = 0; j < pit.length; j++) for (let i = 0; i < NY; i++) {
      const cv = render25(part, C * ss, i / NY * Math.PI * 2, pit[j] * Math.PI / 180, v);
      g[0].drawImage(cv[0], i * C, j * C, C, C); g[1].drawImage(cv[3], i * C / 2, j * C / 2, C / 2, C / 2);
      if (i === NY - 1) await new Promise(k => setTimeout(k));
    }
    await window.__emit(file + '.webp', at[0].toDataURL('image/webp', +(o.q || 0.84))); await window.__emit(file + '-g.webp', at[1].toDataURL('image/webp', 0.72));
  }
}, opts);
await browser.close();
