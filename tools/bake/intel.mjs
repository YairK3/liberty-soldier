// Enemy portraits of the mission briefing: node tools/bake/intel.mjs [out=assets/painted/intel.webp] [cell=192]
// Draws every unit with the game's own 2.5D art (drawAlien, drawTi25Unit) into one strip, cropped to its shape. Order = PREP_ART (js/10h-prep.js).
import { writeFile } from 'node:fs/promises';
import { game } from '../../tests/harness.mjs';
const opt = (k, d) => { const a = process.argv.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const cell = +opt('cell', 192), out = opt('out', 'assets/painted/intel.webp');
const fx = await game({ freeze: true });
await fx.page.close();
const page = await fx.open('?view=25d&canvas2d');
const url = await page.evaluate(async cell => {
  const sleep = ms => new Promise(r => setTimeout(r, ms)), sheet = document.createElement('canvas'), g = sheet.getContext('2d');
  sheet.width = cell * PREP_ART.length; sheet.height = cell;
  const shot = (type, big, N, k) => { // one unit on an empty canvas
    const c = document.createElement('canvas'); c.width = c.height = N; const q = c.getContext('2d', { willReadFrequently: true });
    G.aliens.length = 0; const a = spawnAlien(type, 1800, 1800, false); if (big) { a.big = true; a.r = 34; }
    Object.assign(a, { emerge: 0, dropIn: 0, shield: false, stalk: false, under: false, state: type === 'burrower' ? 2 : 0, ang: 0.62, hp: 1, max: 1, flash: 0, h: 0 });
    const o = ctx; ctx = q; q.setTransform(k, 0, 0, k * V25.KY, N / 2 - a.x * k, N * 0.62 - a.y * k * V25.KY);
    try { (V25.on && ti25Pick(a) || drawAlien)(a); } finally { ctx = o; q.setTransform(1, 0, 0, 1, 0, 0); }
    return c;
  };
  for (let i = 0; i < PREP_ART.length; i++) {
    const [type, big] = PREP_ART[i].split('+'), k = 120 / ALIENS[type].r;
    startMission(ALIENS[type].mach ? 4 : 5); if (typeof art25Use === 'function') art25Use(G.world);
    let best = null; for (let t = 0; t < 60; t++) { best = shot(type, !!big, 900, k * (big ? 0.7 : 1)); await sleep(250); if (t > 6 && !art25Left()) break; }
    best = shot(type, !!big, 900, k * (big ? 0.7 : 1));
    // crop to the solid pixels (the soft ground shadow may run out of the frame)
    const d = best.getContext('2d').getImageData(0, 0, 900, 900).data; let x0 = 900, y0 = 900, x1 = 0, y1 = 0;
    for (let y = 0; y < 900; y++) for (let x = 0; x < 900; x++) if (d[(y * 900 + x) * 4 + 3] > 215) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const S = Math.max(x1 - x0, y1 - y0) * 1.06, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    g.imageSmoothingQuality = 'high'; g.drawImage(best, cx - S / 2, cy - S / 2, S, S, i * cell, 0, cell, cell);
  }
  return sheet.toDataURL('image/webp', 0.86);
}, cell);
await writeFile(out, Buffer.from(url.split(',')[1], 'base64'));
await fx.close();
