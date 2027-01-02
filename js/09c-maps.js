/* ===================== minimap and tactical map (Tab) =====================
   Both maps draw one list of marks, so a thing looks the same on each, and both show the one place to go now (MRK.prim, 09c-markers) in gold:
     mapMarks()   rebuilds MAPS.list (pooled) ten times a second: { x, y, sh, st, col, icon, name, req, go, r, ref }
                  sh  square = main objective, diamond = nest, circle = optional or a site worth visiting, tri = enemy site,
                      ring = extraction, gem = samples you dropped, wp = your ping, dot = small stuff (dk says what it is)
                  st  'open' (to do), 'done'; go = in progress, pulses. A site you haven't found isn't there
     mapPlan()    the way on foot to your ping or the target (mapField/mapWalk: round rocks, cliffs, water and pools, and wide of nests and enemy sites)
   Minimap: bare. Soldier, view, the target, what the mission still needs, the pad, beacons, your ping and drops, enemies you know of; optional
   places only once found, as faint dots.
   Tactical map: the one place with details, still without words on the map: icons, the route, and a column with the clock, lives, samples and
   the objectives (AL.cards, 10h-alerts). Pointing at a mark names it.
   Terrain is baked once per planet (mapBake: MAPS.cv 1024 px, and a copy at the minimap's own size) from the biome's tones, the
   height field (w.h25: shaded high ground, hatched cliffs, ramps with chevrons, trenches), rocks, water, mud, pools and lava.
   Tactical map: the terrain, enemies, soldier and pulses are drawn live; marks, route and the side column are an overlay
   canvas (MAPS.ov) repainted 5 times a second. A click on it or the ping key puts the waypoint there (mapClick from 12-controls,
   mapPing from 05c's ping). SAVE.controls.near = the minimap shows the ground around you instead of the whole planet. */
const MAPS = { w: null, h: null, cv: null, sm: null, smKey: '', S: 150, D: 1, sizeKey: '', list: [], n: 0, t: -1, lw: null, icons: {},
  a: 0, ov: null, ovT: 0, ox: 0, oy: 0, M: 0, k: 1, K: 1, path: null, planT: 0 };
const MAP_COL = { main: '#4fc3ff', nest: '#ff9a3a', opt: '#c9d4df', pad: '#ffd23c', site: '#ff7a5c', enemy: '#ff4632', drop: '#7dff8a', wp: '#5affd2', go: '#ffd23c', done: '#8fd6a8' };
const MAP_TONE = { // base, high ground, rock body, rock top, water, mud, snow, edge ink
  hive: { a: [92, 78, 54], b: [122, 105, 72], hi: [30, 28, 20], rock: '#6f675b', top: '#a89f8f', water: '#3f7f86', mud: '#4a3820', ink: '22,16,8', pool: '#c98f1e', crack: 'rgba(60,66,20,.55)' },
  ash: { a: [70, 66, 65], b: [98, 91, 86], hi: [32, 28, 25], rock: '#4b484b', top: '#87817f', water: '#3f7f86', mud: '#3a2f29', ink: '12,9,9', pool: '#64b52c', crack: 'rgba(255,104,36,.62)' },
  frost: { a: [104, 124, 142], b: [140, 160, 176], hi: [36, 36, 34], rock: '#5d6b7b', top: '#c3cfda', water: '#3f8fb8', mud: '#54606b', ink: '18,30,44', pool: '#3f9cc8', crack: 'rgba(36,74,100,.5)' }
};
const mapStill = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const mapFont = (px, wt) => (wt || 700) + ' ' + px + 'px "Barlow Condensed", sans-serif';

/* ---------- terrain, baked once per planet ---------- */
function buildMinimapBase() { MAPS.w = null; MAPS.a = 0; MAPS.path = null; MAPS.lw = null; MAPS.planT = 0; } // the bake itself waits for the first frame that shows a map
function mapBlob(g, t, f) { // the smooth outline of a terrain patch
  const n = t.edge.length, px = i => t.x + Math.cos(i / n * TAU) * t.edge[i % n] * (t.R || t.r) * f, py = i => t.y + Math.sin(i / n * TAU) * t.edge[i % n] * (t.R || t.r) * f;
  g.beginPath(); g.moveTo((px(0) + px(1)) / 2, (py(0) + py(1)) / 2);
  for (let i = 1; i <= n; i++) g.quadraticCurveTo(px(i), py(i), (px(i) + px(i + 1)) / 2, (py(i) + py(i + 1)) / 2);
  g.closePath();
}
function mapBake() {
  const w = G.world, h = w.h25, N = 512, T = 1024, tone = MAP_TONE[w.pal.deco] || MAP_TONE.ash;
  MAPS.w = w; MAPS.h = h; MAPS.smKey = '';
  const lo = document.createElement('canvas'); lo.width = lo.height = N;
  const lg = lo.getContext('2d'), id = lg.createImageData(N, N), px = id.data, u = w.W / N;
  const F = 128, big = fbm(F, 4, 4, (w.level * 977 + 5) | 0, 0.55), fine = fbm(F, 32, 2, (w.level * 131 + 9) | 0, 0.6);
  const H = h && h.H, nx = h ? h.nx : 0, ny = h ? h.ny : 0, at = (x, y) => H[clamp(x, 0, nx - 1) + clamp(y, 0, ny - 1) * nx];
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
    const m = big[((y * F / N) | 0) * F + ((x * F / N) | 0)], f = fine[(y % F) * F + (x % F)], q = clamp((m - 0.32) * 2.6, 0, 1);
    let s = 0.93 + f * 0.14, up = 0;
    if (H) {
      const cx = (x * u / h.cell) | 0, cy = (y * u / h.cell) | 0, z = at(cx, cy);
      s *= clamp(1 + ((at(cx + 1, cy) - at(cx - 1, cy)) + (at(cx, cy + 1) - at(cx, cy - 1))) * 0.016, 0.42, 1.5); // lit from the top left
      if (z > 6) up = Math.min(1, z / 60); else if (z < -6) s *= Math.max(0.5, 1 + z * 0.016);
    }
    for (let c = 0; c < 3; c++) px[i + c] = ((tone.a[c] + (tone.b[c] - tone.a[c]) * q) + tone.hi[c] * up) * s;
    px[i + 3] = 255;
  }
  lg.putImageData(id, 0, 0);
  const cv = MAPS.cv = document.createElement('canvas'); cv.width = cv.height = T;
  const g = cv.getContext('2d'), ink = a => 'rgba(' + tone.ink + ',' + a + ')';
  g.imageSmoothingQuality = 'high'; g.drawImage(lo, 0, 0, T, T); g.scale(T / w.W, T / w.H); g.lineJoin = g.lineCap = 'round';
  g.lineWidth = 7; g.strokeStyle = ink(0.16); // old craters: faint rings
  for (const c of w.craters) if (c.r > 46) { g.beginPath(); g.arc(c.x, c.y, c.r * 0.85, 0, TAU); g.stroke(); }
  g.strokeStyle = tone.crack; g.lineWidth = w.pal.deco === 'ash' ? 9 : 6;
  for (const c of w.cracks) for (const l of c.lines) { g.beginPath(); for (let i = 0; i < l.length; i += 2) g.lineTo(l[i], l[i + 1]); g.stroke(); }
  for (const t of w.terr || []) {
    mapBlob(g, t, 0.95);
    if (t.k === 'water') { g.fillStyle = tone.water; g.fill(); g.strokeStyle = 'rgba(210,240,255,.55)'; g.lineWidth = 8; g.stroke(); mapBlob(g, t, 0.6); g.strokeStyle = 'rgba(210,240,255,.22)'; g.lineWidth = 6; g.stroke(); }
    else if (t.k === 'snow') { g.fillStyle = 'rgba(232,242,250,.6)'; g.fill(); }
    else { g.fillStyle = tone.mud; g.globalAlpha = 0.72; g.fill(); g.globalAlpha = 1; g.strokeStyle = ink(0.4); g.lineWidth = 6; g.stroke(); }
  }
  for (const p of w.pools) { mapBlob(g, p, 1.25); g.fillStyle = ink(0.5); g.fill(); mapBlob(g, p, 1); g.fillStyle = tone.pool; g.fill(); }
  for (const m of w.maws) { g.fillStyle = ink(0.85); g.beginPath(); g.arc(m.x, m.y, m.r * 1.15, 0, TAU); g.fill(); g.strokeStyle = 'rgba(190,80,60,.7)'; g.lineWidth = 9; g.stroke(); }
  if (h) {
    for (const t of h.trenches) { // sunken lanes: a dark bed between two lit lips
      const line = () => { g.beginPath(); for (const q of t.pts) g.lineTo(q[0], q[1]); g.stroke(); };
      g.strokeStyle = 'rgba(255,245,225,.13)'; g.lineWidth = t.w; line(); g.strokeStyle = ink(0.42); g.lineWidth = t.w * 0.66; line();
    }
    for (const c of h.cliffs) { // cliff edge with ticks pointing downhill
      g.beginPath(); for (const q of c.pts) g.lineTo(q[0], q[1]); g.closePath(); g.strokeStyle = ink(0.8); g.lineWidth = 11; g.stroke();
      g.lineWidth = 6; g.beginPath();
      for (let i = 0; i < c.pts.length; i++) {
        const a = c.pts[i], b = c.pts[(i + 1) % c.pts.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 34));
        for (let j = 0; j < n; j++) { const x = lerp(a[0], b[0], (j + 0.5) / n), y = lerp(a[1], b[1], (j + 0.5) / n), d = Math.hypot(x - c.x, y - c.y) || 1; g.moveTo(x, y); g.lineTo(x + (x - c.x) / d * 26, y + (y - c.y) / d * 26); }
      }
      g.stroke();
    }
    for (const r of h.ramps) { // the ways up: a pale lane with chevrons
      g.save(); g.translate(r.x, r.y); g.rotate(r.ang); const L = r.len * 0.62, W = r.w * 0.4;
      g.fillStyle = 'rgb(' + tone.b.map((v, i) => Math.min(255, v + tone.hi[i]) | 0) + ')'; g.fillRect(-L, -W, L * 2, W * 2);
      g.strokeStyle = 'rgba(255,248,225,.85)'; g.lineWidth = 9; g.lineJoin = 'miter'; g.beginPath();
      for (const o of [-0.5, 0, 0.5]) { g.moveTo(o * L * 1.2 - 14, -W * 0.7); g.lineTo(o * L * 1.2 + 14, 0); g.lineTo(o * L * 1.2 - 14, W * 0.7); }
      g.stroke(); g.restore(); g.lineJoin = 'round';
    }
  }
  const poly = (rk, pts, dx, dy, f) => { g.beginPath(); for (let i = 0; i < pts.length; i += 2) g.lineTo(rk.x + dx + pts[i] * f, rk.y + dy + pts[i + 1] * f); g.closePath(); g.fill(); };
  g.fillStyle = ink(0.45); for (const rk of w.rocks) poly(rk, rk.out, rk.r * 0.3 + 4, rk.r * 0.34 + 5, 1.06); // rocks throw a shadow and have a lit top
  for (const rk of w.rocks) { g.fillStyle = ink(0.9); poly(rk, rk.out, 0, 0, 1.14); g.fillStyle = tone.rock; poly(rk, rk.out, 0, 0, 1); g.fillStyle = tone.top; poly(rk, rk.top, 0, 0, 1.12); }
  g.lineWidth = 26; g.strokeStyle = ink(0.35); g.strokeRect(0, 0, w.W, w.H);
}
function mapReady() { if (MAPS.w !== G.world || MAPS.h !== G.world.h25) mapBake(); }

/* ---------- glyphs ---------- */
function miniDiamond(g, x, y, r) { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); }
/* objective icons in the map's colours, drawn from the same art as the objective row; null until the picture has decoded */
function mapIcon(key, col) {
  const src = OBJ_ICON[key] || ICON[key] || OBJ_ICON.order, id = (src === OBJ_ICON.order ? 'order' : key) + col; let q = MAPS.icons[id];
  if (!q) {
    q = MAPS.icons[id] = new Image();
    const paths = src.replace(/<[a-z]+[^>]*>/g, t => t.includes('class="h"') ? t.replace(/\s*class="h"/, / fill=/.test(t) ? '' : ' fill="' + (col === '#10151b' ? '#3a4653' : '#fff6de') + '"') : t);
    q.onload = () => { q.ok = true; MAPS.ovT = 0; };
    q.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 48 48"><g fill="' + col + '">' + paths + '</g></svg>');
  }
  return q.ok ? q : null;
}
function mapShape(c, sh, x, y, r) {
  c.beginPath();
  if (sh === 'diamond' || sh === 'gem') { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); }
  else if (sh === 'tri') { c.moveTo(x, y - r); c.lineTo(x + r * 0.95, y + r * 0.75); c.lineTo(x - r * 0.95, y + r * 0.75); }
  else if (sh === 'square') { const e = r * 0.34; r *= 0.88; c.moveTo(x - r + e, y - r); c.lineTo(x + r, y - r); c.lineTo(x + r, y + r - e); c.lineTo(x + r - e, y + r); c.lineTo(x - r, y + r); c.lineTo(x - r, y - r + e); }
  else c.arc(x, y, r, 0, TAU);
  c.closePath();
}
/* one mark at screen x, y; r = its radius; big = the tactical map, with an icon inside */
function mapMark(c, m, x, y, r, big) {
  c.lineJoin = 'round';
  if (m.st === 'done') { // cleared: a small tick
    const d = r * 0.5; c.globalAlpha *= 0.7; c.strokeStyle = 'rgba(8,11,15,.8)'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - d * 0.7, y); c.lineTo(x - d * 0.1, y + d * 0.6); c.lineTo(x + d * 0.8, y - d * 0.6); c.stroke(); c.strokeStyle = MAP_COL.done; c.lineWidth = 2; c.stroke(); c.globalAlpha /= 0.7; return;
  }
  if (m.sh === 'ring') { // the pad
    c.strokeStyle = 'rgba(8,11,15,.85)'; c.lineWidth = big ? 6 : 4.5; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    c.strokeStyle = m.col; c.lineWidth = big ? 2.6 : 2; c.globalAlpha = m.go || big ? 1 : 0.75; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    c.fillStyle = m.col; const s = r * 0.5; c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y + s * 0.7); c.lineTo(x, y + s * 0.2); c.lineTo(x - s, y + s * 0.7); c.closePath(); c.fill(); c.globalAlpha = 1; return;
  }
  if (m.sh === 'dot') {
    const s = big ? r * 0.36 : r * 0.42; c.fillStyle = 'rgba(8,11,15,.85)';
    if (m.dk === 'man') { c.beginPath(); c.arc(x, y, s + 1.2, 0, TAU); c.fill(); c.fillStyle = m.col; c.beginPath(); c.arc(x, y, s * 0.8, 0, TAU); c.fill(); }
    else if (m.dk === 'car') { c.save(); c.translate(x, y); c.rotate(m.ref.a || m.ref.torsoA || 0); c.fillRect(-s * 1.5 - 1.2, -s - 1.2, s * 3 + 2.4, s * 2 + 2.4); c.fillStyle = m.col; c.fillRect(-s * 1.5, -s, s * 3, s * 2); c.restore(); }
    else if (m.dk === 'cross') { c.fillRect(x - s - 1.2, y - s - 1.2, s * 2 + 2.4, s * 2 + 2.4); c.fillStyle = m.col; c.fillRect(x - s, y - s * 0.34, s * 2, s * 0.68); c.fillRect(x - s * 0.34, y - s, s * 0.68, s * 2); }
    else { c.fillRect(x - s - 1.2, y - s - 1.2, s * 2 + 2.4, s * 2 + 2.4); c.fillStyle = m.col; c.fillRect(x - s, y - s, s * 2, s * 2); }
    return;
  }
  const solid = m.req || m.sh === 'gem';
  mapShape(c, m.sh, x, y, r); c.strokeStyle = 'rgba(8,11,15,.9)'; c.lineWidth = big ? 5 : 3; c.stroke();
  c.fillStyle = solid ? m.col : 'rgba(13,18,24,.95)'; c.fill();
  if (!solid) { c.strokeStyle = m.col; c.lineWidth = 1.6; c.stroke(); }
  if (big) { const im = mapIcon(m.icon, solid ? '#10151b' : m.col), s = r * (m.sh === 'diamond' || m.sh === 'gem' ? 1.06 : m.sh === 'tri' ? 0.88 : 1.24); if (im) c.drawImage(im, x - s / 2, y - s / 2 + (m.sh === 'tri' ? r * 0.12 : 0), s, s); }
}
function mapGo(c, x, y, r, icon) { // the one place to go now: a gold disc, the same on both maps and the screen edge
  c.fillStyle = 'rgba(8,11,15,.9)'; c.beginPath(); c.arc(x, y, r + 2, 0, TAU); c.fill(); c.fillStyle = MAP_COL.go; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  const im = icon && mapIcon(icon, '#10151b'); if (im) c.drawImage(im, x - r * 0.68, y - r * 0.68, r * 1.36, r * 1.36);
}

/* ---------- what is on the map ---------- */
const MAP_KIND = { // objPoints kinds → icon, required, shape
  gen: ['relay', 1], cell: ['relay', 1], alpha: ['cantor', 1], ping: ['cantor', 1], circuit: ['relay', 1], shelter: ['evac', 1], evacpad: ['extract', 1], heart: ['heart', 1], charge: ['hazard', 1],
  camp: ['camp', 1], colo: ['worm', 1], eggs: ['eggs', 0], post: ['post', 0], roost: ['roost', 0], marshal: ['marshal', 0], evaccut: ['hazard', 0], exflak: ['oaa', 1],
  convoy: ['convoy', 1], convoydock: ['uplink', 1], convoystop: ['hazard', 1], drill: ['drill', 1], drillsat: ['drill', 1], heist: ['heist', 1], heistkey: ['heist', 1], sky: ['skygun', 1]
};
function mark(x, y, sh, st, col, icon, name, req, ref) {
  const L = MAPS.list, m = L[MAPS.n] || (L[MAPS.n] = {}); MAPS.n++;
  m.x = x; m.y = y; m.sh = sh; m.st = st; m.col = col; m.icon = icon; m.name = name; m.req = !!req; m.ref = ref || null; m.go = false; m.dk = ''; m.warn = 0; return m;
}
function mapDot(o, dk, col, name) { const m = mark(o.x, o.y, 'dot', 'open', col, '', name, 0, o); m.dk = dk; return m; }
function mapMarks() {
  const w = G.world, p = G.player, big = MAPS.a > 0, S = G.poiScan, near = (o, r) => d2(o.x, o.y, p.x, p.y) < r * r;
  MAPS.n = 0; MAPS.t = G.t; MAPS.lw = w;
  if (w.outposts && w.outposts.length) outIcons();
  if (w.pois && w.pois.length) poiIcons();
  if (MX.by[w.optional]) sdIcons();
  // small things first, so the marks that matter sit on top
  const sense = hasBooster('sense');
  for (const s of w.samples) if (!s.taken && (S && big || sense && near(s, 900))) mapDot(s, 'man', s.rare ? '#ffa040' : MAP_COL.drop, s.rare ? 'Rare sample' : 'Sample');
  if (w.evac) for (const q of w.evac.cols) if (q.st === 'run') mapDot(q, 'man', '#fffdf0', 'Colonist');
  if (big) {
    for (const c of w.caches) if (!c.open) mapDot(c, 'box', '#ffe06a', 'Supply cache');
    for (const q of w.pois || []) if (q.k === 'battery' && q.found && !q.done) for (const s of q.shells) if (!s.carried && !s.loaded) mapDot(s, 'man', POI_DEF.battery.col, 'Shell');
    for (const t of G.turrets) mapDot(t, 'box', '#7dff6a', 'Your gun');
    for (const e of EMP.list) mapDot(e, 'box', '#7dff6a', 'Your gun');
    gearRun('mapMarks', mapDot);
    for (const c of G.rovers || []) if (!c.driver) mapDot(c, 'car', MAP_COL.main, 'Vehicle');
    for (const c of G.walkers || []) if (c !== p.mech && walkerAlive(c)) mapDot(c, 'car', MAP_COL.main, 'Vehicle');
    arenaMarks(); // 06f: a boss arena's machines
  }
  for (const q of G.pods) if (q.landed && !q.used && (q.recovery || big && (q.kind === 'weapon' || q.kind === 'pack' || q.kind === 'supply'))) mapDot(q, 'cross', '#8fdcff', q.recovery ? 'Your gear' : 'Supply pod').go = !!q.recovery;
  // places worth a detour
  const site = (q, sh, col, icon, name) => q.done ? big ? mark(q.x, q.y, sh, 'done', col, icon, name, 0, q) : null : q.found ? mark(q.x, q.y, sh, 'open', col, icon, name, 0, q) : null;
  for (const q of w.pois || []) { const m = site(q, 'circle', POI_DEF[q.k].col, { battery: 'poibat', mast: 'poimast', vault: 'poivault', wreck: 'poiwreck' }[q.k], POI_DEF[q.k].name); if (m) m.go = !!q.on && !q.done; }
  for (const q of w.sites || []) site(q, 'circle', SITE_DEF[q.k].col, 'site_' + q.k, SITE_DEF[q.k].name); // 06h
  for (const q of w.outposts || []) if (!q.exit) { const m = site(q, 'tri', MAP_COL.site, OUT_ICON_KEY[q.k], outName(q)); if (m && q.k === 'aa' && q.found && !q.done && !q.dead) m.warn = AA_R; }
  if (w.tower && !w.tower.dead) mark(w.tower.x, w.tower.y, 'circle', 'open', '#ff8a5a', 'tower', 'Spore tower', 0, w.tower);
  if (w.blackbox && !w.blackbox.carried && !w.blackbox.delivered) mark(w.blackbox.x, w.blackbox.y, 'circle', 'open', '#ffe07a', 'blackbox', 'Black box', 0, w.blackbox);
  // main objectives and nests
  for (const n of w.nests) mark(n.x, n.y, 'diamond', n.dead ? 'done' : 'open', MAP_COL.nest, n.fab ? 'fab' : n.spire ? 'spire' : 'nest', nestWord(w, 1), nestsToGo() > 0, n);
  for (const t of w.terminals) mark(t.x, t.y, 'square', t.done ? 'done' : 'open', MAP_COL.main, 'uplink', 'Uplink', 1, t);
  for (const q of objPoints()) {
    const kd = q[5]; if (kd === 'radar' || kd === 'out' || kd === 'tag') continue;
    if (kd === 'wp') { mark(q[0], q[1], 'wp', 'open', MAP_COL.wp, '', 'Waypoint', 0, PING.wp); continue; }
    const side = kd === 'opt' || kd === 'event', D = MAP_KIND[kd] || [kd === 'opt' ? 'side_' + w.optional : kd === 'event' && EV.live ? EV.live.d.icon : 'order', 0], hub = kd === 'circuit' && !w.sabotage.active && q[0] === w.sabotage.hub.x && q[1] === w.sabotage.hub.y;
    const req = D[1] && q[4] > 1 && !hub, m = mark(q[0], q[1], req ? 'square' : 'circle', 'open', q[2], kd === 'colo' ? coloIconKey() : D[0], q[3].charAt(0) + q[3].slice(1).toLowerCase(), req, null);
    m.go = kd === 'event' || side && q[4] > 2;
  }
  { const m = mark(w.extract.x, w.extract.y, 'ring', 'open', MAP_COL.pad, 'extract', 'Extraction', 0, w.extract); m.go = G.phase !== 'obj'; }
  for (const s of G.sampleDrops) mark(s.x, s.y, 'gem', 'open', MAP_COL.drop, 'samples', 'Your samples', 0, s).go = true; // where you fell
}
/* enemies you know of, bunched by neighbourhood: one spot per bunch, bigger for more; red hunts you, pale has not noticed */
const MAPB = { g: 150, n: 0, x: new Float32Array(600), y: new Float32Array(600), c: new Int16Array(600), big: new Uint8Array(600), at: new Int16Array(26 * 26 * 2) };
function mapBunch() {
  const B = MAPB, p = G.player, all = G.intel || G.radarT > 0; B.at.fill(-1); B.n = 0;
  for (const a of G.aliens) {
    if (a.colo || a.hp <= 0 || !(all || a.aggro || sdaMarked(a) || d2(a.x, a.y, p.x, p.y) < 700 * 700)) continue;
    const gx = clamp((a.x / B.g) | 0, 0, 25), gy = clamp((a.y / B.g) | 0, 0, 25), at = (gx + gy * 26) * 2 + (a.aggro ? 1 : 0);
    let i = B.at[at]; if (i < 0) { if (B.n >= 600) return; i = B.at[at] = B.n++; B.x[i] = B.y[i] = B.c[i] = 0; B.big[i] = a.aggro ? 1 : 0; }
    B.x[i] += a.x; B.y[i] += a.y; B.c[i]++;
    if (a.d.hvy || a.type === 'brute' || a.type === 'charger' || a.type === 'titan' || a.type === 'spewer') B.big[i] |= 2;
  }
  for (let i = 0; i < B.n; i++) { B.x[i] /= B.c[i]; B.y[i] /= B.c[i]; }
}
function drawBunches(c, X, Y, s, S) { // s = size of one enemy
  const B = MAPB;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < B.n; i++) { // hunters over the unaware
    const hot = B.big[i] & 1; if (hot !== pass) continue;
    const x = X(B.x[i]), y = Y(B.y[i]); if (x < 0 || y < 0 || x > S || y > S) continue;
    const r = s * (0.75 + 0.42 * Math.sqrt(B.c[i])) * (B.big[i] & 2 ? 1.25 : 1);
    if (hot && B.c[i] > 2) { c.fillStyle = 'rgba(255,60,40,.24)'; c.beginPath(); c.arc(x, y, r * 2.1, 0, TAU); c.fill(); }
    c.beginPath(); if (B.big[i] & 2) { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); } else c.arc(x, y, r, 0, TAU);
    c.strokeStyle = 'rgba(20,4,2,.8)'; c.lineWidth = 1.6; c.stroke(); c.fillStyle = hot ? '#ff4632' : '#e8a596'; c.fill();
  }
}
function mapSoldier(c, x, y, r, a) {
  const p = G.player;
  if (p.dead) { c.lineCap = 'round'; for (const [col, lw] of [['rgba(8,11,15,.9)', r * 0.75], ['#ff5a4a', r * 0.34]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(x - r * 0.6, y - r * 0.6); c.lineTo(x + r * 0.6, y + r * 0.6); c.moveTo(x + r * 0.6, y - r * 0.6); c.lineTo(x - r * 0.6, y + r * 0.6); c.stroke(); } c.lineCap = 'butt'; return; }
  c.save(); c.translate(x, y); c.fillStyle = 'rgba(8,11,15,.55)'; c.beginPath(); c.arc(0, 0, r * 1.25, 0, TAU); c.fill(); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = r * 0.14; c.stroke();
  c.rotate(p.ang); c.beginPath(); c.moveTo(r, 0); c.lineTo(-r * 0.7, -r * 0.74); c.lineTo(-r * 0.3, 0); c.lineTo(-r * 0.7, r * 0.74); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.restore();
}
function mapPulse(c, x, y, r, col, f) { c.globalAlpha *= 1 - f; c.strokeStyle = col; c.lineWidth = 1.6; c.beginPath(); c.arc(x, y, r * (1 + f * 0.9), 0, TAU); c.stroke(); }
function mapPings(c, X, Y, r, f) { // enemies you tagged, and things coming down or up out of the ground
  c.lineWidth = 1.8;
  for (const t of PING.tags) { c.strokeStyle = '#ff6a4c'; c.beginPath(); c.arc(X(t.a.x), Y(t.a.y), r, 0, TAU); c.stroke(); }
  const p = G.player; for (const L of [G.breachEv, G.machDrops]) for (const b of L || []) if (d2(b.x, b.y, p.x, p.y) < 1200 * 1200) { c.save(); mapPulse(c, X(b.x), Y(b.y), r * 1.4, '#ff4632', f); c.restore(); }
}

/* ---------- minimap ---------- */
function mapSize() { // the canvas follows the size it has on screen (HUD options, small windows, display scale)
  const key = HUD_DPR + '|' + hudK() + '|' + VW + '|' + VH + '|' + SAVE.controls.map + '|' + SAVE.controls.hud; if (key === MAPS.sizeKey && mini.width > 1) return;
  const s = mini.clientWidth; if (!s) return; // hidden: keep the last size
  MAPS.sizeKey = key; MAPS.S = s; MAPS.D = Math.min(3, window.devicePixelRatio || 1); mini.width = mini.height = Math.round(s * MAPS.D);
}
function drawMinimap() {
  const w = G.world, p = G.player; if (!w || !p) return;
  mapReady(); mapSize(); navTick(performance.now()); mapMarks(); mapBunch();
  const c = mctx, S = MAPS.S, near = !!SAVE.controls.near, span = near ? 1700 : w.W, k = S / span;
  const mx = near ? clamp(p.x - span / 2, 0, w.W - span) : 0, my = near ? clamp(p.y - span / 2, 0, w.H - span) : 0, X = x => (x - mx) * k, Y = y => (y - my) * k;
  const f = mapStill() ? 0.35 : G.t * 0.9 % 1, sK = clamp(S / 150, 0.8, 1.35), T = MRK.prim;
  c.setTransform(MAPS.D, 0, 0, MAPS.D, 0, 0); c.imageSmoothingQuality = 'high'; c.globalAlpha = 1;
  if (near) { const q = MAPS.cv.width / w.W; c.drawImage(MAPS.cv, mx * q, my * q, span * q, span * q, 0, 0, S, S); }
  else {
    if (MAPS.smKey !== mini.width + '') { MAPS.smKey = mini.width + ''; const q = MAPS.sm = document.createElement('canvas'); q.width = q.height = mini.width; const g = q.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(MAPS.cv, 0, 0, q.width, q.width); g.fillStyle = 'rgba(8,11,15,.34)'; g.fillRect(0, 0, q.width, q.width); }
    c.drawImage(MAPS.sm, 0, 0, S, S);
  }
  if (w.evac && w.evac.open && !w.evac.failed) { c.strokeStyle = 'rgba(170,225,255,.8)'; c.lineWidth = 1.3; c.setLineDash([2, 2]); c.beginPath(); for (const q of w.evac.path) c.lineTo(X(q.x), Y(q.y)); c.stroke(); c.setLineDash([]); }
  { const C = G.charge; if (C && C.armed) { c.strokeStyle = '#ff5a3c'; c.lineWidth = 1.4; c.beginPath(); c.arc(X(C.x), Y(C.y), SUNDER_R * k, 0, TAU); c.stroke(); } }
  // what the screen shows: at the soldier's own ground level, so it fits the tilted camera too
  { const vw = VW / SCALE, vh = VH / SCALE / V25.KY, x0 = Math.max(0.5, X(G.cam.x - vw / 2)), y0 = Math.max(0.5, Y(G.cam.y - vh / 2)), x1 = Math.min(S - 0.5, X(G.cam.x + vw / 2)), y1 = Math.min(S - 0.5, Y(G.cam.y + vh / 2));
    c.strokeStyle = 'rgba(255,255,255,.45)'; c.lineWidth = 1; c.strokeRect(x0, y0, x1 - x0, y1 - y0); }
  for (const h of TERR.whirls) { c.fillStyle = '#ff8a30'; c.beginPath(); c.arc(X(h.x), Y(h.y), 2.4, 0, TAU); c.fill(); }
  if (G.codaRifts && G.codaRifts.length && !near) codaMini(c, k, f);
  c.save(); c.translate(-mx * k, -my * k); mxRun('mini', w, c, k, 0.5 + 0.5 * Math.sin(G.t * 5)); c.restore(); // 06f: routes, rings, fronts
  drawBunches(c, X, Y, 1.55 * sK, S);
  for (let i = 0; i < MAPS.n; i++) {
    const m = MAPS.list[i], x = X(m.x), y = Y(m.y); if (m.st !== 'open' || m.sh === 'diamond' && !m.req || x < 0 || y < 0 || x > S || y > S || T && d2(m.x, m.y, T.tx, T.ty) < 3600 && m.sh !== 'wp') continue;
    if (!m.req && !m.go && (m.sh === 'circle' || m.sh === 'tri')) { c.globalAlpha = 0.55; c.fillStyle = m.col; c.beginPath(); c.arc(x, y, 2 * sK, 0, TAU); c.fill(); c.globalAlpha = 1; continue; } // optional, found: a faint dot
    if (m.sh === 'wp') { c.strokeStyle = 'rgba(8,11,15,.9)'; c.lineWidth = 4; mapShape(c, 'diamond', x, y, 5); c.stroke(); c.strokeStyle = m.col; c.lineWidth = 1.8; c.stroke(); continue; }
    mapMark(c, m, x, y, (m.sh === 'ring' ? 4.8 : m.req ? 4.2 : 3.8) * sK, false);
  }
  if (T) { // the one place to go; off this map it waits on the rim
    const x = X(T.tx), y = Y(T.ty), r = 5.4 * sK, e = r + 3;
    if (x >= 0 && y >= 0 && x <= S && y <= S) { c.save(); mapPulse(c, clamp(x, e, S - e), clamp(y, e, S - e), r * 1.3, MAP_COL.go, f); c.restore(); mapGo(c, clamp(x, e, S - e), clamp(y, e, S - e), r, ''); }
    else { const a = Math.atan2(y - S / 2, x - S / 2), t = (S / 2 - 9) / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), s = sK * 1.3;
      c.save(); c.translate(S / 2 + Math.cos(a) * t, S / 2 + Math.sin(a) * t); c.rotate(a); c.beginPath(); c.moveTo(6 * s, 0); c.lineTo(-4 * s, -5.4 * s); c.lineTo(-4 * s, 5.4 * s); c.closePath(); c.strokeStyle = 'rgba(8,11,15,.9)'; c.lineWidth = 3; c.stroke(); c.fillStyle = MAP_COL.go; c.fill(); c.restore(); }
  }
  mapPings(c, X, Y, 4.5, f);
  for (const b of G.beacons) { c.fillStyle = 'rgba(8,11,15,.8)'; c.beginPath(); c.arc(X(b.x), Y(b.y), 3.8, 0, TAU); c.fill(); c.fillStyle = 'rgb(' + catRgb(b.c) + ')'; c.beginPath(); c.arc(X(b.x), Y(b.y), 2.4, 0, TAU); c.fill(); }
  const down = p.dead && p.deadX != null; mapSoldier(c, X(down ? p.deadX : p.x), Y(down ? p.deadY : p.y), 6.2 * sK);
}

/* ---------- the way there ---------- */
/* walking cost from the soldier to every 30-unit cell: blocked by rocks, cliffs, pools and buildings, dearer near nests and enemy sites */
function mapField(w, x0, y0, r) {
  const C = 30, n = Math.ceil(w.W / C), cost = new Uint8Array(n * n).fill(10);
  const stamp = (o, rad, v) => { if (!o) return; const a = Math.max(0, Math.floor((o.x - rad) / C)), b = Math.min(n - 1, Math.floor((o.x + rad) / C)), e = Math.min(n - 1, Math.floor((o.y + rad) / C)); for (let y = Math.max(0, Math.floor((o.y - rad) / C)); y <= e; y++) for (let x = a; x <= b; x++) if (d2((x + 0.5) * C, (y + 0.5) * C, o.x, o.y) < rad * rad) { const i = x + y * n; if (!v) cost[i] = 0; else if (cost[i]) cost[i] = Math.max(cost[i], v); } };
  for (const t of w.terr || []) stamp(t, t.R * 0.9, 15);
  for (const q of w.nests) if (!q.dead) stamp(q, 330, 26);
  for (const q of w.outposts || []) if (q.found && !q.done) stamp(q, 330, 30);
  for (const q of w.rocks) stamp(q, q.r + (r || 14), 0);
  for (const q of w.pools) stamp(q, q.r + 12, 0);
  for (const g of w.gates || []) if (!g.broken) for (const q of g.blocks) stamp(q, q.r + 14, 0);
  if (w.h25) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (h25Solid((x + 0.5) * C, (y + 0.5) * C, 12)) cost[x + y * n] = 0;
  return mapFlow(cost, n, C, clamp((x0 / C) | 0, 0, n - 1) + clamp((y0 / C) | 0, 0, n - 1) * n);
}
function mapFlow(cost, n, C, s) { // walking distance D from cell s to every other one (65535 = no way), and the cell each was reached from
  const D = new Uint16Array(n * n).fill(65535), from = new Int32Array(n * n).fill(-1), Q = [[s]]; D[s] = 0; // a bucket queue: costs are small whole numbers
  for (let d = 0; d < Q.length; d++) { const q = Q[d]; if (!q) continue;
    for (let h = 0; h < q.length; h++) { const i = q[h]; if (D[i] !== d) continue; const x = i % n, y = (i / n) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!a && !b || x + a < 0 || y + b < 0 || x + a >= n || y + b >= n) continue;
        const j = i + a + b * n, v = cost[j]; if (!v || a && b && (!cost[i + a] || !cost[i + b * n])) continue;
        const e = d + (a && b ? Math.round(v * 1.4) : v); if (e < D[j] && e < 65000) { D[j] = e; from[j] = i; (Q[e] || (Q[e] = [])).push(j); }
      } }
    Q[d] = null; }
  return { C, n, cost, D, from, s };
}
function mapWalk(F, x, y) { // the way to x, y as points from the soldier, corners pulled straight; null if there is none
  const { C, n, cost, D, from, s } = F, cx = (x / C) | 0, cy = (y / C) | 0; let best = -1, bd = 1e9;
  for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const u = cx + a, v = cy + b; if (u < 0 || v < 0 || u >= n || v >= n) continue; const i = u + v * n, q = a * a + b * b; if (D[i] < 65535 && q < bd) { bd = q; best = i; } }
  if (best < 0) return null;
  const pts = []; for (let i = best, g = 0; i >= 0 && g < 9999; g++, i = i === s ? -1 : from[i]) pts.push([(i % n + 0.5) * C, (((i / n) | 0) + 0.5) * C, cost[i]]); pts.reverse();
  const clear = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(l / 12), top = Math.max(a[2], b[2], 10); for (let i = 1; i < m; i++) { const v = cost[((lerp(a[0], b[0], i / m) / C) | 0) + ((lerp(a[1], b[1], i / m) / C) | 0) * n]; if (!v || v > top) return false; } return true; };
  const out = [pts[0]]; for (let i = 0; i < pts.length - 1;) { let j = Math.min(pts.length - 1, i + 40); while (j > i + 1 && !clear(pts[i], pts[j])) j--; out.push(pts[j]); i = j; }
  let len = 0; for (let i = 1; i < out.length; i++) len += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]);
  out.len = len; return out;
}
function mapPlan() {
  const p = G.player, T = PING.wp || MRK.prim, at = p.dead && p.deadX != null && !(p.dropT > 0) ? { x: p.deadX, y: p.deadY } : p; MAPS.planT = 1.2;
  MAPS.path = T ? mapWalk(mapField(G.world, at.x, at.y), T === MRK.prim ? T.tx : T.x, T === MRK.prim ? T.ty : T.y) : null;
}

/* ---------- tactical map ---------- */
function mapOpen() { return !!keys.Tab && G.state === 'play' && MAPS.a > 0.3; }
function mapAt(sx, sy) { return sx >= MAPS.ox && sy >= MAPS.oy && sx <= MAPS.ox + MAPS.M && sy <= MAPS.oy + MAPS.M ? { x: (sx - MAPS.ox) / MAPS.k, y: (sy - MAPS.oy) / MAPS.k } : null; }
function mapSnap(q) { // a click on a mark means that mark
  let b = q, bd = (13 * MAPS.K / MAPS.k) ** 2; for (let i = 0; i < MAPS.n; i++) { const m = MAPS.list[i]; if (m.sh === 'dot' || m.sh === 'wp') continue; const d = d2(m.x, m.y, q.x, q.y); if (d < bd) { bd = d; b = m; } } return b;
}
function mapPing() { const q = mapAt(mouse.sx, mouse.sy); if (!q) return null; const s = mapSnap(q), r = pingAt(s.x, s.y, null); mapMarks(); MAPS.ovT = 0; return r; }
function mapClick() { return mapOpen() && !CM.ready && !CM.open && !G.termPanel && !!mapPing(); }
const mapM = d => Math.round(d / 10) + ' m';
function mapLayout() {
  let K = clamp(typeof hudK === 'function' ? hudK() : SAVE.controls.hud / 100, 0.9, 1.35); K = Math.max(0.86, Math.min(K * clamp(Math.min(VW / 1440, VH / 900), 0.92, 1.3), VH / 640));
  const col = 236 * K, gap = 22 * K; MAPS.K = K; MAPS.colW = col;
  MAPS.M = Math.floor(Math.min(VW - 104 - col - gap, VH - 48 * K)); MAPS.ox = Math.max(94, Math.round((VW - MAPS.M - col - gap) / 2)); /* clear of the stratagem strip */ MAPS.oy = Math.round((VH - MAPS.M) / 2); MAPS.k = MAPS.M / G.world.W;
}
function mapOverlay() {
  const w = G.world, d = Math.min(2, DPR || 1), W = Math.round(VW * d), H = Math.round(VH * d);
  let cv = MAPS.ov; if (!cv) cv = MAPS.ov = document.createElement('canvas'); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const c = cv.getContext('2d'), K = MAPS.K, M = MAPS.M, ox = MAPS.ox, oy = MAPS.oy, k = MAPS.k, X = x => ox + x * k, Y = y => oy + y * k, T = MRK.prim;
  c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, VW, VH); c.lineJoin = 'round'; c.textBaseline = 'alphabetic';
  // flak cover, armour gates, what the mission draws itself
  c.save(); c.beginPath(); c.rect(ox, oy, M, M); c.clip();
  for (let i = 0; i < MAPS.n; i++) { const m = MAPS.list[i]; if (m.warn) { c.fillStyle = 'rgba(255,50,30,.07)'; c.strokeStyle = 'rgba(255,100,80,.6)'; c.lineWidth = 1.4; c.setLineDash([5, 6]); c.beginPath(); c.arc(X(m.x), Y(m.y), m.warn * k, 0, TAU); c.fill(); c.stroke(); c.setLineDash([]); } }
  for (const g of w.gates || []) if (!g.broken) { for (const [col, lw] of [['rgba(8,11,15,.9)', 6], ['#ffbb40', 3]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); for (const q of g.blocks) c.lineTo(X(q.x), Y(q.y)); c.stroke(); } }
  mxRun('tactical', w, c, ox, oy, k, 0.5); // 06f
  if (MAPS.path && !G.tut && !G.range) { c.lineCap = 'round'; for (const [col, lw] of [['rgba(8,11,15,.7)', 6.5], [PING.wp ? MAP_COL.wp : MAP_COL.go, 2.8]]) { c.strokeStyle = col; c.lineWidth = lw * K; c.beginPath(); for (const q of MAPS.path) c.lineTo(X(q[0]), Y(q[1])); c.stroke(); } c.lineCap = 'butt'; }
  c.restore();
  const R = 12.5 * K;
  for (let i = 0; i < MAPS.n; i++) {
    const m = MAPS.list[i], x = X(m.x), y = Y(m.y); if (T && m.st === 'open' && m.sh !== 'wp' && d2(m.x, m.y, T.tx, T.ty) < 3600) continue;
    if (T && m.sh === 'ring' && d2(m.x, m.y, T.tx, T.ty) < 40000) continue; // the call terminal stands beside the pad
    if (m.sh === 'wp') { c.strokeStyle = 'rgba(8,11,15,.9)'; c.lineWidth = 6; mapShape(c, 'diamond', x, y, 9 * K); c.stroke(); c.strokeStyle = m.col; c.lineWidth = 2.6; c.stroke(); continue; }
    const main = m.req || m.sh === 'ring' || m.sh === 'gem'; c.globalAlpha = main || m.sh === 'dot' || m.go ? 1 : 0.72;
    mapMark(c, m, x, y, m.sh === 'dot' ? 9 * K : m.st !== 'open' ? 9 * K : m.sh === 'diamond' && m.req ? R * 1.12 : main ? R : R * 0.76, true);
  }
  c.globalAlpha = 1; if (T) mapGo(c, X(T.tx), Y(T.ty), 14.5 * K, T.icon);
  mapColumn(c, ox + M + 22 * K, oy, MAPS.colW, M, K);
}
/* right of the map: the clock, lives and samples, your health, then the mission's objectives; optional and finished ones dim */
function mapColumn(c, x, y, W, H, K) {
  const p = G.player, left = Math.max(0, missionLimit() - (G.clock || 0)), s = G.carried, x1 = x + W; let yy = y + 30 * K;
  const col = G.departed || left < 60 ? '#ff6a4a' : left < 300 ? '#ffb14d' : '#f4f6f8', pic = (key, px, py, sz, tint) => { const im = mapIcon(key, tint); if (im) c.drawImage(im, px, py - sz * 0.82, sz, sz); };
  c.textAlign = 'left'; c.strokeStyle = col; c.lineWidth = 2.4 * K; c.beginPath(); c.arc(x + 11 * K, yy - 11 * K, 9.5 * K, 0, TAU); c.moveTo(x + 11 * K, yy - 17 * K); c.lineTo(x + 11 * K, yy - 11 * K); c.lineTo(x + 15.5 * K, yy - 9 * K); c.stroke();
  c.font = mapFont(34 * K); c.fillStyle = col; c.fillText(fmtTime(G.departed ? 0 : Math.ceil(left)), x + 30 * K, yy);
  yy += 36 * K; c.font = mapFont(20 * K); let px = x;
  for (const [key, tint, t] of [['reinforce', G.lives ? '#f0c84a' : '#ff6a4a', G.lives], ['samples', MAP_COL.drop, s.c], ['samples', '#ffa040', s.r || null]]) { if (t == null) continue; pic(key, px, yy, 21 * K, tint); c.fillStyle = '#f4f6f8'; c.fillText(t, px + 27 * K, yy); px += 62 * K; }
  const hp = clamp(p.hp / 100, 0, 1); yy += 16 * K; c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(x, yy, W, 5 * K); c.fillStyle = hp < 0.35 ? '#ff5a45' : '#e8edf2'; c.fillRect(x, yy, W * hp, 5 * K); // the weapon panel is hidden meanwhile
  yy += 42 * K; const opt = o => /\b(ok|opt|sub)\b/.test(o.cls) ? 1 : 0, rows = (AL.cards || []).slice().sort((a, b) => opt(a) - opt(b)), now = rows.find(o => /\bnow\b/.test(o.cls));
  for (const o of rows) {
    if (yy > y + H - 4 * K) break; const ok = /\bok\b/.test(o.cls), cnt = ok || !/\d/.test(o.cnt) ? '' : o.cnt; c.globalAlpha = o === now ? 1 : opt(o) ? 0.5 : 0.85;
    pic(o.icon, x, yy, 20 * K, o === now ? MAP_COL.go : ok ? MAP_COL.done : '#dfe5ea'); c.textAlign = 'right'; c.font = mapFont(17 * K); const cw = cnt ? c.measureText(cnt).width + 10 * K : 0; c.fillStyle = '#fff'; if (cnt) c.fillText(cnt, x1, yy);
    c.textAlign = 'left'; c.fillStyle = o === now ? MAP_COL.go : '#f4f6f8'; c.fillText(o.text, x + 29 * K, yy, W - 29 * K - cw); if (ok) { c.fillStyle = '#f4f6f8'; c.fillRect(x + 29 * K, yy - 6 * K, Math.min(c.measureText(o.text).width, W - 29 * K), 1.4 * K); }
    yy += 31 * K;
  }
  c.globalAlpha = 1;
}
/* every frame of play (09-render): eases in while the key is held and out after */
function drawTacticalMap(dt) {
  const open = !!keys.Tab, was = MAPS.a; if (!open && !was) return;
  MAPS.a = mapStill() ? +open : clamp(was + (open ? 1 : -1) * (dt || 1 / 60) / 0.13, 0, 1); if (!MAPS.a) return;
  const w = G.world, p = G.player, a = MAPS.a * (2 - MAPS.a), f = mapStill() ? 0.35 : G.t * 0.9 % 1;
  mapReady(); mapLayout();
  if (!was || MAPS.lw !== w || G.t - MAPS.t > 0.15 || G.t < MAPS.t) { navTick(performance.now()); mapMarks(); mapBunch(); }
  if (!was) { MAPS.ovT = 0; MAPS.planT = 0; }
  if ((MAPS.planT -= dt || 0) <= 0) mapPlan();
  if ((MAPS.ovT -= dt || 0) <= 0) { MAPS.ovT = 0.2; mapOverlay(); }
  const K = MAPS.K, M = MAPS.M, ox = MAPS.ox, oy = MAPS.oy, k = MAPS.k, X = x => ox + x * k, Y = y => oy + y * k;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(5,8,12,.9)'; ctx.fillRect(0, 0, VW, VH);
  if (a < 1) { const s = 0.97 + 0.03 * a; ctx.translate(VW / 2, VH / 2); ctx.scale(s, s); ctx.translate(-VW / 2, -VH / 2); }
  ctx.imageSmoothingEnabled = true; ctx.drawImage(MAPS.cv, ox, oy, M, M); ctx.fillStyle = 'rgba(8,11,15,.22)'; ctx.fillRect(ox, oy, M, M);
  drawBunches(ctx, x => X(x), y => Y(y), 3 * K, 1e5);
  ctx.drawImage(MAPS.ov, 0, 0, VW, VH);
  for (let i = 0; i < MAPS.n; i++) { const m = MAPS.list[i]; if (m.go && m.st === 'open') { mapPulse(ctx, X(m.x), Y(m.y), 14 * K, m.col, f); ctx.globalAlpha = a; } }
  if (MRK.prim) { mapPulse(ctx, X(MRK.prim.tx), Y(MRK.prim.ty), 18 * K, MAP_COL.go, f); ctx.globalAlpha = a; }
  mapPings(ctx, X, Y, 9 * K, f); ctx.globalAlpha = a;
  for (const b of G.beacons) { ctx.fillStyle = 'rgb(' + catRgb(b.c) + ')'; ctx.beginPath(); ctx.arc(X(b.x), Y(b.y), 4 * K, 0, TAU); ctx.fill(); }
  { const down = p.dead && p.deadX != null; mapSoldier(ctx, X(down ? p.deadX : p.x), Y(down ? p.deadY : p.y), 10 * K); }
  const q = open && mapAt(mouse.sx, mouse.sy); // a cross for the waypoint, and the name of the mark under it
  if (q) {
    const x = mouse.sx, y = mouse.sy, m = mapSnap(q);
    for (const [col, lw] of [['rgba(8,11,15,.85)', 4], ['#fff', 1.6]]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x - 3, y); ctx.moveTo(x + 3, y); ctx.lineTo(x + 9, y); ctx.moveTo(x, y - 9); ctx.lineTo(x, y - 3); ctx.moveTo(x, y + 3); ctx.lineTo(x, y + 9); ctx.stroke(); }
    if (m !== q && m.st === 'open') {
      const t = m.name.toUpperCase() + '  ' + mapM(Math.hypot(m.x - p.x, m.y - p.y)); ctx.font = mapFont(Math.round(14 * K)); ctx.textAlign = 'left';
      const tw = ctx.measureText(t).width, tx = x + 12 + tw + 8 > ox + M ? x - 20 - tw : x + 12; ctx.fillStyle = 'rgba(10,14,19,.88)'; ctx.fillRect(tx, y + 8, tw + 10, 19 * K); ctx.fillStyle = '#fff'; ctx.fillText(t, tx + 5, y + 8 + 14.5 * K);
    }
  }
  ctx.restore(); ctx.globalAlpha = 1; ctx.textAlign = 'left';
}
