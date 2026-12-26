/* 2.5D player side: sabotage decks and gates, the Eradication camp (see 07p-player25.js; atlases baked by tools/bake/p25/camp.js).
   drawCircuit (12-mission) and drawQuick (06e-ops) hand over to pl25Circuit / pl25Camp at their top. What lies on the ground (deck,
   trampled earth, state rings) is drawn at once, before the depth queue, so every shadow and body comes after it. What stands joins the
   queue piece by piece: a fence is nine modules and two end posts, each sorted on its own. Labels and bars are queued last (C25_TOP). */
const C25_TOP = 1e7;
const c25Rgb = c => ({ '#97a1a4': '120,150,160', '#ffb21e': '255,170,40', '#5affc8': '90,255,200' })[c];

/* ---------- sabotage ---------- */
function pl25Circuit(s, vis) {
  if (!pl25Ok('camp-deck', 'camp-lamp', 'camp-gate', 'camp-gone', 'camp-post')) return false;
  const top = PL25.meta['camp-deck'].top;
  for (const o of s.nodes) {
    if (!vis(o.x, o.y, 170)) continue; const col = circuitCol(o), gz = groundZ(o.x, o.y), y = o.y + v25Lift(gz + top);
    pl25Begin(o.x, o.y); pl25Flat('camp-deck', 0); pl25End();
    ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.globalAlpha = o.done ? 0.5 : 0.9; ctx.beginPath(); ctx.arc(o.x, y, 58, 0, TAU); ctx.stroke(); // the light strip in the deck's channel
    if (o.hub && s.active) { ctx.beginPath(); ctx.arc(o.x, y, DECK_RADIUS - 3, 0, TAU); ctx.stroke(); }
    ctx.globalAlpha = 1;
    if (o.hub && s.active && !o.done) { ctx.strokeStyle = '#f3f6ff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(o.x, y, 66, -Math.PI / 2, -Math.PI / 2 + TAU * o.progress); ctx.stroke(); }
    const g = G.world.gates.find(g => d2(g.x, g.y, o.x, o.y) < 120 * 120);
    for (let k = 0; k < 12; k += 2) { const a = (k + 0.5) * TAU / 12; if (g && Math.cos(a - g.a) > 0.74) continue; V25Q.add(v25Key(o.y + Math.sin(a) * 118), drawDeckLamp25, o, a); } // not where the fence stands
    v25Put(drawTerminal, { x: o.x, y: o.y, label: o.label, unlocked: o.unlocked, done: false });
    V25Q.add(C25_TOP + o.y, drawDeckLabel25, o, s);
  }
  for (const g of G.world.gates) {
    if (!vis(g.x, g.y, 150)) continue;
    for (let i = 0; i < g.blocks.length; i++) V25Q.add(v25Key(g.blocks[i].y), drawGate25, g, i);
    for (let e = -1; e < 2; e += 2) V25Q.add(v25Key(g.y + e * 86.6 * g.ca), drawGatePost25, g, e);
    if (!g.broken) V25Q.add(C25_TOP + g.y, drawGateLabel25, g);
  }
}
function drawDeckLamp25(o, a) { // a corner lamp shows the state of its deck
  pl25Begin(o.x + Math.cos(a) * 118, o.y + Math.sin(a) * 118); PL25.ga = 0; pl25Cell('camp-lamp', o.done ? 1 : 0);
  if (!o.done && !PL25.shade) { const p = 0.75 + 0.25 * Math.sin(G.t * 3 + a), m = PL25.meta['camp-lamp'].lamp, c = c25Rgb(circuitCol(o)); pl25Lamp(0, m, c, 6, p); pl25Lamp(0, m, c, 17, 0.4 * p); } pl25End();
}
function drawDeckLabel25(o, s) { deckLabel(circuitTitle(o, s), o.x, o.y + v25Lift(groundZ(o.x, o.y) + 132), circuitCol(o)); }
function drawGate25(g, i) {
  const P = PL25, b = g.blocks[i], y = pl25Yaw(g.a, 32), v = i & 1; pl25Begin(b.x, b.y);
  if (g.broken) pl25Cell('camp-gone', ((i * 5 + 2) % 3 ? v : 1 - v) * 32 + y);
  else { if (!P.shade) pl25Fade(c25Fa(g, i), b.x, b.y, 15, 44); pl25Cell('camp-gate', (v + (c25Low(g) ? 2 : 0)) * 32 + y); }
  pl25End();
}
const c25Low = g => g.hp < g.max * 0.4;
function c25Fa(g, i) { const F = g.fa25 || (g.fa25 = []); return F[i] || (F[i] = {}); }
function drawGatePost25(g, e) {
  const P = PL25, x = g.x - e * 86.6 * g.sa, y = g.y + e * 86.6 * g.ca, low = c25Low(g), on = !g.broken && Math.sin(G.t * (low ? 14 : 5) + e) > -0.2;
  pl25Begin(x, y); if (!P.shade && !g.broken) pl25Fade(c25Fa(g, e < 0 ? 9 : 10), x, y, 10, 54); P.ga = on ? 0.85 : 0; pl25Cell('camp-post', (g.broken ? 16 : 0) + pl25Yaw(g.a, 16));
  if (on) { const m = P.meta['camp-post'].lamp, c = low ? '255,60,40' : '255,130,50'; pl25Lamp(0, m, c, 7, 1); pl25Lamp(0, m, c, 20, 0.45); } pl25End();
}
function drawGateLabel25(g) {
  if (d2(g.x, g.y, G.player.x, G.player.y) >= 320 ** 2) return;
  const y = g.y + v25Lift(groundZ(g.x, g.y) + 106) - Math.abs(g.ca) * 30; // clear of the fence and of anybody right behind it
  deckLabel('BREAK GATE  /  FLANK', g.x, y, '#ffd23c'); if (g.hp < g.max) bar(g.x, y + 9, 52, g.hp / g.max, '#ffc13b');
}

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
function drawFlag25(o) { const n = PL25.at['camp-flag'].n, f = G.t * 9; pl25Begin(o.x, o.y); pl25Cell('camp-flag', Math.floor(f) % n); pl25End(); }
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
  if (pl25Near(k, 160)) pl25Label(C.crateT > 0 ? 'RESTOCKING ' + Math.ceil(C.crateT) + ' s' : pl25Near(k, 42) ? '[E] RESUPPLY' : 'CAMP CRATE', k.x, k.y, C.crateT > 0 ? 62 : 94, '#e0c84a');
  if (C.st === 'idle' && pl25Near(C, 600)) pl25Label('STEP IN TO START THE DEFENCE', C.x, C.y - C.r - 12, 0, '#ffd23c', 15);
}
pl25Shadows('drawDeckLamp25', 'drawGate25', 'drawGatePost25', 'drawTent25', 'drawFlag25', 'drawRadio25', 'drawCampCrate25');
