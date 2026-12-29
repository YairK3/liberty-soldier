/* ===================== minimap and tactical map (Tab) =====================
   Both maps draw one list of marks, so a thing looks the same on each:
     mapMarks()   rebuilds MAPS.list (pooled) ten times a second: { x, y, sh, st, col, icon, name, req, go, r, ref }
                  sh  square = main objective, diamond = nest, circle = optional or a site worth visiting, tri = enemy site,
                      ring = extraction, chev = landing zone, gem = samples, dot = small stuff (dk says what it is)
                  st  'open' (to do), 'done' (small tick), 'unk' (a ? until found); go = in progress, pulses
     mapPlan()    the suggested order: the shortest walk through every required mark that ends at the pad, plus the way to the first
                  one (mapField/mapWalk: round rocks, cliffs, water and pools, and wide of nests and enemy sites)
   Terrain is baked once per planet (mapBake: MAPS.cv 1024 px, and a copy at the minimap's own size) from the biome's tones, the
   height field (w.h25: shaded high ground, hatched cliffs, ramps with chevrons, trenches), rocks, water, mud, pools and lava.
   Tactical map: the terrain, enemies, soldier and pulses are drawn live; grid, marks, labels and the side column are an overlay
   canvas (MAPS.ov) repainted 5 times a second. A click on it or the ping key puts the waypoint there (mapClick from 12-controls,
   mapPing from 05c's ping). SAVE.controls.near = the minimap shows the ground around you instead of the whole planet. */
const MAPS = { w: null, h: null, cv: null, sm: null, smKey: '', S: 150, D: 1, sizeKey: '', list: [], n: 0, t: -1, lw: null, icons: {}, near: false,
  a: 0, ov: null, ovT: 0, ox: 0, oy: 0, M: 0, k: 1, K: 1, order: [], path: null, walk: 0, planT: 0, planKey: '', field: null, cur: null };
const MAP_COL = { main: '#4fc3ff', nest: '#ff9a3a', opt: '#c9d4df', pad: '#ffd23c', site: '#ff7a5c', enemy: '#ff4632', drop: '#7dff8a', wp: '#5affd2', lz: '#aaffe4', done: '#8fd6a8' };
const MAP_TONE = { // base, high ground, rock body, rock top, water, mud, snow, edge ink
  hive: { a: [92, 78, 54], b: [122, 105, 72], hi: [30, 28, 20], rock: '#6f675b', top: '#a89f8f', water: '#3f7f86', mud: '#4a3820', ink: '22,16,8', pool: '#c98f1e', crack: 'rgba(60,66,20,.55)' },
  ash: { a: [70, 66, 65], b: [98, 91, 86], hi: [32, 28, 25], rock: '#4b484b', top: '#87817f', water: '#3f7f86', mud: '#3a2f29', ink: '12,9,9', pool: '#64b52c', crack: 'rgba(255,104,36,.62)' },
  frost: { a: [104, 124, 142], b: [140, 160, 176], hi: [36, 36, 34], rock: '#5d6b7b', top: '#c3cfda', water: '#3f8fb8', mud: '#54606b', ink: '18,30,44', pool: '#3f9cc8', crack: 'rgba(36,74,100,.5)' }
};
const mapStill = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const mapFont = (px, wt) => (wt || 700) + ' ' + px + 'px "Barlow Condensed", sans-serif';

/* ---------- terrain, baked once per planet ---------- */
function buildMinimapBase() { MAPS.w = null; MAPS.a = 0; MAPS.order = []; MAPS.path = null; MAPS.lw = null; MAPS.planT = 0; MAPS.field = null; } // the bake itself waits for the first frame that shows a map
function mapBlob(g, t, f) { // the smooth outline of a terrain patch
  const n = t.edge.length, px = i => t.x + Math.cos(i / n * TAU) * t.edge[i % n] * (t.R || t.r) * f, py = i => t.y + Math.sin(i / n * TAU) * t.edge[i % n] * (t.R || t.r) * f;
  g.beginPath(); g.moveTo((px(0) + px(1)) / 2, (py(0) + py(1)) / 2);
  for (let i = 1; i <= n; i++) g.quadraticCurveTo(px(i), py(i), (px(i) + px(i + 1)) / 2, (py(i) + py(i + 1)) / 2);
  g.closePath();
}
function mapBake() {
  const w = G.world, h = w.h25, N = 512, T = 1024, tone = MAP_TONE[w.pal.deco] || MAP_TONE.ash;
  MAPS.w = w; MAPS.h = h; MAPS.smKey = ''; MAPS.field = null;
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
/* objective icons in the map's colours, drawn from the same art as the objective cards; null until the picture has decoded */
function mapIcon(key, col) {
  const id = key + col; let q = MAPS.icons[id];
  if (!q) {
    q = MAPS.icons[id] = new Image(); const src = OBJ_ICON[key] || OBJ_ICON.order;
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
  if (m.st === 'unk') { // not found yet
    const f = Math.round(big ? r * 1.5 : 10); c.font = mapFont(f, 800); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.strokeStyle = 'rgba(8,11,15,.75)'; c.lineWidth = big ? 4 : 2.5; c.strokeText('?', x, y + 0.5); c.fillStyle = m.sh === 'tri' ? '#ffb7a6' : '#eef3f7'; c.fillText('?', x, y + 0.5); c.textBaseline = 'alphabetic'; return;
  }
  if (m.st === 'done') { // cleared: a small tick
    const d = big ? r * 0.62 : 3.2; c.fillStyle = 'rgba(10,14,19,.8)'; c.beginPath(); c.arc(x, y, d, 0, TAU); c.fill();
    c.strokeStyle = MAP_COL.done; c.lineWidth = big ? 2 : 1.3; c.beginPath(); c.moveTo(x - d * 0.5, y); c.lineTo(x - d * 0.1, y + d * 0.42); c.lineTo(x + d * 0.55, y - d * 0.42); c.stroke(); return;
  }
  if (m.sh === 'ring') { // the pad
    c.strokeStyle = 'rgba(8,11,15,.85)'; c.lineWidth = big ? 6 : 4.5; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    c.strokeStyle = m.col; c.lineWidth = big ? 2.6 : 2; c.globalAlpha = m.go || big ? 1 : 0.75; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    c.fillStyle = m.col; const s = r * 0.5; c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y + s * 0.7); c.lineTo(x, y + s * 0.2); c.lineTo(x - s, y + s * 0.7); c.closePath(); c.fill(); c.globalAlpha = 1; return;
  }
  if (m.sh === 'chev') { // where you came down
    for (const [col, lw] of [['rgba(8,11,15,.8)', 5], [m.col, 2]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); for (const o of [-0.45, 0.35]) { c.moveTo(x - r * 0.7, y + (o - 0.4) * r); c.lineTo(x, y + (o + 0.3) * r); c.lineTo(x + r * 0.7, y + (o - 0.4) * r); } c.stroke(); } return;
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
  if (!solid) { c.strokeStyle = m.col; c.lineWidth = big ? 1.8 : 1.5; c.stroke(); if (!big) { c.fillStyle = m.col; c.beginPath(); c.arc(x, y + (m.sh === 'tri' ? 0.8 : 0), 1.2, 0, TAU); c.fill(); } }
  if (big) { const im = mapIcon(m.icon, solid ? '#10151b' : m.col), s = r * (m.sh === 'diamond' || m.sh === 'gem' ? 1.06 : m.sh === 'tri' ? 0.88 : 1.24); if (im) c.drawImage(im, x - s / 2, y - s / 2 + (m.sh === 'tri' ? r * 0.12 : 0), s, s); }
  else if (m.tag) { c.font = mapFont(9, 800); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#10151b'; c.fillText(m.tag, x, y + 0.5); c.textBaseline = 'alphabetic'; }
}

/* ---------- what is on the map ---------- */
const MAP_KIND = { // objPoints kinds → icon, required, shape
  gen: ['relay', 1], cell: ['relay', 1], alpha: ['cantor', 1], ping: ['cantor', 1], circuit: ['relay', 1], shelter: ['evac', 1], evacpad: ['extract', 1], heart: ['heart', 1], charge: ['hazard', 1],
  camp: ['camp', 1], colo: ['worm', 1], eggs: ['eggs', 0], post: ['post', 0], roost: ['roost', 0], marshal: ['marshal', 0]
};
function mark(x, y, sh, st, col, icon, name, req, ref) {
  const L = MAPS.list, m = L[MAPS.n] || (L[MAPS.n] = {}); MAPS.n++;
  m.x = x; m.y = y; m.sh = sh; m.st = st; m.col = col; m.icon = icon; m.name = name; m.req = !!req; m.ref = ref || null; m.go = false; m.tag = ''; m.num = 0; m.sub = ''; m.dk = ''; m.warn = 0; return m;
}
function mapDot(o, dk, col, name) { const m = mark(o.x, o.y, 'dot', 'open', col, '', name, 0, o); m.dk = dk; return m; }
function mapMarks() {
  const w = G.world, p = G.player, obj = G.phase === 'obj', S = G.poiScan, near = (o, r) => d2(o.x, o.y, p.x, p.y) < r * r;
  MAPS.n = 0; MAPS.t = G.t; MAPS.lw = w;
  if (w.outposts && w.outposts.length) outIcons();
  if (w.pois && w.pois.length) poiIcons();
  // small things first, so the marks that matter sit on top
  for (const c of w.caches) if (!c.open && (S || MAPS.a > 0 || near(c, 900))) mapDot(c, 'box', '#ffe06a', 'Supply cache');
  const sense = hasBooster('sense');
  for (const s of w.samples) if (!s.taken && (S || sense && near(s, 900))) mapDot(s, 'man', s.rare ? '#ffa040' : MAP_COL.drop, s.rare ? 'Rare sample' : 'Sample');
  if (w.evac) for (const q of w.evac.cols) if (q.st === 'run') mapDot(q, 'man', '#fffdf0', 'Colonist');
  for (const q of w.pois || []) if (q.k === 'battery' && q.found && !q.done) for (const s of q.shells) if (!s.carried && !s.loaded) mapDot(s, 'man', POI_DEF.battery.col, 'Shell');
  for (const t of G.turrets) mapDot(t, 'box', '#7dff6a', 'Your turrets');
  for (const e of EMP.list) mapDot(e, 'box', '#7dff6a', 'Your turrets');
  gearRun('mapMarks', mapDot);
  for (const c of G.rovers || []) if (!c.driver) mapDot(c, 'car', MAP_COL.main, 'Vehicle');
  for (const c of G.walkers || []) if (c !== p.mech && walkerAlive(c)) mapDot(c, 'car', MAP_COL.main, 'Vehicle');
  for (const q of G.pods) if (q.landed && !q.used && (q.kind === 'weapon' || q.kind === 'pack' || q.kind === 'supply')) {
    const m = mapDot(q, 'cross', '#8fdcff', q.recovery ? 'Your gear' : 'Supply pod');
    if (q.recovery) m.sub = q.kind === 'pack' ? q.pack.def.short + ' PACK' : q.weap.def.short;
  }
  arenaMarks(); // 06f: a boss arena's machines
  // sites: ? until found
  for (const q of w.pois || []) {
    const D = POI_DEF[q.k], m = mark(q.x, q.y, 'circle', q.done ? 'done' : q.found ? 'open' : 'unk', D.col, { battery: 'poibat', mast: 'poimast', vault: 'poivault', wreck: 'poiwreck' }[q.k], D.name, 0, q);
    m.go = !!q.on && !q.done; if (q.k === 'battery') m.sub = q.loaded + '/' + SHELLS;
  }
  for (const q of w.sites || []) mark(q.x, q.y, 'circle', q.done ? 'done' : q.found ? 'open' : 'unk', SITE_DEF[q.k].col, 'site_' + q.k, SITE_DEF[q.k].name, 0, q); // 06h
  for (const q of w.outposts || []) {
    const m = mark(q.x, q.y, 'tri', q.done ? 'done' : q.found ? 'open' : 'unk', MAP_COL.site, OUT_ICON_KEY[q.k], outName(q), 0, q);
    if (q.found && !q.done && !q.dead) { if (q.k === 'aa') { m.warn = AA_R; m.sub = 'NO JETS'; } }
  }
  if (w.tower) mark(w.tower.x, w.tower.y, 'circle', w.tower.dead ? 'done' : 'open', '#ff8a5a', 'tower', 'Spore tower', 0, w.tower);
  if (w.blackbox && !w.blackbox.carried) mark(w.blackbox.x, w.blackbox.y, 'circle', w.blackbox.delivered ? 'done' : 'open', '#ffe07a', 'blackbox', 'Black box', 0, w.blackbox);
  if (w.clutch && w.clutch.done) mark(w.clutch.x, w.clutch.y, 'circle', 'done', '', 'eggs', 'Brood farm');
  if (w.post && w.post.done) mark(w.post.x, w.post.y, 'circle', 'done', '', 'post', 'Listening post');
  if (w.roost && w.roost.dead) mark(w.roost.x, w.roost.y, 'circle', 'done', '', 'roost', 'Belfry');
  // main objectives and nests
  for (const n of w.nests) { const m = mark(n.x, n.y, 'diamond', n.dead ? 'done' : 'open', MAP_COL.nest, n.fab ? 'fab' : n.spire ? 'spire' : 'nest', nestWord(w, 1), nestsToGo() > 0, n), left = n.holes.filter(h => !h.dead).length; m.sub = left + (n.fab ? ' VENT' : n.spire ? ' PRONG' : ' HOLE') + (left === 1 ? '' : 'S'); }
  for (const t of w.terminals) { const m = mark(t.x, t.y, 'square', t.done ? 'done' : 'open', MAP_COL.main, 'uplink', 'Uplink ' + t.label, 1, t); m.tag = t.label; m.go = !t.done && (t.active || t.unlocked); }
  if (w.gen && w.gen.done) mark(w.gen.x, w.gen.y, 'square', 'done', '', 'relay', 'Warden relay', 1);
  if (w.sabotage) for (const o of w.sabotage.nodes) if (o.done) mark(o.x, o.y, 'square', 'done', '', 'relay', 'Fuse', 1);
  if (w.heart && w.heart.dead) mark(w.heart.x, w.heart.y, 'square', 'done', '', 'heart', 'Brood heart', 1);
  if (w.camp && w.camp.done) mark(w.camp.x, w.camp.y, 'square', 'done', '', 'camp', 'Field camp', 1);
  for (const q of objPoints()) {
    const kd = q[5]; if (kd === 'radar' || kd === 'out' || kd === 'tag') continue;
    if (kd === 'wp') { mark(q[0], q[1], 'wp', 'open', MAP_COL.wp, '', 'Waypoint', 0, PING.wp); continue; }
    const D = MAP_KIND[kd] || ['order', q[4] > 1 ? 1 : 0], hub = kd === 'circuit' && w.sabotage && q[0] === w.sabotage.hub.x && q[1] === w.sabotage.hub.y;
    const req = D[1] && q[4] > 1 && !(hub && !w.sabotage.active);
    const m = mark(q[0], q[1], req ? 'square' : 'circle', 'open', q[2], kd === 'colo' ? coloIconKey() : D[0], hub ? 'Override hub' : q[3].charAt(0) + q[3].slice(1).toLowerCase(), req, null);
    m.kd = kd;
    m.go = kd === 'gen' ? !!w.gen.active : kd === 'camp' ? w.camp.st === 'on' : kd === 'charge' ? G.charge.armed : hub ? w.sabotage.active : kd === 'evacpad' || q[3] === 'COLONISTS WAITING';
    if (kd === 'gen') m.sub = w.gen.cells + '/3 CORES';
    if (kd === 'ping' && G.alphaPing) m.name = 'Chorus signal';
  }
  if (MAPS.a > 0) mark(w.start.x, w.start.y, 'chev', 'open', MAP_COL.lz, '', 'Landing zone', 0, w.start);
  { const m = mark(w.extract.x, w.extract.y, 'ring', 'open', MAP_COL.pad, 'extract', 'Extraction', 0, w.extract); m.go = !obj; }
  for (const s of G.sampleDrops) { const m = mark(s.x, s.y, 'gem', 'open', MAP_COL.drop, 'samples', 'Dropped samples', 0, s); m.go = true; m.sub = s.c + s.r + ''; } // where you fell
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
  mapReady(); mapSize(); mapMarks(); mapBunch();
  const c = mctx, S = MAPS.S, near = !!SAVE.controls.near, span = near ? 1700 : w.W, k = S / span;
  const mx = near ? clamp(p.x - span / 2, 0, w.W - span) : 0, my = near ? clamp(p.y - span / 2, 0, w.H - span) : 0, X = x => (x - mx) * k, Y = y => (y - my) * k;
  const f = mapStill() ? 0.35 : G.t * 0.9 % 1, sK = clamp(S / 150, 0.8, 1.35);
  c.setTransform(MAPS.D, 0, 0, MAPS.D, 0, 0); c.imageSmoothingQuality = 'high'; c.globalAlpha = 1;
  if (near) { const T = MAPS.cv.width / w.W; c.drawImage(MAPS.cv, mx * T, my * T, span * T, span * T, 0, 0, S, S); }
  else {
    if (MAPS.smKey !== mini.width + '') { MAPS.smKey = mini.width + ''; const q = MAPS.sm = document.createElement('canvas'); q.width = q.height = mini.width; const g = q.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(MAPS.cv, 0, 0, q.width, q.width); g.fillStyle = 'rgba(8,11,15,.2)'; g.fillRect(0, 0, q.width, q.width); }
    c.drawImage(MAPS.sm, 0, 0, S, S);
  }
  // ground held by the enemy, and the red ring where jets get shot down
  for (let i = 0; i < MAPS.n; i++) {
    const m = MAPS.list[i];
    if (m.sh === 'diamond' && m.st === 'open') { c.fillStyle = 'rgba(255,96,32,.2)'; c.beginPath(); c.arc(X(m.x), Y(m.y), 300 * k, 0, TAU); c.fill(); }
    if (m.warn) { c.fillStyle = 'rgba(255,60,40,.1)'; c.strokeStyle = 'rgba(255,96,76,.85)'; c.lineWidth = 1; c.setLineDash([3, 3]); c.beginPath(); c.arc(X(m.x), Y(m.y), m.warn * k, 0, TAU); c.fill(); c.stroke(); c.setLineDash([]); }
  }
  if (w.evac && w.evac.open && !w.evac.failed) { c.strokeStyle = 'rgba(170,225,255,.8)'; c.lineWidth = 1.3; c.setLineDash([2, 2]); c.beginPath(); for (const q of w.evac.path) c.lineTo(X(q.x), Y(q.y)); c.stroke(); c.setLineDash([]); }
  { const C = G.charge; if (C && C.armed) { c.strokeStyle = '#ff5a3c'; c.lineWidth = 1.4; c.beginPath(); c.arc(X(C.x), Y(C.y), SUNDER_R * k, 0, TAU); c.stroke(); } }
  if (G.world.main === 'alpha' && !w.alphaDead && (!G.alphaSeen || G.alphaLost) && G.alphaPing) { c.fillStyle = 'rgba(255,106,58,.13)'; c.strokeStyle = 'rgba(255,130,80,.8)'; c.lineWidth = 1.2; c.beginPath(); c.arc(X(G.alphaPing.x), Y(G.alphaPing.y), Math.max(4, G.alphaPing.r * k), 0, TAU); c.fill(); c.stroke(); }
  // what the screen shows: at the soldier's own ground level, so it fits the tilted camera too
  { const vw = VW / SCALE, vh = VH / SCALE / V25.KY, x0 = Math.max(0.5, X(G.cam.x - vw / 2)), y0 = Math.max(0.5, Y(G.cam.y - vh / 2)), x1 = Math.min(S - 0.5, X(G.cam.x + vw / 2)), y1 = Math.min(S - 0.5, Y(G.cam.y + vh / 2));
    c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(x0, y0, x1 - x0, y1 - y0); c.strokeStyle = 'rgba(255,255,255,.65)'; c.lineWidth = 1; c.strokeRect(x0, y0, x1 - x0, y1 - y0); }
  for (const s of G.shields) { c.strokeStyle = 'rgba(180,235,255,.95)'; c.lineWidth = 1.2; c.beginPath(); c.arc(X(s.x), Y(s.y), Math.max(3, s.r * k), 0, TAU); c.stroke(); }
  for (const h of TERR.whirls) { c.fillStyle = '#ff8a30'; c.beginPath(); c.arc(X(h.x), Y(h.y), 2.4, 0, TAU); c.fill(); }
  if (G.codaRifts && G.codaRifts.length && !near) codaMini(c, k, f);
  c.save(); c.translate(-mx * k, -my * k); mxRun('mini', w, c, k, 0.5 + 0.5 * Math.sin(G.t * 5)); c.restore(); // 06f: routes, rings, fronts
  drawBunches(c, X, Y, 1.55 * sK, S);
  for (let i = 0; i < MAPS.n; i++) {
    const m = MAPS.list[i]; let x = X(m.x), y = Y(m.y);
    const out = x < 0 || y < 0 || x > S || y > S, must = m.go || m.sh === 'wp' || (m.st === 'open' && (m.req || m.sh === 'gem')) || (m.sh === 'ring' && G.phase !== 'obj');
    if (out) { // around-you view: what matters waits on the rim
      if (!must || !near) continue;
      const a = Math.atan2(y - S / 2, x - S / 2), t = (S / 2 - 6) / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); x = S / 2 + Math.cos(a) * t; y = S / 2 + Math.sin(a) * t;
      c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(4.5, 0); c.lineTo(-3, -4); c.lineTo(-3, 4); c.closePath(); c.strokeStyle = 'rgba(8,11,15,.9)'; c.lineWidth = 2.4; c.stroke(); c.fillStyle = m.col; c.fill(); c.restore(); continue;
    }
    const r = (m.req ? m.sh === 'diamond' ? 5.4 : 5.8 : m.sh === 'ring' ? 5.4 : m.sh === 'gem' ? 5 : 4.1) * sK;
    if (m.sh === 'wp') { c.strokeStyle = 'rgba(8,11,15,.9)'; c.lineWidth = 4; mapShape(c, 'diamond', x, y, 5); c.stroke(); c.strokeStyle = m.col; c.lineWidth = 1.8; c.stroke(); continue; }
    if (m.go && m.st === 'open') { c.save(); mapPulse(c, x, y, r * 1.3, m.col, f); c.restore(); }
    mapMark(c, m, x, y, r, false);
  }
  mapPings(c, X, Y, 4.5, f);
  for (const b of G.beacons) { c.fillStyle = 'rgba(8,11,15,.8)'; c.beginPath(); c.arc(X(b.x), Y(b.y), 3.8, 0, TAU); c.fill(); c.fillStyle = 'rgb(' + catRgb(b.c) + ')'; c.beginPath(); c.arc(X(b.x), Y(b.y), 2.4, 0, TAU); c.fill(); }
  if (p.dead && p.deadX != null) mapSoldier(c, X(p.deadX), Y(p.deadY), 6 * sK);
  else { const x = X(p.x), y = Y(p.y), a = p.ang; // a look cone and the arrow
    c.fillStyle = 'rgba(255,250,225,.3)'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, 22 * sK, a - 0.42, a + 0.42); c.closePath(); c.fill(); mapSoldier(c, x, y, 6.2 * sK); }
}

/* ---------- the suggested order and the way there ---------- */
/* walking cost from the soldier to every 30-unit cell: blocked by rocks, cliffs, pools and buildings, dearer near nests and enemy sites */
function mapField(w, x0, y0, r) {
  const C = 30, n = Math.ceil(w.W / C), cost = new Uint8Array(n * n).fill(10), D = new Uint16Array(n * n).fill(65535), from = new Int32Array(n * n).fill(-1);
  const stamp = (o, rad, v) => { if (!o) return; const a = Math.max(0, Math.floor((o.x - rad) / C)), b = Math.min(n - 1, Math.floor((o.x + rad) / C)), e = Math.min(n - 1, Math.floor((o.y + rad) / C)); for (let y = Math.max(0, Math.floor((o.y - rad) / C)); y <= e; y++) for (let x = a; x <= b; x++) if (d2((x + 0.5) * C, (y + 0.5) * C, o.x, o.y) < rad * rad) { const i = x + y * n; if (!v) cost[i] = 0; else if (cost[i]) cost[i] = Math.max(cost[i], v); } };
  for (const t of w.terr || []) stamp(t, t.R * 0.9, 15);
  for (const q of w.nests) if (!q.dead) stamp(q, 330, 26);
  for (const q of w.outposts || []) if (q.found && !q.done) stamp(q, 330, 30);
  for (const q of w.rocks) stamp(q, q.r + (r || 14), 0);
  for (const q of w.pools) stamp(q, q.r + 12, 0);
  for (const g of w.gates || []) if (!g.broken) for (const q of g.blocks) stamp(q, q.r + 14, 0);
  if (w.h25) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (h25Solid((x + 0.5) * C, (y + 0.5) * C, 12)) cost[x + y * n] = 0;
  const cell = (x, y) => clamp((x / C) | 0, 0, n - 1) + clamp((y / C) | 0, 0, n - 1) * n, s = cell(x0, y0), Q = [[s]]; D[s] = 0; // a bucket queue: costs are small whole numbers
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
/* visiting order of points that starts at s and ends at e: nearest first, then untangled; keep = the point last called first */
function mapOrder(s, e, pts, keep) {
  const left = pts.slice(), out = []; let c = s;
  while (left.length) { let b = 0, bd = 1e18; left.forEach((q, i) => { const d = Math.hypot(q.x - c.x, q.y - c.y) * (!out.length && keep && d2(q.x, q.y, keep.x, keep.y) < 3600 ? 0.8 : 1); if (d < bd) { bd = d; b = i; } }); c = left.splice(b, 1)[0]; out.push(c); }
  const D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), at = i => i < 0 ? s : i >= out.length ? e : out[i];
  for (let go = true, n = 0; go && n < 20; n++) { go = false; for (let i = 1; i < out.length - 1; i++) for (let j = i + 1; j < out.length; j++) if (D(at(i - 1), at(j)) + D(at(i), at(j + 1)) < D(at(i - 1), at(i)) + D(at(j), at(j + 1)) - 1) { let a = i, b = j; while (a < b) { const t = out[a]; out[a++] = out[b]; out[b--] = t; } go = true; } } // the first stop stays the nearest one
  return out;
}
function mapPlan() {
  const w = G.world, p = G.player, L = MAPS.list, need = []; let relay = null, run = null;
  for (let i = 0; i < MAPS.n; i++) { const m = L[i]; if (m.st !== 'open' || !m.req || G.phase !== 'obj') continue; if (m.go) run = m; if (m.kd === 'gen' && m.icon === 'relay' && w.gen && !w.gen.active) { relay = m; continue; } need.push(m); }
  const pad = L.slice(0, MAPS.n).find(m => m.sh === 'ring'), held = carrying(), at = p.dead && p.deadX != null ? { x: p.dropT > 0 ? p.x : p.deadX, y: p.dropT > 0 ? p.y : p.deadY } : p;
  const T = MRK.w === w && MRK.prim && MRK.prim.live ? MRK.prim : null; let first = null, fd = 90 * 90; // the target the edge marker and compass show now: the map starts with the same one
  if (T && T.kind === 'wp') { for (let i = 0; i < MAPS.n; i++) if (L[i].sh === 'wp') first = L[i]; }
  else if (T) for (const m of need.concat(relay || [])) { const d = d2(m.x, m.y, T.tx, T.ty); if (d < fd) { fd = d; first = m; } }
  if (first === relay) first = null; if (first) run = first;
  let o = mapOrder(run || at, pad, run ? need.filter(m => m !== run) : need, MAPS.order[0]);
  if (relay) { if (held && w.cells && w.cells.includes(held)) { o.unshift(relay); if (run && run.sh !== 'wp') { o.splice(1, 0, run); run = null; } } else { let i = -1; o.forEach((m, j) => { if (m.kd === 'cell') i = j; }); o.splice(i + 1, 0, relay); } } // cores first, then the relay
  if (run) o.unshift(run); // finish what is under way, or go where the marker points
  if (held && held === w.blackbox) o.unshift(pad); else o.push(pad);
  MAPS.order = o.map((m, i) => ({ x: m.x, y: m.y, name: m.name, col: m.col, sh: m.sh, st: m.st, icon: m.icon, req: m.req, tag: m.tag, sub: m.sub, go: m.go, n: i + 1, pad: m === pad }));
  const F = MAPS.field = mapField(w, at.x, at.y); MAPS.path = mapWalk(F, MAPS.order[0].x, MAPS.order[0].y); MAPS.planT = 1.2;
  let c = at; for (const q of MAPS.order) { q.leg = Math.hypot(q.x - c.x, q.y - c.y); c = q; }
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
  const col = VW > VH + 200 ? 264 * K : 0; MAPS.K = K; MAPS.colW = col;
  MAPS.M = Math.floor(Math.min(VW - (col ? 104 : 70) - (col ? col + 20 * K : 0), VH - 92 * K)); MAPS.ox = Math.max(col ? 94 : 0, Math.round((VW - MAPS.M - (col ? col + 20 * K : 0)) / 2) + 6); /* clear of the stratagem strip */ MAPS.oy = Math.round((VH - MAPS.M) / 2 + 12 * K); MAPS.k = MAPS.M / G.world.W;
}
function mapOverlay() {
  const w = G.world, p = G.player, d = Math.min(2, DPR || 1), W = Math.round(VW * d), H = Math.round(VH * d);
  let cv = MAPS.ov; if (!cv) cv = MAPS.ov = document.createElement('canvas'); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const c = cv.getContext('2d'), K = MAPS.K, M = MAPS.M, ox = MAPS.ox, oy = MAPS.oy, k = MAPS.k, X = x => ox + x * k, Y = y => oy + y * k;
  c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, VW, VH); c.lineJoin = 'round'; c.textBaseline = 'alphabetic';
  const say = (t, x, y, col, lw) => { c.strokeStyle = 'rgba(8,11,15,.88)'; c.lineWidth = lw || 3.5; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); };
  // grid: letters across, numbers down
  const step = 600, n = Math.round(w.W / step); c.strokeStyle = 'rgba(8,11,15,.3)'; c.lineWidth = 1; c.beginPath();
  for (let i = 1; i < n; i++) { const g = Math.round(i * step * k) + 0.5; c.moveTo(ox + g, oy); c.lineTo(ox + g, oy + M); c.moveTo(ox, oy + g); c.lineTo(ox + M, oy + g); } c.stroke();
  c.font = mapFont(13 * K, 600); c.fillStyle = '#9fb0c0'; c.textAlign = 'center';
  for (let i = 0; i < n; i++) { const g = (i + 0.5) * step * k; c.fillText(String.fromCharCode(65 + i), ox + g, oy - 6 * K); c.fillText(i + 1, ox - 11 * K, oy + g + 4 * K); }
  c.strokeStyle = 'rgba(255,255,255,.3)'; c.strokeRect(ox - 0.5, oy - 0.5, M + 1, M + 1);
  c.strokeStyle = MAP_COL.pad; c.lineWidth = 2; const B = 16 * K; c.beginPath();
  for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const x = ox + a * M + (a ? 2 : -2), y = oy + b * M + (b ? 2 : -2); c.moveTo(x + (a ? -B : B), y); c.lineTo(x, y); c.lineTo(x, y + (b ? -B : B)); } c.stroke();
  // held ground, flak cover, the Cantor's search ring, armour gates
  c.save(); c.beginPath(); c.rect(ox, oy, M, M); c.clip();
  for (let i = 0; i < MAPS.n; i++) { const m = MAPS.list[i];
    if (m.sh === 'diamond' && m.st === 'open') { const g = c.createRadialGradient(X(m.x), Y(m.y), 0, X(m.x), Y(m.y), 330 * k); g.addColorStop(0, 'rgba(255,96,32,.34)'); g.addColorStop(0.75, 'rgba(255,96,32,.16)'); g.addColorStop(1, 'rgba(255,96,32,0)'); c.fillStyle = g; c.beginPath(); c.arc(X(m.x), Y(m.y), 330 * k, 0, TAU); c.fill(); }
    if (m.warn) { c.fillStyle = 'rgba(255,50,30,.1)'; c.strokeStyle = 'rgba(255,100,80,.95)'; c.lineWidth = 1.8; c.setLineDash([7, 5]); c.beginPath(); c.arc(X(m.x), Y(m.y), m.warn * k, 0, TAU); c.fill(); c.stroke(); c.setLineDash([]); } }
  if (w.main === 'alpha' && !w.alphaDead && (!G.alphaSeen || G.alphaLost) && G.alphaPing) { c.fillStyle = 'rgba(255,106,58,.12)'; c.strokeStyle = 'rgba(255,140,90,.95)'; c.lineWidth = 2; c.setLineDash([3, 5]); c.beginPath(); c.arc(X(G.alphaPing.x), Y(G.alphaPing.y), Math.max(8, G.alphaPing.r * k), 0, TAU); c.fill(); c.stroke(); c.setLineDash([]); }
  for (const g of w.gates || []) if (!g.broken) { for (const [col, lw] of [['rgba(8,11,15,.9)', 6], ['#ffbb40', 3]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); for (const q of g.blocks) c.lineTo(X(q.x), Y(q.y)); c.stroke(); } }
  mxRun('tactical', w, c, ox, oy, k, (t, x, y, col) => { c.textAlign = 'center'; c.font = mapFont(13 * K); say(t, x, y, col); }, 0.5); // 06f
  // the plan: faint legs between the later stops, a bright line to the first
  const O = MAPS.order, live = G.state === 'play' && !G.tut && !G.range && O.length > 0;
  if (live) {
    c.lineCap = 'round';
    for (const [col, lw] of [['rgba(8,11,15,.45)', 4], ['rgba(255,236,180,.62)', 1.6]]) { c.strokeStyle = col; c.lineWidth = lw; c.setLineDash([2, 7]); c.beginPath(); for (const q of O) c.lineTo(X(q.x), Y(q.y)); c.stroke(); }
    c.setLineDash([]);
    if (MAPS.path) for (const [col, lw] of [['rgba(8,11,15,.7)', 6.5], ['#ffe07a', 2.8]]) { c.strokeStyle = col; c.lineWidth = lw * K; c.beginPath(); for (const q of MAPS.path) c.lineTo(X(q[0]), Y(q[1])); c.lineTo(X(O[0].x), Y(O[0].y)); c.stroke(); }
    c.lineCap = 'butt';
  }
  c.restore();
  // marks, then names where there is room
  const R = 12.5 * K, boxes = [], names = [];
  for (let i = 0; i < MAPS.n; i++) {
    const m = MAPS.list[i], x = X(m.x), y = Y(m.y), r = m.sh === 'dot' ? 9 * K : m.st === 'done' ? 11 * K : m.req ? (m.sh === 'diamond' ? R * 1.16 : R * 1.06) : m.sh === 'ring' ? R : R * 0.92;
    if (m.sh === 'wp') { c.strokeStyle = 'rgba(8,11,15,.9)'; c.lineWidth = 6; mapShape(c, 'diamond', x, y, 9 * K); c.stroke(); c.strokeStyle = m.col; c.lineWidth = 2.6; c.stroke(); c.fillStyle = m.col; c.beginPath(); c.arc(x, y, 2, 0, TAU); c.fill(); }
    else mapMark(c, m, x, y, r, true);
    if (m.sh !== 'dot') boxes.push([x - r, y - r, x + r, y + r]);
    if (m.st !== 'open' || m.sh === 'dot' && !(m.sub && m.dk === 'cross')) continue;
    names.push([m, x, y, r, m.sh === 'wp' || m.sh === 'gem' ? 0 : m.req ? 1 : m.sh === 'ring' ? 1.5 : m.sh === 'dot' ? 5 : m.sh === 'chev' ? 4 : 3]);
  }
  boxes.push([X(p.x) - 13, Y(p.y) - 13, X(p.x) + 13, Y(p.y) + 13]);
  if (live) for (const q of O) if (!q.pad) { const x = X(q.x) - R * 0.95, y = Y(q.y) - R * 0.95; c.fillStyle = '#10151b'; c.beginPath(); c.arc(x, y, 8 * K, 0, TAU); c.fill(); c.strokeStyle = '#ffe07a'; c.lineWidth = 1.4; c.stroke(); c.fillStyle = '#ffe9a8'; c.font = mapFont(12 * K, 800); c.textAlign = 'center'; c.fillText(q.n, x, y + 4.2 * K); }
  names.sort((a, b) => a[4] - b[4]); c.textAlign = 'left';
  for (const [m, x, y, r, pr] of names) {
    const t = (m.sh === 'dot' ? m.sub : m.name).toUpperCase(), u = m.sh === 'gem' ? 'YOU FELL HERE · ' + m.sub : m.sh === 'dot' ? '' : (m.sh === 'chev' ? '' : mapM(Math.hypot(m.x - p.x, m.y - p.y))) + (m.sub && pr !== 1.5 ? ' · ' + m.sub : '');
    const f1 = mapFont(13.5 * K), f2 = mapFont(12 * K, 600); c.font = f1; let tw = c.measureText(t).width; c.font = f2; tw = Math.max(tw, u ? c.measureText(u).width : 0); const th = (u ? 26 : 13) * K;
    for (const [lx, ly] of [[x - tw / 2, y + r + 3], [x - tw / 2, y - r - th - 4], [x + r + 5, y - th / 2], [x - r - 5 - tw, y - th / 2], [x + r + 2, y + r * 0.4], [x - r - tw, y + r * 0.4]]) {
      const b = [lx - 2, ly, lx + tw + 2, ly + th]; if (b[0] < ox + 2 || b[1] < oy + 2 || b[2] > ox + M - 2 || b[3] > oy + M - 2 || boxes.some(q => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1])) continue;
      boxes.push(b); c.textAlign = 'center'; const mx = lx + tw / 2; c.font = f1; say(t, mx, ly + 11 * K, m.col); if (u) { c.font = f2; say(u, mx, ly + 23.5 * K, '#f1f4f6'); } break;
    }
  }
  // header
  c.textAlign = 'left'; c.font = mapFont(22 * K); say(w.name.toUpperCase(), ox, oy - 23 * K, '#fff'); const nw = c.measureText(w.name.toUpperCase()).width; c.font = mapFont(14 * K, 600); say('TACTICAL MAP  ·  YOU ARE IN ' + mapGrid(p.x, p.y), ox + nw + 12 * K, oy - 23.5 * K, '#c3ced8');
  { const hp = clamp(p.hp / 100, 0, 1), bw = 110 * K, bx = ox + M - bw, by = oy - 33 * K; // the weapon panel is hidden meanwhile, so your health is here
    c.textAlign = 'right'; c.font = mapFont(14 * K); say(p.dead ? 'DOWN' : 'HEALTH ' + Math.ceil(p.hp), bx - 8 * K, oy - 23.5 * K, hp < 0.35 ? '#ff7a64' : '#e8edf2');
    c.fillStyle = 'rgba(255,255,255,.2)'; c.fillRect(bx, by, bw, 9 * K); c.fillStyle = hp < 0.35 ? '#ff5a45' : '#e8edf2'; c.fillRect(bx, by, bw * hp, 9 * K); }
  if (MAPS.colW) mapColumn(c, ox + M + 20 * K, oy, MAPS.colW, M, K, live);
  else { c.textAlign = 'center'; c.font = mapFont(13 * K, 600); say(mapHelp(), ox + M / 2, oy + M + 18 * K, '#c3ced8'); }
}
function mapGrid(x, y) { return String.fromCharCode(65 + clamp((x / 600) | 0, 0, 25)) + (clamp((y / 600) | 0, 0, 98) + 1); }
function mapHelp() { return BIND.pad ? controlLabel('KeyZ') + ': waypoint' : 'Click or ' + controlLabel('KeyZ') + ': waypoint'; }
/* right of the map: the clock, the suggested order, extras found, and a legend of what this map holds */
function mapColumn(c, x, y, W, H, K, live) {
  const w = G.world, p = G.player, row = 25 * K; let yy = y;
  c.fillStyle = 'rgba(12,16,21,.9)'; c.fillRect(x, y, W, H); c.strokeStyle = 'rgba(255,255,255,.14)'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, W - 1, H - 1);
  const pad = 12 * K, x0 = x + pad, x1 = x + W - pad, bot = y + H - pad;
  const head = (t, right) => { yy += 24 * K; c.font = mapFont(13.5 * K); c.textAlign = 'left'; c.fillStyle = MAP_COL.pad; c.fillText(t, x0, yy); if (right) { c.textAlign = 'right'; c.fillStyle = '#c3ced8'; c.fillText(right, x1, yy); } yy += 7 * K; c.fillStyle = 'rgba(255,210,60,.35)'; c.fillRect(x0, yy, x1 - x0, 1); yy += 5 * K; };
  const line = (m, t, sub, right, col, num) => {
    const my = yy + row / 2; mapMark(c, m, x0 + 11 * K, my, (m.st === 'done' ? 11 : m.sh === 'diamond' ? 11 : 9.6) * K, true); c.textAlign = 'left'; c.font = mapFont(15 * K); c.fillStyle = col;
    const tx = x0 + 30 * K; c.fillText(t, tx, my + 5 * K); if (sub) { const tw = c.measureText(t).width; c.font = mapFont(12 * K, 600); if (tx + tw + 8 * K + c.measureText(sub).width < x1 - 46 * K) { c.fillStyle = '#aebac6'; c.fillText(sub, tx + tw + 8 * K, my + 4.6 * K); } }
    c.textAlign = 'right'; c.font = mapFont(14 * K, 600); c.fillStyle = '#e8edf2'; if (right) c.fillText(right, x1, my + 5 * K); yy += row;
  };
  const left = Math.max(0, missionLimit() - (G.clock || 0)), dist = m => mapM(Math.hypot(m.x - p.x, m.y - p.y));
  const fake = MAPS.leg || (MAPS.leg = { st: 'open' }), icon = m => { if (m.sh !== 'wp') return m; fake.sh = 'gem'; fake.col = m.col; fake.icon = 'order'; fake.req = true; return fake; };
  // legend first in the reckoning: it keeps its room at the bottom
  const seen = new Map(), add = (key, m, t) => { if (!seen.has(key)) seen.set(key, [m, t]); };
  for (let i = 0; i < MAPS.n; i++) { const m = MAPS.list[i];
    if (m.st === 'unk') { const e = m.sh === 'tri'; add(e ? 'ue' : 'u', m, e ? 'Enemy site?' : 'Unknown site'); } else if (m.st === 'done') add('d', m, 'Done');
    else if (m.sh === 'dot') add(m.name, m, m.name); else if (m.sh === 'chev') add('lz', m, 'Landing zone'); else if (m.sh === 'tri') add('s', m, 'Enemy site'); }
  const L = [...seen.values()]; if (MAPS.list.slice(0, MAPS.n).some(m => m.warn)) L.push([null, 'No jets inside', 'aa']);
  if (w.h25 && w.h25.ramps.length) L.push([null, 'Ramp up', 'ramp']); if (w.h25 && w.h25.trenches.length) L.push([null, 'Trench', 'trench']); if (w.nests.some(n => !n.dead)) L.push([null, 'Enemy ground', 'hot']); L.push([null, 'Hunting you', 'red']); if (MAPB.n) L.push([null, 'Unaware', 'pale']);
  const lr = 19 * K, rows = Math.ceil(L.length / 2), legH = rows * lr + 36 * K + 26 * K, stop = bot - legH;
  head(G.phase === 'obj' ? 'SUGGESTED ORDER' : 'GET OUT', G.departed ? 'DESTROYER GONE' : fmtTime(Math.ceil(left)) + ' LEFT');
  if (live) { const O = MAPS.order, room = Math.max(2, Math.floor((stop - yy - 30 * K) / row)); O.forEach((q, i) => { if (O.length > room && i >= room - 1 && !q.pad) return; line(icon(q), (q.pad ? '' : q.n + '  ') + q.name, q.go && !q.pad ? 'UNDER WAY' : '', i === 0 && MAPS.path ? mapM(Math.max(MAPS.path.len, Math.hypot(q.x - p.x, q.y - p.y))) : dist(q), i === 0 ? '#ffe9a8' : '#e8edf2'); if (i === 0) { c.fillStyle = 'rgba(255,224,122,.13)'; c.fillRect(x + 1, yy - row, W - 2, row); c.fillStyle = '#ffe07a'; c.fillRect(x, yy - row, 2.5, row); } }); }
  // extras: things found that are worth a detour, nearest first
  const ex = []; for (let i = 0; i < MAPS.n; i++) { const m = MAPS.list[i]; if (m.st === 'open' && (m.sh === 'gem' || m.sh === 'wp' && !(MAPS.order[0] && MAPS.order[0].sh === 'wp') || !m.req && (m.sh === 'circle' || m.sh === 'tri' || m.sh === 'diamond'))) ex.push(m); }
  ex.sort((a, b) => (b.sh === 'gem') - (a.sh === 'gem') || d2(a.x, a.y, p.x, p.y) - d2(b.x, b.y, p.x, p.y));
  if (ex.length && stop - yy > 30 * K + row) { head('ON THE WAY'); for (const m of ex) { if (yy + row > stop) break; line(icon(m), m.name, m.go && m.sh !== 'gem' ? 'UNDER WAY' : m.sub, dist(m), '#d5dde5'); } }
  yy = stop; head('LEGEND');
  L.forEach(([m, t, kd], i) => {
    const lx = x0 + (i % 2) * (x1 - x0) / 2, ly = yy + ((i / 2) | 0) * lr + lr / 2, gx = lx + 8 * K;
    if (m) mapMark(c, m, gx, ly, (m.sh === 'dot' ? 10 : m.st === 'done' ? 11 : 7.6) * K, true);
    else if (kd === 'aa') { c.strokeStyle = 'rgba(255,100,80,.95)'; c.lineWidth = 1.6; c.setLineDash([3, 2.5]); c.beginPath(); c.arc(gx, ly, 6.5 * K, 0, TAU); c.stroke(); c.setLineDash([]); }
    else if (kd === 'ramp') { c.strokeStyle = '#fff8e1'; c.lineWidth = 2; c.beginPath(); for (const o of [-4, 1]) { c.moveTo(gx + o * K, ly - 4 * K); c.lineTo(gx + (o + 4) * K, ly); c.lineTo(gx + o * K, ly + 4 * K); } c.stroke(); }
    else if (kd === 'trench') { c.lineCap = 'round'; c.strokeStyle = 'rgba(200,196,186,.5)'; c.lineWidth = 8 * K; c.beginPath(); c.moveTo(gx - 4 * K, ly); c.lineTo(gx + 4 * K, ly); c.stroke(); c.strokeStyle = '#1b1a1a'; c.lineWidth = 5 * K; c.stroke(); c.lineCap = 'butt'; }
    else if (kd === 'hot') { c.fillStyle = 'rgba(255,96,32,.45)'; c.beginPath(); c.arc(gx, ly, 7 * K, 0, TAU); c.fill(); }
    else { c.fillStyle = kd === 'red' ? '#ff4632' : '#e8a596'; c.beginPath(); c.arc(gx, ly, 3.6 * K, 0, TAU); c.fill(); }
    c.textAlign = 'left'; c.font = mapFont(13 * K, 600); c.fillStyle = '#c9d3dc'; c.fillText(t, lx + 21 * K, ly + 4.4 * K);
  });
  c.font = mapFont(13 * K, 600); c.textAlign = 'left'; c.fillStyle = '#fff'; c.fillText(mapHelp(), x0, bot - 1); c.textAlign = 'right'; c.fillStyle = '#9fb0c0'; c.fillText('Release ' + controlLabel('Tab'), x1, bot - 1);
}
/* every frame of play (09-render): eases in while the key is held and out after */
function drawTacticalMap(dt) {
  const open = !!keys.Tab, was = MAPS.a; if (!open && !was) return;
  MAPS.a = mapStill() ? +open : clamp(was + (open ? 1 : -1) * (dt || 1 / 60) / 0.13, 0, 1); if (!MAPS.a) return;
  const w = G.world, p = G.player, a = MAPS.a * (2 - MAPS.a), f = mapStill() ? 0.35 : G.t * 0.9 % 1;
  mapReady(); mapLayout();
  if (!was || MAPS.lw !== w || G.t - MAPS.t > 0.15 || G.t < MAPS.t) { mapMarks(); mapBunch(); }
  if (!was) { MAPS.ovT = 0; MAPS.planT = 0; }
  if ((MAPS.planT -= dt || 0) <= 0) mapPlan();
  if ((MAPS.ovT -= dt || 0) <= 0) { MAPS.ovT = 0.2; mapOverlay(); }
  const K = MAPS.K, M = MAPS.M, ox = MAPS.ox, oy = MAPS.oy, k = MAPS.k, X = x => ox + x * k, Y = y => oy + y * k;
  ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = 'rgba(5,8,12,.88)'; ctx.fillRect(0, 0, VW, VH);
  if (a < 1) { const s = 0.97 + 0.03 * a; ctx.translate(VW / 2, VH / 2); ctx.scale(s, s); ctx.translate(-VW / 2, -VH / 2); }
  ctx.imageSmoothingEnabled = true; ctx.drawImage(MAPS.cv, ox, oy, M, M);
  { const vw = VW / SCALE * k, vh = VH / SCALE / V25.KY * k, x0 = Math.max(ox, X(G.cam.x) - vw / 2), y0 = Math.max(oy, Y(G.cam.y) - vh / 2), x1 = Math.min(ox + M, X(G.cam.x) + vw / 2), y1 = Math.min(oy + M, Y(G.cam.y) + vh / 2);
    ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0); }
  drawBunches(ctx, x => X(x), y => Y(y), 3 * K, 1e5);
  ctx.drawImage(MAPS.ov, 0, 0, VW, VH);
  for (let i = 0; i < MAPS.n; i++) { const m = MAPS.list[i]; if (m.go && m.st === 'open') { mapPulse(ctx, X(m.x), Y(m.y), 16 * K, m.col, f); ctx.globalAlpha = a; } }
  mapPings(ctx, X, Y, 9 * K, f); ctx.globalAlpha = a;
  for (const b of G.beacons) { ctx.fillStyle = 'rgb(' + catRgb(b.c) + ')'; ctx.beginPath(); ctx.arc(X(b.x), Y(b.y), 4 * K, 0, TAU); ctx.fill(); }
  { const x = X(p.dead && p.deadX != null ? p.deadX : p.x), y = Y(p.dead && p.deadX != null ? p.deadY : p.y); if (!p.dead) { ctx.fillStyle = 'rgba(255,250,225,.24)'; ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, 46 * K, p.ang - 0.42, p.ang + 0.42); ctx.closePath(); ctx.fill(); mapPulse(ctx, x, y, 14 * K, '#fff', f); ctx.globalAlpha = a; } mapSoldier(ctx, x, y, 10 * K); }
  const q = open && mapAt(mouse.sx, mouse.sy); // cursor with its grid square and distance
  if (q) {
    const x = mouse.sx, y = mouse.sy, t = mapGrid(q.x, q.y) + ' · ' + mapM(Math.hypot(q.x - p.x, q.y - p.y)); ctx.font = mapFont(Math.round(13 * K)); ctx.textAlign = 'left';
    for (const [col, lw] of [['rgba(8,11,15,.85)', 4], ['#fff', 1.6]]) { ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x - 9, y); ctx.lineTo(x - 3, y); ctx.moveTo(x + 3, y); ctx.lineTo(x + 9, y); ctx.moveTo(x, y - 9); ctx.lineTo(x, y - 3); ctx.moveTo(x, y + 3); ctx.lineTo(x, y + 9); ctx.stroke(); }
    const tw = ctx.measureText(t).width, tx = x + 12 + tw + 8 > ox + M ? x - 20 - tw : x + 12; ctx.fillStyle = 'rgba(10,14,19,.88)'; ctx.fillRect(tx, y + 8, tw + 10, 18 * K); ctx.fillStyle = '#fff'; ctx.fillText(t, tx + 5, y + 8 + 13.5 * K);
  }
  ctx.restore(); ctx.globalAlpha = 1; ctx.textAlign = 'left';
}
