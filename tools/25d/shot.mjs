// node tools/25d/shot.mjs <out-dir> [scene[@seconds],...]  Stills of the 2.5D light lab (tools/25d/lab.js) on software WebGL.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(fileURLToPath(new URL('../../', import.meta.url))), out = resolve(process.argv[2] || '/tmp/lab25');
const types = { '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp', '.png': 'image/png' };
const server = createServer(async (req, res) => {
  try { const f = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!f.startsWith(root + sep)) throw 0; res.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream' }).end(await readFile(f)); } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r)); await mkdir(out, { recursive: true });
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
let bad = 0; page.on('pageerror', e => { bad++; console.error(e); }); page.on('console', m => { if (m.type() === 'error') console.log('[page]', m.text()); });
await page.goto('http://127.0.0.1:' + server.address().port + '/tools/25d/lab.html?view=25d');
await page.waitForFunction(() => LAB.ready || LAB.err, null, { timeout: 120000 });
const err = await page.evaluate(() => LAB.err); if (err) { console.error(err); process.exit(1); }
const names = process.argv[3] ? process.argv[3].split(',') : await page.evaluate(() => Object.keys(LAB_SCENES));
for (const n of names) {
  const r = await page.evaluate(n => { const t = performance.now(); const [id, at] = n.split('@'); labScene(at ? { ...LAB_SCENES[id], time: +at } : LAB_SCENES[id]); const px = GLX.pixels(0, 0, LAB.W, LAB.H), c = document.createElement('canvas'); c.width = LAB.W; c.height = LAB.H; const g = c.getContext('2d'), d = g.createImageData(LAB.W, LAB.H), s = LAB.W * 4; for (let y = 0; y < LAB.H; y++) d.data.set(px.subarray((LAB.H - 1 - y) * s, (LAB.H - y) * s), y * s); g.putImageData(d, 0, 0); return { ms: performance.now() - t | 0, u: c.toDataURL('image/jpeg', 0.92) }; }, n);
  await writeFile(out + '/' + n + '.jpg', Buffer.from(r.u.split(',')[1], 'base64')); console.log(n, r.ms + ' ms');
}
await browser.close(); server.close(); process.exit(bad ? 1 : 0);
