// node tests/webgl.mjs : the WebGL renderer (js/08z-gl.js) in the real game. Run from the repository root.
// The other suites run on the Canvas 2D fallback when the machine has no graphics chip (as in CI); this one forces WebGL with
// ?webgl and checks that it starts, survives a fight, draws the same picture as the 2D canvas, recovers from a lost context and
// that the Renderer setting is offered. tests/gl2d.mjs checks the drawing layer itself, call by call.
import assert from 'node:assert/strict';
import { game } from './harness.mjs';

const fx = await game({ freeze: true, seed: 47, viewport: { width: 1280, height: 720 }, init: () => { localStorage.setItem('liberty.guide.seen', '1'); } });
const quiet = p => p.on('console', m => { const t = m.text(); if (m.type() === 'error' && !/GPU stall|Failed to load resource/.test(t)) console.log('[page]', t); });
const scene = async (page, sc) => page.evaluate(async (sc) => {
  Math.random = mulberry32(47); FX2.off = !sc.fx2; fx2Clear(); // the GPU-only effects (08e-fx2) are meant to look different, so the picture comparison runs without them
  SAVE.graphics = graphicsPreset('Ultra'); applyGraphics(); AQ.auto = false; AQ.level = 0;
  SAVE.difficulty = 1; SAVE.mods = []; G.wantTut = false; SAVE.tutDone = true; SAVE.diffSet = true; document.getElementById('diffPick')?.remove();
  window.__faction = 'bugs'; window.__colossus = 'off'; GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset();
  startMission(sc.level); G.started = true; buildActive(); G.state = 'play'; G.intro = null; G.tut = null; input.active = true;
  const p = G.player, w = G.world; p.dropT = 0; p.climbT = 0; p.reinforce = 0; p.hp = 1e9;
  w.hour = sc.hour; w.tod = todAt(sc.hour); w.weather = sc.weather || null; G.hz = null; envStart(); WX.dens = w.weather ? 1 : 0; G.clock = 0;
  await paintLoadAll(paintBiomeOf(w), null, 120000);
  GT.w = null; G.aliens.length = 0; G.patrols = []; G.maxAliens = 200; G.cam.x = p.x; G.cam.y = p.y;
  const types = ['skitter', 'hunter', 'spitter', 'skitter', 'brute', 'skitter', 'charger', 'spewer'];
  for (let i = 0; i < 14; i++) { const an = -1 + i * 0.16, r = 170 + (i * 47) % 170, a = spawnAlien(types[i % types.length], p.x + Math.cos(an) * r, p.y + Math.sin(an) * r, true, true); if (a) { a.emerge = 0; pushOut(a, a.r, 2); } }
  // splat decals: one tinted sprite on GLX, a path of circles on Canvas 2D
  ['rgba(120,170,40,.75)', '#5a7a1e', 'rgba(40,30,20,.6)', 'rgba(150,200,60,.5)', '#3a2a18', 'rgba(120,170,40,.75)'].forEach((c, i) => { const d = decal(p.x - 150 + i * 62, p.y + 70 + (i % 2) * 46, 12 + i * 3, c, 1); d.rot = i * 1.1; });
  mouse.sx = VW / 2 + 240; mouse.sy = VH / 2 - 50; p.ang = Math.atan2(-50, 240); buildAlienGrid();
  for (let i = 0; i < sc.steps; i++) { p.hp = 1e9; mouse.down = i > sc.steps - 12; simulationStep(); if (G.state !== 'play') G.state = 'play'; if (sc.blast && i === sc.steps - 8) explode(p.x + 150, p.y - 60, 80, 0, true); }
  mouse.down = false; G.shake = 0; G.kick.x = G.kick.y = 0; G.stop = 0; p.ragT = 0;
  for (let i = 0; i < 12; i++) { AQ.level = 2; G.t += 1 / 60; AQ.deadline = performance.now() + 1e7; draw(1 / 60); }
  // the picture, box-averaged to 160 x 90
  const W = cv.width, H = cv.height, bw = 160, bh = 90, out = new Float32Array(bw * bh * 3), n = new Uint32Array(bw * bh);
  let d; if (ctx.gl) { const px = GLX.pixels(0, 0, W, H); d = { at: (x, y) => ((H - 1 - y) * W + x) * 4, px }; } else { const px = ctx.getImageData(0, 0, W, H).data; d = { at: (x, y) => (y * W + x) * 4, px }; }
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const o = d.at(x, y), b = ((y * bh / H) | 0) * bw + ((x * bw / W) | 0); out[b * 3] += d.px[o]; out[b * 3 + 1] += d.px[o + 1]; out[b * 3 + 2] += d.px[o + 2]; n[b]++; }
  for (let i = 0; i < bw * bh; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] /= n[i] || 1;
  return { gl: !!ctx.gl, px: Array.from(out, v => Math.round(v * 10) / 10), bugs: G.aliens.length, stats: ctx.gl ? GLX.last : null };
}, sc);

try {
  const gl = await fx.open('?webgl'), c2 = await fx.open('?canvas2d'); quiet(gl); quiet(c2);
  assert.deepEqual(await gl.evaluate(() => [GPU, GLX.on, !!ctx.gl]), [true, true, true], 'WebGL renderer starts with ?webgl');
  assert.deepEqual(await c2.evaluate(() => [GPU, GLX.on, ctx instanceof CanvasRenderingContext2D]), [false, false, true], '?canvas2d keeps the 2D canvas');
  console.log('ok   renderer selection');

  for (const [name, sc] of Object.entries({ day: { level: 1, hour: 13, steps: 40, blast: true }, night: { level: 2, hour: 23.5, steps: 36 }, blizzard: { level: 3, hour: 9, weather: 'blizzard', steps: 30 } })) {
    const a = await scene(c2, sc), b = await scene(gl, sc);
    assert.equal(a.gl, false); assert.equal(b.gl, true);
    let sum = 0, far = 0, lum = 0; for (let i = 0; i < a.px.length; i++) { const d = Math.abs(a.px[i] - b.px[i]); sum += d; if (d > 24) far++; lum += b.px[i]; }
    const mean = sum / a.px.length, farPct = far / a.px.length * 100;
    console.log((mean < 4 && farPct < 1.5 ? 'ok  ' : 'FAIL') + ' same picture: ' + name.padEnd(9) + ' mean diff ' + mean.toFixed(2) + '  far ' + farPct.toFixed(2) + '%  draws ' + (b.stats ? b.stats.draws : '?') + '  bugs ' + b.bugs);
    assert.ok(lum / a.px.length > 6, name + ': the WebGL picture is not black');
    assert.ok(mean < 4 && farPct < 1.5, name + ': WebGL and Canvas 2D pictures differ (mean ' + mean.toFixed(2) + ', far ' + farPct.toFixed(2) + '%)');
  }

  // the GPU-only effects: a fight with a blast fills the particle pool, draws, and still shows a picture
  const f2 = await scene(gl, { level: 1, hour: 23, steps: 40, blast: true, fx2: true });
  const f2n = await gl.evaluate(() => ({ on: fx2On(), live: FX2.P.filter(q => q.on).length }));
  let f2l = 0; for (const v of f2.px) f2l += v;
  assert.ok(f2n.on && f2n.live > 40, 'FX2 is on with live particles after a blast (' + JSON.stringify(f2n) + ')');
  assert.ok(f2l / f2.px.length > 6, 'the picture with FX2 is not black');
  console.log('ok   GPU effects: ' + f2n.live + ' particles alive after a blast');

  // a lost context: frames are skipped without errors, and the picture comes back when the context does
  const lost = await gl.evaluate(async () => {
    const ext = GLX.gl.getExtension('WEBGL_lose_context'); if (!ext) return { skip: true };
    const lum = () => { const p = GLX.pixels(0, 0, cv.width, cv.height); let s = 0; for (let i = 0; i < p.length; i += 64) s += p[i]; return s / (p.length / 64); };
    const before = lum(); ext.loseContext(); await new Promise(r => setTimeout(r, 60));
    for (let i = 0; i < 4; i++) { G.t += 1 / 60; draw(1 / 60); }
    const during = GLX.lost; ext.restoreContext(); await new Promise(r => setTimeout(r, 200));
    for (let i = 0; i < 8; i++) { G.t += 1 / 60; draw(1 / 60); }
    return { before, during, after: lum(), back: !GLX.lost };
  });
  if (lost.skip) console.log('skip context loss (no WEBGL_lose_context)');
  else { assert.equal(lost.during, true); assert.equal(lost.back, true); assert.ok(Math.abs(lost.after - lost.before) < 12, 'picture returns after a lost context: ' + JSON.stringify(lost)); console.log('ok   context loss and restore'); }

  // Graphics settings offer the renderer; changed in a mission it waits for the next start
  const row = await gl.evaluate(() => { G.state = 'pause'; openGraphics(); const el = document.getElementById('graphics-renderer'); const v0 = el.value;
    el.value = 'Compatibility'; el.dispatchEvent(new Event('input', { bubbles: true }));
    const r = { v0, stored: localStorage.getItem('liberty.renderer'), label: el.closest('.gfx-row').querySelector('.gfx-k').textContent, still: GLX.on };
    el.value = 'GPU'; el.dispatchEvent(new Event('input', { bubbles: true })); r.back = localStorage.getItem('liberty.renderer'); document.getElementById('graphics').close(); return r; });
  assert.deepEqual([row.v0, row.stored, row.still, row.back], ['GPU', 'canvas', true, 'gpu']); assert.match(row.label, /restart/i);
  console.log('ok   Renderer setting');
  // painted sheets as BC7 (js/08y-texpack.js): on a software renderer only with ?texpack
  assert.equal(await gl.evaluate(() => GLX.texpack), false, 'no packing on a software renderer');
  const tp = await fx.open('?webgl&view=25d&texpack'); quiet(tp);
  const pk = await tp.evaluate(async () => {
    const sheet = async (w, h, name) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); // cells on clear ground: gradients, thin outlines, soft edges
      for (let y = 8; y < h - 60; y += 64) for (let x = 8; x < w - 60; x += 64) { const q = g.createRadialGradient(x + 20, y + 18, 2, x + 24, y + 24, 24), k = (x * 7 + y * 3) % 360; q.addColorStop(0, `hsl(${k},60%,75%)`); q.addColorStop(0.9, `hsl(${k},50%,20%)`); q.addColorStop(1, `hsla(${k},50%,20%,0)`); g.fillStyle = q; g.fillRect(x, y, 48, 48); g.strokeStyle = '#e8d9b0'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 4, y + 44); g.lineTo(x + 40, y + 6); g.stroke(); }
      g.fillStyle = '#c83'; g.fillRect(w - 9, h - 9, 9, 9); const b = await createImageBitmap(c); b.naturalWidth = w; b.naturalHeight = h; b.__pn = name; return b; };
    const W = Math.min(500, cv.width), H = Math.min(380, cv.height), shot = im => { GLX.begin(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#667'; ctx.fillRect(0, 0, cv.width, cv.height); ctx.drawImage(im, im.width - W, im.height - H, W, H, 0, 0, W, H); ctx.drawImage(im, 0, 0, im.width, im.height, 0, 0, 120, 90); ctx.fillStyle = ctx.createPattern(im, 'repeat'); return GLX.pixels(0, 0, W, H); };
    const diff = (a, b) => { let s = 0, far = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); s += d; if (d > 32) far++; } return [s / a.length, far / a.length * 100]; };
    const until = async f => { const t = performance.now(); while (!f() && performance.now() - t < 60000) await new Promise(r => setTimeout(r, 20)); return f(); };
    clearTimeout(ART25.timer); ART25.w = G.world; ART25.names = null; ART25.run++; for (const im of Object.values(PAINT.img)) GLX.free(im); // the mission's own sheets would stand in front of these in the queue for minutes
    await until(() => !GLX.packWait()); G.state = 'play'; const r = {}, a = await sheet(517, 390, 'test-a'), n = await sheet(516, 388, 'test-n'), big = await sheet(1500, 1100, 'test-b'), out = { on: GLX.texpack };
    const m0 = GLX.texBytes; const raw = shot(a), m1 = GLX.texBytes; out.early = GLX.isPacked(a); GLX.warm(n); out.shape = GLX.packWait() < 2 * 516 * 390 * 4 * 1.34 - 1e5;
    const seen = []; GLX.warm(big); for (let i = 0; i < 3; i++) seen.push(diff(raw, shot(a))[0]); // drawable while it is being packed
    out.during = Math.max(...seen); out.done = await until(() => GLX.isPacked(a)); out.diff = diff(raw, shot(a)); out.err = GLX.gl.getError();
    GLX.free(big); out.left = GLX.packWait(); GLX.free(n); GLX.free(a); out.leak = GLX.texBytes - m0; out.raw = m1 - m0;
    GLX.warm(a); await until(() => GLX.isPacked(a)); const m2 = GLX.texBytes; GLX.free(a); out.bc = m2 - GLX.texBytes;
    // a context lost halfway through: packed again from the image
    GLX.warm(big); const base = GLX.texBytes; GLX.begin(); const ext = GLX.gl.getExtension('WEBGL_lose_context'); ext.loseContext(); await new Promise(r => setTimeout(r, 60)); ext.restoreContext(); await until(() => !GLX.lost); out.lostWait = GLX.packWait();
    const back = shot(a); out.lost = diff(raw, back); out.again = await until(() => GLX.isPacked(a)); out.lost2 = diff(raw, shot(a)); return out;
  });
  assert.ok(pk.on && !pk.early && pk.done && pk.again, 'a sheet is packed, also after a lost context ' + JSON.stringify(pk));
  assert.ok(pk.during < 0.01 && pk.diff[0] < 1 && pk.diff[1] < 0.1 && pk.lost[0] < 0.01 && pk.lost2[0] < 1, 'it looks the same before, while and after ' + JSON.stringify(pk));
  assert.ok(pk.err === 0 && pk.shape && pk.left === 0 && pk.lostWait === 0 && Math.abs(pk.leak) < 1, 'shape data stays as it is, and nothing is left over ' + JSON.stringify(pk));
  assert.ok(pk.raw / pk.bc > 3.9, 'a quarter of the memory ' + JSON.stringify(pk));
  await tp.close(); const rt = await fx.open('?webgl&view=25d&texpack&rawtex'); assert.equal(await rt.evaluate(() => GLX.texpack), false, '?rawtex turns packing off'); await rt.close();
  console.log('ok   BC7 sheets: ' + (pk.raw / pk.bc).toFixed(1) + 'x smaller, mean diff ' + pk.diff[0].toFixed(2));
  assert.deepEqual(fx.errors, []);
  console.log('\nWebGL renderer: all checks passed');
} finally { await fx.browser.close(); }
process.exit(0);
