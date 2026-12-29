/* 2.5D player side: the Eradication field camp (see 07p-player25.js; atlases baked by tools/bake/p25/camp.js).
   drawQuick (06e-ops) hands over to pl25Camp at its top. The trampled earth and the state ring are drawn at once, before the depth queue;
   what stands joins the queue piece by piece. Labels are queued last (C25_TOP). */
const C25_TOP = 1e7;

/* ---------- Eradication camp ---------- */
let c25Dirt;
function c25Ground() { // trampled earth: worn paths and boot prints, soft at the rim
  if (c25Dirt) return c25Dirt; const c = c25Dirt = makeCanvas(640, 640), g = c.getContext('2d'), r = mulberry32(0xca3b); g.translate(320, 320); g.scale(2, 2);
  const blob = (x, y, R, a, col) => { const q = g.createRadialGradient(x, y, 0, x, y, R); q.addColorStop(0, 'rgba(' + col + ',' + a + ')'); q.addColorStop(0.55, 'rgba(' + col + ',' + a * 0.6 + ')'); q.addColorStop(1, 'rgba(' + col + ',0)'); g.fillStyle = q; g.fillRect(x - R, y - R, R * 2, R * 2); };
  blob(0, 0, 150, 0.4, '46,36,25'); for (let i = 0; i < 70; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 112; blob(Math.cos(a) * d, Math.sin(a) * d, 12 + r() * 26, 0.05 + r() * 0.11, r() < 0.35 ? '104,86,62' : '30,23,16'); }
  for (let k = 0; k < 16; k++) { let a = r() * TAU, x = Math.cos(a) * r() * 80, y = Math.sin(a) * r() * 80, h = r() * TAU; // trails of prints
    for (let i = 0; i < 13; i++) { h += (r() - 0.5) * 0.35; x += Math.cos(h) * 9; y += Math.sin(h) * 9; const d = Math.hypot(x, y); if (d > 132) break; g.save(); g.translate(x, y); g.rotate(h); g.translate(0, i & 1 ? 3.4 : -3.4); g.fillStyle = 'rgba(20,15,10,' + 0.34 * (1 - d / 150) + ')'; g.beginPath(); g.ellipse(0, 0, 3.4, 1.5, 0, 0, TAU); g.ellipse(-4.1, 0, 1.5, 1.3, 0, 0, TAU); g.fill(); g.restore(); } }
  return c;
}
function pl25Camp(C) {
  if (!pl25Ok('camp-tent', 'camp-flag', 'camp-crate', 'camp-radio')) return false;
  const t = G.t, y = C.y + v25Lift(groundZ(C.x, C.y)), at = (a, r, fn) => { const o = { C, x: C.x + Math.cos(a) * r, y: C.y + Math.sin(a) * r }; V25Q.add(v25Key(o.y), fn, o); };
  ctx.drawImage(c25Ground(), C.x - 160, y - 160, 320, 320);
  ctx.strokeStyle = C.st === 'on' ? 'rgba(255,90,70,' + (0.35 + 0.25 * Math.sin(t * 4)) + ')' : C.done ? 'rgba(125,255,138,.35)' : 'rgba(255,210,60,.5)';
  ctx.lineWidth = 3; ctx.setLineDash([14, 10]); ctx.lineDashOffset = -t * 10; ctx.beginPath(); ctx.arc(C.x, y, C.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  const ta = C.ang + Math.PI * 0.62; at(ta, 62, drawTent25); at(C.ang - Math.PI * 0.62, 70, drawFlag25);
  { const f = ta + Math.PI, o = { C, x: C.x + Math.cos(ta) * 62 + Math.cos(f) * 24 - Math.sin(f) * 52, y: C.y + Math.sin(ta) * 62 + Math.sin(f) * 24 + Math.cos(f) * 52 }; V25Q.add(v25Key(o.y), drawRadio25, o); } // beside the tent's open end
  if (C.crate) { V25Q.add(v25Key(C.crate.y), drawCampCrate25, C); V25Q.add(C25_TOP + C.crate.y, drawCampLabels25, C); }
}
function drawTent25(o) { // its open end looks at the middle of the camp
  const C = o.C, a = C.ang + Math.PI * 1.62; pl25Begin(o.x, o.y); pl25Fade(C.f25 || (C.f25 = {}), o.x, o.y, 32, 50); PL25.ga = 0.75 + 0.08 * Math.sin(G.t * 7) * Math.sin(G.t * 2.3); pl25Cell('camp-tent', pl25Yaw(a, 16)); pl25End();
}
function drawFlag25(o) { const n = PL25.at['camp-flag'].n, f = life25On() ? LF25.fp * 1.4 : G.t * 9; pl25Begin(o.x, o.y); pl25Cell('camp-flag', Math.floor(f) % n); pl25End(); }
function drawRadio25(o) {
  const C = o.C, a = C.ang + Math.PI * 1.62; pl25Begin(o.x, o.y); pl25Cell('camp-radio', pl25Yaw(a, 16));
  pl25Lamp(pl25Yaw(a, 16) / 16 * TAU, PL25.meta['camp-radio'].lantern, '255,190,90', 16, 0.4 + 0.05 * Math.sin(G.t * 9)); pl25End();
}
function drawCampCrate25(C) {
  const k = C.crate, i = pl25Yaw(C.ang, 16), shut = C.crateT > 0; pl25Begin(k.x, k.y); pl25Cell('camp-crate', (shut ? 16 : 0) + i);
  if (Math.sin(i / 16 * TAU) > -0.4 && (!shut || Math.sin(G.t * 6) > 0)) pl25Lamp(i / 16 * TAU, PL25.meta['camp-crate'].lamp, shut ? '255,74,50' : '125,255,106', 6, 0.9); pl25End();
}
function drawCampLabels25(C) {
  const k = C.crate, p = G.player; if (p.dead) return;
  if (pl25Near(k, 160)) pl25Label(C.crateT > 0 ? 'RESTOCKING ' + Math.ceil(C.crateT) + ' s' : pl25Near(k, 42) ? usePrompt() + ' RESUPPLY' : 'CAMP CRATE', k.x, k.y, C.crateT > 0 ? 62 : 94, '#e0c84a');
  if (C.st === 'idle' && pl25Near(C, 600)) pl25Label('STEP IN TO START THE DEFENCE', C.x, C.y - C.r - 12, 0, '#ffd23c');
}
pl25Shadows('drawTent25', 'drawFlag25', 'drawRadio25', 'drawCampCrate25');
