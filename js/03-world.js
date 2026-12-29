/* ===================== world: seeded planet generation and collision ===================== */
const ROCK_CELL = 256;
const ROCK_PAD = 30; // rocks are registered in every cell their box + pad touches, so a single-cell lookup is enough for radii <= pad

function blobRadii(rnd, n, lo, hi) { const r = []; for (let i = 0; i < n; i++) r.push(lo + rnd() * (hi - lo)); return r; }

/* a planet's name: the seeded draw, with the suffix moved on when an earlier planet of the same campaign sector already
   has that name (the war map shows twelve at once; 10b-warmap.js). Pure, memoised. */
const PNAME = new Map();
function planetName(level) {
  level = level | 0;
  if (PNAME.has(level)) return PNAME.get(level);
  const r = mulberry32((level * 2654435761) ^ 0x5eed1234), a = NAME_A[(r() * NAME_A.length) | 0] + NAME_B[(r() * NAME_B.length) | 0], c = (r() * NAME_C.length) | 0;
  const per = typeof CAMP_N !== 'undefined' ? CAMP_N * 2 : 12, first = level - ((((level - 1) % per) + per) % per), taken = new Set();
  for (let L = Math.max(1, first); L < level; L++) taken.add(planetName(L));
  let name = a + ' ' + NAME_C[c];
  for (let k = 1; k < NAME_C.length && taken.has(name); k++) name = a + ' ' + NAME_C[(c + k) % NAME_C.length];
  PNAME.set(level, name);
  return name;
}
function genWorld(level) {
  const rnd = mulberry32((level * 2654435761) ^ 0x5eed1234);
  const W = 3600, H = 3600;
  const pal = PALETTES[(level - 1) % PALETTES.length];
  rnd(); rnd(); rnd(); const name = planetName(level); // the same three draws as always, so the layout never shifts
  const w = { level, W, H, pal, name, rocks: [], terminals: [], nests: [], extract: null, start: null, props: [],
    craters: [], haze: [], cracks: [], pools: [], bones: [], maws: [], pebbles: [] };

  const corners = [[500, 500], [W - 500, 500], [W - 500, H - 500], [500, H - 500]];
  const q = (rnd() * 4) | 0;
  const jitter = () => (rnd() - 0.5) * 300;
  w.start = { x: corners[q][0] + jitter(), y: corners[q][1] + jitter() };
  const e = corners[(q + 2) % 4];
  w.extract = { x: e[0] + jitter(), y: e[1] + jitter(), r: 120 };

  const keyPts = [w.start, w.extract];
  function place(minFromKeys, minFromStart, margin) {
    for (let relax = 0; relax < 6; relax++) {
      const f = 1 - relax * 0.15;
      for (let i = 0; i < 300; i++) {
        const x = margin + rnd() * (W - 2 * margin), y = margin + rnd() * (H - 2 * margin);
        if (d2(x, y, w.start.x, w.start.y) < (minFromStart * f) ** 2) continue;
        let ok = true;
        for (const k of keyPts) if (d2(x, y, k.x, k.y) < (minFromKeys * f) ** 2) { ok = false; break; }
        if (ok) { const p = { x, y }; keyPts.push(p); return p; }
      }
    }
    const p = { x: W / 2 + (rnd() - 0.5) * 400, y: H / 2 + (rnd() - 0.5) * 400 };
    keyPts.push(p); return p;
  }
  for (let i = 0; i < 3; i++) {
    const p = place(750, 700, 300);
    w.terminals.push({ x: p.x, y: p.y, r: 85, progress: 0, active: false, done: false, label: 'ABC'[i] });
  }
  const nNests = Math.min(2 + level, 5); // every nest must die before extraction: 5 at most keeps late missions from being mostly hole-sealing
  for (let i = 0; i < nNests; i++) {
    const p = place(560, 800, 300);
    const hp = 650 + lvlScale(level) * 60;
    const creepR = 230 + rnd() * 70;
    const eggs = [];
    for (let k = 0; k < 5; k++) { const a = rnd() * TAU, r = 80 + rnd() * (creepR - 110); eggs.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, rot: rnd() * TAU }); }
    const veins = [];
    for (let k = 0; k < 7; k++) { // branching glowing veins from the nest outwards
      let a = (k / 7) * TAU + rnd() * 0.6, r = 40;
      const pts = [Math.cos(a) * r, Math.sin(a) * r];
      while (r < creepR - 25) { r += 25 + rnd() * 25; a += (rnd() - 0.5) * 0.7; pts.push(Math.cos(a) * r, Math.sin(a) * r); }
      veins.push(pts);
    }
    const spores = [];
    for (let k = 0; k < 10; k++) { const a = rnd() * TAU, r = 60 + rnd() * (creepR - 80); spores.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, ph: rnd() * TAU }); }
    const holes = [], nh = 3 + ((rnd() * 4) | 0); // a nest is a cluster of bug holes, each closed with explosives
    for (let tries = 0; holes.length < nh && tries < 200; tries++) {
      const a = rnd() * TAU, d = 20 + rnd() * 80, hx = p.x + Math.cos(a) * d, hy = p.y + Math.sin(a) * d;
      if (holes.some(o => d2(o.x, o.y, hx, hy) < 60 * 60)) continue;
      const hhp = 300 + lvlScale(level) * 30;
      holes.push({ x: hx, y: hy, r: 22, hp: hhp, max: hhp, dead: false, flash: 0, rot: rnd() * TAU });
    }
    const stalks = [];
    for (let k = 0; k < 2; k++) { const a = rnd() * TAU, d = 110 + rnd() * 50; stalks.push({ x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, ph: rnd() * TAU }); }
    w.nests.push({ holes, stalks, x: p.x, y: p.y, r: 42, hp, max: hp, dead: false, spawnT: 2 + rnd() * 3, flash: 0, pulse: rnd() * TAU,
      creepR, creepEdge: blobRadii(rnd, 28, 0.86, 1.06), eggs, veins, spores, rot: rnd() * TAU });
  }
  // sinkhole maws (decoration) away from objectives
  for (let i = 0; i < 3; i++) { const p = place(450, 500, 250); w.maws.push({ x: p.x, y: p.y, r: 42, ph: rnd() * TAU }); }
  // acid pools
  for (let i = 0; i < 14; i++) {
    const x = 150 + rnd() * (W - 300), y = 150 + rnd() * (H - 300);
    if (keyPts.some(k => d2(x, y, k.x, k.y) < 260 * 260)) continue;
    const p = { x, y, r: 26 + rnd() * 22, edge: blobRadii(rnd, 12, 0.7, 1.15) };
    w.pools.push(p); keyPts.push({ x, y });
  }

  // props from earlier battles (decoration): wrecked pods, broken sentries, bunkers, a fallen soldier with a flag
  const PROP_KINDS = ['wreckpod', 'wreckpod', 'brokensentry', 'bunker', 'flag', 'brokensentry', 'wreckpod', 'bunker', 'flag'];
  for (let i = 0; i < 16; i++) {
    for (let tries = 0; tries < 40; tries++) {
      const x = 200 + rnd() * (W - 400), y = 200 + rnd() * (H - 400);
      if (keyPts.some(k => d2(x, y, k.x, k.y) < 280 * 280) || w.props.some(o => d2(x, y, o.x, o.y) < 300 * 300)) continue;
      w.props.push({ kind: PROP_KINDS[i % PROP_KINDS.length], x, y, rot: rnd() * TAU });
      break;
    }
  }

  // rocks: angular boulders. Always keep a gap of 70 between rocks so every place stays reachable
  const nRocks = 150 + level * 6;
  for (let i = 0, tries = 0; i < nRocks && tries < 5000; tries++) {
    const r = 22 + rnd() * rnd() * 80;
    const x = 60 + rnd() * (W - 120), y = 60 + rnd() * (H - 120);
    let ok = true;
    for (const k of keyPts) if (d2(x, y, k.x, k.y) < (r + 170) ** 2) { ok = false; break; }
    if (!ok) continue;
    for (const o of w.rocks) if (d2(x, y, o.x, o.y) < (r + o.r + 70) ** 2) { ok = false; break; }
    for (const o of w.props) if (d2(x, y, o.x, o.y) < (r + 90) ** 2) { ok = false; break; }
    if (!ok) continue;
    const sr = mulberry32(((x * 73) ^ (y * 151)) | 0); // shape has its own RNG
    const n = 7 + ((sr() * 3) | 0), rot = sr() * TAU, out = [], top = [];
    const tx = -r * 0.12, ty = -r * 0.16, ts = 0.5 + sr() * 0.2;
    for (let k = 0; k < n; k++) {
      const a = rot + (k / n) * TAU + (sr() - 0.5) * 0.5, rr = r * (0.78 + sr() * 0.34);
      out.push(Math.cos(a) * rr, Math.sin(a) * rr);
      top.push(Math.cos(a + (sr() - 0.5) * 0.3) * rr * ts + tx, Math.sin(a + (sr() - 0.5) * 0.3) * rr * ts + ty);
    }
    w.rocks.push({ x, y, r, out, top });
    i++;
  }

  // ground decoration (no collision)
  for (let i = 0; i < 70; i++) w.craters.push({ x: rnd() * W, y: rnd() * H, r: 28 + rnd() * rnd() * 90, rot: rnd() * TAU });
  for (let i = 0; i < 60; i++) w.haze.push({ x: rnd() * W, y: rnd() * H, r: 250 + rnd() * 450, warm: rnd() < 0.65, a: 0.055 + rnd() * 0.095 });
  for (let i = 0; i < 420; i++) w.pebbles.push({ x: rnd() * W, y: rnd() * H, r: 2 + rnd() * 6, rot: rnd() * TAU });
  for (let i = 0; i < 14; i++) { // glowing lava cracks
    let x = rnd() * W, y = rnd() * H, a = rnd() * TAU;
    const main = [x, y];
    const branches = [];
    const segs = 6 + ((rnd() * 8) | 0);
    for (let k = 0; k < segs; k++) {
      a += (rnd() - 0.5) * 1.1; const l = 40 + rnd() * 60;
      x += Math.cos(a) * l; y += Math.sin(a) * l; main.push(x, y);
      if (rnd() < 0.35) {
        let bx = x, by = y, ba = a + (rnd() < 0.5 ? 1 : -1) * (0.6 + rnd() * 0.6);
        const br = [bx, by];
        for (let j = 0; j < 2 + ((rnd() * 3) | 0); j++) { ba += (rnd() - 0.5) * 0.8; const bl = 25 + rnd() * 40; bx += Math.cos(ba) * bl; by += Math.sin(ba) * bl; br.push(bx, by); }
        branches.push(br);
      }
    }
    const all = main.concat(...branches);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let k = 0; k < all.length; k += 2) { x0 = Math.min(x0, all[k]); x1 = Math.max(x1, all[k]); y0 = Math.min(y0, all[k + 1]); y1 = Math.max(y1, all[k + 1]); }
    w.cracks.push({ lines: [main].concat(branches), x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: Math.max(x1 - x0, y1 - y0) / 2 + 20, ph: rnd() * TAU });
  }
  for (let i = 0; i < 9; i++) w.bones.push({ x: rnd() * W, y: rnd() * H, rot: rnd() * TAU, len: 70 + rnd() * 60, bend: (rnd() - 0.5) * 0.6 });

  // samples (seeded): common ones near nests, rare ones far from the landing zone
  w.samples = [];
  for (const n of w.nests) for (let k = 0; k < 2; k++) { const a = rnd() * TAU, d = 170 + rnd() * 90; w.samples.push({ x: n.x + Math.cos(a) * d, y: n.y + Math.sin(a) * d, rare: false, taken: false }); }
  for (let k = 0, tries = 0; k < 3 && tries < 200; tries++) { const x = 200 + rnd() * (W - 400), y = 200 + rnd() * (H - 400); if (d2(x, y, w.start.x, w.start.y) < 1500 * 1500) continue; w.samples.push({ x, y, rare: true, taken: false }); k++; }
  w.samples.forEach(sm => { for (let k = 0; k < 20 && w.rocks.some(r => d2(sm.x, sm.y, r.x, r.y) < (r.r + 20) ** 2); k++) { sm.x += 25; } });
  // one optional objective per mission: a jamming spore tower (mission 3+) or a black box to carry to extraction
  w.optional = level >= 3 && rnd() < 0.6 ? 'tower' : 'blackbox';
  if (w.optional === 'tower') { const n = w.nests[0], a = rnd() * TAU; w.tower = { x: n.x + Math.cos(a) * 190, y: n.y + Math.sin(a) * 190, r: 26, hp: 1400, max: 1400, dead: false, ph: rnd() * TAU }; }
  else { for (let tries = 0; tries < 200; tries++) { const x = 300 + rnd() * (W - 600), y = 300 + rnd() * (H - 600); if (d2(x, y, w.start.x, w.start.y) < 1200 * 1200 || d2(x, y, w.extract.x, w.extract.y) < 1000 * 1000 || w.rocks.some(r => d2(x, y, r.x, r.y) < (r.r + 40) ** 2)) continue; w.blackbox = { x, y, carried: false, delivered: false }; break; } }

  // supply caches (seeded): crates to find and open with E (ammo, grenades, stims or samples)
  w.caches = [];
  for (let k = 0, tries = 0; k < 6 && tries < 300; tries++) {
    const x = 250 + rnd() * (W - 500), y = 250 + rnd() * (H - 500);
    if (d2(x, y, w.start.x, w.start.y) < 700 * 700 || w.rocks.some(r => d2(x, y, r.x, r.y) < (r.r + 40) ** 2) || w.caches.some(c => d2(x, y, c.x, c.y) < 900 * 900)) continue;
    if (w.nests.some(n => d2(x, y, n.x, n.y) < 300 * 300) || w.terminals.some(t => d2(x, y, t.x, t.y) < 200 * 200)) continue;
    w.caches.push({ x, y, open: false, rot: (rnd() - 0.5) * 0.6 }); k++;
  }
  // planet hazard: none on mission 1; picked by biome (frost worlds never get heat; fire whirls, acid rain and cryo geysers have home biomes)
  const hzKeys = hazardKeys(w.pal.weather);
  w.hazard = level >= 2 ? hzKeys[(rnd() * hzKeys.length) | 0] : null;

  // rock grid
  w.gw = Math.ceil(W / ROCK_CELL); w.gh = Math.ceil(H / ROCK_CELL);
  w.grid = [];
  for (let i = 0; i < w.gw * w.gh; i++) w.grid.push([]);
  w.rocks.forEach(rk => indexRock(w, rk));
  w.faction = factionFor(level); if (w.faction === MACH_ID) machWorld(w, level); else if (w.faction === CODA_ID) codaWorld(w, level); // a second enemy faction (04f-machines)
  genDeco(w, level);
  genEnv(w, level); // time of day and weather (08b-daynight, own RNG)
  genObjectives(w, level); // main objective rotation and extra optionals (06b), own RNG
  genPoi(w, level); // points of interest (06d), own RNG
  mxGen(w, level); // sites, events and extractions from the mission modules (06f), each with its own RNG
  if (typeof genTerrain === 'function') genTerrain(w, level); // mud/water/snow patches and cryo vents (06e), own RNG
  genOutposts(w, level); // enemy installations (06e), own RNG
  genDeckGates(w);
  securePickups(w);
  if (typeof genHeight25 === 'function') genHeight25(w, level); // 2.5D heightfield (04j), own RNG, null unless the 2.5D switch is on
  if (typeof genDress25 === 'function') genDress25(w, level); // 2.5D: debris of old battles (07p-field25), own RNG, nothing in the flat view
  genMarshal(w, level); // the Distrainer and his strongbox (04o), own RNG, moves nothing
  if (typeof genMarks25 === 'function') genMarks25(w, level); // 2.5D landmarks (07t-marks25), own RNG, looks only
  return w;
}

function indexRock(w, rk) {
    const x0 = clamp(Math.floor((rk.x - rk.r - ROCK_PAD) / ROCK_CELL), 0, w.gw - 1), x1 = clamp(Math.floor((rk.x + rk.r + ROCK_PAD) / ROCK_CELL), 0, w.gw - 1);
    const y0 = clamp(Math.floor((rk.y - rk.r - ROCK_PAD) / ROCK_CELL), 0, w.gh - 1), y1 = clamp(Math.floor((rk.y + rk.r + ROCK_PAD) / ROCK_CELL), 0, w.gh - 1);
    for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) w.grid[gx + gy * w.gw].push(rk);
}


function rocksAt(x, y) {
  const w = G.world;
  const gx = clamp((x / ROCK_CELL) | 0, 0, w.gw - 1), gy = clamp((y / ROCK_CELL) | 0, 0, w.gh - 1);
  return w.grid[gx + gy * w.gw];
}
/* push a circle entity out of rocks and keep it inside the world */
/* biome ground features, crater variants and rubble. Own RNG so the seeded map layout above never shifts. */
function genDeco(w, level) {
  const r = mulberry32((level * 40503) ^ 0xdec0ed), W = w.W, H = w.H, kind = w.pal.deco;
  w.scars = []; // lasting scorch, craters and footprints, stamped into the baked ground tiles
  const dc = w.deco = { kind, drifts: [], ice: [], lanes: [], embers: [], tufts: [], resin: [] };
  const clear = (x, y, pad) => { // keep objectives readable
    for (const t of w.terminals) if (d2(x, y, t.x, t.y) < (pad + 120) ** 2) return false;
    if (d2(x, y, w.extract.x, w.extract.y) < (pad + 170) ** 2) return false;
    for (const n of w.nests) if (d2(x, y, n.x, n.y) < (pad + n.creepR * 0.8) ** 2) return false;
    return true;
  };
  const chunk = (s) => { const pts = [], n = 4 + ((r() * 2) | 0), a0 = r() * TAU; for (let k = 0; k < n; k++) { const a = a0 + (k / n) * TAU, d = s * (0.65 + r() * 0.45); pts.push(Math.cos(a) * d, Math.sin(a) * d); } return pts; };
  w.craters.forEach((c, i) => {
    c.v = i % 4; c.sq = 0.85 + r() * 0.15; c.rub = [];
    for (let k = (r() * 4) | 0; k > 0; k--) { const a = r() * TAU, s = 2.5 + r() * 3.5; c.rub.push({ x: c.x + Math.cos(a) * c.r * 1.12, y: c.y + Math.sin(a) * c.r * 1.12 * c.sq, s, pts: chunk(s) }); }
  });
  for (const rk of w.rocks) {
    rk.seed = (r() * 1e9) | 0; rk.crack = r() < 0.5; rk.rub = [];
    for (let k = 3 + ((r() * 3) | 0); k > 0; k--) { const a = r() * TAU, d = rk.r * (1 + r() * 0.4), s = 2.5 + r() * Math.min(5, rk.r * 0.1); rk.rub.push({ x: rk.x + Math.cos(a) * d, y: rk.y + Math.sin(a) * d, s, pts: chunk(s) }); }
  }
  if (kind === 'frost') {
    const wa = 0.25; // drifts lie along the prevailing wind
    for (let i = 0; i < 80; i++) { const x = r() * W, y = r() * H; dc.drifts.push({ x, y, rx: 50 + r() * 80, ry: 14 + r() * 18, a: wa + (r() - 0.5) * 0.35 }); }
    for (let i = 0, t = 0; i < 16 && t < 200; t++) {
      const x = 150 + r() * (W - 300), y = 150 + r() * (H - 300), R = 50 + r() * 75;
      if (!clear(x, y, R)) continue;
      const cracks = [];
      for (let k = 0; k < 3 + ((r() * 3) | 0); k++) { let a = r() * TAU, d = 0; const pts = [x + (r() - 0.5) * R * 0.6, y + (r() - 0.5) * R * 0.6]; let px = pts[0], py = pts[1]; for (let j = 0; j < 4; j++) { a += (r() - 0.5) * 0.9; d = R * (0.12 + r() * 0.18); px += Math.cos(a) * d; py += Math.sin(a) * d; pts.push(px, py); } cracks.push(pts); }
      dc.ice.push({ x, y, R, edge: blobRadii(r, 14, 0.72, 1.1), cracks }); i++;
    }
  } else if (kind === 'ash') {
    for (let i = 0; i < 8; i++) {
      let x = r() * W, y = r() * H, a = r() * TAU; const pts = [x, y], wd = 60 + r() * 30;
      for (let k = 6 + ((r() * 5) | 0); k > 0; k--) { a += (r() - 0.5) * 0.8; const l = 70 + r() * 70; x += Math.cos(a) * l; y += Math.sin(a) * l; pts.push(x, y); }
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let k = 0; k < pts.length; k += 2) { x0 = Math.min(x0, pts[k]); x1 = Math.max(x1, pts[k]); y0 = Math.min(y0, pts[k + 1]); y1 = Math.max(y1, pts[k + 1]); }
      const blobs = [], seams = []; // irregular edges: overlapping lumps along the flow, plus cooling seams
      for (let k = 0; k < pts.length - 2; k += 2) {
        const l = Math.hypot(pts[k + 2] - pts[k], pts[k + 3] - pts[k + 1]), m = Math.ceil(l / 16), la = Math.atan2(pts[k + 3] - pts[k + 1], pts[k + 2] - pts[k]);
        for (let j = 0; j < m; j++) { const f = j / m, o = (r() - 0.5) * wd * 0.35; blobs.push(lerp(pts[k], pts[k + 2], f) - Math.sin(la) * o, lerp(pts[k + 1], pts[k + 3], f) + Math.cos(la) * o, wd * (0.32 + r() * 0.24)); }
        if (r() < 0.8) { const f = r(), o = (r() - 0.5) * wd * 0.5, sx = lerp(pts[k], pts[k + 2], f) - Math.sin(la) * o, sy = lerp(pts[k + 1], pts[k + 3], f) + Math.cos(la) * o, sa = la + Math.PI / 2 + (r() - 0.5) * 0.8, sl = wd * (0.2 + r() * 0.25); seams.push(sx - Math.cos(sa) * sl, sy - Math.sin(sa) * sl, sx + Math.cos(sa) * sl, sy + Math.sin(sa) * sl); }
      }
      dc.lanes.push({ pts, wd, blobs, seams, x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: Math.max(x1 - x0, y1 - y0) / 2 + wd });
      for (let k = 0; k < 22; k++) { const s = ((r() * (pts.length / 2 - 1)) | 0) * 2, f = r(), o = (r() - 0.5) * wd * 0.7; const ex = lerp(pts[s], pts[s + 2], f), ey = lerp(pts[s + 1], pts[s + 3], f), la = Math.atan2(pts[s + 3] - pts[s + 1], pts[s + 2] - pts[s]); dc.embers.push({ x: ex - Math.sin(la) * o, y: ey + Math.cos(la) * o, ph: r() * TAU }); }
    }
  } else {
    for (let i = 0; i < 340; i++) dc.tufts.push({ x: r() * W, y: r() * H, n: 5 + ((r() * 5) | 0), s: 6 + r() * 9, a: -Math.PI / 2 + (r() - 0.5) * 0.8, c: r() });
    for (let i = 0, t = 0; i < 28 && t < 200; t++) { const x = r() * W, y = r() * H, R = 7 + r() * 13; if (!clear(x, y, R)) continue; dc.resin.push({ x, y, R, edge: blobRadii(r, 10, 0.75, 1.1) }); i++; }
  }
  // extra ground detail (drawing only): scattered stones, deep fissures, biome clumps (lichen rosettes / soot burns / frost crystals)
  const q = mulberry32((level * 9157) ^ 0x7e11a), qc = (s) => { const pts = [], n = 5 + ((q() * 3) | 0), a0 = q() * TAU; for (let k = 0; k < n; k++) { const a = a0 + (k / n) * TAU, d = s * (0.6 + q() * 0.5); pts.push(Math.cos(a) * d, Math.sin(a) * d); } return pts; };
  dc.stones = []; dc.fiss = []; dc.clumps = [];
  for (let i = 0; i < 520; i++) { const s = 1.8 + q() * q() * 6; dc.stones.push({ x: q() * W, y: q() * H, s, pts: qc(s) }); }
  for (let i = 0, t = 0; i < 46 && t < 400; t++) {
    let x = q() * W, y = q() * H, a = q() * TAU; if (!clear(x, y, 60)) continue;
    const main = [x, y]; for (let k = 4 + ((q() * 5) | 0); k > 0; k--) { a += (q() - 0.5) * 1; const l = 12 + q() * 22; x += Math.cos(a) * l; y += Math.sin(a) * l; main.push(x, y); }
    const lines = [main];
    for (let k = 2; k < main.length - 2; k += 2) if (q() < 0.4) { let bx = main[k], by = main[k + 1], ba = a + (q() < 0.5 ? 1 : -1) * (0.7 + q() * 0.6); const br = [bx, by]; for (let j = 0; j < 2; j++) { ba += (q() - 0.5) * 0.8; const l = 8 + q() * 14; bx += Math.cos(ba) * l; by += Math.sin(ba) * l; br.push(bx, by); } lines.push(br); }
    dc.fiss.push({ x: main[0], y: main[1], r: 200, lines, w: 1.6 + q() * 2.2 }); i++;
  }
  for (let i = 0; i < 160; i++) { const x = q() * W, y = q() * H; if (!clear(x, y, 20)) continue; dc.clumps.push({ x, y, s: 5 + q() * 12, n: 4 + ((q() * 5) | 0), ph: q() * TAU, c: q() }); }
}

const ROCK_FEET = 34; // boulders stand 70 apart: anything wider than this (the Bile Titan) steps round them on its legs, or it wedges for good
function pushOut(e, r, margin) { // margin: how far past the map edge this entity may go (the player may step out)
  const w = G.world, feet = Math.min(r, ROCK_FEET);
  const list = rocksAt(e.x, e.y);
  for (let i = 0; i < list.length; i++) {
    const rk = list[i];
    const dx = e.x - rk.x, dy = e.y - rk.y, rr = rk.r * 0.95 + feet;
    const dd = dx * dx + dy * dy;
    if (dd < rr * rr) {
      const d = Math.sqrt(dd) || 0.01;
      e.x = rk.x + (dx / d) * rr; e.y = rk.y + (dy / d) * rr;
    }
  }
  const m = margin || 0;
  e.x = clamp(e.x, r - m, w.W - r + m); e.y = clamp(e.y, r - m, w.H - r + m);
  if (w.h25) h25Move(e, r); // 2.5D: cliffs are walls (04m)
}
function rockHit(x, y, pad) {
  const list = rocksAt(x, y);
  for (let i = 0; i < list.length; i++) {
    const rk = list[i], rr = rk.r * 0.9 + (pad || 0);
    if (d2(x, y, rk.x, rk.y) < rr * rr) return true;
  }
  return false;
}
function freeSpot(x, y, r) {
  const w = G.world;
  return x > r && y > r && x < w.W - r && y < w.H - r && !rockHit(x, y, r + 4) && !(w.h25 && h25Solid(x, y, r)); // 2.5D: not in a cliff (04j)
}
