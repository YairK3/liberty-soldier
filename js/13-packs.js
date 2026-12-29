'use strict';
/* Gear pack: packs. Menu entries, icons, previews (docs/gear-kit.md), and the soldier's look while he is cloaked or hovering.
   Rules, HUD text and the top-down packs: 05g-packs.js. */
Object.assign(ICON, {
  cloakpack: '<path d="M24 3c8 0 13 6 13 14l5 25-9-5-9 8-9-8-9 5 5-25C11 9 16 3 24 3z"/><path class="h" d="M24 10l7 9-7 17-7-17z"/>',
  rackpack: '<path d="M5 10h15v28H5zM28 10h15v28H28zM20 18h8v14h-8z"/><path class="h" d="M8.500 22V15l2.200-4 2.200 4v7zM14 34v-7l2.200-4 1.800 4v7zM30 22V15l2.200-4 2.200 4v7zM36 34v-7l2.200-4 2.200 4v7z"/>',
  hoverpack: '<path d="M18 8h12v24H18zM16 11L3 22l3 14 10-9zM32 11l13 11-3 14-10-9z"/><path class="h" d="M11 36h6l-3 10zM31 36h6l-3 10zM21.500 12h5v12h-5z"/>',
});
Object.assign(MENU_ART.ICONS, {
  cloakpack: '<path d="M24 2.500C32 2.500 37 8.500 37 16.500L43 43L33.500 38L24 46L14.500 38L5 43L11 16.500C11 8.500 16 2.500 24 2.500Z" fill="B"/><path d="M15 15C15 9.500 19 6.500 24 6.500C29 6.500 33 9.500 33 15L30 21H18Z" fill="K"/>' +
    '<path d="M19 13.500H29V16H19Z" fill="H"/><path d="M24 23L29.500 30L24 41L18.500 30Z" fill="H"/><path d="M24 26.500L26.500 30L24 35.500L21.500 30Z" fill="W"/><path d="M12.500 24L15.500 25L12 36L9 37.500ZM35.500 24L32.500 25L36 36L39 37.500Z" fill="S"/>',
  rackpack: '<path d="M18 14H30V40H18Z" fill="S"/><rect x="20.500" y="18" width="7" height="12" rx="1" fill="K"/><rect x="22.500" y="20" width="3" height="8" fill="H"/>' + [3, 27].map(x => `<rect x="${x}" y="9" width="18" height="27" rx="2.500" fill="B"/>` +
    [[5, 0], [13, 0], [5, 1], [13, 1]].map(([dx, r]) => { const cx = x + dx, y = 15 + r * 12; return `<circle cx="${cx}" cy="${y + 1}" r="4.200" fill="K"/><path d="M${cx - 2.200} ${y + 3.500}V${y - 1}L${cx} ${y - 4}L${cx + 2.200} ${y - 1}V${y + 3.500}Z" fill="H"/>`; }).join('')).join('') +
    '<path d="M7 38H17L15 44H9ZM31 38H41L39 44H33Z" fill="S"/>',
  hoverpack: '<path d="M17 9L2 17L4 33L11 28L13 33L18 25ZM31 9L46 17L44 33L37 28L35 33L30 25Z" fill="B"/><path d="M15.500 13L5 19L6 27ZM32.500 13L43 19L42 27Z" fill="S"/><path d="M18 5H30L32 10V29L29 33H19L16 29V10Z" fill="S"/>' +
    '<rect x="21.500" y="9" width="5" height="15" rx="1.500" fill="H"/><circle cx="14" cy="35" r="4.200" fill="B"/><circle cx="34" cy="35" r="4.200" fill="B"/><path d="M11.500 38H16.500L14 47ZM31.500 38H36.500L34 47Z" fill="H"/><circle cx="14" cy="35" r="1.800" fill="W"/><circle cx="34" cy="35" r="1.800" fill="W"/>',
});
Object.assign(LO_TRAIT, { cloakpack: ['Invisibility', '6 s charge', 'Recharges'], rackpack: ['Guided missiles', 'Heavy armour pen', '8 missiles'], hoverpack: ['Hover', '3 s fuel', 'Recharges on the ground'] });
Object.assign(SM_TRAIT_X, { cloakpack: ['Invisibility'], rackpack: ['Guided'], hoverpack: ['Mobility'] });
{ const d = SM_DEPTS.find(q => q.id === 'log'); if (d) d.strat.push('cloakpack', 'rackpack', 'hoverpack'); }

/* ---------- previews: the soldier from the side, the pack on his back (240 units high, h.w wide) ---------- */
function gpkSceneMan(g, K, x, y, s, a, pack) { const ga = g.globalAlpha; g.globalAlpha = ga * a; K.soldier(g, x, y, s, 0, 'rgba(170,215,255,.9)'); g.save(); g.translate(x, y); g.scale(s, s); pack(g); g.restore(); g.globalAlpha = ga; }
function gpkPoly(g, col, pts) { g.fillStyle = col; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fill(); }
const GPK_SIDE = { // about 1 unit = 1 unit of the scene soldier, his back at x = -5, shoulders at y = -34
  cloak: f => g => { for (let i = 0; i < 3; i++) gpkPoly(g, i & 1 ? '#565269' : '#3d3b4e', [[-5, -36 + i * 5], [-12 - i, -33 + i * 6], [-13 - i, -26 + i * 6], [-5, -30 + i * 6]]); gpkPoly(g, '#2a2936', [[-5, -35], [-9, -34], [-9.500, -19], [-5, -18]]); gpkPoly(g, `rgba(170,135,255,${0.4 + 0.6 * f})`, [[-7.200, -31], [-5.600, -27], [-7.200, -22], [-8.800, -27]]); },
  rack: n => g => { gpkPoly(g, '#3c4530', [[-5, -35], [-10.500, -34], [-10.500, -19], [-5, -18]]); gpkPoly(g, '#66744c', [[-13, -44], [1, -46], [2, -36], [-12, -34]]); gpkPoly(g, '#23262a', [[-9.500, -44.500], [-8, -44.700], [-7, -34.700], [-8.500, -34.500]]); gpkPoly(g, '#6f4230', [[-6, -42.500], [-1, -43.200], [-0.500, -38.500], [-5.500, -37.800]]);
    for (let i = 0; i < 2; i++) { g.fillStyle = '#101316'; g.beginPath(); g.ellipse(1.700, -43.300 + i * 4.600, 1.300, 2, -0.100, 0, TAU); g.fill(); if (i < n) { g.fillStyle = '#ff7a3a'; g.beginPath(); g.arc(2.300, -43.300 + i * 4.600, 1.200, 0, TAU); g.fill(); } } },
  wing: (up, T) => g => { gpkPoly(g, '#8d979b', [[-5, -36], [-9.500, -35], [-10, -21], [-5, -19]]); for (let i = 0; i < 3; i++) gpkPoly(g, i & 1 ? '#8b9599' : '#c2c8c8', [[-8, -35 + i * 1.500], [-13 - up * (8 - i * 2.500), -43 + i * 6 + (1 - up) * 10], [-12 - up * (7 - i * 2), -38 + i * 6 + (1 - up) * 10], [-8, -31 + i * 1.500]]);
    g.fillStyle = '#d5dada'; g.beginPath(); g.ellipse(-10.500, -23, 3.400, 1.900, 0, 0, TAU); g.fill(); g.fillStyle = '#56dcff'; g.beginPath(); g.ellipse(-10.500, -22.500, 2.200, 1, 0, 0, TAU); g.fill();
    if (up > 0.05) { const l = (15 + Math.sin(T * 41) * 2.500) * up, gr = g.createLinearGradient(0, -22, 0, -22 + l); gr.addColorStop(0, 'rgba(225,252,255,.95)'); gr.addColorStop(0.3, 'rgba(80,210,255,.7)'); gr.addColorStop(1, 'rgba(30,120,255,0)'); g.save(); g.globalCompositeOperation = 'lighter'; gpkPoly(g, gr, [[-12.700, -22], [-8.300, -22], [-10.500, -22 + l]]); g.restore(); } },
};
{ const K = MENU_ART.sceneKit, GY = K.GY, cl = K.cl, sm = K.sm, shade = (g, x, r, a) => { g.save(); g.translate(x, GY + 1); g.scale(1, 0.18); K.spr(g, sprDark(K), 0, 0, r, a); g.restore(); };
  function sprDark(k) { return k.sprGlow('0,0,0'); }
  MENU_ART.scene('cloakpack', { pal: 'night', P: 7, hero: 0.35 }, (g, h, t, u, T) => {
    const w = h.w, x = w * 0.42, s = 2.5, on = sm((T - 0.9) / 0.35) * (1 - sm((T - 5) / 0.12)), a = 1 - on * 0.86;
    for (let i = 0; i < 2; i++) { // two hunters run up, look around where he was and trot past him
      const st = i * 0.55, bx = T < 5 ? w + 60 - 46 * Math.max(0, T - st) * (w / 330) : w + 60 - 46 * (5 - st) * (w / 330), hit = i === 0 ? cl((T - 5.12) / 0.5) : 0; if (T >= 5 && i === 0 && hit > 0.9) continue;
      const g0 = g.globalAlpha; g.globalAlpha = g0 * (1 - hit); K.bug(g, bx - w * 0.04, GY + 4 + i * 5 + hit * 5, 1.5, T < 5 ? T * 9 + i : 40, T > 5 ? 1 : -1, '#17100b', T < 5 ? 'rgba(255,200,70,.95)' : 'rgba(255,90,50,.95)'); g.globalAlpha = g0; }
    shade(g, x, 30, 0.6 * a);
    gpkSceneMan(g, K, x, GY, s, a, GPK_SIDE.cloak(1 - cl((T - 0.9) / 4.1)));
    if (on > 0.02) { g.save(); g.globalCompositeOperation = 'lighter'; // the edge of the mirrored mantle
      for (let i = 0; i < 9; i++) { const q = (T * 0.55 + i / 9) % 1, yy = GY - q * 46 * s, ww = (7 + Math.sin(q * 9 + T * 3) * 3) * s; g.globalAlpha = on * 0.42 * Math.sin(q * Math.PI); g.strokeStyle = 'rgb(168,140,255)'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(x - ww, yy); g.quadraticCurveTo(x, yy + 4 * Math.sin(T * 5 + i), x + ww, yy - 2); g.stroke(); }
      K.spr(g, K.sprGlow('130,90,255'), x, GY - 24 * s, 62, 0.12 * on); g.restore(); }
    const fl = T - 0.9; if (fl > 0 && fl < 0.4) { g.save(); g.globalCompositeOperation = 'lighter'; K.spr(g, K.sprGlow('190,160,255'), x, GY - 24 * s, 90, 0.8 * (1 - fl / 0.4)); g.restore(); }
    for (let i = 0; i < 3; i++) { const q = T - 5 - i * 0.09; if (q > 0 && q < 0.08) K.streak(g, x + 24 * s, GY - 27 * s, x + 24 * s + 120, GY - 20 * s, '255,215,140', 1.6); }
  });
  MENU_ART.scene('rackpack', { pal: 'dusk', P: 6, hero: 0.36 }, (g, h, t, u, T) => {
    const w = h.w, x = w * 0.24, s = 2.4, X = [w * 0.86, w * 0.68], t0 = [1, 1.14], fl = 1.05;
    for (let i = 0; i < 2; i++) { const d = T - t0[i] - fl; if (d < 0.05) K.bug(g, X[i] + (i ? 0 : 8), GY + 4, i ? 1.35 : 2.2, T * 4 + i, -1, '#1b110a', 'rgba(255,140,60,.95)', !i); }
    shade(g, x, 32, 0.6); gpkSceneMan(g, K, x, GY, s, 1, GPK_SIDE.rack(T < 1 ? 2 : T < 1.14 ? 1 : T < 4.4 ? 0 : 2));
    const P = (i, k) => { const x0 = x + 2 * s, y0 = GY - 42 * s, x1 = X[i], y1 = GY - (i ? 14 : 24), xm = (x0 + x1) / 2 - 20, ym = -8 - i * 14, a = 1 - k; return [a * a * x0 + 2 * a * k * xm + k * k * x1, a * a * y0 + 2 * a * k * ym + k * k * y1]; };
    for (let i = 0; i < 2; i++) { const d = T - t0[i], on = d > 0 && d < fl;
      if (T > 0.35 && d < fl) { const q = sm((T - 0.35) / 0.25), r = (i ? 20 : 32) * (1.4 - 0.4 * q), y = GY - (i ? 14 : 24); g.strokeStyle = `rgba(255,170,80,${0.9 * q})`; g.lineWidth = 1.6; g.beginPath(); for (const e of [-1, 1]) { g.moveTo(X[i] + e * r, y - 7); g.lineTo(X[i] + e * (r + 6), y); g.lineTo(X[i] + e * r, y + 7); } g.stroke(); }
      if (d > 0 && d < fl + 1.2) for (let j = 0; j < 22; j++) { const k = j / 22, age = d - k * fl; if (age < 0) break; const [px, py] = P(i, k * k * 0.4 + k * 0.6); K.smokePuff(g, px, py - age * 5, 3 + age * 8, 0.42 * cl(1 - age / 1.5), '170,170,176'); }
      if (on) { const k = d / fl, f = q => q * q * 0.4 + q * 0.6, [px, py] = P(i, f(k)), [qx, qy] = P(i, f(Math.max(0, k - 0.03))), an = Math.atan2(py - qy, px - qx); g.save(); g.translate(px, py); g.rotate(an); gpkPoly(g, '#aeb4ae', [[-7, -2], [4, -2], [9, 0], [4, 2], [-7, 2]]); gpkPoly(g, '#d9562a', [[4, -2], [9, 0], [4, 2]]); gpkPoly(g, '#4c5550', [[-7, -4.5], [-3, -2], [-3, 2], [-7, 4.5]]); g.globalCompositeOperation = 'lighter'; K.spr(g, K.sprGlow('255,170,80'), -10, 0, 13, 0.95); g.restore(); }
      K.blast(g, X[i], GY + 1, d - fl, i ? 17 : 25, 11 + i); }
  });
  MENU_ART.scene('hoverpack', { pal: 'cold', P: 6, hero: 0.45 }, (g, h, t, u, T) => {
    const w = h.w, s = 2.1, up = sm((T - 0.5) / 0.6) * (1 - sm((T - 4.3) / 0.5)), x = w * (0.16 + 0.62 * sm((T - 0.7) / 3.8)), y = GY - up * 74 + Math.sin(T * 4) * 2 * up, gx0 = w * 0.3, gx1 = w * 0.68;
    g.fillStyle = '#04070b'; g.beginPath(); g.moveTo(gx0, GY - 1); g.lineTo(gx1, GY - 1); g.lineTo(gx1 - 16, 242); g.lineTo(gx0 + 12, 242); g.closePath(); g.fill(); // the gap he crosses
    g.strokeStyle = 'rgba(150,200,240,.5)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(gx0 - 26, GY - 1); g.lineTo(gx0, GY - 1); g.lineTo(gx0 + 12, 242); g.moveTo(gx1 + 26, GY - 1); g.lineTo(gx1, GY - 1); g.lineTo(gx1 - 16, 242); g.stroke();
    for (let i = 0; i < 2; i++) { const bx = Math.min(gx0 - 14 - i * 38, -70 + 52 * T - i * 40); K.bug(g, bx, GY + 3 + i * 3, 1.25, bx < gx0 - 15 - i * 38 ? T * 10 + i : T * 2, 1, '#150e0a', 'rgba(255,120,50,.95)'); }
    shade(g, x, 26 * (1 - up * 0.4), 0.55 * (1 - up * 0.5));
    if (up > 0.05) for (let i = 0; i < 6; i++) { const q = (T * 2 + i / 6) % 1, inG = x > gx0 && x < gx1; if (!inG) K.smokePuff(g, x - 22 + (i - 2.5) * 16 * q, GY - 3 - q * 8, 5 + q * 13, 0.4 * (1 - q) * up, '120,132,146'); }
    gpkSceneMan(g, K, x, y, s, 1, GPK_SIDE.wing(up, T));
    if (up > 0.05) { g.save(); g.globalCompositeOperation = 'lighter'; K.spr(g, K.sprGlow('70,200,255'), x - 10.5 * s, y - 16 * s, 34, 0.55 * up); g.restore(); }
    const q = (T * 7) % 1; if (T > 2 && T < 4 && q < 0.45) K.streak(g, x + 24 * s, y - 27 * s, x + 24 * s + 70, y - 25 * s, '255,215,140', 1.4);
  });
}

/* ---------- the soldier while cloaked or hovering, in both views ----------
   Cloaked: the whole figure fades to a trace, relighting and glow with it, and a second offset copy ripples over it.
   Hovering: his legs hang still (no walk cycle in the air), and in 2.5D the Wing's rings burn (07p-soldier25 only knows the jump pack). */
{ const player0 = drawPlayer, soldier0 = pl25Soldier, glow0 = paintGlowSoldier;
  drawPlayer = function (p) {
    const v = gpkVis(p); if (v > 0.99 || p.mech || p.car || p.emp || p.dropT > 0) return player0(p);
    const a = 0.17 + 0.83 * v, L = LIT25.on, n0 = PL25.gn;
    ctx.save(); ctx.globalAlpha = PL25.shade ? a * a : a; LIT25.on = false; const r = player0(p); ctx.restore();
    for (let j = n0; j < PL25.gn; j++) PL25.G[j].a *= a; // his lamps
    if (!PL25.shade) { // ripple: the figure once more, faint, additive and swaying
      const n1 = PL25.gn; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - v) * (0.1 + 0.05 * Math.sin(G.t * 9)); ctx.translate(Math.sin(G.t * 5.3) * 2.2, Math.sin(G.t * 7.1) * 1.4); if (V25.on) pl25Hook(soldier0, p); else player0(p); ctx.restore(); PL25.gn = n1; }
    LIT25.on = L; return r;
  };
  pl25Soldier = function (p) {
    const k = gpkHover(p); if (!k) return soldier0(p);
    const vx = p.vx, vy = p.vy, L = p.l25; p.vx = p.vy = 0; if (L) L.cape = Math.max(L.cape, 2.6 + Math.sin(G.t * 11) * 0.5);
    const back = !PL25.shade && Math.sin(p.ang) > 0.05; if (back) gpkJets(p, k); // rings on his back: behind him when he faces the camera
    const r = soldier0(p); p.vx = vx; p.vy = vy; if (!back && !PL25.shade && r) gpkJets(p, k); return r;
  };
  paintGlowSoldier = function (gg, p) { return gpkVis(p) < 0.5 ? true : glow0(gg, p); };
}
function gpkJets(p, k) {
  const N = PL25.meta['kit-pack-hoverpack']; if (!N || !N.nozzles) return;
  const a = pl25Yaw(p.ang, 32) / 32 * TAU, hot = k.held ? 1 : 0.45; pl25Begin(p.x, p.y, sol25Z(p)); ctx.globalCompositeOperation = 'lighter';
  N.nozzles.forEach((m, i) => { const q = pl25At(a, m), x = q.x, y = q.y, l = (i < 2 ? 27 : 16) * hot + Math.random() * 7, r = i < 2 ? 4.6 : 2.6, g = ctx.createLinearGradient(x, y, x, y + l);
    g.addColorStop(0, 'rgba(225,252,255,.95)'); g.addColorStop(0.3, 'rgba(80,210,255,.75)'); g.addColorStop(1, 'rgba(30,120,255,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - r, y); ctx.quadraticCurveTo(x - r, y + l * 0.5, x, y + l); ctx.quadraticCurveTo(x + r, y + l * 0.5, x + r, y); ctx.closePath(); ctx.fill(); });
  pl25End();
}
