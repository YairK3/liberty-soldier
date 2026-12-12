/* ===================== painted art: pre-rendered sprites and textures (assets/painted, baked by tools/bake) =====================
   Everything here is optional: an image that hasn't loaded (or failed) returns null and the procedural art in 07-art / 09-render
   draws instead. All painted art is lit from the top-left in SCREEN space, so turning things never rotates a baked image by more
   than half an angle step: 32-angle atlases are picked by facing and drawn with only the small remainder of rotation. */
const PAINT = { img: {}, base: 'assets/painted/', tint: {}, sil: {}, biome: null, groundPat: null, groundFor: null };
const PB = { // atlas layouts (see tools/bake/*.js and the json manifests next to the images)
  bugs: { skitter: [160, 3.4, 1], hunter: [160, 3.4, 1], spitter: [208, 3.4, 1], burrower: [208, 3.4, 0], spewer: [256, 3.4, 1], brute: [288, 3.4, 1], charger: [288, 3.4, 1], titan: [448, 3.4, 1] }, // type: [cell px, world per R, glow]
  bugGlow: { skitter: '130,255,90', hunter: '130,255,90', brute: '130,255,90', charger: '130,255,90', spitter: '210,255,90', spewer: '210,255,90', titan: '255,200,80' },
  sol: { cell: 224, world: 72, muzzle: { rifle: 35, shotgun: 34, smg: 27.5, dmr: 36.5, heavy: 36 }, my: 7.2 },
  rock: { cell: 384, cols: 4, frac: 0.4 }, nest: { cell: 384, cols: 3, frac: 0.46 },
  bugK: 1.3, solK: 1.25, // the soldier too
 // painted bug bodies drawn a bit larger than the baked cell spec, to match the reference proportions
  peb: { cell: 96, cols: 8, n: 32, world: 24 },
};
function pimg(name) { // the loaded image or null (starts the load on first ask)
  let im = PAINT.img[name];
  if (!im) { im = PAINT.img[name] = new Image(); im.decoding = 'async'; im.onload = () => { im.ok = true; if (name.startsWith('ground-') || name.startsWith('pebbles-') || name.startsWith('crater-') || name.startsWith('lava-') || name === 'scorch') GT.w = null; }; im.onerror = () => { im.bad = true; }; im.src = PAINT.base + name + '.webp?v=' + (window.__VER || 1); }
  return im.ok ? im : null;
}
const paintOn = () => !(SAVE && SAVE.gfx === 'painted-off');
function paintBiomeOf(w) { const d = w && w.pal && w.pal.deco; return d === 'ash' || d === 'frost' ? d : 'hive'; }
function paintPreload(b) { // ask for everything a biome needs, and the shared sprites
  for (const n of ['ground-' + b, 'pebbles-' + b, 'rocks-' + b, 'nest-' + b, 'nestweb-' + b, 'scorch', 'nestglow', 'nestwebglow']) pimg(n);
  for (let v = 0; v < 3; v++) { pimg('crater-' + b + '-' + v); pimg('lava-' + b + '-' + v); pimg('lavaglow-' + b + '-' + v); }
  if (b === 'ash') pimg('rocksglow-ash');
  for (const t in PB.bugs) { pimg('bug-' + t); if (PB.bugs[t][2]) pimg('bugglow-' + t); }
  for (const g in PB.sol.muzzle) pimg('soldier-' + g); pimg('cape'); pimg('soldierglow');
}
const pIdx = a => { let i = Math.round(a / TAU * 32) % 32; return i < 0 ? i + 32 : i; };
const pHash = (x, y) => { let h = (Math.round(x) * 73856093) ^ (Math.round(y) * 19349663); h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 0; };
function pCell(g, img, cell, cols, i, x, y, S) { g.drawImage(img, (i % cols) * cell, ((i / cols) | 0) * cell, cell, cell, x - S / 2, y - S / 2, S, S); }
/* a grayscale emissive mask multiplied by a colour, for adding into the glow map */
function pTint(name, rgb) {
  const key = name + rgb; let c = PAINT.tint[key]; if (c) return c;
  const im = pimg(name); if (!im) return null;
  c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; const g = c.getContext('2d');
  g.drawImage(im, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgb(' + rgb + ')'; g.fillRect(0, 0, c.width, c.height);
  return PAINT.tint[key] = c;
}
/* ---------- ground ---------- */
function paintGround(w) { // the painted ground pattern for this world, or null
  if (!paintOn()) return null;
  const b = paintBiomeOf(w); if (PAINT.biome !== b) { PAINT.biome = b; paintPreload(b); }
  const im = pimg('ground-' + b); if (!im) return null;
  if (PAINT.groundFor !== im) { const c = document.createElement('canvas').getContext('2d'); PAINT.groundPat = c.createPattern(im, 'repeat'); PAINT.groundPat.setTransform(new DOMMatrix().scale(512 / im.naturalWidth)); PAINT.groundFor = im; }
  return { b, pat: PAINT.groundPat };
}
function paintPebble(g, PT, x, y, size, seed) { const im = pimg('pebbles-' + PT.b); if (!im) return; const P = PB.peb; pCell(g, im, P.cell, P.cols, seed % P.n, x, y, size); }
function paintCrater(g, PT, x, y, r, v, sq, rot) {
  const im = pimg('crater-' + PT.b + '-' + (v % 3)); if (!im) return false;
  const W = r / 0.4; g.save(); g.translate(x, y); if (rot) g.rotate(rot * 0.15); g.drawImage(im, -W / 2, -W / 2 * (sq || 1), W, W * (sq || 1)); g.restore(); return true;
}
function lavaBlocked(q) { const w = G.world; if (!w) return false; for (const rk of w.rocks) if (Math.hypot(rk.x - q.x, rk.y - q.y) < rk.r + q.s * 0.42) return true; return false; }
function lavaPatches(cr) { // molten patches along a crack line, placed deterministically
  if (cr.lp) return cr.lp; const l = cr.lines[0], out = []; let acc = 120;
  for (let i = 2; i < l.length; i += 2) { const dx = l[i] - l[i - 2], dy = l[i + 1] - l[i - 1], d = Math.hypot(dx, dy); acc += d;
    if (acc > 210) { acc = 0; const h = pHash(l[i], l[i + 1]), q = { x: l[i] - dx * 0.4, y: l[i + 1] - dy * 0.4, s: 150 + (h % 70), v: h % 3, ph: (h % 628) / 100 }; if (!lavaBlocked(q)) out.push(q); } }
  return cr.lp = out;
}
function paintLava(g, PT, cr, near) { for (const q of lavaPatches(cr)) { if (!near(q.x, q.y, q.s / 2)) continue; const im = pimg('lava-' + PT.b + '-' + q.v); if (im) g.drawImage(im, q.x - q.s / 2, q.y - q.s / 2, q.s, q.s); } }
/* ---------- rocks ---------- */
function paintRock(rk) {
  if (!paintOn()) return false;
  const im = pimg('rocks-' + paintBiomeOf(G.world)); if (!im) return false;
  const R = PB.rock, S = rk.r / R.frac; pCell(ctx, im, R.cell, R.cols, (rk.seed >>> 0) % 12, rk.x, rk.y, S); return true;
}
/* ---------- nests ---------- */
function paintHole(h, dead) {
  if (!paintOn()) return false;
  const im = pimg('nest-' + paintBiomeOf(G.world)); if (!im) return false;
  const v = ((h.rot * 10) | 0) % 3, S = h.r * 1.85 / PB.nest.frac; pCell(ctx, im, PB.nest.cell, PB.nest.cols, dead ? v + 3 : v, h.x, h.y, S); return true;
}
function paintNestWeb(n) {
  if (!paintOn() || n.fab || n.spire) return; const im = pimg('nestweb-' + paintBiomeOf(G.world)); if (!im) return;
  const S = (n.creepR || 260) * 2.3, ga = ctx.globalAlpha; ctx.globalAlpha = ga * (n.dead ? 0.55 : 0.9); ctx.drawImage(im, n.x - S / 2, n.y - S / 2, S, S); ctx.globalAlpha = ga;
}
/* ---------- bugs (called inside drawAlien's rotated + scaled body frame) ---------- */
function paintBug(a, t, R, vs, fl) {
  if (!paintOn()) return false;
  const B = PB.bugs[t]; if (!B) return false; const im = pimg('bug-' + t); if (!im) return false;
  const i = pIdx(a.ang), S = B[1] * R * PB.bugK;
  ctx.save(); ctx.rotate(-i / 32 * TAU); ctx.scale(1 / vs, 1 / vs);
  pCell(ctx, im, B[0], 8, i, 0, 0, S);
  if (fl) { const s = pSil('bug-' + t, B[0], i); if (s) { ctx.globalAlpha *= fl; ctx.drawImage(s, -S / 2, -S / 2, S, S); } }
  ctx.restore(); return true;
}
function pSil(name, cell, i) { // white silhouette of one cell, for the hurt flash
  const key = name + i; let c = PAINT.sil[key]; if (c) return c; const im = pimg(name); if (!im) return null;
  c = document.createElement('canvas'); c.width = c.height = cell; const g = c.getContext('2d');
  g.drawImage(im, (i % 8) * cell, ((i / 8) | 0) * cell, cell, cell, 0, 0, cell, cell); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, cell, cell);
  return PAINT.sil[key] = c;
}
/* ---------- soldier (called inside drawPlayer's rotated frame, which is scaled ×1.38) ---------- */
function paintGunKey(w) { const id = w && w.id; if (id === 'rifle' || id === 'shotgun' || id === 'smg' || id === 'dmr') return id; if (w && w.def && (w.def.side || w.def.oneHand)) return 'smg'; return 'heavy'; }
function paintSoldier(p, w, ra) {
  if (!paintOn()) return null; const P2 = typeof paintSoldier2 === 'function' && paintSoldier2(p, w, ra); if (P2) return P2; // part 2 (07f) const gk = paintGunKey(w), im = pimg('soldier-' + gk); if (!im) return null;
  return { im, gk, i: pIdx(ra), ra };
}
function paintCape(p, PS, cp) {
  if (PS.v2) return paintCape2(p, PS, cp);
  const im = pimg('cape'); if (!im) return;
  const f = cp.o < -0.3 ? 1 : cp.o > 0.3 ? 2 : 0, C = PB.sol;
  ctx.save(); ctx.rotate(-PS.i / 32 * TAU); ctx.scale(PB.solK / 1.38, PB.solK / 1.38);
  ctx.drawImage(im, (PS.i % 8) * C.cell, (f * 4 + ((PS.i / 8) | 0)) * C.cell, C.cell, C.cell, -C.world / 2, -C.world / 2, C.world, C.world);
  ctx.restore();
}
function paintSoldierBody(p, PS, w, ra, jh) {
  if (PS.v2) return paintSoldierBody2(p, PS, w, ra, jh);
  const C = PB.sol, d = w.def, rk = d.rate ? clamp((p.fireT - d.rate + 0.06) / 0.06, 0, 1) : 0, sp = Math.hypot(p.vx, p.vy) / 165;
  const tilt = p.reloadT > 0 ? -0.22 * Math.sin((1 - p.reloadT / (p.reloadMax || d.reload)) * Math.PI) : 0;
  ctx.save(); ctx.translate(-rk * (1.2 + (d.recoil || 1) * 0.3), 0); if (tilt) ctx.rotate(tilt);
  ctx.save(); ctx.rotate(-PS.i / 32 * TAU); ctx.scale(PB.solK / 1.38, PB.solK / 1.38);
  pCell(ctx, PS.im, C.cell, 8, PS.i, 0, 0, C.world);
  ctx.restore();
  if (rk > 0.2 && !d.flame && !d.arc && w.id !== 'rocket') { // muzzle flash at the baked muzzle
    const mx = C.muzzle[PS.gk] * PB.solK / 1.38, my = C.my * PB.solK / 1.38, fk = rk * (d.mag <= 1 || w.id === 'shotgun' || w.id === 'rail' || w.id === 'dmr' ? 1.5 : 1), go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
    const f1 = (7 + Math.random() * 6) * fk, f2 = (3 + Math.random() * 2.5) * fk;
    ctx.fillStyle = 'rgba(255,170,60,' + 0.75 * rk + ')'; ctx.beginPath(); ctx.moveTo(mx, my - 2.2 * fk); ctx.lineTo(mx + f1, my); ctx.lineTo(mx, my + 2.2 * fk); ctx.lineTo(mx + f2 * 0.7, my + f2); ctx.lineTo(mx - 0.5, my); ctx.lineTo(mx + f2 * 0.7, my - f2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,250,215,' + rk + ')'; ctx.beginPath(); ctx.ellipse(mx + f1 * 0.25, my, f1 * 0.3, 1.5 * fk, 0, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = go;
  }
  if (p.pack && p.pack.id === 'jump' && jh > 0) { const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; for (const yy of [-6, 6]) { const l = 10 + Math.random() * 7, g2 = ctx.createLinearGradient(-14, 0, -14 - l, 0); g2.addColorStop(0, 'rgba(255,230,160,.9)'); g2.addColorStop(1, 'rgba(255,90,20,0)'); ctx.fillStyle = g2; ctx.beginPath(); ctx.ellipse(-14 - l / 2, yy, l / 2, 2.6, 0, 0, TAU); ctx.fill(); } ctx.globalCompositeOperation = go; }
  ctx.restore();
}
/* ---------- glow-map contributions (from renderLighting; gg is in world units) ---------- */
function paintGlow(gg, w, vis) {
  if (!paintOn()) return;
  const b = paintBiomeOf(w), t = G.t;
  gg.globalAlpha = 1;
  if (pimg('ground-' + b)) for (const cr of w.cracks) { if (!vis(cr.x, cr.y, cr.r + 140)) continue; // molten patches
    for (const q of lavaPatches(cr)) { if (!vis(q.x, q.y, q.s / 2)) continue; const c = pTint('lavaglow-' + b + '-' + q.v, b === 'frost' ? '90,200,255' : '255,140,50'); if (!c) continue;
      gg.globalAlpha = 0.75 + 0.2 * Math.sin(t * 1.7 + q.ph); gg.drawImage(c, q.x - q.s / 2, q.y - q.s / 2, q.s, q.s); } }
  gg.globalAlpha = 1;
  if (b === 'ash' && pimg('rocks-ash')) { const c = pTint('rocksglow-ash', '255,120,40'); if (c) for (const rk of w.rocks) if (vis(rk.x, rk.y, rk.r * 1.3)) pCell(gg, c, PB.rock.cell, PB.rock.cols, (rk.seed >>> 0) % 12, rk.x, rk.y, rk.r / PB.rock.frac); }
  if (pimg('nest-' + b)) { const c = pTint('nestglow', '255,140,40'); if (c) for (const n of w.nests) { if (n.fab || n.spire || !vis(n.x, n.y, 300)) continue; for (const h of n.holes) if (!h.dead) { gg.globalAlpha = 0.7 + 0.3 * Math.sin(t * 2 + h.rot); pCell(gg, c, PB.nest.cell, PB.nest.cols, ((h.rot * 10) | 0) % 3, h.x, h.y, h.r * 1.85 / PB.nest.frac); } }
    const wc = pTint('nestwebglow', '140,255,90'); if (wc && pimg('nestweb-' + b)) for (const n of w.nests) { if (n.fab || n.spire || n.dead || !vis(n.x, n.y, 320)) continue; const S = (n.creepR || 260) * 2.3; gg.globalAlpha = 0.3 + 0.12 * Math.sin(t * 1.3 + n.x); gg.drawImage(wc, n.x - S / 2, n.y - S / 2, S, S); } }
  gg.globalAlpha = 1;
  for (const a of G.aliens) { const B = PB.bugs[a.type]; if (!B || !B[2] || a.dead || a.under || (a.d && (a.d.mach || a.d.coda)) || !vis(a.x, a.y, a.r * 2)) continue;
    const c = pTint('bugglow-' + a.type, PB.bugGlow[a.type]); if (!c || !pimg('bug-' + a.type)) continue; const i = pIdx(a.ang), S = B[1] * a.r * PB.bugK;
    gg.save(); gg.translate(a.x, a.y); gg.rotate(a.ang - i / 32 * TAU); gg.globalAlpha = a.stalk ? 0.12 : 0.55; pCell(gg, c, B[0], 8, i, 0, 0, S); gg.restore(); }
  const p = G.player;
  if (p && !p.dead && p.dropT <= 0 && !p.mech && !p.car && !p.emp && !(typeof paintGlowSoldier === 'function' && paintGlowSoldier(gg, p))) { const PS = paintSoldier(p, curWeapon(), p.ang); const c = PS && pTint('soldierglow', '90,230,255');
    if (c) { const ra = p.ragT > 0 ? p.ragAng : (p.diveT > 0 || p.proneT > 0) ? p.diveA : p.ang, i = pIdx(ra); gg.save(); gg.translate(p.x, p.y); gg.rotate(ra - i / 32 * TAU); gg.globalAlpha = 0.5; pCell(gg, c, PB.sol.cell, 8, i, 0, 0, PB.sol.world * PB.solK); gg.restore(); } }
  gg.globalAlpha = 1;
}
