// node tools/shots/ground25.mjs <out-dir> level=3 [map=x0,y0,w,h|all] [mk=0.5] [spots=x:y:hour[:weather][:zoom];...] [bench=1] [bugs=1] [tag=a]
// The 2.5D ground by itself: `map` bakes the tiles of a region (world units) at mk px per unit into one picture, to judge the composition;
// `spots` are real frames (start, nest, extract, or world units; hour; weather or -; zoom, 1.2 = normal). `bench` times 6 tiles at game density.
import { mkdirSync, writeFileSync } from 'node:fs';
import { game } from '../../tests/harness.mjs';
const A = process.argv.slice(2), opt = (k, d) => { const a = A.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; };
const out = A.find(s => !s.includes('=')) || '/tmp/ground25', lv = +opt('level', 3), tag = opt('tag', ''), root = opt('root', undefined);
mkdirSync(out, { recursive: true });
const fx = await game({ ...(root ? { root } : {}), freeze: true, seed: 47, viewport: { width: 1280, height: 720 }, init: () => { localStorage.setItem('liberty.guide.seen', '1'); } });
try {
  await fx.page.close(); const page = await fx.open('?dev&webgl&view=25d'); page.on('console', m => { if (m.type() !== 'log') console.log('  >', m.text().slice(0, 1500)); });
  console.log(await page.evaluate(async lv => {
    window.__colossus = 'off'; SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0; GUIDE.end(); hideScreen(); document.getElementById('diffPick')?.remove(); $('hud').classList.remove('hidden');
    startMission(lv); G.started = true; buildActive(); G.state = 'play'; G.tut = null; const w = G.world, p = G.player, t0 = performance.now();
    while (art25Waiting(w, 0.05) && performance.now() - t0 < 60000) await new Promise(r => setTimeout(r, 100));
    await paintLoadAll(paintBiomeOf(w), null, 60000); G.intro = null; p.dropT = 0; p.climbT = 0; $('hud').style.visibility = 'hidden'; G.hz = null;
    return JSON.stringify({ name: w.name, size: [w.W, w.H], start: [w.start.x | 0, w.start.y | 0], nest: w.nests.map(n => [n.x | 0, n.y | 0]), ex: [w.extract.x | 0, w.extract.y | 0], ready: t25Ready(w), hour: w.hour, weather: w.weather, terr: (w.terr || []).map(t => [t.k, t.x | 0, t.y | 0, t.R | 0].join(',')).join(' '), pools: w.pools.map(t => [t.x | 0, t.y | 0, t.r | 0].join(',')).join(' '), cracks: w.cracks.map(t => [t.x | 0, t.y | 0, t.r | 0].join(',')).join(' '), ice: (w.deco.ice || []).map(t => [t.x | 0, t.y | 0, t.R | 0].join(',')).join(' ') });
  }, lv));
  const map = opt('map');
  if (map) { const d = await page.evaluate(([map, mk]) => { const w = G.world, S = GT.S, P = GT.P, k0 = GT.k, [X, Y, W, H] = map === 'all' ? [0, 0, w.W, w.H] : map.split(',').map(Number), c = document.createElement('canvas'); c.width = W * mk; c.height = H * mk * V25.KY; const g = c.getContext('2d'); GT.k = mk * 2; const cv = document.createElement('canvas'); cv.width = cv.height = Math.ceil((S + P * 2) * GT.k);
    for (let ty = Math.floor(Y / S); ty * S < Y + H; ty++) for (let tx = Math.floor(X / S); tx * S < X + W; tx++) { const J = t25TileJob(w, tx, ty, cv); for (let i = 0; i < 20 && !t25TileStep(J); i++); g.drawImage(cv, (tx * S - P - X) * mk, (ty * S - P - Y) * mk * V25.KY, (S + 2 * P) * mk, (S + 2 * P) * mk * V25.KY); }
    GT.k = k0; GT.w = null; return c.toDataURL('image/jpeg', 0.9); }, [map, +opt('mk', 0.5)].map((v, i) => v)).catch(e => { throw e; }); writeFileSync(`${out}/map${lv}${tag}.jpg`, Buffer.from(d.split(',')[1], 'base64')); console.log('map'); }
  if (opt('bench')) console.log('ms per tile', await page.evaluate(() => { const w = G.world, S = GT.S, P = GT.P, cv = document.createElement('canvas'); GT.k = GT.k || 1.5; cv.width = cv.height = Math.ceil((S + P * 2) * GT.k); const r = []; for (let i = 0; i < 7; i++) { const J = t25TileJob(w, 2 + i, 3 + i % 3, cv), t = performance.now(); for (let q = 0; q < 20 && !t25TileStep(J); q++); cv.getContext('2d').getImageData(0, 0, 1, 1); r.push(+(performance.now() - t).toFixed(0)); } return JSON.stringify(r) + ' at ' + GT.k + ' px per unit'; }));
  let i = 0;
  for (const s of (opt('spots', '') || '').split(';').filter(Boolean)) {
    const q = s.split(':'); if (/^[a-z]/.test(q[0])) q.splice(1, 0, '');
    await page.evaluate(([[x, y, hour, weather, zoom], bugs]) => { const w = G.world, p = G.player, o = { start: w.start, nest: w.nests[0] && { x: w.nests[0].x - 130, y: w.nests[0].y + 150 }, extract: { x: w.extract.x - 130, y: w.extract.y + 150 } }[x] || { x: +x, y: +y }; p.x = o.x; p.y = o.y; pushOut(p, p.r, 2);
      w.hour = +hour || 13; w.tod = todAt(w.hour); w.weather = weather && weather !== '-' ? weather : null; envStart(); WX.dens = w.weather ? 1 : 0;
      const cam = () => { G.cam.x = p.x; G.cam.y = p.y - 40; G.zoom = (+zoom || 1.2) / VIEW_ZOOM; SCALE = BASE_SCALE * (+zoom || 1.2); }; p.ang = -0.6; mouse.x = innerWidth * 0.75; mouse.y = innerHeight * 0.3; mouse.sx = innerWidth * 0.75; mouse.sy = innerHeight * 0.3; cam(); GT.w = null; G.aliens.length = 0; G.patrols = [];
      if (bugs) ['skitter', 'skitter', 'hunter', 'spitter', 'brute', 'charger'].forEach((t, i) => { const a = -1.5 + i * 0.5; spawnAlien(t, p.x + Math.cos(a) * (170 + i * 22), p.y + Math.sin(a) * (150 + i * 14), true); });
      for (let k = 0; k < 12; k++) { p.hp = 1e9; G.clock = 0; simulationStep(); cam(); if (k % 4 === 3) draw(1 / 15); } for (let k = 0; k < 6; k++) { cam(); draw(1 / 60); } }, [q, !!opt('bugs')]);
    await page.screenshot({ path: `${out}/s${lv}${tag}-${++i}-${q.filter(Boolean).slice(0, 5).join('_')}.jpg`, type: 'jpeg', quality: 90 }); console.log(s);
  }
} finally { await fx.close().catch(e => console.log(String(e.message).slice(0, 2000))); }
