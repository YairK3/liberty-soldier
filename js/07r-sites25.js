/* ===================== 2.5D enemy installations of the Swarm (added 2026-12-25) =====================
   The Brood Warren (walls, corner towers, gate, supply crate), the Burst-Pod Bed and the Bile Mound of 06e-outposts, in the tilted view.
   Baked by tools/bake/sites25.js with the hives' renderer, so they share material and light; drawn with the pl25 helpers (07p-player25).
   Off (V25.on false) nothing here loads or draws; the Tithe's and the Coda's sites keep their old art.
   Hooks: site25Draw (drawOutposts), site25Lights (outLights), site25Spit (outMortar), site25Lift and site25Pod (drawOutAir), drawSiteCharge25
   in 06e; site25Ground (t25Decals, 07o-terrain25): the resin floor and the walls' shadows go into the ground tiles.
   A warren is cut into stretches of about 31 units, towers and gate tusks. Each is an entry of its own in the depth queue, so the soldier and
   the bugs pass in front of or behind every one, and only the stretch that hides him fades. The stretches run along q.walls, whose sides
   always lie along x or y (fortWalls): those are the two directions that are baked. */
/* SITE25: written by tools/bake/sites25-table.mjs */
const SITE25 = {
  'site25-gate': {ppu: 5,sppu: 2,zmax: 96,w: 1044,h: 394,meta: {},cells: [[0,0,268,302,122,216],[270,0,270,342,148,250],[542,0,248,316,122,218],[792,0,250,392,126,298]],scells: [[0,0,304,228,92,132],[304,0,304,228,92,132],[608,0,304,228,92,132],[912,0,304,228,92,132]],r: [23,24,23,25],top: [77,77,85,85]},
  'site25-mound': {ppu: 4,sppu: 2,zmax: 70,w: 2010,h: 1132,meta: {vent: [13,0,44]},cells: [[0,0,400,354,192,186],[402,0,400,344,192,176],[804,0,400,344,192,176],[1206,0,400,344,192,176],[1608,0,400,344,192,176],[0,356,400,344,192,176],[402,356,400,354,192,186],[804,356,400,372,192,204],[1206,356,400,384,192,216],[1608,356,400,388,192,220],[0,746,400,384,192,216],[402,746,400,372,192,204],[804,746,402,344,194,176]],scells: [[0,0,360,292,144,144],[360,0,360,292,144,144],[720,0,360,292,144,144],[1080,0,360,292,144,144],[0,292,360,292,144,144],[360,292,360,292,144,144],[720,292,360,292,144,144],[1080,292,360,292,144,144],[0,584,360,292,144,144],[360,584,360,292,144,144],[720,584,360,292,144,144],[1080,584,360,292,144,144],[0,876,360,292,144,144]],r: [52,52,52,52,52,52,52,52,52,52,52,52,52],top: [59,59,59,59,59,59,59,59,59,59,59,59,31]},
  'site25-pods': {ppu: 5,sppu: 2,zmax: 90,w: 1888,h: 492,meta: {pods: [[24.4,10.8,34],[2.1,23.4,43],[-23,15,31],[-23.5,-10.4,38],[-2.3,-25.3,33],[20.5,-13.4,46]]},cells: [[0,0,460,478,228,296],[462,0,482,490,238,308],[946,0,460,478,228,296],[1408,0,478,444,232,252]],scells: [[0,0,380,304,140,160],[380,0,380,304,140,160],[760,0,380,304,140,160],[1140,0,380,304,140,160]],r: [46,46,46,49],top: [78,78,78,41]},
  'site25-tower': {ppu: 5,sppu: 2,zmax: 110,w: 1052,h: 412,meta: {lamp: [0,0,79]},cells: [[0,0,260,396,144,308],[262,0,244,406,100,304],[508,0,270,404,126,304],[780,0,270,410,144,304]],scells: [[0,0,300,228,88,136],[300,0,300,228,88,136],[600,0,300,228,88,136],[900,0,300,228,88,136]],r: [23,23,25,25],top: [98,94,97,97]},
  'site25-wallx': {ppu: 5,sppu: 2,zmax: 76,w: 1776,h: 328,meta: {},cells: [[0,0,294,316,148,230],[296,0,294,326,148,238],[592,0,294,322,148,236],[888,0,294,278,148,190],[1184,0,294,290,148,202],[1480,0,294,290,148,202]],scells: [[0,0,252,160,76,88],[252,0,252,160,76,88],[504,0,252,160,76,88],[756,0,252,160,76,88],[0,160,252,160,76,88],[252,160,252,160,76,88]],r: [29,29,29,29,29,29],top: [60,63,62,69,72,71]},
  'site25-wally': {ppu: 5,sppu: 2,zmax: 76,w: 1264,h: 354,meta: {},cells: [[0,0,210,316,110,198],[212,0,208,312,108,196],[422,0,210,352,108,236],[634,0,210,312,102,196],[846,0,204,312,96,196],[1052,0,210,320,102,204]],scells: [[0,0,216,176,64,92],[216,0,216,176,64,92],[432,0,216,176,64,92],[648,0,216,176,64,92],[0,176,216,176,64,92],[216,176,216,176,64,92]],r: [22,22,22,21,22,21],top: [60,63,62,60,63,62]},
};
/* end SITE25 */
const SI25 = { ok: false, miss: null, lab: [], top: 1e6 - 1, pt: { x: 0, y: 0 } };
if (V25.on) for (const n in SITE25) { const A = PL25.at[n] = SITE25[n]; A.name = n; A.set = 'site'; A.cut = true; A.sh = false; A.f = { c: n, n: n + '-n', h: n + '-h', g: n + '-g', s: n + '-s' }; PL25.meta[n] = A.meta; } // cut: not in the player side's file list; the shadows are ours
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'sites25', files: (b, w) => {
  if (!V25.on || (w && w.faction && w.faction !== 'bugs')) return []; const lit = typeof lit25Enabled === 'function' && typeof GLX !== 'undefined' && GLX.on, out = T25_KITS[b] ? [] : ['t25/floor', 't25/floor-n']; // a planet with 2.5D ground has the floor in its set
  for (const n in SITE25) if (site25Has(w, n)) for (const l in SITE25[n].f) if (lit || (l !== 'n' && l !== 'h')) out.push(SITE25[n].f[l]); return out; } });
const site25Has = (w, n) => !w || !w.outposts || w.outposts.some(q => q.k === (n === 'site25-pods' ? 'aa' : n === 'site25-mound' ? 'mortar' : 'fort')); // only what this planet has is loaded
function site25Ready() { const w = G.world; if (SI25.ok === w) return true; let ok = true; for (const n in SITE25) if (site25Has(w, n)) if (!pimg(n) || !pimg(n + '-s')) ok = false; if (ok) SI25.ok = w; return ok; }
function site25On() { return V25.on && P25.on && PL25.ready && paintOn() && site25Ready(); }

/* ---------- the parts of a warren ---------- */
function site25Parts(q) {
  if (q.s25) return q.s25; const P = [], R = q.R, corner = (x, y) => Math.abs(x - q.x) > R - 1 && Math.abs(y - q.y) > R - 1; let v = Math.floor(t25Hash(Math.round(q.x), Math.round(q.y)) * 3), k = 0;
  const add = (n, i, x, y, r, h, dk) => P.push({ n, i, x, y, r, h, key: dk || 0, q });
  for (const s of fortWalls(q)) {
    const L = Math.hypot(s.x1 - s.x0, s.y1 - s.y0), ux = (s.x1 - s.x0) / L, uy = (s.y1 - s.y0) / L, flat = Math.abs(ux) > Math.abs(uy), mx = (s.x0 + s.x1) / 2, my = (s.y0 + s.y1) / 2;
    // room left at each end for the tower or tusk that closes it (more where the wall runs on in front of it)
    const c0 = corner(s.x0, s.y0), c1 = corner(s.x1, s.y1), pad = (c, dn) => flat ? (c ? 6 : 14) : dn ? (c ? 17 : 21) : (c ? 9 : 14), a = pad(c0, uy > 0), b = L - pad(c1, uy < 0), n = Math.max(1, Math.round((b - a) / 31)), st = (b - a) / n;
    for (let j = 0; j < n; j++) { const d = a + st * (j + 0.5); v = (v + 1 + (Math.floor(t25Hash(k++, Math.round(q.x)) * 7) & 1)) % 3; const far = flat ? my > q.y : mx > q.x; add(flat ? 'site25-wallx' : 'site25-wally', v + (far ? 3 : 0), s.x0 + ux * d, s.y0 + uy * d, flat ? 12 : 1, flat ? 30 : 34); }
    if (!c0) add('site25-gate', flat ? (ux > 0 ? 1 : 0) : uy > 0 ? 3 : 2, s.x0 + ux * 5, s.y0 + uy * 5, 9, 50, 0.5);
    if (!c1) add('site25-gate', flat ? (ux > 0 ? 0 : 1) : uy > 0 ? 2 : 3, s.x1 - ux * 5, s.y1 - uy * 5, 9, 50, 0.5);
  }
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y], i) => add('site25-tower', i, q.x + x * R, q.y + y * R, 10, 78, 0.6));
  return q.s25 = P;
}
/* all wall shadows of a warren in one picture (ground coordinates, 2 px a unit), the darkest where they overlap, so the joints don't show */
function site25Shade(q) {
  if (q.s25sh) return q.s25sh; const E = q.R + 90, N = Math.ceil(E * 4), A = new Uint8ClampedArray(N * N), src = {};
  for (const p of site25Parts(q)) { const S = SITE25[p.n], im = pimg(p.n + '-s'); if (!im) return null;
    let d = src[p.n]; if (!d) { const c = document.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); d = src[p.n] = { w: c.width, a: g.getImageData(0, 0, c.width, c.height).data }; }
    const [sx, sy, w, h, ox, oy] = S.scells[p.i], x0 = Math.round((p.x - q.x + E) * 2 - ox), y0 = Math.round((p.y - q.y + E) * 2 - oy);
    for (let y = 0; y < h; y++) { const Y = y0 + y; if (Y < 0 || Y >= N) continue; for (let x = 0; x < w; x++) { const X = x0 + x; if (X < 0 || X >= N) continue; const v = d.a[((sy + y) * d.w + sx + x) * 4 + 3], i = Y * N + X; if (v > A[i]) A[i] = v; } } }
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), I = g.createImageData(N, N); for (let i = 0; i < A.length; i++) I.data[i * 4 + 3] = A[i]; g.putImageData(I, 0, 0); c.E = E; return q.s25sh = c;
}
function site25Patch() { // a piece from the middle of the nest floor with a torn edge: the big roots stay big under a lone mound
  if (SI25.patch) return SI25.patch; const im = t25Floor(); if (!im) return null; const N = 640, K = im.width / 610, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), I = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = (x / N - 0.5) * 2, v = (y / N - 0.5) * 2, d = Math.hypot(u, v), n = t25Noise(u * 5 + 40, v * 5 + 40) * 0.36 + t25Noise(u * 15 + 90, v * 15 + 90) * 0.2; I.data[(y * N + x) * 4 + 3] = 255 * clamp((0.68 + n * 0.62 - d) * 7, 0, 1) * clamp((1 - d) * 12, 0, 1); }
  g.putImageData(I, 0, 0); g.globalCompositeOperation = 'source-in'; g.drawImage(im, 190 * K, 170 * K, 250 * K, 250 * K, 0, 0, N, N); return SI25.patch = c;
}
/* what lies on the ground, in plain ground coordinates: into the terrain tiles, or straight onto the ground of a planet without them */
function site25Floor(q, g) {
  const fort = q.k === 'fort', im = fort ? t25Floor() : site25Patch(), S = fort ? q.R * 3.1 : 210; if (im) { g.globalAlpha = 0.95; g.drawImage(im, q.x - S / 2, q.y - S / 2, S, S); }
  if (q.k === 'fort') { const c = site25Shade(q); if (c) { g.globalAlpha = 0.85; g.drawImage(c, q.x - c.E, q.y - c.E, c.E * 2, c.E * 2); } } g.globalAlpha = 1;
}
function site25Ground(w, g, near) { // t25Decals
  tb25Ground(w, g, near); // the Tithe's floors (07s)
  for (const q of w.outposts || []) if (q.fac === 'bugs' && q.k !== 'watch' && near(q.x, q.y, q.k === 'fort' ? q.R * 1.6 + 60 : 120)) { if (site25Ready()) site25Floor(q, g); else SI25.miss = w; }
}

/* ---------- drawing (drawOutposts): true = this site is done ---------- */
function site25Draw(q, dd, vis) {
  if (!V25.on || q.fac !== 'bugs' || q.k === 'watch' || !site25On()) return false;
  const w = G.world, fort = q.k === 'fort', near = vis(q.x, q.y, fort ? q.R + 110 : 130);
  if (SI25.miss === w) { SI25.miss = null; gtStaleAll(); } // tiles baked before the art was in
  if (q.k === 'aa' && !q.dead && q.found && dd < (AA_R + 500) ** 2) site25Ring(q.x, q.y, AA_R, 'rgba(255,80,60,' + (0.3 + 0.12 * Math.sin(G.t * 2)) + ')', 3);
  if (!near) return true;
  if (!t25Ready(w)) { ctx.save(); ctx.translate(0, v25Lift(groundZ(q.x, q.y))); site25Floor(q, ctx); ctx.restore(); }
  if (fort) { for (const p of site25Parts(q)) if (vis(p.x, p.y, 50)) V25Q.add(v25Key(p.y + p.key), drawSitePart25, p); v25Put(drawSiteCrate25, q); if (dd < 360 * 360 && !G.termPanel) V25Q.add(SI25.top, drawSiteLabel25, q); return true; }
  v25Put(q.k === 'aa' ? drawSitePods25 : drawSiteMound25, q);
  if (!q.dead && dd < 330 * 330 && !G.termPanel) V25Q.add(SI25.top, drawSiteLabel25, q);
  return true;
}
function site25Ring(x, y, r, col, lw) { // a wide dashed ring that follows the ground up and down
  ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.setLineDash([22, 14]); ctx.lineDashOffset = -G.t * 12; ctx.beginPath();
  for (let k = 0; k <= 96; k++) { const a = k / 96 * TAU, X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r, Z = Y + v25Lift(groundZ(X, Y)); if (k) ctx.lineTo(X, Z); else ctx.moveTo(X, Z); } ctx.stroke(); ctx.setLineDash([]);
}
function site25Cast(n, i, x, y) { // a cell's own shadow, on the ground (shadow pass)
  const S = SITE25[n], im = pimg(n + '-s'), c = S.scells[i], u = 1 / S.sppu; ctx.globalAlpha = 0.85; ctx.drawImage(im, c[0], c[1], c[2], c[3], x - c[4] * u, y - c[5] * u + v25Lift(groundZ(x, y)), c[2] * u, c[3] * u); ctx.globalAlpha = 1;
}
function drawSitePart25(p) {
  const P = PL25, t = G.t; pl25Begin(p.x, p.y); pl25Fade(p, p.x, p.y, p.r, p.h);
  P.ga = p.n === 'site25-tower' ? (Math.sin(t * 3 + p.i * 1.9) > -0.6 ? 0.8 : 0.25) : p.n === 'site25-gate' ? 0.6 + 0.2 * Math.sin(t * 2.2 + p.i) : 0.45 + 0.15 * Math.sin(t * 1.7 + p.x);
  pl25Cell(p.n, p.i); if (p.n === 'site25-tower' && P.ga > 0.5) pl25Lamp(0, P.meta[p.n].lamp, '255,150,60', 20, 0.35); pl25End();
}
/* the supply crate: the soldiers' own, a size up */
function drawSiteCrate25(q) {
  const P = PL25, op = q.open ? q.openT : 0, k = q.big ? 1.45 : 1.3, i = 1 + (q.gap & 1) * 13; if (!pl25Ok('kit-crate0', 'kit-crate1')) return;
  if (P.shade && !q.open) { const pu = 0.5 + 0.5 * Math.sin(G.t * 4); pods25Ring(q.x, q.y, 32 + pu * 3, 'rgba(255,224,138,' + (0.25 + 0.35 * pu) + ')', 1.5); }
  pl25Begin(q.x, q.y); if (op < 1) pl25Cell('kit-crate0', i, 0, 0, 0, null, k); if (op > 0) { P.a = op; pl25Cell('kit-crate1', i, 0, 0, 0, null, k); P.a = 1; }
  if (op > 0) pl25Lamp(0, [0, 0, 14], '255,224,138', 26, 0.3 * op); else if (Math.sin(G.t * 4) > 0) { const m = P.meta['kit-crate0'].lamp; pl25Lamp(i / 16 * TAU, [m[0] * k, m[1] * k, m[2] * k], '255,206,90', 8, 1); }
  pl25End();
}
function drawSitePods25(q) {
  const P = PL25, t = G.t, fire = !q.dead && q.fireT > 0, st = Math.floor(t * 7) & 1, i = q.dead ? 3 : fire ? 1 + st : 0;
  if (P.shade) { site25Cast('site25-pods', i, q.x, q.y); site25Hit(q); return; }
  pl25Begin(q.x, q.y); pl25Fade(q, q.x, q.y, 34, 52); P.fl = q.flash > 0 ? Math.min(0.6, q.flash * 4) : 0;
  P.ga = q.dead ? 0 : fire ? 0.9 : 0.24 + 0.12 * Math.sin(t * 2.6 + q.ph); const b = q.dead ? 0 : 0.012 * Math.sin(t * 2.6 + q.ph); ctx.scale(1 - b * 0.6, 1 + b + (fire ? 0.02 * Math.sin(t * 44) : 0)); pl25Cell('site25-pods', i); P.fl = 0;
  if (!q.dead) { pl25Lamp(0, [0, 0, 66], '255,150,60', 13, 0.22 + 0.14 * Math.sin(t * 5)); if (fire) P.meta['site25-pods'].pods.forEach((m, k) => { if ((k & 1) === st) pl25Lamp(0, [m[0], m[1], m[2] + 4], '255,190,90', 24, 0.75); }); }
  pl25End();
  if (fire && q.s25st !== st) P.meta['site25-pods'].pods.forEach((m, k) => { if ((k & 1) === st) fx25Muzzle(q.x + m[0], q.y + m[1], m[2] + 10, q.tgt ? Math.atan2(q.tgt.y - q.y, q.tgt.x - q.x) : q.ang, true, '#ffb450', 'c'); });
  q.s25st = fire ? st : -1;
}
function drawSiteMound25(q) {
  const P = PL25, t = G.t, k = q.kick || 0, n = 'site25-mound', i = q.dead ? 12 : pl25Yaw(q.aim, 12);
  if (P.shade) { site25Cast(n, i, q.x, q.y); site25Hit(q); return; }
  pl25Begin(q.x, q.y); pl25Fade(q, q.x, q.y, 36, 34); P.fl = q.flash > 0 ? Math.min(0.6, q.flash * 4) : 0;
  if (q.dead) { P.ga = 0; pl25Cell(n, 12); P.fl = 0; pl25End(); return; }
  const br = Math.sin(t * 2.2 + q.ph); P.ga = 0.3 + 0.1 * br + 0.5 * k; ctx.scale(1 + 0.012 * br + 0.05 * k, 1 + 0.02 * br - 0.09 * k); // it breathes, and heaves as it spits
  pl25Turn(n, q.aim, 12); P.fl = 0; pl25Lamp(q.aim, P.meta[n].vent, '255,170,50', 13 + 16 * k, 0.25 + 0.08 * br + 0.6 * k); pl25End();
}
function site25Hit(q) { if (q.flash > 0) pods25Ring(q.x, q.y, OUT_DEF[q.k].solid + 12, 'rgba(255,230,180,' + Math.min(1, q.flash * 4) + ')', 3); }
function drawSiteLabel25(q) { // over everything, above the site's top
  const z = groundZ(q.x, q.y), dd = d2(G.player.x, G.player.y, q.x, q.y), fort = q.k === 'fort', y = q.y + v25Lift(z + (fort ? 48 : q.k === 'aa' ? 102 : 84)), D = OUT_DEF[q.k];
  const [txt, col] = outText(q, dd); ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(txt, q.x, y); ctx.fillStyle = col; ctx.fillText(txt, q.x, y);
  if (!fort && q.hp < q.max) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(q.x - 24, y + 6, 48, 5); ctx.fillStyle = D.col; ctx.fillRect(q.x - 24, y + 6, 48 * clamp(q.hp / q.max, 0, 1), 5); }
}
/* a demolition charge (either faction's site): the small brother of the Sunder charge */
function drawSiteCharge25(c) {
  const on = Math.sin(G.t * (c.t < 1.5 ? 40 : 14)) > 0; if (PL25.shade) pods25Ring(c.x, c.y, 100, 'rgba(255,90,60,' + (0.3 + (on ? 0.3 : 0)) + ')', 2);
  if (!pl25Ok('obj-charge')) return; pl25Begin(c.x, c.y); pl25Cell('obj-charge', on ? 1 : 2, 0, 0, 0, null, 0.36); if (on) pl25Lamp(0, [0, 0, 18], '255,60,40', 13, 0.9); pl25End();
}
pl25Shadows('drawSiteCrate25', 'drawSitePods25', 'drawSiteMound25', 'drawSiteCharge25');

/* ---------- light, shots ---------- */
function site25Lights(q, L) { // outLights: true = done. The glow itself comes from the atlases' glow layer
  if (!V25.on || q.fac !== 'bugs' || q.k === 'watch' || !site25On()) return false;
  const nk = 0.2 + 0.8 * DN.dark, t = G.t, at = (x, y, z, r, c, a) => L(x, y + v25Lift(groundZ(x, y) + z), r, c, a * nk); // weak by day: the light map is near white then
  if (q.k === 'fort') { for (const p of site25Parts(q)) if (p.n === 'site25-tower') at(p.x, p.y, 50, 130, '255,160,80', 0.42); else if (p.n === 'site25-gate') at(p.x, p.y, 10, 90, '255,150,70', 0.4); if (!q.open) at(q.x, q.y, 10, 90, '255,224,138', 0.3); return true; }
  if (q.dead) { at(q.x, q.y, 10, 80, '255,120,60', 0.15 + 0.08 * Math.sin(t * 9 + q.ph)); return true; }
  if (q.k === 'aa') { const f = q.fireT > 0 ? 0.6 * Math.abs(Math.sin(t * 25)) : 0; at(q.x, q.y, 40, 170, '255,170,80', 0.4); if (f) L(q.x, q.y + v25Lift(groundZ(q.x, q.y) + 40), 190, '255,190,100', f * 0.5); }
  else at(q.x, q.y, 30, 130, '255,170,40', 0.35 + q.kick * 0.5);
  return true;
}
function site25Spit(q) { // outMortar: the gob leaves the vent, not the ground
  if (!V25.on || !site25On()) return false; const c = Math.cos(q.aim), s = Math.sin(q.aim), x = q.x + c * 14, y = q.y + s * 14;
  if (fx25On()) { fx25Blood(x, y, 46, c, s, 12, '#ffb21e', 110); fx25Light(x, y, 54, 170, 255, 180, 60, 1.2, 0.2); } else burst(x, y + v25Lift(groundZ(x, y) + 46), 12, '#ffb21e', 120, 0.5, 3); return true;
}
/* world-y offsets for a mortar shell on its way (f = 0..1): from the vent down to the ground it hits; its shadow; 0 top-down */
function site25Lift(s, f) { return V25.on ? v25Lift(lerp(groundZ(s.sx, s.sy) + (s.bug ? 46 : tb25Head()), groundZ(s.tx, s.ty), f)) : 0; }
function site25Pod(q, n) { // where flak round n leaves a Burst-Pod Bed; null = the old place
  if (!V25.on || q.fac !== 'bugs' || !site25On()) return null; const m = PL25.meta['site25-pods'].pods[((n % 6) + 6) % 6], p = SI25.pt; p.x = q.x + m[0]; p.y = q.y + m[1] + v25Lift(groundZ(q.x, q.y) + m[2] + 8); return p;
}
