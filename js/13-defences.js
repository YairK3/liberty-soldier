'use strict';
/* Gear pack: defences (menu entries, icons, renders, previews). See docs/gear-kit.md. Rules and drawing: 05g-defences.js. */
Object.assign(ICON, {
  brazier: '<path d="M6 46l7-9h16l7 9z"/><path d="M17 29h8v9h-8z"/><path d="M14 13h13v16H14z"/><path class="h" d="M3 9h5v21H3zM9.500 9h4v21h-4z"/><path d="M27 17l8-4v17l-8-4z"/><path class="h" d="M36 22c0-6 5-7 5-14 5 4 6 9 5 14 1-1 1.500-2 1.500-3 1 8-2 14-7 14-3 0-4.500-4-4.500-11z"/>',
  tripfence: '<path d="M3 8h7v31H3zM38 8h7v31h-7zM1 39h11v6H1zM36 39h11v6H36z"/><path class="h" d="M10 12h28v3H10zM10 20.500h11l3-4 3 8 2.500-4H38v3h-7l-4.500 7-3.500-9-1 2H10zM10 30h28v3H10z"/>',
  effigy: '<path d="M8 38h32l4 8H4z"/><path class="h" d="M17 40h14v3H17z"/><path d="M24 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12zM15 17h18l3 13h-5l-1.500-6-1 11h-9l-1-11-1.500 6h-5z"/><path class="h" d="M20.500 7h7v2.500h-7zM15 20.500h18v2H15zM17 26.500h14v2H17z"/><path class="h" d="M6 9l3 1.500a17 17 0 0 0 0 14L6 26A21 21 0 0 1 6 9zM42 9l-3 1.500a17 17 0 0 1 0 14l3 1.500a21 21 0 0 0 0-17z"/>',
});
Object.assign(LO_TRAIT, { brazier: ['Automated', 'Incendiary', 'Danger close'], tripfence: ['Slows enemies', 'Tears on heavies'], effigy: ['Decoy', 'Explosive', 'Danger close'] });
Object.assign(SM_TRAIT_X, { brazier: ['Automated', 'Incendiary', 'Ignores armour'], tripfence: ['Barrier', 'Slows enemies'], effigy: ['Decoy', 'Explosive'] });
{ const at = (id, after, ...ids) => { const s = SM_DEPTS.find(d => d.id === id).strat, i = s.indexOf(after); s.splice(i < 0 ? s.length : i + 1, 0, ...ids); }; at('rob', 'rsentry', 'brazier'); at('rob', 'stormrod', 'tripfence', 'effigy'); }

(() => {
  const A = MENU_ART, K = A.sceneKit, { spr, sprGlow, rng, cl, sm, bug, soldier, blast, smokePuff } = K, TAU = Math.PI * 2;
  /* icons for the ship terminal: B body, S shade, H highlight, K ink, W white-hot */
  const R = (x, y, w, h, f = 'B', rx = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}"/>`, P = (d, f = 'B') => `<path d="${d}" fill="${f}"/>`, C = (x, y, r, f = 'B') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
  Object.assign(A.ICONS, {
    brazier: P('M7 46L13 37H28L34 46H29L25 40H16L12 46Z', 'S') + R(17, 28, 7, 10, 'S') + R(2.500, 9, 5.500, 20, 'B', 2.500) + R(8.500, 9, 5.500, 20, 'B', 2.500) + R(2.500, 15, 11.500, 2.600, 'H') + R(14, 13, 13, 15, 'B', 1.500) + R(17, 16, 6, 3, 'H') + P('M27 16.500L34.500 12.500V29.500L27 25Z', 'S') +
      P('M35.500 27.500C34 21 39 19 39.500 11C44 15 46 20 45 25C46 24 46.500 23 46.800 21.500C48 29 44 35 39.500 34.500C37.500 34 36 31 35.500 27.500Z') + P('M37.500 27.500C37.500 24 40 22.500 40.500 19C43 22 43.500 25 42.500 28C42 30.500 40.500 31.500 39.500 31.300C38.500 31 37.700 29.500 37.500 27.500Z', 'H') + C(40.300, 28, 1.500, 'W'),
    tripfence: P('M2 46L5 39H10L13 46ZM35 46L38 39H43L46 46Z', 'S') + R(4, 5, 7, 35, 'B', 1) + R(37, 5, 7, 35, 'B', 1) + R(4, 24, 7, 3, 'S') + R(37, 24, 7, 3, 'S') + C(7.500, 5, 2.400, 'H') + C(40.500, 5, 2.400, 'H') +
      R(11, 10, 26, 2.400, 'H') + R(11, 32, 26, 2.400, 'H') + P('M11 20H18.500L21.500 14.500L25.500 28L28.500 20H37V22.600H30.200L25 35L20.800 21L19.900 22.600H11Z', 'W'),
    effigy: P('M5 46L9 38.500H39L43 46Z', 'S') + R(16, 40.500, 16, 2.600, 'H', 1) + P('M18.500 38L8 14L13 10L21.500 38ZM29.500 38L40 14L35 10L26.500 38Z', 'S') + C(24, 8, 5.800) + R(20.500, 6.500, 7, 2.600, 'H') + P('M15.500 16H32.500L35.500 28.500H31L29.500 23.500L28.800 36.500H19.200L18.500 23.500L17 28.500H12.500Z') + R(16.500, 19, 15, 1.700, 'H') + R(18.600, 25, 10.800, 1.700, 'H') + R(19, 31, 10, 1.700, 'H'),
  });

  /* ---------- preview scenes (side view, big things stand on y 224) ---------- */
  const GR = 224, lg = (g, x0, y0, x1, y1, ...c) => { const q = g.createLinearGradient(x0, y0, x1, y1); c.forEach((s, i) => q.addColorStop(i / (c.length - 1), s)); return q; };
  const glow = (g, x, y, r, rgb, a) => { if (a <= 0.004) return; const go = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; spr(g, sprGlow(rgb), x, y, r, Math.min(1, a)); g.globalCompositeOperation = go; };
  const pool = (g, x, y, r, rgb, a) => { g.save(); g.translate(x, y); g.scale(1, 0.2); glow(g, 0, 0, r, rgb, a); g.restore(); };
  const shade = (g, x, y, rx, a) => { g.fillStyle = `rgba(0,0,0,${a})`; g.beginPath(); g.ellipse(x, y, rx, rx * 0.17, 0, 0, TAU); g.fill(); };
  const poly = (g, f, ...p) => { g.fillStyle = f; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const after = (T, te, p) => (((T - te) % p) + p) % p;

  function fire(g, x0, x1, y, hgt, t, k, seed) { // low flames that fade out at both ends
    if (k <= 0.01) return; const r = rng(seed), n = Math.max(8, (x1 - x0) / 2.6 | 0), go = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) { const u = r(), per = 0.45 + r() * 0.5, ph = (t / per + r()) % 1, mid = 1 - Math.pow(Math.abs(u * 2 - 1), 2.4), H = hgt * (0.35 + 0.75 * mid) * k, x = x0 + u * (x1 - x0) + Math.sin(t * 5 + i) * 3 * ph, sz = (4 + 7 * r()) * (1.15 - 0.75 * ph) * (0.7 + 0.5 * mid);
      g.save(); g.translate(x, y - 2 - ph * H); g.scale(1, 1.75); spr(g, sprGlow(ph < 0.22 ? '255,222,140' : ph < 0.6 ? '255,136,42' : '214,60,18'), 0, 0, sz, k * (0.35 + 0.4 * mid) * Math.min(1, (1 - ph) * 1.7)); g.restore(); }
    g.globalCompositeOperation = go;
  }
  function brazier(g, x, y, s, hot) {
    g.save(); g.translate(x, y); g.scale(s, s); shade(g, 0, 0, 34, 0.5); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [k, c] of [[4.6, '#0c0f12'], [2.6, '#333a35'], [0.8, '#6d7560']]) { g.strokeStyle = c; g.lineWidth = k; g.beginPath(); for (const d of [-1, 0.15, 1]) { g.moveTo(d * 3, -20); g.lineTo(d * 14, -13); g.lineTo(d * 21, -1.5); } g.stroke(); }
    g.fillStyle = lg(g, -9, 0, 9, 0, '#8b9168', '#4c5337', '#1c2014'); g.fillRect(-8, -25, 16, 8); g.fillStyle = '#d4a82a'; g.fillRect(-8, -20, 16, 2.2); g.fillStyle = '#17140c'; for (let i = 0; i < 4; i++) g.fillRect(-7 + i * 4.2, -20, 2, 2.2);
    g.translate(0, -36); for (const dx of [-25, -14.500]) { g.fillStyle = lg(g, dx, 0, dx + 10, 0, '#d9785a', '#94402a', '#3d150c'); g.beginPath(); g.roundRect(dx, -15, 10, 27, 4.6); g.fill(); g.fillStyle = '#d4a82a'; g.fillRect(dx, -4, 10, 3.4); g.fillStyle = '#20160f'; g.fillRect(dx, -2.7, 10, 0.9); g.fillStyle = '#b98d42'; g.fillRect(dx + 3.4, -18.500, 3.2, 4); }
    g.fillStyle = '#20262a'; g.fillRect(-26.500, -10, 23, 2); g.fillRect(-26.500, 6, 23, 2); g.strokeStyle = '#0d0f11'; g.lineWidth = 1.900; g.beginPath(); g.moveTo(-20, -18); g.quadraticCurveTo(-8, -25, 1, -11); g.stroke();
    g.fillStyle = lg(g, 0, -11, 0, 11, '#9aa178', '#59603f', '#20251a'); g.beginPath(); g.roundRect(-5, -10.500, 18, 20, 2.600); g.fill(); g.strokeStyle = '#b8352a'; g.lineWidth = 1.700; g.beginPath(); g.arc(3.500, -1, 4, 0, TAU); g.moveTo(-0.500, -1); g.lineTo(7.500, -1); g.stroke();
    g.fillStyle = lg(g, 0, -11, 0, 11, '#857a6c', '#3f3832', '#120f0d'); g.beginPath(); g.moveTo(13, -5); g.lineTo(31, -10.500); g.lineTo(31, 9.500); g.lineTo(13, 5); g.closePath(); g.fill(); g.fillStyle = 'rgba(160,104,62,.6)'; g.fillRect(18, -6.500, 1.500, 12.500); g.fillRect(24, -8.300, 1.500, 16);
    poly(g, '#6d744f', 11, -10, 26, -15.500, 27, -13, 13, -7.500); g.fillStyle = '#0a0806'; g.beginPath(); g.ellipse(31, -0.500, 2.200, 9.200, 0, 0, TAU); g.fill();
    glow(g, 31, 0, 16, '255,130,50', 0.35 + 0.6 * hot); glow(g, 32, 11, 7, '255,170,80', 0.8); g.restore();
    return [x + 32 * s, y - 36.500 * s];
  }
  A.scene('brazier', { pal: 'dusk', P: 5.2, hero: 0.52 }, (g, h, t, u, T) => {
    const w = h.w, P = h.sc.P, x = w * 0.2, s = 2.15, on = cl((T - 1.05) / 0.2) * cl((4.1 - T) / 0.25), reach = w * 0.47 * (0.35 + 0.65 * cl((T - 1.05) / 0.45));
    const B = [[0.52, 206, 1.5, 0], [0.6, 218, 1.8, 0.25], [0.68, 199, 1.35, 0.5], [0.77, 214, 1.7, 0.95], [0.86, 203, 1.45, 1.5]];
    for (const [fx, y, bs, d] of B) { // they walk in, catch fire and fold up in it
      const hitT = 1.45 + d, X = w * fx, v = 46, a = T - hitT; if (a > 2.6) continue;
      const px = a < 0 ? X - a * v : X - 16 * (1 - Math.exp(-a * 3)); if (px > w + 60) continue; shade(g, px, y + 1, 22 * bs, 0.45 * cl((2.6 - a) / 0.5));
      g.save(); g.globalAlpha = cl((2.6 - a) / 0.5); if (a > 0.7) { g.translate(px, y); g.scale(1, 1 - 0.3 * sm((a - 0.7) / 0.4)); g.translate(-px, -y); } bug(g, px, y, bs, a < 0.8 ? T * 9 + d * 7 : 2, -1, a > 0.35 ? '#0a0605' : '#140d09', a < 0.7 && 'rgba(200,255,90,.9)'); g.restore();
      if (a > 0) fire(g, px - 17 * bs, px + 17 * bs, y, 30 * bs, t + d, cl(a / 0.25) * cl((2.5 - a) / 0.9), 11 + d * 9 | 0);
    }
    fire(g, w * 0.46, w * 0.74, 222, 24, t, on * 0.7 + 0.5 * cl((T - 1.8) / 0.4) * cl((5 - T) / 0.9) * (1 - on), 5); pool(g, w * 0.5, 224, w * 0.4, '255,120,40', 0.5 * on);
    const [mx, my] = brazier(g, x, GR, s, on);
    if (on > 0.01) { // the jet: puffs that widen and cool from white to red as they fly
      const N = 46, go = g.globalCompositeOperation; for (let i = 0; i < N; i++) { const r = rng(i * 7 + 3), sd = r() * 2 - 1, k = ((t * 1.9 + i / N) % 1), sp = 5 + 27 * Math.pow(k, 0.8) * 1.05, px = mx + k * reach, py = my + sd * k * 34 + k * k * 34 - 6 * Math.sin(k * 3);
        if (k > 0.72) smokePuff(g, px, py - 12, sp * 0.8, 0.2 * on * (1 - k) * 3, '50,40,36'); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow(k < 0.22 ? '255,226,150' : k < 0.55 ? '255,150,54' : '226,72,20'), px, py, sp * 1.25, on * 0.62 * Math.min(1, (1 - k) * 2.2)); g.globalCompositeOperation = go; }
      glow(g, mx + 8, my, 40, '255,214,140', 0.8 * on);
    }
  });

  function post(g, x, y, s, lamp) {
    g.save(); g.translate(x, y); g.scale(s, s); shade(g, 3, 0, 15, 0.5); g.lineCap = 'round'; for (const [k, c] of [[3.4, '#0c0f12'], [1.7, '#4a5148']]) { g.strokeStyle = c; g.lineWidth = k; g.beginPath(); for (const d of [-1, 1]) { g.moveTo(0, -10); g.lineTo(d * 10, 0); } g.stroke(); }
    g.fillStyle = lg(g, -5, 0, 5, 0, '#9aa178', '#59603f', '#1d2117'); g.fillRect(-4.500, -62, 9, 60); g.fillStyle = '#d4a82a'; g.fillRect(-4.500, -44, 9, 3); g.fillStyle = '#17140c'; g.fillRect(-2.500, -44, 2, 3); g.fillRect(1.500, -44, 2, 3);
    for (const z of [18, 35, 52]) { g.fillStyle = '#20262b'; g.beginPath(); g.roundRect(-7, -z - 3, 14, 6, 1.500); g.fill(); g.fillStyle = '#7dff8a'; g.fillRect(5, -z - 1.300, 2, 2.600); } g.fillStyle = '#2b3238'; g.fillRect(-5.500, -65, 11, 4); g.fillStyle = '#9dff8a'; g.beginPath(); g.arc(0, -67, 2.200, 0, TAU); g.fill(); g.restore(); glow(g, x, y - 67 * s, 11 * s, '110,255,130', lamp);
  }
  A.scene('tripfence', { pal: 'night', P: 5, hero: 0.44 }, (g, h, t, u, T) => {
    const w = h.w, P = h.sc.P, Q = [[0.545, 192, 0.86], [0.475, 202, 1.06], [0.39, 214, 1.32], [0.285, 230, 1.66]].map(q => [q[0] * w, q[1], q[2]]);
    const B = [[196, 1.25, 0.9, 0.51], [207, 1.5, 1.5, 0.435], [221, 1.85, 2.15, 0.34], [203, 1.4, 3.1, 0.46], [219, 1.8, 3.7, 0.35]]; // lane, size, when it meets the strands, where
    soldier(g, w * 0.13, 222, 2.0, -0.05);
    const seg = i => { const a = Q[i], b = Q[i + 1]; let hot = 0; for (const [y, , te] of B) { const q = after(T, te, P); if (y >= a[1] && y < b[1] && q < 0.6) hot = Math.max(hot, 1 - q / 0.6); }
      const go = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; for (const z of [18, 35, 52]) for (const [lw, c] of [[7, 'rgba(60,255,100,' + (0.13 + 0.16 * hot) + ')'], [3.2, 'rgba(90,255,120,.42)'], [1.1, 'rgba(232,255,232,.95)']]) { g.strokeStyle = c; g.lineWidth = lw * (a[2] + b[2]) / 2; g.beginPath(); g.moveTo(a[0], a[1] - z * a[2]); g.lineTo(b[0], b[1] - z * b[2] + (Math.sin(T * 90) * hot * 2)); g.stroke(); } g.globalCompositeOperation = go; pool(g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 60 * b[2], '90,255,120', 0.28 + 0.3 * hot); };
    for (let i = 0; i < 3; i++) { post(g, ...Q[i], 0.8); seg(i);
      for (const [y, bs, te, fx] of B) { if (!(y >= Q[i][1] && y < Q[i + 1][1])) continue; const X = fx * w, a = after(T, te, P), pre = te < 2.4 ? 2 : 1.7;
        if (a > P - pre) { const px = X + (P - a) * 95; shade(g, px, y + 1, 20 * bs, 0.45); bug(g, px, y, bs, T * 12 + te, -1, '#140d09', 'rgba(200,255,90,.9)'); }
        else if (a < 1.7) { const k = cl((1.7 - a) / 0.5), j = a < 0.55 ? Math.sin(a * 110) * 1.6 : 0, px = X - 14 * sm(a / 0.6); shade(g, px, y + 1, 20 * bs, 0.45 * k); g.save(); g.globalAlpha = k; g.translate(px + j, y); g.scale(1, 1 - 0.35 * sm((a - 0.5) / 0.35)); bug(g, 0, 0, bs, a < 0.55 ? 1 + j * 0.3 : 2, -1, '#140d09', a < 0.5 && 'rgba(200,255,90,.9)'); g.restore();
          if (a < 0.55) for (const z of [18, 35]) { const yy = y - z * bs * 0.55; glow(g, X, yy, (15 + 9 * Math.sin(a * 80 + z)) * bs * 0.6, '140,255,150', 1 - a); const r = rng((a * 40 | 0) * 9 + z); g.strokeStyle = 'rgba(210,255,205,.9)'; g.lineWidth = 1.100; g.beginPath(); for (let n = 0; n < 7; n++) { const an = r() * TAU, l = 6 + r() * 20; g.moveTo(X + Math.cos(an) * l * 0.4, yy + Math.sin(an) * l * 0.4); g.lineTo(X + Math.cos(an) * l, yy + Math.sin(an) * l); } g.stroke(); }
          if (a > 0.2) smokePuff(g, px, y - 16 * bs - a * 24, 8 + a * 18, 0.3 * k, '120,130,126'); }
      } }
    post(g, ...Q[3], 0.8);
  });

  let HOLO = null; // the shared trooper in blue light, drawn once
  function holo(g, x, y, s, a, slip) {
    if (!HOLO) { const c = HOLO = document.createElement('canvas'); c.width = 360; c.height = 400; const q = c.getContext('2d'); q.translate(150, 380); soldier(q, 0, 0, 6.6, 0, 'rgba(255,255,255,.95)'); q.setTransform(1, 0, 0, 1, 0, 0);
      q.globalCompositeOperation = 'source-atop'; const f = q.createLinearGradient(0, 0, 0, 400); f.addColorStop(0, 'rgba(150,215,255,.75)'); f.addColorStop(1, 'rgba(40,130,240,.72)'); q.fillStyle = f; q.fillRect(0, 0, 360, 400); q.globalCompositeOperation = 'destination-out'; q.fillStyle = 'rgba(0,0,0,.5)'; for (let i = 0; i < 400; i += 9) q.fillRect(0, i, 360, 3); }
    const k = s / 6.6; g.save(); g.globalAlpha *= a; for (const op of ['source-over', 'lighter']) { g.globalCompositeOperation = op; g.drawImage(HOLO, x - 150 * k + slip, y - 380 * k, 360 * k, 400 * k); } g.restore();
  }
  A.scene('effigy', { pal: 'cold', P: 5.6, hero: 0.55 }, (g, h, t, u, T) => {
    const w = h.w, X = w * 0.6, y = 216, tb = 4.15, a = T - tb, on = cl((T - 0.25) / 0.35), walk = T < 1.7 ? (T - 1.7) * 9 : 0, x = X + walk;
    soldier(g, w * 0.13, 224, 2.05, -0.02);
    const B = [[1, 203, 1.35, 1.6, 30], [1, 214, 1.6, 2.0, 44], [1, 223, 1.85, 2.5, 34], [-1, 205, 1.4, 1.9, -36], [-1, 222, 1.8, 2.7, -42]]; // side, lane, size, arrival, stop
    const swarm = back => { for (const [sd, by, bs, ta, stop] of B) { if ((by < y) !== back) continue; const away = Math.max(0, ta - T) * 105; let px = X + stop * 1.15 + sd * away, py = by, al = 1, rot = 0; if (sd < 0 && px < w * 0.2) continue;
      if (a > 0) { const k = cl(a / 0.6), d = Math.sign(stop); px += d * 95 * (1 - (1 - k) * (1 - k)); py -= 70 * 4 * k * (1 - k) * 0.5; rot = d * k * (2.4 + (by % 5) * 0.5); py -= (by % 7) * 6 * Math.sin(k * 3.1); al = cl((1.25 - a) / 0.4); if (al <= 0) continue; } if (px > w + 60) continue;
      const lunge = T > ta && a < 0 ? Math.max(0, Math.sin((T - ta) * 8 + by)) * 7 : 0; shade(g, px, by + 1, 20 * bs, 0.45 * al); g.save(); g.globalAlpha = al; g.translate(px - sd * lunge, py - 9 * bs); g.rotate(rot); bug(g, 0, 9 * bs, bs, T * (T < ta ? 11 : 5) + by, -sd, '#140d09', 'rgba(200,255,90,.9)'); g.restore(); } };
    swarm(true);
    if (a < 0) { const low = cl((T - 3) / 1.1), fl = on * (0.86 + 0.14 * Math.sin(t * 21)) * (1 - 0.45 * low * (Math.sin(t * 47) > 0 ? 1 : 0)), slip = low > 0 ? Math.sin(t * 71) * 4 * low : Math.sin(t * 13) * Math.sin(t * 3.1) > 0.8 ? 3 : 0;
      shade(g, x, y + 3, 32, 0.5); pool(g, x, y + 3, 110, '90,170,255', 0.55 * fl);
      g.fillStyle = '#15181b'; g.beginPath(); g.roundRect(x - 25, y - 7, 50, 11, 5.500); g.fill(); g.fillStyle = lg(g, 0, y - 15, 0, y - 3, '#8b9168', '#4c5337', '#20241a'); g.beginPath(); g.roundRect(x - 21, y - 13, 42, 8, 2); g.fill(); for (const d of [-1, 1]) { g.fillStyle = lg(g, 0, y - 18, 0, y - 10, '#e0674c', '#7a2116'); g.fillRect(x + d * 15 - 5, y - 17, 10, 6); g.fillStyle = '#d4a82a'; g.fillRect(x + d * 15 - 1, y - 17, 2, 6); } g.fillStyle = '#4a5560'; for (let i = -2; i < 3; i++) { g.beginPath(); g.arc(x + i * 9, y - 1.500, 2.600, 0, TAU); g.fill(); } glow(g, x, y - 15, 20, '110,195,255', 0.9 * on);
      const cone = g.createLinearGradient(0, y - 14, 0, y - 125); cone.addColorStop(0, `rgba(120,200,255,${0.42 * fl})`); cone.addColorStop(1, 'rgba(120,200,255,0)'); g.save(); g.globalCompositeOperation = 'lighter'; poly(g, cone, x - 9, y - 14, x + 9, y - 14, x + 46, y - 125, x - 46, y - 125); g.restore(); holo(g, x, y - 13, 2.05, 0.92 * fl, slip); }
    swarm(false);
    if (a >= 0) { blast(g, X, y, a, 44, 21); if (a < 0.3) { glow(g, X, y - 30, 190 * (0.6 + a * 2), '130,205,255', 0.8 * (1 - a / 0.3)); g.save(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = `rgba(150,215,255,${1 - a / 0.3})`; g.lineWidth = 3; g.beginPath(); g.ellipse(X, y, 30 + a * 520, (30 + a * 520) * 0.2, 0, 0, TAU); g.stroke(); g.restore(); } }
  });
})();
