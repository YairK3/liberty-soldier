// 2.5D Tithe units (js/07s-tithe25.js): every unit, attack, wreck and the Collector draw from the ti-* atlases, at the right height.
//   node tests/tithe25.mjs [canvas2d|webgl]   (default: both)
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
const run = async renderer => {
  const fx = await game({ freeze: true, seed: 47, viewport: { width: 640, height: 400 }, init: () => localStorage.setItem('liberty.guide.seen', '1') }), page = fx.page;
  await page.goto(fx.url + '?' + renderer + '&view=25d'); await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
  const r = await page.evaluate(async () => {
    Math.random = mulberry32(5); SAVE.difficulty = 1; SAVE.tutDone = SAVE.diffSet = true; G.wantTut = false; window.__faction = 'tithe'; window.__colossus = 'off'; document.getElementById('diffPick')?.remove(); GUIDE.end(); hideScreen(); HUD.reset();
    startMission(4); // from mission 3 on the Tithe send all five units
    G.started = true; G.state = 'play'; G.intro = null; G.tut = null; AQ.auto = false; await paintLoadAll(paintBiomeOf(G.world), null, 110000);
    const p = G.player, w = G.world, out = { fails: [], files: PAINT_SETS.find(s => s.name === 'tithe').files() }, ok = (c, m) => { if (!c) out.fails.push(m); };
    Object.assign(p, { x: w.start.x, y: w.start.y, dropT: 0, climbT: 0, reinforce: 0, hp: 1e9 });
    let cells = null; const cell = pl25Cell; pl25Cell = (n, i, ...q) => { const r = cell(n, i, ...q); if (cells) { cells.add((PL25.shade ? 's:' : '') + n); const A = PL25.at[n]; if (!A || !A.cells[i]) out.fails.push('no cell ' + i + ' in ' + n); } return r; };
    const shot = fn => { G.aliens.length = 0; G.machDrops.length = G.machRockets.length = 0; TI25.wrecks.length = 0; for (const d of DECALS) d.on = false; fn(); G.cam.x = p.x; G.cam.y = p.y; cells = new Set(); draw(1 / 60); const c = cells; cells = null; return c; };
    const mk = (t, st, x = 60) => { const a = spawnAlien(t, p.x + x, p.y, true, true); a.emerge = 0; a.dropIn = false; a.state = st || 0; a.stT = 0.1; a.tx = p.x; a.ty = p.y; return a; };
    for (const [t, sts] of [['bailiff', [0, 1, 3]], ['shear', [0, 1, 4]], ['assessor', [0, 1, 3]], ['levy', [0, 1]], ['lien', [0]]]) for (const st of sts) for (const extra of [{}, { fireT: 0.08, flash: 0.1, burn: 1, stun: 1 }, { dropIn: true, emerge: 0.3 }, { calling: 1, callMax: 3 }]) {
      const c = shot(() => { for (let i = 0; i < 5; i++) Object.assign(mk(t, st, -100 + i * 50), { ang: i * 1.3 }, extra); }), U = TI25_U[t];
      for (const n of [U.body, U.legs, U.pod]) if (n) ok(c.has(n) && c.has('s:' + n), t + ' state ' + st + ': ' + n + ' or its shadow missing');
    }
    ok(shot(() => Object.assign(mk('assessor', 1), { big: true, r: 34 })).has('ti-assessor'), 'Prime not drawn');
    for (const t in TI25_U) if (!ALIENS[t].sp) for (const b of [{}, { body: 1, z: 40, pitch: 2, roll: 0.4, sid: 3 }, { body: 2, z: 9, lv: 1 }]) { // flat, flying, on a pile
      const c = shot(() => Object.assign(decal(p.x + 40, p.y + 20, ALIENS[t].r, '', 3), { type: t }, b)), U = TI25_U[t], n = b.body === 1 && U.tum || U.dead; ok(c.has(n) && c.has('s:' + n), t + ' wreck ' + JSON.stringify(b) + ' missing ' + n); }
    // the ship: arriving, hovering, shot down; where it can be hit is where it is drawn
    const ship = { x: p.x, y: p.y, n: 6, spawned: 1, next: 9, dx: 0.8, dy: 0.6, end: 0, hp: 900, maxHp: 1600, flash: 0.1, down: 0 };
    for (const t of [2.6, 4]) ok(shot(() => G.machDrops.push({ ...ship, t })).has('ti-ship'), 'ship missing at ' + t);
    ok(shot(() => G.machDrops.push({ ...ship, t: 5, down: 1, downT: 4.5, fx: p.x, fy: p.y, fh: 90 })).has('ti-ship'), 'falling ship missing');
    const d = { ...ship, t: 4 }, s = dropShip(d), q = shipPos(d), drawn = w2sy(s.y, groundZ(s.x, s.y) + s.h * TI25.SHIP_Z + 26), aimed = w2sy(q.y, groundZ(s.x, s.y)); ok(Math.abs(drawn - aimed) < 2, 'ship drawn at ' + drawn + ', hit at ' + aimed);
    ok(shot(() => shipCrash({ ...ship, t: 6, down: 1, downT: 4.5, fx: p.x + 200, fy: p.y, fh: 90 })).has('ti-ship-dead'), 'no wreck after the crash');
    ok(shot(() => G.machRockets.push({ sx: p.x - 150, sy: p.y, tx: p.x + 150, ty: p.y, t: 0.3, flight: 0.9, x: p.x - 50, y: p.y, h: 100 })).has('ti-rocket'), 'rocket missing');
    // a bolt leaves at the muzzle of the drawn gun and joins its real path
    for (const t of ['bailiff', 'assessor', 'lien']) { shot(() => mk(t, 3, 200)); const a = G.aliens[0]; a.ang = Math.PI; for (const b of BULLETS) b.on = false; machBolt(a, a.r, 0, 500, 1, 0, BOLT_COL); const b = BULLETS.find(b => b.on), m = ti25Muzzle(a, 1), z = pl25ShotAbs(b) - groundZ(a.x, a.y);
      ok(Math.abs(z - m.z) < 3, t + ' bolt starts ' + z.toFixed(1) + ' up, muzzle at ' + m.z.toFixed(1)); b.life = b.max - 0.5; const e = pl25ShotAbs(b); b.mz = 0; ok(Math.abs(e - pl25ShotAbs(b)) < 0.01, t + ' bolt never joins its path'); }
    // without the art the old one draws
    PL25.ready = false; ok(!ti25Pick(mk('bailiff', 0)) && !ti25Air(() => true), 'no fallback'); shot(() => mk('assessor', 1)); PL25.ready = true;
    return out;
  });
  assert.deepEqual(r.fails, []); assert.ok(r.files.length && r.files.every(f => /^tithe-(fab|vent)/.test(f)), 'the flat unit sheets are not loaded in 2.5D'); assert.deepEqual(fx.errors, []);
  await fx.browser.close(); console.log('ok: 2.5D Tithe units,', renderer);
};
await Promise.all((process.argv[2] ? [process.argv[2]] : ['canvas2d', 'webgl']).map(run)); process.exit(0);
