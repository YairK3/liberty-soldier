'use strict';
/* Gear pack: support, the menu side (rules: 05g-support.js): icons, HUD silhouettes, side renders, preview scenes and the words on the Loadout and Ship terminals. */
Object.assign(ICON, { // HUD panel icons, 48x48; class h = cream highlight
  harpoon: '<path d="M2 25l17-10 5 8L7 33zM5 34l5-3 4 8-5 2z"/><path d="M24 16l11-6.5-2-5L46 3l-6 12-3.5-4L26 19z"/><path class="h" d="M34.5 9.5l-2-5L46 3l-6.5 12-2.6-3.7z"/><path class="h" fill-rule="evenodd" d="M31 23a10.500 10.500 0 1 1 0 21 10.500 10.500 0 0 1 0-21zm0 5a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11z"/><path d="M28 31h6v5h-6z"/>',
  disc: '<path fill-rule="evenodd" d="M27 5l4 4 5-2 1 5 6 1-2 5 4 4-4 4 2 5-6 1-1 5-5-2-4 4-4-4-5 2-1-5-6-1 2-5-4-4 4-4-2-5 6-1 1-5 5 2zm0 11.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11z"/><path class="h" d="M27 18.500a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7z"/><path class="h" d="M2 45l7-13 3 1.600L6.500 45zM10 45l6-8.500 2.600 1.800L14 45z"/>',
  cryo: '<path d="M4 24h20v9H4zM8 33h6l-2 9H6zM24 26h6v5h-6zM7 14h14a4 4 0 0 1 0 8H7a4 4 0 0 1 0-8z"/><path class="h" d="M37.500 12h3v33h-3z"/><path class="h" d="M24.500 21.600l1.500-2.600 27 15.600-1.500 2.600zM24.500 35l27-15.600 1.500 2.600-27 15.600z" transform="translate(4.500 3.600) scale(.9)"/><path class="h" d="M39 18.500l-5-4.500 2-2 3 3 3-3 2 2zM39 38.500l-5 4.500 2 2 3-3 3 3 2-2z"/>',
});
Object.assign(WSIL, { // 64x20
  harpoon: '<path d="M1 5h7v7H1zM8 6h16v7H8zM24 7h20v5H24zM44 8.500h8v2h-8zM52 5l11 4.500L52 14l2.500-4.500zM13 13h4l-1 6h-4zM24 13h16v3H24z"/><circle cx="21" cy="13" r="5.500"/>',
  disc: '<path d="M1 7h10v3H1zM1 5h3v9H1zM10 6h14v8H10zM14 14h4l-1 5h-4zM24 8h34v2.500H24zM12 1h12v1.500H12zM12 3.200h12v1.500H12z"/><path fill-rule="evenodd" d="M46 3.500l2.500 1.200L51 4l.5 2.500 2.500 1-1 2 1 2.500-2.500.8L51 15l-2.500-.7L46 15.500l-2.500-1.200L41 15l-.5-2.200L38 12l1-2.500-1-2 2.500-1L41 4l2.500.7z"/>',
  cryo: '<path d="M1 6h8v2.500H1zM1 4h2.500v10H1zM9 5h15v7H9zM12 12h4l-1 7h-4zM24 7h22v3.500H24zM46 6h6v5.500h-6zM52 6.500L60 3v11.500L52 11z"/><rect x="19" y="12" width="22" height="6.500" rx="3.200"/>',
});
(() => {
  const A = MENU_ART, K = A.wpnKit, { rr, ch, pg, el, ln, pth, fl, slots, holes, bolt, txt, hz, shine, glow } = K, W = K.W, DK = '#07090c';
  /* ---------- terminal icons (tokens: B base, S shade, H highlight, K ink, W white) ---------- */
  const R = (x, y, w, h, f = 'B', r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"${r ? ` rx="${r}"` : ''} fill="${f}"/>`, P = (d, f = 'B') => `<path d="${d}" fill="${f}"/>`, C = (x, y, r, f = 'B') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
  const L = (d, f = 'H', w = 2) => `<path d="${d}" fill="none" stroke="K" stroke-width="${w + 2.4}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const tilt = (s, a = -30) => `<g transform="rotate(${a} 24 24) translate(24 24) scale(1.06) translate(-24 -24)">${s}</g>`;
  const saw = (cx, cy, r) => { let d = ''; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, q = (x, t) => (cx + Math.cos(t) * x).toFixed(1) + ' ' + (cy + Math.sin(t) * x).toFixed(1); d += (i ? 'L' : 'M') + q(r * 0.8, a) + 'L' + q(r, a + 0.12) + 'L' + q(r * 0.82, a + 0.36); } return d + 'Z'; };
  const flake = (x, y, r) => [0, 60, 120].map(d => { const a = d * Math.PI / 180, c = Math.cos(a) * r, s = Math.sin(a) * r; return `M${(x - c).toFixed(1)} ${(y - s).toFixed(1)}L${(x + c).toFixed(1)} ${(y + s).toFixed(1)}`; }).join('') + [0, 60, 120, 180, 240, 300].map(d => { const a = d * Math.PI / 180, q = (k, o) => (x + Math.cos(a + o) * r * k).toFixed(1) + ' ' + (y + Math.sin(a + o) * r * k).toFixed(1); return `M${q(0.92, 0.36)}L${q(0.58, 0)}L${q(0.92, -0.36)}`; }).join('');
  Object.assign(A.ICONS, {
    harpoon: L('M17 34C24 46 40 44 42 31C43 25 40 21 36.5 17', 'S', 1.8) + tilt(P('M2 20L7 19.500L7 29L2.500 29.500Z', 'S') + R(6, 19.500, 16, 9.500, 'B', 1.5) + R(22, 21.500, 10, 5.500) + R(32, 23, 6, 2.500, 'H') + P('M36 17.500L49 24.200L36 31L38.500 24.200Z', 'H') + P('M12 29L17 29L15 36L10 36Z', 'S') + R(22, 20, 2.500, 8.500, 'S')) + C(16.500, 33, 6.200, 'H') + C(16.500, 33, 2.300, 'S'),
    disc: L('M3 44L14 33M10 45.500L18 37.500', 'S', 2.2) + P(saw(27.500, 21, 19), 'B') + C(27.500, 21, 11.500, 'S') + P('M27.500 9.500A11.500 11.500 0 0 1 39 21L35 21A7.500 7.500 0 0 0 27.500 13.500Z', 'H') + C(27.500, 21, 5, 'H') + C(27.500, 21, 2.200, 'K'),
    cryo: tilt(P('M2 20L6 19.500L6 28.500L2.500 29Z', 'S') + R(5, 19.500, 17, 7.500, 'B', 1) + R(9, 27, 18, 8, 'H', 4) + R(16, 27, 2.400, 8, 'S') + R(22, 21, 8, 4.500, 'S') + P('M30 20.500L37 17L37 30L30 26.500Z')) + L(flake(38, 12, 8.500), 'H', 1.7) + C(29.500, 6, 1.4, 'H') + C(45, 25, 1.6, 'H'),
  });
  /* ---------- side renders ---------- */
  W.harpoon = { box: [0, 2, 312, 92], parts: [
    [ch(2, 26, 40, 24, 5), 'ol'], [rr(0, 24, 9, 34, 3), 'gr'], [ch(38, 22, 96, 34, 6), 'ol'], [ch(56, 14, 46, 9, 2), 'bk'],
    [rr(132, 26, 108, 22, 4), 'gm'], [rr(134, 52, 88, 17, 8), 'rd'], [rr(144, 23, 10, 28, 2) + rr(186, 23, 10, 28, 2), 'bk'], [rr(234, 21, 14, 32, 3), 'yl'],
    [rr(246, 34, 28, 6, 1), 'st'], [pg(270, 24, 311, 37, 270, 50, 279, 37), 'st'],
    [pg(58, 56, 74, 56, 69, 90, 55, 90, 52, 84), 'gr'], [el(104, 60, 28, 28), 'bk'], [el(104, 60, 21, 21), 'og'], [el(104, 60, 9, 9), 'gm'],
  ], det: () => [19, 16.500, 14, 11.500].map(r => `<circle cx="104" cy="60" r="${r}" fill="none" stroke="#5a230a" stroke-width=".9" stroke-opacity=".8"/>`).join('') + [0, 72, 144, 216, 288].map(a => bolt(104 + Math.cos(a / 57.3) * 24.500, 60 + Math.sin(a / 57.3) * 24.500, 1.6)).join('') +
    pth('M124 44C140 16 190 12 246 33', '#3a1a08', 3.6, 0.9) + pth('M124 44C140 16 190 12 246 33', '#e08a3a', 1.8, 1) + pth('M104 60L112 72', '#c9d2db', 3) + `<circle cx="112" cy="72" r="3.4" fill="#16191d"/>` +
    ln(276, 37, 306, 37, '#fff', 0.9, 0.8) + ln(274, 27, 300, 35.500, '#fff', 0.8, 0.7) + fl(rr(148, 52, 5, 17), '#f5b82e', 0.9) + fl(rr(206, 52, 5, 17), '#f5b82e', 0.9) + txt(179, 63, 'N2 300', 6, '#ffe6d8', 0.8, 'middle') +
    txt(44, 34, 'TL-3  TETHER', 6.5, '#eef2d8', 0.6) + slots(206, 32, 3, 8, 4, 9) + bolt(44, 50) + bolt(128, 28) + bolt(15, 32) + shine(40, 22.8, 132, 0.5) + shine(134, 26.8, 232, 0.45) + shine(142, 53.200, 216, 0.4) };
  const teeth = (cx, cy, r) => { const p = []; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; for (const [k, o] of [[0.86, 0], [1, 0.1], [0.87, 0.28]]) p.push(+(cx + Math.cos(a + o) * r * k).toFixed(1), +(cy + Math.sin(a + o) * r * k * 0.36).toFixed(1)); } return pg(...p); };
  W.disc = { box: [0, 0, 300, 94], parts: [
    [rr(4, 38, 46, 6, 2) + rr(4, 52, 46, 6, 2), 'gm'], [rr(0, 30, 10, 36, 3), 'gr'], [ch(46, 32, 92, 32, 5), 'gm'], [ch(54, 40, 40, 10, 2), 'yl'],
    [rr(82, 6, 60, 5, 1.5) + rr(82, 14, 60, 5, 1.5) + rr(82, 22, 60, 5, 1.5), 'st'], [rr(94, 1, 36, 7, 2), 'yl'], [rr(76, 27, 72, 6, 2), 'bk'], [rr(80, 4, 4, 26, 1) + rr(140, 4, 4, 26, 1), 'bk'],
    [ch(136, 38, 28, 24, 4), 'bk'], [teeth(228, 44, 50), 'st'], [el(228, 43, 24, 8), 'bk'], [rr(158, 50, 130, 12, 3), 'gm'], [ch(280, 42, 16, 24, 3), 'yl'],
    [pg(66, 64, 82, 64, 77, 92, 63, 92, 60, 86), 'gr'], [ch(150, 62, 26, 16, 3), 'gr'],
  ], det: () => `<ellipse cx="228" cy="42" rx="12" ry="4" fill="#ffba4a"/><ellipse cx="228" cy="41.500" rx="7" ry="2.200" fill="#fff4cc"/>` + pth('M184 38C200 30 256 30 272 38', '#ffffff', 1, 0.7) + fl(rr(166, 54, 108, 2.500, 1), '#e66f2c', 0.95) + fl(rr(166, 54, 108, 2.500, 1), '#ffd27a', 0.35) +
    hz(100, 40, 30, 10) + txt(58, 60, 'RD-7  SKIPJACK', 6, '#c8d0d8', 0.6) + [174, 200, 226, 252].map(x => bolt(x, 59.500, 1.4)).join('') + bolt(50, 36) + bolt(132, 58) + bolt(142, 44) + shine(48, 32.800, 136, 0.5) + shine(160, 50.800, 278, 0.45) + shine(84, 6.600, 140, 0.8) + shine(84, 14.600, 140, 0.8) + shine(84, 22.600, 140, 0.8) };
  W.cryo = { box: [0, 4, 308, 88], parts: [
    [rr(6, 28, 44, 6, 2) + pg(6, 52, 48, 44, 48, 50, 6, 58), 'gm'], [rr(0, 24, 9, 38, 3), 'gr'], [ch(44, 22, 82, 30, 5), 'wt'], [ch(56, 26, 40, 11, 2), 'bl'],
    [rr(124, 30, 116, 12, 2), 'gm'], [rr(134, 25, 7, 22, 2) + rr(154, 25, 7, 22, 2) + rr(174, 25, 7, 22, 2), 'bl'], [rr(144, 25, 7, 22, 2) + rr(164, 25, 7, 22, 2) + rr(184, 25, 7, 22, 2), 'cu'],
    [rr(84, 50, 122, 32, 16), 'wt'], [rr(98, 47, 9, 38, 2) + rr(180, 47, 9, 38, 2), 'bk'], [rr(124, 50, 34, 32), 'bl'], [rr(204, 60, 14, 11, 2), 'cu'],
    [rr(238, 25, 12, 22, 2), 'bk'], [pg(250, 29, 290, 14, 290, 58, 250, 43), 'wt'], [rr(288, 11, 9, 50, 3), 'bl'], [pg(60, 52, 75, 52, 70, 88, 56, 88, 53, 82), 'gr'],
  ], det: () => pth('M218 65C232 66 236 58 236 46', '#3a240b', 5, 0.9) + pth('M218 65C232 66 236 58 236 46', '#dca35a', 2.6) + txt(141, 71, '-196', 9, '#eaf8ff', 0.95, 'middle') + txt(60, 34.500, 'CS-2', 7, '#eaf8ff', 0.9) + txt(100, 46, 'HOARFROST', 5, '#2a3038', 0.7) +
    fl('M200 26C206 20 214 24 220 21C228 19 234 24 240 23V30H198Z', '#eefaff', 0.95) + fl('M190 50C196 45 204 49 208 55L206 62C200 60 194 56 190 57Z', '#eefaff', 0.9) + fl(pg(204, 42, 209, 42, 206.500, 56) + pg(214, 42, 218, 42, 216, 51) + pg(226, 42, 230, 42, 228, 54), '#d6f1fb', 0.9) +
    `<rect x="292" y="15" width="4" height="42" rx="2" fill="#bff0ff" fill-opacity=".9"/>` + glow(298, 36, 4, '#8ae8ff') + fl(pg(254, 30, 286, 18, 286, 24, 254, 33), '#fff', 0.55) + shine(46, 22.800, 124, 0.8) + shine(126, 30.800, 236, 0.5) + shine(98, 51, 196, 0.8) + bolt(50, 46) + bolt(120, 28) };

  /* ---------- previews: the pod with the weapon as for every support weapon, then the weapon at work ---------- */
  const S = A.sceneKit, { SC, GY, spr, sprGlow, rng, cl, sm, bug, soldier, blast, streak, smokePuff } = S, POD = 6.4, ACT = 5.2, TAU2 = Math.PI * 2;
  function scene(id, pal, hero, act) {
    A.scene(id, { pal, P: POD + ACT, hero: (POD + hero) / (POD + ACT) }, (g, h, t, u, T) => {
      if (T < POD) { const sc = h.sc; h.sc = Object.assign({}, sc, { P: POD }); try { SC.pod(g, h, T, T / POD); } finally { h.sc = sc; } return; }
      const q = T - POD; g.save(); g.globalAlpha = cl(q / 0.35) * cl((ACT - q) / 0.35); act(g, h, q, h.w); g.restore();
    });
  }
  const DARK = '#120c08';
  const shade = (g, x, r, a) => { g.save(); g.translate(x, GY + 1); g.scale(1, 0.16); g.fillStyle = `rgba(0,0,0,${a})`; g.beginPath(); g.arc(0, 0, r, 0, TAU2); g.fill(); g.restore(); };
  const boulder = (g, x, s) => { g.fillStyle = '#1c232c'; g.beginPath(); g.moveTo(x - 34 * s, GY + 4); g.lineTo(x - 29 * s, GY - 26 * s); g.lineTo(x - 12 * s, GY - 47 * s); g.lineTo(x + 13 * s, GY - 43 * s); g.lineTo(x + 31 * s, GY - 18 * s); g.lineTo(x + 36 * s, GY + 4); g.fill(); g.fillStyle = '#3c4a5a'; g.beginPath(); g.moveTo(x - 29 * s, GY - 26 * s); g.lineTo(x - 12 * s, GY - 47 * s); g.lineTo(x + 13 * s, GY - 43 * s); g.lineTo(x - 3 * s, GY - 30 * s); g.fill(); g.fillStyle = '#29333f'; g.beginPath(); g.moveTo(x - 3 * s, GY - 30 * s); g.lineTo(x + 13 * s, GY - 43 * s); g.lineTo(x + 31 * s, GY - 18 * s); g.lineTo(x + 6 * s, GY - 8 * s); g.fill(); };
  const cable = (g, x0, y0, x1, y1, sag) => { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2 + sag; for (const [c, w] of [['#1a0d05', 3.4], ['#d9822f', 1.8], ['#ffd09a', 0.6]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke(); } };
  const dart = (g, x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#9aa6b2'; g.fillRect(-18, -1.2, 22, 2.4); g.fillStyle = '#f5b82e'; g.fillRect(-12, -1.8, 4, 3.6); g.fillStyle = '#e4ebf1'; g.beginPath(); g.moveTo(12, 0); g.lineTo(0, -5); g.lineTo(3, 0); g.lineTo(0, 5); g.fill(); g.restore(); };
  const flash = (g, x, y, a, k) => { if (a < 0 || a > 0.12) return; g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('255,200,120'), x, y, 26 * k, 1 - a / 0.12); g.restore(); };
  scene('harpoon', 'dusk', 1.7, (g, h, q, w) => { // a small one is winched in and shot down, then he pulls himself up to a rock
    const x0 = w * 0.2, rx = w * 0.84, bx0 = w * 0.6, my = GY - 48, t1 = 0.7, hit = 0.95, home = 2.1, t2 = 3.05, stick = 3.4;
    const go = sm((q - stick - 0.15) / 1.1), sx = x0 + (rx - 74 - x0) * go, mx = sx + 34; boulder(g, rx, 1.15);
    const bx = q < hit ? bx0 - 26 * (q - hit) : bx0 + (x0 + 66 - bx0) * sm((q - hit) / (home - hit)), lying = q > hit;
    if (q < 3) { shade(g, bx, 22, 0.45); if (q > hit && q < home) for (let i = 0; i < 6; i++) { const k = (q * 2.6 + i / 6) % 1; smokePuff(g, bx + 18 + k * 40, GY - 4 - k * 12, 4 + k * 12, 0.4 * (1 - k), '150,132,112'); } g.save(); g.globalAlpha *= cl((3 - q) / 0.4); g.translate(bx, GY - (lying ? 6 : 0)); if (lying) g.rotate(-0.22 + 0.1 * Math.sin(q * 26) * (q < home ? 1 : 0)); bug(g, 0, lying ? 5 : 0, 1.7, q * 9, -1, DARK); g.restore(); }
    shade(g, sx, 24, 0.5); soldier(g, sx, GY - 4 * Math.sin(go * Math.PI), 1.75, 0);
    if (q > t1 && q < home) { const f = cl((q - t1) / (hit - t1)), tx = q < hit ? mx + (bx - 14 - mx) * f : bx - 12, ty = my + (GY - 20 - my) * (q < hit ? f : 1); cable(g, mx, my, tx - 14, ty, q < hit ? 10 : 2 + Math.sin(q * 80)); dart(g, tx, ty, Math.atan2(ty - my, tx - mx)); }
    if (q > t2 && q < ACT - 0.35) { const f = cl((q - t2) / (stick - t2)), hx = rx - 34, hy = GY - 46, tx = mx + (hx - mx) * f, ty = my + (hy - my) * f; cable(g, mx, my, tx - 14, ty, (1 - go) * (q < stick ? 10 : 3)); dart(g, tx, ty, -0.04); if (q > stick && q < stick + 0.4) for (let i = 0; i < 5; i++) smokePuff(g, hx - 4 - i * 4, hy - (q - stick) * (20 + i * 12), 4 + (q - stick) * 20, 0.4 * (1 - (q - stick) / 0.4), '150,150,155'); }
    if (go > 0 && go < 1) for (let i = 0; i < 6; i++) { const k = (q * 3 + i / 6) % 1; smokePuff(g, sx - 14 - k * 46, GY - 3 - k * 10, 4 + k * 12, 0.4 * (1 - k), '150,132,112'); }
    flash(g, mx, my, q - t1, 1); flash(g, mx, my, q - t2, 1);
  });
  scene('disc', 'amber', 1.55, (g, h, q, w) => { // out through two of them, off a boulder, back into his hand
    const x0 = w * 0.17, rx = w * 0.88, my = GY - 47, mx = x0 + 34, t1 = 0.7, V = (rx - 34 - mx) / 0.75, t2 = t1 + 0.75, t3 = t2 + 1.1; boulder(g, rx, 1.25);
    const X = q < t2 ? mx + V * (q - t1) : rx - 34 + (mx - rx + 34) * cl((q - t2) / (t3 - t2)), Y = q < t2 ? my + 14 * cl((q - t1) / 0.75) : my + 14 - 46 * Math.sin(cl((q - t2) / (t3 - t2)) * Math.PI) - 14 * cl((q - t2) / (t3 - t2));
    for (const [f, s, sd] of [[0.44, 1.7, 0], [0.62, 1.9, 2]]) { const bx = w * f - Math.min(q, 1.2) * 16, dt = t1 + (w * f - 16 - mx) / V, a = q - dt; if (a < 0) { shade(g, bx, 22, 0.45); bug(g, bx, GY, s, q * 9 + sd, -1, DARK); continue; } if (a > 1.6) continue; // cut in two
      g.save(); g.globalAlpha *= cl((1.6 - a) / 0.5); for (const k of [-1, 1]) { g.save(); const X2 = w * f - 16, fall = Math.min(1, a / 0.3); g.translate(X2 + k * 10 * Math.min(1, a * 3), GY + (k > 0 ? 3 : 1) * fall); g.rotate(k * 0.22 * fall); g.beginPath(); g.rect(k > 0 ? -60 : -60, k > 0 ? -16 * s * 0.75 : -90, 120, k > 0 ? 40 : 90 - 16 * s * 0.75); g.clip(); bug(g, 0, 0, s, dt * 9 + sd, -1, DARK); g.restore(); } g.restore();
      const r = rng(sd + 5); if (a < 0.7) for (let i = 0; i < 12; i++) { const v = 40 + r() * 120, an = -0.3 - r() * 1.6; g.fillStyle = i % 3 ? '#b86a14' : '#f2b640'; g.globalAlpha = (1 - a / 0.7) * 0.9; g.fillRect(w * f - 16 + Math.cos(an) * v * a, GY - 22 + Math.sin(an) * v * a + 200 * a * a, 2.6, 2.6); } g.globalAlpha = 1; }
    shade(g, x0, 24, 0.5); soldier(g, x0, GY, 1.75, 0); flash(g, mx, my, q - t1, 1);
    if (q > t1 && q < t3) { const back = q > t2; g.save(); g.globalCompositeOperation = 'lighter'; for (let i = 1; i < 9; i++) { const p = q - i * 0.016; if (p < t1 || (back && p < t2)) break; const px = p < t2 ? mx + V * (p - t1) : rx - 34 + (mx - rx + 34) * cl((p - t2) / (t3 - t2)), c = cl((p - t2) / (t3 - t2)), py = p < t2 ? my + 14 * cl((p - t1) / 0.75) : my + 14 - 46 * Math.sin(c * Math.PI) - 14 * c; spr(g, sprGlow('255,170,70'), px, py, 12 - i, 0.3 * (1 - i / 9)); } g.restore();
      g.save(); g.translate(X, Y); g.scale(1, 0.42); g.rotate(q * 26); g.fillStyle = '#c3ccd4'; g.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU2; g.lineTo(Math.cos(a) * 13, Math.sin(a) * 13); g.lineTo(Math.cos(a + 0.12) * 16.5, Math.sin(a + 0.12) * 16.5); } g.fill(); g.fillStyle = '#20262c'; g.beginPath(); g.arc(0, 0, 6.5, 0, TAU2); g.fill(); g.fillStyle = '#ffb547'; g.beginPath(); g.arc(0, 0, 3, 0, TAU2); g.fill(); g.restore(); }
    const b = q - t2; if (b > 0 && b < 0.4) { const r = rng(9); g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('255,200,120'), rx - 34, my + 14, 34, 1 - b / 0.4); g.restore(); for (let i = 0; i < 10; i++) { const a = Math.PI + (r() - 0.5) * 2, v = 90 + r() * 150; streak(g, rx - 34 + Math.cos(a) * v * b * 0.7, my + 14 + Math.sin(a) * v * b * 0.7, rx - 34 + Math.cos(a) * v * b, my + 14 + Math.sin(a) * v * b + 90 * b * b, '255,190,100', 1); } }
    const c = q - t3; if (c > 0 && c < 0.35) { g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('140,255,150'), mx, my, 30, 0.8 * (1 - c / 0.35)); g.restore(); }
  });
  const crystals = (g, x, s, k, seed) => { const r = rng(seed); for (let i = 0; i < 9; i++) { const f = (i + 0.5) / 9 - 0.5, X = x + f * 50 * s, H = (20 + r() * 20) * (1.25 - Math.abs(f) * 1.5) * s * sm(k * 1.6 - Math.abs(f)), W2 = (4.5 + r() * 3) * s, ln2 = f * 12 * s; if (H < 2) continue; const gr = g.createLinearGradient(X - W2, 0, X + W2, 0); gr.addColorStop(0, 'rgba(96,160,200,.72)'); gr.addColorStop(0.46, 'rgba(160,216,242,.74)'); gr.addColorStop(0.54, 'rgba(236,250,255,.82)'); gr.addColorStop(1, 'rgba(170,216,240,.7)'); g.fillStyle = gr; g.beginPath(); g.moveTo(X - W2, GY + 3); g.lineTo(X - W2 * 0.8 + ln2, GY - H * 0.8); g.lineTo(X + ln2 * 1.2, GY - H); g.lineTo(X + W2 * 0.8 + ln2, GY - H * 0.72); g.lineTo(X + W2, GY + 3); g.fill(); } };
  scene('cryo', 'cold', 2.45, (g, h, q, w) => { // three of them freeze in the spray, a punch breaks the first and its shards the next
    const x0 = w * 0.2, my = GY - 47, on = cl((q - 0.6) / 0.15) * cl((2.5 - q) / 0.2), step = sm((q - 2.9) / 0.45), sx = x0 + (w * 0.44 - 52 - x0) * step, mx = sx + 34, crack = 3.45;
    g.save(); g.globalAlpha *= sm((q - 0.9) / 1.2) * 0.8; g.translate(w * 0.6, GY + 7); g.scale(1, 0.13); const gi = g.createRadialGradient(0, 0, 8, 0, 0, w * 0.24); gi.addColorStop(0, 'rgba(205,238,252,.95)'); gi.addColorStop(0.8, 'rgba(130,190,222,.6)'); gi.addColorStop(1, 'rgba(130,190,222,0)'); g.fillStyle = gi; g.beginPath(); g.arc(0, 0, w * 0.24, 0, TAU2); g.fill(); g.restore();
    [[0.44, 1.75, 1.15, 0], [0.58, 1.9, 1.5, 0.12], [0.73, 1.6, 1.9, 9]].forEach(([f, s, fz, d], i) => { const m = Math.min(q, fz), sl = m > 0.8 ? 0.8 + (m - 0.8) * 0.35 : m, x = w * f + (1 - sl / 1) * 22 - (fz > 1 ? 0 : 0), a = q - crack - d; if (a < 0) { shade(g, x, 22, 0.45); bug(g, x, GY, s, sl * 9 + i * 2, -1, q > fz ? '#23323c' : DARK); crystals(g, x, s * 0.72, cl((q - fz + 0.35) / 0.45), 3 + i); return; }
      const r = rng(31 + i); if (a < 1.3) { for (let j = 0; j < 26; j++) { const an = -Math.PI * r(), v = 60 + r() * 190, X = x + Math.cos(an) * v * a, Y = Math.min(GY + 4, GY - 16 + Math.sin(an) * v * a + 260 * a * a), z = 2 + r() * 5; g.save(); g.globalAlpha *= cl((1.3 - a) / 0.5); g.translate(X, Y); g.rotate(r() * 6 + a * 9 * (r() - 0.5)); g.fillStyle = j % 3 ? '#a9dcf3' : '#f0fbff'; g.beginPath(); g.moveTo(z * 1.4, 0); g.lineTo(-z * 0.7, z * 0.7); g.lineTo(-z * 0.8, -z * 0.6); g.fill(); g.restore(); } if (a < 0.3) { g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('170,225,255'), x, GY - 20, 54, 1 - a / 0.3); g.restore(); } for (let j = 0; j < 4; j++) smokePuff(g, x + (j - 1.5) * 18 * (0.5 + a), GY - 14 - a * 16, 9 + a * 24, 0.35 * cl(1 - a / 1.1), '205,230,244'); } });
    shade(g, sx, 24, 0.5); soldier(g, sx + (q > 3.35 && q < 3.6 ? 7 * Math.sin((q - 3.35) / 0.25 * Math.PI) : 0), GY, 1.75, 0);
    if (q > 0.6 && q < 3.2) for (let i = 0; i < 46; i++) { const born = 0.6 + i * 0.042, a = q - born; if (born > 2.4 || a < 0 || a > 0.75) continue; const r = rng(i + 3), k = a / 0.75, v = w * (0.62 + r() * 0.25), x = mx + v * a * (1 - 0.18 * k), y = my + (r() - 0.35) * 46 * k + 16 * k; smokePuff(g, x, y, 4 + k * 22, 0.42 * (1 - k) * cl(a / 0.04), '205,232,247'); if (i % 2) { g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('190,235,255'), x + 10, y + (r() - 0.5) * 20 * k, 2.6, 0.9 * (1 - k)); g.restore(); } }
    if (on > 0) { g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow('150,220,255'), mx, my, 20, 0.7 * on); g.restore(); }
  });
})();
/* ---------- words ---------- */
Object.assign(LO_TRAIT, { harpoon: ['Pulls enemies in', 'Holds heavies', 'Grapple'], disc: ['Ricochets', 'Returns', 'Can cut you'], cryo: ['Freezes', 'Brittle armour', 'Puts out fires'] });
Object.assign(SM_TRAIT_X, { harpoon: ['Cable', 'Grapple'], disc: ['Ricochets', 'Pierces'], cryo: ['Freezes', 'Brittle armour'] });
{ const eng = SM_DEPTS.find(d => d.id === 'eng'); if (eng) eng.strat.push('harpoon', 'disc', 'cryo'); }
Object.assign(KIT_ROLE, {
  harpoon: 'Control and movement, little damage. Bring a rifle that finishes what it drags in.',
  disc: 'Clears groups between rocks. In the open it only passes twice, and you must face it to get it back.',
  cryo: 'Stops a crowd and softens heavies. Something else has to break the ice.',
});
