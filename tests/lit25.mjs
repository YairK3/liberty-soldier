// node tests/lit25.mjs [out-dir]  The 2.5D light pass and effects (js/08y-lit25.js, 08f-fx25.js, 08g-sky25.js) in the light lab.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const root = resolve(fileURLToPath(new URL('../', import.meta.url))), types = { '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp' };
const server = createServer(async (req, res) => { try { const f = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (!f.startsWith(root + sep)) throw 0; res.writeHead(200, { 'Content-Type': types[extname(f)] || 'application/octet-stream' }).end(await readFile(f)); } catch { res.writeHead(404).end(); } });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto('http://127.0.0.1:' + server.address().port + '/tools/25d/lab.html?view=25d'); await page.waitForFunction(() => LAB.ready || LAB.err, null, { timeout: 120000 });
const r = await page.evaluate(() => {
  if (LAB.err) return { err: LAB.err };
  const at = (x, y, h, n = 7) => { const c = LIT25.cam, X = Math.round((x - c.ox) * c.k), Y = Math.round((d25Y(y, h) - c.oy) * c.k), p = GLX.pixels(X - (n >> 1), Y - (n >> 1), n, n); let s = 0; for (let i = 0; i < p.length; i += 4) s += p[i] + p[i + 1] + p[i + 2]; return s / (n * n * 3); };
  const o = {}, spot = [250, 100, 0, 41];
  labScene({ lit: false }); o.flat = at(...spot); labScene({}); o.day = at(...spot);
  // one lamp left of a rock (rock1 at 330, 250), then right of it
  const lamp = x => ({ night: true, lights: [[x, 250, 40, 300, '255,255,255', 2, true]] });
  labScene(lamp(230)); o.lWest = at(300, 262, 30, 9); o.lEast = at(362, 262, 30, 9); o.gNear = at(262, 262, 0, 11); o.gBehind = at(418, 250, 0, 11);
  labScene({ over(g) { sky25Update(1 / 60); sky25Column(-600, 0, '255,255,255', 1); sky25Draw(); } }); labScene(lamp(230)); o.again = at(300, 262, 30, 9) / at(362, 262, 30, 9); // still lit the frame after effects used the buffer
  labScene(lamp(440)); o.rWest = at(300, 262, 30, 9); o.rEast = at(362, 262, 30, 9);
  // a signal column behind the titan is hidden by it, one in front is not
  const col = y => ({ over(g) { sky25Update(1 / 60); sky25Column(175, y, '255,255,255', 1); sky25Draw(); } });
  labScene({}); o.body = at(175, -110, 70, 5); labScene(col(-330)); o.behind = at(175, -110, 70, 5); labScene(col(60)); o.front = at(175, -110, 70, 5);
  { // a barrage's smoke in the half-size buffer looks like the same smoke at full size, and also hides behind tall things
    const heavy = fx25Heavy, W = ctx.canvas.width, H = ctx.canvas.height, snap = low => { fx25Heavy = () => low; labScene({ over() { fx25Draw(); } }); return [GLX.pixels(0, 0, W, H).slice(), FX25.lowres]; };
    labScene({}); const none = GLX.pixels(0, 0, W, H).slice(); fx25Clear(); for (const [x, y] of [[-250, -60], [-120, 90], [175, -330], [60, 120]]) fx25Blast(x, y, 0, 80, 'a'); for (let i = 0; i < 24; i++) { G.t += 1 / 60; fx25Update(1 / 60); }
    const [full, f0] = snap(false), [low, f1] = snap(true); fx25Heavy = heavy; let d = 0, e = 0; for (let i = 0; i < full.length; i++) { d += Math.abs(full[i] - low[i]); e += Math.abs(full[i] - none[i]); }
    let stray = 0; for (let y = 8; y < H - 16; y += 8) for (let x = 8; x < W - 16; x += 8) { let A = 0, B = 0; // blocks with an effect that the full-size picture doesn't have in or around them
      for (let v = -8; v < 16; v++) for (let u = -8; u < 16; u++) { const i = ((y + v) * W + x + u) * 4, a = Math.abs(full[i] - none[i]), b = Math.abs(low[i] - none[i]); if (a > A) A = a; if (u >= 0 && u < 8 && v >= 0 && v < 8 && b > B) B = b; } if (A < 6 && B > 24) stray++; }
    o.low = { used: [f0, f1], stray, diff: d / full.length, effect: e / full.length, picks: [fx25Heavy()] }; FX25.fill = 0; o.low.picks.push(fx25Heavy()); FX25.fill = 9; o.low.picks.push(fx25Heavy()); FX25.lowres = false; FX25.fill = 0; fx25Clear(); }
  { // world normals + height images -> an NH atlas that matches the one written directly
    const K = LAB.spr.skitA, W = K.col.width, H = K.col.height, mk = f => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), d = g.createImageData(W, H), a = K.nh.getContext('2d').getImageData(0, 0, W, H).data; for (let i = 0; i < a.length; i += 4) { if (a[i + 3]) f(a[i] / 127.5 - 1, a[i + 1] / 127.5 - 1, a[i + 2], d.data, i); d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return c; };
    const n = mk((x, y, h, d, i) => { const v = lit25ToWorld([x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y))]); for (let q = 0; q < 3; q++) d[i + q] = 127.5 + 127.5 * v[q]; }), h = mk((x, y, z, d, i) => { d[i] = Math.min(255, z * 4); });
    LIT25.on = true; const s = lit25Atlas(K.col, n, h, LIT25.HMAX / 4), g = ctx, rd = src => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, 200, 200); g.drawImage(src, 0, 0, W >> 1, H >> 1); return GLX.pixels(0, 0, W >> 1, H >> 1); }, a = rd(K.nh), b = rd(s); let e = 0; for (let i = 0; i < a.length; i++) e += Math.abs(a[i] - b[i]); o.conv = e / a.length; }
  { // a shape cell raised by a height that differs between its two ends (legs), and one lowered (cells baked with room below)
    const c = document.createElement('canvas'); c.width = c.height = 32; const q = c.getContext('2d'); q.fillStyle = 'rgb(200,60,20)'; q.fillRect(0, 0, 32, 32); lit25Begin(200, 100, LIT25.cam); ctx.setTransform(1, 0, 0, 1, 0, 0);
    lit25Shape(ctx, c, 0, 0, 32, 32, 0, 0, 100, 50, 40, 120); lit25Shape(ctx, c, 0, 0, 32, 32, 100, 0, 100, 50, -20);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.drawImage(LIT25.nh, 0, 0); const px = x => { const d = GLX.pixels(x, 25, 1, 1); return [d[0], d[1], Math.round(d[2] / 255 * LIT25.HMAX)]; }; o.raise = [px(3), px(50), px(97), px(150)]; o.shapeOff = GLX.shape; }
  for (const n in LAB_SCENES) labScene(LAB_SCENES[n].step ? { time: 0.2, ...LAB_SCENES[n] } : LAB_SCENES[n]);
  { // a full particle pool whose expiring puffs make room for new trail smoke within the same update
    fx25Clear(); for (let i = 0; i < FX25.N; i++) { const q = fx25P(i % 2 ? FX25_ROCK : FX25_PUFF, 0, 0, 300, 0, 0, 0, i % 2 ? 9 : 0.01, 5, 5); if (i % 2) { q.trail = 9; q.tt = 0; } }
    const n0 = FX25.n; for (let i = 0; i < 3; i++) fx25Update(1 / 60); o.full = [n0, FX25.n, FX25.ORD.subarray(0, FX25.n).every(i => FX25.P[i] && FX25.P[i].on)]; }
  o.scenes = Object.keys(LAB_SCENES).length; fx25Clear(); sky25Clear(); V25.on = false; o.off = [lit25Begin(100, 100), lit25Pass(null), fx25On()]; V25.on = true; return o;
});
await browser.close(); server.close(); console.log(r);
assert.equal(r.err, undefined); assert.deepEqual(errors, []);
assert.ok(Math.abs(r.day - r.flat) < r.flat * 0.06, 'open flat ground keeps its brightness');
assert.ok(r.lWest > r.lEast * 1.4 && r.rEast > r.rWest * 1.4, 'a light brightens the side of a rock that faces it');
assert.ok(r.again > 1.4, 'sprites keep their shape in the frame after effects were drawn');
assert.ok(r.gNear > r.gBehind * 2, 'the rock throws a shadow');
assert.ok(Math.abs(r.behind - r.body) < 12 && r.front > r.body + 60, 'effects go behind tall things and stay in front of the rest');
assert.ok(r.low.used[0] === false && r.low.used[1] === true && r.low.effect > 2 && r.low.diff < r.low.effect * 0.2 && r.low.stray === 0 && !r.low.picks[1] && r.low.picks[2], 'a barrage drawn at half size matches the full-size smoke');
assert.ok(r.conv < 3, 'baked world normals and heights convert to the NH format');
{ const [a, b, c, d] = r.raise; assert.ok(Math.abs(a[2] - 82) < 6 && Math.abs(b[2] - 120) < 6 && Math.abs(c[2] - 158) < 6 && Math.abs(d[2] - 20) < 6 && Math.abs(a[0] - 200) < 3 && Math.abs(d[1] - 60) < 3 && r.shapeOff === null, 'shape cells take a height from where they are drawn: ' + JSON.stringify(r.raise)); }
assert.ok(r.full[0] === 2600 && r.full[1] === 2600 && r.full[2], 'a full particle pool keeps running: ' + r.full);
assert.deepEqual(r.off, [false, false, false], 'nothing runs with the switch off');
console.log('2.5D light and effects: ' + r.scenes + ' scenes ok');
