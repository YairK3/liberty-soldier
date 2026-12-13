/* ===================== painted soldier, part 2 (assets/painted/sol2*, gun-*, pack-*, cape2-*; baked by tools/bake/soldier.js) =====================
   Atlases are 32 facing angles each, cropped cells shelf-packed; sol2.json gives per atlas { s: px per model unit, cells: [x, y, w, h, ox, oy] }
   (ox, oy = the cell's top-left relative to the pivot, in px). Model units are the soldier's own frame (+x aim, +y his right); one model
   unit is SOL2.k world units. Layers: <atlas>.webp colour, <atlas>-trim.webp set-colour trim shaded on neutral paint (tinted at runtime by
   the armour colour, per cell, cached), <atlas>-glow.webp emissive RGB (visor, gun lights) for the glow map.
   Body atlases: sol2-<pose>-<l|m|h> (pose rifle / heavy / shoulder / pistol, from the gun), drawn over the gun (unless the gun is
   flagged over: shoulder launchers) and under the backpack; prone/dive = sol2-prone, the fallen soldier = sol2-dead.
   Everything falls back to the part-1 painted soldier (07c) and then the procedural one while images load. */
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'soldier', files: () => SOL2.files() });
const SOL2 = {
  man: null, k: 1.25, tc: new Map(), tcMax: 72,
  poses: ['rifle', 'heavy', 'shoulder', 'pistol'],
  guns: ['rifle', 'shotgun', 'smg', 'dmr', 'gl', 'arc', 'rail', 'flame', 'beam', 'mg', 'acannon', 'ccannon', 'rocket', 'tube', 'pistol', 'revolver', 'mpistol'],
  files() {
    const weight = SOL2_WT[armour().wt] || 'm';
    const files = ['sol2-prone', 'sol2-dead'];
    for (const pose of this.poses) {
      const body = 'sol2-' + pose + '-' + weight;
      files.push(body, body + '-glow');
      if (armour().col !== '#f2c230') files.push(body + '-trim');
    }
    for (const weapon of G.player.weapons) if (weapon) files.push('gun-' + sol2Gun(weapon));
    for (let i = 0; i < 5; i++) files.push('cape2-' + i);
    return files;
  },
};
fetch(PAINT.base + 'sol2.json').then(r => r.ok ? r.json() : null).then(m => { if (m && m.atlases) SOL2.man = m; }).catch(() => {});
const SOL2_WT = { light: 'l', medium: 'm', heavy: 'h' };
function sol2A(name) { const m = SOL2.man; return m && m.atlases[name]; }
/* draw cell i of atlas `name` in the current frame (units = model units, already rotated so only the remainder applies) */
function sol2Cell(g, name, i, im) {
  const A = sol2A(name); if (!A) return false; im = im || pimg(name); if (!im) return false;
  const c = A.cells[i]; if (!c) return false; const s = A.s;
  const sheet = im.mip && SCALE * DPR * SOL2.k * 1.1 <= s / 2 && !G.player.jumpT ? im.mip : im;
  const sx = sheet === im ? 1 : sheet.width / im.naturalWidth;
  const sy = sheet === im ? 1 : sheet.height / im.naturalHeight;
  if (g === ctx) {
    drawRelief(g, name.startsWith('cape2-') ? 'cape' : 'steel', sheet,
      c[0] * sx, c[1] * sy, c[2] * sx, c[3] * sy, c[4] / s, c[5] / s, c[2] / s, c[3] / s);
  } else g.drawImage(sheet, c[0] * sx, c[1] * sy, c[2] * sx, c[3] * sy, c[4] / s, c[5] / s, c[2] / s, c[3] / s);
  return true;
}
/* one trim cell tinted with the armour colour: neutral shaded paint × colour, alpha = trim coverage. Small LRU of cell canvases. */
function sol2Trim(name, i, col) {
  const key = name + '|' + i + '|' + col, M = SOL2.tc; let c = M.get(key);
  if (c) { M.delete(key); M.set(key, c); return c; }
  const A = sol2A(name), im = pimg(name + '-trim'); if (!A || !A.trim || !im) return null; const cl = A.cells[i]; if (!cl) return null;
  if (M.size >= SOL2.tcMax) { const k0 = M.keys().next().value; M.delete(k0); }
  c = document.createElement('canvas'); c.width = cl[2]; c.height = cl[3]; const g = c.getContext('2d');
  g.drawImage(im, cl[0], cl[1], cl[2], cl[3], 0, 0, cl[2], cl[3]);
  g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, cl[2], cl[3]);
  g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.35; g.fillStyle = col; g.fillRect(0, 0, cl[2], cl[3]); g.globalAlpha = 1; // lift: the neutral base is mid grey
  g.globalCompositeOperation = 'destination-in'; g.drawImage(im, cl[0], cl[1], cl[2], cl[3], 0, 0, cl[2], cl[3]);
  M.set(key, c); return c;
}
function sol2TrimDraw(g, name, i, col) { // armour sets other than the default repaint the baked yellow trim
  if (!col || col === '#f2c230') return; const A = sol2A(name), c = A && sol2Trim(name, i, col); if (!c) return; const cl = A.cells[i], s = A.s;
  g.drawImage(c, cl[4] / s, cl[5] / s, cl[2] / s, cl[3] / s);
}
function sol2Gun(w) { // which gun atlas: the weapon itself, else a stand-in by kind
  const id = w && w.id; if (SOL2.guns.includes(id)) return id;
  const d = w && w.def; if (!d) return 'rifle'; if (d.side) return 'pistol'; if (d.w2) return 'acannon'; return d.heavy ? 'mg' : 'rifle';
}
function sol2Pose(gid) { const g = SOL2.man && SOL2.man.guns && SOL2.man.guns[gid]; return g ? g.pose : 'rifle'; }
/* PS for drawPlayer: null while the art isn't ready (then 07c's part-1 soldier or the procedural one draws) */
function paintSoldier2(p, w, ra) {
  if (!paintOn() || !SOL2.man) return null;
  const gid = sol2Gun(w), lie = p.diveT > 0 || p.proneT > 0, pose = sol2Pose(gid), AR = armour(), wt = SOL2_WT[AR.wt] || 'm';
  const body = lie ? 'sol2-prone' : 'sol2-' + pose + '-' + wt, bim = pimg(body), gim = pimg('gun-' + gid);
  if (!bim || !gim || !sol2A(body) || !sol2A('gun-' + gid)) return null;
  SOL2.t = G.t; return { v2: 1, i: pIdx(ra), ra, gid, body, bim, gim, lie, col: AR.col === '#f2c230' ? '#facc15' : AR.col, pose };
}
function paintCape2(p, PS, cp) {
  if (PS.lie) return; // the prone atlas has the cape laid over the legs
  const o = clamp(-cp.o, -1.2, 1.2), fpos = clamp((o + 1) * 2, 0, 4), f0 = Math.floor(fpos), f1 = Math.min(4, f0 + 1), t = fpos - f0;
  const i0 = pimg('cape2-' + f0), i1 = pimg('cape2-' + f1); if (!i0) return;
  const K = SOL2.k / 1.38, sp = Math.hypot(p.vx, p.vy) / 165, fl = Math.sin(G.t * 9 + p.walk) * 0.02 * (1 + sp * 2), st = 1 + 0.07 * cp.str + fl;
  const rem = (o - (f0 - 2) / 2 - t * 0.5) * 0.25; // the leftover bend between two frames, as a small turn about the shoulders
  ctx.save(); ctx.rotate(-PS.i / 32 * TAU); ctx.scale(K, K); ctx.translate(-3, 0); ctx.rotate(-rem); ctx.scale(st * 0.8, 0.86); ctx.translate(3, 0);
  const ga = ctx.globalAlpha; sol2Cell(ctx, 'cape2-' + f0, PS.i, i0);
  if (t > 0.02 && i1) { ctx.globalAlpha = ga * t; sol2Cell(ctx, 'cape2-' + f1, PS.i, i1); ctx.globalAlpha = ga; }
  ctx.restore();
}
function paintSoldierBody2(p, PS, w, ra, jh) {
  const d = w.def, K = SOL2.k / 1.38, rk = d.rate ? clamp((p.fireT - d.rate + 0.06) / 0.06, 0, 1) : 0, ang = PS.i / 32 * TAU;
  const tilt = p.reloadT > 0 ? -0.2 * Math.sin((1 - p.reloadT / (p.reloadMax || d.reload)) * Math.PI) : 0, kick = rk * (1.2 + (d.recoil || 1) * 0.35);
  const G2 = SOL2.man.guns[PS.gid] || { muzzle: [36, 7.2], over: 0 }, gx = PS.lie ? (SOL2.man.proneDx || 4) : 0, over = G2.over;
  ctx.save();
  if (PS.lie) { if (p.diveT > 0) ctx.scale(1 / 1.25, 1 / 0.82); else ctx.scale(1 / 1.12, 1 / 0.9); } // undo the procedural squash
  if (tilt) { ctx.translate(4, 3); ctx.rotate(tilt); ctx.translate(-4, -3); }
  const drawGun = () => { ctx.save(); ctx.translate(-kick + gx * K, 0); ctx.rotate(-ang); ctx.scale(K, K); sol2Cell(ctx, 'gun-' + PS.gid, PS.i, PS.gim); ctx.restore(); };
  if (!over) drawGun();
  ctx.save(); ctx.translate(-kick * 0.35, 0); ctx.rotate(-ang); ctx.scale(K, K);
  sol2Cell(ctx, PS.body, PS.i, PS.bim); sol2TrimDraw(ctx, PS.body, PS.i, PS.col);
  if (p.pack && !PS.lie) { const pn = 'pack-' + p.pack.id, pim = pimg(pn); if (pim) sol2Cell(ctx, pn, PS.i, pim); }
  ctx.restore();
  if (!PS.lie) {
    ctx.save();
    ctx.scale(K, K);
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(4, -4); ctx.lineTo(6.5, 0); ctx.lineTo(4, 4);
    ctx.lineTo(5, 0); ctx.fill();
    ctx.restore();
  }
  if (over) drawGun();
  if (rk > 0.2 && !d.flame && !d.arc && !d.w2 && w.id !== 'rocket') { // muzzle flash at the baked muzzle
    const mx = (G2.muzzle[0] + gx) * K - kick, my = G2.muzzle[1] * K, fk = rk * (d.mag <= 1 || w.id === 'shotgun' || w.id === 'rail' || w.id === 'dmr' ? 1.5 : 1), go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
    const f1 = (7 + Math.random() * 6) * fk, f2 = (3 + Math.random() * 2.5) * fk;
    ctx.fillStyle = 'rgba(255,170,60,' + 0.75 * rk + ')'; ctx.beginPath(); ctx.moveTo(mx, my - 2.2 * fk); ctx.lineTo(mx + f1, my); ctx.lineTo(mx, my + 2.2 * fk); ctx.lineTo(mx + f2 * 0.7, my + f2); ctx.lineTo(mx - 0.5, my); ctx.lineTo(mx + f2 * 0.7, my - f2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,250,215,' + rk + ')'; ctx.beginPath(); ctx.ellipse(mx + f1 * 0.25, my, f1 * 0.3, 1.5 * fk, 0, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = go;
  }
  if (p.pack && p.pack.id === 'jump' && jh > 0) { // jump-pack flames out of the two baked nozzles
    const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; const nx = -24.5 * K;
    for (const s of [-1, 1]) { const ny = s * 7.2 * K, l = (10 + Math.random() * 7) * (0.6 + jh), g2 = ctx.createLinearGradient(nx, 0, nx - l, 0);
      g2.addColorStop(0, 'rgba(255,230,160,.95)'); g2.addColorStop(0.4, 'rgba(255,150,60,.7)'); g2.addColorStop(1, 'rgba(255,90,30,0)'); ctx.fillStyle = g2;
      ctx.beginPath(); ctx.moveTo(nx, ny - 2.6); ctx.lineTo(nx - l, ny); ctx.lineTo(nx, ny + 2.6); ctx.closePath(); ctx.fill(); }
    ctx.globalCompositeOperation = go;
  }
  if (p.inj && (p.inj.arm || p.inj.leg) && !PS.lie) { ctx.fillStyle = '#b02a1e'; ctx.globalAlpha *= 0.9; // field dressings
    if (p.inj.arm) { ctx.beginPath(); ctx.ellipse(1, -12.5, 2.4, 3.2, 0.3, 0, TAU); ctx.fill(); }
    if (p.inj.leg) { ctx.beginPath(); ctx.ellipse(-6.5, 9.5, 2.6, 2.0, 0.5, 0, TAU); ctx.fill(); } }
  ctx.restore();
}
/* the fallen soldier (drawDeadSoldier): returns false while the art loads */
function paintDeadSoldier(p) {
  if (!paintOn() || !SOL2.man) return false; const im = pimg('sol2-dead'); if (!im || !sol2A('sol2-dead')) return false;
  const k = Math.min(1, (G.t - p.deadT) / 0.25), ra = p.deadAng, i = pIdx(ra), K = SOL2.k * (0.9 + 0.1 * k);
  ctx.save(); ctx.translate(p.deadX, p.deadY);
  ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(3, 5, 30, 24, ra, 0, TAU); ctx.fill();
  ctx.rotate(ra - i / 32 * TAU); ctx.scale(K, K); ctx.globalAlpha *= 0.4 + 0.6 * k;
  sol2Cell(ctx, 'sol2-dead', i, im); sol2TrimDraw(ctx, 'sol2-dead', i, armour().col);
  ctx.restore(); return true;
}
/* visor and gun lights into the glow map (from paintGlow) */
function paintGlowSoldier(gg, p) {
  const PS = paintSoldier2(p, curWeapon(), 0); if (!PS) return false;
  const ra = p.ragT > 0 ? p.ragAng : PS.lie ? p.diveA : p.ang, i = pIdx(ra), K = SOL2.k, jh = p.jumpT > 0 ? Math.sin((1 - p.jumpT / p.jumpMax) * Math.PI) : 0;
  gg.save(); gg.translate(p.x, p.y - jh * 34); gg.rotate(ra - i / 32 * TAU); gg.scale(K, K); gg.globalAlpha = 0.3;
  const bg = pimg(PS.body + '-glow'); if (bg && sol2A(PS.body).glow) sol2Cell(gg, PS.body, i, bg);
  const gn = 'gun-' + PS.gid, gG = pimg(gn + '-glow'); if (gG && sol2A(gn).glow) { if (PS.lie) gg.translate((SOL2.man.proneDx || 4) * Math.cos(i / 32 * TAU), (SOL2.man.proneDx || 4) * Math.sin(i / 32 * TAU)); gg.globalAlpha = 0.4; sol2Cell(gg, gn, i, gG); }
  gg.restore(); gg.globalAlpha = 1; return true;
}
