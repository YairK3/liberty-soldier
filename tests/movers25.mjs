// 2.5D movement: routes round cliffs, ramps, vehicles, spawns and pods (js/04m-movers25.js). Run: node tests/movers25.mjs
import { game } from './harness.mjs';
let bad = 0;
const check = (ok, name, info) => { console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!ok) bad++; };
const g = await game({ freeze: true, init: () => { localStorage.setItem('hive_drop_v1', JSON.stringify({ level: 5, best: 9, wins: 8, difficulty: 1, tutDone: true })); } }), { page } = g;
const run = (fn, arg) => page.evaluate(fn, arg);
try {
  await run(() => {
    window.hurtPlayer = () => {}; // the soldier only stands there as bait
    const T = window.T = {};
    T.step = (sec, each) => {
      const dt = 1 / 60;
      for (let t = 0; t < sec; t += dt) {
        if (G.stop > 0) G.stop -= dt; G.t += dt;
        buildAlienGrid(); updatePlayer(dt); updateAliens(dt); buildAlienGrid(); updateBullets(dt); updateCallins(dt); updateEffects(dt);
        if (each && each(t)) return t;
      }
      return -1;
    };
    T.start = (level, on) => { // a bare map: no units, no hazards, the soldier standing free
      window.__25d = on; for (const k in keys) keys[k] = false; mouse.down = false;
      deploy(); G.level = level; startMission(level); G.state = 'play'; G.intro = null; G.tut = null; G.hz = null;
      G.aliens.length = 0; G.colossi = []; G.patrols = []; G.breachEv = [];
      const p = G.player; p.dropT = 0; p.dead = false; p.inv = 0; p.stam = 1; return p;
    };
    T.put = (x, y) => { const p = G.player; p.x = x; p.y = y; p.vx = p.vy = 0; p.h25x = null; p.z = 0; p.diveT = p.proneT = 0; };
    T.bug = (type, x, y) => { const a = spawnAlien(type, x, y, true, true); a.emerge = 0; return a; };
    /* open ground outside plateau c on bearing ang, off its ramps */
    T.outside = (c, ang, d) => ({ x: c.x + Math.cos(ang) * (c.R * 1.1 + d), y: c.y + Math.sin(ang) * (c.R * 1.1 + d) });
    T.edge = (c, ang) => { let r = 0; while (!h25Cliff(c.x + Math.cos(ang) * r, c.y + Math.sin(ang) * r) && r < 500) r += 2; return r; };
    /* a bearing with a sheer drop: cliff, no ramp near, no rocks, free ground on both sides */
    T.drop = (c, away = 90) => { for (let k = 0; k < 72; k++) {
      const a = k / 72 * TAU, r = T.edge(c, a), at = d => [c.x + Math.cos(a) * (r + d), c.y + Math.sin(a) * (r + d)];
      if (r > 400 || G.world.h25.ramps.some(q => d2(...at(0), q.ex, q.ey) < 130 ** 2 || d2(...at(0), q.ox, q.oy) < 130 ** 2)) continue;
      if ([-60, -45, -30, 40, 60, away].every(d => !h25Solid(...at(d), 26) && !rockHit(...at(d), 30)) && h25At(...at(-30)) - h25At(...at(40)) > 30) return { a, r, at, h: h25At(...at(-30)) - h25At(...at(40)) };
    } return null; };
  });

  console.log('Units and cliffs');
  const climb = await run(() => {
    const out = [];
    T.start(5, true);
    for (const c of G.world.h25.cliffs) {
      const D = T.drop(c); if (!D) continue;
      const [px, py] = D.at(-50), top = h25At(px, py);
      for (const type of ['skitter', 'spitter', 'brute', 'charger', 'shear', 'hunter']) {
        T.start(5, true); T.put(px, py); G.player.hp = 100;
        const [bx, by] = D.at(70), a = T.bug(type, bx, by); a.stT = type === 'hunter' ? 0 : a.stT;
        let leapt = false;
        const t = T.step(40, () => { T.put(px, py); if (a.state === 2 && a.z > 20) leapt = true; return a.los && (type === 'spitter' ? true : Math.hypot(a.x - px, a.y - py) < a.r + 24 && h25At(a.x, a.y) > top - 25); });
        out.push({ type, t: +t.toFixed(1), leapt, h: c.h, at: [a.x | 0, a.y | 0, px | 0, py | 0], st: a.state, los: !!a.los, last: [a.lastX | 0, a.lastY | 0], aggro: a.aggro, nav: a.nav && [a.nav.round, a.nav.sub], clr: [h25Clr(a.x, a.y) | 0, h25Clr(px, py) | 0] });
      }
      if (out.length >= 12) break;
    }
    return out;
  });
  const reached = type => climb.filter(r => r.type === type);
  for (const type of ['skitter', 'brute', 'charger', 'shear']) check(reached(type).length > 1 && reached(type).every(r => r.t >= 0), `a ${type} below the cliff reaches a soldier on the plateau`, reached(type));
  check(reached('spitter').every(r => r.t >= 0), 'a spitter finds a line of sight', reached('spitter'));
  check(reached('hunter').every(r => r.t >= 0) && reached('hunter').some(r => r.leapt), 'a hunter leaps up', reached('hunter'));

  const down = await run(() => {
    const out = [];
    T.start(5, true);
    for (const c of G.world.h25.cliffs.slice()) {
      const D = T.drop(c, 130); if (!D) continue;
      const [px, py] = D.at(130);
      for (const type of ['skitter', 'brute', 'hunter']) {
        T.start(5, true); T.put(px, py);
        const [bx, by] = D.at(-55), a = T.bug(type, bx, by);
        const t = T.step(40, () => { T.put(px, py); return Math.hypot(a.x - px, a.y - py) < a.r + 24; });
        out.push({ type, t: +t.toFixed(1), at: [a.x | 0, a.y | 0, px | 0, py | 0], nav: a.nav && a.nav.sub });
      }
      if (out.length >= 6) break;
    }
    return out;
  });
  check(down.length > 2 && down.every(r => r.t >= 0), 'units on a plateau come down again', down);

  const swarm = await run(() => {
    const res = [];
    for (const [level, fac, ci] of [[2, 'tithe', 0], [2, 'tithe', 1], [5, 'bugs', 0], [5, 'bugs', 1], [8, 'tithe', 0], [8, 'tithe', 1]]) {
      T.start(level, true); G.faction = fac;
      const c = G.world.h25.cliffs[ci] || G.world.h25.cliffs[0], q = h25Spot(c.x, c.y, 26); T.put(q.x, q.y); G.maxAliens = 200;
      const kinds = ['skitter', 'skitter', 'hunter', 'spitter', 'brute', 'charger', 'spewer'], A = [];
      for (let i = 0; i < 80; i++) { const a = i * 2.4, s = h25Spot(c.x + Math.cos(a) * (c.R + 60 + i * 4), c.y + Math.sin(a) * (c.R + 60 + i * 4), 28); const b = T.bug(kinds[i % kinds.length], s.x, s.y); if (b) { b.hp = b.max = 1e6; A.push(b); } }
      let inCliff = 0, ms = 0, frames = 0; const old = new Map();
      let stuck = 0, seen = 0, f0 = F25.builds;
      T.step(20, t => {
        T.put(q.x, q.y); frames++;
        if (frames % 240 === 0) for (const a of A) {
          const far = Math.hypot(a.x - q.x, a.y - q.y) > (a.los && { spitter: 520, spewer: 640, bailiff: 620, levy: 760, assessor: 640 }[a.type] || a.r + 45), o = old.get(a);
          if (o && o.far && far && !(a.stun > 0)) { seen++; if (Math.hypot(a.x - o.x, a.y - o.y) < 20) stuck++; }
          old.set(a, { x: a.x, y: a.y, far });
        }
      });
      const inn = A.filter(a => !h25Over(a) && h25Cliff(a.x, a.y)); if (inn.length) { T.step(0.2, () => T.put(q.x, q.y)); inCliff = inn.filter(a => !h25Over(a) && h25Cliff(a.x, a.y)).length; } // a hunter may land on the last frame: only who stays there counts
      const near = A.filter(a => h25At(a.x, a.y) > c.h * 0.6 && Math.hypot(a.x - c.x, a.y - c.y) < c.R * 1.3).length;
      res.push({ level, n: A.length, inCliff, seen, stuck, near, fields: F25.builds - f0, me: h25Cliff(G.player.x, G.player.y) });
    }
    return res;
  });
  console.log('       ' + JSON.stringify(swarm));
  check(swarm.every(r => r.inCliff === 0 && !r.me), 'after 20 s nobody stands inside a cliff', swarm);
  check(swarm.reduce((n, r) => n + r.stuck, 0) <= 0.27 * swarm.reduce((n, r) => n + r.seen, 0), 'few of 80 crowding round one cliff stand still' /* 18% on average over the first four cliffs of missions 2-10, 1-48% on a single one (29 Dec) */, swarm);
  check(swarm.every(r => r.near > 15), 'the swarm gets up the ramps', swarm);

  const wedge = await run(() => { // places where units used to stand for good: [type, level, from, to, 2.5D?]
    const out = [], C = [
      ['titan', 5, 3183, 3116, 2900, 2467, true], ['titan', 5, 3183, 3116, 2900, 2467, false], // a boulder on a fort's corner
      ['titan', 9, 1235, 2064, 590, 2468, true], ['assessor', 8, 1143, 428, 416, 589, true], ['levy', 8, 993, 644, 416, 589, true], // a building on the way round a cliff
      ['hunter', 11, 1003, 1061, 1537, 430, true], ['skitter', 9, 1749, 701, 1093, 1175, false]]; // a leap into a pocket; past a fort
    for (const [type, level, x, y, px, py, d25] of C) {
      T.start(level, d25); T.put(px, py); const a = T.bug(type, x, y); a.hp = a.max = 1e7;
      let t = 0; for (let n = 0; n < 2700 && !t; n++) { G.stop = 0; simulationStep(); G.oobT = 10; G.player.hp = 100; T.put(px, py); for (const n of G.world.nests) n.spawnT = 9; for (const b of G.aliens) if (b !== a) b.hp = 0; a.aggro = a.spotted = true; a.unseen = 0; a.lastX = px; a.lastY = py; if (n > 60 && a.los && d2(a.x, a.y, px, py) < ({ titan: 520, assessor: 640, levy: 760 }[type] || 0) ** 2 || Math.hypot(a.x - px, a.y - py) < a.r + 50) t = n / 60; }
      out.push([type, level, d25, +t.toFixed(1), a.x | 0, a.y | 0]);
    }
    T.start(5, false); const w = G.world, q = w.pois[0], a = T.bug('hunter', 0, 0), r = POI_DEF[q.k].solid + a.r; navBegin(); // brushing past a building
    let x = q.x - 3, y = q.y + r + 0.01; for (let i = 0; i < 20; i++) { a.x = x + 3; a.y = y - 0.1; navCheckContact(a, x, y); x = a.x; y = a.y; }
    return { out, graze: x - q.x };
  });
  check(wedge.out.every(r => r[3]), 'nobody is held for good at fort corners, buildings or in pockets', wedge.out);
  check(wedge.graze > 30, 'a unit that brushes a building slides along it', wedge.graze);

  const small = await run(() => { // small bodies resting against a cliff, walking into it at a slant: they used to be held there for good
    const out = [];
    for (const [lv, x, y, tx, ty] of [[9, 2500.2, 2374, 1, 0], [9, 2276.2, 3481.5, -1, 0], [9, 1253.6, 2915.2, 0.93, 0.37], [9, 875.5, 2534.8, 0.82, -0.57], [6, 2909.1, 1602.6, 0.88, 0.48]]) {
      T.start(lv, true); const b = { x, y, d: {}, r: 7 };
      for (let n = 0; n < 30; n++) { const ox = b.x, oy = b.y; b.x += tx * 1.8; b.y += ty * 1.8; h25Step(b, ox, oy, 7); }
      out.push(Math.round(Math.hypot(b.x - x, b.y - y)));
    }
    return out;
  });
  check(small.every(d => d > 20), 'a small body slides along a cliff it walks into', small);

  const patrol = await run(() => { // no player to chase: suspicious and patrolling units get round too
    const out = [];
    T.start(5, true); T.put(G.world.start.x, G.world.start.y);
    for (const c of G.world.h25.cliffs) for (const how of ['patrol', 'noise', 'rally']) {
      const D = T.drop(c); if (!D) continue;
      const [bx, by] = D.at(60), E = T.outside(c, D.a + Math.PI, 90), to = h25Spot(E.x, E.y, 30);
      if (d2(bx, by, G.player.x, G.player.y) < 700 ** 2 || d2(to.x, to.y, G.player.x, G.player.y) < 700 ** 2) continue;
      G.aliens.length = 0; const a = spawnAlien(out.length % 2 ? 'brute' : 'skitter', bx, by, false); a.emerge = 0;
      const t = T.step(120, () => {
        if (how === 'patrol') { a.patrol = a.patrol || { wx: to.x, wy: to.y, members: [a] }; a.offX = a.offY = 0; }
        else if (how === 'noise') { if (a.inspectT == null || a.inspectT < 1) { a.lastX = to.x; a.lastY = to.y; a.inspectT = 5; } } else a.rally = a.rally || to;
        return Math.hypot(a.x - to.x, a.y - to.y) < 65;
      });
      out.push({ how, type: a.type, t: +t.toFixed(1), at: [a.x | 0, a.y | 0, to.x | 0, to.y | 0] });
    }
    return out;
  });
  check(patrol.length > 2 && patrol.every(r => r.t >= 0), 'patrols, rallies and noise checks go round cliffs', patrol);

  const others = await run(() => {
    T.start(5, true); const c = G.world.h25.cliffs[0], D = T.drop(c), out = {};
    // a charge into the face of a cliff
    for (const type of ['charger', 'brute']) {
      G.aliens.length = 0; T.put(...D.at(-60)); const [x, y] = D.at(90), a = T.bug(type, x, y);
      a.state = 2; a.stT = 1.4; a.ang = D.a + Math.PI; a.chx = -Math.cos(D.a); a.chy = -Math.sin(D.a);
      T.step(1, () => a.stun > 0.5); out[type] = +(a.stun || 0).toFixed(1);
    }
    // titans climb, flyers don't care
    for (const type of ['titan', 'flyer']) {
      G.aliens.length = 0; const [px, py] = D.at(-60), [x, y] = D.at(110), a = T.bug(type, x, y); T.put(px, py); a.stT = 99;
      out[type] = T.step(30, () => { T.put(px, py); return h25At(a.x, a.y) > c.h - 8; }) >= 0;
    }
    return out;
  });
  check(others.charger > 2 && others.brute > 1.5, 'a charging charger or brute crashes into a cliff', others);
  check(others.titan && others.flyer, 'a titan climbs over and a flyer ignores cliffs', others);

  console.log('The soldier');
  const man = await run(() => {
    const p = T.start(5, true), hf = G.world.h25, out = {}, c = hf.cliffs[0], D = T.drop(c);
    const hold = k => { for (const q in keys) keys[q] = false; for (const q of k) keys[q] = true; };
    const toKeys = a => { const k = [], x = Math.cos(a), y = Math.sin(a); if (x > 0.38) k.push('KeyD'); if (x < -0.38) k.push('KeyA'); if (y > 0.38) k.push('KeyS'); if (y < -0.38) k.push('KeyW'); return k; };
    // walking into the edge from above: held; diving over it: down
    let [x, y] = D.at(-40); T.put(x, y); hold(toKeys(D.a)); T.step(1.5); out.walkHeld = h25At(p.x, p.y) > c.h - 12 && !h25Cliff(p.x, p.y);
    T.put(x, y); p.stam = 1; hold(toKeys(D.a)); T.step(0.1); startDive(); let z = 0; T.step(1.6, () => { z = Math.max(z, p.z || 0); if (p.diveT <= 0) hold([]); }); out.dive = { down: h25At(p.x, p.y) < c.h * 0.5, z: Math.round(z), left: Math.round(p.z || 0), free: !h25Cliff(p.x, p.y), h: D.h | 0 };
    // sliding: push diagonally along a face; it should keep moving all the way
    let slow = 0, n = 0, jump = 0;
    for (let k = 0; k < 8; k++) {
      const a0 = k / 8 * TAU, r = T.edge(c, a0); x = c.x + Math.cos(a0) * (r + 34); y = c.y + Math.sin(a0) * (r + 34); if (h25Solid(x, y, 13) || rockHit(x, y, 20)) continue;
      T.put(x, y); hold(toKeys(a0 + Math.PI - 0.7)); let lx = x, ly = y, f = 0;
      T.step(0.9, () => { const m = Math.hypot(p.x - lx, p.y - ly); lx = p.x; ly = p.y; const gx = h25Clr(p.x + 4, p.y) - h25Clr(p.x - 4, p.y), gy = h25Clr(p.x, p.y + 4) - h25Clr(p.x, p.y - 4), gl = Math.hypot(gx, gy) || 1, sx = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), sy = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0), along = Math.abs(sx * gy - sy * gx) / gl / Math.hypot(sx, sy); if (++f > 24 && h25Clr(p.x, p.y) < 14 && along > 0.3) { n++; if (m < 0.5) slow++; if (m > 5) jump++; } });
    }
    out.slide = { n, slow, jump };
    // slopes
    const rp = hf.ramps.map(r => ({ r, k: [toKeys(r.ang), toKeys(r.ang + Math.PI)], off: Math.abs(Math.sin(4 * r.ang)) })).sort((a, b) => a.off - b.off)[0], mx = (rp.r.ox + rp.r.ex) / 2, my = (rp.r.oy + rp.r.ey) / 2;
    const speed = keysN => { T.put(mx, my); hold(keysN); T.step(0.35); return Math.hypot(p.vx, p.vy); };
    out.up = speed(rp.k[0]) / 165; out.down = speed(rp.k[1]) / 165; out.wt = armourWt().spd; hold([]);
    return out;
  });
  check(man.walkHeld, 'the edge stops a walking soldier', man);
  check(man.dive.down && man.dive.free && man.dive.z > man.dive.h * 0.5, 'a dive goes over the edge with height left to fall', man.dive);
  check(man.dive.left === 0, 'and he lands', man.dive);
  check(man.slide.n > 60 && man.slide.slow < man.slide.n * 0.05 && man.slide.jump === 0, 'he slides along cliffs without sticking', man.slide);
  check(man.up < 0.97 * man.wt && man.up > 0.84 * man.wt && man.down > man.wt && man.down < 1.07 * man.wt, 'slower uphill, a little faster downhill', man);

  console.log('Vehicles, pods, spawns');
  const cars = await run(() => {
    const p = T.start(5, true), out = {}, c = G.world.h25.cliffs[0], D = T.drop(c), [x, y] = D.at(120), dir = D.a + Math.PI;
    const k = [], cx = Math.cos(dir), cy = Math.sin(dir); if (cx > 0.38) k.push('KeyD'); if (cx < -0.38) k.push('KeyA'); if (cy > 0.38) k.push('KeyS'); if (cy < -0.38) k.push('KeyW');
    T.put(x, y); const rv = spawnRover(x, y); rv.deploy = 0; rv.a = dir; boardRover(p, rv); rv.vx = cx * 380; rv.vy = cy * 380; for (const q of k) keys[q] = true;
    let inside = 0; T.step(2, () => { if (h25Cliff(rv.x, rv.y)) inside++; }); out.rover = { inside, hp: Math.round(rv.hp), max: rv.maxHp, low: h25At(rv.x, rv.y) < c.h * 0.5 || h25Home(rv.x, rv.y, 0) };
    for (const q in keys) keys[q] = false; exitRover(p, false); G.rovers.length = 0;
    T.put(x, y); const wk = spawnWalker(x, y); wk.deploy = 0; boardWalker(p, wk); for (const q of k) keys[q] = true;
    inside = 0; T.step(3, () => { if (h25Cliff(wk.x, wk.y)) inside++; }); out.walker = { inside, low: h25At(wk.x, wk.y) < c.h * 0.5 };
    for (const q in keys) keys[q] = false; exitWalker(p, false); out.out = !h25Cliff(p.x, p.y);
    return out;
  });
  check(cars.rover.inside === 0 && cars.rover.hp < cars.rover.max, 'a cliff stops and dents the rover', cars.rover);
  check(cars.walker.inside === 0 && cars.walker.low && cars.out, 'a cliff stops the walker', cars);
  const pods = await run(() => {
    const out = { spawns: 0, bad: [], pods: 0 };
    for (const level of [2, 5, 8]) {
      const p = T.start(level, true); G.maxAliens = 900;
      const rim = []; for (const c of G.world.h25.cliffs) for (const q of c.pts) rim.push(q);
      for (const [x, y] of rim) for (const type of ['skitter', 'brute']) { const a = spawnAlien(type, x, y, false, true); if (!a) continue; out.spawns++; if (h25Solid(a.x, a.y, a.r - 0.1) || rockHit(a.x, a.y, 0) || !h25Home(a.x, a.y, 0)) out.bad.push([type, a.x | 0, a.y | 0]); }
      G.aliens.length = 0; T.put(G.world.start.x, G.world.start.y);
      const ids = ['sentry', 'walker', 'rover', 'hmgnest', 'supply', 'shieldpack', 'stormrod', 'shield'].map(id => CALLINS.find(c => c.pod === id || c.id === id)).filter(Boolean);
      for (let i = 0; i < rim.length; i += 5) { const c = ids[(i / 5) % ids.length]; G.pods.push({ kind: c.pod, x: rim[i][0], y: rim[i][1], ang: 0, source: c, fall: 0.01, landed: false, used: false, life: 0 }); }
      G.uses = {}; updatePods(1 / 60);
      for (const o of [...G.pods, ...G.turrets, ...G.walkers, ...G.rovers, ...EMP.list, ...ARS.towers, ...G.shields]) { out.pods++; if (h25Cliff(o.x, o.y) || !h25Home(o.x, o.y, 0)) out.bad.push(['pod', o.x | 0, o.y | 0]); }
      for (const [x, y] of rim) { const q = missionSpot(G.world, x, y, 20); if (h25Solid(q.x, q.y, 19)) out.bad.push(['drop', q.x | 0, q.y | 0]); }
    }
    return out;
  });
  check(pods.bad.length === 0 && pods.spawns > 300 && pods.pods > 40, 'units, pods, gear and reinforcements put on a cliff edge end up on free, reachable ground', pods);
  const start = await run(() => {
    const out = [];
    for (let level = 1; level <= 12; level++) {
      window.__25d = true; startMission(level); const w = G.world, E = w.evac;
      const pts = [w.start, w.extract, ...w.samples, ...w.caches, ...(w.cells || []), w.blackbox, w.post, E && E.con, E && E.pad, ...(E ? E.path : []), ...w.pois.flatMap(q => q.shells || []), ...G.aliens.filter(a => !a.d.fly && !a.d.under && !a.colo && !h25Climbs(a))].filter(Boolean);
      out.push({ level, bad: pts.filter(q => h25Cliff(q.x, q.y) || !h25Home(q.x, q.y, 0)).map(q => [q.type || 'thing', q.x | 0, q.y | 0]) });
    }
    return out;
  });
  check(start.every(r => !r.bad.length), 'a fresh mission has nothing in a cliff on levels 1-12', start.filter(r => r.bad.length));

  console.log('Everyone else');
  const rest = await run(() => {
    const out = {}, inCliff = (e, r) => h25Clr(e.x, e.y) < h25Need(r) - 4;
    { // colonists whose straight way to the pad crosses a plateau
      T.start(2, true); const w = G.world, E = w.evac, c = w.h25.cliffs.find(q => T.drop(q)), D = T.drop(c), [ax, ay] = D.at(70), b = h25Spot(c.x * 2 - ax, c.y * 2 - ay, 12);
      E.path = [{ x: ax, y: ay }, b]; E.pad = { ...E.pad, x: b.x, y: b.y }; E.open = true;
      const C = []; for (let i = 0; i < 4; i++) { const q = newColonist(E); q.x = ax + i * 6; q.y = ay; q.wp = 1; q.st = 'run'; C.push(q); } E.cols = C; T.put(w.start.x, w.start.y);
      let inside = 0; const line = h25LineBlocked(ax, ay, b.x, b.y) || C.some(() => { for (let t = 0; t < 1; t += 0.02) if (h25Cliff(ax + (b.x - ax) * t, ay + (b.y - ay) * t)) return true; });
      const t = T.step(40, () => { for (const q of C) { if (q.st === 'run') evacStep(q, E, 1 / 60, G.player, false); if (q.st === 'run' && inCliff(q, q.r)) inside++; } return C.every(q => Math.hypot(q.x - b.x, q.y - b.y) < 70 || q.st !== 'run'); });
      out.col = { t: +t.toFixed(1), inside, line, d: Math.hypot(b.x - ax, b.y - ay) | 0, st: C.map(q => q.st + ' ' + (q.x | 0) + ' ' + (q.y | 0)), pad: [b.x | 0, b.y | 0] };
    }
    { // a burrower tunnels under the cliff and comes up on free ground
      T.start(5, true); const c = G.world.h25.cliffs.find(q => T.drop(q)), D = T.drop(c), [px, py] = D.at(-34), [bx, by] = D.at(160); T.put(px, py);
      const a = T.bug('burrower', bx, by); a.under = true; let up = 0, bad = 0; const t = T.step(20, () => { T.put(px, py); if (!a.under) { up++; if (inCliff(a, a.r)) bad++; } return up > 90; });
      out.bur = { t: +t.toFixed(1), up, bad };
    }
    { // colossi walk over everything
      const L = {}; for (const [level, kind] of [[5, 'worm'], [8, 'foundry']]) {
        T.start(level, true); const c = G.world.h25.cliffs.find(q => T.drop(q)), D = T.drop(c), [px, py] = D.at(-60), [bx, by] = D.at(330); T.put(px, py);
        const B = spawnColossus(kind, bx, by) || G.colossi[0]; coloWake(B); let near = 1e9;
        for (let i = 0; i < 25 * 60; i++) { T.put(px, py); T.step(1 / 60); updateColossi(1 / 60); for (const a of B.parts) if (!a.under) near = Math.min(near, Math.hypot(a.x - px, a.y - py)); }
        L[kind] = Math.round(near);
      } out.colo = L;
    }
    { // reinforcements called onto a cliff
      const n = {}; for (const level of [5, 8]) {
        T.start(level, true); const c = G.world.h25.cliffs.find(q => T.drop(q)), D = T.drop(c), [x, y] = D.at(0); T.put(...D.at(300));
        startBreach(x, y, 14); for (let i = 0; i < 12 * 60; i++) { T.step(1 / 60); updateBreaches(1 / 60); updateMachines && updateMachines(1 / 60); }
        spawnGroup(x, y, 8, 9); T.step(0.5);
        const A = G.aliens.filter(a => a.hp > 0 && !a.d.fly && !a.under && !h25Climbs(a)); n[level] = [A.length, A.filter(a => h25Clr(a.x, a.y) < h25Need(a.r) - 4 && a.state !== 2).length];
      } out.breach = n;
    }
    { // the rover on a ramp: the hill holds it back
      T.start(5, true); const c = G.world.h25.cliffs[0], q = G.world.h25.ramps.find(q => !rockHit((q.ex + q.ox) / 2, (q.ey + q.oy) / 2, 30)), x = (q.ex + q.ox) / 2, y = (q.ey + q.oy) / 2;
      let g = [h25At(x + 10, y) - h25At(x - 10, y), h25At(x, y + 10) - h25At(x, y - 10)], up = Math.atan2(g[1], g[0]);
      const v = a => { const o = { x, y, a, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200 }; for (let i = 0; i < 15; i++) h25Pull(o, 1 / 60); return Math.hypot(o.vx, o.vy); };
      out.slope = [v(up), v(up + Math.PI)].map(Math.round);
    }
    return out;
  });
  check(rest.col.line && rest.col.t > 0 && !rest.col.inside, 'colonists walk round a plateau to the pad', rest.col);
  check(rest.bur.up > 60 && !rest.bur.bad, 'a burrower passes under the cliff and surfaces on free ground', rest.bur);
  check(Object.values(rest.colo).every(d => d < 260), 'colossi pass over cliffs', rest.colo);
  check(Object.values(rest.breach).every(([n, b]) => n > 3 && !b), 'breaches, drops and groups called onto a cliff come out free', rest.breach);
  check(rest.slope[0] < 195 && rest.slope[1] > 205, 'the rover slows uphill and gains downhill', rest.slope);

  const cost = await run(() => {
    T.start(5, true); h25FlowReset(); let t = performance.now(); h25FlowPrep(); const prep = performance.now() - t;
    const D = new Uint16Array(F25.nx * F25.ny); t = performance.now(); for (let i = 0; i < 100; i++) h25FillField(D, h25GoalCell(G.world.start.x + i * 9, G.world.start.y, i & 1), i & 1); const one = (performance.now() - t) / 100;
    t = performance.now(); for (let i = 0; i < 50; i++) h25Crater(600 + i * 40, 900, 60, 14); const dig = (performance.now() - t) / 50;
    return { cells: F25.nx + 'x' + F25.ny, prepMs: +prep.toFixed(1), fieldMs: +one.toFixed(2), craterMs: +dig.toFixed(2) };
  });
  console.log('       cost ' + JSON.stringify(cost));

  console.log('Switch off');
  const flat = await run(() => {
    T.start(5, false); const p = G.player, a = T.bug('brute', p.x + 400, p.y), b = T.bug('hunter', p.x - 300, p.y + 50); T.step(6);
    return { h25: G.world.h25, marks: [p, a, b].some(o => o.h25x != null || o.lz0 != null || (o.nav && o.nav.sub)), near: Math.hypot(a.x - p.x, a.y - p.y) < 420 };
  });
  check(flat.h25 === null && !flat.marks, 'with the switch off nothing of this runs', flat);
} finally { await g.close(); }
console.log(bad ? `\n${bad} problem(s).` : '\nAll good.');
process.exit(bad ? 1 : 0);
