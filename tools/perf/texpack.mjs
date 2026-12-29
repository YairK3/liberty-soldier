// node tools/perf/texpack.mjs <sheet,sheet...> [out=dir] [crop=sheet:x:y:size,...]   what BC7 (js/08y-texpack.js) does to painted sheets.
// Sheets are names under assets/painted/ without .webp; a trailing * takes every sheet that starts so. For each: PSNR over the blocks that hold any
// paint (whole-sheet PSNR flatters, since most of a sheet is clear), the share of those blocks off by more than 4 and 8 levels (rms), the largest
// difference, and the time in this machine's software renderer. out= writes crops at 2x: raw | packed | difference x8 (without crop=, round the worst block).
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('../../', import.meta.url).pathname, args = process.argv.slice(2), opt = (k, d) => { const a = args.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const all = readdirSync(root + 'assets/painted', { recursive: true }).map(String).filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5));
const names = (args.find(a => !a.includes('=')) || '').split(',').flatMap(n => n.endsWith('*') ? all.filter(f => f.startsWith(n.slice(0, -1))) : [n]);
const crops = Object.fromEntries((opt('crop', '') || '').split(',').filter(Boolean).map(s => { const p = s.split(':'); return [p[0], p.slice(1).map(Number)]; })), out = opt('out'); if (out) await mkdir(out, { recursive: true });
const server = createServer(async (q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') return r.writeHead(200, { 'Content-Type': 'text/html' }).end('<script src="/js/08y-texpack.js"></script>'); try { const b = await readFile(root + u); r.writeHead(200, { 'Content-Type': u.endsWith('.js') ? 'text/javascript' : 'image/webp' }).end(b); } catch { r.writeHead(404).end(); } });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch(), page = await browser.newPage(); page.on('console', m => console.log('[page]', m.text())); page.on('pageerror', e => console.log('[error]', e.message));
await page.goto('http://127.0.0.1:' + server.address().port + '/');
await page.evaluate(async () => {
  const cv = document.createElement('canvas'), gl = window.gl = cv.getContext('webgl2'); window.E = TexPack(gl); while (E.ready() === false) await new Promise(r => setTimeout(r, 20));
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  const sh = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); return h; }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, TEXPACK_VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, '#version 300 es\nprecision highp float; uniform highp sampler2D t; uniform int l; out vec4 o; void main() { o = texelFetch(t, ivec2(gl_FragCoord.xy), l); }')); gl.linkProgram(p);
  window.read = (tex, l, w, h) => { const f = gl.createFramebuffer(), c = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, c); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0);
    gl.useProgram(p); gl.uniform1i(gl.getUniformLocation(p, 'l'), l); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST_MIPMAP_NEAREST); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); const o = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, o); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(c); return o; };
});
const pad = (v, n) => String(v).padStart(n);
console.log('sheet'.padEnd(34), pad('size', 10), pad('ms', 8), pad('PSNR', 6), pad('>4 %', 6), pad('>8 %', 6), pad('max', 4), ' mip1 PSNR  GL');
for (const n of names) {
  const r = await page.evaluate(async ({ n, crop, pic }) => {
    const im = new Image(); im.src = '/assets/painted/' + n + '.webp'; try { await im.decode(); } catch { return null; }
    const w = (im.width + 3) & ~3, h = (im.height + 3) & ~3, raw = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, raw); gl.texStorage2D(gl.TEXTURE_2D, E.levels(w, h), gl.RGBA8, w, h); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D);
    const dst = E.alloc(w, h), at = { l: 0, x: 0, y: 0 }; gl.finish(); const t0 = performance.now(); while (E.step(raw, dst, w, h, at, 65536)); gl.readPixels(0, 0, 1, 1, gl.RGBA_INTEGER, gl.UNSIGNED_INT, new Uint32Array(4)); const ms = performance.now() - t0;
    const stat = l => { const W = Math.max(1, w >> l), H = Math.max(1, h >> l), a = read(raw, l, W, H), b = read(dst, l, W, H); let se = 0, nb = 0, b4 = 0, b8 = 0, max = 0, worst = 0, wx = 0, wy = 0;
      for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) { let e = 0, any = 0, c = 0; for (let j = y; j < Math.min(H, y + 4); j++) for (let i = x; i < Math.min(W, x + 4); i++) { const o = (j * W + i) * 4; any |= a[o + 3]; for (let k = 0; k < 4; k++) { const d = a[o + k] - b[o + k]; e += d * d; c++; if (d > max) max = d; else if (-d > max) max = -d; } }
        if (!any) { if (e) max = 999; continue; } nb++; se += e / c; const m = Math.sqrt(e / c); if (m > 4) b4++; if (m > 8) b8++; if (m > worst) { worst = m; wx = x; wy = y; } }
      return { psnr: 10 * Math.log10(65025 / Math.max(1e-9, se / nb)), b4: b4 / nb * 100, b8: b8 / nb * 100, max, wx, wy, a, b, W, H }; };
    const s = stat(0), m1 = stat(1); let url = null;
    if (pic) { const S = crop ? crop[2] : 96, X = Math.max(0, Math.min(s.W - S, crop ? crop[0] : s.wx - S / 2)), Y = Math.max(0, Math.min(s.H - S, crop ? crop[1] : s.wy - S / 2)), Z = 2, c = document.createElement('canvas'); c.width = S * Z * 3 + 16; c.height = S * Z; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.fillStyle = '#555c66'; g.fillRect(0, 0, c.width, c.height);
      [s.a, s.b, null].forEach((q, k) => { const d = new ImageData(S, S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const o = ((Y + j) * s.W + X + i) * 4, z = (j * S + i) * 4; for (let e = 0; e < 3; e++) d.data[z + e] = q ? q[o + e] + [85, 92, 102][e] * (1 - q[o + 3] / 255) : Math.abs(s.a[o + e] - s.b[o + e]) * 8; d.data[z + 3] = 255; } const t = document.createElement('canvas'); t.width = t.height = S; t.getContext('2d').putImageData(d, 0, 0); g.drawImage(t, k * (S * Z + 8), 0, S * Z, S * Z); }); url = c.toDataURL('image/png'); }
    const err = gl.getError(); gl.deleteTexture(raw); gl.deleteTexture(dst); delete s.a; delete s.b; return { ...s, m1: m1.psnr, ms, w: im.width, h: im.height, url, err };
  }, { n, crop: crops[n], pic: !!out });
  if (!r) { console.log(n, 'not found'); continue; }
  console.log(n.padEnd(34), pad(r.w + 'x' + r.h, 10), pad(r.ms.toFixed(0), 8), pad(r.psnr.toFixed(1), 6), pad(r.b4.toFixed(2), 6), pad(r.b8.toFixed(2), 6), pad(r.max, 4), pad(r.m1.toFixed(1), 9), r.err ? ' GL error ' + r.err : '  ok');
  if (r.url) await writeFile(join(out, n.replace(/\//g, '_') + '.png'), Buffer.from(r.url.split(',')[1], 'base64'));
}
await browser.close(); process.exit(0);
