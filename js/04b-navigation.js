/* Short ground detours. The caller supplies a known destination, never a player lookup.
   Reuse the flood queue across agents and limit both area and searches per simulation step. */
const NAV_WIDTH = 31, NAV_STEP = 16, NAV_CENTER = (NAV_WIDTH * NAV_WIDTH - 1) / 2;
const NAV = {
  parent: new Int16Array(NAV_WIDTH * NAV_WIDTH), queue: new Int16Array(NAV_WIDTH * NAV_WIDTH),
  solids: [], walls: [], danger: [], budget: 0
};
function navBegin() {
  NAV.budget = 2; F25.n = 0;
  const w = G.world, { solids, walls, danger } = NAV;
  solids.length = walls.length = danger.length = 0;
  for (const q of w.pois || []) solids.push({ x: q.x, y: q.y, r: POI_DEF[q.k].solid });
  for (const q of mxSolid(w)) solids.push({ x: q[0], y: q[1], r: q[2] }); // 06f
  if (w.evac) solids.push({ x: w.evac.x, y: w.evac.y, r: 46 });
  if (w.heart && !w.heart.dead) solids.push(w.heart);
  if (w.roost && !w.roost.dead) solids.push({ x: w.roost.x, y: w.roost.y, r: 30 });
  if (V25.on && w.gen) solids.push({ x: w.gen.x, y: w.gen.y, r: 34 });
  for (const n of w.nests) if (n.fab || n.spire) solids.push(n);
  for (const q of w.outposts || []) {
    if (q.k !== 'fort') { if (!q.dead) solids.push({ x: q.x, y: q.y, r: OUT_DEF[q.k].solid }); continue; }
    for (const s of q.walls || []) walls.push(s);
    if (V25.on) for (const o of q.yard25 || []) solids.push({ x: o.x, y: o.y, r: 15 });
  }
  for (const sh of G.shields) solids.push({ x: sh.x, y: sh.y, r: sh.r, full: true }); // the dome keeps the whole body out
  // Leave actual impacts to the vehicle code. A driver can still ram or be attacked.
  for (const v of G.rovers) if (!v.dead && v.deploy <= 0)
    danger.push({ x: v.x, y: v.y, r: ROVER.half + ROVER.r + 14 });
  for (const v of G.walkers) if (!v.doom && v.deploy <= 0)
    danger.push({ x: v.x, y: v.y, r: WALKER.r + 14 });
  for (const f of G.fires) danger.push(f);
  for (const g of G.gas) danger.push(g);
}

/* solids, emps and danger: navSearch passes only what is near its window */
// `pad` = spare room on top of the body: a planned way keeps 1, so it never grazes a corner the contact check would hold the body on.
function navBlocked(x, y, r, avoid, pad = 0, solids = NAV.solids, emps = EMP.list, danger = NAV.danger) {
  const feet = Math.min(r, ROCK_FEET) + pad; r += pad; // boulders, walls and buildings stop the feet, not the wide body of a titan
  if (x < r || y < r || x > G.world.W - r || y > G.world.H - r) return true;
  if (G.world.h25 && !H25.climb && h25Solid(x, y, r - 3)) return true; // 2.5D cliffs (04j)
  for (const b of rocksAt(x, y)) if (d2(x, y, b.x, b.y) < (b.r * .95 + feet) ** 2) return true;
  for (const b of solids) if (d2(x, y, b.x, b.y) < (b.r + (b.full ? r : feet)) ** 2) return true;
  for (const s of NAV.walls) { // fort walls run along x or y (fortWalls, 06e)
    const dx = x - clamp(x, Math.min(s.x0, s.x1), Math.max(s.x0, s.x1)), dy = y - clamp(y, Math.min(s.y0, s.y1), Math.max(s.y0, s.y1));
    if (dx * dx + dy * dy < (feet + 7) ** 2) return true;
  }
  for (const e of emps) if (e.hp > 0 && empDist2(e, x, y) < (r + (e.d.kind === 'wall' ? e.d.th : e.d.r)) ** 2) return true;
  if (avoid) for (const f of danger) if (d2(x, y, f.x, f.y) < (r + f.r) ** 2) return true;
  return false;
}

// A second contact can push a body back into the first obstacle. Leave an
// already embedded spawn free to escape, and tolerate rounding at tangencies.
function navCheckContact(a, oldX, oldY) {
  if (G.world.h25) H25.climb = h25Over(a); // titans and leaping hunters pass cliffs (04m)
  if (navBlocked(a.x, a.y, a.r, false, -.01) && !navBlocked(oldX, oldY, a.r, false, -.01)) {
    navSlide(a);
    if (navBlocked(a.x, a.y, a.r, false, -.01)) { a.x = oldX; a.y = oldY; }
  }
}
// Buildings and fort walls push a body out sideways, as boulders do. Taking the whole step back instead held anyone who grazed one for good.
function navSlide(a) {
  const feet = Math.min(a.r, ROCK_FEET), out = (x, y, r) => {
    const dx = a.x - x, dy = a.y - y, dd = dx * dx + dy * dy; if (dd >= r * r || dd < 1e-4) return;
    const k = r / Math.sqrt(dd); a.x = x + dx * k; a.y = y + dy * k;
  };
  for (const b of NAV.solids) out(b.x, b.y, b.r + (b.full ? a.r : feet));
  for (const s of NAV.walls) out(clamp(a.x, Math.min(s.x0, s.x1), Math.max(s.x0, s.x1)), clamp(a.y, Math.min(s.y0, s.y1), Math.max(s.y0, s.y1)), feet + 7);
}

function navClear(a, x, y, limit, avoid) {
  const dx = x - a.x, dy = y - a.y, len = Math.hypot(dx, dy) || 1;
  const end = Math.min(len, limit), n = Math.ceil(end / 10);
  for (let i = 1; i <= n; i++) {
    const t = end * i / (len * n);
    if (navBlocked(a.x + dx * t, a.y + dy * t, a.r, avoid, 1)) return false;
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
      if (navBlocked(x, y, a.r, avoid, 1, solids, emps, danger)) continue;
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

/* A fort has one gate, often on the far side and outside the search window: whoever stands on one side of its walls with a goal on
   the other heads for the near end of the gate, then through it; with both outside and the fort between them, round its corners
   (the plain search would walk back into the yard, which is closer to the goal). null = no wall in between. */
const FORT_VIA = { x: 0, y: 0 };
function boxCrossed(x0, y0, x1, y1, h) { // does the line pass through the square of half size h round 0, 0?
  let lo = 0, hi = 1;
  for (const [p, d] of [[x0, x1 - x0], [y0, y1 - y0]]) {
    if (Math.abs(d) < 1e-6) { if (Math.abs(p) >= h) return false; continue; }
    const t0 = (-h - p) / d, t1 = (h - p) / d; lo = Math.max(lo, Math.min(t0, t1)); hi = Math.min(hi, Math.max(t0, t1));
  }
  return lo < hi;
}
// A boulder (or the next fort) can sit on a corner: that one is rounded further out, or left out when there is no room at all.
// Looked up again every second, since a dome or an emplacement can come and go.
function fortCorners(q, r, c) {
  const kept = q.corners || (q.corners = {}), C = kept[r] || (kept[r] = { t: -1, at: [0, 0, 0, 0] }), at = C.at;
  if (C.t >= 0 && G.clock >= C.t && G.clock < C.t + 1) return at;
  C.t = G.clock;
  for (let i = 0; i < 4; i++) {
    const sx = i === 0 || i === 3 ? -1 : 1, sy = i < 2 ? -1 : 1; at[i] = 0;
    for (let o = 0; o <= 120 && !at[i]; o += 20) if (!navBlocked(q.x + sx * (c + o), q.y + sy * (c + o), r, false, 1)) at[i] = c + o;
  }
  return at;
}
function fortRound(a, q, tx, ty) {
  const ax = a.x - q.x, ay = a.y - q.y, gx = tx - q.x, gy = ty - q.y, r = Math.min(a.r, ROCK_FEET), h = q.R + 5 + r * .8, c = q.R + 14 + r;
  if (!boxCrossed(ax, ay, gx, gy, h)) return null;
  const C = fortCorners(q, r, c), X = i => (i === 0 || i === 3 ? -C[i] : C[i]), Y = i => (i < 2 ? -C[i] : C[i]), ends = i => !boxCrossed(X(i), Y(i), gx, gy, h); // corners in turn
  const left = i => C[i] && ends(i) ? Math.hypot(gx - X(i), gy - Y(i)) : 1e6;
  const via = (i, j) => Math.hypot(X(i) - X(j), Y(i) - Y(j)) + left(j);
  let best = -1, cost = 1e9;
  if (a.fortQ !== q) { a.fortQ = q; a.fortI = -1; } // the corner it turned last: not back to that one the moment it is pushed a step off it
  for (let i = 0; i < 4; i++) {
    if (!C[i]) continue;
    const d = Math.hypot(X(i) - ax, Y(i) - ay);
    if (d < 14 && !ends(i)) a.fortI = i;
    if (boxCrossed(ax, ay, X(i), Y(i), h)) continue; // behind the fort
    if (a.fortI === i && d < 60 && !ends(i)) { // turned already: on to the next one, unless it was pushed back so far that the wall hides that one again
      const j = via(i, (i + 1) % 4) < via(i, (i + 3) % 4) ? (i + 1) % 4 : (i + 3) % 4;
      if (d < 14 || C[j] && !boxCrossed(ax, ay, X(j), Y(j), h)) continue;
    }
    const k = d + Math.min(left(i), via(i, (i + 1) % 4), via(i, (i + 3) % 4)) - (X(i) * ay - Y(i) * ax > 0 ? a.side : -a.side) * 8; // a pack splits round both sides
    if (k < cost) { cost = k; best = i; }
  }
  if (best < 0) { // still in the mouth of the gate: step clear of the walls first
    const nx = [0, 1, 0, -1][q.gap], ny = [-1, 0, 1, 0][q.gap];
    if (ax * nx + ay * ny < q.R || Math.abs(ax * ny - ay * nx) > 60) return null;
    FORT_VIA.x = q.x + nx * c; FORT_VIA.y = q.y + ny * c; return FORT_VIA;
  }
  FORT_VIA.x = q.x + X(best); FORT_VIA.y = q.y + Y(best); return FORT_VIA;
}
// Two wide bodies shoulder to shoulder at the gate would hold each other there for good: the one farther from it steps back.
function gateBusy(a, q, nx, ny, along) {
  const s = along < q.R ? 1 : -1, mine = Math.hypot(a.x - q.x - nx * q.R, a.y - q.y - ny * q.R);
  if (mine > 110) return false;
  for (const b of G.aliens) {
    if (b === a || b.hp <= 0 || b.r <= 16 || b.d.fly || b.under || b.colo || d2(a.x, a.y, b.x, b.y) > (a.r + b.r + 10) ** 2) continue;
    if (((b.x - q.x) * nx + (b.y - q.y) * ny < q.R ? 1 : -1) !== s) continue;
    const his = Math.hypot(b.x - q.x - nx * q.R, b.y - q.y - ny * q.R);
    if (his < mine - 1e-3 || Math.abs(his - mine) <= 1e-3 && b.side > a.side) return true;
  }
  return false;
}
function navFort(a, tx, ty) {
  for (const q of G.world.outposts || []) {
    if (q.k !== 'fort' || !q.walls || (Math.abs(a.x - q.x) > q.R + 700 || Math.abs(a.y - q.y) > q.R + 700)) continue;
    const inA = Math.max(Math.abs(a.x - q.x), Math.abs(a.y - q.y)) < q.R, inT = Math.max(Math.abs(tx - q.x), Math.abs(ty - q.y)) < q.R;
    if (inA && inT) continue;
    if (!inA && !inT) { const c = fortRound(a, q, tx, ty); if (c) return c; continue; }
    const nx = [0, 1, 0, -1][q.gap], ny = [-1, 0, 1, 0][q.gap], r = Math.min(a.r, ROCK_FEET), off = r + 12; // the gate's direction from the middle
    const along = (a.x - q.x) * nx + (a.y - q.y) * ny, side = Math.abs((a.x - q.x) * ny - (a.y - q.y) * nx);
    const lane = side < Math.max(6, 37 - r) && Math.abs(along - q.R) < off + 14; // in front of the opening
    if (!lane && a.r > 16 && gateBusy(a, q, nx, ny, along)) { FORT_VIA.x = a.x - nx * (inA ? 40 : -40); FORT_VIA.y = a.y - ny * (inA ? 40 : -40); return FORT_VIA; }
    const d = lane ? (inA ? q.R + off : q.R - off) : (inA ? q.R - off : q.R + off);
    FORT_VIA.x = q.x + nx * d; FORT_VIA.y = q.y + ny * d; return FORT_VIA;
  }
  return null;
}

// Nobody charges, leaps or lunges at the soldier through a fort wall.
function navWalled(a) { return !!navFort(a, G.player.x, G.player.y); }
// Do a fort's walls stand between two places? (also true when the way through its gate happens to be straight)
function fortBetween(x, y, tx, ty) {
  for (const q of G.world.outposts || []) if (q.k === 'fort' && q.walls && Math.abs(x - q.x) < q.R + 700 && Math.abs(y - q.y) < q.R + 700) {
    const i = Math.max(Math.abs(x - q.x), Math.abs(y - q.y)) < q.R, j = Math.max(Math.abs(tx - q.x), Math.abs(ty - q.y)) < q.R;
    if (i !== j || !i && boxCrossed(x - q.x, y - q.y, tx - q.x, ty - q.y, q.R)) return true;
  }
  return false;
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
  const via = navFort(a, tx, ty);
  if (via) { tx = via.x; ty = via.y; sub = via; }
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
