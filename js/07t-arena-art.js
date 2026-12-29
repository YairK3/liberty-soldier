/* ===================== boss arenas: drawing (rules in 06f-arena.js; bake: tools/bake/p25/arena.js) =====================
   Sheets assets/painted/p25/ar-*, layouts in arena.json, loaded only on boss worlds (arenaFiles): `ar-x` for the 2.5D view (normals,
   height, glow, shadow; drawn with pl25Cell through the depth queue), `ar-x2` seen from above for the top-down view. Floors (the Warden
   seal and paving with the worm's furrows, the Tithe weighbridge and its junk) go into the ground tiles of both views: arenaGround, called
   by t25Decals (2.5D) and bakeTileRest (top-down). Cells: men 0-2 standing, 3-6 fallen by heading; thump 0 asleep, 1-6 the stroke,
   7 burnt out; scrap 0-2 stacked, 3-5 spilled; tank full, leaking, burst; rack stocked, empty. */
const ARART = { at: null, want: false, miss: null, top: 1e7 };
const ARART_SET = { worm: ['men', 'stub', 'thump', 'rack'], foundry: ['scrap', 'heap', 'tank', 'rack'] }, ARART_FLAT = { worm: ['seal', 'pave', 'fur'], foundry: ['plate', 'junk'] };
const ARART_GLOW = { men: 1, stub: 1, thump: 1, rack: 1, tank: 1 }; // sheets with a glow layer
function arenaFiles(w) {
  const A = w && w.arena, L = []; if (!A) return L;
  arenaLayouts();
  const lit = typeof lit25Enabled === 'function' && typeof GLX !== 'undefined' && GLX.on;
  for (const n of ARART_FLAT[A.kind]) L.push('p25/ar-' + n);
  for (const n of ARART_SET[A.kind]) if (V25.on) { L.push('p25/ar-' + n, 'p25/ar-' + n + '-s'); if (ARART_GLOW[n]) L.push('p25/ar-' + n + '-g'); if (lit) L.push('p25/ar-' + n + '-n', 'p25/ar-' + n + '-h'); } else L.push('p25/ar-' + n + '2', 'p25/ar-' + n + '2-s');
  return L;
}
function arenaLayouts() {
  if (ARART.want) return; ARART.want = true;
  fetch(PAINT.base + 'p25/arena.json?v=' + (window.__VER || 1)).then(r => r.ok ? r.json() : null).then(m => { if (!m) return; ARART.at = m; if (V25.on) pl25Add('arena', m); }).catch(() => {});
}
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'arena25', files: (b, w) => V25.on ? arenaFiles(w || G.world) : [] });
function arenaArtLoad() { if (paintOn()) for (const n of arenaFiles(G.world)) pimg(n); } // from arenaStart
function arImg(n) { return ARART.at && ARART.at[n] && paintOn() ? pimg('p25/' + n) : null; }
function arReady(...names) { let ok = true; for (const n of names) if (!arImg(n)) ok = false; return ok; }

/* ---------- into the ground tiles ---------- */
function arenaDress(A) { // what lies where: [sheet, cell, x, y, alpha], its own seeded stream
  if (A.dress) return A.dress;
  const L = A.dress = [], r = mulberry32((A.x * 31 + A.y) | 0), solid = A.stones.concat(A.items, A.lows), cell = a => ((Math.round(a / TAU * 12) % 6) + 6) % 6;
  if (A.kind === 'worm') {
    for (const [R, keep] of [[212, 0.92], [330, 0.72], [447, 0.5], [560, 0.34]]) { const n = Math.floor(TAU * R / 113), o = r(); for (let i = 0; i < n; i++) { if (r() > keep) continue; const a = (i + o) / n * TAU, k = (r() < keep ? (r() < 0.45 ? 0 : 1) : 2), R2 = R + (r() - 0.5) * 10; L.push(['ar-pave', k * 6 + cell(a), A.x + Math.cos(a) * R2, A.y + Math.sin(a) * R2, 1]); } }
    for (const q of A.items) if (q.k === 'thumper') { const a = Math.atan2(q.y - A.y, q.x - A.x); for (let d = 270; d < 400; d += 104) L.push(['ar-pave', (d < 300 ? 0 : 6) + cell(a + Math.PI / 2), A.x + Math.cos(a) * d, A.y + Math.sin(a) * d, 1]); } // a way to each thumper
    for (let k = 0; k < 3; k++) { let a = A.rot + 1.1 + k * TAU / 3 + r() * 0.5, d = 640, x = A.x + Math.cos(a) * d, y = A.y + Math.sin(a) * d, h = a + Math.PI + (k % 2 ? 0.55 : -0.55); // burrow scars: from the rim, round the seal
      for (let i = 0; i < 9 + k * 2; i++) { h += (k % 2 ? -1 : 1) * 0.13 + (r() - 0.5) * 0.12; x += Math.cos(h) * 74; y += Math.sin(h) * 74; if (d2(x, y, A.x, A.y) < 165 * 165 || !arenaClear(solid, x, y, 26)) { if (i < 3) continue; if (d2(x, y, A.x, A.y) < 165 * 165) break; continue; } L.push(['ar-fur', cell(h), x, y, 1]); } }
  } else {
    let n = 0; for (let i = 0; i < 400 && n < 34; i++) { const a = r() * TAU, d = 175 + Math.sqrt(r()) * 480, x = A.x + Math.cos(a) * d, y = A.y + Math.sin(a) * d; if (!arenaClear(solid, x, y, 34) || L.some(q => d2(q[2], q[3], x, y) < 72 * 72)) continue; L.push(['ar-junk', (r() * 12) | 0, x, y, 1]); n++; }
  }
  return L;
}
function arenaClear(S, x, y, pad) { return !S.some(q => d2(q.x, q.y, x, y) < (q.r + pad) ** 2); }
function arenaGround(w, g, near) {
  const A = w.arena; if (!A || !near(A.x, A.y, A.R + 120)) return;
  const blob = (x, y, R, rgb, a, k = 0.55) => { if (!near(x, y, R)) return; const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); q.addColorStop(k, 'rgba(' + rgb + ',' + a * 0.7 + ')'); q.addColorStop(1, 'rgba(' + rgb + ',0)'); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); };
  const r = mulberry32((A.x * 17 + A.y * 3) | 0), worm = A.kind === 'worm'; g.save();
  blob(A.x, A.y, A.R + 60, worm ? '66,56,48' : '58,60,66', worm ? 0.42 : 0.6, 0.7); // trodden, dusted ground
  for (let i = 0; i < 40; i++) { const a = r() * TAU, d = Math.sqrt(r()) * A.R, R = 40 + r() * 110, o = 0.1 + r() * (worm ? 0.16 : 0.24), c = worm ? (r() < 0.4 ? '104,92,78' : '20,16,14') : (r() < 0.3 ? '96,58,34' : '22,23,26'); blob(A.x + Math.cos(a) * d, A.y + Math.sin(a) * d, R, c, o); }
  const F = ARART_FLAT[A.kind].map(n => 'ar-' + n); if (!arReady(...F)) { ARART.miss = w; g.restore(); return; }
  const put = (n, i, x, y, al) => { const S = ARART.at[n], c = S.cells[i], im = pimg('p25/' + n), k = 1 / S.ppu; if (!near(x, y, Math.max(c[2], c[3]) * k)) return; g.globalAlpha = al; g.drawImage(im, c[0], c[1], c[2], c[3], x - c[4] * k, y - c[5] * k, c[2] * k, c[3] * k); g.globalAlpha = 1; };
  const D = arenaDress(A);
  if (worm) { for (const q of D) if (q[0] === 'ar-pave') { blob(q[2] + 5, q[3] - 2, 62, '12,10,9', 0.22); put(...q); } blob(A.x, A.y, 176, '10,8,7', 0.6, 0.8); put('ar-seal', 0, A.x, A.y, 1); for (let i = 0; i < 22; i++) { const a = r() * TAU, d = 90 + r() * 150; blob(A.x + Math.cos(a) * d, A.y + Math.sin(a) * d, 30 + r() * 55, r() < 0.3 ? '92,80,68' : '26,22,19', 0.34); } // ash blown over the slabs
    for (const q of D) if (q[0] === 'ar-fur') { blob(q[2], q[3], 66, '16,12,10', 0.4); put(...q); } }
  else { blob(A.x, A.y, 168, '8,9,11', 0.7, 0.8); put('ar-plate', 0, A.x, A.y, 1); for (const q of D) { blob(q[2] + 4, q[3], 50, '14,14,16', 0.42); put(...q); } }
  for (const q of A.stones.concat(A.lows, A.items)) blob(q.x, q.y, q.r * 2.3, '6,6,7', 0.5); // where they stand
  g.restore();
}

/* ---------- standing things ---------- */
function arName(q) { return q.k === 'thumper' ? 'thump' : q.k === 'tank' ? 'tank' : q.k === 'rack' ? 'rack' : (G.world.arena.kind === 'worm' ? (q.low ? 'stub' : 'men') : q.low ? 'heap' : 'scrap'); }
function thumperFrame(q) { if (q.dead) return 7; if (!(q.on > 0)) return 0; const k = 1 - q.beat / 0.8; return k < 0.12 ? 1 : k < 0.26 ? 2 : k < 0.44 ? 3 : k < 0.62 ? 4 : k < 0.9 ? 5 : 6; }
function arCell(q, nm) {
  if (nm === 'thump') return thumperFrame(q);
  if (nm === 'tank') return q.dead ? 2 : q.leak > 0 ? 1 : 0;
  if (nm === 'rack') return q.cd > 0 ? 1 : 0;
  if (nm === 'men') return q.down && arFall(q) >= 1 ? 3 + ((Math.round(q.fallA / TAU * 4) % 4 + 4) % 4) : q.v;
  if (nm === 'scrap') return q.down && arFall(q) >= 1 ? 3 + q.v : q.v;
  return q.v;
}
function arFall(q) { return q.down ? clamp((G.t - q.t0) / 0.55, 0, 1) : 0; }
function arTopple(q) { // tips the standing sprite over about its foot (upright frame, both views)
  const k = arFall(q), th = k * k * 1.35, s = Math.sin(th), c = Math.cos(th), u = V25.on ? V25.KY / V25.KZ : 4.6; // height shows KZ per unit, the ground KY
  ctx.transform(1, 0, -s * Math.cos(q.fallA) / (V25.on ? V25.KZ : 0.21), Math.max(0.12, c - s * Math.sin(q.fallA) * u), 0, 0);
}
function drawArenaThing(q) {
  const nm = arName(q), n = 'ar-' + nm, i = arCell(q, nm), fall = arFall(q), tip = fall > 0 && fall < 1;
  if (V25.on) {
    if (!pl25Hook(pl25Arena, q) && !PL25.shade) arPlain(q, nm); return;
  }
  const S = ARART.at && ARART.at[n + '2'], im = arImg(n + '2'), sh = arImg(n + '2') && pimg('p25/' + n + '2-s');
  if (!im || !sh) { arPlain(q, nm); return; }
  const c = S.cells[i], s = S.scells[i], k = 1 / S.ppu, ks = 1 / S.sppu; ctx.save(); ctx.translate(q.x, q.y);
  if (s && s[2] > 2 && !tip) ctx.drawImage(sh, s[0], s[1], s[2], s[3], -s[4] * ks, -s[5] * ks, s[2] * ks, s[3] * ks);
  if (tip) arTopple(q); ctx.drawImage(im, c[0], c[1], c[2], c[3], -c[4] * k, -c[5] * k, c[2] * k, c[3] * k);
  if (q.flash > 0 && !q.dead) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = q.flash * 5; ctx.drawImage(im, c[0], c[1], c[2], c[3], -c[4] * k, -c[5] * k, c[2] * k, c[3] * k); }
  ctx.restore();
}
const AR_H = { men: 165, scrap: 105, thump: 105, tank: 80, rack: 50, stub: 28, heap: 24 };
function pl25Arena(q) {
  const nm = arName(q), n = 'ar-' + nm, i = arCell(q, nm); if (!pl25Ok(n)) return false; const fall = arFall(q), tip = fall > 0 && fall < 1;
  pl25Begin(q.x, q.y); if (AR_H[nm] > 60 && !q.down) pl25Fade(q, q.x, q.y, q.r, AR_H[nm]);
  if (nm === 'thump') PL25.ga = q.on > 0 ? 0.7 + 0.5 * Math.max(0, 1 - (G.t - q.t0) * 3) : q.cd > 0 ? 0.1 : 0.55 + 0.25 * Math.sin(G.t * 2.4 + q.ph);
  if (nm === 'men' || nm === 'stub') PL25.ga = 0.35 + 0.15 * Math.sin(G.t * 1.3 + q.ph); if (nm === 'tank') PL25.ga = 0.7;
  if (q.flash > 0) PL25.fl = q.flash * 5; if (tip) { PL25.nh = false; PL25.ga = 0; if (!PL25.shade) arTopple(q); }
  pl25Cell(n, i); pl25End();
}
function arPlain(q, nm) { // while the sheets load: a plain solid shape
  const y = q.y + v25Lift(groundZ(q.x, q.y)); ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.ellipse(q.x + 8, y + 6, q.r * 1.1, q.r * 0.9, 0, 0, TAU); ctx.fill(); if (q.down) return;
  ctx.fillStyle = nm === 'tank' ? '#7f97a4' : nm === 'rack' ? '#667048' : G.world.arena.kind === 'worm' ? '#6b6252' : '#5b4a40'; ctx.beginPath(); ctx.arc(q.x, y, q.r, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.beginPath(); ctx.arc(q.x - q.r * 0.25, y - q.r * 0.3, q.r * 0.6, 0, TAU); ctx.fill();
}
if (V25.on) pl25Shadows('drawArenaThing');

function drawArena(vis) {
  const A = G.world.arena; if (!A || !A.clouds) return;
  if (ARART.miss === G.world && arReady(...ARART_FLAT[A.kind].map(n => 'ar-' + n))) { ARART.miss = null; gtStaleAll(); } // tiles baked before the art was in
  if (!vis(A.x, A.y, A.R + 200)) return;
  const at = q => q.y + v25Lift(groundZ(q.x, q.y));
  for (const c of A.clouds) if (vis(c.x, c.y, c.R)) { const k = Math.min(1, 0.35 + c.t * 2.2), a = Math.min(1, (c.T - c.t) / 1.5), R = c.R * k, y = at(c); ctx.globalAlpha = 0.5 * a; ctx.drawImage(softSprite('rgba(214,240,252,1)'), c.x - R, y - R, R * 2, R * 2); ctx.globalAlpha = 0.55 * a; ctx.strokeStyle = '#cfeeff'; ctx.lineWidth = 2; ctx.setLineDash([10, 12]); ctx.beginPath(); ctx.arc(c.x, y, R, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
  for (const r of A.rings) if (vis(r.x, r.y, r.r1)) { // the ground jumps: a dark trough behind a bright crest
    const k = r.t / r.T, R = 26 + (r.r1 - 26) * (1 - (1 - k) * (1 - k)), a = (1 - k) * (1 - k), col = r.cold ? '205,240,255' : r.hot ? '150,240,255' : '127,232,255', y = at(r);
    ctx.strokeStyle = 'rgba(0,0,0,' + 0.34 * a + ')'; ctx.lineWidth = 16 * (1 - k * 0.5); ctx.beginPath(); ctx.arc(r.x, y, Math.max(1, R - 11), 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(' + col + ',' + (r.hot || r.cold ? 0.85 : 0.6) * a + ')'; ctx.lineWidth = (r.hot ? 9 : 5) * (1 - k * 0.6); ctx.beginPath(); ctx.arc(r.x, y, R, 0, TAU); ctx.stroke();
  }
  for (const L of [A.lows, A.stones, A.items]) for (const q of L) if (vis(q.x, q.y, 170)) v25Put(drawArenaThing, q);
  const p = G.player, B = arenaBoss();
  for (const q of A.items) { const dd = d2(p.x, p.y, q.x, q.y);
    if (q.on > 0) { const y = at(q); ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(q.x, y, 44, 0, TAU); ctx.stroke(); ctx.strokeStyle = '#7fe8ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(q.x, y, 44, -Math.PI / 2, -Math.PI / 2 + TAU * q.on / ARENA.THUMP_ON); ctx.stroke(); }
    if (!p.dead && !(p.dropT > 0) && dd < (q.k === 'tank' ? 260 : 130) ** 2) V25.on ? V25Q.add(ARART.top + q.y, drawArenaLabel, q, dd) : A.lab.push(q, dd); }
  if (!V25.on) { for (let i = 0; i < A.lab.length; i += 2) drawArenaLabel(A.lab[i], A.lab[i + 1]); A.lab.length = 0; }
  if (B && B.brittle > 0 && !V25.on) { ctx.globalAlpha = 0.45; ctx.drawImage(softSprite('rgba(190,235,255,1)'), B.x - 120, B.y - 120, 240, 240); ctx.globalAlpha = 1; }
}
function drawArenaLabel(q, dd) {
  const near = dd < (q.r + 34) ** 2, B = arenaBoss(); let t = '', col = ARENA_COL[q.k];
  if (q.k === 'thumper') t = q.dead ? 'BURNT OUT' : q.on > 0 ? 'POUNDING ' + Math.ceil(q.on) + ' s' : q.cd > 0 ? 'CHARGING ' + Math.ceil(q.cd) + ' s' : near ? usePrompt() + ' START THUMPER' : 'WARDEN THUMPER';
  else if (q.k === 'rack') t = q.cd > 0 ? 'RESTOCKING ' + Math.ceil(q.cd) + ' s' : near ? usePrompt() + ' RESUPPLY' : 'SUPPLY RACK';
  else { if (q.dead) return; const hot = B && B.awake && arenaNear(B, q, ARENA.REACH); t = hot ? 'SHOOT THE TANK' : 'COOLANT TANK'; if (hot) col = '#ffffff'; }
  if (q.dead || q.cd > 0) col = '#9fb6c8'; const h = q.k === 'thumper' ? 122 : q.k === 'tank' ? 96 : 66;
  V25.on ? pl25Label(t, q.x, q.y, h, col, 12) : pobLabel(t, q.x, q.y - h * 0.21 - q.r - 10, col, 12);
}
function arenaLights(L, E) {
  const A = G.world.arena; if (!A || !A.clouds) return; const up = z => V25.on ? v25Lift(z) : -z * 0.21;
  for (const q of A.items) { const y = q.y;
    if (q.k === 'thumper') { if (q.dead || q.cd > 0) continue; const hit = q.on > 0 ? Math.max(0, 1 - (G.t - q.t0) * 2.6) : 0, a = q.on > 0 ? 0.55 + 0.45 * hit : 0.26 + 0.08 * Math.sin(G.t * 2.4 + q.ph); L(q.x, y, q.on > 0 ? 210 + 90 * hit : 110, '110,225,255', a); if (!V25.on) E(q.x, y + up(92), 26 + 14 * hit, '110,225,255', a * 0.6); }
    else if (q.k === 'tank') { if (!q.dead) { L(q.x, y + 12, 95, '150,215,255', 0.34); if (!V25.on) E(q.x, y + 16, 15, '150,215,255', 0.35); } }
    else L(q.x, y, 80, q.cd > 0 ? '255,90,70' : '190,255,150', 0.3); }
  if (A.kind === 'worm') { L(A.x, A.y, 210, '90,190,215', 0.16); for (const q of A.stones) if (!q.down) L(q.x, q.y + 26, 70, '90,190,215', 0.2); }
  for (const c of A.clouds) L(c.x, c.y, c.R * 1.3, '190,230,255', 0.4 * Math.min(1, (c.T - c.t) / 1.5));
}
