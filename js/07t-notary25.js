/* Notary and Writs: drawing for both views (rules: 04o-notary.js; how to rebake: docs/aaa/enemy-notary.md).
   2.5D: atlases nt-* of the p25 set `notary` through the pl25 functions (07p-player25.js); body, legs and crane are separate sheets, already
   cut where one stands behind another, so they are drawn in that order. Loaded only on missions whose roster has it (PL25.only, specialOn).
   Top-down: the same models seen from straight above, assets/painted/ntt/ntt-*, turned only by what is left between two headings. */
Object.assign(TI25_U, {
  notary: { r0: 14, legs: 'nt-legs', body: 'nt-body', dead: 'nt-dead', tum: 'nt-tum', top: 66, mid: 30, lie: 15, up: 11 },
  writ: { r0: 10, body: 'nt-gun', dead: 'nt-writd', top: 42, mid: 26 },
});
function ntOn25() { return ti25On() && pl25Ok('nt-body', 'nt-legs', 'nt-crane', 'nt-writ', 'nt-gun'); }
/* which pose the crane is in (fold, up, reach, down) */
function ntPose(a) {
  if (a.state === 3 || a.state === 4) return 2; if (a.state !== 1) return 0;
  const b = ntBlow(a); return b < 0.2 || b > 0.94 ? 3 : b < 0.36 || b > 0.82 ? 2 : 1;
}
const NT_TIP = [[22.3, -5.2, 21], [13.6, -5.2, 52], [36.8, -5.2, 41], [27, -5.2, 12]]; // the torch nozzle per pose (tips in the layout's meta, for both views)
/* a soft light at height z over a world point, round in both views */
function ntLamp(x, y, z, r, rgb, al) { ctx.save(); v25Up(ctx, x, y, V25.on ? groundZ(x, y) + z : 0); const go = ctx.globalCompositeOperation, ga = ctx.globalAlpha; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * al; ctx.drawImage(lightSprite(rgb), -r, -r, r * 2, r * 2); ctx.restore(); ctx.globalAlpha = ga; ctx.globalCompositeOperation = go; }

/* ---------- 2.5D bodies ---------- */
/* the stake going in: the shut Writ, sink units deep, cut off at the ground */
function ntSunk(i, dx, dy, sink, k) {
  const P = PL25, A = P.at['nt-writ'], c = A.cells[i], im = pimg(A.f.c); if (!im) return; const s = k / A.ppu, up = Math.max(4, c[5] - sink * V25.KZ * A.ppu + 6), x = dx - c[4] * s, y = dy * V25.KY - (up - 6) * s; if (P.shade) return;
  const ga = ctx.globalAlpha; ctx.globalAlpha = ga * P.a; ctx.drawImage(im, c[0], c[1], c[2], Math.min(c[3], up), x, y, c[2] * s, Math.min(c[3], up) * s); ctx.globalAlpha = ga;
}
function ntDepth(a) { return 9 + (NT.BLOWS - a.stT / NT.PLANT * NT.BLOWS | 0) * 3.6; } // deeper with every blow
function notary25(a) {
  const U = TI25_U.notary, P = PL25, M = P.meta, k0 = a.r / U.r0, L = ti25Gait(a, U), z = ti25Lift(a), rise = !a.dropIn && a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1, k = k0 * (0.6 + 0.4 * rise), J = bugJolt(a, a.r), st = a.state;
  const i = pl25Yaw(a.ang + J.r * 0.5, 24), an = i / 24 * TAU, ca = Math.cos(an), sa = Math.sin(an), pose = ntPose(a), m = M['nt-legs'], f = L.mv < 0.3 ? m.stand : ((Math.round(L.dist / m.step * m.frames / 2) % m.frames) + m.frames) % m.frames;
  if (ti25Fall(a) > 1 && !P.shade) ti25Jet(a.x, a.y + mc25Up(a.x, a.y, z), a.r);
  pl25Begin(a.x, a.y, z); P.a *= rise; P.fl = Math.min(0.75, (a.flash || 0) * 8); P.ga = 0.85;
  const lean = pose === 3 ? 1.6 * k : pose === 1 ? -1.2 * k : 0, bob = (m.bob[f] || 0) * k - (pose === 3 ? 1.4 * k : 0), bx = J.x + ca * lean, by = J.y + sa * lean, s = st === 1 && a.spot, far = s && s.y < a.y;
  if (far) ntSunk(pl25Yaw(s.ang, 8), s.x - a.x, s.y - a.y, ntDepth(a), 1);
  P.z = z + bob; pl25Cell('nt-body', i, bx, by, 0, null, k); P.z = z; pl25Cell('nt-legs', f * m.yaws + pl25Yaw(L.a, m.yaws), J.x * 0.4, J.y * 0.4, 0, null, k);
  if (s && !far) { const fl = P.fl; P.fl = 0; ntSunk(pl25Yaw(s.ang, 8), s.x - a.x, s.y - a.y, ntDepth(a), 1); P.fl = fl; }
  P.z = z + bob; pl25Cell('nt-crane', pose * 24 + i, bx, by, 0, null, k);
  if (!P.shade) {
    P.fl = 0; const t = NT_TIP[pose], fk = 0.7 + 0.3 * Math.sin(G.t * 37 + a.leg * 9); pl25Lamp(an, [t[0] * k, t[1] * k, t[2] * k], '150,205,255', (st === 3 ? 13 : 6) * k, fk); // the torch's pilot flame
    if (st === 4) pl25Lamp(an, [20.4 * k, 0, 32 * k], '255,50,30', 11 * k, 0.6 + 0.3 * Math.sin(G.t * 30));
    if (a.burn > 0 || a.slow > 0) { const w = a.r * 2.1, y = -(z + U.mid * k) * V25.KZ, go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a.burn > 0 ? 0.5 + 0.2 * Math.sin(G.t * 25 + a.leg * 7) : 0.28; ctx.drawImage(lightSprite(a.burn > 0 ? '255,120,30' : '120,220,70'), -w, y - w, w * 2, w * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = go; }
  }
  pl25End(); if (!P.shade) ti25Marks(a, z, U.top * k0);
}
function drawNotary25(a) { if (!pl25Hook(notary25, a)) (a.air ? drawAir25 : drawAlien)(a); }
/* 0..1 how far a Writ has come up and opened */
function ntOpen(a) { return a.state === 1 ? clamp(1 - a.stT / NT.OPEN, 0, 1) : 1; }
function writ25(a) {
  const P = PL25, k = a.r / 10, o = ntOpen(a), J = bugJolt(a, a.r), i = pl25Yaw(a.ang, 32), an = i / 32 * TAU, b = pl25Yaw(a.home, 8), kick = a.fireT > 0 ? Math.min(1, a.fireT / 0.08) * 1.6 * k : 0, sag = a.off ? 0.75 + 0.25 * Math.sin(G.t * 60) : 1;
  pl25Begin(a.x, a.y, 0); P.fl = Math.min(0.75, (a.flash || 0) * 8); P.ga = a.state === 4 ? 1.1 : 0.8 * sag;
  if (o < 0.4) { if (P.shade) pl25Cell('nt-writ', b, 0, 0, 0, null, k); else ntSunk(b, 0, 0, 23 * (1 - o / 0.4), k); }
  else if (o < 0.72) pl25Cell('nt-writ', 8 + b, 0, 0, 0, null, k);
  else { if (!P.shade) pl25Cell('nt-writ', 16 + b, 0, 0, 0, null, k); pl25Cell('nt-gun', i, J.x * 0.4 - Math.cos(an) * kick, J.y * 0.4 - Math.sin(an) * kick, 0, null, k); }
  if (!P.shade && o >= 0.72) { P.fl = 0; if (a.state === 4) pl25Lamp(an, [8.6 * k, 0, 30.8 * k], '255,50,30', 11 * k, 0.65 + 0.35 * Math.sin(G.t * 34)); if (a.fireT > 0 && !g25On()) mc25Flash(an, [19 * k, (a.burstN ? 1 : -1) * 4.4 * k, 28.2 * k], 1, 11 * k, 2 * k); }
  pl25End(); if (!P.shade) ntBars(a, a.x, a.y + mc25Up(a.x, a.y, 40 * k) - 4);
}
function drawWrit25(a) { if (!pl25Hook(writ25, a)) drawAlien(a); }
function ntBars(a, x, y) { if (a.hp < a.max && !a.off) bar(x, y - 4, 26, a.hp / a.max, '#ff6b4a'); if (a.stun > 0) { ctx.strokeStyle = 'rgba(140,220,255,' + (0.5 + 0.4 * Math.sin(G.t * 12)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, a.y + mc25Up(a.x, a.y, 0), a.r + 5, 0, TAU); ctx.stroke(); } }
pl25Shadows('drawNotary25', 'drawWrit25');

/* ---------- top-down bodies ---------- */
const NTT = { at: null, ask: false };
function ntTop(...names) { // the layouts, then the sheets: true once all are in
  if (!NTT.ask) { NTT.ask = true; fetch(PAINT.base + 'ntt/notary.json?v=' + (window.__VER || 1)).then(r => r.ok ? r.json() : null).then(m => { NTT.at = m; if (m) for (const n in m) { pimg('ntt/' + n); if (m[n].scells.length) pimg('ntt/' + n + '-s'); } }).catch(() => {}); }
  if (!NTT.at || !paintOn()) return false; let ok = true; for (const n of names) if (!NTT.at[n] || !pimg('ntt/' + n)) ok = false; return ok;
}
{ const S = SPECIALS.notary, st = S.start; S.start = () => { st(); if (!V25.on && specialOn(G.world, 'notary')) ntTop(); }; } // asked for as the mission starts, so it is in before the first one walks up
/* cell i of n headings, turned to ang; sh = its shadow. crop: 0..1 how much of it shows (a Writ coming up grows out of its middle) */
function ntCell(name, i, n, ang, x, y, k, sh, white) {
  const A = NTT.at[name], c = sh ? A.scells[i] : A.cells[i], im = c && pimg('ntt/' + name + (sh ? '-s' : '')); if (!im || c[2] < 3) return; const s = k / (sh ? A.sppu : A.ppu), turn = angDiff((i % n) / n * TAU, ang);
  ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.drawImage(im, c[0], c[1], c[2], c[3], -c[4] * s, -c[5] * s, c[2] * s, c[3] * s);
  if (white > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= Math.min(0.75, white * 8); ctx.drawImage(im, c[0], c[1], c[2], c[3], -c[4] * s, -c[5] * s, c[2] * s, c[3] * s); } ctx.restore();
}
function ntDraw(a) {
  if (!ntTop('ntt-body', 'ntt-legs', 'ntt-crane', 'ntt-writ')) return false;
  const L = ti25Gait(a, TI25_U.notary), J = bugJolt(a, a.r), drop = a.dropIn && a.emerge > 0, h = drop ? a.emerge / 0.55 * 220 : 0, k = a.r / 14 * (!drop && a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1) * (1 + h / 600), m = NTT.at['ntt-legs'].meta, pose = ntPose(a);
  const f = L.mv < 0.3 ? m.stand : ((Math.round(L.dist / m.step * m.frames / 2) % m.frames) + m.frames) % m.frames, li = f * m.yaws + pl25Yaw(L.a, m.yaws), i = pl25Yaw(a.ang, 24), x = a.x + J.x, y = a.y + J.y - h, sx = a.x + h * 0.4, sy = a.y + h * 0.6, ga = ctx.globalAlpha;
  ctx.globalAlpha = ga * Math.max(0.3, 1 - h / 320); ntCell('ntt-legs', li, 16, L.a, sx, sy, k, 1); ctx.globalAlpha = ga;
  if (a.state === 1 && a.spot) { const s = a.spot; ntCell('ntt-writ', pl25Yaw(s.ang, 8), 8, s.ang, s.x, s.y, 1, 1); ntCell('ntt-writ', pl25Yaw(s.ang, 8), 8, s.ang, s.x, s.y, 1.1 - 0.02 * ntDepth(a) / 4); }
  const ln = pose === 3 ? 1.6 * k : pose === 1 ? -1.2 * k : 0, bx = x + Math.cos(a.ang) * ln, by = y + Math.sin(a.ang) * ln;
  ntCell('ntt-body', i, 24, a.ang, bx, by, k, 0, a.flash); ntCell('ntt-legs', li, 16, L.a, x, y, k, 0, a.flash); ntCell('ntt-crane', pose * 24 + i, 24, a.ang, bx, by, k, 0, a.flash);
  const t = NT_TIP[pose], c = Math.cos(a.ang), s = Math.sin(a.ang); ntLamp(bx + (t[0] * c - t[1] * s) * k, by + (t[0] * s + t[1] * c) * k, 0, a.state === 3 ? 13 : 6, '150,205,255', 0.7 + 0.3 * Math.sin(G.t * 37 + a.leg * 9)); ntLamp(bx + 20 * c * k, by + 20 * s * k, 0, a.state === 4 ? 12 : 6, '255,60,40', 0.8);
  if (a.burn > 0 || a.slow > 0) ntLamp(a.x, a.y - h, 0, a.r * 2, a.burn > 0 ? '255,120,30' : '120,220,70', a.burn > 0 ? 0.5 + 0.2 * Math.sin(G.t * 25) : 0.3);
  if (a.calling > 0) bar(a.x, a.y - a.r - 22, 44, 1 - a.calling / a.callMax, '#ff5a48'); if (a.stun > 0) { ctx.strokeStyle = 'rgba(140,220,255,' + (0.5 + 0.4 * Math.sin(G.t * 12)) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(a.x, a.y - h, a.r + 5, 0, TAU); ctx.stroke(); }
  return true;
}
function ntDrawWrit(a) {
  if (!ntTop('ntt-writ', 'ntt-gun')) return false; const o = ntOpen(a), k = a.r / 10, b = pl25Yaw(a.home, 8), i = pl25Yaw(a.ang, 32), s = o < 0.4 ? 0 : o < 0.72 ? 1 : 2, J = bugJolt(a, a.r), kick = a.fireT > 0 ? Math.min(1, a.fireT / 0.08) * 1.6 : 0, q = k * (0.8 + 0.2 * o), c = Math.cos(a.ang), n = Math.sin(a.ang);
  if (s === 2) ntCell('ntt-gun', i, 32, a.ang, a.x, a.y, k, 1); else ntCell('ntt-writ', s * 8 + b, 8, a.home, a.x, a.y, q, 1);
  ntCell('ntt-writ', s * 8 + b, 8, a.home, a.x, a.y, q, 0, a.flash); if (s === 2) { ntCell('ntt-gun', i, 32, a.ang, a.x + J.x * 0.4 - c * kick, a.y + J.y * 0.4 - n * kick, k, 0, a.flash); ntLamp(a.x + c * 8.4, a.y + n * 8.4, 0, a.state === 4 ? 12 : 6, '255,60,40', a.off ? Math.random() : a.state === 4 ? 0.7 + 0.3 * Math.sin(G.t * 34) : 0.7); if (a.fireT > 0) ntLamp(a.x + c * 21, a.y + n * 21, 0, 13, '255,170,110', 0.9); }
  ntBars(a, a.x, a.y - a.r - 14); return true;
}
function ntCorpse(d) {
  const nm = d.type === 'writ' ? 'ntt-writd' : 'ntt-dead'; if (!ntTop(nm)) return false; const age = G.t - d.t0, ra = d.rot + (d.type === 'writ' ? 0 : 0.25), i = pl25Yaw(ra, 16), k = d.r / (d.type === 'writ' ? 10 : 14), ga = ctx.globalAlpha;
  ctx.globalAlpha = ga * clamp((20 - age) / 3, 0, 1); ntCell(nm, i, 16, ra, d.x, d.y, k, 1); ntCell(nm, i, 16, ra, d.x, d.y, k); ctx.globalAlpha = ga;
  if (G.state === 'play' && age < 6 && Math.random() < 0.05) { const q = part(d.x + rand(-6, 6), d.y + rand(-6, 6), rand(-60, 60), rand(-60, 60), 0.25, 1.2, '#ffd890', 0.85); q.kind = 5; } return true;
}

/* ---------- marks on the ground, the arc, the flame and the red lines (both views) ---------- */
function ntGround(vis) {
  for (const a of G.aliens) {
    if (a.type !== 'notary' || a.state !== 1 || !a.spot || a.hp <= 0 || !vis(a.spot.x, a.spot.y, 60)) continue; const s = a.spot, f = clamp(1 - a.stT / NT.PLANT, 0, 1), R = 25, pu = 0.55 + 0.25 * Math.sin(G.t * 14);
    ctx.save(); ctx.translate(s.x, s.y + mc25Up(s.x, s.y, 1)); ctx.fillStyle = 'rgba(255,60,40,.1)'; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,72,50,' + pu + ')'; ctx.beginPath(); for (let k = 0; k < 4; k++) { const cx = k & 1 ? 1 : -1, cy = k & 2 ? 1 : -1; ctx.moveTo(cx * R, cy * (R - 11)); ctx.lineTo(cx * R, cy * R); ctx.lineTo(cx * (R - 11), cy * R); } ctx.stroke(); // surveyor's corners
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,120,80,.9)'; ctx.beginPath(); ctx.arc(0, 0, R - 6, -Math.PI / 2, -Math.PI / 2 + f * TAU); ctx.stroke(); ctx.restore();
  }
}
function ntLine(x0, y0, x1, y1, w, c) { ctx.lineWidth = w; ctx.strokeStyle = c; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
function ntAir(vis) {
  let any = false; for (const a of G.aliens) if ((a.type === 'writ' || a.type === 'notary') && a.hp > 0) { any = true; break; } if (!any) return;
  const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const a of G.aliens) {
    if (a.hp <= 0 || a.air || !vis(a.x, a.y, 460)) continue;
    if (a.type === 'writ') { if (a.state === 1 || a.off || !a.beam) continue; const hot = a.state === 4 || a.state === 6, c = Math.cos(a.ang), s = Math.sin(a.ang), g = V25.on ? groundZ(a.x, a.y) : 0, L = hot ? a.beam : Math.min(a.beam, 150), x0 = a.x + c * 20, y0 = a.y + s * 20, x1 = a.x + c * L, y1 = a.y + s * L;
      const p = G.player, D = Math.max(60, Math.hypot(p.x - a.x, p.y - a.y)), z1 = g + 28 + (V25.on && G.world.h25 && hot ? clamp((groundZ(p.x, p.y) - g) / D, -0.5, 0.5) * L : 0), Y0 = y0 + v25Lift(g + 28), Y1 = y1 + v25Lift(z1), al = hot ? 0.55 + 0.3 * Math.sin(G.t * 40) : 0.26, q = ctx.createLinearGradient(x0, Y0, x1, Y1);
      q.addColorStop(0, 'rgba(255,50,30,' + al + ')'); q.addColorStop(0.7, 'rgba(255,50,30,' + al * (hot ? 0.8 : 0.4) + ')'); q.addColorStop(1, 'rgba(255,50,30,0)'); ntLine(x0, Y0, x1, Y1, hot ? 2 : 1.1, q); }
    else if (a.type === 'notary' && a.state === 3 && a.job && a.weld > 0.35) { // the welding arc: a jagged white thread, relit every frame
      const T = ntTip(a), x0 = T.x, y0 = T.y, z0 = T.z, q = ntArc(a, a.job), gz = V25.on ? groundZ(a.x, a.y) : 0, Y0 = y0 + v25Lift(gz + z0), X1 = q.x, Y1 = q.y + v25Lift((V25.on ? groundZ(a.job.x, a.job.y) : 0) + q.z), fk = 0.6 + 0.4 * Math.random();
      for (let n = 0; n < 2; n++) { ctx.beginPath(); ctx.moveTo(x0, Y0); for (let i = 1; i < 6; i++) ctx.lineTo(lerp(x0, X1, i / 6) + rand(-4, 4), lerp(Y0, Y1, i / 6) + rand(-4, 4)); ctx.lineTo(X1, Y1); ctx.lineWidth = n ? 1.3 : 5; ctx.strokeStyle = n ? 'rgba(240,250,255,.95)' : 'rgba(90,160,255,' + 0.35 * fk + ')'; ctx.stroke(); }
      ntLamp(q.x, q.y, q.z, 26 * fk + 8, '150,205,255', 0.9); ntLamp(q.x, q.y, q.z, 9, '255,255,255', 1); if (Math.random() < 0.3) ntSpark(X1, q.y, q.z, 1);
    } else if (a.type === 'notary' && a.state === 4) { // the torch: blue at the nozzle, orange at the end
      const T = ntTip(a), x0 = T.x, y0 = T.y, z0 = T.z, c = Math.cos(a.ang), s = Math.sin(a.ang), wind = a.stT > NT.BURN;
      if (wind) { const f = 1 - (a.stT - NT.BURN) / NT.WIND; ntLamp(x0, y0, z0, 8 + 16 * f, '120,180,255', 0.6 + 0.4 * Math.random()); ntLamp(x0, y0, z0, 4 + 5 * f, '255,255,255', 0.9); ctx.fillStyle = 'rgba(255,70,45,' + (0.1 + 0.16 * f) + ')'; const gy = a.y + mc25Up(a.x, a.y, 1), R = a.r + NT.FLAME + 8; ctx.beginPath(); ctx.moveTo(a.x, gy); ctx.arc(a.x, gy, R, a.ang - 0.5, a.ang + 0.5); ctx.closePath(); ctx.fill(); }
      else { const e = Math.sin(clamp(a.stT / NT.BURN, 0, 1) * Math.PI) * 0.6 + 0.4, len = (a.r + NT.FLAME + 10 - 35) * e; for (let i = 0; i < 9; i++) { const f = i / 8, w = Math.sin(G.t * 50 + i * 2) * 3 * f; ntLamp(x0 + c * len * f - s * w, y0 + s * len * f + c * w, z0 - f * 10, 7 + 13 * f, f < 0.3 ? '150,200,255' : f < 0.7 ? '255,190,90' : '255,110,40', 0.9 - 0.45 * f); } ntLamp(x0, y0, z0, 9, '255,255,255', 1); }
    }
  }
  ctx.globalCompositeOperation = go; ctx.lineCap = 'butt';
}
function ntLights(L, E, vis) {
  for (const a of G.aliens) {
    if (a.hp <= 0 || !vis(a.x, a.y, 160)) continue;
    if (a.type === 'notary') { const wk = a.state === 3 && a.weld > 0.35, T = ntTip(a), lx = T.x, ly = T.y; if (wk) { const q = ntArc(a, a.job || a), f = 0.6 + 0.4 * Math.random(); L(q.x, q.y, 170, '150,200,255', 0.75 * f); E(q.x, q.y + mc25Up(q.x, q.y, q.z), 22, '190,225,255', f); } else if (a.state === 4) { L(lx, ly, 120, a.stT > NT.BURN ? '130,180,255' : '255,160,80', 0.7); E(lx, ly + mc25Up(lx, ly, 40), 16, '190,220,255', 0.8); } else if (a.state !== 1) L(lx, ly, 46, '150,200,255', 0.2 + 0.08 * Math.sin(G.t * 31)); }
    else if (a.type === 'writ' && a.state === 4) { L(a.x, a.y, 70, '255,60,40', 0.45); const c = Math.cos(a.ang), s = Math.sin(a.ang); E(a.x + c * 8, a.y + s * 8 + mc25Up(a.x, a.y, 30), 10, '255,70,50', 0.9); }
  }
}
