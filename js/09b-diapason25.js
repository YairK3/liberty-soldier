/* The Diapason in 2.5D (loaded after 01b-view25d.js). Only while is25d(); with the switch off nothing here runs and 04i draws the
   old top-down worm.
   Drawing only: the gameplay worm (04i: B.s, B.state, the parts' x, y, h and hitboxes) is unchanged. This file gives the surfaced
   worm a cinematic 3D spine of its own: arcing up to D25.ARC_H over its lane, or rearing up to D25.REAR_H out of its hole, curling
   over and looming down at you before it sinks. The spine is drawn as baked sprites (tools/bake/diapason25.mjs: head with closed
   and open jaws, body segment, tail tip; 32 headings x 7 spine pitches as seen from the 55 degree camera; colour + glow layers),
   sorted back to front, lifted with v25Lift, with a long sun shadow on the ground, dirt collars and eruptions where it breaks the
   surface, glowing joints in the glow map, and a 3D bulge for the burrowing mound.
   Hooks in 04i: drawColoGround → d25Ground, drawColoAir → d25Air, coloLights → d25Lights, updateColossi → d25Tick (cosmetic only:
   particles, shake), spawnColossus → d25Preload; 08-fx renderLighting → d25Glow. Each returns false when it can't draw (images
   still loading, painting off) and the old art draws instead.
   Ground y: the world transform does not squash y yet (the director camera may); ground shapes use D25.gy (1 for now). */
const D25L = /*D25L<*/{"v":1,"pitch":55,"yaws":32,"pitches":[-80,-55,-30,0,30,55,80],"parts":{"head":{"c":320,"span":5.8},"seg":{"c":256,"span":3.6},"tail":{"c":192,"span":3.4}}}/*>D25L*/;
const D25 = { ARC_H: 820, REAR_H: 1900, HEAD_U: 62, SEG_U: 58, TAIL_U: 28, SEG_MIN: 0.5, SP: 1.18, gy: 1, LIP: 7,
  rnd: mulberry32(0xd25), files: ['d25-head-0', 'd25-head-1', 'd25-seg', 'd25-tail'], N: [], ARCH: null, dead: null };
D25.SX = -V25.sun[0] / V25.sun[2]; D25.SY = -V25.sun[1] / V25.sun[2]; // ground offset of a shadow per unit of height
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'diapason25', files: () => is25d() ? D25.files.concat(D25.files.map(f => f + 'g')) : [] }); // never loaded at boot: d25Preload asks for it once a worm spawns in 2.5D
function d25Preload() { if (!is25d() || typeof pimg !== 'function' || !paintOn()) return; for (const f of D25.files) { pimg(f); pimg(f + 'g'); } }
function d25Ready() { if (!is25d() || !paintOn()) return false; for (const f of D25.files) if (!pimg(f)) return false; return true; }

/* the arch of an arc attack, normalised to a lane of length 1: ground s, height h (in ARC_H), arc length A (in lane units, h scaled) */
function d25Arch(L) {
  const k = D25.ARC_H / L, A = D25.ARCH;
  if (A && A.k === k) return A;
  const n = 96, s = new Float32Array(n + 1), h = new Float32Array(n + 1), a = new Float32Array(n + 1);
  for (let i = 0; i <= n; i++) { s[i] = i / n; h[i] = Math.sin(Math.PI * s[i]) * k; if (i) a[i] = a[i - 1] + Math.hypot(s[i] - s[i - 1], h[i] - h[i - 1]); }
  return (D25.ARCH = { k, n, s, h, a, len: a[n] });
}
function d25ArchAt(A, sig, out) { // sig in lane units of arc length → out.s, out.h (lane units)
  const a = A.a; let lo = 0, hi = A.n;
  if (sig <= 0) { out.s = 0; out.h = 0; return out; } if (sig >= A.len) { out.s = 1; out.h = 0; return out; }
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] < sig) lo = m; else hi = m; }
  const f = (sig - a[lo]) / (a[hi] - a[lo] || 1); out.s = A.s[lo] + (A.s[hi] - A.s[lo]) * f; out.h = A.h[lo] + (A.h[hi] - A.h[lo]) * f;
  return out;
}
const D25T = { s: 0, h: 0 };
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
/* the rear pose: a cubic in the plane of the attack (f along B.ux/uy, z up) from the hole to the head */
function d25RearPose(B) {
  const top = B.d.lane * 0.36, rising = B.hold > 0 && B.s < top;
  const k = rising || B.hold <= 0 ? clamp(B.s / top, 0, 1) : 1;
  const th = B.hold > 0 && !rising ? 3.6 - B.hold : B.hold > 0 ? 0 : 3.6;
  const l = ease((th - 1.2) / 1.8); // 0 = towering, 1 = curled over and looming
  const H = D25.REAR_H, sw = Math.sin(B.t * 1.3) * 70 * (1 - l * 0.6);
  const hf = 110 + (560 - 110) * l, hz = H + (170 - H) * l, tf = 0.18 + (0.45 - 0.18) * l, tz = 0.98 + (-0.89 - 0.98) * l, tl = Math.hypot(tf, tz);
  const b = H * (0.42 + 0.12 * l), az = H * (0.5 + 0.08 * l);
  return { k, l, th, sw, P: [0, 0, 0, az, hf - tf / tl * b, hz - tz / tl * b, hf, hz] };
}
/* fill D25.N with the drawn spine of a surfaced worm, head first: { x, y, h, r (world units per model unit), part, u } */
function d25Spine(B) {
  const N = D25.N; N.length = 0;
  const d = B.d, L = d.lane, ux = B.ux, uy = B.uy, vx = -uy, vy = ux;
  const pts = d25Spine.pts || (d25Spine.pts = []); let np = 0;
  const push = (x, y, h) => { let q = pts[np]; if (!q) q = pts[np] = { x: 0, y: 0, h: 0, a: 0 }; q.x = x; q.y = y; q.h = h; q.a = np ? pts[np - 1].a + Math.hypot(x - pts[np - 1].x, y - pts[np - 1].y, h - pts[np - 1].h) : 0; np++; };
  let headA, len, lo = 0, hi; // arc length of the head along pts, of the drawn body, and the visible stretch of pts
  if (B.state === 'arc') {
    const A = d25Arch(L), body = A.len * (d.segs * d.gap) / L, sh = B.s / (L + d.segs * d.gap) * (A.len + body);
    for (let i = 0; i <= 64; i++) { d25ArchAt(A, A.len * i / 64, D25T); push(B.ex + ux * D25T.s * L, B.ey + uy * D25T.s * L, D25T.h * L); }
    headA = sh * L; len = body * L; B.d25 = { sh: sh * L, body: body * L, tot: pts[np - 1].a };
  } else if (B.state === 'rear') {
    const R = d25RearPose(B), P = R.P, k = R.k;
    for (let i = 0; i <= 48; i++) { const t = i / 48, m = 1 - t, b0 = m * m * m, b1 = 3 * m * m * t, b2 = 3 * m * t * t, b3 = t * t * t;
      const f = (b0 * P[0] + b1 * P[2] + b2 * P[4] + b3 * P[6]) * k, z = (b0 * P[1] + b1 * P[3] + b2 * P[5] + b3 * P[7]) * k, sv = R.sw * t * t * k;
      push(B.ex + ux * f + vx * sv, B.ey + uy * f + vy * sv, Math.max(0, z)); }
    headA = pts[np - 1].a; len = D25.REAR_H * 1.15; B.d25 = R;
  } else return N;
  hi = pts[np - 1].a;
  if (np < 2 || hi <= 0) return N;
  // walk back from the head along pts, one node per segment spacing; only the stretch above the ground is drawn
  let a = headA, j = np - 1, first = true;
  while (a > lo && N.length < 72) {
    const u = clamp((headA - a) / len, 0, 1); if (u >= 1) break;
    const part = first ? 'head' : u > 0.93 ? 'tail' : 'seg';
    const r = part === 'head' ? D25.HEAD_U : part === 'tail' ? D25.TAIL_U : D25.SEG_U * (1 - (1 - D25.SEG_MIN) * Math.pow(u, 1.4));
    if (a < hi) {
      while (j > 0 && pts[j - 1].a > a) j--;
      while (j < np - 1 && pts[j].a < a) j++;
      const p0 = pts[Math.max(0, j - 1)], p1 = pts[j], f = clamp((a - p0.a) / (p1.a - p0.a || 1), 0, 1);
      N.push({ x: p0.x + (p1.x - p0.x) * f, y: p0.y + (p1.y - p0.y) * f, h: p0.h + (p1.h - p0.h) * f, r, part, u, tx: 0, ty: 0, tz: 0 });
    }
    a -= (part === 'head' ? D25.HEAD_U * 1.25 : r * D25.SP); first = false;
    if (part === 'tail') break;
  }
  return N;
}
/* tangents (pointing toward the head) from the neighbours, and the dead worm's fall */
function d25Finish(B, N) {
  if (B.dead) {
    const f = Math.pow(clamp(B.deadT / 1.3, 0, 1), 2), top = B.state === 'rear';
    for (const n of N) { if (top) { n.x += B.ux * n.h * f * 0.95; n.y += B.uy * n.h * f * 0.95; } n.h *= 1 - f; n.h = Math.max(n.h, n.r * 0.35 * f); }
  }
  for (let i = 0; i < N.length; i++) {
    const a = N[Math.max(0, i - 1)], b = N[Math.min(N.length - 1, i + 1)];
    let tx = a.x - b.x, ty = a.y - b.y, tz = a.h - b.h; const l = Math.hypot(tx, ty, tz) || 1;
    if (N.length < 2) { tx = B.ux; ty = B.uy; tz = 0; } else { tx /= l; ty /= l; tz /= l; }
    N[i].tx = tx; N[i].ty = ty; N[i].tz = tz; N[i].ya = B.ang;
  }
  return N;
}
function d25Sprite(n) { // atlas, cell index, cell px and world size of a node
  const P = D25L.parts[n.part === 'head' ? 'head' : n.part], ny = D25L.yaws, pit = D25L.pitches;
  const hz = Math.hypot(n.tx, n.ty), pa = Math.atan2(n.tz, hz) * 180 / Math.PI;
  let r = 0, bd = 1e9; for (let i = 0; i < pit.length; i++) { const e = Math.abs(pit[i] - pa); if (e < bd) { bd = e; r = i; } }
  let ya = hz > 0.12 ? Math.atan2(n.ty, n.tx) : n.ya || 0, c = Math.round(ya / TAU * ny) % ny; if (c < 0) c += ny;
  return { r, c, C: P.c, S: P.span * n.r };
}
const D25_PROJ = n => n.y - v25Lift(n.h) * D25.gy; // screen-plane y of a node (in world units)

/* ---------- ground layer: mound, holes, the long shadow ---------- */
function d25Ground(B, vis) {
  if (!is25d()) return false;
  if (B.dead && !(B.state === 'arc' || B.state === 'rear')) return true;
  if (!coloSurfaced(B) && !B.dead) { if (vis(B.x, B.y, 160)) d25Mound(B); return true; }
  if (!d25Ready()) return false;
  const N = d25Finish(B, d25Spine(B)), g = ctx;
  for (const h of d25Holes(B)) if (vis(h.x, h.y, 120)) d25Hole(h.x, h.y, B.ang, h.on);
  if (N.length) { // sun shadow: one stroked path per radius band (a single path never darkens where it overlaps itself)
    const fa = B.dead ? Math.max(0.35, 1 - B.deadT / 3) : 1;
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,5,3,' + (0.34 * fa).toFixed(3) + ')';
    for (let band = 0; band < 3; band++) {
      g.beginPath(); let on = false, wsum = 0, wn = 0;
      for (let i = 0; i < N.length; i++) { const n = N[i], bb = n.part === 'head' ? 0 : n.u < 0.45 ? 1 : 2; if (bb !== band && !(bb === band + 1 && on)) { on = false; continue; }
        const x = n.x + n.h * D25.SX, y = n.y + n.h * D25.SY * D25.gy; if (!on) { g.moveTo(x, y); on = true; } else g.lineTo(x, y); wsum += n.r; wn++; }
      if (!wn) continue; g.lineWidth = (wsum / wn) * (band === 0 ? 2.1 : 1.7); g.stroke();
    }
    g.restore();
  }
  return true;
}
function d25Holes(B) { // the holes it comes out of and goes into, and whether its body is passing through them right now
  const out = d25Holes.o || (d25Holes.o = [{ x: 0, y: 0, on: false }, { x: 0, y: 0, on: false }]); let n = 0;
  if (B.state === 'arc') { const L = B.d.lane, D = B.d25 || { sh: 0, body: 0, tot: 1 };
    out[0].x = B.ex; out[0].y = B.ey; out[0].on = !B.dead && D.sh > 0 && D.sh - D.body < 0;
    out[1].x = B.ex + B.ux * L; out[1].y = B.ey + B.uy * L; out[1].on = !B.dead && D.sh > D.tot && D.sh - D.body < D.tot; n = 2; }
  else if (B.state === 'rear') { out[0].x = B.ex; out[0].y = B.ey; out[0].on = !B.dead; n = 1; }
  out.length = 2; return n === 2 ? out : out.slice(0, n);
}
function d25Hole(x, y, ang, on) {
  const g = ctx, gy = D25.gy, R = 62;
  g.fillStyle = 'rgba(14,8,4,.82)'; g.beginPath(); g.ellipse(x, y, R, R * 0.8 * gy, ang, 0, TAU); g.fill();
  if (on) { const gl = g.createRadialGradient(x, y, 0, x, y, R * 1.1); gl.addColorStop(0, 'rgba(255,120,30,.35)'); gl.addColorStop(1, 'rgba(255,80,20,0)'); g.fillStyle = gl; g.beginPath(); g.ellipse(x, y, R * 1.1, R * 0.9 * gy, ang, 0, TAU); g.fill(); }
  d25Rim(x, y, R, -1, on); // back half of the torn rim
}
/* broken ground round a hole: chunks of crust tipped up, lit from the sun side; half = -1 back half, 1 front half */
function d25Rim(x, y, R, half, on) {
  const g = ctx, gy = D25.gy, t = G.t, pal = G.world.pal, dirt = pal.dirt || '#4a3a2c';
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * TAU + 0.3, sa = Math.sin(a); if ((sa > 0) !== (half > 0)) continue;
    const rr = R * (1.0 + 0.18 * Math.sin(i * 2.3)), jit = on ? Math.abs(Math.sin(t * 11 + i * 1.7)) * 6 : 0;
    const cx = x + Math.cos(a) * rr, cy = y + sa * rr * gy, s = 13 + 6 * Math.sin(i * 1.9), hh = 8 + 6 * Math.abs(Math.sin(i * 3.1)) + jit;
    g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(cx + 5, cy + 4, s, s * 0.6, 0, 0, TAU); g.fill();
    g.fillStyle = dirt; g.beginPath(); g.moveTo(cx - s, cy); g.lineTo(cx - s * 0.6, cy - v25Lift(hh)); g.lineTo(cx + s * 0.5, cy - v25Lift(hh * 1.1)); g.lineTo(cx + s, cy + 2); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,235,200,.16)'; g.beginPath(); g.moveTo(cx - s * 0.6, cy - v25Lift(hh)); g.lineTo(cx + s * 0.5, cy - v25Lift(hh * 1.1)); g.lineTo(cx + s * 0.2, cy - v25Lift(hh * 0.6)); g.closePath(); g.fill();
  }
}
/* the burrowing mound as a 3D bulge: a lit dome of heaved crust, cracks running down from the crown (glowing while it swells), clods rolling off */
function d25Mound(B) {
  const g = ctx, gy = D25.gy, pal = G.world.pal, still = !B.awake, t = G.t;
  const sw = B.state === 'tell' ? 1 - clamp(B.stT / B.tellMax, 0, 1) : 0, R = 70 * (1 + sw * 0.5), Hm = (still ? 18 : 52) + sw * 80;
  const x = B.x + (still ? 0 : Math.sin(t * 13) * 1.5), y = B.y, lift = v25Lift(Hm);
  g.save(); if (still) g.globalAlpha = 0.6;
  for (let i = B.trail.length - 1; i >= 1; i--) { const tr = B.trail[i], k = 1 - i / 7; g.fillStyle = 'rgba(24,16,9,' + (0.4 * k) + ')'; g.beginPath(); g.ellipse(tr.x, tr.y, 44 * k + 10, (34 * k + 8) * gy, B.ang, 0, TAU); g.fill(); }
  g.fillStyle = 'rgba(0,0,0,.32)'; g.beginPath(); g.ellipse(x + Hm * D25.SX * 0.8, y + Hm * D25.SY * 0.8 * gy, R * 1.15, R * 0.9 * gy, 0, 0, TAU); g.fill(); // its shadow
  // dome: lower half of the base ellipse joined to a raised upper half
  const ry = R * 0.82 * gy;
  const dg = g.createRadialGradient(x - R * 0.35, y - lift - ry * 0.4, R * 0.08, x, y - lift * 0.4, R * 1.25);
  dg.addColorStop(0, pal.rim || '#8a7458'); dg.addColorStop(0.45, pal.dirt || '#5a4632'); dg.addColorStop(1, 'rgba(18,12,7,.95)');
  g.fillStyle = dg; g.beginPath(); g.ellipse(x, y, R, ry, 0, 0, Math.PI); g.ellipse(x, y - lift * 0.5, R, ry + lift * 0.5, 0, Math.PI, TAU); g.closePath(); g.fill();
  const hl = g.createRadialGradient(x - R * 0.4, y - lift - ry * 0.35, 0, x - R * 0.4, y - lift - ry * 0.35, R * 0.9); // sun on the crown
  hl.addColorStop(0, 'rgba(255,226,190,.32)'); hl.addColorStop(1, 'rgba(255,226,190,0)'); g.fillStyle = hl; g.fill();
  // cracks from the crown down the dome
  g.lineCap = 'round';
  for (let pass = 0; pass < (sw > 0 ? 2 : 1); pass++) {
    g.strokeStyle = pass ? 'rgba(255,150,50,' + (0.35 + 0.6 * sw) + ')' : 'rgba(10,6,3,.85)'; g.lineWidth = pass ? 2 + sw * 2 : 3.2; g.beginPath();
    for (let k = 0; k < 8; k++) { const a = k * 0.785 + 0.2 + Math.sin(k * 2.1) * 0.2; for (let s = 0; s <= 4; s++) { const f = s / 4 * (0.55 + 0.45 * (k % 2)), w = Math.sin(s * 1.7 + k) * 0.08;
      const px = x + Math.cos(a + w) * R * f, py = y + Math.sin(a + w) * ry * f - lift * (1 - f * f); if (s) g.lineTo(px, py); else g.moveTo(px, py); } }
    g.stroke();
  }
  // clods sitting on the dome, hopping as it moves
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.5, f = 0.25 + 0.65 * ((i * 0.37) % 1), hop = still ? 0 : Math.abs(Math.sin(t * (7 + i) + i)) * (6 + sw * 22);
    const px = x + Math.cos(a) * R * f, py = y + Math.sin(a) * ry * f - lift * (1 - f * f) - v25Lift(hop), s = 4 + (i % 3) * 2.5;
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(px + 2, py + 2 + v25Lift(hop), s, s * 0.6, 0, 0, TAU); g.fill();
    g.fillStyle = pal.pebble || '#3a3028'; g.beginPath(); g.ellipse(px, py, s, s * 0.75, i, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,230,190,.18)'; g.beginPath(); g.ellipse(px - s * 0.3, py - s * 0.3, s * 0.5, s * 0.3, i, 0, TAU); g.fill(); }
  g.restore();
}

/* ---------- air layer: the body, back to front ---------- */
function d25Air(B, vis) {
  if (!is25d()) return false;
  if (!(B.state === 'arc' || B.state === 'rear') || (B.dead && B.deadT >= 30)) return !coloSurfaced(B) || B.dead;
  if (!d25Ready()) return false;
  const N = d25Finish(B, d25Spine(B)); if (!N.length) { d25Collars(B); return true; }
  const sorted = d25Air.s || (d25Air.s = []); sorted.length = 0;
  const cz = Math.cos(V25.pitch), sz = Math.sin(V25.pitch), open = B.state === 'rear' || Math.sin(B.t * 6) > 0.2;
  for (let i = 0; i < N.length; i++) { const n = N[i]; n.k = n.y * cz + n.h * sz + (n.part === 'head' ? 0.5 : 0); n.i = i; sorted.push(n); }
  sorted.sort((a, b) => a.k - b.k);
  const g = ctx, fa = B.dead ? Math.max(0.35, 1 - B.deadT / 3) : 1, uc = typeof ucBegin === 'function' && ucBegin(g);
  const fl = B.flash > 0 && !B.dead, loom = B.state === 'rear' && B.d25 ? B.d25.l : 0;
  g.save(); g.globalAlpha = fa;
  for (const n of sorted) {
    const sy = D25_PROJ(n); if (!vis(n.x, sy, n.r * 4)) continue;
    const name = n.part === 'head' ? 'd25-head-' + (open ? 1 : 0) : 'd25-' + n.part, im = pimg(name); if (!im) continue;
    const sp = d25Sprite(n), S = sp.S * (n.part === 'head' ? 1 + 0.18 * loom : 1), cell = sp.r * D25L.yaws + sp.c;
    if (!(uc && fa === 1 && ucDraw(im, cell, sp.c * sp.C, sp.r * sp.C, sp.C, S, S, 0, n.x, sy, false, 1.5)))
      g.drawImage(im, sp.c * sp.C, sp.r * sp.C, sp.C, sp.C, n.x - S / 2, sy - S / 2, S, S);
    if (fl) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.45 * B.flash / 0.08; g.drawImage(im, sp.c * sp.C, sp.r * sp.C, sp.C, sp.C, n.x - S / 2, sy - S / 2, S, S); g.globalCompositeOperation = 'source-over'; g.globalAlpha = fa; }
  }
  g.restore();
  d25Collars(B);
  return true;
}
function d25Collars(B) { for (const h of d25Holes(B)) d25Rim(h.x, h.y, 62, 1, h.on); } // the near half of each rim covers the body where it goes in

/* ---------- glow map and lights ---------- */
function d25Glow(gg, w, vis) {
  if (!is25d() || !d25Ready()) return;
  const go = gg.globalCompositeOperation; gg.globalCompositeOperation = 'lighter';
  for (const B of G.colossi || []) {
    if (B.kind !== 'worm' || !(B.state === 'arc' || B.state === 'rear') || (B.dead && B.deadT > 4)) continue;
    const N = d25Finish(B, d25Spine(B)), open = B.state === 'rear' || Math.sin(B.t * 6) > 0.2, n0 = N.length;
    for (let i = 0; i < n0; i++) {
      const n = N[i], sy = D25_PROJ(n); if (!vis(n.x, sy, n.r * 4)) continue;
      const im = pimg((n.part === 'head' ? 'd25-head-' + (open ? 1 : 0) : 'd25-' + n.part) + 'g'); if (!im) continue;
      const sp = d25Sprite(n), C = sp.C >> 1, S = sp.S, gl = B.dead ? 1 - B.deadT / 4 : n.part === 'head' ? 1 : 0.08 + 0.4 * coloGlow(B, Math.round(n.u * B.d.segs));
      gg.globalAlpha = clamp(gl, 0, 1); gg.drawImage(im, sp.c * C, sp.r * C, C, C, n.x - S / 2, sy - S / 2, S, S);
    }
  }
  gg.globalAlpha = 1; gg.globalCompositeOperation = go;
}
function d25Lights(B, L, E) { // replaces the worm's lights in coloLights; true when handled
  if (!is25d() || !d25Ready()) return false;
  if (!coloSurfaced(B)) { if (B.state === 'tell') E(B.ex, B.ey, 70, '255,140,50', 0.5 * (1 - clamp(B.stT / B.tellMax, 0, 1))); return true; }
  const N = d25Finish(B, d25Spine(B)); if (!N.length) return true;
  const h = N[0];
  if (h.part === 'head') { L(h.x, h.y, 240, '255,150,60', 0.45); E(h.x, D25_PROJ(h), 34, '255,170,70', 0.9); }
  for (let i = 1; i < N.length; i += 3) { const n = N[i], gl = coloGlow(B, Math.round(n.u * B.d.segs)); if (gl > 0.8) E(n.x, D25_PROJ(n), n.r * 0.5, '255,130,40', (gl - 0.8) * 1.6); }
  for (const o of d25Holes(B)) if (o.on) L(o.x, o.y, 200, '255,120,40', 0.35);
  return true;
}

/* ---------- cosmetic tick (from updateColossi, before the dead check): dirt where it breaks the surface, the slam ---------- */
function d25Tick(B, dt) { // runs on its own random stream, so the 2.5D view never shifts the game's Math.random sequence
  if (!is25d() || !G.world) return;
  const mr = Math.random; Math.random = D25.rnd;
  try { d25Tick1(B, dt); } finally { Math.random = mr; }
}
function d25Tick1(B, dt) {
  if (B.dead) { if (B.state === 'rear' && B.deadT > 1.3 && !B.d25fell) { B.d25fell = true; const n = d25Finish(B, d25Spine(B)); const e = n[Math.floor(n.length / 2)] || B; coloDirt(e.x, e.y, 30, 320); G.shake = Math.max(G.shake, 12); AU.play('bigboom', 0, e.x, e.y); } return; }
  if (!(B.state === 'arc' || B.state === 'rear')) { B.d25slam = false; return; }
  d25Spine(B);
  for (const h of d25Holes(B)) if (h.on && Math.random() < dt * 16) coloDirt(h.x + rand(-30, 30), h.y + rand(-30, 30), 3, 220);
  if (B.state === 'rear' && B.d25) { // the head comes down at the end of the hold: a slam in front of the hole
    const R = B.d25;
    if (R.th > 3.1 && !B.d25slam) { B.d25slam = true; const x = B.ex + B.ux * 560, y = B.ey + B.uy * 560; coloDirt(x, y, 22, 300); decal(x, y, 60, '', 4); G.shake = Math.max(G.shake, 10); AU.play('boom', 0, x, y); }
    if (R.th < 1) B.d25slam = false;
  }
}
