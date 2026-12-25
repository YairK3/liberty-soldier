// Director camera (js/09b-director.js): identity with the 2.5D switch off, lean on big blasts, pull back for a boss, pod swoop.
//   node tests/director.mjs [shots=dir]   (shots= also writes side-by-side JPGs, switch off | on, at device scale 2)
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { game } from './harness.mjs';

const shotDir = (process.argv.find(a => a.startsWith('shots=')) || '').slice(6);
const fx = await game({ freeze: true, seed: 47, init: () => { localStorage.setItem('liberty.guide.seen', '1'); } });
const ok = (c, what) => { console.log((c ? '  ok   ' : '  FAIL ') + what); assert.ok(c, what); };

// helpers inside the page: a fresh mission with the switch set, and fixed simulation steps with the follow camera of frame()
const HELP = () => {
  window.__dirGo = (on, skipDrop) => {
    V25.on = on; let n = 47; Math.random = () => { const v = n = (Math.imul(n, 1664525) + 1013904223) | 0; return (v >>> 0) / 4294967296; };
    SAVE.gfx = 'high'; G.wantTut = false; deploy(); document.querySelectorAll('#diffPick').forEach(e => e.remove());
    if (skipDrop) { G.intro = null; G.player.dropT = 0; G.zoom = VIEW_ZOOM; SCALE = BASE_SCALE * G.zoom; }
    G.player.hp = 1e9; mouse.sx = VW / 2; mouse.sy = VH / 2; G.cam.x = G.player.x; G.cam.y = G.player.y;
  };
  window.__dirStep = (n, drawIt) => {
    for (let i = 0; i < n; i++) {
      simulationStep();
      const p = G.player, m = screenToWorld(mouse.sx, mouse.sy), k = 1 - Math.exp(-6 / 60);
      let tx = p.x + (m.x - p.x) * 0.18, ty = p.y + (m.y - p.y) * 0.18;
      if (is25d()) { tx += DIR.ox; ty += DIR.oy; }
      G.cam.x += (tx - G.cam.x) * k; G.cam.y += (ty - G.cam.y) * k; G.shake = Math.max(0, G.shake - 0.5);
      if (drawIt) draw(1 / 60);
    }
  };
  window.__dirSnap = () => ({ zoom: DIR.zoom, punch: DIR.punch, ox: DIR.ox, oy: DIR.oy, tilt: DIR.tilt, why: DIR.why, scale: SCALE / BASE_SCALE, camDx: G.cam.x - G.player.x, camDy: G.cam.y - G.player.y });
};

try {
  const page = fx.page;
  await page.evaluate(HELP);

  console.log('Director camera');
  // switch off: identity through a drop, a blast and a boss
  const off = await page.evaluate(() => {
    __dirGo(false); __dirStep(40);
    const a = __dirSnap(); __dirStep(120);
    const p = G.player; explode(p.x + 160, p.y, 180, 0, true); __dirStep(6);
    const b = __dirSnap(); __g.spawnColossus('worm', p.x + 500, p.y); __dirStep(90);
    return [a, b, __dirSnap()];
  });
  ok(off.every(s => s.zoom === 1 && s.punch === 1 && s.ox === 0 && s.oy === 0 && s.tilt === 0), 'switch off: DIR stays identity (drop, blast, boss)');

  // switch on: pod swoop pulls out and offsets toward the pod (upper left)
  const drop = await page.evaluate(() => { __dirGo(true); __dirStep(70); return __dirSnap(); }); // dropT ~1.2 -> pod high
  ok(drop.why === 'drop' && drop.zoom < 0.85 && drop.oy < -60 && drop.ox < 0, 'switch on: pod drop pulls the camera out and up-left (' + drop.zoom.toFixed(2) + ', ' + drop.ox.toFixed(0) + ',' + drop.oy.toFixed(0) + ')');
  const landed = await page.evaluate(() => { __dirStep(110); return { s: __dirSnap() }; });
  ok(landed.s.why !== 'drop', 'switch on: the swoop ends at landing');
  const settled = await page.evaluate(() => { __dirStep(200); return __dirSnap(); });
  ok(Math.abs(settled.zoom - 1) < 0.02 && Math.abs(settled.ox) < 3 && Math.abs(settled.oy) < 3 && Math.abs(settled.punch - 1) < 0.01, 'switch on: springs settle back to identity');

  // big blast near the player: lean toward it and a zoom punch
  const blast = await page.evaluate(() => {
    const p = G.player; const before = __dirSnap(); explode(p.x + 160, p.y, 180, 0, true); __dirStep(6); return { before, after: __dirSnap() };
  });
  ok(blast.after.ox > blast.before.ox + 5 && Math.abs(blast.after.punch - 1) > 0.01, 'switch on: a big blast leans the camera toward it (ox ' + blast.after.ox.toFixed(1) + ') and punches the zoom (' + blast.after.punch.toFixed(3) + ')');
  const small = await page.evaluate(() => { __dirStep(240); const p = G.player, b = __dirSnap(); explode(p.x + 100, p.y, 30, 0, true); __dirStep(4); const a = __dirSnap(); return Math.abs(a.ox - b.ox) + Math.abs(a.punch - b.punch); });
  ok(small < 0.5, 'switch on: a small blast does not move the director');
  const noKick = await page.evaluate(() => { const k = SAVE.acc.kick, s = SAVE.acc.shake; SAVE.acc.kick = 0; SAVE.acc.shake = 0; __dirStep(200); const p = G.player, b = __dirSnap(); explode(p.x + 160, p.y, 180, 0, true); __dirStep(6); const a = __dirSnap(); SAVE.acc.kick = k; SAVE.acc.shake = s; return Math.abs(a.ox - b.ox) + Math.abs(a.punch - b.punch) + Math.abs(a.tilt - b.tilt); });
  ok(noKick < 0.01, 'switch on: camera kick and shake at 0 switch the blast lean, punch and tilt off');

  // engaged boss: zoom out and centre between soldier and boss
  const boss = await page.evaluate(() => { __dirStep(200); const p = G.player; const B = __g.spawnColossus('worm', p.x + 520, p.y); __dirStep(150); return { s: __dirSnap(), eng: !!coloEngaged(), B: !!B }; });
  ok(boss.B && boss.eng && boss.s.why === 'boss' && boss.s.zoom < 0.9, 'switch on: an engaged boss zooms out (' + boss.s.zoom.toFixed(2) + ')');
  ok(Math.hypot(boss.s.ox, boss.s.oy) > 40, 'switch on: the centre shifts toward the boss');
  // aiming stays consistent: screenToWorld inverts the draw transform
  const aim = await page.evaluate(() => { const w = screenToWorld(300, 200); const sx = (w.x - G.cam.x) * SCALE + VW / 2, sy = (w.y - G.cam.y) * SCALE + VH / 2; return Math.hypot(sx - 300, sy - 200); });
  ok(aim < 1e-6, 'aim: screenToWorld matches the camera and SCALE the director changes');

  if (shotDir) {
    await mkdir(shotDir, { recursive: true });
    const ctx2 = await fx.browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
    await ctx2.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
    await ctx2.addInitScript(() => {
      localStorage.setItem('liberty.guide.seen', '1');
      localStorage.setItem('hive_drop_v1', JSON.stringify({ level: 1, best: 1, difficulty: 1, diffSet: true, tutDone: true }));
      const raf = requestAnimationFrame.bind(window);
      window.requestAnimationFrame = fn => fn.name === 'frame' || fn.name === 'capped' || (typeof nextFrame !== 'undefined' && fn === nextFrame) ? 0 : raf(fn);
    });
    const sp = await ctx2.newPage();
    sp.on('pageerror', e => console.error(e));
    await sp.goto(fx.url + '?view=25d');
    await sp.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
    await sp.evaluate(HELP);
    const SCN = {
      'pod-drop': { skip: false, run: () => __dirStep(102, true) },
      'blast-lean': { skip: true, run: () => { __dirStep(60, true); const p = G.player; G.blastSrc = 'Orbital Barrage'; typeof fx2Kind === 'function' && fx2Kind('b'); explode(p.x + 200, p.y - 90, 170, 0, true); G.blastSrc = null; __dirStep(9, true); } },
      'boss-pullback': { skip: true, run: () => { __dirStep(30, true); const p = G.player; __g.spawnColossus('worm', p.x + 560, p.y + 80); __dirStep(140, true); } },
    };
    for (const [name, sc] of Object.entries(SCN)) {
      const pics = [];
      for (const on of [false, true]) {
        pics.push(await sp.evaluate(({ on, skip, run }) => { __dirGo(on, skip); (0, eval)('(' + run + ')')(); draw(1 / 60); return document.getElementById('game') ? null : null; }, { on, skip: sc.skip, run: sc.run.toString() }).then(() => sp.screenshot({ type: 'png' })));
      }
      const jpg = await sp.evaluate(async ([a, b]) => {
        const load = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; });
        const A = await load(a), B = await load(b), c = document.createElement('canvas'); c.width = A.width + B.width + 16; c.height = A.height;
        const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.drawImage(A, 0, 0); g.drawImage(B, A.width + 16, 0);
        g.font = 'bold 40px sans-serif'; g.fillStyle = '#ffd23c'; g.fillText('2.5D OFF', 30, 60); g.fillText('2.5D ON (director)', A.width + 46, 60);
        return c.toDataURL('image/jpeg', 0.86).split(',')[1];
      }, pics.map(b => b.toString('base64')));
      const file = shotDir.replace(/\/?$/, '/') + 'director-' + name + '.jpg';
      await writeFile(file, Buffer.from(jpg, 'base64'));
      console.log('  shot ' + file);
    }
    await ctx2.close();
  }
} finally { await fx.close(); }
