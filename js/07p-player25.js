/* ===================== 2.5D player side: loading and drawing the p25 atlases (docs/25d.md, tools/bake/NOTES-p25.md) =====================
   Off (V25.on false) nothing here loads or draws. Atlases live in assets/painted/p25: <name>.webp colour, -n normal, -h height, -g glow,
   -t trim on neutral paint (tinted here), -s ground shadow; layouts in <set>.json: cells [x, y, w, h, ax, ay] at ppu px per world unit,
   scells the same for the shadow at sppu, meta = pivots and muzzle points in the thing's own frame (+x forward, +y its right, z up).
   A cell is one yaw (cell i of n = heading i / n of a turn, clockwise from east); nothing is ever rotated on screen.

   Writing a thing's 2.5D drawing (files 07p-*):
     function pl25Crate(c) {                       // called through a hook at the top of the old draw function:
       if (!pl25Ok('kit-crate0')) return false;    //   function drawCrate(c) { if (pl25Hook(pl25Crate, c)) return; ...old art... }
       pl25Begin(c.x, c.y, 0);                     // stand at ground point x, y (third argument: height above the ground)
       pl25Cell('kit-crate0', pl25Yaw(c.ang, 16), 0, 0, 0);
       pl25End();
       if (PL25.shade) return;                     // bars, labels, rings: only in the body pass
     }
     pl25Shadows('drawCrate');                     // once at load, by name: this queued draw function gets a shadow pass
   Everything in the depth queue whose draw function is registered runs twice a frame: first with PL25.shade = true (pl25Cell then lays
   the shadow layer on the ground, so no shadow ever lies on a body), then normally. pl25Cell also writes the light pass's normals and
   height and notes the glow for the bloom map. */
const PL25 = {
  on: V25.on, ready: false, wait: null, at: {}, meta: {}, shade: false, sets: ['soldier', 'guns', 'kit', 'mech', 'turret', 'ship', 'obj', 'prop', 'tithe'],
  x: 0, y: 0, gz: 0, z: 0,        // the thing being drawn: ground point, ground height, lift
  a: 1, fl: 0, ga: 0.85, nh: true, // alpha, white flash 0..1, glow strength, write normals; reset by pl25Begin
  sx: -V25.SUN[0] / V25.SUN[2], sy: -V25.SUN[1] / V25.SUN[2], // a point z up casts its shadow this far along x, y per unit of z
  only: { tithe: MACH_ID, tbase: MACH_ID }, // sets loaded only on that faction's missions
  G: [], gn: 0, fns: new Set(), reg: [], solT: -1, tint: new Map(),
};
const PL25_LAYERS = ['n', 'h', 'g', 't', 's'];
const PL25_IDLE = new Set(['prop-barrels', 'prop-crates', 'prop-truck', 'prop-antenna', 'prop-bags', 'prop-wire']); // baked, not placed on any map yet
function pl25Add(set, man) { // one set's layouts
  for (const name in man) { const A = man[name]; if (!A || !A.cells) continue;
    const L = A.layers || 'c', f = { c: 'p25/' + name }; for (const l of PL25_LAYERS) if (L.includes(l)) f[l] = 'p25/' + name + '-' + l;
    A.f = f; A.name = name; A.set = set; A.sh = !!(f.s && A.scells && A.scells.length); PL25.at[name] = A; PL25.meta[name] = A.meta || {}; }
}
/* the files of the atlases a mission can need; the soldier's only for the armour weight he wears */
function pl25Files(b, w) {
  if (!PL25.on) return []; const out = [], lit = typeof lit25Enabled === 'function' && typeof GLX !== 'undefined' && GLX.on, wt = PL25_WT[armour().wt] || 'm', fac = w ? w.faction : G.faction;
  for (const name in PL25.at) { const A = PL25.at[name]; if (A.cut || PL25_IDLE.has(name)) continue;
    if (PL25.only[A.set] && PL25.only[A.set] !== fac) continue;
    if (A.set === 'soldier' && !name.endsWith('-' + wt)) continue;
    for (const l in A.f) if (lit || (l !== 'n' && l !== 'h')) out.push(A.f[l]); }
  return out;
}
const PL25_WT = { light: 'l', medium: 'm', heavy: 'h' };
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'player25', files: pl25Files });
if (PL25.on) {
  PL25.wait = Promise.all(PL25.sets.map(s => fetch(PAINT.base + 'p25/' + s + '.json?v=' + (window.__VER || 1)).then(r => r.ok ? r.json() : null).then(m => { if (m) pl25Add(s, m); }).catch(() => {}))).then(() => { PL25.ready = true; });
  const load = paintLoadAll; paintLoadAll = async (b, prog, maxMs) => { await PL25.wait; return load(b, prog, maxMs); }; // the layouts come first: they name the files
  v25Flush = () => { pl25ShadePass(); V25Q.flush(); };
}
function pl25Shadows(...names) { PL25.reg.push(...names); } // names, since most draw functions load later
function pl25ShadePass() { // every registered thing in the queue lays its shadow before any body is drawn
  if (!PL25.ready || !P25.on || !paintOn()) return; while (PL25.reg.length) PL25.fns.add(window[PL25.reg.pop()]); PL25.shade = true;
  for (let i = 0; i < V25Q.n; i++) if (PL25.fns.has(V25Q.fn[i])) V25Q.fn[i](V25Q.a[i], V25Q.b[i]);
  PL25.shade = false;
}
/* run a 2.5D drawing; true = drawn (or nothing to do in the shadow pass), false = draw the old art. P25.on is off while menus draw */
function pl25Hook(fn, a, b) {
  if (!P25.on || !PL25.ready || !paintOn()) return PL25.shade;
  ctx.save(); const r = fn(a, b); ctx.restore(); PL25.fl = 0; return PL25.shade || r !== false;
}
function pl25Ok(...names) { // colour (and shadow) loaded for all of these?
  let ok = true; for (const n of names) { const A = PL25.at[n]; if (!A || !pimg(A.f.c) || (A.sh && !pimg(A.f.s))) ok = false; } return ok;
}
function pl25Yaw(ang, n) { const i = Math.round(ang / TAU * n) % n; return i < 0 ? i + n : i; }
function pl25Begin(x, y, z, gz) { const P = PL25; P.x = x; P.y = y; P.gz = gz == null ? groundZ(x, y) : gz; P.z = z || 0; P.a = 1; P.fl = 0; P.ga = 0.85; P.nh = true; ctx.save(); v25Up(ctx, x, y, P.gz); if (!ctx.gl) { ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'medium'; } }
function pl25End() { ctx.restore(); }
/* upright-frame position of a point given in the thing's own frame turned to heading a, z above its ground */
const PL25_P = { x: 0, y: 0, wx: 0, wy: 0, z: 0 };
function pl25At(a, m, k) { const c = Math.cos(a), s = Math.sin(a), q = PL25_P; k = k || 1; q.wx = (m[0] * c - m[1] * s) * k; q.wy = (m[0] * s + m[1] * c) * k; q.z = m[2] * k + PL25.z; q.x = q.wx; q.y = q.wy * V25.KY - q.z * V25.KZ; return q; }
/* draw cell i of an atlas with its origin dx, dy, dz (world axes) from the thing; col = trim colour '#rrggbb', k = scale */
function pl25Cell(name, i, dx, dy, dz, col, k) {
  const P = PL25, A = P.at[name]; if (!A) return false; k = k || 1; dx = dx || 0; dy = dy || 0; dz = dz || 0;
  if (P.a <= 0.003) return true;
  const ga = ctx.globalAlpha;
  if (P.shade) {
    if (!A.sh) return true; const c = A.scells[i], im = c && pimg(A.f.s); if (!im || c[2] < 3) return true;
    const s = k / A.sppu, z = dz + P.z, x = dx + z * P.sx, y = (dy + z * P.sy) * V25.KY; ctx.globalAlpha = ga * P.a;
    ctx.drawImage(im, c[0], c[1], c[2], c[3], x - c[4] * s, y - c[5] * s, c[2] * s, c[3] * s); ctx.globalAlpha = ga; return true;
  }
  const c = A.cells[i], im = c && pimg(A.f.c); if (!im) return false; if (c[2] < 3) return true; // an empty cell
  const s = k / A.ppu, x = dx - c[4] * s, y = dy * V25.KY - (dz + P.z) * V25.KZ - c[5] * s, w = c[2] * s, h = c[3] * s;
  ctx.globalAlpha = ga * P.a; ctx.drawImage(im, c[0], c[1], c[2], c[3], x, y, w, h);
  if (col && A.f.t) pl25Trim(A, i, c, col, x, y, w, h);
  if (P.fl > 0) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * P.a * Math.min(1, P.fl); ctx.drawImage(im, c[0], c[1], c[2], c[3], x, y, w, h); ctx.globalCompositeOperation = go; }
  ctx.globalAlpha = ga;
  if (P.nh && P.a > 0.6 && LIT25.on && A.f.n) { const nh = lit25Atlas(im, pimg(A.f.n), pimg(A.f.h), A.zmax), g = nh && lit25Ctx(ctx);
    if (g) { const q = nh.width / im.naturalWidth, r = nh.height / im.naturalHeight; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.drawImage(nh, c[0] * q, c[1] * r, c[2] * q, c[3] * r, x, y, w, h); } }
  if (A.f.g && P.ga > 0) { const j = P.gn++, e = P.G[j] || (P.G[j] = {}); e.A = A; e.c = c; e.wx = P.x; e.wy = P.y; e.gz = P.gz; e.x = x; e.y = y; e.w = w; e.h = h; e.a = P.ga * P.a; }
  return true;
}
/* the t layer times a colour: a tinted texture on the GPU renderer, a small cached canvas per cell on Canvas 2D */
function pl25Trim(A, i, c, col, x, y, w, h) {
  const im = pimg(A.f.t); if (!im) return; const M = PL25.tint;
  if (ctx.gl) { const key = A.name + col; let t = M.get(key); if (!t || t.glSrc !== im) { const q = GLX.color(col) || [255, 255, 255, 1]; if (M.size > 160) M.clear(); M.set(key, t = GLX.tint(im, q[0] * 1.12, q[1] * 1.12, q[2] * 1.12, 1)); } ctx.drawImage(t, c[0], c[1], c[2], c[3], x, y, w, h); return; }
  const key = A.name + '|' + i + '|' + col; let cv = M.get(key); if (cv) { M.delete(key); M.set(key, cv); }
  else { if (M.size > 160) M.delete(M.keys().next().value); cv = document.createElement('canvas'); cv.width = c[2]; cv.height = c[3]; const g = cv.getContext('2d');
    g.drawImage(im, c[0], c[1], c[2], c[3], 0, 0, c[2], c[3]); g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, c[2], c[3]); g.globalCompositeOperation = 'destination-in'; g.drawImage(im, c[0], c[1], c[2], c[3], 0, 0, c[2], c[3]); M.set(key, cv); }
  ctx.drawImage(cv, 0, 0, c[2], c[3], x, y, w, h);
}
/* glow masks of what was drawn this frame, into the glow map (gg has the squashed world transform; from renderLighting, 08-fx) */
function pl25GlowAll(gg) {
  const P = PL25, go = gg.globalCompositeOperation; gg.globalCompositeOperation = 'lighter';
  for (let j = 0; j < P.gn; j++) { const e = P.G[j], im = pimg(e.A.f.g); if (!im) continue; const c = e.c, q = im.naturalWidth / e.A.w; // the glow layer may be smaller
    gg.save(); v25Up(gg, e.wx, e.wy, e.gz); gg.globalAlpha = e.a; gg.drawImage(im, c[0] * q, c[1] * q, c[2] * q, c[3] * q, e.x, e.y, e.w, e.h); gg.restore(); }
  gg.globalAlpha = 1; gg.globalCompositeOperation = go; P.gn = 0;
}
/* a soft round light drawn on a lamp (upright frame), so a lamp can blink without a glow layer of its own */
function pl25Lamp(a, m, rgb, r, al) { if (PL25.shade) return; const q = pl25At(a, m), go = ctx.globalCompositeOperation, ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * al; ctx.drawImage(lightSprite(rgb), q.x - r, q.y - r, r * 2, r * 2); ctx.globalAlpha = ga; ctx.globalCompositeOperation = go; }
/* alpha of a tall thing the soldier stands behind (body pass); o keeps the easing */
function pl25Fade(o, x, y, r, h) { return PL25.a = PL25.shade ? 1 : v25Fade(o, x, y, r, h); }
