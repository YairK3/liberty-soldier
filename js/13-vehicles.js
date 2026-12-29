'use strict';
/* Gear pack: vehicles (menu entries, icons, previews and the option picker). See docs/gear-kit.md. Rules are in 05g-vehicles.js. */

/* ---------- lists the terminals read ---------- */
LO_VEHICLE.add('skiff'); LO_VEHICLE.add('bulwarkmech');
Object.assign(LO_TRAIT, { skiff: ['Fast', 'Fragile', 'Crosses small rocks'], bulwarkmech: ['Flames', 'Front shield', 'No rockets'] });
for (const [id, own, was] of [['walker', ['Armoured', 'Rotary gun and rockets'], LO_TRAIT.walker], ['rover', ['Fast', 'Grenade launcher'], LO_TRAIT.rover]])
  Object.defineProperty(LO_TRAIT, id, { get: () => vehOpt(id).id ? own : was, enumerable: true });
SM_DEPTS.find(d => d.id === 'rob').strat.push('skiff', 'bulwarkmech');
Object.assign(SM_TRAIT_X, { skiff: ['Vehicle'], bulwarkmech: ['Vehicle'] });

/* ---------- icons ---------- */
ICON.skiff = '<path d="M3 27l9-3 15-6 9 3 9 5-9 4H14z"/><path class="h" d="M12 23l12-6 3 6-10 3z"/><path d="M6 12l5 1 3 10H9z"/><path d="M28 14l6-4 2 2-5 6z"/><path d="M8 33h13v4H8zM27 33h13v4H27z"/><path class="h" d="M11 40h7v2h-7zM30 40h7v2h-7z"/>';
ICON.bulwarkmech = '<path d="M7 9h15l5 6v9l-4 4H10l-5-5V12z"/><path class="h" d="M20 12h3l3 4h-6z"/><path d="M12 28h6l-3 9h-5zM8 36l5-1 4 7H8zM21 27h5l2 8-4 7h-5l3-8z"/><path d="M33 6l10 3v26l-10 5-3-4V10z"/><path class="h" d="M37 15c4 5 4 8 0 12-4-4-4-7 0-12z"/>';
WSIL.skiff = '<path d="M4 12l10-3 16-4 12 3 14 3 5 1-5 2H40l-6 2H12z"/><path d="M5 2l5 1 4 7H8z"/><path d="M10 16h13v2.500H10zM38 16h12v2.500H38z"/>';
WSIL.bulwarkmech = '<path d="M1 4h20v12H1zM21 7h12v5H21zM33 6l6-1v8l-6-1zM4 16h6v3H4zM13 16h6v3h-6z"/><path d="M48 1l9 2v14l-9 2-3-2V3z"/>';
{
  const p = (d, f = 'B') => '<path d="' + d + '" fill="' + f + '"/>', e = (x, y, a, b, f) => '<ellipse cx="' + x + '" cy="' + y + '" rx="' + a + '" ry="' + b + '" fill="' + f + '"/>';
  Object.assign(MENU_ART.ICONS, {
    skiff: p('M4 9L10 10L15 24L8 24Z', 'H') + p('M3 27L14 22L31 19L46 27.500L31 31L10 31Z') + p('M12 22.500L22 19.500L25 24L14 26.500Z', 'S') + p('M27 20L33 12.500L36 14L32 20.500Z', 'S') + p('M34 28.500L45 28.500L45 31L34 31Z', 'S') +
      e(12, 35, 9.5, 3.6, 'S') + e(12, 34.4, 6.5, 1.8, 'H') + e(34, 36.5, 9.5, 3.6, 'S') + e(34, 35.900, 6.5, 1.8, 'H') + p('M6 42H18V43.600H6ZM28 43.500H40V45.100H28Z', 'H'),
    bulwarkmech: p('M13 4H20V9H13Z', 'S') + p('M9 9L24 9L29 15L29 23L24 27L11 27L6 22L6 13Z') + p('M22 11.500L26.500 16L21 16Z', 'H') + p('M9 14H18V16.400H9Z', 'H') +
      p('M9 27L15 27L12 35L15 42.500L10 42.500L7 34Z') + p('M5.500 42H17V45.500H5.500Z') + p('M19 27L24 27L27 35L25 42.500L20.500 42.500L22 35Z', 'S') + p('M18 42H29V45.500H18Z', 'S') +
      p('M32 5L43 8L45 12V33L42 38L32 42L30 38V9Z') + p('M32 5L43 8L42.500 11L31.500 8.500Z', 'H') + p('M37.500 15C42 21 42.500 25.500 37.500 30C32.500 25.500 33 21 37.500 15Z', 'H') + p('M37.500 22C39.500 25 39.300 26.500 37.500 28.500C35.700 26.500 35.500 25 37.500 22Z', 'K'),
  });
}

/* ---------- preview scenes: baked stills (tools/bake/p25/g-vehicles.js, menu=1), animated in code ---------- */
{
  const K = MENU_ART.sceneKit, { spr, sprGlow, rng, cl, sm, bug, blast, streak, smokePuff } = K, BUG = '#120c08', EYE = 'rgba(170,240,90,.95)';
  const CUT = { skiff: [0, 0, 453, 206, 205.1, 237.2, 6], rider: [455, 0, 152, 191, 79.6, 241.3, 6], hearth: [609, 0, 433, 264, 157.7, 521.8, 4.5], shield0: [1044, 0, 293, 288, 226, 442.2, 4.5], shield1: [1339, 0, 391, 302, 85.1, 472.6, 4.5],
    legs0: [1732, 0, 213, 340, 125.6, 306.1, 4.5], legs1: [1947, 0, 379, 334, 167.3, 306.6, 4.5], legs2: [2328, 0, 380, 304, 190.6, 306.1, 4.5], legs3: [2710, 0, 247, 298, 138.3, 306.6, 4.5], legs4: [2959, 0, 244, 346, 128.1, 312.5, 4.5] };
  let sheet = null;
  const cut = (g, n, x, y, k) => { // still n with its ground origin at (x, y), k = scene units per world unit
    if (!sheet) { sheet = new Image(); sheet.src = PAINT.base + 'veh-menu.webp?v=' + (window.__VER || 1); }
    if (!sheet.complete || !sheet.naturalWidth) return; const c = CUT[n], s = k / c[6]; g.drawImage(sheet, c[0], c[1], c[2], c[3], x - c[4] * s, y - c[5] * s, c[2] * s, c[3] * s); };
  const shade = (g, x, y, r, a) => { g.save(); g.translate(x, y); g.scale(1, 0.16); const q = g.createRadialGradient(0, 0, 0, 0, 0, r); q.addColorStop(0, 'rgba(0,0,0,' + a + ')'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); };
  const glow = (g, x, y, r, c, a) => { g.save(); g.globalCompositeOperation = 'lighter'; spr(g, sprGlow(c), x, y, r, a); g.restore(); };
  const loop = (g, h, T, f) => { g.save(); g.globalAlpha = cl(T / 0.35) * cl((h.sc.P - T) / 0.4); f(); g.restore(); };

  /* Kite Skiff: races over the plain with the world rushing by, guns down three bugs, then boosts away */
  MENU_ART.scene('skiff', { pal: 'dusk', P: 5.2, hero: 0.36 }, (g, h, t, u, T) => {
    const w = h.w, gy = 206, bo = sm((T - 3.5) / 0.5), x = w * 0.34 + Math.sin(T * 1.3) * 5 + bo * bo * w * 0.95 * cl((T - 3.6) / 1.2), y = gy - 5 + Math.sin(T * 5.1) * 1.8, k = 1.75, spd = 300 + bo * 260;
    loop(g, h, T, () => {
      for (let i = 0; i < 16; i++) { const r = rng(i * 13 + 5), z = 0.35 + r() * 0.65, X = w + 60 - ((T * spd * z + r() * 900) % (w + 160)), Y = 184 + z * 48; g.globalAlpha *= 1; g.fillStyle = 'rgba(' + (i % 3 ? '20,12,9,.65' : '255,205,160,.13') + ')'; g.fillRect(X, Y, (i % 3 ? 7 : 42) * z, (i % 3 ? 3.4 : 1.2) * z); }
      [[1.55, 0], [2.3, 10], [3.05, -3]].forEach(([hit, dy], i) => { const a = T - hit, X = w * 0.86 - (a > 0 ? a * 210 : a * 70), Y = gy + dy; if (X > w + 40 || X < -60 || a > 1.6) return;
        shade(g, X, Y, 34, 0.5); g.save(); if (a > 0) { g.translate(X, Y); g.scale(1, 1 - 0.55 * sm(a / 0.3)); g.translate(-X, -Y); g.globalAlpha *= cl((1.5 - a) / 0.5); } bug(g, X, Y, 1.55, a < 0 ? T * 12 + i : 1, -1, BUG, a < 0 && EYE); g.restore(); if (a > 0 && a < 0.35) glow(g, X, Y - 16, 34, '180,255,90', 1 - a / 0.35); });
      const fire = T > 1.1 && T < 3.2, b = Math.floor(T * 15) % 2, mx = x + 63 * k * 0.6, my = y - 13.5 * k;
      for (const [ox, a] of [[-30, 0.5], [26, 0.5]]) { const q = (T * 3 + ox * 0.01) % 1; for (let i = 0; i < 4; i++) { const f = (q + i / 4) % 1; smokePuff(g, x + ox * k - f * (70 + bo * 60), gy + 3 - f * 12, 7 + f * 20, a * (1 - f) * 0.55, '176,132,104'); } }
      shade(g, x, gy + 3, 74, 0.6); if (bo > 0) { streak(g, x - 150 * k * bo, y - 22 * k, x - 32 * k, y - 18 * k, '120,215,255', 5 * bo); glow(g, x - 33 * k, y - 18 * k, 42 * bo, '150,230,255', 0.9); }
      g.save(); g.translate(x, y); g.rotate(-0.03 - bo * 0.06 + Math.sin(T * 2.3) * 0.015); cut(g, 'skiff', 0, 0, k); cut(g, 'rider', 0, 0, k); g.restore();
      for (const ox of [-26, 17]) glow(g, x + ox * k, y - 6 * k, 26, '110,205,255', 0.35 + 0.08 * Math.sin(T * 30 + ox)); glow(g, x + 28 * k, y - 18 * k, 16, '255,240,200', 0.7);
      if (fire) { for (let i = 0; i < 3; i++) { const f = (T * 6 + i / 3) % 1, X = mx + f * (w * 0.86 - mx); streak(g, X - 34, my + f * 10, X, my + f * 11, '255,220,130', 1.7); } if (b) glow(g, mx + 4, my, 20, '255,215,130', 1); }
    });
  });

  /* Hearthguard: burns what comes close, then the plate swings across, stops acid and shoves a heavy back */
  MENU_ART.scene('bulwarkmech', { pal: 'night', P: 6.4, hero: 0.27 }, (g, h, t, u, T) => {
    const w = h.w, gy = 214, k = 1.42, x = w * 0.27, on = cl((T - 1.0) / 0.15) * cl((3.1 - T) / 0.2), up = T > 3.35 && T < 6.15, sv = T - 5.0, push = sv > 0 ? Math.sin(cl(sv / 0.35) * Math.PI) * 13 : 0, bob = Math.sin(T * 2) * 0.8, hy = gy + bob;
    const mx = x + 60 * k, my = gy - 86 * k + bob + 6;
    loop(g, h, T, () => {
      [[0.60, 0, 1.45], [0.71, 0.3, 1.7], [0.83, 0.65, 1.5]].forEach(([fx, d, s], i) => { const a = T - 1.35 - d, X = w * fx + (a < 0 ? -a * 48 : 0); if (a > 2 || X > w + 50) return; shade(g, X, gy, 34, 0.5);
        g.save(); g.globalAlpha *= cl((2 - a) / 0.6); if (a > 0.6) { g.translate(X, gy); g.scale(1, 1 - 0.4 * sm((a - 0.6) / 0.5)); g.translate(-X, -gy); } bug(g, X, gy, s, a < 0.7 ? T * 9 + i : 2, -1, a > 0.3 ? '#080504' : BUG, a < 0.5 && EYE); g.restore();
        if (a > 0) for (let j = 0; j < 7; j++) { const f = (T * 1.8 + j / 7 + i * 0.3) % 1; glow(g, X - 18 + j * 6, gy - 6 - f * 34 * s, 15 * (1 - f * 0.6), f < 0.4 ? '255,190,90' : '255,100,30', cl((1.9 - a) / 0.5) * (1 - f) * 0.8); } });
      const hv = T - 3.6; if (hv > 0) { const X = sv < 0.12 ? Math.max(x + 158, w + 70 - hv * (w - x) / 2.0) : x + 158 + 95 * sm((sv - 0.12) / 0.5); shade(g, X, gy, 62, 0.55); g.save(); if (sv > 0.12) { g.translate(X, gy); g.rotate(0.16 * Math.sin(cl((sv - 0.12) / 0.6) * Math.PI)); g.translate(-X, -gy); } bug(g, X, gy, 3, sv > 0.12 ? 1 : T * 5, -1, BUG, EYE, true); g.restore(); }
      shade(g, x + 5, gy + 1, 92, 0.65);
      cut(g, 'legs4', x, gy, k); cut(g, 'hearth', x - on * 1.5, hy, k); if (!up) cut(g, 'shield0', x, hy, k);
      glow(g, mx, my, 9, '120,190,255', 0.9);
      if (on > 0) { const L = w * 0.5; for (let i = 0; i < 80; i++) { const r = rng(i * 7 + 3), q = (T * 2 + i / 80) % 1, d = r() * 2 - 1, X = mx + q * L * on, Y = my + Math.pow(q, 1.25) * (gy - my - 16) + d * q * 24; if (q > 0.7) smokePuff(g, X, Y - 12, 20 * q, 0.35 * on * (1 - q), '50,40,36'); glow(g, X, Y, 9 + 38 * q, q < 0.2 ? '255,226,150' : q < 0.55 ? '255,150,54' : '226,72,20', on * 0.5 * Math.min(1, (1 - q) * 2.4)); } glow(g, mx + 8, my, 42, '255,214,140', 0.8 * on); }
      if (up) { cut(g, 'shield1', x + push, hy, k); const px = x + 73 * k + push; [3.95, 4.4, 4.75].forEach((tt, i) => { const q = (T - tt + 0.5) / 0.5, Y1 = gy - (70 + i * 22) * 1.2, a = T - tt;
        if (q > 0 && q < 1) { const X = w + 12 + (px - w - 12) * q, Y = 150 + (Y1 - 150) * q - Math.sin(q * Math.PI) * 36; glow(g, X, Y, 14, '150,230,60', 1); glow(g, X, Y, 5, '240,255,200', 1); }
        if (a > 0 && a < 0.45) { glow(g, px, Y1, 36 * (1 - a), '190,255,120', 1 - a / 0.45); g.strokeStyle = 'rgba(200,255,120,' + (1 - a / 0.45) + ')'; g.lineWidth = 1.6; g.beginPath(); for (let j = 0; j < 7; j++) { const an = -1.3 + j * 0.42, r = 6 + a * 70; g.moveTo(px + Math.cos(an) * r * 0.6, Y1 + Math.sin(an) * r * 0.6); g.lineTo(px + Math.cos(an) * r, Y1 + Math.sin(an) * r); } g.stroke(); } });
        if (sv > 0.1 && sv < 0.6) { glow(g, px + 12, gy - 80, 60 * (1 - sv), '255,230,170', 1 - (sv - 0.1) / 0.5); for (let j = 0; j < 6; j++) smokePuff(g, px + sv * 90 + j * 6, gy - j * 13, 12 + sv * 26, 0.4 * (1 - sv / 0.6), '150,132,112'); } }
    });
  });
}

/* ---------- the option picker in the Loadout terminal's info column (loInfoHtml) ---------- */
function vehOptHtml(id) {
  const L = VEH_OPT[id]; if (!L || !isUnlocked(id)) return '';
  const on = vehOpt(id);
  return '<div class="t-panel flat slo-box veh-opt">' + TERM.div(id === 'walker' ? 'ARM WEAPON' : 'ROOF WEAPON') + '<div style="display:flex;gap:6px">' + L.map((o, i) => { const lk = o.id && !isUnlocked(o.id), sel = o === on;
    return '<button class="t-btn' + (sel ? ' amber' : '') + '" style="flex:1;min-width:0;padding:0 6px;height:34px;gap:6px;white-space:nowrap" data-nav data-vopt="' + id + ':' + i + '" data-tip="' + o.tip + '" aria-pressed="' + sel + '"><b>' + o.name.toUpperCase() + '</b>' + (lk ? TERM.cost(UNLOCK_COST[o.id], { sm: true }) : '') + '</button>'; }).join('') + '</div></div>';
}
function vehOptPick(key) { // a click: buy it first if it is locked, then fit it
  const [id, n] = key.split(':'), o = VEH_OPT[id] && VEH_OPT[id][n]; if (!o) return;
  const q = '[data-vopt="' + key + '"]', el = document.querySelector(q), had = el === document.activeElement;
  if (o.id && !isUnlocked(o.id)) { if (!TERM.spend(UNLOCK_COST[o.id], el)) return; SAVE.unlocked.push(o.id); AU.play('pickup'); TERM.toast(o.name + ' unlocked and fitted'); }
  else { AU.init(); AU.play('equip'); }
  SAVE.vopt = SAVE.vopt || {}; if (o.id) SAVE.vopt[id] = o.id; else delete SAVE.vopt[id];
  saveGame(); if (typeof loInfo === 'function') loInfo(true); if (had) document.querySelector(q)?.focus({ preventScroll: true });
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-vopt]'); if (b) vehOptPick(b.dataset.vopt); });
