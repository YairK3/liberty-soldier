/* ===================== painted art: battle props, caches, samples, drop pods, Gavel tubes, beacons, mines, shield emitters =====================
   Baked offline by tools/bake/props.js into assets/painted/props-*.webp (+ propsglow-* emissive masks at half resolution, propstrim-* lit grey
   paint that is tinted here at runtime). Layout copied from assets/painted/props.json. Every hook returns false while an image is loading
   (or failed, or painted art is off) and the procedural drawing runs instead. Rotating things use 32-angle atlases lit from the top-left in
   screen space (angle i = i/32 turn clockwise): the nearest cell is picked and only the remainder of the turn is applied. Single-angle items
   (samples, mines, emitter, beacon, grenade, pickups, falling pod body) sit on one 4x4 sheet of 512 px cells with the angle baked in. */
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'props', files: () => PPROP.files });
const PPROP = {
  // name: [cell px, world units across a cell, pages, columns, glow]
  rot: { wreckpod: [480, 76, 1, 8, 1], brokensentry: [416, 64, 1, 8, 1], bunker: [640, 104, 2, 4, 0], flag: [352, 52, 1, 8, 0], crate0: [320, 46, 1, 8, 0], crate1: [320, 46, 1, 8, 0],
    hatch: [416, 62, 1, 8, 1], petal: [416, 62, 1, 8, 1], tube: [288, 42, 1, 8, 1] },
  // name: [index on the sheet, world units across, px across]
  misc: { samplec: [0, 18, 216], sampler: [1, 20, 240], sampledrop: [2, 30, 300], mine: [3, 20, 240], emitter: [4, 36, 360], beacon: [5, 24, 288], nade: [6, 14, 168],
    caseb: [7, 40, 320], caseo: [8, 40, 320], pack: [9, 28, 280], supply0: [10, 40, 320], supply1: [11, 40, 320], podbody: [12, 56, 512] },
  files: ['props-wreckpod', 'propsglow-wreckpod', 'props-brokensentry', 'propsglow-brokensentry', 'props-bunker-a', 'props-bunker-b', 'props-flag', 'props-crate0', 'props-crate1',
    'props-hatch', 'propsglow-hatch', 'props-petal', 'propsglow-petal', 'propstrim-petal', 'props-tube', 'propsglow-tube', 'props-misc', 'propsglow-misc', 'propstrim-misc'],
  tint: {}, flag: false,
};
function ppImg(n) { return paintOn() ? pimg(n) : null; }
function ppSrc(L, i) { const per = 32 / L[2], k = i % per; return [(k % L[3]) * L[0], ((k / L[3]) | 0) * L[0], (i / per) | 0]; }
/* one cell of a 32-angle atlas at world angle ang, centred on (x, y) */
function ppRot(g, name, ang, x, y, glowImg) {
  const L = PPROP.rot[name], i = pIdx(ang), [sx, sy, page] = ppSrc(L, i);
  const im = glowImg || ppImg('props-' + name + (L[2] === 2 ? (page ? '-b' : '-a') : '')); if (!im) return false;
  const k = glowImg || im.scenery ? 0.5 : 1, c = L[0] * k;
  g.save(); g.translate(x, y); g.rotate(ang - i / 32 * TAU); g.drawImage(im.scenery || im, sx * k, sy * k, c, c, -L[1] / 2, -L[1] / 2, L[1], L[1]); g.restore(); return true;
}
/* a single-angle item from the misc sheet (k = which sheet scale: 1 colour/trim, 0.5 glow) */
function ppMisc(g, name, x, y, sc = 1, im, k = 1) {
  im = im || ppImg('props-misc'); if (!im) return false;
  if (im.scenery) { im = im.scenery; k *= 0.5; }
  const M = PPROP.misc[name], ox = (M[0] % 4) * 512 + (512 - M[2]) / 2, oy = ((M[0] / 4) | 0) * 512 + (512 - M[2]) / 2, S = M[1] * sc;
  g.drawImage(im, ox * k, oy * k, M[2] * k, M[2] * k, x - S / 2, y - S / 2, S, S); return true;
}
/* lit grey paint (trim mask) multiplied by a colour, alpha kept; misc items are cut out one at a time so a tint costs only that item */
function ppTrim(src, item, col) {
  const key = src + '|' + item + '|' + col; let c = PPROP.tint[key]; if (c) return c;
  const im = ppImg(src); if (!im) return null; let sx = 0, sy = 0, w = im.naturalWidth, h = im.naturalHeight;
  if (item) { const M = PPROP.misc[item]; sx = (M[0] % 4) * 512 + (512 - M[2]) / 2; sy = ((M[0] / 4) | 0) * 512 + (512 - M[2]) / 2; w = h = M[2]; }
  c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.drawImage(im, sx, sy, w, h, 0, 0, w, h); g.globalCompositeOperation = 'multiply'; g.fillStyle = col.charAt(0) === '#' ? col : 'rgb(' + col + ')'; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-in'; g.drawImage(im, sx, sy, w, h, 0, 0, w, h);
  return PPROP.tint[key] = c;
}
function ppTrimItem(item, col, x, y, sc = 1) { const c = ppTrim('propstrim-misc', item, col); if (!c) return; const S = PPROP.misc[item][1] * sc; ctx.drawImage(c, x - S / 2, y - S / 2, S, S); }

/* ---------- battle props (drawProp: called inside the prop's rotated frame) ---------- */
function paintProp(pr) {
  PPROP.flag = false; const n = PPROP.rot[pr.kind] ? pr.kind : 'flag';
  ctx.rotate(-pr.rot); const ok = ppRot(ctx, n, pr.rot, 0, 0); ctx.rotate(pr.rot);
  if (ok && n === 'flag') PPROP.flag = true; return ok;
}
function ppFlagShift(pr) { if (PPROP.flag) ctx.translate(20 * Math.cos(pr.rot) - 20, 20 * Math.sin(pr.rot)); } // the pole stands in the baked socket, which turns with the prop
/* ---------- supply caches (inside the cache's rotated frame) ---------- */
function paintCrate(c) { ctx.rotate(-c.rot); const ok = ppRot(ctx, c.open ? 'crate1' : 'crate0', c.rot, 0, 0); ctx.rotate(c.rot); return ok; }
/* ---------- samples ---------- */
function paintSample(sm) { return ppMisc(ctx, sm.rare ? 'sampler' : 'samplec', sm.x, sm.y, 1.4); }
function paintSampleDrop(sd) { ppMisc(ctx, 'sampledrop', sd.x, sd.y); }
/* ---------- drop pods ---------- */
function paintPodBody(x, y, s) { podDoor(x, y, s); return true; }
function ppPodTint(pr) { // petals take the colour of the pod that landed there (supply yellow, weapon/pack blue)
  if (pr.ppx === pr.x && pr.ppy === pr.y) return pr.ppc; pr.ppx = pr.x; pr.ppy = pr.y; pr.ppc = '255,206,80';
  for (const pod of G.pods) if (Math.abs(pod.x - pr.x) < 2 && Math.abs(pod.y - pr.y) < 2) { pr.ppc = pod.kind === 'supply' ? '255,206,80' : '90,180,255'; break; }
  return pr.ppc;
}
function paintPodProp(pr) {
  const n = pr.kind === 'petal' ? 'petal' : 'hatch'; if (!ppRot(ctx, n, pr.rot, pr.x, pr.y)) return false;
  if (n === 'petal') { const c = ppTrim('propstrim-petal', null, ppPodTint(pr)); if (c) { const L = PPROP.rot.petal, i = pIdx(pr.rot), [sx, sy] = ppSrc(L, i);
    ctx.save(); ctx.translate(pr.x, pr.y); ctx.rotate(pr.rot - i / 32 * TAU); ctx.drawImage(c, sx, sy, L[0], L[0], -L[1] / 2, -L[1] / 2, L[1], L[1]); ctx.restore(); } }
  return true;
}
/* landed pickups: weapon case, backpack, resupply crate (the ring and label stay live) */
function paintPickup(pod) {
  if (pod.kind === 'weapon') { const o = pod.weap.id === 'rocket' || pod.weap.id === 'tube'; return ppMisc(ctx, o ? 'caseo' : 'caseb', pod.x, pod.y); }
  if (pod.kind === 'pack') return ppMisc(ctx, 'pack', pod.x, pod.y, 0.9);
  if (pod.kind === 'supply') {
    ctx.drawImage(ART.hazeDark, pod.x - 31, pod.y - 28, 62, 58);
    if (pod.used) return ppMisc(ctx, 'supply1', pod.x, pod.y);
    podDoor(pod.x, pod.y, 1.25);
    return true;
  }
  return false;
}
/* Gavel: spare tubes in the pod rack and spent tubes on the ground */
function paintRackTube(x, y) { return ppRot(ctx, 'tube', -0.3, x, y); }
function paintGroundTube(tb, a) {
  if (tb.h > 1 || !ppImg('props-tube')) return false;
  ctx.globalAlpha = a; ppRot(ctx, 'tube', tb.rot, tb.x, tb.y); ctx.globalAlpha = 1; return true;
}
/* ---------- beacon body (light column, rings and the blinking lamp stay live) ---------- */
function paintBeacon(b, hy, rgb) {
  const y = b.y - hy - 8; // baked front view: the base sits 8 units below the sprite centre
  if (hy > 0.5) { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(b.x + 1, b.y + 1, 5, 3, 0, 0, TAU); ctx.fill(); }
  if (!ppMisc(ctx, 'beacon', b.x, y)) return false; ppTrimItem('beacon', rgb, b.x, y); return true;
}
/* ---------- mines, grenades, shield emitters ---------- */
function paintMine(m) { return ppMisc(ctx, 'mine', m.x, m.y); }
function paintNade(n) {
  if (n.fuse < 0.5 && Math.sin(G.t * 40) > 0) return false; // the fuse flash is drawn live
  const y = n.y - (n.h || 0), col = THROWABLES[n.k || 'frag'].col;
  if (n.h > 0.5) { ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.arc(n.x, n.y, 4, 0, TAU); ctx.fill(); }
  if (!ppMisc(ctx, 'nade', n.x, y, 1.15)) return false; ppTrimItem('nade', col, n.x, y, 1.15); return true;
}
function paintEmitters(vis) { if (!G.shields.length || !ppImg('props-misc')) return; for (const s of G.shields) if (vis(s.x, s.y, 30) && !pl25EmitterQ(s)) ppMisc(ctx, 'emitter', s.x, s.y, 1.35); }

/* ---------- glow map (called from renderLighting right after paintGlow) ---------- */
function ppGlowRot(gg, name, rgb, ang, x, y, a) { const c = pTint('propsglow-' + name, rgb); if (!c) return; gg.globalAlpha = a; ppRot(gg, name, ang, x, y, c); }
function ppGlowMisc(gg, name, rgb, x, y, a, sc = 1) { const c = pTint('propsglow-misc', rgb); if (!c) return; gg.globalAlpha = a; ppMisc(gg, name, x, y, sc, c, 0.5); }
function paintGlowProps(gg, w, vis) {
  if (V25.on && PL25.ready) return; // the 2.5D atlases bring their own glow
  if (!paintOn() || !pimg('props-misc')) return; const t = G.t;
  if (!(V25.on && PL25.ready)) for (const pr of w.props) if ((pr.kind === 'wreckpod' || pr.kind === 'brokensentry') && vis(pr.x, pr.y, 60) && pimg('props-' + pr.kind)) ppGlowRot(gg, pr.kind, '255,120,40', pr.rot, pr.x, pr.y, 0.55 + 0.3 * Math.sin(t * 2.3 + pr.x));
  for (const pr of POD_PROPS) if (pr.on && vis(pr.x, pr.y, 40)) { const n = pr.kind === 'petal' ? 'petal' : 'hatch'; if (pimg('props-' + n)) ppGlowRot(gg, n, n === 'hatch' ? '255,150,60' : (pr.ppc || '255,206,80'), pr.rot, pr.x, pr.y, 0.7); }
  for (const sm of w.samples) if (!sm.taken && vis(sm.x, sm.y, 20)) ppGlowMisc(gg, sm.rare ? 'sampler' : 'samplec', sm.rare ? '255,150,50' : '110,255,130', sm.x, sm.y, 0.6 + 0.35 * Math.sin(t * 4 + sm.x), 1.4);
  for (const sd of G.sampleDrops) if (vis(sd.x, sd.y, 20)) ppGlowMisc(gg, 'sampledrop', '110,255,130', sd.x, sd.y, 0.7);
  if (!(V25.on && PL25.ready)) for (const s of G.shields) if (vis(s.x, s.y, 30)) ppGlowMisc(gg, 'emitter', '120,220,255', s.x, s.y, 0.8 + 0.2 * Math.sin(t * 6), 1.35);
  for (const pod of G.pods) { if (!vis(pod.x, pod.y, 40)) continue;
    if (!pod.landed) { if (fallPodGlow(gg, pod)) continue; podFallAt(pod.x, pod.y, clamp(pod.fall, 0, 1)); ppGlowMisc(gg, 'podbody', '255,150,60', FP.x, FP.y, 1, FP.s); continue; }
    if (pod.kind === 'weapon') ppGlowMisc(gg, pod.weap.id === 'rocket' || pod.weap.id === 'tube' ? 'caseo' : 'caseb', '110,220,255', pod.x, pod.y, 0.8);
    else if (pod.kind === 'pack') ppGlowMisc(gg, 'pack', '110,220,255', pod.x, pod.y, 0.8, 0.9);
    else if (pod.kind === 'supply' && !pod.used) ppGlowMisc(gg, 'supply0', '110,255,130', pod.x, pod.y, 0.75); }
  gg.globalAlpha = 1;
}
