/* ===================== side objectives: how they look, in both views (rules: 06h-sides.js) =====================
   Masts, prisoners, the ship, barrels and samples come from baked sheets; fuel tanks, the crust and the hole are drawn once into small
   canvases (siteCv, 06h-sites-art). Everything that stands goes through v25Put. */
const SDART = { reg: false };
function sdReg() { if (!SDART.reg && typeof pl25Shadows === 'function') { SDART.reg = true; pl25Shadows('sdDrawBit', 'sdDrawDrum', 'sdDrawLoot', 'sdDrawMast', 'sdDrawMan'); } }
const sdSee = (x, y, m) => inView(x, y, m || 80);
/* an upright picture standing on the ground: canvas origin = its foot */
function sdUp(key, S, fn, x, y, k = 1, flip) { const c = siteCv(key, S, fn); ctx.save(); v25Up(ctx, x, y, groundZ(x, y)); if (flip) ctx.scale(-1, 1); ctx.drawImage(c, -S / 2 * k, -S / 2 * k, S * k, S * k); ctx.restore(); }

/* ---------- fuel depot ---------- */
function sdTankCv(g, dead) { // a standing fuel tank seen from 55 degrees: foot at 0, 0
  const r = 25, ry = 20, h = dead ? 15 : 52, body = dead ? ['#4a423c', '#26211e', '#0d0b0a'] : ['#a8946c', '#6d5a3c', '#1f1710'];
  siteShade(g, 9, 7, 40, 27, 0.6);
  let d = g.createLinearGradient(-r, 0, r, 0); d.addColorStop(0, body[1]); d.addColorStop(0.22, body[0]); d.addColorStop(0.55, body[1]); d.addColorStop(1, body[2]);
  g.fillStyle = d; g.beginPath(); g.moveTo(-r, -h); if (dead) for (let i = 1; i < 12; i++) g.lineTo(-r + i / 12 * 2 * r, -h + Math.sin(i * 7.3) * 6 - 2); g.lineTo(r, -h); g.lineTo(r, 0); g.ellipse(0, 0, r, ry, 0, 0, Math.PI); g.closePath(); g.fill();
  g.save(); g.clip();
  if (!dead) {
    for (const [y, c, w] of [[-h + 14, '#6e2a1c', 8], [-9, 'rgba(30,18,10,.5)', 1.2], [-27, 'rgba(30,18,10,.5)', 1.2]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(0, y, r, ry, 0, 0, Math.PI); g.stroke(); }
    g.strokeStyle = 'rgba(255,230,180,.35)'; g.lineWidth = 0.8; for (const y of [-7.6, -25.6]) { g.beginPath(); g.ellipse(0, y, r, ry, 0, 0.6, Math.PI); g.stroke(); }
    for (let i = 0; i < 30; i++) { const x = -r + (i * 17.3 % 50), y = -h + 16 + (i * 11.9 % 46), l = 6 + i * 5 % 19, q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, 'rgba(92,40,16,.6)'); q.addColorStop(1, 'rgba(92,40,16,0)'); g.fillStyle = q; g.fillRect(x, y, 1.4 + i % 3, l); } // rust
    d = g.createLinearGradient(0, -6, 0, 20); d.addColorStop(0, 'rgba(12,9,7,0)'); d.addColorStop(1, 'rgba(12,9,7,.75)'); g.fillStyle = d; g.fillRect(-r, -8, 2 * r, 30); g.fillStyle = '#c99a35'; g.beginPath(); g.moveTo(-8, -9); g.lineTo(0, -23); g.lineTo(8, -9); g.closePath(); g.fill(); g.fillStyle = '#2a1a0c'; g.beginPath(); g.ellipse(0, -13, 2.4, 3.6, 0, 0, TAU); g.fill();
  } else for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(255,120,40,' + (0.12 + (i % 3) * 0.08) + ')'; g.fillRect(-20 + i * 4.6, -8 + (i * 5 % 9), 2, 5); }
  g.restore();
  d = g.createLinearGradient(-r, -h - ry, r, -h + ry); if (dead) { d.addColorStop(0, '#050404'); d.addColorStop(1, '#2c2420'); } else { d.addColorStop(0, '#c4b088'); d.addColorStop(0.5, '#7d6a48'); d.addColorStop(1, '#3f3322'); }
  g.fillStyle = d; g.beginPath(); g.ellipse(0, -h, dead ? r - 3 : r, dead ? ry - 4 : ry, 0, 0, TAU); g.fill(); if (dead) return;
  g.strokeStyle = 'rgba(255,244,220,.6)'; g.lineWidth = 0.9; g.beginPath(); g.ellipse(0, -h, r - 0.5, ry - 0.5, 0, Math.PI * 0.95, Math.PI * 1.7); g.stroke();
  g.strokeStyle = 'rgba(60,34,14,.6)'; g.beginPath(); g.ellipse(0, -h, r - 5, ry - 4, 0, 0, TAU); g.stroke();
  siteShade(g, 5, -h + 1, 8, 6, 0.5); d = g.createLinearGradient(-3, -h - 9, 7, -h); d.addColorStop(0, '#c9c4ba'); d.addColorStop(1, '#4a443c'); g.fillStyle = d; g.beginPath(); g.ellipse(3, -h - 4, 5.5, 4.4, 0, 0, TAU); g.fill(); g.fillRect(-2.5, -h - 4, 11, 4);
  g.strokeStyle = '#8e2f1f'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(3, -h - 6, 3.4, 2.6, 0, 0, TAU); g.stroke();
  g.strokeStyle = '#3b2a18'; g.lineWidth = 1.3; g.beginPath(); for (const x of [15, 20]) { g.moveTo(x, -h + 9); g.lineTo(x, 13 - (x - 15) * 0.6); } for (let y = -h + 12; y < 10; y += 6) { g.moveTo(15, y); g.lineTo(20, y - 0.5); } g.stroke(); // ladder
}
function sdTankTop(g, dead) { // from straight above
  siteShade(g, 9, 11, 34, 32, 0.6); const r = 25, d = g.createLinearGradient(-r, -r, r, r); if (dead) { d.addColorStop(0, '#0a0807'); d.addColorStop(1, '#3a302a'); } else { d.addColorStop(0, '#c4b088'); d.addColorStop(0.5, '#75603f'); d.addColorStop(1, '#2c2114'); }
  g.fillStyle = d; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); if (dead) { g.strokeStyle = '#5a4c42'; g.lineWidth = 2; g.stroke(); return; }
  g.strokeStyle = '#8e2f1f'; g.lineWidth = 3.4; g.beginPath(); g.arc(0, 0, r - 5, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(255,238,200,.7)'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, r - 0.6, Math.PI * 0.9, Math.PI * 1.65); g.stroke();
  g.strokeStyle = 'rgba(50,28,12,.45)'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.moveTo(Math.cos(a) * 8, Math.sin(a) * 8); g.lineTo(Math.cos(a) * 17, Math.sin(a) * 17); } g.stroke();
  siteShade(g, 2, 3, 9, 9, 0.5); const e = g.createLinearGradient(-6, -6, 6, 6); e.addColorStop(0, '#d5d0c6'); e.addColorStop(1, '#4a443c'); g.fillStyle = e; g.beginPath(); g.arc(0, 0, 6.5, 0, TAU); g.fill(); g.strokeStyle = '#8e2f1f'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, 3.6, 0, TAU); g.stroke();
}
function sdDrawTank(t, D) {
  const dead = t.gone, n = dead ? 'x' : ''; if (V25.on) { const f = v25Fade(t, t.x, t.y, 25, 60); ctx.save(); ctx.globalAlpha *= f; sdUp('tank' + n, 160, g => sdTankCv(g, dead), t.x, t.y); ctx.restore(); } else siteCvPut('tanktop' + n, 90, g => sdTankTop(g, dead), t.x, t.y);
  if (!dead && D.heat >= 0) siteLamp(t.x, t.y, V25.on ? 48 : 0, '255,110,40', 44, 0.35 + 0.3 * Math.sin(G.t * 23 + t.x));
}
function sdDrawBit(b) { siteP25('prop-barrels', pl25Yaw(b.a, 8), b.x, b.y) || PL25.shade || siteCvPut('barrels', 64, siteBarrels, b.x, b.y); }
function sdDrumCv(g) { // one drum lying on its side, leaking
  siteShade(g, 3, 5, 19, 11, 0.6); const d = g.createLinearGradient(0, -9, 0, 9); d.addColorStop(0, '#f0a060'); d.addColorStop(0.3, '#c2521f'); d.addColorStop(1, '#451507'); g.fillStyle = d; g.beginPath(); g.moveTo(-12, -8); g.lineTo(11, -8); g.ellipse(11, 0, 4, 8, 0, -Math.PI / 2, Math.PI / 2); g.lineTo(-12, 8); g.ellipse(-12, 0, 4, 8, 0, Math.PI / 2, Math.PI * 1.5); g.fill();
  g.strokeStyle = 'rgba(40,12,4,.6)'; g.lineWidth = 1.2; for (const x of [-5, 4]) { g.beginPath(); g.ellipse(x, 0, 4, 8, 0, -Math.PI / 2, Math.PI / 2); g.stroke(); } g.strokeStyle = 'rgba(255,225,190,.7)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-11, -7.4); g.lineTo(10, -7.4); g.stroke();
  const e = g.createLinearGradient(-16, -8, -8, 8); e.addColorStop(0, '#e2874a'); e.addColorStop(1, '#5a1d0a'); g.fillStyle = e; g.beginPath(); g.ellipse(-12, 0, 4, 8, 0, 0, TAU); g.fill(); g.fillStyle = '#1a0d06'; g.beginPath(); g.arc(-12.5, 3, 1.6, 0, TAU); g.fill();
}
function sdDrawDrum(o, D) {
  if (PL25.shade) return; const p = G.player;
  if (o.carried) { ctx.save(); const x = p.x - Math.cos(p.ang) * 15, y = p.y - Math.sin(p.ang) * 15; if (V25.on) { v25Up(ctx, x, y, groundZ(x, y)); ctx.translate(0, -26 * V25.KZ); } else { ctx.translate(x, y); ctx.rotate(p.ang + Math.PI / 2); } ctx.drawImage(siteCv('drum', 48, sdDrumCv), -22, -22, 44, 44); ctx.restore(); return; }
  sdUp('drum', 48, sdDrumCv, o.x, o.y, 1.15); if (o.set || !sdLive(D)) return; const pu = 0.5 + 0.5 * Math.sin(G.t * 4); siteRing(o.x, o.y, 24 + pu * 4, 'rgba(255,170,90,' + (0.4 + 0.4 * pu) + ')', 2); if (siteSee(o, 360)) siteText(siteSee(o, 46) ? usePrompt() + ' PICK UP' : 'LEAKING DRUM', o.x, o.y, 24, 34, SD.col.depot);
}
function depotDraw(w, vis) {
  sdReg(); const D = w.depot, T = D.trail, o = D.drum;
  if (T.length > 1 && (vis(D.x, D.y, 1200) || !D.lit)) { ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
    for (const [c, l, off] of [['rgba(10,7,5,.55)', 13, 0], ['rgba(24,15,9,.9)', 8, 0], ['rgba(255,190,120,.5)', 1.6, -2]]) { ctx.strokeStyle = c; for (let i = 1; i < T.length; i++) { const a = T[i - 1], b = T[i]; if (!vis(b.x, b.y, 40) || off && D.lit && i > D.lo && i < D.hi) continue; ctx.lineWidth = l * (0.75 + b.s * 0.5); ctx.beginPath(); ctx.moveTo(a.x, siteUp(a.x, a.y, 0) + off); ctx.lineTo(b.x, siteUp(b.x, b.y, 0) + off); ctx.stroke(); } }
    ctx.restore(); if (D.st === 'set' && !D.lit) { const u = (G.t * 9) % T.length, i = T.length - 1 - (u | 0), q = T[i]; if (vis(q.x, q.y, 30)) siteLamp(q.x, q.y, 4, '255,180,90', 20, 0.8); } }
  if (vis(D.x, D.y, 260)) { for (const t of D.tanks) v25Put(sdDrawTank, t, D); if (!D.bits) D.bits = [{ x: D.x - 96, y: D.y + 6, a: 0.6 }, { x: D.x + 98, y: D.y + 28, a: 2.4 }]; if (!D.blown) for (const b of D.bits) v25Put(sdDrawBit, b); }
  if (sdLive(D) && !D.blown && (o.carried || vis(o.x, o.y, 60)) && !(o.set && D.lit)) v25Put(sdDrawDrum, o.carried ? Object.assign(o, { y: G.player.y + (Math.sin(G.player.ang) < 0 ? 1 : -1) }) : o, D);
}
function depotAir(w, vis) { // black smoke over the ruin for the rest of the mission
  const D = w.depot; if (D.st !== 'won' || !vis(D.x + 110, D.y - 120, 420)) return; siteSmokeAt({ k: 'hold', x: D.x, y: D.y, bits: [D] }, ['rgba(18,16,16,.85)', 17]);
}
function depotMarks(w) {
  const D = w.depot; if (!sdLive(D) || !D.lit && D.heat < 0 || D.st === 'won') return; const x = w2sx(D.x), y = w2sy(D.y, groundZ(D.x, D.y)), R = SD.DEPOT_R * SCALE, hot = D.heat >= 0, a = hot ? 0.55 + 0.35 * Math.sin(G.t * 14) : 0.4;
  ctx.save(); ctx.strokeStyle = 'rgba(255,80,50,' + a + ')'; ctx.fillStyle = 'rgba(255,60,40,' + a * 0.16 + ')'; ctx.lineWidth = 3; ctx.setLineDash([14, 10]); ctx.beginPath(); ctx.ellipse(x, y, R, R * V25.KY, 0, 0, TAU); ctx.fill(); ctx.stroke(); ctx.restore();
  if (hot) evLabel('BLAST IN ' + Math.ceil(D.heat), D.x, D.y, 110, '#ff8a5a');
}
function depotLights(w, L, E) { const D = w.depot; if (D.lit && !D.blown) for (const i of [D.lo, D.hi]) { const q = D.trail[i]; if (q) { L(q.x, q.y, 150, '255,150,60', 0.7); E(q.x, siteUp(q.x, q.y, 10), 22, '255,160,70', 1); } } if (D.heat >= 0 && !D.blown) L(D.x, D.y, 340, '255,110,40', 0.7); else if (D.st === 'won') L(D.x, D.y, 260, '255,120,50', 0.35 + 0.08 * Math.sin(G.t * 9)); else L(D.x, D.y, 150, '255,190,110', 0.25); }

/* ---------- hoard ---------- */
function sdRough(g, r, seed, k) { g.beginPath(); for (let i = 0; i <= 44; i++) { const a = i / 44 * TAU, q = r * (1 + k * (Math.sin(a * 5 + seed) * 0.5 + Math.sin(a * 11 + seed * 2) * 0.35 + Math.sin(a * 17) * 0.15)); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); }
function sdCrustCv(g, pal) { // dry plates over nothing
  const R = SD.HOARD_R, fr = pal.deco === 'frost', c0 = hexRgb(pal.pebble), c1 = fr ? [150, 160, 172] : hexRgb(pal.ground), [r0, g0, b0] = c0.map((v, i) => v * 0.45 + c1[i] * 0.55), col = (m, a) => 'rgba(' + [r0, g0, b0].map(v => Math.min(255, v * m) | 0).join() + ',' + a + ')', rnd = mulberry32(77);
  const d = g.createRadialGradient(-16, -22, 6, 0, 0, R * 1.04); d.addColorStop(0, col(1.35, 0.95)); d.addColorStop(0.62, col(1.0, 0.8)); d.addColorStop(0.86, col(0.75, 0.45)); d.addColorStop(1, col(0.6, 0)); g.fillStyle = d; sdRough(g, R * 1.02, 3, 0.06); g.fill();
  for (let i = 0; i < 260; i++) { const a = rnd() * TAU, q = Math.sqrt(rnd()) * R * 0.96, x = Math.cos(a) * q, y = Math.sin(a) * q, s = 0.8 + rnd() * 2.6; g.fillStyle = col(0.45, 0.35); g.beginPath(); g.arc(x + 0.8, y + 1, s, 0, TAU); g.fill(); g.fillStyle = col(1.1 + rnd() * 0.6, 0.7); g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill(); }
  const b = g.createLinearGradient(-R, -R, R, R); b.addColorStop(0, 'rgba(255,240,210,.22)'); b.addColorStop(0.5, 'rgba(0,0,0,0)'); b.addColorStop(1, 'rgba(0,0,0,.18)'); g.fillStyle = b; sdRough(g, R * 0.8, 3, 0.1); g.fill(); g.lineJoin = 'round'; for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + rnd() * 0.4, q = R * (0.62 + rnd() * 0.2), x = Math.cos(a) * q, y = Math.sin(a) * q, s = 12 + rnd() * 12, P = [0, 1, 2, 3, 4].map(j => { const u = j / 5 * TAU + rnd() * 0.6; return [x + Math.cos(u) * s, y + Math.sin(u) * s * 0.8]; }); for (const [o, c] of [[2.5, 'rgba(0,0,0,.3)'], [-1, col(1.55, 0.6)], [0, col(1.02, 0.9)]]) { g.fillStyle = c; g.beginPath(); P.forEach(k => g.lineTo(k[0] + o, k[1] + o)); g.closePath(); g.fill(); } }
}
const SD_CRACKS = (() => { const rnd = mulberry32(911), out = []; for (let i = 0; i < 26; i++) { let a = i / 26 * TAU * 3 + rnd(), r = i < 13 ? 8 + rnd() * 20 : 40 + rnd() * 30, x = Math.cos(a) * r, y = Math.sin(a) * r; const P = [[x, y]]; for (let k = 0; k < 6; k++) { a += (rnd() - 0.5) * 1.3; const l = 10 + rnd() * 10; x += Math.cos(a) * l; y += Math.sin(a) * l; if (Math.hypot(x, y) > 112) break; P.push([x, y]); } out.push(P); } return out; })();
function sdHoleCv(g, pal) { // a shaft: on the tilted view its far (upper) wall shows
  const R = SD.HOARD_R, [r0, g0, b0] = hexRgb(pal.pebble), col = m => 'rgb(' + [r0, g0, b0].map(v => Math.min(255, v * m) | 0).join() + ')', dy = V25.on ? 30 : 7;
  siteShade(g, 0, 0, R * 1.3, R * 1.3, 0.75); let d = g.createLinearGradient(-R, -R, R, R); d.addColorStop(0, col(1.3)); d.addColorStop(1, col(0.55)); g.fillStyle = d; sdRough(g, R * 1.04, 3, 0.08); g.fill();
  g.save(); sdRough(g, R * 0.97, 3, 0.09); g.clip(); d = g.createLinearGradient(0, -R, 0, R); d.addColorStop(0, col(0.8)); d.addColorStop(0.25, col(0.3)); d.addColorStop(0.5, '#050403'); g.fillStyle = d; g.fillRect(-R * 1.2, -R * 1.2, R * 2.4, R * 2.4);
  for (let k = 1; k < 5; k++) { g.strokeStyle = k % 2 ? 'rgba(0,0,0,.4)' : 'rgba(255,225,180,.16)'; g.lineWidth = 3; g.save(); g.translate(0, dy * k * 0.55); sdRough(g, R * (1 - k * 0.03), 3 + k, 0.09); g.stroke(); g.restore(); }
  g.fillStyle = '#030202'; g.save(); g.translate(0, dy * 1.5); sdRough(g, R * 0.86, 5, 0.12); g.fill(); g.restore(); g.restore();
  g.strokeStyle = 'rgba(255,240,215,.35)'; g.lineWidth = 1.6; g.beginPath(); g.arc(0, 0, R * 1.02, Math.PI * 0.8, Math.PI * 1.75); g.stroke();
}
function sdFlat(c, x, y, S, k = 1) { ctx.drawImage(c, x - S / 2 * k, siteUp(x, y, 0) - S / 2 * k, S * k, S * k); }
function sdDrawLoot(q, H) {
  const z = 3 + 2 * Math.sin(G.t * 2.4 + q.x), col = q.k === 'r' ? '255,120,230' : q.k === 'c' ? '255,215,110' : q.k === 'nap' ? '255,140,60' : '150,255,170'; if (!PL25.shade) siteLamp(q.x, q.y, 8, col, 26, 0.6 + 0.2 * Math.sin(G.t * 3 + q.y));
  if (q.k === 'c' || q.k === 'r') siteP25('kit-samples', q.k === 'r' ? 1 : 0, q.x, q.y, { z, k: 1.6 }) || PL25.shade || ppMisc(ctx, q.k === 'r' ? 'sampler' : 'samplec', q.x, q.y, 1.5);
  else if (q.k === 'nap') siteP25('kit-beacon', 0, q.x, q.y, { k: 1.4, col: '#ff8a3a' }) || PL25.shade || ppMisc(ctx, 'beacon', q.x, q.y, 1.3); else siteP25('kit-supply', 0, q.x, q.y, { k: 1.3 }) || PL25.shade || ppMisc(ctx, 'supply0', q.x, q.y, 1.2);
}
function hoardDraw(w, vis) {
  sdReg(); const H = w.hoard; if (!vis(H.x, H.y, 220)) return; const n = w.pal.deco || 'x', dead = !sdLive(H);
  if (dead) { sdFlat(siteCv('hole-' + n + V25.on, 320, g => sdHoleCv(g, w.pal)), H.x, H.y, 320, 0.6 + 0.4 * H.fall); return; }
  const sh = H.warn > 0 ? rand(-2, 2) : 0; sdFlat(siteCv('crust-' + n, 260, g => sdCrustCv(g, w.pal)), H.x + sh, H.y, 260);
  const f = 1 - Math.max(0, H.s) / 100, y0 = siteUp(H.x, H.y, 0); ctx.save(); ctx.translate(H.x + sh, y0); ctx.lineJoin = ctx.lineCap = 'round';
  for (const [c, l] of [['rgba(8,5,3,.8)', 1.2 + f * 6], ['rgba(255,130,50,' + (0.1 + f * 0.7) + ')', 0.3 + f * 1.8]]) { ctx.strokeStyle = c; ctx.lineWidth = l; ctx.beginPath(); SD_CRACKS.forEach((P, i) => { if (i / SD_CRACKS.length > 0.3 + f) return; const m = Math.max(2, Math.ceil(P.length * Math.min(1, 0.45 + f))); P.slice(0, m).forEach((q, j) => (j ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); }); ctx.stroke(); }
  ctx.restore(); evRing(H.x, H.y, SD.HOARD_R, H.took && H.s < 35 ? '#ff5a3a' : SD.col.hoard, H.took ? 0.5 : 0.3, H.took ? Math.max(0, H.s) / 100 : null);
  for (const q of H.loot) if (!q.taken) v25Put(sdDrawLoot, q, H);
}
function hoardMarks(w) { const H = w.hoard; if (sdLive(H) && sdSee(H.x, H.y, 100)) { if (H.took && H.s < 35 && Math.sin(G.t * 16) > -0.3) evLabel('GET OUT', H.x, H.y - SD.HOARD_R, 30, '#ff6a4a'); else if (!H.took) evLabel('HOARD', H.x, H.y - SD.HOARD_R, 24, SD.col.hoard); } }
function hoardLights(w, L, E) { const H = w.hoard; if (sdLive(H)) { L(H.x, H.y, 210, '255,205,110', 0.4); for (const q of H.loot) if (!q.taken) E(q.x, siteUp(q.x, q.y, 9), 8, q.k === 'r' ? '255,120,230' : '255,205,110', 0.6); } }

/* ---------- bounty ---------- */
function bountyDraw(w, vis) {
  const B = w.bounty, a = B.a; if (B.st !== 'here' || !a || !vis(a.x, a.y, 90)) return; const y = siteUp(a.x, a.y, 0), R = a.r * 1.9;
  ctx.save(); ctx.translate(a.x, y); ctx.rotate(G.t * 0.9); ctx.strokeStyle = 'rgba(255,70,50,.75)'; ctx.lineWidth = 2.4; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, R, i * Math.PI / 2 + 0.25, i * Math.PI / 2 + 1.2); ctx.stroke(); } ctx.restore();
  if (Math.random() < 0.05) { const q = part(a.x + rand(-6, 6), a.y + rand(-6, 6), rand(-10, 10), -rand(8, 24), rand(0.6, 1), rand(5, 8), 'rgba(30,8,8,.45)', 0.96, 10); q.kind = 3; }
}
function bountyMarks(w) {
  const B = w.bounty, a = B.a; if (B.st !== 'here' || !a || a.hp <= 0) return; const h = 40 + a.r * 2, x = w2sx(a.x), y = w2sy(a.y, V25.on ? groundZ(a.x, a.y) + h : 0) - (V25.on ? 0 : h * 0.55 * SCALE); if (x < 0 || y < 0 || x > VW || y > VH) return; const W = 92, f = clamp(a.hp / a.max, 0, 1);
  ctx.save(); ctx.textAlign = 'center'; ctx.font = '800 15px "Barlow Condensed", sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,8,10,.8)'; ctx.fillStyle = '#ffd0c8'; ctx.strokeText(B.who.toUpperCase(), x, y - 7); ctx.fillText(B.who.toUpperCase(), x, y - 7);
  ctx.fillStyle = 'rgba(8,8,10,.75)'; ctx.fillRect(x - W / 2 - 1, y - 1, W + 2, 7); const g = ctx.createLinearGradient(x - W / 2, 0, x + W / 2, 0); g.addColorStop(0, '#ff3b2a'); g.addColorStop(1, '#ff9a5a'); ctx.fillStyle = g; ctx.fillRect(x - W / 2, y, W * f, 5);
  ctx.fillStyle = '#fff'; for (let i = B.round; i < 2; i++) ctx.fillRect(x - W / 2 + W * (i ? 0.3 : 0.64), y - 2, 2, 9); ctx.restore(); // where it will break off
}

/* ---------- masts ---------- */
const sdMastTop = o => (V25.on ? siteUp(o.x, o.y, 105) : o.y - 5);
function sdDrawMast(o, T) {
  const live = o.on || T.st === 'won', cur = T.cur === o, sp = live ? G.t * 1.8 : cur ? G.t * (1 + o.prog * 6) : o.n;
  let ok = false; if (V25.on && P25.on && PL25.ready && pl25Ok('prop-mast', 'prop-dish')) { ok = true; pl25Begin(o.x, o.y); pl25Fade(o, o.x, o.y, 22, 90); pl25Cell('prop-mast', 0, 0, 0, 0, null, 0.68); pl25Cell('prop-dish', pl25Yaw(sp, 32), 0, 0, 0, null, 0.68); pl25End(); }
  if (PL25.shade) return; if (!ok) { const b = pob('mastbase'), d = pob('mastdish'); if (b) pobImg(ctx, b, o.x, o.y, 80, 72); if (d) pobAng(ctx, d, POBJ.mastdish, sp, o.x, o.y - 4, 46); }
  const ty = sdMastTop(o), rgb = live ? '120,255,160' : o.flash > 0 ? '255,90,60' : cur ? '255,240,160' : '143,220,255', beat = (G.t * 1.7) % 4; // the lamps blink one after the other: count them
  for (let i = 0; i < o.n; i++) { const x = o.x + (i - (o.n - 1) / 2) * 15, y = ty - 22, on = live || cur || (beat > i * 0.55 && beat < 2.9); ctx.fillStyle = 'rgba(8,12,16,.85)'; ctx.beginPath(); ctx.arc(x, y, 5.6, 0, TAU); ctx.fill(); ctx.fillStyle = 'rgba(' + rgb + ',' + (on ? 1 : 0.22) + ')'; ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill(); if (on) siteLampAt(x, y, rgb, 14, 0.7); }
  if (live) siteLampAt(o.x, ty, '143,220,255', 26 + 6 * Math.sin(G.t * 17 + o.n), 0.8);
  if (!live && siteSee(o, 330)) siteText(cur ? 'TUNING' : siteSee(o, 58) ? usePrompt() + ' TUNE' : 'MAST ' + o.n, o.x, o.y, 44, 140, SD.col.triangle);
}
function triDraw(w, vis) {
  sdReg(); const T = w.triangle, m = T.m; if (!vis(T.x, T.y, 420)) return;
  if (T.st === 'won') { ctx.save(); ctx.beginPath(); for (const o of m) ctx.lineTo(o.x, siteUp(o.x, o.y, 0)); ctx.closePath(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(90,180,255,' + (0.05 + 0.07 * T.beam) + ')'; ctx.fill(); ctx.strokeStyle = 'rgba(140,215,255,.5)'; ctx.lineWidth = 2; ctx.setLineDash([16, 10]); ctx.lineDashOffset = -G.t * 40; ctx.stroke(); ctx.restore(); }
  for (const o of m) { if (T.cur === o) pl25Prog(o.x, o.y, 30, o.prog, SD.col.triangle, 5); else if (!o.on && T.st !== 'won' && T.k + 1 === o.n && T.seen) evRing(o.x, o.y, 34 + 4 * Math.sin(G.t * 5), SD.col.triangle, 0.6); v25Put(sdDrawMast, o, T); }
}
function sdBolt(x0, y0, x1, y1, amp, w, a) { ctx.beginPath(); ctx.moveTo(x0, y0); const n = 14, dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1; for (let i = 1; i < n; i++) { const o = rand(-amp, amp); ctx.lineTo(x0 + dx * i / n - dy / l * o, y0 + dy * i / n + dx / l * o); } ctx.lineTo(x1, y1); ctx.strokeStyle = 'rgba(90,170,255,' + a * 0.4 + ')'; ctx.lineWidth = w * 4; ctx.stroke(); ctx.strokeStyle = 'rgba(225,245,255,' + a + ')'; ctx.lineWidth = w; ctx.stroke(); }
function triAir(w, vis) {
  const T = w.triangle; if (!T.k || !vis(T.x, T.y, 520)) return; const L = T.m.slice().sort((a, b) => a.n - b.n), won = T.st === 'won'; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) { const a = L[i], b = L[(i + 1) % 3]; if (a.on && b.on && (i < 2 || won)) sdBolt(a.x, sdMastTop(a), b.x, sdMastTop(b), won ? 7 * T.beam + 2 : 5, won ? 1.2 + T.beam * 1.6 : 1.4, won ? 0.45 + T.beam * 0.5 : 0.75); }
  ctx.restore();
}
function triLights(w, L, E) { const T = w.triangle; for (const o of T.m) { L(o.x, o.y, o.on ? 210 : 110, '143,220,255', o.on ? 0.55 : 0.3); if (o.on) E(o.x, sdMastTop(o), 20, '143,220,255', 0.9); } if (T.st === 'won') L(T.x, T.y, 330, '110,190,255', 0.2 + 0.25 * T.beam); }

/* ---------- prisoners ---------- */
function sdDrawMan(c) { drawColonist(c); }
function capDraw(w, vis) {
  sdReg(); const K = w.captives; if (!K.men) return; const see = K.men.filter(c => !c.out && vis(c.x, c.y, 60));
  if (K.st === 'march') evtArrows({ x0: K.x, y0: K.y, ang: K.ang, len: K.L + 40, half: 40 }, K.s, SD.col.captives, 0.35);
  if (sdLive(K) && vis(K.sx, K.sy, 140)) { evRing(K.sx, K.sy, 70, '#ff7a4a', 0.55); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.78, x = K.sx + Math.cos(a) * 70, y = K.sy + Math.sin(a) * 70, on = Math.sin(G.t * 6 - i) > 0; const c = siteCv('capstud', 24, g => { siteShade(g, 2, 3, 9, 8, 0.6); const d = g.createLinearGradient(-6, -6, 6, 6); d.addColorStop(0, '#a4acb4'); d.addColorStop(1, '#23272c'); g.fillStyle = d; g.beginPath(); g.arc(0, 0, 6, 0, TAU); g.fill(); g.fillStyle = '#ff7a4a'; g.beginPath(); g.arc(0, 0, 2.6, 0, TAU); g.fill(); }); sdFlat(c, x, y, 24); if (on) siteLamp(x, y, 2, '255,110,60', 18, 0.9); } }
  if (sdLive(K)) for (let i = 1; i < K.men.length; i++) { const a = K.men[i - 1], b = K.men[i]; if (a.out || b.out || !vis(a.x, a.y, 60)) continue; const z = V25.on ? 24 : 0, y0 = siteUp(a.x, a.y, z), y1 = siteUp(b.x, b.y, z); ctx.lineCap = 'round'; for (const [c, l, o] of [['rgba(8,8,8,.6)', 3.4, 1], ['#8d949c', 1.8, 0], ['rgba(255,170,90,.8)', 0.7, -0.5]]) { ctx.strokeStyle = c; ctx.lineWidth = l; if (l < 3) ctx.setLineDash([3, 2]); ctx.beginPath(); ctx.moveTo(a.x, y0 + o); ctx.quadraticCurveTo((a.x + b.x) / 2, (y0 + y1) / 2 + 7 + o, b.x, y1 + o); ctx.stroke(); ctx.setLineDash([]); } }
  for (const c of see) v25Put(sdDrawMan, c);
}
function capSky(w, vis) { const K = w.captives, d = K.ship; if (!d || !vis(K.sx, K.sy, 1500)) return; if (V25.on && pl25Ok('ti-ship')) { pl25Hook(ti25Ship, d); return; } const s = dropShip(d); paintShip(d, s, Math.atan2(d.dy, d.dx), 1); }
function capMarks(w) {
  const K = w.captives; if (!sdLive(K) || !K.men) return; const c = K.men.find(q => !q.out); if (!c || !sdSee(c.x, c.y, 40)) return; const n = capGuards(K);
  evLabel(n ? 'PRISONERS' : K.st === 'march' ? (K.men.some(q => !q.out && sdNear(q, 60)) ? usePrompt() + ' CUT THE CHAIN' : 'CUT THE CHAIN') : 'PRISONERS', c.x, c.y, 66, SD.col.captives);
  if (n && K.st === 'march') for (const a of K.pt.members) if (a.hp > 0) { const x = w2sx(a.x), y = w2sy(a.y, V25.on ? groundZ(a.x, a.y) + 62 : 0) - (V25.on ? 0 : 26 * SCALE); ctx.fillStyle = 'rgba(8,8,10,.7)'; ctx.beginPath(); ctx.moveTo(x - 7, y - 11); ctx.lineTo(x + 7, y - 11); ctx.lineTo(x, y); ctx.fill(); ctx.fillStyle = '#ff6a4a'; ctx.beginPath(); ctx.moveTo(x - 5, y - 10); ctx.lineTo(x + 5, y - 10); ctx.lineTo(x, y - 2); ctx.fill(); }
}
function capLights(w, L, E) { const K = w.captives; if (!K.men || !sdLive(K)) return; const h = capAt(K, K.s - 40); L(h.x, h.y, 170, '255,190,130', 0.4); if (K.ship) L(K.sx, K.sy, 230, '255,90,60', 0.5); }

/* ---------- the singer ---------- */
function choirDraw(w, vis) {
  const C = w.choir; if (C.st !== 'sing' || !C.a) return; if (!vis(C.x, C.y, SD.GAZE + 20)) return; const y = siteUp(C.x, C.y, 0), hot = C.see > 0.05, rgb = C.see > 0.35 ? '255,90,60' : hot ? '255,190,90' : '190,120,255', R = SD.GAZE;
  ctx.save(); ctx.translate(C.x, y); const g = ctx.createRadialGradient(0, 0, 20, 0, 0, R); g.addColorStop(0, 'rgba(' + rgb + ',.55)'); g.addColorStop(0.75, 'rgba(' + rgb + ',.34)'); g.addColorStop(1, 'rgba(' + rgb + ',0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, C.g - SD.HALF, C.g + SD.HALF); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(' + rgb + ',.95)'; ctx.lineWidth = 2.4; ctx.beginPath(); for (const s of [-1, 1]) { ctx.moveTo(Math.cos(C.g + s * SD.HALF) * 24, Math.sin(C.g + s * SD.HALF) * 24); ctx.lineTo(Math.cos(C.g + s * SD.HALF) * R * 0.8, Math.sin(C.g + s * SD.HALF) * R * 0.8); } ctx.stroke();
  if (!C.hold) { const a = C.g + C.dir * (SD.HALF + 0.16), r = 150; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, 0, r, a - C.dir * 0.1, a + C.dir * 0.12, C.dir < 0); ctx.stroke(); const e = a + C.dir * 0.17, x = Math.cos(e) * r, yy = Math.sin(e) * r, t = e + C.dir * Math.PI / 2; ctx.beginPath(); ctx.moveTo(x - Math.cos(t - 0.6) * 9, yy - Math.sin(t - 0.6) * 9); ctx.lineTo(x, yy); ctx.lineTo(x - Math.cos(t + 0.6) * 9, yy - Math.sin(t + 0.6) * 9); ctx.stroke(); } // which way it is turning
  ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 3; i++) { const k = (G.t * 0.35 + i / 3) % 1; ctx.strokeStyle = 'rgba(190,120,255,' + 0.35 * (1 - k) + ')'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, 30 + k * (SD.HEAR - 30), 0, TAU); ctx.stroke(); } ctx.restore();
  evRing(C.x, C.y, SD.HEAR, C.hear ? '#9dff9a' : SD.col.choir, C.hear ? 0.85 : 0.75, C.rec);
}
function choirAir(w, vis) { const C = w.choir; if (!C.wave || !vis(C.wx, C.wy, 950)) return; const k = C.wave / 1.6; ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 3; i++) siteRing(C.wx, C.wy, Math.max(1, k * 950 - i * 40), 'rgba(190,120,255,' + 0.6 * (1 - k) / (i + 1) + ')', 7 - i * 2); ctx.restore(); }
function choirMarks(w) {
  const C = w.choir, p = G.player; if (C.st !== 'sing' || !C.a) return; if (sdSee(C.x, C.y, 60)) evLabel('SINGER', C.x, C.y, 96, SD.col.choir);
  if (p.dead || p.dropT > 0 || !(C.hear || C.see > 0.02)) return; const x = w2sx(p.x), y = w2sy(p.y, V25.on ? groundZ(p.x, p.y) + 74 : 0) - (V25.on ? 0 : 34 * SCALE), s = C.see;
  if (s > 0.02) { ctx.fillStyle = 'rgba(8,10,14,.75)'; ctx.fillRect(x - 27, y - 3, 54, 8); ctx.fillStyle = s > 0.35 ? '#ff5a3a' : '#ffc85a'; ctx.fillRect(x - 26, y - 2, 52 * s, 6); sdLabelAt(s > 0.35 ? 'HIDE' : 'SEEN', x, y - 9, '#ffc0a8'); }
  else { ctx.fillStyle = '#ff4a3a'; if (Math.sin(G.t * 6) > 0) { ctx.beginPath(); ctx.arc(x - 25, y - 4, 4, 0, TAU); ctx.fill(); } sdLabelAt('REC ' + Math.floor(C.rec * 100) + '%', x + 6, y, '#e9d8ff'); }
}
function sdLabelAt(t, x, y, col) { ctx.save(); ctx.textAlign = 'center'; ctx.font = '800 14px "Barlow Condensed", sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,10,14,.8)'; ctx.strokeText(t, x, y); ctx.fillStyle = col; ctx.fillText(t, x, y); ctx.restore(); }
