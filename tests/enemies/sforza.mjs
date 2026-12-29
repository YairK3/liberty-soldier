/* Sforzando (js/04o-sforza.js): wind-up, burst, chains and every way to call it off, both views. node tests/enemies/sforza.mjs [only=flat|25d] */
import assert from 'node:assert/strict';
import { game } from '../harness.mjs';
const only = (process.argv[2] || '').split('=')[1], t0 = Date.now();
const setup = () => {
  window.step = (n, fn) => { for (let i = 0; i < n; i++) { G.t += 1 / 60; buildAlienGrid(); updatePlayer(1 / 60); updateAliens(1 / 60); buildAlienGrid(); updateBullets(1 / 60); updateCallins(1 / 60); updateEffects(1 / 60); updateMission(1 / 60); if (fn && fn(i)) return i; } return -1; };
  window.boomS = b => { buildAlienGrid(); sfBurst(b, true); };
  window.fresh = d => { // a clean open spot, one Sforzando that has seen the soldier d to the right
    const P = G.player; G.aliens.length = 0; SPECIALS.sforza.start(); for (const l of [G.puddles, G.fires, G.booms, G.gas]) l.length = 0; G.shields.length = 0; G.patrols = []; G.breachEv = [];
    Object.assign(P, { dead: false, hp: 100, dropT: 0, stam: 1, healT: 0, diveT: 0, proneT: 0, ragT: 0, jumpT: 0, swing: 0, meleeT: 0, inv: 0, vx: 0, vy: 0, z: 0 });
    if (!window.SPOT) { const w = G.world; let best = 1e9; for (let i = 0; i < 4000; i++) { const x = 500 + (i * 137) % (w.W - 1000), y = 500 + (i * 331) % (w.H - 1000); let bad = 0;
      for (let k = 0; k < 24; k++) for (const r of [60, 140, 240, 340]) { const X = x + Math.cos(k / 24 * 6.283) * r, Y = y + Math.sin(k / 24 * 6.283) * r; if (rockHit(X, Y, 14)) bad++; if (w.h25 && Math.abs(h25At(X, Y) - h25At(x, y)) > 8) bad++; }
      if (bad < best) { best = bad; window.SPOT = { x, y }; if (!bad) break; } } }
    P.x = SPOT.x; P.y = SPOT.y; return d ? put('sforza', d, 0) : null; };
  window.put = (t, dx, dy) => { G.maxAliens = 99; const a = spawnAlien(t, G.player.x + dx, G.player.y + dy, true); G.maxAliens = 0; a.emerge = 0; a.spotted = a.los = true; a.losT = 0; return a; };
};
for (const view of ['flat', '25d']) {
  if (only && only !== view) continue;
  const g = await game({ freeze: true, init: "window.__specials='sforza'" }), p = await g.open(view === '25d' ? '?view=25d' : '');
  try {
    await p.evaluate(setup);
    const r = await p.evaluate(() => {
      startMission(5); const o = {}, P = G.player; G.state = 'play'; G.intro = null; G.maxAliens = 0; o.h25 = !!G.world.h25; o.on = specialOn(G.world, 'sforza'); o.other = specialSheets(G.world, true); const no = Object.assign({}, G.world, { faction: 'tithe' }); o.off = specialSheets(no, false);
      // runs in, digs in, swells, bursts
      let a = fresh(230), k0 = G.kills; o.start = +(step(300, () => a.state === 1) / 60).toFixed(2); o.at = Math.round(Math.hypot(a.x - P.x, a.y - P.y)); const x0 = a.x, y0 = a.y; let sw = 0;
      o.wind = +(step(90, () => { sw = Math.max(sw, a.sw); return a.hp <= 0; }) / 60).toFixed(2); o.slid = Math.round(Math.hypot(a.x - x0, a.y - y0)); o.sw = +sw.toFixed(2); o.lost = Math.round(100 - P.hp); o.cause = G.lastHit && (G.lastHit.name || G.lastHit); o.kills = G.kills - k0; o.puddles = G.puddles.length; step(3); o.gone = !G.aliens.includes(a);
      // right on top of the soldier, standing and diving
      const near = dive => { fresh(0); const b = put('sforza', 20, 0); if (dive) P.diveT = 0.4; SPECIALS.sforza; boomS(b); return Math.round(100 - P.hp); }; o.close = near(false); o.dive = near(true);
      // death by it
      fresh(0); P.hp = 5; const ff = G.ffDeaths || 0; boomS(put('sforza', 12, 0)); o.dead = P.dead; o.why = G.lastCause; o.ff = (G.ffDeaths || 0) - ff; P.dead = false;
      // stun calls it off
      a = fresh(80); step(60, () => a.state === 1); step(10); a.stun = 1.5; let st = true; step(80, () => { if (a.state === 1 || a.hp <= 0) st = false; }); o.stun = st && a.hp > 0;
      // shot inside its own pack: a short fizz, then it takes the others with it
      a = fresh(250); const pk = [put('skitter', 285, 10), put('skitter', 260, -30), put('hunter', 225, 25)], b2 = put('sforza', 300, -40); const k1 = G.kills; buildAlienGrid(); damageAlien(a, 999, 300, 0, false, 1); o.held = a.hp > 0; const n1 = step(40, () => a.hp <= 0); o.fuse = +(n1 / 60).toFixed(2); o.pack = pk.filter(q => q.hp > 0).length; o.linkAlive = b2.hp > 0; o.link = +(step(60, () => b2.hp <= 0) / 60).toFixed(2); o.mine = G.kills - k1; o.safe = P.hp;
      // melee: time to get away
      a = fresh(30); P.ang = 0; a.stT = 9; P.meleeT = 0; const m = () => { a.hp = Math.min(a.hp, 5); P.meleeT = 0; mouse.sx = VW / 2 + 200; mouse.sy = VH / 2; P.ang = 0; buildAlienGrid(); meleeAttack(); }; m(); o.hand = +(a.doomMax || 0).toFixed(2);
      // takedown and a stunned death: nothing bursts
      a = fresh(30); a.aggro = a.spotted = false; a.sus = 0; o.td = tryTakedown(a, P); const pn = P.hp; step(40); o.tdQuiet = P.hp === pn && a.hp <= 0;
      a = fresh(30); a.stun = 2; buildAlienGrid(); damageAlien(a, 999, 1, 0, false, 1); step(40); o.limp = P.hp === 100 && a.hp <= 0;
      // on fire: a fire patch instead of puddles
      a = fresh(250); a.burn = 2; buildAlienGrid(); damageAlien(a, 999, 1, 0, false, 1); step(30, () => a.hp <= 0); o.fire = G.fires.length; o.wet = G.puddles.length;
      // others keep clear of a swelling one
      a = fresh(80); step(60, () => a.state === 1); const s = put('skitter', 118, 14); s.d.sp; const d0 = Math.hypot(s.x - a.x, s.y - a.y); s.los = true; let dm = d0; step(24, () => { if (a.hp > 0) dm = Math.hypot(s.x - a.x, s.y - a.y); }); o.shy = [Math.round(d0), Math.round(dm)];
      // a dome stops it
      fresh(0); G.shields.push({ x: P.x, y: P.y, r: 90, life: 20, max: 30 }); boomS(put('sforza', 110, 0)); o.dome = P.hp; G.shields.length = 0;
      // tutorial
      a = fresh(40); G.tut = { i: 0 }; const hp = P.hp; buildAlienGrid(); damageAlien(a, 999, 1, 0, false, 1); o.tut = a.hp <= 0 && P.hp === hp; G.tut = null; P.hp = 100;
      return o;
      function specialSheets(w, on) { const S = window.PAINT_SETS.find(S => S.name === (V25.on ? 'swarm25' : 'bugs')); return S.files(paintBiomeOf(G.world), w).filter(n => /sforza/.test(n)).length; }
    });
    console.log(view, JSON.stringify(r));
    assert.equal(r.h25, view === '25d'); assert.ok(r.on && r.other > 0 && r.off === 0, 'sheets ' + r.other + '/' + r.off);
    assert.ok(r.start > 0.3 && r.at < 115, 'starts at ' + r.at); assert.ok(r.wind >= 0.48 && r.wind < 0.7, 'wind-up ' + r.wind); assert.ok(r.slid < 25 && r.sw > 0.85, 'planted and swollen');
    assert.ok(r.lost > 8 && r.lost < 40 && r.gone && r.kills === 0 && r.puddles > 0, 'burst'); assert.ok(r.close > 15 && r.close <= 45 && r.dive < r.close * 0.6, 'damage'); assert.ok(r.dead && /Sforzando/.test(r.why) && r.ff === 0, 'cause ' + r.why);
    assert.ok(r.stun, 'stun'); assert.ok(r.held && r.fuse > 0.1 && r.fuse < 0.3 && r.pack === 0 && r.linkAlive && r.link > 0.08 && r.link < 0.5 && r.mine >= 5 && r.safe === 100, 'chain');
    assert.equal(r.hand, 0.5); assert.ok(r.td && r.tdQuiet, 'takedown'); assert.ok(r.limp, 'stunned death'); assert.ok(r.fire === 1 && r.wet === 0, 'fire'); assert.ok(r.shy[1] > r.shy[0], 'shy'); assert.equal(r.dome, 100); assert.ok(r.tut, 'tutorial');
    // it is drawn, with its own art, in every state
    const art = await p.evaluate(async () => {
      const P = G.player, L = window.PAINT_SETS.find(S => S.name === (V25.on ? 'swarm25' : 'bugs')).files(paintBiomeOf(G.world), G.world).filter(n => /sforza/.test(n)); L.forEach(n => pimg(n)); const sw = L; for (let t = 0; t < 300 && sw.filter(n => !pimg(n)).length; t++) await new Promise(r => setTimeout(r, 50));
      const o = { sheets: L.length, miss: sw.filter(n => !pimg(n)), ok: 0, corpse: 0 }; const f = V25.on ? sw25Alien : null, a = fresh(120); G.state = 'play';
      const go = n => { for (let i = 0; i < n; i++) { G.cam.x = P.x; G.cam.y = P.y; draw(1 / 60); } };
      const d0 = SPECIALS.sforza.draw, p0 = SPECIALS.sforza.pick25; SPECIALS.sforza.draw = b => { const r = d0(b); if (r) o.ok++; return r; }; SPECIALS.sforza.pick25 = b => { const r = p0(b); if (r) o.ok++; return r; };
      go(2); step(60, () => a.state === 1); for (let i = 0; i < 6; i++) { step(6); go(1); } step(20); go(2); const b = put('sforza', 200, 0); b.burn = 3; b.stun = 1; go(2); b.stun = 0; buildAlienGrid(); damageAlien(b, 999, 200, 0, false, 1); step(3); go(1); step(20); go(3); o.corpse = DECALS.filter(d => d.kind === 3 && d.life > 0 && d.bug === 'sforza' || d.type === 'sforza').length; SPECIALS.sforza.draw = d0; SPECIALS.sforza.pick25 = p0; return o; });
    console.log(view, 'art', JSON.stringify(art)); assert.deepEqual(art.miss, []); assert.ok(art.ok >= 8, 'drawn with its own art');
  } finally { await g.close(); }
}
console.log('Sforzando: ok', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
