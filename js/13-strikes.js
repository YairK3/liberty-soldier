'use strict';
/* Gear pack: strikes (menu entries, icons, renders, previews). See docs/gear-kit.md. */
pl25Shadows('gsPlane25'); // the circling plane lays its shadow with the other machines (2.5D)

/* ---- icons ---- */
Object.assign(ICON, {
  singular: '<path fill-rule="evenodd" d="M24 13a11 11 0 1 1 0 22 11 11 0 0 1 0-22zm0 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12z"/><path class="h" d="M24 20a4 4 0 1 1 0 8 4 4 0 0 1 0-8z"/><path d="M4 4l10 4-2.5 2.5 4 4-3 3-4-4L6 16zM44 4l-4 12-2.5-2.5-4 4-3-3 4-4L32 8zM4 44l4-12 2.5 2.5 4-4 3 3-4 4L16 40zM44 44l-12-4 2.5-2.5-4-4 3-3 4 4L42 32z"/>',
  burrower: '<path d="M17 1h14v17l-7 11-7-11z"/><path class="h" d="M17 6h14v3.5H17zM20 14l4 10 4-10z"/><path d="M12 0l5 4v7l-5-3zM36 0l-5 4v7l5-3z"/><path class="h" d="M2 25h13l3 4H2zM46 25H33l-3 4h16z"/><path d="M24 31l3.5 5 6-2.5-2 6L37 44h-7l-6 4-6-4h-7l5.500-4.500-2-6 6 2.500z"/>',
  gunship: '<path d="M43 9l-9 1-8-8h-5l4 10-13 2-4-5H4l2 9-2 4 9 1 12-2-2 8h4l9-10 9-3z"/><path class="h" d="M35 13l7-2-4 4z"/><path class="h" d="M21 25l3 1-3 7-3-1zM16 35l3 1-3 7-3-1zM29 27l3 1-2 5-3-1zM26 36l3 1-2 5-3-1z"/>',
  mirror: '<path d="M14 0h7l8 29h-7z"/><path class="h" d="M16.500 0h2l8 29h-2z"/><path fill-rule="evenodd" d="M25 25a8 6 0 1 1 0 12 8 6 0 0 1 0-12zm0 3.500a4 2.500 0 1 0 0 5 4 2.500 0 0 0 0-5z"/><path d="M2 42c6-6 9 4 15-2l3 3c-6 7-10-2-15 3z"/><path class="h" d="M34 32h7v-5l7 7.500-7 7.500v-5h-7z"/>',
});
if (window.MENU_ART && MENU_ART.ICONS) (() => {
  const s = (d, f = 'B') => `<path d="${d}" fill="${f}"/>`, l = (d, f = 'H', w = 2.2) => `<path d="${d}" fill="none" stroke="K" stroke-width="${w + 2.4}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${f}" stroke-width="${w}" stroke-linecap="round"/>`, c = (x, y, r, f = 'B') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
  Object.assign(MENU_ART.ICONS, {
    singular: l('M24 5A19 19 0 0 1 41 16M43 24A19 19 0 0 1 32 41M24 43A19 19 0 0 1 7 32M5 24A19 19 0 0 1 16 7', 'S', 2.6) + c(24, 24, 11.5) + c(24, 24, 7.4, 'K') + c(24, 24, 4.4, 'W') +
      s('M3 3L14 6.500L11.500 9L15.500 13L13 15.500L9 11.500L6.500 14ZM45 3L41.500 14L39 11.500L35 15.500L32.500 13L36.500 9L34 6.500ZM3 45L6.500 34L9 36.500L13 32.500L15.500 35L11.500 39L14 41.500ZM45 45L34 41.500L36.500 39L32.500 35L35 32.500L39 36.500L41.500 34Z', 'H'),
    burrower: s('M2 24H14L18 29V46H2Z', 'S') + s('M46 24H34L30 29V46H46Z', 'S') + s('M18 1H30V20L24 32L18 20Z') + s('M18 4L12.500 0V8L18 11.500ZM30 4L35.500 0V8L30 11.500Z', 'S') + s('M18 8H30V11.500H18Z', 'H') + s('M20.500 20H27.500L24 29Z', 'H') +
      s('M24 32L26.600 37L31.500 34.500L30 39.500L35 41L30 43.500V47H18V43.500L13 41L18 39.500L16.500 34.500L21.400 37Z', 'H') + c(24, 42, 3, 'W'),
    gunship: s('M45 10L35 10L25 2H20L25 11L13 13L8 8H4L6 16L3 20L13 22L25 19L24 28H28L36 17L45 14Z') + s('M36 11.500L43 12L36 14.500Z', 'H') + s('M7 16L26 13L27 15.500L7 18.500Z', 'S') + s('M19 20H25L24 24.500H20Z', 'S') +
      l('M20 28L17 34M26 30L23.500 36M32 26L30 31', 'H', 2.2) + `<ellipse cx="19" cy="42" rx="15" ry="4.200" fill="none" stroke="K" stroke-width="5"/><ellipse cx="19" cy="42" rx="15" ry="4.200" fill="none" stroke="B" stroke-width="2.600"/>` + c(19, 42, 2, 'W'),
    mirror: s('M10 0H20L31 31H21Z') + s('M13.500 0H16.500L27.500 31H24.500Z', 'W') + l('M4 43C9 35 13 47 18 40C20 37 22 36 25 34', 'S', 3.4) + c(26, 32.500, 7) + c(26, 32.500, 3.4, 'W') + s('M35 28H40V23L47.500 31L40 39V34H35Z', 'H'),
  });
})();

/* ---- words in the menus ---- */
Object.assign(LO_TRAIT, { singular: ['Pulls enemies in', 'Explosive', 'Danger close'], burrower: ['Anti-tank', 'Seals whole nests', 'Small area'], gunship: ['Automated', 'Picks off threats'], mirror: ['You steer it', 'Ignores armour', 'Danger close'] });
Object.assign(SM_TRAIT_X, { singular: ['Explosive', 'Pulls enemies in'], burrower: ['Explosive', 'Seals whole nests'], gunship: ['Automated', 'Picks off threats'], mirror: ['You steer it', 'Ignores armour'] });
SM_DEPTS.find(d => d.id === 'orb').strat.push('singular', 'mirror');
SM_DEPTS.find(d => d.id === 'hgr').strat.push('burrower', 'gunship');

/* ---- preview scenes (a 240-high stage, ground line at K.GY) ---- */
if (window.MENU_ART && MENU_ART.sceneKit) (() => {
  const K = MENU_ART.sceneKit, { cl, sm, rng, GY } = K, TAU = Math.PI * 2, vis = (T, P) => cl(T / 0.3) * cl((P - T) / 0.6), depth = z => GY + 6 + z * 44, size = z => 0.75 + z * 0.65;
  const glow = (g, x, y, rx, ry, rgb, a) => { if (a <= 0.004) return; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.min(1, a); g.drawImage(K.sprGlow(rgb), x - rx, y - ry, rx * 2, ry * 2); g.restore(); };
  const herd = (n, seed, w, a, b) => { const r = rng(seed), L = []; for (let i = 0; i < n; i++) L.push({ i, x: w * (a + (b - a) * (i + r() * 0.7) / n), z: r(), k: r(), big: i === (n >> 1) }); return L.sort((p, q) => p.z - q.z); };
  const bugs = (g, L, a, at) => { for (const b of L) { const s = at(b); if (!s || s.a <= 0) continue; g.save(); g.globalAlpha = a * (s.a === undefined ? 1 : s.a); g.translate(s.x, s.y); if (s.r) g.rotate(s.r); K.bug(g, 0, 0, size(b.z) * (b.big ? 1.5 : 1) * (s.s || 1), s.ph || 0, s.d || -1, null, null, b.big); g.restore(); } };
  const pool = (g, x, y, r, a, col) => { g.save(); g.globalAlpha = a; g.fillStyle = col; g.beginPath(); g.ellipse(x, y, r, r * 0.22, 0, 0, TAU); g.fill(); g.restore(); };

  MENU_ART.scene('singular', { pal: 'night', P: 5.6, hero: 0.5 }, (g, h, t, u, T) => {
    const w = h.w, a = vis(T, 5.6), cx = w * 0.54, cy = depth(0.45), top = cy - 62, t0 = 0.7, t1 = 3.6, k = sm((T - t0) / 0.5) * (T < t1 ? 1 : 0), age = T - t1, L = herd(9, 5, w, 0.12, 1.02);
    pool(g, cx, cy, 150 * k, 0.45 * a, '#05060c'); glow(g, cx, cy, 170 * k, 40 * k, '120,110,255', 0.5 * a * k);
    if (k) { g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; const r = rng(9); for (let i = 0; i < 34; i++) { const f = (T * (0.5 + r() * 0.5) + r()) % 1, an = r() * TAU + f * 2.6, R = 190 * (1 - f) + 14, x = cx + Math.cos(an) * R, y = cy - 62 * f + Math.sin(an) * R * 0.24, an2 = an + 0.14; g.strokeStyle = `rgba(170,160,255,${0.6 * f * a * k})`; g.lineWidth = 1.3; g.beginPath(); g.moveTo(cx + Math.cos(an2) * R * 1.1, y + 3); g.lineTo(x, y); g.stroke(); } g.restore(); }
    const at = b => { const y0 = depth(b.z), q = cl((T - t0 - Math.abs(b.x - cx) / 900) / 2.3), e = q * q, tx = cx + (b.k - 0.5) * 54, x = b.x + (tx - b.x) * e, y = y0 + (cy - 4 + (b.z - 0.5) * 12 - y0) * e; if (age > 0) { const f = age, an = -Math.PI / 2 + (b.k - 0.5) * 2.6; return { x: x + Math.cos(an) * 330 * f, y: y + Math.sin(an) * 300 * f + 330 * f * f, r: f * 9 * (b.k - 0.5), a: cl(1 - f / 0.9), d: x < cx ? 1 : -1 }; } return { x, y, ph: T * (6 + 8 * e) + b.i, d: x < cx ? -1 : 1, r: e * 0.25 * (x < cx ? 1 : -1) * Math.sin(T * 9 + b.i) }; };
    bugs(g, L, a, at);
    if (k) { const R = 21 + Math.sin(T * 8) * 1.2; K.beam(g, cx, 0, top, 5, '150,140,255', 0.5 * a * k); glow(g, cx, top, 74, 74, '130,120,255', 0.9 * a * k); g.save(); g.globalAlpha = a * k; g.fillStyle = '#020208'; g.beginPath(); g.arc(cx, top, R * k, 0, TAU); g.fill(); g.globalCompositeOperation = 'lighter'; for (const [lw, al] of [[5, 0.25], [1.6, 1]]) { g.strokeStyle = `rgba(200,195,255,${al})`; g.lineWidth = lw; g.beginPath(); g.arc(cx, top, R * k, 0, TAU); g.stroke(); g.beginPath(); g.ellipse(cx, top, R * 2 * k, R * 0.5 * k, -0.28, 0, TAU); g.stroke(); } g.restore(); }
    if (age > 0) { K.blast(g, cx, cy, age, 46, 21); glow(g, cx, cy - 30, 300, 200, '220,215,255', cl(1 - age / 0.22)); }
  });

  MENU_ART.scene('burrower', { pal: 'dusk', P: 5, hero: 0.52 }, (g, h, t, u, T) => {
    const w = h.w, a = vis(T, 5), cx = w * 0.55, cy = depth(0.35), hit = 1.35, up = 2.35, age = T - up, jx = -120 + (w + 300) * (T - 0.3) / 1.9;
    g.save(); g.globalAlpha = a; g.fillStyle = '#0d0705'; g.beginPath(); g.moveTo(cx - 96, cy + 9); g.quadraticCurveTo(cx - 44, cy - 6, cx - 27, cy - 31); g.lineTo(cx + 27, cy - 31); g.quadraticCurveTo(cx + 46, cy - 6, cx + 98, cy + 9); g.closePath(); g.fill(); g.strokeStyle = 'rgba(255,184,120,.45)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(cx - 90, cy + 6); g.quadraticCurveTo(cx - 44, cy - 6, cx - 27, cy - 31); g.stroke();
    g.fillStyle = '#020101'; g.beginPath(); g.ellipse(cx, cy - 31, 27, 7, 0, 0, TAU); g.fill(); g.restore(); if (age < 0) glow(g, cx, cy - 32, 40, 14, '130,230,90', 0.6 * a);
    const L = herd(6, 12, w, 0.2, 1);
    bugs(g, L, a, b => { const near = Math.abs(b.x - cx) < 75, f = age; if (near && f > 0) return { x: b.x + (b.x - cx) * 3 * f, y: depth(b.z) - 330 * f + 420 * f * f, r: f * 8 * (b.k - 0.5), a: cl(1 - f) }; return { x: b.x - 10 * T, y: depth(b.z), ph: T * 8 + b.i }; });
    const q = cl((T - 0.95) / (hit - 0.95)); if (T > 0.95 && T < hit) { const by = 40 + (cy - 76) * q * q, bx = cx - 40 * (1 - q); K.streak(g, bx - 26, by - 70, bx, by, '255,190,120', 3); g.save(); g.translate(bx, by); g.rotate(1.3); g.fillStyle = '#20252b'; g.beginPath(); g.moveTo(24, 0); g.lineTo(9, -6); g.lineTo(-14, -6); g.lineTo(-22, -11); g.lineTo(-20, 0); g.lineTo(-22, 11); g.lineTo(-14, 6); g.lineTo(9, 6); g.fill(); g.fillStyle = '#ff5a3c'; g.fillRect(2, -6, 4, 12); g.strokeStyle = 'rgba(255,200,150,.8)'; g.beginPath(); g.moveTo(22, -1); g.lineTo(9, -6); g.lineTo(-14, -6); g.stroke(); g.restore(); }
    if (T > hit && age < 0) { const s = T - hit; for (let i = 0; i < 6; i++) K.smokePuff(g, cx + (i - 2.5) * 13 * (1 + s), cy - 36 - 26 * s - i % 3 * 8, 17 + 22 * s, 0.6 * (1 - s) * a, '150,110,80'); const j = cl(s); glow(g, cx, cy - 32, 34 + 44 * j, 12 + 16 * j, '255,130,50', j * a); g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(255,140,60,${j * a})`; g.lineWidth = 1.5; const r = rng(4); for (let i = 0; i < 9; i++) { let x = cx + (i - 4) * 9, y = cy - 27; g.beginPath(); g.moveTo(x, y); for (let m = 0; m < 3; m++) { x += (i - 4) * 4 * j + (r() - 0.5) * 9; y += 11 * j; g.lineTo(x, y); } g.stroke(); } g.restore(); }
    if (age > 0) { const r = rng(6), c = cl(1 - age / 1.1); K.beam(g, cx, cy - 36 - 190 * sm(age / 0.12), cy - 20, 18 * c, '255,150,60', c); K.blast(g, cx, cy - 26, age, 54, 33); g.save(); g.globalAlpha = a * cl(1.7 - age); for (let i = 0; i < 26; i++) { const v = 170 + r() * 230, an = -Math.PI / 2 + (r() - 0.5) * 0.95, x = cx + Math.cos(an) * v * age, y = Math.min(cy + 12, cy - 30 + Math.sin(an) * v * age + 250 * age * age), z = 2 + r() * 6; g.fillStyle = i % 4 ? '#130a07' : '#ff8a3c'; g.fillRect(x - z / 2, y - z / 2, z, z * 0.8); } g.restore(); glow(g, cx, cy - 50, 320, 200, '255,220,180', cl(1 - age / 0.16)); }
    if (jx > -120 && jx < w + 150) K.jetSide(g, jx, 44 - 12 * Math.sin(T), 1.5);
  });

  MENU_ART.scene('gunship', { pal: 'amber', P: 6, hero: 0.42 }, (g, h, t, u, T) => {
    const w = h.w, a = vis(T, 6), an = u * TAU - 1.9, px = w * 0.5 + Math.cos(an) * w * 0.36, py = 56 + Math.sin(an) * 20, near = (Math.sin(an) + 1) / 2, s = 1.15 + near * 0.85, dir = Math.sin(an) > 0 ? -1 : 1, L = herd(8, 23, w, 0.3, 1.05), gap = 0.6, x0 = b => b.x - 13 * T;
    L.slice().sort((p, q) => q.big - p.big || p.k - q.k).forEach((b, i) => { b.dt = 0.9 + i * gap; });
    pool(g, px * 0.8 + w * 0.1, depth(0.5), 34, 0.3 * a, '#000');
    K.soldier(g, w * 0.15, depth(0.6), 1.25, -0.05);
    bugs(g, L, a, b => { const f = T - b.dt; return f > 0 ? { x: b.x - 13 * b.dt + 40 * f, y: depth(b.z) - 60 * f + 130 * f * f, r: 3 * cl(f / 0.5), a: cl(1.4 - f) } : { x: x0(b), y: depth(b.z), ph: T * 8 + b.i }; });
    for (const b of L) { const f = T - b.dt, bx = b.x - 13 * b.dt, by = depth(b.z) - 8; if (f > -0.12 && f < 0) { const q = 1 + f / 0.12; K.streak(g, px + (bx - px) * Math.max(0, q - 0.4), py + 8 + (by - py - 8) * Math.max(0, q - 0.4), px + (bx - px) * q, py + 8 + (by - py - 8) * q, '255,205,120', 2.4); glow(g, px + 4 * dir, py + 9, 26, 26, '255,215,140', 1); } if (f > 0) K.blast(g, bx, by + 6, f, b.big ? 19 : 12, 60 + b.i); }
    g.save(); g.translate(px, py); g.rotate(dir * (0.1 + 0.1 * Math.cos(an))); K.jetSide(g, 0, 0, s, dir < 0); g.restore();
  });

  MENU_ART.scene('mirror', { pal: 'cold', P: 6, hero: 0.55 }, (g, h, t, u, T) => {
    const w = h.w, a = vis(T, 6), on = 0.8, off = 5, at = T => { const q = (T - on) / (off - on); return { x: w * (0.3 + 0.55 * q + 0.07 * Math.sin(q * 11)), z: 0.45 + 0.42 * Math.sin(q * 8) }; }, k = cl((T - on) / 0.15) * cl((off - T) / 0.25), L = herd(9, 41, w, 0.32, 1.04);
    g.save(); g.lineCap = 'round'; let pv = null; for (let i = on; i < Math.min(T, off); i += 0.05) { const p = at(i), y = depth(p.z), e = Math.exp(-(T - i) * 1.2); if (pv) { g.globalAlpha = 0.7 * a; g.strokeStyle = '#080303'; g.lineWidth = 10 * size(p.z); g.beginPath(); g.moveTo(pv.x, pv.y); g.lineTo(p.x, y); g.stroke(); g.globalAlpha = a * e; g.strokeStyle = `rgb(255,${70 + 150 * e | 0},${30 + 90 * e | 0})`; g.lineWidth = 4 * size(p.z); g.beginPath(); g.moveTo(pv.x, pv.y); g.lineTo(p.x, y); g.stroke(); } pv = { x: p.x, y }; } g.restore();
    for (const b of L) { b.dt = 99; for (let i = on; i < off; i += 0.04) { const p = at(i); if (Math.abs(p.x - b.x + 8 * i) < 16 && Math.abs(p.z - b.z) < 0.3) { b.dt = i; break; } } }
    bugs(g, L, a, b => { const f = T - b.dt; return f > 0 ? { x: b.x - 8 * b.dt, y: depth(b.z), r: Math.PI * cl(f / 0.4), a: cl(1.3 - f) } : { x: b.x - 8 * T, y: depth(b.z), ph: T * 7 + b.i }; });
    for (const b of L) { const f = T - b.dt; if (f > 0 && f < 1.3) glow(g, b.x - 8 * b.dt, depth(b.z) - 8, 24, 26, '255,120,50', cl(1.3 - f)); }
    const p = at(cl((T - on) / (off - on)) * (off - on) + on), y = depth(p.z), sx = w * 0.13, sy = depth(0.75); K.soldier(g, sx, sy, 1.35, -0.12);
    g.save(); g.globalCompositeOperation = 'lighter'; g.setLineDash([5, 5]); g.strokeStyle = `rgba(255,120,90,${0.6 * k * a})`; g.lineWidth = 1; g.beginPath(); g.moveTo(sx + 22, sy - 38); g.lineTo(p.x, y); g.stroke(); g.restore();
    if (k > 0) { K.beam(g, p.x, 0, y, 13, '255,80,45', a * k); K.beam(g, p.x, 0, y, 4.5, '255,235,220', a * k); glow(g, p.x, y, 120, 34, '255,110,60', a * k); glow(g, p.x, y - 3, 34, 18, '255,240,220', a * k); for (let i = 0; i < 4; i++) K.smokePuff(g, p.x - 14 + i * 9, y - 14 - ((T * 60 + i * 17) % 60), 13, 0.3 * a * k, '120,90,80'); const r = rng((T * 30 | 0) + 3); for (let i = 0; i < 9; i++) { const an = -Math.PI * r(), d = 16 + r() * 34; K.streak(g, p.x + Math.cos(an) * d * 0.5, y + Math.sin(an) * d * 0.5, p.x + Math.cos(an) * d, y + Math.sin(an) * d, '255,190,120', 1); } }
  });
})();
