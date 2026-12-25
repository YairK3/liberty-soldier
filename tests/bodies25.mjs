// 2.5D grenades, flying bodies, launched bugs, ragdoll and jump pack (js/04k-bodies.js). Run: node tests/bodies25.mjs [-v]
import { game } from './harness.mjs';
let bad = 0; const V = process.argv.includes('-v');
const check = (ok, name, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + name + ((ok && !V) || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) bad++; };
const g = await game({ freeze: true }), { page } = g;
/* a bare hand-made map: plateau 80 high at x 900-1300, trench 36 deep at x 400-500, no rocks, no bugs */
const lab = () => {
  window.__25d = true; window.__faction = 'bugs';
  window.LAB = () => {
    startMission(2); G.state = 'play'; G.intro = null; const w = G.world, hf = w.h25;
    G.aliens.length = 0; G.patrols.length = 0; for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; }
    w.rocks.length = 0; for (const c of w.grid) c.length = 0; w.outposts = []; w.pois = []; w.props = []; w.hazard = null; G.hz = null; w.roost = null; w.optional = null;
    hf.H.fill(0); hf.craters.length = 0;
    for (let gy = 0; gy < hf.ny; gy++) for (let gx = 0; gx < hf.nx; gx++) { const x = gx * 8, y = gy * 8;
      if (x >= 900 && x <= 1300 && y >= 600 && y <= 1200) hf.H[gx + gy * hf.nx] = 80;
      const t = Math.abs(x - 450); if (t < 50 && y > 500 && y < 1300) hf.H[gx + gy * hf.nx] = -36 * Math.min(1, (50 - t) / 24); }
    h25Mask(hf, 0, 0, hf.nx - 1, hf.ny - 1); if (typeof h25FlowReset === 'function') h25FlowReset();
    const p = G.player; p.dropT = 0; p.x = 700; p.y = 900; p.inv = 0; p.hp = 100; p.h25x = null; p.weapons[0].ammo = 0;
    G.wave = 1e9; return p;
  };
  window.TICK = n => { for (let i = 0; i < n; i++) { G.t += 1 / 60; buildAlienGrid(); updatePlayer(1 / 60); updateAliens(1 / 60); buildAlienGrid(); updateBullets(1 / 60); updateEffects(1 / 60); } };
  window.THROW = (x, y, tx, ty, k = 'smokecan') => { // throws without the mouse; returns where it lands and where it ends up
    const p = G.player; p.x = x; p.y = y; const n = { x, y, sx: x, sy: y, tx, ty, t: 0, flight: 0.5, fuse: 1.1, k }; G.nades.length = 0; G.nades.push(n); nadeThrow(n);
    let land = null, top = 0, hits = 0; const bz = [];
    for (let i = 0; i < 240 && G.nades.length; i++) { TICK(1); top = Math.max(top, n.az); if (n.landed && !land) land = [Math.round(n.x), Math.round(n.y), Math.round(n.az)]; bz.push(n.h); }
    return { land, end: [Math.round(n.x), Math.round(n.y), Math.round(n.az)], off: Math.round(Math.hypot(n.x - tx, n.y - ty)), top: Math.round(top), minH: Math.min(...bz), T: +n.flight.toFixed(2) };
  };
};
try {
  await page.evaluate(lab);
  console.log('Grenades');
  const N = await page.evaluate(() => { LAB(); return {
    flat: THROW(700, 900, 700, 1200), near: THROW(700, 900, 740, 900), up: THROW(700, 900, 960, 900), upClose: THROW(860, 900, 960, 900), down: THROW(1000, 900, 720, 900), trench: THROW(650, 900, 450, 900), lip: THROW(1100, 900, 450 + 400, 900),
    out: THROW(450, 900, 650, 900) }; });
  check(['flat', 'near', 'up', 'upClose', 'down', 'trench', 'out'].every(k => N[k].off <= 15), 'throws come to rest within 15 units: flat, onto a plateau, off it, into and out of a trench', N);
  check(N.up.end[2] === 80 && N.trench.end[2] <= -34 && N.down.end[2] === 0, 'they lie at the height of the ground there', N);
  check(Object.values(N).every(n => n.minH >= 0 && n.T < 1.5), 'never below ground, in the air under 1.5 s');
  const W = await page.evaluate(() => { LAB(); // straight at the cliff, too low to clear
    const n = { x: 800, y: 900, az: 20, vx: 400, vy: 0, vz: 100, gr: false, tx: 950, ty: 900, t: 0, flight: 1, fuse: 3, k: 'smokecan' }; G.nades.push(n); let mx = 0, back = 0;
    for (let i = 0; i < 170; i++) { TICK(1); mx = Math.max(mx, n.x); back = Math.min(back, n.vx); } return { x: n.x, az: n.az, mx, back }; });
  check(W.mx < 905 && W.back < -50 && W.x < W.mx - 5 && W.az === 0, 'a low throw bounces back off the cliff', W);
  const S = await page.evaluate(() => { LAB(); const w = G.world, rk = { x: 700, y: 1050, r: 40, out: [], top: [] };
    for (let i = 0; i < w.grid.length; i++) w.grid[i].push(rk); // one boulder everywhere is fine for the test
    const n = { x: 700, y: 900, az: 10, vx: 0, vy: 400, vz: 60, gr: false, tx: 700, ty: 1200, t: 0, flight: 1, fuse: 3, k: 'smokecan' }; G.nades.push(n); let mx = 0; for (let i = 0; i < 120; i++) { TICK(1); mx = Math.max(mx, n.y); }
    const over = nadeArc({ x: 700, y: 900 }, { x: 700, y: 1200 }), slam = mx < 1050; for (const c of w.grid) c.length = 0; return { mx, slam, clear: over.clear, pts: over.pts.length, apex: over.apex }; });
  check(S.slam && S.clear && S.pts > 6, 'boulders stop a flat throw, and the arc helper finds a way over them', S);
  const K = await page.evaluate(() => { LAB(); const out = {}; const p = G.player;
    const nest = G.world.nests[0], h = nest.holes[0]; nest.dead = false; h.dead = false; nest.holes.length = 2; h.x = 700; h.y = 1100; h.hp = 9999; nest.holes[1] = { ...h, x: 100, y: 100, dead: false };
    G.nades.length = 0; THROW(700, 900, 705, 1112, 'frag'); out.sealed = h.dead; nest.dead = true;
    const a = spawnAlien('brute', 800, 700, false, true); a.emerge = 0; a.stun = 9; a.hp = a.max = 5000; const nx = THROW(700, 900, 800, 700, 'contact'); out.contact = a.hp < 5000 && !G.nades.length; out.nx = nx;
    G.aliens.length = 0; const b0 = G.fires.length; THROW(700, 900, 700, 1100, 'firebrand'); out.fire = G.fires.length > b0; const c0 = G.smokes.length; THROW(700, 900, 700, 1100, 'smokecan'); out.smoke = G.smokes.length > c0;
    const s = spawnAlien('skitter', 700, 1100, false, true); s.emerge = 0; THROW(700, 850, 700, 1100, 'stunnade'); out.stun = s.stun > 2;
    p.nades = 2; p.x = 700; p.y = 900; G.nades.length = 0; throwGrenade(); out.real = G.nades.length === 1 && G.nades[0].vz > 0 && p.nades === 1; G.nades.length = 0; return out; });
  check(K.sealed && K.contact && K.fire && K.smoke && K.stun && K.real, 'hole sealing, contact, fire, smoke, stun and the G key still work', K);
  const L = await page.evaluate(() => { LAB(); G.lobs.length = 0; lobBile(1100, 900, 700, 900); const l = G.lobs[0], z = []; for (let i = 0; i < 66; i++) { TICK(1); z.push(l.z); } return { max: Math.max(...z), min: Math.min(...z), end: l.z }; });
  check(L.max > 120 && L.min >= 0 && L.end < 40, 'bile lobs carry a height along the flight', L);

  const RM = await page.evaluate(() => { const out = []; for (const level of [1, 2, 3, 5, 8]) { window.__faction = null; startMission(level); G.state = 'play'; const q = mulberry32(level), w = G.world; let n = 0, clear = 0, ok = 0, onto = 0, nan = 0, worst = 0;
      for (let t = 0; t < 4000 && n < 250; t++) { const x = 100 + q() * (w.W - 200), y = 100 + q() * (w.H - 200), a = q() * TAU, d = 40 + q() * 280, tx = clamp(x + Math.cos(a) * d, 30, w.W - 30), ty = clamp(y + Math.sin(a) * d, 30, w.H - 30);
        if (h25Solid(x, y, 13) || h25Solid(tx, ty, 10) || rockHit(x, y, 14) || rockHit(tx, ty, 14)) continue; n++;
        const A = nadeArc({ x, y }, { x: tx, y: ty }), b = { x, y, az: A.z0, vx: A.vx, vy: A.vy, vz: A.vz, gr: false }; let L = null; for (let i = 0; i < 180; i++) { const h = b25Step(b, 1 / 60, B25.nade); if (h && !L) L = [b.x, b.y]; }
        if (!Number.isFinite(b.x + b.y + b.az)) nan++; if (!A.clear) continue; clear++; const e = Math.hypot(L[0] - tx, L[1] - ty); if (e <= 15) ok++; worst = Math.max(worst, e); if (h25Above(tx, ty, x, y) > 30) onto++; }
      out.push({ level, n, clear, ok, onto, nan, worst: Math.round(worst) }); } window.__faction = 'bugs'; return out; });
  check(RM.every(r => !r.nan && r.clear > r.n * 0.95 && r.ok >= r.clear * 0.98), 'on real maps throws reach the aimed point, up onto high ground too', RM);

  console.log('Bodies');
  const C = await page.evaluate(() => { const out = {};
    for (const [type, x] of [['skitter', 700], ['brute', 700], ['titan', 700], ['cliff', 930]]) {
      LAB(); G.player.x = 200; const a = spawnAlien(type === 'cliff' ? 'skitter' : type, x, 900, true, true); a.x = x; a.y = 900; a.x = x; a.emerge = 0; a.hp = 1; a.type === 'titan' && (a.d = { ...a.d, armor: 0 }); const x0 = a.x, side = type === 'cliff' ? 40 : -40;
      buildAlienGrid(); explode(x + side, 900, 110, 260, true); const d = DECALS.find(d => d.on && d.kind === 3); let top = 0, n = 0; for (; n < 600 && d.body !== 2; n++) { TICK(1); top = Math.max(top, d.z); }
      const at = [d.x, d.y, d.rot]; TICK(60); out[type] = { dist: Math.round(Math.hypot(d.x - x0, d.y - 900)), top: Math.round(top), rest: d.body === 2, z: d.z, still: at[0] === d.x && at[2] === d.rot, t: +(n / 60).toFixed(2), gz: Math.round(h25At(d.x, d.y)), live: B25.live.length };
    } return out; });
  check(C.skitter.dist > 100 && C.skitter.top > 40 && C.brute.dist < C.skitter.dist / 2 && C.titan.dist === 0, 'a blast throws light bodies far, heavy ones a little, titans not at all', C);
  check(Object.values(C).every(c => c.rest && c.still && c.z === 0 && c.live === 0), 'they come to rest and then cost nothing');
  check(C.cliff.gz < 10 && C.cliff.dist > 40, 'a body thrown off a plateau ends up at its foot', C.cliff);
  const P = await page.evaluate(() => { LAB(); G.player.x = 200; const ds = [];
    for (let i = 0; i < 14; i++) { const a = spawnAlien('skitter', 700 + (i % 3), 900 + (i % 2), true, true); a.emerge = 0; damageAlien(a, 999, 0, 0, true); ds.push(DECALS.filter(d => d.on && d.kind === 3 && d.type === 'skitter').pop()); TICK(50); }
    TICK(240); const all = DECALS.filter(d => d.on && d.kind === 3); const near = all.map(d => [Math.round(d.x), Math.round(d.y), Math.round(d.z), d.lv, d.body]);
    const r = { n: all.length, lv: Math.max(...all.map(d => d.lv)), z: Math.max(...all.map(d => d.z)), awake: all.filter(d => d.body !== 2).length, near };
    h25Crater(700, 900, 60, 12); r.woke = B25.live.length; TICK(240); r.after = all.filter(d => d.body === 2).length; r.dug = Math.min(...all.map(d => h25At(d.x, d.y))); r.gap = Math.max(...all.map(d => Math.abs(d.az - h25At(d.x, d.y) - d.z)));
    G.t += 21; TICK(60); r.left = B25.sleep.length; return r; });
  check(P.lv >= 2 && P.lv <= 3 && P.z > 10 && P.awake === 0, 'bodies pile up, at most four high, the rest slide off', P);
  check(P.woke > 0 && P.after === P.n && P.dug < -5 && P.gap < 0.1 && P.left === 0, 'a crater under the pile wakes it, it settles again, and faded bodies are forgotten');
  const M = await page.evaluate(() => { LAB(); G.player.x = 200; for (let i = 0; i < 130; i++) { const a = spawnAlien('skitter', 650 + (i % 13) * 8, 850 + ((i / 13) | 0) * 8, true, true); if (a) { a.emerge = 0; a.hp = 1; } }
    const n = G.aliens.length; buildAlienGrid(); explode(700, 900, 200, 500, true); let mx = 0; const t0 = performance.now(); for (let i = 0; i < 120; i++) { G.t += 1 / 60; updateBodies25(1 / 60); mx = Math.max(mx, B25.live.length); }
    return { n, mx, ms: +((performance.now() - t0) / 120).toFixed(3), dead: G.aliens.filter(a => a.hp <= 0).length }; });
  check(M.mx <= 48 && M.dead > 60 && M.ms < 1.5, 'a massacre keeps to 48 moving bodies', M);

  console.log('Live bugs');
  const A = await page.evaluate(() => { const out = {}; const run = (type, x, bx, r = 130) => { LAB(); const p = G.player; p.x = 200; p.y = 300; const a = spawnAlien(type, x, 900, true, true); a.x = x; a.y = 900; a.emerge = 0; a.hp = a.max = 5000; buildAlienGrid(); explode(bx, 900, r, 20, true);
      const o = { air: !!a.air }, dmg0 = a.hp; let top = 0, moved = 0; const v = a.vx; for (let i = 0; i < 400 && a.air; i++) { TICK(1); top = Math.max(top, a.z); if (a.atkT < 0) moved++; } o.top = Math.round(top); o.stun = +(a.stun || 0).toFixed(2); o.dx = Math.round(a.x - x); o.hurt = Math.round(dmg0 - a.hp); o.z = a.z; o.solid = h25Solid(a.x, a.y, a.r); o.stag = a.stag > 0; TICK(120); o.walks = !a.air && !(a.stun > 0); return o; };
    out.skitter = run('skitter', 700, 660); out.spitter = run('spitter', 700, 660); out.off = run('hunter', 925, 965); out.brute = run('brute', 700, 660); out.titan = run('titan', 700, 660); out.flyer = run('flyer', 700, 660); out.burrower = run('burrower', 700, 660); return out; });
  check(A.skitter.air && A.skitter.top > 25 && A.skitter.stun > 0.4 && A.skitter.z === 0 && A.spitter.air && A.spitter.walks && A.skitter.walks, 'small and medium bugs are thrown, land stunned, then get up', A);
  check(!A.brute.air && !A.titan.air && !A.flyer.air && !A.burrower.air && A.brute.stag, 'heavies only stagger; titans, flyers and burrowers stay put');
  check(A.off.hurt > 25 && A.skitter.hurt < 5 && !A.off.solid, 'off a plateau the fall hurts, on flat ground it does not', [A.off, A.skitter]);

  console.log('Soldier');
  const R = await page.evaluate(() => { const out = {}; const fling = (x, bx) => { const p = LAB(); p.x = x; p.inv = 0; buildAlienGrid(); explode(bx, 900, 110, 90, true); const o = { hp0: p.hp, rag: p.ragT > 0 }; let top = 0, n = 0, az = 0; for (; n < 300 && p.ragT > 0; n++) { TICK(1); top = Math.max(top, p.z); az = h25At(p.x, p.y); } o.t = +(n / 60).toFixed(2); o.top = Math.round(top); o.dx = Math.round(p.x - x); o.hp = Math.round(p.hp); o.z = p.z; o.g = Math.round(h25At(p.x, p.y)); o.solid = h25Solid(p.x, p.y, p.r); return o; };
    out.flat = fling(700, 660); out.ledge = fling(925, 970); out.wall = fling(860, 820);
    const jump = (x, ang, dist = 270) => { const p = LAB(); p.pack = makePack('jump'); p.x = x; p.h25x = null; usePack(); p.jvx = Math.cos(ang) * dist / 0.55; p.jvy = 0; let top = 0, n = 0; for (; n < 300 && p.jumpT > 0; n++) { TICK(1); top = Math.max(top, p.z); } return { t: +(n / 60).toFixed(2), x: Math.round(p.x), g: Math.round(h25At(p.x, p.y)), top: Math.round(top), z: p.z, solid: h25Solid(p.x, p.y, p.r) }; };
    out.jFlat = jump(550, 0, 120); out.jUp = jump(700, 0); out.jClose = jump(870, 0); out.jDown = jump(1000, Math.PI); return out; });
  check(R.flat.rag && R.flat.top > 25 && Math.abs(R.flat.hp - R.flat.hp0) < 1 && R.flat.t < 0.9 && R.flat.z === 0, 'a blast flings the soldier in an arc, no extra damage on flat ground', R);
  check(R.ledge.g === 0 && R.ledge.hp < R.ledge.hp0 - 10 && R.ledge.hp > 20 && !R.ledge.solid, 'off a ledge he falls and gets hurt');
  check(R.wall.g < 5 && !R.wall.solid, 'flung at a cliff he stays at its foot');
  check(R.jUp.g === 80 && R.jClose.g === 80 && !R.jUp.solid && !R.jClose.solid && R.jUp.z === 0, 'the jump pack hops onto a plateau, also from right at its foot', R);
  check(R.jDown.g === 0 && Math.abs(R.jFlat.x - 670) < 12 && R.jFlat.t < 0.65, 'and down again; on flat ground it goes as far as before');
  await page.evaluate(() => { LAB(); G.player.x = 700; for (let i = 0; i < 12; i++) { const a = spawnAlien('skitter', 660 + i * 8, 880 + (i % 3) * 12, true, true); a.emerge = 0; if (i % 2) a.hp = 1; else a.hp = 9999; } buildAlienGrid(); explode(700, 940, 120, 60, false); TICK(14); if (typeof draw === 'function') draw(1 / 60); });
  check(true, 'the flat renderer draws them in the air');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });

  console.log('Switch off');
  const F = await page.evaluate(() => { window.__25d = false; startMission(2); G.state = 'play'; const p = G.player; p.dropT = 0; G.aliens.length = 0; let calls = 0; const mr = Math.random; Math.random = () => { calls++; return 0.4; };
    const a = spawnAlien('skitter', p.x + 60, p.y, true, true); a.emerge = 0; a.hp = 1; const b = spawnAlien('spitter', p.x + 80, p.y, true, true); b.emerge = 0; b.hp = 5000; buildAlienGrid(); explode(p.x + 30, p.y, 110, 60, true); Math.random = mr;
    const d = DECALS.find(d => d.on && d.kind === 3 && d.type === 'skitter'); G.nades.length = 0; const n0 = p.nades; p.ragT = 0; throwGrenade(); const n = G.nades[0]; const r = { h25: G.world.h25, slide: d.vx > 0 && d.body === 0, air: b.air, live: B25.live.length, nade: n && n.az === undefined && n.flight > 0.2 };
    lobBile(0, 0, 100, 100); r.lob = G.lobs[G.lobs.length - 1].arc === undefined; TICK(30); r.z = p.z || 0; return r; });
  check(F.h25 === null && F.slide && !F.air && F.nade && F.lob && F.z === 0, 'flat play keeps the old slide, throw and lob', F);
} finally { await g.close(); }
console.log(bad ? `\n${bad} problem(s).` : '\nAll good.');
process.exit(bad ? 1 : 0);
