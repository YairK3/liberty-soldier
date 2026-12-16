/* ===================== painted terrain decor (assets/painted, baked by tools/bake/ground.js only=decor,nestdeco) =====================
   Pools, frost ice + drifts, ash basalt lanes + embers, hive tufts + resin, biome clumps and bones are stamped into the ground
   tiles (bakeGroundTile); sinkhole maws, spore-stalk bulbs, spore sacs and the ash creep membrane are drawn live. Every hook
   returns false while its image is loading (or failed) so the procedural art in 07-art draws instead. */
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'terrain', files: b => {
  const f = ['gm-' + b + '-0', 'gm-' + b + '-1', 'gm-' + b + '-2', 'gm-' + b + '-3', 'gm-' + b + '-1m', 'gm-' + b + '-2m', 'gm-' + b + '-3m', 'gm-' + b + '-4', 'gm-' + b + '-4m', 'crater2-' + b + '-0', 'crater2-' + b + '-1', 'crater2-' + b + '-2', 'pool-' + b + '-0', 'pool-' + b + '-1', 'poolglow-0', 'poolglow-1', 'clumps-' + b, 'bones-0', 'bones-1', 'maw', 'mawtent', 'bulbs', 'sac'];
  if (b === 'frost') f.push('ice-0', 'ice-1', 'ice-2', 'drift-0', 'drift-1', 'drift-2');
  if (b === 'ash') f.push('basalt', 'ember', 'creep', 'creepglow');
  if (b === 'hive') f.push('gm-hive-5', 'gm-hive-5m', 'tufts', 'resin-0', 'resin-1', 'resin-2');
  return f;
} });
const PT2 = { // layouts (see ground.js): liquid radius / sprite side, etc.
  pool: 0.28, ice: 0.4, drift: [0.46, 0.42], resin: 0.34, tuft: 160, clump: 160, bones: 0.68, maw: 3.6, bulb: 256, ember: 128,
  pat: {}, shadow: {},
};
const t2Hash = (x, y) => pHash(x * 3.1, y * 1.7);
function t2Pat(name, world) { // a repeating pattern of a tileable image, scaled so the image covers `world` units
  const im = pimg(name); if (!im) return null; let p = PT2.pat[name];
  if (!p || p.im !== im) { p = PT2.pat[name] = { im, pat: document.createElement('canvas').getContext('2d').createPattern(im, 'repeat') }; p.pat.setTransform(new DOMMatrix().scale(world / im.naturalWidth)); }
  return p.pat;
}
function t2Shadow(name, im) { // a black, blurred copy of a sprite (cached) for soft ground shadows of things baked without one
  let c = PT2.shadow[name]; if (c && c.im === im) return c;
  c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.im = im; const g = c.getContext('2d');
  g.filter = 'blur(' + Math.max(2, im.naturalWidth / 160) + 'px)'; g.drawImage(im, 0, 0); g.filter = 'none';
  g.globalCompositeOperation = 'source-in'; g.fillStyle = 'rgba(8,6,4,.6)'; g.fillRect(0, 0, c.width, c.height);
  return PT2.shadow[name] = c;
}
/* ---------- baked into ground tiles ---------- */
function paintPool(g, PT, p) {
  const im = pimg('pool-' + PT.b + '-' + (t2Hash(p.x, p.y) & 1)); if (!im) return false;
  const S = p.r / PT2.pool; g.drawImage(im, p.x - S / 2, p.y - S / 2, S, S); return true;
}
function paintDecoLow(g, PT, w, dc, near) { // flat layers under pebbles and craters: basalt lanes, embers, ice sheets
  if (dc.lanes.length) { const pat = PT.gk ? null : t2Pat('basalt', 256); // the layered ground lays its own basalt along the lanes
    if (pat) for (const ln of dc.lanes) { if (!near(ln.x, ln.y, ln.r)) continue; const b = ln.blobs;
      g.fillStyle = 'rgba(14,12,12,.16)'; g.beginPath(); for (let k = 0; k < b.length; k += 3) if (near(b[k], b[k + 1], b[k + 2] * 1.35)) { g.moveTo(b[k] + b[k + 2] * 1.35, b[k + 1]); g.arc(b[k], b[k + 1], b[k + 2] * 1.35, 0, TAU); } g.fill(); // soot halo
      g.fillStyle = pat; g.beginPath(); for (let k = 0; k < b.length; k += 3) if (near(b[k], b[k + 1], b[k + 2])) { g.moveTo(b[k] + b[k + 2], b[k + 1]); g.arc(b[k], b[k + 1], b[k + 2], 0, TAU); } g.fill();
    }
    const em = pimg('ember'); if (em) for (const e of dc.embers) { if (!near(e.x, e.y, 6)) continue; const s = 7 + (t2Hash(e.x, e.y) % 5); g.drawImage(em, 0, 0, PT2.ember, PT2.ember, e.x - s / 2, e.y - s / 2, s, s); }
  }
  if (!PT.gk) for (const ic of dc.ice) { if (!near(ic.x, ic.y, ic.R * 1.4)) continue; const h = t2Hash(ic.x, ic.y), im = pimg('ice-' + (h % 3)); if (!im) continue;
    const S = ic.R * 2 / (PT2.ice * 2) * 1.05; g.save(); g.translate(ic.x, ic.y); g.scale(h & 8 ? -1 : 1, h & 16 ? -1 : 1); g.drawImage(im, -S / 2, -S / 2, S, S); g.restore(); }
}
function paintDecoHigh(g, PT, w, dc, near) { // things that stand on the ground: drifts, tufts, resin, clumps
  if (!PT.gk) for (const d of dc.drifts) { if (!near(d.x, d.y, d.rx * 1.3)) continue; const im = pimg('drift-' + (t2Hash(d.x, d.y) % 3)); if (!im) continue;
    const W = d.rx / PT2.drift[0], H = d.ry / PT2.drift[1]; g.save(); g.translate(d.x, d.y); g.rotate(d.a - 0.25); g.drawImage(im, -W / 2, -H / 2, W, H); g.restore(); }
  if (dc.tufts.length) { const im = pimg('tufts'); if (im) for (const t of dc.tufts) { if (!near(t.x, t.y, t.s * 2)) continue; const s = t.s * 2.6, i = t2Hash(t.x, t.y) % 8; g.drawImage(im, i * PT2.tuft, 0, PT2.tuft, PT2.tuft, t.x - s / 2, t.y - s * 0.62, s, s); } }
  for (const rs of dc.resin) { if (!near(rs.x, rs.y, rs.R * 1.6)) continue; const im = pimg('resin-' + (t2Hash(rs.x, rs.y) % 3)); if (!im) continue; const S = rs.R / PT2.resin; g.drawImage(im, rs.x - S / 2, rs.y - S / 2, S, S); }
  if (dc.clumps) { const im = pimg('clumps-' + PT.b); if (im) for (const c of dc.clumps) { if (!near(c.x, c.y, c.s * 2)) continue; const s = c.s * 3, i = t2Hash(c.x, c.y) % 8; g.drawImage(im, i * PT2.clump, 0, PT2.clump, PT2.clump, c.x - s / 2, c.y - s / 2, s, s); } }
}
function paintBones(b, g) { // called from drawBones (tile bake)
  if (!paintOn() || !G.world || !paintGround(G.world)) return false;
  const v = t2Hash(b.x, b.y) & 1, im = pimg('bones-' + v); if (!im) return false;
  const W = b.len / PT2.bones, H = W / 2, sh = t2Shadow('bones-' + v, im);
  g.save(); g.translate(b.x + 2.2, b.y + 2.9); g.rotate(b.rot); g.drawImage(sh, -W / 2, -H / 2, W, H); g.restore();
  g.save(); g.translate(b.x, b.y); g.rotate(b.rot); if (b.bend < 0) g.scale(1, -1); g.drawImage(im, -W / 2, -H / 2, W, H); g.restore();
  return true;
}
/* ---------- live ---------- */
function paintMaw(m) {
  if (!paintOn()) return false; const im = pimg('maw'), tm = pimg('mawtent'); if (!im || !tm) return false;
  const R = m.r, S = R * PT2.maw, br = 1 + Math.sin(G.t * 2 + m.ph) * 0.012;
  for (let pass = 0; pass < 2; pass++) for (let k = 0; k < 3; k++) { // tentacles: the strip drawn in short pieces along a waving curve; shadows first
    const a = m.ph + k * 2.2, wv = Math.sin(G.t * 1.6 + k + m.ph) * 0.5;
    const x0 = m.x + Math.cos(a) * R * 0.8, y0 = m.y + Math.sin(a) * R * 0.8, x1 = m.x + Math.cos(a + wv) * R * 2.2, y1 = m.y + Math.sin(a + wv) * R * 2.2, x2 = m.x + Math.cos(a - wv * 0.6 + 0.4) * R * 3, y2 = m.y + Math.sin(a - wv * 0.6 + 0.4) * R * 3;
    const N = 8, wd = R * 0.6; let px = x0, py = y0;
    for (let j = 1; j <= N; j++) { const t = j / N, u = 1 - t, qx = u * u * x0 + 2 * u * t * x1 + t * t * x2, qy = u * u * y0 + 2 * u * t * y1 + t * t * y2, dx = qx - px, dy = qy - py, l = Math.hypot(dx, dy);
      const sx = (j - 1) / N * 512, sw = 512 / N + 2;
      ctx.save(); ctx.translate(px + (pass ? 0 : 4), py + (pass ? 0 : 5)); ctx.rotate(Math.atan2(dy, dx)); ctx.drawImage(tm, sx, pass ? 0 : 96, sw, 96, -0.5, -wd / 2, l + 1.5, wd); ctx.restore();
      px = qx; py = qy; }
  }
  ctx.save(); ctx.translate(m.x, m.y); ctx.scale(br, br); ctx.drawImage(im, -S / 2, -S / 2, S, S); ctx.restore();
  return true;
}
function paintStalk(n, s) { // one spore stalk: stem strip from the root to the bulb, bulb sprite (live or dead) breathing
  if (!paintOn()) return false; const im = pimg('bulbs'); if (!im) return false;
  const pu = 0.6 + 0.4 * Math.sin(G.t * 3 + s.ph), sway = Math.sin(G.t * 1.2 + s.ph) * 2, bx = s.x + sway * 1.5, by = s.y - 16, br = 9 + pu * 1.5, C = PT2.bulb;
  ctx.fillStyle = 'rgba(0,0,0,.32)'; ctx.beginPath(); ctx.ellipse(s.x + 9, s.y + 6, 13, 6, 0.4, 0, TAU); ctx.fill();
  const dx = bx - s.x, dy = by + 4 - (s.y + 2), l = Math.hypot(dx, dy);
  ctx.save(); ctx.translate(s.x, s.y + 2); ctx.rotate(Math.atan2(dy, dx)); ctx.drawImage(im, 3 * C, 0, C, 64, 0, -3.5, l, 7); ctx.restore();
  const S = br * 2.36 / 0.84; ctx.drawImage(im, (n.dead ? 1 : 0) * C, 0, C, C, bx - S / 2, by - S / 2, S, S);
  if (!n.dead && !fxOn()) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35 * pu; ctx.drawImage(lightSprite('170,255,80'), bx - br * 1.6, by - br * 1.6, br * 3.2, br * 3.2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  return true;
}
function paintSacs(n) { // the painted sac sprite (rocks.js bakeSac, 256 px, radius ~0.4) in place of sacSprite()
  if (!paintOn()) return false; const im = pimg('sac'); if (!im) return false;
  for (const q of n.sacs) { const pu = 0.5 + 0.5 * Math.sin(G.t * 2.4 + q.ph), s = q.s * (0.9 + pu * 0.18) * 1.25; ctx.drawImage(im, q.x - s, q.y - s, s * 2, s * 2); }
  return true;
}
function paintCreep(n) { // ash worlds: the living membrane, clipped to the creep blob, over the faded procedural creep (which gives the soft rim)
  if (!paintOn() || n.fab || n.spire) return;
  const membrane = pimg('creep');
  if (!membrane) return;
  if (!PT2.pat.membrane) {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d');
    g.drawImage(membrane, 0, 0, 512, 512);
    g.globalCompositeOperation = 'color';
    g.fillStyle = '#708b31';
    g.fillRect(0, 0, 512, 512);
    PT2.pat.membrane = g.createPattern(c, 'repeat');
    PT2.pat.membrane.setTransform(new DOMMatrix().scale(.5));
  }
  const pat = PT2.pat.membrane;
  const R = n.creepR, ga = ctx.globalAlpha; ctx.save(); smoothBlob(ctx, n.x, n.y, R * 0.97, n.creepEdge); ctx.clip();
  ctx.globalAlpha = ga * (n.dead ? 0.21 : 0.62); ctx.fillStyle = pat; ctx.fillRect(n.x - R * 1.1, n.y - R * 1.1, R * 2.2, R * 2.2);
  ctx.restore(); ctx.globalAlpha = ga;
}
/* ---------- glow map (from renderLighting, right after paintGlow) ---------- */
function paintGlowTerrain(gg, w, vis) {
  if (!paintOn() || !paintGround(w)) return;
  const b = paintBiomeOf(w), t = G.t;
  if (pimg('pool-' + b + '-0')) for (const p of w.pools) { if (!vis(p.x, p.y, p.r * 2)) continue; const c = pTint('poolglow-' + (t2Hash(p.x, p.y) & 1), w.pal.pool[3]); if (!c) continue; const S = p.r / PT2.pool; gg.globalAlpha = 0.15; gg.drawImage(c, p.x - S / 2, p.y - S / 2, S, S); }
  if (w.pal.creep && pimg('creep')) { const im = pimg('creepglow'); if (im) { let p = PT2.pat.cg; if (!p || p.im !== im) { const c = pTint('creepglow', '154,234,54'); if (c) { p = PT2.pat.cg = { im, pat: gg.createPattern(c, 'repeat') }; p.pat.setTransform(new DOMMatrix().scale(256 / im.naturalWidth)); } }
    if (p) for (const n of w.nests) { if (n.dead || n.fab || n.spire || !vis(n.x, n.y, n.creepR)) continue; gg.save(); smoothBlob(gg, n.x, n.y, n.creepR * 0.97, n.creepEdge); gg.clip(); gg.globalAlpha = 0.35 + 0.1 * Math.sin(t * 1.4 + n.x); gg.fillStyle = p.pat; gg.fillRect(n.x - n.creepR * 1.1, n.y - n.creepR * 1.1, n.creepR * 2.2, n.creepR * 2.2); gg.restore(); } } }
  if (pimg('bulbs')) { const c = pTint('bulbs', '170,255,80'); if (c) for (const n of w.nests) { if (n.dead || n.fab || n.spire || !n.stalks || !vis(n.x, n.y, 260)) continue;
    for (const s of n.stalks) { const pu = 0.6 + 0.4 * Math.sin(t * 3 + s.ph), bx = s.x + Math.sin(t * 1.2 + s.ph) * 3, by = s.y - 16, S = (9 + pu * 1.5) * 2.36 / 0.84; gg.globalAlpha = 0.5 + 0.4 * pu; gg.drawImage(c, 2 * PT2.bulb, 0, PT2.bulb, PT2.bulb, bx - S / 2, by - S / 2, S, S); } } }
  gg.globalAlpha = 1;
}
