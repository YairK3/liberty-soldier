/* 2.5D player side (see 07p-player25.js): small gear on the ground and in the air, the rover's turning wheels, the pad's lamp posts, and the
   debris of old battles, which only stands on maps played in this view (w.dress25; the flat game's layout doesn't change). Set `field`. */

/* ---------- bait crate of the brood farm ---------- */
function pl25Bait(cl) { if (!pl25Ok('fld-bait')) return false; const o = cl.bait25 || (cl.bait25 = { x: cl.x + 58, y: cl.y + 30 }); V25Q.add(v25Key(o.y), drawBait25, o); }
function drawBait25(o) { pl25Begin(o.x, o.y, 0); pl25Cell('fld-bait', 0); pl25End(); }

/* ---------- spent Gavel tubes: tumbling through the air, then on the ground until they fade ---------- */
function pl25Tubes() { if (!W2.tubes.length) return true; if (!pl25Ok('fld-tube')) return false; for (const t of W2.tubes) if (inView(t.x, t.y, 60)) V25Q.add(v25Key(t.y, t.h), drawTube25, t); }
function drawTube25(t) { pl25Begin(t.x, t.y, Math.max(0, t.h)); PL25.a = Math.min(1, t.life / 3) * (PL25.shade ? 0.9 : 1); pl25Cell('fld-tube', pl25Yaw(t.rot, 32)); pl25End(); }

/* ---------- dropped magazine (decal kind 6): lies flat, so it is drawn with the ground ---------- */
function pl25Mag(d) { if (!pl25Ok('fld-mag')) return false; pl25Begin(d.x, d.y, d.z || 0); pl25Flat('fld-mag', pl25Yaw(d.rot, 16)); pl25End(); }

/* ---------- rockets, missiles and explosive shells in flight, over the glow of their motor ---------- */
function pl25Round(b) {
  const n = b.impact && b.blast.r >= 50 ? 'fld-rocket' : 'fld-shell'; if (!pl25Ok(n)) return false;
  const gz = groundZ(b.x, b.y), z = pl25ShotAbs(b) - gz; ctx.translate(0, -v25Shot(b)); pl25Begin(b.x, b.y, z, gz); const s = PL25.shade; PL25.shade = true; PL25.a = clamp(1 - z / 260, 0.25, 0.8); pl25Cell(n, field25Yaw(b, n)); PL25.shade = s; PL25.a = 1;
  pl25Cell(n, field25Yaw(b, n)); pl25End();
}
function field25Yaw(b, n) { return pl25Yaw(Math.atan2(b.vy, b.vx), PL25.at[n].n); }

/* ---------- Lantern Flare: a canister swinging under its parachute (from drawEnvOverlay, screen space) ---------- */
function pl25Flare(f) {
  if (f.t < FLARE_UP || !pl25Ok('fld-flare')) return false; const gz = groundZ(f.x, f.y), o = Math.min(1, (f.t - FLARE_UP) / 0.4);
  ctx.save(); worldMul(ctx); pl25Begin(f.x, f.y, f.h, gz); PL25.a = Math.min(1, f.life - f.t); pl25Cell('fld-flare', [0, 1, 2, 3][Math.floor(G.t * 1.6 + f.x) & 3], 0, 0, 0, null, 0.55 + 0.45 * o); pl25End(); ctx.restore();
}

/* ---------- the rover's wheels: a turned wheel drawn over the still one. Three steps of 20 degrees are one spoke, then it repeats ---------- */
const FIELD25_W = [[24, -18.5], [24, 18.5], [-21.5, -18.5], [-21.5, 18.5]];
function pl25Wheels(c, i, st, s) { // i = yaw cell, st = steering frame 0..2, s = scale
  if (!pl25Ok('mech-wheel')) return; const k = ((Math.floor((c.roll || 0) / (10.5 * s) / (Math.PI / 9)) % 3) + 3) % 3, sp = roverSpeed(c); if (!k && sp < 4) return;
  const a = i / 32 * TAU, sn = Math.sin(a), cs = Math.cos(a), P = PL25, nh = P.nh; P.nh = false;
  for (let w = 0; w < 4; w++) pl25Cell('mech-wheel', ((w < 2 ? w * 9 + st * 3 : 18 + (w - 2) * 3) + k) * 32 + i, 0, 0, 0, null, s);
  P.nh = nh;
}

/* ---------- landing pad: its six lamp posts again, over whoever walks behind them ---------- */
const PAD25_B = [[-999, -40, -80], [-40, 40, 0], [40, 999, 80]];
function pl25PadPosts(e) { const B = pl25Cut('ship-pad', 9, PAD25_B); if (B) for (const b of B) V25Q.add(v25Key(e.y + b.y), drawPadPosts25, e, b); }
function drawPadPosts25(e, b) { if (PL25.shade) return; pl25Begin(e.x, e.y, 0); pl25Cell(b.n, G.phase === 'exfil' ? 1 : 0); pl25End(); }

/* ---------- debris ---------- */
const DRESS25 = { // radius kept free, discs that block feet and bullets [forward, right, r]
  truck: { r: 52, solid: [[24, 0, 17], [2, 0, 18], [-22, 0, 18]] }, crates: { r: 30, solid: [[0, 0, 20]] }, barrels: { r: 28, solid: [[0, 0, 19]] }, bags: { r: 40, solid: [] }, wire: { r: 40, solid: [] }, antenna: { r: 44, solid: [] } };
function genDress25(w, level) { // last in genWorld, with its own random numbers
  if (!V25.on) return; const rnd = mulberry32((level * 6151) ^ 0x0d4e55), L = w.dress25 = [], keep = h25Clear(w), hf = w.h25;
  for (const r of w.rocks) keep.push([r.x, r.y, r.r + 8]); for (const s of w.samples || []) keep.push([s.x, s.y, 26]); for (const g of w.gates || []) keep.push([g.x, g.y, 120]); for (const v of w.vents || []) keep.push([v.x, v.y, 60]);
  const level25 = (x, y, r) => { if (!hf) return true; const h = (px, py) => hf.H[clamp(Math.round(px / hf.cell), 0, hf.nx - 1) + clamp(Math.round(py / hf.cell), 0, hf.ny - 1) * hf.nx], z = h(x, y); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; if (Math.abs(h(x + Math.cos(a) * r, y + Math.sin(a) * r) - z) > 2 || Math.abs(h(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5) - z) > 2) return false; } return true; };
  const put = (k, x, y, rot) => { const D = DRESS25[k], r = D.r; if (x < 160 || y < 160 || x > w.W - 160 || y > w.H - 160 || keep.some(q => d2(x, y, q[0], q[1]) < (q[2] + r) ** 2) || !level25(x, y, r + 10)) return false;
    L.push({ k, x, y, rot }); keep.push([x, y, r + 6]); const c = Math.cos(rot), s = Math.sin(rot); for (const q of D.solid) indexRock(w, { x: x + q[0] * c - q[1] * s, y: y + q[0] * s + q[1] * c, r: q[2], dress: true }); return true; };
  const near = (o, kinds, lo, hi) => { for (const k of kinds) for (let t = 0; t < 14; t++) { const a = rnd() * TAU, d = lo + rnd() * (hi - lo); if (put(k, o.x + Math.cos(a) * d, o.y + Math.sin(a) * d, k === 'wire' || k === 'bags' ? a : rnd() * TAU)) break; } };
  const SETS = { bunker: [['bags', 'wire', 'crates'], ['bags', 'barrels', 'wire']], brokensentry: [['crates', 'bags'], ['barrels', 'antenna']], wreckpod: [['truck', 'barrels'], ['crates', 'wire'], ['antenna', 'crates']], flag: [['bags'], ['crates', 'barrels']] };
  for (const p of w.props) { const S = SETS[p.kind]; if (S && rnd() < 0.8) near(p, S[Math.floor(rnd() * S.length)], 78, 165); }
  for (const t of w.terminals || []) near(t, rnd() < 0.5 ? ['crates', 'barrels'] : ['antenna', 'crates'], 110, 190);
}
function pl25Dress(w, vis) { for (const o of w.dress25 || []) if (vis(o.x, o.y, 110)) V25Q.add(v25Key(o.y), drawDress25, o); }
function drawDress25(o) {
  const n = 'prop-' + o.k; if (!PL25.ready || !pl25Ok(n)) return; pl25Begin(o.x, o.y, 0); if (o.k === 'truck' || o.k === 'antenna') pl25Fade(o, o.x, o.y, 34, 50); pl25Cell(n, pl25Yaw(o.rot, 8)); pl25End();
}
if (typeof pl25Shadows === 'function') pl25Shadows('drawBait25', 'drawTube25', 'drawDress25');
