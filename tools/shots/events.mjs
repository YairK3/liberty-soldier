// Stills of the surprise events: node tools/shots/events.mjs <out-dir> [ids=pilot,herd] [view=25d] [w=1280] [h=720] [webgl=1]
// The scene names: pilot, satfall, sat, cargo, barrage, scent, herd, giant, jammer
import { game } from '../../tests/harness.mjs';
import { mkdirSync } from 'node:fs';
const out = process.argv[2], A = Object.fromEntries(process.argv.slice(3).map(a => a.split('='))); mkdirSync(out, { recursive: true });
const g = await game({ freeze: true, viewport: { width: +(A.w || 1280), height: +(A.h || 720) }, init: () => { localStorage.setItem('liberty.guide.seen', '1'); } });
try {
  const q = [A.view && 'view=' + A.view, A.webgl && 'webgl'].filter(Boolean).join('&'), page = q ? await g.open('?' + q) : g.page;
  for (const name of (A.ids || 'pilot,sat,cargo,barrage,scent,herd,giant,jammer').split(',')) {
    await page.evaluate(async name => {
      const L = name === 'jammer' ? 4 : name === 'sat' || name === 'satfall' ? 9 : 5, id = name === 'satfall' ? 'sat' : name; let sd = 77; Math.random = () => { sd = (Math.imul(sd, 1664525) + 1013904223) | 0; return (sd >>> 0) / 4294967296; };
      SAVE.tutDone = SAVE.diffSet = true; SAVE.level = L; document.getElementById('diffPick')?.remove(); if (typeof GUIDE !== 'undefined') GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden'); HUD.reset();
      startMission(L); G.started = true; buildActive(); G.state = 'play'; G.intro = null; G.tut = null; const p = G.player, w = G.world; p.dropT = p.climbT = 0; p.reinforce = 0; w.hour = 13; w.tod = todAt(13); w.weather = null; G.hz = null; envStart(); EV.slots = 0;
      await paintLoadAll(paintBiomeOf(w), null, 90000); GT.w = null; AQ.auto = false; G.msgs && (G.msgs.length = 0);
      const cam = (x, y) => { G.cam.x = x; G.cam.y = y; G.cam.z = groundZ(x, y); G.zoom = 1.15; SCALE = BASE_SCALE * 1.15; viewLeft = x - VW / 2 / SCALE; viewRight = x + VW / 2 / SCALE; viewTop = y - VH / 2 / SCALE / V25.KY; viewBottom = y + VH / 2 / SCALE / V25.KY; };
      const step = (n, cb) => { for (let i = 0; i < n; i++) { p.hp = 100; if (cb) cb(i); simulationStep(); cam(p.x, p.y); } };
      for (let i = 0; i < 900; i++) { const x = rand(700, w.W - 700), y = rand(700, w.H - 700); if (evtOpen(x, y, 90) && !evtTaken(x, y, 460)) { p.x = x; p.y = y; break; } } cam(p.x, p.y); step(20);
      const e = evtForce(id); if (!e) throw Error('no place for ' + name); const to = (x, y) => { p.x = x; p.y = y; pushOut(p, p.r); cam(p.x, p.y); }; let cx = 0, cy = 0;
      if (id === 'pilot') { to(e.x + 60, e.y + 90); step(960); while (e.st !== 'load') step(1); step(20); cx = e.x + 20; cy = e.y; }
      if (name === 'satfall') { to(e.x - 180, e.y + 90); step(470); cx = e.x; cy = e.y; }
      if (name === 'sat') { to(e.x - 260, e.y + 90); step(600); to(e.x - 85, e.y + 40); step(200); cx = e.x; cy = e.y; }
      if (id === 'cargo') { to(e.x - 150, e.y + 60); step(1000); cx = e.x; cy = e.y; }
      if (id === 'barrage') { while (e.u < 900 && EV.live === e) step(1); to(e.x - Math.sin(e.L.ang) * 230, e.y + Math.cos(e.L.ang) * 230); step(50); cx = e.x; cy = e.y; }
      if (id === 'scent') { step(1500); cx = p.x; cy = p.y; }
      if (id === 'herd') { while (e.left > 0) step(1); const a = e.out[(e.out.length / 2) | 0]; to(a.x - Math.sin(e.L.ang) * 250, a.y + Math.cos(e.L.ang) * 250); step(40); cx = a.x; cy = a.y; }
      if (id === 'giant') { to(e.x - 190, e.y + 80); step(90); cx = e.x; cy = e.y; }
      if (id === 'jammer') { to(e.x - 170, e.y + 70); step(260); cx = e.x; cy = e.y; }
      if (name === 'cargo' || name === 'satfall') { EV.note = EV.note || { e, line: 'A crate lands in 13 s', pay: 'Yours if you get there. They heard it too', max: 6.5 }; EV.note.t = 4; }
      window.__shot = () => { G.shake = 0; G.stop = 0; mouse.sx = w2sx(cx); mouse.sy = w2sy(cy, groundZ(cx, cy)); updateHUD(1 / 60); for (let i = 0; i < 12; i++) { cam((cx + p.x) / 2, (cy + p.y) / 2); draw(1 / 60); } }; __shot();
    }, name);
    await page.waitForTimeout(1500); await page.evaluate(() => __shot()); await page.screenshot({ path: out + '/' + name + '.jpg', type: 'jpeg', quality: 86, timeout: 90000 }); console.log(name);
  }
} finally { await g.close(); }
