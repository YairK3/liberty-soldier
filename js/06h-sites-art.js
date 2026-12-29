/* ===================== sites: how they look, in both views (rules: 06h-sites.js) =====================
   Everything is put together from sheets that already exist: assets/painted/obj and props-* from above, p25/obj, prop, camp, kit, tbase
   when tilted. What has no picture from above (barrels, wire, fallen antenna, stones, field posts) is drawn once into a small canvas.
   drawSites: ground marks at once, everything that stands through v25Put. The functions named in pl25Shadows run twice when tilted, the
   first time only for the shadow (PL25.shade). Tracks are stamped into the ground tiles as scars at mission start (siteTracks). */
const SITE_ART = { cv: {}, warm: '255,190,110' };
/* a small picture drawn once: fn paints around (0, 0) in world units */
function siteCv(key, S, fn) {
  let c = SITE_ART.cv[key]; if (c) return c; const k = 5;
  c = SITE_ART.cv[key] = document.createElement('canvas'); c.width = c.height = S * k; const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, S * k / 2, S * k / 2); fn(g); return c;
}
function siteCvPut(key, S, fn, x, y, a) { const c = siteCv(key, S, fn); ctx.save(); ctx.translate(x, y); if (a) ctx.rotate(a); ctx.drawImage(c, -S / 2, -S / 2, S, S); ctx.restore(); }
function siteShade(g, x, y, rx, ry, a = 0.45) { g.save(); g.translate(x, y); g.scale(rx, ry); const d = g.createRadialGradient(0, 0, 0.35, 0, 0, 1); d.addColorStop(0, 'rgba(8,7,6,' + a + ')'); d.addColorStop(1, 'rgba(8,7,6,0)'); g.fillStyle = d; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); }
function siteBarrels(g) {
  siteShade(g, 5, 6, 27, 23, 0.6);
  for (const [x, y, r, c1, c2, c3] of [[-7, -7, 9, '#c07a58', '#7a3524', '#33140d'], [10, -4, 8.4, '#92986a', '#565c3a', '#22261a'], [-1, 10, 8.8, '#a06a52', '#5e3428', '#29150f']]) {
    siteShade(g, x + 4, y + 5, r * 1.3, r * 1.2, 0.6); const d = g.createLinearGradient(x - r, y - r, x + r, y + r); d.addColorStop(0, c1); d.addColorStop(0.5, c2); d.addColorStop(1, c3);
    g.fillStyle = d; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); const e = g.createRadialGradient(x - 2, y - 2, 1, x, y, r * 0.82); e.addColorStop(0, c2); e.addColorStop(0.85, c3); e.addColorStop(1, c1);
    g.fillStyle = e; g.beginPath(); g.arc(x, y, r * 0.8, 0, TAU); g.fill(); g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(x + r * 0.4, y - r * 0.2, 1.5, 0, TAU); g.arc(x - r * 0.45, y + r * 0.3, 1, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,225,190,.45)'; g.lineWidth = 0.7; g.beginPath(); g.arc(x, y, r - 0.4, Math.PI * 0.95, Math.PI * 1.65); g.stroke();
  }
}
function siteWire(g) {
  siteShade(g, 3, 4, 34, 11, 0.45); g.lineCap = 'round';
  for (const [o, c, l] of [[1.4, 'rgba(10,8,6,.55)', 1.5], [0, '#6e4a38', 1.1], [-0.4, 'rgba(214,170,140,.55)', 0.4]]) { g.strokeStyle = c; g.lineWidth = l; for (let i = 0; i < 12; i++) { g.beginPath(); g.ellipse(-28 + i * 5 + o, o, 3.4, 7.5 + Math.sin(i * 2.3), 0.35, 0, TAU); g.stroke(); } }
  g.strokeStyle = '#8a6450'; g.lineWidth = 0.6; for (let i = 0; i < 22; i++) { const x = -30 + i * 2.8, y = Math.sin(i * 5.1) * 7; g.beginPath(); g.moveTo(x - 1.4, y - 1); g.lineTo(x + 1.4, y + 1); g.stroke(); }
  for (const x of [-30, 0, 30]) { g.fillStyle = '#3a2f28'; g.fillRect(x - 1.2, -2, 2.6, 4); g.fillStyle = '#9a8676'; g.fillRect(x - 1.2, -2, 1, 1.6); }
}
function siteAntenna(g) { // a lattice mast that came down across the ground
  siteShade(g, 6, 7, 44, 13, 0.4);
  for (const [o, c1, c2, l] of [[3.4, 'rgba(8,7,6,.5)', 'rgba(8,7,6,.4)', 1.8], [0, '#a9aeb0', '#7c8286', 1.3]]) {
    g.strokeStyle = c2; g.lineWidth = l * 0.7; g.beginPath(); for (let i = 0; i < 9; i++) { const x = -34 + i * 8; g.moveTo(x + o, -5 + o); g.lineTo(x + 8 + o, 5 + o); g.moveTo(x + o, 5 + o); g.lineTo(x + 8 + o, -5 + o); } g.stroke();
    g.strokeStyle = c1; g.lineWidth = l; g.beginPath(); g.moveTo(-36 + o, -5 + o); g.lineTo(38 + o, -4 + o); g.moveTo(-36 + o, 5 + o); g.lineTo(38 + o, 4 + o); g.stroke();
  }
  g.fillStyle = '#b8462e'; for (const x of [-20, 4, 28]) { g.fillRect(x, -5.8, 7, 1.6); g.fillRect(x, 4.2, 7, 1.6); }
  const d = g.createRadialGradient(-40, -3, 1, -38, 0, 10); d.addColorStop(0, '#8b8a82'); d.addColorStop(1, '#3c3a35'); g.fillStyle = d; g.beginPath(); g.roundRect(-46, -8, 14, 16, 2); g.fill();
}
/* a Warden plinth: an octagon of old stone with a lit rim and a carved ring in its colour */
function sitePlinth(g, rgb) {
  siteShade(g, 4, 5, 22, 20, 0.65); const oct = (r, f) => { g.fillStyle = f; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); };
  let d = g.createLinearGradient(-15, -15, 15, 15); d.addColorStop(0, '#b59a7c'); d.addColorStop(0.45, '#6d5a49'); d.addColorStop(1, '#2c241e'); oct(16, d);
  d = g.createLinearGradient(-12, -12, 12, 12); d.addColorStop(0, '#5a4a3c'); d.addColorStop(1, '#8a7560'); oct(12.6, d); d = g.createLinearGradient(-11, -11, 11, 11); d.addColorStop(0, '#94806a'); d.addColorStop(1, '#53463a'); oct(11.6, d);
  g.strokeStyle = 'rgba(' + rgb + ',.35)'; g.lineWidth = 2.6; g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(' + rgb + ',.95)'; g.lineWidth = 0.8; g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.stroke();
}
function sitePostCv(g) { // field post from above
  siteShade(g, 3, 4, 13, 12, 0.6); let d = g.createLinearGradient(-8, -8, 8, 8); d.addColorStop(0, '#b0a898'); d.addColorStop(1, '#4b463f'); g.fillStyle = d; g.beginPath(); g.arc(0, 0, 8, 0, TAU); g.fill();
  d = g.createLinearGradient(-5, -5, 5, 5); d.addColorStop(0, '#7d8794'); d.addColorStop(1, '#22262c'); g.fillStyle = d; g.beginPath(); g.arc(0, 0, 5.4, 0, TAU); g.fill(); g.strokeStyle = '#d8a02c'; g.lineWidth = 1; g.beginPath(); g.arc(0, 0, 4.2, 0, TAU); g.stroke();
}
const SITE_COLR = { blood: '255,96,80', wake: '120,255,214' };

/* ---------- helpers for both views ---------- */
const siteUp = (x, y, z) => y + v25Lift(groundZ(x, y) + z); // where a point z above the ground shows
const siteSee = (o, r) => d2(G.player.x, G.player.y, o.x, o.y) < r * r;
function siteText(txt, x, y, top, h25, col, px = 13) { // like pobLabel, with a dark edge: these stand on sand and snow
  if (PL25.shade) return; const act = txt.startsWith(usePrompt()); y = V25.on ? siteUp(x, y, h25) : y - top; ctx.save(); ctx.globalAlpha *= act ? 1 : 0.9; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  ctx.font = '700 ' + (act ? px : px * 0.86) + 'px "Barlow Condensed", sans-serif'; ctx.strokeStyle = 'rgba(8,10,12,.72)'; ctx.lineWidth = 2.6; ctx.strokeText(txt, x, y); ctx.fillStyle = col; ctx.fillText(txt, x, y); ctx.restore();
}
function siteRing(x, y, r, col, lw, dash) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = lw; if (dash) { ctx.setLineDash([10, 8]); ctx.lineDashOffset = -G.t * 20; } ctx.beginPath(); ctx.arc(x, siteUp(x, y, 0), r, 0, TAU); ctx.stroke(); ctx.restore(); }
function siteLamp(x, y, z, rgb, r, a) { if (PL25.shade || a <= 0) return; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a; const yy = siteUp(x, y, z); ctx.drawImage(lightSprite(rgb), x - r, yy - r, r * 2, r * 2); ctx.restore(); }
/* one p25 cell standing at x, y; false = not there (yet) and nothing drawn */
function siteP25(name, i, x, y, o = {}) {
  if (!V25.on || !P25.on || !PL25.ready || !pl25Ok(name)) return false;
  pl25Begin(x, y, o.z || 0); if (o.fade) pl25Fade(o.fade, x, y, o.fade[0] || 30, o.h || 60); if (o.a != null) PL25.a *= o.a; if (o.ga != null) PL25.ga = o.ga; if (o.fl) PL25.fl = o.fl; pl25Cell(name, i, 0, 0, 0, o.col, o.k || 1); pl25End(); return true;
}

/* ---------- set dressing ---------- */
const SITE_BIT = { bags: ['prop-bags', 8], wire: ['prop-wire', 8], barrels: ['prop-barrels', 8], crates: ['prop-crates', 8], antenna: ['prop-antenna', 8], radio: ['camp-radio', 16], crate: ['kit-crate0', 16] };
function drawSiteBit(b, s) {
  if (b.b === 'bunker' || b.b === 'flag' || b.b === 'pod') { b.kind = b.b === 'pod' ? 'wreckpod' : b.b; b.rot = b.a; drawProp(b); return; }
  if (b.b === 'shelter') return siteDrawArmoury(s, b); if (b.b === 'lifter') return siteDrawShip(s, b); if (b.b === 'post') return siteDrawRelay(s, b);
  const t = SITE_BIT[b.b]; if (siteP25(t[0], pl25Yaw(b.a, t[1]), b.x, b.y) || PL25.shade) return;
  if (b.b === 'bags') { const im = pob('sandbag'), ca = Math.cos(b.a), sa = Math.sin(b.a); if (im) for (let i = 0; i < 9; i++) { const o = (i < 5 ? i - 2 : i - 6.5) * 13, f = i < 5 ? 0 : 5; ctx.save(); ctx.translate(b.x + ca * f - sa * o, b.y + sa * f + ca * o); ctx.rotate(b.a + Math.PI / 2 + Math.sin(i * 7) * 0.12); ctx.drawImage(im, -8.5, -6.4, 17, 12.8); ctx.restore(); } }
  else if (b.b === 'crates') { ppRot(ctx, 'crate0', b.a, b.x - 9, b.y - 6); ppRot(ctx, 'crate1', b.a + 0.9, b.x + 12, b.y + 10); }
  else if (b.b === 'crate') ppRot(ctx, 'crate0', b.a, b.x, b.y);
  else if (b.b === 'radio') paintObj('padterm', b.x, b.y, 28, 25);
  else if (b.b === 'barrels') siteCvPut('barrels', 64, siteBarrels, b.x, b.y); else if (b.b === 'wire') siteCvPut('wire', 80, siteWire, b.x, b.y, b.a + Math.PI / 2); else siteCvPut('antenna', 104, siteAntenna, b.x, b.y, b.a);
}
function siteDrawArmoury(s, b) {
  const C = SITE_DEF.armoury.col, op = s.openT, i = pl25Yaw(b.a, 16), a = i / 16 * TAU, st = op < 0.17 ? 0 : op < 0.5 ? 1 : op < 0.85 ? 2 : 3, lx = b.x + Math.cos(a) * 46, ly = b.y + Math.sin(a) * 46;
  if (V25.on && pl25Hook(() => { if (!pl25Ok('obj-shelter', 'obj-shdoor')) return false; pl25Begin(b.x, b.y); pl25Fade(b, b.x, b.y, 50, 70); pl25Cell('obj-shelter', i); if (!PL25.shade) { if (st < 3) pl25Cell('obj-shdoor', st * 16 + i); pl25Lamp(a, MIS25.meta('obj-shelter', 'lamp'), s.open ? '90,255,138' : '255,90,60', 9, s.open || Math.sin(G.t * 3) > -0.4 ? 1 : 0.2); } pl25End(); })) { /* drawn */ }
  else { const im = pob('shelter'), dr = pob('door'); if (im) pobAng(ctx, im, POBJ.shelter, b.a, b.x, b.y, 150);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); const lh = 20 - op * 18; if (dr && lh > 0.3) { ctx.drawImage(dr, 36.5, -21, 12, lh + 2); ctx.scale(1, -1); ctx.drawImage(dr, 36.5, -21, 12, lh + 2); } ctx.restore();
    siteLamp(b.x + Math.cos(b.a) * 44 + Math.sin(b.a) * 25, b.y + Math.sin(b.a) * 44 - Math.cos(b.a) * 25, 0, s.open ? '90,255,138' : '255,90,60', 8, 1); }
  if (PL25.shade) return; if (s.open && !s.took) siteLamp(lx, ly, 14, '150,205,255', 34, 0.35 * op);
  if (!s.open && siteSee(s, 320)) siteText(s.cell.carried ? 'POWER THE DOOR' : siteSee(s, 96) ? usePrompt() + ' NO POWER' : 'SEALED ARMOURY', s.x, s.y, 70, 150, C);
}
function drawSiteRack(q, s) { // a weapon case in front of the open door; the two he leaves lock and go dark
  const d = WEAPONS[q.id], C = SITE_DEF.armoury.col, a = s.took && s.took !== q.id ? 0.35 : 1; if (s.took === q.id) return;
  const n = q.id === 'rocket' || q.id === 'tube' ? 2 : 0, near = !s.took && siteSee(q, 32);
  if (!siteP25('kit-case', n + (near ? 1 : 0), q.x, q.y, { k: 1.15, a: a * s.openT }) && !PL25.shade) { ctx.globalAlpha = a * s.openT; ppMisc(ctx, n ? 'caseo' : 'caseb', q.x, q.y, 1.05); ctx.globalAlpha = 1; }
  if (PL25.shade || s.took || s.openT < 1) return;
  siteText((near ? usePrompt() + ' ' : '') + (d.short || d.name).toUpperCase(), q.x, q.y, 20 + (s.racks.indexOf(q) % 2) * 13, 30 + (s.racks.indexOf(q) % 2) * 16, C);
  if (near && d.flags) siteText(d.flags, q.x, q.y + 26, 0, 0, '#d8e6f0', 13);
}
function siteDrawShip(s, b) {
  if (!siteP25('obj-lifter', pl25Yaw(b.a, 32), b.x, b.y, { fade: b, h: 50, ga: 0.15 }) && !PL25.shade) {
    const im = pob('lifter'), sh = pob('liftersh'), rp = pob('lifterramp'); if (sh) { ctx.globalAlpha = 0.6; pobAng(ctx, sh, POBJ.liftersh, b.a, b.x + 6, b.y + 8, 112); ctx.globalAlpha = 1; }
    if (rp) { ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.drawImage(rp, -58, -9, 18, 18); ctx.restore(); } if (im) pobAng(ctx, im, POBJ.lifter, b.a, b.x, b.y, 112); }
  if (PL25.shade) return; const f = 0.7 + 0.3 * Math.sin(G.t * 11 + s.seed); siteLamp(b.x + 8, b.y - 14, 34, '255,150,60', 20 * f, 0.7 * f);
}
function drawSiteRide(c, s) { // the clamped vehicle, and the clamps
  if (s.v === 'walker') drawWalker(c); else drawRover(c); if (PL25.shade) return;
  for (const k of [-1, 1]) { const q = siteRel(s, 34, k * 27); siteLamp(q.x, q.y, 16, s.on ? '255,220,120' : '255,80,60', 9, s.on ? rand(0.4, 1) : 0.8); }
  if (siteSee(s, 300)) siteText(s.on ? 'CUTTING THE CLAMPS' : siteSee(s.bay, 66) ? usePrompt() + ' CUT THE CLAMPS' : s.v === 'walker' ? 'CLAMPED WALKER' : 'CLAMPED ROVER', c.x, c.y + 62, 0, 0, SITE_DEF.hold.col);
}
function siteDrawRelay(s, b) {
  const live = s.on || s.done, C = SITE_DEF.relay.col;
  if (!siteP25('obj-post', 2, b.x, b.y, { k: 1.75, fade: b, h: 130, ga: live ? 1 : 0.3 }) && !PL25.shade) paintObj('postplanted', b.x, b.y - 16, 60, 81);
  if (PL25.shade) return; if (Math.sin(G.t * (live ? 9 : 2.6)) > 0) siteLamp(b.x, V25.on ? b.y - 14 * 1.75 : b.y - 52, 86 * 1.75, live ? '255,154,208' : '255,80,60', 14, 1);
  if (siteSee(s, 300)) siteText(s.done ? 'OFF THE AIR' : s.on ? 'ON THE AIR' : siteSee(s, 52) ? usePrompt() + ' PUT IT ON THE AIR' : 'BROADCAST POST', b.x, b.y, 66, 176, C);
}

/* ---------- the main piece of each site ---------- */
function drawSiteGun(s) { // the dead sentry, until it stands again (then G.turrets draws it)
  if (!siteP25('prop-sentry', pl25Yaw(s.ang, 16), s.x, s.y, { ga: 0.4 }) && !PL25.shade) ppRot(ctx, 'brokensentry', s.ang, s.x, s.y);
  if (PL25.shade) return; if (s.on ? Math.random() < 0.3 : Math.sin(G.t * 7 + s.seed) > 0.93) siteLamp(s.x + rand(-9, 9), s.y + rand(-9, 9), 20, '255,200,120', 12, 0.9);
  if (siteSee(s, 260)) siteText(s.on ? 'REPAIRING' : siteSee(s, 52) ? usePrompt() + ' REPAIR THE SENTRY' : 'DEAD SENTRY', s.x, s.y, 40, 74, SITE_DEF.outpost.col);
}
function drawSiteShrine(s) {
  const lit = s.pick === 'wake' ? 2 : s.pick ? 0 : 1, rgb = s.pick ? SITE_COLR[s.pick] : '120,255,214';
  if (!siteP25('obj-relay', lit, s.x, s.y, { k: 0.78, fade: s, h: 70, ga: lit ? 0.7 + 0.3 * Math.sin(G.t * 1.7) : 0.1 }) && !PL25.shade) { paintObj('relay', s.x, s.y, 92, 92); }
  if (PL25.shade) return; siteLamp(s.x, s.y, 30, rgb, 30 + 4 * Math.sin(G.t * 1.7), s.pick === 'blood' ? 0.12 : 0.6);
  if (!s.pick && siteSee(s, 330)) siteText('ONE BARGAIN', s.x, s.y, 58, 118, SITE_DEF.shrine.col);
}
function drawSiteStone(q, s) {
  const rgb = SITE_COLR[q.id], gone = !!s.pick, near = !gone && siteSee(q, 40), p = G.player; if (!PL25.shade) { const c = siteCv('plinth-' + q.id, 48, g => sitePlinth(g, rgb)); ctx.globalAlpha = 1; ctx.drawImage(c, q.x - 24, siteUp(q.x, q.y, 0) - 24, 48, 48); }
  if (gone && s.pick !== q.id) return; const h = 9 + Math.sin(G.t * 1.9 + q.x) * 2.5;
  if (!gone) { if (!siteP25('obj-core', Math.floor(G.t * 5) % 8, q.x, q.y, { z: h, k: 1.25, ga: 0.25 }) && !PL25.shade) paintCell(q.x, q.y - 3, 0.95); }
  siteLamp(q.x, q.y, V25.on ? h + 13 : 0, rgb, gone ? 16 : 25, gone ? 0.35 : 0.75); if (gone || PL25.shade || !siteSee(s, 210)) return;
  const col = 'rgb(' + rgb + ')', B = q.id === 'blood' ? ['BLOOD', 'Pay ' + Math.max(2, p.stims) + ' stims: 1 nuke'] : ['WAKE', 'See all · 2 napalm · 3 hunts'];
  siteText((near ? usePrompt() + ' ' : '') + B[0], q.x, q.y, 24, 52, col, 14); siteText(B[1], q.x, q.y + 34, 0, 0, near ? '#fff' : col, 13);
}
function drawSiteChest(s) {
  const i = pl25Yaw(s.ang, 8), op = s.openT, C = SITE_DEF.chest.col;
  if (V25.on && P25.on && PL25.ready && pl25Ok('prop-vault0', 'prop-vault1')) { if (op < 1) siteP25('prop-vault0', i, s.x, s.y, { k: 0.6, fade: s, h: 40 }); if (op > 0) siteP25('prop-vault1', i, s.x, s.y, { k: 0.6, a: op }); }
  else if (!PL25.shade) { const im = pob('vault'), dr = pob('vaultdoor'); if (im) pobAng(ctx, im, POBJ.vault, s.ang, s.x, s.y, 96); const ca = Math.cos(s.ang), sa = Math.sin(s.ang), o = op * 18; if (dr) { ctx.globalAlpha = 1 - op * 0.4; pobImg(ctx, dr, s.x + ca * (26 + op * 7) - sa * o, s.y + sa * (26 + op * 7) + ca * o, 23, 23); ctx.globalAlpha = 1; } }
  if (PL25.shade) return; siteLamp(s.x + Math.cos(s.ang) * 28, s.y + Math.sin(s.ang) * 28, 16, s.done ? '90,255,138' : s.on ? '255,70,50' : '255,200,80', 17, s.on ? 0.5 + 0.5 * Math.sin(G.t * 12) : 0.7);
  if (siteSee(s, 330)) siteText(s.done ? 'PAY CHEST · OPEN' : s.on ? 'LOCKED IN · ' + Math.ceil(s.t) : siteSee(s, 58) ? usePrompt() + ' OPEN: LOCKS YOU IN ' + CHEST_T + ' S' : 'TITHE PAY CHEST', s.x, s.y, 48, 84, C);
}
function drawSitePost(q, s) {
  if (!siteP25('tb-fpost', 0, q.x, q.y, { k: 0.8, ga: s.shut > 0 ? 1 : 0.2 }) && !PL25.shade) { ctx.save(); if (V25.on) { const y = siteUp(q.x, q.y, 0), d = ctx.createLinearGradient(q.x - 6, 0, q.x + 6, 0); d.addColorStop(0, '#9aa4b0'); d.addColorStop(0.4, '#59626d'); d.addColorStop(1, '#1d2126'); ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(q.x + 5, y + 2, 12, 6, 0, 0, TAU); ctx.fill(); const h = -v25Lift(30); ctx.fillStyle = d; ctx.beginPath(); ctx.roundRect(q.x - 5.5, y - h, 11, h + 3, 3); ctx.fill(); ctx.fillStyle = '#d8a02c'; ctx.fillRect(q.x - 5.5, y - h + 7, 11, 3); } else siteCvPut('post', 30, sitePostCv, q.x, q.y); ctx.restore(); }
  siteLamp(q.x, q.y, V25.on ? 34 : 0, s.shut > 0 ? '255,150,60' : '255,210,120', s.shut > 0 ? 15 : 8, s.shut > 0 ? 1 : 0.5);
}
/* the wall round the chest: back = the half behind him, drawn before the units, else the half in front */
function siteWall(s, back) {
  if (s.shut <= 0) return; const N = V25.on ? 7 : 3, y = siteUp(s.x, s.y, 0); ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < N; i++) { const z = i / N * 58 * s.shut, a = (1 - i / N) * (0.36 + 0.1 * Math.sin(G.t * 9 + i)) * s.shut; ctx.strokeStyle = 'rgba(255,' + (140 + i * 8) + ',60,' + a + ')'; ctx.lineWidth = V25.on ? 6 : 9 - i * 3;
    ctx.beginPath(); ctx.arc(s.x, y + (V25.on ? v25Lift(z) : 0), CHEST_R, back ? Math.PI : 0, back ? TAU : Math.PI); ctx.stroke(); }
  for (let i = 0; i < 6; i++) { const a = (G.t * 0.7 + i / 6 * TAU) % TAU; if ((a > Math.PI) !== back) continue; const x = s.x + Math.cos(a) * CHEST_R; ctx.globalAlpha = 0.6 * s.shut; ctx.drawImage(lightSprite('255,200,110'), x - 16, y + Math.sin(a) * CHEST_R + v25Lift(16) - 16, 32, 32); }
  ctx.restore();
}
function drawSiteCell(c, s) {
  if (!siteP25('obj-core', Math.floor(G.t * 6) % 8, c.x, c.y, { z: 2 + Math.sin(G.t * 2.4) * 1.5 }) && !PL25.shade) paintCell(c.x, c.y, 1); siteLamp(c.x, c.y, 14, '120,190,255', 22, 0.5);
  if (siteSee(c, 260)) siteText('POWER CELL', c.x, c.y, 22, 40, SITE_DEF.armoury.col, 14);
}
function drawSurvivor25(c, s) {
  if (c.ride || c.home) return; const col = SITE_DEF.survivor.col;
  if (!PL25.shade) { ctx.save(); ctx.globalAlpha = c.down ? 0.5 + 0.5 * Math.sin(G.t * 6) : 0.55; ctx.strokeStyle = c.down ? '#ff6a4a' : col; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(c.x, siteUp(c.x, c.y, 0), 15, 0, TAU); ctx.stroke(); ctx.restore(); }
  const hp = c.hp; c.hp = Math.max(60, hp); drawColonist(c); c.hp = hp; // its own bar below
  if (!c.down) siteGun(c);
  if (PL25.shade) return;
  if (c.hp < SURV_HP && c.with || c.down) { const y = V25.on ? siteUp(c.x, c.y, 60) : c.y - 19; ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(c.x - 12, y, 24, 3.4); ctx.fillStyle = c.down ? '#ffd27a' : c.hp > 50 ? col : '#ff6a4a'; ctx.fillRect(c.x - 12, y, 24 * (c.down ? c.lift : clamp(c.hp / SURV_HP, 0, 1)), 3.4); }
  if (c.down) siteText(c.lift > 0 ? 'HOLD ON' : siteSee(c, 44) ? usePrompt() + ' HELP UP' : s.who.toUpperCase() + ' IS DOWN', c.x, c.y, 26, 40, '#ff9a7a'); else if (!c.with && siteSee(c, 420)) siteText(siteSee(c, 60) ? usePrompt() + ' COME WITH ME' : s.who.toUpperCase(), c.x, c.y, 26, 78, col); else if (c.with && siteSee(c, 170)) siteText(s.who, c.x, c.y, 24, 68, col, 11);
}
function siteGun(c) { // a short rifle across the chest, pointing where they look
  const a = c.ang; if (V25.on && P25.on && PL25.ready && pl25Ok('gun-smg')) { pl25Begin(c.x, c.y, 0); pl25Cell('gun-smg', pl25Yaw(a, 32), Math.cos(a) * 3, Math.sin(a) * 3, 27, null, 0.95); pl25End(); }
  else if (!PL25.shade) { ctx.save(); ctx.translate(c.x, siteUp(c.x, c.y, 26)); ctx.rotate(a); const g = ctx.createLinearGradient(0, -2, 0, 4); g.addColorStop(0, '#7b828a'); g.addColorStop(0.4, '#3d4248'); g.addColorStop(1, '#15171a'); ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(0, 0.6, 12, 3.4, 1); ctx.fill(); ctx.fillRect(11, 1.4, 7, 1.5); ctx.fillStyle = '#22252a'; ctx.fillRect(5, 3.4, 2.4, 3.6); ctx.restore(); }
  if (!PL25.shade && c.mz > 0) siteLamp(c.x + Math.cos(a) * 21, c.y + Math.sin(a) * 21, 27, '255,215,140', 17, 1);
}
function drawSiteDecoy(T) {
  if (!siteP25('kit-beacon', 0, T.x, T.y, { k: 1.9, col: '#ff9ad0', fl: T.flash > 0 ? 0.6 : 0 }) && !PL25.shade) { ppMisc(ctx, 'beacon', T.x, T.y - 12, 1.7); ppTrimItem('beacon', '#ff9ad0', T.x, T.y - 12, 1.7); }
  siteLamp(T.x, V25.on ? T.y : T.y - 26, V25.on ? 32 : 0, '255,150,205', 22 + 8 * Math.sin(G.t * 14), 0.9); siteText('DECOY ' + Math.ceil(T.t), T.x, T.y, 46, 66, SITE_SONG.tint);
}
function siteShadows() { pl25Shadows('drawSiteBit', 'drawSiteRack', 'drawSiteRide', 'drawSiteGun', 'drawSiteShrine', 'drawSiteStone', 'drawSiteChest', 'drawSitePost', 'drawSiteCell', 'drawSurvivor25', 'drawSiteDecoy'); SITE_ART.sh = true; } // from sitesStart: 07p loads after this file

/* ---------- the module's hooks ---------- */
function siteMine(m) {
  const y = siteUp(m.x, m.y, 0), hot = m.t > 0; if (hot) { ctx.fillStyle = 'rgba(255,60,40,' + (0.16 + 0.14 * Math.sin(G.t * 40)) + ')'; ctx.beginPath(); ctx.arc(m.x, y, SITE_MINE_R, 0, TAU); ctx.fill(); siteRing(m.x, m.y, SITE_MINE_R, 'rgba(255,90,60,.8)', 2); }
  if (!siteP25('kit-mine', 0, m.x, m.y, { k: 1.1 })) paintMine(m); const b = hot || (G.t * 0.8 + m.x * 0.01) % 1 < 0.18; if (b) siteLamp(m.x, m.y, 6, '255,60,40', hot ? 18 : 11, 1);
}
function drawSites(w, vis) {
  for (const s of w.sites) {
    if (s.cell && !s.cell.carried && !s.cell.used && vis(s.cell.x, s.cell.y, 60)) v25Put(drawSiteCell, s.cell, s);
    if (s.trail && s.trail.k === 'cable') siteCable(s, vis);
    if (s.k === 'survivor' && s.c && vis(s.c.x, s.c.y, 60)) v25Put(drawSurvivor25, s.c, s);
    if (!vis(s.x, s.y, 300)) continue;
    if (s.on && !s.done && s.k !== 'chest') { const R = { outpost: 105, hold: 130, relay: 140 }[s.k], q = s.k === 'hold' ? s.bay : s; siteRing(s.x, s.y, R, 'rgba(255,220,160,.35)', 2, true); pl25Prog(q.x, q.y, s.k === 'hold' ? 50 : 40, s.prog, SITE_DEF[s.k].col, 4); }
    for (const b of s.bits) v25Put(drawSiteBit, b, s);
    if (s.k === 'outpost') { for (const m of s.mines) if (m.on) siteMine(m); if (!s.done) v25Put(drawSiteGun, s); }
    else if (s.k === 'shrine') { v25Put(drawSiteShrine, s); for (const q of s.stones) v25Put(drawSiteStone, q, s); }
    else if (s.k === 'armoury') { if (s.open) for (const q of s.racks) v25Put(drawSiteRack, q, s); }
    else if (s.k === 'hold') { if (s.ride) v25Put(drawSiteRide, s.ride, s); }
    else if (s.k === 'chest') { if (!s.done && siteSee(s, 420)) siteRing(s.x, s.y, CHEST_R, 'rgba(255,180,80,.22)', 2, true); siteWall(s, true); v25Put(drawSiteChest, s); for (const q of s.posts) v25Put(drawSitePost, q, s); }
    else if (s.k === 'sleepers' && !s.woke && s.units.length && siteSee(s, 420)) { siteRing(s.x, s.y, SLEEP_R + 30, s.noise > 0.55 ? 'rgba(255,110,80,.5)' : 'rgba(216,200,160,.25)', 2, true); }
  }
  for (const T of SI.decoys) if (vis(T.x, T.y, 80)) { for (let i = 0; i < 3; i++) { const k = (T.ph * 0.7 + i / 3) % 1; siteRing(T.x, T.y, 20 + k * 230, 'rgba(255,154,208,' + 0.55 * (1 - k) + ')', 3); } v25Put(drawSiteDecoy, T); }
}
function siteCable(s, vis) { // black rubber with a lit top edge; it carries light once the cell is home
  const T = s.trail.p; for (let k = 0; k + 6 < T.length; k += 6) { const m = T[k + 3]; if (!vis(m[0], m[1], 90)) continue;
    for (const [o, c, l] of [[2, 'rgba(0,0,0,.35)', 4], [0, '#1c1e21', 3], [-0.7, s.open ? 'rgba(130,200,255,.9)' : 'rgba(150,160,172,.5)', 0.9]]) { ctx.strokeStyle = c; ctx.lineWidth = l; ctx.lineCap = 'round'; ctx.beginPath(); for (let i = k; i <= k + 6; i++) ctx.lineTo(T[i][0] + o * 0.5, siteUp(T[i][0], T[i][1], 0) + o); ctx.stroke(); } }
}
/* tall smoke leaning on the wind, in the world: a dozen soft puffs on a loop */
const SITE_SMOKE = { outpost: ['rgba(30,27,25,.78)', 9], hold: ['rgba(22,20,20,.88)', 13], survivor: ['rgba(206,80,52,.62)', 7] };
function siteSmokeAt(s, S) {
  const n = 20, L = 430, x0 = s.k === 'hold' ? s.bits[0].x : s.k === 'outpost' ? s.bits[0].x : s.x - 30, y0 = s.k === 'survivor' ? s.y : s.bits[0].y, z = groundZ(x0, y0), sp = softSprite(S[0]);
  for (let i = 0; i < n; i++) { const k = (i / n + G.t * 0.055) % 1, r = S[1] + k * 58, w = Math.sin(i * 2.4 + G.t * 0.5) * 16 * k, x = x0 + k * k * L * 0.62 + w, y = V25.on ? y0 + v25Lift(z + 22 + k * 390) : y0 - k * L * 0.55 + w * 0.4;
    ctx.globalAlpha = Math.min(1, k * 9) * (1 - k) ** 1.4; ctx.drawImage(sp, x - r, y - r, r * 2, r * 2); }
  ctx.globalAlpha = 1;
}
function drawSitesAir(w, vis) {
  for (const s of w.sites) {
    if (SITE_SMOKE[s.k] && !(s.k !== 'hold' && s.done) && vis(s.x + 110, s.y - 120, 420)) siteSmokeAt(s, SITE_SMOKE[s.k]);
    if (s.k === 'shrine' && !s.pick && vis(s.x, s.y, 500)) { siteShaft(s.x, siteUp(s.x, s.y, 30)); }
    if (s.k === 'chest') siteWall(s, false);
    if (s.k === 'sleepers' && !s.woke && vis(s.x, s.y, 200)) { ctx.textAlign = 'center'; ctx.fillStyle = s.noise > 0.55 ? '#ff8a6a' : '#fff3d2'; ctx.strokeStyle = 'rgba(20,16,12,.85)'; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; for (const a of s.units) if (a.hp > 0) { const k = (G.t * 0.4 + a.slHp * 0.13 + a.x * 0.01) % 1; ctx.globalAlpha = 0.9 * (1 - k); ctx.font = '800 ' + (13 + k * 9) + 'px "Barlow Condensed", sans-serif'; const zz = s.noise > 0.55 ? '?' : 'z', zx = a.x + 8 + k * 10, zy = siteUp(a.x, a.y, a.r * 1.8) - 8 - k * 20; ctx.strokeText(zz, zx, zy); ctx.fillText(zz, zx, zy); } ctx.globalAlpha = 1; }
  }
  for (const f of SI.flares) { const h = 60 + Math.min(1, f.t / 1.2) * 260 - Math.max(0, f.t - 1.2) * 14, y = V25.on ? siteUp(f.x, f.y, h) : f.y - h * 0.6, a = f.t < 4 ? 1 : 5 - f.t; siteLampAt(f.x, y, '255,90,60', 90 * a, 0.8 * a); siteLampAt(f.x, y, '255,230,200', 16, a); }
}
function siteShaft(x, y) { // a soft shaft of light over a shrine nobody has bargained with
  const c = siteCv('shaft', 128, g => { for (let i = -64; i < 64; i++) { const f = Math.exp(-(i * i) / 260); const d = g.createLinearGradient(0, 64, 0, -64); d.addColorStop(0, 'rgba(120,255,214,' + f + ')'); d.addColorStop(0.35, 'rgba(120,255,214,' + f * 0.45 + ')'); d.addColorStop(1, 'rgba(120,255,214,0)'); g.fillStyle = d; g.fillRect(i, -64, 1.2, 128); } });
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.3 + 0.06 * Math.sin(G.t * 1.7); ctx.drawImage(c, x - 60, y - 560, 120, 560); ctx.restore();
}
function siteLampAt(x, y, rgb, r, a) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.max(0, a); ctx.drawImage(lightSprite(rgb), x - r, y - r, r * 2, r * 2); ctx.restore(); }
/* screen space: what you make out over the edge of the picture: smoke drifting in from a place you have not found, a flare going up */
function drawSitesMarks(w) {
  if (G.player.dropT > 0) return; const edge = (o, m) => { const x = w2sx(o.x), y = w2sy(o.y, groundZ(o.x, o.y)); if (x > 0 && x < VW && y > 0 && y < VH) return null; const dx = x - VW / 2, dy = y - VH / 2, k = Math.min((VW / 2 - m) / Math.abs(dx || 1), (VH / 2 - m) / Math.abs(dy || 1)); return [VW / 2 + dx * k, VH / 2 + dy * k]; };
  for (const s of w.sites) { if (s.found || s.done || !SITE_SMOKE[s.k]) continue; const d = Math.sqrt(d2(s.x, s.y, G.player.x, G.player.y)); if (d > 1500) continue; const e = edge(s, 6); if (!e) continue;
    const u = Math.min(VW, VH) / 700, sp = softSprite(SITE_SMOKE[s.k][0]), f = clamp((1500 - d) / 500, 0, 1) * 0.6; for (let i = 0; i < 7; i++) { const k = (i / 7 + G.t * 0.07) % 1, r = (20 + k * 52) * u; ctx.globalAlpha = f * Math.min(1, k * 5) * (1 - k); ctx.drawImage(sp, e[0] + (k * 70 + Math.sin(i * 3 + G.t) * 8) * u - r, e[1] - k * 90 * u - r, r * 2, r * 2); } ctx.globalAlpha = 1; }
  for (const q of SI.flares) { const e = edge(q, 26); if (!e) continue; const a = clamp(q.t < 0.4 ? q.t * 2.5 : (5 - q.t) / 2, 0, 1), y = e[1] - Math.min(1, q.t / 1.5) * 34; siteLampAt(e[0], y, '255,90,60', 74, a); siteLampAt(e[0], y, '255,235,210', 13, a); }
}
function siteLights(w, L, E) {
  for (const s of w.sites) {
    if (s.k === 'shrine') { L(s.x, s.y, 170, s.pick === 'blood' ? '255,110,90' : '120,255,214', s.pick === 'blood' ? 0.15 : 0.5); if (!s.pick) for (const q of s.stones) L(q.x, q.y, 70, SITE_COLR[q.id], 0.5); }
    else if (s.k === 'armoury') { const a = siteRel(s, 60, 0); L(a.x, a.y, s.open ? 190 : 90, s.open ? '170,215,255' : '255,90,60', s.open ? 0.6 * s.openT : 0.25); if (!s.cell.carried && !s.cell.used) L(s.cell.x, s.cell.y, 80, '120,190,255', 0.5); }
    else if (s.k === 'hold') L(s.bits[0].x, s.bits[0].y, 150, '255,150,70', 0.35 + 0.08 * Math.sin(G.t * 9));
    else if (s.k === 'survivor' && s.c) { if (!s.c.with) L(s.x, s.y, 130, SITE_ART.warm, 0.4); if (s.c.mz > 0) L(s.c.x, s.c.y, 90, '255,215,140', 0.7); }
    else if (s.k === 'outpost') { if (!s.done) L(s.x, s.y, 80, '255,150,80', 0.22); for (const m of s.mines) if (m.on && m.t > 0) E(m.x, siteUp(m.x, m.y, 4), 12, '255,70,50', 1); }
    else if (s.k === 'chest') { L(s.x, s.y, s.shut > 0 ? 260 : 100, '255,170,80', 0.25 + 0.3 * s.shut); if (s.shut > 0) for (const q of s.posts) E(q.x, siteUp(q.x, q.y, 34), 12, '255,150,60', s.shut); }
    else if (s.k === 'relay') { L(s.x, s.y, 120, s.on || s.done ? '255,154,208' : '255,110,90', s.on ? 0.5 : 0.22); }
  }
  for (const f of SI.flares) { const a = f.t < 4 ? 1 : 5 - f.t; L(f.x, f.y, 520, '255,110,80', 0.55 * a); }
  for (const T of SI.decoys) { L(T.x, T.y, 190, '255,150,205', 0.5); E(T.x, siteUp(T.x, T.y, 32), 14, '255,150,205', 0.9); }
}
function siteSheets(w, L) {
  const P = { outpost: ['prop-sentry', 'tur-base', 'kit-mine', 'fld-rocket'], shrine: ['obj-relay', 'obj-core'], armoury: ['obj-shelter', 'obj-shdoor', 'obj-core'], hold: ['obj-lifter'], survivor: ['obj-colonist', 'gun-smg!'], chest: ['prop-vault', 'tb-fpost'], relay: ['obj-post'], sleepers: [] }, B = { bunker: 'prop-bunker', pod: 'prop-pod' };
  for (const s of w.sites) {
    L.push(...P[s.k]); for (const b of s.bits) { if (b.b === 'flag') L.push('prop-fallen', 'prop-flag'); else if (B[b.b]) L.push(B[b.b]); else if (SITE_BIT[b.b]) L.push(SITE_BIT[b.b][0]); }
    if (s.k === 'outpost') L.push('tur-' + s.v); if (s.k === 'hold') L.push(...PL25_CALL[s.v]);
  }
}
function siteHeld() { ctx.save(); ctx.translate(-15, 0); ctx.scale(0.55, 0.55); ppRot(ctx, 'brokensentry', 0, 0, 0); ctx.restore(); } // the packed sentry on his back, in drawPlayer's frame
/* tracks into the ground tiles, once per world */
function siteTracks(w) {
  if (w.siteMarks) return; w.siteMarks = true; const fr = w.pal.deco === 'frost', c = fr ? 'rgba(52,66,92,.5)' : 'rgba(14,9,5,.6)', c2 = fr ? 'rgba(60,74,100,.3)' : 'rgba(14,9,5,.36)', c3 = fr ? 'rgba(60,74,100,.22)' : 'rgba(14,9,5,.22)', put = (k, x, y, r, rot, col) => addScar({ k, x, y, r, rot, c: col, t0: -99 });
  for (const s of w.sites) {
    const T = s.trail; if (!T || T.k === 'cable') continue;
    T.p.forEach(([x, y, a], i) => { const nx = -Math.sin(a), ny = Math.cos(a), sd = i % 2 ? 1 : -1;
      if (T.k === 'boots') { put(5, x + nx * 5 * sd, y + ny * 5 * sd, 5, a + Math.PI, c); if (i % 3) put(5, x + nx * 15 + Math.cos(a) * 7, y + ny * 15 + Math.sin(a) * 7, 5, a + Math.PI, c2); }
      else if (T.k === 'claws') { put(8, x + nx * 11 * sd, y + ny * 11 * sd, 5.5, a + Math.PI, c); if (i % 2) put(8, x + nx * 24, y + ny * 24, 4, a + Math.PI + 0.2, c2); }
      else if (T.k === 'wheels') for (const o of [-13, 13]) { put(9, x + nx * o, y + ny * o, 8.2, a, i % 4 === 3 || i > 34 ? c3 : c2); put(9, x + nx * (o + 2.6), y + ny * (o + 2.6), 2.4, a, c3); }
      else { const g = 1 - i / T.p.length; put(9, x, y, 9, a, c); for (const o of [-1, 1]) put(9, x + nx * o * (9 + g * 9), y + ny * o * (9 + g * 9), 8.4, a + o * 0.05, c2); if (i % 6 === 1) put(2, x, y, 20 + g * 20, a, c); } });
    if (s.k === 'hold') put(2, s.bits[0].x, s.bits[0].y, 62, 0, c);
  }
}
