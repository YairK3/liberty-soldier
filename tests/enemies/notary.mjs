// Notary, the Tithe's field engineer, and its Writs (js/04o-notary.js, js/07t-notary25.js). node tests/enemies/notary.mjs   (under a minute)
import assert from 'node:assert/strict';
import { game } from '../harness.mjs';
const setup = async q => {
  const g = await game({ freeze: true, init: () => { window.__specials = 'notary'; localStorage.setItem('liberty.guide.seen', '1'); } }), page = await g.open(q);
  await page.evaluate(() => {
    startMission(8); G.state = 'play'; G.intro = null; G.tut = null;
    window.step = (n, f) => { for (let i = 0; i < n; i++) { G.t += 1 / 60; buildAlienGrid(); updatePlayer(1 / 60); updateAliens(1 / 60); buildAlienGrid(); updateBullets(1 / 60); updateCallins(1 / 60); updateEffects(1 / 60); specialsTick(1 / 60); if (f && f(i) === false) return i; } return n; };
    window.field = () => { // the soldier on open flat ground in the middle of nowhere
      const p = G.player, w = G.world; w.rocks.length = 0; if (w.grid) for (const k in w.grid) if (Array.isArray(w.grid[k])) w.grid[k].length = 0; w.h25 = null; w.props.length = 0; G.patrols.length = 0; G.aliens.length = 0; NT.writs.length = 0; BULLETS.forEach(b => b.on = false); G.breachEv = []; G.machDrops.length = 0;
      let bx = 0, by = 0, bs = -1; for (let i = 0; i < 400; i++) { const x = rand(900, w.w - 900 || 3000), y = rand(900, w.h - 900 || 3000); let s = Math.min(d2(x, y, w.start.x, w.start.y), d2(x, y, w.extract.x, w.extract.y)); for (const n of w.nests) s = Math.min(s, d2(x, y, n.x, n.y)); if (s > bs) { bs = s; bx = x; by = y; } }
      Object.assign(p, { x: bx, y: by, vx: 0, vy: 0, dropT: 0, climbT: 0, inv: 0, hp: 100, dead: false, ang: 0, stam: 1, diveT: 0, proneT: 0, jumpT: 0 }); return p; };
    window.put = (t, dx, dy, o) => { const p = G.player, a = spawnAlien(t, p.x + dx, p.y + dy, true, true); a.emerge = 0; a.dropIn = false; a.ang = Math.atan2(-dy, -dx); a.aggro = true; if (t === 'writ') { a.x = a.ax = p.x + dx; a.y = a.ay = p.y + dy; a.home = a.ang; } Object.assign(a, o || {}); specialsTick(0.001); return a; };
  });
  return { g, page };
};
{
  const { g, page } = await setup('?canvas2d');
  const r = await page.evaluate(() => {
    const R = {}, p = field(), live = () => NT.writs.filter(w => w.hp > 0 && !w.off).length; let a, w;
    // plants two and no more, each after 1.6 s of hammering, neither on top of him nor on a pad
    a = put('notary', 420, 0, { plantT: 0 }); let ham = 0, first = 0; step(60 * 30, i => { p.hp = 100; if (a.state === 1) { if (!first) ham++; } if (!first && live()) first = i / 60; });
    R.plant = { n: live(), ham: ham / 60, first, near: Math.min(...NT.writs.map(w => Math.hypot(w.x - p.x, w.y - p.y))), d: Math.hypot(a.x - p.x, a.y - p.y) };
    // they shut down with it, within a second
    damageAlien(a, 9999, 1, 0, false, 2); step(66); R.shut = { n: G.aliens.filter(q => q.type === 'writ' && q.hp > 0).length };
    // four at most, whoever plants them
    field(); for (let i = 0; i < 3; i++) put('notary', 400, -160 + i * 160, { plantT: 0 }); let top = 0; step(60 * 24, () => { p.hp = 100; top = Math.max(top, live()); }); R.most = top;
    // a stun stops the hammering
    field(); a = put('notary', 420, 0, { plantT: 0 }); step(60 * 12, () => a.state !== 1); const was = a.state; a.stun = 1; step(4); R.stun = { was, now: a.state, writs: live(), wait: a.plantT };
    field(); a = put('notary', 420, 0, { plantT: 0 }); step(60 * 12, () => a.state !== 1); damageAlien(a, 60, 300, 0, false, 2); step(4); R.hit = { now: a.state, stag: a.stag };
    // a Writ: warns half a second, two bolts, never moves, dies to bullets, runs out by itself
    field(); w = put('writ', 250, 0, { state: 3, atkT: 0 }); const x0 = w.x; let aim = 0, shots = 0, hp = p.hp, n0 = 0; step(120, () => { if (w.state === 4) aim++; const b = BULLETS.filter(b => b.on && b.from === 1).length; if (b > n0) shots += b - n0; n0 = b; });
    R.writ = { aim: aim / 60, shots, hurt: hp - p.hp, moved: Math.abs(w.x - x0) }; explode(w.x + 20, w.y, 60, 40, true); w.vx = 500; step(10); R.writ.blown = Math.abs(w.x - x0); R.writ.hp = w.hp; R.writ.max = w.max;
    const k0 = G.kills; const b = fireBullet(w.x - 60, w.y, 0, 900, 200, 0, 1); b.pen = 1; step(10); R.writ.shot = w.hp <= 0; R.writ.kill = G.kills - k0;
    field(); w = put('writ', 250, 0, { state: 3, life: 0.2 }); const k1 = G.kills; step(20); R.life = { gone: w.hp <= 0, kills: G.kills - k1 };
    field(); w = put('writ', 250, 0, { state: 3, atkT: 0 }); G.smokes = [{ x: p.x + 120, y: p.y, r: 90, t: 0, life: 20, max: 20 }]; w.los = false; w.losT = 9; step(100); R.blind = p.hp; G.smokes.length = 0;
    // welds a hurt heavy, away from him only
    field(); a = put('notary', 460, 60, { plantT: 99 }); let h = put('assessor', 420, 0); h.stun = 60; h.hp = h.max * 0.4; let h0 = h.hp; let wt = 0; step(60 * 8, () => { p.hp = 100; if (a.state === 3) wt++; }); R.weld = { t: wt / 60, hp: h.hp - h0, state: a.state };
    field(); a = put('notary', 330, 0, { plantT: 99 }); h = put('assessor', 120, 0); h.stun = 60; h.hp = h.max * 0.4; h0 = h.hp; step(120, () => { p.hp = 100; }); R.weldNear = h.hp - h0;
    // the torch: 0.4 s of warning; it backs off from him
    field(); a = put('notary', 45, 0, { plantT: 99, atkT: 0, los: true, losT: 1 }); let wind = 0; step(90, () => { if (a.state === 4 && a.stT > NT.BURN) wind++; return p.hp >= 100; }); R.torch = { wind: wind / 60, hurt: 100 - p.hp }; p.hp = 100; step(120, () => { p.hp = 100; }); R.torch.d = a.x - p.x;
    field(); G.tut = {}; a = put('notary', 300, 0, { plantT: 0 }); for (let i = 0; i < 300; i++) specialsTick(1 / 60); R.tut = a.state; G.tut = null; // nothing in the tutorial
    const mix = []; specialMix(mix); R.mix = mix.map(m => m[0]); return R;
  });
  if (process.argv.includes('-v')) console.log(JSON.stringify(r));
  assert.equal(r.plant.n, 2, 'two Writs per Notary'); assert.ok(Math.abs(r.plant.ham - 1.6) < 0.1, 'hammers ' + r.plant.ham); assert.ok(r.plant.near >= 189, 'not on top of him'); assert.ok(r.plant.d > 200, 'stays back');
  assert.equal(r.shut.n, 0, 'Writs die with their Notary'); assert.ok(r.most >= 3 && r.most <= 4, 'four at most: ' + r.most);
  assert.equal(r.stun.was, 1); assert.ok(r.stun.now === 0 && r.stun.writs === 0 && r.stun.wait > 2, 'a stun stops it'); assert.equal(r.hit.now, 0, 'a hard hit stops it');
  assert.ok(r.writ.aim >= 0.45 && r.writ.shots >= 2 && r.writ.hurt > 0, 'Writ fires ' + JSON.stringify(r.writ)); assert.ok(r.writ.moved < 0.01 && r.writ.blown < 0.01, 'stays planted'); assert.ok(r.writ.hp < r.writ.max && r.writ.shot && r.writ.kill === 1, 'can be shot');
  assert.ok(r.life.gone && r.life.kills === 0, 'runs out'); assert.equal(r.blind, 100, 'no sight, no shots');
  assert.ok(r.weld.t > 2 && r.weld.hp > 20, 'welds ' + JSON.stringify(r.weld)); assert.equal(r.weldNear, 0, 'not next to him');
  assert.ok(r.torch.wind >= 0.35 && r.torch.hurt > 0 && r.torch.d > 100, 'torch ' + JSON.stringify(r.torch)); assert.equal(r.tut, 0); assert.ok(r.mix.includes('notary') && !r.mix.includes('writ'));
  await g.close();
}
for (const q of ['?canvas2d', '?view=25d&canvas2d', '?view=25d&webgl']) { // every pose draws from its own sheets
  const { g, page } = await setup(q);
  const r = await page.evaluate(async () => {
    if (V25.on) await PL25.wait; field(); G.cam.x = G.player.x + 60; G.cam.y = G.player.y;
    const ok = () => V25.on ? pl25Ok('nt-body', 'nt-legs', 'nt-crane', 'nt-dead', 'nt-tum', 'nt-writ', 'nt-writd', 'nt-gun') : ntTop('ntt-body', 'ntt-legs', 'ntt-crane', 'ntt-dead', 'ntt-writ', 'ntt-writd', 'ntt-gun'); for (let i = 0; i < 300 && !ok(); i++) await new Promise(f => setTimeout(f, 50));
    const out = { ok: ok() }, a = put('notary', 100, 0), w = put('writ', 160, 40), h = put('assessor', 160, -60); const see = o => { Object.assign(a, o); draw(1 / 60); };
    see({}); for (const t of [1.5, 1.3, 1.05, 0.2]) see({ state: 1, stT: t, spot: { x: a.x - 28, y: a.y, ang: 3 } }); see({ state: 3, stT: 1, spot: null, job: h, weld: 1 }); see({ state: 4, stT: 0.7, job: null }); see({ stT: 0.2 }); see({ state: 0, stun: 1, burn: 1, flash: 0.1 });
    for (const o of [{ state: 1, stT: 0.7 }, { stT: 0.4 }, { stT: 0.1 }, { state: 3 }, { state: 4, stT: 0.3 }, { state: 6, fireT: 0.08 }]) { Object.assign(w, o); draw(1 / 60); }
    out.own = V25.on ? SPECIALS.notary.pick25(a) === drawNotary25 && SPECIALS.writ.pick25(w) === drawWrit25 : ntDraw(a) && ntDrawWrit(w);
    damageAlien(a, 9999, 1, 0); damageAlien(w, 9999, 1, 0); for (let i = 0; i < 5; i++) { step(12); draw(1 / 60); } return out;
  });
  assert.ok(r.ok, q + ': sheets load'); assert.ok(r.own, q + ': own art'); await g.close(); console.log('ok', q);
}
console.log('Notary: passed');
