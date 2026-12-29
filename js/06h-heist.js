/* ===================== main objective 'heist' (mission 6, Black Ledger) =====================
   Three ledger bearers walk guarded routes; their key plates (H.need: three, two on Easy) open the vault in a walled Tithe compound.
   Lifting the ledger drops the front gate and wakes everything: get out through a way you opened, and carry it to the pad with hunter squads behind you.

   w.heist = H (gen writes places, start resets the rest)
     H.st      plates -> open (E at the vault turns the locks, HEIST.TURN s each; every one that gives is heard) -> grab (the ledger lies in the door) -> run -> done
     H.al      the compound's alert: { s: 0 quiet, 1 suspicious, 2 raising (raise s left), 3 alarm (cool s left) }
               2 needs a guard who sees you; drop every guard that knows before it runs out and nothing happens. 3 sends a squad now and
               every HEIST.AGAIN s and makes the locks slower; out of sight for HEIST.COOL s it is called off.
     H.gates   front (open until the grab; the winch beside it works it by hand), hatch (arrow code outside, a lever inside),
               crack (a patched wall: any blast), and the plain walls. All of them are w.gates (12-mission), whose blocks sit in the rock grid,
               so sight, shots, paths and vehicles already know them.
     H.bear    bearers { a, pt, route, i, plate: { x, y, out, got } }; H.L the ledger (carried like the black box; it may ride in a rover)
     H.sq      announced squads { a (bearing), t, n }; H.pots smoke barrels on the way out
   Nothing here can be lost for good: a plate or the ledger lies where it fell, with a marker, and no squad is sent while you are in the pod. */
const HEIST = { R: 190, GAP: 44, TURN: 10, TURN_LOUD: 13, RAISE: [9, 7, 5.5, 4.5], COOL: 24, AGAIN: 36, LEAD: 5, MAX: 7, GOLD: '#ffcf5a' };
const HS_N = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // outward normal of side 0 N, 1 E, 2 S, 3 W
const HS_COL = ['#7dff8a', '#ffd23c', '#ff9a3a', '#ff4a32'], HS_RGB = ['110,255,140', '255,210,70', '255,150,50', '255,60,40'], HS_WORD = ['QUIET', 'SUSPICIOUS', 'RAISING', 'ALARM'];
const hsAt = (H, s, u, out = 0) => ({ x: H.x + HS_N[s][0] * (H.R + out) - HS_N[s][1] * u, y: H.y + HS_N[s][1] * (H.R + out) + HS_N[s][0] * u });
const hsIn = (H, o, m = 0) => Math.max(Math.abs(o.x - H.x), Math.abs(o.y - H.y)) < H.R + m;
const hsNear = (o, p, r) => d2(o.x, o.y, p.x, p.y) < r * r;
const hsFoot = p => !p.dead && p.dropT <= 0 && !p.mech && !p.car && !p.emp;

/* ---------- world ---------- */
function hsGen(w, level, c) {
  const rnd = c.rnd, R = HEIST.R, far = R * 1.42 + 55, dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const free = (x, y, f) => x > far + 130 && y > far + 130 && x < w.W - far - 130 && y < w.H - far - 130 && dist({ x, y }, w.start) > 950 * f && dist({ x, y }, w.extract) > 1250 * f &&
    !w.nests.some(n => dist({ x, y }, n) < (far + 330) * f) && ![...w.pools, ...w.maws].some(q => dist({ x, y }, q) < q.r + far) && !w.props.some(o => dist({ x, y }, o) < far) && !w.caches.some(o => dist({ x, y }, o) < far);
  let best = null, bs = -1e9;
  for (let i = 0; i < 1600; i++) { // far from both landing zones, out of the nests' reach
    if (best && i > 500) break;
    const q = c.slots[i], x = q ? q.x : 300 + rnd() * (w.W - 600), y = q ? q.y : 300 + rnd() * (w.H - 600); if (!free(x, y, i < 900 ? 1 : 0.8)) continue;
    const s = Math.min(1900, dist({ x, y }, w.extract)) + Math.min(1500, dist({ x, y }, w.start)) * 0.5 - w.rocks.filter(r => d2(x, y, r.x, r.y) < (r.r + far) ** 2).length * 60; if (s > bs) { bs = s; best = { x, y }; }
  }
  if (!best) best = { x: c.slots[0].x, y: c.slots[0].y };
  const { x, y } = best; w.terminals = [];
  outCutRocks(w, w.rocks.filter(r => d2(x, y, r.x, r.y) < (r.r + far) ** 2)); // built on cleared ground, like the forts
  const dx = w.start.x - x, dy = w.start.y - y, gap = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
  const H = w.heist = { x, y, R, gap, hatch: (gap + 2) % 4, crack: (gap + (rnd() < 0.5 ? 1 : 3)) % 4, cu: rnd() < 0.5 ? -70 : 70 }, n = HS_N[gap];
  const va = gap === 0 ? Math.PI / 2 : Math.atan2(n[1], n[0]); // the door always faces the camera or sideways
  H.vault = { x: x - Math.cos(va) * 46, y: y - Math.sin(va) * 46, ang: va };
  H.pad = { x: H.vault.x + Math.cos(va) * 74, y: H.vault.y + Math.sin(va) * 74 }; // where the ledger comes out
  H.yard = [0, 1, 2].map(k => { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]][(gap + 2 + k) % 4], o = R - 40; return { k, x: x + q[0] * o, y: y + q[1] * o }; });
  H.winch = hsAt(H, gap, 66, 0); H.con = hsAt(H, H.hatch, 68, 26);
  // the way out: a rover's landing spot and two groups of smoke barrels between the compound and the pad
  const ex = w.extract.x - x, ey = w.extract.y - y, el = Math.hypot(ex, ey), near = (f, side, pad) => {
    for (let i = 0; i < 260; i++) { const a = rnd() * TAU, r = i * 0.9, q = { x: x + ex * f - ey / el * side + Math.cos(a) * r, y: y + ey * f + ex / el * side + Math.sin(a) * r }; if (dist(q, H) > far + pad && c.clear(q.x, q.y, pad) && !w.nests.some(m => dist(q, m) < 330)) return q; }
    return { x: x + ex / el * (far + pad + 10), y: y + ey / el * (far + pad + 10) };
  };
  H.lz = near(Math.min(0.5, 430 / el), 60, 62); H.pots = [near(0.52, -40, 34), near(0.76, 40, 34)].map(q => ({ x: q.x, y: q.y }));
  // the bearers' routes: three or four stops in sight of each other
  H.routes = [];
  for (let b = 0; b < 3; b++) {
    let route = null, score = -1e9;
    for (let i = 0; i < 700; i++) {
      if (route && i > 260) break;
      const f = i < 400 ? 1 : 0.68, o = { x: 330 + rnd() * (w.W - 660), y: 330 + rnd() * (w.H - 660) };
      if (dist(o, w.start) < 820 * f || dist(o, H) < 620 * f || H.routes.some(r => dist(r[0], o) < 760 * f) || w.nests.some(m => dist(m, o) < 480 * f) || !c.clear(o.x, o.y, 40)) continue;
      const pts = [o]; let a = rnd() * TAU; const turn = rnd() < 0.5 ? 1.5 : -1.5;
      for (let k = 0; k < 60 && pts.length < 4; k++) {
        const l = pts[pts.length - 1], t = a + (rnd() - 0.5) * 1.6, d = 190 + rnd() * 150, q = { x: l.x + Math.cos(t) * d, y: l.y + Math.sin(t) * d };
        if (q.x < 280 || q.y < 280 || q.x > w.W - 280 || q.y > w.H - 280 || !c.clear(q.x, q.y, 34) || dist(q, H) < 470 || dist(q, w.start) < 620 || !segClear(w, l.x, l.y, q.x, q.y, 26) || w.nests.some(m => dist(m, q) < 330)) continue;
        pts.push(q); a = t + turn;
      }
      if (pts.length < 3) continue;
      const s = pts.length * 200 - Math.abs(dist(o, H) - 1000) * 0.5 - (H.routes.length ? 0 : dist(o, w.start) * 0.5); if (s > score) { score = s; route = pts; }
    }
    if (route) H.routes.push(route);
  }
  hsWalls(w, H);
}
/* walls, hatch, cracked piece and front gate as fences of 12-mission: g.blocks go into the rock grid while the fence stands */
function hsWalls(w, H) {
  w.gates = w.gates || []; H.gates = []; H.parts = [];
  const G0 = HEIST.GAP, wall = (s, u0, u1, k) => {
    const L = u1 - u0, n = Math.max(1, Math.ceil(L / 150));
    for (let j = 0; j < n; j++) {
      const a = u0 + L * j / n, b = u0 + L * (j + 1) / n, m = hsAt(H, s, (a + b) / 2), ang = Math.atan2(HS_N[s][1], HS_N[s][0]), step = k === 'wall' ? 22 : 18, cnt = Math.max(2, Math.round((b - a) / step));
      const g = { x: m.x, y: m.y, a: ang, ca: Math.cos(ang), sa: Math.sin(ang), blocks: [], hp: k === 'crack' ? 230 : Infinity, max: k === 'crack' ? 230 : Infinity, broken: k === 'front', k, s, heist: true };
      for (let i = 0; i < cnt; i++) { const q = hsAt(H, s, a + (b - a) * (i + 0.5) / cnt); g.blocks.push({ x: q.x, y: q.y, r: 15, gate: g }); }
      if (!g.broken) for (const q of g.blocks) indexRock(w, q);
      w.gates.push(g); H.gates.push(g); if (k !== 'wall') H[k === 'crack' ? 'weak' : k + 'G'] = g;
    }
  };
  for (let s = 0; s < 4; s++) {
    const hole = s === H.gap ? [0, 'front'] : s === H.hatch ? [0, 'hatch'] : s === H.crack ? [H.cu, 'crack'] : null, o = s & 1 ? 8 : 25;
    const runs = hole ? [[-H.R, hole[0] - G0], [hole[0] + G0, H.R]] : [[-H.R, H.R]];
    for (const [a, b] of runs) {
      wall(s, a, b, 'wall');
      const p = a === -H.R ? a + 12 : a + 4, q = b === H.R ? b - 12 : b - 4, n = Math.max(1, Math.ceil((q - p) / 50 - 0.05));
      for (let j = 0; j < n; j++) { const m = hsAt(H, s, p + (q - p) * (j + 0.5) / n); H.parts.push({ n: 'tb-wall', i: ((j + s) % 3 ? 0 : 4) + [2, 3, 0, 1][s], x: m.x, y: m.y, r: o, h: 50, key: 0 }); }
    }
    if (hole) wall(s, hole[0] - G0, hole[0] + G0, hole[1]);
  }
  for (const u of [-G0, G0]) { const m = hsAt(H, H.gap, u); H.parts.push({ n: 'tb-gate', i: 0, x: m.x, y: m.y, r: 9, h: 74, key: 0.5 }); }
  { const m = hsAt(H, H.gap, 0); H.parts.push({ n: 'tb-gate', i: 1 + [2, 3, 0, 1][H.gap], x: m.x, y: m.y, r: 40, h: 78, key: 1 }); }
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([x, y], i) => H.parts.push({ n: 'tb-tower', i, x: H.x + x * H.R, y: H.y + y * H.R, r: 14, h: 88, key: 0.6 }));
  for (const q of H.yard) H.parts.push({ n: 'tb-yard', i: q.k, x: q.x, y: q.y, r: 16, h: 26, key: 0 });
  H.parts.forEach((p, i) => { p.H = H; p.ph = i % 7; });
  H.fenceEnds = [['hatch', H.hatch, 0], ['crack', H.crack, H.cu]].flatMap(([k, s, u]) => [-G0 - 2, G0 + 2].map(d => ({ ...hsAt(H, s, u + d), k })));
}
/* open or shut a fence at run time */
function hsSet(g, open) {
  if (g.broken === open) return; g.broken = open; const w = G.world;
  if (open) { for (const cell of w.grid) for (let i = cell.length - 1; i >= 0; i--) if (cell[i].gate === g) cell.splice(i, 1); }
  else for (const q of g.blocks) {
    indexRock(w, q);
    const n = HS_N[g.s], shove = e => { if (!hsNear(q, e, q.r + e.r + 6)) return; const o = (e.x - g.x) * n[0] + (e.y - g.y) * n[1], k = (o >= 0 ? 1 : -1) * (q.r + e.r + 8) - o; e.x += n[0] * k; e.y += n[1] * k; }; // nobody ends up inside it
    shove(G.player); for (const a of G.aliens) if (a.hp > 0 && !a.d.fly) shove(a); if (G.rovers) for (const c of G.rovers) if (hsNear(q, c, 44)) { const o = (c.x - g.x) * n[0] + (c.y - g.y) * n[1], k = (o >= 0 ? 1 : -1) * 48 - o; c.x += n[0] * k; c.y += n[1] * k; }
  }
  for (const a of G.aliens) if (hsNear(a, g, 600)) { a.losT = 0; a.nav = null; }
  AU.play(open ? 'doors' : 'wallup', 0, g.x, g.y); G.shake = Math.max(G.shake, 4); burst(g.x, g.y, 10, '#8a8478', 90, 0.5, 3);
}

/* ---------- mission start ---------- */
function hsStart(w) {
  hsIcons(); const H = w.heist; if (!HSA.reg) { HSA.reg = true; pl25Shadows('hsFence', 'hsFpost', 'hsCon', 'hsPot', 'hsVault25'); } // 07p loads after this file
  Object.assign(H, { st: 'plates', got: 0, need: Math.min(G.diffIdx ? 3 : 2, H.routes.length), turned: 0, seenAt: -99, clearT: 0, al: { s: 0, raise: 0, cool: 0, ever: false, n: 0 }, scan: 0, sus: 0, aware: 0, sq: [], next: 0, sent: 0, job: null, seen: false, turnT: 0, siren: 0, warned: false, rover: null, roverT: 0, hints: {}, guards: [], bear: [], posts: [], code: mxCode(4), unlocked: false, head: 'SIDE HATCH', t: 0, endT: 0, flash: 0 });
  Object.assign(H.vault, { open: false, openT: 0, flash: 0, hp: VAULT_HP }); for (const q of H.pots) q.used = false;
  H.L = { x: H.pad.x, y: H.pad.y, out: false, carried: false, cool: 0, car: null, dropped: false, mxName: 'Ledger', held: hsHeld };
  if (G.arcade || G.range) return;
  const post = (x, y, types, route) => { // a fixed or walking post; its own little squad, never in G.patrols
    const pt = { wx: x, wy: y, members: [], route, i: 0, wait: 0, slow: 0 };
    types.forEach((t, i) => { const ox = types.length > 1 ? (i % 2 ? 24 : -24) : 0, oy = types.length > 1 ? (i >> 1) * 30 : 0, a = spawnAlien(t, x + ox, y + oy, false, true); if (a) { a.emerge = 0; a.dropIn = 0; a.patrol = pt; a.offX = ox; a.offY = oy; a.ang = Math.atan2(y - H.y, x - H.x); pt.members.push(a); } });
    H.posts.push(pt); H.guards.push(...pt.members); return pt;
  };
  const f = hsAt(H, H.gap, 0, 46), h = hsAt(H, H.hatch, -60, -54), v = H.vault, Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(q => ({ x: H.x + q[0] * 105, y: H.y + q[1] * 105 })), D = G.diffIdx;
  post(f.x, f.y, D ? ['bailiff', 'bailiff'] : ['bailiff']);
  post(Q[0].x, Q[0].y, ['shear'], Q);
  post(h.x, h.y, ['bailiff']);
  if (D >= 2) post(Q[2].x, Q[2].y, ['bailiff'], Q);
  if (D >= 1) { const s = 6 - H.gap - H.hatch - H.crack, m = hsAt(H, s, -90, 62), o = hsAt(H, s, 90, 62); post(m.x, m.y, ['bailiff'], [m, o]); } // outside, along the blind wall
  if (D >= 2 && (D > 2 || lvlScale(G.level) > 5)) { const q = hsAt(H, H.gap, -92, -70); post(q.x, q.y, ['assessor']); }
  H.routes.forEach((r, i) => {
    const pt = { wx: r[0].x, wy: r[0].y, members: [], route: r, i: 0, wait: 2 + i, slow: 0, back: 1, bounce: true }, T = ['bailiff', 'shear', 'bailiff', 'shear'].slice(0, D >= 2 ? 4 : D ? 3 : 2);
    T.forEach((t, k) => { const ox = k ? Math.cos(k * 2.3) * 46 : 0, oy = k ? Math.sin(k * 2.3) * 46 : 0, a = spawnAlien(t, r[0].x + ox, r[0].y + oy, false, true); if (a) { a.emerge = 0; a.dropIn = 0; a.patrol = pt; a.offX = ox; a.offY = oy; if (!k) a.bearer = true; pt.members.push(a); } });
    H.bear.push({ a: pt.members[0] || null, pt, id: 'ABC'[i], plate: { x: r[0].x, y: r[0].y, out: !pt.members[0], got: false } });
  });
}

/* ---------- per frame ---------- */
function hsWalk(pt, dt) { // a squad on its rounds: next stop once the first one alive has arrived and had a look
  if (!pt.route || pt.members.some(m => m.hp > 0 && (m.aggro || m.inspectT > 0 || m.stun > 0))) return;
  const l = pt.members.find(m => m.hp > 0); if (!l) return;
  pt.slow += dt; if (pt.slow < 22 && !hsNear(l, { x: pt.wx + l.offX, y: pt.wy + l.offY }, 34)) return;
  if ((pt.wait -= dt) > 0) return;
  if (pt.bounce) { if (pt.i + pt.back < 0 || pt.i + pt.back >= pt.route.length) pt.back = -pt.back; pt.i += pt.back; } else pt.i = (pt.i + 1) % pt.route.length;
  pt.wx = pt.route[pt.i].x; pt.wy = pt.route[pt.i].y; pt.wait = pt.bounce ? 4 : 2.2; pt.slow = 0;
}
function hsPlateOut(H, b, x, y) { if (b.plate.out || b.plate.got) return; Object.assign(b.plate, missionSpot(G.world, x, y, 16), { out: true }); burst(x, y, 12, HEIST.GOLD, 120, 0.6, 3); AU.play('done', 0, x, y); }
function hsKill(w, a) { const H = w.heist; if (a.bearer) for (const b of H.bear) if (b.a === a) hsPlateOut(H, b, a.x, a.y); }
function hsUpdate(w, dt, alive) {
  const H = w.heist, p = G.player, L = H.L, A = H.al; if (G.arcade || G.range || !H.al) return;
  H.t += dt; H.flash = Math.max(0, H.flash - dt);
  if (H.st === 'done') { H.vault.openT = 1; return; }
  for (const pt of H.posts) hsWalk(pt, dt);
  for (const b of H.bear) {
    hsWalk(b.pt, dt); const q = b.plate; if (q.got) continue;
    if (!q.out) { if (!b.a || b.a.hp <= 0) hsPlateOut(H, b, b.a ? b.a.x : q.x, b.a ? b.a.y : q.y); else { q.x = b.a.x; q.y = b.a.y; } }
    else if (alive && hsNear(q, p, 34)) hsTake(H, b);
  }
  // the guard post answers with its own alarm, not with the map's drop calls
  if (hsNear(H, p, 760) && !G.calls.caller) G.calls.ready = Math.max(G.calls.ready, G.time + 0.5);
  if (!H.seen && alive && hsNear(H, p, 700)) { H.seen = true; msg('Vault compound: gate, side hatch or the patched wall', HEIST.GOLD); storyLine('Varga: "Three ways in. One of them is a door, so nobody will expect it from us."'); }
  if (G.termPanel && G.termPanel.t === H && (!alive || !hsNear(H.con, p, 62))) G.termPanel = null;
  if (H.unlocked && !H.hatchG.broken) { hsSet(H.hatchG, true); msg('Side hatch open', '#7dff8a'); }
  hsAlert(H, dt, p, alive);
  hsJob(H, dt, p, alive);
  if (H.vault.open) H.vault.openT = Math.min(1, H.vault.openT + dt * 0.7);
  hsLedger(w, H, dt, p, alive);
  if (H.st === 'run') hsRun(w, H, dt, p, alive);
  for (let i = H.sq.length - 1; i >= 0; i--) { // announced squads
    const q = H.sq[i]; if (!alive && q.t < 1.5) continue; if ((q.t -= dt) > 0) continue; H.sq.splice(i, 1);
    if (alive) extractionWave(q.push, { dirs: [q.a], count: q.n, hunt: true, pad: { x: p.x, y: p.y } });
  }
  if (A.s === 3 || H.st === 'run') { H.siren -= dt; if (H.siren <= 0) { H.siren = 4.5; if (hsNear(H, p, 1000)) AU.play('dropalarm', 0, H.x, H.y); } }
}
function hsTake(H, b) {
  b.plate.got = true; H.got++; AU.play('pickup'); AU.play('ready');
  if (H.got < H.need) { msg('Key plate ' + H.got + ' of ' + H.need, HEIST.GOLD); if (H.got === 1) grantBonus('napalm2', 2); }
  else if (H.got === H.need) { msg('All key plates · open the vault', HEIST.GOLD); storyLine('Oath Actual: "That is every plate they carry. Go and turn the locks."'); H.sub = true; }
  else { G.carried.c += 2; msg('Spare plate: +2 samples', '#7dff8a'); }
}
/* where the compound stands. Every 0.12 s: how much do its guards know? */
function hsAlert(H, dt, p, alive) {
  const A = H.al; if (H.st === 'run') { A.s = 3; return; }
  if ((H.scan -= dt) <= 0) {
    H.scan = 0.12; let sus = 0, aware = 0;
    for (const a of H.guards) if (a.hp > 0) { if (a.aggro) aware++; else sus = Math.max(sus, a.sus || 0, a.inspectT > 0 ? 0.5 : 0); }
    H.sus = sus; H.aware = aware;
  }
  if (A.s === 3) {
    if (STL.see > 0 && alive && hsNear(H, p, 1100)) A.cool = HEIST.COOL; else A.cool -= dt;
    if (alive && hsNear(H, p, 900) && (H.next -= dt) <= 0 && A.n < 3 && G.aggroN < 12) { H.next = HEIST.AGAIN * G.diff.wave; A.n++; hsSquad(H, p, Math.atan2(H.y - p.y, H.x - p.x) + (Math.random() < 0.5 ? 1.7 : -1.7), 3); }
    if (A.cool <= 0) { A.s = 1; H.next = 0; msg('Alarm called off', '#9fd8ff'); AU.play('ready'); for (const a of H.guards) if (a.hp > 0 && a.aggro && !a.los) { a.aggro = a.spotted = false; a.sus = 0; } }
    return;
  }
  if (H.aware) {
    const T = HEIST.RAISE[clamp(G.diffIdx, 0, 3)];
    H.clearT = 0; if (A.s < 2) { A.s = 2; if (A.raise <= 0) A.raise = T; if (H.t - H.seenAt > 8) { msg('You were seen: stop them before the alarm', '#ff9a3a'); AU.play('machinecall'); } H.seenAt = H.t; }
    const b = A.raise; A.raise -= dt; if (Math.ceil(b) !== Math.ceil(A.raise)) AU.play('beep', 1);
    if (A.raise <= 0) { A.s = 3; A.cool = HEIST.COOL; A.ever = true; H.next = 0; msg('ALARM: squads on the way', '#ff4a32'); AU.play('alarm'); G.shake = Math.max(G.shake, 4);
      for (const a of H.guards) if (a.hp > 0) { a.aggro = a.spotted = true; a.alertT = 0.8; a.lastX = p.x; a.lastY = p.y; a.unseen = 0; } }
    return;
  }
  if (A.s === 2) { if ((H.clearT += dt) < 1.5) return; msg('Nobody left to raise it', '#7dff8a'); A.s = 1; }
  A.raise = Math.min(HEIST.RAISE[clamp(G.diffIdx, 0, 3)], A.raise + dt * 0.4);
  A.s = H.sus > 0.3 ? 1 : 0;
}
function hsSquad(H, p, ang, n, push = 1) {
  const a = wrapAng(ang), N = Math.max(3, Math.round((n + Math.min(3, lvlScale(G.level) * 0.25)) * (0.55 + 0.6 * G.diff.group)));
  H.sq.push({ a, t: HEIST.LEAD, n: N, push, T: HEIST.LEAD }); msg('Hunters from the ' + exDirName(a), '#ff9a3a'); AU.play('beep', 1);
}
/* what E does here, for the prompt, the key and the test bot */
function hsUse(H, p) {
  if (!hsFoot(p) || G.termPanel || G.result != null || H.job || H.st === 'done' || !H.al) return null;
  if (H.st === 'run' && (H.L.carried || !H.L.car)) for (const q of H.pots) if (!q.used && hsNear(q, p, 48)) return { k: 'smoke', o: q, label: 'POP THE SMOKE' };
  if (H.L.carried && H.rover && roverAlive(H.rover) && H.rover.deploy <= 0 && hsNear(H.rover, p, ROVER.board)) return { k: 'car', o: H.rover, label: 'LOAD UP AND DRIVE' };
  if (hsNear(H.winch, p, 52)) return H.frontG.broken ? { k: 'drop', o: H.winch, label: 'DROP THE GATE' } : { k: 'lift', o: H.winch, label: 'CRANK THE GATE UP' };
  if (!H.hatchG.broken) {
    if (hsIn(H, p)) { if (hsNear(H.hatchG, p, 74)) return { k: 'lever', o: H.hatchG, label: 'PULL THE HATCH LEVER' }; }
    else if (hsNear(H.con, p, 48)) return { k: 'code', o: H.con, label: 'HATCH CODE' };
  }
  if (H.st === 'grab' && hsNear(H.L, p, 46) && !carrying()) return { k: 'take', o: H.L, label: 'LIFT THE LEDGER' };
  if (H.st === 'plates' && hsNear(H.pad, p, 46)) return H.got >= H.need ? { k: 'turn', o: H.pad, label: 'TURN THE LOCKS' } : { k: 'no', o: H.pad, label: 'NEEDS ' + (H.need - H.got) + ' KEY PLATE' + (H.need - H.got > 1 ? 'S' : '') };
  return null;
}
function hsInteract(w, p) {
  const H = w.heist, u = hsUse(H, p); if (!u) return false;
  if (u.k === 'no') { msg('Locked: ' + H.got + ' of ' + H.need + ' key plates', HEIST.GOLD); AU.play('err'); }
  else if (u.k === 'code') return mxPanel(H);
  else if (u.k === 'lever') { hsSet(H.hatchG, true); msg('Side hatch open', '#7dff8a'); }
  else if (u.k === 'drop') { hsSet(H.frontG, false); const n = H.guards.concat(G.aliens).filter((a, i, l) => a.hp > 0 && a.aggro && hsIn(H, a) && l.indexOf(a) === i).length; msg(!hsIn(H, p, 12) && n ? 'Gate down: ' + n + ' shut in behind you' : 'Gate down', '#7dff8a'); }
  else if (u.k === 'lift') { H.job = { k: 'lift', o: H.winch, t: 0, T: 4.5, name: 'CRANKING' }; AU.play('empmount', 0, p.x, p.y); }
  else if (u.k === 'turn') { H.job = { k: 'turn', o: H.pad, t: H.turned, T: HEIST.TURN * H.need, name: 'TURNING THE LOCKS' }; AU.play('empmount', 0, p.x, p.y); msg('Stay close while the locks turn', HEIST.GOLD); }
  else if (u.k === 'take') { H.L.carried = true; AU.play('pickup'); hsGrab(w, H, p); }
  else if (u.k === 'smoke') hsSmoke(H, u.o);
  else if (u.k === 'car') { const c = u.o; if (!reachableSeat(p.x, p.y, c)) { msg('Boarding blocked. Approach the rover from another side.'); return true; } H.L.carried = false; H.L.car = c; boardRover(p, c); }
  return true;
}
function hsJob(H, dt, p, alive) {
  const J = H.job; if (!J) return;
  if (!alive || !hsFoot(p) || !hsNear(J.o, p, J.k === 'turn' ? 135 : 66)) { H.job = null; if (alive) msg(J.k === 'turn' ? 'Too far from the vault: the locks wait' : 'Too far away: work stopped', '#ff9a6a'); return; }
  const k = J.k === 'turn' && H.al.s === 3 ? HEIST.TURN / HEIST.TURN_LOUD : 1, b = J.t; J.t += dt * k;
  if (J.k === 'turn') { H.turned = J.t; if (Math.floor(b / HEIST.TURN) !== Math.floor(J.t / HEIST.TURN) && J.t < J.T) hsClank(H, Math.floor(J.t / HEIST.TURN)); }
  if ((b * 1.5 | 0) !== (J.t * 1.5 | 0)) AU.play('acclip', 0, J.o.x, J.o.y);
  if (J.t < J.T) return; H.job = null;
  if (J.k === 'lift') { hsSet(H.frontG, true); msg('Gate up', '#7dff8a'); return; }
  H.st = 'grab'; H.vault.open = true; H.L.out = true; H.sub = false; AU.play('doors', 0, H.x, H.y); AU.play('podopen', 0, H.x, H.y); addLight(H.pad.x, H.pad.y, 260, '255,207,90', 0.8, 1);
  msg('Vault open. Lifting the ledger drops the front gate', HEIST.GOLD); grantBonus('napalm2', 2);
  if (!H.al.ever) { G.carried.c += 3; H.ghost = true; msg('Not one alarm: +3 samples', '#7dff8a'); }
  storyLine(H.hatchG.broken || H.weak.broken ? 'Varga: "Gate goes down the second you touch it. You have another hole. Use it."' : 'Varga: "Gate goes down the second you touch it. Make yourself a second way out first."');
}
function hsClank(H, n) { // a lock gives: whoever walks the yard comes for a look
  AU.play('ram', 1, H.pad.x, H.pad.y); G.shake = Math.max(G.shake, 3); burst(H.pad.x, H.pad.y, 8, HEIST.GOLD, 90, 0.4, 2); let heard = 0;
  for (const a of H.guards) if (a.hp > 0 && !a.aggro && hsNear(a, H.pad, 250)) { investigate(a, H.pad.x, H.pad.y); a.sus = Math.max(a.sus || 0, 0.45); heard++; }
  msg('Lock ' + n + ' of ' + H.need + (heard ? ' · they heard that, step out of sight' : ' open'), heard ? '#ffd23c' : '#7dff8a');
}
function hsSmoke(H, q) {
  q.used = true; G.smokes.push({ x: q.x, y: q.y, r: 0, R: 210, life: 17, max: 17 }); AU.play('smoke', 0, q.x, q.y); AU.play('gas', 0, q.x, q.y); burst(q.x, q.y, 16, '#ff8a5a', 150, 0.5, 3);
  let n = 0; for (const a of G.aliens) if (a.hp > 0 && a.aggro && hsNear(a, q, 800) && !a.big) { a.los = false; a.losT = 0.5; a.spotted = true; a.unseen = Math.max(a.unseen || 0, 4.2); a.lastX = q.x; a.lastY = q.y; n++; }
  msg(n ? 'Smoke up: get out of their sight' : 'Smoke up', '#dfe8f0');
}
function hsLedger(w, H, dt, p, alive) {
  const L = H.L; if (!L.out) return; if (L.cool) L.cool = Math.max(0, L.cool - dt);
  if (L.car) { // it rides along
    L.x = L.car.x; L.y = L.car.y;
    if (p.car !== L.car) { L.car = null; if (alive && hsFoot(p)) { L.carried = true; L.x = p.x; L.y = p.y; } else Object.assign(L, missionSpot(w, L.x, L.y), { dropped: true }); }
  } else if (L.carried) { L.x = p.x; L.y = p.y; if (!alive) { L.carried = false; L.dropped = true; Object.assign(L, missionSpot(w, p.x, p.y)); } }
  else if (H.st === 'run' && alive && hsFoot(p) && p.diveT <= 0 && p.ragT <= 0 && !L.cool && hsNear(L, p, 28) && !carrying()) {
    L.carried = true; L.dropped = false; AU.play('pickup'); msg('Ledger recovered', HEIST.GOLD);
  }
  if ((L.carried || L.car) && H.st === 'run' && alive && hsNear(L, w.extract, 105)) hsFinish(w, H);
}
function hsGrab(w, H, p) {
  H.st = 'run'; H.runT = 0; H.sent = 0; H.next = 4; H.al.s = 3; H.flash = 1.2; G.shake = Math.max(G.shake, 9); G.stop = Math.max(G.stop, 0.05);
  AU.play('alarm'); AU.play('bigboom', 0, H.x, H.y); hsSet(H.frontG, false);
  msg('LOCKDOWN: carry the ledger to the pad', '#ff4a32'); storyLine('Oath Actual: "Every engine they own just turned to face you. Dustjack dropping outside the wall. Go."');
  for (const a of H.guards) if (a.hp > 0) { a.aggro = a.spotted = true; a.alertT = 0.8; a.lastX = p.x; a.lastY = p.y; a.unseen = 0; }
  H.roverT = 2.5;
}
function hsRun(w, H, dt, p, alive) {
  H.runT += dt;
  if (H.roverT > 0 && (H.roverT -= dt) <= 0) G.pods.push({ kind: 'rover', x: H.lz.x, y: H.lz.y, ang: 0, fall: 1.4, landed: false, used: false, life: 0 });
  if (!H.rover && H.roverT <= 0 && G.rovers) H.rover = G.rovers.find(c => hsNear(c, H.lz, 60)) || null;
  if (!alive || (H.next -= dt) > 0 || H.sent >= HEIST.MAX || G.aggroN > 13) return;
  const e = w.extract, on = Math.atan2(e.y - p.y, e.x - p.x), k = H.sent++; // behind, then across the way, never straight ahead
  hsSquad(H, p, on + [Math.PI, 0.95, -0.95, 2.4, -1.3, 1.3, Math.PI][k % 7], k ? 4 : 3, k % 3 === 2 ? 2 : 1); H.next = 14 * G.diff.wave;
}
function hsFinish(w, H) {
  const L = H.L; L.carried = false; L.car = null; L.gone = true; H.st = 'done'; H.sq.length = 0; H.job = null; H.al.s = 0;
  grantBonus('nuke', 1); msg('Ledger aboard the pad locker', '#7dff8a'); AU.play('sting'); burst(L.x, L.y, 24, HEIST.GOLD, 180, 0.8, 3);
  storyLine('Varga: "Nine hundred worlds and what each one owed. Now we know who they think they own."'); checkObjectives();
}

/* ---------- text ---------- */
function hsIcons() {
  if (typeof OBJ_ICON === 'undefined' || OBJ_ICON.heist) return;
  OBJ_ICON.heist = '<path d="M9 5h28a3 3 0 0 1 3 3v32a3 3 0 0 1-3 3H9z"/><path class="h" d="M15 12h18v4H15zM15 20h12v3H15z"/><path class="h" d="M29 26a5 5 0 1 1-1 9v5h-3v-6a5 5 0 0 1 4-8z"/>';
  OBJ_ICON.heistal = '<path d="M4 44V16h8v5h6v-5h12v5h6v-5h8v28H30V32a6 6 0 0 0-12 0v12z"/><path class="h" d="M20 4h8l2 9H18z"/>';
}
function hsNow(H) {
  if (H.st === 'plates') return H.job ? (H.al.s === 3 ? 'Locks turning, slowed by the alarm' : 'Locks turning · stay close') : H.got >= H.need ? (hsIn(H, G.player) ? 'Turn the plates at the vault · E' : 'Get into the compound') : 'Take plates from the bearers';
  if (H.st === 'grab') return H.hatchG.broken || H.weak.broken ? 'Lift the ledger · E, then run' : 'Open a second way out, or crank the gate after';
  if (H.L.car) return 'Drive it to the pad'; if (!H.L.carried) return 'Pick the ledger up again';
  return hsIn(H, G.player, 6) ? (H.hatchG.broken || H.weak.broken ? 'Out by the ' + (H.hatchG.broken ? 'hatch' : 'broken wall') : 'Crank the gate or pull the hatch lever · E') : 'Carry it to the pad';
}
function hsCards(w, card) {
  const H = w.heist; if (!H.al) return ''; if (H.st === 'done') return card('o ok', 'BLACK LEDGER', '✔');
  let h = card('o' + (H.st === 'run' ? ' act' : ''), 'BLACK LEDGER', H.st === 'plates' && !H.job ? Math.min(H.got, H.need) + '/' + H.need + ' plates' : H.job && H.job.k === 'turn' ? Math.ceil(H.job.T - H.job.t) + ' s' : H.st === 'run' ? Math.round(Math.hypot(H.L.x - w.extract.x, H.L.y - w.extract.y) / 10) + ' m' : 'OPEN', hsNow(H), H.job && H.job.k === 'turn' ? H.job.t / H.job.T : null);
  const A = H.al; if (H.st !== 'run' && (A.s > 0 || hsNear(H, G.player, 800)))
    h += card('o sub' + (A.s >= 2 ? ' act' : ''), 'VAULT GUARD', A.s === 2 ? 'ALARM IN ' + Math.ceil(A.raise) : HS_WORD[A.s], ['They have not noticed you', 'Somebody is looking', H.aware + ' saw you · drop them first', 'Out of sight: off in ' + Math.ceil(Math.max(0, A.cool)) + ' s'][A.s], A.s === 0 ? null : A.s === 1 ? clamp(H.sus, 0, 1) : A.s === 2 ? A.raise / HEIST.RAISE[clamp(G.diffIdx, 0, 3)] : A.cool / HEIST.COOL);
  return h;
}
function hsPoints(w, out) {
  const H = w.heist; if (!H.al || G.phase !== 'obj' || H.st === 'done') return; const L = H.L;
  for (const b of H.bear) if (!b.plate.got && (H.got < H.need || b.plate.out)) out.push([b.plate.x, b.plate.y, HEIST.GOLD, b.plate.out ? 'KEY PLATE' : 'BEARER ' + b.id, H.got < H.need ? 1 : 3, 'heistkey']);
  if (H.st !== 'run') out.push([H.x, H.y, HS_COL[H.al.s], 'VAULT', H.got >= H.need ? 1 : 2, 'heist']);
  else { if (!L.carried && !L.car) out.push([L.x, L.y, HEIST.GOLD, 'LEDGER', 1, 'heist']);
    if (H.rover && roverAlive(H.rover) && G.player.car !== H.rover) out.push([H.rover.x, H.rover.y, '#4fc3ff', 'DUSTJACK', 2, 'heistcar']); else if (!H.rover) out.push([H.lz.x, H.lz.y, '#4fc3ff', 'DUSTJACK', 2, 'heistcar']);
    for (const q of H.pots) if (!q.used) out.push([q.x, q.y, '#dfe8f0', 'SMOKE', 3, 'heistpot']); }
}
function hsMini(w, c, k, pulse, ox = 0, oy = 0) {
  const H = w.heist; if (!H.al) return; c.save(); const P = o => [ox + o.x * k, oy + o.y * k], col = HS_COL[H.st === 'done' ? 0 : H.al.s];
  const [x, y] = P(H), r = H.R * k; c.fillStyle = 'rgba(20,22,26,.55)'; c.fillRect(x - r, y - r, r * 2, r * 2); c.lineWidth = 1.6; c.strokeStyle = col;
  for (const g of H.gates) { if (g.broken) continue; c.strokeStyle = g.k === 'wall' ? col : g.k === 'crack' ? '#c8a878' : '#f4f0e4'; const a = P(g.blocks[0]), b = P(g.blocks[g.blocks.length - 1]); c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); }
  if (H.st === 'plates' && H.got < H.need) for (const b of H.bear) if (!b.plate.out) { c.strokeStyle = 'rgba(255,207,90,.35)'; c.lineWidth = 1; c.setLineDash([2, 3]); c.beginPath(); for (const q of b.pt.route) c.lineTo(...P(q)); c.stroke(); c.setLineDash([]); }
  for (const q of H.sq) { const p = G.player, X = ox + (p.x + Math.cos(q.a) * 520) * k, Y = oy + (p.y + Math.sin(q.a) * 520) * k; if (pulse < 0.3) continue; c.save(); c.translate(X, Y); c.rotate(q.a + Math.PI); c.fillStyle = '#ff9a3a'; c.beginPath(); c.moveTo(9, 0); c.lineTo(-4, -5); c.lineTo(-4, 5); c.fill(); c.restore(); }
  c.restore();
}

/* ===================== drawing ===================== */
const HSA = { art: null, key: '' };
const hsUp = () => V25.on && PL25.ready && P25.on && paintOn() && tb25On() && pl25Ok('tb-fence', 'tb-fpost', 'prop-vault0', 'prop-vault1');
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'heist25', files: (b, w) => { w = w || G.world; if (!V25.on || !w || !w.heist) return []; const out = []; for (const n of ['tb-fence', 'tb-fpost']) { const A = PL25.at[n]; if (A) for (const l in A.f) out.push(A.f[l]); } return out; } });
/* the top-down compound is built from the shaded boxes of 06h-drill (dkBox, dkCyl) and baked once per planet */
function hsBake(pal) {
  const key = pal.deco; if (HSA.art && HSA.key === key) return HSA.art; HSA.key = key; const A = HSA.art = {}, rnd = mulberry32(5150), sn = key === 'frost' ? rnd : null;
  const ST = [92, 101, 110], OL = [104, 110, 92], DK_ = [52, 56, 62], CO = [128, 122, 112], YL = [205, 158, 48];
  const wire = (g, x0, y0, x1, y1, z) => { const n = 9; g.lineWidth = 0.7; for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, q = dkP(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, z + 3); g.strokeStyle = 'rgba(12,14,16,.7)'; g.beginPath(); g.ellipse(q[0] + 0.5, q[1] + 0.6, 4, 3.4, 0, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(196,204,212,.75)'; g.beginPath(); g.ellipse(q[0], q[1], 4, 3.4, 0, 0, TAU); g.stroke(); } };
  A.h = dkCanvas(66, 60, 33, 38, g => { dkBox(g, -26, -8, 0, 26, 8, 6, CO); dkBox(g, -26, -5, 6, 26, 5, 34, ST, { panel: 26, vent: [6, 22, 14, 5], snow: sn }); dkHazard(g, -26, 26, 5.05, 29, 34); dkBox(g, -20, 5, 9, -5, 6, 26, OL); wire(g, -25, 0, 25, 0, 34); dkGrime(g, { w: 66, h: 60, ax: 33, ay: 38 }, rnd, 90); });
  A.v = dkCanvas(40, 92, 20, 60, g => { dkBox(g, -8, -26, 0, 8, 26, 6, CO); dkBox(g, -5, -26, 6, 5, 26, 34, ST, { snow: sn }); g.fillStyle = '#c79a28'; for (let y = -24; y < 26; y += 8) { const q = dkP(-5, y, 34); g.fillRect(q[0], q[1], 1.6, 4); } wire(g, 0, -25, 0, 25, 34); dkGrime(g, { w: 40, h: 92, ax: 20, ay: 60 }, rnd, 90); });
  A.tower = dkCanvas(60, 90, 30, 60, g => { dkBox(g, -16, -16, 0, 16, 16, 7, CO); dkBox(g, -12, -12, 7, 12, 12, 52, ST, { panel: 12, vent: [-8, 40, 16, 4] }); dkHazard(g, -12, 12, 12.05, 12, 18); dkBox(g, -15, -15, 52, 15, 15, 60, DK_, { snow: sn }); dkCyl(g, 0, 0, 4, 60, 68, [120, 40, 32]); dkGrime(g, { w: 60, h: 90, ax: 30, ay: 60 }, rnd, 90); });
  A.post = dkCanvas(44, 70, 22, 48, g => { dkBox(g, -11, -11, 0, 11, 11, 6, CO); dkBox(g, -8, -8, 6, 8, 8, 46, DK_, {}); dkHazard(g, -8, 8, 8.05, 6, 20); dkBox(g, -9, -9, 46, 9, 9, 51, ST, { snow: sn }); dkCyl(g, 0, 0, 3, 51, 57, [130, 90, 40]); });
  const fence = (horizontal, hurt) => dkCanvas(56, 70, 28, 48, g => { // one plate of the hatch, the patched wall or the front bars
    const a = horizontal ? 10 : 5, b = horizontal ? 5 : 10; dkBox(g, -a - 2, -b - 2, 0, a + 2, b + 2, 5, CO); dkBox(g, -a, -b, 5, a, b, 30, hurt ? [112, 92, 74] : ST, {}); const q = dkP(0, b, 20);
    if (hurt) { g.fillStyle = '#16110d'; g.beginPath(); g.ellipse(q[0] + 1, q[1], 4.4, 3.6, 0.4, 0, TAU); g.fill(); g.strokeStyle = 'rgba(10,8,6,.85)'; g.lineWidth = 0.9; for (const [x, y] of [[-9, -6], [8, -7], [-7, 6], [9, 5]]) { g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[0] + x * 0.5 + 1, q[1] + y * 0.5); g.lineTo(q[0] + x, q[1] + y); g.stroke(); } g.fillStyle = 'rgba(255,130,50,.8)'; g.beginPath(); g.ellipse(q[0] + 1.6, q[1] + 0.4, 1.6, 1.2, 0, 0, TAU); g.fill(); }
    else { g.strokeStyle = '#e0ac34'; g.lineWidth = 2; g.beginPath(); g.moveTo(q[0] - 5, q[1] - 3); g.lineTo(q[0], q[1] + 2); g.lineTo(q[0] + 5, q[1] - 3); g.stroke(); }
    dkGrime(g, { w: 56, h: 70, ax: 28, ay: 48 }, rnd, 50); });
  A.fh = fence(true, false); A.fv = fence(false, false); A.ch = fence(true, true); A.cv = fence(false, true);
  A.con = dkCanvas(40, 56, 20, 40, g => { dkBox(g, -10, -7, 0, 10, 7, 4, CO); dkBox(g, -8, -5, 4, 8, 5, 24, ST, { vent: [-6, 13, 12, 3] }); dkBox(g, -8, -5, 24, 8, 1, 34, DK_, { snow: sn }); const q = dkP(-6, 1, 32); g.fillStyle = '#ffd97a'; g.fillRect(q[0], q[1], 12, 3.4); g.fillStyle = 'rgba(40,24,0,.6)'; for (let i = 0; i < 3; i++) g.fillRect(q[0] + 1, q[1] + 0.6 + i, 9 - i * 2, 0.5); });
  A.barrel = dkCanvas(60, 56, 30, 36, g => { for (const [x, y, c] of [[-9, -6, [70, 78, 88]], [9, -3, [186, 58, 44]], [-2, 9, [196, 66, 48]]]) dkCyl(g, x, y, 7, 0, 20, c, { bands: [6, 13], snow: sn }); });
  A.crates = dkCanvas(64, 60, 32, 40, g => { dkBox(g, -20, -10, 0, 0, 6, 15, OL, { panel: 10 }); dkBox(g, 2, -6, 0, 20, 9, 13, [84, 92, 100], { panel: 9 }); dkBox(g, -12, -9, 15, 6, 5, 28, OL, { panel: 9, snow: sn }); dkGrime(g, { w: 64, h: 60, ax: 32, ay: 40 }, rnd, 90); });
  A.gen = dkCanvas(60, 60, 30, 40, g => { dkBox(g, -18, -9, 0, 18, 10, 18, [92, 100, 78], { vent: [-13, 13, 14, 4], panel: 18, snow: sn }); dkCyl(g, 11, -3, 3, 18, 32, [60, 62, 66], { hole: 1 }); });
  A.ledger = dkCanvas(40, 34, 20, 20, g => { dkBox(g, -12, -8, 0, 12, 8, 2, [66, 40, 22]); dkBox(g, -11, -7, 2, 11, 7, 7, [214, 196, 150]); dkBox(g, -12, -8, 7, 12, 8, 9.5, [120, 34, 28]); const o = dkP(0, 0, 9.5); g.fillStyle = '#e8b84a'; g.beginPath(); g.ellipse(o[0], o[1], 4.4, 4.4 * DK.KY, 0, 0, TAU); g.fill(); g.fillStyle = '#fff2c0'; g.beginPath(); g.ellipse(o[0] - 1, o[1] - 0.8, 1.6, 1.2, 0, 0, TAU); g.fill(); g.strokeStyle = '#d8a640'; g.lineWidth = 1; dkQuad(g, [dkP(-10.5, -6.5, 9.5), dkP(10.5, -6.5, 9.5), dkP(10.5, 6.5, 9.5), dkP(-10.5, 6.5, 9.5)]); g.stroke(); });
  A.plate = dkCanvas(30, 30, 15, 16, g => { dkBox(g, -9, -6, 0, 9, 6, 2.6, [214, 160, 58]); const o = dkP(-3, 0, 2.6); g.fillStyle = '#5a3a10'; g.beginPath(); g.ellipse(o[0], o[1], 2.6, 2.6 * DK.KY, 0, 0, TAU); g.fill(); g.fillStyle = '#fff0b0'; for (const x of [2, 4.5, 7]) { const q = dkP(x, -4, 2.6); g.fillRect(q[0], q[1], 1.1, 7 * DK.KY); } });
  A.floor = hsFloor(rnd); A.sh = hsShade();
  return A;
}
function hsFloor(rnd) { // concrete slabs, seams, stains, a painted lane from gate to vault
  const R = HEIST.R + 14, c = document.createElement('canvas'), K = 2; c.width = c.height = R * 2 * K; const g = c.getContext('2d'); g.scale(K, K); g.translate(R, R);
  const gr = g.createRadialGradient(-60, -70, 30, 0, 0, R * 1.4); gr.addColorStop(0, '#6d6a64'); gr.addColorStop(1, '#45433f'); g.fillStyle = gr; g.fillRect(-R, -R, R * 2, R * 2);
  for (let x = -R; x < R; x += 51) for (let y = -R; y < R; y += 51) { g.fillStyle = 'rgba(' + (rnd() < 0.5 ? '0,0,0,' : '255,250,235,') + rnd() * 0.07 + ')'; g.fillRect(x, y, 50, 50); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x + 50, y, 1, 51); g.fillRect(x, y + 50, 51, 1); g.fillStyle = 'rgba(255,250,235,.08)'; g.fillRect(x, y, 50, 0.7); g.fillRect(x, y, 0.7, 50); }
  for (let i = 0; i < 1500; i++) { g.fillStyle = 'rgba(' + (rnd() < 0.6 ? '10,9,8,' : '220,210,190,') + rnd() * 0.12 + ')'; g.fillRect(rnd() * R * 2 - R, rnd() * R * 2 - R, 0.6 + rnd() * 2, 0.6 + rnd() * 2); }
  for (let i = 0; i < 26; i++) { const x = rnd() * R * 1.7 - R * 0.85, y = rnd() * R * 1.7 - R * 0.85, r = 8 + rnd() * 26, s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, 'rgba(14,12,10,.34)'); s.addColorStop(1, 'rgba(14,12,10,0)'); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); }
  c.R = R; return c;
}
function hsShade() { // the shadow of one wall piece or tower top, soft on the far side
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), s = g.createRadialGradient(32, 32, 4, 32, 32, 32); s.addColorStop(0, 'rgba(0,0,0,.62)'); s.addColorStop(0.55, 'rgba(0,0,0,.3)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(0, 0, 64, 64); return c;
}
function hsPut(c, o, f, z = 0) { dkUp(o); if (z) ctx.translate(0, -z * DK.LZ); if (f != null) ctx.globalAlpha = f; dkPut(c); ctx.restore(); }
function hsPart(e) { // a piece of the compound in the tilted view (sheets of 07s)
  const P = PL25; pl25Begin(e.x, e.y); pl25Fade(e, e.x, e.y, e.r, e.h); const s = e.H.st === 'done' ? 0 : e.H.al ? e.H.al.s : 0, on = Math.sin(G.t * (s > 1 ? 9 : 3) + e.ph * (s > 1 ? 0 : 1.9)) > (s > 1 ? 0 : -0.6);
  P.ga = on ? 0.8 : 0.25; pl25Cell(e.n, e.i);
  if (on && e.n === 'tb-tower') { const a = (0.125 + e.i / 4) * TAU, m = P.meta['tb-tower']; pl25Lamp(a, m.lamp, HS_RGB[s], s > 1 ? 30 : 17, 1); pl25Lamp(a, m.eye, HS_RGB[s], 12, 0.5); } else if (on && e.n === 'tb-gate' && !e.i) pl25Lamp(0, P.meta['tb-gate'].lamp, HS_RGB[s], 15, 0.8);
  pl25End();
}
function hsFence(b) {
  const g = b.gate, P = PL25; if (g.k === 'front' && g.broken || g.k === 'hatch' && g.broken) return; if (g.hp < (b.hp25 || g.max)) b.fl = 0.5; b.hp25 = g.hp; b.fl = Math.max(0, (b.fl || 0) - 0.03);
  pl25Begin(b.x, b.y); pl25Fade(b, b.x, b.y, 12, g.broken ? 6 : 44); P.fl = b.fl; P.ga = 0.7; pl25Cell('tb-fence', (g.broken ? 2 : g.k === 'crack' ? 1 : 0) * 32 + pl25Yaw(g.a, 32)); P.fl = 0; pl25End();
}
function hsFpost(e) { const H = G.world.heist, open = e.k === 'hatch' ? H.hatchG.broken : H.weak.broken; pl25Begin(e.x, e.y); pl25Fade(e, e.x, e.y, 8, 56); PL25.ga = 0.4; pl25Cell('tb-fpost', open && e.k === 'crack' ? 1 : 0); if (!(open && e.k === 'crack')) pl25Lamp(0, [0, 0, 60], open ? '110,255,140' : '255,190,80', 14, 0.8); pl25End(); }
function hsCon(e) { const H = G.world.heist; pl25Begin(e.x, e.y); PL25.ga = 0.8; pl25Cell('tb-con', H.hatchG.broken ? 1 : 0); pl25End(); }
function hsPot(q) { pl25Begin(q.x, q.y); pl25Cell('tb-yard', 1); pl25End(); }
function hsVault25(q) {
  const P = PL25, i = pl25Yaw(q.ang, 8), a = i / 8 * TAU, op = q.openT || 0; pl25Begin(q.x, q.y); pl25Fade(q, q.x, q.y, 48, 70); P.ga = q.open ? 0.9 : 0.5;
  if (op < 1) pl25Cell('prop-vault0', i); if (op > 0) { const k = P.a; P.a = k * op; pl25Cell('prop-vault1', i); P.a = k; } if (P.shade) { pl25End(); return; }
  if (op > 0) pl25Lamp(a, MIS25.meta('prop-vault0', 'door'), '255,207,90', 46, 0.7 * op); pl25Lamp(a, MIS25.meta('prop-vault0', 'lamp'), q.open ? '90,255,138' : '255,74,58', 11, 1); pl25End();
}
function hsVaultTop(q) { // painted strongbox of 07h, seen from above, its door swinging on q.openT
  const im = pob('vault'), dr = pob('vaultdoor'), op = q.openT || 0; if (!im || !dr) { if (!V25.on) { ctx.save(); ctx.fillStyle = '#5a5a60'; ctx.fillRect(q.x - 44, q.y - 38, 88, 76); ctx.restore(); } return; }
  pobAng(ctx, im, POBJ.vault, q.ang, q.x, q.y, 160); ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.ang);
  if (q.open) { const gl = ctx.createRadialGradient(44, 0, 2, 44, 0, 22); gl.addColorStop(0, 'rgba(255,214,120,.95)'); gl.addColorStop(1, 'rgba(120,70,10,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(44, 0, 22, 0, TAU); ctx.fill(); }
  ctx.translate(44 + op * 10, op * 30); ctx.rotate(-q.ang); ctx.drawImage(dr, -20, -20, 40, 40); ctx.restore();
}
/* the ledger lying about, on his back, and a plate on the ground */
function hsLedgerAt(L) { hsPut(hsBake(G.world.pal).ledger, L); dkUp(L); dkLamp(0, -6, 26 + 4 * Math.sin(G.t * 4), '255,207,90', 0.55); ctx.restore(); }
function hsPlateAt(q) { const z = 5 + Math.sin(G.t * 3 + q.x) * 2; hsPut(hsBake(G.world.pal).plate, q, 1, z); dkUp(q); dkLamp(0, -z * DK.LZ, 26, '255,207,90', 0.6); ctx.restore(); }
function hsHeld(x, y) { const c = hsBake(G.world.pal).ledger; ctx.save(); ctx.translate(x || 0, y || 0); ctx.scale(0.8, 0.8); dkPut(c); dkLamp(0, -4, 18, '255,207,90', 0.45); ctx.restore(); }
function hsBeam(o) { dkUp(o); const h = 90, g = ctx.createLinearGradient(0, -h, 0, 0); g.addColorStop(0, 'rgba(255,207,90,0)'); g.addColorStop(1, 'rgba(255,214,120,' + (0.28 + 0.08 * Math.sin(G.t * 4)) + ')'); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-11, -h); ctx.lineTo(11, -h); ctx.lineTo(7, 0); ctx.fill(); ctx.restore(); }
function hsTop(e) { // one standing piece of the top-down compound
  const A = hsBake(G.world.pal), H = G.world.heist, s = H.st === 'done' ? 0 : H.al ? H.al.s : 0;
  if (e.n === 'tb-wall') return hsPut(e.i & 1 ? A.v : A.h, e);
  if (e.n === 'tb-yard') return hsPut([A.crates, A.barrel, A.gen][e.i], e);
  if (e.n === 'tb-gate' && e.i) return;
  const tw = e.n === 'tb-tower', on = Math.sin(G.t * (s > 1 ? 9 : 3) + (s > 1 ? 0 : e.ph * 1.9)) > (s > 1 ? 0 : -0.6); hsPut(tw ? A.tower : A.post, e);
  if (on) { dkUp(e); dkLamp(0, -(tw ? 67 : 56) * DK.LZ, s > 1 ? 30 : 18, HS_RGB[s], 1); ctx.restore(); }
}
function hsDraw(w, vis) {
  const H = w.heist; if (!H.al || G.arcade || G.range) return; const up = hsUp(), A = up ? null : V25.on ? null : hsBake(w.pal), L = H.L;
  if (vis(H.x, H.y, H.R * 1.5 + 160)) {
    const q = H.vault;
    if (up) {
      if (!H.t25) { H.t25 = H.parts; H.yard25 = []; } tb25Live(o => tb25FortFloor(o, ctx), H.x, H.y, H);
      for (const e of H.parts) if (vis(e.x, e.y, 90)) V25Q.add(v25Key(e.y + e.key), hsPart, e);
      for (const g of [H.frontG, H.hatchG, H.weak]) for (const b of g.blocks) v25Put(hsFence, b); for (const e of H.fenceEnds) v25Put(hsFpost, e); v25Put(hsCon, H.con); v25Put(hsVault25, q);
    } else if (A) {
      const f = A.floor; ctx.drawImage(f, H.x - f.R, H.y - f.R, f.R * 2, f.R * 2);
      { const n = HS_N[H.gap], v = H.pad, a = hsAt(H, H.gap, -13, 0), hz = n[1] !== 0; ctx.fillStyle = 'rgba(206,160,50,.35)'; for (let k = 0; k < 9; k++) if (k & 1) { const fk = k / 9, x = a.x + (hz ? 0 : (v.x - a.x) * fk), y = a.y + (hz ? (v.y - a.y) * fk : 0); for (const d of [0, 23]) ctx.fillRect(x + (hz ? d : 0), y + (hz ? 0 : d), hz ? 3 : 12, hz ? 12 : 3); } }
      ctx.fillStyle = 'rgba(6,5,8,.2)'; for (const e of H.parts) if (e.n === 'tb-wall' || e.n === 'tb-tower') { const [a, b] = e.n === 'tb-tower' ? [15, 15] : e.i & 1 ? [6, 24] : [24, 6]; for (let k = 1; k < 4; k++) ctx.fillRect(e.x - a + k * 7, e.y - b + k * 8, a * 2, b * 2); } // the walls' shadow, down to the right
      for (const e of H.parts) { const r = e.n === 'tb-wall' ? 34 : e.n === 'tb-tower' ? 36 : e.n === 'tb-yard' ? 30 : e.i ? 0 : 22; if (r) ctx.drawImage(A.sh, e.x - r + 10, e.y - r + 13, r * 2, r * 2); }
      const S = H.stand || (H.stand = H.parts.map(e => ({ e, y: e.y, f: hsTop })).concat([{ e: q, y: q.y, f: hsVaultTop }, { e: H.con, y: H.con.y, f: o => hsPut(hsBake(G.world.pal).con, o) }], [H.frontG, H.hatchG, H.weak].flatMap(g => g.blocks.map(b => ({ e: b, y: b.y, f: hsBar })))).sort((a, b) => a.y - b.y));
      for (const o of S) o.f(o.e);
    }
  }
  for (const b of H.bear) if (b.plate.out && !b.plate.got && vis(b.plate.x, b.plate.y, 120)) { v25Put(hsBeam, b.plate); v25Put(hsPlateAt, b.plate); }
  if (L.out && !L.carried && !L.car && !L.gone && vis(L.x, L.y, 120)) { v25Put(hsBeam, L); v25Put(hsLedgerAt, L); }
  if (H.st !== 'done') for (const q of H.pots) if (vis(q.x, q.y, 60) && !q.used) { if (up) v25Put(hsPot, q); else if (!V25.on) { ctx.drawImage(hsBake(w.pal).sh, q.x - 20, q.y - 16, 46, 44); hsPut(hsBake(w.pal).barrel, q); } }
}
function hsBar(b) { // top-down: a plate of a fence
  const g = b.gate, A = hsBake(G.world.pal), hz = !(g.s & 1);
  if (g.broken) { if (g.k !== 'crack') return; const r = mulberry32((b.x * 7 + b.y) | 0); for (let i = 0; i < 5; i++) { const x = b.x + r() * 34 - 17, y = b.y + r() * 30 - 15, s = 3 + r() * 6; ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(x + 1.5, y + 2, s, s * 0.8); ctx.fillStyle = ['#7a6a58', '#5a5048', '#8a8278'][i % 3]; ctx.fillRect(x, y, s, s * 0.8); ctx.fillStyle = 'rgba(255,250,235,.25)'; ctx.fillRect(x, y, s, 1); } return; }
  hsPut(g.k === 'crack' ? (hz ? A.ch : A.cv) : hz ? A.fh : A.fv, b);
}
function hsLights(w, L, E) {
  const H = w.heist, t = G.t; if (!H.al || !inView(H.x, H.y, 900)) { if (H.al && H.L.out && !H.L.gone) L(H.L.x, H.L.y, 110, '255,207,90', 0.5); return; }
  const s = H.st === 'done' ? 0 : H.al.s, bl = s > 1 ? 0.35 + 0.3 * Math.sin(t * 9) : 0.3, z = V25.on ? v25Lift(groundZ(H.x, H.y) + 113) : -67 * DK.LZ;
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { L(H.x + x * (H.R - 24), H.y + y * (H.R - 24), 190, HS_RGB[s], bl); E(H.x + x * H.R, H.y + y * H.R + z, 13, HS_RGB[s], bl + 0.3); }
  L(H.x, H.y, 300, s > 1 ? '255,120,90' : '255,226,180', 0.25);
  if (H.vault.open) { L(H.pad.x, H.pad.y, 170, '255,207,90', 0.6); E(H.pad.x, H.pad.y - 14, 22, '255,207,90', 0.5); }
  if (H.flash > 0) L(H.x, H.y, 700, '255,90,60', H.flash * 0.6);
  if (H.L.out && !H.L.gone) L(H.L.x, H.L.y, 110, '255,207,90', 0.5);
}
/* labels and warnings, readable at night and in fog */
function hsMarks(w) {
  const H = w.heist, p = G.player, t = G.t; if (!H.al || G.result != null || H.st === 'done' && !H.sq.length) return;
  const at = (o, h) => [w2sx(o.x), V25.on ? w2sy(o.y, groundZ(o.x, o.y) + h) : w2sy(o.y, 0) - h * DK.LZ * SCALE], say = (o, h, txt, col, px = 13) => { const [x, y] = at(o, h); dkText(txt, x, y, px, col); };
  ctx.save();
  for (const b of H.bear) if (!b.plate.out && b.a && b.a.hp > 0 && hsNear(b.a, p, 900)) { // the plate shows over whoever carries it
    const [x, y] = at(b.a, 74), k = SCALE * 1.15; ctx.save(); ctx.translate(x, y + Math.sin(t * 3) * 2); ctx.scale(k, k); dkLamp(0, 0, 20, '255,207,90', 0.5); ctx.translate(0, 3); dkPut(hsBake(w.pal).plate); ctx.restore(); if (hsNear(b.a, p, 420)) say(b.a, 92, 'LEDGER BEARER', HEIST.GOLD, 12);
  }
  for (const b of H.bear) if (b.plate.out && !b.plate.got && hsNear(b.plate, p, 500)) say(b.plate, 30, 'KEY PLATE', HEIST.GOLD);
  const u = hsUse(H, p), alive = !p.dead && p.dropT <= 0;
  if (alive && !G.termPanel && H.st !== 'done') {
    const lab = (o, h, k, txt, col) => { if (u && u.k && k.includes(u.k)) say(o, h, usePrompt() + ' ' + u.label, '#fff', 15); else if (txt && hsNear(o, p, 260)) say(o, h, txt, col, 12); };
    lab(H.pad, 88, ['turn', 'no'], H.st === 'plates' ? 'VAULT' : null, HEIST.GOLD); lab(H.winch, 96, ['drop', 'lift'], 'GATE WINCH', '#d8dde2');
    if (!H.hatchG.broken) lab(hsIn(H, p) ? H.hatchG : H.con, 74, ['code', 'lever'], 'SIDE HATCH', '#d8dde2');
    if (!H.weak.broken && hsNear(H.weak, p, 260)) say(H.weak, 66, 'PATCHED WALL · BLAST IT', '#ffb070', 12);
    if (H.st === 'run') for (const q of H.pots) if (!q.used) lab(q, 44, u && u.o === q ? ['smoke'] : [], 'SMOKE BARRELS', '#dfe8f0');
    if (u && u.k === 'car') say(u.o, 70, usePrompt() + ' ' + u.label, '#fff', 15); if (H.L.out && !H.L.carried && !H.L.car && hsNear(H.L, p, 400)) say(H.L, 34, 'THE LEDGER', HEIST.GOLD);
  }
  if (H.job) { const [x, y] = at(H.job.o, 104); dkText(H.job.name, x, y, 14, '#fff'); dkBar(x, y + 8, 92, H.job.t / H.job.T, HEIST.GOLD); }
  if (H.al.s === 2 && H.st !== 'run') { const k = 0.75 + 0.25 * Math.sin(t * 12); ctx.globalAlpha = k; dkText('ALARM IN ' + H.al.raise.toFixed(1), VW / 2, 128, 24, '#ff9a3a'); ctx.globalAlpha = 1; }
  if (H.L.car && p.car) say(p, 60, 'LEDGER ABOARD', HEIST.GOLD, 12);
  if (alive) for (const q of H.sq) { // chevrons on the ground where a squad comes from
    const ca = Math.cos(q.a), sa = Math.sin(q.a);
    for (let i = 0; i < 3; i++) { const f = (t * 1.1 + i / 3) % 1, r = 235 - f * 90, al = Math.sin(f * Math.PI), pt = (rr, o) => { const x = p.x + ca * rr - sa * o, y = p.y + sa * rr + ca * o; return [w2sx(x), w2sy(y, groundZ(p.x, p.y))]; }, a = pt(r + 18, -22), b = pt(r, 0), c = pt(r + 18, 22);
      for (const [col, lw] of [['rgba(12,10,8,' + 0.7 * al + ')', 10], ['rgba(255,150,60,' + al + ')', 5]]) { ctx.strokeStyle = col; ctx.lineWidth = lw * Math.max(0.8, SCALE); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...c); ctx.stroke(); } }
    dkText('HUNTERS · ' + Math.max(1, Math.ceil(q.t)), w2sx(p.x + ca * 255), w2sy(p.y + sa * 255, groundZ(p.x, p.y)), 14, '#ff9a3a');
  }
  ctx.restore();
}

/* ---------- the test bot: the loud way, straight through the front ---------- */
function hsBot(w, p) {
  const H = w.heist, L = H.L, go = (o, why, use) => hsRoute(H, p, { x: o.x, y: o.y, why, tight: true, use });
  if (H.job) return H.job.k === 'turn' ? { x: H.pad.x, y: H.pad.y, why: 'turn', tight: true } : { x: p.x, y: p.y, why: H.job.k };
  if (!hsIn(H, p, 4) && !H.frontG.broken && !H.hatchG.broken && (H.st === 'grab' || H.st === 'run' && !L.carried && hsIn(H, L, 4))) { const o = hsAt(H, H.gap, 60, 34), T = hsRoute(H, p, { ...o, why: 'winch', tight: true }); return hsNear(o, p, 24) ? { ...o, why: 'winch', tight: true, use: !!hsUse(H, p) } : T; }
  if (H.st === 'plates') {
    if (H.got < H.need) { let b = null, bd = 1e18; for (const q of H.bear) if (!q.plate.got) { const d = d2(p.x, p.y, q.plate.x, q.plate.y); if (d < bd) { bd = d; b = q; } } return b.plate.out ? go(b.plate, 'plate') : { x: b.plate.x, y: b.plate.y, why: 'bearer', keep: 190 }; }
    return go(H.pad, 'vault', hsIn(H, p) && !!hsUse(H, p));
  }
  if (!L.carried && !L.car) return go(L, 'ledger', H.st === 'grab' && hsNear(L, p, 40) && !!hsUse(H, p));
  if (hsIn(H, p, 8)) return H.frontG.broken || H.hatchG.broken ? go(w.extract, 'pad') : { x: H.hatchG.x - HS_N[H.hatch][0] * 34, y: H.hatchG.y - HS_N[H.hatch][1] * 34, why: 'lever', tight: true, use: !!hsUse(H, p) };
  return go(w.extract, 'pad');
}
function hsRoute(H, p, T) { // through an open gate, or round the walls
  const a = hsIn(H, p, 4), b = hsIn(H, T, 4), s = !H.frontG.broken && H.hatchG.broken ? H.hatch : H.gap, i = hsAt(H, s, 0, -40), o = hsAt(H, s, 0, 50), pass = (q, why) => ({ x: q.x, y: q.y, why, tight: true, keepWhy: T.why });
  const lat = q => Math.abs(HS_N[s][0] ? q.y - H.y : q.x - H.x);
  if (a && !b) return lat(p) < 14 || hsNear(p, i, 14) ? pass(o, T.why) : pass(i, T.why);
  if (a && b) { const v = H.vault; if (T !== H.pad && segDist(v, p, T) < 58) { const n = Math.atan2(p.y - v.y, p.x - v.x) + 0.9; return pass({ x: v.x + Math.cos(n) * 82, y: v.y + Math.sin(n) * 82 }, T.why); } return T; }
  const goal = b ? o : T; if (b && (hsNear(p, o, 16) || lat(p) < 14 && hsNear(p, o, 100))) return pass(i, T.why);
  if (segDist(H, p, goal) < H.R + 30) { // round the corner that costs least
    const K = H.R + 62, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(q => ({ x: H.x + q[0] * K, y: H.y + q[1] * K })), out = (u, v) => { for (let f = 0; f <= 1; f += 0.05) if (hsIn(H, { x: lerp(u.x, v.x, f), y: lerp(u.y, v.y, f) }, 34)) return false; return true; };
    if (!out(p, goal)) { let best = null, bd = 1e18; for (const c of C) if (!hsNear(c, p, 12) && out(p, c)) { const d = Math.hypot(c.x - p.x, c.y - p.y) + Math.hypot(goal.x - c.x, goal.y - c.y) + (out(c, goal) ? 0 : 500); if (d < bd) { bd = d; best = c; } } if (best) return pass(best, T.why); }
  }
  return b ? pass(o, T.why) : T;
}
function segDist(c, a, b) { const x = b.x - a.x, y = b.y - a.y, f = clamp(((c.x - a.x) * x + (c.y - a.y) * y) / (x * x + y * y || 1), 0, 1); return Math.hypot(a.x + x * f - c.x, a.y + y * f - c.y); }

mxAdd({
  id: 'heist', kind: 'main', fac: ['tithe'], room: () => 12, gen: hsGen, start: hsStart, update: hsUpdate, interact: hsInteract, carryUse: (w, p) => { const u = hsUse(w.heist, p); return !!u && hsInteract(w, p); }, kill: hsKill,
  keep: w => { const H = w.heist; return [[H.x, H.y, H.R * 1.42 + 45], [H.lz.x, H.lz.y, 70]].concat(H.pots.map(q => [q.x, q.y, 46]), H.routes.flatMap(r => r.map(q => [q.x, q.y, 46]))); },
  solid: w => { const H = w.heist; return [[H.vault.x, H.vault.y, 44], [H.con.x, H.con.y, 9]].concat(H.yard.map(q => [q.x, q.y, 15])); },
  carried: w => w.heist.L && w.heist.L.carried ? w.heist.L : null,
  busy: w => !!w.heist.al && (w.heist.st === 'run' || w.heist.st === 'grab' || w.heist.al.s > 1 || !!w.heist.job || hsNear(w.heist, G.player, 420)),
  done: w => w.heist.st === 'done', done3: w => Math.min(1, w.heist.got / (w.heist.need || 3)) + (w.heist.st === 'run' || w.heist.st === 'grab' ? 1 : 0),
  win: w => { const H = w.heist; H.st = 'done'; H.got = H.need; Object.assign(H.L, { carried: false, car: null, gone: true, out: true }); H.job = null; H.sq.length = 0; H.al.s = 0; H.vault.open = true; for (const b of H.bear) b.plate.got = true; },
  cards: hsCards, points: hsPoints, draw: hsDraw, marks: hsMarks, lights: hsLights, bot: hsBot,
  sheets: (w, L) => L.push('prop-vault', 'mech-rover', 'mech-rgun', 'mech-driver', 'mech-wheel'),
  short: w => { const H = w.heist; return 'LEDGER ' + (H.st === 'done' ? '✓' : H.st === 'plates' ? Math.min(H.got, H.need) + '/' + H.need + ' PLATES' : H.st === 'run' ? 'TO THE PAD' : 'VAULT OPEN'); },
  stat: w => ['Key plates', (w.heist.got || 0) + ' / ' + (w.heist.need || 3)],
  brief: (w, objRow) => { hsIcons(); return objRow('o', 'heist', 'Rob the vault', 'Take the key plates from the ledger bearers · Rob the vault, quietly or not · Outrun the hunters to the pad'); },
  icon: (cls, text) => /BLACK LEDGER/.test(text) ? 'heist' : /VAULT GUARD/.test(text) ? 'heistal' : null,
  mini: (w, c, k, pulse) => hsMini(w, c, k, pulse), tactical: (w, c, ox, oy, k, label, pulse) => hsMini(w, c, k, pulse, ox, oy),
});
