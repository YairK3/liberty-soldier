/* ===================== planet terrain, round-6 hazards and boosters ===================== */
/*
  Terrain patches: genTerrain(w, level) (end of genWorld, own RNG so nothing else moves) adds w.terr, blobs of mud, shallow
  water or deep snow by biome (TERR_BY_BIOME), baked into the ground tiles by bakeTerrain (07-art hook). They slow the soldier
  (terrSpeed) and small bugs (terrBugMul), leave deeper prints (terrFoot) or ripples. On cryo maps it also places w.vents.
  Hazards (HAZARDS in 02-data, run from updateHazard2): fire whirls (TERR.whirls wander, burn, leave G.fires), acid rain
  (G.hz.t / G.hz.on cycle with a warning, hurts in the open: rainShelter), cryo geysers (TERR.gey: idle, hiss, burst, chill).
  Boosters: surefoot, lastwind (lastWind), muffle (alertPatrol), sense (terrMini/terrLights), pilot (startExtraction), rush (useStim).
*/
const TERR_KIND = {
  mud: { name: 'Mud', slow: 0.68, bug: 0.75, foot: { r: 8, c: 'rgba(20,11,4,.7)' }, tip: 'Mud: slow going' },
  water: { name: 'Shallows', slow: 0.74, bug: 0.7, foot: false, tip: 'Shallow water: slow going, but it puts out fire' },
  snow: { name: 'Deep snow', slow: 0.62, bug: 0.72, foot: { r: 10, c: 'rgba(58,84,128,.75)' }, tip: 'Deep snow: slow going' },
};
const TERR_BY_BIOME = { spores: ['mud', 'water', 'water'], ash: ['mud'], snow: ['snow'] };
const TERR = { grid: null, gw: 0, gh: 0, cell: 400, here: null, ft: 0, ripples: [], whirls: [], gey: [], exposed: false, rainK: 0, drops: [], burnMsg: 0, told: {} };
const GEY_R = 95, WHIRL_R = 30;

/* ---------- world generation (own RNG) ---------- */
function genTerrain(w, level) {
  const r = mulberry32((level * 92821 + 3301) >>> 0), W = w.W, H = w.H, kinds = TERR_BY_BIOME[w.pal.weather] || TERR_BY_BIOME.ash;
  const keep = [{ x: w.start.x, y: w.start.y, r: 380 }, { x: w.extract.x, y: w.extract.y, r: 260 }];
  for (const t of w.terminals) keep.push({ x: t.x, y: t.y, r: 170 });
  for (const t of w.sabotage ? w.sabotage.nodes : []) keep.push({ x: t.x, y: t.y, r: 170 }); // fuse rooms (12-mission)
  for (const n of w.nests) keep.push({ x: n.x, y: n.y, r: 260 });
  for (const c of w.caches) keep.push({ x: c.x, y: c.y, r: 50 });
  const clear = (x, y, R) => !keep.some(k => d2(x, y, k.x, k.y) < (k.r + R) ** 2);
  w.terr = [];
  const n = level <= 1 ? 8 : 12 + (level % 5);
  for (let tries = 0; w.terr.length < n && tries < 500; tries++) {
    const R = 90 + r() * 120, x = 200 + r() * (W - 400), y = 200 + r() * (H - 400), k = kinds[(r() * kinds.length) | 0], edge = blobRadii(r, 10, 0.74, 1.1), s = (r() * 1e9) | 0;
    if (!clear(x, y, R) || w.terr.some(o => d2(x, y, o.x, o.y) < (o.R + R + 140) ** 2) || w.rocks.some(rk => d2(x, y, rk.x, rk.y) < (rk.r + 30) ** 2)) continue;
    w.terr.push({ x, y, R, k, edge, s });
  }
  w.vents = [];
  if (w.hazard === 'cryo') {
    for (let tries = 0; w.vents.length < 16 && tries < 600; tries++) {
      const x = 200 + r() * (W - 400), y = 200 + r() * (H - 400), s = (r() * 1e9) | 0;
      if (d2(x, y, w.start.x, w.start.y) < 480 * 480 || !clear(x, y, 60) || w.vents.some(v => d2(x, y, v.x, v.y) < 440 * 440) || w.rocks.some(rk => d2(x, y, rk.x, rk.y) < (rk.r + 50) ** 2)) continue;
      w.vents.push({ x, y, s });
    }
  }
}
function inPatch(t, x, y) { // inside the smooth blob (a little inside its control points)
  const dx = x - t.x, dy = y - t.y, dd = dx * dx + dy * dy;
  if (dd > (t.R * 1.1) ** 2) return false;
  const n = t.edge.length, f = ((Math.atan2(dy, dx) / TAU + 1) % 1) * n, i = f | 0, j = (i + 1) % n, rr = t.R * lerp(t.edge[i], t.edge[j], f - i) * 0.92;
  return dd < rr * rr;
}
function terrAt(x, y) {
  const g = TERR.grid; if (!g || x < 0 || y < 0) return null;
  const cx = (x / TERR.cell) | 0, cy = (y / TERR.cell) | 0;
  if (cx >= TERR.gw || cy >= TERR.gh) return null;
  const list = g[cx + cy * TERR.gw];
  for (let i = 0; i < list.length; i++) if (inPatch(list[i], x, y)) return list[i];
  return null;
}

/* ---------- mission start ---------- */
function terrStart() {
  const w = G.world, p = G.player, C = TERR.cell;
  TERR.ripples.length = 0; TERR.whirls.length = 0; TERR.here = null; TERR.exposed = false; TERR.rainK = 0; TERR.burnMsg = 0; TERR.told = {};
  TERR.grid = null;
  if (w.terr && w.terr.length) {
    TERR.gw = Math.ceil(w.W / C); TERR.gh = Math.ceil(w.H / C);
    const g = []; for (let i = 0; i < TERR.gw * TERR.gh; i++) g.push([]);
    for (const t of w.terr) {
      const x0 = clamp(Math.floor((t.x - t.R * 1.1) / C), 0, TERR.gw - 1), x1 = clamp(Math.floor((t.x + t.R * 1.1) / C), 0, TERR.gw - 1);
      const y0 = clamp(Math.floor((t.y - t.R * 1.1) / C), 0, TERR.gh - 1), y1 = clamp(Math.floor((t.y + t.R * 1.1) / C), 0, TERR.gh - 1);
      for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) g[gx + gy * TERR.gw].push(t);
    }
    TERR.grid = g;
  }
  TERR.gey = (w.vents || []).map(v => ({ x: v.x, y: v.y, st: 0, t: 3 + Math.random() * 10, hitP: false }));
  p.burnT = 0; p.chillT = 0; p.rushT = 0;
  const h = G.hz;
  if (h && h.k === 'firewhirl') { const n = (w.pal.weather === 'ash' ? 4 : 2) + (G.level >= 8 ? 1 : 0); for (let i = 0; i < n; i++) spawnWhirl(i < 1 ? 700 : 1000); }
  if (h && h.k === 'acidrain') { h.t = rand(35, 50); h.on = 0; h.warned = false; }
}
function spawnWhirl(minD) {
  const w = G.world, p = G.player;
  for (let k = 0; k < 40; k++) {
    const a = Math.random() * TAU, d = rand(minD, minD + 700), x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
    if (x < 150 || y < 150 || x > w.W - 150 || y > w.H - 150 || d2(x, y, w.start.x, w.start.y) < 600 * 600) continue;
    TERR.whirls.push({ x, y, vx: 0, vy: 0, tx: x, ty: y, rt: 0, ft: Math.random(), ph: Math.random() * TAU, r: WHIRL_R });
    return;
  }
}

/* ---------- every frame: terrain under the soldier, burning, chill, boosters ---------- */
function ripple(x, y, r, col, max) { if (TERR.ripples.length > 60) TERR.ripples.shift(); TERR.ripples.push({ x, y, r, t: 0, max: max || 0.9, col: col || '210,230,220' }); }
function updateTerrain(dt) {
  const p = G.player;
  for (let i = TERR.ripples.length - 1; i >= 0; i--) { const q = TERR.ripples[i]; q.t += dt; if (q.t >= q.max) TERR.ripples.splice(i, 1); }
  if (p.dead || p.dropT > 0) { p.burnT = p.chillT = p.rushT = 0; TERR.here = null; TERR.exposed = false; return; }
  const air = (p.jumpT || 0) > 0 || p.mech || p.car;
  const on = air ? null : terrAt(p.x, p.y);
  TERR.here = on;
  if (on && !TERR.told[on.k] && !G.tut) { TERR.told[on.k] = 1; msg(TERR_KIND[on.k].tip + (hasBooster('surefoot') ? ' (Sure Footing: not for you)' : ''), '#cfd8e0'); }
  if (on && Math.hypot(p.vx, p.vy) > 30 && !(G.t - p.mvStepT < 0.5)) { // ripples in water, splashes in mud, puffs in snow (on foot they come with each footfall: moveSplash, 04n-move)
    TERR.ft -= dt;
    if (TERR.ft <= 0) {
      TERR.ft = on.k === 'water' ? 0.17 : 0.24;
      if (on.k === 'water') { ripple(p.x, p.y + 4, 4); if (Math.random() < 0.5) part(p.x + rand(-6, 6), p.y + 4, rand(-30, 30), rand(-50, -20), 0.35, 2, 'rgba(200,225,215,.7)', 0.9); }
      else if (on.k === 'mud') { for (let k = 0; k < 2; k++) part(p.x + rand(-5, 5), p.y + 5, rand(-40, 40), rand(-40, 0), 0.4, 2.2, 'rgba(50,34,18,.85)', 0.88); }
      else { const q = part(p.x + rand(-5, 5), p.y + 6, rand(-25, 25), rand(-30, -8), 0.7, 4, 'rgba(235,242,255,.6)', 0.92, 6); q.kind = 3; }
    }
  }
  if (p.burnT > 0) {
    if (on && (on.k === 'water' || on.k === 'snow')) { p.burnT = 0; msg('Fire out', '#9fd8ff'); for (let k = 0; k < 8; k++) { const q = part(p.x + rand(-8, 8), p.y, rand(-20, 20), -rand(30, 60), 1, 6, 'rgba(220,220,220,.45)', 0.95, 10); q.kind = 3; } AU.play('hiss', 0, p.x, p.y); }
    else {
      p.burnT -= dt * (p.diveT > 0 || p.proneT > 0 ? 5 : 1); // dive to roll it out
      G.hitBy = 'a fire whirl'; hurtPlayer(12 * dt, true); G.hitBy = null;
      G.stat.fire = Math.max(G.stat.fire || 0, 0.45);
      if (Math.random() < dt * 30) part(p.x + rand(-7, 7), p.y + rand(-6, 6), rand(-15, 15), -rand(40, 80), rand(0.25, 0.45), rand(3, 6), Math.random() < 0.5 ? '#ff9a3a' : '#ffd25a', 0.9);
      AU.loop('fire', 0.7, p.x, p.y);
    }
  }
  if (p.chillT > 0) {
    p.chillT -= dt; G.stat.cold = Math.max(G.stat.cold || 0, Math.min(0.7, p.chillT * 0.25)); p.stam = Math.max(0, p.stam - dt * 0.08);
    if (Math.random() < dt * 12) part(p.x + rand(-8, 8), p.y + rand(-8, 4), rand(-10, 10), -rand(5, 20), 0.6, 2, 'rgba(210,240,255,.9)', 0.9);
  }
  if (p.rushT > 0) { p.rushT -= dt; p.stam = 1; if (Math.random() < dt * 14 && Math.hypot(p.vx, p.vy) > 60) part(p.x, p.y + 4, -p.vx * 0.1, -p.vy * 0.1, 0.35, 2.5, 'rgba(120,255,150,.6)', 0.9); }
}
function terrSpeed(p) {
  const sure = hasBooster('surefoot');
  let m = 1;
  if (TERR.here && !sure) m *= TERR_KIND[TERR.here.k].slow;
  if (p.chillT > 0) m *= sure ? 0.75 : 0.5;
  if (p.rushT > 0) m *= 1.2;
  if (p.snareT > 0) m *= LGT.slow; if (p.mireT > 0 && !sure) m *= LGT.mire; // Legato strand and resin (04o-legato)
  return m;
}
function terrBugMul(a) { const t = terrAt(a.x, a.y); return t ? TERR_KIND[t.k].bug : 1; }
function terrFoot(p) { return TERR.here ? TERR_KIND[TERR.here.k].foot : null; }
function lastWind(p, dt) { // Last Wind booster: sprint on an empty tank by burning health, never below 25
  if (!hasBooster('lastwind') || p.hp <= 25) return false;
  p.hp = Math.max(25, p.hp - 7 * dt); p.calmT = 0;
  if (Math.random() < dt * 6) part(p.x, p.y - 4, rand(-10, 10), -rand(10, 25), 0.5, 2.5, 'rgba(255,110,90,.6)', 0.92);
  return true;
}

/* ---------- hazards (called from updateHazard; return true when handled) ---------- */
function updateHazard2(h, dt) {
  if (h.k === 'firewhirl') { updateWhirls(dt); return true; }
  if (h.k === 'acidrain') { updateRain(h, dt); return true; }
  if (h.k === 'cryo') { updateGeysers(dt); return true; }
  return false;
}
function updateWhirls(dt) {
  const w = G.world, p = G.player, alive = !p.dead && p.dropT <= 0, A = G.aliens, lo = SAVE.gfx === 'low';
  for (const wh of TERR.whirls) {
    wh.rt -= dt; wh.ph += dt;
    if (wh.rt <= 0 || d2(wh.x, wh.y, wh.tx, wh.ty) < 60 * 60) { // pick a new spot to wander to, often somewhere near the soldier
      wh.rt = rand(9, 16);
      const near = Math.random() < 0.6, a = Math.random() * TAU, d = rand(200, 1300);
      wh.tx = clamp(near ? p.x + Math.cos(a) * d : rand(200, w.W - 200), 150, w.W - 150); wh.ty = clamp(near ? p.y + Math.sin(a) * d : rand(200, w.H - 200), 150, w.H - 150);
    }
    const dx = wh.tx - wh.x, dy = wh.ty - wh.y, dl = Math.hypot(dx, dy) || 1, wob = Math.sin(wh.ph * 0.8) * 30;
    const k = 1 - Math.exp(-dt * 0.9);
    wh.vx = lerp(wh.vx, dx / dl * 60 - dy / dl * wob, k); wh.vy = lerp(wh.vy, dy / dl * 60 + dx / dl * wob, k);
    wh.x += wh.vx * dt; wh.y += wh.vy * dt;
    wh.ft -= dt;
    if (wh.ft <= 0) { wh.ft = 0.8; G.fires.push({ x: wh.x + rand(-8, 8), y: wh.y + rand(-8, 8), r: 30, life: 5, max: 5, src: 'a fire whirl' }); }
    const camD = d2(wh.x, wh.y, G.cam.x, G.cam.y);
    AU.loop('fire', 1.3, wh.x, wh.y);
    if (camD < 1300 * 1300 && !g25On() && Math.random() < dt * (lo ? 10 : 24)) { // embers and smoke spun off the top
      const q = part(wh.x + rand(-12, 12), wh.y - rand(30, 120), rand(-60, 60) + wh.vx, -rand(40, 110), rand(0.5, 1.1), rand(1.2, 2.2), Math.random() < 0.5 ? '#ffb050' : '#ff7a2a', 0.96); q.kind = 7;
      if (Math.random() < 0.3) { const s = part(wh.x + rand(-10, 10), wh.y - 140, G.wind.x * 2 + rand(-10, 10), -rand(20, 40), rand(2.5, 4), 14, 'rgba(40,32,28,.3)', 0.985, 18); s.kind = 3; }
    }
    // touch: sets the soldier and bugs alight
    if (alive && d2(wh.x, wh.y, p.x, p.y) < (wh.r + p.r) ** 2) {
      G.hitBy = 'a fire whirl'; hurtPlayer(18 * dt, true, wh.x, wh.y); G.hitBy = null;
      if (!p.mech && !p.car) {
        if (p.burnT <= 0 && G.t > TERR.burnMsg) { TERR.burnMsg = G.t + 6; msg('You\'re on fire! Dive, or find water or snow', '#ff8a3a'); AU.play('flameon', 0, p.x, p.y); }
        p.burnT = 3.5;
      }
    }
    queryAliens(wh.x, wh.y, wh.r + ALIEN_REACH);
    G.ally = true;
    for (let n = 0; n < nearN; n++) { const a = A[NEAR[n]]; if (a.hp > 0 && !a.d.fly && d2(wh.x, wh.y, a.x, a.y) < (wh.r + a.r) ** 2) { a.burn = Math.max(a.burn || 0, 4); damageAlien(a, 25 * dt, 0, 0, true); } }
    G.ally = false;
  }
}
function rainShelter(p) { // big rocks, a shield dome, a bunker or the walker's cockpit keep the rain off
  if (p.mech) return true;
  for (const s of G.shields) if (d2(p.x, p.y, s.x, s.y) < s.r * s.r) return true;
  const rs = rocksAt(p.x, p.y);
  for (let i = 0; i < rs.length; i++) { const rk = rs[i]; if (rk.r >= 30 && d2(p.x, p.y, rk.x, rk.y) < (rk.r + 28) ** 2) return true; }
  for (const pr of G.world.props) if (pr.kind === 'bunker' && d2(p.x, p.y, pr.x, pr.y) < 45 * 45) return true;
  return false;
}
function updateRain(h, dt) {
  const p = G.player, alive = !p.dead && p.dropT <= 0, col = HAZARDS.acidrain.col;
  TERR.rainK = clamp(TERR.rainK + (h.on > 0 ? dt / 2.5 : -dt / 3), 0, 1);
  if (h.on > 0) {
    h.on -= dt;
    TERR.exposed = alive && !rainShelter(p);
    if (TERR.exposed) {
      G.hitBy = 'acid rain'; hurtPlayer(2.4 * dt * TERR.rainK, true); G.hitBy = null; G.stat.acid = Math.max(G.stat.acid || 0, 0.5);
      if (Math.random() < dt * 10) part(p.x + rand(-8, 8), p.y + rand(-8, 4), rand(-8, 8), -rand(10, 25), 0.5, 2, 'rgba(200,250,90,.8)', 0.9); // sizzle
    }
    AU.loop('gas', 0.35 * TERR.rainK);
    if (Math.random() < dt * (SAVE.gfx === 'low' ? 12 : 30) * TERR.rainK) { const hw = VW / 2 / SCALE, hh = VH / 2 / SCALE / V25.KY; ripple(G.cam.x + rand(-hw, hw), G.cam.y + rand(-hh, hh), 2.5, '190,240,90', 0.45); }
    if (h.on <= 0) { h.t = rand(55, 85); h.warned = false; TERR.exposed = false; msg('Acid rain passed', col); }
  } else {
    h.t -= dt; TERR.exposed = false;
    if (h.t <= 0) { h.on = 22; msg('Acid rain! Get under cover', col); AU.play('alarm'); }
    else if (h.t <= 8 && !h.warned) { h.warned = true; msg('Acid rain in 8 s: find cover by big rocks or a shield dome', col); AU.play('beep'); }
  }
}
function updateGeysers(dt) {
  const p = G.player, alive = !p.dead && p.dropT <= 0, A = G.aliens;
  for (const g of TERR.gey) {
    g.t -= dt;
    const near = d2(g.x, g.y, G.cam.x, G.cam.y) < 1200 * 1200, puffs = near && !g25On(); // 2.5D: 08j-hazard25
    if (g.st === 0) {
      if (puffs && Math.random() < dt * 1.5) { const q = part(g.x + rand(-6, 6), g.y, rand(-6, 6), -rand(10, 25), 1.6, 6, 'rgba(220,240,255,.25)', 0.97, 10); q.kind = 3; }
      if (g.t <= 0) { g.st = 1; g.t = 1.6; if (near) AU.play('hiss', 0, g.x, g.y); }
    } else if (g.st === 1) { // hissing: the warning ring fills
      if (puffs && Math.random() < dt * 14) { const q = part(g.x + rand(-10, 10), g.y, rand(-20, 20), -rand(20, 50), 1, 7, 'rgba(225,245,255,.4)', 0.95, 10); q.kind = 3; }
      if (g.t <= 0) { g.st = 2; g.t = 1.1; g.hitP = false; if (near) { AU.play('vent', 0, g.x, g.y); if (puffs) for (let k = 0; k < 14; k++) { const a = Math.random() * TAU, q = part(g.x, g.y, Math.cos(a) * rand(80, 200), Math.sin(a) * rand(80, 200) - 40, rand(0.8, 1.4), rand(8, 14), 'rgba(225,245,255,.5)', 0.9, 16); q.kind = 3; } }
        queryAliens(g.x, g.y, GEY_R + ALIEN_REACH); G.ally = true;
        for (let n = 0; n < nearN; n++) { const a = A[NEAR[n]]; if (a.hp > 0 && !a.d.fly && d2(g.x, g.y, a.x, a.y) < (GEY_R + a.r) ** 2) { a.slow = Math.max(a.slow || 0, 3); a.burn = 0; damageAlien(a, 30, 0, 0, true); } }
        G.ally = false;
      }
    } else {
      if (alive && !p.mech && d2(g.x, g.y, p.x, p.y) < (GEY_R + p.r) ** 2) {
        if (!g.hitP) { g.hitP = true; G.hitBy = 'a cryo geyser'; hurtPlayer(10, true, g.x, g.y); G.hitBy = null; if (p.chillT <= 0) msg('Frozen! You\'re slowed', '#8fe0ff'); }
        p.chillT = 4; p.burnT = 0;
      }
      if (g.t <= 0) { g.st = 0; g.t = rand(7, 13); }
    }
  }
}
function hazardNote(h) { // the hazard card line under the objectives
  const p = G.player;
  if (h.k === 'acidrain') return h.on > 0 ? { t: 'Rain ' + Math.ceil(h.on) + ' s · ' + (TERR.exposed ? 'EXPOSED' : 'sheltered'), act: true } : h.t <= 8 ? { t: 'Rain in ' + Math.ceil(h.t) + ' s', act: true } : { t: '', act: false };
  if (h.k === 'firewhirl') return { t: p.burnT > 0 ? 'On fire!' : '', act: p.burnT > 0 };
  if (h.k === 'cryo') return { t: p.chillT > 0 ? 'Frozen!' : '', act: p.chillT > 0 };
  return null;
}

/* ---------- drawing ---------- */
function bakeTerrain(g, w, near, lay) { // lay: the layered ground (07k) already laid mud, water and powder snow as materials // into the ground tiles (07-art): cheap, drawn once per tile
  const pal = w.pal, dirt = hexRgb(pal.dirt || '#5a4a38');
  for (const t of w.terr) {
    if (!near(t.x, t.y, t.R * 1.3)) continue;
    const x = t.x, y = t.y, R = t.R, e = t.edge, rr = mulberry32(t.s);
    if (lay) { if (t.k === 'water') bakeReeds(g, t, rr); continue; }
    if (t.k === 'mud') {
      const mc = pal.weather === 'ash' ? [40, 36, 36] : mulC(dirt, 0.55);
      smoothBlob(g, x, y, R * 1.16, e); g.fillStyle = rgbS(mulC(mc, 0.6), 0.22); g.fill(); // damp halo
      smoothBlob(g, x, y, R, e);
      const gr = g.createRadialGradient(x - R * 0.2, y - R * 0.2, R * 0.1, x, y, R); gr.addColorStop(0, rgbS(mulC(mc, 0.8), 0.92)); gr.addColorStop(1, rgbS(mc, 0.82));
      g.fillStyle = gr; g.fill(); g.strokeStyle = rgbS(mulC(mc, 0.45), 0.6); g.lineWidth = 2; g.stroke();
      g.save(); smoothBlob(g, x, y, R, e); g.clip();
      g.lineCap = 'round';
      for (let k = 0; k < 5; k++) { const a = rr() * TAU, l = R * (0.4 + rr() * 0.6), cx = x + (rr() - 0.5) * R, cy = y + (rr() - 0.5) * R; g.strokeStyle = rgbS(mulC(mc, 0.5), 0.5); g.lineWidth = 3 + rr() * 3; g.beginPath(); g.moveTo(cx - Math.cos(a) * l / 2, cy - Math.sin(a) * l / 2); g.quadraticCurveTo(cx + rr() * 20, cy + rr() * 20, cx + Math.cos(a) * l / 2, cy + Math.sin(a) * l / 2); g.stroke(); } // ruts
      for (let k = 0; k < 7; k++) { const px = x + (rr() - 0.5) * R * 1.4, py = y + (rr() - 0.5) * R * 1.4, s = 6 + rr() * 16; g.fillStyle = rgbS(mulC(mc, 0.55), 0.7); g.beginPath(); g.ellipse(px, py, s, s * 0.6, rr(), 0, TAU); g.fill(); g.fillStyle = 'rgba(200,190,170,.2)'; g.beginPath(); g.ellipse(px - s * 0.25, py - s * 0.2, s * 0.45, s * 0.18, -0.4, 0, TAU); g.fill(); } // wet puddles with a sheen
      g.restore();
    } else if (t.k === 'water') {
      smoothBlob(g, x, y, R * 1.14, e); g.fillStyle = rgbS(mulC(dirt, 0.5), 0.55); g.fill(); // muddy shore
      smoothBlob(g, x, y, R, e);
      const gr = g.createRadialGradient(x, y, R * 0.1, x, y, R); gr.addColorStop(0, 'rgba(38,66,62,.92)'); gr.addColorStop(0.75, 'rgba(58,88,74,.88)'); gr.addColorStop(1, 'rgba(92,110,80,.8)');
      g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(190,210,170,.35)'; g.lineWidth = 1.5; g.stroke();
      g.save(); smoothBlob(g, x, y, R, e); g.clip();
      g.strokeStyle = 'rgba(200,230,215,.16)'; g.lineWidth = 2.5; g.lineCap = 'round';
      for (let k = 0; k < 6; k++) { const px = x + (rr() - 0.6) * R, py = y + (rr() - 0.6) * R, l = 20 + rr() * 40; g.beginPath(); g.moveTo(px, py); g.lineTo(px + l, py - l * 0.35); g.stroke(); } // sky glints
      g.restore();
      g.strokeStyle = 'rgba(120,130,60,.8)'; g.lineWidth = 1.4;
      for (let k = 0; k < 12; k++) { const a = rr() * TAU, i = ((a / TAU) * e.length) | 0, d = R * e[i] * 0.9, bx = x + Math.cos(a) * d, by = y + Math.sin(a) * d; for (let j = 0; j < 3; j++) { g.beginPath(); g.moveTo(bx + j * 2, by); g.lineTo(bx + j * 2 + (rr() - 0.5) * 6, by - 8 - rr() * 8); g.stroke(); } } // reeds
    } else { // deep snow
      smoothBlob(g, x + 5, y + 8, R * 1.02, e); g.fillStyle = 'rgba(60,92,132,.28)'; g.fill(); // blue lee shadow
      smoothBlob(g, x, y, R, e);
      const gr = g.createRadialGradient(x - R * 0.3, y - R * 0.35, R * 0.1, x, y, R); gr.addColorStop(0, 'rgba(252,254,255,.96)'); gr.addColorStop(1, 'rgba(206,222,242,.9)');
      g.fillStyle = gr; g.fill(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.stroke();
      g.save(); smoothBlob(g, x, y, R, e); g.clip();
      for (let k = 0; k < 6; k++) { const px = x + (rr() - 0.5) * R * 1.3, py = y + (rr() - 0.5) * R * 1.3, s = 14 + rr() * 26; g.fillStyle = 'rgba(150,180,215,.22)'; g.beginPath(); g.ellipse(px + s * 0.25, py + s * 0.3, s, s * 0.55, 0.2, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(px, py, s * 0.85, s * 0.45, 0.2, 0, TAU); g.fill(); } // soft lumps
      g.fillStyle = 'rgba(255,255,255,.9)'; for (let k = 0; k < 24; k++) g.fillRect(x + (rr() - 0.5) * R * 1.6, y + (rr() - 0.5) * R * 1.6, 1.4, 1.4); // sparkles
      g.restore();
    }
  }
  if (w.vents) for (const v of w.vents) { // cryo vent: frost fan, ice shards, a dark throat
    if (!near(v.x, v.y, 80)) continue;
    const rr = mulberry32(v.s);
    const fr = g.createRadialGradient(v.x, v.y, 8, v.x, v.y, 72); fr.addColorStop(0, 'rgba(225,245,255,.75)'); fr.addColorStop(1, 'rgba(225,245,255,0)');
    g.fillStyle = fr; g.beginPath(); g.arc(v.x, v.y, 72, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(170,220,250,.8)'; g.lineWidth = 2; g.lineCap = 'round';
    for (let k = 0; k < 10; k++) { const a = rr() * TAU, l = 16 + rr() * 26; g.beginPath(); g.moveTo(v.x + Math.cos(a) * 14, v.y + Math.sin(a) * 10); g.lineTo(v.x + Math.cos(a) * (14 + l), v.y + Math.sin(a) * (10 + l * 0.7)); g.stroke(); }
    g.fillStyle = 'rgba(70,100,130,.9)'; g.beginPath(); g.ellipse(v.x, v.y, 17, 12, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(12,22,34,.95)'; g.beginPath(); g.ellipse(v.x, v.y + 1, 12, 8, 0, 0, TAU); g.fill();
    g.fillStyle = 'rgba(120,210,255,.55)'; g.beginPath(); g.ellipse(v.x, v.y + 2, 6, 3.5, 0, 0, TAU); g.fill();
  }
}
function bakeReeds(g, t, rr) { // short reeds standing in the shallows along a pond's edge, each with a thin shadow
  const e = t.edge, n = e.length; g.lineCap = 'round';
  for (let k = 0; k < 16; k++) {
    const a = rr() * TAU, f = ((a / TAU) * n), i = f | 0, R = t.R * lerp(e[i % n], e[(i + 1) % n], f - i) * 0.92, d = R * (0.8 + rr() * 0.16), bx = t.x + Math.cos(a) * d, by = t.y + Math.sin(a) * d;
    for (let j = 0; j < 4; j++) { const ox = (rr() - 0.5) * 9, oy = (rr() - 0.5) * 7, l = 6 + rr() * 8, lean = (rr() - 0.5) * 5;
      g.strokeStyle = 'rgba(10,14,12,.35)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(bx + ox, by + oy); g.lineTo(bx + ox + l * 0.7, by + oy + l * 0.55); g.stroke();
      g.strokeStyle = rr() < 0.5 ? 'rgba(104,108,62,.9)' : 'rgba(78,88,52,.9)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(bx + ox, by + oy); g.lineTo(bx + ox + lean, by + oy - l); g.stroke(); }
  }
}
function drawTerrainUnder(vis) { // world space, under the bugs: ripples and the geyser warning rings
  if (TERR.ripples.length) {
    ctx.lineWidth = 1.3;
    for (const q of TERR.ripples) {
      if (!vis(q.x, q.y, 30)) continue;
      const f = q.t / q.max, r = q.r + f * 22;
      ctx.strokeStyle = 'rgba(' + q.col + ',' + (0.55 * (1 - f)) + ')'; ctx.beginPath(); ctx.ellipse(q.x, q.y, r, r * 0.55, 0, 0, TAU); ctx.stroke();
    }
  }
  for (const g of TERR.gey) {
    if (g.st === 0 || !vis(g.x, g.y, GEY_R + 10)) continue;
    const f = g.st === 1 ? 1 - g.t / 1.6 : 1, up = v25Lift(groundZ(g.x, g.y)); if (up) { ctx.save(); ctx.translate(0, up); }
    ctx.strokeStyle = 'rgba(150,225,255,' + (g.st === 1 ? 0.35 + 0.4 * Math.abs(Math.sin(G.t * 10)) : 0.25) + ')'; ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.arc(g.x, g.y, GEY_R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(170,230,255,' + (g.st === 2 ? 0.22 : 0.12) + ')'; ctx.beginPath(); ctx.arc(g.x, g.y, GEY_R * f, 0, TAU); ctx.fill(); if (up) ctx.restore();
  }
}
function drawWhirl(wh) {
  const x = wh.x, y = wh.y, t = wh.ph, H = 160, N = 16;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.75; ctx.drawImage(lightSprite('255,110,30'), x - 80, y - 44, 160, 88); ctx.globalAlpha = 1; // the glow it throws on the ground
  for (let i = 0; i < N; i++) { // a twisting column of flame, hot at the base, smoky red at the top
    const f = i / N, yy = y - f * H, xx = x + Math.sin(t * 2.3 + f * 5) * (5 + f * 16), rx = 12 + f * 18 + Math.sin(t * 9 + i) * 2;
    const c = f < 0.25 ? '255,225,140' : f < 0.6 ? '255,140,40' : '200,60,20';
    ctx.fillStyle = 'rgba(' + c + ',' + ((1 - f) * 0.45 + 0.08) + ')'; ctx.beginPath(); ctx.ellipse(xx, yy, rx, rx * 0.42, 0, 0, TAU); ctx.fill();
  }
  ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (let arm = 0; arm < 3; arm++) { // bright spiral streaks
    ctx.strokeStyle = 'rgba(255,215,120,.55)'; ctx.beginPath();
    for (let i = 0; i <= 12; i++) { const f = i / 12, yy = y - f * H, xx = x + Math.sin(t * 2.3 + f * 5) * (5 + f * 16), rx = 12 + f * 18, a = t * 7 + f * 9 + arm * TAU / 3, px = xx + Math.cos(a) * rx, py = yy + Math.sin(a) * rx * 0.42; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
    ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.lineCap = 'butt';
}
function drawHazardOver(vis) { // world space, over the bugs: fire whirls and geyser bursts
  if (g25On()) return; // 08j-hazard25
  for (const wh of TERR.whirls) if (vis(wh.x, wh.y - 80, 120)) drawWhirl(wh);
  for (const g of TERR.gey) {
    if (g.st !== 2 || !vis(g.x, g.y - 60, 120)) continue;
    const f = clamp(g.t / 1.1, 0, 1), up = Math.sin((1 - f) * Math.PI) * 0.8 + 0.2, H = 150 * up;
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 12; i++) { const k = i / 12, rx = 14 + k * 26 * up; ctx.fillStyle = 'rgba(190,235,255,' + (0.3 * (1 - k) * f + 0.05) + ')'; ctx.beginPath(); ctx.ellipse(g.x + Math.sin(G.t * 6 + i) * 3, g.y - k * H, rx, rx * 0.45, 0, 0, TAU); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
  }
}
function terrLights(L, E) {
  if (!g25On()) for (const wh of TERR.whirls) { const fl = 0.85 + 0.15 * Math.sin(G.t * 17 + wh.ph); L(wh.x, wh.y - 20, 340, '255,120,40', 0.9 * fl); E(wh.x, wh.y - 50, 80, '255,170,70', 0.9 * fl); E(wh.x, wh.y - 120, 50, '255,110,40', 0.6); }
  if (!g25On()) for (const g of TERR.gey) if (g.st) L(g.x, g.y, g.st === 2 ? 200 : 110, '150,220,255', g.st === 2 ? 0.7 : 0.35);
  if (hasBooster('sense')) { const p = G.player; for (const sm of G.world.samples) if (!sm.taken && d2(sm.x, sm.y, p.x, p.y) < 900 * 900) E(sm.x, sm.y, 26, sm.rare ? '255,150,50' : '120,255,140', 0.6 + 0.3 * Math.sin(G.t * 4)); }
}
function terrMini(m, k) { // minimap: nearby samples (Sample Sense booster) and fire whirls
  const p = G.player, w = G.world;
  if (hasBooster('sense')) for (const sm of w.samples) if (!sm.taken && d2(sm.x, sm.y, p.x, p.y) < 900 * 900) { m.fillStyle = sm.rare ? '#ffa040' : '#7dff8a'; miniDiamond(m, sm.x * k, sm.y * k, 2.5); m.fill(); }
  for (const wh of TERR.whirls) { m.fillStyle = 'rgba(255,120,40,' + (0.6 + 0.4 * Math.sin(G.t * 6)) + ')'; m.beginPath(); m.arc(wh.x * k, wh.y * k, 2.5, 0, TAU); m.fill(); }
}
function drawHazardScreen(dt, hi) { // screen space: acid rain streaks, tint and the HUD warning
  const h = G.hz;
  if (!h || h.k !== 'acidrain' || G.tut || G.state !== 'play') return;
  const k = TERR.rainK;
  if (k > 0.01 && !g25On()) {
    const n = Math.round((hi ? 170 : 80) * k), D = TERR.drops, sl = 0.25 + (G.wind ? G.wind.x * 0.004 : 0);
    while (D.length < n) D.push({ x: Math.random() * VW, y: Math.random() * VH, l: rand(14, 30), s: rand(700, 1000) });
    ctx.fillStyle = 'rgba(110,150,30,' + 0.1 * k + ')'; ctx.fillRect(0, 0, VW, VH);
    ctx.strokeStyle = 'rgba(215,255,120,' + 0.6 * k + ')'; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const d = D[i]; d.y += d.s * dt; d.x += d.s * sl * dt;
      if (d.y > VH) { d.y = -d.l; d.x = Math.random() * (VW + 200) - 200; }
      if (d.x > VW) d.x -= VW + 100;
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * sl, d.y - d.l);
    }
    ctx.stroke();
  }
  // the warning banner before it starts, then EXPOSED / SHELTERED while it falls
  const warn = h.on <= 0 && h.t <= 8, cxp = VW / 2, y = Math.max(150, VH * 0.27); // below the message lines
  if (!warn && !(h.on > 0)) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (warn) {
    const fl = Math.sin(G.t * 8) > -0.3;
    ctx.fillStyle = 'rgba(20,26,8,.72)'; ctx.fillRect(cxp - 210, y - 24, 420, 50);
    ctx.strokeStyle = fl ? '#d8ff5a' : '#7a9a2a'; ctx.lineWidth = 2; ctx.strokeRect(cxp - 210, y - 24, 420, 50);
    ctx.fillStyle = fl ? '#e8ff7a' : '#b6e04a'; ctx.font = '700 22px "Barlow Condensed", sans-serif'; ctx.fillText('⚠ ACID RAIN IN ' + Math.ceil(h.t) + ' S', cxp, y - 6);
    ctx.fillStyle = '#e6eccf'; ctx.font = '600 14px "Barlow Condensed", sans-serif'; ctx.fillText('Get by a big rock or under a shield dome', cxp, y + 14);
  } else {
    const ex = TERR.exposed, pu = 0.75 + 0.25 * Math.sin(G.t * 9);
    ctx.fillStyle = ex ? 'rgba(60,14,8,.72)' : 'rgba(10,34,18,.65)'; ctx.fillRect(cxp - 120, y - 15, 240, 30);
    ctx.fillStyle = ex ? 'rgba(255,190,160,' + pu + ')' : '#8fe8a0'; ctx.font = '700 18px "Barlow Condensed", sans-serif';
    ctx.fillText(ex ? 'ACID RAIN · EXPOSED' : 'ACID RAIN · SHELTERED', cxp, y + 1);
  }
  ctx.textBaseline = 'alphabetic';
}
