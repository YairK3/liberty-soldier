// Ambient life in the 2.5D view (js/07v-life25.js): never touches the game (random stream, aliens, saves), pools stay bounded, animals run from a shot,
// tracks fade, and the top-down view does not run or load any of it.   node tests/life25.mjs [canvas2d|webgl]
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
const open = async q => { const fx = await game({ freeze: true, seed: 47, viewport: { width: 640, height: 400 }, init: () => localStorage.setItem('liberty.guide.seen', '1') }), page = fx.page; await page.goto(fx.url + q); await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 }); return { fx, page }; };
const start = async level => { SAVE.difficulty = 1; SAVE.tutDone = SAVE.diffSet = true; G.wantTut = false; window.__colossus = 'off'; document.getElementById('diffPick')?.remove(); GUIDE.end(); hideScreen(); HUD.reset(); startMission(level); G.started = true; G.state = 'play'; G.intro = null; G.tut = null; AQ.auto = false; await paintLoadAll(paintBiomeOf(G.world), null, 110000); Object.assign(G.player, { x: G.world.start.x, y: G.world.start.y, dropT: 0, climbT: 0, reinforce: 0, hp: 1e9 }); G.aliens.length = 0; G.cam.x = G.player.x; G.cam.y = G.player.y; };
{ // top-down: nothing
  const { fx, page } = await open('?canvas2d&view=top'); await page.evaluate(start, 3);
  const r = await page.evaluate(() => { for (let i = 0; i < 5; i++) { G.t += 0.1; draw(1 / 60); } const n = G.world.scars.length; addScar({ x: 500, y: 500, r: 5, k: 5, rot: 0, t0: 0, c: '#000' }); return { ran: LF25.w !== null || LF25.ok, loaded: Object.keys(PAINT.img).filter(k => k.includes('life-')), scar: G.world.scars.length - n }; });
  assert.deepEqual(r, { ran: false, loaded: [], scar: 1 }); assert.deepEqual(fx.errors, []); await fx.browser.close(); console.log('ok: top-down runs and loads none of it');
}
for (const R of process.argv[2] ? [process.argv[2]] : ['canvas2d', 'webgl']) {
  const { fx, page } = await open('?' + R + '&view=25d');
  for (const lv of [1, 2, 3]) {
    await page.evaluate(start, lv);
    const r = await page.evaluate(() => {
      const L = LF25, p = G.player, out = { fails: [], max: { ground: 0, birds: 0, bits: 0 }, seen: new Set() }, ok = (c, m) => { if (!c) out.fails.push(m); }; G.t += 0.05; draw(1 / 60); ok(L.ok, 'not running: ' + !!pimg('p25/life-bits-' + G.world.pal.deco));
      const count = () => { const a = L.A.filter(c => c.on), b = L.F.filter(c => c.on).length, j = L.J.filter(c => c.on).length, s = L.B.filter(c => c.on).length; for (const c of a) out.seen.add(c.kind); out.max.ground = Math.max(out.max.ground, a.length); out.max.birds = Math.max(out.max.birds, b); out.max.bits = Math.max(out.max.bits, s); ok(a.length + b + j <= 60 && s <= 40, 'too many'); ok(a.every(c => [c.x, c.y, c.z, c.gz, c.a].every(Number.isFinite)), 'an animal went astray'); ok(L.F.every(c => !c.on || [c.x, c.y, c.z, c.a].every(Number.isFinite)), 'a bird went astray'); };
      const calls = { n: 0 }, mr = Math.random, state = JSON.stringify([G.aliens.length, p.x, p.y, G.kills, PARTS.filter(q => q.on).length, G.world.scars.length]); Math.random = () => { calls.n++; return 0.5; };
      for (let i = 0; i < 60 * 90; i++) { G.t += 1 / 60; if (i % 400 === 0) G.cam.x = p.x += 60; life25Update(G.world); if (i % 20 === 0) count(); } Math.random = mr; p.x -= 60 * Math.ceil(5400 / 400); G.cam.x = p.x;
      ok(calls.n === 0, 'Math.random used ' + calls.n + ' times'); ok(state === JSON.stringify([G.aliens.length, p.x, p.y, G.kills, PARTS.filter(q => q.on).length, G.world.scars.length]), 'the game changed');
      ok(out.max.ground > 0 && out.max.birds > 0 && out.max.bits > 0, 'nothing lives here ' + JSON.stringify(out.max));
      // a shot scatters a herd
      L.A.forEach(c => c.on = false); const K = L.SET[L.biome][0]; G.t += 0.01; life25Update(G.world); for (let i = 0; i < 40 && !L.A.some(c => c.on && c.kind === K); i++) life25Herd(G.world, K, true); const c = L.A.find(c => c.on && c.kind === K); ok(c, 'no herd of ' + K);
      if (c) { p.x = c.x + 250; p.y = c.y; p.weapons[p.cur].ammo = 20; G.t += 0.02; life25Update(G.world); p.weapons[p.cur].ammo = 19; G.t += 0.02; life25Update(G.world); ok(c.st === 2 || c.gone, 'did not hear the shot'); const x0 = c.x, y0 = c.y; for (let i = 0; i < 60; i++) { G.t += 1 / 60; life25Update(G.world); } ok(!c.on || c.gone || Math.hypot(c.x - x0, c.y - y0) > 40, 'did not run'); }
      // a print is taken over, drawn, and gone in time; a crater scar is not taken over
      const n = G.world.scars.length; G.cam.x = p.x; G.cam.y = p.y; for (const k of [5, 8, 9]) addScar({ x: p.x, y: p.y, r: 8, k, rot: 1, t0: G.t, c: '#000' }); ok(G.world.scars.length === n, 'prints were baked'); addScar({ x: p.x, y: p.y, r: 30, k: 4, rot: 1, t0: G.t }); ok(G.world.scars.length === n + 1, 'a crater was lost');
      L.lv = { t: 0, vx: 118, vy: 0, x: p.x, y: p.y, yaw: 0, a: 0 }; L.big = { t: 0, life: 5, a: 0, vx: 1, vy: 0, x: p.x, y: p.y }; for (const j of L.J) if (L.biome === 'frost') Object.assign(j, { on: true, x: p.x + 100, y: p.y, z: 120, gz: 0, fa: 1 }); draw(1 / 60); ok(V25Q.n === 0, 'queue left over');
      out.seen = [...out.seen]; return out;
    });
    assert.deepEqual(r.fails, [], 'level ' + lv); console.log('ok:', R, 'level', lv, JSON.stringify(r.max), r.seen.join(' '));
  }
  assert.deepEqual(fx.errors, []); await fx.browser.close();
}
process.exit(0);
