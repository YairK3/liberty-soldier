/* ===================== painted art: pre-rendered sprites and textures (assets/painted, baked by tools/bake) =====================
   Everything here is optional: an image that hasn't loaded (or failed) returns null and the procedural art in 07-art / 09-render
   draws instead. All painted art is lit from the top-left in SCREEN space, so turning things never rotates a baked image by more
   than half an angle step: 32-angle atlases are picked by facing and drawn with only the small remainder of rotation. */
const PAINT = { img: {}, base: 'assets/painted/', tint: {}, sil: new Map(), silPixels: 0, biome: null, groundPat: null, groundFor: null };
const PB = { // atlas layouts (see tools/bake/*.js and the json manifests next to the images)
  bugs: { skitter: [288, 3.4, 1], hunter: [240, 3.4, 1], spitter: [384, 3.4, 1], burrower: [448, 3.4, 0], spewer: [544, 3.4, 1], brute: [704, 3.4, 1], charger: [768, 3.4, 1], titan: [1536, 3.4, 1] }, // type: [cell px, world per R, glow]; full layout in PBT (07e-paint-bugs)
  bugGlow: { skitter: '130,255,90', hunter: '130,255,90', brute: '130,255,90', charger: '130,255,90', spitter: '210,255,90', spewer: '210,255,90', titan: '255,200,80' },
  sol: { cell: 224, world: 72, muzzle: { rifle: 35, shotgun: 34, smg: 27.5, dmr: 36.5, heavy: 36 }, my: 7.2 },
  rock: { cell: 768, cols: 4, n: 16, frac: 0.4 }, nest: { cell: 768, cols: 3, frac: 0.46 },
  bugK: 1.3, solK: 1.25, // the soldier too
 // painted bug bodies drawn a bit larger than the baked cell spec, to match the reference proportions
  peb: { cell: 192, cols: 8, n: 32, world: 24 },
};
// Keep a filtered copy for heavily minified sheets. The original stays available for
// zooms, large variants and browsers without bitmap resizing. One resize at a time.
const paintMips = { pending: [], busy: false, pixels: 0 };
function queuePaintMip(name, im) {
  if (typeof createImageBitmap !== 'function' || paintMips.pixels >= 24 * 1024 * 1024) return;
  let ratio;
  const density = BASE_SCALE * DPR * VIEW_ZOOM;
  if (name.startsWith('ground-')) {
    // A 512-unit repeat needs at most 1024 pixels at two pixels per unit.
    // Filter it once instead of sampling a full sheet for every cold tile.
    ratio = 1024 / im.naturalWidth;
  } else if (name.startsWith('bug-')) {
    const type = name.split('-')[1], layout = PBT[type];
    if (!layout) return;
    const size = ALIENS[type].r * layout.w * PB.bugK;
    const cell = Math.ceil(size * density * 1.22 / 8) * 8;
    ratio = cell / layout.c;
  } else if (name.startsWith('buglegs-')) {
    // Shared by multiple sizes. Large segments use the original.
    ratio = 0.5;
  } else if (/^(sol2|cape2|gun|pack)-/.test(name) && !/-(glow|trim)$/.test(name)) {
    ratio = 0.5;
    if (density * SOL2.k > 4) return;
  } else return;
  if (ratio > 0.75) return;
  const width = Math.round(im.naturalWidth * ratio), height = Math.round(im.naturalHeight * ratio);
  if (paintMips.pixels + width * height > 24 * 1024 * 1024) return;
  paintMips.pixels += width * height;
  paintMips.pending.push({ im, width, height });
  if (!paintMips.busy) buildPaintMips();
}
async function buildPaintMips() {
  paintMips.busy = true;
  while (paintMips.pending.length) {
    const { im, width, height } = paintMips.pending.shift();
    try {
      const bitmap = await createImageBitmap(im, {
        resizeWidth: width, resizeHeight: height, resizeQuality: 'high'
      });
      if (bitmap.width === width && bitmap.height === height) im.mip = bitmap;
      else bitmap.close();
    } catch {
      // Some engines can draw a large image but cannot resize it into a bitmap.
    }
    if (!im.mip) paintMips.pixels -= width * height;
  }
  paintMips.busy = false;
}
function pimg(name) { // the loaded image or null (starts the load on first ask)
  let im = PAINT.img[name];
  if (!im) {
    im = PAINT.img[name] = new Image();
    im.decoding = 'async';
    im.onload = () => {
      im.ok = true;
      queuePaintMip(name, im);
      if (!GT.w || !/^(ground|pebbles|crater|lava|pool|ice|drift|resin|clumps|bones)-|^(scorch|basalt|ember|tufts)$/.test(name)) return;
      // A biome switch can finish dozens of tile textures across successive frames.
      // Rebuild once after the burst, and only if those tiles are still in use.
      const world = GT.w;
      clearTimeout(PAINT.refresh);
      PAINT.refresh = setTimeout(() => {
        if (GT.w === world) {
          // Keep displaying valid terrain while drawGround refreshes visible tiles.
          for (const tile of GT.map.values()) tile.stale = true;
        }
      }, 120);
    };
    im.onerror = () => { im.bad = true; };
    im.src = PAINT.base + name + '.webp?v=' + (window.__VER || 1);
  }
  return im.ok ? im : null;
}
const paintOn = () => !(SAVE && SAVE.gfx === 'painted-off');
function paintBiomeOf(w) { const d = w && w.pal && w.pal.deco; return d === 'ash' || d === 'frost' ? d : 'hive'; }
function paintPreload(b) { // ask for everything a biome needs, and the shared sprites
  for (const n of ['ground-' + b, 'pebbles-' + b, 'rocks-' + b, 'nest-' + b, 'nestweb-' + b, 'scorch', 'nestglow', 'nestwebglow']) pimg(n);
  for (let v = 0; v < 3; v++) { pimg('crater-' + b + '-' + v); pimg('lava-' + b + '-' + v); pimg('lavaglow-' + b + '-' + v); }
  if (b === 'ash') pimg('rocksglow-ash');
  const terrain = window.PAINT_SETS.find(set => set.name === 'terrain');
  if (terrain) for (const name of terrain.files(b)) pimg(name);
  // Mission selection can change faction without changing biome.
  const faction = G.faction === MACH_ID ? 'tithe' : 'bugs';
  for (const set of window.PAINT_SETS) {
    if (set.name === faction || set.name === 'soldier') {
      for (const name of set.files(b)) pimg(name);
    }
  }
  PAINT.faction = G.faction;
}
function paintLoadAll(b, prog, maxMs) { // resolves when every file has loaded or failed (or after maxMs); prog(done, total)
  if (!paintOn()) return Promise.resolve();
  PAINT.biome = b; paintPreload(b);
  for (const set of window.PAINT_SETS) {
    if (set.name === 'props' || set.name === 'objectives' || set.name === 'vehicles') {
      for (const name of set.files(b)) pimg(name);
    }
  }
  const ims = Object.values(PAINT.img), t0 = performance.now();
  return new Promise(res => { const tick = () => { let d = 0; for (const im of ims) if (im.ok || im.bad) d++; prog && prog(d, ims.length);
    if (d >= ims.length || performance.now() - t0 > (maxMs || 120000)) res(); else setTimeout(tick, 100); }; tick(); });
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
  const b = paintBiomeOf(w); if (PAINT.biome !== b || PAINT.faction !== G.faction) { PAINT.biome = b; paintPreload(b); }
  const im = pimg('ground-' + b); if (!im) return null;
  const source = im.mip && GT.k <= 2 ? im.mip : im;
  if (PAINT.groundFor !== source) {
    const c = document.createElement('canvas').getContext('2d');
    PAINT.groundPat = c.createPattern(source, 'repeat');
    PAINT.groundPat.setTransform(new DOMMatrix().scale(512 / (source.naturalWidth || source.width)));
    PAINT.groundFor = source;
  }
  return { b, pat: PAINT.groundPat, source };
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
  const R = PB.rock, S = rk.r / R.frac; pCell(ctx, im, R.cell, R.cols, (rk.seed >>> 0) % PB.rock.n, rk.x, rk.y, S); return true;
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
function paintBug(a, t, R, vs, fl) { // body atlas + hurt flash (layout and drawing in 07e-paint-bugs)
  if (!paintOn()) return false; return paintBugBody(a, t, R, vs, fl);
}
function pSil(name, cell, i) { // white silhouette of one cell of an 8-column atlas, for the hurt flash
  const im = pimg(name); if (!im) return null; return pSilCell(name + ':' + i, im, (i % 8) * cell, ((i / 8) | 0) * cell, cell);
}
/* ---------- soldier: painted by 07f-paint-soldier.js (part 2); these keep the names drawPlayer calls ---------- */
function paintSoldier(p, w, ra) { return paintOn() && typeof paintSoldier2 === 'function' ? paintSoldier2(p, w, ra) : null; }
function paintCape(p, PS, cp) { paintCape2(p, PS, cp); }
function paintSoldierBody(p, PS, w, ra, jh) { paintSoldierBody2(p, PS, w, ra, jh); }
/* ---------- glow-map contributions (from renderLighting; gg is in world units) ---------- */
function paintGlow(gg, w, vis) {
  if (!paintOn()) return;
  const b = paintBiomeOf(w), t = G.t;
  gg.globalAlpha = 1;
  if (pimg('ground-' + b)) for (const cr of w.cracks) { if (!vis(cr.x, cr.y, cr.r + 140)) continue; // molten patches
    for (const q of lavaPatches(cr)) { if (!vis(q.x, q.y, q.s / 2)) continue; const c = pTint('lavaglow-' + b + '-' + q.v, b === 'frost' ? '90,200,255' : '255,140,50'); if (!c) continue;
      gg.globalAlpha = 0.75 + 0.2 * Math.sin(t * 1.7 + q.ph); gg.drawImage(c, q.x - q.s / 2, q.y - q.s / 2, q.s, q.s); } }
  gg.globalAlpha = 1;
  if (b === 'ash' && pimg('rocks-ash')) { const c = pTint('rocksglow-ash', '255,120,40'); if (c) for (const rk of w.rocks) if (vis(rk.x, rk.y, rk.r * 1.3)) pCell(gg, c, PB.rock.cell, PB.rock.cols, (rk.seed >>> 0) % PB.rock.n, rk.x, rk.y, rk.r / PB.rock.frac); }
  if (pimg('nest-' + b)) { const c = pTint('nestglow', '255,140,40'); if (c) for (const n of w.nests) { if (n.fab || n.spire || !vis(n.x, n.y, 300)) continue; for (const h of n.holes) if (!h.dead) { gg.globalAlpha = 0.7 + 0.3 * Math.sin(t * 2 + h.rot); pCell(gg, c, PB.nest.cell, PB.nest.cols, ((h.rot * 10) | 0) % 3, h.x, h.y, h.r * 1.85 / PB.nest.frac); } }
    const wc = pTint('nestwebglow', '140,255,90'); if (wc && pimg('nestweb-' + b)) for (const n of w.nests) { if (n.fab || n.spire || n.dead || !vis(n.x, n.y, 320)) continue; const S = (n.creepR || 260) * 2.3; gg.globalAlpha = 0.3 + 0.12 * Math.sin(t * 1.3 + n.x); gg.drawImage(wc, n.x - S / 2, n.y - S / 2, S, S); } }
  gg.globalAlpha = 1;
  // bug glow masks: paintGlowBugs (07e-paint-bugs)
  const p = G.player;
  if (p && !p.dead && p.dropT <= 0 && !p.mech && !p.car && !p.emp && typeof paintGlowSoldier === 'function') paintGlowSoldier(gg, p);
  gg.globalAlpha = 1;
}
