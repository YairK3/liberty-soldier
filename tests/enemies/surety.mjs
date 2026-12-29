// Surety, the Tithe's shield bearer (js/04o-surety.js, js/07t-surety25.js). node tests/enemies/surety.mjs   (about half a minute)
import assert from 'node:assert/strict';
import { game } from '../harness.mjs';
const setup = async (q, ground) => {
  const g = await game({ freeze: true, init: () => { window.__specials = 'surety'; localStorage.setItem('liberty.guide.seen', '1'); } }), page = await g.open(q);
  await page.evaluate(() => {
    startMission(4); G.state = 'play'; G.intro = null; G.tut = null;
    window.step = (n, f) => { for (let i = 0; i < n; i++) { G.t += 1 / 60; buildAlienGrid(); updatePlayer(1 / 60); updateAliens(1 / 60); buildAlienGrid(); updateBullets(1 / 60); updateCallins(1 / 60); updateEffects(1 / 60); specialsTick(1 / 60); if (f && f(i) === false) return i; } return n; };
    window.scene = (d, ang = Math.PI) => { // the soldier on open ground, one Surety d ahead of him, facing him
      const p = G.player, w = G.world; w.rocks.length = 0; if (w.grid) for (const k in w.grid) if (Array.isArray(w.grid[k])) w.grid[k].length = 0; w.h25 = null; w.props.length = 0; G.patrols.length = 0; G.aliens.length = 0; BULLETS.forEach(b => b.on = false);
      Object.assign(p, { x: w.start.x, y: w.start.y, vx: 0, vy: 0, dropT: 0, climbT: 0, inv: 0, hp: 100, dead: false, ang: 0, stam: 1, diveT: 0, proneT: 0, jumpT: 0 }); G.breachEv = []; G.machDrops.length = 0;
      const a = spawnAlien('surety', p.x + d, p.y, true); a.emerge = 0; a.dropIn = false; a.ang = a.fa = ang; a.aggro = true; specialsTick(0.016); return a; };
    window.shoot = (x, y, vx, vy, o) => { const b = fireBullet(x, y, Math.atan2(vy, vx), Math.hypot(vx, vy), 20, 0, 1); Object.assign(b, o || {}); return b; };
  });
  return { g, page };
};
{
  const { g, page } = await setup('?canvas2d');
  const sig = await page.evaluate(() => fireBullet.toString().slice(0, 160)); if (process.argv.includes('-v')) console.log(sig);
  const r = await page.evaluate(() => {
    const R = {}, p = G.player; let a = scene(300);
    // shots from the front stop on the slab, for the unit behind it too
    const back = spawnAlien('bailiff', a.x + 45, a.y, false); back.emerge = 0; back.dropIn = false; back.stun = 9; a.stun = 0; specialsTick(0.016);
    let n0 = a.suH; for (let i = 0; i < 6; i++) { shoot(a.x - 90, a.y + (i - 3) * 7, 900, 0, { dmg: 30, pen: 1 }); } step(20);
    R.front = { shield: n0 - a.suH, hp: a.max - a.hp, back: back.max - back.hp };
    n0 = a.suH; shoot(a.x - 90, a.y, 900, 0, { dmg: 100, pen: 4 }); step(12); R.heavy = n0 - a.suH;
    // from behind it dies fast
    a = scene(300); shoot(a.x + 90, a.y, -900, 0, { dmg: 30, pen: 1 }); step(12); R.rear = { hp: a.max - a.hp, sh: a.suMax - a.suH };
    // turns no faster than 1.4 rad/s
    a = scene(200, 0); let last = a.ang, top = 0; step(60, () => { top = Math.max(top, Math.abs(angDiff(last, a.ang)) * 60); last = a.ang; }); R.turn = top;
    // three stages, then it shatters, stands dazed and charges with the baton
    a = scene(260); const st = [suretyStage(a)]; const face = () => { a.fa = a.ang = Math.PI; }; face();
    while (!a.suB) { suretyShieldHit(a, 130, 5, a.x - 20, a.y, 1, 0, false); if (!a.suB && st[st.length - 1] !== suretyStage(a)) st.push(suretyStage(a)); } R.stages = st; R.daze = a.stun; const d0 = Math.abs(a.x - p.x);
    step(80); R.dazedMoved = d0 - Math.abs(a.x - p.x); p.hp = 100; let sw = 0; step(400, () => { if (a.state === 3) sw++; return p.hp >= 100; }); R.baton = { hurt: 100 - p.hp, wind: sw / 60 };
    // the slam: half a second of warning, 20 damage, thrown back
    a = scene(62); p.hp = 100; let w = 0; step(200, () => { if (a.state === 1) w++; return p.hp >= 100; }); R.slam = { wind: w / 60, hurt: 100 - p.hp, push: Math.hypot(p.vx, p.vy) };
    // a stun lowers the shield
    a = scene(300); a.stun = 2; shoot(a.x - 90, a.y, 900, 0, { dmg: 30, pen: 1 }); step(12); R.stun = { up: suretyUp(a), hp: a.max - a.hp };
    // a grenade behind it, fire, an arc go past the shield
    a = scene(400); n0 = a.hp; explode(a.x + 40, a.y, 90, 120, true); step(2); R.nade = { hp: n0 - Math.max(0, a.hp), sh: a.suMax - a.suH };
    a = scene(400); damageAlien(a, 50, 0, 0, true); R.fire = a.max - a.hp;
    // cover behind it
    a = scene(300); const u = spawnAlien('bailiff', a.x + 120, a.y + 60, true); const c = suretyCover(u); R.cover = c && { side: c.x > a.x, far: Math.hypot(c.x - a.x, c.y - a.y) }; a.suB = true; R.noCover = suretyCover(u);
    // nothing in the tutorial, no harm to him from a slab he only touches
    a = scene(300); const q0 = SURETY.drops.length; damageAlien(a, 9999, 1, 0); step(2); R.dead = { gone: !G.aliens.includes(a), drop: SURETY.drops.length - q0 }; return R;
  });
  if (process.argv.includes('-v')) console.log(JSON.stringify(r, null, 1));
  assert.ok(r.front.shield > 5 && r.front.shield < 40, 'rifle shots barely hurt the shield: ' + r.front.shield); assert.equal(r.front.hp, 0); assert.equal(r.front.back, 0, 'the slab covers the unit behind it');
  assert.ok(r.heavy > 80, 'heavy weapons hurt the shield'); assert.ok(r.rear.hp > 30 && r.rear.sh === 0, 'its back is weak');
  assert.ok(r.turn > 1 && r.turn < 1.5, 'turn rate ' + r.turn); assert.deepEqual(r.stages, [0, 1, 2]); assert.ok(r.daze >= 1.4 && r.dazedMoved < 25, 'dazed after the shield breaks');
  assert.ok(r.baton.hurt > 5 && r.baton.wind >= 0.38, 'baton'); assert.ok(r.slam.wind >= 0.45 && r.slam.hurt > 10 && r.slam.push > 300, 'slam ' + JSON.stringify(r.slam));
  assert.ok(!r.stun.up && r.stun.hp > 0, 'a stun lowers the shield'); assert.ok(r.nade.hp > 60 && r.nade.sh === 0, 'a grenade behind it'); assert.ok(r.fire >= 45, 'fire goes past the shield');
  assert.ok(r.cover && r.cover.side && r.cover.far > 25 && r.cover.far < 90, 'cover'); assert.equal(r.noCover, null); assert.ok(r.dead.gone && r.dead.drop === 1, 'dies and drops the shield');
  await g.close();
}
for (const q of ['?canvas2d', '?view=25d&canvas2d', '?view=25d&webgl']) { // every pose draws, from its own sheets
  const { g, page } = await setup(q);
  const r = await page.evaluate(async () => {
    if (V25.on) await PL25.wait; const names = V25.on ? ['su-legs', 'su-body', 'su-shield', 'su-dead', 'su-drop'] : ['sut-legs', 'sut-body', 'sut-shield', 'sut-dead', 'sut-drop'];
    const ok = () => V25.on ? pl25Ok(...names) : SUTOP.ready && names.map(n => pimg('sut/' + n)).every(Boolean); for (let i = 0; i < 300 && !ok(); i++) await new Promise(f => setTimeout(f, 50));
    const a = scene(120), out = { ok: ok(), poses: [] }; G.cam.x = G.player.x + 60; G.cam.y = G.player.y; specialsTick(0.016);
    const set = [['guard', {}], ['heave', { state: 1, stT: 0.1, suL: 1 }], ['shove', { state: 5, stT: 0.05, suL: 0 }], ['guard', { state: 0, stun: 1, suD: 1 }], ['raise', { stun: 0, suB: true, state: 3, stT: 0.2 }], ['strike', { state: 4, stT: 0.1 }], ['baton', { state: 0, atkT: 0 }]];
    for (const [k, o] of set) { Object.assign(a, o); const s = suretyPose(a).body; draw(1 / 60); out.poses.push([k, s]); }
    out.pick = V25.on ? suretyPick(a) === drawSurety25 : surety2D(a); damageAlien(a, 9999, 1, 0); const b = scene(140); damageAlien(b, 9999, 1, 0); step(3); draw(1 / 60); draw(1 / 60); return out;
  });
  assert.ok(r.ok, q + ': sheets load'); for (const [k, s] of r.poses) assert.equal(s, k, q); assert.ok(r.pick, q + ': own art');
  await g.close(); console.log('ok', q);
}
console.log('Surety: passed');
