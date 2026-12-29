// Breaking scenery in 2.5D (js/07u-break25.js). Run: node tests/break25.mjs [-v]
import { game } from './harness.mjs';
let bad = 0; const V = process.argv.includes('-v');
const check = (ok, name, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + name + ((ok && !V) || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) bad++; };
const g = await game({ freeze: true });
const lab = () => {
  window.LAB = async (lv, art) => { SAVE.tutDone = true; window.__faction = 'bugs'; startMission(lv); G.state = 'play'; G.intro = null; G.tut = null; const p = G.player; p.dropT = 0; p.hp = 1e9; G.aliens.length = 0; G.patrols = [];
    if (art) { const t = performance.now(); while (art25Waiting(G.world, 0.05) && performance.now() - t < 90000) await new Promise(r => setTimeout(r, 100)); } return G.world; };
  window.GO = s => { for (let i = 0; i < s * 60; i++) { G.t += 1 / 60; updateEffects(1 / 60); } };
  // a rock with free, level ground on both sides
  window.FREE = (w, a, b, tall) => w.rocks.find(r => !r.mark25 && r.r >= a && r.r < b && r.x > 300 && r.x < w.W - 300 && r.y > 200 && r.y < w.H - 200 && !w.rocks.some(o => o !== r && Math.abs(o.y - r.y) < o.r + 30 && Math.abs(o.x - r.x) < o.r + r.r + 90) && (() => { const z = h25At(r.x, r.y); for (let d = -r.r - 80; d <= r.r + 80; d += 8) if (Math.abs(h25At(r.x + d, r.y) - z) > 3) return false; return !h25Built(r.x, r.y, r.r + 80); })());
  window.LOOKS = (w, r) => { const d = r.r + 50, p = G.player; h25FlowPrep(); const F = H25.FLOW, k = ((r.x / F) | 0) + ((r.y / F) | 0) * F25.nx; for (const b of BULLETS) b.on = false;
    const a = { x: r.x + 4, y: r.y, r: 10 }; pushOut(a, 10); const b = fireBullet(r.x - d, r.y, 0, 800, 1, 1, 2 * d / 800); let n = 0; while (b.on && n++ < 60) updateBullets(1 / 60);
    return { list: w.rocks.includes(r), grid: w.grid.some(c => c.includes(r)), hit: !!rockHit(r.x, r.y, 4), push: Math.hypot(a.x - r.x, a.y - r.y) > 8, los: lineOfSight(r.x - d, r.y, r.x + d, r.y), shot: b.x > r.x + r.r, nav: navBlocked(r.x, r.y, 10, true), flow: !(F25.S[0][k] & 2) && F25.E[0][k] !== 0 }; };
};
try {
  await g.page.close();
  let page = await g.open('?dev&canvas2d&view=25d'); await page.evaluate(lab);
  console.log('Rocks');
  for (const lv of [1, 2, 3]) {
    const R = await page.evaluate(async lv => { const w = await LAB(lv), o = {}; G.player.x = 60; G.player.y = 60;
      const s = FREE(w, 14, 28), m = FREE(w, 46, 60) || FREE(w, 28, 46), big = w.rocks.find(r => !r.mark25 && r.r > 60), mk = w.rocks.find(r => r.mark25); const n = w.rocks.length; o.r = [s && s.r | 0, m && m.r | 0, big && big.r | 0, mk && mk.r | 0];
      if (s) { o.before = LOOKS(w, s); explode(s.x - s.r - 10, s.y, 30, 40, true); GO(0.1); o.rifle = w.rocks.includes(s); explode(s.x - s.r - 5, s.y, 70, 200, true); GO(0.1); w.h25.craters.length = 0; o.after = LOOKS(w, s); }
      if (m) { const hits = []; for (let i = 0; i < 4 && w.rocks.includes(m); i++) { hits.push(m.b25 ? m.b25.st : 0); explode(m.x - m.r - 5, m.y, 70, 200, true); GO(0.1); } o.med = hits; o.medGone = !w.rocks.includes(m); }
      if (big) { for (let i = 0; i < 6; i++) { explode(big.x, big.y + big.r, 130, 500, true); GO(0.1); } o.big = [w.rocks.includes(big), big.b25 && big.b25.st]; }
      if (mk) { for (let i = 0; i < 6; i++) { explode(mk.x, mk.y + mk.r, 130, 500, true); GO(0.1); } o.mark = w.rocks.includes(mk) && !mk.b25; }
      GO(8); const B = w.brk25; o.rest = [B.batch.length, B.falls.length, BRK25.P.filter(p => p.on && p.st < 2).length]; const c = JSON.stringify(w.rocks.map(r => r.r)).length; startMission(lv); o.again = [n, G.world.rocks.length, !G.world.brk25, G.world.rocks.every(r => !r.b25), c > 0]; return o; }, lv);
    if (R.before) { const b = R.before, a = R.after;
      check(b.list && b.grid && b.hit && b.push && !b.los && !b.shot && b.nav && !b.flow, `level ${lv}: a standing rock blocks walking, sight, shots and routes`, R);
      check(R.rifle, `level ${lv}: a small blast leaves it`);
      check(!a.list && !a.grid && !a.hit && !a.push && a.los && a.shot && !a.nav && a.flow, `level ${lv}: a broken one is gone from all of them`, a); } else check(false, 'no small rock with free sides', R.r);
    if (R.med) check(R.med.length >= 2 && R.med.length <= 3 && R.medGone, `level ${lv}: a middling rock cracks first, then breaks`, R.med);
    if (R.big) check(R.big[0] && R.big[1] > 0, `level ${lv}: the largest crack and stay`, R.big);
    if (R.mark !== undefined) check(R.mark, `level ${lv}: a landmark is left alone`);
    check(R.rest.every(v => v === 0), `level ${lv}: everything comes to rest`, R.rest);
    check(R.again[0] === R.again[1] && R.again[2] && R.again[3], `level ${lv}: a restarted mission has its rocks back`, R.again);
  }
  console.log('Trees, fire, crushing');
  const T = await page.evaluate(async () => { const w = await LAB(3), D = t25Deco(w), o = {}; const free = () => D.trees.find(t => brk25High(t) && t.x > 200 && t.y > 200);
    let t = free(); G.player.x = 60; G.player.y = 60; const n = D.trees.length; explode(t.x - 40, t.y, 100, 300, true); GO(0.2); o.fell = [!D.trees.includes(t), w.brk25.falls.length > 0]; GO(4); o.lies = w.brk25.done.some(d => d.kind === 2);
    t = free(); G.fires.push({ x: t.x, y: t.y, r: 60, life: 6, max: 6 }); GO(1); o.burns = !!t.brn; G.fires.length = 0; GO(12); o.stump = !D.trees.includes(t) && w.brk25.done.some(d => d.ch);
    t = free(); G.cam.x = t.x; G.cam.y = t.y; const a = spawnAlien('brute', t.x - 60, t.y, true, true); a.emerge = 0; for (let i = 0; i < 60; i++) { a.x += 2; a.y = t.y; GO(1 / 60); } o.crush = !D.trees.includes(t); o.n = [n, D.trees.length]; return o; });
  check(T.fell.every(Boolean) && T.lies, 'a blast fells a tree, and it stays lying', T); check(T.burns && T.stump, 'fire burns one down to a black stump', T); check(T.crush, 'a brute snaps the one in its way', T);
  const Q = await page.evaluate(async () => { const w = await LAB(2); G.player.x = 60; G.player.y = 60; const t0 = performance.now(); let n = 0; for (let i = 0; i < 60; i++) for (const r of w.rocks.slice(0, 3)) { explode(r.x, r.y, 120, 400, true); n++; GO(1 / 30); } GO(1); return { n, live: BRK25.P.length, falls: w.brk25.falls.length, litter: w.brk25.added, done: w.brk25.done.length, ms: Math.round(performance.now() - t0) }; });
  check(Q.live <= 240 && Q.falls <= 70 && Q.litter <= 900 && Q.done <= 900, 'pools hold under a long bombardment', Q);
  const M = await page.evaluate(async () => { const run = async () => { const w = await LAB(2); let n = 5; const real = Math.random; let calls = 0; Math.random = () => { calls++; n = (n * 16807) % 2147483647; return n / 2147483647; }; const r = w.rocks.find(q => q.r < 40 && !q.mark25); brk25Blast(r.x, r.y, 120, 400, 'c', null); const f = { x: r.x, y: r.y, r: 90, life: 9, max: 9 }; G.fires.push(f); for (let i = 0; i < 60; i++) brk25Tick(1 / 60); G.fires.length = 0; Math.random = real; return calls; }; return await run(); });
  check(M === 0, 'its looks never draw from the game\'s random numbers', M);
  await page.close();
  console.log('Top-down'); page = await g.open('?dev&canvas2d&view=top'); await page.evaluate(lab);
  const top = await page.evaluate(async () => { const w = await LAB(2), n = w.rocks.length; for (const r of w.rocks.slice(0, 20)) explode(r.x, r.y, 120, 400, true); G.fires.push({ x: 500, y: 500, r: 80, life: 3, max: 3 }); GO(1); return [n, w.rocks.length, !w.brk25, w.rocks.every(r => !r.b25)]; });
  check(top[0] === top[1] && top[2] && top[3], 'rocks never break in the top-down view', top);
} catch (e) { bad++; console.log(e); }
await g.close().catch(e => { bad++; console.log(e.message); });
console.log(bad ? bad + ' failed' : 'break25: all good'); process.exit(bad ? 1 : 0);
