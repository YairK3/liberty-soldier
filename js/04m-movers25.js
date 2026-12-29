/* 2.5D routing, vehicles, spawns (needs 04j-height.js; everything off while G.world.h25 is null)
   Routes: the map is cut into 24-unit cells, and for two body sizes (class 0: need 12 clear units, class 1: need 20) every cell
   knows which of its 8 neighbours can be walked to (F25.E). A field = walking distance from every cell to one goal; the last ten
   goals are kept, at most one is built per frame, and a goal within 130 units of a kept one (with open ground between) shares it.
     h25Route(a, n, tx, ty)   next point for a unit whose straight way is cut by a cliff (null = go straight), used by navWaypoint (04b)
     h25Path(n, x, y, r, tx, ty, dt)   the same for anything else (the playtest bot)
     h25FlowBuild(x, y, cls)  builds a field into H25.flow (map generation, tests)
   Movement: h25Move (from pushOut), h25SlopeMul / h25Pull (speed on slopes), h25RoverHit (05c-rover).
   Placing: h25Spot(x, y, r) = nearest free, reachable ground; h25Place(e, r) puts a body there; h25Pod for drop pods. */
const F25 = {
  hf: null, nx: 0, ny: 0, need: [12, 20], S: null, E: null, solid: [], walls: [], reach: [null, null], slots: [], gates: 0, n: 0, tick: 0, builds: 0,
  B: [[], [], [], [], [], [], [], []],
  dx: [1, 1, 0, -1, -1, -1, 0, 1], dy: [0, 1, 1, 1, 0, -1, -1, -1], // neighbour k and its opposite k ^ 4
};
const HOLD25 = { x: 0, y: 0 };
/* a shooter across a cliff stands still from here: about as near as it would come on open ground. Not its full range: that far out it isn't even on his screen. */
const HOLD_R = { spitter: 340, spewer: 470, bailiff: 435, levy: 525, assessor: 320 };

/* ---------- walkable cells ---------- */
/* can a body that needs `need` clear units walk straight from a to b? Steps by the distance to the nearest cliff, so open ground is one or two looks. */
function h25Walk(x0, y0, x1, y1, need, all) { // all: the end needs the full room too
  const d = Math.hypot(x1 - x0, y1 - y0); if (d < 1) return true;
  const ux = (x1 - x0) / d, uy = (y1 - y0) / d;
  for (let t = 0; t < d; ) {
    const lim = d - t < need + 12 && !all ? 3 : need - 1.5, c = h25Clr(x0 + ux * t, y0 + uy * t); // the target itself may stand right by a cliff
    if (c < lim) return false;
    t += Math.max(4, c - lim);
  }
  return true;
}
function h25FlowReset() { F25.hf = null; H25.flow = null; F25.reach[0] = F25.reach[1] = null; }
/* changes when something solid of the map itself comes or goes: a blown gate, fort walls set up at mission start, the brood heart */
function h25GatesDown() {
  const w = G.world, g = w.gates, o = w.outposts; let n = w.heart && w.heart.dead ? 1 : 0;
  if (w.arena) n += w.arena.downN * 100000; // a stone or tank of the boss arena went down (06f)
  if (g) for (let i = 0; i < g.length; i++) if (g[i].broken) n += 2;
  if (o) for (let i = 0; i < o.length; i++) if (o[i].walls) n += 1000;
  return n;
}
/* buildings: sites, shelter, heart, fabricators (F25.solid = [x, y, r]) and fort walls ([x0, y0, x1, y1]) */
function h25Solids() {
  const w = G.world, L = F25.solid = [], W = F25.walls = [];
  for (const q of w.pois || []) L.push([q.x, q.y, POI_DEF[q.k].solid]);
  if (w.evac) L.push([w.evac.x, w.evac.y, 46]);
  if (w.heart && !w.heart.dead) L.push([w.heart.x, w.heart.y, w.heart.r]);
  if (w.roost) L.push([w.roost.x, w.roost.y, 30]);
  for (const n of w.nests) if (n.fab) L.push([n.x, n.y, FAB_R]); else if (n.spire) L.push([n.x, n.y, SPIRE_R]);
  for (const o of w.outposts || []) for (const s of o.walls || []) W.push([s.x0, s.y0, s.x1, s.y1]);
}
function h25Built(x, y, pad) {
  for (const s of F25.solid) { const dx = x - s[0], dy = y - s[1], r = s[2] + pad; if (dx < r && dx > -r && dx * dx + dy * dy < r * r) return true; }
  for (const s of F25.walls) if (h25SegDist(x, y, s[0], s[1], s[2], s[3]) < pad + 7) return true;
  return false;
}
function h25FlowPrep() {
  const hf = h25W(), w = G.world, F = H25.FLOW, gates = h25GatesDown();
  if (F25.hf === hf && F25.gates === gates) return;
  h25FlowReset(); F25.hf = hf; F25.gates = gates;
  const nx = F25.nx = Math.ceil(w.W / F), ny = F25.ny = Math.ceil(w.H / F), N = nx * ny;
  if (!F25.S || F25.S[0].length !== N) { F25.S = [new Uint8Array(N), new Uint8Array(N)]; F25.E = [new Uint8Array(N), new Uint8Array(N)]; F25.slots = []; } // S: 1 = in a cliff's reach, 2 = rock; E: a bit per neighbour that can be walked to
  for (const s of F25.slots) s.ok = false;
  h25Solids(); h25FlowCells(0, 0, nx - 1, ny - 1);
}
/* recompute a block of cells; true if a way opened or closed */
function h25FlowCells(gx0, gy0, gx1, gy1) {
  const F = H25.FLOW, { nx, ny, dx, dy } = F25; let ch = false;
  for (let c = 0; c < 2; c++) {
    const S = F25.S[c], E = F25.E[c], need = F25.need[c], rim = c ? 34 : 16, w = G.world;
    for (let gy = Math.max(0, gy0 - 1); gy <= Math.min(ny - 1, gy1 + 1); gy++) for (let gx = Math.max(0, gx0 - 1); gx <= Math.min(nx - 1, gx1 + 1); gx++) {
      const x = (gx + 0.5) * F, y = (gy + 0.5) * F; S[gx + gy * nx] = (h25Clr(x, y) < need || x < rim || y < rim || x > w.W - rim || y > w.H - rim ? 1 : 0) | (rockHit(x, y, c ? 22 : 11) || h25Built(x, y, c ? 24 : 12) ? 2 : 0);
    }
    for (let gy = Math.max(0, gy0 - 1); gy <= Math.min(ny - 1, gy1 + 1); gy++) for (let gx = Math.max(0, gx0 - 1); gx <= Math.min(nx - 1, gx1 + 1); gx++) {
      const k = gx + gy * nx, x = (gx + 0.5) * F, y = (gy + 0.5) * F; let e = 0;
      if (!S[k]) {
        const open = h25Clr(x, y) > need + 36;
        for (let q = 0; q < 8; q++) {
          const mx = gx + dx[q], my = gy + dy[q]; if (mx < 0 || my < 0 || mx >= nx || my >= ny) continue;
          if (S[mx + my * nx]) continue;
          if (q & 1 && ((S[mx + gy * nx] | S[gx + my * nx]) & 2)) continue; // no cutting corners round rocks
          if (open || h25Walk(x, y, x + dx[q] * F, y + dy[q] * F, need)) e |= 1 << q;
        }
      }
      if (E[k] !== e) { E[k] = e; ch = true; }
    }
  }
  return ch;
}
function h25FlowDug(x, y, r) { // a crater made or broke a cliff
  if (F25.hf !== h25W()) return;
  const F = H25.FLOW, p = r + 40;
  if (!h25FlowCells(((x - p) / F) | 0, ((y - p) / F) | 0, ((x + p) / F) | 0, ((y + p) / F) | 0)) return;
  for (const s of F25.slots) s.ok = false;
  F25.reach[0] = F25.reach[1] = null; H25.flow = null;
}

/* ---------- fields ---------- */
/* the cell a goal belongs to: its own, or the nearest open one it can be walked to from */
function h25GoalCell(x, y, cls) {
  const F = H25.FLOW, { nx, ny } = F25, E = F25.E[cls], cx = clamp((x / F) | 0, 0, nx - 1), cy = clamp((y / F) | 0, 0, ny - 1);
  if (E[cx + cy * nx]) return cx + cy * nx;
  let best = -1, bs = 1e9;
  for (let oy = -3; oy <= 3; oy++) for (let ox = -3; ox <= 3; ox++) {
    const gx = cx + ox, gy = cy + oy; if (gx < 0 || gy < 0 || gx >= nx || gy >= ny || !E[gx + gy * nx]) continue;
    const qx = (gx + 0.5) * F, qy = (gy + 0.5) * F, s = Math.hypot(qx - x, qy - y) + (h25LineBlocked(x, y, qx, qy) ? 500 : 0); // the wrong side of a cliff only if there's nothing else
    if (s < bs) { bs = s; best = gx + gy * nx; }
  }
  return best;
}
function h25FillField(D, s0, cls) { // Dijkstra with 8 buckets (straight 5, diagonal 7)
  const E = F25.E[cls], nx = F25.nx, B = F25.B, step = [1, 1 + nx, nx, nx - 1, -1, -1 - nx, -nx, 1 - nx];
  D.fill(65535); F25.builds++; if (s0 < 0) return;
  for (let i = 0; i < 8; i++) B[i].length = 0;
  D[s0] = 0; B[0].push(s0);
  for (let d = 0, idle = 0; idle < 8; d++) {
    const b = B[d & 7]; if (!b.length) { idle++; continue; } idle = 0;
    for (let i = 0; i < b.length; i++) {
      const k = b[i]; if (D[k] !== d) continue;
      const e = E[k];
      for (let q = 0; q < 8; q++) if (e & (1 << q)) { const m = k + step[q], v = d + (q & 1 ? 7 : 5); if (v < D[m]) { D[m] = v; B[v & 7].push(m); } }
    }
    b.length = 0;
  }
}
function h25FlowBuild(tx, ty, cls = 0) {
  h25FlowPrep();
  const fl = { w: G.world, nx: F25.nx, ny: F25.ny, D: new Uint16Array(F25.nx * F25.ny), x: tx, y: ty };
  h25FillField(fl.D, h25GoalCell(tx, ty, cls), cls);
  const S = F25.S[cls], D = fl.D, nx = fl.nx; // cells under a boulder count as reached if you can walk up to it
  for (let pass = 0; pass < 4; pass++) for (let k = nx + 1; k < D.length - nx - 1; k++) if (S[k] === 2 && D[k] === 65535) { const v = Math.min(D[k - 1], D[k + 1], D[k - nx], D[k + nx]); if (v < 65535) D[k] = v + 5; }
  return H25.flow = fl;
}
/* can x, y be walked to from the field last built (or fl)? Counts if a cell next to it can. */
function h25Reach(x, y, fl = H25.flow) { return h25ReachD(fl.D, x, y); }
function h25ReachD(D, x, y) {
  const F = H25.FLOW, { nx, ny } = F25, gx = clamp((x / F) | 0, 0, nx - 1), gy = clamp((y / F) | 0, 0, ny - 1);
  if (D[gx + gy * nx] < 65535) return true;
  for (let q = 0; q < 8; q++) { const mx = gx + F25.dx[q], my = gy + F25.dy[q]; if (mx >= 0 && my >= 0 && mx < nx && my < ny && D[mx + my * nx] < 65535 && !h25LineBlocked(x, y, (mx + 0.5) * F, (my + 0.5) * F)) return true; }
  return false;
}
/* reachable on foot from the drop zone */
function h25Home(x, y, cls) {
  h25FlowPrep();
  if (!F25.reach[cls]) { const D = F25.reach[cls] = new Uint16Array(F25.nx * F25.ny); h25FillField(D, h25GoalCell(G.world.start.x, G.world.start.y, cls), cls); }
  return h25ReachD(F25.reach[cls], x, y);
}
/* a field that leads to (or right next to) this goal; null = none yet, the budget for this frame is spent */
function h25Field(tx, ty, cls) {
  h25FlowPrep();
  const L = F25.slots; let best = null, bd = 130 * 130;
  for (let i = 0; i < L.length; i++) { const s = L[i]; if (!s.ok || s.cls !== cls) continue; const d = d2(tx, ty, s.x, s.y); if (d < bd && h25Walk(tx, ty, s.x, s.y, 4)) { bd = d; best = s; } }
  if (!best) {
    if (F25.n > 0) return null;
    F25.n++;
    if (L.length < 10) L.push(best = { D: new Uint16Array(F25.nx * F25.ny) }); else { best = L[0]; for (const s of L) if (!s.ok || s.used < best.used) { best = s; if (!s.ok) break; } }
    best.ok = true; best.cls = cls; best.x = tx; best.y = ty; h25FillField(best.D, h25GoalCell(tx, ty, cls), cls);
  }
  best.used = ++F25.tick; return best;
}
/* walk down the field from x, y and return the farthest point ahead that can be reached in a straight line; null = no way / already there */
function h25Descend(fl, x, y, need) {
  const F = H25.FLOW, { nx, ny, dx, dy } = F25, D = fl.D;
  let gx = clamp((x / F) | 0, 0, nx - 1), gy = clamp((y / F) | 0, 0, ny - 1), k = gx + gy * nx;
  if (D[k] === 65535) { // standing in a blocked cell: the best open one around
    let bd = 65535, bk = -1;
    for (let R = 2; R <= 4 && bk < 0; R += 2) for (let oy = -R; oy <= R; oy++) for (let ox = -R; ox <= R; ox++) { // farther only in a pocket closed by a boulder
      const mx = gx + ox, my = gy + oy; if (mx < 0 || my < 0 || mx >= nx || my >= ny) continue;
      const v = D[mx + my * nx] + (Math.abs(ox) + Math.abs(oy)) * 5; if (D[mx + my * nx] === 65535 || v >= bd) continue;
      if (h25Walk(x, y, (mx + 0.5) * F, (my + 0.5) * F, need, true)) { bd = v; bk = mx + my * nx; }
    }
    if (bk < 0) return null; k = bk; gx = k % nx; gy = (k / nx) | 0;
  }
  let ox = 0, oy = 0, got = false;
  const E = F25.E[fl.cls];
  for (let i = 0; i < 12 && D[k] > 0; i++) {
    let bq = -1, bd = D[k];
    for (let q = 0; q < 8; q++) if (E[k] & (1 << q)) { const v = D[k + dx[q] + dy[q] * nx]; if (v < bd) { bd = v; bq = q; } }
    if (bq < 0) break;
    k += dx[bq] + dy[bq] * nx; gx += dx[bq]; gy += dy[bq];
    const px = (gx + 0.5) * F, py = (gy + 0.5) * F;
    if (h25Walk(x, y, px, py, need)) { ox = px; oy = py; got = true; } else if (got) break;
    else { ox = px; oy = py; got = true; break; } // hugging a corner: aim for the next cell anyway, sliding does the rest
  }
  return got ? { x: ox, y: oy } : null;
}

/* ---------- who goes where ---------- */
/* units that ignore cliffs: titans and Primes climb them, a leaping hunter sails over */
function h25Climbs(a) { return a.type === 'titan' || !!a.big || !!(a.d && a.d.climb); }
function h25Over(a) { return h25Climbs(a) || (a.type === 'hunter' && a.state === 2); }
function h25Cls(r) { return r > 16 ? 1 : 0; }
/* a hunter can clear a cliff if there is one close ahead and room to land behind it */
const LEAP25 = 165; // 540 for 0.35 s, less the run-up
function h25LeapOk(a, ux, uy) {
  const need = h25Need(a.r);
  if (h25Walk(a.x, a.y, a.x + ux * 105, a.y + uy * 105, need)) return false;
  for (const l of [LEAP25 - 14, LEAP25, LEAP25 + 16]) { const x = a.x + ux * l, y = a.y + uy * l; if (h25Clr(x, y) < need || !freeSpot(x, y, a.r)) return false; }
  return true;
}
function h25LeapGain(a, ux, uy, tx, ty) { // the walk from the far side is shorter: no hopping into a pocket it has to walk back out of
  const fl = h25Field(tx, ty, h25Cls(a.r)); if (!fl) return false;
  const at = l => { const F = H25.FLOW, x = a.x + ux * l, y = a.y + uy * l; return fl.D[clamp((x / F) | 0, 0, F25.nx - 1) + clamp((y / F) | 0, 0, F25.ny - 1) * F25.nx]; };
  return at(LEAP25) < at(0);
}
function h25Lost(a, n, tx, ty) { // 3 s without getting nearer: the short search (04b) is going back and forth in a pocket
  const d = Math.hypot(tx - a.x, ty - a.y);
  if (!(d > n.near - 20) || d2(tx, ty, n.gx, n.gy) > 100 * 100) { n.near = d; n.nearT = G.clock; n.gx = tx; n.gy = ty; }
  return G.clock - n.nearT > 3;
}
function h25RockOn(a, x, y) {
  const n = Math.ceil(Math.hypot(x - a.x, y - a.y) / 20); for (let i = 1; i < n; i++) if (rockHit(lerp(a.x, x, i / n), lerp(a.y, y, i / n), a.r + 2)) return true; return false;
}
function h25Hold(a) { HOLD25.x = a.x; HOLD25.y = a.y; return HOLD25; }
/* a = a unit (or colonist) on its way to tx, ty; n = its a.nav. Returns the next point, HOLD25 = stay here, or null = walk straight */
function h25Route(a, n, tx, ty) {
  const was = n.round; n.round = false;
  if (h25Climbs(a)) return null;
  const need = h25Need(a.r);
  if (h25Walk(a.x, a.y, tx, ty, need) && !((h25Lost(a, n, tx, ty) || was) && h25RockOn(a, tx, ty))) return null; // boulders on the straight way: keep to the way round, or it dithers between the two
  const dx = tx - a.x, dy = ty - a.y, d = Math.hypot(dx, dy) || 1;
  if (a.d) {
    if (!a.aggro && !a.patrol && !a.rally && !a.prey && !a.lure && !(a.inspectT > 0)) { a.wx = a.x; a.wy = a.y; return h25Hold(a); } // idle wandering: just pick another spot
    if (!a.aggro && d < 70 && h25Clr(tx, ty) < need) return h25Hold(a); // a place in the squad that lies in the cliff
    if (a.aggro) {
      const reach = a.d.sp ? a.d.reach || 0 : HOLD_R[a.type] || 0; // d.reach: special types (04n-specials)
      if (reach && a.los && d < reach && !tactTo(a, tx, ty)) return h25Hold(a); // near enough to shoot from here: no climbing (unless its squad sends it somewhere)
      if (a.type === 'hunter' && !a.state && a.stT <= 0 && h25LeapOk(a, dx / d, dy / d) && h25LeapGain(a, dx / d, dy / d, tx, ty)) {
        a.state = 1; a.stT = 0.4; a.chx = dx / d; a.chy = dy / d; AU.play('growl', 0, a.x, a.y); return h25Hold(a);
      }
    }
  }
  const cls = h25Cls(a.r), fl = h25Field(tx, ty, cls);
  if (!fl) { n.round = !!n.sub; return n.sub || null; } // next frame
  const q = h25Descend(fl, a.x, a.y, need);
  if (!q) return !a.d || a.aggro ? null : h25Hold(a);
  n.round = true; return q; // round: walking round a cliff (no charges, no giving up the hunt)
}
function h25Sub(a, n, tx, ty, dt) { // from navWaypoint: refreshes the route every 0.2 s
  n.fT = (n.fT || 0) - dt;
  if (n.fT <= 0) { n.fT = 0.2; n.sub = h25Route(a, n, tx, ty); if (!n.sub) n.round = false; }
  if (!n.sub) return null;
  if (n.sub === HOLD25) return h25Hold(a);
  if (d2(a.x, a.y, n.sub.x, n.sub.y) < 16 * 16) n.fT = 0;
  return n.sub;
}
const PATH25 = { x: 0, y: 0, r: 0 };
function h25Path(n, x, y, r, tx, ty, dt) { PATH25.x = x; PATH25.y = y; PATH25.r = r; return h25Sub(PATH25, n, tx, ty, dt); }
/* colonists (06c) only ask for a route when something is in the way */
function h25Cut(c, x, y) { return h25Round(c) || !h25Walk(c.x, c.y, x, y, h25Need(c.r)); }
function h25Round(a) { return !!(a.nav && a.nav.round); }

/* ---------- movement ---------- */
/* cliffs are walls; from pushOut for everything that walks or drives. e.h25x/y = where it stood last. */
function h25Move(e, r) {
  const p = G.player;
  if (e === p) {
    if (p.dropT > 0) { p.h25x = null; return; } // still in the air in its pod: landing on a cliff is corrected by COMBAT.descend
    if (h25Edge(p, r)) { p.h25x = p.x; p.h25y = p.y; return; }
  } else if (e.d) {
    if (h25Over(e)) { if (e.type === 'hunter') h25LeapZ(e); e.h25x = e.x; e.h25y = e.y; return; }
    if (e.lz0 != null) { e.lz0 = null; e.z = 0; h25Free(e, r); e.h25x = null; } // down after a leap
    if (e.d.under) e.h25x = null;
  }
  if (e.h25x != null && d2(e.x, e.y, e.h25x, e.h25y) < 40 * 40) h25Step(e, e.h25x, e.h25y, r); else h25Free(e, r);
  e.h25x = e.x; e.h25y = e.y;
}
/* the soldier dives (or falls) off an edge: the cliff lets him through towards lower ground, p.z = height above the ground below */
function h25Edge(p, r) {
  const air = p.diveT > 0 || (p.z || 0) > 2, ox = p.h25x;
  if (!air || ox == null || d2(p.x, p.y, ox, p.h25y) > 40 * 40) {
    if (p.over25) { p.over25 = false; if (h25Solid(p.x, p.y, r)) { h25Free(p, r, p.top25); return true; } }
    return false;
  }
  const from = h25At(ox, p.h25y), to = h25At(p.x, p.y), abs = from + (p.z || 0);
  if (!p.over25 && h25Solid(p.x, p.y, r)) { // at a cliff: is it a drop?
    const l = Math.hypot(p.x - ox, p.y - p.h25y) || 1, ux = (p.x - ox) / l, uy = (p.y - p.h25y) / l;
    for (let s = 12; s <= 44 && !p.over25; s += 8) if (h25At(p.x + ux * s, p.y + uy * s) < abs - 14) { p.over25 = true; p.top25 = abs; p.vz = 0; }
  }
  if (!p.over25) { if (p.z > 0) p.z = Math.max(0, abs - to); return false; }
  if (to > abs + 6) { p.over25 = false; return false; } // rising ground: a wall after all
  p.z = Math.max(0, abs - to); return true;
}
/* the fall after a dive off an edge (ragdolls and jumps have their own flight in 04k); from updatePlayer while p.z > 0 */
function h25Fall(p, dt) {
  p.vz = (p.vz || 0) - B25.g * dt; p.z += p.vz * dt; if (p.z > 0) return;
  p.z = p.vz = 0; const drop = (p.top25 || 0) - h25At(p.x, p.y);
  for (let i = 0; i < 8; i++) { const q = part(p.x, p.y, rand(-90, 90), rand(-90, 90), 0.9, 8, 'rgba(150,130,110,.4)', 0.92, 14); q.kind = 3; }
  AU.play('jumpland');
  if (drop > B25.fallMan) hurtPlayer(Math.min(45, (drop - B25.fallMan) * 0.5), false, null, null, 'a long fall');
  if (p.diveT <= 0) pushOut(p, p.r, 380); // off the foot of the cliff
}
function h25LeapZ(a) { // a leaping hunter flies an arc from ledge to ledge
  if (a.lz0 == null) { a.lz0 = h25At(a.x, a.y); a.lz1 = h25At(a.x + a.chx * LEAP25, a.y + a.chy * LEAP25); if (a.lz1 > a.lz0 + 110) a.lz1 = a.lz0; }
  const f = clamp(1 - a.stT / 0.35, 0, 1);
  a.z = Math.max(0, lerp(a.lz0, a.lz1, Math.min(1, f * 1.6)) + 120 * f * (1 - f) - h25At(a.x, a.y));
}
/* slope along a direction (rise per unit); 0 on a cliff */
function h25Slope(x, y, ux, uy) { return h25Clr(x, y) < 6 ? 0 : clamp((h25At(x + ux * 8, y + uy * 8) - h25At(x - ux * 8, y - uy * 8)) / 16, -1, 1); }
/* walking speed on slopes: up to 15% slower uphill, 6% faster downhill */
function h25SlopeMul(x, y, mx, my) {
  const l = Math.hypot(mx, my); if (l < 0.1) return 1;
  const s = h25Slope(x, y, mx / l, my / l); return s > 0 ? 1 - Math.min(0.15, s * 0.28) : 1 + Math.min(0.06, -s * 0.12);
}
function h25BugMul(a) { return h25Climbs(a) && h25Clr(a.x, a.y) < 14 ? a.d.climb ? 0.55 : 0.35 : 1; } // hauling itself up (or down) a cliff
/* slopes pull a rover downhill */
function h25Pull(c, dt) {
  if (h25Clr(c.x, c.y) < 8) return;
  const gx = (h25At(c.x + 10, c.y) - h25At(c.x - 10, c.y)) / 20, gy = (h25At(c.x, c.y + 10) - h25At(c.x, c.y - 10)) / 20;
  const ca = Math.cos(c.a), sa = Math.sin(c.a), al = clamp(gx * ca + gy * sa, -0.8, 0.8); // the tyres hold it sideways
  if (Math.abs(al) < 0.05 || Math.hypot(c.vx, c.vy) < 20) return; // parked: the brake holds
  c.vx -= ca * al * 230 * dt; c.vy -= sa * al * 230 * dt;
}
/* one end of a rover against a cliff: pushes it out along HIT25.nx/ny and returns the impact speed (like the rocks in roverCollide) */
const HIT25 = { nx: 0, ny: 0 };
function h25RoverHit(c, cx, cy) {
  const need = h25Need(roverK(c).r), k = h25Clr(cx, cy); if (k >= need) return 0;
  let gx = h25Clr(cx + 5, cy) - h25Clr(cx - 5, cy), gy = h25Clr(cx, cy + 5) - h25Clr(cx, cy - 5), l = Math.hypot(gx, gy);
  if (l < 0.05) { gx = c.x - cx; gy = c.y - cy; l = Math.hypot(gx, gy) || 1; }
  gx /= l; gy /= l; c.x += gx * (need - k); c.y += gy * (need - k);
  const vn = c.vx * gx + c.vy * gy; if (vn >= 0) return 0;
  HIT25.nx = gx; HIT25.ny = gy; c.vx = (c.vx - vn * gx * 1.35) * 0.8; c.vy = (c.vy - vn * gy * 1.35) * 0.8;
  return -vn;
}

/* ---------- placing things ---------- */
/* nearest spot to x, y with room for radius r: off the cliffs, clear of rocks and reachable on foot from the drop zone */
function h25Spot(x, y, r = 14) {
  const w = G.world; if (!w.h25) return { x, y };
  const need = h25Need(r), cls = h25Cls(r), m = r + 4;
  x = clamp(x, m, w.W - m); y = clamp(y, m, w.H - m);
  const ok = (qx, qy) => qx >= m && qy >= m && qx <= w.W - m && qy <= w.H - m && h25Clr(qx, qy) >= need && !rockHit(qx, qy, r) && h25Home(qx, qy, cls);
  if (ok(x, y)) return { x, y };
  for (let d = 8; d <= 480; d += 8) for (let k = 0, n = Math.min(32, 8 + (d >> 3)); k < n; k++) {
    const a = (k + (d & 8 ? 0.5 : 0)) / n * TAU, qx = x + Math.cos(a) * d, qy = y + Math.sin(a) * d;
    if (ok(qx, qy)) return { x: qx, y: qy };
  }
  return { x: w.start.x, y: w.start.y };
}
/* a new unit: off the cliff it was put in, out of pockets nobody can walk out of */
function h25Place(a) {
  if (a.d.fly || a.d.under || h25Climbs(a)) return;
  if (h25Clr(a.x, a.y) >= h25Need(a.r) && h25Home(a.x, a.y, h25Cls(a.r))) return;
  const q = h25Spot(a.x, a.y, a.r); a.x = a.wx = q.x; a.y = a.wy = q.y; a.h25x = null;
}
/* where a stratagem beacon or its pod really ends up when it is thrown at a ledge */
function h25Pod(x, y, c) {
  const id = c && c.pod, m = EMP_DEF[id], r = m ? (m.kind === 'wall' ? m.th + 2 : m.seat + 18) : id === 'walker' || id === 'rover' || id === 'skiff' || id === 'bulwarkmech' ? 36 : 18;
  return h25Clr(x, y) < h25Need(r) ? h25Spot(x, y, r) : { x, y };
}
