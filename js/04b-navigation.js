/* Short ground detours. The caller supplies a known destination, never a player lookup.
   Reuse the flood queue across agents and limit both area and searches per simulation step. */
const NAV_WIDTH = 31, NAV_STEP = 16, NAV_CENTER = (NAV_WIDTH * NAV_WIDTH - 1) / 2;
const NAV = {
  parent: new Int16Array(NAV_WIDTH * NAV_WIDTH), queue: new Int16Array(NAV_WIDTH * NAV_WIDTH),
  solids: [], danger: [], budget: 0
};
function navBegin() {
  NAV.budget = 2; F25.n = 0;
  const w = G.world, solids = NAV.solids, danger = NAV.danger;
  solids.length = danger.length = 0;
  for (const q of w.pois || []) solids.push({ x: q.x, y: q.y, r: POI_DEF[q.k].solid });
  for (const q of mxSolid(w)) solids.push({ x: q[0], y: q[1], r: q[2] }); // 06f
  if (w.evac) solids.push({ x: w.evac.x, y: w.evac.y, r: 46 });
  if (w.heart && !w.heart.dead) solids.push(w.heart);
  for (const sh of G.shields) solids.push(sh);
  // Leave actual impacts to the vehicle code. A driver can still ram or be attacked.
  for (const v of G.rovers) if (!v.dead && v.deploy <= 0)
    danger.push({ x: v.x, y: v.y, r: ROVER.half + ROVER.r + 14 });
  for (const v of G.walkers) if (!v.doom && v.deploy <= 0)
    danger.push({ x: v.x, y: v.y, r: WALKER.r + 14 });
  for (const f of G.fires) danger.push(f);
  for (const g of G.gas) danger.push(g);
}

/* solids, emps and danger: navSearch passes only what is near its window */
function navBlocked(x, y, r, avoid, solids = NAV.solids, emps = EMP.list, danger = NAV.danger) {
  if (x < r || y < r || x > G.world.W - r || y > G.world.H - r) return true;
  if (G.world.h25 && !H25.climb && h25Solid(x, y, r - 3)) return true; // 2.5D cliffs (04j)
  for (const b of rocksAt(x, y)) if (d2(x, y, b.x, b.y) < (b.r * .95 + r) ** 2) return true;
  for (const b of solids) if (d2(x, y, b.x, b.y) < (b.r + r) ** 2) return true;
  for (const e of emps) if (e.hp > 0 && empDist2(e, x, y) < (r + (e.d.kind === 'wall' ? e.d.th : e.d.r)) ** 2) return true;
  if (avoid) for (const f of danger) if (d2(x, y, f.x, f.y) < (r + f.r) ** 2) return true;
  return false;
}

// A second contact can push a body back into the first obstacle. Leave an
// already embedded spawn free to escape, and tolerate rounding at tangencies.
function navCheckContact(a, oldX, oldY) {
  if (G.world.h25) H25.climb = h25Over(a); // titans and leaping hunters pass cliffs (04m)
  if (navBlocked(a.x, a.y, a.r - .01, false) && !navBlocked(oldX, oldY, a.r - .01, false)) {
    a.x = oldX; a.y = oldY;
  }
}

function navClear(a, x, y, limit, avoid) {
  const dx = x - a.x, dy = y - a.y, len = Math.hypot(dx, dy) || 1;
  const end = Math.min(len, limit), n = Math.ceil(end / 10);
  for (let i = 1; i <= n; i++) {
    const t = end * i / (len * n);
    if (navBlocked(a.x + dx * t, a.y + dy * t, a.r + 1, avoid)) return false;
  }
  return true;
}

// Four connected neighbours prevent diagonal corner cuts. Keep the closest reachable
// cell for goals outside the window, then smooth the reverse path while following it.
function navSearch(a, tx, ty, avoid) {
  const { parent, queue } = NAV, w = NAV_WIDTH;
  NAV.budget--;
  parent.fill(-1);
  queue[0] = parent[NAV_CENTER] = NAV_CENTER;
  let best = NAV_CENTER, score = d2(a.x, a.y, tx, ty), tail = 1;
  const side = a.side * w, steps = [side, -side, 1, -1];
  const x0 = a.x - (w >> 1) * NAV_STEP, y0 = a.y - (w >> 1) * NAV_STEP;
  const far = (w >> 1) * NAV_STEP * Math.SQRT2 + a.r + 3, near = o => d2(a.x, a.y, o.x, o.y) < (far + o.r) ** 2; // the window's corner plus the body
  const solids = NAV.solids.filter(near), danger = avoid ? NAV.danger.filter(near) : solids;
  const emps = EMP.list.filter(e => e.hp > 0 && empDist2(e, a.x, a.y) < (far + (e.d.kind === 'wall' ? e.d.th : e.d.r)) ** 2);
  for (let head = 0; head < tail && score > 144; head++) {
    const i = queue[head];
    for (const step of steps) {
      const j = i + step;
      if (parent[j] !== -1 || Math.abs(j % w - i % w) > 1) continue;
      parent[j] = i;
      const x = x0 + j % w * NAV_STEP, y = y0 + Math.floor(j / w) * NAV_STEP;
      if (navBlocked(x, y, a.r + 1, avoid, solids, emps, danger)) continue;
      queue[tail++] = j;
      const cost = d2(x, y, tx, ty);
      if (cost < score) { score = cost; best = j; }
    }
  }
  const path = [];
  for (let j = best; j !== NAV_CENTER; j = parent[j])
    path.push({ x: x0 + j % w * NAV_STEP, y: y0 + Math.floor(j / w) * NAV_STEP });
  return path;
}

function navWaypoint(a, tx, ty, dt, speed) {
  const n = a.nav || (a.nav = { path: [], check: 0, retry: 0 });
  const path = n.path;
  let sub = null; // 2.5D: a cliff in the way: steer for the next point of the way round it instead (04m)
  if (G.world.h25) {
    H25.climb = h25Climbs(a);
    sub = h25Sub(a, n, tx, ty, dt);
    if (sub === HOLD25) return sub;
    if (sub) { tx = sub.x; ty = sub.y; }
  }
  n.retry -= dt;
  n.check -= dt;
  if (n.check <= 0) {
    n.check = .18;
    const waypoint = path.at(-1);
    const x = waypoint ? waypoint.x : tx, y = waypoint ? waypoint.y : ty;
    const stalled = n.x != null && Math.hypot(n.x - x, n.y - y) - Math.hypot(a.x - x, a.y - y) < speed * .025;
    n.x = a.x; n.y = a.y;
    // Do not trap a unit already in fire or prevent it reaching an occupied vehicle.
    const avoid = path.length > 0 || !NAV.danger.some(f => Math.min(d2(a.x, a.y, f.x, f.y), d2(tx, ty, f.x, f.y)) < (f.r + a.r + 4) ** 2);
    const clear = navClear(a, tx, ty, path.length ? 300 : 110, avoid);
    if (clear || d2(tx, ty, n.tx, n.ty) > 100 ** 2) path.length = 0;
    const pressing = a.aggro && tdHeavy(a) && EMP.list.some(e => e.hp > 0 && empDist2(e, a.x, a.y) < (a.r + 115) ** 2);
    if (!pressing && (!clear || stalled) && (!path.length || stalled) && n.retry <= 0) {
      if (!NAV.budget) { n.check = 0; return path.at(-1) || sub; }
      n.tx = tx; n.ty = ty; n.retry = .55;
      n.path = navSearch(a, tx, ty, avoid);
    }
    while (n.path.length > 1) {
      const next = n.path.at(-2);
      if (!navClear(a, next.x, next.y, Infinity, avoid)) break;
      n.path.pop();
    }
  }
  while (n.path.length && d2(a.x, a.y, n.path.at(-1).x, n.path.at(-1).y) < 12 ** 2) n.path.pop();
  return n.path.at(-1) || sub;
}
