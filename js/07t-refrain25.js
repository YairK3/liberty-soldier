/* Refrain: art tables and drawing for both views (docs/aaa/enemy-refrain.md, docs/25d.md). 2.5D sheets load only while V25.on, the top-down
   ones only while it is off, and both only on missions whose roster has it (specialOn in 04n-specials.js).
   It is a Swarm bug like the others (planted legs, corpse, tumbling body come from 07q), but its body is two whole layers in several poses:
   r, r1, r2 = abdomen with the fan of plates closed, half and open; f, f1, f2 = front with the arms held, raised and struck out.
   n<layer> = their shapes for the light pass; a0 = all plates sounding (half open), w0-w2 = a third of them each (open), s2 = shadow of the open fan. */
const REFRAIN25 = /*RF25<*/null/*>RF25*/; // { t25: layout, pk: packing, top: { types } }, written by tools/swarm25/pack-refrain.py
if (REFRAIN25) {
  const L = SWL25.types.refrain = REFRAIN25.t25, hid = (o, k, v) => Object.defineProperty(o, k, { value: v, configurable: true, writable: true }); // hidden from loops, so no other mission loads its sheets
  for (const l in L) if (L[l].c) L[l].nm = 'sw25-refrain-' + l; Object.assign(SW25PK, REFRAIN25.pk); L.body = refrain25Body;
  const T = REFRAIN25.top.types; for (let i = 0; i < 5; i++) { const t = 'refrain' + (i || ''); hid(SWL.types, t, i ? Object.assign({}, T.refrain, T[t], { d: undefined }) : T.refrain); hid(SWT, t, T.refrain.rig); if (i) hid(ALIENS, t, ALIENS.refrain); }
  PAINT_SETS.push({ name: 'refrain25', files: (b, w) => P25.on && specialOn(w, 'refrain') ? Object.keys(L).filter(l => L[l].c && (l[0] !== 'n' && l !== 'dn' && l !== 'tn' || typeof lit25Ctx === 'function')).map(l => L[l].nm) : [] });
}
const REFRAIN_TOP = []; if (REFRAIN25) for (const t in REFRAIN25.top.types) for (const l of 'rfxd') if (REFRAIN25.top.types[t][l]) REFRAIN_TOP.push('sw-' + t + '-' + l);
function refrainLoad() { if (REFRAIN25 && !V25.on && paintOn() && G.faction !== MACH_ID && specialOn(G.world, 'refrain')) for (const n of REFRAIN_TOP) pimg(n); }

const rfSound = (a, i) => { const u = a.state === RFS.sing ? (RFR.beat - a.beatT) / RFR.beat : 0; return a.state === RFS.sing ? 0.22 + 0.78 * Math.max(0, Math.sin((u * 1.6 - i * 0.24) * Math.PI)) : 0.35; }; // how bright third i of the plates is: the wave runs from the middle out with every beat
const RF25A = ['f', 'f1', 'f2'], RF25R = ['r', 'r1', 'r2'], RF25W = ['w0', 'w1', 'w2'], RF25K = {}; for (const l of [...RF25A, ...RF25R]) RF25K[l] = 'refrain' + l;
function refrain25Cell(g, a, L, l, j, R, al, main, front) {
  const B = SW25B, Y = L[l], im = pimg(Y.nm) || pimg(L[l[0]].nm); if (!im) return; const S = Y.w * R * (front ? 1 : B.br), x = B.x + (front ? B.fx : 0), y = B.y + (front ? B.fy : 0), ga = g.globalAlpha;
  g.globalAlpha = ga * al; sw25Cell(g, im, Y, j, 8, S, x, y, null, B.cut);
  if (main && B.cut == null) {
    if (B.add > 0) { const go = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; g.globalAlpha = ga * al * B.add; sw25Cell(g, im, Y, j, 8, S, x, y, null, null); g.globalCompositeOperation = go; }
    if (B.fl > 0) { g.globalAlpha = ga * al * B.fl; sw25Cell(g, im, Y, j, 8, S, x, y, RF25K[l], null); }
  }
  g.globalAlpha = ga;
}
function refrain25Glow(g, a, L, l, j, R, al) { const im = al > 0.01 && pimg(L[l].nm); if (!im) return; const ga = g.globalAlpha; g.globalAlpha = ga * Math.min(1, al); sw25Cell(g, im, L[l], j, 8, L[l].w * R * SW25B.br, SW25B.x, SW25B.y, null, null); g.globalAlpha = ga; }
/* one yaw of the whole body (called by sw25Body, 07q) */
function refrain25Body(g, a, L, N, j, R, al, main) {
  const B = SW25B, back = Math.sin(j / 32 * TAU) < -0.12, v = clamp(a.fan || 0, 0, 1) * 2, k = v >= 2 ? 1 : v | 0, w = v - k, arm = RF25A[a.lashT > 0 ? 2 : a.state === RFS.lash ? 1 : 0], near = w < 0.5 ? k : k + 1, lit = main && SW25NH.on && B.cut == null;
  const shape = l => { const Y = L['n' + (l.length > 1 ? l : l + '0')]; if (Y) sw25Shape(g, pimg(Y.nm), Y, j, 8, Y.w * R, B.x, B.y, SW25NH.z + (a.s25 ? a.s25.Z : 0)); };
  const fr = () => { refrain25Cell(g, a, L, arm, j, R, al, main, true); if (lit) shape(arm); };
  if (back) fr(); // it looks away from the camera: the fan is the nearer half
  if (w > 0.02) { refrain25Cell(g, a, L, RF25R[w < 0.5 ? k : k + 1], j, R, 1 * al, main, false); refrain25Cell(g, a, L, RF25R[w < 0.5 ? k + 1 : k], j, R, al * (w < 0.5 ? w * 2 : 2 - w * 2) * 0.9, false, false); } else refrain25Cell(g, a, L, RF25R[k], j, R, al, main, false);
  if (lit) shape(RF25R[near]);
  if (main && B.cut == null && v > 0.1) { const go = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; refrain25Glow(g, a, L, 'a0', j, R, (v < 1 ? v : 2 - v) * 0.8); if (v > 1) for (let i = 0; i < 3; i++) refrain25Glow(g, a, L, RF25W[i], j, R, (v - 1) * rfSound(a, i)); g.globalCompositeOperation = go; }
  if (!back) fr();
}
/* the wider shadow of the open fan, over that of the closed one (drawn with the pulse ring, before anything stands) */
function refrain25Shade(g, a) { const Y = SWL25.types.refrain && SWL25.types.refrain.s2, im = Y && a.s25 && a.s25.j >= 0 && a.fan > 0.05 && pimg(Y.nm); if (!im) return; const ga = g.globalAlpha; g.globalAlpha = ga * a.fan * 0.75; sw25Cell(g, im, Y, a.s25.j, 8, Y.w * a.r, a.x, p25y(a.y, 0), null, null); g.globalAlpha = ga; }

/* top-down: the poses are bug types of their own to 07e (refrain1 half open, refrain2 open, refrain3 arms raised, refrain4 struck); a pose without a layer of its own borrows the first one's */
function refrainTop(a) {
  if (!REFRAIN25 || V25.on || !paintOn()) return false; const f = a.fan || 0, i = a.lashT > 0 ? 4 : a.state === RFS.lash ? 3 : f > 0.75 ? 2 : f > 0.25 ? 1 : 0, t = 'refrain' + (i || ''), I = PAINT.img;
  if (i) for (const l of 'rfx') if (!REFRAIN25.top.types[t] || !REFRAIN25.top.types[t][l]) { pimg('sw-refrain-' + l); I['sw-' + t + '-' + l] = I['sw-refrain-' + l]; }
  const jo = bugJolt(a, a.r); a.type = t; let ok = false; try { ok = swarmAlien(a, jo); } finally { a.type = 'refrain'; }
  if (!ok) return false;
  if (i === 1 || i === 2) { const X = SWL.types[t].x, im = pimg('sw-' + t + '-x'), n = pIdx(a.ang), C = X.c, S = X.w * a.r, th = n / 32 * TAU; // the sounding skins, from the glow rows
    if (im) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha *= f * (0.45 + 0.55 * rfSound(a, 1)); ctx.translate(a.x + jo.x, a.y + jo.y); ctx.rotate(a.ang - th); ctx.drawImage(im, (n & 7) * C, (n >> 3) * C, C, C, Math.cos(th) * X.x * a.r - S / 2, Math.sin(th) * X.x * a.r - S / 2, S, S); ctx.restore(); } }
  drawAlienMarks(a, jo); return true;
}
