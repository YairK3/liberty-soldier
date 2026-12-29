// node tests/gl2d.mjs [out-dir] [case,...]
// Checks the WebGL drawing layer (js/08z-gl.js) against the browser's own 2D canvas: every case is drawn twice with the same
// code, once on a real 2D context and once through GLX, and the pictures are compared. Antialiasing differs slightly along
// edges (4x multisampling against coverage), so a case passes on its mean difference and on how many pixels are far off.
// With an out-dir it writes <case>.png (canvas | GLX | difference x4) to look at.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const out = process.argv[2] && !process.argv[2].includes('=') ? resolve(process.argv[2]) : null;
const only = process.argv[3] ? process.argv[3].split(',') : null;
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><body style="margin:0;background:#222"><script src="/js/08z-gl.js"></script></body>');
    const file = resolve(root, '.' + decodeURIComponent(url.pathname)); if (!file.startsWith(root + sep)) throw 0;
    res.writeHead(200, { 'Content-Type': extname(file) === '.js' ? 'text/javascript' : 'application/octet-stream' }).end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 500 } });
const errors = []; page.on('pageerror', e => { errors.push(e.message); console.error(e); }); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); });
await page.goto('http://127.0.0.1:' + server.address().port + '/?view=top');

const results = await page.evaluate(async (only) => {
  const W = 512, H = 384, TAU = Math.PI * 2;
  const glCv = document.createElement('canvas'); glCv.width = W; glCv.height = H;
  const gctx = GLX.init(glCv, { software: true }); if (!gctx) return { fatal: 'no WebGL2' };
  // shared sprites (real canvases, as the game bakes them)
  const mk = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d')); return c; };
  const soft = mk(64, 64, g => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,200,120,1)'); gr.addColorStop(0.5, 'rgba(255,120,40,.5)'); gr.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const atlas = mk(256, 128, g => { for (let i = 0; i < 8; i++) { const x = (i % 4) * 64, y = (i >> 2) * 64; g.fillStyle = 'hsl(' + i * 45 + ',70%,50%)'; g.fillRect(x, y, 64, 64); g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 32, y + 32, 20, 0, TAU); g.fill(); g.fillStyle = '#000'; g.font = 'bold 24px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i, x + 32, y + 33); } });
  const checker = mk(32, 32, g => { g.fillStyle = '#356'; g.fillRect(0, 0, 32, 32); g.fillStyle = '#9ab'; g.fillRect(0, 0, 16, 16); g.fillRect(16, 16, 16, 16); });
  const bg = g => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#2a3440'; g.fillRect(0, 0, W, H); const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, 'rgba(255,255,255,.25)'); gr.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); };
  const CASES = {
    rects(g) { bg(g); g.fillStyle = '#e33'; g.fillRect(20, 20, 100, 60); g.fillStyle = 'rgba(40,200,90,.5)'; g.fillRect(80, 50, 100, 60); g.save(); g.translate(300, 100); g.rotate(0.4); g.scale(1.5, 0.8); g.fillStyle = '#48f'; g.fillRect(-50, -30, 100, 60); g.globalAlpha = 0.4; g.fillStyle = 'yellow'; g.fillRect(-20, -50, 40, 100); g.restore();
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(40.5, 200.5, 120, 80); g.lineWidth = 10; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,180,0,.6)'; g.strokeRect(220, 200, 120, 80); g.lineJoin = 'bevel'; g.strokeStyle = 'rgba(0,220,255,.6)'; g.strokeRect(380, 200, 100, 120); g.clearRect ? 0 : 0; },
    arcs(g) { bg(g); for (let i = 0; i < 6; i++) { g.fillStyle = 'hsla(' + i * 60 + ',80%,60%,.8)'; g.beginPath(); g.arc(50 + i * 80, 60, 6 + i * 7, 0, TAU); g.fill(); }
      g.lineWidth = 2; for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(255,255,255,' + (0.3 + i * 0.12) + ')'; g.lineWidth = 1 + i * 1.5; g.beginPath(); g.arc(50 + i * 80, 160, 30, 0.3 * i, Math.PI + 0.5 * i, i % 2 === 1); g.stroke(); }
      g.fillStyle = '#fc3'; g.beginPath(); g.moveTo(80, 290); g.arc(80, 290, 60, -0.6, 0.9); g.closePath(); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 2; g.stroke();
      g.fillStyle = 'rgba(120,255,160,.7)'; g.beginPath(); g.ellipse(260, 290, 90, 40, 0.5, 0, TAU); g.fill(); g.strokeStyle = '#063'; g.lineWidth = 4; g.stroke();
      g.save(); g.translate(430, 290); g.scale(1, 0.45); g.strokeStyle = '#f6a'; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, 60, 0, TAU); g.stroke(); g.restore(); },
    strokes(g) { bg(g); const zig = (x, y) => { g.beginPath(); g.moveTo(x, y + 40); g.lineTo(x + 30, y); g.lineTo(x + 60, y + 40); g.lineTo(x + 75, y + 5); g.lineTo(x + 110, y + 40); };
      const joins = ['miter', 'round', 'bevel'], caps = ['butt', 'round', 'square'];
      for (let i = 0; i < 3; i++) { g.lineJoin = joins[i]; g.lineCap = caps[i]; g.lineWidth = 14; g.strokeStyle = 'rgba(255,220,80,.6)'; zig(20 + i * 165, 20); g.stroke(); g.lineWidth = 1; g.strokeStyle = '#000'; g.stroke(); }
      g.lineJoin = 'round'; g.lineCap = 'round'; g.globalCompositeOperation = 'lighter'; g.strokeStyle = 'rgba(110,200,255,.5)'; g.lineWidth = 9; g.beginPath(); g.moveTo(20, 130); for (let i = 1; i < 30; i++) g.lineTo(20 + i * 16, 130 + ((i * 7919) % 31) - 15); g.stroke(); g.globalCompositeOperation = 'source-over';
      g.lineCap = 'butt'; g.setLineDash([10, 8]); g.lineDashOffset = -5; g.strokeStyle = 'rgba(79,195,255,.9)'; g.lineWidth = 2; g.beginPath(); g.arc(90, 260, 70, 0, TAU); g.stroke();
      g.setLineDash([22, 14]); g.lineWidth = 5; g.strokeStyle = '#f64'; g.beginPath(); g.moveTo(190, 200); g.lineTo(330, 210); g.lineTo(250, 330); g.closePath(); g.stroke(); g.setLineDash([]);
      g.lineWidth = 0.4; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(350, 190); g.lineTo(500, 250); g.moveTo(350, 250); g.lineTo(500, 190); g.stroke();
      g.lineWidth = 6; g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,.7)'; g.beginPath(); for (let i = 0; i < 6; i++) { g.moveTo(360 + i * 24, 290); g.lineTo(372 + i * 24, 350); } g.stroke(); g.lineCap = 'butt'; },
    darts(g) { bg(g); // small outlines that aren't convex: arrowheads, chevrons, a bolt, a star that crosses itself
      const dart = (x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s); g.beginPath(); g.moveTo(13, 0); g.lineTo(-5, -9); g.lineTo(-1, 0); g.lineTo(-5, 9); g.closePath(); g.stroke(); g.fill(); g.restore(); };
      g.lineWidth = 1.5; for (let i = 0; i < 24; i++) { g.globalAlpha = i < 12 ? 1 : 0.5; g.strokeStyle = 'rgba(0,0,0,.4)'; g.fillStyle = 'hsl(' + i * 15 + ',80%,60%)'; dart(30 + (i % 12) * 40, i < 12 ? 40 : 100, i * 0.53, 0.6 + (i % 5) * 0.4); } g.globalAlpha = 1;
      const poly = (x, y, k, P) => { g.beginPath(); P.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](x + q[0] * k, y + q[1] * k)); g.closePath(); g.fill(); };
      g.fillStyle = 'rgba(255,230,90,.6)'; poly(40, 160, 1, [[30, 0], [0, 50], [25, 50], [10, 110], [70, 35], [40, 35], [60, 0]]); poly(150, 160, 1, [[0, 0], [80, 0], [80, 80], [50, 80], [50, 30], [0, 30]]); poly(270, 160, 1, [[0, 0], [90, 0], [90, 100], [0, 100], [0, 70], [60, 70], [60, 30], [0, 30]]);
      const star = []; for (let i = 0; i < 5; i++) star.push([Math.cos(i * TAU * 0.4) * 50, Math.sin(i * TAU * 0.4) * 50]); poly(430, 210, 1, star); g.fillStyle = 'rgba(90,200,255,.6)'; poly(400, 320, 0.9, star); g.beginPath(); star.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](90 + q[0], 325 + q[1])); g.fill('evenodd'); },
    flat(g) { bg(g); const F = GLX.flat(atlas, 255, 255, 255), R = GLX.flat(atlas, 255, 60, 30, 0.7); // one cell as an outline in one colour, and sprites placed by GLX.sprite
      for (let i = 0; i < 8; i++) { g.globalAlpha = 1; g.drawImage(atlas, (i % 4) * 64, (i >> 2) * 64, 64, 64, 20 + i * 60, 20, 50, 50); g.globalAlpha = 0.6; g.drawImage(F, (i % 4) * 64, (i >> 2) * 64, 64, 64, 20 + i * 60, 90, 50, 50); g.drawImage(R, (i % 4) * 64, (i >> 2) * 64, 64, 64, 20 + i * 60, 160, 50, 50); }
      for (let i = 0; i < 8; i++) { const sx = (i % 4) * 64, sy = (i >> 2) * 64, co = Math.cos(i), sn = Math.sin(i), x = 45 + i * 60; g.globalAlpha = i & 1 ? 0.5 : 1; g.save(); g.translate(0, 280); g.scale(1, 0.8);
        if (g.gl) { [sx, sy, 64, 64, x, 10, 60, 40, co, sn].forEach((v, k) => { GLX.Q[k] = v; }); GLX.sprite(g, g, atlas, false); } else { g.transform(co, sn, -sn, co, x, 10); g.drawImage(atlas, sx, sy, 64, 64, -30, -20, 60, 40); } g.restore(); }
      g.globalAlpha = 1; },
    polys(g) { bg(g); const star = (x, y, r) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - 1.57, q = i % 2 ? r * 0.45 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); };
      g.fillStyle = 'rgba(255,210,60,.85)'; star(80, 80, 60); g.fill(); g.strokeStyle = '#420'; g.lineWidth = 3; g.stroke();
      g.fillStyle = 'rgba(80,160,255,.6)'; g.beginPath(); g.arc(240, 80, 60, 0, TAU); g.arc(240, 80, 30, 0, TAU, true); g.fill(); // a ring (hole by winding)
      g.fillStyle = 'rgba(255,90,90,.55)'; g.beginPath(); for (let k = 0; k < 5; k++) { const a = k * 1.3; g.moveTo(400 + Math.cos(a) * 30, 80 + Math.sin(a) * 30); g.arc(400 + Math.cos(a) * 30, 80 + Math.sin(a) * 30, 22 + k * 3, 0, TAU); } g.arc(400, 80, 34, 0, TAU); g.fill(); // overlapping blobs: one coverage
      g.fillStyle = '#7d5'; g.beginPath(); g.moveTo(30, 200); g.quadraticCurveTo(120, 160, 200, 220); g.bezierCurveTo(260, 260, 120, 300, 180, 360); g.lineTo(30, 360); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.roundRect(240, 200, 120, 80, 18); g.fill(); g.beginPath(); g.roundRect(240, 300, 120, 60, [4, 20, 4, 20]); g.fill();
      g.fillStyle = '#c4f'; g.beginPath(); g.rect(390, 200, 100, 150); g.rect(410, 220, 60, 110); g.fill('evenodd');
      g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.moveTo(395, 360); g.lineTo(440, 205); g.lineTo(485, 360); g.lineTo(380, 260); g.lineTo(500, 260); g.closePath(); g.fill(); },
    gradients(g) { bg(g); let gr = g.createLinearGradient(20, 20, 220, 100); gr.addColorStop(0, '#f00'); gr.addColorStop(0.5, 'rgba(255,255,0,.5)'); gr.addColorStop(1, 'rgba(0,0,255,0)'); g.fillStyle = gr; g.fillRect(20, 20, 220, 100);
      gr = g.createRadialGradient(360, 70, 0, 360, 70, 60); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,200,100,.62)'); gr.addColorStop(0.6, 'rgba(255,100,40,.18)'); gr.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = gr; g.fillRect(280, 0, 180, 140);
      gr = g.createRadialGradient(70, 230, 10, 100, 250, 80); gr.addColorStop(0, '#fff'); gr.addColorStop(0.4, '#39f'); gr.addColorStop(1, '#013'); g.fillStyle = gr; g.beginPath(); g.arc(100, 250, 80, 0, TAU); g.fill();
      g.save(); g.translate(300, 250); g.rotate(-0.5); g.scale(1.4, 0.7); gr = g.createRadialGradient(0, 0, 20, 0, 0, 70); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.5, 'rgba(0,255,180,.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(-80, -80, 160, 160); g.restore();
      gr = g.createLinearGradient(420, 180, 480, 360); gr.addColorStop(0, 'rgba(255,240,200,.9)'); gr.addColorStop(0.3, 'rgba(255,150,50,.55)'); gr.addColorStop(1, 'rgba(255,80,20,0)'); g.strokeStyle = gr; g.lineWidth = 16; g.lineCap = 'round'; g.globalCompositeOperation = 'lighter'; g.beginPath(); g.moveTo(420, 180); g.lineTo(480, 360); g.stroke(); g.globalCompositeOperation = 'source-over'; g.lineCap = 'butt'; },
    images(g) { bg(g); g.drawImage(atlas, 10, 10); g.drawImage(atlas, 64, 0, 64, 64, 280, 10, 96, 96); g.drawImage(atlas, 128, 64, 64, 64, 390, 10, 32, 32);
      g.save(); g.translate(120, 250); g.rotate(0.6); g.globalAlpha = 0.7; g.drawImage(atlas, 0, 64, 64, 64, -60, -60, 120, 120); g.restore();
      g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { g.globalAlpha = 0.3 + i * 0.08; g.drawImage(soft, 220 + i * 28, 180 + (i % 3) * 30, 80, 80); } g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
      g.drawImage(soft, 250, 300, 30, 30); g.save(); g.translate(420, 320); g.scale(-1.5, 1); g.drawImage(atlas, 192, 0, 64, 64, -32, -32, 64, 64); g.restore(); },
    blend(g) { bg(g); const ops = ['multiply', 'screen', 'lighter', 'overlay', 'soft-light', 'hard-light', 'color-burn', 'saturation', 'color', 'darken', 'lighten', 'difference'];
      g.drawImage(atlas, 0, 0, 256, 128, 0, 0, W, 256); g.drawImage(atlas, 0, 0, 256, 128, 0, 256, W, 128);
      ops.forEach((op, i) => { g.globalCompositeOperation = op; g.globalAlpha = 0.9; const x = (i % 6) * 85 + 6, y = (i / 6 | 0) * 190 + 10; g.fillStyle = i % 2 ? '#c08040' : '#4070e0'; g.fillRect(x, y, 72, 80); g.drawImage(soft, x, y + 85, 72, 72); });
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; },
    pattern(g) { bg(g); let p = g.createPattern(checker, 'repeat'); g.fillStyle = p; g.fillRect(20, 20, 200, 120); g.save(); g.translate(300, 20); g.rotate(0.3); g.scale(1.6, 1.6); g.fillRect(0, 0, 100, 70); g.restore();
      p = g.createPattern(checker, 'repeat'); p.setTransform(new DOMMatrix([2.5, 0, 0, 2.5, 10, 0])); g.fillStyle = p; g.beginPath(); g.arc(120, 270, 90, 0, TAU); g.fill();
      g.globalAlpha = 0.5; g.fillStyle = p; g.beginPath(); g.moveTo(260, 200); g.lineTo(490, 230); g.lineTo(330, 280); g.lineTo(480, 370); g.lineTo(250, 350); g.closePath(); g.fill(); g.globalAlpha = 1; },
    text(g) { bg(g); g.fillStyle = '#fff'; g.font = 'bold 28px sans-serif'; g.fillText('Liberty Soldier 0123', 20, 40); g.font = '600 13px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#bfe8ff'; g.fillText('RELOAD [R] · 24 / 120', 256, 80);
      g.textAlign = 'right'; g.fillStyle = 'rgba(255,210,60,.8)'; g.font = '700 40px sans-serif'; g.fillText('T-00:42', 500, 140); g.textAlign = 'left'; g.textBaseline = 'top'; g.font = '18px monospace'; g.fillStyle = '#9f9'; g.fillText('top baseline', 20, 100); g.textBaseline = 'middle'; g.fillText('middle', 20, 150); g.textBaseline = 'alphabetic';
      g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineJoin = 'round'; g.font = 'bold 30px sans-serif'; g.strokeText('DANGER CLOSE', 40, 220); g.fillStyle = '#f44'; g.fillText('DANGER CLOSE', 40, 220);
      g.save(); g.translate(300, 300); g.rotate(-0.3); g.scale(1.7, 1.7); g.font = 'bold 11px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText('MG-43 120', 0, 0); g.restore(); },
    clip(g) { bg(g); g.save(); g.beginPath(); g.arc(120, 120, 90, 0, TAU); g.clip(); g.drawImage(atlas, 0, 0, 256, 128, 0, 20, 300, 200); g.fillStyle = 'rgba(255,0,0,.4)'; g.fillRect(100, 0, 300, 300);
      g.beginPath(); g.rect(60, 100, 300, 60); g.clip(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, 0); g.lineTo(300, 300); g.lineTo(0, 300); g.closePath(); g.fill(); g.restore();
      g.fillStyle = '#0c8'; g.fillRect(250, 20, 60, 60);
      g.save(); g.beginPath(); g.moveTo(300, 200); g.lineTo(480, 220); g.lineTo(380, 260); g.lineTo(470, 350); g.lineTo(280, 330); g.closePath(); g.clip(); g.strokeStyle = 'rgba(201,162,39,.85)'; g.lineWidth = 14; g.stroke(); const p = g.createPattern(checker, 'repeat'); g.globalAlpha = 0.6; g.fillStyle = p; g.fillRect(250, 180, 260, 200); g.restore();
      g.fillStyle = '#f0f'; g.fillRect(20, 300, 80, 40); },
    layers(g, make) { bg(g); const L = make(256, 192), l = L.getContext('2d'); l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'source-over'; l.globalAlpha = 1; l.fillStyle = 'rgb(120,110,140)'; l.fillRect(0, 0, 256, 192);
      l.setTransform(0.5, 0, 0, 0.5, 0, 0); l.globalCompositeOperation = 'lighter'; for (let i = 0; i < 5; i++) { l.globalAlpha = 0.8; l.drawImage(soft, 40 + i * 90, 60 + (i % 2) * 120, 220, 220); }
      l.globalCompositeOperation = 'source-over'; l.fillStyle = 'rgb(120,110,140)'; l.globalAlpha = 0.75; l.beginPath(); l.moveTo(200, 150); l.lineTo(420, 60); l.lineTo(470, 160); l.lineTo(220, 200); l.closePath(); l.fill(); l.globalAlpha = 1;
      const E = make(128, 96), e = E.getContext('2d'); e.setTransform(1, 0, 0, 1, 0, 0); e.globalCompositeOperation = 'source-over'; e.clearRect(0, 0, 128, 96); e.setTransform(0.25, 0, 0, 0.25, 0, 0); e.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) e.drawImage(soft, 30 + i * 80, 100 + (i % 3) * 60, 60, 60); e.strokeStyle = 'rgba(90,170,255,.5)'; e.lineWidth = 18; e.beginPath(); e.moveTo(256, 380); e.lineTo(256, 0); e.stroke();
      e.globalCompositeOperation = 'destination-out'; e.fillStyle = '#000'; e.beginPath(); e.moveTo(300, 0); e.lineTo(512, 200); e.lineTo(512, 0); e.closePath(); e.fill();
      g.drawImage(atlas, 0, 0, 256, 128, 0, 0, W, H);
      g.globalCompositeOperation = 'multiply'; g.drawImage(L, 0, 0, W, H); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.9; g.drawImage(E, 0, 0, 128, 96, 0, 0, W, H); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
      const C = make(64, 48), c = C.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'copy'; c.drawImage(E, 0, 0, 64, 48); c.globalCompositeOperation = 'source-over'; g.drawImage(C, 380, 270, 128, 96); },
    grade(g) { // the post-process chain over bright and dark colours
      const cols = ['#b99f80', '#e8d8b0', '#403020', '#ff9040', '#80a0ff', '#ffffff', '#101418', '#6a8a3a'];
      for (let i = 0; i < 8; i++) { g.fillStyle = cols[i]; g.fillRect(i * 64, 0, 64, H); }
      const modes = [['soft-light', 'rgb(96,92,104)', 1], ['overlay', 'rgb(150,140,128)', 1], ['saturation', '#808080', 0.3], ['screen', 'rgb(10,12,18)', 1], ['color-burn', 'rgb(66,70,78)', 1], ['color', '#4a6a8a', 0.5], ['multiply', '#c0a080', 1], ['overlay', '#fff', 0.085]];
      for (let j = 0; j < modes.length; j++) { g.globalCompositeOperation = modes[j][0]; g.globalAlpha = modes[j][2]; g.fillStyle = modes[j][1]; g.fillRect(0, 30 + j * 44, W, 36); }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; },
    arcs2(g) { bg(g); // short and counter-clockwise arcs, as the crosshair's magazine gauge draws them
      const a0 = 0.9, span = 1.8; g.lineCap = 'butt';
      for (let i = 0; i < 12; i++) { const x = 50 + (i % 6) * 80, y = 80 + ((i / 6) | 0) * 160, f = [0.02, 0.1, 0.3, 0.5, 0.8, 1][i % 6], R = i < 6 ? 28 : 12;
        g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, R, a0 - span, a0); g.stroke();
        g.strokeStyle = '#ffd23c'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, R, a0, a0 - span * f, true); g.stroke();
        g.fillStyle = '#4af'; g.beginPath(); g.moveTo(x, y + 50); g.arc(x, y + 50, 20, -0.5, -0.5 + 5 * f); g.closePath(); g.fill();
        g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y + 50, 24, 3, 3 - 6 * f, true); g.stroke(); } },
    interleave(g, make) { bg(g); // drawing that hops between surfaces: each keeps its own open batch, and nothing may be sampled stale
      const A = make(200, 150), B = make(200, 150), a = A.getContext('2d'), b = B.getContext('2d');
      for (const c of [a, b]) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, 200, 150); }
      for (let i = 0; i < 24; i++) { a.globalCompositeOperation = 'lighter'; a.globalAlpha = 0.6; a.drawImage(soft, 10 + i * 7, 20 + (i % 5) * 18, 40, 40); b.fillStyle = 'hsl(' + i * 15 + ',80%,55%)'; b.fillRect(8 + (i % 8) * 23, 8 + (i >> 3) * 44, 18, 36);
        g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(12 + i * 20, 372, 12, 6); }
      g.drawImage(A, 20, 20); // main now names A ...
      a.globalCompositeOperation = 'source-over'; a.globalAlpha = 1; a.fillStyle = '#e33'; a.fillRect(60, 50, 80, 50); // ... and A changes: the first copy must not show the red box
      g.drawImage(A, 280, 20);
      g.drawImage(B, 20, 200); b.clearRect(40, 30, 120, 60); b.fillStyle = '#fff'; b.beginPath(); b.arc(100, 60, 22, 0, TAU); b.fill(); g.drawImage(B, 280, 200); // the same with a clear
      const c2 = mk(48, 48, c => { c.fillStyle = '#3c6'; c.fillRect(0, 0, 48, 48); }); a.drawImage(c2, 4, 100); b.fillRect(0, 0, 4, 4); // a parked batch names the canvas ...
      const cc = c2.getContext('2d'); cc.fillStyle = '#c3c'; cc.fillRect(0, 0, 48, 48); g.drawImage(c2, 228, 150); g.drawImage(A, 150, 110, 100, 75); }, // ... which then changes: A keeps the green one
    path2d(g) { bg(g); // Path2D objects: fill, stroke and clip, with the context's own path left alone
      const P = new Path2D(); P.moveTo(40, 40); P.lineTo(200, 60); P.lineTo(160, 180); P.quadraticCurveTo(60, 220, 40, 40); P.closePath(); P.arc(300, 110, 50, 0, TAU);
      g.beginPath(); g.arc(420, 300, 40, 0, 4); // the current path: must survive the Path2D calls
      g.fillStyle = '#e94'; g.fill(P); g.save(); g.translate(180, 150); g.rotate(0.3); g.fillStyle = 'rgba(80,200,255,.6)'; g.fill(P, 'evenodd'); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(P); g.restore();
      g.save(); g.translate(0, 160); g.clip(P); g.fillStyle = '#3c6'; g.fillRect(0, 0, W, H); g.restore();
      g.strokeStyle = '#fd3'; g.lineWidth = 4; g.stroke(); },
    selfdraw(g, make, own) { bg(g); g.drawImage(atlas, 20, 20); g.fillStyle = '#fa0'; g.beginPath(); g.arc(100, 250, 60, 0, TAU); g.fill(); g.globalAlpha = 0.6; g.drawImage(own, 0, 0, W, H, 256, 192, W / 2, H / 2); g.globalAlpha = 1; },
  };
  const read2d = c => c.getContext('2d').getImageData(0, 0, W, H).data;
  const res = [];
  for (const name of Object.keys(CASES)) {
    if (only && !only.includes(name)) continue;
    const n2 = document.createElement('canvas'); n2.width = W; n2.height = H; const c2 = n2.getContext('2d'); // not { alpha: false }: an opaque 2D canvas uses LCD (subpixel) text smoothing where the system's font settings ask for it (GitHub's runners do), which colours every glyph edge; GLX text is greyscale
    CASES[name](c2, (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, n2);
    GLX.begin(); gctx._reset(); CASES[name](gctx, (w, h) => GLX.surface(w, h, { msaa: true }), glCv);
    const a = read2d(n2), b = GLX.pixels(0, 0, W, H); GLX.present();
    // GLX.pixels comes bottom row first
    let sum = 0, far = 0; const diff = new Uint8ClampedArray(W * H * 4), flip = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, j = ((H - 1 - y) * W + x) * 4; let m = 0;
      for (let k = 0; k < 3; k++) { const d = Math.abs(a[i + k] - b[j + k]); sum += d; if (d > m) m = d; diff[i + k] = d * 4; flip[i + k] = b[j + k]; } diff[i + 3] = flip[i + 3] = 255; if (m > 40) far++; }
    const sheet = document.createElement('canvas'); sheet.width = W * 3 + 8; sheet.height = H; const s = sheet.getContext('2d'); s.fillStyle = '#000'; s.fillRect(0, 0, sheet.width, H);
    s.drawImage(n2, 0, 0); s.putImageData(new ImageData(flip, W, H), W + 4, 0); s.putImageData(new ImageData(diff, W, H), W * 2 + 8, 0);
    res.push({ name, mean: sum / (W * H * 3), far: far / (W * H) * 100, png: sheet.toDataURL('image/png'), stats: GLX.stats });
  }
  return { res };
}, only);

let bad = 0;
if (results.fatal) { console.error(results.fatal); bad = 1; }
else {
  if (out) await mkdir(out, { recursive: true });
  for (const r of results.res) {
    const ok = r.mean < 1.6 && r.far < 1.2; if (!ok) bad++;
    console.log((ok ? 'ok  ' : 'FAIL') + ' ' + r.name.padEnd(10) + ' mean ' + r.mean.toFixed(2) + '  far ' + r.far.toFixed(2) + '%  draws ' + r.stats.draws + ' stencil ' + r.stats.stencil);
    if (out) await writeFile(resolve(out, r.name + '.png'), Buffer.from(r.png.split(',')[1], 'base64'));
  }
}
if (errors.length) { console.error('PAGE ERRORS:\n' + errors.join('\n')); bad++; }
await browser.close(); server.close();
process.exit(bad ? 1 : 0);
